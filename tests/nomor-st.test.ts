import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { PrismaClient } from '@prisma/client';
import { createTestDatabase } from './helpers';

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let prisma: PrismaClient;
let terbitkan: (kategori: string, now: Date) => Promise<string>;

before(async () => {
  database = await createTestDatabase();
  process.env.DATABASE_URL = database.url;
  ({ prisma } = await import('../src/lib/prisma'));
  const { terbitkanNomorSt } = await import('../src/lib/nomor-st');
  terbitkan = async (kategori, now) => (await terbitkanNomorSt(kategori, now)).nomorSt;
});
after(async () => {
  await prisma.$disconnect();
  await database.drop();
});

const des2026 = new Date('2026-12-30T03:00:00Z');

test('melanjutkan nomor 2026 yang sudah terbit, lalu mulai dari 1 pada 2027 WIB', async () => {
  await prisma.pengajuan.create({
    data: {
      kodePengajuan: 'PJN-LAMA', judul: 'x', tujuan: 'x', deskripsi: '', peserta: 'x', status: 'Disetujui',
      tglBerangkat: '2026-12-01', tglKembali: '2026-12-01', nomorSt: '41/RT.02.1-ST/3202/2026',
    },
  });
  assert.equal(await terbitkan('Sekretariat', des2026), '42/RT.02.1-ST/3202/2026');
  assert.equal(await terbitkan('Sekretariat', new Date('2026-12-31T16:59:59Z')), '43/RT.02.1-ST/3202/2026');
  assert.equal(await terbitkan('Sekretariat', new Date('2026-12-31T17:00:00Z')), '1/RT.02.1-ST/3202/2027');
  assert.equal(await terbitkan('Sekretariat', new Date('2027-02-01T03:00:00Z')), '2/RT.02.1-ST/3202/2027');
  assert.equal(await terbitkan('Komisioner', new Date('2027-02-01T03:00:00Z')), '3/RT.02.1-ST/3202/2027');
});

test('nomor tidak kembar saat diterbitkan bersamaan', async () => {
  const nomor = await Promise.all(Array.from({ length: 10 }, () => terbitkan('Uji Bersamaan', des2026)));
  assert.equal(new Set(nomor).size, 10);
});
