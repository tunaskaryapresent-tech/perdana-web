import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function parseMemberIds(raw: string): number[] {
  return String(raw || '')
    .split(',')
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function canAccessRoom(room: { type: string; memberIds: string }, userId: number): boolean {
  const members = parseMemberIds(room.memberIds);
  if (room.type === 'GROUP' && members.length === 0) return true;
  return members.includes(userId);
}

/** Aman bila dua pengguna membuka ruang yang sama secara bersamaan. */
async function createRoomOnce(data: Prisma.ChatRoomCreateManyInput) {
  await prisma.chatRoom.createMany({ data, skipDuplicates: true });
  return prisma.chatRoom.findUniqueOrThrow({ where: { kodeRoom: data.kodeRoom } });
}

async function ensureDefaultForumRoom() {
  const existing = await prisma.chatRoom.findUnique({ where: { kodeRoom: 'GRP-FORUM' } });
  if (existing) return existing;
  return createRoomOnce({
    kodeRoom: 'GRP-FORUM',
    type: 'GROUP',
    name: 'Forum PERDANA KPU Sukabumi',
    memberIds: '',
    createdBy: 'SYSTEM',
  });
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const roomIdParam = Number(searchParams.get('roomId') || 0);
    const afterId = Number(searchParams.get('afterId') || 0);

    if (roomIdParam > 0) {
      const room = await prisma.chatRoom.findUnique({ where: { id: roomIdParam } });
      if (!room || !canAccessRoom(room, session.id)) {
        return NextResponse.json({ ok: false, message: 'Ruang chat tidak ditemukan.' }, { status: 404 });
      }

      const messages = await prisma.chatMessage.findMany({
        where: {
          roomId: room.id,
          ...(afterId > 0 ? { id: { gt: afterId } } : {}),
        },
        orderBy: { id: afterId > 0 ? 'asc' : 'desc' },
        take: afterId > 0 ? 100 : 80,
      });

      const ordered = afterId > 0 ? messages : messages.reverse();
      return NextResponse.json({
        ok: true,
        messages: ordered.map((m) => ({
          id: m.id,
          roomId: m.roomId,
          senderId: m.senderId,
          senderName: m.senderName,
          content: m.content,
          createdAt: m.createdAt.toISOString(),
        })),
      });
    }

    await ensureDefaultForumRoom();

    const [allRooms, users] = await Promise.all([
      prisma.chatRoom.findMany({
        orderBy: { updatedAt: 'desc' },
        include: {
          messages: {
            orderBy: { id: 'desc' },
            take: 1,
          },
        },
      }),
      prisma.user.findMany({
        where: { statusData: 'ACTIVE' },
        select: { id: true, namaBelakang: true, namaLengkap: true, jabatan: true, avatarDocId: true },
      }),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u]));
    const visibleRooms = allRooms
      .filter((r) => canAccessRoom(r, session.id))
      .map((r) => {
        const members = parseMemberIds(r.memberIds);
        const lastMsg = r.messages[0] || null;
        let displayName = r.name;
        let peerId: number | null = null;
        let peerJabatan = '';
        let peerAvatarDocId: number | null = null;

        if (r.type === 'DIRECT') {
          const otherId = members.find((id) => id !== session.id) || session.id;
          const peer = userMap.get(otherId);
          peerId = otherId;
          if (peer) {
            displayName = peer.namaLengkap || peer.namaBelakang;
            peerJabatan = peer.jabatan || '';
            peerAvatarDocId = peer.avatarDocId ?? null;
          }
        }

        return {
          id: r.id,
          kodeRoom: r.kodeRoom,
          type: r.type === 'DIRECT' ? 'DIRECT' : 'GROUP',
          name: displayName,
          memberIds: members,
          peerId,
          peerJabatan,
          peerAvatarDocId,
          lastMessage: lastMsg?.content || '',
          lastSenderName: lastMsg?.senderName || '',
          lastMessageAt: lastMsg ? lastMsg.createdAt.toISOString() : null,
          updatedAt: r.updatedAt.toISOString(),
        };
      });

    return NextResponse.json({ ok: true, rooms: visibleRooms });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const action = String(body.action || 'sendMessage');

    if (action === 'openDirect') {
      const targetUserId = Number(body.targetUserId);
      if (!targetUserId || targetUserId === session.id) {
        return NextResponse.json({ ok: false, message: 'Pilih pegawai tujuan chat pribadi.' }, { status: 400 });
      }
      const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
      if (!targetUser || targetUser.statusData !== 'ACTIVE') {
        return NextResponse.json({ ok: false, message: 'Pegawai tidak ditemukan.' }, { status: 404 });
      }

      const [a, b] = [session.id, targetUserId].sort((x, y) => x - y);
      const kodeRoom = `DM-${a}-${b}`;
      let room = await prisma.chatRoom.findUnique({ where: { kodeRoom } });
      if (!room) {
        room = await createRoomOnce({
          kodeRoom,
          type: 'DIRECT',
          name: `${session.nama} & ${targetUser.namaBelakang || targetUser.namaLengkap}`,
          memberIds: `${a},${b}`,
          createdBy: session.namaLengkap,
        });
      }

      return NextResponse.json({ ok: true, roomId: room.id });
    }

    if (action === 'createGroup') {
      const name = String(body.name || '').trim();
      if (!name) {
        return NextResponse.json({ ok: false, message: 'Nama grup wajib diisi.' }, { status: 400 });
      }
      const rawMembers: number[] = Array.isArray(body.memberIds)
        ? body.memberIds.map(Number).filter((n: number) => Number.isFinite(n) && n > 0)
        : [];
      const uniqueMembers = rawMembers.length > 0 ? [...new Set([session.id, ...rawMembers])] : [];
      const kodeRoom = `GRP-${Date.now()}`;

      const room = await prisma.chatRoom.create({
        data: {
          kodeRoom,
          type: 'GROUP',
          name,
          memberIds: uniqueMembers.join(','),
          createdBy: session.namaLengkap,
        },
      });

      return NextResponse.json({ ok: true, roomId: room.id, message: `Grup "${name}" berhasil dibuat.` });
    }

    if (action === 'sendMessage') {
      const roomId = Number(body.roomId);
      const content = String(body.content || '').trim();
      if (!roomId || !content) {
        return NextResponse.json({ ok: false, message: 'Pesan tidak boleh kosong.' }, { status: 400 });
      }
      if (content.length > 2000) {
        return NextResponse.json({ ok: false, message: 'Pesan maksimal 2000 karakter.' }, { status: 400 });
      }

      const room = await prisma.chatRoom.findUnique({ where: { id: roomId } });
      if (!room || !canAccessRoom(room, session.id)) {
        return NextResponse.json({ ok: false, message: 'Akses ruang chat ditolak.' }, { status: 403 });
      }

      const [msg] = await prisma.$transaction([
        prisma.chatMessage.create({
          data: {
            roomId: room.id,
            senderId: session.id,
            senderName: session.namaLengkap || session.nama,
            content,
          },
        }),
        prisma.chatRoom.update({
          where: { id: room.id },
          data: { updatedAt: new Date() },
        }),
      ]);

      return NextResponse.json({
        ok: true,
        message: {
          id: msg.id,
          roomId: msg.roomId,
          senderId: msg.senderId,
          senderName: msg.senderName,
          content: msg.content,
          createdAt: msg.createdAt.toISOString(),
        },
      });
    }

    return NextResponse.json({ ok: false, message: 'Aksi chat tidak dikenal.' }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal memproses chat: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
