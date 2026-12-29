'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const { promisify } = require('util');
const { section, kvLines } = require('../../lib/formatter');
const { generateId } = require('../../lib/helpers');
const { writeExifToWebp, DEFAULT_PACKNAME, DEFAULT_AUTHOR } = require('../../lib/exif');

const execFileAsync = promisify(execFile);

// Temporary per-user media memory so users can combine photo/video + audio smoothly
const userMediaCache = new Map();

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapLines(text, maxCharsPerLine) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + ' ' + w).length <= maxCharsPerLine) {
      current = current + ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Clean square text sticker with tiny subtle "Neara Bot" corner mark
 */
function buildSquareTextSvg(caption) {
  const safe = String(caption || '').trim().slice(0, 80);
  const lines = wrapLines(safe, 13).slice(0, 5);
  const fontSize =
    lines.length >= 5 ? 42 : lines.length === 4 ? 48 : lines.length === 3 ? 54 : lines.length === 2 ? 62 : 70;
  const lineHeight = Math.round(fontSize * 1.24);
  const startY = 246 - ((lines.length - 1) * lineHeight) / 2;

  const tspans = lines
    .map(
      (line, idx) =>
        `<text x="256" y="${startY + idx * lineHeight}" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${fontSize}" fill="#0F172A">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect x="0" y="0" width="512" height="512" fill="#FFFFFF"/>
  <rect x="14" y="14" width="484" height="484" fill="#F8FAF9" stroke="#CBD5E1" stroke-width="2"/>
  ${tspans}
  <text x="482" y="486" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-weight="600" font-size="13" fill="#64748B" opacity="0.72">neara bot</text>
</svg>`;
}

/**
 * Estimate glyph width in Liberation Sans Narrow for accurate justified Brat layout
 */
function estimateWordWidth(word, fontSize) {
  let width = 0;
  for (const ch of String(word || '')) {
    if ("iljtfrI!'.,:;|".includes(ch)) width += 0.25;
    else if ('mwMW'.includes(ch)) width += 0.68;
    else if ('abcdeghknopquvxyzs0123456789'.includes(ch)) width += 0.46;
    else if (ch === ' ') width += 0.22;
    else width += 0.50;
  }
  return width * fontSize;
}

/**
 * Compute authentic Brat layout matching bratgenerator.com:
 * - Single word (photo 091800): huge, condensed, left-aligned, vertically centered
 * - Multi-word (photo 091746): condensed, full-width justified lines filling the square
 */
function computeBratLayout(caption) {
  const words = String(caption || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .slice(0, 20);

  if (words.length === 0) {
    return { words: [], fontSize: 120, placements: [], blurSigma: 2.2 };
  }

  const padX = 22;
  const padY = 28;
  const usableW = 512 - padX * 2; // 468px
  const usableH = 512 - padY * 2; // 456px

  // Single-word layout (matches Screenshot 091800: big left-aligned tall blurred word)
  if (words.length === 1) {
    const word = words[0];
    const baseW = Math.max(0.5, estimateWordWidth(word, 1));
    const maxByWidth = (usableW * 0.88) / baseW;
    const fontSize = Math.min(260, Math.max(72, Math.floor(maxByWidth)));
    const baselineY = Math.round(256 + fontSize * 0.22);
    return {
      words,
      fontSize,
      placements: [{ word, x: 18, y: baselineY, anchor: 'start' }],
      blurSigma: fontSize >= 150 ? 2.4 : 1.9,
      scaleY: 1.18,
    };
  }

  // Multi-word justified layout (matches Screenshot 091746)
  let best = null;
  for (let fs = 160; fs >= 38; fs -= 2) {
    const minGap = fs * 0.36;
    const lineHeight = fs * 1.07;
    const lines = [];
    let current = [];
    let currentW = 0;

    for (const w of words) {
      const ww = estimateWordWidth(w, fs);
      const needed = current.length === 0 ? ww : currentW + minGap + ww;
      if (current.length > 0 && needed > usableW) {
        lines.push(current);
        current = [{ word: w, width: ww }];
        currentW = ww;
      } else {
        current.push({ word: w, width: ww });
        currentW = needed;
      }
    }
    if (current.length > 0) lines.push(current);

    const totalH = lines.length * lineHeight;
    if (totalH <= usableH) {
      best = { fs, lines, lineHeight, totalH };
      break;
    }
  }

  if (!best) {
    const fs = 38;
    best = {
      fs,
      lineHeight: fs * 1.06,
      totalH: usableH,
      lines: [words.map((w) => ({ word: w, width: estimateWordWidth(w, fs) }))],
    };
  }

  const { fs, lines, lineHeight, totalH } = best;
  const startY = Math.round((512 - totalH) / 2 + fs * 0.80);
  const placements = [];

  lines.forEach((line, lineIdx) => {
    const y = Math.round(startY + lineIdx * lineHeight);
    if (line.length === 1) {
      placements.push({ word: line[0].word, x: padX, y, anchor: 'start' });
    } else if (line.length === 2) {
      placements.push({ word: line[0].word, x: padX, y, anchor: 'start' });
      placements.push({ word: line[1].word, x: 512 - padX, y, anchor: 'end' });
    } else {
      const totalWordW = line.reduce((s, item) => s + item.width, 0);
      const gap = (usableW - totalWordW) / (line.length - 1);
      let cursorX = padX;
      line.forEach((item, wIdx) => {
        if (wIdx === 0) {
          placements.push({ word: item.word, x: padX, y, anchor: 'start' });
        } else if (wIdx === line.length - 1) {
          placements.push({ word: item.word, x: 512 - padX, y, anchor: 'end' });
        } else {
          placements.push({ word: item.word, x: Math.round(cursorX + item.width / 2), y, anchor: 'middle' });
        }
        cursorX += item.width + gap;
      });
    }
  });

  const blurSigma = fs >= 110 ? 2.1 : fs >= 78 ? 1.8 : 1.5;
  return { words, fontSize: fs, placements, blurSigma, scaleY: 1.12 };
}

/**
 * Render a Brat text SVG layer showing the first `visibleCount` words in their exact layout positions.
 */
function buildBratTextLayerSvg(layout, visibleCount) {
  const count = visibleCount === undefined ? layout.placements.length : visibleCount;
  const visible = layout.placements.slice(0, count);
  const scaleY = layout.scaleY || 1.12;
  const textEls = visible
    .map((p) => {
      const scaledY = Math.round(p.y / scaleY);
      return `<text x="${p.x}" y="${scaledY}" text-anchor="${p.anchor}" font-family="Liberation Sans Narrow, Arial Narrow, Liberation Sans, Arial, sans-serif" font-weight="400" font-size="${layout.fontSize}" fill="#000000">${escapeXml(p.word)}</text>`;
    })
    .join('\n  ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect x="0" y="0" width="512" height="512" fill="#FFFFFF"/>
  <g transform="scale(1, ${scaleY})">
    ${textEls}
  </g>
</svg>`;
}

/**
 * Tiny crisp unblurred corner mark for Brat stickers
 */
function buildBratCornerMarkSvg() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <text x="492" y="496" text-anchor="end" font-family="Liberation Sans, Arial, sans-serif" font-weight="500" font-size="11" fill="#94A3B8" opacity="0.62">neara bot</text>
</svg>`;
}

/**
 * Render a single Brat frame buffer (PNG or raw RGBA) with authentic soft Gaussian blur via Sharp
 */
async function renderBratFramePng(layout, visibleCount) {
  const sharp = require('sharp');
  const textSvg = buildBratTextLayerSvg(layout, visibleCount);
  const markSvg = buildBratCornerMarkSvg();

  const blurredBase = await sharp(Buffer.from(textSvg, 'utf8'))
    .resize(512, 512)
    .blur(layout.blurSigma || 1.8)
    .png()
    .toBuffer();

  return await sharp(blurredBase)
    .composite([{ input: Buffer.from(markSvg, 'utf8'), top: 0, left: 0 }])
    .png()
    .toBuffer();
}

async function renderBratStickerWebp(caption, meta) {
  const sharp = require('sharp');
  const layout = computeBratLayout(caption);
  const pngBuf = await renderBratFramePng(layout, layout.placements.length);
  const rawWebp = await sharp(pngBuf).webp({ quality: 92, effort: 4 }).toBuffer();
  return writeExifToWebp(rawWebp, { ...meta, width: 512, height: 512 });
}

/**
 * Tiny subtle watermark overlay SVG for square photo stickers
 */
function buildCornerWatermarkSvg() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect x="394" y="468" width="102" height="28" rx="4" fill="#0F172A" fill-opacity="0.45"/>
  <text x="445" y="486" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="600" font-size="12" fill="#FFFFFF" opacity="0.92">neara bot</text>
</svg>`;
}

function getStickerMeta(db) {
  const s = db?.getSettings ? db.getSettings() : {};
  return {
    packname: s.stickerPackname || DEFAULT_PACKNAME,
    author: s.stickerAuthor || DEFAULT_AUTHOR,
  };
}

async function svgToWebpSticker(svgString, meta) {
  const sharp = require('sharp');
  const rawWebp = await sharp(Buffer.from(svgString, 'utf8'))
    .resize(512, 512, { fit: 'cover' })
    .webp({ quality: 92, effort: 4 })
    .toBuffer();
  return writeExifToWebp(rawWebp, { ...meta, width: 512, height: 512 });
}

async function imageBufferToSquareSticker(imageBuffer, meta) {
  const sharp = require('sharp');
  const watermark = Buffer.from(buildCornerWatermarkSvg(), 'utf8');
  const rawWebp = await sharp(imageBuffer)
    .resize(512, 512, { fit: 'cover', position: 'centre' })
    .composite([{ input: watermark, top: 0, left: 0 }])
    .webp({ quality: 88, effort: 4 })
    .toBuffer();
  return writeExifToWebp(rawWebp, { ...meta, width: 512, height: 512 });
}

async function createTempDir() {
  return fs.promises.mkdtemp(path.join(os.tmpdir(), 'neara-stk-'));
}

async function cleanupDir(dir) {
  try {
    await fs.promises.rm(dir, { recursive: true, force: true });
  } catch {
    // ignore cleanup error
  }
}

async function renderBratVideoWebp(caption, meta, outputFormat = 'webp') {
  const layout = computeBratLayout(caption);
  if (layout.words.length === 0) throw new Error('Teks bratvid tidak boleh kosong.');

  const dir = await createTempDir();
  try {
    // Render word-by-word reveal using the EXACT final justified coordinates (Photo 091746 style)
    const frameCount = layout.placements.length;
    for (let i = 0; i < frameCount; i++) {
      const pngBuf = await renderBratFramePng(layout, i + 1);
      const framePath = path.join(dir, `frame_${String(i).padStart(3, '0')}.png`);
      await fs.promises.writeFile(framePath, pngBuf);
    }

    // Hold the completed final frame longer so the full phrase can be read clearly
    const finalSrc = path.join(dir, `frame_${String(frameCount - 1).padStart(3, '0')}.png`);
    const holdFrames = 3;
    for (let extra = 0; extra < holdFrames; extra++) {
      await fs.promises.copyFile(
        finalSrc,
        path.join(dir, `frame_${String(frameCount + extra).padStart(3, '0')}.png`)
      );
    }

    const inputPattern = path.join(dir, 'frame_%03d.png');
    if (outputFormat === 'mp4') {
      const outMp4 = path.join(dir, 'bratvid.mp4');
      await execFileAsync('ffmpeg', [
        '-y',
        '-framerate', '2.4',
        '-i', inputPattern,
        '-vf', 'scale=512:512,format=yuv420p',
        '-c:v', 'libx264',
        '-movflags', '+faststart',
        outMp4,
      ]);
      const buf = await fs.promises.readFile(outMp4);
      return { buffer: buf, mimeType: 'video/mp4', ext: 'mp4', type: 'video' };
    }

    const outWebp = path.join(dir, 'bratvid.webp');
    await execFileAsync('ffmpeg', [
      '-y',
      '-framerate', '2.4',
      '-i', inputPattern,
      '-vcodec', 'libwebp',
      '-loop', '0',
      '-an',
      '-vsync', '0',
      '-q:v', '78',
      '-vf', 'scale=512:512',
      outWebp,
    ]);
    const raw = await fs.promises.readFile(outWebp);
    const tagged = writeExifToWebp(raw, { ...meta, width: 512, height: 512 });
    return { buffer: tagged, mimeType: 'image/webp', ext: 'webp', type: 'sticker' };
  } finally {
    await cleanupDir(dir);
  }
}

async function convertVideoBufferToSticker(videoBuffer, meta) {
  const dir = await createTempDir();
  try {
    const inFile = path.join(dir, 'input.mp4');
    const outFile = path.join(dir, 'sticker.webp');
    await fs.promises.writeFile(inFile, videoBuffer);

    await execFileAsync('ffmpeg', [
      '-y',
      '-i', inFile,
      '-t', '6',
      '-vf', 'crop=min(iw\\,ih):min(iw\\,ih),scale=512:512,fps=12',
      '-vcodec', 'libwebp',
      '-lossless', '0',
      '-q:v', '65',
      '-loop', '0',
      '-preset', 'default',
      '-an',
      '-vsync', '0',
      outFile,
    ]);

    const raw = await fs.promises.readFile(outFile);
    return writeExifToWebp(raw, { ...meta, width: 512, height: 512 });
  } finally {
    await cleanupDir(dir);
  }
}

async function mergeMediaWithAudio({ visualBuffer, visualType, audioBuffer }) {
  const dir = await createTempDir();
  try {
    const visualPath = path.join(dir, visualType === 'video' ? 'visual.mp4' : 'visual.png');
    const audioPath = path.join(dir, 'audio.ogg');
    const outPath = path.join(dir, 'sticker_audio.mp4');

    if (visualType === 'image') {
      const sharp = require('sharp');
      const wm = Buffer.from(buildCornerWatermarkSvg(), 'utf8');
      await sharp(visualBuffer)
        .resize(512, 512, { fit: 'cover', position: 'centre' })
        .composite([{ input: wm, top: 0, left: 0 }])
        .png()
        .toFile(visualPath);
    } else {
      await fs.promises.writeFile(visualPath, visualBuffer);
    }
    await fs.promises.writeFile(audioPath, audioBuffer);

    const args =
      visualType === 'image'
        ? [
            '-y',
            '-loop', '1',
            '-i', visualPath,
            '-i', audioPath,
            '-t', '10',
            '-vf', 'scale=512:512,format=yuv420p',
            '-c:v', 'libx264',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-shortest',
            '-movflags', '+faststart',
            outPath,
          ]
        : [
            '-y',
            '-stream_loop', '-1',
            '-i', visualPath,
            '-i', audioPath,
            '-t', '10',
            '-map', '0:v:0',
            '-map', '1:a:0',
            '-vf', 'crop=min(iw\\,ih):min(iw\\,ih),scale=512:512,format=yuv420p',
            '-c:v', 'libx264',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-shortest',
            '-movflags', '+faststart',
            outPath,
          ];

    await execFileAsync('ffmpeg', args);
    return await fs.promises.readFile(outPath);
  } finally {
    await cleanupDir(dir);
  }
}

function getAttachedOrQuotedMedia(rawMessage) {
  const msg = rawMessage?.message;
  if (!msg) return null;
  const check = (m, key) => {
    if (m.imageMessage) return { kind: 'image', target: { key, message: { imageMessage: m.imageMessage } } };
    if (m.videoMessage) return { kind: 'video', target: { key, message: { videoMessage: m.videoMessage } } };
    if (m.audioMessage) return { kind: 'audio', target: { key, message: { audioMessage: m.audioMessage } } };
    return null;
  };
  const direct = check(msg, rawMessage.key);
  if (direct) return direct;

  const ctxInfo = msg.extendedTextMessage?.contextInfo;
  if (ctxInfo?.quotedMessage) {
    const qKey = {
      remoteJid: rawMessage.key.remoteJid,
      id: ctxInfo.stanzaId,
      participant: ctxInfo.participant,
    };
    return check(ctxInfo.quotedMessage, qKey);
  }
  return null;
}

async function downloadBuffer(target) {
  const baileys = require('@whiskeysockets/baileys');
  return await baileys.downloadMediaMessage(
    target,
    'buffer',
    {},
    { logger: { info() {}, warn() {}, error() {}, debug() {}, trace() {}, child() { return this; } } }
  );
}

module.exports = {
  name: 'sticker',
  description:
    'Sticker studio: .brat, .bratvid, foto/video ke stiker kotak, dan stiker beraudio (foto/video + audio).',
  command: ['sticker', 'stiker', 'stc', 'ttp', 'brat', 'bratvid', 'stcaudio', 'setexif'],
  alias: ['s', 'stickeraudio', 'bratv'],
  category: 'Entertainment',
  permission: 'public',
  commandPermissions: {
    setexif: 'owner',
  },
  async execute(ctx) {
    const { command, text, args, prefix, rawMessage, senderNumber, db } = ctx;
    const meta = getStickerMeta(db);
    const id = generateId('STK');

    // Configure EXIF packname & author (owner)
    if (command === 'setexif') {
      const [pack, author] = String(text || '').split('|').map((s) => s.trim());
      if (!pack || !author) {
        return section('Atur Watermark EXIF Stiker', [
          ...kvLines([
            ['Packname (kiri)', meta.packname],
            ['Author (kanan)', meta.author],
            ['Tampilan WA', `${meta.packname} • ${meta.author}`],
          ]),
          '',
          `Ubah: \`${prefix}setexif <packname>|<author>\``,
        ]);
      }
      db.updateSettings({ stickerPackname: pack, stickerAuthor: author });
      return section('EXIF Stiker Diperbarui', [
        `Packname • Author: *${pack} • ${author}*`,
      ]);
    }

    // 1. BRAT text sticker (.brat <teks>)
    if (command === 'brat') {
      if (!text) {
        return section('Brat Sticker', [
          `Gunakan: \`${prefix}brat <teks>\``,
          `Contoh: \`${prefix}brat dekat meski jauh\``,
          `EXIF: ${meta.packname} • ${meta.author}`,
        ]);
      }
      const webpBuffer = await renderBratStickerWebp(text, meta);
      return {
        text: `Brat sticker dibuat · *${meta.packname} • ${meta.author}*`,
        silentTextOnLive: true,
        media: {
          type: 'sticker',
          buffer: webpBuffer,
          mimeType: 'image/webp',
          fileName: `${id}-brat.webp`,
        },
        data: { stickerId: id, style: 'brat', packname: meta.packname, author: meta.author },
      };
    }

    // 2. BRAT video / animated sticker (.bratvid <teks> or .bratvid mp4 <teks>)
    if (command === 'bratvid' || command === 'bratv') {
      const wantsMp4 = String(args[0] || '').toLowerCase() === 'mp4';
      const caption = wantsMp4 ? args.slice(1).join(' ').trim() : text;
      if (!caption) {
        return section('Brat Video Sticker', [
          `Gunakan: \`${prefix}bratvid <teks>\``,
          `Format MP4: \`${prefix}bratvid mp4 <teks>\``,
          `Contoh: \`${prefix}bratvid aku kangen banget\``,
        ]);
      }
      const rendered = await renderBratVideoWebp(caption, meta, wantsMp4 ? 'mp4' : 'webp');
      return {
        text: `Brat video sticker (${rendered.ext.toUpperCase()}) dibuat · *${meta.packname} • ${meta.author}*`,
        silentTextOnLive: true,
        media: {
          type: rendered.type,
          buffer: rendered.buffer,
          mimeType: rendered.mimeType,
          fileName: `${id}-brat.${rendered.ext}`,
          caption: `${meta.packname} • ${meta.author}`,
        },
        data: { stickerId: id, style: 'bratvid', format: rendered.ext },
      };
    }

    // 3. Sticker with audio (foto + audio / video + audio -> playable MP4 clip)
    if (command === 'stcaudio' || command === 'stickeraudio') {
      const attached = getAttachedOrQuotedMedia(rawMessage);
      const cached = userMediaCache.get(senderNumber) || {};

      if (attached) {
        const buf = await downloadBuffer(attached.target);
        if (attached.kind === 'image' || attached.kind === 'video') {
          cached.visual = { type: attached.kind, buffer: buf };
        } else if (attached.kind === 'audio') {
          cached.audio = buf;
        }
        userMediaCache.set(senderNumber, cached);
      }

      if (!cached.visual && !cached.audio) {
        return section('Stiker Beraudio (Foto/Video + Audio)', [
          'Cara pakai (2 langkah mudah):',
          `  1. Balas foto atau video dengan \`${prefix}stcaudio\``,
          `  2. Balas audio/VN dengan \`${prefix}stcaudio\``,
          '',
          '_Catatan: WhatsApp tidak mendukung track suara pada format WebP statis, sehingga hasil gabungan dikirim sebagai klip MP4 kotak 512×512 siap putar._',
        ]);
      }
      if (!cached.visual) {
        return `Audio tersimpan. Sekarang balas foto atau video dengan \`${prefix}stcaudio\` untuk menggabungkannya.`;
      }
      if (!cached.audio) {
        return `Media ${cached.visual.type} tersimpan. Sekarang balas audio atau VN dengan \`${prefix}stcaudio\` untuk menggabungkannya.`;
      }

      const mp4Buffer = await mergeMediaWithAudio({
        visualBuffer: cached.visual.buffer,
        visualType: cached.visual.type,
        audioBuffer: cached.audio,
      });
      userMediaCache.delete(senderNumber);

      return {
        text: `Stiker beraudio siap diputar · *${meta.packname} • ${meta.author}*`,
        silentTextOnLive: true,
        media: {
          type: 'video',
          buffer: mp4Buffer,
          mimeType: 'video/mp4',
          fileName: `${id}-audio.mp4`,
          caption: `${meta.packname} • ${meta.author}`,
        },
        data: { stickerId: id, style: 'stcaudio' },
      };
    }

    // 4. Standard .sticker / .stc / .s / .ttp (Photo, Video, or Text)
    const attached = getAttachedOrQuotedMedia(rawMessage);
    if (attached && attached.kind === 'image') {
      const imgBuf = await downloadBuffer(attached.target);
      const webpBuffer = await imageBufferToSquareSticker(imgBuf, meta);
      return {
        text: `Stiker foto kotak dibuat · *${meta.packname} • ${meta.author}*`,
        silentTextOnLive: true,
        media: {
          type: 'sticker',
          buffer: webpBuffer,
          mimeType: 'image/webp',
          fileName: `${id}.webp`,
        },
      };
    }

    if (attached && attached.kind === 'video') {
      const vidBuf = await downloadBuffer(attached.target);
      const webpBuffer = await convertVideoBufferToSticker(vidBuf, meta);
      return {
        text: `Stiker video kotak dibuat · *${meta.packname} • ${meta.author}*`,
        silentTextOnLive: true,
        media: {
          type: 'sticker',
          buffer: webpBuffer,
          mimeType: 'image/webp',
          fileName: `${id}.webp`,
        },
      };
    }

    if (!text) {
      return section('Sticker Studio · Neara Bot', [
        `Metadata aktif: *${meta.packname} • ${meta.author}*`,
        '',
        ...kvLines([
          ['Stiker Teks', `\`${prefix}sticker <teks>\``],
          ['Brat Teks', `\`${prefix}brat <teks>\``],
          ['Brat Video', `\`${prefix}bratvid <teks>\``],
          ['Foto/Video ke Stiker', `balas foto/video dengan \`${prefix}sticker\``],
          ['Stiker Beraudio', `balas foto/video lalu audio dengan \`${prefix}stcaudio\``],
        ]),
      ]);
    }

    const svg = buildSquareTextSvg(text);
    const webpBuffer = await svgToWebpSticker(svg, meta);
    return {
      text: `Stiker dibuat · *${meta.packname} • ${meta.author}*`,
      silentTextOnLive: true,
      media: {
        type: 'sticker',
        buffer: webpBuffer,
        mimeType: 'image/webp',
        fileName: `${id}.webp`,
      },
      data: { stickerId: id, style: 'square', packname: meta.packname, author: meta.author },
    };
  },
};
