# Admin AI WA pakai Gemini — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin AI WhatsApp (`balasAI_`) berjalan dengan Gemini, dengan saklar `AI_PENYEDIA` sehingga mesin Claude tetap bisa dipakai lagi.

**Architecture:** Mesin Gemini di file baru `gas/AdminAiGemini.js` (konversi pesan, skema tool, panggilan HTTP + retry, loop function-calling). `gas/AdminAiBackend.js` tetap memegang prompt, data, tool, penjaga (jeda serah, batas harian); `balasAI_` memilih mesin lewat `aiPenyedia_()`. Handler WA (`gas/AutoReplyBackend.js`) tidak diubah: teks kosong → kata kunci → sapaan.

**Tech Stack:** Google Apps Script (V8), Gemini API `generativelanguage.googleapis.com/v1beta` `generateContent`, tes Node `node:test` dengan loader `tools/resep/muat-gas.js` (vm context, global GAS di-stub).

**Spec:** `docs/superpowers/specs/2026-12-21-admin-ai-gemini-design.md`

## Global Constraints

- Model utama `gemini-3.5-flash-lite`, cadangan `gemini-3.8-flash` (sama dengan Baca Nota); kunci Script Property `GEMINI_API_KEY`.
- Saklar Script Property `AI_PENYEDIA`: `gemini` | `claude`. Kosong → `gemini` bila `GEMINI_API_KEY` ada, selain itu `claude`.
- Prompt (`promptSistemAdmin_`), `dataMenuUntukAI_`, `konteksCustomerAI_`, `riwayatChatAI_`, `TOOLS_AI_`, `jalankanToolAI_` dipakai ulang, tidak diduplikasi.
- Batas 40 balasan AI/nomor/hari (`AI_MAKS_PER_HARI`) dan jeda 12 jam setelah `serahkan_ke_tim` tetap berlaku untuk kedua mesin.
- Maks 4 putaran tool per pesan.
- Gagal apa pun → `{ teks: "", info: "AI error: ..." }` (bukan `AI diam`), supaya handler jatuh ke kata kunci.
- `AUTO_REPLY_NOMOR_UJI` tidak diubah (tetap hanya 085272739729).
- gas/ tidak di-track git: commit hanya tes/dokumen; kode GAS di-deploy via clasp setelah pemilik setuju.
- Edit kode yang berisi regex/backslash dengan Edit tool, lalu grep hasilnya.

## Review Focus

1. Kuota habis (HTTP 429) di kedua model → `balasAI_` mengembalikan teks kosong + info berisi `429`, handler membalas lewat kata kunci. → Task 1 test `kuota habis`.
2. Gemini memblokir/tanpa kandidat (`promptFeedback.blockReason`, `candidates` kosong, `finishReason: SAFETY`) → teks kosong + info, tidak melempar. → Task 1 test `diblokir`.
3. Riwayat "WA Masuk" diawali balasan bot atau berisi giliran beruntun → `contents` selalu diawali `user`, peran bergantian, `assistant` → `model`. → Task 1 test `riwayat`.
4. Gemini memanggil tool lalu menjawab teks → `functionResponse` memakai nama tool yang sama, konten model (termasuk `thoughtSignature`) dikirim balik utuh, teks akhir dikembalikan. → Task 1 test `tool lalu teks`.
5. Tool melempar error / nama tool tak dikenal → `functionResponse` berisi pesan gagal, loop lanjut, tidak crash. → Task 1 test `tool gagal`.

---

### Task 1: Mesin Gemini (`gas/AdminAiGemini.js`)

**Files:**
- Create: `gas/AdminAiGemini.js`
- Test: `tools/adminai/gemini.test.js`

**Interfaces:**
- Consumes (dari `AdminAiBackend.js`, sudah ada): `TOOLS_AI_` (array `{name, description, strict, input_schema}`), `jalankanToolAI_(nama, input, pengirim, keb) -> string` (boleh throw), `promptSistemAdmin_() -> string`, `dataMenuUntukAI_() -> string`, `konteksCustomerAI_(pengirim, keb) -> string`, `riwayatChatAI_(pengirim) -> Array<{role:'user'|'assistant', content:string}>`, `rapikanGiliran_(msgs)`.
- Produces:
  - `AI_GEMINI_MODEL_ = ['gemini-3.5-flash-lite', 'gemini-3.8-flash']`
  - `toolsGemini_() -> [{ functionDeclarations: [{name, description, parameters}] }]` — `parameters` = `input_schema` tanpa `additionalProperties` (rekursif); `strict` tidak ikut.
  - `keContentsGemini_(msgs) -> Array<{role:'user'|'model', parts:[{text}]}>` — input sudah dirapikan `rapikanGiliran_`.
  - `panggilGemini_(body) -> { ok: true, data } | { ok: false, error: string }` — coba tiap model; 500/503 diulang maks 3x (jeda `Utilities.sleep(1500*(coba+1))`), kode lain langsung ke model berikutnya; `error` memuat kode HTTP terakhir tiap model.
  - `balasAIGemini_(pengirim, pesan, keb) -> { teks: string, info: string }` — tanpa penjaga (penjaga ada di `balasAI_`, Task 2).

- [ ] **Step 1: Tulis tes yang gagal** di `tools/adminai/gemini.test.js`

Muat dengan `require('../resep/muat-gas')('AdminAiBackend.js', 'AdminAiGemini.js')`, lalu stub di context: `PropertiesService` (getProperty `GEMINI_API_KEY`→`'k'`), `Utilities.sleep` no-op, `UrlFetchApp.fetch` mengembalikan antrean respons `{ getResponseCode, getContentText }` dan merekam payload, serta ganti `promptSistemAdmin_`/`dataMenuUntukAI_`/`konteksCustomerAI_`/`riwayatChatAI_` dengan fungsi tetap. Tes:

```js
test('toolsGemini_: tanpa additionalProperties & strict', () => {
  const d = g.toolsGemini_()[0].functionDeclarations;
  assert.deepEqual(d.map(x => x.name), ['catat_order', 'serahkan_ke_tim']);
  assert.equal(JSON.stringify(d).includes('additionalProperties'), false);
  assert.equal(JSON.stringify(d).includes('strict'), false);
});
test('riwayat: diawali user, bergantian, assistant→model', () => {
  const m = [{role:'assistant',content:'halo'},{role:'user',content:'a'},{role:'user',content:'b'},{role:'assistant',content:'c'}];
  g.rapikanGiliran_(m);
  assert.deepEqual(JSON.parse(JSON.stringify(g.keContentsGemini_(m))),
    [{role:'user',parts:[{text:'a\nb'}]},{role:'model',parts:[{text:'c'}]}]);
});
test('teks biasa', ...)          // respons 200 parts:[{text:'Halo Kak'}] → {teks:'Halo Kak'}; payload punya systemInstruction & tools, contents terakhir = pesan user
test('tool lalu teks', ...)      // respons-1: parts:[{functionCall:{name:'serahkan_ke_tim',args:{alasan:'komplain'}}, thoughtSignature:'sig'}]
                                 // respons-2: text 'Admin kami segera membalas'
                                 // assert: teks = respons-2; payload ke-2 contents memuat content model persis (ada 'sig')
                                 //         lalu {role:'user',parts:[{functionResponse:{name:'serahkan_ke_tim',response:{hasil:<string>}}}]}; info memuat 'serahkan_ke_tim'
test('tool gagal', ...)          // functionCall name 'tidak_ada' → functionResponse.response.hasil diawali 'Gagal'; respons-2 teks dikembalikan
test('kuota habis', ...)         // 429 utk kedua model → teks '' , info diawali 'AI error' dan memuat '429'; fetch dipanggil tepat 2x
test('503 diulang', ...)         // 503, 503, 200 → berhasil; fetch dipanggil 3x pada model pertama
test('diblokir', ...)            // 200 {promptFeedback:{blockReason:'SAFETY'}} → teks '', info memuat 'SAFETY'; juga candidates:[{finishReason:'SAFETY'}] tanpa content
test('maks 4 putaran', ...)      // selalu functionCall → teks '', info memuat '4 putaran'; fetch 4x
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `node --test tools/adminai/`
Expected: FAIL (`AdminAiGemini.js` tidak ada / `toolsGemini_ is not a function`).

- [ ] **Step 3: Implementasi `gas/AdminAiGemini.js`** dengan antarmuka di atas.

Body request: `{ systemInstruction: { parts: [{ text: promptSistemAdmin_() + "\n\n" + dataMenuUntukAI_() + "\n\n" + konteksCustomerAI_(pengirim, keb) }] }, contents, tools: toolsGemini_(), generationConfig: { temperature: 0.4, maxOutputTokens: 1024 } }`. URL seperti Baca Nota (`...models/<m>:generateContent?key=`), `muteHttpExceptions: true`. Teks jawaban = gabungan `parts[].text` (abaikan part `thought: true`). Bila ada `functionCall`: push `candidates[0].content` apa adanya, jalankan tiap call lewat `jalankanToolAI_` (try/catch → `'Gagal: ' + pesan`), push satu giliran `user` berisi semua `functionResponse`, ulangi. Info teks seperti `balasAIClaude_` (`'<tool>: <hasil>'`, `'<tool> GAGAL'`).

- [ ] **Step 4: Jalankan, pastikan lulus**

Run: `node --test tools/adminai/`
Expected: semua PASS.

- [ ] **Step 5: Commit tes**

```bash
git add tools/adminai/gemini.test.js
git commit -m "Tes mesin Gemini admin AI WA"
```

### Task 2: Saklar penyedia di `gas/AdminAiBackend.js`

**Files:**
- Modify: `gas/AdminAiBackend.js:1-83` (header komentar, `aiAktif_`, `balasAI_`), `:249-253` (`tesAdminAI`)
- Modify: `gas/Alimasheetsbackend.js` — penanda ping `build` menjadi `'2026-12-21-admin-ai-gemini'`
- Test: `tools/adminai/penyedia.test.js`

**Interfaces:**
- Consumes: `balasAIGemini_(pengirim, pesan, keb)` (Task 1).
- Produces:
  - `aiPenyedia_() -> 'gemini' | 'claude'` (aturan di Global Constraints; nilai Script Property di-trim & lowercase; nilai lain diperlakukan kosong).
  - `aiAktif_() -> boolean` — `true` bila kunci penyedia terpilih terisi (`GEMINI_API_KEY` / `ANTHROPIC_API_KEY`).
  - `balasAI_(pengirim, pesan, keb)` — penjaga tetap di depan (jeda serah, hitungan harian), lalu `aiPenyedia_() === 'gemini' ? balasAIGemini_(...) : balasAIClaude_(...)`.
  - `balasAIClaude_(pengirim, pesan, keb)` — isi loop Claude lama (baris 47-82) dipindah tanpa perubahan perilaku.
  - `tesAdminAI()` mencatat juga `aiPenyedia_()`.

- [ ] **Step 1: Tulis tes yang gagal** di `tools/adminai/penyedia.test.js` (stub `PropertiesService` dengan peta properti per tes):

```js
test('kosong + GEMINI_API_KEY → gemini, aktif', ...)              // aiPenyedia_()==='gemini', aiAktif_()===true
test('kosong + hanya ANTHROPIC_API_KEY → claude, aktif', ...)
test('AI_PENYEDIA=" Claude " tanpa ANTHROPIC_API_KEY → tidak aktif', ...)
test('tidak ada kunci → tidak aktif', ...)
test('balasAI_ memanggil mesin sesuai penyedia', ...)              // ganti balasAIGemini_/balasAIClaude_ dgn stub; cek yang terpanggil
test('jeda serah tetap berlaku utk gemini', ...)                    // ai_serah_<hp> = Date.now() → info diawali 'AI diam', balasAIGemini_ tidak dipanggil
test('batas harian tetap berlaku utk gemini', ...)                  // ai_cnt_<hp>_<hari> = '40' → 'AI diam'
```

- [ ] **Step 2: Jalankan, pastikan gagal** — `node --test tools/adminai/` → FAIL (`aiPenyedia_ is not a function`).
- [ ] **Step 3: Implementasi** sesuai Interfaces; perbarui komentar header (Script Properties: `AI_PENYEDIA`, `GEMINI_API_KEY`).
- [ ] **Step 4: Jalankan semua tes** — `node --test tools/` → semua PASS (termasuk tes lama resep/lauk/harga).
- [ ] **Step 5: Commit tes**

```bash
git add tools/adminai/penyedia.test.js
git commit -m "Tes saklar penyedia admin AI"
```

### Task 3: Deploy & uji di nomor uji

**Files:** tidak ada perubahan kode.

- [ ] **Step 1: Tanya pemilik** (AskUserQuestion) sebelum deploy.
- [ ] **Step 2: Deploy** — `cd gas && clasp push -f && clasp deploy -i AKfycbzqS_xoX-qvkzkk8nlCq-Urgh4v4dQDmaA5v4zmjNR1yWwSw7iJSs4RfBP-pHiY0UxL -d "admin AI gemini"`.
- [ ] **Step 3: Verifikasi** — GET `<exec>?action=ping` → `"build":"2026-12-21-admin-ai-gemini"`; POST `{"sender":"0","message":"","cekDevice":1}` → `aiAktif: true`.
- [ ] **Step 4: Uji nyata** — minta pemilik mengirim dari 085272739729: (a) "mau pesan nasi kotak", (b) jawab sampai lengkap → draft masuk tab "Order WA", (c) "nasinya basi kemarin" → serah ke tim. Cek kolom Info "WA Masuk" (tunggu beberapa menit — webhook Fonnte terlambat). Laporkan hasil apa adanya.
