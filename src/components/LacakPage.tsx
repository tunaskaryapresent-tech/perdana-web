'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, MapPin, Search, XCircle } from 'lucide-react';
import { formatRupiah, formatTanggalIndo, isPengajuanBerlaku } from '@/lib/perdana';
import type { LaporanItem, PembayaranItem, PengajuanItem } from '@/lib/types';

interface Props {
  pengajuan: PengajuanItem[];
  laporan: LaporanItem[];
  pembayaran: PembayaranItem[];
}

export default function LacakPage({ pengajuan, laporan, pembayaran }: Props) {
  const [selectedKode, setSelectedKode] = useState(pengajuan[0]?.kodePengajuan || '');

  const activeTrip = useMemo(
    () => pengajuan.find((p) => p.kodePengajuan === selectedKode) || null,
    [pengajuan, selectedKode]
  );

  const relLaporan = useMemo(() => {
    if (!activeTrip) return null;
    return (
      laporan.find((l) =>
        l.pengajuanIds
          .split(',')
          .map((s) => s.trim())
          .includes(activeTrip.kodePengajuan)
      ) || null
    );
  }, [activeTrip, laporan]);

  const relPembayaran = useMemo(() => {
    if (!activeTrip) return null;
    return pembayaran.find((m) => m.kodePengajuan === activeTrip.kodePengajuan) || null;
  }, [activeTrip, pembayaran]);

  const milestones = useMemo(() => {
    if (!activeTrip) return [];

    const pjnState =
      activeTrip.status === 'Disetujui'
        ? 'done'
        : !isPengajuanBerlaku(activeTrip.status)
          ? 'rejected'
          : 'active';

    const lprState = !relLaporan
      ? activeTrip.status === 'Disetujui'
        ? 'active'
        : 'pending'
      : relLaporan.status.includes('Selesai')
        ? 'done'
        : 'active';

    const pmbState = !relPembayaran
      ? relLaporan?.status.includes('Selesai') && activeTrip.status === 'Disetujui'
        ? 'active'
        : 'pending'
      : relPembayaran.status === 'Disetujui'
        ? 'done'
        : relPembayaran.status === 'Ditolak'
          ? 'rejected'
          : 'active';

    return [
      {
        title: '1. Usulan Perjalanan Dinas Diajukan',
        desc: `Diajukan oleh ${activeTrip.createdBy || 'Pegawai'} • Jadwal: ${formatTanggalIndo(
          activeTrip.tglBerangkat
        )} s.d. ${formatTanggalIndo(activeTrip.tglKembali)}`,
        status: 'Tercatat',
        state: 'done' as const,
      },
      {
        title: '2. Persetujuan & Penerbitan ST / SPPD',
        desc:
          activeTrip.status === 'Disetujui'
            ? `Disetujui oleh ${activeTrip.approvedBy || 'Pimpinan'} • No. ST: ${activeTrip.nomorSt}`
            : activeTrip.status === 'Ditolak'
              ? `Pengajuan ditolak oleh ${activeTrip.approvedBy || 'Pimpinan'}${
                  activeTrip.catatanPenolakan ? ` — Alasan: ${activeTrip.catatanPenolakan}` : ''
                }`
              : activeTrip.status === 'Dibatalkan'
                ? `ST ${activeTrip.nomorSt} dibatalkan oleh ${activeTrip.dibatalkanOleh} — Alasan: ${activeTrip.alasanPembatalan}`
                : `Sedang ${activeTrip.status}`,
        status: activeTrip.status,
        state: pjnState,
      },
      {
        title: '3. Laporan Perjalanan Dinas & TTD Basah',
        desc: relLaporan
          ? `${relLaporan.kodeLaporan} — ${relLaporan.status}`
          : 'Belum ada laporan perjalanan dinas yang diunggah.',
        status: relLaporan ? relLaporan.status : 'Belum Dibuat',
        state: lprState,
      },
      {
        title: '4. Pembayaran RPD & Kuitansi (PMK SBM)',
        desc: relPembayaran
          ? `${relPembayaran.kodePembayaran} • ${relPembayaran.sumberDana} (MAK ${relPembayaran.akunBelanja}) • Total ${formatRupiah(
              relPembayaran.totalKeseluruhan
            )}${
              relPembayaran.status === 'Ditolak' && relPembayaran.catatanPenolakan
                ? ` — Alasan PPK: ${relPembayaran.catatanPenolakan}`
                : ''
            }`
          : activeTrip.status === 'Dibatalkan'
            ? 'Tidak ada pembayaran karena Surat Tugas dibatalkan.'
            : 'Menunggu penyelesaian Laporan TTD Basah untuk pengajuan pembayaran.',
        status: relPembayaran
          ? relPembayaran.status
          : activeTrip.status === 'Dibatalkan'
            ? 'Tidak Diajukan'
            : 'Menunggu Pengajuan',
        state: pmbState,
      },
    ];
  }, [activeTrip, relLaporan, relPembayaran]);

  return (
    <div className="fade-in w-full max-w-6xl mx-auto pb-10 space-y-6">
      <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Lacak Pengajuan</h2>

      <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
        <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="lacak-pengajuan">
          Pilih perjalanan dinas
        </label>
        <div>
          <select
            id="lacak-pengajuan"
            value={selectedKode}
            onChange={(e) => setSelectedKode(e.target.value)}
            className="w-full min-w-0 px-4 py-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#881C1F]"
          >
            {pengajuan.length === 0 ? (
              <option value="">Belum ada pengajuan</option>
            ) : (
              pengajuan.map((p) => (
                <option key={p.kodePengajuan} value={p.kodePengajuan}>
                  {p.kodePengajuan} — {p.judul} ({p.status})
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {activeTrip ? (
        <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="mb-6 pb-5 border-b border-slate-100 min-w-0">
            <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded bg-red-50 text-[#811317]">
              {activeTrip.kodePengajuan}
            </span>
            <h3 className="text-lg font-bold text-slate-900 mt-2 break-words [overflow-wrap:anywhere]">
              {activeTrip.judul}
            </h3>
            <p className="text-xs text-slate-500 mt-1 flex items-start gap-1.5 break-words [overflow-wrap:anywhere]">
              <MapPin className="w-3.5 h-3.5 text-[#811317] shrink-0 mt-0.5" />
              <span className="min-w-0">{activeTrip.tujuan}</span>
            </p>
          </div>

          <div>
            {milestones.map((m, idx) => {
              const iconBg =
                m.state === 'done'
                  ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                  : m.state === 'rejected'
                    ? 'bg-red-100 text-red-700 border-red-200'
                    : m.state === 'active'
                      ? 'bg-amber-100 text-amber-700 border-amber-200'
                      : 'bg-slate-100 text-slate-400 border-slate-200';
              return (
                <div key={idx} className="relative flex items-start gap-3 sm:gap-4 pb-5 last:pb-0">
                  {idx < milestones.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-5 -ml-px top-10 bottom-0 w-0.5 ${
                        m.state === 'done' ? 'bg-emerald-200' : 'bg-slate-200'
                      }`}
                    />
                  )}
                  <div
                    className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${iconBg}`}
                  >
                    {m.state === 'done' ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : m.state === 'rejected' ? (
                      <XCircle className="w-5 h-5" />
                    ) : (
                      <Clock className="w-5 h-5" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 bg-slate-50/70 p-4 rounded-xl border border-slate-100">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900">{m.title}</h4>
                      <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${iconBg}`}>
                        {m.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 break-words [overflow-wrap:anywhere]">{m.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-white p-12 rounded-2xl border border-slate-100 text-center text-slate-400">
          <Search className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm font-semibold text-slate-500">Pilih perjalanan dinas untuk melihat linimasa.</p>
        </div>
      )}
    </div>
  );
}
