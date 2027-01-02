// Model praktis: AI menampilkan daftar bernomor dari tab Paket (jenis paket → paket + harga). Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

const PAKET = {
  'nasi kotak': [{ nama: 'nasi kotak ayam', harga_default: 25 }, { nama: 'nasi kotak ayam + ikan', harga_default: 28.5 }, { nama: 'nasi kotak ayam+ikan fillet+daging', harga_default: 35 }],
  'prasmanan': [{ nama: 'prasmanan a', harga_default: 45 }],
  'snack kotak': [{ nama: '', harga_default: 0 }], // tanpa nama paket → tidak tampil
  'custom': [{ nama: 'custom', harga_default: 0 }],
};
function siapkan(prop) {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const p = Object.assign({ GEMINI_API_KEY: 'k' }, prop);
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; } }) };
  g.Utilities = { formatDate: () => '20261223' };
  g.AUTO_REPLY_NOMOR_UJI = []; g.normalizePhone = s => String(s || '').replace(/\D/g, '');
  g.judul_ = s => String(s || '').replace(/\b\w/g, c => c.toUpperCase());
  g.masterUntukBalasan_ = () => ({ paket: PAKET });
  g.daftarProduk_ = () => Object.keys(PAKET).filter(k => PAKET[k].some(x => x.nama));
  return g;
}

test('tampilkan_daftar tanpa produk → jenis paket bernomor sesuai urutan tab Paket', () => {
  const g = siapkan();
  const r = g.jalankanToolAI_('tampilkan_daftar', { produk: '' }, '62852', {});
  const t = g.teksDaftarAI_();
  assert.match(t, /1\. Nasi Kotak\n2\. Prasmanan\n3\. Custom/);
  assert.doesNotMatch(t, /Snack Kotak/);
  assert.match(t, /[Kk]etik \*?nomor/);
  assert.match(r, /1\. Nasi Kotak/);           // AI tahu arti tiap nomor
  assert.match(r, /jangan mengulang daftar/i);
});

test('tampilkan_daftar Nasi Kotak → pilih jumlah lauk utama dulu (1/2/3)', () => {
  const g = siapkan();
  const r = g.jalankanToolAI_('tampilkan_daftar', { produk: 'Nasi Kotak', jumlah_lauk: 0 }, '62852', {});
  const t = g.teksDaftarAI_();
  assert.match(t, /\*Nasi Kotak\*[^\n]*\n\n1\. Satu lauk utama\n2\. Dua lauk utama\n3\. Tiga lauk utama/);
  assert.doesNotMatch(t, /Rp/);
  assert.match(r, /jumlah_lauk/);                // AI diberi tahu langkah berikutnya
});

test('tampilkan_daftar Nasi Kotak + jumlah_lauk → paket sesuai jumlah lauk (hitung "+"), bernomor + harga', () => {
  const g = siapkan();
  g.jalankanToolAI_('tampilkan_daftar', { produk: 'Nasi Kotak', jumlah_lauk: 1 }, '62852', {});
  assert.match(g.teksDaftarAI_(), /1\. Nasi Kotak Ayam — Rp25\.000\n\n/);
  assert.doesNotMatch(g.teksDaftarAI_(), /Ikan/);
  g.jalankanToolAI_('tampilkan_daftar', { produk: '1', jumlah_lauk: 2 }, '62852', {});
  assert.match(g.teksDaftarAI_(), /1\. Nasi Kotak Ayam \+ Ikan — Rp28\.500/);
  g.jalankanToolAI_('tampilkan_daftar', { produk: 'Nasi Kotak', jumlah_lauk: 3 }, '62852', {});
  assert.match(g.teksDaftarAI_(), /1\. Nasi Kotak Ayam\+ikan Fillet\+daging — Rp35\.000/i);
});

test('jumlah lauk dihitung dari bagian yg berisi lauk; paket tanpa lauk langsung bernomor lanjutan (tanpa "Paket lainnya")', () => {
  const g = siapkan();
  g.masterUntukBalasan_ = () => ({ paket: { 'prasmanan': [
    { nama: 'prasmanan ayam', harga_default: 34 }, { nama: 'prasmanan ayam+ikan fillet', harga_default: 45 },
    { nama: 'prasmanan C+ + Aqua Botol Kaca', harga_default: 66 }, { nama: 'Takjil', harga_default: 35 }] } });
  g.daftarProduk_ = () => ['prasmanan'];
  const cache = {}; g.CacheService = { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
  g.jalankanToolAI_('tampilkan_daftar', { produk: 'prasmanan', jumlah_lauk: 0 }, '62852', {});
  // (pemilik, 2/1) tak perlu dipisah: paket tanpa lauk utama langsung jadi nomor 3, 4, …
  assert.match(g.teksDaftarAI_(), /1\. Satu lauk utama\n2\. Dua lauk utama\n3\. Prasmanan C\+ \+ Aqua Botol Kaca — Rp66\.000\n4\. Takjil — Rp35\.000\n\nSilakan pilih nomornya\./);
  assert.doesNotMatch(g.teksDaftarAI_(), /Paket lainnya/);
  // ketik 4 → langsung formulir paket Takjil
  const st = g.ambilUbahAI_('62852');
  assert.equal(st.tahap, 'jumlahlauk');
  const r = g.prosesNavAI_('62852', st, '4', {});
  assert.match(r.info, /paket Takjil → formulir 1/);
  assert.match(r.teks, /Paket : Takjil/);
  g.jalankanToolAI_('tampilkan_daftar', { produk: 'prasmanan', jumlah_lauk: 2 }, '62852', {});
  assert.doesNotMatch(g.teksDaftarAI_(), /Aqua/);
  g.jalankanToolAI_('tampilkan_daftar', { produk: 'prasmanan', jumlah_lauk: 3 }, '62852', {});
  assert.match(g.teksDaftarAI_(), /1\. Prasmanan C\+ \+ Aqua Botol Kaca — Rp66\.000/);
});

test('tampilkan_daftar produk tanpa variasi jumlah lauk → langsung daftar paket', () => {
  const g = siapkan();
  g.jalankanToolAI_('tampilkan_daftar', { produk: '2', jumlah_lauk: 0 }, '62852', {});
  assert.match(g.teksDaftarAI_(), /1\. Prasmanan A — Rp45\.000/);
});

test('tool tampilkan_daftar punya parameter jumlah_lauk (wajib)', () => {
  const t = require('vm').runInContext('TOOLS_AI_.find(x => x.name === "tampilkan_daftar").input_schema', siapkan());
  assert.ok(t.required.includes('jumlah_lauk'));
  assert.equal(t.properties.jumlah_lauk.type, 'integer');
});

test('tampilkan_daftar produk tak dikenal → error berisi daftar yang benar', () => {
  const g = siapkan();
  assert.throws(() => g.jalankanToolAI_('tampilkan_daftar', { produk: 'pizza' }, '62852', {}), /tidak ada.*Nasi Kotak/s);
});

test('balasAI_: sapaan AI + daftar susunan kode; baris bernomor buatan AI dibuang (tidak dobel)', () => {
  const g = siapkan();
  g.balasAIGemini_ = (hp, pesan, k) => {
    g.jalankanToolAI_('tampilkan_daftar', { produk: '' }, hp, k);
    return { teks: 'Halo Pak Nefrizal, silakan pilih jenis paketnya 😊\n1. Nasi Kotak\n2. Prasmanan', info: '' };
  };
  const r = g.balasAI_('62852', 'mau pesan', {});
  assert.match(r.teks, /^Halo Pak Nefrizal, silakan pilih jenis paketnya 😊\n\n/);
  assert.equal((r.teks.match(/Nasi Kotak/g) || []).length, 1);
  assert.match(r.teks, /3\. Custom/);
});

test('balasAI_: AI tanpa teks / gagal setelah daftar → daftar tetap terkirim', () => {
  const g = siapkan();
  g.balasAIGemini_ = (hp, pesan, k) => { g.jalankanToolAI_('tampilkan_daftar', { produk: '' }, hp, k); return { teks: '', info: 'Gemini: jawaban kosong' }; };
  assert.match(g.balasAI_('62852', 'mau pesan', {}).teks, /^Silakan pilih/);
});

test('balasAI_: daftar tidak terbawa ke pesan berikutnya', () => {
  const g = siapkan();
  g.balasAIGemini_ = (hp, pesan, k) => { g.jalankanToolAI_('tampilkan_daftar', { produk: '' }, hp, k); return { teks: 'Halo', info: '' }; };
  g.balasAI_('62852', 'halo', {});
  g.balasAIGemini_ = () => ({ teks: 'Siap', info: '' });
  assert.equal(g.balasAI_('62852', 'ok', {}).teks, 'Siap');
});

test('menu_default_paket → pilihan lauk utama bernomor dari tab Menu (default nomor 1), ikut terkirim', () => {
  const g = siapkan();
  g.slotDefault_ = () => [{ g: 'nasi', p: '', v: 'Nasi putih' }, { g: 'lauk utama', p: 'ayam', v: 'Ayam bakar' }, { g: 'sayur', p: '', v: 'Buncis' }];
  g.opsiBertahap_ = (s, th) => th >= 2 ? { list: [{ n: 'Ayam bakar' }, { n: 'Ayam goreng' }, { n: 'Rendang' }], tahap: 3, adaLagi: false }
    : { list: [{ n: 'Ayam bakar' }, { n: 'Ayam goreng' }], tahap: 1, adaLagi: true };
  const r = g.jalankanToolAI_('menu_default_paket', { produk: 'nasi kotak', paket: 'nasi kotak ayam', tahap: 1 }, '62852', {});
  const t = g.teksDaftarAI_();
  assert.match(t, /1\. Ayam bakar \(rekomendasi\)\n2\. Ayam goreng\n0\. Pilihan lain/);   // tahap 1 = rekomendasi (y1)
  assert.doesNotMatch(t, /Rendang/);
  assert.match(t, /\*0\* untuk pilihan lain/);
  assert.match(r, /2\. Ayam goreng/);
  assert.match(r, /tahap: 2/);                  // AI diberi tahu cara membuka tahap berikutnya
  assert.match(r, /Buncis/);
});

test('menu_default_paket tahap 2 → daftar lebih lengkap, tanpa "0. Pilihan lain" bila sudah semua', () => {
  const g = siapkan();
  g.slotDefault_ = () => [{ g: 'lauk utama', p: 'ayam', v: 'Ayam bakar' }];
  g.opsiBertahap_ = (s, th) => th >= 2 ? { list: [{ n: 'Ayam bakar' }, { n: 'Ayam goreng' }, { n: 'Rendang' }], tahap: 3, adaLagi: false }
    : { list: [{ n: 'Ayam bakar' }, { n: 'Ayam goreng' }], tahap: 1, adaLagi: true };
  g.jalankanToolAI_('menu_default_paket', { produk: 'nasi kotak', paket: 'nasi kotak ayam', tahap: 2 }, '62852', {});
  const t = g.teksDaftarAI_();
  assert.match(t, /1\. Ayam bakar \(rekomendasi\)\n2\. Ayam goreng\n3\. Rendang/);
  assert.doesNotMatch(t, /Pilihan lain/);
});

test('tool menu_default_paket punya parameter tahap (wajib)', () => {
  const g = siapkan();
  const t = require('vm').runInContext('TOOLS_AI_.find(x => x.name === "menu_default_paket").input_schema', g);
  assert.ok(t.required.includes('tahap'));
  assert.equal(t.properties.tahap.type, 'integer');
});

test('prompt: daftar bernomor di awal & jawaban angka = nomor dari daftar terakhir', () => {
  const s = siapkan().promptSistemAdmin_();
  assert.match(s, /tampilkan_daftar/);
  assert.match(s, /angka/);
});

// Sapaan pertama selalu berisi daftar jenis paket (disusun kode, tidak bergantung AI)
test('sapaan "Halo" → daftar jenis paket ikut terkirim walau AI tidak memanggil tool', () => {
  const g = siapkan();
  g.balasAIGemini_ = () => { g.AI_RIWAYAT_ = [{ role: 'user', content: 'x' }, { role: 'assistant', content: 'y' }]; return { teks: 'Halo Pak Nefrizal! Mau pesan seperti biasa? 😊', info: '' }; };
  const r = g.balasAI_('62852', 'Halo', {});
  assert.match(r.teks, /^Halo Kak[^\n]*Vika di sini, Virtual Asisten KSM Katering[\s\S]*hemat Rp500\/pax[\s\S]*\n\nSilakan pilih jenis paket/);
  assert.match(r.teks, /1\. Nasi Kotak\n2\. Prasmanan\n3\. Custom/);
});

test('pesan pertama percakapan (belum ada balasan) → daftar jenis paket ikut terkirim', () => {
  const g = siapkan();
  g.balasAIGemini_ = () => { g.AI_RIWAYAT_ = []; return { teks: 'Halo Kak, ada yang bisa dibantu?', info: '' }; };
  assert.match(g.balasAI_('62852', 'mau tanya dong', {}).teks, /1\. Nasi Kotak/);
});

test('di tengah percakapan, bukan sapaan → tidak ada daftar tambahan', () => {
  const g = siapkan();
  g.balasAIGemini_ = () => { g.AI_RIWAYAT_ = [{ role: 'user', content: 'halo' }, { role: 'assistant', content: 'pilih' }]; return { teks: 'Untuk berapa kotak?', info: '' }; };
  assert.equal(g.balasAI_('62852', '1', {}).teks, 'Untuk berapa kotak?');
});

test('AI gagal (teks kosong + error) di tengah percakapan → tidak dipaksa daftar (lanjut kata kunci)', () => {
  const g = siapkan();
  g.balasAIGemini_ = () => { g.AI_RIWAYAT_ = [{ role: 'assistant', content: 'pilih' }]; return { teks: '', info: 'Gemini: HTTP 429' }; };
  assert.equal(g.balasAI_('62852', '1', {}).teks, '');
});

test('pesan pertama tapi AI menyerahkan ke tim (komplain) → tanpa daftar', () => {
  const g = siapkan();
  g.kirimPeringatanAdmin_ = () => '';
  g.balasAIGemini_ = (hp, pesan, k) => { g.AI_RIWAYAT_ = []; g.jalankanToolAI_('serahkan_ke_tim', { alasan: 'komplain' }, hp, k); return { teks: 'Mohon maaf Pak, admin kami segera membalas 🙏', info: '' }; };
  assert.equal(g.balasAI_('62852', 'nasinya basi kemarin', {}).teks, 'Mohon maaf Pak, admin kami segera membalas 🙏');
});

test('tampilkan_daftar Snack Nampah → "harga per nampah"', () => {
  const g = siapkan();
  g.masterUntukBalasan_ = () => ({ paket: { 'snack nampah': [{ nama: 'snack nampah a', harga_default: 150 }] } });
  g.daftarProduk_ = () => ['snack nampah'];
  g.jalankanToolAI_('tampilkan_daftar', { produk: '1' }, '62852', {});
  assert.match(g.teksDaftarAI_(), /Snack Nampah\* — harga per nampah:\n\n1\. Snack Nampah A — Rp150\.000/);
});

test('daftar jumlah lauk ditutup "Silakan pilih nomornya."', () => {
  const g = siapkan();
  g.jalankanToolAI_('tampilkan_daftar', { produk: 'Nasi Kotak', jumlah_lauk: 0 }, '62852', {});
  assert.match(g.teksDaftarAI_(), /\n\nSilakan pilih nomornya\.$/);
  assert.doesNotMatch(g.teksDaftarAI_(), /Ketik/);
});

test('daftar jumlah lauk menampilkan "Minimum order = …" dari kolom I tab Paket', () => {
  const g = siapkan();
  g.masterUntukBalasan_ = () => ({ paket: { 'nasi kotak': [
    { nama: 'nasi kotak ayam', harga_default: 27, min_order: 20 }, { nama: 'nasi kotak ayam + ikan', harga_default: 38, min_order: 20 }] } });
  g.daftarProduk_ = () => ['nasi kotak'];
  g.jalankanToolAI_('tampilkan_daftar', { produk: 'nasi kotak', jumlah_lauk: 0 }, '62852', {});
  assert.match(g.teksDaftarAI_(), /mau berapa lauk utama\?\nMinimum order = 20 kotak\n\n1\. Satu lauk utama/);
});
test('minimum order berbeda antar paket → rentang; kosong → tanpa baris', () => {
  const g = siapkan();
  g.masterUntukBalasan_ = () => ({ paket: { 'prasmanan': [
    { nama: 'prasmanan ayam', harga_default: 34, min_order: 50 }, { nama: 'prasmanan ayam+ikan fillet', harga_default: 45, min_order: 100 }] } });
  g.daftarProduk_ = () => ['prasmanan'];
  g.jalankanToolAI_('tampilkan_daftar', { produk: 'prasmanan', jumlah_lauk: 0 }, '62852', {});
  assert.match(g.teksDaftarAI_(), /Minimum order = 50–100 porsi/);
  const h = siapkan();
  h.jalankanToolAI_('tampilkan_daftar', { produk: 'Nasi Kotak', jumlah_lauk: 0 }, '62852', {});
  assert.doesNotMatch(h.teksDaftarAI_(), /Minimum/);
});
