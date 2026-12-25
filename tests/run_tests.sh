#!/usr/bin/env bash
# Menjalankan semua tes host Knight-DAC. Jalankan dari akar proyek:  bash tests/run_tests.sh
set -e
cd "$(dirname "$0")/.."
CXX=${CXX:-g++}
FLAGS="-std=c++17 -O1 -Wall -pthread -Isrc -Itests/stubs -I.build-tests"
mkdir -p .build-tests
# Fase 9: salinan flash_storage.h tanpa include TinyUSB agar bisa dites di host (isi lain identik)
sed '/#include "usb_audio_hid.h"/d' src/flash_storage.h > .build-tests/flash_storage_host.h
rc=0
for t in test_kad test_clock test_clocksync test_ai test_analyzer test_ring test_dsp test_flash_migrate test_oled_cfg test_cmd_parse test_perf_protect test_edge_diag test_edge_legacy_model; do
  echo "== $t =="
  $CXX $FLAGS -o .build-tests/$t tests/$t.cpp
  ./.build-tests/$t || rc=1
done
# v0.7.0: render OLED. Butuh Adafruit_GFX ASLI (git clone https://github.com/adafruit/Adafruit-GFX-Library) di $GFX_DIR atau ../libs/Adafruit-GFX-Library/src
GFX_DIR=${GFX_DIR:-/home/claude/libs/Adafruit-GFX-Library/src}
if [ -f "$GFX_DIR/Adafruit_GFX.cpp" ]; then
  echo "== test_oled_render (ui_display.h asli + Adafruit_GFX asli; bukan hardware) =="
  sed '/#include "wdt_diag.h"/d' src/ui_display.h > .build-tests/ui_display_host.h
  $CXX -std=c++17 -O1 -Wall -DARDUINO=100 -Itests/stubs_oled -I"$GFX_DIR" -Isrc -Itests -I.build-tests -o .build-tests/test_oled_render tests/test_oled_render.cpp "$GFX_DIR/Adafruit_GFX.cpp"
  ./.build-tests/test_oled_render || rc=1
else
  echo "test_oled_render DILEWATI: set GFX_DIR ke folder src Adafruit-GFX-Library (git clone https://github.com/adafruit/Adafruit-GFX-Library)"; rc=1
fi
echo "== test_kd (JS murni: knob, VU, perintah OLED) =="
node tests/test_kd.js || rc=1
echo "== test_kd_dom (jsdom: index.html + kd.js; butuh NODE_PATH ke jsdom, jika tidak: DILEWATI) =="
kdrc=0; node tests/test_kd_dom.js || kdrc=$?; if [ $kdrc -eq 2 ]; then echo "  (DILEWATI - tidak dihitung sebagai lolos)"; elif [ $kdrc -ne 0 ]; then rc=1; fi
echo "== test_eq_curve_dom (jsdom: kurva EQ Overview; butuh NODE_PATH ke jsdom, jika tidak: DILEWATI) =="
ecrc=0; node tests/test_eq_curve_dom.js || ecrc=$?; if [ $ecrc -eq 2 ]; then echo "  (DILEWATI - tidak dihitung sebagai lolos)"; elif [ $ecrc -ne 0 ]; then rc=1; fi
echo "== test_spectrum_dom (jsdom: spektrum 32 band + capture palsu; butuh NODE_PATH ke jsdom, jika tidak: DILEWATI) =="
sprc=0; node tests/test_spectrum_dom.js || sprc=$?; if [ $sprc -eq 2 ]; then echo "  (DILEWATI - tidak dihitung sebagai lolos)"; elif [ $sprc -ne 0 ]; then rc=1; fi
echo "== test_fx_dom (jsdom: efek UI Fase 3; butuh NODE_PATH ke jsdom, jika tidak: DILEWATI) =="
fxrc=0; node tests/test_fx_dom.js || fxrc=$?; if [ $fxrc -eq 2 ]; then echo "  (DILEWATI - tidak dihitung sebagai lolos)"; elif [ $fxrc -ne 0 ]; then rc=1; fi
echo "== test_ai_ctrl (JS murni, Fase 4: laporan, whitelist, parser, eksekutor, urungkan, pemotong) =="
node tests/test_ai_ctrl.js || rc=1
echo "== test_ai_chat (JS murni, Fase 5B: prompt, pengaturan/kunci, klien, mesin chat + ai_ctrl asli) =="
node tests/test_ai_chat.js || rc=1
echo "== test_ai_chat_dom (jsdom: chat AI, persetujuan, Urungkan, kunci tidak bocor; butuh NODE_PATH ke jsdom, jika tidak: DILEWATI) =="
acrc=0; node tests/test_ai_chat_dom.js || acrc=$?; if [ $acrc -eq 2 ]; then echo "  (DILEWATI - tidak dihitung sebagai lolos)"; elif [ $acrc -ne 0 ]; then rc=1; fi
echo "== test_kd_monitor (JS murni, Fase 5C: ambang, debounce, antrean AI darurat, persetujuan paksa) =="
node tests/test_kd_monitor.js || rc=1
echo "== test_kd_monitor_dom (jsdom: pemantau + chat + backend/firmware/AI palsu; butuh NODE_PATH ke jsdom, jika tidak: DILEWATI) =="
kmrc=0; node tests/test_kd_monitor_dom.js || kmrc=$?; if [ $kmrc -eq 2 ]; then echo "  (DILEWATI - tidak dihitung sebagai lolos)"; elif [ $kmrc -ne 0 ]; then rc=1; fi
node tests/test_ai_device.js || rc=1
echo "== test_attach (Fase 6: ZIP/file teks) =="
node tests/test_attach.js || rc=1
node tests/test_fase7.js || rc=1
echo "== test_diag (Fase 7: kirim diagnosa + indikator token) =="
node tests/test_diag.js || rc=1
echo "== test_about (JS murni, Fase 2C: kartu info logo dengan DOM palsu) =="
node tests/test_about.js || rc=1
echo "== test_about_dom (jsdom: kartu info logo di halaman asli; butuh NODE_PATH ke jsdom, jika tidak: DILEWATI) =="
abrc=0; node tests/test_about_dom.js || abrc=$?; if [ $abrc -eq 2 ]; then echo "  (DILEWATI - tidak dihitung sebagai lolos)"; elif [ $abrc -ne 0 ]; then rc=1; fi
echo "== test_side (JS murni, v0.8.0 Fase 3: fungsi sidebar.js + mount dengan DOM palsu) =="
node tests/test_side.js || rc=1
echo "== test_glass_css (statis: token glow/kaca per tema, kaca konsisten, glow terbatas, fallback tanpa blur, kontras WCAG) =="
node tests/test_glass_css.js || rc=1
echo "== test_side_dom (jsdom: sidebar kaca + pengaturan glow di halaman asli; butuh NODE_PATH ke jsdom, jika tidak: DILEWATI) =="
sdrc=0; node tests/test_side_dom.js || sdrc=$?; if [ $sdrc -eq 2 ]; then echo "  (DILEWATI - tidak dihitung sebagai lolos)"; elif [ $sdrc -ne 0 ]; then rc=1; fi
echo "== test_ai_center (JS, interop dengan C++) =="
$CXX $FLAGS -o .build-tests/gen_ai_vectors tests/gen_ai_vectors.cpp
./.build-tests/gen_ai_vectors > .build-tests/ai_vectors.txt
echo "== test_iem_profile / test_profile_ui (JS, Fase 6; interop dengan koefisien Q28 firmware) =="
$CXX $FLAGS -o .build-tests/gen_eq_vectors tests/gen_eq_vectors.cpp 2>/dev/null
./.build-tests/gen_eq_vectors > .build-tests/eq_vectors.txt
if command -v node >/dev/null 2>&1; then node tests/test_ai_center.js .build-tests/ai_vectors.txt || rc=1; node tests/test_ai_ui.js || rc=1; node tests/test_iem_profile.js .build-tests/eq_vectors.txt || rc=1; node tests/test_profile_ui.js || rc=1; node tests/test_assistant.js || rc=1; node tests/test_backend.js || rc=1; node tests/test_adaptive_eq.js || rc=1; node tests/test_html_ids.js || rc=1; node tests/test_eq_curve.js .build-tests/eq_vectors.txt || rc=1; node tests/test_spectrum.js || rc=1; node tests/test_fx.js || rc=1; else echo "node tidak ada: tes JS DILEWATI"; fi
echo "== test_root_class (Fase 8, statis: class <html>/<body> tidak menyembunyikan halaman) =="
node tests/test_root_class.js || rc=1
echo "== test_render (Fase 8: render asli Chromium headless; butuh playwright, jika tidak: DILEWATI) =="
rrc=0; node tests/test_render.js || rrc=$?; if [ $rrc -eq 2 ]; then echo "  (DILEWATI - tidak dihitung sebagai lolos)"; elif [ $rrc -ne 0 ]; then rc=1; fi
lrc=0; node tests/test_liquid.js || lrc=$?; if [ $lrc -ne 0 ] && [ $lrc -ne 2 ]; then rc=1; fi
$CXX $FLAGS -o .build-tests/test_kos tests/test_kos.cpp && ./.build-tests/test_kos || rc=1
$CXX $FLAGS -o .build-tests/test_fx5 tests/test_fx5.cpp && ./.build-tests/test_fx5 || rc=1
[ $rc -eq 0 ] && echo "SEMUA TES HOST LOLOS" || echo "ADA TES GAGAL"
exit $rc
