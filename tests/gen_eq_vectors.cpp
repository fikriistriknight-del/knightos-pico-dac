// Menghasilkan respons frekuensi NYATA filter EQ firmware (koefisien Q28 hasil calcPeakingCoefs, dievaluasi presisi ganda)
// untuk tes interop JS: tests/test_iem_profile.js membandingkan dengan model eqResponseDb() di iem_profile.js.
#include <stdio.h>
#include <math.h>
#include "check.h"
#include "../src/config.h"
#include "../src/dsp_audio.h"
Diag g_diag; SharedAudioState g_shared; SystemConfig g_sysCfg; DapConfig g_activeDap; PresetSlot g_presets[5];
DspPreparedParams g_dspStagingCopy; uint16_t g_bootMhz = 240; uint32_t g_bootKhz = 240000;
static double respDb(const BiquadCoefsQ28& c, double f, double sr) {
  if (!c.active) return 0.0;
  const double k = 1.0 / (double)BIQUAD_COEF_ONE, w = 2.0 * M_PI * f / sr;
  const double b0 = c.b0 * k, b1 = c.b1 * k, b2 = c.b2 * k, a1 = c.a1 * k, a2 = c.a2 * k;
  const double nr = b0 + b1 * cos(w) + b2 * cos(2 * w), ni = -(b1 * sin(w) + b2 * sin(2 * w));
  const double dr = 1 + a1 * cos(w) + a2 * cos(2 * w), di = -(a1 * sin(w) + a2 * sin(2 * w));
  return 10.0 * log10((nr * nr + ni * ni) / (dr * dr + di * di));
}
int main() {
  const int sets[][10] = {{30,30,30,30,30,30,30,30,30,30},{-30,-30,-30,-30,-30,-30,-30,-30,-30,-30},{20,10,-10,0,5,-15,0,10,-5,0},{-12,25,-30,17,0,3,-22,30,-8,14},{120,-120,0,0,0,0,0,0,-120,120}};
  const double sr[] = {44100, 48000, 96000};
  const double fs[] = {25, 31, 50, 62, 100, 125, 200, 250, 400, 500, 800, 1000, 1500, 2000, 3000, 4000, 6000, 8000, 12000, 16000, 20000};
  for (double s : sr) for (auto& g : sets) {
    printf("R %d", (int)s); for (int i = 0; i < 10; i++) printf(" %d", g[i]);
    for (double f : fs) {
      double t = 0; for (int i = 0; i < 10; i++) { BiquadCoefsQ28 c = calcPeakingCoefs((double)EQ_FREQS[i], s, 1.414, g[i] / 10.0); t += respDb(c, f, s); }
      printf(" %.1f:%.5f", f, t);
    }
    printf("\n");
  }
  return 0;
}
