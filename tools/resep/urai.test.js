const test = require('node:test'), assert = require('node:assert/strict');
const u = require('./urai-dokumen');

test('pecahItem: koma desimal tidak memecah, awalan "File:"/"Bumbu halus:" dibuang', () => {
  assert.deepEqual(u.pecahItem('File: 0,6 bks Royco, 5 g Ajinomoto. Bumbu halus: 8 bawang merah; 1½ sdt garam'),
    ['0,6 bks Royco', '5 g Ajinomoto', '8 bawang merah', '1½ sdt garam']);
});

test('uraiItem: satuan dikenal, satuan default buah, kurung & kata olahan dibuang', () => {
  assert.deepEqual(u.uraiItem('1 kg ayam'), { bahan: 'ayam', qty: 1, satuan: 'kg' });
  assert.deepEqual(u.uraiItem('8 bawang merah'), { bahan: 'bawang merah', qty: 8, satuan: 'buah' });
  assert.deepEqual(u.uraiItem('200 g lengkuas parut'), { bahan: 'lengkuas', qty: 200, satuan: 'g' });
  assert.deepEqual(u.uraiItem('1,5 kg lele (± 10 ekor 150 g; file 15 kg / 100)'), { bahan: 'lele', qty: 1.5, satuan: 'kg' });
  assert.deepEqual(u.uraiItem('4 cm kunyit'), { bahan: 'kunyit', qty: 4, satuan: 'cm' });
  assert.deepEqual(u.uraiItem('2 bks tempe atau 5 potong tahu putih'), { bahan: 'tempe', qty: 2, satuan: 'bks' });
  assert.deepEqual(u.uraiItem('telur 30 g'), { bahan: 'telur', qty: 30, satuan: 'g' });
  assert.equal(u.uraiItem('garam secukupnya'), null);
});

test('rujukanBumbu: "½ resep Serundeng", "Tumis dasar", "Kuah bakso 1 resep", "Bumbu balado" dikenali', () => {
  const nama = ['Serundeng', 'Tumis dasar', 'Kuah bakso / sop', 'Bumbu balado / sambal merah'];
  assert.deepEqual(u.rujukanBumbu('½ resep Serundeng', nama), { nama: 'Serundeng', resep: 0.5 });
  assert.deepEqual(u.rujukanBumbu('Tumis dasar + 1 sdm bawang putih cincang', nama), { nama: 'Tumis dasar', resep: 1 });
  assert.deepEqual(u.rujukanBumbu('Kuah bakso 1 resep', nama), { nama: 'Kuah bakso / sop', resep: 1 });
  assert.deepEqual(u.rujukanBumbu('1 resep Bumbu balado dengan cabai iris kasar', nama), { nama: 'Bumbu balado / sambal merah', resep: 1 });
  assert.equal(u.rujukanBumbu('8 bawang merah', nama), null);
});

test('uraiDokumen: baris tabel jadi menu; rujukan menu "Sama dengan X" disalin', () => {
  const md = [
    '## Bumbu & saus dasar', '', '### Serundeng \\[Standar\\]', '', '- 200 g kelapa parut, 5 bawang merah', '',
    '## Lauk', '', '| Menu | Bahan (10 porsi) | Bumbu | Cara |', '| --- | --- | --- | --- |',
    '| Ayam goreng laos / Ayam lengkuas \\[Standar\\] | 1 kg ayam, 200 g lengkuas parut | ½ resep Serundeng | Goreng |',
    '| Ayam laos pedas \\[Standar\\] | Sama dengan Ayam goreng laos | Seperti Ayam lengkuas; file: 5 g Ajinomoto | Goreng |',
  ].join('\n');
  const d = u.uraiDokumen(md);
  assert.deepEqual(d.bumbu['Serundeng'], [{ bahan: 'kelapa', qty: 200, satuan: 'g' }, { bahan: 'bawang merah', qty: 5, satuan: 'buah' }]);
  const m1 = d.menu.find(m => m.nama.includes('Ayam lengkuas'));
  assert.deepEqual(m1.nama, ['Ayam goreng laos', 'Ayam lengkuas']);
  assert.deepEqual(m1.bumbu, [{ nama: 'Serundeng', resep: 0.5 }]);
  const m2 = d.menu.find(m => m.nama.includes('Ayam laos pedas'));
  assert.deepEqual(m2.bahan.map(b => b.bahan), ['ayam', 'lengkuas']);
  assert.deepEqual(m2.bumbu, [{ nama: 'Serundeng', resep: 0.5 }]);
  assert.deepEqual(m2.bahan.concat().length, 2);
  assert.ok(m2.tambahan.some(b => b.bahan === 'Ajinomoto'));
});

test('pecahItem: koma di dalam kurung tidak memecah; " + " memecah', () => {
  assert.deepEqual(u.pecahItem('500 g sayur campur (sawi, kol, wortel), 1 sdm saus tiram'), ['500 g sayur campur', '1 sdm saus tiram']);
  assert.deepEqual(u.pecahItem('Bahan Sambal merah + 50 g teri medan goreng'), ['Bahan Sambal merah', '50 g teri medan goreng']);
});

test('tabel 2 kolom di bawah ###: tiap menu memakai bahan paragraf bagian itu (Bakso)', () => {
  const md = ['## Lauk daging', '', '### Bakso', '', 'Adonan dasar (± 650 g): 500 g daging sapi giling, 50 g tapioka', '',
    '| Menu | Ukuran per porsi |', '| --- | --- |', '| Bakso besar | 1 butir ± 50 g |', '| Bakso kecil | 5 butir ± 10 g |'].join('\n');
  const d = u.uraiDokumen(md);
  const m = d.menu.find(x => x.nama.includes('Bakso kecil'));
  assert.deepEqual(m.bahan.map(b => b.bahan), ['daging sapi giling', 'tapioka']);
});

test('uraiItem: kata olahan di akhir & "± …" dibuang, potongan kalimat cara memasak ditolak', () => {
  assert.deepEqual(u.uraiItem('5 cabai merah iris serong'), { bahan: 'cabai merah', qty: 5, satuan: 'buah' });
  assert.deepEqual(u.uraiItem('3 bawang merah goreng diulek'), { bahan: 'bawang merah', qty: 3, satuan: 'buah' });
  assert.deepEqual(u.uraiItem('1 ekor ayam kampung ± 1 kg'), { bahan: 'ayam kampung', qty: 1, satuan: 'ekor' });
  assert.equal(u.uraiItem('3 cm kurangi cabai menjadi 4 dan tambah kunyit menjadi'), null);
  assert.equal(u.uraiItem('3 menit Rebus cabai'), null);
});

test('pola sisa: "dan <angka>" memecah, "a/b" pakai a, "1 ekor ayam 700 g", sachet, kata olahan di depan', () => {
  assert.deepEqual(u.pecahItem('2 cm kencur dan 1 sdm air asam'), ['2 cm kencur', '1 sdm air asam']);
  assert.deepEqual(u.uraiItem('1 paprika/timun'), { bahan: 'paprika', qty: 1, satuan: 'buah' });
  assert.deepEqual(u.uraiItem('1 ekor ayam 700 g'), { bahan: 'ayam', qty: 1, satuan: 'ekor' });
  assert.deepEqual(u.uraiItem('1 sachet terasi'), { bahan: 'terasi', qty: 1, satuan: 'bks' });
  assert.deepEqual(u.uraiItem('2 iris lengkuas'), { bahan: 'lengkuas', qty: 2, satuan: 'buah' });
  assert.deepEqual(u.uraiItem('2 telur didadar tipis'), { bahan: 'telur', qty: 2, satuan: 'buah' });
});

test('catatan varian bercetak miring di bagian ### tidak masuk resep dasar', () => {
  const md = ['## Lauk', '', '### Rendang daging \[Chef\]', '', '- **Bahan:** 500 g daging, 300 ml santan', '',
    '*Rendang kentang kecil*: resep yang sama + 250 g kentang baby, digoreng'].join('\n');
  const m = u.uraiDokumen(md).menu.find(x => x.nama.includes('Rendang daging'));
  assert.deepEqual(m.bahan.map(b => b.bahan), ['daging', 'santan']);
});
