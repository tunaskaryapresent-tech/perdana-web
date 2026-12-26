import Link from 'next/link';
import { CheckCircle2, Clock, MapPin, ShieldCheck, Users, XCircle } from 'lucide-react';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import {
  cariUserDiList,
  formatLamaHari,
  formatTanggalIndo,
  normalizeRoleName,
  parseDaftarPeserta,
  resolveSignatory,
  sortPesertaByHierarki,
  tanggalWib,
} from '@/lib/perdana';

export const dynamic = 'force-dynamic';

export default async function VerifikasiDokumenPage({
  params,
}: {
  params: Promise<{ kode: string }>;
}) {
  const { kode } = await params;
  const session = await getSessionUser();
  const cleanKode = decodeURIComponent(kode || '').trim().toUpperCase();

  const trip = await prisma.pengajuan.findFirst({
    where: {
      OR: [
        { kodePengajuan: { equals: cleanKode, mode: 'insensitive' } },
        { nomorSt: { equals: decodeURIComponent(kode || '').trim(), mode: 'insensitive' } },
      ],
    },
  });

  if (!trip) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-lg p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <XCircle className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Dokumen Tidak Ditemukan</h1>
          <p className="text-sm text-slate-600">
            Kode dokumen <span className="font-mono font-bold text-slate-800">{cleanKode || '-'}</span>{' '}
            tidak terdaftar pada sistem PERDANA KPU Kabupaten Sukabumi.
          </p>
          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#811317] hover:bg-[#681014] text-white text-sm font-semibold"
            >
              Buka Aplikasi PERDANA
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const [usersRaw, laporanList, pembayaranMatch] = await Promise.all([
    prisma.user.findMany({ where: { statusData: 'ACTIVE' } }),
    prisma.laporan.findMany({
      where: { pengajuanIds: { contains: trip.kodePengajuan } },
      orderBy: { id: 'desc' },
    }),
    prisma.pembayaran.findFirst({
      where: { kodePengajuan: trip.kodePengajuan, status: { not: 'Ditolak' } },
      orderBy: { id: 'desc' },
    }),
  ]);

  const mappedUsers = usersRaw.map((u) => ({
    id: u.id,
    kodeUser: u.kodeUser,
    namaBelakang: u.namaBelakang,
    namaLengkap: u.namaLengkap,
    gigit: u.gigit,
    jabatan: u.jabatan,
    tingkatJabatan: u.tingkatJabatan,
    golongan: u.golongan,
    statusKepegawaian: u.statusKepegawaian,
    subbagian: u.subbagian,
    email: u.email,
    telepon: u.telepon,
    peranSistem: normalizeRoleName(u.peranSistem),
    isKomisaris: u.isKomisaris,
  }));

  const pesertaSorted = sortPesertaByHierarki(parseDaftarPeserta(trip.peserta, mappedUsers), mappedUsers);
  const ttd = resolveSignatory(trip.kategori, mappedUsers, pesertaSorted);
  const laporanTerkait = laporanList.find((l) =>
    l.pengajuanIds
      .split(',')
      .map((s) => s.trim())
      .includes(trip.kodePengajuan)
  );

  const isApproved = trip.status === 'Disetujui';
  const isRejected = trip.status === 'Ditolak';
  const isCancelled = trip.status === 'Dibatalkan';

  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4">
      <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
        {/* Header Resmi */}
        <div className="bg-gradient-to-br from-[#811317] to-[#4a0407] px-6 py-6 text-white flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo/kpu-logo.jpg"
            alt="Logo KPU"
            className="w-12 h-14 object-contain bg-white rounded-xl p-1 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-widest text-red-200">
              Sistem Verifikasi Dokumen Resmi
            </div>
            <h1 className="text-lg sm:text-xl font-bold leading-tight mt-0.5">
              PERDANA — KPU Kabupaten Sukabumi
            </h1>
            <p className="text-xs text-white/80 mt-0.5">
              Jl. Letkol Eddie Soekardi, Babakan, Kec. Cisaat, Kab. Sukabumi
            </p>
          </div>
        </div>

        {/* Status Banner */}
        <div className="px-6 pt-6">
          <div
            className={`rounded-2xl p-4 border flex items-center gap-3 ${
              isApproved
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : isRejected || isCancelled
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {isApproved ? (
              <ShieldCheck className="w-7 h-7 text-emerald-600 shrink-0" />
            ) : isRejected || isCancelled ? (
              <XCircle className="w-7 h-7 text-red-600 shrink-0" />
            ) : (
              <Clock className="w-7 h-7 text-amber-600 shrink-0" />
            )}
            <div>
              <p className="text-sm font-bold">
                {isApproved
                  ? 'DOKUMEN SAH & TERVERIFIKASI'
                  : isRejected
                    ? 'PENGAJUAN DITOLAK'
                    : isCancelled
                      ? 'SURAT TUGAS DIBATALKAN'
                    : `STATUS: ${trip.status.toUpperCase()}`}
              </p>
              <p className="text-xs opacity-85 mt-0.5">
                {isApproved
                  ? `Surat Tugas & SPD ini tercatat resmi dalam basis data PERDANA KPU Kabupaten Sukabumi.`
                  : isCancelled
                    ? `Surat Tugas & SPD ini tidak berlaku lagi${
                        trip.dibatalkanAt ? ` sejak ${formatTanggalIndo(tanggalWib(trip.dibatalkanAt))}` : ''
                      }.`
                    : 'Pengajuan perjalanan dinas ini belum berstatus disetujui.'}
              </p>
              {isCancelled && session && (
                <p className="text-xs opacity-85 mt-0.5 break-words">
                  Dibatalkan oleh {trip.dibatalkanOleh}. Alasan: {trip.alasanPembatalan}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Detail Dokumen */}
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <span className="text-slate-500 block mb-0.5">Nomor Surat Tugas (ST)</span>
              <span className="font-mono font-bold text-[#811317] text-sm">{trip.nomorSt || '-'}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <span className="text-slate-500 block mb-0.5">Kode Pengajuan / Kategori</span>
              <span className="font-bold text-slate-900 text-sm">
                {trip.kodePengajuan} • {trip.kategori}
              </span>
            </div>
          </div>

          {!session && (
            <p className="text-xs text-slate-600">
              Rincian kegiatan dan pelaksana hanya ditampilkan setelah masuk ke PERDANA.
            </p>
          )}

          {session && (
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Kegiatan</p>
              <p className="font-bold text-slate-900 mt-0.5">{trip.judul}</p>
              {trip.deskripsi && (
                <p className="text-xs text-slate-600 mt-1 leading-relaxed text-justify">{trip.deskripsi}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#811317]" /> Daerah Tujuan
                </p>
                <p className="text-xs font-bold text-slate-900 mt-0.5">{trip.tujuan}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-[11px] text-slate-500">Waktu Pelaksanaan</p>
                <p className="text-xs font-bold text-slate-900 mt-0.5">
                  {formatTanggalIndo(trip.tglBerangkat)} s.d. {formatTanggalIndo(trip.tglKembali)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {formatLamaHari(trip.tglBerangkat, trip.tglKembali)} • {trip.transportasi}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
              <p className="text-[11px] text-slate-500">Pejabat Penandatangan Surat Tugas</p>
              <p className="text-xs font-bold text-slate-900 mt-0.5">
                {ttd.namaTtd} ({ttd.jabatanTtd} KPU Kabupaten Sukabumi)
              </p>
              {ttd.barisNip && <p className="text-[11px] text-slate-500">{ttd.barisNip}</p>}
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                <Users className="w-3.5 h-3.5 text-[#811317]" /> Daftar Pelaksana Tugas ({pesertaSorted.length} Orang)
              </p>
              <div className="space-y-1.5">
                {pesertaSorted.map((nama, idx) => {
                  const u = cariUserDiList(nama, mappedUsers);
                  return (
                    <div
                      key={idx}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                    >
                      <span className="w-6 h-6 rounded-lg bg-[#811317] text-white font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{u?.namaLengkap || nama}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {u?.jabatan || '-'}
                          {u?.golongan && u.golongan !== '-' ? ` • ${u.golongan}` : ''}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Status Laporan & Pembayaran */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
              <div className="flex items-center gap-2 text-slate-700">
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    laporanTerkait?.status.includes('Selesai') ? 'text-emerald-600' : 'text-slate-300'
                  }`}
                />
                <span>
                  Laporan Perjalanan:{' '}
                  <strong>{laporanTerkait ? laporanTerkait.status : 'Belum diunggah'}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    pembayaranMatch?.status === 'Disetujui' ? 'text-emerald-600' : 'text-slate-300'
                  }`}
                />
                <span>
                  Pembayaran:{' '}
                  <strong>{pembayaranMatch ? pembayaranMatch.status : 'Belum diajukan'}</strong>
                </span>
              </div>
            </div>
          </div>
          )}

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Diterbitkan secara elektronik melalui PERDANA</span>
            <Link href="/" className="font-semibold text-[#811317] hover:underline">
              Masuk ke Aplikasi →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
