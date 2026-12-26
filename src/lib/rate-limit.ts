import type { NextRequest } from 'next/server';
import { prisma } from './prisma';

/**
 * Pembatas percobaan berbasis PostgreSQL (atomik, berlaku lintas instance serverless).
 * Mengembalikan false bila `key` sudah melewati `max` percobaan dalam jendela waktu berjalan.
 */
export async function consumeRateLimit(key: string, max: number, windowMinutes: number): Promise<boolean> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMinutes * 60_000);
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN ${resetAt} ELSE "RateLimit"."resetAt" END
    RETURNING "count"`;
  return Number(rows[0]?.count ?? 0) <= max;
}

export async function clearRateLimit(key: string): Promise<void> {
  await prisma.rateLimit.deleteMany({ where: { key } });
}

export function getClientIp(req: NextRequest): string {
  return (
    req.headers.get('x-real-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}
