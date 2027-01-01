# python3 capital.py <workdir> <outdir> [names...]
# Capital ships, their subsystems, asteroids and debris. Writes packed meshes and
# the collision/hardpoint table shared by the simulation.
import sys, os, math, json, subprocess
import numpy as np
from kit import *
from tex import write_model, fbm, vnoise

MAT = {'hull': 0, 'grey': 1, 'dark': 2, 'accent': 3, 'glow': 4, 'lamp': 5}
here = os.path.dirname(os.path.abspath(__file__))


class Cap(Model):
    def __init__(s, seed=3):
        super().__init__(); s.rng = np.random.default_rng(seed)
        s.tone = 0.5; s.em = 0.3; s.vary = 0.25; s.sub = 0; s.low = False
        s.hard = []; s.engines = []

    def add(s, part):
        p = super().add(part)
        p.tone = float(np.clip(s.tone + s.rng.uniform(-1, 1) * s.vary, 0, 1)); p.em = s.em; p.sub = s.sub
        return p

    def blk(s, c, size, mat='hull', taper=1.0, R=None, bottom=False, shift=(0, 0)):
        """Cheap flat box (10 triangles)."""
        sx, sy, sz = size[0] / 2, size[1] / 2, size[2] / 2
        tx, tz = (taper, taper) if np.isscalar(taper) else taper
        ox, oz = shift
        v = np.array([(-sx, -sy, -sz), (sx, -sy, -sz), (sx, -sy, sz), (-sx, -sy, sz),
                      (-sx * tx + ox, sy, -sz * tz + oz), (sx * tx + ox, sy, -sz * tz + oz), (sx * tx + ox, sy, sz * tz + oz), (-sx * tx + ox, sy, sz * tz + oz)])
        if R is not None: v = v @ np.asarray(R).T
        v = v + V(c)
        f = [(4, 7, 6, 5), (3, 2, 6, 7), (1, 0, 4, 5), (2, 1, 5, 6), (0, 3, 7, 4)]
        if bottom: f.append((0, 1, 2, 3))
        return s.add(Part(v, f, mat, 1))

    def mirror_x(s, start):
        src = s.parts[start:]
        out = super().mirror_x(start)
        for a, b in zip(src, out): b.tone, b.em, b.sub = a.tone, a.em, a.sub
        return out

    def city(s, M, w, l, hmax, n, seed, mats=('hull', 'hull', 'grey', 'grey', 'dark'), fill=0.8, inside=None, lamps=0.04, big=0.12):
        """Dense machinery over a w x l patch in local xz, growing +y."""
        rng = np.random.default_rng(seed); M0 = s.M; l0 = s.lod
        s.M = mul(M0, M)
        cols = max(1, int(round(math.sqrt(n * w / l)))); rows = max(1, int(round(n / cols)))
        cw, cl = w / cols, l / rows
        for i in range(cols):
            for j in range(rows):
                if rng.random() > fill: continue
                cx = -w / 2 + (i + 0.5) * cw; cz = -l / 2 + (j + 0.5) * cl
                if inside is not None and not inside(apply(s.M, V(cx, 0, cz))): continue
                mat = mats[rng.integers(len(mats))]; k = rng.random()
                isbig = rng.random() < big
                s.lod = 0 if isbig else 1
                bw, bl = cw * rng.uniform(0.5, 1.0), cl * rng.uniform(0.5, 1.3)
                h = hmax * (rng.uniform(0.6, 1.3) if isbig else rng.uniform(0.15, 0.7))
                if k < 0.12:   # pipe run
                    r = min(cw, cl) * 0.22
                    s.cyl((cx, r * 0.8, cz - cl), (cx, r * 0.8, cz + cl), r, 'grey', seg=6, caps=False)
                elif k < 0.2:
                    r = min(cw, cl) * rng.uniform(0.25, 0.45)
                    s.cyl((cx, -h * 0.3, cz), (cx, h, cz), r, mat, seg=8)
                elif k < 0.2 + lamps:
                    e0 = s.em; s.em = rng.uniform(0.3, 1)
                    s.blk((cx, h * 0.2, cz), (bw * 0.5, h * 0.5, bl * 0.25), 'lamp'); s.em = e0
                else:
                    tp = (rng.uniform(0.6, 1), rng.uniform(0.7, 1)) if rng.random() < 0.4 else 1.0
                    s.blk((cx, h * 0.35, cz), (bw, h * 1.3, bl), mat, tp)
                    if rng.random() < 0.35 and s.lod:
                        s.blk((cx + bw * 0.1, h * 1.15, cz), (bw * 0.5, h * 0.4, bl * 0.5), mats[rng.integers(len(mats))])
        s.M = M0; s.lod = l0

    def engine(s, c, r, L, seg=20, glow=True):
        x, y, z = c
        prof = [(z - L, r * 0.8), (z - L * 0.5, r * 0.85), (z - L * 0.45, r * 0.95), (z - L * 0.3, r * 0.95), (z - L * 0.25, r * 0.88), (z, r * 1.08), (z, r * 0.98), (z - L * 0.35, r * 0.6), (z - L * 0.4, 0)]
        s.lathe(prof, 'grey', (x, y, 0), 'z', seg, mats=['grey', 'hull', 'hull', 'grey', 'grey', 'dark', 'dark', 'glow' if glow else 'dark'])
        s.engines.append([round(x, 1), round(y, 1), round(z, 1), round(r, 1)])

    def hp(s, kind, p, r, n=(0, 1, 0)):
        s.hard.append({'k': kind, 'p': [round(float(v), 1) for v in p], 'r': r, 'n': list(n)})


def R3(P, z): P = np.asarray(P, float); return np.column_stack([P, np.full(len(P), z)])
def sym(P):  # right half (x>=0) from top centre to bottom centre -> closed ring
    P = [tuple(p) for p in P]; return P + [(-x, y) for x, y in P[::-1] if x > 1e-6]


def terrace(m, outline, y0, y1, mat='hull', taper=0.94, shift=(0, 0), side=None, bev=2.0):
    return m.slab(outline, y0, y1, mat, bev=bev, top=taper, side=side, bottom=False, shift=shift)


def wedge_outline(z0, z1, w0, w1, notch=0):
    P = [(w0, z0), (w1, z1), (-w1, z1), (-w0, z0)] if w0 > 0 else [(0, z0), (w1, z1), (-w1, z1)]
    return P


# ------------------------------------------------------------------ destroyer
def chevron(m, z0, z1, w0, w1, y0, h, drop, mat='hull', lip=0.0, inset_=0.0, notch=0.0, side='grey', flare=0.0):
    """Peaked terrace: plan runs from a prow of half width w0 at z0 to w1 at z1.
    The roof falls by `drop` from the centreline to the edge. `flare` widens the base."""
    def ring(z, w, k=1.0):
        w = max(w - inset_, 1.0); t = y0 + h * k; d = drop * (w / w1)
        P = [(0, t), (w * 0.5, t - d * 0.5), (w, t - d), (w + lip, t - d - lip), (w + lip, t - d - lip - 3), (w, t - d - lip - 3), (w + flare, y0 - d), (0, y0 - d)]
        return R3(sym(P), z)
    n = 12
    mats = lambda i, j: mat if (j if j < 6 else n - 1 - j) < 4 else side
    zm = z0 + (z1 - z0) * 0.5
    rake = h * 1.6
    rings = [ring(z0, w0, 0.35), ring(z0 + rake, w0 + (w1 - w0) * rake / (z1 - z0) + notch), ring(zm, (w0 + w1) / 2 + notch * 0.5), ring(z1, w1)]
    return m.loft(rings, mat, mats=mats, smooth=15, capmat=side)


def destroyer():
    m = Cap(11)
    Z0, Z1, W = -720.0, 620.0, 430.0
    def f(z): return (z - Z0) / (Z1 - Z0)
    def hw(z): return 12 + (W - 12) * f(z)
    def top(z): return 10 + 100 * f(z)
    def bot(z): return -10 - 95 * f(z)
    def tr(z): return 6 + 10 * f(z)
    def deck(x, z):
        w = hw(z); e = tr(z) + 5; return e + (top(z) - e) * (1 - min(abs(x) / w, 1))
    def keel(x, z):
        w = hw(z); e = -tr(z) - 5; return e + (bot(z) - e) * (1 - min(abs(x) / w, 1))

    def sec(z, k=1.0):
        w, t, b, e = hw(z) * k, top(z) * k, bot(z) * k, tr(z)
        ins = min(26, w * 0.3)
        return R3(sym([(0, t), (w * 0.5, (t + e + 5) / 2), (w, e + 5), (w, e), (w - ins, e), (w - ins, -e), (w, -e), (w, -e - 5), (w * 0.5, (b - e - 5) / 2), (0, b)]), z)
    zs = list(np.linspace(Z0, Z1, 24))
    rings = [sec(z) for z in zs] + [sec(Z1 + 25, 0.93)]
    n = len(rings[0])
    def mats(i, j):
        jj = j if j < 9 else n - 1 - j
        return 'dark' if jj in (3, 4, 5) else ('grey' if jj in (2, 6) else 'hull')
    m.vary = 0; m.sub = 50; m.em = 0.2
    m.loft(rings, 'hull', mats=mats, smooth=20, capmat='dark')
    m.sub = 0; m.vary = 0.2

    rng = np.random.default_rng(5)
    def patch(fn, pts, h, mat, sgn=1, sink=3, taper=0.0):
        """A plate conforming to the hull surface; pts are (x, z)."""
        P = np.asarray(pts, float); c = P.mean(0)
        lo = np.array([(x, fn(x, z) - sgn * sink, z) for x, z in P])
        Q = c + (P - c) * (1 - taper)
        hi = np.array([(x, fn(x, z) + sgn * h, z) for x, z in Q])
        return m.loft([lo, hi], mat, cap0=False, smooth=10)

    st = len(m.parts)
    # conforming plates and trenches on the dorsal hull
    def strip(z0, z1, a0, a1, rel=True):
        g = (lambda z, a: hw(z) * a) if rel else (lambda z, a: hw(z) - a)
        return [(g(z0, a0), z0), (g(z0, a1), z0), (g(z1, a1), z1), (g(z1, a0), z1)]
    # long trench parallel to each edge
    for (z0, z1) in ((-560, -330), (-300, -60), (-30, 250), (280, 590)):
        patch(deck, strip(z0, z1, 32, 42, False), 0.6, 'dark')
        patch(deck, strip(z0, z1, 29, 32, False), 2.5, 'hull'); patch(deck, strip(z0, z1, 42, 45, False), 2.5, 'hull')
        m.lod = 1
        for z in np.arange(z0 + 6, z1 - 6, 11):
            x = hw(z) - 37; lamp = rng.random() < 0.1; m.em = 0.9 if lamp else 0.3
            m.blk((x, deck(x, z) + 1, z), (rng.uniform(4, 9), 3, rng.uniform(4, 9)), 'lamp' if lamp else 'grey', R=rot('y', 17))
        m.lod = 0; m.em = 0.3
    # transverse trenches
    for z in (-315, -45, 265):
        patch(deck, [(hw(z) * 0.25, z - 3), (hw(z) - 50, z - 3), (hw(z + 6) - 50, z + 3), (hw(z) * 0.25, z + 3)], 0.6, 'dark')
    # spine trench
    patch(deck, [(10, -600), (14, -600), (30, -220), (24, -220)], 0.6, 'dark')
    patch(deck, [(0.5, -640), (8, -640), (22, -200), (0.5, -200)], 5, 'hull')
    # armour plates
    for i in range(46):
        z = rng.uniform(-520, 560); L = rng.uniform(30, 110); a = rng.uniform(0.2, 0.7); da = rng.uniform(0.04, 0.14)
        if z + L > -240 and hw(z) * a < 60 + (z + 240) * 0.36: continue
        m.lod = 0 if i % 3 == 0 else 1
        patch(deck, strip(z, z + L, a, a + da), rng.uniform(1.2, 3.5), 'hull' if rng.random() < 0.75 else 'grey', taper=0.06)
    for i in range(40):
        z = rng.uniform(-520, 540); L = rng.uniform(30, 120); a = rng.uniform(0.25, 0.75); da = rng.uniform(0.04, 0.12)
        m.lod = 1
        patch(keel, strip(z, z + L, a, a + da), rng.uniform(1.5, 4), 'grey' if i % 3 == 0 else 'hull', -1, taper=0.06)
    m.lod = 0
    patch(keel, strip(-400, 500, 0.55, 0.58), 0.6, 'dark', -1)
    # trench machinery along the edge
    m.lod = 1
    for i in range(190):
        z = -600 + i * 6.4; w = hw(z); e = tr(z)
        d = rng.uniform(8, 24); h = rng.uniform(3, e * 1.9)
        lamp = rng.random() < 0.1
        m.em = rng.uniform(0.4, 1) if lamp else 0.3
        m.blk((w - 26 + d / 2, rng.uniform(-e * 0.5, e * 0.5), z), (d, 2 if lamp else h, rng.uniform(3, 8)), 'lamp' if lamp else ('grey' if i % 2 else 'hull'), bottom=True)
    m.em = 0.3; m.lod = 0
    m.mirror_x(st)

    # superstructure: peaked chevron terraces with recessed machinery layers
    levels = [  # z0, z1, w0, w1, y0, h, drop
        (-230, 600, 14, 290, 30, 100, 66),
        (-90, 592, 18, 235, 112, 50, 52),
        (70, 584, 22, 180, 146, 48, 40),
        (240, 574, 26, 128, 180, 44, 26),
    ]
    def wid(L, z): return L[2] + (L[3] - L[2]) * np.clip((z - L[0]) / (L[1] - L[0]), 0, 1)
    def roof(L, x, z): return L[4] + L[5] - L[6] * abs(x) / L[3]
    for i, L in enumerate(levels):
        z0, z1, w0, w1, y0, h, drop = L
        m.vary = 0.03; m.sub = 50; m.em = 1.0
        # recessed dark core
        core_h = h * 0.55 if i else h * 0.8
        chevron(m, z0 + 10, z1 - 4, w0, w1, y0 - 30, core_h + 30, drop, 'dark', inset_=7, side='dark')
        # overhanging roof slab
        chevron(m, z0, z1, w0, w1, y0 + core_h, h - core_h, drop, 'hull', lip=2.5, side='hull', flare=-3)
        m.sub = 0; m.vary = 0.2; m.em = 0.3
        nxt = levels[i + 1] if i + 1 < len(levels) else None
        st = len(m.parts)
        # machinery packed under the overhang
        m.lod = 1
        ang = math.degrees(math.atan2(w1 - w0, z1 - z0)); Ry = rot('y', ang)
        for z in np.arange(z0 + 30, z1 - 10, 7):
            w = wid(L, z) - 7; yb = y0 + core_h - drop * w / w1
            for _ in range(2):
                hh = rng.uniform(3, 12); dd = rng.uniform(3, 9)
                lamp = rng.random() < 0.07; m.em = rng.uniform(0.5, 1) if lamp else 0.3
                m.blk((w + dd / 2 - 2, yb - hh / 2 - rng.uniform(0, 14), z), (dd, 1.6 if lamp else hh, rng.uniform(3, 9)), 'lamp' if lamp else ('grey' if rng.random() < .6 else 'hull'), R=Ry, bottom=True)
        m.em = 0.3
        # buttress columns
        m.lod = 0
        for z in np.arange(z0 + 90, z1 - 20, 55):
            w = wid(L, z); yb = y0 + core_h - drop * w / w1
            m.blk((w - 4, yb - 12, z), (12, 28, rng.uniform(8, 22)), 'hull', (0.8, 0.9), R=Ry)
        # roof plating: low, long panels laid in lanes parallel to the edge
        lane = 12.0
        while lane < w1:
            z = z0 + h * 1.6 + rng.uniform(0, 30); busy = rng.random() < 0.45
            while z < z1 - 12:
                ln = rng.uniform(14, 60) if not busy else rng.uniform(5, 16)
                zc = min(z + ln / 2, z1 - 10); w = wid(L, zc); x = w - lane
                z += ln + rng.uniform(2, 14)
                if x < 22 or rng.random() < (0.15 if busy else 0.45): continue
                if nxt and zc > nxt[0] + 10 and x < wid(nxt, zc) + 4: continue
                if not nxt and x < 70 and 400 < zc < 570: continue
                y = roof(L, x, zc)
                if busy:
                    hh = rng.uniform(1.5, 4.5); m.lod = 1
                    m.blk((x, y + hh / 2 - 1.5, zc), (rng.uniform(4, 9), hh + 3, ln), 'grey' if rng.random() < .6 else 'hull', R=Ry)
                else:
                    hh = rng.uniform(0.8, 2.5); m.lod = 0 if ln > 45 else 1
                    m.blk((x, y + hh / 2 - 1.5, zc), (rng.uniform(8, 13), hh + 3, ln), 'hull' if rng.random() < .8 else 'grey', (0.85, 0.95), R=Ry)
            lane += 15
        m.lod = 0
        # front face clutter
        for _ in range(14):
            x = rng.uniform(0, w0 + 4); yb = y0 + core_h - drop * x / w1
            m.lod = 1; m.blk((x, yb - 8, z0 + 14), (rng.uniform(3, 7), rng.uniform(8, 18), 10), 'grey', bottom=True); m.lod = 0
        m.mirror_x(st)
        # raised spine on each terrace
        zend = nxt[0] + 30 if nxt else 420
        chevron(m, z0 + h * 1.8, zend, 6, 20, y0 + h - 8, 15, 4, 'hull', side='grey')

    # command tower
    tz = 480; base = 212
    m.vary = 0.03; m.em = 1.0
    m.blk((0, base + 25, tz), (96, 70, 120), 'grey', (0.72, 0.7))
    m.blk((0, base + 22, tz - 50), (40, 64, 30), 'hull', (0.8, 0.6), shift=(0, 10))
    m.blk((0, base + 8, tz + 10), (130, 36, 150), 'hull', (0.8, 0.85))
    for sx in (-1, 1):
        for k in range(5): m.blk((sx * 40, base + 30, tz - 36 + k * 18), (10, 44, 7), 'hull', (0.6, 1))
    by = base + 74
    def bsec(x, k=1.0, kz=1.0):
        P = [(-30, -22), (-42, -6), (-42, 8), (-28, 22), (26, 22), (38, 8), (38, -8), (26, -22)]
        return np.array([(x, by + y * k, tz + z * kz) for z, y in P])
    m.loft([bsec(-150, 0.75, 0.8), bsec(-138, 0.9, 0.95), bsec(-60, 1.05), bsec(0, 1.25, 1.1), bsec(60, 1.05), bsec(138, 0.9, 0.95), bsec(150, 0.75, 0.8)], 'hull', smooth=15)
    m.blk((0, by + 1, tz - 42.5), (250, 4, 3), 'grey', bottom=True)
    for x in range(-100, 101, 10):
        if abs(x) > 25 and (x // 10) % 4: m.blk((x, by + 1, tz - 44.2), (5, 1.6, 1), 'lamp', bottom=True)
    m.blk((0, by, tz - 46), (48, 28, 14), 'hull', (0.8, 0.8), bottom=True)
    m.blk((0, by + 4, tz - 52.5), (30, 3, 2), 'lamp', bottom=True)
    m.em = 0.3; m.vary = 0.2
    m.city(T(0, by + 22, tz), 150, 44, 7, 50, 77, inside=lambda p: abs(p[0]) > 30, big=0.2)
    m.city(RT(rot('z', 180), (0, by - 21, tz)), 260, 44, 8, 60, 78, inside=lambda p: abs(p[0]) > 40, big=0)
    m.city(RT(rot('x', 90), (0, by, tz + 37)), 260, 14, 6, 50, 79, big=0)
    # comms array
    m.blk((0, by + 32, tz + 4), (50, 14, 40), 'grey', 0.8)
    for x in (-22, 22): m.blk((x, by + 46, tz + 4), (6, 18, 8), 'grey')
    m.blk((0, by + 57, tz + 4), (80, 6, 12), 'hull', bottom=True)
    for x in range(-36, 37, 12): m.blk((x, by + 63, tz + 4), (3, 8, 6), 'grey')
    for sx in (-1, 1):
        m.cyl((sx * 112, by + 16, tz), (sx * 112, by + 36, tz), 11, 'grey', seg=12, r1=8)
        m.hp('dome', (sx * 112, by + 54, tz), 25)
    m.hp('bridge', (0, by, tz - 30), 42, (0, 0, -1))

    # heavy turrets flanking the superstructure
    for z in (40, 180, 320, 460):
        x = wid(levels[0], z) + 34; y = deck(x, z)
        for sx in (-1, 1):
            m.cyl((sx * x, y - 14, z), (sx * x, y + 6, z), 25, 'grey', seg=12, r1=22)
            m.hp('turret', (sx * x, y + 6, z), 21)
    for z in (-330, -180):
        for sx in (-1, 1):
            x = sx * hw(z) * 0.5; y = deck(x, z)
            m.cyl((x, y - 10, z), (x, y + 4, z), 18, 'grey', seg=12, r1=16)
            m.hp('turret', (x, y + 4, z), 15)

    # ventral hangar and reactor
    m.vary = 0.03
    hz = 40; ky = keel(0, hz)
    m.blk((0, ky + 8, hz), (130, 28, 220), 'grey', (0.85, 0.92), R=rot('z', 180))
    m.blk((0, ky - 6.5, hz), (84, 2, 160), 'dark', bottom=True)
    for k in range(-3, 4): m.blk((0, ky - 8, hz + k * 22), (84, 3, 4), 'grey', bottom=True)
    m.em = 0.6
    for sx in (-1, 1): m.blk((sx * 44, ky - 7, hz), (3, 2, 160), 'lamp', bottom=True)
    m.em = 0.3
    rz = 320
    m.M = RT(rot('z', 180), (0, keel(0, rz) + 26, rz))
    m.lathe([(0, 90), (24, 84), (32, 66), (32, 0)], 'grey', (0, 0, 0), 'y', 24)
    m.sphere((0, 30, 0), 58, 'grey', seg=24, rings=8, a0=0, a1=90, sc=(1, 0.7, 1))
    m.em = 0.5; m.cyl((0, 68, 0), (0, 72, 0), 16, 'lamp', seg=16); m.em = 0.3
    m.M = T()
    m.vary = 0.2
    for z in (-260, 160):
        for sx in (-1, 1):
            x = sx * hw(z) * 0.5
            m.hp('turret', (x, keel(x, z) - 1, z), 18, (0, -1, 0))

    # engine block
    m.vary = 0.03
    def esec(z, k):
        return R3(sym([(0, 105 * k), (250 * k, 70 * k), (300 * k, 30 * k), (300 * k, -30 * k), (250 * k, -65 * k), (0, -100 * k)]), z)
    m.loft([esec(Z1 - 40, 1.05), esec(Z1 + 40, 1.0), esec(Z1 + 55, 0.95)], 'grey', smooth=15, capmat='dark')
    for x in (-165, 0, 165): m.engine((x, 2, Z1 + 105), 54, 70, 28)
    for x in (-82, 82):
        for y in (-52, 56): m.engine((x, y, Z1 + 90), 19, 50, 16)
    m.marks = {'radius': 820, 'len': 1500}
    return m


# ------------------------------------------------------------------ frigate
def frigate():
    m = Cap(21); rng = np.random.default_rng(2)
    Z0, Z1 = -190.0, 120.0
    def f(z): return np.clip((z - Z0) / (Z1 - Z0), 0, 1)
    def hw(z): return 16 + 92 * f(z)
    def top(z): return 6 + 22 * f(z)
    def deck(x, z): return 6 + (top(z) - 6) * (1 - min(abs(x) / hw(z), 1))
    def sec(z, k=1.0):
        w, t = hw(z) * k, top(z) * k; e = 4
        return R3(sym([(0, t), (w * 0.5, (t + 6) / 2), (w, 6), (w, e), (w - 7, e), (w - 7, -e), (w, -e), (w, -6), (w * 0.5, -(t * 0.9 + 6) / 2), (0, -t * 0.9)]), z)
    n = len(sec(0))
    mats = lambda i, j: 'dark' if (j if j < 9 else n - 1 - j) in (3, 4, 5) else 'hull'
    m.vary = 0; m.sub = 20; m.em = 0.3
    m.loft([sec(z) for z in np.linspace(-120, Z1, 10)] + [sec(Z1 + 14, 0.8)], 'hull', mats=mats, smooth=20, capmat='dark')
    st = len(m.parts)
    pr = []
    for z, a, b, t in ((-200, 7, 13, 3), (-170, 6, hw(-170), 6), (-115, 3, hw(-115), 9)):
        pr.append(R3([(a, t), (b, t * 0.55), (b, -t * 0.55), (a, -t * 0.9)], z))
    m.loft(pr, 'hull', smooth=20)
    m.sub = 0; m.vary = 0.2
    def patch(pts, h, mat, taper=0.05):
        P = np.asarray(pts, float); c = P.mean(0); Q = c + (P - c) * (1 - taper)
        m.loft([np.array([(x, deck(x, z) - 2, z) for x, z in P]), np.array([(x, deck(x, z) + h, z) for x, z in Q])], mat, cap0=False, smooth=10)
    strip = lambda z0, z1, a0, a1: [(hw(z0) * a0, z0), (hw(z0) * a1, z0), (hw(z1) * a1, z1), (hw(z1) * a0, z1)]
    patch(strip(-110, 110, 0.78, 0.84), 0.4, 'dark', 0)
    for i in range(16):
        z = rng.uniform(-100, 80); a = rng.uniform(0.4, 0.65)
        m.lod = i % 2; patch(strip(z, z + rng.uniform(15, 40), a, a + 0.1), rng.uniform(1, 2.5), 'grey' if i % 3 == 0 else 'hull')
    m.lod = 1
    for i in range(60):
        z = -115 + i * 3.9; lamp = i % 7 == 0; m.em = 0.8 if lamp else 0.3
        m.blk((hw(z) - 4, rng.uniform(-1.5, 1.5), z), (rng.uniform(3, 7), 1.2 if lamp else rng.uniform(2, 6), 3), 'lamp' if lamp else 'grey', bottom=True)
    m.lod = 0; m.em = 0.3
    # outrigger pods
    m.lathe([(-40, 0), (-40, 5), (-25, 11), (40, 12), (50, 9), (50, 0)], 'hull', (hw(70) + 6, 0, 70), 'z', 12, smooth=30)
    m.blk((hw(70) - 4, 0, 70), (20, 10, 50), 'grey', bottom=True)
    m.mirror_x(st)
    m.vary = 0.03; m.em = 1.0
    chevron(m, -90, 125, 6, 62, -10, 40, 14, 'dark', inset_=4, side='dark')
    chevron(m, -95, 128, 6, 62, 20, 16, 14, 'hull', lip=1.5, side='hull')
    chevron(m, -10, 122, 6, 40, 20, 24, 9, 'dark', inset_=3, side='dark')
    chevron(m, -14, 124, 6, 40, 38, 12, 9, 'hull', lip=1.2, side='hull')
    m.blk((0, 62, 95), (24, 36, 44), 'grey', (0.75, 0.75))
    def bsec(x, k=1.0):
        P = [(-10, -7), (-14, -2), (-14, 3), (-9, 8), (9, 8), (13, 3), (13, -3), (9, -7)]
        return np.array([(x, 84 + y * k, 95 + z * k) for z, y in P])
    m.loft([bsec(-44, 0.75), bsec(-40, 0.95), bsec(0, 1.2), bsec(40, 0.95), bsec(44, 0.75)], 'hull', smooth=15)
    for x in range(-32, 33, 8): m.blk((x, 84.5, 95 - 14.5 - (1 - abs(x) / 40) * 3), (4, 1.2, 2), 'lamp', bottom=True)
    m.em = 0.3; m.vary = 0.2
    st = len(m.parts); m.lod = 1
    for (z0, z1, w1, y0, drop, cnt) in ((-95, 128, 62, 36, 14, 90), (-14, 124, 40, 50, 10, 50), (-95, 128, 62, 24, 14, 70)):
        for _ in range(cnt):
            z = rng.uniform(z0 + 30, z1 - 4); w = 6 + (w1 - 6) * (z - z0) / (z1 - z0)
            if y0 == 24:
                m.blk((w - 3, y0 - drop * w / w1 - 4, z), (4, rng.uniform(4, 9), rng.uniform(2, 6)), 'grey', bottom=True)
            else:
                x = rng.uniform(2, w - 3); s = rng.uniform(2, 6)
                m.blk((x, y0 - drop * x / w1, z), (s, rng.uniform(1.5, 3), s * 3), 'grey' if rng.random() < .35 else 'hull')
    m.lod = 0; m.mirror_x(st)
    m.hp('bridge', (0, 84, 90), 22)
    for sx in (-1, 1):
        m.cyl((sx * 32, 90, 95), (sx * 32, 96, 95), 3.5, 'grey', seg=8)
        m.sphere((sx * 32, 101, 95), 7, 'hull', seg=14, rings=8)
        for z, fr in ((-50, 0.62), (40, 0.78)):
            x = sx * hw(z) * fr; y = deck(x, z)
            m.cyl((x, y - 6, z), (x, y + 3, z), 13, 'grey', seg=12, r1=11)
            m.hp('turret', (x, y + 3, z), 11)
    m.hp('turret', (0, -top(20) * 0.9 + 2, 20), 11, (0, -1, 0))
    m.vary = 0.03
    es = lambda z, k: R3(sym([(0, 26 * k), (60 * k, 22 * k), (74 * k, 8 * k), (74 * k, -8 * k), (60 * k, -20 * k), (0, -24 * k)]), z)
    m.loft([es(Z1 - 10, 1.05), es(Z1 + 30, 1), es(Z1 + 36, 0.94)], 'grey', smooth=15, capmat='dark')
    for x in (-44, 0, 44): m.engine((x, 0, Z1 + 58), 17, 28, 18)
    m.marks = {'radius': 220, 'len': 380}
    return m


# ------------------------------------------------------------------ allied cruiser
def cruiser():
    m = Cap(31); rng = np.random.default_rng(8)
    # (z, half width, half height, y offset)
    prof = [(-430, 3, 2, -6), (-415, 16, 9, -6), (-370, 34, 18, -4), (-290, 52, 28, -2), (-190, 70, 38, 0), (-90, 92, 50, 4), (20, 118, 60, 8), (120, 132, 64, 10), (210, 124, 60, 8), (290, 100, 52, 4), (350, 80, 44, 0), (375, 70, 40, 0)]
    P = bez(prof, 4)
    ang = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    def at(z): return [np.interp(z, P[:, 0], P[:, k]) for k in (1, 2, 3)]
    def shape(z, a, k=1.0):
        w, h, y = at(z); c, s = np.cos(a), np.sin(a)
        ac = np.abs(c)
        # broad flattened wings amidships and a raised spine
        wing = np.exp(-((z - 130) / 110) ** 2)
        xx = np.sign(c) * ac ** 0.85 * w * (1 + 0.35 * wing * np.exp(-(s * 2.5) ** 2))
        spine = 1 + 0.35 * np.exp(-(c * 2.6) ** 2)
        yy = np.where(s > 0, np.abs(s) ** 1.1 * h * spine, -np.abs(s) * h * 0.7)
        return np.stack([xx * k, yy * k + y, np.full_like(xx, z)], -1)
    m.vary = 0; m.em = 0.7
    m.loft([shape(p[0], ang) for p in P], 'hull', smooth=60, capmat='dark')
    m.vary = 0.25

    def pod(c, r, L, mat='hull', flat=0.7, seg=12, wide=1.0):
        """Streamlined blister along z."""
        pr = [(-L, 0), (-L * 0.85, r * 0.5), (-L * 0.5, r * 0.9), (-L * 0.1, r), (L * 0.5, r * 0.92), (L * 0.85, r * 0.6), (L, 0)]
        return m.lathe(pr, mat, c, 'z', seg, smooth=70, sx=wide, sy=flat)
    def S(z, a, k=1.0): return shape(z, np.array([a]), k)[0]

    # long dorsal lobes
    st = len(m.parts)
    m.em = 0.8
    for (z, a, r, L) in ((-230, 0.75, 13, 90), (-110, 0.45, 16, 110), (40, 0.95, 18, 120), (150, 0.5, 20, 110), (250, 1.0, 16, 80), (-40, -0.6, 14, 120), (180, -0.7, 18, 100)):
        pod(S(z, a, 0.93), r, L, 'hull', 0.75, 16)
    # rows of small blisters
    for row, a in enumerate((0.25, 0.62, 1.15, -0.3)):
        z = -340 + row * 30
        while z < 320:
            L = rng.uniform(10, 34); r = rng.uniform(3.5, 8) * (0.6 + 0.6 * (z + 430) / 800)
            if rng.random() < 0.8:
                m.lod = 0 if r > 8 else 1; m.em = rng.uniform(0.3, 1)
                pod(S(z, a + rng.uniform(-.06, .06), 0.97), r, L, 'hull' if rng.random() < .75 else 'grey', 0.7, 8)
            z += L * 2 + rng.uniform(4, 30)
    m.lod = 0
    # hangar slot
    m.em = 0.3
    pod(S(120, 0.0, 0.99), 9, 70, 'dark', 0.8, 12, 0.8)
    m.em = 0.8
    pod(S(120, 0.0, 1.02), 2, 55, 'lamp', 0.8, 8, 1.5)
    m.em = 0.6
    m.mirror_x(st)
    m.vary = 0.1
    # command superstructure
    pod((0, 92, 90), 30, 130, 'hull', 0.75, 20, 1.2)
    pod((0, 112, 110), 20, 80, 'hull', 0.75, 18, 1.1)
    pod((0, 126, 100), 12, 45, 'grey', 0.7, 14, 1.3)
    m.em = 1; pod((0, 127, 62), 6, 10, 'lamp', 0.35, 10, 1.8); m.em = 0.6
    pod((0, 62, -150), 14, 110, 'grey', 0.6, 14)
    pod((0, -40, 60), 26, 150, 'grey', 0.6, 16, 1.2)
    # accent bands
    for z in (-300, -285):
        m.loft([shape(z - 5, ang, 0.995), shape(z - 3, ang, 1.02), shape(z + 3, ang, 1.02), shape(z + 5, ang, 0.995)], 'accent', cap0=False, cap1=False, smooth=40)
    for sx in (-1, 1):
        for z, a in ((-200, 0.5), (20, 0.3), (230, 0.6)):
            p = S(z, a); p[0] *= sx; m.hp('turret', p, 12)
    m.hp('bridge', (0, 115, 100), 40)
    # engine cluster
    m.vary = 0.05
    for (x, y, r) in ((0, 4, 24), (-42, 8, 16), (42, 8, 16), (-24, -20, 11), (24, -20, 11), (0, 36, 11), (-70, 0, 10), (70, 0, 10)):
        m.engine((x, y, 405 - abs(x) * 0.3), r, 60, 18)
    m.marks = {'radius': 450, 'len': 840}
    return m


# ------------------------------------------------------------------ subsystems (unit-ish size, scaled at runtime)
def turret():
    """Base at y=0, barrels toward -z. Radius about 10."""
    m = Cap(41); m.vary = 0.1
    m.lathe([(-3, 10), (1.5, 10), (2.5, 8.5), (2.5, 0)], 'grey', axis='y', seg=16)
    m.blk((0, 5, 1), (13, 6, 14), 'hull', (0.75, 0.7), shift=(0, 1.5))
    m.blk((0, 8.5, 3), (6, 2, 6), 'grey', 0.8)
    for x in (-3, 3):
        m.blk((x, 5, -6), (3.4, 3.4, 5), 'grey', bottom=True)
        m.cyl((x, 5, -8), (x, 5, -20), 0.9, 'dark', seg=8, r1=0.7)
        m.cyl((x, 5, -18), (x, 5, -21), 1.2, 'grey', seg=8)
    m.em = 1; m.blk((0, 6.5, -5.6), (2, 0.8, 1), 'lamp', bottom=True)
    m.marks = {'radius': 10}
    return m


def dome():
    m = Cap(42); m.vary = 0.1
    m.sphere((0, 0, 0), 10, 'hull', seg=24, rings=12)
    m.lathe([(-1, 10.1), (-0.6, 10.6), (0.6, 10.6), (1, 10.1)], 'grey', axis='y', seg=24)
    m.M = RT(rot('y', 180), (0, 1, -8.5)); m.em = 0.3
    m.lathe([(0, 4.5), (2.5, 4), (3, 3), (3, 0)], 'grey', (0, 0, 0), 'z', 16, mats=['grey', 'grey', 'dark'])
    m.M = T()
    m.cyl((0, 9, 0), (0, 14, 0), 0.5, 'grey', seg=6)
    m.marks = {'radius': 10}
    return m


def debris():
    m = Cap(44); m.vary = 0.4; rng = np.random.default_rng(4)
    P = [(math.cos(a) * rng.uniform(0.6, 1.2), math.sin(a) * rng.uniform(0.5, 1.0)) for a in np.linspace(0, 6.28, 7, endpoint=False)]
    m.slab(P, -0.12, 0.12, 'hull', bev=0, side='dark')
    m.blk((0.1, 0.2, 0), (0.5, 0.25, 0.3), 'grey')
    m.blk((-0.3, -0.2, 0.1), (0.2, 0.2, 0.8), 'dark', bottom=True)
    m.marks = {'radius': 1}
    return m


# ------------------------------------------------------------------ assembly
def subdivide(Vt, Nt, attrs, maxlen):
    """Split long edges (midpoint of the longest edge) so vertex AO has support."""
    outV, outN, outA = [], [], []
    stack = [(Vt[i], Nt[i], attrs[i]) for i in range(len(Vt))]
    while stack:
        v, n, a = stack.pop()
        L = [np.linalg.norm(v[(k + 1) % 3] - v[k]) for k in range(3)]
        k = int(np.argmax(L))
        if L[k] <= maxlen or maxlen <= 0:
            outV.append(v); outN.append(n); outA.append(a); continue
        i0, i1, i2 = k, (k + 1) % 3, (k + 2) % 3
        mv = (v[i0] + v[i1]) / 2; mn = norm(n[i0] + n[i1])
        stack.append((np.array([v[i0], mv, v[i2]]), np.array([n[i0], mn, n[i2]]), a))
        stack.append((np.array([mv, v[i1], v[i2]]), np.array([mn, n[i1], n[i2]]), a))
    return np.array(outV), np.array(outN), np.array(outA)


def assemble(m):
    Vs, Ns, As = [], [], []
    for p in m.parts:
        t, n, fid = triangulate(p)
        if not len(t): continue
        v = p.v[t]
        a = np.array([(MAT[p.mat[f]], p.tone, p.em, p.lod) for f in fid])
        if p.sub: v, n, a = subdivide(v, n, a, p.sub)
        Vs.append(v); Ns.append(n); As.append(a)
    return np.concatenate(Vs), np.concatenate(Ns), np.concatenate(As)


def bake_ao(V_, N_, radius, work, name, rays=16, occ=None):
    src, dst = f'{work}/{name}_ao.npz', f'{work}/{name}_ao.npy'
    np.savez(src, V=V_, N=N_, occ=np.ones(len(V_), bool) if occ is None else occ)
    subprocess.run(['blender', '-b', '--python-exit-code', '1', '--python', os.path.join(here, 'ao.py'), '--', src, dst, str(radius), str(rays)], check=True, stdout=subprocess.DEVNULL)
    return np.load(dst)


def pack(V_, N_, A, ao):
    k = len(V_)
    key = np.column_stack([np.round(V_.reshape(-1, 3) * 20), np.round(N_.reshape(-1, 3) * 20)]).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    avg = np.bincount(inv, ao.ravel()) / np.bincount(inv)
    ao = np.round(avg[inv].reshape(-1, 3) * 48) / 48
    uv = np.zeros((k, 3, 2)); uv[..., 0] = ao; uv[..., 1] = np.round(A[:, 2:3] * 8) / 8
    ex = np.zeros((k, 3, 2), np.uint8); ex[..., 0] = np.round(A[:, 1:2] * 32) * 7
    return (V_, N_, uv, A[:, 0].astype(int), ex)


def heights(V_, cell, lo=None, hi=None):
    f = V_.reshape(-1, 3)
    lo = f.min(0) if lo is None else lo; hi = f.max(0) if hi is None else hi
    nx, nz = int(math.ceil((hi[0] - lo[0]) / cell)), int(math.ceil((hi[2] - lo[2]) / cell))
    top = np.full((nz, nx), -1e9); bot = np.full((nz, nx), 1e9)
    # sample each triangle densely enough
    e = np.maximum(np.linalg.norm(V_[:, 1] - V_[:, 0], axis=1), np.maximum(np.linalg.norm(V_[:, 2] - V_[:, 0], axis=1), np.linalg.norm(V_[:, 2] - V_[:, 1], axis=1)))
    pts = [f]
    for s in (2, 4, 8, 16, 32, 64, 128):
        sel = (e > cell * s / 3) & ((e <= cell * s / 1.5) | (s == 128))
        if not sel.any(): continue
        T_ = V_[sel]
        for i in range(s + 1):
            for j in range(s + 1 - i):
                a, b = i / s, j / s
                pts.append(T_[:, 0] * (1 - a - b) + T_[:, 1] * a + T_[:, 2] * b)
    P = np.concatenate(pts)
    ix = np.clip(((P[:, 0] - lo[0]) / cell).astype(int), 0, nx - 1); iz = np.clip(((P[:, 2] - lo[2]) / cell).astype(int), 0, nz - 1)
    np.maximum.at(top, (iz, ix), P[:, 1]); np.minimum.at(bot, (iz, ix), P[:, 1])
    return top, bot, lo


def sky_vis(H, cell, radius):
    """Horizon-based visibility of a heightfield."""
    vis = np.zeros_like(H); pad = int(radius / cell) + 1
    P = np.pad(H, pad, constant_values=H.min() - radius)
    nz, nx = H.shape
    steps = np.unique(np.round(np.geomspace(1, pad - 1, 14)).astype(int))
    for k in range(12):
        a = k * math.pi / 6 + 0.13; best = np.zeros_like(H)
        for s in steps:
            dx, dz = int(round(math.cos(a) * s)), int(round(math.sin(a) * s))
            Q = P[pad + dz:pad + dz + nz, pad + dx:pad + dx + nx]
            best = np.maximum(best, (Q - H) / (s * cell))
        vis += 1 - best / np.sqrt(1 + best * best)
    return vis / 12


def ao_map(V_, cell, radius, path):
    from scipy import ndimage
    from PIL import Image
    f = V_.reshape(-1, 3); lo = f.min(0) - cell * 4; hi = f.max(0) + cell * 4
    top, bot, lo = heights(V_, cell, lo, hi)
    empty = top < -1e8
    idx = ndimage.distance_transform_edt(empty, return_distances=False, return_indices=True)
    near = ndimage.distance_transform_edt(empty) < 3
    top = np.where(near, top[idx[0], idx[1]], lo[1] - radius); bot = np.where(near, bot[idx[0], idx[1]], hi[1] + radius)
    top = ndimage.grey_closing(top, 3); bot = -ndimage.grey_closing(-bot, 3)
    a = sky_vis(top, cell, radius); b = sky_vis(-bot, cell, radius)
    # small-scale cavity for crisp contact
    for H, A in ((top, a), (-bot, b)):
        A *= 1 - np.clip((ndimage.gaussian_filter(H, 2.5) - H) / (cell * 6), 0, 0.5)
    span = hi[1] - lo[1]
    enc = lambda H: np.clip((H - lo[1]) / span, 0, 1)
    img = np.stack([a, b, enc(top)], -1)
    Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=90, method=6)
    print(os.path.basename(path), os.path.getsize(path) // 1024, 'KB')
    return [float(lo[0]), float(lo[2]), float(top.shape[1] * cell), float(top.shape[0] * cell), float(lo[1]), float(span)]


def collision(V_, cell):
    """Coarse top/bottom heightfield over xz, rasterised from the mesh."""
    top, bot, lo = heights(V_, cell); nz, nx = top.shape
    empty = top < -1e8
    top[empty] = 0; bot[empty] = 0
    return {'x0': round(float(lo[0]), 1), 'z0': round(float(lo[2]), 1), 'c': cell, 'nx': nx, 'nz': nz,
            't': np.round(top).astype(int).ravel().tolist(), 'b': np.round(bot).astype(int).ravel().tolist()}


# ------------------------------------------------------------------ asteroids
def icosphere(n):
    t = (1 + 5 ** 0.5) / 2
    v = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    v = [norm(np.array(p, float)) for p in v]
    for _ in range(n):
        cache = {}; nf = []
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache: cache[k] = len(v); v.append(norm(v[a] + v[b]))
            return cache[k]
        for a, b, c in f:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a); nf += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        f = nf
    return np.array(v), np.array(f)


def rock_shape(d, seed):
    rng = np.random.default_rng(seed); o = rng.uniform(0, 50, 3)
    r = 1 + (fbm(d * 0.9 + o, 3) - 0.5) * 1.1
    rid = 1 - np.abs(fbm(d * 1.8 + o + 9, 4) * 2 - 1); r += (rid - 0.75) * 0.3
    r += (fbm(d * 5 + o, 3) - 0.5) * 0.16
    # planar fractures
    for _ in range(11):
        n = norm(rng.normal(size=3)); c = rng.uniform(0.6, 0.85); dp = d @ n
        lim = c / np.maximum(dp, 1e-3); r = np.where(dp > 0.1, np.minimum(r, lim + (r - 1) * 0.35), r)
    cav = np.zeros(len(d))
    for _ in range(14):
        n = norm(rng.normal(size=3)); s = rng.uniform(0.12, 0.45)
        q = np.arccos(np.clip(d @ n, -1, 1)) / s
        bowl = np.where(q < 1, (q * q - 1) * 0.45, 0) + 0.12 * np.exp(-((q - 1) / 0.25) ** 2)
        r += bowl * s; cav += np.clip(-bowl, 0, 1) * 1.5
    return r, cav


def rocks(work, out):
    meshes = []
    shapes = [(1.25, 0.85, 1.0), (1.0, 0.9, 1.1), (1.5, 0.75, 0.9), (1.0, 1.0, 0.95)]
    for i, sc in enumerate(shapes):
        for lvl in (4, 2):
            d, f = icosphere(lvl)
            r, cav = rock_shape(d, 50 + i)
            p = d * r[:, None] * np.array(sc)
            p /= np.sqrt((p ** 2).sum(1).mean())  # rms radius 1
            fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
            vn = np.zeros_like(p)
            for k in range(3): np.add.at(vn, f[:, k], fn)
            vn = norm(vn)
            ao = np.clip(1 - cav * 0.8 - np.clip(1 - r, 0, 1) * 1.2, 0.3, 1)
            uv = np.zeros((len(p), 2)); uv[:, 0] = ao
            meshes.append((p[f], vn[f], uv[f], np.zeros(len(f), int)))
    write_model(f'{out}/rocks.bin', meshes, {'n': len(shapes)})


if __name__ == '__main__':
    work, out = sys.argv[1:3]; os.makedirs(work, exist_ok=True)
    names = sys.argv[3:] or ['destroyer', 'frigate', 'cruiser', 'turret', 'dome', 'debris', 'rocks']
    table_path = os.path.join(here, '..', '..', '..', 'games', 'xwing', 'core', 'hulls.js')
    table = {}
    if os.path.exists(table_path): table = json.loads(open(table_path).read().split('=', 1)[1].strip().rstrip(';'))
    cfg = {'destroyer': (90, 25), 'frigate': (30, 10), 'cruiser': (50, 16)}
    for nm in names:
        if nm == 'rocks': rocks(work, out); continue
        m = globals()[nm]()
        V_, N_, A = assemble(m)
        rad, cell = cfg.get(nm, (m.marks['radius'] * 0.6, 0))
        ao = bake_ao(V_, N_, rad, work, nm, occ=(A[:, 3] == 0))
        ao = np.clip(0.25 + 0.75 * ao, 0, 1)
        if cell: m.marks['ao'] = ao_map(V_, cell / 10, rad, f'{out}/{nm}_ao.webp')
        meshes = [pack(V_, N_, A, ao)]
        if cell:
            keep = A[:, 3] == 0
            meshes.append(pack(V_[keep], N_[keep], A[keep], ao[keep]))
            table[nm] = {'r': m.marks['radius'], 'hp': m.hard, 'col': collision(V_[keep], cell)}
        write_model(f'{out}/{nm}.bin', meshes, {**m.marks, 'engines': m.engines, 'hp': m.hard})
    if table:
        os.makedirs(os.path.dirname(table_path), exist_ok=True)
        open(table_path, 'w').write('// Generated by tests/xwing/art/capital.py: hardpoints and collision heightfields.\nexport const HULLS = ' + json.dumps(table, separators=(',', ':')) + ';\n')
