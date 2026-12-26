import { after, NextRequest, NextResponse } from 'next/server';
import type { Pengajuan } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { appendAuditLog } from '@/lib/app-data';
import { ambilDasarSt } from '@/lib/dasar-st-db';
import { createWithNextCode, pembayaranLockKey, withLock } from '@/lib/db-guard';
import { sendPerdanaNotificationEmail } from '@/lib/mailer';
import { terbitkanNomorSt } from '@/lib/nomor-st';
import { getVerificationUrl } from '@/lib/notifications';
import { kirimEmailPengajuanMenunggu } from '@/lib/pengajuan-email';
import {
  bisaMemutuskanSt,
  cariUserDiList,
  checkScheduleConflicts,
  formatTanggalIndo,
  isKomisionerUser,
  isTanggalIso,
  normalizeKategori,
  parseDaftarPeserta,
  sortPesertaByHierarki,
} from '@/lib/perdana';
import type { PengajuanItem } from '@/lib/types';

/** Kegagalan email tidak membatalkan keputusan yang sudah tersimpan. */
async function kirimEmailPeserta(
  trip: Pengajuan,
  users: { namaBelakang: string; namaLengkap: string; email: string }[],
  isi: {
    badge: string;
    badgeColor: string;
    title: string;
    subject: string;
    nomorSt: string;
    alasan?: string;
    footerNote: string;
  }
): Promise<void> {
  try {
    const peserta = parseDaftarPeserta(trip.peserta, users);
    const emails: string[] = [];
    for (const nama of peserta) {
      const matched = cariUserDiList(nama, users);
      if (matched?.email) emails.push(matched.email);
    }
    if (emails.length === 0) return;
    const tanggalLabel =
      trip.tglBerangkat === trip.tglKembali
        ? formatTanggalIndo(trip.tglBerangkat)
        : `${formatTanggalIndo(trip.tglBerangkat)} s.d. ${formatTanggalIndo(trip.tglKembali)}`;
    await sendPerdanaNotificationEmail({
      to: emails,
      badge: isi.badge,
      badgeColor: isi.badgeColor,
      title: isi.title,
      subject: isi.subject,
      rows: [
        ['Nomor ST', isi.nomorSt || '-'],
        ['Kode Pengajuan', trip.kodePengajuan],
        ...(isi.alasan ? [['Alasan Pembatalan', isi.alasan] as [string, string]] : []),
        ['Tujuan', trip.tujuan],
        ['Tanggal', tanggalLabel],
        ['Kategori', trip.kategori],
        ['Peserta', peserta.join(', ')],
      ],
      actionUrl: getVerificationUrl(trip.kodePengajuan),
      actionLabel: 'Lihat Halaman Verifikasi Dokumen',
      footerNote: isi.footerNote,
    });
  } catch {
    // Non-blocking
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const action = String(body.action || 'create');

    if (action === 'checkConflict') {
      const pesertaList: string[] = Array.isArray(body.peserta)
        ? body.peserta.map(String)
        : parseDaftarPeserta(body.peserta);
      const tglBerangkat = String(body.tglBerangkat || '');
      const tglKembali = String(body.tglKembali || '');
      const excludeKode = body.excludeKode ? String(body.excludeKode) : undefined;

      const existingRaw = await prisma.pengajuan.findMany();
      const existing: PengajuanItem[] = existingRaw.map((p) => ({
        ...p,
        approvedAt: p.approvedAt ? p.approvedAt.toISOString() : null,
        dibatalkanAt: p.dibatalkanAt ? p.dibatalkanAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
      }));

      const conflicts = checkScheduleConflicts(pesertaList, tglBerangkat, tglKembali, existing, excludeKode);
      return NextResponse.json({ ok: true, conflicts });
    }

    if (action === 'delete') {
      const id = Number(body.id);
      if (!id) {
        return NextResponse.json({ ok: false, message: 'ID pengajuan tidak valid.' }, { status: 400 });
      }
      const existing = await prisma.pengajuan.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ ok: false, message: 'Pengajuan tidak ditemukan.' }, { status: 404 });
      }
      const isAdmin = session.role === 'Admin';
      const isPending = existing.status.startsWith('Menunggu');
      if (!isAdmin && !isPending) {
        return NextResponse.json(
          { ok: false, message: 'Hanya Admin yang dapat menghapus pengajuan yang sudah diproses.' },
          { status: 403 }
        );
      }
      const canDelete =
        isAdmin ||
        session.role === 'Sekretaris' ||
        existing.createdBy === session.namaLengkap;
      if (!canDelete) {
        return NextResponse.json(
          { ok: false, message: 'Anda tidak memiliki izin untuk menghapus pengajuan ini.' },
          { status: 403 }
        );
      }

      // Bersihkan data Pembayaran & Laporan terkait agar tidak ada data yatim (orphan)
      const deletedPembayaran = await prisma.pembayaran.deleteMany({
        where: { kodePengajuan: existing.kodePengajuan },
      });

      const allLaporan = await prisma.laporan.findMany({
        where: { pengajuanIds: { contains: existing.kodePengajuan } },
      });
      let deletedLaporanCount = 0;
      for (const lap of allLaporan) {
        const remainingIds = lap.pengajuanIds
          .split(',')
          .map((x) => x.trim())
          .filter((x) => x && x !== existing.kodePengajuan);
        if (remainingIds.length === 0) {
          await prisma.laporan.delete({ where: { id: lap.id } });
          deletedLaporanCount++;
        } else {
          await prisma.laporan.update({
            where: { id: lap.id },
            data: { pengajuanIds: remainingIds.join(', ') },
          });
        }
      }

      if (existing.undanganDocId) {
        await prisma.document.deleteMany({ where: { id: existing.undanganDocId } });
      }

      await prisma.pengajuan.delete({ where: { id } });
      await appendAuditLog(
        session.kodeUser,
        session.nama,
        isPending ? 'Batalkan Pengajuan' : 'Hapus Pengajuan (Admin)',
        existing.kodePengajuan,
        `Pengajuan "${existing.judul}" [${existing.status}] dihapus${
          deletedLaporanCount > 0 || deletedPembayaran.count > 0
            ? ` (terkait: ${deletedLaporanCount} laporan, ${deletedPembayaran.count} pembayaran)`
            : ''
        }`
      );
      return NextResponse.json({
        ok: true,
        message: isPending
          ? `Pengajuan ${existing.kodePengajuan} berhasil dibatalkan.`
          : `Pengajuan ${existing.kodePengajuan} beserta data terkait berhasil dihapus.`,
      });
    }

    if (action === 'update') {
      const id = Number(body.id);
      if (!id) {
        return NextResponse.json({ ok: false, message: 'ID pengajuan tidak valid.' }, { status: 400 });
      }
      const existing = await prisma.pengajuan.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ ok: false, message: 'Pengajuan tidak ditemukan.' }, { status: 404 });
      }
      const isResubmit = existing.status === 'Ditolak';
      if (!existing.status.startsWith('Menunggu') && !isResubmit) {
        return NextResponse.json(
          { ok: false, message: 'Pengajuan yang sudah Disetujui tidak dapat diedit.' },
          { status: 400 }
        );
      }
      const canEdit =
        session.role === 'Admin' ||
        session.role === 'Sekretaris' ||
        existing.createdBy === session.namaLengkap;
      if (!canEdit) {
        return NextResponse.json(
          { ok: false, message: 'Anda tidak memiliki izin untuk mengedit pengajuan ini.' },
          { status: 403 }
        );
      }

      const judul = String(body.judul || '').trim();
      const kategori = normalizeKategori(body.kategori);
      const tujuan = String(body.tujuan || '').trim();
      const deskripsi = String(body.deskripsi || '').trim();
      const tglBerangkat = String(body.tglBerangkat || '').trim();
      const tglKembali = String(body.tglKembali || '').trim();
      const transportasi = String(body.transportasi || 'Kendaraan Dinas').trim();
      const paket = String(body.paket || 'Perjalanan Dinas Biasa').trim();
      const alamat = String(body.alamat || '-').trim();
      const rawPeserta: string[] = Array.isArray(body.peserta)
        ? body.peserta.map(String).filter(Boolean)
        : parseDaftarPeserta(body.peserta);

      if (!judul || !tujuan || !tglBerangkat || !tglKembali || rawPeserta.length === 0) {
        return NextResponse.json(
          { ok: false, message: 'Judul, tujuan, tanggal berangkat/kembali, dan minimal 1 peserta wajib diisi.' },
          { status: 400 }
        );
      }
      if (!isTanggalIso(tglBerangkat) || !isTanggalIso(tglKembali)) {
        return NextResponse.json({ ok: false, message: 'Tanggal berangkat/kembali tidak valid.' }, { status: 400 });
      }
      if (new Date(tglKembali) < new Date(tglBerangkat)) {
        return NextResponse.json(
          { ok: false, message: 'Tanggal kembali tidak boleh lebih awal dari tanggal berangkat.' },
          { status: 400 }
        );
      }

      const allUsers = await prisma.user.findMany({ where: { statusData: 'ACTIVE' } });
      const mappedUsers = allUsers.map((u) => ({
        namaBelakang: u.namaBelakang,
        namaLengkap: u.namaLengkap,
        jabatan: u.jabatan,
        tingkatJabatan: u.tingkatJabatan,
        golongan: u.golongan,
        statusKepegawaian: u.statusKepegawaian,
        isKomisaris: u.isKomisaris,
      }));

      const isKomisionerKategori = kategori.toLowerCase().includes('komisioner');
      for (const namaPeserta of rawPeserta) {
        const matched = cariUserDiList(namaPeserta, mappedUsers);
        if (!matched) continue;
        const pesertaKomisioner = isKomisionerUser(matched);
        if (isKomisionerKategori && !pesertaKomisioner) {
          return NextResponse.json(
            { ok: false, message: `Peserta "${matched.namaLengkap}" adalah pegawai Sekretariat (tidak boleh digabung di ST Komisioner).` },
            { status: 400 }
          );
        }
        if (!isKomisionerKategori && pesertaKomisioner) {
          return NextResponse.json(
            { ok: false, message: `Peserta "${matched.namaLengkap}" adalah Komisioner KPU (harus pada ST Komisioner terpisah).` },
            { status: 400 }
          );
        }
      }

      const sortedPeserta = sortPesertaByHierarki(rawPeserta, mappedUsers);

      const otherTripsRaw = await prisma.pengajuan.findMany({
        where: { status: { not: 'Ditolak' }, id: { not: existing.id } },
      });
      const otherTrips: PengajuanItem[] = otherTripsRaw.map((p) => ({
        ...p,
        approvedAt: p.approvedAt ? p.approvedAt.toISOString() : null,
        dibatalkanAt: p.dibatalkanAt ? p.dibatalkanAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
      }));
      const conflicts = checkScheduleConflicts(
        sortedPeserta,
        tglBerangkat,
        tglKembali,
        otherTrips,
        existing.kodePengajuan,
        mappedUsers
      );
      const allowAdminOverride = Boolean(body.allowOverlap) && session.role === 'Admin';
      if (conflicts.length > 0 && !allowAdminOverride) {
        const sample = conflicts[0];
        return NextResponse.json(
          {
            ok: false,
            conflicts,
            message: `Bentrok jadwal terdeteksi: ${sample.nama} sudah terjadwal pada ${sample.nomorSt || sample.kodePengajuan} (${sample.tujuan}, ${sample.tglBerangkat} s.d. ${sample.tglKembali}).`,
          },
          { status: 409 }
        );
      }

      const statusBaru = kategori === 'Sekretariat' ? 'Menunggu Sekretaris' : 'Menunggu Admin';
      await prisma.pengajuan.update({
        where: { id },
        data: {
          judul,
          kategori,
          tujuan,
          deskripsi,
          tglBerangkat,
          tglKembali,
          transportasi,
          paket,
          alamat,
          peserta: sortedPeserta.join('; '),
          status: statusBaru,
          ...(isResubmit
            ? {
                catatanPenolakan: '',
                approvedBy: '',
                approvedAt: null,
              }
            : {}),
          ...(body.undanganDocId
            ? {
                undanganDocId: Number(body.undanganDocId),
                undanganFileName: String(body.undanganFileName || ''),
              }
            : {}),
        },
      });

      await appendAuditLog(
        session.kodeUser,
        session.nama,
        isResubmit ? 'Ajukan Ulang Pengajuan' : 'Edit Pengajuan',
        existing.kodePengajuan,
        isResubmit
          ? `Mengajukan ulang "${judul}" (${sortedPeserta.length} peserta) -> ${statusBaru}`
          : `Memperbarui usulan "${judul}" (${sortedPeserta.length} peserta)`
      );

      // Ganti kategori memindahkan pengajuan ke pejabat lain, jadi pejabat itu juga perlu diberi tahu
      if (isResubmit || kategori !== existing.kategori) {
        after(() =>
          kirimEmailPengajuanMenunggu(
            { kodePengajuan: existing.kodePengajuan, judul, kategori, tujuan, tglBerangkat, tglKembali, peserta: sortedPeserta },
            allUsers,
            session,
            isResubmit
          )
        );
      }

      return NextResponse.json({
        ok: true,
        message: isResubmit
          ? `Pengajuan ${existing.kodePengajuan} berhasil diajukan ulang (${statusBaru}).`
          : `Pengajuan ${existing.kodePengajuan} berhasil diperbarui.`,
      });
    }

    if (action === 'updateStatus') {
      const id = Number(body.id);
      const statusBaru = String(body.status || '');
      const catatanPenolakan = String(body.catatanPenolakan || '').trim();
      if (!id || !['Disetujui', 'Ditolak'].includes(statusBaru)) {
        return NextResponse.json({ ok: false, message: 'Parameter status pengajuan tidak valid.' }, { status: 400 });
      }
      if (statusBaru === 'Ditolak' && !catatanPenolakan) {
        return NextResponse.json(
          { ok: false, message: 'Tuliskan alasan penolakan pengajuan terlebih dahulu.' },
          { status: 400 }
        );
      }

      const existing = await prisma.pengajuan.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ ok: false, message: 'Pengajuan tidak ditemukan.' }, { status: 404 });
      }

      const actorDb = await prisma.user.findUnique({ where: { id: session.id } });
      if (session.role !== 'Admin' && !bisaMemutuskanSt(actorDb, existing.kategori)) {
        return NextResponse.json(
          { ok: false, message: 'Anda tidak memiliki wewenang untuk menyetujui/menolak kategori ini.' },
          { status: 403 }
        );
      }

      if (!existing.status.startsWith('Menunggu')) {
        return NextResponse.json(
          { ok: false, message: `Pengajuan ini sudah berstatus ${existing.status}.` },
          { status: 409 }
        );
      }

      const allUsersForApprove = await prisma.user.findMany({ where: { statusData: 'ACTIVE' } });
      const mappedUsersApprove = allUsersForApprove.map((u) => ({
        namaBelakang: u.namaBelakang,
        namaLengkap: u.namaLengkap,
        email: u.email,
      }));

      // Proteksi Anti Double-Trip saat Persetujuan ST (cegah 2 ST disetujui di tanggal bentrok)
      if (statusBaru === 'Disetujui') {
        const otherApprovedRaw = await prisma.pengajuan.findMany({
          where: {
            status: 'Disetujui',
            id: { not: existing.id },
          },
        });
        const otherApproved: PengajuanItem[] = otherApprovedRaw.map((p) => ({
          ...p,
          approvedAt: p.approvedAt ? p.approvedAt.toISOString() : null,
          dibatalkanAt: p.dibatalkanAt ? p.dibatalkanAt.toISOString() : null,
          createdAt: p.createdAt.toISOString(),
        }));
        const pesertaListApprove = parseDaftarPeserta(existing.peserta, mappedUsersApprove);
        const conflicts = checkScheduleConflicts(
          pesertaListApprove,
          existing.tglBerangkat,
          existing.tglKembali,
          otherApproved,
          existing.kodePengajuan,
          mappedUsersApprove
        );
        if (conflicts.length > 0 && !(body.allowOverlap && session.role === 'Admin')) {
          const sample = conflicts[0];
          return NextResponse.json(
            {
              ok: false,
              conflicts,
              message: `Tidak dapat menyetujui ST: ${sample.nama} sudah memiliki ST disetujui (${sample.nomorSt || sample.kodePengajuan}) pada ${sample.tglBerangkat} s.d. ${sample.tglKembali}.`,
            },
            { status: 409 }
          );
        }
      }

      // Klaim status lebih dulu agar dua persetujuan bersamaan tidak menerbitkan dua nomor ST
      const claimed = await prisma.pengajuan.updateMany({
        where: { id, status: existing.status, updatedAt: existing.updatedAt },
        data: { status: statusBaru },
      });
      if (claimed.count === 0) {
        return NextResponse.json(
          { ok: false, message: 'Pengajuan ini baru saja diubah pengguna lain. Muat ulang lalu periksa kembali.' },
          { status: 409 }
        );
      }

      let nomorSt = existing.nomorSt;
      let nomorSppd = existing.nomorSppd;

      try {
        if (statusBaru === 'Disetujui' && !nomorSt) {
          // Aturan urutan nomor (per tahun, dan bersama sejak 2027) ada di lib/nomor-st
          ({ nomorSt, nomorSppd } = await terbitkanNomorSt(existing.kategori));
        }

        await prisma.pengajuan.update({
          where: { id },
          data: {
            status: statusBaru,
            nomorSt,
            nomorSppd,
            // Dasar disimpan bersama ST agar perubahan berikutnya tidak mengubah ST yang sudah terbit
            ...(statusBaru === 'Disetujui' ? { dasarSt: (await ambilDasarSt()).join('\n') } : {}),
            catatanPenolakan: statusBaru === 'Ditolak' ? catatanPenolakan : '',
            approvedBy: session.namaLengkap,
            approvedAt: new Date(),
          },
        });
      } catch (err) {
        await prisma.pengajuan.update({ where: { id }, data: { status: existing.status } });
        throw err;
      }

      // Kirim notifikasi email otomatis ke peserta (non-blocking) saat ST disetujui
      if (statusBaru === 'Disetujui') {
        await kirimEmailPeserta(existing, mappedUsersApprove, {
          badge: 'ST Disetujui',
          badgeColor: '#059669',
          title: `Surat Tugas Terbit: ${existing.judul}`,
          subject: `[PERDANA] Surat Tugas Disetujui — ${nomorSt || existing.kodePengajuan}`,
          nomorSt,
          footerNote: 'Dokumen ST & SPPD resmi sudah siap dicetak melalui aplikasi PERDANA.',
        });
      }

      await appendAuditLog(
        session.kodeUser,
        session.nama,
        `Update Status Pengajuan`,
        existing.kodePengajuan,
        statusBaru === 'Ditolak'
          ? `Pengajuan Ditolak — Alasan: ${catatanPenolakan}`
          : `Status menjadi ${statusBaru}${nomorSt ? ` (No. ST: ${nomorSt})` : ''}`
      );

      return NextResponse.json({
        ok: true,
        message:
          statusBaru === 'Disetujui'
            ? `Pengajuan disetujui! Nomor ST ${nomorSt} & SPPD siap dicetak.`
            : 'Pengajuan telah ditolak.',
        nomorSt,
        nomorSppd,
      });
    }

    if (action === 'batalkanSt') {
      const id = Number(body.id);
      const alasan = String(body.alasan || '').trim().slice(0, 500);
      if (!id || !alasan) {
        return NextResponse.json(
          { ok: false, message: 'Tuliskan alasan pembatalan Surat Tugas terlebih dahulu.' },
          { status: 400 }
        );
      }
      const existing = await prisma.pengajuan.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ ok: false, message: 'Pengajuan tidak ditemukan.' }, { status: 404 });
      }
      const actorDb = await prisma.user.findUnique({ where: { id: session.id } });
      if (session.role !== 'Admin' && !bisaMemutuskanSt(actorDb, existing.kategori)) {
        return NextResponse.json(
          { ok: false, message: 'Anda tidak memiliki wewenang untuk membatalkan Surat Tugas kategori ini.' },
          { status: 403 }
        );
      }

      const blocked = await withLock(pembayaranLockKey(existing.kodePengajuan), async (tx) => {
        const bayar = await tx.pembayaran.findFirst({
          where: { kodePengajuan: existing.kodePengajuan, status: { not: 'Ditolak' } },
        });
        if (bayar?.status === 'Disetujui') {
          return `Surat Tugas ini sudah dibayar lewat ${bayar.kodePembayaran}, jadi tidak dapat dibatalkan.`;
        }
        if (bayar) {
          return `Pembayaran ${bayar.kodePembayaran} masih menunggu PPK. Minta PPK menolaknya dulu, lalu batalkan Surat Tugas ini.`;
        }
        const { count } = await tx.pengajuan.updateMany({
          where: { id, status: 'Disetujui' },
          data: {
            status: 'Dibatalkan',
            alasanPembatalan: alasan,
            dibatalkanOleh: session.namaLengkap,
            dibatalkanAt: new Date(),
          },
        });
        return count === 0 ? 'Hanya Surat Tugas berstatus Disetujui yang dapat dibatalkan.' : null;
      });
      if (blocked) return NextResponse.json({ ok: false, message: blocked }, { status: 409 });

      await appendAuditLog(
        session.kodeUser,
        session.nama,
        'Batalkan ST',
        existing.kodePengajuan,
        `Surat Tugas ${existing.nomorSt} dibatalkan — Alasan: ${alasan}`
      );

      const users = await prisma.user.findMany({
        where: { statusData: 'ACTIVE' },
        select: { namaBelakang: true, namaLengkap: true, email: true },
      });
      await kirimEmailPeserta(existing, users, {
        badge: 'ST Dibatalkan',
        badgeColor: '#DC2626',
        title: `Surat Tugas Dibatalkan: ${existing.judul}`,
        subject: `[PERDANA] Surat Tugas Dibatalkan — ${existing.nomorSt || existing.kodePengajuan}`,
        nomorSt: existing.nomorSt,
        alasan,
        footerNote: 'ST & SPPD yang sudah dicetak tidak berlaku lagi.',
      });

      return NextResponse.json({
        ok: true,
        message: `Surat Tugas ${existing.nomorSt} dibatalkan. Nomor dan riwayatnya tetap tersimpan.`,
      });
    }

    // Create new pengajuan
    const judul = String(body.judul || '').trim();
    const kategori = normalizeKategori(body.kategori);
    const tujuan = String(body.tujuan || '').trim();
    const deskripsi = String(body.deskripsi || '').trim();
    const tglBerangkat = String(body.tglBerangkat || '').trim();
    const tglKembali = String(body.tglKembali || '').trim();
    const transportasi = String(body.transportasi || 'Kendaraan Dinas').trim();
    const paket = String(body.paket || 'Perjalanan Dinas Biasa').trim();
    const alamat = String(body.alamat || '-').trim();
    const rawPeserta: string[] = Array.isArray(body.peserta)
      ? body.peserta.map(String).filter(Boolean)
      : parseDaftarPeserta(body.peserta);

    if (!judul || !tujuan || !tglBerangkat || !tglKembali || rawPeserta.length === 0) {
      return NextResponse.json(
        { ok: false, message: 'Judul, tujuan, tanggal berangkat/kembali, dan minimal 1 peserta wajib diisi.' },
        { status: 400 }
      );
    }

    if (!isTanggalIso(tglBerangkat) || !isTanggalIso(tglKembali)) {
      return NextResponse.json({ ok: false, message: 'Tanggal berangkat/kembali tidak valid.' }, { status: 400 });
    }
    if (new Date(tglKembali) < new Date(tglBerangkat)) {
      return NextResponse.json(
        { ok: false, message: 'Tanggal kembali tidak boleh lebih awal dari tanggal berangkat.' },
        { status: 400 }
      );
    }

    // Sort participants by official KPU hierarchy & enforce Komisioner vs Sekretariat separation
    const allUsers = await prisma.user.findMany({ where: { statusData: 'ACTIVE' } });
    const mappedUsers = allUsers.map((u) => ({
      namaBelakang: u.namaBelakang,
      namaLengkap: u.namaLengkap,
      jabatan: u.jabatan,
      tingkatJabatan: u.tingkatJabatan,
      golongan: u.golongan,
      statusKepegawaian: u.statusKepegawaian,
      isKomisaris: u.isKomisaris,
    }));

    const isKomisionerKategori = kategori.toLowerCase().includes('komisioner');
    for (const namaPeserta of rawPeserta) {
      const matched = cariUserDiList(namaPeserta, mappedUsers);
      if (!matched) continue;
      const pesertaKomisioner = isKomisionerUser(matched);
      if (isKomisionerKategori && !pesertaKomisioner) {
        return NextResponse.json(
          {
            ok: false,
            message: `Peserta "${matched.namaLengkap}" adalah pegawai Sekretariat. Untuk perjalanan Komisioner, peserta & Nomor ST harus terpisah dari Sekretariat.`,
          },
          { status: 400 }
        );
      }
      if (!isKomisionerKategori && pesertaKomisioner) {
        return NextResponse.json(
          {
            ok: false,
            message: `Peserta "${matched.namaLengkap}" adalah Komisioner KPU. Perjalanan Komisioner harus diajukan terpisah pada kategori Komisioner (Nomor ST & TTD Ketua terpisah).`,
          },
          { status: 400 }
        );
      }
    }

    const sortedPeserta = sortPesertaByHierarki(rawPeserta, mappedUsers);

    // Validasi Anti Double-Trip (server-side guard untuk mencegah temuan BPK/SPIP)
    const existingTripsRaw = await prisma.pengajuan.findMany({
      where: { status: { not: 'Ditolak' } },
    });
    const existingTrips: PengajuanItem[] = existingTripsRaw.map((p) => ({
      ...p,
      approvedAt: p.approvedAt ? p.approvedAt.toISOString() : null,
      dibatalkanAt: p.dibatalkanAt ? p.dibatalkanAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
    }));
    const conflicts = checkScheduleConflicts(
      sortedPeserta,
      tglBerangkat,
      tglKembali,
      existingTrips,
      undefined,
      mappedUsers
    );
    const allowAdminOverride = Boolean(body.allowOverlap) && session.role === 'Admin';
    if (conflicts.length > 0 && !allowAdminOverride) {
      const sample = conflicts[0];
      return NextResponse.json(
        {
          ok: false,
          conflicts,
          message: `Bentrok jadwal terdeteksi (Anti Double-Trip): ${sample.nama} sudah terjadwal pada ${sample.nomorSt || sample.kodePengajuan} (${sample.tujuan}, ${sample.tglBerangkat} s.d. ${sample.tglKembali}). Ubah tanggal atau keluarkan peserta yang bentrok.`,
        },
        { status: 409 }
      );
    }

    const statusAwal = kategori === 'Sekretariat' ? 'Menunggu Sekretaris' : 'Menunggu Admin';

    const { kodePengajuan } = await createWithNextCode('pengajuan', 'PJN', (kodePengajuan) =>
      prisma.pengajuan.create({
        data: {
          kodePengajuan,
          judul,
          kategori,
          tujuan,
          deskripsi,
          tglBerangkat,
          tglKembali,
          transportasi,
          paket,
          alamat,
          peserta: sortedPeserta.join('; '),
          status: statusAwal,
          undanganDocId: body.undanganDocId ? Number(body.undanganDocId) : null,
          undanganFileName: String(body.undanganFileName || ''),
          createdBy: session.namaLengkap,
        },
      })
    );

    await appendAuditLog(
      session.kodeUser,
      session.nama,
      'Create Pengajuan',
      kodePengajuan,
      `Pengajuan baru (${kategori}): ${judul} — ${sortedPeserta.length} peserta`
    );

    // Dikirim setelah respons, agar pengaju tidak menunggu server email
    after(() =>
      kirimEmailPengajuanMenunggu(
        { kodePengajuan, judul, kategori, tujuan, tglBerangkat, tglKembali, peserta: sortedPeserta },
        allUsers,
        session
      )
    );

    return NextResponse.json({
      ok: true,
      message: `Pengajuan ${kodePengajuan} berhasil dikirim (${statusAwal}).`,
      kodePengajuan,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal memproses pengajuan: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
