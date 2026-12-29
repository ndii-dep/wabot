'use strict';

const path = require('path');

const ROOT_DIR = __dirname;

const config = {
  paths: {
    root: ROOT_DIR,
    database: path.join(ROOT_DIR, 'database'),
    plugins: path.join(ROOT_DIR, 'plugins'),
    system: path.join(ROOT_DIR, 'system'),
    lib: path.join(ROOT_DIR, 'lib'),
    sessions: path.join(ROOT_DIR, 'sessions'),
    temp: path.join(ROOT_DIR, 'temp'),
    assets: path.join(ROOT_DIR, 'assets'),
  },
  whatsapp: {
    printQRInTerminal: true,
    browser: ['Neara Bot', 'Chrome', '1.0.0'],
    maxReconnectAttempts: 10,
    reconnectDelayMs: 3_000,
    syncFullHistory: false,
  },
  ai: {
    enabled: true,
    displayName: 'Neara',
    model: 'gemini-helium',
    thinkingLevel: 'low',
    personaPreset: 'friendly',
    systemInstruction:
      'Kamu adalah Neara (Neara Bot — Dekat Meski Jauh), asisten WhatsApp ramah berbahasa Indonesia yang ringkas, jelas, dan membantu. Gunakan format WhatsApp yang rapi (*tebal* seperlunya) tanpa markdown berlebihan.',
    get apiKey() {
      return process.env.GEMINI_API_KEY || '';
    },
  },
  paymentGateway: {
    enabled: Boolean(process.env.PAYMENT_GATEWAY_SERVER_KEY),
    provider: process.env.PAYMENT_GATEWAY_PROVIDER || 'manual_verification',
    webhookPath: '/webhook/payment',
    orderExpiryHours: 24,
  },
  automation: {
    reminderIntervalMs: 30_000,
    orderExpiryIntervalMs: 5 * 60_000,
  },
  economy: {
    dailyReward: 500,
    workMin: 150,
    workMax: 450,
    gameReward: 200,
    workCooldownMs: 30 * 60_000,
    dailyCooldownMs: 24 * 60 * 60_000,
  },
};

module.exports = config;
