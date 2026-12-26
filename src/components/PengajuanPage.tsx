'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Calendar,
  Car,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  bisaMemutuskanSt,
  cariUserDiList,
  checkScheduleConflicts,
  formatLamaHari,
  formatBulanTahun,
  formatRentangTanggal,
  formatTanggalIndo,
  hitungBobotHierarkiPegawai,
  isKomisionerUser,
  parseDaftarPeserta,
  sortPesertaByHierarki,
  tanggalWib,
} from '@/lib/perdana';
import { uploadDocumentSafe } from '@/lib/upload';
import type { PegawaiItem, PengajuanItem, RoleName, ScheduleConflict } from '@/lib/types';

interface Props {
  pengajuan: PengajuanItem[];
  pegawai: PegawaiItem[];
  userRole: RoleName;
  currentUser?: PegawaiItem | null;
  currentUserName?: string;
  initialMode?: 'list' | 'create';
  onModeConsumed?: () => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onPrintDocument: (type: 'st' | 'sppd', item: PengajuanItem) => void;
}

const FILTER_TABS = ['Semua', 'Menunggu Sekretaris', 'Menunggu Admin', 'Disetujui', 'Ditolak', 'Dibatalkan'] as const;

export default function PengajuanPage({
  pengajuan,
  pegawai,
  userRole,
  currentUser = null,
  currentUserName = '',
  initialMode = 'list',
  onModeConsumed,
  onRefresh,
  onToast,
  onPrintDocument,
}: Props) {
  const [view, setView] = useState<'list' | 'create' | 'detail'>(initialMode);
  const [filterStatus, setFilterStatus] = useState<string>('Semua');
  const [filterKategori, setFilterKategori] = useState<string>('Semua');
  const [filterMonth, setFilterMonth] = useState<string>('Semua');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingKode, setEditingKode] = useState<string | undefined>(undefined);
  const [editingWasRejected, setEditingWasRejected] = useState(false);
  const [editingRejectNote, setEditingRejectNote] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // Create form state
  const [judul, setJudul] = useState('');
  const [kategori, setKategori] = useState('Sekretariat');
  const [tujuan, setTujuan] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [tglBerangkat, setTglBerangkat] = useState('');
  const [tglKembali, setTglKembali] = useState('');
  const [transportasi, setTransportasi] = useState('Kendaraan Dinas');
  const [paket, setPaket] = useState('Perjalanan Dinas Biasa');
  const [alamat, setAlamat] = useState('');
  const [selectedPeserta, setSelectedPeserta] = useState<string[]>([]);
  const [pesertaSearch, setPesertaSearch] = useState('');
  const [undanganFile, setUndanganFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    if (initialMode === 'create') {
      resetCreateForm();
      setView('create');
      onModeConsumed?.();
    }
  }, [initialMode, onModeConsumed]);

  const sortedPegawai = useMemo(
    () =>
      [...pegawai].sort((a, b) => {
        const wa = hitungBobotHierarkiPegawai(a);
        const wb = hitungBobotHierarkiPegawai(b);
        if (wa !== wb) return wa - wb;
        return a.namaLengkap.localeCompare(b.namaLengkap);
      }),
    [pegawai]
  );

  const isKomisionerKategori = kategori === 'Komisioner';

  const filteredPegawaiChecklist = useMemo(() => {
    const q = pesertaSearch.trim().toLowerCase();
    return sortedPegawai.filter((p) => {
      const kom = isKomisionerUser(p);
      if (isKomisionerKategori ? !kom : kom) return false;
      if (!q) return true;
      return p.namaLengkap.toLowerCase().includes(q) || p.jabatan.toLowerCase().includes(q);
    });
  }, [sortedPegawai, pesertaSearch, isKomisionerKategori]);

  const liveConflicts: ScheduleConflict[] = useMemo(() => {
    if (!tglBerangkat || !tglKembali || selectedPeserta.length === 0) return [];
    return checkScheduleConflicts(selectedPeserta, tglBerangkat, tglKembali, pengajuan, editingKode, pegawai);
  }, [selectedPeserta, tglBerangkat, tglKembali, pengajuan, editingKode, pegawai]);

  // Peta proaktif seluruh pegawai yang sedang dinas di rentang tanggal terpilih (tampil sebelum dicentang)
  const busyEmployeeMap = useMemo(() => {
    const map = new Map<string, ScheduleConflict>();
    if (!tglBerangkat || !tglKembali) return map;
    const allNames = filteredPegawaiChecklist.map((p) => p.namaLengkap);
    const conflicts = checkScheduleConflicts(allNames, tglBerangkat, tglKembali, pengajuan, editingKode, pegawai);
    for (const c of conflicts) {
      if (!map.has(c.nama)) map.set(c.nama, c);
    }
    return map;
  }, [filteredPegawaiChecklist, tglBerangkat, tglKembali, pengajuan, editingKode, pegawai]);

  const conflictNamesSet = useMemo(() => new Set(liveConflicts.map((c) => c.nama)), [liveConflicts]);

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    for (const p of pengajuan) {
      const ym = (p.tglBerangkat || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) months.add(ym);
    }
    return [...months].sort((a, b) => b.localeCompare(a));
  }, [pengajuan]);

  const filteredPengajuan = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pengajuan.filter((p) => {
      const okStatus = filterStatus === 'Semua' || p.status === filterStatus;
      const okKat =
        filterKategori === 'Semua' ||
        (filterKategori === 'Komisioner'
          ? p.kategori.toLowerCase().includes('komisioner')
          : !p.kategori.toLowerCase().includes('komisioner'));
      const okMonth = filterMonth === 'Semua' || (p.tglBerangkat || '').startsWith(filterMonth);
      const okSearch =
        !q ||
        p.judul.toLowerCase().includes(q) ||
        p.tujuan.toLowerCase().includes(q) ||
        p.kodePengajuan.toLowerCase().includes(q) ||
        p.peserta.toLowerCase().includes(q);
      return okStatus && okKat && okMonth && okSearch;
    });
  }, [pengajuan, filterStatus, filterKategori, filterMonth, search]);

  const activeDetail = useMemo(
    () => pengajuan.find((p) => p.id === selectedId) || null,
    [pengajuan, selectedId]
  );

  function resetCreateForm() {
    setEditingId(null);
    setEditingKode(undefined);
    setEditingWasRejected(false);
    setEditingRejectNote('');
    setJudul('');
    setKategori('Sekretariat');
    setTujuan('');
    setDeskripsi('');
    setTglBerangkat('');
    setTglKembali('');
    setTransportasi('Kendaraan Dinas');
    setPaket('Perjalanan Dinas Biasa');
    setAlamat('');
    setSelectedPeserta([]);
    setPesertaSearch('');
    setUndanganFile(null);
  }

  function openEditPengajuan(p: PengajuanItem) {
    setEditingId(p.id);
    setEditingKode(p.kodePengajuan);
    setEditingWasRejected(p.status === 'Ditolak');
    setEditingRejectNote(p.catatanPenolakan || '');
    setJudul(p.judul);
    setKategori(p.kategori.toLowerCase().includes('komisioner') ? 'Komisioner' : 'Sekretariat');
    setTujuan(p.tujuan);
    setDeskripsi(p.deskripsi);
    setTglBerangkat(p.tglBerangkat.slice(0, 10));
    setTglKembali(p.tglKembali.slice(0, 10));
    setTransportasi(p.transportasi || 'Kendaraan Dinas');
    setPaket(p.paket || 'Perjalanan Dinas Biasa');
    setAlamat(p.alamat === '-' ? '' : p.alamat);
    const parsed = parseDaftarPeserta(p.peserta, pegawai);
    const normalized = parsed.map((n) => cariUserDiList(n, pegawai)?.namaLengkap || n);
    setSelectedPeserta([...new Set(normalized)]);
    setPesertaSearch('');
    setUndanganFile(null);
    setView('create');
  }

  async function handleDeletePengajuan(p: PengajuanItem) {
    const isPending = p.status.startsWith('Menunggu');
    const confirmMsg = isPending
      ? `Batalkan & hapus pengajuan "${p.judul}" (${p.kodePengajuan})?`
      : `Hapus permanen pengajuan "${p.judul}" (${p.kodePengajuan}${p.nomorSt ? ` • ${p.nomorSt}` : ''})?\n\nLaporan dan Pembayaran yang terhubung dengan pengajuan ini juga akan ikut dihapus.${
          p.status === 'Disetujui'
            ? '\n\nJika ST hanya perlu dibatalkan, pakai tombol Batalkan ST di halaman Detail agar nomor dan riwayatnya tetap tersimpan.'
            : ''
        }`;
    if (!confirm(confirmMsg)) return;
    setDeletingId(p.id);
    try {
      const res = await fetch('/api/pengajuan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id: p.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal menghapus pengajuan.', 'error');
        return;
      }
      onToast(json.message);
      if (selectedId === p.id) {
        setSelectedId(null);
        setView('list');
      }
      await onRefresh();
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  function canModifyPending(p: PengajuanItem): boolean {
    if (!p.status.startsWith('Menunggu')) return false;
    return userRole === 'Admin' || userRole === 'Sekretaris' || (Boolean(currentUserName) && p.createdBy === currentUserName);
  }

  function canResubmitRejected(p: PengajuanItem): boolean {
    if (p.status !== 'Ditolak') return false;
    return userRole === 'Admin' || userRole === 'Sekretaris' || (Boolean(currentUserName) && p.createdBy === currentUserName);
  }

  function canDeletePengajuan(p: PengajuanItem): boolean {
    if (userRole === 'Admin') return true;
    return canModifyPending(p);
  }

  function togglePeserta(namaLengkap: string) {
    setSelectedPeserta((prev) =>
      prev.includes(namaLengkap) ? prev.filter((x) => x !== namaLengkap) : [...prev, namaLengkap]
    );
  }

  async function uploadFileToServer(file: File, category: string): Promise<{ id: number; fileName: string } | null> {
    return uploadDocumentSafe(file, category);
  }

  async function executeSavePengajuan(allowOverlap = false) {
    setSubmitting(true);
    try {
      let undanganDocId: number | null = null;
      let undanganFileName = '';
      if (undanganFile) {
        const uploaded = await uploadFileToServer(undanganFile, 'UNDANGAN');
        if (uploaded) {
          undanganDocId = uploaded.id;
          undanganFileName = uploaded.fileName;
        }
      }

      const res = await fetch('/api/pengajuan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: editingId ? 'update' : 'create',
          ...(editingId ? { id: editingId } : {}),
          judul,
          kategori,
          tujuan,
          deskripsi,
          tglBerangkat,
          tglKembali,
          transportasi,
          paket,
          alamat,
          peserta: selectedPeserta,
          undanganDocId,
          undanganFileName,
          allowOverlap,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal menyimpan pengajuan.', 'error');
        return;
      }
      onToast(json.message);
      setConflictModalOpen(false);
      resetCreateForm();
      await onRefresh();
      setView('list');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan pengajuan.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedPeserta.length === 0) {
      onToast('Pilih minimal 1 peserta perjalanan dinas.', 'error');
      return;
    }
    if (new Date(tglKembali) < new Date(tglBerangkat)) {
      onToast('Tanggal kembali tidak boleh lebih awal dari tanggal berangkat.', 'error');
      return;
    }
    if (liveConflicts.length > 0) {
      setConflictModalOpen(true);
      return;
    }
    executeSavePengajuan();
  }

  async function handleUpdateStatus(
    statusBaru: 'Disetujui' | 'Ditolak',
    catatanPenolakan = '',
    allowOverlap = false
  ) {
    if (!activeDetail) return;
    if (statusBaru === 'Ditolak' && !catatanPenolakan.trim()) {
      onToast('Tuliskan alasan penolakan terlebih dahulu.', 'error');
      return;
    }
    setUpdatingStatus(true);
    try {
      const res = await fetch('/api/pengajuan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateStatus',
          id: activeDetail.id,
          status: statusBaru,
          ...(allowOverlap ? { allowOverlap: true } : {}),
          ...(statusBaru === 'Ditolak' ? { catatanPenolakan: catatanPenolakan.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        if (
          userRole === 'Admin' &&
          !allowOverlap &&
          Array.isArray(json.conflicts) &&
          confirm(`${json.message}\n\nTetap setujui sebagai Admin?`)
        ) {
          await handleUpdateStatus(statusBaru, catatanPenolakan, true);
          return;
        }
        onToast(json.message || 'Gagal memperbarui status.', 'error');
        return;
      }
      onToast(json.message);
      setRejectModalOpen(false);
      setRejectReason('');
      await onRefresh();
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleBatalkanSt() {
    if (!activeDetail || !cancelReason.trim()) return;
    setUpdatingStatus(true);
    try {
      const res = await fetch('/api/pengajuan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'batalkanSt', id: activeDetail.id, alasan: cancelReason.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal membatalkan Surat Tugas.', 'error');
        return;
      }
      onToast(json.message);
      setCancelModalOpen(false);
      await onRefresh();
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  }

  function statusBadgeClass(status: string) {
    if (status === 'Disetujui') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'Ditolak') return 'bg-red-50 text-red-700 border-red-200';
    if (status === 'Dibatalkan') return 'bg-slate-100 text-slate-700 border-slate-300';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }

  // ===================== CREATE FORM VIEW =====================
  if (view === 'create') {
    return (
      <div className="fade-in w-full max-w-4xl mx-auto pb-10">
        <div className="flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={() => {
              resetCreateForm();
              setView('list');
            }}
            className="flex items-center gap-2 text-slate-500 hover:text-[#811317] font-semibold text-sm"
          >
            <ArrowLeft className="w-4 h-4" /> Kembali
          </button>
          <h2 className="text-lg md:text-2xl font-bold tracking-tight text-slate-900 text-center">
            {editingId
              ? editingWasRejected
                ? `Ajukan Ulang ${editingKode || ''}`
                : `Edit Pengajuan ${editingKode || ''}`
              : 'Buat Pengajuan Baru'}
          </h2>
          <div className="w-16" />
        </div>

        {editingWasRejected && editingRejectNote && (
          <div className="mb-5 p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2.5">
            <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-red-800">Alasan Penolakan Sebelumnya:</p>
              <p className="mt-0.5 leading-relaxed">{editingRejectNote}</p>
            </div>
          </div>
        )}

        <form
          onSubmit={handleFormSubmit}
          className="bg-white p-5 md:p-8 rounded-2xl shadow-sm border border-slate-100 space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Judul Kegiatan <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                placeholder="Contoh: Rapat Koordinasi KPU Provinsi Jawa Barat"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kategori Perjalanan <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={kategori}
                onChange={(e) => {
                  const nextKat = e.target.value;
                  setKategori(nextKat);
                  setSelectedPeserta([]);
                }}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#881C1F]"
              >
                <option value="Sekretariat">Sekretariat (TTD Sekretaris)</option>
                <option value="Komisioner">Komisioner (TTD Ketua)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tujuan Perjalanan <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={tujuan}
              onChange={(e) => setTujuan(e.target.value)}
              placeholder="Contoh: KPU Provinsi Jawa Barat, Bandung"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Deskripsi Kegiatan <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              placeholder="Jelaskan maksud, agenda, atau dasar surat undangan kegiatan..."
              className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tanggal Berangkat <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={tglBerangkat}
                onChange={(e) => setTglBerangkat(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tanggal Kembali <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={tglKembali}
                onChange={(e) => setTglKembali(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Transportasi *</label>
              <select
                required
                value={transportasi}
                onChange={(e) => setTransportasi(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#881C1F]"
              >
                <option value="Kendaraan Dinas">Kendaraan Dinas</option>
                <option value="Kendaraan Pribadi">Kendaraan Pribadi</option>
                <option value="Kereta Api">Kereta Api</option>
                <option value="Pesawat">Pesawat</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Paket Perjalanan *</label>
              <select
                required
                value={paket}
                onChange={(e) => setPaket(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#881C1F]"
              >
                <option value="Perjalanan Dinas Biasa">Perjalanan Dinas Biasa</option>
                <option value="Dalam Kota">Dalam Kota</option>
                <option value="Fullday">Fullday</option>
                <option value="Fullboard">Fullboard</option>
                <option value="Halfday">Halfday</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Alamat Tujuan *</label>
            <textarea
              required
              rows={2}
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              placeholder="Alamat lengkap instansi/lokasi kegiatan..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Upload Undangan (PDF)
            </label>
            <label className="block border-2 border-dashed border-slate-200 rounded-xl p-5 text-center hover:bg-slate-50 transition-colors cursor-pointer">
              <input
                type="file"
                accept=".pdf"
                className="hidden"
                onChange={(e) => setUndanganFile(e.target.files?.[0] || null)}
              />
              <Upload className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
              <p className="text-xs text-slate-600 font-medium">
                {undanganFile ? undanganFile.name : 'Pilih berkas PDF'}
              </p>
            </label>
          </div>

          {/* Participant Checklist + Conflict Detection */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="text-xs font-semibold text-slate-700">
                {isKomisionerKategori
                  ? `Peserta Komisioner (${selectedPeserta.length})`
                  : `Peserta Sekretariat (${selectedPeserta.length})`}{' '}
                <span className="text-red-500">*</span>
              </label>
              {liveConflicts.length > 0 && (
                <span className="text-xs font-semibold text-amber-700 flex items-center gap-1 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                  <AlertTriangle className="w-3.5 h-3.5" /> {liveConflicts.length} Bentrok
                </span>
              )}
            </div>

            {liveConflicts.length > 0 && (
              <div className="mb-3 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  Peringatan Jadwal Bentrok Terdeteksi
                </p>
                {liveConflicts.map((c, idx) => (
                  <p key={idx} className="text-[11px] text-amber-800">
                    • <strong>{c.nama}</strong> sudah terjadwal di <em>{c.judul}</em> ({formatRentangTanggal(c.tglBerangkat, c.tglKembali)})
                  </p>
                ))}
              </div>
            )}

            <div className="relative mb-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pesertaSearch}
                onChange={(e) => setPesertaSearch(e.target.value)}
                placeholder="Filter nama pegawai..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#881C1F]"
              />
            </div>

            <div className="border border-slate-200 rounded-xl max-h-60 overflow-y-auto bg-slate-50/40 divide-y divide-slate-100 p-1">
              {filteredPegawaiChecklist.map((p) => {
                const checked = selectedPeserta.includes(p.namaLengkap);
                const busyConflict = busyEmployeeMap.get(p.namaLengkap);
                const hasConflict = checked && conflictNamesSet.has(p.namaLengkap);
                return (
                  <label
                    key={p.id}
                    className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition-colors ${
                      hasConflict
                        ? 'bg-red-50/90'
                        : busyConflict
                          ? 'bg-amber-50/50 hover:bg-amber-50'
                          : checked
                            ? 'bg-red-50/80'
                            : 'hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePeserta(p.namaLengkap)}
                        className="w-4 h-4 accent-[#811317] rounded shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 truncate">{p.namaLengkap}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {p.jabatan} {p.golongan !== '-' ? `• ${p.golongan}` : ''}
                        </p>
                      </div>
                    </div>
                    {hasConflict ? (
                      <span className="text-xs font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded-md shrink-0">
                        Bentrok ({busyConflict?.kodePengajuan})
                      </span>
                    ) : busyConflict ? (
                      <span
                        className="text-[11px] font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md shrink-0"
                        title={`Sedang bertugas: ${busyConflict.judul} (${formatRentangTanggal(busyConflict.tglBerangkat, busyConflict.tglKembali)})`}
                      >
                        Sedang Dinas
                      </span>
                    ) : null}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-slate-100">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 bg-[#811317] hover:bg-[#681014] text-white py-3 rounded-xl text-sm font-semibold shadow-md flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {submitting
                  ? 'Menyimpan...'
                  : editingWasRejected
                    ? 'Ajukan Ulang Pengajuan'
                    : 'Simpan Pengajuan'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                resetCreateForm();
                setView('list');
              }}
              className="sm:w-36 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 py-3 rounded-xl text-sm font-semibold"
            >
              Batal
            </button>
          </div>
        </form>

        {/* Conflict Confirmation Modal */}
        {conflictModalOpen && (
          <div className="!m-0 fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setConflictModalOpen(false)}
            />
            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-amber-200">
              <div className="p-5 border-b border-amber-100 bg-amber-50/80 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Bentrok Jadwal Pegawai (Anti Double-Trip)
                  </h3>
                  <p className="text-xs text-amber-900 mt-0.5">
                    Sesuai ketentuan audit BPK &amp; SPIP, pegawai tidak dapat ditugaskan ganda pada tanggal yang sama.
                  </p>
                </div>
              </div>
              <div className="p-5 max-h-72 overflow-y-auto space-y-2.5">
                {liveConflicts.map((c, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{c.nama}</span>
                      <span className="font-mono text-[11px] font-semibold text-red-700 bg-red-50 px-2 py-0.5 rounded">
                        {c.nomorSt || c.kodePengajuan}
                      </span>
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      {c.judul} — {c.tujuan}
                    </div>
                    <div className="text-[11px] text-amber-700 font-semibold mt-1">
                      {formatTanggalIndo(c.tglBerangkat)} s.d. {formatTanggalIndo(c.tglKembali)} ({c.status})
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-4 border-t border-slate-100 bg-slate-50 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => setConflictModalOpen(false)}
                  className="flex-1 py-2.5 px-4 bg-[#811317] hover:bg-[#681014] rounded-xl text-xs font-semibold text-white shadow-sm"
                >
                  Ubah Tanggal / Keluarkan Peserta Bentrok
                </button>
                {userRole === 'Admin' && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => executeSavePengajuan(true)}
                    className="sm:w-auto py-2.5 px-4 bg-white border border-amber-300 hover:bg-amber-50 text-amber-800 rounded-xl text-xs font-semibold"
                  >
                    {submitting ? 'Menyimpan...' : 'Override Admin'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ===================== DETAIL VIEW =====================
  if (view === 'detail' && activeDetail) {
    const pesertaSorted = sortPesertaByHierarki(parseDaftarPeserta(activeDetail.peserta, pegawai), pegawai);
    const berwenang = bisaMemutuskanSt(currentUser || { role: userRole }, activeDetail.kategori);
    const canAct = berwenang && activeDetail.status.startsWith('Menunggu');

    return (
      <div className="fade-in w-full max-w-4xl mx-auto pb-10 space-y-5">
        <button
          type="button"
          onClick={() => setView('list')}
          className="flex items-center gap-2 text-slate-500 hover:text-[#811317] font-semibold text-sm"
        >
          <ArrowLeft className="w-4 h-4" /> Kembali ke Daftar Pengajuan
        </button>

        <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-slate-100 space-y-6 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-600">
                  {activeDetail.kodePengajuan}
                </span>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${statusBadgeClass(
                    activeDetail.status
                  )}`}
                >
                  {activeDetail.status}
                </span>
              </div>
              <h2 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 break-words [overflow-wrap:anywhere]">
                {activeDetail.judul}
              </h2>
              <p className="text-sm text-slate-600 mt-1 flex items-start gap-1.5 break-words [overflow-wrap:anywhere]">
                <MapPin className="w-4 h-4 text-[#811317] shrink-0 mt-0.5" />
                <span className="min-w-0 break-words [overflow-wrap:anywhere]">{activeDetail.tujuan}</span>
              </p>
            </div>
            {activeDetail.nomorSt && (
              <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-2.5 text-xs shrink-0">
                <span className="text-slate-500 block text-[11px]">Nomor Surat Tugas</span>
                <span className="font-bold text-[#811317] font-mono">{activeDetail.nomorSt}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl">
              <p className="text-slate-500 font-medium mb-1">Berangkat</p>
              <p className="font-bold text-slate-800">{formatTanggalIndo(activeDetail.tglBerangkat)}</p>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl">
              <p className="text-slate-500 font-medium mb-1">Kembali</p>
              <p className="font-bold text-slate-800">{formatTanggalIndo(activeDetail.tglKembali)}</p>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl">
              <p className="text-slate-500 font-medium mb-1">Lama / Kategori</p>
              <p className="font-bold text-slate-800">
                {formatLamaHari(activeDetail.tglBerangkat, activeDetail.tglKembali)} • {activeDetail.kategori}
              </p>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl">
              <p className="text-slate-500 font-medium mb-1">Transportasi / Paket</p>
              <p className="font-bold text-slate-800">
                {activeDetail.transportasi} ({activeDetail.paket})
              </p>
            </div>
          </div>

          <div className="text-sm text-slate-700 space-y-1.5 min-w-0">
            <p className="text-xs font-semibold text-slate-500">Deskripsi &amp; Alamat</p>
            <p className="whitespace-pre-line text-justify leading-relaxed break-words [overflow-wrap:anywhere]">
              {activeDetail.deskripsi}
            </p>
            <p className="text-xs text-slate-500 break-words [overflow-wrap:anywhere]">
              Alamat: {activeDetail.alamat}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-500 mb-3">
              Daftar Peserta ({pesertaSorted.length})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {pesertaSorted.map((nama, idx) => {
                const u = cariUserDiList(nama, pegawai);
                return (
                  <div
                    key={idx}
                    className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100"
                  >
                    <div className="w-7 h-7 rounded-lg bg-[#811317] text-white flex items-center justify-center text-xs font-bold shrink-0">
                      {idx + 1}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{u?.namaLengkap || nama}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {u?.jabatan || '-'} {u?.golongan && u.golongan !== '-' ? `• ${u.golongan}` : ''}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {activeDetail.undanganDocId && (
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-2">Lampiran Undangan</p>
              <a
                href={`/api/documents/${activeDetail.undanganDocId}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 px-4 py-2.5 rounded-xl text-xs font-bold"
              >
                <FileText className="w-4 h-4 text-red-600" />
                {activeDetail.undanganFileName || 'Undangan Kegiatan (PDF)'}
              </a>
            </div>
          )}

          {activeDetail.status === 'Ditolak' && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-2">
              <div className="flex items-start gap-2.5">
                <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-bold text-red-800">
                    Ditolak{activeDetail.approvedBy ? ` oleh ${activeDetail.approvedBy}` : ''}
                  </p>
                  <p className="mt-0.5 leading-relaxed break-words">
                    {activeDetail.catatanPenolakan || 'Tidak ada catatan tambahan.'}
                  </p>
                </div>
              </div>
              {canResubmitRejected(activeDetail) && (
                <button
                  type="button"
                  onClick={() => openEditPengajuan(activeDetail)}
                  className="px-4 py-2 rounded-xl bg-[#811317] hover:bg-[#681014] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Perbaiki &amp; Ajukan Ulang
                </button>
              )}
            </div>
          )}

          {activeDetail.status === 'Dibatalkan' && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-700 flex items-start gap-2.5">
              <Ban className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-bold text-slate-900">
                  Surat Tugas dibatalkan oleh {activeDetail.dibatalkanOleh}
                  {activeDetail.dibatalkanAt
                    ? ` pada ${formatTanggalIndo(tanggalWib(new Date(activeDetail.dibatalkanAt)))}`
                    : ''}
                </p>
                <p className="mt-0.5 leading-relaxed break-words">Alasan: {activeDetail.alasanPembatalan}</p>
                {activeDetail.approvedBy && (
                  <p className="mt-0.5 text-slate-500">Sebelumnya disetujui oleh {activeDetail.approvedBy}.</p>
                )}
              </div>
            </div>
          )}

          {(canModifyPending(activeDetail) || canDeletePengajuan(activeDetail)) && (
            <div className="flex flex-wrap gap-2.5 pt-2">
              {canModifyPending(activeDetail) && (
                <button
                  type="button"
                  onClick={() => openEditPengajuan(activeDetail)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit Pengajuan
                </button>
              )}
              {canDeletePengajuan(activeDetail) && (
                <button
                  type="button"
                  disabled={deletingId === activeDetail.id}
                  onClick={() => handleDeletePengajuan(activeDetail)}
                  className="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200/70 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />{' '}
                  {activeDetail.status.startsWith('Menunggu') ? 'Batalkan Pengajuan' : 'Hapus Pengajuan'}
                </button>
              )}
            </div>
          )}

          {canAct && (
            <div className="pt-5 border-t border-slate-100">
              <p className="text-xs font-bold text-slate-500 mb-3">Tindakan Persetujuan:</p>
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => handleUpdateStatus('Disetujui')}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-xl text-sm font-semibold shadow-md flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {updatingStatus ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Setujui &amp; Terbitkan ST / SPPD</span>
                </button>
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => {
                    setRejectReason('');
                    setRejectModalOpen(true);
                  }}
                  className="flex-1 bg-white hover:bg-red-50 text-red-600 border border-red-200 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Tolak Pengajuan</span>
                </button>
              </div>
            </div>
          )}

          {activeDetail.status === 'Disetujui' && (
            <div className="pt-5 border-t border-slate-100">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onPrintDocument('st', activeDetail)}
                  className="bg-[#811317] hover:bg-[#681014] text-white py-3 px-4 rounded-xl text-sm font-semibold shadow-sm flex items-center justify-center gap-2"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Surat Tugas (ST)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPrintDocument('sppd', activeDetail)}
                  className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 py-3 px-4 rounded-xl text-sm font-semibold shadow-sm flex items-center justify-center gap-2"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak SPPD ({pesertaSorted.length})</span>
                </button>
              </div>
              {berwenang && (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => {
                    setCancelReason('');
                    setCancelModalOpen(true);
                  }}
                  className="mt-3 w-full bg-white hover:bg-red-50 text-red-600 border border-red-200 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Ban className="w-4 h-4" />
                  <span>Batalkan ST</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Modal Pembatalan ST */}
        {cancelModalOpen && (
          <div className="!m-0 fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setCancelModalOpen(false)}
            />
            <div
              role="dialog"
              aria-labelledby="judul-batalkan-st"
              className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200"
            >
              <div className="p-5 border-b border-slate-100 bg-red-50/70 flex items-center justify-between">
                <h3 id="judul-batalkan-st" className="text-sm font-bold text-red-900 flex items-center gap-2">
                  <Ban className="w-4 h-4 text-red-600" /> Batalkan Surat Tugas
                </h3>
                <button
                  type="button"
                  aria-label="Tutup"
                  onClick={() => setCancelModalOpen(false)}
                  className="w-7 h-7 rounded-full hover:bg-red-100 text-red-700 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  <span className="font-mono font-bold text-slate-800">{activeDetail.nomorSt}</span> tidak berlaku lagi dan
                  tidak bisa diaktifkan kembali. Nomor dan riwayatnya tetap tersimpan, dan nomornya tidak dipakai ulang.
                </p>
                <label htmlFor="alasan-batalkan-st" className="block text-xs font-semibold text-slate-700">
                  Alasan pembatalan
                </label>
                <textarea
                  id="alasan-batalkan-st"
                  rows={3}
                  maxLength={500}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Contoh: kegiatan ditunda oleh penyelenggara"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#811317]"
                />
              </div>
              <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  disabled={updatingStatus || !cancelReason.trim()}
                  onClick={handleBatalkanSt}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {updatingStatus && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Batalkan ST
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Alasan Penolakan Pengajuan */}
        {rejectModalOpen && (
          <div className="!m-0 fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setRejectModalOpen(false)}
            />
            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200">
              <div className="p-5 border-b border-slate-100 bg-red-50/70 flex items-center justify-between">
                <h3 className="text-sm font-bold text-red-900 flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-red-600" /> Alasan Penolakan Pengajuan
                </h3>
                <button
                  type="button"
                  onClick={() => setRejectModalOpen(false)}
                  className="w-7 h-7 rounded-full hover:bg-red-100 text-red-700 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Lampiran undangan belum lengkap',
                    'Jadwal kegiatan perlu disesuaikan',
                    'Susunan peserta perlu direvisi',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRejectReason(preset)}
                      className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-red-50 hover:text-[#811317] text-slate-700 font-medium transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Tuliskan alasan penolakan agar pengaju dapat memperbaiki..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#811317]"
                />
              </div>
              <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={updatingStatus || !rejectReason.trim()}
                  onClick={() => handleUpdateStatus('Ditolak', rejectReason)}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {updatingStatus && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Konfirmasi Tolak
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ===================== LIST VIEW =====================
  return (
    <div className="fade-in w-full max-w-6xl mx-auto pb-10 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Pengajuan</h2>
        <button
          type="button"
          onClick={() => {
            resetCreateForm();
            setView('create');
          }}
          className="w-full sm:w-auto bg-[#811317] hover:bg-[#6C1518] text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Pengajuan</span>
        </button>
      </div>

      <div className="flex flex-col gap-3">
        <div className="no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 flex gap-2 overflow-x-auto">
          {FILTER_TABS.map((tab) => {
            const active = filterStatus === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterStatus(tab)}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-red-50 text-[#811317] border-red-200 font-bold'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5">
          <div className="relative col-span-2 sm:col-span-6">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kegiatan, tujuan, kode, atau peserta..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#881C1F]"
            />
          </div>
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            <option value="Semua">Semua Bulan</option>
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatBulanTahun(ym)}
              </option>
            ))}
          </select>
          <select
            value={filterKategori}
            onChange={(e) => setFilterKategori(e.target.value)}
            className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            <option value="Semua">Semua Kategori</option>
            <option value="Sekretariat">Sekretariat</option>
            <option value="Komisioner">Komisioner</option>
          </select>
        </div>
      </div>

      <div className="space-y-4">
        {filteredPengajuan.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center text-slate-400">
            <FileText className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p className="text-sm font-semibold text-slate-500">Belum ada data pengajuan.</p>
          </div>
        ) : (
          filteredPengajuan.map((p) => {
            const pesertaCount = parseDaftarPeserta(p.peserta, pegawai).length;
            return (
              <div
                key={p.id}
                className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md hover:border-slate-300 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 overflow-hidden"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-600">
                      {p.kodePengajuan}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-red-50 text-[#811317]">
                      {p.kategori}
                    </span>
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${statusBadgeClass(p.status)}`}>
                      {p.status}
                    </span>
                    {p.nomorSt && (
                      <span
                        className={`text-xs font-mono px-2.5 py-0.5 rounded-md ${
                          p.status === 'Dibatalkan'
                            ? 'text-slate-500 bg-slate-100 line-through'
                            : 'text-emerald-700 bg-emerald-50'
                        }`}
                      >
                        {p.nomorSt}
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-slate-900 leading-snug break-words [overflow-wrap:anywhere]">
                    {p.judul}
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 break-words [overflow-wrap:anywhere] max-w-full">
                      <MapPin className="w-3.5 h-3.5 text-[#811317] shrink-0" /> {p.tujuan}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" /> {formatRentangTanggal(p.tglBerangkat, p.tglKembali)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Car className="w-3.5 h-3.5 text-slate-400" /> {p.transportasi}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-slate-400" /> {pesertaCount} Peserta
                    </span>
                  </div>

                  {p.status === 'Dibatalkan' && (
                    <div className="mt-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-700">
                      <span className="font-bold">Alasan dibatalkan:</span> {p.alasanPembatalan}
                    </div>
                  )}
                  {p.status === 'Ditolak' && p.catatanPenolakan && (
                    <div className="mt-2 px-3 py-2 rounded-xl bg-red-50 border border-red-200/80 text-xs text-red-800">
                      <span className="font-bold">Alasan ditolak:</span> {p.catatanPenolakan}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
                  {canResubmitRejected(p) && (
                    <button
                      type="button"
                      onClick={() => openEditPengajuan(p)}
                      className="flex-1 md:flex-none justify-center px-3.5 py-2.5 md:py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold whitespace-nowrap flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Ajukan Ulang
                    </button>
                  )}
                  {canModifyPending(p) && (
                    <button
                      type="button"
                      onClick={() => openEditPengajuan(p)}
                      className="flex-1 md:flex-none justify-center px-3 py-2.5 md:py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                      title="Edit pengajuan"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                  )}
                  {p.status === 'Disetujui' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onPrintDocument('st', p)}
                        className="flex-1 md:flex-none justify-center px-3.5 py-2.5 md:py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" /> ST
                      </button>
                      <button
                        type="button"
                        onClick={() => onPrintDocument('sppd', p)}
                        className="flex-1 md:flex-none justify-center px-3.5 py-2.5 md:py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" /> SPPD
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(p.id);
                      setView('detail');
                    }}
                    className="flex-1 md:flex-none justify-center px-4 py-2.5 md:py-2 rounded-xl bg-[#811317] hover:bg-[#681014] text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" /> Detail
                  </button>
                  {canDeletePengajuan(p) && (
                    <button
                      type="button"
                      disabled={deletingId === p.id}
                      onClick={() => handleDeletePengajuan(p)}
                      className="px-3 py-2.5 md:py-2 rounded-xl bg-white hover:bg-red-50 border border-red-200 text-red-600 text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-50"
                      title={p.status.startsWith('Menunggu') ? 'Batalkan pengajuan' : 'Hapus pengajuan (Admin)'}
                      aria-label={p.status.startsWith('Menunggu') ? 'Batalkan pengajuan' : 'Hapus pengajuan'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
