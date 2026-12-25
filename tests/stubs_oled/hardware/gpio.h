#pragma once
#include <stdint.h>
typedef unsigned int uint;
#define GPIO_IN 0
#define GPIO_OUT 1
static inline void gpio_init(uint) {} static inline void gpio_set_dir(uint, bool) {} static inline void gpio_pull_up(uint) {}
static inline void gpio_put(uint, bool) {} static inline bool gpio_get(uint) { return true; } static inline void busy_wait_us_32(uint32_t) {}
