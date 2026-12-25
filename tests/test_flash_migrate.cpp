// Tes host migrasi Flash (Fase 9, diperluas v0.7.0): v3/v4/v5/v6 -> v7, CRC rusak, EEPROM kosong, round-trip.
// Memakai flash_storage.h ASLI (salinan tanpa include TinyUSB; dibuat oleh run_tests.sh).
#include "check.h"
#include "../src/config.h"
#include "../src/dsp_audio.h"
static inline void delay(unsigned) {}
void uac2DrainRxTask();
#include "flash_storage_host.h"
#include <string>

Diag g_diag; SharedAudioState g_shared; SystemConfig g_sysCfg; DapConfig g_activeDap; PresetSlot g_presets[5];
DspPreparedParams g_dspStagingCopy; uint16_t g_bootMhz = 240; uint32_t g_bootKhz = 240000;
void uac2DrainRxTask() {}

static void stampBuild() {   // anggap firmware ini sudah pernah boot (cap build sama) agar screenMode tidak di-reset
  static const char kBuild[] = __DATE__ " " __TIME__;
  uint32_t s = calcCrc32((const uint8_t*)kBuild, sizeof(kBuild));
  EEPROM.put(EEPROM_TOTAL_SIZE - 4, s);
}
static void wipe() { memset(EEPROM.buf, 0xFF, sizeof(EEPROM.buf)); memset(&g_sysCfg, 0, sizeof g_sysCfg); memset(g_presets, 0, sizeof g_presets); memset(&g_activeDap, 0, sizeof g_activeDap); s_dspDirty = s_uiDirty = false; }
template <typename T> static void finishImg(T& img) { img.crc32 = calcCrc32((const uint8_t*)&img, offsetof(T, crc32)); }
static void mkPresets(PresetSlot p[5]) {
  SystemConfig tmp = {}; PresetSlot d[5]; initDefaultPresets(tmp, d);
  for (int i = 0; i < 5; i++) { p[i] = d[i]; snprintf(p[i].name, 10, "Usr%d", i + 1); p[i].dap.eqGain01dB[3] = (int16_t)(10 * (i + 1)); p[i].dap.preamp01dB = (int16_t)(-20 - i); }
}
static void checkPresets(const char* tag) {
  bool ok = true;
  for (int i = 0; i < 5; i++) {
    char n[10]; snprintf(n, 10, "Usr%d", i + 1);
    if (strcmp(g_presets[i].name, n) != 0 || g_presets[i].dap.eqGain01dB[3] != 10 * (i + 1) || g_presets[i].dap.preamp01dB != -20 - i) ok = false;
  }
  CHECK(ok, "%s: preset pengguna harus utuh", tag);
}

int main() {
  // ---- v3 -> v6 ----
  { wipe(); stampBuild(); FlashImageV3 a = {}; a.magic = FLASH_MAGIC_CODE; a.version = FLASH_STRUCT_VER_V3;
    a.sys = {true, SCR_NORMAL, 55, true, 2, DAC_OUT_PCM_I2S, 150, 900}; mkPresets(a.presets); finishImg(a); EEPROM.put(0, a);
    loadAllFromFlash();
    checkPresets("v3");
    CHECK(g_sysCfg.oled.layout == OLED_L_CLASSIC && g_sysCfg.oled.dimSec == 10 && g_sysCfg.oled.sleepSec == 15 && g_sysCfg.oled.infoMask == OLED_INFO_ALL, "v3: konfigurasi OLED baru = default (perilaku lama)");
    CHECK(g_sysCfg.brightnessPct == 55 && g_sysCfg.rotate180 && g_sysCfg.activePresetIdx == 2 && g_sysCfg.vuSensitivityPct == 150 && g_sysCfg.bootLogoMs == 900, "v3: pengaturan lama dipertahankan");
    CHECK(g_sysCfg.perfProtectEnabled == 1 && g_sysCfg.perfAutoBypass == 1 && g_sysCfg.perfRecoverPct == 60 && g_sysCfg.clkAuto == 0 && g_sysCfg.safeMode == 0, "v3: default field baru");
    CHECK(g_activeDap.eqGain01dB[3] == 30, "v3: g_activeDap = preset aktif (P3)");
    CHECK(isConfigDirty(), "v3: ditandai kotor agar ditulis ulang format v6"); }
  // ---- v4 -> v6 ----
  { wipe(); stampBuild(); FlashImageV4 a = {}; a.magic = FLASH_MAGIC_CODE; a.version = FLASH_STRUCT_VER_V4;
    a.sys = {true, SCR_NORMAL, 70, false, 4, DAC_OUT_PCM_I2S, 100, 1500, 0, 0}; mkPresets(a.presets); finishImg(a); EEPROM.put(0, a);
    loadAllFromFlash();
    checkPresets("v4");
    CHECK(g_sysCfg.oled.layout == OLED_L_CLASSIC && g_sysCfg.oled.dimSec == 10 && g_sysCfg.oled.sleepSec == 15 && g_sysCfg.oled.infoMask == OLED_INFO_ALL, "v4: konfigurasi OLED baru = default (perilaku lama)");
    CHECK(g_sysCfg.perfProtectEnabled == 0 && g_sysCfg.perfAutoBypass == 0 && g_sysCfg.activePresetIdx == 4, "v4: pengaturan proteksi lama dipertahankan");
    CHECK(g_sysCfg.perfRecoverPct == 60 && g_sysCfg.perfAutoRecover == 1 && g_sysCfg.clkAuto == 0, "v4: default field v5");
    CHECK(g_activeDap.eqGain01dB[3] == 50, "v4: preset aktif P5"); }
  // ---- v5 -> v6 (termasuk clock 307 tidak valid -> 0, clock valid dipertahankan) ----
  { wipe(); stampBuild(); FlashImageV5 a = {}; a.magic = FLASH_MAGIC_CODE; a.version = FLASH_STRUCT_VER_V5;
    a.sys = {true, SCR_NORMAL, 80, false, 1, DAC_OUT_PCM_I2S, 100, 1500, 1, 1, 70, 0, 1, 307, 200, 266}; mkPresets(a.presets); finishImg(a); EEPROM.put(0, a);
    loadAllFromFlash();
    checkPresets("v5");
    CHECK(g_sysCfg.oled.layout == OLED_L_CLASSIC && g_sysCfg.oled.dimSec == 10 && g_sysCfg.oled.sleepSec == 15 && g_sysCfg.oled.infoMask == OLED_INFO_ALL, "v5: konfigurasi OLED baru = default (perilaku lama)");
    CHECK(g_sysCfg.perfRecoverPct == 70 && g_sysCfg.perfAutoRecover == 0 && g_sysCfg.clkAuto == 1, "v5: pengaturan v5 dipertahankan");
    CHECK(g_sysCfg.clkMhz441 == 0, "v5: clock 307 MHz (tidak valid PLL) menjadi 0, dapat %u", g_sysCfg.clkMhz441);
    CHECK(g_sysCfg.clkMhz48 == 200 && g_sysCfg.clkMhz96 == 266, "v5: clock valid dipertahankan (%u,%u)", g_sysCfg.clkMhz48, g_sysCfg.clkMhz96);
    CHECK(g_sysCfg.safeMode == 0, "v5: safeMode baru = 0"); }
  // ---- v6 valid ----
  { wipe(); stampBuild(); FlashImage a = {}; a.magic = FLASH_MAGIC_CODE; a.version = FLASH_STRUCT_VER;
    initDefaultPresets(a.sys, a.presets); a.sys.activePresetIdx = 3; a.sys.safeMode = 3; mkPresets(a.presets); finishImg(a); EEPROM.put(0, a);
    int c0 = EEPROM.commits; loadAllFromFlash();
    checkPresets("v6");
    CHECK(g_sysCfg.activePresetIdx == 3 && g_sysCfg.safeMode == 3, "v6: dimuat apa adanya");
    CHECK(EEPROM.commits == c0 && !isConfigDirty(), "v6: tidak ada tulis Flash yang tidak perlu saat boot"); }
  // ---- CRC rusak: v6 / v5 / v3 -> default, tanpa setengah-migrasi ----
  { wipe(); stampBuild(); FlashImage a = {}; a.magic = FLASH_MAGIC_CODE; a.version = FLASH_STRUCT_VER; initDefaultPresets(a.sys, a.presets); mkPresets(a.presets); finishImg(a); a.presets[0].dap.preamp01dB ^= 1; EEPROM.put(0, a);
    loadAllFromFlash(); CHECK(strcmp(g_presets[0].name, "Usr1") != 0, "v6 CRC rusak -> preset default"); }
  { wipe(); stampBuild(); FlashImageV5 a = {}; a.magic = FLASH_MAGIC_CODE; a.version = FLASH_STRUCT_VER_V5; mkPresets(a.presets); finishImg(a); a.sys.brightnessPct = 33; EEPROM.put(0, a);
    loadAllFromFlash(); CHECK(strcmp(g_presets[0].name, "Usr1") != 0 && g_sysCfg.brightnessPct != 33, "v5 CRC rusak -> default"); }
  { wipe(); stampBuild(); FlashImageV3 a = {}; a.magic = FLASH_MAGIC_CODE; a.version = FLASH_STRUCT_VER_V3; mkPresets(a.presets); finishImg(a); a.presets[1].dap.preamp01dB = 99; EEPROM.put(0, a);
    loadAllFromFlash(); CHECK(strcmp(g_presets[0].name, "Usr1") != 0, "v3 CRC rusak -> default"); }
  // ---- EEPROM kosong (0xFF) & versi tak dikenal ----
  { wipe(); stampBuild(); loadAllFromFlash(); CHECK(g_sysCfg.brightnessPct == 80 && g_sysCfg.perfProtectEnabled == 1, "EEPROM kosong -> default");
    FlashImage back = {}; EEPROM.get(0, back); CHECK(back.version == FLASH_STRUCT_VER && back.crc32 == calcCrc32((const uint8_t*)&back, offsetof(FlashImage, crc32)), "default ditulis dalam v6 dengan CRC valid"); }
  { wipe(); stampBuild(); FlashImage a = {}; a.magic = FLASH_MAGIC_CODE; a.version = 0x0099; finishImg(a); EEPROM.put(0, a); loadAllFromFlash(); CHECK(g_sysCfg.brightnessPct == 80, "versi tak dikenal -> default"); }
  // ---- round-trip simpan -> muat ----
  { wipe(); stampBuild(); loadAllFromFlash(); g_sysCfg.activePresetIdx = 1; g_sysCfg.brightnessPct = 42; g_activeDap.eqGain01dB[0] = -37; g_activeDap.preamp01dB = -55; saveAllToFlashNow();
    SystemConfig s0 = g_sysCfg; memset(&g_sysCfg, 0, sizeof g_sysCfg); memset(g_presets, 0, sizeof g_presets); memset(&g_activeDap, 0, sizeof g_activeDap);
    loadAllFromFlash();
    CHECK(g_sysCfg.brightnessPct == 42 && g_sysCfg.activePresetIdx == 1 && g_activeDap.eqGain01dB[0] == -37 && g_activeDap.preamp01dB == -55, "round-trip simpan/muat"); (void)s0; }
  // ---- sanitize ----
  { wipe(); g_sysCfg.activePresetIdx = 9; g_sysCfg.screenMode = 99; g_sysCfg.brightnessPct = 3; g_sysCfg.vuSensitivityPct = 9999; g_sysCfg.bootLogoMs = 60000; g_sysCfg.dacOutputMode = 77; g_sysCfg.perfRecoverPct = 5; g_sysCfg.clkMhz96 = 307; sanitizeSysCfg();
    CHECK(g_sysCfg.activePresetIdx == 0 && g_sysCfg.screenMode == SCR_NORMAL && g_sysCfg.brightnessPct == 80 && g_sysCfg.vuSensitivityPct == 100 && g_sysCfg.bootLogoMs == BOOT_SPLASH_MS && g_sysCfg.dacOutputMode == DAC_OUT_PCM_I2S && g_sysCfg.perfRecoverPct == 60 && g_sysCfg.clkMhz96 == 0, "sanitizeSysCfg memperbaiki nilai di luar rentang"); }
  // ---- v6 -> v7 (v0.7.0): semua dipertahankan, OLED default, ditandai kotor ----
  { wipe(); stampBuild(); FlashImageV6 a = {}; a.magic = FLASH_MAGIC_CODE; a.version = FLASH_STRUCT_VER_V6;
    a.sys = {true, SCR_MEREDUP, 65, true, 2, DAC_OUT_PICO_PWM, 130, 2000, 1, 0, 75, 0, 1, 200, 240, 266, 2}; mkPresets(a.presets); finishImg(a); EEPROM.put(0, a);
    loadAllFromFlash();
    checkPresets("v6->v7");
    CHECK(g_sysCfg.screenMode == SCR_MEREDUP && g_sysCfg.brightnessPct == 65 && g_sysCfg.rotate180 && g_sysCfg.activePresetIdx == 2 && g_sysCfg.dacOutputMode == DAC_OUT_PICO_PWM &&
          g_sysCfg.vuSensitivityPct == 130 && g_sysCfg.bootLogoMs == 2000, "v6->v7: pengaturan layar dipertahankan");
    CHECK(g_sysCfg.perfRecoverPct == 75 && g_sysCfg.perfAutoRecover == 0 && g_sysCfg.clkAuto == 1 && g_sysCfg.clkMhz441 == 200 && g_sysCfg.clkMhz48 == 240 && g_sysCfg.clkMhz96 == 266 && g_sysCfg.safeMode == 2,
          "v6->v7: clock/proteksi/safeMode (bit OC) dipertahankan");
    CHECK(g_sysCfg.oled.layout == OLED_L_CLASSIC && g_sysCfg.oled.dimSec == 10 && g_sysCfg.oled.sleepSec == 15 && g_sysCfg.oled.cycleSec == 0 && g_sysCfg.oled.infoMask == OLED_INFO_ALL, "v6->v7: OLED = default");
    CHECK(isConfigDirty(), "v6->v7: ditandai kotor agar ditulis ulang format v7");
    CHECK(g_activeDap.eqGain01dB[3] == 30, "v6->v7: preset aktif P3"); }
  // ---- v6 CRC rusak -> default ----
  { wipe(); stampBuild(); FlashImageV6 a = {}; a.magic = FLASH_MAGIC_CODE; a.version = FLASH_STRUCT_VER_V6; mkPresets(a.presets); finishImg(a); a.sys.brightnessPct = 33; EEPROM.put(0, a);
    loadAllFromFlash(); CHECK(strcmp(g_presets[0].name, "Usr1") != 0 && g_sysCfg.brightnessPct != 33, "v6 CRC rusak -> default"); }
  // ---- v7: konfigurasi OLED tersimpan & dimuat; nilai rusak di Flash dibersihkan ----
  { wipe(); stampBuild(); loadAllFromFlash();
    g_sysCfg.oled.layout = OLED_L_SYSTEM; g_sysCfg.oled.dimSec = 30; g_sysCfg.oled.sleepSec = 90; g_sysCfg.oled.cycleSec = 7; g_sysCfg.oled.pageMask = 0x2B; g_sysCfg.oled.infoMask = 0x15;
    g_sysCfg.oled.anaSens10 = 22; g_sysCfg.oled.refresh = OLED_REF_ECO; g_sysCfg.oled.custom[0] = 5; g_sysCfg.oled.custom[3] = 9; saveAllToFlashNow();
    memset(&g_sysCfg, 0, sizeof g_sysCfg); loadAllFromFlash();
    CHECK(g_sysCfg.oled.layout == OLED_L_SYSTEM && g_sysCfg.oled.dimSec == 30 && g_sysCfg.oled.sleepSec == 90 && g_sysCfg.oled.cycleSec == 7 && g_sysCfg.oled.pageMask == 0x2B &&
          g_sysCfg.oled.infoMask == 0x15 && g_sysCfg.oled.anaSens10 == 22 && g_sysCfg.oled.refresh == OLED_REF_ECO && g_sysCfg.oled.custom[0] == 5 && g_sysCfg.oled.custom[3] == 9, "v7: round-trip konfigurasi OLED");
    FlashImage bad = {}; EEPROM.get(0, bad); bad.sys.oled.layout = 200; bad.sys.oled.dimSec = 0; bad.sys.oled.sleepSec = 1; bad.sys.oled.custom[2] = 77; bad.sys.oled.refresh = 9; finishImg(bad); EEPROM.put(0, bad);
    loadAllFromFlash();
    CHECK(g_sysCfg.oled.layout == OLED_L_CLASSIC && g_sysCfg.oled.dimSec == 3 && g_sysCfg.oled.sleepSec == 5 && g_sysCfg.oled.custom[2] == OLED_I_NONE && g_sysCfg.oled.refresh == OLED_REF_NORMAL, "v7: nilai OLED rusak (CRC valid) dibersihkan saat dimuat"); }
  // ---- RESET preset mengembalikan OLED ke default, tidak menyentuh safeMode ----
  { SystemConfig t = {}; t.safeMode = 3; t.oled.layout = OLED_L_INFO; PresetSlot d[5]; initDefaultPresets(t, d); CHECK(t.oled.layout == OLED_L_CLASSIC && t.safeMode == 3, "initDefaultPresets: OLED default, safeMode utuh"); }
  REPORT("test_flash_migrate");
}
