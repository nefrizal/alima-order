// Validasi gas/ResepImporData.js: rujukan bumbu ada, qty > 0, semua menu sasaran (menu_masak.tsv) ada di data.
const fs = require('fs'), path = require('path'), vm = require('vm');
const { norm, menuSasaran } = require('./cek-cakupan');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'gas', 'ResepImporData.js'), 'utf8') + ';this.D=RESEP_IMPOR_DATA_;', ctx);
const D = ctx.D, masalah = [];
const namaData = new Set(); D.menu.forEach(m => m.nama.forEach(n => namaData.add(norm(n))));
D.menu.forEach(m => {
  m.bumbu.forEach(r => { if (!D.bumbu[r.nama]) masalah.push('bumbu tidak ada: ' + r.nama + ' (' + m.nama[0] + ')'); });
  m.bahan.forEach(b => { if (!(b.qty > 0)) masalah.push('qty tidak valid: ' + m.nama[0] + ' / ' + b.bahan); });
});
menuSasaran(fs.readFileSync(path.join(__dirname, 'menu_masak.tsv'), 'utf8')).forEach(m => {
  if (!namaData.has(norm(m.item))) masalah.push('menu sasaran tidak ada di data: ' + m.item);
});
console.log(masalah.length ? masalah.join('\n') + '\n' + masalah.length + ' masalah' : 'OK, 0 masalah');
process.exitCode = masalah.length ? 1 : 0;
