import React, { useState } from 'react';
import { RefreshCw, Code2, Plus, Trash2, X } from 'lucide-react';
import type { BotState, PluginRecord } from '../types';

interface PluginsViewProps {
  state: BotState;
  onTogglePlugin: (name: string, enabled: boolean) => Promise<void>;
  onReloadPlugin: (name: string) => Promise<void>;
  onInstallPlugin: (category: string, filename: string, sourceCode: string) => Promise<void>;
  onDeletePlugin: (name: string) => Promise<void>;
  onFetchSource: (name: string) => Promise<string>;
}

const DEFAULT_TEMPLATE = `'use strict';

module.exports = {
  name: 'salam',
  description: 'Plugin contoh untuk menyapa pengguna Neara Bot.',
  command: ['salam'],
  alias: ['halo'],
  category: 'Custom',
  permission: 'public',
  async execute(ctx) {
    return \`Halo *\${ctx.senderName}*! Neara Bot siap membantu.\`;
  },
};
`;

export function PluginsView({
  state,
  onTogglePlugin,
  onReloadPlugin,
  onInstallPlugin,
  onDeletePlugin,
  onFetchSource,
}: PluginsViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [showInstall, setShowInstall] = useState(false);
  const [installForm, setInstallForm] = useState({
    category: 'custom',
    filename: 'salam.js',
    sourceCode: DEFAULT_TEMPLATE,
  });
  const [inspectPlugin, setInspectPlugin] = useState<{ plugin: PluginRecord; source: string } | null>(
    null
  );

  const plugins = state.data.plugins;
  const categories = ['All', ...Array.from(new Set(plugins.map((p) => p.category)))];

  const filtered = plugins.filter((p) => {
    const matchCat = category === 'All' || p.category === category;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.command.some((c) => c.toLowerCase().includes(q));
    return matchCat && matchSearch;
  });

  const handleInspect = async (plugin: PluginRecord) => {
    const source = await onFetchSource(plugin.name);
    setInspectPlugin({ plugin, source });
  };

  const handleInstallSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onInstallPlugin(installForm.category, installForm.filename, installForm.sourceCode);
    setShowInstall(false);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari plugin atau command..."
            className="w-full sm:w-64 px-3 py-2 text-sm bg-white dark:bg-[#11191D] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 text-sm bg-white dark:bg-[#11191D] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'Semua Kategori' : c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onReloadPlugin('all')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reload Semua
          </button>
          <button
            onClick={() => setShowInstall((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0F766E] text-white rounded-lg hover:bg-[#0D5E58] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Install Plugin
          </button>
        </div>
      </div>

      {/* Install Form */}
      {showInstall && (
        <form
          onSubmit={handleInstallSubmit}
          className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Kategori Folder</label>
              <input
                required
                value={installForm.category}
                onChange={(e) => setInstallForm({ ...installForm, category: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Nama File</label>
              <input
                required
                value={installForm.filename}
                onChange={(e) => setInstallForm({ ...installForm, filename: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Source Code Plugin (CommonJS)
            </label>
            <textarea
              rows={9}
              required
              value={installForm.sourceCode}
              onChange={(e) => setInstallForm({ ...installForm, sourceCode: e.target.value })}
              className="w-full p-3 text-xs font-mono bg-white dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowInstall(false)}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-[#0F766E] text-white rounded-lg hover:bg-[#0D5E58] cursor-pointer"
            >
              Validasi &amp; Pasang
            </button>
          </div>
        </form>
      )}

      {/* Plugin Table */}
      <div className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
              <th className="py-3 px-4">Plugin</th>
              <th className="py-3 px-4">Kategori</th>
              <th className="py-3 px-4">Command</th>
              <th className="py-3 px-4">Izin</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
            {filtered.map((p) => (
              <tr key={p.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <td className="py-3 px-4">
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    {p.name}
                    {p.protected ? (
                      <span className="ml-2 text-[11px] font-normal text-slate-400 dark:text-slate-500">(inti)</span>
                    ) : null}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{p.description}</p>
                </td>
                <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">{p.category}</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 max-w-[220px] truncate">
                  {p.command.map((c) => state.botSettings.prefix + c).join(', ')}
                </td>
                <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{p.permission}</td>
                <td className="py-3 px-4 text-xs">
                  <button
                    disabled={p.protected}
                    onClick={() => onTogglePlugin(p.name, !p.enabled)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                      p.protected
                        ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                        : p.enabled
                        ? 'border-[#0F766E]/30 dark:border-[#2DD4BF]/40 bg-[#0F766E]/5 dark:bg-[#14B8A6]/15 text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1114] text-slate-500 dark:text-slate-400 cursor-pointer'
                    }`}
                  >
                    {p.enabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1">
                    <button
                      onClick={() => handleInspect(p)}
                      className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Lihat source (.getplugin)"
                    >
                      <Code2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onReloadPlugin(p.name)}
                      className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Muat ulang (.reloadplugin)"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                    {!p.protected && (
                      <button
                        onClick={() => onDeletePlugin(p.name)}
                        className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        title="Hapus (.deleteplugin)"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Source Inspector Drawer/Modal */}
      {inspectPlugin && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {inspectPlugin.plugin.name}
                </h3>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  whatsapp-bot/plugins/{inspectPlugin.plugin.relativePath}
                </p>
              </div>
              <button
                onClick={() => setInspectPlugin(null)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="flex-1 overflow-auto p-5 bg-[#F8FAF9] dark:bg-[#0B1114] font-mono text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
              {inspectPlugin.source}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
