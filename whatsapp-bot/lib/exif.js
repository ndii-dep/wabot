'use strict';

/**
 * Pure Node.js WhatsApp WebP EXIF Metadata Injector
 * Default metadata:
 *   packname (left):  "Sticker By"
 *   author   (right): "Neara Bot"
 *   display:          "Sticker By • Neara Bot"
 */

const crypto = require('crypto');

const DEFAULT_PACKNAME = 'Sticker By';
const DEFAULT_AUTHOR = 'Neara Bot';

function buildExifPayload({ packname = DEFAULT_PACKNAME, author = DEFAULT_AUTHOR, emojis = [] } = {}) {
  const metadata = {
    'sticker-pack-id': `neara-${crypto.createHash('md5').update(`${packname}|${author}`).digest('hex').slice(0, 16)}`,
    'sticker-pack-name': String(packname || DEFAULT_PACKNAME),
    'sticker-pack-publisher': String(author || DEFAULT_AUTHOR),
    emojis: Array.isArray(emojis) ? emojis : [],
  };

  const jsonBuffer = Buffer.from(JSON.stringify(metadata), 'utf8');
  const tiffHeader = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
  ]);
  tiffHeader.writeUInt32LE(jsonBuffer.length, 14);
  return Buffer.concat([tiffHeader, jsonBuffer]);
}

function makeChunk(fourCC, data) {
  const header = Buffer.alloc(8);
  header.write(fourCC, 0, 4, 'ascii');
  header.writeUInt32LE(data.length, 4);
  const pad = data.length % 2 === 1 ? Buffer.from([0x00]) : Buffer.alloc(0);
  return Buffer.concat([header, data, pad]);
}

function parseWebpChunks(webpBuffer) {
  if (
    !Buffer.isBuffer(webpBuffer) ||
    webpBuffer.length < 12 ||
    webpBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
    webpBuffer.toString('ascii', 8, 12) !== 'WEBP'
  ) {
    return null;
  }

  const chunks = [];
  let offset = 12;
  while (offset + 8 <= webpBuffer.length) {
    const fourCC = webpBuffer.toString('ascii', offset, offset + 4);
    const size = webpBuffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(dataStart + size, webpBuffer.length);
    chunks.push({ fourCC, data: webpBuffer.subarray(dataStart, dataEnd) });
    offset = dataStart + size + (size % 2);
  }
  return chunks;
}

function writeExifToWebp(webpBuffer, options = {}) {
  const chunks = parseWebpChunks(webpBuffer);
  if (!chunks || chunks.length === 0) {
    return webpBuffer;
  }

  const exifData = buildExifPayload(options);
  const filtered = chunks.filter((c) => c.fourCC !== 'EXIF');
  const vp8xIdx = filtered.findIndex((c) => c.fourCC === 'VP8X');

  let finalChunks = [];

  if (vp8xIdx !== -1 && filtered[vp8xIdx].data.length >= 10) {
    const vp8xData = Buffer.from(filtered[vp8xIdx].data);
    vp8xData[0] = vp8xData[0] | 0x08; // set EXIF flag bit
    filtered[vp8xIdx] = { fourCC: 'VP8X', data: vp8xData };
    finalChunks = filtered;
  } else {
    // Wrap plain VP8/VP8L in a VP8X header with EXIF flag set (default 512x512 canvas)
    const width = Math.max(1, Number(options.width) || 512);
    const height = Math.max(1, Number(options.height) || 512);
    const vp8x = Buffer.alloc(10);
    let flags = 0x08; // EXIF
    const hasAlpha = filtered.some((c) => c.fourCC === 'ALPH' || c.fourCC === 'VP8L');
    if (hasAlpha) flags |= 0x10; // Alpha
    vp8x[0] = flags;
    vp8x.writeUIntLE(width - 1, 4, 3);
    vp8x.writeUIntLE(height - 1, 7, 3);
    finalChunks = [{ fourCC: 'VP8X', data: vp8x }, ...filtered];
  }

  finalChunks.push({ fourCC: 'EXIF', data: exifData });

  const body = Buffer.concat([
    Buffer.from('WEBP', 'ascii'),
    ...finalChunks.map((c) => makeChunk(c.fourCC, c.data)),
  ]);

  const riffHeader = Buffer.alloc(8);
  riffHeader.write('RIFF', 0, 4, 'ascii');
  riffHeader.writeUInt32LE(body.length, 4);
  return Buffer.concat([riffHeader, body]);
}

function readExifFromWebp(webpBuffer) {
  const chunks = parseWebpChunks(webpBuffer);
  if (!chunks) return null;
  const exifChunk = chunks.find((c) => c.fourCC === 'EXIF');
  if (!exifChunk || exifChunk.data.length <= 22) return null;
  try {
    const jsonStr = exifChunk.data.subarray(22).toString('utf8');
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

module.exports = {
  DEFAULT_PACKNAME,
  DEFAULT_AUTHOR,
  buildExifPayload,
  writeExifToWebp,
  readExifFromWebp,
};
