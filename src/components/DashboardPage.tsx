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
  MapPin,
  PieChart,
  PlaneTakeoff,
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
    <div className="fade-in w-full max-w-6xl mx-auto pb-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
          <span>Selamat Datang, {userName}</span>
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-red-50 text-[#811317]">
            <PlaneTakeoff className="w-4 h-4" />
          </span>
        </h1>
        <button
          type="button"
          onClick={onCreatePengajuan}
          className="bg-[#811317] hover:bg-[#681014] text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm flex items-center gap-2 transition-colors"
        >
          <FilePlus2 className="w-4 h-4" /> Buat Pengajuan
        </button>
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between gap-2 mb-4">
            <span className="text-xs font-semibold text-slate-500">Total Usulan</span>
            <div className="w-10 h-10 rounded-xl bg-red-50 text-[#811317] flex items-center justify-center shrink-0">
              <Files className="w-5 h-5" />
            </div>
          </div>
          <h3 className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {stats.total}
          </h3>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between gap-2 mb-4">
            <span className="text-xs font-semibold text-slate-500">Bulan Ini</span>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <CalendarCheck className="w-5 h-5" />
            </div>
          </div>
          <h3 className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {stats.bulanIni}
          </h3>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between gap-2 mb-4">
            <span className="text-xs font-semibold text-slate-500">Disetujui</span>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <h3 className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {stats.disetujui}
          </h3>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between gap-2 mb-4">
            <span className="text-xs font-semibold text-slate-500">Total Realisasi</span>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <h3
            className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate tabular-nums"
            title={formatRupiah(stats.pengeluaran)}
          >
            {formatRupiah(stats.pengeluaran)}
          </h3>
        </div>
      </div>

      {/* 4 Multi-dimensional Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#811317]" />
              <span>Pengajuan &amp; Persetujuan</span>
            </h3>
            <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#811317]" /> Usulan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Disetujui
              </span>
            </div>
          </div>
          <div className="relative h-60 w-full">
            <canvas ref={barRef} />
          </div>
        </div>

        <div className="lg:col-span-5 bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[#811317]" />
              <span>Kategori Penugasan</span>
            </h3>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
              {stats.total} Data
            </span>
          </div>
          <div className="relative h-60 w-full flex items-center justify-center">
            <canvas ref={donutRef} />
          </div>
        </div>

        <div className="lg:col-span-6 bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-5">
            <Car className="w-4 h-4 text-[#811317]" />
            <span>Moda Transportasi</span>
          </h3>
          <div className="relative h-56 w-full">
            <canvas ref={transportRef} />
          </div>
        </div>

        <div className="lg:col-span-6 bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-5">
            <Wallet className="w-4 h-4 text-[#811317]" />
            <span>Sumber Pembiayaan</span>
          </h3>
          <div className="relative h-56 w-full flex items-center justify-center">
            <canvas ref={sumberRef} />
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-gradient-to-r from-[#811317] to-[#5a0c10] rounded-2xl p-6 shadow-md text-white">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 bg-white/15 rounded-xl flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-base">Aksi Cepat</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <button
            type="button"
            onClick={onCreatePengajuan}
            className="bg-white/10 hover:bg-white/20 border border-white/15 transition-all text-left p-4 rounded-xl flex items-center gap-3"
          >
            <FilePlus2 className="w-5 h-5 text-white shrink-0" />
            <span className="font-semibold text-sm">Buat Pengajuan</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pengajuan')}
            className="bg-white/10 hover:bg-white/20 border border-white/15 transition-all text-left p-4 rounded-xl flex items-center gap-3"
          >
            <CalendarDays className="w-5 h-5 text-white shrink-0" />
            <span className="font-semibold text-sm">Lihat Pengajuan</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('analitik')}
            className="bg-white/10 hover:bg-white/20 border border-white/15 transition-all text-left p-4 rounded-xl flex items-center gap-3"
          >
            <MapPin className="w-5 h-5 text-white shrink-0" />
            <span className="font-semibold text-sm">Analitik &amp; BPK</span>
          </button>
        </div>
      </div>
    </div>
  );
}
