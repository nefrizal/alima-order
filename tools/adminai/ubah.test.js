// Ringkasan bernomor + ubah item dengan ketik nomor (diproses kode, bukan AI). Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

const SLOTS = [
  { g: 'nasi', p: '', v: 'Nasi putih' },
  { g: 'lauk utama', p: 'ayam', v: 'Ayam bakar' }, { g: 'lauk utama', p: 'ikan', v: 'Ikan fillet asam manis' },
  { g: 'tambahan', p: '', v: 'Serut kentang' }, { g: 'sayur', p: '', v: 'Tumis buncis wortel' }, { g: 'sambal', p: '', v: 'Sambal terasi' },
  { g: 'kerupuk', p: '', v: 'Kerupuk udang kecil' }, { g: 'buah', p: '', v: 'Jeruk' }, { g: 'air mineral', p: '', v: 'Sanford 220' },
  { g: 'kemasan', p: '', v: 'Kotak warna 19x19' },
];
const OPSI = {
  'lauk utama|ayam': [['Ayam bakar', 'Ayam goreng kalasan', 'Ayam rendang'], [], []], 'lauk utama|ikan': [['Ikan fillet asam manis', 'Ikan balado'], [], []],
  'sambal|': [['Sambal terasi', 'Sambal ijo', 'Sambal merah'], ['Sambal bawang'], ['Sambal matah']], 'buah|': [['Jeruk', 'Semangka', 'Pisang'], [], []],
};
function siapkan(prop) {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js');
  const p = Object.assign({ GEMINI_API_KEY: 'k' }, prop), cache = {}, baris = [], ditulis = [];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; } }) };
  g.CacheService = { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
  g.Utilities = { formatDate: () => '20261223' };
  g.AUTO_REPLY_NOMOR_UJI = []; g.normalizePhone = s => String(s || '').replace(/\D/g, '');
  g.judul_ = s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
  g.slotDefault_ = () => SLOTS.map(s => Object.assign({}, s));
  // OPSI: [tahap1 (y1), tahap2 tambahan (y2), sisanya] — tiruan opsiBertahap_ di KataKunciBackend.js
  g.opsiBertahap_ = (s, th) => {
    const t = OPSI[s.g + '|' + (s.p || '')]; if (!t) return { list: [], tahap: 3, adaLagi: false };
    const lv = Math.min(3, th || 1), list = [].concat(t[0], lv >= 2 ? t[1] : [], lv >= 3 ? t[2] : []);
    if (s.v && !list.some(n => n.toLowerCase() === String(s.v).toLowerCase())) list.unshift(s.v);
    return { list: list.map(n => ({ n })), tahap: lv, adaLagi: lv < 3 };
  };
  g.sheetOrderWa_ = () => ({ appendRow: r => baris.push(r), getLastRow: () => 1 + baris.length,
    getRange: () => ({ getValues: () => baris.map(b => b), setValues: v => ditulis.push(v[0]) }) });
  g.barisOrderWa_ = (w, d, c) => [d, c];
  g.balasAIGemini_ = () => { throw new Error('AI tidak boleh dipanggil'); };
  return { g, cache, baris, ditulis };
}
const input = o => Object.assign({ nama: 'Nefrizal', produk: 'Nasi Kotak', paket: 'Nasi Kotak Ayam+Ikan Fillet', lauk_utama: 'Ayam goreng kalasan + Ikan fillet asam manis',
  lauk_tambahan: '', sayur: '', sambal: 'Sambal ijo', jumlah_kotak: 50, alamat: 'Pjb2', tgl_jam_antar: '2026-12-24 11:00',
  perkiraan_total: 0, catatan: '', lauk_utama_dikonfirmasi: true }, o || {});
const keb = { sebutan: 'Bapak', nama: 'Nefrizal' };

test('ringkasan: item bernomor 1..10 + "ketik nomor untuk perubahan item tersebut"', () => {
  const t = siapkan().g.ringkasanOrder_(input(), keb);
  assert.ok(t.includes([
    'Paket Nasi Kotak Ayam+Ikan Fillet',
    '0 Qty 50 kotak',
    '-----------------------------------------',
    '1 Nasi putih',
    '2 Ayam goreng kalasan',
    '3 Ikan fillet asam manis',
    '4 Serut kentang',
    '5 Tumis buncis wortel',
    '6 Sambal ijo',
    '7 Kerupuk udang kecil',
    '8 Jeruk',
    '9 Sanford 220',
    '10 Kotak warna 19x19',
    '-----------------------------------------',
    '11 📅 Kamis, 24 Desember 2026',
    '12 ⏰ Jam 11.00',
    '13 📍 Pjb2',
  ].join('\n')), t);
  assert.match(t, /\n-----------------------------------------\nmohon di cek dengan seksama setiap baris\n\*ketik\* angka di kiri baris untuk merubah baris tersebut\n\nketik \*OK\* jika pesanan sudah sesuai, ketik \*B\* jika batal\n\n_Ketik \*BATAL\* untuk membatalkan pesanan · \*ADMIN\* untuk dibantu admin\._$/);
});

function setelahCatat(o) {
  const s = siapkan(o);
  s.g.jalankanToolAI_('catat_order', input(), '62852', keb);
  return s;
}

test('ketik nomor item → pilihan bernomor dari tab Menu (pilihan sekarang ditandai ✅), tanpa AI', () => {
  const { g } = setelahCatat();
  const r = g.balasAI_('62852', '6', keb);
  assert.match(r.teks, /^Pilihan Sambal:\n\n1\. Sambal terasi\n2\. Sambal ijo ✅\n3\. Sambal merah\n0\. Pilihan lain/);
});

test('pilih nomor opsi → draft diperbarui, ringkasan baru dengan item yang diganti', () => {
  const { g, ditulis, baris } = setelahCatat();
  g.balasAI_('62852', '8', keb);
  const r = g.balasAI_('62852', '2', keb);
  assert.match(r.teks, /8 Semangka/);
  assert.match(r.teks, /6 Sambal ijo/);       // item lain tetap
  assert.match(r.teks, /\*ketik\* angka di kiri baris untuk merubah baris tersebut/);
  assert.equal(baris.length + ditulis.length, 2);       // tercatat lagi (perbarui / baris baru)
  assert.match(String((ditulis[0] || baris[1])[1]), /Buah → Semangka/);
});

test('ganti lauk utama 2 → hanya lauk ke-2 berubah', () => {
  const { g } = setelahCatat();
  g.balasAI_('62852', '3', keb);
  const r = g.balasAI_('62852', '2', keb);
  assert.match(r.teks, /2 Ayam goreng kalasan\n3 Ikan balado/);
});

test('bisa ubah beberapa kali berturut-turut', () => {
  const { g } = setelahCatat();
  g.balasAI_('62852', '6', keb); g.balasAI_('62852', '3', keb);
  g.balasAI_('62852', '8', keb);
  const r = g.balasAI_('62852', '3', keb);
  assert.match(r.teks, /6 Sambal merah/);
  assert.match(r.teks, /8 Pisang/);
});

test('item tanpa daftar pilihan → diminta mengetik pengganti; teks berikutnya jadi isinya', () => {
  const { g } = setelahCatat();
  assert.match(g.balasAI_('62852', '7', keb).teks, /ketik.*Kerupuk.*pengganti/i);
  assert.match(g.balasAI_('62852', 'kerupuk kulit', keb).teks, /7 Kerupuk kulit/i);
});

test('nomor item di luar daftar → pesan jelas, tetap tanpa AI', () => {
  const { g } = setelahCatat();
  assert.match(g.balasAI_('62852', '15', keb).teks, /Nomor 15 tidak ada.*1.14/);
});

test('pesan bukan angka > 2 menit setelah ringkasan → ke AI dan mode ubah berakhir', () => {
  const { g, cache } = setelahCatat();
  const st = JSON.parse(cache.ai_ubah_62852); st.selesai = Date.now() - 3 * 60000; cache.ai_ubah_62852 = JSON.stringify(st); // ringkasan 3 menit lalu
  let dipanggil = 0;
  g.balasAIGemini_ = () => { dipanggil++; return { teks: 'Sama-sama Pak 🙏', info: '' }; };
  assert.equal(g.balasAI_('62852', 'kalau tambah 10 kotak bisa?', keb).teks, 'Sama-sama Pak 🙏');
  assert.equal(g.balasAI_('62852', '1', keb).teks, 'Sama-sama Pak 🙏'); // angka sekarang ke AI lagi
  assert.equal(dipanggil, 2);
});

test('tanpa ringkasan sebelumnya, angka tetap ke AI', () => {
  const { g } = siapkan();
  g.balasAIGemini_ = () => ({ teks: 'AI', info: '' });
  assert.equal(g.balasAI_('62852', '1', keb).teks, 'AI');
});

test('pilihan item bertahap: rekomendasi dulu + "0. Pilihan lain"; 0 → y1+y2; 0 lagi → semua', () => {
  const { g } = setelahCatat();
  const t1 = g.balasAI_('62852', '6', keb).teks;
  assert.match(t1, /3\. Sambal merah\n0\. Pilihan lain\n\nKetik \*nomor pilihan\*, atau \*0\* untuk pilihan lain/);
  assert.doesNotMatch(t1, /Sambal bawang/);
  const t2 = g.balasAI_('62852', '0', keb).teks;
  assert.match(t2, /4\. Sambal bawang\n0\. Pilihan lain/);
  const t3 = g.balasAI_('62852', '0', keb).teks;
  assert.match(t3, /5\. Sambal matah\n\nKetik \*nomor pilihan\*\./);
  assert.doesNotMatch(t3, /Pilihan lain/);
  assert.match(g.balasAI_('62852', '5', keb).teks, /6 Sambal matah/);
});

for (const ok of ['ok', 'OK', 'oke', 'Ok siap', 'ya', 'baik', 'terima kasih', 'makasih', '👍', 'sip', 'ok terima kasih pak', 'Siap, makasih 🙏']) {
  test('setelah ringkasan akhir, "' + ok + '" → terima kasih + mohon tunggu konfirmasi (tanpa AI, tanpa ringkasan ulang)', () => {
    const { g, baris, ditulis } = setelahCatat();
    const r = g.balasAI_('62852', ok, keb);
    assert.match(r.teks, /^Pesanan sudah kami catat\.\n\nMohon transfer DP 50%[\s\S]*```1090031113798```/);
    assert.doesNotMatch(r.teks, /ringkasan|📦/);
    assert.equal(baris.length + ditulis.length, 1);    // tidak dicatat ulang
  });
}

test('ringkasan → "B" = pesanan dibatalkan (draft ditandai Batal); setelah OK, "B" tidak membatalkan', () => {
  const { g } = setelahCatat();
  let batal = 0; g.batalkanDraftAI_ = () => { batal++; };
  assert.match(g.balasAI_('62852', 'B', keb).teks, /^Baik, pesanan dibatalkan\./);
  assert.equal(batal, 1);
  const s2 = setelahCatat(); let b2 = 0; s2.g.batalkanDraftAI_ = () => { b2++; };
  s2.g.balasAI_('62852', 'ok', keb);
  s2.g.balasAI_('62852', 'b', keb);
  assert.equal(b2, 0);
});

test('setelah terima kasih, customer masih bisa ketik nomor untuk ubah item', () => {
  const { g } = setelahCatat();
  g.balasAI_('62852', 'ok', keb);
  assert.match(g.balasAI_('62852', '6', keb).teks, /Pilihan Sambal/);
});

// Tumpeng: susunan isi tetap — tampil tanpa "Grup:", tidak bisa diganti lewat nomor
function tumpeng() {
  const s = siapkan();
  s.g.slotDefault_ = () => [{ g: 'tumpeng a (20 porsi)', p: '', v: 'Nasi Kuning 20 porsi', tetap: true }, { g: 'tumpeng a (20 porsi)', p: '', v: 'Ayam Bakar 10 porsi', tetap: true }];
  s.g.jalankanToolAI_('tampilkan_menu', { produk: 'tumpeng', paket: 'Tumpeng Paket 20 Porsi', lauk_utama: '' }, '62852', keb);
  return s;
}
test('tumpeng: susunan isi bernomor tanpa label grup, ajakan hanya OK', () => {
  const { g } = tumpeng();
  const t = g.teksDaftarAI_();
  assert.match(t, /📦 Tumpeng Paket 20 Porsi\n1 Nasi Kuning 20 porsi\n2 Ayam Bakar 10 porsi\n\nketik \*OK\* bila sudah sesuai, \*0\* untuk kembali ke sebelumnya\./);
  assert.doesNotMatch(t, /perubahan item|Tumpeng a \(20/);
});
test('tumpeng: ketik nomor item → isi paket tetap, diarahkan OK', () => {
  const { g } = tumpeng();
  g.balasAIGemini_ = () => { throw new Error('AI tidak boleh dipanggil'); };
  assert.match(g.balasAI_('62852', '1', keb).teks, /isi paket ini sudah tetap.*OK/i);
  assert.match(g.balasAI_('62852', 'ok', keb).teks, /Qty : /);
});
