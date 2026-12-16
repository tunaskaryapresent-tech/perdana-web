'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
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
        background: 'radial-gradient(circle at 18% 15%, #9B1E23 0%, #58090D 42%, #1D0305 100%)',
      }}
    >
      {/* Animated Ambient Aurora Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 w-[460px] h-[460px] rounded-full blur-3xl opacity-45 animate-login-float"
        style={{ background: 'radial-gradient(circle, rgba(225,75,80,0.55) 0%, rgba(129,19,23,0) 70%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-36 -right-24 w-[520px] h-[520px] rounded-full blur-3xl opacity-40 animate-login-float-reverse"
        style={{ background: 'radial-gradient(circle, rgba(212,161,55,0.38) 0%, rgba(129,19,23,0) 70%)' }}
      />

      {/* Animated Flight Trajectory Lines (PERDANA Signature Motion) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-25"
      >
        <defs>
          <linearGradient id="flightArcA" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="50%" stopColor="#FDE68A" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="flightArcB" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M -60 680 Q 420 260 1500 180"
          fill="none"
          stroke="url(#flightArcA)"
          strokeWidth="1.6"
          strokeDasharray="8 12"
          className="animate-flight-dash"
        />
        <path
          d="M -40 820 Q 620 420 1500 520"
          fill="none"
          stroke="url(#flightArcB)"
          strokeWidth="1.2"
          strokeDasharray="6 14"
          className="animate-flight-dash"
          style={{ animationDuration: '15s' }}
        />
      </svg>

      {/* Main Executive Split-Glass Auth Shell */}
      <div className="relative z-10 w-full max-w-[440px] lg:max-w-[880px] animate-login-card">
        <div className="rounded-[28px] overflow-hidden shadow-[0_32px_90px_rgba(10,1,3,0.62)] border border-white/15 bg-white/5 backdrop-blur-xl grid grid-cols-1 lg:grid-cols-12">
          {/* LEFT BRAND PANEL (Desktop) */}
          <div
            className="hidden lg:flex lg:col-span-5 relative flex-col justify-between p-9 text-white overflow-hidden"
            style={{
              background: 'linear-gradient(160deg, rgba(156,34,38,0.92) 0%, rgba(92,10,14,0.95) 55%, rgba(44,4,7,0.98) 100%)',
            }}
          >
            {/* Subtle orbital rings inside brand panel */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full border border-white/10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-28 -left-24 w-80 h-80 rounded-full border border-amber-200/10"
            />

            {/* Top minimal badge */}
            <div className="relative z-10 flex items-center gap-2.5">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
              <span className="text-[11px] font-semibold tracking-[0.18em] uppercase text-white/75">
                Portal Resmi
              </span>
            </div>

            {/* Center animated PERDANA emblem */}
            <div className="relative z-10 my-auto py-8 flex flex-col items-center text-center">
              <div className="relative mb-6">
                <div className="absolute -inset-3 rounded-[28px] bg-white/15 blur-xl animate-perdana-pulse-ring" />
                <div className="relative w-24 h-24 rounded-[24px] p-1.5 bg-white/15 border border-white/25 shadow-[0_18px_40px_rgba(0,0,0,0.35)] backdrop-blur-md animate-perdana-logo-float">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/logo/perdana-logo-maroon.svg"
                    alt="Logo PERDANA"
                    className="w-full h-full rounded-[18px] shadow-inner"
                  />
                </div>
              </div>

              <h1 className="text-3xl font-extrabold tracking-[0.14em] text-white">PERDANA</h1>
              <div className="h-[2px] w-12 rounded-full bg-gradient-to-r from-transparent via-amber-300/80 to-transparent my-3.5" />
              <p className="text-sm font-medium text-rose-100/90 leading-relaxed max-w-[240px]">
                Sistem Pengelolaan Perjalanan Dinas
              </p>
              <p className="text-xs text-white/60 mt-1.5 font-medium">KPU Kabupaten Sukabumi</p>
            </div>

            {/* Bottom minimal location footer */}
            <div className="relative z-10 pt-4 border-t border-white/10 flex items-center justify-between text-[11px] text-white/60">
              <span>Cisaat, Sukabumi</span>
              <span className="font-mono text-white/75">v2.1</span>
            </div>
          </div>

          {/* RIGHT FORM PANEL */}
          <div className="lg:col-span-7 bg-white p-6 sm:p-9 lg:p-10 flex flex-col justify-center">
            {/* Mobile Brand Header (PERDANA Logo) */}
            <div className="lg:hidden flex flex-col items-center text-center mb-6">
              <div className="relative mb-3">
                <div className="absolute -inset-1.5 rounded-[20px] bg-[#811317]/20 blur-md animate-perdana-pulse-ring" />
                <div className="relative w-16 h-16 rounded-2xl shadow-lg shadow-[#811317]/25 overflow-hidden animate-perdana-logo-float">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/logo/perdana-logo-maroon.svg"
                    alt="Logo PERDANA"
                    className="w-full h-full"
                  />
                </div>
              </div>
              <h1 className="text-xl font-extrabold tracking-[0.14em] text-[#811317]">PERDANA</h1>
              <p className="text-xs font-medium text-slate-500 mt-0.5">KPU Kabupaten Sukabumi</p>
            </div>

            {/* Desktop Heading */}
            {isAuthTab && (
              <div className="hidden lg:flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                    {view === 'login' ? 'Selamat Datang' : 'Buat Akun Baru'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {view === 'login' ? 'Masuk untuk mengakses sistem PERDANA' : 'Daftarkan akun pegawai dengan verifikasi OTP'}
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl overflow-hidden shadow-md shadow-[#811317]/20 shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/logo/perdana-logo-maroon.svg"
                    alt="PERDANA"
                    className="w-full h-full"
                  />
                </div>
              </div>
            )}

            {/* Animated Sliding Segmented Tabs */}
            {isAuthTab && (
              <div className="relative grid grid-cols-2 bg-slate-100 p-1 rounded-2xl mb-6">
                <div
                  aria-hidden="true"
                  className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl bg-white shadow-sm transition-transform duration-300 ease-out ${
                    view === 'register' ? 'translate-x-full' : 'translate-x-0'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => {
                    setAlert(null);
                    setView('login');
                  }}
                  className={`relative z-10 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-colors ${
                    view === 'login' ? 'text-[#811317]' : 'text-slate-500 hover:text-slate-800'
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
                  className={`relative z-10 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-colors ${
                    view === 'register' ? 'text-[#811317]' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Daftar Akun
                </button>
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Username / Email / NIP
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 group-focus-within:text-[#811317] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan username atau email"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                    />
                  </div>
                </div>

                <div className="group">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Kata Sandi</label>
                    <button
                      type="button"
                      onClick={() => {
                        setAlert(null);
                        setView('forgot');
                      }}
                      className="text-xs font-semibold text-[#811317] hover:text-[#5c0b0e] transition-colors"
                    >
                      Lupa sandi?
                    </button>
                  </div>
                  <div className="relative">
                    <LockKeyhole className="w-4 h-4 text-slate-400 group-focus-within:text-[#811317] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi"
                      className="w-full pl-10 pr-11 py-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors"
                      aria-label="Tampilkan sandi"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="group relative overflow-hidden w-full bg-gradient-to-r from-[#9C2226] via-[#811317] to-[#5E0A0E] hover:brightness-110 text-white font-semibold py-3.5 rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#811317]/25 hover:shadow-xl hover:shadow-[#811317]/30 hover:-translate-y-0.5 active:translate-y-0 transition-all disabled:opacity-60 mt-2"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-login-shimmer"
                  />
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin relative z-10" />
                  ) : null}
                  <span className="relative z-10">{loading ? 'Memverifikasi...' : 'Masuk'}</span>
                  {!loading && (
                    <ArrowRight className="w-4 h-4 relative z-10 transition-transform group-hover:translate-x-1" />
                  )}
                </button>
              </form>
            )}

            {/* VIEW 2: REGISTER */}
            {view === 'register' && (
              <form key="register" onSubmit={handleRegisterRequestOtp} className="space-y-3.5 animate-perdana-view">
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
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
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
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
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
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                    />
                  </div>
                </div>

                <div className="group">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Aktif</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-[#811317] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@gmail.com"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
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
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="group relative overflow-hidden w-full bg-gradient-to-r from-[#9C2226] via-[#811317] to-[#5E0A0E] hover:brightness-110 text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#811317]/25 transition-all disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{loading ? 'Mengirim OTP...' : 'Daftar & Kirim OTP'}</span>
                </button>
              </form>
            )}

            {/* VIEW 3: VERIFY REGISTER OTP */}
            {view === 'verify-register' && (
              <form key="verify" onSubmit={handleVerifyRegisterOtp} className="space-y-4 animate-perdana-view">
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
                  <h2 className="text-lg font-bold text-slate-900">Verifikasi Kode OTP</h2>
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
                  className="w-full px-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-center font-mono font-bold text-2xl tracking-[0.42em] focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                />

                <button
                  type="submit"
                  disabled={loading || otp.length < 6}
                  className="w-full bg-gradient-to-r from-[#9C2226] via-[#811317] to-[#5E0A0E] hover:brightness-110 text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#811317]/20 disabled:opacity-60 transition-all"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Aktifkan Akun</span>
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
              <form key="forgot" onSubmit={handleRequestResetOtp} className="space-y-4 animate-perdana-view">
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
                  <h2 className="text-lg font-bold text-slate-900">Lupa Kata Sandi</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Masukkan email terdaftar untuk menerima OTP</p>
                </div>

                <div className="relative group">
                  <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-[#811317] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email terdaftar"
                    className="w-full pl-10 pr-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-[#9C2226] via-[#811317] to-[#5E0A0E] hover:brightness-110 text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#811317]/20 disabled:opacity-60 transition-all"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                  <span>Kirim Kode OTP</span>
                </button>
              </form>
            )}

            {/* VIEW 5: RESET PASSWORD */}
            {view === 'reset' && (
              <form key="reset" onSubmit={handleResetPassword} className="space-y-4 animate-perdana-view">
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

                <h2 className="text-lg font-bold text-slate-900">Atur Ulang Kata Sandi</h2>

                <input
                  type="text"
                  required
                  maxLength={6}
                  inputMode="numeric"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Kode OTP 6 digit"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-center font-mono font-bold text-xl tracking-[0.35em] focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                />

                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Kata sandi baru (min. 6 karakter)"
                  className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm focus:outline-none focus:border-[#811317] focus:ring-4 focus:ring-[#811317]/10 transition-all"
                />

                <button
                  type="submit"
                  disabled={loading || otp.length < 6}
                  className="w-full bg-gradient-to-r from-[#9C2226] via-[#811317] to-[#5E0A0E] hover:brightness-110 text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#811317]/20 disabled:opacity-60 transition-all"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan Kata Sandi</span>
                </button>
              </form>
            )}
          </div>
        </div>

        <p className="text-center text-[11px] text-white/55 mt-5 tracking-wide">
          © 2026 PERDANA • KPU Kabupaten Sukabumi
        </p>
      </div>
    </div>
  );
}
