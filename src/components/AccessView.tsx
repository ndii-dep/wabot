import React, { useState } from 'react';
import { ShieldCheck, Trash2, Plus } from 'lucide-react';
import type { BotState } from '../types';
import { formatRupiah } from './Formatters';

interface AccessViewProps {
  state: BotState;
  onAddOwner: (number: string, name: string, role: string) => Promise<void>;
  onRemoveOwner: (number: string) => Promise<void>;
}

export function AccessView({ state, onAddOwner, onRemoveOwner }: AccessViewProps) {
  const [form, setForm] = useState({ number: '', name: '', role: 'Administrator' });
  const { owners, premium, users, groups } = state.data;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.number.trim()) return;
    await onAddOwner(form.number.trim(), form.name.trim(), form.role.trim());
    setForm({ number: '', name: '', role: 'Administrator' });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Owners List */}
        <section className="lg:col-span-7 bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Daftar Owner Bot ({owners.length})</h2>
            <ShieldCheck className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Akun Main Owner ({state.identity.owner.name} · {state.identity.owner.number}) dilindungi
            dan tidak dapat dihapus atau diturunkan statusnya.
          </p>

          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
            {owners.map((o) => (
              <div key={o.number} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{o.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">{o.number}</span> · {o.status} · {o.role}
                  </p>
                </div>
                {o.protected ? (
                  <span className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] whitespace-nowrap shrink-0">
                    Dilindungi
                  </span>
                ) : (
                  <button
                    onClick={() => onRemoveOwner(o.number)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Add Additional Owner */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Tambah Owner Tambahan</h3>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Nomor WhatsApp</label>
            <input
              required
              value={form.number}
              onChange={(e) => setForm({ ...form, number: e.target.value })}
              placeholder="628111222333"
              className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Nama</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Budi Santoso"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Peran</label>
            <input
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              placeholder="Administrator"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
            />
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F766E] text-white rounded-lg hover:bg-[#0D5E58] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambahkan Owner
          </button>
        </form>
      </div>

      {/* Users & Premium */}
      <div className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Pengguna Terdaftar ({users.length})
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {premium.length} premium · {groups.length} grup aktif
          </span>
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
              <th className="py-3 px-4">Nama</th>
              <th className="py-3 px-4">Nomor</th>
              <th className="py-3 px-4 text-right">Level / XP</th>
              <th className="py-3 px-4 text-right">Saldo Game</th>
              <th className="py-3 px-4">Izin Promo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
            {users.map((u) => (
              <tr key={u.number} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{u.name}</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {u.number}
                </td>
                <td className="py-3 px-4 text-right tabular-nums text-xs text-slate-700 dark:text-slate-300">
                  Lv.{u.level} · {u.xp} XP
                </td>
                <td className="py-3 px-4 text-right tabular-nums text-xs text-slate-700 dark:text-slate-300">
                  {formatRupiah(u.balance)}
                </td>
                <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                  {u.promoOptIn ? 'Opt-in' : 'Tidak'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
