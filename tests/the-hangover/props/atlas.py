"""Shared painter for label atlases. Each cell is drawn at 2x and its rectangle recorded in <name>.json."""
import os, sys, json, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../render'))
import texlib
from texlib import font, text, GAME, noise, arr, img

HERE = os.path.dirname(os.path.abspath(__file__))


class Atlas:
    def __init__(s, name, W=2048, H=2048):
        s.name, s.W, s.H = name, W, H; s.im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); s.x = s.y = s.row = 0; s.rects = {}; s.cells = []

    def cell(s, key, w, h, bg=(0, 0, 0, 0)):
        def deco(fn): s.cells.append((key, w, h, bg, fn)); return fn
        return deco

    def add(s, key, w, h, fn, bg=(0, 0, 0, 0)): s.cells.append((key, w, h, bg, fn))

    def build(s, q=85):
        pad = 4
        for key, w, h, bg, fn in sorted(s.cells, key=lambda c: -c[2]):
            if s.x + w + pad > s.W: s.x = 0; s.y += s.row + pad; s.row = 0
            assert s.y + h <= s.H, f'{s.name} atlas full at {key}'
            k = 2; im = Image.new('RGBA', (w * k, h * k), bg); d = ImageDraw.Draw(im)
            r = fn(Pen(im, d, w * k, h * k))
            if isinstance(r, Image.Image): im = r
            im = im.resize((w, h), Image.LANCZOS)
            s.im.paste(im, (s.x, s.y))
            s.rects[key] = [(s.x + 1) / s.W, (s.y + 1) / s.H, (s.x + w - 1) / s.W, (s.y + h - 1) / s.H]
            s.x += w + pad; s.row = max(s.row, h)
        a = np.asarray(s.im).astype(np.float32) / 255
        # bleed colour outward a little so edges stay clean
        from scipy import ndimage
        m = a[..., 3] > .3
        idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
        a[..., :3] = np.where(m[..., None], a[..., :3], a[..., :3][idx[0], idx[1]])
        out = os.path.join(GAME, f'assets/props/{s.name}.webp')
        n = texlib.save(a, out, q, alpha_quality=90)
        json.dump(s.rects, open(os.path.join(HERE, f'{s.name}.json'), 'w'), indent=0)
        print(s.name, n // 1024, 'KB, used', s.y + s.row, 'of', s.H)


class Pen:
    def __init__(s, im, d, w, h): s.im, s.d, s.w, s.h = im, d, w, h; s.r = random.Random(w * 7 + h)
    def rect(s, x0, y0, x1, y1, fill=None, outline=None, width=0, r=0):
        b = [x0 * s.w, y0 * s.h, x1 * s.w, y1 * s.h]
        if r: s.d.rounded_rectangle(b, r * min(s.w, s.h), fill=fill, outline=outline, width=int(width))
        else: s.d.rectangle(b, fill=fill, outline=outline, width=int(width))
    def circ(s, x, y, r, fill=None, outline=None, width=0):
        R = r * s.h; s.d.ellipse([x * s.w - R, y * s.h - R, x * s.w + R, y * s.h + R], fill=fill, outline=outline, width=int(width))
    def ell(s, x0, y0, x1, y1, fill=None, outline=None, width=0): s.d.ellipse([x0 * s.w, y0 * s.h, x1 * s.w, y1 * s.h], fill=fill, outline=outline, width=int(width))
    def line(s, pts, fill, width): s.d.line([(x * s.w, y * s.h) for x, y in pts], fill=fill, width=max(1, int(width)), joint='curve')
    def poly(s, pts, fill=None, outline=None): s.d.polygon([(x * s.w, y * s.h) for x, y in pts], fill=fill, outline=outline)
    def text(s, x, y, t, size, fill, kind='bold', anchor='mm', fit=.92, **kw): text(s.d, (x * s.w, y * s.h), t, kind, size * s.h, fill, anchor, s.w * fit, **kw)
    def lines(s, x0, y0, x1, n, gap, fill, th=.012, ragged=.3):
        for i in range(n):
            e = x1 - (x1 - x0) * s.r.random() * ragged; s.rect(x0, y0 + i * gap, e, y0 + i * gap + th, fill)
    def grad(s, c0, c1, horiz=False):
        a, b = np.array(c0, float), np.array(c1, float); t = np.linspace(0, 1, s.w if horiz else s.h)[:, None]
        g = (a + (b - a) * t).astype(np.uint8)
        g = np.broadcast_to(g[None] if horiz else g[:, None], (s.h, s.w, len(c0)))
        s.im.paste(Image.fromarray(np.ascontiguousarray(g)).convert('RGBA'))
    def grain(s, amt=.08, f=8):
        a = np.asarray(s.im).astype(np.float32); n = np.asarray(img(noise(256, f, s.r.randrange(999), 4)).resize((s.w, s.h)), np.float32) / 255
        a[..., :3] *= (1 + (n[..., None] - .5) * 2 * amt); s.im.paste(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)))
    def star(s, x, y, r, n=5, inner=.45, fill='black', rot=-math.pi / 2):
        R = r * s.h; pts = []
        for i in range(n * 2):
            a = rot + i * math.pi / n; k = R if i % 2 == 0 else R * inner; pts.append((x * s.w + k * math.cos(a), y * s.h + k * math.sin(a)))
        s.d.polygon(pts, fill=fill)
