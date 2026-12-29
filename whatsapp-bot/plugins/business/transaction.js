'use strict';

const fs = require('fs');
const path = require('path');
const config = require('../../config');
const { formatRupiah, formatDateTime, kvLines, section } = require('../../lib/formatter');
const { generateId, parsePipeArgs } = require('../../lib/helpers');
const { sanitizeId } = require('../../lib/functions');

const QRIS_DIR = path.join(config.paths.database, 'qris');

function ensureQrisDir() {
  if (!fs.existsSync(QRIS_DIR)) {
    fs.mkdirSync(QRIS_DIR, { recursive: true });
  }
}

function resolveSafeQrisFile(fileName) {
  ensureQrisDir();
  const safe = path.basename(String(fileName || ''));
  const resolved = path.resolve(QRIS_DIR, safe);
  if (!resolved.startsWith(path.resolve(QRIS_DIR) + path.sep)) {
    throw new Error('Akses file QRIS tidak diizinkan.');
  }
  return resolved;
}

function getAttachedOrQuotedImage(rawMessage) {
  const msg = rawMessage?.message;
  if (!msg) return null;
  if (msg.imageMessage) {
    return { key: rawMessage.key, message: { imageMessage: msg.imageMessage } };
  }
  const ctxInfo = msg.extendedTextMessage?.contextInfo;
  if (ctxInfo?.quotedMessage?.imageMessage) {
    return {
      key: {
        remoteJid: rawMessage.key.remoteJid,
        id: ctxInfo.stanzaId,
        participant: ctxInfo.participant,
      },
      message: { imageMessage: ctxInfo.quotedMessage.imageMessage },
    };
  }
  return null;
}

function isValidHttpUrl(str) {
  try {
    const parsed = new URL(String(str || '').trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function loadQrisImageBuffer(qrisEntry) {
  if (!qrisEntry || !qrisEntry.imageFile) return null;
  try {
    const target = resolveSafeQrisFile(qrisEntry.imageFile);
    if (fs.existsSync(target)) {
      return {
        buffer: fs.readFileSync(target),
        mimeType: qrisEntry.mimeType || 'image/png',
        fileName: qrisEntry.imageFile,
      };
    }
  } catch {
    return null;
  }
  return null;
}

module.exports = {
  name: 'transaction',
  description:
    'Pembayaran multi-QRIS (.addqris, .setqris, .delqris, .qris), pencatatan transaksi, verifikasi resmi, dan laporan penjualan.',
  command: [
    'payinfo',
    'qris',
    'listqris',
    'addqris',
    'setqris',
    'delqris',
    'recordtx',
    'confirmtx',
    'txstatus',
    'txhistory',
    'salesreport',
  ],
  alias: ['bayar', 'transaksi', 'laporan'],
  category: 'Business & Marketplace',
  permission: 'owner',
  commandPermissions: {
    payinfo: 'public',
    bayar: 'public',
    qris: 'public',
    listqris: 'public',
    txstatus: 'public',
    txhistory: 'public',
  },
  async execute(ctx) {
    const { command, args, text, prefix, db, senderNumber, role, settings, rawMessage } = ctx;

    // ---- Multi-QRIS Management ----
    if (command === 'addqris') {
      // .addqris nama|deskripsi_opsional|url_gambar_opsional (or attach/reply to an image)
      const [rawName, rawDesc, rawUrl] = parsePipeArgs(text);
      const name = String(rawName || '').trim();
      if (!name) {
        return section('Tambah QRIS Pembayaran', [
          `Gunakan salah satu cara:`,
          `  1. Kirim/balas gambar QRIS dengan: \`${prefix}addqris <nama>|<catatan>\``,
          `  2. Dengan ID kustom di Panel Neara → Bisnis & Toko → QRIS`,
          '',
          `Contoh: \`${prefix}addqris QRIS Utama|All Payment GoPay/DANA/OVO\``,
        ]);
      }

      const id = sanitizeId(generateId('qris'));
      let imageFile = null;
      let mimeType = 'image/png';
      let imageUrl = null;

      const imgTarget = getAttachedOrQuotedImage(rawMessage);
      if (imgTarget) {
        const baileys = require('@whiskeysockets/baileys');
        const imgBuffer = await baileys.downloadMediaMessage(
          imgTarget,
          'buffer',
          {},
          { logger: { info() {}, warn() {}, error() {}, debug() {}, trace() {}, child() { return this; } } }
        );
        ensureQrisDir();
        imageFile = `${id}.png`;
        mimeType = imgTarget.message?.imageMessage?.mimetype || 'image/png';
        fs.writeFileSync(resolveSafeQrisFile(imageFile), imgBuffer);
      } else if (rawUrl && isValidHttpUrl(rawUrl)) {
        imageUrl = rawUrl.trim();
      } else {
        return section('Gambar QRIS Diperlukan', [
          `Balas gambar QRIS Anda dengan: \`${prefix}addqris ${name}|${rawDesc || 'All Payment'}\``,
          `atau upload langsung melalui **Panel Neara → Bisnis & Toko → QRIS**.`,
        ]);
      }

      const qrisList = db.read('qris');
      const isFirst = qrisList.length === 0;
      const entry = {
        id,
        name,
        description: String(rawDesc || 'Scan QRIS untuk pembayaran resmi').trim(),
        imageFile,
        imageUrl,
        mimeType,
        isPrimary: isFirst,
        addedBy: senderNumber,
        createdAt: new Date().toISOString(),
      };
      qrisList.push(entry);
      db.write('qris', qrisList);

      return section(
        'QRIS Berhasil Ditambahkan',
        kvLines([
          ['ID', `\`${entry.id}\``],
          ['Nama', `*${entry.name}*`],
          ['Catatan', entry.description],
          ['Status', entry.isPrimary ? 'QRIS Utama (Aktif)' : 'Cadangan'],
        ]).concat(['', `Jadikan utama: \`${prefix}setqris ${entry.id}\``])
      );
    }

    if (command === 'setqris') {
      const targetId = sanitizeId(args[0]);
      if (!targetId) {
        return `Gunakan: \`${prefix}setqris <id_qris>\`\nLihat daftar: \`${prefix}listqris\``;
      }
      const qrisList = db.read('qris');
      const found = qrisList.find((q) => q.id.toLowerCase() === targetId);
      if (!found) {
        return `QRIS dengan ID \`${targetId}\` tidak ditemukan.`;
      }
      for (const q of qrisList) {
        q.isPrimary = q.id.toLowerCase() === targetId;
      }
      db.write('qris', qrisList);
      return section('QRIS Utama Diperbarui', [
        `QRIS aktif sekarang: *${found.name}* (\`${found.id}\`)`,
        found.description ? `Catatan: ${found.description}` : '',
      ]);
    }

    if (command === 'delqris') {
      const targetId = sanitizeId(args[0]);
      if (!targetId) {
        return `Gunakan: \`${prefix}delqris <id_qris>\``;
      }
      const qrisList = db.read('qris');
      const target = qrisList.find((q) => q.id.toLowerCase() === targetId);
      if (!target) {
        return `QRIS dengan ID \`${targetId}\` tidak ditemukan.`;
      }
      if (target.imageFile) {
        try {
          const filePath = resolveSafeQrisFile(target.imageFile);
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        } catch {
          // ignore
        }
      }
      const remaining = qrisList.filter((q) => q.id.toLowerCase() !== targetId);
      if (target.isPrimary && remaining.length > 0) {
        remaining[0].isPrimary = true;
      }
      db.write('qris', remaining);
      return `QRIS *${target.name}* (\`${target.id}\`) telah dihapus.`;
    }

    if (command === 'listqris') {
      const qrisList = db.read('qris');
      if (qrisList.length === 0) {
        return section('Daftar QRIS', [
          'Belum ada QRIS yang diatur oleh owner.',
          `Owner dapat menambahkan dengan: \`${prefix}addqris <nama>|<catatan>\` (sambil balas gambar QRIS).`,
        ]);
      }
      const lines = qrisList.map(
        (q, idx) =>
          `${idx + 1}. *${q.name}* ${q.isPrimary ? '(Utama)' : ''}\n   ID: \`${q.id}\` · ${q.description || '-'}`
      );
      return section(`Daftar QRIS (${qrisList.length})`, lines);
    }

    if (command === 'qris' || command === 'payinfo' || command === 'bayar') {
      const qrisList = db.read('qris');
      const requestedId = args[0] ? sanitizeId(args[0]) : '';
      const activeQris = requestedId
        ? qrisList.find((q) => q.id.toLowerCase() === requestedId)
        : qrisList.find((q) => q.isPrimary) || qrisList[0];

      const caption = section('Informasi Pembayaran Resmi', [
        ...kvLines([
          ['Toko', `*${settings.business.storeName}*`],
          ['Gateway', settings.business.officialGateways.join(', ')],
          ...(activeQris
            ? [
                ['QRIS Aktif', `*${activeQris.name}* (\`${activeQris.id}\`)`],
                ['Keterangan', activeQris.description || '-'],
                ['Total QRIS', `${qrisList.length} tersedia`],
              ]
            : [['QRIS', 'Belum diatur owner']]),
        ]),
        '',
        `_${settings.business.paymentNote}_`,
      ]);

      if (activeQris) {
        const localImg = loadQrisImageBuffer(activeQris);
        if (localImg) {
          return {
            text: caption,
            keepTextWithMedia: true,
            media: {
              type: 'image',
              buffer: localImg.buffer,
              mimeType: localImg.mimeType,
              fileName: localImg.fileName,
              caption,
            },
          };
        }
        if (activeQris.imageUrl) {
          return `${caption}\n\nLink Gambar QRIS: ${activeQris.imageUrl}`;
        }
      }
      return caption;
    }

    // ---- Transactions ----
    if (command === 'recordtx') {
      const [rawOrderId, rawMethod, rawRef] = parsePipeArgs(text);
      const orderId = String(rawOrderId || '').trim().toUpperCase();
      if (!orderId || !rawMethod) {
        return `Gunakan: \`${prefix}recordtx <id_pesanan>|<metode>|<referensi_opsional>\``;
      }

      const orders = db.read('orders');
      const order = orders.find((o) => o.id.toUpperCase() === orderId);
      if (!order) return `Pesanan *${orderId}* tidak ditemukan.`;

      const tx = {
        id: generateId('TRX'),
        orderId: order.id,
        productId: order.productId,
        productName: order.productName,
        amount: order.finalAmount,
        method: rawMethod.trim(),
        gatewayRef: (rawRef || '').trim() || null,
        paymentStatus: 'Menunggu Verifikasi',
        verifiedBy: null,
        verificationSource: 'pending_manual',
        customerNumber: order.customerNumber,
        customerName: order.customerName,
        createdAt: new Date().toISOString(),
        verifiedAt: null,
      };

      const txs = db.read('transactions');
      txs.unshift(tx);
      db.write('transactions', txs);

      return section(
        'Transaksi Dicatat',
        kvLines([
          ['ID Transaksi', `*${tx.id}*`],
          ['Pesanan', tx.orderId],
          ['Nominal', formatRupiah(tx.amount)],
          ['Metode', tx.method],
          ['Status', tx.paymentStatus],
        ]).concat(['', `Verifikasi setelah cek mutasi: \`${prefix}confirmtx ${tx.id}|<ref>\``])
      );
    }

    if (command === 'confirmtx') {
      const [rawId, rawRef] = parsePipeArgs(text);
      const targetId = String(rawId || '').trim().toUpperCase();
      const refCode = (rawRef || '').trim();
      if (!targetId) {
        return `Gunakan: \`${prefix}confirmtx <id_transaksi_atau_pesanan>|<referensi_mutasi>\``;
      }

      const txs = db.read('transactions');
      const orders = db.read('orders');
      const now = new Date().toISOString();

      let txIdx = txs.findIndex(
        (t) => t.id.toUpperCase() === targetId || t.orderId.toUpperCase() === targetId
      );
      let orderIdx = orders.findIndex((o) => o.id.toUpperCase() === targetId);

      if (txIdx === -1 && orderIdx === -1) {
        return `Transaksi atau pesanan *${targetId}* tidak ditemukan.`;
      }

      if (txIdx !== -1 && orderIdx === -1) {
        orderIdx = orders.findIndex((o) => o.id.toUpperCase() === txs[txIdx].orderId.toUpperCase());
      }

      if (txIdx === -1 && orderIdx !== -1) {
        const order = orders[orderIdx];
        const newTx = {
          id: generateId('TRX'),
          orderId: order.id,
          productId: order.productId,
          productName: order.productName,
          amount: order.finalAmount,
          method: 'QRIS / Transfer Bank (Verifikasi Admin)',
          gatewayRef: refCode || `ADMIN-${Date.now().toString(36).toUpperCase()}`,
          paymentStatus: 'Lunas',
          verifiedBy: senderNumber,
          verificationSource: 'admin_manual',
          customerNumber: order.customerNumber,
          customerName: order.customerName,
          createdAt: now,
          verifiedAt: now,
        };
        txs.unshift(newTx);
        txIdx = 0;
      } else {
        txs[txIdx].paymentStatus = 'Lunas';
        txs[txIdx].verifiedBy = senderNumber;
        txs[txIdx].verificationSource = 'admin_manual';
        txs[txIdx].gatewayRef = refCode || txs[txIdx].gatewayRef || `ADMIN-${Date.now().toString(36).toUpperCase()}`;
        txs[txIdx].verifiedAt = now;
      }

      if (orderIdx !== -1) {
        orders[orderIdx].paymentStatus = 'Lunas';
        orders[orderIdx].status = 'Diproses';
        orders[orderIdx].updatedAt = now;
        db.write('orders', orders);
      }

      db.write('transactions', txs);
      const confirmed = txs[txIdx];

      return section(
        'Pembayaran Terverifikasi',
        kvLines([
          ['ID Transaksi', `*${confirmed.id}*`],
          ['Pesanan', `*${confirmed.orderId}*`],
          ['Nominal', `*${formatRupiah(confirmed.amount)}*`],
          ['Referensi', confirmed.gatewayRef],
          ['Verifikator', confirmed.verifiedBy],
          ['Status', '*Lunas*'],
        ])
      );
    }

    if (command === 'txstatus') {
      const targetId = String(args[0] || '').trim().toUpperCase();
      if (!targetId) return `Gunakan: \`${prefix}txstatus <id_transaksi_atau_pesanan>\``;
      const tx = db
        .read('transactions')
        .find((t) => t.id.toUpperCase() === targetId || t.orderId.toUpperCase() === targetId);
      if (!tx) return `Data transaksi *${targetId}* tidak ditemukan.`;
      if (!role.isOwner && tx.customerNumber !== senderNumber) {
        return 'Akses ditolak. Anda hanya dapat melihat transaksi milik sendiri.';
      }
      return section(
        'Status Transaksi',
        kvLines([
          ['ID Transaksi', `*${tx.id}*`],
          ['Pesanan', tx.orderId],
          ['Produk', tx.productName],
          ['Nominal', formatRupiah(tx.amount)],
          ['Metode', tx.method],
          ['Referensi', tx.gatewayRef || '-'],
          ['Pembayaran', `*${tx.paymentStatus}*`],
          ['Sumber Verifikasi', tx.verificationSource],
          ['Waktu', formatDateTime(tx.createdAt)],
        ])
      );
    }

    if (command === 'txhistory' || command === 'transaksi') {
      const allTx = db.read('transactions');
      const list = role.isOwner ? allTx : allTx.filter((t) => t.customerNumber === senderNumber);
      if (list.length === 0) {
        return section('Riwayat Transaksi', 'Belum ada catatan transaksi.');
      }
      const lines = list.slice(0, 15).map(
        (t, idx) =>
          `${idx + 1}. *${t.id}* (${t.orderId}) · ${formatRupiah(t.amount)} · *${t.paymentStatus}*`
      );
      return section(`Riwayat Transaksi (${list.length})`, lines);
    }

    if (command === 'salesreport' || command === 'laporan') {
      const txs = db.read('transactions');
      const orders = db.read('orders');
      const paidTx = txs.filter((t) => t.paymentStatus === 'Lunas');
      const pendingOrders = orders.filter((o) => o.paymentStatus === 'Belum Dibayar');
      const totalRevenue = paidTx.reduce((sum, t) => sum + Number(t.amount || 0), 0);
      const pendingValue = pendingOrders.reduce((sum, o) => sum + Number(o.finalAmount || 0), 0);

      const byProduct = {};
      for (const t of paidTx) {
        const key = t.productName || t.productId;
        byProduct[key] = (byProduct[key] || 0) + Number(t.amount || 0);
      }
      const breakdownLines = Object.entries(byProduct).map(
        ([name, rev]) => `  ◦ ${name}: ${formatRupiah(rev)}`
      );

      return section('Laporan Penjualan (Terverifikasi)', [
        ...kvLines([
          ['Total Pesanan', `*${orders.length}*`],
          ['Transaksi Lunas', `*${paidTx.length}*`],
          ['Pendapatan', `*${formatRupiah(totalRevenue)}*`],
          ['Menunggu Bayar', `${pendingOrders.length} (${formatRupiah(pendingValue)})`],
        ]),
        '',
        '*Rincian per Produk*',
        ...(breakdownLines.length > 0 ? breakdownLines : ['  Belum ada transaksi lunas.']),
      ]);
    }

    return null;
  },
};
