// Kawal tab Paket & Menu (pemilik, 1/1): baris rusak dilewati, tab rusak berat → cadangan, MASTER OK, laporan WA.
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

const JUDUL = ['Produk', 'Paket', 'Bidang', 'Harga', 'Free Delivery Charge Min. Qty', 'Free Service Charge Min. Qty', 'Delivery Charge IDR', 'Service Charge IDR', 'Minimum Order Qty', 'Batas Waktu Order'];
const baris = (produk, nama, harga, o = {}) => [produk, nama, 'catering', harga, o.minDel ?? '', o.minSvc ?? '', o.del ?? '', o.svc ?? '', o.min ?? 20, 24];
const paketSehat = () => [JUDUL].concat(Array.from({ length: 10 }, (_, i) => baris('nasi kotak', 'nasi kotak ' + i, 27 + i, { minDel: 50, del: 60 })));

function siapkan() {
  const g = muatGas('KawalMaster.js');
  const p = {}, cache = {}, kirim = [], cad = {};
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = String(v); } }) };
  g.CacheService = { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; }, removeAll: ks => ks.forEach(k => delete cache[k]) }) };
  g.Utilities = { base64Encode: x => String(x), computeDigest: (a, s) => s.length + ':' + s.slice(0, 40) + s.slice(-40), DigestAlgorithm: { MD5: 1 } };
  g.kawalBacaCadangan_ = tab => cad[tab] || null;
  g.kawalSimpanCadangan_ = (tab, v, sehat) => { cad[tab] = { v, sehat, t: 'T' }; };
  g.kirimFonnteDenganToken_ = (t, pl) => { kirim.push(pl); return { status: true }; };
  g.tokenAlima_ = () => 'TOK'; g.nomorAdminSales_ = () => ['6281371790122'];
  return { g, p, cache, kirim, cad };
}

test('tab Paket sehat → tanpa masalah, semua baris sehat', () => {
  const { g } = siapkan();
  const c = g.periksaTabPaket_(paketSehat());
  assert.equal(c.sehat, 10); assert.equal(c.berat, false); assert.equal(c.masalah.length, 0);
});

test('kasus 1/1: kolom B #REF! / kosong → dilaporkan per baris', () => {
  const { g } = siapkan();
  const v = paketSehat(); v[1][1] = '#REF!'; for (let i = 2; i <= 10; i++) v[i][1] = '';
  const c = g.periksaTabPaket_(v);
  assert.equal(c.sehat, 0);
  assert.match(c.masalah.join('\n'), /Paket baris 2 kolom B: #REF!/);
  assert.match(c.masalah.join('\n'), /Paket baris 3: produk "nasi kotak" tanpa nama paket/);
});

test('harga / min order / biaya bukan angka → masalah; judul kolom berubah → rusak berat', () => {
  const { g } = siapkan();
  const v = paketSehat(); v[1][3] = ''; v[2][8] = 'dua puluh'; v[3][6] = 'enam puluh';
  const m = g.periksaTabPaket_(v).masalah.join('\n');
  assert.match(m, /baris 2 \(nasi kotak 0\): Harga kosong/);
  assert.match(m, /baris 3 \(nasi kotak 1\): Minimum Order bukan angka/);
  assert.match(m, /baris 4 \(nasi kotak 2\) kolom G: "enam puluh" bukan angka/);
  const v2 = paketSehat(); v2[0] = ['Produk', 'Bidang', 'Paket'].concat(JUDUL.slice(3)); // kolom dipindah
  const c2 = g.periksaTabPaket_(v2);
  assert.equal(c2.berat, true); assert.match(c2.masalah[0], /Judul kolom B seharusnya "Paket"/);
});

test('tab Menu: kolom Group/Item hilang → rusak berat; item kosong & #N/A dilaporkan', () => {
  const { g } = siapkan();
  const ok = [['Group', 'Item', 'nasi kotak'], ['lauk utama', 'Ayam bakar', 'y1'], ['sayur', '', ''], ['sambal', '#N/A', '']];
  const c = g.periksaTabMenu_(ok);
  assert.equal(c.sehat, 1);
  assert.match(c.masalah.join('\n'), /Menu baris 3: group "sayur" tanpa nama item/);
  assert.match(c.masalah.join('\n'), /Menu baris 4 kolom B: #N\/A/);
  assert.equal(g.periksaTabMenu_([['Grup', 'Item'], ['a', 'b']]).berat, true);
});

test('nilaiTabAman_: tab sehat → dipakai & disimpan jadi cadangan; rusak (baris sehat turun >30%) → cadangan dipakai', () => {
  const { g, cad } = siapkan();
  const sehat = paketSehat();
  assert.equal(g.nilaiTabAman_('Paket', sehat), sehat);
  assert.equal(cad.Paket.sehat, 10);
  const rusak = paketSehat(); for (let i = 1; i <= 10; i++) rusak[i][1] = '';
  const dipakai = g.nilaiTabAman_('Paket', rusak);
  assert.equal(dipakai, cad.Paket.v, 'memakai cadangan');
  assert.equal(cad.Paket.sehat, 10, 'cadangan tidak tertimpa data rusak');
});

test('perubahan kecil yang disengaja (hapus 1 baris dari 10) → tetap pakai tab sekarang', () => {
  const { g, cache } = siapkan();
  g.nilaiTabAman_('Paket', paketSehat());
  delete cache.kawal_simpan_Paket;
  const v = paketSehat(); v.splice(10, 1);
  assert.equal(g.nilaiTabAman_('Paket', v), v);
});

test('judul kolom berubah → cadangan dipakai walau jumlah baris sama', () => {
  const { g, cad } = siapkan();
  g.nilaiTabAman_('Paket', paketSehat());
  const v = paketSehat(); v[0] = ['Produk', 'Bidang', 'Paket'].concat(JUDUL.slice(3));
  assert.equal(g.nilaiTabAman_('Paket', v), cad.Paket.v);
});

test('MASTER OK dari admin sales → penurunan besar diterima; dari nomor lain diabaikan', () => {
  const { g, cad, p } = siapkan();
  g.nilaiTabAman_('Paket', paketSehat());
  const kecil = [JUDUL, baris('nasi kotak', 'nasi kotak a', 27)];
  g.kesehatanMaster_ = () => ({ Paket: Object.assign(g.periksaTabPaket_(kecil), { turun: true }), Menu: { sehat: 5, berat: false, turun: false, masalah: [] } });
  assert.equal(g.kawalTerimaMaster_('628111', 'MASTER OK'), null);
  const r = g.kawalTerimaMaster_('6281371790122', 'master ok');
  assert.match(r.teks, /✅ Paket: 1 baris dipakai sebagai data baru/);
  assert.equal(p.kawal_terima_Paket, '1');
  assert.equal(g.nilaiTabAman_('Paket', kecil), kecil, 'setelah MASTER OK data kecil dipakai');
  assert.ok(cad.Paket);
});

test('laporan berkala: masalah → WA ke admin sekali (tidak diulang), sudah normal → WA ✅', () => {
  const { g, kirim } = siapkan();
  let lap = { Paket: { masalah: ['Paket baris 2 kolom B: #REF!'], pakaiCadangan: true }, Menu: { masalah: [] } };
  g.kesehatanMaster_ = () => lap;
  assert.equal(g.kawalMasterBerkala().dikirim, true);
  assert.match(kirim[0].message, /⚠️ \*Cek tab Paket\/Menu\* — ada 1 masalah\n🛟 Bot sementara memakai CADANGAN/);
  assert.match(kirim[0].message, /• Paket baris 2 kolom B: #REF!/);
  assert.equal(kirim[0].target, '6281371790122');
  assert.equal(g.kawalMasterBerkala().dikirim, false, 'masalah sama tidak dikirim ulang');
  lap = { Paket: { masalah: [] }, Menu: { masalah: [] } };
  g.kawalMasterBerkala();
  assert.match(kirim[1].message, /✅ Tab Paket & Menu sudah normal kembali/);
});

test('onEdit tab Paket → cache bot dibuang; tab lain → cache tetap', () => {
  const { g, cache } = siapkan();
  g.SHEET_PKT = 'Paket'; g.NAMA_TAB_MENU_GRAMASI_ = ['menu'];
  cache.kk_master4 = 'x'; cache.kk_menutab3 = 'y';
  g.kawalMasterEdit({ range: { getSheet: () => ({ getName: () => 'Orders' }) } });
  assert.equal(cache.kk_master4, 'x');
  g.kawalMasterEdit({ range: { getSheet: () => ({ getName: () => 'Paket' }) } });
  assert.equal(cache.kk_master4, undefined); assert.equal(cache.kk_menutab3, undefined);
});
