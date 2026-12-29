'use strict';

const { section, kvLines, toSmallCaps } = require('../../lib/formatter');
const { normalizePhone, parsePipeArgs, toJid } = require('../../lib/helpers');
const { renderEventCard, fetchUserAvatarUrl } = require('../../lib/canvas');
const { MAIN_OWNER } = require('../../settings');

function formatPrettyPhone(num) {
  const digits = normalizePhone(num);
  if (digits.startsWith('62') && digits.length >= 10) {
    const rest = digits.slice(2);
    return `+62 ${rest.slice(0, 3)}-${rest.slice(3, 7)}-${rest.slice(7)}`;
  }
  return `+${digits}`;
}

function buildOwnerVCard(owner) {
  const digits = normalizePhone(owner.number);
  const fullName = String(owner.name || 'Owner Neara Bot').replace(/[\r\n;]/g, ' ');
  const roleLabel = String(owner.role || owner.status || 'Owner').replace(/[\r\n;]/g, ' ');
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${fullName} (${roleLabel})`,
    `N:${fullName};;;;`,
    'ORG:Neara Bot — Dekat Meski Jauh',
    `TITLE:${roleLabel}`,
    `TEL;type=CELL;type=VOICE;waid=${digits}:${formatPrettyPhone(digits)}`,
    'END:VCARD',
  ].join('\n');
}

module.exports = {
  name: 'owner',
  description: 'Manajemen owner bot, kontak resmi pemilik utama (vCard), dan broadcast resmi.',
  command: ['owner', 'addowner', 'delowner', 'listowner', 'broadcast'],
  alias: ['owners', 'bc', 'creator', 'dev', 'kontakowner', 'own'],
  category: 'Administration',
  permission: 'owner',
  commandPermissions: {
    owner: 'public',
    owners: 'public',
    creator: 'public',
    dev: 'public',
    kontakowner: 'public',
    own: 'public',
    listowner: 'public',
  },
  async execute(ctx) {
    const { command, args, text, prefix, db, senderNumber, sock } = ctx;

    if (['owner', 'creator', 'dev', 'kontakowner', 'own'].includes(command)) {
      const owners = db.read('owners');
      const mainContact = {
        name: MAIN_OWNER.name,
        number: normalizePhone(MAIN_OWNER.number),
        role: MAIN_OWNER.role,
        status: MAIN_OWNER.status,
        vcard: buildOwnerVCard(MAIN_OWNER),
      };

      const vcardEntries = [mainContact];
      for (const extra of owners) {
        const extraNum = normalizePhone(extra.number);
        if (extraNum && extraNum !== mainContact.number) {
          vcardEntries.push({
            name: extra.name,
            number: extraNum,
            role: extra.role || 'Administrator',
            status: extra.status || 'Owner',
            vcard: buildOwnerVCard(extra),
          });
        }
      }

      const displayName =
        vcardEntries.length === 1
          ? `${MAIN_OWNER.name} · Owner Neara Bot`
          : `Owner Neara Bot (${vcardEntries.length})`;

      return {
        contacts: {
          displayName,
          contacts: vcardEntries.map((c) => ({
            displayName: c.name,
            vcard: c.vcard,
            number: c.number,
            role: c.role,
          })),
        },
        text: section('Kontak Resmi Owner Neara Bot', [
          `╭─ *${toSmallCaps('Owner Profile')}*`,
          ...kvLines([
            ['Nama', `*${MAIN_OWNER.name}*`],
            ['Nomor', formatPrettyPhone(MAIN_OWNER.number)],
            ['Status', MAIN_OWNER.status],
            ['Peran', MAIN_OWNER.role],
            ['Total Owner', `${vcardEntries.length} kontak dikirim`],
          ]),
          '╰────────────────────',
          '',
          `_Kartu kontak WhatsApp owner sudah dikirim di atas. Silakan simpan atau hubungi langsung._`,
        ]),
      };
    }

    if (command === 'listowner' || command === 'owners') {
      const owners = db.read('owners');
      const lines = owners.map(
        (o, idx) =>
          `${idx + 1}. ◈ *${o.name}* (${o.number}) — ${o.status} · ${o.role}${
            o.protected ? ' [Dilindungi]' : ''
          }`
      );
      return section(`Daftar Owner (${owners.length})`, lines);
    }

    if (command === 'addowner') {
      // .addowner nomor|nama|peran
      const [rawNum, name, role] = parsePipeArgs(text);
      const number = normalizePhone(rawNum);
      if (!number) {
        return `Gunakan: *${prefix}addowner <nomor>|<nama>|<peran_opsional>*\nContoh: *${prefix}addowner 628111222333|Budi|Administrator*`;
      }
      const added = db.addOwner({
        number,
        name: name || `Owner ${number.slice(-4)}`,
        role: role || 'Administrator',
        addedBy: senderNumber,
      });
      const avatarUrl = await fetchUserAvatarUrl(sock, toJid(added.number), added.number);
      const caption = section('Owner Tambahan Ditambahkan', [
        `Selamat datang @${added.number}!`,
        '',
        ...kvLines([
          ['Nama', `*${added.name}*`],
          ['Nomor', added.number],
          ['Status', added.status],
          ['Peran', added.role],
        ]),
      ]);
      try {
        const cardBuf = await renderEventCard({
          type: 'addowner',
          userName: added.name,
          userTag: added.number,
          role: added.role,
          roleKey: 'owner',
          avatarUrl,
        });
        return {
          text: caption,
          mentions: [toJid(added.number)],
          media: {
            type: 'image',
            buffer: cardBuf,
            mimeType: 'image/png',
            fileName: `neara-addowner-${added.number}.png`,
            caption,
          },
        };
      } catch {
        return { text: caption, mentions: [toJid(added.number)] };
      }
    }

    if (command === 'delowner') {
      const targetNum = normalizePhone(args[0] || text);
      if (!targetNum) {
        return `Gunakan: *${prefix}delowner <nomor_owner>*`;
      }
      const removed = db.removeOwner(targetNum);
      const avatarUrl = await fetchUserAvatarUrl(sock, toJid(removed.number), removed.number);
      const remainingRoleKey = db.isPremium(removed.number) ? 'premium' : 'user';
      const caption = `Owner tambahan *${removed.name}* (@${removed.number}) telah dihapus dari daftar owner. Good luck!`;
      try {
        const cardBuf = await renderEventCard({
          type: 'delowner',
          userName: removed.name,
          userTag: removed.number,
          roleKey: remainingRoleKey,
          avatarUrl,
        });
        return {
          text: caption,
          mentions: [toJid(removed.number)],
          media: {
            type: 'image',
            buffer: cardBuf,
            mimeType: 'image/png',
            fileName: `neara-delowner-${removed.number}.png`,
            caption,
          },
        };
      } catch {
        return { text: caption, mentions: [toJid(removed.number)] };
      }
    }

    if (command === 'broadcast' || command === 'bc') {
      if (!text) return `Gunakan: *${prefix}broadcast <pesan>*`;
      const recipients = db.read('users').filter((u) => u.promoOptIn === true);
      let sent = 0;
      if (sock && typeof sock.sendMessage === 'function') {
        for (const u of recipients) {
          try {
            await sock.sendMessage(toJid(u.number), {
              text: section('Broadcast Resmi Neara Bot', text),
            });
            sent++;
          } catch {
            // Skip unreachable
          }
        }
      } else {
        sent = recipients.length;
      }
      return `Broadcast diproses ke *${sent}* pengguna terdaftar dengan izin opt-in.`;
    }

    return null;
  },
};
