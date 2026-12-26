import { randomInt, timingSafeEqual } from 'node:crypto';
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
import { hasDeliverableEmail } from '@/lib/email-address';
import { sendPerdanaEmail } from '@/lib/mailer';
import { isDefaultPassword, validateNewPassword } from '@/lib/password';
import { normalizeRoleName } from '@/lib/perdana';
import { clearRateLimit, consumeRateLimit, getClientIp } from '@/lib/rate-limit';
import type { SessionUser } from '@/lib/types';

function generateOtp6(): string {
  return randomInt(100000, 1000000).toString();
}

const OTP_INVALID = 'Kode OTP salah atau kedaluwarsa. Periksa kembali atau minta kode baru.';

function clean(value: unknown): string {
  return String(value || '').trim().toLowerCase();
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, message }, { status });
}

function tooMany() {
  return fail('Terlalu banyak percobaan. Silakan coba lagi nanti atau hubungi Admin.', 429);
}

function otpNotSent() {
  return fail('Email OTP gagal dikirim. Coba lagi nanti atau minta Admin membuatkan akun.', 503);
}

function otpExpiryFromNow(): Date {
  return new Date(Date.now() + 10 * 60_000);
}

function isOtpValid(user: { otpCode: string; otpExpiry: Date | null }, otp: string): boolean {
  if (!user.otpCode || !user.otpExpiry || new Date() > user.otpExpiry) return false;
  const expected = Buffer.from(user.otpCode);
  const actual = Buffer.from(otp);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

type LoginIdentity = {
  namaBelakang: string;
  namaLengkap: string;
  gigit: string;
  email: string;
  kodeUser: string;
};

function loginIdentifiers(u: LoginIdentity): string[] {
  return [u.namaBelakang, u.namaLengkap, u.gigit, u.email, u.kodeUser].map(clean).filter((v) => v && v !== '-');
}

async function findActiveUser(identifier: string) {
  const users = await prisma.user.findMany({ where: { statusData: 'ACTIVE' }, orderBy: { id: 'asc' } });
  return users.find((u) => loginIdentifiers(u).includes(identifier));
}

async function findPendingRegistration(email: string) {
  return prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' }, statusData: 'PENDING_OTP' },
  });
}

/** Kode OTP hanya boleh keluar lewat email, tidak pernah lewat respons API. */
async function sendOtp(
  toEmail: string,
  toName: string,
  otpCode: string,
  purpose: 'register' | 'reset'
): Promise<boolean> {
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
      <p style="font-size:13px;color:#475569;line-height:1.6">Halo <strong>${escapeHtml(toName || toEmail)}</strong>, gunakan kode OTP 6 digit berikut untuk melanjutkan verifikasi pada aplikasi PERDANA:</p>
      <div style="margin:18px 0;padding:14px;background:#fef2f2;border:1px dashed #991b1b;border-radius:8px;text-align:center;font-size:28px;font-weight:800;letter-spacing:0.28em;color:#811317;font-family:monospace">${otpCode}</div>
      <p style="font-size:12px;color:#64748b">Kode ini berlaku selama <strong>10 menit</strong>. Jangan bagikan kode OTP kepada siapapun.</p>
    </div>
  `;

  const mail = await sendPerdanaEmail({ to: toEmail, subject, html });
  if (!mail.sent) console.error('Email OTP gagal dikirim:', mail.error || 'layanan email belum dikonfigurasi');
  return mail.sent;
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
    const ip = getClientIp(req);

    // 1. PENDAFTARAN AKUN BARU: kirim OTP ke email
    if (action === 'registerRequestOtp' || action === 'register') {
      const namaLengkap = String(body.namaLengkap || body.name || '').trim();
      const namaBelakang =
        String(body.namaBelakang || '').trim() || namaLengkap.split(/\s+/)[0] || '';
      const email = String(body.email || '').trim().toLowerCase();
      const jabatan = String(body.jabatan || 'Pelaksana').trim();
      const password = String(body.password || '');

      if (!namaLengkap || !email || !password) {
        return fail('Nama lengkap, email, dan kata sandi wajib diisi.');
      }
      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) {
        return fail('Format alamat email tidak valid.');
      }
      const passwordError = validateNewPassword(password);
      if (passwordError) return fail(passwordError);
      if (!(await consumeRateLimit(`register:${ip}`, 20, 60))) return tooMany();

      const allUsers = await prisma.user.findMany({
        where: { statusData: { not: 'DELETED' } },
        orderBy: { id: 'asc' },
      });
      const sameEmail = allUsers.find((u) => clean(u.email) === email);
      if (sameEmail && sameEmail.statusData !== 'PENDING_OTP') {
        return fail(`Email ${email} sudah terdaftar. Silakan langsung masuk.`);
      }
      // Nama dipakai untuk login dan kepemilikan data, jadi tidak boleh menyamai akun yang sudah ada.
      const taken = allUsers.some(
        (u) =>
          u.statusData !== 'PENDING_OTP' &&
          loginIdentifiers(u).some((v) => v === clean(namaLengkap) || v === clean(namaBelakang))
      );
      if (taken) {
        return fail('Nama lengkap atau nama panggilan sudah dipakai akun lain. Gunakan nama panggilan lain atau hubungi Admin.');
      }
      if (!(await consumeRateLimit(`otp-send:${email}`, 5, 60))) return tooMany();

      const otpCode = generateOtp6();
      const isKom = /ketua|anggota/i.test(jabatan);
      const data = {
        namaLengkap,
        namaBelakang,
        jabatan,
        tingkatJabatan: jabatan,
        passwordHash: await hashPassword(password),
        isKomisaris: isKom,
        otpCode,
        otpExpiry: otpExpiryFromNow(),
      };

      if (sameEmail) {
        await prisma.user.update({ where: { id: sameEmail.id }, data });
      } else {
        await prisma.user.create({
          data: {
            ...data,
            kodeUser: await generateNextCode('user', 'USR'),
            email,
            golongan: isKom ? 'Komisioner KPU' : '-',
            statusKepegawaian: isKom ? 'Komisioner KPU' : 'PNS',
            peranSistem: 'Pegawai',
            statusData: 'PENDING_OTP',
          },
        });
      }

      if (!(await sendOtp(email, namaLengkap, otpCode, 'register'))) return otpNotSent();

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
        message: `Kode OTP 6 digit telah dikirim ke ${email} (cek juga folder Spam). Berlaku 10 menit.`,
      });
    }

    // 2. KIRIM ULANG OTP PENDAFTARAN
    if (action === 'resendRegisterOtp') {
      const email = clean(body.email);
      if (!email) return fail('Email pendaftaran wajib diisi.');
      if (!(await consumeRateLimit(`otp-ip:${ip}`, 30, 60))) return tooMany();
      if (!(await consumeRateLimit(`otp-send:${email}`, 5, 60))) return tooMany();

      const user = await findPendingRegistration(email);
      if (!user) return fail('Tidak ada pendaftaran yang menunggu OTP untuk email ini.', 404);

      const otpCode = generateOtp6();
      await prisma.user.update({
        where: { id: user.id },
        data: { otpCode, otpExpiry: otpExpiryFromNow() },
      });
      if (!(await sendOtp(email, user.namaLengkap, otpCode, 'register'))) return otpNotSent();
      return NextResponse.json({
        ok: true,
        message: `Kode OTP baru telah dikirim ulang ke ${email} (Berlaku 10 menit).`,
      });
    }

    // 3. VERIFIKASI OTP PENDAFTARAN: akun baru aktif setelah disetujui Admin
    if (action === 'verifyRegisterOtp') {
      const email = clean(body.email);
      const otp = String(body.otp || '').trim();
      if (!email || !otp) return fail('Email dan kode OTP 6 digit wajib diisi.');

      const user = await findPendingRegistration(email);
      if (!user) return fail(OTP_INVALID);
      if (!(await consumeRateLimit(`otp-try:${user.id}`, 5, 60))) return tooMany();
      if (!isOtpValid(user, otp)) return fail(OTP_INVALID);

      await prisma.user.update({
        where: { id: user.id },
        data: { statusData: 'PENDING_ADMIN', otpCode: '', otpExpiry: null },
      });
      await appendAuditLog(
        user.kodeUser,
        user.namaBelakang,
        'Verifikasi Email Pendaftaran',
        user.kodeUser,
        `Email ${email} terverifikasi, menunggu persetujuan Admin`
      );
      return NextResponse.json({
        ok: true,
        message: 'Email terverifikasi. Akun Anda dapat dipakai setelah disetujui Admin.',
      });
    }

    // 4. LUPA SANDI: jawaban selalu sama agar tidak membocorkan akun mana yang terdaftar
    if (action === 'requestOtp') {
      const identifier = clean(body.email || body.username);
      if (!identifier) return fail('Masukkan email atau nama pengguna terdaftar.');
      if (!(await consumeRateLimit(`otp-ip:${ip}`, 30, 60))) return tooMany();

      const user = await findActiveUser(identifier);
      // Alasan hanya dicatat di log server; pengunjung tetap mendapat jawaban yang sama.
      if (!user) {
        console.warn('OTP reset tidak dikirim: tidak ada akun aktif yang cocok.');
      } else if (!hasDeliverableEmail(user.email)) {
        console.warn(`OTP reset tidak dikirim: ${user.kodeUser} belum punya email asli.`);
      } else if (await consumeRateLimit(`otp-send:${user.id}`, 5, 60)) {
        const otpCode = generateOtp6();
        await prisma.user.update({
          where: { id: user.id },
          data: { otpCode, otpExpiry: otpExpiryFromNow() },
        });
        await sendOtp(user.email, user.namaLengkap, otpCode, 'reset');
      }
      return NextResponse.json({
        ok: true,
        message:
          'Jika akun terdaftar dengan email aktif, kode OTP sudah dikirim ke email tersebut (berlaku 10 menit). Bila tidak menerima kode, minta Admin mereset kata sandi Anda.',
      });
    }

    // 5. ATUR ULANG KATA SANDI DENGAN OTP
    if (action === 'resetPassword') {
      const identifier = clean(body.email || body.username);
      const otp = String(body.otp || '').trim();
      const newPassword = String(body.newPassword || '');
      if (!identifier || !otp || !newPassword) return fail('Semua kolom wajib diisi.');
      const passwordError = validateNewPassword(newPassword);
      if (passwordError) return fail(passwordError);
      if (!(await consumeRateLimit(`otp-ip:${ip}`, 30, 60))) return tooMany();

      const user = await findActiveUser(identifier);
      if (!user) return fail(OTP_INVALID);
      if (!(await consumeRateLimit(`otp-try:${user.id}`, 5, 60))) return tooMany();
      if (!isOtpValid(user, otp)) return fail(OTP_INVALID);

      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(newPassword), otpCode: '', otpExpiry: null },
      });
      await clearRateLimit(`otp-try:${user.id}`);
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

    // 6. LOGIN (termasuk penggantian wajib sandi bawaan)
    if (action !== 'login' && action !== 'replaceDefaultPassword') {
      return fail('Aksi autentikasi tidak dikenali.');
    }
    const username = clean(body.username || body.email);
    const password = String(body.password || '');
    if (!username || !password) return fail('Masukkan nama pengguna / email dan kata sandi.');

    const throttleKey = `login:${ip}:${username.slice(0, 100)}`;
    const allowed =
      (await consumeRateLimit(throttleKey, 10, 15)) && (await consumeRateLimit(`login-ip:${ip}`, 100, 15));
    if (!allowed) return tooMany();

    const candidates = await prisma.user.findMany({
      where: { statusData: { not: 'DELETED' } },
      orderBy: { id: 'asc' },
    });
    // Akun aktif didahulukan supaya pendaftar baru tidak bisa menghalangi login pegawai lama.
    const matched =
      candidates.find((u) => u.statusData === 'ACTIVE' && loginIdentifiers(u).includes(username)) ||
      candidates.find((u) => loginIdentifiers(u).includes(username));
    if (!matched || !(await verifyPassword(password, matched.passwordHash))) {
      return fail('Nama pengguna atau kata sandi tidak valid.', 401);
    }
    await clearRateLimit(throttleKey);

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
    if (matched.statusData !== 'ACTIVE') {
      return fail('Akun Anda masih menunggu persetujuan Admin.', 403);
    }

    let passwordHash = matched.passwordHash;
    if (isDefaultPassword(password)) {
      if (action !== 'replaceDefaultPassword') {
        return NextResponse.json(
          {
            ok: false,
            needsNewPassword: true,
            message: 'Akun ini masih memakai kata sandi bawaan. Buat kata sandi baru untuk melanjutkan.',
          },
          { status: 403 }
        );
      }
      const newPassword = String(body.newPassword || '');
      const passwordError = validateNewPassword(newPassword);
      if (passwordError) return fail(passwordError);
      passwordHash = await hashPassword(newPassword);
      await prisma.user.update({ where: { id: matched.id }, data: { passwordHash } });
      await appendAuditLog(
        matched.kodeUser,
        matched.namaBelakang,
        'Ganti Sandi Bawaan',
        matched.kodeUser,
        `Kata sandi bawaan akun ${matched.namaLengkap} diganti saat login`
      );
    }

    const sessionUser: SessionUser = {
      id: matched.id,
      kodeUser: matched.kodeUser,
      nama: matched.namaBelakang || matched.namaLengkap,
      namaLengkap: matched.namaLengkap,
      role: normalizeRoleName(matched.peranSistem),
      email: matched.email,
      isKomisaris: matched.isKomisaris,
    };
    await setSessionCookie(matched.id, passwordHash);
    await appendAuditLog(
      matched.kodeUser,
      sessionUser.nama,
      'Login',
      matched.kodeUser,
      `User ${sessionUser.nama} (${sessionUser.role}) berhasil login ke sistem`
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
