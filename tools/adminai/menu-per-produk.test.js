// Format baru tab Menu (pemilik, 27/12): kolom per jenis paket (judul = Produk di tab Paket, mis. "nasi kotak",
// "prasmanan", "snack kotak", "tumpeng 20 porsi"). y1 = rekomendasi / default, y2 = pilihan, kosong = tidak tersedia.
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

const H = ['Group', 'Item', 'Bahan Dasar', 'Harga', 'Bidang', 'Petugas', 'Harga Jual', 'gramasi', 'nasi kotak', 'prasmanan', 'snack kotak', 'tumpeng 20 porsi', 'tumpeng 30 porsi'];
const r = (g, it, b, nk, pr, sk, t20, t30) => [g, it, b, '', '', '', '', '', nk || '', pr || '', sk || '', t20 || '', t30 || ''];
const SHEET = [H,
  r('nasi', 'nasi putih', '', 'y1', 'y1'),
  r('nasi', 'nasi kuning', '', '', '', '', 'y1', 'y1'),
  r('nasi', 'nasi lemak', '', 'y2', 'y1'),
  r('lauk utama', 'ayam bakar padang', 'ayam', 'y1', 'y2', '', 'y1', 'y1'),
  r('lauk utama', 'ayam goreng kremes', 'ayam', 'y2', 'y1'),
  r('lauk utama', 'ayam kalasan', 'ayam', ''),
  r('lauk utama', 'udang goreng tepung', 'udang', '', '', '', '', 'y1'),
  r('sambal', 'sambal terasi', '', 'y1', 'y1'),
  r('sambal', 'sambal ijo', '', 'y2', ''),
  r('packaging', 'kotak warna 19x19', '', 'y1', ''),
  r('packaging', 'nampah', '', '', '', '', 'y1', 'y1'),
  r('snack', 'bolu gulung', '', '', '', 'y1'),
  r('snack', 'lemper', '', '', '', 'y1'),
  r('snack', 'risoles', '', '', '', ''),
];
function siapkan() {
  const g = muatGas('KataKunciBackend.js');
  g.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {} }) };
  g.sheetTabMenuGramasi_ = () => ({ getDataRange: () => ({ getValues: () => SHEET }) });
  g.frekuensiOrders_ = () => ({});
  return g;
}
const isi = (g, pr, pk) => Array.from(g.slotDefault_(pr, pk), x => (x.label || x.g) + ':' + x.v + (x.tetap ? ' [tetap]' : ''));
const nama = x => Array.from(x.list, y => y.n);

test('nasi kotak: default = y1 kolom "nasi kotak"; grup tanpa y1 di kolom itu tidak ikut', () => {
  assert.deepEqual(isi(siapkan(), 'nasi kotak', 'nasi kotak ayam'),
    ['nasi:nasi putih', 'lauk utama:ayam bakar padang', 'sambal:sambal terasi', 'packaging:kotak warna 19x19']);
});

test('prasmanan memakai kolomnya sendiri (lauk default beda, tanpa kotak)', () => {
  assert.deepEqual(isi(siapkan(), 'prasmanan', 'prasmanan ayam'),
    ['nasi:nasi putih', 'lauk utama:ayam goreng kremes', 'sambal:sambal terasi']);
});

test('pilihan bertahap per jenis paket: tahap 1 = y1+y2 kolom itu, tahap 2 = semua', () => {
  const g = siapkan();
  const k = g.kolomMenu_('nasi kotak', 'nasi kotak ayam');
  assert.equal(k, 'nasi kotak');
  assert.deepEqual(nama(g.opsiBertahap_({ g: 'sambal', p: '', k }, 1)), ['sambal terasi', 'sambal ijo']);
  assert.deepEqual(nama(g.opsiBertahap_({ g: 'lauk utama', p: 'ayam', k }, 1)), ['ayam bakar padang', 'ayam goreng kremes']);
  assert.deepEqual(nama(g.opsiBertahap_({ g: 'lauk utama', p: 'ayam', k: 'prasmanan' }, 1)), ['ayam goreng kremes', 'ayam bakar padang']);
  assert.equal(g.opsiBertahap_({ g: 'lauk utama', p: 'ayam', k }, 2).list.length, 2); // tanpa 'pilihan lain' (pemilik 29/12)
});

test('tumpeng "tumpeng B (30 porsi)" → kolom "tumpeng 30 porsi": semua y1 jadi isi tetap', () => {
  const g = siapkan();
  assert.equal(g.kolomMenu_('tumpeng', 'tumpeng B (30 porsi)'), 'tumpeng 30 porsi');
  assert.deepEqual(isi(g, 'tumpeng', 'tumpeng B (30 porsi)'),
    ['nasi:Nasi kuning [tetap]', 'lauk utama:Ayam bakar padang [tetap]', 'lauk utama:Udang goreng tepung [tetap]', 'packaging:Nampah [tetap]']);
  assert.equal(isi(g, 'tumpeng', 'tumpeng A (20 porsi)').length, 3);
});

test('snack kotak: kue hanya dari y1 kolom "snack kotak"', () => {
  assert.deepEqual(isi(siapkan(), 'snack kotak', 'kotak 2 kue + sanford 220'), ['Kue 1:bolu gulung', 'Kue 2:lemper', 'Air minum:Sanford 220']);
});

test('lauk per protein: tak ada y1/y2 protein itu di kolom jenis paket → tidak ditambahkan lauk asal-asalan', () => {
  // kolom nasi kotak: udang tidak bertanda → "nasi kotak udang" tidak dapat lauk udang/ayam dari luar kolom
  const g = siapkan();
  assert.ok(!Array.from(g.slotDefault_('nasi kotak', 'nasi kotak udang'), x => x.g).includes('lauk utama'));
});

// ── Kolom baru tab Paket (pemilik, 29/12): Template Menu, Lauk utama, Jumlah kue ──
function siapPaket(paket) {
  const g = siapkan();
  g.masterUntukBalasan_ = () => ({ paket: paket, menu: {} });
  return g;
}
test('Template Menu: paket bernama bebas memakai kolom template yang ditulis', () => {
  const g = siapPaket({ sarapan: [{ nama: 'Nasi Lemak Ayam (box)', template: 'prasmanan', lauk: 'ayam' }] });
  assert.equal(g.kolomMenu_('sarapan', 'Nasi Lemak Ayam (box)'), 'prasmanan');
  assert.deepEqual(isi(g, 'sarapan', 'Nasi Lemak Ayam (box)'), ['nasi:nasi putih', 'lauk utama:ayam goreng kremes', 'sambal:sambal terasi']);
});
test('Lauk utama dari kolom, bukan dari nama paket', () => {
  const g = siapPaket({ 'nasi kotak': [{ nama: 'Paket Hemat Spesial', template: 'nasi kotak', lauk: 'ayam, udang' }] });
  const s = Array.from(g.slotDefault_('nasi kotak', 'Paket Hemat Spesial'), x => x.g + ':' + x.p);
  assert.deepEqual(s.filter(x => x.startsWith('lauk')), ['lauk utama:ayam']); // udang tak bertanda di kolom nasi kotak → tidak ada
});
test('Jumlah kue dari kolom untuk paket snack', () => {
  const g = siapPaket({ 'snack kotak': [{ nama: 'Snack Rapat', template: 'snack kotak', jumlah_kue: 2 }] });
  assert.deepEqual(isi(g, 'snack kotak', 'Snack Rapat'), ['Kue 1:bolu gulung', 'Kue 2:lemper']);
});

// ── Tab penghubung "PaketMenu" (pemilik, 29/12): 1 paket bisa banyak pilihan isi, 1 template dipakai banyak paket ──
function siapPM(pm) {
  const g = siapkan();
  g.masterUntukBalasan_ = () => ({ paket: { sarapan: [{ nama: 'Sarapan (box)' }], pondokan: [{ nama: 'aneka pondokan' }] }, menu: {}, paket_menu: pm });
  return g;
}
const PM = [
  { paket: 'Sarapan (box)', pilihan: 'Nasi kotak', template: 'nasi kotak', lauk: 'ayam' },
  { paket: 'Sarapan (box)', pilihan: 'Prasmanan', template: 'prasmanan', lauk: 'ayam', harga: 10 },
  { paket: 'aneka pondokan', pilihan: 'Prasmanan', template: 'prasmanan', lauk: 'ayam' },
];
test('pilihanPaket_: daftar pilihan isi suatu paket', () => {
  assert.deepEqual(Array.from(siapPM(PM).pilihanPaket_('sarapan (box)'), x => x.pilihan), ['Nasi kotak', 'Prasmanan']);
  assert.equal(siapPM(PM).pilihanPaket_('nasi kotak ayam').length, 0);
});
test('slotDefault_ memakai template pilihan yang dipilih', () => {
  const g = siapPM(PM);
  assert.equal(g.kolomMenu_('sarapan', 'Sarapan (box)', 'Prasmanan'), 'prasmanan');
  assert.equal(g.kolomMenu_('sarapan', 'Sarapan (box)', 'Nasi kotak'), 'nasi kotak');
  assert.ok(Array.from(g.slotDefault_('sarapan', 'Sarapan (box)', 'Nasi kotak'), x => x.v).includes('kotak warna 19x19'));
  assert.ok(!Array.from(g.slotDefault_('sarapan', 'Sarapan (box)', 'Prasmanan'), x => x.v).includes('kotak warna 19x19'));
});
test('template yang sama dipakai paket lain (pondokan)', () => {
  assert.equal(siapPM(PM).kolomMenu_('pondokan', 'aneka pondokan', ''), 'prasmanan');
});
test('pilihan kosong & paket banyak pilihan → pilihan pertama', () => {
  assert.equal(siapPM(PM).kolomMenu_('sarapan', 'Sarapan (box)', ''), 'nasi kotak');
});

// Kolom milik paket itu sendiri (judul = nama paket, pemilik 29/12) = isi lengkap: SEMUA y1 masuk (boleh >1 per grup, minuman ikut)
test('kolom per paket: semua y1 jadi isi, lauk diberi protein masing-masing', () => {
  const g = muatGas('KataKunciBackend.js');
  const S = [['Group', 'Item', 'Bahan Dasar', 'gramasi', 'Prasmanan VIP'],
    ['lauk utama', 'ayam bakar padang', 'ayam', '', 'y1'], ['lauk utama', 'udang goreng nestum', 'udang', '', 'y1'], ['lauk utama', 'udang balado', 'udang', '', 'y2'],
    ['sayur', 'sop mutiara', '', '', 'y1'], ['sayur', 'tumis kailan', '', '', 'y1'], ['minuman', 'jus mangga', '', '', 'y1'], ['nasi', 'nasi putih', '', '', '']];
  g.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {} }) };
  g.sheetTabMenuGramasi_ = () => ({ getDataRange: () => ({ getValues: () => S }) });
  g.frekuensiOrders_ = () => ({});
  g.masterUntukBalasan_ = () => ({ paket: {}, menu: {}, paket_menu: [] });
  const s = Array.from(g.slotDefault_('prasmanan', 'Prasmanan VIP'), x => x.g + ':' + x.v + (x.p ? '(' + x.p + ')' : ''));
  assert.deepEqual(s, ['lauk utama:ayam bakar padang(ayam)', 'lauk utama:udang goreng nestum(udang)', 'sayur:sop mutiara', 'sayur:tumis kailan', 'minuman:jus mangga']);
});

test('jenis paket tanpa kolom → kolomMenu_ kosong (perilaku lama)', () => {
  assert.equal(siapkan().kolomMenu_('aqiqah', 'aqiqah kotak'), '');
});
