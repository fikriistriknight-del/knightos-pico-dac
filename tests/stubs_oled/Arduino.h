// Stub Arduino untuk tes render OLED di host (bukan untuk firmware). Hanya yang dibutuhkan Adafruit_GFX + ui_display.h.
#pragma once
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stddef.h>
#define PROGMEM
#define PSTR(s) (s)
#define pgm_read_byte(addr)   (*(const unsigned char*)(addr))
#define pgm_read_word(addr)   (*(const unsigned short*)(addr))
#define pgm_read_dword(addr)  (*(const unsigned long*)(addr))
#ifndef F_CPU
#define F_CPU 240000000UL
#endif
#define __not_in_flash_func(f) f
#define __dmb() ((void)0)
#define INPUT_PULLUP 2
#define INPUT 0
extern uint32_t g_msNow;                       // jam tiruan, diatur oleh tes
static inline uint32_t millis() { return g_msNow; }
static inline uint32_t micros() { return g_msNow * 1000U; }
static inline void delay(unsigned) {}
static inline void pinMode(int, int) {}
static inline float analogReadTemp() { return 34.0f; }
#include <algorithm>
#include <string>
using std::min; using std::max;
#define radians(deg) ((deg) * 3.14159265358979f / 180.0f)
class String { std::string s_; public: String(const char* c = "") : s_(c) {} const char* c_str() const { return s_.c_str(); } unsigned length() const { return (unsigned)s_.size(); } };
#include "Print.h"
