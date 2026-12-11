// Simpan hasil ekspor markdown konektor Claude Docs (JSON berisi base64) ke tools/resep/dokumen.md
// Pakai: node tools/resep/simpan-ekspor.js <file hasil ekspor>
const fs = require('fs'), path = require('path');
const j = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const cari = o => { if (typeof o === 'string' && o.length > 10000) return o; if (o && typeof o === 'object') for (const k in o) { const r = cari(o[k]); if (r) return r; } };
const md = Buffer.from(cari(j), 'base64').toString('utf8');
fs.writeFileSync(path.join(__dirname, 'dokumen.md'), md);
console.log('dokumen.md: ' + md.length + ' karakter');
