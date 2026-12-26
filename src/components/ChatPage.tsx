'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  MessageSquare,
  Plus,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import type { ChatMessageItem, ChatRoomItem, PegawaiItem } from '@/lib/types';

interface Props {
  currentUserId: number;
  pegawai: PegawaiItem[];
  isActive?: boolean;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export default function ChatPage({ currentUserId, pegawai, isActive = true, onToast }: Props) {
  const [rooms, setRooms] = useState<ChatRoomItem[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [roomSearch, setRoomSearch] = useState('');
  const [mobileShowThread, setMobileShowThread] = useState(false);

  // Modal buat grup / mulai chat pribadi
  const [newChatModal, setNewChatModal] = useState<'direct' | 'group' | null>(null);
  const [peerSearch, setPeerSearch] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState<number[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);

  const lastMsgIdRef = useRef<number>(0);
  const loadedRoomIdRef = useRef<number | null>(null);
  const activeRoomIdRef = useRef<number | null>(null);
  activeRoomIdRef.current = activeRoomId;
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);

  const scrollMessagesToBottom = useCallback((smooth: boolean) => {
    window.setTimeout(() => {
      const el = messagesScrollRef.current;
      if (!el) return;
      el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    }, 30);
  }, []);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) || null,
    [rooms, activeRoomId]
  );

  const fetchRooms = useCallback(async () => {
    try {
      const res = await fetch('/api/chat', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json.ok && Array.isArray(json.rooms)) {
        const list = json.rooms as ChatRoomItem[];
        setRooms(list);
        setActiveRoomId((prev) => prev ?? (list[0]?.id ?? null));
      }
    } catch {
      // ignore
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  const fetchMessages = useCallback(async (roomId: number, incremental: boolean) => {
    if (!incremental) setLoadingMsgs(true);
    try {
      const after = incremental ? lastMsgIdRef.current : 0;
      const res = await fetch(`/api/chat?roomId=${roomId}&afterId=${after}`, { cache: 'no-store' });
      const json = await res.json();
      // Abaikan jawaban untuk ruang yang sudah ditinggalkan agar pesan tidak tercampur
      if (activeRoomIdRef.current !== roomId) return;
      if (res.ok && json.ok && Array.isArray(json.messages)) {
        const incoming = json.messages as ChatMessageItem[];
        if (incremental) {
          if (incoming.length > 0) {
            setMessages((prev) => {
              const existingIds = new Set(prev.map((m) => m.id));
              const fresh = incoming.filter((m) => !existingIds.has(m.id));
              return fresh.length > 0 ? [...prev, ...fresh] : prev;
            });
            lastMsgIdRef.current = incoming[incoming.length - 1].id;
            scrollMessagesToBottom(true);
          }
        } else {
          setMessages(incoming);
          lastMsgIdRef.current = incoming.length > 0 ? incoming[incoming.length - 1].id : 0;
          loadedRoomIdRef.current = roomId;
          scrollMessagesToBottom(false);
        }
      }
    } catch {
      // ignore
    } finally {
      if (!incremental) setLoadingMsgs(false);
    }
  }, [scrollMessagesToBottom]);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  useEffect(() => {
    if (!activeRoomId || !isActive) return;
    if (loadedRoomIdRef.current !== activeRoomId) {
      lastMsgIdRef.current = 0;
      fetchMessages(activeRoomId, false);
    } else {
      fetchMessages(activeRoomId, true);
      fetchRooms();
    }
    const id = window.setInterval(() => {
      fetchMessages(activeRoomId, true);
      fetchRooms();
    }, 5000);
    return () => window.clearInterval(id);
  }, [activeRoomId, isActive, fetchMessages, fetchRooms]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRoomId || !draft.trim() || sending) return;
    const text = draft.trim();
    setDraft('');
    setSending(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sendMessage', roomId: activeRoomId, content: text }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setDraft(text);
        onToast(json.message || 'Gagal mengirim pesan.', 'error');
        return;
      }
      const msg = json.message as ChatMessageItem | undefined;
      if (msg && msg.roomId === activeRoomIdRef.current) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        lastMsgIdRef.current = Math.max(lastMsgIdRef.current, msg.id);
        scrollMessagesToBottom(true);
      }
      fetchRooms();
    } catch {
      setDraft(text);
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setSending(false);
    }
  }

  async function handleStartDirect(targetUserId: number) {
    setCreatingRoom(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'openDirect', targetUserId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal membuka chat pribadi.', 'error');
        return;
      }
      setNewChatModal(null);
      setPeerSearch('');
      await fetchRooms();
      if (json.roomId) {
        setActiveRoomId(json.roomId);
        setMobileShowThread(true);
      }
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setCreatingRoom(false);
    }
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!groupName.trim()) return;
    setCreatingRoom(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'createGroup',
          name: groupName.trim(),
          memberIds: groupMembers,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal membuat grup.', 'error');
        return;
      }
      onToast(json.message || 'Grup berhasil dibuat.');
      setNewChatModal(null);
      setGroupName('');
      setGroupMembers([]);
      await fetchRooms();
      if (json.roomId) {
        setActiveRoomId(json.roomId);
        setMobileShowThread(true);
      }
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setCreatingRoom(false);
    }
  }

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter((r) => r.name.toLowerCase().includes(q));
  }, [rooms, roomSearch]);

  const otherPegawai = useMemo(() => {
    const q = peerSearch.trim().toLowerCase();
    return pegawai.filter((p) => {
      if (p.id === currentUserId) return false;
      if (!q) return true;
      return p.namaLengkap.toLowerCase().includes(q) || p.jabatan.toLowerCase().includes(q);
    });
  }, [pegawai, currentUserId, peerSearch]);

  const avatarBySender = useMemo(() => {
    const map = new Map<number, number | null>();
    for (const p of pegawai) map.set(p.id, p.avatarDocId ?? null);
    return map;
  }, [pegawai]);

  return (
    <div className="w-full max-w-6xl mx-auto h-[calc(100vh-8.5rem)] md:h-[calc(100vh-7.5rem)] flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <h2 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">Chat Internal</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPeerSearch('');
              setNewChatModal('direct');
            }}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#811317]" /> Chat Pribadi
          </button>
          <button
            type="button"
            onClick={() => {
              setGroupName('');
              setGroupMembers([]);
              setPeerSearch('');
              setNewChatModal('group');
            }}
            className="px-3.5 py-2 rounded-xl bg-[#811317] hover:bg-[#681014] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Buat Grup
          </button>
        </div>
      </div>

      {/* Main Split Container */}
      <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* LEFT: Room List */}
        <div
          className={`md:col-span-4 border-r border-slate-200 flex flex-col min-h-0 ${
            mobileShowThread ? 'hidden md:flex' : 'flex'
          }`}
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
            {loadingRooms ? (
              <div className="p-6 text-center text-xs text-slate-400">Memuat percakapan...</div>
            ) : filteredRooms.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">Belum ada percakapan.</div>
            ) : (
              filteredRooms.map((room) => {
                const isActive = room.id === activeRoomId;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => {
                      setActiveRoomId(room.id);
                      setMobileShowThread(true);
                    }}
                    className={`w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors ${
                      isActive ? 'bg-red-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 font-bold text-xs overflow-hidden ${
                        room.type === 'GROUP'
                          ? 'bg-[#811317] text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {room.type === 'GROUP' ? (
                        <Users className="w-4 h-4" />
                      ) : room.peerAvatarDocId ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/documents/${room.peerAvatarDocId}`}
                          alt={room.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        room.name.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 truncate">{room.name}</p>
                        {room.lastMessageAt && (
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {new Date(room.lastMessageAt).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {room.lastMessage
                          ? `${room.type === 'GROUP' && room.lastSenderName ? `${room.lastSenderName.split(' ')[0]}: ` : ''}${room.lastMessage}`
                          : room.type === 'GROUP'
                            ? 'Grup diskusi pegawai'
                            : room.peerJabatan || 'Chat pribadi'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: Active Thread */}
        <div
          className={`md:col-span-8 flex flex-col min-h-0 bg-slate-50/40 ${
            mobileShowThread ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activeRoom ? (
            <>
              <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  className="md:hidden w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-bold text-xs overflow-hidden ${
                    activeRoom.type === 'GROUP'
                      ? 'bg-[#811317] text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {activeRoom.type === 'GROUP' ? (
                    <Users className="w-4 h-4" />
                  ) : activeRoom.peerAvatarDocId ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/documents/${activeRoom.peerAvatarDocId}`}
                      alt={activeRoom.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    activeRoom.name.charAt(0).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">{activeRoom.name}</h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    {activeRoom.type === 'GROUP'
                      ? activeRoom.memberIds.length === 0
                        ? 'Semua Pegawai'
                        : `${activeRoom.memberIds.length} Anggota`
                      : activeRoom.peerJabatan || 'Chat Pribadi'}
                  </p>
                </div>
              </div>

              <div ref={messagesScrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
                {loadingMsgs ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Memuat pesan...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
                    <MessageSquare className="w-8 h-8 opacity-40" />
                    <span>Belum ada pesan. Mulai percakapan sekarang.</span>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === currentUserId;
                    const avatarId = avatarBySender.get(m.senderId);
                    return (
                      <div
                        key={m.id}
                        className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        {!isMine && (
                          <div className="w-7 h-7 rounded-full bg-slate-300 text-slate-700 text-[10px] font-bold flex items-center justify-center shrink-0 overflow-hidden">
                            {avatarId ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={`/api/documents/${avatarId}`}
                                alt={m.senderName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              m.senderName.charAt(0).toUpperCase()
                            )}
                          </div>
                        )}
                        <div
                          className={`max-w-[78%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 text-xs shadow-sm ${
                            isMine
                              ? 'bg-[#811317] text-white rounded-br-sm'
                              : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                          }`}
                        >
                          {!isMine && activeRoom.type === 'GROUP' && (
                            <p className="text-[10px] font-bold text-[#811317] mb-0.5">
                              {m.senderName}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>
                          <p
                            className={`text-[9px] mt-1 text-right ${
                              isMine ? 'text-white/70' : 'text-slate-400'
                            }`}
                          >
                            {new Date(m.createdAt).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSend}
                className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Ketik pesan..."
                  maxLength={2000}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm focus:outline-none focus:border-[#811317]"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sending}
                  className="px-4 py-2.5 rounded-xl bg-[#811317] hover:bg-[#681014] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Kirim</span>
                </button>
              </form>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
              <MessageSquare className="w-8 h-8 opacity-40" />
              <span>Pilih percakapan atau mulai chat baru.</span>
            </div>
          )}
        </div>
      </div>

      {/* Modal Start Direct Chat or Create Group */}
      {newChatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setNewChatModal(null)}
          />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {newChatModal === 'direct' ? 'Mulai Chat Pribadi' : 'Buat Grup Chat Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setNewChatModal(null)}
                className="w-7 h-7 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {newChatModal === 'direct' ? (
              <div className="p-4 space-y-3">
                <input
                  type="text"
                  value={peerSearch}
                  onChange={(e) => setPeerSearch(e.target.value)}
                  placeholder="Cari nama pegawai..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#811317]"
                />
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {otherPegawai.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={creatingRoom}
                      onClick={() => handleStartDirect(p.id)}
                      className="w-full text-left py-2.5 px-2 hover:bg-slate-50 rounded-lg flex items-center gap-3 transition-colors"
                    >
                      <div className="w-8 h-8 rounded-full bg-[#811317] text-white text-xs font-bold flex items-center justify-center shrink-0 overflow-hidden">
                        {p.avatarDocId ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`/api/documents/${p.avatarDocId}`}
                            alt={p.namaLengkap}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          p.namaLengkap.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{p.namaLengkap}</p>
                        <p className="text-[11px] text-slate-500 truncate">{p.jabatan}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateGroup} className="p-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Grup *</label>
                  <input
                    type="text"
                    required
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="Contoh: Tim Perjalanan Bandung"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#811317]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Anggota ({groupMembers.length === 0 ? 'Semua Pegawai' : `${groupMembers.length} dipilih`})
                  </label>
                  <input
                    type="text"
                    value={peerSearch}
                    onChange={(e) => setPeerSearch(e.target.value)}
                    placeholder="Filter nama anggota..."
                    className="w-full px-3 py-1.5 mb-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#811317]"
                  />
                  <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 p-1">
                    {otherPegawai.map((p) => {
                      const checked = groupMembers.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setGroupMembers((prev) =>
                                prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                              )
                            }
                            className="w-4 h-4 accent-[#811317]"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 truncate">{p.namaLengkap}</p>
                            <p className="text-[10px] text-slate-500 truncate">{p.jabatan}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setNewChatModal(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={creatingRoom || !groupName.trim()}
                    className="px-4 py-2 rounded-xl bg-[#811317] hover:bg-[#681014] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    Buat Grup
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
