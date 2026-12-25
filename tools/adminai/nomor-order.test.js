// Nomor order berikutnya: abaikan nomor cadangan aplikasi ("61205172173-L") & angka > 8 digit
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');
test('cariNoTertinggi_: nomor cadangan -L / 11 digit diabaikan', () => {
  const g = muatGas('Alimasheetsbackend.js');
  g.getOrCreate = () => ({ getDataRange: () => ({ getValues: () => [['No Order'], [10612], ['61205172173-L'], [61205172174], [10613], ['']] }) });
  assert.equal(g.cariNoTertinggi_(), 10613);
});
