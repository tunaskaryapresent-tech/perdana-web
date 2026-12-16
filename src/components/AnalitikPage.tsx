'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { CalendarRange, FileSpreadsheet, FileText } from 'lucide-react';
import { BULAN_INDO, formatRupiah, formatTanggalSingkat } from '@/lib/perdana';
import {
  buildBpkRowsFromTrips,
  exportRekapBpkExcel,
  type SpipDayCol,
  type SpipPrintRequestData,
} from '@/lib/excel';
import type { DashboardStats, PegawaiItem, PembayaranItem, PengajuanItem } from '@/lib/types';

interface Props {
  stats: DashboardStats;
  pengajuan: PengajuanItem[];
  pembayaran: PembayaranItem[];
  pegawai: PegawaiItem[];
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onPrintSpip: (data: SpipPrintRequestData) => void;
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

  // Maksimal 31 kolom tanggal agar matriks SPIP tetap tajam dan terbaca dalam 1 halaman F4 Landscape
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
  onToast,
  onPrintSpip,
}: Props) {
  const now = new Date();
  const defaultYear = now.getFullYear();
  const defaultMonthIdx = now.getMonth();
  const defaultMonthRange = buildMonthRange(defaultYear, defaultMonthIdx);

  const [mode, setMode] = useState<'Bulanan' | 'Kalender'>('Bulanan');
  const [tahun, setTahun] = useState(String(defaultYear));
  const [bulan, setBulan] = useState(BULAN_INDO[defaultMonthIdx] || 'Januari');
  const [tglMulai, setTglMulai] = useState(defaultMonthRange.startIso);
  const [tglSelesai, setTglSelesai] = useState(defaultMonthRange.endIso);
  const chartRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!chartRef.current) return;
    const chart = new Chart(chartRef.current, {
      type: 'bar',
      data: {
        labels: stats.chartLabels,
        datasets: [
          {
            label: 'Total Usulan',
            data: stats.chartUsulan,
            backgroundColor: '#811317',
            borderRadius: 6,
            barThickness: 28,
          },
          {
            label: 'Disetujui',
            data: stats.chartDisetujui,
            backgroundColor: '#10b981',
            borderRadius: 6,
            barThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } },
        scales: {
          y: { beginAtZero: true, ticks: { stepSize: 1, color: '#94a3b8' }, grid: { color: '#f1f5f9' } },
          x: { grid: { display: false }, ticks: { color: '#64748b' } },
        },
      },
    });
    return () => chart.destroy();
  }, [stats]);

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

  // Filter perjalanan disetujui yang jatuh di rentang tanggal/bulan terpilih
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

  const totalNilai = useMemo(
    () => bpkRows.reduce((s, r) => s + (typeof r.jumlahSppd === 'number' ? r.jumlahSppd : 0), 0),
    [bpkRows]
  );

  const totalDibayar = useMemo(
    () => bpkRows.filter((r) => r.statusPembayaran === 'DIBAYAR').length,
    [bpkRows]
  );

  function handleExportBpkExcel() {
    if (mode === 'Kalender' && tglSelesai < tglMulai) {
      onToast('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', 'error');
      return;
    }
    exportRekapBpkExcel(bpkRows, activeRange.periodeLabel, activeRange.fileSuffix);
    onToast(`Rekap BPK Excel (${bpkRows.length} baris) berhasil diunduh.`);
  }

  function handlePrintSpipPdf() {
    if (mode === 'Kalender' && tglSelesai < tglMulai) {
      onToast('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', 'error');
      return;
    }
    if (activeRange.days.length === 0) {
      onToast('Rentang tanggal kalender tidak valid.', 'error');
      return;
    }
    onPrintSpip({
      periodeLabel: activeRange.periodeLabel,
      headerMonthLabel: activeRange.headerMonthLabel,
      days: activeRange.days,
      pengajuan: filteredPengajuan,
    });
  }

  return (
    <div className="fade-in w-full max-w-6xl mx-auto pb-10 space-y-6">
      <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Analitik &amp; Rekapitulasi</h2>

      <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col lg:flex-row gap-6">
        <div className="w-full lg:w-[38%] space-y-4">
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
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-600">Surat Tugas Terbit</span>
              <strong className="text-slate-900">{filteredPengajuan.length} ST</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Total Baris Peserta</span>
              <strong className="text-slate-900">
                {bpkRows.length} ({totalDibayar} Dibayar)
              </strong>
            </div>
            <div className="flex justify-between pt-1 border-t border-slate-200">
              <span className="text-slate-600">Total Realisasi</span>
              <strong className="text-[#811317] tabular-nums">{formatRupiah(totalNilai)}</strong>
            </div>
          </div>

          {/* 2 Tombol Output Resmi: PDF SPIP & Excel BPK */}
          <div className="pt-2 space-y-2.5">
            <button
              type="button"
              onClick={handlePrintSpipPdf}
              className="w-full bg-[#811317] hover:bg-[#681014] text-white py-3 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>Cetak PDF Rekap SPIP</span>
            </button>
            <button
              type="button"
              onClick={handleExportBpkExcel}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Unduh Excel Rekap BPK (.xlsx)</span>
            </button>
          </div>
        </div>

        <div className="w-full lg:w-[62%] lg:border-l border-slate-100 lg:pl-6">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Frekuensi Perjalanan Dinas</h3>
          <div className="relative h-60 sm:h-64 w-full">
            <canvas ref={chartRef} />
          </div>
        </div>
      </div>

      {/* Pratinjau Rekap BPK (Desktop Table + Mobile Cards) */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap justify-between items-center gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Data Rekapitulasi ({bpkRows.length} Baris)
          </h3>
          <span className="text-xs font-medium text-slate-500">{activeRange.periodeLabel}</span>
        </div>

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
      </div>
    </div>
  );
}
