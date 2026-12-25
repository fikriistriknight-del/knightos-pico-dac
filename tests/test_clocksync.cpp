// Tes v0.5.8: sinkronisasi konfigurasi clock (Core0->Core1), retry terbatas, gerbang stabilitas, kebijakan overclock.
// Murni (clock_sync.h); perilaku hardware disimulasikan dengan "Hw" palsu. TIDAK membuktikan apa pun tentang chip nyata.
#include "check.h"
#include "../src/clock_sync.h"
#include <atomic>
#include <thread>
#include <vector>
#include <stdlib.h>

struct Hw {                                   // clock palsu + perilaku set_sys_clock_khz yang bisa diatur
  uint32_t clk = 240000; int applyCalls = 0; int failMode = 0;   // 0 ok, 1 gagal (tak berubah), 2 true tapi tak berubah, 3 false tapi bergeser
  uint32_t lastReq = 0;
  bool apply(uint32_t k) {
    applyCalls++; lastReq = k;
    if (failMode == 1) return false;
    if (failMode == 2) return true;
    if (failMode == 3) { clk = 250000; return false; }
    clk = k; return true;
  }
};
#define STEP(s, want, allow, raise, gen, now, hw, mv) \
  clkSyncStep(s, want, allow, raise, BOOT, gen, now, [&](uint32_t k){ return hw.apply(k); }, [&](){ return hw.clk; }, &mv)

int main() {
  const uint32_t BOOT = 240000;

  // ===================== B. SINKRONISASI (item 1) =====================
  // B1: pack/unpack bolak-balik untuk semua nilai MHz valid + 0
  { int bad = 0;
    for (int m = 0; m <= 312; m++) { if (!clkCfgValid(m)) continue;
      for (int a = 0; a < 2; a++) {
        uint32_t p = clkPackCfg(a, m, 0, 0);   if (clkPackedAuto(p) != (bool)a || clkPacked441(p) != m || clkPacked48(p) != 0 || clkPacked96(p) != 0) bad++;
        p = clkPackCfg(a, 0, m, 0);            if (clkPacked441(p) != 0 || clkPacked48(p) != m || clkPacked96(p) != 0) bad++;
        p = clkPackCfg(a, 0, 0, m);            if (clkPacked441(p) != 0 || clkPacked48(p) != 0 || clkPacked96(p) != m) bad++;
      } }
    CHECK(bad == 0, "pack/unpack: %d selisih", bad); }
  // B2: nilai tidak valid disanitasi (307 dari v lama -> 0) dan tidak merusak field lain
  { uint32_t p = clkPackCfg(true, 307, 240, 999);
    CHECK(clkPacked441(p) == 0 && clkPacked48(p) == 240 && clkPacked96(p) == 0 && clkPackedAuto(p), "sanitasi saat pack"); }
  // B3: clkSelectKhzPacked == clkSelectKhz untuk 20000 konfigurasi acak x semua sample rate
  { srand(7); int bad = 0; const uint32_t srs[] = {44100, 48000, 88200, 96000, 32000};
    for (int i = 0; i < 20000; i++) {
      uint16_t c[3]; for (int k = 0; k < 3; k++) { c[k] = (uint16_t)(100 + rand() % 213); if (rand() % 4 == 0) c[k] = 0; }
      bool a = rand() & 1; uint32_t p = clkPackCfg(a, c[0], c[1], c[2]);
      for (uint32_t sr : srs) if (clkSelectKhzPacked(p, sr, BOOT) != clkSelectKhz(a, sr, clkSanitizeCfg(c[0]), clkSanitizeCfg(c[1]), clkSanitizeCfg(c[2]), BOOT)) bad++;
    }
    CHECK(bad == 0, "clkSelectKhzPacked tidak sama dengan clkSelectKhz: %d", bad); }
  // B4 (REPRODUKSI BUG LAMA, deterministik): v0.5.7 membaca 4 field terpisah di Core 1. Pengguna beralih dari
  // A = {Auto OFF, 44,1k=200} ke B = {Auto ON, 44,1k=180}. Bila Core 0 sudah menulis clkAuto tetapi belum c441,
  // Core 1 membaca {ON, 200} -> target 200 MHz: BUKAN milik A (clock boot) maupun B (180 MHz).
  { struct Old { bool a; uint16_t c441, c48, c96; };
    const Old A = {false, 200, 220, 240}, B = {true, 180, 220, 240}, mid = {B.a, A.c441, A.c48, A.c96};
    const uint32_t tA = clkSelectKhz(A.a, 44100, A.c441, A.c48, A.c96, BOOT);
    const uint32_t tB = clkSelectKhz(B.a, 44100, B.c441, B.c48, B.c96, BOOT);
    const uint32_t tM = clkSelectKhz(mid.a, 44100, mid.c441, mid.c48, mid.c96, BOOT);
    CHECK(tM != tA && tM != tB, "bug lama: setengah-tulis -> target %u bukan lama (%u) maupun baru (%u)", tM, tA, tB);
    // Word tunggal: hanya dua nilai yang mungkin ada; keduanya utuh.
    const uint32_t pA = clkPackCfg(A.a, A.c441, A.c48, A.c96), pB = clkPackCfg(B.a, B.c441, B.c48, B.c96);
    CHECK(clkSelectKhzPacked(pA, 44100, BOOT) == tA && clkSelectKhzPacked(pB, 44100, BOOT) == tB, "word tunggal selalu utuh");
    CHECK(pA != pB, "kedua konfigurasi berbeda sebagai word"); }
  // B5: tes thread nyata: penulis menukar dua konfigurasi utuh; pembaca TIDAK PERNAH melihat kombinasi lain
  { const uint32_t pA = clkPackCfg(true, 200, 220, 240), pB = clkPackCfg(true, 0, 0, 266);
    std::atomic<uint32_t> w{pA}; std::atomic<bool> stop{false}; std::atomic<long> torn{0}, reads{0};
    std::thread rd([&]{ while (!stop.load()) { uint32_t v = w.load(std::memory_order_relaxed); reads++; if (v != pA && v != pB) torn++; } });
    for (int i = 0; i < 2000000; i++) w.store((i & 1) ? pA : pB, std::memory_order_relaxed);
    stop = true; rd.join();
    CHECK(torn.load() == 0, "thread: %ld pembacaan robek dari %ld", torn.load(), reads.load()); }
  // B6: ukuran word cukup (nilai tertinggi 312 muat 9 bit; tidak menimpa bit lain)
  { uint32_t p = clkPackCfg(true, 312, 312, 312);
    CHECK(clkPacked441(p) == 312 && clkPacked48(p) == 312 && clkPacked96(p) == 312 && clkPackedAuto(p) && (p >> 28) == 0, "312 x3 muat tanpa tumpang tindih"); }

  // ===================== C. RETRY (item 2) =====================
  { // C1: sukses langsung -> applied berubah, moved true
    Hw hw; ClkSync s; bool mv; ClkResult r = STEP(s, 200000, true, true, 0, 0, hw, mv);
    CHECK(r == CLK_RES_CHANGED && s.applied == 200000 && mv && hw.clk == 200000 && hw.applyCalls == 1, "C1 sukses"); }
  { // C2: gagal -> applied TIDAK berubah; backoff menahan; lalu dicoba lagi dan sukses (v0.5.7 tidak pernah mencoba ulang)
    Hw hw; hw.failMode = 1; ClkSync s; bool mv;
    ClkResult r = STEP(s, 200000, true, true, 0, 1000, hw, mv);
    CHECK(r == CLK_RES_FAILED && s.applied == 240000 && !mv && s.failCount == 1, "C2 gagal: applied tetap 240000 (r=%d applied=%u)", r, s.applied);
    r = STEP(s, 200000, true, true, 0, 1100, hw, mv);                   // < backoff 250 ms
    CHECK(r == CLK_RES_HELD && hw.applyCalls == 1, "C2 backoff menahan (calls=%d)", hw.applyCalls);
    hw.failMode = 0;
    r = STEP(s, 200000, true, true, 0, 1300, hw, mv);                   // backoff lewat
    CHECK(r == CLK_RES_CHANGED && s.applied == 200000 && hw.applyCalls == 2 && mv, "C2 retry sukses (r=%d calls=%d)", r, hw.applyCalls); }
  { // C3: selalu gagal -> TEPAT CLK_MAX_ATTEMPTS percobaan, lalu menyerah; 100 000 tick berikutnya tidak mencoba lagi
    Hw hw; hw.failMode = 1; ClkSync s; bool mv; uint32_t now = 0; ClkResult last = CLK_RES_IDLE;
    for (int i = 0; i < 100000; i++) { now += 5; last = STEP(s, 200000, true, true, 0, now, hw, mv); }
    CHECK(hw.applyCalls == (int)CLK_MAX_ATTEMPTS && last == CLK_RES_GAVEUP && s.applied == 240000,
          "C3 retry terbatas: %d percobaan (maks %u), r=%d, applied=%u", hw.applyCalls, CLK_MAX_ATTEMPTS, last, s.applied); }
  { // C4: setelah menyerah, perubahan konfigurasi (gen) atau target baru membuka percobaan baru; target sama tanpa gen tidak
    Hw hw; hw.failMode = 1; ClkSync s; bool mv; uint32_t now = 0;
    for (int i = 0; i < 1000; i++) { now += 5; STEP(s, 200000, true, true, 0, now, hw, mv); }
    int c0 = hw.applyCalls; hw.failMode = 0;
    STEP(s, 200000, true, true, 0, now + 5, hw, mv);  CHECK(hw.applyCalls == c0, "C4 tanpa perubahan: tidak mencoba (calls=%d)", hw.applyCalls);
    ClkResult r = STEP(s, 200000, true, true, 1, now + 10, hw, mv);   // CLK RETRY / konfigurasi berubah
    CHECK(r == CLK_RES_CHANGED && s.applied == 200000, "C4 gen baru -> coba lagi dan sukses"); }
  { // C5: target berbeda memulai hitungan percobaan dari nol
    Hw hw; hw.failMode = 1; ClkSync s; bool mv; uint32_t now = 0;
    for (int i = 0; i < 1000; i++) { now += 5; STEP(s, 200000, true, true, 0, now, hw, mv); }
    int c0 = hw.applyCalls; STEP(s, 220000, true, true, 0, now + 5, hw, mv);
    CHECK(hw.applyCalls == c0 + 1 && s.failCount == 1, "C5 target baru: percobaan dihitung ulang"); }
  { // C6: apply() mengaku true tetapi clock tidak berubah -> BUKAN sukses, applied tidak diperbarui
    Hw hw; hw.failMode = 2; ClkSync s; bool mv; ClkResult r = STEP(s, 200000, true, true, 0, 0, hw, mv);
    CHECK(r == CLK_RES_FAILED && s.applied == 240000 && !mv, "C6 true-palsu tidak dianggap sukses"); }
  { // C7: apply() gagal tetapi clock bergeser (mis. 250000) -> applied mencerminkan hardware, moved=true agar I2S dihitung ulang
    Hw hw; hw.failMode = 3; ClkSync s; bool mv; ClkResult r = STEP(s, 200000, true, true, 0, 0, hw, mv);
    CHECK(r == CLK_RES_FAILED && s.applied == 250000 && mv, "C7 bergeser sebagian: applied=%u mv=%d", s.applied, mv); }
  { // C8: target tidak valid PLL -> menyerah tanpa memanggil apply sama sekali
    Hw hw; ClkSync s; bool mv; ClkResult r = STEP(s, 274000, true, true, 0, 0, hw, mv);
    CHECK(r == CLK_RES_GAVEUP && hw.applyCalls == 0 && s.applied == 240000, "C8 PLL tak valid"); }
  { // C9: allowNow=false (stream berjalan) -> tidak menyentuh clock
    Hw hw; ClkSync s; bool mv; ClkResult r = STEP(s, 200000, false, true, 0, 0, hw, mv);
    CHECK(r == CLK_RES_HELD && hw.applyCalls == 0 && s.applied == 240000, "C9 ditahan saat stream"); }
  { // C10: sudah di target -> IDLE tanpa apply; status gagal dibersihkan
    Hw hw; hw.clk = 200000; ClkSync s; s.applied = 200000; s.failTarget = 123; s.failCount = 2; bool mv;
    ClkResult r = STEP(s, 200000, true, true, 0, 0, hw, mv);
    CHECK(r == CLK_RES_IDLE && hw.applyCalls == 0 && s.failCount == 0 && s.failTarget == 0, "C10 idle"); }
  { // C11: target & aktual tidak tertukar: gagal -> aktual lama, target tetap yang dikejar (dipisah oleh pemanggil)
    Hw hw; hw.failMode = 1; ClkSync s; bool mv; STEP(s, 200000, true, true, 0, 0, hw, mv);
    CHECK(s.applied == hw.clk && s.applied != 200000, "C11 applied = hardware, bukan target"); }

  // ===================== D. GERBANG STABILITAS & OVERCLOCK (item 3) =====================
  { // D1: tabel kebenaran gerbang
    CHECK(clkRaiseAllowed(false, true, 20000), "stabil -> boleh");
    CHECK(!clkRaiseAllowed(true, true, 20000), "Mode Aman -> tidak");
    CHECK(!clkRaiseAllowed(false, false, 20000), "riwayat watchdog -> tidak");
    CHECK(!clkRaiseAllowed(false, true, CLK_RAISE_MIN_UPTIME_MS - 1), "uptime belum cukup -> tidak");
    CHECK(clkRaiseAllowed(false, true, CLK_RAISE_MIN_UPTIME_MS), "uptime tepat batas -> boleh"); }
  { // D2: naik di atas clock boot ditolak bila gerbang tertutup; turun & kembali ke boot tetap boleh
    Hw hw; ClkSync s; bool mv; ClkResult r = STEP(s, 266000, true, false, 0, 0, hw, mv);
    CHECK(r == CLK_RES_HELD && hw.applyCalls == 0 && s.applied == 240000, "D2 naik di atas boot ditahan (r=%d)", r);
    r = STEP(s, 200000, true, false, 0, 0, hw, mv);
    CHECK(r == CLK_RES_CHANGED && s.applied == 200000, "D2 turun tetap boleh saat gerbang tertutup");
    r = STEP(s, 240000, true, false, 0, 0, hw, mv);
    CHECK(r == CLK_RES_CHANGED && s.applied == 240000, "D2 kembali ke clock boot boleh");
    r = STEP(s, 266000, true, true, 0, 0, hw, mv);
    CHECK(r == CLK_RES_CHANGED && s.applied == 266000, "D2 gerbang terbuka -> naik"); }
  { // D3: Mode Aman/riwayat WDT yang muncul SETELAH clock naik menarik clock turun ke clock boot
    Hw hw; hw.clk = 266000; ClkSync s; s.applied = 266000; bool mv;
    ClkResult r = STEP(s, 266000, true, false, 0, 0, hw, mv);
    CHECK(r == CLK_RES_CHANGED && hw.lastReq == 240000 && s.applied == 240000, "D3 ditarik ke clock boot (req=%u)", hw.lastReq); }
  { // D4: gerbang tertutup & sudah di clock boot -> HELD (agar status jujur: 'ditahan'), tidak memanggil apply
    Hw hw; ClkSync s; bool mv; ClkResult r = STEP(s, 307200, true, false, 0, 0, hw, mv);
    CHECK(r == CLK_RES_HELD && hw.applyCalls == 0, "D4 ditahan jujur"); }

  { // D5: keputusan overclock
    const uint32_t T = 307200;
    CHECK(ocDecide(T, 0, 0) == OC_DEC_NO_OPTIN, "DEFAULT (opt-in 0) = TIDAK overclock");
    CHECK(ocDecide(T, BOOTMODE_OC_OPTIN, 0) == OC_DEC_YES, "opt-in, bersih, bukan aman = YA");
    CHECK(ocDecide(T, BOOTMODE_OC_OPTIN | BOOTMODE_SAFE, 0) == OC_DEC_NO_SAFE, "Mode Aman SELALU menang atas opt-in");
    CHECK(ocDecide(T, BOOTMODE_SAFE, 0) == OC_DEC_NO_SAFE, "Mode Aman");
    CHECK(ocDecide(0, BOOTMODE_OC_OPTIN, 0) == OC_DEC_NO_BUILD, "build tanpa overclock");
    CHECK(ocDecide(0, BOOTMODE_SAFE, 0) == OC_DEC_NO_SAFE, "aman tetap menang walau build 0");
    CHECK(ocDecide(T, BOOTMODE_OC_OPTIN, 1) == OC_DEC_NO_WDT, "SATU reset watchdog sudah membatalkan (v0.5.7: baru >=2)");
    CHECK(ocDecide(T, BOOTMODE_OC_OPTIN, 5) == OC_DEC_NO_WDT, "banyak reset");
    CHECK(ocDecide(307000, BOOTMODE_OC_OPTIN, 0) == OC_DEC_NO_PLL, "target tak valid PLL");
    CHECK(knightPllValidKhz(307200) && knightPllValidKhz(240000), "240 & 307,2 MHz dapat dihasilkan PLL (bukan bukti stabil)"); }
  { // D6: kompatibilitas nilai tersimpan
    CHECK(bootModeSanitize(0) == 0 && bootModeSanitize(1) == 1 && bootModeSanitize(2) == 2 && bootModeSanitize(3) == 3 && bootModeSanitize(0xFF) == 3, "sanitize");
    CHECK(bootModeIsSafe(1) && !bootModeIsSafe(2) && bootModeOcOptIn(2) && !bootModeOcOptIn(1), "bit");
    // firmware lama (`safeMode ? 1 : 0`) menganggap nilai 2/3 = aman -> turun versi tidak pernah mengaktifkan OC
    for (int v = 2; v <= 3; v++) CHECK((v ? 1 : 0) == 1, "turun versi aman");
    // migrasi: image v6 lama berisi 0/1 -> opt-in OFF
    CHECK(!bootModeOcOptIn(bootModeSanitize(0)) && !bootModeOcOptIn(bootModeSanitize(1)), "image lama: opt-in OFF"); }
  { // D7: latch
    CHECK(ocShouldLatchOff(true, true), "WDT saat OC -> cabut");
    CHECK(!ocShouldLatchOff(true, false) && !ocShouldLatchOff(false, true) && !ocShouldLatchOff(false, false), "selain itu tidak");
  }
  { // D8: SKENARIO SIKLUS HANG. Persisten (Flash): bootMode. Transien: wdtCount (hilang bila stabil 3 menit), prevOc.
    // Kebijakan LAMA v0.5.7: OC bila wdtCount<2 && !safe (tanpa opt-in, tanpa latch). Kebijakan BARU: ocDecide + latch.
    uint8_t bootMode = BOOTMODE_OC_OPTIN;          // pengguna menyetujui
    auto oldPolicy = [](uint32_t wdt, uint8_t bm){ return wdt < 2 && !bootModeIsSafe(bm); };
    int ocBootsNew = 0, ocBootsOld = 0;
    // boot 1: power-on, OC dijalankan lalu hang -> WDT
    uint32_t wdt = 0; bool prevOc = false, byWdt = false;
    for (int cycle = 0; cycle < 6; cycle++) {
      // --- boot ---
      bool latch = ocShouldLatchOff(byWdt, prevOc) && bootModeOcOptIn(bootMode);
      if (latch) bootMode &= ~BOOTMODE_OC_OPTIN;
      uint8_t d = latch ? (uint8_t)OC_DEC_NO_LATCHED : ocDecide(307200, bootMode, wdt);
      bool ocNew = (d == OC_DEC_YES); if (ocNew) ocBootsNew++;
      if (oldPolicy(wdt, bootMode | 0)) ocBootsOld++;   // kebijakan lama memandang bootMode apa adanya
      // --- jalan: bila OC, hang -> reset watchdog (boot berikutnya: byWdt, wdt+1, prevOc=ocNew) ---
      // hang HANYA terjadi saat overclock (model: 307,2 MHz tidak stabil di chip ini)
      if (ocNew) { byWdt = true; wdt = wdt + 1; prevOc = true; continue; }
      // tidak OC: stabil > 3 menit; riwayat dihapus; lalu pengguna cabut-colok (power cycle)
      byWdt = false; wdt = 0; prevOc = false;
    }
    CHECK(ocBootsNew == 1, "kebijakan baru: OC dicoba TEPAT 1x lalu dicabut (%d)", ocBootsNew);
    CHECK(!bootModeOcOptIn(bootMode), "persetujuan OC dicabut otomatis");
    // Kebijakan lama pada urutan yang sama (OC sebagai default): hang -> 240 stabil 3 mnt -> riwayat dihapus -> OC lagi...
    uint32_t w2 = 0; int oldOc = 0; bool prev2 = false;
    for (int cycle = 0; cycle < 6; cycle++) {
      bool oc = oldPolicy(w2, 0);
      if (oc) { oldOc++; w2++; continue; }      // hang -> WDT
      w2 = 0;                                    // di 240 stabil 3 mnt -> riwayat dihapus
    }
    (void)prev2;
    CHECK(oldOc >= 3, "bug lama: OC terus diulang tiap siklus (%d dari 6 boot)", oldOc); }

  { // D9: tegangan: monotonik terhadap clock (dasar logika 'raise-only') + batas resmi 200 MHz => >= level 0 (1,15 V)
    int bad = 0; uint8_t prev = 0;
    for (uint32_t k = 100000; k <= 312000; k += 1000) { uint8_t l = clkVregLevelForKhz(k); if (l < prev) bad++; prev = l; }
    CHECK(bad == 0, "vreg level non-turun terhadap clock");
    CHECK(clkVregLevelForKhz(200000) == 0 && clkVregLevelForKhz(200001) == 1, "<=200 MHz (batas resmi) = 1,15 V; di atasnya naik");
    CHECK(clkVregLevelForKhz(240000) == 1 && clkVregLevelForKhz(307200) == 2, "240 MHz -> 1,20 V; 307,2 MHz -> 1,25 V"); }

  REPORT("test_clocksync");
}
