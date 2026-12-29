'use strict';

const fs = require('fs');
const path = require('path');
const config = require('../config');
const db = require('../database/db');
const logger = require('./logger');
const { VALID_PERMISSIONS } = require('./permissions');
const { resolveSafePath, sanitizePluginCodeCheck } = require('./security');

const PROTECTED_PLUGINS = new Set(['system']);

class PluginManager {
  constructor(pluginsDir = config.paths.plugins) {
    this.pluginsDir = path.resolve(pluginsDir);
    this.plugins = new Map(); // pluginName -> metadata & module
    this.commandIndex = new Map(); // commandOrAlias -> { pluginName, handlerKey? }
  }

  validatePlugin(mod, filePath = '') {
    const errors = [];
    if (!mod || typeof mod !== 'object') {
      return { valid: false, errors: ['Export plugin harus berupa objek.'] };
    }
    if (!mod.name || typeof mod.name !== 'string' || !mod.name.trim()) {
      errors.push('Field "name" wajib berupa string tidak kosong.');
    }
    if (!mod.description || typeof mod.description !== 'string' || !mod.description.trim()) {
      errors.push('Field "description" wajib berupa string tidak kosong.');
    }
    const commands = Array.isArray(mod.command)
      ? mod.command
      : typeof mod.command === 'string' && mod.command.trim()
      ? [mod.command.trim()]
      : [];
    if (commands.length === 0) {
      errors.push('Field "command" wajib memiliki minimal 1 command.');
    }
    if (mod.alias !== undefined && !Array.isArray(mod.alias)) {
      errors.push('Field "alias" harus berupa array string.');
    }
    if (!mod.category || typeof mod.category !== 'string') {
      errors.push('Field "category" wajib diisi.');
    }
    if (!mod.permission || !VALID_PERMISSIONS.includes(String(mod.permission).toLowerCase())) {
      errors.push(`Field "permission" wajib salah satu dari: ${VALID_PERMISSIONS.join(', ')}.`);
    }
    if (typeof mod.execute !== 'function') {
      errors.push('Field "execute" wajib berupa fungsi.');
    }

    if (errors.length > 0) {
      logger.warn('PLUGIN', `Validasi gagal untuk ${filePath || mod.name}: ${errors.join('; ')}`);
    }
    return { valid: errors.length === 0, errors };
  }

  _scanFiles(dir) {
    if (!fs.existsSync(dir)) return [];
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...this._scanFiles(fullPath));
      } else if (entry.isFile() && entry.name.endsWith('.js')) {
        results.push(fullPath);
      }
    }
    return results.sort();
  }

  _rebuildIndex() {
    this.commandIndex.clear();
    for (const [key, plugin] of this.plugins.entries()) {
      if (!plugin.enabled) continue;
      const cmds = [...plugin.command, ...(plugin.alias || [])];
      for (const cmd of cmds) {
        const lower = String(cmd).trim().toLowerCase();
        if (lower) {
          this.commandIndex.set(lower, key);
        }
      }
    }
  }

  loadAll() {
    this.plugins.clear();
    this.commandIndex.clear();

    const settingsData = db.getSettings();
    const disabledSet = new Set(
      Array.isArray(settingsData.disabledPlugins)
        ? settingsData.disabledPlugins.map((s) => String(s).toLowerCase())
        : []
    );

    const files = this._scanFiles(this.pluginsDir);
    let loaded = 0;
    for (const filePath of files) {
      const ok = this.loadFile(filePath, disabledSet);
      if (ok) loaded++;
    }
    this._rebuildIndex();
    logger.info('PLUGIN', `${loaded}/${files.length} plugin berhasil dimuat.`);
    return this.list();
  }

  loadFile(filePath, disabledSet = null) {
    const resolved = resolveSafePath(this.pluginsDir, path.relative(this.pluginsDir, filePath));
    try {
      delete require.cache[require.resolve(resolved)];
    } catch {
      // Not previously cached
    }

    let mod;
    try {
      mod = require(resolved);
    } catch (err) {
      logger.error('PLUGIN', `Gagal require ${path.relative(this.pluginsDir, resolved)}: ${err.message}`);
      return null;
    }

    const validation = this.validatePlugin(mod, path.relative(this.pluginsDir, resolved));
    if (!validation.valid) {
      return null;
    }

    const nameKey = mod.name.trim().toLowerCase();
    const commands = (Array.isArray(mod.command) ? mod.command : [mod.command]).map((c) =>
      String(c).trim().toLowerCase()
    );
    const aliases = (Array.isArray(mod.alias) ? mod.alias : []).map((a) =>
      String(a).trim().toLowerCase()
    );
    const relativePath = path.relative(this.pluginsDir, resolved).replace(/\\/g, '/');

    const disabledLookup =
      disabledSet ||
      new Set((db.getSettings().disabledPlugins || []).map((s) => String(s).toLowerCase()));

    const enabled = PROTECTED_PLUGINS.has(nameKey) ? true : !disabledLookup.has(nameKey);

    const record = {
      name: mod.name.trim(),
      key: nameKey,
      description: mod.description.trim(),
      command: commands,
      alias: aliases,
      category: mod.category.trim(),
      permission: String(mod.permission).toLowerCase(),
      commandPermissions: mod.commandPermissions || {},
      usage: mod.usage || {},
      enabled,
      protected: PROTECTED_PLUGINS.has(nameKey),
      filePath: resolved,
      relativePath,
      loadedAt: new Date().toISOString(),
      execute: mod.execute,
    };

    this.plugins.set(nameKey, record);
    return record;
  }

  get(name) {
    const key = String(name || '').trim().toLowerCase();
    return this.plugins.get(key) || null;
  }

  findByCommand(cmdName) {
    const lower = String(cmdName || '').trim().toLowerCase();
    // Direct lookup among enabled plugins first
    const enabledKey = this.commandIndex.get(lower);
    if (enabledKey) {
      return { plugin: this.plugins.get(enabledKey), disabled: false };
    }
    // Check if command belongs to a disabled plugin so we can inform the user
    for (const plugin of this.plugins.values()) {
      if (plugin.command.includes(lower) || plugin.alias.includes(lower)) {
        return { plugin, disabled: !plugin.enabled };
      }
    }
    return { plugin: null, disabled: false };
  }

  list({ includeExecute = false } = {}) {
    return Array.from(this.plugins.values())
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
      .map((p) => {
        const base = {
          name: p.name,
          key: p.key,
          description: p.description,
          command: p.command,
          alias: p.alias,
          category: p.category,
          permission: p.permission,
          commandPermissions: p.commandPermissions,
          enabled: p.enabled,
          protected: p.protected,
          relativePath: p.relativePath,
          loadedAt: p.loadedAt,
        };
        if (includeExecute) base.execute = p.execute;
        return base;
      });
  }

  getSource(name) {
    const plugin = this.get(name);
    if (!plugin) throw new Error(`Plugin "${name}" tidak ditemukan.`);
    const source = fs.readFileSync(plugin.filePath, 'utf8');
    return { ...this.list().find((p) => p.key === plugin.key), source };
  }

  setEnabled(name, enabled) {
    const plugin = this.get(name);
    if (!plugin) throw new Error(`Plugin "${name}" tidak ditemukan.`);
    if (!enabled && plugin.protected) {
      throw new Error(`Plugin inti "${plugin.name}" tidak dapat dinonaktifkan.`);
    }
    plugin.enabled = Boolean(enabled);

    const currentSettings = db.getSettings();
    const set = new Set((currentSettings.disabledPlugins || []).map((s) => String(s).toLowerCase()));
    if (plugin.enabled) {
      set.delete(plugin.key);
    } else {
      set.add(plugin.key);
    }
    db.updateSettings({ disabledPlugins: Array.from(set) });
    this._rebuildIndex();
    logger.info('PLUGIN', `Plugin "${plugin.name}" ${plugin.enabled ? 'diaktifkan' : 'dinonaktifkan'}.`);
    return this.list().find((p) => p.key === plugin.key);
  }

  reload(name) {
    if (!name || String(name).toLowerCase() === 'all') {
      return this.loadAll();
    }
    const plugin = this.get(name);
    if (!plugin) throw new Error(`Plugin "${name}" tidak ditemukan.`);
    const reloaded = this.loadFile(plugin.filePath);
    if (!reloaded) throw new Error(`Gagal memuat ulang plugin "${name}". Periksa sintaks & struktur.`);
    this._rebuildIndex();
    logger.info('PLUGIN', `Plugin "${reloaded.name}" berhasil dimuat ulang.`);
    return this.list().find((p) => p.key === reloaded.key);
  }

  install(category, filename, sourceCode) {
    const safeCategory = String(category || 'custom')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    if (!safeCategory) throw new Error('Kategori plugin tidak valid.');

    let safeFile = String(filename || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_.-]/g, '');
    if (!safeFile) throw new Error('Nama file plugin tidak valid.');
    if (!safeFile.endsWith('.js')) safeFile += '.js';

    const safety = sanitizePluginCodeCheck(sourceCode);
    if (!safety.ok) {
      throw new Error(`Validasi keamanan gagal: ${safety.reason}`);
    }

    const targetDir = resolveSafePath(this.pluginsDir, safeCategory);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    const targetFile = resolveSafePath(this.pluginsDir, path.join(safeCategory, safeFile));

    // Write temp file to validate via require() before committing
    const tempFile = `${targetFile}.validate.${Date.now()}.tmp.js`;
    fs.writeFileSync(tempFile, sourceCode, 'utf8');
    let mod;
    try {
      mod = require(tempFile);
      const validation = this.validatePlugin(mod, safeFile);
      if (!validation.valid) {
        throw new Error(`Struktur plugin tidak valid: ${validation.errors.join(' | ')}`);
      }
    } finally {
      try {
        delete require.cache[require.resolve(tempFile)];
      } catch {
        // ignore
      }
      if (fs.existsSync(tempFile)) {
        fs.unlinkSync(tempFile);
      }
    }

    fs.writeFileSync(targetFile, sourceCode, 'utf8');
    const loaded = this.loadFile(targetFile);
    if (!loaded) {
      if (fs.existsSync(targetFile)) fs.unlinkSync(targetFile);
      throw new Error('Gagal mendaftarkan plugin setelah penulisan file.');
    }
    this._rebuildIndex();
    logger.info('PLUGIN', `Plugin baru "${loaded.name}" terpasang di ${loaded.relativePath}.`);
    return this.list().find((p) => p.key === loaded.key);
  }

  remove(name) {
    const plugin = this.get(name);
    if (!plugin) throw new Error(`Plugin "${name}" tidak ditemukan.`);
    if (plugin.protected) {
      throw new Error(`Plugin inti "${plugin.name}" dilindungi dan tidak dapat dihapus.`);
    }
    const resolved = resolveSafePath(this.pluginsDir, plugin.relativePath);
    try {
      delete require.cache[require.resolve(resolved)];
    } catch {
      // ignore
    }
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
    this.plugins.delete(plugin.key);
    this._rebuildIndex();
    logger.info('PLUGIN', `Plugin "${plugin.name}" (${plugin.relativePath}) dihapus.`);
    return { name: plugin.name, relativePath: plugin.relativePath };
  }
}

module.exports = new PluginManager();
module.exports.PluginManager = PluginManager;
