// Midtrans (Sandbox dulu): link bayar DP di pesan minta DP; notifikasi lunas → order otomatis + kabari pelanggan & grup.
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto');
const muatGas = require('../resep/muat-gas');

function siapkan(props) {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js', 'DpBackend.js');
  const p = Object.assign({ MIDTRANS_SERVER_KEY: 'SB-Mid-server-xyz' }, props || {}), kirim = [], orders = [], fetches = [];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; }, deleteProperty: k => { delete p[k]; } }) };
  g.dpData_ = () => g.PropertiesService.getScriptProperties();
  g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  g.Utilities = Object.assign({}, g.Utilities, {
    DigestAlgorithm: { SHA_512: 'sha512' },
    computeDigest: (alg, s) => Array.from(crypto.createHash('sha512').update(s, 'utf8').digest()).map(b => (b > 127 ? b - 256 : b)),
    base64Encode: s => Buffer.from(s, 'utf8').toString('base64'),
  });
  g.UrlFetchApp = { fetch: (url, opt) => { fetches.push([url, opt]); return { getResponseCode: () => 201, getContentText: () => JSON.stringify({ token: 'tk', redirect_url: 'https://app.sandbox.midtrans.com/snap/v4/redirection/tk' }) }; } };
  g.normalizePhone = s => { let x = String(s || '').replace(/\D/g, ''); if (x.startsWith('0')) x = '62' + x.slice(1); return x; };
  g.cariGrupWa_ = () => ({ id: '1203@g.us', t: 'TOKG' });
  g.kirimFonnteDenganToken_ = (t, pl) => { kirim.push([t, pl.target, pl.message]); return { status: true }; };
  g.tokenUntukDevice_ = d => 'TOK' + d; g.tokenAlima_ = () => 'TOKA';
  g.nomorAdminSales_ = () => ['6281371790122'];
  g.cariNoTertinggi_ = () => 10500;
  g.addOrderObj = d => { orders.push(d); return { success: true }; };
  g.sheetOrderWa_ = () => ({ getLastRow: () => 1, getRange: () => ({ getValues: () => [] }) });
  g.infoPaketAI_ = () => ({ harga_default: 27, min_free_delivery: 50, delivery_charge: 60 });
  g.slotDefault_ = () => [{ g: 'nasi', p: '', v: 'Nasi putih' }];
  return { g, p, kirim, orders, fetches };
}
const input = { produk: 'nasi kotak', paket: 'nasi kotak ayam', jumlah_kotak: 30, perkiraan_total: 810000, tgl_jam_antar: '2026-12-26 11:00', alamat: 'Nusa Indah' };
const keb = { sebutan: 'Bapak', nama: 'Nefrizal' };
const sig = (oid, sc, gross, key) => crypto.createHash('sha512').update(oid + sc + gross + key).digest('hex');
function notif(oid, status, key, extra) {
  return Object.assign({ order_id: oid, status_code: '200', gross_amount: '435000.00', transaction_status: status, payment_type: 'bank_transfer',
    signature_key: sig(oid, '200', '435000.00', key || 'SB-Mid-server-xyz') }, extra || {});
}

test('ada server key → buat transaksi Snap Sandbox senilai DP 50%, simpan pemetaan order_id → no WA', () => {
  const { g, p, fetches } = siapkan();
  g.dpSimpanMenunggu_('6281200', input, keb);
  const link = g.mtBuatLink_('6281200', input);
  assert.equal(link, 'https://app.sandbox.midtrans.com/snap/v4/redirection/tk');
  const [url, opt] = fetches[0];
  assert.equal(url, 'https://app.sandbox.midtrans.com/snap/v1/transactions');
  assert.equal(opt.headers.Authorization, 'Basic ' + Buffer.from('SB-Mid-server-xyz:').toString('base64'));
  const body = JSON.parse(opt.payload);
  assert.equal(body.transaction_details.gross_amount, 435000);
  assert.match(body.transaction_details.order_id, /^DP-6281200-\d+$/);
  assert.equal(JSON.parse(p['mt_' + body.transaction_details.order_id]).hp, '6281200');
});

test('MIDTRANS_PRODUKSI=true → pakai URL production', () => {
  const { g, fetches } = siapkan({ MIDTRANS_PRODUKSI: 'true' });
  g.mtBuatLink_('6281200', input);
  assert.equal(fetches[0][0], 'https://app.midtrans.com/snap/v1/transactions');
});

test('tanpa server key → tidak ada link, tidak memanggil Midtrans', () => {
  const { g, p, fetches } = siapkan();
  delete p.MIDTRANS_SERVER_KEY;
  assert.equal(g.mtBuatLink_('6281200', input), '');
  assert.equal(fetches.length, 0);
});

test('pesan minta DP menyertakan link bayar bila ada, rekening manual tetap ada', () => {
  const { g } = siapkan();
  const t = g.teksMintaDPAI_(input, 'https://pay/x');
  assert.match(t, /https:\/\/pay\/x/);
  assert.match(t, /```1090031113798```/);
  assert.doesNotMatch(g.teksMintaDPAI_(input), /pay/);
});

test('notifikasi settlement bertanda tangan sah → order dibuat, pelanggan & grup dikabari, sekali saja', () => {
  const { g, p, kirim, orders } = siapkan();
  g.dpSimpanMenunggu_('6281200', input, keb);
  p['mt_DP-6281200-1'] = JSON.stringify({ hp: '6281200', device: '6282288175957' });
  const r = g.mtNotifikasi_(notif('DP-6281200-1', 'settlement'));
  assert.equal(r.ok, true);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].no_order, '10501');
  assert.match(orders[0].keterangan, /Midtrans/);
  const pel = kirim.find(k => k[1] === '6281200');
  assert.deepEqual([pel[0], pel[2]], ['TOK6282288175957', 'Terima kasih atas DP 50%. Nomor Order Bapak adalah 10501, pesanan sedang kami proses 🙏']);
  assert.ok(kirim.some(k => k[1] === '1203@g.us' && /Midtrans/.test(k[2]) && /10501/.test(k[2])));
  assert.equal(g.dpMenunggu_('6281200'), null, 'bukti transfer manual tidak lagi diminta');
  g.mtNotifikasi_(notif('DP-6281200-1', 'settlement'));
  assert.equal(orders.length, 1, 'notifikasi ulang tidak membuat order dobel');
});

test('tanda tangan salah → ditolak, tidak ada order', () => {
  const { g, p, orders } = siapkan();
  g.dpSimpanMenunggu_('6281200', input, keb);
  p['mt_DP-6281200-1'] = JSON.stringify({ hp: '6281200' });
  const r = g.mtNotifikasi_(notif('DP-6281200-1', 'settlement', 'kunci-palsu'));
  assert.equal(r.ok, false);
  assert.equal(orders.length, 0);
});

test('status pending / expire → tidak membuat order', () => {
  const { g, p, orders } = siapkan();
  g.dpSimpanMenunggu_('6281200', input, keb);
  p['mt_DP-6281200-1'] = JSON.stringify({ hp: '6281200' });
  g.mtNotifikasi_(notif('DP-6281200-1', 'pending'));
  g.mtNotifikasi_(notif('DP-6281200-1', 'expire'));
  assert.equal(orders.length, 0);
  assert.ok(g.dpMenunggu_('6281200'));
});

test('lunas tapi data DP sudah tak ada (mis. sudah kirim bukti manual) → grup diberi peringatan, tanpa order', () => {
  const { g, p, kirim, orders } = siapkan();
  p['mt_DP-6281200-1'] = JSON.stringify({ hp: '6281200' });
  g.mtNotifikasi_(notif('DP-6281200-1', 'settlement'));
  assert.equal(orders.length, 0);
  assert.ok(kirim.some(k => k[1] === '1203@g.us' && /cek manual/i.test(k[2])));
});

test('gross_amount terkirim sebagai angka (394500) → tanda tangan tetap cocok dengan "394500.00"', () => {
  const { g, p, orders } = siapkan();
  g.dpSimpanMenunggu_('6281200', input, keb);
  p['mt_DP-6281200-1'] = JSON.stringify({ hp: '6281200' });
  const n = notif('DP-6281200-1', 'settlement'); n.gross_amount = 435000;
  assert.equal(g.mtNotifikasi_(n).ok, true);
  assert.equal(orders.length, 1);
});

test('mode Sandbox → pesan DP memberi label MODE TES; production → tanpa label', () => {
  const { g, p } = siapkan();
  assert.match(g.teksMintaDPAI_(input, 'https://pay/x'), /MODE TES - jangan dibayar dengan uang asli/);
  p.MIDTRANS_PRODUKSI = 'true';
  assert.doesNotMatch(g.teksMintaDPAI_(input, 'https://pay/x'), /MODE TES/);
  assert.doesNotMatch(g.teksMintaDPAI_(input), /MODE TES/, 'tanpa link tidak ada label');
});

test('ada MIDTRANS_SIGNATURE_KEY → notifikasi diverifikasi dengan Signature Secret Key, bukan Server Key', () => {
  const { g, p, orders } = siapkan({ MIDTRANS_SIGNATURE_KEY: 'sig-secret-abc' });
  g.dpSimpanMenunggu_('6281200', input, keb);
  p['mt_DP-6281200-1'] = JSON.stringify({ hp: '6281200' });
  assert.equal(g.mtNotifikasi_(notif('DP-6281200-1', 'settlement')).ok, false, 'tanda tangan dgn server key ditolak');
  assert.equal(g.mtNotifikasi_(notif('DP-6281200-1', 'settlement', 'sig-secret-abc')).ok, true);
  assert.equal(orders.length, 1);
});
