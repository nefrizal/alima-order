// Data DP/Midtrans disimpan di tab DP_Data (bukan Script Properties yang dibatasi 50 di layar); pindahan satu kali dari properties.
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

function lembarPalsu() {
  const rows = [];
  const sh = {
    rows,
    getLastRow: () => rows.length,
    getRange: (r, c, n, m) => {
      if (typeof r === 'string') return { setNumberFormat() { return this; } };
      return {
        getValues: () => rows.slice(r - 1, r - 1 + (n || 1)).map(x => x.slice(c - 1, c - 1 + (m || 1))),
        getValue: () => rows[r - 1][c - 1],
        setValues: v => { v.forEach((row, i) => row.forEach((x, j) => { rows[r - 1 + i][c - 1 + j] = x; })); },
        setFontWeight() { return this; },
      };
    },
    appendRow: row => rows.push(row.slice()),
    deleteRow: r => rows.splice(r - 1, 1),
    setFrozenRows() {},
  };
  return sh;
}
function siapkan() {
  const g = muatGas('AdminAiBackend.js', 'AdminAiGemini.js', 'DpBackend.js');
  const sh = lembarPalsu(), p = {};
  g.SS_ID = 'x'; g.normalizePhone = s => String(s);
  g.SpreadsheetApp = { openById: () => ({ getSheetByName: n => (n === 'DP_Data' && sh.rows.length ? sh : null), insertSheet: () => sh }) };
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), setProperty: (k, v) => { p[k] = v; }, deleteProperty: k => { delete p[k]; }, getProperties: () => Object.assign({}, p) }) };
  return { g, sh, p };
}

test('simpan, baca, ubah, hapus di tab DP_Data', () => {
  const { g, sh } = siapkan();
  const d = g.dpData_();
  assert.equal(d.getProperty('dp_1'), null);
  d.setProperty('dp_1', '{"a":1}');
  d.setProperty('DP_SEQ', '1');
  assert.equal(sh.rows[0][0], 'Kunci', 'baris judul dibuat');
  assert.equal(g.dpData_().getProperty('dp_1'), '{"a":1}');
  g.dpData_().setProperty('dp_1', '{"a":2}');
  assert.equal(g.dpData_().getProperty('dp_1'), '{"a":2}');
  assert.equal(sh.rows.length, 3, 'ubah tidak menambah baris');
  g.dpData_().deleteProperty('dp_1');
  assert.equal(g.dpData_().getProperty('dp_1'), null);
  assert.equal(g.dpData_().getProperty('DP_SEQ'), '1');
  assert.deepEqual(Object.keys(g.dpData_().getProperties()), ['DP_SEQ']);
});

test('pindahan: dp_*, mt_*, DP_SEQ pindah ke DP_Data dan dihapus dari properties; pengaturan tetap', () => {
  const { g, p } = siapkan();
  Object.assign(p, { DP_SEQ: '5', 'dp_hp_628': '{"x":1}', 'dp_5': '{"no":"1"}', 'mt_DP-628-1': '{"hp":"628"}', MIDTRANS_SERVER_KEY: 'k', FONNTE_TOKEN: 't' });
  const r = g.dpPindahDariProps_();
  assert.equal(r.dipindah, 4);
  assert.deepEqual(Object.keys(p).sort(), ['FONNTE_TOKEN', 'MIDTRANS_SERVER_KEY']);
  assert.equal(g.dpData_().getProperty('DP_SEQ'), '5');
  assert.equal(g.dpBaca_('mt_DP-628-1').hp, '628');
  assert.equal(g.dpMenunggu_('628').x, 1);
});

test('nama pelanggan di pesan grup berhuruf kapital', () => {
  const { g } = siapkan();
  const kirim = [];
  g.normalizePhone = s => String(s);
  g.cariGrupWa_ = () => ({ id: 'G', t: 'T' });
  g.kirimFonnteDenganToken_ = (t, pl) => { kirim.push(pl.message); return { status: true }; };
  g.infoPaketAI_ = () => ({ harga_default: 5 });
  g.dpSimpanMenunggu_('628', { produk: 'snack', paket: 'mika 1 kue', jumlah_kotak: 30, perkiraan_total: 150000 }, { sebutan: 'Bapak', nama: 'nefrizal' });
  g.dpTerimaBukti_('628', { url: 'https://x/b.jpg' });
  assert.match(kirim[0], /Pak Nefrizal/);
});
