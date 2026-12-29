'use strict';

const { formatDateTime, formatDuration, section } = require('../../lib/formatter');
const { generateId, parseDurationMs, parsePipeArgs } = require('../../lib/helpers');

module.exports = {
  name: 'reminder',
  description: 'Membuat, melihat, dan menghapus pengingat otomatis yang tersimpan di database.',
  command: ['reminder', 'listreminder', 'delreminder'],
  alias: ['remind', 'ingatkan'],
  category: 'Productivity',
  permission: 'public',
  async execute(ctx) {
    const { command, args, text, prefix, db, senderNumber, role } = ctx;

    if (command === 'listreminder') {
      const all = db.read('reminders');
      const list = role.isOwner && args[0] === 'all'
        ? all
        : all.filter((r) => r.userNumber === senderNumber);
      if (list.length === 0) {
        return section('Pengingat Anda', `Belum ada pengingat. Buat dengan *${prefix}reminder 10m|Cek server*`);
      }
      const lines = list.slice(0, 15).map(
        (r, idx) =>
          `${idx + 1}. \`${r.id}\` — ${r.message}\n   Jadwal: ${formatDateTime(r.dueAt)} · Status: ${r.status}`
      );
      return section(`Daftar Pengingat (${list.length})`, lines);
    }

    if (command === 'delreminder') {
      const id = String(args[0] || '').trim().toUpperCase();
      if (!id) return `Gunakan: *${prefix}delreminder <id_pengingat>*`;
      const all = db.read('reminders');
      const target = all.find((r) => r.id.toUpperCase() === id);
      if (!target) return `Pengingat \`${id}\` tidak ditemukan.`;
      if (!role.isOwner && target.userNumber !== senderNumber) {
        return 'Akses ditolak. Anda hanya dapat menghapus pengingat milik sendiri.';
      }
      db.write(
        'reminders',
        all.filter((r) => r.id.toUpperCase() !== id)
      );
      return `Pengingat \`${id}\` berhasil dihapus.`;
    }

    // .reminder 10m|Pesan pengingat
    const [rawDuration, rawMsg] = parsePipeArgs(text);
    const ms = parseDurationMs(rawDuration);
    if (!ms || !rawMsg) {
      return [
        `Format tidak valid.`,
        `Gunakan: *${prefix}reminder <durasi>|<pesan>*`,
        `Contoh: *${prefix}reminder 30m|Follow up pesanan pelanggan*`,
        `Satuan: d/detik, m/menit, j/jam, hari`,
      ].join('\n');
    }

    const now = Date.now();
    const entry = {
      id: generateId('REM'),
      userNumber: senderNumber,
      message: rawMsg.trim(),
      dueAt: new Date(now + ms).toISOString(),
      durationLabel: formatDuration(ms),
      status: 'pending',
      createdAt: new Date(now).toISOString(),
    };

    const reminders = db.read('reminders');
    reminders.unshift(entry);
    db.write('reminders', reminders);

    return section('Pengingat Tersimpan', [
      `ID: \`${entry.id}\``,
      `Pesan: ${entry.message}`,
      `Durasi: ${entry.durationLabel}`,
      `Jadwal: ${formatDateTime(entry.dueAt)}`,
    ]);
  },
};
