'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FolderArchive,
  Link2,
  Loader2,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  MAK_LIST,
  SUMBER_DANA_LIST,
  cariUserDiList,
  formatBulanTahun,
  formatLamaHari,
  formatRupiah,
  formatTanggalSingkat,
  isPpkUser,
  parseDaftarPeserta,
  sortPesertaByHierarki,
  terbilang,
} from '@/lib/perdana';
import type {
  LaporanItem,
  PegawaiItem,
  PembayaranItem,
  PengajuanItem,
  PesertaBiayaItem,
  RoleName,
  SatkerConfig,
} from '@/lib/types';

interface Props {
  pembayaran: PembayaranItem[];
  pengajuan: PengajuanItem[];
  laporan: LaporanItem[];
  pegawai: PegawaiItem[];
  satker: SatkerConfig;
  userRole: RoleName;
  currentUser: PegawaiItem | null;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onPrintDocument: (type: 'rpd' | 'kuitansi' | 'bundel', item: PembayaranItem) => void;
}

export default function PembayaranPage({
  pembayaran,
  pengajuan,
  laporan,
  pegawai,
  satker,
  userRole,
  currentUser,
  onRefresh,
  onToast,
  onPrintDocument,
}: Props) {
  const [tab, setTab] = useState<'daftar' | 'buat'>('daftar');
  const [searchPay, setSearchPay] = useState('');
  const [filterMonthPay, setFilterMonthPay] = useState('Semua');
  const [filterStatusPay, setFilterStatusPay] = useState('Semua');
  const [selectedKodePengajuan, setSelectedKodePengajuan] = useState('');
  const [sumberDana, setSumberDana] = useState(SUMBER_DANA_LIST[0].value);
  const [akunBelanja, setAkunBelanja] = useState('524111');
  const [kodeKegiatan, setKodeKegiatan] = useState(
    '076.01.GG.2148.QBA.001 - Dukungan Operasional Tugas Teknis KPU'
  );
  const [namaPpk, setNamaPpk] = useState(satker.defaultPpkName);
  const [nipPpk, setNipPpk] = useState(satker.defaultPpkNip);
  const [namaBendahara, setNamaBendahara] = useState(satker.defaultBendaharaName);
  const [nipBendahara, setNipBendahara] = useState(satker.defaultBendaharaNip);
  const [biayaList, setBiayaList] = useState<PesertaBiayaItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [detailModal, setDetailModal] = useState<PembayaranItem | null>(null);
  const [ppkReviewModal, setPpkReviewModal] = useState<PembayaranItem | null>(null);
  const [ppkDraftBiaya, setPpkDraftBiaya] = useState<PesertaBiayaItem[]>([]);
  const [rejectPayModal, setRejectPayModal] = useState<PembayaranItem | null>(null);
  const [rejectPayReason, setRejectPayReason] = useState('');
  const [resubmitPayId, setResubmitPayId] = useState<number | null>(null);
  const [resubmitPayCode, setResubmitPayCode] = useState('');
  const [resubmitPayNote, setResubmitPayNote] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [paguInfo, setPaguInfo] = useState<{
    connected: boolean;
    tahun: string;
    availableYears?: string[];
    accounts?: {
      code: string;
      description: string;
      sumberDana: string;
      kodeProgram?: string;
      paguAkhir: number;
      realisasiSimkas: number;
      sisaAnggaran: number;
    }[];
    totalPagu: number;
    totalRealisasi: number;
    totalSisa: number;
    realisasiPerdanaDisetujui?: number;
    realisasiPerdanaMenunggu?: number;
  }>(() => {
    const activePays = pembayaran.filter((m) => m.status !== 'Ditolak');
    const disetujui = activePays
      .filter((m) => m.status === 'Disetujui')
      .reduce((s, m) => s + (Number(m.totalKeseluruhan) || 0), 0);
    const menunggu = activePays
      .filter((m) => m.status !== 'Disetujui')
      .reduce((s, m) => s + (Number(m.totalKeseluruhan) || 0), 0);
    return {
      connected: false,
      tahun: String(new Date().getFullYear()),
      availableYears: [],
      accounts: [],
      totalPagu: 0,
      totalRealisasi: disetujui,
      totalSisa: 0,
      realisasiPerdanaDisetujui: disetujui,
      realisasiPerdanaMenunggu: menunggu,
    };
  });
  const [loadingPagu, setLoadingPagu] = useState(false);

  const pembayaranSignature = useMemo(
    () => pembayaran.map((m) => `${m.id}:${m.status}:${m.totalKeseluruhan}`).join('|'),
    [pembayaran]
  );

  async function fetchSimkasPagu(tahunParam?: string) {
    setLoadingPagu(true);
    try {
      const qs = tahunParam ? `?tahun=${encodeURIComponent(tahunParam)}` : '';
      const r = await fetch(`/api/simkas-pagu${qs}`, { cache: 'no-store' });
      const json = await r.json();
      if (json.ok) setPaguInfo(json);
    } catch {
      // ignore
    } finally {
      setLoadingPagu(false);
    }
  }

  useEffect(() => {
    fetchSimkasPagu();
  }, [pembayaranSignature]);

  // Only Pengajuan whose Laporan is Selesai (Telah di-TTD) and not yet submitted to Pembayaran
  const eligiblePengajuan = useMemo(() => {
    const validCodes = new Set<string>();
    for (const l of laporan) {
      if (l.status.includes('Selesai')) {
        l.pengajuanIds
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((c) => validCodes.add(c));
      }
    }
    // Pembayaran yang ditolak diperbaiki lewat "Ajukan Ulang", bukan dibuat baru
    const alreadyPaidCodes = new Set(pembayaran.map((m) => m.kodePengajuan.trim()));
    return pengajuan.filter(
      (p) => p.status === 'Disetujui' && validCodes.has(p.kodePengajuan) && !alreadyPaidCodes.has(p.kodePengajuan)
    );
  }, [laporan, pengajuan, pembayaran]);

  const kodeDibatalkan = useMemo(
    () => new Set(pengajuan.filter((p) => p.status === 'Dibatalkan').map((p) => p.kodePengajuan)),
    [pengajuan]
  );

  const availablePayMonths = useMemo(() => {
    const set = new Set<string>();
    for (const m of pembayaran) {
      const ym = (m.tglBerangkat || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) set.add(ym);
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [pembayaran]);

  const filteredPembayaran = useMemo(() => {
    const q = searchPay.trim().toLowerCase();
    return pembayaran.filter((m) => {
      const okMonth = filterMonthPay === 'Semua' || (m.tglBerangkat || '').startsWith(filterMonthPay);
      const okStatus =
        filterStatusPay === 'Semua' ||
        (filterStatusPay === 'Menunggu PPK' ? m.status.startsWith('Menunggu') : m.status === filterStatusPay);
      const okSearch =
        !q ||
        m.judulPengajuan.toLowerCase().includes(q) ||
        m.tujuanPengajuan.toLowerCase().includes(q) ||
        m.kodePembayaran.toLowerCase().includes(q) ||
        m.akunBelanja.toLowerCase().includes(q) ||
        m.nomorSt.toLowerCase().includes(q);
      return okMonth && okStatus && okSearch;
    });
  }, [pembayaran, searchPay, filterMonthPay, filterStatusPay]);

  const selectedTrip = useMemo(
    () =>
      eligiblePengajuan.find((p) => p.kodePengajuan === selectedKodePengajuan) ||
      pengajuan.find((p) => p.kodePengajuan === selectedKodePengajuan) ||
      null,
    [eligiblePengajuan, pengajuan, selectedKodePengajuan]
  );

  function openResubmitPayment(item: PembayaranItem) {
    setResubmitPayId(item.id);
    setResubmitPayCode(item.kodePembayaran);
    setResubmitPayNote(item.catatanPenolakan || '');
    setSelectedKodePengajuan(item.kodePengajuan);
    setSumberDana(item.sumberDana || SUMBER_DANA_LIST[0].value);
    setAkunBelanja(item.akunBelanja || '524111');
    setKodeKegiatan(item.kodeKegiatan || '');
    setNamaPpk(item.namaPpk || satker.defaultPpkName);
    setNipPpk(item.nipPpk || satker.defaultPpkNip);
    setNamaBendahara(item.namaBendahara || satker.defaultBendaharaName);
    setNipBendahara(item.nipBendahara || satker.defaultBendaharaNip);
    setBiayaList(item.detailBiaya.map((d) => ({ ...d })));
    setTab('buat');
  }

  function resetPaymentForm() {
    setResubmitPayId(null);
    setResubmitPayCode('');
    setResubmitPayNote('');
    setSelectedKodePengajuan('');
    setBiayaList([]);
  }

  function handleSelectTrip(kode: string) {
    setSelectedKodePengajuan(kode);
    const trip = eligiblePengajuan.find((p) => p.kodePengajuan === kode);
    if (!trip) {
      setBiayaList([]);
      return;
    }
    const sortedNames = sortPesertaByHierarki(parseDaftarPeserta(trip.peserta, pegawai), pegawai);
    setBiayaList(
      sortedNames.map((nama) => {
        const u = cariUserDiList(nama, pegawai);
        return {
          nama: u?.namaLengkap || nama,
          nip: u?.gigit || '-',
          golongan: u?.golongan || '-',
          jabatan: u?.jabatan || '-',
          harian: 0,
          transport: 0,
          bensin: 0,
          hotel: 0,
          representasi: 0,
          total: 0,
        };
      })
    );
  }

  function handleSumberDanaChange(val: string) {
    setSumberDana(val);
    if (val.includes('Pilkada')) {
      setAkunBelanja('521219');
      setKodeKegiatan('HIBAH.PILKADA.NPHD - Operasional Tahapan Pemilihan Bupati & Wakil Bupati');
    } else if (val.includes('Pemprov')) {
      setAkunBelanja('521219');
      setKodeKegiatan('HIBAH.PEMPROV.JABAR - Dukungan Operasional Pemilihan Gubernur');
    } else {
      setAkunBelanja('524111');
      setKodeKegiatan('076.01.GG.2148.QBA.001 - Dukungan Operasional Tugas Teknis KPU');
    }
  }

  function updateBiayaField(
    index: number,
    field: 'harian' | 'transport' | 'bensin' | 'hotel' | 'representasi',
    val: string
  ) {
    const num = Math.max(0, parseInt(val.replace(/[^\d]/g, ''), 10) || 0);
    setBiayaList((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const next = { ...item, [field]: num };
        next.total = next.harian + next.transport + next.bensin + next.hotel + next.representasi;
        return next;
      })
    );
  }

  const grandTotal = useMemo(() => biayaList.reduce((acc, i) => acc + i.total, 0), [biayaList]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedKodePengajuan || biayaList.length === 0) {
      onToast('Pilih perjalanan dinas yang telah menyelesaikan Laporan TTD Basah.', 'error');
      return;
    }
    if (grandTotal <= 0) {
      onToast('Isi minimal satu komponen biaya pembayaran.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/pembayaran', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: resubmitPayId ? 'resubmit' : 'create',
          ...(resubmitPayId ? { id: resubmitPayId } : {}),
          kodePengajuan: selectedKodePengajuan,
          detailBiaya: biayaList,
          totalKeseluruhan: grandTotal,
          sumberDana,
          akunBelanja,
          kodeKegiatan,
          namaPpk,
          nipPpk,
          namaBendahara,
          nipBendahara,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal mengajukan pembayaran.', 'error');
        return;
      }
      onToast(json.message);
      resetPaymentForm();
      await onRefresh();
      setTab('daftar');
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function openPpkReview(item: PembayaranItem) {
    setPpkReviewModal(item);
    setPpkDraftBiaya(item.detailBiaya.map((d) => ({ ...d })));
  }

  function updatePpkDraftField(
    index: number,
    field: 'harian' | 'transport' | 'bensin' | 'hotel' | 'representasi',
    val: string
  ) {
    const num = Math.max(0, parseInt(val.replace(/[^\d]/g, ''), 10) || 0);
    setPpkDraftBiaya((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const next = { ...item, [field]: num };
        next.total = next.harian + next.transport + next.bensin + next.hotel + next.representasi;
        return next;
      })
    );
  }

  const ppkDraftTotal = useMemo(
    () => ppkDraftBiaya.reduce((sum, item) => sum + item.total, 0),
    [ppkDraftBiaya]
  );

  async function handleUpdateStatus(
    item: PembayaranItem,
    statusBaru: 'Disetujui' | 'Ditolak',
    customDetailBiaya?: PesertaBiayaItem[],
    catatanPenolakan = ''
  ) {
    if (statusBaru === 'Ditolak' && !catatanPenolakan.trim()) {
      onToast('Tuliskan alasan penolakan PPK terlebih dahulu.', 'error');
      return;
    }
    setUpdatingId(item.id);
    try {
      const res = await fetch('/api/pembayaran', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateStatus',
          id: item.id,
          status: statusBaru,
          ...(customDetailBiaya ? { detailBiaya: customDetailBiaya } : {}),
          ...(statusBaru === 'Ditolak' ? { catatanPenolakan: catatanPenolakan.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal memperbarui status pembayaran.', 'error');
        return;
      }
      onToast(json.message);
      setPpkReviewModal(null);
      setRejectPayModal(null);
      setRejectPayReason('');
      await onRefresh();
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="fade-in w-full max-w-6xl mx-auto pb-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Pembayaran</h2>

        {/* Tabs */}
        <div className="bg-white p-1 rounded-xl border border-slate-200/80 shadow-sm inline-flex w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setTab('daftar')}
            className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm transition-all ${
              tab === 'daftar' ? 'font-semibold bg-[#811317] text-white shadow-sm' : 'font-medium text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar ({pembayaran.length})
          </button>
          <button
            type="button"
            onClick={() => {
              resetPaymentForm();
              setTab('buat');
            }}
            className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm transition-all ${
              tab === 'buat' ? 'font-semibold bg-[#811317] text-white shadow-sm' : 'font-medium text-slate-600 hover:text-slate-900'
            }`}
          >
            {resubmitPayId ? (
              `Revisi ${resubmitPayCode}`
            ) : (
              <>
                Ajukan<span className="hidden sm:inline"> Pembayaran</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Monitoring Sisa Anggaran Perjalanan Dinas dari SIMKAS (Read-Only) */}
      {paguInfo && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Link2 className="w-4 h-4 text-[#811317]" />
              <span>Anggaran Perjadin SIMKAS ({paguInfo.tahun})</span>
            </div>
            <div className="flex items-center gap-2">
              {paguInfo.availableYears && paguInfo.availableYears.length > 1 && (
                <select
                  value={paguInfo.tahun}
                  onChange={(e) => fetchSimkasPagu(e.target.value)}
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700"
                >
                  {paguInfo.availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      TA {yr}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => fetchSimkasPagu(paguInfo.tahun)}
                disabled={loadingPagu}
                className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                title="Perbarui sisa anggaran dari SIMKAS"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingPagu ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Perbarui</span>
              </button>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                  paguInfo.connected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {paguInfo.connected ? 'SIMKAS Live' : 'Offline'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
            <div className="p-3 sm:p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <p className="text-xs font-medium text-slate-500">
                {paguInfo.connected ? 'Pagu DIPA Perjadin (SIMKAS)' : 'Realisasi Disetujui'}
              </p>
              <p className="text-base sm:text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                {formatRupiah(
                  paguInfo.connected
                    ? paguInfo.totalPagu
                    : paguInfo.realisasiPerdanaDisetujui || 0
                )}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <p className="text-xs font-medium text-slate-500">
                {paguInfo.connected ? 'Terpakai (Kuitansi SIMKAS)' : 'Menunggu Persetujuan'}
              </p>
              <p className="text-base sm:text-lg font-bold text-[#811317] tabular-nums mt-0.5">
                {formatRupiah(
                  paguInfo.connected
                    ? paguInfo.totalRealisasi
                    : paguInfo.realisasiPerdanaMenunggu || 0
                )}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 p-3 sm:p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80">
              <p className="text-xs font-semibold text-emerald-800">
                {paguInfo.connected ? 'Sisa Anggaran Perjadin' : 'Total Diajukan'}
              </p>
              <p className="text-lg font-extrabold text-emerald-700 tabular-nums mt-0.5">
                {formatRupiah(
                  paguInfo.connected
                    ? paguInfo.totalSisa
                    : (paguInfo.realisasiPerdanaDisetujui || 0) +
                        (paguInfo.realisasiPerdanaMenunggu || 0)
                )}
              </p>
            </div>
          </div>

          {paguInfo.connected && paguInfo.accounts && paguInfo.accounts.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-semibold">MAK</th>
                    <th className="py-2 px-3 font-semibold">Uraian Akun Perjadin</th>
                    <th className="py-2 px-3 font-semibold text-right">Pagu SIMKAS</th>
                    <th className="py-2 px-3 font-semibold text-right">Terpakai</th>
                    <th className="py-2 px-3 font-semibold text-right">Sisa Anggaran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paguInfo.accounts.map((acc, idx) => (
                    <tr key={`${acc.code}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                        {acc.code}
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        {acc.description}
                        {acc.sumberDana ? (
                          <span className="ml-1.5 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {acc.sumberDana}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-slate-700 whitespace-nowrap">
                        {formatRupiah(acc.paguAkhir)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-[#811317] whitespace-nowrap">
                        {formatRupiah(acc.realisasiSimkas)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                        {formatRupiah(acc.sisaAnggaran)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'daftar' ? (
        <div className="space-y-4">
          {/* Smart Filter Pembayaran */}
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5">
            <div className="relative col-span-2 sm:col-span-6">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchPay}
                onChange={(e) => setSearchPay(e.target.value)}
                placeholder="Cari kegiatan, tujuan, kode, atau MAK..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#881C1F]"
              />
            </div>
            <select
              value={filterMonthPay}
              onChange={(e) => setFilterMonthPay(e.target.value)}
              className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              <option value="Semua">Semua Bulan</option>
              {availablePayMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatBulanTahun(ym)}
                </option>
              ))}
            </select>
            <select
              value={filterStatusPay}
              onChange={(e) => setFilterStatusPay(e.target.value)}
              className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              <option value="Semua">Semua Status</option>
              <option value="Disetujui">Disetujui PPK</option>
              <option value="Menunggu PPK">Menunggu PPK</option>
              <option value="Ditolak">Ditolak</option>
            </select>
          </div>

          {filteredPembayaran.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-slate-400">
              <Receipt className="w-10 h-10 mx-auto mb-3 opacity-40" />
              <p className="text-sm font-semibold text-slate-600">Tidak ada data pembayaran sesuai filter.</p>
            </div>
          ) : (
            filteredPembayaran.map((item) => {
              const badge =
                item.status === 'Disetujui'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : item.status === 'Ditolak'
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200';
              return (
                <div
                  key={item.id}
                  className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 overflow-hidden"
                >
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700">
                        {item.kodePembayaran}
                      </span>
                      <span className="text-xs font-medium px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700">
                        {item.sumberDana} • MAK {item.akunBelanja}
                      </span>
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${badge}`}>
                        {item.status.startsWith('Menunggu') ? 'Menunggu PPK' : item.status}
                      </span>
                      {kodeDibatalkan.has(item.kodePengajuan) && (
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full border bg-slate-100 text-slate-700 border-slate-300">
                          ST Dibatalkan
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 break-words [overflow-wrap:anywhere]">
                      {item.judulPengajuan}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-600">
                      <span className="break-words [overflow-wrap:anywhere]">{item.tujuanPengajuan}</span>
                      <span>{item.detailBiaya.length} Peserta</span>
                      <span className="font-bold text-[#811317] tabular-nums">
                        {formatRupiah(item.totalKeseluruhan)}
                      </span>
                    </div>
                    {item.status === 'Ditolak' && item.catatanPenolakan && (
                      <div className="mt-2 px-3 py-2 rounded-xl bg-red-50 border border-red-200/80 text-xs text-red-800">
                        <span className="font-bold">Catatan PPK:</span> {item.catatanPenolakan}
                      </div>
                    )}
                  </div>

                  <div
                    className={`${
                      item.status === 'Disetujui' ? 'grid grid-cols-2' : 'flex flex-wrap'
                    } md:flex items-center gap-2 shrink-0 w-full md:w-auto`}
                  >
                    {item.status === 'Ditolak' && !kodeDibatalkan.has(item.kodePengajuan) && (
                      <button
                        type="button"
                        onClick={() => openResubmitPayment(item)}
                        className="flex-1 md:flex-none justify-center px-3.5 py-2.5 md:py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Ajukan Ulang
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailModal(item)}
                      className="flex-1 md:flex-none justify-center px-3.5 py-2.5 md:py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" /> Rincian
                    </button>

                    {isPpkUser(currentUser || { role: userRole }) && item.status.startsWith('Menunggu') && (
                      <>
                        <button
                          type="button"
                          disabled={updatingId === item.id}
                          onClick={() => openPpkReview(item)}
                          className="flex-1 md:flex-none justify-center px-3.5 py-2.5 md:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
                        >
                          {updatingId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ShieldCheck className="w-3.5 h-3.5" />
                          )}
                          Setujui Nominal (PPK)
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === item.id}
                          onClick={() => {
                            setRejectPayReason('');
                            setRejectPayModal(item);
                          }}
                          className="px-3 py-2.5 md:py-2 rounded-xl bg-white border border-red-200 hover:bg-red-50 text-red-600 text-xs font-semibold flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Tolak
                        </button>
                      </>
                    )}

                    {item.status === 'Disetujui' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onPrintDocument('rpd', item)}
                          className="flex-1 md:flex-none justify-center px-3.5 py-2.5 md:py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5" /> RPD
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintDocument('kuitansi', item)}
                          className="flex-1 md:flex-none justify-center px-3.5 py-2.5 md:py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5" /> Kuitansi
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintDocument('bundel', item)}
                          className="flex-1 md:flex-none justify-center px-3.5 py-2.5 md:py-2 rounded-xl bg-[#811317] hover:bg-[#681014] text-white text-xs font-semibold flex items-center gap-1.5"
                          title="Cetak 1 paket lengkap: ST + SPD + Laporan + RPD + Kuitansi"
                        >
                          <FolderArchive className="w-3.5 h-3.5" /> Bundel SPJ
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="max-w-4xl mx-auto space-y-6">
          {resubmitPayId && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2.5">
              <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-red-800">Revisi Pembayaran {resubmitPayCode} — Catatan PPK:</p>
                <p className="mt-0.5 leading-relaxed">{resubmitPayNote || 'Periksa kembali rincian nominal biaya.'}</p>
              </div>
            </div>
          )}

          {/* Seksi 1 */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-7 h-7 rounded-lg bg-red-50 text-[#811317] flex items-center justify-center font-bold text-xs">
                1
              </div>
              <h3 className="text-sm font-bold text-slate-800">Dasar Penugasan &amp; Laporan Disahkan</h3>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Pilih Perjalanan Dinas (Laporan TTD Basah Selesai) *
              </label>
              <select
                required
                disabled={Boolean(resubmitPayId)}
                value={selectedKodePengajuan}
                onChange={(e) => handleSelectTrip(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm bg-white disabled:bg-slate-100 focus:outline-none focus:border-[#881C1F]"
              >
                <option value="" disabled>
                  {eligiblePengajuan.length === 0
                    ? 'Belum ada perjalanan dengan Laporan TTD Basah Selesai'
                    : '-- Pilih Perjalanan Dinas --'}
                </option>
                {resubmitPayId && selectedTrip && !eligiblePengajuan.some((e) => e.kodePengajuan === selectedTrip.kodePengajuan) && (
                  <option value={selectedTrip.kodePengajuan}>
                    {selectedTrip.kodePengajuan} — {selectedTrip.judul} ({formatTanggalSingkat(selectedTrip.tglBerangkat)})
                  </option>
                )}
                {eligiblePengajuan.map((p) => (
                  <option key={p.kodePengajuan} value={p.kodePengajuan}>
                    {p.kodePengajuan} — {p.judul} ({formatTanggalSingkat(p.tglBerangkat)})
                  </option>
                ))}
              </select>
            </div>
            {selectedTrip && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <span className="text-slate-500 block text-[11px]">Tujuan</span>
                  <strong>{selectedTrip.tujuan}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Tanggal &amp; Durasi</span>
                  <strong>
                    {formatTanggalSingkat(selectedTrip.tglBerangkat)} (
                    {formatLamaHari(selectedTrip.tglBerangkat, selectedTrip.tglKembali)})
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">No. Surat Tugas</span>
                  <strong className="font-mono">{selectedTrip.nomorSt || '-'}</strong>
                </div>
              </div>
            )}
          </div>

          {/* Seksi 2 */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-7 h-7 rounded-lg bg-red-50 text-[#811317] flex items-center justify-center font-bold text-xs">
                2
              </div>
              <h3 className="text-sm font-bold text-slate-800">
                Pembebanan Anggaran (Sumber Dana &amp; Akun Belanja)
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Sumber Dana Pembiayaan *</label>
                <select
                  required
                  value={sumberDana}
                  onChange={(e) => handleSumberDanaChange(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#881C1F]"
                >
                  {SUMBER_DANA_LIST.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Mata Anggaran Kegiatan (MAK) *
                </label>
                <select
                  required
                  value={akunBelanja}
                  onChange={(e) => setAkunBelanja(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#881C1F]"
                >
                  {MAK_LIST.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Kode Kegiatan / Sub-Output (KRO / RO Satker)
              </label>
              <input
                type="text"
                value={kodeKegiatan}
                onChange={(e) => setKodeKegiatan(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-700 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#881C1F]"
              />
            </div>
          </div>

          {/* Seksi 3 */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-7 h-7 rounded-lg bg-red-50 text-[#811317] flex items-center justify-center font-bold text-xs">
                3
              </div>
              <h3 className="text-sm font-bold text-slate-900">Rincian Biaya per Peserta</h3>
            </div>

            {biayaList.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-xl bg-slate-50">
                Pilih perjalanan dinas pada bagian 1 untuk memuat peserta.
              </div>
            ) : (
              <div className="space-y-4">
                {biayaList.map((item, idx) => (
                  <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {idx + 1}. {item.nama}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.jabatan} • NIP: {item.nip}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-[#811317] bg-red-50 px-3 py-1 rounded-lg border border-red-100 tabular-nums">
                        {formatRupiah(item.total)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {(
                        [
                          ['harian', 'Uang Harian'],
                          ['transport', 'Transport'],
                          ['bensin', 'BBM / Lokal'],
                          ['hotel', 'Hotel'],
                          ['representasi', 'Representasi'],
                        ] as const
                      ).map(([field, label]) => (
                        <div key={field}>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">{label}</label>
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={item[field] || ''}
                            onChange={(e) => updateBiayaField(idx, field, e.target.value)}
                            placeholder="0"
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-semibold tabular-nums focus:outline-none focus:border-[#881C1F]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-gradient-to-r from-red-50 via-rose-50 to-white p-4 rounded-2xl border border-red-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 block">
                  Total Pengeluaran Riil (Grand Total)
                </span>
                <p className="text-[11px] text-slate-500 italic mt-0.5">
                  {terbilang(grandTotal)} Rupiah
                </p>
              </div>
              <span className="text-2xl font-black text-[#811317] tabular-nums">
                {formatRupiah(grandTotal)}
              </span>
            </div>
          </div>

          {/* Seksi 4 */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-7 h-7 rounded-lg bg-red-50 text-[#811317] flex items-center justify-center font-bold text-xs">
                4
              </div>
              <h3 className="text-sm font-bold text-slate-800">Pejabat Perbendaharaan Penandatangan</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#811317]" /> Pejabat Pembuat Komitmen (PPK)
                </p>
                <input
                  type="text"
                  required
                  value={namaPpk}
                  onChange={(e) => setNamaPpk(e.target.value)}
                  placeholder="Nama PPK"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                />
                <input
                  type="text"
                  required
                  value={nipPpk}
                  onChange={(e) => setNipPpk(e.target.value)}
                  placeholder="NIP PPK"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                />
              </div>
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-emerald-700" /> Bendahara Pengeluaran
                </p>
                <input
                  type="text"
                  required
                  value={namaBendahara}
                  onChange={(e) => setNamaBendahara(e.target.value)}
                  placeholder="Nama Bendahara"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                />
                <input
                  type="text"
                  required
                  value={nipBendahara}
                  onChange={(e) => setNipBendahara(e.target.value)}
                  placeholder="NIP Bendahara"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 bg-[#811317] hover:bg-[#681014] text-white py-3.5 rounded-xl text-sm font-bold shadow-md flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>
                {submitting
                  ? 'Menyimpan...'
                  : resubmitPayId
                    ? 'Ajukan Ulang ke PPK'
                    : 'Submit Pengajuan Pembayaran'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                resetPaymentForm();
                setTab('daftar');
              }}
              className="px-6 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 py-3.5 rounded-xl text-sm font-semibold"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Modal Verifikasi & Persetujuan Nominal Khusus PPK */}
      {ppkReviewModal && (
        <div className="!m-0 fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setPpkReviewModal(null)}
          />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-3xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-200">
            <div className="p-5 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-700" />
                  Persetujuan Nominal Pembayaran (PPK)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {ppkReviewModal.kodePembayaran} • {ppkReviewModal.judulPengajuan}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPpkReviewModal(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-200 text-slate-500 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="space-y-3">
                {ppkDraftBiaya.map((pst, idx) => (
                  <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {idx + 1}. {pst.nama}
                        </p>
                        <p className="text-xs text-slate-500">
                          {pst.jabatan} • {pst.nip}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-[#811317] bg-red-50 px-3 py-1 rounded-lg border border-red-100 tabular-nums">
                        {formatRupiah(pst.total)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      {(
                        [
                          ['harian', 'Uang Harian'],
                          ['transport', 'Transport'],
                          ['bensin', 'BBM / Lokal'],
                          ['hotel', 'Hotel'],
                          ['representasi', 'Representasi'],
                        ] as const
                      ).map(([field, label]) => (
                        <div key={field}>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={pst[field] || ''}
                            onChange={(e) => updatePpkDraftField(idx, field, e.target.value)}
                            placeholder="0"
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold tabular-nums focus:outline-none focus:border-[#811317]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 bg-emerald-50/70 rounded-xl border border-emerald-200 flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                <div>
                  <span className="text-xs font-bold text-emerald-900 block">Total Nominal Disetujui PPK</span>
                  <span className="text-[11px] text-emerald-700 italic">{terbilang(ppkDraftTotal)} Rupiah</span>
                </div>
                <span className="text-xl font-black text-emerald-800 tabular-nums">
                  {formatRupiah(ppkDraftTotal)}
                </span>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPpkReviewModal(null)}
                className="px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={updatingId === ppkReviewModal.id}
                onClick={() => {
                  const target = ppkReviewModal;
                  setPpkReviewModal(null);
                  setRejectPayReason('');
                  setRejectPayModal(target);
                }}
                className="px-4 py-2.5 bg-white border border-red-200 text-red-600 hover:bg-red-50 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <XCircle className="w-4 h-4" /> Tolak
              </button>
              <button
                type="button"
                disabled={updatingId === ppkReviewModal.id || ppkDraftTotal <= 0}
                onClick={() => handleUpdateStatus(ppkReviewModal, 'Disetujui', ppkDraftBiaya)}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {updatingId === ppkReviewModal.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                Setujui Nominal (PPK)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Alasan Penolakan PPK */}
      {rejectPayModal && (
        <div className="!m-0 fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setRejectPayModal(null)}
          />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200">
            <div className="p-5 border-b border-slate-100 bg-red-50/70 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-red-900 flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-red-600" /> Alasan Penolakan PPK
                </h3>
                <p className="text-[11px] text-red-700 mt-0.5">{rejectPayModal.kodePembayaran}</p>
              </div>
              <button
                type="button"
                onClick={() => setRejectPayModal(null)}
                className="w-7 h-7 rounded-full hover:bg-red-100 text-red-700 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Nominal hotel melebihi batas SBM',
                  'Uang harian belum sesuai lama hari',
                  'Rincian transport/BBM perlu diperbaiki',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRejectPayReason(preset)}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-red-50 hover:text-[#811317] text-slate-700 font-medium transition-colors"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                required
                value={rejectPayReason}
                onChange={(e) => setRejectPayReason(e.target.value)}
                placeholder="Tuliskan alasan penolakan agar Bendahara/Operator dapat merevisi nominal..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#811317]"
              />
            </div>
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectPayModal(null)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={updatingId === rejectPayModal.id || !rejectPayReason.trim()}
                onClick={() => handleUpdateStatus(rejectPayModal, 'Ditolak', undefined, rejectPayReason)}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                {updatingId === rejectPayModal.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Konfirmasi Tolak
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Breakdown Modal */}
      {detailModal && (
        <div className="!m-0 fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setDetailModal(null)}
          />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">{detailModal.judulPengajuan}</h3>
                <p className="text-[11px] text-slate-500">
                  {detailModal.kodePembayaran} • {detailModal.kodePengajuan}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-200 text-slate-500 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 bg-slate-50 rounded-xl text-xs">
                <div>
                  <span className="text-slate-500 block text-[11px]">Sumber Dana</span>
                  <strong>{detailModal.sumberDana}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">MAK</span>
                  <strong>{detailModal.akunBelanja}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Status</span>
                  <strong className="text-[#811317]">{detailModal.status}</strong>
                </div>
                <div className="col-span-2 sm:col-span-3 pt-2 border-t border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Kode Kegiatan</span>
                  <span className="font-mono text-[11px]">{detailModal.kodeKegiatan}</span>
                </div>
              </div>

              <div className="space-y-2.5">
                {detailModal.detailBiaya.map((pst, idx) => (
                  <div key={idx} className="p-3.5 rounded-xl border border-slate-200 text-xs space-y-2">
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>
                        {idx + 1}. {pst.nama}
                      </span>
                      <span className="text-[#811317] tabular-nums">{formatRupiah(pst.total)}</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] text-slate-600">
                      <div>Harian: {formatRupiah(pst.harian)}</div>
                      <div>Transport: {formatRupiah(pst.transport)}</div>
                      <div>Lokal: {formatRupiah(pst.bensin)}</div>
                      <div>Hotel: {formatRupiah(pst.hotel)}</div>
                      <div>Repr: {formatRupiah(pst.representasi)}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 bg-red-50 rounded-xl border border-red-100 flex justify-between items-center">
                <span className="text-xs font-bold text-slate-700">Total Keseluruhan</span>
                <span className="text-lg font-black text-[#811317] tabular-nums">
                  {formatRupiah(detailModal.totalKeseluruhan)}
                </span>
              </div>
            </div>
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="px-5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
