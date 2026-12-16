import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { appendAuditLog } from '@/lib/app-data';
import { ALL_MENUS } from '@/lib/perdana';

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }
    if (session.role !== 'Admin') {
      return NextResponse.json({ ok: false, message: 'Hanya Admin yang dapat mengubah pengaturan hak akses.' }, { status: 403 });
    }

    const body = await req.json();
    const roleMap = body.roleMap as Record<string, string[]> | undefined;
    if (!roleMap || typeof roleMap !== 'object') {
      return NextResponse.json({ ok: false, message: 'Data konfigurasi role tidak valid.' }, { status: 400 });
    }

    const validMenuIds = new Set(ALL_MENUS.map((m) => m.id));
    for (const [role, menus] of Object.entries(roleMap)) {
      const cleaned = Array.isArray(menus)
        ? menus.filter((m) => validMenuIds.has(m as (typeof ALL_MENUS)[number]['id']))
        : [];
      // Always keep Admin access to pengaturan & dasbor
      if (role === 'Admin') {
        if (!cleaned.includes('pengaturan')) cleaned.push('pengaturan');
        if (!cleaned.includes('dasbor')) cleaned.unshift('dasbor');
      }
      await prisma.roleAccess.upsert({
        where: { role },
        update: { menus: cleaned.join(', ') },
        create: { role, menus: cleaned.join(', ') },
      });
    }

    await appendAuditLog(session.kodeUser, session.nama, 'Update Role Access', 'ROLE_ACCESS', 'Konfigurasi matriks hak akses RBAC diperbarui');
    return NextResponse.json({ ok: true, message: 'Pengaturan Hak Akses (RBAC) berhasil disimpan.' });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal menyimpan pengaturan role: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
