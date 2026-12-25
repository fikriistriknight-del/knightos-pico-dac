#pragma once
#include <stdint.h>
// KnightOS Fase 5: efek audio (integer, Q27, full scale = 2^27). Disetel untuk 48 kHz.
// Tidak disimpan ke Flash: setelah cabut-colok semua mati.
enum { FX5_AVOL = 1, FX5_MICRO = 2, FX5_LOUD = 4, FX5_TRANS = 8, FX5_WIDE = 16, FX5_MONO = 32 };
enum { GEN_OFF = 0, GEN_PINK, GEN_SWEEP, GEN_L, GEN_R, GEN_PHASE };
static volatile uint32_t g_fx5Bits = 0;
static volatile uint32_t g_fx5Gen  = GEN_OFF;

static inline int32_t fx5Mul(int32_t a, int32_t q16) { return (int32_t)(((int64_t)a * q16) >> 16); }
static inline int32_t fx5Clamp(int32_t v) { return v > 134217727 ? 134217727 : (v < -134217728 ? -134217728 : v); }

struct Fx5State {
  int32_t env = 0, avGain = 65536, avTgt = 65536, mdGain = 65536, mdTgt = 65536, head = 65536;
  int32_t lo[2] = {0, 0}, hi[2] = {0, 0}, fast = 0, slow = 0;
  int32_t sn = 0, cs = 1 << 22, b0 = 0, b1 = 0, b2 = 0;
  uint32_t n = 0, k6 = 43920U << 6, rnd = 0x1234567U, genLast = GEN_OFF, genLeft = 0;

  void generate(uint32_t mode, int32_t& l, int32_t& r) {
    if (mode != genLast) {                 // mulai nada baru
      genLast = mode; sn = 0; cs = 1 << 22; k6 = 43920U << 6; b0 = b1 = b2 = 0;
      genLeft = 48000U * 60U;              // mati sendiri setelah 60 detik
    }
    if (genLeft == 0) { l = r = 0; g_fx5Gen = GEN_OFF; return; }
    genLeft--;
    if (mode == GEN_PINK) {
      rnd ^= rnd << 13; rnd ^= rnd >> 17; rnd ^= rnd << 5;
      const int32_t w = (int32_t)rnd >> 11;
      b0 = fx5Mul(b0, 65382) + fx5Mul(w, 6491);
      b1 = fx5Mul(b1, 63111) + fx5Mul(w, 19432);
      b2 = fx5Mul(b2, 37356) + fx5Mul(w, 68989);
      l = r = fx5Clamp(b0 + b1 + b2 + fx5Mul(w, 12111));
      return;
    }
    uint32_t k = 2195000U;                 // ~1 kHz (Q24)
    if (mode == GEN_SWEEP) {               // 20 Hz -> ~14 kHz, sekitar 9 detik, berulang
      k = k6 >> 6;
      k6 += k6 >> 16;
      if (k > 26353000U) { k6 = 43920U << 6; sn = 0; cs = 1 << 22; }
    }
    sn += (int32_t)(((int64_t)cs * k) >> 24);
    cs -= (int32_t)(((int64_t)sn * k) >> 24);
    l = sn; r = sn;
    if (mode == GEN_L) r = 0;
    if (mode == GEN_R) l = 0;
    if (mode == GEN_PHASE) r = -sn;
  }

  void process(int32_t& l, int32_t& r, bool night, uint32_t volPct) {
    const uint32_t gen = g_fx5Gen;
    if (gen != GEN_OFF) { generate(gen, l, r); return; }
    genLast = GEN_OFF;
    const uint32_t on = g_fx5Bits;
    const bool micro = night && (on & FX5_MICRO);

    const int32_t al = l < 0 ? -l : l, ar = r < 0 ? -r : r;
    const int32_t pk = al > ar ? al : ar;
    env += pk > env ? (pk - env) >> 8 : (pk - env) >> 16;      // cepat naik, turun ~1,4 dtk

    if ((n++ & 63U) == 0) {
      avTgt = mdTgt = 65536;
      if (env > (1 << 17)) {                                     // di atas -60 dB (hening tidak diangkat)
        if (on & FX5_AVOL) {
          int32_t t = (int32_t)(((int64_t)(1 << 25) << 16) / env);   // target -12 dB
          avTgt = t > 184000 ? 184000 : (t < 32768 ? 32768 : t);     // +9 dB / -6 dB
        }
        if (micro && env < (1 << 21)) mdTgt = 103900;              // +4 dB untuk bagian pelan
      }
    }
    avGain += (avTgt - avGain) >> 14;
    mdGain += (mdTgt - mdGain) >> 12;
    // headroom -3 dB selama ada efek yang menambah level
    const int32_t headTgt = (on & (FX5_LOUD | FX5_TRANS | FX5_WIDE)) || micro ? 46396 : 65536;
    head += (headTgt - head) >> 9;

    int32_t g = fx5Mul(avGain, mdGain);
    g = fx5Mul(g, head);

    if (on & FX5_TRANS) {
      fast += pk > fast ? (pk - fast) >> 4 : (pk - fast) >> 11;
      slow += pk > slow ? (pk - slow) >> 10 : (pk - slow) >> 11;
      if (fast > slow && fast > (1 << 15))
        g = fx5Mul(g, 65536 + ((fast - slow) >> 10) * 32768 / ((fast >> 10) + 1));  // maks +3,5 dB
    }
    l = fx5Clamp(fx5Mul(l, g));
    r = fx5Clamp(fx5Mul(r, g));

    if (on & FX5_LOUD) {                   // makin kecil volume HP, makin tebal bass/treble
      const int32_t q = volPct >= 100U ? 0 : (int32_t)(100U - volPct);
      int32_t* s[2] = { &l, &r };
      for (int c = 0; c < 2; c++) {
        const int32_t x = *s[c];
        lo[c] += fx5Mul(x - lo[c], 1029);
        hi[c] += fx5Mul(x - hi[c], 35000);
        *s[c] = fx5Clamp(x + fx5Mul(lo[c], q * 650) + fx5Mul(x - hi[c], q * 270));
      }
    }
    if (on & (FX5_WIDE | FX5_MONO)) {
      const int32_t m = (l + r) >> 1;
      const int32_t side = (on & FX5_MONO) ? 0 : fx5Mul((l - r) >> 1, 91750);
      l = fx5Clamp(m + side);
      r = fx5Clamp(m - side);
    }
  }
};
