// Nomor uji: percakapan AI direset bila jeda > 2 menit. Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

const UJI = '6285272739729', LAIN = '6281100000000';
function siapkan(barisLog, prop) {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  g.normalizePhone = s => { let d = String(s || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '62' + d.slice(1); return d; };
  g.AUTO_REPLY_NOMOR_UJI = ['085272739729'];
  g.SS_ID = 'x'; g.SHEET_WA_MASUK = 'WA Masuk';
  const data = [['h']].concat(barisLog);
  g.SpreadsheetApp = { openById: () => ({ getSheetByName: () => ({
    getLastRow: () => data.length,
    getRange: (r, c, n, m) => ({ getValues: () => data.slice(r - 1, r - 1 + n).map(x => x.slice(c - 1, c - 1 + m)) }),
  }) }) };
  const p = Object.assign({}, prop);
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null) }) };
  return g;
}
// baris WA Masuk: [waktu, nomor, nama, pesan, ?, dibalas, balasan]
const log = (detikLalu, hp, pesan, balas) => [new Date(Date.now() - detikLalu * 1000), hp, '', pesan, '', balas ? 'Ya' : 'Tidak', balas || ''];
const isi = m => JSON.parse(JSON.stringify(m)).map(x => x.content);

test('nomor uji: chat sebelum jeda > 2 menit dibuang', () => {
  const g = siapkan([log(600, UJI, 'halo lama', 'balas lama'), log(90, UJI, 'rendang', 'berapa kotak?'), log(30, UJI, '10', 'tanggal?')]);
  assert.deepEqual(isi(g.riwayatChatAI_(UJI)), ['rendang', 'berapa kotak?', '10', 'tanggal?']);
});

test('nomor uji: pesan terakhir > 2 menit lalu → riwayat kosong', () => {
  const g = siapkan([log(300, UJI, 'rendang', 'berapa kotak?')]);
  assert.deepEqual(isi(g.riwayatChatAI_(UJI)), []);
});

test('nomor lain: riwayat 24 jam tetap utuh', () => {
  const g = siapkan([log(3600, LAIN, 'halo', 'hai'), log(30, LAIN, 'rendang', 'berapa?')]);
  assert.deepEqual(isi(g.riwayatChatAI_(LAIN)), ['halo', 'hai', 'rendang', 'berapa?']);
});

test('nomor uji: jeda serah ke tim hanya 2 menit', () => {
  const g = siapkan([], { ['ai_serah_' + UJI]: String(Date.now() - 150 * 1000), ['ai_serah_' + LAIN]: String(Date.now() - 150 * 1000) });
  assert.equal(!!g.aiSedangDiserahkan_(UJI), false);
  assert.equal(!!g.aiSedangDiserahkan_(LAIN), true);
});
