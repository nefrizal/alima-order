// Sapaan: di depan nama Pak/Bu ("Pak Nefrizal"), tanpa nama Bapak/Ibu ("menghubungi Bapak"). Jalankan: node --test tools/adminai/
const test = require('node:test'), assert = require('node:assert/strict');
const muatGas = require('../resep/muat-gas');
const g = muatGas('AutoReplyBackend.js', 'KataKunciBackend.js', 'AdminAiBackend.js', 'AdminAiGemini.js');

test('sebutanDariGender_ tetap formal (dipakai sapaan tanpa nama & notifikasi resmi)', () => {
  assert.equal(g.sebutanDariGender_('bp.'), 'Bapak');
  assert.equal(g.sebutanDariGender_('bu'), 'Ibu');
  assert.equal(g.sebutanDariGender_('kak'), 'Kak');
});

test('sapaNama_: dengan nama → Pak/Bu + nama; tanpa nama → Bapak/Ibu; Kak/Mba tetap', () => {
  assert.equal(g.sapaNama_({ sebutan: 'Bapak', nama: 'Nefrizal' }), 'Pak Nefrizal');
  assert.equal(g.sapaNama_({ sebutan: 'Ibu', nama: 'Sari' }), 'Bu Sari');
  assert.equal(g.sapaNama_({ sebutan: 'Bapak', nama: '' }), 'Bapak');
  assert.equal(g.sapaNama_({ sebutan: 'Ibu' }), 'Ibu');
  assert.equal(g.sapaNama_({ sebutan: 'Kak', nama: 'Rina' }), 'Kak Rina');
  assert.equal(g.sapaNama_({ sebutan: 'Mba', nama: '' }), 'Mba');
});

test('kebiasaanCustomer_ menyimpan sebutan formal (bukan Pak/Bu)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'gas', 'AutoReplyBackend.js'), 'utf8');
  assert.match(src, /hasil\.sebutan = sebutanDariGender_\(r\[2\]\);/);
});

test('sapaan di kode chat memakai sapaNama_', () => {
  const baca = f => require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'gas', f), 'utf8');
  assert.doesNotMatch(baca('KataKunciBackend.js'), /k\.nama \? k\.sebutan \+ " " \+ k\.nama : k\.sebutan/);
  assert.doesNotMatch(baca('AutoReplyBackend.js'), /k\.nama \? k\.sebutan \+ " " \+ k\.nama : k\.sebutan/);
});

test('ringkasan: dengan nama "Pak Nefrizal", tanpa nama "Bapak"', () => {
  g.slotDefault_ = () => [];
  const inp = { paket: 'P', jumlah_kotak: 1, alamat: 'A', tgl_jam_antar: '2026-12-24 11:00', lauk_utama: 'Ayam' };
  assert.match(g.ringkasanOrder_(inp, { sebutan: 'Bapak', nama: 'Nefrizal' }), /^Baik Pak Nefrizal,/);
  assert.match(g.ringkasanOrder_(inp, { sebutan: 'Bapak', nama: '' }), /^Baik Bapak,/);
});

test('prompt & konteks AI menjelaskan aturan Pak/Bapak', () => {
  g.Utilities = { formatDate: () => 'Selasa, 22 Desember 2026 07:00' };
  assert.match(g.promptSistemAdmin_(), /tanpa nama/i);
  const k = g.konteksCustomerAI_('62852', { dikenal: true, sebutan: 'Bapak', nama: 'Nefrizal' });
  assert.match(k, /Pak Nefrizal/);
  assert.match(k, /Bapak/);
});

test('nama ditulis kapital tiap kata', () => {
  assert.equal(g.sapaNama_({ sebutan: 'Bapak', nama: 'nefrizal' }), 'Pak Nefrizal');
  assert.equal(g.sapaNama_({ sebutan: 'Ibu', nama: 'siti AMINAH' }), 'Bu Siti AMINAH'); // huruf besar yang sudah ada dibiarkan
});

test('ringkasan: nama paket kapital tiap kata', () => {
  g.slotDefault_ = () => [];
  const t = g.ringkasanOrder_({ paket: 'nasi kotak ayam', jumlah_kotak: 25, alamat: 'A', tgl_jam_antar: 'besok', lauk_utama: 'Ayam' }, { sebutan: 'Bapak', nama: 'nefrizal' });
  assert.match(t, /^Baik Pak Nefrizal,/);
  assert.match(t, /Paket Nasi Kotak Ayam\n0 Qty 25 kotak/);
});
