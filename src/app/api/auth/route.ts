import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  clearSessionCookie,
  getSessionUser,
  setSessionCookie,
  verifyPassword,
} from '@/lib/auth';
import { appendAuditLog, ensureInitialized } from '@/lib/app-data';
import type { RoleName, SessionUser } from '@/lib/types';

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json({ ok: true, user });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || 'login');

    if (action === 'logout') {
      const current = await getSessionUser();
      if (current) {
        await appendAuditLog(current.kodeUser, current.nama, 'Logout', current.kodeUser, 'User keluar dari sistem');
      }
      await clearSessionCookie();
      return NextResponse.json({ ok: true, message: 'Berhasil keluar dari sistem.' });
    }

    await ensureInitialized();

    const username = String(body.username || '').trim();
    const password = String(body.password || '');

    if (!username || !password) {
      return NextResponse.json({ ok: false, message: 'Masukkan nama pengguna dan kata sandi.' }, { status: 400 });
    }

    const cleanInput = username.toLowerCase();
    const activeUsers = await prisma.user.findMany({
      where: { statusData: { not: 'DELETED' } },
    });

    const matched = activeUsers.find((u) => {
      const candidates = [u.namaBelakang, u.namaLengkap, u.gigit, u.email, u.kodeUser]
        .map((v) => String(v || '').trim().toLowerCase())
        .filter((v) => v && v !== '-');
      return candidates.includes(cleanInput);
    });

    if (!matched) {
      return NextResponse.json(
        { ok: false, message: 'Nama pengguna atau kata sandi tidak valid.' },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, matched.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { ok: false, message: 'Nama pengguna atau kata sandi tidak valid.' },
        { status: 401 }
      );
    }

    const rawRole = matched.peranSistem;
    const role: RoleName =
      rawRole === 'Admin' || rawRole === 'Sekretaris' || rawRole === 'Pegawai' ? rawRole : 'Pegawai';

    const sessionUser: SessionUser = {
      id: matched.id,
      kodeUser: matched.kodeUser,
      nama: matched.namaBelakang || matched.namaLengkap,
      namaLengkap: matched.namaLengkap,
      role,
      email: matched.email,
      isKomisaris: matched.isKomisaris,
    };

    await setSessionCookie(sessionUser);
    await appendAuditLog(
      matched.kodeUser,
      sessionUser.nama,
      'Login',
      matched.kodeUser,
      `User ${sessionUser.nama} (${role}) berhasil login ke sistem`
    );

    return NextResponse.json({
      ok: true,
      message: `Selamat datang kembali, ${sessionUser.nama}!`,
      user: sessionUser,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal memproses autentikasi: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
