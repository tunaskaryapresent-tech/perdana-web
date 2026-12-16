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
    <div className="min-h-screen w-full bg-primary-dark flex items-center justify-center relative overflow-hidden p-4 selection:bg-red-200">
      <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-primary-light rounded-full opacity-80 z-0 shadow-2xl pointer-events-none" />
      <div className="absolute -top-32 -right-32 w-[28rem] h-[28rem] bg-primary-light rounded-full opacity-80 z-0 shadow-2xl pointer-events-none" />

      <div className="relative z-10 w-full px-4 flex flex-col items-center">
        <div className="bg-card-rose w-full max-w-[330px] sm:max-w-[350px] rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col items-center border border-white/20 backdrop-blur-sm">
          <div className="mb-2.5 mt-1">
            <PerdanaLogo size="lg" />
          </div>
          <h1 className="text-xl font-bold text-[#811317] mb-0.5 tracking-wide">PERDANA</h1>
          <p className="text-[11px] text-gray-600 font-medium mb-0.5 text-center leading-tight">
            Sistem Pengajuan Perjalanan Dinas
          </p>
          <p className="text-[10px] text-gray-400 mb-4 text-center">KPU Kabupaten Sukabumi</p>

          <form onSubmit={handleSubmit} className="w-full">
            <div className="mb-3">
              <label className="block text-[11px] font-semibold text-gray-600 mb-1 ml-0.5">
                Nama pengguna
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <User className="w-4 h-4 text-gray-400" />
                </div>
                <input
                  type="text"
                  autoComplete="off"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm text-gray-700 bg-white placeholder-gray-400 focus:outline-none focus:bg-red-50/50 focus:border-[#881C1F] focus:ring-2 focus:ring-[#881C1F]/20 transition-all"
                  placeholder="Masukkan nama pengguna"
                />
              </div>
            </div>

            <div className="mb-5">
              <label className="block text-[11px] font-semibold text-gray-600 mb-1 ml-0.5">
                Kata sandi
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <LockKeyhole className="w-4 h-4 text-gray-400" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm text-gray-700 bg-white placeholder-gray-400 focus:outline-none focus:bg-red-50/50 focus:border-[#881C1F] focus:ring-2 focus:ring-[#881C1F]/20 transition-all"
                  placeholder="Masukkan kata sandi"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-gray-400 hover:text-gray-600 min-w-[36px] justify-center"
                  aria-label="Tampilkan sandi"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-perdana text-white font-semibold py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm flex items-center justify-center space-x-2 shadow-md shadow-red-900/20 disabled:opacity-70"
            >
              <span>{loading ? 'Memproses...' : 'Masuk'}</span>
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            </button>
          </form>
        </div>

        <div className="mt-4 sm:mt-5 text-[10px] sm:text-[11px] text-white/60 font-medium tracking-wide">
          © 2026 PERDANA - KPU Kabupaten Sukabumi
        </div>
      </div>
    </div>
  );
}
