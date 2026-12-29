import React, { useState, useRef, useEffect } from 'react';
import { Send, Trash2, User, Download, FileCode2 } from 'lucide-react';
import type { BotState } from '../types';
import { renderWhatsAppText } from './Formatters';

export interface MediaAttachment {
  type: 'sticker' | 'image' | 'video' | 'document';
  mimeType: string;
  fileName: string;
  size: number;
  dataUrl: string;
}

export interface ChatButtonOption {
  label: string;
  command: string;
}

export interface ContactCardItem {
  displayName: string;
  number: string;
  role: string;
  vcard: string;
}

export interface ContactCardAttachment {
  displayName: string;
  contacts: ContactCardItem[];
}

export interface ChatMessage {
  id: string;
  direction: 'in' | 'out';
  senderLabel: string;
  text: string;
  timestamp: string;
  media?: MediaAttachment | null;
  contacts?: ContactCardAttachment | null;
  buttons?: ChatButtonOption[] | null;
  meta?: string;
}

interface TerminalViewProps {
  state: BotState;
  messages: ChatMessage[];
  onSend: (payload: {
    message: string;
    senderNumber: string;
    senderName: string;
    isGroup: boolean;
    isGroupAdmin: boolean;
  }) => Promise<void>;
  onClear: () => void;
  sending: boolean;
}

export function TerminalView({ state, messages, onSend, onClear, sending }: TerminalViewProps) {
  const prefix = state.botSettings.prefix || '.';
  const [input, setInput] = useState('');
  const [senderKey, setSenderKey] = useState<'owner' | 'admin' | 'premium' | 'user'>('owner');
  const [isGroup, setIsGroup] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const personas = {
    owner: {
      label: `${state.identity.owner.name} · Main Owner`,
      number: state.identity.owner.number,
      name: state.identity.owner.name,
      isGroupAdmin: true,
      auraDot: 'bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.8)]',
    },
    admin: {
      label: 'Nadia Putri · Admin Grup',
      number: '6285711223344',
      name: 'Nadia Putri',
      isGroupAdmin: true,
      auraDot: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]',
    },
    premium: {
      label: 'Raka Pratama · Premium',
      number: '6281234567890',
      name: 'Raka Pratama',
      isGroupAdmin: false,
      auraDot: 'bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.8)]',
    },
    user: {
      label: 'Dina Kartika · Customer',
      number: '6289876543210',
      name: 'Dina Kartika',
      isGroupAdmin: false,
      auraDot: 'bg-slate-300 shadow-[0_0_8px_rgba(226,232,240,0.8)]',
    },
  };

  const activePersona = personas[senderKey];

  const presets = [
    `${prefix}menu`,
    `${prefix}profile`,
    `${prefix}me`,
    `${prefix}ai siapa kamu?`,
    `${prefix}owner`,
    `${prefix}testcard welcome admin`,
    `${prefix}testcard welcome owner`,
    `${prefix}testcard welcome premium`,
    `${prefix}testcard welcome user`,
    `${prefix}testcard bot`,
    `${prefix}self`,
    `${prefix}brat dekat meski jauh`,
    `${prefix}bratvid aku kangen banget`,
    `${prefix}sticker Dekat Meski Jauh`,
    `${prefix}quote`,
    `${prefix}listqris`,
    `${prefix}qris`,
    `${prefix}autoread on`,
    `${prefix}handleself on`,
    `${prefix}shop`,
    `${prefix}buy produk01`,
    `${prefix}getplugin quotes`,
    `${prefix}addproduct produk04|VPS KVM 2GB|45000|12|VPS|Server Linux SSD`,
    `${prefix}order produk01|1|NEARA10`,
    `${prefix}listplugin`,
    `${prefix}stats`,
    `${prefix}calc (25000 * 3) + 15000`,
    `${prefix}game tebakkata`,
    'Halo, bagaimana cara pesan produk?',
  ];

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setInput('');
    await onSend({
      message: trimmed,
      senderNumber: activePersona.number,
      senderName: activePersona.name,
      isGroup,
      isGroupAdmin: activePersona.isGroupAdmin,
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left: Chat Terminal */}
      <section className="lg:col-span-8 bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col h-[calc(100vh-148px)] min-h-[540px] overflow-hidden">
        {/* Terminal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span
                  className={`absolute inline-flex h-full w-full rounded-full ${
                    sending ? 'bg-[#0F766E] dark:bg-[#2DD4BF] animate-presence-ring' : 'bg-emerald-500/70'
                  }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    sending ? 'bg-[#0F766E] dark:bg-[#2DD4BF]' : 'bg-emerald-500'
                  }`}
                />
              </span>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Neara Bot Terminal (Neara.js Live Runner)
              </h2>
            </div>
            <p
              className={`text-xs truncate transition-colors duration-200 ${
                sending
                  ? 'text-[#0F766E] dark:text-[#2DD4BF] font-medium'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {sending
                ? 'Neara Bot sedang mengetik...'
                : `Pengirim aktif: ${activePersona.label} (${activePersona.number}) · ${
                    isGroup ? 'Grup' : 'Chat Pribadi'
                  }`}
            </p>
          </div>
          <button
            onClick={onClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Bersihkan
          </button>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F3F5F4] dark:bg-[#0B1114]">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Mulai uji perintah langsung ke mesin Neara Bot
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md">
                Pilih peran pengirim di panel kanan untuk menguji hak akses Main Owner, Premium, dan
                pelanggan biasa. Semua perubahan tersimpan langsung ke database JSON.
              </p>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${
                msg.direction === 'out' ? 'justify-end animate-msg-out' : 'justify-start animate-msg-in'
              }`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed border shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow duration-200 hover:shadow-[0_3px_10px_rgba(15,23,42,0.07)] dark:hover:shadow-[0_3px_12px_rgba(0,0,0,0.3)] ${
                  msg.direction === 'out'
                    ? 'bg-[#E6F4F1] dark:bg-[#14B8A6]/15 border-[#0F766E]/20 dark:border-[#2DD4BF]/25 text-slate-900 dark:text-slate-100'
                    : 'bg-white dark:bg-[#11191D] border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-4 mb-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-medium">{msg.senderLabel}</span>
                  <span className="tabular-nums">{msg.timestamp}</span>
                </div>
                {msg.media && (msg.media.type === 'sticker' || msg.media.type === 'image') && (
                  <div className="mb-2.5 flex flex-col items-start gap-2">
                    <img
                      src={msg.media.dataUrl}
                      alt={msg.media.fileName}
                      className={
                        msg.media.type === 'sticker'
                          ? 'w-44 h-44 object-contain rounded-lg bg-white border border-slate-200 dark:border-slate-700 p-1'
                          : 'max-w-xs rounded-lg border border-slate-200 dark:border-slate-700'
                      }
                    />
                    <a
                      href={msg.media.dataUrl}
                      download={msg.media.fileName}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF] border border-[#0F766E]/25 dark:border-[#2DD4BF]/30 rounded-md bg-[#F3FAF8] dark:bg-[#14B8A6]/15 hover:bg-[#E6F4F1] dark:hover:bg-[#14B8A6]/25 transition-colors"
                    >
                      <Download className="w-3 h-3" />
                      Unduh {msg.media.fileName} ({(msg.media.size / 1024).toFixed(1)} KB)
                    </a>
                  </div>
                )}

                {msg.media && msg.media.type === 'video' && (
                  <div className="mb-2.5 flex flex-col items-start gap-2">
                    <video
                      src={msg.media.dataUrl}
                      controls
                      playsInline
                      className="w-56 max-w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-black"
                    />
                    <a
                      href={msg.media.dataUrl}
                      download={msg.media.fileName}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF] border border-[#0F766E]/25 dark:border-[#2DD4BF]/30 rounded-md bg-[#F3FAF8] dark:bg-[#14B8A6]/15 hover:bg-[#E6F4F1] dark:hover:bg-[#14B8A6]/25 transition-colors"
                    >
                      <Download className="w-3 h-3" />
                      Unduh {msg.media.fileName} ({(msg.media.size / 1024).toFixed(1)} KB)
                    </a>
                  </div>
                )}

                {msg.media && msg.media.type === 'document' && (
                  <div className="mb-2.5 flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAF9] dark:bg-[#0B1114]">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileCode2 className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {msg.media.fileName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {(msg.media.size / 1024).toFixed(1)} KB
                        </p>
                      </div>
                    </div>
                    <a
                      href={msg.media.dataUrl}
                      download={msg.media.fileName}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF] border border-[#0F766E]/25 dark:border-[#2DD4BF]/30 rounded-md bg-white dark:bg-[#11191D] hover:bg-[#E6F4F1] dark:hover:bg-[#14B8A6]/15 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3 h-3" />
                      Unduh
                    </a>
                  </div>
                )}

                {msg.contacts && msg.contacts.contacts.length > 0 && (
                  <div className="mb-2.5 space-y-2">
                    {msg.contacts.contacts.map((c, idx) => (
                      <div
                        key={`${msg.id}-vcard-${idx}`}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-[#0F766E]/25 dark:border-[#2DD4BF]/30 bg-[#F3FAF8] dark:bg-[#14B8A6]/10"
                      >
                        <div className="w-9 h-9 rounded-full bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                          <User className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {c.displayName}
                          </p>
                          <p className="text-[11px] font-mono text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                            +{c.number}
                          </p>
                          {c.role && (
                            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                              {c.role} · Kartu Kontak WhatsApp (vCard)
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="break-words">{renderWhatsAppText(msg.text)}</div>

                {msg.buttons && msg.buttons.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
                    {msg.buttons.map((btn) => (
                      <button
                        key={`${msg.id}-${btn.command}`}
                        type="button"
                        disabled={sending}
                        onClick={() =>
                          onSend({
                            message: btn.command,
                            senderNumber: activePersona.number,
                            senderName: activePersona.name,
                            isGroup,
                            isGroupAdmin: activePersona.isGroupAdmin,
                          })
                        }
                        className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#0F766E]/30 dark:border-[#2DD4BF]/35 bg-[#F3FAF8] dark:bg-[#14B8A6]/15 text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#E6F4F1] dark:hover:bg-[#14B8A6]/25 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                )}

                {msg.meta && (
                  <p className="mt-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {msg.meta}
                  </p>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex justify-start animate-msg-in" aria-live="polite" aria-label="Neara Bot sedang mengetik">
              <div className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col gap-1.5 min-w-[168px]">
                <span className="text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                  Neara Bot
                </span>
                <div className="flex items-center gap-2.5">
                  <div className="inline-flex items-center gap-1 h-4">
                    <span
                      className="w-2 h-2 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] animate-typing-dot"
                      style={{ animationDelay: '0ms' }}
                    />
                    <span
                      className="w-2 h-2 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] animate-typing-dot"
                      style={{ animationDelay: '160ms' }}
                    />
                    <span
                      className="w-2 h-2 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] animate-typing-dot"
                      style={{ animationDelay: '320ms' }}
                    />
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    sedang mengetik...
                  </span>
                </div>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="p-3.5 bg-white dark:bg-[#11191D] border-t border-slate-200 dark:border-slate-800 flex gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ketik perintah (mis. ${prefix}shop, ${prefix}buy produk01, ${prefix}menu)...`}
            className="flex-1 px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#0D5E58] active:scale-[0.97] disabled:opacity-50 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className={`w-4 h-4 transition-transform duration-150 ${sending ? 'translate-x-0.5 -translate-y-0.5 opacity-80' : ''}`} />
            Kirim
          </button>
        </form>
      </section>

      {/* Right: Sender Role Switcher & Preset Commands */}
      <aside className="lg:col-span-4 space-y-5">
        <section className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <User className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
            Peran Pengirim Uji
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Ubah identitas pengirim untuk menguji validasi permission &amp; proteksi Main Owner.
          </p>
          <div className="mt-3 space-y-2">
            {(Object.keys(personas) as Array<'owner' | 'admin' | 'premium' | 'user'>).map((key) => {
              const p = personas[key];
              const active = senderKey === key;
              return (
                <button
                  key={key}
                  onClick={() => setSenderKey(key)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0F766E] dark:border-[#2DD4BF] bg-[#0F766E]/5 dark:bg-[#14B8A6]/15'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${p.auraDot}`} aria-hidden="true" />
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{p.label}</p>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 pl-[18px] tabular-nums">{p.number}</p>
                </button>
              );
            })}
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs text-slate-600 dark:text-slate-400">Konteks Pesan</span>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setIsGroup(false)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  !isGroup ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Pribadi
              </button>
              <button
                type="button"
                onClick={() => setIsGroup(true)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  isGroup ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Grup
              </button>
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Perintah Contoh</h3>
          <div className="mt-3 space-y-1.5 max-h-[290px] overflow-y-auto pr-1">
            {presets.map((cmd) => (
              <button
                key={cmd}
                onClick={() =>
                  onSend({
                    message: cmd,
                    senderNumber: activePersona.number,
                    senderName: activePersona.name,
                    isGroup,
                    isGroupAdmin: activePersona.isGroupAdmin,
                  })
                }
                disabled={sending}
                className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#0F766E] dark:hover:border-[#2DD4BF] hover:bg-[#0F766E]/[0.03] dark:hover:bg-[#14B8A6]/10 font-mono text-xs text-slate-700 dark:text-slate-300 truncate transition-colors cursor-pointer disabled:opacity-50"
                title={cmd}
              >
                {cmd}
              </button>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}
