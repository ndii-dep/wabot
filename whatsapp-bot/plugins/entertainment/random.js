'use strict';

const { section } = require('../../lib/formatter');
const { pickRandom } = require('../../lib/helpers');

const FACTS = [
  'Gurita memiliki tiga jantung dan darah berwarna biru karena mengandung tembaga.',
  'Madu murni hampir tidak pernah kedaluwarsa jika disimpan dalam wadah tertutup rapat.',
  'Indonesia merupakan negara kepulauan terbesar di dunia dengan lebih dari 17.000 pulau.',
  'Suara merambat sekitar empat kali lebih cepat di dalam air dibanding di udara.',
  'Sidik jari koala sangat mirip dengan sidik jari manusia bahkan di bawah mikroskop.',
];

module.exports = {
  name: 'random',
  description: 'Utilitas acak: fakta unik, lempar dadu, koin, dan pemilih opsi.',
  command: ['random', 'fakta', 'dice', 'coin', 'choose'],
  alias: ['pilih', 'dadu'],
  category: 'Entertainment',
  permission: 'public',
  async execute(ctx) {
    const { command, text, prefix } = ctx;

    if (command === 'dice' || command === 'dadu') {
      const num = Math.floor(Math.random() * 6) + 1;
      return `Hasil lempar dadu: *${num}*`;
    }

    if (command === 'coin') {
      const side = Math.random() < 0.5 ? 'Gambar' : 'Angka';
      return `Hasil lempar koin: *${side}*`;
    }

    if (command === 'choose' || command === 'pilih') {
      const options = String(text || '')
        .split(/[|,]/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (options.length < 2) {
        return `Gunakan: *${prefix}choose Opsi A|Opsi B|Opsi C*`;
      }
      return `Dari pilihan (${options.join(', ')}), saya memilih: *${pickRandom(options)}*`;
    }

    return section('Fakta Unik', pickRandom(FACTS));
  },
};
