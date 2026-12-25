// Menghasilkan vektor frame dari implementasi C++ (ai_proto.h/analyzer.h) untuk tes interop JS: tests/test_ai_center.js
#include <stdio.h>
#include <stdint.h>
#include "../src/ai_proto.h"
#include "../src/analyzer.h"
AnaCtl g_anaCtl;
int main() {
  struct { uint8_t cmd, seq, len; } t[] = {{AIP_CMD_PING,0,0},{AIP_CMD_SYNC,200,0},{AIP_CMD_EQ_BATCH,1,10},{AIP_CMD_EQ_BATCH,255,10},{AIP_CMD_ANA_CFG,7,2},{AIP_CMD_ACK,9,1},{AIP_CMD_NACK,3,2}};
  for (auto& c : t) {
    uint8_t pl[AIP_MAX_PAYLOAD], fr[AIP_MAX_FRAME];
    for (int i = 0; i < c.len; i++) pl[i] = (uint8_t)(i * 29 + c.cmd + 130);
    size_t n = aipEncode(c.cmd, c.seq, pl, c.len, fr); char h[3 + 2 * AIP_MAX_FRAME + 1]; aipToHex(fr, n, h);
    printf("FRAME %s\n", h);
  }
  AnaResult r{}; r.valid = true; r.rmsQ15 = 0x1234; r.peakQ15 = 0x4000; r.bass = 100; r.mid = 90; r.treble = 65; r.corr127 = -64; r.clip = 3;
  uint8_t p[ANA_PAYLOAD_LEN]; anaEncodePayload(r, true, false, 42, p);
  char h[2 * ANA_PAYLOAD_LEN + 1]; aipToHex(p, ANA_PAYLOAD_LEN, h); printf("ANA %s\n", h);
  return 0;
}
