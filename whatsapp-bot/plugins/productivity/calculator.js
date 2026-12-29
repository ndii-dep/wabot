'use strict';

const { evaluateMath } = require('../../lib/functions');
const { section } = require('../../lib/formatter');

module.exports = {
  name: 'calculator',
  description: 'Kalkulator ekspresi matematika aman (tanpa eval) dengan dukungan tanda kurung dan pangkat.',
  command: ['calc', 'math'],
  alias: ['hitung', 'kalkulator'],
  category: 'Productivity',
  permission: 'public',
  async execute(ctx) {
    const { text, prefix } = ctx;
    if (!text) {
      return `Gunakan: *${prefix}calc <ekspresi>*\nContoh: *${prefix}calc (25000 * 3) - 10% + 5000* atau *${prefix}calc (12 + 8) * 5 / 2*`;
    }
    const result = evaluateMath(text);
    return section('Kalkulator Neara Bot', [
      `Ekspresi: \`${text}\``,
      `Hasil: *${result.toLocaleString('id-ID')}*`,
    ]);
  },
};
