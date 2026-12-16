'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  RefreshCw,
  User,
} from 'lucide-react';
import type { SessionUser } from '@/lib/types';

interface Props {
  onLoginSuccess: (user: SessionUser, message: string) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

type AuthView = 'login' | 'register' | 'verify-register' | 'forgot' | 'reset';

export default function AuthOverlay({ onLoginSuccess, onToast }: Props) {
  const [view, setView] = useState<AuthView>('login');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [alert, setAlert] = useState<{
    type: 'success' | 'error';
    msg: string;
    otpCode?: string;
  } | null>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [namaLengkap, setNamaLengkap] = useState('');
  const [namaBelakang, setNamaBelakang] = useState('');
  const [email, setEmail] = useState('');
  const [jabatan, setJabatan] = useState('Pelaksana');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');

  async function callAuth(body: Record<string, string>) {
    setLoading(true);
    setAlert(null);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return await res.json();
    } catch {
      return { ok: false, message: 'Gagal terhubung ke server.' };
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const res = await callAuth({ action: 'login', username: username.trim(), password });
    if (res.ok && res.user) {
      onLoginSuccess(res.user, res.message || 'Berhasil masuk.');
    } else if (res.needsOtp) {
      if (res.resolvedEmail) setEmail(res.resolvedEmail);
      setOtp('');
      setView('verify-register');
      setAlert({ type: 'error', msg: res.message });
    } else {
      const msg = res.message || 'Nama pengguna atau kata sandi tidak valid.';
      setAlert({ type: 'error', msg });
      onToast(msg, 'error');
    }
  }

  async function handleRegisterRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    const res = await callAuth({
      action: 'registerRequestOtp',
      namaLengkap: namaLengkap.trim(),
      namaBelakang: namaBelakang.trim(),
      email: email.trim(),
      jabatan,
      password,
    });
    if (res.ok) {
      setOtp('');
      setView('verify-register');
      setAlert({ type: 'success', msg: res.message, otpCode: res.otpPreview });
    } else {
      setAlert({ type: 'error', msg: res.message || 'Gagal memproses pendaftaran.' });
    }
  }

  async function handleResendRegisterOtp() {
    const res = await callAuth({ action: 'resendRegisterOtp', email: email.trim() });
    if (res.ok) {
      setAlert({ type: 'success', msg: res.message, otpCode: res.otpPreview });
    } else {
      setAlert({ type: 'error', msg: res.message || 'Gagal mengirim ulang OTP.' });
    }
  }

  async function handleVerifyRegisterOtp(e: React.FormEvent) {
    e.preventDefault();
    const res = await callAuth({ action: 'verifyRegisterOtp', email: email.trim(), otp });
    if (res.ok) {
      setUsername(email.trim());
      setPassword('');
      setOtp('');
      setView('login');
      setAlert({ type: 'success', msg: res.message });
      onToast(res.message);
    } else {
      setAlert({ type: 'error', msg: res.message || 'Kode OTP tidak valid.' });
    }
  }

  async function handleRequestResetOtp(e: React.FormEvent) {
    e.preventDefault();
    const res = await callAuth({ action: 'requestOtp', email: email.trim() });
    if (res.ok) {
      setOtp('');
      setView('reset');
      setAlert({ type: 'success', msg: res.message, otpCode: res.otpPreview });
    } else {
      setAlert({ type: 'error', msg: res.message || 'Gagal mengirim OTP.' });
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    const res = await callAuth({
      action: 'resetPassword',
      email: email.trim(),
      otp,
      newPassword,
    });
    if (res.ok) {
      setUsername(email.trim());
      setPassword('');
      setNewPassword('');
      setOtp('');
      setView('login');
      setAlert({ type: 'success', msg: res.message });
      onToast(res.message);
    } else {
      setAlert({ type: 'error', msg: res.message || 'Gagal mengatur ulang kata sandi.' });
    }
  }

  const isAuthTab = view === 'login' || view === 'register';

  return (
    <div
      className="min-h-screen w-full relative overflow-hidden flex flex-col items-center justify-center p-4 sm:p-6"
      style={{
        background: 'linear-gradient(155deg, #5A090D 0%, #7E1317 48%, #340305 100%)',
      }}
    >
      {/* Subtle architectural security-line backdrop (non-template, institutional craft) */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.07]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id="perdanaArch" width="64" height="64" patternUnits="userSpaceOnUse">
            <path d="M 64 0 L 0 0 0 64" fill="none" stroke="#FFFFFF" strokeWidth="0.7" />
            <path d="M 0 64 L 64 0" fill="none" stroke="#F5D08A" strokeWidth="0.4" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#perdanaArch)" />
      </svg>

      {/* Subtle top-right & bottom-left framing lines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-[420px] h-[420px] rounded-full border border-white/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -left-32 w-[460px] h-[460px] rounded-full border border-amber-300/10"
      />

      <div className="relative z-10 w-full max-w-[400px] animate-login-card">
        <div className="bg-white rounded-2xl shadow-[0_24px_60px_rgba(15,4,5,0.45)] overflow-hidden border border-white/20">
          {/* Fine institutional gold hairline */}
          <div className="h-1 w-full bg-gradient-to-r from-[#811317] via-[#D4A137] to-[#811317]" />

          {/* Official KPU + PERDANA Identity Lockup */}
          <div className="px-7 pt-7 pb-5 text-center border-b border-slate-100">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-slate-50 border border-slate-200/80 shadow-sm mb-3 p-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo/kpu-logo.jpg"
                alt="Logo KPU"
                className="w-full h-full object-contain"
              />
            </div>
            <h1 className="text-xl font-extrabold tracking-[0.14em] text-[#811317]">PERDANA</h1>
            <p className="text-xs font-medium text-slate-500 mt-1">
              KPU Kabupaten Sukabumi
            </p>
          </div>

          <div className="p-6 sm:p-7 space-y-5">
            {isAuthTab && (
              <div className="grid grid-cols-2 border-b border-slate-200 text-sm font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setAlert(null);
                    setView('login');
                  }}
                  className={`pb-2.5 border-b-2 transition-colors ${
                    view === 'login'
                      ? 'border-[#811317] text-[#811317]'
                      : 'border-transparent text-slate-400 hover:text-slate-700'
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAlert(null);
                    setView('register');
                  }}
                  className={`pb-2.5 border-b-2 transition-colors ${
                    view === 'register'
                      ? 'border-[#811317] text-[#811317]'
                      : 'border-transparent text-slate-400 hover:text-slate-700'
                  }`}
                >
                  Daftar Akun
                </button>
              </div>
            )}

            {alert && (
              <div
                className={`p-3.5 rounded-xl text-xs border leading-relaxed ${
                  alert.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <p className="font-medium">{alert.msg}</p>
                {alert.otpCode && (
                  <div className="mt-2.5 p-2.5 bg-white border border-amber-300 rounded-lg flex items-center justify-between gap-2">
                    <span className="font-mono font-extrabold text-base tracking-[0.22em] text-[#811317]">
                      {alert.otpCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => setOtp(alert.otpCode || '')}
                      className="px-2.5 py-1 rounded-md bg-[#811317] text-white text-[11px] font-semibold"
                    >
                      Isi Otomatis
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* VIEW 1: LOGIN */}
            {view === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Username / Email / NIP
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan username atau email"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm text-slate-800 focus:outline-none focus:border-[#811317] focus:ring-2 focus:ring-[#811317]/15 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Kata Sandi</label>
                    <button
                      type="button"
                      onClick={() => {
                        setAlert(null);
                        setView('forgot');
                      }}
                      className="text-xs font-semibold text-[#811317] hover:underline"
                    >
                      Lupa sandi?
                    </button>
                  </div>
                  <div className="relative">
                    <LockKeyhole className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm text-slate-800 focus:outline-none focus:border-[#811317] focus:ring-2 focus:ring-[#811317]/15 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label="Tampilkan sandi"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#811317] hover:bg-[#660e11] text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2 shadow-md shadow-[#811317]/20 transition-all active:scale-[0.99] disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{loading ? 'Memverifikasi...' : 'Masuk'}</span>
                </button>
              </form>
            )}

            {/* VIEW 2: REGISTER */}
            {view === 'register' && (
              <form onSubmit={handleRegisterRequestOtp} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap &amp; Gelar
                  </label>
                  <input
                    type="text"
                    required
                    value={namaLengkap}
                    onChange={(e) => setNamaLengkap(e.target.value)}
                    placeholder="Contoh: Budi Santoso, S.IP."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:border-[#811317]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
                    <input
                      type="text"
                      required
                      value={namaBelakang}
                      onChange={(e) => setNamaBelakang(e.target.value)}
                      placeholder="Budi"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:border-[#811317]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Jabatan</label>
                    <input
                      type="text"
                      required
                      value={jabatan}
                      onChange={(e) => setJabatan(e.target.value)}
                      placeholder="Pelaksana"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:border-[#811317]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Aktif</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@gmail.com"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:border-[#811317]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:border-[#811317]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#811317] hover:bg-[#660e11] text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2 shadow-md disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{loading ? 'Mengirim OTP...' : 'Daftar & Kirim OTP'}</span>
                </button>
              </form>
            )}

            {/* VIEW 3: VERIFY REGISTER OTP */}
            {view === 'verify-register' && (
              <form onSubmit={handleVerifyRegisterOtp} className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    setAlert(null);
                    setView('register');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#811317]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Kembali
                </button>

                <div>
                  <h2 className="text-base font-bold text-slate-900">Verifikasi Kode OTP</h2>
                  <p className="text-xs text-slate-500 mt-0.5">{email}</p>
                </div>

                <input
                  type="text"
                  required
                  maxLength={6}
                  inputMode="numeric"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-center font-mono font-bold text-xl tracking-[0.4em] focus:outline-none focus:border-[#811317]"
                />

                <button
                  type="submit"
                  disabled={loading || otp.length < 6}
                  className="w-full bg-[#811317] hover:bg-[#660e11] text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Aktifkan Akun</span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleResendRegisterOtp}
                  className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-[#811317] inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Kirim Ulang OTP
                </button>
              </form>
            )}

            {/* VIEW 4: FORGOT PASSWORD */}
            {view === 'forgot' && (
              <form onSubmit={handleRequestResetOtp} className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    setAlert(null);
                    setView('login');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#811317]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Masuk
                </button>

                <h2 className="text-base font-bold text-slate-900">Lupa Kata Sandi</h2>

                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email terdaftar"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:border-[#811317]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#811317] hover:bg-[#660e11] text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                  <span>Kirim Kode OTP</span>
                </button>
              </form>
            )}

            {/* VIEW 5: RESET PASSWORD */}
            {view === 'reset' && (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    setAlert(null);
                    setView('forgot');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#811317]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Kembali
                </button>

                <h2 className="text-base font-bold text-slate-900">Atur Ulang Kata Sandi</h2>

                <input
                  type="text"
                  required
                  maxLength={6}
                  inputMode="numeric"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Kode OTP 6 digit"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-center font-mono font-bold text-lg tracking-[0.35em] focus:outline-none focus:border-[#811317]"
                />

                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Kata sandi baru (min. 6 karakter)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:border-[#811317]"
                />

                <button
                  type="submit"
                  disabled={loading || otp.length < 6}
                  className="w-full bg-[#811317] hover:bg-[#660e11] text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan Kata Sandi</span>
                </button>
              </form>
            )}
          </div>
        </div>

        <p className="text-center text-[11px] text-white/60 mt-5 tracking-wide">
          © 2026 KPU Kabupaten Sukabumi • Cisaat
        </p>
      </div>
    </div>
  );
}
