'use strict';

/**
 * High-craft PNG event & profile card generator powered by Sharp + layered SVG.
 * Features a circular user profile picture (PP) wrapped in a multi-layered
 * glowing aura determined by the user's role / jabatan:
 *   - Admin      -> Emas (Gold)
 *   - Owner      -> Ungu (Purple, including Main Owner)
 *   - User biasa -> Platinum (Silver/Platinum)
 *   - Premium    -> Biru (Blue)
 *   - Bot        -> Gradient Merah Ungu (Red -> Purple gradient)
 */

const sharp = require('sharp');

const RECENT_EVENT_KEYS = new Map();
const DEDUP_WINDOW_MS = 12_000;

function markGroupEventSent(groupId, targetDigits, action) {
  const key = `${groupId}:${targetDigits}:${action}`;
  RECENT_EVENT_KEYS.set(key, Date.now());
  if (RECENT_EVENT_KEYS.size > 200) {
    const cutoff = Date.now() - DEDUP_WINDOW_MS;
    for (const [k, ts] of RECENT_EVENT_KEYS.entries()) {
      if (ts < cutoff) RECENT_EVENT_KEYS.delete(k);
    }
  }
}

function wasGroupEventRecentlySent(groupId, targetDigits, action) {
  const key = `${groupId}:${targetDigits}:${action}`;
  const ts = RECENT_EVENT_KEYS.get(key);
  if (!ts) return false;
  if (Date.now() - ts > DEDUP_WINDOW_MS) {
    RECENT_EVENT_KEYS.delete(key);
    return false;
  }
  return true;
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function truncateText(str, maxLen = 28) {
  const s = String(str || '').trim();
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen - 1) + '…';
}

function getInitials(name) {
  const clean = String(name || 'NB').replace(/[^a-zA-Z0-9\s]/g, '').trim();
  if (!clean) return 'NB';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

/**
 * Role-based glowing aura definitions for the circular avatar frame.
 */
const AURA_THEMES = {
  admin: {
    key: 'admin',
    label: 'ADMIN',
    ringStart: '#FFF3B0',
    ringMid: '#FBBF24',
    ringEnd: '#B45309',
    glowOuter: '#F59E0B',
    glowInner: '#FDE047',
    glowSecondary: '#D97706',
    specular: '#FEF9C3',
    accent: '#FCD34D',
    accentDark: '#B45309',
    bgStart: '#1B1406',
    bgEnd: '#2A1E0A',
    pillBg: 'rgba(252, 211, 77, 0.16)',
    gradientAura: false,
  },
  owner: {
    key: 'owner',
    label: 'OWNER',
    ringStart: '#E9D5FF',
    ringMid: '#A855F7',
    ringEnd: '#6D28D9',
    glowOuter: '#9333EA',
    glowInner: '#C084FC',
    glowSecondary: '#7E22CE',
    specular: '#F3E8FF',
    accent: '#C084FC',
    accentDark: '#6D28D9',
    bgStart: '#120A21',
    bgEnd: '#1E1036',
    pillBg: 'rgba(192, 132, 252, 0.18)',
    gradientAura: false,
  },
  user: {
    key: 'user',
    label: 'MEMBER',
    ringStart: '#FFFFFF',
    ringMid: '#E2E8F0',
    ringEnd: '#94A3B8',
    glowOuter: '#CBD5E1',
    glowInner: '#F1F5F9',
    glowSecondary: '#64748B',
    specular: '#FFFFFF',
    accent: '#E2E8F0',
    accentDark: '#64748B',
    bgStart: '#0E141B',
    bgEnd: '#18212C',
    pillBg: 'rgba(226, 232, 240, 0.14)',
    gradientAura: false,
  },
  premium: {
    key: 'premium',
    label: 'PREMIUM',
    ringStart: '#BAE6FD',
    ringMid: '#38BDF8',
    ringEnd: '#1D4ED8',
    glowOuter: '#2563EB',
    glowInner: '#38BDF8',
    glowSecondary: '#1E40AF',
    specular: '#E0F2FE',
    accent: '#60A5FA',
    accentDark: '#1D4ED8',
    bgStart: '#071326',
    bgEnd: '#0C2040',
    pillBg: 'rgba(96, 165, 250, 0.16)',
    gradientAura: false,
  },
  bot: {
    key: 'bot',
    label: 'BOT',
    ringStart: '#FF2E63',
    ringMid: '#D946EF',
    ringEnd: '#7C3AED',
    glowOuter: '#EF4444',
    glowInner: '#F43F5E',
    glowSecondary: '#9333EA',
    specular: '#FCE7F3',
    accent: '#F472B6',
    accentDark: '#7C3AED',
    bgStart: '#1C0814',
    bgEnd: '#1A0B2B',
    pillBg: 'rgba(217, 70, 239, 0.18)',
    gradientAura: true,
  },
};

/**
 * Resolve canonical aura role key ('admin' | 'owner' | 'user' | 'premium' | 'bot')
 * from explicit roleKey, event type, boolean flags, or human-readable role label.
 */
function resolveAuraRole(input = {}) {
  if (typeof input === 'string') {
    return resolveAuraRole({ roleKey: input });
  }
  const { roleKey, auraRole, type, isBot, isMainOwner, isOwner, isAdmin, isPremium, role } = input;
  if (isBot) return 'bot';

  const candidates = [auraRole, roleKey].filter(Boolean).map((v) => String(v).toLowerCase().trim());
  for (const key of candidates) {
    if (key === 'bot' || key === 'neara' || key === 'assistant') return 'bot';
    if (
      key === 'mainowner' ||
      key === 'main_owner' ||
      key === 'owner' ||
      key === 'additional_owner' ||
      key === 'co-owner' ||
      key === 'coowner' ||
      key === 'creator' ||
      key === 'dev'
    ) {
      return 'owner';
    }
    if (key === 'admin' || key === 'group_admin' || key === 'superadmin' || key === 'administrator') {
      return 'admin';
    }
    if (key === 'premium' || key === 'vip' || key === 'pro') {
      return 'premium';
    }
    if (key === 'user' || key === 'member' || key === 'regular' || key === 'public' || key === 'platinum') {
      return 'user';
    }
  }

  if (isMainOwner || isOwner) return 'owner';
  if (isAdmin) return 'admin';
  if (isPremium) return 'premium';

  // Event-type defaults when caller didn't supply explicit role
  const eventType = String(type || '').toLowerCase();
  if (eventType === 'bot') return 'bot';
  if (eventType === 'addowner') return 'owner';
  if (eventType === 'promote') return 'admin';

  // Secondary check against free-form role text (e.g. "Main Owner", "Co-Owner", "Admin Grup")
  const roleText = String(role || '').toLowerCase();
  if (roleText.includes('bot')) return 'bot';
  if (roleText.includes('owner') || roleText.includes('pemilik')) return 'owner';
  if (roleText.includes('admin')) return 'admin';
  if (roleText.includes('premium') || roleText.includes('vip')) return 'premium';

  return 'user';
}

function getAuraTheme(roleInput) {
  const key = resolveAuraRole(roleInput);
  return AURA_THEMES[key] || AURA_THEMES.user;
}

const EVENT_BADGES = {
  welcome: {
    badge: 'SELAMAT DATANG',
    defaultHeadline: (user) => `Selamat Datang, ${user}!`,
    defaultSub: (ctx) =>
      ctx.groupName
        ? `di ${ctx.groupName}${ctx.memberCount ? ` · Member ke-${ctx.memberCount}` : ''}`
        : 'Semoga betah dan ikuti aturan grup.',
  },
  goodbye: {
    badge: 'SELAMAT TINGGAL',
    defaultHeadline: (user) => `Selamat Tinggal, ${user}`,
    defaultSub: (ctx) =>
      ctx.groupName
        ? `keluar dari ${ctx.groupName} · Sampai jumpa lagi!`
        : 'Terima kasih sudah menjadi bagian dari kami.',
  },
  promote: {
    badge: 'ADMIN BARU',
    defaultHeadline: (user) => `Selamat, ${user}!`,
    defaultSub: (ctx) =>
      ctx.groupName
        ? `Resmi menjadi Admin di ${ctx.groupName}`
        : 'Resmi diangkat menjadi Admin grup.',
  },
  demote: {
    badge: 'GOOD LUCK',
    defaultHeadline: (user) => `Good Luck, ${user}`,
    defaultSub: (ctx) =>
      ctx.groupName
        ? `Tidak lagi menjadi Admin di ${ctx.groupName}`
        : 'Terima kasih atas kontribusimu sebagai Admin.',
  },
  kick: {
    badge: 'DIKELUARKAN',
    defaultHeadline: (user) => `${user} Dikeluarkan`,
    defaultSub: (ctx) =>
      ctx.groupName
        ? `dari ${ctx.groupName} oleh Admin grup`
        : 'Telah dikeluarkan dari grup.',
  },
  addowner: {
    badge: 'OWNER BARU',
    defaultHeadline: (user) => `Welcome Owner, ${user}!`,
    defaultSub: (ctx) =>
      ctx.role ? `Resmi terdaftar sebagai ${ctx.role}` : 'Resmi ditambahkan ke daftar Owner Neara Bot.',
  },
  delowner: {
    badge: 'OWNER DILEPAS',
    defaultHeadline: (user) => `Good Luck, ${user}`,
    defaultSub: () => 'Status Owner tambahan telah dicabut.',
  },
  bot: {
    badge: 'NEARA BOT',
    defaultHeadline: (user) => `${user}`,
    defaultSub: () => 'Asisten WhatsApp resmi · Dekat Meski Jauh',
  },
};

const VALID_EVENT_TYPES = Object.keys(EVENT_BADGES);

/**
 * Safely resolve a WhatsApp user's profile picture URL, trying both exact JID
 * and fallback phone-number JID when available.
 */
async function fetchUserAvatarUrl(sock, targetJid, fallbackDigits = '') {
  if (!sock || typeof sock.profilePictureUrl !== 'function') return null;
  const candidates = [];
  if (targetJid) candidates.push(targetJid);
  const digits = String(fallbackDigits || '').replace(/[^0-9]/g, '');
  if (digits && !candidates.includes(`${digits}@s.whatsapp.net`)) {
    candidates.push(`${digits}@s.whatsapp.net`);
  }
  for (const jid of candidates) {
    try {
      const url = await sock.profilePictureUrl(jid, 'image');
      if (url && typeof url === 'string' && /^https?:\/\//i.test(url)) return url;
    } catch {
      // User may hide PP or JID type may not resolve; try next candidate
    }
  }
  return null;
}

/**
 * Normalize an avatar source (URL string, data:image URL, or Buffer)
 * into a 220x220 PNG base64 data URL ready for SVG embedding.
 */
async function resolveAvatarDataUrl({ avatarUrl, avatarBuffer } = {}) {
  try {
    let rawBuf = null;

    if (Buffer.isBuffer(avatarBuffer) && avatarBuffer.length > 0 && avatarBuffer.length <= 4 * 1024 * 1024) {
      rawBuf = avatarBuffer;
    } else if (typeof avatarUrl === 'string' && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(avatarUrl)) {
      const b64 = avatarUrl.slice(avatarUrl.indexOf(',') + 1);
      const decoded = Buffer.from(b64, 'base64');
      if (decoded.length > 0 && decoded.length <= 4 * 1024 * 1024) rawBuf = decoded;
    } else if (typeof avatarUrl === 'string' && /^https?:\/\//i.test(avatarUrl)) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      try {
        const res = await fetch(avatarUrl, { signal: controller.signal });
        if (res.ok) {
          const arr = await res.arrayBuffer();
          if (arr.byteLength > 0 && arr.byteLength <= 4 * 1024 * 1024) {
            rawBuf = Buffer.from(arr);
          }
        }
      } finally {
        clearTimeout(timer);
      }
    }

    if (!rawBuf) return null;
    const cropped = await sharp(rawBuf)
      .resize(220, 220, { fit: 'cover', position: 'centre' })
      .png()
      .toBuffer();
    return `data:image/png;base64,${cropped.toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * Generate shared SVG <defs> for the glowing aura ring & circular avatar clip.
 */
function buildAuraDefs(prefix, cx, cy, aura) {
  const gradStops = aura.gradientAura
    ? `
      <stop offset="0%" stop-color="${aura.ringStart}" />
      <stop offset="48%" stop-color="${aura.ringMid}" />
      <stop offset="100%" stop-color="${aura.ringEnd}" />
    `
    : `
      <stop offset="0%" stop-color="${aura.ringStart}" />
      <stop offset="50%" stop-color="${aura.ringMid}" />
      <stop offset="100%" stop-color="${aura.ringEnd}" />
    `;

  return `
    <linearGradient id="${prefix}RingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      ${gradStops}
    </linearGradient>
    <linearGradient id="${prefix}HaloGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${aura.glowOuter}" stop-opacity="0.82" />
      <stop offset="50%" stop-color="${aura.ringMid}" stop-opacity="0.62" />
      <stop offset="100%" stop-color="${aura.glowSecondary}" stop-opacity="0.82" />
    </linearGradient>
    <radialGradient id="${prefix}AuraRadial" cx="50%" cy="50%" r="50%">
      <stop offset="54%" stop-color="${aura.glowInner}" stop-opacity="0.68" />
      <stop offset="72%" stop-color="${aura.glowOuter}" stop-opacity="0.34" />
      <stop offset="100%" stop-color="${aura.glowSecondary}" stop-opacity="0" />
    </radialGradient>
    ${
      aura.gradientAura
        ? `
    <linearGradient id="${prefix}AuraBotLinear" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FF2E63" stop-opacity="0.88" />
      <stop offset="50%" stop-color="#D946EF" stop-opacity="0.72" />
      <stop offset="100%" stop-color="#7C3AED" stop-opacity="0.9" />
    </linearGradient>
    <radialGradient id="${prefix}AuraRedLobe" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FF2E63" stop-opacity="0.62" />
      <stop offset="58%" stop-color="#EF4444" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#EF4444" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="${prefix}AuraPurpleLobe" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#A855F7" stop-opacity="0.66" />
      <stop offset="58%" stop-color="#7C3AED" stop-opacity="0.3" />
      <stop offset="100%" stop-color="#7C3AED" stop-opacity="0" />
    </radialGradient>
    `
        : ''
    }
    <radialGradient id="${prefix}FallbackGrad" cx="35%" cy="30%" r="75%">
      <stop offset="0%" stop-color="#1E293B" />
      <stop offset="100%" stop-color="#0A0F14" />
    </radialGradient>
    <filter id="${prefix}BlurWide" x="-65%" y="-65%" width="230%" height="230%">
      <feGaussianBlur stdDeviation="20" />
    </filter>
    <filter id="${prefix}BlurSoft" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="7" />
    </filter>
    <clipPath id="${prefix}AvatarClip">
      <circle cx="${cx}" cy="${cy}" r="108" />
    </clipPath>
  `;
}

/**
 * Generate the layered glowing aura circle with PP (or glowing initials fallback).
 */
function buildAuraAvatarMarkup(prefix, cx, cy, aura, avatarDataUrl, initials) {
  const innerSize = 216;
  const imgX = cx - innerSize / 2;
  const imgY = cy - innerSize / 2;

  const avatarFill = avatarDataUrl
    ? `<image href="${avatarDataUrl}" x="${imgX}" y="${imgY}" width="${innerSize}" height="${innerSize}" clip-path="url(#${prefix}AvatarClip)" preserveAspectRatio="xMidYMid slice" />`
    : `
      <circle cx="${cx}" cy="${cy}" r="108" fill="url(#${prefix}FallbackGrad)" />
      <text x="${cx}" y="${cy + 27}" text-anchor="middle" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="78" font-weight="700" fill="${aura.ringStart}" letter-spacing="2">${initials}</text>
    `;

  const dualGradientLobes = aura.gradientAura
    ? `
      <circle cx="${cx - 32}" cy="${cy - 28}" r="168" fill="url(#${prefix}AuraRedLobe)" />
      <circle cx="${cx + 34}" cy="${cy + 30}" r="168" fill="url(#${prefix}AuraPurpleLobe)" />
      <circle cx="${cx}" cy="${cy}" r="128" fill="none" stroke="url(#${prefix}AuraBotLinear)" stroke-width="32" opacity="0.62" filter="url(#${prefix}BlurWide)" />
    `
    : '';

  return `
    <!-- Outer soft ambient aura halo -->
    <circle cx="${cx}" cy="${cy}" r="168" fill="url(#${prefix}AuraRadial)" />
    ${dualGradientLobes}

    <!-- Deep wide Gaussian-blurred aura ring -->
    <circle cx="${cx}" cy="${cy}" r="126" fill="none" stroke="url(#${prefix}HaloGrad)" stroke-width="24" opacity="0.72" filter="url(#${prefix}BlurWide)" />

    <!-- Tight luminous neon aura ring -->
    <circle cx="${cx}" cy="${cy}" r="122" fill="none" stroke="url(#${prefix}RingGrad)" stroke-width="11" opacity="0.92" filter="url(#${prefix}BlurSoft)" />

    <!-- Crisp outer aura border ring -->
    <circle cx="${cx}" cy="${cy}" r="120" fill="none" stroke="url(#${prefix}RingGrad)" stroke-width="6.5" />
    <circle cx="${cx}" cy="${cy}" r="113" fill="#0A0E12" />

    <!-- Circular User PP / Fallback Initials -->
    ${avatarFill}

    <!-- Subtle inner specular rim highlight -->
    <circle cx="${cx}" cy="${cy}" r="108" fill="none" stroke="${aura.specular}" stroke-opacity="0.34" stroke-width="2" />
    <circle cx="${cx}" cy="${cy}" r="127" fill="none" stroke="${aura.ringStart}" stroke-opacity="0.22" stroke-width="1.2" />
  `;
}

/**
 * Render a polished 1024×512 PNG event card with role-based glowing avatar aura.
 */
async function renderEventCard(options = {}) {
  const type = EVENT_BADGES[options.type] ? options.type : 'welcome';
  const eventMeta = EVENT_BADGES[type];
  const auraKey = resolveAuraRole({
    auraRole: options.auraRole,
    roleKey: options.roleKey,
    type,
    isBot: options.isBot,
    isMainOwner: options.isMainOwner,
    isOwner: options.isOwner,
    isAdmin: options.isAdmin,
    isPremium: options.isPremium,
    role: options.role,
  });
  const aura = AURA_THEMES[auraKey];

  const displayName = truncateText(options.userName || options.userTag || 'Member', 24);
  const tagText = options.userTag ? `@${String(options.userTag).replace(/^@/, '')}` : '';
  const headline = truncateText(options.headline || eventMeta.defaultHeadline(displayName), 36);
  const subtitle = truncateText(
    options.subtitle ||
      eventMeta.defaultSub({
        groupName: options.groupName ? truncateText(options.groupName, 30) : '',
        memberCount: options.memberCount,
        role: options.role,
      }),
    58
  );

  const initials = escapeXml(getInitials(displayName));
  const avatarDataUrl = await resolveAvatarDataUrl({
    avatarUrl: options.avatarUrl,
    avatarBuffer: options.avatarBuffer,
  });
  const dateLabel = new Date().toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const cx = 192;
  const cy = 256;
  const badgeText = escapeXml(eventMeta.badge);
  const badgeWidth = Math.max(150, eventMeta.badge.length * 14 + 44);
  const auraPillText = escapeXml(aura.label);
  const auraPillX = 358 + badgeWidth + 12;
  const auraPillWidth = Math.max(88, aura.label.length * 11.5 + 32);
  const headlineFontSize =
    headline.length <= 18
      ? 46
      : headline.length <= 23
      ? 40
      : headline.length <= 28
      ? 35
      : headline.length <= 33
      ? 31
      : 28;

  const svg = `
<svg width="1024" height="512" viewBox="0 0 1024 512" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="evBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${aura.bgStart}" />
      <stop offset="100%" stop-color="${aura.bgEnd}" />
    </linearGradient>
    <radialGradient id="evGlowLeft" cx="19%" cy="50%" r="48%">
      <stop offset="0%" stop-color="${aura.glowOuter}" stop-opacity="0.34" />
      <stop offset="100%" stop-color="${aura.glowOuter}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="evGlowRight" cx="88%" cy="18%" r="42%">
      <stop offset="0%" stop-color="${aura.glowSecondary}" stop-opacity="0.24" />
      <stop offset="100%" stop-color="${aura.glowSecondary}" stop-opacity="0" />
    </radialGradient>
    <pattern id="evGridDots" width="32" height="32" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.1" fill="#FFFFFF" fill-opacity="0.06" />
    </pattern>
    ${buildAuraDefs('ev', cx, cy, aura)}
  </defs>

  <!-- Background Canvas -->
  <rect width="1024" height="512" fill="url(#evBgGrad)" />
  <rect width="1024" height="512" fill="url(#evGridDots)" />
  <rect width="1024" height="512" fill="url(#evGlowLeft)" />
  <rect width="1024" height="512" fill="url(#evGlowRight)" />

  <!-- Outer Frame -->
  <rect x="28" y="28" width="968" height="456" rx="30" fill="rgba(10, 14, 22, 0.36)" stroke="rgba(255,255,255,0.12)" stroke-width="1.5" />
  <!-- Left Accent Bar (matches aura gradient) -->
  <rect x="28" y="138" width="6" height="236" rx="3" fill="url(#evRingGrad)" />

  <!-- Circular PP with Glowing Role Aura -->
  ${buildAuraAvatarMarkup('ev', cx, cy, aura, avatarDataUrl, initials)}

  <!-- Event Badge -->
  <rect x="358" y="128" width="${badgeWidth}" height="40" rx="20" fill="${aura.pillBg}" stroke="url(#evRingGrad)" stroke-width="1.5" />
  <circle cx="383" cy="148" r="5" fill="${aura.ringStart}" />
  <text x="399" y="153.5" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="15" font-weight="700" fill="${aura.ringStart}" letter-spacing="2">${badgeText}</text>

  <!-- Role Aura Tag -->
  <rect x="${auraPillX}" y="128" width="${auraPillWidth}" height="40" rx="20" fill="rgba(255,255,255,0.06)" stroke="url(#evRingGrad)" stroke-opacity="0.55" stroke-width="1.2" />
  <text x="${auraPillX + auraPillWidth / 2}" y="153.5" text-anchor="middle" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="13" font-weight="700" fill="${aura.accent}" letter-spacing="1.6">${auraPillText}</text>

  <!-- Main Headline -->
  <text x="358" y="236" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="${headlineFontSize}" font-weight="700" fill="#F8FAFC" letter-spacing="-0.6">${escapeXml(headline)}</text>

  <!-- Subtitle -->
  <text x="358" y="284" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="24" font-weight="400" fill="#CBD5E1">${escapeXml(subtitle)}</text>

  <!-- Mention Tag -->
  ${
    tagText
      ? `<text x="358" y="330" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="21" font-weight="500" fill="${aura.accent}">${escapeXml(tagText)}</text>`
      : ''
  }

  <!-- Divider & Footer -->
  <line x1="358" y1="382" x2="948" y2="382" stroke="rgba(255,255,255,0.14)" stroke-width="1.5" />
  <text x="358" y="420" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="18" font-weight="600" fill="#E2E8F0">Neara Bot</text>
  <text x="450" y="420" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="17" font-weight="400" fill="#94A3B8">· Dekat Meski Jauh</text>
  <text x="948" y="420" text-anchor="end" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="16" fill="#94A3B8">${escapeXml(dateLabel)}</text>
</svg>
  `;

  return sharp(Buffer.from(svg)).png({ quality: 92 }).toBuffer();
}

/**
 * Render a polished 1024×580 PNG profile card for .me and .profile
 * with circular PP and role-based glowing aura.
 */
async function renderProfileCard(options = {}) {
  const auraKey = resolveAuraRole({
    auraRole: options.auraRole,
    roleKey: options.roleKey,
    isBot: options.isBot,
    isMainOwner: options.isMainOwner,
    isOwner: options.isOwner,
    isAdmin: options.isAdmin,
    isPremium: options.isPremium,
    role: options.roleBadge,
  });
  const aura = AURA_THEMES[auraKey];

  const defaultBadge =
    String(options.roleKey || '').toLowerCase() === 'mainowner' ||
    String(options.roleKey || '').toLowerCase() === 'main_owner'
      ? 'MAIN OWNER'
      : aura.label;
  const badgeLabel = truncateText(String(options.roleBadge || defaultBadge).toUpperCase(), 18);
  const displayName = truncateText(options.name || options.number || 'Pengguna', 22);
  const numberTag = options.number ? `@${String(options.number).replace(/^@/, '')}` : '';
  const bioText = truncateText(options.bio || 'Pengguna Neara Bot — Dekat Meski Jauh', 48);
  const level = Math.max(1, Number(options.level) || 1);
  const xp = Math.max(0, Number(options.xp) || 0);
  const xpPerLevel = 200;
  const xpIntoLevel = xp % xpPerLevel;
  const progressRatio = Math.min(1, Math.max(0.04, xpIntoLevel / xpPerLevel));
  const barWidth = 570;
  const fillWidth = Math.round(barWidth * progressRatio);

  const balanceText = truncateText(options.balanceText || 'Rp0', 14);
  const commandText = `${Number(options.commandCount) || 0}x`;
  const winsText = `${Number(options.gameWins) || 0}`;
  const promoText = options.promoOptIn ? 'Aktif' : 'Nonaktif';

  const joinedLabel = options.joinedAt
    ? new Date(options.joinedAt).toLocaleDateString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Baru bergabung';

  const initials = escapeXml(getInitials(displayName));
  const avatarDataUrl = await resolveAvatarDataUrl({
    avatarUrl: options.avatarUrl,
    avatarBuffer: options.avatarBuffer,
  });

  const cx = 192;
  const cy = 216;

  const stats = [
    { label: 'SALDO GAME', value: balanceText, x: 76 },
    { label: 'PERINTAH', value: commandText, x: 306 },
    { label: 'MENANG GAME', value: winsText, x: 536 },
    { label: 'IZIN PROMO', value: promoText, x: 766 },
  ];

  const statMarkup = stats
    .map(
      (s) => `
    <rect x="${s.x}" y="392" width="182" height="94" rx="18" fill="rgba(10, 14, 22, 0.56)" stroke="rgba(255,255,255,0.11)" stroke-width="1.2" />
    <text x="${s.x + 22}" y="425" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="12" font-weight="600" fill="#94A3B8" letter-spacing="1.4">${escapeXml(s.label)}</text>
    <text x="${s.x + 22}" y="462" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="25" font-weight="700" fill="#F8FAFC">${escapeXml(s.value)}</text>
  `
    )
    .join('');

  const badgeWidth = Math.max(138, badgeLabel.length * 13 + 46);

  const svg = `
<svg width="1024" height="580" viewBox="0 0 1024 580" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="profBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${aura.bgStart}" />
      <stop offset="100%" stop-color="${aura.bgEnd}" />
    </linearGradient>
    <radialGradient id="profGlowLeft" cx="19%" cy="38%" r="48%">
      <stop offset="0%" stop-color="${aura.glowOuter}" stop-opacity="0.34" />
      <stop offset="100%" stop-color="${aura.glowOuter}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="profGlowRight" cx="88%" cy="20%" r="42%">
      <stop offset="0%" stop-color="${aura.glowSecondary}" stop-opacity="0.24" />
      <stop offset="100%" stop-color="${aura.glowSecondary}" stop-opacity="0" />
    </radialGradient>
    <pattern id="profGridDots" width="32" height="32" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.1" fill="#FFFFFF" fill-opacity="0.055" />
    </pattern>
    ${buildAuraDefs('prof', cx, cy, aura)}
  </defs>

  <!-- Background -->
  <rect width="1024" height="580" fill="url(#profBgGrad)" />
  <rect width="1024" height="580" fill="url(#profGridDots)" />
  <rect width="1024" height="580" fill="url(#profGlowLeft)" />
  <rect width="1024" height="580" fill="url(#profGlowRight)" />

  <!-- Outer Frame -->
  <rect x="28" y="28" width="968" height="524" rx="30" fill="rgba(10, 14, 22, 0.36)" stroke="rgba(255,255,255,0.12)" stroke-width="1.5" />
  <rect x="28" y="108" width="6" height="216" rx="3" fill="url(#profRingGrad)" />

  <!-- Circular PP with Glowing Role Aura -->
  ${buildAuraAvatarMarkup('prof', cx, cy, aura, avatarDataUrl, initials)}

  <!-- Role Badge -->
  <rect x="358" y="88" width="${badgeWidth}" height="38" rx="19" fill="${aura.pillBg}" stroke="url(#profRingGrad)" stroke-width="1.5" />
  <circle cx="381" cy="107" r="4.5" fill="${aura.ringStart}" />
  <text x="396" y="112" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="14" font-weight="700" fill="${aura.ringStart}" letter-spacing="1.8">${escapeXml(badgeLabel)}</text>

  <!-- Name & Number -->
  <text x="358" y="182" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="46" font-weight="700" fill="#F8FAFC" letter-spacing="-0.8">${escapeXml(displayName)}</text>
  <text x="358" y="218" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="19" font-weight="500" fill="${aura.accent}">${escapeXml(numberTag)}</text>

  <!-- Bio -->
  <text x="358" y="256" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="19" font-weight="400" fill="#CBD5E1">${escapeXml(bioText)}</text>

  <!-- Level & XP Progress -->
  <text x="358" y="302" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="14" font-weight="700" fill="#E2E8F0" letter-spacing="1.2">LEVEL ${level}</text>
  <text x="928" y="302" text-anchor="end" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="14" font-weight="500" fill="#94A3B8">${xp} XP · ${xpIntoLevel}/${xpPerLevel}</text>
  <rect x="358" y="318" width="${barWidth}" height="14" rx="7" fill="rgba(255,255,255,0.12)" />
  <rect x="358" y="318" width="${fillWidth}" height="14" rx="7" fill="url(#profRingGrad)" />

  <!-- Stat Cards -->
  ${statMarkup}

  <!-- Footer -->
  <line x1="76" y1="506" x2="948" y2="506" stroke="rgba(255,255,255,0.12)" stroke-width="1.2" />
  <text x="76" y="534" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="16" font-weight="600" fill="#E2E8F0">Neara Bot</text>
  <text x="158" y="534" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="15" font-weight="400" fill="#94A3B8">· Dekat Meski Jauh</text>
  <text x="948" y="534" text-anchor="end" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="14" fill="#94A3B8">${options.joinedAt ? `Bergabung ${escapeXml(joinedLabel)}` : 'Baru bergabung'}</text>
</svg>
  `;

  return sharp(Buffer.from(svg)).png({ quality: 92 }).toBuffer();
}

module.exports = {
  AURA_THEMES,
  VALID_EVENT_TYPES,
  resolveAuraRole,
  getAuraTheme,
  fetchUserAvatarUrl,
  renderEventCard,
  renderProfileCard,
  markGroupEventSent,
  wasGroupEventRecentlySent,
};
