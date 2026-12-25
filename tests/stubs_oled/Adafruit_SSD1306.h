// Stub SSD1306 untuk tes host: pakai Adafruit_GFX ASLI (teks/bentuk persis seperti firmware), buffer 128x64 satu bit per piksel.
#pragma once
#include <Adafruit_GFX.h>
#define SSD1306_WHITE 1
#define SSD1306_BLACK 0
#define SSD1306_SWITCHCAPVCC 0x02
#define SSD1306_DISPLAYON 0xAF
#define SSD1306_DISPLAYOFF 0xAE
#define SSD1306_SETCONTRAST 0x81
#define SSD1306_CHARGEPUMP 0x8D
#define SSD1306_MEMORYMODE 0x20
class Adafruit_SSD1306 : public Adafruit_GFX {
public:
  uint8_t buf[128 * 64 / 8];
  Adafruit_SSD1306(uint8_t w, uint8_t h, void*, int8_t, uint32_t, uint32_t) : Adafruit_GFX(w, h) { memset(buf, 0, sizeof buf); }
  bool begin(uint8_t, uint8_t) { return true; }
  void clearDisplay() { memset(buf, 0, sizeof buf); }
  uint8_t* getBuffer() { return buf; }
  void drawPixel(int16_t x, int16_t y, uint16_t c) override {
    int16_t t;
    switch (rotation) { case 1: t = x; x = WIDTH - 1 - y; y = t; break; case 2: x = WIDTH - 1 - x; y = HEIGHT - 1 - y; break;
                        case 3: t = x; x = y; y = HEIGHT - 1 - t; break; }
    if (x < 0 || y < 0 || x >= 128 || y >= 64) return;
    if (c) buf[x + (y / 8) * 128] |= (1 << (y & 7)); else buf[x + (y / 8) * 128] &= ~(1 << (y & 7));
  }
  bool px(int x, int y) const { return buf[x + (y / 8) * 128] & (1 << (y & 7)); }
};
