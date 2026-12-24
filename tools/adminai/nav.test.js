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

test('pilih paket → formulir 1 (Paket+harga/Qty/Tanggal/Jam) → susunan menu rekomendasi + ketik nomor / OK', () => {
  const { g } = siapkan();
  g.balasAI_('62852', 'Halo', keb); tanpaAI(g); g.balasAI_('62852', '1', keb); g.balasAI_('62852', '1', keb);
  assert.match(g.balasAI_('62852', '1', keb).teks, /^Mohon copy pesan ini dan lengkapi datanya :\n\nPaket : Nasi Kotak Ayam — Rp27\.000\nQty : \nTanggal : \nJam : $/);
  const t = g.balasAI_('62852', '100\n26 des\n11', keb).teks;
  assert.match(t, /Nasi Kotak Ayam/);
  assert.match(t, /📦 Nasi Kotak Ayam\n1 Nasi: Nasi putih\n2 Lauk utama: Ayam bakar padang\n3 Sambal: Sambal terasi\n\nketik nomor untuk perubahan item tersebut, atau ketik \*OK\*/);
});

test('di susunan menu, ketik 2 (lauk utama) → pilihan lauk; pilih → menu diperbarui', () => {
  const { g } = siapkan();
  g.balasAI_('62852', 'Halo', keb); tanpaAI(g); g.balasAI_('62852', '1', keb); g.balasAI_('62852', '1', keb); g.balasAI_('62852', '1', keb); g.balasAI_('62852', '100\n26 des\n11', keb);
  assert.match(g.balasAI_('62852', '2', keb).teks, /Pilihan Lauk utama:\n\n1\. Ayam bakar padang ✅\n2\. Ayam goreng kalasan/);
  assert.match(g.balasAI_('62852', '2', keb).teks, /2 Lauk utama: Ayam goreng kalasan/);
});

test('lauk rekomendasi tetap tercatat walau AI tidak menyebut lauk saat catat_order', () => {
  const { g, baris } = siapkan();
  g.balasAI_('62852', 'Halo', keb); tanpaAI(g); g.balasAI_('62852', '1', keb); g.balasAI_('62852', '1', keb); g.balasAI_('62852', '1', keb); g.balasAI_('62852', '100\n26 des\n11', keb);
  g.AI_RIWAYAT_ = null;
  g.jalankanToolAI_('catat_order', { nama: 'N', produk: 'Nasi Kotak', paket: 'Nasi Kotak Ayam', lauk_utama: '', lauk_tambahan: '', sayur: '', sambal: '',
    jumlah_kotak: 50, alamat: 'Pjb2', tgl_jam_antar: '2026-12-24 11:00', perkiraan_total: 0, catatan: '', lauk_utama_dikonfirmasi: false }, '62852', keb);
  assert.equal(baris[0][0].lauk_utama, 'Ayam bakar padang');
});

test('nomor di luar daftar → pesan jelas, daftar tetap aktif (tanpa AI)', () => {
  const { g } = siapkan();
  g.balasAI_('62852', 'Halo', keb); tanpaAI(g);
  assert.match(g.balasAI_('62852', '9', keb).teks, /Nomor 9 tidak ada/);
  assert.match(g.balasAI_('62852', '1', keb).teks, /lauk utama/);
});

test('paket tanpa rincian (nampah) → formulir 1 → langsung formulir 2 (tanpa susunan menu)', () => {
  const { g } = siapkan();
  g.balasAI_('62852', 'Halo', keb); tanpaAI(g); g.balasAI_('62852', '2', keb);
  assert.match(g.balasAI_('62852', '1', keb).teks, /Qty : /);
  assert.match(g.balasAI_('62852', '5\n26 des\n11', keb).teks, /Alamat : \nPenerima : /);
});

test('teks biasa di tengah navigasi → tetap ke AI', () => {
  const { g } = siapkan();
  g.balasAI_('62852', 'Halo', keb);
  let keAI = 0; g.balasAIGemini_ = () => { keAI++; return { teks: 'Bisa Pak', info: '' }; };
  assert.equal(g.balasAI_('62852', 'bisa antar ke tanjung uncang?', keb).teks, 'Bisa Pak');
  assert.equal(keAI, 1);
});

// Paket isi tetap (tumpeng/aqiqah): footer "OK ... 0 untuk kembali"; 0 → daftar paket sebelumnya
test('susunan paket tetap: footer OK / 0 kembali; ketik 0 → kembali ke daftar paket', () => {
  const { g } = siapkan();
  g.slotDefault_ = () => [{ g: 'tumpeng a', p: '', v: 'Nasi Kuning 20 porsi', tetap: true }];
  g.balasAI_('62852', 'Halo', keb); tanpaAI(g); g.balasAI_('62852', '1', keb); g.balasAI_('62852', '1', keb); g.balasAI_('62852', '1', keb);
  const t = g.balasAI_('62852', '100\n26 des\n11', keb).teks;
  assert.match(t, /1 Nasi Kuning 20 porsi\n\nketik \*OK\* bila sudah sesuai, \*0\* untuk kembali ke sebelumnya\./);
  const k = g.balasAI_('62852', '0', keb).teks;
  assert.match(k, /satu lauk utama — harga per kotak:\n\n1\. Nasi Kotak Ayam/);
  assert.match(g.balasAI_('62852', '2', keb).teks, /Paket : Nasi Kotak Ikan Fillet/);   // bisa pilih paket lain
});

test('alur lengkap: paket → formulir 1 → menu → OK → langsung ringkasan (tanpa formulir 2)', () => {
  const { g, baris } = siapkan();
  g.balasAI_('62852', 'Halo', keb); tanpaAI(g); g.balasAI_('62852', '1', keb); g.balasAI_('62852', '1', keb); g.balasAI_('62852', '1', keb);
  assert.match(g.balasAI_('62852', 'Qty : 100\nTanggal : 26 des\nJam : 11', keb).teks, /📦 Nasi Kotak Ayam/);
  const r = g.balasAI_('62852', 'OK', keb).teks;
  assert.match(r, /0 Qty 100 kotak/);
  assert.doesNotMatch(r, /Mohon copy pesan ini/);
  assert.equal(baris.length, 1);
});

// Menu OK → langsung ringkasan; alamat & penerima = order sebelumnya (pelanggan baru: "-")
function sampaiMenu(kebX) {
  const s = siapkan();
  s.g.balasAI_('62852', 'Halo', kebX); tanpaAI(s.g); s.g.balasAI_('62852', '1', kebX); s.g.balasAI_('62852', '1', kebX); s.g.balasAI_('62852', '1', kebX);
  s.g.balasAI_('62852', 'Qty : 45\nTanggal : 26 des\nJam : 10', kebX);
  return s;
}
test('menu OK (pelanggan lama) → langsung ringkasan, alamat & penerima dari order sebelumnya', () => {
  const kebL = { sebutan: 'Bapak', nama: 'Nefrizal', alamatBiasa: 'Pjb2' };
  const { g, baris } = sampaiMenu(kebL);
  const r = g.balasAI_('62852', 'ok', kebL).teks;
  assert.match(r, /0 Qty 45 kotak/);
  assert.match(r, /6 📍 Pjb2\n7 👤 Penerima: Nefrizal · 62852/);
  assert.match(r, /\nketik\n6 untuk merubah alamat\n7 untuk merubah nama dan wa penerima\nangka lain, untuk merubah item yang diinginkan\nketik OK jika pesanan sudah sesuai\n/);
  assert.equal(baris.length, 1);
});
test('menu OK (pelanggan baru) → alamat & penerima "-"; ketik nomornya untuk mengisi', () => {
  const { g } = sampaiMenu(keb);
  const r = g.balasAI_('62852', 'ok', keb).teks;
  assert.match(r, /6 📍 -\n7 👤 Penerima: -/);
  assert.match(g.balasAI_('62852', '6', keb).teks, /alamat/i);
  assert.match(g.balasAI_('62852', 'Tiban Indah', keb).teks, /6 📍 Tiban Indah\n7 👤 Penerima: -/);
});
