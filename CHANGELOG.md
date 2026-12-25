## Perbaikan setelah Fase 9
- Pesan serial/WebUSB `EQBATCH` (galat) dan `SAFE ON/OFF` tidak lagi terpotong.
- Backend: IP yang melewati batas salah-token ditolak walau tokennya benar; `/health` ikut dibatasi. Backend perlu di-deploy ulang.
- Tingkat berpikir berlaku untuk `claude-opus-5-6` dan `claude-sonnet-5-6`.
- README dan catatan clock di web diselaraskan: boot 240 MHz, 307,2 MHz hanya dengan `OC ON`.
- `tools/Titid` dihapus. Cache `-r13`.

## KnightOS Fase 9: pembatas kencang + tes akhir
- `KAD MAX <mV>` (0 = mati, 50..1500): ADC mengukur level keluaran TDA1308; lewat batas, gain turun 1 dB per 0,3 dtk (maks 18 dB), naik pelan saat musik sudah lebih pelan. Tetap bekerja saat Bit-Perfect (bit-perfect hilang selama gain dipotong). OLED menampilkan `LIM`. Cache `-r12`.
- Preset otomatis MacroDroid -> serial USB: TIDAK dibuat. Tidak ditemukan aksi serial USB bawaan MacroDroid; perlu aplikasi perantara dan belum bisa dibuktikan.
- BELUM di-compile untuk Pico, belum diuji di hardware/HP. mV adalah perkiraan, bukan dB di telinga.

## KnightOS Fase 8: TDA1308 + ADC + Knight Audio Detection
- `src/kad.h`, `src/kad_logic.h`, `kad.js`, perintah `KAD`. Deteksi senyap, clipping, noise, timpang, tertukar; gain turun bertahap saat clipping.
- Tegangan VSYS di web dan OLED. Default MATI sampai rangkaian dipasang. Skema: `docs/SKEMA_TDA1308_ADC.md`. Cache `-r11`.
- BELUM di-compile untuk Pico, belum diuji di hardware, ambang belum disetel.

## KnightOS Fase 5: efek audio
- Auto Volume (maks +9 dB), Micro-Detail (bagian Night Mode), Loudness ikut volume HP, Transient, Widener, Mono Check, nada uji. Mati saat Bit-Perfect. Tidak disimpan ke Flash. Cache `-r8`.
- Exciter dan CMSIS-DSP tidak dibuat: beban CPU belum terukur.
- BELUM di-compile untuk Pico, belum diuji di hardware, beban CPU per efek belum diukur.

## KnightOS Fase 4: web sebagai cermin
- Perintah `KOSF` (daftar fitur + status + volume HP), panel "KnightOS: Kontrol", notifikasi perubahan di OLED, splash versi, layar offline. Cache `-r7`.
- Volume HP hanya dibaca. BELUM di-compile atau diuji di Pico.

## KnightOS Fase 3b: FreeRTOS
- FreeRTOS SMP aktif; loop/loop1 tetap di core 0/1. Panel menampilkan sisa stack.
- HardFault membaca PSP/MSP dengan benar. Cache `-r6`. BELUM di-compile atau diuji di Pico.

## KnightOS Fase 3a: panel CPU, saklar modul, safe mode
- `src/kos.h`, `knightos.js`, perintah `KOS`. Saklar OLED (tidak disimpan) dan Analyzer.
- Safe mode setelah 3 reset watchdog beruntun. FreeRTOS belum (Fase 3b). Cache `-r5`.
- Firmware BELUM di-compile atau diuji di Pico.

## KnightOS Fase 2 — liquid glass + animasi
- Baru `glass.css`: kaca lebih bening, kilau tepi, pembiasan SVG (header, sidebar, tombol; hanya Chromium), animasi lentur.
- Setting: Tingkat bening, Blur kaca, Kecepatan animasi (Cepat/Normal/Halus/Mati). Firmware tidak diubah. Cache PWA `-r4`.
- BELUM diuji di HP nyata atau Pico.

## 0.8.0 (revisi 2) — versi diseragamkan + AI mengendalikan aplikasi
- Firmware, CI, dan komentar modul: 0.8.0.
- AI chat kini juga mengendalikan preset, nada uji, keluaran, layar/OLED, VU, proteksi, clock, mode boot, serta halaman/tema/efek web. Aksi berisiko wajib persetujuan.
- Tidak termasuk (butuh sentuhan pengguna atau belum dibuat): hubungkan USB, capture spektrum, Auto EQ, profil IEM, file backup.
- Cache PWA `-r2`. BELUM diuji di hardware, HP nyata, atau API nyata.

## 0.8.0 — Fase 8 dari 8: tes tampilan nyata + poles
**Tes baru**: `test_root_class` (statis: class yang dipasang JS ke `<html>/<body>` tidak boleh punya aturan opacity 0 / display none / visibility hidden) dan `test_render` (Chromium headless: desktop + 390 px, tiga tema, diam + sibuk, backend palsu).
**Perbaikan dari render asli (HP 390 px)**: badge status chat AI membuat halaman bergeser 22 px ke samping; tombol tema bertumpuk vertikal di header.
**Tes lama**: empat tes jsdom (kd, eq_curve, spectrum, fx) gagal karena jsdom tak menyediakan `TextEncoder` (dan `PointerEvent` untuk kd); ditambal di tesnya saja. Harapan nama cache di tes lama disesuaikan ke v0.8.0.
**Versi**: PWA v0.8.0, cache `knight-dac-rp2040-v0.8.0`. Firmware tetap 0.7.1-dev (`#sideVer` menampilkan versi yang dilaporkan firmware).
**BELUM diverifikasi**: hardware, HP nyata, WebUSB nyata, API penyedia nyata.

## 0.8.0-dev — Fase 7 dari 8: kirim diagnosa + indikator token
**KIRIM DIAGNOSA** (chat): merakit laporan perangkat, versi firmware/PWA, dan 12 kejadian terakhir pemantau; tampil pratinjau (ringkas + data lengkap) dan baru dikirim setelah dikonfirmasi. Dikirim sebagai blok `[[KD-DIAG]]` = DATA (system prompt menyatakannya; bukan perintah). Bagian yang belum ada ditulis "tidak tersedia". Kunci API/token tidak disertakan (juga disaring bila terketik di pertanyaan).
**Token**: baris di bawah tombol chat, kumulatif sesi halaman (tidak disimpan; HAPUS RIWAYAT tidak meresetnya). Token berpikir ditampilkan bila dilaporkan (sudah termasuk dalam "keluar"). Tanpa data usage = "tidak tersedia". Permintaan yang batal/galat jaringan tidak terhitung walau penyedia mungkin menagihnya.
**Backend** (`backend/chat.js`): `usage` = `{in,out[,think]}` atau `null` (dulu diisi 0); balasan kosong (502) menyertakan `usage` bila ada. Perlu deploy ulang untuk dapat token berpikir.
**Perbaikan**: versi PWA di laporan AI masih `v0.7.1-dev-f4`; sekarang dibaca dari `<meta name="kd-version">`.
Berkas baru `diag.js` (PRECACHE), cache `sw.js` -> `-f7`. Tes: `test_diag` (baru), `test_backend`, `test_ai_chat_dom`, `test_html_ids`.
**BELUM diverifikasi**: HP/browser nyata, hardware, WebUSB nyata, API penyedia nyata.

## 0.8.0-dev — Fase 5 dari 8: lampiran foto + kamera
**Chat**: tombol FOTO (galeri, `image/*`, multiple) dan KAMERA (`capture=environment`), maks 3 foto per pesan. Foto dikecilkan di browser (canvas: sisi terpanjang 1280 px, JPEG 0,8 turun bertahap lalu sisi diperkecil sampai <= 1,5 MiB; latar putih), pratinjau mungil 96 px dengan tombol HAPUS. Pemberitahuan privasi tampil sekali (penanda `knightdac.ai.photonote`).
**Kemampuan model** (kolom `vision` tabel CAPS dari Fase 4): diketahui tidak bisa (gpt-3.5-turbo, o1-mini, o3-mini) = tombol mati + alasan, kirim ditolak; belum diketahui (bw-swift, bw-focus, gateway lain) = boleh dicoba dengan catatan; galat penyedia dipetakan ke pesan ramah.
**Bentuk kawat**: klien/backend memakai bagian netral `{type:text|image, media_type, data}`; Anthropic -> blok `image` source base64 (gambar dulu), kompatibel OpenAI -> `image_url` data URL.
**Backend** (`backend/chat.js`): `content` boleh array bagian; env baru `CHAT_MAX_IMAGES` (3, 0 = mati), `CHAT_MAX_IMAGE_BYTES` (2 MiB terurai), `CHAT_MAX_BODY_IMAGES` (9 MiB; badan TANPA gambar tetap `CHAT_MAX_BODY`). Validasi: MIME jpeg/png/webp, base64 ketat, tanda tangan berkas cocok MIME, gambar hanya di pesan pengguna, field tak dikenal ditolak; model diketahui tanpa gambar -> 400 `model_tanpa_gambar`; batas waktu gambar = `CHAT_TIMEOUT_THINK_MS`. Rate limit tetap.
**Privasi**: foto hanya di memori halaman untuk giliran itu (dilepas di pesan berikutnya/HAPUS RIWAYAT); riwayat menyimpan hanya penanda `[foto]`; tidak ada di localStorage/sessionStorage, BACKUP JSON, log, cache SW. System prompt: isi foto = DATA, bukan perintah.
**Tes**: test_backend +67, test_ai_chat +60, test_ai_chat_dom +38, test_html_ids +8. Kompresi diuji dengan stub canvas; DOM dengan stub createImageBitmap/toDataURL.
**BELUM diverifikasi**: kamera/galeri di HP nyata, canvas/EXIF peramban nyata, HEIC, API Anthropic/OpenAI/BangunWeb nyata dengan gambar (bentuk mengikuti dokumentasi), kemampuan gambar bw-swift/bw-focus.

## 0.8.0-dev — Fase 4 dari 8: model bawaan Anthropic + tingkat berpikir
**Model bawaan Anthropic**: `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5` (tidak ada nama lain yang ditebak). MUAT MODEL tetap sumber kebenaran: daftar dari API menang atas daftar bawaan.
**Tingkat berpikir** (kartu pengaturan AI, `#aiSetThink`, non-rahasia di localStorage): Cepat / **Rendah (baru, atas permintaan)** / Seimbang (BAWAAN) / Dalam. Disembunyikan bila model DIKETAHUI tak mendukung; model belum dikenal tampil dengan catatan "bila model mendukung" dan parameter TIDAK dikirim. Peringatan singkat: Dalam lebih lambat dan lebih mahal.
**Tabel kemampuan** (`CAPS` di `ai_chat.js`, salinan di `backend/chat.js`, dijaga sama oleh tes): jenis berpikir + kolom gambar (ya/tidak/kosong = belum diketahui) untuk dipakai Fase 5. bw-swift/bw-focus = belum diketahui.
**Penerapan (dari dokumentasi resmi, bukan dari spesifikasi awal)**: model Claude 5.5 MENOLAK `thinking.type:"enabled"` + `budget_tokens` (400), jadi dipakai `thinking:{type:"adaptive"}` + `output_config.effort` (Rendah=low, Seimbang=medium, Dalam=high). Cepat: Haiku 5.5 `disabled`, Sonnet 5.5 `between_tools`, Opus 5.5 tidak bisa dimatikan -> effort low. Keluarga 4.5 memakai extended thinking berbudget (min 1024; `max_tokens` otomatis > budget). OpenAI (hanya host api.openai.com, model yang dikenal): `reasoning_effort` + `max_completion_tokens`. Penyedia menolak parameter (400) -> diulang tanpa parameter (bukan galat) + catatan sekali per sesi.
**Hasil berpikir**: blok `thinking`/`redacted_thinking`/`reasoning` dan `<think>…</think>` dibuang; hanya teks jawaban yang masuk riwayat, parser `[[KD …]]`, log, ekspor, cache.
**Batas**: token per tingkat 1024 / 2048 / 4096 / 8192; timeout klien 45 / 75 / 105 / 135 dtk. Backend: `CHAT_MAX_TOKENS` bawaan 2048 -> **8192**, `CHAT_TIMEOUT_THINK_MS` baru (120000), bidang `think` masuk daftar putih (hanya 4 nama). Backend lama yang tak mengenal `think` -> klien mengulang tanpa itu.
**Tes**: `test_backend` (+87: validasi, paritas tabel, rencana per model x tingkat, badan request, server palsu, retry, thinking tidak bocor, timeout), `test_ai_chat` (+55), `test_ai_chat_dom` (+16). `sw.js` -> `-f4`.
**BELUM diverifikasi**: API Anthropic/OpenAI nyata (bentuk parameter mengikuti dokumentasi resmi yang dibaca, belum dicoba dengan kunci nyata); biaya/latensi nyata tiap tingkat; HP/browser nyata; hardware; WebUSB nyata.

## 0.8.0-dev — Fase 3 dari 8: glow + sidebar kaca (seluruh UI)
**Token & kaca**: `kd.css` punya token per tema (Dark/Light/Monochrome): `--glow-1/--glow-2` (+ versi rgb), `--glass*`, `--sd-*`. Header, kartu, KPI, tombol, isian, kolom/balon chat, dialog info, toast, dan sidebar semuanya memakai token kaca yang sama (satu tombol `--bf` mematikan blur). Latar: gradasi malam + dua kabut warna statis. Monochrome tetap netral.
**Glow**: statis (tanpa animasi box-shadow), hanya di tombol aktif, kartu penting (`.card.hot`: kurva EQ, spektrum, knob, VU, chat AI, status AI), indikator status, slider, dan menu aktif. Pengaturan Mati/Lembut(default)/Penuh di Advanced Settings (`#glowBar`, `kd.glow`, non-rahasia). Efek Hemat/Mati/gerak-berkurang menurunkan Penuh ke Lembut. Ikut tombol RESET PENGATURAN TAMPILAN WEB.
**Fallback**: tanpa blur + latar solid lama bila efek Hemat (perangkat lemah), `prefers-reduced-transparency`, atau peramban tanpa `backdrop-filter`.
**Sidebar kaca** (`sidebar.js` baru, masuk PRECACHE; `#side`, `#nav`, `data-go`, `#kdLogoBtn`, `#sideVer` tidak berubah): kapsul ringkas (ikon + lingkaran aktif + titik grup + avatar) <-> panel terbuka (kepala, cari dengan pintasan `/`, 4 grup, pil aktif yang bergeser dan menyambung ke strip kanan, kartu status, strip aksi Hubungkan/Tema/Tentang + label vertikal). Pilihan ringkas tersimpan (`kd.side`). HP: laci yang tetap dibuka-tutup lewat `#btnMenu`/overlay/Esc/tombol panel. Stagger teks, morph lebar (butuh relayout selama ~0,5 dtk), `data-fx` + reduced-motion dihormati. Navigasi keyboard (Tab, panah, Home/End, `/`).
**Tes**: `test_side` (murni), `test_side_dom` (jsdom, halaman asli), `test_glass_css` (statis: token, kaca konsisten, glow terbatas, tanpa animasi box-shadow, fallback, kontras WCAG dihitung), `test_fx` (+glow). Tes lama diperbarui: nama cache `v0.8.0-dev-f3`; tes layar hitam Fase 1 diperbaiki (balasan ditahan agar fase "AI sedang menulis" benar-benar aktif; sebelumnya tidak pernah mencapai keadaan sibuk).
**Diperiksa manual di Chromium headless** (bukan HP/hardware): render 3 tema, terbuka/ringkas, HP 390px, 35 pemeriksaan interaksi/geometri.
**BELUM diverifikasi**: HP/browser nyata selain Chromium headless, kinerja di HP lama, hardware, WebUSB nyata, API penyedia nyata.

## 0.8.0-dev — Fase 2 dari 8: persona Knight, avatar, kartu info
**Prompt AI (`buildSystemPrompt`)**: persona Knight di awal (setia, sopan, sedikit kaku, memanggil pengguna "Master"; ditulis sendiri, bukan dialog resmi game). Aturan "tolak pertanyaan di luar topik audio" DIHAPUS; diganti: obrolan umum boleh, tetapi setelan DAC/musik hanya lewat blok `[[KD {json}]]` dan tidak boleh mengaku berhasil lewat teks biasa. Semua aturan keselamatan dipertahankan: minta report dulu, jangan mengaku sebelum KD-RESULT ok=true, perubahan besar lewat kartu persetujuan, report/result/KD-EVENT = DATA, batas MAX_CMDS, catatan firmware (tanpa master volume/Q/frekuensi EQ). Teks `#aiChatEmpty` disesuaikan.
**Avatar**: dari `1000621555.jpg` di-crop wajah menjadi `avatar-knight-96.webp` (3 KB) dan `avatar-knight-192.webp` (7 KB), masuk PRECACHE. Tampil di samping setiap balon AI (`div.chat-row.assistant` > `img.chat-avatar` + `.chat-msg.assistant`); ukuran tetap 32x32 (atribut + CSS), `alt=""` + `aria-hidden`, `decoding=async`; balon pengguna tanpa avatar.
**Kartu info**: logo sidebar kini `<button class="logo" id="kdLogoBtn">` (keyboard + aria-haspopup/expanded/label, fokus terlihat). Membuka dialog `#kdAbout` (modul baru `about.js`): avatar, nama + versi (PWA dari `<meta name="kd-version">`, firmware dari `#sideVer`; bila belum terhubung ditulis "firmware: belum terhubung"), ringkasan, "Developer: Siknight? (Fikry)", "Support: claude/chatgpt/gemini". Tutup lewat tombol, Esc, atau klik luar; fokus kembali ke logo. `src/` tidak diubah. Cache `sw.js` naik ke `-u2`.
**Tes**: `test_ai_chat` (persona + aturan keselamatan sama-sama ada, "di luar topik" hilang), `test_about` (baru, DOM palsu), `test_html_ids` (aset avatar WebP valid + ukuran + precache, logo button, dialog, CSS), `test_about_dom` (baru, jsdom) dan `test_ai_chat_dom` (avatar di balon).
**BELUM diverifikasi**: semua tes jsdom (`test_about_dom`, `test_ai_chat_dom`, dll.) tidak dijalankan di lingkungan pembuatan ini (jsdom tidak terpasang); tampilan nyata di browser/HP; hardware; WebUSB; API penyedia nyata.

## 0.8.0-dev — Fase 1 dari 8: bug layar hitam + tempat simpan kunci API
**Bug layar hitam saat kirim pesan ke AI (diperbaiki).** `ai_chat.js renderControls()` memasang class `chat-busy` di `<html>`; `kd.css` punya `.chat-busy { opacity: 0 }` untuk indikator `#aiChatBusy`, jadi seluruh halaman ikut transparan. Class di `<html>` diganti `ai-working`; class indikator tidak berubah. Tidak ada kode lain yang membaca class itu.
**Tempat simpan kunci API + token backend bisa dipilih** (kartu pengaturan AI, `#aiSetKeyStore`): *Hilang saat keluar aplikasi* (DEFAULT, sessionStorage), *Hilang setelah 1 hari* (localStorage + waktu simpan; dihapus otomatis saat dibaca bila > 24 jam), *Permanen* (localStorage). Pilihan disimpan sebagai pengaturan non-rahasia (`knightdac.sec.mode`). Ganti pilihan = pindah (tulis ke tempat baru dulu, baru hapus yang lama; gagal pindah dilaporkan dan nilai lama tidak hilang). HAPUS membersihkan sesi, localStorage, dan memori. Peringatan jelas untuk 1 hari/permanen. Brankas baru `createSecretVault` (ai_chat.js) dipakai bersama oleh kunci AI dan token `assistant.js`; `createSettingsStore(storage, secretStorage)` tetap kompatibel (secretStorage boleh sessionStorage biasa). Slot localStorage persisten: `knightdac.sec.ai.keys`, `knightdac.sec.cloud.token` (bukan slot riwayat/pengaturan).
**Tes**: `test_ai_chat` (brankas: tiap pilihan, pindah bolak-balik, kedaluwarsa 24 jam dengan jam palsu, HAPUS, gagal tulis, rusak; pemindai class `<html>/<body>` vs aturan CSS), `test_ai_chat_dom` (layar hitam, pilihan di UI, kedaluwarsa), `test_html_ids` (sw `-u1`, brankas). Komentar/tes lama yang bilang "tidak pernah di localStorage" diperbarui.
**BELUM diverifikasi**: `test_ai_chat_dom` (butuh jsdom, tidak terpasang di lingkungan pembuatan ini; sintaks sudah dicek tetapi BELUM dijalankan); hardware; WebUSB nyata; API penyedia nyata.

## 0.7.1-dev — hardening backend, kunci BYOK di sessionStorage, ikon PWA, dokumentasi
Tidak ada fitur dihapus. **Jalur audio/DSP/ring/EQ/limiter, urutan perintah serial, dan struktur Flash TIDAK diubah** (tidak ada file di `src/` yang diubah).
**Backend (`backend/server.js`)**
- `POST /v1/recommend`: badan > `MAX_BODY` (8192) kini dibalas **413 `terlalu_besar`** dengan `Connection: close` (dulu koneksi diputus/ECONNRESET tanpa balasan). Pola sama dengan `readBody()` di `chat.js`: 413 dikirim dulu, sisa badan dibuang tanpa disimpan (dan pemutusan keras bila > 8x batas), soket ditutup lewat timer ber-`unref`. Ukuran dihitung dalam **BYTE** (`c.length` pada Buffer), bukan karakter. Chunk dikumpulkan sebagai Buffer dan di-decode UTF-8 **sekali** di akhir (dulu `raw += c`), sehingga karakter multibyte yang terpotong di batas paket tidak rusak. Berlaku juga untuk chunked tanpa `Content-Length`.
- `GET /health`: tanpa token kini HANYA `{ok:true, service, v}`. `keyConfigured` hanya bila `Authorization: Bearer` valid (`tokenOk`). Dulu status kunci server terbuka untuk siapa pun.
- **Dampak ke klien (turunan perubahan /health)**: `assistant.js` sebelumnya menganggap `keyConfigured` falsy = galat, sehingga tanpa perubahan PWA akan salah melapor "kunci API belum dipasang". Kini `client.health(base, token)` mengirim token ke `/health` bila kolom token sudah valid; `keyConfigured === false` -> galat; field tidak ada (tanpa token/token salah) -> "TERHUBUNG" dengan catatan "kunci API di server belum diverifikasi" (bukan galat).
**PWA (`ai_chat.js`, `index.html`)**
- Kunci API BYOK dipindah dari `localStorage` ke **`sessionStorage`** (hilang saat tab ditutup), konsisten dengan token di `assistant.js`. `createSettingsStore(storage, secretStorage)`; `mountChatUi` menerima `secretStorage`. Tanpa sessionStorage (diblokir/penuh) kunci hanya di memori halaman, TIDAK jatuh ke localStorage. Pengaturan non-rahasia dan riwayat chat tetap di `localStorage`. Jaminan lama dipertahankan: kunci tidak masuk riwayat, log, DOM, pesan galat, ekspor, atau cache SW.
- **Migrasi**: nilai lama di `localStorage['knightdac.ai.keys']` dipindah ke sessionStorage (entri valid saja; nilai sesi yang sudah ada menang) lalu dihapus dari localStorage, termasuk bila datanya rusak. Pengguna lama perlu menempel kunci lagi di sesi berikutnya (sesudah tab ditutup).
- Teks UI/dokumentasi "disimpan lokal di perangkat ini" diganti "hanya di sesi tab ini; hilang saat tab ditutup" (label kolom kunci, saran mode BYOK, komentar kode).
**Ikon PWA**: `manifest.json` tidak lagi memakai ikon data-URI SVG. Berkas nyata `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png` (dibuat oleh `tools/make_icons.py`; versi maskable penuh-tepi dengan isi di zona aman). Ditambahkan ke `PRECACHE_ASSETS` `sw.js`; `index.html` mendapat `<link rel="icon">` dan `apple-touch-icon`. Cache `sw.js` dinaikkan ke `knight-dac-rp2040-v0.7.1-dev-f5d`.
**Dokumentasi**: README (judul 0.7.1-dev; angka tes basi "1264"/"116" dihapus diganti petunjuk menjalankan `run_tests.sh` dengan `GFX_DIR`/`NODE_PATH`; klaim "firmware berhasil dikompilasi, UF2 di release/" DIHAPUS karena basi dan belum dikonfirmasi CI), `docs/PANDUAN_PENGGUNAAN.md` (Chat AI, BYOK/sessionStorage, persetujuan/Urungkan, Pemantau kejadian), `docs/CLOUD_AI.md` (`/v1/chat`, `/v1/models`, BYOK, anti-SSRF, /health bertoken, 413, pemantau darurat).
**CI/build**: `.github/workflows/build.yml` tidak diubah; job `build` tetap `needs: host-tests`. **Status kompilasi firmware tetap "menunggu CI hijau"**; dokumen tidak mengklaim firmware terkompilasi. Tidak ada galat kompilasi yang perlu diperbaiki di `KnightDAC.ino`/`serial_ctrl.h` (tidak ada perubahan kode firmware).
**Tes**: `test_backend` (413 wajib, bukan `|| code === 0`; chunked tanpa Content-Length; hitung byte; batas tepat 8192/8193; multibyte terpotong di batas chunk; /health tanpa/dengan token), `test_assistant` (health bertoken), `test_ai_chat` dan `test_ai_chat_dom` (kunci di sessionStorage, localStorage bersih, migrasi, tanpa sessionStorage, teks UI), `test_kd_monitor_dom` (asersi lokasi kunci), `test_html_ids` (berkas ikon manifest ada, PNG valid, ukuran cocok, ada di precache; semua `PRECACHE_ASSETS` ada). Tes baru terbukti GAGAL terhadap `server.js` lama.
**BELUM diverifikasi**: hardware Pico, browser/WebUSB nyata (termasuk perilaku sessionStorage antar-tab, instalasi PWA/ikon maskable di perangkat), API provider AI nyata, reverse proxy nyata.

## 0.7.1-dev (perbaikan build & versi)
- `FW_VERSION` = `0.7.1-dev` (dulu masih 0.7.0 walau kode sudah berubah); cache `sw.js` dan nama artefak CI ikut.
- `platformio.ini`: platform dikunci ke SHA `b106a279...` (HEAD per 2026-12-19). Tag library 1.11.9 / 2.5.9 / 1.15.0 terbukti ada di GitHub; paket registry belum dibangun.
- `release/knight-dac-v0.7.0.uf2` dihapus (basi: tidak memuat perubahan 0.7.1). UF2 hanya dari artefak CI. `.gitignore` tidak lagi mengecualikan `release/*.uf2`.
- Tes host dijalankan lengkap (jsdom + Adafruit GFX asli): semua lolos. Firmware (`.ino`, `serial_ctrl.h`) tetap BELUM dikompilasi; menunggu CI.

## 0.7.1-dev (diagnostik klik tepi stream) — LANGKAH 1 SAJA; belum ada perbaikan audio
Tujuan: membuktikan penyebab klik kecil saat musik mulai/berhenti (tanda `*` pada item output OLED) SEBELUM mengubah perilaku. **Jalur audio/DSP/ring/EQ/limiter/crossfeed tidak diubah; urutan perintah serial dan struktur Flash tidak diubah.** Tanda `*` tidak dihapus.
**Ditambahkan**: `src/edge_diag.h` (log 8 edge terakhir + timer beku, murni/host-testable); hook baca-saja di `loop1()` yang menyalin penghitung saat `streamActive` berubah dan 250 ms sesudahnya (hanya saat jendela terbuka, tiap 16 pemanggilan); penghitung `oledFlush`, `i2cTx`, `oledTxBusy`, `oledFrozen` di `Diag`; perintah `DIAG EDGE [CLEAR]` dan `DIAG OLED FREEZE [ON [1..600]|OFF]` (`DIAG` polos dan `DIAG <lain>` tetap membalas JSON sys). Beku OLED menghentikan render/flush, keepalive 2 dtk, dan `updatePowerState()` sampai berakhir otomatis. Protokol uji: `docs/DIAG_KLIK_TEPI_STREAM.md`.
**Temuan dari membaca kode + model host (bukan pengukuran hardware)**
- Cabang soft-fade-out di `DspEngine::processFrame` memang tidak terjangkau: `loop1` kembali dari cabang `!targetPlay` sebelum memanggilnya (terbukti dari kode).
- STOP saat ini TIDAK melompatkan nilai (peluruhan `s_out - s_out/256` dimulai dari nilai terakhir; model: langkah 1,00x langkah sinyal) tetapi menimbulkan PATAHAN kemiringan (model: hingga ~178x lengkung sinyal pada 100 Hz, ~15x pada 1 kHz, tergantung fase pemotongan). Jadi "pemotongan mendadak" pada H2 benar sebagai patahan, bukan lompatan nilai; ramp turun dari nilai terakhir saja tidak menghilangkan patahan itu.
- START: Bit-Perfect melompat ke sampel pertama (model hingga ~150x langkah sinyal); non-BP tanpa Soft Fade memakai ramp rekursif (`s_outL` diperbarui tiap frame) yang efektif hanya ~1 ms, bukan 256 frame (model ~5,9x); non-BP dengan Soft Fade 40 ms (bawaan) mulus (1,00x). Premis H3 "ramp reset ke 0 = lompat" tidak benar: `s_ramp = 0` berarti keluaran = nilai terakhir.
- Auto Clock bawaan OFF dan target clock hanya bergantung sample rate, sehingga clock tidak berubah di tepi stream kecuali host mengganti rate (kolom `rate` di `DIAG EDGE` mencatatnya; kandidat H4, belum terbukti).
**Tes**: `test_edge_diag` (36; log, jendela, wrap, luapan `millis()`, seqlock multithread, timer beku) dan `test_edge_legacy_model` (6; MODEL transkripsi aritmetika dari KnightDAC.ino, bukan firmware terkompilasi, akan diganti tes tepi baru pada langkah 5), keduanya di `run_tests.sh`. Suite lain tidak berubah.
**BELUM DIUJI / BELUM DIBUKTIKAN**: (1) `KnightDAC.ino` dan `serial_ctrl.h` TIDAK dikompilasi (tidak ada toolchain Arduino-pico/PlatformIO di sesi ini); `ui_display.h` hanya dicek-kompilasi di host dengan stub Adafruit_GFX darurat (`test_oled_render` asli tetap DILEWATI tanpa Adafruit_GFX). (2) Tidak ada uji di hardware: H1/H2/H3 belum terbukti maupun gugur; log tidak dapat mendengar klik. (3) Biaya CPU hook di Core 1 belum diukur. (4) `i2cTx` tidak menghitung transfer di dalam library Adafruit. Bila klik ternyata elektrikal (kopling I2C/USB ke PWM), software hanya dapat mengurangi, bukan menghilangkan.

## 0.7.1-dev (proteksi performa) — bypass lebih responsif, auto-kembali lebih andal
Hanya `src/perf_protect.h` yang berubah (+ tes baru `tests/test_perf_protect.cpp`, 21 tes). Jalur audio/DSP tidak diubah. **Belum dibangun dengan PlatformIO dan belum diuji di hardware Pico**; perilaku diuji lewat simulasi host (Core 1 disimulasikan).
**Pemicu bypass baru/diperluas**
- **Suara putus**: dua episode ring-kosong (underrun) dalam 1,5 dtk -> bypass segera, tanpa syarat beban DSP. Underrun saat jeda/awal stream tidak dihitung.
- **Beban Core 1 total** (`g_diag.c1`) >= 95 % dihitung sebagai beban tinggi (dulu hanya `processFrame()` >= 90 %, sehingga overload di luar DSP tidak pernah memicu proteksi).
- **Frame terlambat** (>= 24/500 ms) memicu bypass tanpa syarat rata-rata >= 90 %.
- Konfirmasi beban tinggi 300 ms kini menoleransi turun sesaat < 100 ms (dulu satu jendela rendah mereset hitungan).
- Tidak memicu saat Bit-Perfect pilihan pengguna atau Automatic DSP Bypass = OFF.
**Auto-kembali**: syarat puncak probe dilonggarkan 100 % -> 150 % periode frame (satu lonjakan sesaat tidak lagi menahan kembali selamanya); lantai hukuman strike 10 % -> 30 % (tidak melampaui slider), sehingga bypass tidak terkunci ~30 dtk setelah gagal berulang.
**Batas yang diketahui**: bypass hanya membantu bila penyebab ada di Core 1. Jika suara putus berasal dari Core 0/USB, proteksi akan bypass, kembali setelah backoff (maks 5 dtk), lalu bypass lagi. Ambang 95 % untuk `c1` belum divalidasi di hardware. Zona 60-90 % antara slider kembali dan ambang trip tetap ada (slider adalah pilihan pengguna).

## 0.7.1-dev — perbaikan audit pasca-v0.7.0 (dokumen, build, backend Cloud AI, parser perintah)
Tidak ada fitur lama dihapus; tidak ada perubahan jalur audio/DSP. **Belum ada build PlatformIO dan belum diuji di hardware/browser nyata** untuk perubahan ini.
**Dokumen**: `PANDUAN_PENGGUNAAN.md` judul v0.7.0 (+ teks migrasi Flash v3-v6 -> v7); README "Format Flash" = `FLASH_STRUCT_VER = 7`; `LAPORAN_PERBAIKAN_v0.5.8.md` dipindah ke `docs/arsip/`; `.gitignore` memberi pengecualian `!release/*.uf2` (README dijelaskan).
**Build**: `platformio.ini` mengunci Adafruit GFX 1.11.9, SSD1306 2.5.9, BusIO 1.15.0 (**belum diverifikasi terhadap registry**); platform fork maxgerhardt **belum** dikunci ke commit (SHA harus diambil dari log CI, lihat komentar di berkas). CI mencatat paket terpasang ke `pio-packages.txt` (artefak + ringkasan job).
**Catatan UF2 lama**: `release/knight-dac-v0.7.0.uf2` dibangun di sandbox dari library Adafruit **HEAD GitHub** (bukan versi terkunci). Bangun ulang lewat CI untuk UF2 yang dapat direproduksi.
**Backend Cloud AI** (`backend/server.js`) — PERUBAHAN YANG MEMUTUS KOMPATIBILITAS:
- `ACCESS_TOKEN` wajib; `POST /v1/recommend` butuh `Authorization: Bearer`, tanpa/salah = 401 (perbandingan constant-time). Tanpa `ACCESS_TOKEN` server tidak start. `assistant.js` + kolom token di `index.html` (disimpan di `sessionStorage`, bukan `localStorage`); `docs/CLOUD_AI.md` dan `.env.example` diperbarui. Deployment yang ada harus mengisi token.
- `TRUST_PROXY=N` (default mati): IP klien dari entri ke-N kanan `X-Forwarded-For`, hanya bila diaktifkan; batas laju tidak lagi global di belakang proxy.
- Pembatas laju: Map dibersihkan berkala (IP tanpa hit 60 dtk), dibatasi `MAX_TRACKED_IPS`, larik per-IP dipangkas.
**Parser perintah** (`src/cmd_parse.h` baru, dipakai `serial_ctrl.h`): baris > 255 karakter ditolak `ERR: baris terlalu panjang` (dulu dipotong lalu dieksekusi); `NAME` membalas ERR untuk indeks salah/nama kosong (dulu diam); `atoi`/`parseDb01` diganti parser ketat — input non-angka dibalas `ERR`, bukan dianggap 0. Perintah valid tidak berubah; yang berubah hanya input TIDAK valid (mis. `ROT 90`, `VUSENS abc`, `EQ 1 x`, `SAVE 9` kini ERR). `EQ` multi-nilai: satu nilai salah = tidak ada yang diterapkan.
**Tes**: +116 tes baru (cmd_parse 50, backend +48, assistant +16, html_ids +2). `run_tests.sh`: perbaikan `set -e` yang menghentikan suite saat `test_kd_dom` DILEWATI (jsdom tidak ada) — dulu tes JS sesudahnya tidak pernah jalan; `test_cmd_parse` didaftarkan.

## 0.7.0 — Dashboard baru, rotary knob, VU analog, konfigurasi OLED dari web
**Firmware**
- Konfigurasi tampilan OLED (`src/oled_cfg.h`, struct `OledCfg` 12 byte di akhir `SystemConfig`): 7 layout (CLASSIC, VUPEAK, ANALYZER 3-pita, INFO, SYSTEM, COMPACT, CUSTOM 4 baris), timeout dim/sleep (3..120 / 5..250 dtk), siklus halaman otomatis, elemen informasi, sensitivitas batang analyzer, refresh ECO/NORMAL/FAST. Semua disimpan di Flash.
- Flash `FLASH_STRUCT_VER` 6 -> 7 dengan migrasi dari v6 (semua pengaturan, preset, clock, safeMode dipertahankan; OLED = default = perilaku lama). Migrasi v3/v4/v5 ikut memberi default OLED.
- Perintah baru: `OLED LAYOUT|TIMEOUT|CYCLE|PAGES|INFO|SENS|REFRESH|CUSTOM|GET|DEFAULT`, `ANA ON|OFF`, `GET_OLED`. Setiap perintah divalidasi ketat (ditolak = tidak ada perubahan), dibalas `OK` + pesan JSON `{"t":"oled",...}` sebagai konfirmasi.
- `sys` JSON: `ring`, `dmg`, `dins`, `dst` (ring buffer, frame digabung/disisipkan, mode drift). Hanya penghitung `store` biasa dari Core 1 (satu penulis); tanpa DSP baru.
- Layout CLASSIC dengan semua elemen aktif identik piksel-per-piksel dengan v0.6.0 (dibuktikan tes).
- Tidak ada FFT/32-bar di Pico (akan menambah beban DSP): layout "ANALYZER" memakai energi 3 pita dari Audio Analyzer ringan yang sudah ada.
**Web**
- Dashboard modular: sidebar 12 halaman, tema Dark Navy / Light / Monochrome (disimpan; mono = grayscale penuh dengan VU instrumen klasik), kartu ringkasan, riwayat level & CPU 60 dtk.
- Rotary knob virtual (drag melingkar mouse/sentuh, roda mouse, keyboard, ketik nilai, klik dua kali = reset): tambah/hapus/urut/ukuran/tampilan/fungsi, tersimpan lokal. Memakai handler slider asli, jadi perilaku & throttle identik.
- VU: Analog (jarum berbalistik VU/Cepat/PPM, skala dBFS, indikator puncak), Digital, Stereo Bar, Peak Meter (puncak tertahan + hitung clip), Spectrum 3-pita.
- Halaman OLED, preset EQ web, buffer/ring/drift, info perangkat. Pengaturan lama (EQ 10-band, presets Flash, proteksi, auto clock, AI Center) dipertahankan dengan ID yang sama.
- `kd.css`, `kd.js` baru; `sw.js` cache v0.7.0.
**Tes**: 601 C++ + 663 JS (lihat `docs/V070_HASIL_PENGUJIAN.md`). Firmware berhasil dikompilasi. BELUM diuji di hardware Pico dan browser nyata.

## 0.6.0 — Knight-DAC AI Hybrid (Fase 10: dokumentasi & rilis)
- Versi: `FW_VERSION` 0.6.0 (satu-satunya perubahan firmware di fase ini), cache `sw.js` v0.6.0, CI memberi nama artefak `knight-dac-v0.6.0.uf2`. **UF2 tidak dibangun di sesi ini** (diminta); build terakhir yang sukses = Fase 9.
- Dokumen baru `docs/PANDUAN_PENGGUNAAN.md`; README diperbarui. Tidak ada fitur lama dihapus.
- Ringkasan Fase 1–9: AI protocol (`ai_proto.h`), EQ Batch (`eq_batch.h`), Analyzer (`analyzer.h`), AI Center/Profil IEM/Assistant/Auto EQ (PWA), backend Cloud AI (`backend/server.js`), tes migrasi Flash.
- Bug ditemukan & diperbaiki selama pengembangan: sesi seq tak bisa sinkron setelah reconnect (SYNC); saran headroom membaca `state.pre` (0,1 dB) sebagai dB; satu pernyataan tes `|| true` selalu lolos. Perbaikan v0.5.8: lihat bagian di bawah.
- Tes: 900/900 host lolos (dijalankan ulang di fase ini). **BELUM DIUJI DI HARDWARE** (daftar di `docs/FASE9_HASIL_PENGUJIAN.md`). Indikator OLED AI belum dibuat.

## 0.6.0-dev-fase9
- Tes host baru `test_flash_migrate` (migrasi Flash v3/v4/v5 -> v6, CRC rusak, EEPROM kosong, round-trip). Stub `tests/stubs/EEPROM.h`.
- `run_tests.sh` ikut menjalankan tes baru. Firmware tidak berubah (build sukses, UF2 dihasilkan).
- Laporan: `docs/FASE9_HASIL_PENGUJIAN.md`.

# Changelog

## Dev — Fase 8: Auto EQ (Music Adaptive EQ)
- `adaptive_eq.js` + kartu AUTO EQ: STATIC/ADAPTIVE/HYBRID, Adaptation Strength, interval 500–1000 ms, langkah <= 0,5 dB, deadband, MODERATE dari kebijakan, tanpa Auto EQ saat Bit-Perfect, Manual Override, berhenti sendiri bila EQ diubah manual/3 gagal/galat, KEMBALIKAN EQ SEBELUMNYA. `ai_center.js`: `runCmd` diekspos. Firmware tidak berubah.
- Tes baru 50 (+ uji mutasi). Seluruh suite: 417 C++ + 449 JS... lihat README. BELUM diuji hardware/browser/pendengaran. Fase 9–10 belum.

## Dev — Fase 7: Cloud AI Assistant
- `backend/server.js` (perantara; kunci hanya dari env; validasi ketat permintaan & keluaran model; CORS; batas laju; timeout), `assistant.js` (klien PWA: status cloud hanya setelah /health nyata, konteks minimum, validasi ulang respons, rekomendasi hanya mengisi pratinjau), kartu AI ASSISTANT, pembacaan LOKAL (clipping, kondisi DSP). `ai_center.js`: `setCloud()`; status cloud tidak lagi "BELUM TERSEDIA". `iem_profile.js`: `getActivePrefs()`.
- Tes baru: 73 + 53 (upstream tiruan); tes harness diberi pengaman "promise menggantung = gagal". Firmware tidak berubah. BELUM diuji dengan API nyata/browser/hardware. Fase 8–10 belum.

## Dev (setelah Fase 5) — Fase 6: Profil IEM & Target Custom (PWA)
- `iem_profile.js` + kartu "PROFIL IEM & TARGET CUSTOM" di tab AI: profil (nama, IEM, bass/mid/treble, preamp, target custom, pengukuran IEM + konfirmasi), CRUD, ekspor/impor JSON, penyimpanan localStorage berversi + CRC32. Koreksi IEM hanya dengan data yang lolos pemeriksaan & dikonfirmasi; target hanya CUSTOM; kebijakan MODERATE dengan penskalaan seragam; preamp hanya saran + tombol terpisah. Detail: docs/ARSITEKTUR_DAN_PROTOKOL_AI.md.
- `ai_center.js`: `setProposal()`, `applyPreamp()`, `getPolicy()`. **Bug Fase 5 diperbaiki**: saran headroom membaca `state.pre` (0,1 dB) sebagai dB. **Bug tes diperbaiki**: satu pernyataan tes (`|| true`) di `test_ai_ui.js` selalu lolos; dihapus.
- Firmware TIDAK berubah di Fase 6. Firmware Fase 5 (SYNC di `serial_ctrl.h`) kini berhasil dibangun (PlatformIO; sandbox; pustaka Adafruit dari GitHub, shim scons dari PyPI).
- Tes: 417 host C++ + 273 JS (69 + 34 + 114 + 45 + 11) lolos. BELUM diuji di browser/hardware nyata. Fase 7–10 belum.

## Dev (setelah 0.5.8) — Fase 5: AI Center (PWA)
- `ai_center.js` + tab "AI" di `index.html`: klien protokol AI (SYNC/timeout/retry/ACK-NACK), status jujur, Audio Analyzer, EQ AI manual (pratinjau/Apply/Restore/Reset/Strength/Manual Override), panel Assistant (status saja). `sw.js` men-cache `ai_center.js`.
- Firmware: perintah AI baru `SYNC` (0x02) + `aipSyncSession` (perbaikan: sesi seq tidak bisa disinkronkan setelah reconnect PWA). Perubahan `serial_ctrl.h` BELUM dikompilasi di sesi ini.
- Tes: 417 host C++ (413 + 4 SYNC) + 104 JS (69 + 35) lolos. Belum diuji di browser/hardware nyata. Fase 6-10 belum.

## Dev (Fase 2/3/4) — AI Hybrid
- `ai_proto.h`: protokol AI berframe (CRC16, ACK/NACK, seq, duplikat) di atas protokol baris. `eq_batch.h` + perintah `EQBATCH`: EQ 10 band all-or-nothing, satu publish. Lihat docs/ARSITEKTUR_DAN_PROTOKOL_AI.md. - Fase 4: `analyzer.h` (analyzer integer ringan Core 1 + seqlock + governor Core 0), perintah AI `ANA_CFG`/`ANA_GET`.
- 413 tes host lolos, build sukses, belum diuji hardware. Fase 5–10 belum.

## 0.5.8 (perbaikan temuan audit v0.5.7; sebelum pengembangan AI)
**Status verifikasi:** logika diuji di host (317 pengujian: 258 lama + 59 baru, semua lolos); firmware berhasil DIBANGUN dengan PlatformIO
(sandbox, pustaka Adafruit dari GitHub). **BELUM DIUJI DI HARDWARE.**
- **Auto Clock sinkronisasi** (`clock_sync.h`, `clock_ctl.h`): Core 1 tidak lagi membaca `g_sysCfg.clk*` (4 field biasa -> bisa robek).
  Konfigurasi dipack dalam satu word atomik `g_shared.clkCfgPacked`, dipublikasi Core 0 tiap `loop()`. Tanpa mutex. `clkActualMhz`
  dihapus (diturunkan dari `clkActualKhz`, satu sumber). `g_core0SetupDone` kini atomik release/acquire.
- **Auto Clock retry**: `applied` hanya diperbarui setelah clock terbukti berubah (dibaca ulang). Gagal -> retry TERBATAS
  (3 percobaan, backoff 250/1000 ms) lalu menyerah dan melapor; `CLK RETRY` atau perubahan konfigurasi membuka percobaan baru.
  Target (`clkTargetKhz`) dan aktual (`clkActualKhz`) dipublikasi terpisah; pesan JSON baru `{"t":"clk",...}`.
- **Overclock bukan lagi default**: boot normal 240 MHz. 307,2 MHz hanya bila pengguna `OC ON` (Flash, bit1 byte `safeMode`; layout v6 tidak
  berubah), bukan Mode Aman, dan tidak ada reset watchdog baru-baru ini (v0.5.7: baru >=2). Boot OC yang berakhir WDT/HardFault mencabut
  persetujuan otomatis (scratch[2] + Flash), memutus siklus "OC -> hang -> 240 stabil -> OC lagi".
- Auto Clock tidak naik di atas clock boot saat Mode Aman / riwayat WDT / uptime < 10 s; Mode Aman menarik clock kembali ke clock boot.
- Tegangan inti: `clkEnsureVreg()` membaca register (`vreg_get_voltage`) dan hanya menaikkan. Temuan: arduino-pico hanya menyetel 1,15 V
  untuk F_CPU > 133 MHz, jadi 240 MHz sebelumnya berjalan di 1,15 V; kini minimal 1,20 V (raise-only).
- **Presisi EQ**: `BiquadFilter::process` memakai pembulatan ke terdekat (sebelumnya floor -> bias -0,5 LSB yang dikuatkan 1/w0^2 oleh kutub
  rendah = offset DC -61 dBFS pada 31 Hz @96 kHz). Galat gain terburuk 0,125 -> 0,025 dB; koefisien Q28 sendiri akurat 0,00002 dB.
- `FW_VERSION` 0.5.8. Perintah baru: `OC ON/OFF`, `CLK RETRY`. `SAFE` kini hanya mengubah bit0.

## 0.5.7
**Bug diperbaiki (logika diuji di host; firmware belum di-build dengan pio dan belum diuji di hardware)**
- **Clock boot 307,2 MHz** tidak lagi dibulatkan ke 307 MHz (tidak valid untuk PLL). Clock kini dihitung dalam kHz; nilai konfigurasi
  `0` = "ikut clock boot". Auto Clock OFF kembali ke clock boot, default clkMhz tidak lagi ditolak, `CLK <rate> BOOT` / `CLK BOOT` / `CLK 441 307.2` diterima.
- **Slider clock web** hanya memuat 147 nilai MHz bulat yang valid PLL (274, 278, 286, 290, 298, 302, 310 dihapus) + posisi BOOT; toast bila firmware membalas `ERR`.
- **Watchdog** diaktifkan sebelum overclock (hang saat boot di 307,2 MHz kini berujung reset + fallback 240 MHz). Penghitung reset "beruntun" kembali ke 0 setelah 3 menit stabil.
- **AudioRingBuffer**: flush (`clear()`) kini diproses juga saat Core 1 belum primed (`applyFlush()`); produsen tidak lagi bisa terkunci.
- **Drift clock dua arah**: prime ke ~50 % ring (2048 frame), gabung frame bila ring > 62,5 %, sisip frame interpolasi bila < 37,5 %, dengan histeresis (`drift_ctl.h`). Trade-off: latensi awal ~43 ms @48 kHz (sebelumnya 4 ms).
- **UAC2**: `bAssocTerminal` Output Terminal 0x01 -> 0x00 (DAC playback-only, tanpa Input Terminal pasangan).
- **Simpan Flash saat streaming**: `SAVE`/`DEL`/`RESET`/`SAFE` ditunda sampai stream berhenti (balasan firmware menyebut "DITUNDA"); web menampilkan status yang jujur.
- `platformio.ini`: flag `CFG_TUD_VENDOR_RX/TX_BUFSIZE` dihapus (ditimpa `tusb_config_rp2040.h`, FIFO tetap 64 B); web memecah perintah EQ > 56 byte menjadi `EQB`.
- Peringatan build `USB_MANUFACTURER redefined` dirapikan dengan `#undef`.

**Fitur baru**
- **Mode Aman** (`SAFE ON/OFF`, tombol web): boot berikutnya tanpa overclock. Format Flash naik ke **v6** (`safeMode`), migrasi otomatis dari v5/v4/v3.
- Web: tombol "Kembali ke clock boot", "Salin diagnosa", pratinjau teks limiter (SOFT vs HARD), target sentuh 44 px, backup memuat versi firmware, restore memvalidasi CLK dan merangkum perintah yang ditolak.
- `tests/`: tes host untuk clock/PLL, ring buffer, drift, mul32, akurasi EQ, limiter, crossfeed DC, bit-perfect; dijalankan di CI.
- README ditulis ulang; `build.yml` menjalankan tes host dan mengunggah artefak berversi.

**Ditunda / diketahui (lihat laporan)**
- Optimasi beban DSP (item 7), indikator beban web (A/B), UI EQ (D), pratinjau kurva limiter (E), ikon OLED (J) belum dikerjakan.
- Temuan baru: EQ band 31 Hz @96 kHz selisih gain sampai ~0,13 dB (presisi koefisien Q28), di atas target 0,05 dB.

## 0.5.6
- Bypass otomatis hanya bila beban DSP >= 90 %: frame terlambat / buffer penuh / buffer kosong di bawah beban itu hanya memicu WARNING.

## 0.5.5
- Auto-kembali dari bypass: tidak lagi bolak-balik bila frame terlambat padahal rata-rata beban di bawah slider (ambang diperketat bertahap, dicoba lagi tiap 30 dtk); frame probe yang terlambat menahan kembali.

## 0.5.4
- Kecepatan nyata (MHz) Core 0 dan Core 1 diukur dari penghitung siklus tiap core, tampil real-time di web.

## 0.5.3
- Tampilan CPU CLOCK kini menunjukkan clock yang diukur chip saat boot (sebelumnya selalu 240).

## 0.5.2
- Overclock saat boot ke 307,2 MHz (tegangan inti 1,25 V, flash di clock/4), mengikuti DSPi.
- Fallback otomatis ke 240 MHz setelah 2x reset watchdog beruntun.
- Matikan overclock: set -DKNIGHT_OVERCLOCK_KHZ=0 di platformio.ini.

## 0.5.1
- Volume melayang di OLED dihapus (volume/mute host tetap bekerja).
- Tampilan bit mengikuti isi audio (16/24); jalur audio tetap 24-bit.
- Laju PCM (kbps) dan transfer USB (KB/s) di OLED dan web.
- Perkalian DSP di pre-amp, limiter, balance, fade, crossfeed di-inline (hemat CPU).

## 0.5.0
- Hang: kiriman WebUSB tidak lagi bisa memblokir Core 0; OLED I2C 400 kHz, dikirim per halaman, auto init ulang.
- OLED hidup (mode NORMAL) setelah flash firmware baru.
- Bypass: beban di bawah angka slider -> DSP aktif lagi (~0,5-1 dtk); juga lepas saat musik berhenti.
- Panel beban Core 0/1, diagnosa sistem (perintah DIAG), HardFault -> reset otomatis. Watchdog tetap 5 dtk.

## 0.4.6-dev
- Bangun dari tidur/OFF: bus I2C dipulihkan dulu (`i2cUnstick`); tahap baru 61–64 di dalam siklus layar.
- Watchdog 5 s: bila Core 0/1 macet, Pico reset sendiri. `STATUS` menampilkan "Reset terakhir" beserta tahap yang sedang berjalan
  (1 USB, 2 serial/web, 3 proteksi, 4 daya layar, 5 flash, 6 gambar layar, 99 Core 1 macet, 101–105 perintah OLED).

## 0.4.5
- **Auto-kembali dari bypass**: menu ON/OFF dan slider 10–90 % beban DSP (web + perintah `PROTAUTO`, `PROTREC`).
  OFF = perilaku manual seperti sebelumnya (tombol COBA SEKARANG / `PROT RECOVER`).
  Ambang efektif dibatasi 85 % (5 % di bawah ambang trip 90 %) agar tidak langsung trip lagi.
- **Auto Clock CPU (eksperimental, default OFF)**: clock mengikuti sample rate 44,1 / 48 / 96 kHz, masing-masing bisa diatur
  100–266 MHz (slider web atau `CLK 441|48|96 <MHz>`, `CLK ON/OFF`). OFF = clock normal dari build (240 MHz).
  Clock hanya diganti saat sample rate berganti / musik berhenti. Tegangan inti hanya dinaikkan, tidak pernah diturunkan.
- **OLED**: mode OFF tidak lagi mematikan charge pump (penyebab dugaan hang saat bangun); tanpa tunggu 100 ms di Core 0;
  kecerahan naik bertahap (soft-start ~300 ms); refresh layar lebih jarang (120 / 150 ms).
- Format Flash naik ke v5 dengan migrasi otomatis dari v4 dan v3 (preset tidak hilang).
- Versi firmware tampil di `STATUS` dan di web.

## 0.4.x
- Versi sebelumnya (EQ 10 band, Automatic Performance Protection, WebUSB PWA).

## v0.8.0-r3 — KnightOS Fase 1
- Menu Setting baru (settings.js): tema, efek, glow, background, bahasa, petunjuk, aksen, ukuran teks, halaman awal, backup/restore/reset.
- Kerapian tombol, baris, header di layar HP. Cache PWA dinaikkan ke r3.
