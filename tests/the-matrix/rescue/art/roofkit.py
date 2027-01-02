"""Rooftop furniture shared by roof.py and air.py."""
import math, random
from kit import *

CON = T('concrete', 3, '#e4e8dc'); COND = T('concrete', 3, '#a8aca4')
GALV = T('grime', 2, '#a4aaa8', tag='galv', roughK=0.8); PAINTG = T('grime', 2, '#8c948e'); DARKP = T('grime', 2, '#4a5052')
LOUV = T('louvre', 0.8, '#b0b6b2'); STEEL = P('#9aa09e', 'metal'); DARK = P('#2a2e30', 'rough'); BLACK = P('#121414', 'matte')
WEAR = T('decals', 1, '#ffffff', tag='wear', ao=False, noocc=1, opacity=0.3)
YEL = P('#b89a30', 'satin'); RED = P('#8a2018', 'satin')


def parapet(b, a, c, h=0.9, t=0.4, m=CON, y=0, drop=3):
    """Wall whose inner face runs a->c (x,z); the outside is to the left of travel."""
    prof = [(0, -drop), (0, h - 0.08), (0.05, h - 0.08), (0.05, h), (-t - 0.05, h), (-t - 0.05, h - 0.08), (-t, h - 0.08), (-t, -drop)]
    L = math.dist(a, c); n = max(1, round(L / 3))
    path = [(a[0] + (c[0] - a[0]) * i / n, y, a[1] + (c[1] - a[1]) * i / n) for i in range(n + 1)]
    b.sweep(prof, path, m)
    # flashing and joints
    b.sweep([(0, 0), (0.04, 0), (0.04, 0.02), (0, 0.18)], path, DARKP)
    ang = math.atan2(-(c[1] - a[1]), c[0] - a[0])
    with b.at(a[0], y, a[1], ry=ang):
        for i in range(1, n): b.box(L * i / n, h / 2, 0.003, 0.02, h - 0.1, 0.01, COND.k(0.6), skip='z')


def railing(b, a, c, y=0, h=1.05, m=STEEL, step=2.0, bars=3):
    L = math.dist(a, c); n = max(1, round(L / step))
    for i in range(n + 1):
        x, z = a[0] + (c[0] - a[0]) * i / n, a[1] + (c[1] - a[1]) * i / n
        b.rod((x, y, z), (x, y + h, z), 0.025, m, 6); b.cyl(x, y, z, 0.07, 0.02, m, 8)
    for k in range(bars):
        yy = y + h * (1 - k / bars * 0.9); b.rod((a[0], yy, a[1]), (c[0], yy, c[1]), 0.022 if k == 0 else 0.016, m, 6)


def hvac(b, x, z, sx, sy, sz, y=0, m=PAINTG, fans=2):
    """Packaged air handler with louvred sides and roof fans."""
    with b.at(x, y, z):
        for s in (-1, 1): b.blk(0, 0, s * (sz / 2 - 0.2), sx, 0.15, 0.12, DARK)
        b.box(0, 0.15 + (sy - 0.15) / 2, 0, sx, sy - 0.15, sz, m, bev=0.03)
        hh = sy - 0.5
        for s in (-1, 1):
            n = max(1, round(sx / 1.2))
            for i in range(n):
                w = sx / n; cx = -sx / 2 + w * (i + 0.5)
                b.box(cx, 0.15 + (sy - 0.15) / 2, s * (sz / 2 + 0.005), w - 0.2, hh, 0.02, LOUV if i % 2 == 0 else m.k(0.9))
                if i % 2: b.box(cx + w / 2 - 0.2, sy / 2, s * (sz / 2 + 0.03), 0.03, 0.12, 0.03, DARK)
            b.box(s * (sx / 2 + 0.005), 0.15 + (sy - 0.15) / 2, 0, 0.02, hh, sz - 0.3, LOUV)
        r = min(sz * 0.38, sx / fans * 0.4)
        for i in range(fans):
            cx = -sx / 2 + sx * (i + 0.5) / fans
            b.lathe([(r + 0.05, 0), (r + 0.03, 0.15), (r, 0.15), (r, 0.02)], m, 20, cx, sy, 0)
            b.lathe([(r, 0.03), (0, 0.03)], BLACK, 20, cx, sy, 0)
            for k in range(5):
                with b.at(cx, sy + 0.08, 0, ry=k * 1.2566, rx=0.4): b.box(r * 0.5, 0, 0, r * 0.85, 0.01, r * 0.35, DARK)
            b.cyl(cx, sy, 0, r * 0.18, 0.12, STEEL, 10)
            for k in range(-3, 4):
                o = k * r / 4; l = math.sqrt(max(0, r * r - o * o)); b.box(cx + o, sy + 0.15, 0, 0.012, 0.012, l * 2, STEEL)


def duct(b, pts, w=0.6, h=0.5, m=GALV, y=0):
    """Rectangular duct along a polyline of (x, y, z) with flanges and stands."""
    for i in range(len(pts) - 1):
        a, c = Vector(pts[i]), Vector(pts[i + 1]); d = c - a; L = d.length
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        b.stack.append(b.stack[-1] @ Matrix.Translation(a) @ q.to_matrix().to_4x4())
        b.box(0, 0, L / 2, w, h, L, m)
        n = max(1, int(L / 1.2))
        for k in range(n + 1): b.box(0, 0, L * k / n, w + 0.05, h + 0.05, 0.04, m.k(0.8))
        b.stack.pop()
        if i: b.box(a.x, a.y, a.z, w, h if abs(d.y) < 0.1 else w, w, m, bev=0.05)
        if abs(d.y) < 0.1:
            for k in range(int(L // 2.5) + 1):
                p = a.lerp(c, (k + 0.5) / (int(L // 2.5) + 1))
                if p.y - h / 2 > y + 0.05:
                    b.box(p.x, (y + p.y - h / 2) / 2, p.z, 0.06, p.y - h / 2 - y, 0.06, DARK); b.blk(p.x, y, p.z, 0.3, 0.08, 0.3, COND)


def vent(b, x, z, y=0, r=0.3, h=1.0, m=GALV):
    b.blk(x, y, z, r * 2.6, 0.2, r * 2.6, COND)
    b.cyl(x, y + 0.2, z, r, h, m, 16, caps=False)
    b.lathe([(0, h * 0.95), (r * 1.7, h), (r * 1.7, h + 0.05), (r * 0.6, h + r * 0.8), (0, h + r * 0.9)], m, 16, x, y + 0.2, z)


def gooseneck(b, x, z, y=0, ry=0, s=0.6, m=GALV):
    with b.at(x, y, z, ry=ry):
        b.blk(0, 0, 0, s * 1.3, 0.2, s * 1.3, COND)
        b.blk(0, 0.2, 0, s, s * 1.2, s, m)
        with b.at(0, 0.2 + s * 1.2, 0, ry=-PI / 2):
            prof = [(-s / 2, 0), (s / 2, 0), (s / 2, s * 0.1), (s * 1.1, s * 0.1), (s * 1.1, s * 0.6), (s * 0.6, s * 1.1), (0, s * 1.1), (-s / 2, s * 0.6)]
            b.slab(prof, s, m)
        b.floor(-s * 0.45, s * 0.55, s * 0.45, s * 1.05, 0.2 + s * 1.3 - 0.005, BLACK, down=True)


def pipes(b, pts, n=3, r=0.05, gap=0.16, m=STEEL, axis=(1, 0, 0)):
    for i in range(n):
        o = [(i - (n - 1) / 2) * gap * a for a in axis]
        b.tube(bend([(p[0] + o[0], p[1] + o[1], p[2] + o[2]) for p in pts], 0.2, 4), r, m if i % 2 == 0 else P('#7a6a50', 'rough'), 8)


def mast(b, x, z, h, y=0, w=0.8):
    legs = [(math.cos(a) * w / 2, math.sin(a) * w / 2) for a in (0, 2.094, 4.189)]
    n = int(h / 1.5)
    for i, (lx, lz) in enumerate(legs):
        b.rod((x + lx, y, z + lz), (x + lx * 0.5, y + h, z + lz * 0.5), 0.04, STEEL, 5)
        ox, oz = legs[(i + 1) % 3]
        for k in range(n):
            f0, f1 = k / n, (k + 1) / n; s0, s1 = 1 - f0 / 2, 1 - f1 / 2
            b.rod((x + lx * s0, y + h * f0, z + lz * s0), (x + ox * s1, y + h * f1, z + oz * s1), 0.015, STEEL, 4, False)
    for a in range(3):
        with b.at(x, y + h - 1.5, z, ry=a * 2.094): b.box(0, 0, 0.5, 0.3, 1.6, 0.12, P('#c8ccc8', 'satin'), bev=0.02)
    b.rod((x, y + h, z), (x, y + h + 3, z), 0.03, STEEL, 5)
    b.ball(x, y + h + 3, z, 0.12, P('#ff2010', 'glow'), 8)


def dish(b, x, z, y=0, ry=0, r=1.0):
    with b.at(x, y, z, ry=ry):
        b.blk(0, 0, 0, 0.8, 0.2, 0.8, COND); b.cyl(0, 0.2, 0, 0.07, 1.2, STEEL, 8)
        with b.at(0, 1.5, 0, rx=0.9):
            prof = [(r * i / 6, 0.35 * r * (i / 6) ** 2) for i in range(7)]
            b.lathe(prof[::-1], P('#c4c8c4', 'satin'), 20); b.lathe([(a, c - 0.03) for a, c in prof], P('#a0a4a0', 'satin'), 20)
            b.rod((0, 0, -r), (0, r * 0.8, 0), 0.02, STEEL, 5); b.cyl(0, r * 0.75, 0, 0.06, 0.15, DARK, 8)


def crate(b, x, z, y=0, ry=0, s=(1.1, 0.5, 0.6), m=P('#3e4636', 'satin')):
    with b.at(x, y, z, ry=ry):
        b.blk(0, 0, 0, s[0], s[1], s[2], m, bev=0.02); b.blk(0, s[1] * 0.75, 0, s[0] + 0.03, 0.05, s[2] + 0.03, m.k(0.8))
        for k in (-0.3, 0.3): b.box(k * s[0], s[1] * 0.72, s[2] / 2 + 0.02, 0.06, 0.12, 0.03, STEEL)
        b.box(0, s[1] * 0.4, s[2] / 2 + 0.003, s[0] * 0.4, 0.08, 0.005, P('#b8b8a0', 'matte'))


def drain(b, x, z, y=0):
    b.box(x, y + 0.004, z, 0.5, 0.008, 0.5, BLACK, skip='y')
    for k in range(7): b.box(x - 0.21 + k * 0.07, y + 0.01, z, 0.03, 0.01, 0.48, DARK, skip='y')


def steeldoor(b, w, h, m=DARKP, mesh=False):
    """Door leaf hinged at the origin, extending along +X."""
    if mesh:
        for (x, y, sx, sy) in ((0.05, h / 2, 0.1, h), (w - 0.05, h / 2, 0.1, h), (w / 2, 0.1, w, 0.2), (w / 2, h - 0.05, w, 0.1), (w / 2, 1.05, w, 0.12)): b.box(x, y, 0, sx, sy, 0.05, m)
        for i in range(1, int(w / 0.08)): b.box(i * 0.08, h / 2, 0, 0.012, h - 0.2, 0.012, STEEL, skip='yY')
        for j in range(1, int(h / 0.08)): b.box(w / 2, j * 0.08, 0, w - 0.1, 0.012, 0.012, STEEL, skip='xX')
    else:
        b.box(w / 2, h / 2, 0, w, h, 0.06, m, bev=0.01)
        for s in (-1, 1):
            b.box(w / 2, 0.15, s * 0.032, w - 0.1, 0.25, 0.006, STEEL)
            b.box(w / 2, h * 0.72, s * 0.032, w * 0.5, 0.4, 0.008, LOUV)
        b.rod((0.15, 1.02, -0.09), (w - 0.15, 1.02, -0.09), 0.02, STEEL, 8)
    for s in (-1, 1): b.box(w - 0.12, 1.02, s * 0.06, 0.14, 0.03, 0.03, STEEL, bev=0.008)
    for y in (0.3, h / 2, h - 0.3): b.cyl(0, y, 0, 0.02, 0.14, STEEL, 6)


def weather(b, x0, z0, x1, z1, y, n, seed=1):
    r = random.Random(seed)
    for i in range(n):
        c = r.choice([9, 12, 7, 10, 12, 7]); s = r.uniform(1.5, 5) if c != 10 else r.uniform(1, 2.5)
        m = WEAR
        b.fdecal(c, r.uniform(x0, x1), y + 0.006 + i * 0.0002, r.uniform(z0, z1), s, s * r.uniform(0.6, 1.2), r.random() * 6.28, m)
