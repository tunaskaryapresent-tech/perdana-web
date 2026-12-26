import { DASAR_ST_BAWAAN } from './dasar-st';
import { prisma } from './prisma';

const KEY = 'dasarSt';

/** Butir Dasar yang berlaku untuk Surat Tugas yang disetujui berikutnya. */
export async function ambilDasarSt(): Promise<string[]> {
  const row = await prisma.setting.findUnique({ where: { key: KEY } });
  return row?.value ? row.value.split('\n') : DASAR_ST_BAWAAN;
}

export async function simpanDasarSt(butir: string[]): Promise<void> {
  const value = butir.join('\n');
  await prisma.setting.upsert({ where: { key: KEY }, update: { value }, create: { key: KEY, value } });
}
