'use strict';

const { formatRupiah, formatDateTime, kvLines, section } = require('../../lib/formatter');
const { renderProfileCard, fetchUserAvatarUrl } = require('../../lib/canvas');
const { toJid, normalizePhone } = require('../../lib/helpers');

module.exports = {
  name: 'profile',
  description: 'Menampilkan profil pengguna dengan kartu Canvas, ubah bio, serta pengaturan izin promosi.',
  command: ['profile', 'me', 'setbio', 'optinpromo', 'optoutpromo'],
  alias: ['profil'],
  category: 'System',
  permission: 'public',
  async execute(ctx) {
    const { command, text, prefix, db, senderNumber, user, role, sock } = ctx;

    if (command === 'setbio') {
      if (!text) return `Gunakan: \`${prefix}setbio <bio_singkat>\``;
      db.updateUser(senderNumber, { bio: text.slice(0, 120) });
      return section('Bio Diperbarui', `"${text.slice(0, 120)}"`);
    }

    if (command === 'optinpromo') {
      db.updateUser(senderNumber, { promoOptIn: true });
      return 'Izin pengumuman promosi diaktifkan.';
    }

    if (command === 'optoutpromo') {
      db.updateUser(senderNumber, { promoOptIn: false });
      return 'Izin pengumuman promosi dinonaktifkan.';
    }

    const targetJid = toJid(user.number);
    const botDigits = normalizePhone(String(sock?.user?.id || '').split(':')[0].split('@')[0]);
    const isBotUser = Boolean(botDigits && normalizePhone(user.number) === botDigits);
    const effectiveRoleKey = isBotUser ? 'bot' : role.key;
    const effectiveRoleBadge = isBotUser ? 'BOT' : role.label;

    const avatarUrl = await fetchUserAvatarUrl(sock, targetJid, user.number);

    const caption = section(
      'Profil Pengguna',
      [
        `Hai @${user.number}!`,
        '',
        ...kvLines([
          ['Nama', `*${user.name}*`],
          ['Nomor', user.number],
          ['Status', `${effectiveRoleBadge} · ${isBotUser ? 'Neara Bot' : role.role}`],
          ['Level', `*${user.level || 1}*  (${user.xp || 0} XP)`],
          ['Saldo Game', `*${formatRupiah(user.balance || 0)}*`],
          ['Total Perintah', `${user.commandCount || 0} kali`],
          ['Menang Game', `${user.gameWins || 0} kali`],
          ['Izin Promo', user.promoOptIn ? 'Aktif (Opt-in)' : 'Nonaktif'],
          ['Bio', user.bio || '-'],
          ['Bergabung', formatDateTime(user.joinedAt)],
        ]),
      ]
    );

    try {
      const cardBuf = await renderProfileCard({
        name: user.name,
        number: user.number,
        roleKey: effectiveRoleKey,
        roleBadge: effectiveRoleBadge,
        bio: user.bio,
        level: user.level || 1,
        xp: user.xp || 0,
        balanceText: formatRupiah(user.balance || 0),
        commandCount: user.commandCount || 0,
        gameWins: user.gameWins || 0,
        promoOptIn: Boolean(user.promoOptIn),
        joinedAt: user.joinedAt,
        avatarUrl,
      });

      return {
        text: caption,
        ...(targetJid ? { mentions: [targetJid] } : {}),
        media: {
          type: 'image',
          buffer: cardBuf,
          mimeType: 'image/png',
          fileName: `neara-profile-${user.number}.png`,
          caption,
        },
      };
    } catch {
      return {
        text: caption,
        ...(targetJid ? { mentions: [targetJid] } : {}),
      };
    }
  },
};
