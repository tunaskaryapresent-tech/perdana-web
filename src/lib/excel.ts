import type { Range as XlsxRange } from 'xlsx';
import {
  cariUserDiList,
  formatTanggalSingkat,
  hitungBobotHierarkiPegawai,
  hitungLamaHari,
  parseDaftarPeserta,
  resolveSignatory,
  sortPesertaByHierarki,
  stripGelarNama,
} from './perdana';
import type { PegawaiItem, PembayaranItem, PengajuanItem, SatkerConfig } from './types';

export interface BpkRow {
  groupNo: number;
  isFirstInGroup: boolean;
  groupSize: number;
  kodePengajuan: string;
  sp2dNo: string;
  sp2dTgl: string;
  sp2dNilai: number | '';
  nomorSt: string;
  tglSt: string;
  namaKegiatan: string;
  namaTanpaGelar: string;
  jumlahSppd: number | '';
  daerahTujuan: string;
  tglBerangkat: string;
  tglPulang: string;
  noTiketBerangkat: string;
  airlineBerangkat: string;
  tujuanTiket: string;
  hargaTiketBerangkat: number | '';
  noTiketPulang: string;
  airlinePulang: string;
  tujuanPulang: string;
  hargaTiketPulang: number | '';
  namaHotel: string;
  biayaHotel: number | '';
  uangHarian: number | '';
  representasi: number | '';
  biayaLokal: number | '';
  instansi: string;
  jumlahSpd: number;
  statusPembayaran: 'DIBAYAR' | 'TIDAK';
}

export interface SpipDayCol {
  iso: string;
  dayLabel: string;
}

export interface SpipPrintRequestData {
  periodeLabel: string;
  headerMonthLabel: string;
  days: SpipDayCol[];
  pengajuan: PengajuanItem[];
}

export function buildBpkRowsFromTrips(
  pengajuanList: PengajuanItem[],
  pembayaranList: PembayaranItem[],
  pegawaiList: PegawaiItem[]
): BpkRow[] {
  const rows: BpkRow[] = [];

  // Hanya perjalanan yang telah Disetujui (terbit ST), urut kronologis tanggal berangkat
  const approved = [...pengajuanList]
    .filter((p) => p.status === 'Disetujui')
    .sort((a, b) => {
      const cmp = a.tglBerangkat.localeCompare(b.tglBerangkat);
      return cmp !== 0 ? cmp : a.id - b.id;
    });

  approved.forEach((p, idx) => {
    const groupNo = idx + 1;
    const days = hitungLamaHari(p.tglBerangkat, p.tglKembali);
    const pmb = pembayaranList.find(
      (m) => m.kodePengajuan === p.kodePengajuan && m.status !== 'Ditolak'
    );
    const isDibayar = Boolean(pmb && pmb.status === 'Disetujui');

    const pesertaSorted = sortPesertaByHierarki(
      parseDaftarPeserta(p.peserta, pegawaiList),
      pegawaiList
    );

    const kegiatanText = (p.deskripsi || p.judul || '').trim();
    const instansiText = (p.alamat && p.alamat !== '-' ? p.alamat : p.tujuan).toUpperCase();
    const tujuanUpper = (p.tujuan || '-').toUpperCase();
    const tglBerangkatStr = formatTanggalSingkat(p.tglBerangkat);
    const tglPulangStr = formatTanggalSingkat(p.tglKembali);

    pesertaSorted.forEach((namaRaw, pIdx) => {
      const u = cariUserDiList(namaRaw, pegawaiList);
      const namaLengkap = u?.namaLengkap || namaRaw;
      const namaTanpaGelar = stripGelarNama(namaLengkap);

      // Cari rincian biaya peserta ini pada Pembayaran (jika sudah dibayarkan)
      const biayaPst =
        pmb?.detailBiaya.find((b) => b.nama.trim().toLowerCase() === namaLengkap.trim().toLowerCase()) ||
        pmb?.detailBiaya.find((b) => {
          const cleanB = b.nama.trim().toLowerCase();
          const cleanN = namaLengkap.trim().toLowerCase();
          return cleanB === cleanN || cleanB.includes(cleanN) || cleanN.includes(cleanB);
        });

      const totalTerima = isDibayar && biayaPst && biayaPst.total > 0 ? biayaPst.total : '';
      const tiket = isDibayar && biayaPst && biayaPst.transport > 0 ? biayaPst.transport : '';
      const hotel = isDibayar && biayaPst && biayaPst.hotel > 0 ? biayaPst.hotel : '';
      const harian = isDibayar && biayaPst && biayaPst.harian > 0 ? biayaPst.harian : '';
      const rep = isDibayar && biayaPst && biayaPst.representasi > 0 ? biayaPst.representasi : '';
      const lokal = isDibayar && biayaPst && biayaPst.bensin > 0 ? biayaPst.bensin : '';

      rows.push({
        groupNo,
        isFirstInGroup: pIdx === 0,
        groupSize: pesertaSorted.length,
        kodePengajuan: p.kodePengajuan,
        sp2dNo: '',
        sp2dTgl: '',
        sp2dNilai: '',
        nomorSt: p.nomorSt || '-',
        tglSt: tglBerangkatStr,
        namaKegiatan: kegiatanText,
        namaTanpaGelar,
        jumlahSppd: totalTerima,
        daerahTujuan: tujuanUpper,
        tglBerangkat: tglBerangkatStr,
        tglPulang: tglPulangStr,
        noTiketBerangkat: '-',
        airlineBerangkat: '-',
        tujuanTiket: '-',
        hargaTiketBerangkat: tiket,
        noTiketPulang: '-',
        airlinePulang: '-',
        tujuanPulang: '-',
        hargaTiketPulang: '',
        namaHotel: '-',
        biayaHotel: hotel,
        uangHarian: harian,
        representasi: rep,
        biayaLokal: lokal,
        instansi: instansiText,
        jumlahSpd: days,
        statusPembayaran: isDibayar ? 'DIBAYAR' : 'TIDAK',
      });
    });
  });

  return rows;
}

/**
 * Ekspor Rekapitulasi BPK persis format 28 Kolom (A s.d. AB) sesuai contoh Excel KPU Kab. Sukabumi:
 * - Baris 1-3: Judul Rekap (Merge A1:AB3)
 * - Baris 4-6: Header 3 baris ter-merge (NO, SP2D, SURAT TUGAS, NAMA KEGIATAN, NAMA TANPA GELAR, dst.)
 * - Baris 7: Nomor kolom 1..28
 * - Baris 8+: Data per Surat Tugas (Merge NO, NO ST, NAMA KEGIATAN per rombongan) + baris pemisah + TOTAL
 */
export async function exportRekapBpkExcel(rows: BpkRow[], periodeLabel: string, fileSuffix: string) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const titleText = `REKAP PERJALANAN DINAS KOMISI PEMILIHAN UMUM KABUPATEN SUKABUMI ${periodeLabel.toUpperCase()}`;

  const row1 = [titleText, ...Array(27).fill('')];
  const row2 = Array(28).fill('');
  const row3 = Array(28).fill('');

  // Row 4 (index 3)
  const row4 = [
    'NO',
    'SP2D',
    '',
    '',
    'SURAT TUGAS',
    '',
    'NAMA KEGIATAN',
    'NAMA',
    'JUMLAH SPPD\nYANG DITERIMA\n(Rp)',
    'DAERAH TUJUAN',
    'TANGGAL',
    '',
    'TIKET BERANGKAT',
    '',
    '',
    '',
    'TIKET PULANG',
    '',
    '',
    '',
    'NAMA\nHOTEL',
    'HOTEL',
    'UANG\nHARIAN',
    'REPRESENTASI',
    'BIAYA\nLOKAL',
    'INSTANSI YANG DITUJU',
    'JUMLAH\nSPD (HARI)',
    'STATUS PEMBAYARAN',
  ];

  // Row 5 (index 4)
  const row5 = [
    '',
    'NO',
    'TANGGAL',
    'NILAI',
    'NO',
    'TANGGAL',
    '',
    '(TANPA GELAR)',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ];

  // Row 6 (index 5)
  const row6 = [
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'BERANGKAT',
    'PULANG',
    'NO TIKET',
    'AIRLINES',
    'TUJUAN',
    'HARGA',
    'NO TIKET',
    'AIRLINES',
    'TUJUAN',
    'HARGA',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ];

  // Row 7 (index 6): Nomor urut kolom 1..28
  const row7 = Array.from({ length: 28 }, (_, i) => i + 1);

  const aoa: (string | number)[][] = [row1, row2, row3, row4, row5, row6, row7];
  const merges: XlsxRange[] = [
    // Title merge A1:AB3
    { s: { r: 0, c: 0 }, e: { r: 2, c: 27 } },
    // Header merges (Row 4..6 -> index 3..5)
    { s: { r: 3, c: 0 }, e: { r: 5, c: 0 } }, // NO
    { s: { r: 3, c: 1 }, e: { r: 3, c: 3 } }, // SP2D
    { s: { r: 4, c: 1 }, e: { r: 5, c: 1 } }, // SP2D NO
    { s: { r: 4, c: 2 }, e: { r: 5, c: 2 } }, // SP2D TANGGAL
    { s: { r: 4, c: 3 }, e: { r: 5, c: 3 } }, // SP2D NILAI
    { s: { r: 3, c: 4 }, e: { r: 3, c: 5 } }, // SURAT TUGAS
    { s: { r: 4, c: 4 }, e: { r: 5, c: 4 } }, // ST NO
    { s: { r: 4, c: 5 }, e: { r: 5, c: 5 } }, // ST TANGGAL
    { s: { r: 3, c: 6 }, e: { r: 5, c: 6 } }, // NAMA KEGIATAN
    { s: { r: 4, c: 7 }, e: { r: 5, c: 7 } }, // (TANPA GELAR)
    { s: { r: 3, c: 8 }, e: { r: 5, c: 8 } }, // JUMLAH SPPD
    { s: { r: 3, c: 9 }, e: { r: 5, c: 9 } }, // DAERAH TUJUAN
    { s: { r: 3, c: 10 }, e: { r: 4, c: 11 } }, // TANGGAL
    { s: { r: 3, c: 12 }, e: { r: 4, c: 15 } }, // TIKET BERANGKAT
    { s: { r: 3, c: 16 }, e: { r: 4, c: 19 } }, // TIKET PULANG
    { s: { r: 3, c: 20 }, e: { r: 5, c: 20 } }, // NAMA HOTEL
    { s: { r: 3, c: 21 }, e: { r: 5, c: 21 } }, // HOTEL
    { s: { r: 3, c: 22 }, e: { r: 5, c: 22 } }, // UANG HARIAN
    { s: { r: 3, c: 23 }, e: { r: 5, c: 23 } }, // REPRESENTASI
    { s: { r: 3, c: 24 }, e: { r: 5, c: 24 } }, // BIAYA LOKAL
    { s: { r: 3, c: 25 }, e: { r: 5, c: 25 } }, // INSTANSI
    { s: { r: 3, c: 26 }, e: { r: 5, c: 26 } }, // JUMLAH SPD
    { s: { r: 3, c: 27 }, e: { r: 5, c: 27 } }, // STATUS PEMBAYARAN
  ];

  // Kelompokkan berdasarkan groupNo agar baris NO, NO ST, dan NAMA KEGIATAN di-merge persis contoh Excel
  let idx = 0;
  while (idx < rows.length) {
    const first = rows[idx];
    const startExcelRow = aoa.length;
    const count = first.groupSize;

    for (let k = 0; k < count && idx + k < rows.length; k++) {
      const r = rows[idx + k];
      aoa.push([
        k === 0 ? r.groupNo : '',
        r.sp2dNo,
        r.sp2dTgl,
        r.sp2dNilai,
        k === 0 ? r.nomorSt : '',
        r.tglSt,
        k === 0 ? r.namaKegiatan : '',
        r.namaTanpaGelar,
        r.jumlahSppd,
        r.daerahTujuan,
        r.tglBerangkat,
        r.tglPulang,
        r.noTiketBerangkat,
        r.airlineBerangkat,
        r.tujuanTiket,
        r.hargaTiketBerangkat === '' ? '-' : r.hargaTiketBerangkat,
        r.noTiketPulang,
        r.airlinePulang,
        r.tujuanPulang,
        r.hargaTiketPulang === '' ? '-' : r.hargaTiketPulang,
        r.namaHotel,
        r.biayaHotel === '' ? '-' : r.biayaHotel,
        r.uangHarian,
        r.representasi,
        r.biayaLokal,
        r.instansi,
        r.jumlahSpd,
        r.statusPembayaran,
      ]);
    }

    const endExcelRow = aoa.length - 1;
    if (endExcelRow > startExcelRow) {
      merges.push(
        { s: { r: startExcelRow, c: 0 }, e: { r: endExcelRow, c: 0 } }, // NO
        { s: { r: startExcelRow, c: 4 }, e: { r: endExcelRow, c: 4 } }, // SURAT TUGAS NO
        { s: { r: startExcelRow, c: 6 }, e: { r: endExcelRow, c: 6 } } // NAMA KEGIATAN
      );
    }

    // Baris pemisah kosong antar Surat Tugas (sesuai contoh Excel)
    aoa.push(Array(28).fill(''));
    idx += count;
  }

  // Baris TOTAL KESELURUHAN
  const sumNum = (val: number | '') => (typeof val === 'number' ? val : 0);
  const totalSppd = rows.reduce((s, r) => s + sumNum(r.jumlahSppd), 0);
  const totalTiketB = rows.reduce((s, r) => s + sumNum(r.hargaTiketBerangkat), 0);
  const totalTiketP = rows.reduce((s, r) => s + sumNum(r.hargaTiketPulang), 0);
  const totalHotel = rows.reduce((s, r) => s + sumNum(r.biayaHotel), 0);
  const totalHarian = rows.reduce((s, r) => s + sumNum(r.uangHarian), 0);
  const totalRep = rows.reduce((s, r) => s + sumNum(r.representasi), 0);
  const totalLokal = rows.reduce((s, r) => s + sumNum(r.biayaLokal), 0);

  const totalRowIdx = aoa.length;
  aoa.push([
    'TOTAL KESELURUHAN',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    totalSppd,
    '',
    '',
    '',
    '',
    '',
    '',
    totalTiketB,
    '',
    '',
    '',
    totalTiketP,
    '',
    totalHotel,
    totalHarian,
    totalRep,
    totalLokal,
    '',
    '',
    '',
  ]);
  merges.push({ s: { r: totalRowIdx, c: 0 }, e: { r: totalRowIdx, c: 7 } });

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = merges;

  ws['!cols'] = [
    { wch: 5 }, // A NO
    { wch: 12 }, // B SP2D NO
    { wch: 14 }, // C SP2D TGL
    { wch: 14 }, // D SP2D NILAI
    { wch: 26 }, // E ST NO
    { wch: 17 }, // F ST TGL
    { wch: 44 }, // G NAMA KEGIATAN
    { wch: 28 }, // H NAMA TANPA GELAR
    { wch: 16 }, // I JUMLAH SPPD
    { wch: 18 }, // J DAERAH TUJUAN
    { wch: 17 }, // K BERANGKAT
    { wch: 17 }, // L PULANG
    { wch: 10 }, // M NO TIKET B
    { wch: 10 }, // N AIRLINES B
    { wch: 12 }, // O TUJUAN B
    { wch: 13 }, // P HARGA B
    { wch: 10 }, // Q NO TIKET P
    { wch: 10 }, // R AIRLINES P
    { wch: 12 }, // S TUJUAN P
    { wch: 13 }, // T HARGA P
    { wch: 14 }, // U NAMA HOTEL
    { wch: 14 }, // V HOTEL
    { wch: 14 }, // W UANG HARIAN
    { wch: 14 }, // X REPRESENTASI
    { wch: 14 }, // Y BIAYA LOKAL
    { wch: 24 }, // Z INSTANSI
    { wch: 11 }, // AA JUMLAH SPD
    { wch: 16 }, // AB STATUS
  ];

  // Format angka ribuan pada seluruh kolom nominal
  const moneyCols = [3, 8, 15, 19, 21, 22, 23, 24];
  for (let r = 7; r <= totalRowIdx; r++) {
    for (const c of moneyCols) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (ws[addr] && typeof ws[addr].v === 'number') {
        ws[addr].z = '#,##0';
      }
    }
  }

  const sheetName = fileSuffix.replace(/[^A-Za-z0-9 _-]/g, '').slice(0, 31) || 'REKAP BPK';
  XLSX.utils.book_append_sheet(wb, ws, sheetName.toUpperCase());
  XLSX.writeFile(wb, `REKAP_BPK_PERDANA_${fileSuffix.replace(/\s+/g, '_')}.xlsx`);
}

/**
 * Ekspor Rekap SPIP (Matriks Kalender 1-31) ke Excel (.xlsx) persis format PDF SPIP
 * dengan penggabungan sel horizontal per tujuan perjalanan berurutan.
 */
export async function exportRekapSpipExcel(
  data: SpipPrintRequestData,
  pegawaiList: PegawaiItem[],
  satker: SatkerConfig,
  fileSuffix: string
) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const totalCols = 3 + data.days.length + 1; // No, Nama, Jabatan, Days..., Ket
  const lastColIdx = totalCols - 1;

  const sortedPegawai = [...pegawaiList].sort((a, b) => {
    const wa = hitungBobotHierarkiPegawai(a);
    const wbVal = hitungBobotHierarkiPegawai(b);
    if (wa !== wbVal) return wa - wbVal;
    return a.namaLengkap.localeCompare(b.namaLengkap);
  });

  const approvedTrips = data.pengajuan.filter((p) => p.status === 'Disetujui');
  const sekretaris = resolveSignatory('Sekretariat', pegawaiList);
  const todayStr = formatTanggalSingkat(new Date().toISOString().slice(0, 10));

  const aoa: (string | number)[][] = [];
  const merges: XlsxRange[] = [];

  // Title rows (0..2)
  aoa.push(['REKAP PERJALANAN DINAS', ...Array(lastColIdx).fill('')]);
  aoa.push(['PADA KOMISI PEMILIHAN UMUM KABUPATEN SUKABUMI', ...Array(lastColIdx).fill('')]);
  aoa.push([data.periodeLabel.toUpperCase(), ...Array(lastColIdx).fill('')]);
  aoa.push(Array(totalCols).fill(''));
  merges.push(
    { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIdx } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIdx } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIdx } }
  );

  // Header rows (4..5)
  const h1 = ['No', 'Nama', 'Jabatan', data.headerMonthLabel.toUpperCase(), ...Array(data.days.length - 1).fill(''), 'Ket'];
  const h2 = ['', '', '', ...data.days.map((d) => d.dayLabel), ''];
  aoa.push(h1, h2);
  merges.push(
    { s: { r: 4, c: 0 }, e: { r: 5, c: 0 } },
    { s: { r: 4, c: 1 }, e: { r: 5, c: 1 } },
    { s: { r: 4, c: 2 }, e: { r: 5, c: 2 } },
    { s: { r: 4, c: 3 }, e: { r: 4, c: 3 + data.days.length - 1 } },
    { s: { r: 4, c: lastColIdx }, e: { r: 5, c: lastColIdx } }
  );

  // Employee rows
  sortedPegawai.forEach((emp, idx) => {
    const excelRowIdx = aoa.length;
    const dayLabels = data.days.map((d) => {
      const matched: string[] = [];
      for (const trip of approvedTrips) {
        const start = trip.tglBerangkat.slice(0, 10);
        const end = trip.tglKembali.slice(0, 10);
        if (!start || !end || d.iso < start || d.iso > end) continue;
        const pesertaList = parseDaftarPeserta(trip.peserta, pegawaiList);
        if (pesertaList.some((nama) => cariUserDiList(nama, [emp]) !== null)) {
          const t = (trip.tujuan || '').trim();
          if (t && !matched.includes(t)) matched.push(t);
        }
      }
      return matched.join(' / ');
    });

    const row: (string | number)[] = [idx + 1, emp.namaLengkap.toUpperCase(), emp.jabatan];
    let i = 0;
    while (i < dayLabels.length) {
      const cur = dayLabels[i];
      if (!cur) {
        row.push('');
        i++;
      } else {
        let span = 1;
        while (i + span < dayLabels.length && dayLabels[i + span] === cur) {
          span++;
        }
        row.push(cur);
        for (let k = 1; k < span; k++) row.push('');
        if (span > 1) {
          merges.push({
            s: { r: excelRowIdx, c: 3 + i },
            e: { r: excelRowIdx, c: 3 + i + span - 1 },
          });
        }
        i += span;
      }
    }
    row.push(''); // Ket
    aoa.push(row);
  });

  // Signature block rows
  aoa.push(Array(totalCols).fill(''));
  const sigStart = aoa.length;
  const rightCol = Math.max(4, lastColIdx - 7);
  const makeSigRow = (leftText: string, rightText: string) => {
    const r = Array(totalCols).fill('');
    r[1] = leftText;
    r[rightCol] = rightText;
    return r;
  };
  aoa.push(makeSigRow('Mengetahui', `Cisaat, ${todayStr}`));
  aoa.push(makeSigRow('Sekretaris KPU Kabupaten Sukabumi', 'Pejabat Pembuat Komitmen'));
  aoa.push(Array(totalCols).fill(''));
  aoa.push(Array(totalCols).fill(''));
  aoa.push(makeSigRow(sekretaris.namaTtd, satker.defaultPpkName));
  aoa.push(makeSigRow(sekretaris.barisNip, `NIP. ${satker.defaultPpkNip}`));

  for (let offset = 0; offset < 6; offset++) {
    if (offset === 2 || offset === 3) continue;
    merges.push(
      { s: { r: sigStart + offset, c: 1 }, e: { r: sigStart + offset, c: 5 } },
      { s: { r: sigStart + offset, c: rightCol }, e: { r: sigStart + offset, c: lastColIdx } }
    );
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = merges;
  ws['!cols'] = [
    { wch: 5 },
    { wch: 30 },
    { wch: 24 },
    ...data.days.map(() => ({ wch: 6 })),
    { wch: 10 },
  ];

  const sheetName = (`SPIP_${fileSuffix}`).replace(/[^A-Za-z0-9 _-]/g, '').slice(0, 31) || 'REKAP SPIP';
  XLSX.utils.book_append_sheet(wb, ws, sheetName.toUpperCase());
  XLSX.writeFile(wb, `REKAP_SPIP_PERDANA_${fileSuffix.replace(/\s+/g, '_')}.xlsx`);
}
