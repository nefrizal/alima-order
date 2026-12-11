const test = require('node:test'), assert = require('node:assert/strict');
const g = require('../resep/muat-gas')('Menugramasibackend.js', 'SatuanBahan.js');

test('kg → butir (60 g): harga per butir = harga/kg × 0,06; stok kg × 1000/60', () => {
  const f = g.faktorUbahSatuan_('kg', '', 'butir', 60);
  assert.equal(Math.round(28000 * f.hargaKali), 1680);
  assert.equal(Math.round(2 * f.stokKali * 100) / 100, 33.33);
});

test('butir (60 g) → kg kebalikannya', () => {
  const f = g.faktorUbahSatuan_('butir', 60, 'kg', '');
  assert.equal(Math.round(1680 * f.hargaKali), 28000);
});

test('satuan berat ke berat tidak butuh gram per satuan (kg → gram)', () => {
  const f = g.faktorUbahSatuan_('Kg', '', 'gram', '');
  assert.equal(f.hargaKali, 0.001); assert.equal(f.stokKali, 1000);
});

test('satuan lama hitung tanpa berat → tidak bisa dikonversi (null)', () => {
  assert.equal(g.faktorUbahSatuan_('ikat', '', 'kg', ''), null);
});

test('validasi: satuan hitung baru wajib berat > 0; satuan kosong ditolak', () => {
  assert.match(g.cekInputSatuan_('butir', ''), /berat/i);
  assert.match(g.cekInputSatuan_('', ''), /satuan/i);
  assert.equal(g.cekInputSatuan_('butir', '60'), '');
  assert.equal(g.cekInputSatuan_('liter', ''), '');
});
