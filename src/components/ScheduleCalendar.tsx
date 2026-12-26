'use client';

import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, MapPin, Users } from 'lucide-react';
import { formatTanggalIndo, isPengajuanBerlaku, parseDaftarPeserta } from '@/lib/perdana';
import type { PegawaiItem, PengajuanItem } from '@/lib/types';

interface Props {
  pengajuan: PengajuanItem[];
  pegawai: PegawaiItem[];
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const DAY_HEADERS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function toIsoDate(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export default function ScheduleCalendar({ pengajuan, pegawai }: Props) {
  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedIso, setSelectedIso] = useState<string>(todayIso);

  const activeTrips = useMemo(
    () => pengajuan.filter((p) => isPengajuanBerlaku(p.status) && p.tglBerangkat && p.tglKembali),
    [pengajuan]
  );

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: { iso: string | null; day: number | null; trips: PengajuanItem[] }[] = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ iso: null, day: null, trips: [] });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toIsoDate(viewYear, viewMonth, d);
      const dayTrips = activeTrips.filter(
        (t) => iso >= t.tglBerangkat.slice(0, 10) && iso <= t.tglKembali.slice(0, 10)
      );
      cells.push({ iso, day: d, trips: dayTrips });
    }
    return cells;
  }, [viewYear, viewMonth, activeTrips]);

  const selectedDayTrips = useMemo(() => {
    if (!selectedIso) return [];
    return activeTrips.filter(
      (t) => selectedIso >= t.tglBerangkat.slice(0, 10) && selectedIso <= t.tglKembali.slice(0, 10)
    );
  }, [selectedIso, activeTrips]);

  function goPrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function goToday() {
    const t = new Date();
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedIso(toIsoDate(t.getFullYear(), t.getMonth(), t.getDate()));
  }

  return (
    <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-[0_8px_28px_rgba(15,23,42,0.04)] border border-slate-200/75 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#811317]" />
            <span>Kalender Jadwal Dinas</span>
          </h3>
          <div className="flex items-center gap-3.5 text-[11px] text-slate-500 mt-1">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2 h-2 rounded-sm bg-[#811317]" /> Sekretariat
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2 h-2 rounded-sm bg-slate-600" /> Komisioner
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goPrevMonth}
            className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2.5 text-xs sm:text-sm font-bold text-slate-900 min-w-[125px] text-center tabular-nums">
            {MONTH_NAMES[viewMonth]} {viewYear}
          </span>
          <button
            type="button"
            onClick={goNextMonth}
            className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="ml-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
          >
            Hari Ini
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Calendar Grid */}
        <div className="lg:col-span-8">
          <div className="grid grid-cols-7 gap-1 mb-1.5">
            {DAY_HEADERS.map((d, idx) => (
              <div
                key={d}
                className={`text-center text-[11px] font-bold py-1 ${
                  idx === 0 || idx === 6 ? 'text-red-500' : 'text-slate-500'
                }`}
              >
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell.iso || cell.day === null) {
                return <div key={`empty-${idx}`} className="h-14 sm:h-16 rounded-xl bg-slate-50/60" />;
              }
              const isSelected = cell.iso === selectedIso;
              const isToday = cell.iso === todayIso;
              const hasKom = cell.trips.some((t) => t.kategori.toLowerCase().includes('komisioner'));
              const hasSek = cell.trips.some((t) => !t.kategori.toLowerCase().includes('komisioner'));

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedIso(cell.iso!)}
                  className={`h-14 sm:h-16 p-1.5 rounded-xl border text-left flex flex-col justify-between ${
                    isSelected
                      ? 'border-[#811317] bg-red-50/50 ring-1 ring-[#811317]/20'
                      : cell.trips.length > 0
                        ? 'border-slate-200 bg-white hover:border-slate-300'
                        : 'border-slate-100 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-semibold leading-none tabular-nums ${
                        isToday
                          ? 'px-1.5 py-0.5 rounded-md bg-[#811317] text-white font-bold'
                          : isSelected
                            ? 'text-[#811317] font-bold'
                            : 'text-slate-700'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {cell.trips.length > 0 && (
                      <span className="text-[11px] font-bold text-slate-500 tabular-nums">{cell.trips.length}</span>
                    )}
                  </div>

                  {cell.trips.length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap">
                      {hasSek && (
                        <span className="h-1.5 flex-1 min-w-[8px] max-w-[18px] rounded-full bg-[#811317]" />
                      )}
                      {hasKom && (
                        <span className="h-1.5 flex-1 min-w-[8px] max-w-[18px] rounded-full bg-slate-600" />
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Date Detail Panel */}
        <div className="lg:col-span-4 bg-slate-50/80 rounded-xl border border-slate-200/80 p-4 flex flex-col">
          <p className="text-xs font-bold text-slate-800 pb-2.5 border-b border-slate-200/80">
            {formatTanggalIndo(selectedIso)}
          </p>
          <div className="mt-3 space-y-2.5 flex-1 max-h-[340px] overflow-y-auto pr-0.5">
            {selectedDayTrips.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Tidak ada jadwal perjalanan dinas pada tanggal ini.
              </div>
            ) : (
              selectedDayTrips.map((trip) => {
                const isKom = trip.kategori.toLowerCase().includes('komisioner');
                const pesertaList = parseDaftarPeserta(trip.peserta, pegawai);
                return (
                  <div
                    key={trip.id}
                    className="bg-white p-3 rounded-xl border border-slate-200/80 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                          isKom ? 'bg-slate-100 text-slate-700' : 'bg-red-50 text-[#811317]'
                        }`}
                      >
                        {trip.kategori}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          trip.status === 'Disetujui'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {trip.status}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900 leading-snug">{trip.judul}</p>
                    <p className="text-[11px] text-slate-500 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#811317] shrink-0" />
                      <span className="truncate">{trip.tujuan}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 flex items-start gap-1">
                      <Users className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{pesertaList.join(', ')}</span>
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
