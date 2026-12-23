// Alur: lauk utama dipilih → daftar menu bernomor (bisa ubah item, OK) → jumlah → hari → jam → alamat → ringkasan. Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

const SLOTS = [
  { g: 'nasi', p: '', v: 'Nasi putih' }, { g: 'lauk utama', p: 'udang', v: 'Udang goreng tepung' },
  { g: 'tambahan', p: '', v: 'Serut kentang' }, { g: 'sambal', p: '', v: 'Sambal terasi' }, { g: 'buah', p: '', v: 'Jeruk' },
];
function siapkan() {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const p = { GEMINI_API_KEY: 'k' }, cache = {}, baris = [];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; } }) };
  g.CacheService = { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
  g.Utilities = { formatDate: () => '20261223' };
  g.AUTO_REPLY_NOMOR_UJI = []; g.normalizePhone = s => String(s || '').replace(/\D/g, '');
  g.judul_ = s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
  g.slotDefault_ = () => SLOTS.map(s => Object.assign({}, s));
  g.opsiBertahap_ = s => ({ list: ({ sambal: ['Sambal terasi', 'Sambal ijo'] }[s.g] || []).map(n => ({ n })), tahap: 3, adaLagi: false });
  g.sheetOrderWa_ = () => ({ appendRow: r => baris.push(r), getLastRow: () => 1 + baris.length, getRange: () => ({ getValues: () => [], setValues: () => {} }) });
  g.barisOrderWa_ = (w, d, c) => [d, c];
  return { g, cache, baris };
}
const keb = { sebutan: 'Bapak', nama: 'Nefrizal' };
const menu = { produk: 'Nasi Kotak', paket: 'Nasi Kotak Udang', lauk_utama: 'Udang goreng tepung' };

test('tampilkan_menu → daftar menu bernomor TANPA jumlah/tanggal/alamat + ketik nomor / OK', () => {
  const { g } = siapkan();
  g.jalankanToolAI_('tampilkan_menu', menu, '62852', keb);
  const t = g.teksDaftarAI_();
  assert.match(t, /^📦 Nasi Kotak Udang\n1 Nasi: Nasi putih\n2 Lauk utama: Udang goreng tepung\n3 Tambahan: Serut kentang\n4 Sambal: Sambal terasi\n5 Buah: Jeruk\n\nketik nomor untuk perubahan item tersebut, atau ketik \*OK\* bila menu sudah sesuai/);
  assert.doesNotMatch(t, /📅|📍|kotak —/);
});

test('setelah menu: ketik nomor → pilihan; pilih → daftar menu diperbarui (belum dicatat ke Order WA)', () => {
  const { g, baris } = siapkan();
  g.balasAIGemini_ = (hp, ps, k) => { g.AI_RIWAYAT_ = [{ role: 'assistant', content: 'x' }]; g.jalankanToolAI_('tampilkan_menu', menu, hp, k); return { teks: 'Ini menunya Pak:', info: '' }; };
  const r0 = g.balasAI_('62852', '1', keb);
  assert.match(r0.teks, /^Ini menunya Pak:\n\n📦 Nasi Kotak Udang/);
  g.balasAIGemini_ = () => { throw new Error('AI tidak boleh dipanggil'); };
  assert.match(g.balasAI_('62852', '4', keb).teks, /Pilihan Sambal/);
  const r = g.balasAI_('62852', '2', keb).teks;
  assert.match(r, /^📦 Nasi Kotak Udang\n[\s\S]*4 Sambal: Sambal ijo\n5 Buah: Jeruk\n\nketik nomor untuk perubahan item tersebut, atau ketik \*OK\*/);
  assert.doesNotMatch(r, /📅/);
  assert.equal(baris.length, 0);
});

test('OK setelah menu → ke AI (lanjut tanya jumlah); perubahan menu ikut tercatat saat catat_order', () => {
  const { g, baris } = siapkan();
  g.balasAIGemini_ = (hp, ps, k) => { g.AI_RIWAYAT_ = [{ role: 'assistant', content: 'x' }]; g.jalankanToolAI_('tampilkan_menu', menu, hp, k); return { teks: 'Menu:', info: '' }; };
  g.balasAI_('62852', '1', keb);
  g.balasAIGemini_ = () => { throw new Error('AI tidak boleh dipanggil'); };
  g.balasAI_('62852', '4', keb); g.balasAI_('62852', '2', keb);    // sambal → Sambal ijo
  let keAI = 0;
  g.balasAIGemini_ = () => { keAI++; return { teks: 'Berapa jumlah kotaknya, Pak?', info: '' }; };
  assert.equal(g.balasAI_('62852', 'OK', keb).teks, 'Berapa jumlah kotaknya, Pak?');
  assert.equal(keAI, 1);
  // AI mencatat tanpa menyebut sambal → sambal pilihan customer tetap dipakai
  g.AI_RIWAYAT_ = null;
  g.jalankanToolAI_('catat_order', Object.assign({}, menu, { nama: 'Nefrizal', lauk_tambahan: '', sayur: '', sambal: '', jumlah_kotak: 50, alamat: 'Pjb2',
    tgl_jam_antar: '2026-12-24 11:00', perkiraan_total: 0, catatan: '', lauk_utama_dikonfirmasi: true }), '62852', keb);
  assert.equal(baris[0][0].sambal, 'Sambal ijo');
});

// Jumlah harus dijawab customer atas pertanyaan jumlah (bukan angka pilihan lauk/paket)
const isi = o => Object.assign({ nama: 'N', produk: 'Nasi Kotak', paket: 'Nasi Kotak Udang', lauk_utama: 'Udang goreng tepung', lauk_tambahan: '', sayur: '', sambal: '',
  jumlah_kotak: 1, alamat: 'Pjb2', tgl_jam_antar: '2026-12-24 11:00', perkiraan_total: 0, catatan: '', lauk_utama_dikonfirmasi: true }, o || {});

test('catat_order ditolak bila jumlah belum ditanyakan/dijawab (angka "1" = pilihan lauk)', () => {
  const { g, baris } = siapkan();
  g.AI_RIWAYAT_ = [{ role: 'assistant', content: 'Silakan pilih lauk utama: 1. Udang goreng tepung' }, { role: 'user', content: '1' },
    { role: 'assistant', content: 'Mau diantar tanggal dan jam berapa?' }, { role: 'user', content: 'hari kamis jam 11' }];
  g.AI_PESAN_ = 'ya';
  assert.throws(() => g.jalankanToolAI_('catat_order', isi(), '62852', keb), e => /jumlah/.test(e.message) && /tanyakan/i.test(e.message));
  assert.equal(baris.length, 0);
});

test('catat_order diterima bila customer menjawab pertanyaan jumlah', () => {
  const { g, baris } = siapkan();
  g.AI_RIWAYAT_ = [{ role: 'assistant', content: 'Berapa jumlah kotaknya, Pak?' }, { role: 'user', content: '50 kotak' },
    { role: 'assistant', content: 'Diantar hari apa?' }, { role: 'user', content: 'kamis' }];
  g.AI_PESAN_ = 'Pjb2';
  assert.match(g.jalankanToolAI_('catat_order', isi({ jumlah_kotak: 50 }), '62852', keb), /tercatat/);
  assert.equal(baris.length, 1);
});

test('prompt: urutan tampilkan_menu → OK → jumlah → hari → jam → alamat, satu per satu', () => {
  const s = siapkan().g.promptSistemAdmin_();
  assert.match(s, /tampilkan_menu/);
  assert.match(s, /JUMLAH[\s\S]*HARI[\s\S]*JAM[\s\S]*ALAMAT/);
  assert.match(s, /satu pertanyaan per pesan/i);
});

test('tampilkan_menu paket tanpa rincian (nampah 125 kue) → tidak error, tanpa daftar, lanjut tanya jumlah', () => {
  const { g } = siapkan();
  g.slotDefault_ = () => [];
  const r = g.jalankanToolAI_('tampilkan_menu', { produk: 'snack nampah', paket: 'nampah 125 kue', lauk_utama: '' }, '62852', keb);
  assert.equal(g.teksDaftarAI_(), '');
  assert.match(r, /jumlah nampah/i);
});

// Pilih lauk utama dengan nomor → diproses kode (AI kadang lupa memanggil tampilkan_menu)
function denganDaftarLauk(opsi) {
  const s = siapkan();
  s.g.slotDefault_ = () => SLOTS.map(x => Object.assign({}, x));
  s.g.opsiBertahap_ = (sl, th) => sl.g === 'lauk utama'
    ? (th >= 2 ? { list: opsi.map(n => ({ n })), tahap: 2, adaLagi: false } : { list: opsi.slice(0, 2).map(n => ({ n })), tahap: 1, adaLagi: true })
    : { list: [], tahap: 3, adaLagi: false };
  s.g.balasAIGemini_ = (hp, ps, k) => { s.g.AI_RIWAYAT_ = [{ role: 'assistant', content: 'x' }];
    s.g.jalankanToolAI_('menu_default_paket', { produk: 'Nasi Kotak', paket: 'Nasi Kotak Udang', tahap: 1 }, hp, k); return { teks: 'Pilih lauknya:', info: '' }; };
  s.g.balasAI_('62852', '5', keb);
  s.g.balasAIGemini_ = () => { throw new Error('AI tidak boleh dipanggil'); };
  return s;
}

test('ketik nomor lauk → kode langsung kirim susunan menu dengan lauk itu (tanpa AI)', () => {
  const { g } = denganDaftarLauk(['Udang goreng tepung', 'Udang Sambal', 'Udang mentega']);
  const r = g.balasAI_('62852', '2', keb).teks;
  assert.match(r, /Udang Sambal/);
  assert.match(r, /📦 Nasi Kotak Udang\n1 Nasi: Nasi putih\n2 Lauk utama: Udang Sambal/);
  assert.match(r, /atau ketik \*OK\* bila menu sudah sesuai/);
});

test('ketik 0 di daftar lauk → kode kirim pilihan lain (tahap berikutnya)', () => {
  const { g } = denganDaftarLauk(['Udang goreng tepung', 'Udang Sambal', 'Udang mentega']);
  const r = g.balasAI_('62852', '0', keb).teks;
  assert.match(r, /3\. Udang mentega/);
  assert.match(g.balasAI_('62852', '3', keb).teks, /2 Lauk utama: Udang mentega/);
});

test('nomor lauk di luar daftar → pesan jelas, tanpa AI', () => {
  const { g } = denganDaftarLauk(['Udang goreng tepung', 'Udang Sambal']);
  assert.match(g.balasAI_('62852', '9', keb).teks, /Nomor 9 tidak ada/);
});

test('tanggal/jam dijawab singkat ("25", "11") atas pertanyaan tanggal/jam → diterima', () => {
  const { g, baris } = siapkan();
  g.AI_RIWAYAT_ = [{ role: 'assistant', content: 'Berapa jumlah kotaknya?' }, { role: 'user', content: '100' },
    { role: 'assistant', content: 'Untuk hari dan tanggal berapa pengantarannya?' }, { role: 'user', content: '25' },
    { role: 'assistant', content: 'Jam berapa pengantarannya?' }, { role: 'user', content: '11' }];
  g.AI_PESAN_ = 'KDA';
  assert.match(g.jalankanToolAI_('catat_order', isi({ jumlah_kotak: 100, tgl_jam_antar: '2026-12-25 11:00' }), '62852', keb), /tercatat/);
  assert.equal(baris.length, 1);
});

for (const tanya of ['Berapa banyak kotak Nasi Kotak Daging yang ingin Bapak pesan?', 'Mau pesan berapa kotak, Pak?', 'Untuk berapa porsi?', 'Jumlahnya berapa?']) {
  test('jumlah dijawab atas pertanyaan: ' + tanya, () => {
    const { g, baris } = siapkan();
    g.AI_RIWAYAT_ = [{ role: 'assistant', content: tanya }, { role: 'user', content: '100' },
      { role: 'assistant', content: 'Untuk tanggal berapa?' }, { role: 'user', content: '26 des jam 13' }];
    g.AI_PESAN_ = 'ya';
    assert.match(g.jalankanToolAI_('catat_order', isi({ jumlah_kotak: 100, tgl_jam_antar: '2026-12-26 13:00' }), '62852', keb), /tercatat/);
    assert.equal(baris.length, 1);
  });
}
