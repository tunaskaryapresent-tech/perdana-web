/** Dasar pada ST yang terbit sebelum Dasar bisa diatur. Jangan diubah, agar cetak ulang ST lama tetap sama. */
export const DASAR_ST_LAMA: string[] = [
  'Undang-undang Nomor 1 Tahun 2004 tentang Perbendaharaan Negara;',
  'Undang-undang nomor 7 Tahun 2017 tentang Pemilihan Umum sebagaimana diubah dengan Peraturan Pemerintah Pengganti Undang-Undang Nomor 1 Tahun 2022 tentang Perubahan Atas Undang-Undang Nomor 7 Tahun 2017 tentang Pemilihan Umum;',
  'Peraturan menteri Keuangan RI Nomor 113 Tahun 2012 tentang Perjalanan Dinas Dalam Negeri Bagi Pejabat negara, Pegawai Negeri dan pegawai tidak Tetap;',
  'Peraturan Dirjen Perbendaharaan Nomor 22 Tahun 2013 tentang Ketentuan lebih Lanjut Pelaksanaan Perjalanan Dinas;',
  'Peraturan Pemerintah Nomor 60 Tahun 2008 tentang Sistem Pengendalian Intern Pemerintah;',
  'Peraturan KPU nomor 14 Tahun 2020 tentang Tugas, Fungsi, Susunan Organisasi dan Tata kerja Sekretariat Jenderal KPU, KPU Provinsi dan Sekretariat KPU Kabupaten Kota;',
];

/** Dasar bawaan untuk ST berikutnya, selama Admin belum mengubahnya di Pengaturan. */
export const DASAR_ST_BAWAAN: string[] = [
  DASAR_ST_LAMA[0],
  'Undang-Undang Nomor 7 Tahun 2017 tentang Pemilihan Umum sebagaimana telah diubah dengan Undang-Undang Nomor 7 Tahun 2023 tentang Penetapan Peraturan Pemerintah Pengganti Undang-Undang Nomor 1 Tahun 2022 tentang Perubahan atas Undang-Undang Nomor 7 Tahun 2017 tentang Pemilihan Umum menjadi Undang-Undang;',
  'Peraturan Menteri Keuangan Nomor 113/PMK.05/2012 tentang Perjalanan Dinas Dalam Negeri bagi Pejabat Negara, Pegawai Negeri, dan Pegawai Tidak Tetap sebagaimana telah diubah dengan Peraturan Menteri Keuangan Nomor 119 Tahun 2023;',
  ...DASAR_ST_LAMA.slice(3),
];

export const MAKS_BUTIR_DASAR = 15;
export const MAKS_HURUF_DASAR = 600;

/** Merapikan butir: satu baris per butir, tanpa nomor di depan (nomor dibuat otomatis), tanpa butir kosong. */
export function rapikanDasarSt(butir: string[]): string[] {
  return butir
    .map((b) => b.replace(/\s+/g, ' ').trim().replace(/^\d{1,2}[.)]\s+/, ''))
    .filter(Boolean);
}

export function dasarStPengajuan(p: { dasarSt: string }): string[] {
  return p.dasarSt ? p.dasarSt.split('\n') : DASAR_ST_LAMA;
}
