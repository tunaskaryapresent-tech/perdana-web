import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { appendAuditLog, generateNextCode } from '@/lib/app-data';
import { sendPerdanaNotificationEmail } from '@/lib/mailer';
import { cariUserDiList, formatRupiah, parseDaftarPeserta } from '@/lib/perdana';
import type { PesertaBiayaItem } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const action = String(body.action || 'create');

    if (action === 'updateStatus') {
      if (session.role !== 'Admin') {
        return NextResponse.json({ ok: false, message: 'Hanya Admin yang dapat menyetujui pembayaran.' }, { status: 403 });
      }
      const id = Number(body.id);
      const statusBaru = String(body.status || '');
      if (!id || !['Disetujui', 'Ditolak'].includes(statusBaru)) {
        return NextResponse.json({ ok: false, message: 'Parameter status pembayaran tidak valid.' }, { status: 400 });
      }
      const existing = await prisma.pembayaran.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ ok: false, message: 'Data pembayaran tidak ditemukan.' }, { status: 404 });
      }

      await prisma.pembayaran.update({
        where: { id },
        data: {
          status: statusBaru,
          approvedBy: session.namaLengkap,
          approvedAt: new Date(),
        },
      });

      // Catatan: Pagu DIPA di SIMKAS TIDAK dikurangi otomatis oleh PERDANA.
      // Realisasi di SIMKAS hanya bertambah saat kuitansi dicatat langsung di aplikasi SIMKAS.

      // Kirim notifikasi email otomatis ke peserta (non-blocking) saat pembayaran disetujui
      if (statusBaru === 'Disetujui') {
        try {
          const trip = await prisma.pengajuan.findUnique({
            where: { kodePengajuan: existing.kodePengajuan },
          });
          if (trip) {
            const allUsers = await prisma.user.findMany({
              where: { statusData: { not: 'DELETED' } },
              select: { namaBelakang: true, namaLengkap: true, email: true },
            });
            const pesertaNames = parseDaftarPeserta(trip.peserta, allUsers);
            const emails: string[] = [];
            for (const nama of pesertaNames) {
              const matched = cariUserDiList(nama, allUsers);
              if (matched?.email) emails.push(matched.email);
            }
            if (emails.length > 0) {
              await sendPerdanaNotificationEmail({
                to: emails,
                badge: 'Pembayaran Disetujui',
                badgeColor: '#059669',
                title: `Pembayaran Disetujui: ${trip.judul}`,
                subject: `[PERDANA] Pembayaran Disetujui — ${existing.kodePembayaran}`,
                rows: [
                  ['Kode Pembayaran', existing.kodePembayaran],
                  ['Nomor ST', trip.nomorSt || existing.kodePengajuan],
                  ['MAK / Sumber Dana', `${existing.akunBelanja} (${existing.sumberDana})`],
                  ['Total Pembayaran', formatRupiah(existing.totalKeseluruhan)],
                  ['Disetujui Oleh', session.namaLengkap],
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
        `Status pembayaran menjadi ${statusBaru} (Rp ${existing.totalKeseluruhan.toLocaleString('id-ID')})`
      );

      return NextResponse.json({
        ok: true,
        message:
          statusBaru === 'Disetujui'
            ? 'Pembayaran disetujui! Dokumen RPD & Kuitansi resmi siap dicetak.'
            : 'Pengajuan pembayaran ditolak.',
      });
    }

    // Create new PMK payment submission
    const kodePengajuan = String(body.kodePengajuan || '').trim();
    const detailBiayaRaw: PesertaBiayaItem[] = Array.isArray(body.detailBiaya) ? body.detailBiaya : [];

    if (!kodePengajuan || detailBiayaRaw.length === 0) {
      return NextResponse.json(
        { ok: false, message: 'Pilih perjalanan dinas dan lengkapi rincian biaya peserta.' },
        { status: 400 }
      );
    }

    // Cegah pengajuan pembayaran ganda untuk perjalanan yang sama
    const existingPayment = await prisma.pembayaran.findFirst({
      where: {
        kodePengajuan,
        status: { not: 'Ditolak' },
      },
    });
    if (existingPayment) {
      return NextResponse.json(
        { ok: false, message: `Perjalanan ${kodePengajuan} sudah masuk ke proses pembayaran (${existingPayment.kodePembayaran}).` },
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

    const sanitized: PesertaBiayaItem[] = detailBiayaRaw.map((item) => {
      const harian = Math.max(0, Number(item.harian) || 0);
      const transport = Math.max(0, Number(item.transport) || 0);
      const bensin = Math.max(0, Number(item.bensin) || 0);
      const hotel = Math.max(0, Number(item.hotel) || 0);
      const representasi = Math.max(0, Number(item.representasi) || 0);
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

    const totalKeseluruhan = sanitized.reduce((sum, item) => sum + item.total, 0);
    const kodePembayaran = await generateNextCode('pembayaran', 'PMB');

    await prisma.pembayaran.create({
      data: {
        kodePembayaran,
        kodePengajuan,
        detailBiayaJson: JSON.stringify(sanitized),
        totalKeseluruhan,
        sumberDana: String(body.sumberDana || 'APBN (DIPA KPU)'),
        akunBelanja: String(body.akunBelanja || '524111'),
        kodeKegiatan: String(body.kodeKegiatan || '-'),
        namaPpk: String(body.namaPpk || 'NANANG SETIADI, S.Sos.'),
        nipPpk: String(body.nipPpk || '19740210 200212 1 005'),
        namaBendahara: String(body.namaBendahara || 'ERI SOPYAN'),
        nipBendahara: String(body.nipBendahara || '19740705 201407 1 003'),
        status: 'Menunggu Admin',
        createdBy: session.namaLengkap,
      },
    });

    await appendAuditLog(
      session.kodeUser,
      session.nama,
      'Create Pembayaran',
      kodePembayaran,
      `Pengajuan pembayaran PMK [${body.sumberDana} / MAK ${body.akunBelanja}]: Rp ${totalKeseluruhan.toLocaleString('id-ID')}`
    );

    return NextResponse.json({
      ok: true,
      message: `Pengajuan pembayaran ${kodePembayaran} berhasil dikirim.`,
      kodePembayaran,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal menyimpan pembayaran: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
