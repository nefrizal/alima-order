// Sapaan: formal (Bapak/Ibu) untuk notifikasi resmi, informal (Pak/Bu) di percakapan WA. Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');
const g = muatGas('AutoReplyBackend.js', 'KataKunciBackend.js', 'AdminAiBackend.js', 'AdminAiGemini.js');

test('sebutanDariGender_ tetap formal (dipakai notifikasi pesanan diterima)', () => {
  assert.equal(g.sebutanDariGender_('bp.'), 'Bapak');
  assert.equal(g.sebutanDariGender_('bu'), 'Ibu');
  assert.equal(g.sebutanDariGender_('kak'), 'Kak');
});

test('sebutanPercakapan_: Bapak→Pak, Ibu→Bu, lainnya tetap', () => {
  assert.equal(g.sebutanPercakapan_('Bapak'), 'Pak');
  assert.equal(g.sebutanPercakapan_('Ibu'), 'Bu');
  assert.equal(g.sebutanPercakapan_('Kak'), 'Kak');
  assert.equal(g.sebutanPercakapan_('Mba'), 'Mba');
  assert.equal(g.sebutanPercakapan_('Abang'), 'Abang');
});

test('kebiasaanCustomer_ memakai sapaan percakapan', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'gas', 'AutoReplyBackend.js'), 'utf8');
  assert.match(src, /hasil\.sebutan = sebutanPercakapan_\(sebutanDariGender_\(/);
});

test('prompt AI: contoh sapaan informal', () => {
  const p = g.promptSistemAdmin_();
  assert.match(p, /Pak Andi/);
  assert.doesNotMatch(p, /"Bapak Andi"/);
});
