// Tes penjaga catat_order (gas/AdminAiBackend.js jalankanToolAI_). Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

function siapkan() {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const baris = [];
  g.sheetOrderWa_ = () => ({ appendRow: r => baris.push(r), getLastRow: () => 1 });
  g.barisOrderWa_ = (w, d, c) => [d, c];
  return { g, baris };
}
const lengkap = o => Object.assign({ nama: 'Nefrizal', paket: 'Nasi Kotak Rendang', lauk_utama: 'Rendang', lauk_tambahan: '', sayur: '', sambal: '',
  jumlah_kotak: 10, alamat: 'Pjb2', tgl_jam_antar: '2026-12-22 11:00', perkiraan_total: 285000, catatan: '', lauk_utama_dikonfirmasi: true }, o || {});

test('catat_order lengkap → tercatat', () => {
  const { g, baris } = siapkan();
  assert.match(g.jalankanToolAI_('catat_order', lengkap(), '62852', {}), /tercatat/);
  assert.equal(baris.length, 1);
});

for (const [kasus, ubah, kata] of [
  ['tanggal/jam kosong', { tgl_jam_antar: '' }, /tanggal & jam antar/],
  ['tanggal/jam placeholder', { tgl_jam_antar: ' - ' }, /tanggal & jam antar/],
  ['tanggal/jam "belum"', { tgl_jam_antar: 'belum ditentukan' }, /tanggal & jam antar/],
  ['alamat kosong', { alamat: '' }, /alamat/],
  ['jumlah 0', { jumlah_kotak: 0 }, /jumlah kotak/],
  ['paket kosong', { paket: '' }, /paket/],
  ['lauk utama kosong', { lauk_utama: '' }, /lauk utama/],
  ['lauk utama belum dipilih customer', { lauk_utama_dikonfirmasi: false }, /lauk utama/],
]) {
  test('catat_order ditolak: ' + kasus, () => {
    const { g, baris } = siapkan();
    assert.throws(() => g.jalankanToolAI_('catat_order', lengkap(ubah), '62852', {}), e => kata.test(e.message) && /tanyakan/i.test(e.message));
    assert.equal(baris.length, 0);
  });
}

// Snack / coffee break: paket tanpa lauk utama di tab Menu → lauk utama tidak wajib
test('catat_order snack (menu tanpa lauk utama) → tercatat tanpa lauk utama', () => {
  const { g, baris } = siapkan();
  g.slotDefault_ = () => [{ g: 'snack', p: '', v: 'Risoles' }, { g: 'minuman', p: '', v: 'Teh' }];
  const r = g.jalankanToolAI_('catat_order', lengkap({ produk: 'Snack Kotak', paket: 'Snack Kotak A', lauk_utama: '', lauk_utama_dikonfirmasi: false }), '62852', {});
  assert.match(r, /tercatat/);
  assert.equal(baris.length, 1);
});

test('catat_order coffee break (tidak ada di tab Menu) → tercatat tanpa lauk utama', () => {
  const { g, baris } = siapkan();
  g.slotDefault_ = () => [];
  assert.match(g.jalankanToolAI_('catat_order', lengkap({ produk: 'Coffee Break', paket: 'Coffee Break 1', lauk_utama: '', lauk_utama_dikonfirmasi: false }), '62852', {}), /tercatat/);
  assert.equal(baris.length, 1);
});

test('catat_order nasi kotak (menu punya lauk utama) → tetap wajib lauk utama', () => {
  const { g, baris } = siapkan();
  g.slotDefault_ = () => [{ g: 'lauk utama', p: 'ayam', v: 'Ayam bakar' }];
  assert.throws(() => g.jalankanToolAI_('catat_order', lengkap({ produk: 'Nasi Kotak', paket: 'Nasi Kotak Ayam', lauk_utama: '' }), '62852', {}), /lauk utama/);
  assert.equal(baris.length, 0);
});

test('menu_default_paket snack → item bawaan, tanpa daftar lauk utama, lanjut ke jumlah', () => {
  const { g } = siapkan();
  g.judul_ = s => s.charAt(0).toUpperCase() + s.slice(1);
  g.slotDefault_ = () => [{ g: 'snack', p: '', v: 'Risoles' }];
  const t = g.jalankanToolAI_('menu_default_paket', { produk: 'Snack Kotak', paket: 'Snack Kotak A' }, '62852', {});
  assert.match(t, /tidak punya pilihan lauk utama/);
  assert.match(t, /jumlah/);
  assert.match(t, /Snack: Risoles/);
  assert.equal(g.teksDaftarAI_(), '');
});

// Teks "sudah kami catat" yang menyertai panggilan GAGAL tidak boleh dipakai sebagai jawaban cadangan.
test('teks penyerta tool gagal tidak dipakai', () => {
  const { g } = siapkan();
  const antre = [
    { candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text: 'Pesanan sudah kami catat ya' }, { functionCall: { name: 'catat_order', args: lengkap({ tgl_jam_antar: '' }) } }] } }] },
    { candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text: '' }] } }] },
  ];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k === 'GEMINI_API_KEY' ? 'k' : null) }) };
  g.Utilities = { sleep() {} };
  g.UrlFetchApp = { fetch: () => { const r = antre.shift(); return { getResponseCode: () => 200, getContentText: () => JSON.stringify(r) }; } };
  g.promptSistemAdmin_ = () => 'P'; g.dataMenuUntukAI_ = () => 'M'; g.konteksCustomerAI_ = () => 'C'; g.riwayatChatAI_ = () => [];
  const r = g.balasAIGemini_('62852', '10', {});
  assert.doesNotMatch(r.teks, /sudah kami catat/);
});

// ── Draft dobel: draft Baru dari nomor sama ≤ 3 jam → baris itu diperbarui ──
function lembar(baris) { // baris: array 16 kolom (tanpa header)
  const data = [['header']].concat(baris);
  const ditulis = [], ditambah = [];
  return {
    ditulis, ditambah, data,
    sh: {
      getLastRow: () => data.length,
      getRange: (r, c, n, m) => ({
        getValues: () => data.slice(r - 1, r - 1 + n).map(x => x.slice(c - 1, c - 1 + m)),
        setValues: v => { ditulis.push([r, v[0]]); },
      }),
      appendRow: r => ditambah.push(r),
    },
  };
}
const draft = (menitLalu, hp, status, noOrder) => [new Date(Date.now() - menitLalu * 60000), 'N', "'" + hp, '', 'Paket', '', '', '', '', 10, 'Pjb2', '2026-12-22 11:00', '', status, noOrder || '', 'Dicatat AI'];
function siapkanLembar(baris) {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const L = lembar(baris);
  g.sheetOrderWa_ = () => L.sh;
  g.barisOrderWa_ = (w, d, c) => [w, d.name, "'" + d.phone, '', d.paket, '', '', '', '', d.jumlah, d.alamat, d.tgl_antar, '', 'Baru', '', c];
  g.normalizePhone = s => String(s || '').replace(/\D/g, '');
  return { g, L };
}

test('draft Baru dari nomor sama 60 menit lalu → diperbarui, waktu masuk lama dipertahankan', () => {
  const awal = draft(60, '62852', 'Baru');
  const { g, L } = siapkanLembar([draft(30, '62811', 'Baru'), awal]);
  const r = g.jalankanToolAI_('catat_order', lengkap({ jumlah_kotak: 15 }), '62852', {});
  assert.match(r, /diperbarui/);
  assert.equal(L.ditambah.length, 0);
  assert.equal(L.ditulis.length, 1);
  assert.equal(L.ditulis[0][0], 3);              // baris sheet ke-3 (header + 2)
  assert.equal(L.ditulis[0][1][9], 15);          // jumlah baru
  assert.equal(L.ditulis[0][1][0], awal[0]);     // Waktu Masuk tetap
});

test('draft > 3 jam lalu → baris baru', () => {
  const { g, L } = siapkanLembar([draft(200, '62852', 'Baru')]);
  g.jalankanToolAI_('catat_order', lengkap(), '62852', {});
  assert.equal(L.ditambah.length, 1);
  assert.equal(L.ditulis.length, 0);
});

test('draft sudah diproses tim (status bukan Baru / ada No Order) → baris baru', () => {
  const a = siapkanLembar([draft(10, '62852', 'Diproses')]);
  a.g.jalankanToolAI_('catat_order', lengkap(), '62852', {});
  assert.equal(a.L.ditambah.length, 1);
  const b = siapkanLembar([draft(10, '62852', 'Baru', 'ORD-1')]);
  b.g.jalankanToolAI_('catat_order', lengkap(), '62852', {});
  assert.equal(b.L.ditambah.length, 1);
});

test('nomor lain → baris baru', () => {
  const { g, L } = siapkanLembar([draft(10, '62811', 'Baru')]);
  g.jalankanToolAI_('catat_order', lengkap(), '62852', {});
  assert.equal(L.ditambah.length, 1);
});

test('nama brand ke pelanggan: KSM Catering, bukan Alima', () => {
  const { g } = siapkan();
  const p = g.promptSistemAdmin_();
  assert.match(p, /KSM Catering/);
  assert.doesNotMatch(p, /Alima/);
  assert.doesNotMatch(JSON.stringify(g.toolsGemini_()), /Alima/);
});

test('menu_default_paket: menu default per slot + pilihan pengganti', () => {
  const { g } = siapkan();
  g.slotDefault_ = (produk, paket) => (produk === 'Nasi Kotak' && paket === 'Nasi Kotak Ayam + Ikan' ? [
    { g: 'lauk utama', p: 'ayam', v: 'Ayam bakar' }, { g: 'lauk utama', p: 'ikan', v: 'Ikan fillet asam manis' }, { g: 'sayur', p: '', v: 'Capcay' }] : []);
  g.opsiBertahap_ = s => ({ list: ({ ayam: [{ n: 'Ayam bakar' }, { n: 'Ayam goreng' }], ikan: [{ n: 'Ikan fillet asam manis' }, { n: 'Ikan balado' }] }[s.p] || [{ n: 'Capcay' }, { n: 'Tumis buncis' }]), tahap: 3, adaLagi: false });
  g.judul_ = s => s.charAt(0).toUpperCase() + s.slice(1);
  const t = g.jalankanToolAI_('menu_default_paket', { produk: 'Nasi Kotak', paket: 'Nasi Kotak Ayam + Ikan', tahap: 1 }, '62852', {});
  assert.match(t, /\*Lauk utama \(ayam\)\*\n1\. Ayam bakar \(rekomendasi\)\n2\. Ayam goreng/);   // bernomor, bersambung per protein
  assert.match(t, /\*Lauk utama \(ikan\)\*\n3\. Ikan fillet asam manis \(rekomendasi\)\n4\. Ikan balado/);
  assert.match(t, /Sayur: Capcay/);
  assert.doesNotMatch(t, /Tumis buncis/);                       // selain lauk utama: default saja, tidak ditawarkan
  assert.ok(t.indexOf('Ayam goreng') < t.indexOf('Sayur: Capcay')); // lauk utama ditanya dulu
  assert.match(t, /tunggu customer memilih/i);
});

test('menu_default_paket: paket tidak dikenal → pesan jelas', () => {
  const { g } = siapkan();
  g.slotDefault_ = () => [];
  assert.match(g.jalankanToolAI_('menu_default_paket', { produk: 'X', paket: 'Y' }, '62852', {}), /tidak ditemukan/i);
});

// Tanggal/jam tidak boleh dikarang AI: harus pernah disebut customer di percakapan
test('catat_order ditolak bila customer belum pernah menyebut tanggal/jam', () => {
  const { g, baris } = siapkan();
  g.AI_RIWAYAT_ = [{ role: 'user', content: 'Halo' }, { role: 'assistant', content: 'pilih' }, { role: 'user', content: 'Y' }, { role: 'user', content: '1' }];
  g.AI_PESAN_ = '50';
  assert.throws(() => g.jalankanToolAI_('catat_order', lengkap(), '62852', {}), e => /tanggal & jam/.test(e.message) && /tanyakan/i.test(e.message));
  assert.equal(baris.length, 0);
});

for (const kata of ['besok jam 11', 'kamis siang', '24/12 jam 12', 'tgl 24 des', '11.30', 'lusa']) {
  test('catat_order diterima bila customer menyebut waktu: ' + kata, () => {
    const { g, baris } = siapkan();
    g.AI_RIWAYAT_ = [{ role: 'user', content: 'Halo selamat pagi' }, { role: 'assistant', content: 'Berapa jumlah kotaknya?' }, { role: 'user', content: '10' }, { role: 'user', content: kata }];
    g.AI_PESAN_ = 'Pjb2';
    assert.match(g.jalankanToolAI_('catat_order', lengkap(), '62852', {}), /tercatat/);
    assert.equal(baris.length, 1);
  });
}

test('catat_order: isian placeholder ("-", "Sambal") dikosongkan → pakai default', () => {
  const { g, baris } = siapkan();
  g.jalankanToolAI_('catat_order', lengkap({ lauk_tambahan: '-', sambal: 'Sambal', sayur: 'default' }), '62852', {});
  const d = baris[0][0];
  assert.equal(d.lauk_tambahan, ''); assert.equal(d.sambal, ''); assert.equal(d.sayur, '');
});
