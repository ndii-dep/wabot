import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, Sun, Moon, Save, RefreshCw, Sparkles, Send } from 'lucide-react';
import type { AiSettings, BotState } from '../types';

const PERSONA_PRESETS: Array<{
  key: AiSettings['personaPreset'];
  label: string;
  instruction: string;
}> = [
  {
    key: 'friendly',
    label: 'Ramah',
    instruction:
      'Kamu adalah Neara (Neara Bot — Dekat Meski Jauh), asisten WhatsApp ramah berbahasa Indonesia yang ringkas, jelas, dan membantu. Gunakan format WhatsApp yang rapi (*tebal* seperlunya) tanpa markdown berlebihan.',
  },
  {
    key: 'professional',
    label: 'Profesional',
    instruction:
      'Kamu adalah Neara, asisten resmi WhatsApp yang sopan, terstruktur, dan profesional dalam Bahasa Indonesia. Jawab langsung ke inti permasalahan dengan format yang rapi.',
  },
  {
    key: 'concise',
    label: 'Singkat',
    instruction:
      'Kamu adalah Neara, asisten cepat berbahasa Indonesia. Berikan jawaban super singkat, padat, dan langsung bisa dipakai (maksimal 3-5 kalimat).',
  },
];

const MODEL_OPTIONS: Array<{
  value: AiSettings['model'];
  label: string;
  desc: string;
}> = [
  { value: 'gemini-helium', label: 'Gemini Helium (Rekomendasi)', desc: 'Cepat, cerdas, cocok untuk obrolan harian.' },
  { value: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', desc: 'Analisis seimbang untuk pertanyaan lebih detail.' },
  { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', desc: 'Paling ringan & respons instan.' },
];

const DEFAULT_AI: AiSettings = {
  enabled: true,
  displayName: 'Neara',
  model: 'gemini-helium',
  thinkingLevel: 'low',
  personaPreset: 'friendly',
  systemInstruction: PERSONA_PRESETS[0].instruction,
  totalRequests: 0,
  lastUsedAt: null,
  lastModel: 'gemini-helium',
  lastLatencyMs: null,
  lastStatus: 'siap',
  updatedAt: null,
};

interface SettingsViewProps {
  state: BotState;
  darkMode: boolean;
  onToggleDarkMode: (next: boolean) => void;
  onUpdateSettings: (patch: Partial<BotState['botSettings']>) => Promise<void>;
  onRefreshState: () => Promise<void>;
}

export function SettingsView({
  state,
  darkMode,
  onToggleDarkMode,
  onUpdateSettings,
  onRefreshState,
}: SettingsViewProps) {
  const { botSettings } = state;
  const [customPrefix, setCustomPrefix] = useState(botSettings.prefix || '.');
  const [packname, setPackname] = useState(botSettings.stickerPackname || 'Sticker By');
  const [author, setAuthor] = useState(botSettings.stickerAuthor || 'Neara Bot');
  const [welcomeMsg, setWelcomeMsg] = useState(botSettings.welcomeMessage || '');
  const [saving, setSaving] = useState(false);

  const liveAi: AiSettings = { ...DEFAULT_AI, ...(botSettings.ai || {}) };
  const [aiDisplayName, setAiDisplayName] = useState(liveAi.displayName);
  const [aiModel, setAiModel] = useState<AiSettings['model']>(liveAi.model);
  const [aiThinking, setAiThinking] = useState<AiSettings['thinkingLevel']>(liveAi.thinkingLevel);
  const [aiPreset, setAiPreset] = useState<AiSettings['personaPreset']>(liveAi.personaPreset);
  const [aiInstruction, setAiInstruction] = useState(liveAi.systemInstruction);
  const [aiSaving, setAiSaving] = useState(false);
  const [aiTestPrompt, setAiTestPrompt] = useState('Halo, siapa kamu?');
  const [aiTestLoading, setAiTestLoading] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<{
    ok: boolean;
    text: string;
    meta?: string;
  } | null>(null);

  // Sync local inputs whenever WhatsApp changes settings in real time
  useEffect(() => {
    setCustomPrefix(botSettings.prefix || '.');
  }, [botSettings.prefix]);

  useEffect(() => {
    setPackname(botSettings.stickerPackname || 'Sticker By');
    setAuthor(botSettings.stickerAuthor || 'Neara Bot');
  }, [botSettings.stickerPackname, botSettings.stickerAuthor]);

  useEffect(() => {
    setWelcomeMsg(botSettings.welcomeMessage || '');
  }, [botSettings.welcomeMessage]);

  useEffect(() => {
    if (!botSettings.ai) return;
    setAiDisplayName(botSettings.ai.displayName || 'Neara');
    setAiModel(botSettings.ai.model || 'gemini-helium');
    setAiThinking(botSettings.ai.thinkingLevel || 'low');
    setAiPreset(botSettings.ai.personaPreset || 'friendly');
    setAiInstruction(botSettings.ai.systemInstruction || PERSONA_PRESETS[0].instruction);
  }, [
    botSettings.ai?.displayName,
    botSettings.ai?.model,
    botSettings.ai?.thinkingLevel,
    botSettings.ai?.personaPreset,
    botSettings.ai?.systemInstruction,
  ]);

  const handleSavePrefix = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customPrefix.trim().slice(0, 2);
    if (!cleaned) return;
    setSaving(true);
    try {
      await onUpdateSettings({ prefix: cleaned });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveExif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!packname.trim() || !author.trim()) return;
    setSaving(true);
    try {
      await onUpdateSettings({
        stickerPackname: packname.trim(),
        stickerAuthor: author.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWelcome = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateSettings({ welcomeMessage: welcomeMsg.trim() });
    } finally {
      setSaving(false);
    }
  };

  const handleSelectPersona = (preset: (typeof PERSONA_PRESETS)[number]) => {
    setAiPreset(preset.key);
    setAiInstruction(preset.instruction.replace(/Neara(?!\sBot)/, aiDisplayName.trim() || 'Neara'));
  };

  const handleSaveAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiSaving(true);
    try {
      const nextThinking =
        aiThinking === 'minimal' && aiModel === 'gemini-4-hydrogen' ? 'low' : aiThinking;
      await onUpdateSettings({
        ai: {
          ...liveAi,
          displayName: aiDisplayName.trim() || 'Neara',
          model: aiModel,
          thinkingLevel: nextThinking,
          personaPreset: aiPreset,
          systemInstruction: aiInstruction.trim() || PERSONA_PRESETS[0].instruction,
        },
      });
    } finally {
      setAiSaving(false);
    }
  };

  const handleTestAi = async () => {
    const prompt = aiTestPrompt.trim();
    if (!prompt) return;
    setAiTestLoading(true);
    setAiTestResult(null);
    try {
      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiTestResult({ ok: false, text: data.error || 'Gagal menguji Neara AI.' });
      } else {
        setAiTestResult({
          ok: true,
          text: data.reply,
          meta: `${data.displayName} · ${data.model} · ${data.latencyMs} ms`,
        });
      }
      await onRefreshState();
    } catch (err) {
      setAiTestResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Koneksi ke server gagal.',
      });
    } finally {
      setAiTestLoading(false);
    }
  };

  const formatShortTime = (iso: string | null) => {
    if (!iso) return 'Belum pernah';
    try {
      return new Date(iso).toLocaleString('id-ID', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const toggleRows: Array<{
    key: 'autoRead' | 'autoReplyFaq' | 'handleSelfMessages' | 'antiSpam';
    title: string;
    desc: string;
    waCmd: string;
    active: boolean;
  }> = [
    {
      key: 'autoRead',
      title: 'Auto-Read Pesan Masuk',
      desc: 'Centang biru otomatis setiap ada pesan baru yang diterima bot.',
      waCmd: `${botSettings.prefix}autoread on|off`,
      active: botSettings.autoRead !== false,
    },
    {
      key: 'autoReplyFaq',
      title: 'Auto-Reply FAQ CS',
      desc: 'Menjawab otomatis pertanyaan umum pelanggan tanpa prefix command.',
      waCmd: `${botSettings.prefix}autoreply on|off`,
      active: botSettings.autoReplyFaq !== false,
    },
    {
      key: 'handleSelfMessages',
      title: 'Respon Pesan Sendiri (fromMe)',
      desc: 'Izinkan bot mengeksekusi command saat diketik langsung dari akun bot.',
      waCmd: `${botSettings.prefix}handleself on|off`,
      active: botSettings.handleSelfMessages !== false,
    },
    {
      key: 'antiSpam',
      title: 'Proteksi Anti-Spam',
      desc: 'Batasi kecepatan perintah beruntun dari pengguna biasa (owner dikecualikan).',
      waCmd: 'Terhubung real-time',
      active: botSettings.antiSpam !== false,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#0F766E]/10 dark:bg-[#14B8A6]/15 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Pengaturan Bot Real-Time
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Perubahan di sini langsung berlaku di WhatsApp, dan perubahan lewat command WA otomatis tersinkron ke dashboard setiap beberapa detik.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefreshState}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Sinkron Sekarang
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Mode, Prefix, Automation Toggles */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Kontrol Utama &amp; Otomatisasi
            </h2>

            {/* Mode Bot */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Mode Bot</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Public (semua pengguna) atau Self (khusus owner). WA:{' '}
                  <span className="font-mono">{botSettings.prefix}botmode</span>
                </p>
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(['public', 'self'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdateSettings({ mode: m })}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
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

            {/* Prefix */}
            <form
              onSubmit={handleSavePrefix}
              className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800"
            >
              <div>
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Prefix Perintah
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pilih cepat atau isi 1–2 karakter. WA:{' '}
                  <span className="font-mono">{botSettings.prefix}setprefix</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {['.', '!', '/', '#'].map((p) => (
                    <button
                      key={p}
                      type="button"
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
                <input
                  type="text"
                  maxLength={2}
                  value={customPrefix}
                  onChange={(e) => setCustomPrefix(e.target.value)}
                  className="w-14 px-2 py-1.5 text-center text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0F766E]"
                  aria-label="Prefix kustom"
                />
                <button
                  type="submit"
                  disabled={saving || !customPrefix.trim()}
                  className="px-3 py-1.5 text-xs font-medium bg-[#0F766E] text-white rounded-lg hover:bg-[#0D5E58] disabled:opacity-50 cursor-pointer"
                >
                  Simpan
                </button>
              </div>
            </form>

            {/* Real-time Feature Toggles */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {toggleRows.map((row) => (
                <div key={row.key} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {row.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {row.desc} <span className="font-mono opacity-80">({row.waCmd})</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ [row.key]: !row.active })}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      row.active
                        ? 'border-[#0F766E]/35 bg-[#0F766E]/10 text-[#0F766E] dark:border-[#2DD4BF]/35 dark:bg-[#14B8A6]/15 dark:text-[#2DD4BF]'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {row.active ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Group Welcome Message */}
          <form
            onSubmit={handleSaveWelcome}
            className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3"
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Pesan Sambutan Grup (Welcome)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Gunakan placeholder <span className="font-mono">{'{user}'}</span> dan{' '}
                <span className="font-mono">{'{group}'}</span> jika diperlukan.
              </p>
            </div>
            <textarea
              rows={3}
              value={welcomeMsg}
              onChange={(e) => setWelcomeMsg(e.target.value)}
              placeholder="Selamat datang {user} di {group}!"
              className="w-full p-3 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0F766E]"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F766E] text-white rounded-lg hover:bg-[#0D5E58] disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan Pesan Welcome
              </button>
            </div>
          </form>

          {/* Neara AI Settings (Powered by Gemini under Neara identity) */}
          <form
            onSubmit={handleSaveAi}
            className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#0F766E]/10 dark:bg-[#14B8A6]/15 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Pengaturan {liveAi.displayName || 'Neara'} AI
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Menggunakan mesin Gemini server-side dengan identitas resmi{' '}
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {liveAi.displayName || 'Neara'}
                    </span>
                    . WA: <span className="font-mono">{botSettings.prefix}ai</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ai: { ...liveAi, enabled: !liveAi.enabled },
                  })
                }
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  liveAi.enabled
                    ? 'border-[#0F766E]/35 bg-[#0F766E]/10 text-[#0F766E] dark:border-[#2DD4BF]/35 dark:bg-[#14B8A6]/15 dark:text-[#2DD4BF]'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                }`}
              >
                {liveAi.enabled ? 'Aktif' : 'Nonaktif'}
              </button>
            </div>

            {/* Live AI Status Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Status Server</p>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {state.summary.aiConfigured ? 'Siap' : 'Perlu Kunci'}
                </p>
              </div>
              <div className="px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Total Tanya</p>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                  {liveAi.totalRequests || 0} kali
                </p>
              </div>
              <div className="px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Respons Terakhir</p>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                  {liveAi.lastLatencyMs != null ? `${liveAi.lastLatencyMs} ms` : '-'}
                </p>
              </div>
              <div className="px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Update Terakhir</p>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                  {formatShortTime(liveAi.updatedAt || liveAi.lastUsedAt)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Nama Identitas AI
                </label>
                <input
                  value={aiDisplayName}
                  onChange={(e) => setAiDisplayName(e.target.value)}
                  maxLength={32}
                  placeholder="Neara"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Model Gemini
                </label>
                <select
                  value={aiModel}
                  onChange={(e) => {
                    const next = e.target.value as AiSettings['model'];
                    setAiModel(next);
                    if (next === 'gemini-4-hydrogen' && aiThinking === 'minimal') {
                      setAiThinking('low');
                    }
                  }}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0F766E]"
                >
                  {MODEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {MODEL_OPTIONS.find((o) => o.value === aiModel)?.desc}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Kedalaman Berpikir (Thinking Level)
                </label>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {(['minimal', 'low', 'medium', 'high'] as const).map((lvl) => {
                    const disabled = lvl === 'minimal' && aiModel === 'gemini-4-hydrogen';
                    return (
                      <button
                        key={lvl}
                        type="button"
                        disabled={disabled}
                        onClick={() => setAiThinking(lvl)}
                        className={`flex-1 px-2 py-1.5 text-[11px] font-medium capitalize rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          aiThinking === lvl
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Gaya Bicara Neara
                </label>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {PERSONA_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => handleSelectPersona(preset)}
                      className={`flex-1 px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                        aiPreset === preset.key
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Instruksi Persona (mengatasnamakan {aiDisplayName.trim() || 'Neara'})
              </label>
              <textarea
                rows={3}
                value={aiInstruction}
                onChange={(e) => {
                  setAiInstruction(e.target.value);
                  setAiPreset('custom');
                }}
                className="w-full p-3 text-xs leading-relaxed bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={aiSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F766E] text-white rounded-lg hover:bg-[#0D5E58] disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {aiSaving ? 'Menyimpan...' : `Simpan Pengaturan ${aiDisplayName.trim() || 'Neara'} AI`}
              </button>
            </div>

            {/* Quick Live AI Test */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Uji Cepat {liveAi.displayName || 'Neara'} AI
              </p>
              <div className="flex gap-2">
                <input
                  value={aiTestPrompt}
                  onChange={(e) => setAiTestPrompt(e.target.value)}
                  placeholder="Tulis pertanyaan uji..."
                  className="flex-1 px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0F766E]"
                />
                <button
                  type="button"
                  onClick={handleTestAi}
                  disabled={aiTestLoading || !aiTestPrompt.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#0F766E]/35 dark:border-[#2DD4BF]/35 bg-[#0F766E]/10 dark:bg-[#14B8A6]/15 text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#0F766E]/15 dark:hover:bg-[#14B8A6]/25 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {aiTestLoading ? 'Menguji...' : 'Uji'}
                </button>
              </div>
              {aiTestResult && (
                <div
                  className={`p-3 rounded-lg border text-xs leading-relaxed whitespace-pre-wrap ${
                    aiTestResult.ok
                      ? 'bg-[#F3FAF8] dark:bg-[#0B1114] border-[#0F766E]/25 dark:border-[#2DD4BF]/25 text-slate-800 dark:text-slate-200'
                      : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {aiTestResult.text}
                  {aiTestResult.meta && (
                    <p className="mt-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-800 text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                      {aiTestResult.meta}
                    </p>
                  )}
                </div>
              )}
            </div>
          </form>
        </div>

        {/* Right Column: Theme & Sticker EXIF */}
        <div className="lg:col-span-5 space-y-6">
          {/* Theme Mode Card */}
          <section className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Tema Dashboard
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tersimpan otomatis di browser Anda.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onToggleDarkMode(false)}
                className={`flex items-center justify-center gap-2 px-4 py-3 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                  !darkMode
                    ? 'border-[#0F766E] bg-[#0F766E]/8 text-[#0F766E]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Sun className="w-4 h-4" />
                Mode Terang
              </button>
              <button
                type="button"
                onClick={() => onToggleDarkMode(true)}
                className={`flex items-center justify-center gap-2 px-4 py-3 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                  darkMode
                    ? 'border-[#14B8A6] bg-[#14B8A6]/15 text-[#2DD4BF]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Moon className="w-4 h-4" />
                Mode Gelap
              </button>
            </div>
          </section>

          {/* Sticker EXIF Card */}
          <form
            onSubmit={handleSaveExif}
            className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Watermark EXIF Stiker Default
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Berlaku untuk <span className="font-mono">.sticker</span>,{' '}
                <span className="font-mono">.brat</span>, dan{' '}
                <span className="font-mono">.bratvid</span>. WA:{' '}
                <span className="font-mono">{botSettings.prefix}setexif</span>
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Packname (kiri)
              </label>
              <input
                required
                value={packname}
                onChange={(e) => setPackname(e.target.value)}
                placeholder="Sticker By"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Author (kanan)
              </label>
              <input
                required
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Neara Bot"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Pratinjau WA</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                {packname || 'Sticker By'} • {author || 'Neara Bot'}
              </span>
            </div>

            <button
              type="submit"
              disabled={saving || !packname.trim() || !author.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F766E] text-white rounded-lg hover:bg-[#0D5E58] disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan EXIF Stiker
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
