'use strict';

const { section } = require('../../lib/formatter');
const { normalizePhone } = require('../../lib/helpers');

module.exports = {
  name: 'security',
  description: 'Pengaturan keamanan bot: ban/unban pengguna, daftar blokir, dan toggle anti-spam.',
  command: ['ban', 'unban', 'banlist', 'antispam'],
  alias: ['blocklist', 'security'],
  category: 'Administration',
  permission: 'owner',
  async execute(ctx) {
    const { command, args, prefix, db } = ctx;
    const botSettings = db.getSettings();

    if (command === 'banlist' || command === 'blocklist' || command === 'security') {
      const banned = Array.isArray(botSettings.bannedNumbers) ? botSettings.bannedNumbers : [];
      return section('Status Keamanan Neara Bot', [
        `Anti-Spam: ${botSettings.antiSpam !== false ? 'Aktif' : 'Nonaktif'}`,
        `Auto-Reply FAQ: ${botSettings.autoReplyFaq !== false ? 'Aktif' : 'Nonaktif'}`,
        `Mode Bot: ${botSettings.mode || 'public'}`,
        `Nomor Dibatasi: ${banned.length}`,
        ...(banned.length > 0 ? banned.map((n, i) => `${i + 1}. ${n}`) : ['Daftar blokir kosong.']),
      ]);
    }

    if (command === 'antispam') {
      const mode = String(args[0] || '').toLowerCase();
      if (!['on', 'off'].includes(mode)) {
        return `Gunakan: *${prefix}antispam on* atau *${prefix}antispam off*`;
      }
      db.updateSettings({ antiSpam: mode === 'on' });
      return `Proteksi anti-spam diubah menjadi *${mode === 'on' ? 'Aktif' : 'Nonaktif'}*.`;
    }

    if (command === 'ban') {
      const target = normalizePhone(args[0]);
      if (!target) return `Gunakan: *${prefix}ban <nomor>*`;
      if (db.isMainOwner(target)) {
        return 'Akses ditolak. Main Owner tidak dapat dibatasi.';
      }
      if (db.isOwner(target)) {
        return 'Tidak dapat membatasi akun owner. Hapus dari daftar owner terlebih dahulu.';
      }
      const list = new Set(botSettings.bannedNumbers || []);
      list.add(target);
      db.updateSettings({ bannedNumbers: Array.from(list) });
      return `Nomor *${target}* telah dimasukkan ke daftar pembatasan bot.`;
    }

    if (command === 'unban') {
      const target = normalizePhone(args[0]);
      if (!target) return `Gunakan: *${prefix}unban <nomor>*`;
      const list = new Set(botSettings.bannedNumbers || []);
      if (!list.has(target)) return `Nomor *${target}* tidak berada di daftar pembatasan.`;
      list.delete(target);
      db.updateSettings({ bannedNumbers: Array.from(list) });
      return `Pembatasan untuk nomor *${target}* telah dicabut.`;
    }

    return null;
  },
};
