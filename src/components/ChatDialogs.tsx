'use client';

import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { ChatRoomItem, PegawaiItem } from '@/lib/types';
import ChatAvatar from './ChatAvatar';

const cocok = (p: PegawaiItem, q: string) =>
  !q || p.namaLengkap.toLowerCase().includes(q) || p.jabatan.toLowerCase().includes(q);

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="!m-0 fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-label={title}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900 truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const inputClass =
  'w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#811317]';
const primaryClass =
  'px-4 py-2 rounded-xl bg-[#811317] hover:bg-[#681014] text-white text-xs font-semibold disabled:opacity-50';
const secondaryClass = 'px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700';

function PersonText({ p }: { p: PegawaiItem }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-bold text-slate-900 truncate">{p.namaLengkap}</p>
      <p className="text-[11px] text-slate-500 truncate">{p.jabatan}</p>
    </div>
  );
}

function MemberPicker({
  people, selected, onChange,
}: { people: PegawaiItem[]; selected: number[]; onChange: (ids: number[]) => void }) {
  const [search, setSearch] = useState('');
  const shown = useMemo(() => people.filter((p) => cocok(p, search.trim().toLowerCase())), [people, search]);
  return (
    <>
      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Cari nama pegawai..."
        className={`${inputClass} mb-2`}
      />
      <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 p-1">
        {shown.map((p) => (
          <label key={p.id} className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={selected.includes(p.id)}
              onChange={() =>
                onChange(selected.includes(p.id) ? selected.filter((x) => x !== p.id) : [...selected, p.id])
              }
              className="w-4 h-4 accent-[#811317]"
            />
            <PersonText p={p} />
          </label>
        ))}
        {shown.length === 0 && <p className="p-3 text-center text-xs text-slate-500">Tidak ada pegawai yang cocok.</p>}
      </div>
    </>
  );
}

interface BaseProps {
  people: PegawaiItem[];
  busy: boolean;
  onClose: () => void;
}

export function DirectChatDialog({ people, busy, onClose, onPick }: BaseProps & { onPick: (id: number) => void }) {
  const [search, setSearch] = useState('');
  const shown = people.filter((p) => cocok(p, search.trim().toLowerCase()));
  return (
    <Dialog title="Mulai Chat Pribadi" onClose={onClose}>
      <div className="p-4 space-y-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama pegawai..."
          className={inputClass}
        />
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
          {shown.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={busy}
              onClick={() => onPick(p.id)}
              className="w-full text-left py-2.5 px-2 hover:bg-slate-50 rounded-lg flex items-center gap-3 transition-colors"
            >
              <ChatAvatar name={p.namaLengkap} docId={p.avatarDocId} className="w-8 h-8 text-xs" />
              <PersonText p={p} />
            </button>
          ))}
          {shown.length === 0 && <p className="p-3 text-center text-xs text-slate-500">Tidak ada pegawai yang cocok.</p>}
        </div>
      </div>
    </Dialog>
  );
}

export function NewGroupDialog({
  people, busy, onClose, onCreate,
}: BaseProps & { onCreate: (name: string, memberIds: number[]) => void }) {
  const [name, setName] = useState('');
  const [members, setMembers] = useState<number[]>([]);
  return (
    <Dialog title="Buat Grup Chat Baru" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onCreate(name.trim(), members);
        }}
        className="p-4 space-y-3"
      >
        <div>
          <label htmlFor="chat-group-name" className="block text-xs font-semibold text-slate-700 mb-1">
            Nama Grup *
          </label>
          <input
            id="chat-group-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Tim Perjalanan Bandung"
            className={inputClass}
          />
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-700 mb-1">
            Anggota ({members.length === 0 ? 'Semua Pegawai' : `${members.length} dipilih`})
          </p>
          <MemberPicker people={people} selected={members} onChange={setMembers} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={secondaryClass}>
            Batal
          </button>
          <button type="submit" disabled={busy || !name.trim()} className={primaryClass}>
            Buat Grup
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function GroupInfoDialog({
  room, people, busy, onClose, onAdd,
}: BaseProps & { room: ChatRoomItem; onAdd: (memberIds: number[]) => void }) {
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const everyone = room.memberIds.length === 0;
  const members = everyone ? people : people.filter((p) => room.memberIds.includes(p.id));

  return (
    <Dialog title={room.name} onClose={onClose}>
      <div className="p-4 space-y-3">
        {adding ? (
          <>
            <p className="text-xs font-semibold text-slate-700">Tambah anggota ({selected.length} dipilih)</p>
            <MemberPicker
              people={people.filter((p) => !room.memberIds.includes(p.id))}
              selected={selected}
              onChange={setSelected}
            />
            <p className="text-[11px] text-slate-500">Anggota baru bisa membaca semua pesan lama di grup ini.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdding(false)} className={secondaryClass}>
                Batal
              </button>
              <button
                type="button"
                disabled={busy || selected.length === 0}
                onClick={() => onAdd(selected)}
                className={primaryClass}
              >
                Tambahkan
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs font-semibold text-slate-700">
              {everyone ? `Semua pegawai (${members.length})` : `${members.length} anggota`}
            </p>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {members.map((p) => (
                <div key={p.id} className="py-2.5 px-2 flex items-center gap-3">
                  <ChatAvatar name={p.namaLengkap} docId={p.avatarDocId} className="w-8 h-8 text-xs" />
                  <PersonText p={p} />
                </div>
              ))}
            </div>
            {room.canManage && (
              <div className="flex justify-end">
                <button type="button" onClick={() => setAdding(true)} className={primaryClass}>
                  Tambah Anggota
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
