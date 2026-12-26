'use client';

import { useEffect, useState } from 'react';
import { Loader2, Save, ShieldCheck } from 'lucide-react';
import { ALL_MENUS } from '@/lib/perdana';
import DasarStCard from './DasarStCard';
import type { MenuId, RoleName } from '@/lib/types';

interface Props {
  roleMap: Record<string, MenuId[]>;
  dasarSt: string[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const ROLES: RoleName[] = ['Admin', 'Ketua', 'Sekretaris', 'PPK', 'Bendahara', 'Pegawai'];

export default function PengaturanPage({ roleMap, dasarSt, isAdmin, onRefresh, onToast }: Props) {
  const [draft, setDraft] = useState<Record<string, MenuId[]>>(roleMap);
  const [saving, setSaving] = useState(false);

  // Dibandingkan isinya, supaya centang yang belum disimpan tidak hilang saat data dimuat ulang
  const roleMapKey = JSON.stringify(roleMap);
  useEffect(() => {
    setDraft(JSON.parse(roleMapKey));
  }, [roleMapKey]);

  function togglePermission(role: RoleName, menuId: MenuId) {
    if (!isAdmin) return;
    if (role === 'Admin' && (menuId === 'pengaturan' || menuId === 'dasbor')) {
      onToast('Menu Dasbor dan Pengaturan wajib aktif untuk peran Admin.', 'error');
      return;
    }
    setDraft((prev) => {
      const current = prev[role] || [];
      const next = current.includes(menuId)
        ? current.filter((m) => m !== menuId)
        : [...current, menuId];
      return { ...prev, [role]: next };
    });
  }

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch('/api/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roleMap: draft }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        onToast(json.message || 'Gagal menyimpan pengaturan role.', 'error');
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
    <div className="fade-in w-full max-w-6xl mx-auto pb-10 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
          <ShieldCheck className="w-6 h-6 text-[#811317]" /> Pengaturan Hak Akses
        </h2>
        {isAdmin && (
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="w-full sm:w-auto bg-[#811317] hover:bg-[#6C1518] text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[520px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-700 font-bold">
                <th className="py-3.5 px-4 sm:px-5 sticky left-0 z-10 bg-slate-50">Menu Aplikasi</th>
                {ROLES.map((r) => (
                  <th key={r} className="py-3.5 px-3 sm:px-5 text-center">
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {ALL_MENUS.map((menu) => (
                <tr key={menu.id} className="group hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-4 sm:px-5 font-semibold text-slate-800 sticky left-0 z-10 bg-white group-hover:bg-slate-50">{menu.name}</td>
                  {ROLES.map((role) => {
                    const checked = (draft[role] || []).includes(menu.id);
                    const locked = role === 'Admin' && (menu.id === 'pengaturan' || menu.id === 'dasbor');
                    return (
                      <td key={role} className="py-3 px-3 sm:px-5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${menu.name} untuk ${role}`}
                          checked={checked}
                          disabled={!isAdmin || locked}
                          onChange={() => togglePermission(role, menu.id)}
                          className="block mx-auto w-5 h-5 accent-[#811317] rounded cursor-pointer disabled:opacity-50"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {isAdmin && <DasarStCard dasarSt={dasarSt} onRefresh={onRefresh} onToast={onToast} />}
    </div>
  );
}
