'use client';

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  Check,
  CheckCheck,
  Clock,
  Copy,
  CornerUpLeft,
  FileText,
  MessageSquare,
  MoreHorizontal,
  Trash2,
} from 'lucide-react';
import { formatHariChat, formatJam, hariSama } from '@/lib/chat-format';
import type { ChatMessageItem, ChatReadItem } from '@/lib/types';
import ChatAvatar from './ChatAvatar';

export interface PendingMessage {
  clientId: string;
  roomId: number;
  content: string;
  replyTo: ChatMessageItem | null;
  file: File | null;
  docId: number | null;
  createdAt: string;
  failed: boolean;
}

export interface ChatThreadData {
  messages: ChatMessageItem[];
  hasOlder: boolean;
  reads: ChatReadItem[];
}

const LINK = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/g;

function LinkedText({ text }: { text: string }) {
  return text.split(LINK).map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="underline break-all">
        {part}
      </a>
    ) : (
      part
    )
  );
}

interface BubbleProps {
  m: ChatMessageItem;
  isMine: boolean;
  isGroup: boolean;
  startsBlock: boolean;
  avatarDocId: number | null;
  readers: number;
  menuOpen: boolean;
  highlighted: boolean;
  onMenu: (id: number | null) => void;
  onReply: (m: ChatMessageItem) => void;
  onCopy: (m: ChatMessageItem) => void;
  onDelete: (m: ChatMessageItem) => void;
  onJump: (id: number) => void;
  onOpenImage: (docId: number, name: string) => void;
}

const Bubble = memo(function Bubble({
  m, isMine, isGroup, startsBlock, avatarDocId, readers, menuOpen, highlighted,
  onMenu, onReply, onCopy, onDelete, onJump, onOpenImage,
}: BubbleProps) {
  const [confirming, setConfirming] = useState(false);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const file = m.attachment;
  const isImage = Boolean(file?.mimeType.startsWith('image/'));

  useEffect(() => {
    if (menuOpen) rowRef.current?.scrollIntoView({ block: 'nearest' });
    else setConfirming(false);
  }, [menuOpen]);

  const action = 'px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-100';

  return (
    <div
      ref={rowRef}
      data-message-id={m.id}
      className={`group flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'} ${startsBlock ? 'mt-3' : 'mt-1'}`}
    >
      {!isMine &&
        (startsBlock ? (
          <ChatAvatar name={m.senderName} docId={avatarDocId} className="w-7 h-7 text-[10px] self-start" />
        ) : (
          <div className="w-7 shrink-0" />
        ))}
      <div className={`flex flex-col min-w-0 max-w-[82%] sm:max-w-[70%] ${isMine ? 'items-end' : 'items-start'}`}>
        <div className={`flex items-center gap-1 max-w-full ${isMine ? '' : 'flex-row-reverse'}`}>
          {!m.deleted && (
            <button
              type="button"
              onClick={() => onMenu(menuOpen ? null : m.id)}
              aria-label="Pilihan pesan"
              aria-expanded={menuOpen}
              className="w-7 h-7 rounded-full text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 flex items-center justify-center shrink-0 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          )}
          <div
            className={`min-w-0 rounded-2xl px-3.5 py-2 text-sm shadow-sm transition-shadow ${
              isMine
                ? 'bg-[#811317] text-white rounded-br-sm'
                : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
            } ${highlighted ? 'ring-4 ring-amber-300' : ''}`}
          >
            {!isMine && isGroup && startsBlock && (
              <p className="text-[11px] font-bold text-[#811317] mb-0.5">{m.senderName}</p>
            )}
            {m.replyTo && !m.deleted && (
              <button
                type="button"
                onClick={() => onJump(m.replyTo!.id)}
                className={`block w-full text-left mb-1.5 px-2.5 py-1.5 rounded-lg border-l-4 ${
                  isMine ? 'bg-white/15 border-white/60' : 'bg-slate-50 border-[#811317]'
                }`}
              >
                <span className={`block text-[11px] font-bold truncate ${isMine ? 'text-white' : 'text-[#811317]'}`}>
                  {m.replyTo.senderName}
                </span>
                <span className={`block text-xs line-clamp-2 break-words ${isMine ? 'text-white/85' : 'text-slate-600'}`}>
                  {m.replyTo.content}
                </span>
              </button>
            )}
            {file &&
              (isImage ? (
                <button
                  type="button"
                  onClick={() => onOpenImage(file.docId, file.fileName)}
                  className="block w-56 max-w-full h-44 rounded-lg overflow-hidden bg-slate-200 my-1"
                  aria-label={`Buka foto ${file.fileName}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/documents/${file.docId}`}
                    alt={file.fileName}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </button>
              ) : (
                <a
                  href={`/api/documents/${file.docId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-center gap-2 my-1 px-3 py-2.5 rounded-lg text-xs font-semibold ${
                    isMine ? 'bg-white/15 hover:bg-white/25' : 'bg-slate-50 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <FileText className="w-5 h-5 shrink-0" />
                  <span className="min-w-0 break-all line-clamp-2">{file.fileName}</span>
                </a>
              ))}
            {m.deleted ? (
              <p className={`italic ${isMine ? 'text-white/80' : 'text-slate-500'}`}>Pesan ini telah dihapus</p>
            ) : (
              m.content && (
                <p className="whitespace-pre-wrap break-words leading-relaxed">
                  <LinkedText text={m.content} />
                </p>
              )
            )}
            <p
              className={`text-[11px] mt-0.5 flex items-center justify-end gap-1 ${
                isMine ? 'text-white/80' : 'text-slate-500'
              }`}
            >
              {formatJam(m.createdAt)}
              {isMine && !m.deleted && (
                <span
                  className="inline-flex items-center gap-0.5"
                  title={readers === 0 ? 'Terkirim' : isGroup ? `Dibaca ${readers} orang` : 'Dibaca'}
                >
                  {readers > 0 ? <CheckCheck className="w-3.5 h-3.5 text-sky-300" /> : <Check className="w-3.5 h-3.5" />}
                  {isGroup && readers > 0 && readers}
                </span>
              )}
            </p>
          </div>
        </div>
        {menuOpen && !m.deleted && (
          <div className="mt-1 p-1 rounded-xl bg-white border border-slate-200 shadow-md flex flex-wrap items-center text-slate-700">
            {confirming ? (
              <>
                <span className="px-2 text-xs text-slate-600">Hapus untuk semua?</span>
                <button type="button" onClick={() => onDelete(m)} className={`${action} text-red-700`}>
                  Hapus
                </button>
                <button type="button" onClick={() => setConfirming(false)} className={action}>
                  Batal
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => onReply(m)} className={action}>
                  <CornerUpLeft className="w-3.5 h-3.5" /> Balas
                </button>
                {m.content && (
                  <button type="button" onClick={() => onCopy(m)} className={action}>
                    <Copy className="w-3.5 h-3.5" /> Salin
                  </button>
                )}
                {isMine && (
                  <button type="button" onClick={() => setConfirming(true)} className={`${action} text-red-700`}>
                    <Trash2 className="w-3.5 h-3.5" /> Hapus
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

interface Props {
  currentUserId: number;
  isGroup: boolean;
  thread: ChatThreadData | undefined;
  pending: PendingMessage[];
  avatarBySender: Map<number, number | null>;
  /** Berubah setiap kali diminta, agar melompat ke pesan yang sama dua kali tetap berfungsi. */
  jump: { id: number; at: number } | null;
  onAtBottomChange: (atBottom: boolean) => void;
  onLoadOlder: () => Promise<void>;
  onJump: (id: number) => void;
  onReply: (m: ChatMessageItem) => void;
  onDelete: (m: ChatMessageItem) => void;
  onRetry: (p: PendingMessage) => void;
  onDiscard: (p: PendingMessage) => void;
  onOpenImage: (docId: number, name: string) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

/** Dipasang ulang (key) setiap pindah ruang, sehingga posisi gulir selalu mulai dari pesan terbaru. */
export default function ChatMessages({
  currentUserId, isGroup, thread, pending, avatarBySender, jump,
  onAtBottomChange, onLoadOlder, onJump, onReply, onDelete, onRetry, onDiscard, onOpenImage, onToast,
}: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const atBottomRef = useRef(true);
  const seenRef = useRef({ firstId: 0, lastId: 0, pending: 0, height: 0 });
  const [newBelow, setNewBelow] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [menuId, setMenuId] = useState<number | null>(null);
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const messages = useMemo(() => thread?.messages ?? [], [thread?.messages]);

  const setAtBottom = useCallback(
    (value: boolean) => {
      if (value) setNewBelow(false);
      if (atBottomRef.current === value) return;
      atBottomRef.current = value;
      onAtBottomChange(value);
    },
    [onAtBottomChange]
  );

  const toBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    setAtBottom(true);
  }, [setAtBottom]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const before = seenRef.current;
    const firstId = messages[0]?.id ?? 0;
    const last = messages[messages.length - 1];
    const prepended = before.firstId > 0 && firstId < before.firstId;
    if (prepended) {
      el.scrollTop += el.scrollHeight - before.height;
    } else if (pending.length > before.pending || atBottomRef.current) {
      toBottom();
    } else if (last && last.id > before.lastId && last.senderId !== currentUserId) {
      setNewBelow(true);
    }
    seenRef.current = { firstId, lastId: last?.id ?? 0, pending: pending.length, height: el.scrollHeight };
  }, [messages, pending.length, currentUserId, toBottom]);

  // Papan ketik HP yang terbuka mengecilkan daftar; pesan terakhir harus tetap terlihat.
  useEffect(() => {
    if (!scrollRef.current || !contentRef.current) return;
    const observer = new ResizeObserver(() => {
      if (atBottomRef.current) toBottom();
      if (scrollRef.current) seenRef.current.height = scrollRef.current.scrollHeight;
    });
    observer.observe(scrollRef.current);
    observer.observe(contentRef.current);
    return () => observer.disconnect();
  }, [toBottom]);

  useEffect(() => {
    if (!jump) return;
    scrollRef.current?.querySelector(`[data-message-id="${jump.id}"]`)?.scrollIntoView({ block: 'center' });
    const el = scrollRef.current;
    // Tanpa ini daftar yang baru tampil lagi setelah pencarian ditarik kembali ke pesan terbaru.
    if (el) setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 60);
    setHighlightId(jump.id);
    const id = window.setTimeout(() => setHighlightId(null), 2000);
    return () => window.clearTimeout(id);
  }, [jump, setAtBottom]);

  async function loadOlder() {
    if (loadingOlder) return;
    setLoadingOlder(true);
    await onLoadOlder();
    setLoadingOlder(false);
  }

  function handleScroll() {
    const el = scrollRef.current;
    if (!el || el.clientHeight === 0) return;
    setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 60);
    if (el.scrollTop < 80 && thread?.hasOlder) loadOlder();
  }

  const handleReply = useCallback(
    (m: ChatMessageItem) => {
      setMenuId(null);
      onReply(m);
    },
    [onReply]
  );
  const handleDelete = useCallback(
    (m: ChatMessageItem) => {
      setMenuId(null);
      onDelete(m);
    },
    [onDelete]
  );
  const handleCopy = useCallback(
    async (m: ChatMessageItem) => {
      setMenuId(null);
      try {
        await navigator.clipboard.writeText(m.content);
        onToast('Pesan disalin.');
      } catch {
        onToast('Pesan tidak bisa disalin di perangkat ini.', 'error');
      }
    },
    [onToast]
  );

  return (
    <div className="relative flex-1 min-h-0">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto overscroll-contain px-3 sm:px-4 py-3 [overflow-anchor:none]"
      >
        <div ref={contentRef} className="min-h-full flex flex-col justify-end">
          {!thread ? (
            <div className="space-y-3" role="status" aria-label="Memuat pesan">
              {['w-44', 'w-60', 'w-36', 'w-52'].map((w, i) => (
                <div key={w} className={`flex ${i % 2 ? 'justify-end' : ''}`}>
                  <div className={`${w} h-11 rounded-2xl bg-slate-200/70 animate-pulse`} />
                </div>
              ))}
            </div>
          ) : messages.length === 0 && pending.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 text-xs gap-2">
              <MessageSquare className="w-8 h-8 opacity-40" />
              <span>Belum ada pesan. Mulai percakapan sekarang.</span>
            </div>
          ) : null}

          {thread?.hasOlder && (
            <button
              type="button"
              onClick={loadOlder}
              className="self-center px-3 py-1.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-600"
            >
              {loadingOlder ? 'Memuat...' : 'Muat pesan sebelumnya'}
            </button>
          )}

          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const newDay = !prev || !hariSama(prev.createdAt, m.createdAt);
            const isMine = m.senderId === currentUserId;
            return (
              <div key={m.id}>
                {newDay && (
                  <div className="flex justify-center mt-3">
                    <span className="px-3 py-1 rounded-full bg-slate-200/70 text-[11px] font-semibold text-slate-600">
                      {formatHariChat(m.createdAt)}
                    </span>
                  </div>
                )}
                <Bubble
                  m={m}
                  isMine={isMine}
                  isGroup={isGroup}
                  startsBlock={newDay || prev.senderId !== m.senderId}
                  avatarDocId={avatarBySender.get(m.senderId) ?? null}
                  readers={isMine ? (thread?.reads.filter((r) => r.lastReadId >= m.id).length ?? 0) : 0}
                  menuOpen={menuId === m.id}
                  highlighted={highlightId === m.id}
                  onMenu={setMenuId}
                  onReply={handleReply}
                  onCopy={handleCopy}
                  onDelete={handleDelete}
                  onJump={onJump}
                  onOpenImage={onOpenImage}
                />
              </div>
            );
          })}

          {pending.map((p) => (
            <div key={p.clientId} className="mt-2 flex flex-col items-end">
              <div
                className={`max-w-[82%] sm:max-w-[70%] rounded-2xl rounded-br-sm px-3.5 py-2 text-sm text-white shadow-sm ${
                  p.failed ? 'bg-slate-500' : 'bg-[#811317]/80'
                }`}
              >
                {p.replyTo && (
                  <p className="mb-1.5 px-2.5 py-1.5 rounded-lg border-l-4 border-white/60 bg-white/15 text-xs line-clamp-2">
                    {p.replyTo.content || p.replyTo.attachment?.fileName}
                  </p>
                )}
                {p.file && (
                  <p className="flex items-center gap-2 my-1 text-xs font-semibold break-all">
                    <FileText className="w-4 h-4 shrink-0" /> {p.file.name}
                  </p>
                )}
                {p.content && <p className="whitespace-pre-wrap break-words leading-relaxed">{p.content}</p>}
                <p className="text-[11px] mt-0.5 flex items-center justify-end gap-1 text-white/80">
                  {formatJam(p.createdAt)}
                  {p.failed ? <AlertCircle className="w-3.5 h-3.5" /> : <Clock className="w-3 h-3" aria-label="Mengirim" />}
                </p>
              </div>
              {p.failed && (
                <div className="mt-1 flex items-center gap-3 text-xs">
                  <span className="text-red-700">Gagal terkirim</span>
                  <button type="button" onClick={() => onRetry(p)} className="py-1 font-bold text-[#811317]">
                    Kirim ulang
                  </button>
                  <button type="button" onClick={() => onDiscard(p)} className="py-1 font-semibold text-slate-500">
                    Buang
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {newBelow && (
        <button
          type="button"
          onClick={toBottom}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-2 rounded-full bg-[#811317] text-white text-xs font-semibold shadow-lg inline-flex items-center gap-1.5"
        >
          <ArrowDown className="w-3.5 h-3.5" /> Pesan baru
        </button>
      )}
    </div>
  );
}
