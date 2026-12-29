'use strict';

const { formatRupiah, section } = require('../../lib/formatter');

module.exports = {
  name: 'leaderboard',
  description: 'Papan peringkat pengguna berdasarkan level/XP, saldo game, atau kemenangan game.',
  command: ['leaderboard', 'top'],
  alias: ['lb', 'peringkat'],
  category: 'System',
  permission: 'public',
  async execute(ctx) {
    const { args, db } = ctx;
    const mode = String(args[0] || 'xp').toLowerCase();
    const users = db.read('users');
    if (users.length === 0) return section('Papan Peringkat', 'Belum ada data pengguna.');

    const sorted = [...users].sort((a, b) => {
      if (mode === 'saldo' || mode === 'balance') return (b.balance || 0) - (a.balance || 0);
      if (mode === 'win' || mode === 'game') return (b.gameWins || 0) - (a.gameWins || 0);
      return (b.xp || 0) - (a.xp || 0);
    });

    const lines = sorted.slice(0, 10).map((u, idx) => {
      if (mode === 'saldo' || mode === 'balance') {
        return `${idx + 1}. *${u.name}* — ${formatRupiah(u.balance || 0)}`;
      }
      if (mode === 'win' || mode === 'game') {
        return `${idx + 1}. *${u.name}* — ${u.gameWins || 0} menang`;
      }
      return `${idx + 1}. *${u.name}* — Lv.${u.level || 1} (${u.xp || 0} XP)`;
    });

    const label =
      mode === 'saldo' || mode === 'balance'
        ? 'Saldo Game'
        : mode === 'win' || mode === 'game'
        ? 'Kemenangan Game'
        : 'Level & XP';

    return section(`Papan Peringkat (${label})`, lines);
  },
};
