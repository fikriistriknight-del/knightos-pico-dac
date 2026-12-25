#pragma once
#include <Arduino.h>
#include <math.h>
#include <hardware/adc.h>
#include <hardware/dma.h>
#include "kad_logic.h"
// Sisi hardware (Core 0): GP26 = kiri, GP27 = kanan, GP29 = VSYS/3 (Pico asli, bukan Pico W).

#define KAD_PAIRS 512U                       // 24 kHz per kanal, ~21 ms
static uint16_t s_kadBuf[KAD_PAIRS * 2];
static int      s_kadDma = -1;
static bool     s_kadBusy = false;
static KadState g_kad;
static uint32_t s_kadFxSaved = 0;
static bool     s_kadFxOff = false;
static float    s_kadRxMv[2] = {0, 0};
// kalibrasi: 0 diam, 1 jalan, 2 berhasil, 3 gagal
static uint8_t  g_kadCal = 0;
static uint32_t s_calAt = 0;
static float    s_calSum[2][4];              // [fase][txL, txR, rxL, rxR]
static uint16_t s_calN[2];

static void kadBegin() {
  adc_init();
  adc_gpio_init(26); adc_gpio_init(27); adc_gpio_init(29);
  adc_fifo_setup(true, true, 1, false, false);
  adc_set_clkdiv(999.0f);                    // 48 MHz / 1000 = 48 ksps total
  s_kadDma = dma_claim_unused_channel(false);
  if (s_kadDma < 0) return;
  dma_channel_config c = dma_channel_get_default_config(s_kadDma);
  channel_config_set_transfer_data_size(&c, DMA_SIZE_16);
  channel_config_set_read_increment(&c, false);
  channel_config_set_write_increment(&c, true);
  channel_config_set_dreq(&c, DREQ_ADC);
  dma_channel_configure(s_kadDma, &c, s_kadBuf, &adc_hw->fifo, KAD_PAIRS * 2, false);
}

static void kadStopAdc() {
  adc_run(false);
  adc_set_round_robin(0);
  while (!(adc_hw->cs & ADC_CS_READY_BITS)) {}
  adc_fifo_drain();
}

static bool kadCalStart() {
  if (!g_kad.on || !g_kad.hw || !g_shared.streamActive.load() || g_activeDap.bitPerfectBypass) return false;
  memset(s_calSum, 0, sizeof s_calSum); s_calN[0] = s_calN[1] = 0;
  g_kadCal = 1; s_calAt = millis(); g_kad.reset(); g_fx5Gen = GEN_L;
  return true;
}

// Nada L lalu R, masing-masing 1,5 detik (0,5 detik pertama dibuang)
static void kadCalStep(const KadIn& in) {
  const uint32_t t = millis() - s_calAt;
  const int ph = t < 1500U ? 0 : 1;
  g_fx5Gen = ph ? GEN_R : GEN_L;
  if (t % 1500U > 500U && t < 3000U) {
    s_calSum[ph][0] += in.txL; s_calSum[ph][1] += in.txR; s_calSum[ph][2] += in.rxL; s_calSum[ph][3] += in.rxR;
    s_calN[ph]++;
  }
  if (t < 3000U) return;
  g_fx5Gen = GEN_OFF;
  const float* a = s_calSum[0]; const float* b = s_calSum[1];
  const bool txOk = a[0] > 0 && b[1] > 0;
  const bool sep  = a[2] > 2 * a[3] && b[3] > 2 * b[2];          // tidak tertukar / tidak bocor
  float k = (txOk && a[2] > 0) ? (b[3] / b[1]) / (a[2] / a[0]) : 0;
  if (txOk && sep && a[2] > 12.0f * s_calN[0] && b[3] > 12.0f * s_calN[1] && k > 0.5f && k < 2.0f) { g_kad.calQ10 = (uint16_t)(k * 1024.0f); g_kadCal = 2; }
  else g_kadCal = 3;
}

static void kadApply() {
  g_kadGain.store(g_kad.gainQ16(), std::memory_order_relaxed);
  if (g_kad.stage >= 2 && !s_kadFxOff) { s_kadFxSaved = g_fx5Bits; g_fx5Bits = 0; s_kadFxOff = true; }
  else if (g_kad.stage < 2 && s_kadFxOff) { g_fx5Bits |= s_kadFxSaved; s_kadFxOff = false; }
  g_kadView.valid = true; g_kadView.on = g_kad.on; g_kadView.hw = g_kad.hw; g_kadView.fault = g_kad.fault; g_kadView.trim = g_kad.trim;
}

static void kadService() {
  if (s_kadDma < 0) return;
  static uint32_t lastMs = 0;
  if (!s_kadBusy) {
    if (millis() - lastMs < 50U) return;
    lastMs = millis();
    adc_select_input(3);                                           // VSYS / 3
    const uint32_t mv = (uint32_t)adc_read() * 9900U / 4095U;
    g_kadView.vsysMv = (uint16_t)(g_kadView.vsysMv ? (g_kadView.vsysMv * 7U + mv) / 8U : mv);
    adc_fifo_drain();
    if (!g_kad.on) { kadApply(); return; }
    adc_select_input(0);
    adc_set_round_robin(0x3);
    dma_channel_transfer_to_buffer_now(s_kadDma, s_kadBuf, KAD_PAIRS * 2);
    adc_run(true);
    s_kadBusy = true;
    return;
  }
  if (dma_channel_is_busy(s_kadDma)) return;
  kadStopAdc();
  s_kadBusy = false;

  KadIn in = {};
  float* mean[2] = { &in.meanL, &in.meanR }; float* rms[2] = { &in.rxL, &in.rxR };
  float* flat[2] = { &in.flatL, &in.flatR }; float* pk[2] = { &in.pkL, &in.pkR };
  for (int c = 0; c < 2; c++) {
    uint32_t sum = 0;
    for (uint32_t i = 0; i < KAD_PAIRS; i++) {
      const uint16_t v = s_kadBuf[i * 2 + c];
      sum += v;
      if (v <= 40 || v >= 4055) in.rail++;
    }
    const int32_t m = (int32_t)(sum / KAD_PAIRS);
    uint32_t sq = 0; int32_t top = 0;
    for (uint32_t i = 0; i < KAD_PAIRS; i++) {
      const int32_t d = (int32_t)s_kadBuf[i * 2 + c] - m, a = d < 0 ? -d : d;
      sq += (uint32_t)(d * d) >> 4;
      if (a > top) top = a;
    }
    uint32_t near = 0;
    for (uint32_t i = 0; i < KAD_PAIRS; i++) {
      const int32_t d = (int32_t)s_kadBuf[i * 2 + c] - m;
      if ((d < 0 ? -d : d) * 50 >= top * 49) near++;
    }
    *mean[c] = (float)m; *rms[c] = sqrtf((float)sq * 16.0f / KAD_PAIRS);
    *flat[c] = (float)near / KAD_PAIRS; *pk[c] = (float)top;
    s_kadRxMv[c] = *rms[c] * 3300.0f / 4095.0f;
  }
  in.txL = sqrtf((float)g_kadTxL.load(std::memory_order_relaxed)) / 32768.0f;
  in.txR = sqrtf((float)g_kadTxR.load(std::memory_order_relaxed)) / 32768.0f;

  g_kad.step(millis(), in);
  if (g_kadCal == 1) { kadCalStep(in); g_kad.reset(); }            // kalibrasi tidak boleh memicu tindakan
  kadApply();
}
