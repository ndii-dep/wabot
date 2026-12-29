'use strict';

const logger = require('./logger');

function formatUserError(err, commandName = '') {
  const rawMessage = err && err.message ? String(err.message) : 'Terjadi kesalahan internal.';
  logger.error('COMMAND', `Error pada "${commandName || 'unknown'}": ${rawMessage}`);

  // Pass through clear validation / Indonesian user-facing messages
  const cleanMessage = rawMessage.slice(0, 350);
  if (commandName) {
    return `Terjadi kendala saat menjalankan *.${commandName}*:\n${cleanMessage}`;
  }
  return `Terjadi kendala:\n${cleanMessage}`;
}

function registerProcessGuards() {
  process.on('unhandledRejection', (reason) => {
    logger.error('PROCESS', `Unhandled Rejection: ${reason?.message || String(reason)}`);
  });
  process.on('uncaughtException', (err) => {
    logger.error('PROCESS', `Uncaught Exception: ${err?.message || String(err)}`);
  });
}

module.exports = {
  formatUserError,
  registerProcessGuards,
};
