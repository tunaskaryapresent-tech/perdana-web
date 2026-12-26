import { prisma } from './prisma';
import { runSeed } from '../../prisma/seed';
import { ambilDasarSt } from './dasar-st-db';
import { DEFAULT_ROLE_MAP, SATKER_CONFIG, normalizeRoleName } from './perdana';
import type {
  AppDataPayload,
  DashboardStats,
  MenuId,
  PegawaiItem,
  PembayaranItem,
  PengajuanItem,
  PesertaBiayaItem,
  RoleName,
  SessionUser,
} from './types';

let initializedOnce = false;

export async function ensureInitialized(): Promise<void> {
  if (initializedOnce) return;
  const [userCount, roleCount] = await Promise.all([
    prisma.user.count(),
    prisma.roleAccess.count(),
  ]);
  if (userCount === 0 || roleCount === 0) {
    await runSeed(prisma);
  }
  initializedOnce = true;
}

export async function appendAuditLog(
  userId: string,
  userName: string,
  action: string,
  targetId = '-',
  keterangan = ''
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: userId || 'SYSTEM',
        userName: userName || 'Sistem',
        action,
        targetId,
        keterangan,
      },
    });
  } catch (err) {
    console.warn('Gagal mencatat audit log:', err);
  }
}

export async function generateNextCode(
  table: 'user' | 'pengajuan' | 'laporan' | 'pembayaran',
  prefix: 'USR' | 'PJN' | 'LPR' | 'PMB'
): Promise<string> {
  let count = 0;
  if (table === 'user') count = await prisma.user.count();
  else if (table === 'pengajuan') count = await prisma.pengajuan.count();
  else if (table === 'laporan') count = await prisma.laporan.count();
  else if (table === 'pembayaran') count = await prisma.pembayaran.count();

  let num = count + 1;
  while (true) {
    const candidate = `${prefix}-${String(num).padStart(4, '0')}`;
    let exists = false;
    if (table === 'user') exists = Boolean(await prisma.user.findUnique({ where: { kodeUser: candidate } }));
    else if (table === 'pengajuan') exists = Boolean(await prisma.pengajuan.findUnique({ where: { kodePengajuan: candidate } }));
    else if (table === 'laporan') exists = Boolean(await prisma.laporan.findUnique({ where: { kodeLaporan: candidate } }));
    else if (table === 'pembayaran') exists = Boolean(await prisma.pembayaran.findUnique({ where: { kodePembayaran: candidate } }));
    if (!exists) return candidate;
    num += 1;
  }
}

export function computeDashboardStats(
  pengajuan: PengajuanItem[],
  pembayaran: PembayaranItem[]
): DashboardStats {
  const total = pengajuan.length;
  const disetujui = pengajuan.filter((p) => p.status === 'Disetujui').length;
  const ditolak = pengajuan.filter((p) => p.status === 'Ditolak').length;
  const menunggu = pengajuan.filter((p) => p.status.startsWith('Menunggu')).length;

  const now = new Date();
  const curYear = now.getFullYear();
  const curMonthIdx = now.getMonth();
  const curMonthPad = String(curMonthIdx + 1).padStart(2, '0');

  const bulanIni = pengajuan.filter((p) => {
    const d = String(p.tglBerangkat || '');
    return d.startsWith(`${curYear}-${curMonthPad}`);
  }).length;

  const pengeluaran = pembayaran
    .filter((p) => p.status === 'Disetujui')
    .reduce((acc, p) => acc + (Number(p.totalKeseluruhan) || 0), 0);

  // 6-month rolling window ending this month
  const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const chartLabels: string[] = [];
  const chartUsulan: number[] = [];
  const chartDisetujui: number[] = [];

  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(curYear, curMonthIdx - offset, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    const ymPrefix = `${y}-${String(m + 1).padStart(2, '0')}`;
    chartLabels.push(`${shortMonths[m]} ${y}`);
    const monthItems = pengajuan.filter((p) => String(p.tglBerangkat || '').startsWith(ymPrefix));
    chartUsulan.push(monthItems.length);
    chartDisetujui.push(monthItems.filter((p) => p.status === 'Disetujui').length);
  }

  // Kategori
  const sekretariatCount = pengajuan.filter((p) => !p.kategori.toLowerCase().includes('komisioner')).length;
  const komisionerCount = pengajuan.filter((p) => p.kategori.toLowerCase().includes('komisioner')).length;

  // Moda Transportasi
  const transportMap: Record<string, number> = {
    'Kendaraan Dinas': 0,
    'Kendaraan Pribadi': 0,
    'Kereta Api': 0,
    Pesawat: 0,
  };
  for (const p of pengajuan) {
    const tr = String(p.transportasi || '').trim();
    if (transportMap[tr] !== undefined) transportMap[tr] += 1;
    else if (tr) transportMap['Kendaraan Dinas'] += 1;
  }

  // Sumber Dana
  const sumberMap: Record<string, number> = {
    'APBN (DIPA KPU)': 0,
    'Dana Hibah Pilkada': 0,
    'Dana Hibah Pemprov': 0,
  };
  for (const p of pembayaran) {
    const tot = Number(p.totalKeseluruhan) || 0;
    const sd = String(p.sumberDana || 'APBN');
    if (sd.includes('Pilkada')) sumberMap['Dana Hibah Pilkada'] += tot;
    else if (sd.includes('Pemprov')) sumberMap['Dana Hibah Pemprov'] += tot;
    else sumberMap['APBN (DIPA KPU)'] += tot;
  }

  return {
    total,
    bulanIni,
    disetujui,
    menunggu,
    ditolak,
    pengeluaran,
    chartLabels,
    chartUsulan,
    chartDisetujui,
    kategoriLabels: ['Sekretariat', 'Komisioner'],
    kategoriData: [sekretariatCount, komisionerCount],
    transportLabels: Object.keys(transportMap),
    transportData: Object.values(transportMap),
    sumberDanaLabels: Object.keys(sumberMap),
    sumberDanaData: Object.values(sumberMap),
  };
}

export async function getAppData(session: SessionUser | null): Promise<AppDataPayload> {
  await ensureInitialized();

  const [usersRaw, pengajuanRaw, laporanRaw, pembayaranRaw, rolesRaw, logsRaw, dasarSt] = await Promise.all([
    prisma.user.findMany({ where: { statusData: { not: 'DELETED' } }, orderBy: { id: 'asc' } }),
    prisma.pengajuan.findMany({ orderBy: { id: 'desc' } }),
    prisma.laporan.findMany({ orderBy: { id: 'desc' } }),
    prisma.pembayaran.findMany({ orderBy: { id: 'desc' } }),
    prisma.roleAccess.findMany(),
    prisma.auditLog.findMany({
      where: session?.role === 'Admin' ? {} : { userId: session?.kodeUser || '' },
      orderBy: { id: 'desc' },
      take: 120,
    }),
    ambilDasarSt(),
  ]);

  const toPegawaiItem = (u: (typeof usersRaw)[number]): PegawaiItem => {
    const peranSistem: RoleName = normalizeRoleName(u.peranSistem);
    return {
      id: u.id,
      kodeUser: u.kodeUser,
      namaBelakang: u.namaBelakang,
      namaLengkap: u.namaLengkap,
      gigit: u.gigit,
      jabatan: u.jabatan,
      tingkatJabatan: u.tingkatJabatan,
      golongan: u.golongan,
      statusKepegawaian: u.statusKepegawaian,
      subbagian: u.subbagian,
      email: u.email,
      telepon: u.telepon,
      peranSistem,
      isKomisaris: u.isKomisaris,
      statusData: u.statusData,
      avatarDocId: u.avatarDocId ?? null,
    };
  };
  const pegawai = usersRaw.filter((u) => u.statusData === 'ACTIVE').map(toPegawaiItem);
  // Pendaftar baru hanya terlihat oleh Admin sampai disetujui.
  const pendaftar =
    session?.role === 'Admin'
      ? usersRaw.filter((u) => u.statusData === 'PENDING_ADMIN').map(toPegawaiItem)
      : [];

  const pengajuan: PengajuanItem[] = pengajuanRaw.map((p) => ({
    id: p.id,
    kodePengajuan: p.kodePengajuan,
    judul: p.judul,
    kategori: p.kategori,
    tujuan: p.tujuan,
    deskripsi: p.deskripsi,
    tglBerangkat: p.tglBerangkat,
    tglKembali: p.tglKembali,
    transportasi: p.transportasi,
    paket: p.paket,
    alamat: p.alamat,
    peserta: p.peserta,
    status: p.status,
    nomorSt: p.nomorSt,
    nomorSppd: p.nomorSppd,
    dasarSt: p.dasarSt,
    undanganDocId: p.undanganDocId,
    undanganFileName: p.undanganFileName,
    createdBy: p.createdBy,
    approvedBy: p.approvedBy,
    approvedAt: p.approvedAt ? p.approvedAt.toISOString() : null,
    catatanPenolakan: p.catatanPenolakan || '',
    alasanPembatalan: p.alasanPembatalan,
    dibatalkanOleh: p.dibatalkanOleh,
    dibatalkanAt: p.dibatalkanAt ? p.dibatalkanAt.toISOString() : null,
    createdAt: p.createdAt.toISOString(),
  }));

  const pjnByCode = new Map(pengajuan.map((p) => [p.kodePengajuan, p]));

  const laporan = laporanRaw.map((l) => ({
    id: l.id,
    kodeLaporan: l.kodeLaporan,
    pengajuanIds: l.pengajuanIds,
    judulGabungan: l.judulGabungan,
    deskripsi: l.deskripsi,
    fotoDocId: l.fotoDocId,
    fotoFileName: l.fotoFileName,
    foto2DocId: l.foto2DocId,
    foto3DocId: l.foto3DocId,
    hotelDocId: l.hotelDocId,
    hotelFileName: l.hotelFileName,
    bensinDocId: l.bensinDocId,
    bensinFileName: l.bensinFileName,
    lainDocId: l.lainDocId,
    lainFileName: l.lainFileName,
    finalTtdDocId: l.finalTtdDocId,
    finalTtdFileName: l.finalTtdFileName,
    status: l.status,
    createdBy: l.createdBy,
    createdAt: l.createdAt.toISOString(),
  }));

  const pembayaran: PembayaranItem[] = pembayaranRaw.map((m) => {
    const rel = pjnByCode.get(m.kodePengajuan);
    let detailBiaya: PesertaBiayaItem[] = [];
    try {
      const parsed = JSON.parse(m.detailBiayaJson || '[]');
      if (Array.isArray(parsed)) detailBiaya = parsed;
    } catch {
      detailBiaya = [];
    }
    return {
      id: m.id,
      kodePembayaran: m.kodePembayaran,
      kodePengajuan: m.kodePengajuan,
      judulPengajuan: rel?.judul || 'Perjalanan Dinas',
      tujuanPengajuan: rel?.tujuan || '-',
      tglBerangkat: rel?.tglBerangkat || '-',
      tglKembali: rel?.tglKembali || '-',
      nomorSt: rel?.nomorSt || '-',
      detailBiaya,
      totalKeseluruhan: m.totalKeseluruhan,
      sumberDana: m.sumberDana,
      akunBelanja: m.akunBelanja,
      kodeKegiatan: m.kodeKegiatan,
      namaPpk: m.namaPpk,
      nipPpk: m.nipPpk,
      namaBendahara: m.namaBendahara,
      nipBendahara: m.nipBendahara,
      status: m.status,
      createdBy: m.createdBy,
      approvedBy: m.approvedBy,
      approvedAt: m.approvedAt ? m.approvedAt.toISOString() : null,
      catatanPenolakan: m.catatanPenolakan || '',
      createdAt: m.createdAt.toISOString(),
    };
  });

  const roleMap: Record<string, MenuId[]> = {
    Admin: [...DEFAULT_ROLE_MAP.Admin],
    Ketua: [...DEFAULT_ROLE_MAP.Ketua],
    Sekretaris: [...DEFAULT_ROLE_MAP.Sekretaris],
    PPK: [...DEFAULT_ROLE_MAP.PPK],
    Bendahara: [...DEFAULT_ROLE_MAP.Bendahara],
    Pegawai: [...DEFAULT_ROLE_MAP.Pegawai],
  };

  for (const r of rolesRaw) {
    const menus = r.menus
      .split(/[,;\n|]+/)
      .map((s) => s.trim())
      .filter(Boolean) as MenuId[];
    if (menus.length > 0) {
      roleMap[r.role] = menus;
    }
  }

  const logs = logsRaw.map((l) => ({
    id: l.id,
    timestamp: l.timestamp.toISOString(),
    userId: l.userId,
    userName: l.userName,
    action: l.action,
    targetId: l.targetId,
    keterangan: l.keterangan,
  }));

  const currentUser = session
    ? pegawai.find((u) => u.kodeUser === session.kodeUser || u.id === session.id) || null
    : null;

  return {
    satker: SATKER_CONFIG,
    currentUser,
    pegawai,
    pendaftar,
    pengajuan,
    laporan,
    pembayaran,
    roleMap,
    dasarSt,
    logs,
    stats: computeDashboardStats(pengajuan, pembayaran),
  };
}
