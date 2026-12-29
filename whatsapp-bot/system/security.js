'use strict';

const path = require('path');
const settings = require('../settings');

const rateBuckets = new Map();

function checkRateLimit(senderNumber, maxReq = settings.rateLimit.maxRequests, windowMs = settings.rateLimit.windowMs) {
  const now = Date.now();
  const key = String(senderNumber || 'unknown');
  const existing = rateBuckets.get(key) || [];
  const active = existing.filter((ts) => now - ts < windowMs);
  if (active.length >= maxReq) {
    rateBuckets.set(key, active);
    const retryAfterSec = Math.ceil((windowMs - (now - active[0])) / 1000);
    return { allowed: false, retryAfterSec };
  }
  active.push(now);
  rateBuckets.set(key, active);
  return { allowed: true, retryAfterSec: 0 };
}

function resetRateLimits() {
  rateBuckets.clear();
}

function containsWhatsAppInviteLink(text) {
  if (!text) return false;
  return /chat\.whatsapp\.com\/[A-Za-z0-9]{10,}/i.test(String(text));
}

function resolveSafePath(baseDir, relativeTarget) {
  const baseResolved = path.resolve(baseDir);
  const candidate = path.resolve(baseResolved, String(relativeTarget || ''));
  if (candidate !== baseResolved && !candidate.startsWith(baseResolved + path.sep)) {
    throw new Error('Akses path di luar direktori yang diizinkan ditolak.');
  }
  return candidate;
}

function sanitizePluginCodeCheck(code) {
  const source = String(code || '');
  if (!source.trim()) {
    return { ok: false, reason: 'Kode plugin tidak boleh kosong.' };
  }
  if (source.length > 60_000) {
    return { ok: false, reason: 'Ukuran file plugin melebihi batas (60KB).' };
  }
  const blockedPatterns = [
    { regex: /\brequire\s*\(\s*['"]child_process['"]\s*\)/, reason: 'Import child_process tidak diizinkan.' },
    { regex: /\beval\s*\(/, reason: 'Penggunaan eval() tidak diizinkan.' },
    { regex: /\bnew\s+Function\s*\(/, reason: 'Penggunaan new Function() tidak diizinkan.' },
    { regex: /process\.exit\s*\(/, reason: 'Pemanggilan process.exit() tidak diizinkan dalam plugin.' },
  ];
  for (const rule of blockedPatterns) {
    if (rule.regex.test(source)) {
      return { ok: false, reason: rule.reason };
    }
  }
  if (!/module\.exports\s*=/.test(source)) {
    return { ok: false, reason: 'Plugin wajib mengekspor objek menggunakan module.exports = { ... }.' };
  }
  return { ok: true };
}

function sanitizeText(text, maxLen = 1000) {
  return String(text || '').trim().slice(0, maxLen);
}

module.exports = {
  checkRateLimit,
  resetRateLimits,
  containsWhatsAppInviteLink,
  resolveSafePath,
  sanitizePluginCodeCheck,
  sanitizeText,
};
