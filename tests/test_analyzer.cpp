// Tes Fase 4: analyzer (akurasi, jendela per sample rate, seqlock tanpa robek, governor).
#include "check.h"
#include "../src/analyzer.h"
#include <math.h>
#include <random>
#include <thread>
#include <vector>
AnaShared g_anaShared; AnaCtl g_anaCtl;

struct Run { AnaResult r; uint32_t windows; };
// Umpan sinyal; kembalikan hasil jendela TERAKHIR yang dipublikasi.
template <class F> static Run run(uint32_t sr, uint8_t level, uint8_t units, double seconds, F gen) {
  g_anaShared.seq.store(0); AnaState a; Run o{}; uint32_t lastSeq = 0; AnaRaw raw;
  const int N = (int)(sr * seconds);
  for (int n = 0; n < N; n++) { int32_t l, r; gen(n, l, r); anaFrame(a, l, r, sr, level, units, g_anaShared);
    uint32_t s = g_anaShared.seq.load(); if (s != lastSeq && !(s & 1)) { lastSeq = s; o.windows++; } }
  if (anaRead(g_anaShared, &raw, nullptr)) o.r = anaDerive(raw);
  return o;
}
static int32_t sine(double amp, double f, int n, uint32_t sr) { return (int32_t)llround(amp * sin(2 * M_PI * f * n / sr)); }

int main() {
  const uint32_t srs[] = {44100, 48000, 96000};
  for (uint32_t sr : srs) {
    // 1 kHz, -6 dBFS, L=R: RMS = 0,5/sqrt2 FS; puncak 0,5 FS; korelasi +1; tanpa clip; mid dominan
    Run x = run(sr, 0, 20, 1.0, [&](int n, int32_t& l, int32_t& r){ l = r = sine(4194304, 1000, n, sr); });
    CHECK(x.r.valid && fabs(x.r.rmsQ15 - 32768 * 0.5 / sqrt(2.0)) < 32768 * 0.01, "sr=%u rms=%u", sr, x.r.rmsQ15);
    CHECK(abs((int)x.r.peakQ15 - 16384) < 200, "sr=%u peak=%u", sr, x.r.peakQ15);
    CHECK(x.r.corr127 >= 126 && x.r.clip == 0, "sr=%u corr=%d clip=%u", sr, x.r.corr127, x.r.clip);
    CHECK(x.r.mid > x.r.bass && x.r.mid > x.r.treble, "1 kHz: mid dominan (b%u m%u t%u)", x.r.bass, x.r.mid, x.r.treble);
    // 80 Hz -> bass dominan; 12 kHz -> treble dominan
    Run b = run(sr, 0, 20, 1.0, [&](int n, int32_t& l, int32_t& r){ l = r = sine(4194304, 80, n, sr); });
    CHECK(b.r.bass > 200, "sr=%u 80 Hz: bass=%u", sr, b.r.bass);
    Run t = run(sr, 0, 20, 1.0, [&](int n, int32_t& l, int32_t& r){ l = r = sine(4194304, 12000, n, sr); });
    CHECK(t.r.treble > 150, "sr=%u 12 kHz: treble=%u", sr, t.r.treble);
    // anti-fase: korelasi -1; L saja: korelasi ~0
    Run ap = run(sr, 0, 20, 1.0, [&](int n, int32_t& l, int32_t& r){ l = sine(4194304, 1000, n, sr); r = -l; });
    CHECK(ap.r.corr127 <= -126, "anti-fase corr=%d", ap.r.corr127);
    Run lo = run(sr, 0, 20, 1.0, [&](int n, int32_t& l, int32_t& r){ l = sine(4194304, 1000, n, sr); r = 0; });
    CHECK(abs(lo.r.corr127) <= 3, "L saja corr=%d", lo.r.corr127);
    // clipping: gelombang kotak full scale
    Run c = run(sr, 0, 20, 0.5, [&](int n, int32_t& l, int32_t& r){ l = r = ((n / 50) & 1) ? 8388607 : -8388608; });
    CHECK(c.r.clip == 255 && c.r.peakQ15 >= 32767, "clip terdeteksi (clip=%u)", c.r.clip);
    // hening: valid, rms 0, tanpa clip
    Run z = run(sr, 0, 20, 0.5, [&](int, int32_t& l, int32_t& r){ l = r = 0; });
    CHECK(z.r.valid && z.r.rmsQ15 == 0 && z.r.clip == 0 && z.r.corr127 == 0, "hening");
    // jumlah jendela per detik: 5 pada 200 ms level 0; level 1 -> 400 ms -> 2; level 2 -> 800 ms -> 1
    Run w0 = run(sr, 0, 20, 1.0, [&](int, int32_t& l, int32_t& r){ l = r = 1000; });
    Run w1 = run(sr, 1, 20, 1.0, [&](int, int32_t& l, int32_t& r){ l = r = 1000; });
    Run w2 = run(sr, 2, 20, 1.0, [&](int, int32_t& l, int32_t& r){ l = r = 1000; });
    CHECK(w0.windows == 5 && w1.windows == 2 && w2.windows == 1, "sr=%u jendela %u/%u/%u (harus 5/2/1)", sr, w0.windows, w1.windows, w2.windows);
    Run wmin = run(sr, 0, ANA_UNITS_MIN, 1.0, [&](int, int32_t& l, int32_t& r){ l = r = 1; });
    Run wmax = run(sr, 0, ANA_UNITS_MAX, 1.0, [&](int, int32_t& l, int32_t& r){ l = r = 1; });
    CHECK(wmin.windows == 10 && wmax.windows == 4, "interval 100/250 ms: %u/%u jendela", wmin.windows, wmax.windows);
  }
  // Akurasi RMS vs double pada sinyal acak (mirip musik) di semua rate
  { std::mt19937 g(5); std::normal_distribution<double> nd(0, 1500000);
    for (uint32_t sr : srs) { double acc = 0; long cnt = 0; std::vector<int32_t> L, R; for (int n = 0; n < (int)(sr * 0.2); n++) { L.push_back((int32_t)nd(g)); R.push_back((int32_t)nd(g)); }
      for (size_t i = 0; i < L.size(); i++) { acc += (double)L[i] * L[i] + (double)R[i] * R[i]; cnt += 2; }
      double rmsRef = sqrt(acc / cnt) / 256.0;       // skala Q15 (24-bit >> 8)
      Run x = run(sr, 0, 20, 0.2, [&](int n, int32_t& l, int32_t& r){ l = L[n]; r = R[n]; });
      CHECK(fabs(x.r.rmsQ15 - rmsRef) / rmsRef < 0.03, "sr=%u RMS %u vs ref %.0f", sr, x.r.rmsQ15, rmsRef); } }
  // Level decimasi: jumlah frame tersampel = frames / 2^(level+1)
  { for (int lv = 0; lv <= 2; lv++) { g_anaShared.seq.store(0); AnaState a; for (int n = 0; n < 48000; n++) anaFrame(a, 1000, 1000, 48000, (uint8_t)lv, 20, g_anaShared);
      AnaRaw r{}; CHECK(anaRead(g_anaShared, &r, nullptr), "snapshot level %d ada", lv); CHECK(r.sampled == r.frames / (2u << lv), "level %d: sampled=%u frames=%u", lv, r.sampled, r.frames); } }
  // Seqlock: penulis cepat (jendela terpendek), pembaca tidak pernah melihat snapshot robek
  { g_anaShared.seq.store(0); std::atomic<bool> stop{false}; std::atomic<long> torn{0}, ok{0};
    std::thread rd([&]{ while (!stop.load()) { AnaRaw r; if (anaRead(g_anaShared, &r, nullptr)) { ok++;
        if (r.sumLL != r.sumRR || r.sumLR != (int64_t)r.sumLL || r.frames != 4800 || r.sampled != 2400) torn++; } } });
    AnaState a; for (int n = 0; n < 48000 * 200; n++) anaFrame(a, 8192 * 5, 8192 * 5, 48000, 0, ANA_UNITS_MIN, g_anaShared);
    stop = true; rd.join();
    CHECK(torn.load() == 0 && ok.load() > 100, "seqlock: %ld robek dari %ld pembacaan", torn.load(), ok.load()); }
  // Pembaca saat belum ada snapshot
  { g_anaShared.seq.store(0); AnaRaw r; CHECK(!anaRead(g_anaShared, &r, nullptr), "belum ada snapshot -> false"); }
  // Payload
  { AnaResult r{}; r.valid = true; r.rmsQ15 = 0x1234; r.peakQ15 = 0x4000; r.bass = 10; r.mid = 20; r.treble = 30; r.corr127 = -5; r.clip = 2; uint8_t p[ANA_PAYLOAD_LEN];
    anaEncodePayload(r, true, false, 7, p);
    CHECK(p[0] == (ANA_FLAG_ENABLED | ANA_FLAG_CLIP | ANA_FLAG_VALID) && p[1] == 0x34 && p[2] == 0x12 && p[8] == 0xFB && p[10] == 7 && ANA_PAYLOAD_LEN <= 24, "payload"); }
  // ---------- Governor ----------
  { AnaCtl c; anaSetUser(c, true, 20); anaGovEval(c, true, 100, 0, 0);       // prime
    anaGovEval(c, true, 300, 0, 0); CHECK(c.effective() && c.level == 0, "beban rendah: tetap penuh");
    anaGovEval(c, true, 700, 0, 0); CHECK(c.level == 1 && c.effective(), "beban >=65%%: turunkan frekuensi");
    anaGovEval(c, true, 700, 0, 0); CHECK(c.level == 2 && c.effective(), "masih tinggi: level maks");
    anaGovEval(c, true, 700, 0, 0); CHECK(!c.effective() && c.reason == ANA_OFF_LOAD, "level maks masih tinggi: MATI otomatis");
    for (int i = 0; i < 50; i++) { anaGovEval(c, true, 100, 0, 0); }
    CHECK(!c.effective(), "tidak menyala sendiri");
    anaSetUser(c, true, 20); CHECK(c.effective() && c.level == 0 && c.reason == ANA_OFF_NONE, "hanya pengguna yang menyalakan lagi"); }
  { AnaCtl c; anaSetUser(c, true, 20); anaGovEval(c, true, 100, 0, 0); anaGovEval(c, true, 850, 0, 0);
    CHECK(!c.effective() && c.reason == ANA_OFF_LOAD, "beban >=80%%: mati langsung"); }
  { AnaCtl c; anaSetUser(c, true, 20); anaGovEval(c, true, 100, 0, 0); anaGovEval(c, true, 700, 1, 0);
    CHECK(!c.effective() && c.reason == ANA_OFF_LATE, "late frame saat beban tinggi: mati langsung"); }
  { AnaCtl c; anaSetUser(c, true, 20); anaGovEval(c, true, 100, 0, 0); anaGovEval(c, true, 300, 0, 1);
    CHECK(c.effective() && c.level == 1, "underrun saat beban rendah: turunkan dulu");
    anaGovEval(c, true, 300, 0, 2); anaGovEval(c, true, 300, 0, 3); CHECK(!c.effective() && c.reason == ANA_OFF_LATE, "berulang: mati"); }
  { AnaCtl c; anaSetUser(c, false, 20); anaGovEval(c, true, 100, 0, 0); anaGovEval(c, true, 100, 50, 50);
    anaSetUser(c, true, 20); anaGovEval(c, true, 100, 50, 50); CHECK(c.effective(), "kejadian lama saat analyzer mati tidak dituduhkan"); }
  { AnaCtl c; anaSetUser(c, true, 20); anaGovEval(c, true, 100, 0, 0); anaGovEval(c, true, 700, 0, 0); CHECK(c.level == 1, "naik");
    for (int i = 0; i < 9; i++) { anaGovEval(c, true, 100, 0, 0); }
    CHECK(c.level == 1, "histeresis: belum turun setelah 9 evaluasi tenang");
    anaGovEval(c, true, 100, 0, 0); CHECK(c.level == 0, "turun setelah 10 evaluasi tenang"); }
  { AnaCtl c; anaSetUser(c, true, 99); CHECK(c.units == ANA_UNITS_DEFAULT, "interval di luar 100..250 ms diabaikan"); anaSetUser(c, true, 10); CHECK(c.units == 10, "100 ms ok"); }
  REPORT("test_analyzer");
}
