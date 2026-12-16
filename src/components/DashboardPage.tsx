'use client';

import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import {
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Car,
  CheckCircle2,
  FilePlus2,
  Files,
  Layers,
  MapPin,
  PieChart,
  PlaneTakeoff,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { formatRupiah } from '@/lib/perdana';
import type { DashboardStats, MenuId } from '@/lib/types';

interface Props {
  userName: string;
  stats: DashboardStats;
  onNavigate: (page: MenuId) => void;
  onCreatePengajuan: () => void;
}

export default function DashboardPage({ userName, stats, onNavigate, onCreatePengajuan }: Props) {
  const barRef = useRef<HTMLCanvasElement | null>(null);
  const donutRef = useRef<HTMLCanvasElement | null>(null);
  const transportRef = useRef<HTMLCanvasElement | null>(null);
  const sumberRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const charts: Chart[] = [];

    if (barRef.current) {
      charts.push(
        new Chart(barRef.current, {
          type: 'bar',
          data: {
            labels: stats.chartLabels,
            datasets: [
              {
                label: 'Usulan Diajukan',
                data: stats.chartUsulan,
                backgroundColor: '#811317',
                borderRadius: 6,
                barPercentage: 0.65,
                categoryPercentage: 0.7,
              },
              {
                label: 'Disetujui',
                data: stats.chartDisetujui,
                backgroundColor: '#10b981',
                borderRadius: 6,
                barPercentage: 0.65,
                categoryPercentage: 0.7,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              y: {
                beginAtZero: true,
                grid: { color: '#f1f5f9' },
                ticks: { stepSize: 1, color: '#94a3b8', font: { size: 10 } },
              },
              x: {
                grid: { display: false },
                ticks: { color: '#64748b', font: { size: 11, weight: 'bold' } },
              },
            },
          },
        })
      );
    }

    if (donutRef.current) {
      const hasData = stats.kategoriData.some((v) => v > 0);
      charts.push(
        new Chart(donutRef.current, {
          type: 'doughnut',
          data: {
            labels: stats.kategoriLabels,
            datasets: [
              {
                data: hasData ? stats.kategoriData : [1, 0],
                backgroundColor: hasData ? ['#811317', '#e11d48'] : ['#e2e8f0', '#f1f5f9'],
                hoverOffset: 6,
                borderWidth: 3,
                borderColor: '#ffffff',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '66%',
            plugins: {
              legend: {
                position: 'bottom',
                labels: { boxWidth: 12, padding: 14, color: '#475569', font: { size: 11, weight: 'bold' } },
              },
            },
          },
        })
      );
    }

    if (transportRef.current) {
      charts.push(
        new Chart(transportRef.current, {
          type: 'bar',
          data: {
            labels: stats.transportLabels,
            datasets: [
              {
                label: 'Jumlah Penugasan',
                data: stats.transportData,
                backgroundColor: ['#3b82f6', '#06b6d4', '#f59e0b', '#8b5cf6'],
                borderRadius: 6,
                barThickness: 16,
              },
            ],
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: {
                beginAtZero: true,
                grid: { color: '#f1f5f9' },
                ticks: { stepSize: 1, color: '#94a3b8', font: { size: 10 } },
              },
              y: {
                grid: { display: false },
                ticks: { color: '#334155', font: { size: 11, weight: 'bold' } },
              },
            },
          },
        })
      );
    }

    if (sumberRef.current) {
      const hasData = stats.sumberDanaData.some((v) => v > 0);
      charts.push(
        new Chart(sumberRef.current, {
          type: 'doughnut',
          data: {
            labels: stats.sumberDanaLabels,
            datasets: [
              {
                data: hasData ? stats.sumberDanaData : [1, 0, 0],
                backgroundColor: hasData ? ['#1e3a8a', '#d97706', '#059669'] : ['#e2e8f0', '#f1f5f9', '#f8fafc'],
                hoverOffset: 6,
                borderWidth: 3,
                borderColor: '#ffffff',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '62%',
            plugins: {
              legend: {
                position: 'bottom',
                labels: { boxWidth: 12, padding: 12, color: '#475569', font: { size: 10, weight: 'bold' } },
              },
              tooltip: {
                callbacks: {
                  label: (ctx) =>
                    hasData
                      ? ` ${ctx.label}: ${formatRupiah(Number(ctx.raw))}`
                      : ' Belum ada realisasi pembayaran',
                },
              },
            },
          },
        })
      );
    }

    return () => {
      charts.forEach((c) => c.destroy());
    };
  }, [stats]);

  return (
    <div className="fade-in w-full max-w-6xl mx-auto pb-10 space-y-6 md:space-y-8">
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-[#7C1A1D] flex items-center gap-2">
          <span>Selamat Datang, {userName}!</span>
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-red-100 text-[#811317]">
            <PlaneTakeoff className="w-4 h-4" />
          </span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">Dashboard PERDANA — KPU Kabupaten Sukabumi</p>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Usulan
            </span>
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-500 via-rose-600 to-[#811317] text-white flex items-center justify-center shrink-0 shadow-md ring-4 ring-rose-50">
              <Files className="w-5 h-5" />
            </div>
          </div>
          <div>
            <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
              {stats.total}
            </h3>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 mt-2 pt-2.5 border-t border-slate-100">
              <Layers className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <span className="truncate">Seluruh usulan</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
              Bulan Ini
            </span>
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 via-amber-500 to-amber-600 text-white flex items-center justify-center shrink-0 shadow-md ring-4 ring-amber-50">
              <CalendarCheck className="w-5 h-5" />
            </div>
          </div>
          <div>
            <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
              {stats.bulanIni}
            </h3>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 mt-2 pt-2.5 border-t border-slate-100">
              <CalendarDays className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="truncate">Periode berjalan</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
              Disetujui
            </span>
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 text-white flex items-center justify-center shrink-0 shadow-md ring-4 ring-emerald-50">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div>
            <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
              {stats.disetujui}
            </h3>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 mt-2 pt-2.5 border-t border-slate-100">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">Disahkan &amp; ST terbit</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
              Pengeluaran
            </span>
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-md ring-4 ring-blue-50">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <div>
            <h3
              className="text-base sm:text-lg md:text-xl font-extrabold tracking-tight text-slate-900 truncate tabular-nums"
              title={formatRupiah(stats.pengeluaran)}
            >
              {formatRupiah(stats.pengeluaran)}
            </h3>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 mt-2 pt-2.5 border-t border-slate-100">
              <Receipt className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="truncate">Realisasi RPD</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Multi-dimensional Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white p-5 rounded-2xl shadow-sm border border-slate-200/90 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-2.5 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-[#7C1A1D] flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4" />
                <span>Aktivitas Pengajuan &amp; Persetujuan</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Perbandingan berkas masuk vs pengesahan ST &amp; SPPD (6 bulan terakhir)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded bg-[#811317]" /> Usulan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded bg-emerald-500" /> Disetujui
              </span>
            </div>
          </div>
          <div className="relative h-60 w-full">
            <canvas ref={barRef} />
          </div>
        </div>

        <div className="lg:col-span-5 bg-white p-5 rounded-2xl shadow-sm border border-slate-200/90 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4 pb-2.5 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-[#7C1A1D] flex items-center gap-1.5">
                <PieChart className="w-4 h-4" />
                <span>Kategori Penugasan</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Sekretariat KPU vs Komisioner</p>
            </div>
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-red-50 text-[#811317] border border-red-100">
              {stats.total} Data
            </span>
          </div>
          <div className="relative h-60 w-full flex items-center justify-center">
            <canvas ref={donutRef} />
          </div>
        </div>

        <div className="lg:col-span-6 bg-white p-5 rounded-2xl shadow-sm border border-slate-200/90 flex flex-col justify-between">
          <div className="mb-4 pb-2.5 border-b border-slate-100">
            <h3 className="text-sm font-bold text-[#7C1A1D] flex items-center gap-1.5">
              <Car className="w-4 h-4" />
              <span>Moda Transportasi Penugasan</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">Distribusi armada operasional yang digunakan</p>
          </div>
          <div className="relative h-56 w-full">
            <canvas ref={transportRef} />
          </div>
        </div>

        <div className="lg:col-span-6 bg-white p-5 rounded-2xl shadow-sm border border-slate-200/90 flex flex-col justify-between">
          <div className="mb-4 pb-2.5 border-b border-slate-100">
            <h3 className="text-sm font-bold text-[#7C1A1D] flex items-center gap-1.5">
              <Wallet className="w-4 h-4" />
              <span>Sumber Pembiayaan &amp; Anggaran</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">Komposisi alokasi APBN DIPA vs Dana Hibah</p>
          </div>
          <div className="relative h-56 w-full flex items-center justify-center">
            <canvas ref={sumberRef} />
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-gradient-to-r from-[#811317] via-[#b91c1c] to-[#dc2626] rounded-2xl p-5 md:p-6 shadow-lg shadow-red-900/20 text-white">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-base md:text-lg leading-tight">Aksi Cepat</h3>
            <p className="text-xs text-white/80">Kelola perjalanan dinas KPU Kabupaten Sukabumi dengan mudah</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
          <button
            type="button"
            onClick={onCreatePengajuan}
            className="bg-white/10 hover:bg-white/20 border border-white/20 transition-all text-left p-4 rounded-xl flex items-center md:flex-col md:items-start gap-3 md:gap-2"
          >
            <FilePlus2 className="w-6 h-6 text-white/90 shrink-0" />
            <span className="font-semibold text-sm">Buat Pengajuan Baru</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pengajuan')}
            className="bg-white/10 hover:bg-white/20 border border-white/20 transition-all text-left p-4 rounded-xl flex items-center md:flex-col md:items-start gap-3 md:gap-2"
          >
            <CalendarDays className="w-6 h-6 text-white/90 shrink-0" />
            <span className="font-semibold text-sm">Lihat Daftar Pengajuan</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('analitik')}
            className="bg-white/10 hover:bg-white/20 border border-white/20 transition-all text-left p-4 rounded-xl flex items-center md:flex-col md:items-start gap-3 md:gap-2"
          >
            <MapPin className="w-6 h-6 text-white/90 shrink-0" />
            <span className="font-semibold text-sm">Analitik &amp; Rekap BPK</span>
          </button>
        </div>
      </div>
    </div>
  );
}
