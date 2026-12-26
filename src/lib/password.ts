import { randomInt } from 'node:crypto';

export const MIN_PASSWORD_LENGTH = 8;

/** Sandi bawaan yang pernah dipublikasikan di repositori ini: tidak boleh dipakai untuk masuk. */
const PUBLISHED_DEFAULT_PASSWORDS = ['admin', 'kpu'];

export function isDefaultPassword(password: string): boolean {
  return [
    ...PUBLISHED_DEFAULT_PASSWORDS,
    process.env.DEFAULT_ADMIN_PASSWORD,
    process.env.DEFAULT_STAFF_PASSWORD, // masih mungkin terpasang dari versi lama
  ].some((p) => Boolean(p) && p === password);
}

/** Mengembalikan pesan kesalahan, atau null bila sandi baru memenuhi syarat. */
export function validateNewPassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Kata sandi minimal ${MIN_PASSWORD_LENGTH} karakter.`;
  }
  if (isDefaultPassword(password)) {
    return 'Kata sandi bawaan tidak boleh dipakai. Pilih kata sandi lain.';
  }
  return null;
}

/** Sandi sementara acak, tanpa karakter yang mudah tertukar (0/O, 1/l/I). */
export function generateTemporaryPassword(length = 12): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return Array.from({ length }, () => alphabet[randomInt(alphabet.length)]).join('');
}
