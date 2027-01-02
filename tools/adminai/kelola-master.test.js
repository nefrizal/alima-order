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
      setValue: x => { d[r - 1][c - 1] = x; },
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

// ── Mode TRANSPOSE (pemilik, 2/1): kolom B tab Paket = TRANSPOSE(judul kolom tab Menu mulai kolom C) ──
function siapTranspose() {
  const g = muatGas('KelolaMasterBackend.js');
  // Menu: A=Group, B=Item, C.. = kolom per paket (urutan = baris Paket 2..)
  const M = [['Group', 'Item', 'nasi kotak ayam', 'nasi kotak ikan', 'prasmanan a'], ['lauk utama', 'Ayam bakar', 'y1', '', 'y1']];
  const P = [JUDUL_P, ['nasi kotak', null, 'catering', 27, 50, '', 60, '', 20, 12], ['nasi kotak', null, 'catering', 28, 50, '', 60, '', 20, 12], ['prasmanan', null, 'catering', 34, '', 50, '', 200, 25, 24]];
  const ketik = {}; // isian manual di kolom B (menghalangi rumus)
  let rumus = "=TRANSPOSE(Menu!C1:E1)";
  const spill = () => { const a = (rumus.match(/!([A-Z]+)1:([A-Z]+)1/) || []); const c0 = a[1].charCodeAt(0) - 64, c1 = a[2].charCodeAt(0) - 64;
    const nama = M[0].slice(c0 - 1, c1); const hal = Object.keys(ketik).some(r => Number(r) - 2 < nama.length);
    return P.map((row, i) => i === 0 ? row : Object.assign(row.slice(), { 1: hal ? (i === 1 ? '#REF!' : (ketik[i + 1] || '')) : (nama[i - 1] ?? (ketik[i + 1] || '')) })); };
  const lebar = () => JUDUL_P.length;
  const paket = {
    getDataRange: () => ({ getValues: () => spill() }), getLastRow: () => P.length, getLastColumn: lebar,
    getRange: (r, c, n = 1, m = 1) => ({
      getValues: () => spill().slice(r - 1, r - 1 + n).map(x => x.slice(c - 1, c - 1 + m)),
      getFormula: () => (r === 2 && c === 2 ? rumus : ''), getFormulas: () => Array.from({ length: n }, (_, k) => [r + k === 2 && c === 2 ? rumus : '']),
      getDisplayValue: () => String(spill()[r - 1][c - 1]),
      setFormula: f => { rumus = f; },
      setValue: x => { if (c === 2) ketik[r] = x; else P[r - 1][c - 1] = x; },
      setValues: vs => vs.forEach((row, k) => row.forEach((x, j) => { if (c + j === 2) ketik[r + k] = x; else P[r - 1 + k][c - 1 + j] = x; })),
      clearContent: () => { delete ketik[r]; },
    }),
    insertRowBefore: r => P.splice(r - 1, 0, new Array(lebar()).fill('')), deleteRow: r => P.splice(r - 1, 1),
  };
  const geserRumus = (kol, d) => { rumus = rumus.replace(/!([A-Z]+)1:([A-Z]+)1/, (a, x, y) => { const X = x.charCodeAt(0) - 64, Y = y.charCodeAt(0) - 64; return '!' + x + '1:' + String.fromCharCode(64 + (kol <= Y ? Y + d : Y)) + '1'; }); };
  const menu = {
    getLastColumn: () => M[0].length,
    getRange: (r, c) => ({ getValue: () => M[r - 1][c - 1], setValue: x => { M[r - 1][c - 1] = x; } }),
    insertColumnBefore: c => { M.forEach(row => row.splice(c - 1, 0, '')); geserRumus(c, 1); },
    insertColumnAfter: c => { M.forEach(row => row.splice(c, 0, '')); },
    deleteColumn: c => { M.forEach(row => row.splice(c - 1, 1)); geserRumus(c, -1); },
  };
  g.SS_ID = 'X'; g.SHEET_PKT = 'Paket';
  g.SpreadsheetApp = { openById: () => ({ getSheetByName: n => n === 'Paket' ? paket : n === 'Log Kelola Master' ? { appendRow() {} } : null }) };
  g.sheetTabMenuGramasi_ = () => menu;
  g.verifyAuth_ = () => ({ ok: true, role: 'admin', nama: 'A' }); g.bolehTab_ = () => true;
  g.okObj = o => Object.assign({ success: true }, o); g.failObj = m => ({ success: false, message: m });
  g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  g.CacheService = { getScriptCache: () => ({ removeAll() {} }) };
  g.Utilities = { formatDate: () => '' };
  return { g, M, P, ketik, spill, get rumus() { return rumus; } };
}
test('transpose: tambah paket → kolom baru di tab Menu (posisi benar), kolom B tidak ditulis, nama tampil dari rumus', () => {
  const s = siapTranspose();
  const r = s.g.simpanBarisMasterPost_({ id_token: 't', tab: 'paket', r: 0, v: ['nasi kotak', 'Ramadhan', 'catering', '32', '50', '', '60', '', '20', '48'] });
  assert.equal(r.success, true, r.message);
  assert.deepEqual([...s.M[0]], ['Group', 'Item', 'nasi kotak ayam', 'nasi kotak ikan', 'Ramadhan', 'prasmanan a']);
  assert.equal(Object.keys(s.ketik).length, 0, 'kolom B tidak diketik');
  assert.deepEqual(s.spill().slice(1).map(x => x[1]), ['nasi kotak ayam', 'nasi kotak ikan', 'Ramadhan', 'prasmanan a']);
  assert.equal(s.spill()[3][3], 32); assert.equal(s.spill()[4][3], 34, 'baris prasmanan tetap sejajar');
});
test('transpose: ganti nama → judul kolom Menu berubah; hapus → baris & kolom Menu hilang', () => {
  const s = siapTranspose();
  const lama = s.spill()[2].slice(), v = lama.slice(); v[1] = 'nasi kotak ikan fillet';
  assert.equal(s.g.simpanBarisMasterPost_({ id_token: 't', tab: 'paket', r: 3, v, lama }).success, true);
  assert.equal(s.M[0][3], 'nasi kotak ikan fillet');
  const lama2 = s.spill()[2].slice();
  assert.equal(s.g.simpanBarisMasterPost_({ id_token: 't', tab: 'paket', r: 3, lama: lama2, hapus: true }).success, true);
  assert.deepEqual(s.spill().slice(1).map(x => x[1]), ['nasi kotak ayam', 'prasmanan a']);
  assert.deepEqual([...s.M[0]], ['Group', 'Item', 'nasi kotak ayam', 'prasmanan a']);
});
test('transpose: perbaikan — nama diketik manual di B (rumus terhalang #REF!) → jadi kolom Menu, rumus pulih', () => {
  const s = siapTranspose();
  s.P.splice(3, 0, ['nasi kotak', '', 'catering', 32, 50, '', 60, '', 20, 48]); s.ketik[4] = 'Ramadhan'; // sisip baris 4 + ketik di B4
  assert.equal(s.spill()[1][1], '#REF!');
  const h = s.g.kmPerbaikiSpill_();
  assert.equal(h.ok, true); assert.match(h.diperbaiki[0], /baris 4 "Ramadhan" → kolom E tab Menu/);
  assert.deepEqual(s.spill().slice(1).map(x => x[1]), ['nasi kotak ayam', 'nasi kotak ikan', 'Ramadhan', 'prasmanan a']);
});

// ── Status publish / setting (pemilik, 2/1) ──
test('kolom Status = dropdown; selain publish/setting ditolak', () => {
  const { g } = siapkan();
  const J = JUDUL_P.concat(['Status']);
  assert.equal(g.kmJenisKolom_('paket', J)[10], 'status');
  assert.match(g.kmValidasi_('paket', J, ['nasi kotak', 'x', 'catering', 27, '', '', '', '', 20, 24, 'draft']), /Status harus dipilih/);
  assert.equal(g.kmValidasi_('paket', J, ['nasi kotak', 'x', 'catering', 27, '', '', '', '', 20, 24, 'setting']), '');
});
test('bot: paket "setting" disembunyikan dari customer, tampil untuk nomor uji', () => {
  const g = muatGas('KataKunciBackend.js');
  const cache = {};
  g.CacheService = { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; } }) };
  g.getMasterData = () => ({ paket: { 'nasi kotak': [{ nama: 'nasi kotak ayam', status: 'publish' }, { nama: 'nasi kotak ramadhan', status: 'setting' }], 'uji': [{ nama: 'x', status: 'setting' }] } });
  g.KK_LIHAT_SETTING_ = false;
  let m = g.masterUntukBalasan_();
  assert.deepEqual(m.paket['nasi kotak'].map(x => x.nama), ['nasi kotak ayam']);
  assert.equal(m.paket['uji'], undefined, 'produk yang semua paketnya setting tidak muncul');
  g.KK_LIHAT_SETTING_ = true;
  m = g.masterUntukBalasan_();
  assert.equal(m.paket['nasi kotak'].length, 2);
});

test('isi menu per paket (pop up tab Paket): y1 & y2 per kolom paket dari tab Menu', () => {
  const { g } = siapkan();
  const isi = g.kmIsiMenuPerPaket_();
  assert.deepEqual(JSON.parse(JSON.stringify(isi['nasi kotak'])), { y1: [['lauk utama', 'Ayam bakar']], y2: [['sayur', 'Capcay']] });
  assert.deepEqual(JSON.parse(JSON.stringify(isi['prasmanan'])), { y1: [['sayur', 'Capcay']], y2: [] });
  assert.equal(isi['3 besar'], undefined);
});

test('setMenuPaket (pop up tab Paket): ganti tanda item di kolom paket; nilai salah / item tak ada ditolak', () => {
  const { g, menu } = siapkan();
  const r = g.setMenuPaketPost_({ id_token: 't', paket: 'nasi kotak', group: 'lauk utama', item: 'Ayam bakar', nilai: 'y2' });
  assert.equal(r.success, true); assert.equal(menu.d[1][4], 'y2');
  assert.equal(g.setMenuPaketPost_({ id_token: 't', paket: 'nasi kotak', group: 'sayur', item: 'Capcay', nilai: '' }).success, true);
  assert.equal(menu.d[2][4], '');
  assert.match(g.setMenuPaketPost_({ id_token: 't', paket: 'nasi kotak', group: 'sayur', item: 'Capcay', nilai: 'y3' }).message, /hanya y1, y2/);
  assert.match(g.setMenuPaketPost_({ id_token: 't', paket: 'nasi kotak', group: 'sayur', item: 'Sop', nilai: 'y1' }).message, /tidak ditemukan/);
  assert.match(g.setMenuPaketPost_({ id_token: 't', paket: 'tidak ada', group: 'sayur', item: 'Capcay', nilai: 'y1' }).message, /tidak ada di tab Menu/);
});

test('semua item tab Menu (pilihan Tambah item di pop up)', () => {
  const { g } = siapkan();
  assert.deepEqual(JSON.parse(JSON.stringify(g.kmSemuaItemMenu_())), [['lauk utama', 'Ayam bakar'], ['sayur', 'Capcay']]);
});
