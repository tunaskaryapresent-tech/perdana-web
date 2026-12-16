import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  clearSessionCookie,
  getSessionUser,
  hashPassword,
  setSessionCookie,
  verifyPassword,
} from '@/lib/auth';
import { appendAuditLog, ensureInitialized, generateNextCode } from '@/lib/app-data';
import { sendPerdanaEmail } from '@/lib/mailer';
import type { RoleName, SessionUser } from '@/lib/types';

function generateOtp6(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

async function trySendOtpEmail(
  toEmail: string,
  toName: string,
  otpCode: string,
  purpose: 'register' | 'reset'
) {
  const subject =
    purpose === 'register'
      ? `Kode OTP Pendaftaran PERDANA: ${otpCode}`
      : `Kode OTP Atur Ulang Sandi PERDANA: ${otpCode}`;

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#0f172a">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:#811317;text-transform:uppercase">PERDANA — KPU Kabupaten Sukabumi</div>
      <h2 style="margin:12px 0 8px;font-size:18px;color:#811317">${
        purpose === 'register' ? 'Verifikasi Pendaftaran Akun' : 'Atur Ulang Kata Sandi'
      }</h2>
      <p style="font-size:13px;color:#475569;line-height:1.6">Halo <strong>${toName || toEmail}</strong>, gunakan kode OTP 6 digit berikut untuk melanjutkan verifikasi pada aplikasi PERDANA:</p>
      <div style="margin:18px 0;padding:14px;background:#fef2f2;border:1px dashed #991b1b;border-radius:8px;text-align:center;font-size:28px;font-weight:800;letter-spacing:0.28em;color:#811317;font-family:monospace">${otpCode}</div>
      <p style="font-size:12px;color:#64748b">Kode ini berlaku selama <strong>10 menit</strong>. Jangan bagikan kode OTP kepada siapapun.</p>
    </div>
  `;

  return sendPerdanaEmail({ to: toEmail, subject, html });
}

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
        await appendAuditLog(
          current.kodeUser,
          current.nama,
          'Logout',
          current.kodeUser,
          'User keluar dari sistem'
        );
      }
      await clearSessionCookie();
      return NextResponse.json({ ok: true, message: 'Berhasil keluar dari sistem.' });
    }

    await ensureInitialized();

    // =========================================================================
    // 1. PENDAFTARAN AKUN BARU (STEP 1: KIRIM OTP 6 DIGIT)
    // =========================================================================
    if (action === 'registerRequestOtp' || action === 'register') {
      const namaLengkap = String(body.namaLengkap || body.name || '').trim();
      const namaBelakang =
        String(body.namaBelakang || '').trim() || namaLengkap.split(/\s+/)[0] || '';
      const email = String(body.email || '').trim().toLowerCase();
      const jabatan = String(body.jabatan || 'Pelaksana').trim();
      const password = String(body.password || '');

      if (!namaLengkap || !email || !password) {
        return NextResponse.json(
          { ok: false, message: 'Nama lengkap, email, dan kata sandi wajib diisi.' },
          { status: 400 }
        );
      }
      if (!email.includes('@') || !email.includes('.')) {
        return NextResponse.json(
          { ok: false, message: 'Format alamat email tidak valid.' },
          { status: 400 }
        );
      }
      if (password.length < 6) {
        return NextResponse.json(
          { ok: false, message: 'Kata sandi minimal 6 karakter.' },
          { status: 400 }
        );
      }

      const allUsers = await prisma.user.findMany({
        where: { statusData: { not: 'DELETED' } },
      });
      const existingByEmail = allUsers.find(
        (u) => String(u.email || '').trim().toLowerCase() === email
      );

      if (existingByEmail && existingByEmail.statusData !== 'PENDING_OTP') {
        return NextResponse.json(
          { ok: false, message: `Email ${email} sudah terdaftar. Silakan langsung masuk.` },
          { status: 400 }
        );
      }

      const passwordHash = await hashPassword(password);
      const otpCode = generateOtp6();
      const otpExpiry = new Date(Date.now() + 10 * 60000);
      const isKom = /ketua|anggota/i.test(jabatan);

      if (existingByEmail && existingByEmail.statusData === 'PENDING_OTP') {
        await prisma.user.update({
          where: { id: existingByEmail.id },
          data: {
            namaLengkap,
            namaBelakang,
            jabatan,
            tingkatJabatan: jabatan,
            passwordHash,
            isKomisaris: isKom,
            otpCode,
            otpExpiry,
          },
        });
      } else {
        const kodeUser = await generateNextCode('user', 'USR');
        await prisma.user.create({
          data: {
            kodeUser,
            namaBelakang,
            namaLengkap,
            passwordHash,
            email,
            jabatan,
            tingkatJabatan: jabatan,
            golongan: isKom ? 'Komisioner KPU' : '-',
            statusKepegawaian: isKom ? 'Komisioner KPU' : 'PNS',
            peranSistem: 'Pegawai',
            isKomisaris: isKom,
            statusData: 'PENDING_OTP',
            otpCode,
            otpExpiry,
          },
        });
      }

      const mail = await trySendOtpEmail(email, namaLengkap, otpCode, 'register');
      if (mail.configured && !mail.sent) {
        return NextResponse.json({
          ok: false,
          message: `Gagal mengirim email OTP ke ${email} (${mail.error || 'Error SMTP'}).`,
        });
      }

      await appendAuditLog(
        email,
        namaBelakang,
        'OTP Registrasi',
        email,
        `Permintaan OTP pendaftaran akun untuk ${namaLengkap}`
      );

      return NextResponse.json({
        ok: true,
        requiresOtp: true,
        emailSent: mail.sent,
        otpPreview: mail.sent ? undefined : otpCode,
        message: mail.sent
          ? `Kode OTP 6 digit telah dikirim ke ${email} (cek juga folder Spam). Berlaku 10 menit.`
          : `Mode simulasi (SMTP belum disetel): Kode OTP Anda ${otpCode} (Berlaku 10 menit).`,
      });
    }

    // =========================================================================
    // 2. KIRIM ULANG OTP PENDAFTARAN
    // =========================================================================
    if (action === 'resendRegisterOtp') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!email) {
        return NextResponse.json({ ok: false, message: 'Email pendaftaran wajib diisi.' }, { status: 400 });
      }
      const allUsers = await prisma.user.findMany({ where: { statusData: { not: 'DELETED' } } });
      const user = allUsers.find((u) => String(u.email || '').trim().toLowerCase() === email);
      if (!user) {
        return NextResponse.json({ ok: false, message: 'Data pendaftaran tidak ditemukan.' }, { status: 404 });
      }
      if (user.statusData === 'ACTIVE') {
        return NextResponse.json({ ok: false, message: 'Akun ini sudah aktif. Silakan langsung masuk.' });
      }

      const otpCode = generateOtp6();
      const otpExpiry = new Date(Date.now() + 10 * 60000);
      await prisma.user.update({
        where: { id: user.id },
        data: { otpCode, otpExpiry },
      });

      const mail = await trySendOtpEmail(email, user.namaLengkap, otpCode, 'register');
      if (mail.configured && !mail.sent) {
        return NextResponse.json({
          ok: false,
          message: `Gagal mengirim ulang email OTP ke ${email} (${mail.error || 'Error'}).`,
        });
      }

      return NextResponse.json({
        ok: true,
        emailSent: mail.sent,
        otpPreview: mail.sent ? undefined : otpCode,
        message: mail.sent
          ? `Kode OTP baru telah dikirim ulang ke ${email} (Berlaku 10 menit).`
          : `Mode simulasi (SMTP belum disetel): Kode OTP baru Anda ${otpCode} (Berlaku 10 menit).`,
      });
    }

    // =========================================================================
    // 3. VERIFIKASI OTP PENDAFTARAN
    // =========================================================================
    if (action === 'verifyRegisterOtp') {
      const email = String(body.email || '').trim().toLowerCase();
      const otp = String(body.otp || '').trim();
      if (!email || !otp) {
        return NextResponse.json({ ok: false, message: 'Email dan kode OTP 6 digit wajib diisi.' }, { status: 400 });
      }

      const allUsers = await prisma.user.findMany({ where: { statusData: { not: 'DELETED' } } });
      const user = allUsers.find((u) => String(u.email || '').trim().toLowerCase() === email);
      if (!user) {
        return NextResponse.json({ ok: false, message: 'Data pendaftaran tidak ditemukan.' }, { status: 404 });
      }
      if (user.statusData === 'ACTIVE') {
        return NextResponse.json({ ok: true, message: 'Akun sudah aktif. Silakan langsung masuk.' });
      }
      if (user.otpCode !== otp) {
        return NextResponse.json({ ok: false, message: 'Kode OTP salah. Periksa kembali 6 digit OTP Anda.' }, { status: 400 });
      }
      if (user.otpExpiry && new Date() > user.otpExpiry) {
        return NextResponse.json({ ok: false, message: 'Kode OTP telah kedaluwarsa. Klik Kirim Ulang OTP.' }, { status: 400 });
      }

      await prisma.user.update({
        where: { id: user.id },
        data: { statusData: 'ACTIVE', otpCode: '', otpExpiry: null },
      });

      await appendAuditLog(
        user.kodeUser,
        user.namaBelakang,
        'Aktivasi Akun OTP',
        user.kodeUser,
        `Pendaftaran akun ${email} terverifikasi OTP dan aktif`
      );

      return NextResponse.json({
        ok: true,
        message: 'Verifikasi OTP berhasil! Akun Anda kini aktif, silakan masuk ke PERDANA.',
      });
    }

    // =========================================================================
    // 4. LUPA SANDI: KIRIM OTP 6 DIGIT
    // =========================================================================
    if (action === 'requestOtp') {
      const identifier = String(body.email || body.username || '').trim().toLowerCase();
      if (!identifier) {
        return NextResponse.json({ ok: false, message: 'Masukkan email atau nama pengguna terdaftar.' }, { status: 400 });
      }

      const activeUsers = await prisma.user.findMany({
        where: { statusData: { not: 'DELETED' } },
      });
      const user = activeUsers.find((u) => {
        const candidates = [u.email, u.namaBelakang, u.namaLengkap, u.gigit, u.kodeUser]
          .map((v) => String(v || '').trim().toLowerCase())
          .filter((v) => v && v !== '-');
        return candidates.includes(identifier);
      });

      if (!user) {
        return NextResponse.json(
          { ok: false, message: 'Akun tidak ditemukan. Periksa kembali email atau nama pengguna Anda.' },
          { status: 404 }
        );
      }

      const otpCode = generateOtp6();
      const otpExpiry = new Date(Date.now() + 10 * 60000);
      await prisma.user.update({
        where: { id: user.id },
        data: { otpCode, otpExpiry },
      });

      const targetEmail = user.email && user.email.includes('@') ? user.email : '';
      const mail = targetEmail
        ? await trySendOtpEmail(targetEmail, user.namaLengkap, otpCode, 'reset')
        : { configured: false, sent: false };

      if (mail.configured && !mail.sent) {
        return NextResponse.json({
          ok: false,
          message: `Gagal mengirim email OTP ke ${targetEmail} (${mail.error || 'Error'}).`,
        });
      }

      return NextResponse.json({
        ok: true,
        emailSent: mail.sent,
        otpPreview: mail.sent ? undefined : otpCode,
        resolvedEmail: targetEmail || user.namaBelakang,
        message: mail.sent
          ? `Kode OTP atur ulang sandi telah dikirim ke ${targetEmail} (Berlaku 10 menit).`
          : `Mode simulasi (SMTP belum disetel): Kode OTP Anda ${otpCode} (Berlaku 10 menit).`,
      });
    }

    // =========================================================================
    // 5. ATUR ULANG KATA SANDI DENGAN OTP
    // =========================================================================
    if (action === 'resetPassword') {
      const identifier = String(body.email || body.username || '').trim().toLowerCase();
      const otp = String(body.otp || '').trim();
      const newPassword = String(body.newPassword || '');

      if (!identifier || !otp || !newPassword) {
        return NextResponse.json({ ok: false, message: 'Semua kolom wajib diisi.' }, { status: 400 });
      }
      if (newPassword.length < 6) {
        return NextResponse.json({ ok: false, message: 'Kata sandi baru minimal 6 karakter.' }, { status: 400 });
      }

      const activeUsers = await prisma.user.findMany({ where: { statusData: { not: 'DELETED' } } });
      const user = activeUsers.find((u) => {
        const candidates = [u.email, u.namaBelakang, u.namaLengkap, u.gigit, u.kodeUser]
          .map((v) => String(v || '').trim().toLowerCase())
          .filter((v) => v && v !== '-');
        return candidates.includes(identifier);
      });

      if (!user) {
        return NextResponse.json({ ok: false, message: 'Akun tidak ditemukan.' }, { status: 404 });
      }
      if (user.otpCode !== otp) {
        return NextResponse.json({ ok: false, message: 'Kode OTP salah. Periksa kembali kode OTP Anda.' }, { status: 400 });
      }
      if (user.otpExpiry && new Date() > user.otpExpiry) {
        return NextResponse.json({ ok: false, message: 'Kode OTP telah kedaluwarsa. Minta kode OTP baru.' }, { status: 400 });
      }

      const passwordHash = await hashPassword(newPassword);
      await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          otpCode: '',
          otpExpiry: null,
          statusData: user.statusData === 'PENDING_OTP' ? 'ACTIVE' : user.statusData,
        },
      });

      await appendAuditLog(
        user.kodeUser,
        user.namaBelakang,
        'Reset Sandi OTP',
        user.kodeUser,
        `Kata sandi akun ${user.namaLengkap} berhasil diatur ulang via OTP`
      );

      return NextResponse.json({
        ok: true,
        message: 'Kata sandi berhasil diatur ulang! Silakan masuk dengan kata sandi baru.',
      });
    }

    // =========================================================================
    // 6. LOGIN
    // =========================================================================
    const username = String(body.username || body.email || '').trim();
    const password = String(body.password || '');

    if (!username || !password) {
      return NextResponse.json(
        { ok: false, message: 'Masukkan nama pengguna / email dan kata sandi.' },
        { status: 400 }
      );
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

    if (matched.statusData === 'PENDING_OTP') {
      return NextResponse.json(
        {
          ok: false,
          needsOtp: true,
          resolvedEmail: matched.email,
          message: 'Akun Anda belum diverifikasi OTP. Masukkan kode OTP pendaftaran terlebih dahulu.',
        },
        { status: 403 }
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
      rawRole === 'Admin' || rawRole === 'Sekretaris' || rawRole === 'Pegawai'
        ? rawRole
        : 'Pegawai';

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
      {
        ok: false,
        message:
          'Gagal memproses autentikasi: ' + (error instanceof Error ? error.message : String(error)),
      },
      { status: 500 }
    );
  }
}
