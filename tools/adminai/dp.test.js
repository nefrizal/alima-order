// DP 50%: OK ringkasan → minta DP; bukti transfer → grup finance (kode); "OK <kode>" → order di tab Orders + kabari pelanggan.
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

function siapkan() {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js', 'DpBackend.js');
  const p = {}, kirim = [], orders = [], tandai = [];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; }, deleteProperty: k => { delete p[k]; } }) };
  g.dpData_ = () => g.PropertiesService.getScriptProperties();
  g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  g.normalizePhone = s => { let x = String(s || '').replace(/\D/g, ''); if (x.startsWith('0')) x = '62' + x.slice(1); return x; };
  g.cariGrupWa_ = () => ({ id: '1203@g.us', t: 'TOKG' });
  g.kirimFonnteDenganToken_ = (t, pl) => { kirim.push([t, pl.target, pl.message]); return { status: true }; };
  g.tokenUntukDevice_ = d => 'TOK' + d; g.tokenAlima_ = () => 'TOKA';
  g.nomorAdminSales_ = () => ['6281371790122'];
  g.cariNoTertinggi_ = () => 10500;
  g.addOrderObj = d => { orders.push(d); return { success: true }; };
  g.sheetOrderWa_ = () => ({ getLastRow: () => 2, getRange: (r, c, n, m) => ({ getValues: () => [[0, '', "'6281200", '', '', '', '', '', '', '', '', '', '', 'Baru', '', '']], setValues: v => tandai.push([r, c, v]) }) });
  g.infoPaketAI_ = () => ({ harga_default: 27, min_free_delivery: 50, delivery_charge: 60 });
  g.slotDefault_ = () => [{ g: 'nasi', p: '', v: 'Nasi putih' }, { g: 'lauk utama', p: 'ayam', v: 'Ayam bakar' }, { g: 'kue', p: '', v: 'Bolu', label: 'Kue 1' }];
  return { g, p, kirim, orders, tandai };
}
const input = { produk: 'nasi kotak', paket: 'nasi kotak ayam', jumlah_kotak: 30, perkiraan_total: 810000, tgl_jam_antar: '2026-12-26 11:00',
  alamat: 'Nusa Indah', penerima_nama: 'budi', penerima_hp: '62811' };
const keb = { sebutan: 'Bapak', nama: 'Nefrizal', customerId: 'C-MQTA414E' };

test('bukti transfer → kode 1, pesan ke grup KSM admin berisi total, DP 50% dan "OK 1"', () => {
  const { g, kirim, p } = siapkan();
  g.dpSimpanMenunggu_('6281200', input, keb);
  const r = g.dpTerimaBukti_('6281200', { device: '6282288175957', url: 'https://x/bukti.jpg' });
  assert.equal(r.teks, 'Terima kasih, bukti transfer sudah kami terima dan sedang dicek bagian finance 🙏');
  assert.equal(kirim[0][1], '1203@g.us');
  assert.match(kirim[0][2], /kode 1\n/);
  assert.match(kirim[0][2], /Total bayar: Rp\. 870\.000,- → DP 50%: Rp\. 435\.000,-/);
  assert.match(kirim[0][2], /https:\/\/x\/bukti\.jpg/);
  assert.match(kirim[0][2], /balas: \*OK 1\*/);
  assert.equal(g.dpMenunggu_('6281200'), null, 'bukti kedua tidak diteruskan lagi');
});

test('OK 1 → order No 10501 di tab Orders, Order WA ditandai, pelanggan dikabari via device-nya', () => {
  const { g, kirim, orders, tandai } = siapkan();
  g.dpSimpanMenunggu_('6281200', input, keb);
  g.dpTerimaBukti_('6281200', { device: '6282288175957', url: 'https://x/b.jpg' });
  const r = g.dpOkFinance_('ok 1');
  assert.match(r.teks, /No\. Order 10501 \(pelanggan sudah dikabari\)/);
  assert.equal(orders[0].no_order, '10501');
  assert.equal(orders[0].qty, 30); assert.equal(orders[0].harga_jual, 27);
  assert.equal(orders[0].jumlah, 810); assert.equal(orders[0].delivery, 60); assert.equal(orders[0].jumlah_total, 870);
  assert.equal(orders[0].inv_bayar, 435);
  assert.equal(orders[0].tgl_kirim, '2026-12-26'); assert.equal(orders[0].jam_sampai, '11:00');
  assert.equal(orders[0].nasi, 'Nasi putih'); assert.equal(orders[0].lauk_utama, 'Ayam bakar'); assert.equal(orders[0].lain1, 'Kue 1: Bolu');
  assert.equal(orders[0].penerima, 'Budi');
  assert.equal(orders[0].customer_id, '6281200');
  assert.deepEqual(Array.from(tandai[0][2][0]), ['Sudah diinput', '10501']);
  const pel = kirim[kirim.length - 1];
  assert.deepEqual([pel[0], pel[1]], ['TOK6282288175957', '6281200']);
  assert.equal(pel[2], 'Terima kasih atas DP 50%. Nomor Order Bapak adalah 10501, pesanan sedang kami proses 🙏');
});

test('OK kode yang sama dua kali → tidak membuat order dobel', () => {
  const { g, orders } = siapkan();
  g.dpSimpanMenunggu_('6281200', input, keb); g.dpTerimaBukti_('6281200', { url: 'https://x/b.jpg' });
  g.dpOkFinance_('OK 1');
  assert.match(g.dpOkFinance_('OK 1').teks, /sudah diproses sebelumnya → No\. Order 10501/);
  assert.equal(orders.length, 1);
});

test('kode tak dikenal / bukan perintah OK', () => {
  const { g } = siapkan();
  assert.match(g.dpOkFinance_('OK 99').teks, /tidak ditemukan/);
  assert.equal(g.dpOkFinance_('oke siap'), null);
});

test('grup belum terhubung → dikirim ke admin sales dengan petunjuk OK <kode>', () => {
  const { g, kirim } = siapkan();
  g.cariGrupWa_ = () => null;
  g.dpSimpanMenunggu_('6281200', input, keb);
  assert.match(g.dpTerimaBukti_('6281200', { url: 'https://x/b.jpg' }).info, /admin sales/);
  assert.equal(kirim[0][1], '6281371790122');
});

test('dpAdaMedia_: url / pesan kosong = media; teks biasa bukan', () => {
  const { g } = siapkan();
  assert.ok(g.dpAdaMedia_({ url: 'https://x', message: 'ini buktinya' }));
  assert.ok(g.dpAdaMedia_({ message: '' }));
  assert.ok(g.dpAdaMedia_({ message: 'non-text message' }));
  assert.ok(!g.dpAdaMedia_({ message: 'sudah transfer' }));
});
