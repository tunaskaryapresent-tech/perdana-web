import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import type { ChatMessageItem, ChatRoomItem, ChatSummary, SessionUser } from './types';

export const CHAT_DOC_CATEGORY = 'CHAT';
const UNREAD_CAP = 100;

export function parseMemberIds(raw: string): number[] {
  return String(raw || '')
    .split(',')
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

export function canAccessRoom(room: { type: string; memberIds: string }, userId: number): boolean {
  const members = parseMemberIds(room.memberIds);
  if (room.type === 'GROUP' && members.length === 0) return true;
  return members.includes(userId);
}

export async function findAccessibleRoom(roomId: number, userId: number) {
  if (!Number.isInteger(roomId) || roomId <= 0) return null;
  const room = await prisma.chatRoom.findUnique({ where: { id: roomId } });
  return room && canAccessRoom(room, userId) ? room : null;
}

export const chatDocRef = (roomId: number) => `CHAT-${roomId}`;

/** Lampiran chat hanya boleh dibuka anggota ruangnya, bukan semua pegawai yang masuk. */
export async function canOpenChatDocument(refCode: string, userId: number): Promise<boolean> {
  const roomId = Number(refCode.match(/^CHAT-(\d{1,9})$/)?.[1] || 0);
  return Boolean(await findAccessibleRoom(roomId, userId));
}

/** Aman bila dua pengguna membuka ruang yang sama secara bersamaan. */
export async function createRoomOnce(data: Prisma.ChatRoomCreateManyInput) {
  await prisma.chatRoom.createMany({ data, skipDuplicates: true });
  return prisma.chatRoom.findUniqueOrThrow({ where: { kodeRoom: data.kodeRoom } });
}

let forumReady = false;

async function ensureDefaultForumRoom() {
  if (forumReady) return;
  await prisma.chatRoom.createMany({
    data: {
      kodeRoom: 'GRP-FORUM',
      type: 'GROUP',
      name: 'Forum PERDANA KPU Sukabumi',
      memberIds: '',
      createdBy: 'SYSTEM',
    },
    skipDuplicates: true,
  });
  forumReady = true;
}

export const messageInclude = {
  replyTo: { select: { id: true, senderName: true, content: true, docName: true, deletedAt: true } },
} satisfies Prisma.ChatMessageInclude;

type MessageRow = Prisma.ChatMessageGetPayload<{ include: typeof messageInclude }>;

export function toMessageItem(m: MessageRow): ChatMessageItem {
  return {
    id: m.id,
    roomId: m.roomId,
    senderId: m.senderId,
    senderName: m.senderName,
    content: m.content,
    createdAt: m.createdAt.toISOString(),
    clientId: m.clientId,
    deleted: Boolean(m.deletedAt),
    replyTo: m.replyTo
      ? {
          id: m.replyTo.id,
          senderName: m.replyTo.senderName,
          content: m.replyTo.deletedAt
            ? 'Pesan ini telah dihapus'
            : (m.replyTo.content || m.replyTo.docName).slice(0, 160),
        }
      : null,
    attachment: m.docId ? { docId: m.docId, fileName: m.docName, mimeType: m.docMime } : null,
  };
}

interface RoomRow {
  id: number;
  kodeRoom: string;
  type: string;
  name: string;
  memberIds: string;
  createdBy: string;
  updatedAt: Date;
  lastReadId: number | null;
  lastId: number | null;
  lastContent: string | null;
  lastDocName: string | null;
  lastDeletedAt: Date | null;
  lastSenderId: number | null;
  lastSenderName: string | null;
  lastAt: Date | null;
  unread: number;
}

/** Ruang milik pengguna beserta pesan terakhir dan jumlah belum dibaca, dalam satu kueri. */
function queryRooms(userId: number): Promise<RoomRow[]> {
  return prisma.$queryRaw<RoomRow[]>`
    SELECT r."id", r."kodeRoom", r."type", r."name", r."memberIds", r."createdBy", r."updatedAt",
      cr."lastReadId", lm."id" AS "lastId", lm."content" AS "lastContent", lm."docName" AS "lastDocName",
      lm."deletedAt" AS "lastDeletedAt", lm."senderId" AS "lastSenderId", lm."senderName" AS "lastSenderName",
      lm."createdAt" AS "lastAt", un."count" AS "unread"
    FROM "ChatRoom" r
    LEFT JOIN "ChatRead" cr ON cr."roomId" = r."id" AND cr."userId" = ${userId}
    LEFT JOIN LATERAL (
      SELECT * FROM "ChatMessage" m WHERE m."roomId" = r."id" ORDER BY m."id" DESC LIMIT 1
    ) lm ON true
    CROSS JOIN LATERAL (
      SELECT count(*)::int AS "count" FROM (
        SELECT 1 FROM "ChatMessage" m
        WHERE m."roomId" = r."id" AND m."id" > COALESCE(cr."lastReadId", 0)
          AND m."senderId" <> ${userId} AND m."deletedAt" IS NULL
        LIMIT ${UNREAD_CAP}
      ) x
    ) un
    WHERE (r."type" = 'GROUP' AND r."memberIds" = '')
      OR ${String(userId)} = ANY(string_to_array(replace(r."memberIds", ' ', ''), ','))
    ORDER BY r."updatedAt" DESC, r."id" DESC`;
}

/**
 * Pengguna yang belum punya catatan baca: riwayat grup dianggap sudah dibaca, sedangkan chat pribadi
 * dihitung sejak balasan terakhirnya, supaya pesan yang belum dijawab tetap terlihat.
 */
async function startReadTracking(userId: number, rooms: RoomRow[]) {
  const ids = rooms.map((r) => r.id);
  await prisma.$executeRaw`
    INSERT INTO "ChatRead" ("roomId", "userId", "lastReadId", "updatedAt")
    SELECT r."id", ${userId}, COALESCE((
      SELECT max(m."id") FROM "ChatMessage" m
      WHERE m."roomId" = r."id" AND (r."type" = 'GROUP' OR m."senderId" = ${userId})
    ), 0), now()
    FROM "ChatRoom" r WHERE r."id" = ANY(${ids})
    ON CONFLICT DO NOTHING`;
}

async function loadRooms(userId: number): Promise<RoomRow[]> {
  await ensureDefaultForumRoom();
  const rooms = await queryRooms(userId);
  if (rooms.length === 0 || rooms.some((r) => r.lastReadId !== null)) return rooms;
  await startReadTracking(userId, rooms);
  return queryRooms(userId);
}

export const isRoomManager = (room: { type: string; memberIds: string; createdBy: string }, session: SessionUser) =>
  room.type === 'GROUP' && room.memberIds !== '' && room.createdBy === session.namaLengkap;

export async function listRooms(session: SessionUser): Promise<ChatRoomItem[]> {
  const [rows, users] = await Promise.all([
    loadRooms(session.id),
    prisma.user.findMany({
      where: { statusData: 'ACTIVE' },
      select: { id: true, namaBelakang: true, namaLengkap: true, jabatan: true, avatarDocId: true },
    }),
  ]);
  const userMap = new Map(users.map((u) => [u.id, u]));

  return rows.map((r) => {
    const memberIds = parseMemberIds(r.memberIds);
    const peerId = r.type === 'DIRECT' ? memberIds.find((id) => id !== session.id) || session.id : null;
    const peer = peerId ? userMap.get(peerId) : undefined;
    return {
      id: r.id,
      kodeRoom: r.kodeRoom,
      type: r.type === 'DIRECT' ? 'DIRECT' : 'GROUP',
      name: peer ? peer.namaLengkap || peer.namaBelakang : r.name,
      memberIds,
      peerId,
      peerJabatan: peer?.jabatan || '',
      peerAvatarDocId: peer?.avatarDocId ?? null,
      lastMessage: r.lastDeletedAt ? 'Pesan dihapus' : r.lastContent || r.lastDocName || '',
      lastSenderName: r.lastSenderName || '',
      lastMessageAt: r.lastAt ? r.lastAt.toISOString() : null,
      updatedAt: r.updatedAt.toISOString(),
      unread: r.unread,
      canManage: isRoomManager(r, session),
    };
  });
}

/** Penanda baca tidak pernah mundur dan tidak melewati pesan terakhir di ruang itu. */
export async function markRoomRead(roomId: number, userId: number, messageId: number): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO "ChatRead" ("roomId", "userId", "lastReadId", "updatedAt")
    SELECT ${roomId}, ${userId}, COALESCE(max("id"), 0), now()
    FROM "ChatMessage" WHERE "roomId" = ${roomId} AND "id" <= ${messageId}
    ON CONFLICT ("roomId", "userId") DO UPDATE
      SET "lastReadId" = EXCLUDED."lastReadId", "updatedAt" = now()
      WHERE "ChatRead"."lastReadId" < EXCLUDED."lastReadId"`;
}

export async function getChatSummary(userId: number): Promise<ChatSummary> {
  const rooms = await loadRooms(userId);
  const latest = rooms
    .filter((r) => r.unread > 0 && r.lastId && r.lastSenderId !== userId && !r.lastDeletedAt)
    .sort((a, b) => Number(b.lastId) - Number(a.lastId))[0];
  return {
    unread: rooms.reduce((n, r) => n + r.unread, 0),
    latest: latest
      ? {
          messageId: Number(latest.lastId),
          roomId: latest.id,
          roomName: latest.type === 'GROUP' ? latest.name : '',
          senderName: latest.lastSenderName || '',
        }
      : null,
  };
}
