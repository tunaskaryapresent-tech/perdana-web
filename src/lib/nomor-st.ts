import { prisma } from './prisma';

/** Tahun menurut jam Indonesia barat; server berjalan di UTC. */
export function tahunWib(now: Date): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric' }).format(now));
}

/**
 * Menerbitkan nomor ST & SPD berikutnya. Urutan mulai dari 1 setiap tahun.
 * Sejak 2027 Komisioner dan Sekretariat memakai satu urutan; nomor 2026 tetap terpisah per kategori.
 * Penghitung dinaikkan secara atomik dan tidak pernah mundur, sehingga nomor tidak terpakai dua kali
 * saat pengajuan dihapus atau disetujui bersamaan.
 */
export async function terbitkanNomorSt(
  kategori: string,
  now = new Date()
): Promise<{ nomorSt: string; nomorSppd: string }> {
  const tahun = tahunWib(now);
  const satuUrutan = tahun >= 2027;
  const key = satuUrutan ? `ST:${tahun}` : `ST:${kategori}:${tahun}`;
  const issued = await prisma.pengajuan.findMany({
    where: { ...(satuUrutan ? {} : { kategori }), nomorSt: { endsWith: `/${tahun}` } },
    select: { nomorSt: true },
  });
  const highest = issued.reduce((max, p) => Math.max(max, parseInt(p.nomorSt, 10) || 0), 0);
  const rows = await prisma.$queryRaw<{ last: number }[]>`
    INSERT INTO "NomorCounter" ("key", "last") VALUES (${key}, ${highest + 1})
    ON CONFLICT ("key") DO UPDATE SET "last" = GREATEST("NomorCounter"."last", ${highest}) + 1
    RETURNING "last"`;
  const noUrut = Number(rows[0].last);
  return {
    nomorSt: `${noUrut}/RT.02.1-ST/3202/${tahun}`,
    nomorSppd: `${noUrut}/RT.02.1-SPD/3202/${tahun}`,
  };
}
