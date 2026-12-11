// Cek menu dari menu_masak.tsv yang belum punya resep di dokumen.md (ekspor "Buku resep menu katering").
// Pakai: node tools/resep/cek-cakupan.js
const fs = require('fs'), path = require('path');
const dir = __dirname;

const norm = s => String(s || '').toLowerCase()
  .replace(/\[(standar|chef|perlu konfirmasi)\]/g, '')
  .replace(/\(.*?\)/g, '')
  .replace(/ricarica/g, 'rica rica')
  .replace(/[^a-z0-9]+/g, ' ').trim();

// Nama menu di dokumen: sel pertama baris tabel + judul ### yang bertanda resep.
// "A / B" = dua nama; "Sop sayuran + bakso ikan / + daging cincang" → "Sop sayuran + bakso ikan", "Sop sayuran + daging cincang".
function namaDariDokumen(md) {
  const out = new Set();
  const tambah = teks => {
    const bagian = teks.split(/\s+\/\s*/).map(x => x.trim()).filter(Boolean); // "1/2 kg" bukan pemisah
    const dasar = (bagian[0] || '').split('+')[0].trim();
    bagian.forEach(b => out.add(norm(b.startsWith('+') ? dasar + ' ' + b : b)));
  };
  md.split('\n').forEach(l => {
    const t = l.trim();
    if (t.startsWith('|')) {
      const sel = t.split('|')[1] || '';
      const nm = sel.replace(/\*+/g, '').trim();
      if (nm && !/^(menu|kelompok|-+|:?-+:?)$/i.test(nm)) tambah(nm); // tanda resep bisa hanya di judul bagian
    } else if (/^#{3}\s/.test(t) && /\[(Standar|Chef|Perlu konfirmasi)\]/.test(t)) {
      tambah(t.replace(/^#+\s*/, ''));
    }
  });
  return out;
}

function menuSasaran(tsv) {
  const seen = new Map();
  tsv.trim().split(/\r?\n/).forEach(l => {
    const [group, item] = l.split('\t');
    if (item && !seen.has(item.trim().toLowerCase())) seen.set(item.trim().toLowerCase(), { group: group.trim(), item: item.trim() });
  });
  return [...seen.values()];
}

if (require.main === module) {
  const md = bacaDokumen(path.join(dir, 'dokumen.md'));
  const ada = namaDariDokumen(md);
  const sasaran = menuSasaran(fs.readFileSync(path.join(dir, 'menu_masak.tsv'), 'utf8'));
  const belum = sasaran.filter(m => !ada.has(norm(m.item)));
  console.log('Menu sasaran: ' + sasaran.length + ' · nama resep di dokumen: ' + ada.size + ' · belum ada: ' + belum.length);
  console.log(belum.map(m => m.item).join(' | '));
}
// Ekspor markdown meng-escape karakter: "\[Standar\]" → "[Standar]"
function bacaDokumen(p) { return fs.readFileSync(p, 'utf8').replace(/\\([\[\]*_&#+.\-()!])/g, '$1'); }
module.exports = { norm, namaDariDokumen, menuSasaran, bacaDokumen };
