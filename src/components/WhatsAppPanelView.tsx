import { useEffect, useState, useCallback } from 'react';
import {
  QrCode,
  KeyRound,
  Square,
  RotateCcw,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Smartphone,
} from 'lucide-react';
import type { LogEntry, WhatsAppStatus } from '../types';
import { formatShortTime } from './Formatters';

const STATUS_LABELS: Record<WhatsAppStatus['status'], { label: string; tone: string }> = {
  idle: { label: 'Belum Terhubung', tone: 'text-slate-600 dark:text-slate-400' },
  connecting: { label: 'Menghubungkan...', tone: 'text-amber-700 dark:text-amber-400' },
  qr: { label: 'Menunggu Scan QR', tone: 'text-[#0F766E] dark:text-[#2DD4BF]' },
  pairing: { label: 'Menunggu Kode Pairing', tone: 'text-[#0F766E] dark:text-[#2DD4BF]' },
  open: { label: 'Terhubung ke WhatsApp', tone: 'text-[#0F766E] dark:text-[#2DD4BF]' },
  closed: { label: 'Dihentikan', tone: 'text-slate-600 dark:text-slate-400' },
  logged_out: { label: 'Sesi Keluar (Logged Out)', tone: 'text-red-700 dark:text-red-400' },
  error: { label: 'Gagal Terhubung', tone: 'text-red-700 dark:text-red-400' },
};

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}j ${m}m ${s}d`;
  if (m > 0) return `${m}m ${s}d`;
  return `${s}d`;
}

interface WhatsAppPanelViewProps {
  ownerNumber?: string;
  ownerName?: string;
}

export function WhatsAppPanelView({
  ownerNumber = '6285800650661',
  ownerName = 'Handi',
}: WhatsAppPanelViewProps) {
  const [wa, setWa] = useState<WhatsAppStatus | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [method, setMethod] = useState<'qr' | 'pairing'>('pairing');
  const [pairingInput, setPairingInput] = useState(ownerNumber);
  const [showOwnerQuickConnect, setShowOwnerQuickConnect] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/whatsapp/status');
      const json = await res.json();
      if (!res.ok) return;
      if (json.whatsapp) setWa(json.whatsapp);
      if (Array.isArray(json.logs)) setLogs(json.logs);
    } catch {
      // Ignore transient polling error
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const timer = window.setInterval(fetchStatus, 2500);
    return () => window.clearInterval(timer);
  }, [fetchStatus]);

  const handleStart = async (selectedMethod: 'qr' | 'pairing', overrideNumber?: string) => {
    const targetNumber = (overrideNumber !== undefined ? overrideNumber : pairingInput).trim();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/whatsapp/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: selectedMethod,
          pairingNumber: selectedMethod === 'pairing' ? targetNumber : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Gagal memulai koneksi WhatsApp.');
        return;
      }
      if (json.whatsapp) setWa(json.whatsapp);
      if (Array.isArray(json.logs)) setLogs(json.logs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghubungi server.');
    } finally {
      setBusy(false);
    }
  };

  const handleConnectWithOwner = async () => {
    setMethod('pairing');
    setPairingInput(ownerNumber);
    await handleStart('pairing', ownerNumber);
  };

  const handleStop = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/whatsapp/stop', { method: 'POST' });
      const json = await res.json();
      if (json.whatsapp) setWa(json.whatsapp);
      if (Array.isArray(json.logs)) setLogs(json.logs);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/whatsapp/reset', { method: 'POST' });
      const json = await res.json();
      if (json.whatsapp) setWa(json.whatsapp);
      if (Array.isArray(json.logs)) setLogs(json.logs);
    } finally {
      setBusy(false);
    }
  };

  const copyPairing = async () => {
    if (!wa?.pairingCode) return;
    await navigator.clipboard.writeText(wa.pairingCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const statusInfo = wa ? STATUS_LABELS[wa.status] || STATUS_LABELS.idle : STATUS_LABELS.idle;
  const isRunning = wa ? ['connecting', 'qr', 'pairing', 'open'].includes(wa.status) : false;

  return (
    <div className="space-y-6">
      {/* Top Runtime Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Status Koneksi</p>
          <p className={`mt-2 text-base font-semibold ${statusInfo.tone}`}>{statusInfo.label}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {wa?.hasSavedSession ? 'Sesi tersimpan (creds.json)' : 'Belum ada sesi tersimpan'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Akun Tertaut</p>
          <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white truncate">
            {wa?.connectedUser ? wa.connectedUser.name : '—'}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {wa?.connectedUser?.phone || 'Menunggu login WhatsApp'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Uptime Server</p>
          <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white tabular-nums">
            {wa ? formatUptime(wa.uptimeSec) : '—'}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">{wa?.nodeVersion || 'Node.js'}</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Memori Proses</p>
          <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white tabular-nums">
            {wa ? `${wa.memoryMb} MB` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Entry point: otak.js</p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Native Pairing & Session Control */}
        <section className="lg:col-span-6 bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Panel Koneksi WhatsApp</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Hubungkan Neara Bot langsung dari panel ini tanpa perlu Pterodactyl.
              </p>
            </div>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setMethod('qr')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  method === 'qr' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                QR Code
              </button>
              <button
                type="button"
                onClick={() => setMethod('pairing')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  method === 'pairing' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                Pairing Code
              </button>
            </div>
          </div>

          {(errorMsg || wa?.lastError) && (
            <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-words">{errorMsg || wa?.lastError}</span>
            </div>
          )}

          {/* One-click Connect with Owner Number */}
          {wa?.status !== 'open' && !wa?.pairingCode && showOwnerQuickConnect && (
            <div className="p-4 rounded-xl border border-[#0F766E]/25 dark:border-[#2DD4BF]/30 bg-[#F3FAF8] dark:bg-[#14B8A6]/10 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Connect with Owner Number?
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {ownerName} · <span className="font-mono tabular-nums">{ownerNumber}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConnectWithOwner}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#0D5E58] disabled:opacity-50 transition-colors cursor-pointer"
                  title="Hubungkan langsung dengan nomor owner"
                >
                  <span aria-hidden="true">👍</span>
                  <span>Ya, Hubungkan</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setShowOwnerQuickConnect(false);
                    setPairingInput('');
                    setMethod('qr');
                  }}
                  className="inline-flex items-center justify-center px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
                  title="Gunakan nomor lain atau QR Code"
                >
                  <span aria-hidden="true">❎</span>
                </button>
              </div>
            </div>
          )}

          {/* Connected State */}
          {wa?.status === 'open' && wa.connectedUser && (
            <div className="p-5 rounded-xl border border-[#0F766E]/25 dark:border-[#2DD4BF]/30 bg-[#E6F4F1] dark:bg-[#14B8A6]/15 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-slate-900 dark:text-white">
                  WhatsApp aktif sebagai {wa.connectedUser.name}
                </p>
                <p className="font-mono text-xs text-slate-700 dark:text-slate-300 mt-1 tabular-nums">
                  +{wa.connectedUser.phone}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Semua pesan masuk kini langsung diproses oleh Neara.js &amp; seluruh plugin aktif.
                </p>
              </div>
            </div>
          )}

          {/* QR Code Mode */}
          {wa?.status !== 'open' && method === 'qr' && (
            <div className="flex flex-col items-center justify-center py-6 px-4 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-[#F8FAF9] dark:bg-slate-900/60 text-center min-h-[280px]">
              {wa?.qrDataUrl ? (
                <>
                  <img
                    src={wa.qrDataUrl}
                    alt="QR Code Login WhatsApp"
                    className="w-56 h-56 rounded-lg border border-slate-200 bg-white p-2"
                  />
                  <p className="mt-4 text-xs font-medium text-slate-800">
                    Buka WhatsApp &gt; Perangkat Tautan &gt; Tautkan Perangkat
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    QR diperbarui otomatis oleh Baileys bila kedaluwarsa.
                  </p>
                </>
              ) : (
                <>
                  <Smartphone className="w-10 h-10 text-slate-400" />
                  <p className="mt-3 text-sm font-medium text-slate-800">
                    {wa?.status === 'connecting'
                      ? 'Menyiapkan QR code dari server WhatsApp...'
                      : 'Siap menautkan perangkat WhatsApp'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 max-w-xs">
                    Klik tombol di bawah untuk memulai sesi Baileys dan menampilkan QR code di sini.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleStart('qr')}
                    className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#0D5E58] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <QrCode className="w-4 h-4" />
                    Hubungkan via QR Code
                  </button>
                </>
              )}
            </div>
          )}

          {/* Pairing Code Mode */}
          {wa?.status !== 'open' && method === 'pairing' && (
            <div className="p-5 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-[#F8FAF9] dark:bg-slate-900/60 space-y-4 min-h-[280px] flex flex-col justify-center">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Nomor WhatsApp Bot (format internasional tanpa +)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={pairingInput}
                    onChange={(e) => setPairingInput(e.target.value)}
                    placeholder="6285800650661"
                    className="flex-1 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0F766E]"
                  />
                  <button
                    type="button"
                    disabled={busy || !pairingInput.trim()}
                    onClick={() => handleStart('pairing')}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#0D5E58] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Minta Kode
                  </button>
                </div>
              </div>

              {wa?.pairingCode ? (
                <div className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-700 rounded-lg p-4 text-center">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Kode Pairing untuk {wa.pairingNumber}</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tracking-[0.2em] text-slate-900 dark:text-white">
                    {wa.pairingCode}
                  </p>
                  <button
                    type="button"
                    onClick={copyPairing}
                    className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] border border-[#0F766E]/30 dark:border-[#2DD4BF]/30 rounded-md hover:bg-[#0F766E]/5 cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCode ? 'Disalin' : 'Salin Kode'}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Masukkan nomor bot, klik <strong>Minta Kode</strong>, lalu masukkan kode 8
                  karakter tersebut di <em>WhatsApp &gt; Perangkat Tautan &gt; Tautkan dengan nomor telepon</em>.
                </p>
              )}
            </div>
          )}

          {/* Action Bar */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              {isRunning && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStop}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  Hentikan Bot
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Sesi
              </button>
            </div>

            <button
              type="button"
              onClick={fetchStatus}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Muat Ulang
            </button>
          </div>
        </section>

        {/* Right: Live Console Log */}
        <section className="lg:col-span-6 bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[540px]">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Console Log Panel Neara</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{logs.length} baris</span>
          </div>
          <div className="flex-1 overflow-y-auto p-4 bg-[#0F172A] text-slate-200 font-mono text-xs leading-relaxed space-y-1.5">
            {logs.length === 0 && (
              <p className="text-slate-400">Belum ada log aktivitas tercatat.</p>
            )}
            {logs.map((entry) => {
              const levelTone =
                entry.level === 'error'
                  ? 'text-red-400'
                  : entry.level === 'warn'
                  ? 'text-amber-300'
                  : 'text-emerald-300';
              return (
                <div key={entry.id} className="flex items-start gap-2 break-words">
                  <span className="text-slate-500 shrink-0 tabular-nums">
                    {formatShortTime(entry.timestamp).split(' ').pop()}
                  </span>
                  <span className={`${levelTone} shrink-0`}>[{entry.scope}]</span>
                  <span className="text-slate-100 min-w-0">{entry.message}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
