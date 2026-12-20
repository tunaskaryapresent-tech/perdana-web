'use client';

import { useMemo, useState } from 'react';
import { CalendarRange, FileSpreadsheet, FileText } from 'lucide-react';
import {
  BULAN_INDO,
  cariUserDiList,
  formatRupiah,
  formatTanggalSingkat,
  hitungBobotHierarkiPegawai,
  parseDaftarPeserta,
} from '@/lib/perdana';
import {
  buildBpkRowsFromTrips,
  exportRekapBpkExcel,
  exportRekapSpipExcel,
  type BpkRow,
  type SpipDayCol,
  type SpipPrintRequestData,
} from '@/lib/excel';
import type { DashboardStats, PegawaiItem, PembayaranItem, PengajuanItem, SatkerConfig } from '@/lib/types';

interface Props {
  stats: DashboardStats;
  pengajuan: PengajuanItem[];
  pembayaran: PembayaranItem[];
  pegawai: PegawaiItem[];
  satker: SatkerConfig;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onPrintSpip: (data: SpipPrintRequestData) => void;
  onPrintBpk: (rows: BpkRow[], periodeLabel: string) => void;
}

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function buildMonthRange(yearNum: number, monthIdx: number) {
  const daysInMonth = new Date(yearNum, monthIdx + 1, 0).getDate();
  const startIso = `${yearNum}-${pad2(monthIdx + 1)}-01`;
  const endIso = `${yearNum}-${pad2(monthIdx + 1)}-${pad2(daysInMonth)}`;
  const days: SpipDayCol[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    days.push({
      iso: `${yearNum}-${pad2(monthIdx + 1)}-${pad2(d)}`,
      dayLabel: String(d),
    });
  }
  return { startIso, endIso, days };
}

function buildCustomDays(startIso: string, endIso: string): SpipDayCol[] {
  if (!startIso || !endIso || endIso < startIso) return [];
  const [y1, m1, d1] = startIso.split('-').map(Number);
  const [y2, m2, d2] = endIso.split('-').map(Number);
  const cur = new Date(y1, m1 - 1, d1);
  const end = new Date(y2, m2 - 1, d2);
  const sameMonth = y1 === y2 && m1 === m2;
  const days: SpipDayCol[] = [];

  while (cur <= end && days.length < 31) {
    const iso = `${cur.getFullYear()}-${pad2(cur.getMonth() + 1)}-${pad2(cur.getDate())}`;
    days.push({
      iso,
      dayLabel: sameMonth ? String(cur.getDate()) : `${cur.getDate()}/${cur.getMonth() + 1}`,
    });
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

export default function AnalitikPage({
  stats,
  pengajuan,
  pembayaran,
  pegawai,
  satker,
  onToast,
  onPrintSpip,
  onPrintBpk,
}: Props) {
  const now = new Date();
  const defaultYear = now.getFullYear();
  const defaultMonthIdx = now.getMonth();
  const defaultMonthRange = buildMonthRange(defaultYear, defaultMonthIdx);

  const [mode, setMode] = useState<'Bulanan' | 'Kalender'>('Bulanan');
  const [previewTab, setPreviewTab] = useState<'bpk' | 'spip'>('bpk');
  const [tahun, setTahun] = useState(String(defaultYear));
  const [bulan, setBulan] = useState(BULAN_INDO[defaultMonthIdx] || 'Januari');
  const [tglMulai, setTglMulai] = useState(defaultMonthRange.startIso);
  const [tglSelesai, setTglSelesai] = useState(defaultMonthRange.endIso);

  const monthlySeries = useMemo(() => {
    const items = stats.chartLabels.map((label, idx) => ({
      label,
      shortLabel: label.split(' ')[0] || label,
      usulan: stats.chartUsulan[idx] ?? 0,
      disetujui: stats.chartDisetujui[idx] ?? 0,
    }));
    const rawMax = Math.max(1, ...items.flatMap((i) => [i.usulan, i.disetujui]));
    const step = rawMax <= 4 ? 1 : Math.ceil(rawMax / 4);
    const maxVal = step * 4;
    const ticks = [0, step, step * 2, step * 3, maxVal];
    return { items, maxVal, ticks };
  }, [stats.chartLabels, stats.chartUsulan, stats.chartDisetujui]);

  const activeRange = useMemo(() => {
    if (mode === 'Bulanan') {
      const mIdx = Math.max(0, BULAN_INDO.indexOf(bulan));
      const yNum = parseInt(tahun, 10) || defaultYear;
      const built = buildMonthRange(yNum, mIdx);
      return {
        startIso: built.startIso,
        endIso: built.endIso,
        days: built.days,
        periodeLabel: `BULAN ${bulan.toUpperCase()} TAHUN ${yNum}`,
        headerMonthLabel: `BULAN ${bulan.toUpperCase()} ${yNum}`,
        fileSuffix: `${bulan}_${yNum}`,
      };
    }

    const start = tglMulai;
    const end = tglSelesai >= tglMulai ? tglSelesai : tglMulai;
    const days = buildCustomDays(start, end);
    const labelRange = `${formatTanggalSingkat(start)} s.d. ${formatTanggalSingkat(end)}`;
    return {
      startIso: start,
      endIso: end,
      days,
      periodeLabel: `PERIODE ${labelRange.toUpperCase()}`,
      headerMonthLabel: labelRange.toUpperCase(),
      fileSuffix: `${start}_sd_${end}`,
    };
  }, [mode, bulan, tahun, tglMulai, tglSelesai, defaultYear]);

  const filteredPengajuan = useMemo(() => {
    const { startIso, endIso } = activeRange;
    return pengajuan.filter((p) => {
      if (p.status !== 'Disetujui') return false;
      const pStart = (p.tglBerangkat || '').slice(0, 10);
      const pEnd = (p.tglKembali || p.tglBerangkat || '').slice(0, 10);
      if (!pStart) return false;
      return pStart <= endIso && pEnd >= startIso;
    });
  }, [pengajuan, activeRange]);

  const bpkRows = useMemo(
    () => buildBpkRowsFromTrips(filteredPengajuan, pembayaran, pegawai),
    [filteredPengajuan, pembayaran, pegawai]
  );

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

  const spipPreviewRows = useMemo(() => {
    return sortedPegawai.map((emp) => {
      const dayLabels = activeRange.days.map((d) => {
        const matched: string[] = [];
        for (const trip of filteredPengajuan) {
          const start = trip.tglBerangkat.slice(0, 10);
          const end = trip.tglKembali.slice(0, 10);
          if (!start || !end || d.iso < start || d.iso > end) continue;
          const pesertaList = parseDaftarPeserta(trip.peserta, pegawai);
          if (pesertaList.some((nama) => cariUserDiList(nama, [emp]) !== null)) {
            const t = (trip.tujuan || '').trim();
            if (t && !matched.includes(t)) matched.push(t);
          }
        }
        return matched.join(' / ');
      });

      const segments: { text: string; span: number }[] = [];
      let i = 0;
      while (i < dayLabels.length) {
        const cur = dayLabels[i];
        if (!cur) {
          segments.push({ text: '', span: 1 });
          i++;
        } else {
          let span = 1;
          while (i + span < dayLabels.length && dayLabels[i + span] === cur) span++;
          segments.push({ text: cur, span });
          i += span;
        }
      }
      return { emp, segments };
    });
  }, [sortedPegawai, activeRange.days, filteredPengajuan, pegawai]);

  const totalNilai = useMemo(
    () => bpkRows.reduce((s, r) => s + (typeof r.jumlahSppd === 'number' ? r.jumlahSppd : 0), 0),
    [bpkRows]
  );

  const totalDibayar = useMemo(
    () => bpkRows.filter((r) => r.statusPembayaran === 'DIBAYAR').length,
    [bpkRows]
  );

  function validateRange(): boolean {
    if (mode === 'Kalender' && tglSelesai < tglMulai) {
      onToast('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', 'error');
      return false;
    }
    if (activeRange.days.length === 0) {
      onToast('Rentang tanggal kalender tidak valid.', 'error');
      return false;
    }
    return true;
  }

  function buildSpipPayload(): SpipPrintRequestData {
    return {
      periodeLabel: activeRange.periodeLabel,
      headerMonthLabel: activeRange.headerMonthLabel,
      days: activeRange.days,
      pengajuan: filteredPengajuan,
    };
  }

  function handlePrintSpipPdf() {
    if (!validateRange()) return;
    onPrintSpip(buildSpipPayload());
  }

  async function handleExportSpipExcel() {
    if (!validateRange()) return;
    try {
      await exportRekapSpipExcel(buildSpipPayload(), pegawai, satker, activeRange.fileSuffix);
      onToast('Rekap SPIP Excel (.xlsx) berhasil diunduh.');
    } catch {
      onToast('Gagal mengekspor Rekap SPIP Excel.', 'error');
    }
  }

  function handlePrintBpkPdf() {
    if (!validateRange()) return;
    onPrintBpk(bpkRows, activeRange.periodeLabel);
  }

  async function handleExportBpkExcel() {
    if (!validateRange()) return;
    try {
      await exportRekapBpkExcel(bpkRows, activeRange.periodeLabel, activeRange.fileSuffix);
      onToast(`Rekap BPK Excel (${bpkRows.length} baris) berhasil diunduh.`);
    } catch {
      onToast('Gagal mengekspor Rekap BPK Excel.', 'error');
    }
  }

  return (
    <div className="fade-in w-full max-w-6xl mx-auto pb-10 space-y-6">
      <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Analitik &amp; Rekapitulasi</h2>

      <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col lg:flex-row gap-6">
        <div className="w-full lg:w-[42%] space-y-4">
          {/* Toggle Bulanan vs Rentang Tanggal Kalender */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">Filter Periode</label>
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setMode('Bulanan')}
                className={`py-2.5 text-xs font-semibold rounded-lg transition-colors ${
                  mode === 'Bulanan'
                    ? 'bg-[#811317] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Per Bulan
              </button>
              <button
                type="button"
                onClick={() => setMode('Kalender')}
                className={`py-2.5 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
                  mode === 'Kalender'
                    ? 'bg-[#811317] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" /> Pilih Tanggal
              </button>
            </div>
          </div>

          {mode === 'Bulanan' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Bulan</label>
                <select
                  value={bulan}
                  onChange={(e) => setBulan(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-medium bg-white"
                >
                  {BULAN_INDO.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Tahun</label>
                <select
                  value={tahun}
                  onChange={(e) => setTahun(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-medium bg-white"
                >
                  {['2025', '2026', '2027', '2028'].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Dari Tanggal</label>
                <input
                  type="date"
                  value={tglMulai}
                  onChange={(e) => setTglMulai(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Sampai Tanggal</label>
                <input
                  type="date"
                  value={tglSelesai}
                  min={tglMulai}
                  onChange={(e) => setTglSelesai(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                />
              </div>
            </div>
          )}

          {/* Ringkasan Periode */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-600">Surat Tugas Terbit</span>
              <strong className="text-slate-900">{filteredPengajuan.length} ST</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Peserta Tercatat</span>
              <strong className="text-slate-900">
                {bpkRows.length} ({totalDibayar} Dibayar)
              </strong>
            </div>
            <div className="flex justify-between pt-1 border-t border-slate-200">
              <span className="text-slate-600">Total Realisasi</span>
              <strong className="text-[#811317] tabular-nums">{formatRupiah(totalNilai)}</strong>
            </div>
          </div>

          {/* 2 Paket Output Lengkap: SPIP (PDF + Excel) & BPK (PDF + Excel) */}
          <div className="space-y-3 pt-1">
            <div className="p-3 rounded-xl border border-slate-200/80 bg-white space-y-2">
              <div className="text-xs font-bold text-slate-800">Rekap SPIP (Matriks Kalender)</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePrintSpipPdf}
                  className="bg-[#811317] hover:bg-[#681014] text-white py-2.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" /> PDF SPIP
                </button>
                <button
                  type="button"
                  onClick={handleExportSpipExcel}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" /> Excel SPIP
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200/80 bg-white space-y-2">
              <div className="text-xs font-bold text-slate-800">Rekap BPK (Format 28 Kolom)</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePrintBpkPdf}
                  className="bg-slate-800 hover:bg-slate-900 text-white py-2.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" /> PDF BPK
                </button>
                <button
                  type="button"
                  onClick={handleExportBpkExcel}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white py-2.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" /> Excel BPK
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="w-full lg:w-[58%] lg:border-l border-slate-100 lg:pl-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-bold text-slate-900">Frekuensi Perjalanan Dinas</h3>
            <div className="flex items-center gap-4 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#811317]" /> Total Usulan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" /> Disetujui
              </span>
            </div>
          </div>
          <div className="w-full flex-1 flex items-center">
            <svg
              viewBox="0 0 600 220"
              className="w-full h-64 select-none overflow-visible"
              role="img"
              aria-label="Grafik frekuensi perjalanan dinas"
            >
              {monthlySeries.ticks.map((tick) => {
                const y = 184 - (tick / monthlySeries.maxVal) * 156;
                return (
                  <g key={tick}>
                    <line
                      x1="34"
                      x2="592"
                      y1={y}
                      y2={y}
                      stroke={tick === 0 ? '#e2e8f0' : '#f1f5f9'}
                      strokeDasharray={tick === 0 ? undefined : '4 4'}
                      strokeWidth="1"
                    />
                    <text
                      x="26"
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-medium tabular-nums"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {monthlySeries.items.map((item, idx) => {
                const count = monthlySeries.items.length || 1;
                const slotWidth = 550 / count;
                const slotX = 38 + idx * slotWidth;
                const centerX = slotX + slotWidth / 2;
                const barWidth = Math.min(24, Math.max(14, slotWidth * 0.24));
                const gap = 5;

                const hUsulan = (item.usulan / monthlySeries.maxVal) * 156;
                const hDisetujui = (item.disetujui / monthlySeries.maxVal) * 156;
                const yUsulan = 184 - hUsulan;
                const yDisetujui = 184 - hDisetujui;

                return (
                  <g key={item.label}>
                    <rect
                      x={centerX - barWidth - gap / 2}
                      y={item.usulan > 0 ? yUsulan : 182}
                      width={barWidth}
                      height={item.usulan > 0 ? Math.max(4, hUsulan) : 2}
                      rx="4"
                      fill={item.usulan > 0 ? '#811317' : '#e2e8f0'}
                    />
                    {item.usulan > 0 && (
                      <text
                        x={centerX - barWidth / 2 - gap / 2}
                        y={yUsulan - 5}
                        textAnchor="middle"
                        className="fill-slate-600 text-[10px] font-bold tabular-nums"
                      >
                        {item.usulan}
                      </text>
                    )}

                    <rect
                      x={centerX + gap / 2}
                      y={item.disetujui > 0 ? yDisetujui : 182}
                      width={barWidth}
                      height={item.disetujui > 0 ? Math.max(4, hDisetujui) : 2}
                      rx="4"
                      fill={item.disetujui > 0 ? '#059669' : '#e2e8f0'}
                    />
                    {item.disetujui > 0 && (
                      <text
                        x={centerX + barWidth / 2 + gap / 2}
                        y={yDisetujui - 5}
                        textAnchor="middle"
                        className="fill-emerald-700 text-[10px] font-bold tabular-nums"
                      >
                        {item.disetujui}
                      </text>
                    )}

                    <text
                      x={centerX}
                      y="204"
                      textAnchor="middle"
                      className="fill-slate-500 text-[11px] font-semibold"
                    >
                      {item.shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* Pratinjau Interaktif BPK & SPIP */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setPreviewTab('bpk')}
              className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                previewTab === 'bpk'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pratinjau BPK ({bpkRows.length})
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab('spip')}
              className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                previewTab === 'spip'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pratinjau SPIP ({sortedPegawai.length})
            </button>
          </div>
          <span className="text-xs font-semibold text-slate-500">{activeRange.periodeLabel}</span>
        </div>

        {previewTab === 'bpk' ? (
          <>
            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {bpkRows.length === 0 ? (
                <div className="py-10 px-4 text-center text-sm text-slate-400">
                  Tidak ada perjalanan dinas pada periode ini.
                </div>
              ) : (
                bpkRows.map((r, i) => (
                  <div key={i} className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold text-slate-600 truncate">
                        {r.nomorSt}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                          r.statusPembayaran === 'DIBAYAR'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {r.statusPembayaran}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">{r.namaTanpaGelar}</p>
                    <p className="text-xs text-slate-600 line-clamp-2">{r.namaKegiatan}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1">
                      <span>
                        {r.daerahTujuan} • {r.tglBerangkat} ({r.jumlahSpd} Hari)
                      </span>
                      {typeof r.jumlahSppd === 'number' && (
                        <span className="font-bold text-[#811317] tabular-nums">
                          {formatRupiah(r.jumlahSppd)}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[820px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <th className="py-3 px-3 text-center w-10">No</th>
                    <th className="py-3 px-3">No. Surat Tugas</th>
                    <th className="py-3 px-3">Nama (Tanpa Gelar)</th>
                    <th className="py-3 px-3">Tujuan</th>
                    <th className="py-3 px-3">Tanggal</th>
                    <th className="py-3 px-3 text-center">Hari</th>
                    <th className="py-3 px-3 text-right">Jumlah SPPD</th>
                    <th className="py-3 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bpkRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400 text-sm">
                        Tidak ada perjalanan dinas pada periode yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    bpkRows.map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-500">
                          {r.isFirstInGroup ? r.groupNo : ''}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                          {r.isFirstInGroup ? r.nomorSt : ''}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{r.namaTanpaGelar}</td>
                        <td className="py-2.5 px-3 text-slate-700">{r.daerahTujuan}</td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{r.tglBerangkat}</td>
                        <td className="py-2.5 px-3 text-center">{r.jumlahSpd}</td>
                        <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                          {typeof r.jumlahSppd === 'number' ? formatRupiah(r.jumlahSppd) : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-semibold text-xs ${
                              r.statusPembayaran === 'DIBAYAR'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {r.statusPembayaran}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[11px] min-w-[960px]">
              <thead>
                <tr className="bg-[#dce6f2] text-slate-900 font-bold">
                  <th rowSpan={2} className="border border-slate-300 py-2 px-2 text-center w-9">
                    No
                  </th>
                  <th rowSpan={2} className="border border-slate-300 py-2 px-2.5 text-left min-w-[180px]">
                    Nama
                  </th>
                  <th rowSpan={2} className="border border-slate-300 py-2 px-2 text-left min-w-[120px]">
                    Jabatan
                  </th>
                  <th colSpan={activeRange.days.length} className="border border-slate-300 py-1.5 px-2 text-center">
                    {activeRange.headerMonthLabel}
                  </th>
                </tr>
                <tr className="bg-[#dce6f2] text-slate-800 font-semibold">
                  {activeRange.days.map((d) => (
                    <th key={d.iso} className="border border-slate-300 py-1 px-1 text-center min-w-[26px]">
                      {d.dayLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {spipPreviewRows.map(({ emp, segments }, idx) => (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="border border-slate-200 py-1.5 px-2 text-center text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-200 py-1.5 px-2.5 font-semibold text-slate-900">
                      {emp.namaLengkap}
                    </td>
                    <td className="border border-slate-200 py-1.5 px-2 text-slate-600">{emp.jabatan}</td>
                    {segments.map((seg, sIdx) => (
                      <td
                        key={sIdx}
                        colSpan={seg.span}
                        className={`border border-slate-200 py-1.5 px-1 text-center font-medium ${
                          seg.text ? 'bg-[#dce6f2] text-slate-900' : ''
                        }`}
                      >
                        {seg.text}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
