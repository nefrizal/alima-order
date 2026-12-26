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

test('pesan custom menyebut batas tanggal dan nomor admin pesanan custom', () => {
  const t = siapkan().teksPesananCustom_(HARI_INI);
  assert.match(t, /25 Jan 2027/);
  assert.match(t, /\+62 822-8817-5957/);
  assert.match(t, /wa\.me\/6282288175957/);
  assert.match(t, /pesanan custom/i);
});
