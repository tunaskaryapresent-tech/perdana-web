import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { appendAuditLog } from '@/lib/app-data';
import { CHAT_DOC_CATEGORY, canOpenChatDocument } from '@/lib/chat';
import { detectDocumentMime } from '@/lib/document-type';

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const fileName = String(body.fileName || '').trim();
    const rawBase64 = String(body.base64Data || '').trim();
    const category = String(body.category || 'LAMPIRAN').trim();
    const refCode = String(body.refCode || '').trim();

    if (!fileName || !rawBase64) {
      return NextResponse.json({ ok: false, message: 'Berkas dokumen kosong atau tidak valid.' }, { status: 400 });
    }

    const isChat = category === CHAT_DOC_CATEGORY;
    if (isChat && !(await canOpenChatDocument(refCode, session.id))) {
      return NextResponse.json({ ok: false, message: 'Akses ruang chat ditolak.' }, { status: 403 });
    }

    const base64Data = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      return NextResponse.json({ ok: false, message: 'Ukuran berkas maksimal 5 MB.' }, { status: 400 });
    }

    // Jenis berkas ditentukan dari isinya, bukan dari pengakuan browser.
    const mimeType = detectDocumentMime(buffer);
    if (!mimeType) {
      return NextResponse.json(
        { ok: false, message: 'Hanya berkas PDF, JPG, PNG, atau WEBP yang dapat diunggah.' },
        { status: 400 }
      );
    }

    const doc = await prisma.document.create({
      data: {
        fileName,
        mimeType,
        sizeBytes: buffer.length,
        contentBase64: base64Data,
        category,
        refCode,
        uploadedBy: session.namaLengkap,
      },
    });

    // Isi percakapan tidak masuk audit log, begitu juga nama lampirannya.
    if (!isChat) await appendAuditLog(session.kodeUser, session.nama, 'Upload Dokumen', refCode || `DOC-${doc.id}`, `${category}: ${fileName}`);

    return NextResponse.json({
      ok: true,
      message: `Berkas "${fileName}" berhasil diunggah.`,
      data: {
        id: doc.id,
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        url: `/api/documents/${doc.id}`,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal mengunggah dokumen: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
