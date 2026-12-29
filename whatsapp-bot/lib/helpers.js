'use strict';

const crypto = require('crypto');

function normalizePhone(input) {
  if (!input) return '';
  let digits = String(input).replace(/@s\.whatsapp\.net$/i, '').replace(/[^0-9]/g, '');
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  }
  return digits;
}

function toJid(phone) {
  const clean = normalizePhone(phone);
  return clean ? `${clean}@s.whatsapp.net` : '';
}

function generateId(prefix = 'ID') {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  const stamp = Date.now().toString(36).toUpperCase().slice(-4);
  return `${prefix}-${stamp}${rand}`;
}

function parsePipeArgs(rawText) {
  return String(rawText || '')
    .split('|')
    .map((part) => part.trim());
}

function parseDurationMs(input) {
  const raw = String(input || '').trim().toLowerCase();
  const match = raw.match(/^(\d+)\s*(s|d|sec|detik|m|min|menit|h|j|jam|day|hari)$/);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = match[2];
  if (!Number.isFinite(value) || value <= 0) return null;

  if (['s', 'd', 'sec', 'detik'].includes(unit)) return value * 1000;
  if (['m', 'min', 'menit'].includes(unit)) return value * 60 * 1000;
  if (['h', 'j', 'jam'].includes(unit)) return value * 60 * 60 * 1000;
  if (['day', 'hari'].includes(unit)) return value * 24 * 60 * 60 * 1000;
  return null;
}

function pickRandom(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list[Math.floor(Math.random() * list.length)];
}

function clamp(num, min, max) {
  return Math.min(Math.max(num, min), max);
}

function extractCommandText(msg) {
  if (!msg) return '';
  if (typeof msg === 'string') return msg.trim();
  let m = msg.message || msg;

  // Iteratively unwrap WhatsApp container wrappers (including deviceSentMessage on linked devices/self-chat)
  for (let i = 0; i < 6 && m && typeof m === 'object'; i++) {
    if (m.deviceSentMessage?.message) {
      m = m.deviceSentMessage.message;
    } else if (m.ephemeralMessage?.message) {
      m = m.ephemeralMessage.message;
    } else if (m.viewOnceMessage?.message) {
      m = m.viewOnceMessage.message;
    } else if (m.viewOnceMessageV2?.message) {
      m = m.viewOnceMessageV2.message;
    } else if (m.viewOnceMessageV2Extension?.message) {
      m = m.viewOnceMessageV2Extension.message;
    } else if (m.documentWithCaptionMessage?.message) {
      m = m.documentWithCaptionMessage.message;
    } else if (m.editedMessage?.message?.protocolMessage?.editedMessage) {
      m = m.editedMessage.message.protocolMessage.editedMessage;
    } else {
      break;
    }
  }

  if (!m || typeof m !== 'object') return '';

  // Modern WhatsApp Native Flow button / list reply (checked first!)
  const nfr = m.interactiveResponseMessage?.nativeFlowResponseMessage;
  if (nfr?.paramsJson) {
    try {
      const parsed = typeof nfr.paramsJson === 'string' ? JSON.parse(nfr.paramsJson) : nfr.paramsJson;
      const candidate = parsed?.id || parsed?.selectedId || parsed?.rowId || parsed?.command;
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    } catch {
      // ignore malformed JSON
    }
  }
  if (m.interactiveResponseMessage?.body?.text) {
    return m.interactiveResponseMessage.body.text.trim();
  }

  if (m.buttonsResponseMessage?.selectedButtonId) {
    return m.buttonsResponseMessage.selectedButtonId.trim();
  }
  if (m.templateButtonReplyMessage?.selectedId) {
    return m.templateButtonReplyMessage.selectedId.trim();
  }
  if (m.listResponseMessage?.singleSelectReply?.selectedRowId) {
    return m.listResponseMessage.singleSelectReply.selectedRowId.trim();
  }
  if (m.conversation) return m.conversation.trim();
  if (m.extendedTextMessage?.text) return m.extendedTextMessage.text.trim();
  if (m.imageMessage?.caption) return m.imageMessage.caption.trim();
  if (m.videoMessage?.caption) return m.videoMessage.caption.trim();
  return '';
}

module.exports = {
  normalizePhone,
  toJid,
  generateId,
  parsePipeArgs,
  parseDurationMs,
  pickRandom,
  clamp,
  extractCommandText,
};
