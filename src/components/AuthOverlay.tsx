'use client';

import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  QrCode,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { SessionUser } from '@/lib/types';
import { PerdanaLogo } from './PerdanaLogo';

interface Props {
  onLoginSuccess: (user: SessionUser, message: string) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

type AuthView = 'login' | 'register' | 'verify-register' | 'forgot' | 'reset';

const REMEMBER_USER_KEY = 'perdana_remembered_user';

const SHOWCASE_SLIDES = [
  {
    icon: ShieldCheck,
    title: 'Sistem Terpadu & Akuntabel',
    description:
      'Pengajuan perjalanan dinas, penerbitan Surat Tugas, dan SPPD terintegrasi untuk tata kelola KPU Kabupaten Sukabumi.',
  },
  {
    icon: FileCheck2,
    title: 'Realisasi & PMK SBM Otomatis',
    description:
      'Kalkulasi RPD, kuitansi, uang harian, dan validasi pagu anggaran lebih cepat sesuai standar biaya masukan.',
  },
  {
    icon: QrCode,
    title: 'Verifikasi QR & Arsip BPK',
    description:
      'Setiap dokumen dilengkapi kode QR verifikasi keaslian digital serta rekap pertanggungjawaban siap audit.',
  },
];

export default function AuthOverlay({ onLoginSuccess, onToast }: Props) {
  const [view, setView] = useState<AuthView>('login');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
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

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_USER_KEY);
      if (saved) {
        setUsername(saved);
        setRememberMe(true);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SHOWCASE_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, []);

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
    const cleanUsername = username.trim();
    const res = await callAuth({ action: 'login', username: cleanUsername, password });
    if (res.ok && res.user) {
      try {
        if (rememberMe && cleanUsername) {
          localStorage.setItem(REMEMBER_USER_KEY, cleanUsername);
        } else {
          localStorage.removeItem(REMEMBER_USER_KEY);
        }
      } catch {
        // ignore
      }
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

  const slide = SHOWCASE_SLIDES[activeSlide];
  const SlideIcon = slide.icon;

  return (
    <div
      className="min-h-screen w-full relative overflow-hidden flex flex-col items-center justify-center p-4 sm:p-6 md:p-8"
      style={{
        background:
          'radial-gradient(circle at 12% 18%, #FDE8E8 0%, #F3F5F8 38%, #EEF1F5 100%)',
      }}
    >
      {/* Subtle Ambient Light Shapes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full blur-3xl opacity-50"
        style={{
          background: 'radial-gradient(circle, rgba(220,38,38,0.12) 0%, rgba(220,38,38,0) 70%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-20 w-96 h-96 rounded-full blur-3xl opacity-60"
        style={{
          background: 'radial-gradient(circle, rgba(129,19,23,0.1) 0%, rgba(129,19,23,0) 70%)',
        }}
      />

      {/* Main Split Card (Adapted from Reference Image 1 — Desktop & Mobile) */}
      <div className="relative z-10 w-full max-w-[460px] lg:max-w-[940px] animate-login-card">
        <div className="rounded-[26px] overflow-hidden bg-white shadow-[0_24px_70px_-14px_rgba(15,23,42,0.14)] border border-slate-200/75 grid grid-cols-1 lg:grid-cols-12">
          {/* MOBILE CRIMSON SHOWCASE HEADER (Visible < lg so mobile & app match Image 1) */}
          <div
            className="lg:hidden relative px-6 pt-6 pb-7 text-white overflow-hidden select-none"
            style={{
              background:
                'radial-gradient(circle at 80% 25%, #EE353B 0%, #D92329 40%, #9E1419 82%, #7A0C10 100%)',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-10 w-44 h-44 rounded-full border border-white/15"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-4 -top-4 w-28 h-28 rounded-full border border-white/15"
            />

            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <PerdanaLogo size="sm" variant="glass" />
                <div className="min-w-0">
                  <span className="block text-base font-extrabold tracking-tight text-white leading-none">
                    PERDANA
                  </span>
                  <span className="block text-[11px] font-medium text-rose-100/85 mt-0.5 truncate">
                    KPU Kabupaten Sukabumi
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-[10px] font-semibold text-white shrink-0 backdrop-blur-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                Portal Resmi
              </span>
            </div>

            <div className="relative z-10 mt-5 flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-md flex items-center justify-center shrink-0 shadow-lg">
                <SlideIcon className="w-7 h-7 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold text-white leading-snug">{slide.title}</h2>
                <p className="text-[11px] text-rose-100/90 leading-relaxed mt-0.5 line-clamp-2">
                  {slide.description}
                </p>
              </div>
            </div>

            <div className="relative z-10 flex items-center gap-1.5 mt-4">
              {SHOWCASE_SLIDES.map((s, idx) => {
                const active = idx === activeSlide;
                return (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    aria-label={`Slide ${idx + 1}: ${s.title}`}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      active ? 'w-6 bg-white' : 'w-1.5 bg-white/40'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* LEFT PANEL: Clean White Form */}
          <div className="lg:col-span-6 bg-white px-5 py-6 sm:px-10 sm:py-10 lg:px-12 lg:py-11 flex flex-col justify-between">
            <div>
              {/* Top Brand Row (Desktop — mobile uses crimson banner above) */}
              <div className="hidden lg:flex items-center justify-between gap-3 mb-7">
                <div className="flex items-center gap-2.5">
                  <PerdanaLogo size="sm" />
                  <div>
                    <span className="block text-[17px] font-extrabold tracking-tight text-slate-900 leading-none">
                      PERDANA
                    </span>
                    <span className="block text-[11px] font-medium text-slate-500 mt-0.5">
                      KPU Kab. Sukabumi
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-100 text-[10px] font-semibold text-[#9C1A1F]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Portal Resmi
                </span>
              </div>

              {/* Heading */}
              {view === 'login' && (
                <div className="mb-6">
                  <h1 className="text-2xl sm:text-[26px] font-bold text-slate-900 tracking-tight leading-tight">
                    Masuk ke Akun Anda
                  </h1>
                  <p className="text-xs sm:text-[13px] text-slate-500 mt-1.5">
                    Selamat datang kembali! Masukkan akun PERDANA Anda:
                  </p>
                </div>
              )}

              {view === 'register' && (
                <div className="mb-5">
                  <h1 className="text-2xl sm:text-[26px] font-bold text-slate-900 tracking-tight leading-tight">
                    Daftar Akun Pegawai
                  </h1>
                  <p className="text-xs sm:text-[13px] text-slate-500 mt-1.5">
                    Lengkapi data pegawai untuk verifikasi kode OTP.
                  </p>
                </div>
              )}

              {alert && (
                <div
                  className={`mb-5 p-3.5 rounded-2xl text-xs border leading-relaxed animate-perdana-view ${
                    alert.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  <p className="font-medium">{alert.msg}</p>
                  {alert.otpCode && (
                    <div className="mt-2.5 p-2.5 bg-white border border-amber-300 rounded-xl flex items-center justify-between gap-2">
                      <span className="font-mono font-extrabold text-base tracking-[0.22em] text-[#811317]">
                        {alert.otpCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOtp(alert.otpCode || '')}
                        className="px-3 py-1 rounded-lg bg-[#811317] text-white text-[11px] font-semibold hover:bg-[#660e11] transition-colors"
                      >
                        Isi Otomatis
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* VIEW 1: LOGIN */}
              {view === 'login' && (
                <form key="login" onSubmit={handleLogin} className="space-y-4 animate-perdana-view">
                  <div className="group">
                    <label className="sr-only" htmlFor="auth-username">
                      Username, Email, atau NIP
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-[#B91C1C] transition-colors absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-username"
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Username, Email, atau NIP"
                        className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#B91C1C] focus:ring-4 focus:ring-[#B91C1C]/10 transition-all"
                      />
                    </div>
                  </div>

                  <div className="group">
                    <label className="sr-only" htmlFor="auth-password">
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <LockKeyhole className="w-4 h-4 text-slate-400 group-focus-within:text-[#B91C1C] transition-colors absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Kata Sandi"
                        className="w-full pl-11 pr-11 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#B91C1C] focus:ring-4 focus:ring-[#B91C1C]/10 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors p-1"
                        aria-label="Tampilkan sandi"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-[#B91C1C] focus:ring-[#B91C1C]/30 accent-[#B91C1C]"
                      />
                      <span>Ingat akun</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setAlert(null);
                        setView('forgot');
                      }}
                      className="text-xs font-semibold text-[#B91C1C] hover:text-[#811317] transition-colors"
                    >
                      Lupa Kata Sandi?
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="group relative overflow-hidden w-full bg-gradient-to-r from-[#DC2626] via-[#C81E24] to-[#991B1B] hover:brightness-105 text-white font-semibold py-3.5 rounded-full text-sm flex items-center justify-center gap-2 shadow-[0_10px_24px_-6px_rgba(185,28,28,0.48)] hover:shadow-[0_14px_28px_-6px_rgba(185,28,28,0.56)] hover:-translate-y-0.5 active:translate-y-0 transition-all disabled:opacity-60 mt-2"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-login-shimmer"
                    />
                    {loading && <Loader2 className="w-4 h-4 animate-spin relative z-10" />}
                    <span className="relative z-10">
                      {loading ? 'Memverifikasi...' : 'Masuk Sekarang'}
                    </span>
                    {!loading && (
                      <ArrowRight className="w-4 h-4 relative z-10 transition-transform group-hover:translate-x-1" />
                    )}
                  </button>

                  <div className="pt-3 text-center text-xs text-slate-500">
                    Belum punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAlert(null);
                        setView('register');
                      }}
                      className="font-semibold text-[#B91C1C] hover:text-[#811317] hover:underline"
                    >
                      Daftar Akun
                    </button>
                  </div>
                </form>
              )}

              {/* VIEW 2: REGISTER */}
              {view === 'register' && (
                <form
                  key="register"
                  onSubmit={handleRegisterRequestOtp}
                  className="space-y-3 animate-perdana-view"
                >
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
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#B91C1C] focus:ring-4 focus:ring-[#B91C1C]/10 transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Username
                      </label>
                      <input
                        type="text"
                        required
                        value={namaBelakang}
                        onChange={(e) => setNamaBelakang(e.target.value)}
                        placeholder="Budi"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#B91C1C] focus:ring-4 focus:ring-[#B91C1C]/10 transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Jabatan
                      </label>
                      <input
                        type="text"
                        required
                        value={jabatan}
                        onChange={(e) => setJabatan(e.target.value)}
                        placeholder="Pelaksana"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#B91C1C] focus:ring-4 focus:ring-[#B91C1C]/10 transition-all"
                      />
                    </div>
                  </div>

                  <div className="group">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Aktif
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-[#B91C1C] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@gmail.com"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#B91C1C] focus:ring-4 focus:ring-[#B91C1C]/10 transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kata Sandi
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#B91C1C] focus:ring-4 focus:ring-[#B91C1C]/10 transition-all"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-gradient-to-r from-[#DC2626] via-[#C81E24] to-[#991B1B] hover:brightness-105 text-white font-semibold py-3.5 rounded-full text-sm flex items-center justify-center gap-2 shadow-[0_10px_24px_-6px_rgba(185,28,28,0.45)] transition-all disabled:opacity-60 mt-1"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{loading ? 'Mengirim OTP...' : 'Daftar & Kirim OTP'}</span>
                  </button>

                  <div className="pt-2 text-center text-xs text-slate-500">
                    Sudah punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAlert(null);
                        setView('login');
                      }}
                      className="font-semibold text-[#B91C1C] hover:text-[#811317] hover:underline"
                    >
                      Masuk
                    </button>
                  </div>
                </form>
              )}

              {/* VIEW 3: VERIFY REGISTER OTP */}
              {view === 'verify-register' && (
                <form
                  key="verify"
                  onSubmit={handleVerifyRegisterOtp}
                  className="space-y-4 animate-perdana-view"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAlert(null);
                      setView('register');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#B91C1C] transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Kembali
                  </button>

                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Verifikasi Kode OTP</h2>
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
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-center font-mono font-bold text-2xl tracking-[0.42em] focus:outline-none focus:border-[#B91C1C] focus:ring-4 focus:ring-[#B91C1C]/10 transition-all"
                  />

                  <button
                    type="submit"
                    disabled={loading || otp.length < 6}
                    className="w-full bg-gradient-to-r from-[#DC2626] via-[#C81E24] to-[#991B1B] hover:brightness-105 text-white font-semibold py-3.5 rounded-full text-sm flex items-center justify-center gap-2 shadow-[0_10px_24px_-6px_rgba(185,28,28,0.45)] disabled:opacity-60 transition-all"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>Aktifkan Akun</span>
                  </button>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleResendRegisterOtp}
                    className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-[#B91C1C] inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Kirim Ulang OTP
                  </button>
                </form>
              )}

              {/* VIEW 4: FORGOT PASSWORD */}
              {view === 'forgot' && (
                <form
                  key="forgot"
                  onSubmit={handleRequestResetOtp}
                  className="space-y-4 animate-perdana-view"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAlert(null);
                      setView('login');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#B91C1C] transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Masuk
                  </button>

                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Lupa Kata Sandi</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Masukkan email terdaftar untuk menerima kode OTP
                    </p>
                  </div>

                  <div className="relative group">
                    <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-[#B91C1C] transition-colors absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email terdaftar"
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#B91C1C] focus:ring-4 focus:ring-[#B91C1C]/10 transition-all"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-gradient-to-r from-[#DC2626] via-[#C81E24] to-[#991B1B] hover:brightness-105 text-white font-semibold py-3.5 rounded-full text-sm flex items-center justify-center gap-2 shadow-[0_10px_24px_-6px_rgba(185,28,28,0.45)] disabled:opacity-60 transition-all"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <KeyRound className="w-4 h-4" />
                    )}
                    <span>Kirim Kode OTP</span>
                  </button>
                </form>
              )}

              {/* VIEW 5: RESET PASSWORD */}
              {view === 'reset' && (
                <form
                  key="reset"
                  onSubmit={handleResetPassword}
                  className="space-y-4 animate-perdana-view"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAlert(null);
                      setView('forgot');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#B91C1C] transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Kembali
                  </button>

                  <h2 className="text-xl font-bold text-slate-900">Atur Ulang Kata Sandi</h2>

                  <input
                    type="text"
                    required
                    maxLength={6}
                    inputMode="numeric"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Kode OTP 6 digit"
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-center font-mono font-bold text-xl tracking-[0.35em] focus:outline-none focus:border-[#B91C1C] focus:ring-4 focus:ring-[#B91C1C]/10 transition-all"
                  />

                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Kata sandi baru (min. 6 karakter)"
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#B91C1C] focus:ring-4 focus:ring-[#B91C1C]/10 transition-all"
                  />

                  <button
                    type="submit"
                    disabled={loading || otp.length < 6}
                    className="w-full bg-gradient-to-r from-[#DC2626] via-[#C81E24] to-[#991B1B] hover:brightness-105 text-white font-semibold py-3.5 rounded-full text-sm flex items-center justify-center gap-2 shadow-[0_10px_24px_-6px_rgba(185,28,28,0.45)] disabled:opacity-60 transition-all"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Simpan Kata Sandi</span>
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* RIGHT PANEL: Vibrant Crimson Showcase (Adapted from Reference Image 1) */}
          <div
            className="hidden lg:flex lg:col-span-6 relative flex-col items-center justify-center p-10 text-white overflow-hidden select-none"
            style={{
              background:
                'radial-gradient(circle at 50% 34%, #EE353B 0%, #D92329 36%, #A6151A 78%, #7F0E12 100%)',
            }}
          >
            {/* Soft radial halo behind center glass card */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[64%] w-80 h-80 rounded-full blur-2xl opacity-35"
              style={{ background: 'radial-gradient(circle, #FF8A8A 0%, transparent 70%)' }}
            />

            {/* Floating Translucent Feature Card */}
            <div className="relative z-10 mt-2 mb-8">
              <div className="relative w-52 h-64 rounded-[26px] bg-white/10 border border-white/20 backdrop-blur-md shadow-[0_28px_60px_rgba(65,4,8,0.42)] flex flex-col items-center justify-center overflow-hidden">
                {/* Concentric subtle rings */}
                <div
                  aria-hidden="true"
                  className="absolute w-44 h-44 rounded-full border border-white/10"
                />
                <div
                  aria-hidden="true"
                  className="absolute w-32 h-32 rounded-full border border-white/15"
                />
                {/* Glowing orbiting accent dot */}
                <span
                  aria-hidden="true"
                  className="absolute left-7 top-[58%] w-2 h-2 rounded-full bg-white shadow-[0_0_12px_4px_rgba(255,255,255,0.85)]"
                />

                {/* Center frosted rounded-square icon tile */}
                <div className="relative z-10 w-20 h-20 rounded-2xl bg-white/15 border border-white/25 shadow-inner flex items-center justify-center animate-perdana-logo-float">
                  <SlideIcon className="w-9 h-9 text-white drop-shadow-sm" />
                </div>

                {/* Decorative 3 dots inside glass card */}
                <div className="absolute bottom-5 flex items-center gap-1.5">
                  <span className="w-1 h-1 rounded-full bg-white/90" />
                  <span className="w-1 h-1 rounded-full bg-white/50" />
                  <span className="w-1 h-1 rounded-full bg-white/50" />
                </div>
              </div>
            </div>

            {/* Slide Title & Description */}
            <div className="relative z-10 text-center max-w-[330px] min-h-[104px] flex flex-col items-center justify-start">
              <h2 className="text-[22px] font-bold tracking-tight text-white leading-snug">
                {slide.title}
              </h2>
              <p className="text-xs sm:text-[13px] text-rose-100/90 leading-relaxed mt-2.5">
                {slide.description}
              </p>
            </div>

            {/* Bottom Carousel Indicators (• • —) */}
            <div className="relative z-10 flex items-center gap-2 mt-5">
              {SHOWCASE_SLIDES.map((s, idx) => {
                const active = idx === activeSlide;
                return (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    aria-label={`Slide ${idx + 1}: ${s.title}`}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      active ? 'w-7 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/65'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-500 mt-5 tracking-wide">
          © 2026 PERDANA • Sistem Pengelolaan Perjalanan Dinas KPU Kabupaten Sukabumi
        </p>
      </div>
    </div>
  );
}
