import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Download,
  Copy,
  Check,
  FileCode2,
  Save,
  RotateCcw,
  History,
  AlertCircle,
  CheckCircle2,
  Search,
  Undo2,
  RefreshCw,
} from 'lucide-react';
import type { BotState } from '../types';
import { formatShortTime } from './Formatters';

interface FileEntry {
  path: string;
  size: number;
  dir: string;
}

interface BackupEntry {
  id: string;
  createdAt: string;
  size: number;
  note: string;
}

interface FilesViewProps {
  onStateChange?: (state: BotState) => void;
}

export function FilesView({ onStateChange }: FilesViewProps) {
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string>('otak.js');
  const [savedContent, setSavedContent] = useState<string>('');
  const [draft, setDraft] = useState<string>('');
  const [editable, setEditable] = useState<boolean>(true);
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [rollingBack, setRollingBack] = useState<string | null>(null);
  const [filesLoading, setFilesLoading] = useState<boolean>(true);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isDirty = draft !== savedContent;

  const refreshFiles = useCallback(async () => {
    setFilesLoading(true);
    setFilesError(null);
    try {
      const r = await fetch('/api/files');
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Gagal memuat daftar file.');
      if (Array.isArray(d.files)) {
        setFiles(d.files);
      } else {
        setFiles([]);
      }
    } catch (err) {
      setFilesError(err instanceof Error ? err.message : 'Gagal memuat daftar file.');
    } finally {
      setFilesLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshFiles();
  }, [refreshFiles]);

  const loadFile = useCallback(async (filePath: string) => {
    if (!filePath) return;
    setLoading(true);
    setFeedback(null);
    try {
      const r = await fetch(`/api/files/content?path=${encodeURIComponent(filePath)}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Gagal memuat isi file.');
      const text = typeof d.content === 'string' ? d.content : '';
      setSavedContent(text);
      setDraft(text);
      setEditable(d.editable !== false);
      setBackups(Array.isArray(d.backups) ? d.backups : []);
    } catch (err) {
      setSavedContent('');
      setDraft('');
      setEditable(false);
      setBackups([]);
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat isi file.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFile(selected);
  }, [selected, loadFile]);

  const handleSave = useCallback(async () => {
    if (!editable || !isDirty || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const r = await fetch('/api/files/content', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: selected, content: draft }),
      });
      const d = await r.json();
      if (!r.ok) {
        if (d.autoRolledBack) {
          await loadFile(selected);
        }
        throw new Error(d.error || 'Gagal menyimpan perubahan file.');
      }
      setSavedContent(draft);
      setBackups(Array.isArray(d.backups) ? d.backups : []);
      if (d.state && onStateChange) onStateChange(d.state);
      refreshFiles();
      setFeedback({
        type: 'ok',
        text: d.reloadedPlugins
          ? 'Tersimpan, backup dibuat, dan plugin otomatis dimuat ulang.'
          : 'Tersimpan dan versi sebelumnya otomatis dibackup.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan file.',
      });
    } finally {
      setSaving(false);
    }
  }, [editable, isDirty, saving, selected, draft, onStateChange, refreshFiles, loadFile]);

  const handleRollback = async (backupId?: string) => {
    if (!editable || rollingBack) return;
    setRollingBack(backupId || 'latest');
    setFeedback(null);
    try {
      const r = await fetch('/api/files/rollback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: selected, backupId }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Gagal mengembalikan file.');
      setSavedContent(d.content);
      setDraft(d.content);
      setBackups(Array.isArray(d.backups) ? d.backups : []);
      if (d.state && onStateChange) onStateChange(d.state);
      refreshFiles();
      setFeedback({
        type: 'ok',
        text: d.reloadedPlugins
          ? 'File berhasil dikembalikan ke versi sebelumnya & plugin dimuat ulang.'
          : 'File berhasil dikembalikan ke versi sebelumnya.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal melakukan rollback.',
      });
    } finally {
      setRollingBack(null);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(draft).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handleSave();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = draft.slice(0, start) + '  ' + draft.slice(end);
      setDraft(updated);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.path.toLowerCase().includes(q));
  }, [files, search]);

  const { lineCount, byteSizeKb } = useMemo(() => {
    let lines = 1;
    for (let i = 0; i < draft.length; i++) {
      if (draft.charCodeAt(i) === 10) lines++;
    }
    return {
      lineCount: lines,
      byteSizeKb: (draft.length / 1024).toFixed(1),
    };
  }, [draft]);

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            File &amp; Editor Proyek (whatsapp-bot/)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {files.length} file · Auto-backup setiap simpan · Validasi sintaks JS/JSON otomatis
          </p>
        </div>
        <a
          href="/api/export"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#0D5E58] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Unduh Proyek (.zip)
        </a>
      </div>

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-start justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
            feedback.type === 'ok'
              ? 'bg-[#E6F4F1] dark:bg-[#14B8A6]/15 border-[#0F766E]/25 dark:border-[#2DD4BF]/30 text-[#0F766E] dark:text-[#2DD4BF]'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
          }`}
        >
          <span className="inline-flex items-start gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </span>
          {feedback.type === 'err' && backups.length > 0 && (
            <button
              type="button"
              onClick={() => handleRollback()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-white dark:bg-[#11191D] border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Rollback Terakhir
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* File Tree List */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[calc(100vh-240px)] min-h-[500px]">
          <div className="p-3 border-b border-slate-200 dark:border-slate-800">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari file..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-[#0B1114] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredFiles.map((file) => {
              const active = selected === file.path;
              return (
                <button
                  key={file.path}
                  onClick={() => setSelected(file.path)}
                  className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F766E]/8 dark:bg-[#14B8A6]/15 text-[#0F766E] dark:text-[#2DD4BF] font-medium'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span className="font-mono truncate">{file.path}</span>
                  </span>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                    {(file.size / 1024).toFixed(1)}K
                  </span>
                </button>
              );
            })}
            {filesLoading && files.length === 0 && (
              <p className="p-4 text-xs text-center text-slate-400">Memuat daftar file...</p>
            )}
            {filesError && (
              <div className="p-4 text-xs text-center space-y-2">
                <p className="text-red-600 dark:text-red-400">{filesError}</p>
                <button
                  type="button"
                  onClick={refreshFiles}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Muat Ulang
                </button>
              </div>
            )}
            {!filesLoading && !filesError && filteredFiles.length === 0 && (
              <p className="p-4 text-xs text-center text-slate-400">Tidak ada file cocok.</p>
            )}
          </div>
        </aside>

        {/* Editor & History Panel */}
        <section className="lg:col-span-8 xl:col-span-9 bg-white dark:bg-[#11191D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[calc(100vh-240px)] min-h-[500px]">
          {/* Toolbar */}
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                whatsapp-bot/{selected}
              </span>
              {isDirty && (
                <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
                  Belum disimpan
                </span>
              )}
              {!editable && (
                <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                  Hanya baca
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {isDirty && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft(savedContent);
                    setFeedback(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  title="Batalkan perubahan yang belum disimpan"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Batal
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-md cursor-pointer transition-colors ${
                  showHistory
                    ? 'border-[#0F766E] dark:border-[#2DD4BF] text-[#0F766E] dark:text-[#2DD4BF] bg-[#0F766E]/5 dark:bg-[#14B8A6]/15'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Riwayat ({backups.length})
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copied ? 'Disalin' : 'Salin'}
              </button>
              {editable && (
                <button
                  type="button"
                  disabled={!isDirty || saving}
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F766E] text-white rounded-md hover:bg-[#0D5E58] disabled:opacity-45 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              )}
            </div>
          </div>

          {/* Rollback History Drawer */}
          {showHistory && (
            <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B1114] px-4 py-3 max-h-48 overflow-y-auto">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Versi Backup Tersimpan
                </p>
                {backups.length > 0 && (
                  <button
                    type="button"
                    disabled={Boolean(rollingBack)}
                    onClick={() => handleRollback()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Kembalikan Versi Terakhir
                  </button>
                )}
              </div>
              {backups.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada riwayat perubahan untuk file ini. Backup otomatis dibuat saat Anda menekan Simpan.
                </p>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {backups.map((b, idx) => (
                    <div key={b.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="text-slate-800 dark:text-slate-200 font-medium truncate">
                          {idx === 0 ? 'Terbaru · ' : ''}
                          {b.note}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatShortTime(b.createdAt)} · {(b.size / 1024).toFixed(1)} KB
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(rollingBack)}
                        onClick={() => handleRollback(b.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:border-[#0F766E] dark:hover:border-[#2DD4BF] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        {rollingBack === b.id ? 'Memulihkan...' : 'Pulihkan'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Code Editor Surface */}
          {loading ? (
            <div className="flex-1 flex items-center justify-center bg-[#F8FAF9] dark:bg-[#0B1114] text-xs text-slate-500 dark:text-slate-400">
              Memuat isi file...
            </div>
          ) : !editable ? (
            <div className="flex-1 flex items-center justify-center bg-[#F8FAF9] dark:bg-[#0B1114] text-xs text-slate-500 dark:text-slate-400 px-6 text-center">
              File biner atau sesi autentikasi dilindungi dan tidak dapat diedit dari web.
            </div>
          ) : (
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleEditorKeyDown}
              spellCheck={false}
              className="flex-1 w-full p-4 bg-[#F8FAF9] dark:bg-[#0B1114] font-mono text-xs text-slate-800 dark:text-slate-200 leading-relaxed resize-none focus:outline-none tabular-nums"
            />
          )}

          {/* Status Strip */}
          <div className="px-4 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E1518] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              {lineCount} baris · {byteSizeKb} KB
            </span>
            <span>Ctrl+S untuk simpan cepat</span>
          </div>
        </section>
      </div>
    </div>
  );
}
