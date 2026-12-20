'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Car,
  CheckCircle2,
  ClipboardList,
  Clock,
  FilePlus2,
  FileText,
  MapPin,
  PieChart,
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

const DONUT_RADIUS = 42;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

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

  const isPejabat = isPejabatNotifReceiver(currentUser);

  const overdueReports = useMemo(
    () =>
      pengajuan
        .filter((p) => {
          if (p.status !== 'Disetujui' || !p.tglKembali || p.tglKembali.slice(0, 10) >= todayIso) {
            return false;
          }
          if (completedReportCodes.has(p.kodePengajuan)) return false;
          if (!isPejabat && currentUser) {
            return isUserParticipantInTrip(currentUser, p.peserta, pegawai);
          }
          return true;
        })
        .map((trip) => ({
          trip,
          deadline: getLaporanDeadlineStatus(trip.tglKembali, todayIso),
        }))
        .sort((a, b) => b.deadline.hariKerja - a.deadline.hariKerja),
    [pengajuan, todayIso, completedReportCodes, isPejabat, currentUser, pegawai]
  );

  const criticalCount = overdueReports.filter((x) => x.deadline.level === 'critical').length;
  const warningCount = overdueReports.filter((x) => x.deadline.level === 'warning').length;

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

  // Data grafik tren 6 bulan (SVG murni tanpa canvas/resize flicker)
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

  const activeMonth =
    hoveredMonthIdx !== null ? monthlySeries.items[hoveredMonthIdx] : null;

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

  // 5 Pengajuan Terbaru
  const recentPengajuan = useMemo(() => pengajuan.slice(0, 5), [pengajuan]);

  return (
    <div className="w-full max-w-6xl mx-auto pb-10 space-y-6">
      {/* Executive Header — Bersih, Ringkas, Profesional */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200/80">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
            <span className="inline-flex items-center gap-1.5 text-[#811317]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#811317]" />
              KPU Kabupaten Sukabumi
            </span>
            <span className="text-slate-300">/</span>
            <span className="inline-flex items-center gap-1 normal-case tracking-normal font-medium text-slate-500">
              <Clock className="w-3 h-3 text-slate-400" />
              {hariTanggalLabel}
            </span>
          </div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-950 leading-tight">
            Selamat Datang, {userName}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 truncate">
            {currentUser
              ? `${currentUser.namaLengkap}${currentUser.jabatan ? ` · ${currentUser.jabatan}` : ''}`
              : 'Ringkasan pengajuan, jadwal dinas, dan realisasi perjalanan dinas.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('analitik')}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
          >
            <BarChart3 className="w-3.5 h-3.5 text-slate-500" />
            <span>Rekap BPK</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pengajuan')}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>Daftar Usulan</span>
          </button>
          <button
            type="button"
            onClick={onCreatePengajuan}
            className="px-4 py-2 rounded-xl bg-[#811317] hover:bg-[#691013] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(129,19,23,0.28)]"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Buat Pengajuan</span>
          </button>
        </div>
      </header>

      {/* Pengingat Batas Waktu Laporan Perjalanan Dinas (H+3 / H+5) */}
      {overdueReports.length > 0 && (
        <section
          className={`bg-white rounded-2xl border border-slate-200/90 border-l-4 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3.5 ${
            criticalCount > 0 ? 'border-l-red-600' : 'border-l-amber-500'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                  criticalCount > 0
                    ? 'bg-red-50 text-red-600 ring-1 ring-red-100'
                    : 'bg-amber-50 text-amber-600 ring-1 ring-amber-100'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    {overdueReports.length} Perjalanan Belum Unggah Laporan TTD
                  </h3>
                  {criticalCount > 0 && (
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200/80">
                      {criticalCount} Lewat H+5
                    </span>
                  )}
                  {warningCount > 0 && (
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/80">
                      {warningCount} Mendekati H+3
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Segera unggah laporan hasil perjalanan bertanda tangan agar proses SPJ dan pembayaran tidak tertunda.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('laporan')}
              className={`px-3.5 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 ${
                criticalCount > 0
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              <span>Buka Laporan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {overdueReports.slice(0, 4).map(({ trip, deadline }) => {
              const badgeCls =
                deadline.level === 'critical'
                  ? 'bg-red-50 text-red-700 border-red-200/80'
                  : deadline.level === 'warning'
                    ? 'bg-amber-50 text-amber-800 border-amber-200/80'
                    : 'bg-slate-100 text-slate-600 border-slate-200';
              return (
                <div
                  key={trip.id}
                  className="bg-slate-50/70 rounded-xl border border-slate-200/70 px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${badgeCls}`}>
                        {deadline.label}
                      </span>
                      <p className="text-xs font-semibold text-slate-900 truncate">{trip.judul}</p>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {trip.nomorSt || trip.kodePengajuan} · Selesai {formatTanggalSingkat(trip.tglKembali)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('laporan')}
                    className="text-[11px] font-semibold text-[#811317] hover:underline shrink-0"
                  >
                    Unggah →
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Unified Executive KPI Strip — 4 Metrik Utama dalam 1 Grid Terpadu */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-100">
        <button
          type="button"
          onClick={() => onNavigate('pengajuan')}
          className="group p-5 text-left hover:bg-slate-50/80 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
              Total Usulan
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#811317] shrink-0" />
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 tabular-nums">
              {stats.total}
            </p>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
              {pendingCount > 0 ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="truncate">{pendingCount} menunggu proses</span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate">Semua usulan terproses</span>
                </>
              )}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pengajuan')}
          className="group p-5 text-left hover:bg-slate-50/80 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
              Bulan Ini
            </span>
            {stats.total > 0 ? (
              <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 tabular-nums">
                {pctBulanIni}%
              </span>
            ) : (
              <CalendarCheck className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            )}
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 tabular-nums">
              {stats.bulanIni}
            </p>
            <p className="text-xs text-slate-500 mt-1 truncate capitalize">
              Periode {bulanTahunLabel}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pengajuan')}
          className="group p-5 text-left hover:bg-slate-50/80 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
              Disetujui
            </span>
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-1.5 py-0.5 rounded-md tabular-nums">
              {approvalRate}%
            </span>
          </div>
          <div className="space-y-2">
            <p className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 tabular-nums">
              {stats.disetujui}
            </p>
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600"
                style={{ width: `${Math.min(100, Math.max(0, approvalRate))}%` }}
              />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pembayaran')}
          className="group p-5 text-left hover:bg-slate-50/80 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
              Total Realisasi
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#811317] shrink-0" />
          </div>
          <div className="min-w-0">
            <p
              className="text-lg sm:text-xl xl:text-[22px] font-bold tracking-tight text-slate-950 truncate tabular-nums leading-snug"
              title={formatRupiah(stats.pengeluaran)}
            >
              {formatRupiah(stats.pengeluaran)}
            </p>
            <p className="text-xs text-slate-500 mt-1 truncate tabular-nums">
              {stats.disetujui > 0
                ? `Rata-rata ${formatRupiah(avgRealisasi)}/ST`
                : 'Belum ada realisasi SPJ'}
            </p>
          </div>
        </button>
      </section>

      {/* Main Command Workspace: Tren 6 Bulan (8 col) + Agenda Dinas Saya (4 col) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Grafik Tren 6 Bulan — Pure Vector SVG (Tajam, Instan, Nol Kedip) */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#811317]" />
                <span>Tren Pengajuan &amp; Persetujuan</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeMonth
                  ? `${activeMonth.label}: ${activeMonth.usulan} usulan diajukan · ${activeMonth.disetujui} disetujui`
                  : 'Perbandingan volume usulan dan penerbitan ST dalam 6 bulan terakhir'}
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#811317]" /> Usulan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" /> Disetujui
              </span>
            </div>
          </div>

          <div className="w-full pt-1">
            <svg
              viewBox="0 0 600 220"
              className="w-full h-56 select-none overflow-visible"
              role="img"
              aria-label="Grafik tren pengajuan dan persetujuan 6 bulan terakhir"
            >
              {/* Horizontal dashed gridlines & Y ticks */}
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

              {/* Grouped Bars per Month */}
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
                const isHovered = hoveredMonthIdx === idx;

                return (
                  <g
                    key={item.label}
                    onMouseEnter={() => setHoveredMonthIdx(idx)}
                    onMouseLeave={() => setHoveredMonthIdx(null)}
                    className="cursor-pointer"
                  >
                    {/* Hover column highlight */}
                    <rect
                      x={slotX + 4}
                      y="20"
                      width={slotWidth - 8}
                      height="168"
                      rx="10"
                      fill={isHovered ? '#f8fafc' : 'transparent'}
                    />

                    {/* Usulan bar */}
                    <rect
                      x={centerX - barWidth - gap / 2}
                      y={item.usulan > 0 ? yUsulan : 182}
                      width={barWidth}
                      height={item.usulan > 0 ? Math.max(4, hUsulan) : 2}
                      rx="4"
                      fill={item.usulan > 0 ? '#811317' : '#e2e8f0'}
                      fillOpacity={hoveredMonthIdx !== null && !isHovered ? 0.5 : 1}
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

                    {/* Disetujui bar */}
                    <rect
                      x={centerX + gap / 2}
                      y={item.disetujui > 0 ? yDisetujui : 182}
                      width={barWidth}
                      height={item.disetujui > 0 ? Math.max(4, hDisetujui) : 2}
                      rx="4"
                      fill={item.disetujui > 0 ? '#059669' : '#e2e8f0'}
                      fillOpacity={hoveredMonthIdx !== null && !isHovered ? 0.5 : 1}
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

                    {/* X-axis label */}
                    <text
                      x={centerX}
                      y="204"
                      textAnchor="middle"
                      className={`text-[11px] font-semibold ${
                        isHovered ? 'fill-slate-900' : 'fill-slate-500'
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

        {/* Panel Personal: Agenda Dinas Saya */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#811317] text-white font-bold text-sm flex items-center justify-center shrink-0 overflow-hidden">
                  {currentUser?.avatarDocId ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/documents/${currentUser.avatarDocId}`}
                      alt={currentUser.namaLengkap}
                      decoding="sync"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (currentUser?.namaLengkap || userName || 'U').charAt(0).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-[0.06em] text-slate-400">
                    Agenda Dinas Saya
                  </p>
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {currentUser?.namaLengkap || userName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('profil')}
                className="text-[11px] font-semibold text-slate-500 hover:text-[#811317] shrink-0"
              >
                Profil
              </button>
            </div>

            {/* 3 Ringkasan Personal */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onNavigate('pengajuan')}
                className="p-3 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/70 text-left"
              >
                <p className="text-xl font-bold text-slate-950 tabular-nums leading-none">
                  {myUpcomingTrips.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500 mt-1.5 truncate">Jadwal Aktif</p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('laporan')}
                className="p-3 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/70 text-left"
              >
                <p
                  className={`text-xl font-bold tabular-nums leading-none ${
                    myPendingReports.length > 0 ? 'text-amber-600' : 'text-slate-950'
                  }`}
                >
                  {myPendingReports.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500 mt-1.5 truncate">Perlu Laporan</p>
              </button>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-left">
                <p className="text-xl font-bold text-slate-950 tabular-nums leading-none">
                  {myDaysThisMonth}
                </p>
                <p className="text-[11px] font-medium text-slate-500 mt-1.5 truncate">Hari Bln Ini</p>
              </div>
            </div>

            {/* Jadwal Terdekat */}
            <div className="pt-3 border-t border-slate-100">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400 mb-2">
                Penugasan Terdekat
              </p>
              {myUpcomingTrips.length > 0 ? (
                <div className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/80 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-red-50 text-[#811317] border border-red-100">
                      {formatTanggalSingkat(myUpcomingTrips[0].tglBerangkat)}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">
                      {myUpcomingTrips[0].status}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">
                    {myUpcomingTrips[0].judul}
                  </p>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 text-[#811317] shrink-0" />
                    <span className="truncate">{myUpcomingTrips[0].tujuan}</span>
                  </p>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-50/60 border border-dashed border-slate-200 text-xs text-slate-400 flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 shrink-0 text-slate-300" />
                  <span>Tidak ada agenda dinas aktif dalam waktu dekat.</span>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('pengajuan')}
            className="w-full py-2.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-between"
          >
            <span>Lihat Semua Jadwal Dinas</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Kalender Jadwal Dinas Interaktif */}
      <ScheduleCalendar pengajuan={pengajuan} pegawai={pegawai} />

      {/* 3 Kartu Distribusi Analitik yang Rapi & Seimbang */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Kategori Penugasan (Donut SVG Minimalis) */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 flex flex-col justify-between gap-4">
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
                  <span className="font-bold text-slate-900 tabular-nums">{kategoriSummary.sek}</span>
                </div>
                <p className="text-[11px] text-slate-400 pl-4 tabular-nums">{kategoriSummary.sekPct}% dari total</p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-sm bg-slate-500" />
                    Komisioner
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums">{kategoriSummary.kom}</span>
                </div>
                <p className="text-[11px] text-slate-400 pl-4 tabular-nums">{kategoriSummary.komPct}% dari total</p>
              </div>
            </div>
          </div>
        </div>

        {/* Moda Transportasi (Ranked Distribution Bars) */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 flex flex-col justify-between gap-4">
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
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sm:p-6 flex flex-col justify-between gap-4">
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
            {/* Stacked proportional bar */}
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
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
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
                  className="w-full px-5 sm:px-6 py-3.5 hover:bg-slate-50/80 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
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
