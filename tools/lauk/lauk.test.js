const test = require('node:test'), assert = require('node:assert/strict');
const g = require('../resep/muat-gas')('Laukbackend.js');
const vm = require('vm');

test('grafik bahan baku utama: urutan tetap ayam, dendeng, daging, minyak goreng, santan, cabe merah', () => {
  assert.deepEqual([...vm.runInContext('LAUK_TAMPIL_', g)], ['ayam', 'dendeng', 'daging', 'minyak goreng', 'santan', 'cabe merah']);
});

test('pencocokan nama: cabe merah terpisah dari cabe lain; telur ayam bukan ayam; dendeng bukan daging', () => {
  const k = n => (g.grupLauk_(n) || {}).k;
  assert.equal(k('cabe merah'), 'cabe merah'); assert.equal(k('Cabai Merah Keriting'), 'cabe merah');
  assert.equal(k('cabe rawit'), 'cabe');
  assert.equal(k('Telur ayam'), 'telur'); assert.equal(k('Ayam fillet'), 'ayam');
  assert.equal(k('dendeng'), 'dendeng'); assert.equal(k('daging sapi'), 'daging');
  assert.equal(k('Santan kara'), 'santan'); assert.equal(k('minyak goreng'), 'minyak goreng');
});

test('konversi ayam dibeli: 1 kg = 10 potong (35 kg = 350), 1 karung = 114 potong', () => {
  assert.equal(35 * vm.runInContext('GRUP_LAUK_MAP_', g)['ayam'].n, 350);
  assert.equal(4 * vm.runInContext('AYAM_POTONG_PER_KARUNG_', g), 456);
});
