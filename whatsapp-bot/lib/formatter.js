'use strict';

/**
 * Elevated WhatsApp message formatting helpers — distinctive small-caps typography,
 * clean box-drawing framing, and mobile-friendly rhythm.
 */

const DIVIDER = '━━━━━━━━━━━━━━━━━━━━━━━━';
const THIN_DIVIDER = '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌';
const HEADER_RULE = '━━━━━━━━━━━━━━━━';

const SMALL_CAPS_MAP = {
  a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ',
  j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ',
  s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ',
};

function toSmallCaps(text) {
  return String(text || '')
    .split('')
    .map((ch) => {
      const lower = ch.toLowerCase();
      return SMALL_CAPS_MAP[lower] || ch;
    })
    .join('');
}

function formatRupiah(amount) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return 'Rp0';
  return 'Rp' + Math.round(numeric).toLocaleString('id-ID');
}

function formatCurrentWib(timezone = 'Asia/Jakarta') {
  try {
    const now = new Date();
    const datePart = now.toLocaleDateString('id-ID', {
      timeZone: timezone,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const timePart = now.toLocaleTimeString('id-ID', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
    });
    return `${datePart} · ${timePart} WIB`;
  } catch {
    return new Date().toISOString();
  }
}

function formatDateTime(isoString, timezone = 'Asia/Jakarta') {
  try {
    const date = isoString ? new Date(isoString) : new Date();
    return date.toLocaleString('id-ID', {
      timeZone: timezone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(isoString || new Date().toISOString());
  }
}

function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts = [];
  if (days > 0) parts.push(`${days}h`);
  if (hours > 0) parts.push(`${hours}j`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds}d`);
  return parts.join(' ');
}

function kvLines(pairs) {
  return pairs
    .filter((entry) => entry && entry[1] !== undefined && entry[1] !== null && entry[1] !== '')
    .map(([label, value]) => `│ ▸ ${toSmallCaps(label)} : ${value}`);
}

function codeBlock(code, lang = '') {
  return '```' + lang + '\n' + String(code || '').trimEnd() + '\n```';
}

function formatProductCard(product) {
  const stockLabel = product.stock > 0 ? `${product.stock} tersedia` : 'Habis';
  const discountText =
    product.discountPercent && product.discountPercent > 0
      ? `  (Diskon ${product.discountPercent}%)`
      : '';
  const finalPrice =
    product.discountPercent && product.discountPercent > 0
      ? Math.round(product.price * (1 - product.discountPercent / 100))
      : product.price;

  const lines = [
    `◈ *${product.name}*${discountText}`,
    ...kvLines([
      ['ID', `\`${product.id}\``],
      ['Kategori', product.category || 'Umum'],
      [
        'Harga',
        `*${formatRupiah(finalPrice)}*${
          product.discountPercent > 0 ? `  _${formatRupiah(product.price)}_` : ''
        }`,
      ],
      ['Stok', stockLabel],
    ]),
  ];

  if (product.description) {
    lines.push(`╰ _${product.description}_`);
  }
  return lines.join('\n');
}

function formatOrderSummary(order) {
  return [
    '╭─ ◈ *ʀɪɴɢᴋᴀꜱᴀɴ ᴘᴇꜱᴀɴᴀɴ*',
    ...kvLines([
      ['No. Pesanan', `*${order.id}*`],
      ['Produk', `${order.productName} (\`${order.productId}\`)`],
      ['Jumlah', `${order.quantity} unit`],
      [
        'Total',
        `*${formatRupiah(order.finalAmount)}*${
          order.voucherCode ? `  (Voucher: \`${order.voucherCode}\`)` : ''
        }`,
      ],
      ['Pembeli', `${order.customerName || order.customerNumber} (${order.customerNumber})`],
      ['Status Order', order.status],
      ['Pembayaran', order.paymentStatus],
      ['Waktu', formatDateTime(order.createdAt)],
    ]),
    '╰────────────────────',
  ].join('\n');
}

function section(title, lines, footer = 'Neara Bot · Dekat Meski Jauh') {
  const body = Array.isArray(lines)
    ? lines.filter((line) => line !== null && line !== undefined).join('\n')
    : String(lines || '');
  const parts = [
    `╭─── ◈ *${title}* ◈ ───╮`,
    '',
    body,
  ];
  if (footer) {
    parts.push('', DIVIDER, `✦ _${toSmallCaps(footer)}_`);
  }
  return parts.join('\n');
}

module.exports = {
  DIVIDER,
  THIN_DIVIDER,
  HEADER_RULE,
  toSmallCaps,
  formatRupiah,
  formatCurrentWib,
  formatDateTime,
  formatDuration,
  kvLines,
  codeBlock,
  formatProductCard,
  formatOrderSummary,
  section,
};
