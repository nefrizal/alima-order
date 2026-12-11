// Simulasi buatGramasiUsulan di Node: master = semua nama bahan dokumen, tab Menu = menu_masak.tsv, konversi = KONVERSI_AWAL_.
const fs = require('fs'), vm = require('vm'), path = require('path');
const g = require('./muat-gas')('ResepImporInti.js', 'ResepImporData.js');
const D = vm.runInContext('RESEP_IMPOR_DATA_', g);
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'gas', 'ResepImpor.js'), 'utf8');
const K = vm.runInNewContext(src.match(/const KONVERSI_AWAL_ = (\[[\s\S]*?\]\.map\(r => \[r\[0\]\.trim\(\), r\[1\], r\[2\]\]\));/)[1]);
const { menuSasaran } = require('./cek-cakupan');
const sas = menuSasaran(fs.readFileSync(path.join(__dirname, 'menu_masak.tsv'), 'utf8'));
const menuTab = new Map(sas.map(m => [m.item.toLowerCase(), { nama: m.item, group: m.group }]));
const nd = new Set(); D.menu.forEach(m => m.bahan.forEach(b => nd.add(b.bahan.toLowerCase()))); Object.values(D.bumbu).forEach(a => a.forEach(b => nd.add(b.bahan.toLowerCase())));
const rows = g.susunUsulan_(D, { konversi: K.map(r => ({ bahan: r[0], satuan: r[1], gram: r[2] })), bumbuJadi: [], alias: {}, masterBahan: nd, menuTab, menuAdaGramasi: new Set() });
const per = {}, u = ['SIAP', 'TAKARAN?'];
rows.filter(r => r.menuTab).forEach(r => { if (!per[r.menuTab] || u.indexOf(r.status) > u.indexOf(per[r.menuTab])) per[r.menuTab] = r.status; });
const c = {}; Object.values(per).forEach(s => { c[s] = (c[s] || 0) + 1; });
console.log('menu sasaran: ' + sas.length + ' · terisi: ' + Object.keys(per).length + ' ' + JSON.stringify(c));
console.log('tidak terisi: ' + sas.filter(m => !per[m.item]).map(m => m.item).join(' | '));
const t = {}; rows.filter(r => r.status === 'TAKARAN?').forEach(r => { const k = r.takaranDok.split('; ')[0].replace(/^[\d.]+ /, ''); t[k] = (t[k] || 0) + 1; });
console.log('TAKARAN?: ' + Object.entries(t).sort((a, b) => b[1] - a[1]).map(x => x[0] + '×' + x[1]).join(', '));
