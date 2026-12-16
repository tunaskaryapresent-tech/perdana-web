'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { BULAN_INDO, formatRupiah } from '@/lib/perdana';
import { buildBpkRows, exportRekapBpkExcel, type BpkRow } from '@/lib/excel';
import type { DashboardStats, PembayaranItem } from '@/lib/types';

interface Props {
  stats: DashboardStats;
  pembayaran: PembayaranItem[];
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onPrintBpk: (rows: BpkRow[], meta: { periode: string; bulan: string; tahun: string }) => void;
}

export default function AnalitikPage({ stats, pembayaran, onToast, onPrintBpk }: Props) {
  const now = new Date();
  const [periode, setPeriode] = useState<'Minggu' | 'Bulan' | 'Tahun'>('Bulan');
  const [tahun, setTahun] = useState(String(now.getFullYear()));
  const [bulan, setBulan] = useState(BULAN_INDO[now.getMonth()] || 'Januari');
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
            barThickness: 32,
          },
          {
            label: 'Disetujui',
            data: stats.chartDisetujui,
            backgroundColor: '#10b981',
            borderRadius: 6,
            barThickness: 32,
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

  const filteredPembayaran = useMemo(() => {
    const targetBulanIdx = BULAN_INDO.indexOf(bulan);
    const targetYear = parseInt(tahun, 10);
    return pembayaran.filter((pmb) => {
      const dateStr = pmb.tglBerangkat;
      if (!dateStr || dateStr === '-') return periode === 'Minggu';
      const parts = dateStr.slice(0, 10).split('-').map(Number);
      if (parts.length !== 3) return false;
      const y = parts[0];
      const m = parts[1] - 1;
      if (periode === 'Bulan') return y === targetYear && m === targetBulanIdx;
      if (periode === 'Tahun') return y === targetYear;
      return true;
    });
  }, [pembayaran, periode, tahun, bulan]);

  const bpkRows = useMemo(() => buildBpkRows(filteredPembayaran), [filteredPembayaran]);

  function handleExportExcel() {
    exportRekapBpkExcel(bpkRows, periode, bulan, tahun);
    onToast(`Rekap BPK Excel (${bpkRows.length} baris peserta) berhasil diunduh.`);
  }

  function handleExportPdf() {
    onPrintBpk(bpkRows, { periode, bulan, tahun });
  }

  const totalNilai = bpkRows.reduce(
    (s, r) => s + r.hargaTiketBerangkat + r.hargaTiketPulang + r.biayaHotel + r.uangHarian + r.representasi + r.biayaLokal,
    0
  );

  return (
    <div className="fade-in w-full max-w-6xl mx-auto pb-10 space-y-6">
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-[#7C1A1D]">Analitik &amp; Rekapitulasi (Format BPK)</h2>
        <p className="text-xs text-slate-500 mt-1">
          Analisis frekuensi perjalanan dinas dan ekspor rekapitulasi standar pemeriksaan BPK (21 kolom)
        </p>
      </div>

      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col lg:flex-row gap-6">
        <div className="w-full lg:w-1/3 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">Periode Rekapitulasi:</label>
            <div className="flex gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-100">
              {(['Minggu', 'Bulan', 'Tahun'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriode(p)}
                  className={`flex-1 py-2.5 text-xs font-semibold rounded-lg transition-colors ${
                    periode === p
                      ? 'bg-[#e43a3b] text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {p === 'Minggu' ? 'Semua' : p === 'Bulan' ? 'Bulanan' : 'Tahunan'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Tahun</label>
              <select
                value={tahun}
                onChange={(e) => setTahun(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
              >
                {['2025', '2026', '2027', '2028'].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Bulan</label>
              <select
                disabled={periode === 'Tahun'}
                value={bulan}
                onChange={(e) => setBulan(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white disabled:opacity-50"
              >
                {BULAN_INDO.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-red-50/70 border border-red-100 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-600">Data Peserta Tercatat:</span>
              <strong className="text-slate-900">{bpkRows.length} baris</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Total Realisasi:</span>
              <strong className="text-[#811317] tabular-nums">{formatRupiah(totalNilai)}</strong>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <p className="text-xs font-bold text-slate-700">Ekspor Rekapitulasi BPK</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExportExcel}
                className="bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
              >
                <FileSpreadsheet className="w-4 h-4" /> Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="bg-[#811317] hover:bg-[#681014] text-white py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
              >
                <FileText className="w-4 h-4" /> Cetak PDF
              </button>
            </div>
          </div>
        </div>

        <div className="w-full lg:w-2/3 lg:border-l border-slate-100 lg:pl-6">
          <h3 className="text-sm font-bold text-slate-800 mb-4">Grafik Frekuensi Perjalanan Dinas</h3>
          <div className="relative h-64 w-full">
            <canvas ref={chartRef} />
          </div>
        </div>
      </div>

      {/* Preview Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex justify-between items-center">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Pratinjau Data Rekapitulasi BPK ({bpkRows.length} Baris)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[780px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <th className="py-2.5 px-3">Kegiatan</th>
                <th className="py-2.5 px-3">Nama Peserta</th>
                <th className="py-2.5 px-3 text-center">Hari</th>
                <th className="py-2.5 px-3">Tujuan</th>
                <th className="py-2.5 px-3 text-right">Uang Harian</th>
                <th className="py-2.5 px-3 text-right">Transport</th>
                <th className="py-2.5 px-3 text-right">Hotel</th>
                <th className="py-2.5 px-3 text-right">Lokal</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bpkRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Tidak ada data pembayaran untuk periode yang dipilih.
                  </td>
                </tr>
              ) : (
                bpkRows.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3 font-semibold text-slate-800 max-w-[200px] truncate">
                      {r.namaKegiatan}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{r.nama}</td>
                    <td className="py-2.5 px-3 text-center">{r.jumlahSpd}</td>
                    <td className="py-2.5 px-3 text-slate-600">{r.daerahTujuan}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatRupiah(r.uangHarian)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatRupiah(r.hargaTiketBerangkat)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatRupiah(r.biayaHotel)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatRupiah(r.biayaLokal)}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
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
