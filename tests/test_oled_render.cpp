// Tes host render OLED (v0.7.0): mengompilasi ui_display.h ASLI di atas Adafruit_GFX ASLI (stub hanya untuk perangkat keras).
//  - CLASSIC default harus IDENTIK piksel-per-piksel dengan tampilan v0.6.0 (tests/legacy/ui_display_v060.h)
//  - semua layout menggambar tanpa keluar batas; properti tiap layout diperiksa; siklus halaman; timeout dim/sleep dari konfigurasi.
// BUKAN pengujian hardware: panel/I2C nyata tidak dilibatkan.
#define PERF_HOST_TEST
#include "check.h"
#include <Arduino.h>
#include <string>
#include <vector>
uint32_t g_msNow = 0; int g_i2cWrites = 0; uint32_t g_hostNowUs = 0;
#include "../src/config.h"
#include "../src/perf_protect.h"
Diag g_diag; SharedAudioState g_shared; SystemConfig g_sysCfg; DapConfig g_activeDap; PresetSlot g_presets[5];
DspPreparedParams g_dspStagingCopy; uint16_t g_bootMhz = 240; uint32_t g_bootKhz = 240000; uint8_t g_ocDecision = 0; bool g_ocLatchedOff = false;
PerfProtect g_perf; AnaShared g_anaShared; AnaCtl g_anaCtl;
void uac2DrainRxTask() {}
static inline void dbgCrumb(uint32_t) {}
static inline void watchdog_update() {}
#define private public
#define DisplayUi LegacyDisplayUi
#include "legacy/ui_display_v060.h"
#undef DisplayUi
#define KNIGHT_UI_HOST
#include "ui_display_host.h"
#undef private

static void resetWorld() {
  g_msNow = 1000;
  initDefaultPresets(g_sysCfg, g_presets);
  g_activeDap = g_presets[0].dap;
  g_diag.srcBits.store(24); g_diag.usbKBs.store(0); g_diag.oledOk.store(true);
  g_shared.sampleRateHz.store(48000); g_shared.streamActive.store(false); g_shared.hostMuted.store(false); g_shared.pcmTestTone.store(false);
  g_shared.vuLeftMilli.store(0); g_shared.vuRightMilli.store(0); g_shared.dacOutputMode.store(DAC_OUT_PCM_I2S);
  g_anaCtl = AnaCtl(); g_perf = PerfProtect();
  g_sysCfg.oled.infoMask |= OLED_INFO_NOMASKOT;   // tes layout lama tanpa maskot
}
static std::vector<uint8_t> frame(Adafruit_SSD1306& d) { return std::vector<uint8_t>(d.buf, d.buf + sizeof d.buf); }
static int ink(const std::vector<uint8_t>& f) { int n = 0; for (uint8_t b : f) n += __builtin_popcount(b); return n; }
static int inkRect(Adafruit_SSD1306& d, int x0, int y0, int x1, int y1) { int n = 0; for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) n += d.px(x, y); return n; }
static void dumpPbm(Adafruit_SSD1306& d, const char* name) {
  char path[96]; snprintf(path, sizeof path, ".build-tests/oled_%s.pbm", name); FILE* f = fopen(path, "wb"); if (!f) return;
  fprintf(f, "P1\n128 64\n"); for (int y = 0; y < 64; y++) { for (int x = 0; x < 128; x++) fputc(d.px(x, y) ? '1' : '0', f); fputc('\n', f); } fclose(f);
}

int main() {
  { // Fase 6: ekspresi, maskot tergambar, teks, geser piksel
    MaskotState m;
    CHECK(m.step(1000, true, 500, 100, false) == MK_NORMAL, "maskot");
    CHECK(m.step(1100, true, 500, 400, false) >= MK_SEMANGAT1 && m.step(1100, true, 500, 400, false) <= MK_SEMANGAT2, "maskot");
    CHECK(m.step(1200, true, 1000, 100, false) >= MK_PANIK1 && m.step(1200, true, 1000, 100, false) <= MK_PANIK2, "maskot");
    m.step(10000, false, 0, 0, false);
    CHECK(m.step(19000, false, 0, 0, false) == MK_NGANTUK, "maskot");
    CHECK(m.step(36000, false, 0, 0, false) >= MK_TIDUR1, "maskot");
    resetWorld(); g_sysCfg.bootLogoMs = 0; static DisplayUi ui; ui.begin();
    g_sysCfg.oled.infoMask = OLED_INFO_ALL; ui.render(); CHECK(inkRect(ui.oled, 0, 0, 63, 63) > 300, "maskot");
    ui.txPage = -1; ui.showMessage("Halo Fikry"); ui.render(); CHECK(inkRect(ui.oled, 0, 0, 127, 10) == 0 && inkRect(ui.oled, 0, 12, 127, 20) > 20, "maskot");
    ui.oled.clearDisplay(); ui.oled.drawPixel(10, 7, SSD1306_WHITE); ui.pixelShift(2); CHECK(ui.oled.getBuffer()[128 + 11] == 1, "shift");
  }
  // ===== 1. CLASSIC default identik dengan v0.6.0 =====
  struct Sc { const char* name; bool act, mute, test, pwm, bp, vuOn; uint32_t sr, bits, usb, vl, vr; int perf; };
  const Sc sc[] = {
    {"idle", false, false, false, false, false, true, 48000, 24, 0, 0, 0, 1},
    {"stream48", true, false, false, false, false, true, 48000, 24, 384, 0, 0, 1},
    {"stream96", true, false, false, false, false, true, 96000, 24, 576, 0, 0, 1},
    {"stream16", true, false, false, true, false, true, 44100, 16, 176, 0, 0, 1},
    {"mute", true, true, false, false, false, true, 48000, 24, 384, 0, 0, 1},
    {"test", false, false, true, false, false, true, 48000, 24, 0, 0, 0, 1},
    {"bitperfect", true, false, false, false, true, true, 48000, 24, 384, 0, 0, 1},
    {"vuoff", true, false, false, false, false, false, 48000, 24, 384, 0, 0, 1},
    {"warn", true, false, false, false, false, true, 48000, 24, 384, 0, 0, 2},
    {"active", true, false, false, false, false, true, 48000, 24, 384, 0, 0, 3},
    {"vu_const", true, false, false, false, false, true, 48000, 24, 384, 600, 300, 1},
    {"vu_full", true, false, false, false, false, true, 48000, 24, 384, 1000, 1000, 1},
  };
  for (const Sc& s : sc) {
    resetWorld();
    g_shared.streamActive.store(s.act); g_shared.hostMuted.store(s.mute); g_shared.pcmTestTone.store(s.test);
    g_shared.dacOutputMode.store(s.pwm ? DAC_OUT_PICO_PWM : DAC_OUT_PCM_I2S); g_shared.sampleRateHz.store(s.sr);
    g_diag.srcBits.store(s.bits); g_diag.usbKBs.store(s.usb); g_activeDap.bitPerfectBypass = s.bp; g_sysCfg.vuMeterEnabled = s.vuOn;
    g_shared.vuLeftMilli.store(s.vl); g_shared.vuRightMilli.store(s.vr); g_perf.state = (PerfState)s.perf;
    LegacyDisplayUi lg; DisplayUi nw;
    for (int rep = 0; rep < 3; rep++) {          // beberapa siklus agar peak hold ikut teruji
      lg.oled.clearDisplay(); lg.oled.setTextSize(1); lg.oled.setTextColor(SSD1306_WHITE); lg.drawMainScreen();
      nw.oled.clearDisplay(); nw.oled.setTextSize(1); nw.oled.setTextColor(SSD1306_WHITE); nw.drawMainScreen();
    }
    CHECK(frame(lg.oled) == frame(nw.oled), "CLASSIC identik dengan v0.6.0 pada skenario '%s'", s.name);
    CHECK(ink(frame(nw.oled)) > 100, "'%s' tidak kosong", s.name);
    if (!strcmp(s.name, "stream96")) dumpPbm(nw.oled, "classic");
  }

  // ===== 2. infoMask mengatur elemen CLASSIC =====
  { resetWorld(); g_shared.streamActive.store(true); g_diag.usbKBs.store(384);
    DisplayUi u; u.curPage = OLED_L_CLASSIC;
    auto draw = [&]() { u.oled.clearDisplay(); u.oled.setTextSize(1); u.oled.setTextColor(SSD1306_WHITE); u.drawMainScreen(); };
    draw(); int presetAll = inkRect(u.oled, 62, 0, 127, 7), fmtAll = inkRect(u.oled, 0, 9, 100, 16), usbAll = inkRect(u.oled, 0, 18, 127, 25), barAll = inkRect(u.oled, 0, 50, 127, 63);
    CHECK(presetAll > 0 && fmtAll > 0 && usbAll > 0 && barAll > 0, "semua elemen tampil pada default");
    g_sysCfg.oled.infoMask = 0; draw();
    CHECK(inkRect(u.oled, 62, 0, 127, 7) == 0, "PRESET off -> pojok kanan atas kosong");
    CHECK(inkRect(u.oled, 0, 9, 100, 16) == 0, "FORMAT off -> baris format kosong");
    CHECK(inkRect(u.oled, 0, 18, 127, 25) == 0, "USB off -> baris laju kosong");
    CHECK(inkRect(u.oled, 0, 50, 127, 63) == 0, "DSPBAR off -> baris bawah kosong");
    CHECK(inkRect(u.oled, 0, 0, 55, 7) > 0 && inkRect(u.oled, 0, 26, 127, 43) > 0, "label output & VU tetap tampil");
    g_sysCfg.oled.infoMask = OLED_INFO_PEAK; g_shared.vuLeftMilli.store(500); draw(); draw();
    g_shared.vuLeftMilli.store(0); for (int i = 0; i < 3; i++) draw();   // peak masih tertahan
    int withPeak = inkRect(u.oled, 62, 27, 66, 31);
    g_sysCfg.oled.infoMask = 0; u.peakHoldL = 500; u.peakTimerL = 10; draw();
    CHECK(withPeak > 0 && inkRect(u.oled, 62, 27, 66, 31) == 0, "PEAK on menampilkan penanda tahan, off menghilangkannya"); }

  // ===== 3. Semua layout: batas, isi, properti =====
  const char* names[] = {"classic", "vupeak", "analyzer", "info", "system", "compact", "custom"};
  for (int l = 0; l < OLED_L_COUNT; l++) {
    resetWorld(); g_shared.streamActive.store(true); g_shared.sampleRateHz.store(96000); g_diag.usbKBs.store(576);
    g_shared.vuLeftMilli.store(700); g_shared.vuRightMilli.store(250);
    g_diag.c0.store(180); g_diag.c1.store(620); g_perf.loadPermille = 340; g_perf.loadValid = true; g_shared.perfRingMaxPermille.store(480);
    DisplayUi u; g_sysCfg.oled.layout = (uint8_t)l; u.curPage = (uint8_t)l;
    u.oled.clearDisplay(); u.oled.setTextSize(1); u.oled.setTextColor(SSD1306_WHITE); u.drawMainScreen();
    CHECK(ink(frame(u.oled)) > 60, "layout %s menggambar sesuatu (ink=%d)", names[l], ink(frame(u.oled)));
    dumpPbm(u.oled, names[l]);
  }
  { // VUPEAK: bar kiri ~70% (700 permil) -> terisi sampai x≈12+0.7*112; bar kanan 25%
    resetWorld(); g_shared.vuLeftMilli.store(700); g_shared.vuRightMilli.store(250); DisplayUi u; u.curPage = OLED_L_VUPEAK;
    u.oled.clearDisplay(); u.oled.setTextSize(1); u.oled.setTextColor(SSD1306_WHITE); u.drawMainScreen();
    const int endL = 12 + 700 * 112 / 1000, endR = 12 + 250 * 112 / 1000;
    CHECK(u.oled.px(endL - 2, 19) && !u.oled.px(endL + 4, 19), "VUPEAK: bar L berakhir ~x=%d", endL);
    CHECK(u.oled.px(endR - 2, 37) && !u.oled.px(endR + 4, 37), "VUPEAK: bar R berakhir ~x=%d", endR);
    // skala dB mengikuti sensitivitas: pada 200 % tanda 0 dB (pos 2000) tidak digambar, tanda 6 dB pindah ke 1002 -> hilang juga
    int ticksNormal = 0, ticksSens = 0; for (int x = 12; x < 126; x++) ticksNormal += u.oled.px(x, 47);
    g_sysCfg.vuSensitivityPct = 200; u.oled.clearDisplay(); u.drawMainScreen(); for (int x = 12; x < 126; x++) ticksSens += u.oled.px(x, 47);
    CHECK(ticksNormal == 5 && ticksSens == 2, "VUPEAK: 5 tanda dB @100%%, 2 @200%% (tanda yang melewati skala penuh dibuang; %d/%d)", ticksNormal, ticksSens); }
  { // ANALYZER: OFF -> pesan; ON dengan data -> 3 batang sesuai urutan energi; sens mengubah tinggi
    resetWorld(); DisplayUi u; u.curPage = OLED_L_ANALYZER;
    u.oled.clearDisplay(); u.oled.setTextSize(1); u.oled.setTextColor(SSD1306_WHITE); u.drawMainScreen();
    int off = ink(frame(u.oled)); CHECK(off > 100 && inkRect(u.oled, 0, 11, 127, 50) > 0, "ANALYZER OFF: menampilkan petunjuk, bukan batang palsu");
    anaSetUser(g_anaCtl, true, 20);
    AnaRaw r{}; r.sampled = 100; r.frames = 100; r.sumLL = r.sumRR = 100000000ULL; r.sumLR = 100000000LL; r.eBass = 800000; r.eMid = 150000; r.eTre = 50000; r.peak24 = 4000000;
    g_anaShared.raw = r; g_anaShared.seq.store(2);
    u.oled.clearDisplay(); u.drawMainScreen();
    auto colH = [&](int x) { int h = 0; for (int y = 12; y < 50; y++) h += u.oled.px(x, y); return h; };
    int hb = colH(8 + 14), hm = colH(8 + 38 + 14), ht = colH(8 + 76 + 14);
    CHECK(hb > hm && hm > ht && ht >= 0, "ANALYZER: bass>mid>treble sesuai energi (%d,%d,%d)", hb, hm, ht);
    g_sysCfg.oled.anaSens10 = 5; u.oled.clearDisplay(); u.drawMainScreen(); int hb2 = colH(8 + 14);
    CHECK(hb2 < hb, "ANALYZER: sensitivitas lebih rendah -> batang lebih pendek (%d<%d)", hb2, hb);
    g_anaCtl.autoOff = true; u.oled.clearDisplay(); u.drawMainScreen(); CHECK(colH(8 + 14) < 10, "ANALYZER auto-off: tidak ada batang"); }
  { // CUSTOM: baris NONE kosong; VU off memberi jarak baris 15 px
    resetWorld(); DisplayUi u; u.curPage = OLED_L_CUSTOM; g_sysCfg.oled.custom[0] = OLED_I_NONE; g_sysCfg.oled.custom[1] = OLED_I_FORMAT; g_sysCfg.oled.custom[2] = OLED_I_NONE; g_sysCfg.oled.custom[3] = OLED_I_NONE;
    g_sysCfg.vuMeterEnabled = false; u.oled.clearDisplay(); u.oled.setTextSize(1); u.oled.setTextColor(SSD1306_WHITE); u.drawMainScreen();
    CHECK(inkRect(u.oled, 0, 0, 127, 14) == 0 && inkRect(u.oled, 0, 15, 127, 22) > 0 && inkRect(u.oled, 0, 24, 127, 63) == 0, "CUSTOM: hanya baris ke-2 (y=15) terisi"); }

  // ===== 4. Siklus halaman =====
  { resetWorld(); DisplayUi u; g_sysCfg.oled.cycleSec = 5; g_sysCfg.oled.pageMask = (1U << 0) | (1U << 1) | (1U << 3); g_sysCfg.oled.layout = 0; u.curPage = 0; u.pageSwitchMs = 1000;
    g_msNow = 1000; u.advancePage(); CHECK(u.curPage == 0, "t=0: halaman awal");
    g_msNow = 5900; u.advancePage(); CHECK(u.curPage == 0, "t=4.9s: belum ganti");
    g_msNow = 6000; u.advancePage(); CHECK(u.curPage == 1, "t=5s: VUPEAK");
    g_msNow = 11000; u.advancePage(); CHECK(u.curPage == 3, "t=10s: INFO");
    g_msNow = 16000; u.advancePage(); CHECK(u.curPage == 0, "t=15s: kembali CLASSIC");
    g_sysCfg.oled.cycleSec = 0; g_sysCfg.oled.layout = OLED_L_SYSTEM; u.advancePage(); CHECK(u.curPage == OLED_L_SYSTEM, "cycle off: ikut layout tetap");
    u.oledCfgChanged(); CHECK(u.curPage == OLED_L_SYSTEM && u.lastFrameHash == 0, "oledCfgChanged: halaman = layout, hash direset"); }

  // ===== 5. Refresh =====
  { resetWorld(); DisplayUi u; g_sysCfg.oled.refresh = OLED_REF_ECO; CHECK(u.refreshIntervalMs(48000) == 250, "ECO 250");
    g_sysCfg.oled.refresh = OLED_REF_NORMAL; CHECK(u.refreshIntervalMs(48000) == 120 && u.refreshIntervalMs(96000) == 150, "NORMAL = v0.6.0");
    g_sysCfg.oled.refresh = OLED_REF_FAST; CHECK(u.refreshIntervalMs(48000) == 80 && u.refreshIntervalMs(96000) == 150, "FAST dibatasi di 96 kHz"); }

  // ===== 6. Timeout dim/sleep dari konfigurasi =====
  { resetWorld(); DisplayUi u; u.oledReady = true; g_sysCfg.screenMode = SCR_SLEEP; g_sysCfg.oled.dimSec = 4; g_sysCfg.oled.sleepSec = 9;
    u.lastActivityMs = 1000; u.lastVolSeq = g_shared.volEventSeq.load();
    g_msNow = 1000 + 3900; u.updatePowerState(); CHECK(!u.isDimmed && !u.isSleeping, "3.9s: belum redup");
    g_msNow = 1000 + 4000; u.updatePowerState(); CHECK(u.isDimmed && !u.isSleeping, "4.0s: redup");
    g_msNow = 1000 + 8900; u.updatePowerState(); CHECK(!u.isSleeping, "8.9s: belum tidur");
    g_msNow = 1000 + 9000; u.updatePowerState(); CHECK(u.isSleeping, "9.0s: tidur");
    // default = perilaku lama 10/15
    resetWorld(); DisplayUi v; v.oledReady = true; g_sysCfg.screenMode = SCR_SLEEP; v.lastActivityMs = 1000; v.lastVolSeq = g_shared.volEventSeq.load();
    g_msNow = 1000 + 9999; v.updatePowerState(); CHECK(!v.isDimmed, "default: belum redup @9.999s");
    g_msNow = 1000 + 10000; v.updatePowerState(); CHECK(v.isDimmed, "default: redup @10s");
    g_msNow = 1000 + 15000; v.updatePowerState(); CHECK(v.isSleeping, "default: tidur @15s");
    // mode DIM: tidak pernah tidur
    resetWorld(); DisplayUi w; w.oledReady = true; g_sysCfg.screenMode = SCR_MEREDUP; g_sysCfg.oled.dimSec = 3; w.lastActivityMs = 1000; w.lastVolSeq = g_shared.volEventSeq.load();
    g_msNow = 1000 + 3000; w.updatePowerState(); CHECK(w.isDimmed, "DIM: redup @3s"); g_msNow = 1000 + 200000; w.updatePowerState(); CHECK(!w.isSleeping, "DIM: tidak pernah tidur"); }

  REPORT("test_oled_render");
}
