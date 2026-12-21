# Admin AI WA pakai Gemini — design (short)

Tanggal: 2026-12-21 · Status: disetujui pemilik

## Intent
Tambah order tanpa menambah admin. Mulai dari masalah "chat WA telat dibalas": chat pelanggan dijawab otomatis
kapan saja oleh AI, supaya calon order tidak hilang. (Konteks: konsep "AI Marketing System 36 agents"; ini tahap pertama.)

## Kondisi sekarang
- `gas/AutoReplyBackend.js`: webhook Fonnte → handler. Urutan: Admin AI (bila `aiAktif_()`) → kata kunci (`gas/KataKunciBackend.js`) → sapaan template. Log di tab "WA Masuk". Masih mode uji: hanya `AUTO_REPLY_NOMOR_UJI = ["085272739729"]`.
- `gas/AdminAiBackend.js`: admin AI berbasis Claude (prompt, data menu, kebiasaan customer, riwayat 24 jam, tool `catat_order` & `serahkan_ke_tim`, batas 40/nomor/hari). Mati karena `ANTHROPIC_API_KEY` tidak bisa diisi (verifikasi kredit gagal).
- Gemini sudah dipakai Baca Nota (`gas/Bacanotabackend.js`, Script Property `GEMINI_API_KEY`, model `gemini-3.5-flash-lite`, cadangan `gemini-3.8-flash`, retry 500/503).

## Approaches
- **A. Gemini menggantikan mesin Claude di admin AI (dipilih).** Otak yang ada dipakai ulang; paling dekat ke tujuan (semua chat dijawab, draft order tercatat).
- B. Kata kunci tetap utama, Gemini hanya untuk pesan bebas — lebih hemat & bisa ditebak, tapi kaku; ditolak.
- C. Gemini hanya meringkas chat yang belum dibalas ke admin — paling aman, tapi admin tetap harus membalas; tidak menjawab "tanpa nambah admin".

## Goals
1. `balasAI_` memakai Gemini (function calling) dengan prompt, data menu, konteks customer, riwayat, dan dua tool yang sama.
2. Saklar penyedia: Script Property `AI_PENYEDIA` = `gemini` (default bila `GEMINI_API_KEY` ada) / `claude`. Kode Claude tetap ada.
3. `aiAktif_()` benar untuk penyedia terpilih (kunci yang sesuai terisi).
4. Gagal/kuota habis → `balasAI_` mengembalikan teks kosong + info, handler jatuh ke kata kunci lalu sapaan (perilaku handler yang ada).
5. Batas 40 balasan AI/nomor/hari dan jeda 12 jam setelah `serahkan_ke_tim` tetap.
6. Fungsi tes dari editor (`tesAdminAI`) jalan untuk Gemini tanpa kirim WA.

## Non-goals
TikTok/IG/Meta, follow up pelanggan lama, laporan pagi, Midtrans, perubahan alur kata kunci.

## Anti-goals
- AI menyatakan order pasti, memberi diskon/harga di luar data, atau menjawab pembayaran/komplain.
- Pelanggan tidak dibalas sama sekali karena Gemini error.
- Dibuka ke semua pelanggan tanpa persetujuan pemilik.

## Constraints
- Tahap 1 hanya nomor uji (085272739729). Membuka ke semua pelanggan = langkah terpisah, butuh persetujuan pemilik; sebelum itu pemilik memutuskan tier berbayar Gemini (privasi chat di tier gratis, kuota ±500/hari dibagi dengan Baca Nota).
- GAS backend (gas/ untracked di git) — deploy via clasp, tanya pemilik sebelum deploy; verifikasi via ping `build`.
- Regex/escape: edit dengan Edit tool (lihat memori regex-escape).

## Diserahkan ke builder
Pemetaan format pesan Claude ↔ Gemini (`contents`/`role: model`, `functionDeclarations`, `functionCall`/`functionResponse`), skema tool tanpa field yang tidak didukung Gemini (`additionalProperties`, `strict`), `systemInstruction`, temperature, batas putaran (4), retry 500/503 & model cadangan.
