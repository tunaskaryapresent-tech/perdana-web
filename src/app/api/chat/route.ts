import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import {
  CHAT_DOC_CATEGORY,
  chatDocRef,
  createRoomOnce,
  findAccessibleRoom,
  isRoomManager,
  listRooms,
  markRoomRead,
  messageInclude,
  parseMemberIds,
  toMessageItem,
} from '@/lib/chat';
import { withLock } from '@/lib/db-guard';
import type { ChatSyncPayload, SessionUser } from '@/lib/types';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 40;
const CATCH_UP_SIZE = 100;
/**
 * Dua pesan yang dikirim bersamaan bisa tersimpan tidak urut id, jadi sedikit id sebelum
 * kursor selalu diperiksa ulang. Klien membuang yang sudah dimilikinya.
 */
const CURSOR_OVERLAP = 20;

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, message }, { status });
}

const toId = (value: unknown): number => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 2147483647 ? n : 0;
};

async function latestPage(roomId: number, beforeId = 0) {
  const rows = await prisma.chatMessage.findMany({
    where: { roomId, ...(beforeId ? { id: { lt: beforeId } } : {}) },
    include: messageInclude,
    orderBy: { id: 'desc' },
    take: PAGE_SIZE + 1,
  });
  return {
    messages: rows.slice(0, PAGE_SIZE).reverse().map(toMessageItem),
    hasOlder: rows.length > PAGE_SIZE,
  };
}

async function messagesAfter(roomId: number, afterId: number) {
  const rows = await prisma.chatMessage.findMany({
    where: { roomId, id: { gt: Math.max(0, afterId - CURSOR_OVERLAP) } },
    include: messageInclude,
    orderBy: { id: 'asc' },
    take: CATCH_UP_SIZE,
  });
  return { messages: rows.map(toMessageItem), hasOlder: false };
}

/** Semua yang dibutuhkan layar chat dalam satu permintaan: daftar ruang dan isi ruang yang terbuka. */
async function sync(session: SessionUser, body: Record<string, unknown>): Promise<ChatSyncPayload> {
  const requested = toId(body.roomId);
  const afterId = toId(body.afterId);
  const oldestId = toId(body.oldestId);
  const readId = toId(body.readId);

  const loadRoom = (roomId: number) =>
    Promise.all([
      afterId ? messagesAfter(roomId, afterId) : latestPage(roomId),
      prisma.chatRead.findMany({
        where: { roomId, userId: { not: session.id } },
        select: { userId: true, lastReadId: true },
      }),
      afterId && oldestId
        ? prisma.chatMessage.findMany({
            where: { roomId, id: { gte: oldestId }, deletedAt: { not: null } },
            select: { id: true },
          })
        : [],
    ]);

  // Dibaca bersamaan agar cepat; isinya baru dikirim setelah hak akses ruang dipastikan di bawah.
  const [rooms, early] = await Promise.all([listRooms(session), requested ? loadRoom(requested) : null]);
  const room = requested ? rooms.find((r) => r.id === requested) : rooms[0];
  if (!room) return { rooms, roomId: null, messages: [], hasOlder: false, deletedIds: [], reads: [] };

  const [page, reads, deleted] = early ?? (await loadRoom(room.id));
  if (requested && readId && room.unread > 0) {
    await markRoomRead(room.id, session.id, readId);
    room.unread = page.messages.filter((m) => m.id > readId && m.senderId !== session.id && !m.deleted).length;
  }
  return { rooms, roomId: room.id, ...page, deletedIds: deleted.map((m) => m.id), reads };
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) return fail('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    if (!searchParams.has('roomId')) {
      return NextResponse.json({ ok: true, rooms: await listRooms(session) });
    }

    const room = await findAccessibleRoom(toId(searchParams.get('roomId')), session.id);
    if (!room) return fail('Ruang chat tidak ditemukan.', 404);

    const q = String(searchParams.get('q') || '').trim().slice(0, 100);
    if (q) {
      const rows = await prisma.chatMessage.findMany({
        where: {
          roomId: room.id,
          deletedAt: null,
          OR: [
            { content: { contains: q, mode: 'insensitive' } },
            { docName: { contains: q, mode: 'insensitive' } },
          ],
        },
        include: messageInclude,
        orderBy: { id: 'desc' },
        take: 50,
      });
      return NextResponse.json({ ok: true, messages: rows.map(toMessageItem) });
    }

    const afterId = toId(searchParams.get('afterId'));
    const page = afterId
      ? await messagesAfter(room.id, afterId)
      : await latestPage(room.id, toId(searchParams.get('beforeId')));
    return NextResponse.json({ ok: true, ...page });
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error), 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) return fail('Unauthorized', 401);

    const body = await req.json();
    const action = String(body.action || 'sendMessage');

    if (action === 'sync') {
      return NextResponse.json({ ok: true, ...(await sync(session, body)) });
    }

    if (action === 'openDirect') {
      const targetUserId = toId(body.targetUserId);
      if (!targetUserId || targetUserId === session.id) return fail('Pilih pegawai tujuan chat pribadi.');
      const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
      if (!targetUser || targetUser.statusData !== 'ACTIVE') return fail('Pegawai tidak ditemukan.', 404);

      const [a, b] = [session.id, targetUserId].sort((x, y) => x - y);
      const kodeRoom = `DM-${a}-${b}`;
      const room =
        (await prisma.chatRoom.findUnique({ where: { kodeRoom } })) ??
        (await createRoomOnce({
          kodeRoom,
          type: 'DIRECT',
          name: `${session.nama} & ${targetUser.namaBelakang || targetUser.namaLengkap}`,
          memberIds: `${a},${b}`,
          createdBy: session.namaLengkap,
        }));
      return NextResponse.json({ ok: true, roomId: room.id });
    }

    if (action === 'createGroup') {
      const name = String(body.name || '').trim();
      if (!name) return fail('Nama grup wajib diisi.');
      const rawMembers: number[] = Array.isArray(body.memberIds) ? body.memberIds.map(toId).filter(Boolean) : [];
      const uniqueMembers = rawMembers.length > 0 ? [...new Set([session.id, ...rawMembers])] : [];

      const room = await prisma.chatRoom.create({
        data: {
          kodeRoom: `GRP-${Date.now()}`,
          type: 'GROUP',
          name,
          memberIds: uniqueMembers.join(','),
          createdBy: session.namaLengkap,
        },
      });
      return NextResponse.json({ ok: true, roomId: room.id, message: `Grup "${name}" berhasil dibuat.` });
    }

    if (action === 'addMembers') {
      const roomId = toId(body.roomId);
      const requested: number[] = Array.isArray(body.memberIds) ? body.memberIds.map(toId).filter(Boolean) : [];
      const users = await prisma.user.findMany({
        where: { id: { in: requested }, statusData: 'ACTIVE' },
        select: { id: true },
      });
      if (users.length === 0) return fail('Pilih anggota yang akan ditambahkan.');

      const added = await withLock(`chat-members-${roomId}`, async (tx) => {
        const room = await tx.chatRoom.findUnique({ where: { id: roomId } });
        if (!room || !parseMemberIds(room.memberIds).includes(session.id) || !isRoomManager(room, session)) return null;
        const before = parseMemberIds(room.memberIds);
        const members = [...new Set([...before, ...users.map((u) => u.id)])];
        await tx.chatRoom.update({ where: { id: roomId }, data: { memberIds: members.join(',') } });
        // Anggota baru bisa membaca riwayat grup, tetapi tidak dihitung sebagai pesan belum dibaca.
        const last = await tx.chatMessage.findFirst({ where: { roomId }, orderBy: { id: 'desc' }, select: { id: true } });
        await tx.chatRead.createMany({
          data: members.slice(before.length).map((userId) => ({ roomId, userId, lastReadId: last?.id ?? 0 })),
          skipDuplicates: true,
        });
        return members.length - before.length;
      });
      if (added === null) return fail('Hanya pembuat grup yang bisa menambah anggota.', 403);
      return NextResponse.json({ ok: true, message: `${added} anggota ditambahkan.` });
    }

    if (action === 'deleteMessage') {
      const id = toId(body.messageId);
      const msg = id ? await prisma.chatMessage.findUnique({ where: { id } }) : null;
      if (!msg || msg.senderId !== session.id) return fail('Hanya pesan sendiri yang bisa dihapus.', 403);
      if (!msg.deletedAt) {
        await prisma.$transaction([
          prisma.chatMessage.update({
            where: { id },
            data: { content: '', docId: null, docName: '', docMime: '', deletedAt: new Date() },
          }),
          prisma.document.deleteMany({ where: { id: msg.docId ?? 0, category: CHAT_DOC_CATEGORY } }),
        ]);
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'sendMessage') {
      const content = String(body.content || '').trim();
      const docId = toId(body.docId);
      const replyToId = toId(body.replyToId);
      const clientId = String(body.clientId || '').slice(0, 64) || null;
      if (!content && !docId) return fail('Pesan tidak boleh kosong.');
      if (content.length > 2000) return fail('Pesan maksimal 2000 karakter.');

      const room = await findAccessibleRoom(toId(body.roomId), session.id);
      if (!room) return fail('Akses ruang chat ditolak.', 403);

      const [already, doc, docUsed, replyTo] = await Promise.all([
        body.retry && clientId
          ? prisma.chatMessage.findFirst({
              where: { roomId: room.id, senderId: session.id, clientId },
              include: messageInclude,
            })
          : null,
        docId
          ? prisma.document.findFirst({
              where: {
                id: docId,
                category: CHAT_DOC_CATEGORY,
                refCode: chatDocRef(room.id),
                uploadedBy: session.namaLengkap,
              },
              select: { id: true, fileName: true, mimeType: true },
            })
          : null,
        docId ? prisma.chatMessage.findFirst({ where: { roomId: room.id, docId }, select: { id: true } }) : null,
        replyToId ? prisma.chatMessage.findFirst({ where: { id: replyToId, roomId: room.id }, select: { id: true } }) : null,
      ]);
      if (already) return NextResponse.json({ ok: true, message: toMessageItem(already) });
      if (docId && (!doc || docUsed)) return fail('Lampiran tidak ditemukan. Silakan unggah ulang.');

      const [msg] = await prisma.$transaction([
        prisma.chatMessage.create({
          data: {
            roomId: room.id,
            senderId: session.id,
            senderName: session.namaLengkap || session.nama,
            content,
            clientId,
            replyToId: replyTo?.id ?? null,
            docId: doc?.id ?? null,
            docName: doc?.fileName ?? '',
            docMime: doc?.mimeType ?? '',
          },
          include: messageInclude,
        }),
        prisma.chatRoom.update({ where: { id: room.id }, data: { updatedAt: new Date() } }),
      ]);
      return NextResponse.json({ ok: true, message: toMessageItem(msg) });
    }

    return fail('Aksi chat tidak dikenal.');
  } catch (error) {
    return fail('Gagal memproses chat: ' + (error instanceof Error ? error.message : String(error)), 500);
  }
}
