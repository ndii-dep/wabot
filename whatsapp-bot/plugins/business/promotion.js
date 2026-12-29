'use strict';

const { formatRupiah, section } = require('../../lib/formatter');
const { generateId, parsePipeArgs, toJid } = require('../../lib/helpers');
const { sanitizeId } = require('../../lib/functions');

module.exports = {
  name: 'promotion',
  description: 'Manajemen promosi, diskon produk, voucher, pengumuman, dan broadcast opt-in.',
  command: [
    'addpromo',
    'listpromo',
    'setdiscount',
    'addvoucher',
    'listvoucher',
    'usevoucher',
    'announce',
    'promobroadcast',
  ],
  alias: ['promo', 'voucher', 'diskon'],
  category: 'Business & Marketplace',
  permission: 'owner',
  commandPermissions: {
    listpromo: 'public',
    promo: 'public',
    listvoucher: 'public',
    voucher: 'public',
    usevoucher: 'public',
  },
  async execute(ctx) {
    const { command, args, text, prefix, db, senderNumber, sock } = ctx;

    if (command === 'listpromo' || command === 'promo') {
      const promos = db.read('promotions').filter((p) => p.active !== false);
      if (promos.length === 0) {
        return section('Promosi Aktif', 'Saat ini belum ada promosi aktif.');
      }
      const lines = promos.map(
        (p, idx) =>
          `${idx + 1}. *${p.title}*${p.discountPercent ? ` (Diskon ${p.discountPercent}%)` : ''}\n   ${
            p.description
          }${p.productId ? `\n   Produk: \`${p.productId}\`` : ''}`
      );
      return section('Promosi Neara Digital Store', lines);
    }

    if (command === 'addpromo') {
      // .addpromo judul|deskripsi|id_produk(opsional)|persen_diskon(opsional)
      const [title, desc, rawProdId, rawDisc] = parsePipeArgs(text);
      if (!title || !desc) {
        return `Gunakan: *${prefix}addpromo judul|deskripsi|id_produk_opsional|diskon_persen_opsional*`;
      }
      const discountPercent = rawDisc ? Math.min(100, Math.max(0, Number(rawDisc) || 0)) : 0;
      const productId = rawProdId ? sanitizeId(rawProdId) : null;

      const promos = db.read('promotions');
      const promo = {
        id: generateId('PROMO'),
        title: title.trim(),
        description: desc.trim(),
        productId,
        discountPercent,
        active: true,
        createdBy: senderNumber,
        createdAt: new Date().toISOString(),
      };
      promos.unshift(promo);
      db.write('promotions', promos);

      // Apply discount directly to linked product if specified
      if (productId && discountPercent > 0) {
        const products = db.read('products');
        const prod = products.find((p) => p.id.toLowerCase() === productId);
        if (prod) {
          prod.discountPercent = discountPercent;
          prod.updatedAt = new Date().toISOString();
          db.write('products', products);
        }
      }

      return section('Promosi Ditambahkan', [
        `ID: *${promo.id}*`,
        `Judul: ${promo.title}`,
        `Deskripsi: ${promo.description}`,
        productId ? `Produk Terkait: \`${productId}\` (Diskon ${discountPercent}%)` : '',
      ]);
    }

    if (command === 'setdiscount' || command === 'diskon') {
      const id = sanitizeId(args[0]);
      const percent = Number(args[1]);
      if (!id || !Number.isFinite(percent) || percent < 0 || percent > 95) {
        return `Gunakan: *${prefix}setdiscount <id_produk> <persen_0_sd_95>*`;
      }
      const products = db.read('products');
      const prod = products.find((p) => p.id.toLowerCase() === id);
      if (!prod) return `Produk \`${id}\` tidak ditemukan.`;
      prod.discountPercent = Math.round(percent);
      prod.updatedAt = new Date().toISOString();
      db.write('products', products);
      return `Diskon produk *${prod.name}* diubah menjadi *${prod.discountPercent}%*.`;
    }

    if (command === 'addvoucher') {
      // .addvoucher KODE|percent/fixed|NILAI|MIN_BELANJA|KUOTA
      const [rawCode, rawType, rawVal, rawMin, rawQuota] = parsePipeArgs(text);
      const code = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const type = String(rawType || 'percent').toLowerCase() === 'fixed' ? 'fixed' : 'percent';
      const value = Number(rawVal);
      if (!code || !Number.isFinite(value) || value <= 0) {
        return `Gunakan: *${prefix}addvoucher KODE|percent/fixed|nilai|min_belanja|kuota*\nContoh: *${prefix}addvoucher HEMAT5K|fixed|5000|20000|30*`;
      }
      const vouchers = db.read('vouchers');
      if (vouchers.some((v) => v.code === code)) {
        return `Voucher *${code}* sudah terdaftar.`;
      }
      const voucher = {
        code,
        type,
        value: type === 'percent' ? Math.min(90, Math.round(value)) : Math.round(value),
        minPurchase: Math.max(0, Number(rawMin) || 0),
        maxDiscount: type === 'percent' ? 50000 : null,
        maxUsage: Math.max(1, Number(rawQuota) || 100),
        usedCount: 0,
        active: true,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        createdBy: senderNumber,
        createdAt: new Date().toISOString(),
      };
      vouchers.unshift(voucher);
      db.write('vouchers', vouchers);
      return section('Voucher Dibuat', [
        `Kode: *${voucher.code}*`,
        `Potongan: ${voucher.type === 'percent' ? `${voucher.value}%` : formatRupiah(voucher.value)}`,
        `Min. Belanja: ${formatRupiah(voucher.minPurchase)}`,
        `Kuota: ${voucher.maxUsage} pemakaian`,
      ]);
    }

    if (command === 'listvoucher' || command === 'voucher') {
      const vouchers = db.read('vouchers').filter((v) => v.active);
      if (vouchers.length === 0) return section('Daftar Voucher', 'Belum ada voucher aktif.');
      const lines = vouchers.map(
        (v, idx) =>
          `${idx + 1}. \`${v.code}\` — Potongan ${
            v.type === 'percent' ? `${v.value}%` : formatRupiah(v.value)
          } · Min. ${formatRupiah(v.minPurchase || 0)} · Sisa ${Math.max(
            0,
            (v.maxUsage || 0) - (v.usedCount || 0)
          )}`
      );
      return section('Voucher Tersedia', lines);
    }

    if (command === 'usevoucher') {
      const code = String(args[0] || '').trim().toUpperCase();
      if (!code) return `Gunakan: *${prefix}usevoucher <kode_voucher>*`;
      const v = db.read('vouchers').find((item) => item.code === code && item.active);
      if (!v) return `Voucher *${code}* tidak ditemukan atau sudah tidak aktif.`;
      return section('Voucher Valid', [
        `Kode: *${v.code}*`,
        `Potongan: ${v.type === 'percent' ? `${v.value}%` : formatRupiah(v.value)}`,
        `Min. Belanja: ${formatRupiah(v.minPurchase || 0)}`,
        `Gunakan saat order: *${prefix}order produk01|1|${v.code}*`,
      ]);
    }

    if (command === 'announce') {
      if (!text) return `Gunakan: *${prefix}announce <isi_pengumuman>*`;
      return section('Pengumuman Produk', text);
    }

    if (command === 'promobroadcast') {
      if (!text) return `Gunakan: *${prefix}promobroadcast <pesan_promo>*`;
      // Respect user consent: only users with promoOptIn === true
      const optedIn = db.read('users').filter((u) => u.promoOptIn === true);
      if (optedIn.length === 0) {
        return 'Belum ada pengguna yang mengaktifkan izin promosi (*opt-in*).';
      }

      let delivered = 0;
      if (sock && typeof sock.sendMessage === 'function') {
        const payload = section('Info Promo Neara Store', [
          text,
          '',
          `Untuk berhenti menerima info promo, ketik *${prefix}optoutpromo*.`,
        ]);
        for (const u of optedIn) {
          try {
            await sock.sendMessage(toJid(u.number), { text: payload });
            delivered++;
          } catch {
            // Skip unreachable recipient
          }
        }
      } else {
        delivered = optedIn.length;
      }

      return section('Broadcast Promosi (Opt-In)', [
        `Penerima dengan izin opt-in: *${optedIn.length}* pengguna`,
        `Diproses: *${delivered}*`,
        sock ? 'Pesan dikirim melalui koneksi WhatsApp aktif.' : 'Siap dikirim saat sesi Baileys terhubung.',
      ]);
    }

    return null;
  },
};
