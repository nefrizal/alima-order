// Admin sales kirim "admin" / "vika" (+ opsional digit akhir nomor) ke nomor bot → Vika diam / aktif lagi. Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

const ADMIN = '6281371790122', CUST = '6285272739729', CUST2 = '6281200000729', CUST3 = '6281211112222';
function siapkan(waMasuk) {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const p = { GEMINI_API_KEY: 'k' }, cache = {};
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; }, deleteProperty: k => { delete p[k]; }, getProperties: () => Object.assign({}, p) }) };
  g.CacheService = { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
  g.AUTO_REPLY_NOMOR_UJI = [];
  g.normalizePhone = s => { let x = String(s || '').replace(/\D/g, ''); if (x.startsWith('0')) x = '62' + x.slice(1); return x; };
  // tab WA Masuk: [waktu, 'pengirim, nama] — urutan lama → baru
  const rows = (waMasuk || []).map(([hp, nama, menitLalu]) => [new Date(Date.now() - menitLalu * 60000), "'" + hp, nama]);
  g.sheetWaMasuk_ = () => ({ getLastRow: () => rows.length + 1, getRange: (r, c, n) => ({ getValues: () => rows.slice(r - 2, r - 2 + n) }) });
  return { g, p };
}

test('"admin 0852-7273-9729" (nomor lengkap) → Vika diam untuk nomor itu', () => {
  const { g } = siapkan();
  assert.match(g.perintahAdminAI_(ADMIN, 'ADMIN 0852-7273-9729').teks, /Vika diam untuk 6285272739729/);
  assert.equal(g.aiSedangDiserahkan_(CUST), true);
  assert.match(g.balasAI_(CUST, 'halo', {}).info, /AI diam/);
});

test('"admin" tanpa nomor → customer yang paling terakhir chat (bukan admin)', () => {
  const { g } = siapkan([[CUST3, 'Budi', 30], [CUST, 'Nefrizal', 5], [ADMIN, 'Admin', 1]]);
  const r = g.perintahAdminAI_(ADMIN, 'admin');
  assert.match(r.teks, /Vika diam untuk 6285272739729 \(Nefrizal\)/);
  assert.match(r.teks, /VIKA 729/);
  assert.equal(g.aiSedangDiserahkan_(CUST), true);
});

test('"admin 2222" → cocokkan digit akhir di chat 24 jam terakhir', () => {
  const { g } = siapkan([[CUST3, 'Budi', 30], [CUST, 'Nefrizal', 5]]);
  assert.match(g.perintahAdminAI_(ADMIN, 'admin 2222').teks, /6281211112222 \(Budi\)/);
  assert.equal(g.aiSedangDiserahkan_(CUST3), true);
});

test('"admin 729" cocok dengan 2 nomor → minta digit lebih panjang', () => {
  const { g } = siapkan([[CUST2, 'Ani', 30], [CUST, 'Nefrizal', 5]]);
  const r = g.perintahAdminAI_(ADMIN, 'admin 729');
  assert.match(r.teks, /Ada 2 nomor berakhiran 729/);
  assert.equal(!!g.aiSedangDiserahkan_(CUST), false);
});

test('"vika" tanpa nomor → chat terakhir yang diserahkan kembali ke Vika', () => {
  const { g, p } = siapkan();
  g.perintahAdminAI_(ADMIN, 'admin 081211112222');
  g.perintahAdminAI_(ADMIN, 'admin 085272739729');
  p['ai_serah_' + CUST3] = String(Date.now() - 60000); // CUST lebih baru
  assert.match(g.perintahAdminAI_(ADMIN, 'vika').teks, /6285272739729 kembali ke Vika/);
  assert.equal(!!g.aiSedangDiserahkan_(CUST), false);
  assert.equal(g.aiSedangDiserahkan_(CUST3), true);
});

test('"vika 729" → hanya dicari di chat yang sedang dipegang admin', () => {
  const { g } = siapkan();
  g.perintahAdminAI_(ADMIN, 'admin 085272739729');
  assert.match(g.perintahAdminAI_(ADMIN, 'VIKA 729').teks, /kembali ke Vika/);
  assert.match(g.perintahAdminAI_(ADMIN, 'vika 729').teks, /Tidak ditemukan chat yang sedang dipegang admin berakhiran 729/);
});

test('perintah dari nomor bukan admin sales / teks lain → diabaikan', () => {
  const { g } = siapkan();
  assert.equal(g.perintahAdminAI_(CUST, 'VIKA 729'), null);
  assert.equal(g.perintahAdminAI_(CUST, 'admin'), null);
  assert.equal(g.perintahAdminAI_(ADMIN, 'vika tolong'), null);
});

test('otomatis kembali ke Vika setelah AI_JEDA_SERAH_JAM jam', () => {
  const { g, p } = siapkan();
  g.perintahAdminAI_(ADMIN, 'ADMIN 085272739729');
  p['ai_serah_' + CUST] = String(Date.now() - (g.AI_JEDA_SERAH_JAM * 3600 + 1) * 1000);
  assert.equal(!!g.aiSedangDiserahkan_(CUST), false);
});
