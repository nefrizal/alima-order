// Tanggal pesanan via bot maksimal 1 bulan dari hari ini (26 Des → s/d 25 Jan). Lewat → pesanan custom ke admin.
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

function siapkan() {
  const g = muatGas('KataKunciBackend.js');
  g.Utilities = { formatDate: d => d.getFullYear() + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0') };
  return g;
}
const HARI_INI = new Date(2026, 11, 26, 9, 0);

test('batas = hari ini + 1 bulan − 1 hari', () => {
  const b = siapkan().tglBatasPesan_(HARI_INI);
  assert.equal([b.getFullYear(), b.getMonth(), b.getDate()].join('-'), '2027-0-25');
});

test('25 Jan masih boleh; 26 Jan dan seterusnya = pesanan custom', () => {
  const g = siapkan();
  assert.equal(g.tglMelebihiBatas_(new Date(2027, 0, 25), HARI_INI), false);
  assert.equal(g.tglMelebihiBatas_(new Date(2026, 11, 27), HARI_INI), false);
  assert.equal(g.tglMelebihiBatas_(new Date(2027, 0, 26), HARI_INI), true);
  assert.equal(g.tglMelebihiBatas_(new Date(2027, 2, 1), HARI_INI), true);
});

test('akhir bulan: 31 Jan → batas 28 Feb (tidak meluber ke Maret)', () => {
  const b = siapkan().tglBatasPesan_(new Date(2027, 0, 31));
  assert.equal([b.getMonth(), b.getDate()].join('-'), '1-28');
});

test('formulir: Tggl lewat 1 bulan → ditolak dengan pesan custom, tanggal tidak tersimpan', () => {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  g.Utilities = { formatDate: d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
  g.parseTgl_ = () => new Date(2027, 1, 10);
  g.parseJam_ = () => '11:00';
  g.tglMelebihiBatas_ = d => d > new Date(2027, 0, 25);
  g.teksPesananCustom_ = () => 'PESANAN CUSTOM +62 822-8817-5957';
  let simpan = null;
  g.simpanUbahAI_ = (p, s) => { simpan = s; };
  g.minOrderAI_ = () => 0;
  g.infoPaketAI_ = () => null;
  g.kapitalKata_ = s => s;
  const st = { fase: 1, input: { produk: 'snack', paket: 'kotak 2 kue' } };
  const r = g.prosesFormAI_('628111', st, 'Qty : 50\nTggl : 10 feb\nJam : 11', { nama: 'X' });
  assert.match(r.teks, /PESANAN CUSTOM/);
  assert.ok(!simpan || !simpan.tgl);
});

// ── Batas waktu pemesanan: jam 23.00 H-1, dan minimal 12 jam (nasi kotak) / 24 jam (lainnya) sebelum jam antar ──
const WIB = s => new Date(s + '+07:00');
test('pesan hari ini untuk hari ini → lewat batas', () => {
  const g = siapkan();
  assert.match(g.cekBatasWaktuPesan_('2026-12-26', '11:00', 'Nasi Kotak', WIB('2026-12-26T21:52:00')), /melewati batas/);
});
test('nasi kotak: besok jam 11 dipesan 22.59 → boleh; 23.01 → lewat', () => {
  const g = siapkan();
  assert.equal(g.cekBatasWaktuPesan_('2026-12-27', '11:00', 'Nasi Kotak', WIB('2026-12-26T22:59:00')), null);
  assert.match(g.cekBatasWaktuPesan_('2026-12-27', '11:00', 'Nasi Kotak', WIB('2026-12-26T23:01:00')), /melewati batas/);
});
test('nasi kotak jam 07.00 besok: minimal 12 jam → batas 19.00 hari ini', () => {
  const g = siapkan();
  assert.equal(g.cekBatasWaktuPesan_('2026-12-27', '07:00', 'Nasi Kotak', WIB('2026-12-26T18:59:00')), null);
  assert.match(g.cekBatasWaktuPesan_('2026-12-27', '07:00', 'Nasi Kotak', WIB('2026-12-26T20:00:00')), /melewati batas/);
});
test('jam dari kolom J tab Paket (angka) dipakai: 12 → boleh 22.00; 24 → tidak', () => {
  const g = siapkan();
  assert.equal(g.cekBatasWaktuPesan_('2026-12-27', '11:00', 12, WIB('2026-12-26T22:00:00')), null);
  assert.match(g.cekBatasWaktuPesan_('2026-12-27', '11:00', 24, WIB('2026-12-26T22:00:00')), /minimal 24 jam/);
});
test('batasJamPaketAI_: ambil batas_jam paket; kosong → nama produk', () => {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  g.infoPaketAI_ = (pr, pk) => (pk === 'nasi lemak ayam (box)' ? { batas_jam: 12 } : { batas_jam: '' });
  assert.equal(g.batasJamPaketAI_({ produk: 'Sarapan', paket: 'nasi lemak ayam (box)' }), 12);
  assert.equal(g.batasJamPaketAI_({ produk: 'nasi kotak', paket: 'lain' }), 'nasi kotak');
});
test('selain nasi kotak: minimal 24 jam', () => {
  const g = siapkan();
  assert.match(g.cekBatasWaktuPesan_('2026-12-27', '11:00', 'Snack Kotak', WIB('2026-12-26T12:00:00')), /melewati batas/);
  assert.equal(g.cekBatasWaktuPesan_('2026-12-27', '11:00', 'Snack Kotak', WIB('2026-12-26T10:59:00')), null);
  assert.match(g.cekBatasWaktuPesan_('2026-12-27', '11:00', 'Snack Kotak', WIB('2026-12-26T11:01:00')), /24 jam/);
});

test('formulir: Tggl hari ini jam 11 dikirim malam → ditolak, tgl & jam dikosongkan', () => {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  g.Utilities = { formatDate: d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
  g.parseTgl_ = () => new Date(2026, 11, 26);
  g.parseJam_ = () => '11:00';
  g.tglMelebihiBatas_ = () => false;
  g.cekBatasWaktuPesan_ = (t, j, p) => (t === '2026-12-26' ? 'LEWAT BATAS ' + p : null);
  let simpan = null;
  g.simpanUbahAI_ = (p, s) => { simpan = s; };
  g.minOrderAI_ = () => 0;
  g.infoPaketAI_ = () => null;
  g.kapitalKata_ = s => s;
  const r = g.prosesFormAI_('628111', { fase: 1, input: { produk: 'Nasi Kotak', paket: 'x' } }, 'Qty : 50\nTggl : 26\nJam : 11', { nama: 'X' });
  assert.match(r.teks, /LEWAT BATAS Nasi Kotak/);
  assert.match(r.teks, /Tggl : /);
  assert.match(r.teks, /Jam : /);
});

// ── Waktu antar paling cepat (untuk formulir) ──
test('paling cepat: 24 jam, pesan 26/12 21.52 → 27/12 20.00 lewat jam operasional → 28/12 07.00', () => {
  const w = siapkan().waktuPalingCepat_(24, WIB('2026-12-26T21:52:00'));
  assert.deepEqual([w.tgl, w.jam], ['2026-12-28', '07:00']);
});
test('paling cepat: 12 jam, pesan 26/12 21.52 → 27/12 10.00 (dibulatkan ke 30 menit)', () => {
  const w = siapkan().waktuPalingCepat_(12, WIB('2026-12-26T21:52:00'));
  assert.deepEqual([w.tgl, w.jam], ['2026-12-27', '10:00']);
});
test('paling cepat: lewat 23.00 → besok tidak bisa lagi', () => {
  const w = siapkan().waktuPalingCepat_(12, WIB('2026-12-26T23:10:00'));
  assert.deepEqual([w.tgl, w.jam], ['2026-12-28', '07:00']);
});
test('paling cepat: pesan pagi 24 jam → besok di jam yang sama', () => {
  const w = siapkan().waktuPalingCepat_(24, WIB('2026-12-26T08:10:00'));
  assert.deepEqual([w.tgl, w.jam], ['2026-12-27', '08:30']);
});

function siapForm() {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  g.Utilities = { formatDate: d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
  g.KK_BULAN = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'];
  g.infoPaketAI_ = () => ({ harga_default: 23000, min_order: 50, batas_jam: 24 });
  g.waktuPalingCepat_ = jm => (jm === 24 ? { tgl: '2026-12-28', jam: '11:00' } : null);
  g.kapitalKata_ = s => s.replace(/(^|\s)\S/g, c => c.toUpperCase());
  g.rupiahAI_ = n => 'Rp' + n.toLocaleString('id-ID');
  return g;
}
test('formulir 1: Qty (min. N pax) / Tggl (paling cepat …) / Jam (paling cepat …)', () => {
  const t = siapForm().teksFormAI_({ fase: 1, input: { produk: 'sarapan', paket: 'nasi lemak lengkap (hidang)' } }, {}, '');
  assert.equal(t, 'Mohon copy pesan ini dan lengkapi datanya :\n\nPaket : Nasi Lemak Lengkap (hidang) — Rp23.000\nQty (min. 50 pax) : \nTggl (paling cepat 28 des 26) : \nJam (paling cepat 11.00) : \n\n_Atau ketik saja, mis.: 50 kotak besok jam 11_\n\n_Ketik *BATAL* untuk membatalkan pesanan · *ADMIN* untuk dibantu admin._');
});
test('formulir 1 disalin beserta keterangan kurung → angka di kurung tidak terbaca sebagai isi', () => {
  const g = siapForm();
  let simpan = null;
  g.simpanUbahAI_ = (p, s) => { simpan = s; };
  g.parseTgl_ = v => (/30 des/.test(v) ? new Date(2026, 11, 30) : null);
  g.parseJam_ = v => (/12/.test(v) ? '12:00' : '');
  g.tglMelebihiBatas_ = () => false;
  g.cekBatasWaktuPesan_ = () => null;
  const r = g.prosesFormAI_('628111', { fase: 1, input: { produk: 'sarapan', paket: 'x' } },
    'Qty (min. 50 pax) : 60\nTggl (paling cepat 28 des 26) : 30 des\nJam (paling cepat 11.00) : ', { nama: 'X' });
  assert.equal(simpan.jumlah, 60);
  assert.equal(simpan.tgl, '2026-12-30');
  assert.match(r.teks, /\nJam \(paling cepat 11\.00\) : \n\n_Ketik \*BATAL\* untuk membatalkan pesanan · \*ADMIN\* untuk dibantu admin\._$/);
});

test('pesan custom menyebut batas tanggal dan ajakan ketik ADMIN (bukan nomor bot)', () => {
  const t = siapkan().teksPesananCustom_(HARI_INI);
  assert.match(t, /25 Jan 2027/);
  assert.match(t, /Ketik \*ADMIN\*/);
  assert.doesNotMatch(t, /822-8817-5957/);
  assert.match(t, /pesanan custom/i);
});
