'use strict';

const os = require('os');
const {
  DIVIDER,
  THIN_DIVIDER,
  toSmallCaps,
  formatCurrentWib,
  formatDuration,
  kvLines,
  codeBlock,
  section,
} = require('../../lib/formatter');
const { parsePipeArgs } = require('../../lib/helpers');

const CATEGORY_ORDER = [
  'Business & Marketplace',
  'Administration',
  'Productivity',
  'Entertainment',
  'System',
];

module.exports = {
  name: 'system',
  description:
    'Menu utama, statistik sistem, konfigurasi bot, dan manajemen penuh plugin (list/get/install/delete/enable/disable/reload).',
  command: [
    'menu',
    'help',
    'stats',
    'ping',
    'listplugin',
    'getplugin',
    'installplugin',
    'deleteplugin',
    'enableplugin',
    'disableplugin',
    'reloadplugin',
    'setprefix',
    'botmode',
    'self',
    'public',
    'autoreply',
    'autoread',
    'handleself',
  ],
  alias: ['allmenu', 'info', 'status'],
  category: 'System',
  permission: 'owner',
  commandPermissions: {
    menu: 'public',
    help: 'public',
    allmenu: 'public',
    ping: 'public',
    info: 'public',
  },
  async execute(ctx) {
    const { command, args, text, prefix, db, pluginManager, settings, botSettings, role } = ctx;

    if (command === 'menu' || command === 'help' || command === 'allmenu' || command === 'info') {
      const plugins = pluginManager.list().filter((p) => p.enabled);
      const grouped = new Map();
      for (const p of plugins) {
        if (!grouped.has(p.category)) grouped.set(p.category, []);
        grouped.get(p.category).push(p);
      }

      const orderedCategories = Array.from(grouped.keys()).sort((a, b) => {
        const ia = CATEGORY_ORDER.indexOf(a);
        const ib = CATEGORY_ORDER.indexOf(b);
        if (ia === -1 && ib === -1) return a.localeCompare(b);
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      });

      const filterQuery = String(text || '').trim().toLowerCase();
      const filteredPlugin =
        filterQuery && !['all', 'semua'].includes(filterQuery)
          ? plugins.find((p) => p.name.toLowerCase() === filterQuery)
          : null;
      const filteredCategory =
        filterQuery && !['all', 'semua'].includes(filterQuery) && !filteredPlugin
          ? orderedCategories.find((c) => c.toLowerCase().includes(filterQuery))
          : null;

      const buildVerticalPluginLines = (item) => {
        const title = item.name.charAt(0).toUpperCase() + item.name.slice(1);
        const cmdLines = item.command.map((c) => `${prefix}${c}`);
        return [`◈ *${title}*`, ...cmdLines];
      };

      const menuLines = [
        `╭─ *${toSmallCaps('System Overview')}*`,
        ...kvLines([
          ['Tanggal', formatCurrentWib(settings.timezone)],
          ['Owner', `${settings.owner.name} (${settings.owner.number})`],
          ['Akses', role.label],
          ['Prefix · Mode', `\`${prefix}\` · ${botSettings.mode || 'public'}`],
          [
            'Auto Read / Reply',
            `${botSettings.autoRead !== false ? 'On' : 'Off'} / ${
              botSettings.autoReplyFaq !== false ? 'On' : 'Off'
            }`,
          ],
          ['Plugin Aktif', `${plugins.length} modul`],
        ]),
        '╰────────────────────',
      ];

      if (filteredPlugin) {
        menuLines.push('', THIN_DIVIDER, ...buildVerticalPluginLines(filteredPlugin));
      } else if (filteredCategory) {
        menuLines.push('', `╔══ ✦ *${toSmallCaps(filteredCategory)}*`, DIVIDER);
        for (const item of grouped.get(filteredCategory)) {
          menuLines.push(...buildVerticalPluginLines(item), '');
        }
        if (menuLines[menuLines.length - 1] === '') menuLines.pop();
      } else {
        for (const category of orderedCategories) {
          const items = grouped.get(category);
          menuLines.push('', `╔══ ✦ *${toSmallCaps(category)}*`, THIN_DIVIDER);
          items.forEach((item, idx) => {
            menuLines.push(...buildVerticalPluginLines(item));
            if (idx < items.length - 1) menuLines.push('');
          });
        }
      }

      // Single clean tip only at the very bottom
      menuLines.push(
        '',
        THIN_DIVIDER,
        `_Tip: Ketik \`${prefix}menu <nama>\` untuk melihat kategori tertentu (contoh: \`${prefix}menu sticker\`)._`
      );

      const categoryButtons = [
        { label: 'Sticker', command: `${prefix}menu sticker` },
        { label: 'Quotes', command: `${prefix}quote` },
        { label: 'Bisnis & Toko', command: `${prefix}menu business` },
        { label: 'Produktivitas', command: `${prefix}menu productivity` },
        { label: 'Admin', command: `${prefix}menu administration` },
        { label: 'Sistem', command: `${prefix}menu system` },
        { label: 'Semua Menu', command: `${prefix}menu all` },
      ];

      return {
        text: section(`${settings.botName} — ${settings.tagline}`, menuLines),
        buttons: categoryButtons,
      };
    }

    if (command === 'ping') {
      const memMb = (process.memoryUsage().rss / (1024 * 1024)).toFixed(1);
      return section(
        'Status Respons',
        kvLines([
          ['Uptime', formatDuration(process.uptime() * 1000)],
          ['Memori RSS', `${memMb} MB`],
          ['Runtime', `Node.js ${process.version}`],
          ['Mode', botSettings.mode || 'public'],
        ])
      );
    }

    if (command === 'stats' || command === 'status') {
      const users = db.read('users');
      const groups = db.read('groups');
      const products = db.read('products');
      const orders = db.read('orders');
      const txs = db.read('transactions');
      const plugins = pluginManager.list();
      const enabledCount = plugins.filter((p) => p.enabled).length;
      const memMb = (process.memoryUsage().rss / (1024 * 1024)).toFixed(1);

      return section('Statistik Sistem', [
        '*Identitas*',
        ...kvLines([
          ['Bot', `${settings.botName} · ${settings.tagline}`],
          ['Tanggal', formatCurrentWib(settings.timezone)],
          ['Owner Utama', `${settings.owner.name} (${settings.owner.number})`],
        ]),
        '',
        '*Data Tersimpan*',
        ...kvLines([
          ['Pengguna', `${users.length} akun`],
          ['Grup', `${groups.length} grup`],
          ['Produk', `${products.length} item`],
          ['Pesanan', `${orders.length} pesanan`],
          ['Transaksi', `${txs.length} catatan`],
        ]),
        '',
        '*Mesin & Sumber Daya*',
        ...kvLines([
          ['Plugin Aktif', `${enabledCount} dari ${plugins.length}`],
          ['Perintah Dijalankan', `${botSettings.stats?.totalCommands || 0} kali`],
          ['Platform', `${os.platform()} (${os.arch()})`],
          ['Memori Proses', `${memMb} MB`],
          ['Uptime', formatDuration(process.uptime() * 1000)],
        ]),
      ]);
    }

    // ---- Plugin Management Commands (Owner Only) ----
    if (command === 'listplugin') {
      const plugins = pluginManager.list();
      const grouped = new Map();
      for (const p of plugins) {
        if (!grouped.has(p.category)) grouped.set(p.category, []);
        grouped.get(p.category).push(p);
      }

      const lines = [];
      for (const [category, items] of grouped.entries()) {
        lines.push(`*${category}*`);
        for (const p of items) {
          const stateText = p.enabled ? 'Aktif' : 'Nonaktif';
          const cmds = p.command.slice(0, 4).map((c) => `\`${prefix}${c}\``).join('  ');
          lines.push(`  ◦ *${p.name}*  ·  ${stateText}  ·  ${p.permission}`);
          lines.push(`    ${cmds}`);
        }
        lines.push('');
      }
      return section(`Daftar Plugin (${plugins.length})`, lines);
    }

    if (command === 'getplugin') {
      const name = args[0];
      if (!name) return `Gunakan: \`${prefix}getplugin <nama_plugin>\``;
      const data = pluginManager.getSource(name);
      const fileName = `${data.name}.js`;
      const fileBuffer = Buffer.from(data.source, 'utf8');
      const preview =
        data.source.length > 1400
          ? data.source.slice(0, 1400) + '\n// ... (file lengkap terlampir)'
          : data.source;

      return {
        text: section(`Plugin · ${data.name}`, [
          ...kvLines([
            ['File', `\`${fileName}\``],
            ['Kategori', data.category],
            ['Izin', data.permission],
            ['Status', data.enabled ? 'Aktif' : 'Nonaktif'],
            ['Ukuran', `${(fileBuffer.length / 1024).toFixed(1)} KB`],
          ]),
          '',
          codeBlock(preview, 'js'),
        ]),
        media: {
          type: 'document',
          buffer: fileBuffer,
          mimeType: 'application/javascript',
          fileName,
          caption: `Source plugin ${data.name} (${data.category})`,
        },
        silentTextOnLive: true,
      };
    }

    if (command === 'installplugin') {
      const [category, filename, ...rest] = parsePipeArgs(text);
      const code = rest.join('|').trim();
      if (!category || !filename || !code) {
        return `Gunakan: \`${prefix}installplugin <kategori>|<namafile.js>|<kode_plugin_commonjs>\``;
      }
      const installed = pluginManager.install(category, filename, code);
      return section(
        'Plugin Berhasil Dipasang',
        kvLines([
          ['Nama', `*${installed.name}*`],
          ['Kategori', installed.category],
          ['Command', installed.command.map((c) => `\`${prefix}${c}\``).join('  ')],
          ['Izin', installed.permission],
        ])
      );
    }

    if (command === 'deleteplugin') {
      const name = args[0];
      if (!name) return `Gunakan: \`${prefix}deleteplugin <nama_plugin>\``;
      const removed = pluginManager.remove(name);
      return section('Plugin Dihapus', [
        `Plugin *${removed.name}* telah dihapus dari sistem.`,
      ]);
    }

    if (command === 'enableplugin') {
      const name = args[0];
      if (!name) return `Gunakan: \`${prefix}enableplugin <nama_plugin>\``;
      const updated = pluginManager.setEnabled(name, true);
      return `Plugin *${updated.name}* berhasil *diaktifkan*.`;
    }

    if (command === 'disableplugin') {
      const name = args[0];
      if (!name) return `Gunakan: \`${prefix}disableplugin <nama_plugin>\``;
      const updated = pluginManager.setEnabled(name, false);
      return `Plugin *${updated.name}* berhasil *dinonaktifkan*.`;
    }

    if (command === 'reloadplugin') {
      const target = args[0] || 'all';
      const result = pluginManager.reload(target);
      if (Array.isArray(result)) {
        return `Seluruh plugin (*${result.length}*) berhasil dimuat ulang.`;
      }
      return `Plugin *${result.name}* berhasil dimuat ulang.`;
    }

    if (command === 'setprefix') {
      const next = String(args[0] || '').trim();
      if (!next || next.length > 2) {
        return `Gunakan: \`${prefix}setprefix <prefix_1_2_karakter>\` (mis. \`.\`, \`!\`, \`/\`)`;
      }
      db.updateSettings({ prefix: next });
      return `Prefix bot diubah menjadi \`${next}\`.`;
    }

    if (command === 'self') {
      db.updateSettings({ mode: 'self' });
      return `Mode bot diubah menjadi *self*.\nPesan non-owner (termasuk FAQ & anti-spam) kini diabaikan secara senyap.`;
    }

    if (command === 'public') {
      db.updateSettings({ mode: 'public' });
      return `Mode bot diubah menjadi *public*.\nSemua pengguna kini dapat menggunakan perintah bot.`;
    }

    if (command === 'botmode') {
      const nextMode = String(args[0] || '').toLowerCase();
      if (!['public', 'self'].includes(nextMode)) {
        return `Gunakan: \`${prefix}botmode public\`, \`${prefix}botmode self\`, atau langsung \`${prefix}self\` / \`${prefix}public\``;
      }
      db.updateSettings({ mode: nextMode });
      return nextMode === 'self'
        ? `Mode bot diubah menjadi *self*.\nPesan non-owner (termasuk FAQ & anti-spam) kini diabaikan secara senyap.`
        : `Mode bot berhasil diubah menjadi *public*.`;
    }

    if (command === 'autoreply') {
      const next = String(args[0] || '').toLowerCase();
      if (!['on', 'off'].includes(next)) {
        return `Gunakan: \`${prefix}autoreply on\` atau \`${prefix}autoreply off\``;
      }
      db.updateSettings({ autoReplyFaq: next === 'on' });
      return `Auto-reply FAQ pelanggan diubah menjadi *${next === 'on' ? 'Aktif' : 'Nonaktif'}*.`;
    }

    if (command === 'autoread') {
      const next = String(args[0] || '').toLowerCase();
      if (!['on', 'off'].includes(next)) {
        return `Gunakan: \`${prefix}autoread on\` atau \`${prefix}autoread off\``;
      }
      db.updateSettings({ autoRead: next === 'on' });
      return `Auto-read pesan masuk diubah menjadi *${next === 'on' ? 'Aktif' : 'Nonaktif'}*.`;
    }

    if (command === 'handleself') {
      const next = String(args[0] || '').toLowerCase();
      if (!['on', 'off'].includes(next)) {
        return `Gunakan: \`${prefix}handleself on\` atau \`${prefix}handleself off\``;
      }
      db.updateSettings({ handleSelfMessages: next === 'on' });
      return `Mode respon perintah dari akun bot sendiri (\`fromMe\`) diubah menjadi *${
        next === 'on' ? 'Aktif' : 'Nonaktif'
      }*.`;
    }

    return null;
  },
};
