import { formatRupiah, formatTanggalIndo } from './perdana';
import type { PembayaranItem, PengajuanItem } from './types';

export const DEFAULT_APP_URL = 'https://perdana-web.vercel.app';

export function getVerificationUrl(kodePengajuan: string, origin?: string): string {
  const base = (origin || DEFAULT_APP_URL).replace(/\/$/, '');
  return `${base}/verifikasi/${encodeURIComponent(kodePengajuan)}`;
}

export function normalizeWaPhone(rawPhone?: string | null): string {
  const digits = String(rawPhone || '').replace(/[^\d]/g, '');
  if (!digits || digits.length < 9) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function buildWhatsAppUrl(message: string, phone?: string | null): string {
  const normalized = normalizeWaPhone(phone);
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildWaStApprovedMessage(
  p: PengajuanItem,
  pesertaList: string[],
  origin?: string
): string {
  const verifyUrl = getVerificationUrl(p.kodePengajuan, origin);
  const tanggal =
    p.tglBerangkat === p.tglKembali
      ? formatTanggalIndo(p.tglBerangkat)
      : `${formatTanggalIndo(p.tglBerangkat)} s.d. ${formatTanggalIndo(p.tglKembali)}`;
  const pesertaText = pesertaList.map((n, i) => `${i + 1}. ${n}`).join('\n');

  return [
    '*PEMBERITAHUAN SURAT TUGAS — PERDANA KPU KAB. SUKABUMI*',
    '',
    `Pengajuan *${p.kodePengajuan}* telah *DISETUJUI*.`,
    `• *No. ST*: ${p.nomorSt || '-'}`,
    `• *Kegiatan*: ${p.judul}`,
    `• *Tujuan*: ${p.tujuan}`,
    `• *Tanggal*: ${tanggal}`,
    '',
    '*Peserta:*',
    pesertaText,
    '',
    'Dokumen ST & SPPD sudah siap dicetak di aplikasi PERDANA.',
    `Verifikasi Dokumen: ${verifyUrl}`,
  ].join('\n');
}

export function buildWaReportReminderMessage(
  p: PengajuanItem,
  pesertaList: string[],
  origin?: string
): string {
  const base = (origin || DEFAULT_APP_URL).replace(/\/$/, '');
  return [
    '*PENGINGAT LAPORAN PERJALANAN DINAS — PERDANA KPU KAB. SUKABUMI*',
    '',
    `Yth. Bapak/Ibu Pelaksana Tugas (${pesertaList.slice(0, 3).join(', ')}${pesertaList.length > 3 ? ' dkk.' : ''}),`,
    '',
    `Perjalanan dinas *${p.judul}* (${p.nomorSt || p.kodePengajuan}) ke *${p.tujuan}* telah selesai pada *${formatTanggalIndo(p.tglKembali)}*.`,
    'Mohon segera melengkapi dan mengunggah *Laporan Perjalanan Dinas (TTD Basah)* melalui aplikasi PERDANA agar proses pembayaran dapat dilanjutkan.',
    '',
    `Buka PERDANA: ${base}`,
  ].join('\n');
}

export function buildWaPaymentApprovedMessage(m: PembayaranItem, origin?: string): string {
  const base = (origin || DEFAULT_APP_URL).replace(/\/$/, '');
  return [
    '*INFO PEMBAYARAN PERJALANAN DINAS — PERDANA KPU KAB. SUKABUMI*',
    '',
    `Pembayaran *${m.kodePembayaran}* telah *DISETUJUI*.`,
    `• *No. ST*: ${m.nomorSt || m.kodePengajuan}`,
    `• *Kegiatan*: ${m.judulPengajuan}`,
    `• *MAK*: ${m.akunBelanja} (${m.sumberDana})`,
    `• *Total*: ${formatRupiah(m.totalKeseluruhan)}`,
    '',
    'Dokumen *RPD & Kuitansi* resmi sudah siap dicetak melalui menu Pembayaran.',
    `Buka PERDANA: ${base}`,
  ].join('\n');
}
