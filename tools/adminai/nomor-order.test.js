// Nomor order berikutnya = nomor tertinggi di kolom A tab Orders + 1, termasuk urutan 11 digit yang berlaku (61205172173…)
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');
test('cariNoTertinggi_: urutan 11 digit dihitung', () => {
  const g = muatGas('Alimasheetsbackend.js');
  g.getOrCreate = () => ({ getDataRange: () => ({ getValues: () => [['No Order'], [10552], [61205172172], ['61205172173'], ['']] }) });
  assert.equal(g.cariNoTertinggi_(), 61205172173);
});
