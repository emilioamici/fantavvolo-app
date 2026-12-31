#!/usr/bin/env python3
"""Genera le icone: la mascotte della pallavolo su sfondo blu.
Per cambiare mascotte: sostituisci MASCOT (figura intera) e FACE (favicon), poi `python3 scripts/gen-icons.py` (serve Pillow)."""
from PIL import Image, ImageDraw
import pathlib

root = pathlib.Path(__file__).resolve().parent.parent
MASCOT = Image.open(root / 'public/brand/mascot-volley.webp').convert('RGBA')
FACE = Image.open(root / 'public/brand/mascot-volley-face.webp').convert('RGBA')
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

def icon(size, rounded, scale):
    im = background(size, rounded); m = fit(MASCOT, size * scale)
    x = (size - m.width) // 2; y = (size - m.height) // 2
    im.alpha_composite(m, (x, y))
    return im

def favicon(size):
    im = background(size, True); f = fit(FACE, size * 0.86)
    im.alpha_composite(f, ((size - f.width) // 2, (size - f.height) // 2)); return im

for name, im in {'icon-192': icon(192, True, 0.86), 'icon-512': icon(512, True, 0.86), 'icon-maskable-512': icon(512, False, 0.68),
                 'apple-touch-icon': icon(180, False, 0.84), 'favicon-64': favicon(64)}.items():
    im.save(root / f'public/icons/{name}.png', optimize=True)
