# PERDANA — Sistem Pengajuan & Manajemen Perjalanan Dinas (KPU Kabupaten Sukabumi)

Aplikasi web manajemen perjalanan dinas satuan kerja KPU Kabupaten Sukabumi berbasis **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **Prisma 6 ORM**, dan **PostgreSQL**.

Dimigrasi penuh dari **Google Apps Script + Google Sheets / Baserow** ke arsitektur serverless modern yang aman, bebas kunci API terbuka di sisi klien, dan siap dijalankan di **Vercel** serta **Neon / Vercel Postgres** — setara dengan standar arsitektur **SIMKAS**.

## Fitur Utama (9 Modul Lengkap)

1. **Dasbor Eksekutif**: 4 metrik KPI real-time (Total Usulan, Bulan Ini, Disetujui, Realisasi Pengeluaran RPD) serta 4 grafik interaktif Chart.js (Aktivitas Usulan vs Disetujui, Kategori Penugasan Sekretariat vs Komisioner, Moda Transportasi, dan Alokasi Sumber Dana APBN vs Hibah).
2. **Data Pegawai (37 Pegawai Resmi KPU Kab. Sukabumi)**: CRUD pegawai dengan form dinamis (Komisioner, Sekretaris, PNS, PPPK, Non-ASN), reset kata sandi, soft delete, dan tombol sinkronisasi 1-klik 37 data pegawai resmi.
3. **Pengajuan Perjalanan Dinas**:
   - Pengurutan peserta otomatis mengikuti **hierarki resmi KPU** (Ketua → Anggota → Sekretaris → Kasubbag → PNS Fungsional → PNS Pelaksana → PPPK → Non-ASN).
   - **Deteksi Bentrok Jadwal Real-Time** lintas seluruh pengajuan aktif lengkap dengan modal konfirmasi.
   - Persetujuan berjenjang (`Sekretariat` oleh Sekretaris/Admin, `Komisioner` oleh Admin) dengan penomoran otomatis **`{no}/RT.02.1-ST/3202/{tahun}`** & **`-SPD/`**, mulai dari 1 setiap tahun (sejak 2027 satu urutan untuk kedua kategori).
   - Cetak / PDF resmi **Surat Tugas (ST)** (penandatangan dinamis Ketua tanpa NIP / Sekretaris dengan NIP) dan **SPPD** multi-halaman per peserta.
4. **Pembayaran Perjalanan Dinas (PMK SBM)**:
   - Terkunci otomatis hingga Laporan TTD Basah berstatus Selesai.
   - Pembebanan anggaran **APBN (DIPA KPU)**, **Dana Hibah Pilkada (NPHD)**, dan **Hibah Pemprov**, pemilihan MAK (`524111`–`521219`), rincian 5 komponen biaya PMK SBM per peserta, kalkulasi Grand Total + *terbilang*, serta cetak **RPD** dan **Kuitansi** resmi per peserta.
5. **Laporan Perjalanan Dinas**: Penggabungan 1–2 perjalanan disetujui, penyusun format deskripsi resmi, unggah 2–3 foto kegiatan & bukti hotel/transport ke PostgreSQL, cetak **Draft Laporan** (dengan foto tersemat), serta unggah **Scan TTD Basah (PDF)**.
6. **Analitik & Rekapitulasi (Format BPK)**: Filter mingguan/bulanan/tahunan, grafik frekuensi, ekspor **Excel BPK 21 kolom** (header 2 baris ter-merge + baris `TOTAL KESELURUHAN`), dan cetak **PDF Rekap BPK**.
7. **Lacak Pengajuan**: Linimasa real-time 4 tahapan dari pengajuan hingga pencairan pembayaran.
8. **Pengaturan Hak Akses (RBAC)**: Matriks hak akses dinamis (`Admin`, `Sekretaris`, `Pegawai` × 9 menu) tersimpan di PostgreSQL.
9. **Profil Pegawai & Audit Trail**: Kartu identitas digital, statistik perjalanan pribadi, ubah kontak/kata sandi (bcrypt), serta log aktivitas.

## Menjalankan Secara Lokal

1. **Instal dependensi**
   ```bash
   npm install
   ```
2. **Konfigurasi Environment Variables**
   Salin `.env.example` menjadi `.env` lalu isi `DATABASE_URL`, `JWT_SECRET`, dan `DEFAULT_ADMIN_PASSWORD`.
3. **Sinkronisasi skema & seed database**
   ```bash
   npm run db:push
   npm run db:seed
   ```
4. **Jalankan server pengembangan**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`.

### Akun Setelah Seed
- **Administrator**: nama pengguna `Admin`, kata sandi dari `DEFAULT_ADMIN_PASSWORD` (wajib diganti pada login pertama).
- **Pegawai**: terkunci sampai Admin memberi kata sandi sementara lewat **Data Pegawai → Reset**.
- **Pendaftar baru**: aktif setelah verifikasi email dan disetujui Admin di **Data Pegawai**.

Wewenang menyetujui berasal dari **Peran Sistem** (Admin, Ketua, Sekretaris, PPK), bukan dari teks jabatan.

## Tes Otomatis

Tes menjalankan aplikasi dengan database sekali pakai di PostgreSQL lokal dan email tiruan:

```bash
npx next build
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres npm test
```

## Aplikasi Android

Workflow **Build PERDANA Android APK** membutuhkan secret `PERDANA_KEYSTORE_BASE64` dan `PERDANA_KEYSTORE_PASS`. Simpan cadangannya: tanpa kunci yang sama, pembaruan tidak bisa dipasang di atas versi lama. Naikkan `versionCode` di setiap rilis.

## Aplikasi Windows

Kode ada di `windows-app/`: jendela WebView2 yang memuat situs PERDANA, jadi pembaruan situs langsung berlaku tanpa memasang ulang. Workflow **Build PERDANA Windows** membuat `PERDANA-Setup.exe`, mencobanya di Windows, dan menerbitkannya di GitHub Releases setelah masuk ke `main`. Naikkan `<Version>` di `Perdana.csproj` di setiap rilis.

Membuat pemasang di komputer sendiri (butuh .NET SDK 8 dan NSIS):

```bash
cd windows-app
dotnet build -c Release
makensis -DVERSION=1.0.0 installer.nsi
```

## iPhone dan iPad

Buka situs PERDANA di Safari, ketuk **Bagikan** lalu **Tambah ke Layar Utama**. PERDANA terbuka layar penuh seperti aplikasi biasa.

## Deploy ke Vercel

1. Hubungkan repositori `perdana-web` ke dashboard Vercel.
2. Tambahkan integrasi **Neon Postgres** (atau PostgreSQL lain).
3. Pasang Environment Variables: `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, dan `DEFAULT_ADMIN_PASSWORD` (untuk database kosong).
4. Build otomatis menjalankan `prisma generate`, `prisma db push`, dan `next build`; database otomatis ter-seed saat akses pertama.

## Lisensi

Dirilis di bawah lisensi [MIT](./LICENSE).
