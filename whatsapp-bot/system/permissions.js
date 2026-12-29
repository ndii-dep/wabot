'use strict';

const { MAIN_OWNER } = require('../settings');
const db = require('../database/db');
const { normalizePhone } = require('../lib/helpers');

const VALID_PERMISSIONS = ['public', 'user', 'premium', 'admin', 'owner', 'mainowner'];

function resolveRole(senderNumber, { isGroupAdmin = false } = {}) {
  const clean = normalizePhone(senderNumber);
  if (clean === MAIN_OWNER.number) {
    return {
      key: 'mainowner',
      label: MAIN_OWNER.status,
      role: MAIN_OWNER.role,
      isMainOwner: true,
      isOwner: true,
      isAdmin: true,
      isPremium: true,
      protected: true,
    };
  }
  if (db.isOwner(clean)) {
    const owners = db.read('owners');
    const info = owners.find((o) => normalizePhone(o.number) === clean);
    return {
      key: 'owner',
      label: info?.status || 'Additional Owner',
      role: info?.role || 'Administrator',
      isMainOwner: false,
      isOwner: true,
      isAdmin: true,
      isPremium: true,
      protected: false,
    };
  }
  if (isGroupAdmin) {
    return {
      key: 'admin',
      label: 'Group Admin',
      role: 'Admin Grup',
      isMainOwner: false,
      isOwner: false,
      isAdmin: true,
      isPremium: db.isPremium(clean),
      protected: false,
    };
  }
  if (db.isPremium(clean)) {
    return {
      key: 'premium',
      label: 'Premium User',
      role: 'Member Premium',
      isMainOwner: false,
      isOwner: false,
      isAdmin: false,
      isPremium: true,
      protected: false,
    };
  }
  return {
    key: 'user',
    label: 'User',
    role: 'Pengguna',
    isMainOwner: false,
    isOwner: false,
    isAdmin: false,
    isPremium: false,
    protected: false,
  };
}

function hasPermission(requiredPermission, roleInfo) {
  const req = String(requiredPermission || 'public').toLowerCase();
  if (req === 'public' || req === 'user') return true;
  if (req === 'premium') return Boolean(roleInfo.isPremium || roleInfo.isOwner);
  if (req === 'admin') return Boolean(roleInfo.isAdmin || roleInfo.isOwner);
  if (req === 'owner') return Boolean(roleInfo.isOwner);
  if (req === 'mainowner') return Boolean(roleInfo.isMainOwner);
  return false;
}

function permissionDeniedMessage(requiredPermission) {
  const req = String(requiredPermission || 'owner').toLowerCase();
  if (req === 'mainowner') {
    return `Akses ditolak. Perintah ini hanya dapat digunakan oleh Main Owner (${MAIN_OWNER.name} / ${MAIN_OWNER.number}).`;
  }
  if (req === 'owner') {
    return 'Akses ditolak. Perintah ini khusus Owner / Administrator bot.';
  }
  if (req === 'admin') {
    return 'Akses ditolak. Perintah ini hanya untuk Admin Grup atau Owner bot.';
  }
  if (req === 'premium') {
    return 'Akses ditolak. Fitur ini khusus pengguna *Premium*. Hubungi owner untuk upgrade.';
  }
  return 'Akses ditolak. Anda tidak memiliki izin untuk menjalankan perintah ini.';
}

module.exports = {
  VALID_PERMISSIONS,
  resolveRole,
  hasPermission,
  permissionDeniedMessage,
};
