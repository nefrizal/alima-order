// Tab penghubung PaketMenu (pemilik, 29/12): paket dengan >1 pilihan isi → bot tanya pilihan; harga pilihan menggantikan harga paket.
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

const PM = [
  { paket: 'aneka pondokan', pilihan: 'Bubur sumsum', template: 'bubur sumsum', harga: 10000 },
  { paket: 'aneka pondokan', pilihan: 'Siomay', template: 'siomay', harga: '' },
];
function siapkan() {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const simpan = {};
  g.pilihanPaket_ = p => PM.filter(x => x.paket === String(p).toLowerCase());
  g.infoPaketMenu_ = (pr, pk, pl) => { const l = g.pilihanPaket_(pk); return l.find(x => x.pilihan === pl) || l[0] || null; };
  g.infoPaketAI_ = () => ({ harga_default: 15, min_order: 0 });
  g.simpanUbahAI_ = (p, s) => { simpan.st = s; };
  g.simpanNavAI_ = (p, s) => { simpan.st = s; };
  g.minOrderAI_ = () => 0;
  g.batasJamPaketAI_ = () => 24;
  g.kapitalKata_ = s => String(s).replace(/(^|\s)\S/g, c => c.toUpperCase());
  g.rupiahAI_ = n => 'Rp' + Number(n * 1000).toLocaleString('id-ID');
  g.judul_ = s => s;
  return { g, simpan };
}

test('hargaPaketAI_: harga pilihan (ditulis 10000) dipakai; pilihan tanpa harga → harga tab Paket', () => {
  const { g } = siapkan();
  assert.equal(g.hargaPaketAI_({ produk: 'pondokan', paket: 'aneka pondokan', pilihan: 'Bubur sumsum' }), 10);
  assert.equal(g.hargaPaketAI_({ produk: 'pondokan', paket: 'aneka pondokan', pilihan: 'Siomay' }), 15);
  assert.equal(g.hargaPaketAI_({ produk: 'nasi kotak', paket: 'nasi kotak ayam' }), 15);
});

test('pilih paket dengan 2 pilihan → daftar pilihan; pilih nomor → formulir dengan pilihan & harga pilihan', () => {
  const { g, simpan } = siapkan();
  const r1 = g.prosesNavAI_('62811', { tahap: 'paket', produk: 'pondokan', daftar: ['aneka pondokan'] }, '1', {});
  assert.match(r1.teks, /pilih isinya:\n\n1\. Bubur Sumsum — Rp10\.000\n2\. Siomay\n\nKetik \*nomor pilihan\*/);
  assert.equal(simpan.st.tahap, 'pilihan');
  const r2 = g.prosesNavAI_('62811', simpan.st, '1', {});
  assert.equal(simpan.st.input.pilihan, 'Bubur sumsum');
  assert.match(r2.teks, /Paket : Aneka Pondokan — Bubur Sumsum — Rp10\.000/);
});

test('nomor pilihan salah → minta ulang', () => {
  const { g, simpan } = siapkan();
  g.prosesNavAI_('62811', { tahap: 'paket', produk: 'pondokan', daftar: ['aneka pondokan'] }, '1', {});
  assert.match(g.prosesNavAI_('62811', simpan.st, '5', {}).teks, /tidak ada di daftar pilihan/);
});

// Paket custom (pemilik, 29/12): pilihan terakhir daftar jenis paket → arahkan ke admin pesanan custom
test('daftar jenis paket diakhiri "Paket custom"; dipilih → nomor admin pesanan custom', () => {
  const { g } = siapkan();
  g.daftarProduk_ = () => ['nasi kotak', 'prasmanan'];
  assert.match(g.daftarJenisPaketAI_(), /1\. nasi kotak\n2\. prasmanan\n3\. Paket custom\n\nKetik/i);
  let hapus = 0, alarm = 0, serah = null; g.hapusUbahAI_ = () => { hapus++; };
  g.kirimPeringatanAdmin_ = (p, k, alasan) => { alarm++; return ''; };
  g.sapaNama_ = () => 'Pak Budi';
  g.PropertiesService = { getScriptProperties: () => ({ setProperty: (k, v) => { serah = k; } }) };
  const r = g.prosesNavAI_('62811', { tahap: 'jenis' }, '3', {});
  assert.match(r.teks, /untuk \*paket custom\*, admin kami akan segera membalas di chat ini/);
  assert.equal(hapus, 1); assert.equal(alarm, 1); assert.equal(serah, 'ai_serah_62811');
});
