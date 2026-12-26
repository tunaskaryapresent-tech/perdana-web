'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, MessageSquare, Plus, Search, Users, WifiOff, X } from 'lucide-react';
import { formatHariChat, formatJam, formatWaktuRuang } from '@/lib/chat-format';
import { uploadDocumentSafe } from '@/lib/upload';
import type { ChatMessageItem, ChatRoomItem, ChatSyncPayload, PegawaiItem } from '@/lib/types';
import ChatAvatar from './ChatAvatar';
import ChatComposer from './ChatComposer';
import { DirectChatDialog, GroupInfoDialog, NewGroupDialog } from './ChatDialogs';
import ChatMessages, { type ChatThreadData, type PendingMessage } from './ChatMessages';

interface Props {
  currentUserId: number;
  pegawai: PegawaiItem[];
  isActive?: boolean;
  onUnreadChange: (unread: number) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

/** Jeda pembaruan: rapat saat percakapan ramai, lebih jarang saat sepi agar hemat kuota server. */
const POLL_BUSY_MS = 2500;
const POLL_QUIET_MS = 6000;
const POLL_ERROR_MS = 5000;
const BUSY_WINDOW_MS = 60_000;
const CATCH_UP_SIZE = 100;
const DELETED_TEXT = 'Pesan ini telah dihapus';

async function chatRequest<T>(init: { query?: string; body?: Record<string, unknown> }): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(`/api/chat${init.query ?? ''}`, {
      cache: 'no-store',
      signal: controller.signal,
      ...(init.body && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(init.body),
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memproses chat.');
    return json as T;
  } catch (err) {
    if (err instanceof TypeError || err instanceof SyntaxError || controller.signal.aborted) {
      throw new Error('Gagal menghubungi server.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Gagal menghubungi server.');

/** Objek pesan lama dipertahankan supaya gelembung yang tidak berubah tidak digambar ulang. */
function mergeMessages(current: ChatMessageItem[], incoming: ChatMessageItem[], deletedIds: number[]) {
  const known = new Set(current.map((m) => m.id));
  const fresh = incoming.filter((m) => !known.has(m.id));
  let next = fresh.length > 0 ? [...current, ...fresh].sort((a, b) => a.id - b.id) : current;
  const gone = new Set(deletedIds);
  const stale = (m: ChatMessageItem) =>
    (gone.has(m.id) && !m.deleted) || (m.replyTo && gone.has(m.replyTo.id) && m.replyTo.content !== DELETED_TEXT);
  if (gone.size > 0 && next.some(stale)) {
    next = next.map((m) =>
      stale(m)
        ? {
            ...m,
            ...(gone.has(m.id) && { deleted: true, content: '', attachment: null }),
            replyTo: m.replyTo && gone.has(m.replyTo.id) ? { ...m.replyTo, content: DELETED_TEXT } : m.replyTo,
          }
        : m
    );
  }
  return next;
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export default function ChatPage({ currentUserId, pegawai, isActive = true, onUnreadChange, onToast }: Props) {
  const [rooms, setRooms] = useState<ChatRoomItem[] | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<number | null>(null);
  const [threads, setThreads] = useState<Record<number, ChatThreadData>>({});
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [replyTo, setReplyTo] = useState<ChatMessageItem | null>(null);
  const [offline, setOffline] = useState(false);
  const [roomSearch, setRoomSearch] = useState('');
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [dialog, setDialog] = useState<'direct' | 'group' | 'info' | null>(null);
  const [busy, setBusy] = useState(false);
  const [image, setImage] = useState<{ docId: number; name: string } | null>(null);
  const [searchText, setSearchText] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<ChatMessageItem[] | null>(null);
  const [jump, setJump] = useState<{ id: number; at: number } | null>(null);

  const threadsRef = useRef<Record<number, ChatThreadData>>({});
  /** Id terakhir yang diterima dari sinkronisasi; pesan sendiri tidak memajukannya agar pesan orang lain tidak terlewat. */
  const cursorsRef = useRef<Record<number, number>>({});
  const draftsRef = useRef<Record<number, string>>({});
  const activeRoomIdRef = useRef<number | null>(null);
  const mobileShowThreadRef = useRef(false);
  mobileShowThreadRef.current = mobileShowThread;
  const atBottomRef = useRef(true);
  const lastEventRef = useRef(Date.now());
  const syncRef = useRef<() => void>(() => {});
  const sendQueueRef = useRef<Promise<void>>(Promise.resolve());

  const updateThread = useCallback((roomId: number, change: (t: ChatThreadData | undefined) => ChatThreadData) => {
    const before = threadsRef.current[roomId];
    const after = change(before);
    if (after === before) return;
    threadsRef.current = { ...threadsRef.current, [roomId]: after };
    setThreads(threadsRef.current);
  }, []);

  const addMessages = useCallback(
    (roomId: number, incoming: ChatMessageItem[], deletedIds: number[] = [], extra: Partial<ChatThreadData> = {}) => {
      updateThread(roomId, (t) => {
        const base = t ?? { messages: [], hasOlder: false, reads: [] };
        const messages = mergeMessages(base.messages, incoming, deletedIds);
        const reads = extra.reads && !sameJson(extra.reads, base.reads) ? extra.reads : base.reads;
        const hasOlder = extra.hasOlder ?? base.hasOlder;
        if (t && messages === t.messages && reads === t.reads && hasOlder === t.hasOlder) return t;
        return { messages, reads, hasOlder };
      });
      const arrived = new Set(incoming.map((m) => m.clientId).filter(Boolean));
      setPending((prev) => (prev.some((p) => arrived.has(p.clientId)) ? prev.filter((p) => !arrived.has(p.clientId)) : prev));
    },
    [updateThread]
  );

  // Satu permintaan per putaran untuk daftar ruang sekaligus isi ruang yang terbuka.
  useEffect(() => {
    if (!isActive) return;
    let stopped = false;
    let timer = 0;
    let latest = 0;

    const run = async () => {
      window.clearTimeout(timer);
      if (stopped || document.visibilityState === 'hidden') return;
      const seq = ++latest;
      const roomId = activeRoomIdRef.current;
      const thread = roomId ? threadsRef.current[roomId] : undefined;
      const threadVisible = mobileShowThreadRef.current || window.matchMedia('(min-width: 768px)').matches;
      const lastShown = thread?.messages[thread.messages.length - 1]?.id ?? 0;
      let delay = POLL_ERROR_MS;
      try {
        const data = await chatRequest<ChatSyncPayload>({
          body: {
            action: 'sync',
            roomId,
            afterId: roomId ? cursorsRef.current[roomId] : 0,
            oldestId: thread?.messages[0]?.id,
            readId: threadVisible && atBottomRef.current ? lastShown : 0,
          },
        });
        if (stopped) return;
        setOffline(false);
        let caughtUp = true;
        if (data.roomId) {
          const cursor = cursorsRef.current[data.roomId] ?? 0;
          const newest = data.messages[data.messages.length - 1]?.id ?? 0;
          if (newest > cursor) {
            cursorsRef.current[data.roomId] = newest;
            if (cursor > 0) lastEventRef.current = Date.now();
          }
          caughtUp = cursor === 0 || data.messages.length < CATCH_UP_SIZE || newest <= cursor;
          addMessages(data.roomId, data.messages, data.deletedIds, {
            reads: data.reads,
            // Hanya halaman pertama yang tahu masih ada pesan lebih lama atau tidak.
            hasOlder: cursor === 0 ? data.hasOlder : undefined,
          });
        }
        if (seq === latest) {
          // Pesan yang langsung terlihat tidak perlu sempat tampil sebagai belum dibaca.
          const seenId = threadVisible && atBottomRef.current ? data.roomId : null;
          const list = data.rooms.map((r) => (r.id === seenId ? { ...r, unread: 0 } : r));
          setRooms((prev) => (prev && sameJson(prev, list) ? prev : list));
          onUnreadChange(list.reduce((n, r) => n + r.unread, 0));
          if (activeRoomIdRef.current === null && data.roomId) {
            activeRoomIdRef.current = data.roomId;
            setActiveRoomId(data.roomId);
          }
        }
        delay = !caughtUp ? 0 : Date.now() - lastEventRef.current < BUSY_WINDOW_MS ? POLL_BUSY_MS : POLL_QUIET_MS;
      } catch {
        if (!stopped) setOffline(true);
      }
      if (!stopped && seq === latest) timer = window.setTimeout(run, delay);
    };

    syncRef.current = run;
    run();
    document.addEventListener('visibilitychange', run);
    window.addEventListener('online', run);
    return () => {
      stopped = true;
      syncRef.current = () => {};
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', run);
      window.removeEventListener('online', run);
    };
  }, [isActive, addMessages, onUnreadChange]);

  const openRoom = useCallback((roomId: number) => {
    mobileShowThreadRef.current = true;
    setMobileShowThread(true);
    lastEventRef.current = Date.now();
    if (activeRoomIdRef.current !== roomId) {
      activeRoomIdRef.current = roomId;
      atBottomRef.current = true;
      setActiveRoomId(roomId);
      setReplyTo(null);
      setJump(null);
      setSearchText(null);
    }
    syncRef.current();
  }, []);

  const deliver = useCallback(
    async (p: PendingMessage, retry: boolean) => {
      try {
        let docId = p.docId;
        if (p.file && !docId) {
          const doc = await uploadDocumentSafe(p.file, 'CHAT', {
            refCode: `CHAT-${p.roomId}`,
            skipBelow: 250 * 1024,
            maxDim: 1280,
          });
          docId = doc.id;
          setPending((prev) => prev.map((x) => (x.clientId === p.clientId ? { ...x, docId } : x)));
        }
        const { message } = await chatRequest<{ message: ChatMessageItem }>({
          body: {
            action: 'sendMessage',
            roomId: p.roomId,
            content: p.content,
            clientId: p.clientId,
            replyToId: p.replyTo?.id,
            docId,
            retry,
          },
        });
        addMessages(p.roomId, [message]);
        syncRef.current();
      } catch (err) {
        setPending((prev) => prev.map((x) => (x.clientId === p.clientId ? { ...x, failed: true } : x)));
        onToast(errorText(err), 'error');
      }
    },
    [addMessages, onToast]
  );

  /** Pesan dikirim satu per satu supaya urutannya sama dengan urutan mengetik. */
  const enqueue = useCallback(
    (p: PendingMessage, retry: boolean) => {
      lastEventRef.current = Date.now();
      sendQueueRef.current = sendQueueRef.current.then(() => deliver(p, retry));
    },
    [deliver]
  );

  const handleSend = useCallback(
    (content: string, file: File | null) => {
      const roomId = activeRoomIdRef.current;
      if (!roomId) return;
      const p: PendingMessage = {
        clientId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`,
        roomId,
        content,
        replyTo,
        file,
        docId: null,
        createdAt: new Date().toISOString(),
        failed: false,
      };
      setPending((prev) => [...prev, p]);
      setReplyTo(null);
      enqueue(p, false);
    },
    [replyTo, enqueue]
  );

  const handleRetry = useCallback(
    (p: PendingMessage) => {
      const next = { ...p, failed: false };
      setPending((prev) => prev.map((x) => (x.clientId === p.clientId ? next : x)));
      enqueue(next, true);
    },
    [enqueue]
  );

  const handleDiscard = useCallback((p: PendingMessage) => {
    setPending((prev) => prev.filter((x) => x.clientId !== p.clientId));
  }, []);

  const handleDelete = useCallback(
    async (m: ChatMessageItem) => {
      try {
        await chatRequest({ body: { action: 'deleteMessage', messageId: m.id } });
        addMessages(m.roomId, [], [m.id]);
        setReplyTo((prev) => (prev?.id === m.id ? null : prev));
        syncRef.current();
      } catch (err) {
        onToast(errorText(err), 'error');
      }
    },
    [addMessages, onToast]
  );

  const loadOlder = useCallback(async () => {
    const roomId = activeRoomIdRef.current;
    const oldest = roomId ? threadsRef.current[roomId]?.messages[0]?.id : 0;
    if (!roomId || !oldest) return;
    try {
      const page = await chatRequest<{ messages: ChatMessageItem[]; hasOlder: boolean }>({
        query: `?roomId=${roomId}&beforeId=${oldest}`,
      });
      addMessages(roomId, page.messages, [], { hasOlder: page.hasOlder });
    } catch (err) {
      onToast(errorText(err), 'error');
    }
  }, [addMessages, onToast]);

  const handleJump = useCallback(
    async (id: number) => {
      const roomId = activeRoomIdRef.current;
      if (!roomId) return;
      const loaded = () => threadsRef.current[roomId]?.messages.some((m) => m.id === id);
      for (let page = 0; page < 25 && !loaded() && threadsRef.current[roomId]?.hasOlder; page++) await loadOlder();
      if (activeRoomIdRef.current !== roomId) return;
      if (!loaded()) {
        onToast('Pesan itu terlalu lama untuk dibuka dari sini.', 'error');
        return;
      }
      setSearchText(null);
      setJump({ id, at: Date.now() });
    },
    [loadOlder, onToast]
  );

  const query = searchText?.trim() ?? '';
  useEffect(() => {
    setSearchResults(null);
    if (query.length < 2 || !activeRoomId) return;
    let cancelled = false;
    const id = window.setTimeout(async () => {
      try {
        const found = await chatRequest<{ messages: ChatMessageItem[] }>({
          query: `?roomId=${activeRoomId}&q=${encodeURIComponent(query)}`,
        });
        if (!cancelled) setSearchResults(found.messages);
      } catch (err) {
        if (!cancelled) onToast(errorText(err), 'error');
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [query, activeRoomId, onToast]);

  async function runRoomAction(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await chatRequest<{ roomId?: number; message?: string }>({ body });
      if (res.message) onToast(res.message);
      setDialog(null);
      if (res.roomId) openRoom(res.roomId);
      else syncRef.current();
    } catch (err) {
      onToast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  const activeRoom = useMemo(() => rooms?.find((r) => r.id === activeRoomId) || null, [rooms, activeRoomId]);
  const activePending = useMemo(() => pending.filter((p) => p.roomId === activeRoomId), [pending, activeRoomId]);
  const otherPegawai = useMemo(() => pegawai.filter((p) => p.id !== currentUserId), [pegawai, currentUserId]);
  const avatarBySender = useMemo(() => new Map(pegawai.map((p) => [p.id, p.avatarDocId ?? null])), [pegawai]);
  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return (rooms ?? []).filter((r) => r.name.toLowerCase().includes(q));
  }, [rooms, roomSearch]);

  const handleAtBottomChange = useCallback((atBottom: boolean) => {
    atBottomRef.current = atBottom;
  }, []);
  const handleOpenImage = useCallback((docId: number, name: string) => setImage({ docId, name }), []);

  return (
    <div className="w-full max-w-6xl mx-auto h-[calc(100dvh-11rem)] md:h-[calc(100dvh-8rem)] flex flex-col gap-3">
      <div className={`flex-wrap items-center justify-between gap-2 shrink-0 ${mobileShowThread ? 'hidden md:flex' : 'flex'}`}>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Chat Internal</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDialog('direct')}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#811317]" /> Chat Pribadi
          </button>
          <button
            type="button"
            onClick={() => setDialog('group')}
            className="px-3.5 py-2 rounded-xl bg-[#811317] hover:bg-[#681014] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Buat Grup
          </button>
        </div>
      </div>

      {offline && (
        <div role="status" className="shrink-0 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" /> Koneksi terputus. Chat akan tersambung lagi otomatis.
        </div>
      )}

      <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Daftar percakapan */}
        <div
          className={`md:col-span-4 border-r border-slate-200 flex-col min-h-0 ${mobileShowThread ? 'hidden md:flex' : 'flex'}`}
        >
          <div className="p-3 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                placeholder="Cari grup atau nama pegawai..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:border-[#811317]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {!rooms ? (
              <div role="status" aria-label="Memuat percakapan">
                {[0, 1, 2, 3].map((k) => (
                  <div key={k} className="px-3.5 py-3 flex items-center gap-3 animate-pulse">
                    <div className="w-10 h-10 rounded-full bg-slate-200/80 shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-2/3 rounded bg-slate-200/80" />
                      <div className="h-2.5 w-1/2 rounded bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredRooms.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {roomSearch ? 'Percakapan tidak ditemukan.' : 'Belum ada percakapan.'}
              </div>
            ) : (
              filteredRooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => openRoom(room.id)}
                  className={`w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors ${
                    room.id === activeRoomId ? 'md:bg-red-50/80' : 'hover:bg-slate-50'
                  }`}
                >
                  <ChatAvatar name={room.name} docId={room.peerAvatarDocId} group={room.type === 'GROUP'} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 truncate">{room.name}</p>
                      {room.lastMessageAt && (
                        <span className="text-[11px] text-slate-500 shrink-0">{formatWaktuRuang(room.lastMessageAt)}</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p
                        className={`text-[11px] truncate ${
                          room.unread > 0 ? 'text-slate-900 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        {room.lastMessage
                          ? `${room.type === 'GROUP' && room.lastSenderName ? `${room.lastSenderName.split(' ')[0]}: ` : ''}${room.lastMessage}`
                          : room.type === 'GROUP'
                            ? 'Grup diskusi pegawai'
                            : room.peerJabatan || 'Chat pribadi'}
                      </p>
                      {room.unread > 0 && (
                        <span
                          aria-label={`${room.unread} belum dibaca`}
                          className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#811317] text-white text-[11px] font-bold flex items-center justify-center shrink-0"
                        >
                          {room.unread > 99 ? '99+' : room.unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Isi percakapan */}
        <div
          className={`md:col-span-8 flex-col min-h-0 min-w-0 bg-slate-50/40 ${mobileShowThread ? 'flex' : 'hidden md:flex'}`}
        >
          {activeRoom ? (
            <>
              <div className="px-3 sm:px-4 py-2.5 bg-white border-b border-slate-200 flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Kembali ke daftar percakapan"
                  className="md:hidden w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <ChatAvatar
                  name={activeRoom.name}
                  docId={activeRoom.peerAvatarDocId}
                  group={activeRoom.type === 'GROUP'}
                  className="w-9 h-9 text-xs"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-slate-900 truncate">{activeRoom.name}</h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    {activeRoom.type === 'GROUP'
                      ? activeRoom.memberIds.length === 0
                        ? 'Semua Pegawai'
                        : `${activeRoom.memberIds.length} Anggota`
                      : activeRoom.peerJabatan || 'Chat Pribadi'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSearchText((v) => (v === null ? '' : null))}
                  aria-label="Cari pesan"
                  title="Cari pesan"
                  className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600 shrink-0"
                >
                  <Search className="w-4 h-4" />
                </button>
                {activeRoom.type === 'GROUP' && (
                  <button
                    type="button"
                    onClick={() => setDialog('info')}
                    aria-label="Lihat anggota grup"
                    title="Lihat anggota grup"
                    className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600 shrink-0"
                  >
                    <Users className="w-4 h-4" />
                  </button>
                )}
              </div>

              {searchText !== null && (
                <div className="px-3 sm:px-4 py-2 bg-white border-b border-slate-200 flex items-center gap-2 shrink-0">
                  <input
                    type="text"
                    autoFocus
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Cari di percakapan ini..."
                    aria-label="Cari di percakapan ini"
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setSearchText(null)}
                    aria-label="Tutup pencarian"
                    className="w-9 h-9 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
              {query.length >= 2 && (
                <div className="flex-1 min-h-0 overflow-y-auto bg-white divide-y divide-slate-100">
                  {!searchResults ? (
                    <p className="p-6 text-center text-xs text-slate-500">Mencari...</p>
                  ) : searchResults.length === 0 ? (
                    <p className="p-6 text-center text-xs text-slate-500">Tidak ada pesan yang cocok.</p>
                  ) : (
                    searchResults.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleJump(m.id)}
                        className="w-full text-left px-4 py-3 hover:bg-slate-50"
                      >
                        <span className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="font-bold text-[#811317] truncate">{m.senderName}</span>
                          <span className="shrink-0">
                            {formatHariChat(m.createdAt)}, {formatJam(m.createdAt)}
                          </span>
                        </span>
                        <span className="block text-xs text-slate-800 mt-0.5 line-clamp-2 break-words">
                          {m.content || m.attachment?.fileName}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {/* Tetap terpasang saat mencari supaya posisi gulir tidak hilang */}
              <div className={`flex-1 min-h-0 ${query.length >= 2 ? 'hidden' : 'flex flex-col'}`}>
                <ChatMessages
                  key={activeRoom.id}
                  currentUserId={currentUserId}
                  isGroup={activeRoom.type === 'GROUP'}
                  thread={threads[activeRoom.id]}
                  pending={activePending}
                  avatarBySender={avatarBySender}
                  jump={jump}
                  onAtBottomChange={handleAtBottomChange}
                  onLoadOlder={loadOlder}
                  onJump={handleJump}
                  onReply={setReplyTo}
                  onDelete={handleDelete}
                  onRetry={handleRetry}
                  onDiscard={handleDiscard}
                  onOpenImage={handleOpenImage}
                  onToast={onToast}
                />
                <ChatComposer
                  key={`composer-${activeRoom.id}`}
                  initialDraft={draftsRef.current[activeRoom.id] ?? ''}
                  replyTo={replyTo}
                  onDraftChange={(text) => {
                    draftsRef.current[activeRoom.id] = text;
                  }}
                  onCancelReply={() => setReplyTo(null)}
                  onSend={handleSend}
                  onToast={onToast}
                />
              </div>
            </>
          ) : (
            rooms && (
              <div className="h-full flex flex-col items-center justify-center text-slate-500 text-xs gap-2">
                <MessageSquare className="w-8 h-8 opacity-40" />
                <span>Pilih percakapan atau mulai chat baru.</span>
              </div>
            )
          )}
        </div>
      </div>

      {dialog === 'direct' && (
        <DirectChatDialog
          people={otherPegawai}
          busy={busy}
          onClose={() => setDialog(null)}
          onPick={(targetUserId) => runRoomAction({ action: 'openDirect', targetUserId })}
        />
      )}
      {dialog === 'group' && (
        <NewGroupDialog
          people={otherPegawai}
          busy={busy}
          onClose={() => setDialog(null)}
          onCreate={(name, memberIds) => runRoomAction({ action: 'createGroup', name, memberIds })}
        />
      )}
      {dialog === 'info' && activeRoom && (
        <GroupInfoDialog
          room={activeRoom}
          people={pegawai}
          busy={busy}
          onClose={() => setDialog(null)}
          onAdd={(memberIds) => runRoomAction({ action: 'addMembers', roomId: activeRoom.id, memberIds })}
        />
      )}

      {image && (
        <div
          role="dialog"
          aria-label={image.name}
          onClick={() => setImage(null)}
          className="!m-0 fixed inset-0 z-[130] bg-black/85 flex items-center justify-center p-4"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/documents/${image.docId}`} alt={image.name} className="max-w-full max-h-full object-contain" />
          <button
            type="button"
            aria-label="Tutup foto"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
