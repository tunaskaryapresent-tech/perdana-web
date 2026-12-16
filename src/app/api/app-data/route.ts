import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getAppData } from '@/lib/app-data';

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Sesi tidak aktif. Silakan masuk kembali.' }, { status: 401 });
    }
    const data = await getAppData(session);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal memuat data aplikasi: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
