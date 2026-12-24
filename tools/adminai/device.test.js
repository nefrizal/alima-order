// Dua device bot WA (0822-8817-5957 & 0813-7807-6436): pesan ke keduanya dibalas, balasan lewat device penerima.
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');

function siapkan(prop, deviceTok) {
  const g = muatGas('AutoReplyBackend.js');
  const p = Object.assign({}, prop), cache = {};
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (k in p ? p[k] : null), getProperties: () => Object.assign({}, p), setProperty: (k, v) => { p[k] = v; } }) };
  g.CacheService = { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
  g.normalizePhone = s => { let d = String(s || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '62' + d.slice(1); return d; };
  g.deviceFonnte_ = tok => deviceTok[tok] || '';
  g.nomorInternal_ = () => ({});
  return g;
}

test('pesan ke device kedua (0813-7807-6436) tidak dilewati', () => {
  const g = siapkan({}, {});
  assert.equal(g.alasanTidakDibalas_({ sender: '6281200000000', message: 'halo', device: '6281378076436' }, '6281200000000'), '');
  assert.equal(g.alasanTidakDibalas_({ sender: '6281200000000', message: 'halo', device: '6282288175957' }, '6281200000000'), '');
  assert.match(g.alasanTidakDibalas_({ sender: '6281200000000', message: 'halo', device: '6289999999999' }, '6281200000000'), /device lain/);
});

test('pesan antar device bot sendiri → dilewati', () => {
  const g = siapkan({}, {});
  assert.match(g.alasanTidakDibalas_({ sender: '6282288175957', message: 'halo', device: '6281378076436' }, '6282288175957'), /sendiri/i);
});

test('token dipilih sesuai device penerima (cari di semua Script Property FONNTE_TOKEN*)', () => {
  const g = siapkan({ FONNTE_TOKEN_ALIMA: 'tokA', FONNTE_TOKEN_2: 'tokB' }, { tokA: '6282288175957', tokB: '6281378076436' });
  assert.equal(g.tokenUntukDevice_('6281378076436'), 'tokB');
  assert.equal(g.tokenUntukDevice_('6282288175957'), 'tokA');
  assert.equal(g.tokenUntukDevice_(''), 'tokA');            // tanpa info device → device utama
  assert.equal(g.tokenUntukDevice_('6289999999999'), '');
});
