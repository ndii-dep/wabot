'use strict';

/**
 * Neara.js — Message Handler & Command Processing Center (replaces case.js)
 * Pipeline: otak.js -> Neara.js -> Plugin Manager -> Plugins -> Database
 */

const settings = require('./settings');
const db = require('./database/db');
const pluginManager = require('./system/pluginManager');
const { resolveRole, hasPermission, permissionDeniedMessage } = require('./system/permissions');
const { checkRateLimit, containsWhatsAppInviteLink } = require('./system/security');
const { formatUserError } = require('./system/errorHandler');
const logger = require('./system/logger');
const { normalizePhone, extractCommandText } = require('./lib/helpers');

const MAX_TRACKED_SENT_IDS = 500;
const sentMessageIds = new Set();

function trackSentMessageId(id) {
  if (!id) return;
  sentMessageIds.add(String(id));
  if (sentMessageIds.size > MAX_TRACKED_SENT_IDS) {
    const oldest = sentMessageIds.values().next().value;
    if (oldest) sentMessageIds.delete(oldest);
  }
}

function isBotSentMessage(id) {
  return Boolean(id) && sentMessageIds.has(String(id));
}

function matchPrefix(text, activePrefix) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return null;
  if (activePrefix && trimmed.startsWith(activePrefix)) {
    return { prefix: activePrefix, withoutPrefix: trimmed.slice(activePrefix.length).trim() };
  }
  return null;
}

function matchFaqAutoReply(text) {
  const lower = String(text || '').toLowerCase().trim();
  if (!lower || lower.length < 4) return null;
  const faqs = db.read('faq');
  for (const item of faqs) {
    if (Array.isArray(item.keywords) && item.keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
      return `*Auto-Reply CS · ${item.question}*\n\n${item.answer}\n\n_Neara Bot · Dekat Meski Jauh_`;
    }
  }
  return null;
}

/**
 * Handle an incoming WhatsApp message (works for both real Baileys events and headless web/test calls).
 * @returns {Promise<{ handled: boolean, reply: string|null, command?: string, plugin?: string, meta?: object }>}
 */
async function handleMessage(rawMessage, runtime = {}) {
  const {
    senderNumber: overrideSender,
    senderName: overrideName,
    chatId: overrideChatId,
    isGroup: overrideIsGroup,
    isGroupAdmin = false,
    sock = null,
    aiClient = null,
    silentSend = false,
  } = runtime;

  const text = extractCommandText(rawMessage);
  if (!text) {
    return { handled: false, reply: null };
  }

  // Extract sender & chat metadata from Baileys message or runtime override
  const key = rawMessage?.key || {};
  const isFromMe = Boolean(key.fromMe);

  // Prevent infinite loops: never re-process messages sent by this bot itself
  if (isFromMe && isBotSentMessage(key.id)) {
    return { handled: false, reply: null, meta: { skipped: 'bot_echo' } };
  }

  const chatId = overrideChatId || key.remoteJid || '6285800650661@s.whatsapp.net';
  const isGroup = overrideIsGroup !== undefined ? Boolean(overrideIsGroup) : String(chatId).endsWith('@g.us');
  const connectedPhone = sock?.user?.id ? sock.user.id.split(':')[0].split('@')[0] : '';
  const connectedLid = sock?.user?.lid ? sock.user.lid.split(':')[0].split('@')[0] : '';
  const participantCandidate = key.participantAlt || key.participant;
  const dmCandidate = key.remoteJidAlt || key.remoteJid;
  const rawSender =
    overrideSender ||
    (isFromMe ? connectedPhone || settings.mainOwnerNumber : isGroup ? participantCandidate : dmCandidate) ||
    settings.mainOwnerNumber;
  const senderDigits = normalizePhone(rawSender);
  const isConnectedLid = Boolean(connectedLid && String(rawSender).split(':')[0].split('@')[0] === connectedLid);
  const senderNumber = isConnectedLid && connectedPhone ? normalizePhone(connectedPhone) : senderDigits;
  const senderName =
    overrideName ||
    (isFromMe ? sock?.user?.name || settings.botName : rawMessage?.pushName) ||
    senderNumber;

  const sendReply = async (replyText) => {
    if (!replyText) return;
    if (sock && !silentSend && typeof sock.sendMessage === 'function') {
      const sent = await sock.sendMessage(
        chatId,
        { text: replyText },
        rawMessage?.key ? { quoted: rawMessage } : undefined
      );
      trackSentMessageId(sent?.key?.id);
    }
  };

  const sendMedia = async (payload) => {
    if (!payload) return null;
    if (sock && !silentSend && typeof sock.sendMessage === 'function') {
      const sent = await sock.sendMessage(
        chatId,
        payload,
        rawMessage?.key ? { quoted: rawMessage } : undefined
      );
      trackSentMessageId(sent?.key?.id);
      return sent;
    }
    return null;
  };

  // Register/touch user & group in database
  const user = db.ensureUser(senderNumber, senderName);
  const group = isGroup ? db.ensureGroup(chatId, runtime.groupName || 'Grup WhatsApp') : null;
  const role = resolveRole(senderNumber, { isGroupAdmin });
  const botSettings = db.getSettings();
  const activePrefix = botSettings.prefix || settings.prefix;

  // Respect owner-configurable handleSelfMessages toggle
  if (isFromMe && botSettings.handleSelfMessages === false) {
    return { handled: false, reply: null, meta: { skipped: 'self_disabled' } };
  }

  // Strict SELF mode guard: silently ignore ALL non-owner traffic on live WhatsApp
  // (prevents FAQ auto-reply spam, anti-link spam, unknown-command spam, and "mode self" reply loops)
  const isAuthorizedInSelf = isFromMe || role.isOwner;
  if (botSettings.mode === 'self' && !isAuthorizedInSelf) {
    if (sock && !silentSend) {
      return { handled: false, reply: null, meta: { skipped: 'self_mode', senderNumber } };
    }
  }

  // Group anti-link check for non-admin/non-owner (skip bot's own messages & self mode)
  if (
    botSettings.mode !== 'self' &&
    !isFromMe &&
    isGroup &&
    group?.antilink &&
    !role.isAdmin &&
    !role.isOwner &&
    containsWhatsAppInviteLink(text)
  ) {
    const warnMsg =
      `*Keamanan Grup*\n\nTautan undangan grup terdeteksi dari ${senderName} (${senderNumber}). Mohon patuhi aturan grup.`;
    await sendReply(warnMsg);
    return {
      handled: true,
      reply: warnMsg,
      meta: { action: 'antilink_warning', senderNumber },
    };
  }

  // Parse command prefix
  const parsed = matchPrefix(text, activePrefix);
  if (!parsed || !parsed.withoutPrefix) {
    // Customer Service auto-reply FAQ (public mode & non-command incoming messages only)
    if (botSettings.mode !== 'self' && !isFromMe && botSettings.autoReplyFaq !== false) {
      const faqReply = matchFaqAutoReply(text);
      if (faqReply) {
        await sendReply(faqReply);
        return {
          handled: true,
          reply: faqReply,
          meta: { action: 'faq_autoreply', senderNumber },
        };
      }
    }
    return { handled: false, reply: null };
  }

  // Split command and arguments
  const tokens = parsed.withoutPrefix.split(/\s+/);
  const command = tokens[0].toLowerCase();
  const args = tokens.slice(1);
  const q = parsed.withoutPrefix.slice(tokens[0].length).trim();

  // Check bot mode (self = owner/fromMe only; silent on live WA, explicit notice in web simulator)
  if (botSettings.mode === 'self' && !isAuthorizedInSelf) {
    const selfMsg = 'Neara Bot sedang dalam mode *self* (hanya dapat diakses oleh Owner).';
    if (!sock) {
      return { handled: true, reply: selfMsg, command, meta: { blocked: 'self_mode' } };
    }
    return { handled: false, reply: null, command, meta: { skipped: 'self_mode' } };
  }

  // Check banned user
  if (db.isBanned(senderNumber)) {
    const banMsg = 'Akun Anda sedang dibatasi oleh administrator Neara Bot.';
    await sendReply(banMsg);
    return { handled: true, reply: banMsg, command, meta: { blocked: 'banned' } };
  }

  // Check rate limit (exempt owners)
  if (botSettings.antiSpam !== false && !role.isOwner) {
    const rl = checkRateLimit(senderNumber);
    if (!rl.allowed) {
      const msg = `Terlalu banyak permintaan. Mohon tunggu *${rl.retryAfterSec} detik* lalu coba kembali.`;
      await sendReply(msg);
      return { handled: true, reply: msg, command, meta: { blocked: 'rate_limit' } };
    }
  }

  // Resolve plugin via Plugin Manager
  const { plugin, disabled } = pluginManager.findByCommand(command);
  if (!plugin) {
    const unknownMsg = `Perintah *${activePrefix}${command}* tidak ditemukan.\nKetik *${activePrefix}menu* untuk melihat seluruh fitur yang tersedia.`;
    await sendReply(unknownMsg);
    return { handled: true, reply: unknownMsg, command, meta: { unknownCommand: true } };
  }

  if (disabled) {
    const disabledMsg = `Plugin *${plugin.name}* sedang dinonaktifkan sementara oleh administrator.`;
    await sendReply(disabledMsg);
    return { handled: true, reply: disabledMsg, command, plugin: plugin.name, meta: { disabled: true } };
  }

  // Check per-command or plugin-level permission
  const requiredPerm = (plugin.commandPermissions && plugin.commandPermissions[command]) || plugin.permission;
  if (!hasPermission(requiredPerm, role)) {
    const denied = permissionDeniedMessage(requiredPerm);
    await sendReply(denied);
    return {
      handled: true,
      reply: denied,
      command,
      plugin: plugin.name,
      meta: { blocked: 'permission_denied', requiredPerm },
    };
  }

  // Update XP & command count stats
  db.incrementCommandStat();
  const nextXp = (user.xp || 0) + 10;
  const nextLevel = Math.floor(nextXp / 200) + 1;
  db.updateUser(senderNumber, {
    xp: nextXp,
    level: Math.max(user.level || 1, nextLevel),
    commandCount: (user.commandCount || 0) + 1,
    lastSeen: new Date().toISOString(),
  });

  // Build execution context for the plugin
  const ctx = {
    command,
    args,
    text: q,
    prefix: activePrefix,
    senderNumber,
    senderName,
    chatId,
    isGroup,
    isGroupAdmin,
    role,
    user: db.ensureUser(senderNumber, senderName),
    group,
    settings,
    botSettings,
    db,
    pluginManager,
    logger,
    sock,
    aiClient,
    rawMessage,
    reply: sendReply,
    sendMedia,
  };

  try {
    logger.info('COMMAND', `${senderName} (${role.key}) -> ${activePrefix}${command} ${q}`.trim());
    const result = await plugin.execute(ctx);

    let replyText = null;
    let mediaPreview = null;
    let contactsPreview = null;
    let buttons = null;

    if (typeof result === 'string') {
      replyText = result;
      await sendReply(replyText);
    } else if (result && typeof result === 'object') {
      replyText = typeof result.text === 'string' ? result.text : null;
      buttons = Array.isArray(result.buttons) ? result.buttons : null;

      // Deliver native WhatsApp contact card (vCard) when returned by plugin (e.g. .owner)
      if (result.contacts && Array.isArray(result.contacts.contacts) && result.contacts.contacts.length > 0) {
        const contactItems = result.contacts.contacts
          .filter((c) => c && typeof c.vcard === 'string')
          .map((c) => ({ vcard: c.vcard }));
        if (contactItems.length > 0) {
          await sendMedia({
            contacts: {
              displayName: String(result.contacts.displayName || 'Kontak Neara Bot'),
              contacts: contactItems,
            },
          });
          contactsPreview = {
            displayName: String(result.contacts.displayName || 'Kontak Neara Bot'),
            contacts: result.contacts.contacts.map((c) => ({
              displayName: String(c.displayName || c.name || 'Kontak'),
              number: String(c.number || ''),
              role: String(c.role || ''),
              vcard: String(c.vcard || ''),
            })),
          };
        }
      }

      // Deliver actual WhatsApp file/sticker/image/video/document when returned by plugin
      const mentionList = Array.isArray(result.mentions) ? result.mentions.filter(Boolean) : undefined;
      let mediaCaption = null;
      if (result.media && result.media.buffer) {
        const { type, buffer, mimeType, fileName, caption } = result.media;
        mediaCaption = caption || replyText || null;
        if (type === 'sticker') {
          await sendMedia({ sticker: buffer });
        } else if (type === 'image') {
          await sendMedia({
            image: buffer,
            caption: mediaCaption || undefined,
            ...(mentionList ? { mentions: mentionList } : {}),
          });
          if (mediaCaption) replyText = result.keepTextWithMedia ? replyText : null;
        } else if (type === 'video') {
          await sendMedia({
            video: buffer,
            mimetype: mimeType || 'video/mp4',
            caption: mediaCaption || undefined,
            ...(mentionList ? { mentions: mentionList } : {}),
          });
          if (mediaCaption) replyText = result.keepTextWithMedia ? replyText : null;
        } else if (type === 'document') {
          await sendMedia({
            document: buffer,
            mimetype: mimeType || 'application/octet-stream',
            fileName: fileName || 'file',
            caption: mediaCaption || undefined,
            ...(mentionList ? { mentions: mentionList } : {}),
          });
        }

        // Only serialize safe preview data for the web control panel
        if (Buffer.isBuffer(buffer) && buffer.length <= 4 * 1024 * 1024) {
          mediaPreview = {
            type,
            mimeType: mimeType || 'application/octet-stream',
            fileName: fileName || (type === 'sticker' ? 'sticker.webp' : 'file'),
            size: buffer.length,
            dataUrl: `data:${mimeType || 'application/octet-stream'};base64,${buffer.toString('base64')}`,
            ...(mediaCaption ? { caption: mediaCaption } : {}),
          };
        }
      }

      if (replyText) {
        const skipTextOnLive = Boolean(result.silentTextOnLive && sock && !silentSend && result.media);
        if (!skipTextOnLive) {
          if (mentionList && sock && !silentSend && typeof sock.sendMessage === 'function') {
            const sent = await sock.sendMessage(
              chatId,
              { text: replyText, mentions: mentionList },
              rawMessage?.key ? { quoted: rawMessage } : undefined
            );
            trackSentMessageId(sent?.key?.id);
          } else {
            await sendReply(replyText);
          }
        }
      }

      return {
        handled: true,
        reply: replyText || mediaCaption || null,
        command,
        plugin: plugin.name,
        media: mediaPreview,
        contacts: contactsPreview,
        buttons,
        ...(mentionList ? { mentions: mentionList } : {}),
        meta: {
          role: role.key,
          permission: requiredPerm,
          data: result && typeof result === 'object' ? result.data || null : null,
        },
      };
    }

    return {
      handled: true,
      reply: replyText,
      command,
      plugin: plugin.name,
      media: mediaPreview,
      contacts: contactsPreview,
      buttons,
      meta: {
        role: role.key,
        permission: requiredPerm,
        data: result && typeof result === 'object' ? result.data || null : null,
      },
    };
  } catch (err) {
    const errReply = formatUserError(err, command);
    await sendReply(errReply);
    return {
      handled: true,
      reply: errReply,
      command,
      plugin: plugin.name,
      meta: { error: true, message: err?.message || String(err) },
    };
  }
}

module.exports = {
  handleMessage,
  matchPrefix,
  matchFaqAutoReply,
  trackSentMessageId,
  isBotSentMessage,
};
