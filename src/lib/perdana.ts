import type { MenuId, PegawaiItem, PengajuanItem, RoleName, SatkerConfig, ScheduleConflict } from './types';

export const SATKER_CONFIG: SatkerConfig = {
  name: process.env.NEXT_PUBLIC_SATKER_NAME || 'KPU Kabupaten Sukabumi',
  code: process.env.NEXT_PUBLIC_SATKER_CODE || '657012',
  address: 'Jl. Letkol Eddie Soekardi, Babakan, Kec. Cisaat, Kabupaten Sukabumi, Jawa Barat 43152',
  city: 'Cisaat',
  defaultPpkName: 'NANANG SETIADI, S.Sos',
  defaultPpkNip: '19740210 200212 1 005',
  defaultBendaharaName: 'ERI SOPYAN',
  defaultBendaharaNip: '19740705 201407 1 003',
};

export const ALL_MENUS: { id: MenuId; name: string }[] = [
  { id: 'dasbor', name: 'Dasbor' },
  { id: 'pegawai', name: 'Data Pegawai' },
  { id: 'pengajuan', name: 'Pengajuan' },
  { id: 'pembayaran', name: 'Pembayaran' },
  { id: 'laporan', name: 'Laporan Perjalanan' },
  { id: 'analitik', name: 'Analitik' },
  { id: 'lacak', name: 'Lacak Pengajuan' },
  { id: 'chat', name: 'Chat' },
  { id: 'pengaturan', name: 'Pengaturan' },
  { id: 'profil', name: 'Profil' },
];

export const VALID_ROLES: RoleName[] = ['Admin', 'Ketua', 'Sekretaris', 'PPK', 'Bendahara', 'Pegawai'];

export function normalizeRoleName(raw: unknown): RoleName {
  const s = String(raw || '').trim();
  if (VALID_ROLES.includes(s as RoleName)) return s as RoleName;
  return 'Pegawai';
}

export const DEFAULT_ROLE_MAP: Record<RoleName, MenuId[]> = {
  Admin: ['dasbor', 'pegawai', 'pengajuan', 'pembayaran', 'laporan', 'analitik', 'lacak', 'chat', 'pengaturan', 'profil'],
  Ketua: ['dasbor', 'pengajuan', 'laporan', 'lacak', 'analitik', 'chat', 'profil'],
  Sekretaris: ['dasbor', 'pengajuan', 'laporan', 'lacak', 'analitik', 'chat', 'profil'],
  PPK: ['dasbor', 'pengajuan', 'pembayaran', 'laporan', 'lacak', 'analitik', 'chat', 'profil'],
  Bendahara: ['dasbor', 'pengajuan', 'pembayaran', 'laporan', 'lacak', 'analitik', 'chat', 'profil'],
  Pegawai: ['dasbor', 'pengajuan', 'laporan', 'lacak', 'chat', 'profil'],
};

export const PNS_RANKS = [
  'II/a - Pengatur Muda',
  'II/b - Pengatur Muda Tk. I',
  'II/c - Pengatur',
  'II/d - Pengatur Tk. I',
  'III/a - Penata Muda',
  'III/b - Penata Muda Tk. I',
  'III/c - Penata',
  'III/d - Penata Tk. I',
  'IV/a - Pembina',
  'IV/b - Pembina Tk. I',
  'IV/c - Pembina Utama Muda',
  'IV/d - Pembina Utama Madya',
  'IV/e - Pembina Utama',
];

export const PPPK_RANKS = [
  'Golongan V',
  'Golongan VI',
  'Golongan VII',
  'Golongan VIII',
  'Golongan IX',
  'Golongan X',
  'Golongan XI',
  'Golongan XII',
  'Golongan XIII',
  'Golongan XIV',
  'Golongan XV',
  'Golongan XVI',
  'Golongan XVII',
];

export const SUBBAGIAN_LIST = [
  'Keuangan, Umum dan Logistik',
  'Sosialisasi, Pendidikan Pemilih, Partisipasi Masyarakat, dan SDM',
  'Perencanaan, Data dan Informasi',
  'Teknis Penyelenggaraan dan Hukum',
];

export const SUMBER_DANA_LIST = [
  { value: 'APBN (DIPA KPU)', label: 'APBN (DIPA KPU Satker Sukabumi)' },
  { value: 'Dana Hibah Pilkada (NPHD)', label: 'Dana Hibah Pilkada (NPHD Pemda Kab. Sukabumi)' },
  { value: 'Dana Hibah Pemprov Jabar', label: 'Dana Hibah Pemprov Jawa Barat' },
];

export const MAK_LIST = [
  { value: '524111', label: '524111 - Belanja Perjalanan Dinas Biasa' },
  { value: '524113', label: '524113 - Belanja Perjalanan Dinas Dalam Kota' },
  { value: '524114', label: '524114 - Belanja Paket Meeting Dalam Kota (Fullboard/Fullday)' },
  { value: '524119', label: '524119 - Belanja Paket Meeting Luar Kota' },
  { value: '521219', label: '521219 - Belanja Non-Operasional Lainnya (Hibah Pilkada)' },
];

export const BULAN_INDO = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const HARI_INDO = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/** Tanggal di Sukabumi (WIB) sebagai YYYY-MM-DD, tidak bergantung zona waktu server. */
export function tanggalWib(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(date);
}

export function tanggalHariIni(): string {
  return tanggalWib(new Date());
}

export function isTanggalIso(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

export function normalizeKategori(raw: unknown): 'Komisioner' | 'Sekretariat' {
  return String(raw || '').toLowerCase().includes('komisioner') ? 'Komisioner' : 'Sekretariat';
}

export function formatTanggalIndo(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parts = String(dateStr).slice(0, 10).split('-');
  if (parts.length === 3) {
    const tahun = parseInt(parts[0], 10);
    const bulan = parseInt(parts[1], 10) - 1;
    const tanggal = parseInt(parts[2], 10);
    if (!Number.isNaN(tahun) && !Number.isNaN(bulan) && !Number.isNaN(tanggal)) {
      const dateObj = new Date(tahun, bulan, tanggal);
      return `${HARI_INDO[dateObj.getDay()]}, ${tanggal} ${BULAN_INDO[bulan]} ${tahun}`;
    }
  }
  const d = new Date(dateStr);
  if (!Number.isNaN(d.getTime())) {
    return `${HARI_INDO[d.getDay()]}, ${d.getDate()} ${BULAN_INDO[d.getMonth()]} ${d.getFullYear()}`;
  }
  return String(dateStr);
}

export function formatTanggalSingkat(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parts = String(dateStr).slice(0, 10).split('-');
  if (parts.length === 3) {
    const tahun = parseInt(parts[0], 10);
    const bulan = parseInt(parts[1], 10) - 1;
    const tanggal = parseInt(parts[2], 10);
    if (!Number.isNaN(tahun) && !Number.isNaN(bulan) && !Number.isNaN(tanggal)) {
      return `${tanggal} ${BULAN_INDO[bulan]} ${tahun}`;
    }
  }
  const d = new Date(dateStr);
  if (!Number.isNaN(d.getTime())) {
    return `${d.getDate()} ${BULAN_INDO[d.getMonth()]} ${d.getFullYear()}`;
  }
  return String(dateStr);
}

const bulanPendek = (idx: number) => BULAN_INDO[idx].slice(0, 3);

/** Rentang tanggal ringkas: "8–10 Sep 2026", "30 Des 2026 – 2 Jan 2027". */
export function formatRentangTanggal(mulai?: string | null, selesai?: string | null): string {
  const a = String(mulai || '').slice(0, 10);
  const b = String(selesai || '').slice(0, 10) || a;
  if (!isTanggalIso(a) || !isTanggalIso(b)) return `${mulai || '-'} s.d. ${selesai || '-'}`;
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  const akhir = `${d2} ${bulanPendek(m2 - 1)} ${y2}`;
  if (a === b) return akhir;
  if (y1 !== y2) return `${d1} ${bulanPendek(m1 - 1)} ${y1} – ${akhir}`;
  if (m1 !== m2) return `${d1} ${bulanPendek(m1 - 1)} – ${akhir}`;
  return `${d1}–${akhir}`;
}

/** "2026-12" menjadi "Desember 2026". */
export function formatBulanTahun(ym: string): string {
  const [y, m] = ym.split('-');
  const nama = BULAN_INDO[Number(m) - 1];
  return nama ? `${nama} ${y}` : ym;
}

export function formatRupiah(value: number): string {
  const num = Number(value) || 0;
  return 'Rp ' + Math.round(num).toLocaleString('id-ID');
}

export function terbilang(angkaRaw: number): string {
  const angka = Math.floor(Math.abs(Number(angkaRaw) || 0));
  if (angka === 0) return 'Nol';
  const bilangan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];

  function convert(n: number): string {
    if (n < 12) return bilangan[n];
    if (n < 20) return `${convert(n - 10)} Belas`;
    if (n < 100) return `${convert(Math.floor(n / 10))} Puluh${n % 10 ? ' ' + convert(n % 10) : ''}`;
    if (n < 200) return `Seratus${n - 100 ? ' ' + convert(n - 100) : ''}`;
    if (n < 1000) return `${convert(Math.floor(n / 100))} Ratus${n % 100 ? ' ' + convert(n % 100) : ''}`;
    if (n < 2000) return `Seribu${n - 1000 ? ' ' + convert(n - 1000) : ''}`;
    if (n < 1000000) return `${convert(Math.floor(n / 1000))} Ribu${n % 1000 ? ' ' + convert(n % 1000) : ''}`;
    if (n < 1000000000) return `${convert(Math.floor(n / 1000000))} Juta${n % 1000000 ? ' ' + convert(n % 1000000) : ''}`;
    return `${convert(Math.floor(n / 1000000000))} Miliar${n % 1000000000 ? ' ' + convert(n % 1000000000) : ''}`;
  }

  return convert(angka).replace(/\s+/g, ' ').trim();
}

export function hitungLamaHari(tglBerangkat?: string, tglKembali?: string): number {
  if (!tglBerangkat || !tglKembali) return 1;
  const p1 = tglBerangkat.slice(0, 10).split('-').map(Number);
  const p2 = tglKembali.slice(0, 10).split('-').map(Number);
  if (p1.length !== 3 || p2.length !== 3) return 1;
  const d1 = new Date(p1[0], p1[1] - 1, p1[2]);
  const d2 = new Date(p2[0], p2[1] - 1, p2[2]);
  const diffDays = Math.round(Math.abs(d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, diffDays);
}

/**
 * Menghitung jumlah hari kerja (Senin–Jumat) yang telah berlalu setelah tglKembali sampai hari ini.
 * Dipakai untuk pengingat kepatuhan laporan H+3 (peringatan) dan H+5 (kritis / lewat batas SPIP/BPK).
 */
export function hitungHariKerjaSejak(tglKembali?: string | null, refDateIso?: string): number {
  if (!tglKembali) return 0;
  const startParts = String(tglKembali).slice(0, 10).split('-').map(Number);
  if (startParts.length !== 3 || startParts.some((n) => Number.isNaN(n))) return 0;

  const endStr = refDateIso || tanggalHariIni();
  const endParts = endStr.slice(0, 10).split('-').map(Number);
  if (endParts.length !== 3 || endParts.some((n) => Number.isNaN(n))) return 0;

  const cursor = new Date(startParts[0], startParts[1] - 1, startParts[2]);
  const end = new Date(endParts[0], endParts[1] - 1, endParts[2]);
  if (cursor >= end) return 0;

  let businessDays = 0;
  cursor.setDate(cursor.getDate() + 1);
  while (cursor <= end) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) businessDays += 1;
    cursor.setDate(cursor.getDate() + 1);
  }
  return businessDays;
}

export function getLaporanDeadlineStatus(
  tglKembali?: string | null,
  refDateIso?: string
): { hariKerja: number; level: 'normal' | 'warning' | 'critical'; label: string } {
  const hariKerja = hitungHariKerjaSejak(tglKembali, refDateIso);
  if (hariKerja >= 5) {
    return { hariKerja, level: 'critical', label: `Lewat Batas H+${hariKerja} Hari Kerja` };
  }
  if (hariKerja >= 3) {
    return { hariKerja, level: 'warning', label: `Segera Lapor (H+${hariKerja} Hari Kerja)` };
  }
  return {
    hariKerja,
    level: 'normal',
    label: hariKerja > 0 ? `H+${hariKerja} Hari Kerja` : 'Baru Selesai',
  };
}

export function formatLamaHari(tglBerangkat?: string, tglKembali?: string): string {
  const days = hitungLamaHari(tglBerangkat, tglKembali);
  return `${days} (${terbilang(days)}) Hari`;
}

export function parseDaftarPeserta(
  rawPeserta: string | string[] | null | undefined,
  dbUsers: Partial<PegawaiItem>[] = []
): string[] {
  if (!rawPeserta) return [];
  if (Array.isArray(rawPeserta)) {
    return rawPeserta.map((n) => String(n).trim()).filter(Boolean);
  }
  const str = String(rawPeserta).trim();
  if (!str) return [];

  if (str.includes(';') || str.includes('\n') || str.includes('|')) {
    return str
      .split(/[;\n|]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const allKnown: string[] = [];
  for (const u of dbUsers) {
    if (u.namaLengkap) allKnown.push(String(u.namaLengkap).trim());
  }

  const uniqueKnown = [...new Set(allKnown)].sort((a, b) => b.length - a.length);
  let testStr = str;
  const tokens: { token: string; name: string }[] = [];

  uniqueKnown.forEach((knownName, idx) => {
    if (!knownName) return;
    const escaped = knownName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped, 'gi');
    if (re.test(testStr)) {
      const token = `__TOKEN_PESERTA_${idx}__`;
      tokens.push({ token, name: knownName });
      testStr = testStr.replace(re, token);
    }
  });

  if (tokens.length > 0) {
    const parts = testStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const result: string[] = [];
    for (const part of parts) {
      let replaced = part;
      for (const t of tokens) {
        if (replaced.includes(t.token)) {
          replaced = replaced.replace(t.token, t.name);
        }
      }
      if (replaced.trim()) result.push(replaced.trim());
    }
    if (result.length > 0) return result;
  }

  const rawParts = str
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const combined: string[] = [];
  const gelarRegex =
    /^(S\.|M\.|Drs\b|Dra\b|Ir\b|Dr\b|Prof\b|H\.|Hj\.|SH\b|S\.H\b|MH\b|M\.H\b|SE\b|S\.E\b|MM\b|M\.M\b|ST\b|S\.T\b|SP\b|S\.P\b|S\.Kom|M\.Si|S\.Sos|S\.IP|S\.Pd|S\.Si|M\.Kom|M\.Sc|A\.Md|Ph\.D)/i;

  for (const part of rawParts) {
    const pTrim = part.trim();
    if (combined.length > 0 && (gelarRegex.test(pTrim) || (pTrim.length <= 5 && /^[A-Z]/.test(pTrim)))) {
      combined[combined.length - 1] += ', ' + pTrim;
    } else {
      combined.push(pTrim);
    }
  }

  return combined;
}

export function cariUserDiList<T extends Partial<PegawaiItem>>(nama: string, dbUsers: T[]): T | null {
  if (!nama || !Array.isArray(dbUsers)) return null;
  const clean = String(nama).trim().toLowerCase();
  const exact = dbUsers.find((u) => String(u.namaLengkap || '').trim().toLowerCase() === clean);
  if (exact) return exact;
  return (
    dbUsers.find((u) => {
      const nl = String(u.namaLengkap || '').trim().toLowerCase();
      const nb = String(u.namaBelakang || '').trim().toLowerCase();
      return nl === clean || nb === clean || (clean.length >= 4 && (nl.includes(clean) || clean.includes(nl)));
    }) || null
  );
}

function hitungSkorGolonganPns(golRaw: string): number {
  const g = golRaw.toUpperCase();
  const ranks: [RegExp, number][] = [
    [/\bIV\s*\/\s*E\b/, 1],
    [/\bIV\s*\/\s*D\b/, 2],
    [/\bIV\s*\/\s*C\b/, 3],
    [/\bIV\s*\/\s*B\b/, 4],
    [/\bIV\s*\/\s*A\b/, 5],
    [/\bIII\s*\/\s*D\b/, 6],
    [/\bIII\s*\/\s*C\b/, 7],
    [/\bIII\s*\/\s*B\b/, 8],
    [/\bIII\s*\/\s*A\b/, 9],
    [/\bII\s*\/\s*D\b/, 10],
    [/\bII\s*\/\s*C\b/, 11],
    [/\bII\s*\/\s*B\b/, 12],
    [/\bII\s*\/\s*A\b/, 13],
    [/\bI\s*\/\s*D\b/, 14],
    [/\bI\s*\/\s*C\b/, 15],
    [/\bI\s*\/\s*B\b/, 16],
    [/\bI\s*\/\s*A\b/, 17],
  ];
  for (const [re, score] of ranks) {
    if (re.test(g)) return score;
  }
  if (g.includes('CPNS')) return 18;
  return 19;
}

function hitungSkorGolonganPppk(golRaw: string, isFungsional: boolean): number {
  const g = golRaw.toUpperCase();
  const romanMatch = g.match(/GOLONGAN\s+(XVII|XVI|XV|XIV|XIII|XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\b/);
  const romanMap: Record<string, number> = {
    XVII: 1,
    XVI: 2,
    XV: 3,
    XIV: 4,
    XIII: 5,
    XII: 6,
    XI: 7,
    X: 8,
    IX: 9,
    VIII: 10,
    VII: 11,
    VI: 12,
    V: 13,
    IV: 14,
    III: 15,
    II: 16,
    I: 17,
  };
  if (romanMatch && romanMap[romanMatch[1]]) {
    return romanMap[romanMatch[1]];
  }
  // Jika belum terisi angka Romawi eksplisit: PPPK Ahli Pertama / Fungsional di atas PPPK Pelaksana biasa
  return isFungsional ? 20 : 30;
}

export function stripGelarNama(namaLengkap: string): string {
  if (!namaLengkap) return '';
  let clean = String(namaLengkap).trim();
  // Hapus gelar belakang setelah koma (misal: ", S.Kom., M.Si", ", S.Sos.", ", SH., MH.")
  clean = clean.replace(/,\s*(S\.|M\.|SH\b|MH\b|SE\b|MM\b|ST\b|SP\b|A\.Md|Ph\.D|Drs\b|Dra\b).*$/i, '');
  // Hapus gelar depan umum
  clean = clean.replace(/^(Prof\.|Dr\.|Drs\.|Dra\.|Ir\.|H\.|Hj\.)\s+/gi, '');
  return clean.replace(/,+$/, '').trim().toUpperCase();
}

export function hitungBobotHierarkiPegawai(user: Partial<PegawaiItem> | null | undefined): number {
  if (!user) return 99;
  const jab = String(user.jabatan || '').toUpperCase();
  const tk = String(user.tingkatJabatan || '').toUpperCase();
  const stat = String(user.statusKepegawaian || '').toUpperCase();
  const gol = String(user.golongan || '').toUpperCase();

  // 1. KELOMPOK KOMISIONER: Ketua selalu paling atas, Anggota di bawahnya bebas
  if (jab.includes('KETUA') || tk.includes('KETUA')) return 1;
  if (
    user.isKomisaris ||
    jab.includes('ANGGOTA') ||
    tk.includes('ANGGOTA') ||
    stat.includes('KOMISIONER') ||
    gol.includes('KOMISIONER')
  ) {
    return 2;
  }

  // 2. KELOMPOK SEKRETARIAT
  // Paling atas: Sekretaris
  if (jab.includes('SEKRETARIS') || tk.includes('SEKRETARIS')) return 3;

  const pnsScore = hitungSkorGolonganPns(gol);

  // Kedua: Kasubbag / Kasubag (urut berdasarkan golongan PNS tertinggi)
  if (jab.includes('KASUBBAG') || jab.includes('KASUBAG') || tk.includes('KASUBBAG') || tk.includes('KASUBAG')) {
    return 4 + pnsScore / 100;
  }

  const isFungsional =
    jab.includes('FUNGSIONAL') ||
    tk.includes('FUNGSIONAL') ||
    jab.includes('AHLI') ||
    tk.includes('AHLI') ||
    jab.includes('PRANATA') ||
    tk.includes('PRANATA') ||
    jab.includes('ARSIPARIS') ||
    jab.includes('PENATA KELOLA');

  const isPppk = stat.includes('PPPK') || gol.includes('PPPK') || jab.includes('PPPK');
  const isNonAsn =
    stat.includes('NON-ASN') || stat.includes('PPNPN') || jab.includes('PPNPN') || gol.includes('PPNPN');
  const isPns = stat.includes('PNS') || stat.includes('CPNS') || (!isPppk && !isNonAsn && pnsScore <= 18);

  // Ketiga: PNS (urut berdasarkan golongan PNS tertinggi -> terendah, CPNS di bawah PNS definitif)
  if (isPns && !isPppk && !isNonAsn) {
    return 5 + pnsScore / 100 + (isFungsional ? 0 : 0.004);
  }

  // Keempat: PPPK (urut berdasarkan golongan PPPK tertinggi / Ahli Pertama -> PPPK biasa/Pelaksana)
  if (isPppk) {
    const pppkScore = hitungSkorGolonganPppk(gol, isFungsional);
    return 6 + pppkScore / 100;
  }

  // Kelima: PPNPN / Tenaga Non-ASN
  if (isNonAsn) {
    return 7;
  }

  return 90;
}

export function sortPesertaByHierarki(listNama: string[], dbUsers: Partial<PegawaiItem>[]): string[] {
  return [...listNama].sort((namaA, namaB) => {
    const userA = cariUserDiList(namaA, dbUsers);
    const userB = cariUserDiList(namaB, dbUsers);
    const bobotA = hitungBobotHierarkiPegawai(userA);
    const bobotB = hitungBobotHierarkiPegawai(userB);
    if (bobotA !== bobotB) return bobotA - bobotB;
    return String(namaA).localeCompare(String(namaB));
  });
}

export function isKomisionerUser(user: Partial<PegawaiItem> | null | undefined): boolean {
  if (!user) return false;
  if (user.isKomisaris) return true;
  const jab = String(user.jabatan || '').toUpperCase();
  const stat = String(user.statusKepegawaian || '').toUpperCase();
  const gol = String(user.golongan || '').toUpperCase();
  return (
    jab.includes('KETUA') ||
    jab.includes('ANGGOTA') ||
    stat.includes('KOMISIONER') ||
    gol.includes('KOMISIONER')
  );
}

export function resolveSignatory(
  kategori: string,
  dbUsers: Partial<PegawaiItem>[],
  pesertaList?: string[]
) {
  const kat = String(kategori || '').toLowerCase();
  let isKomisionerTrip = kat.includes('komisioner');

  // Fallback proteksi untuk data lama: jika semua peserta adalah Komisioner, tetap gunakan Ketua
  if (!isKomisionerTrip && Array.isArray(pesertaList) && pesertaList.length > 0) {
    const matched = pesertaList.map((n) => cariUserDiList(n, dbUsers)).filter(Boolean);
    if (matched.length > 0 && matched.every((u) => isKomisionerUser(u))) {
      isKomisionerTrip = true;
    }
  }

  if (isKomisionerTrip) {
    const ketua = dbUsers.find((u) => String(u.jabatan || '').toUpperCase().includes('KETUA'));
    return {
      namaTtd: ketua?.namaLengkap || 'KASMIN BELLE',
      nipTtd: '',
      jabatanTtd: 'Ketua',
      barisNip: '',
      isKomisioner: true,
    };
  }

  const sekretaris = dbUsers.find((u) => String(u.jabatan || '').toUpperCase().includes('SEKRETARIS'));
  const nip = sekretaris?.gigit && sekretaris.gigit !== '-' ? sekretaris.gigit : '198308112010121007';
  return {
    namaTtd: sekretaris?.namaLengkap || 'ARIS SETIAWAN, S.Kom., M.Si',
    nipTtd: nip,
    jabatanTtd: 'Sekretaris',
    barisNip: nip && nip !== '-' ? `NIP. ${nip}` : '',
    isKomisioner: false,
  };
}

function normalizeNamaCompare(nama: string): string {
  return String(nama || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeIdentityClean(str: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/[.,\s-]+/g, '')
    .trim();
}

function normalizeNipClean(nip?: string | null): string {
  const digits = String(nip || '').replace(/[^0-9]/g, '');
  return digits.length >= 8 ? digits : '';
}

export type OfficialCheckUser = {
  id?: number;
  kodeUser?: string;
  nama?: string;
  namaBelakang?: string;
  namaLengkap?: string;
  gigit?: string;
  jabatan?: string;
  tingkatJabatan?: string;
  role?: string;
  peranSistem?: string;
};

export function isAdminUser(user: OfficialCheckUser | null | undefined): boolean {
  if (!user) return false;
  return user.peranSistem === 'Admin' || user.role === 'Admin';
}

/*
 * Wewenang hanya berasal dari Peran Sistem dan NIP, yang keduanya cuma bisa diisi Admin.
 * Teks jabatan, nama, dan data pada formulir pembayaran tidak boleh memberi wewenang.
 */
export function isKetuaUser(user: OfficialCheckUser | null | undefined): boolean {
  if (!user) return false;
  return user.peranSistem === 'Ketua' || user.role === 'Ketua';
}

export function isSekretarisUser(user: OfficialCheckUser | null | undefined): boolean {
  if (!user) return false;
  return user.peranSistem === 'Sekretaris' || user.role === 'Sekretaris';
}

function hasNip(user: OfficialCheckUser, nip: string): boolean {
  const userNip = normalizeNipClean(user.gigit);
  return Boolean(userNip) && userNip === normalizeNipClean(nip);
}

export function isPpkUser(user: OfficialCheckUser | null | undefined): boolean {
  if (!user) return false;
  return user.peranSistem === 'PPK' || user.role === 'PPK' || hasNip(user, SATKER_CONFIG.defaultPpkNip);
}

export function isBendaharaUser(user: OfficialCheckUser | null | undefined): boolean {
  if (!user) return false;
  return (
    user.peranSistem === 'Bendahara' ||
    user.role === 'Bendahara' ||
    hasNip(user, SATKER_CONFIG.defaultBendaharaNip)
  );
}

/**
 * Pejabat yang menerima notifikasi masuk atas pengajuan perjalanan dinas:
 * Sekretaris, Ketua, Admin, Bendahara, dan PPK.
 */
export function isPejabatNotifReceiver(user: OfficialCheckUser | null | undefined): boolean {
  return (
    isAdminUser(user) ||
    isKetuaUser(user) ||
    isSekretarisUser(user) ||
    isPpkUser(user) ||
    isBendaharaUser(user)
  );
}

/**
 * Pemeriksaan ketat apakah user termasuk dalam daftar peserta perjalanan dinas.
 * Mencegah salah kirim notifikasi ke pegawai lain yang memiliki nama depan serupa.
 */
export function isUserParticipantInTrip(
  user: OfficialCheckUser | null | undefined,
  rawPeserta: string | string[] | null | undefined,
  dbUsers: Partial<PegawaiItem>[] = []
): boolean {
  if (!user || !rawPeserta) return false;
  const parsed = parseDaftarPeserta(rawPeserta, dbUsers);
  if (parsed.length === 0) return false;

  const userFullClean = normalizeIdentityClean(user.namaLengkap || '');
  const userNickClean = normalizeIdentityClean(user.namaBelakang || user.nama || '');

  for (const entry of parsed) {
    const entryClean = normalizeIdentityClean(entry);
    if (!entryClean) continue;
    if (userFullClean && entryClean === userFullClean) return true;
    if (userNickClean && userNickClean.length >= 3 && entryClean === userNickClean) return true;
    if (dbUsers.length > 0) {
      const resolved = cariUserDiList(entry, dbUsers);
      if (resolved) {
        if (user.id && resolved.id && resolved.id === user.id) return true;
        if (user.kodeUser && resolved.kodeUser && resolved.kodeUser === user.kodeUser) return true;
        const resolvedClean = normalizeIdentityClean(resolved.namaLengkap || '');
        if (userFullClean && resolvedClean && resolvedClean === userFullClean) return true;
      }
    }
  }
  return false;
}

/** Pengajuan yang ditolak atau dibatalkan tidak lagi mengisi jadwal peserta. */
export function isPengajuanBerlaku(status: string): boolean {
  return status !== 'Ditolak' && status !== 'Dibatalkan';
}

/** Pejabat yang berwenang atas ST suatu kategori: menyetujui, menolak, dan membatalkan. */
export function bisaMemutuskanSt(user: Parameters<typeof isSekretarisUser>[0], kategori: string): boolean {
  return (
    isAdminUser(user) ||
    (isSekretarisUser(user) && kategori === 'Sekretariat') ||
    (isKetuaUser(user) && kategori.toLowerCase().includes('komisioner'))
  );
}

export function checkScheduleConflicts(
  pesertaList: string[],
  tglBerangkat: string,
  tglKembali: string,
  existingPengajuan: PengajuanItem[],
  excludeKode?: string,
  dbUsers: Partial<PegawaiItem>[] = []
): ScheduleConflict[] {
  if (!pesertaList.length || !tglBerangkat || !tglKembali) return [];
  const startReq = new Date(tglBerangkat.slice(0, 10)).getTime();
  const endReq = new Date(tglKembali.slice(0, 10)).getTime();
  if (Number.isNaN(startReq) || Number.isNaN(endReq)) return [];

  const canonicalKey = (rawName: string) => {
    const matched = dbUsers.length > 0 ? cariUserDiList(rawName, dbUsers) : null;
    if (matched?.namaLengkap) return normalizeNamaCompare(matched.namaLengkap);
    return normalizeNamaCompare(rawName);
  };

  const conflicts: ScheduleConflict[] = [];
  for (const p of existingPengajuan) {
    if (p.kodePengajuan === excludeKode || !isPengajuanBerlaku(p.status)) continue;
    const pStart = new Date(p.tglBerangkat.slice(0, 10)).getTime();
    const pEnd = new Date(p.tglKembali.slice(0, 10)).getTime();
    if (Number.isNaN(pStart) || Number.isNaN(pEnd)) continue;

    if (startReq <= pEnd && endReq >= pStart) {
      const pPesertaKeys = parseDaftarPeserta(p.peserta, dbUsers).map((n) => canonicalKey(n));
      for (const nama of pesertaList) {
        const reqKey = canonicalKey(nama);
        const matched = pPesertaKeys.some((existingKey) => existingKey === reqKey);
        if (matched) {
          conflicts.push({
            nama,
            kodePengajuan: p.kodePengajuan,
            nomorSt: p.nomorSt || undefined,
            judul: p.judul,
            tujuan: p.tujuan,
            tglBerangkat: p.tglBerangkat,
            tglKembali: p.tglKembali,
            status: p.status,
          });
        }
      }
    }
  }
  return conflicts;
}
