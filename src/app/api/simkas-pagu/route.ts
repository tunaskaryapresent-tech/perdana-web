import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';

export interface SimkasPaguAccount {
  code: string;
  description: string;
  sumberDana: string;
  kodeProgram?: string;
  kodeKegiatan?: string;
  paguAkhir: number;
  realisasiSimkas: number;
  sisaAnggaran: number;
}

/**
 * Endpoint monitoring READ-ONLY Pagu & Sisa Anggaran Perjalanan Dinas dari SIMKAS.
 * Hanya menampilkan sisa anggaran DIPA di SIMKAS — tidak pernah mengurangi pagu SIMKAS secara otomatis.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const requestedTahun = (req.nextUrl.searchParams.get('tahun') || '').trim();
    const simkasUrl = process.env.SIMKAS_API_URL?.trim();
    const simkasKey = process.env.SIMKAS_INTEGRATION_KEY?.trim();

    if (simkasUrl && simkasKey) {
      try {
        const qs = requestedTahun ? `?tahun=${encodeURIComponent(requestedTahun)}` : '';
        const target = `${simkasUrl.replace(/\/$/, '')}/api/integration/perjadin${qs}`;
        const res = await fetch(target, {
          headers: { 'x-integration-key': simkasKey },
          cache: 'no-store',
        });
        if (res.ok) {
          const json = await res.json();
          if (json.ok && Array.isArray(json.accounts)) {
            return NextResponse.json({
              ok: true,
              connected: true,
              readOnly: true,
              tahun: String(json.tahun || requestedTahun || new Date().getFullYear()),
              availableYears: Array.isArray(json.availableYears) ? json.availableYears : [],
              accounts: json.accounts as SimkasPaguAccount[],
              totalPagu: Number(json.totalPagu) || 0,
              totalRealisasi: Number(json.totalRealisasi) || 0,
              totalSisa: Number(json.totalSisa) || 0,
              syncedAt: json.syncedAt || new Date().toISOString(),
            });
          }
        }
      } catch {
        // Fallback aman jika SIMKAS sedang tidak terjangkau
      }
    }

    const perdanaPayments = await prisma.pembayaran.findMany({
      where: { status: { not: 'Ditolak' } },
      select: { totalKeseluruhan: true, status: true },
    });
    const realisasiPerdanaDisetujui = perdanaPayments
      .filter((p) => p.status === 'Disetujui')
      .reduce((s, p) => s + (Number(p.totalKeseluruhan) || 0), 0);
    const realisasiPerdanaMenunggu = perdanaPayments
      .filter((p) => p.status !== 'Disetujui')
      .reduce((s, p) => s + (Number(p.totalKeseluruhan) || 0), 0);

    return NextResponse.json({
      ok: true,
      connected: false,
      readOnly: true,
      tahun: requestedTahun || String(new Date().getFullYear()),
      availableYears: [],
      accounts: [] as SimkasPaguAccount[],
      totalPagu: 0,
      totalRealisasi: realisasiPerdanaDisetujui,
      totalSisa: 0,
      realisasiPerdanaDisetujui,
      realisasiPerdanaMenunggu,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
