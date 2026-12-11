# Impor "Buku resep menu katering" ke tab gramasi

Tanggal: 2026-12-11 · Status: rancangan, menunggu persetujuan

## Tujuan dan alasan

Purchasing ingin daftar belanja (nama barang + satuan + jumlah) langsung muncul ketika order masuk.
Mesinnya sudah ada: **Belanja Otomatis** dan batang **Rencana** di grafik Pengeluaran menghitung
porsi order × resep di tab `gramasi`. Yang kurang adalah **resep**: tab Menu punya 425 menu, dan
sebagian besar menu masak belum punya baris di tab `gramasi`. Akibatnya order menu itu tidak masuk
daftar belanja.

Pemilik sudah menyusun resepnya di dokumen Claude Docs **"Buku resep menu katering"**
(https://claude.ai/artifact/3HZQHi22T1S1UUuFmKQY8W): sekitar 185 baris resep yang mencakup
sekitar 225 nama menu, semua untuk 10 porsi. Proyek ini menerjemahkan dokumen itu ke tab `gramasi`.

## Daftar menu sasaran

Daftar resmi = **282 menu masak** yang tampil di tab order (dikirim pemilik 2026-12-11; kolom Group + Item tab Menu: lauk utama, sambal, sayur, tambahan). Sumber resep per menu, berurutan:

1. **Sudah ada di tab `gramasi`** → dibiarkan, tidak ditimpa.
2. **Ada di dokumen "Buku resep menu katering"** → diterjemahkan dari dokumen.
3. **Belum ada di keduanya** (perkiraan awal 50–90 menu, terutama sayur, sambal, tahu/tempe, mie/bihun, bakso) → Claude menulis resepnya dulu **ke dalam dokumen** sebagai resep baru bertanda [Chef] (diadaptasi dari resep chef terkenal, dengan link sumber yang benar-benar dibuka) atau [Standar] bila tidak ada sumber chef, dengan format dan standar gramasi yang sama (10 porsi). Pemilik bisa membaca dan mengoreksi di dokumen, lalu semuanya ikut diterjemahkan.

Kelompok di tab `gramasi` = kolom Group tab Menu.

## Sasaran

- Setiap menu di dokumen yang cocok dengan nama di tab Menu mendapat baris di tab `gramasi`:
  `nama menu | kelompok | porsi=10 | Bahan Baku | Gram | gram per porsi`.
- Bahan memakai **nama master BahanBaku** supaya harga, stok, dan satuan di Belanja Otomatis jalan.
- Resep diuraikan sampai **bahan baku + gram** sesuai header tab `gramasi`. Menu yang di dapur memakai
  **bumbu jadi** dari pemasok bisa dipetakan ke bumbu jadi itu lewat tab `bumbu_jadi_peta` (keputusan
  pemilik: bumbu jadi). Bumbu dasar yang tidak dipetakan diuraikan ke bahan mentahnya.
- Semua hasil diperiksa manusia dulu sebelum masuk ke tab `gramasi`.

## Bukan sasaran

- Mengubah alur Belanja Otomatis, Permintaan Bahan, atau Setup Gramasi.
- Menyinkronkan dokumen secara terus-menerus. Ini impor sekali jalan. Resep yang berubah kemudian
  diedit lewat Setup Gramasi seperti biasa, atau impor dijalankan ulang.
- Menu di luar daftar 282 menu masak (minuman, snack beli jadi, dll.).

## Anti-sasaran (gagal walau "jalan")

- Menimpa resep yang sudah ada di tab `gramasi` tanpa persetujuan.
- Gram yang meleset jauh masuk diam-diam ke daftar belanja (misalnya "8 bawang merah" jadi 8 g).
- Bahan dengan nama yang tidak ada di master BahanBaku masuk ke `gramasi` (Belanja Otomatis akan
  memunculkannya sebagai "bahan belum terdaftar").

## Batasan

- Claude tidak bisa membaca/menulis Google Sheet langsung dan tidak bisa menjalankan Apps Script
  (`clasp run` tidak tersedia). Data dibawa lewat file `.js` di `gas/` (di-`clasp push`), lalu
  pemilik menjalankan fungsinya dari editor Apps Script.
- Tab `gramasi` dibaca dengan indeks kolom tetap oleh `Gramasibackend.js` (A nama menu, B kelompok,
  C porsi, D bahan, E gram, F gram per porsi). Baris baru harus persis berformat itu.
- Kuota versi Apps Script terbatas (200); fungsi impor dijalankan dari editor, jadi cukup `clasp push`
  tanpa deploy.

## Pendekatan yang dipertimbangkan

1. **Terjemahan sekali jalan oleh Claude + tab usulan untuk diperiksa (dipilih).** Claude mengurai
   dokumen jadi data terstruktur, fungsi Apps Script menyusun tab `gramasi_usulan` dengan nama
   menu/bahan yang sudah dicocokkan dan gram hasil konversi, pemilik memeriksa, lalu satu fungsi
   memindahkan baris yang disetujui. Cepat untuk ±225 menu dan semua angka bisa dicek.
2. **Mengetik ulang lewat Setup Gramasi.** Akurat tapi terlalu lambat untuk ±225 menu.
3. **Fitur impor di aplikasi.** Aplikasi tidak bisa membaca Claude Docs; dokumen cukup diterjemahkan
   sekali, jadi fitur permanen tidak sebanding.

## Rancangan

### 1. Data resep terstruktur (dibuat Claude, sekali)

File `gas/ResepImporData.js` berisi konstanta JSON hasil urai dokumen:

- `RESEP_BUMBU_DASAR_`: ±18 bumbu/saus dasar (Bumbu kuning ungkep, Tepung crispy, Saus asam manis,
  Bumbu rica-rica, Bumbu balado, Bumbu bali, Bumbu rujak, Bumbu gulai/kalio, Bumbu semur,
  Saus telur asin, Saus teriyaki, Saus lada hitam, Serundeng, Sambal hijau, Bumbu kacang,
  Kuah bakso/sop, Bumbu pletok, Tumis dasar, Kuah sop sayur). Tiap bumbu = daftar bahan
  `{bahan, qty, satuan}` untuk **1 resep**.
- `RESEP_MENU_`: tiap baris resep = `{namaMenu: [...nama digabung "/" dipisah], kelompok, porsi: 10,
  bahan: [{bahan, qty, satuan}], bumbu: [{nama, jumlahResep}], tanda: Standar|Chef|Perlu konfirmasi}`.
  "1 resep Bumbu X", "½ resep Serundeng", "Tumis dasar + …" menjadi rujukan `bumbu`.
  Takaran "File: …" dipakai apa adanya (gram/ml dari file dapur).
- Takaran rentang ("60–75 g") memakai nilai tengah; "opsional" tidak dimasukkan dan dicatat.

### 2. Tab pengaturan yang bisa diedit pemilik (dibuat otomatis, diisi awal oleh Claude)

- **`konversi_takaran`**: `bahan (atau *) | satuan | gram per satuan`. Contoh awal: `bawang merah | buah | 5`,
  `bawang putih | siung | 4`, `* | sdm | 12`, `* | sdt | 4`, `kunyit | cm | 5`, `telur | butir | 60`,
  `* | ml | 1`, `* | L | 1000`, `* | kg | 1000`. Baris khusus bahan mengalahkan baris `*`.
- **`bumbu_jadi_peta`**: `bumbu dasar | nama bahan jadi di master BahanBaku | gram bumbu jadi per 1 resep`.
  Kalau kolom bahan jadi terisi, menu yang memakai bumbu dasar itu mendapat **satu baris bumbu jadi**
  (gram = gram per resep × jumlah resep). Kalau kosong, bumbu dasar diuraikan ke bahan mentahnya.
  Claude mengisi awal dari takaran "File:" yang ada di dokumen (mis. bumbu rawon 100 g / 10 porsi);
  sisanya dikosongkan untuk pemilik.
- **`alias_bahan`**: `nama di dokumen | nama di master BahanBaku`. Diisi awal oleh fungsi dengan
  pencocokan otomatis; baris yang tak cocok dibiarkan kosong untuk pemilik.

### 3. Fungsi Apps Script (file `gas/ResepImpor.js`)

- **`buatGramasiUsulan()`** — membaca data + tiga tab pengaturan + tab Menu + master BahanBaku +
  tab `gramasi`, lalu menulis ulang tab **`gramasi_usulan`**:
  `nama menu (dokumen) | nama menu (tab Menu) | kelompok | porsi | Bahan Baku (master) | Gram |
  gram per porsi | asal (bahan / bumbu jadi / uraian bumbu X) | takaran dokumen | status | catatan`.
  - Nama menu dicocokkan ke kolom "item" tab Menu tanpa beda huruf/spasi; tak cocok → status
    `MENU TIDAK ADA`.
  - Bahan dicocokkan lewat `alias_bahan` lalu master BahanBaku; tak cocok → `BAHAN BELUM TERDAFTAR`.
  - Satuan tanpa konversi → `TAKARAN?`.
  - Menu yang sudah punya resep di tab `gramasi` → `SUDAH ADA` (tidak akan dipindah).
  - Bahan yang sama dalam satu menu dijumlahkan.
  - Semua baris lain → `SIAP`.
  - Log ringkasan: jumlah menu per status, daftar bahan/satuan yang belum dikenal.
  - Fungsi ini aman dijalankan berulang; tidak mengubah tab `gramasi`.
- **`terapkanGramasiUsulan()`** — memindahkan menu yang **semua barisnya `SIAP`** (atau diubah pemilik
  menjadi `OK`) ke tab `gramasi` dalam format 6 kolom baku, porsi 10, lalu `hapusCacheGramasi_()`
  dan `sinkronKolomGramasiMenu_()`. Menu yang sudah ada di `gramasi` dilewati. Log: menu yang
  dipindah dan yang dilewati beserta alasannya.

### 4. Alur pemakaian

1. Claude menulis data + fungsi, `clasp push` (tanpa deploy).
2. Pemilik menjalankan `buatGramasiUsulan`, lalu memeriksa tab `gramasi_usulan`, melengkapi
   `alias_bahan`, `bumbu_jadi_peta`, dan `konversi_takaran`, menjalankan ulang sampai statusnya bersih.
3. Pemilik menjalankan `terapkanGramasiUsulan`.
4. Belanja Otomatis dan grafik Pengeluaran (↻) memakai resep baru.

## Diputuskan pemilik

- Pendekatan 1 (terjemahan + tab usulan).
- Bumbu yang di dapur dibeli jadi → daftar belanja memakai bumbu jadi.

## Keputusan Claude (bisa dikoreksi)

- Basis porsi 10 sesuai dokumen.
- Nilai awal tabel konversi takaran (perlu dicek pemilik).
- Rentang takaran pakai nilai tengah; bahan "opsional" tidak dimasukkan.
- Menu yang sudah punya resep di `gramasi` tidak ditimpa.
- Air, es, dan air sisa ungkep tidak dimasukkan sebagai bahan belanja.

## Diserahkan ke pelaksana

- Cara mengurai teks dokumen (Claude membacanya lewat konektor Claude Docs, lalu menyusun JSON).
- Nama tab dan urutan kolom detail di tab pengaturan.
