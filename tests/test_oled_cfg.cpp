// Tes host: logika konfigurasi OLED (oled_cfg.h) — validasi, perintah, siklus halaman, refresh, teks item. Tanpa hardware.
#include "check.h"
#include "../src/oled_cfg.h"
#include <string>

static uint8_t run(OledCfg& c, const char* line, const char** err) {   // meniru tokenisasi firmware (huruf besar)
  static char buf[128]; static char* tok[16];
  strncpy(buf, line, sizeof buf - 1); buf[sizeof buf - 1] = 0;
  for (char* p = buf; *p; p++) if (*p >= 'a' && *p <= 'z') *p -= 32;
  int n = 0; for (char* p = strtok(buf, " "); p && n < 16; p = strtok(nullptr, " ")) tok[n++] = p;
  return oledApplyCmd(c, tok, n, err);
}

int main() {
  static_assert(sizeof(OledCfg) == 12, "OledCfg harus 12 byte tanpa padding (layout Flash v7)");
  OledCfg c; oledCfgDefault(c);
  CHECK(c.layout == OLED_L_CLASSIC && c.dimSec == 10 && c.sleepSec == 15, "default = perilaku lama (10/15 dtk, CLASSIC)");
  CHECK(c.infoMask == OLED_INFO_ALL && c.cycleSec == 0 && c.refresh == OLED_REF_NORMAL, "default: semua elemen aktif, tanpa siklus");
  CHECK(!oledCfgSanitize(c), "default sudah valid");

  // sanitize memaksa rentang
  { OledCfg z; memset(&z, 0, sizeof z); CHECK(oledCfgSanitize(z), "nol -> diperbaiki");
    CHECK(z.dimSec == 3 && z.sleepSec == 5 && z.pageMask != 0 && z.anaSens10 == 5, "nol: dim>=3, sleep>=dim+2, pageMask tidak kosong, sens>=5");
    memset(&z, 0xFF, sizeof z); oledCfgSanitize(z);
    CHECK(z.layout == OLED_L_CLASSIC && z.dimSec == 120 && z.sleepSec == 250 && z.cycleSec == 60 && z.refresh == OLED_REF_NORMAL && z.anaSens10 == 40,
          "0xFF: dikembalikan/dijepit ke rentang valid");
    CHECK(z.custom[0] == OLED_I_NONE && (z.infoMask & ~(OLED_INFO_ALL | OLED_INFO_NOMASKOT)) == 0 && (z.pageMask & ~OLED_PAGE_MASK_ALL) == 0, "0xFF: custom/info/page valid");
    OledCfg y; oledCfgDefault(y); y.dimSec = 100; y.sleepSec = 101; oledCfgSanitize(y); CHECK(y.sleepSec == 102, "sleep dipaksa >= dim+2");
    y.dimSec = 120; y.sleepSec = 3; oledCfgSanitize(y); CHECK(y.sleepSec == 122, "sleep dibetulkan setelah dim naik");
    y.cycleSec = 1; oledCfgSanitize(y); CHECK(y.cycleSec == 3, "cycle 1 -> 3"); }

  const char* err = "";
  // nama layout
  for (uint8_t i = 0; i < OLED_L_COUNT; i++) CHECK(oledLayoutFromName(oledLayoutName(i)) == i, "nama layout %u round-trip", i);
  CHECK(oledLayoutFromName("XYZ") == 0xFF && oledLayoutFromName("") == 0xFF, "nama tak dikenal ditolak");

  // perintah valid
  OledCfg o; oledCfgDefault(o);
  CHECK(run(o, "OLED LAYOUT vupeak", &err) == OLEDCMD_CHANGED && o.layout == OLED_L_VUPEAK, "LAYOUT VUPEAK");
  CHECK(run(o, "OLED LAYOUT analyzer", &err) == OLEDCMD_CHANGED && o.layout == OLED_L_ANALYZER, "LAYOUT ANALYZER");
  CHECK(run(o, "OLED TIMEOUT 20 45", &err) == OLEDCMD_CHANGED && o.dimSec == 20 && o.sleepSec == 45, "TIMEOUT 20 45");
  CHECK(run(o, "OLED CYCLE 8", &err) == OLEDCMD_CHANGED && o.cycleSec == 8, "CYCLE 8");
  CHECK(run(o, "OLED CYCLE 0", &err) == OLEDCMD_CHANGED && o.cycleSec == 0, "CYCLE 0");
  CHECK(run(o, "OLED PAGES 0x0B", &err) == OLEDCMD_CHANGED && o.pageMask == 0x0B, "PAGES hex");
  CHECK(run(o, "OLED INFO 13", &err) == OLEDCMD_CHANGED && o.infoMask == 13, "INFO 13");
  CHECK(run(o, "OLED SENS 25", &err) == OLEDCMD_CHANGED && o.anaSens10 == 25, "SENS 25");
  CHECK(run(o, "OLED REFRESH eco", &err) == OLEDCMD_CHANGED && o.refresh == OLED_REF_ECO, "REFRESH ECO");
  CHECK(run(o, "OLED CUSTOM 2 9 4 0", &err) == OLEDCMD_CHANGED && o.custom[0] == 2 && o.custom[1] == 9 && o.custom[2] == 4 && o.custom[3] == 0, "CUSTOM");
  CHECK(run(o, "OLED GET", &err) == OLEDCMD_GET, "GET");
  CHECK(run(o, "OLED DEFAULT", &err) == OLEDCMD_CHANGED && o.layout == OLED_L_CLASSIC && o.dimSec == 10, "DEFAULT");

  // perintah tidak valid: ditolak, cfg TIDAK berubah (transaksional)
  const char* bad[] = {"OLED LAYOUT", "OLED LAYOUT NOPE", "OLED TIMEOUT 2 10", "OLED TIMEOUT 121 200", "OLED TIMEOUT 10 11", "OLED TIMEOUT 10 251", "OLED TIMEOUT 10",
    "OLED TIMEOUT A B", "OLED CYCLE 1", "OLED CYCLE 61", "OLED CYCLE -1", "OLED PAGES 0", "OLED PAGES 128", "OLED PAGES 0xFF", "OLED INFO 64", "OLED INFO X",
    "OLED SENS 4", "OLED SENS 41", "OLED REFRESH TURBO", "OLED REFRESH", "OLED CUSTOM 1 2 3", "OLED CUSTOM 1 2 3 10", "OLED CUSTOM 1 2 3 -1",
    "OLED TIMEOUT 99999999999 5"};
  for (const char* b : bad) { OledCfg before; oledCfgDefault(before); OledCfg t = before; uint8_t r = run(t, b, &err);
    CHECK(r == OLEDCMD_ERR && memcmp(&before, &t, sizeof t) == 0 && strncmp(err, "ERR", 3) == 0, "ditolak & tidak berubah: '%s' (r=%u)", b, r); }
  { OledCfg t; oledCfgDefault(t); CHECK(run(t, "OLED FOO", &err) == OLEDCMD_NOT_MINE, "sub tak dikenal -> NOT_MINE"); }

  // siklus halaman
  CHECK(oledNextPage(0x0B, 0) == 1 && oledNextPage(0x0B, 1) == 3 && oledNextPage(0x0B, 3) == 0, "siklus 0->1->3->0");
  CHECK(oledNextPage(0x00, 3) == OLED_L_CLASSIC, "mask kosong -> CLASSIC");
  CHECK(oledNextPage(0x40, 6) == 6 && oledNextPage(0x40, 2) == 6, "satu halaman: tetap");
  { uint8_t cur = 0, seen = 0; for (int i = 0; i < 20; i++) { cur = oledNextPage(OLED_PAGE_MASK_ALL, cur); seen |= (1U << cur); } CHECK(seen == OLED_PAGE_MASK_ALL, "semua halaman terjangkau"); }

  // refresh
  CHECK(oledRefreshMs(OLED_REF_NORMAL, 48000) == 120 && oledRefreshMs(OLED_REF_NORMAL, 96000) == 150, "NORMAL = perilaku v0.6.0 (120/150 ms)");
  CHECK(oledRefreshMs(OLED_REF_ECO, 44100) == 250 && oledRefreshMs(OLED_REF_ECO, 96000) == 250, "ECO 250 ms");
  CHECK(oledRefreshMs(OLED_REF_FAST, 48000) == 80 && oledRefreshMs(OLED_REF_FAST, 96000) == 150, "FAST 80 ms, dibatasi 150 ms pada 96 kHz");
  CHECK(oledRefreshMs(9, 48000) == 120, "nilai liar -> NORMAL");

  // teks item
  OledCtx x; memset(&x, 0, sizeof x); strcpy(x.preset, "P2:BASS"); x.sr = 96000; x.bits = 24; x.active = true; x.pcmKbps = 4608; x.usbKBs = 576;
  x.eqOn = true; x.limOn = true; x.cpuMhz = 240; x.c0Permil = 123; x.c1Permil = 456; x.loadValid = true; x.dspLoadPermille = 340; x.ringPermille = 500; x.protState = 1;
  char b[40];
  oledItemText(OLED_I_FORMAT, x, b, sizeof b);   CHECK(std::string(b) == "24-BIT 96.0 kHz", "format: %s", b);
  oledItemText(OLED_I_RATE, x, b, sizeof b);     CHECK(std::string(b) == "4608kbps USB 576KB/s", "rate: %s", b);
  oledItemText(OLED_I_DSPFLAGS, x, b, sizeof b); CHECK(std::string(b) == "EQ:ON LM:ON CF:OF", "flags: %s", b);
  oledItemText(OLED_I_CPU, x, b, sizeof b);      CHECK(std::string(b) == "CPU240MHz 12/45%", "cpu: %s", b);
  oledItemText(OLED_I_DSPLOAD, x, b, sizeof b);  CHECK(std::string(b) == "DSP 34% RING 50%", "dsp: %s", b);
  oledItemText(OLED_I_PROT, x, b, sizeof b);     CHECK(std::string(b) == "PROT:OK", "prot: %s", b);
  x.protState = 3; oledItemText(OLED_I_PROT, x, b, sizeof b); CHECK(std::string(b) == "PROT:DSP BYPASS", "prot3: %s", b);
  x.bitPerfect = true; oledItemText(OLED_I_PROT, x, b, sizeof b); CHECK(std::string(b) == "PROT:BIT-PERFECT", "prot bp: %s", b);
  x.loadValid = false; oledItemText(OLED_I_DSPLOAD, x, b, sizeof b); CHECK(std::string(b) == "DSP -- RING 50%", "dsp invalid: %s", b);
  oledItemText(OLED_I_OUTPUT, x, b, sizeof b);   CHECK(std::string(b) == "PCM DAC*", "out: %s", b);
  x.muted = true; oledItemText(OLED_I_OUTPUT, x, b, sizeof b); CHECK(std::string(b) == "USB MUTE", "mute: %s", b);
  x.test = true; oledItemText(OLED_I_OUTPUT, x, b, sizeof b); CHECK(std::string(b) == "TES 1kHz", "test: %s", b);
  x.active = false; oledItemText(OLED_I_RATE, x, b, sizeof b); CHECK(std::string(b) == "USB STANDBY", "standby: %s", b);
  oledItemText(OLED_I_NONE, x, b, sizeof b);     CHECK(b[0] == 0, "NONE kosong");
  x.und = 4000000000UL; x.late = 4000000000UL; x.ovf = 4000000000UL; char sm[8]; oledItemText(OLED_I_ERRORS, x, sm, sizeof sm); CHECK(strlen(sm) == 7, "snprintf memotong aman");
  x.c0Permil = 5000; oledItemText(OLED_I_CPU, x, b, sizeof b); CHECK(strstr(b, "500/") != nullptr, "persen dibatasi 999: %s", b);

  // parser
  uint32_t v = 0;
  CHECK(oledParseUint("123", &v) && v == 123 && oledParseUint("0XFF", &v) && v == 255, "parse desimal/hex");
  CHECK(!oledParseUint("", &v) && !oledParseUint("12A", &v) && !oledParseUint("0X", &v) && !oledParseUint("-1", &v) && !oledParseUint("4294967296", &v), "parse menolak yang tidak valid / overflow");
  REPORT("test_oled_cfg");
}
