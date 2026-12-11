# Ubah satuan bahan dari Belanja Otomatis (rancangan singkat)

**Tujuan:** admin bisa mengganti satuan bahan dari aplikasi, misalnya telur dari kg ke butir, tanpa membuka sheet.

**Disetujui pemilik (2026-12-11):** perubahan dilakukan di kolom Satuan tabel Belanja Otomatis, dan hanya oleh admin.

**Cara kerja:**
- Di baris Total maupun baris per tanggal, satuan tampil sebagai tautan "kg ✎" untuk admin. Role lain tetap melihat teks biasa.
- Admin mengisi satuan baru. Untuk satuan hitung (butir, ikat, bks, dan sejenisnya) admin juga wajib mengisi berat 1 satuan dalam gram. Satuan berat atau volume (kg, gram, liter, ml) tidak perlu isian berat.
- Backend `ubahSatuanBahan` (gas/SatuanBahan.js) hanya untuk admin, dicek lewat ADMIN_STRICT_ACTIONS_. Fungsi ini menulis kolom "Satuan Default" dan "Gram per Satuan" di BahanBaku. Kalau kolom "Gram per Satuan" belum ada, kolom itu dibuat.
- Angka tersimpan untuk bahan itu ikut dikonversi:
  - harga di HargaBahanOtomatis dikali gramBaru/gramLama;
  - stok di StokKoreksiHarian dan StokTeoriBulanan dikali gramLama/gramBaru.
  - Kalau berat satuan lama tidak diketahui (misalnya ikat tanpa berat), angka tidak dikonversi dan admin diberi peringatan.
- Resep di tab gramasi tetap dalam gram, jadi tidak berubah. Riwayat harga di PermintaanBahan tetap mencatat satuannya sendiri per baris, sehingga biaya per porsi tetap benar.

**Pendekatan yang dipertimbangkan:**
- Dibuka juga dari daftar Permintaan Bahan untuk leader dapur dan pembelian: tidak dipakai, karena pemilik memilih hanya admin dan hanya di Belanja Otomatis.
- Satuan diganti tanpa mengonversi angka lama: tidak dipakai, karena harga per kg akan terbaca sebagai harga per butir.

**Tes:** tools/satuan/satuan.test.js menguji faktor konversi dan validasi input.
