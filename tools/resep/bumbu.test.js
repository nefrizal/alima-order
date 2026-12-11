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

test('bumbu tambahan diambil dari resep menu: rendang, saus asam pedas, bumbu asam pedas (tanpa bahan utama & air)', () => {
  const D = { bumbu: { 'Saus asam manis': [{ bahan: 'bawang putih', qty: 5, satuan: 'buah' }, { bahan: 'saus sambal', qty: 3, satuan: 'sdm' }, { bahan: 'cuka', qty: 1, satuan: 'sdm' }] },
    menu: [
      { nama: ['Rendang daging', 'Rendang ½ kg'], bahan: [{ bahan: 'daging', qty: 500, satuan: 'g' }, { bahan: 'santan kental', qty: 300, satuan: 'ml' }, { bahan: 'bawang merah', qty: 120, satuan: 'g' }] },
      { nama: ['Daging asam pedas'], bahan: [{ bahan: 'daging rebus empuk', qty: 500, satuan: 'g' }, { bahan: 'cabai keriting', qty: 10, satuan: 'buah' }, { bahan: 'air rebusan', qty: 700, satuan: 'ml' }] }] };
  const t = g.bumbuTambahan_(D);
  assert.equal(t['Bumbu rendang'], undefined, 'rendang memakai resep KSM di tab gramasi, bukan Buku resep');
  assert.deepEqual(t['Bumbu asam pedas (kuah)'].map(b => b.bahan), ['cabai keriting']);
  const sap = t['Saus asam pedas'];
  assert.equal(sap.find(b => b.bahan === 'saus sambal').qty, 6);
  assert.equal(sap.find(b => b.bahan === 'cuka').qty, 2);
  assert.equal(sap.find(b => b.bahan === 'rawit').qty, 10);
  assert.equal(D.bumbu['Saus asam manis'].find(b => b.bahan === 'saus sambal').qty, 3, 'data asli tidak berubah');
});

test('bumbu dari resep KSM di tab gramasi: bahan utama dibuang, gram disetarakan ke 10 porsi', () => {
  const gramasi = [
    { menu: 'Rendang Daging', porsi: 20, bahan: 'daging sapi', gram: 2000 },
    { menu: 'Rendang Daging', porsi: 20, bahan: 'Santan kara', gram: 600 },
    { menu: 'Rendang Daging', porsi: 20, bahan: 'cabe merah', gram: 300 },
    { menu: 'Ayam rendang', porsi: 10, bahan: 'cabe merah', gram: 99 }];
  const kategori = { 'daging sapi': 'Lauk Utama', 'santan kara': 'Bumbu', 'cabe merah': 'Bumbu' };
  const b = g.bumbuDariGramasi_(gramasi, 'rendang daging', kategori);
  assert.deepEqual(b.map(x => [x.bahan, x.qty, x.satuan]), [['Santan kara', 300, 'g'], ['cabe merah', 150, 'g']]);
  assert.deepEqual(g.bumbuDariGramasi_(gramasi, 'tidak ada', kategori), []);
  // kategori kosong: bahan utama tetap dibuang dari namanya
  assert.deepEqual(g.bumbuDariGramasi_(gramasi, 'Rendang Daging', {}).map(x => x.bahan), ['Santan kara', 'cabe merah']);
});

test('gramasi_usulan: biaya per porsi per bahan + total menu per porsi (di semua baris menu)', () => {
  const rows = [
    { menuDok: 'Capcay', menuTab: 'Capcay', porsi: 10, bahan: 'wortel', gram: 200, status: 'SIAP' },
    { menuDok: 'Capcay', menuTab: 'Capcay', porsi: 10, bahan: 'kol', gram: 300, status: 'OK' },
    { menuDok: 'Capcay', menuTab: 'Capcay', porsi: 10, bahan: 'kembang tahu', gram: '', status: 'BAHAN BELUM TERDAFTAR' },
    { menuDok: 'Menu asing', menuTab: '', porsi: 10, bahan: 'wortel', gram: 100, status: 'MENU TIDAK ADA' }];
  const hpg = n => ({ wortel: { perGram: 10 }, kol: { perGram: 5 } })[n] || { perGram: null, catatan: 'belum ada harga beli' };
  const h = g.hargaiUsulan_(rows, hpg);
  assert.equal(h[0].hargaGram, 10); assert.equal(h[0].biayaPorsi, 200);
  assert.equal(h[1].biayaPorsi, 150);
  assert.equal(h[2].biayaPorsi, '');
  assert.equal(h[0].totalMenu, 350); assert.equal(h[2].totalMenu, 350);
  assert.match(h[0].catatanHarga, /1 bahan/);
  assert.equal(h[3].totalMenu, 100); assert.equal(h[3].catatanHarga, '');
  assert.equal(rows[0].biayaPorsi, undefined, 'baris asli tidak diubah');
});
