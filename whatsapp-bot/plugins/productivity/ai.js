'use strict';

const config = require('../../config');
const { section } = require('../../lib/formatter');

const ALLOWED_MODELS = new Set(['gemini-helium', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
const MINIMAL_SUPPORTED = new Set(['gemini-helium', 'gemini-3.5-flash-lite']);

function resolveAiSettings(db) {
  const saved = db && typeof db.getSettings === 'function' ? db.getSettings().ai || {} : {};
  const model = ALLOWED_MODELS.has(saved.model) ? saved.model : config.ai.model || 'gemini-helium';
  const rawThinking = String(saved.thinkingLevel || config.ai.thinkingLevel || 'low').toLowerCase();
  let thinkingLevel = ['minimal', 'low', 'medium', 'high'].includes(rawThinking) ? rawThinking : 'low';
  if (thinkingLevel === 'minimal' && !MINIMAL_SUPPORTED.has(model)) {
    thinkingLevel = 'low';
  }
  const displayName = String(saved.displayName || config.ai.displayName || 'Neara').trim().slice(0, 32) || 'Neara';
  const customInstruction = String(saved.systemInstruction || config.ai.systemInstruction || '').trim();
  const identityGuard =
    `Identitas wajib: Namamu adalah ${displayName} (bagian dari Neara Bot — Dekat Meski Jauh). ` +
    `Saat ditanya siapa kamu atau model apa yang digunakan, perkenalkan dirimu hanya sebagai ${displayName}. ` +
    `Jangan pernah menyebut nama penyedia AI pihak ketiga.`;
  const fullSystemInstruction = customInstruction
    ? `${identityGuard}\n\n${customInstruction}`
    : identityGuard;

  return {
    enabled: saved.enabled !== false,
    displayName,
    model,
    thinkingLevel,
    customInstruction,
    systemInstruction: fullSystemInstruction,
    totalRequests: Number(saved.totalRequests) || 0,
  };
}

async function callGemini({ prompt, systemInstruction, model, thinkingLevel, aiClient }) {
  if (typeof aiClient === 'function') {
    return await aiClient({ prompt, systemInstruction, model, thinkingLevel });
  }
  const apiKey = config.ai.apiKey;
  if (!apiKey) {
    throw new Error(
      'Layanan AI belum aktif karena GEMINI_API_KEY belum dikonfigurasi pada server.'
    );
  }
  const { GoogleGenAI } = require('@google/genai');
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  const interaction = await ai.interactions.create({
    model: model || 'gemini-helium',
    input: prompt,
    system_instruction: systemInstruction,
    ...(thinkingLevel ? { generation_config: { thinking_level: thinkingLevel } } : {}),
    store: false,
  });
  return interaction.output_text || 'Maaf, Neara belum bisa menyusun jawaban saat ini.';
}

module.exports = {
  name: 'ai',
  description: 'Asisten pintar Neara AI yang dapat diatur langsung dari dashboard.',
  command: ['ai', 'ask'],
  alias: ['nearaai', 'tanya', 'neara'],
  category: 'Productivity',
  permission: 'public',
  resolveAiSettings,
  callGemini,
  async execute(ctx) {
    const { text, prefix, aiClient, db } = ctx;
    const aiCfg = resolveAiSettings(db);

    if (!aiCfg.enabled) {
      return `Layanan *${aiCfg.displayName} AI* sedang dinonaktifkan sementara oleh Owner melalui dashboard.`;
    }

    if (!text) {
      return `Gunakan: *${prefix}ai <pertanyaan>*\nContoh: *${prefix}ai buatkan ide deskripsi produk panel hosting*`;
    }

    const startedAt = Date.now();
    try {
      const answer = await callGemini({
        prompt: text,
        systemInstruction: aiCfg.systemInstruction,
        model: aiCfg.model,
        thinkingLevel: aiCfg.thinkingLevel,
        aiClient,
      });
      const latencyMs = Date.now() - startedAt;
      if (db && typeof db.updateSettings === 'function') {
        db.updateSettings({
          ai: {
            totalRequests: aiCfg.totalRequests + 1,
            lastUsedAt: new Date().toISOString(),
            lastModel: aiCfg.model,
            lastLatencyMs: latencyMs,
            lastStatus: 'ok',
          },
        });
      }
      return section(`${aiCfg.displayName} AI`, answer);
    } catch (err) {
      if (db && typeof db.updateSettings === 'function') {
        db.updateSettings({
          ai: {
            lastUsedAt: new Date().toISOString(),
            lastModel: aiCfg.model,
            lastStatus: 'error',
          },
        });
      }
      throw err;
    }
  },
};
