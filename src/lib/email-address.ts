/** Alamat @kpu.go.id hasil seed adalah alamat tebakan, jadi OTP tidak boleh dikirim ke sana. */
export function hasDeliverableEmail(email: string): boolean {
  const value = String(email || '').trim().toLowerCase();
  return value.includes('@') && !value.endsWith('@kpu.go.id') && value !== 'admin@kpu.sukabumi.go.id';
}
