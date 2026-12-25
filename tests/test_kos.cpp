#include <cstdio>
#include <cassert>
#include "../src/kos_logic.h"
int main() {
  assert(!kosSafeBoot(0) && !kosSafeBoot(2) && kosSafeBoot(3));
  assert(kosPermille(0, 0) == 0 && kosPermille(250, 1000) == 250 && kosPermille(2000, 1000) == 1000);
  printf("test_kos OK\n");
}
