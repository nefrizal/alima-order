// Batas waktu bayar DP (pemilik, 29/12): pesan DP menyebut "berlaku sampai jam HH.MM WIB"; lewat batas → draft Batal, bukti ditolak.
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

test('pesan DP menyebut batas jam bayar & batal otomatis', () => {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  g.barisBiayaAI_ = () => [];
  g.Utilities = { formatDate: d => String(d.getUTCHours() + 7).padStart(2, '0') + '.' + String(d.getUTCMinutes()).padStart(2, '0') };
  const batas = Date.parse('2026-12-29T03:02:00Z'); // 10.02 WIB
  const t = g.teksMintaDPAI_({ perkiraan_total: 1000000 }, '', batas);
  assert.match(t, /⏰ Pembayaran berlaku sampai jam 10\.02 WIB\. Lewat dari jam tersebut, pesanan batal otomatis\./);
  assert.ok(t.indexOf('⏰') < t.indexOf('Mohon share bukti transfer'));
});

function siapDp(menitLalu) {
  const g = muatGas('DpBackend.js');
  const data = {}, batal = [];
  g.dpData_ = () => ({ getProperty: k => (k in data ? data[k] : null), setProperty: (k, v) => { data[k] = String(v); }, deleteProperty: k => { delete data[k]; } });
  g.normalizePhone = s => String(s || '').replace(/\D/g, '');
  g.batalkanDraftAI_ = hp => batal.push(hp);
  g.Utilities = { formatDate: d => String(d.getUTCHours() + 7).padStart(2, '0') + '.' + String(d.getUTCMinutes()).padStart(2, '0') };
  data.dp_hp_62811 = JSON.stringify({ input: { paket: 'nasi kotak ayam' }, nama: 'Sari', sebutan: 'Ibu', t: Date.now() - menitLalu * 60000 });
  return { g, data, batal };
}
test('bukti transfer setelah batas waktu → ditolak, draft Batal, data menunggu dihapus', () => {
  const { g, data, batal } = siapDp(3); // DP_BATAS_MENIT_ = 2
  const r = g.dpTerimaBukti_('62811', { device: 'x' });
  assert.match(r.teks, /batas waktu pembayaran[\s\S]*sudah lewat[\s\S]*dibatalkan otomatis/i);
  assert.match(r.teks, /ADMIN/);
  assert.deepEqual(batal, ['62811']);
  assert.equal(data.dp_hp_62811, undefined);
  assert.equal(data.DP_SEQ, undefined); // tidak membuat kode DP
});
test('dpBatasDp_ = waktu pesan DP + DP_BATAS_MENIT_', () => {
  const { g } = siapDp(0);
  assert.equal(g.dpBatasDp_(1000), 1000 + 2 * 60000); // DP_BATAS_MENIT_ = 2 (uji)
});
