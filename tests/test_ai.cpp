// Tes Fase 2/3: protokol AI berframe (CRC, ACK/NACK, seq) dan EQ Batch (all-or-nothing, 1 publish).
#include "check.h"
#include "../src/config.h"
#include "../src/dsp_audio.h"
#include "../src/eq_batch.h"
#include "../src/ai_proto.h"
Diag g_diag; SharedAudioState g_shared; SystemConfig g_sysCfg; DapConfig g_activeDap; PresetSlot g_presets[5];
DspPreparedParams g_dspStagingCopy; uint16_t g_bootMhz = 240; uint32_t g_bootKhz = 240000;
uint8_t g_ocDecision = 0; bool g_ocLatchedOff = false;

int main() {
  // ---- CRC & frame ----
  const uint8_t v[] = {'1','2','3','4','5','6','7','8','9'};
  CHECK(aipCrc16(v, 9) == 0x29B1, "CRC16-CCITT-FALSE vektor standar");
  { int bad = 0;
    for (int len = 0; len <= AIP_MAX_PAYLOAD; len++) {
      uint8_t pl[AIP_MAX_PAYLOAD], fr[AIP_MAX_FRAME]; for (int i = 0; i < len; i++) pl[i] = (uint8_t)(i * 37 + len);
      size_t n = aipEncode(AIP_CMD_EQ_BATCH, 77, pl, (uint8_t)len, fr); AipFrame f;
      if (n != (size_t)(7 + len) || aipDecode(fr, n, &f) != AIP_NACK_NONE || f.cmd != AIP_CMD_EQ_BATCH || f.seq != 77 || f.len != len || memcmp(f.pl, pl, len)) bad++;
      // setiap flip satu bit di mana pun HARUS ditolak (CRC mendeteksi semua galat 1-bit)
      for (size_t byte = 0; byte < n; byte++) for (int bit = 0; bit < 8; bit++) { uint8_t c[AIP_MAX_FRAME]; memcpy(c, fr, n); c[byte] ^= (uint8_t)(1 << bit);
        if (aipDecode(c, n, &f) == AIP_NACK_NONE) bad++; }
      // terpotong / kelebihan byte
      if (n > 1 && aipDecode(fr, n - 1, &f) == AIP_NACK_NONE) bad++;
      uint8_t ext[AIP_MAX_FRAME + 1]; memcpy(ext, fr, n); ext[n] = 0; if (aipDecode(ext, n + 1, &f) == AIP_NACK_NONE) bad++;
    }
    CHECK(bad == 0, "roundtrip + semua flip bit + potong/lebih: %d kegagalan", bad); }
  { uint8_t fr[AIP_MAX_FRAME]; uint8_t pl[1] = {0}; AipFrame f;
    aipEncode(1, 0, pl, 0, fr); fr[1] = 9; CHECK(aipDecode(fr, 7, &f) == AIP_NACK_VERSION, "versi salah");
    size_t n = aipEncode(1, 0, pl, 0, fr); fr[0] = 0; CHECK(aipDecode(fr, n, &f) == AIP_NACK_FORMAT, "magic salah");
    CHECK(aipEncode(1, 0, pl, AIP_MAX_PAYLOAD + 1, fr) == 0, "payload terlalu panjang ditolak encoder");
    CHECK(AIP_MAX_FRAME <= 64 && 3 + 2 * AIP_MAX_FRAME < 256, "frame muat FIFO vendor 64 B dan buffer baris 256 B"); }
  { uint8_t b[8]; char h[20];
    const uint8_t d[] = {0x00, 0xA5, 0xFF, 0x10}; aipToHex(d, 4, h);
    CHECK(strcmp(h, "00A5FF10") == 0 && aipFromHex(h, b, 8) == 4 && !memcmp(b, d, 4), "hex roundtrip");
    CHECK(aipFromHex("0", b, 8) == 0 && aipFromHex("ZZ", b, 8) == 0 && aipFromHex("", b, 8) == 0 && aipFromHex("0011223344556677889900", b, 8) == 0, "hex tidak valid / terlalu panjang"); }
  // ---- Seq ----
  { AipSession s; CHECK(aipCheckSeq(s, 200) == AIP_SEQ_NEW, "frame pertama: sinkron ke seq apa pun");
    s.started = true; s.lastSeq = 10;
    CHECK(aipCheckSeq(s, 11) == AIP_SEQ_NEW && aipCheckSeq(s, 10) == AIP_SEQ_DUP && aipCheckSeq(s, 12) == AIP_SEQ_BAD && aipCheckSeq(s, 9) == AIP_SEQ_BAD, "seq baru/duplikat/lompat/mundur");
    s.lastSeq = 255; CHECK(aipCheckSeq(s, 0) == AIP_SEQ_NEW, "wrap 255 -> 0"); }
  // ---- SYNC (Fase 5) ----
  { AipSession s; s.started = true; s.lastSeq = 10; s.lastReplyLen = 5;
    CHECK(aipCheckSeq(s, 200) == AIP_SEQ_BAD, "tanpa SYNC: seq acak ditolak");
    aipSyncSession(s, 200);
    CHECK(s.started && s.lastSeq == 200 && s.lastReplyLen == 0, "SYNC: lastSeq = seq SYNC, balasan cache dibuang");
    CHECK(aipCheckSeq(s, 201) == AIP_SEQ_NEW && aipCheckSeq(s, 200) == AIP_SEQ_DUP && aipCheckSeq(s, 10) == AIP_SEQ_BAD, "setelah SYNC: seq+1 baru, seq sama duplikat, seq lama ditolak");
    CHECK(AIP_CMD_SYNC != AIP_CMD_PING && AIP_CMD_SYNC != AIP_CMD_EQ_BATCH && AIP_CMD_SYNC != AIP_CMD_ANA_GET, "kode SYNC unik"); }
  CHECK(!aipTimedOut(1000, 1000 + AIP_ACK_TIMEOUT_MS - 1) && aipTimedOut(1000, 1000 + AIP_ACK_TIMEOUT_MS), "timeout ACK");
  CHECK(aipTimedOut(0xFFFFFF00u, 0xFFFFFF00u + 400u) , "timeout tahan wrap millis()");

  // ---- Parse dB ketat ----
  { int16_t o; struct { const char* s; bool ok; int16_t v; } t[] = {{"0",1,0},{"3",1,30},{"-3.5",1,-35},{"+12",1,120},{"-12.0",1,-120},{"12.1",1,121},
      {"",0,0},{".5",0,0},{"1.",0,0},{"--1",0,0},{"3.55",0,0},{"1e3",0,0},{"abc",0,0},{"1 2",0,0},{"1234",0,0}};
    int bad = 0; for (auto& c : t) { bool r = eqbParseDb01(c.s, &o); if (r != c.ok || (r && o != c.v)) { bad++; printf("  parse '%s'\n", c.s); } }
    CHECK(bad == 0, "parse dB ketat"); }
  // ---- Batch: all-or-nothing ----
  { const char* ok10[] = {"1","2","3","-1","-2","0","0.5","4","5","-6"}; int16_t out[10]; for (int i = 0; i < 10; i++) out[i] = 7777; int bad;
    CHECK(eqbParseTokens(ok10, 10, false, out, &bad) == EQB_OK && out[0] == 10 && out[6] == 5 && out[9] == -60, "10 valid diterima");
    const char* b1[] = {"1","2","3","-1","-2","0","0.5","4","5","13"}; for (int i = 0; i < 10; i++) out[i] = 7777;
    CHECK(eqbParseTokens(b1, 10, false, out, &bad) == EQB_ERR_RANGE && bad == 9 && out[0] == 7777, "satu di luar rentang -> TOLAK SEMUA, out tak tersentuh");
    const char* b2[] = {"1","2","3","-1","x","0","0.5","4","5","1"};
    CHECK(eqbParseTokens(b2, 10, false, out, &bad) == EQB_ERR_FORMAT && bad == 4 && out[0] == 7777, "format salah -> tolak semua");
    CHECK(eqbParseTokens(ok10, 9, false, out, &bad) == EQB_ERR_COUNT && eqbParseTokens(ok10, 11, false, out, &bad) == EQB_ERR_COUNT, "jumlah != 10"); }
  { int16_t g[10] = {0}; int bad;
    g[3] = 30; CHECK(eqbValidate(g, 10, true, &bad) == EQB_OK, "AI: +3,0 dB boleh");
    g[3] = 31; CHECK(eqbValidate(g, 10, true, &bad) == EQB_ERR_POLICY && bad == 3, "AI: +3,1 dB ditolak kebijakan MODERATE");
    g[3] = -30; CHECK(eqbValidate(g, 10, true, &bad) == EQB_OK, "AI: -3,0 boleh");
    g[3] = -31; CHECK(eqbValidate(g, 10, true, &bad) == EQB_ERR_POLICY, "AI: -3,1 ditolak");
    g[3] = 121; CHECK(eqbValidate(g, 10, true, &bad) == EQB_ERR_RANGE, "di atas batas perangkat -> RANGE");
    g[3] = 100; CHECK(eqbValidate(g, 10, false, &bad) == EQB_OK, "manual: +10 dB boleh (batas perangkat 12)"); }
  // ---- Apply / Restore ----
  { DapConfig c = makeBaseDapConfig(); c.eqGain01dB[2] = 15; c.eqEnabled = true; EqSnapshot prev = {{0}, false, false};
    int16_t g[10] = {10, 0, -5, 0, 0, 0, 0, 0, 0, 20};
    eqbApply(c, g, &prev);
    CHECK(c.eqGain01dB[0] == 10 && c.eqGain01dB[2] == -5 && c.eqGain01dB[9] == 20 && c.eqEnabled && prev.valid && prev.g[2] == 15, "apply + snapshot");
    CHECK(eqbRestore(c, &prev) && c.eqGain01dB[2] == 15 && c.eqGain01dB[0] == 0, "restore");
    CHECK(eqbRestore(c, &prev) && c.eqGain01dB[2] == -5, "restore dua kali = bolak-balik");
    EqSnapshot none = {{0}, false, false}; CHECK(!eqbRestore(c, &none), "restore tanpa snapshot ditolak");
    int16_t z[10] = {0}; eqbApply(c, z, &prev); CHECK(!c.eqEnabled, "semua 0 -> EQ off"); }
  // ---- 1 publish vs 10 publish (seqlock cfgSeq naik 2 per publish) ----
  { g_shared.cfgSeq.store(0); DapConfig c = makeBaseDapConfig(); int16_t g[10] = {10, -20, 30, -40, 50, -60, 70, -80, 90, -100};
    eqbApply(c, g, nullptr); publishDapConfigToCore1(c, 48000);
    CHECK(g_shared.cfgSeq.load() == 2, "EQ Batch = 1 publish (cfgSeq=%u)", g_shared.cfgSeq.load());
    DspPreparedParams one = g_dspStagingCopy;
    g_shared.cfgSeq.store(0); DapConfig d = makeBaseDapConfig();
    for (int i = 0; i < 10; i++) { d.eqGain01dB[i] = g[i]; d.eqEnabled = true; publishDapConfigToCore1(d, 48000); }
    CHECK(g_shared.cfgSeq.load() == 20, "cara lama = 10 publish (cfgSeq=%u)", g_shared.cfgSeq.load());
    bool same = true; for (int i = 0; i < 10; i++) { const auto &a = one.eqCoefs[i], &b = g_dspStagingCopy.eqCoefs[i];
      if (a.b0 != b.b0 || a.b1 != b.b1 || a.b2 != b.b2 || a.a1 != b.a1 || a.a2 != b.a2 || a.active != b.active) same = false; }
    CHECK(same, "koefisien akhir batch identik dengan 10 pembaruan berurutan"); }
  REPORT("test_ai");
}
