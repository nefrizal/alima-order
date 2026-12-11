const test = require('node:test'), assert = require('node:assert/strict');
const g = require('../resep/muat-gas')('HargaPatokan.js');

const gramasi = [
  { menu: 'Ayam goreng', porsi: 10, bahan: 'daging ayam', gram: 1100 },
  { menu: 'Ayam bakar', porsi: 10, bahan: 'Daging Ayam', gram: 1100 },
  { menu: 'Ayam XL', porsi: 10, bahan: 'daging ayam', gram: 2500 },
  { menu: 'Rendang', porsi: 20, bahan: 'daging sapi', gram: 1000 },
  { menu: 'Sop', porsi: 10, bahan: 'wortel', gram: 300 }];

test('gram per porsi paling umum di resep (modus), tidak peka huruf besar', () => {
  assert.equal(g.gramPorsiUmum_(gramasi, 'daging ayam'), 110);
  assert.equal(g.gramPorsiUmum_(gramasi, 'daging sapi'), 50);
  assert.equal(g.gramPorsiUmum_(gramasi, 'udang'), null);
});

test('patokan → harga per gram: gram kosong pakai gram umum resep; gram diisi dipakai apa adanya', () => {
  const p = g.petaPatokan_([
    { bahan: 'daging ayam', harga: 4000, per: 'potong', gram: '' },
    { bahan: 'Telur', harga: 2000, per: 'butir', gram: 60 },
    { bahan: 'udang', harga: 6000, per: 'porsi', gram: '' },
    { bahan: '', harga: 1, per: '', gram: 1 }], gramasi);
  assert.equal(Math.round(p['daging ayam'].perGram * 100) / 100, 36.36);
  assert.equal(p['daging ayam'].gram, 110); assert.match(p['daging ayam'].catatan, /patokan Rp4\.000\/potong ÷ 110 g/);
  assert.equal(Math.round(p['telur'].perGram * 100) / 100, 33.33);
  assert.equal(p['udang'], undefined, 'tanpa gram & tidak ada di resep → tidak dipakai');
});

test('nama bahan resep → nama master lewat alias (untuk harga)', () => {
  const master = new Set(['merica bubuk', 'sasa', 'daging ayam']);
  const alias = { 'merica': 'Merica bubuk', 'ajinomoto': 'Sasa', 'air': '-', 'saos tomat jerigen': 'Saus tomat' };
  const f = n => g.namaMasterUntukHarga_(n, alias, master);
  assert.equal(f('daging ayam'), 'daging ayam');        // sudah nama master
  assert.equal(f('Merica'), 'Merica bubuk');             // lewat alias, tak peka huruf besar
  assert.equal(f('  ajinomoto '), 'Sasa');
  assert.equal(f('air'), '-');                            // diabaikan (biaya 0)
  assert.equal(f('saos tomat jerigen'), null);            // alias menunjuk nama yang belum ada di master
  assert.equal(f('kecap inggris'), null);
});

const ctx = {
  alias: { 'serei': 'serai', 'royco': 'Masako sapi', 'air': '-', 'cuka': 'Cuka makan' },
  masterSet: new Set(['serai', 'masako sapi', 'cabe merah', 'telur', 'tempe', 'cuka makan']),
  perGram: n => ({ serai: { perGram: 20, catatan: 'Rp20/g' }, 'cabe merah': { perGram: 60, catatan: 'Rp60/g' },
    telur: { perGram: 2000 / 60, catatan: 'patokan' }, tempe: { perGram: 16, catatan: 'Rp16/g' } })[n.toLowerCase()] || { perGram: null, catatan: 'belum ada harga beli' },
  beli: n => ({ 'masako sapi': { harga: 1000, satuan: 'bks' }, tempe: { harga: 4000, satuan: 'kg' } })[n.toLowerCase()],
  patokan: n => ({ telur: { perGram: 2000 / 60, gram: 60, per: 'butir' } })[n.toLowerCase()],
  gramKonversi: (n, u) => (n.toLowerCase() === 'tempe' && u === 'bks') ? 250 : null
};

test('baris resep: nama lewat alias & tanpa keterangan kurung → harga per gram', () => {
  assert.equal(g.hargaBarisResep_('serei', ctx).kali, 20);
  assert.equal(g.hargaBarisResep_('cabe merah (iris)', ctx).kali, 60);
  assert.equal(g.hargaBarisResep_('air', ctx).abaikan, true);
});

test('baris resep bersatuan (pcs/bks): kolom gram = jumlah satuan, harga per satuan', () => {
  const t = g.hargaBarisResep_('telur ( pcs )', ctx);             // patokan per butir
  assert.equal(Math.round(t.kali), 2000); assert.match(t.catatan, /per pcs/);
  assert.equal(g.hargaBarisResep_('royco ( bks )', ctx).kali, 1000); // harga beli per bks
  assert.equal(g.hargaBarisResep_('tempe (bks )', ctx).kali, 16 * 250); // via konversi_takaran: 1 bks = 250 g
  const x = g.hargaBarisResep_('cuka (btl)', ctx);
  assert.equal(x.kali, null); assert.match(x.catatan, /btl/);
});
