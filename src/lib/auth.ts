import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import type { RoleName, SessionUser } from './types';

const COOKIE_NAME = 'perdana_session';

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET || 'perdana-dev-secret-change-in-production-32chars';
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

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    id: user.id,
    kodeUser: user.kodeUser,
    nama: user.nama,
    namaLengkap: user.namaLengkap,
    role: user.role,
    email: user.email,
    isKomisaris: user.isKomisaris,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.kodeUser || !payload.nama) return null;
    const rawRole = String(payload.role || 'Pegawai');
    const role: RoleName =
      rawRole === 'Admin' || rawRole === 'Sekretaris' || rawRole === 'Pegawai' ? rawRole : 'Pegawai';
    return {
      id: Number(payload.id || 0),
      kodeUser: String(payload.kodeUser),
      nama: String(payload.nama),
      namaLengkap: String(payload.namaLengkap || payload.nama),
      role,
      email: String(payload.email || ''),
      isKomisaris: Boolean(payload.isKomisaris),
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(user: SessionUser): Promise<void> {
  const token = await createSessionToken(user);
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

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}
