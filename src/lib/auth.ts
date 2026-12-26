import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import type { SessionUser } from './types';
import { normalizeRoleName } from './perdana';
import { prisma } from './prisma';

const COOKIE_NAME = 'perdana_session';

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET belum disetel di server.');
    }
    return new TextEncoder().encode('perdana-dev-secret-change-in-production-32chars');
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash) return false;
  if (storedHash.startsWith('$2a$') || storedHash.startsWith('$2b$') || storedHash.startsWith('$2y$')) {
    return bcrypt.compare(password, storedHash);
  }
  return password === storedHash;
}

/** Sidik jari hash sandi: sesi lama otomatis gugur begitu kata sandi berubah. */
function passwordVersion(passwordHash: string): string {
  return createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);
}

async function createSessionToken(userId: number, passwordHash: string): Promise<string> {
  return new SignJWT({ id: userId, pv: passwordVersion(passwordHash) })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecretKey());
}

export async function setSessionCookie(userId: number, passwordHash: string): Promise<void> {
  const token = await createSessionToken(userId, passwordHash);
  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

/**
 * Sesi selalu dicocokkan dengan database, sehingga akun yang dinonaktifkan, diubah perannya,
 * atau diganti sandinya langsung kehilangan akses lama.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;

  let userId = 0;
  let version = '';
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    userId = Number(payload.id || 0);
    version = String(payload.pv || '');
  } catch {
    return null;
  }
  if (!userId || !version) return null;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.statusData !== 'ACTIVE' || passwordVersion(user.passwordHash) !== version) return null;

  return {
    id: user.id,
    kodeUser: user.kodeUser,
    nama: user.namaBelakang || user.namaLengkap,
    namaLengkap: user.namaLengkap,
    role: normalizeRoleName(user.peranSistem),
    email: user.email,
    isKomisaris: user.isKomisaris,
  };
}
