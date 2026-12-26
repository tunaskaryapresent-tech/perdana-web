import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser, hashPassword, setSessionCookie, verifyPassword } from '@/lib/auth';
import { validateNewPassword } from '@/lib/password';
import { appendAuditLog } from '@/lib/app-data';

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const action = String(body.action || '');
    const user = await prisma.user.findUnique({ where: { id: session.id } });
    if (!user) {
      return NextResponse.json({ ok: false, message: 'Akun pengguna tidak ditemukan.' }, { status: 404 });
    }

    if (action === 'updateAvatar') {
      const avatarDocId = body.avatarDocId ? Number(body.avatarDocId) : null;
      await prisma.user.update({
        where: { id: user.id },
        data: { avatarDocId },
      });
      await appendAuditLog(
        user.kodeUser,
        user.namaBelakang,
        'Update Foto Profil',
        user.kodeUser,
        avatarDocId ? 'Foto profil berhasil diperbarui' : 'Foto profil dihapus'
      );
      return NextResponse.json({
        ok: true,
        message: avatarDocId ? 'Foto profil berhasil diperbarui.' : 'Foto profil berhasil dihapus.',
      });
    }

    if (action === 'updateKontak') {
      const email = String(body.email || '').trim();
      const telepon = String(body.telepon || '').trim();
      if (!email || !telepon) {
        return NextResponse.json({ ok: false, message: 'Email dan nomor telepon wajib diisi.' }, { status: 400 });
      }
      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) {
        return NextResponse.json({ ok: false, message: 'Format alamat email tidak valid.' }, { status: 400 });
      }
      const emailOwner = await prisma.user.findFirst({
        where: {
          email: { equals: email, mode: 'insensitive' },
          id: { not: user.id },
          statusData: { not: 'DELETED' },
        },
      });
      if (emailOwner) {
        return NextResponse.json({ ok: false, message: 'Email ini sudah dipakai akun lain.' }, { status: 400 });
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { email, telepon },
      });
      await appendAuditLog(user.kodeUser, user.namaBelakang, 'Update Profil', user.kodeUser, 'Memperbarui kontak email & telepon');
      return NextResponse.json({ ok: true, message: 'Informasi kontak berhasil diperbarui.' });
    }

    if (action === 'updatePassword') {
      const oldPassword = String(body.oldPassword || '');
      const newPassword = String(body.newPassword || '');
      if (!oldPassword || !newPassword) {
        return NextResponse.json({ ok: false, message: 'Kata sandi lama dan baru wajib diisi.' }, { status: 400 });
      }
      const passwordError = validateNewPassword(newPassword);
      if (passwordError) {
        return NextResponse.json({ ok: false, message: passwordError }, { status: 400 });
      }

      const validOld = await verifyPassword(oldPassword, user.passwordHash);
      if (!validOld) {
        return NextResponse.json({ ok: false, message: 'Kata sandi saat ini tidak sesuai.' }, { status: 400 });
      }

      const passwordHash = await hashPassword(newPassword);
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });
      await setSessionCookie(user.id, passwordHash);
      await appendAuditLog(user.kodeUser, user.namaBelakang, 'Update Password', user.kodeUser, 'Kata sandi akun berhasil diubah');
      return NextResponse.json({ ok: true, message: 'Kata sandi berhasil diperbarui.' });
    }

    return NextResponse.json({ ok: false, message: 'Aksi profil tidak dikenali.' }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal memperbarui profil: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
