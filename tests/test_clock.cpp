// Tes: validasi PLL & pemilihan clock (item 1, 2, 4). Murni, memakai src/clock_logic.h.
#include "check.h"
#include "../src/clock_logic.h"
#include <stdlib.h>

int main() {
  const uint32_t BOOT = 307200;
  // 1) Bug asli: 307 MHz tidak valid, 307,2 MHz valid
  CHECK(!knightPllValidKhz(307000), "307 MHz seharusnya TIDAK valid");
  CHECK(knightPllValidKhz(307200),  "307,2 MHz seharusnya valid");
  CHECK(knightPllValidKhz(240000),  "240 MHz seharusnya valid");
  // 2) Nilai genap 100..312 yang tidak valid persis daftar di prompt perbaikan
  const int expectBad[] = {274, 278, 286, 290, 298, 302, 310};
  int bad[64], nb = 0;
  for (int m = 100; m <= 312; m += 2) if (!knightPllValidKhz(m * 1000U)) bad[nb++] = m;
  CHECK(nb == 7, "jumlah genap tidak valid = %d (harus 7)", nb);
  for (int i = 0; i < nb && i < 7; i++) CHECK(bad[i] == expectBad[i], "bad[%d]=%d", i, bad[i]);
  // 3) Daftar valid berisi 147 nilai MHz bulat (dipakai web)
  int nv = 0; for (int m = 100; m <= 312; m++) if (knightPllValidKhz(m * 1000U)) nv++;
  CHECK(nv == 147, "jumlah MHz bulat valid = %d (harus 147)", nv);
  // 4) clkCfgValid / sanitize: 0 = boot valid, 307 dari versi lama -> 0
  CHECK(clkCfgValid(0), "0 harus valid");
  CHECK(!clkCfgValid(307) && clkSanitizeCfg(307) == 0, "307 harus menjadi 0");
  CHECK(clkSanitizeCfg(240) == 240, "240 tetap");
  CHECK(!clkCfgValid(99) && !clkCfgValid(313) && !clkCfgValid(274), "di luar batas / tidak valid");
  // 5) Parse perintah CLK
  uint16_t o = 99;
  CHECK(clkParseToken("BOOT", BOOT, &o) && o == 0, "BOOT");
  CHECK(clkParseToken("307.2", BOOT, &o) && o == 0, "307.2 = clock boot -> 0");
  CHECK(clkParseToken("307.200", BOOT, &o) && o == 0, "307.200 = clock boot");
  CHECK(!clkParseToken("307", BOOT, &o), "307 bulat ditolak (tidak bisa dibuat PLL)");
  CHECK(clkParseToken("240", BOOT, &o) && o == 240, "240");
  CHECK(!clkParseToken("274", BOOT, &o), "274 ditolak");
  CHECK(!clkParseToken("240.5", BOOT, &o), "240.5 ditolak");
  CHECK(!clkParseToken("ABC", BOOT, &o) && !clkParseToken("", BOOT, &o), "sampah ditolak");
  CHECK(!clkParseToken("1e3", BOOT, &o), "notasi ilmiah ditolak");
  // saat boot di 240 MHz (Mode Aman / fallback), "240" setara clock boot -> 0
  CHECK(clkParseToken("240", 240000, &o) && o == 0, "boot 240: 240 -> 0");
  // 6) Pemilihan clock
  CHECK(clkSelectKhz(false, 96000, 200, 220, 240, BOOT) == BOOT, "Auto OFF -> clock boot (bug lama: tidak bisa kembali)");
  CHECK(clkSelectKhz(true, 44100, 0, 0, 0, BOOT) == BOOT, "default 0 -> clock boot di 44,1k");
  CHECK(clkSelectKhz(true, 96000, 0, 0, 0, BOOT) == BOOT, "default 0 -> clock boot di 96k");
  CHECK(clkSelectKhz(true, 44100, 200, 220, 240, BOOT) == 200000, "44,1k");
  CHECK(clkSelectKhz(true, 48000, 200, 220, 240, BOOT) == 220000, "48k");
  CHECK(clkSelectKhz(true, 88200, 200, 220, 240, BOOT) == 240000, "88,2k -> slot 96");
  CHECK(clkSelectKhz(true, 96000, 200, 220, 0, BOOT) == BOOT, "slot 0 -> boot");
  // 7) Tegangan inti
  CHECK(clkVregLevelForKhz(307200) == 2 && clkVregLevelForKhz(240000) == 1 && clkVregLevelForKhz(133000) == 0, "vreg");
  CHECK(clkVregLevelForKhz(250000) == 1 && clkVregLevelForKhz(250001) == 2 && clkVregLevelForKhz(200000) == 0, "batas vreg");
  REPORT("test_clock");
}
