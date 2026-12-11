// Urai dokumen.md (ekspor "Buku resep menu katering") → data resep terstruktur → gas/ResepImporData.js
// Pakai: node tools/resep/urai-dokumen.js   (menulis gas/ResepImporData.js + ringkasan)
const fs = require('fs'), path = require('path');
const { bacaDokumen } = require('./cek-cakupan');

const SATUAN = ['kg', 'g', 'gr', 'gram', 'ml', 'l', 'liter', 'sdm', 'sdt', 'cm', 'butir', 'buah', 'siung', 'lembar', 'batang',
  'ikat', 'bks', 'bungkus', 'sachet', 'pack', 'kaleng', 'potong', 'ekor', 'tusuk', 'pcs', 'bonggol', 'ruas', 'papan', 'gelas', 'genggam', 'helai', 'tangkai', 'buah'];
const OLAHAN = /\s+(parut|iris(an)?( tipis| kasar| serong)?|cincang( halus)?|memar|geprek|halus|sangrai|goreng|rebus|kupas|potong.*|dadu.*|belah.*|bubuk|segar|utuh|matang|haluskan|dihaluskan|diulek|diblender|dihancurkan|kocok|didadar( tipis)?|serut|korek api|kecil|besar)$/i;
// Potongan kalimat cara memasak yang terbaca sebagai item — ditolak
const BUKAN_BAHAN = /\b(kurangi|tambah(kan)?|menjadi|menit|masukkan|aduk|masak|didihkan|sampai|hingga|angkat)\b/i;
const PECAHAN = '½¼¾⅓⅔⅛';
const ANGKA = new RegExp('^(\\d+(?:[.,]\\d+)?\\s*[' + PECAHAN + ']?|[' + PECAHAN + '])(\\s*[–-]\\s*(\\d+(?:[.,]\\d+)?\\s*[' + PECAHAN + ']?|[' + PECAHAN + ']))?\\s*');

function angka(s) {
  const t = String(s).trim(); let n = 0;
  const m = t.match(/^(\d+(?:[.,]\d+)?)?\s*([½¼¾⅓⅔⅛])?$/);
  if (!m) return NaN;
  if (m[1]) n += Number(m[1].replace(',', '.'));
  if (m[2]) n += { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125 }[m[2]];
  return n;
}

// Pecah isi sel/baris jadi item: pemisah , ; . (bukan koma/titik desimal), buang awalan "Kata:".
function pecahItem(teks) {
  return String(teks || '')
    .replace(/\([^()]*\)/g, ' ') // keterangan dalam kurung dibuang (bisa berisi koma)
    .replace(/(\d)[,.](\d)/g, '$1§$2')
    .split(/[,;]|\.(?=\s|$)|\s\+\s|\s+dan\s+(?=[\d½¼¾⅓⅔⅛])/)
    .map(x => x.replace(/§/g, ',').trim())
    .map(x => x.replace(/^([A-Za-zÀ-ÿ ()\/-]{2,40}):\s*/, '').trim())
    .map(x => x.replace(/^(tambah|dan|\+)\s+/i, '').trim())
    .filter(Boolean);
}

// "8 bawang merah" → {bahan, qty, satuan}; "telur 30 g" juga; tanpa angka → null
function uraiItem(teks) {
  let s = String(teks || '').replace(/\(.*?\)/g, ' ').replace(/\s+atau\s+.*$/i, '').replace(/\s+/g, ' ').trim();
  let m = s.match(ANGKA), qty, rest;
  if (m && m[0].trim()) {
    const a = angka(m[1]), b = m[3] ? angka(m[3]) : null;
    qty = b != null && !isNaN(b) ? (a + b) / 2 : a; rest = s.slice(m[0].length).trim();
  } else {
    const m2 = s.match(/^(.*?)\s+(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)$/); // "telur 30 g"
    if (!m2) return null;
    qty = Number(m2[2].replace(',', '.')); rest = m2[3] + ' ' + m2[1];
  }
  if (!(qty > 0) || !rest) return null;
  const kata = rest.split(' ');
  let satuan = 'buah';
  if (SATUAN.includes(kata[0].toLowerCase())) { satuan = kata.shift().toLowerCase(); }
  if (satuan === 'gr' || satuan === 'gram') satuan = 'g';
  if (satuan === 'liter') satuan = 'l';
  if (satuan === 'bungkus' || satuan === 'sachet') satuan = 'bks';
  let bahan = kata.join(' ').replace(/^(lagi|untuk|iris|potongan)\s+/i, '').replace(/\s*±.*$/, '').replace(/\s+\d+(?:[.,]\d+)?\s*(g|kg|gr)$/i, '').split('/')[0].trim();
  if (BUKAN_BAHAN.test(bahan)) return null;
  for (let i = 0; i < 3; i++) bahan = bahan.replace(OLAHAN, '').trim();
  if (!bahan || /resep/i.test(bahan)) return null;
  return { bahan, qty: Math.round(qty * 1000) / 1000, satuan };
}

const normNama = s => String(s || '').toLowerCase().replace(/\[.*?\]|\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Rujukan ke bumbu dasar: "½ resep X", "X 1 resep", "Tumis dasar …", "1 resep Bumbu balado dengan …"
function rujukanBumbu(teks, namaBumbu) {
  const t = normNama(teks);
  let terbaik = null;
  namaBumbu.forEach(nb => normNama(nb).split(/\s+\b(?=)/).length && [nb, ...nb.split('/').map(x => x.trim())].forEach(alias => {
    const a = normNama(alias);
    if (a.length >= 5 && (t === a || t.includes(a)) && (!terbaik || a.length > terbaik.len)) terbaik = { nama: nb, len: a.length };
  }));
  if (!terbaik) return null;
  if (!/resep/i.test(teks) && !t.startsWith(normNama(terbaik.nama).split(' ')[0]) && !/^(tumis dasar|kuah)/i.test(teks.trim())) {
    // "Bumbu balado" tanpa kata resep: hanya kalau item diawali nama bumbu itu
    if (!t.startsWith(normNama(terbaik.nama).slice(0, 5))) return null;
  }
  let resep = 1;
  const m = String(teks).match(/([\d.,]+\s*[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛])\s*resep/i);
  if (m) resep = angka(m[1].replace(/\s/g, '')) || 1;
  if (/\d/.test(teks) && !/resep/i.test(teks) && uraiItem(teks)) return null; // "8 bawang merah" dll.
  return { nama: terbaik.nama, resep };
}

function namaMenu(sel) {
  const bagian = String(sel).replace(/\*+/g, '').replace(/\[.*?\]/g, '').split(/\s+\/\s*/).map(x => x.trim()).filter(Boolean);
  const dasar = (bagian[0] || '').split('+')[0].trim();
  return bagian.map(b => b.startsWith('+') ? dasar + ' ' + b : b).map(b => b.replace(/\s*\(.*?\)\s*/g, ' ').trim());
}

function uraiDokumen(md) {
  md = md.replace(/\\([\[\]*_&#+.\-()!])/g, '$1');
  const baris = md.split(/\r?\n/);
  const bumbu = {}, menu = [];
  let h2 = '', h3 = null, h3Isi = [];
  const tutupH3 = () => {
    if (!h3) return;
    const items = [], refs = [];
    h3Isi.forEach(l => pecahItem(l).forEach(it => { const r = rujukanBumbu(it, Object.keys(bumbu)); if (r) refs.push(r); else { const x = uraiItem(it); if (x) items.push(x); } }));
    const nama = h3.replace(/\[.*?\]/g, '').trim();
    const isBumbu = /bumbu & saus dasar/i.test(h2) || /^(tumis dasar|kuah sop sayur)$/i.test(nama);
    if (isBumbu) bumbu[nama] = items;
    else if (/\[(Standar|Chef|Perlu konfirmasi)\]/.test(h3) && items.length) menu.push({ nama: namaMenu(h3), bahan: items, bumbu: refs, tambahan: [], sumber: h2 });
    h3 = null; h3Isi = [];
  };
  const tabel = [];
  baris.forEach(l => {
    const t = l.trim();
    if (/^##\s/.test(t) && !/^###/.test(t)) { tutupH3(); h2 = t.replace(/^#+\s*/, ''); return; }
    if (/^###\s/.test(t)) { tutupH3(); h3 = t.replace(/^#+\s*/, ''); return; }
    if (t.startsWith('|')) {
      const sel = t.split('|').slice(1, -1).map(x => x.trim());
      if (/^(menu|nama di tab order)$/i.test(sel[0]) || /^:?-+:?$/.test(sel[0])) return;
      if (sel.length >= 3 && !/cara pakai/i.test(h2)) tabel.push({ sel, h2 });
      // tabel 2 kolom (mis. ukuran Bakso) di bawah ###: menu memakai bahan paragraf bagian itu
      else if (sel.length === 2 && h3) tabel.push({ sel, h2, isiH3: h3Isi.slice() });
      return;
    }
    // baris isi bagian ###: bullet (bukan langkah bernomor) atau paragraf berisi takaran
    // "*Varian*: …" = catatan varian, bukan bahan resep dasar
    if (h3 && !/^\*[^*]+\*:/.test(t) && (/^[-*]\s/.test(t) || (/\d/.test(t) && /,/.test(t) && !/^\d+\.\s/.test(t) && (!/^(adaptasi|dasar|setiap|untuk|mengacu|resep)/i.test(t) || /^untuk semua menu/i.test(t)))))
      h3Isi.push(t.replace(/^[-*]\s*/, '').replace(/\*\*/g, ''));
  });
  tutupH3();

  const namaBumbu = Object.keys(bumbu);
  const cariMenu = nm => { const k = normNama(nm); return menu.find(m => m.nama.some(n => normNama(n) === k)) || menu.find(m => m.nama.some(n => k.startsWith(normNama(n)) && normNama(n).length > 6)); };
  const RUJUK = /^(sama dengan|seperti|bumbu|adonan|memakai|bahan)\s+(.+)$/i;
  const uraiSel = teks => {
    const items = [], refs = [], menuRef = [];
    pecahItem(teks).forEach(it => {
      const rb = rujukanBumbu(it, namaBumbu); if (rb) { refs.push(rb); return; }
      const x = uraiItem(it); if (x) { items.push(x); return; }
      const rm = it.match(RUJUK); if (rm) menuRef.push(rm[2]);
    });
    return { items, refs, menuRef };
  };
  tabel.forEach(({ sel, h2: bag, isiH3 }) => {
    if (isiH3) {
      const z = uraiSel(isiH3.join(', '));
      menu.push({ nama: namaMenu(sel[0]), bahan: z.items, bumbu: z.refs, tambahan: [], sumber: bag });
      return;
    }
    const peta = /nama menu di tab order/i.test(bag); // tabel "Nama di tab order | Memakai resep | Catatan"
    const b = peta ? { items: [], refs: [], menuRef: [sel[1].split('+')[0].trim()] } : uraiSel(sel[1]);
    if (peta) { const plus = sel[1].split('+').slice(1).join(','); if (plus) b.items.push(...pecahItem(plus).map(uraiItem).filter(Boolean)); }
    const z = peta ? { items: [], refs: [], menuRef: [] } : uraiSel(sel[2] || '');
    menu.push({ nama: namaMenu(sel[0]), bahan: b.items, bumbu: b.refs.concat(z.refs), tambahan: z.items, refBahan: b.menuRef, refBumbu: z.menuRef, sumber: bag });
  });
  // Selesaikan rujukan ke menu lain (dua putaran untuk rantai pendek)
  const masalah = [];
  for (let i = 0; i < 2; i++) menu.forEach(m => {
    (m.refBahan || []).splice(0).forEach(r => { const x = cariMenu(r); if (x && x !== m) { m.bahan.push(...x.bahan.map(o => ({ ...o }))); m.bumbu.push(...x.bumbu); m.tambahan.push(...x.tambahan); } else if (i) masalah.push(m.nama[0] + ' → ' + r); else (m._sisaB = m._sisaB || []).push(r); });
    (m.refBumbu || []).splice(0).forEach(r => { const x = cariMenu(r); if (x && x !== m) { m.bumbu.push(...x.bumbu); m.tambahan.push(...x.tambahan); } else if (i) masalah.push(m.nama[0] + ' → ' + r); else (m._sisaZ = m._sisaZ || []).push(r); });
    if (!i) { m.refBahan = m._sisaB || []; m.refBumbu = m._sisaZ || []; delete m._sisaB; delete m._sisaZ; }
  });
  menu.forEach(m => {
    delete m.refBahan; delete m.refBumbu;
    // rujukan bumbu yang sama (mis. tersalin dari kolom Bahan dan Bumbu) dihitung sekali
    const seen = new Set(); m.bumbu = m.bumbu.filter(r => { const k = r.nama + '|' + r.resep; if (seen.has(k)) return false; seen.add(k); return true; });
  });
  return { bumbu, menu, masalah };
}

if (require.main === module) {
  const md = bacaDokumen(path.join(__dirname, 'dokumen.md'));
  const d = uraiDokumen(md);
  const data = { bumbu: d.bumbu, menu: d.menu.map(m => ({ nama: m.nama, bahan: m.bahan.concat(m.tambahan), bumbu: m.bumbu })) };
  const out = '// DIBUAT OTOMATIS oleh tools/resep/urai-dokumen.js dari "Buku resep menu katering" — jangan diedit manual.\n' +
    'const RESEP_IMPOR_DATA_ = ' + JSON.stringify(data) + ';\n';
  fs.writeFileSync(path.join(__dirname, '..', '..', 'gas', 'ResepImporData.js'), out);
  const kosong = data.menu.filter(m => !m.bahan.length && !m.bumbu.length).map(m => m.nama[0]);
  const bumbuKosong = Object.keys(d.bumbu).filter(k => !d.bumbu[k].length);
  console.log('Bumbu dasar: ' + Object.keys(d.bumbu).length + ' (kosong: ' + bumbuKosong.join(', ') + ') · menu: ' + data.menu.length + ' · menu tanpa bahan: ' + kosong.length + ' · rujukan tak ketemu: ' + d.masalah.length);
  if (kosong.length) console.log('Tanpa bahan: ' + kosong.join(' | '));
  if (d.masalah.length) console.log('Rujukan: ' + d.masalah.join(' | '));
}
module.exports = { pecahItem, uraiItem, rujukanBumbu, uraiDokumen, namaMenu };
