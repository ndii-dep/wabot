'use strict';

const {
  DIVIDER,
  formatRupiah,
  formatProductCard,
  kvLines,
  section,
} = require('../../lib/formatter');
const { sanitizeId, calculateDiscountedPrice } = require('../../lib/functions');

module.exports = {
  name: 'shop',
  description: 'Katalog toko, detail pembelian, FAQ otomatis, dan informasi layanan pelanggan.',
  command: ['shop', 'buy', 'faq', 'serviceinfo', 'orderformat'],
  alias: ['catalog', 'katalog', 'toko', 'cs'],
  category: 'Business & Marketplace',
  permission: 'public',
  async execute(ctx) {
    const { command, args, text, prefix, db, settings } = ctx;

    if (command === 'shop' || command === 'catalog' || command === 'katalog' || command === 'toko') {
      const products = db.read('products').filter((p) => p.active !== false);
      const filterCat = text ? text.toLowerCase() : '';
      const filtered = filterCat
        ? products.filter(
            (p) =>
              String(p.category || '').toLowerCase().includes(filterCat) ||
              String(p.name || '').toLowerCase().includes(filterCat)
          )
        : products;

      if (filtered.length === 0) {
        return section(
          settings.business.storeName,
          filterCat
            ? `Tidak ada produk yang cocok dengan filter "${text}".`
            : 'Belum ada produk tersedia di katalog saat ini.'
        );
      }

      const lines = [];
      filtered.forEach((p, idx) => {
        const finalPrice = calculateDiscountedPrice(p.price, p.discountPercent);
        const disc = p.discountPercent > 0 ? `  (Diskon ${p.discountPercent}%)` : '';
        const stockInfo = p.stock > 0 ? `${p.stock} tersedia` : 'Habis';
        lines.push(`*${idx + 1}. ${p.name}*${disc}`);
        lines.push(
          ...kvLines([
            ['ID', `\`${p.id}\``],
            ['Harga', `*${formatRupiah(finalPrice)}*`],
            ['Stok', stockInfo],
            ['Kategori', p.category || 'Umum'],
          ])
        );
        if (p.description) lines.push(`  _${p.description}_`);
        if (idx < filtered.length - 1) lines.push('', DIVIDER, '');
      });

      lines.push(
        '',
        `Detail & cara pesan: \`${prefix}buy <id_produk>\``,
        `Contoh: \`${prefix}buy ${filtered[0].id}\``
      );
      return section(settings.business.storeName, lines);
    }

    if (command === 'buy') {
      const prodId = sanitizeId(args[0]);
      if (!prodId) {
        return `Gunakan: \`${prefix}buy <id_produk>\`\nContoh: \`${prefix}buy produk01\``;
      }
      const products = db.read('products');
      const product = products.find((p) => p.id.toLowerCase() === prodId);
      if (!product || product.active === false) {
        return `Produk dengan ID *${prodId}* tidak ditemukan. Ketik \`${prefix}shop\` untuk melihat daftar produk.`;
      }
      const finalPrice = calculateDiscountedPrice(product.price, product.discountPercent);
      const lines = [
        formatProductCard(product),
        '',
        '*Langkah Pemesanan*',
        `  1. Buat pesanan: \`${prefix}order ${product.id}|1\``,
        `  2. Pakai voucher: \`${prefix}order ${product.id}|1|NEARA10\``,
        `  3. Info pembayaran: \`${prefix}payinfo\``,
        '',
        `Estimasi total (1 unit): *${formatRupiah(finalPrice)}*`,
        `_${settings.business.paymentNote}_`,
      ];
      return section('Detail & Pemesanan', lines);
    }

    if (command === 'faq' || command === 'cs') {
      const faqs = db.read('faq');
      if (faqs.length === 0) {
        return section('FAQ Layanan Pelanggan', 'Belum ada daftar FAQ tersimpan.');
      }
      const lines = [];
      faqs.forEach((item, idx) => {
        lines.push(`*${idx + 1}. ${item.question}*`, `  ${item.answer}`);
        if (idx < faqs.length - 1) lines.push('');
      });
      return section('FAQ Neara Digital Store', lines);
    }

    if (command === 'serviceinfo') {
      return section('Informasi Layanan', [
        ...kvLines([
          ['Toko', `*${settings.business.storeName}*`],
          ['Jam Operasional', settings.business.supportHours],
          ['Owner Utama', `${settings.owner.name} (${settings.owner.number})`],
          ['Pembayaran', settings.business.officialGateways.join(', ')],
        ]),
        '',
        `_${settings.business.paymentNote}_`,
      ]);
    }

    if (command === 'orderformat') {
      return section(
        'Format Pemesanan',
        kvLines([
          ['Katalog', `\`${prefix}shop\``],
          ['Detail Produk', `\`${prefix}buy <id_produk>\``],
          ['Buat Pesanan', `\`${prefix}order <id>|<jumlah>|<voucher>\``],
          ['Pesanan Saya', `\`${prefix}myorder\``],
          ['Batalkan', `\`${prefix}cancelorder <id_pesanan>\``],
        ]).concat(['', `Contoh: \`${prefix}order produk01|1|NEARA10\``])
      );
    }

    return null;
  },
};
