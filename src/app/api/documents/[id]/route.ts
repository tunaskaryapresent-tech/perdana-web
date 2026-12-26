import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { CHAT_DOC_CATEGORY, canOpenChatDocument } from '@/lib/chat';
import { detectDocumentMime } from '@/lib/document-type';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const docId = parseInt(id, 10);
    if (!docId) {
      return NextResponse.json({ ok: false, message: 'ID dokumen tidak valid.' }, { status: 400 });
    }

    const doc = await prisma.document.findUnique({ where: { id: docId } });
    if (!doc || (doc.category === CHAT_DOC_CATEGORY && !(await canOpenChatDocument(doc.refCode, session.id)))) {
      return NextResponse.json({ ok: false, message: 'Dokumen tidak ditemukan.' }, { status: 404 });
    }

    const buffer = Buffer.from(doc.contentBase64, 'base64');
    // Berkas lama dengan jenis lain (mis. HTML) hanya boleh diunduh, tidak dibuka di browser.
    const mimeType = detectDocumentMime(buffer);
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': mimeType || 'application/octet-stream',
        'Content-Disposition': `${mimeType ? 'inline' : 'attachment'}; filename="${encodeURIComponent(doc.fileName)}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal mengambil dokumen: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
