import { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  Smartphone,
  Terminal,
  ShoppingBag,
  Puzzle,
  Users,
  FolderCode,
  SlidersHorizontal,
  Sun,
  Moon,
  Menu,
  X,
  Download,
} from 'lucide-react';
import type { BotState, NavSection } from './types';
import { OverviewView } from './components/OverviewView';
import { WhatsAppPanelView } from './components/WhatsAppPanelView';
import { TerminalView, type ChatMessage } from './components/TerminalView';
import { BusinessView } from './components/BusinessView';
import { PluginsView } from './components/PluginsView';
import { AccessView } from './components/AccessView';
import { SettingsView } from './components/SettingsView';
import { FilesView } from './components/FilesView';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'whatsapp', label: 'Panel WhatsApp', icon: Smartphone },
  { id: 'terminal', label: 'Terminal Bot', icon: Terminal },
  { id: 'business', label: 'Bisnis & Toko', icon: ShoppingBag },
  { id: 'plugins', label: 'Manajemen Plugin', icon: Puzzle },
  { id: 'access', label: 'Owner & Akses', icon: Users },
  { id: 'settings', label: 'Pengaturan Bot', icon: SlidersHorizontal },
  { id: 'files', label: 'File & Editor', icon: FolderCode },
];

export default function App() {
  const [state, setState] = useState<BotState | null>(null);
  const [section, setSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('neara-theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem('neara-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const showNotice = useCallback((kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  }, []);

  const loadState = useCallback(async (silent = false) => {
    try {
      const res = await fetch('/api/state');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal memuat state bot.');
      setState(json);
    } catch (err) {
      if (!silent) {
        showNotice('err', err instanceof Error ? err.message : 'Gagal terhubung ke server bot.');
      }
    }
  }, [showNotice]);

  useEffect(() => {
    loadState(false);
    // Real-time bidirectional sync: reflects WhatsApp setting/order changes inside dashboard
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadState(true);
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [loadState]);

  const sendCommand = async (payload: {
    message: string;
    senderNumber: string;
    senderName: string;
    isGroup: boolean;
    isGroupAdmin: boolean;
  }) => {
    const timeLabel = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    setMessages((prev) => [
      ...prev,
      {
        id: `out-${Date.now()}`,
        direction: 'out',
        senderLabel: payload.senderName || payload.senderNumber,
        text: payload.message,
        timestamp: timeLabel,
      },
    ]);
    setSending(true);
    const startedAt = Date.now();
    try {
      const res = await fetch('/api/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal mengeksekusi command.');

      // Keep the typing indicator visible briefly for realistic pacing on instant local responses
      const minTypingMs = Math.min(720, Math.max(460, Math.round(String(json.result?.reply || '').length * 1.1)));
      const elapsed = Date.now() - startedAt;
      if (elapsed < minTypingMs) {
        await new Promise((resolve) => setTimeout(resolve, minTypingMs - elapsed));
      }

      if (json.state) setState(json.state);

      const botReply =
        json.result?.reply ||
        'Pesan diterima (tidak ada command atau keyword FAQ yang cocok).';
      const metaParts: string[] = [];
      if (json.result?.plugin) metaParts.push(`plugin: ${json.result.plugin}`);
      if (json.result?.meta?.role) metaParts.push(`role: ${json.result.meta.role}`);
      if (json.result?.meta?.blocked) metaParts.push(`blocked: ${json.result.meta.blocked}`);
      if (json.result?.meta?.action) metaParts.push(`action: ${json.result.meta.action}`);

      setMessages((prev) => [
        ...prev,
        {
          id: `in-${Date.now()}`,
          direction: 'in',
          senderLabel: 'Neara Bot',
          text: botReply,
          media: json.result?.media || null,
          contacts: json.result?.contacts || null,
          buttons: Array.isArray(json.result?.buttons) ? json.result.buttons : null,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          meta: metaParts.join(' · ') || undefined,
        },
      ]);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menjalankan command.');
    } finally {
      setSending(false);
    }
  };

  const handleQuickCommand = async (cmd: string) => {
    if (!state) return;
    setSection('terminal');
    await sendCommand({
      message: cmd,
      senderNumber: state.identity.owner.number,
      senderName: state.identity.owner.name,
      isGroup: false,
      isGroupAdmin: true,
    });
  };

  const handleUpdateSettings = async (patch: Partial<BotState['botSettings']>) => {
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const json = await res.json();
    if (!res.ok) {
      showNotice('err', json.error || 'Gagal memperbarui pengaturan.');
      return;
    }
    setState(json.state);
    showNotice('ok', 'Pengaturan bot diperbarui.');
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === section) || NAV_ITEMS[0];

  if (!state) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] dark:bg-[#0B1114] px-6">
        <p className="text-sm text-slate-600 dark:text-slate-400">Memuat mesin Neara Bot...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8F7] dark:bg-[#0B1114] text-[#11181C] dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white dark:bg-[#11191D] border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800">
          <p className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">
            {state.identity.botName}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{state.identity.tagline}</p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0F766E]/8 dark:bg-[#14B8A6]/15 text-[#0F766E] dark:text-[#2DD4BF]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <p className="font-medium text-slate-800 dark:text-slate-200">{state.identity.owner.name}</p>
          <p className="font-mono tabular-nums mt-0.5">{state.identity.owner.number}</p>
          <p className="mt-0.5">{state.identity.owner.role}</p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 bg-white dark:bg-[#11191D] h-full border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="font-semibold text-slate-900 dark:text-white">{state.identity.botName}</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active
                        ? 'bg-[#0F766E]/8 dark:bg-[#14B8A6]/15 text-[#0F766E] dark:text-[#2DD4BF]'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-white dark:bg-[#11191D] border-b border-slate-200 dark:border-slate-800 px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Buka navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">Neara Bot</span>
              <span className="text-slate-300 dark:text-slate-600">/</span>
              <span className="font-semibold text-slate-900 dark:text-white truncate">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title={darkMode ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
            >
              {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{darkMode ? 'Terang' : 'Gelap'}</span>
            </button>
            <a
              href="/api/export"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Bot (.zip)
            </a>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1320px] w-full mx-auto">
          {notice && (
            <div
              className={`mb-5 px-4 py-2.5 text-xs font-medium rounded-lg border ${
                notice.kind === 'ok'
                  ? 'bg-[#E6F4F1] dark:bg-[#14B8A6]/15 border-[#0F766E]/25 dark:border-[#2DD4BF]/30 text-[#0F766E] dark:text-[#2DD4BF]'
                  : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
              }`}
            >
              {notice.text}
            </div>
          )}

          {section === 'overview' && (
            <OverviewView
              state={state}
              onNavigate={setSection}
              onQuickCommand={handleQuickCommand}
              onUpdateSettings={handleUpdateSettings}
            />
          )}

          {section === 'whatsapp' && (
            <WhatsAppPanelView
              ownerNumber={state.identity.owner.number}
              ownerName={state.identity.owner.name}
            />
          )}

          {section === 'terminal' && (
            <TerminalView
              state={state}
              messages={messages}
              onSend={sendCommand}
              onClear={() => setMessages([])}
              sending={sending}
            />
          )}

          {section === 'business' && (
            <BusinessView
              state={state}
              onAddProduct={async (payload) => {
                const res = await fetch('/api/products', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload),
                });
                const json = await res.json();
                if (!res.ok) {
                  showNotice('err', json.error || 'Gagal menambah produk.');
                  return;
                }
                setState(json.state);
                showNotice('ok', `Produk "${payload.id}" tersimpan.`);
              }}
              onDeleteProduct={async (id) => {
                const res = await fetch(`/api/products/${encodeURIComponent(id)}`, {
                  method: 'DELETE',
                });
                const json = await res.json();
                if (!res.ok) {
                  showNotice('err', json.error || 'Gagal menghapus produk.');
                  return;
                }
                setState(json.state);
                showNotice('ok', `Produk "${id}" dihapus.`);
              }}
              onUpdateStock={async (id, stock) => {
                const res = await fetch(`/api/products/${encodeURIComponent(id)}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ stock }),
                });
                const json = await res.json();
                if (res.ok && json.state) setState(json.state);
              }}
              onConfirmOrder={async (orderId, reference) => {
                const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/confirm`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ reference }),
                });
                const json = await res.json();
                if (!res.ok) {
                  showNotice('err', json.error || 'Gagal memverifikasi pembayaran.');
                  return;
                }
                setState(json.state);
                showNotice('ok', `Pembayaran pesanan ${orderId} diverifikasi.`);
              }}
              onUpdateOrderStatus={async (orderId, status) => {
                const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ status }),
                });
                const json = await res.json();
                if (res.ok && json.state) {
                  setState(json.state);
                  showNotice('ok', `Status pesanan ${orderId} diubah ke ${status}.`);
                }
              }}
              onAddQris={async (payload) => {
                const res = await fetch('/api/qris', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload),
                });
                const json = await res.json();
                if (!res.ok) {
                  showNotice('err', json.error || 'Gagal menambahkan QRIS.');
                  return;
                }
                setState(json.state);
                showNotice('ok', `QRIS "${payload.name}" ditambahkan.`);
              }}
              onSetPrimaryQris={async (id) => {
                const res = await fetch(`/api/qris/${encodeURIComponent(id)}/primary`, {
                  method: 'POST',
                });
                const json = await res.json();
                if (!res.ok) {
                  showNotice('err', json.error || 'Gagal mengatur QRIS utama.');
                  return;
                }
                setState(json.state);
                showNotice('ok', `QRIS utama diperbarui ke "${json.qris?.name || id}".`);
              }}
              onDeleteQris={async (id) => {
                const res = await fetch(`/api/qris/${encodeURIComponent(id)}`, {
                  method: 'DELETE',
                });
                const json = await res.json();
                if (!res.ok) {
                  showNotice('err', json.error || 'Gagal menghapus QRIS.');
                  return;
                }
                setState(json.state);
                showNotice('ok', `QRIS "${json.removed?.name || id}" dihapus.`);
              }}
            />
          )}

          {section === 'plugins' && (
            <PluginsView
              state={state}
              onTogglePlugin={async (name, enabled) => {
                const res = await fetch(`/api/plugins/${encodeURIComponent(name)}/toggle`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ enabled }),
                });
                const json = await res.json();
                if (!res.ok) {
                  showNotice('err', json.error || 'Gagal mengubah status plugin.');
                  return;
                }
                setState(json.state);
                showNotice('ok', `Plugin "${name}" ${enabled ? 'diaktifkan' : 'dinonaktifkan'}.`);
              }}
              onReloadPlugin={async (name) => {
                const res = await fetch(`/api/plugins/${encodeURIComponent(name)}/reload`, {
                  method: 'POST',
                });
                const json = await res.json();
                if (!res.ok) {
                  showNotice('err', json.error || 'Gagal memuat ulang plugin.');
                  return;
                }
                setState(json.state);
                showNotice('ok', name === 'all' ? 'Seluruh plugin dimuat ulang.' : `Plugin "${name}" dimuat ulang.`);
              }}
              onInstallPlugin={async (category, filename, sourceCode) => {
                const res = await fetch('/api/plugins/install', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ category, filename, sourceCode }),
                });
                const json = await res.json();
                if (!res.ok) {
                  showNotice('err', json.error || 'Gagal memasang plugin.');
                  return;
                }
                setState(json.state);
                showNotice('ok', `Plugin "${json.plugin?.name || filename}" berhasil dipasang.`);
              }}
              onDeletePlugin={async (name) => {
                const res = await fetch(`/api/plugins/${encodeURIComponent(name)}`, {
                  method: 'DELETE',
                });
                const json = await res.json();
                if (!res.ok) {
                  showNotice('err', json.error || 'Gagal menghapus plugin.');
                  return;
                }
                setState(json.state);
                showNotice('ok', `Plugin "${name}" dihapus.`);
              }}
              onFetchSource={async (name) => {
                const res = await fetch(`/api/plugins/${encodeURIComponent(name)}/source`);
                const json = await res.json();
                return json.source || '';
              }}
            />
          )}

          {section === 'access' && (
            <AccessView
              state={state}
              onAddOwner={async (number, name, role) => {
                const res = await fetch('/api/owners', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ number, name, role }),
                });
                const json = await res.json();
                if (!res.ok) {
                  showNotice('err', json.error || 'Gagal menambah owner.');
                  return;
                }
                setState(json.state);
                showNotice('ok', `Owner "${json.owner.name}" ditambahkan.`);
              }}
              onRemoveOwner={async (number) => {
                const res = await fetch(`/api/owners/${encodeURIComponent(number)}`, {
                  method: 'DELETE',
                });
                const json = await res.json();
                if (!res.ok) {
                  showNotice('err', json.error || 'Gagal menghapus owner.');
                  return;
                }
                setState(json.state);
                showNotice('ok', `Owner ${number} dihapus.`);
              }}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              state={state}
              darkMode={darkMode}
              onToggleDarkMode={setDarkMode}
              onUpdateSettings={handleUpdateSettings}
              onRefreshState={() => loadState(false)}
            />
          )}

          {section === 'files' && <FilesView onStateChange={setState} />}
        </main>
      </div>
    </div>
  );
}
