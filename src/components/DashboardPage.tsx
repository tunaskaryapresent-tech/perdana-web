'use client';

import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Car,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  History,
  MapPin,
  PieChart,
  Send,
  Wallet,
} from 'lucide-react';
import {
  formatRupiah,
  formatTanggalSingkat,
  hitungLamaHari,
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

const DONUT_RADIUS = 42;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

type ChartMetricMode = 'usulan' | 'disetujui' | 'perbandingan';

function KpiSparkline({
  id,
  strokeColor,
  fillColor,
  variant = 'rose',
}: {
  id: string;
  strokeColor: string;
  fillColor: string;
  variant?: 'rose' | 'emerald' | 'amber';
}) {
  const path =
    variant === 'emerald'
      ? 'M 2 34 C 16 32, 22 18, 36 22 C 50 26, 56 12, 70 14 C 82 16, 88 8, 98 6'
      : variant === 'amber'
        ? 'M 2 30 C 18 28, 24 22, 38 24 C 52 26, 60 14, 74 18 C 84 21, 90 12, 98 10'
        : 'M 2 34 C 16 30, 24 20, 38 24 C 52 28, 60 10, 76 14 C 86 16, 92 8, 98 5';

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 40"
      className="pointer-events-none absolute right-2 bottom-1 w-24 h-11 opacity-85"
    >
      <defs>
        <linearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={fillColor} stopOpacity="0.32" />
          <stop offset="100%" stopColor={fillColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${path} L 98 40 L 2 40 Z`} fill={`url(#${id})`} />
      <path
        d={path}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function getDateBadgeParts(isoDate: string): { day: string; month: string } {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    return { day: '--', month: '-' };
  }
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: d.toLocaleDateString('id-ID', { month: 'short' }),
  };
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
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);
  const [chartMode, setChartMode] = useState<ChartMetricMode>('usulan');

  const todayIso = new Date().toISOString().slice(0, 10);

  const completedReportCodes = useMemo(() => {
    const set = new Set<string>();
    for (const l of laporan) {
      if (l.status.includes('Selesai')) {
        l.pengajuanIds
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((c) => set.add(c));
      }
    }
    return set;
  }, [laporan]);

  // Ringkasan Personal ("Agenda Dinas Saya")
  const myTrips = useMemo(
    () =>
      currentUser
        ? pengajuan.filter((p) => {
            if (p.status === 'Ditolak') return false;
            return isUserParticipantInTrip(currentUser, p.peserta, pegawai);
          })
        : [],
    [currentUser, pengajuan, pegawai]
  );

  const curYm = todayIso.slice(0, 7);
  const myUpcomingTrips = useMemo(
    () =>
      myTrips
        .filter((p) => p.tglKembali.slice(0, 10) >= todayIso)
        .sort((a, b) => a.tglBerangkat.localeCompare(b.tglBerangkat)),
    [myTrips, todayIso]
  );

  const myPendingReports = useMemo(
    () =>
      myTrips.filter(
        (p) =>
          p.status === 'Disetujui' &&
          p.tglKembali.slice(0, 10) < todayIso &&
          !completedReportCodes.has(p.kodePengajuan)
      ),
    [myTrips, todayIso, completedReportCodes]
  );

  const myDaysThisMonth = useMemo(
    () =>
      myTrips
        .filter((p) => p.status === 'Disetujui' && p.tglBerangkat.startsWith(curYm))
        .reduce((sum, p) => sum + hitungLamaHari(p.tglBerangkat, p.tglKembali), 0),
    [myTrips, curYm]
  );

  // Metrik utama
  const pendingCount = useMemo(
    () => pengajuan.filter((p) => p.status.toLowerCase().includes('menunggu')).length,
    [pengajuan]
  );
  const pctBulanIni = stats.total > 0 ? Math.round((stats.bulanIni / stats.total) * 100) : 0;
  const approvalRate = stats.total > 0 ? Math.round((stats.disetujui / stats.total) * 100) : 0;
  const avgRealisasi = stats.disetujui > 0 ? Math.round(stats.pengeluaran / stats.disetujui) : 0;

  const nowDate = new Date();
  const bulanTahunLabel = nowDate.toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });

  // Data grafik tren 6 bulan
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
    const defaultActiveIdx = Math.max(0, items.length - 1);
    return { items, maxVal, ticks, defaultActiveIdx };
  }, [stats.chartLabels, stats.chartUsulan, stats.chartDisetujui]);

  const highlightedIdx =
    hoveredMonthIdx !== null ? hoveredMonthIdx : monthlySeries.defaultActiveIdx;
  const activeMonth = monthlySeries.items[highlightedIdx] ?? null;

  // Data Kategori Penugasan (Donut SVG)
  const kategoriSummary = useMemo(() => {
    const sek = stats.kategoriData[0] ?? 0;
    const kom = stats.kategoriData[1] ?? 0;
    const total = sek + kom;
    const sekPct = total > 0 ? Math.round((sek / total) * 100) : 0;
    const komPct = total > 0 ? 100 - sekPct : 0;
    const sekArc = total > 0 ? (sek / total) * DONUT_CIRCUMFERENCE : 0;
    const komArc = total > 0 ? (kom / total) * DONUT_CIRCUMFERENCE : 0;
    return { sek, kom, total, sekPct, komPct, sekArc, komArc };
  }, [stats.kategoriData]);

  // Data Moda Transportasi
  const transportSummary = useMemo(() => {
    const total = stats.transportData.reduce((s, v) => s + v, 0);
    const palette = ['#811317', '#334155', '#0f766e', '#b45309'];
    return stats.transportLabels
      .map((label, idx) => {
        const count = stats.transportData[idx] ?? 0;
        return {
          label,
          count,
          pct: total > 0 ? Math.round((count / total) * 100) : 0,
          color: palette[idx % palette.length],
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [stats.transportLabels, stats.transportData]);

  // Data Sumber Pembiayaan
  const sumberSummary = useMemo(() => {
    const total = stats.sumberDanaData.reduce((s, v) => s + v, 0);
    const palette = ['#811317', '#0f766e', '#b45309'];
    const rows = stats.sumberDanaLabels.map((label, idx) => {
      const amount = stats.sumberDanaData[idx] ?? 0;
      return {
        label,
        amount,
        pct: total > 0 ? Math.round((amount / total) * 100) : 0,
        color: palette[idx % palette.length],
      };
    });
    return { total, rows };
  }, [stats.sumberDanaLabels, stats.sumberDanaData]);

  const recentPengajuan = useMemo(() => pengajuan.slice(0, 5), [pengajuan]);

  // Agenda card date badge
  const nextTrip = myUpcomingTrips[0] ?? null;
  const fallbackTrip = !nextTrip && recentPengajuan.length > 0 ? recentPengajuan[0] : null;
  const featuredAgenda = nextTrip;
  const agendaBadge = featuredAgenda ? getDateBadgeParts(featuredAgenda.tglBerangkat) : null;

  return (
    <div className="w-full max-w-6xl mx-auto pb-10 space-y-6">
      {/* Hero Greeting — Adapted from Reference Image 2 */}
      <header className="pt-1 sm:pt-3 pb-1 sm:pb-2 flex flex-col md:flex-row md:items-end justify-between gap-3.5 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-[32px] font-medium tracking-tight text-slate-900 leading-tight">
            Selamat Datang,
          </h1>
          <p className="text-[28px] sm:text-[42px] font-extrabold tracking-tight text-[#7F1115] leading-[1.08] mt-0.5 break-words">
            {userName}
          </p>
          <p className="text-xs sm:text-sm text-slate-500 mt-1.5 sm:mt-2">
            Sistem Pengelolaan Perjalanan Dinas KPU
            {currentUser?.jabatan ? ` · ${currentUser.jabatan}` : ''}
          </p>
          <div className="w-14 h-1 rounded-full bg-[#811317] mt-2.5 sm:mt-3" />
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('analitik')}
            className="px-3.5 py-2 rounded-xl bg-white/90 hover:bg-white backdrop-blur-sm border border-slate-200/80 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-all"
          >
            <BarChart3 className="w-3.5 h-3.5 text-[#811317]" />
            <span>Rekap BPK</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pengajuan')}
            className="px-3.5 py-2 rounded-xl bg-white/90 hover:bg-white backdrop-blur-sm border border-slate-200/80 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-all"
          >
            <FileText className="w-3.5 h-3.5 text-[#811317]" />
            <span>Daftar Usulan</span>
          </button>
        </div>
      </header>

      {/* Floating KPI Cards with Soft Sparklines — 2x2 Grid on Mobile, 4-Col on Desktop */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Total Usulan */}
        <button
          type="button"
          onClick={() => onNavigate('pengajuan')}
          className="group relative overflow-hidden bg-white/95 backdrop-blur-sm rounded-2xl border border-slate-200/75 shadow-[0_8px_28px_rgba(15,23,42,0.05)] hover:shadow-[0_14px_32px_rgba(129,19,23,0.09)] hover:-translate-y-0.5 transition-all p-3.5 sm:p-5 flex flex-col items-start sm:flex-row sm:items-center gap-2.5 sm:gap-4 text-left"
        >
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-rose-50 ring-4 ring-rose-50/60 flex items-center justify-center text-[#9A1B20] shrink-0 group-hover:scale-105 transition-transform">
            <Send className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 relative z-10 w-full">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500">Total Usulan</p>
            <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2 mt-1">
              <span className="text-xl sm:text-[26px] font-extrabold text-slate-900 tabular-nums leading-none">
                {stats.total}
              </span>
              {pendingCount > 0 ? (
                <span className="text-[10px] sm:text-[11px] font-semibold text-amber-600 tabular-nums">
                  {pendingCount} proses
                </span>
              ) : (
                <span className="text-[10px] sm:text-[11px] font-semibold text-emerald-600 tabular-nums">
                  ↑ {pctBulanIni}%
                </span>
              )}
            </div>
          </div>
          <KpiSparkline id="sparkUsulan" strokeColor="#E5989B" fillColor="#F4B8BE" variant="rose" />
        </button>

        {/* Card 2: Bulan Ini */}
        <button
          type="button"
          onClick={() => onNavigate('pengajuan')}
          className="group relative overflow-hidden bg-white/95 backdrop-blur-sm rounded-2xl border border-slate-200/75 shadow-[0_8px_28px_rgba(15,23,42,0.05)] hover:shadow-[0_14px_32px_rgba(129,19,23,0.09)] hover:-translate-y-0.5 transition-all p-3.5 sm:p-5 flex flex-col items-start sm:flex-row sm:items-center gap-2.5 sm:gap-4 text-left"
        >
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-rose-50 ring-4 ring-rose-50/60 flex items-center justify-center text-[#9A1B20] shrink-0 group-hover:scale-105 transition-transform">
            <CalendarCheck className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 relative z-10 w-full">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate capitalize">
              {bulanTahunLabel}
            </p>
            <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2 mt-1">
              <span className="text-xl sm:text-[26px] font-extrabold text-slate-900 tabular-nums leading-none">
                {stats.bulanIni}
              </span>
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 tabular-nums">
                {pctBulanIni}% porsi
              </span>
            </div>
          </div>
          <KpiSparkline id="sparkBulan" strokeColor="#E6A4AA" fillColor="#F5C2C7" variant="amber" />
        </button>

        {/* Card 3: Disetujui */}
        <button
          type="button"
          onClick={() => onNavigate('pengajuan')}
          className="group relative overflow-hidden bg-white/95 backdrop-blur-sm rounded-2xl border border-slate-200/75 shadow-[0_8px_28px_rgba(15,23,42,0.05)] hover:shadow-[0_14px_32px_rgba(129,19,23,0.09)] hover:-translate-y-0.5 transition-all p-3.5 sm:p-5 flex flex-col items-start sm:flex-row sm:items-center gap-2.5 sm:gap-4 text-left"
        >
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-rose-50 ring-4 ring-rose-50/60 flex items-center justify-center text-[#9A1B20] shrink-0 group-hover:scale-105 transition-transform">
            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 relative z-10 w-full">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500">Disetujui</p>
            <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2 mt-1">
              <span className="text-xl sm:text-[26px] font-extrabold text-slate-900 tabular-nums leading-none">
                {stats.disetujui}
              </span>
              <span className="text-[10px] sm:text-[11px] font-semibold text-emerald-600 tabular-nums">
                ↑ {approvalRate}%
              </span>
            </div>
          </div>
          <KpiSparkline
            id="sparkDisetujui"
            strokeColor="#7CC4A6"
            fillColor="#86EFAC"
            variant="emerald"
          />
        </button>

        {/* Card 4: Total Realisasi */}
        <button
          type="button"
          onClick={() => onNavigate('pembayaran')}
          className="group relative overflow-hidden bg-white/95 backdrop-blur-sm rounded-2xl border border-slate-200/75 shadow-[0_8px_28px_rgba(15,23,42,0.05)] hover:shadow-[0_14px_32px_rgba(129,19,23,0.09)] hover:-translate-y-0.5 transition-all p-3.5 sm:p-5 flex flex-col items-start sm:flex-row sm:items-center gap-2.5 sm:gap-4 text-left"
        >
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-rose-50 ring-4 ring-rose-50/60 flex items-center justify-center text-[#9A1B20] shrink-0 group-hover:scale-105 transition-transform">
            <Wallet className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 relative z-10 w-full flex-1">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500">Total Realisasi</p>
            <p
              className="text-[15px] sm:text-[20px] font-extrabold text-slate-900 truncate tabular-nums leading-tight mt-1"
              title={formatRupiah(stats.pengeluaran)}
            >
              {formatRupiah(stats.pengeluaran)}
            </p>
            <p className="text-[10px] sm:text-[11px] text-slate-400 truncate tabular-nums mt-0.5">
              {stats.disetujui > 0
                ? `Rata-rata ${formatRupiah(avgRealisasi)}/ST`
                : 'Belum ada realisasi SPJ'}
            </p>
          </div>
          <KpiSparkline
            id="sparkRealisasi"
            strokeColor="#E5989B"
            fillColor="#F4B8BE"
            variant="rose"
          />
        </button>
      </section>

      {/* Main Workspace Row: Tren Perjalanan Dinas (7 col) + Agenda Dinas Saya (5 col) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Grafik Tren Perjalanan Dinas — Blush-Rose + Deep Maroon Active Bar + Floating Pill Tooltip */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/75 shadow-[0_8px_28px_rgba(15,23,42,0.04)] p-4 sm:p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5">
            <div>
              <h2 className="text-[15px] font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#811317]" />
                <span>Tren Perjalanan Dinas</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeMonth
                  ? `${activeMonth.label}: ${activeMonth.usulan} usulan · ${activeMonth.disetujui} disetujui`
                  : 'Aktivitas 6 bulan terakhir'}
              </p>
            </div>

            <div className="grid grid-cols-3 sm:inline-flex items-center bg-slate-100/90 border border-slate-200/70 rounded-full p-0.5 text-[11px] font-semibold">
              {(
                [
                  { id: 'usulan', label: 'Usulan' },
                  { id: 'disetujui', label: 'Disetujui' },
                  { id: 'perbandingan', label: 'Keduanya' },
                ] as { id: ChartMetricMode; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartMode(tab.id)}
                  className={`px-3 py-1 rounded-full text-center transition-all ${
                    chartMode === tab.id
                      ? 'bg-white text-[#811317] shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="w-full pt-2">
            <svg
              viewBox="0 0 600 226"
              className="w-full h-48 sm:h-60 select-none overflow-visible"
              role="img"
              aria-label="Grafik tren perjalanan dinas 6 bulan terakhir"
            >
              {/* Horizontal dashed gridlines & Y ticks */}
              {monthlySeries.ticks.map((tick) => {
                const y = 190 - (tick / monthlySeries.maxVal) * 150;
                return (
                  <g key={tick}>
                    <line
                      x1="34"
                      x2="588"
                      y1={y}
                      y2={y}
                      stroke={tick === 0 ? '#e2e8f0' : '#f1f5f9'}
                      strokeDasharray={tick === 0 ? undefined : '4 4'}
                      strokeWidth="1"
                    />
                    <text
                      x="24"
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-400 text-[11px] font-medium tabular-nums"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* Bars */}
              {monthlySeries.items.map((item, idx) => {
                const count = monthlySeries.items.length || 1;
                const slotWidth = 546 / count;
                const slotX = 38 + idx * slotWidth;
                const centerX = slotX + slotWidth / 2;
                const isActive = highlightedIdx === idx;

                if (chartMode === 'perbandingan') {
                  const barWidth = Math.min(22, Math.max(13, slotWidth * 0.22));
                  const gap = 5;
                  const hUsulan = (item.usulan / monthlySeries.maxVal) * 150;
                  const hDisetujui = (item.disetujui / monthlySeries.maxVal) * 150;
                  const yUsulan = 190 - hUsulan;
                  const yDisetujui = 190 - hDisetujui;

                  return (
                    <g
                      key={item.label}
                      onMouseEnter={() => setHoveredMonthIdx(idx)}
                      onMouseLeave={() => setHoveredMonthIdx(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={slotX + 4}
                        y="26"
                        width={slotWidth - 8}
                        height="164"
                        rx="10"
                        fill={isActive ? '#f8fafc' : 'transparent'}
                      />
                      <rect
                        x={centerX - barWidth - gap / 2}
                        y={item.usulan > 0 ? yUsulan : 187}
                        width={barWidth}
                        height={item.usulan > 0 ? Math.max(6, hUsulan) : 3}
                        rx="6"
                        fill={isActive ? '#7D0E12' : '#E7A6AE'}
                      />
                      <rect
                        x={centerX + gap / 2}
                        y={item.disetujui > 0 ? yDisetujui : 187}
                        width={barWidth}
                        height={item.disetujui > 0 ? Math.max(6, hDisetujui) : 3}
                        rx="6"
                        fill={isActive ? '#059669' : '#A7F3D0'}
                      />
                      {isActive && (
                        <g transform={`translate(${centerX}, ${Math.min(yUsulan, yDisetujui) - 10})`}>
                          <rect
                            x="-26"
                            y="-22"
                            width="52"
                            height="20"
                            rx="7"
                            fill="#ffffff"
                            stroke="#e2e8f0"
                            strokeWidth="1"
                          />
                          <text
                            x="0"
                            y="-8.5"
                            textAnchor="middle"
                            className="fill-slate-900 text-[10px] font-bold tabular-nums"
                          >
                            {item.usulan}/{item.disetujui}
                          </text>
                        </g>
                      )}
                      <text
                        x={centerX}
                        y="212"
                        textAnchor="middle"
                        className={`text-[11px] font-semibold ${
                          isActive ? 'fill-slate-900' : 'fill-slate-500'
                        }`}
                      >
                        {item.shortLabel}
                      </text>
                    </g>
                  );
                }

                const val = chartMode === 'usulan' ? item.usulan : item.disetujui;
                const barWidth = Math.min(44, Math.max(24, slotWidth * 0.44));
                const h = (val / monthlySeries.maxVal) * 150;
                const y = 190 - h;
                const barFill = isActive
                  ? chartMode === 'disetujui'
                    ? '#047857'
                    : '#7D0E12'
                  : val > 0
                    ? chartMode === 'disetujui'
                      ? '#BBF7D0'
                      : '#F2C5CA'
                    : '#f1f5f9';

                return (
                  <g
                    key={item.label}
                    onMouseEnter={() => setHoveredMonthIdx(idx)}
                    onMouseLeave={() => setHoveredMonthIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={slotX + 6}
                      y="24"
                      width={slotWidth - 12}
                      height="168"
                      rx="10"
                      fill="transparent"
                    />
                    <rect
                      x={centerX - barWidth / 2}
                      y={val > 0 ? y : 187}
                      width={barWidth}
                      height={val > 0 ? Math.max(8, h) : 3}
                      rx="7"
                      fill={barFill}
                      className="transition-all duration-200"
                    />

                    {/* Floating white tooltip pill above active bar (Reference Image 2) */}
                    {isActive && (
                      <g transform={`translate(${centerX}, ${(val > 0 ? y : 187) - 10})`}>
                        <rect
                          x="-18"
                          y="-24"
                          width="36"
                          height="22"
                          rx="8"
                          fill="#ffffff"
                          stroke="#e2e8f0"
                          strokeWidth="1"
                          style={{ filter: 'drop-shadow(0 3px 8px rgba(15,23,42,0.12))' }}
                        />
                        <polygon
                          points="-4,-2 4,-2 0,3"
                          fill="#ffffff"
                        />
                        <text
                          x="0"
                          y="-9.5"
                          textAnchor="middle"
                          className="fill-slate-900 text-[11px] font-bold tabular-nums"
                        >
                          {val}
                        </text>
                      </g>
                    )}

                    <text
                      x={centerX}
                      y="212"
                      textAnchor="middle"
                      className={`text-[11px] font-semibold ${
                        isActive ? 'fill-slate-900 font-bold' : 'fill-slate-500'
                      }`}
                    >
                      {item.shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Panel Personal: Agenda Dinas Saya — Adapted from Reference Image 2 */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/75 shadow-[0_8px_28px_rgba(15,23,42,0.04)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold text-slate-900 flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[#811317]" />
                <span>Agenda Dinas Saya</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('pengajuan')}
                className="text-xs font-semibold text-[#811317] hover:underline inline-flex items-center gap-1 shrink-0"
              >
                <span>Lihat Semua</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Upcoming Trip Highlight Card with Date Badge Box */}
            {featuredAgenda && agendaBadge ? (
              <div className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/70 flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-xl bg-rose-50 border border-rose-100 flex flex-col items-center justify-center shrink-0">
                  <span className="text-lg font-extrabold text-[#811317] leading-none tabular-nums">
                    {agendaBadge.day}
                  </span>
                  <span className="text-[11px] font-semibold text-[#811317]/80 mt-0.5 capitalize">
                    {agendaBadge.month}
                  </span>
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs sm:text-[13px] font-bold text-slate-900 line-clamp-1">
                    {featuredAgenda.judul}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      {hitungLamaHari(featuredAgenda.tglBerangkat, featuredAgenda.tglKembali)} hari
                    </span>
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 text-[#811317] shrink-0" />
                      <span className="truncate">{featuredAgenda.tujuan}</span>
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/60 flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-xl bg-rose-50 border border-rose-100 flex flex-col items-center justify-center shrink-0">
                  <span className="text-lg font-extrabold text-[#811317] leading-none tabular-nums">
                    {String(nowDate.getDate()).padStart(2, '0')}
                  </span>
                  <span className="text-[11px] font-semibold text-[#811317]/80 mt-0.5 capitalize">
                    {nowDate.toLocaleDateString('id-ID', { month: 'short' })}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-[13px] font-bold text-slate-800">
                    Belum ada agenda perjalanan aktif
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Jadwal tugas Anda berikutnya akan tampil di sini.
                  </p>
                </div>
              </div>
            )}

            {/* Compact Personal Metrics */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onNavigate('pengajuan')}
                className="p-2.5 rounded-xl bg-slate-50/80 hover:bg-slate-100/80 border border-slate-200/60 text-left transition-colors"
              >
                <p className="text-lg font-extrabold text-slate-900 tabular-nums leading-none">
                  {myUpcomingTrips.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500 mt-1 truncate">Jadwal Aktif</p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('laporan')}
                className="p-2.5 rounded-xl bg-slate-50/80 hover:bg-slate-100/80 border border-slate-200/60 text-left transition-colors"
              >
                <p
                  className={`text-lg font-extrabold tabular-nums leading-none ${
                    myPendingReports.length > 0 ? 'text-amber-600' : 'text-slate-900'
                  }`}
                >
                  {myPendingReports.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500 mt-1 truncate">Perlu Laporan</p>
              </button>
              <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-200/60 text-left">
                <p className="text-lg font-extrabold text-slate-900 tabular-nums leading-none">
                  {myDaysThisMonth}
                </p>
                <p className="text-[11px] font-medium text-slate-500 mt-1 truncate">Hari Bln Ini</p>
              </div>
            </div>

            {/* Pengajuan Terdekat / Perlu Laporan Box */}
            <div>
              <p className="text-xs font-semibold text-slate-600 flex items-center gap-1.5 mb-2">
                <History className="w-3.5 h-3.5 text-slate-400" />
                <span>Pengajuan Terdekat</span>
              </p>
              {myPendingReports.length > 0 ? (
                <button
                  type="button"
                  onClick={() => onNavigate('laporan')}
                  className="w-full p-3 rounded-xl bg-amber-50/80 hover:bg-amber-50 border border-amber-200/70 text-left flex items-center gap-3 transition-colors"
                >
                  <ClipboardList className="w-4 h-4 text-amber-600 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-amber-900 truncate">
                      {myPendingReports[0].judul}
                    </p>
                    <p className="text-[11px] text-amber-700 truncate">
                      Menunggu penyusunan laporan perjalanan dinas
                    </p>
                  </div>
                </button>
              ) : fallbackTrip ? (
                <button
                  type="button"
                  onClick={() => onNavigate('pengajuan')}
                  className="w-full p-3 rounded-xl bg-slate-50/80 hover:bg-slate-100/80 border border-slate-200/70 text-left flex items-center gap-3 transition-colors"
                >
                  <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      {fallbackTrip.judul}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {fallbackTrip.tujuan} · {fallbackTrip.status}
                    </p>
                  </div>
                </button>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/60 text-xs text-slate-400 flex items-center gap-3">
                  <FileText className="w-4 h-4 shrink-0 text-slate-300" />
                  <span>Tidak ada pengajuan dalam beberapa waktu terakhir</span>
                </div>
              )}
            </div>
          </div>

          {/* Primary Maroon CTA Button (Reference Image 2) */}
          <button
            type="button"
            onClick={onCreatePengajuan}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#8C161B] to-[#6B0B0F] hover:brightness-110 text-white text-xs sm:text-[13px] font-semibold flex items-center justify-between shadow-[0_6px_18px_rgba(129,19,23,0.28)] transition-all"
          >
            <span className="inline-flex items-center gap-2">
              <Send className="w-3.5 h-3.5" />
              <span>Ajukan Perjalanan</span>
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Kalender Jadwal Dinas Interaktif */}
      <ScheduleCalendar pengajuan={pengajuan} pegawai={pegawai} />

      {/* 3 Kartu Distribusi Analitik yang Rapi & Seimbang */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Kategori Penugasan (Donut SVG Minimalis) */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/75 shadow-[0_8px_28px_rgba(15,23,42,0.04)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[#811317]" />
              <span>Kategori Penugasan</span>
            </h3>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {kategoriSummary.total} total
            </span>
          </div>

          <div className="flex items-center gap-5 py-1">
            <div className="relative w-28 h-28 shrink-0">
              <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90">
                <circle
                  cx="56"
                  cy="56"
                  r={DONUT_RADIUS}
                  fill="none"
                  stroke="#f1f5f9"
                  strokeWidth="12"
                />
                {kategoriSummary.total > 0 && (
                  <>
                    <circle
                      cx="56"
                      cy="56"
                      r={DONUT_RADIUS}
                      fill="none"
                      stroke="#811317"
                      strokeWidth="12"
                      strokeDasharray={`${kategoriSummary.sekArc} ${DONUT_CIRCUMFERENCE}`}
                      strokeDashoffset={0}
                    />
                    <circle
                      cx="56"
                      cy="56"
                      r={DONUT_RADIUS}
                      fill="none"
                      stroke="#64748b"
                      strokeWidth="12"
                      strokeDasharray={`${kategoriSummary.komArc} ${DONUT_CIRCUMFERENCE}`}
                      strokeDashoffset={-kategoriSummary.sekArc}
                    />
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-bold text-slate-950 tabular-nums leading-none">
                  {kategoriSummary.total}
                </span>
                <span className="text-[10px] font-medium text-slate-400 mt-1">Usulan</span>
              </div>
            </div>

            <div className="flex-1 space-y-3 min-w-0">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#811317]" />
                    Sekretariat
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {kategoriSummary.sek}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 pl-4 tabular-nums">
                  {kategoriSummary.sekPct}% dari total
                </p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-sm bg-slate-500" />
                    Komisioner
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {kategoriSummary.kom}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 pl-4 tabular-nums">
                  {kategoriSummary.komPct}% dari total
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Moda Transportasi (Ranked Distribution Bars) */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/75 shadow-[0_8px_28px_rgba(15,23,42,0.04)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Car className="w-4 h-4 text-[#811317]" />
              <span>Moda Transportasi</span>
            </h3>
            <span className="text-[11px] font-medium text-slate-400">Distribusi</span>
          </div>

          <div className="space-y-3.5">
            {transportSummary.map((item) => (
              <div key={item.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-medium text-slate-700 truncate">{item.label}</span>
                  <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                    {item.count}{' '}
                    <span className="text-[11px] font-normal text-slate-400">({item.pct}%)</span>
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${item.count > 0 ? Math.max(4, item.pct) : 0}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Sumber Pembiayaan (Segmented Bar + Itemized Rupiah) */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/75 shadow-[0_8px_28px_rgba(15,23,42,0.04)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#811317]" />
              <span>Sumber Pembiayaan</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('pembayaran')}
              className="text-[11px] font-semibold text-[#811317] hover:underline"
            >
              Detail
            </button>
          </div>

          <div className="space-y-4">
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex gap-0.5">
              {sumberSummary.total > 0 ? (
                sumberSummary.rows
                  .filter((r) => r.amount > 0)
                  .map((row) => (
                    <div
                      key={row.label}
                      style={{
                        width: `${Math.max(4, row.pct)}%`,
                        backgroundColor: row.color,
                      }}
                      className="h-full first:rounded-l-full last:rounded-r-full"
                    />
                  ))
              ) : (
                <div className="w-full h-full bg-slate-200/70 rounded-full" />
              )}
            </div>

            <div className="space-y-2.5">
              {sumberSummary.rows.map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 text-slate-600 font-medium min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="truncate">{row.label}</span>
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums shrink-0">
                    {formatRupiah(row.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Ringkasan Pengajuan Terbaru — Operasional Cepat */}
      <section className="bg-white rounded-2xl border border-slate-200/75 shadow-[0_8px_28px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#811317]" />
              <span>Aktivitas Pengajuan Terbaru</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              5 usulan perjalanan dinas terakhir beserta status persetujuannya
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pengajuan')}
            className="text-xs font-semibold text-[#811317] hover:underline inline-flex items-center gap-1 shrink-0"
          >
            <span>Lihat Semua</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentPengajuan.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Belum ada data pengajuan perjalanan dinas.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentPengajuan.map((item) => {
              const isApproved = item.status === 'Disetujui';
              const isRejected = item.status === 'Ditolak';
              const statusCls = isApproved
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                : isRejected
                  ? 'bg-red-50 text-red-700 border-red-200/80'
                  : 'bg-amber-50 text-amber-800 border-amber-200/80';
              const dotCls = isApproved
                ? 'bg-emerald-500'
                : isRejected
                  ? 'bg-red-500'
                  : 'bg-amber-500';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate('pengajuan')}
                  className="w-full px-5 sm:px-6 py-3.5 hover:bg-slate-50/80 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono font-semibold text-slate-400 shrink-0">
                        {item.nomorSt || item.kodePengajuan}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-[11px] font-medium text-slate-500 truncate">
                        {item.kategori}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                      {item.judul}
                    </p>
                    <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {item.tujuan}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>
                        {formatTanggalSingkat(item.tglBerangkat)}
                        {item.tglKembali && item.tglKembali !== item.tglBerangkat
                          ? ` – ${formatTanggalSingkat(item.tglKembali)}`
                          : ''}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${statusCls}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${dotCls}`} />
                      {item.status}
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-slate-200 hidden sm:block" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
