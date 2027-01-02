"""Rooftop atlas for the procedural downtown: 4 x 4 complete roofs, each mapped onto one building.
PYTHONPATH=/tmp/py python3 tests/the-matrix/finale/art/tex_city.py"""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *

T = 256
BASES = ['#6e6a62', '#8a8478', '#4e4c48', '#a49c8c', '#7a6a5a', '#5e625e', '#948a78', '#6a5e54',
         '#b0a898', '#585450', '#7e7a70', '#8c7c68', '#646058', '#9a9488', '#746e66', '#5a5a56']


def g(v, warm=0.0):
    v = int(np.clip(v, 0, 255)); return (int(np.clip(v + warm, 0, 255)), v, int(np.clip(v - warm * 1.3, 0, 255)))


def roof(i):
    R = rng(100 + i); base = hexc(BASES[i]) * 255
    n1 = fbm(T, 4, 5, 300 + i); n2 = fbm(T, 32, 3, 400 + i)
    c = base[None, None, :] * (0.78 + 0.35 * n1 + 0.18 * (n2 - 0.5))[..., None]
    im = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    L = base.mean(); kind = i % 8
    sh = (14, 10)  # painted contact shadow for small clutter

    def box(x, y, w, h, v, s=1.0, warm=6):
        d.rectangle([x + sh[0] * s * .5, y + sh[1] * s * .5, x + w + sh[0] * s * .5, y + h + sh[1] * s * .5], fill=g(L * .35))
        d.rectangle([x, y, x + w, y + h], fill=g(v, warm), outline=g(v * .7, warm))

    def fan(x, y, r, v=150):
        box(x - r - 3, y - r - 3, 2 * r + 6, 2 * r + 6, v, .8)
        d.ellipse([x - r, y - r, x + r, y + r], fill=g(40), outline=g(v * 1.1))
        d.line([x - r, y, x + r, y], fill=g(90)); d.line([x, y - r, x, y + r], fill=g(90))

    # membrane seams and patches
    step = int(R.integers(10, 22))
    for k in range(0, T, step):
        if i % 2: d.line([k, 0, k, T], fill=g(L * .9, 4))
        else: d.line([0, k, T, k], fill=g(L * .9, 4))
    for _ in range(int(R.integers(2, 6))):
        x, y = R.integers(10, 200, 2); w, h = R.integers(20, 80, 2); d.rectangle([x, y, x + w, y + h], fill=g(L * R.uniform(.7, 1.25), 6))
    if kind == 0:  # rows of plant
        for r in range(3):
            for k in range(4): fan(50 + k * 34, 60 + r * 60, 11)
        d.rectangle([30, 40, 36, 220], fill=g(170))
    elif kind == 1:  # skylight grid
        for r in range(4):
            for k in range(5):
                x, y = 36 + k * 38, 40 + r * 46; box(x, y, 26, 30, 190, .5); d.rectangle([x + 4, y + 4, x + 22, y + 26], fill=(58, 66, 68))
    elif kind == 2:  # ducts
        for _ in range(5):
            x, y = R.integers(30, 200, 2); l = int(R.integers(60, 160))
            box(x, y, l if R.random() < .5 else 9, 9, 165, .5); box(x, y, 9, l, 165, .5)
        for _ in range(4): fan(int(R.integers(40, 210)), int(R.integers(40, 210)), int(R.integers(8, 14)))
    elif kind == 3:  # helipad
        d.ellipse([48, 48, 208, 208], fill=g(70), outline=(200, 190, 160), width=5)
        d.rectangle([100, 90, 112, 166], fill=(210, 205, 190)); d.rectangle([144, 90, 156, 166], fill=(210, 205, 190)); d.rectangle([100, 122, 156, 134], fill=(210, 205, 190))
    elif kind == 4:  # ribbed metal roof
        for k in range(12, T - 12, 6): d.line([k, 12, k, T - 12], fill=g(L * 1.15, 4), width=2)
        d.rectangle([12, 124, T - 12, 132], fill=g(L * 1.3, 4))
        for k in range(4): box(40 + k * 48, 60, 14, 40, 200, .4)
    elif kind == 5:  # light well
        d.rectangle([80, 70, 176, 186], fill=g(22)); d.polygon([(80, 70), (176, 70), (160, 96), (104, 96), (104, 170), (80, 186)], fill=g(L * .8, 8))
        d.rectangle([76, 66, 180, 190], outline=g(L * 1.3, 6), width=4)
        for _ in range(6): box(int(R.integers(20, 220)), int(R.choice([24, 204])), 16, 20, 160, .5)
    elif kind == 6:  # solar or louvre rows
        for r in range(6):
            y = 34 + r * 32; box(36, y, 180, 18, 150, .5); d.rectangle([38, y + 2, 214, y + 16], fill=(50, 56, 62))
            for k in range(38, 214, 22): d.line([k, y + 2, k, y + 16], fill=(110, 112, 112))
    else:  # scattered vents
        for _ in range(16):
            x, y = R.integers(24, 220, 2); s = int(R.integers(6, 22)); box(int(x), int(y), s, int(s * R.uniform(.7, 1.6)), R.uniform(110, 210), .6)
    if kind in (0, 2, 7, 5):
        for _ in range(8):
            x, y = R.integers(20, 230, 2); box(int(x), int(y), 7, 7, R.uniform(120, 200), .4)
    # parapet
    d.rectangle([0, 0, T - 1, T - 1], outline=g(min(235, L * 1.45 + 30), 8), width=7)
    d.rectangle([7, 7, T - 8, T - 8], outline=g(L * .55, 4), width=3)
    a = arr(im); a = a * (0.85 + 0.25 * fbm(T, 6, 4, 500 + i))[..., None]
    return a


def atlas():
    A = np.zeros((T * 4, T * 4, 3), np.float32)
    for i in range(16): A[(i // 4) * T:(i // 4 + 1) * T, (i % 4) * T:(i % 4 + 1) * T] = roof(i)
    save('roofs_c', A, 78)


def sprawl(n=1024):
    """Tileable top-down sprawl for the ground beyond the modelled city."""
    R = rng(9); im = Image.new('RGB', (n, n), (44, 42, 40)); d = ImageDraw.Draw(im)
    C = 8; s = n // C
    for i in range(C):
        for j in range(C):
            x0, y0 = i * s + 8, j * s + 8; w = s - 16
            d.rectangle([x0 - 3, y0 - 3, x0 + w + 3, y0 + w + 3], fill=(78, 74, 68))
            k = int(R.integers(2, 5)); m = int(R.integers(2, 4))
            for a in range(k):
                for b in range(m):
                    bx, by, bw, bh = x0 + a * w // k, y0 + b * w // m, w // k - 2, w // m - 2
                    v = R.uniform(60, 150)
                    d.rectangle([bx + 5, by + 4, bx + bw + 5, by + bh + 4], fill=(26, 26, 24))
                    d.rectangle([bx, by, bx + bw, by + bh], fill=g(v, R.uniform(0, 12)), outline=g(v * 1.2, 8))
                    if R.random() < .6: d.rectangle([bx + bw // 3, by + bh // 3, bx + bw // 2 + 3, by + bh // 2 + 3], fill=g(v * 1.3))
    a = arr(im) * (0.8 + 0.4 * fbm(n, 4, 4, 77))[..., None]
    save('sprawl_c', a, 72)


if __name__ == '__main__':
    atlas(); sprawl()
    man = {}
    for f in sorted(os.listdir(OUT)):
        if f.endswith('.webp'): b, s = f[:-5].rsplit('_', 1); man[b] = man.get(b, '') + s
    p = os.path.join(HERE, '../../../../games/the-matrix/acts/finale/view/tex.js')
    open(p, 'w').write('// Generated by tests/the-matrix/finale/art/tex_world.py: maps shipped per texture.\nexport const TEX = ' + json.dumps(man) + ';\n')
