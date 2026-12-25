#pragma once
#include <stdint.h>
// Logika ekspresi maskot (murni, bisa dites di PC). Ambang belum disetel di hardware.
enum { MK_NORMAL = 0, MK_KEDIP, MK_SEMANGAT1, MK_SEMANGAT2, MK_PANIK1, MK_PANIK2, MK_NGANTUK, MK_TIDUR1, MK_TIDUR2 };
struct MaskotState {
  uint32_t quietAt = 0, bassUntil = 0, panicUntil = 0; bool quiet = false;
  uint8_t step(uint32_t now, bool playing, uint32_t vu, uint32_t bass, bool heavy) {
    const bool q = !playing || vu < 5U;
    if (q && !quiet) quietAt = now;
    quiet = q;
    if (heavy || (!q && vu >= 990U)) panicUntil = (now + 2000U) | 1U;
    if (!q && bass >= 250U && bass * 100U >= vu * 55U) bassUntil = (now + 1500U) | 1U;
    if (panicUntil && (int32_t)(panicUntil - now) <= 0) panicUntil = 0;
    if (bassUntil && (int32_t)(bassUntil - now) <= 0) bassUntil = 0;
    const uint8_t alt = (uint8_t)((now / 300U) & 1U);
    if (panicUntil) return (uint8_t)(MK_PANIK1 + alt);
    if (q) {
      const uint32_t t = now - quietAt;
      if (t >= 25000U) return (uint8_t)(MK_TIDUR1 + ((now / 1000U) & 1U));
      if (t >= 8000U) return MK_NGANTUK;
    } else if (bassUntil) return (uint8_t)(MK_SEMANGAT1 + alt);
    return (now % 4000U) < 200U ? MK_KEDIP : MK_NORMAL;
  }
  uint32_t quietMs(uint32_t now) const { return quiet ? now - quietAt : 0U; }
};
