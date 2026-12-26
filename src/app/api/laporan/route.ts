import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { appendAuditLog } from '@/lib/app-data';
import { createWithNextCode, withLock } from '@/lib/db-guard';
import { MAX_FOTO_LAPORAN, MIN_FOTO_LAPORAN } from '@/lib/foto-laporan';
import { isUserParticipantInTrip } from '@/lib/perdana';

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const action = String(body.action || 'create');

    if (action === 'uploadTtd') {
      const id = Number(body.id);
      const finalTtdDocId = Number(body.finalTtdDocId);
      const finalTtdFileName = String(body.finalTtdFileName || 'SCAN_TTD.pdf');
      if (!id || !finalTtdDocId) {
        return NextResponse.json({ ok: false, message: 'Dokumen scan TTD basah wajib diunggah.' }, { status: 400 });
      }

      const existing = await prisma.laporan.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ ok: false, message: 'Laporan tidak ditemukan.' }, { status: 404 });
      }

      if (existing.status.includes('Selesai') && session.role !== 'Admin') {
        return NextResponse.json(
          { ok: false, message: 'Laporan ini sudah Selesai. Hanya Admin yang dapat mengganti scan TTD.' },
          { status: 409 }
        );
      }

      const [trips, activeUsers, doc] = await Promise.all([
        prisma.pengajuan.findMany({
          where: { kodePengajuan: { in: existing.pengajuanIds.split(',').map((s) => s.trim()) } },
          select: { peserta: true, createdBy: true, status: true },
        }),
        prisma.user.findMany({
          where: { statusData: 'ACTIVE' },
          select: { id: true, kodeUser: true, namaBelakang: true, namaLengkap: true },
        }),
        prisma.document.findUnique({
          where: { id: finalTtdDocId },
          select: { category: true, uploadedBy: true },
        }),
      ]);
      if (trips.length > 0 && trips.every((t) => t.status === 'Dibatalkan')) {
        return NextResponse.json(
          { ok: false, message: 'Surat Tugas perjalanan ini sudah dibatalkan, jadi laporannya tidak dapat diselesaikan.' },
          { status: 409 }
        );
      }
      const canUpload =
        session.role === 'Admin' ||
        session.role === 'Sekretaris' ||
        existing.createdBy === session.namaLengkap ||
        trips.some(
          (t) =>
            t.createdBy === session.namaLengkap || isUserParticipantInTrip(session, t.peserta, activeUsers)
        );
      if (!canUpload) {
        return NextResponse.json(
          { ok: false, message: 'Hanya peserta, pembuat laporan, Sekretaris, atau Admin yang dapat mengunggah scan TTD.' },
          { status: 403 }
        );
      }
      if (!doc || doc.category !== 'SCAN_TTD' || doc.uploadedBy !== session.namaLengkap) {
        return NextResponse.json(
          { ok: false, message: 'Berkas scan TTD tidak ditemukan. Silakan unggah ulang.' },
          { status: 400 }
        );
      }

      await prisma.laporan.update({
        where: { id },
        data: {
          finalTtdDocId,
          finalTtdFileName,
          status: 'Selesai (Telah di-TTD)',
        },
      });

      await appendAuditLog(
        session.kodeUser,
        session.nama,
        'Upload TTD Laporan',
        existing.kodeLaporan,
        `Dokumen final TTD basah diunggah (${finalTtdFileName}) — Laporan disahkan`
      );

      return NextResponse.json({
        ok: true,
        message: 'Dokumen Final TTD Basah berhasil diunggah. Laporan kini berstatus Selesai.',
      });
    }

    // Create new report combining 1 or 2 approved Pengajuan
    const pengajuanCodes: string[] = Array.isArray(body.pengajuanIds)
      ? [...new Set<string>(body.pengajuanIds.map(String).filter(Boolean))]
      : [];
    const deskripsi = String(body.deskripsi || '').trim();

    if (pengajuanCodes.length === 0 || pengajuanCodes.length > 2) {
      return NextResponse.json(
        { ok: false, message: 'Pilih minimal 1 dan maksimal 2 perjalanan dinas yang telah disetujui.' },
        { status: 400 }
      );
    }

    if (!deskripsi) {
      return NextResponse.json({ ok: false, message: 'Deskripsi hasil kegiatan wajib diisi.' }, { status: 400 });
    }

    const fotoIds: number[] = Array.isArray(body.fotoDocIds)
      ? [...new Set<number>(body.fotoDocIds.map(Number).filter((id: number) => Number.isInteger(id) && id > 0))]
      : [];
    if (fotoIds.length < MIN_FOTO_LAPORAN || fotoIds.length > MAX_FOTO_LAPORAN) {
      return NextResponse.json(
        { ok: false, message: `Unggah minimal ${MIN_FOTO_LAPORAN} dan maksimal ${MAX_FOTO_LAPORAN} foto kegiatan.` },
        { status: 400 }
      );
    }
    const fotoDocs = await prisma.document.findMany({
      where: {
        id: { in: fotoIds },
        category: 'DOKUMENTASI',
        uploadedBy: session.namaLengkap,
        mimeType: { startsWith: 'image/' },
      },
      select: { id: true, fileName: true },
    });
    if (fotoDocs.length !== fotoIds.length) {
      return NextResponse.json(
        { ok: false, message: 'Foto kegiatan harus berupa JPG, PNG, atau WEBP. Silakan unggah ulang.' },
        { status: 400 }
      );
    }

    const selectedTrips = await prisma.pengajuan.findMany({
      where: { kodePengajuan: { in: pengajuanCodes }, status: 'Disetujui' },
    });

    if (selectedTrips.length !== pengajuanCodes.length) {
      return NextResponse.json(
        { ok: false, message: 'Semua perjalanan dinas yang dipilih harus berstatus Disetujui.' },
        { status: 400 }
      );
    }

    const uniqueTitles = [...new Set(selectedTrips.map((t) => t.judul.trim()).filter(Boolean))];
    const judulGabungan =
      String(body.judulGabungan || '').trim() || uniqueTitles.join(' & ');

    // Cegah pembuatan laporan ganda untuk perjalanan yang sudah pernah dibuat laporannya
    const result = await createWithNextCode('laporan', 'LPR', (kodeLaporan) =>
      withLock('laporan', async (tx) => {
        const existingReports = await tx.laporan.findMany({ select: { pengajuanIds: true } });
        const alreadyReported = new Set(
          existingReports.flatMap((r) => r.pengajuanIds.split(',').map((s) => s.trim()))
        );
        const duplicateCodes = pengajuanCodes.filter((code) => alreadyReported.has(code));
        if (duplicateCodes.length > 0) return { duplicateCodes };

        await tx.laporan.create({
          data: {
            kodeLaporan,
            pengajuanIds: selectedTrips.map((t) => t.kodePengajuan).join(','),
            judulGabungan,
            deskripsi,
            fotoDocId: fotoIds[0],
            fotoFileName: fotoDocs.find((d) => d.id === fotoIds[0])?.fileName || '',
            foto2DocId: fotoIds[1],
            foto3DocId: fotoIds[2] ?? null,
            hotelDocId: body.hotelDocId ? Number(body.hotelDocId) : null,
            hotelFileName: String(body.hotelFileName || ''),
            bensinDocId: body.bensinDocId ? Number(body.bensinDocId) : null,
            bensinFileName: String(body.bensinFileName || ''),
            lainDocId: body.lainDocId ? Number(body.lainDocId) : null,
            lainFileName: String(body.lainFileName || ''),
            status: 'Menunggu TTD Basah',
            createdBy: session.namaLengkap,
          },
        });
        return { kodeLaporan };
      })
    );
    if (!result.kodeLaporan) {
      return NextResponse.json(
        {
          ok: false,
          message: `Perjalanan ${result.duplicateCodes?.join(', ')} sudah memiliki Laporan Perjalanan Dinas dan tidak dapat dibuat laporan kembali.`,
        },
        { status: 400 }
      );
    }
    const kodeLaporan = result.kodeLaporan;

    await appendAuditLog(
      session.kodeUser,
      session.nama,
      'Create Laporan',
      kodeLaporan,
      `Laporan perjalanan diajukan untuk ${pengajuanCodes.join(', ')}`
    );

    return NextResponse.json({
      ok: true,
      message: `Laporan ${kodeLaporan} berhasil dibuat. Silakan cetak draft & unggah scan TTD basah.`,
      kodeLaporan,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal memproses laporan: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
