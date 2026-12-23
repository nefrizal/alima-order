// Pesan beruntun diproses bergiliran (kunci) & teks sampah model dibuang. Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

function siapkan(kunci) {
  const g = muatGas('AutoReplyBackend.js', 'KataKunciBackend.js', 'AdminAiBackend.js', 'AdminAiGemini.js');
  g.LockService = { getScriptLock: () => kunci };
  return g;
}
const kunciPalsu = (gagal) => { const k = { tunggu: 0, lepas: 0 }; k.waitLock = ms => { k.tunggu = ms; if (gagal) throw new Error('timeout'); }; k.releaseLock = () => { k.lepas++; }; return k; };

test('denganKunciWa_: menunggu kunci, menjalankan, melepas', () => {
  const k = kunciPalsu(false), g = siapkan(k);
  assert.equal(g.denganKunciWa_(() => 'hasil'), 'hasil');
  assert.ok(k.tunggu >= 20000);
  assert.equal(k.lepas, 1);
});

test('denganKunciWa_: kunci tetap dilepas bila fungsi error', () => {
  const k = kunciPalsu(false), g = siapkan(k);
  assert.throws(() => g.denganKunciWa_(() => { throw new Error('x'); }));
  assert.equal(k.lepas, 1);
});

test('denganKunciWa_: kunci gagal didapat → tetap diproses (tidak ada pesan yang hilang)', () => {
  const k = kunciPalsu(true), g = siapkan(k);
  assert.equal(g.denganKunciWa_(() => 'tetap'), 'tetap');
  assert.equal(k.lepas, 0);
});

test('bersihkanTeksAI_: buang baris sampah model (kasus nyata 22/12)', () => {
  const g = siapkan(kunciPalsu(false));
  const kotor = 'ValueOfResultsimulated_\ncurrent_time: Tuesday, 22 December 2026 06:40 WIB\nBaik Bapak Nefrizal, pesanan 100 kotak sudah kami catat ya. Terima kasih! 😊';
  assert.equal(g.bersihkanTeksAI_(kotor), 'Baik Bapak Nefrizal, pesanan 100 kotak sudah kami catat ya. Terima kasih! 😊');
});

test('bersihkanTeksAI_: buang baris panggilan fungsi yang bocor (kasus nyata 23/12)', () => {
  const g = siapkan(kunciPalsu(false));
  const kotor = 'Halo Pak Nefrizal, selamat malam! Silakan pilih jenis paket di bawah ya. 😊\n\npesan: tampilkan_daftar(produk="", jumlah_lauk=0)\n';
  assert.equal(g.bersihkanTeksAI_(kotor), 'Halo Pak Nefrizal, selamat malam! Silakan pilih jenis paket di bawah ya. 😊');
  assert.equal(g.bersihkanTeksAI_('Oke\ncatat_order({"nama":"x"})\nmenu_default_paket(produk="a")'), 'Oke');
  assert.equal(g.bersihkanTeksAI_('Baik, saya cek dulu.\n```tool_code\nprint(tampilkan_menu(paket="x"))\n```'), 'Baik, saya cek dulu.');
});

test('bersihkanTeksAI_: teks normal tidak diubah (termasuk daftar & jam)', () => {
  const g = siapkan(kunciPalsu(false));
  const t = 'Pilihan paket:\n1. Nasi Kotak A — Rp25.000\n2. Nasi Kotak B — Rp28.500\nJam antar: 11:00 ya Kak';
  assert.equal(g.bersihkanTeksAI_(t), t);
});

test('balasAIGemini_ memakai teks yang sudah dibersihkan', () => {
  const g = siapkan(kunciPalsu(false));
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k === 'GEMINI_API_KEY' ? 'k' : null) }) };
  g.Utilities = { sleep() {} };
  g.UrlFetchApp = { fetch: () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text: 'current_time: Tuesday 06:40 WIB\nHalo Kak' }] } }] }) }) };
  g.promptSistemAdmin_ = () => 'P'; g.dataMenuUntukAI_ = () => 'M'; g.konteksCustomerAI_ = () => 'C'; g.riwayatChatAI_ = () => [];
  assert.equal(g.balasAIGemini_('62852', 'x', {}).teks, 'Halo Kak');
});
