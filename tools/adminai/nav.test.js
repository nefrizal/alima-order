// Navigasi angka diproses kode: jenis paket → jumlah lauk → paket → susunan menu rekomendasi. Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

const PAKET = {
  'nasi kotak': [{ nama: 'nasi kotak ayam', harga_default: 27 }, { nama: 'nasi kotak ikan fillet', harga_default: 28 },
    { nama: 'nasi kotak ayam+ikan fillet', harga_default: 38 }],
  'snack nampah': [{ nama: 'nampah 30 kue', harga_default: 225 }],
};
function siapkan() {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const p = { GEMINI_API_KEY: 'k' }, cache = {}, baris = [];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; } }) };
  g.CacheService = { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
  g.Utilities = { formatDate: (d, tz, f) => f === 'yyyy-MM-dd' ? '2026-12-26' : '20261223' };
  g.parseTgl_ = () => new Date(2026, 11, 26); g.parseJam_ = t => (/\d/.test(t) ? '11:00' : '');
  g.AUTO_REPLY_NOMOR_UJI = []; g.normalizePhone = s => String(s || '').replace(/\D/g, '');
  g.judul_ = s => String(s || '').replace(/\b\w/g, c => c.toUpperCase());
  g.masterUntukBalasan_ = () => ({ paket: PAKET });
  g.daftarProduk_ = () => Object.keys(PAKET);
  g.slotDefault_ = (produk, paket) => /nampah/.test(paket) ? [] : [{ g: 'nasi', p: '', v: 'Nasi putih' }]
    .concat(/ayam/.test(paket) ? [{ g: 'lauk utama', p: 'ayam', v: 'Ayam bakar padang' }] : [])
    .concat(/ikan/.test(paket) ? [{ g: 'lauk utama', p: 'ikan', v: 'Ikan fillet asam manis' }] : [])
    .concat([{ g: 'sambal', p: '', v: 'Sambal terasi' }]);
  g.opsiBertahap_ = s => ({ list: ({ 'lauk utama': ['Ayam bakar padang', 'Ayam goreng kalasan'] }[s.g] || []).map(n => ({ n })), tahap: 1, adaLagi: true });
  g.sheetOrderWa_ = () => ({ appendRow: r => baris.push(r), getLastRow: () => 1 + baris.length, getRange: () => ({ getValues: () => [], setValues: () => {} }) });
  g.barisOrderWa_ = (w, d, c) => [d, c];
  g.balasAIGemini_ = () => { g.AI_RIWAYAT_ = []; return { teks: 'Halo Pak Nefrizal 😊', info: '' }; };
  return { g, baris };
}
const keb = { sebutan: 'Bapak', nama: 'Nefrizal' };
function tanpaAI(g) { g.balasAIGemini_ = () => { throw new Error('AI tidak boleh dipanggil'); }; }

test('Halo → daftar jenis paket; ketik 1 → pilihan jumlah lauk (kode, tanpa AI)', () => {
  const { g } = siapkan();
  assert.match(g.balasAI_('62852', 'Halo', keb).teks, /1\. Nasi Kotak\n2\. Snack Nampah/);
  tanpaAI(g);
  assert.match(g.balasAI_('62852', '1', keb).teks, /mau berapa lauk utama\?\n\n1\. Satu lauk utama\n2\. Dua lauk utama/);
});

test('jumlah lauk 1 → daftar paket 1 lauk (kode)', () => {
  const { g } = siapkan();
  g.balasAI_('62852', 'Halo', keb); tanpaAI(g); g.balasAI_('62852', '1', keb);
  const t = g.balasAI_('62852', '1', keb).teks;
  assert.match(t, /1\. Nasi Kotak Ayam — Rp27\.000\n2\. Nasi Kotak Ikan Fillet — Rp28\.000/);
  assert.doesNotMatch(t, /Ayam\+ikan/i);
});

test('nomor di luar daftar → pesan jelas, daftar tetap aktif (tanpa AI)', () => {
  const { g } = siapkan();
  g.balasAI_('62852', 'Halo', keb); tanpaAI(g);
  assert.match(g.balasAI_('62852', '9', keb).teks, /Nomor 9 tidak ada/);
  assert.match(g.balasAI_('62852', '1', keb).teks, /lauk utama/);
});

test('teks biasa di tengah navigasi → tetap ke AI', () => {
  const { g } = siapkan();
  g.balasAI_('62852', 'Halo', keb);
  let keAI = 0; g.balasAIGemini_ = () => { keAI++; return { teks: 'Bisa Pak', info: '' }; };
  assert.equal(g.balasAI_('62852', 'bisa antar ke tanjung uncang?', keb).teks, 'Bisa Pak');
  assert.equal(keAI, 1);
});

// (pemilik, 24/12) paket → formulir 1 (Paket+harga / Qty / Tggl / Jam) → langsung ringkasan; semua perubahan di ringkasan
const kebL = { sebutan: 'Bapak', nama: 'Nefrizal', alamatBiasa: 'Pjb2' };
function sampaiForm1(k) {
  const s = siapkan();
  s.g.balasAI_('62852', 'Halo', k); tanpaAI(s.g); s.g.balasAI_('62852', '1', k); s.g.balasAI_('62852', '1', k);
  s.form1 = s.g.balasAI_('62852', '1', k).teks;
  return s;
}

test('pilih paket → formulir 1: Paket + harga / Qty / Tggl / Jam', () => {
  const { form1 } = sampaiForm1(kebL);
  assert.match(form1, /^Mohon copy pesan ini dan lengkapi datanya :\n\nPaket : Nasi Kotak Ayam — Rp27\.000\nQty : \nTggl : \nJam : \n\n_Atau ketik saja, mis\.: 50 kotak besok jam 11_\n\n_Ketik \*BATAL\* untuk membatalkan pesanan · \*ADMIN\* untuk dibantu admin\._$/);
});

test('formulir 1 diisi (disalin, label Tggl) → langsung ringkasan, tanpa susunan menu terpisah', () => {
  const { g, baris } = sampaiForm1(kebL);
  const r = g.balasAI_('62852', 'Mohon copy pesan ini dan lengkapi datanya :\n\nPaket : Nasi Kotak Ayam — Rp27.000\nQty : 25\nTggl : 26 des\nJam : 11', kebL).teks;
  assert.match(r, /^Baik Pak Nefrizal, berikut ringkasan pesanannya:\n\nPaket Nasi Kotak Ayam\n0 Qty 25 kotak\n-----------------------------------------\n1 Nasi putih\n2 Ayam bakar padang\n3 Sambal terasi\n-----------------------------------------\n4 📅 Sabtu, 26 Desember 2026\n5 ⏰ Jam 11\.00\n6 📍 Pjb2\n7 👤 Penerima: Nefrizal · 62852/);
  assert.match(r, /\nmohon di cek dengan seksama setiap baris\n\*ketik\* angka di kiri baris untuk merubah baris tersebut\n\nketik \*OK\* jika pesanan sudah sesuai, ketik \*B\* jika batal\n\n_Ketik \*BATAL\* untuk membatalkan pesanan · \*ADMIN\* untuk dibantu admin\._$/);
  assert.doesNotMatch(r, /susunan menu/);
  assert.equal(baris.length, 1);
  assert.equal(baris[0][0].lauk_utama, 'Ayam bakar padang');   // lauk rekomendasi ikut tercatat
});

test('pelanggan baru → alamat & penerima "-"; ketik nomornya untuk mengisi', () => {
  const { g } = sampaiForm1(keb);
  assert.match(g.balasAI_('62852', '25\n26 des\n11', keb).teks, /6 📍 -\n7 👤 Penerima: -/);
  assert.match(g.balasAI_('62852', '6', keb).teks, /alamat/i);
  assert.match(g.balasAI_('62852', 'Tiban Indah', keb).teks, /6 📍 Tiban Indah\n7 👤 Penerima: -/);
});

test('di ringkasan, ketik 2 (lauk utama) → pilihan lauk; pilih → ringkasan diperbarui', () => {
  const { g, baris } = sampaiForm1(kebL);
  g.balasAI_('62852', '25\n26 des\n11', kebL);
  assert.match(g.balasAI_('62852', '2', kebL).teks, /Pilihan Lauk utama:\n\n1\. Ayam bakar padang ✅\n2\. Ayam goreng kalasan/);
  assert.match(g.balasAI_('62852', '2', kebL).teks, /2 Ayam goreng kalasan/);
  assert.equal(baris[baris.length - 1][0].lauk_utama, 'Ayam goreng kalasan');
});

test('formulir 1 kurang → hanya sisa kolom formulir 1 yang diminta', () => {
  const { g } = sampaiForm1(kebL);
  const r = g.balasAI_('62852', 'Qty : 25', kebL).teks;
  assert.match(r, /Tggl : \nJam : /);
  assert.doesNotMatch(r, /Alamat|Penerima/);
});

test('paket tanpa rincian (nampah) → formulir 1 → langsung ringkasan', () => {
  const { g } = siapkan();
  g.balasAI_('62852', 'Halo', kebL); tanpaAI(g); g.balasAI_('62852', '2', kebL);
  assert.match(g.balasAI_('62852', '1', kebL).teks, /Qty : /);
  assert.match(g.balasAI_('62852', '5\n26 des\n11', kebL).teks, /0 Qty 5 nampah/);
});

test('alamat diubah lewat nomornya → tanda (order sebelumnya) hilang untuk alamat saja', () => {
  const { g } = sampaiForm1(kebL);
  g.balasAI_('62852', '25\n26 des\n11', kebL);
  g.balasAI_('62852', '6', kebL);
  const r = g.balasAI_('62852', 'Tiban Indah', kebL).teks;
  assert.match(r, /6 📍 Tiban Indah\n7 👤 Penerima: Nefrizal · 62852/);
});

// (pemilik, 24/12) Qty di bawah batas gratis → konfirmasi charge sebelum ringkasan: ok lanjut, b kembali isi formulir
function denganCharge(k, info) {
  const s = siapkan();
  s.g.masterUntukBalasan_ = () => ({ paket: { 'nasi kotak': [Object.assign({ nama: 'nasi kotak ayam', harga_default: 27 }, info)] } });
  s.g.daftarProduk_ = () => ['nasi kotak'];
  s.g.balasAI_('62852', 'Halo', k); tanpaAI(s.g); s.g.balasAI_('62852', '1', k); s.g.balasAI_('62852', '1', k);
  return s;
}
test('Qty < batas gratis → konfirmasi "qty order dibawah 50 dikenakan delivery charge 60rb / ok / b"', () => {
  const { g, baris } = denganCharge(kebL, { min_free_delivery: 50, delivery_charge: 60 });
  const r = g.balasAI_('62852', 'Qty : 40\nTggl : 27 des\nJam : 17', kebL).teks;
  assert.equal(r, 'Pak Nefrizal, untuk pesanan di bawah 50 kotak ada biaya antar Rp60.000 (pesan 50 kotak bebas biaya antar).\n\nKetik *OK* untuk lanjut, atau *B* untuk ubah jumlah.');
  assert.equal(baris.length, 0);
  const s = g.balasAI_('62852', 'ok', kebL).teks;
  assert.match(s, /0 Qty 40 kotak/);
  assert.match(s, /🚚 Delivery charge: Rp\. 60\.000,-/);
  assert.doesNotMatch(s, /ℹ️/);
  assert.equal(baris.length, 1);
});
test('konfirmasi charge: b → formulir dikirim ulang (kosong), Qty baru ≥ batas → langsung ringkasan', () => {
  const { g } = denganCharge(kebL, { min_free_delivery: 50, delivery_charge: 60 });
  g.balasAI_('62852', 'Qty : 40\nTggl : 27 des\nJam : 17', kebL);
  assert.match(g.balasAI_('62852', 'b', kebL).teks, /Mohon copy pesan ini dan lengkapi datanya :\n\nPaket : Nasi Kotak Ayam — Rp27\.000\nQty : \nTggl : \nJam : /);
  assert.match(g.balasAI_('62852', 'Qty : 60\nTggl : 27 des\nJam : 17', kebL).teks, /0 Qty 60 kotak/);
});
test('prasmanan/coffee break: service charge; Qty ≥ batas → tanpa konfirmasi', () => {
  const { g } = denganCharge(kebL, { min_free_service: 50, service_charge: 200 });
  assert.equal(g.balasAI_('62852', 'Qty : 30\nTggl : 27 des\nJam : 17', kebL).teks, 'Pak Nefrizal, untuk pesanan di bawah 50 kotak ada service charge Rp200.000 (pesan 50 kotak bebas service charge).\n\nKetik *OK* untuk lanjut, atau *B* untuk ubah jumlah.');
  const h = denganCharge(kebL, { min_free_delivery: 50, delivery_charge: 60 });
  assert.match(h.g.balasAI_('62852', 'Qty : 50\nTggl : 27 des\nJam : 17', kebL).teks, /0 Qty 50 kotak/);
});

// (pemilik, 24/12) format ringkasan dengan garis pemisah
test('format ringkasan: "Paket …", garis pemisah antarbagian, petunjuk "angka lain…"', () => {
  const { g } = sampaiForm1(kebL);
  const r = g.balasAI_('62852', '50\n26 des\n11', kebL).teks;
  const G = '-----------------------------------------';
  assert.ok(r.includes([
    'Paket Nasi Kotak Ayam', '0 Qty 50 kotak', G,
    '1 Nasi putih', '2 Ayam bakar padang', '3 Sambal terasi', G,
    '4 📅 Sabtu, 26 Desember 2026', '5 ⏰ Jam 11.00', '6 📍 Pjb2', '7 👤 Penerima: Nefrizal · 62852', G,
    '🎁 Hemat Vika Rp500/pax: -Rp. 25.000,-', '💰 Total Rp. 1.325.000,-', G,
    'mohon di cek dengan seksama setiap baris',
    '*ketik* angka di kiri baris untuk merubah baris tersebut', '',
    'ketik *OK* jika pesanan sudah sesuai, ketik *B* jika batal',
  ].join('\n')), r);
  assert.doesNotMatch(r, /📦/);
});
test('ketik OK setelah ringkasan → "Pesanan sudah kami catat. Mohon transfer DP 50% ke rekening Bank Mandiri 1090031113798 atas nama PT. Katering Sukses Mandiri. Mohon share bukti transfer. Terima kasih 🙏"', () => {
  const { g } = sampaiForm1(kebL);
  g.balasAI_('62852', '50\n26 des\n11', kebL);
  // (pemilik, 25/12) nilai DP disebut; nominal & no rekening di baris sendiri (monospace) supaya mudah disalin
  // (pemilik, 1/1) bukti transfer dikirim lewat link upload (token per pesanan) + footer BATAL/ADMIN
  // DpBackend.js tidak dimuat di harness ini → token & link dari stub (di Apps Script semua file dimuat)
  g.dpSimpanMenunggu_ = () => 'tok12345abcd';
  g.dpLinkUpload_ = tok => 'https://nefrizal.github.io/alima-order/upload-bukti.html?k=' + tok;
  const t = g.balasAI_('62852', 'ok', kebL).teks;
  assert.ok(t.startsWith('Pesanan sudah kami catat.\n\nMohon transfer DP 50% sebesar Rp662.500:\n```662500```\n\n' +
    'ke rekening Bank Mandiri:\n```1090031113798```\na.n. PT. Katering Sukses Mandiri\n\n📎 Setelah transfer, kirim foto bukti transfer lewat link ini (langsung terbaca):\n' +
    'https://nefrizal.github.io/alima-order/upload-bukti.html?k='), t);
  assert.match(t, /\?k=[\w-]{8,}\n\nTerima kasih 🙏\n\n_Ketik \*BATAL\* untuk membatalkan pesanan · \*ADMIN\* untuk dibantu admin\._$/);
});

// (pemilik, 24/12) Qty di bawah minimum order (kolom I tab Paket) → info + ubah qty atau B batal pesan
function denganMin(k) {
  const s = siapkan();
  s.g.masterUntukBalasan_ = () => ({ paket: { 'nasi kotak': [{ nama: 'nasi kotak ayam', harga_default: 27, min_order: 20 }] } });
  s.g.daftarProduk_ = () => ['nasi kotak'];
  s.g.balasAI_('62852', 'Halo', k); tanpaAI(s.g); s.g.balasAI_('62852', '1', k); s.g.balasAI_('62852', '1', k);
  return s;
}
const PESAN_MIN = 'Pesanan minimum 20 kotak.\nKetik jumlah baru (minimal 20 kotak), atau ketik *B* untuk batal pesan.';
test('formulir: Qty di bawah minimum → info minimum; jumlah baru ≥ minimum → lanjut ringkasan', () => {
  const { g, baris } = denganMin(kebL);
  const r = g.balasAI_('62852', 'Qty : 15\nTggl : 26 des\nJam : 13', kebL).teks;
  assert.ok(r.startsWith(PESAN_MIN), r);
  assert.equal(baris.length, 0);
  assert.match(g.balasAI_('62852', '25', kebL).teks, /0 Qty 25 kotak/);
});
test('formulir: Qty di bawah minimum lalu B → pesanan dibatalkan + terima kasih telah menghubungi KSM Catering', () => {
  const { g, baris } = denganMin(kebL);
  g.balasAI_('62852', 'Qty : 15\nTggl : 26 des\nJam : 13', kebL);
  const r = g.balasAI_('62852', 'b', kebL).teks;
  assert.equal(r, 'Baik, pesanan dibatalkan.\nTerima kasih telah menghubungi KSM Catering 🙏');
  assert.equal(baris.length, 0);
  g.balasAIGemini_ = () => { g.AI_RIWAYAT_ = []; return { teks: 'Halo Pak', info: '' }; };
  assert.match(g.balasAI_('62852', 'halo', kebL).teks, /1\. Nasi Kotak/);   // sapa lagi → daftar paket muncul
});
test('ubah Qty dari ringkasan (0) ke bawah minimum → info minimum; B → draft ditandai Batal', () => {
  const { g, baris } = denganMin(kebL);
  g.batalkanDraftAI_ = () => { g.AI_DRAFT_BATAL_UJI_ = 1; return true; };
  g.balasAI_('62852', 'Qty : 30\nTggl : 26 des\nJam : 13', kebL);
  g.balasAI_('62852', '0', kebL);
  assert.equal(g.balasAI_('62852', '15', kebL).teks, PESAN_MIN);
  assert.match(g.balasAI_('62852', 'B', kebL).teks, /^Baik, pesanan dibatalkan/);
  assert.equal(g.AI_DRAFT_BATAL_UJI_, 1);   // penanda dari stub sheet: status draft diubah "Batal"
});

test("batalkanDraftAI_: draft Baru terbaru dari nomor ini (≤ 3 jam, belum ada No Order) → status Batal", () => {
  const { g } = siapkan();
  const set = [];
  const baris = [['h'], [new Date(), 'x', '62852', '', '', '', '', '', '', '', '', '', '', 'Baru', '', '']];
  g.sheetOrderWa_ = () => ({ getLastRow: () => baris.length, getRange: (r, c, n, k) => (k ? { getValues: () => baris.slice(r - 1, r - 1 + n) } : { setValue: v => set.push([r, c, v]) }) });
  assert.equal(g.batalkanDraftAI_('62852'), true);
  assert.deepEqual(JSON.parse(JSON.stringify(set)), [[2, 14, 'Batal']]);
});

test('ubah alamat dari ringkasan → "Mohon ketik lengkap alamat baru."', () => {
  const { g } = sampaiForm1(kebL);
  g.balasAI_('62852', '50\n26 des\n11', kebL);
  assert.equal(g.balasAI_('62852', '6', kebL).teks, 'Mohon ketik lengkap alamat baru.');
});

// (pemilik, 1/1) BATAL bisa diketik kapan saja selama proses pesan; "b" di formulir = batal
test('BATAL di tengah formulir → pesanan dibatalkan; "b" di formulir juga batal', () => {
  for (const kata of ['BATAL', 'batal pesanan', 'gak jadi', 'b']) {
    const { g } = sampaiForm1(kebL);
    assert.equal(g.balasAI_('62852', kata, kebL).teks, 'Baik, pesanan dibatalkan.\nTerima kasih telah menghubungi KSM Catering 🙏', kata);
  }
});

// (pemilik, 1/1) formulir 1 memuat info minimum bebas biaya antar / service charge (kolom tab Paket)
test('formulir 1: info "Bebas biaya antar min. …" & "Bebas service charge min. …"; disalin utuh tetap terbaca', () => {
  const s = siapkan();
  const asli = s.g.infoPaketAI_;
  s.g.infoPaketAI_ = (pr, pk) => Object.assign({}, asli(pr, pk), { min_free_delivery: 50, delivery_charge: 60, min_free_service: 100, service_charge: 200 });
  s.g.balasAI_('62852', 'Halo', kebL); tanpaAI(s.g); s.g.balasAI_('62852', '1', kebL); s.g.balasAI_('62852', '1', kebL);
  const f = s.g.balasAI_('62852', '1', kebL).teks;
  assert.match(f, /Jam : \n\n🚚 Bebas biaya antar min\. 50 kotak \(di bawahnya Rp60\.000\)\n   _hanya biaya pengantaran_\n🧾 Bebas service charge min\. 100 kotak \(di bawahnya Rp200\.000\)\n   _termasuk pengantaran, setting & bongkar alat, dan tenaga servant_\n\n_Atau ketik saja/);
  // pelanggan menyalin formulir beserta baris info → Qty tetap 120 (bukan 50/100 dari baris info)
  const salin = f.replace('Qty : ', 'Qty : 120').replace('Tggl : ', 'Tggl : 26 des').replace('Jam : ', 'Jam : 11');
  const r = s.g.balasAI_('62852', salin, kebL).teks;
  assert.match(r, /0 Qty 120 kotak/);
});
test('formulir 1: biaya tanpa minimum gratis (mis. Sarapan antar Rp60rb, Prasmanan service Rp800rb) → baris tanpa "Bebas"; nilai kosong → tidak tampil', () => {
  const s = siapkan(), info = (pk, inp) => { s.g.infoPaketAI_ = () => pk; return JSON.stringify(s.g.infoBiayaFormAI_(inp)); };
  assert.equal(info({ delivery_charge: 60, min_free_service: 75 }, { produk: 'sarapan', paket: 'nasi lemak' }), JSON.stringify(['🚚 Biaya antar Rp60.000\n   _hanya biaya pengantaran_']));
  assert.equal(info({ service_charge: 800 }, { produk: 'prasmanan', paket: 'prasmanan a' }), JSON.stringify(['🧾 Service charge Rp800.000\n   _termasuk pengantaran, setting & bongkar alat, dan tenaga servant_']));
  assert.equal(info({ min_free_service: 50, service_charge: 200 }, { produk: 'prasmanan', paket: 'prasmanan b' }), JSON.stringify(['🧾 Bebas service charge min. 50 porsi (di bawahnya Rp200.000)\n   _termasuk pengantaran, setting & bongkar alat, dan tenaga servant_']));
  assert.equal(info({ min_free_service: 75 }, { produk: 'pondokan', paket: 'siomay' }), '[]');
});

// (pemilik, 1/1) Wedding: setelah ringkasan di-OK → tanpa DP, diserahkan ke admin sales
test('paket Wedding: OK setelah ringkasan → "admin kami akan mengontak bapak…", tanpa permintaan DP, chat diserahkan', () => {
  const { g } = sampaiForm1(kebL);
  const dipanggil = [];
  g.serahkanKeAdminAI_ = (hp, k, p, alasan) => { dipanggil.push(alasan); return { teks: '', info: 'diserahkan' }; };
  g.dpSimpanMenunggu_ = () => { throw new Error('DP tidak boleh diminta'); };
  g.balasAI_('62852', '50\n26 des\n11', kebL);
  const st = g.ambilUbahAI_('62852'); st.input.paket = 'Wedding (500 pax)'; g.simpanUbahAI_('62852', st);
  const t = g.balasAI_('62852', 'ok', kebL).teks;
  assert.equal(t, 'Pesanan sudah kami catat 🙏\n\nSelanjutnya admin kami akan mengontak bapak untuk koordinasi lebih lanjut. Terima kasih.');
  assert.match(dipanggil[0], /Wedding/);
});
