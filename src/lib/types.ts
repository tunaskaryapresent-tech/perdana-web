export type RoleName = 'Admin' | 'Ketua' | 'Sekretaris' | 'PPK' | 'Bendahara' | 'Pegawai';

export type MenuId =
  | 'dasbor'
  | 'pegawai'
  | 'pengajuan'
  | 'pembayaran'
  | 'laporan'
  | 'analitik'
  | 'lacak'
  | 'chat'
  | 'pengaturan'
  | 'profil';

export interface SessionUser {
  id: number;
  kodeUser: string;
  nama: string;
  namaLengkap: string;
  role: RoleName;
  email: string;
  isKomisaris: boolean;
}

export interface PegawaiItem {
  id: number;
  kodeUser: string;
  namaBelakang: string;
  namaLengkap: string;
  gigit: string;
  jabatan: string;
  tingkatJabatan: string;
  golongan: string;
  statusKepegawaian: string;
  subbagian: string;
  email: string;
  telepon: string;
  peranSistem: RoleName;
  isKomisaris: boolean;
  statusData: string;
  avatarDocId?: number | null;
}

export interface PengajuanItem {
  id: number;
  kodePengajuan: string;
  judul: string;
  kategori: string;
  tujuan: string;
  deskripsi: string;
  tglBerangkat: string;
  tglKembali: string;
  transportasi: string;
  paket: string;
  alamat: string;
  peserta: string;
  status: string;
  nomorSt: string;
  nomorSppd: string;
  dasarSt: string;
  undanganDocId: number | null;
  undanganFileName: string;
  createdBy: string;
  approvedBy: string;
  approvedAt: string | null;
  catatanPenolakan?: string;
  alasanPembatalan: string;
  dibatalkanOleh: string;
  dibatalkanAt: string | null;
  createdAt: string;
}

export interface LaporanItem {
  id: number;
  kodeLaporan: string;
  pengajuanIds: string;
  judulGabungan: string;
  deskripsi: string;
  fotoDocId: number | null;
  fotoFileName: string;
  foto2DocId: number | null;
  foto3DocId: number | null;
  hotelDocId: number | null;
  hotelFileName: string;
  bensinDocId: number | null;
  bensinFileName: string;
  lainDocId: number | null;
  lainFileName: string;
  finalTtdDocId: number | null;
  finalTtdFileName: string;
  status: string;
  createdBy: string;
  createdAt: string;
}

export interface PesertaBiayaItem {
  nama: string;
  nip: string;
  golongan: string;
  jabatan: string;
  harian: number;
  transport: number;
  bensin: number;
  hotel: number;
  representasi: number;
  total: number;
}

export interface PembayaranItem {
  id: number;
  kodePembayaran: string;
  kodePengajuan: string;
  judulPengajuan: string;
  tujuanPengajuan: string;
  tglBerangkat: string;
  tglKembali: string;
  nomorSt: string;
  detailBiaya: PesertaBiayaItem[];
  totalKeseluruhan: number;
  sumberDana: string;
  akunBelanja: string;
  kodeKegiatan: string;
  namaPpk: string;
  nipPpk: string;
  namaBendahara: string;
  nipBendahara: string;
  status: string;
  createdBy: string;
  approvedBy: string;
  approvedAt: string | null;
  catatanPenolakan?: string;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  timestamp: string;
  userId: string;
  userName: string;
  action: string;
  targetId: string;
  keterangan: string;
}

export interface ScheduleConflict {
  nama: string;
  kodePengajuan: string;
  nomorSt?: string;
  judul: string;
  tujuan: string;
  tglBerangkat: string;
  tglKembali: string;
  status: string;
}

export interface DashboardStats {
  total: number;
  bulanIni: number;
  disetujui: number;
  menunggu: number;
  ditolak: number;
  pengeluaran: number;
  chartLabels: string[];
  chartUsulan: number[];
  chartDisetujui: number[];
  kategoriLabels: string[];
  kategoriData: number[];
  transportLabels: string[];
  transportData: number[];
  sumberDanaLabels: string[];
  sumberDanaData: number[];
}

export interface SatkerConfig {
  name: string;
  code: string;
  address: string;
  city: string;
  defaultPpkName: string;
  defaultPpkNip: string;
  defaultBendaharaName: string;
  defaultBendaharaNip: string;
}

export interface AppDataPayload {
  satker: SatkerConfig;
  currentUser: PegawaiItem | null;
  pegawai: PegawaiItem[];
  /** Pendaftar yang menunggu persetujuan (hanya terisi untuk Admin). */
  pendaftar: PegawaiItem[];
  pengajuan: PengajuanItem[];
  laporan: LaporanItem[];
  pembayaran: PembayaranItem[];
  roleMap: Record<string, MenuId[]>;
  /** Butir Dasar yang berlaku untuk Surat Tugas berikutnya. */
  dasarSt: string[];
  logs: AuditLogItem[];
  stats: DashboardStats;
}

export interface ChatRoomItem {
  id: number;
  kodeRoom: string;
  type: 'GROUP' | 'DIRECT';
  name: string;
  memberIds: number[];
  peerId?: number | null;
  peerJabatan?: string;
  peerAvatarDocId?: number | null;
  lastMessage?: string;
  lastSenderName?: string;
  lastMessageAt?: string | null;
  updatedAt: string;
  unread: number;
  canManage: boolean;
}

export interface ChatMessageItem {
  id: number;
  roomId: number;
  senderId: number;
  senderName: string;
  content: string;
  createdAt: string;
  clientId: string | null;
  deleted: boolean;
  replyTo: { id: number; senderName: string; content: string } | null;
  attachment: { docId: number; fileName: string; mimeType: string } | null;
}

export interface ChatReadItem {
  userId: number;
  lastReadId: number;
}

export interface ChatSyncPayload {
  rooms: ChatRoomItem[];
  /** Ruang yang isinya disertakan; null bila tidak ada ruang yang bisa dibuka. */
  roomId: number | null;
  messages: ChatMessageItem[];
  hasOlder: boolean;
  deletedIds: number[];
  reads: ChatReadItem[];
}

export interface ChatSummary {
  unread: number;
  latest: { messageId: number; roomId: number; roomName: string; senderName: string } | null;
}
