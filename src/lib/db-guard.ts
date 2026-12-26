import { Prisma } from '@prisma/client';
import { generateNextCode } from './app-data';
import { prisma } from './prisma';

/** Menjalankan `fn` satu per satu untuk `key` yang sama, juga lintas instance serverless. */
export async function withLock<T>(key: string, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
      return fn(tx);
    },
    { maxWait: 10_000, timeout: 15_000 }
  );
}

/** Kunci bersama untuk pembayaran dan pembatalan ST atas perjalanan yang sama. */
export function pembayaranLockKey(kodePengajuan: string): string {
  return `pembayaran:${kodePengajuan}`;
}

/** Mengulang dengan kode berikutnya bila kode yang sama keburu dipakai pengguna lain. */
export async function createWithNextCode<T>(
  table: Parameters<typeof generateNextCode>[0],
  prefix: Parameters<typeof generateNextCode>[1],
  create: (kode: string) => Promise<T>
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await create(await generateNextCode(table, prefix));
    } catch (err) {
      const duplicate = err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
      if (!duplicate || attempt >= 10) throw err;
    }
  }
}
