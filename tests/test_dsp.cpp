// Tes DSP di host (item 4/7): mul32, akurasi EQ, limiter, crossfeed DC, bit-perfect.
// Memakai dsp_audio.h ASLI dengan stub Arduino.h.
#include "check.h"
#include "../src/config.h"
#include "../src/dsp_audio.h"
#include <random>

Diag g_diag; SharedAudioState g_shared; SystemConfig g_sysCfg; DapConfig g_activeDap; PresetSlot g_presets[5];
DspPreparedParams g_dspStagingCopy; uint16_t g_bootMhz = 240; uint32_t g_bootKhz = 240000;

static DspEngine* makeEngine(const DapConfig& cfg, uint32_t sr) {
  g_shared.cfgSeq.store(0);
  publishDapConfigToCore1(cfg, sr);          // menulis g_dspStagingCopy + menaikkan cfgSeq
  DspEngine* e = new DspEngine(); e->init(sr); e->syncParameters(sr); return e;
}
static DapConfig allOff() {
  DapConfig c = makeBaseDapConfig();
  c.limiterEnabled = false; c.softFadeEnabled = false; c.eqEnabled = false;
  c.crossfeedEnabled = false; c.balanceEnabled = false; c.preampEnabled = false; c.nightEnabled = false;
  return c;
}

int main() {
  // ---- mul32 vs aritmetika 64-bit ----
  std::mt19937 rng(12345); long diff = 0;
  for (int i = 0; i < 2000000; i++) { int32_t a = (int32_t)rng(), b = (int32_t)rng(); if (mul32(a, b) != (int64_t)a * b) diff++; }
  const int32_t edge[] = {0, 1, -1, 2147483647, (int32_t)0x80000000, 65535, -65536, 65536, 32768, -32768};
  for (int32_t a : edge) for (int32_t b : edge) if (mul32(a, b) != (int64_t)a * b) diff++;
  CHECK(diff == 0, "mul32 selisih = %ld dari 2 juta uji acak + tepi", diff);

  // ---- Akurasi EQ: gain terukur di frekuensi tengah vs gain yang diminta (< 0,05 dB) ----
  const uint32_t srs[] = {44100, 48000, 96000};
  const double gains[] = {12, 6, 3, -3, -6, -12};
  double worst = 0;
  for (uint32_t sr : srs) for (int b = 0; b < EQ_BAND_COUNT; b++) {
    const double f = EQ_FREQS[b]; if (f >= sr * 0.45) continue;
    for (double g : gains) {
      BiquadCoefsQ28 c = calcPeakingCoefs(f, sr, 1.414, g);
      BiquadFilter bq; bq.c = c;
      const int N = (int)(sr * 1.5); double amp = 1 << 22, sumIn = 0, sumOut = 0;
      for (int n = 0; n < N; n++) {
        int32_t x = (int32_t)llround(amp * sin(2 * M_PI * f * n / sr));
        int32_t y = bq.process(x, 0);
        if (n > N / 2) { sumIn += (double)x * x; sumOut += (double)y * y; }
      }
      const double meas = 10 * log10(sumOut / sumIn);   // dB (daya)
      const double err = fabs(meas - g); if (err > worst) worst = err;
      // v0.5.8: tanpa pengecualian. Penyebab selisih 0,125 dB di 31 Hz @96 kHz ditemukan = pembulatan floor
      // (bias -0,5 LSB diperkuat 1/w0^2 oleh kutub); sudah diperbaiki dengan pembulatan ke terdekat.
      CHECK(err < 0.05, "EQ band %d (%.0f Hz) @%u gain %+.0f dB: terukur %+.3f dB", b, f, sr, g, meas);
    }
  }
  printf("  selisih gain EQ terburuk = %.4f dB\n", worst);

  // ---- v0.5.8 (EQ presisi): (a) koefisien Q28 sendiri akurat; (b) tidak ada offset DC dari pembulatan ----
  {
    double worstCoef = 0, worstDc = 0;
    for (uint32_t sr : srs) for (int b = 0; b < EQ_BAND_COUNT; b++) {
      const double f = EQ_FREQS[b]; if (f >= sr * 0.45) continue;
      for (double g : gains) {
        // (a) respons analitik dari koefisien Q28 yang sudah dikuantisasi, pada frekuensi tengah
        BiquadCoefsQ28 c = calcPeakingCoefs(f, sr, 1.414, g);
        const double S = (double)BIQUAD_COEF_ONE, w = 2 * M_PI * f / sr;
        const double c1 = cos(w), s1 = sin(w), c2 = cos(2 * w), s2 = sin(2 * w);
        const double nr = c.b0 / S + c.b1 / S * c1 + c.b2 / S * c2, ni = -(c.b1 / S * s1 + c.b2 / S * s2);
        const double dr = 1.0 + c.a1 / S * c1 + c.a2 / S * c2,      di = -(c.a1 / S * s1 + c.a2 / S * s2);
        const double magDb = 10 * log10((nr * nr + ni * ni) / (dr * dr + di * di));
        if (fabs(magDb - g) > worstCoef) worstCoef = fabs(magDb - g);
        // (b) offset DC: rata-rata keluaran atas jumlah siklus bulat (sinyal 1 s, f*1 s siklus bila f bilangan bulat)
        BiquadFilter bq; bq.c = c; double mean = 0; const int N = (int)(sr * 3);
        for (int n = 0; n < N; n++) {
          int32_t x = (int32_t)llround((1 << 22) * sin(2 * M_PI * f * n / sr));
          int32_t y = bq.process(x, 0); if (n >= (int)(sr * 2)) mean += y;
        }
        mean /= sr; if (fabs(mean) > worstDc) worstDc = fabs(mean);
      }
    }
    printf("  EQ: galat koefisien Q28 terburuk = %.5f dB; offset DC terburuk = %.1f LSB (Q27)\n", worstCoef, worstDc);
    CHECK(worstCoef < 0.001, "koefisien Q28 harus akurat < 0,001 dB (terukur %.5f)", worstCoef);
    CHECK(worstDc < 200.0, "offset DC keluaran biquad harus < 200 LSB Q27 (terukur %.1f; sebelum perbaikan ~121000 @96k)", worstDc);
    // regresi spesifik: kasus yang dulu gagal (31 Hz @96 kHz -12 dB) kini < 0,05 dB
    BiquadCoefsQ28 c = calcPeakingCoefs(31.0, 96000, 1.414, -12.0); BiquadFilter bq; bq.c = c;
    const int N = 96000 * 3; double si = 0, so = 0;
    for (int n = 0; n < N; n++) { int32_t x = (int32_t)llround((1 << 22) * sin(2 * M_PI * 31.0 * n / 96000.0)); int32_t y = bq.process(x, 0);
      if (n >= 96000 * 2) { si += (double)x * x; so += (double)y * y; } }
    const double e = fabs(10 * log10(so / si) + 12.0);
    CHECK(e < 0.05, "regresi: 31 Hz @96 kHz -12 dB, jendela siklus bulat: galat %.4f dB (dulu 0,138)", e);
  }

  // ---- Mode semua-OFF identik (bit-perfect): keluaran = masukan * 256 (24 -> 32 bit) ----
  {
    DapConfig c = allOff(); c.bitPerfectBypass = true;
    DspEngine* e = makeEngine(c, 48000);
    long bad = 0;
    for (int i = 0; i < 200000; i++) {
      int32_t l = (int32_t)(rng() & 0xFFFFFF) - 0x800000, r = (int32_t)(rng() & 0xFFFFFF) - 0x800000;
      int32_t ol, orr; e->processFrame(l, r, true, ol, orr);
      if (ol != (int32_t)((int64_t)l * 256) || orr != (int32_t)((int64_t)r * 256)) bad++;
    }
    CHECK(bad == 0, "bit-perfect: %ld frame tidak identik (keluaran harus = masukan*256)", bad);
    delete e;
    // DSP "datar" (semua fitur OFF, tanpa bit-perfect) juga harus identik
    DapConfig f = allOff(); e = makeEngine(f, 48000); bad = 0;
    for (int i = 0; i < 200000; i++) {
      int32_t l = (int32_t)(rng() & 0xFFFFFF) - 0x800000, r = (int32_t)(rng() & 0xFFFFFF) - 0x800000;
      int32_t ol, orr; e->processFrame(l, r, true, ol, orr);
      if (ol != (int32_t)((int64_t)l * 256) || orr != (int32_t)((int64_t)r * 256)) bad++;
    }
    CHECK(bad == 0, "DSP datar: %ld frame tidak identik", bad);
    delete e;
  }

  // ---- Limiter: HARD tidak melewati threshold; SOFT = karakterisasi (dinamai di UI/HELP) ----
  for (int mode = LIM_MODE_SOFT; mode <= LIM_MODE_HARD; mode++) {
    DapConfig c = allOff(); c.limiterEnabled = true; c.limiterMode = (uint8_t)mode; c.limiterThresh01dB = -60;  // -6 dB
    DspEngine* e = makeEngine(c, 48000);
    const double thr = pow(10.0, -6.0 / 20.0) * 2147483648.0;   // -6 dBFS pada skala 32-bit
    double peak = 0;
    for (int n = 0; n < 48000 * 3; n++) {
      int32_t x = (int32_t)llround(8388000.0 * sin(2 * M_PI * 1000.0 * n / 48000.0));   // ~0 dBFS
      int32_t ol, orr; e->processFrame(x, x, true, ol, orr);
      if (n > 4800) { double a = fabs((double)ol); if (a > peak) peak = a; }
    }
    const double peakDb = 20 * log10(peak / 2147483648.0);
    if (mode == LIM_MODE_HARD) {
      CHECK(peak <= thr * 1.002, "limiter HARD: puncak %.3f dBFS harus <= -6.0 dBFS", peakDb);
    } else {
      printf("  limiter SOFT (threshold -6 dB): puncak terukur %.3f dBFS (karakterisasi; SOFT = penghalus menuju 0 dBFS)\n", peakDb);
      CHECK(peakDb < 0.0, "limiter SOFT tetap di bawah 0 dBFS");
    }
    delete e;
  }

  // ---- Crossfeed: gain DC = 1 (unity) ----
  {
    DapConfig c = allOff(); c.crossfeedEnabled = true; c.crossfeedLevelPct = 35;
    DspEngine* e = makeEngine(c, 48000);
    int32_t ol = 0, orr = 0; const int32_t dc = 4000000;     // DC kiri saja
    for (int n = 0; n < 48000 * 2; n++) e->processFrame(dc, dc, true, ol, orr);   // L=R=DC -> harus tetap DC
    const double ratio = (double)ol / ((double)dc * 256.0);
    CHECK(fabs(ratio - 1.0) < 0.002, "crossfeed DC unity: rasio L=R terukur %.5f", ratio);
    delete e;
  }
  REPORT("test_dsp");
}
