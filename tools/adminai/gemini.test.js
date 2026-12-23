// Tes mesin Gemini admin AI WA (gas/AdminAiGemini.js). Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

// Muat ulang tiap tes supaya stub tidak saling bocor.
function siapkan(antrean) {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const payload = [], url = [], opsi = [];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k === 'GEMINI_API_KEY' ? 'k' : null), setProperty() {} }) };
  g.Utilities = { sleep() {} };
  g.UrlFetchApp = {
    fetch(u, opt) {
      url.push(u); opsi.push(opt); payload.push(JSON.parse(opt.payload));
      const r = antrean.shift();
      if (!r) throw new Error('antrean respons habis');
      if (r.lempar) throw new Error(r.lempar);
      return { getResponseCode: () => r.kode, getContentText: () => JSON.stringify(r.isi) };
    },
  };
  g.promptSistemAdmin_ = () => 'PROMPT';
  g.dataMenuUntukAI_ = () => 'MENU';
  g.konteksCustomerAI_ = () => 'CUST';
  g.riwayatChatAI_ = () => [];
  return { g, payload, url, opsi };
}
const ok = parts => ({ kode: 200, isi: { candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }] } });
const polos = x => JSON.parse(JSON.stringify(x));

test('toolsGemini_: tanpa additionalProperties & strict', () => {
  const { g } = siapkan([]);
  const d = g.toolsGemini_()[0].functionDeclarations;
  assert.deepEqual(polos(d.map(x => x.name)), ['catat_order', 'serahkan_ke_tim', 'tampilkan_daftar', 'tampilkan_menu', 'menu_default_paket']);
  assert.equal(JSON.stringify(d).includes('additionalProperties'), false);
  assert.equal(JSON.stringify(d).includes('strict'), false);
  assert.equal(d[0].parameters.properties.jumlah_kotak.type, 'integer');
  assert.equal(require('vm').runInContext('TOOLS_AI_[0].input_schema.additionalProperties', g), false); // aslinya tidak ikut berubah
});

test('riwayat: diawali user, bergantian, assistant→model', () => {
  const { g } = siapkan([]);
  const m = [{ role: 'assistant', content: 'halo' }, { role: 'user', content: 'a' }, { role: 'user', content: 'b' }, { role: 'assistant', content: 'c' }];
  g.rapikanGiliran_(m);
  assert.deepEqual(polos(g.keContentsGemini_(m)), [{ role: 'user', parts: [{ text: 'a\nb' }] }, { role: 'model', parts: [{ text: 'c' }] }]);
});

test('teks biasa', () => {
  const { g, payload, url } = siapkan([ok([{ text: 'Halo Kak' }])]);
  const r = g.balasAIGemini_('62852', 'mau pesan', {});
  assert.equal(r.teks, 'Halo Kak');
  assert.match(url[0], /gemini-3\.5-flash-lite:generateContent$/);
  const p = payload[0];
  assert.equal(p.systemInstruction.parts[0].text, 'PROMPT\n\nMENU\n\nCUST');
  assert.equal(p.tools[0].functionDeclarations.length, 5);
  assert.deepEqual(p.contents.at(-1), { role: 'user', parts: [{ text: 'mau pesan' }] });
});

test('teks: part thought diabaikan', () => {
  const { g } = siapkan([ok([{ text: 'mikir', thought: true }, { text: 'Siap Kak' }])]);
  assert.equal(g.balasAIGemini_('62852', 'x', {}).teks, 'Siap Kak');
});

test('tool lalu teks', () => {
  const panggil = [{ functionCall: { name: 'serahkan_ke_tim', args: { alasan: 'komplain' } }, thoughtSignature: 'sig' }];
  const { g, payload } = siapkan([ok(panggil), ok([{ text: 'Admin kami segera membalas' }])]);
  const dipanggil = [];
  g.jalankanToolAI_ = (nama, input) => { dipanggil.push([nama, input.alasan]); return 'Diserahkan ke tim: komplain'; };
  const r = g.balasAIGemini_('62852', 'nasinya basi', {});
  assert.equal(r.teks, 'Admin kami segera membalas');
  assert.deepEqual(dipanggil, [['serahkan_ke_tim', 'komplain']]);
  const c = payload[1].contents;
  assert.deepEqual(c.at(-2), { role: 'model', parts: panggil });
  assert.deepEqual(c.at(-1), { role: 'user', parts: [{ functionResponse: { name: 'serahkan_ke_tim', response: { hasil: 'Diserahkan ke tim: komplain' } } }] });
  assert.match(r.info, /serahkan_ke_tim: Diserahkan ke tim/);
});

test('tool gagal', () => {
  const { g, payload } = siapkan([ok([{ functionCall: { name: 'tidak_ada', args: {} } }]), ok([{ text: 'Maaf Kak' }])]);
  const r = g.balasAIGemini_('62852', 'x', {});
  assert.equal(r.teks, 'Maaf Kak');
  assert.match(payload[1].contents.at(-1).parts[0].functionResponse.response.hasil, /^Gagal/);
  assert.match(r.info, /tidak_ada GAGAL/);
});

test('kuota habis: 429 di kedua model', () => {
  const { g, url } = siapkan([{ kode: 429, isi: { error: { message: 'quota' } } }, { kode: 429, isi: { error: { message: 'quota' } } }]);
  const r = g.balasAIGemini_('62852', 'x', {});
  assert.equal(r.teks, '');
  assert.match(r.info, /^AI error/);
  assert.match(r.info, /429/);
  assert.equal(url.length, 2);
  assert.match(url[1], /gemini-3\.8-flash:/);
});

test('503 di model utama → langsung model cadangan, tanpa menunggu', () => {
  const { g, url } = siapkan([{ kode: 503, isi: {} }, ok([{ text: 'Oke' }])]);
  let tidur = 0; g.Utilities = { sleep: ms => { tidur += ms; } };
  assert.equal(g.balasAIGemini_('62852', 'x', {}).teks, 'Oke');
  assert.equal(url.length, 2);
  assert.match(url[0], /flash-lite/); assert.match(url[1], /gemini-3\.8-flash:/);
  assert.equal(tidur, 0);
});

test('kedua model 503 → jeda singkat, coba sekali lagi (maks 4 panggilan)', () => {
  const { g, url } = siapkan([{ kode: 503, isi: {} }, { kode: 503, isi: {} }, ok([{ text: 'Oke' }])]);
  let tidur = 0; g.Utilities = { sleep: ms => { tidur += ms; } };
  assert.equal(g.balasAIGemini_('62852', 'x', {}).teks, 'Oke');
  assert.equal(url.length, 3);
  assert.ok(tidur > 0 && tidur <= 1000);
  const b = siapkan([{ kode: 503, isi: {} }, { kode: 503, isi: {} }, { kode: 503, isi: {} }, { kode: 503, isi: {} }]);
  assert.equal(b.g.balasAIGemini_('62852', 'x', {}).teks, '');
  assert.equal(b.url.length, 4);
});

test('diblokir: promptFeedback', () => {
  const { g } = siapkan([{ kode: 200, isi: { promptFeedback: { blockReason: 'SAFETY' } } }]);
  const r = g.balasAIGemini_('62852', 'x', {});
  assert.equal(r.teks, '');
  assert.match(r.info, /SAFETY/);
});

test('diblokir: kandidat tanpa content', () => {
  const { g } = siapkan([{ kode: 200, isi: { candidates: [{ finishReason: 'SAFETY' }] } }]);
  const r = g.balasAIGemini_('62852', 'x', {});
  assert.equal(r.teks, '');
  assert.match(r.info, /SAFETY/);
});

test('maks 4 putaran', () => {
  const tool = () => ok([{ functionCall: { name: 'serahkan_ke_tim', args: { alasan: 'a' } } }]);
  const { g, url } = siapkan([tool(), tool(), tool(), tool(), tool()]);
  g.jalankanToolAI_ = () => { throw new Error('sheet terkunci'); }; // tool tak pernah sukses → tidak ada konfirmasi baku
  const r = g.balasAIGemini_('62852', 'x', {});
  assert.equal(r.teks, '');
  assert.match(r.info, /^AI error.*4 putaran/);
  assert.equal(url.length, 4);
});

// ── Temuan review akhir ──
test('kunci di header, bukan di URL; pesan exception disaring', () => {
  const { g, url, opsi } = siapkan([{ lempar: 'Address unavailable: https://x/models/m:generateContent?key=k' }, { lempar: 'Timeout ?key=k' }]);
  const r = g.balasAIGemini_('62852', 'x', {});
  assert.equal(opsi[0].headers['x-goog-api-key'], 'k');
  assert.ok(url.every(u => !/key=/.test(u)));
  assert.equal(r.teks, '');
  assert.doesNotMatch(r.info, /key=k/);
});

test('generationConfig: thinking rendah, token cukup', () => {
  const { g, payload } = siapkan([ok([{ text: 'Halo' }])]);
  g.balasAIGemini_('62852', 'x', {});
  assert.equal(payload[0].generationConfig.maxOutputTokens, 4096);
  assert.equal(payload[0].generationConfig.thinkingConfig.thinkingLevel, 'low');
});

test('jawaban terpotong (MAX_TOKENS) tidak dikirim', () => {
  const { g } = siapkan([{ kode: 200, isi: { candidates: [{ content: { role: 'model', parts: [{ text: 'Pilihan: 1. Ayam ba' }] }, finishReason: 'MAX_TOKENS' }] } }]);
  const r = g.balasAIGemini_('62852', 'x', {});
  assert.equal(r.teks, '');
  assert.match(r.info, /^AI error.*MAX_TOKENS/);
});

test('tool sukses lalu jawaban kosong → pakai teks yg menyertai panggilan', () => {
  const p1 = [{ text: 'Baik Kak, pesanan saya catat ya' }, { functionCall: { name: 'catat_order', args: {} } }];
  const { g } = siapkan([ok(p1), { kode: 200, isi: { candidates: [{ finishReason: 'STOP' }] } }]);
  g.jalankanToolAI_ = () => 'Draft tercatat';
  const r = g.balasAIGemini_('62852', 'x', {});
  assert.equal(r.teks, 'Baik Kak, pesanan saya catat ya');
  assert.match(r.info, /catat_order: Draft tercatat/);
});

test('tool sukses tanpa teks sama sekali → konfirmasi baku per tool', () => {
  const a = siapkan([ok([{ functionCall: { name: 'catat_order', args: {} } }]), ok([{ text: '' }])]);
  a.g.jalankanToolAI_ = () => 'Draft tercatat';
  assert.match(a.g.balasAIGemini_('62852', 'x', {}).teks, /sudah kami catat/);
  const b = siapkan([ok([{ functionCall: { name: 'serahkan_ke_tim', args: { alasan: 'x' } } }]), { kode: 429, isi: {} }, { kode: 429, isi: {} }]);
  b.g.jalankanToolAI_ = () => 'Diserahkan';
  const rb = b.g.balasAIGemini_('62852', 'x', {});
  assert.match(rb.teks, /admin kami akan segera membalas/i);
  assert.match(rb.info, /serahkan_ke_tim: Diserahkan/);
});

test('functionCall.id dikembalikan di functionResponse', () => {
  const { g, payload } = siapkan([ok([{ functionCall: { id: 'c1', name: 'serahkan_ke_tim', args: {} } }]), ok([{ text: 'Oke' }])]);
  g.jalankanToolAI_ = () => 'ok';
  g.balasAIGemini_('62852', 'x', {});
  assert.equal(payload[1].contents.at(-1).parts[0].functionResponse.id, 'c1');
});
