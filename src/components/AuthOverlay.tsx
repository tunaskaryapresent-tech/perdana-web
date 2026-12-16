'use client';

import { useState } from 'react';
import { Eye, EyeOff, Loader2, LockKeyhole, User } from 'lucide-react';
import { PerdanaLogo } from './PerdanaLogo';
import type { SessionUser } from '@/lib/types';

interface Props {
  onLoginSuccess: (user: SessionUser, message: string) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export default function AuthOverlay({ onLoginSuccess, onToast }: Props) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      onToast('Masukkan nama pengguna dan kata sandi.', 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', username: username.trim(), password }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok || !json.user) {
        onToast(json.message || 'Nama pengguna atau kata sandi tidak valid.', 'error');
        return;
      }
      onLoginSuccess(json.user, json.message || 'Berhasil masuk ke PERDANA!');
    } catch {
      onToast('Gagal menghubungi server autentikasi.', 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-primary-dark flex items-center justify-center relative overflow-hidden p-4">
      <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-primary-light rounded-full opacity-80 shadow-2xl pointer-events-none" />
      <div className="absolute -top-32 -right-32 w-[28rem] h-[28rem] bg-primary-light rounded-full opacity-80 shadow-2xl pointer-events-none" />

      <div className="relative z-10 w-full flex flex-col items-center">
        <div className="bg-card-rose w-full max-w-[355px] rounded-2xl p-6 shadow-2xl flex flex-col items-center border border-white/25 backdrop-blur-sm">
          <div className="mb-3 mt-1">
            <PerdanaLogo size="lg" />
          </div>
          <h1 className="text-xl font-extrabold text-[#811317] tracking-wide">PERDANA</h1>
          <p className="text-xs text-slate-600 font-medium text-center leading-tight mt-0.5">
            Sistem Pengajuan Perjalanan Dinas
          </p>
          <p className="text-[11px] text-slate-400 mb-5 text-center">KPU Kabupaten Sukabumi</p>

          <form onSubmit={handleSubmit} className="w-full space-y-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1 ml-0.5">
                Nama pengguna / NIP / Email
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-700 bg-white placeholder-slate-400 focus:outline-none focus:border-[#881C1F] focus:ring-2 focus:ring-red-900/15 transition-all"
                  placeholder="Contoh: Admin, Aris, atau NIP"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1 ml-0.5">
                Kata sandi
              </label>
              <div className="relative">
                <LockKeyhole className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-700 bg-white placeholder-slate-400 focus:outline-none focus:border-[#881C1F] focus:ring-2 focus:ring-red-900/15 transition-all"
                  placeholder="Masukkan kata sandi"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                  aria-label="Tampilkan sandi"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-perdana text-white font-semibold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 shadow-md shadow-red-900/20 disabled:opacity-70 mt-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? 'Memproses...' : 'Masuk'}</span>
            </button>
          </form>

          <div className="mt-4 pt-3 border-t border-red-200/60 w-full text-center text-[10px] text-slate-500 leading-relaxed">
            Default awal: <span className="font-bold text-[#811317]">Admin / admin</span> • Pegawai:{' '}
            <span className="font-bold text-slate-700">Nama Panggilan / kpu</span>
          </div>
        </div>

        <p className="mt-5 text-[11px] text-white/65 font-medium tracking-wide">
          © {new Date().getFullYear()} PERDANA — KPU Kabupaten Sukabumi
        </p>
      </div>
    </div>
  );
}
