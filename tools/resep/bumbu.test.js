const test = require('node:test'), assert = require('node:assert/strict');
const g = require('./muat-gas')('ResepImporInti.js');

const data = { bumbu: {
  'Bumbu gulai / kalio': [{ bahan: 'bawang merah', qty: 10, satuan: 'buah' }, { bahan: 'cabai merah', qty: 100, satuan: 'g' },
    { bahan: 'air', qty: 1, satuan: 'l' }, { bahan: 'andaliman', qty: 1, satuan: 'sdt' }],
  'Bumbu rica-rica': [{ bahan: 'bawang putih', qty: 8, satuan: 'buah' }] }, menu: [] };
const cfg = {
  konversi: [{ bahan: '*', satuan: 'g', gram: 1 }, { bahan: '*', satuan: 'sdt', gram: 4 }, { bahan: 'bawang merah', satuan: 'buah', gram: 5 }, { bahan: 'bawang putih', satuan: 'buah', gram: 4 }],
  alias: { 'cabai merah': 'cabe merah' },
  masterBahan: new Map([['bawang merah', 'bawang merah'], ['cabe merah', 'cabe merah'], ['bawang putih', 'bawang putih']])
};
const harga = { 'bawang merah': 0.05 * 1000 / 1000 * 40, 'cabe merah': 60, 'bawang putih': 40 }; // Rp per gram
const hpg = n => harga[n.toLowerCase()] != null ? { perGram: harga[n.toLowerCase()], catatan: '' } : { perGram: null, catatan: 'belum ada harga beli' };

test('tab bumbu: bahan dikelompokkan per bumbu, biaya per porsi = gram/10 × harga/gram, ada baris TOTAL', () => {
  const rows = g.susunTabBumbu_(data, cfg, hpg);
  const kalio = rows.filter(r => r.bumbu === 'Bumbu gulai / kalio');
  const bm = kalio.find(r => r.bahan === 'bawang merah');
  assert.equal(bm.gramPorsi, 5); assert.equal(bm.biayaPorsi, 5 * 2);
  assert.equal(bm.takaranPorsi, '1 buah bawang merah'); // takaran resep 10 porsi ÷ 10
  assert.equal(kalio.find(r => r.bahan === 'andaliman').takaranPorsi, '0.1 sdt andaliman');
  const cm = kalio.find(r => r.bahan === 'cabe merah');
  assert.equal(cm.biayaPorsi, 10 * 60);
  assert.ok(!kalio.some(r => r.bahan === 'air'), 'air diabaikan');
  const and = kalio.find(r => r.bahan === 'andaliman');
  assert.equal(and.biayaPorsi, ''); assert.match(and.catatan, /master/i);
  const tot = kalio[kalio.length - 1];
  assert.equal(tot.bahan, 'TOTAL'); assert.equal(tot.biayaPorsi, 610); assert.match(tot.catatan, /1 bahan/);
  const rica = rows.filter(r => r.bumbu === 'Bumbu rica-rica');
  assert.equal(rica[rica.length - 1].biayaPorsi, Math.round(3.2 * 40 * 100) / 100);
});

test('bahan tanpa harga beli: biaya kosong, dicatat, TOTAL tetap dari bahan yang ada harganya', () => {
  const rows = g.susunTabBumbu_(data, cfg, n => n === 'cabe merah' ? { perGram: null, catatan: 'belum ada harga beli' } : hpg(n));
  const kalio = rows.filter(r => r.bumbu === 'Bumbu gulai / kalio');
  assert.equal(kalio.find(r => r.bahan === 'cabe merah').catatan, 'belum ada harga beli');
  assert.equal(kalio[kalio.length - 1].biayaPorsi, 10);
  assert.match(kalio[kalio.length - 1].catatan, /2 bahan/);
});
