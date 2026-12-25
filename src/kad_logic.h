#pragma once
#include <stdint.h>
#include <atomic>
#include <math.h>
// Knight Audio Detection: logika murni (bisa dites di PC). Ambang belum disetel di hardware.
enum { KAD_SILENT = 1, KAD_CLIP = 2, KAD_NOISE = 4, KAD_BAL = 8, KAD_SWAP = 16, KAD_ALL = 15 };  // SWAP ikut aturan BAL

struct KadIn {
  float txL, txR;          // RMS yang dikirim, 0..1 dari full scale
  float rxL, rxR;          // RMS ADC (count, tanpa DC)
  float meanL, meanR;      // DC ADC (count)
  float flatL, flatR;      // porsi sampel di dekat puncak (0..1)
  float pkL, pkR;          // puncak ADC (count dari DC)
  uint16_t rail;           // jumlah sampel mentok 0 / 4095
};

struct KadState {
  uint8_t rules = KAD_ALL, fault = 0, stage = 0, relapse = 0;
  bool on = false, hw = false;
  // Pembatas kencang: batas dalam mV RMS di keluaran TDA1308 (0 = mati)
  uint16_t limitMv = 0;
  uint8_t  trim = 0;                 // pemangkasan gain, dB (0..18)
  float    pow2 = 0;                 // rata-rata kuadrat level keluaran (mV^2)
  uint32_t loudAt = 0, quietAt = 0;
  uint16_t calQ10 = 1024;  // penguatan R/L dari kalibrasi
  uint32_t since[5] = {0, 0, 0, 0, 0}, stageAt = 0, cleanAt = 0;

  bool held(uint8_t i, bool cond, uint32_t now, uint32_t ms) {
    if (!cond) { since[i] = 0; return false; }
    if (!since[i]) since[i] = now | 1U;
    return (int32_t)(now - since[i]) >= (int32_t)ms;
  }
  void reset() { fault = 0; stage = 0; relapse = 0; for (auto& s : since) s = 0; trim = 0; pow2 = 0; loudAt = quietAt = 0; }
  uint16_t levelMv() const { return (uint16_t)sqrtf(pow2); }
  // Dipanggil tiap ~50 ms. Turun 1 dB per 0,3 dtk; naik 1 dB per 3 dtk (hanya saat musik ada).
  void loudness(uint32_t now, const KadIn& in) {
    // count ADC -> mV, lalu dikali 1,94 karena pembagi 47k : (100k || 100k)
    const float mv = (in.rxL > in.rxR ? in.rxL : in.rxR) * (3300.0f / 4095.0f * 1.94f);
    pow2 += (mv * mv - pow2) * 0.1f;
    if (!limitMv) { trim = 0; loudAt = quietAt = 0; return; }
    const float lim2 = (float)limitMv * limitMv;
    if (pow2 > lim2) {
      quietAt = 0;
      if (!loudAt) loudAt = now | 1U;
      else if (now - loudAt >= 300U && trim < 18) { trim++; pow2 *= 0.794f; loudAt = now | 1U; }
      return;
    }
    loudAt = 0;
    // naik hanya kalau setelah +1 dB masih ada jarak 1 dB di bawah batas (mencegah naik-turun)
    const bool music = in.txL > 0.003f || in.txR > 0.003f;
    if (!trim || !music || pow2 * 1.585f >= lim2) { quietAt = 0; return; }
    if (!quietAt) quietAt = now | 1U;
    else if (now - quietAt >= 3000U) { trim--; pow2 *= 1.259f; quietAt = now | 1U; }
  }

  void step(uint32_t now, const KadIn& in) {
    // Bias 1,65 V harus terlihat (1,35..1,95 V); kalau tidak, rangkaian belum dipasang -> jangan bertindak.
    hw = in.meanL > 1675 && in.meanL < 2420 && in.meanR > 1675 && in.meanR < 2420;
    const bool over = in.rail > 8;                      // tegangan berlebih / DC: bertindak walau bias bergeser
    if (!on || (!hw && !over)) { reset(); return; }

    const float tx = in.txL > in.txR ? in.txL : in.txR;
    const bool silent = hw && ((in.txL > 0.03f && in.rxL < 8) || (in.txR > 0.03f && in.rxR < 8));
    const bool flatClip = (in.flatL > 0.30f && in.pkL > 250 && in.txL < 0.35f) ||
                          (in.flatR > 0.30f && in.pkR > 250 && in.txR < 0.35f);
    const bool noise = hw && tx < 0.001f && (in.rxL > 30 || in.rxR > 30);
    bool bal = false, swap = false;
    if (hw && in.txL > 0.01f && in.txR > 0.01f && in.rxL > 8 && in.rxR > 8) {
      const float k = (in.rxR / in.rxL) / (in.txR / in.txL) * 1024.0f / (float)calQ10;
      bal = k < 0.5f || k > 2.0f;                       // beda > 6 dB
    }
    if (hw && (in.txL > 4 * in.txR || in.txR > 4 * in.txL) && tx > 0.02f)
      swap = in.txL > in.txR ? in.rxR > 2 * in.rxL + 8 : in.rxL > 2 * in.rxR + 8;

    if (hw) loudness(now, in);

    fault = 0;
    if (held(0, silent, now, 1500)) fault |= KAD_SILENT;
    if (over || held(1, flatClip, now, 300)) fault |= KAD_CLIP;
    if (held(2, noise, now, 2000)) fault |= KAD_NOISE;
    if (held(3, bal, now, 3000)) fault |= KAD_BAL;
    if (held(4, swap, now, 3000)) fault |= KAD_SWAP;
    fault &= (uint8_t)(rules | ((rules & KAD_BAL) ? KAD_SWAP : 0));

    // Tindakan bertahap hanya untuk clipping; senyap/noise/timpang tidak tertolong dengan menurunkan gain.
    if (fault & KAD_CLIP) {
      cleanAt = 0;
      const uint8_t before = stage;
      if (over) stage = 3;
      else if (stage == 0) stage = 1;
      else if (now - stageAt >= 1500 && stage < 3) stage++;
      if (stage != before) { stageAt = now; if (before == 0 && relapse < 4) relapse++; }
    } else if (stage) {
      if (!cleanAt) cleanAt = now | 1U;
      if ((int32_t)(now - cleanAt) >= (int32_t)(5000U << (relapse ? relapse - 1 : 0))) { stage--; cleanAt = now | 1U; }
    } else if (relapse && now - stageAt > 120000U) relapse = 0;
    if (!(rules & KAD_CLIP)) stage = 0;
  }
  // 0 dB, -6 dB, -6 dB (+efek mati), -18 dB
  int32_t gainQ16() const {
    int32_t g = stage == 0 ? 65536 : (stage < 3 ? 32845 : 8250);
    for (uint8_t i = 0; i < trim; i++) g = (int32_t)(((int64_t)g * 58409) >> 16);   // -1 dB
    return g;
  }
};

// Jembatan antar-core dan ke layar
static std::atomic<uint32_t> g_kadTxL{0}, g_kadTxR{0};   // rata-rata kuadrat sampel 16-bit (Core 1 -> Core 0)
static std::atomic<int32_t>  g_kadGain{65536};           // target gain Q16 (Core 0 -> Core 1)
struct KadView { bool valid = false, on = false, hw = false; uint8_t fault = 0, trim = 0; uint16_t vsysMv = 0; };
static KadView g_kadView;                                 // hanya Core 0
