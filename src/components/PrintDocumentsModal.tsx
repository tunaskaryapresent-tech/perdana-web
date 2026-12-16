'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Printer, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  cariUserDiList,
  formatRupiah,
  formatTanggalIndo,
  formatTanggalSingkat,
  hitungBobotHierarkiPegawai,
  hitungLamaHari,
  isKomisionerUser,
  parseDaftarPeserta,
  resolveSignatory,
  sortPesertaByHierarki,
  terbilang,
} from '@/lib/perdana';
import type { BpkRow, SpipPrintRequestData } from '@/lib/excel';
import type {
  LaporanItem,
  PegawaiItem,
  PembayaranItem,
  PengajuanItem,
  SatkerConfig,
} from '@/lib/types';

export type PrintRequest =
  | { type: 'st' | 'sppd'; pengajuan: PengajuanItem }
  | { type: 'laporan'; laporan: LaporanItem }
  | { type: 'rpd' | 'kuitansi' | 'bundel'; pembayaran: PembayaranItem }
  | { type: 'spip'; data: SpipPrintRequestData }
  | { type: 'bpk'; rows: BpkRow[]; periodeLabel: string };

interface Props {
  request: PrintRequest | null;
  satker: SatkerConfig;
  pegawai: PegawaiItem[];
  allPengajuan: PengajuanItem[];
  allLaporan?: LaporanItem[];
  allPembayaran?: PembayaranItem[];
  onClose: () => void;
}

/**
 * Kop Surat Resmi KPU Kabupaten Sukabumi sesuai KOP_SURAT_KPU.pdf
 * Digunakan pada Surat Tugas (ST) ukuran F4 (215 × 330 mm).
 */
function KopSuratResmiST({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`text-center ${compact ? 'mb-3.5' : 'mb-5'}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo/kpu-logo.jpg"
        alt="Logo Komisi Pemilihan Umum"
        className={`${compact ? 'w-[54px] h-[61px] mb-1.5' : 'w-[62px] h-[70px] mb-2'} mx-auto object-contain`}
      />
      <div
        className={`font-spd ${
          compact ? 'text-[11.5pt]' : 'text-[12.5pt]'
        } leading-[1.24] tracking-[0.02em] font-normal text-black uppercase`}
      >
        <div>KOMISI PEMILIHAN UMUM</div>
        <div>KABUPATEN SUKABUMI</div>
      </div>
    </div>
  );
}

/**
 * Kop Surat Resmi KPU Kabupaten Sukabumi (Format Terlampir: Logo Kiri + Alamat Babakan Kec. Cisaat + Telp/Email + Garis Bawah).
 * Digunakan pada Laporan Perjalanan Dinas, Rekap PDF SPIP, dan Rekap PDF BPK.
 * (Kop ST, RPD, dan Kuitansi tetap menggunakan format khusus masing-masing yang sudah resmi.)
 */
function KopSuratInstansiResmi({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`border-b-[2px] border-black pb-1.5 font-spd text-black ${
        compact ? 'mb-3' : 'mb-4'
      }`}
    >
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo/kpu-logo.jpg"
          alt="Logo Komisi Pemilihan Umum"
          className={`${compact ? 'w-[58px] h-[65px]' : 'w-[66px] h-[74px]'} object-contain shrink-0`}
        />
        <div className="flex-1 text-center leading-[1.28] pr-6">
          <div
            className={`${
              compact ? 'text-[11.5pt]' : 'text-[12.5pt]'
            } font-normal uppercase tracking-[0.01em]`}
          >
            KOMISI PEMILIHAN UMUM
          </div>
          <div
            className={`${
              compact ? 'text-[11.5pt]' : 'text-[12.5pt]'
            } font-normal uppercase tracking-[0.01em]`}
          >
            KABUPATEN SUKABUMI
          </div>
          <div className={`${compact ? 'text-[8.8pt]' : 'text-[9.3pt]'} mt-0.5`}>
            Jl. Letkol Eddie Soekardi, Babakan, Kec. Cisaat, Kabupaten
          </div>
          <div className={`${compact ? 'text-[8.8pt]' : 'text-[9.3pt]'}`}>
            Sukabumi, Jawa Barat 43152
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between text-[8.5pt] mt-1 pl-[72px] pr-1">
        <span>Telp:0858-6363-7373</span>
        <span>E-mail:kab_sukabumi@kpu.go.id</span>
      </div>
    </div>
  );
}

/**
 * Pembungkus cerdas agar dokumen 1-halaman (ST, SPD Depan, SPD Belakang, RPD, Kuitansi,
 * serta Laporan pendek) TIDAK PERNAH memutus blok penandatangan ke halaman berikutnya.
 * Jika isi melebihi tinggi kertas cetak, skala disesuaikan halus secara proporsional
 * sehingga 100% muat pada 1 lembar utuh termasuk tanda tangan.
 */
function FitSinglePageSheet({
  sheetClassName,
  maxContentHeightMm,
  pageBreakAfter = false,
  onlyIfSlightlyOver = false,
  children,
}: {
  sheetClassName: string;
  maxContentHeightMm: number;
  pageBreakAfter?: boolean;
  onlyIfSlightlyOver?: boolean;
  children: ReactNode;
}) {
  const innerRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; boxHeightPx: number | null }>({
    scale: 1,
    boxHeightPx: null,
  });

  useLayoutEffect(() => {
    const inner = innerRef.current;
    if (!inner) return;

    const recalc = () => {
      const prevTransform = inner.style.transform;
      const prevWidth = inner.style.width;
      inner.style.transform = 'none';
      inner.style.width = '100%';

      const maxPx = maxContentHeightMm * (96 / 25.4);
      const naturalH = inner.scrollHeight;

      if (naturalH > maxPx && maxPx > 0) {
        if (onlyIfSlightlyOver && naturalH > maxPx * 1.18) {
          inner.style.transform = '';
          inner.style.width = '';
          setFit({ scale: 1, boxHeightPx: null });
          return;
        }
        const initialScale = Math.max(0.6, Math.floor((maxPx / naturalH) * 1000) / 1000);
        inner.style.width = `${(100 / initialScale).toFixed(3)}%`;
        const adjustedH = inner.scrollHeight;
        const finalScale =
          adjustedH * initialScale > maxPx
            ? Math.max(0.56, Math.floor((maxPx / adjustedH) * 1000) / 1000)
            : initialScale;
        const boxHeightPx = Math.min(Math.ceil(adjustedH * finalScale) + 2, Math.floor(maxPx));
        inner.style.transform = prevTransform;
        inner.style.width = prevWidth;
        setFit({ scale: finalScale, boxHeightPx });
      } else {
        inner.style.transform = prevTransform;
        inner.style.width = prevWidth;
        setFit({ scale: 1, boxHeightPx: null });
      }
    };

    recalc();
    const t1 = window.setTimeout(recalc, 160);
    const t2 = window.setTimeout(recalc, 550);
    window.addEventListener('beforeprint', recalc);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('beforeprint', recalc);
    };
  }, [maxContentHeightMm, onlyIfSlightlyOver, children]);

  return (
    <div className={`${sheetClassName} ${pageBreakAfter ? 'print-page-break' : ''}`}>
      <div
        style={
          fit.scale < 1 && fit.boxHeightPx
            ? {
                height: `${fit.boxHeightPx}px`,
                overflow: 'hidden',
                width: '100%',
              }
            : undefined
        }
      >
        <div
          ref={innerRef}
          style={
            fit.scale < 1
              ? {
                  transform: `scale(${fit.scale})`,
                  transformOrigin: 'top left',
                  width: `${(100 / fit.scale).toFixed(3)}%`,
                }
              : undefined
          }
        >
          {children}
        </div>
      </div>
    </div>
  );
}

export default function PrintDocumentsModal({
  request,
  satker,
  pegawai,
  allPengajuan,
  allLaporan = [],
  allPembayaran = [],
  onClose,
}: Props) {
  const [previewZoom, setPreviewZoom] = useState<number>(100);

  useEffect(() => {
    if (!request || typeof window === 'undefined') return;
    const vw = window.innerWidth;
    if (vw < 640) {
      const isLand =
        request.type === 'kuitansi' || request.type === 'spip' || request.type === 'bpk';
      setPreviewZoom(isLand ? 34 : 46);
    } else if (vw < 1024) {
      const isLand =
        request.type === 'kuitansi' || request.type === 'spip' || request.type === 'bpk';
      setPreviewZoom(isLand ? 58 : 78);
    } else {
      setPreviewZoom(100);
    }
  }, [request]);

  if (!request) return null;

  const todayStr = formatTanggalSingkat(new Date().toISOString().slice(0, 10));

  const paperConfig = (() => {
    switch (request.type) {
      case 'bundel':
        return {
          key: 'bundel-spj',
          label: 'Bundel SPJ Lengkap (ST + SPD + Laporan + RPD + Kuitansi)',
          sizeCss: '215mm 330mm',
          marginCss: '10mm 14mm 10mm 14mm',
          isLandscape: false,
        };
      case 'rpd':
        return {
          key: 'a4-portrait',
          label: 'A4 Portrait (210 × 297 mm)',
          sizeCss: 'A4 portrait',
          marginCss: '10mm 15mm 10mm 15mm',
          isLandscape: false,
        };
      case 'kuitansi':
        return {
          key: 'a4-landscape',
          label: 'A4 Landscape (297 × 210 mm)',
          sizeCss: 'A4 landscape',
          marginCss: '10mm 16mm 10mm 16mm',
          isLandscape: true,
        };
      case 'spip':
        return {
          key: 'f4-landscape',
          label: 'F4 Landscape — Rekap SPIP (330 × 215 mm)',
          sizeCss: '330mm 215mm',
          marginCss: '9mm 10mm 9mm 10mm',
          isLandscape: true,
        };
      case 'bpk':
        return {
          key: 'f4-landscape',
          label: 'F4 Landscape — Rekap BPK (330 × 215 mm)',
          sizeCss: '330mm 215mm',
          marginCss: '9mm 10mm 9mm 10mm',
          isLandscape: true,
        };
      case 'st':
        return {
          key: 'f4-portrait',
          label: 'F4 Portrait (215 × 330 mm)',
          sizeCss: '215mm 330mm',
          marginCss: '11mm 18mm 11mm 20mm',
          isLandscape: false,
        };
      case 'sppd':
        return {
          key: 'f4-portrait',
          label: 'F4 Portrait (215 × 330 mm)',
          sizeCss: '215mm 330mm',
          marginCss: '8mm 13mm 8mm 13mm',
          isLandscape: false,
        };
      default:
        return {
          key: 'f4-portrait',
          label: 'F4 Portrait (215 × 330 mm)',
          sizeCss: '215mm 330mm',
          marginCss: '11mm 18mm 11mm 18mm',
          isLandscape: false,
        };
    }
  })();

  function handlePrintNow() {
    (window as Window & { __perdanaPrintPaper?: string }).__perdanaPrintPaper = paperConfig.key;
    window.print();
  }

  function renderStSheet(p: PengajuanItem, pageBreakAfter = false) {
      const pesertaList = sortPesertaByHierarki(parseDaftarPeserta(p.peserta, pegawai), pegawai);
      const ttd = resolveSignatory(p.kategori, pegawai, pesertaList);
      const rawMaksud = (p.deskripsi || p.judul || '').trim();
      const maksudBahwa = /^bahwa\b/i.test(rawMaksud)
        ? rawMaksud
        : `Bahwa ${rawMaksud || p.judul}`;
      const maksudUntuk = rawMaksud.replace(/^bahwa\s+/i, '') || p.judul;
      const tglPenetapan = formatTanggalIndo(p.tglBerangkat || new Date().toISOString().slice(0, 10));
      const isDense = pesertaList.length >= 4 || rawMaksud.length > 180;
      const isVeryDense = pesertaList.length >= 8 || rawMaksud.length > 320;
      const maxNamaLen = Math.max(
        ...pesertaList.map((n) => (cariUserDiList(n, pegawai)?.namaLengkap || n).length),
        0
      );
      const maxJabLen = Math.max(
        ...pesertaList.map((n) => (cariUserDiList(n, pegawai)?.jabatan || '').length),
        0
      );
      const kepadaFontClass =
        maxNamaLen >= 30 || maxJabLen >= 32 || isVeryDense
          ? 'text-[8.1pt] leading-[1.24]'
          : maxNamaLen >= 25 || isDense
            ? 'text-[8.6pt] leading-[1.28]'
            : 'text-[9.1pt] leading-[1.34]';

      return (
        <FitSinglePageSheet
          maxContentHeightMm={298}
          pageBreakAfter={pageBreakAfter}
          sheetClassName={`f4-sheet f4-sheet-st print-f4-st font-surat-tugas text-black ${
            isVeryDense
              ? 'text-[8.8pt] leading-[1.28]'
              : isDense
                ? 'text-[9.2pt] leading-[1.34]'
                : 'text-[9.6pt] leading-[1.4]'
          }`}
        >
          <KopSuratResmiST compact={isDense} />

          <div className={`text-center ${isDense ? 'mb-3.5' : 'mb-5'}`}>
            <h1 className="text-[11.5pt] font-bold tracking-[0.04em] uppercase">SURAT TUGAS</h1>
            <p className="text-[10pt] mt-0.5">NOMOR : {p.nomorSt || '-'}</p>
          </div>

          {/* MENIMBANG & DASAR */}
          <table className={`w-full table-fixed border-collapse ${isDense ? 'mb-2' : 'mb-3'}`}>
            <colgroup>
              <col style={{ width: '84px' }} />
              <col style={{ width: '14px' }} />
              <col />
            </colgroup>
            <tbody>
              <tr>
                <td className="align-top py-0.5">Menimbang</td>
                <td className="align-top py-0.5 text-center">:</td>
                <td className="align-top py-0.5">
                  <table className="w-full table-fixed border-collapse">
                    <colgroup>
                      <col style={{ width: '20px' }} />
                      <col />
                    </colgroup>
                    <tbody>
                      <tr>
                        <td className="align-top pb-1">1.</td>
                        <td className="align-top pb-1 text-justify doc-wrap-text">{maksudBahwa}</td>
                      </tr>
                      <tr>
                        <td className="align-top pb-1.5">2.</td>
                        <td className="align-top pb-1.5 text-justify doc-wrap-text">
                          Bahwa sehubungan dengan hal tersebut diatas angka 1 perlu ditetapkan Surat
                          Tugas {ttd.jabatanTtd} Komisi Pemilihan Umum Kabupaten Sukabumi
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>

              <tr>
                <td className="align-top pt-1.5">Dasar</td>
                <td className="align-top pt-1.5 text-center">:</td>
                <td className="align-top pt-1.5">
                  <table className="w-full table-fixed border-collapse">
                    <colgroup>
                      <col style={{ width: '20px' }} />
                      <col />
                    </colgroup>
                    <tbody>
                      <tr>
                        <td className="align-top pb-0.5">1.</td>
                        <td className="align-top pb-0.5 text-justify doc-wrap-text">
                          Undang-undang Nomor 1 Tahun 2004 tentang Perbendaharaan Negara;
                        </td>
                      </tr>
                      <tr>
                        <td className="align-top pb-0.5">2.</td>
                        <td className="align-top pb-0.5 text-justify doc-wrap-text">
                          Peraturan Menteri Keuangan RI Nomor 113 Tahun 2012 tentang Perjalanan Dinas
                          Dalam Negeri Bagi Pejabat Negara, Pegawai Negeri dan Pegawai Tidak Tetap;
                        </td>
                      </tr>
                      <tr>
                        <td className="align-top pb-0.5">3.</td>
                        <td className="align-top pb-0.5 text-justify doc-wrap-text">
                          Peraturan Dirjen Perbendaharaan Nomor 22 Tahun 2013 tentang Ketentuan lebih
                          Lanjut Pelaksanaan Perjalanan Dinas;
                        </td>
                      </tr>
                      <tr>
                        <td className="align-top pb-0.5">4.</td>
                        <td className="align-top pb-0.5 text-justify doc-wrap-text">
                          Peraturan Pemerintah Nomor 60 Tahun 2008 tentang Sistem Pengendalian Intern
                          Pemerintah;
                        </td>
                      </tr>
                      <tr>
                        <td className="align-top pb-0.5">5.</td>
                        <td className="align-top pb-0.5 text-justify doc-wrap-text">
                          Peraturan KPU Nomor 14 Tahun 2020 tentang Tugas, Fungsi, Susunan Organisasi
                          dan Tata Kerja Sekretariat Jenderal KPU, KPU Provinsi dan Sekretariat KPU
                          Kabupaten/Kota;
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>
            </tbody>
          </table>

          {/* MEMBERI TUGAS */}
          <div className={`text-center font-bold text-[10.5pt] ${isDense ? 'my-2.5' : 'my-3.5'}`}>
            Memberi Tugas
          </div>

          {/* KEPADA & UNTUK */}
          <table className={`w-full table-fixed border-collapse ${isDense ? 'mb-4' : 'mb-6'}`}>
            <colgroup>
              <col style={{ width: '84px' }} />
              <col style={{ width: '14px' }} />
              <col />
            </colgroup>
            <tbody>
              <tr>
                <td className={`align-top ${isDense ? 'pb-2.5' : 'pb-3.5'}`}>Kepada</td>
                <td className={`align-top text-center ${isDense ? 'pb-2.5' : 'pb-3.5'}`}>:</td>
                <td className={`align-top ${isDense ? 'pb-2.5' : 'pb-3.5'}`}>
                  <table className={`w-full table-fixed border-collapse ${kepadaFontClass}`}>
                    <colgroup>
                      <col style={{ width: '18px' }} />
                      <col style={{ width: '44%' }} />
                      <col style={{ width: '23%' }} />
                      <col />
                    </colgroup>
                    <tbody>
                      {pesertaList.map((nama, idx) => {
                        const u = cariUserDiList(nama, pegawai);
                        return (
                          <tr key={idx}>
                            <td className="align-top py-[1.5px]">{idx + 1}</td>
                            <td className="align-top py-[1.5px] pr-2 whitespace-nowrap">
                              {u?.namaLengkap || nama}
                            </td>
                            <td className="align-top py-[1.5px] pr-1.5 doc-wrap-text">
                              / {u?.golongan || '-'}
                            </td>
                            <td className="align-top py-[1.5px] doc-wrap-text">
                              / {u?.jabatan || '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </td>
              </tr>

              <tr>
                <td className="align-top pt-0.5">Untuk</td>
                <td className="align-top pt-0.5 text-center">:</td>
                <td className="align-top pt-0.5 text-justify doc-wrap-text">{maksudUntuk}</td>
              </tr>
            </tbody>
          </table>

          {/* BLOK PENETAPAN & TANDA TANGAN (Dijaga selalu di 1 lembar & nama/tanggal 1 baris) */}
          <div className={`flex justify-end ${isDense ? 'mt-2.5' : 'mt-4'} print-avoid-break print-keep-with-prev`}>
            <div className="min-w-[330px] text-[9.4pt] leading-[1.34]">
              <table className="w-full table-fixed border-collapse mb-2">
                <colgroup>
                  <col style={{ width: '98px' }} />
                  <col style={{ width: '12px' }} />
                  <col />
                </colgroup>
                <tbody>
                  <tr>
                    <td className="py-0.5 align-top">Ditetapkan di</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5 align-top whitespace-nowrap">Cisaat</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">Pada Tanggal</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5 align-top whitespace-nowrap">{tglPenetapan}</td>
                  </tr>
                </tbody>
              </table>

              <div className="text-center">
                <div className="font-bold uppercase">KOMISI PEMILIHAN UMUM</div>
                <div className="font-bold uppercase">KABUPATEN SUKABUMI</div>
                <div className="mt-0.5">{ttd.jabatanTtd}</div>
                <div className={isDense ? 'h-[42px]' : 'h-[52px]'} />
                <div className="font-bold underline whitespace-nowrap">{ttd.namaTtd}</div>
                <div className="text-[9.2pt] mt-0.5 whitespace-nowrap">{ttd.barisNip || '-'}</div>
              </div>
            </div>
          </div>
        </FitSinglePageSheet>
      );
    }

    // =========================================================================
    // 2. SURAT PERJALANAN DINAS (SPD) — 2 HALAMAN F4 PER PESERTA (SPD_93.pdf)
    // =========================================================================
  function renderSppdSheets(p: PengajuanItem, trailingPageBreak = false) {
      const pesertaList = sortPesertaByHierarki(parseDaftarPeserta(p.peserta, pegawai), pegawai);
      const sekretaris = resolveSignatory('Sekretariat', pegawai);
      const pembayaranMatch = allPembayaran.find((m) => m.kodePengajuan === p.kodePengajuan);
      const ppkName = pembayaranMatch?.namaPpk || satker.defaultPpkName || 'NANANG SETIADI, S.Sos';
      const ppkNip = pembayaranMatch?.nipPpk || satker.defaultPpkNip || '19740210 200212 1 005';
      const akunBelanja = pembayaranMatch?.akunBelanja || '';
      const nomorDokumen = p.nomorSt || p.nomorSppd || '-';
      const lamaHari = hitungLamaHari(p.tglBerangkat, p.tglKembali);
      const tglBerangkatIndo = formatTanggalIndo(p.tglBerangkat);
      const tglKembaliIndo = formatTanggalIndo(p.tglKembali);
      const rawMaksud = (p.deskripsi || p.judul || '').trim();
      const maksudBahwa = /^bahwa\b/i.test(rawMaksud)
        ? rawMaksud
        : `Bahwa ${rawMaksud || p.judul}`;
      const tingkatBiaya = String(p.paket || '').toLowerCase().includes('biasa')
        ? 'Biasa'
        : p.paket || 'Biasa';

      return (
        <div>
          {pesertaList.map((nama, idx) => {
            const u = cariUserDiList(nama, pegawai);
            const isLast = idx === pesertaList.length - 1;

            return (
              <div key={idx}>
                {/* --------------------------------------------------------- */}
                {/* HALAMAN 1 (DEPAN) SPD — F4 (Terkunci 1 halaman utuh)      */}
                {/* --------------------------------------------------------- */}
                <FitSinglePageSheet
                  maxContentHeightMm={300}
                  pageBreakAfter
                  sheetClassName="f4-sheet f4-sheet-spd print-f4-spd font-spd text-[9pt] leading-[1.28] text-black"
                >
                  {/* Header Atas: Metadata kanan + Nama & Alamat Satker kiri */}
                  <div className="flex justify-end mb-1">
                    <table className="w-[48%] table-fixed border-collapse text-[8.8pt]">
                      <colgroup>
                        <col style={{ width: '90px' }} />
                        <col style={{ width: '14px' }} />
                        <col />
                      </colgroup>
                      <tbody>
                        <tr>
                          <td className="py-[1px]">Lembar Ke</td>
                          <td className="py-[1px]">:</td>
                          <td className="py-[1px]" />
                        </tr>
                        <tr>
                          <td className="py-[1px]">Kode No</td>
                          <td className="py-[1px]">:</td>
                          <td className="py-[1px]" />
                        </tr>
                        <tr>
                          <td className="pt-1.5 pb-[1px]">Nomor</td>
                          <td className="pt-1.5 pb-[1px]">:</td>
                          <td className="pt-1.5 pb-[1px] doc-wrap-text">{nomorDokumen}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="w-[52%] text-center -mt-2 mb-2.5">
                    <div className="text-[10.8pt] font-bold uppercase leading-tight">
                      KOMISI PEMILIHAN UMUM
                    </div>
                    <div className="text-[10.8pt] font-bold uppercase leading-tight">
                      KABUPATEN SUKABUMI
                    </div>
                    <div className="text-[8.3pt] mt-0.5">
                      {satker.address || 'Jl. Letkol Eddie Soekardi, Cisaat, Kabupaten Sukabumi'}
                    </div>
                  </div>

                  {/* Judul SPD */}
                  <div className="text-center mb-2">
                    <h1 className="text-[11.5pt] font-bold uppercase tracking-[0.02em]">
                      SURAT PERJALANAN DINAS (SPD)
                    </h1>
                  </div>

                  {/* Tabel Utama 10 Baris (4 Kolom Presisi: No | Label | : | Nilai) */}
                  <table className="spd-table text-[8.8pt]">
                    <colgroup>
                      <col style={{ width: '24px' }} />
                      <col style={{ width: '38%' }} />
                      <col style={{ width: '12px' }} />
                      <col />
                    </colgroup>
                    <tbody>
                      {/* 1 */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-[3px] text-center align-top">1</td>
                        <td className="border-r border-black px-2 py-[3px] align-top">
                          Pejabat Pembuat Komitmen
                        </td>
                        <td className="pl-1.5 py-[3px] align-top">:</td>
                        <td className="pr-2 py-[3px] align-top whitespace-nowrap">{ppkName}</td>
                      </tr>

                      {/* 2 */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-[3px] text-center align-top">2</td>
                        <td className="border-r border-black px-2 py-[3px] align-top">
                          Nama/NIP Pegawai yang diperintahkan
                        </td>
                        <td className="pl-1.5 py-[3px] align-top">:</td>
                        <td className="pr-2 py-[3px] align-top">
                          <span className="whitespace-nowrap">{u?.namaLengkap || nama}</span>
                          {' / '}
                          <span className="whitespace-nowrap">{u?.gigit || '-'}</span>
                        </td>
                      </tr>

                      {/* 3a */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-[3px] text-center align-top">3</td>
                        <td className="border-r border-black px-2 py-[3px] align-top">
                          a. &nbsp;Pangkat dan Golongan Ruang
                        </td>
                        <td className="pl-1.5 py-[3px] align-top">:</td>
                        <td className="pr-2 py-[3px] align-top doc-wrap-text">
                          a. &nbsp;/ {u?.golongan || '-'}
                        </td>
                      </tr>

                      {/* Spacer dotted row matching SPD_93 */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black h-[10px]" />
                        <td className="border-r border-black h-[10px]" />
                        <td colSpan={2} className="h-[10px]" />
                      </tr>

                      {/* 3b */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-[3px]" />
                        <td className="border-r border-black px-2 py-[3px] align-top">
                          b. &nbsp;Jabatan
                        </td>
                        <td className="pl-1.5 py-[3px] align-top">:</td>
                        <td className="pr-2 py-[3px] align-top doc-wrap-text">
                          b. &nbsp;/ {u?.jabatan || '-'}
                        </td>
                      </tr>

                      {/* Instansi */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-[3px]" />
                        <td className="border-r border-black px-2 py-[3px] align-top">
                          <span className="pl-5">Instansi</span>
                        </td>
                        <td className="pl-1.5 py-[3px] align-top">:</td>
                        <td className="pr-2 py-[3px] align-top doc-wrap-text">
                          Komisi Pemilihan Umum Kabupaten Sukabumi
                        </td>
                      </tr>

                      {/* 3c */}
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-[3px]" />
                        <td className="border-r border-black px-2 py-[3px] align-top">
                          c. &nbsp;Tingkat Biaya Perjalanan Dinas
                        </td>
                        <td className="pl-1.5 py-[3px] align-top">:</td>
                        <td className="pr-2 py-[3px] align-top doc-wrap-text">
                          c. &nbsp;{tingkatBiaya}
                        </td>
                      </tr>

                      {/* 4 */}
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-1.5 text-center align-middle">4</td>
                        <td className="border-r border-black px-2 py-1.5 align-middle">
                          Maksud Perjalanan Dinas
                        </td>
                        <td className="pl-1.5 py-1.5 align-middle">:</td>
                        <td className="pr-2.5 py-1.5 align-middle italic text-justify doc-wrap-text leading-[1.32]">
                          {maksudBahwa}
                        </td>
                      </tr>

                      {/* 5 */}
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-[3px] text-center align-top">5</td>
                        <td className="border-r border-black px-2 py-[3px] align-top">
                          Alat angkutan yang dipergunakan
                        </td>
                        <td className="pl-1.5 py-[3px] align-top">:</td>
                        <td className="pr-2 py-[3px] align-top doc-wrap-text">
                          {p.transportasi || 'Transportasi Darat'}
                        </td>
                      </tr>

                      {/* 6a */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-[3px] text-center align-top">6</td>
                        <td className="border-r border-black px-2 py-[3px] align-top">
                          a. &nbsp;Tempat Berangkat
                        </td>
                        <td className="pl-1.5 py-[3px] align-top">:</td>
                        <td className="pr-2 py-[3px] align-top">a. &nbsp;Cisaat</td>
                      </tr>

                      {/* 6b */}
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-[3px]" />
                        <td className="border-r border-black px-2 py-[3px] align-top">
                          b. &nbsp;Tempat Tujuan
                        </td>
                        <td className="pl-1.5 py-[3px] align-top">:</td>
                        <td className="pr-2 py-[3px] align-top doc-wrap-text">
                          b. &nbsp;{p.tujuan}
                        </td>
                      </tr>

                      {/* 7a */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-[3px] text-center align-top">7</td>
                        <td className="border-r border-black px-2 py-[3px] align-top">
                          a. &nbsp;Lamanya Perjalanan Dinas
                        </td>
                        <td className="pl-1.5 py-[3px] align-top">:</td>
                        <td className="pr-2 py-[3px] align-top">a. &nbsp;{lamaHari} Hari</td>
                      </tr>

                      {/* 7b */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-[3px]" />
                        <td className="border-r border-black px-2 py-[3px] align-top">
                          b. &nbsp;Tanggal berangkat
                        </td>
                        <td className="pl-1.5 py-[3px] align-top">:</td>
                        <td className="pr-2 py-[3px] align-top">b. &nbsp;{tglBerangkatIndo}</td>
                      </tr>

                      {/* 7c */}
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-[3px]" />
                        <td className="border-r border-black px-2 py-[3px] align-top">
                          c. &nbsp;Tanggal harus kembali/tiba di tempat baru
                        </td>
                        <td className="pl-1.5 py-[3px] align-top">:</td>
                        <td className="pr-2 py-[3px] align-top">c. &nbsp;{tglKembaliIndo}</td>
                      </tr>

                      {/* 8 Pengikut */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-[2px] text-center align-middle">8</td>
                        <td className="border-r border-black px-2 py-[2px] text-center">
                          Pengikut : &nbsp;N a m a
                        </td>
                        <td colSpan={2} className="px-2 py-[2px]">
                          <div className="grid grid-cols-2 text-center">
                            <span>Tanggal Lahir</span>
                            <span>Keterangan</span>
                          </div>
                        </td>
                      </tr>
                      {[1, 2, 3, 4, 5].map((num) => (
                        <tr
                          key={num}
                          className={num === 5 ? 'spd-row-solid' : 'spd-row-dotted'}
                        >
                          <td className="border-r border-black px-1 py-0 h-[15px]" />
                          <td className="border-r border-black px-2 py-0 text-[8.5pt] h-[15px]">
                            {num}
                          </td>
                          <td colSpan={2} className="px-2 py-0 h-[15px]" />
                        </tr>
                      ))}

                      {/* 9 Pembebanan Anggaran */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-[2px] text-center align-top">9</td>
                        <td className="border-r border-black px-2 py-[2px] align-top">
                          Pembebanan Anggaran
                        </td>
                        <td colSpan={2} className="px-2 py-[2px]" />
                      </tr>
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-[2px]" />
                        <td className="border-r border-black px-2 py-[2px] align-top">
                          a. &nbsp;Instansi
                        </td>
                        <td className="pl-1.5 py-[2px] align-top">:</td>
                        <td className="pr-2 py-[2px] align-top">a. &nbsp;Komisi Pemilihan Umum</td>
                      </tr>
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-[2px]" />
                        <td className="border-r border-black px-2 py-[2px] align-top">b. &nbsp;Akun</td>
                        <td className="pl-1.5 py-[2px] align-top">:</td>
                        <td className="pr-2 py-[2px] align-top doc-wrap-text">
                          b. &nbsp;{akunBelanja}
                        </td>
                      </tr>

                      {/* 10 Keterangan lain-lain */}
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-1.5 text-center align-middle">
                          10
                        </td>
                        <td className="border-r border-black px-2 py-1.5 align-middle">
                          Keterangan lain-lain
                        </td>
                        <td className="pl-1.5 py-1.5 align-middle">:</td>
                        <td className="pr-2.5 py-1.5 align-middle text-justify doc-wrap-text leading-[1.32]">
                          {maksudBahwa}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Blok Tanda Tangan PPK (Kanan Bawah — terkunci 1 halaman) */}
                  <div className="flex justify-end mt-2.5 print-avoid-break print-keep-with-prev">
                    <div className="min-w-[325px] text-[9pt] leading-[1.3]">
                      <table className="w-full table-fixed border-collapse mb-2">
                        <colgroup>
                          <col style={{ width: '98px' }} />
                          <col style={{ width: '12px' }} />
                          <col />
                        </colgroup>
                        <tbody>
                          <tr>
                            <td className="py-[1px]">Dikeluarkan di</td>
                            <td className="py-[1px]">:</td>
                            <td className="py-[1px] font-bold whitespace-nowrap">C i s a a t</td>
                          </tr>
                          <tr>
                            <td className="py-[1px]">Tanggal</td>
                            <td className="py-[1px]">:</td>
                            <td className="py-[1px] whitespace-nowrap">{tglBerangkatIndo}</td>
                          </tr>
                        </tbody>
                      </table>

                      <div className="text-center">
                        <div>KOMISI PEMILIHAN UMUM</div>
                        <div>KABUPATEN SUKABUMI</div>
                        <div>Pejabat Pembuat Komitmen,</div>
                        <div className="h-[46px]" />
                        <div className="font-bold underline whitespace-nowrap">{ppkName}</div>
                        <div className="whitespace-nowrap">NIP. {ppkNip}</div>
                      </div>
                    </div>
                  </div>
                </FitSinglePageSheet>

                {/* --------------------------------------------------------- */}
                {/* HALAMAN 2 (BELAKANG — LAMPIRAN SPD I-VII) — F4 (1 lembar) */}
                {/* --------------------------------------------------------- */}
                <FitSinglePageSheet
                  maxContentHeightMm={300}
                  pageBreakAfter={!isLast || trailingPageBreak}
                  sheetClassName="f4-sheet f4-sheet-spd print-f4-spd font-spd text-[8.8pt] leading-[1.28] text-black"
                >
                  {/* Header Atas Lampiran SPD */}
                  <div className="flex items-center justify-between text-[8.8pt] mb-1 px-0.5">
                    <div>
                      Lampiran SPD Tanggal : &nbsp;&nbsp;{tglBerangkatIndo}
                    </div>
                    <div>
                      Nomor : &nbsp;&nbsp;{nomorDokumen}
                    </div>
                  </div>

                  {/* Tabel 2 Kolom I s.d. VII */}
                  <table className="w-full table-fixed border-collapse border border-black text-[8.8pt]">
                    <colgroup>
                      <col className="w-1/2" />
                      <col className="w-1/2" />
                    </colgroup>
                    <tbody>
                      {/* ROW I */}
                      <tr>
                        <td className="border border-black align-top" />
                        <td className="border border-black p-0 align-top">
                          <div className="px-2.5 py-2 border-b border-black">
                            <table className="w-full table-fixed border-collapse text-[8.7pt]">
                              <colgroup>
                                <col style={{ width: '92px' }} />
                                <col style={{ width: '12px' }} />
                                <col />
                              </colgroup>
                              <tbody>
                                <tr>
                                  <td className="py-0.5 align-top">Berangkat dari</td>
                                  <td className="py-0.5 align-top">:</td>
                                  <td className="py-0.5 align-top">Cisaat</td>
                                </tr>
                                <tr>
                                  <td className="py-0.5 align-top">Ke</td>
                                  <td className="py-0.5 align-top">:</td>
                                  <td className="py-0.5 align-top doc-wrap-text">{p.tujuan}</td>
                                </tr>
                                <tr>
                                  <td className="py-0.5 align-top">Pada Tanggal</td>
                                  <td className="py-0.5 align-top">:</td>
                                  <td className="py-0.5 align-top">{tglBerangkatIndo}</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                          <div className="px-2.5 py-1.5 text-center">
                            <div className="font-bold">Sekretaris</div>
                            <div className="h-[38px]" />
                            <div className="font-bold underline whitespace-nowrap">{sekretaris.namaTtd}</div>
                            <div className="whitespace-nowrap">{sekretaris.barisNip}</div>
                          </div>
                        </td>
                      </tr>

                      {/* ROW II */}
                      <tr>
                        <td className="border border-black px-2 py-2 align-top">
                          <table className="w-full table-fixed border-collapse text-[8.7pt]">
                            <colgroup>
                              <col style={{ width: '20px' }} />
                              <col style={{ width: '78px' }} />
                              <col style={{ width: '12px' }} />
                              <col />
                            </colgroup>
                            <tbody>
                              <tr>
                                <td className="align-top py-0.5">II</td>
                                <td className="align-top py-0.5">Tiba di</td>
                                <td className="align-top py-0.5">:</td>
                                <td className="align-top py-0.5 doc-wrap-text">{p.tujuan}</td>
                              </tr>
                              <tr>
                                <td />
                                <td className="align-top py-0.5">Pada tanggal</td>
                                <td className="align-top py-0.5">:</td>
                                <td className="align-top py-0.5">{tglBerangkatIndo}</td>
                              </tr>
                              <tr>
                                <td />
                                <td className="align-top py-0.5">Kepala</td>
                                <td className="align-top py-0.5">:</td>
                                <td className="align-top py-0.5" />
                              </tr>
                            </tbody>
                          </table>
                          <div className="h-[32px]" />
                          <div className="text-center text-[8.4pt]">
                            <div>(______________________)</div>
                            <div>NIP. …………………………</div>
                          </div>
                        </td>
                        <td className="border border-black px-2.5 py-1.5 align-top">
                          <table className="w-full table-fixed border-collapse text-[8.7pt]">
                            <colgroup>
                              <col style={{ width: '92px' }} />
                              <col style={{ width: '12px' }} />
                              <col />
                            </colgroup>
                            <tbody>
                              <tr>
                                <td className="align-top py-0.5">Berangkat dari</td>
                                <td className="align-top py-0.5">:</td>
                                <td className="align-top py-0.5 doc-wrap-text">{p.tujuan}</td>
                              </tr>
                              <tr>
                                <td className="align-top py-0.5">Ke</td>
                                <td className="align-top py-0.5">:</td>
                                <td className="align-top py-0.5">Cisaat</td>
                              </tr>
                              <tr>
                                <td className="align-top py-0.5">Pada Tanggal</td>
                                <td className="align-top py-0.5">:</td>
                                <td className="align-top py-0.5">{tglKembaliIndo}</td>
                              </tr>
                              <tr>
                                <td className="align-top py-0.5">Kepala</td>
                                <td className="align-top py-0.5">:</td>
                                <td className="align-top py-0.5" />
                              </tr>
                            </tbody>
                          </table>
                          <div className="h-[20px]" />
                          <div className="text-center text-[8.4pt]">
                            <div>(______________________)</div>
                            <div>NIP. …………………………</div>
                          </div>
                        </td>
                      </tr>

                      {/* ROWS III, IV, V (Transit Kosong) */}
                      {(['III', 'IV', 'V'] as const).map((romawi) => (
                        <tr key={romawi}>
                          <td className="border border-black px-2 py-2 align-top">
                            <table className="w-full table-fixed border-collapse text-[8.7pt]">
                              <colgroup>
                                <col style={{ width: '20px' }} />
                                <col style={{ width: '78px' }} />
                                <col style={{ width: '12px' }} />
                                <col />
                              </colgroup>
                              <tbody>
                                <tr>
                                  <td className="align-top py-0.5">{romawi}</td>
                                  <td className="align-top py-0.5">Tiba di</td>
                                  <td className="align-top py-0.5">:</td>
                                  <td className="align-top py-0.5" />
                                </tr>
                                <tr>
                                  <td />
                                  <td className="align-top py-0.5">Pada tanggal</td>
                                  <td className="align-top py-0.5">:</td>
                                  <td className="align-top py-0.5" />
                                </tr>
                                <tr>
                                  <td />
                                  <td className="align-top py-0.5">Kepala</td>
                                  <td className="align-top py-0.5">:</td>
                                  <td className="align-top py-0.5" />
                                </tr>
                              </tbody>
                            </table>
                            <div className="h-[32px]" />
                            <div className="text-center text-[8.4pt]">
                              <div>(______________________)</div>
                              <div>NIP. …………………………</div>
                            </div>
                          </td>
                          <td className="border border-black px-2.5 py-1.5 align-top">
                            <table className="w-full table-fixed border-collapse text-[8.7pt]">
                              <colgroup>
                                <col style={{ width: '92px' }} />
                                <col style={{ width: '12px' }} />
                                <col />
                              </colgroup>
                              <tbody>
                                <tr>
                                  <td className="align-top py-0.5">Berangkat dari</td>
                                  <td className="align-top py-0.5">:</td>
                                  <td className="align-top py-0.5" />
                                </tr>
                                <tr>
                                  <td className="align-top py-0.5">Ke</td>
                                  <td className="align-top py-0.5">:</td>
                                  <td className="align-top py-0.5" />
                                </tr>
                                <tr>
                                  <td className="align-top py-0.5">Pada Tanggal</td>
                                  <td className="align-top py-0.5">:</td>
                                  <td className="align-top py-0.5" />
                                </tr>
                                <tr>
                                  <td className="align-top py-0.5">Kepala</td>
                                  <td className="align-top py-0.5">:</td>
                                  <td className="align-top py-0.5" />
                                </tr>
                              </tbody>
                            </table>
                            <div className="h-[18px]" />
                            <div className="text-center text-[8.4pt]">
                              <div>(______________________)</div>
                              <div>NIP. …………………………</div>
                            </div>
                          </td>
                        </tr>
                      ))}

                      {/* ROW VI */}
                      <tr>
                        <td className="border border-black px-2 py-2 align-top">
                          <table className="w-full table-fixed border-collapse text-[8.7pt]">
                            <colgroup>
                              <col style={{ width: '20px' }} />
                              <col style={{ width: '78px' }} />
                              <col style={{ width: '12px' }} />
                              <col />
                            </colgroup>
                            <tbody>
                              <tr>
                                <td className="align-top py-0.5">VI</td>
                                <td className="align-top py-0.5">Tiba di</td>
                                <td className="align-top py-0.5">:</td>
                                <td className="align-top py-0.5">Cisaat</td>
                              </tr>
                              <tr>
                                <td />
                                <td className="align-top py-0.5">Pada tanggal</td>
                                <td className="align-top py-0.5">:</td>
                                <td className="align-top py-0.5">{tglKembaliIndo}</td>
                              </tr>
                            </tbody>
                          </table>
                          <div className="pl-5 text-[8.7pt] mt-0.5 leading-snug">
                            <div>Pejabat yang berwenang</div>
                            <div>Pejabat lainnya yang ditunjuk</div>
                          </div>
                          <div className="text-center mt-1.5">
                            <div className="font-bold">Pejabat Pembuat Komitmen</div>
                            <div className="h-[36px]" />
                            <div className="font-bold underline whitespace-nowrap">{ppkName}</div>
                            <div className="whitespace-nowrap">NIP. {ppkNip}</div>
                          </div>
                        </td>
                        <td className="border border-black px-2.5 py-1.5 align-top">
                          <p className="text-[8.5pt] leading-snug text-justify">
                            Telah diperiksa dengan keterangan bahwa perjalanan tersebut atas
                            perintahnya dan semata-mata untuk kepentingan jabatan dalam waktu yang
                            sesingkat-singkatnya.
                          </p>
                          <div className="text-center mt-3.5">
                            <div className="font-bold">Pejabat Pembuat Komitmen</div>
                            <div className="h-[36px]" />
                            <div className="font-bold underline whitespace-nowrap">{ppkName}</div>
                            <div className="whitespace-nowrap">NIP. {ppkNip}</div>
                          </div>
                        </td>
                      </tr>

                      {/* ROW VII */}
                      <tr>
                        <td colSpan={2} className="border border-black px-2 py-1 text-[8.5pt]">
                          VII &nbsp;Catatan Lain-lain
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* PERHATIAN */}
                  <div className="mt-1.5 text-[8.2pt] leading-[1.3]">
                    <div className="font-bold">VII &nbsp;PERHATIAN</div>
                    <p className="pl-6 text-justify mt-0.5">
                      PPK yang menerbitkan SPD, pegawai yang melakukan perjalanan dinas, para
                      pejabat yang mengesahkan tanggal berangkat/tiba, serta bendahara pengeluaran
                      bertanggung jawab berdasarkan peraturan-peraturan Keuangan Negara apabila
                      negara menderita rugi akibat kesalahan, kelalaian, dan kealpaannya.
                    </p>
                  </div>
                </FitSinglePageSheet>
              </div>
            );
          })}
        </div>
      );
    }

    // =========================================================================
    // 3. LAPORAN PERJALANAN DINAS (DRAFT) — F4 (Bisa 1 atau 2 ST sekaligus + TTD Semua Peserta)
    // =========================================================================
  function renderLaporanSheet(l: LaporanItem, pageBreakAfter = false) {
      const codes = l.pengajuanIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const trips = allPengajuan.filter((p) => codes.includes(p.kodePengajuan));
      const isMergedTwoSt = trips.length > 1;
      const nomorStLines = trips.map((t) =>
        isMergedTwoSt ? `${t.nomorSt || t.kodePengajuan} (${t.kategori})` : t.nomorSt || '-'
      );
      const judulBersih =
        [...new Set(trips.map((t) => t.judul.trim()).filter(Boolean))].join(' & ') || l.judulGabungan;
      const tujuanGabungan = [...new Set(trips.map((t) => t.tujuan.trim()).filter(Boolean))].join(' dan ');
      const waktuUnik = [
        ...new Set(
          trips.map((t) =>
            t.tglBerangkat === t.tglKembali
              ? formatTanggalIndo(t.tglBerangkat)
              : `${formatTanggalIndo(t.tglBerangkat)} s.d. ${formatTanggalIndo(t.tglKembali)}`
          )
        ),
      ];
      const waktuGabungan = waktuUnik.join(' dan ');

      // Hitung jumlah hari unik (tidak menggandakan hari jika 2 ST Komisioner + Sekretariat di tanggal yang sama)
      const uniqueDateKeys = new Set<string>();
      for (const t of trips) {
        const p1 = (t.tglBerangkat || '').slice(0, 10).split('-').map(Number);
        const p2 = (t.tglKembali || '').slice(0, 10).split('-').map(Number);
        if (p1.length === 3 && p2.length === 3) {
          const cur = new Date(p1[0], p1[1] - 1, p1[2]);
          const end = new Date(p2[0], p2[1] - 1, p2[2]);
          let guard = 0;
          while (cur <= end && guard < 60) {
            uniqueDateKeys.add(`${cur.getFullYear()}-${cur.getMonth()}-${cur.getDate()}`);
            cur.setDate(cur.getDate() + 1);
            guard++;
          }
        }
      }
      const totalHari =
        uniqueDateKeys.size > 0
          ? uniqueDateKeys.size
          : trips[0]
            ? hitungLamaHari(trips[0].tglBerangkat, trips[0].tglKembali)
            : 1;

      const rawPeserta = trips.flatMap((t) => parseDaftarPeserta(t.peserta, pegawai));
      const uniqueSorted = sortPesertaByHierarki([...new Set(rawPeserta)], pegawai);
      const isFotoImage = Boolean(l.fotoDocId && /\.(jpg|jpeg|png|webp)$/i.test(l.fotoFileName || ''));
      const manySigners = uniqueSorted.length >= 5;

      // Kelompokkan peserta berpasangan (2 per baris) untuk kolom TTD agar tidak terpotong antar halaman
      const signerRows: string[][] = [];
      for (let i = 0; i < uniqueSorted.length; i += 2) {
        signerRows.push(uniqueSorted.slice(i, i + 2));
      }

      return (
        <FitSinglePageSheet
          maxContentHeightMm={298}
          onlyIfSlightlyOver
          pageBreakAfter={pageBreakAfter}
          sheetClassName="f4-sheet f4-sheet-st print-f4-portrait font-surat-tugas text-[10pt] leading-[1.45] text-black"
        >
          <KopSuratInstansiResmi compact />
          <div className="text-center mb-4">
            <h1 className="text-[11.5pt] font-bold tracking-[0.04em] uppercase">LAPORAN PERJALANAN DINAS</h1>
            {nomorStLines.length <= 1 ? (
              <p className="text-[10pt] mt-0.5">NOMOR SURAT TUGAS : {nomorStLines[0] || '-'}</p>
            ) : (
              <div className="text-[9.5pt] mt-0.5 leading-snug">
                <div className="font-semibold">NOMOR SURAT TUGAS GABUNGAN :</div>
                {nomorStLines.map((line, i) => (
                  <div key={i}>
                    {i + 1}. {line}
                  </div>
                ))}
              </div>
            )}
          </div>

          <table className="w-full text-xs mb-4 border-collapse">
            <tbody>
              <tr>
                <td className="py-1 w-44 font-semibold align-top">1. Nama Kegiatan</td>
                <td className="py-1 w-4 align-top">:</td>
                <td className="py-1 font-bold">{judulBersih}</td>
              </tr>
              <tr>
                <td className="py-1 font-semibold align-top">2. Daerah / Tujuan</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">{tujuanGabungan || '-'}</td>
              </tr>
              <tr>
                <td className="py-1 font-semibold align-top">3. Waktu Pelaksanaan</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">
                  {waktuGabungan || '-'} ({totalHari || 1} Hari)
                </td>
              </tr>
              <tr>
                <td className="py-1 font-semibold align-top">4. Pelaksana Tugas</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">
                  <ol className="list-decimal ml-4 space-y-0.5">
                    {uniqueSorted.map((nama, idx) => {
                      const u = cariUserDiList(nama, pegawai);
                      return (
                        <li key={idx}>
                          <strong className="whitespace-nowrap">{u?.namaLengkap || nama}</strong>
                          {u?.jabatan ? ` — ${u.jabatan}` : ''}
                          {u?.gigit && u.gigit !== '-' ? (
                            <span className="whitespace-nowrap">{` (NIP. ${u.gigit})`}</span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="mb-4">
            <h2 className="text-xs font-bold uppercase mb-1.5">5. Uraian &amp; Hasil Pelaksanaan Kegiatan</h2>
            <div className="whitespace-pre-line text-justify border border-slate-300 rounded-lg p-3 text-xs bg-slate-50/40">
              {l.deskripsi}
            </div>
          </div>

          {isFotoImage && l.fotoDocId && (
            <div className="mb-4 print-avoid-break">
              <h2 className="text-xs font-bold uppercase mb-1.5">6. Dokumentasi Kegiatan</h2>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/documents/${l.fotoDocId}`}
                alt="Dokumentasi Kegiatan"
                className="max-h-56 rounded-lg border border-slate-300 object-contain mx-auto"
              />
            </div>
          )}

          {/* BLOK TANDA TANGAN WAJIB UNTUK SELURUH PESERTA PERJALANAN DINAS */}
          <div className="mt-5 print-avoid-break print-keep-with-prev">
            <div className="text-right text-xs mb-3">
              <p className="whitespace-nowrap">
                {satker.city}, {todayStr}
              </p>
              <p className="font-semibold mt-0.5">Yang Melaporkan / Pelaksana Tugas,</p>
            </div>

            {uniqueSorted.length <= 1 ? (
              (() => {
                const nama0 = uniqueSorted[0] || '-';
                const u0 = cariUserDiList(nama0, pegawai);
                return (
                  <div className="flex justify-end">
                    <div className="min-w-[260px] text-center text-xs">
                      {u0?.jabatan && <p className="text-[11px]">{u0.jabatan}</p>}
                      <div className="h-14" />
                      <p className="font-bold underline whitespace-nowrap">{u0?.namaLengkap || nama0}</p>
                      {u0?.gigit && u0.gigit !== '-' && (
                        <p className="text-[11px] whitespace-nowrap">NIP. {u0.gigit}</p>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="space-y-4">
                {signerRows.map((pair, rowIdx) => (
                  <div
                    key={rowIdx}
                    className={`grid ${
                      pair.length === 1 ? 'grid-cols-1 max-w-[50%] mx-auto' : 'grid-cols-2'
                    } gap-x-6 gap-y-4 text-center print-avoid-break ${
                      manySigners ? 'text-[8.6pt] leading-tight' : 'text-[9.2pt] leading-snug'
                    }`}
                  >
                    {pair.map((nama, colIdx) => {
                      const nomor = rowIdx * 2 + colIdx + 1;
                      const u = cariUserDiList(nama, pegawai);
                      return (
                        <div key={nomor} className="px-1">
                          <div className="font-medium text-slate-800">
                            {nomor}. {u?.jabatan || 'Pelaksana Tugas'}
                          </div>
                          <div className={manySigners ? 'h-11' : 'h-14'} />
                          <div className="font-bold underline whitespace-nowrap">
                            {u?.namaLengkap || nama}
                          </div>
                          <div className="text-[8.3pt] whitespace-nowrap">
                            {u?.gigit && u.gigit !== '-' ? `NIP. ${u.gigit}` : '\u00A0'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        </FitSinglePageSheet>
      );
    }

    // =========================================================================
    // 4. RPD — FORMAT RESMI RINCIAN BIAYA PERJALANAN DINAS (A4 Portrait)
    // =========================================================================
  function renderRpdSheets(m: PembayaranItem, trailingPageBreak = false) {
      const relatedTrip = allPengajuan.find((p) => p.kodePengajuan === m.kodePengajuan);
      const lamaHari = hitungLamaHari(m.tglBerangkat, m.tglKembali);
      const rawKet = (relatedTrip?.deskripsi || m.judulPengajuan || '').trim();
      const ketBahwa = /^bahwa\b/i.test(rawKet) ? rawKet : `Bahwa ${rawKet}`;
      const tglSingkat = formatTanggalSingkat(m.tglBerangkat || new Date().toISOString().slice(0, 10));
      const tglIndo = formatTanggalIndo(m.tglBerangkat || new Date().toISOString().slice(0, 10));
      const fmtNum = (n: number) => Math.round(Number(n) || 0).toLocaleString('id-ID');

      return (
        <div>
          {m.detailBiaya.map((pst, idx) => {
            const isLast = idx === m.detailBiaya.length - 1;
            const rincianRows: { label: string; qty: number; unit: number; jumlah: number }[] = [];

            if (pst.harian > 0) {
              const qty = lamaHari > 1 && pst.harian % lamaHari === 0 ? lamaHari : 1;
              rincianRows.push({
                label: 'Uang Harian',
                qty,
                unit: Math.round(pst.harian / qty),
                jumlah: pst.harian,
              });
            }
            if (pst.transport > 0) {
              rincianRows.push({
                label: 'Transport',
                qty: 1,
                unit: pst.transport,
                jumlah: pst.transport,
              });
            }
            if (pst.bensin > 0) {
              rincianRows.push({
                label: 'BBM / Transport Lokal',
                qty: 1,
                unit: pst.bensin,
                jumlah: pst.bensin,
              });
            }
            if (pst.hotel > 0) {
              const malam = Math.max(1, lamaHari - 1);
              const qty = malam > 1 && pst.hotel % malam === 0 ? malam : 1;
              rincianRows.push({
                label: 'Hotel',
                qty,
                unit: Math.round(pst.hotel / qty),
                jumlah: pst.hotel,
              });
            }
            if (pst.representasi > 0) {
              const qty = lamaHari > 1 && pst.representasi % lamaHari === 0 ? lamaHari : 1;
              rincianRows.push({
                label: 'Uang Representasi',
                qty,
                unit: Math.round(pst.representasi / qty),
                jumlah: pst.representasi,
              });
            }

            const spacerHeightClass =
              rincianRows.length >= 4 ? 'h-[16px]' : rincianRows.length === 3 ? 'h-[28px]' : 'h-[48px]';

            return (
              <FitSinglePageSheet
                key={idx}
                maxContentHeightMm={268}
                pageBreakAfter={!isLast || trailingPageBreak}
                sheetClassName="a4-sheet-portrait print-a4-portrait font-spd text-[9.2pt] leading-[1.32] text-black"
              >
                {/* Kop Logo KPU Tengah */}
                <div className="text-center mb-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/logo/kpu-logo.jpg"
                    alt="Logo Komisi Pemilihan Umum"
                    className="w-[54px] h-[60px] mx-auto object-contain mb-1"
                  />
                  <div className="text-[10.8pt] font-bold uppercase leading-tight">
                    KOMISI PEMILIHAN UMUM
                  </div>
                  <div className="text-[10.8pt] font-bold uppercase leading-tight">
                    KABUPATEN SUKABUMI
                  </div>
                </div>

                {/* Judul */}
                <div className="text-center mb-2">
                  <h1 className="text-[11.5pt] font-bold uppercase tracking-[0.02em]">
                    RINCIAN BIAYA PERJALANAN DINAS
                  </h1>
                </div>

                {/* Metadata Lampiran SPPD & Tanggal */}
                <table className="w-full table-fixed border-collapse text-[9.2pt] mb-2">
                  <colgroup>
                    <col style={{ width: '130px' }} />
                    <col style={{ width: '16px' }} />
                    <col />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td className="py-[1px]">Lampiran SPPD</td>
                      <td className="py-[1px]">:</td>
                      <td className="py-[1px] doc-wrap-text">{m.nomorSt || '-'}</td>
                    </tr>
                    <tr>
                      <td className="py-[1px]">Tanggal</td>
                      <td className="py-[1px]">:</td>
                      <td className="py-[1px]">{tglSingkat}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Tabel Rincian Biaya 4 Kolom */}
                <table className="w-full table-fixed border-collapse border border-black text-[9.1pt] mb-2.5">
                  <colgroup>
                    <col style={{ width: '36px' }} />
                    <col style={{ width: '36%' }} />
                    <col style={{ width: '18%' }} />
                    <col />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-black font-bold text-center">
                      <th className="border-r border-black py-1.5 px-1">NO</th>
                      <th className="border-r border-black py-1.5 px-2">PERINCIAN BIAYA</th>
                      <th className="border-r border-black py-1.5 px-2">JUMLAH</th>
                      <th className="py-1.5 px-2">KETERANGAN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rincianRows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        <td className="border-r border-black px-1 pt-1.5 pb-1 text-center align-top">
                          {rIdx + 1}
                        </td>
                        <td className="border-r border-black px-2.5 pt-1.5 pb-1 align-top">
                          <div className="doc-wrap-text">{row.label}</div>
                          <div className="flex items-center justify-end gap-3 pr-1 tabular-nums mt-0.5">
                            <span>{row.qty}</span>
                            <span>x</span>
                            <span className="inline-flex justify-between min-w-[82px]">
                              <span>Rp</span>
                              <span>{fmtNum(row.unit)}</span>
                            </span>
                          </div>
                        </td>
                        <td className="border-r border-black px-2.5 pt-1.5 pb-1 align-bottom">
                          <div className="flex items-center justify-between tabular-nums">
                            <span>Rp</span>
                            <span>{fmtNum(row.jumlah)}</span>
                          </div>
                        </td>
                        {rIdx === 0 && (
                          <td
                            rowSpan={rincianRows.length + 1}
                            className="px-2.5 py-1.5 align-top text-justify doc-wrap-text leading-[1.35]"
                          >
                            {ketBahwa}
                          </td>
                        )}
                      </tr>
                    ))}

                    {/* Ruang kosong penyeimbang tinggi kotak RPD sesuai referensi */}
                    <tr>
                      <td className={`border-r border-black ${spacerHeightClass}`} />
                      <td className={`border-r border-black ${spacerHeightClass}`} />
                      <td className={`border-r border-black ${spacerHeightClass}`} />
                      {rincianRows.length === 0 && (
                        <td className="px-2.5 py-1.5 align-top text-justify doc-wrap-text leading-[1.35]">
                          {ketBahwa}
                        </td>
                      )}
                    </tr>

                    {/* Baris Jumlah Total */}
                    <tr className="border-t border-black font-bold">
                      <td colSpan={2} className="py-1.5 px-2" />
                      <td className="py-1.5 px-2.5">
                        <div className="flex items-center justify-between tabular-nums">
                          <span>Rp</span>
                          <span>{fmtNum(pst.total)}</span>
                        </div>
                      </td>
                      <td className="py-1.5 px-2" />
                    </tr>
                  </tbody>
                </table>

                {/* Tanggal & Blok Tanda Tangan Bendahara + Yang Menerima */}
                <div className="text-right text-[9.2pt] mb-2 pr-4">
                  Cisaat, {tglIndo}
                </div>

                <div className="grid grid-cols-2 gap-8 text-[9.2pt] mb-3 print-avoid-break">
                  {/* Kiri: Bendahara */}
                  <div>
                    <div className="flex items-center justify-between pr-4 mb-3">
                      <span>Telah Dibayar sejumlah</span>
                      <span className="font-bold tabular-nums">Rp{fmtNum(pst.total)}</span>
                    </div>
                    <div className="text-center">
                      <div>Bendahara,</div>
                      <div className="h-[46px]" />
                      <div className="font-bold underline whitespace-nowrap">{m.namaBendahara}</div>
                      <div className="whitespace-nowrap">NIP. {m.nipBendahara}</div>
                    </div>
                  </div>

                  {/* Kanan: Yang Menerima */}
                  <div>
                    <div className="text-center">Telah Terima Jumlah Uang Sebesar</div>
                    <div className="text-right font-bold pr-4 mt-0.5 mb-0.5 tabular-nums">
                      Rp{fmtNum(pst.total)}
                    </div>
                    <div className="text-center">
                      <div>Yang Menerima</div>
                      <div className="h-[46px]" />
                      <div className="font-bold underline whitespace-nowrap">{pst.nama}</div>
                      <div className="whitespace-nowrap">{pst.nip && pst.nip !== '-' ? `NIP. ${pst.nip}` : '-'}</div>
                    </div>
                  </div>
                </div>

                {/* Garis Pemisah */}
                <hr className="border-t border-black my-2.5" />

                {/* PERHITUNGAN SPPD RAMPUNG */}
                <div className="text-center font-bold text-[10pt] uppercase tracking-[0.02em] mb-2">
                  PERHITUNGAN SPPD RAMPUNG
                </div>

                <table className="w-[62%] table-fixed border-collapse text-[9.2pt] mb-2">
                  <colgroup>
                    <col style={{ width: '175px' }} />
                    <col style={{ width: '16px' }} />
                    <col style={{ width: '28px' }} />
                    <col />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td className="py-[1px]">Ditetapkan Sejumlah</td>
                      <td className="py-[1px]">:</td>
                      <td className="py-[1px] text-right pr-1">Rp</td>
                      <td className="py-[1px] text-right tabular-nums">{fmtNum(pst.total)}</td>
                    </tr>
                    <tr>
                      <td className="py-[1px]">Yang Telah Dibayar Semua</td>
                      <td className="py-[1px]">:</td>
                      <td className="py-[1px] text-right pr-1">Rp</td>
                      <td className="py-[1px] text-right tabular-nums">{fmtNum(pst.total)}</td>
                    </tr>
                    <tr>
                      <td className="py-[1px]">Sisa Kurang Lebih</td>
                      <td className="py-[1px]">:</td>
                      <td className="py-[1px] text-right pr-1">Rp</td>
                      <td className="py-[1px] text-right tabular-nums">0</td>
                    </tr>
                  </tbody>
                </table>

                {/* Blok Tanda Tangan PPK (Kanan Bawah — terkunci 1 halaman) */}
                <div className="flex justify-end mt-1 print-avoid-break print-keep-with-prev">
                  <div className="min-w-[270px] text-center text-[9.2pt] leading-[1.3]">
                    <div className="font-bold uppercase">KOMISI PEMILIHAN UMUM</div>
                    <div className="font-bold uppercase">KABUPATEN SUKABUMI</div>
                    <div>Pejabat Pembuat Komitmen,</div>
                    <div className="h-[46px]" />
                    <div className="font-bold underline whitespace-nowrap">{m.namaPpk}</div>
                    <div className="whitespace-nowrap">NIP. {m.nipPpk}</div>
                  </div>
                </div>
              </FitSinglePageSheet>
            );
          })}
        </div>
      );
    }

    // =========================================================================
    // 5. KUITANSI — FORMAT RESMI K U I T A N S I KPU SUKABUMI (A4 Landscape)
    // =========================================================================
  function renderKuitansiSheets(m: PembayaranItem, trailingPageBreak = false) {
      const relatedTrip = allPengajuan.find((p) => p.kodePengajuan === m.kodePengajuan);
      const tglSingkat = formatTanggalSingkat(m.tglBerangkat || new Date().toISOString().slice(0, 10));
      const rawKet = (relatedTrip?.deskripsi || m.judulPengajuan || '').trim();
      const ketBahwa = /^bahwa\b/i.test(rawKet) ? rawKet : `Bahwa ${rawKet}`;
      const fmtNum = (n: number) => Math.round(Number(n) || 0).toLocaleString('id-ID');

      return (
        <div>
          {m.detailBiaya.map((pst, idx) => {
            const isLast = idx === m.detailBiaya.length - 1;
            const pstUser = cariUserDiList(pst.nama, pegawai);
            const isKomisioner =
              Boolean(relatedTrip?.kategori.toLowerCase().includes('komisioner')) ||
              isKomisionerUser(pstUser);
            const pejabatPemberiSpd = isKomisioner ? 'Ketua' : 'Sekretaris';

            return (
              <FitSinglePageSheet
                key={idx}
                maxContentHeightMm={182}
                pageBreakAfter={!isLast || trailingPageBreak}
                sheetClassName="a4-sheet-landscape print-a4-landscape text-[9.8pt] leading-[1.38] text-black"
              >
                {/* Header Kiri (Satker) + Kanan (Lembar ke :) */}
                <div className="flex items-start justify-between mb-2.5">
                  <div className="w-[46%] text-center font-spd">
                    <div className="text-[11pt] font-bold uppercase leading-tight">
                      KOMISI PEMILIHAN UMUM
                    </div>
                    <div className="text-[11pt] font-bold uppercase leading-tight">
                      KABUPATEN SUKABUMI
                    </div>
                    <div className="text-[8.5pt] mt-0.5">
                      {satker.address || 'Jl. Letkol Eddie Soekardi, Cisaat, Kabupaten Sukabumi'}
                    </div>
                  </div>
                  <div className="font-surat-tugas italic text-[9.8pt] pr-6 pt-0.5">
                    Lembar ke :
                  </div>
                </div>

                {/* Judul K U I T A N S I */}
                <div className="text-center mb-2">
                  <h1 className="font-surat-tugas text-[11.5pt] font-bold underline tracking-[0.24em] uppercase">
                    KUITANSI
                  </h1>
                </div>

                {/* Metadata Nomor & M.A. */}
                <table className="w-full table-fixed border-collapse font-surat-tugas text-[9.8pt] mb-2">
                  <colgroup>
                    <col style={{ width: '68px' }} />
                    <col style={{ width: '16px' }} />
                    <col />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td className="py-[1px]">Nomor</td>
                      <td className="py-[1px]">:</td>
                      <td className="py-[1px] doc-wrap-text">{m.nomorSt || '-'}</td>
                    </tr>
                    <tr>
                      <td className="py-[1px]">M.A.</td>
                      <td className="py-[1px]">:</td>
                      <td className="py-[1px] doc-wrap-text">{m.akunBelanja || ''}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Isi Utama Kuitansi (Indented persis contoh A4 Landscape) */}
                <div className="pl-16 sm:pl-24 font-surat-tugas text-[9.8pt]">
                  <table className="w-full table-fixed border-collapse mb-2.5">
                    <colgroup>
                      <col style={{ width: '160px' }} />
                      <col style={{ width: '18px' }} />
                      <col />
                    </colgroup>
                    <tbody>
                      <tr>
                        <td className="py-0.5 align-top">Sudah terima dari</td>
                        <td className="py-0.5 align-top">:</td>
                        <td className="py-0.5 align-top doc-wrap-text">
                          Bendahara Pengeluaran Komisi Pemilihan Umum Kabupaten Sukabumi
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 align-top">Uang Sebesar</td>
                        <td className="py-0.5 align-top">:</td>
                        <td className="py-0.5 align-top font-bold tabular-nums">
                          Rp{fmtNum(pst.total)}
                        </td>
                      </tr>
                      <tr>
                        <td className="pt-2 pb-0.5 align-middle">Guna Pembayaran</td>
                        <td className="pt-2 pb-0.5 align-middle">:</td>
                        <td className="pt-2 pb-0.5 align-middle">
                          <div className="w-[62%] text-center">
                            <div className="pb-0.5">biaya perjalanan dinas (lumpsum)</div>
                            <div className="border-t border-black pt-0.5 line-through">
                              kekurangan biaya perjalanan dinas
                            </div>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Dasar Surat Perintah Perjalanan Dinas (Ketua vs Sekretaris) */}
                  <div className="space-y-0.5 mb-3.5">
                    <p className="doc-wrap-text">
                      Menurut Surat Perintah Perjalanan Dinas dari {pejabatPemberiSpd} Komisi
                      Pemilihan Umum Kabupaten Sukabumi
                    </p>
                    <p className="doc-wrap-text">
                      Tanggal &nbsp;{tglSingkat} &nbsp;Nomor : &nbsp;{m.nomorSt || '-'}
                    </p>
                    <p className="font-spd text-[9.2pt] leading-[1.35] text-justify doc-wrap-text pt-0.5">
                      {ketBahwa}
                    </p>
                  </div>
                </div>

                {/* Terbilang */}
                <table className="w-full table-fixed border-collapse font-surat-tugas text-[9.8pt] mb-3.5">
                  <colgroup>
                    <col style={{ width: '100px' }} />
                    <col style={{ width: '16px' }} />
                    <col />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td className="py-0.5 align-top">Terbilang</td>
                      <td className="py-0.5 align-top">:</td>
                      <td className="py-0.5 align-top pl-32 doc-wrap-text">
                        {terbilang(pst.total)} Rupiah
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Blok Tanda Tangan 2 Kolom (PPK & Yang Melakukan Perjalanan Dinas — terkunci 1 halaman) */}
                <div className="grid grid-cols-2 gap-12 text-center font-surat-tugas text-[9.8pt] leading-[1.35] mt-2 print-avoid-break print-keep-with-prev">
                  <div>
                    <div>Mengetahui / Setuju dibayar</div>
                    <div className="font-bold">Pejabat Pembuat Komitmen,</div>
                    <div className="font-bold">Komisi Pemilihan Umum Kabupaten Sukabumi</div>
                    <div className="h-[50px]" />
                    <div className="font-bold whitespace-nowrap">{m.namaPpk}</div>
                    <div className="whitespace-nowrap">NIP. {m.nipPpk}</div>
                  </div>
                  <div>
                    <div>Cisaat, {tglSingkat}</div>
                    <div className="font-bold">Yang melakukan Perjalanan Dinas</div>
                    <div className="invisible">.</div>
                    <div className="h-[50px]" />
                    <div className="font-bold whitespace-nowrap">{pst.nama}</div>
                    <div className="whitespace-nowrap">{pst.nip && pst.nip !== '-' ? `NIP. ${pst.nip}` : '-'}</div>
                  </div>
                </div>
              </FitSinglePageSheet>
            );
          })}
        </div>
      );
    }

  function renderContent() {
    if (!request) return null;

    if (request.type === 'st') return renderStSheet(request.pengajuan, false);
    if (request.type === 'sppd') return renderSppdSheets(request.pengajuan, false);
    if (request.type === 'laporan') return renderLaporanSheet(request.laporan, false);
    if (request.type === 'rpd') return renderRpdSheets(request.pembayaran, false);
    if (request.type === 'kuitansi') return renderKuitansiSheets(request.pembayaran, false);

    // BUNDEL SPJ LENGKAP (1 KLIK): ST -> SPD -> Laporan -> RPD -> Kuitansi
    if (request.type === 'bundel') {
      const m = request.pembayaran;
      const relatedTrip = allPengajuan.find((p) => p.kodePengajuan === m.kodePengajuan);
      const relatedLaporan = allLaporan.find((l) =>
        l.pengajuanIds
          .split(',')
          .map((s) => s.trim())
          .includes(m.kodePengajuan)
      );
      return (
        <div>
          {relatedTrip && renderStSheet(relatedTrip, true)}
          {relatedTrip && renderSppdSheets(relatedTrip, true)}
          {relatedLaporan && renderLaporanSheet(relatedLaporan, true)}
          {renderRpdSheets(m, true)}
          {renderKuitansiSheets(m, false)}
        </div>
      );
    }

    // =========================================================================
    // 6. REKAP PERJALANAN DINAS SPIP (MATRIKS KALENDER 1-31 — F4 LANDSCAPE)
    // =========================================================================
    if (request.type === 'spip') {
      const { data } = request;
      const sekretaris = resolveSignatory('Sekretariat', pegawai);
      const sortedPegawai = [...pegawai].sort((a, b) => {
        const wa = hitungBobotHierarkiPegawai(a);
        const wb = hitungBobotHierarkiPegawai(b);
        if (wa !== wb) return wa - wb;
        return a.namaLengkap.localeCompare(b.namaLengkap);
      });

      const approvedTrips = data.pengajuan.filter((p) => p.status === 'Disetujui');

      const buildRowSegments = (emp: PegawaiItem) => {
        const dayLabels = data.days.map((d) => {
          const matchedTujuan: string[] = [];
          for (const trip of approvedTrips) {
            const start = trip.tglBerangkat.slice(0, 10);
            const end = trip.tglKembali.slice(0, 10);
            if (!start || !end || d.iso < start || d.iso > end) continue;
            const pesertaList = parseDaftarPeserta(trip.peserta, pegawai);
            const isInTrip = pesertaList.some((nama) => cariUserDiList(nama, [emp]) !== null);
            if (isInTrip) {
              const t = (trip.tujuan || '').trim();
              if (t && !matchedTujuan.includes(t)) matchedTujuan.push(t);
            }
          }
          return matchedTujuan.join(' / ');
        });

        // Gabungkan tanggal berurutan dengan tujuan yang sama (persis PDF SPIP)
        const segments: { text: string; span: number }[] = [];
        let i = 0;
        while (i < dayLabels.length) {
          const cur = dayLabels[i];
          if (!cur) {
            segments.push({ text: '', span: 1 });
            i++;
          } else {
            let span = 1;
            while (i + span < dayLabels.length && dayLabels[i + span] === cur) {
              span++;
            }
            segments.push({ text: cur, span });
            i += span;
          }
        }
        return segments;
      };

      const tailCount = Math.min(2, sortedPegawai.length);
      const spipHeadRows = sortedPegawai.slice(0, sortedPegawai.length - tailCount);
      const spipTailRows = sortedPegawai.slice(sortedPegawai.length - tailCount);

      return (
        <div className="f4-sheet-landscape print-f4-landscape font-spd text-black">
          <KopSuratInstansiResmi compact />
          <div className="text-center mb-2.5 leading-snug">
            <div className="text-[11pt] font-bold uppercase">REKAP PERJALANAN DINAS</div>
            <div className="text-[11pt] font-bold uppercase">
              PADA KOMISI PEMILIHAN UMUM KABUPATEN SUKABUMI
            </div>
            <div className="text-[10.5pt] font-bold uppercase">{data.periodeLabel}</div>
          </div>

          <table className="w-full table-fixed border-collapse text-[7.5pt]">
            <colgroup>
              <col style={{ width: '24px' }} />
              <col style={{ width: '148px' }} />
              <col style={{ width: '96px' }} />
              {data.days.map((d) => (
                <col key={d.iso} />
              ))}
              <col style={{ width: '34px' }} />
            </colgroup>
            <thead className="table-header-group">
              <tr style={{ backgroundColor: '#dce6f2' }}>
                <th rowSpan={2} className="border border-black py-1.5 px-1 text-center font-bold">
                  No
                </th>
                <th rowSpan={2} className="border border-black py-1.5 px-1.5 text-center font-bold">
                  Nama
                </th>
                <th rowSpan={2} className="border border-black py-1.5 px-1.5 text-center font-bold">
                  Jabatan
                </th>
                <th
                  colSpan={data.days.length}
                  className="border border-black py-1 px-1 text-center font-bold uppercase"
                >
                  {data.headerMonthLabel}
                </th>
                <th rowSpan={2} className="border border-black py-1.5 px-1 text-center font-bold">
                  Ket
                </th>
              </tr>
              <tr style={{ backgroundColor: '#dce6f2' }}>
                {data.days.map((d) => (
                  <th
                    key={d.iso}
                    className="border border-black py-1 px-0.5 text-center font-bold tabular-nums"
                  >
                    {d.dayLabel}
                  </th>
                ))}
              </tr>
            </thead>
            {spipHeadRows.length > 0 && (
              <tbody>
                {spipHeadRows.map((emp, idx) => {
                  const segments = buildRowSegments(emp);
                  return (
                    <tr key={emp.id} className="print-avoid-break">
                      <td className="border border-black py-1 px-1 text-center align-middle">
                        {idx + 1}
                      </td>
                      <td className="border border-black py-1 px-1.5 text-center align-middle font-bold uppercase leading-tight doc-wrap-text">
                        {emp.namaLengkap}
                      </td>
                      <td className="border border-black py-1 px-1.5 text-center align-middle leading-tight doc-wrap-text">
                        {emp.jabatan}
                      </td>
                      {segments.map((seg, sIdx) => (
                        <td
                          key={sIdx}
                          colSpan={seg.span}
                          style={seg.text ? { backgroundColor: '#dce6f2' } : undefined}
                          className="border border-black py-1 px-0.5 text-center align-middle leading-tight font-medium doc-wrap-text"
                        >
                          {seg.text}
                        </td>
                      ))}
                      <td className="border border-black py-1 px-1 text-center align-middle" />
                    </tr>
                  );
                })}
              </tbody>
            )}
            {/* Baris terakhir + blok tanda tangan disatukan di 1 tbody print-avoid-break agar TTD tidak pernah terpisah sendiri */}
            <tbody className="print-avoid-break">
              {spipTailRows.map((emp, tIdx) => {
                const idx = spipHeadRows.length + tIdx;
                const segments = buildRowSegments(emp);
                return (
                  <tr key={emp.id}>
                    <td className="border border-black py-1 px-1 text-center align-middle">
                      {idx + 1}
                    </td>
                    <td className="border border-black py-1 px-1.5 text-center align-middle font-bold uppercase leading-tight doc-wrap-text">
                      {emp.namaLengkap}
                    </td>
                    <td className="border border-black py-1 px-1.5 text-center align-middle leading-tight doc-wrap-text">
                      {emp.jabatan}
                    </td>
                    {segments.map((seg, sIdx) => (
                      <td
                        key={sIdx}
                        colSpan={seg.span}
                        style={seg.text ? { backgroundColor: '#dce6f2' } : undefined}
                        className="border border-black py-1 px-0.5 text-center align-middle leading-tight font-medium doc-wrap-text"
                      >
                        {seg.text}
                      </td>
                    ))}
                    <td className="border border-black py-1 px-1 text-center align-middle" />
                  </tr>
                );
              })}
              <tr>
                <td colSpan={data.days.length + 4} className="border-0 pt-5 pb-1">
                  <div className="grid grid-cols-2 gap-12 px-12 text-center text-[9.3pt] leading-[1.35]">
                    <div>
                      <div>Mengetahui</div>
                      <div>Sekretaris KPU Kabupaten Sukabumi</div>
                      <div className="h-[48px]" />
                      <div className="font-bold whitespace-nowrap">{sekretaris.namaTtd}</div>
                      <div className="whitespace-nowrap">{sekretaris.barisNip}</div>
                    </div>
                    <div>
                      <div>Cisaat, {todayStr}</div>
                      <div>Pejabat Pembuat Komitmen</div>
                      <div className="h-[48px]" />
                      <div className="font-bold whitespace-nowrap">{satker.defaultPpkName}</div>
                      <div className="whitespace-nowrap">NIP. {satker.defaultPpkNip}</div>
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    // =========================================================================
    // 7. REKAP PERJALANAN DINAS BPK — PDF F4 LANDSCAPE + KOP SURAT RESMI
    // =========================================================================
    if (request.type === 'bpk') {
      const { rows, periodeLabel } = request;
      const sekretaris = resolveSignatory('Sekretariat', pegawai);
      const sumNum = (val: number | '') => (typeof val === 'number' ? val : 0);
      const totSppd = rows.reduce((s, r) => s + sumNum(r.jumlahSppd), 0);
      const totTiket = rows.reduce((s, r) => s + sumNum(r.hargaTiketBerangkat), 0);
      const totHotel = rows.reduce((s, r) => s + sumNum(r.biayaHotel), 0);
      const totHarian = rows.reduce((s, r) => s + sumNum(r.uangHarian), 0);
      const totRep = rows.reduce((s, r) => s + sumNum(r.representasi), 0);
      const totLokal = rows.reduce((s, r) => s + sumNum(r.biayaLokal), 0);

      return (
        <div className="f4-sheet-landscape print-f4-landscape font-spd text-black">
          <KopSuratInstansiResmi compact />
          <div className="text-center mb-3 leading-snug">
            <div className="text-[11pt] font-bold uppercase">
              REKAPITULASI PERJALANAN DINAS (FORMAT PEMERIKSAAN BPK)
            </div>
            <div className="text-[10pt] font-bold uppercase">{periodeLabel}</div>
          </div>

          <table className="w-full table-fixed border-collapse text-[7.6pt]">
            <colgroup>
              <col style={{ width: '24px' }} />
              <col style={{ width: '108px' }} />
              <col style={{ width: '170px' }} />
              <col style={{ width: '122px' }} />
              <col style={{ width: '74px' }} />
              <col style={{ width: '74px' }} />
              <col style={{ width: '74px' }} />
              <col style={{ width: '28px' }} />
              <col style={{ width: '64px' }} />
              <col style={{ width: '60px' }} />
              <col style={{ width: '64px' }} />
              <col style={{ width: '58px' }} />
              <col style={{ width: '68px' }} />
              <col style={{ width: '52px' }} />
            </colgroup>
            <thead className="table-header-group">
              <tr style={{ backgroundColor: '#d9d9d9' }} className="font-bold text-center">
                <th className="border border-black py-1.5 px-1">NO</th>
                <th className="border border-black py-1.5 px-1">NO SURAT TUGAS</th>
                <th className="border border-black py-1.5 px-1">NAMA KEGIATAN</th>
                <th className="border border-black py-1.5 px-1">NAMA (TANPA GELAR)</th>
                <th className="border border-black py-1.5 px-1">TUJUAN</th>
                <th className="border border-black py-1.5 px-1">BERANGKAT</th>
                <th className="border border-black py-1.5 px-1">PULANG</th>
                <th className="border border-black py-1.5 px-0.5">HARI</th>
                <th className="border border-black py-1.5 px-1">UANG HARIAN</th>
                <th className="border border-black py-1.5 px-1">TIKET</th>
                <th className="border border-black py-1.5 px-1">HOTEL</th>
                <th className="border border-black py-1.5 px-1">LOKAL / REP</th>
                <th className="border border-black py-1.5 px-1">JUMLAH SPPD</th>
                <th className="border border-black py-1.5 px-1">STATUS</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="border border-black py-6 text-center text-[9pt]">
                    Tidak ada data perjalanan dinas pada periode terpilih.
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={i} className="print-avoid-break">
                    <td className="border border-black py-1 px-1 text-center align-top">
                      {r.isFirstInGroup ? r.groupNo : ''}
                    </td>
                    <td className="border border-black py-1 px-1 align-top doc-wrap-text">
                      {r.isFirstInGroup ? r.nomorSt : ''}
                    </td>
                    <td className="border border-black py-1 px-1 align-top text-justify doc-wrap-text">
                      {r.isFirstInGroup ? r.namaKegiatan : ''}
                    </td>
                    <td className="border border-black py-1 px-1 align-top font-semibold doc-wrap-text">
                      {r.namaTanpaGelar}
                    </td>
                    <td className="border border-black py-1 px-1 align-top doc-wrap-text">
                      {r.daerahTujuan}
                    </td>
                    <td className="border border-black py-1 px-1 text-center align-top">
                      {r.tglBerangkat}
                    </td>
                    <td className="border border-black py-1 px-1 text-center align-top">
                      {r.tglPulang}
                    </td>
                    <td className="border border-black py-1 px-0.5 text-center align-top">
                      {r.jumlahSpd}
                    </td>
                    <td className="border border-black py-1 px-1 text-right align-top tabular-nums">
                      {typeof r.uangHarian === 'number' ? formatRupiah(r.uangHarian) : '-'}
                    </td>
                    <td className="border border-black py-1 px-1 text-right align-top tabular-nums">
                      {typeof r.hargaTiketBerangkat === 'number' ? formatRupiah(r.hargaTiketBerangkat) : '-'}
                    </td>
                    <td className="border border-black py-1 px-1 text-right align-top tabular-nums">
                      {typeof r.biayaHotel === 'number' ? formatRupiah(r.biayaHotel) : '-'}
                    </td>
                    <td className="border border-black py-1 px-1 text-right align-top tabular-nums">
                      {sumNum(r.biayaLokal) + sumNum(r.representasi) > 0
                        ? formatRupiah(sumNum(r.biayaLokal) + sumNum(r.representasi))
                        : '-'}
                    </td>
                    <td className="border border-black py-1 px-1 text-right align-top font-bold tabular-nums">
                      {typeof r.jumlahSppd === 'number' ? formatRupiah(r.jumlahSppd) : '-'}
                    </td>
                    <td
                      className="border border-black py-1 px-1 text-center align-top font-bold"
                      style={{
                        backgroundColor: r.statusPembayaran === 'DIBAYAR' ? '#bbf7d0' : '#fecaca',
                      }}
                    >
                      {r.statusPembayaran}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {/* TOTAL KESELURUHAN + Blok Tanda Tangan disatukan di 1 tbody agar TTD tidak pernah terpisah ke halaman kosong */}
            <tbody className="print-avoid-break">
              <tr style={{ backgroundColor: '#fef3c7' }} className="font-bold">
                <td colSpan={8} className="border border-black py-1.5 px-2 text-right">
                  TOTAL KESELURUHAN
                </td>
                <td className="border border-black py-1.5 px-1 text-right tabular-nums">
                  {formatRupiah(totHarian)}
                </td>
                <td className="border border-black py-1.5 px-1 text-right tabular-nums">
                  {formatRupiah(totTiket)}
                </td>
                <td className="border border-black py-1.5 px-1 text-right tabular-nums">
                  {formatRupiah(totHotel)}
                </td>
                <td className="border border-black py-1.5 px-1 text-right tabular-nums">
                  {formatRupiah(totLokal + totRep)}
                </td>
                <td className="border border-black py-1.5 px-1 text-right tabular-nums">
                  {formatRupiah(totSppd)}
                </td>
                <td className="border border-black py-1.5 px-1" />
              </tr>
              <tr>
                <td colSpan={14} className="border-0 pt-5 pb-1">
                  <div className="grid grid-cols-2 gap-12 px-12 text-center text-[9.3pt] leading-[1.35]">
                    <div>
                      <div>Mengetahui</div>
                      <div>Sekretaris KPU Kabupaten Sukabumi</div>
                      <div className="h-[48px]" />
                      <div className="font-bold whitespace-nowrap">{sekretaris.namaTtd}</div>
                      <div className="whitespace-nowrap">{sekretaris.barisNip}</div>
                    </div>
                    <div>
                      <div>Cisaat, {todayStr}</div>
                      <div>Pejabat Pembuat Komitmen</div>
                      <div className="h-[48px]" />
                      <div className="font-bold whitespace-nowrap">{satker.defaultPpkName}</div>
                      <div className="whitespace-nowrap">NIP. {satker.defaultPpkNip}</div>
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    return null;
  }

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 print-root">
      {request.type !== 'bundel' && (
        <style>{`@media print { @page { size: ${paperConfig.sizeCss}; margin: ${paperConfig.marginCss}; } }`}</style>
      )}
      <div
        className={`bg-slate-200 sm:rounded-2xl shadow-2xl w-full h-full sm:h-auto ${
          paperConfig.isLandscape ? 'sm:max-w-[1280px]' : 'sm:max-w-5xl'
        } sm:max-h-[94vh] flex flex-col overflow-hidden print-root`}
      >
        <div className="no-print px-3.5 sm:px-5 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-semibold truncate">Pratinjau Cetak</span>
            <span className="hidden md:inline text-xs font-medium px-2.5 py-1 rounded-full bg-white/10 text-slate-200 shrink-0">
              {paperConfig.label}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Kontrol Zoom Pratinjau (sangat membantu di HP & laptop layar kecil) */}
            <div className="flex items-center bg-white/10 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setPreviewZoom((z) => Math.max(45, z - 15))}
                className="w-7 h-7 rounded-md hover:bg-white/15 flex items-center justify-center"
                title="Perkecil Pratinjau"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewZoom(100)}
                className="px-1.5 text-xs font-mono font-semibold"
                title="Reset 100%"
              >
                {previewZoom}%
              </button>
              <button
                type="button"
                onClick={() => setPreviewZoom((z) => Math.min(130, z + 15))}
                className="w-7 h-7 rounded-md hover:bg-white/15 flex items-center justify-center"
                title="Perbesar Pratinjau"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={handlePrintNow}
              className="px-3 sm:px-4 py-2 rounded-lg bg-[#811317] hover:bg-[#9c1a1f] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> <span className="hidden sm:inline">Cetak / Simpan PDF</span>
              <span className="sm:hidden">Cetak</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="print-preview-stage p-3 sm:p-6 overflow-auto flex-1 bg-slate-200 print-root">
          <div
            className="print-root print-zoom-reset origin-top-left"
            style={previewZoom !== 100 ? { zoom: previewZoom / 100 } : undefined}
          >
            {renderContent()}
          </div>
        </div>
      </div>
    </div>
  );
}
