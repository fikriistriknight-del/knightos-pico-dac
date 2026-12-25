// tests/test_edge_legacy_model.cpp
// MODEL (bukan firmware yang dikompilasi): transkripsi aritmetika perilaku tepi stream v0.7.1-dev dari
// src/KnightDAC.ino (idleFrame: baris ~265-270; ramp anti-pop: ~473-480; Bit-Perfect: s_ramp = 256).
// DSP dimodelkan sebagai identitas (sampel 24-bit << 8) ditambah Soft Fade-in DSP bila diminta (fadeGainQ16 naik linear
// dari 0 selama softFadeMs; bawaan 40 ms, aktif; hanya jalur non-Bit-Perfect). Yang diukur hanya BENTUK gelombang di sekitar edge:
//   langkah  = |y[n] - y[n-1]|                     (lompatan nilai)
//   lengkung = |y[n+1] - 2 y[n] + y[n-1]|           (perubahan kemiringan; "patahan" = sumber klik)
// masing-masing dibagi nilai maksimum yang dimiliki sinyal itu sendiri pada keadaan mantap.
// Tes ini MENCATAT perilaku saat ini agar hipotesis H2/H3 dapat dinilai dengan angka; ia BUKAN bukti bahwa klik
// terdengar atau hilang. Setelah perbaikan edge diterapkan, tes ini diganti oleh tes tepi baru (langkah 5).
#include "check.h"
#include <stdint.h>
#include <math.h>
#include <vector>
#include <algorithm>

struct LegacyOut {
  int32_t  out = 0;
  uint16_t ramp = 0, gap = 0;
  // idleFrame()
  int32_t idle() { if (gap < 32U) gap++; else ramp = 0; out = out - out / 256; return out; }
  // frame hasil pop (DSP identitas); bp = Bit-Perfect
  int32_t fadeG = 0, fadeStep = 0;                 // Q16; fadeStep = 0 -> tanpa soft fade
  int32_t play(int32_t in24, bool bp) {
    gap = 0;
    int32_t o = (int32_t)((uint32_t)in24 << 8);
    if (!bp && fadeStep) { fadeG += fadeStep; if (fadeG > 65536) fadeG = 65536; o = (int32_t)(((int64_t)o * fadeG) >> 16); }
    if (bp) ramp = 256;
    else if (ramp < 256U) { o = out + (int32_t)((((int64_t)o - out) * ramp) >> 8); ramp++; }
    out = o; return o;
  }
};

static const double PI_ = 3.14159265358979323846;
static int32_t smp(double amp, double f, double sr, double n, double ph) {
  return (int32_t)lround(amp * 8388608.0 * sin(2.0 * PI_ * f * n / sr + ph));
}

struct Ratios { double step, curv; };

static void ownMax(double amp, double f, double sr, double ph, double* s, double* c) {
  double ms = 0, mc = 0;
  for (int n = 2; n < 4000; n++) {
    const double a = (double)smp(amp, f, sr, n, ph) * 256, b = (double)smp(amp, f, sr, n - 1, ph) * 256, d = (double)smp(amp, f, sr, n - 2, ph) * 256;
    ms = std::max(ms, fabs(a - b)); mc = std::max(mc, fabs(a - 2 * b + d));
  }
  *s = ms; *c = mc;
}

static Ratios edgeRatios(const std::vector<double>& y, int lo, int hi, double ownS, double ownC) {
  double ms = 0, mc = 0;
  for (int n = lo + 1; n < hi; n++) ms = std::max(ms, fabs(y[n] - y[n - 1]));
  for (int n = lo + 1; n < hi - 1; n++) mc = std::max(mc, fabs(y[n + 1] - 2 * y[n] + y[n - 1]));
  return { ms / ownS, mc / ownC };
}

// STOP: musik dimainkan lalu streamActive turun pada frame ke-cut; sesudahnya hanya idleFrame().
static Ratios stopRatios(double amp, double f, double sr, double ph, int cut, bool bp, double ownS, double ownC) {
  LegacyOut L; std::vector<double> y;
  for (int n = 0; n < cut; n++) { y.push_back((double)L.play(smp(amp, f, sr, n, ph), bp)); }
  for (int n = 0; n < 2000; n++) y.push_back((double)L.idle());
  return edgeRatios(y, cut - 6, cut + 60, ownS, ownC);
}

// START: layar/idle lama (keluaran meluruh ~0, ramp = 0), lalu musik mulai di fase ph (mis. lanjut dari jeda).
static Ratios startRatios(double amp, double f, double sr, double ph, bool bp, double fadeMs, double ownS, double ownC) {
  LegacyOut L; std::vector<double> y;
  L.out = 0;
  if (fadeMs > 0) L.fadeStep = (int32_t)(65536.0 / (fadeMs * sr / 1000.0));
  for (int n = 0; n < 2100; n++) y.push_back((double)L.idle());        // prime ~2048 frame sambil idleFrame
  const int s0 = (int)y.size();
  for (int n = 0; n < 4000; n++) y.push_back((double)L.play(smp(amp, f, sr, n, ph), bp));
  return edgeRatios(y, s0 - 6, s0 + 3600, ownS, ownC);
}

int main() {
  const double rates[] = {44100.0, 48000.0, 96000.0};
  const double amps[]  = {0.9, 0.05, 1e-4};             // ~ -1, -26, -80 dBFS
  const double freqs[] = {100.0, 1000.0};
  double worstStopCurv[2] = {0, 0}, worstStopStep = 0;
  double worstBpStep = 0, worstNoFadeStep = 0, worstFadeStep = 0;
  for (double sr : rates) for (double amp : amps) for (int fi = 0; fi < 2; fi++) {
    const double f = freqs[fi];
    for (int k = 0; k < 64; k++) {
      const double ph = 2.0 * PI_ * k / 64.0;
      double ownS, ownC; ownMax(amp, f, sr, ph, &ownS, &ownC);
      for (int bp = 0; bp < 2; bp++) {
        const Ratios st = stopRatios(amp, f, sr, ph, 1500 + k, bp != 0, ownS, ownC);
        worstStopStep = std::max(worstStopStep, st.step);
        if (amp > 1e-3) worstStopCurv[fi] = std::max(worstStopCurv[fi], st.curv);   // pada -80 dBFS kuantisasi 24-bit mendominasi
      }
      if (amp > 1e-3) {   // START (pada -80 dBFS langkah sinyal ~ kuantisasi 24-bit: rasio tidak bermakna)
        worstBpStep     = std::max(worstBpStep,     startRatios(amp, f, sr, ph, true,  0.0,  ownS, ownC).step);
        worstNoFadeStep = std::max(worstNoFadeStep, startRatios(amp, f, sr, ph, false, 0.0,  ownS, ownC).step);
        worstFadeStep   = std::max(worstFadeStep,   startRatios(amp, f, sr, ph, false, 40.0, ownS, ownC).step);
      }
    }
  }
  printf("  [model] STOP  : langkah terburuk = %.2fx langkah sinyal; lengkung terburuk 100 Hz = %.1fx, 1 kHz = %.1fx lengkung sinyal\n",
         worstStopStep, worstStopCurv[0], worstStopCurv[1]);
  printf("  [model] START : langkah terburuk Bit-Perfect = %.1fx; non-BP tanpa soft fade = %.1fx; non-BP soft fade 40 ms = %.2fx langkah sinyal\n",
         worstBpStep, worstNoFadeStep, worstFadeStep);

  // Fakta aritmetika yang dicatat (bukan klaim audibilitas):
  CHECK(worstStopStep <= 1.05, "STOP: tidak ada lompatan NILAI (peluruhan dimulai dari nilai terakhir): %.3f", worstStopStep);
  CHECK(worstStopCurv[0] >= 20.0, "STOP: patahan kemiringan >= 20x lengkung sinyal pada 100 Hz: %.1f", worstStopCurv[0]);
  CHECK(worstStopCurv[1] >= 3.0, "STOP: patahan kemiringan >= 3x lengkung sinyal pada 1 kHz: %.1f", worstStopCurv[1]);
  CHECK(worstBpStep >= 3.0, "START Bit-Perfect: lompatan ke sampel pertama >= 3x langkah sinyal: %.1f", worstBpStep);
  CHECK(worstNoFadeStep >= 3.0, "START non-BP tanpa soft fade: ramp rekursif sangat singkat, langkah >= 3x: %.1f", worstNoFadeStep);
  CHECK(worstFadeStep <= 1.05, "START non-BP dengan soft fade 40 ms: mulus, langkah <= 1,05x: %.3f", worstFadeStep);
  REPORT("test_edge_legacy_model");
}
