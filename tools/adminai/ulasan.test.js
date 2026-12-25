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
  return { g, kirim, log, p };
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

test('kirim uji: hanya nomor uji yang boleh, isi pesan pakai nama dari Pelanggan', () => {
  const { g, kirim } = siapkan({ pelanggan: [['6285272739729', '', 'Bp', 'nefrizal', '', '6285272739729']] });
  assert.equal(g.ulasanKirimUji_('085272739729').status, 'Terkirim');
  assert.match(kirim[0][2], /^Halo Bapak Nefrizal,/);
  assert.equal(kirim[0][1], '6285272739729');
  assert.match(g.ulasanKirimUji_('081299998888').status, /bukan nomor uji/);
  assert.equal(kirim.length, 1);
});
