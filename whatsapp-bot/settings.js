'use strict';

/**
 * Neara Bot — Identity, Owner & Core Bot Settings
 * Tagline: Dekat Meski Jauh
 */

const MAIN_OWNER = Object.freeze({
  name: 'Handi',
  number: '6285800650661',
  jid: '6285800650661@s.whatsapp.net',
  status: 'Main Owner',
  role: 'Super Administrator',
  protected: true,
});

const settings = {
  botName: 'Neara Bot',
  tagline: 'Dekat Meski Jauh',
  version: '1.0.0',
  prefix: '.',
  allowedPrefixes: ['.', '!', '/', '#'],
  mode: 'public', // 'public' | 'self'
  language: 'id',
  timezone: 'Asia/Jakarta',
  owner: MAIN_OWNER,
  mainOwnerNumber: MAIN_OWNER.number,
  autoRead: true,
  autoReplyFaq: true,
  antiSpam: true,
  rateLimit: {
    maxRequests: 8,
    windowMs: 10_000,
  },
  business: {
    storeName: 'Neara Digital Store',
    currency: 'IDR',
    supportHours: '08:00 - 22:00 WIB',
    paymentNote:
      'Pembayaran hanya dianggap lunas setelah diverifikasi oleh admin/owner atau webhook payment gateway resmi.',
    officialGateways: ['Midtrans', 'Xendit', 'Tripay', 'Transfer Bank Manual (Verifikasi Admin)'],
  },
  footer: 'Neara Bot · Dekat Meski Jauh',
};

module.exports = settings;
module.exports.MAIN_OWNER = MAIN_OWNER;
