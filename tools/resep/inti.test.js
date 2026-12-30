const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('./muat-gas');
const g = muatGas('ResepImporInti.js');

const KONVERSI = [
  { bahan: 'bawang merah', satuan: 'buah', gram: 5 },
  { bahan: '*', satuan: 'sdm', gram: 12 },
  { bahan: '*', satuan: 'g', gram: 1 },
  { bahan: '*', satuan: 'kg', gram: 1000 },
];
const cfgDasar = over => Object.assign({
  konversi: KONVERSI, bumbuJadi: [], alias: {},
  masterBahan: new Set(['ayam', 'bawang merah', 'bawang putih', 'kelapa parut', 'gula pasir', 'bumbu rendang jadi', 'lengkuas']),
  menuTab: new Map([['ayam goreng laos', { nama: 'Ayam goreng laos', group: 'lauk utama' }], ['ayam lengkuas', { nama: 'Ayam lengkuas', group: 'lauk utama' }], ['ayam serundeng', { nama: 'Ayam serundeng', group: 'lauk utama' }]]),
  menuAdaGramasi: new Set(),
}, over || {});
const baris = (rows, menu, bahan) => rows.filter(r => r.menuTab === menu && r.bahan === bahan);

test('parseTakaran: pecahan, rentang, koma, resep', () => {
  assert.deepEqual({ ...g.parseTakaran_('1½ sdt') }, { qty: 1.5, satuan: 'sdt' });
  assert.deepEqual({ ...g.parseTakaran_('60–75 g') }, { qty: 67.5, satuan: 'g' });
  assert.deepEqual({ ...g.parseTakaran_('0,6 bks') }, { qty: 0.6, satuan: 'bks' });
  assert.deepEqual({ ...g.parseTakaran_('¾ resep') }, { qty: 0.75, satuan: 'resep' });
});

test('gramDari: konversi khusus bahan, umum *, tidak dikenal → null', () => {
  assert.equal(g.gramDari_('bawang merah', 8, 'buah', KONVERSI), 40);
  assert.equal(g.gramDari_('gula pasir', 2, 'sdm', KONVERSI), 24);
  assert.equal(g.gramDari_('pete', 1, 'papan', KONVERSI), null);
});

test('menuGabungDipecah: nama digabung jadi menu sendiri dengan gram sama', () => {
  const data = { bumbu: {}, menu: [{ nama: ['Ayam goreng laos', 'Ayam lengkuas'], bahan: [{ bahan: 'lengkuas', qty: 200, satuan: 'g' }], bumbu: [] }] };
  const rows = g.susunUsulan_(data, cfgDasar());
  assert.equal(baris(rows, 'Ayam goreng laos', 'lengkuas')[0].gram, 200);
  assert.equal(baris(rows, 'Ayam lengkuas', 'lengkuas')[0].gram, 200);
});

test('bumbuPecahanDikali: ½ resep bumbu → gram bahan bumbu × 0,5', () => {
  const data = { bumbu: { Serundeng: [{ bahan: 'kelapa parut', qty: 200, satuan: 'g' }] },
    menu: [{ nama: ['Ayam serundeng'], bahan: [], bumbu: [{ nama: 'Serundeng', resep: 0.5 }] }] };
  assert.equal(baris(g.susunUsulan_(data, cfgDasar()), 'Ayam serundeng', 'kelapa parut')[0].gram, 100);
});

test('bahanSamaDijumlah: bahan dari menu + dari bumbu jadi satu baris', () => {
  const data = { bumbu: { Bumbu: [{ bahan: 'bawang putih', qty: 24, satuan: 'g' }] },
    menu: [{ nama: ['Ayam serundeng'], bahan: [{ bahan: 'bawang putih', qty: 20, satuan: 'g' }], bumbu: [{ nama: 'Bumbu', resep: 1 }] }] };
  const r = baris(g.susunUsulan_(data, cfgDasar()), 'Ayam serundeng', 'bawang putih');
  assert.equal(r.length, 1);
  assert.equal(r[0].gram, 44);
});

test('bumbuJadiMengganti: bumbu dasar terpetakan → satu baris bumbu jadi', () => {
  const data = { bumbu: { 'Bumbu rendang': [{ bahan: 'bawang merah', qty: 10, satuan: 'buah' }] },
    menu: [{ nama: ['Ayam serundeng'], bahan: [], bumbu: [{ nama: 'Bumbu rendang', resep: 1 }] }] };
  const rows = g.susunUsulan_(data, cfgDasar({ bumbuJadi: [{ bumbu: 'Bumbu rendang', bahanJadi: 'Bumbu rendang jadi', gramPerResep: 200 }] }));
  assert.equal(baris(rows, 'Ayam serundeng', 'Bumbu rendang jadi')[0].gram, 200);
  assert.equal(baris(rows, 'Ayam serundeng', 'bawang merah').length, 0);
});

test('satuanTakDikenalDitandai: satuan tanpa konversi → TAKARAN?, gram kosong', () => {
  const data = { bumbu: {}, menu: [{ nama: ['Ayam serundeng'], bahan: [{ bahan: 'ayam', qty: 1, satuan: 'papan' }], bumbu: [] }] };
  const r = baris(g.susunUsulan_(data, cfgDasar()), 'Ayam serundeng', 'ayam')[0];
  assert.equal(r.status, 'TAKARAN?');
  assert.equal(r.gram, '');
});

test('status: menu tidak ada, bahan belum terdaftar (setelah alias), sudah ada, siap', () => {
  const data = { bumbu: {}, menu: [
    { nama: ['Menu asing'], bahan: [{ bahan: 'ayam', qty: 1, satuan: 'kg' }], bumbu: [] },
    { nama: ['Ayam goreng laos'], bahan: [{ bahan: 'rawit', qty: 10, satuan: 'g' }, { bahan: 'laos', qty: 10, satuan: 'g' }], bumbu: [] },
    { nama: ['Ayam lengkuas'], bahan: [{ bahan: 'ayam', qty: 1, satuan: 'kg' }], bumbu: [] },
    { nama: ['Ayam serundeng'], bahan: [{ bahan: 'Ayam', qty: 1.1, satuan: 'kg' }], bumbu: [] },
  ] };
  const rows = g.susunUsulan_(data, cfgDasar({ alias: { laos: 'lengkuas' }, menuAdaGramasi: new Set(['ayam lengkuas']) }));
  assert.equal(rows.find(r => r.menuDok === 'Menu asing').status, 'MENU TIDAK ADA');
  assert.equal(rows.find(r => r.menuTab === 'Ayam goreng laos' && r.takaranDok.includes('rawit')).status, 'BAHAN BELUM TERDAFTAR');
  assert.equal(baris(rows, 'Ayam goreng laos', 'lengkuas')[0].status, 'SIAP');
  assert.equal(baris(rows, 'Ayam lengkuas', 'ayam')[0].status, 'SUDAH ADA');
  const s = baris(rows, 'Ayam serundeng', 'ayam')[0];
  assert.equal(s.status, 'SIAP');
  assert.equal(s.kelompok, 'lauk utama');
  assert.equal(s.porsi, 10);
  assert.equal(s.gram, 1100);
  assert.equal(s.gramPerPorsi, 110);
});

test('opsional dan air tidak dimasukkan; gram per porsi 4 desimal', () => {
  const data = { bumbu: {}, menu: [{ nama: ['Ayam serundeng'], bahan: [
    { bahan: 'air', qty: 500, satuan: 'g' }, { bahan: 'gula pasir', qty: 1, satuan: 'g', opsional: true },
    { bahan: 'bawang putih', qty: 3, satuan: 'g' }], bumbu: [] }] };
  const rows = g.susunUsulan_(data, cfgDasar()).filter(r => r.menuTab === 'Ayam serundeng');
  assert.deepEqual([...rows.map(r => r.bahan)], ['bawang putih']);
  assert.equal(rows[0].gramPerPorsi, 0.3);
});

test('konversi dicari dari nama master, lalu nama di dokumen', () => {
  const data = { bumbu: {}, menu: [{ nama: ['Ayam serundeng'], bahan: [{ bahan: 'brambang', qty: 4, satuan: 'buah' }], bumbu: [] }] };
  const cfg = cfgDasar({ alias: { brambang: 'Bawang Merah Super' }, masterBahan: new Map([['bawang merah super', 'Bawang Merah Super']]),
    konversi: [{ bahan: 'brambang', satuan: 'buah', gram: 5 }] });
  const r = g.susunUsulan_(data, cfg).find(x => x.menuTab === 'Ayam serundeng');
  assert.equal(r.bahan, 'Bawang Merah Super');
  assert.equal(r.gram, 20);
});

test('nama tab Menu dicocokkan tanpa isi kurung; beda ukuran porsi diberi catatan', () => {
  const data = { bumbu: {}, menu: [{ nama: ['Sate ayam'], bahan: [{ bahan: 'ayam', qty: 1, satuan: 'kg' }], bumbu: [] }] };
  const cfg = cfgDasar({ menuTab: new Map([['sate ayam (1 porsi =3 tusuk)', { nama: 'Sate Ayam (1 porsi =3 tusuk)', group: 'lauk utama' }],
    ['sate ayam (1 porsi 10 tusuk)', { nama: 'Sate Ayam (1 porsi 10 tusuk)', group: 'lauk utama' }]]) });
  const rows = g.susunUsulan_(data, cfg);
  assert.deepEqual([...rows.map(r => r.menuTab)].sort(), ['Sate Ayam (1 porsi 10 tusuk)', 'Sate Ayam (1 porsi =3 tusuk)']);
  assert.ok(rows.every(r => /ukuran porsi/i.test(r.catatan)));
});

test('alias "-" = bahan diabaikan (tidak masuk usulan, tidak menahan menu)', () => {
  const data = { bumbu: {}, menu: [{ nama: ['Ayam serundeng'], bahan: [{ bahan: 'kuah', qty: 1, satuan: 'l' }, { bahan: 'ayam', qty: 1, satuan: 'kg' }], bumbu: [] }] };
  const rows = g.susunUsulan_(data, cfgDasar({ alias: { kuah: '-' } })).filter(r => r.menuTab === 'Ayam serundeng');
  assert.deepEqual([...rows.map(r => r.bahan)], ['ayam']);
  assert.equal(rows[0].status, 'SIAP');
});
