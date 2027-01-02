"""blender -b --python theatre.py -- [name ...]"""
import sys, os, math
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(__file__))
from kit import Model, run, arch, TAU


def stagetower():
    # Painted plywood tower flat. Origin at the front bottom edge centre; 2.8 wide, 6.2 tall, window centred at 4.4.
    m = Model('stagetower', 3); W, H, wy, ww, wh = 2.8, 6.2, 4.4, 1.5, 1.7
    m.jitter = 0.12
    y0, y1 = wy - wh / 2, wy + wh / 2
    rows = 16; bh = (H - 0.5) / rows
    for r in range(rows):
        y = r * bh; n = 4 if r % 2 else 5; x = -W / 2
        for i in range(n):
            bw = W / 4 if (n == 4 or 0 < i < 4) else W / 8
            cx = x + bw / 2; x += bw
            inwin = y + bh > y0 and y < y1 and abs(cx) - bw / 2 < ww / 2
            if inwin:
                # trim blocks around the opening
                a, b = cx - bw / 2, cx + bw / 2
                for (p, q) in ((a, min(b, -ww / 2)), (max(a, ww / 2), b)):
                    if q - p > 0.03: m.box('p#8a7c6c', (p + q) / 2, y, -0.08, q - p - 0.02, bh - 0.02, 0.14, b=0.02)
                continue
            m.box('p#8a7c6c' if m.rnd.random() > 0.2 else 'p#7a7060', cx, y, -0.08 + m.rnd.uniform(-0.01, 0.01), bw - 0.025, bh - 0.025, 0.14, b=0.025)
    m.jitter = 0
    # backing boards around the hole
    for sx in (-1, 1): m.box('w#6a5038', sx * (W / 2 + ww / 2) / 2, 0, -0.17, (W - ww) / 2, H - 0.5, 0.04, b=0)
    m.box('w#6a5038', 0, 0, -0.17, ww, y0, 0.04, b=0); m.box('w#6a5038', 0, y1, -0.17, ww, H - 0.5 - y1, 0.04, b=0)
    # arch surround
    pts = [(px, py + y0, 0.02) for px, py in arch(ww + 0.1, wh + 0.05, 6)]
    m.tube('p#b0a088', [pts[0]] + pts[:1:-1] + [pts[0]], 0.09, n=6, steps=40)
    for sx in (-1, 1):
        m.prism('p#8a7c6c', [(sx * ww / 2, y1), (sx * ww / 2, y1 - ww / 2)] + [(sx * math.cos(a) * ww / 2, y1 - ww / 2 + math.sin(a) * ww / 2) for a in [i * math.pi / 12 for i in range(1, 7)]], 0.12, z=-0.08, b=0)
    m.box('p#b0a088', 0, y0 - 0.12, 0.02, ww + 0.5, 0.14, 0.3)
    for i in range(5): m.box('p#9a8c78', -W / 2 + 0.25 + i * 0.575, H - 0.5, -0.1, 0.42, 0.5, 0.26, b=0.03)
    m.box('p#a89880', 0, H - 0.68, -0.08, W + 0.2, 0.2, 0.3)
    # braces on the back
    for sx in (-1.1, 1.1):
        m.box('w#8a6a48', sx, 0, -0.25, 0.1, H - 0.6, 0.1)
        m.beam('w#8a6a48', (sx, 0, -1.2), (sx, 3.2, -0.25), 0.08)
        m.box('w#8a6a48', sx, 0, -0.7, 0.1, 0.08, 1.1)
    m.box('w#7a5a3a', 0, wy - 1.4, -0.6, 1.6, 0.08, 0.8)
    # ivy
    for i in range(26):
        t = i / 26; m.ball('l#4a6a30', -W / 2 + 0.2 + 0.3 * math.sin(t * 9), 0.2 + t * 3.2, 0.03, 0.13, 0.1, 0.05, n=0, lump=0.3)
    m.save()


def vanity():
    # Broken dressing table with a bulb-ringed mirror. Front faces +Z.
    m = Model('vanity', 5); wood = 'w#5e4030'
    m.box(wood, 0, 0.78, 0, 1.7, 0.07, 0.75, b=0.02)
    for sx in (-1, 1):
        m.box(wood, sx * 0.6, 0.0, 0, 0.45, 0.78, 0.68)
        for k in range(3):
            m.box('w#6e4c38', sx * 0.6, 0.08 + k * 0.23, 0.35, 0.38, 0.19, 0.03, b=0.01); m.ball('m#b08a40', sx * 0.6, 0.17 + k * 0.23, 0.38, 0.025, n=0)
    m.prism(wood, arch(1.3, 1.5, 8), 0.08, y=0.85, z=-0.3, b=0.02)
    m.prism('m#8890a0', arch(1.05, 1.28, 8), 0.04, y=0.95, z=-0.25, b=0)
    pts = arch(1.18, 1.4, 8)
    ring = [(-0.59, 0.2), (-0.59, 0.5), (-0.59, 0.8)] + [(x, y) for x, y in pts[2:] if x < 0][::3] + [(x, y) for x, y in pts[2:] if x >= 0][::3] + [(0.59, 0.5), (0.59, 0.2)]
    for i, (x, y) in enumerate(ring):
        m.ball('E#ffb860' if i % 4 else 'g#605848', x, 0.9 + y, -0.22, 0.045, n=1)
    # clutter: powder puffs, jars, a wig head
    m.cyl('g#c8a0b0', -0.55, 0.85, 0.1, 0.08, 0.08); m.ball('c#f0e0e0', -0.55, 0.95, 0.1, 0.07, 0.04, 0.07, n=1)
    for i, c in enumerate(('#6080a0', '#a06080', '#c0a060')): m.lathe('g' + c, 0.3 + i * 0.12, 0.85, -0.05 + (i % 2) * 0.1, [(0.04, 0), (0.045, 0.1), (0.015, 0.14), (0.015, 0.18)], n=8)
    m.lathe('c#d8c8b0', 0.65, 0.85, 0.15, [(0.08, 0), (0.03, 0.05), (0.03, 0.2)], n=8); m.ball('c#e8c060', 0.65, 1.15, 0.15, 0.12, 0.14, 0.13, n=2, lump=0.15)
    m.box('w#7a5a40', -0.2, 0.85, 0.15, 0.25, 0.03, 0.06, ry=0.4)
    m.save()


def hobby():
    # Hobby horse: grip at origin, head up along +Y.
    m = Model('hobby', 2)
    m.cyl('w#9a7048', 0, -0.7, 0, 0.025, 1.5, n=8)
    m.meta('c#e8e4dc', [(0, 0.85, 0.02, 0.13), ('cap', (0, 0.85, 0.05), (0, 0.72, 0.32), 0.085), ('cap', (0, 0.82, -0.02), (0, 0.62, -0.08), 0.1)], res=0.025)
    for s in (-1, 1):
        m.cyl('c#e0dcd4', s * 0.07, 0.95, -0.02, 0.035, 0.12, r2=0.0, n=6); m.ball('g#111111', s * 0.1, 0.86, 0.1, 0.022, n=1)
        m.tube('c#b02020', [(s * 0.08, 0.72, 0.28), (s * 0.15, 0.5, 0.15), (s * 0.05, 0.35, 0.0)], 0.012, n=4)
    m.torus('c#b02020', 0, 0.74, 0.27, 0.09, 0.015, n=12, m=4, rx=1.1)
    for i in range(8): m.ball('c#c8c0b0', 0, 0.98 - i * 0.05, -0.08 - i * 0.018, 0.04, 0.06, 0.07, n=1, lump=0.3)
    m.save()


run({'stagetower': stagetower, 'vanity': vanity, 'hobby': hobby})
