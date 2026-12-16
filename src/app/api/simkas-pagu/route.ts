import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';

export interface SimkasPaguAccount {
  code: string;
  description: string;
  sumberDana: string;
  paguAkhir: number;
  realisasiSimkas: number;
  realisasiPerdana: number;
  sisaAnggaran: number;
}

/**
 * Endpoint monitoring Pagu Perjalanan Dinas (Siap Integrasi Live dengan SIMKAS).
 * Jika SIMKAS_API_URL & SIMKAS_INTEGRATION_KEY disetel di Vercel, data Pagu DIPA (524xxx / Perjalanan Dinas)
 * ditarik langsung dari SIMKAS secara real-time. Jika belum terhubung, menampilkan rekap realisasi PERDANA.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const tahun = req.nextUrl.searchParams.get('tahun') || String(new Date().getFullYear());
    const perdanaPayments = await prisma.pembayaran.findMany({
      where: { status: { not: 'Ditolak' } },
      select: { akunBelanja: true, sumberDana: true, totalKeseluruhan: true, status: true },
    });

    const realisasiPerdanaDisetujui = perdanaPayments
      .filter((p) => p.status === 'Disetujui')
      .reduce((s, p) => s + (Number(p.totalKeseluruhan) || 0), 0);

    const realisasiPerdanaMenunggu = perdanaPayments
      .filter((p) => p.status !== 'Disetujui')
      .reduce((s, p) => s + (Number(p.totalKeseluruhan) || 0), 0);

    const simkasUrl = process.env.SIMKAS_API_URL?.trim();
    const simkasKey = process.env.SIMKAS_INTEGRATION_KEY?.trim();

    if (simkasUrl && simkasKey) {
      try {
        const target = `${simkasUrl.replace(/\/$/, '')}/api/integration/perjadin?tahun=${encodeURIComponent(tahun)}`;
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
              tahun,
              accounts: json.accounts as SimkasPaguAccount[],
              totalPagu: Number(json.totalPagu) || 0,
              totalRealisasi: Number(json.totalRealisasi) || realisasiPerdanaDisetujui,
              totalSisa: Number(json.totalSisa) || 0,
              realisasiPerdanaDisetujui,
              realisasiPerdanaMenunggu,
            });
          }
        }
      } catch {
        // Fallback aman jika SIMKAS sedang tidak terjangkau
      }
    }

    // Ringkasan per MAK dari PERDANA (siap langsung sinkron saat SIMKAS_API_URL diaktifkan)
    const byMak = new Map<string, number>();
    for (const p of perdanaPayments) {
      if (p.status !== 'Disetujui') continue;
      byMak.set(p.akunBelanja, (byMak.get(p.akunBelanja) || 0) + (Number(p.totalKeseluruhan) || 0));
    }

    const accounts: SimkasPaguAccount[] = Array.from(byMak.entries()).map(([code, real]) => ({
      code,
      description: `Belanja Perjalanan Dinas (MAK ${code})`,
      sumberDana: 'APBN / Hibah',
      paguAkhir: 0,
      realisasiSimkas: 0,
      realisasiPerdana: real,
      sisaAnggaran: 0,
    }));

    return NextResponse.json({
      ok: true,
      connected: false,
      tahun,
      accounts,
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
