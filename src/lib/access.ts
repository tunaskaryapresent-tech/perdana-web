import { prisma } from './prisma';
import { DEFAULT_ROLE_MAP, isBendaharaUser, isPpkUser, normalizeRoleName } from './perdana';
import type { SessionUser } from './types';

/** Hak mengajukan pembayaran: sama dengan aturan tampilnya menu Pembayaran di aplikasi. */
export async function canManagePembayaran(session: SessionUser): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: session.id } });
  if (!user) return false;
  if (isPpkUser(user) || isBendaharaUser(user)) return true;

  const role = normalizeRoleName(user.peranSistem);
  const access = await prisma.roleAccess.findUnique({ where: { role } });
  const menus = String(access?.menus || '')
    .split(/[,;\n|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return (menus.length > 0 ? menus : DEFAULT_ROLE_MAP[role]).includes('pembayaran');
}
