export interface OfficialEmployeeSeed {
  no: string;
  namaLengkap: string;
  namaBelakang: string;
  gigit: string;
  golongan: string;
  jabatan: string;
  tingkatJabatan: string;
  statusKepegawaian: string;
  subbagian: string;
  role: 'Admin' | 'Sekretaris' | 'Pegawai';
  isKomisaris: boolean;
}

export const DAFTAR_PEGAWAI_RESMI: OfficialEmployeeSeed[] = [
  { no: '01', namaLengkap: 'ARIS SETIAWAN, S.Kom., M.Si', namaBelakang: 'Aris', gigit: '198308112010121007', golongan: 'Penata Tk. I, III/d', jabatan: 'Sekretaris', tingkatJabatan: 'Sekretaris', statusKepegawaian: 'PNS', subbagian: '-', role: 'Sekretaris', isKomisaris: false },
  { no: '02', namaLengkap: 'DANANJAYA PUSPANINGRAT, S.Sos.', namaBelakang: 'Dananjaya', gigit: '19800205 200902 1 002', golongan: 'Penata, III/c', jabatan: 'Kasubbag Sosparmas dan SDM', tingkatJabatan: 'Kasubbag', statusKepegawaian: 'PNS', subbagian: 'Sosialisasi, Pendidikan Pemilih, Partisipasi Masyarakat, dan SDM', role: 'Pegawai', isKomisaris: false },
  { no: '03', namaLengkap: 'ROZALINDA ERITA, SH.,MH.', namaBelakang: 'Rozalinda', gigit: '19750609 200912 2 001', golongan: 'Penata Tk I, III/d', jabatan: 'Kasubbag Teknis dan Hukum', tingkatJabatan: 'Kasubbag', statusKepegawaian: 'PNS', subbagian: 'Teknis Penyelenggaraan dan Hukum', role: 'Pegawai', isKomisaris: false },
  { no: '04', namaLengkap: 'FAUZI NURDIN, S.Sos.', namaBelakang: 'Fauzi', gigit: '19780119 200912 1 002', golongan: 'Penata, III/c', jabatan: 'Kasubbag Keuangan, Umum dan Logistik', tingkatJabatan: 'Kasubbag', statusKepegawaian: 'PNS', subbagian: 'Keuangan, Umum dan Logistik', role: 'Pegawai', isKomisaris: false },
  { no: '05', namaLengkap: 'NANANG SETIADI, S.Sos.', namaBelakang: 'Nanang', gigit: '19740210 200212 1 005', golongan: 'Penata, III/c', jabatan: 'Kasubbag Rendatin', tingkatJabatan: 'Kasubbag', statusKepegawaian: 'PNS', subbagian: 'Perencanaan, Data dan Informasi', role: 'Pegawai', isKomisaris: false },
  { no: '06', namaLengkap: 'ASEP HENRY EFFENDY', namaBelakang: 'Asep Henry', gigit: '19721127 199601 1 001', golongan: 'Penata Muda Tk. I, III/b', jabatan: 'Fungsional Umum', tingkatJabatan: 'Fungsional Umum', statusKepegawaian: 'PNS', subbagian: 'Keuangan, Umum dan Logistik', role: 'Pegawai', isKomisaris: false },
  { no: '07', namaLengkap: 'PEGAWAI 07', namaBelakang: 'Pegawai 07', gigit: '19920602 202012 1 006', golongan: 'Penata Muda Tk. I, III/b', jabatan: 'Fungsional Umum', tingkatJabatan: 'Fungsional Umum', statusKepegawaian: 'PNS', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '08', namaLengkap: 'BINTANG YUDHO YUONO, SH.', namaBelakang: 'Bintang', gigit: '19950619 202012 1 006', golongan: 'Penata Muda Tk. I, III/b', jabatan: 'Fungsional', tingkatJabatan: 'Fungsional', statusKepegawaian: 'PNS', subbagian: 'Teknis Penyelenggaraan dan Hukum', role: 'Pegawai', isKomisaris: false },
  { no: '09', namaLengkap: 'ERI SOPYAN', namaBelakang: 'Eri', gigit: '19740705 201407 1 003', golongan: 'Penata Muda III/a', jabatan: 'Fungsional Umum', tingkatJabatan: 'Fungsional Umum', statusKepegawaian: 'PNS', subbagian: 'Keuangan, Umum dan Logistik', role: 'Pegawai', isKomisaris: false },
  { no: '10', namaLengkap: 'PEGAWAI 10 (SEKRETARIS)', namaBelakang: 'Pegawai 10', gigit: '19751119 200912 1 002', golongan: 'Pembina, IV/a', jabatan: 'Sekretaris', tingkatJabatan: 'Sekretaris', statusKepegawaian: 'PNS', subbagian: '-', role: 'Sekretaris', isKomisaris: false },
  { no: '11', namaLengkap: 'RESNA RISTIANA, S.IP.', namaBelakang: 'Resna', gigit: '198609212025121014', golongan: 'PPPK', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PPPK', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '12', namaLengkap: 'NENENG HERLINA, S.IP.', namaBelakang: 'Neneng', gigit: '198610052024212016', golongan: 'PPPK', jabatan: 'Ahli Pertama-Penata Kelola Pemilu', tingkatJabatan: 'Ahli Pertama-Penata Kelola Pemilu', statusKepegawaian: 'PPPK', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '13', namaLengkap: 'ASEP NURDIN', namaBelakang: 'Asep Nurdin', gigit: '197705152025211028', golongan: 'PPPK', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PPPK', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '14', namaLengkap: 'ANDRI RUSTANDI', namaBelakang: 'Andri', gigit: '198008222025211007', golongan: 'PPPK', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PPPK', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '15', namaLengkap: 'ASEP MULYANA', namaBelakang: 'Asep Mulyana', gigit: '197408102025211021', golongan: 'PPPK', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PPPK', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '16', namaLengkap: 'AGUS ROHMANA', namaBelakang: 'Agus', gigit: '198202022025211024', golongan: 'PPPK', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PPPK', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '17', namaLengkap: 'MUHAMAD SOLAH', namaBelakang: 'Solah', gigit: '200102052025211008', golongan: 'PPPK', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PPPK', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '18', namaLengkap: 'DENDY YOGA PERMANA', namaBelakang: 'Dendy', gigit: '198807182024211015', golongan: 'PPPK', jabatan: 'Ahli Pertama-Penata Kelola Pemilu', tingkatJabatan: 'Ahli Pertama-Penata Kelola Pemilu', statusKepegawaian: 'PPPK', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '19', namaLengkap: 'AGUNG JULIYAWAN', namaBelakang: 'Agung', gigit: '199607052025211034', golongan: 'PPPK', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PPPK', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '20', namaLengkap: 'MOH FAUZI RAKHMAN, S.Kom', namaBelakang: 'Fauzi Rakhman', gigit: '199907042025211017', golongan: 'PPPK', jabatan: 'Ahli Pertama-Penata Kelola Pemilu', tingkatJabatan: 'Ahli Pertama-Penata Kelola Pemilu', statusKepegawaian: 'PPPK', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '21', namaLengkap: 'GINA SANIA', namaBelakang: 'Gina', gigit: '199602062025212048', golongan: 'PPPK', jabatan: 'Ahli Pertama-Penata Kelola Pemilu', tingkatJabatan: 'Ahli Pertama-Penata Kelola Pemilu', statusKepegawaian: 'PPPK', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '22', namaLengkap: 'ASEP SAEPULLOH', namaBelakang: 'Asep Saepulloh', gigit: '-', golongan: 'PPNPN', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'Non-ASN', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: '24', namaLengkap: 'DEDI SETIADI', namaBelakang: 'Dedi', gigit: '196901202025211003', golongan: 'PPPK', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PPPK', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: 'A1', namaLengkap: 'KASMIN BELLE', namaBelakang: 'Kasmin', gigit: '-', golongan: 'Komisioner KPU', jabatan: 'Ketua', tingkatJabatan: 'Ketua', statusKepegawaian: 'Komisioner KPU', subbagian: '-', role: 'Admin', isKomisaris: true },
  { no: 'B1', namaLengkap: 'BUDI ARDIANSYAH', namaBelakang: 'Budi', gigit: '-', golongan: 'Komisioner KPU', jabatan: 'Anggota', tingkatJabatan: 'Anggota', statusKepegawaian: 'Komisioner KPU', subbagian: '-', role: 'Pegawai', isKomisaris: true },
  { no: 'C1', namaLengkap: 'RUDINI', namaBelakang: 'Rudini', gigit: '-', golongan: 'Komisioner KPU', jabatan: 'Anggota', tingkatJabatan: 'Anggota', statusKepegawaian: 'Komisioner KPU', subbagian: '-', role: 'Pegawai', isKomisaris: true },
  { no: 'D1', namaLengkap: 'SAMINGUN', namaBelakang: 'Samingun', gigit: '-', golongan: 'Komisioner KPU', jabatan: 'Anggota', tingkatJabatan: 'Anggota', statusKepegawaian: 'Komisioner KPU', subbagian: '-', role: 'Pegawai', isKomisaris: true },
  { no: 'E1', namaLengkap: "ABDULLAH AHMAD MULYA SYAFE'I", namaBelakang: 'Abdullah', gigit: '-', golongan: 'Komisioner KPU', jabatan: 'Anggota', tingkatJabatan: 'Anggota', statusKepegawaian: 'Komisioner KPU', subbagian: '-', role: 'Pegawai', isKomisaris: true },
  { no: 'E2', namaLengkap: 'MUHAMMAD HABIBURROHMAN', namaBelakang: 'Habiburrohman', gigit: '200111172025061004', golongan: 'Penata Muda III/a', jabatan: 'Fungsional', tingkatJabatan: 'Fungsional', statusKepegawaian: 'PNS', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: 'F1', namaLengkap: 'DINDA AVIANI DWI PUTRI', namaBelakang: 'Dinda', gigit: '199609252025062002', golongan: 'Penata Muda III/a', jabatan: 'Fungsional', tingkatJabatan: 'Fungsional', statusKepegawaian: 'PNS', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: 'G1', namaLengkap: 'TITA ROSITA MULYANI', namaBelakang: 'Tita', gigit: '199706042025062010', golongan: 'Penata Muda III/a', jabatan: 'Fungsional', tingkatJabatan: 'Fungsional', statusKepegawaian: 'PNS', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: 'G2', namaLengkap: "AZWAR MI'RAJ", namaBelakang: 'Azwar', gigit: '200010252025061006', golongan: 'Penata Muda III/a', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PNS', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: 'H1', namaLengkap: 'MOCHAMAD YUSUF ADHIYAKSA', namaBelakang: 'Yusuf', gigit: '199910142025061004', golongan: 'Penata Muda III/a', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PNS', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: 'I1', namaLengkap: 'SITI RAHMAWATI ZAINUDDIN', namaBelakang: 'Siti', gigit: '200004032025062008', golongan: 'Penata Muda III/a', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PNS', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: 'J1', namaLengkap: 'SUSANTI', namaBelakang: 'Susanti', gigit: '199205262025062003', golongan: 'Penata Muda III/a', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PNS', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: 'K1', namaLengkap: 'KELVIN DENGGAN DO VITO SIAAHAN', namaBelakang: 'Kelvin', gigit: '200109302025061004', golongan: 'Penata Muda III/a', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PNS', subbagian: '-', role: 'Pegawai', isKomisaris: false },
  { no: 'L1', namaLengkap: 'MUHAMMAD ARIEH GUNAWAN', namaBelakang: 'Arieh', gigit: '199401162025061004', golongan: 'Penata Muda III/a', jabatan: 'Pelaksana', tingkatJabatan: 'Pelaksana', statusKepegawaian: 'PNS', subbagian: '-', role: 'Pegawai', isKomisaris: false },
];
