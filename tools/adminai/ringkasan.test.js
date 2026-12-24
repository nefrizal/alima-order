// Ringkasan pesanan lengkap (disusun kode) jadi balasan penutup setelah draft tercatat. Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

function siapkan() {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  g.judul_ = s => s.charAt(0).toUpperCase() + s.slice(1);
  g.slotDefault_ = (produk, paket) => (produk === 'Nasi Kotak' ? [
    { g: 'nasi', p: '', v: 'Nasi putih' },
    { g: 'lauk utama', p: 'ayam', v: 'Ayam bakar' }, { g: 'lauk utama', p: 'ikan', v: 'Ikan fillet asam manis' },
    { g: 'tambahan', p: '', v: 'Serut kentang' }, { g: 'sayur', p: '', v: 'Buncis' }, { g: 'sambal', p: '', v: 'Sambal merah' },
    { g: 'kerupuk', p: '', v: 'Kerupuk udang kecil' }, { g: 'buah', p: '', v: 'Jeruk' }, { g: 'air mineral', p: '', v: 'Sanford 220' },
  ] : []);
  // Item sekarang bernomor ("1 Nasi: …", diuji di ubah.test.js); di sini isi item dicek dgn awalan "• "
  const asli = g.ringkasanOrder_;
  g.ringkasanOrder_ = (i, k) => asli(i, k).replace(/^\d+ (?=[^\n]*: )/gm, '• ');
  return g;
}
const input = o => Object.assign({ nama: 'Nefrizal', produk: 'Nasi Kotak', paket: 'Nasi Kotak Ayam + Ikan', lauk_utama: 'Ayam bakar + Ikan balado',
  lauk_tambahan: '', sayur: '', sambal: '', jumlah_kotak: 100, alamat: 'Nusa Indah', tgl_jam_antar: '2026-12-24 11:00',
  perkiraan_total: 2850000, catatan: '', lauk_utama_dikonfirmasi: true }, o || {});
const keb = { sebutan: 'Bapak', nama: 'Nefrizal' };

test('ringkasanOrder_: semua item, hari-tanggal-jam, alamat, perkiraan, penutup', () => {
  const t = siapkan().ringkasanOrder_(input(), keb);
  assert.match(t, /^Baik Pak Nefrizal, berikut ringkasan pesanannya:/);
  assert.match(t, /Paket Nasi Kotak Ayam \+ Ikan\n0 Qty 100 kotak\n-----------------------------------------\n/);
  for (const baris of ['• Nasi: Nasi putih', '• Lauk utama 1: Ayam bakar', '• Lauk utama 2: Ikan balado', '• Tambahan: Serut kentang', '• Sayur: Buncis',
    '• Sambal: Sambal merah', '• Kerupuk: Kerupuk udang kecil', '• Buah: Jeruk', '• Air mineral: Sanford 220']) assert.ok(t.includes(baris), baris);
  assert.equal((t.match(/Lauk utama/g) || []).length, 2); // default per protein diganti pilihan customer (1 baris per lauk)
  assert.match(t, /📅 Kamis, 24 Desember 2026\n\d+ ⏰ Jam 11\.00/);
  assert.match(t, /📍 Nusa Indah/);
  assert.match(t, /💰 Total Rp\. 2\.850\.000,-/);
});

test('ringkasanOrder_: pilihan customer menggantikan default sayur/sambal/tambahan', () => {
  const t = siapkan().ringkasanOrder_(input({ sayur: 'Capcay', sambal: 'Sambal hijau', lauk_tambahan: 'Perkedel' }), keb);
  assert.ok(t.includes('• Sayur: Capcay') && t.includes('• Sambal: Sambal hijau') && t.includes('• Tambahan: Perkedel'));
  assert.ok(!t.includes('Buncis'));
});

test('ringkasanOrder_: tanggal tak terbaca ditulis apa adanya; tanpa perkiraan → baris 💰 tidak ada', () => {
  const t = siapkan().ringkasanOrder_(input({ tgl_jam_antar: 'Kamis depan jam 11', perkiraan_total: 0 }), keb);
  assert.match(t, /📅 Kamis depan jam 11/);
  assert.ok(!t.includes('💰'));
});

test('ringkasanOrder_: produk tak dikenal → hanya item dari input', () => {
  const t = siapkan().ringkasanOrder_(input({ produk: 'X', sayur: 'Capcay' }), keb);
  assert.ok(t.includes('• Lauk utama 1: Ayam bakar\n• Lauk utama 2: Ikan balado') && t.includes('• Sayur: Capcay'));
  assert.ok(!t.includes('Kerupuk'));
});

test('balasAI_: draft tercatat → balasan = ringkasan (teks AI diganti)', () => {
  const g = siapkan();
  const p = { GEMINI_API_KEY: 'k' };
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; } }) };
  g.Utilities = { formatDate: () => '20261222' };
  g.AUTO_REPLY_NOMOR_UJI = []; g.normalizePhone = s => String(s || '').replace(/\D/g, '');
  g.sheetOrderWa_ = () => ({ appendRow() {}, getLastRow: () => 1 });
  g.barisOrderWa_ = () => [];
  g.balasAIGemini_ = (hp, pesan, k) => { const h = g.jalankanToolAI_('catat_order', input(), hp, k); return { teks: 'Sudah dicatat ya Pak', info: 'catat_order: ' + h }; };
  const r = g.balasAI_('62852', 'Nusa Indah', keb);
  assert.match(r.teks, /^Baik Pak Nefrizal, berikut ringkasan pesanannya:/);
  assert.match(r.info, /catat_order/);
});

test('balasAI_: draft ditolak → teks AI tetap', () => {
  const g = siapkan();
  const p = { GEMINI_API_KEY: 'k' };
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; } }) };
  g.Utilities = { formatDate: () => '20261222' };
  g.AUTO_REPLY_NOMOR_UJI = []; g.normalizePhone = s => String(s || '').replace(/\D/g, '');
  g.balasAIGemini_ = (hp, pesan, k) => { try { g.jalankanToolAI_('catat_order', input({ alamat: '' }), hp, k); } catch (e) {} return { teks: 'Alamat pengirimannya di mana Pak?', info: '' }; };
  assert.equal(g.balasAI_('62852', 'x', keb).teks, 'Alamat pengirimannya di mana Pak?');
});

test('ringkasanOrder_: placeholder "-" / nama grup / "default" tidak menimpa default tab Menu', () => {
  const t = siapkan().ringkasanOrder_(input({ lauk_tambahan: '-', sambal: 'Sambal', sayur: 'Default' }), keb);
  assert.ok(t.includes('• Tambahan: Serut kentang'), t);
  assert.ok(t.includes('• Sambal: Sambal merah'), t);
  assert.ok(t.includes('• Sayur: Buncis'), t);
});

test('ringkasanOrder_: lauk utama >1 → baris "Lauk utama 1", "Lauk utama 2" (urutan tetap)', () => {
  const t = siapkan().ringkasanOrder_(input({ lauk_utama: 'Ayam Bakar Padang + Sotong goreng tepung' }), keb);
  assert.ok(t.includes('• Nasi: Nasi putih\n• Lauk utama 1: Ayam Bakar Padang\n• Lauk utama 2: Sotong goreng tepung\n• Tambahan: Serut kentang'), t);
  assert.doesNotMatch(t, /Lauk utama:/);
});

test('ringkasanOrder_: 3 lauk dipisah koma/"dan" → Lauk utama 1..3', () => {
  const t = siapkan().ringkasanOrder_(input({ lauk_utama: 'Ayam bakar, Ikan balado dan Rendang' }), keb);
  assert.ok(t.includes('• Lauk utama 1: Ayam bakar\n• Lauk utama 2: Ikan balado\n• Lauk utama 3: Rendang'), t);
});

test('ringkasanOrder_: lauk utama kosong, paket 2 protein → default per slot jadi Lauk utama 1 & 2', () => {
  const t = siapkan().ringkasanOrder_(input({ lauk_utama: '' }), keb);
  assert.ok(t.includes('• Lauk utama 1: Ayam bakar\n• Lauk utama 2: Ikan fillet asam manis'), t);
});

test('ringkasanOrder_: lauk utama tunggal tetap "Lauk utama"', () => {
  const g = siapkan();
  g.slotDefault_ = () => [{ g: 'nasi', p: '', v: 'Nasi putih' }, { g: 'lauk utama', p: 'ayam', v: 'Ayam bakar' }];
  const t = g.ringkasanOrder_(input({ paket: 'Nasi Kotak Ayam', lauk_utama: 'Ayam goreng' }), keb);
  assert.ok(t.includes('• Lauk utama: Ayam goreng'), t);
});

test('ringkasanOrder_: Snack Nampah → satuan "nampah", bukan "kotak"', () => {
  const t = siapkan().ringkasanOrder_(input({ produk: 'Snack Nampah', paket: 'Snack Nampah A', lauk_utama: '', jumlah_kotak: 5 }), keb);
  assert.match(t, /Paket Snack Nampah A\n0 Qty 5 nampah/);
  assert.doesNotMatch(t, /kotak/i);
});

test('itemPesananAI_: label slot (Kue 1, Air minum) dipakai di ringkasan', () => {
  const g = siapkan();
  g.slotDefault_ = () => [{ g: 'snack', p: '', v: 'Bolu gulung', label: 'Kue 1' }, { g: 'snack', p: '', v: 'Epok epok', label: 'Kue 2' },
    { g: 'air mineral', p: '', v: 'Sanford 220', label: 'Air minum' }];
  const t = g.ringkasanOrder_(input({ produk: 'snack', paket: 'kotak 2 kue + sanford 220', lauk_utama: '', jumlah_kotak: 30 }), keb);
  assert.ok(t.includes('• Kue 1: Bolu gulung\n• Kue 2: Epok epok\n• Air minum: Sanford 220'), t);
});

test('satuanAI_: nasi kotak/snack → kotak, prasmanan → porsi, snack nampah → nampah, tumpeng → unit', () => {
  const g = siapkan();
  assert.equal(g.satuanAI_('nasi kotak', 'nasi kotak ayam'), 'kotak');
  assert.equal(g.satuanAI_('snack', 'kotak 3 kue + sanford 220'), 'kotak');
  assert.equal(g.satuanAI_('prasmanan', 'prasmanan ayam'), 'porsi');
  assert.equal(g.satuanAI_('snack nampah', 'nampah 30 kue'), 'nampah');
  assert.equal(g.satuanAI_('tumpeng', 'tumpeng mini'), 'unit');
});

test('ringkasanOrder_: prasmanan → "100 porsi"; tumpeng → "2 unit"', () => {
  const g = siapkan();
  assert.match(g.ringkasanOrder_(input({ produk: 'prasmanan', paket: 'prasmanan ayam', jumlah_kotak: 100 }), keb), /0 Qty 100 porsi/);
  assert.match(g.ringkasanOrder_(input({ produk: 'tumpeng', paket: 'tumpeng mini', jumlah_kotak: 2, lauk_utama: '' }), keb), /0 Qty 2 unit/);
});

test('satuanAI_: aqiqah → ekor (termasuk aqiqah prasmanan)', () => {
  assert.equal(siapkan().satuanAI_('aqiqah', 'Aqiqah kotak - kambing betina 20kg'), 'ekor');
  assert.equal(siapkan().satuanAI_('aqiqah', 'Aqiqah prasmanan - kambing jantan 30kg'), 'ekor');
  assert.equal(siapkan().satuanAI_('aqiqah', ''), 'ekor');
});

test('kapitalisasi: kata setelah "+" ikut kapital; nama penerima kapital', () => {
  const g = siapkan();
  const t = g.ringkasanOrder_(input({ paket: 'nasi kotak ikan fillet+udang', penerima_nama: 'nefrizal', penerima_hp: '62852' }), keb);
  assert.match(t, /Paket Nasi Kotak Ikan Fillet\+Udang\n/);
  assert.match(t, /Penerima: Nefrizal · 62852/);
});
test('ringkasan tidak lagi berisi "Pesanan sudah kami catat" (pindah ke balasan OK)', () => {
  assert.doesNotMatch(siapkan().ringkasanOrder_(input(), keb), /Pesanan sudah kami catat/);
});
