'use client';

import { useEffect, useMemo, useRef } from 'react';
import Chart from 'chart.js/auto';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Car,
  CheckCircle2,
  ClipboardList,
  Clock,
  FilePlus2,
  Files,
  MapPin,
  PieChart,
  PlaneTakeoff,
  TrendingUp,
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

  const barChartRef = useRef<Chart | null>(null);
  const donutChartRef = useRef<Chart | null>(null);
  const transportChartRef = useRef<Chart | null>(null);
  const sumberChartRef = useRef<Chart | null>(null);
  const sumberHasDataRef = useRef<boolean>(false);
  const statsRef = useRef(stats);
  statsRef.current = stats;

  const statsSignature = useMemo(() => JSON.stringify(stats), [stats]);

  useEffect(() => {
    const cur = statsRef.current;

    if (barRef.current) {
      barChartRef.current = new Chart(barRef.current, {
        type: 'bar',
        data: {
          labels: cur.chartLabels,
          datasets: [
            {
              label: 'Usulan Diajukan',
              data: cur.chartUsulan,
              backgroundColor: '#811317',
              borderRadius: 6,
              barPercentage: 0.65,
              categoryPercentage: 0.7,
            },
            {
              label: 'Disetujui',
              data: cur.chartDisetujui,
              backgroundColor: '#10b981',
              borderRadius: 6,
              barPercentage: 0.65,
              categoryPercentage: 0.7,
            },
          ],
        },
        options: {
          animation: false,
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
      });
    }

    if (donutRef.current) {
      const hasData = cur.kategoriData.some((v) => v > 0);
      donutChartRef.current = new Chart(donutRef.current, {
        type: 'doughnut',
        data: {
          labels: cur.kategoriLabels,
          datasets: [
            {
              data: hasData ? cur.kategoriData : [1, 0],
              backgroundColor: hasData ? ['#811317', '#e11d48'] : ['#e2e8f0', '#f1f5f9'],
              hoverOffset: 6,
              borderWidth: 3,
              borderColor: '#ffffff',
            },
          ],
        },
        options: {
          animation: false,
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
      });
    }

    if (transportRef.current) {
      transportChartRef.current = new Chart(transportRef.current, {
        type: 'bar',
        data: {
          labels: cur.transportLabels,
          datasets: [
            {
              label: 'Jumlah Penugasan',
              data: cur.transportData,
              backgroundColor: ['#3b82f6', '#06b6d4', '#f59e0b', '#8b5cf6'],
              borderRadius: 6,
              barThickness: 16,
            },
          ],
        },
        options: {
          animation: false,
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
      });
    }

    if (sumberRef.current) {
      const hasData = cur.sumberDanaData.some((v) => v > 0);
      sumberHasDataRef.current = hasData;
      sumberChartRef.current = new Chart(sumberRef.current, {
        type: 'doughnut',
        data: {
          labels: cur.sumberDanaLabels,
          datasets: [
            {
              data: hasData ? cur.sumberDanaData : [1, 0, 0],
              backgroundColor: hasData ? ['#1e3a8a', '#d97706', '#059669'] : ['#e2e8f0', '#f1f5f9', '#f8fafc'],
              hoverOffset: 6,
              borderWidth: 3,
              borderColor: '#ffffff',
            },
          ],
        },
        options: {
          animation: false,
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
                  sumberHasDataRef.current
                    ? ` ${ctx.label}: ${formatRupiah(Number(ctx.raw))}`
                    : ' Belum ada realisasi pembayaran',
              },
            },
          },
        },
      });
    }

    return () => {
      barChartRef.current?.destroy();
      barChartRef.current = null;
      donutChartRef.current?.destroy();
      donutChartRef.current = null;
      transportChartRef.current?.destroy();
      transportChartRef.current = null;
      sumberChartRef.current?.destroy();
      sumberChartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const cur = statsRef.current;

    if (barChartRef.current) {
      barChartRef.current.data.labels = cur.chartLabels;
      barChartRef.current.data.datasets[0].data = cur.chartUsulan;
      barChartRef.current.data.datasets[1].data = cur.chartDisetujui;
      barChartRef.current.update('none');
    }

    if (donutChartRef.current) {
      const hasData = cur.kategoriData.some((v) => v > 0);
      donutChartRef.current.data.labels = cur.kategoriLabels;
      donutChartRef.current.data.datasets[0].data = hasData ? cur.kategoriData : [1, 0];
      donutChartRef.current.data.datasets[0].backgroundColor = hasData
        ? ['#811317', '#e11d48']
        : ['#e2e8f0', '#f1f5f9'];
      donutChartRef.current.update('none');
    }

    if (transportChartRef.current) {
      transportChartRef.current.data.labels = cur.transportLabels;
      transportChartRef.current.data.datasets[0].data = cur.transportData;
      transportChartRef.current.update('none');
    }

    if (sumberChartRef.current) {
      const hasData = cur.sumberDanaData.some((v) => v > 0);
      sumberHasDataRef.current = hasData;
      sumberChartRef.current.data.labels = cur.sumberDanaLabels;
      sumberChartRef.current.data.datasets[0].data = hasData ? cur.sumberDanaData : [1, 0, 0];
      sumberChartRef.current.data.datasets[0].backgroundColor = hasData
        ? ['#1e3a8a', '#d97706', '#059669']
        : ['#e2e8f0', '#f1f5f9', '#f8fafc'];
      sumberChartRef.current.update('none');
    }
  }, [statsSignature]);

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

  // Metrik ringkas untuk kartu KPI modern
  const pendingCount = pengajuan.filter((p) => p.status.toLowerCase().includes('menunggu')).length;
  const pctBulanIni = stats.total > 0 ? Math.round((stats.bulanIni / stats.total) * 100) : 0;
  const approvalRate = stats.total > 0 ? Math.round((stats.disetujui / stats.total) * 100) : 0;
  const avgRealisasi = stats.disetujui > 0 ? Math.round(stats.pengeluaran / stats.disetujui) : 0;
  const nowDate = new Date();
  const hariTanggalLabel = nowDate.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const bulanTahunLabel = nowDate.toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="w-full max-w-6xl mx-auto pb-10 space-y-5 sm:space-y-6">
      {/* Hero Banner Terpadu: Salam + Agenda Dinas Saya + Tombol Utama */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#8c161b] via-[#751015] to-[#46070a] text-white shadow-lg shadow-red-950/15 border border-white/10">
        {/* Aksen dekoratif radial ringan tanpa filter blur GPU */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(252,211,77,0.14) 0%, rgba(252,211,77,0) 70%)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 left-1/4 w-72 h-72 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(251,113,133,0.14) 0%, rgba(251,113,133,0) 70%)' }}
        />

        <div className="relative p-5 sm:p-6 md:p-7 space-y-5">
          {/* Baris Atas: Badge Tanggal & CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold tracking-wide text-amber-200">
                <PlaneTakeoff className="w-3.5 h-3.5" />
                <span>PERDANA • KPU Kab. Sukabumi</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/15 text-[11px] font-medium text-white/80">
                <Clock className="w-3 h-3" />
                <span>{hariTanggalLabel}</span>
              </span>
            </div>

            <button
              type="button"
              onClick={onCreatePengajuan}
              className="self-start sm:self-auto bg-white hover:bg-amber-50 text-[#811317] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-black/15 flex items-center gap-2 transition-all hover:-translate-y-0.5 shrink-0"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Buat Pengajuan</span>
            </button>
          </div>

          {/* Baris Utama: Profil Pengguna + Ringkasan Personal */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/15 ring-2 ring-white/30 shadow-inner flex items-center justify-center font-extrabold text-xl sm:text-2xl shrink-0 overflow-hidden">
                {currentUser?.avatarDocId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/documents/${currentUser.avatarDocId}`}
                    alt={currentUser.namaLengkap}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (currentUser?.namaLengkap || userName || 'U').charAt(0).toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl md:text-[26px] font-extrabold tracking-tight leading-tight">
                  Selamat Datang, {userName}
                </h1>
                {currentUser ? (
                  <p className="text-xs sm:text-sm text-white/80 truncate mt-1">
                    {currentUser.namaLengkap}
                    {currentUser.jabatan ? ` · ${currentUser.jabatan}` : ''}
                  </p>
                ) : (
                  <p className="text-xs sm:text-sm text-white/80 mt-1">
                    Ringkasan pengajuan dan realisasi perjalanan dinas.
                  </p>
                )}
              </div>
            </div>

            {currentUser && (
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0 lg:min-w-[330px]">
                <button
                  type="button"
                  onClick={() => onNavigate('pengajuan')}
                  className="bg-white/10 hover:bg-white/20 border border-white/15 rounded-2xl px-3 py-3 text-left transition-colors group"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xl sm:text-2xl font-extrabold tabular-nums leading-none">
                      {myUpcomingTrips.length}
                    </p>
                    <CalendarDays className="w-3.5 h-3.5 text-white/60 group-hover:text-white transition-colors" />
                  </div>
                  <p className="text-[10px] sm:text-[11px] font-medium text-white/80 mt-1.5 truncate">
                    Jadwal Aktif
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('laporan')}
                  className="bg-white/10 hover:bg-white/20 border border-white/15 rounded-2xl px-3 py-3 text-left transition-colors group"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xl sm:text-2xl font-extrabold tabular-nums leading-none text-amber-200">
                      {myPendingReports.length}
                    </p>
                    <ClipboardList className="w-3.5 h-3.5 text-amber-200/75 group-hover:text-amber-200 transition-colors" />
                  </div>
                  <p className="text-[10px] sm:text-[11px] font-medium text-white/80 mt-1.5 truncate">
                    Perlu Laporan
                  </p>
                </button>

                <div className="bg-white/10 border border-white/15 rounded-2xl px-3 py-3 text-left">
                  <div className="flex items-center justify-between">
                    <p className="text-xl sm:text-2xl font-extrabold tabular-nums leading-none">
                      {myDaysThisMonth}
                    </p>
                    <CalendarCheck className="w-3.5 h-3.5 text-white/60" />
                  </div>
                  <p className="text-[10px] sm:text-[11px] font-medium text-white/80 mt-1.5 truncate">
                    Hari Bulan Ini
                  </p>
                </div>
              </div>
            )}
          </div>

          {currentUser && myUpcomingTrips.length > 0 && (
            <div className="pt-3.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2 py-0.5 rounded-md bg-amber-300/20 text-amber-200 font-bold text-[10px] uppercase tracking-wider shrink-0">
                  Terdekat
                </span>
                <span className="truncate text-white/95">
                  <strong>{myUpcomingTrips[0].judul}</strong> ({myUpcomingTrips[0].tujuan},{' '}
                  {formatTanggalSingkat(myUpcomingTrips[0].tglBerangkat)})
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('pengajuan')}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-200 hover:text-white transition-colors shrink-0"
              >
                <span>Lihat Jadwal</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </section>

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

      {/* 4 Modern Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 md:gap-5">
        <button
          type="button"
          onClick={() => onNavigate('pengajuan')}
          className="group relative overflow-hidden bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md hover:border-[#811317]/30 hover:-translate-y-0.5 transition-all text-left flex flex-col justify-between gap-3"
        >
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#811317] to-rose-400 opacity-85" />
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Usulan
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums mt-1.5">
                {stats.total}
              </h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-red-50 text-[#811317] ring-1 ring-red-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Files className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 w-full">
            <span className="text-[11px] font-medium text-slate-500 truncate">
              {pendingCount > 0 ? `${pendingCount} menunggu proses` : 'Semua usulan terdaftar'}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#811317] shrink-0 transition-colors" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pengajuan')}
          className="group relative overflow-hidden bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md hover:border-amber-300/80 hover:-translate-y-0.5 transition-all text-left flex flex-col justify-between gap-3"
        >
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 to-yellow-400 opacity-90" />
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Bulan Ini
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums mt-1.5">
                {stats.bulanIni}
              </h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <CalendarCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 w-full">
            <span className="text-[11px] font-medium text-slate-500 truncate capitalize">
              {bulanTahunLabel}
            </span>
            {stats.total > 0 && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 shrink-0 tabular-nums">
                {pctBulanIni}%
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pengajuan')}
          className="group relative overflow-hidden bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md hover:border-emerald-300/80 hover:-translate-y-0.5 transition-all text-left flex flex-col justify-between gap-3"
        >
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400 opacity-90" />
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Disetujui
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums mt-1.5">
                {stats.disetujui}
              </h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="pt-2.5 border-t border-slate-100 w-full space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-500">Rasio persetujuan</span>
              <span className="font-bold text-emerald-700 tabular-nums">{approvalRate}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, approvalRate))}%` }}
              />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pembayaran')}
          className="group relative overflow-hidden bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md hover:border-blue-300/80 hover:-translate-y-0.5 transition-all text-left flex flex-col justify-between gap-3"
        >
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-600 to-indigo-400 opacity-90" />
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Realisasi
              </p>
              <h3
                className="text-lg sm:text-xl xl:text-2xl font-extrabold tracking-tight text-slate-900 truncate tabular-nums mt-2"
                title={formatRupiah(stats.pengeluaran)}
              >
                {formatRupiah(stats.pengeluaran)}
              </h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 w-full">
            <span className="text-[11px] font-medium text-slate-500 truncate tabular-nums">
              {stats.disetujui > 0
                ? `Rata-rata ${formatRupiah(avgRealisasi)}/ST`
                : 'Belum ada realisasi'}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 shrink-0 transition-colors" />
          </div>
        </button>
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
