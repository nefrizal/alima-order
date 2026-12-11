# Impor Resep ke Tab Gramasi — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Setiap menu dari daftar 282 menu masak punya resep (bahan baku master + gram, basis 10 porsi) yang bisa dipindahkan ke tab `gramasi` setelah diperiksa.

**Architecture:** Resep yang belum ada ditulis dulu ke dokumen Claude Docs "Buku resep menu katering". Claude lalu menyalin isi dokumen ke data terstruktur `gas/ResepImporData.js`. Logika murni (urai bumbu, konversi takaran, cocokkan nama, status) ada di `gas/ResepImporInti.js` tanpa API Apps Script supaya bisa dites di Node; `gas/ResepImpor.js` membungkusnya dengan baca/tulis sheet dan dijalankan pemilik dari editor Apps Script.

**Tech Stack:** Google Apps Script (V8), clasp 3.4.1 (`clasp push`, tanpa deploy), Node 26 `node:test` + `vm` untuk tes, konektor Claude Docs untuk dokumen resep.

**Spec:** `docs/superpowers/specs/2026-12-11-impor-resep-gramasi-design.md`

## Global Constraints

- Basis porsi resep = **10 porsi**; kolom `porsi` di `gramasi` = 10.
- Format baris `gramasi` persis 6 kolom: `nama menu | kelompok | porsi | Bahan Baku | Gram | gram per porsi` (A–F); kolom G `harga satuan` diisi `sinkronKolomGramasiMenu_()`.
- Menu yang sudah punya baris di `gramasi` **tidak pernah ditimpa**.
- Bahan yang tidak ada di master BahanBaku (setelah `alias_bahan`) tidak boleh masuk `gramasi`.
- Bumbu dasar yang dipetakan di `bumbu_jadi_peta` → satu baris bumbu jadi; yang tidak dipetakan → diuraikan ke bahan mentah.
- Rentang takaran ("60–75 g") = nilai tengah; bahan bertanda "opsional", air, es, air sisa ungkep tidak dimasukkan.
- Resep baru di dokumen bertanda `[Chef]` hanya dengan link sumber yang benar-benar dibuka; tanpa sumber → `[Standar]`.
- `gas/` tidak dilacak git: perubahan di sana tidak di-commit; dikirim dengan `clasp push -f` dari `gas/`. Hanya `tools/` dan `docs/` yang di-commit (dengan izin pemilik).
- Nama menu dicocokkan ke kolom "item" tab Menu tanpa beda huruf besar/kecil dan spasi ganda.

## Review Focus

- **Nama menu digabung "/" di dokumen** ("Ayam goreng laos / Ayam lengkuas / …") → tiap nama jadi menu sendiri dengan resep yang sama. Tes: `menuGabungDipecah` di Task 2.
- **Bumbu dasar dirujuk pecahan** ("½ resep Serundeng", "¾ resep") → gram bahan bumbu × pecahan. Tes: `bumbuPecahanDikali` di Task 2.
- **Bahan sama muncul dari menu dan dari bumbu** (bawang putih di bumbu + di taburan) → dijumlahkan jadi satu baris. Tes: `bahanSamaDijumlah` di Task 2.
- **Satuan tak dikenal** ("1 papan", "0,2 bks" tanpa konversi) → status `TAKARAN?`, bukan gram 0 diam-diam. Tes: `satuanTakDikenalDitandai` di Task 2.
- **Menjalankan `terapkanGramasiUsulan` dua kali** → run kedua tidak menambah baris ganda (menu sudah ada → dilewati). Tes: `terapkanTidakGanda` di Task 3.

---

### Task 1: Tulis resep menu yang belum ada ke dokumen

**Files:**
- Modify: dokumen Claude Docs `12822552-2b29-40ba-a448-1e807f86efc7` (tab "Tab 1", node `8623ec81-ca77`)
- Create: `tools/resep/menu_masak.tsv` (salinan daftar 282 menu dari scratchpad, kolom `Group<TAB>Item`)

**Interfaces:**
- Produces: dokumen yang memuat resep untuk setiap menu di `menu_masak.tsv` yang belum ada di `gramasi`; format sama dengan bagian yang ada (tabel `Menu | Bahan (10 porsi) | Bumbu | Cara`, tanda `[Chef]`/`[Standar]`, link sumber di bawah judul bagian).

- [ ] **Step 1:** Salin daftar menu ke `tools/resep/menu_masak.tsv`; tulis `tools/resep/cek-cakupan.js` yang membaca `menu_masak.tsv` + teks dokumen (hasil `read` konektor, disimpan ke `tools/resep/dokumen.txt`) dan mencetak menu yang tidak ditemukan (normalisasi: huruf kecil, buang isi kurung, non-alfanumerik → spasi, `ricarica` → `rica rica`).
- [ ] **Step 2:** Jalankan `node tools/resep/cek-cakupan.js`. Expected: daftar ±90 menu belum ada (sayur, sambal, tahu/tempe, mie/bihun, bakso, lain-lain).
- [ ] **Step 3:** Per kelompok (sayur → sambal → tambahan tahu/tempe → mie/bihun/kentang → lauk sisa), tambahkan bagian/baris baru ke dokumen lewat konektor (`update` satu bagian per panggilan, sesuai `topic.index`). Pakai gramasi standar dari tabel "Cara pakai" (sayur 50 g/porsi, tambahan 50 g, sambal 20 g, dst.). Sumber chef: buka halamannya dulu; tidak ada → `[Standar]`.
- [ ] **Step 4:** Ambil ulang teks dokumen ke `tools/resep/dokumen.txt`, jalankan `node tools/resep/cek-cakupan.js`. Expected: 0 menu tidak ditemukan, kecuali yang dilaporkan pemilik sudah ada di `gramasi`.
- [ ] **Step 5:** Laporkan ke pemilik: daftar menu yang ditambahkan dan link dokumen, minta koreksi. Commit `tools/resep/` setelah izin.

### Task 2: Logika inti impor (murni, teruji di Node)

**Files:**
- Create: `gas/ResepImporInti.js`
- Test: `tools/resep/inti.test.js` (memuat file GAS lewat `vm.runInNewContext` dan memakai fungsinya)

**Interfaces:**
- Produces:
  - `parseTakaran_(teks: string) -> {qty: number, satuan: string} | null` — "1½ sdt" → `{qty:1.5, satuan:'sdt'}`, "60–75 g" → `{qty:67.5, satuan:'g'}`, "0,6 bks" → `{qty:0.6, satuan:'bks'}`.
  - `gramDari_(bahan: string, qty: number, satuan: string, konversi: Array<{bahan:string, satuan:string, gram:number}>) -> number | null` — baris khusus bahan mengalahkan `*`; null bila tak ada konversi.
  - `susunUsulan_(data: {bumbu: Object, menu: Array}, cfg: {konversi, bumbuJadi: Array<{bumbu, bahanJadi, gramPerResep}>, alias: Object<string,string>, masterBahan: Set<string>, menuTab: Map<string,{nama, group}>, menuAdaGramasi: Set<string>}) -> Array<UsulanRow>`
  - `UsulanRow = {menuDok, menuTab, kelompok, porsi:10, bahan, gram, gramPerPorsi, asal, takaranDok, status: 'SIAP'|'MENU TIDAK ADA'|'BAHAN BELUM TERDAFTAR'|'TAKARAN?'|'SUDAH ADA', catatan}`
  - Bentuk data menu: `{nama: string[], kelompok, bahan: [{bahan, qty, satuan, opsional?}], bumbu: [{nama, resep: number}]}`; bumbu: `{ [nama]: [{bahan, qty, satuan}] }` per 1 resep.

- [ ] **Step 1: Tulis tes yang gagal** di `tools/resep/inti.test.js`:
  - `parseTakaran`: `'1½ sdt'→{1.5,'sdt'}`, `'60–75 g'→{67.5,'g'}`, `'0,6 bks'→{0.6,'bks'}`, `'¾ resep'→{0.75,'resep'}`.
  - `gramDari`: bawang merah 8 buah dengan konversi `{bawang merah,buah,5}` → 40; `* sdm 12` → 2 sdm gula = 24; satuan `papan` tanpa konversi → null.
  - `menuGabungDipecah`: menu `nama:['Ayam goreng laos','Ayam lengkuas']` → baris untuk keduanya, gram sama.
  - `bumbuPecahanDikali`: `bumbu:[{nama:'Serundeng',resep:0.5}]`, Serundeng berisi kelapa 200 g → baris kelapa 100 g.
  - `bahanSamaDijumlah`: bawang putih 20 g dari menu + 24 g dari bumbu → satu baris 44 g.
  - `bumbuJadiMengganti`: peta `{bumbu:'Bumbu rendang', bahanJadi:'Bumbu rendang jadi', gramPerResep:200}`, menu 1 resep → satu baris `Bumbu rendang jadi` 200 g, tidak ada bahan mentah bumbu rendang.
  - `satuanTakDikenalDitandai`: satuan `papan` → status `TAKARAN?`, gram kosong.
  - Status lain: nama tidak di `menuTab` → `MENU TIDAK ADA`; bahan tidak di `masterBahan` setelah alias → `BAHAN BELUM TERDAFTAR`; menu di `menuAdaGramasi` → `SUDAH ADA`.
  - `gramPerPorsi` = gram / 10, dibulatkan 4 desimal; bahan `opsional` dan bahan bernama `air` tidak muncul.
- [ ] **Step 2:** `node --test tools/resep/` → FAIL (fungsi belum ada).
- [ ] **Step 3:** Implementasikan ketiga fungsi di `gas/ResepImporInti.js` (tanpa `SpreadsheetApp`; nama bahan dibandingkan huruf kecil + trim; urutan pencocokan bahan: `alias` lalu `masterBahan`).
- [ ] **Step 4:** `node --test tools/resep/` → PASS.

### Task 3: Data resep + pembungkus Apps Script

**Files:**
- Create: `gas/ResepImporData.js` (`const RESEP_IMPOR_DATA_ = {bumbu: {...}, menu: [...]}`)
- Create: `gas/ResepImpor.js`
- Create: `tools/resep/validasi-data.js`
- Test: `tools/resep/impor.test.js`

**Interfaces:**
- Consumes: `susunUsulan_`, `gramDari_`, `parseTakaran_` (Task 2); `hapusCacheGramasi_()`, `sinkronKolomGramasiMenu_()`, `sheetTabMenuGramasi_()`, `grupMenuMap_()`, `ambilMasterBahanMap_()`, `getOrCreate(nama, headers)` (sudah ada di `gas/`).
- Produces (dijalankan dari editor): `buatGramasiUsulan()`, `terapkanGramasiUsulan()`; helper murni `pilihMenuSiap_(rows: UsulanRow[], menuAdaGramasi: Set<string>) -> Map<menuTab, UsulanRow[]>` (menu yang semua barisnya `SIAP` atau `OK`, belum ada di `gramasi`).

- [ ] **Step 1:** Susun `gas/ResepImporData.js` dari dokumen (Claude membaca tiap bagian lewat konektor dan menyalin ke JSON; takaran dokumen disimpan apa adanya di `takaranDok` untuk ditampilkan).
- [ ] **Step 2:** `tools/resep/validasi-data.js`: setiap rujukan `bumbu.nama` ada di `data.bumbu`; setiap nama di `menu_masak.tsv` (minus yang dilaporkan sudah di `gramasi`) ada di data; setiap `qty` > 0. Jalankan `node tools/resep/validasi-data.js` → Expected: `OK`, 0 masalah.
- [ ] **Step 3: Tes gagal** `tools/resep/impor.test.js`: `terapkanTidakGanda` — `pilihMenuSiap_` dengan menu yang sudah di `menuAdaGramasi` → tidak dipilih; menu dengan satu baris `TAKARAN?` → tidak dipilih; baris berstatus `OK` (diubah pemilik) dianggap siap.
- [ ] **Step 4:** Implementasikan `gas/ResepImpor.js`:
  - `buatGramasiUsulan()`: buat/isi awal tab `konversi_takaran` (`bahan | satuan | gram`, isi awal: `* sdm 12`, `* sdt 4`, `garam | sdt 6`, `bawang merah | buah 5`, `bawang putih | siung 4`, `bawang putih | buah 4`, `kemiri | buah 2`, `cabai rawit | buah 1`, `cabai merah | buah 10`, `tomat | buah 80`, `bombay | buah 150`, `telur | butir 60`, `kunyit/jahe/lengkuas | cm 5`, `serai | batang 15`, `daun salam/daun jeruk | lembar 0.5`, `* ml 1`, `* L 1000`, `* kg 1000`, `* g 1`), tab `bumbu_jadi_peta` (`bumbu dasar | nama bahan jadi | gram per resep`, semua bumbu dasar tercantum, kolom 2–3 kosong kecuali yang punya angka "File:" di dokumen), tab `alias_bahan` (diisi pasangan yang cocok otomatis + baris kosong untuk yang belum); tidak menimpa isi tab pengaturan yang sudah ada. Lalu tulis ulang tab `gramasi_usulan` dengan kolom `UsulanRow` dan log ringkasan status.
  - `terapkanGramasiUsulan()`: baca `gramasi_usulan`, `pilihMenuSiap_`, tambahkan baris 6 kolom ke `gramasi` (kelompok = Group tab Menu), `hapusCacheGramasi_()`, `sinkronKolomGramasiMenu_()`, log menu dipindah/dilewati.
- [ ] **Step 5:** `node --test tools/resep/` → PASS; `node -e "new Function(require('fs').readFileSync('gas/ResepImpor.js','utf8'))"` dan sama untuk dua file GAS lain → tanpa error.
- [ ] **Step 6:** `cd gas && clasp push -f` → daftar file memuat `ResepImpor.js`, `ResepImporData.js`, `ResepImporInti.js`.

### Task 4: Uji coba bersama pemilik

**Files:** tidak ada perubahan kode kecuali perbaikan dari hasil uji.

- [ ] **Step 1:** Pemilik menjalankan `buatGramasiUsulan` dari editor (file `ResepImpor`), mengirim log. Expected: jumlah menu per status; `SIAP` mayoritas.
- [ ] **Step 2:** Pemilik melengkapi `alias_bahan`, `bumbu_jadi_peta`, `konversi_takaran`, menjalankan ulang sampai `BAHAN BELUM TERDAFTAR` dan `TAKARAN?` habis atau diterima.
- [ ] **Step 3:** Pemilik menjalankan `terapkanGramasiUsulan`, mengirim log; cek tab `gramasi` bertambah dan kolom G terisi.
- [ ] **Step 4:** Pemilik membuka Belanja Otomatis untuk tanggal dengan order menu baru → bahan muncul; grafik Pengeluaran ↻ → batang Rencana berubah.
