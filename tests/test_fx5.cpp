#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include "../src/fx5.h"
int main() {
  Fx5State f; int32_t l = 1234567, r = -7654321;
  f.process(l, r, true, 30);
  assert(l == 1234567 && r == -7654321);          // semua mati = tidak berubah
  g_fx5Bits = FX5_MONO; l = 4000; r = 2000; f.process(l, r, false, 100); assert(l == 3000 && r == 3000);
  g_fx5Bits = FX5_AVOL; Fx5State a; int32_t pk = 0;
  for (int i = 0; i < 480000; i++) { l = r = (i & 32) ? (1 << 22) : -(1 << 22); a.process(l, r, false, 100); pk = abs(l); }
  assert(pk > (1 << 23) && pk <= (int32_t)((1 << 22) * 2.82));   // naik, tapi dibatasi +9 dB
  g_fx5Bits = 63; Fx5State x;
  for (int i = 0; i < 200000; i++) { l = r = (i & 64) ? 134217727 : -134217728; x.process(l, r, true, 0); assert(l <= 134217727 && l >= -134217728); }
  g_fx5Bits = 0;
  for (uint32_t m = GEN_PINK; m <= GEN_PHASE; m++) {
    Fx5State s; g_fx5Gen = m; int32_t top = 0;
    for (int i = 0; i < 960000; i++) { s.process(l, r, false, 100); if (abs(l) > top) top = abs(l); if (abs(r) > top) top = abs(r); }
    printf("gen %u puncak %.3f FS\n", m, top / 134217728.0);
    assert(top > (1 << 19) && top < (1 << 25));    // terdengar, tapi di bawah -12 dB
  }
  Fx5State t; g_fx5Gen = GEN_L; for (int i = 0; i <= 2880000; i++) t.process(l, r, false, 100);
  assert(g_fx5Gen == GEN_OFF);                      // mati sendiri 60 dtk
  puts("test_fx5 LOLOS");
}
