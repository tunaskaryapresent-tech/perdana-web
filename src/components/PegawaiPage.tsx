'use client';

import { useMemo, useState } from 'react';
import {
  CloudUpload,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { PNS_RANKS, PPPK_RANKS, SUBBAGIAN_LIST, hitungBobotHierarkiPegawai } from '@/lib/perdana';
import type { PegawaiItem, RoleName } from '@/lib/types';

interface Props {
  pegawai: PegawaiItem[];
  pendaftar: PegawaiItem[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const emptyForm = {
  id: 0,
  namaBelakang: '',
  password: '',
  gigit: '',
  namaLengkap: '',
  jabatan: '',
  tingkatJabatan: '',
  statusKepegawaian: 'PNS',
  golongan: '',
  subbagian: '',
  email: '',
  telepon: '',
  peranSistem: 'Pegawai' as RoleName,
  isKomisaris: false,
};

export default function PegawaiPage({ pegawai, pendaftar, isAdmin, onRefresh, onToast }: Props) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [approvingId, setApprovingId] = useState(0);
  const [temporaryPassword, setTemporaryPassword] = useState<{ nama: string; value: string } | null>(null);

  const sortedPegawai = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...pegawai]
      .filter((p) => {
        if (!q) return true;
        return (
          p.namaLengkap.toLowerCase().includes(q) ||
          p.namaBelakang.toLowerCase().includes(q) ||
          p.gigit.toLowerCase().includes(q) ||
          p.jabatan.toLowerCase().includes(q) ||
          p.peranSistem.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const wa = hitungBobotHierarkiPegawai(a);
        const wb = hitungBobotHierarkiPegawai(b);
        if (wa !== wb) return wa - wb;
        return a.namaLengkap.localeCompare(b.namaLengkap);
      });
  }, [pegawai, search]);

  const isKomisionerJab =
    form.jabatan === 'Ketua KPU' ||
    form.jabatan === 'Anggota KPU' ||
    form.jabatan === 'Ketua' ||
    form.jabatan === 'Anggota' ||
    form.statusKepegawaian === 'Komisioner KPU';
  const isSekretarisJab = form.jabatan.toLowerCase().includes('sekretaris');

  function openCreate() {
    setForm({ ...emptyForm });
    setModalOpen(true);
  }

  function openEdit(p: PegawaiItem) {
    setForm({
      id: p.id,
      namaBelakang: p.namaBelakang,
      password: '',
      gigit: p.gigit === '-' ? '' : p.gigit,
      namaLengkap: p.namaLengkap,
      jabatan: p.jabatan,
      tingkatJabatan: p.tingkatJabatan === '-' ? '' : p.tingkatJabatan,
      statusKepegawaian: p.statusKepegawaian || 'PNS',
      golongan: p.golongan === '-' ? '' : p.golongan,
      subbagian: p.subbagian === '-' ? '' : p.subbagian,
      email: p.email === '-' ? '' : p.email,
      telepon: p.telepon === '-' ? '' : p.telepon,
      peranSistem: p.peranSistem,
      isKomisaris: p.isKomisaris,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/pegawai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: form.id ? 'update' : 'create',
          ...form,
          isKomisaris: isKomisionerJab,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal menyimpan pegawai.', 'error');
        return;
      }
      onToast(json.message);
      setModalOpen(false);
      await onRefresh();
    } catch {
      onToast('Kesalahan jaringan saat menyimpan pegawai.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncOfficial() {
    setSyncing(true);
    try {
      const res = await fetch('/api/pegawai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'syncOfficial' }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal menyinkronkan pegawai.', 'error');
        return;
      }
      onToast(json.message);
      await onRefresh();
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setSyncing(false);
    }
  }

  async function handleResetPassword(p: PegawaiItem) {
    if (!confirm(`Reset kata sandi "${p.namaLengkap}" ke kata sandi sementara yang baru?`)) return;
    try {
      const res = await fetch('/api/pegawai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resetPassword', id: p.id }),
      });
      const json = await res.json();
      onToast(json.message || 'Selesai', json.ok ? 'success' : 'error');
      if (json.temporaryPassword) setTemporaryPassword({ nama: p.namaLengkap, value: json.temporaryPassword });
    } catch {
      onToast('Gagal mereset kata sandi.', 'error');
    }
  }

  async function handleApprove(p: PegawaiItem) {
    if (!confirm(`Aktifkan akun "${p.namaLengkap}" (${p.email})? Pastikan orang ini benar pegawai.`)) return;
    setApprovingId(p.id);
    try {
      const res = await fetch('/api/pegawai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approveRegistration', id: p.id }),
      });
      const json = await res.json();
      onToast(json.message || 'Selesai', json.ok ? 'success' : 'error');
      if (json.ok) await onRefresh();
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setApprovingId(0);
    }
  }

  async function handleDelete(p: PegawaiItem, question = `Nonaktifkan pegawai "${p.namaLengkap}"?`) {
    if (!confirm(question)) return;
    try {
      const res = await fetch('/api/pegawai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id: p.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal menghapus.', 'error');
        return;
      }
      onToast(json.message);
      await onRefresh();
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    }
  }

  const rankOptions =
    form.statusKepegawaian === 'PNS'
      ? PNS_RANKS
      : form.statusKepegawaian === 'PPPK'
        ? PPPK_RANKS
        : [];

  return (
    <>
    <div className="fade-in w-full max-w-6xl mx-auto pb-10 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Data Pegawai</h2>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-200/80 text-slate-700">
            {pegawai.length} Aktif
          </span>
        </div>
        {isAdmin && (
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleSyncOfficial}
              disabled={syncing}
              className="w-full sm:w-auto bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
              <span>{syncing ? 'Menyinkronkan...' : 'Sinkron 37 Pegawai Resmi'}</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="w-full sm:w-auto bg-[#811317] hover:bg-[#6C1518] text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold shadow-sm transition-all flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pegawai</span>
            </button>
          </div>
        )}
      </div>

      {isAdmin && temporaryPassword && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-start justify-between gap-3">
          <p>
            Kata sandi sementara <strong>{temporaryPassword.nama}</strong>:{' '}
            <span className="font-mono font-bold select-all">{temporaryPassword.value}</span>
            <span className="block text-xs mt-1">
              Catat sekarang, karena tidak akan ditampilkan lagi. Minta pegawai menggantinya di menu Profil.
            </span>
          </p>
          <button type="button" onClick={() => setTemporaryPassword(null)} aria-label="Tutup">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {isAdmin && pendaftar.length > 0 && (
        <div className="bg-white rounded-2xl border border-amber-200 shadow-sm p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Menunggu Persetujuan ({pendaftar.length})</h3>
          {pendaftar.map((p) => (
            <div
              key={p.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100 pt-3"
            >
              <div className="min-w-0 text-xs text-slate-600">
                <p className="text-sm font-semibold text-slate-900">{p.namaLengkap}</p>
                <p className="break-all">
                  {p.email} • mengaku sebagai {p.jabatan}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  disabled={approvingId === p.id}
                  onClick={() => handleApprove(p)}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-60"
                >
                  Setujui
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p, `Tolak pendaftaran "${p.namaLengkap}"?`)}
                  className="px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold"
                >
                  Tolak
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Search bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama, NIP/GIGIT, jabatan, atau role..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#881C1F]"
        />
      </div>

      {/* Mobile Employee Cards (< sm) */}
      <div className="sm:hidden space-y-3">
        {sortedPegawai.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-slate-400">
            <Users className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p className="text-sm font-semibold text-slate-600">Data pegawai tidak ditemukan.</p>
          </div>
        ) : (
          sortedPegawai.map((p) => {
            const roleBadgeColor =
              p.peranSistem === 'Admin'
                ? 'bg-red-50 text-red-700'
                : p.peranSistem === 'Ketua'
                  ? 'bg-purple-50 text-purple-700'
                  : p.peranSistem === 'Sekretaris'
                    ? 'bg-blue-50 text-blue-700'
                    : p.peranSistem === 'PPK'
                      ? 'bg-amber-50 text-amber-800'
                      : p.peranSistem === 'Bendahara'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-700';

            return (
              <div
                key={p.id}
                className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-red-50 text-[#811317] border border-red-100 flex items-center justify-center text-sm font-bold shrink-0 overflow-hidden">
                    {p.avatarDocId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/documents/${p.avatarDocId}`}
                        alt={p.namaLengkap}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (p.namaLengkap || 'U').charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900 leading-snug">{p.namaLengkap}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{p.jabatan}</p>
                    <p className="text-xs text-slate-500">
                      {p.golongan !== '-' ? p.golongan : p.statusKepegawaian}
                      {p.gigit && p.gigit !== '-' ? ` • ${p.gigit}` : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {p.isKomisaris && (
                        <span className="px-2 py-0.5 bg-purple-50 text-purple-700 text-xs rounded-md font-semibold">
                          Komisioner
                        </span>
                      )}
                      <span className={`px-2 py-0.5 ${roleBadgeColor} text-xs rounded-md font-semibold`}>
                        {p.peranSistem}
                      </span>
                    </div>
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="flex-1 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResetPassword(p)}
                      className="py-2 px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="py-2 px-3 rounded-xl bg-white border border-red-200 hover:bg-red-50 text-red-600 text-xs font-semibold flex items-center justify-center"
                      title="Nonaktifkan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table (>= sm) */}
      <div className="hidden sm:block bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[540px]">
            <thead>
              <tr className="border-b border-slate-100 text-xs text-slate-700 font-bold bg-slate-50/70">
                <th className="py-3.5 px-4 hidden sm:table-cell">NIP / GIGIT</th>
                <th className="py-3.5 px-4 min-w-[210px]">Nama Pegawai</th>
                <th className="py-3.5 px-4">Jabatan &amp; Golongan</th>
                <th className="py-3.5 px-4 hidden md:table-cell">Email</th>
                <th className="py-3.5 px-4 hidden lg:table-cell">Telepon</th>
                {isAdmin && <th className="py-3.5 px-4 text-center">Aksi</th>}
              </tr>
            </thead>
            <tbody className="text-sm text-slate-600 divide-y divide-slate-100">
              {sortedPegawai.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-slate-400">
                    <Users className="w-10 h-10 mx-auto mb-3 opacity-40" />
                    <p className="text-sm font-semibold text-slate-500">Data pegawai tidak ditemukan.</p>
                  </td>
                </tr>
              ) : (
                sortedPegawai.map((p) => {
                  const roleBadgeColor =
                    p.peranSistem === 'Admin'
                      ? 'bg-red-100 text-red-800'
                      : p.peranSistem === 'Ketua'
                        ? 'bg-purple-100 text-purple-800'
                        : p.peranSistem === 'Sekretaris'
                          ? 'bg-blue-100 text-blue-800'
                          : p.peranSistem === 'PPK'
                            ? 'bg-amber-100 text-amber-800'
                            : p.peranSistem === 'Bendahara'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-700';

                  return (
                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-4 hidden sm:table-cell text-xs font-mono text-slate-700 whitespace-nowrap">
                        {p.gigit || '-'}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-red-50 text-[#811317] border border-red-100 flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden">
                            {p.avatarDocId ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={`/api/documents/${p.avatarDocId}`}
                                alt={p.namaLengkap}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              (p.namaLengkap || 'U').charAt(0).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-900 text-sm block leading-snug">
                              {p.namaLengkap}
                            </span>
                            <div className="text-xs text-slate-400 font-mono sm:hidden">
                              {p.gigit && p.gigit !== '-' ? p.gigit : ''}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {p.isKomisaris && (
                                <span className="px-2 py-0.5 bg-purple-50 text-purple-700 text-xs rounded-md font-semibold">
                                  Komisioner
                                </span>
                              )}
                              <span className={`px-2 py-0.5 ${roleBadgeColor} text-xs rounded-md font-semibold`}>
                                {p.peranSistem}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <div className="font-semibold text-slate-800">{p.jabatan}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.golongan !== '-' ? p.golongan : p.statusKepegawaian}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 hidden md:table-cell text-xs">{p.email}</td>
                      <td className="py-3.5 px-4 text-slate-500 hidden lg:table-cell text-xs">{p.telepon}</td>
                      {isAdmin && (
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <div className="flex justify-center items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                              title="Edit Pegawai"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResetPassword(p)}
                              className="p-2 rounded-lg text-slate-500 hover:bg-amber-50 hover:text-amber-700 transition-colors"
                              title="Reset Kata Sandi"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(p)}
                              className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                              title="Nonaktifkan"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>

      {/* Modal Tambah / Edit Pegawai — dirender di luar .fade-in agar selalu tepat di tengah layar */}
      {modalOpen && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setModalOpen(false)}
          />
          <div className="relative z-10 bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-3xl flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center shrink-0">
              <h3 className="text-lg font-bold text-slate-900">
                {form.id ? 'Edit Data Pegawai' : 'Tambah Pegawai Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-red-50 hover:text-red-600 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nama Panggilan (Username) *</label>
                  <input
                    type="text"
                    required
                    value={form.namaBelakang}
                    onChange={(e) => setForm({ ...form, namaBelakang: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Kata Sandi {form.id ? '(Opsional)' : '*'}
                  </label>
                  <input
                    type="password"
                    required={!form.id}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    minLength={8}
                    placeholder={form.id ? '••••••••' : 'Minimal 8 karakter'}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Nama Lengkap &amp; Gelar *</label>
                  <input
                    type="text"
                    required
                    value={form.namaLengkap}
                    onChange={(e) => setForm({ ...form, namaLengkap: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Jabatan *</label>
                  <input
                    type="text"
                    required
                    list="jabatan-kpu-options"
                    value={form.jabatan}
                    onChange={(e) => {
                      const val = e.target.value;
                      const isKom =
                        val === 'Ketua' ||
                        val === 'Anggota' ||
                        val === 'Ketua KPU' ||
                        val === 'Anggota KPU';
                      setForm({
                        ...form,
                        jabatan: val,
                        isKomisaris: isKom,
                        statusKepegawaian: isKom ? 'Komisioner KPU' : form.statusKepegawaian,
                      });
                    }}
                    placeholder="Pilih atau ketik jabatan pegawai..."
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#881C1F]"
                  />
                  <datalist id="jabatan-kpu-options">
                    <option value="Ketua" />
                    <option value="Anggota" />
                    <option value="Sekretaris" />
                    <option value="Kasubbag Sosparmas dan SDM" />
                    <option value="Kasubbag Teknis dan Hukum" />
                    <option value="Kasubbag Keuangan, Umum dan Logistik" />
                    <option value="Kasubbag Rendatin" />
                    <option value="Fungsional" />
                    <option value="Fungsional Umum" />
                    <option value="Ahli Pertama-Penata Kelola Pemilu" />
                    <option value="Pelaksana" />
                  </datalist>
                </div>

                {!isKomisionerJab && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">NIP / GIGIT / NIK</label>
                    <input
                      type="text"
                      value={form.gigit}
                      onChange={(e) => setForm({ ...form, gigit: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                    />
                  </div>
                )}

                {!isKomisionerJab && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">Tingkat Jabatan</label>
                    <input
                      type="text"
                      value={form.tingkatJabatan}
                      onChange={(e) => setForm({ ...form, tingkatJabatan: e.target.value })}
                      placeholder="Contoh: Kasubbag, Fungsional, Pelaksana"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold mb-1">Status Kepegawaian *</label>
                  <select
                    required
                    value={form.statusKepegawaian}
                    onChange={(e) => setForm({ ...form, statusKepegawaian: e.target.value, golongan: '' })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#881C1F]"
                  >
                    <option value="PNS">PNS</option>
                    <option value="PPPK">PPPK</option>
                    <option value="Non-ASN">PPNPN / Non-ASN</option>
                    <option value="Komisioner KPU">Komisioner KPU</option>
                  </select>
                </div>

                {rankOptions.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">Pangkat &amp; Golongan Ruang</label>
                    <select
                      value={form.golongan}
                      onChange={(e) => setForm({ ...form, golongan: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#881C1F]"
                    >
                      <option value="">Pilih Pangkat / Golongan</option>
                      {rankOptions.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                      {form.golongan && !rankOptions.includes(form.golongan) && (
                        <option value={form.golongan}>{form.golongan}</option>
                      )}
                    </select>
                  </div>
                )}

                {!isKomisionerJab && !isSekretarisJab && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">Subbagian</label>
                    <select
                      value={form.subbagian}
                      onChange={(e) => setForm({ ...form, subbagian: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#881C1F]"
                    >
                      <option value="">Pilih Subbagian</option>
                      {SUBBAGIAN_LIST.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                      {form.subbagian && !SUBBAGIAN_LIST.includes(form.subbagian) && (
                        <option value={form.subbagian}>{form.subbagian}</option>
                      )}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Telepon / WhatsApp</label>
                  <input
                    type="tel"
                    value={form.telepon}
                    onChange={(e) => setForm({ ...form, telepon: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Peran Sistem (RBAC) *</label>
                  <select
                    required
                    value={form.peranSistem}
                    onChange={(e) => setForm({ ...form, peranSistem: e.target.value as RoleName })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#881C1F]"
                  >
                    <option value="Admin">Admin</option>
                    <option value="Ketua">Ketua</option>
                    <option value="Sekretaris">Sekretaris</option>
                    <option value="PPK">PPK</option>
                    <option value="Bendahara">Bendahara</option>
                    <option value="Pegawai">Pegawai</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 bg-[#811317] hover:bg-[#681014] text-white font-semibold py-3 rounded-xl text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{saving ? 'Menyimpan...' : 'Simpan Data Pegawai'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="sm:w-40 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 py-3 rounded-xl text-sm font-semibold"
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
