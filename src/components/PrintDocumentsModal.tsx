'use client';

import { Printer, X } from 'lucide-react';
import {
  cariUserDiList,
  formatLamaHari,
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
  onClose: () => void;
}

function KopSuratKpu({ satker }: { satker: SatkerConfig }) {
  return (
    <div className="border-b-[3px] border-double border-slate-900 pb-3 mb-5 text-center">
      <div className="text-[11px] font-bold tracking-[0.18em] uppercase text-slate-700">
        KOMISI PEMILIHAN UMUM REPUBLIK INDONESIA
      </div>
      <div className="text-base font-extrabold uppercase tracking-wide text-slate-900 mt-0.5">
        {satker.name}
      </div>
      <div className="text-[11px] text-slate-600 mt-0.5">
        {satker.address} • Kode Satker: {satker.code}
      </div>
    </div>
  );
}

export default function PrintDocumentsModal({
  request,
  satker,
  pegawai,
  allPengajuan,
  onClose,
}: Props) {
  if (!request) return null;

  const todayStr = formatTanggalSingkat(new Date().toISOString().slice(0, 10));

  function renderContent() {
    if (!request) return null;

    // 1. SURAT TUGAS (ST)
    if (request.type === 'st') {
      const p = request.pengajuan;
      const pesertaList = sortPesertaByHierarki(parseDaftarPeserta(p.peserta, pegawai), pegawai);
      const ttd = resolveSignatory(p.kategori, pegawai);

      return (
        <div className="text-[12px] leading-relaxed text-slate-900">
          <KopSuratKpu satker={satker} />
          <div className="text-center mb-5">
            <h1 className="text-base font-extrabold underline tracking-wider uppercase">SURAT TUGAS</h1>
            <p className="text-xs font-semibold mt-0.5">Nomor: {p.nomorSt || '-'}</p>
          </div>

          <p className="mb-3 text-justify">
            Yang bertanda tangan di bawah ini {ttd.jabatanTtd} Komisi Pemilihan Umum Kabupaten Sukabumi,
            dengan ini menugaskan kepada:
          </p>

          <table className="w-full border-collapse border border-slate-800 text-xs mb-4">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-800 py-2 px-2 w-10 text-center">No</th>
                <th className="border border-slate-800 py-2 px-3 text-left">Nama / NIP</th>
                <th className="border border-slate-800 py-2 px-3 text-left">Pangkat / Golongan</th>
                <th className="border border-slate-800 py-2 px-3 text-left">Jabatan</th>
              </tr>
            </thead>
            <tbody>
              {pesertaList.map((nama, idx) => {
                const u = cariUserDiList(nama, pegawai);
                return (
                  <tr key={idx}>
                    <td className="border border-slate-800 py-1.5 px-2 text-center align-top">{idx + 1}</td>
                    <td className="border border-slate-800 py-1.5 px-3 align-top">
                      <div className="font-bold">{u?.namaLengkap || nama}</div>
                      {u?.gigit && u.gigit !== '-' && (
                        <div className="text-[11px] text-slate-600">NIP. {u.gigit}</div>
                      )}
                    </td>
                    <td className="border border-slate-800 py-1.5 px-3 align-top">{u?.golongan || '-'}</td>
                    <td className="border border-slate-800 py-1.5 px-3 align-top">{u?.jabatan || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <table className="w-full text-xs mb-5">
            <tbody>
              <tr>
                <td className="py-1 w-36 align-top font-semibold">Untuk</td>
                <td className="py-1 w-4 align-top">:</td>
                <td className="py-1 align-top text-justify">
                  <strong>{p.judul}</strong> — {p.deskripsi}
                </td>
              </tr>
              <tr>
                <td className="py-1 align-top font-semibold">Tempat / Tujuan</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1 align-top">
                  {p.tujuan} ({p.alamat})
                </td>
              </tr>
              <tr>
                <td className="py-1 align-top font-semibold">Hari / Tanggal</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1 align-top">
                  {formatTanggalIndo(p.tglBerangkat)} s.d. {formatTanggalIndo(p.tglKembali)} (
                  {formatLamaHari(p.tglBerangkat, p.tglKembali)})
                </td>
              </tr>
              <tr>
                <td className="py-1 align-top font-semibold">Alat Angkut</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1 align-top">{p.transportasi}</td>
              </tr>
            </tbody>
          </table>

          <p className="mb-8 text-justify">
            Demikian Surat Tugas ini dibuat untuk dilaksanakan dengan penuh tanggung jawab dan melaporkan
            hasil pelaksanaannya setelah selesai bertugas.
          </p>

          <div className="flex justify-end print-avoid-break">
            <div className="w-64 text-center">
              <p>
                {satker.city}, {todayStr}
              </p>
              <p className="font-bold mt-0.5">{ttd.jabatanTtd},</p>
              <div className="h-20" />
              <p className="font-bold underline">{ttd.namaTtd}</p>
              {ttd.barisNip && <p className="text-[11px]">{ttd.barisNip}</p>}
            </div>
          </div>
        </div>
      );
    }

    // 2. SPPD (Multi-page per participant)
    if (request.type === 'sppd') {
      const p = request.pengajuan;
      const pesertaList = sortPesertaByHierarki(parseDaftarPeserta(p.peserta, pegawai), pegawai);
      const ttd = resolveSignatory(p.kategori, pegawai);
      const lamaStr = formatLamaHari(p.tglBerangkat, p.tglKembali);
      const nomorSppd = p.nomorSppd || (p.nomorSt ? p.nomorSt.replace(/-ST\b|-ST\//i, '-SPD/') : '-');

      return (
        <div>
          {pesertaList.map((nama, idx) => {
            const u = cariUserDiList(nama, pegawai);
            const isLast = idx === pesertaList.length - 1;
            return (
              <div
                key={idx}
                className={`text-[11.5px] leading-relaxed text-slate-900 ${!isLast ? 'print-page-break mb-10 pb-10 border-b-2 border-dashed border-slate-300' : ''}`}
              >
                <KopSuratKpu satker={satker} />
                <div className="flex justify-between text-[11px] mb-3">
                  <div>
                    <div>Lembar ke : 1 (Peserta {idx + 1} dari {pesertaList.length})</div>
                    <div>Kode No. : {p.kodePengajuan}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold">Nomor SPD: {nomorSppd}</div>
                    <div>Nomor ST: {p.nomorSt || '-'}</div>
                  </div>
                </div>

                <div className="text-center mb-4">
                  <h1 className="text-sm font-extrabold underline uppercase tracking-wider">
                    SURAT PERJALANAN DINAS (SPD)
                  </h1>
                </div>

                <table className="w-full border-collapse border border-slate-800 text-[11px] mb-5">
                  <tbody>
                    <tr>
                      <td className="border border-slate-800 p-2 w-8 text-center">1.</td>
                      <td className="border border-slate-800 p-2 w-56">Pejabat Pembuat Komitmen / Pemberi Tugas</td>
                      <td className="border border-slate-800 p-2 font-semibold">{ttd.jabatanTtd} KPU Kabupaten Sukabumi</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-800 p-2 text-center">2.</td>
                      <td className="border border-slate-800 p-2">Nama / NIP Pegawai yang melaksanakan perjalanan dinas</td>
                      <td className="border border-slate-800 p-2">
                        <div className="font-bold">{u?.namaLengkap || nama}</div>
                        <div>NIP. {u?.gigit || '-'}</div>
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-800 p-2 text-center">3.</td>
                      <td className="border border-slate-800 p-2">
                        a. Pangkat dan Golongan<br />
                        b. Jabatan / Instansi
                      </td>
                      <td className="border border-slate-800 p-2">
                        a. {u?.golongan || '-'}<br />
                        b. {u?.jabatan || '-'} / KPU Kabupaten Sukabumi
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-800 p-2 text-center">4.</td>
                      <td className="border border-slate-800 p-2">Maksud Perjalanan Dinas</td>
                      <td className="border border-slate-800 p-2 font-semibold">{p.judul}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-800 p-2 text-center">5.</td>
                      <td className="border border-slate-800 p-2">Alat angkutan yang dipergunakan</td>
                      <td className="border border-slate-800 p-2">{p.transportasi}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-800 p-2 text-center">6.</td>
                      <td className="border border-slate-800 p-2">
                        a. Tempat berangkat<br />
                        b. Tempat tujuan
                      </td>
                      <td className="border border-slate-800 p-2">
                        a. {satker.city}<br />
                        b. {p.tujuan}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-800 p-2 text-center">7.</td>
                      <td className="border border-slate-800 p-2">
                        a. Lamanya Perjalanan Dinas<br />
                        b. Tanggal berangkat<br />
                        c. Tanggal harus kembali
                      </td>
                      <td className="border border-slate-800 p-2">
                        a. {lamaStr}<br />
                        b. {formatTanggalIndo(p.tglBerangkat)}<br />
                        c. {formatTanggalIndo(p.tglKembali)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-800 p-2 text-center">8.</td>
                      <td className="border border-slate-800 p-2">Pembebanan Anggaran</td>
                      <td className="border border-slate-800 p-2">
                        DIPA / Dana Hibah KPU Kabupaten Sukabumi ({p.paket})
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="flex justify-end print-avoid-break">
                  <div className="w-64 text-center">
                    <p>Dikeluarkan di {satker.city}</p>
                    <p>Pada tanggal {todayStr}</p>
                    <p className="font-bold mt-1">{ttd.jabatanTtd},</p>
                    <div className="h-16" />
                    <p className="font-bold underline">{ttd.namaTtd}</p>
                    {ttd.barisNip && <p className="text-[10px]">{ttd.barisNip}</p>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // 3. LAPORAN PERJALANAN DINAS (DRAFT)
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
        <div className="text-[12px] leading-relaxed text-slate-900">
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

    // 4. RPD (Per Participant)
    if (request.type === 'rpd') {
      const m = request.pembayaran;
      return (
        <div>
          {m.detailBiaya.map((pst, idx) => {
            const isLast = idx === m.detailBiaya.length - 1;
            return (
              <div
                key={idx}
                className={`text-[11.5px] leading-relaxed text-slate-900 ${!isLast ? 'print-page-break mb-10 pb-10 border-b-2 border-dashed border-slate-300' : ''}`}
              >
                <KopSuratKpu satker={satker} />
                <div className="text-center mb-4">
                  <h1 className="text-sm font-extrabold underline uppercase">
                    RINCIAN BIAYA PERJALANAN DINAS (RPD)
                  </h1>
                  <p className="text-[11px] mt-0.5">
                    Lampiran SPD Nomor: {m.nomorSt ? m.nomorSt.replace(/-ST\b|-ST\//i, '-SPD/') : '-'} •{' '}
                    {m.sumberDana} (MAK {m.akunBelanja})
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

    // 5. KUITANSI (Per Participant)
    if (request.type === 'kuitansi') {
      const m = request.pembayaran;
      return (
        <div>
          {m.detailBiaya.map((pst, idx) => {
            const isLast = idx === m.detailBiaya.length - 1;
            return (
              <div
                key={idx}
                className={`text-[12px] leading-relaxed text-slate-900 ${!isLast ? 'print-page-break mb-10 pb-10 border-b-2 border-dashed border-slate-300' : ''}`}
              >
                <div className="border-2 border-slate-900 p-6">
                  <div className="flex justify-between text-[11px] mb-3 border-b border-slate-300 pb-2">
                    <div>
                      <div>Tahun Anggaran: {new Date().getFullYear()}</div>
                      <div>Sumber Dana: {m.sumberDana}</div>
                    </div>
                    <div className="text-right">
                      <div>MAK: {m.akunBelanja}</div>
                      <div>No. Bukti: {m.kodePembayaran}/{idx + 1}</div>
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

    // 6. REKAPITULASI BPK (Landscape PDF)
    if (request.type === 'bpk') {
      const { rows, meta } = request;
      const totTiket = rows.reduce((s, r) => s + r.hargaTiketBerangkat, 0);
      const totHotel = rows.reduce((s, r) => s + r.biayaHotel, 0);
      const totHarian = rows.reduce((s, r) => s + r.uangHarian, 0);
      const totRep = rows.reduce((s, r) => s + r.representasi, 0);
      const totLokal = rows.reduce((s, r) => s + r.biayaLokal, 0);

      return (
        <div className="text-[10px] text-slate-900">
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
    <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6 print-root">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden print-root">
        <div className="no-print px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="text-xs font-bold uppercase tracking-wider">
            Pratinjau Cetak Dokumen Resmi PERDANA
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-lg bg-[#811317] hover:bg-[#a61c21] text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> Cetak / Simpan PDF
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

        <div className="p-6 md:p-10 overflow-y-auto flex-1 bg-white print-root">{renderContent()}</div>
      </div>
    </div>
  );
}
