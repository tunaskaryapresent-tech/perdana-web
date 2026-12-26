import type { LaporanItem } from './types';

export const MIN_FOTO_LAPORAN = 2;
export const MAX_FOTO_LAPORAN = 3;

type FotoLaporan = Pick<LaporanItem, 'fotoDocId' | 'fotoFileName' | 'foto2DocId' | 'foto3DocId'>;

/** ID semua dokumentasi laporan, berurutan. */
export function fotoLaporanIds(l: FotoLaporan): number[] {
  return [l.fotoDocId, l.foto2DocId, l.foto3DocId].filter((id): id is number => Boolean(id));
}

/** Dokumentasi yang bisa disematkan di cetakan. Laporan lama boleh berisi satu PDF, yang tidak bisa disematkan. */
export function fotoLaporanCetak(l: FotoLaporan): number[] {
  const pastiFoto = Boolean(l.foto2DocId) || /\.(jpg|jpeg|png|webp)$/i.test(l.fotoFileName || '');
  return pastiFoto ? fotoLaporanIds(l) : [];
}
