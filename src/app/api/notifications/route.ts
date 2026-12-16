import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export interface PerdanaNotificationItem {
  id: number;
  title: string;
  body: string;
  category: 'pengajuan' | 'laporan' | 'pembayaran';
  timestamp: string;
}

const RELEVANT_ACTIONS = [
  'Create Pengajuan',
  'Update Status Pengajuan',
  'Create Laporan',
  'Upload TTD Laporan',
  'Create Pembayaran',
  'Update Pembayaran',
];

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const logs = await prisma.auditLog.findMany({
      where: { action: { in: RELEVANT_ACTIONS } },
      orderBy: { id: 'desc' },
      take: 20,
    });

    const items: PerdanaNotificationItem[] = logs.map((log) => {
      let category: 'pengajuan' | 'laporan' | 'pembayaran' = 'pengajuan';
      let title = log.action;

      if (log.action === 'Create Pengajuan') {
        category = 'pengajuan';
        title = `Usulan Baru (${log.targetId})`;
      } else if (log.action === 'Update Status Pengajuan') {
        category = 'pengajuan';
        title = log.keterangan.includes('Disetujui')
          ? `Perjalanan Dinas Disetujui (${log.targetId})`
          : `Status Pengajuan Diperbarui (${log.targetId})`;
      } else if (log.action === 'Create Laporan') {
        category = 'laporan';
        title = `Laporan Perjalanan Dibuat (${log.targetId})`;
      } else if (log.action === 'Upload TTD Laporan') {
        category = 'laporan';
        title = `Laporan TTD Basah Selesai (${log.targetId})`;
      } else if (log.action === 'Create Pembayaran') {
        category = 'pembayaran';
        title = `Pengajuan Pembayaran (${log.targetId})`;
      } else if (log.action === 'Update Pembayaran') {
        category = 'pembayaran';
        title = log.keterangan.includes('Disetujui')
          ? `Pembayaran Disetujui (${log.targetId})`
          : `Status Pembayaran Diperbarui (${log.targetId})`;
      }

      return {
        id: log.id,
        title,
        body: log.keterangan || `Oleh ${log.userName}`,
        category,
        timestamp: log.timestamp.toISOString(),
      };
    });

    return NextResponse.json({ ok: true, items });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
