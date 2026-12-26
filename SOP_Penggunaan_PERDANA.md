# SOP Penggunaan Aplikasi PERDANA — KPU Kabupaten Sukabumi

## 1. Alur Operasional Utama

1. **Login**: Masuk menggunakan nama panggilan / NIP / email dan kata sandi melalui sesi aman HttpOnly Cookie.
2. **Pengajuan Perjalanan Dinas**:
   - Pegawai/Operator mengisi formulir pada menu **Pengajuan → Buat Pengajuan**.
   - Sistem memeriksa **bentrok jadwal** secara real-time untuk seluruh peserta terpilih.
   - Kategori **Sekretariat** masuk antrean *Menunggu Sekretaris* (dapat disetujui Sekretaris atau Admin); kategori **Komisioner** masuk antrean *Menunggu Admin* (dapat disetujui Ketua atau Admin).
   - Pejabat yang berwenang menerima **email** setiap ada pengajuan baru atau yang diajukan ulang, asalkan email aslinya sudah diisi di menu **Profil**. Alamat bawaan @kpu.go.id tidak dikirimi email.
   - Setelah disetujui, sistem menerbitkan **Nomor ST & SPPD otomatis** dan dokumen **ST** serta **SPPD** per peserta siap dicetak/simpan PDF.
   - ST yang sudah terbit dibatalkan lewat tombol **Batalkan ST** di halaman Detail, dengan alasan, oleh pejabat yang berwenang menyetujuinya atau Admin. Statusnya menjadi **Dibatalkan**; nomor dan riwayatnya tetap tersimpan. ST yang pembayarannya masih berjalan atau sudah disetujui tidak bisa dibatalkan.
3. **Laporan Perjalanan Dinas**:
   - Setelah kegiatan selesai, pilih 1–2 perjalanan disetujui pada menu **Laporan Perjalanan → Buat Laporan Baru**.
   - Lengkapi uraian kegiatan dan unggah foto kegiatan (2 foto wajib, foto ke-3 opsional; JPG, PNG, atau WEBP) beserta bukti hotel/BBM (opsional).
   - Cetak **Draft Laporan**, tanda tangani basah, lalu unggah hasil pindai melalui tombol **Upload Scan TTD Basah** agar status berubah menjadi **Selesai (Telah di-TTD)**.
4. **Pembayaran (RPD & Kuitansi PMK SBM)**:
   - Hanya perjalanan dengan Laporan **Selesai (Telah di-TTD)** yang muncul di menu **Pembayaran → Ajukan Pembayaran Baru**.
   - Pilih Sumber Dana (APBN / Hibah Pilkada / Hibah Pemprov), MAK, dan isi 5 komponen biaya PMK per peserta.
   - Setelah disetujui Admin, dokumen **RPD** dan **Kuitansi** per peserta siap dicetak.
5. **Analitik & Rekapitulasi BPK**:
   - Pilih periode (Semua / Bulanan / Tahunan) lalu klik **Excel (.xlsx)** untuk mengunduh format 21 kolom standar pemeriksaan BPK atau **Cetak PDF**.

## 2. Pengelolaan RBAC & Keamanan

- Admin dapat mengatur menu yang dapat diakses oleh peran `Admin`, `Sekretaris`, dan `Pegawai` melalui menu **Pengaturan**.
- Admin dapat mengubah butir **Dasar** pada Surat Tugas di menu **Pengaturan**. Perubahan berlaku untuk ST yang disetujui sesudahnya; ST yang sudah terbit tidak berubah.
- Seluruh kata sandi dienkripsi menggunakan **bcrypt** dan setiap aksi penting tercatat di **Audit Log**.
- Pendaftar baru harus memverifikasi email, lalu disetujui Admin di menu **Data Pegawai**.
- Wewenang menyetujui mengikuti **Peran Sistem**, bukan teks jabatan. Pengaju pembayaran tidak dapat menyetujui pengajuannya sendiri.
- Kata sandi bawaan wajib diganti saat login. **Reset** menghasilkan kata sandi sementara yang hanya tampil sekali.
