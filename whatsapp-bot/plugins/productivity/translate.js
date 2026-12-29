'use strict';

const config = require('../../config');
const { section } = require('../../lib/formatter');

const LANG_NAMES = {
  id: 'Bahasa Indonesia',
  en: 'English',
  ja: 'Japanese',
  ko: 'Korean',
  ar: 'Arabic',
  zh: 'Chinese',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  jw: 'Bahasa Jawa',
  su: 'Bahasa Sunda',
};

module.exports = {
  name: 'translate',
  description: 'Penerjemah teks multi-bahasa melalui Gemini API server-side.',
  command: ['translate', 'tr'],
  alias: ['terjemah'],
  category: 'Productivity',
  permission: 'public',
  async execute(ctx) {
    const { args, prefix, aiClient } = ctx;
    const targetCode = String(args[0] || '').toLowerCase();
    const content = args.slice(1).join(' ').trim();

    if (!targetCode || !content) {
      return [
        `Gunakan: *${prefix}translate <kode_bahasa> <teks>*`,
        `Contoh: *${prefix}translate en Selamat pagi semuanya*`,
        `Kode tersedia: ${Object.keys(LANG_NAMES).join(', ')}`,
      ].join('\n');
    }

    const langLabel = LANG_NAMES[targetCode] || targetCode;
    const systemInstruction = `Terjemahkan teks pengguna ke ${langLabel} secara akurat dan natural. Balas hanya hasil terjemahannya saja tanpa penjelasan tambahan.`;

    let translated;
    if (typeof aiClient === 'function') {
      translated = await aiClient({
        prompt: content,
        systemInstruction,
        model: config.ai.model,
      });
    } else if (config.ai.apiKey) {
      const { GoogleGenAI } = require('@google/genai');
      const ai = new GoogleGenAI({
        apiKey: config.ai.apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const interaction = await ai.interactions.create({
        model: config.ai.model,
        input: content,
        system_instruction: systemInstruction,
        store: false,
      });
      translated = interaction.output_text || '';
    } else {
      throw new Error(
        'Layanan terjemahan belum aktif karena GEMINI_API_KEY belum dikonfigurasi pada server.'
      );
    }

    return section(`Terjemahan (${langLabel})`, [
      `Sumber: ${content}`,
      `Hasil: *${translated.trim()}*`,
    ]);
  },
};
