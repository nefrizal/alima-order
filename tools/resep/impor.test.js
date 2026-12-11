const test = require('node:test'), assert = require('node:assert/strict');
const g = require('./muat-gas')('ResepImporInti.js');

const r = (menuTab, bahan, status) => ({ menuDok: menuTab, menuTab, kelompok: 'sayur', porsi: 10, bahan, gram: 100, gramPerPorsi: 10, status });

test('terapkanTidakGanda: menu yang sudah ada di gramasi tidak dipilih lagi', () => {
  const rows = [r('Tumis kangkung', 'kangkung', 'SIAP'), r('Capcay', 'wortel', 'SIAP')];
  const pilih = g.pilihMenuSiap_(rows, new Set(['tumis kangkung']));
  assert.deepEqual([...pilih.keys()], ['Capcay']);
});

test('menu dengan satu baris bermasalah tidak dipilih; status OK dianggap siap', () => {
  const rows = [r('Capcay', 'wortel', 'SIAP'), r('Capcay', 'pete', 'TAKARAN?'),
    r('Sayur lodeh', 'labu siam', 'SIAP'), r('Sayur lodeh', 'santan', 'OK')];
  const pilih = g.pilihMenuSiap_(rows, new Set());
  assert.deepEqual([...pilih.keys()], ['Sayur lodeh']);
  assert.equal(pilih.get('Sayur lodeh').length, 2);
});

test('baris MENU TIDAK ADA (menuTab kosong) diabaikan', () => {
  const rows = [{ ...r('', 'ayam', 'MENU TIDAK ADA'), menuDok: 'Menu asing' }];
  assert.equal(g.pilihMenuSiap_(rows, new Set()).size, 0);
});

test('suntingan pemilik dipertahankan saat usulan dibuat ulang: status OK & gram yang diubah', () => {
  const baru = [{ ...r('Capcay', 'wortel', 'TAKARAN?'), gram: '' }, r('Capcay', 'kol', 'SIAP'), r('Sayur lodeh', 'santan', 'SIAP'),
    { ...r('Sayur lodeh', 'labu', 'SIAP'), gram: 80 }];
  const lama = [{ menuTab: 'Capcay', bahan: 'wortel', gram: 150, gramHitung: '', status: 'OK' },
    { menuTab: 'Capcay', bahan: 'kol', gram: 100, gramHitung: 100, status: 'SIAP' },
    { menuTab: 'Sayur lodeh', bahan: 'santan', gram: 999, gramHitung: 100, status: 'SIAP' },
    { menuTab: 'Sayur lodeh', bahan: 'labu', gram: 50, gramHitung: 50, status: 'SIAP' }]; // konversi berubah → pakai hitungan baru
  const h = g.gabungSuntinganLama_(baru, lama);
  const w = h.find(x => x.bahan === 'wortel');
  assert.equal(w.status, 'OK'); assert.equal(w.gram, 150); assert.equal(w.gramPerPorsi, 15);
  assert.equal(h.find(x => x.bahan === 'kol').status, 'SIAP');
  // gram yang diubah tanpa status OK tetap dipakai (dicatat), status tidak berubah
  const s = h.find(x => x.bahan === 'santan'); assert.equal(s.gram, 999); assert.match(s.catatan, /diubah/);
  const l = h.find(x => x.bahan === 'labu'); assert.equal(l.gram, 80); assert.equal(l.gramHitung, 80);
});
