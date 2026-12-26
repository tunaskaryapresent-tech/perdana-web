import { hasDeliverableEmail } from './email-address';
import { sendPerdanaNotificationEmail } from './mailer';
import { DEFAULT_APP_URL } from './notifications';
import { formatTanggalIndo, isAdminUser, isKetuaUser, isSekretarisUser } from './perdana';

interface Penerima {
  id: number;
  email: string;
  peranSistem: string;
}

interface PengajuanMenunggu {
  kodePengajuan: string;
  judul: string;
  kategori: string;
  tujuan: string;
  tglBerangkat: string;
  tglKembali: string;
  peserta: string[];
}

/**
 * Email pejabat yang berwenang memutuskan pengajuan. Admin selalu ikut untuk kategori Komisioner
 * (statusnya "Menunggu Admin"), dan untuk Sekretariat hanya bila Sekretaris belum punya email asli.
 */
export function emailPenyetuju(users: Penerima[], kategori: string, pengajuId: number): string[] {
  const aktif = users.filter((u) => hasDeliverableEmail(u.email));
  const komisioner = kategori === 'Komisioner';
  const pejabat = aktif.filter((u) => (komisioner ? isKetuaUser(u) || isAdminUser(u) : isSekretarisUser(u)));
  const tujuan = pejabat.length > 0 ? pejabat : aktif.filter(isAdminUser);
  return tujuan.filter((u) => u.id !== pengajuId).map((u) => u.email);
}

/** Memberi tahu pejabat bahwa ada pengajuan yang menunggu. Kegagalan email hanya dicatat di log. */
export async function kirimEmailPengajuanMenunggu(
  pengajuan: PengajuanMenunggu,
  users: Penerima[],
  pengaju: { id: number; namaLengkap: string },
  diajukanUlang = false
): Promise<void> {
  const { kodePengajuan, judul, kategori, tujuan, tglBerangkat, tglKembali, peserta } = pengajuan;
  try {
    const to = emailPenyetuju(users, kategori, pengaju.id);
    if (to.length === 0) {
      console.warn(`Email pengajuan ${kodePengajuan} tidak dikirim: tidak ada pejabat lain dengan email asli.`);
      return;
    }
    const mail = await sendPerdanaNotificationEmail({
      to,
      badge: diajukanUlang ? 'Diajukan Ulang' : 'Menunggu Persetujuan',
      badgeColor: '#D97706',
      title: `${diajukanUlang ? 'Pengajuan Diajukan Ulang' : 'Pengajuan Baru'}: ${judul}`,
      subject: `[PERDANA] ${diajukanUlang ? 'Pengajuan Ulang' : 'Pengajuan Baru'} Menunggu Persetujuan — ${kodePengajuan}`,
      rows: [
        ['Kode Pengajuan', kodePengajuan],
        ['Tujuan', tujuan],
        [
          'Tanggal',
          tglBerangkat === tglKembali
            ? formatTanggalIndo(tglBerangkat)
            : `${formatTanggalIndo(tglBerangkat)} s.d. ${formatTanggalIndo(tglKembali)}`,
        ],
        ['Kategori', kategori],
        ['Peserta', peserta.join('; ')],
        ['Diajukan Oleh', pengaju.namaLengkap],
      ],
      actionUrl: DEFAULT_APP_URL,
      actionLabel: 'Buka Aplikasi PERDANA',
      footerNote: 'Silakan periksa lalu setujui atau tolak pengajuan ini melalui menu Pengajuan.',
    });
    if (!mail.sent) {
      console.error(`Email pengajuan ${kodePengajuan} gagal dikirim:`, mail.error || 'layanan email belum dikonfigurasi');
    }
  } catch (err) {
    console.error(`Email pengajuan ${kodePengajuan} gagal dikirim:`, err);
  }
}
