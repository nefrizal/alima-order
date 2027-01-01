// Kelola Paket & Menu dari aplikasi (pemilik, 2/1/2027): baca, tambah, ubah, hapus + validasi, bentrok, akses.
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

// Sheet tiruan (baris 1 = judul) dengan API Apps Script yang dipakai
function sheetTiruan(data) {
  const d = data.map(r => r.slice());
  return {
    d,
    getDataRange: () => ({ getValues: () => d.map(r => r.slice()) }),
    getLastRow: () => d.length, getLastColumn: () => d[0].length,
    getRange: (r, c, n, m) => ({
      getValues: () => d.slice(r - 1, r - 1 + n).map(x => x.slice(c - 1, c - 1 + m)),
      setValues: vs => vs.forEach((row, k) => { while (d.length < r + k) d.push(new Array(d[0].length).fill('')); row.forEach((x, j) => { d[r - 1 + k][c - 1 + j] = x; }); }),
    }),
    insertRowAfter: r => d.splice(r, 0, new Array(d[0].length).fill('')),
    deleteRow: r => d.splice(r - 1, 1),
  };
}
const JUDUL_P = ['Produk', 'Paket', 'Bidang', 'Harga', 'Free Delivery Charge Min. Qty', 'Free Service Charge Min. Qty', 'Delivery Charge IDR', 'Service Charge IDR', 'Minimum Order Qty', 'Batas Waktu Order'];
const JUDUL_M = ['Group', 'Item', 'Bahan dasar', '3 besar', 'nasi kotak', 'prasmanan'];
function siapkan(role) {
  const g = muatGas('KelolaMasterBackend.js');
  const paket = sheetTiruan([JUDUL_P, ['nasi kotak', 'nasi kotak ayam', 'catering', 27, 50, '', 60, '', 20, 12], ['nasi kotak', 'nasi kotak ikan', 'catering', 28, 50, '', 60, '', 20, 12], ['prasmanan', 'prasmanan a', 'catering', 34, '', 50, '', 200, 25, 24]]);
  const menu = sheetTiruan([JUDUL_M, ['lauk utama', 'Ayam bakar', 'ayam', 'y1', 'y1', ''], ['sayur', 'Capcay', '', '', 'y2', 'y1']]);
  const cache = [], log = [];
  g.SS_ID = 'X'; g.SHEET_PKT = 'Paket';
  g.SpreadsheetApp = { openById: () => ({ getSheetByName: n => n === 'Paket' ? paket : n === 'Log Kelola Master' ? { appendRow: r => log.push(r) } : null }) };
  g.sheetTabMenuGramasi_ = () => menu;
  g.verifyAuth_ = () => ({ ok: true, role: role || 'sales', nama: 'Aisyah' });
  g.bolehTab_ = (r, k) => r === 'admin' || (r === 'sales' && /^kelola_/.test(k));
  g.okObj = o => Object.assign({ success: true }, o); g.failObj = m => ({ success: false, message: m });
  g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  g.CacheService = { getScriptCache: () => ({ removeAll: ks => cache.push(...ks) }) };
  g.Utilities = { formatDate: () => '' };
  return { g, paket, menu, cache, log };
}
const simpan = (g, o) => g.simpanBarisMasterPost_(Object.assign({ id_token: 't' }, o));

test('getTabMaster: judul, baris (nomor baris sheet), jenis kolom; role tanpa akses ditolak', () => {
  const { g } = siapkan();
  const j = g.getTabMasterObj({ tab: 'paket' }, { role: 'sales' });
  assert.equal(j.success, true); assert.equal(j.baris.length, 3); assert.equal(j.baris[0].r, 2);
  assert.equal(j.jenis[3], 'angka'); assert.equal(j.jenis[0], 'teks');
  const m = g.getTabMasterObj({ tab: 'menu' }, { role: 'sales' });
  assert.deepEqual([...m.jenis], ['teks', 'teks', 'teks', 'y', 'y', 'y']);
  assert.equal(g.getTabMasterObj({ tab: 'paket' }, { role: 'dapur' }).success, false);
});

test('ubah baris paket → sheet berubah, cache bot dibuang, tercatat di log', () => {
  const { g, paket, cache, log } = siapkan();
  const lama = paket.d[1].slice(), v = lama.slice(); v[3] = '29';
  const r = simpan(g, { tab: 'paket', r: 2, v, lama });
  assert.equal(r.success, true);
  assert.equal(paket.d[1][3], 29);
  assert.ok(cache.includes('kk_master4'));
  assert.deepEqual([...log[0].slice(1)], ['Paket', 'ubah', 'nasi kotak ayam', 'Aisyah']);
});

test('tambah paket → disisipkan setelah baris terakhir produk yang sama', () => {
  const { g, paket } = siapkan();
  const r = simpan(g, { tab: 'paket', r: 0, v: ['nasi kotak', 'nasi kotak daging', 'catering', '28.5', '50', '', '60', '', '20', '12'] });
  assert.equal(r.success, true); assert.equal(r.r, 4);
  assert.equal(paket.d[3][1], 'nasi kotak daging'); assert.equal(paket.d[4][1], 'prasmanan a');
});

test('hapus baris → baris hilang', () => {
  const { g, paket } = siapkan();
  const r = simpan(g, { tab: 'paket', r: 3, lama: paket.d[2].slice(), hapus: true });
  assert.equal(r.success, true); assert.equal(paket.d.length, 3);
  assert.equal(paket.d.some(x => x[1] === 'nasi kotak ikan'), false);
});

test('bentrok: baris sudah diubah orang lain → ditolak, sheet tidak berubah', () => {
  const { g, paket } = siapkan();
  const lama = paket.d[1].slice(); paket.d[1][3] = 30; // diubah di Google Sheet setelah dibuka
  const v = lama.slice(); v[3] = '29';
  const r = simpan(g, { tab: 'paket', r: 2, v, lama });
  assert.equal(r.success, false); assert.equal(r.bentrok, true); assert.equal(paket.d[1][3], 30);
});

test('validasi paket: nama/harga wajib, angka, tanpa #, tanpa nama ganda', () => {
  const { g } = siapkan();
  const dasar = ['nasi kotak', 'baru', 'catering', '27', '', '', '', '', '20', '12'];
  const coba = ubah => { const v = dasar.slice(); Object.assign(v, ubah); return simpan(g, { tab: 'paket', r: 0, v }).message; };
  assert.match(coba({ 1: '' }), /Nama paket wajib/);
  assert.match(coba({ 3: '' }), /Harga wajib/);
  assert.match(coba({ 8: 'dua' }), /Minimum Order Qty" harus angka/);
  assert.match(coba({ 1: '#REF!' }), /tidak boleh diawali tanda #/);
  assert.match(coba({ 1: 'Nasi Kotak Ayam' }), /Sudah ada "Nasi Kotak Ayam" di produk "nasi kotak" \(baris 2\)/);
});

test('menu: tambah item + y1/y2; nilai selain y1/y2 ditolak; group/item wajib', () => {
  const { g, menu } = siapkan();
  assert.equal(simpan(g, { tab: 'menu', r: 0, v: ['lauk utama', 'Ayam goreng', 'ayam', 'y2', 'y1', ''] }).success, true);
  assert.equal(menu.d[2][1], 'Ayam goreng');
  assert.match(simpan(g, { tab: 'menu', r: 0, v: ['sayur', 'Sop', '', 'ya banget', '', ''] }).message, /hanya boleh y1, y2, atau kosong/);
  assert.match(simpan(g, { tab: 'menu', r: 0, v: ['sayur', '', '', '', '', ''] }).message, /Nama item wajib/);
});

test('role tanpa akses kelola → simpan ditolak', () => {
  const { g } = siapkan('dapur');
  assert.match(simpan(g, { tab: 'paket', r: 0, v: ['a', 'b', '', '1'] }).message, /Tidak punya akses/);
});

test('menu: Harga Modal / Harga Jual / gramasi = angka (bukan y1/y2); kolom per paket = y', () => {
  const { g } = siapkan();
  const j = [...g.kmJenisKolom_('menu', ['Group', 'Item', 'Bahan Dasar', 'Harga Modal', 'Bidang', 'Petugas', 'Harga Jual', 'gramasi', 'nasi kotak ayam', '3 besar'])];
  assert.deepEqual(j, ['teks', 'teks', 'teks', 'angka', 'teks', 'teks', 'angka', 'angka', 'y', 'y']);
});
