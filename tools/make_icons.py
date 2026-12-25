#!/usr/bin/env python3
"""Membuat ikon PWA Knight-DAC (PNG) dari geometri yang sama dengan ikon SVG lama. Jalankan dari akar repo:  python3 tools/make_icons.py
Butuh Pillow. Keluaran: icon-192.png, icon-512.png, icon-maskable-192.png, icon-maskable-512.png.
Ikon 'maskable' penuh-tepi (latar hitam sampai ke tepi) dan isinya diperkecil ke zona aman (lingkaran 80% tengah) supaya tidak terpotong topeng OS."""
import os, sys
from PIL import Image, ImageDraw

SS = 4  # supersampling untuk tepi halus
# koordinat dalam kanvas 192x192
ANY_K = [(52, 44), (74, 44), (74, 88), (118, 44), (146, 44), (96, 94), (148, 148), (120, 148), (74, 100), (74, 148), (52, 148)]
MASK_K = [(64, 58), (80, 58), (80, 90), (112, 58), (133, 58), (96, 95), (134, 134), (113, 134), (80, 99), (80, 134), (64, 134)]


def render(size, maskable):
    n = size * SS
    img = Image.new('RGB', (n, n), (0, 0, 0))
    d = ImageDraw.Draw(img)
    s = n / 192.0
    if maskable:
        k = 0.85                                   # skala isi terhadap pusat: sudut bingkai tetap di dalam lingkaran aman 40%
        f = lambda p: ((96 + (p[0] - 96) * k) * s, (96 + (p[1] - 96) * k) * s)
        frame, w = (34, 34, 158, 158), 6 * k
        poly = [f(p) for p in MASK_K]
    else:
        f = lambda p: (p[0] * s, p[1] * s)
        frame, w = (12, 12, 180, 180), 8
        poly = [f(p) for p in ANY_K]
    x0, y0 = f((frame[0], frame[1])); x1, y1 = f((frame[2], frame[3]))
    sw = w * s
    d.rectangle([x0 - sw / 2, y0 - sw / 2, x1 + sw / 2, y1 + sw / 2], fill=(255, 255, 255))      # bingkai: stroke berpusat pada garis
    d.rectangle([x0 + sw / 2, y0 + sw / 2, x1 - sw / 2, y1 - sw / 2], fill=(0, 0, 0))
    d.polygon(poly, fill=(255, 255, 255))
    return img.resize((size, size), Image.LANCZOS)


def main():
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
    for size in (192, 512):
        render(size, False).save(os.path.join(out, 'icon-%d.png' % size), optimize=True)
        render(size, True).save(os.path.join(out, 'icon-maskable-%d.png' % size), optimize=True)
        print('ok', size)


if __name__ == '__main__':
    sys.exit(main())
