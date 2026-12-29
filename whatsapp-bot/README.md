# Neara Bot — Dekat Meski Jauh

Bot WhatsApp modular berbasis Node.js (CommonJS) & Baileys untuk kebutuhan **Entertainment**, **Productivity**, **Administration**, dan **Business & Marketplace**.

## Identitas Owner Utama
- **Nama**: Handi
- **Nomor**: `6285800650661`
- **Status**: Main Owner
- **Peran**: Super Administrator *(dilindungi sistem; tidak dapat dihapus atau diturunkan statusnya)*

## Arsitektur Pipeline
```
otak.js → Neara.js → Plugin Manager → Plugins → Database (database/*.json)
```

- **`otak.js`**: Pusat kendali bot, koneksi WhatsApp (Baileys), session/auth, inisialisasi database, loader plugin, penjadwal otomatis, dan reconnect.
- **`Neara.js`**: Message handler & pemrosesan command (pengganti `case.js`), identifikasi peran, validasi izin, anti-spam, auto-reply FAQ, dan error handling.
- **`settings.js` & `config.js`**: Identitas, prefix, konfigurasi owner, AI Gemini server-side, payment gateway, dan interval otomasi.
- **`system/pluginManager.js`**: Validasi struktur & keamanan plugin sebelum dimuat, beserta lifecycle lengkap (`.listplugin`, `.getplugin`, `.installplugin`, `.deleteplugin`, `.enableplugin`, `.disableplugin`, `.reloadplugin`).

## Menjalankan Standalone
```bash
cd whatsapp-bot
npm install
npm test
npm start
```

Untuk mode pengembangan dengan auto-restart:
```bash
npm run dev
```

## Menjalankan di Panel Pterodactyl
1. Klik **Unduh Proyek (.zip)** pada dashboard Neara Bot.
2. Upload & extract isi folder `whatsapp-bot/` ke root server Pterodactyl (Egg **Node.js 18 / 20**).
3. Atur **Main File / Startup File** ke `otak.js` (perintah start: `npm start` atau `node otak.js`).
4. Jalankan server — `npm install` akan memasang Baileys dan dependensi lainnya.
5. Hubungkan ke WhatsApp dengan **QR Code** yang muncul di console, atau salin `.env.example` menjadi `.env` dan isi `PAIRING_NUMBER=628xxxxxxxxxx` untuk login menggunakan **Pairing Code** (lebih rapi di console Pterodactyl).

## Konfigurasi Environment (`.env`)
```env
PAIRING_NUMBER=
GEMINI_API_KEY=your_gemini_api_key
PAYMENT_GATEWAY_PROVIDER=manual_verification
PAYMENT_GATEWAY_SERVER_KEY=
```

## Catatan Pembayaran
Bot **tidak pernah** mengklaim pembayaran berhasil hanya berdasarkan pesan pengguna. Verifikasi pembayaran wajib dilakukan oleh owner (`.confirmtx`) atau webhook payment gateway resmi (Midtrans / Xendit / Tripay).

## Pengujian Otomatis
Jalankan `npm test` (atau `node test.js`) untuk memverifikasi:
- Proteksi akun Main Owner (`6285800650661`)
- Hak akses & permission command owner vs pengguna biasa
- Alur produk, pesanan, voucher, dan verifikasi pembayaran
- Siklus penuh Plugin Manager (list, get, disable, enable, reload, install, delete)
- Keamanan kalkulator tanpa `eval` & CRUD pengingat
