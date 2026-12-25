// tests/test_edge_diag.cpp
// Tes host untuk src/edge_diag.h (v0.7.1-dev): log diagnostik tepi stream + timer beku OLED.
// Yang DIUJI di sini hanya logika pencatatan (bukan klik, bukan audio, bukan hardware).
// Tiru macro Pico SDK (hardware/i2c.h) agar nama member i2c0/i2c1 tidak kembali lolos diam-diam
#define i2c0 (&i2c0_inst)
#define i2c1 (&i2c1_inst)
#include "check.h"
#include <stdint.h>
#include <atomic>
#include <thread>
#include <chrono>
#include "edge_diag.h"

static EdgeSnap snap(uint32_t now, int32_t l, int32_t r, uint32_t und, uint32_t c1, uint32_t raw, uint32_t avail,
                     uint32_t flush, uint32_t i2c, uint32_t rate, bool tx, bool frz) {
  EdgeSnap s{};
  s.dspMode = 5;
  s.nowMs = now; s.outL = l; s.outR = r; s.und = und; s.c1 = c1; s.ringRaw = raw; s.ringAvail = avail;
  s.flush = flush; s.i2c = i2c; s.rateChg = rate; s.sr = 48000; s.txBusy = tx; s.frozen = frz;
  return s;
}

static void testBasicWindow() {
  EdgeLog g;
  EdgeRec r[EDGE_LOG_N];
  CHECK(g.snapshot(r) == 0, "log kosong");
  g.onEdge(false, snap(1000, -123456, 77, 5, 400, 2048, 0, 10, 100, 3, true, false));   // STOP
  CHECK(g.pending, "jendela terbuka");
  uint8_t n = g.snapshot(r);
  CHECK(n == 1 && r[0].idx == 1 && r[0].start == 0 && r[0].done == 0, "satu edge STOP terbuka");
  CHECK(r[0].outL == -123456 && r[0].outR == 77, "nilai output TEPAT saat edge tercatat");
  CHECK(r[0].und0 == 5 && r[0].c10 == 400 && r[0].ringRaw == 2048 && r[0].txBusy == 1 && r[0].frozen == 0, "snapshot awal");
  CHECK(r[0].dspMode == 5, "dspMode (BP + fade) tercatat");
  g.tick(snap(1100, 0, 0, 5, 410, 0, 300, 11, 108, 3, false, false));
  g.tick(snap(1200, 0, 0, 6, 450, 0, 120, 11, 108, 3, false, false));
  n = g.snapshot(r);
  CHECK(r[0].done == 0 && g.pending, "belum 250 ms: masih terbuka");
  CHECK(r[0].ringMin == 0, "ringMin = nilai terendah (awal 0 pada STOP)");
  g.tick(snap(1250, 0, 0, 7, 460, 0, 500, 12, 120, 3, false, false));
  n = g.snapshot(r);
  CHECK(!g.pending && r[0].done == 1, "tepat 250 ms: jendela ditutup");
  CHECK(r[0].und1 == 7 && r[0].c11 == 460 && r[0].flush1 == 12 && r[0].iic1 == 120 && r[0].rate1 == 3, "nilai akhir jendela");
  CHECK(r[0].und0 == 5 && r[0].flush0 == 10 && r[0].iic0 == 100, "nilai awal tidak tertimpa");
  g.tick(snap(9999, 0, 0, 99, 999, 0, 1, 99, 99, 9, false, false));
  n = g.snapshot(r);
  CHECK(r[0].und1 == 7, "tick sesudah ditutup tidak mengubah apa pun");
}

static void testStartMinTracksAvail() {
  EdgeLog g; EdgeRec r[EDGE_LOG_N];
  g.onEdge(true, snap(500, 10, 10, 0, 100, 0, 0, 1, 1, 0, false, true));
  g.tick(snap(520, 0, 0, 0, 100, 0, 2048, 1, 1, 0, false, true));
  g.tick(snap(540, 0, 0, 0, 100, 0, 1500, 1, 1, 0, false, true));
  g.tick(snap(560, 0, 0, 0, 100, 0, 1800, 1, 1, 0, false, true));
  g.tick(snap(800, 0, 0, 1, 100, 0, 1700, 1, 1, 0, false, true));
  uint8_t n = g.snapshot(r);
  CHECK(n == 1 && r[0].start == 1 && r[0].done == 1 && r[0].frozen == 1, "START lengkap, beku tercatat");
  CHECK(r[0].ringMin == 0, "min dimulai dari nilai saat edge (0), tidak naik");
  EdgeLog g2;
  g2.onEdge(true, snap(500, 0, 0, 0, 0, 0, 3000, 0, 0, 0, false, false));
  g2.tick(snap(520, 0, 0, 0, 0, 0, 1500, 0, 0, 0, false, false));
  g2.tick(snap(540, 0, 0, 0, 0, 0, 1800, 0, 0, 0, false, false));
  n = g2.snapshot(r);
  CHECK(r[0].ringMin == 1500, "ringMin = terendah selama jendela");
}

static void testTruncatedAndWrap() {
  EdgeLog g; EdgeRec r[EDGE_LOG_N];
  g.onEdge(true, snap(100, 1, 1, 0, 0, 0, 0, 0, 0, 0, false, false));
  g.onEdge(false, snap(150, 2, 2, 0, 0, 0, 0, 0, 0, 0, false, false));     // edge baru sebelum 250 ms
  uint8_t n = g.snapshot(r);
  CHECK(n == 2 && r[0].done == 2 && r[1].done == 0, "jendela lama ditandai dipotong, yang baru terbuka");
  CHECK(r[0].idx == 1 && r[1].idx == 2, "urut lama -> baru");
  for (uint32_t k = 3; k <= 12; k++) g.onEdge((k & 1U) != 0U, snap(1000 * k, (int32_t)k, (int32_t)k, 0, 0, 0, 0, 0, 0, 0, false, false));
  n = g.snapshot(r);
  CHECK(n == EDGE_LOG_N, "hanya EDGE_LOG_N terakhir");
  CHECK(r[0].idx == 5 && r[EDGE_LOG_N - 1].idx == 12, "edge #5..#12 setelah 12 edge");
  bool ok = true;
  for (uint8_t i = 0; i < n; i++) ok = ok && (r[i].outL == (int32_t)r[i].idx);
  CHECK(ok, "isi tiap catatan cocok dengan idx-nya setelah wrap");
  g.hide();
  CHECK(g.snapshot(r) == 0, "CLEAR menyembunyikan semua");
  g.onEdge(true, snap(99000, 77, 77, 0, 0, 0, 0, 0, 0, 0, false, false));
  n = g.snapshot(r);
  CHECK(n == 1 && r[0].idx == 13, "edge baru sesudah CLEAR tetap terlihat (nomor urut berlanjut)");
}

static void testMillisWrap() {
  EdgeLog g; EdgeRec r[EDGE_LOG_N];
  const uint32_t t0 = 0xFFFFFFF0UL;                       // 16 ms sebelum luapan millis()
  g.onEdge(false, snap(t0, 5, 5, 0, 0, 0, 0, 0, 0, 0, false, false));
  g.tick(snap(t0 + 100U, 0, 0, 0, 0, 0, 0, 0, 0, 0, false, false));   // +100 ms (sudah melewati nol)
  g.snapshot(r);
  CHECK(g.pending && r[0].done == 0, "100 ms melewati luapan: belum 250 ms");
  g.tick(snap(t0 + 249U, 0, 0, 0, 0, 0, 0, 0, 0, 0, false, false));   // melewati nol
  g.snapshot(r);
  CHECK(g.pending, "249 ms: masih terbuka melewati luapan");
  g.tick(snap(t0 + 250U, 0, 0, 0, 0, 0, 0, 0, 0, 0, false, false));
  g.snapshot(r);
  CHECK(!g.pending && r[0].done == 1, "250 ms: ditutup melewati luapan millis()");
}

// Seqlock: penulis terus menulis catatan yang konsisten (semua bidang = k); pembaca tidak boleh melihat catatan robek.
static void testSeqlockStress() {
  EdgeLog g;
  std::atomic<bool> stop{false};
  std::thread w([&] {
    uint32_t k = 0;
    while (!stop.load()) {
      k++;
      g.onEdge((k & 1U) != 0U, snap(k * 10U, (int32_t)k, (int32_t)k, k, k, k, k, k, k, k, false, false));
      g.tick(snap(k * 10U + 300U, 0, 0, k, k, k, k + 1, k, k, k, false, false));
      std::this_thread::sleep_for(std::chrono::microseconds(30));   // firmware: paling cepat 1 edge per ~puluhan ms
    }
  });
  bool torn = false; long reads = 0, empty = 0;
  EdgeRec r[EDGE_LOG_N];
  while (g.total.load() < 2U) std::this_thread::yield();                 // tunggu penulis benar-benar berjalan
  const auto tEnd = std::chrono::steady_clock::now() + std::chrono::milliseconds(300);
  while (std::chrono::steady_clock::now() < tEnd) {
    const uint8_t n = g.snapshot(r);
    reads++;
    if (n == 0) { empty++; continue; }
    for (uint8_t j = 0; j < n; j++) {
      const uint32_t k = (uint32_t)r[j].outL;
      if (r[j].outR != r[j].outL || r[j].und0 != k || r[j].c10 != k || r[j].flush0 != k || r[j].iic0 != k ||
          r[j].rate0 != k || r[j].ringRaw != k || r[j].atMs != k * 10U) torn = true;
    }
  }
  stop.store(true); w.join();
  CHECK(!torn, "tidak ada catatan robek dalam %ld pembacaan (%ld kosong)", reads, empty);
  CHECK(reads > 1000, "cukup banyak pembacaan (%ld)", reads);
  CHECK(reads - empty > 1000, "sebagian besar pembacaan berhasil (%ld dari %ld)", reads - empty, reads);
}

static void testFreezeTimer() {
  FreezeTimer f;
  CHECK(!f.active(0), "awal tidak beku");
  f.start(1000, 0);
  CHECK(f.active(1000) && f.remainingS(1000) == FREEZE_DEFAULT_S, "detik 0 -> bawaan %u", (unsigned)FREEZE_DEFAULT_S);
  f.start(1000, 5);
  CHECK(f.active(5999) && !f.active(6000), "berakhir otomatis tepat pada waktunya");
  CHECK(!f.active(6001) && !f.on, "tetap tidak beku sesudahnya");
  f.start(0, 100000);
  CHECK(f.remainingS(0) == FREEZE_MAX_S, "dibatasi %u detik", (unsigned)FREEZE_MAX_S);
  f.stop();
  CHECK(!f.active(1), "stop");
  f.start(0xFFFFFF00UL, 2);                               // melintasi luapan millis()
  CHECK(f.active(0xFFFFFFF0UL) && f.active(1000U) && !f.active(0x00000900UL), "aman terhadap luapan millis()");
  f.start(10, 1);
  CHECK(f.remainingS(10) == 1 && f.remainingS(509) == 1 && f.remainingS(1010) == 0, "sisa detik dibulatkan ke atas");
}

int main() {
  testBasicWindow();
  testStartMinTracksAvail();
  testTruncatedAndWrap();
  testMillisWrap();
  testSeqlockStress();
  testFreezeTimer();
  REPORT("test_edge_diag");
}
