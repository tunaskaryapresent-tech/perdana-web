'use client';

import { useMemo, useRef, useState } from 'react';
import { Camera, Clock, KeyRound, Loader2, Mail, PieChart, Trash2 } from 'lucide-react';
import { hasDeliverableEmail } from '@/lib/email-address';
import { isUserParticipantInTrip } from '@/lib/perdana';
import { uploadDocumentSafe } from '@/lib/upload';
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
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const personalStats = useMemo(() => {
    if (!user) return { disetujui: 0, menunggu: 0, ditolak: 0 };
    const mine = pengajuan.filter((p) => isUserParticipantInTrip(user, p.peserta));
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

  async function handleAvatarFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast('Pilih berkas gambar (JPG, PNG, atau WEBP) untuk foto profil.', 'error');
      return;
    }
    setUploadingAvatar(true);
    try {
      const uploaded = await uploadDocumentSafe(file, 'AVATAR');
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateAvatar', avatarDocId: uploaded.id }),
      });
      const json = await res.json();
      onToast(json.message || 'Foto profil diperbarui.', json.ok ? 'success' : 'error');
      if (json.ok) await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunggah foto profil.', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    setUploadingAvatar(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateAvatar', avatarDocId: null }),
      });
      const json = await res.json();
      onToast(json.message || 'Foto profil dihapus.', json.ok ? 'success' : 'error');
      if (json.ok) await onRefresh();
    } catch {
      onToast('Gagal menghapus foto profil.', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  }

  if (!user) return null;

  return (
    <div className="fade-in w-full max-w-6xl mx-auto pb-10 space-y-6">
      <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Profil</h2>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left ID Card & Stats */}
        <div className="lg:col-span-1 space-y-5">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="h-20 bg-gradient-to-r from-[#811317] to-[#B22222]" />
            <div className="px-6 pb-6 flex flex-col items-center text-center">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleAvatarFileChange}
              />
              <div className="relative -mt-12 mb-3 group">
                <div className="w-24 h-24 rounded-full bg-white border-4 border-white shadow-md flex items-center justify-center text-[#811317] font-extrabold text-2xl overflow-hidden">
                  {user.avatarDocId ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/documents/${user.avatarDocId}`}
                      alt={user.namaLengkap}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{(user.namaLengkap || 'U').charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#811317] hover:bg-[#681014] text-white border-2 border-white shadow-md flex items-center justify-center transition-transform active:scale-95 disabled:opacity-60"
                  title="Unggah / Ganti Foto Profil"
                >
                  {uploadingAvatar ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <div className="flex items-center gap-2 mb-2">
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  className="text-xs font-semibold text-[#811317] hover:underline"
                >
                  {uploadingAvatar ? 'Mengunggah...' : user.avatarDocId ? 'Ganti Foto' : 'Upload Foto Profil'}
                </button>
                {user.avatarDocId && (
                  <>
                    <span className="text-slate-300">•</span>
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={handleRemoveAvatar}
                      className="text-xs font-medium text-slate-400 hover:text-red-600 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Hapus
                    </button>
                  </>
                )}
              </div>
              <h3 className="font-bold text-slate-900 text-base leading-snug">{user.namaLengkap}</h3>
              <p className="text-[11px] font-semibold text-[#811317] bg-red-50 px-3 py-1 rounded-full border border-red-100 mt-1.5 mb-4">
                {user.jabatan} ({user.peranSistem})
              </p>

              <div className="w-full text-left space-y-3 pt-4 border-t border-slate-100 text-sm">
                <div>
                  <p className="text-xs text-slate-500 font-medium">NIP / GIGIT</p>
                  <p className="font-semibold text-slate-800 font-mono">{user.gigit}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 font-medium">Pangkat / Golongan</p>
                  <p className="font-semibold text-slate-800">{user.golongan}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 font-medium">Subbagian</p>
                  <p className="font-semibold text-slate-800 leading-snug">{user.subbagian}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5">
            <h4 className="text-sm font-bold text-slate-900 mb-3.5 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[#811317]" /> Statistik Perjalanan
            </h4>
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="bg-emerald-50 rounded-xl p-3 border border-emerald-100">
                <p className="text-xl font-bold text-emerald-700">{personalStats.disetujui}</p>
                <p className="text-xs text-emerald-700 font-medium mt-0.5">Disetujui</p>
              </div>
              <div className="bg-amber-50 rounded-xl p-3 border border-amber-100">
                <p className="text-xl font-bold text-amber-700">{personalStats.menunggu}</p>
                <p className="text-xs text-amber-700 font-medium mt-0.5">Menunggu</p>
              </div>
              <div className="bg-red-50 rounded-xl p-3 border border-red-100">
                <p className="text-xl font-bold text-red-700">{personalStats.ditolak}</p>
                <p className="text-xs text-red-700 font-medium mt-0.5">Ditolak</p>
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
                  {!hasDeliverableEmail(user?.email || '') && (
                    <p className="mt-1.5 text-xs text-amber-700">
                      Isi email asli Anda. Email ini dipakai untuk menerima kode OTP saat lupa kata sandi dan
                      pemberitahuan perjalanan dinas.
                    </p>
                  )}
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
                <KeyRound className="w-4 h-4 text-[#811317]" /> Ubah Kata Sandi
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
                  className="w-full bg-[#811317] hover:bg-[#6C1518] text-white py-2.5 rounded-xl text-sm font-semibold shadow-sm flex justify-center items-center gap-2 disabled:opacity-60"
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
                    <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                      {new Date(log.timestamp).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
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
