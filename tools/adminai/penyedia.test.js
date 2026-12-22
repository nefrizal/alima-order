// Tes saklar penyedia admin AI (gas/AdminAiBackend.js). Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

function siapkan(prop) {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const p = Object.assign({}, prop);
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; } }) };
  g.Utilities = { formatDate: () => '20261221' };
  g.AUTO_REPLY_NOMOR_UJI = []; g.normalizePhone = s => String(s || '').replace(/\D/g, ''); // global GAS (AutoReplyBackend.js)
  const dipanggil = [];
  g.balasAIGemini_ = () => { dipanggil.push('gemini'); return { teks: 'G', info: '' }; };
  g.balasAIClaude_ = () => { dipanggil.push('claude'); return { teks: 'C', info: '' }; };
  return { g, p, dipanggil };
}

test('kosong + GEMINI_API_KEY → gemini, aktif', () => {
  const { g } = siapkan({ GEMINI_API_KEY: 'k' });
  assert.equal(g.aiPenyedia_(), 'gemini');
  assert.equal(g.aiAktif_(), true);
});

test('kosong + hanya ANTHROPIC_API_KEY → claude, aktif', () => {
  const { g } = siapkan({ ANTHROPIC_API_KEY: 'a' });
  assert.equal(g.aiPenyedia_(), 'claude');
  assert.equal(g.aiAktif_(), true);
});

test('AI_PENYEDIA=" Claude " tanpa ANTHROPIC_API_KEY → tidak aktif', () => {
  const { g } = siapkan({ AI_PENYEDIA: ' Claude ', GEMINI_API_KEY: 'k' });
  assert.equal(g.aiPenyedia_(), 'claude');
  assert.equal(g.aiAktif_(), false);
});

test('AI_PENYEDIA tak dikenal diperlakukan kosong', () => {
  const { g } = siapkan({ AI_PENYEDIA: 'openai', GEMINI_API_KEY: 'k' });
  assert.equal(g.aiPenyedia_(), 'gemini');
});

test('tidak ada kunci → tidak aktif', () => {
  const { g } = siapkan({});
  assert.equal(g.aiAktif_(), false);
});

test('balasAI_ memanggil mesin sesuai penyedia', () => {
  const a = siapkan({ GEMINI_API_KEY: 'k' });
  assert.equal(a.g.balasAI_('62852', 'x', {}).teks, 'G');
  assert.deepEqual(a.dipanggil, ['gemini']);
  const b = siapkan({ AI_PENYEDIA: 'claude', ANTHROPIC_API_KEY: 'a' });
  assert.equal(b.g.balasAI_('62852', 'x', {}).teks, 'C');
  assert.deepEqual(b.dipanggil, ['claude']);
});

test('jeda serah tetap berlaku utk gemini', () => {
  const { g, dipanggil } = siapkan({ GEMINI_API_KEY: 'k', ai_serah_62852: String(Date.now()) });
  const r = g.balasAI_('62852', 'x', {});
  assert.equal(r.teks, '');
  assert.match(r.info, /^AI diam/);
  assert.deepEqual(dipanggil, []);
});

test('batas harian: AI berhenti, BUKAN diam → handler lanjut ke kata kunci; admin diberi peringatan sekali', () => {
  const { g, p, dipanggil } = siapkan({ GEMINI_API_KEY: 'k', ai_cnt_62852_20261221: '40' });
  const alarm = [];
  g.kirimPeringatanAdmin_ = (hp, k, alasan) => { alarm.push(alasan); return ''; };
  const r = g.balasAI_('62852', 'x', {});
  assert.equal(r.teks, '');
  assert.doesNotMatch(r.info, /^AI diam/);
  assert.match(r.info, /batas 40/);
  assert.deepEqual(dipanggil, []);
  assert.equal(alarm.length, 1);
  assert.match(alarm[0], /batas/i);
  g.balasAI_('62852', 'y', {});            // pesan berikutnya: tidak ada peringatan lagi
  assert.equal(alarm.length, 1);
});

test('hitungan harian bertambah', () => {
  const { g, p } = siapkan({ GEMINI_API_KEY: 'k' });
  g.balasAI_('62852', 'x', {});
  assert.equal(p.ai_cnt_62852_20261221, '1');
});

test('nomor uji tidak kena batas harian', () => {
  const { g, dipanggil } = siapkan({ GEMINI_API_KEY: 'k', ai_cnt_6285272739729_20261221: '40' });
  g.AUTO_REPLY_NOMOR_UJI = ['085272739729'];
  g.normalizePhone = s => { let d = String(s || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '62' + d.slice(1); return d; };
  assert.equal(g.balasAI_('6285272739729', 'x', {}).teks, 'G');
  assert.deepEqual(dipanggil, ['gemini']);
});
