'use strict';

const config = require('../../config');
const { formatRupiah, formatDuration, section } = require('../../lib/formatter');
const { normalizePhone, parsePipeArgs } = require('../../lib/helpers');

module.exports = {
  name: 'economy',
  description: 'Sistem ekonomi game internal: cek saldo, klaim harian, kerja, dan transfer antar pengguna.',
  command: ['balance', 'daily', 'work', 'transfer'],
  alias: ['saldo', 'bal', 'tf'],
  category: 'System',
  permission: 'public',
  async execute(ctx) {
    const { command, text, prefix, db, senderNumber, user } = ctx;
    const now = Date.now();

    if (command === 'balance' || command === 'saldo' || command === 'bal') {
      return section('Saldo Game Neara Bot', [
        `Pemilik: *${user.name}*`,
        `Saldo: *${formatRupiah(user.balance || 0)}*`,
        `Level: ${user.level || 1} (${user.xp || 0} XP)`,
        `_Catatan: Saldo ini khusus fitur game internal, bukan uang elektronik resmi._`,
      ]);
    }

    if (command === 'daily') {
      const last = user.lastDaily ? new Date(user.lastDaily).getTime() : 0;
      const cooldown = config.economy.dailyCooldownMs;
      if (now - last < cooldown) {
        return `Hadiah harian sudah diklaim. Silakan kembali dalam *${formatDuration(cooldown - (now - last))}*.`;
      }
      const reward = config.economy.dailyReward;
      const updated = db.updateUser(senderNumber, {
        balance: (user.balance || 0) + reward,
        lastDaily: new Date(now).toISOString(),
      });
      return section('Klaim Harian Berhasil', [
        `Bonus: *+${formatRupiah(reward)}*`,
        `Saldo Sekarang: *${formatRupiah(updated.balance)}*`,
      ]);
    }

    if (command === 'work') {
      const last = user.lastWork ? new Date(user.lastWork).getTime() : 0;
      const cooldown = config.economy.workCooldownMs;
      if (now - last < cooldown) {
        return `Anda baru saja bekerja. Istirahat dulu selama *${formatDuration(cooldown - (now - last))}*.`;
      }
      const min = config.economy.workMin;
      const max = config.economy.workMax;
      const earned = Math.floor(Math.random() * (max - min + 1)) + min;
      const updated = db.updateUser(senderNumber, {
        balance: (user.balance || 0) + earned,
        lastWork: new Date(now).toISOString(),
      });
      return section('Selesai Bekerja', [
        `Upah Game: *+${formatRupiah(earned)}*`,
        `Saldo Sekarang: *${formatRupiah(updated.balance)}*`,
      ]);
    }

    if (command === 'transfer' || command === 'tf') {
      const [rawTarget, rawAmt] = parsePipeArgs(text);
      const targetNum = normalizePhone(rawTarget);
      const amount = Math.round(Number(rawAmt));
      if (!targetNum || !Number.isFinite(amount) || amount <= 0) {
        return `Gunakan: *${prefix}transfer <nomor_tujuan>|<jumlah>*\nContoh: *${prefix}transfer 6281234567890|500*`;
      }
      if (targetNum === senderNumber) {
        return 'Tidak dapat transfer saldo game ke akun sendiri.';
      }
      if ((user.balance || 0) < amount) {
        return `Saldo game tidak mencukupi. Saldo Anda: *${formatRupiah(user.balance || 0)}*.`;
      }
      const receiver = db.ensureUser(targetNum);
      db.updateUser(senderNumber, { balance: (user.balance || 0) - amount });
      db.updateUser(targetNum, { balance: (receiver.balance || 0) + amount });
      return section('Transfer Saldo Game Berhasil', [
        `Penerima: *${receiver.name}* (${targetNum})`,
        `Nominal: *${formatRupiah(amount)}*`,
        `Sisa Saldo Anda: *${formatRupiah((user.balance || 0) - amount)}*`,
      ]);
    }

    return null;
  },
};
