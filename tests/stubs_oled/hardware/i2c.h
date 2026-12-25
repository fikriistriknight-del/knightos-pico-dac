#pragma once
#include <stdint.h>
#include <stddef.h>
struct i2c_inst_t { int dummy; };
static i2c_inst_t i2c0_inst; static i2c_inst_t* const i2c0 = &i2c0_inst;
extern int g_i2cWrites;
static inline int i2c_write_timeout_us(i2c_inst_t*, uint8_t, const uint8_t*, size_t n, bool, uint32_t) { g_i2cWrites++; return (int)n; }
static inline unsigned i2c_set_baudrate(i2c_inst_t*, unsigned b) { return b; }
