#!/usr/bin/env python3
"""Genera le icone: la mascotte che corre su sfondo blu, con un pallone da pallavolo.
Per cambiare mascotte: sostituisci MASCOT (figura intera) e FACE (favicon), poi `python3 scripts/gen-icons.py` (serve Pillow)."""
from PIL import Image, ImageDraw
import math, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
MASCOT = Image.open(root / 'public/brand/mascot-corsa.webp').convert('RGBA')
FACE = Image.open(root / 'public/brand/mascot-corsa-face.webp').convert('RGBA')
TOP, BOTTOM = (43, 120, 214), (13, 71, 150)

def fit(img, height):
    return img.resize((round(img.width * height / img.height), round(height)), Image.LANCZOS)

def background(size, rounded):
    im = Image.linear_gradient('L').resize((size, size))
    im = Image.composite(Image.new('RGB', (size, size), BOTTOM), Image.new('RGB', (size, size), TOP), im).convert('RGBA')
    if rounded:
        mask = Image.new('L', (size * 4, size * 4), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, size * 4 - 1, size * 4 - 1], radius=int(size * 4 * 0.22), fill=255)
        im.putalpha(mask.resize((size, size), Image.LANCZOS))
    return im

def ball(d):
    """Pallone bianco, giallo e azzurro: tre spicchi a girandola, ognuno diviso da una cucitura."""
    n = d * 4; r = n / 2; px = []
    colors = [(255, 255, 255), (255, 200, 40), (120, 190, 255)]; ink = (20, 24, 32); w = 0.05
    for y in range(n):
        for x in range(n):
            u, v = (x + .5 - r) / r, (y + .5 - r) / r; q = math.hypot(u, v)
            if q > 1: px.append((0, 0, 0, 0)); continue
            a = (math.degrees(math.atan2(v, u)) + 90 - 55 * q) % 360; s = a % 120
            seam = math.radians(min(s, 120 - s)) * q < w / 2 or (q > 0.38 and abs(math.radians(s - 60)) * q < w / 2)
            px.append((ink if q > 1 - w or seam else colors[int(a // 120)]) + (255,))
    im = Image.new('RGBA', (n, n)); im.putdata(px)
    return im.resize((d, d), Image.LANCZOS)

def icon(size, rounded, scale):
    im = background(size, rounded); m = fit(MASCOT, size * scale)
    x = round(size * 0.45 - m.width / 2); y = (size - m.height) // 2
    im.alpha_composite(m, (x, y))
    b = ball(round(size * scale * 0.3)); im.alpha_composite(b, (round(size * (0.5 + scale * 0.17)), round(size * (0.5 - scale * 0.46))))
    return im

def favicon(size):
    im = background(size, True); f = fit(FACE, size * 0.86)
    im.alpha_composite(f, ((size - f.width) // 2, (size - f.height) // 2)); return im

for name, im in {'icon-192': icon(192, True, 0.82), 'icon-512': icon(512, True, 0.82), 'icon-maskable-512': icon(512, False, 0.64),
                 'apple-touch-icon': icon(180, False, 0.8), 'favicon-64': favicon(64)}.items():
    im.save(root / f'public/icons/{name}.png', optimize=True)
