// Stub EEPROM untuk tes host (bukan untuk firmware): buffer RAM 2048 byte.
#pragma once
#include <stdint.h>
#include <string.h>
struct EEPROMStub {
  uint8_t buf[2048]; int commits = 0;
  EEPROMStub() { memset(buf, 0xFF, sizeof(buf)); }
  void begin(size_t) {}
  bool commit() { commits++; return true; }
  template <typename T> T& get(int a, T& t) { memcpy(&t, buf + a, sizeof(T)); return t; }
  template <typename T> const T& put(int a, const T& t) { memcpy(buf + a, &t, sizeof(T)); return t; }
};
static EEPROMStub EEPROM;
