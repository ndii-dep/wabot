import React from 'react';

export function formatRupiah(amount: number): string {
  if (!Number.isFinite(Number(amount))) return 'Rp0';
  return 'Rp' + Math.round(Number(amount)).toLocaleString('id-ID');
}

export function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

/**
 * Safe WhatsApp message renderer supporting:
 * - fenced code blocks (```lang ... ```)
 * - divider lines (────────)
 * - inline *bold*, _italic_, and `code`
 * Never uses dangerouslySetInnerHTML.
 */
export function renderWhatsAppText(text: string): React.ReactNode {
  const source = String(text || '');
  const segments = source.split(/(```[\s\S]*?```)/g);

  return segments.map((seg, segIdx) => {
    if (seg.startsWith('```') && seg.endsWith('```')) {
      const inner = seg.slice(3, -3);
      const newlineIdx = inner.indexOf('\n');
      const hasLang = newlineIdx !== -1 && /^[a-zA-Z0-9_-]+$/.test(inner.slice(0, newlineIdx).trim());
      const lang = hasLang ? inner.slice(0, newlineIdx).trim() : '';
      const code = hasLang ? inner.slice(newlineIdx + 1) : inner.replace(/^\n/, '');
      return (
        <div
          key={`code-${segIdx}`}
          className="my-2.5 rounded-lg overflow-hidden border border-slate-700/80 bg-[#0F172A]"
        >
          {lang && (
            <div className="px-3 py-1 border-b border-slate-700/70 text-[10px] font-mono text-slate-400">
              {lang}
            </div>
          )}
          <pre className="p-3 overflow-x-auto font-mono text-[11.5px] leading-relaxed text-slate-100">
            <code>{code}</code>
          </pre>
        </div>
      );
    }

    const lines = seg.split('\n');
    return (
      <React.Fragment key={`txt-${segIdx}`}>
        {lines.map((line, lineIdx) => {
          if (/^[─━—╌-]{8,}$/.test(line.trim())) {
            return (
              <div
                key={lineIdx}
                className="my-2 border-t border-slate-200/90 dark:border-slate-700/80"
                role="separator"
              />
            );
          }
          return (
            <React.Fragment key={lineIdx}>
              {renderInlineTokens(line)}
              {lineIdx < lines.length - 1 ? <br /> : null}
            </React.Fragment>
          );
        })}
      </React.Fragment>
    );
  });
}

function renderInlineTokens(line: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const regex = /(\*[^*\n]+\*|`[^`\n]+`|_[^_\n]+_)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <strong key={partIdx++} className="font-semibold text-[#0F172A] dark:text-slate-100">
          {token.slice(1, -1)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={partIdx++}
          className="font-mono text-[11.5px] bg-[#EBF2EF] dark:bg-[#14B8A6]/15 text-[#0F766E] dark:text-[#2DD4BF] px-1.5 py-0.5 rounded"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('_') && token.endsWith('_')) {
      nodes.push(
        <em key={partIdx++} className="italic text-[#475569] dark:text-slate-400">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes;
}
