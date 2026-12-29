'use strict';

const { section } = require('../../lib/formatter');
const { normalizePhone, parsePipeArgs } = require('../../lib/helpers');

module.exports = {
  name: 'premium',
  description: 'Pengelolaan status pengguna premium (tambah, hapus, cek, daftar).',
  command: ['addprem', 'delprem', 'listprem', 'cekprem'],
  alias: ['prem'],
  category: 'Administration',
  permission: 'owner',
  commandPermissions: {
    cekprem: 'public',
    prem: 'public',
  },
  async execute(ctx) {
    const { command, args, text, prefix, db, senderNumber } = ctx;

    if (command === 'cekprem' || command === 'prem') {
      const target = normalizePhone(args[0] || senderNumber);
      const isOwner = db.isOwner(target);
      if (isOwner) {
        return `Nomor *${target}* berstatus *Owner* (akses penuh termasuk seluruh fitur premium).`;
      }
      const list = db.read('premium');
      const entry = list.find((p) => normalizePhone(p.number) === target);
      if (!entry) return `Nomor *${target}* saat ini belum terdaftar sebagai pengguna premium.`;
      const expired = new Date(entry.expiresAt).getTime() < Date.now();
      return section('Status Premium', [
        `Nomor: *${entry.number}*`,
        `Nama: ${entry.name}`,
        `Paket: ${entry.plan}`,
        `Status: ${expired ? 'Kedaluwarsa' : 'Aktif'}`,
        `Berlaku s/d: ${entry.expiresAt.slice(0, 10)}`,
      ]);
    }

    if (command === 'listprem') {
      const list = db.read('premium');
      if (list.length === 0) return section('Pengguna Premium', 'Belum ada pengguna premium terdaftar.');
      const lines = list.map(
        (p, idx) => `${idx + 1}. *${p.name}* (${p.number}) — ${p.plan} · s/d ${p.expiresAt.slice(0, 10)}`
      );
      return section(`Pengguna Premium (${list.length})`, lines);
    }

    if (command === 'addprem') {
      // .addprem nomor|hari|nama_opsional
      const [rawNum, rawDays, rawName] = parsePipeArgs(text);
      const number = normalizePhone(rawNum);
      const days = Math.max(1, Number(rawDays) || 30);
      if (!number) {
        return `Gunakan: *${prefix}addprem <nomor>|<durasi_hari>|<nama_opsional>*\nContoh: *${prefix}addprem 6281122334455|30|Siti*`;
      }

      const list = db.read('premium');
      const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
      const idx = list.findIndex((p) => normalizePhone(p.number) === number);
      const record = {
        number,
        name: (rawName || `User ${number.slice(-4)}`).trim(),
        plan: `${days} Hari`,
        addedBy: senderNumber,
        addedAt: new Date().toISOString(),
        expiresAt,
      };
      if (idx >= 0) list[idx] = record;
      else list.push(record);
      db.write('premium', list);

      return section('Premium Diaktifkan', [
        `Nomor: *${record.number}*`,
        `Nama: ${record.name}`,
        `Durasi: ${days} hari`,
        `Berlaku s/d: ${expiresAt.slice(0, 10)}`,
      ]);
    }

    if (command === 'delprem') {
      const target = normalizePhone(args[0] || text);
      if (!target) return `Gunakan: *${prefix}delprem <nomor>*`;
      const list = db.read('premium');
      const exists = list.some((p) => normalizePhone(p.number) === target);
      if (!exists) return `Nomor *${target}* tidak ditemukan di daftar premium.`;
      db.write(
        'premium',
        list.filter((p) => normalizePhone(p.number) !== target)
      );
      return `Status premium untuk *${target}* telah dicabut.`;
    }

    return null;
  },
};
