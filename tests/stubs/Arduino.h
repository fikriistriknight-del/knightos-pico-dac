// Stub Arduino.h minimal untuk tes host (bukan untuk firmware).
#pragma once
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define PROGMEM
#ifndef F_CPU
#define F_CPU 240000000UL
#endif
#define __not_in_flash_func(f) f
#define __dmb() ((void)0)
static inline uint32_t millis() { return 0; }
static inline uint32_t micros() { return 0; }
