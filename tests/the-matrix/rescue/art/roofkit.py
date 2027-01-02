"""Rooftop furniture shared by roof.py and air.py."""
import math, random
from kit import *

CON = T('concrete', 3, '#e4e8dc'); COND = T('concrete', 3, '#a8aca4')
GALV = T('galv', 2, '#b4bab8'); PAINTG = T('grime', 2, '#8c948e'); DARKP = T('grime', 2, '#4a5052')
LOUV = T('louvre', 0.8, '#b0b6b2'); STEEL = P('#9aa09e', 'metal'); DARK = P('#2a2e30', 'rough'); BLACK = P('#121414', 'matte')
WEAR = T('decals', 1, '#ffffff', tag='wear', ao=False, noocc=1, opacity=0.4)
YEL = P('#b89a30', 'satin'); RED = P('#8a2018', 'satin')
SOFT = T('marks', 1, '#ffffff', tag='soft', ao=False, noocc=1, opacity=0.6)


def near(b): return b.cur == 'static'


def parapet(b, a, c, h=0.9, t=0.4, m=CON, y=0, drop=3):
    """Wall whose inner face runs a->c (x,z); the outside is to the left of travel."""
    e = 0.015
    prof = [(0, -drop), (0, h - 0.08), (0.05 - e, h - 0.08), (0.05, h - 0.08 + e), (0.05, h - e), (0.05 - e, h), (-t - 0.05 + e, h), (-t - 0.05, h - e), (-t - 0.05, h - 0.08), (-t, h - 0.08), (-t, -drop)]
    L = math.dist(a, c); n = max(1, round(L / 3))
    path = [(a[0] + (c[0] - a[0]) * i / n, y, a[1] + (c[1] - a[1]) * i / n) for i in range(n + 1)]
    b.sweep(prof, path, m)
    # flashing and joints
    b.sweep([(0, 0), (0.04, 0), (0.04, 0.02), (0, 0.18)], path, DARKP)
    ang = math.atan2(-(c[1] - a[1]), c[0] - a[0])
    with b.at(a[0], y, a[1], ry=ang):
        r = random.Random(int(a[0] * 13 + a[1] * 7))
        for i in range(1, n):
            b.box(L * i / n, h / 2, 0.003, 0.02, h - 0.1, 0.01, COND.k(0.6), skip='z')
            b.box(L * i / n, h + 0.002, -t / 2, 0.06, 0.006, t + 0.1, COND.k(0.75), skip='y')   # coping joint cover
        for i in range(n):
            u = L * (i + 0.5) / n
            k = r.random()
            if k < 0.35: b.mark('rust', u + r.uniform(-0.8, 0.8), h - 0.4, 0.006, 0.9, 0.6, SOFT)
            elif k < 0.6: b.mark('crack', u + r.uniform(-0.6, 0.6), h * 0.55, 0.006, 1.2, 0.5, SOFT)
            if r.random() < 0.5: b.mark('moss', u + r.uniform(-0.5, 0.5), 0.3, 0.008, 2.2, 0.5, SOFT)


def railing(b, a, c, y=0, h=1.05, m=STEEL, step=2.0, bars=3):
    L = math.dist(a, c); n = max(1, round(L / step))
    for i in range(n + 1):
        x, z = a[0] + (c[0] - a[0]) * i / n, a[1] + (c[1] - a[1]) * i / n
        b.rod((x, y, z), (x, y + h, z), 0.025, m, 6); b.cyl(x, y, z, 0.07, 0.02, m, 8)
        if near(b):
            with b.fine(): b.ball(x, y + h, z, 0.032, m, 6); b.cyl(x, y + 0.02, z, 0.035, 0.04, m, 6, caps=False)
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
                if near(b):
                    cy = 0.15 + (sy - 0.15) / 2; pw = w - 0.2
                    with b.at(cx, cy, s * sz / 2, ry=0 if s > 0 else PI):
                        if i % 2:
                            b.mark('warning', -pw * 0.2, hh * 0.22, 0.018, min(0.22, hh * 0.4))
                            b.mark('rust', 0, -hh * 0.2, 0.018, pw * 0.8, hh * 0.6, SOFT)
                        with b.fine():
                            for k in (-1, 1):
                                b.box(0, k * hh / 2, 0.015, pw + 0.04, 0.03, 0.03, m.k(0.8)); b.box(k * pw / 2, 0, 0.015, 0.03, hh, 0.03, m.k(0.8))
                            if i % 2:
                                for k in (-0.3, 0.3): b.box(-pw / 2 + 0.01, k * hh, 0.03, 0.03, 0.08, 0.03, STEEL)
            b.box(s * (sx / 2 + 0.005), 0.15 + (sy - 0.15) / 2, 0, 0.02, hh, sz - 0.3, LOUV)
            if near(b):
                with b.fine(), b.at(s * sx / 2, 0.15 + (sy - 0.15) / 2, 0, ry=s * PI / 2):
                    for k in (-1, 1): b.box(0, k * hh / 2, 0.015, sz - 0.26, 0.03, 0.03, m.k(0.8)); b.box(k * (sz / 2 - 0.15), 0, 0.015, 0.03, hh, 0.03, m.k(0.8))
        if near(b):
            with b.fine():
                b.box(0, sy - 0.01, 0, sx + 0.04, 0.04, sz + 0.04, m.k(0.85))   # drip edge
                for i in (-1, 1):
                    for j in (-1, 1): b.box(i * (sx / 2), 0.15 + (sy - 0.15) / 2, j * (sz / 2), 0.05, sy - 0.17, 0.05, m.k(0.8))
                    b.box(i * (sx / 2 - 0.15), sy + 0.03, sz / 2 - 0.08, 0.08, 0.06, 0.02, STEEL)   # lifting lug
                # isolator switch and conduit
                b.box(sx / 2 - 0.06, 0.5, sz / 2 + 0.04, 0.1, 0.16, 0.08, DARK)
                b.tube(bend([(sx / 2 - 0.06, 0.42, sz / 2 + 0.04), (sx / 2 - 0.06, 0.05, sz / 2 + 0.04), (sx / 2 - 0.06, 0.03, sz / 2 - 0.2)], 0.04, 3), 0.015, BLACK, 5)
            b.fmark('damp', 0, 0.008, 0, sx + 1.2, sz + 1.2, 0.3, SOFT)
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
        if near(b) and L > 1:
            with b.fine():
                for k in range(n):
                    zc = L * (k + 0.5) / n; b.box(0, h / 2 + 0.006, zc, w - 0.12, 0.012, 0.04, m.k(0.9))   # stiffening bead
                    for sd in (-1, 1): b.box(sd * (w / 2 + 0.006), 0, zc, 0.012, h - 0.12, 0.04, m.k(0.9))
        b.stack.pop()
        if i: b.box(a.x, a.y, a.z, w, h if abs(d.y) < 0.1 else w, w, m, bev=0.05)
        if abs(d.y) < 0.1:
            for k in range(int(L // 2.5) + 1):
                p = a.lerp(c, (k + 0.5) / (int(L // 2.5) + 1))
                if p.y - h / 2 > y + 0.05:
                    b.box(p.x, (y + p.y - h / 2) / 2, p.z, 0.06, p.y - h / 2 - y, 0.06, DARK); b.blk(p.x, y, p.z, 0.3, 0.08, 0.3, COND)
                    alongx = abs(d.x) > abs(d.z)
                    b.box(p.x, p.y - h / 2 - 0.02, p.z, 0.05 if alongx else w + 0.06, 0.04, w + 0.06 if alongx else 0.05, DARK)


def vent(b, x, z, y=0, r=0.3, h=1.0, m=GALV):
    b.blk(x, y, z, r * 2.6, 0.2, r * 2.6, COND)
    b.cyl(x, y + 0.2, z, r, h, m, 16, caps=False)
    b.lathe([(0, h * 0.95), (r * 1.7, h), (r * 1.7, h + 0.05), (r * 0.6, h + r * 0.8), (0, h + r * 0.9)], m, 16, x, y + 0.2, z)
    if near(b):
        with b.fine():
            b.lathe([(r * 1.25, 0), (r * 1.02, 0.12), (r * 1.02, 0.16), (r, 0.17)], m.k(0.8), 16, x, y + 0.2, z)
            b.cyl(x, y + 0.2 + h * 0.5, z, r + 0.01, 0.04, m.k(0.8), 16, caps=False)
            for i in range(4):
                a = i * PI / 2; b.rod((x + math.cos(a) * r, y + 0.1 + h, z + math.sin(a) * r), (x + math.cos(a) * r * 1.5, y + 0.19 + h, z + math.sin(a) * r * 1.5), 0.01, DARK, 4, False)


def gooseneck(b, x, z, y=0, ry=0, s=0.6, m=GALV):
    with b.at(x, y, z, ry=ry):
        b.blk(0, 0, 0, s * 1.3, 0.2, s * 1.3, COND)
        b.blk(0, 0.2, 0, s, s * 1.2, s, m)
        with b.at(0, 0.2 + s * 1.2, 0, ry=-PI / 2):
            prof = [(-s / 2, 0), (s / 2, 0), (s / 2, s * 0.1), (s * 1.1, s * 0.1), (s * 1.1, s * 0.6), (s * 0.6, s * 1.1), (0, s * 1.1), (-s / 2, s * 0.6)]
            b.slab(prof, s, m)
        b.floor(-s * 0.45, s * 0.55, s * 0.45, s * 1.05, 0.2 + s * 1.3 - 0.005, BLACK, down=True)
        if near(b):
            with b.fine():
                b.box(0, 0.2 + s * 0.6, 0, s + 0.04, 0.04, s + 0.04, m.k(0.8)); b.box(0, 0.2 + s * 1.31, s * 0.85, s + 0.04, 0.04, s * 0.54, m.k(0.8))


def pipes(b, pts, n=3, r=0.05, gap=0.16, m=STEEL, axis=(1, 0, 0)):
    for i in range(n):
        o = [(i - (n - 1) / 2) * gap * a for a in axis]
        b.tube(bend([(p[0] + o[0], p[1] + o[1], p[2] + o[2]) for p in pts], 0.2, 4), r, m if i % 2 == 0 else P('#7a6a50', 'rough'), 8)
        if near(b):
            with b.fine():
                for a, c in zip(pts, pts[1:]):
                    A_, C_ = Vector(a) + Vector(o), Vector(c) + Vector(o); d = C_ - A_; L = d.length
                    if L < 1.2: continue
                    d.normalize()
                    for k in range(int(L // 2.5) + 1):
                        q = A_ + d * (L * (k + 0.5) / (int(L // 2.5) + 1))
                        b.rod(tuple(q - d * 0.03), tuple(q + d * 0.03), r * 1.35, DARK, 8)   # coupling
                    if i == 0 and L > 2:
                        q = A_ + d * (L * 0.3); up = Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))
                        if axis[1]: up = d.cross(up).normalized()
                        b.rod(tuple(q), tuple(q + up * (r + 0.1)), 0.012, DARK, 5)
                        w_ = q + up * (r + 0.1); u_ = d; v_ = d.cross(up)
                        b.tube([tuple(w_ + (u_ * math.cos(t * 0.628) + v_ * math.sin(t * 0.628)) * 0.08) for t in range(10)], 0.01, RED, 4, closed=True)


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
        if near(b):
            with b.fine():
                for k in (-1, 1):
                    b.box(k * (s[0] / 2 + 0.01), s[1] * 0.5, 0, 0.02, 0.04, s[2] * 0.4, DARK)
                    for j in (-1, 1): b.box(k * (s[0] / 2 - 0.03), s[1] / 2, j * (s[2] / 2 - 0.03), 0.07, s[1], 0.07, m.k(0.75))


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


def mottle(seed=0, k=0.22, f=0.25):
    """Low-frequency staining for large floors, as a shade function."""
    def fn(v, n):
        x, z = v[0] * f + seed, v[2] * f - seed
        a = math.sin(x * 1.3 + math.sin(z * 0.7) * 2) * math.sin(z * 1.1 + math.sin(x * 0.9) * 1.5)
        c = math.sin(x * 3.1 + z * 2.3 + seed) * 0.5
        return 1 - k * (0.5 + 0.35 * a + 0.15 * c)
    return fn


def skylight(b, x, z, w, d, y=0, h=0.5):
    """Glazed pyramid rooflight on a kerb."""
    b.blk(x, y, z, w, 0.35, d, COND, bev=0.02); b.blk(x, y + 0.35, z, w + 0.08, 0.06, d + 0.08, DARK)
    G = P('#26383c', 'gloss'); t = y + 0.41; r = min(w, d) / 2
    ax, az = w / 2 - 0.05, d / 2 - 0.05; rx = max(0.01, ax - r)
    c = [(x - ax, t, z + az), (x + ax, t, z + az), (x + ax, t, z - az), (x - ax, t, z - az)]
    p, q = (x - rx, t + h, z), (x + rx, t + h, z)
    b.emit([*c, p, q], [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)], G)
    for a, e in ((c[0], p), (c[3], p), (c[1], q), (c[2], q), (p, q)): b.rod(a, e, 0.025, DARK, 4, False)
    n = int(rx * 2 / 0.8)
    for i in range(1, n + 1):
        u = x - rx + 2 * rx * i / (n + 1)
        for s in (-1, 1): b.rod((u, t, z + s * az), (u, t + h, z), 0.02, DARK, 4, False)


def cabinet(b, x, z, y=0, ry=0, w=1.0, h=1.4):
    """Electrical cabinet with conduit."""
    with b.at(x, y, z, ry=ry):
        b.blk(0, 0, 0, w + 0.1, 0.15, 0.6, COND); b.blk(0, 0.15, 0, w, h, 0.45, PAINTG, bev=0.02)
        b.box(0, 0.15 + h / 2, 0.228, 0.01, h - 0.1, 0.01, BLACK); b.box(0.08, 0.15 + h / 2, 0.24, 0.03, 0.14, 0.03, STEEL)
        b.mark('warning', -w / 4, 0.15 + h * 0.75, 0.229, 0.26); b.box(w / 4, 0.4, 0.228, w * 0.3, 0.25, 0.006, LOUV)
        b.mark('rust', -w / 4, 0.5, 0.229, w * 0.45, 0.6, SOFT)
        b.box(0, 0.15 + h + 0.015, 0.03, w + 0.08, 0.03, 0.56, GALV)   # rain hood
        with b.fine():
            for k in (-1, 1):
                for yy in (0.4, h - 0.1): b.box(k * (w / 2 - 0.01), yy, 0.23, 0.025, 0.1, 0.025, STEEL)
            b.box(-0.08, 0.15 + h / 2, 0.24, 0.03, 0.14, 0.03, STEEL)
        for i in range(3): b.tube(bend([(w / 2, 0.5 + i * 0.15, 0), (w / 2 + 0.2 + i * 0.1, 0.5 + i * 0.15, 0), (w / 2 + 0.2 + i * 0.1, 0, 0)], 0.1), 0.025, STEEL, 6)


def tray(b, pts, y=0.25, w=0.4):
    """Cable tray on sleepers along (x,z) points."""
    for (ax, az), (cx, cz) in zip(pts, pts[1:]):
        L = math.dist((ax, az), (cx, cz)); ang = math.atan2(-(cz - az), cx - ax)
        with b.at(ax, 0, az, ry=ang):
            b.box(L / 2, y, 0, L, 0.02, w, GALV)
            for s in (-1, 1): b.box(L / 2, y + 0.04, s * w / 2, L, 0.08, 0.015, GALV)
            for i in range(4): b.rod((0, y + 0.04, -w / 2 + 0.07 + i * 0.085), (L, y + 0.04, -w / 2 + 0.07 + i * 0.085), 0.025, BLACK if i % 3 else P('#6a3020', 'matte'), 5, False)
            for i in range(int(L // 2) + 1): b.blk(0.3 + i * (L - 0.6) / max(1, int(L // 2)), 0, 0, 0.15, y, w + 0.2, COND)


def sandbags(b, x, z, n=5, rows=3, ry=0, y=0):
    r = random.Random(int(x * 7 + z)); M = T('fabric', 0.5, '#8a8068')
    with b.at(x, y, z, ry=ry):
        for j in range(rows):
            for i in range(n - j):
                with b.at((i - (n - j - 1) / 2) * 0.52, 0.08 + j * 0.14, r.uniform(-0.03, 0.03), ry=r.uniform(-0.12, 0.12)):
                    b.rbox(0, 0, 0, 0.56, 0.17, 0.34, 0.07, M.k(r.uniform(0.8, 1.1)), n=1, bulge=0.02)


def floodlight(b, x, z, y=0, ry=0, h=3.2):
    with b.at(x, y, z, ry=ry):
        b.blk(0, 0, 0, 0.4, 0.2, 0.4, COND); b.cyl(0, 0.2, 0, 0.05, h, STEEL, 8)
        b.box(0, h + 0.2, 0, 0.9, 0.05, 0.05, STEEL)
        with b.fine(): b.box(0, 1.2, 0.08, 0.16, 0.22, 0.1, DARK); b.rod((0, 1.3, 0.06), (0, h + 0.2, 0.06), 0.012, BLACK, 4, False)
        for s in (-0.3, 0.3):
            with b.at(s, h + 0.35, 0.05, rx=0.5): b.box(0, 0, 0, 0.4, 0.3, 0.15, DARK, bev=0.02); b.box(0, 0, 0.078, 0.34, 0.24, 0.01, P('#c8ccc8', 'gloss'))


def turbine(b, x, z, y=0, r=0.25):
    """Whirlybird roof ventilator."""
    b.blk(x, y, z, r * 2.4, 0.15, r * 2.4, COND); b.cyl(x, y + 0.15, z, r * 0.8, 0.5, GALV, 12, caps=False)
    b.lathe([(r * 0.8, 0), (r * 1.15, r * 0.5), (r * 1.1, r * 1.1), (r * 0.5, r * 1.5), (0, r * 1.55)], STEEL, 14, x, y + 0.65, z)
    for i in range(12):
        with b.at(x, y + 0.65, z, ry=i * PI / 6): b.beam((r * 0.85, 0.02, 0), (r * 0.9, r * 1.3, r * 0.5), 0.01, 0.06, DARK)


def tank(b, x, z, y=0, r=1.6, h=3.5):
    """Water tank on a steel stand."""
    for i in range(4):
        a = i * PI / 2 + PI / 4; b.beam((x + math.cos(a) * r * 0.9, y, z + math.sin(a) * r * 0.9), (x + math.cos(a) * r * 0.8, y + 2, z + math.sin(a) * r * 0.8), 0.15, 0.15, DARKP)
        c = a + PI / 2; b.rod((x + math.cos(a) * r * 0.9, y + 0.2, z + math.sin(a) * r * 0.9), (x + math.cos(c) * r * 0.8, y + 1.9, z + math.sin(c) * r * 0.8), 0.03, DARK, 4, False)
    b.cyl(x, y + 2, z, r * 1.05, 0.15, DARKP, 20)
    b.cyl(x, y + 2.15, z, r, h, PAINTG, 24, caps=False)
    for k in range(4): b.cyl(x, y + 2.4 + k * h / 4, z, r + 0.03, 0.08, DARK, 24, caps=False)
    b.lathe([(r + 0.1, 0), (0.2, r * 0.6), (0, r * 0.62)], GALV, 24, x, y + 2.15 + h, z)
    for s in (-0.2, 0.2): b.rod((x + s, y, z + r + 0.25), (x + s, y + 2.2 + h, z + r + 0.25), 0.02, STEEL, 4, False)
    for k in range(int((h + 2) / 0.35)): b.rod((x - 0.2, y + 0.3 + k * 0.35, z + r + 0.25), (x + 0.2, y + 0.3 + k * 0.35, z + r + 0.25), 0.015, STEEL, 4, False)


def gantry(b, x, z, y=0, ry=0):
    """Window-cleaning cradle parked on its rails."""
    with b.at(x, y, z, ry=ry):
        for s in (-0.8, 0.8): b.box(0, 0.05, s, 8, 0.1, 0.08, DARK, skip='y')
        b.blk(0, 0.1, 0, 2.4, 1.0, 2.0, PAINTG, bev=0.04); b.blk(0, 1.1, 0, 1.0, 1.6, 1.0, GALV)
        b.beam((0, 2.5, 0.5), (0, 3.4, -3.5), 0.4, 0.4, GALV); b.box(0, 3.4, -3.5, 3.2, 0.2, 0.2, GALV)
        b.blk(0, 1.1, 0.7, 1.6, 0.8, 0.6, COND)
        for s in (-1.4, 1.4): b.rod((s, 3.4, -3.5), (s, 1.2, -3.5), 0.012, DARK, 4, False)
        b.box(0, 0.3, -3.5, 3.2, 0.08, 0.7, GALV)
        for s in (-0.35, 0.35): b.rod((-1.6, 1.3, -3.5 + s), (1.6, 1.3, -3.5 + s), 0.025, STEEL, 5); b.rod((-1.6, 0.8, -3.5 + s), (1.6, 0.8, -3.5 + s), 0.02, STEEL, 5)
        for u in (-1.6, 0, 1.6):
            for s in (-0.35, 0.35): b.rod((u, 0.3, -3.5 + s), (u, 1.3, -3.5 + s), 0.02, STEEL, 4, False)


def cooler(b, x, z, y=0, s=4.0):
    """Cooling tower with a flared fan stack."""
    b.blk(x, y, z, s, 0.4, s, COND); b.blk(x, y + 0.4, z, s - 0.2, 1.6, s - 0.2, LOUV); b.blk(x, y + 2.0, z, s, 1.8, s, PAINTG, bev=0.05)
    r = s * 0.4
    b.lathe([(r, 0), (r * 0.85, 0.8), (r * 0.95, 1.8), (r * 0.9, 1.8), (r * 0.8, 0.8), (r * 0.9, 0.1)], GALV, 20, x, y + 3.8, z)
    b.lathe([(r * 0.9, 0.2), (0, 0.2)], BLACK, 20, x, y + 3.8, z)
    pipes(b, [(x + s / 2, y + 1.2, z), (x + s / 2 + 1, y + 1.2, z), (x + s / 2 + 1, y, z)], 2, 0.15, 0.5, GALV, axis=(0, 0, 1))


def hatch(b, x, z, y=0):
    b.blk(x, y, z, 1.1, 0.3, 1.1, COND); b.blk(x, y + 0.3, z, 1.2, 0.1, 1.2, GALV, bev=0.03); b.box(x, y + 0.42, z + 0.45, 0.2, 0.04, 0.04, DARK)
    with b.fine():
        for k in (-0.35, 0.35): b.box(x + k, y + 0.36, z - 0.61, 0.14, 0.06, 0.04, DARK)
        for k in (-0.25, 0, 0.25): b.box(x + k, y + 0.405, z - 0.05, 0.04, 0.012, 0.8, GALV.k(0.85))


def ribs(b, a, c, y0, y1, step=0.2, m=PAINTG, w=0.06, d=0.03, skip=None):
    """Trapezoid corrugation on a wall running a->c, facing like B.wall."""
    L = math.dist(a, c); ang = math.atan2(-(c[1] - a[1]), c[0] - a[0]); n = int(L / step)
    with b.at(a[0], 0, a[1], ry=ang):
        for i in range(n):
            u = (i + 0.5) * L / n
            if skip and skip(u): continue
            b.prism([(u - w / 2 - d * 0.6, 0), (u + w / 2 + d * 0.6, 0), (u + w / 2, d), (u - w / 2, d)], y0, y1, m, top=False)


def patches(b, x0, z0, x1, z1, y, n, tile, seed=1, m=None):
    """Replacement pavers of a different tone, snapped to the grid."""
    r = random.Random(seed); c = tile / 4; m = m or T('pavers', tile, '#8c908a')
    for _ in range(n):
        i, j = r.randint(math.ceil(x0 / c), math.floor(x1 / c) - 2), r.randint(math.ceil(z0 / c), math.floor(z1 / c) - 2)
        w, d = r.choice([(1, 1), (1, 1), (2, 1), (1, 2), (2, 2)])
        b.floor(i * c + 0.01, j * c + 0.01, (i + w) * c - 0.01, (j + d) * c - 0.01, y + 0.003, m.k(r.uniform(0.85, 1.15)))
