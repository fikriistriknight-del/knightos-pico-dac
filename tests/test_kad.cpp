#include <cstdio>
#include "kad_logic.h"
#include "check.h"
static KadIn ok() { return {0.1f, 0.1f, 200, 200, 2048, 2048, 0.1f, 0.1f, 300, 300, 0}; }
static void run(KadState& s, KadIn in, uint32_t& t, uint32_t ms) { for (uint32_t e = 0; e < ms; e += 50) s.step(t += 50, in); }
int main() {
  KadState s; uint32_t t = 0; KadIn in = ok();
  s.on = true; run(s, in, t, 5000); CHECK(s.hw && !s.fault && s.gainQ16() == 65536, "kad");
  in.meanL = 100; in.rxL = 0; run(s, in, t, 5000); CHECK(!s.hw && !s.fault, "kad");          // ADC mengambang: diam
  in = ok(); in.rxL = 2; run(s, in, t, 2000); CHECK(s.fault & KAD_SILENT, "kad"); CHECK(s.stage == 0, "kad");
  s.rules = KAD_ALL & ~KAD_SILENT; run(s, in, t, 2000); CHECK(!(s.fault & KAD_SILENT), "kad"); s.rules = KAD_ALL;
  in = ok(); in.flatL = 0.6f; run(s, in, t, 500); CHECK((s.fault & KAD_CLIP) && s.stage == 1, "kad");
  run(s, in, t, 4000); CHECK(s.stage == 3, "kad");
  run(s, ok(), t, 4000); CHECK(s.stage == 3, "kad");                                          // pulih pelan
  run(s, ok(), t, 30000); CHECK(s.stage == 0, "kad");
  in = ok(); in.rail = 100; s.step(t += 50, in); CHECK(s.stage == 3, "kad");                   // tegangan berlebih: langsung
  s.reset(); in = ok(); in.rxR = 60; run(s, in, t, 3500); CHECK(s.fault & KAD_BAL, "kad");
  s.reset(); in = ok(); in.txR = 0.0001f; in.rxL = 3; in.rxR = 200; run(s, in, t, 3500); CHECK(s.fault & KAD_SWAP, "kad");
  s.reset(); in = ok(); in.txL = in.txR = 0; run(s, in, t, 2500); CHECK(s.fault & KAD_NOISE, "kad");
  s.on = false; s.step(t += 50, in); CHECK(!s.fault && !s.stage && s.gainQ16() == 65536, "kad");
  // pembatas kencang: simulasi loop, level ADC ikut turun bersama gain
  KadState l; l.on = true; l.limitMv = 400; t = 0;
  auto loop = [&](float raw, float tx, uint32_t ms) {
    for (uint32_t e = 0; e < ms; e += 50) { KadIn a = ok(); a.rxL = a.rxR = raw * l.gainQ16() / 65536.0f; a.txL = a.txR = tx; l.step(t += 50, a); }
  };
  const float K = 3300.0f / 4095.0f * 1.94f;
  loop(200, 0.1f, 5000); CHECK(!l.trim, "di bawah batas");                       // ~313 mV
  loop(512, 0.1f, 15000); CHECK(l.trim >= 6 && l.trim <= 8, "turun ~6 dB lebih");  // ~800 mV
  CHECK(512 * K * l.gainQ16() / 65536.0f <= 400, "keluaran di bawah batas");
  const uint8_t held = l.trim; loop(512, 0.1f, 20000); CHECK(l.trim == held, "tidak naik-turun");
  loop(0, 0, 10000); CHECK(l.trim == held, "hening: ditahan");
  loop(200, 0.1f, 40000); CHECK(!l.trim && l.gainQ16() == 65536, "pulih");
  l.limitMv = 0; loop(900, 0.1f, 3000); CHECK(!l.trim, "mati");
  REPORT("test_kad");
}
