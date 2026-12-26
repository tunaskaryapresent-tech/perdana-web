import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { getChatSummary } from '@/lib/chat';
import {
  formatTanggalSingkat,
  getLaporanDeadlineStatus,
  isAdminUser,
  isPejabatNotifReceiver,
  isPpkUser,
  isSekretarisUser,
  isUserParticipantInTrip,
  tanggalHariIni,
} from '@/lib/perdana';

export const dynamic = 'force-dynamic';

export interface PerdanaNotificationItem {
  id: number;
  title: string;
  body: string;
  category: 'pengajuan' | 'laporan' | 'pembayaran';
  timestamp: string;
  isReminder?: boolean;
}

const RELEVANT_ACTIONS = [
  'Create Pengajuan',
  'Ajukan Ulang Pengajuan',
  'Update Status Pengajuan',
  'Batalkan ST',
  'Create Laporan',
  'Upload TTD Laporan',
  'Create Pembayaran',
  'Ajukan Ulang Pembayaran',
  'Update Pembayaran',
];

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const todayIso = tanggalHariIni();

    const [actorDb, logs, allUsers, approvedTripsForReminder, completedReports, chat] = await Promise.all([
      prisma.user.findUnique({ where: { id: session.id } }),
      prisma.auditLog.findMany({
        where: { action: { in: RELEVANT_ACTIONS } },
        orderBy: { id: 'desc' },
        take: 80,
      }),
      prisma.user.findMany({
        where: { statusData: 'ACTIVE' },
        select: { id: true, kodeUser: true, namaBelakang: true, namaLengkap: true },
      }),
      prisma.pengajuan.findMany({
        where: {
          status: 'Disetujui',
          tglKembali: { lt: todayIso },
        },
        select: {
          id: true,
          kodePengajuan: true,
          nomorSt: true,
          judul: true,
          peserta: true,
          tglKembali: true,
        },
      }),
      prisma.laporan.findMany({
        where: { status: { contains: 'Selesai' } },
        select: { pengajuanIds: true },
      }),
      getChatSummary(session.id),
    ]);

    const currentUser = actorDb || {
      id: session.id,
      kodeUser: session.kodeUser,
      namaBelakang: session.nama,
      namaLengkap: session.namaLengkap,
      peranSistem: session.role,
    };

    // Pejabat penerima notifikasi masuk: Sekretaris, Ketua, Admin, Bendahara, dan PPK
    const isPejabat = isPejabatNotifReceiver(currentUser);
    const isComplianceMonitor = isAdminUser(currentUser) || isSekretarisUser(currentUser);

    // 1. Pengingat Batas Waktu Laporan H+3 / H+5 Pasca Dinas (khusus peserta terkait; H+5+ juga ke Admin/Sekretaris)
    const completedCodes = new Set<string>();
    for (const r of completedReports) {
      r.pengajuanIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((c) => completedCodes.add(c));
    }

    const reminderItems: PerdanaNotificationItem[] = [];
    for (const trip of approvedTripsForReminder) {
      if (completedCodes.has(trip.kodePengajuan)) continue;
      const deadline = getLaporanDeadlineStatus(trip.tglKembali, todayIso);
      if (deadline.hariKerja < 3) continue;

      const isParticipant = isUserParticipantInTrip(currentUser, trip.peserta, allUsers);
      const shouldNotify =
        isParticipant || (deadline.level === 'critical' && isComplianceMonitor);
      if (!shouldNotify) continue;

      const syntheticId = 900_000_000 + trip.id * 10 + (deadline.level === 'critical' ? 5 : 3);
      reminderItems.push({
        id: syntheticId,
        title:
          deadline.level === 'critical'
            ? `Batas Laporan H+5 Terlewati (${trip.kodePengajuan})`
            : `Pengingat Laporan H+${deadline.hariKerja} (${trip.kodePengajuan})`,
        body: `"${trip.judul}" selesai ${formatTanggalSingkat(trip.tglKembali)} (${deadline.label}). Segera unggah Laporan TTD Basah.`,
        category: 'laporan',
        timestamp: new Date().toISOString(),
        isReminder: true,
      });
    }

    // 2. Notifikasi aktivitas pengajuan, laporan, dan pembayaran (tertarget ketat)
    const pjnCodes = new Set<string>();
    const lprCodes = new Set<string>();
    const pmbCodes = new Set<string>();

    for (const log of logs) {
      if (
        log.action === 'Create Pengajuan' ||
        log.action === 'Ajukan Ulang Pengajuan' ||
        log.action === 'Update Status Pengajuan' ||
        log.action === 'Batalkan ST'
      ) {
        if (log.targetId) pjnCodes.add(log.targetId);
      } else if (log.action === 'Create Laporan' || log.action === 'Upload TTD Laporan') {
        if (log.targetId) lprCodes.add(log.targetId);
      } else if (
        log.action === 'Create Pembayaran' ||
        log.action === 'Ajukan Ulang Pembayaran' ||
        log.action === 'Update Pembayaran'
      ) {
        if (log.targetId) pmbCodes.add(log.targetId);
      }
    }

    const [laporanRows, pembayaranRows] = await Promise.all([
      lprCodes.size > 0
        ? prisma.laporan.findMany({
            where: { kodeLaporan: { in: [...lprCodes] } },
            select: { kodeLaporan: true, pengajuanIds: true, judulGabungan: true },
          })
        : Promise.resolve([]),
      pmbCodes.size > 0
        ? prisma.pembayaran.findMany({
            where: { kodePembayaran: { in: [...pmbCodes] } },
            select: {
              kodePembayaran: true,
              kodePengajuan: true,
              totalKeseluruhan: true,
            },
          })
        : Promise.resolve([]),
    ]);

    for (const l of laporanRows) {
      l.pengajuanIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((c) => pjnCodes.add(c));
    }
    for (const m of pembayaranRows) {
      if (m.kodePengajuan) pjnCodes.add(m.kodePengajuan);
    }

    const pengajuanRows =
      pjnCodes.size > 0
        ? await prisma.pengajuan.findMany({
            where: { kodePengajuan: { in: [...pjnCodes] } },
            select: { kodePengajuan: true, judul: true, peserta: true, status: true },
          })
        : [];

    const pjnMap = new Map(pengajuanRows.map((p) => [p.kodePengajuan, p]));
    const lprMap = new Map(laporanRows.map((l) => [l.kodeLaporan, l]));
    const pmbMap = new Map(pembayaranRows.map((m) => [m.kodePembayaran, m]));

    const eventItems: PerdanaNotificationItem[] = [];

    for (const log of logs) {
      if (eventItems.length >= 20) break;

      if (
        log.action === 'Create Pengajuan' ||
        log.action === 'Ajukan Ulang Pengajuan' ||
        log.action === 'Update Status Pengajuan' ||
        log.action === 'Batalkan ST'
      ) {
        const trip = pjnMap.get(log.targetId);
        const isParticipant = trip ? isUserParticipantInTrip(currentUser, trip.peserta, allUsers) : false;

        if (!isPejabat && !isParticipant) continue;

        const title =
          log.action === 'Create Pengajuan'
            ? `Pengajuan Baru (${log.targetId})`
            : log.action === 'Ajukan Ulang Pengajuan'
              ? `Pengajuan Diajukan Ulang (${log.targetId})`
              : log.action === 'Batalkan ST'
                ? `Surat Tugas Dibatalkan (${log.targetId})`
                : log.keterangan.includes('Disetujui')
                  ? `Perjalanan Dinas Disetujui (${log.targetId})`
                  : `Pengajuan Ditolak (${log.targetId})`;

        eventItems.push({
          id: log.id,
          title,
          body: log.keterangan || trip?.judul || `Oleh ${log.userName}`,
          category: 'pengajuan',
          timestamp: log.timestamp.toISOString(),
        });
      } else if (log.action === 'Create Laporan' || log.action === 'Upload TTD Laporan') {
        const lap = lprMap.get(log.targetId);
        const linkedTrips = lap
          ? lap.pengajuanIds
              .split(',')
              .map((s) => pjnMap.get(s.trim()))
              .filter((t): t is NonNullable<typeof t> => Boolean(t))
          : [];
        const isParticipant = linkedTrips.some((t) => isUserParticipantInTrip(currentUser, t.peserta, allUsers));

        if (!isPejabat && !isParticipant) continue;

        const title =
          log.action === 'Create Laporan'
            ? `Laporan Perjalanan Dibuat (${log.targetId})`
            : `Laporan TTD Basah Selesai (${log.targetId})`;

        eventItems.push({
          id: log.id,
          title,
          body: log.keterangan || lap?.judulGabungan || `Oleh ${log.userName}`,
          category: 'laporan',
          timestamp: log.timestamp.toISOString(),
        });
      } else if (
        log.action === 'Create Pembayaran' ||
        log.action === 'Ajukan Ulang Pembayaran' ||
        log.action === 'Update Pembayaran'
      ) {
        const pay = pmbMap.get(log.targetId);
        const trip = pay ? pjnMap.get(pay.kodePengajuan) : undefined;
        const isParticipant = trip ? isUserParticipantInTrip(currentUser, trip.peserta, allUsers) : false;
        const isDesignatedPpk = isPpkUser(currentUser);

        if (!isPejabat && !isDesignatedPpk && !isParticipant) continue;

        let title = `Pengajuan Pembayaran (${log.targetId})`;
        if (log.action === 'Create Pembayaran') {
          title = isDesignatedPpk
            ? `Menunggu Persetujuan Nominal PPK (${log.targetId})`
            : `Pengajuan Pembayaran Masuk (${log.targetId})`;
        } else if (log.action === 'Ajukan Ulang Pembayaran') {
          title = isDesignatedPpk
            ? `Revisi Nominal Menunggu PPK (${log.targetId})`
            : `Pembayaran Diajukan Ulang (${log.targetId})`;
        } else if (log.action === 'Update Pembayaran') {
          title = log.keterangan.includes('Disetujui')
            ? `Nominal Pembayaran Disetujui PPK (${log.targetId})`
            : `Pembayaran Ditolak PPK (${log.targetId})`;
        }

        eventItems.push({
          id: log.id,
          title,
          body: log.keterangan || trip?.judul || `Oleh ${log.userName}`,
          category: 'pembayaran',
          timestamp: log.timestamp.toISOString(),
        });
      }
    }

    const items = [...reminderItems.slice(0, 6), ...eventItems].slice(0, 24);
    return NextResponse.json({ ok: true, items, chat });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
