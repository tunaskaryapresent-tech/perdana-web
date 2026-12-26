'use client';

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { MAKS_BUTIR_DASAR, MAKS_HURUF_DASAR } from '@/lib/dasar-st';

interface Props {
  dasarSt: string[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const ICON_BUTTON =
  'p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40';

export default function DasarStCard({ dasarSt, onRefresh, onToast }: Props) {
  const [butir, setButir] = useState<string[]>(dasarSt);
  const [saving, setSaving] = useState(false);

  // Dibandingkan isinya, supaya ketikan yang belum disimpan tidak hilang saat data dimuat ulang
  const tersimpan = dasarSt.join('\n');
  useEffect(() => {
    setButir(tersimpan.split('\n'));
  }, [tersimpan]);

  function tukar(a: number, b: number) {
    setButir((prev) => {
      const next = [...prev];
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    });
  }

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch('/api/dasar-st', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dasarSt: butir }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal menyimpan Dasar.', 'error');
        return;
      }
      onToast(json.message);
      await onRefresh();
    } catch {
      onToast('Gagal menghubungi server.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4 sm:p-6">
      <h3 className="text-lg font-bold text-slate-900">Dasar Surat Tugas</h3>
      <p className="text-sm text-slate-600 mt-1">
        Berlaku untuk Surat Tugas yang disetujui setelah disimpan. Surat Tugas yang sudah terbit tidak berubah.
      </p>

      <ol className="mt-5 space-y-3">
        {butir.map((teks, idx) => (
          <li key={idx} className="flex flex-col sm:flex-row gap-2 sm:gap-3">
            <div className="flex flex-1 gap-2">
              <span className="w-6 pt-2.5 text-sm font-semibold text-slate-700 text-right shrink-0">{idx + 1}.</span>
              <textarea
                rows={2}
                aria-label={`Dasar nomor ${idx + 1}`}
                maxLength={MAKS_HURUF_DASAR}
                value={teks}
                onChange={(e) => setButir((prev) => prev.map((b, i) => (i === idx ? e.target.value : b)))}
                className="w-full min-h-[62px] [field-sizing:content] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#811317]"
              />
            </div>
            <div className="flex gap-1.5 self-end sm:self-start">
              <button
                type="button"
                aria-label={`Naikkan Dasar nomor ${idx + 1}`}
                disabled={idx === 0}
                onClick={() => tukar(idx, idx - 1)}
                className={ICON_BUTTON}
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={`Turunkan Dasar nomor ${idx + 1}`}
                disabled={idx === butir.length - 1}
                onClick={() => tukar(idx, idx + 1)}
                className={ICON_BUTTON}
              >
                <ArrowDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={`Hapus Dasar nomor ${idx + 1}`}
                disabled={butir.length === 1}
                onClick={() => setButir((prev) => prev.filter((_, i) => i !== idx))}
                className={ICON_BUTTON}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-5 flex flex-col sm:flex-row sm:justify-between gap-3">
        <button
          type="button"
          disabled={butir.length >= MAKS_BUTIR_DASAR}
          onClick={() => setButir((prev) => [...prev, ''])}
          className="px-5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <Plus className="w-4 h-4" /> Tambah Dasar
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="bg-[#811317] hover:bg-[#6C1518] text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? 'Menyimpan...' : 'Simpan Dasar'}
        </button>
      </div>
    </section>
  );
}
