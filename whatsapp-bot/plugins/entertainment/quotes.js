'use strict';

const { section } = require('../../lib/formatter');
const { pickRandom } = require('../../lib/helpers');

const QUOTE_CATEGORIES = [
  {
    key: 'islam',
    label: 'Islam',
    description: 'Pengingat iman, syukur, dan ketenangan hati',
    items: [
      { text: 'Sesungguhnya bersama kesulitan selalu ada kemudahan. Jangan lelah berdoa dan berikhtiar.', author: 'QS. Al-Insyirah: 6' },
      { text: 'Apa yang menjadi takdirmu tidak akan pernah melewatkanmu, dan apa yang bukan untukmu tidak akan pernah memaksamu.', author: 'Refleksi Islami' },
      { text: 'Sabar itu bukan diam tanpa rasa, melainkan tetap menjaga hati tetap baik saat diuji.', author: 'Pengingat Harian' },
      { text: 'Perbanyak syukur atas hal kecil yang sudah ada, sebab di sanalah ketenangan sering bersembunyi.', author: 'Neara Bot' },
    ],
  },
  {
    key: 'motivasi',
    label: 'Motivasi',
    description: 'Dorongan untuk terus bertumbuh setiap hari',
    items: [
      { text: 'Konsistensi kecil setiap hari selalu mengalahkan rencana besar yang hanya berhenti di kepala.', author: 'Neara Bot' },
      { text: 'Tidak perlu langsung sempurna untuk mulai. Langkah pertama yang jujur sudah jauh melampaui keraguan.', author: 'Catatan Harian' },
      { text: 'Hari ini mungkin terasa berat, tetapi setiap usaha yang kau rawat sedang membentuk versi terbaikmu.', author: 'Neara Bot' },
      { text: 'Fokuslah pada hal yang bisa kau kendalikan hari ini, biarkan sisanya berjalan sesuai waktunya.', author: 'Stoikisme' },
    ],
  },
  {
    key: 'bisnis',
    label: 'Bisnis',
    description: 'Prinsip usaha, layanan, dan kepercayaan pelanggan',
    items: [
      { text: 'Kepercayaan pelanggan dibangun dari kejujuran kecil yang dijaga di setiap transaksi.', author: 'Neara Digital Store' },
      { text: 'Pelayanan yang rapi dan respons cepat adalah promosi terbaik yang tidak berbayar.', author: 'Catatan Usaha' },
      { text: 'Jangan hanya menjual produk; hadirkan rasa tenang dan kepastian kepada pembeli.', author: 'Prinsip Bisnis' },
      { text: 'Laba menjaga bisnis tetap hidup, tetapi integritas membuatnya bertahan lama.', author: 'Neara Bot' },
    ],
  },
  {
    key: 'semangat',
    label: 'Semangat',
    description: 'Energi positif saat mulai lelah berjuang',
    items: [
      { text: 'Tarik napas sebentar, rapikan langkah, lalu lanjutkan. Kau lebih kuat dari yang kau kira.', author: 'Neara Bot' },
      { text: 'Jangan bandingkan awal perjalananmu dengan babak tengah milik orang lain.', author: 'Pengingat' },
      { text: 'Pelan-pelan asal terus maju tetap disebut bertumbuh.', author: 'Neara Bot' },
      { text: 'Besok selalu membawa peluang baru untuk mencoba dengan cara yang lebih bijak.', author: 'Catatan Semangat' },
    ],
  },
  {
    key: 'moveon',
    label: 'Move On',
    description: 'Belajar ikhlas dan membuka lembaran baru',
    items: [
      { text: 'Melepaskan bukan berarti lupa; itu berarti memberi ruang bagi hati untuk pulih.', author: 'Neara Bot' },
      { text: 'Yang pergi memang meninggalkan kenangan, tetapi juga membuka jalan bagi hal yang lebih tepat.', author: 'Catatan Hati' },
      { text: 'Berhentilah menunggu penutupan dari orang yang memang memilih tidak bertahan.', author: 'Refleksi' },
      { text: 'Tidak semua bab ditulis untuk selamanya; beberapa hadir hanya untuk mendewasakan.', author: 'Neara Bot' },
    ],
  },
  {
    key: 'healing',
    label: 'Healing',
    description: 'Menenangkan pikiran dan merawat diri sendiri',
    items: [
      { text: 'Istirahat bukan bentuk kemalasan; jiwa dan pikiran juga butuh ruang untuk bernapas.', author: 'Neara Bot' },
      { text: 'Tidak apa-apa berjalan lebih lambat minggu ini. Yang penting kau tetap menjaga dirimu utuh.', author: 'Self Care' },
      { text: 'Maafkan dirimu atas versi lama yang belum tahu cara mengatasi segalanya.', author: 'Healing Note' },
      { text: 'Ketenangan mulai tumbuh saat kau berhenti memaksa semua jawaban datang malam ini.', author: 'Neara Bot' },
    ],
  },
  {
    key: 'lonely',
    label: 'Lonely',
    description: 'Teman kecil saat merasa sepi di tengah ramai',
    items: [
      { text: 'Dekat meski jauh — terkadang ditemani satu pesan sederhana sudah cukup menghangatkan malam.', author: 'Neara Bot' },
      { text: 'Sendiri bukan berarti tidak berharga. Ada waktu di mana tenang justru sedang menjaga hatimu.', author: 'Catatan Malam' },
      { text: 'Tidak semua orang harus mengerti ceritamu; cukup satu atau dua yang mau benar-benar mendengar.', author: 'Neara Bot' },
      { text: 'Kalau hari ini terasa sepi, semoga esok mempertemukanmu dengan obrolan yang ringan dan tulus.', author: 'Harapan' },
    ],
  },
  {
    key: 'sad',
    label: 'Sad',
    description: 'Validasi perasaan ketika hati sedang tidak baik',
    items: [
      { text: 'Tidak apa-apa sedang tidak baik-baik saja. Menangis sesekali tidak mengurangi kekuatanmu.', author: 'Neara Bot' },
      { text: 'Hujan pun punya waktunya berhenti; rasa sesak hari ini juga akan mereda perlahan.', author: 'Catatan Hati' },
      { text: 'Kamu sudah bertahan melewati banyak hari yang berat. Malam ini pun akan berlalu.', author: 'Neara Bot' },
      { text: 'Simpan dulu beban yang belum sanggup kau urai malam ini. Hati yang lelah juga butuh istirahat.', author: 'Pengingat Lembut' },
    ],
  },
  {
    key: 'cinta',
    label: 'Cinta',
    description: 'Tentang ketulusan, rasa cukup, dan saling menjaga',
    items: [
      { text: 'Cinta yang sehat tidak membuatmu takut kehilangan jati diri.', author: 'Catatan Hubungan' },
      { text: 'Yang sederhana namun konsisten selalu lebih menenangkan daripada janji yang terlalu ramai.', author: 'Neara Bot' },
      { text: 'Menghargai pasangan bukan hanya saat bahagia, tetapi juga saat sedang berbeda pendapat.', author: 'Refleksi' },
    ],
  },
  {
    key: 'sahabat',
    label: 'Persahabatan',
    description: 'Tentang teman yang tulus dan saling menguatkan',
    items: [
      { text: 'Sahabat sejati bukan yang selalu hadir saat ramai, tetapi yang tetap tinggal saat keadaan sunyi.', author: 'Neara Bot' },
      { text: 'Pertemanan yang dewasa tidak menuntut bertemu tiap hari, cukup saling menjaga dalam doa.', author: 'Catatan Sahabat' },
    ],
  },
  {
    key: 'keluarga',
    label: 'Keluarga',
    description: 'Rindu rumah, orang tua, dan rasa syukur',
    items: [
      { text: 'Sejauh apa pun kaki melangkah, suara orang tua selalu menjadi tempat pulang yang paling tenang.', author: 'Neara Bot' },
      { text: 'Doa keluarga sering kali bekerja diam-diam di balik hal-hal baik yang terasa seperti kebetulan.', author: 'Pengingat' },
    ],
  },
  {
    key: 'refleksi',
    label: 'Refleksi',
    description: 'Renungan singkat tentang hidup dan waktu',
    items: [
      { text: 'Belajarlah mendengarkan lebih lama sebelum memutuskan jawaban yang paling bijak.', author: 'Pepatah' },
      { text: 'Hidup bukan perlombaan cepat; ini tentang seberapa dalam kau menikmati dan memaknai langkah.', author: 'Neara Bot' },
    ],
  },
];

function findCategory(raw) {
  if (!raw) return null;
  const q = String(raw).toLowerCase().replace(/\s+/g, '');
  // Match by number index (1..N)
  const num = Number(q);
  if (Number.isInteger(num) && num >= 1 && num <= QUOTE_CATEGORIES.length) {
    return QUOTE_CATEGORIES[num - 1];
  }
  return (
    QUOTE_CATEGORIES.find(
      (c) =>
        c.key === q ||
        c.label.toLowerCase().replace(/\s+/g, '') === q ||
        c.key.includes(q) ||
        c.label.toLowerCase().includes(q)
    ) || null
  );
}

module.exports = {
  name: 'quotes',
  description: 'Kumpulan quotes asli berbagai kategori (Islam, Motivasi, Bisnis, Semangat, Move On, Healing, Lonely, Sad, dll.) dengan daftar pilihan.',
  command: ['quote', 'quotes'],
  alias: ['q', 'bijak', 'katabijak'],
  category: 'Entertainment',
  permission: 'public',
  async execute(ctx) {
    const { text, prefix } = ctx;
    const rawArg = String(text || '').trim();

    // Random quote directly when user asks `.quote random` or `.quote acak`
    if (['random', 'acak', 'all'].includes(rawArg.toLowerCase())) {
      const cat = pickRandom(QUOTE_CATEGORIES);
      const chosen = pickRandom(cat.items);
      return section(`Quote · ${cat.label}`, [
        `"${chosen.text}"`,
        '',
        `— _${chosen.author}_`,
      ]);
    }

    // Specific category chosen
    if (rawArg) {
      const cat = findCategory(rawArg);
      if (cat) {
        const chosen = pickRandom(cat.items);
        return {
          text: section(`Quote · ${cat.label}`, [
            `"${chosen.text}"`,
            '',
            `— _${chosen.author}_`,
          ]),
          buttons: [
            { label: `Lainnya (${cat.label})`, command: `${prefix}quote ${cat.key}` },
            { label: 'Pilih Kategori', command: `${prefix}quote` },
          ],
        };
      }
    }

    // No category passed -> Show clean numbered category list (with web panel quick buttons)
    const fallbackLines = [
      'Pilih kategori quote yang ingin Anda baca:',
      '',
      ...QUOTE_CATEGORIES.map(
        (c, idx) => `  ${idx + 1}. *${c.label}* — \`${prefix}quote ${c.key}\``
      ),
      '',
      `Acak semua kategori: \`${prefix}quote random\``,
      '',
      `_Tip: Ketik \`${prefix}quote <kategori>\` (contoh: \`${prefix}quote islam\`)._`,
    ];

    const buttons = QUOTE_CATEGORIES.map((c) => ({
      label: c.label,
      command: `${prefix}quote ${c.key}`,
    }));

    return {
      text: section('Kategori Quotes', fallbackLines),
      buttons,
    };
  },
};
