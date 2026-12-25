#pragma once
#include <stdint.h>
// Logika murni KnightOS (bisa dites di PC)
#define KOS_CRASH_LIMIT 3U
static inline bool kosSafeBoot(uint32_t wdtCount) { return wdtCount >= KOS_CRASH_LIMIT; }
static inline uint16_t kosPermille(uint32_t busyUs, uint32_t winUs) {
  if (winUs == 0U) return 0U;
  const uint64_t p = (uint64_t)busyUs * 1000ULL / winUs;
  return (uint16_t)(p > 1000ULL ? 1000ULL : p);
}
