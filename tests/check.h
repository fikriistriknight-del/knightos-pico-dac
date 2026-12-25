// Mini kerangka tes host (tanpa dependensi)
#pragma once
#include <stdio.h>
static int g_fail = 0, g_pass = 0;
#define CHECK(cond, ...) do { if (cond) { g_pass++; } else { g_fail++; printf("  GAGAL %s:%d: %s -- ", __FILE__, __LINE__, #cond); printf(__VA_ARGS__); printf("\n"); } } while (0)
#define REPORT(name) do { printf("%s: %d lolos, %d gagal\n", name, g_pass, g_fail); return g_fail ? 1 : 0; } while (0)
