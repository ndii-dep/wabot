'use strict';

const LEVELS = ['debug', 'info', 'warn', 'error'];
const MAX_HISTORY = 120;

class Logger {
  constructor() {
    this.history = [];
    this.silent = false;
  }

  _record(level, scope, message, meta) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      level,
      scope: scope || 'CORE',
      message: String(message || ''),
      meta: meta || null,
    };
    this.history.unshift(entry);
    if (this.history.length > MAX_HISTORY) {
      this.history.length = MAX_HISTORY;
    }
    if (!this.silent && LEVELS.includes(level)) {
      const prefix = `[${entry.timestamp.slice(11, 19)}] [${level.toUpperCase()}] [${entry.scope}]`;
      if (level === 'error') {
        console.error(`${prefix} ${entry.message}`);
      } else if (level === 'warn') {
        console.warn(`${prefix} ${entry.message}`);
      } else {
        console.log(`${prefix} ${entry.message}`);
      }
    }
    return entry;
  }

  debug(scope, message, meta) {
    return this._record('debug', scope, message, meta);
  }
  info(scope, message, meta) {
    return this._record('info', scope, message, meta);
  }
  warn(scope, message, meta) {
    return this._record('warn', scope, message, meta);
  }
  error(scope, message, meta) {
    return this._record('error', scope, message, meta);
  }

  getRecent(limit = 40) {
    return this.history.slice(0, limit);
  }
}

module.exports = new Logger();
