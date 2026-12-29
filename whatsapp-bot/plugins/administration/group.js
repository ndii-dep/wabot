'use strict';

const { section } = require('../../lib/formatter');
const { normalizePhone, toJid } = require('../../lib/helpers');
const { renderEventCard, markGroupEventSent, fetchUserAvatarUrl } = require('../../lib/canvas');
const { resolveRole } = require('../../system/permissions');
const { MAIN_OWNER } = require('../../settings');

function stripDeviceAndDomain(jid) {
  return String(jid || '').split(':')[0].split('@')[0].trim();
}

function unwrapMessageContent(rawMessage) {
  let m = rawMessage?.message || rawMessage;
  for (let i = 0; i < 6 && m && typeof m === 'object'; i++) {
    if (m.deviceSentMessage?.message) m = m.deviceSentMessage.message;
    else if (m.ephemeralMessage?.message) m = m.ephemeralMessage.message;
    else if (m.viewOnceMessage?.message) m = m.viewOnceMessage.message;
    else if (m.viewOnceMessageV2?.message) m = m.viewOnceMessageV2.message;
    else if (m.viewOnceMessageV2Extension?.message) m = m.viewOnceMessageV2Extension.message;
    else if (m.documentWithCaptionMessage?.message) m = m.documentWithCaptionMessage.message;
    else break;
  }
  return m && typeof m === 'object' ? m : null;
}

function extractContextInfo(rawMessage) {
  const m = unwrapMessageContent(rawMessage);
  if (!m) return null;
  return (
    m.extendedTextMessage?.contextInfo ||
    m.imageMessage?.contextInfo ||
    m.videoMessage?.contextInfo ||
    m.documentMessage?.contextInfo ||
    null
  );
}

function extractTargetCandidates(rawMessage, args, text) {
  const ctxInfo = extractContextInfo(rawMessage);
  const candidates = [];

  if (Array.isArray(ctxInfo?.mentionedJid) && ctxInfo.mentionedJid.length > 0) {
    candidates.push(...ctxInfo.mentionedJid);
  }
  if (ctxInfo?.participant) {
    candidates.push(ctxInfo.participant);
  }
  if (candidates.length === 0) {
    const rawArg = String(args[0] || text || '').trim();
    if (rawArg) {
      candidates.push(rawArg);
    }
  }
  return candidates;
}

function participantMatches(participant, candidate) {
  if (!participant || !candidate) return false;
  const candStr = String(candidate).trim();
  const candKey = stripDeviceAndDomain(candStr);
  const candDigits = normalizePhone(candKey);

  const fields = [participant.id, participant.phoneNumber, participant.lid].filter(Boolean);
  for (const field of fields) {
    const fieldStr = String(field).trim();
    const fieldKey = stripDeviceAndDomain(fieldStr);
    const fieldDigits = normalizePhone(fieldKey);
    if (fieldStr === candStr || (candKey && fieldKey === candKey)) return true;
    if (candDigits && fieldDigits && candDigits === fieldDigits) return true;
  }
  return false;
}

function formatGroupActionError(err, command) {
  const status = err?.output?.statusCode || err?.data?.statusCode || err?.status;
  const msg = String(err?.message || err || '').toLowerCase();

  if (status === 403 || msg.includes('forbidden') || msg.includes('not-authorized')) {
    return `Gagal menjalankan *${command}*: Bot tidak memiliki izin admin yang cukup di grup ini.`;
  }
  if (status === 404 || msg.includes('item-not-found')) {
    return `Gagal menjalankan *${command}*: Anggota tidak ditemukan atau sudah keluar dari grup.`;
  }
  if (msg.includes('internal-server-error') || status === 500) {
    return (
      `WhatsApp menolak perintah *${command}* sementara (internal-server-error).\n` +
      `Pastikan:\n` +
      `• Bot adalah *admin grup*\n` +
      `• Gunakan *reply pesan* atau *@tag* langsung pada anggota grup\n` +
      `• Target bukan pembuat grup (superadmin) atau sudah keluar`
    );
  }
  return `Gagal menjalankan *${command}*: ${err?.message || 'Terjadi kendala pada server WhatsApp.'}`;
}

module.exports = {
  name: 'group',
  description: 'Pengaturan grup WhatsApp: info grup, welcome, antilink, mute, add, kick, promote, dan demote.',
  command: ['groupinfo', 'setwelcome', 'antilink', 'grouplist', 'add', 'kick', 'promote', 'demote', 'testcard'],
  alias: ['gcinfo', 'groups'],
  category: 'Administration',
  permission: 'admin',
  commandPermissions: {
    grouplist: 'owner',
    testcard: 'owner',
    gcinfo: 'public',
    groupinfo: 'public',
  },
  async execute(ctx) {
    const { command, args, text, prefix, db, isGroup, chatId, group, sock, rawMessage } = ctx;

    if (command === 'grouplist' || command === 'groups') {
      const groups = db.read('groups');
      if (groups.length === 0) return section('Daftar Grup', 'Belum ada grup tercatat.');
      const lines = groups.map(
        (g, idx) =>
          `${idx + 1}. *${g.name}*\n   ID: \`${g.id}\` · Welcome: ${g.welcome ? 'Aktif' : 'Mati'} · Antilink: ${
            g.antilink ? 'Aktif' : 'Mati'
          }`
      );
      return section(`Daftar Grup (${groups.length})`, lines);
    }

    if (command === 'groupinfo' || command === 'gcinfo') {
      if (!isGroup && !args[0]) {
        return `Perintah ini digunakan di dalam grup atau dengan menyertakan ID grup.\nLihat daftar grup: *${prefix}grouplist*`;
      }
      const target = group || db.read('groups').find((g) => g.id === args[0]);
      if (!target) return 'Data grup tidak ditemukan.';
      return section('Informasi Grup', [
        `Nama: *${target.name}*`,
        `ID: \`${target.id}\``,
        `Welcome: ${target.welcome ? 'Aktif' : 'Nonaktif'}`,
        `Antilink: ${target.antilink ? 'Aktif' : 'Nonaktif'}`,
        `Anti-Spam: ${target.antispam ? 'Aktif' : 'Nonaktif'}`,
        `Mute: ${target.muted ? 'Ya' : 'Tidak'}`,
      ]);
    }

    if (command === 'antilink') {
      const state = String(args[0] || '').toLowerCase();
      if (!['on', 'off'].includes(state)) {
        return `Gunakan: *${prefix}antilink on* atau *${prefix}antilink off*`;
      }
      const groups = db.read('groups');
      const gId = isGroup ? chatId : groups[0]?.id;
      const idx = groups.findIndex((g) => g.id === gId);
      if (idx === -1) return 'Grup tidak ditemukan di database.';
      groups[idx].antilink = state === 'on';
      db.write('groups', groups);
      return `Fitur *antilink* pada grup *${groups[idx].name}* diubah menjadi *${
        groups[idx].antilink ? 'Aktif' : 'Nonaktif'
      }*.`;
    }

    if (command === 'setwelcome') {
      if (!text) return `Gunakan: *${prefix}setwelcome <pesan_sambutan>*`;
      db.updateSettings({ welcomeMessage: text });
      return `Pesan welcome berhasil diperbarui:\n${text}`;
    }

    if (command === 'testcard') {
      const validTypes = ['welcome', 'goodbye', 'promote', 'demote', 'kick', 'addowner', 'delowner', 'bot'];
      const validAuraRoles = ['admin', 'owner', 'user', 'premium', 'bot'];
      const chosenType = String(args[0] || 'welcome').toLowerCase();
      if (!validTypes.includes(chosenType)) {
        return (
          `Pilih tipe kartu: ${validTypes.map((t) => `\`${t}\``).join(', ')}\n` +
          `Aura opsional: ${validAuraRoles.map((r) => `\`${r}\``).join(', ')}\n` +
          `Contoh: \`${prefix}testcard welcome admin\` · \`${prefix}testcard bot\``
        );
      }
      const maybeAura = String(args[1] || '').toLowerCase();
      const explicitAura = validAuraRoles.includes(maybeAura) ? maybeAura : undefined;
      const nameArgs = explicitAura ? args.slice(2) : args.slice(1);
      const targetName =
        nameArgs.join(' ') ||
        (chosenType === 'bot' || explicitAura === 'bot' ? 'Neara Bot' : ctx.senderName || MAIN_OWNER.name);
      const targetTag = ctx.senderNumber || MAIN_OWNER.number;
      const resolvedAuraKey =
        explicitAura ||
        (chosenType === 'bot' ? 'bot' : resolveRole(targetTag, { isGroupAdmin: Boolean(ctx.isGroupAdmin) }).key);
      const avatarUrl =
        chosenType === 'bot' || explicitAura === 'bot'
          ? await fetchUserAvatarUrl(sock, sock?.user?.id, targetTag)
          : await fetchUserAvatarUrl(sock, toJid(targetTag), targetTag);

      const cardBuf = await renderEventCard({
        type: chosenType,
        userName: targetName,
        userTag: targetTag,
        groupName: group?.name || 'Neara Community',
        memberCount: 42,
        role: chosenType === 'addowner' ? 'Co-Owner' : undefined,
        roleKey: resolvedAuraKey,
        avatarUrl,
      });
      return {
        text: `Pratinjau kartu Canvas *${chosenType}* (aura: *${resolvedAuraKey}*) untuk @${targetTag}`,
        mentions: [toJid(targetTag)],
        media: {
          type: 'image',
          buffer: cardBuf,
          mimeType: 'image/png',
          fileName: `neara-${chosenType}-${resolvedAuraKey}.png`,
          caption: `Pratinjau kartu Canvas *${chosenType}* (aura: *${resolvedAuraKey}*) untuk @${targetTag}`,
        },
      };
    }

    if (command === 'add') {
      if (!isGroup) return `Perintah *${prefix}add* hanya dapat dijalankan di dalam grup.`;
      const candidates = extractTargetCandidates(rawMessage, args, text);
      if (candidates.length === 0) {
        return `Gunakan: *${prefix}add <nomor>* (contoh: *${prefix}add 6281234567890* atau reply pesan).`;
      }
      const digits = normalizePhone(candidates[0]);
      if (!digits || digits.length < 8 || digits.length > 15) {
        return `Nomor *${candidates[0]}* tidak valid. Gunakan format angka seperti *6281234567890*.`;
      }
      if (!sock || typeof sock.groupParticipantsUpdate !== 'function') {
        return `Aksi *add* untuk ${digits} memerlukan koneksi aktif Baileys di grup WhatsApp.`;
      }

      const botIdKey = stripDeviceAndDomain(sock.user?.id);
      const botLidKey = stripDeviceAndDomain(sock.user?.lid);
      const targetJid = toJid(digits);

      let metadata = null;
      if (typeof sock.groupMetadata === 'function') {
        try {
          metadata = await sock.groupMetadata(chatId);
        } catch {
          metadata = null;
        }
      }

      if (metadata && Array.isArray(metadata.participants)) {
        const botMember = metadata.participants.find(
          (p) =>
            (botIdKey && participantMatches(p, botIdKey)) ||
            (botLidKey && participantMatches(p, botLidKey))
        );
        if (botMember && !botMember.admin) {
          return `Bot harus menjadi *admin grup* terlebih dahulu untuk menambahkan anggota.`;
        }
        const alreadyIn = metadata.participants.find((p) => participantMatches(p, digits));
        if (alreadyIn) {
          return `Anggota *@${digits}* sudah berada di dalam grup ini.`;
        }
      }

      try {
        const updateRes = await sock.groupParticipantsUpdate(chatId, [targetJid], 'add');
        const itemStatus = Array.isArray(updateRes) ? String(updateRes[0]?.status || '200') : '200';
        if (itemStatus !== '200') {
          if (itemStatus === '403') {
            let inviteLine = '';
            if (typeof sock.groupInviteCode === 'function') {
              try {
                const code = await sock.groupInviteCode(chatId);
                if (code) inviteLine = `\nLink undangan grup: https://chat.whatsapp.com/${code}`;
              } catch {
                inviteLine = '';
              }
            }
            return `Gagal menambahkan *@${digits}*: pengaturan privasi nomor tersebut membatasi penambahan langsung.${inviteLine}`;
          }
          if (itemStatus === '408') {
            return `Nomor *@${digits}* baru saja keluar dari grup. Tunggu beberapa saat atau kirim link undangan grup.`;
          }
          if (itemStatus === '409') {
            return `Anggota *@${digits}* sudah berada di dalam grup ini.`;
          }
          if (itemStatus === '404') {
            return `Nomor *@${digits}* tidak ditemukan atau belum terdaftar di WhatsApp.`;
          }
          if (itemStatus === '401') {
            return `Bot tidak memiliki izin admin untuk menambahkan anggota ke grup ini.`;
          }
          return `WhatsApp menolak aksi *add* terhadap *@${digits}* (status ${itemStatus}).`;
        }

        markGroupEventSent(chatId, digits, 'welcome');
        const groupTitle = metadata?.subject || group?.name || 'Grup WhatsApp';
        const memberCount = Array.isArray(metadata?.participants) ? metadata.participants.length + 1 : undefined;
        const avatarUrl = await fetchUserAvatarUrl(sock, targetJid, digits);
        const targetRole = resolveRole(digits, { isGroupAdmin: false });
        const caption = `◈ *sᴇʟᴀᴍᴀᴛ ᴅᴀᴛᴀɴɢ*\n\n@${digits} berhasil ditambahkan ke *${groupTitle}*! Semoga betah ya.`;
        try {
          const cardBuf = await renderEventCard({
            type: 'welcome',
            userName: digits,
            userTag: digits,
            groupName: groupTitle,
            memberCount,
            roleKey: targetRole.key,
            avatarUrl,
          });
          return {
            text: caption,
            mentions: [targetJid],
            media: {
              type: 'image',
              buffer: cardBuf,
              mimeType: 'image/png',
              fileName: `neara-welcome-${digits}.png`,
              caption,
            },
          };
        } catch {
          return {
            text: caption,
            mentions: [targetJid],
          };
        }
      } catch (err) {
        return formatGroupActionError(err, 'add');
      }
    }

    if (['kick', 'promote', 'demote'].includes(command)) {
      if (!isGroup) return `Perintah *${prefix}${command}* hanya dapat dijalankan di dalam grup.`;
      const candidates = extractTargetCandidates(rawMessage, args, text);
      if (candidates.length === 0) {
        return `Gunakan: *${prefix}${command} @tag*, *${prefix}${command} <nomor>*, atau reply pesan anggota dengan *${prefix}${command}*.`;
      }
      if (!sock || typeof sock.groupParticipantsUpdate !== 'function') {
        const display = normalizePhone(candidates[0]) || candidates[0];
        return `Aksi *${command}* untuk ${display} memerlukan koneksi aktif Baileys di grup WhatsApp.`;
      }

      const actionMap = { kick: 'remove', promote: 'promote', demote: 'demote' };
      const botIdKey = stripDeviceAndDomain(sock.user?.id);
      const botLidKey = stripDeviceAndDomain(sock.user?.lid);
      const mainOwnerNum = normalizePhone(MAIN_OWNER.number);

      let targetJid = null;
      let targetLabel = normalizePhone(candidates[0]) || stripDeviceAndDomain(candidates[0]);
      let targetWasAdmin = false;
      let metadata = null;

      if (typeof sock.groupMetadata === 'function') {
        try {
          metadata = await sock.groupMetadata(chatId);
        } catch {
          metadata = null;
        }
      }

      if (metadata && Array.isArray(metadata.participants)) {
        const participants = metadata.participants;
        const botMember = participants.find(
          (p) =>
            (botIdKey && participantMatches(p, botIdKey)) ||
            (botLidKey && participantMatches(p, botLidKey))
        );
        if (botMember && !botMember.admin) {
          return `Bot harus menjadi *admin grup* terlebih dahulu untuk menjalankan *${prefix}${command}*.`;
        }

        const matched = participants.find((p) => participantMatches(p, candidates[0]));
        if (!matched) {
          return `Anggota *${targetLabel}* tidak ditemukan di dalam grup ini. Coba gunakan *@tag* atau *reply pesan* langsung.`;
        }

        // Always use the exact participant.id (supports both @s.whatsapp.net and @lid)
        targetJid = matched.id;
        targetLabel = normalizePhone(matched.phoneNumber || matched.id) || stripDeviceAndDomain(matched.id);
        targetWasAdmin = Boolean(matched.admin);

        if (
          command === 'kick' &&
          ((botIdKey && participantMatches(matched, botIdKey)) ||
            (botLidKey && participantMatches(matched, botLidKey)))
        ) {
          return 'Bot tidak dapat mengeluarkan dirinya sendiri dari grup.';
        }
        if (command === 'kick' && matched.admin === 'superadmin') {
          return 'Tidak dapat mengeluarkan pembuat grup (superadmin).';
        }
        if (
          (command === 'kick' || command === 'demote') &&
          mainOwnerNum &&
          participantMatches(matched, mainOwnerNum)
        ) {
          return `Tidak dapat menjalankan *${command}* terhadap Main Owner (${MAIN_OWNER.name}).`;
        }
      } else {
        const rawCand = String(candidates[0]).trim();
        if (rawCand.includes('@lid') || rawCand.includes('@s.whatsapp.net')) {
          targetJid = rawCand;
        } else {
          const digits = normalizePhone(rawCand);
          if (!digits) {
            return `Gunakan: *${prefix}${command} @tag*, *${prefix}${command} <nomor>*, atau reply pesan anggota.`;
          }
          if (command === 'kick' && digits === mainOwnerNum) {
            return `Tidak dapat menjalankan *${command}* terhadap Main Owner (${MAIN_OWNER.name}).`;
          }
          targetJid = toJid(digits);
          targetLabel = digits;
        }
      }

      try {
        const updateRes = await sock.groupParticipantsUpdate(chatId, [targetJid], actionMap[command]);
        const itemStatus = Array.isArray(updateRes) ? String(updateRes[0]?.status || '200') : '200';
        if (itemStatus !== '200') {
          if (itemStatus === '403') {
            return `Gagal menjalankan *${command}*: Bot tidak memiliki izin admin untuk anggota ini.`;
          }
          if (itemStatus === '404') {
            return `Gagal menjalankan *${command}*: Anggota *${targetLabel}* tidak ada di grup ini.`;
          }
          if (itemStatus === '406' || itemStatus === '409') {
            return `Permintaan *${command}* tidak dapat diproses (status ${itemStatus}).`;
          }
          return `WhatsApp menolak aksi *${command}* terhadap *${targetLabel}* (status ${itemStatus}).`;
        }
        markGroupEventSent(chatId, targetLabel, command);
        const groupTitle = metadata?.subject || group?.name || 'Grup WhatsApp';
        const avatarUrl = await fetchUserAvatarUrl(sock, targetJid, targetLabel);
        const targetIsGroupAdmin = command === 'promote' ? true : command === 'demote' ? false : Boolean(targetWasAdmin);
        const targetRole = resolveRole(targetLabel, { isGroupAdmin: targetIsGroupAdmin });
        const captionMap = {
          kick: `◈ *ᴅɪᴋᴇʟᴜᴀʀᴋᴀɴ*\n\n@${targetLabel} telah dikeluarkan dari *${groupTitle}*.`,
          promote: `◈ *ᴀᴅᴍɪɴ ʙᴀʀᴜ*\n\nSelamat @${targetLabel}! Kamu resmi menjadi Admin di *${groupTitle}*.`,
          demote: `◈ *ɢᴏᴏᴅ ʟᴜᴄᴋ*\n\nGood luck @${targetLabel}, status Admin di *${groupTitle}* telah dilepas.`,
        };
        const cardCaption = captionMap[command] || `Berhasil menjalankan *${command}* terhadap @${targetLabel}.`;
        try {
          const cardBuf = await renderEventCard({
            type: command,
            userName: targetLabel,
            userTag: targetLabel,
            groupName: groupTitle,
            roleKey: targetRole.key,
            avatarUrl,
          });
          return {
            text: cardCaption,
            mentions: [targetJid],
            media: {
              type: 'image',
              buffer: cardBuf,
              mimeType: 'image/png',
              fileName: `neara-${command}-${targetLabel}.png`,
              caption: cardCaption,
            },
          };
        } catch {
          return {
            text: cardCaption,
            mentions: [targetJid],
          };
        }
      } catch (err) {
        return formatGroupActionError(err, command);
      }
    }

    return null;
  },
};
