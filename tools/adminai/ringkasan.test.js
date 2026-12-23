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
  return g;
}
const input = o => Object.assign({ nama: 'Nefrizal', produk: 'Nasi Kotak', paket: 'Nasi Kotak Ayam + Ikan', lauk_utama: 'Ayam bakar + Ikan balado',
  lauk_tambahan: '', sayur: '', sambal: '', jumlah_kotak: 100, alamat: 'Nusa Indah', tgl_jam_antar: '2026-12-24 11:00',
  perkiraan_total: 2850000, catatan: '', lauk_utama_dikonfirmasi: true }, o || {});
const keb = { sebutan: 'Bapak', nama: 'Nefrizal' };

test('ringkasanOrder_: semua item, hari-tanggal-jam, alamat, perkiraan, penutup', () => {
  const t = siapkan().ringkasanOrder_(input(), keb);
  assert.match(t, /^Baik Pak Nefrizal, berikut ringkasan pesanannya:/);
  assert.match(t, /Nasi Kotak Ayam \+ Ikan — 100 kotak/);
  for (const baris of ['• Nasi: Nasi putih', '• Lauk utama: Ayam bakar + Ikan balado', '• Tambahan: Serut kentang', '• Sayur: Buncis',
    '• Sambal: Sambal merah', '• Kerupuk: Kerupuk udang kecil', '• Buah: Jeruk', '• Air mineral: Sanford 220']) assert.ok(t.includes(baris), baris);
  assert.equal((t.match(/Lauk utama/g) || []).length, 1); // slot default per protein diganti pilihan customer (1 baris)
  assert.match(t, /📅 Kamis, 24 Desember 2026 · jam 11:00/);
  assert.match(t, /📍 Nusa Indah/);
  assert.match(t, /💰 Perkiraan Rp2\.850\.000 \(belum termasuk ongkir; total akhir dikonfirmasi tim\)/);
  assert.match(t, /Tim KSM Catering akan segera mengonfirmasi/);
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
  assert.ok(t.includes('• Lauk utama: Ayam bakar + Ikan balado') && t.includes('• Sayur: Capcay'));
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
