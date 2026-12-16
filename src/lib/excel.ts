import * as XLSX from 'xlsx';
import { formatTanggalSingkat, hitungLamaHari } from './perdana';
import type { PembayaranItem } from './types';

export interface BpkRow {
  namaKegiatan: string;
  nama: string;
  jumlahSpd: number;
  daerahTujuan: string;
  tglBerangkat: string;
  tglPulang: string;
  noTiketBerangkat: string;
  airlineBerangkat: string;
  tujuanTiket: string;
  hargaTiketBerangkat: number;
  noTiketPulang: string;
  airlinePulang: string;
  tujuanPulang: string;
  hargaTiketPulang: number;
  namaHotel: string;
  biayaHotel: number;
  uangHarian: number;
  representasi: number;
  biayaLokal: number;
  instansi: string;
  statusPembayaran: string;
}

export function buildBpkRows(pembayaranList: PembayaranItem[]): BpkRow[] {
  const rows: BpkRow[] = [];
  for (const pmb of pembayaranList) {
    const days = hitungLamaHari(pmb.tglBerangkat, pmb.tglKembali);
    for (const pst of pmb.detailBiaya) {
      rows.push({
        namaKegiatan: pmb.judulPengajuan,
        nama: pst.nama,
        jumlahSpd: days,
        daerahTujuan: pmb.tujuanPengajuan,
        tglBerangkat: formatTanggalSingkat(pmb.tglBerangkat),
        tglPulang: formatTanggalSingkat(pmb.tglKembali),
        noTiketBerangkat: '-',
        airlineBerangkat: '-',
        tujuanTiket: pmb.tujuanPengajuan,
        hargaTiketBerangkat: Number(pst.transport) || 0,
        noTiketPulang: '-',
        airlinePulang: '-',
        tujuanPulang: 'Sukabumi',
        hargaTiketPulang: 0,
        namaHotel: '-',
        biayaHotel: Number(pst.hotel) || 0,
        uangHarian: Number(pst.harian) || 0,
        representasi: Number(pst.representasi) || 0,
        biayaLokal: Number(pst.bensin) || 0,
        instansi: pmb.tujuanPengajuan,
        statusPembayaran: pmb.status,
      });
    }
  }
  return rows;
}

export function exportRekapBpkExcel(
  rows: BpkRow[],
  periode: string,
  bulan: string,
  tahun: string
) {
  const wb = XLSX.utils.book_new();

  const header1 = [
    'NAMA KEGIATAN',
    'NAMA',
    'JUMLAH SPD (HARI)',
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
    'NAMA HOTEL',
    'BIAYA HOTEL',
    'UANG HARIAN',
    'REPRESENTASI',
    'BIAYA LOKAL',
    'INSTANSI YANG DITUJU',
    'STATUS PEMBAYARAN',
  ];

  const header2 = [
    '',
    '',
    '',
    '',
    'BERANGKAT',
    'PULANG',
    'NO TIKET',
    "AIRLINE'S",
    'TUJUAN',
    'HARGA',
    'NO TIKET',
    "AIRLINE'S",
    'TUJUAN',
    'HARGA',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ];

  const body = rows.map((r) => [
    r.namaKegiatan,
    r.nama,
    r.jumlahSpd,
    r.daerahTujuan,
    r.tglBerangkat,
    r.tglPulang,
    r.noTiketBerangkat,
    r.airlineBerangkat,
    r.tujuanTiket,
    r.hargaTiketBerangkat,
    r.noTiketPulang,
    r.airlinePulang,
    r.tujuanPulang,
    r.hargaTiketPulang,
    r.namaHotel,
    r.biayaHotel,
    r.uangHarian,
    r.representasi,
    r.biayaLokal,
    r.instansi,
    r.statusPembayaran,
  ]);

  const totalTiket = rows.reduce((s, r) => s + r.hargaTiketBerangkat, 0);
  const totalTiketPulang = rows.reduce((s, r) => s + r.hargaTiketPulang, 0);
  const totalHotel = rows.reduce((s, r) => s + r.biayaHotel, 0);
  const totalHarian = rows.reduce((s, r) => s + r.uangHarian, 0);
  const totalRep = rows.reduce((s, r) => s + r.representasi, 0);
  const totalLokal = rows.reduce((s, r) => s + r.biayaLokal, 0);

  const totalRow = [
    'TOTAL KESELURUHAN',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    totalTiket,
    '',
    '',
    '',
    totalTiketPulang,
    '',
    totalHotel,
    totalHarian,
    totalRep,
    totalLokal,
    '',
    '',
  ];

  const aoa = [header1, header2, ...body, totalRow];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  const totalRowIdx = 2 + body.length;
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
    { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } },
    { s: { r: 0, c: 2 }, e: { r: 1, c: 2 } },
    { s: { r: 0, c: 3 }, e: { r: 1, c: 3 } },
    { s: { r: 0, c: 4 }, e: { r: 0, c: 5 } },
    { s: { r: 0, c: 6 }, e: { r: 0, c: 9 } },
    { s: { r: 0, c: 10 }, e: { r: 0, c: 13 } },
    { s: { r: 0, c: 14 }, e: { r: 1, c: 14 } },
    { s: { r: 0, c: 15 }, e: { r: 1, c: 15 } },
    { s: { r: 0, c: 16 }, e: { r: 1, c: 16 } },
    { s: { r: 0, c: 17 }, e: { r: 1, c: 17 } },
    { s: { r: 0, c: 18 }, e: { r: 1, c: 18 } },
    { s: { r: 0, c: 19 }, e: { r: 1, c: 19 } },
    { s: { r: 0, c: 20 }, e: { r: 1, c: 20 } },
    { s: { r: totalRowIdx, c: 0 }, e: { r: totalRowIdx, c: 8 } },
  ];

  ws['!cols'] = [
    { wch: 30 },
    { wch: 26 },
    { wch: 12 },
    { wch: 22 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 15 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 15 },
    { wch: 16 },
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
    { wch: 22 },
    { wch: 18 },
  ];

  // Number formatting for currency columns
  const moneyCols = [9, 13, 15, 16, 17, 18];
  for (let r = 2; r <= totalRowIdx; r++) {
    for (const c of moneyCols) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (ws[addr] && typeof ws[addr].v === 'number') {
        ws[addr].z = '#,##0';
      }
    }
  }

  XLSX.utils.book_append_sheet(wb, ws, 'Rekap BPK');
  const label = periode === 'Tahun' ? `Tahun_${tahun}` : `${periode}_${bulan}_${tahun}`;
  XLSX.writeFile(wb, `REKAP_PERDANA_BPK_${label}.xlsx`);
}
