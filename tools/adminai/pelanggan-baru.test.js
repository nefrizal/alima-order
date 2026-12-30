// Nomor WA belum ada di tab Pelanggan → formulir data diri dulu, baru daftar jenis paket. Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

function siapkan() {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const p = { GEMINI_API_KEY: 'k' }, cache = {}, disimpan = [];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; } }) };
  g.CacheService = { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
  g.Utilities = { formatDate: (d, tz, f) => (f === 'H' ? '19' : '20261224') };
  g.AUTO_REPLY_NOMOR_UJI = [];
  g.normalizePhone = s => { let x = String(s || '').replace(/\D/g, ''); if (x.startsWith('0')) x = '62' + x.slice(1); return x; };
  g.judul_ = s => String(s || '').replace(/\b\w/g, c => c.toUpperCase());
  g.daftarProduk_ = () => ['nasi kotak', 'prasmanan'];
  g.sebutanDariGender_ = v => ({ 'bp.': 'Bapak', bu: 'Ibu', kak: 'Kak', abang: 'Abang' })[v] || 'Kak';
  g.addCustomerObj = d => { disimpan.push(d); return { success: true }; };
  g.balasAIGemini_ = () => { throw new Error('AI tidak boleh dipanggil'); };
  return { g, disimpan };
}
const baru = () => ({ dikenal: false, diPelanggan: false, nama: '', sebutan: 'Kak' });

test('pesan pertama dari nomor tak terdaftar → formulir data pelanggan', () => {
  const { g } = siapkan();
  const t = g.balasAI_('6281200', 'Halo', baru()).teks;
  assert.equal(t, 'Terima kasih telah menghubungi KSM Catering 🙏\nNo WA kakak belum ada dalam database kami.\n' +
    'Mohon bantu kami mengenal kakak dengan men-copy dan mengisi data berikut:\n\nNama : \nSapaan (bapak/ibu/abang/kakak) : \nPerusahaan/institusi : ');
});

test('formulir terisi → disimpan ke tab Pelanggan, lalu sapaan + daftar jenis paket', () => {
  const { g, disimpan } = siapkan();
  const k = baru();
  g.balasAI_('6281200', 'Halo', k);
  const t = g.balasAI_('6281200', 'Terima kasih telah menghubungi KSM Catering 🙏\nNama : nefrizal\nSapaan (bapak/ibu/abang/kakak) : bapak\nPerusahaan/institusi : PT ABC\nNo WA : ', k).teks;
  assert.equal(disimpan.length, 1);
  assert.equal(disimpan[0].nama, 'Nefrizal');
  assert.equal(disimpan[0].gender, 'bp.');
  assert.equal(disimpan[0].nama_instansi, 'PT ABC');
  assert.equal(disimpan[0].no_hp, '6281200');
  assert.equal(disimpan[0].id, '6281200');
  assert.match(t, /^Halo Pak Nefrizal, selamat malam! Vika di sini, Virtual Asisten KSM Katering\. Ada yang bisa kami bantu untuk pesanan katering hari ini\? 😊\n\n🎁 Pesan lewat Vika sampai pembayaran selesai, \*hemat Rp500\/pax\* untuk Nasi Kotak, Prasmanan, Coffee Break & Aqiqah\.\n\nSilakan pilih jenis paket KSM Catering:\n\n1\. Nasi Kotak\n2\. Prasmanan/);
  assert.equal(g.ambilUbahAI_('6281200').tahap, 'jenis'); // angka berikutnya = navigasi jenis paket
});

test('no WA selalu nomor pengirim, walau customer menulis nomor lain', () => {
  const { g, disimpan } = siapkan();
  g.balasAI_('6281200', 'Halo', baru());
  g.balasAI_('6281200', 'Nama : Rina\nSapaan : ibu\nPerusahaan/institusi : -\nNo WA : 0813 1111 2222', baru());
  assert.equal(disimpan[0].no_hp, '6281200');
  assert.equal(disimpan[0].gender, 'bu');
  assert.equal(disimpan[0].nama_instansi, '');
});

test('nama atau sapaan kosong/tak dikenal → diminta lengkapi, belum disimpan', () => {
  const { g, disimpan } = siapkan();
  g.balasAI_('6281200', 'Halo', baru());
  const t = g.balasAI_('6281200', 'Nama : Budi\nSapaan : om', baru()).teks;
  assert.equal(disimpan.length, 0);
  assert.match(t, /^Mohon lengkapi sapaan \(bapak\/ibu\/abang\/kakak\)\./);
  assert.match(t, /Nama : \n/);
});

test('nomor sudah terdaftar (diPelanggan tidak false) → tidak ada formulir', () => {
  const { g } = siapkan();
  g.balasAIGemini_ = () => ({ teks: 'Halo Pak', info: '' });
  assert.doesNotMatch(g.balasAI_('6281200', 'Halo', { sebutan: 'Bapak', nama: 'X' }).teks, /database/);
});

test.skip('nomor uji 085272739729 (sudah dikenal) → tetap dapat formulir, data tidak disimpan', () => {
  const { g, disimpan } = siapkan();
  const k = { sebutan: 'Bapak', nama: 'Nefrizal', diPelanggan: true };
  assert.match(g.balasAI_('6285272739729', 'Halo', k).teks, /belum ada dalam database/);
  const r = g.balasAI_('6285272739729', 'Nama : Coba\nSapaan : abang\nPerusahaan/institusi : -', k);
  assert.equal(disimpan.length, 0);
  assert.match(r.info, /UJI/);
  assert.match(r.teks, /^Halo Abang Coba/);
});

test('sesi formulir tertinggal, nomor sudah terdaftar → tidak minta lengkapi, lanjut sapaan biasa', () => {
  const { g } = siapkan();
  g.balasAI_('6281200', 'Halo', baru());
  g.balasAIGemini_ = () => ({ teks: 'Halo Pak Nefrizal, selamat datang kembali!', info: '' });
  const t = g.balasAI_('6281200', 'Halo', { sebutan: 'Bapak', nama: 'Nefrizal', diPelanggan: true }).teks;
  assert.doesNotMatch(t, /Mohon lengkapi/);
  assert.match(t, /^Halo Pak Nefrizal[^\n]*Vika di sini[\s\S]*1\. Nasi Kotak/);
});
