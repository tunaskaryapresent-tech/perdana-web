'use client';

import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  PieChart,
  RefreshCw,
  Route,
  Wallet,
} from 'lucide-react';
import type { SessionUser } from '@/lib/types';
import { PerdanaLogo } from './PerdanaLogo';
import { SimkasLogo } from './SimkasLogo';

interface Props {
  onLoginSuccess: (user: SessionUser, message: string) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

type AuthView = 'login' | 'register' | 'verify-register' | 'forgot' | 'reset' | 'replace-default';

const REMEMBER_USER_KEY = 'perdana_remembered_user';

const SIMKAS_URL = 'https://simkas-web-alpha.vercel.app';

const BANNERS = [
  {
    id: 'tentang',
    label: 'Informasi Aplikasi',
    title: 'Apa itu PERDANA?',
    description:
      'Aplikasi perjalanan dinas pegawai KPU Kabupaten Sukabumi, dari pengajuan sampai pembayaran.',
    points: [
      { icon: FileCheck2, text: 'Ajukan perjalanan, cetak Surat Tugas' },
      { icon: Route, text: 'Lacak status pengajuan kapan saja' },
      { icon: ClipboardList, text: 'Susun laporan perjalanan dinas' },
      { icon: Wallet, text: 'Cetak rincian biaya dan kuitansi' },
    ],
  },
  {
    id: 'alur',
    label: 'Cara Penggunaan',
    title: '4 Langkah Perjalanan Dinas',
    description: 'Pembayaran baru bisa diproses setelah laporan bertanda tangan selesai diunggah.',
    points: [
      { icon: null, text: 'Isi pengajuan dan pilih peserta' },
      { icon: null, text: 'Tunggu persetujuan, Surat Tugas terbit' },
      { icon: null, text: 'Unggah laporan bertanda tangan' },
      { icon: null, text: 'Pembayaran diproses' },
    ],
  },
  {
    id: 'simkas',
    label: 'Aplikasi Lainnya',
    title: 'Kenali SIMKAS',
    description:
      'Sistem Informasi Manajemen Kas, aplikasi pengelolaan keuangan KPU Kabupaten Sukabumi.',
    points: [
      { icon: PieChart, text: 'Pantau pagu anggaran DIPA dan POK' },
      { icon: Wallet, text: 'Catat belanja APBN dan dana hibah' },
      { icon: BookOpen, text: 'Pembukuan BKU dan laporan keuangan' },
    ],
  },
];

export default function AuthOverlay({ onLoginSuccess, onToast }: Props) {
  const [view, setView] = useState<AuthView>('login');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [bannerPaused, setBannerPaused] = useState(false);
  const [alert, setAlert] = useState<{
    type: 'success' | 'error';
    msg: string;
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

  // Berhenti saat disorot agar banner bisa dibaca dan tautannya diklik.
  useEffect(() => {
    if (bannerPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % BANNERS.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [bannerPaused, activeSlide]);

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
    } else if (res.needsNewPassword) {
      setNewPassword('');
      setView('replace-default');
      setAlert({ type: 'error', msg: res.message });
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

  async function handleReplaceDefaultPassword(e: React.FormEvent) {
    e.preventDefault();
    const res = await callAuth({
      action: 'replaceDefaultPassword',
      username: username.trim(),
      password,
      newPassword,
    });
    if (res.ok && res.user) {
      onLoginSuccess(res.user, 'Kata sandi baru tersimpan. Selamat datang!');
    } else {
      setAlert({ type: 'error', msg: res.message || 'Gagal menyimpan kata sandi baru.' });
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
      setAlert({ type: 'success', msg: res.message });
    } else {
      setAlert({ type: 'error', msg: res.message || 'Gagal memproses pendaftaran.' });
    }
  }

  async function handleResendRegisterOtp() {
    const res = await callAuth({ action: 'resendRegisterOtp', email: email.trim() });
    if (res.ok) {
      setAlert({ type: 'success', msg: res.message });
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
      setAlert({ type: 'success', msg: res.message });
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

  const banner = BANNERS[activeSlide];

  return (
    <div
      className="min-h-[100dvh] w-full relative overflow-clip flex flex-col items-center justify-center p-4 sm:p-6 md:p-8"
      style={{
        background:
          'radial-gradient(circle at 14% 16%, #F9E6E7 0%, #F3F5F8 42%, #ECEFF4 100%)',
      }}
    >
      {/* Subtle Ambient Light Shapes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full blur-3xl opacity-55 animate-login-float"
        style={{
          background: 'radial-gradient(circle, rgba(129,19,23,0.14) 0%, rgba(129,19,23,0) 70%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-20 w-96 h-96 rounded-full blur-3xl opacity-60 animate-login-float-reverse"
        style={{
          background: 'radial-gradient(circle, rgba(100,12,16,0.12) 0%, rgba(100,12,16,0) 70%)',
        }}
      />

      {/* Main Split Card — Clean single-card form on mobile, split maroon showcase on desktop */}
      <div className="relative z-10 w-full max-w-[440px] lg:max-w-[940px] animate-login-card">
        <div className="rounded-[26px] overflow-hidden bg-white shadow-[0_24px_70px_-14px_rgba(15,23,42,0.14)] border border-slate-200/75 grid grid-cols-1 lg:grid-cols-12">
          {/* Sleek top maroon accent bar on mobile */}
          <div
            aria-hidden="true"
            className="lg:hidden h-1.5 w-full bg-gradient-to-r from-[#9B1C21] via-[#7A1014] to-[#4A0508]"
          />

          {/* LEFT PANEL: Clean White Form */}
          <div className="lg:col-span-6 bg-white px-6 py-7 sm:px-10 sm:py-10 lg:px-12 lg:py-11 flex flex-col justify-between">
            <div>
              {/* Top Brand Row */}
              <div className="flex items-center gap-3 mb-6 sm:mb-7">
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

              {/* Heading */}
              {view === 'login' && (
                <div className="mb-6">
                  <h1 className="text-[22px] sm:text-[26px] font-bold text-slate-900 tracking-tight leading-tight">
                    Masuk ke Akun Anda
                  </h1>
                  <p className="text-xs sm:text-[13px] text-slate-500 mt-1.5">
                    Selamat datang kembali! Masukkan akun PERDANA Anda:
                  </p>
                </div>
              )}

              {view === 'register' && (
                <div className="mb-5">
                  <h1 className="text-[22px] sm:text-[26px] font-bold text-slate-900 tracking-tight leading-tight">
                    Daftar Akun Pegawai
                  </h1>
                  <p className="text-xs sm:text-[13px] text-slate-500 mt-1.5">
                    Lengkapi data pegawai untuk verifikasi kode OTP. Akun aktif setelah disetujui Admin.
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
                      <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-[#811317] transition-colors absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-username"
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Username, Email, atau NIP"
                        className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                      />
                    </div>
                  </div>

                  <div className="group">
                    <label className="sr-only" htmlFor="auth-password">
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <LockKeyhole className="w-4 h-4 text-slate-400 group-focus-within:text-[#811317] transition-colors absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Kata Sandi"
                        className="w-full pl-11 pr-11 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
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
                        className="w-4 h-4 rounded border-slate-300 text-[#811317] focus:ring-[#811317]/30 accent-[#811317]"
                      />
                      <span>Ingat akun</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setAlert(null);
                        setView('forgot');
                      }}
                      className="text-xs font-semibold text-[#811317] hover:text-[#59090C] transition-colors"
                    >
                      Lupa Kata Sandi?
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="group relative overflow-hidden w-full bg-gradient-to-r from-[#9B1C21] via-[#7A1014] to-[#4A0508] hover:brightness-110 text-white font-semibold py-3.5 rounded-full text-sm flex items-center justify-center gap-2 shadow-[0_12px_26px_-6px_rgba(122,16,20,0.52)] hover:shadow-[0_16px_30px_-6px_rgba(122,16,20,0.62)] hover:-translate-y-0.5 active:translate-y-0 transition-all disabled:opacity-60 mt-2"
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
                      className="font-semibold text-[#811317] hover:text-[#59090C] hover:underline"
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
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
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
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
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
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                      />
                    </div>
                  </div>

                  <div className="group">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Aktif
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-[#811317] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@gmail.com"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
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
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="group relative overflow-hidden w-full bg-gradient-to-r from-[#9B1C21] via-[#7A1014] to-[#4A0508] hover:brightness-110 text-white font-semibold py-3.5 rounded-full text-sm flex items-center justify-center gap-2 shadow-[0_12px_26px_-6px_rgba(122,16,20,0.52)] transition-all disabled:opacity-60 mt-1"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-login-shimmer"
                    />
                    {loading && <Loader2 className="w-4 h-4 animate-spin relative z-10" />}
                    <span className="relative z-10">
                      {loading ? 'Mengirim OTP...' : 'Daftar & Kirim OTP'}
                    </span>
                  </button>

                  <div className="pt-2 text-center text-xs text-slate-500">
                    Sudah punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAlert(null);
                        setView('login');
                      }}
                      className="font-semibold text-[#811317] hover:text-[#59090C] hover:underline"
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
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#811317] transition-colors"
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
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-center font-mono font-bold text-2xl tracking-[0.42em] focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                  />

                  <button
                    type="submit"
                    disabled={loading || otp.length < 6}
                    className="w-full bg-gradient-to-r from-[#9B1C21] via-[#7A1014] to-[#4A0508] hover:brightness-110 text-white font-semibold py-3.5 rounded-full text-sm flex items-center justify-center gap-2 shadow-[0_12px_26px_-6px_rgba(122,16,20,0.52)] disabled:opacity-60 transition-all"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>Verifikasi Email</span>
                  </button>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleResendRegisterOtp}
                    className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-[#811317] inline-flex items-center justify-center gap-1.5 transition-colors"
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
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#811317] transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Masuk
                  </button>

                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Lupa Kata Sandi</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Masukkan email yang tersimpan di Profil Anda untuk menerima kode OTP. Email bawaan
                      @kpu.go.id tidak dapat menerima kode; minta Admin mengisi email asli Anda.
                    </p>
                  </div>

                  <div className="relative group">
                    <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-[#811317] transition-colors absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email terdaftar"
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-gradient-to-r from-[#9B1C21] via-[#7A1014] to-[#4A0508] hover:brightness-110 text-white font-semibold py-3.5 rounded-full text-sm flex items-center justify-center gap-2 shadow-[0_12px_26px_-6px_rgba(122,16,20,0.52)] disabled:opacity-60 transition-all"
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
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#811317] transition-colors"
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
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-center font-mono font-bold text-xl tracking-[0.35em] focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                  />

                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Kata sandi baru (min. 8 karakter)"
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                  />

                  <button
                    type="submit"
                    disabled={loading || otp.length < 6}
                    className="w-full bg-gradient-to-r from-[#9B1C21] via-[#7A1014] to-[#4A0508] hover:brightness-110 text-white font-semibold py-3.5 rounded-full text-sm flex items-center justify-center gap-2 shadow-[0_12px_26px_-6px_rgba(122,16,20,0.52)] disabled:opacity-60 transition-all"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Simpan Kata Sandi</span>
                  </button>
                </form>
              )}

              {/* VIEW 6: GANTI SANDI BAWAAN */}
              {view === 'replace-default' && (
                <form
                  key="replace-default"
                  onSubmit={handleReplaceDefaultPassword}
                  className="space-y-4 animate-perdana-view"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAlert(null);
                      setView('login');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#811317] transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Kembali
                  </button>

                  <h2 className="text-xl font-bold text-slate-900">Buat Kata Sandi Baru</h2>

                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Kata sandi baru (min. 8 karakter)"
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-200/90 bg-[#F4F5F7] focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                  />

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-gradient-to-r from-[#9B1C21] via-[#7A1014] to-[#4A0508] hover:brightness-110 text-white font-semibold py-3.5 rounded-full text-sm flex items-center justify-center gap-2 shadow-[0_12px_26px_-6px_rgba(122,16,20,0.52)] disabled:opacity-60 transition-all"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Simpan Kata Sandi</span>
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* RIGHT PANEL: Banner informasi aplikasi (Desktop Only) */}
          <div
            onMouseEnter={() => setBannerPaused(true)}
            onMouseLeave={() => setBannerPaused(false)}
            onFocus={() => setBannerPaused(true)}
            onBlur={() => setBannerPaused(false)}
            className="hidden lg:flex lg:col-span-6 relative flex-col items-center justify-center p-10 text-white overflow-clip select-none"
            style={{
              background:
                'radial-gradient(circle at 50% 34%, #9E1B20 0%, #7C1115 38%, #54080B 78%, #320305 100%)',
            }}
          >
            {/* Subtle animated ambient glows */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -right-16 w-72 h-72 rounded-full blur-3xl opacity-35 animate-login-float"
              style={{ background: 'radial-gradient(circle, rgba(225,75,80,0.45) 0%, transparent 70%)' }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[64%] w-80 h-80 rounded-full blur-2xl opacity-40 animate-perdana-pulse-ring"
              style={{ background: 'radial-gradient(circle, rgba(248,113,113,0.4) 0%, transparent 70%)' }}
            />

            <div
              key={banner.id}
              className="relative z-10 w-full max-w-[340px] min-h-[430px] flex flex-col justify-center animate-perdana-view"
            >
              <div className="flex items-center gap-3">
                {banner.id === 'simkas' ? (
                  <SimkasLogo />
                ) : (
                  <PerdanaLogo size="lg" variant="glass" />
                )}
                <span className="text-xs font-semibold text-rose-100">{banner.label}</span>
              </div>

              <h2 className="text-[22px] font-bold tracking-tight text-white leading-snug mt-5">
                {banner.title}
              </h2>
              <p className="text-[13px] text-rose-100/90 leading-relaxed mt-2">
                {banner.description}
              </p>

              <ul className="mt-5 rounded-2xl bg-white/[0.08] border border-white/15 divide-y divide-white/10">
                {banner.points.map(({ icon: Icon, text }, idx) => (
                  <li key={text} className="flex items-center gap-3 px-4 py-3">
                    <span className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center shrink-0 text-xs font-bold">
                      {Icon ? <Icon className="w-4 h-4" aria-hidden="true" /> : idx + 1}
                    </span>
                    <span className="text-[13px] leading-snug text-white">{text}</span>
                  </li>
                ))}
              </ul>

              {banner.id === 'simkas' && (
                <a
                  href={SIMKAS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 self-start inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[13px] font-semibold text-[#811317] hover:bg-rose-50 transition-colors"
                >
                  Buka SIMKAS
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              )}
            </div>

            {/* Bottom Carousel Indicators (• • —) */}
            <div className="relative z-10 flex items-center gap-2 mt-5">
              {BANNERS.map((b, idx) => {
                const active = idx === activeSlide;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    aria-label={`Banner ${idx + 1}: ${b.title}`}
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
