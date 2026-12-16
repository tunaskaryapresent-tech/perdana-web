'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileBarChart,
  FileText,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react';
import { PerdanaLogo } from './PerdanaLogo';
import type { SessionUser } from '@/lib/types';

interface Props {
  onLoginSuccess: (user: SessionUser, message: string) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

type AuthView = 'login' | 'register' | 'verify-register' | 'forgot' | 'reset';

const PERDANA_PILLARS = [
  {
    icon: FileText,
    title: 'ST & SPD Resmi (F4)',
    desc: 'Penomoran & tanda tangan terpisah otomatis untuk Komisioner dan Sekretariat.',
  },
  {
    icon: ClipboardCheck,
    title: 'Laporan & TTD Basah',
    desc: 'Dokumentasi kegiatan, arsip bukti hotel/transport, dan histori laporan utuh.',
  },
  {
    icon: Wallet,
    title: 'Pembayaran RPD & Kuitansi',
    desc: 'RPD A4 Portrait & Kuitansi A4 Landscape siap terintegrasi Pagu SIMKAS.',
  },
  {
    icon: FileBarChart,
    title: 'Rekap SPIP & BPK',
    desc: 'Ekspor PDF & Excel Matriks SPIP 1–31 serta format BPK 28 kolom per periode.',
  },
];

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
      return { ok: false, message: 'Gagal terhubung ke server autentikasi.' };
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const res = await callAuth({ action: 'login', username: username.trim(), password });
    if (res.ok && res.user) {
      onLoginSuccess(res.user, res.message || 'Berhasil masuk ke PERDANA!');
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
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900 border-t-[3px] border-t-[#811317]">
      {/* LEFT PANEL: Identitas Institusional PERDANA — KPU Kabupaten Sukabumi */}
      <aside
        className="hidden lg:flex lg:w-[48%] xl:w-[50%] bg-primary-dark text-white flex-col justify-between p-10 xl:p-14 relative overflow-hidden"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      >
        {/* Ambient animated orbs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-rose-500/20 blur-3xl animate-login-float"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-24 w-[26rem] h-[26rem] rounded-full bg-amber-400/15 blur-3xl animate-login-float-reverse"
        />
        <div className="flex items-center gap-3.5 relative z-10 animate-login-card">
          <div className="relative overflow-hidden rounded-xl">
            <PerdanaLogo size="lg" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-8 bg-white/25 blur-[2px] animate-login-shimmer"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold tracking-wider text-white">PERDANA</span>
              <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-xs font-semibold text-amber-200">
                SATKER 657012
              </span>
            </div>
            <div className="text-xs text-white/75 mt-0.5">
              Komisi Pemilihan Umum Kabupaten Sukabumi
            </div>
          </div>
        </div>

        <div className="space-y-7 my-auto py-8 relative z-10 max-w-xl animate-login-card">
          <div className="space-y-3">
            <h1 className="text-3xl xl:text-[34px] font-bold tracking-tight text-white leading-tight">
              Sistem Pengajuan &amp; Manajemen Perjalanan Dinas
            </h1>
            <p className="text-sm text-white/80 leading-relaxed">
              Kelola penugasan Komisioner &amp; Sekretariat, penerbitan ST &amp; SPD F4, laporan kegiatan, pembayaran RPD &amp; Kuitansi, hingga rekap resmi SPIP dan BPK dalam satu portal.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            {PERDANA_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="p-4 rounded-xl bg-black/20 border border-white/10 space-y-2 hover:bg-white/10 hover:-translate-y-0.5 transition-all duration-300"
                >
                  <div className="w-8 h-8 rounded-lg bg-white/15 text-amber-200 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="text-xs font-bold text-white">{item.title}</div>
                  <p className="text-xs text-white/75 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 flex items-center justify-between text-xs text-white/65 relative z-10">
          <span>KPU Kabupaten Sukabumi • Cisaat</span>
          <span className="inline-flex items-center gap-1.5 text-white/85">
            <ShieldCheck className="w-4 h-4 text-amber-300" />
            <span>Verifikasi OTP &amp; Audit Trail Aktif</span>
          </span>
        </div>
      </aside>

      {/* RIGHT PANEL: Form Autentikasi Bersih (Desktop & Mobile) */}
      <main className="flex-1 flex flex-col justify-between p-4 sm:p-8 lg:p-10 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="lg:hidden pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-red-200/40 blur-3xl animate-login-float"
        />
        <div
          aria-hidden="true"
          className="lg:hidden pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-amber-100/50 blur-3xl animate-login-float-reverse"
        />
        {/* Mobile Header Lockup */}
        <div className="lg:hidden flex items-center justify-center gap-3 pt-2 pb-5 relative z-10 animate-login-card">
          <div className="relative overflow-hidden rounded-xl">
            <PerdanaLogo size="sm" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-6 bg-white/30 blur-[2px] animate-login-shimmer"
            />
          </div>
          <div className="leading-tight">
            <div className="text-base font-extrabold tracking-wider text-[#811317]">PERDANA</div>
            <div className="text-xs text-slate-500">KPU Kabupaten Sukabumi</div>
          </div>
        </div>

        <div className="w-full max-w-[430px] mx-auto my-auto relative z-10 animate-login-card">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-lg shadow-slate-900/5 overflow-hidden">
            <div className="h-1.5 w-full bg-[#811317]" />

            <div className="p-6 sm:p-8 space-y-5">
              {isAuthTab ? (
                <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-200/80 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setAlert(null);
                      setView('login');
                    }}
                    className={`py-2.5 rounded-lg transition ${
                      view === 'login'
                        ? 'bg-white text-[#811317] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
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
                    className={`py-2.5 rounded-lg transition ${
                      view === 'register'
                        ? 'bg-white text-[#811317] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Daftar Akun (OTP)
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAlert(null);
                    setView('login');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#811317] transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali ke Halaman Masuk</span>
                </button>
              )}

              <div>
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                  {view === 'login' && 'Masuk ke PERDANA'}
                  {view === 'register' && 'Pendaftaran Akun Baru'}
                  {view === 'verify-register' && 'Verifikasi OTP Pendaftaran'}
                  {view === 'forgot' && 'Atur Ulang Kata Sandi'}
                  {view === 'reset' && 'Verifikasi OTP & Sandi Baru'}
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  {view === 'login' && 'Gunakan nama pengguna, email, atau NIP yang terdaftar.'}
                  {view === 'register' && 'Isi data akun Anda untuk menerima kode OTP 6 digit.'}
                  {view === 'verify-register' && `Masukkan kode OTP 6 digit untuk ${email}.`}
                  {view === 'forgot' && 'Masukkan email atau nama pengguna untuk menerima kode OTP.'}
                  {view === 'reset' && `Masukkan kode OTP untuk ${email} beserta sandi baru.`}
                </p>
              </div>

              {alert && (
                <div
                  className={`p-3.5 rounded-xl text-xs border space-y-2 ${
                    alert.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <div className="font-medium leading-relaxed">{alert.msg}</div>
                  {alert.otpCode && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-emerald-200/80">
                      <span className="text-xs text-emerald-800">
                        Kode OTP: <strong className="font-mono text-sm tracking-widest">{alert.otpCode}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setOtp(alert.otpCode || '')}
                        className="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition"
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
                    <label htmlFor="login-user" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nama Pengguna / Email / NIP
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-user"
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Masukkan nama pengguna atau email"
                        className="w-full h-11 pl-9 pr-3 bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#811317]/20 focus:border-[#811317]"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="login-pass" className="block text-xs font-semibold text-slate-700">
                        Kata Sandi
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setAlert(null);
                          setEmail(username);
                          setView('forgot');
                        }}
                        className="text-xs font-semibold text-[#811317] hover:underline"
                      >
                        Lupa kata sandi?
                      </button>
                    </div>
                    <div className="relative">
                      <LockKeyhole className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-pass"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan kata sandi"
                        className="w-full h-11 pl-9 pr-10 bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#811317]/20 focus:border-[#811317]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label="Tampilkan sandi"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl bg-[#811317] hover:bg-[#681014] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-sm"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{loading ? 'Memverifikasi...' : 'Masuk'}</span>
                  </button>
                </form>
              )}

              {/* VIEW 2: REGISTER (STEP 1) */}
              {view === 'register' && (
                <form onSubmit={handleRegisterRequestOtp} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Lengkap &amp; Gelar
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        value={namaLengkap}
                        onChange={(e) => setNamaLengkap(e.target.value)}
                        placeholder="Contoh: Budi Santoso, S.Sos."
                        className="w-full h-10 pl-9 pr-3 bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-sm focus:bg-white focus:outline-none focus:border-[#811317]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Panggilan
                      </label>
                      <input
                        type="text"
                        required
                        value={namaBelakang}
                        onChange={(e) => setNamaBelakang(e.target.value)}
                        placeholder="Untuk login"
                        className="w-full h-10 px-3 bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-sm focus:bg-white focus:outline-none focus:border-[#811317]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Jabatan
                      </label>
                      <div className="relative">
                        <Briefcase className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          value={jabatan}
                          onChange={(e) => setJabatan(e.target.value)}
                          className="w-full h-10 pl-9 pr-3 bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-sm focus:bg-white focus:outline-none focus:border-[#811317]"
                        >
                          <option value="Pelaksana">Pelaksana</option>
                          <option value="Fungsional Umum">Fungsional</option>
                          <option value="Kasubbag">Kasubbag</option>
                          <option value="Sekretaris">Sekretaris</option>
                          <option value="Anggota">Anggota KPU</option>
                          <option value="Ketua">Ketua KPU</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Aktif (Penerima OTP)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@gmail.com"
                        className="w-full h-10 pl-9 pr-3 bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-sm focus:bg-white focus:outline-none focus:border-[#811317]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kata Sandi Baru
                    </label>
                    <div className="relative">
                      <LockKeyhole className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="w-full h-10 pl-9 pr-10 bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-sm focus:bg-white focus:outline-none focus:border-[#811317]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl bg-[#811317] hover:bg-[#681014] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{loading ? 'Mengirim OTP...' : 'Lanjut & Kirim Kode OTP'}</span>
                  </button>
                </form>
              )}

              {/* VIEW 3: VERIFY REGISTER OTP */}
              {view === 'verify-register' && (
                <form onSubmit={handleVerifyRegisterOtp} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kode OTP 6 Digit
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="w-full h-12 px-4 bg-slate-50 border border-slate-300 text-[#811317] rounded-xl text-xl font-mono font-bold tracking-[0.4em] text-center focus:bg-white focus:outline-none focus:border-[#811317]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading || otp.length < 6}
                    className="w-full h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{loading ? 'Memverifikasi...' : 'Verifikasi & Aktifkan Akun'}</span>
                  </button>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleResendRegisterOtp}
                      className="text-[#811317] hover:underline font-semibold inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Kirim Ulang OTP
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAlert(null);
                        setView('register');
                      }}
                      className="text-slate-500 hover:text-slate-800 hover:underline"
                    >
                      Ubah Data
                    </button>
                  </div>
                </form>
              )}

              {/* VIEW 4: FORGOT PASSWORD */}
              {view === 'forgot' && (
                <form onSubmit={handleRequestResetOtp} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Email atau Nama Pengguna Terdaftar
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@kpu.go.id atau username"
                        className="w-full h-11 pl-9 pr-3 bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-sm focus:bg-white focus:outline-none focus:border-[#811317]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl bg-[#811317] hover:bg-[#681014] disabled:opacity-60 text-white font-semibold text-sm transition"
                  >
                    {loading ? 'Mengirim Kode OTP...' : 'Kirim Kode OTP'}
                  </button>
                </form>
              )}

              {/* VIEW 5: RESET PASSWORD WITH OTP */}
              {view === 'reset' && (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kode OTP 6 Digit
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="w-full h-12 px-4 bg-slate-50 border border-slate-300 text-[#811317] rounded-xl text-xl font-mono font-bold tracking-[0.4em] text-center focus:bg-white focus:outline-none focus:border-[#811317]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kata Sandi Baru
                    </label>
                    <div className="relative">
                      <LockKeyhole className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="w-full h-11 pl-9 pr-3 bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-sm focus:bg-white focus:outline-none focus:border-[#811317]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl bg-[#811317] hover:bg-[#681014] disabled:opacity-60 text-white font-semibold text-sm transition"
                  >
                    {loading ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>

        <footer className="pt-4 text-center text-xs text-slate-400">
          &copy; 2026 PERDANA — KPU Kabupaten Sukabumi
        </footer>
      </main>
    </div>
  );
}
