#pragma once
#include <Arduino.h>
#include "kos_logic.h"

// KnightOS: saklar modul + pengukur beban per fitur (Core 0).
// Pengukuran hanya aktif selama web meminta "KOS" (panel dibuka).
enum { KOS_USB = 0, KOS_CMD, KOS_SYS, KOS_OLED, KOS_N };
static bool     g_kosSafe = false, g_kosOled = true;
static uint32_t g_kosBusy[KOS_N] = {0}, g_kosWinUs = 0, g_kosAskMs = 0;
static uint16_t g_kosPct[KOS_N] = {0};
static bool     g_kosWatch = false;
static volatile uint32_t g_kosStack1 = 0;   // sisa stack minimum task Core 1 (word)

struct KosTimer {
  const uint8_t id; const uint32_t t0;
  explicit KosTimer(uint8_t i) : id(i), t0(g_kosWatch ? micros() : 0U) {}
  ~KosTimer() { if (g_kosWatch && t0) g_kosBusy[id] += micros() - t0; }
};

static inline void kosAsk() {
  g_kosAskMs = millis();
  if (!g_kosWatch) { g_kosWatch = true; g_kosWinUs = micros(); memset(g_kosBusy, 0, sizeof(g_kosBusy)); }
}

static inline void kosTick() {
  if (!g_kosWatch) return;
  if (millis() - g_kosAskMs > 3000U) { g_kosWatch = false; return; }
  const uint32_t el = micros() - g_kosWinUs;
  if (el < 500000U) return;
  for (uint8_t i = 0; i < KOS_N; i++) { g_kosPct[i] = kosPermille(g_kosBusy[i], el); g_kosBusy[i] = 0; }
  g_kosWinUs = micros();
}
