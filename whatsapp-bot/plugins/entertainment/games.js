'use strict';

const { section, formatRupiah } = require('../../lib/formatter');
const { pickRandom } = require('../../lib/helpers');

const WORD_PUZZLES = [
  { clue: 'Kota pahlawan di Jawa Timur', answer: 'surabaya' },
  { clue: 'Planet terbesar di tata surya kita', answer: 'jupiter' },
  { clue: 'Bahasa pemrograman utama untuk bot WhatsApp Node.js', answer: 'javascript' },
  { clue: 'Gunung tertinggi di Pulau Jawa', answer: 'semeru' },
  { clue: 'Ibu kota negara Jepang', answer: 'tokyo' },
  { clue: 'Pulau terbesar di Indonesia', answer: 'kalimantan' },
  { clue: 'Alat musik tradisional bambu dari Jawa Barat', answer: 'angklung' },
];

// In-memory active sessions keyed by sender number
const activeSessions = new Map();

module.exports = {
  name: 'games',
  description: 'Mini-game interaktif: tebak kata, suit (batu-gunting-kertas), dan tebak angka berhadiah saldo.',
  command: ['game', 'suit', 'jawab'],
  alias: ['rps', 'tebak'],
  category: 'Entertainment',
  permission: 'public',
  async execute(ctx) {
    const { command, args, text, prefix, db, senderNumber, user } = ctx;

    if (command === 'suit' || command === 'rps') {
      const choices = ['batu', 'gunting', 'kertas'];
      const userChoice = String(args[0] || '').toLowerCase();
      if (!choices.includes(userChoice)) {
        return `Gunakan: *${prefix}suit batu|gunting|kertas*`;
      }
      const botChoice = pickRandom(choices);
      let outcome = 'Seri';
      let reward = 50;
      if (
        (userChoice === 'batu' && botChoice === 'gunting') ||
        (userChoice === 'gunting' && botChoice === 'kertas') ||
        (userChoice === 'kertas' && botChoice === 'batu')
      ) {
        outcome = 'Menang';
        reward = 200;
        db.updateUser(senderNumber, {
          balance: (user.balance || 0) + reward,
          gameWins: (user.gameWins || 0) + 1,
        });
      } else if (userChoice === botChoice) {
        db.updateUser(senderNumber, { balance: (user.balance || 0) + reward });
      } else {
        outcome = 'Kalah';
        reward = 0;
      }

      return section('Suit Neara Bot', [
        `Pilihanmu: *${userChoice}*`,
        `Pilihan Bot: *${botChoice}*`,
        `Hasil: *${outcome}*${reward > 0 ? ` (+${formatRupiah(reward)} saldo game)` : ''}`,
      ]);
    }

    if (command === 'jawab') {
      const session = activeSessions.get(senderNumber);
      if (!session) {
        return `Tidak ada permainan aktif. Mulai dengan *${prefix}game tebakkata* atau *${prefix}game tebakangka*.`;
      }
      const guess = String(text || '').trim().toLowerCase();
      if (!guess) return `Gunakan: *${prefix}jawab <jawabanmu>*`;

      if (session.type === 'word') {
        if (guess === session.answer) {
          activeSessions.delete(senderNumber);
          const reward = 250;
          db.updateUser(senderNumber, {
            balance: (user.balance || 0) + reward,
            gameWins: (user.gameWins || 0) + 1,
          });
          return section('Jawaban Benar!', [
            `Kata: *${session.answer.toUpperCase()}*`,
            `Hadiah: +${formatRupiah(reward)} saldo game`,
          ]);
        }
        session.attempts += 1;
        if (session.attempts >= 3) {
          activeSessions.delete(senderNumber);
          return `Kesempatan habis. Jawaban yang benar adalah *${session.answer.toUpperCase()}*.`;
        }
        return `Belum tepat. Sisa percobaan: *${3 - session.attempts}*.`;
      }

      if (session.type === 'number') {
        const num = Number(guess);
        if (!Number.isInteger(num)) return 'Masukkan angka bulat antara 1 sampai 20.';
        if (num === session.answer) {
          activeSessions.delete(senderNumber);
          const reward = 300;
          db.updateUser(senderNumber, {
            balance: (user.balance || 0) + reward,
            gameWins: (user.gameWins || 0) + 1,
          });
          return section('Tebakan Tepat!', [
            `Angka rahasia: *${session.answer}*`,
            `Hadiah: +${formatRupiah(reward)} saldo game`,
          ]);
        }
        session.attempts += 1;
        if (session.attempts >= 5) {
          activeSessions.delete(senderNumber);
          return `Kesempatan habis. Angka rahasia adalah *${session.answer}*.`;
        }
        const hint = num < session.answer ? 'terlalu kecil' : 'terlalu besar';
        return `Angka ${num} *${hint}*. Sisa percobaan: *${5 - session.attempts}*.`;
      }
    }

    const mode = String(args[0] || '').toLowerCase();
    if (mode === 'tebakkata' || mode === 'word') {
      const picked = pickRandom(WORD_PUZZLES);
      activeSessions.set(senderNumber, { type: 'word', answer: picked.answer, attempts: 0 });
      return section('Game Tebak Kata', [
        `Petunjuk: *${picked.clue}*`,
        `Jumlah huruf: ${picked.answer.length}`,
        `Balas dengan: *${prefix}jawab <jawaban>* (3 percobaan)`,
      ]);
    }

    if (mode === 'tebakangka' || mode === 'number') {
      const target = Math.floor(Math.random() * 20) + 1;
      activeSessions.set(senderNumber, { type: 'number', answer: target, attempts: 0 });
      return section('Game Tebak Angka', [
        'Aku sudah memilih angka antara *1 sampai 20*.',
        `Balas dengan: *${prefix}jawab <angka>* (5 percobaan)`,
      ]);
    }

    return section('Daftar Game Neara Bot', [
      `• *${prefix}game tebakkata* — Tebak kata berdasarkan petunjuk`,
      `• *${prefix}game tebakangka* — Tebak angka rahasia 1–20`,
      `• *${prefix}suit batu|gunting|kertas* — Main suit melawan bot`,
      `• *${prefix}jawab <tebakan>* — Menjawab game yang sedang aktif`,
    ]);
  },
};
