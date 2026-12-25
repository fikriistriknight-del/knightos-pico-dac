# Sisa pekerjaan (setelah v0.8.0)
## Belum diuji (v0.8.0)
- **HP/browser nyata**: Chrome Android: sidebar, kamera/galeri, foto besar/HEIC/EXIF, FILE/ZIP, pilihan penyimpanan kunci, pembaruan cache PWA. `test_render` hanya Chromium headless di komputer, tema dan tab AI.
- **WebUSB nyata + hardware**: diagnosa dari perangkat asli, pemantau kejadian.
- **API penyedia nyata**: parameter berpikir, gambar, angka token, kemampuan bw-swift/bw-focus. Backend perlu di-deploy ulang.

## Dari versi sebelumnya
- **Uji hardware Pico** (belum pernah dijalankan): tampilan 7 layout di panel SSD1306 nyata, timeout dim/sleep, siklus halaman, refresh FAST pada 44,1/48 kHz (pantau underrun), migrasi Flash v6 -> v7 pada perangkat yang sudah berisi pengaturan, perintah `OLED ...` lewat WebUSB dan serial, penghitung drift saat musik panjang, tidak ada glitch audio saat OLED berganti layout.
- **Uji browser nyata**: Chrome desktop + Chrome Android (WebUSB, OTG): gestur sentuh pada knob, tampilan di layar kecil, ketiga tema, tampilan VU analog. Tes jsdom tidak menggambar canvas dan tidak memakai WebUSB.
- **Spektrum 32-bar** (OLED & web): belum ada. Butuh bank filter/FFT di Core 1; sengaja tidak dibuat (aturan: tanpa DSP tambahan demi visualisasi). Alternatif untuk web: capture audio browser (`getDisplayMedia`), belum dibuat.
- **RMS meter** & **Master Volume** (knob): data/perintah tidak ada di firmware; RMS hanya ada di kartu Audio Analyzer.
- Layout OLED "Custom" hanya memilih item dari daftar tetap (10 item); belum ada penempatan bebas.
- Tidak terverifikasi: Cloud AI dengan API nyata; kualitas suara Auto EQ; referensi 55/35/10.
- UF2 tidak disimpan di repo; ambil dari artefak CI.
- **(0.7.1-dev) Build**: platform sudah dipin ke SHA; library Adafruit dipin ke tag yang ada di GitHub, tetapi belum pernah dibangun lewat PlatformIO. Cek CI hijau, lalu simpan `pio-packages.txt`.
- **`serial_ctrl.h`** sudah terkompilasi (build lokal; konfirmasi lewat CI). Uji di hardware: perintah web yang ada (SAVE/LOAD/NAME/EQB/PRE/BAL/CF/NIGHT/FADE/ROT/BRI/CLK) masih bekerja, dan baris > 255 karakter menghasilkan ERR lewat CDC dan WebUSB.
- **(0.7.1-dev) Hardening terbaru**: kunci BYOK kini di sessionStorage, `/health` tanpa token tidak membuka `keyConfigured`, 413 deterministik di `/v1/recommend`, ikon PNG manifest. Semuanya hanya diuji di host (jsdom/Node, upstream tiruan); belum di browser nyata (sessionStorage antar-tab, instal PWA, ikon maskable) dan belum dengan API provider nyata.
- **(0.7.1-dev) Backend**: belum diuji dengan reverse proxy nyata (Caddy/nginx) maupun API Anthropic nyata; `test_kd_dom` dan `test_oled_render` belum dijalankan ulang setelah perubahan `index.html` (butuh jsdom / Adafruit GFX).


## Fase 6 (lampiran file/ZIP)
Belum diuji: browser/HP nyata, tes DOM jsdom untuk tombol FILE/ZIP, API penyedia nyata. Backend perlu diperbarui agar menerima bagian file.

## Fase 7 (diagnosa + token)
Belum diuji: tampilan panel di HP nyata, diagnosa dari perangkat nyata, angka token dari API penyedia/gateway nyata. Backend perlu diperbarui untuk token berpikir.
