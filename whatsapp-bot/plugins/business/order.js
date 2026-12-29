'use strict';

const { formatRupiah, formatOrderSummary, section } = require('../../lib/formatter');
const { generateId, parsePipeArgs, toJid } = require('../../lib/helpers');
const { sanitizeId, calculateDiscountedPrice, calculateVoucherDiscount } = require('../../lib/functions');

module.exports = {
  name: 'order',
  description: 'Manajemen pesanan: buat, lihat, cek status, riwayat, batal, dan notifikasi pesanan.',
  command: ['order', 'myorder', 'orders', 'orderstatus', 'cancelorder', 'orderhistory'],
  alias: ['pesan', 'cekorder', 'listorder'],
  category: 'Business & Marketplace',
  permission: 'public',
  commandPermissions: {
    orders: 'owner',
    listorder: 'owner',
  },
  async execute(ctx) {
    const { command, args, text, prefix, db, senderNumber, senderName, role, sock, settings } = ctx;

    if (command === 'order' || command === 'pesan') {
      // Format: .order id_produk|jumlah|voucher(opsional)|catatan(opsional)
      const [rawId, rawQty, rawVoucher, rawNotes] = parsePipeArgs(text);
      const productId = sanitizeId(rawId);
      const quantity = rawQty ? Number(rawQty) : 1;

      if (!productId || !Number.isInteger(quantity) || quantity <= 0) {
        return `Format tidak valid.\nGunakan: *${prefix}order <id_produk>|<jumlah>|<voucher_opsional>|<catatan>*\nContoh: *${prefix}order produk01|1|NEARA10*`;
      }

      const products = db.read('products');
      const prodIdx = products.findIndex((p) => p.id.toLowerCase() === productId && p.active !== false);
      if (prodIdx === -1) {
        return `Produk \`${productId}\` tidak ditemukan. Cek katalog dengan *${prefix}shop*.`;
      }
      const product = products[prodIdx];
      if (product.stock < quantity) {
        return `Stok *${product.name}* tidak mencukupi. Tersisa: *${product.stock}*.`;
      }

      const unitPrice = calculateDiscountedPrice(product.price, product.discountPercent);
      const subtotal = unitPrice * quantity;
      let discountAmount = 0;
      let appliedVoucher = null;

      if (rawVoucher) {
        const vouchers = db.read('vouchers');
        const vIdx = vouchers.findIndex((v) => v.code.toUpperCase() === rawVoucher.toUpperCase());
        if (vIdx === -1) {
          return `Kode voucher *${rawVoucher.toUpperCase()}* tidak ditemukan.`;
        }
        const v = vouchers[vIdx];
        discountAmount = calculateVoucherDiscount(subtotal, v);
        if (discountAmount <= 0) {
          return `Voucher *${v.code}* tidak berlaku (kedaluwarsa, kuota habis, atau minimum belanja ${formatRupiah(
            v.minPurchase || 0
          )}).`;
        }
        appliedVoucher = v.code;
        v.usedCount = (v.usedCount || 0) + 1;
        vouchers[vIdx] = v;
        db.write('vouchers', vouchers);
      }

      const finalAmount = Math.max(0, subtotal - discountAmount);
      const now = new Date().toISOString();
      const order = {
        id: generateId('ORD'),
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice,
        subtotal,
        discountAmount,
        voucherCode: appliedVoucher,
        finalAmount,
        customerNumber: senderNumber,
        customerName: senderName,
        notes: (rawNotes || '').trim(),
        status: 'Menunggu Pembayaran',
        paymentStatus: 'Belum Dibayar',
        createdAt: now,
        updatedAt: now,
      };

      // Reserve stock atomically
      products[prodIdx].stock -= quantity;
      products[prodIdx].updatedAt = now;
      db.write('products', products);

      const orders = db.read('orders');
      orders.unshift(order);
      db.write('orders', orders);

      // Notify Main Owner on live Baileys socket
      if (sock && typeof sock.sendMessage === 'function' && senderNumber !== settings.owner.number) {
        sock
          .sendMessage(toJid(settings.owner.number), {
            text: section('Pesanan Baru Masuk', formatOrderSummary(order)),
          })
          .catch(() => {});
      }

      return section('Pesanan Berhasil Dibuat', [
        formatOrderSummary(order),
        '',
        `Lanjutkan dengan melihat instruksi pembayaran: *${prefix}payinfo*`,
        `Catatan: ${settings.business.paymentNote}`,
      ]);
    }

    if (command === 'myorder' || command === 'orderhistory') {
      const allOrders = db.read('orders');
      const mine = role.isOwner && command === 'orderhistory' && args[0] === 'all'
        ? allOrders
        : allOrders.filter((o) => o.customerNumber === senderNumber);

      if (mine.length === 0) {
        return section('Riwayat Pesanan', `Anda belum memiliki pesanan. Ketik *${prefix}shop* untuk mulai berbelanja.`);
      }
      const lines = mine.slice(0, 12).map(
        (o, idx) =>
          `${idx + 1}. *${o.id}* — ${o.productName} x${o.quantity}\n   Total: ${formatRupiah(
            o.finalAmount
          )} · ${o.status} (${o.paymentStatus})`
      );
      return section(`Pesanan (${mine.length})`, lines);
    }

    if (command === 'orders' || command === 'listorder') {
      const filterStatus = text ? text.toLowerCase() : '';
      const allOrders = db.read('orders');
      const list = filterStatus
        ? allOrders.filter(
            (o) =>
              o.status.toLowerCase().includes(filterStatus) ||
              o.paymentStatus.toLowerCase().includes(filterStatus)
          )
        : allOrders;

      if (list.length === 0) {
        return section('Daftar Pesanan', 'Tidak ada pesanan yang cocok.');
      }
      const lines = list.slice(0, 20).map(
        (o, idx) =>
          `${idx + 1}. *${o.id}* · ${o.customerName} (${o.customerNumber})\n   ${o.productName} x${
            o.quantity
          } · ${formatRupiah(o.finalAmount)} · ${o.status}`
      );
      return section(`Semua Pesanan (${list.length})`, lines);
    }

    if (command === 'orderstatus' || command === 'cekorder') {
      const orderId = String(args[0] || '').trim().toUpperCase();
      if (!orderId) return `Gunakan: *${prefix}orderstatus <id_pesanan>*`;
      const order = db.read('orders').find((o) => o.id.toUpperCase() === orderId);
      if (!order) return `Pesanan *${orderId}* tidak ditemukan.`;
      if (!role.isOwner && order.customerNumber !== senderNumber) {
        return 'Akses ditolak. Anda hanya dapat memeriksa pesanan milik sendiri.';
      }
      return section('Status Pesanan', formatOrderSummary(order));
    }

    if (command === 'cancelorder') {
      const orderId = String(args[0] || '').trim().toUpperCase();
      if (!orderId) return `Gunakan: *${prefix}cancelorder <id_pesanan>*`;
      const orders = db.read('orders');
      const idx = orders.findIndex((o) => o.id.toUpperCase() === orderId);
      if (idx === -1) return `Pesanan *${orderId}* tidak ditemukan.`;
      const order = orders[idx];
      if (!role.isOwner && order.customerNumber !== senderNumber) {
        return 'Akses ditolak. Anda hanya dapat membatalkan pesanan milik sendiri.';
      }
      if (order.paymentStatus === 'Lunas') {
        return 'Pesanan yang sudah *Lunas* tidak dapat dibatalkan melalui command ini. Hubungi owner.';
      }
      if (order.status === 'Dibatalkan') {
        return `Pesanan *${order.id}* sudah dibatalkan sebelumnya.`;
      }

      order.status = 'Dibatalkan';
      order.paymentStatus = 'Dibatalkan';
      order.updatedAt = new Date().toISOString();
      orders[idx] = order;
      db.write('orders', orders);

      // Return stock to product
      const products = db.read('products');
      const prod = products.find((p) => p.id === order.productId);
      if (prod) {
        prod.stock += order.quantity;
        prod.updatedAt = order.updatedAt;
        db.write('products', products);
      }

      return section('Pesanan Dibatalkan', [
        `Pesanan *${order.id}* berhasil dibatalkan.`,
        `Stok *${order.productName}* (+${order.quantity}) telah dikembalikan.`,
      ]);
    }

    return null;
  },
};
