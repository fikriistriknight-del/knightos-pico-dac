// Tes host PerfProtect (v0.7.1-dev): trip, suara putus, beban Core 1, auto-kembali. Memakai perf_protect.h ASLI.
// Core 1 disimulasikan: jendela ukur (real/probe) diterbitkan sesuai waktu; bukan hardware.
#define PERF_HOST_TEST 1
#include "check.h"
#include "../src/config.h"
#include "../src/dsp_audio.h"
uint32_t g_hostNowUs = 0;
Diag g_diag; SharedAudioState g_shared; SystemConfig g_sysCfg; DapConfig g_activeDap; PresetSlot g_presets[5];
DspPreparedParams g_dspStagingCopy;
#include "../src/perf_protect.h"
PerfProtect g_perf;

struct Sim {
  uint32_t sr = 48000, t = 0, nextWin = 0;
  uint32_t realLoad = 400, probeLoad = 400, probePeak = 800, realPeak = 800, c1 = 300;
  uint32_t probeSpikeEvery = 0, winCnt = 0;
  bool wasBy = false; uint32_t trips = 0, returns = 0, byStart = 0, maxByMs = 0, lastByMs = 0;
  void reset() {
    memset(&g_sysCfg, 0, sizeof g_sysCfg);
    g_sysCfg.perfProtectEnabled = 1; g_sysCfg.perfAutoBypass = 1; g_sysCfg.perfRecoverPct = 60; g_sysCfg.perfAutoRecover = 1;
    g_activeDap.bitPerfectBypass = false;
    g_shared.streamActive.store(true); g_shared.protBypass.store(false); g_shared.probeWanted.store(false);
    g_shared.perfUnderruns.store(0); g_shared.perfLateFrames.store(0); g_shared.perfRingMaxPermille.store(0);
    g_diag.c1.store(0);
    g_perf = PerfProtect();
    *this = Sim();
    g_perf.update(1);             // inisialisasi dasar (resync)
  }
  bool bypass() const { return g_shared.protBypass.load(); }
  void step(uint32_t ms = 2) {
    t += ms;
    const bool by = bypass();
    if (t >= nextWin) {
      const uint32_t w = by ? (16384U * 1000U / sr) : (1024U * 1000U / sr);
      uint32_t load = by ? probeLoad : realLoad, pk = by ? probePeak : realPeak;
      if (by) { winCnt++; if (probeSpikeEvery && (winCnt % probeSpikeEvery) == 0) pk = 1100; }
      g_shared.perfLoadPermille.store(load); g_shared.perfPeakPermille.store(pk); g_shared.perfFromProbe.store(by);
      g_shared.perfWindowSeq.store(g_shared.perfWindowSeq.load() + 1);
      nextWin = t + (w ? w : 1);
    }
    g_diag.c1.store(by ? 200U : c1);
    g_perf.update(t);
    const bool nb = bypass();
    if (nb && !wasBy) { trips++; byStart = t; }
    if (!nb && wasBy) { returns++; lastByMs = t - byStart; if (lastByMs > maxByMs) maxByMs = lastByMs; }
    wasBy = nb;
  }
  void run(uint32_t ms) { for (uint32_t e = 0; e < ms; e += 2) step(); }
  void underrun() { g_shared.perfUnderruns.store(g_shared.perfUnderruns.load() + 1); }
};

int main() {
  Sim s;

  // 1. Dasar: beban sehat tidak trip
  s.reset(); s.run(5000);
  CHECK(s.trips == 0, "beban 40%% tidak boleh trip (trips=%u)", s.trips);

  // 2. Suara putus: SATU underrun = peringatan saja
  s.reset(); s.run(1000); s.underrun(); s.run(5000);
  CHECK(s.trips == 0, "satu underrun jangan trip");
  CHECK(g_perf.state == PERF_STATE_NORMAL || g_perf.state == PERF_STATE_WARN, "satu underrun -> status NORMAL/WARN");

  // 3. DUA underrun dalam 1,5 dtk -> trip segera (beban rendah, tanpa syarat beban)
  s.reset(); s.run(1000); s.underrun(); s.run(400); s.underrun(); s.run(20);
  CHECK(s.trips == 1 && s.bypass(), "dua underrun/<1,5s harus bypass segera (trips=%u)", s.trips);
  CHECK(g_perf.reason == PERF_REASON_UNDERRUN, "alasan = BUFFER UNDERRUN");

  // 3b. dua underrun dalam satu pembacaan (Core 0 sempat lambat)
  s.reset(); s.run(1000); s.underrun(); s.underrun(); s.run(10);
  CHECK(s.trips == 1, "dua underrun sekaligus harus trip");

  // 4. Dua underrun terpisah jauh (3 dtk) -> tidak trip
  s.reset(); s.run(1000); s.underrun(); s.run(3000); s.underrun(); s.run(3000);
  CHECK(s.trips == 0, "underrun terpisah 3 dtk jangan trip");

  // 5. Underrun saat stream tidak aktif / saat stream baru mulai tidak dihitung
  s.reset(); s.run(500); g_shared.streamActive.store(false); s.run(100);
  s.underrun(); s.underrun(); s.underrun(); s.run(100);
  g_shared.streamActive.store(true); s.run(3000);
  CHECK(s.trips == 0, "underrun saat jeda stream tidak boleh memicu trip (trips=%u)", s.trips);

  // 6. Beban Core 1 total tinggi walau processFrame() hanya 80% -> trip
  s.reset(); s.realLoad = 800; s.c1 = 990; s.run(1500);
  CHECK(s.trips >= 1 && g_perf.tripCount >= 1, "c1 >= 95%% harus trip walau DSP 80%% (trips=%u)", s.trips);
  s.reset(); s.realLoad = 800; s.c1 = 700; s.run(3000);
  CHECK(s.trips == 0, "c1 70%% + DSP 80%% jangan trip");

  // 7. Bit-Perfect pilihan pengguna: tidak ada bypass proteksi
  s.reset(); g_activeDap.bitPerfectBypass = true; s.c1 = 1000; s.run(1000); s.underrun(); s.underrun(); s.run(1000);
  CHECK(s.trips == 0, "Bit-Perfect: jangan trip");
  g_activeDap.bitPerfectBypass = false;

  // 8. Automatic DSP Bypass OFF: hanya memantau
  s.reset(); g_sysCfg.perfAutoBypass = 0; s.run(500); s.underrun(); s.underrun(); s.run(1000);
  CHECK(s.trips == 0, "AutoBypass OFF: jangan trip");

  // 9. Beban tinggi 90%+ yang diselingi dip singkat (< 100 ms) tetap trip
  s.reset(); s.sr = 96000;
  for (int i = 0; i < 100; i++) { s.realLoad = 950; s.run(200); s.realLoad = 500; s.run(40); if (s.trips) break; }
  CHECK(s.trips == 1, "beban tinggi dengan dip 40 ms tetap harus trip (trips=%u)", s.trips);

  // 10. Frame terlambat banyak -> trip tanpa syarat rata-rata 90%
  s.reset(); s.run(600);
  g_shared.perfLateFrames.store(g_shared.perfLateFrames.load() + 40); s.run(1200);
  CHECK(s.trips == 1, "40 frame terlambat/500ms harus trip walau rata-rata rendah");

  // 11. Auto-kembali: normal
  s.reset(); s.realLoad = 950; s.probeLoad = 950; s.run(2000); s.realLoad = 450; s.probeLoad = 450; s.run(4000);
  CHECK(s.trips >= 1 && s.returns >= 1 && !s.bypass(), "auto-kembali harus jalan (trips=%u returns=%u)", s.trips, s.returns);

  // 12. Auto-kembali: lonjakan puncak di SETIAP jendela probe tidak lagi menahan selamanya
  s.reset(); s.realLoad = 950; s.probeLoad = 950; s.probeSpikeEvery = 1; s.run(2000); s.realLoad = 450; s.probeLoad = 450; s.run(6000);
  CHECK(s.returns >= 1 && !s.bypass(), "lonjakan probe 110%% jangan menahan kembali (returns=%u)", s.returns);

  // 13. Lantai strike 30%: bila probe 280 permil, bypass tidak terkunci ~30 dtk
  s.reset(); s.realLoad = 950; s.probeLoad = 280;
  s.run(200000);
  CHECK(s.returns >= 15, "probe 28%% harus sering kembali walau gagal berulang (returns=%u)", s.returns);
  CHECK(s.maxByMs <= 8000, "bypass terlama %u ms; lantai 30%% harus mencegah kunci 30 dtk", s.maxByMs);

  // 14. Slider kembali sangat rendah (20%) dihormati: lantai tidak melebihi slider
  s.reset(); g_sysCfg.perfRecoverPct = 20; s.realLoad = 950; s.probeLoad = 150; s.run(60000);
  CHECK(s.returns >= 1, "slider 20%% + probe 15%% harus bisa kembali");

  // 15. PROT OFF mengembalikan DSP
  s.reset(); s.run(500); s.underrun(); s.underrun(); s.run(50);
  CHECK(s.bypass(), "prasyarat: sedang bypass");
  g_sysCfg.perfProtectEnabled = 0; s.run(20);
  CHECK(!s.bypass(), "PROT OFF harus mencabut bypass");

  REPORT("test_perf_protect");
}
