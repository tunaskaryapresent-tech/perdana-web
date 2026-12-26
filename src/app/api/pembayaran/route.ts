import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { canManagePembayaran } from '@/lib/access';
import { getSessionUser } from '@/lib/auth';
import { appendAuditLog } from '@/lib/app-data';
import { createWithNextCode, pembayaranLockKey, withLock } from '@/lib/db-guard';
import { sendPerdanaNotificationEmail } from '@/lib/mailer';
import { cariUserDiList, formatRupiah, isPpkUser, parseDaftarPeserta } from '@/lib/perdana';
import type { PesertaBiayaItem } from '@/lib/types';

const ST_TIDAK_BERLAKU = 'Surat Tugas perjalanan ini tidak berstatus Disetujui, jadi pembayarannya tidak dapat diajukan.';

/** Dipanggil di dalam kunci pembayaran, agar tidak berpapasan dengan pembatalan ST. */
async function stBerlaku(tx: Prisma.TransactionClient, kodePengajuan: string): Promise<boolean> {
  return (await tx.pengajuan.count({ where: { kodePengajuan, status: 'Disetujui' } })) > 0;
}

function sanitizeBiayaList(raw: PesertaBiayaItem[]): PesertaBiayaItem[] {
  return raw.map((item) => {
    const harian = Math.max(0, Math.round(Number(item.harian) || 0));
    const transport = Math.max(0, Math.round(Number(item.transport) || 0));
    const bensin = Math.max(0, Math.round(Number(item.bensin) || 0));
    const hotel = Math.max(0, Math.round(Number(item.hotel) || 0));
    const representasi = Math.max(0, Math.round(Number(item.representasi) || 0));
    return {
      nama: String(item.nama || '-'),
      nip: String(item.nip || '-'),
      golongan: String(item.golongan || '-'),
      jabatan: String(item.jabatan || '-'),
      harian,
      transport,
      bensin,
      hotel,
      representasi,
      total: harian + transport + bensin + hotel + representasi,
    };
  });
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const action = String(body.action || 'create');

    if (action === 'resubmit') {
      if (!(await canManagePembayaran(session))) {
        return NextResponse.json(
          { ok: false, message: 'Anda tidak memiliki hak untuk mengajukan pembayaran.' },
          { status: 403 }
        );
      }
      const id = Number(body.id);
      const detailBiayaRaw: PesertaBiayaItem[] = Array.isArray(body.detailBiaya) ? body.detailBiaya : [];
      if (!id || detailBiayaRaw.length === 0) {
        return NextResponse.json(
          { ok: false, message: 'ID pembayaran dan rincian biaya peserta wajib diisi.' },
          { status: 400 }
        );
      }
      const existing = await prisma.pembayaran.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ ok: false, message: 'Data pembayaran tidak ditemukan.' }, { status: 404 });
      }
      if (existing.status !== 'Ditolak') {
        return NextResponse.json(
          { ok: false, message: 'Hanya pembayaran berstatus Ditolak yang dapat diajukan ulang.' },
          { status: 400 }
        );
      }

      const sanitized = sanitizeBiayaList(detailBiayaRaw);
      const totalKeseluruhan = sanitized.reduce((sum, item) => sum + item.total, 0);
      if (totalKeseluruhan <= 0) {
        return NextResponse.json(
          { ok: false, message: 'Total biaya pembayaran harus lebih besar dari Rp 0.' },
          { status: 400 }
        );
      }

      const namaPpkVal = String(body.namaPpk || existing.namaPpk);
      const nipPpkVal = String(body.nipPpk || existing.nipPpk);

      const blocked = await withLock(pembayaranLockKey(existing.kodePengajuan), async (tx) => {
        const active = await tx.pembayaran.findFirst({
          where: { kodePengajuan: existing.kodePengajuan, status: { not: 'Ditolak' } },
        });
        if (active) return `Perjalanan ini sudah masuk ke proses pembayaran (${active.kodePembayaran}).`;
        if (!(await stBerlaku(tx, existing.kodePengajuan))) return ST_TIDAK_BERLAKU;
        await tx.pembayaran.update({
          where: { id },
          data: {
            detailBiayaJson: JSON.stringify(sanitized),
            totalKeseluruhan,
            sumberDana: String(body.sumberDana || existing.sumberDana),
            akunBelanja: String(body.akunBelanja || existing.akunBelanja),
            kodeKegiatan: String(body.kodeKegiatan || existing.kodeKegiatan),
            namaPpk: namaPpkVal,
            nipPpk: nipPpkVal,
            namaBendahara: String(body.namaBendahara || existing.namaBendahara),
            nipBendahara: String(body.nipBendahara || existing.nipBendahara),
            status: 'Menunggu PPK',
            catatanPenolakan: '',
            approvedBy: '',
            approvedAt: null,
          },
        });
        return null;
      });
      if (blocked) return NextResponse.json({ ok: false, message: blocked }, { status: 409 });

      // Kirim notifikasi email non-blocking ke PPK
      try {
        const [trip, allUsers] = await Promise.all([
          prisma.pengajuan.findUnique({ where: { kodePengajuan: existing.kodePengajuan } }),
          prisma.user.findMany({ where: { statusData: 'ACTIVE' } }),
        ]);
        const ppkEmails = allUsers
          .filter((u) => isPpkUser(u) && u.email && u.email.includes('@'))
          .map((u) => u.email);
        if (ppkEmails.length > 0) {
          await sendPerdanaNotificationEmail({
            to: ppkEmails,
            badge: 'Revisi — Menunggu PPK',
            badgeColor: '#D97706',
            title: `Pengajuan Ulang Nominal Pembayaran: ${trip?.judul || existing.kodePengajuan}`,
            subject: `[PERDANA] Revisi Pembayaran — ${existing.kodePembayaran} (${formatRupiah(totalKeseluruhan)})`,
            rows: [
              ['Kode Pembayaran', existing.kodePembayaran],
              ['Nomor ST', trip?.nomorSt || existing.kodePengajuan],
              ['Nominal Revisi', formatRupiah(totalKeseluruhan)],
              ['Diajukan Ulang Oleh', session.namaLengkap],
            ],
            actionUrl: 'https://perdana-web.vercel.app/',
            actionLabel: 'Verifikasi Nominal (PPK)',
            footerNote: 'Silakan periksa kembali nominal hasil revisi melalui akun PPK di PERDANA.',
          });
        }
      } catch {
        // Non-blocking
      }

      await appendAuditLog(
        session.kodeUser,
        session.nama,
        'Ajukan Ulang Pembayaran',
        existing.kodePembayaran,
        `Revisi pembayaran diajukan ulang ke PPK: Rp ${totalKeseluruhan.toLocaleString('id-ID')}`
      );

      return NextResponse.json({
        ok: true,
        message: `Revisi pembayaran ${existing.kodePembayaran} berhasil diajukan ulang ke PPK.`,
      });
    }

    if (action === 'updateStatus') {
      const id = Number(body.id);
      const statusBaru = String(body.status || '');
      const catatanPenolakan = String(body.catatanPenolakan || '').trim();
      if (!id || !['Disetujui', 'Ditolak'].includes(statusBaru)) {
        return NextResponse.json({ ok: false, message: 'Parameter status pembayaran tidak valid.' }, { status: 400 });
      }
      if (statusBaru === 'Ditolak' && !catatanPenolakan) {
        return NextResponse.json(
          { ok: false, message: 'Tuliskan alasan penolakan PPK terlebih dahulu.' },
          { status: 400 }
        );
      }
      const existing = await prisma.pembayaran.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ ok: false, message: 'Data pembayaran tidak ditemukan.' }, { status: 404 });
      }

      // KHUSUS PPK: Persetujuan/penolakan nominal pembayaran wajib dilakukan oleh PPK
      const actorDb = await prisma.user.findUnique({ where: { id: session.id } });
      if (!isPpkUser(actorDb)) {
        return NextResponse.json(
          {
            ok: false,
            message: 'Persetujuan nominal pembayaran hanya dapat dilakukan oleh PPK.',
          },
          { status: 403 }
        );
      }

      if (existing.createdBy === session.namaLengkap) {
        return NextResponse.json(
          { ok: false, message: 'Pembayaran yang Anda ajukan sendiri harus diproses oleh PPK lain.' },
          { status: 403 }
        );
      }
      if (!existing.status.startsWith('Menunggu')) {
        return NextResponse.json(
          { ok: false, message: `Pembayaran ini sudah berstatus ${existing.status}.` },
          { status: 409 }
        );
      }

      // PPK dapat memverifikasi sekaligus menyesuaikan rincian nominal sebelum menyetujui
      let finalDetailJson = existing.detailBiayaJson;
      let finalTotal = existing.totalKeseluruhan;
      if (Array.isArray(body.detailBiaya) && body.detailBiaya.length > 0) {
        const sanitized = sanitizeBiayaList(body.detailBiaya as PesertaBiayaItem[]);
        finalDetailJson = JSON.stringify(sanitized);
        finalTotal = sanitized.reduce((sum, item) => sum + item.total, 0);
      }

      if (statusBaru === 'Disetujui' && finalTotal <= 0) {
        return NextResponse.json(
          { ok: false, message: 'Nominal total pembayaran harus lebih besar dari Rp 0.' },
          { status: 400 }
        );
      }

      const blocked = await withLock(pembayaranLockKey(existing.kodePengajuan), async (tx) => {
        const paid =
          statusBaru === 'Disetujui' &&
          (await tx.pembayaran.findFirst({
            where: { kodePengajuan: existing.kodePengajuan, status: 'Disetujui', id: { not: id } },
          }));
        if (paid) return `Perjalanan ini sudah dibayar lewat ${paid.kodePembayaran}. Tolak pembayaran ganda ini.`;
        const { count } = await tx.pembayaran.updateMany({
          where: { id, status: existing.status, updatedAt: existing.updatedAt },
          data: {
            status: statusBaru,
            detailBiayaJson: finalDetailJson,
            totalKeseluruhan: finalTotal,
            catatanPenolakan: statusBaru === 'Ditolak' ? catatanPenolakan : '',
            approvedBy: session.namaLengkap,
            approvedAt: new Date(),
          },
        });
        return count === 0 ? 'Pembayaran ini baru saja diubah pengguna lain. Muat ulang lalu periksa kembali.' : null;
      });
      if (blocked) return NextResponse.json({ ok: false, message: blocked }, { status: 409 });

      // Catatan: Pagu DIPA di SIMKAS TIDAK dikurangi otomatis oleh PERDANA.
      // Realisasi di SIMKAS hanya bertambah saat kuitansi dicatat langsung di aplikasi SIMKAS.

      // Kirim notifikasi email otomatis KHUSUS ke peserta perjalanan (non-blocking) saat disetujui PPK
      if (statusBaru === 'Disetujui') {
        try {
          const trip = await prisma.pengajuan.findUnique({
            where: { kodePengajuan: existing.kodePengajuan },
          });
          if (trip) {
            const allUsers = await prisma.user.findMany({
              where: { statusData: 'ACTIVE' },
              select: { namaBelakang: true, namaLengkap: true, email: true },
            });
            const pesertaNames = parseDaftarPeserta(trip.peserta, allUsers);
            const emails: string[] = [];
            for (const nama of pesertaNames) {
              const matched = cariUserDiList(nama, allUsers);
              if (matched?.email && matched.email.includes('@')) emails.push(matched.email);
            }
            if (emails.length > 0) {
              await sendPerdanaNotificationEmail({
                to: emails,
                badge: 'Disetujui PPK',
                badgeColor: '#059669',
                title: `Nominal Pembayaran Disetujui PPK: ${trip.judul}`,
                subject: `[PERDANA] Pembayaran Disetujui PPK — ${existing.kodePembayaran}`,
                rows: [
                  ['Kode Pembayaran', existing.kodePembayaran],
                  ['Nomor ST', trip.nomorSt || existing.kodePengajuan],
                  ['MAK / Sumber Dana', `${existing.akunBelanja} (${existing.sumberDana})`],
                  ['Nominal Disetujui', formatRupiah(finalTotal)],
                  ['Disetujui PPK', session.namaLengkap],
                ],
                actionUrl: 'https://perdana-web.vercel.app/',
                actionLabel: 'Buka Aplikasi PERDANA',
                footerNote: 'Dokumen RPD dan Kuitansi resmi kini sudah dapat dicetak melalui menu Pembayaran.',
              });
            }
          }
        } catch {
          // Non-blocking
        }
      }

      await appendAuditLog(
        session.kodeUser,
        session.nama,
        'Update Pembayaran',
        existing.kodePembayaran,
        statusBaru === 'Ditolak'
          ? `Pembayaran Ditolak oleh PPK — Alasan: ${catatanPenolakan}`
          : `Status pembayaran ${statusBaru} oleh PPK (Rp ${finalTotal.toLocaleString('id-ID')})`
      );

      return NextResponse.json({
        ok: true,
        message:
          statusBaru === 'Disetujui'
            ? `Nominal pembayaran ${formatRupiah(finalTotal)} disetujui PPK! RPD & Kuitansi siap dicetak.`
            : 'Pengajuan pembayaran ditolak oleh PPK.',
      });
    }

    // Create new PMK payment submission -> Menunggu PPK
    if (!(await canManagePembayaran(session))) {
      return NextResponse.json(
        { ok: false, message: 'Anda tidak memiliki hak untuk mengajukan pembayaran.' },
        { status: 403 }
      );
    }

    const kodePengajuan = String(body.kodePengajuan || '').trim();
    const detailBiayaRaw: PesertaBiayaItem[] = Array.isArray(body.detailBiaya) ? body.detailBiaya : [];

    if (!kodePengajuan || detailBiayaRaw.length === 0) {
      return NextResponse.json(
        { ok: false, message: 'Pilih perjalanan dinas dan lengkapi rincian biaya peserta.' },
        { status: 400 }
      );
    }

    // Verify Laporan TTD Basah is complete
    const completedReports = await prisma.laporan.findMany({
      where: { status: { contains: 'Selesai' } },
    });
    const hasCompletedReport = completedReports.some((r) =>
      r.pengajuanIds
        .split(',')
        .map((s) => s.trim())
        .includes(kodePengajuan)
    );
    if (!hasCompletedReport) {
      return NextResponse.json(
        { ok: false, message: 'Pembayaran hanya dapat diajukan setelah Laporan TTD Basah berstatus Selesai.' },
        { status: 400 }
      );
    }

    const sanitized = sanitizeBiayaList(detailBiayaRaw);
    const totalKeseluruhan = sanitized.reduce((sum, item) => sum + item.total, 0);
    if (totalKeseluruhan <= 0) {
      return NextResponse.json(
        { ok: false, message: 'Total biaya pembayaran harus lebih besar dari Rp 0.' },
        { status: 400 }
      );
    }

    // PPK tidak boleh menyetujui ajuannya sendiri, jadi tanpa PPK lain ajuan ini akan macet selamanya.
    const activeUsers = await prisma.user.findMany({ where: { statusData: 'ACTIVE' } });
    if (!activeUsers.some((u) => isPpkUser(u) && u.id !== session.id)) {
      return NextResponse.json(
        { ok: false, message: 'Tidak ada PPK lain yang dapat menyetujui. Minta Bendahara atau Admin yang mengajukan.' },
        { status: 400 }
      );
    }

    const namaPpkVal = String(body.namaPpk || 'NANANG SETIADI, S.Sos');
    const nipPpkVal = String(body.nipPpk || '19740210 200212 1 005');

    const result = await createWithNextCode('pembayaran', 'PMB', (kodePembayaran) =>
      withLock(pembayaranLockKey(kodePengajuan), async (tx) => {
        const existing = await tx.pembayaran.findFirst({ where: { kodePengajuan }, orderBy: { id: 'desc' } });
        if (existing) return { existing };
        if (!(await stBerlaku(tx, kodePengajuan))) return { message: ST_TIDAK_BERLAKU };
        await tx.pembayaran.create({
          data: {
            kodePembayaran,
            kodePengajuan,
            detailBiayaJson: JSON.stringify(sanitized),
            totalKeseluruhan,
            sumberDana: String(body.sumberDana || 'APBN (DIPA KPU)'),
            akunBelanja: String(body.akunBelanja || '524111'),
            kodeKegiatan: String(body.kodeKegiatan || '-'),
            namaPpk: namaPpkVal,
            nipPpk: nipPpkVal,
            namaBendahara: String(body.namaBendahara || 'ERI SOPYAN'),
            nipBendahara: String(body.nipBendahara || '19740705 201407 1 003'),
            status: 'Menunggu PPK',
            createdBy: session.namaLengkap,
          },
        });
        return { kodePembayaran };
      })
    );
    if (!result.kodePembayaran) {
      return NextResponse.json(
        {
          ok: false,
          message:
            result.message ??
            (result.existing?.status === 'Ditolak'
              ? `Pembayaran ${result.existing.kodePembayaran} untuk perjalanan ini ditolak PPK. Perbaiki lewat tombol Ajukan Ulang.`
              : `Perjalanan ${kodePengajuan} sudah masuk ke proses pembayaran (${result.existing?.kodePembayaran}).`),
        },
        { status: 400 }
      );
    }
    const kodePembayaran = result.kodePembayaran;

    // Kirim notifikasi email non-blocking ke PPK agar segera memverifikasi nominal
    try {
      const [trip, allUsers] = await Promise.all([
        prisma.pengajuan.findUnique({ where: { kodePengajuan } }),
        prisma.user.findMany({ where: { statusData: 'ACTIVE' } }),
      ]);
      const ppkEmails = allUsers
        .filter((u) => isPpkUser(u) && u.email && u.email.includes('@'))
        .map((u) => u.email);
      if (ppkEmails.length > 0) {
        await sendPerdanaNotificationEmail({
          to: ppkEmails,
          badge: 'Menunggu Persetujuan PPK',
          badgeColor: '#D97706',
          title: `Verifikasi Nominal Pembayaran: ${trip?.judul || kodePengajuan}`,
          subject: `[PERDANA] Persetujuan Nominal PPK — ${kodePembayaran} (${formatRupiah(totalKeseluruhan)})`,
          rows: [
            ['Kode Pembayaran', kodePembayaran],
            ['Nomor ST', trip?.nomorSt || kodePengajuan],
            ['MAK / Sumber Dana', `${String(body.akunBelanja || '524111')} (${String(body.sumberDana || 'APBN')})`],
            ['Nominal Diajukan', formatRupiah(totalKeseluruhan)],
            ['Diajukan Oleh', session.namaLengkap],
          ],
          actionUrl: 'https://perdana-web.vercel.app/',
          actionLabel: 'Buka Menu Pembayaran (PPK)',
          footerNote: 'Silakan periksa dan setujui nominal pembayaran melalui akun PPK di aplikasi PERDANA.',
        });
      }
    } catch {
      // Non-blocking
    }

    await appendAuditLog(
      session.kodeUser,
      session.nama,
      'Create Pembayaran',
      kodePembayaran,
      `Usulan pembayaran menunggu persetujuan PPK [${body.sumberDana} / MAK ${body.akunBelanja}]: Rp ${totalKeseluruhan.toLocaleString('id-ID')}`
    );

    return NextResponse.json({
      ok: true,
      message: `Pengajuan pembayaran ${kodePembayaran} berhasil dikirim (Menunggu Persetujuan PPK).`,
      kodePembayaran,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal menyimpan pembayaran: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
