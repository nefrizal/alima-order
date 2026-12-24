// Setelah OK di susunan menu: jumlah → hari/tanggal → jam → alamat diproses kode (tanpa Gemini), lalu ringkasan.
// Setelah ringkasan: ok / pesan lain < 2 menit → "Terima kasih …, mohon tunggu konfirmasi dari tim kami". Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

const PAKET = { 'nasi kotak': [{ nama: 'nasi kotak ayam', harga_default: 27 }] };
function siapkan() {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const p = { GEMINI_API_KEY: 'k' }, cache = {}, baris = [];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; } }) };
  g.CacheService = { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
  g.Utilities = { formatDate: (d, tz, f) => f === 'yyyy-MM-dd' ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : '20261223' };
  g.AUTO_REPLY_NOMOR_UJI = []; g.normalizePhone = s => String(s || '').replace(/\D/g, '');
  g.judul_ = s => String(s || '').replace(/\b\w/g, c => c.toUpperCase());
  g.masterUntukBalasan_ = () => ({ paket: PAKET });
  g.daftarProduk_ = () => Object.keys(PAKET);
  g.slotDefault_ = () => [{ g: 'nasi', p: '', v: 'Nasi putih' }, { g: 'lauk utama', p: 'ayam', v: 'Ayam bakar padang' }];
  g.opsiBertahap_ = () => ({ list: [], tahap: 2, adaLagi: false });
  g.parseTgl_ = t => /26/.test(t) ? new Date(2026, 11, 26) : /besok/.test(t) ? new Date(2026, 11, 24) : null;
  g.parseJam_ = t => { const m = String(t).match(/(\d{1,2})(?:[.:](\d{2}))?/); if (!m) return ''; let j = +m[1]; if (/sore|malam/.test(t) && j < 12) j += 12; return String(j).padStart(2, '0') + ':' + (m[2] || '00'); };
  g.sheetOrderWa_ = () => ({ appendRow: r => baris.push(r), getLastRow: () => 1 + baris.length, getRange: () => ({ getValues: () => [], setValues: () => {} }) });
  g.barisOrderWa_ = (w, d, c) => [d, c];
  // langsung ke susunan menu (navigasi paket)
  g.balasAIGemini_ = () => { g.AI_RIWAYAT_ = []; return { teks: 'Halo', info: '' }; };
  g.balasAI_('62852', 'Halo', keb);
  g.balasAIGemini_ = () => { throw new Error('AI tidak boleh dipanggil'); };
  g.balasAI_('62852', '1', keb);   // jenis: nasi kotak (1 jumlah lauk saja → langsung daftar paket)
  // susunan menu tanpa formulir 1 (jalur AI tampilkan_menu) → setelah OK: formulir lengkap 5 kolom (alur nomor diuji di nav.test.js)
  g.jalankanToolAI_('tampilkan_menu', { produk: 'nasi kotak', paket: 'nasi kotak ayam', lauk_utama: '' }, '62852', keb);
  return { g, baris };
}
const keb = { sebutan: 'Bapak', nama: 'Nefrizal', alamatBiasa: 'Pjb2' };
const balas = (g, t) => g.balasAI_('62852', t, keb).teks;

test('OK di susunan menu → kode kirim formulir Qty/Hari/Jam/Alamat/Penerima (tanpa AI)', () => {
  const { g } = siapkan();
  assert.match(balas(g, 'OK'), /^Mohon copy pesan ini dan lengkapi datanya :\n\nPaket : Nasi Kotak Ayam\nQty : \nHari : \nJam : \nAlamat : \nPenerima : \n\nAlamat: ketik "=" jika alamat sama dengan order sebelumnya \(Pjb2\)\. Pengantaran hanya wilayah Kota Batam\.\nPenerima: tulis nama & no HP, atau ketik "=" jika penerima adalah pemesan sendiri$/);
});

test('jumlah → hari/tanggal → jam → alamat → ringkasan & draft tercatat', () => {
  const { g, baris } = siapkan();
  balas(g, 'ok');
  assert.match(balas(g, '100'), /Hari : /);
  assert.match(balas(g, '26 des'), /Jam : /);
  const a = balas(g, 'jam 3 sore');
  assert.match(a, /Alamat : /); assert.match(a, /=.*Pjb2/s);
  assert.match(balas(g, '1'), /Penerima : /);
  const r = balas(g, '=');
  assert.match(r, /📦 Nasi Kotak Ayam\n0 Qty 100 kotak/);
  assert.match(r, /📅 Sabtu, 26 Desember 2026\n\d+ ⏰ Jam 15\.00/);
  assert.match(r, /📍 Pjb2/);
  assert.match(r, /💰 Total Rp\. 2\.700\.000,-/);
  assert.equal(baris.length, 1);
  assert.equal(baris[0][0].lauk_utama, 'Ayam bakar padang');
});

test('jawaban tak terbaca → ditanya ulang dengan contoh', () => {
  const { g } = siapkan();
  balas(g, 'ok');
  assert.match(balas(g, 'banyak'), /angka/i);
  balas(g, '50');
  assert.match(balas(g, 'secepatnya'), /contoh/i);
  balas(g, 'besok');
  assert.match(balas(g, 'pagi aja'), /contoh/i);
  balas(g, '11');
  balas(g, 'Jl. Sudirman No. 5, Batam Center');
  assert.match(balas(g, '='), /📍 Jl\. Sudirman No\. 5, Batam Center/);
});

test('pertanyaan (ada "?") di tengah → dijawab AI, lalu alur berlanjut', () => {
  const { g } = siapkan();
  balas(g, 'ok');
  g.balasAIGemini_ = () => ({ teks: 'Minimal 20 kotak, Pak.', info: '' });
  assert.equal(balas(g, 'minimal pesan berapa?'), 'Minimal 20 kotak, Pak.');
  g.balasAIGemini_ = () => { throw new Error('AI tidak boleh dipanggil'); };
  assert.match(balas(g, '30'), /Hari : /);
});

test('setelah ringkasan: ok pertama → terima kasih + mohon tunggu konfirmasi; berikutnya (< 2 menit) → 🙏', () => {
  const { g } = siapkan();
  balas(g, 'ok'); balas(g, '100'); balas(g, '26 des'); balas(g, '11'); balas(g, '1'); balas(g, '=');
  const t = 'Terima kasih Pak Nefrizal, mohon tunggu konfirmasi dari tim kami 🙏';
  assert.equal(balas(g, 'ok'), t);
  assert.equal(balas(g, 'ok'), '🙏');        // berikutnya cukup 🙏
});

test('setelah ringkasan, nomor item tetap untuk ubah menu', () => {
  const { g } = siapkan();
  balas(g, 'ok'); balas(g, '100'); balas(g, '26 des'); balas(g, '11'); balas(g, '1'); balas(g, '=');
  assert.match(balas(g, '1'), /Nasi/);
});

// Pengantaran hanya wilayah Kota Batam
function sampaiAlamat() {
  const s = siapkan();
  balas(s.g, 'ok'); balas(s.g, '100'); balas(s.g, '26 des');
  return s;
}
test('pertanyaan alamat menyebut pengantaran hanya wilayah Kota Batam', () => {
  const { g } = sampaiAlamat();
  assert.match(balas(g, '11'), /hanya.*Kota Batam/i);
});
for (const luar of ['Jl. Pramuka No 3, Tanjung Pinang', 'tanjungpinang', 'Bintan, Lobam', 'Tanjung Balai Karimun', 'Jakarta Selatan', 'Johor Bahru']) {
  test('alamat di luar Batam ditolak: ' + luar, () => {
    const { g, baris } = sampaiAlamat(); balas(g, '11');
    const r = balas(g, luar);
    assert.match(r, /Mohon maaf.*Kota Batam/i);
    assert.equal(baris.length, 0);
    balas(g, 'Tiban Indah Blok C No 5');
    assert.match(balas(g, '='), /📍 Tiban Indah Blok C No 5/);   // tetap bisa kirim alamat Batam
  });
}
for (const dalam of ['Belakang Padang', 'Rempang Cate', 'Batu Aji, Batam', 'KDA']) {
  test('alamat Batam diterima: ' + dalam, () => {
    const { g } = sampaiAlamat(); balas(g, '11');
    balas(g, dalam);
    assert.match(balas(g, '='), /📍/);
  });
}
test('prompt AI: pengantaran hanya Kota Batam', () => {
  assert.match(siapkan().g.promptSistemAdmin_(), /hanya.*Kota Batam/i);
});

test('jumlah: jawaban atas "berapa unit" (tumpeng) dikenali sebagai jumlah', () => {
  const { g } = siapkan();
  g.AI_RIWAYAT_ = [{ role: 'assistant', content: 'Berapa unit yang dipesan?' }, { role: 'user', content: '2' }];
  g.AI_PESAN_ = 'x';
  assert.equal(g.customerSebutJumlahAI_(2), true);
});

// Total + delivery/service charge dari kolom tab Paket (Free … Min. Qty, … Charge IDR)
function ringkasDengan(paketInfo, jumlah) {
  const s = siapkan();
  s.g.masterUntukBalasan_ = () => ({ paket: { 'nasi kotak': [Object.assign({ nama: 'nasi kotak ayam', harga_default: 27 }, paketInfo)] } });
  balas(s.g, 'ok'); balas(s.g, String(jumlah)); balas(s.g, '26 des'); balas(s.g, '11');
  balas(s.g, '1');
  return balas(s.g, '=');
}
test('ringkasan: "Total Rp. 2.700.000,-" + Delivery charge Rp. 0,- bila jumlah ≥ min gratis', () => {
  const r = ringkasDengan({ min_free_delivery: 50, delivery_charge: 60000 }, 100);
  assert.match(r, /💰 Total Rp\. 2\.700\.000,-\n🚚 Delivery charge: Rp\. 0,-/);
  assert.doesNotMatch(r, /Perkiraan|belum termasuk/);
});
test('ringkasan: jumlah < min gratis → Delivery charge sesuai kolom IDR', () => {
  assert.match(ringkasDengan({ min_free_delivery: 50, delivery_charge: 60000 }, 30), /💰 Total Rp\. 810\.000,-\n🚚 Delivery charge: Rp\. 60\.000,-/);
});
test('ringkasan: paket dengan service charge (prasmanan/coffee break) → baris "Service charge"', () => {
  const r = ringkasDengan({ min_free_service: 50, service_charge: 150000 }, 40);
  assert.match(r, /🧾 Service charge: Rp\. 150\.000,-/);
  assert.doesNotMatch(r, /Delivery charge/);
});
test('ringkasan: paket tanpa kolom charge (aqiqah) → tanpa baris charge', () => {
  const r = ringkasDengan({}, 2);
  assert.match(r, /💰 Total Rp\. 54\.000,-/);
  assert.doesNotMatch(r, /charge/i);
});

test('nilai charge di sheet dalam ribuan (60 = Rp. 60.000,-; 200 = Rp. 200.000,-)', () => {
  assert.match(ringkasDengan({ min_free_delivery: 50, delivery_charge: 60 }, 30), /🚚 Delivery charge: Rp\. 60\.000,-/);
  assert.match(ringkasDengan({ min_free_service: 50, service_charge: 200 }, 30), /🧾 Service charge: Rp\. 200\.000,-/);
});
test('Min. Qty ada tapi nilai charge kosong → tanpa baris charge', () => {
  assert.doesNotMatch(ringkasDengan({ min_free_delivery: 75, delivery_charge: '' }, 10), /charge/i);
});

test('baris Total bayar gabungan (Total + charge) setelah baris charge', () => {
  assert.match(ringkasDengan({ min_free_delivery: 50, delivery_charge: 60 }, 30), /💰 Total Rp\. 810\.000,-\n🚚 Delivery charge: Rp\. 60\.000,-\n💵 Total bayar: Rp\. 870\.000,-/);
  assert.match(ringkasDengan({ min_free_delivery: 50, delivery_charge: 60 }, 100), /🚚 Delivery charge: Rp\. 0,-\n💵 Total bayar: Rp\. 2\.700\.000,-/);
  assert.doesNotMatch(ringkasDengan({}, 2), /Total bayar/);   // tanpa charge → tidak perlu
});

// Penerima (nama + no HP) setelah alamat; "=" = sama dengan pemesan
function sampaiPenerima() { const s = siapkan(); balas(s.g, 'ok'); balas(s.g, '100'); balas(s.g, '26 des'); balas(s.g, '11'); balas(s.g, '1'); return s; }
test('setelah alamat: tanya nama & no HP penerima, "=" → pemesan', () => {
  const { g, baris } = sampaiPenerima();
  const r = balas(g, '=');
  assert.match(r, /👤 Penerima: Nefrizal · 62852/);
  assert.match(String(baris[0][1]), /Penerima: Nefrizal 62852/);
});
test('penerima lain: "Budi Santoso 0812-3456-7890" → nama & no HP terbaca', () => {
  const { g, baris } = sampaiPenerima();
  assert.match(balas(g, 'Budi Santoso 0812-3456-7890'), /👤 Penerima: Budi Santoso · 081234567890/);
  assert.match(String(baris[0][1]), /Penerima: Budi Santoso 081234567890/);
});
test('penerima tanpa no HP / tanpa nama → ditanya ulang', () => {
  const { g, baris } = sampaiPenerima();
  assert.match(balas(g, '!!'), /nama penerima/i);   // tanpa nama & tanpa no HP
  assert.match(balas(g, '08123456789'), /nama/i);
  assert.equal(baris.length, 0);
  assert.match(balas(g, 'Budi 08123456789'), /👤 Penerima: Budi · 08123456789/);
});

test('kalimat pertanyaan penerima: Ketik tanda "=" bila penerima adalah pemesan sendiri.', () => {
  const s = siapkan(); balas(s.g, 'ok'); balas(s.g, '100'); balas(s.g, '26 des'); balas(s.g, '11');
  assert.match(balas(s.g, '1'), /ketik "=" jika penerima adalah pemesan sendiri/);
});

for (const sama of ['"="', '“=”', "'='", ' = ']) {
  test('penerima: ' + sama + ' juga berarti pemesan sendiri', () => {
    const { g } = sampaiPenerima();
    assert.match(balas(g, sama), /👤 Penerima: Nefrizal · 62852/);
  });
}

// Ringkasan akhir: 📅 📍 👤 bernomor lanjutan setelah menu & bisa diubah dengan nomornya
function ringkasanAkhir() { const s = sampaiPenerima(); s.r = balas(s.g, '='); return s; }
test('ringkasan: 📅 📍 👤 bernomor lanjutan (menu 1–2 → 3, 4, 5); ajakan ubah di bawah total', () => {
  const { r } = ringkasanAkhir();
  assert.match(r, /0 Qty 100 kotak\n\n1 Nasi: Nasi putih\n2 Lauk utama: Ayam bakar padang\n\n3 📅 Sabtu, 26 Desember 2026\n4 ⏰ Jam 11\.00\n5 📍 Pjb2\n6 👤 Penerima: Nefrizal · 62852/);
  assert.match(r, /💰 Total[^\n]*\n(?:[^\n]*\n)*?\n\*ketik\*\n5 untuk merubah alamat\n6 untuk merubah nama dan wa penerima\nangka lain, untuk merubah item yang diinginkan\n\nketik \*OK\* jika pesanan sudah sesuai\n/);
});
test('ketik nomor 📍 → tanya alamat → ringkasan baru (penerima tetap)', () => {
  const { g } = ringkasanAkhir();
  assert.match(balas(g, '5'), /alamat/i);
  const r = balas(g, 'Tiban Indah Blok C');
  assert.match(r, /5 📍 Tiban Indah Blok C\n6 👤 Penerima: Nefrizal · 62852/);
});
test('ketik nomor 📅 → tanya tanggal lalu jam → ringkasan baru', () => {
  const { g } = ringkasanAkhir();
  assert.match(balas(g, '3'), /tanggal/i);
  assert.match(balas(g, 'besok'), /3 📅 Kamis, 24 Desember 2026\n4 ⏰ Jam 11\.00\n5 📍 Pjb2/);
});
test('ketik nomor 👤 → tanya penerima → ringkasan baru', () => {
  const { g, baris } = ringkasanAkhir();
  assert.match(balas(g, '6'), /nama dan no HP penerima/);
  assert.match(balas(g, 'Budi 08123456789'), /6 👤 Penerima: Budi · 08123456789/);
  assert.match(String(baris[baris.length - 1][1]), /Penerima: Budi 08123456789/);
});

test('ringkasan akhir: ketik 0 → ubah Qty → ringkasan baru (total ikut berubah)', () => {
  const { g } = ringkasanAkhir();
  assert.match(balas(g, '0'), /Berapa jumlah kotak/);
  const r = balas(g, '40');
  assert.match(r, /0 Qty 40 kotak/);
  assert.match(r, /💰 Total Rp\. 1\.080\.000,-/);
});
test('ringkasan akhir: ketik nomor ⏰ → hanya jam diubah', () => {
  const { g } = ringkasanAkhir();
  assert.match(balas(g, '4'), /Jam berapa/);
  assert.match(balas(g, '13'), /3 📅 Sabtu, 26 Desember 2026\n4 ⏰ Jam 13\.00/);
});

test('setelah balasan 🙏, pesan berikutnya → order baru (sapaan + daftar jenis paket)', () => {
  const { g, baris } = ringkasanAkhir();
  balas(g, 'ok'); assert.equal(balas(g, 'ok'), '🙏');
  const r = balas(g, 'halo');
  assert.match(r, /pesanan baru/i);
  assert.match(r, /1\. Nasi Kotak/i);
  assert.match(balas(g, '1'), /1. Nasi Kotak Ayam — Rp27.000/);   // navigasi order baru jalan
  assert.equal(baris.length, 1);                       // draft lama tetap
});

// Formulir satu pesan
test('formulir lengkap berlabel dalam satu pesan → langsung ringkasan', () => {
  const { g, baris } = siapkan();
  balas(g, 'ok');
  const r = balas(g, 'Qty: 100\nHari/tanggal: 26 des\nJam: 13.00\nAlamat: Tiban Indah\nPenerima: =');
  assert.match(r, /0 Qty 100 kotak/);
  assert.match(r, /📅 Sabtu, 26 Desember 2026\n\d+ ⏰ Jam 13\.00\n\d+ 📍 Tiban Indah\n\d+ 👤 Penerima: Nefrizal/);
  assert.equal(baris.length, 1);
});
test('formulir 5 baris tanpa label (berurutan) → ringkasan', () => {
  const { g } = siapkan();
  balas(g, 'ok');
  assert.match(balas(g, '50\n26 des\n11\n1\nBudi 08123456789'), /👤 Penerima: Budi · 08123456789/);
});
test('formulir kurang / tak terbaca → hanya sisa isian yang diminta, isian benar disimpan', () => {
  const { g, baris } = siapkan();
  balas(g, 'ok');
  const r = balas(g, 'Qty: banyak\nHari/tanggal: 26 des\nJam: 11');
  assert.match(r, /Qty belum terbaca/);
  assert.match(r, /Mohon copy pesan ini dan lengkapi datanya :\n\nQty : \nAlamat : \nPenerima : /);
  assert.doesNotMatch(r, /Jam : /);
  assert.equal(baris.length, 0);
  assert.match(balas(g, 'Qty: 30\nAlamat: 1\nPenerima: "="'), /0 Qty 30 kotak/);
});

test('formulir: "Alamat : =" → alamat order sebelumnya; baris "Paket :" diabaikan', () => {
  const { g } = siapkan();
  balas(g, 'ok');
  const r = balas(g, 'Paket : Nasi Kotak Ayam\nQty : 60\nHari : 26 des\nJam : 11\nAlamat : =\nPenerima : =');
  assert.match(r, /📍 Pjb2/);
  assert.match(r, /0 Qty 60 kotak/);
});
test('formulir: alamat "=" tapi belum pernah order → diminta tulis alamat', () => {
  const { g } = siapkan();
  balas(g, 'ok');
  const r = g.balasAI_('62852', 'Qty : 60\nHari : 26 des\nJam : 11\nAlamat : =\nPenerima : =', { sebutan: 'Bapak', nama: 'Nefrizal' }).teks;
  assert.match(r, /Belum ada alamat order sebelumnya/);
  assert.match(r, /Alamat : /);
});

// Customer menyalin seluruh formulir (pembuka + keterangan ikut) lalu mengisi
test('formulir disalin utuh (pembuka & keterangan ikut) → isian terbaca benar', () => {
  const { g, baris } = siapkan();
  balas(g, 'ok');
  const salin = 'Mohon copy pesan ini dan lengkapi datanya :\n\nPaket : Nasi Kotak Ayam\nQty : 100\nHari : sabtu 26 des\nJam : 11\nAlamat : Tiban Indah\nPenerima : =\n\n' +
    'Alamat: ketik "=" jika alamat sama dengan order sebelumnya (Pjb2). Pengantaran hanya wilayah Kota Batam.\nPenerima: tulis nama & no HP, atau ketik "=" jika penerima adalah pemesan sendiri';
  const r = balas(g, salin);
  assert.match(r, /0 Qty 100 kotak/);
  assert.match(r, /📍 Tiban Indah\n/);
  assert.match(r, /👤 Penerima: Nefrizal/);
  assert.equal(baris.length, 1);
});
test('formulir disalin, sebagian masih kosong → hanya yang kosong diminta, tanpa error dari pembuka/keterangan', () => {
  const { g } = siapkan();
  balas(g, 'ok');
  const r = balas(g, 'Mohon copy pesan ini dan lengkapi datanya :\nPaket : Nasi Kotak Ayam\nQty : 100\nHari : \nJam : 11\nAlamat : \nPenerima : \n\nAlamat: ketik "=" jika alamat sama dengan order sebelumnya (Pjb2). Pengantaran hanya wilayah Kota Batam.\nPenerima: tulis nama & no HP, atau ketik "=" jika penerima adalah pemesan sendiri');
  assert.doesNotMatch(r, /belum terbaca|Mohon sertakan/);
  assert.match(r, /Hari : \nAlamat : \nPenerima : /);
});

test('penerima hanya nama → nama itu + no WA pemesan (tidak ditanya ulang)', () => {
  const { g } = siapkan();
  balas(g, 'ok');
  assert.match(balas(g, 'Qty : 150\nHari : senin\nJam : 10\nAlamat : piayu\nPenerima : heru abdi'.replace('senin', '26 des')), /👤 Penerima: Heru Abdi · 62852/);
});
test('jam diisi "pagi"/"sore" tanpa angka → ditanya jam tepatnya', () => {
  const { g } = siapkan();
  balas(g, 'ok');
  const r = balas(g, 'Qty : 150\nHari : senin\nJam : pagi\nAlamat : piayu\nPenerima : =');
  assert.match(r, /Jam berapa tepatnya di pagi hari\? contoh: 09\.00/);
  assert.match(r, /Jam : /);
});

test('Qty di bawah batas gratis → keterangan charge di atas ringkasan (delivery / service sesuai tab Paket)', () => {
  const r = ringkasDengan({ min_free_delivery: 50, delivery_charge: 60 }, 40);
  assert.match(r, /^Baik Pak Nefrizal, berikut ringkasan pesanannya:\nℹ️ Qty order di bawah 50 kotak dikenakan delivery charge Rp60\.000\n\n📦/);
  assert.match(ringkasDengan({ min_free_service: 50, service_charge: 200 }, 30), /ℹ️ Qty order di bawah 50 kotak dikenakan service charge Rp200\.000/);
  assert.doesNotMatch(ringkasDengan({ min_free_delivery: 50, delivery_charge: 60 }, 50), /ℹ️/);
  assert.doesNotMatch(ringkasDengan({}, 2), /ℹ️/);
});
