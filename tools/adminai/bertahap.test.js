// Pilihan menu bertahap dari kolom "default" tab Menu: y1 (rekomendasi) → y1+y2 → semua. Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

const SHEET = [
  ['Group', 'Item', 'Bahan Dasar', 'default'],
  ['nasi', 'Nasi putih', '', 'y1'],
  ['nasi', 'Nasi kuning', '', ''],
  ['lauk utama', 'Ayam bakar padang', 'ayam', 'y1'],
  ['lauk utama', 'Ayam goreng kalasan', 'ayam', 'y1'],
  ['lauk utama', 'Ayam rendang', 'ayam', 'y2'],
  ['lauk utama', 'Ayam kremes', 'ayam', ''],
  ['lauk utama', 'Ikan fillet asam manis', 'ikan', 'y1'],
  ['lauk utama', 'Ikan balado', 'ikan', ''],
  ['sambal', 'Sambal terasi', '', 'y1'],
  ['sambal', 'Sambal ijo', '', 'y1'],
  ['sambal', 'Sambal merah', '', 'y2'],
  ['sambal', 'Sambal matah', '', ''],
  ['buah', 'Jeruk', '', 'y'],          // tanda lama "y" = y1
  ['buah', 'Semangka', '', ''],
];
function siapkan(sheet) {
  const g = muatGas('KataKunciBackend.js');
  g.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {} }) };
  g.sheetTabMenuGramasi_ = () => ({ getDataRange: () => ({ getValues: () => sheet || SHEET }) });
  g.frekuensiOrders_ = () => ({});
  return g;
}
const nama = r => Array.from(r.list, x => x.n); // array dari konteks vm → array Node

test('slotDefault_: tiap grup 1 default = y1 pertama; lauk utama = y1 pertama per protein', () => {
  const s = siapkan().slotDefault_('nasi kotak', 'nasi kotak ayam + ikan fillet');
  const lihat = Array.from(s, x => x.g + ':' + x.v);
  assert.deepEqual(lihat, ['nasi:Nasi putih', 'lauk utama:Ayam bakar padang', 'lauk utama:Ikan fillet asam manis', 'sambal:Sambal terasi', 'buah:Jeruk']);
});

test('opsiBertahap_ tampilan pertama = y1 + y2 (y1 di atas), ada pilihan lain', () => {
  const r = siapkan().opsiBertahap_({ g: 'sambal', p: '' }, 1);
  assert.deepEqual(nama(r), ['Sambal terasi', 'Sambal ijo', 'Sambal merah']);
  assert.equal(r.tahap, 1); assert.equal(r.adaLagi, true);
});

test('opsiBertahap_ "0" (tahap 2) = semua (urut y1, y2, lalu urutan sheet)', () => {
  const r = siapkan().opsiBertahap_({ g: 'sambal', p: '' }, 2);
  assert.deepEqual(nama(r), ['Sambal terasi', 'Sambal ijo', 'Sambal merah', 'Sambal matah']);
  assert.equal(r.adaLagi, false);
});

test('opsiBertahap_ lauk utama difilter per protein', () => {
  const g = siapkan();
  assert.deepEqual(nama(g.opsiBertahap_({ g: 'lauk utama', p: 'ayam' }, 1)), ['Ayam bakar padang', 'Ayam goreng kalasan', 'Ayam rendang']);
  assert.deepEqual(nama(g.opsiBertahap_({ g: 'lauk utama', p: 'ayam' }, 2)), ['Ayam bakar padang', 'Ayam goreng kalasan', 'Ayam rendang', 'Ayam kremes']);
});

test('opsiBertahap_: grup tanpa y1/y2 → langsung semua', () => {
  const r = siapkan([['Group', 'Item', 'Bahan Dasar', '3 besar'], ['buah', 'Jeruk', '', ''], ['buah', 'Semangka', '', '']]).opsiBertahap_({ g: 'buah', p: '' }, 1);
  assert.deepEqual(nama(r), ['Jeruk', 'Semangka']);
  assert.equal(r.tahap, 2); assert.equal(r.adaLagi, false);
});

test('opsiBertahap_: pilihan sekarang (bukan dari tab Menu) tetap tampil di atas', () => {
  const r = siapkan().opsiBertahap_({ g: 'sambal', p: '', v: 'Sambal bawang' }, 1);
  assert.deepEqual(nama(r), ['Sambal bawang', 'Sambal terasi', 'Sambal ijo', 'Sambal merah']);
});

test('tanda "ya" / "Y" / "y1 " juga dibaca sebagai y1; "Y2" sebagai y2', () => {
  const g = siapkan([
    ['Group', 'Item', 'Bahan Dasar', 'default'],
    ['packaging', 'Kotak warna 19x19', '', 'ya'], ['packaging', 'Kotak putih', '', 'Y2'],
    ['sambal', 'Sambal terasi', '', ' y1 '], ['sambal', 'Sambal ijo', '', 'Y'],
  ]);
  assert.deepEqual(Array.from(g.slotDefault_('nasi kotak', 'nasi kotak ayam'), x => x.g + ':' + x.v), ['sambal:Sambal terasi', 'packaging:Kotak warna 19x19']);
  assert.deepEqual(nama(g.opsiBertahap_({ g: 'packaging', p: '' }, 2)), ['Kotak warna 19x19', 'Kotak putih']);
  assert.deepEqual(nama(g.opsiBertahap_({ g: 'sambal', p: '' }, 1)), ['Sambal terasi', 'Sambal ijo']);
});

// Sheet sebenarnya: tahapan di kolom H "3 besar" (y1/y2), default paket di kolom J "default" (y/ya)
const SHEET_H = [
  ['Group', 'Item', 'Bahan Dasar', 'Harga', 'Bidang', 'Petugas', 'Harga Jual', '3 besar', 'gramasi', 'default'],
  ['sambal', 'Sambal terasi', '', '', '', '', '', '', '', 'y'],
  ['sambal', 'Sambal ijo', '', '', '', '', '', 'y1', '', ''],
  ['sambal', 'Sambal merah', '', '', '', '', '', 'y2', '', ''],
  ['sambal', 'Sambal matah', '', '', '', '', '', '', '', ''],
  ['lauk utama', 'Ayam goreng kalasan', 'ayam', '', '', '', '', 'y1', '', ''],
  ['lauk utama', 'Ayam bakar padang', 'ayam', '', '', '', '', '', '', 'y'],
  ['lauk utama', 'Ayam rendang', 'ayam', '', '', '', '', 'y2', '', ''],
  ['packaging', 'Kotak warna 19x19', '', '', '', '', '', '', '', 'ya'],
];

test('hanya kolom H "3 besar": y1 = tahap 1 & y1 pertama = default paket; kolom J diabaikan', () => {
  const g = siapkan(SHEET_H);
  assert.deepEqual(Array.from(g.slotDefault_('nasi kotak', 'nasi kotak ayam'), x => x.g + ':' + x.v),
    ['lauk utama:Ayam goreng kalasan', 'sambal:Sambal ijo']);       // packaging hanya "ya" di J → bukan default
  assert.deepEqual(nama(g.opsiBertahap_({ g: 'sambal', p: '' }, 1)), ['Sambal ijo', 'Sambal merah']);
  assert.deepEqual(nama(g.opsiBertahap_({ g: 'sambal', p: '' }, 2)), ['Sambal ijo', 'Sambal merah', 'Sambal terasi', 'Sambal matah']);
  assert.deepEqual(nama(g.opsiBertahap_({ g: 'lauk utama', p: 'ayam' }, 1)), ['Ayam goreng kalasan', 'Ayam rendang']);
});

test('puding & minuman tidak pernah jadi default paket otomatis, tapi tetap bertahap', () => {
  const g = siapkan([
    ['Group', 'Item', 'Bahan Dasar', '3 besar', 'default'],
    ['nasi', 'Nasi putih', '', 'y1', ''],
    ['puding', 'Puding Coklat', '', 'y1', ''], ['puding', 'Puding strawberi', '', 'y2', ''],
    ['minuman', 'Jus mangga', '', 'y1', ''],
  ]);
  assert.deepEqual(Array.from(g.slotDefault_('nasi kotak', 'nasi kotak ayam'), x => x.g + ':' + x.v), ['nasi:Nasi putih']);
  assert.deepEqual(nama(g.opsiBertahap_({ g: 'puding', p: '' }, 1)), ['Puding Coklat', 'Puding strawberi']);
});

test('grup snack hanya default untuk paket Snack / Snack Nampah / Coffee Break, bukan Nasi Kotak', () => {
  const g = siapkan([
    ['Group', 'Item', 'Bahan Dasar', '3 besar', 'default'],
    ['nasi', 'Nasi putih', '', 'y1', ''],
    ['snack', 'Bolu gulung', '', 'y1', ''],
  ]);
  const isi = (pr, pk) => Array.from(g.slotDefault_(pr, pk), x => x.g + ':' + x.v);
  assert.deepEqual(isi('nasi kotak', 'nasi kotak ayam'), ['nasi:Nasi putih']);
  assert.deepEqual(isi('prasmanan', 'prasmanan ayam'), ['nasi:Nasi putih']);
  assert.ok(isi('snack', 'mika 1 kue').includes('snack:Bolu gulung'));
  assert.ok(isi('coffee break', 'coffee break 2 snack').includes('snack:Bolu gulung'));
  assert.ok(!isi('nasi kotak', 'nasi kotak ayam').some(x => x.startsWith('snack')));
});

// Paket snack: isi default dari nama paket (N kue + minuman setelah "+"); grup makan lain tidak ikut
const SHEET_SNACK = [
  ['Group', 'Item', 'Bahan Dasar', '3 besar', 'default'],
  ['nasi', 'Nasi putih', '', 'y1', ''], ['sayur', 'Buncis', '', 'y1', ''],
  ['snack', 'sanford 220', '', 'y1', ''], ['snack', 'Bolu gulung', '', 'y1', ''], ['snack', 'Epok epok', '', 'y1', ''],
  ['snack', 'Lemper', '', 'y2', ''], ['snack', 'Risoles', '', '', ''],
];
const isiSnack = (pr, pk) => Array.from(siapkan(SHEET_SNACK).slotDefault_(pr, pk), x => (x.label || x.g) + ':' + x.v);

test('snack "kotak 3 kue + sanford 220" → Kue 1..3 (y1 dulu, lalu y2) + Air minum; tanpa nasi/sayur', () => {
  assert.deepEqual(isiSnack('snack', 'kotak 3 kue + sanford 220'), ['Kue 1:Bolu gulung', 'Kue 2:Epok epok', 'Kue 3:Lemper', 'Air minum:Sanford 220']);
});
test('snack "kotak 2 kue + teh kotak 200" → minuman dari nama paket', () => {
  assert.deepEqual(isiSnack('snack', 'kotak 2 kue + teh kotak 200'), ['Kue 1:Bolu gulung', 'Kue 2:Epok epok', 'Air minum:Teh kotak 200']);
});
test('snack "mika 1 kue" → satu "Kue", tanpa minuman; coffee break "3 snack" → 3 kue', () => {
  assert.deepEqual(isiSnack('snack', 'mika 1 kue'), ['Kue:Bolu gulung']);
  assert.deepEqual(isiSnack('coffee break', 'coffee break 3 snack'), ['Kue 1:Bolu gulung', 'Kue 2:Epok epok', 'Kue 3:Lemper']);
});
test('snack nampah 125 kue / soga isi 15 → tanpa rincian item', () => {
  assert.deepEqual(isiSnack('snack nampah', 'nampah 125 kue'), []);
  assert.deepEqual(isiSnack('snack', 'soga isi 15 snack'), []);
});

// Tumpeng: isi tetap dari grup "tumpeng x (.. porsi)" tab Menu. Pasangan (pemilik, 24/12):
// Tumpeng Paket 20 Porsi → tumpeng a; tumpeng A → b; B → c; C → d; D → e
const SHEET_TUMPENG = [
  ['Group', 'Item', 'Bahan Dasar', '3 besar'],
  ['nasi', 'Nasi putih', '', 'y1'],
  ['tumpeng a (20 porsi)', 'Nasi Kuning 20 porsi', '', ''], ['tumpeng a (20 porsi)', 'nampah', '', ''],
  ['tumpeng b (30 porsi)', 'Nasi Kuning 30 porsi', '', ''], ['tumpeng b (30 porsi)', 'Ayam Bakar 10 porsi', '', ''],
  ['tumpeng e (30 porsi)', 'Udang Celup Tepung 30 porsi', '', ''],
];
const isiTumpeng = pk => Array.from(siapkan(SHEET_TUMPENG).slotDefault_('tumpeng', pk), x => x.v + (x.tetap ? ' [tetap]' : ''));
test('tumpeng: paket → isi grup tab Menu sesuai pasangan, item tetap, tanpa nasi/sayur default', () => {
  assert.deepEqual(isiTumpeng('Tumpeng Paket 20 Porsi'), ['Nasi Kuning 20 porsi [tetap]', 'Nampah [tetap]']);
  assert.deepEqual(isiTumpeng('tumpeng A'), ['Nasi Kuning 30 porsi [tetap]', 'Ayam Bakar 10 porsi [tetap]']);
  assert.deepEqual(isiTumpeng('tumpeng D'), ['Udang Celup Tepung 30 porsi [tetap]']);
});

// Grup tab Menu yang namanya sama persis dengan nama paket → isi paket tetap (aqiqah)
const SHEET_AQIQAH = [
  ['Group', 'Item', 'Bahan Dasar', '3 besar'],
  ['nasi', 'Nasi putih', '', 'y1'],
  ['aqiqah kotak - kambing betina 30kg', 'Rincian Per Kotak:', '', ''],
  ['aqiqah kotak - kambing betina 30kg', 'Nasi Putih', '', ''], ['aqiqah kotak - kambing betina 30kg', 'Gulai Kambing', '', ''],
  ['aqiqah prasmanan - kambing jantan 20kg', '200 Tusuk Sate', '', ''],
];
test('aqiqah: grup bernama sama dengan paket → isi tetap; baris judul ":" dibuang', () => {
  const g = siapkan(SHEET_AQIQAH);
  assert.deepEqual(Array.from(g.slotDefault_('aqiqah', 'Aqiqah kotak - kambing betina 30kg'), x => x.v + (x.tetap ? ' [tetap]' : '')), ['Nasi Putih [tetap]', 'Gulai Kambing [tetap]']);
  assert.deepEqual(Array.from(g.slotDefault_('aqiqah', 'Aqiqah prasmanan - kambing jantan 20kg'), x => x.v), ['200 Tusuk Sate']);
});
