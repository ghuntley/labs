"""Crafted rustic props for act 3: staved casks, slumped sacks, scored loaves, wheel chandeliers, wrought iron, split logs."""
import math
from mathutils import Vector, noise
import kit as K
import parts as P
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd

BREAD = ['#a8682c', '#b87a3c', '#8e5224', '#c09050', '#7a4622']


def crust(): return K.M('gingerbread', '#ffffff', tag='crust', vc=True, noEdges=True, scale=0.25, rough=0.6, wear=0, pom=0)


def _shade(col, k):
    c = K.lin(col); return tuple(min(1, v * k) for v in c)


def loaf(x, y, z, s=1.0, yaw=0, col=None, long=1.5, n=10):
    """A loaf with a darker crown, pale belly and scored top."""
    col = col or R.choice(BREAD); m = crust()
    with at(x, y, z, yaw, s):
        rings, C = [], []
        prof = [(0.0, 0.0, 0.6), (0.09, 0.0, 0.75), (0.12, 0.04, 1.15), (0.115, 0.09, 1.0), (0.08, 0.135, 0.72), (0.0, 0.15, 0.62)]
        with at(s=(long, 1, 1)):
            lathe(m, [(r, h) for r, h, _ in prof[1:]], n=n, sharp=80, C=[_shade(col, k) for _, _, k in prof[1:]])
        if s * long > 1.2 or n > 10:
            for k in (-1, 0, 1):
                box(m, k * 0.06 * long, 0.148 - abs(k) * 0.012, 0, 0.012, 0.012, 0.1, 0, _shade(col, 1.6), yaw=0.5)


def baguette(x, y, z, yaw=0, tilt=0, L=0.6):
    col = R.choice(BREAD)
    with at(x, y, z, yaw, rz=tilt):
        with at(rz=-PI / 2):
            prof = [(0, -L / 2, 0.7), (0.03, -L * 0.42, 0.85), (0.042, -L * 0.25, 1.0), (0.045, 0, 1.1), (0.042, L * 0.25, 1.0), (0.03, L * 0.42, 0.85), (0, L / 2, 0.7)]
            lathe(crust(), [(r, h) for r, h, _ in prof], 0, 0, 0, 7, sharp=80, C=[_shade(col, k) for _, _, k in prof])


def bun(x, y, z, s=1.0):
    col = R.choice(BREAD); r = 0.075 * s
    lathe(crust(), [(r * 0.8, 0), (r, r * 0.4), (r * 0.75, r * 0.95), (0, r * 1.15)], x, y, z, 8, sharp=80, C=[_shade(col, k) for k in (0.8, 1.2, 0.85, 0.7)])


def muffin(x, y, z, s=1.0):
    lathe(P.stuff('matte'), [(0.04 * s, 0), (0.055 * s, 0.06 * s)], x, y, z, 10, R.choice(('#d8c8b0', '#c88a8a', '#a8b8c8')))
    col = R.choice(BREAD); r = 0.068 * s
    lathe(crust(), [(r * 0.8, 0), (r, r * 0.2), (r * 0.8, r * 0.7), (0, r * 1.0)], x, y + 0.055 * s, z, 9, sharp=80, wob=0.08, C=[_shade(col, k) for k in (0.8, 1.0, 0.85, 0.7)])


def basket(x, y, z, r=0.3, h=0.2, fill='buns'):
    w = K.M('wicker', '#a08050', scale=0.5)
    lathe(w, [(r * 0.7, 0), (r * 0.95, h * 0.7), (r, h), (r * 0.93, h), (r * 0.7, h * 0.5), (0, h * 0.5)], x, y, z, 14); torus(w, x, y + h, z, r, r * 0.06, 14, 4)
    if fill == 'buns':
        for k in range(7):
            a = k * 2.4; d = r * 0.55 * (k > 0); bun(x + math.sin(a) * d, y + h * 0.6 + (0.06 if k == 0 else 0), z + math.cos(a) * d, r * 4)
    elif fill == 'loaves':
        for k in (-1, 0, 1): loaf(x + k * r * 0.5, y + h * 0.6, z, r * 2.6, PI / 2 + rnd(-.2, .2))


def jar(x, y, z, s=1.0, col='#c08030', kind=None):
    kind = R.randrange(3) if kind is None else kind; g = P.stuff('gloss')
    prof = [[(0.1, 0), (0.12, 0.04), (0.12, 0.24), (0.08, 0.3)], [(0.08, 0), (0.14, 0.1), (0.13, 0.2), (0.07, 0.28), (0.08, 0.32)], [(0.09, 0), (0.1, 0.02), (0.1, 0.34), (0.09, 0.36)]][kind]
    top, rr = prof[-1][1] * s, prof[-1][0] * s
    lathe(g, [(r * s, h * s) for r, h in prof], x, y, z, 10, col, sharp=70)
    lathe(P.stuff('matte'), [(prof[1][0] * s * 1.02, 0.1 * s), (prof[2][0] * s * 1.02, 0.18 * s)], x, y, z, 10, '#e0d4b8', arc=2.2, a0=rnd(-1.5, -0.7))
    if kind == 1: lathe(P.stuff('cloth'), [(rr * 1.5, top - 0.05 * s), (rr * 1.15, top + 0.01 * s), (0, top + 0.03 * s)], x, y, z, 8, R.choice(('#a83a30', '#c8b898', '#5a6a8a')))
    else: lathe(K.M('wood_light', '#a07a50', tag='lid'), [(rr * 1.1, top), (rr * 1.1, top + 0.04 * s), (rr * 0.3, top + 0.05 * s), (rr * 0.35, top + 0.09 * s), (0, top + 0.1 * s)], x, y, z, 8)


def sack(x, y, z, s=1.0, yaw=0, col='#b8a888', lying=False):
    """A slumped burlap sack with a tied neck."""
    m = P.stuff('cloth'); ph = rnd(0, 9); n = 12
    prof = [(0.0, 0.0), (0.26, 0.0), (0.36, 0.08), (0.38, 0.25), (0.34, 0.45), (0.25, 0.62), (0.1, 0.74), (0.08, 0.78), (0.15, 0.88), (0.1, 0.92), (0, 0.86)]
    base = K.lin(col)
    with at(x, y + (0.24 * s if lying else 0), z, yaw, s, rz=PI / 2 if lying else 0):
        o = -0.42 if lying else 0; rings = []
        lean = rnd(-0.06, 0.06)
        for r, h in prof:
            ring = []
            for i in range(n):
                a = TAU * i / n; k = 1 + 0.12 * noise.noise(Vector((math.sin(a) * 1.5 + ph, h * 4, math.cos(a) * 1.5))) + (0.1 * math.sin(a * 6) if h > 0.55 else 0)
                ring.append((math.sin(a) * r * k + lean * h * h, o + h, math.cos(a) * r * k * 0.72))
            rings.append(ring)
        K.loft(m, rings, C=[tuple(c * (0.6 + 0.45 * min(1, h / 0.5)) for c in base) for _, h in prof])
        torus(K.M('rope'), lean * 0.6, o + 0.77, 0, 0.085, 0.018, 8, 3)


def cask(x, y, z, r=0.4, h=1.0, m=None, n=14, lying=False, yaw=0):
    """A cask of separate staves with hoops and a sunk head."""
    m = m or K.M('wood_worn', '#7a5a40', tag='stave', vc=True, noEdges=True)
    with at(x, y + (r if lying else 0), z, yaw, rx=PI / 2 if lying else 0):
        o = -h / 2 if lying else 0
        prof = [(0.82, 0), (0.94, 0.22), (1.0, 0.5), (0.94, 0.78), (0.82, 1.0)]
        V, N, UV, C, F = [], [], [], [], []
        for i in range(n):
            a0, a1 = TAU * i / n + 0.012, TAU * (i + 1) / n - 0.012; g = rnd(0.7, 1.0); b = len(V); ou = rnd(0, 5)
            for rr, hh in prof:
                for a, e in ((a0, 0), ((a0 + a1) / 2, 1), (a1, 0)):
                    q = r * rr * (1 + 0.012 * e); V.append((math.sin(a) * q, o + h * hh, math.cos(a) * q)); N.append((math.sin(a), 0, math.cos(a)))
                    UV.append((hh * h + ou, a * r)); k = g * (0.75 + 0.25 * e); C.append((k, k, k))
            for j in range(4):
                for e in range(2):
                    k = b + j * 3 + e; F.append((k, k + 1, k + 4, k + 3))
        K.emit(m, V, F, N, UV, None, C)
        lathe(m, [(r * 0.82, h), (r * 0.76, h), (r * 0.76, h - 0.04)], 0, o, 0, n, 0.8); K.disc(m, 0, o + h - 0.04, 0, r * 0.77, n, 0.85)
        if lying: K.disc(m, 0, o + 0.03, 0, r * 0.8, n, 0.85, down=True)
        for f, rr in ((0.1, 0.875), (0.3, 0.96), (0.7, 0.96), (0.9, 0.875)):
            lathe(P.iron(), [(r * rr + 0.012, h * f - 0.03), (r * rr + 0.012, h * f + 0.03)], 0, o, 0, n)


def wheel_light(x, y, z, r=1.4, top=None, k=10):
    """A cartwheel chandelier hung on chains."""
    w = K.M('wood_dark', '#4a3222', tag='wheel'); ir = P.iron(); top = top or y + 5
    lathe(w, [(r - 0.08, -0.08), (r + 0.06, -0.08), (r + 0.06, 0.08), (r - 0.08, 0.08), (r - 0.08, -0.08)], x, y, z, 28)
    lathe(ir, [(r + 0.07, -0.06), (r + 0.07, 0.06)], x, y, z, 28)
    cyl(w, x, y - 0.15, z, 0.2, 0.3, n=10, bot=True)
    for i in range(8):
        a = TAU * i / 8; beam(w, (x, y, z), (x + math.sin(a) * r, y, z + math.cos(a) * r), 0.07, 0.07, bev=0)
    for i in range(k):
        a = TAU * (i + 0.5) / k; px, pz = x + math.sin(a) * r, z + math.cos(a) * r
        lathe(ir, [(0.03, 0.08), (0.1, 0.12), (0.04, 0.13)], px, y, pz, 6)
        P.candle(px, y + 0.12, pz, rnd(0.18, 0.32), 0.04)
    for i in range(3):
        a = TAU * i / 3; rod(ir, (x + math.sin(a) * r, y + 0.08, z + math.cos(a) * r), (x, y + r * 1.1, z), 0.02, 4, cap=False)
    rod(ir, (x, y + r * 1.1, z), (x, top, z), 0.025, 5, cap=False); torus(ir, x, y + r * 1.1, z, 0.08, 0.025, 8, 4)


def scroll(m, x, y, z, r, turns=1.5, a0=0, d=1, t=0.02):
    """A wrought-iron curl in the XY plane."""
    n = int(turns * 14)
    tube(m, [(x + math.cos(a0 + d * TAU * turns * i / n) * r * (1 - 0.8 * i / n), y + math.sin(a0 + d * TAU * turns * i / n) * r * (1 - 0.8 * i / n), z) for i in range(n + 1)], t, 4)


def log(a, b, r=0.2, split=True):
    """A length of firewood showing its cut ends."""
    bark = K.M('bark', '#5a4636', tag='log'); end = K.M('wood_light', '#b08a5c', tag='endgrain', noEdges=True)
    with K.along(a, b) as L:
        with at(yaw=rnd(0, TAU)):
            arc = PI * rnd(0.9, 1.5) if split else TAU
            lathe(bark, [(r, 0), (r * 0.97, L)], n=7, arc=arc)
            K.disc(end, 0, L, 0, r * 0.97, 7) if not split else None
            if split:
                pts = [(0, 0)] + [(math.sin(arc * i / 7) * r, math.cos(arc * i / 7) * r) for i in range(8)]
                K.floor(end, pts, 0, L)
                with at(rx=PI / 2): prism(end, pts, 0, 0)


def woodpile(x, y, z, w, h, L=1.6, yaw=0, r=0.17):
    """Logs stacked along local X, their ends facing local +Z."""
    with at(x, y, z, yaw):
        rows = int(h / (r * 1.8)); cols = int(w / (r * 2.05))
        for j in range(rows):
            for i in range(cols - (j % 2)):
                if j == rows - 1 and R.random() < 0.4: continue
                px = -w / 2 + (i + 0.5 + (j % 2) * 0.5) * r * 2.05; py = r + j * r * 1.8; o = rnd(-0.12, 0.12)
                log((px, py, -L / 2 + o), (px + rnd(-.03, .03), py, L / 2 + o), r * rnd(0.85, 1.05), R.random() < 0.6)


def pan(x, y, z, r=0.25, kind=0, m=None):
    """A hanging pan or pot; (x,y,z) is the hook."""
    m = m or K.M('copper'); ir = P.iron()
    rod(ir, (x, y, z), (x, y - 0.15, z), 0.012, 3, cap=False)
    if kind == 0:
        rod(ir, (x, y - 0.15, z), (x, y - 0.15 - r * 1.4, z), 0.02, 4)
        with at(x, y - 0.15 - r * 2.4, z, rx=PI / 2): lathe(m, [(0, -0.06), (r * 0.8, -0.06), (r, 0.04), (r * 0.95, 0.04), (r * 0.78, -0.04), (0, -0.04)], n=14)
    elif kind == 1:
        tube(ir, [(x + math.cos(PI * i / 6) * r, y - 0.15 - r + math.sin(PI * i / 6) * r, z) for i in range(7)], 0.012, 3)
        lathe(m, [(0, 0), (r * 0.8, 0), (r, r * 0.3), (r, r), (r * 0.94, r), (r * 0.9, r * 0.3), (0, r * 0.1)], x, y - 0.15 - r * 2, z, 14)
    else:
        rod(ir, (x, y - 0.15, z), (x, y - 0.15 - r * 2.6, z), 0.015, 4); lathe(m, [(0, 0), (r * 0.4, r * 0.15), (r * 0.5, r * 0.4), (0, r * 0.1)], x, y - 0.15 - r * 3, z, 10)


def planks(m, x0, x1, y0, y1, z, w=0.22, t=0.06, top=None):
    """Upright boards with gaps between them; top(x) trims their height."""
    n = max(1, round((x1 - x0) / w)); w = (x1 - x0) / n
    for i in range(n):
        a = x0 + i * w; b = a + w; ta, tb = (top(a), top(b)) if top else (y1, y1)
        prism(m, [(a + 0.006, y0), (b - 0.006, y0), (b - 0.006, tb), (a + 0.006, ta)], z - t / 2, z + t / 2 + rnd(-0.006, 0.006), K.jit(0.3))
