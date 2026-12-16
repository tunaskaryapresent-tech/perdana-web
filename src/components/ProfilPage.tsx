'use client';

import { useMemo, useState } from 'react';
import { Clock, KeyRound, Loader2, Mail, PieChart } from 'lucide-react';
import { parseDaftarPeserta } from '@/lib/perdana';
import type { AuditLogItem, PegawaiItem, PengajuanItem } from '@/lib/types';

interface Props {
  user: PegawaiItem | null;
  pengajuan: PengajuanItem[];
  logs: AuditLogItem[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export default function ProfilPage({ user, pengajuan, logs, onRefresh, onToast }: Props) {
  const [email, setEmail] = useState(user?.email === '-' ? '' : user?.email || '');
  const [telepon, setTelepon] = useState(user?.telepon === '-' ? '' : user?.telepon || '');
  const [savingKontak, setSavingKontak] = useState(false);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const personalStats = useMemo(() => {
    if (!user) return { disetujui: 0, menunggu: 0, ditolak: 0 };
    const cleanFull = user.namaLengkap.toLowerCase();
    const cleanShort = user.namaBelakang.toLowerCase();
    const mine = pengajuan.filter((p) => {
      const list = parseDaftarPeserta(p.peserta).map((n) => n.toLowerCase());
      return list.some((n) => n.includes(cleanShort) || cleanFull.includes(n) || n.includes(cleanFull));
    });
    return {
      disetujui: mine.filter((p) => p.status === 'Disetujui').length,
      menunggu: mine.filter((p) => p.status.startsWith('Menunggu')).length,
      ditolak: mine.filter((p) => p.status === 'Ditolak').length,
    };
  }, [user, pengajuan]);

  const personalLogs = useMemo(() => {
    if (!user) return [];
    return logs.filter((l) => l.userId === user.kodeUser || l.userId === 'SYSTEM').slice(0, 10);
  }, [user, logs]);

  async function handleSaveKontak(e: React.FormEvent) {
    e.preventDefault();
    setSavingKontak(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateKontak', email, telepon }),
      });
      const json = await res.json();
      onToast(json.message || 'Selesai', json.ok ? 'success' : 'error');
      if (json.ok) await onRefresh();
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setSavingKontak(false);
    }
  }

  async function handleSavePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      onToast('Konfirmasi kata sandi baru tidak cocok.', 'error');
      return;
    }
    setSavingPwd(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updatePassword', oldPassword, newPassword }),
      });
      const json = await res.json();
      onToast(json.message || 'Selesai', json.ok ? 'success' : 'error');
      if (json.ok) {
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setSavingPwd(false);
    }
  }

  if (!user) return null;

  return (
    <div className="fade-in w-full max-w-5xl mx-auto pb-10 space-y-6">
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-[#7C1A1D]">Profil Pegawai</h2>
        <p className="text-xs text-slate-500 mt-1">Kelola informasi akun, kontak, dan kata sandi Anda</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left ID Card & Stats */}
        <div className="lg:col-span-1 space-y-5">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="h-20 bg-gradient-to-r from-[#811317] to-[#B22222]" />
            <div className="px-6 pb-6 flex flex-col items-center text-center">
              <div className="w-20 h-20 rounded-full bg-white border-4 border-white shadow-md flex items-center justify-center text-[#811317] font-extrabold text-2xl -mt-10 mb-3">
                {(user.namaLengkap || 'U').charAt(0).toUpperCase()}
              </div>
              <h3 className="font-bold text-slate-900 text-base leading-snug">{user.namaLengkap}</h3>
              <p className="text-[11px] font-semibold text-[#811317] bg-red-50 px-3 py-1 rounded-full border border-red-100 mt-1.5 mb-4">
                {user.jabatan} ({user.peranSistem})
              </p>

              <div className="w-full text-left space-y-3 pt-4 border-t border-slate-100 text-xs">
                <div>
                  <p className="text-[10px] text-slate-400 font-medium">NIP / GIGIT</p>
                  <p className="font-semibold text-slate-700 font-mono">{user.gigit}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-medium">Pangkat / Golongan</p>
                  <p className="font-semibold text-slate-700">{user.golongan}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-medium">Subbagian</p>
                  <p className="font-semibold text-slate-700 leading-snug">{user.subbagian}</p>
                </div>
              </div>
              <p className="mt-5 text-[9px] text-slate-400 uppercase tracking-wider">
                Komisi Pemilihan Umum Kab. Sukabumi
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
            <h4 className="text-xs font-bold text-slate-800 mb-3.5 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[#811317]" /> Statistik Perjalanan Anda
            </h4>
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="bg-emerald-50 rounded-xl p-2.5 border border-emerald-100">
                <p className="text-xl font-black text-emerald-700">{personalStats.disetujui}</p>
                <p className="text-[9px] text-emerald-600 font-semibold uppercase mt-0.5">Disetujui</p>
              </div>
              <div className="bg-amber-50 rounded-xl p-2.5 border border-amber-100">
                <p className="text-xl font-black text-amber-700">{personalStats.menunggu}</p>
                <p className="text-[9px] text-amber-600 font-semibold uppercase mt-0.5">Menunggu</p>
              </div>
              <div className="bg-red-50 rounded-xl p-2.5 border border-red-100">
                <p className="text-xl font-black text-red-700">{personalStats.ditolak}</p>
                <p className="text-[9px] text-red-600 font-semibold uppercase mt-0.5">Ditolak</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Forms & Activity Logs */}
        <div className="lg:col-span-2 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
              <h4 className="text-sm font-bold text-slate-800 mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#811317]" /> Kontak Informasi
              </h4>
              <form onSubmit={handleSaveKontak} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Alamat Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Telepon / WhatsApp</label>
                  <input
                    type="tel"
                    required
                    value={telepon}
                    onChange={(e) => setTelepon(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingKontak}
                  className="w-full bg-[#811317] hover:bg-[#6C1518] text-white py-2.5 rounded-xl text-sm font-semibold shadow-sm flex justify-center items-center gap-2 disabled:opacity-60"
                >
                  {savingKontak && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Perbarui Kontak</span>
                </button>
              </form>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
              <h4 className="text-sm font-bold text-slate-800 mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-slate-700" /> Ubah Kata Sandi
              </h4>
              <form onSubmit={handleSavePassword} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Kata Sandi Saat Ini</label>
                  <input
                    type="password"
                    required
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Kata Sandi Baru</label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Konfirmasi Sandi Baru</label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingPwd}
                  className="w-full bg-slate-800 hover:bg-slate-900 text-white py-2.5 rounded-xl text-sm font-semibold shadow-sm flex justify-center items-center gap-2 disabled:opacity-60"
                >
                  {savingPwd && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan Kata Sandi</span>
                </button>
              </form>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
            <h4 className="text-sm font-bold text-slate-800 mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#811317]" /> Riwayat Aktivitas Terbaru
            </h4>
            <div className="space-y-3">
              {personalLogs.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-4">Belum ada riwayat aktivitas.</p>
              ) : (
                personalLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs p-3 rounded-xl bg-slate-50 border border-slate-100"
                  >
                    <div>
                      <span className="font-bold text-slate-800">{log.action}</span>
                      <span className="text-slate-500"> — {log.keterangan}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono shrink-0">
                      {new Date(log.timestamp).toLocaleString('id-ID')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
