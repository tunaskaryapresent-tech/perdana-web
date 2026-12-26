const jam = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });
const hari = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const pendek = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: '2-digit' });

function selisihHari(iso: string): number {
  const awalHari = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((awalHari(new Date()) - awalHari(new Date(iso))) / 86_400_000);
}

export const formatJam = (iso: string) => jam.format(new Date(iso));

/** Judul pemisah hari di antara pesan. */
export function formatHariChat(iso: string): string {
  const selisih = selisihHari(iso);
  return selisih === 0 ? 'Hari ini' : selisih === 1 ? 'Kemarin' : hari.format(new Date(iso));
}

/** Waktu ringkas di daftar percakapan: jam untuk hari ini, tanggal untuk sebelumnya. */
export function formatWaktuRuang(iso: string): string {
  const selisih = selisihHari(iso);
  return selisih === 0 ? formatJam(iso) : selisih === 1 ? 'Kemarin' : pendek.format(new Date(iso));
}

export const hariSama = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString();
