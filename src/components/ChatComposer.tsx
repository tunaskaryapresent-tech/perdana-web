'use client';

import { useEffect, useRef, useState } from 'react';
import { FileText, Paperclip, Send, X } from 'lucide-react';
import type { ChatMessageItem } from '@/lib/types';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

interface Props {
  /** Draf disimpan per ruang; komponen ini dipasang ulang (key) setiap pindah ruang. */
  initialDraft: string;
  replyTo: ChatMessageItem | null;
  onDraftChange: (text: string) => void;
  onCancelReply: () => void;
  onSend: (content: string, file: File | null) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export default function ChatComposer({ initialDraft, replyTo, onDraftChange, onCancelReply, onSend, onToast }: Props) {
  const [draft, setDraft] = useState(initialDraft);
  const [file, setFile] = useState<File | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    // Di HP kotak ini dipasang saat masih tersembunyi, jadi tingginya belum bisa diukur.
    if (el.scrollHeight > 0) el.style.height = `${Math.min(el.scrollHeight + 2, 128)}px`;
  }, [draft]);

  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  function changeDraft(text: string) {
    setDraft(text);
    onDraftChange(text);
  }

  function pickFile(next: File | null | undefined) {
    if (!next) return;
    if (!ALLOWED_TYPES.includes(next.type)) {
      onToast('Lampiran harus berupa foto (JPG, PNG, WEBP) atau PDF.', 'error');
      return;
    }
    if (next.type === 'application/pdf' && next.size > 3 * 1024 * 1024) {
      onToast('Ukuran PDF maksimal 3 MB.', 'error');
      return;
    }
    setFile(next);
    inputRef.current?.focus();
  }

  function submit() {
    const text = draft.trim();
    if (!text && !file) return;
    onSend(text, file);
    changeDraft('');
    setFile(null);
    inputRef.current?.focus();
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="p-2.5 sm:p-3 bg-white border-t border-slate-200 shrink-0 space-y-2"
    >
      {replyTo && (
        <div className="flex items-center gap-2 pl-3 pr-1 py-1.5 rounded-lg bg-slate-50 border-l-4 border-[#811317]">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold text-[#811317] truncate">Membalas {replyTo.senderName}</p>
            <p className="text-xs text-slate-600 truncate">{replyTo.content || replyTo.attachment?.fileName}</p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="Batal membalas"
            className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {file && (
        <div className="flex items-center gap-2 pl-3 pr-1 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
          <FileText className="w-4 h-4 text-[#811317] shrink-0" />
          <p className="text-xs text-slate-700 truncate flex-1">{file.name}</p>
          <button
            type="button"
            onClick={() => setFile(null)}
            aria-label="Batalkan lampiran"
            className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      <div className="flex items-end gap-2">
        <input
          ref={fileRef}
          type="file"
          accept={ALLOWED_TYPES.join(',')}
          className="hidden"
          onChange={(e) => {
            pickFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label="Lampirkan foto atau PDF"
          title="Lampirkan foto atau PDF"
          className="w-10 h-[42px] rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0"
        >
          <Paperclip className="w-[18px] h-[18px]" />
        </button>
        <textarea
          ref={inputRef}
          rows={1}
          value={draft}
          onChange={(e) => changeDraft(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.files[0];
            if (!pasted) return;
            e.preventDefault();
            pickFile(pasted);
          }}
          onKeyDown={(e) => {
            // Di komputer Enter mengirim dan Shift+Enter baris baru; di HP Enter selalu baris baru.
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            if (!window.matchMedia('(pointer: fine)').matches) return;
            e.preventDefault();
            submit();
          }}
          placeholder="Ketik pesan..."
          aria-label="Ketik pesan"
          maxLength={2000}
          className="flex-1 min-w-0 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm leading-5 resize-none focus:outline-none focus:border-[#811317]"
        />
        <button
          type="submit"
          // Fokus tetap di kotak ketik supaya papan ketik HP tidak menutup setiap kali mengirim.
          onPointerDown={(e) => e.preventDefault()}
          disabled={!draft.trim() && !file}
          aria-label="Kirim"
          className="h-[42px] px-4 rounded-xl bg-[#811317] hover:bg-[#681014] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Kirim</span>
        </button>
      </div>
    </form>
  );
}
