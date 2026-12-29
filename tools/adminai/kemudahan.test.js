// Kemudahan pesan (pemilik, 29/12): (1) ketik ADMIN kapan saja → diserahkan ke admin; (2) isian bebas satu kalimat
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

function siapkan() {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const props = {}, alarm = [];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; } }) };
  g.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) };
  g.kirimPeringatanAdmin_ = (p, k, alasan) => { alarm.push(alasan); return ''; };
  g.sapaNama_ = () => 'Bu Sari';
  g.AUTO_REPLY_NOMOR_UJI = []; g.normalizePhone = x => String(x || '').replace(/\D/g, '');
  return { g, props, alarm };
}

for (const t of ['ADMIN', 'admin', 'Admin aja', 'minta admin', 'hubungi admin dong', 'cs', 'bicara dengan admin 🙏']) {
  test('"' + t + '" → diserahkan ke admin, AI diam, admin diberi peringatan', () => {
    const { g, props, alarm } = siapkan();
    const r = g.balasAI_('62811', t, {});
    assert.match(r.teks, /^Baik Bu Sari, admin kami akan segera membalas di chat ini/);
    assert.ok(props.ai_serah_62811);
    assert.equal(alarm.length, 1);
  });
}
for (const t of ['admin nya ada?', 'apakah ini no admin nya?', 'nasi kotak untuk admin kantor']) {
  test('kalimat yang hanya menyebut admin ("' + t + '") tidak otomatis diserahkan', () => {
    const { g, props } = siapkan();
    g.aiSedangDiserahkan_ = () => false;
    try { g.balasAI_('62811', t, {}); } catch (e) {} // lanjut ke alur biasa (AI), bukan penyerahan
    assert.equal(props.ai_serah_62811, undefined);
  });
}

// (2) isian bebas: "50 kotak besok jam 11" dalam satu kalimat
function siapForm() {
  const { g } = siapkan();
  let simpan = null;
  g.simpanUbahAI_ = (p, s) => { simpan = s; };
  g.Utilities = { formatDate: d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
  g.parseTgl_ = v => { v = String(v).toLowerCase().trim(); return v === 'besok' ? new Date(2026, 11, 30) : /^30 des$/.test(v) ? new Date(2026, 11, 30) : /^31\/12$/.test(v) ? new Date(2026, 11, 31) : /^sabtu$/.test(v) ? new Date(2027, 0, 2) : null; };
  g.parseJam_ = v => { const m = String(v).match(/(\d{1,2})(?:[.:](\d{2}))?/); if (!m) return ''; let j = +m[1]; if (/sore|malam/.test(v) && j < 12) j += 12; if (/siang/.test(v) && j < 6) j += 12; return String(j).padStart(2, '0') + ':' + (m[2] || '00'); };
  g.tglMelebihiBatas_ = () => false; g.cekBatasWaktuPesan_ = () => null;
  g.minOrderAI_ = () => 0; g.infoPaketAI_ = () => null; g.kapitalKata_ = s => s;
  g.teksKonfirmasiBiayaAI_ = () => ''; g.keMenuSetelahForm1AI_ = (p, s) => { simpan = s; return { teks: 'RINGKASAN' }; };
  return { g, ambil: () => simpan };
}
const ST = () => ({ tahap: 'q_form', fase: 1, input: { produk: 'nasi kotak', paket: 'nasi kotak ayam' } });
for (const [kalimat, jml, tgl, jam] of [
  ['50 kotak besok jam 11', 50, '2026-12-30', '11:00'],
  ['100 pax, 30 des, jam 11.30', 100, '2026-12-30', '11:30'],
  ['pesan 60 box tgl 31/12 pukul 10', 60, '2026-12-31', '10:00'],
  ['75 porsi sabtu jam 2 siang', 75, '2027-01-02', '14:00'],
]) {
  test('isian bebas "' + kalimat + '" → Qty, tanggal, jam terbaca → ringkasan', () => {
    const { g, ambil } = siapForm();
    const r = g.prosesFormAI_('62811', ST(), kalimat, {});
    assert.equal(r.teks, 'RINGKASAN');
    const s = ambil();
    assert.equal(s.jumlah, jml); assert.equal(s.tgl, tgl); assert.equal(s.jam, jam);
  });
}
test('isian bebas sebagian ("50 kotak besok") → sisa yang kurang (Jam) ditanyakan', () => {
  const { g, ambil } = siapForm();
  g.teksFormAI_ = (s) => 'KURANG ' + ['jumlah', 'tgl', 'jam'].filter(k => s[k] === undefined).join(',');
  const r = g.prosesFormAI_('62811', ST(), '50 kotak besok', {});
  assert.equal(r.teks, 'KURANG jam');
  assert.equal(ambil().jumlah, 50);
});

// (3) Voice note di langkah formulir 1 (pemilik, 29/12)
function siapSuara(media) {
  const { g, ambil } = siapForm();
  g.ambilUbahAI_ = () => ST();
  g.aiSedangDiserahkan_ = () => false;
  g.UrlFetchApp = { fetch: () => ({ getResponseCode: () => 200, getBlob: () => ({ getBytes: () => [1, 2, 3] }) }) };
  g.Utilities.base64Encode = () => 'QUJD';
  let kirimGemini = null;
  g.panggilGemini_ = body => { kirimGemini = body; return { ok: true, data: { candidates: [{ content: { parts: [{ text: 'Lima puluh kotak besok jam 11.' }] } }] } }; };
  const keb = { media: media };
  return { g, ambil, keb, gemini: () => kirimGemini };
}
test('voice note TANPA link (paket Fonnte sekarang) di formulir → petunjuk ketik / mikrofon keyboard / ADMIN', () => {
  const { g, keb } = siapSuara({ url: '', ext: '' });
  const r = g.balasAI_('62811', 'non-text message', keb);
  assert.match(r.teks, /pesan suara belum bisa kami dengar/);
  assert.match(r.teks, /50 kotak besok jam 11/);
  assert.match(r.teks, /ADMIN/);
});
test('voice note DENGAN link audio → ditranskrip Gemini lalu mengisi Qty, tanggal, jam', () => {
  const { g, ambil, keb, gemini } = siapSuara({ url: 'https://x/a.ogg', ext: 'ogg' });
  const r = g.balasAI_('62811', 'non-text message', keb);
  assert.equal(r.teks, '🎤 _"Lima puluh kotak besok jam 11."_\n\nRINGKASAN');
  assert.equal(gemini().contents[0].parts[0].inline_data.mime_type, 'audio/ogg');
  const s = ambil(); assert.equal(s.jumlah, 50); assert.equal(s.tgl, '2026-12-30'); assert.equal(s.jam, '11:00');
});
test('bebasFormAI_ membaca angka kata dari transkrip ("lima puluh kotak")', () => {
  const b = siapkan().g.bebasFormAI_('lima puluh kotak besok jam sebelas');
  assert.equal(b.jumlah, '50'); assert.equal(b.tgl, 'besok'); assert.equal(b.jam, '11');
});
