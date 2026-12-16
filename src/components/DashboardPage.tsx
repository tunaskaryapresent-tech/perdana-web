'use client';

import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import {
  AlertTriangle,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Car,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  Files,
  MapPin,
  PieChart,
  PlaneTakeoff,
  TrendingUp,
  UserCheck,
  Wallet,
} from 'lucide-react';
import {
  formatRupiah,
  formatTanggalSingkat,
  getLaporanDeadlineStatus,
  hitungLamaHari,
  isPejabatNotifReceiver,
  isUserParticipantInTrip,
} from '@/lib/perdana';
import type { DashboardStats, LaporanItem, MenuId, PegawaiItem, PengajuanItem } from '@/lib/types';
import ScheduleCalendar from './ScheduleCalendar';

interface Props {
  userName: string;
  currentUser?: PegawaiItem | null;
  stats: DashboardStats;
  pengajuan?: PengajuanItem[];
  laporan?: LaporanItem[];
  pegawai?: PegawaiItem[];
  onNavigate: (page: MenuId) => void;
  onCreatePengajuan: () => void;
}

export default function DashboardPage({
  userName,
  currentUser = null,
  stats,
  pengajuan = [],
  laporan = [],
  pegawai = [],
  onNavigate,
  onCreatePengajuan,
}: Props) {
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

  const todayIso = new Date().toISOString().slice(0, 10);
  const completedReportCodes = new Set<string>();
  for (const l of laporan) {
    if (l.status.includes('Selesai')) {
      l.pengajuanIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((c) => completedReportCodes.add(c));
    }
  }
  const isPejabat = isPejabatNotifReceiver(currentUser);
  const overdueReports = pengajuan
    .filter((p) => {
      if (p.status !== 'Disetujui' || !p.tglKembali || p.tglKembali.slice(0, 10) >= todayIso) return false;
      if (completedReportCodes.has(p.kodePengajuan)) return false;
      // Pegawai biasa hanya melihat pengingat untuk perjalanan yang diikuti
      if (!isPejabat && currentUser) {
        return isUserParticipantInTrip(currentUser, p.peserta, pegawai);
      }
      return true;
    })
    .map((trip) => ({
      trip,
      deadline: getLaporanDeadlineStatus(trip.tglKembali, todayIso),
    }))
    .sort((a, b) => b.deadline.hariKerja - a.deadline.hariKerja);

  const criticalCount = overdueReports.filter((x) => x.deadline.level === 'critical').length;
  const warningCount = overdueReports.filter((x) => x.deadline.level === 'warning').length;

  // Ringkasan Personal ("Agenda Dinas Saya")
  const myTrips = currentUser
    ? pengajuan.filter((p) => {
        if (p.status === 'Ditolak') return false;
        return isUserParticipantInTrip(currentUser, p.peserta, pegawai);
      })
    : [];
  const curYm = todayIso.slice(0, 7);
  const myUpcomingTrips = myTrips
    .filter((p) => p.tglKembali.slice(0, 10) >= todayIso)
    .sort((a, b) => a.tglBerangkat.localeCompare(b.tglBerangkat));
  const myPendingReports = myTrips.filter(
    (p) =>
      p.status === 'Disetujui' &&
      p.tglKembali.slice(0, 10) < todayIso &&
      !completedReportCodes.has(p.kodePengajuan)
  );
  const myDaysThisMonth = myTrips
    .filter((p) => p.status === 'Disetujui' && p.tglBerangkat.startsWith(curYm))
    .reduce((sum, p) => sum + hitungLamaHari(p.tglBerangkat, p.tglKembali), 0);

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

      {/* Kartu Ringkasan Personal ("Agenda Dinas Saya") */}
      {currentUser && (
        <div className="bg-gradient-to-r from-[#811317] to-[#5a0b0e] text-white rounded-2xl p-4 sm:p-5 shadow-md">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-full bg-white/15 border-2 border-white/40 flex items-center justify-center font-extrabold text-lg shrink-0 overflow-hidden">
                {currentUser.avatarDocId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/documents/${currentUser.avatarDocId}`}
                    alt={currentUser.namaLengkap}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (currentUser.namaLengkap || 'U').charAt(0).toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200 inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" /> Agenda Dinas Saya
                  </span>
                </div>
                <p className="text-sm sm:text-base font-bold truncate mt-0.5">
                  {currentUser.namaLengkap}
                </p>
                <p className="text-xs text-white/75 truncate">{currentUser.jabatan}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
              <div className="bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-center">
                <p className="text-lg font-extrabold tabular-nums">{myUpcomingTrips.length}</p>
                <p className="text-[10px] sm:text-[11px] text-white/80">Jadwal Aktif</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('laporan')}
                className="bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl px-3 py-2 text-center transition-colors"
              >
                <p className="text-lg font-extrabold tabular-nums text-amber-200">
                  {myPendingReports.length}
                </p>
                <p className="text-[10px] sm:text-[11px] text-white/80">Perlu Laporan</p>
              </button>
              <div className="bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-center">
                <p className="text-lg font-extrabold tabular-nums">{myDaysThisMonth}</p>
                <p className="text-[10px] sm:text-[11px] text-white/80">Hari Bulan Ini</p>
              </div>
            </div>
          </div>

          {myUpcomingTrips.length > 0 && (
            <div className="mt-3.5 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <ClipboardList className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="truncate">
                  Terdekat: <strong>{myUpcomingTrips[0].judul}</strong> ({myUpcomingTrips[0].tujuan},{' '}
                  {formatTanggalSingkat(myUpcomingTrips[0].tglBerangkat)})
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('pengajuan')}
                className="text-[11px] font-bold text-amber-200 hover:underline shrink-0"
              >
                Lihat Jadwal →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pengingat Batas Waktu Laporan Perjalanan Dinas (H+3 / H+5) */}
      {overdueReports.length > 0 && (
        <div
          className={`rounded-2xl p-4 sm:p-5 space-y-3 border ${
            criticalCount > 0
              ? 'bg-red-50/90 border-red-200'
              : 'bg-amber-50/90 border-amber-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  criticalCount > 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3
                  className={`text-sm font-bold ${
                    criticalCount > 0 ? 'text-red-950' : 'text-amber-950'
                  }`}
                >
                  {overdueReports.length} Perjalanan Belum Unggah Laporan TTD
                </h3>
                {(criticalCount > 0 || warningCount > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    {criticalCount > 0 && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
                        {criticalCount} Lewat H+5 Hari Kerja
                      </span>
                    )}
                    {warningCount > 0 && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white">
                        {warningCount} Mendekati Batas (H+3)
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('laporan')}
              className={`px-3.5 py-2 rounded-xl text-white text-xs font-semibold shrink-0 ${
                criticalCount > 0
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              Buka Menu Laporan
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {overdueReports.slice(0, 6).map(({ trip, deadline }) => {
              const badgeCls =
                deadline.level === 'critical'
                  ? 'bg-red-100 text-red-700 border-red-200'
                  : deadline.level === 'warning'
                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200';
              return (
                <div
                  key={trip.id}
                  className={`bg-white rounded-xl border p-3 flex items-center justify-between gap-3 ${
                    deadline.level === 'critical'
                      ? 'border-red-200'
                      : 'border-amber-200/80'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeCls}`}>
                        {deadline.label}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900 truncate">{trip.judul}</p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {trip.nomorSt || trip.kodePengajuan} • Selesai {formatTanggalSingkat(trip.tglKembali)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('laporan')}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 ${
                      deadline.level === 'critical'
                        ? 'bg-red-50 hover:bg-red-100 text-red-700'
                        : 'bg-amber-50 hover:bg-amber-100 text-amber-800'
                    }`}
                  >
                    Buat Laporan
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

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

      {/* Kalender Jadwal Dinas Interaktif */}
      <ScheduleCalendar pengajuan={pengajuan} pegawai={pegawai} />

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
