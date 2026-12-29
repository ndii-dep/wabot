import React from 'react';
import { ArrowRight, ShieldCheck, Terminal, Package, Puzzle } from 'lucide-react';
import type { BotState, NavSection } from '../types';
import { formatRupiah, formatShortTime } from './Formatters';

interface OverviewViewProps {
  state: BotState;
  onNavigate: (section: NavSection) => void;
  onQuickCommand: (command: string) => void;
  onUpdateSettings: (patch: Partial<BotState['botSettings']>) => Promise<void>;
}

const EMBLEM_SRC = '/src/assets/images/neara_bot_emblem_1798507650942.jpg';

export function OverviewView({
  state,
  onNavigate,
  onQuickCommand,
  onUpdateSettings,
}: OverviewViewProps) {
  const { identity, summary, botSettings, data } = state;

  const metrics = [
    {
      label: 'Pendapatan Terverifikasi',
      value: formatRupiah(summary.verifiedRevenue),
      note: `${summary.paidTransactions} transaksi lunas`,
    },
    {
      label: 'Pesanan Menunggu',
      value: String(summary.pendingOrders),
      note: `dari ${summary.totalOrders} total pesanan`,
    },
    {
      label: 'Plugin Aktif',
      value: `${summary.activePlugins}/${summary.totalPlugins}`,
      note: 'semua tervalidasi saat boot',
    },
    {
      label: 'Pengguna Terdaftar',
      value: String(summary.totalUsers),
      note: `${summary.totalPremium} premium · ${summary.totalGroups} grup`,
    },
  ];

  const wibDateLabel = new Date().toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const quickCommands = [
    { label: 'Katalog Produk', cmd: '.shop' },
    { label: 'Buat Brat Stiker', cmd: '.brat dekat meski jauh' },
    { label: 'Daftar Quotes', cmd: '.quote' },
    { label: 'Daftar QRIS', cmd: '.listqris' },
    { label: 'Statistik Sistem', cmd: '.stats' },
    { label: 'Identitas Owner', cmd: '.owner' },
  ];

  return (
    <div className="space-y-8">
      {/* Top Identity & Pipeline Hero */}
      <section className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-[#F4F7F6] dark:bg-slate-800 shrink-0 flex items-center justify-center">
            <img
              src={EMBLEM_SRC}
              alt="Neara Bot"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{identity.tagline}</span>
              <span aria-hidden="true">·</span>
              <span>{wibDateLabel} (WIB)</span>
              <span aria-hidden="true">·</span>
              <span>Entry: otak.js</span>
              <span aria-hidden="true">·</span>
              <span>Handler: Neara.js</span>
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {identity.botName}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Bot WhatsApp modular untuk Entertainment, Productivity, Administration, dan Business &amp;
              Marketplace. Seluruh perintah di panel ini dieksekusi langsung melalui{' '}
              <span className="font-mono text-xs text-slate-800 dark:text-slate-200">otak.js → Neara.js → Plugin Manager</span>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            onClick={() => onNavigate('whatsapp')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#0D5E58] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Terminal className="w-4 h-4" />
            Panel WhatsApp
          </button>
          <button
            onClick={() => onNavigate('business')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Package className="w-4 h-4" />
            Kelola Toko
          </button>
        </div>
      </section>

      {/* Metrics Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        {metrics.map((m) => (
          <div key={m.label} className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{m.label}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">{m.value}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{m.note}</p>
          </div>
        ))}
      </section>

      {/* Two-Column Core Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Main Owner & Bot Settings */}
        <section className="lg:col-span-5 bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Owner Utama &amp; Konfigurasi</h2>
              <ShieldCheck className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
            </div>
            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Nama</span>
                <span className="font-medium text-slate-900 dark:text-slate-100">{identity.owner.name}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Nomor</span>
                <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">{identity.owner.number}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Status</span>
                <span className="text-slate-900 dark:text-slate-100">{identity.owner.status} (Dilindungi)</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Peran</span>
                <span className="text-slate-900 dark:text-slate-100">{identity.owner.role}</span>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm text-slate-700 dark:text-slate-300">Mode Bot</span>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {(['public', 'self'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => onUpdateSettings({ mode: m })}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        botSettings.mode === m
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {m === 'public' ? 'Public' : 'Self'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="text-sm text-slate-700 dark:text-slate-300">Prefix Perintah</span>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {['.', '!', '/', '#'].map((p) => (
                    <button
                      key={p}
                      onClick={() => onUpdateSettings({ prefix: p })}
                      className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                        botSettings.prefix === p
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="text-sm text-slate-700 dark:text-slate-300">Auto-Read Pesan</span>
                <button
                  onClick={() => onUpdateSettings({ autoRead: !(botSettings.autoRead !== false) })}
                  className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    botSettings.autoRead !== false
                      ? 'border-[#0F766E]/30 bg-[#0F766E]/5 text-[#0F766E] dark:border-[#2DD4BF]/30 dark:bg-[#14B8A6]/15 dark:text-[#2DD4BF]'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {botSettings.autoRead !== false ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="text-sm text-slate-700 dark:text-slate-300">Auto-Reply FAQ CS</span>
                <button
                  onClick={() => onUpdateSettings({ autoReplyFaq: !botSettings.autoReplyFaq })}
                  className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    botSettings.autoReplyFaq
                      ? 'border-[#0F766E]/30 bg-[#0F766E]/5 text-[#0F766E] dark:border-[#2DD4BF]/30 dark:bg-[#14B8A6]/15 dark:text-[#2DD4BF]'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {botSettings.autoReplyFaq ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="text-sm text-slate-700 dark:text-slate-300">Respon Pesan Sendiri</span>
                <button
                  onClick={() =>
                    onUpdateSettings({
                      handleSelfMessages: !(botSettings.handleSelfMessages !== false),
                    })
                  }
                  className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    botSettings.handleSelfMessages !== false
                      ? 'border-[#0F766E]/30 bg-[#0F766E]/5 text-[#0F766E] dark:border-[#2DD4BF]/30 dark:bg-[#14B8A6]/15 dark:text-[#2DD4BF]'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {botSettings.handleSelfMessages !== false ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="text-sm text-slate-700 dark:text-slate-300">Proteksi Anti-Spam</span>
                <button
                  onClick={() => onUpdateSettings({ antiSpam: !botSettings.antiSpam })}
                  className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    botSettings.antiSpam
                      ? 'border-[#0F766E]/30 bg-[#0F766E]/5 text-[#0F766E] dark:border-[#2DD4BF]/30 dark:bg-[#14B8A6]/15 dark:text-[#2DD4BF]'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {botSettings.antiSpam ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-500 dark:text-slate-400">EXIF Stiker Default</span>
                <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                  {botSettings.stickerPackname || 'Sticker By'} •{' '}
                  {botSettings.stickerAuthor || 'Neara Bot'}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center justify-between text-sm font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:text-[#0D5E58] pt-3 border-t border-slate-100 dark:border-slate-800 cursor-pointer"
          >
            <span>Buka pengaturan bot lengkap real-time</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>

        {/* Right: Quick Launchers & Recent Logs */}
        <section className="lg:col-span-7 bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col gap-6">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Uji Cepat Perintah Bot</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">Prefix aktif: {botSettings.prefix}</span>
            </div>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {quickCommands.map((item) => {
                const resolvedCmd = item.cmd.replace(/^\./, botSettings.prefix);
                return (
                  <button
                    key={item.cmd}
                    onClick={() => onQuickCommand(resolvedCmd)}
                    className="text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#0F766E] dark:hover:border-[#2DD4BF] hover:bg-[#0F766E]/[0.03] dark:hover:bg-[#14B8A6]/10 transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{item.label}</p>
                    <p className="mt-0.5 font-mono text-xs text-[#0F766E] dark:text-[#2DD4BF] truncate">{resolvedCmd}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex-1">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Aktivitas Mesin Bot Terbaru</h3>
              <button
                onClick={() => onNavigate('plugins')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <Puzzle className="w-3.5 h-3.5" />
                Lihat {summary.totalPlugins} Plugin
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
              {data.logs.slice(0, 8).map((log) => (
                <div key={log.id} className="py-2 flex items-start justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <span className="font-mono text-slate-500 dark:text-slate-400 mr-2">{log.scope}</span>
                    <span className="text-slate-700 dark:text-slate-300 break-words">{log.message}</span>
                  </div>
                  <span className="text-slate-400 dark:text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                    {formatShortTime(log.timestamp)}
                  </span>
                </div>
              ))}
              {data.logs.length === 0 && (
                <p className="py-6 text-xs text-slate-500 dark:text-slate-400">Belum ada aktivitas perintah tercatat.</p>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
