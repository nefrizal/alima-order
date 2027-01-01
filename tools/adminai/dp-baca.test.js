// Bukti transfer dibaca otomatis (Gemini, gambar saja) → hasil ke grup finance + balasan pelanggan; finance tetap OK manual.
// Contoh data = format 16 bukti pembayaran KSM (pemilik, 1/1). Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

function siapkan(jawabGemini, unduh) {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js', 'DpBackend.js');
  const p = {}, kirim = [], gemini = [];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; }, deleteProperty: k => { delete p[k]; } }) };
  g.dpData_ = () => g.PropertiesService.getScriptProperties();
  g.normalizePhone = s => { let x = String(s || '').replace(/\D/g, ''); if (x.startsWith('0')) x = '62' + x.slice(1); return x; };
  g.cariGrupWa_ = () => ({ id: '1203@g.us', t: 'TOKG' });
  g.kirimFonnteDenganToken_ = (t, pl) => { kirim.push([t, pl.target, pl.message]); return { status: true }; };
  g.tokenAlima_ = () => 'TOKA'; g.nomorAdminSales_ = () => ['6281371790122'];
  g.infoPaketAI_ = () => ({ harga_default: 27, min_free_delivery: 50, delivery_charge: 60 });
  const u = Object.assign({ kode: 200, mime: 'image/jpeg', ukuran: 1000 }, unduh || {});
  g.UrlFetchApp = { fetch: () => ({ getResponseCode: () => u.kode, getBlob: () => ({ getContentType: () => u.mime, getBytes: () => new Array(u.ukuran).fill(1) }) }) };
  g.Utilities = { base64Encode: () => 'B64' };
  g.panggilGemini_ = body => { gemini.push(body); return { ok: true, data: { candidates: [{ content: { parts: [{ text: JSON.stringify(jawabGemini) }] } }] } }; };
  return { g, kirim, gemini };
}
// input → total 810.000 + delivery 60.000 = 870.000 → DP 435.000
const input = { produk: 'nasi kotak', paket: 'nasi kotak ayam', jumlah_kotak: 30, perkiraan_total: 810000, tgl_jam_antar: '2026-12-26 11:00' };
const keb = { sebutan: 'Bapak', nama: 'Nefrizal', customerId: 'C1' };
const bukti = o => Object.assign({ adalah_bukti_transfer: true, status_berhasil: true, tanggal: '2026-12-22', waktu: '11:29:56',
  pengirim: 'GEORGE VAN BASTEN OHEE', bank_pengirim: 'BNI', rekening_pengirim: '******144', penerima_nama: 'KATERING SUKSES MAND',
  penerima_bank: 'Bank Mandiri', penerima_rekening: '1090031113798', nominal: 435000, biaya_admin: 2500, metode: 'BI-FAST',
  berita: null, no_referensi: '20261222112939707232', perlu_dicek: null }, o);

test('bukti cocok (nominal = DP, rekening KSM) → grup: hasil baca ✅; pelanggan: rincian nominal/pengirim/tanggal/ref', () => {
  const { g, kirim, gemini } = siapkan(bukti());
  g.dpSimpanMenunggu_('6281200', input, keb);
  const r = g.dpTerimaBukti_('6281200', { url: 'https://fonnte/x.jpg', extension: 'jpg' });
  assert.equal(gemini.length, 1);
  assert.equal(gemini[0].contents[0].parts[0].inline_data.mime_type, 'image/jpeg');
  assert.match(kirim[0][2], /🔎 \*Hasil baca bukti\* ✅ cocok/);
  assert.match(kirim[0][2], /Nominal: Rp\. 435\.000,- \(biaya admin Rp\. 2\.500,-\)/);
  assert.match(kirim[0][2], /Pengirim: GEORGE VAN BASTEN OHEE · BNI \*\*\*\*\*\*144/);
  assert.match(kirim[0][2], /No\. ref: 20261222112939707232/);
  assert.match(kirim[0][2], /balas: \*OK 1\*/); // finance tetap OK manual
  assert.match(r.teks, /^Terima kasih, bukti transfer sudah kami terima dan sedang dicek bagian finance 🙏\n\nData yang terbaca dari bukti transfer:\n/);
  assert.match(r.teks, /• Nominal: Rp\. 435\.000,-\n• Pengirim: GEORGE VAN BASTEN OHEE · BNI\n• Tanggal: 2026-12-22 11:29:56\n• No\. referensi: 20261222112939707232$/);
  assert.match(r.info, /baca: cocok/);
});

test('nominal kurang → grup ⚠️ TIDAK cocok; pelanggan tetap balasan biasa + rincian (tanpa peringatan)', () => {
  const { g, kirim } = siapkan(bukti({ nominal: 400000 }));
  g.dpSimpanMenunggu_('6281200', input, keb);
  const r = g.dpTerimaBukti_('6281200', { url: 'https://fonnte/x.jpg' });
  assert.match(kirim[0][2], /⚠️ TIDAK cocok: nominal Rp\. 400\.000,- ≠ DP Rp\. 435\.000,-/);
  assert.doesNotMatch(r.teks, /TIDAK cocok|≠/);
  assert.match(r.teks, /• Nominal: Rp\. 400\.000,-/);
});

test('penerima bukan rekening KSM → ⚠️ di grup', () => {
  const { g, kirim } = siapkan(bukti({ penerima_nama: 'BUDI', penerima_rekening: '1234567890' }));
  g.dpSimpanMenunggu_('6281200', input, keb);
  g.dpTerimaBukti_('6281200', { url: 'https://fonnte/x.jpg' });
  assert.match(kirim[0][2], /penerima bukan rekening KSM \(BUDI 1234567890\)/);
});

test('QRIS "KSM Catering" tanpa no rekening dianggap ke KSM', () => {
  const { g } = siapkan(bukti());
  assert.equal(g.dpCekBukti_(bukti({ penerima_nama: 'KSM Catering', penerima_rekening: null, metode: 'QRIS' }), 435000).cocok, true);
});

test('gambar bukan bukti transfer → ⚠️ di grup, pelanggan tanpa rincian', () => {
  const { g, kirim } = siapkan({ adalah_bukti_transfer: false, nominal: null });
  g.dpSimpanMenunggu_('6281200', input, keb);
  const r = g.dpTerimaBukti_('6281200', { url: 'https://fonnte/x.jpg' });
  assert.match(kirim[0][2], /tidak terbaca sebagai bukti transfer/);
  assert.equal(r.teks, 'Terima kasih, bukti transfer sudah kami terima dan sedang dicek bagian finance 🙏');
});

test('PDF → tidak dibaca (Gemini tidak dipanggil), diteruskan ke finance dengan keterangan', () => {
  const { g, kirim, gemini } = siapkan(bukti());
  g.dpSimpanMenunggu_('6281200', input, keb);
  const r = g.dpTerimaBukti_('6281200', { url: 'https://fonnte/x.pdf', extension: 'pdf' });
  assert.equal(gemini.length, 0);
  assert.match(kirim[0][2], /Bukti tidak dibaca otomatis: PDF tidak dibaca \(hanya gambar\)/);
  assert.equal(r.teks, 'Terima kasih, bukti transfer sudah kami terima dan sedang dicek bagian finance 🙏');
});

test('foto WA tanpa link (Fonnte Regular) → pelanggan diminta upload lewat link; belum diteruskan ke finance', () => {
  const s = siapkan(bukti());
  const tok = s.g.dpSimpanMenunggu_('6281200', input, keb);
  const r = s.g.dpTerimaBukti_('6281200', { message: 'non-text message' });
  assert.match(r.teks, new RegExp('upload-bukti\\.html\\?k=' + tok));
  assert.match(r.teks, /\*BATAL\*/);
  assert.equal(s.kirim.length, 0);
  assert.ok(s.g.dpMenunggu_('6281200'), 'masih menunggu bukti');
});

test('gagal unduh gambar → tetap diteruskan, tanpa baca', () => {
  let s = siapkan(bukti(), { kode: 404 });
  s.g.dpSimpanMenunggu_('6281200', input, keb);
  s.g.dpTerimaBukti_('6281200', { url: 'https://fonnte/x.jpg' });
  assert.match(s.kirim[0][2], /gagal unduh gambar \(404\)/);
});

test('nominal dari Gemini berupa teks "Rp 435.000" → angka 435000', () => {
  const { g } = siapkan(bukti({ nominal: 'Rp 435.000' }));
  const b = g.dpBacaBukti_('https://fonnte/x.png', 'png');
  assert.equal(b.data.nominal, 435000);
});

// ── Link upload bukti (pemilik, 1/1) ──
function siapUpload(jawab) {
  const s = siapkan(jawab || bukti());
  const drive = [];
  s.g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  s.g.Utilities = { base64Encode: () => 'B64', base64Decode: () => [1, 2, 3], newBlob: (b, m, n) => ({ n }), formatDate: () => '20270101_120000', getUuid: () => 'abcd-efgh-ijkl-mnop-qrst' };
  s.g.DriveApp = { getFoldersByName: () => ({ hasNext: () => false }), createFolder: () => ({ createFile: b => { drive.push(b.n); return { setSharing() {}, getUrl: () => 'https://drive/file1' }; } }),
    Access: { ANYONE_WITH_LINK: 1 }, Permission: { VIEW: 1 } };
  s.g.tokenUntukDevice_ = d => 'TOK' + d;
  s.g.sheetWaMasuk_ = () => ({ appendRow() {} });
  s.drive = drive;
  return s;
}
test('infoUploadDp: token valid → nama, paket, DP; token salah → ditolak', () => {
  const s = siapUpload();
  const tok = s.g.dpSimpanMenunggu_('6281200', input, keb);
  const i = s.g.infoUploadDpObj({ k: tok });
  assert.equal(i.success, true); assert.equal(i.nama, 'Pak Nefrizal'); assert.equal(i.dp, 435000); assert.equal(i.rekening, '1090031113798');
  assert.equal(s.g.infoUploadDpObj({ k: 'salahsalahsalah1' }).success, false);
});
test('uploadBuktiDp: foto disimpan ke Drive, dibaca, grup dapat hasil baca + link Drive, pelanggan dikabari WA; link tidak bisa dipakai dua kali', () => {
  const s = siapUpload();
  const tok = s.g.dpSimpanMenunggu_('6281200', input, Object.assign({ device: '6282288175957' }, keb));
  const r = s.g.uploadBuktiDpObj({ k: tok, image_base64: 'AAAA', mime: 'image/jpeg' });
  assert.equal(r.success, true);
  assert.equal(s.drive.length, 1);
  const grup = s.kirim.find(k => k[1] === '1203@g.us'), pel = s.kirim.find(k => k[1] === '6281200');
  assert.match(grup[2], /Bukti transfer: https:\/\/drive\/file1/);
  assert.match(grup[2], /✅ cocok/);
  assert.equal(pel[0], 'TOK6282288175957');
  assert.match(pel[2], /Data yang terbaca dari bukti transfer:\n• Nominal: Rp\. 435\.000,-/);
  assert.equal(r.teks, pel[2]);
  assert.equal(s.g.uploadBuktiDpObj({ k: tok, image_base64: 'AAAA', mime: 'image/jpeg' }).success, false);
});
test('uploadBuktiDp: bukan gambar / kosong → ditolak', () => {
  const s = siapUpload();
  const tok = s.g.dpSimpanMenunggu_('6281200', input, keb);
  assert.equal(s.g.uploadBuktiDpObj({ k: tok, image_base64: 'AAAA', mime: 'application/pdf' }).success, false);
  assert.equal(s.g.uploadBuktiDpObj({ k: tok, image_base64: '' }).success, false);
});
test('BATAL saat menunggu DP → permintaan DP & token dihapus', () => {
  const s = siapUpload();
  const tok = s.g.dpSimpanMenunggu_('6281200', input, keb);
  assert.equal(s.g.dpBatalMenunggu_('6281200'), true);
  assert.equal(s.g.dpMenunggu_('6281200'), null);
  assert.equal(s.g.infoUploadDpObj({ k: tok }).success, false);
});

// ── Konfirmasi OK untuk bukti ⚠️ (pemilik, 1/1) ──
function siapOk(jawab) {
  const s = siapkan(jawab);
  const orders = [];
  s.g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  s.g.cariNoTertinggi_ = () => 10500;
  s.g.addOrderObj = d => { orders.push(d); return { success: true }; };
  s.g.dpTandaiOrderWa_ = () => {};
  s.g.tokenUntukDevice_ = d => 'TOK' + d;
  s.orders = orders;
  return s;
}
test('bukti ⚠️ → "OK 1" minta konfirmasi (order belum dibuat); "OK 1 YA" → order dibuat', () => {
  const s = siapOk(bukti({ nominal: 400000 }));
  s.g.dpSimpanMenunggu_('6281200', input, keb);
  s.g.dpTerimaBukti_('6281200', { url: 'https://fonnte/x.jpg' });
  const r1 = s.g.dpOkFinance_('OK 1');
  assert.match(r1.teks, /⚠️ Bukti kode 1 TIDAK cocok: nominal Rp\. 400\.000,- ≠ DP Rp\. 435\.000,-/);
  assert.match(r1.teks, /\*OK 1 YA\*/);
  assert.equal(s.orders.length, 0);
  const r2 = s.g.dpOkFinance_('ok 1 ya');
  assert.match(r2.teks, /No\. Order 10501/);
  assert.equal(s.orders.length, 1);
});
test('bukti ✅ cocok / tidak dibaca → "OK 1" langsung diproses tanpa konfirmasi', () => {
  let s = siapOk(bukti());
  s.g.dpSimpanMenunggu_('6281200', input, keb);
  s.g.dpTerimaBukti_('6281200', { url: 'https://fonnte/x.jpg' });
  assert.match(s.g.dpOkFinance_('OK 1').teks, /No\. Order 10501/);
  s = siapOk(bukti());
  s.g.dpSimpanMenunggu_('6281200', input, keb);
  s.g.dpTerimaBukti_('6281200', { url: 'https://fonnte/x.pdf', extension: 'pdf' });
  assert.match(s.g.dpOkFinance_('OK 1').teks, /No\. Order 10501/);
});
