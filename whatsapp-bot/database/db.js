'use strict';

const fs = require('fs');
const path = require('path');
const { MAIN_OWNER } = require('../settings');
const config = require('../config');
const { normalizePhone } = require('../lib/helpers');

const DB_DIR = config.paths.database;

const DEFAULT_SCHEMAS = {
  users: [],
  groups: [],
  owners: [
    {
      name: MAIN_OWNER.name,
      number: MAIN_OWNER.number,
      status: MAIN_OWNER.status,
      role: MAIN_OWNER.role,
      protected: true,
      addedBy: 'SYSTEM',
      addedAt: new Date().toISOString(),
    },
  ],
  premium: [],
  products: [],
  orders: [],
  transactions: [],
  reminders: [],
  promotions: [],
  vouchers: [],
  faq: [],
  qris: [],
  settings: {
    prefix: '.',
    mode: 'public',
    autoRead: true,
    autoReplyFaq: true,
    antiSpam: true,
    handleSelfMessages: true,
    stickerPackname: 'Sticker By',
    stickerAuthor: 'Neara Bot',
    welcomeMessage: 'Selamat datang di *{group}*! Ketik `.menu` untuk melihat layanan Neara Bot.',
    ai: {
      enabled: true,
      displayName: 'Neara',
      model: 'gemini-helium',
      thinkingLevel: 'low',
      personaPreset: 'friendly',
      systemInstruction:
        'Kamu adalah Neara (Neara Bot — Dekat Meski Jauh), asisten WhatsApp ramah berbahasa Indonesia yang ringkas, jelas, dan membantu. Gunakan format WhatsApp yang rapi (*tebal* seperlunya) tanpa markdown berlebihan.',
      totalRequests: 0,
      lastUsedAt: null,
      lastModel: 'gemini-helium',
      lastLatencyMs: null,
      lastStatus: 'siap',
      updatedAt: null,
    },
    disabledPlugins: [],
    bannedNumbers: [],
    stats: {
      totalCommands: 0,
      startedAt: new Date().toISOString(),
    },
  },
};

class Database {
  constructor(dbDir = DB_DIR) {
    this.dbDir = dbDir;
    this.cache = new Map();
    this.initialized = false;
  }

  init() {
    if (!fs.existsSync(this.dbDir)) {
      fs.mkdirSync(this.dbDir, { recursive: true });
    }
    for (const [name, fallback] of Object.entries(DEFAULT_SCHEMAS)) {
      this._ensureFile(name, fallback);
    }
    this._enforceMainOwner();
    this.initialized = true;
    return this;
  }

  _filePath(collection) {
    const safeName = String(collection || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeName) throw new Error('Nama koleksi database tidak valid.');
    const resolved = path.resolve(this.dbDir, `${safeName}.json`);
    if (!resolved.startsWith(path.resolve(this.dbDir) + path.sep)) {
      throw new Error('Akses path database ditolak.');
    }
    return resolved;
  }

  _ensureFile(collection, fallback) {
    const file = this._filePath(collection);
    if (!fs.existsSync(file)) {
      this._writeAtomic(file, fallback);
      this.cache.set(collection, structuredClone(fallback));
    } else {
      try {
        const raw = fs.readFileSync(file, 'utf8');
        const parsed = JSON.parse(raw);
        this.cache.set(collection, parsed);
      } catch {
        this._writeAtomic(file, fallback);
        this.cache.set(collection, structuredClone(fallback));
      }
    }
  }

  _writeAtomic(filePath, data) {
    const tmpFile = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2) + '\n', 'utf8');
    fs.renameSync(tmpFile, filePath);
  }

  read(collection) {
    if (!this.cache.has(collection)) {
      const fallback = DEFAULT_SCHEMAS[collection] ?? [];
      this._ensureFile(collection, fallback);
    }
    return structuredClone(this.cache.get(collection));
  }

  write(collection, data) {
    const file = this._filePath(collection);
    this._writeAtomic(file, data);
    this.cache.set(collection, structuredClone(data));
    if (collection === 'owners') {
      this._enforceMainOwner();
    }
    return this.read(collection);
  }

  reload(collection) {
    if (collection) {
      this.cache.delete(collection);
      return this.read(collection);
    }
    this.cache.clear();
    return this.init();
  }

  /**
   * Main Owner (Handi / 6285800650661) can NEVER be deleted or demoted.
   */
  _enforceMainOwner() {
    const file = this._filePath('owners');
    let owners = [];
    try {
      owners = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!Array.isArray(owners)) owners = [];
    } catch {
      owners = [];
    }

    const idx = owners.findIndex((o) => normalizePhone(o.number) === MAIN_OWNER.number);
    const canonical = {
      name: MAIN_OWNER.name,
      number: MAIN_OWNER.number,
      status: MAIN_OWNER.status,
      role: MAIN_OWNER.role,
      protected: true,
      addedBy: 'SYSTEM',
      addedAt: idx >= 0 && owners[idx].addedAt ? owners[idx].addedAt : new Date().toISOString(),
    };

    if (idx === -1) {
      owners.unshift(canonical);
    } else {
      owners[idx] = canonical;
    }

    this._writeAtomic(file, owners);
    this.cache.set('owners', structuredClone(owners));
  }

  // ---- Users ----
  ensureUser(number, name = 'Pengguna') {
    const clean = normalizePhone(number);
    if (!clean) return null;
    const users = this.read('users');
    let user = users.find((u) => u.number === clean);
    const now = new Date().toISOString();
    if (!user) {
      user = {
        number: clean,
        name: name || clean,
        bio: 'Halo, saya pengguna Neara Bot.',
        balance: 1000,
        xp: 0,
        level: 1,
        commandCount: 0,
        gameWins: 0,
        promoOptIn: false,
        lastDaily: null,
        lastWork: null,
        joinedAt: now,
        lastSeen: now,
      };
      users.push(user);
      this.write('users', users);
    } else {
      let changed = false;
      if (name && name !== clean && user.name === clean) {
        user.name = name;
        changed = true;
      }
      user.lastSeen = now;
      changed = true;
      if (changed) this.write('users', users);
    }
    return user;
  }

  updateUser(number, patch) {
    const clean = normalizePhone(number);
    const users = this.read('users');
    const idx = users.findIndex((u) => u.number === clean);
    if (idx === -1) return null;
    users[idx] = { ...users[idx], ...patch, number: clean };
    this.write('users', users);
    return users[idx];
  }

  // ---- Owners ----
  isMainOwner(number) {
    return normalizePhone(number) === MAIN_OWNER.number;
  }

  isOwner(number) {
    const clean = normalizePhone(number);
    if (clean === MAIN_OWNER.number) return true;
    const owners = this.read('owners');
    return owners.some((o) => normalizePhone(o.number) === clean);
  }

  addOwner({ number, name, role = 'Owner', addedBy = MAIN_OWNER.number }) {
    const clean = normalizePhone(number);
    if (!clean || clean.length < 8) {
      throw new Error('Nomor WhatsApp owner tidak valid.');
    }
    if (clean === MAIN_OWNER.number) {
      throw new Error('Nomor tersebut sudah terdaftar sebagai Main Owner.');
    }
    const owners = this.read('owners');
    if (owners.some((o) => normalizePhone(o.number) === clean)) {
      throw new Error(`Nomor ${clean} sudah terdaftar sebagai owner.`);
    }
    const entry = {
      name: String(name || `Owner ${clean.slice(-4)}`).trim(),
      number: clean,
      status: 'Additional Owner',
      role: String(role || 'Administrator').trim(),
      protected: false,
      addedBy: normalizePhone(addedBy),
      addedAt: new Date().toISOString(),
    };
    owners.push(entry);
    this.write('owners', owners);
    return entry;
  }

  removeOwner(number) {
    const clean = normalizePhone(number);
    if (clean === MAIN_OWNER.number) {
      throw new Error(
        `Akses ditolak: Main Owner ${MAIN_OWNER.name} (${MAIN_OWNER.number}) dilindungi dan tidak dapat dihapus atau diturunkan statusnya.`
      );
    }
    const owners = this.read('owners');
    const target = owners.find((o) => normalizePhone(o.number) === clean);
    if (!target) {
      throw new Error(`Nomor ${clean} tidak ditemukan di daftar owner.`);
    }
    if (target.protected) {
      throw new Error('Akun owner ini dilindungi sistem dan tidak dapat dihapus.');
    }
    const filtered = owners.filter((o) => normalizePhone(o.number) !== clean);
    this.write('owners', filtered);
    return target;
  }

  // ---- Premium ----
  isPremium(number) {
    const clean = normalizePhone(number);
    if (this.isOwner(clean)) return true;
    const list = this.read('premium');
    const entry = list.find((p) => normalizePhone(p.number) === clean);
    if (!entry) return false;
    if (entry.expiresAt && new Date(entry.expiresAt).getTime() < Date.now()) {
      return false;
    }
    return true;
  }

  // ---- Groups ----
  ensureGroup(groupId, name = 'Grup WhatsApp') {
    if (!groupId) return null;
    const groups = this.read('groups');
    let grp = groups.find((g) => g.id === groupId);
    if (!grp) {
      grp = {
        id: groupId,
        name,
        welcome: true,
        antilink: false,
        antispam: true,
        muted: false,
        createdAt: new Date().toISOString(),
      };
      groups.push(grp);
      this.write('groups', groups);
    }
    return grp;
  }

  // ---- Settings ----
  getSettings() {
    const raw = this.read('settings');
    return {
      ...DEFAULT_SCHEMAS.settings,
      ...raw,
      ai: {
        ...DEFAULT_SCHEMAS.settings.ai,
        ...(raw?.ai && typeof raw.ai === 'object' ? raw.ai : {}),
      },
    };
  }

  updateSettings(patch) {
    const current = this.getSettings();
    const updated = {
      ...current,
      ...patch,
      ai: patch?.ai
        ? { ...DEFAULT_SCHEMAS.settings.ai, ...(current.ai || {}), ...patch.ai }
        : current.ai,
    };
    return this.write('settings', updated);
  }

  incrementCommandStat() {
    const current = this.read('settings');
    const stats = current.stats || { totalCommands: 0, startedAt: new Date().toISOString() };
    stats.totalCommands = (stats.totalCommands || 0) + 1;
    current.stats = stats;
    this.write('settings', current);
  }

  // ---- Banned check ----
  isBanned(number) {
    const clean = normalizePhone(number);
    if (this.isOwner(clean)) return false;
    const s = this.getSettings();
    return Array.isArray(s.bannedNumbers) && s.bannedNumbers.includes(clean);
  }
}

const db = new Database();

module.exports = db;
module.exports.Database = Database;
