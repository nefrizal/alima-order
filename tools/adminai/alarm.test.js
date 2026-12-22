// Chat diserahkan ke tim → 1 pesan peringatan WA ke admin sales. Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

function siapkan(o) {
  o = o || {};
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const p = Object.assign({}, o.prop), kirim = [];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; } }) };
  g.normalizePhone = s => { let d = String(s || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '62' + d.slice(1); return d; };
  g.AUTO_REPLY_NOMOR_UJI = ['085272739729'];
  g.tokenAlima_ = () => 'tok';
  g.kirimFonnteDenganToken_ = (tok, pl) => { if (o.gagal) throw new Error('fonnte down'); kirim.push([tok, pl]); return { status: true }; };
  g.AI_PESAN_ = 'kotaknya bisa ganti warna? harganya berapa';
  return { g, p, kirim };
}
const keb = { sebutan: 'Bapak', nama: 'Nefrizal' };

test('serahkan_ke_tim → peringatan ke admin sales 6281371790122', () => {
  const { g, kirim } = siapkan();
  const r = g.jalankanToolAI_('serahkan_ke_tim', { alasan: 'minta ubah packaging & harga' }, '6281200000000', keb);
  assert.match(r, /Diserahkan ke tim/);
  assert.ok(kirim.length >= 1); // nomor tambahan sementara (pengetesan) boleh ada
  assert.equal(kirim[0][0], 'tok');
  assert.equal(kirim[0][1].target, '6281371790122');
  const m = kirim[0][1].message;
  assert.match(m, /PERLU RESPON/);
  assert.match(m, /Pak Nefrizal/);
  assert.match(m, /6281200000000/);
  assert.match(m, /minta ubah packaging & harga/);
  assert.match(m, /kotaknya bisa ganti warna\? harganya berapa/);
  assert.match(m, /wa\.me\/6281200000000/);
  assert.doesNotMatch(m, /\[UJI\]/);
});

test('nomor uji → peringatan ditandai [UJI]', () => {
  const { g, kirim } = siapkan();
  g.jalankanToolAI_('serahkan_ke_tim', { alasan: 'komplain' }, '6285272739729', keb);
  assert.match(kirim[0][1].message, /^\[UJI\]/);
});

test('Script Property ADMIN_SALES_WA menggantikan daftar nomor (boleh beberapa, dipisah koma)', () => {
  const { g, kirim } = siapkan({ prop: { ADMIN_SALES_WA: '0811111111, 0822222222' } });
  g.jalankanToolAI_('serahkan_ke_tim', { alasan: 'x' }, '6281200000000', keb);
  assert.deepEqual(kirim.map(k => k[1].target), ['62811111111', '62822222222']);
});

test('Fonnte gagal → penyerahan tetap jalan, tidak melempar', () => {
  const { g, p } = siapkan({ gagal: true });
  const r = g.jalankanToolAI_('serahkan_ke_tim', { alasan: 'x' }, '6281200000000', keb);
  assert.match(r, /Diserahkan ke tim/);
  assert.match(r, /peringatan admin gagal/i);
  assert.ok(p.ai_serah_6281200000000);
});

test('balasAI_ menyimpan pesan customer untuk peringatan', () => {
  const { g, kirim } = siapkan({ prop: { GEMINI_API_KEY: 'k' } });
  g.Utilities = { formatDate: () => '20261222' };
  g.balasAIGemini_ = (hp, pesan, k) => { g.jalankanToolAI_('serahkan_ke_tim', { alasan: 'nego' }, hp, k); return { teks: 'ok', info: '' }; };
  g.balasAI_('6281200000000', 'bisa diskon 10%?', keb);
  assert.match(kirim[0][1].message, /bisa diskon 10%\?/);
});

// ── Kata kunci komplain / bayar (saat AI mati/gagal) juga memicu peringatan ──
test('peringatanKataKunci_: komplain & bayar → peringatan dengan alasan jelas', () => {
  const a = siapkan();
  assert.equal(a.g.peringatanKataKunci_('komplain', '6281200000000', keb, 'nasinya basi'), '');
  assert.match(a.kirim[0][1].message, /Alasan: Komplain/);
  assert.match(a.kirim[0][1].message, /Pesan terakhir: "nasinya basi"/);
  const b = siapkan();
  b.g.peringatanKataKunci_('bayar', '6281200000000', keb, 'no rekening berapa?');
  assert.match(b.kirim[0][1].message, /Alasan: Pembayaran/);
});

test('peringatanKataKunci_: aturan lain (harga, menu, order-draft) → tidak ada peringatan', () => {
  const { g, kirim } = siapkan();
  ['harga', 'menu', 'order-draft', 'pesan', ''].forEach(a => g.peringatanKataKunci_(a, '6281200000000', keb, 'x'));
  assert.equal(kirim.length, 0);
});

test('peringatanKataKunci_: gagal kirim → keterangan untuk kolom Info, tidak melempar', () => {
  const { g } = siapkan({ gagal: true });
  assert.match(g.peringatanKataKunci_('komplain', '6281200000000', keb, 'x'), /peringatan admin gagal/i);
});

test('handler: peringatan kata kunci dipanggil setelah balasan terkirim', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'gas', 'AutoReplyBackend.js'), 'utf8');
  assert.match(src, /if \(aturanKK\) tandaiKataKunci_\(pengirim, aturanKK\);\s*\n\s*if \(aturanKK\) info \+= peringatanKataKunci_\(aturanKK, pengirim, keb, pesan\);/);
});
