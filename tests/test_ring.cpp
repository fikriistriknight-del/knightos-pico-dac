// Tes: AudioRingBuffer (item 6) dan kontrol drift dua arah (item 5).
#include "check.h"
#include "../src/audio_ring.h"
#include "../src/drift_ctl.h"
#include <stdlib.h>
#include <math.h>

static AudioRingBuffer ring;

static void fill(uint32_t n, int32_t base) { for (uint32_t i = 0; i < n; i++) ring.push((int32_t)(base + i), 0); }

int main() {
  // --- FIFO dasar + wrap ---
  for (int round = 0; round < 5; round++) {
    fill(3000, round * 10000);
    StereoSample24 s = {0, 0}; bool ok = true;
    for (uint32_t i = 0; i < 3000; i++) { ok &= ring.pop(s); ok &= (s.l == (int32_t)(round * 10000 + i)); }
    CHECK(ok, "FIFO urut, putaran %d", round);
    CHECK(!ring.pop(s), "kosong");
  }
  // --- Edge case #6: clear() saat hampir penuh, Core 1 belum primed (tidak memanggil pop) ---
  {
    AudioRingBuffer* r = new AudioRingBuffer();
    for (uint32_t i = 0; i < AUDIO_RING_FRAMES - 1; i++) r->push((int32_t)i, 0);
    CHECK(r->freeSpace() == 0, "penuh");
    r->clear();
    // Perilaku LAMA: tanpa applyFlush() di cabang "belum primed", readIdx tidak maju
    CHECK(r->freeSpace() == 0 && r->available() == 0, "regresi lama: ruang tetap 0 padahal available()==0 (produsen terkunci)");
    // Perilaku BARU: Core 1 memanggil applyFlush() saat belum primed
    r->applyFlush();
    CHECK(r->freeSpace() == AUDIO_RING_FRAMES - 1, "setelah applyFlush ruang pulih penuh: %u", (unsigned)r->freeSpace());
    // sampel baru setelah clear() tidak ikut terbuang
    r->push(777, 1);
    StereoSample24 s; CHECK(r->pop(s) && s.l == 777, "sampel pasca-clear utuh");
    // clear() kedua tepat setelah push: tidak hilang
    r->push(1, 0); r->clear(); r->push(2, 0); r->applyFlush();
    CHECK(r->pop(s) && s.l == 2, "flush hanya membuang sampel sebelum clear()");
    delete r;
  }
  // --- Drift #5: model okupansi ring ---
  // Konsumen memutar 48 kHz tetap; produsen (host) berjalan pada 48 kHz*(1+ppm). Satu panggilan loop1:
  // pop 1 frame (2 bila gabung) dan keluarkan 1 frame (2 bila sisip). Waktu maju sebanyak frame keluaran.
  struct Res { double minOcc, maxOcc; int underruns; };
  auto sim = [](double ppm, bool twoWay, uint32_t primeFrames, double seconds) {
    double occ = primeFrames, minO = occ, maxO = occ; int under = 0; int8_t mode = 0; uint32_t tick = 0;
    const double prod = 1.0 + ppm * 1e-6;
    const uint64_t calls = (uint64_t)(seconds * 48000.0);
    for (uint64_t c = 0; c < calls; c++) {
      bool merge = false, ins = false;
      if (twoWay) {
        mode = driftNextMode(mode, (uint32_t)occ);
        bool t = (mode != 0) && ((++tick & 0xFF) == 0);
        merge = t && mode > 0; ins = t && mode < 0;
      } else {   // perilaku lama: hanya gabung bila > 80 %
        bool t = ((uint32_t)occ > (AUDIO_RING_FRAMES * 4U) / 5U) && ((++tick & 0xFF) == 0);
        merge = t;
      }
      const double dt = ins ? 2.0 : 1.0;
      occ += dt * prod;                       // produsen
      const double take = merge ? 2.0 : 1.0;
      if (occ >= take) occ -= take; else { under++; occ = 0; }
      if (occ < minO) minO = occ;
      if (occ > maxO) maxO = occ;
    }
    return Res{minO, maxO, under};
  };
  const double ppms[] = {-1000, -500, -200, -50, 0, 50, 200, 500, 1000};
  for (double ppm : ppms) {
    Res n = sim(ppm, true, DRIFT_TARGET_FRAMES, 1800.0);   // 30 menit
    CHECK(n.underruns == 0, "baru: tidak ada underrun pada %+0.0f ppm (underrun=%d)", ppm, n.underruns);
    CHECK(n.minOcc > 1024 && n.maxOcc < 3072, "baru: okupansi %+0.0f ppm tetap di 25..75%% (min %.0f max %.0f)", ppm, n.minOcc, n.maxOcc);
  }
  // Pembanding perilaku lama: drift negatif (host lebih lambat dari I2S) -> underrun periodik
  Res old = sim(-200, false, 192, 600.0);
  CHECK(old.underruns > 0, "lama: drift -200 ppm menyebabkan underrun (terbukti %d)", old.underruns);
  Res nw = sim(-200, true, DRIFT_TARGET_FRAMES, 600.0);
  CHECK(nw.underruns == 0, "baru: drift -200 ppm tanpa underrun");
  // Histeresis: tidak bolak-balik di sekitar ambang
  int8_t m = 0; int flips = 0;
  for (uint32_t occ = DRIFT_HI_ON - 20; occ < DRIFT_HI_ON + 20; occ++) { int8_t n2 = driftNextMode(m, occ); if (n2 != m) flips++; m = n2; }
  for (uint32_t occ = DRIFT_HI_ON + 20; occ > DRIFT_HI_ON - 20; occ--) { int8_t n2 = driftNextMode(m, occ); if (n2 != m) flips++; m = n2; }
  CHECK(flips == 1, "histeresis: hanya 1 perubahan mode (aktif) untuk gerak naik-turun di sekitar ambang, flips=%d", flips);
  CHECK(driftNextMode(0, DRIFT_TARGET_FRAMES) == 0, "diam di 50 %%");
  REPORT("test_ring");
}
