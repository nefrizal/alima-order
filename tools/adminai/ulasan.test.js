// Permintaan ulasan Google Maps: 1 hari setelah tanggal kirim, jam 10:00, ke pemesan; maks 1x/90 hari per nomor; mode uji.
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

const H = ['No Order', 'Customer ID', 'Nama Sales', 'Paket', 'Tanggal kirim', 'no. HP Penerima', 'Status'];
function lembar(rows) {
  const data = rows.map(r => r.slice());
  return {
    data,
    getLastRow: () => data.length,
    getDataRange: () => ({ getValues: () => data.map(r => r.slice()) }),
    getRange: (r, c, n, m) => ({ getValues: () => data.slice(r - 1, r - 1 + n).map(x => x.slice(c - 1, c - 1 + m)), setFontWeight() { return this; } }),
    appendRow: row => data.push(row.slice()),
    setFrozenRows() {},
  };
}
function siapkan(opsi) {
  const o = opsi || {};
  const g = muatGas('UlasanBackend.js');
  const kirim = [], p = Object.assign({}, o.props || {});
  const orders = lembar([H].concat(o.orders || []));
  const pel = lembar([['ID', 'Nama Sales', 'Gender', 'Nama', 'Nama Instansi/P', 'no. HP']].concat(o.pelanggan || []));
  const log = lembar(o.log || []);
  g.SS_ID = 'x'; g.SHEET_ORD = 'Orders'; g.SHEET_CUST = 'Pelanggan';
  g.SpreadsheetApp = { openById: () => ({
    getSheetByName: n => (n === 'Orders' ? orders : n === 'Pelanggan' ? pel : n === 'Ulasan_Log' && log.data.length ? log : null),
    insertSheet: () => log }) };
  g.normalizePhone = s => { let x = String(s || '').replace(/\D/g, ''); if (x.startsWith('0')) x = '62' + x.slice(1); return x; };
  g.normalizeTgl_ = v => String(v);
  g.sebutanDariGender_ = v => (/^b/i.test(String(v)) ? 'Bapak' : /^i/i.test(String(v)) ? 'Ibu' : 'Kak');
  g.AUTO_REPLY_NOMOR_UJI = ['085272739729'];
  g.tokenUntukDevice_ = () => 'TOKBOT';
  g.kirimFonnteDenganToken_ = (t, pl) => { kirim.push([t, pl.target, pl.message]); return { status: true }; };
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null) }) };
  const data = {};
  g.dpData_ = () => ({ getProperty: k => (k in data ? data[k] : null), setProperty: (k, v) => { data[k] = String(v); }, deleteProperty: k => { delete data[k]; } });
  const kry = lembar([['Email', 'Nama', 'Role', 'Aktif', 'No HP']].concat(o.karyawan || []));
  const sp0 = g.SpreadsheetApp.openById();
  g.SpreadsheetApp = { openById: () => ({ getSheetByName: n => (n === 'Karyawan' ? kry : sp0.getSheetByName(n)), insertSheet: () => log }) };
  g.SHEET_KARYAWAN = 'Karyawan';
  g.ambilMatriksAksesTab_ = () => o.matriks || { admin: ['ulasan_setuju'], finance: ['ulasan_setuju'], sales: ['ulasan_setuju'], dapur: [] };
  g.Utilities = { formatDate: d => new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10) };
  return { g, kirim, log, p, data };
}
const ORD = (no, cust, tgl, st) => [no, cust, '', 'nasi kotak', tgl, '0811', st || 'Baru'];

test('mode uji: nomor uji dikirimi pesan + link; pelanggan lain hanya dicatat', () => {
  const { g, kirim, log } = siapkan({
    orders: [ORD('101', '6285272739729', '2026-12-24'), ORD('102', 'C-AB12', '2026-12-24'), ORD('103', '6281100001111', '2026-12-23')],
    pelanggan: [['6285272739729', '', 'Bp', 'nefrizal', '', '6285272739729'], ['C-AB12', '', 'Ibu', 'Maria', '', '081234']],
  });
  const r = g.ulasanProses_('2026-12-24', { modeUji: true });
  assert.equal(kirim.length, 1);
  assert.equal(kirim[0][0], 'TOKBOT');
  assert.equal(kirim[0][1], '6285272739729');
  assert.match(kirim[0][2], /^Halo Bapak Nefrizal, terima kasih sudah memesan di KSM Catering/);
  assert.match(kirim[0][2], /https:\/\/maps\.app\.goo\.gl\/5BASQbP8Hbvid15DA/);
  assert.match(kirim[0][2], /Jika ada yang kurang berkenan, balas pesan ini, kami ingin memperbaikinya\./);
  const st = log.data.slice(1).map(x => [x[2], x[4]]);
  assert.deepEqual(st, [['6285272739729', 'Terkirim'], ['6281234', 'UJI — tidak dikirim']], 'C-AB12 dipetakan ke no. HP Pelanggan; order 23/12 tidak ikut');
  assert.equal(r.terkirim, 1);
});

test('mode penuh: semua pemesan dikirimi; order Batal dilewati; satu nomor sekali walau 2 order', () => {
  const { g, kirim } = siapkan({
    orders: [ORD('101', '6281100001111', '2026-12-24'), ORD('102', '6281100001111', '2026-12-24'), ORD('103', '6282200002222', '2026-12-24', 'Batal')],
    pelanggan: [['6281100001111', '', 'Ibu', 'Sari', '', '6281100001111']],
  });
  g.ulasanProses_('2026-12-24', { modeUji: false });
  assert.deepEqual(kirim.map(k => k[1]), ['6281100001111']);
  assert.match(kirim[0][2], /^Halo Ibu Sari,/);
});

test('sudah dikirimi < 90 hari → dilewati; > 90 hari → dikirim lagi', () => {
  const tgl = d => new Date(d + 'T10:00:00+07:00');
  const { g, kirim, log } = siapkan({
    orders: [ORD('201', '6281100001111', '2026-12-24'), ORD('202', '6283300003333', '2026-12-24')],
    log: [['Waktu', 'No Order', 'No WA', 'Nama', 'Status'], [tgl('2026-11-01'), '150', '6281100001111', '', 'Terkirim'], [tgl('2026-08-01'), '90', '6283300003333', '', 'Terkirim']],
  });
  g.ulasanProses_('2026-12-24', { modeUji: false, sekarang: tgl('2026-12-25') });
  assert.deepEqual(kirim.map(k => k[1]), ['6283300003333']);
  assert.ok(log.data.some(x => x[2] === '6281100001111' && /90 hari/.test(x[4])));
});

test('link ulasan dari Script Property GMAPS_ULASAN_URL bila ada; tanpa nama → sapaan Kak', () => {
  const { g, kirim } = siapkan({ orders: [ORD('301', '6284400004444', '2026-12-24')], props: { GMAPS_ULASAN_URL: 'https://g.page/r/xyz/review' } });
  g.ulasanProses_('2026-12-24', { modeUji: false });
  assert.match(kirim[0][2], /^Halo Kak, terima kasih/);
  assert.match(kirim[0][2], /https:\/\/g\.page\/r\/xyz\/review/);
});

test('Customer ID bukan nomor & tak ada di Pelanggan → pakai no. HP Penerima? tidak: dilewati dan dicatat', () => {
  const { g, kirim, log } = siapkan({ orders: [ORD('401', 'C-ZZ', '2026-12-24')] });
  g.ulasanProses_('2026-12-24', { modeUji: false });
  assert.equal(kirim.length, 0);
  assert.ok(log.data.some(x => x[1] === '401' && /nomor pemesan tidak ditemukan/.test(x[4])));
});

test('cobaSaja (diagnosa): tidak mengirim dan tidak menulis log', () => {
  const { g, kirim, log } = siapkan({ orders: [ORD('501', '6281100001111', '2026-12-24')] });
  const r = g.ulasanProses_('2026-12-24', { modeUji: false, cobaSaja: true });
  assert.equal(kirim.length, 0);
  assert.equal(log.data.length, 0);
  assert.equal(r.daftar[0].status, 'Akan dikirim');
});

// ── Persetujuan admin ──
const JAM10 = new Date('2026-12-25T10:00:00+07:00');
const KRY = [['a@x', 'Ana', 'Finance', 'Ya', '081211110000'], ['b@x', 'Budi', 'Dapur', 'Ya', '081222220000'], ['c@x', 'Cici', 'Sales', 'Tidak', '081233330000'], ['d@x', 'Dedi', 'Sales', 'Ya', '']];

test('penyetuju = karyawan aktif ber-HP yang rolenya dicentang di baris permintaan ulasan; kosong → default 085272739729', () => {
  assert.deepEqual([...siapkan({ karyawan: KRY }).g.ulasanPenyetuju_()], ['6281211110000']);
  assert.deepEqual([...siapkan({ karyawan: KRY, matriks: { dapur: [] } }).g.ulasanPenyetuju_()], ['6285272739729']);
});

test('usulan harian: daftar calon dikirim ke penyetuju, pelanggan BELUM dikirimi, log Menunggu persetujuan', () => {
  const { g, kirim, log, data } = siapkan({
    karyawan: KRY,
    orders: [ORD('101', '6281100001111', '2026-12-24'), ORD('102', '6282200002222', '2026-12-24')],
    pelanggan: [['6281100001111', '', 'Ibu', 'sari', '', '6281100001111']],
  });
  const r = g.ulasanUsulkan_('2026-12-24', { sekarang: JAM10 });
  assert.equal(r.kandidat, 2);
  assert.equal(kirim.length, 1);
  assert.equal(kirim[0][1], '6281211110000');
  assert.match(kirim[0][2], /1\. Ibu Sari \(…1111\) – 101/);
  assert.match(kirim[0][2], /2\. Kak \(…2222\) – 102/);
  assert.match(kirim[0][2], /ULASAN SEMUA/);
  assert.match(kirim[0][2], /ULASAN 1,3/);
  assert.match(kirim[0][2], /ULASAN TOLAK/);
  assert.ok(data.ulasan_usul);
  assert.deepEqual(log.data.slice(1).map(x => x[4]), ['Menunggu persetujuan', 'Menunggu persetujuan']);
});

test('usulan tanpa calon → tidak mengirim apa pun', () => {
  const { g, kirim } = siapkan({ karyawan: KRY });
  assert.equal(g.ulasanUsulkan_('2026-12-24', { sekarang: JAM10 }).kandidat, 0);
  assert.equal(kirim.length, 0);
});

function siapUsul(modeUji) {
  const s = siapkan({
    karyawan: KRY,
    orders: [ORD('101', '6281100001111', '2026-12-24'), ORD('102', '6282200002222', '2026-12-24'), ORD('103', '6285272739729', '2026-12-24')],
  });
  s.g.ulasanUsulkan_('2026-12-24', { sekarang: JAM10 });
  s.kirim.length = 0;
  return s;
}

test('ULASAN 1,3 dari penyetuju → hanya no. 1 & 3 dikirimi; sisanya Tidak disetujui', () => {
  const { g, kirim, log } = siapUsul();
  const r = g.ulasanBalasanAdmin_('6281211110000', 'ulasan 1,3', { modeUji: false, sekarang: JAM10 });
  assert.deepEqual(kirim.map(k => k[1]), ['6281100001111', '6285272739729']);
  assert.match(r.teks, /2 terkirim/);
  const akhir = log.data.slice(-3).map(x => [x[1], x[4]]);
  assert.deepEqual(akhir, [['101', 'Terkirim'], ['102', 'Tidak disetujui'], ['103', 'Terkirim']]);
});

test('ULASAN SEMUA → semua dikirimi; balasan kedua → sudah diproses', () => {
  const { g, kirim } = siapUsul();
  g.ulasanBalasanAdmin_('6281211110000', 'ULASAN SEMUA', { modeUji: false, sekarang: JAM10 });
  assert.equal(kirim.length, 3);
  assert.match(g.ulasanBalasanAdmin_('6281211110000', 'ULASAN SEMUA', { modeUji: false, sekarang: JAM10 }).teks, /sudah diproses/);
  assert.equal(kirim.length, 3);
});

test('ULASAN TOLAK → tidak ada yang dikirimi', () => {
  const { g, kirim, log } = siapUsul();
  g.ulasanBalasanAdmin_('6281211110000', 'Ulasan tolak', { modeUji: false, sekarang: JAM10 });
  assert.equal(kirim.length, 0);
  assert.ok(log.data.slice(-3).every(x => x[4] === 'Tidak disetujui'));
});

test('balasan dari bukan penyetuju / bukan perintah ULASAN → null (diproses bot biasa)', () => {
  const { g } = siapUsul();
  assert.equal(g.ulasanBalasanAdmin_('081222220000', 'ULASAN SEMUA', { sekarang: JAM10 }), null);
  assert.equal(g.ulasanBalasanAdmin_('6281211110000', 'OK 1', { sekarang: JAM10 }), null);
});

test('lewat hari (setelah 23:59) → kedaluwarsa, tidak dikirim', () => {
  const { g, kirim } = siapUsul();
  const r = g.ulasanBalasanAdmin_('6281211110000', 'ULASAN SEMUA', { modeUji: false, sekarang: new Date('2026-12-26T08:00:00+07:00') });
  assert.match(r.teks, /kedaluwarsa/);
  assert.equal(kirim.length, 0);
});

test('mode uji: disetujui tapi hanya nomor uji yang benar-benar dikirimi', () => {
  const { g, kirim } = siapUsul();
  g.ulasanBalasanAdmin_('6281211110000', 'ULASAN SEMUA', { modeUji: true, sekarang: JAM10 });
  assert.deepEqual(kirim.map(k => k[1]), ['6285272739729']);
});

test('kirim uji: hanya nomor uji yang boleh, isi pesan pakai nama dari Pelanggan', () => {
  const { g, kirim } = siapkan({ pelanggan: [['6285272739729', '', 'Bp', 'nefrizal', '', '6285272739729']] });
  assert.equal(g.ulasanKirimUji_('085272739729').status, 'Terkirim');
  assert.match(kirim[0][2], /^Halo Bapak Nefrizal,/);
  assert.equal(kirim[0][1], '6285272739729');
  assert.match(g.ulasanKirimUji_('081299998888').status, /bukan nomor uji/);
  assert.equal(kirim.length, 1);
});
