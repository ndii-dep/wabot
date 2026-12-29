'use strict';

/**
 * Automated verification suite for Neara Bot
 * Runs against a temporary isolated snapshot so production database/*.json stays clean.
 */

const assert = require('assert');
const { initializeCore } = require('./otak');
const settings = require('./settings');
const { resetRateLimits } = require('./system/security');

async function runTests() {
  const core = initializeCore({ startAutomation: false, silentLogs: true });
  const { db, pluginManager, handleMessage } = core;

  // Snapshot collections modified by tests so we restore them cleanly afterward
  const collections = [
    'owners',
    'products',
    'orders',
    'transactions',
    'reminders',
    'vouchers',
    'promotions',
    'users',
    'qris',
    'settings',
  ];
  const snapshot = {};
  for (const col of collections) {
    snapshot[col] = db.read(col);
  }

  let passed = 0;
  async function test(name, fn) {
    resetRateLimits();
    await fn();
    passed++;
    console.log(`PASS  ${name}`);
  }

  const OWNER = { senderNumber: settings.owner.number, senderName: settings.owner.name };
  const USER = { senderNumber: '6287700001111', senderName: 'Uji Pelanggan' };

  try {
    await test('All required plugins load and validate cleanly', async () => {
      const list = pluginManager.list();
      assert.ok(list.length >= 21, `Expected >= 21 plugins, got ${list.length}`);
      const names = new Set(list.map((p) => p.name));
      for (const req of [
        'shop',
        'product',
        'order',
        'transaction',
        'promotion',
        'owner',
        'premium',
        'group',
        'security',
        'ai',
        'translate',
        'reminder',
        'calculator',
        'games',
        'sticker',
        'quotes',
        'random',
        'profile',
        'economy',
        'leaderboard',
        'system',
      ]) {
        assert.ok(names.has(req), `Missing required plugin: ${req}`);
      }
    });

    await test('Main Owner Handi (6285800650661) cannot be removed or demoted', async () => {
      const res = await handleMessage('.delowner 6285800650661', OWNER);
      assert.ok(res.reply.includes('dilindungi') || res.reply.includes('tidak dapat dihapus'));
      assert.strictEqual(db.isMainOwner('6285800650661'), true);
      assert.strictEqual(db.isOwner('6285800650661'), true);
    });

    await test('Regular user cannot add/remove owners or run plugin management', async () => {
      const res1 = await handleMessage('.addowner 628111111111|Tester', USER);
      assert.ok(res1.meta?.blocked === 'permission_denied');
      const res2 = await handleMessage('.disableplugin quotes', USER);
      assert.ok(res2.meta?.blocked === 'permission_denied');
    });

    await test('Owner can add and remove additional owner without affecting Main Owner', async () => {
      const addRes = await handleMessage('.addowner 628119998887|Admin Uji|Co-Owner', OWNER);
      assert.ok(addRes.reply.includes('Owner Tambahan Ditambahkan'));
      assert.strictEqual(addRes.media?.type, 'image');
      assert.strictEqual(addRes.media?.mimeType, 'image/png');
      assert.ok(addRes.mentions?.includes('628119998887@s.whatsapp.net'));
      assert.strictEqual(db.isOwner('628119998887'), true);

      const delRes = await handleMessage('.delowner 628119998887', OWNER);
      assert.ok(delRes.reply.includes('telah dihapus'));
      assert.strictEqual(delRes.media?.type, 'image');
      assert.strictEqual(delRes.media?.mimeType, 'image/png');
      assert.ok(delRes.mentions?.includes('628119998887@s.whatsapp.net'));
      assert.strictEqual(db.isOwner('628119998887'), false);
      assert.strictEqual(db.isOwner('6285800650661'), true);
    });

    await test('Business flow: .addproduct -> .shop -> .buy -> .order -> .confirmtx guard', async () => {
      const addRes = await handleMessage('.addproduct uji01|Panel Uji|15000|5|Hosting|Deskripsi uji', OWNER);
      assert.ok(addRes.reply.includes('Produk Berhasil Ditambahkan'));

      const shopRes = await handleMessage('.shop', USER);
      assert.ok(shopRes.reply.includes('Panel Uji'));

      const buyRes = await handleMessage('.buy uji01', USER);
      assert.ok(buyRes.reply.includes('Langkah Pemesanan'));

      const orderRes = await handleMessage('.order uji01|2', USER);
      assert.ok(orderRes.reply.includes('Pesanan Berhasil Dibuat'));
      const createdOrder = db.read('orders')[0];
      assert.strictEqual(createdOrder.finalAmount, 30000);
      assert.strictEqual(createdOrder.paymentStatus, 'Belum Dibayar');

      // Regular user CANNOT self-confirm payment
      const userConfirm = await handleMessage(`.confirmtx ${createdOrder.id}|FAKE`, USER);
      assert.strictEqual(userConfirm.meta?.blocked, 'permission_denied');

      // Owner CAN confirm after verification
      const ownerConfirm = await handleMessage(`.confirmtx ${createdOrder.id}|MUTASI-001`, OWNER);
      assert.ok(ownerConfirm.reply.includes('Pembayaran Terverifikasi'));
      const updatedOrder = db.read('orders').find((o) => o.id === createdOrder.id);
      assert.strictEqual(updatedOrder.paymentStatus, 'Lunas');
    });

    await test('Plugin lifecycle: list -> get -> disable -> enable -> reload -> install -> delete', async () => {
      const listRes = await handleMessage('.listplugin', OWNER);
      assert.ok(listRes.reply.includes('shop'));

      const getRes = await handleMessage('.getplugin quotes', OWNER);
      assert.ok(getRes.reply.includes('Plugin · quotes'));
      assert.strictEqual(getRes.media?.type, 'document');
      assert.strictEqual(getRes.media?.fileName, 'quotes.js');
      assert.ok(getRes.media?.dataUrl?.startsWith('data:application/javascript;base64,'));

      await handleMessage('.disableplugin quotes', OWNER);
      const disabledCall = await handleMessage('.quote', USER);
      assert.strictEqual(disabledCall.meta?.disabled, true);

      await handleMessage('.enableplugin quotes', OWNER);
      const enabledCall = await handleMessage('.quote', USER);
      assert.ok(enabledCall.reply && enabledCall.reply.includes('Kategori Quotes'));
      assert.ok(Array.isArray(enabledCall.buttons) && enabledCall.buttons.length >= 8);

      const reloadRes = await handleMessage('.reloadplugin quotes', OWNER);
      assert.ok(reloadRes.reply.includes('dimuat ulang'));

      // Install invalid plugin must fail safely
      const badInstall = await handleMessage(
        '.installplugin custom|bad.js|module.exports = { name: "bad" }',
        OWNER
      );
      assert.ok(badInstall.meta?.error === true);

      // Install valid plugin, run command, then delete
      const validSource = `module.exports = { name: 'ujiping', description: 'Plugin uji', command: ['ujiping'], alias: [], category: 'Custom', permission: 'public', async execute() { return 'pong-uji'; } };`;
      const goodInstall = await handleMessage(
        `.installplugin custom|ujiping.js|${validSource}`,
        OWNER
      );
      assert.ok(goodInstall.reply.includes('Plugin Berhasil Dipasang'));

      const runCustom = await handleMessage('.ujiping', USER);
      assert.strictEqual(runCustom.reply, 'pong-uji');

      const delCustom = await handleMessage('.deleteplugin ujiping', OWNER);
      assert.ok(delCustom.reply.includes('telah dihapus'));
    });

    await test('Safe calculator evaluates math without eval and rejects invalid tokens', async () => {
      const ok = await handleMessage('.calc (12 + 8) * 5 / 2', USER);
      assert.ok(ok.reply.includes('50'));

      const bad = await handleMessage('.calc process.exit(1)', USER);
      assert.strictEqual(bad.meta?.error, true);
    });

    await test('Reminder CRUD saves and deletes real database entries', async () => {
      const add = await handleMessage('.reminder 10m|Cek invoice pelanggan', USER);
      assert.ok(add.reply.includes('Pengingat Tersimpan'));
      const saved = db.read('reminders')[0];
      assert.strictEqual(saved.message, 'Cek invoice pelanggan');

      const del = await handleMessage(`.delreminder ${saved.id}`, USER);
      assert.ok(del.reply.includes('berhasil dihapus'));
    });

    await test('FAQ auto-reply responds cleanly without command prefix', async () => {
      const res = await handleMessage('Halo, bagaimana cara pesan produk?', USER);
      assert.strictEqual(res.meta?.action, 'faq_autoreply');
      assert.ok(res.reply.includes('.shop'));
    });

    await test('Self messages (fromMe) execute commands without looping or triggering FAQ', async () => {
      const sentIds = [];
      const mockSock = {
        user: { id: '6285800650661:1@s.whatsapp.net', name: 'Neara Bot' },
        sendMessage: async (_jid, payload) => {
          const id = `BOT-OUT-${sentIds.length + 1}`;
          sentIds.push({ id, payload });
          return { key: { id, fromMe: true } };
        },
      };

      // Self command .menu in DM with customer should execute as the bot owner
      const menuRes = await handleMessage(
        {
          key: { id: 'SELF-CMD-1', remoteJid: '6287700001111@s.whatsapp.net', fromMe: true },
          message: { conversation: '.menu' },
        },
        { sock: mockSock }
      );
      assert.strictEqual(menuRes.handled, true);
      assert.strictEqual(sentIds.length, 1);
      const deliveredText = menuRes.reply || sentIds[0].payload?.text || '';
      assert.ok(deliveredText.includes('Neara Bot — Dekat Meski Jauh'));

      // Re-processing bot's own sent reply ID must be ignored (no infinite loop)
      const echoRes = await handleMessage(
        {
          key: { id: sentIds[0].id, remoteJid: '6287700001111@s.whatsapp.net', fromMe: true },
          message: { conversation: deliveredText },
        },
        { sock: mockSock }
      );
      assert.strictEqual(echoRes.handled, false);
      assert.strictEqual(echoRes.meta?.skipped, 'bot_echo');

      // Non-command self message containing FAQ keyword must NOT auto-reply
      const faqSelf = await handleMessage(
        {
          key: { id: 'SELF-CHAT-2', remoteJid: '6287700001111@s.whatsapp.net', fromMe: true },
          message: { conversation: 'cara pesan produk lewat sini ya' },
        },
        { sock: mockSock }
      );
      assert.strictEqual(faqSelf.handled, false);
      assert.strictEqual(sentIds.length, 1);
    });

    await test('Sticker command sends actual WebP sticker buffer instead of a file path', async () => {
      const sentPayloads = [];
      const mockSock = {
        user: { id: '6285800650661:1@s.whatsapp.net', name: 'Neara Bot' },
        sendMessage: async (_jid, payload) => {
          sentPayloads.push(payload);
          return { key: { id: `STK-MSG-${sentPayloads.length}`, fromMe: true } };
        },
      };

      const res = await handleMessage('.sticker Dekat Meski Jauh', {
        ...USER,
        sock: mockSock,
      });
      assert.strictEqual(res.handled, true);
      assert.strictEqual(res.media?.type, 'sticker');
      assert.strictEqual(res.media?.mimeType, 'image/webp');
      assert.ok(res.media?.dataUrl?.startsWith('data:image/webp;base64,'));
      assert.ok(!String(res.reply || '').includes('temp/'));
      assert.ok(sentPayloads.some((p) => Buffer.isBuffer(p.sticker)));
    });

    await test('Brat and BratVid stickers embed EXIF "Sticker By • Neara Bot"', async () => {
      const { readExifFromWebp } = require('./lib/exif');
      const sent = [];
      const mockSock = {
        user: { id: '6285800650661:1@s.whatsapp.net', name: 'Neara Bot' },
        sendMessage: async (_jid, payload) => {
          sent.push(payload);
          return { key: { id: `BRAT-${sent.length}`, fromMe: true } };
        },
      };

      const bratRes = await handleMessage('.brat dekat meski jauh', { ...USER, sock: mockSock });
      assert.strictEqual(bratRes.media?.type, 'sticker');
      assert.strictEqual(bratRes.media?.mimeType, 'image/webp');
      const bratBuf = Buffer.from(bratRes.media.dataUrl.split(',')[1], 'base64');
      const bratExif = readExifFromWebp(bratBuf);
      assert.strictEqual(bratExif?.['sticker-pack-name'], 'Sticker By');
      assert.strictEqual(bratExif?.['sticker-pack-publisher'], 'Neara Bot');

      const bratVidRes = await handleMessage('.bratvid aku suka kamu', { ...USER, sock: mockSock });
      assert.strictEqual(bratVidRes.media?.type, 'sticker');
      assert.strictEqual(bratVidRes.media?.mimeType, 'image/webp');
      const vidBuf = Buffer.from(bratVidRes.media.dataUrl.split(',')[1], 'base64');
      const vidExif = readExifFromWebp(vidBuf);
      assert.strictEqual(vidExif?.['sticker-pack-name'], 'Sticker By');
      assert.strictEqual(vidExif?.['sticker-pack-publisher'], 'Neara Bot');
    });

    await test('Quotes button list covers requested categories and returns authentic quote', async () => {
      const listRes = await handleMessage('.quote', USER);
      assert.ok(Array.isArray(listRes.buttons));
      const labels = listRes.buttons.map((b) => b.label.toLowerCase());
      for (const req of ['islam', 'motivasi', 'bisnis', 'semangat', 'move on', 'healing', 'lonely', 'sad']) {
        assert.ok(labels.includes(req), `Missing quote category button: ${req}`);
      }
      const islamRes = await handleMessage('.quote islam', USER);
      assert.ok(islamRes.reply && islamRes.reply.includes('Quote · Islam'));
    });

    await test('Multi-QRIS CRUD (.addqris -> .listqris -> .setqris -> .qris -> .delqris)', async () => {
      const add1 = await handleMessage('.addqris QRIS Utama|All Payment|https://example.com/q1.png', OWNER);
      assert.ok(add1.reply.includes('QRIS Berhasil Ditambahkan'));
      const add2 = await handleMessage('.addqris QRIS Cadangan|DANA Only|https://example.com/q2.png', OWNER);
      assert.ok(add2.reply.includes('QRIS Berhasil Ditambahkan'));

      const qrisList = db.read('qris');
      assert.strictEqual(qrisList.length, 2);
      assert.strictEqual(qrisList[0].isPrimary, true);

      const listRes = await handleMessage('.listqris', USER);
      assert.ok(listRes.reply.includes('QRIS Utama'));
      assert.ok(listRes.reply.includes('QRIS Cadangan'));

      const setRes = await handleMessage(`.setqris ${qrisList[1].id}`, OWNER);
      assert.ok(setRes.reply.includes('QRIS Utama Diperbarui'));

      const showRes = await handleMessage('.qris', USER);
      assert.ok(showRes.reply.includes('QRIS Cadangan'));
      assert.ok(showRes.reply.includes('https://example.com/q2.png'));

      const delRes = await handleMessage(`.delqris ${qrisList[0].id}`, OWNER);
      assert.ok(delRes.reply.includes('telah dihapus'));
      const delRes2 = await handleMessage(`.delqris ${qrisList[1].id}`, OWNER);
      assert.ok(delRes2.reply.includes('telah dihapus'));
    });

    await test('Owner can toggle .autoread, .handleself, and .menu displays live WIB date', async () => {
      const offRead = await handleMessage('.autoread off', OWNER);
      assert.ok(offRead.reply.includes('Nonaktif'));
      assert.strictEqual(db.getSettings().autoRead, false);

      const onRead = await handleMessage('.autoread on', OWNER);
      assert.ok(onRead.reply.includes('Aktif'));
      assert.strictEqual(db.getSettings().autoRead, true);

      const offSelf = await handleMessage('.handleself off', OWNER);
      assert.ok(offSelf.reply.includes('Nonaktif'));
      const skippedSelf = await handleMessage(
        { key: { id: 'SELF-OFF-1', remoteJid: '6287700001111@s.whatsapp.net', fromMe: true }, message: { conversation: '.menu' } },
        {}
      );
      assert.strictEqual(skippedSelf.handled, false);
      assert.strictEqual(skippedSelf.meta?.skipped, 'self_disabled');

      const onSelf = await handleMessage('.handleself on', OWNER);
      assert.ok(onSelf.reply.includes('Aktif'));

      const menuRes = await handleMessage('.menu', OWNER);
      assert.ok(menuRes.reply.includes('2026') && menuRes.reply.includes('WIB'));
      assert.ok(Array.isArray(menuRes.buttons) && menuRes.buttons.length >= 6);
      assert.ok(menuRes.reply.lastIndexOf('_Tip:') > menuRes.reply.indexOf('*Sticker*'));

      const stickerMenu = await handleMessage('.menu sticker', OWNER);
      assert.ok(stickerMenu.reply.includes('.sticker\n.stiker\n.stc'));
      assert.ok(stickerMenu.reply.includes('.brat\n.bratvid'));
    });

    await test('Menu and quotes send clean text on WhatsApp without Native Flow relay', async () => {
      const relayed = [];
      const sentTexts = [];
      const liveSock = {
        user: { id: '6285800650661:1@s.whatsapp.net', name: 'Neara Bot' },
        relayMessage: async (jid, message, opts) => {
          relayed.push({ jid, message, opts });
          return opts.messageId;
        },
        sendMessage: async (_jid, payload) => {
          sentTexts.push(payload);
          return { key: { id: `TXT-${sentTexts.length}`, fromMe: true } };
        },
      };

      const menuRes = await handleMessage('.menu', { ...USER, sock: liveSock });
      assert.strictEqual(relayed.length, 0);
      assert.strictEqual(sentTexts.length, 1);
      assert.ok(sentTexts[0].text.includes('Neara Bot — Dekat Meski Jauh'));
      assert.ok(!sentTexts[0].text.includes('Pilih tombol'));
      assert.ok(menuRes.reply && menuRes.reply.includes('Neara Bot'));

      const quoteRes = await handleMessage('.quote', { ...USER, sock: liveSock });
      assert.strictEqual(relayed.length, 0);
      assert.strictEqual(sentTexts.length, 2);
      assert.ok(sentTexts[1].text.includes('Kategori Quotes'));
      assert.ok(sentTexts[1].text.includes('.quote islam'));
      assert.ok(Array.isArray(quoteRes.buttons) && quoteRes.buttons.length >= 8);
    });

    await test('.owner sends native WhatsApp vCard contact alongside stylized profile', async () => {
      const sentPayloads = [];
      const mockSock = {
        user: { id: '6285800650661:1@s.whatsapp.net', name: 'Neara Bot' },
        sendMessage: async (_jid, payload) => {
          sentPayloads.push(payload);
          return { key: { id: `OWN-${sentPayloads.length}`, fromMe: true } };
        },
      };

      const res = await handleMessage('.owner', { ...USER, sock: mockSock });
      assert.strictEqual(res.handled, true);
      const contactPayload = sentPayloads.find((p) => p.contacts && Array.isArray(p.contacts.contacts));
      assert.ok(contactPayload, 'Expected Baileys contacts payload for .owner');
      const vcard = contactPayload.contacts.contacts[0].vcard;
      assert.ok(vcard.includes('BEGIN:VCARD'));
      assert.ok(vcard.includes('waid=6285800650661'));
      assert.ok(vcard.includes('FN:Handi'));
      assert.ok(res.contacts?.contacts?.length >= 1);
      assert.ok(res.reply && res.reply.includes('Handi'));
    });

    await test('Self mode (.self) silently ignores non-owner commands and FAQ while allowing owner/fromMe', async () => {
      const sent = [];
      const mockSock = {
        user: { id: '6285800650661:1@s.whatsapp.net', name: 'Neara Bot' },
        sendMessage: async (_jid, payload) => {
          sent.push(payload);
          return { key: { id: `SLF-${sent.length}`, fromMe: true } };
        },
      };

      const toggleRes = await handleMessage('.self', { ...OWNER, sock: mockSock });
      assert.strictEqual(db.getSettings().mode, 'self');
      assert.ok(toggleRes.reply.includes('self'));
      const baselineSent = sent.length;

      // Stranger tries command -> ZERO replies on live WhatsApp
      const strangerCmd = await handleMessage(
        {
          key: { id: 'STR-1', remoteJid: '6287700001111@s.whatsapp.net', fromMe: false },
          message: { conversation: '.menu' },
        },
        { sock: mockSock }
      );
      assert.strictEqual(strangerCmd.handled, false);
      assert.strictEqual(strangerCmd.meta?.skipped, 'self_mode');
      assert.strictEqual(sent.length, baselineSent);

      // Stranger tries FAQ keyword -> ZERO replies on live WhatsApp
      const strangerFaq = await handleMessage(
        {
          key: { id: 'STR-2', remoteJid: '6287700001111@s.whatsapp.net', fromMe: false },
          message: { conversation: 'halo bagaimana cara pesan produk?' },
        },
        { sock: mockSock }
      );
      assert.strictEqual(strangerFaq.handled, false);
      assert.strictEqual(sent.length, baselineSent);

      // Stranger tries unknown command spam -> ZERO replies
      const strangerUnknown = await handleMessage(
        {
          key: { id: 'STR-3', remoteJid: '6287700001111@s.whatsapp.net', fromMe: false },
          message: { conversation: '.spamrandom123' },
        },
        { sock: mockSock }
      );
      assert.strictEqual(strangerUnknown.handled, false);
      assert.strictEqual(sent.length, baselineSent);

      // Owner CAN still run commands in self mode
      const ownerCmd = await handleMessage(
        {
          key: { id: 'OWN-SELF-1', remoteJid: '6287700001111@s.whatsapp.net', fromMe: true },
          message: { conversation: '.ping' },
        },
        { sock: mockSock }
      );
      assert.strictEqual(ownerCmd.handled, true);
      assert.strictEqual(sent.length, baselineSent + 1);

      // Restore public mode
      await handleMessage('.public', { ...OWNER, sock: mockSock });
      assert.strictEqual(db.getSettings().mode, 'public');
    });

    await test('Group .kick resolves @lid participant, supports reply/mention, and handles WhatsApp errors gracefully', async () => {
      const updated = [];
      const groupSock = {
        user: { id: '6285800650661:1@s.whatsapp.net', lid: '999000111@lid', name: 'Neara Bot' },
        groupMetadata: async () => ({
          participants: [
            { id: '999000111@lid', phoneNumber: '6285800650661@s.whatsapp.net', admin: 'admin' },
            { id: '123456789012345@lid', phoneNumber: '6289912345678@s.whatsapp.net', admin: null },
            { id: '555666777@lid', phoneNumber: '6281100002222@s.whatsapp.net', admin: 'superadmin' },
          ],
        }),
        groupParticipantsUpdate: async (jid, targets, action) => {
          updated.push({ jid, targets, action });
          return [{ status: '200', jid: targets[0] }];
        },
        sendMessage: async () => ({ key: { id: 'GRP-1', fromMe: true } }),
      };

      // Kick by phone number resolves exact @lid participant.id from groupMetadata
      const kickRes = await handleMessage(
        {
          key: {
            id: 'KICK-1',
            remoteJid: '120363000000001@g.us',
            participant: '6285800650661@s.whatsapp.net',
            fromMe: true,
          },
          message: { conversation: '.kick 6289912345678' },
        },
        { sock: groupSock }
      );
      assert.strictEqual(updated.length, 1);
      assert.strictEqual(updated[0].targets[0], '123456789012345@lid');
      assert.strictEqual(updated[0].action, 'remove');
      assert.ok(kickRes.reply && kickRes.reply.includes('dikeluarkan'));
      assert.strictEqual(kickRes.media?.type, 'image');
      assert.strictEqual(kickRes.media?.mimeType, 'image/png');
      assert.ok(kickRes.mentions?.includes('123456789012345@lid'));

      // Kick superadmin is blocked before calling WhatsApp
      const superRes = await handleMessage(
        {
          key: {
            id: 'KICK-2',
            remoteJid: '120363000000001@g.us',
            participant: '6285800650661@s.whatsapp.net',
            fromMe: true,
          },
          message: {
            extendedTextMessage: {
              text: '.kick',
              contextInfo: { participant: '555666777@lid' },
            },
          },
        },
        { sock: groupSock }
      );
      assert.strictEqual(updated.length, 1);
      assert.ok(superRes.reply.includes('superadmin'));

      // internal-server-error from WhatsApp returns clean guidance instead of crashing command
      const errorSock = {
        ...groupSock,
        groupParticipantsUpdate: async () => {
          throw new Error('internal-server-error');
        },
      };
      const errRes = await handleMessage(
        {
          key: {
            id: 'KICK-3',
            remoteJid: '120363000000001@g.us',
            participant: '6285800650661@s.whatsapp.net',
            fromMe: true,
          },
          message: { conversation: '.kick 6289912345678' },
        },
        { sock: errorSock }
      );
      assert.strictEqual(errRes.meta?.error, undefined);
      assert.ok(errRes.reply.includes('internal-server-error'));
      assert.ok(errRes.reply.includes('admin grup'));
    });

    await test('Canvas event cards render valid PNG banners for all 7 event types, bot card, and .testcard', async () => {
      const {
        renderEventCard,
        renderProfileCard,
        resolveAuraRole,
        AURA_THEMES,
        markGroupEventSent,
        wasGroupEventRecentlySent,
      } = require('./lib/canvas');
      const sharp = require('sharp');
      const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

      // Verify role-to-aura resolution including mainowner (without underscore)
      assert.strictEqual(resolveAuraRole({ roleKey: 'admin' }), 'admin');
      assert.strictEqual(resolveAuraRole({ roleKey: 'owner' }), 'owner');
      assert.strictEqual(resolveAuraRole({ roleKey: 'mainowner' }), 'owner');
      assert.strictEqual(resolveAuraRole({ roleKey: 'main_owner' }), 'owner');
      assert.strictEqual(resolveAuraRole({ roleKey: 'premium' }), 'premium');
      assert.strictEqual(resolveAuraRole({ roleKey: 'user' }), 'user');
      assert.strictEqual(resolveAuraRole({ roleKey: 'bot' }), 'bot');
      assert.strictEqual(resolveAuraRole({ isBot: true }), 'bot');
      assert.strictEqual(AURA_THEMES.bot.gradientAura, true);

      // Build a small synthetic avatar PNG buffer to verify circular PP embedding
      const fakeAvatar = await sharp({
        create: { width: 120, height: 120, channels: 4, background: { r: 20, g: 184, b: 166, alpha: 1 } },
      })
        .png()
        .toBuffer();

      const types = ['welcome', 'goodbye', 'promote', 'demote', 'kick', 'addowner', 'delowner', 'bot'];
      for (const type of types) {
        const buf = await renderEventCard({
          type,
          userName: 'Dina Kartika',
          userTag: '6289876543210',
          groupName: 'Neara Community',
          memberCount: 42,
          role: 'Co-Owner',
          avatarBuffer: fakeAvatar,
        });
        assert.ok(Buffer.isBuffer(buf) && buf.length > 5000, `Expected valid PNG buffer for ${type}`);
        assert.ok(buf.subarray(0, 4).equals(pngMagic), `Invalid PNG signature for ${type}`);
      }

      for (const roleKey of ['admin', 'owner', 'user', 'premium', 'bot']) {
        const profBuf = await renderProfileCard({
          name: `Test ${roleKey}`,
          number: '628123456789',
          roleKey,
          avatarBuffer: fakeAvatar,
        });
        assert.ok(Buffer.isBuffer(profBuf) && profBuf.length > 5000, `Expected valid profile PNG for ${roleKey}`);
        assert.ok(profBuf.subarray(0, 4).equals(pngMagic), `Invalid PNG signature for profile ${roleKey}`);
      }

      markGroupEventSent('120363000000001@g.us', '6289912345678', 'promote');
      assert.strictEqual(wasGroupEventRecentlySent('120363000000001@g.us', '6289912345678', 'promote'), true);
      assert.strictEqual(wasGroupEventRecentlySent('120363000000001@g.us', '6289912345678', 'demote'), false);

      const previewRes = await handleMessage('.testcard welcome Handi', OWNER);
      assert.strictEqual(previewRes.media?.type, 'image');
      assert.strictEqual(previewRes.media?.mimeType, 'image/png');
      assert.ok(previewRes.media?.dataUrl?.startsWith('data:image/png;base64,'));
      assert.ok(previewRes.reply && previewRes.reply.includes('welcome'));

      const botPreviewRes = await handleMessage('.testcard bot', OWNER);
      assert.strictEqual(botPreviewRes.media?.type, 'image');
      assert.ok(botPreviewRes.reply && botPreviewRes.reply.includes('bot'));
    });

    await test('.me and .profile generate Canvas PNG profile cards with role badge and mention', async () => {
      const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
      for (const cmd of ['.me', '.profile']) {
        const res = await handleMessage(cmd, OWNER);
        assert.strictEqual(res.media?.type, 'image');
        assert.strictEqual(res.media?.mimeType, 'image/png');
        const buf = Buffer.from(res.media.dataUrl.split(',')[1], 'base64');
        assert.ok(buf.length > 5000, `Expected substantial PNG for ${cmd}`);
        assert.ok(buf.subarray(0, 4).equals(pngMagic), `Invalid PNG signature for ${cmd}`);
        assert.ok(res.reply && res.reply.includes(settings.owner.name));
        assert.ok(res.mentions?.includes(`${settings.owner.number}@s.whatsapp.net`));
      }
    });

    await test('Group .add adds member with Canvas welcome card, blocks duplicate, and handles 403 privacy invite', async () => {
      const calls = [];
      const addSock = {
        user: { id: '6285800650661:1@s.whatsapp.net', lid: '999000111@lid', name: 'Neara Bot' },
        groupMetadata: async () => ({
          subject: 'Neara Squad',
          participants: [
            { id: '999000111@lid', phoneNumber: '6285800650661@s.whatsapp.net', admin: 'admin' },
            { id: '6281100003333@s.whatsapp.net', admin: null },
          ],
        }),
        groupParticipantsUpdate: async (jid, targets, action) => {
          calls.push({ jid, targets, action });
          return [{ status: '200', jid: targets[0] }];
        },
        groupInviteCode: async () => 'ABC123INVITE',
        sendMessage: async () => ({ key: { id: 'ADD-1', fromMe: true } }),
      };

      const okRes = await handleMessage(
        {
          key: { id: 'ADD-CMD-1', remoteJid: '120363000000001@g.us', participant: '6285800650661@s.whatsapp.net', fromMe: true },
          message: { conversation: '.add 081299988877' },
        },
        { sock: addSock }
      );
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].action, 'add');
      assert.strictEqual(calls[0].targets[0], '6281299988877@s.whatsapp.net');
      assert.strictEqual(okRes.media?.type, 'image');
      assert.strictEqual(okRes.media?.mimeType, 'image/png');
      assert.ok(okRes.reply && okRes.reply.includes('6281299988877'));

      // Already inside group -> blocked without calling groupParticipantsUpdate
      const dupRes = await handleMessage(
        {
          key: { id: 'ADD-CMD-2', remoteJid: '120363000000001@g.us', participant: '6285800650661@s.whatsapp.net', fromMe: true },
          message: { conversation: '.add 6281100003333' },
        },
        { sock: addSock }
      );
      assert.strictEqual(calls.length, 1);
      assert.ok(dupRes.reply && dupRes.reply.includes('sudah berada'));

      // Privacy 403 -> returns invite link fallback
      const privSock = {
        ...addSock,
        groupParticipantsUpdate: async (_jid, targets) => [{ status: '403', jid: targets[0] }],
      };
      const privRes = await handleMessage(
        {
          key: { id: 'ADD-CMD-3', remoteJid: '120363000000001@g.us', participant: '6285800650661@s.whatsapp.net', fromMe: true },
          message: { conversation: '.add 6281233344455' },
        },
        { sock: privSock }
      );
      assert.ok(privRes.reply && privRes.reply.includes('https://chat.whatsapp.com/ABC123INVITE'));
    });

    await test('Neara AI respects live dashboard settings, Neara identity guard, and tracks usage', async () => {
      db.updateSettings({
        ai: {
          enabled: true,
          displayName: 'Neara',
          model: 'gemini-helium',
          thinkingLevel: 'minimal',
          systemInstruction: 'Jawab santai dan singkat.',
          totalRequests: 0,
        },
      });
      let captured = null;
      const aiRes = await handleMessage('.ai siapa kamu?', {
        ...USER,
        aiClient: async (opts) => {
          captured = opts;
          return 'Halo! Aku Neara, asisten dari Neara Bot.';
        },
      });
      assert.strictEqual(captured.model, 'gemini-helium');
      assert.strictEqual(captured.thinkingLevel, 'minimal');
      assert.ok(captured.systemInstruction.includes('Namamu adalah Neara'));
      assert.ok(aiRes.reply && aiRes.reply.includes('Neara AI'));
      assert.strictEqual(db.getSettings().ai.totalRequests, 1);
      assert.strictEqual(db.getSettings().ai.lastStatus, 'ok');

      // Disabled toggle stops replies politely
      db.updateSettings({ ai: { enabled: false } });
      const offRes = await handleMessage('.ai tes', {
        ...USER,
        aiClient: async () => {
          throw new Error('Should not be called when disabled');
        },
      });
      assert.ok(offRes.reply && offRes.reply.includes('dinonaktifkan'));

      // Switching to gemini-4-hydrogen safely upgrades minimal -> low
      db.updateSettings({ ai: { enabled: true, model: 'gemini-4-hydrogen', thinkingLevel: 'minimal' } });
      await handleMessage('.ai tes model', {
        ...USER,
        aiClient: async (opts) => {
          captured = opts;
          return 'Siap membantu!';
        },
      });
      assert.strictEqual(captured.model, 'gemini-4-hydrogen');
      assert.strictEqual(captured.thinkingLevel, 'low');
    });

    console.log(`\nALL ${passed} TESTS PASSED`);
  } finally {
    // Restore original database state cleanly
    for (const col of collections) {
      db.write(col, snapshot[col]);
    }
    pluginManager.loadAll();
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
