import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { appendAuditLog } from '@/lib/app-data';
import { MAKS_BUTIR_DASAR, MAKS_HURUF_DASAR, rapikanDasarSt } from '@/lib/dasar-st';
import { simpanDasarSt } from '@/lib/dasar-st-db';

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }
    if (session.role !== 'Admin') {
      return NextResponse.json({ ok: false, message: 'Hanya Admin yang dapat mengubah Dasar Surat Tugas.' }, { status: 403 });
    }

    const body = await req.json();
    const butir = Array.isArray(body.dasarSt) ? rapikanDasarSt(body.dasarSt.map(String)) : [];
    if (butir.length === 0) {
      return NextResponse.json({ ok: false, message: 'Isi minimal 1 butir Dasar.' }, { status: 400 });
    }
    if (butir.length > MAKS_BUTIR_DASAR || butir.some((b) => b.length > MAKS_HURUF_DASAR)) {
      return NextResponse.json(
        { ok: false, message: `Maksimal ${MAKS_BUTIR_DASAR} butir, masing-masing ${MAKS_HURUF_DASAR} huruf.` },
        { status: 400 }
      );
    }

    await simpanDasarSt(butir);
    await appendAuditLog(session.kodeUser, session.nama, 'Ubah Dasar ST', 'DASAR_ST', butir.map((b, i) => `${i + 1}. ${b}`).join(' '));
    return NextResponse.json({ ok: true, message: 'Dasar tersimpan dan dipakai untuk Surat Tugas berikutnya.' });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal menyimpan Dasar: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
