'use strict';

/**
 * Shared pure utility functions (safe math parser, text matching, validation)
 */

function tokenizeExpression(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        if (expr[i] === '.') dotCount++;
        if (dotCount > 1) throw new Error('Format angka tidak valid');
        numStr += expr[i++];
      }
      tokens.push({ type: 'number', value: parseFloat(numStr) });
      continue;
    }
    if ('+-*/^%()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    throw new Error(`Karakter tidak diizinkan: "${ch}"`);
  }
  return tokens;
}

/**
 * Safe recursive-descent arithmetic evaluator (no eval / no Function constructor)
 */
function evaluateMath(rawExpression) {
  const cleaned = String(rawExpression || '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/,/g, '.')
    .trim();
  if (!cleaned) throw new Error('Ekspresi matematika kosong.');
  if (cleaned.length > 120) throw new Error('Ekspresi terlalu panjang (maks 120 karakter).');

  const tokens = tokenizeExpression(cleaned);
  let pos = 0;

  function peek() {
    return tokens[pos];
  }
  function consume() {
    return tokens[pos++];
  }

  function parseExpression() {
    let left = parseTerm();
    while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    while (
      peek() &&
      peek().type === 'op' &&
      (peek().value === '*' || peek().value === '/' || peek().value === '%')
    ) {
      const op = consume().value;
      const right = parsePower();
      if ((op === '/' || op === '%') && right === 0) {
        throw new Error('Tidak dapat membagi dengan nol.');
      }
      if (op === '*') left *= right;
      else if (op === '/') left /= right;
      else left %= right;
    }
    return left;
  }

  function parsePower() {
    const base = parseUnary();
    if (peek() && peek().type === 'op' && peek().value === '^') {
      consume();
      const exponent = parsePower();
      if (Math.abs(exponent) > 100) {
        throw new Error('Pangkat terlalu besar (maks 100).');
      }
      return Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary() {
    if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const val = parseUnary();
      return op === '-' ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error('Ekspresi tidak lengkap.');
    if (tok.type === 'number') {
      consume();
      return tok.value;
    }
    if (tok.type === 'op' && tok.value === '(') {
      consume();
      const value = parseExpression();
      if (!peek() || peek().value !== ')') {
        throw new Error('Tanda kurung tutup ")" tidak ditemukan.');
      }
      consume();
      return value;
    }
    throw new Error(`Token tidak terduga: "${tok.value}"`);
  }

  const result = parseExpression();
  if (pos < tokens.length) {
    throw new Error(`Token berlebih di akhir ekspresi: "${tokens[pos].value}"`);
  }
  if (!Number.isFinite(result)) {
    throw new Error('Hasil perhitungan tidak terdefinisi.');
  }
  return Math.round(result * 1e10) / 1e10;
}

function sanitizeId(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
}

function calculateDiscountedPrice(price, discountPercent = 0) {
  const p = Math.max(0, Number(price) || 0);
  const d = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  return Math.round(p * (1 - d / 100));
}

function calculateVoucherDiscount(amount, voucher) {
  if (!voucher || !voucher.active) return 0;
  if (voucher.expiresAt && new Date(voucher.expiresAt).getTime() < Date.now()) return 0;
  if (voucher.maxUsage && voucher.usedCount >= voucher.maxUsage) return 0;
  if (voucher.minPurchase && amount < voucher.minPurchase) return 0;

  if (voucher.type === 'percent') {
    const disc = Math.round((amount * Math.min(100, Math.max(0, voucher.value))) / 100);
    return voucher.maxDiscount ? Math.min(disc, voucher.maxDiscount) : disc;
  }
  return Math.min(amount, Math.max(0, Number(voucher.value) || 0));
}

module.exports = {
  evaluateMath,
  sanitizeId,
  calculateDiscountedPrice,
  calculateVoucherDiscount,
};
