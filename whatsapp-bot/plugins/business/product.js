'use strict';

const { formatRupiah, formatProductCard, section } = require('../../lib/formatter');
const { parsePipeArgs } = require('../../lib/helpers');
const { sanitizeId } = require('../../lib/functions');

module.exports = {
  name: 'product',
  description: 'Manajemen katalog produk: tambah, edit, hapus, daftar, detail, stok, dan harga.',
  command: [
    'addproduct',
    'editproduct',
    'delproduct',
    'listproduct',
    'detailproduct',
    'setstock',
    'setprice',
  ],
  alias: ['addprod', 'delprod', 'produk'],
  category: 'Business & Marketplace',
  permission: 'owner',
  commandPermissions: {
    listproduct: 'public',
    detailproduct: 'public',
    produk: 'public',
  },
  async execute(ctx) {
    const { command, args, text, prefix, db, senderNumber } = ctx;

    if (command === 'listproduct' || command === 'produk') {
      const products = db.read('products');
      if (products.length === 0) {
        return section('Daftar Produk', 'Belum ada produk terdaftar.');
      }
      const lines = products.map((p, idx) => {
        const status = p.active === false ? 'Nonaktif' : 'Aktif';
        return `${idx + 1}. \`${p.id}\` — *${p.name}* · ${formatRupiah(p.price)} · Stok ${p.stock} · ${status}`;
      });
      return section(`Daftar Produk (${products.length})`, lines);
    }

    if (command === 'detailproduct') {
      const prodId = sanitizeId(args[0]);
      if (!prodId) return `Gunakan: *${prefix}detailproduct <id_produk>*`;
      const product = db.read('products').find((p) => p.id.toLowerCase() === prodId);
      if (!product) return `Produk \`${prodId}\` tidak ditemukan.`;
      return section('Detail Produk', formatProductCard(product));
    }

    if (command === 'addproduct' || command === 'addprod') {
      // Format: .addproduct id|nama|harga|stok(opsional)|kategori(opsional)|deskripsi(opsional)
      const [rawId, name, rawPrice, rawStock, rawCategory, rawDesc] = parsePipeArgs(text);
      const id = sanitizeId(rawId);
      const price = Number(rawPrice);
      const stock = rawStock !== undefined && rawStock !== '' ? Number(rawStock) : 10;

      if (!id || !name || !Number.isFinite(price) || price < 0) {
        return [
          'Format tidak valid.',
          `Gunakan: *${prefix}addproduct id|nama|harga|stok|kategori|deskripsi*`,
          `Contoh: *${prefix}addproduct produk04|VPS KVM 2GB|45000|15|VPS|Server Linux SSD 40GB*`,
        ].join('\n');
      }
      if (!Number.isFinite(stock) || stock < 0) {
        return 'Stok harus berupa angka 0 atau lebih.';
      }

      const products = db.read('products');
      if (products.some((p) => p.id.toLowerCase() === id)) {
        return `ID produk \`${id}\` sudah digunakan. Gunakan *${prefix}editproduct* untuk memperbarui.`;
      }

      const now = new Date().toISOString();
      const entry = {
        id,
        name: name.trim(),
        category: (rawCategory || 'Digital').trim(),
        price: Math.round(price),
        discountPercent: 0,
        stock: Math.round(stock),
        description: (rawDesc || 'Produk digital resmi Neara Store.').trim(),
        active: true,
        createdBy: senderNumber,
        createdAt: now,
        updatedAt: now,
      };
      products.push(entry);
      db.write('products', products);

      return section('Produk Berhasil Ditambahkan', formatProductCard(entry));
    }

    if (command === 'editproduct') {
      // Format: .editproduct id|nama|harga|stok|kategori|deskripsi
      const [rawId, name, rawPrice, rawStock, rawCategory, rawDesc] = parsePipeArgs(text);
      const id = sanitizeId(rawId);
      if (!id) {
        return `Gunakan: *${prefix}editproduct id|nama|harga|stok|kategori|deskripsi*`;
      }
      const products = db.read('products');
      const idx = products.findIndex((p) => p.id.toLowerCase() === id);
      if (idx === -1) return `Produk \`${id}\` tidak ditemukan.`;

      const p = products[idx];
      if (name) p.name = name.trim();
      if (rawPrice !== undefined && rawPrice !== '') {
        const price = Number(rawPrice);
        if (!Number.isFinite(price) || price < 0) return 'Harga harus berupa angka valid >= 0.';
        p.price = Math.round(price);
      }
      if (rawStock !== undefined && rawStock !== '') {
        const stock = Number(rawStock);
        if (!Number.isFinite(stock) || stock < 0) return 'Stok harus berupa angka valid >= 0.';
        p.stock = Math.round(stock);
      }
      if (rawCategory) p.category = rawCategory.trim();
      if (rawDesc) p.description = rawDesc.trim();
      p.updatedAt = new Date().toISOString();

      products[idx] = p;
      db.write('products', products);
      return section('Produk Diperbarui', formatProductCard(p));
    }

    if (command === 'setstock') {
      const id = sanitizeId(args[0]);
      const stock = Number(args[1]);
      if (!id || !Number.isFinite(stock) || stock < 0) {
        return `Gunakan: *${prefix}setstock <id_produk> <jumlah_stok>*`;
      }
      const products = db.read('products');
      const prod = products.find((p) => p.id.toLowerCase() === id);
      if (!prod) return `Produk \`${id}\` tidak ditemukan.`;
      prod.stock = Math.round(stock);
      prod.updatedAt = new Date().toISOString();
      db.write('products', products);
      return `Stok produk *${prod.name}* (\`${prod.id}\`) diperbarui menjadi *${prod.stock}*.`;
    }

    if (command === 'setprice') {
      const id = sanitizeId(args[0]);
      const price = Number(args[1]);
      if (!id || !Number.isFinite(price) || price < 0) {
        return `Gunakan: *${prefix}setprice <id_produk> <harga_baru>*`;
      }
      const products = db.read('products');
      const prod = products.find((p) => p.id.toLowerCase() === id);
      if (!prod) return `Produk \`${id}\` tidak ditemukan.`;
      prod.price = Math.round(price);
      prod.updatedAt = new Date().toISOString();
      db.write('products', products);
      return `Harga produk *${prod.name}* (\`${prod.id}\`) diperbarui menjadi *${formatRupiah(prod.price)}*.`;
    }

    if (command === 'delproduct' || command === 'delprod') {
      const id = sanitizeId(args[0]);
      if (!id) return `Gunakan: *${prefix}delproduct <id_produk>*`;
      const products = db.read('products');
      const target = products.find((p) => p.id.toLowerCase() === id);
      if (!target) return `Produk \`${id}\` tidak ditemukan.`;
      db.write(
        'products',
        products.filter((p) => p.id.toLowerCase() !== id)
      );
      return `Produk *${target.name}* (\`${target.id}\`) telah dihapus dari database.`;
    }

    return null;
  },
};
