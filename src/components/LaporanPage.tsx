'use client';

import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileCheck2,
  Loader2,
  Printer,
  Save,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { formatTanggalIndo, parseDaftarPeserta } from '@/lib/perdana';
import { MAX_FOTO_LAPORAN, MIN_FOTO_LAPORAN, fotoLaporanIds } from '@/lib/foto-laporan';
import { uploadDocumentSafe } from '@/lib/upload';
import type { LaporanItem, PembayaranItem, PengajuanItem } from '@/lib/types';

const FOTO_KOSONG: (File | null)[] = Array(MAX_FOTO_LAPORAN).fill(null);

interface Props {
  laporan: LaporanItem[];
  pengajuan: PengajuanItem[];
  pembayaran: PembayaranItem[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onPrintLaporan: (item: LaporanItem) => void;
}

export default function LaporanPage({
  laporan,
  pengajuan,
  pembayaran,
  onRefresh,
  onToast,
  onPrintLaporan,
}: Props) {
  const [tab, setTab] = useState<'daftar' | 'buat'>('daftar');
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [deskripsi, setDeskripsi] = useState('');
  const [fileFoto, setFileFoto] = useState<(File | null)[]>(FOTO_KOSONG);
  const [fileHotel, setFileHotel] = useState<File | null>(null);
  const [fileBensin, setFileBensin] = useState<File | null>(null);
  const [fileLain, setFileLain] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadTargetLaporanId, setUploadTargetLaporanId] = useState<number | null>(null);
  const [uploadingTtd, setUploadingTtd] = useState(false);

  // Kode pengajuan yang sudah masuk ke proses Pembayaran (selain Ditolak)
  const paidPengajuanCodes = useMemo(
    () =>
      new Set(
        pembayaran
          .filter((m) => m.status !== 'Ditolak')
          .map((m) => m.kodePengajuan.trim())
      ),
    [pembayaran]
  );

  // Histori laporan selalu tetap tersimpan & tampil lengkap (tapi 1 perjalanan hanya boleh buat laporan 1x)
  const visibleLaporan = laporan;

  const kodeDibatalkan = useMemo(
    () => new Set(pengajuan.filter((p) => p.status === 'Dibatalkan').map((p) => p.kodePengajuan)),
    [pengajuan]
  );

  // Pengajuan yang sudah memiliki laporan
  const reportedCodes = useMemo(() => {
    const set = new Set<string>();
    for (const l of laporan) {
      l.pengajuanIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((c) => set.add(c));
    }
    return set;
  }, [laporan]);

  // Hanya tampilkan perjalanan disetujui yang belum dilaporkan & belum masuk Pembayaran
  const approvedTrips = useMemo(
    () =>
      pengajuan.filter(
        (p) =>
          p.status === 'Disetujui' &&
          !paidPengajuanCodes.has(p.kodePengajuan) &&
          !reportedCodes.has(p.kodePengajuan)
      ),
    [pengajuan, paidPengajuanCodes, reportedCodes]
  );

  const selectedTrips = useMemo(
    () => approvedTrips.filter((p) => selectedCodes.includes(p.kodePengajuan)),
    [approvedTrips, selectedCodes]
  );

  function toggleTrip(kode: string) {
    setSelectedCodes((prev) => {
      if (prev.includes(kode)) return prev.filter((c) => c !== kode);
      if (prev.length >= 2) {
        onToast('Maksimal 2 perjalanan dinas yang dapat digabungkan dalam 1 laporan.', 'error');
        return prev;
      }
      return [...prev, kode];
    });
  }

  function handleExpandDescription() {
    if (selectedTrips.length === 0) return;
    const judulList = [...new Set(selectedTrips.map((t) => t.judul.trim()).filter(Boolean))].join(' dan ');
    const tujuanList = [...new Set(selectedTrips.map((t) => t.tujuan.trim()).filter(Boolean))].join(' serta ');
    const baseNote = deskripsi.trim();

    const template = [
      `I. PENDAHULUAN`,
      `Sebagai tindak lanjut atas penugasan resmi Komisi Pemilihan Umum Kabupaten Sukabumi, telah dilaksanakan kegiatan perjalanan dinas dalam rangka ${judulList} bertempat di ${tujuanList}. Pelaksanaan kegiatan ini bertujuan untuk memastikan sinkronisasi kebijakan, tertib administrasi, serta penguatan koordinasi kelembagaan sesuai ketentuan peraturan perundang-undangan yang berlaku.`,
      ``,
      `II. PELAKSANAAN & POKOK-POKOK KEGIATAN`,
      baseNote
        ? baseNote
        : `Selama kegiatan berlangsung, delegasi KPU Kabupaten Sukabumi mengikuti seluruh sesi pemaparan materi, diskusi teknis, serta koordinasi lintas satuan kerja. Pembahasan difokuskan pada evaluasi capaian program, pemenuhan standar operasional prosedur, serta mitigasi kendala administratif maupun teknis di lapangan.`,
      ``,
      `III. HASIL YANG DICAPAI & TINDAK LANJUT`,
      `1. Diperoleh keselarasan pemahaman terhadap pedoman teknis terbaru serta jadwal tindak lanjut di tingkat satuan kerja KPU Kabupaten Sukabumi.`,
      `2. Terinventarisasinya dokumen pendukung, bahan evaluasi, dan rekomendasi operasional untuk segera ditindaklanjuti bersama subbagian terkait.`,
      `3. Seluruh rangkaian kegiatan berjalan tertib, lancar, dan akuntabel sebagaimana dibuktikan pada lampiran dokumentasi kegiatan.`,
      ``,
      `IV. PENUTUP`,
      `Demikian laporan perjalanan dinas ini disusun sebagai bentuk pertanggungjawaban pelaksanaan tugas dan bahan pertimbangan pimpinan lebih lanjut.`,
    ].join('\n');

    setDeskripsi(template);
    onToast('Kerangka deskripsi formal laporan dinas berhasil disusun.');
  }

  function pilihFoto(slot: number, file: File | null) {
    if (file && !/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      onToast('Foto kegiatan harus berupa JPG, PNG, atau WEBP.', 'error');
      return;
    }
    const sudahDipilih =
      file &&
      fileFoto.some(
        (f, i) =>
          i !== slot && f?.name === file.name && f.size === file.size && f.lastModified === file.lastModified
      );
    if (sudahDipilih) {
      onToast('Foto ini sudah dipilih. Pilih foto yang berbeda.', 'error');
      return;
    }
    setFileFoto((prev) => prev.map((f, i) => (i === slot ? file : f)));
  }

  async function uploadDoc(file: File, category: string): Promise<{ id: number; fileName: string }> {
    return uploadDocumentSafe(file, category);
  }

  async function handleSubmitLaporan(e: React.FormEvent) {
    e.preventDefault();
    if (selectedTrips.length === 0) {
      onToast('Pilih minimal 1 perjalanan dinas.', 'error');
      return;
    }
    const fotoDipilih = fileFoto.filter((f): f is File => f !== null);
    if (fotoDipilih.length < MIN_FOTO_LAPORAN) {
      onToast(`Unggah minimal ${MIN_FOTO_LAPORAN} foto kegiatan.`, 'error');
      return;
    }

    setSubmitting(true);
    try {
      const fotoDocIds: number[] = [];
      for (const file of fotoDipilih) fotoDocIds.push((await uploadDoc(file, 'DOKUMENTASI')).id);
      const hotel = fileHotel ? await uploadDoc(fileHotel, 'HOTEL') : null;
      const bensin = fileBensin ? await uploadDoc(fileBensin, 'BENSIN') : null;
      const lain = fileLain ? await uploadDoc(fileLain, 'LAINNYA') : null;

      const res = await fetch('/api/laporan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          pengajuanIds: selectedCodes,
          judulGabungan: [...new Set(selectedTrips.map((t) => t.judul.trim()).filter(Boolean))].join(' & '),
          deskripsi,
          fotoDocIds,
          hotelDocId: hotel?.id || null,
          hotelFileName: hotel?.fileName || '',
          bensinDocId: bensin?.id || null,
          bensinFileName: bensin?.fileName || '',
          lainDocId: lain?.id || null,
          lainFileName: lain?.fileName || '',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal menyimpan laporan.', 'error');
        return;
      }

      onToast(json.message);
      setSelectedCodes([]);
      setDeskripsi('');
      setFileFoto(FOTO_KOSONG);
      setFileHotel(null);
      setFileBensin(null);
      setFileLain(null);
      setStep(1);
      await onRefresh();
      setTab('daftar');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan laporan.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function triggerUploadScanTtd(laporanId: number) {
    setUploadTargetLaporanId(laporanId);
    scanInputRef.current?.click();
  }

  async function handleFileScanChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !uploadTargetLaporanId) return;

    setUploadingTtd(true);
    try {
      const uploaded = await uploadDoc(file, 'SCAN_TTD');
      const res = await fetch('/api/laporan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'uploadTtd',
          id: uploadTargetLaporanId,
          finalTtdDocId: uploaded.id,
          finalTtdFileName: uploaded.fileName,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal mengunggah scan TTD basah.', 'error');
        return;
      }
      onToast(json.message);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengunggah berkas TTD.', 'error');
    } finally {
      setUploadingTtd(false);
      setUploadTargetLaporanId(null);
    }
  }

  return (
    <div className="fade-in w-full max-w-6xl mx-auto pb-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Laporan Perjalanan</h2>
        <div className="bg-white p-1 rounded-xl border border-slate-200/80 shadow-sm inline-flex w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setTab('daftar')}
            className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm transition-all ${
              tab === 'daftar' ? 'font-semibold bg-[#811317] text-white shadow-sm' : 'font-medium text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar Laporan ({visibleLaporan.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('buat')}
            className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm transition-all ${
              tab === 'buat' ? 'font-semibold bg-[#811317] text-white shadow-sm' : 'font-medium text-slate-600 hover:text-slate-900'
            }`}
          >
            Buat Laporan
          </button>
        </div>
      </div>

      {tab === 'daftar' ? (
        <div className="space-y-4">
          {visibleLaporan.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-slate-400">
              <ClipboardList className="w-10 h-10 mx-auto mb-3 opacity-40" />
              <p className="text-sm font-semibold text-slate-600">Tidak ada laporan perjalanan aktif.</p>
            </div>
          ) : (
            visibleLaporan.map((l) => {
              const selesai = l.status.includes('Selesai');
              const linkedCodes = l.pengajuanIds
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
              const sudahMasukPembayaran =
                linkedCodes.length > 0 && linkedCodes.every((c) => paidPengajuanCodes.has(c));
              const kodeBatal = linkedCodes.filter((c) => kodeDibatalkan.has(c));
              const semuaBatal = kodeBatal.length > 0 && kodeBatal.length === linkedCodes.length;
              return (
                <div
                  key={l.id}
                  className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 overflow-hidden"
                >
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700">
                        {l.kodeLaporan}
                      </span>
                      <span className="text-xs font-mono px-2.5 py-0.5 rounded-md bg-red-50 text-[#811317] font-semibold">
                        {l.pengajuanIds}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                          selesai
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {l.status}
                      </span>
                      {kodeBatal.length > 0 && (
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300">
                          ST Dibatalkan{semuaBatal ? '' : `: ${kodeBatal.join(', ')}`}
                        </span>
                      )}
                      {sudahMasukPembayaran && (
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          Masuk Pembayaran
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 break-words [overflow-wrap:anywhere]">
                      {l.judulGabungan}
                    </h3>
                    <p className="text-sm text-slate-500 line-clamp-2 break-words [overflow-wrap:anywhere]">
                      {l.deskripsi}
                    </p>
                    <div className="flex flex-wrap gap-3 pt-1">
                      {fotoLaporanIds(l).map((id, idx, semua) => (
                        <a
                          key={id}
                          href={`/api/documents/${id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Foto Kegiatan{semua.length > 1 ? ` ${idx + 1}` : ''}
                        </a>
                      ))}
                      {l.hotelDocId && (
                        <a
                          href={`/api/documents/${l.hotelDocId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Bukti Hotel
                        </a>
                      )}
                      {l.bensinDocId && (
                        <a
                          href={`/api/documents/${l.bensinDocId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Bukti Transport
                        </a>
                      )}
                      {l.lainDocId && (
                        <a
                          href={`/api/documents/${l.lainDocId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Bukti Lainnya
                        </a>
                      )}
                      {l.finalTtdDocId && (
                        <a
                          href={`/api/documents/${l.finalTtdDocId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" /> Scan TTD Basah
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
                    <button
                      type="button"
                      onClick={() => onPrintLaporan(l)}
                      className="flex-1 md:flex-none justify-center px-3.5 py-2.5 md:py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Printer className="w-3.5 h-3.5" /> Cetak Draft
                    </button>
                    {!selesai && !semuaBatal && (
                      <button
                        type="button"
                        disabled={uploadingTtd}
                        onClick={() => triggerUploadScanTtd(l.id)}
                        className="flex-1 md:flex-none justify-center px-3.5 py-2.5 md:py-2 rounded-xl bg-[#811317] hover:bg-[#681014] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
                      >
                        {uploadingTtd && uploadTargetLaporanId === l.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>
                          Upload Scan TTD<span className="hidden sm:inline"> Basah</span>
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="max-w-3xl mx-auto">
          {step === 1 ? (
            <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-slate-100 space-y-5">
              <div>
                <h3 className="font-bold text-slate-800">Pilih Pengajuan (1 atau 2 ST)</h3>
              </div>

              {selectedTrips.length === 2 && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
                  <span>
                    <strong>Mode Gabungan 2 ST Aktif:</strong>{' '}
                    {selectedTrips.map((t) => `${t.kategori} (${t.nomorSt || t.kodePengajuan})`).join(' + ')}
                  </span>
                  <span className="font-bold whitespace-nowrap">
                    {
                      new Set(selectedTrips.flatMap((t) => parseDaftarPeserta(t.peserta))).size
                    }{' '}
                    Peserta (Semua TTD)
                  </span>
                </div>
              )}

              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {approvedTrips.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 border border-dashed rounded-xl">
                    Belum ada pengajuan perjalanan dinas yang berstatus Disetujui.
                  </div>
                ) : (
                  approvedTrips.map((p) => {
                    const checked = selectedCodes.includes(p.kodePengajuan);
                    const jumlahPeserta = parseDaftarPeserta(p.peserta).length;
                    return (
                      <label
                        key={p.id}
                        className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                          checked
                            ? 'border-[#811317] bg-[#FDE8E8]/60'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTrip(p.kodePengajuan)}
                          className="mt-1 w-4 h-4 accent-[#811317] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-red-50 text-[#811317]">
                              {p.kategori}
                            </span>
                            <span className="text-[11px] font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                              {p.nomorSt || p.kodePengajuan}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              • {jumlahPeserta} Peserta
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-900">{p.judul}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {p.tujuan} • {formatTanggalIndo(p.tglBerangkat)}
                          </p>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>

              <button
                type="button"
                disabled={selectedCodes.length === 0}
                onClick={() => setStep(2)}
                className="w-full bg-[#811317] hover:bg-[#681014] text-white font-bold py-3.5 rounded-xl text-sm shadow-md disabled:opacity-50"
              >
                Lanjutkan Mengisi Form ({selectedCodes.length} Terpilih)
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="bg-red-50 p-5 rounded-2xl border border-red-100 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#811317]">
                    Pengajuan Terpilih: {selectedTrips.length} perjalanan dinas
                  </h3>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs text-red-700 font-semibold hover:underline"
                  >
                    ← Ubah pilihan
                  </button>
                </div>
                <div className="bg-white p-3.5 rounded-xl space-y-1.5 text-xs">
                  {selectedTrips.map((t) => (
                    <div key={t.id} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-bold text-slate-800">{t.judul}</span>
                      <span className="text-slate-400">({t.nomorSt || t.kodePengajuan})</span>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleSubmitLaporan}
                className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-slate-100 space-y-5"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <label className="text-xs font-bold text-slate-700">
                      Deskripsi Hasil Kegiatan <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleExpandDescription}
                      className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Susun Format Laporan Resmi
                    </button>
                  </div>
                  <textarea
                    required
                    rows={8}
                    value={deskripsi}
                    onChange={(e) => setDeskripsi(e.target.value)}
                    placeholder="Uraikan hasil kegiatan..."
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#881C1F]"
                  />
                </div>

                <div>
                  <p className="text-xs font-bold text-slate-700 mb-2">
                    Foto Kegiatan <span className="text-red-500">*</span>{' '}
                    <span className="font-normal text-slate-500">
                      (minimal {MIN_FOTO_LAPORAN}, maksimal {MAX_FOTO_LAPORAN})
                    </span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {fileFoto.map((file, slot) => {
                      const wajib = slot < MIN_FOTO_LAPORAN;
                      return (
                        <div key={slot} className="relative min-w-0">
                          <label
                            className={`block h-full rounded-xl p-4 text-center cursor-pointer ${
                              wajib
                                ? 'border-2 border-dashed border-red-200 hover:bg-red-50/40'
                                : 'border border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp"
                              className="hidden"
                              onChange={(e) => {
                                const dipilih = e.target.files?.[0];
                                e.target.value = '';
                                if (dipilih) pilihFoto(slot, dipilih);
                              }}
                            />
                            <Upload className={`w-5 h-5 mx-auto mb-1 ${wajib ? 'text-[#811317]' : 'text-slate-400'}`} />
                            <p className="text-xs font-bold text-slate-700">
                              Foto {slot + 1} {wajib ? '*' : '(opsional)'}
                            </p>
                            {file && <p className="text-[11px] text-slate-500 truncate mt-0.5">{file.name}</p>}
                          </label>
                          {file && (
                            <button
                              type="button"
                              onClick={() => pilihFoto(slot, null)}
                              aria-label={`Hapus foto ${slot + 1}`}
                              className="absolute top-1.5 right-1.5 p-1.5 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block border border-slate-200 rounded-xl p-4 text-center hover:bg-slate-50 cursor-pointer">
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf"
                      className="hidden"
                      onChange={(e) => setFileHotel(e.target.files?.[0] || null)}
                    />
                    <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1" />
                    <p className="text-xs font-semibold text-slate-700">Bukti Hotel</p>
                    {fileHotel && <p className="text-[11px] text-slate-500 truncate mt-0.5">{fileHotel.name}</p>}
                  </label>

                  <label className="block border border-slate-200 rounded-xl p-4 text-center hover:bg-slate-50 cursor-pointer">
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf"
                      className="hidden"
                      onChange={(e) => setFileBensin(e.target.files?.[0] || null)}
                    />
                    <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1" />
                    <p className="text-xs font-semibold text-slate-700">Bukti Transport</p>
                    {fileBensin && <p className="text-[11px] text-slate-500 truncate mt-0.5">{fileBensin.name}</p>}
                  </label>

                  <label className="block border border-slate-200 rounded-xl p-4 text-center hover:bg-slate-50 cursor-pointer">
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf"
                      className="hidden"
                      onChange={(e) => setFileLain(e.target.files?.[0] || null)}
                    />
                    <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1" />
                    <p className="text-xs font-semibold text-slate-700">Bukti Lainnya</p>
                    {fileLain && <p className="text-[11px] text-slate-500 truncate mt-0.5">{fileLain.name}</p>}
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-[#811317] hover:bg-[#681014] text-white py-3.5 rounded-xl text-sm font-bold shadow-lg flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{submitting ? 'Menyimpan Laporan...' : 'Simpan Laporan Perjalanan'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      <input
        ref={scanInputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png"
        className="hidden"
        onChange={handleFileScanChange}
      />
    </div>
  );
}
