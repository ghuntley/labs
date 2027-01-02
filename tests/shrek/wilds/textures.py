"""Tileable coin-heap texture for Dragon's hoard. python3 tests/shrek/wilds/textures.py (needs Pillow and numpy)"""
import os, sys, math, random
sys.path.insert(0, '/tmp/py')
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

OUT = os.path.join(os.path.dirname(__file__), '..', '..', '..', 'games', 'shrek', 'assets', 'wilds', 'tex')
os.makedirs(OUT, exist_ok=True)
R = random.Random(5); S = 512
col = Image.new('RGB', (S, S), (90, 55, 15)); hgt = Image.new('L', (S, S), 0)
dc, dh = ImageDraw.Draw(col), ImageDraw.Draw(hgt)
for i in range(900):
    x, y, r = R.uniform(0, S), R.uniform(0, S), R.uniform(11, 17); sq = R.uniform(.55, 1); k = R.uniform(.75, 1.15); base = int(60 + 150 * i / 900)
    c = tuple(min(255, int(v * k)) for v in (235, 175, 60))
    for ox in (-S, 0, S):
        for oy in (-S, 0, S):
            X, Y = x + ox, y + oy
            if X < -20 or Y < -20 or X > S + 20 or Y > S + 20: continue
            box = lambda q, d=0: (X - r * q, Y - r * q * sq + d, X + r * q, Y + r * q * sq + d)
            dc.ellipse(box(1.05, 3), fill=(70, 40, 10)); dc.ellipse(box(1), fill=c)
            dc.ellipse(box(.72), outline=tuple(int(v * .7) for v in c), width=2)
            dh.ellipse(box(1), fill=base); dh.ellipse(box(.7), fill=max(0, base - 12))
h = np.asarray(hgt.filter(ImageFilter.GaussianBlur(1.2)), float) / 255
dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 6; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 6
n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
col.save(os.path.join(OUT, 'coins.webp'), quality=85)
Image.fromarray(((n * .5 + .5) * 255).astype('uint8')).save(os.path.join(OUT, 'coins_n.webp'), quality=85)
r = np.stack([h * 255, 90 + (1 - h) * 90, np.full_like(h, 255)], -1).astype('uint8')
Image.fromarray(r).save(os.path.join(OUT, 'coins_r.webp'), quality=85)
