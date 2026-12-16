'use client';

import { Printer, X } from 'lucide-react';
import {
  cariUserDiList,
  formatRupiah,
  formatTanggalIndo,
  formatTanggalSingkat,
  hitungLamaHari,
  parseDaftarPeserta,
  resolveSignatory,
  sortPesertaByHierarki,
  terbilang,
} from '@/lib/perdana';
import type { BpkRow } from '@/lib/excel';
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
  | { type: 'rpd' | 'kuitansi'; pembayaran: PembayaranItem }
  | { type: 'bpk'; rows: BpkRow[]; meta: { periode: string; bulan: string; tahun: string } };

interface Props {
  request: PrintRequest | null;
  satker: SatkerConfig;
  pegawai: PegawaiItem[];
  allPengajuan: PengajuanItem[];
  allPembayaran?: PembayaranItem[];
  onClose: () => void;
}

/**
 * Kop Surat Resmi KPU Kabupaten Sukabumi sesuai KOP_SURAT_KPU.pdf
 * Digunakan pada Surat Tugas (ST) ukuran F4 (215 × 330 mm).
 */
function KopSuratResmiST() {
  return (
    <div className="text-center mb-7">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo/kpu-logo.jpg"
        alt="Logo Komisi Pemilihan Umum"
        className="w-[66px] h-[74px] mx-auto object-contain mb-2"
      />
      <div className="font-spd text-[12.5pt] leading-[1.28] tracking-[0.02em] font-normal text-black uppercase">
        <div>KOMISI PEMILIHAN UMUM</div>
        <div>KABUPATEN SUKABUMI</div>
      </div>
    </div>
  );
}

/**
 * Kop Surat Institusi untuk dokumen pendukung (Laporan, RPD, BPK)
 */
function KopSuratKpu({ satker }: { satker: SatkerConfig }) {
  return (
    <div className="border-b-[3px] border-double border-slate-900 pb-3 mb-5 flex items-center justify-center gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo/kpu-logo.jpg"
        alt="Logo KPU"
        className="w-12 h-14 object-contain shrink-0"
      />
      <div className="text-center">
        <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-slate-800">
          KOMISI PEMILIHAN UMUM REPUBLIK INDONESIA
        </div>
        <div className="text-base font-extrabold uppercase tracking-wide text-slate-900 mt-0.5">
          {satker.name}
        </div>
        <div className="text-[11px] text-slate-600 mt-0.5">
          {satker.address} • Kode Satker: {satker.code}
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
  allPembayaran = [],
  onClose,
}: Props) {
  if (!request) return null;

  const todayStr = formatTanggalSingkat(new Date().toISOString().slice(0, 10));
  const isBpk = request.type === 'bpk';
  const paperBadge = isBpk ? 'F4 Landscape (330 × 215 mm)' : 'F4 Portrait (215 × 330 mm)';

  function renderContent() {
    if (!request) return null;

    // =========================================================================
    // 1. SURAT TUGAS (ST) — FORMAT RESMI F4 + KOP SURAT KPU (ST_93 + KOP_SURAT)
    // =========================================================================
    if (request.type === 'st') {
      const p = request.pengajuan;
      const pesertaList = sortPesertaByHierarki(parseDaftarPeserta(p.peserta, pegawai), pegawai);
      const ttd = resolveSignatory(p.kategori, pegawai);
      const rawMaksud = (p.deskripsi || p.judul || '').trim();
      const maksudBahwa = /^bahwa\b/i.test(rawMaksud)
        ? rawMaksud
        : `Bahwa ${rawMaksud || p.judul}`;
      const maksudUntuk = rawMaksud.replace(/^bahwa\s+/i, '') || p.judul;
      const tglPenetapan = formatTanggalIndo(p.tglBerangkat || new Date().toISOString().slice(0, 10));

      return (
        <div className="f4-sheet f4-sheet-st print-f4-st font-surat-tugas text-[10pt] leading-[1.45] text-black">
          <KopSuratResmiST />

          <div className="text-center mb-5">
            <h1 className="text-[11.5pt] font-bold tracking-[0.04em] uppercase">SURAT TUGAS</h1>
            <p className="text-[10pt] mt-0.5">NOMOR : {p.nomorSt || '-'}</p>
          </div>

          {/* MENIMBANG & DASAR */}
          <table className="w-full table-fixed border-collapse text-[9.8pt] leading-[1.48] mb-3">
            <colgroup>
              <col style={{ width: '88px' }} />
              <col style={{ width: '16px' }} />
              <col />
            </colgroup>
            <tbody>
              <tr>
                <td className="align-top py-1">Menimbang</td>
                <td className="align-top py-1 text-center">:</td>
                <td className="align-top py-1">
                  <table className="w-full table-fixed border-collapse">
                    <colgroup>
                      <col style={{ width: '22px' }} />
                      <col />
                    </colgroup>
                    <tbody>
                      <tr>
                        <td className="align-top pb-1.5">1.</td>
                        <td className="align-top pb-1.5 text-justify doc-wrap-text">{maksudBahwa}</td>
                      </tr>
                      <tr>
                        <td className="align-top pb-2">2.</td>
                        <td className="align-top pb-2 text-justify doc-wrap-text">
                          Bahwa sehubungan dengan hal tersebut diatas angka 1 perlu ditetapkan Surat
                          Tugas {ttd.jabatanTtd} Komisi Pemilihan Umum Kabupaten Sukabumi
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>

              <tr>
                <td className="align-top pt-2">Dasar</td>
                <td className="align-top pt-2 text-center">:</td>
                <td className="align-top pt-2">
                  <table className="w-full table-fixed border-collapse">
                    <colgroup>
                      <col style={{ width: '22px' }} />
                      <col />
                    </colgroup>
                    <tbody>
                      <tr>
                        <td className="align-top pb-1">1.</td>
                        <td className="align-top pb-1 text-justify doc-wrap-text">
                          Undang-undang Nomor 1 Tahun 2004 tentang Perbendaharaan Negara;
                        </td>
                      </tr>
                      <tr>
                        <td className="align-top pb-1">2.</td>
                        <td className="align-top pb-1 text-justify doc-wrap-text">
                          Peraturan Menteri Keuangan RI Nomor 113 Tahun 2012 tentang Perjalanan Dinas
                          Dalam Negeri Bagi Pejabat Negara, Pegawai Negeri dan Pegawai Tidak Tetap;
                        </td>
                      </tr>
                      <tr>
                        <td className="align-top pb-1">3.</td>
                        <td className="align-top pb-1 text-justify doc-wrap-text">
                          Peraturan Dirjen Perbendaharaan Nomor 22 Tahun 2013 tentang Ketentuan lebih
                          Lanjut Pelaksanaan Perjalanan Dinas;
                        </td>
                      </tr>
                      <tr>
                        <td className="align-top pb-1">4.</td>
                        <td className="align-top pb-1 text-justify doc-wrap-text">
                          Peraturan Pemerintah Nomor 60 Tahun 2008 tentang Sistem Pengendalian Intern
                          Pemerintah;
                        </td>
                      </tr>
                      <tr>
                        <td className="align-top pb-1">5.</td>
                        <td className="align-top pb-1 text-justify doc-wrap-text">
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
          <div className="text-center font-bold text-[10.5pt] my-4">Memberi Tugas</div>

          {/* KEPADA & UNTUK */}
          <table className="w-full table-fixed border-collapse text-[9.8pt] leading-[1.48] mb-8">
            <colgroup>
              <col style={{ width: '88px' }} />
              <col style={{ width: '16px' }} />
              <col />
            </colgroup>
            <tbody>
              <tr>
                <td className="align-top pb-4">Kepada</td>
                <td className="align-top pb-4 text-center">:</td>
                <td className="align-top pb-4">
                  <table className="w-full table-fixed border-collapse">
                    <colgroup>
                      <col style={{ width: '22px' }} />
                      <col style={{ width: '40%' }} />
                      <col style={{ width: '32%' }} />
                      <col />
                    </colgroup>
                    <tbody>
                      {pesertaList.map((nama, idx) => {
                        const u = cariUserDiList(nama, pegawai);
                        return (
                          <tr key={idx}>
                            <td className="align-top py-0.5">{idx + 1}</td>
                            <td className="align-top py-0.5 pr-2 doc-wrap-text">
                              {u?.namaLengkap || nama}
                            </td>
                            <td className="align-top py-0.5 pr-2 doc-wrap-text">
                              / {u?.golongan || '-'}
                            </td>
                            <td className="align-top py-0.5 doc-wrap-text">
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
                <td className="align-top pt-1">Untuk</td>
                <td className="align-top pt-1 text-center">:</td>
                <td className="align-top pt-1 text-justify doc-wrap-text">{maksudUntuk}</td>
              </tr>
            </tbody>
          </table>

          {/* BLOK PENETAPAN & TANDA TANGAN */}
          <div className="flex justify-end mt-6 print-avoid-break">
            <div className="w-[285px] text-[9.8pt] leading-[1.4]">
              <table className="w-full table-fixed border-collapse mb-3">
                <colgroup>
                  <col style={{ width: '104px' }} />
                  <col style={{ width: '14px' }} />
                  <col />
                </colgroup>
                <tbody>
                  <tr>
                    <td className="py-0.5 align-top">Ditetapkan di</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5 align-top">Cisaat, Sukabumi</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 align-top">Pada Tanggal</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5 align-top">{tglPenetapan}</td>
                  </tr>
                </tbody>
              </table>

              <div className="text-center">
                <div className="font-bold uppercase">KOMISI PEMILIHAN UMUM</div>
                <div className="font-bold uppercase">KABUPATEN SUKABUMI</div>
                <div className="mt-0.5">{ttd.jabatanTtd}</div>
                <div className="h-[68px]" />
                <div className="font-bold underline">{ttd.namaTtd}</div>
                <div className="text-[9.5pt] mt-0.5">{ttd.barisNip || '-'}</div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 2. SURAT PERJALANAN DINAS (SPD) — 2 HALAMAN F4 PER PESERTA (SPD_93.pdf)
    // =========================================================================
    if (request.type === 'sppd') {
      const p = request.pengajuan;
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
                {/* HALAMAN 1 (DEPAN) SPD — F4                                */}
                {/* --------------------------------------------------------- */}
                <div className="f4-sheet f4-sheet-spd print-f4-spd font-spd text-[9.5pt] leading-[1.35] text-black print-page-break">
                  {/* Header Atas: Metadata kanan + Nama & Alamat Satker kiri */}
                  <div className="flex justify-end mb-2">
                    <table className="w-[48%] table-fixed border-collapse text-[9pt]">
                      <colgroup>
                        <col style={{ width: '90px' }} />
                        <col style={{ width: '14px' }} />
                        <col />
                      </colgroup>
                      <tbody>
                        <tr>
                          <td className="py-0.5">Lembar Ke</td>
                          <td className="py-0.5">:</td>
                          <td className="py-0.5" />
                        </tr>
                        <tr>
                          <td className="py-0.5">Kode No</td>
                          <td className="py-0.5">:</td>
                          <td className="py-0.5" />
                        </tr>
                        <tr>
                          <td className="pt-2.5 pb-0.5">Nomor</td>
                          <td className="pt-2.5 pb-0.5">:</td>
                          <td className="pt-2.5 pb-0.5 doc-wrap-text">{nomorDokumen}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="w-[52%] text-center -mt-3 mb-4">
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

                  {/* Judul SPD */}
                  <div className="text-center mb-3">
                    <h1 className="text-[12pt] font-bold uppercase tracking-[0.02em]">
                      SURAT PERJALANAN DINAS (SPD)
                    </h1>
                  </div>

                  {/* Tabel Utama 10 Baris (4 Kolom Presisi: No | Label | : | Nilai) */}
                  <table className="spd-table text-[9.2pt]">
                    <colgroup>
                      <col style={{ width: '26px' }} />
                      <col style={{ width: '43%' }} />
                      <col style={{ width: '14px' }} />
                      <col />
                    </colgroup>
                    <tbody>
                      {/* 1 */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-1.5 text-center align-top">1</td>
                        <td className="border-r border-black px-2 py-1.5 align-top">
                          Pejabat Pembuat Komitmen
                        </td>
                        <td className="pl-1.5 py-1.5 align-top">:</td>
                        <td className="pr-2 py-1.5 align-top doc-wrap-text">{ppkName}</td>
                      </tr>

                      {/* 2 */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-1.5 text-center align-top">2</td>
                        <td className="border-r border-black px-2 py-1.5 align-top">
                          Nama/NIP Pegawai yang diperintahkan
                        </td>
                        <td className="pl-1.5 py-1.5 align-top">:</td>
                        <td className="pr-2 py-1.5 align-top doc-wrap-text">
                          {u?.namaLengkap || nama} / {u?.gigit || '-'}
                        </td>
                      </tr>

                      {/* 3a */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-1.5 text-center align-top">3</td>
                        <td className="border-r border-black px-2 py-1.5 align-top">
                          a. &nbsp;Pangkat dan Golongan Ruang
                        </td>
                        <td className="pl-1.5 py-1.5 align-top">:</td>
                        <td className="pr-2 py-1.5 align-top doc-wrap-text">
                          a. &nbsp;/ {u?.golongan || '-'}
                        </td>
                      </tr>

                      {/* Spacer dotted row matching SPD_93 */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black h-[18px]" />
                        <td className="border-r border-black h-[18px]" />
                        <td colSpan={2} className="h-[18px]" />
                      </tr>

                      {/* 3b */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-1.5" />
                        <td className="border-r border-black px-2 py-1.5 align-top">
                          b. &nbsp;Jabatan
                        </td>
                        <td className="pl-1.5 py-1.5 align-top">:</td>
                        <td className="pr-2 py-1.5 align-top doc-wrap-text">
                          b. &nbsp;/ {u?.jabatan || '-'}
                        </td>
                      </tr>

                      {/* Instansi */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-1.5" />
                        <td className="border-r border-black px-2 py-1.5 align-top">
                          <span className="pl-5">Instansi</span>
                        </td>
                        <td className="pl-1.5 py-1.5 align-top">:</td>
                        <td className="pr-2 py-1.5 align-top doc-wrap-text">
                          Komisi Pemilihan Umum Kabupaten Sukabumi
                        </td>
                      </tr>

                      {/* 3c */}
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-1.5" />
                        <td className="border-r border-black px-2 py-1.5 align-top">
                          c. &nbsp;Tingkat Biaya Perjalanan Dinas
                        </td>
                        <td className="pl-1.5 py-1.5 align-top">:</td>
                        <td className="pr-2 py-1.5 align-top doc-wrap-text">
                          c. &nbsp;{tingkatBiaya}
                        </td>
                      </tr>

                      {/* 4 */}
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-3 text-center align-middle">4</td>
                        <td className="border-r border-black px-2 py-3 align-middle">
                          Maksud Perjalanan Dinas
                        </td>
                        <td className="pl-1.5 py-3 align-middle">:</td>
                        <td className="pr-2.5 py-3 align-middle italic text-justify doc-wrap-text leading-[1.4]">
                          {maksudBahwa}
                        </td>
                      </tr>

                      {/* 5 */}
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-1.5 text-center align-top">5</td>
                        <td className="border-r border-black px-2 py-1.5 align-top">
                          Alat angkutan yang dipergunakan
                        </td>
                        <td className="pl-1.5 py-1.5 align-top">:</td>
                        <td className="pr-2 py-1.5 align-top doc-wrap-text">
                          {p.transportasi || 'Transportasi Darat'}
                        </td>
                      </tr>

                      {/* 6a */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-1.5 text-center align-top">6</td>
                        <td className="border-r border-black px-2 py-1.5 align-top">
                          a. &nbsp;Tempat Berangkat
                        </td>
                        <td className="pl-1.5 py-1.5 align-top">:</td>
                        <td className="pr-2 py-1.5 align-top">a. &nbsp;Cisaat</td>
                      </tr>

                      {/* 6b */}
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-1.5" />
                        <td className="border-r border-black px-2 py-1.5 align-top">
                          b. &nbsp;Tempat Tujuan
                        </td>
                        <td className="pl-1.5 py-1.5 align-top">:</td>
                        <td className="pr-2 py-1.5 align-top doc-wrap-text">
                          b. &nbsp;{p.tujuan}
                        </td>
                      </tr>

                      {/* 7a */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-1.5 text-center align-top">7</td>
                        <td className="border-r border-black px-2 py-1.5 align-top">
                          a. &nbsp;Lamanya Perjalanan Dinas
                        </td>
                        <td className="pl-1.5 py-1.5 align-top">:</td>
                        <td className="pr-2 py-1.5 align-top">a. &nbsp;{lamaHari} Hari</td>
                      </tr>

                      {/* 7b */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-1.5" />
                        <td className="border-r border-black px-2 py-1.5 align-top">
                          b. &nbsp;Tanggal berangkat
                        </td>
                        <td className="pl-1.5 py-1.5 align-top">:</td>
                        <td className="pr-2 py-1.5 align-top">b. &nbsp;{tglBerangkatIndo}</td>
                      </tr>

                      {/* 7c */}
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-1.5" />
                        <td className="border-r border-black px-2 py-1.5 align-top">
                          c. &nbsp;Tanggal harus kembali/tiba di tempat baru
                        </td>
                        <td className="pl-1.5 py-1.5 align-top">:</td>
                        <td className="pr-2 py-1.5 align-top">c. &nbsp;{tglKembaliIndo}</td>
                      </tr>

                      {/* 8 Pengikut */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-1 text-center align-middle">8</td>
                        <td className="border-r border-black px-2 py-1 text-center">
                          Pengikut : &nbsp;N a m a
                        </td>
                        <td colSpan={2} className="px-2 py-1">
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
                          <td className="border-r border-black px-1 py-0.5 h-[19px]" />
                          <td className="border-r border-black px-2 py-0.5 text-[9pt] h-[19px]">
                            {num}
                          </td>
                          <td colSpan={2} className="px-2 py-0.5 h-[19px]" />
                        </tr>
                      ))}

                      {/* 9 Pembebanan Anggaran */}
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-1 text-center align-top">9</td>
                        <td className="border-r border-black px-2 py-1 align-top">
                          Pembebanan Anggaran
                        </td>
                        <td colSpan={2} className="px-2 py-1" />
                      </tr>
                      <tr className="spd-row-dotted">
                        <td className="border-r border-black px-1 py-1" />
                        <td className="border-r border-black px-2 py-1 align-top">
                          a. &nbsp;Instansi
                        </td>
                        <td className="pl-1.5 py-1 align-top">:</td>
                        <td className="pr-2 py-1 align-top">a. &nbsp;Komisi Pemilihan Umum</td>
                      </tr>
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-1" />
                        <td className="border-r border-black px-2 py-1 align-top">b. &nbsp;Akun</td>
                        <td className="pl-1.5 py-1 align-top">:</td>
                        <td className="pr-2 py-1 align-top doc-wrap-text">
                          b. &nbsp;{akunBelanja}
                        </td>
                      </tr>

                      {/* 10 Keterangan lain-lain */}
                      <tr className="spd-row-solid">
                        <td className="border-r border-black px-1 py-3 text-center align-middle">
                          10
                        </td>
                        <td className="border-r border-black px-2 py-3 align-middle">
                          Keterangan lain-lain
                        </td>
                        <td className="pl-1.5 py-3 align-middle">:</td>
                        <td className="pr-2.5 py-3 align-middle text-justify doc-wrap-text leading-[1.4]">
                          {maksudBahwa}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Blok Tanda Tangan PPK (Kanan Bawah) */}
                  <div className="flex justify-end mt-4 print-avoid-break">
                    <div className="w-[295px] text-[9.2pt] leading-[1.35]">
                      <table className="w-full table-fixed border-collapse mb-3">
                        <colgroup>
                          <col style={{ width: '100px' }} />
                          <col style={{ width: '12px' }} />
                          <col />
                        </colgroup>
                        <tbody>
                          <tr>
                            <td className="py-0.5">Dikeluarkan di</td>
                            <td className="py-0.5">:</td>
                            <td className="py-0.5 font-bold">S u k a b u m i</td>
                          </tr>
                          <tr>
                            <td className="py-0.5">Tanggal</td>
                            <td className="py-0.5">:</td>
                            <td className="py-0.5">{tglBerangkatIndo}</td>
                          </tr>
                        </tbody>
                      </table>

                      <div className="text-center">
                        <div>KOMISI PEMILIHAN UMUM</div>
                        <div>KABUPATEN SUKABUMI</div>
                        <div>Pejabat Pembuat Komitmen,</div>
                        <div className="h-[58px]" />
                        <div className="font-bold underline">{ppkName}</div>
                        <div>NIP. {ppkNip}</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* --------------------------------------------------------- */}
                {/* HALAMAN 2 (BELAKANG — LAMPIRAN SPD I-VII) — F4            */}
                {/* --------------------------------------------------------- */}
                <div
                  className={`f4-sheet f4-sheet-spd print-f4-spd font-spd text-[9pt] leading-[1.32] text-black ${
                    !isLast ? 'print-page-break' : ''
                  }`}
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
                          <div className="px-2.5 py-2 text-center">
                            <div className="font-bold">Sekretaris</div>
                            <div className="h-[46px]" />
                            <div className="font-bold underline">{sekretaris.namaTtd}</div>
                            <div>{sekretaris.barisNip}</div>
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
                          <div className="h-[44px]" />
                          <div className="text-center text-[8.4pt]">
                            <div>(______________________)</div>
                            <div>NIP. …………………………</div>
                          </div>
                        </td>
                        <td className="border border-black px-2.5 py-2 align-top">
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
                          <div className="h-[28px]" />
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
                            <div className="h-[42px]" />
                            <div className="text-center text-[8.4pt]">
                              <div>(______________________)</div>
                              <div>NIP. …………………………</div>
                            </div>
                          </td>
                          <td className="border border-black px-2.5 py-2 align-top">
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
                            <div className="h-[26px]" />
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
                                <td className="align-top py-0.5">Cisaat, Sukabumi</td>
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
                          <div className="text-center mt-2">
                            <div className="font-bold">Pejabat Pembuat Komitmen</div>
                            <div className="h-[44px]" />
                            <div className="font-bold underline">{ppkName}</div>
                            <div>NIP. {ppkNip}</div>
                          </div>
                        </td>
                        <td className="border border-black px-2.5 py-2 align-top">
                          <p className="text-[8.7pt] leading-snug text-justify">
                            Telah diperiksa dengan keterangan bahwa perjalanan tersebut atas
                            perintahnya dan semata-mata untuk kepentingan jabatan dalam waktu yang
                            sesingkat-singkatnya.
                          </p>
                          <div className="text-center mt-5">
                            <div className="font-bold">Pejabat Pembuat Komitmen</div>
                            <div className="h-[44px]" />
                            <div className="font-bold underline">{ppkName}</div>
                            <div>NIP. {ppkNip}</div>
                          </div>
                        </td>
                      </tr>

                      {/* ROW VII */}
                      <tr>
                        <td colSpan={2} className="border border-black px-2 py-1 text-[8.7pt]">
                          VII &nbsp;Catatan Lain-lain
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* PERHATIAN */}
                  <div className="mt-2.5 text-[8.4pt] leading-[1.35]">
                    <div className="font-bold">VII &nbsp;PERHATIAN</div>
                    <p className="pl-6 text-justify mt-0.5">
                      PPK yang menerbitkan SPD, pegawai yang melakukan perjalanan dinas, para
                      pejabat yang mengesahkan tanggal berangkat/tiba, serta bendahara pengeluaran
                      bertanggung jawab berdasarkan peraturan-peraturan Keuangan Negara apabila
                      negara menderita rugi akibat kesalahan, kelalaian, dan kealpaannya.
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // =========================================================================
    // 3. LAPORAN PERJALANAN DINAS (DRAFT) — F4
    // =========================================================================
    if (request.type === 'laporan') {
      const l = request.laporan;
      const codes = l.pengajuanIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const trips = allPengajuan.filter((p) => codes.includes(p.kodePengajuan));
      const nomorStGabungan = trips.map((t) => t.nomorSt || '-').join(' & ');
      const tujuanGabungan = [...new Set(trips.map((t) => t.tujuan))].join(' dan ');
      const waktuGabungan = trips
        .map((t) =>
          t.tglBerangkat === t.tglKembali
            ? formatTanggalIndo(t.tglBerangkat)
            : `${formatTanggalIndo(t.tglBerangkat)} s.d. ${formatTanggalIndo(t.tglKembali)}`
        )
        .join(' dan ');
      const totalHari = trips.reduce((acc, t) => acc + hitungLamaHari(t.tglBerangkat, t.tglKembali), 0);

      const rawPeserta = trips.flatMap((t) => parseDaftarPeserta(t.peserta, pegawai));
      const uniqueSorted = sortPesertaByHierarki([...new Set(rawPeserta)], pegawai);
      const perwakilanUser = uniqueSorted[0] ? cariUserDiList(uniqueSorted[0], pegawai) : null;
      const isFotoImage = Boolean(l.fotoDocId && /\.(jpg|jpeg|png|webp)$/i.test(l.fotoFileName || ''));

      return (
        <div className="f4-sheet print-f4-portrait text-[12px] leading-relaxed text-slate-900">
          <KopSuratKpu satker={satker} />
          <div className="text-center mb-5">
            <h1 className="text-base font-extrabold underline uppercase">LAPORAN PERJALANAN DINAS</h1>
            <p className="text-xs text-slate-600 mt-0.5">Nomor Surat Tugas: {nomorStGabungan || '-'}</p>
          </div>

          <table className="w-full text-xs mb-5 border-collapse">
            <tbody>
              <tr>
                <td className="py-1 w-44 font-semibold align-top">1. Nama Kegiatan</td>
                <td className="py-1 w-4 align-top">:</td>
                <td className="py-1 font-bold">{l.judulGabungan}</td>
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
                          <strong>{u?.namaLengkap || nama}</strong>
                          {u?.gigit && u.gigit !== '-' ? ` (NIP. ${u.gigit})` : ''}
                        </li>
                      );
                    })}
                  </ol>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="mb-5">
            <h2 className="text-xs font-bold uppercase mb-2">5. Uraian &amp; Hasil Pelaksanaan Kegiatan</h2>
            <div className="whitespace-pre-line text-justify border border-slate-300 rounded-lg p-3.5 text-xs bg-slate-50/40">
              {l.deskripsi}
            </div>
          </div>

          {isFotoImage && l.fotoDocId && (
            <div className="mb-6 print-avoid-break">
              <h2 className="text-xs font-bold uppercase mb-2">6. Dokumentasi Kegiatan</h2>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/documents/${l.fotoDocId}`}
                alt="Dokumentasi Kegiatan"
                className="max-h-72 rounded-lg border border-slate-300 object-contain mx-auto"
              />
            </div>
          )}

          <div className="flex justify-end mt-8 print-avoid-break">
            <div className="w-64 text-center text-xs">
              <p>
                {satker.city}, {todayStr}
              </p>
              <p className="font-semibold mt-0.5">Yang Melaporkan,</p>
              <div className="h-16" />
              <p className="font-bold underline">{perwakilanUser?.namaLengkap || uniqueSorted[0] || '-'}</p>
              {perwakilanUser?.gigit && perwakilanUser.gigit !== '-' && (
                <p className="text-[11px]">NIP. {perwakilanUser.gigit}</p>
              )}
            </div>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 4. RPD (Per Participant) — F4
    // =========================================================================
    if (request.type === 'rpd') {
      const m = request.pembayaran;
      return (
        <div>
          {m.detailBiaya.map((pst, idx) => {
            const isLast = idx === m.detailBiaya.length - 1;
            return (
              <div
                key={idx}
                className={`f4-sheet print-f4-portrait text-[11.5px] leading-relaxed text-slate-900 ${
                  !isLast ? 'print-page-break' : ''
                }`}
              >
                <KopSuratKpu satker={satker} />
                <div className="text-center mb-4">
                  <h1 className="text-sm font-extrabold underline uppercase">
                    RINCIAN BIAYA PERJALANAN DINAS (RPD)
                  </h1>
                  <p className="text-[11px] mt-0.5">
                    Lampiran SPD Nomor: {m.nomorSt || '-'} • {m.sumberDana} (MAK {m.akunBelanja})
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs mb-4 bg-slate-50 p-3 rounded border border-slate-200">
                  <div>
                    <strong>Nama Pelaksana:</strong> {pst.nama}
                  </div>
                  <div>
                    <strong>NIP:</strong> {pst.nip}
                  </div>
                  <div>
                    <strong>Kegiatan:</strong> {m.judulPengajuan}
                  </div>
                  <div>
                    <strong>Kode KRO/RO:</strong> {m.kodeKegiatan}
                  </div>
                </div>

                <table className="w-full border-collapse border border-slate-800 text-xs mb-4">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-800 py-2 px-2 w-10 text-center">No</th>
                      <th className="border border-slate-800 py-2 px-3 text-left">Perincian Biaya (PMK SBM)</th>
                      <th className="border border-slate-800 py-2 px-3 text-right w-40">Jumlah (Rp)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-800 py-1.5 px-2 text-center">1</td>
                      <td className="border border-slate-800 py-1.5 px-3">Uang Harian Perjalanan Dinas</td>
                      <td className="border border-slate-800 py-1.5 px-3 text-right tabular-nums">
                        {formatRupiah(pst.harian)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-800 py-1.5 px-2 text-center">2</td>
                      <td className="border border-slate-800 py-1.5 px-3">Biaya Tiket Transportasi (PP)</td>
                      <td className="border border-slate-800 py-1.5 px-3 text-right tabular-nums">
                        {formatRupiah(pst.transport)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-800 py-1.5 px-2 text-center">3</td>
                      <td className="border border-slate-800 py-1.5 px-3">Biaya BBM / Tol / Transport Lokal</td>
                      <td className="border border-slate-800 py-1.5 px-3 text-right tabular-nums">
                        {formatRupiah(pst.bensin)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-800 py-1.5 px-2 text-center">4</td>
                      <td className="border border-slate-800 py-1.5 px-3">Biaya Penginapan / Hotel (At-Cost)</td>
                      <td className="border border-slate-800 py-1.5 px-3 text-right tabular-nums">
                        {formatRupiah(pst.hotel)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-800 py-1.5 px-2 text-center">5</td>
                      <td className="border border-slate-800 py-1.5 px-3">Uang Representasi</td>
                      <td className="border border-slate-800 py-1.5 px-3 text-right tabular-nums">
                        {formatRupiah(pst.representasi)}
                      </td>
                    </tr>
                    <tr className="bg-slate-100 font-bold">
                      <td colSpan={2} className="border border-slate-800 py-2 px-3 text-right">
                        JUMLAH TOTAL
                      </td>
                      <td className="border border-slate-800 py-2 px-3 text-right tabular-nums">
                        {formatRupiah(pst.total)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <p className="text-xs italic mb-6">
                  Terbilang: <strong>{terbilang(pst.total)} Rupiah</strong>
                </p>

                <div className="grid grid-cols-3 gap-4 text-center text-[11px] mt-6 print-avoid-break">
                  <div>
                    <p>Mengetahui / Setuju Dibayar,</p>
                    <p className="font-bold">Pejabat Pembuat Komitmen</p>
                    <div className="h-16" />
                    <p className="font-bold underline">{m.namaPpk}</p>
                    <p>NIP. {m.nipPpk}</p>
                  </div>
                  <div>
                    <p>Telah dibayar sejumlah {formatRupiah(pst.total)}</p>
                    <p className="font-bold">Bendahara Pengeluaran</p>
                    <div className="h-16" />
                    <p className="font-bold underline">{m.namaBendahara}</p>
                    <p>NIP. {m.nipBendahara}</p>
                  </div>
                  <div>
                    <p>
                      {satker.city}, {todayStr}
                    </p>
                    <p className="font-bold">Yang Menerima</p>
                    <div className="h-16" />
                    <p className="font-bold underline">{pst.nama}</p>
                    <p>NIP. {pst.nip}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // =========================================================================
    // 5. KUITANSI (Per Participant) — F4
    // =========================================================================
    if (request.type === 'kuitansi') {
      const m = request.pembayaran;
      return (
        <div>
          {m.detailBiaya.map((pst, idx) => {
            const isLast = idx === m.detailBiaya.length - 1;
            return (
              <div
                key={idx}
                className={`f4-sheet print-f4-portrait text-[12px] leading-relaxed text-slate-900 ${
                  !isLast ? 'print-page-break' : ''
                }`}
              >
                <div className="border-2 border-slate-900 p-6">
                  <div className="flex justify-between text-[11px] mb-3 border-b border-slate-300 pb-2">
                    <div>
                      <div>Tahun Anggaran: {new Date().getFullYear()}</div>
                      <div>Sumber Dana: {m.sumberDana}</div>
                    </div>
                    <div className="text-right">
                      <div>MAK: {m.akunBelanja}</div>
                      <div>
                        No. Bukti: {m.kodePembayaran}/{idx + 1}
                      </div>
                    </div>
                  </div>

                  <h1 className="text-center text-base font-extrabold underline uppercase tracking-widest mb-5">
                    KUITANSI / BUKTI PEMBAYARAN
                  </h1>

                  <table className="w-full text-xs mb-5">
                    <tbody>
                      <tr>
                        <td className="py-1.5 w-44 font-semibold align-top">Sudah Terima Dari</td>
                        <td className="py-1.5 w-4 align-top">:</td>
                        <td className="py-1.5">
                          Kuasa Pengguna Anggaran / Pejabat Pembuat Komitmen {satker.name}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 font-semibold align-top">Uang Sebesar</td>
                        <td className="py-1.5 align-top">:</td>
                        <td className="py-1.5 font-bold text-sm">{formatRupiah(pst.total)}</td>
                      </tr>
                      <tr>
                        <td className="py-1.5 font-semibold align-top">Terbilang</td>
                        <td className="py-1.5 align-top">:</td>
                        <td className="py-1.5 italic font-semibold bg-slate-100 px-2 rounded">
                          {terbilang(pst.total)} Rupiah
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 font-semibold align-top">Untuk Pembayaran</td>
                        <td className="py-1.5 align-top">:</td>
                        <td className="py-1.5 text-justify">
                          Biaya Perjalanan Dinas dalam rangka <strong>{m.judulPengajuan}</strong> ke{' '}
                          {m.tujuanPengajuan} berdasarkan Surat Tugas Nomor {m.nomorSt || '-'}.
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="grid grid-cols-3 gap-4 text-center text-[11px] mt-8 print-avoid-break">
                    <div>
                      <p>Setuju dibebankan pada mata anggaran berkenaan,</p>
                      <p className="font-bold">Pejabat Pembuat Komitmen</p>
                      <div className="h-16" />
                      <p className="font-bold underline">{m.namaPpk}</p>
                      <p>NIP. {m.nipPpk}</p>
                    </div>
                    <div>
                      <p>Lunas dibayar tanggal {todayStr}</p>
                      <p className="font-bold">Bendahara Pengeluaran</p>
                      <div className="h-16" />
                      <p className="font-bold underline">{m.namaBendahara}</p>
                      <p>NIP. {m.nipBendahara}</p>
                    </div>
                    <div>
                      <p>
                        {satker.city}, {todayStr}
                      </p>
                      <p className="font-bold">Penerima Uang</p>
                      <div className="h-16" />
                      <p className="font-bold underline">{pst.nama}</p>
                      <p>NIP. {pst.nip}</p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // =========================================================================
    // 6. REKAPITULASI BPK (F4 Landscape PDF)
    // =========================================================================
    if (request.type === 'bpk') {
      const { rows, meta } = request;
      const totTiket = rows.reduce((s, r) => s + r.hargaTiketBerangkat, 0);
      const totHotel = rows.reduce((s, r) => s + r.biayaHotel, 0);
      const totHarian = rows.reduce((s, r) => s + r.uangHarian, 0);
      const totRep = rows.reduce((s, r) => s + r.representasi, 0);
      const totLokal = rows.reduce((s, r) => s + r.biayaLokal, 0);

      return (
        <div className="print-f4-landscape bg-white p-6 md:p-8 shadow-sm border border-slate-200 text-[10px] text-slate-900">
          <KopSuratKpu satker={satker} />
          <div className="text-center mb-4">
            <h1 className="text-sm font-extrabold uppercase">
              REKAPITULASI PERJALANAN DINAS (FORMAT PEMERIKSAAN BPK)
            </h1>
            <p className="text-xs text-slate-600">
              Periode: {meta.periode === 'Tahun' ? `Tahun ${meta.tahun}` : `${meta.bulan} ${meta.tahun}`}
            </p>
          </div>

          <table className="w-full border-collapse border border-slate-800 text-[9px]">
            <thead>
              <tr className="bg-blue-50 font-bold text-center">
                <th className="border border-slate-800 p-1">Kegiatan</th>
                <th className="border border-slate-800 p-1">Nama</th>
                <th className="border border-slate-800 p-1">Hari</th>
                <th className="border border-slate-800 p-1">Tujuan</th>
                <th className="border border-slate-800 p-1">Berangkat</th>
                <th className="border border-slate-800 p-1">Pulang</th>
                <th className="border border-slate-800 p-1 text-right">Tiket/Transport</th>
                <th className="border border-slate-800 p-1 text-right">Hotel</th>
                <th className="border border-slate-800 p-1 text-right">Uang Harian</th>
                <th className="border border-slate-800 p-1 text-right">Representasi</th>
                <th className="border border-slate-800 p-1 text-right">Biaya Lokal</th>
                <th className="border border-slate-800 p-1">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="border border-slate-800 p-1">{r.namaKegiatan}</td>
                  <td className="border border-slate-800 p-1">{r.nama}</td>
                  <td className="border border-slate-800 p-1 text-center">{r.jumlahSpd}</td>
                  <td className="border border-slate-800 p-1">{r.daerahTujuan}</td>
                  <td className="border border-slate-800 p-1">{r.tglBerangkat}</td>
                  <td className="border border-slate-800 p-1">{r.tglPulang}</td>
                  <td className="border border-slate-800 p-1 text-right tabular-nums">
                    {formatRupiah(r.hargaTiketBerangkat)}
                  </td>
                  <td className="border border-slate-800 p-1 text-right tabular-nums">
                    {formatRupiah(r.biayaHotel)}
                  </td>
                  <td className="border border-slate-800 p-1 text-right tabular-nums">
                    {formatRupiah(r.uangHarian)}
                  </td>
                  <td className="border border-slate-800 p-1 text-right tabular-nums">
                    {formatRupiah(r.representasi)}
                  </td>
                  <td className="border border-slate-800 p-1 text-right tabular-nums">
                    {formatRupiah(r.biayaLokal)}
                  </td>
                  <td className="border border-slate-800 p-1 text-center">{r.statusPembayaran}</td>
                </tr>
              ))}
              <tr className="bg-amber-100 font-bold">
                <td colSpan={6} className="border border-slate-800 p-1.5 text-right">
                  TOTAL KESELURUHAN
                </td>
                <td className="border border-slate-800 p-1.5 text-right tabular-nums">
                  {formatRupiah(totTiket)}
                </td>
                <td className="border border-slate-800 p-1.5 text-right tabular-nums">
                  {formatRupiah(totHotel)}
                </td>
                <td className="border border-slate-800 p-1.5 text-right tabular-nums">
                  {formatRupiah(totHarian)}
                </td>
                <td className="border border-slate-800 p-1.5 text-right tabular-nums">
                  {formatRupiah(totRep)}
                </td>
                <td className="border border-slate-800 p-1.5 text-right tabular-nums">
                  {formatRupiah(totLokal)}
                </td>
                <td className="border border-slate-800 p-1.5" />
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    return null;
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5 print-root">
      <div className="bg-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden print-root">
        <div className="no-print px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-bold uppercase tracking-wider">
              Pratinjau Cetak Dokumen Resmi PERDANA
            </span>
            <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-red-900/70 text-red-100 border border-red-700/60">
              {paperBadge}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-lg bg-[#811317] hover:bg-[#a61c21] text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> Cetak / Simpan PDF (F4)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 sm:p-6 overflow-y-auto flex-1 bg-slate-200 print-root">
          {renderContent()}
        </div>
      </div>
    </div>
  );
}
