"""Finishing pass over every set: micro-bevels, weathering decals, procedural clutter and silhouette detail.
Runs after the set is assembled, on its own random stream, so the authored layout stays as it was.
Small dressing goes into the `fine1` and `fine2` groups; the runtime drops them on weaker devices."""
import math, random, zlib
from contextlib import contextmanager
import numpy as np
from arch import Side, sides, CROWN, run
from props import P, pi, bottle, stack, TOYS

CELLS = 'crack crack2 stain leak rust damp soot oil peel scuff dust moss flyers gum tyre spall'.split()   # order of marks.py


# ---------------------------------------------------------------- micro-bevels
def prepare(G, name, D):
    """Choose where automatic chamfers apply."""
    G.micro = 0.008
    if name in ('alley', 'streets'):
        G.micro = 0.014
        pts = np.array([a[:3] for a in D['anchors'].values()])
        G.near = lambda p, size: p[1] < 5.5 and np.min(np.hypot(pts[:, 0] - p[0], pts[:, 2] - p[2])) < 11 + size / 2
    elif name == 'drive': G.micro = 0.006; G.near = lambda p, size: G.group == 'static'
    elif name == 'stairs': G.near = lambda p, size: -1 < p[1] < 10
    elif name == 'walls': G.near = lambda p, size: p[1] < 4.6 or 11 < p[1] < 24


# ---------------------------------------------------------------- helpers
class Ctx:
    def __init__(s, G, name, D):
        s.G, s.D, s.L = G, D, D['layout']; s.R = random.Random(zlib.crc32(name.encode()) ^ 0x5bd1)
        s.keep = [tuple(a[:3]) for a in D['anchors'].values()] + [tuple(p['pos']) for p in (D.get('props') or {}).values() if p.get('pos')]
        s.boxes = []
        for it in s.L['items']:
            if it['s'][1] < 0.1 or it['k'] in ('litter', 'puddles', 'debrisfield', 'outside'): continue
            c, n = abs(math.cos(it['r'])), abs(math.sin(it['r'])); w, h, d = it['s']
            s.boxes.append((it['p'][0], it['p'][1], it['p'][2], (w * c + d * n) / 2, h, (w * n + d * c) / 2))
        for sl in s.L['slabs']:
            x0, y0, z0, x1, y1, z1 = sl['b']
            if sl['k'] == 'brickpier': s.boxes.append(((x0 + x1) / 2, y0, (z0 + z1) / 2, (x1 - x0) / 2, y1 - y0, (z1 - z0) / 2))
        s.n = 0

    def r(s, a=0.0, b=1.0): return s.R.uniform(a, b)
    def pick(s, l): return s.R.choice(l)

    @contextmanager
    def layer(s, k=None):
        """Draw into a dressing group without disturbing the current frame. Alternates layers by default."""
        s.n += 1; k = k or (1 if s.n % 2 else 2); name = f'fine{k}'
        g0 = s.G.group; s.G.group = name; s.G.meta[name] = {'fine': k, 'noshadow': 1}
        try: yield
        finally: s.G.group = g0

    def free(s, p, r=0.3, clear=0.9, h=0.5):
        """Is this floor point clear of furniture, anchors and props?"""
        x, y, z = p
        for a in s.keep:
            if abs(a[1] - y) < 2.2 and math.hypot(a[0] - x, a[2] - z) < clear + r: return False
        for bx, by, bz, w, bh, d in s.boxes:
            if by < y + h and by + bh > y and abs(bx - x) < w + r and abs(bz - z) < d + r: return False
        return True

    def take(s, p, r, h=0.5): s.boxes.append((p[0], p[1], p[2], r, h, r))


def mark(C, kind, x, y, w, h, z=0.006, rot=0.0, k=1.0, flip=None, layer=1):
    """Decal on the wall plane of the current frame, centred at x, y."""
    i = CELLS.index(kind); e = 0.004; u0, u1 = (i % 4) / 4 + e, (i % 4 + 1) / 4 - e; v1, v0 = 1 - (i // 4) / 4 - e, 1 - (i // 4 + 1) / 4 + e
    if flip is None: flip = C.r() < 0.5
    if flip: u0, u1 = u1, u0
    with C.layer(layer), C.G.at(x, y, z, rz=rot):
        C.G.quad('marks', (-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0), k, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


def floor_mark(C, kind, x, y, z, w, d=None, rot=None, k=1.0, layer=1):
    with C.G.at(x, y + 0.008, z, ry=C.r(0, 6.28) if rot is None else rot, rx=-pi / 2): mark(C, kind, 0, 0, w, d or w, 0, k=k, layer=layer)


def ceil_mark(C, kind, x, y, z, w, k=1.0):
    with C.G.at(x, y - 0.008, z, ry=C.r(0, 6.28), rx=pi / 2): mark(C, kind, 0, 0, w, w, 0, k=k)


def walls_of(C, R):
    """Every wall of a room, including those owned by a neighbour."""
    G = C.G
    for S in sides(R, True):
        if S.side in R.get('skip', ''):
            gaps = []
            for o in C.L['rooms']:
                if o is R: continue
                for O in sides(o):
                    for g in O.gaps:
                        with O.frame(G): p = G.world((g['c'], 0, -O.t)); q = G.world((g['c'], 0, -O.t - 1))
                        with S.frame(G): l = G.M.T @ (p - G.T); l2 = G.M.T @ (q - G.T)
                        if abs(l[2]) < 0.15 and l2[2] > l[2] and 0 < l[0] < S.L and -0.5 < l[1] + g['sill'] < R['h']:
                            gaps.append(dict(g, c=l[0], sill=g['sill'] + l[1], h=g['h'] + l[1]))
            if not gaps and R['id'] in ('entry', 'beyond'): continue
            S.gaps = sorted(gaps, key=lambda g: g['c'])
        yield S


def room_marks(C, R, wall=(), floor=(), ceil=(), every=3.0, z=0.008, band=(0.3, None), k=1.0, fz=0.0):
    """Scatter decals over a room's walls, floor and ceiling, about one per `every` metres."""
    G = C.G; x0, z0, x1, z1 = R['b']; y, h = R['y'], R['h']
    if wall:
        for S in walls_of(C, R):
            with S.frame(G):
                top = band[1] or h - 0.25
                for a, b in S.spans(band[0], top):
                    if b - a < 0.7: continue
                    for i in range(max(1 if C.r() < (b - a) / every else 0, round((b - a) / every))):
                        kind = C.pick(wall); w = min(b - a - 0.1, C.r(0.8, 1.6)); hh = min(top - band[0], w * C.r(0.8, 1.2))
                        cx = C.r(a + w / 2, b - w / 2)
                        cy = band[0] + hh / 2 if kind in ('damp', 'scuff', 'moss') else top - hh / 2 if kind in ('leak', 'rust') else C.r(band[0] + hh / 2, top - hh / 2)
                        mark(C, kind, cx, cy, w, hh, z, 0 if kind in ('leak', 'rust', 'damp', 'scuff', 'moss') else C.r(-0.6, 0.6), k, layer=1 if i % 2 == 0 else 2)
    area = (x1 - x0) * (z1 - z0)
    for kinds, f in ((floor, lambda kd, x, zz, w: floor_mark(C, kd, x, y + fz, zz, w, k=k)), (ceil, lambda kd, x, zz, w: ceil_mark(C, kd, x, y + h, zz, w, k))):
        if not kinds: continue
        for i in range(max(1, round(area / (every * every)))):
            w = min(C.r(0.8, 1.8), x1 - x0, z1 - z0)
            f(C.pick(kinds), C.r(x0 + w / 2, x1 - w / 2), C.r(z0 + w / 2, z1 - w / 2), w)


def along(C, R, makers, every=3.0, depth=0.25, r=0.3, clear=0.9):
    """Place clutter against the foot of a room's walls, clear of doorways, furniture and anchors."""
    G = C.G
    for S in walls_of(C, R):
        with S.frame(G):
            for a, b in S.spans(0, 1.0):
                a, b = a + (0.5 if a > 0.01 else r), b - (0.5 if b < S.L - 0.01 else r)
                t = a + C.r(0, every * 0.6)
                while t <= b:
                    p = G.world((t, 0, depth))
                    if C.free(p, r, clear):
                        C.take(p, r)
                        with C.layer(), G.at(t, 0, depth, ry=C.r(-0.3, 0.3)): C.pick(makers)(C)
                    t += every * C.r(0.6, 1.4)


def scatter(C, x0, z0, x1, z1, n, makers, y=0.0, r=0.1, clear=0.5):
    for i in range(n):
        p = (C.r(x0, x1), y, C.r(z0, z1))
        if C.free(p, r, clear, 0.1):
            with C.layer(), C.G.at(*p, ry=C.r(0, 6.28)): C.pick(makers)(C)


# ---------------------------------------------------------------- small things
def seeded(f):
    """Let builders that draw on G.r run from this pass's stream."""
    def w(C, *a):
        o = C.G.rng; C.G.rng = C.R
        try: f(C, *a)
        finally: C.G.rng = o
    return w


def paper(C):
    G = C.G; w, d, c = C.r(0.1, 0.16), C.r(0.08, 0.12), C.r(0.01, 0.04); ph = C.r(0, 6)
    col = C.pick(['#d8d4c8', '#c8c0a8', '#b8ac90', '#c0c4c0'])
    G.sheet('paper', lambda u, v: ((u - .5) * 2 * w, 0.006 + c * (u - .3) ** 2 * 3 + 0.006 * math.sin(u * 7 + v * 5 + ph) + 0.006, (0.5 - v) * 2 * d), 3, 2, col)


def wad(C): C.G.rock('paper', 0, 0, 0, C.r(0.03, 0.05), C.pick(['#d0c8b8', '#b8b0a0']))
def can(C):
    with C.G.at(0, 0.033, 0, rz=pi / 2): C.G.cyl('metal', 0, -0.06, 0, 0.033, 0.12, C.pick(['#a83a2a', '#3a5a98', '#a8a8a8', '#3a7a4a']), n=8)
def cup(C):
    with C.G.at(0, 0.04, 0, rz=pi / 2 + 0.1): C.G.lathe('paper', 0, -0.05, 0, [(0.028, 0), (0.042, 0.11), (0.044, 0.115)], C.pick(['#e0dcd0', '#a88a68']), n=8)
def lying_bottle(C):
    with C.G.at(0, 0.035, 0, rz=pi / 2): bottle(C.G, 0, -0.11, 0, 0.23, C.pick(['#3a5a2a', '#5a3418', '#6a7a70']))
def chips(C):
    for i in range(C.R.randint(3, 7)): C.G.rock('rubble', C.r(-.25, .25), 0, C.r(-.25, .25), C.r(.02, .06), C.pick(['#b0a890', '#8a8070', '#a09880']), sy=0.5)
def slat(C):
    for i in range(C.R.randint(1, 3)):
        with C.G.at(C.r(-.1, .1), i * 0.015, C.r(-.1, .1), ry=C.r(-.5, .5)): C.G.box('timber', 0, 0, 0, C.r(.3, .8), 0.015, 0.04, C.r(.6, 1), skip='b')
def brickbit(C):
    for i in range(C.R.randint(1, 3)):
        with C.G.at(C.r(-.2, .2), 0, C.r(-.2, .2), ry=C.r(0, 3)): C.G.box('brick', 0, 0, 0, C.r(.1, .21), 0.065, 0.1, skip='b')
def cardboard(C):
    s = C.r(0.3, 0.45); G = C.G; G.box('card', 0, 0, 0, s, s * .8, s * .8, C.r(.75, 1), bev=0.008); G.box('paper', 0, s * .8, 0, 0.05, 0.003, s * .8, '#b8a888')
    if C.r() < 0.5:
        with G.at(0.02, s * .8, 0, ry=C.r(-.4, .4)): G.box('card', 0, 0, 0, s * .7, s * .5, s * .6, C.r(.7, .95), bev=0.008)
def flatcard(C):
    with C.G.at(0, 0.01, 0, rx=C.r(-.03, .03)): C.G.box('card', 0, 0, 0, C.r(.5, .8), 0.012, C.r(.4, .6), C.r(.7, 1))
def bucket(C):
    G = C.G; c = C.pick(['#b8b4a8', '#8a8e90', '#a86a30'])
    G.lathe('satin', 0, 0, 0, [(.12, 0), (.15, .3), (.155, .31), (.14, .31), (.13, .2)], c, n=12)
    with G.at(0, 0.28, 0, rx=1.2): G.torus('iron', 0, 0, 0, 0.15, 0.005, n=8, k=3, a0=0, a1=pi)
def paintcans(C):
    for i in range(C.R.randint(2, 4)):
        x, z = (i % 2) * 0.2 - 0.1, (i // 2) * 0.2 - 0.05
        C.G.cyl('metal', x, 0, z, 0.085, 0.19, '#a8a8a0', n=10); C.G.cyl('paper', x, 0.04, z, 0.087, 0.1, C.pick(['#c8c0a0', '#6a8a9a', '#a85a4a']), n=10, cap=False)
def leaning(C):
    """Boards propped against the wall behind."""
    for i in range(C.R.randint(2, 4)):
        L = C.r(1.0, 1.8)
        with C.G.at(C.r(-.3, .3), 0, 0.1, rz=C.r(-.1, .1), rx=-0.2): C.G.box('planks', 0, 0, 0, C.r(.1, .2), L, 0.025, C.r(.6, 1))
def sack(C):
    for i in range(C.R.randint(1, 3)):
        with C.G.at(C.r(-.05, .05), i * 0.13, 0, ry=C.r(-.2, .2)): C.G.soft('cloth', 0, 0, 0, 0.6, 0.14, 0.4, C.pick(['#a89c84', '#988c78']), 0.06, n=1, puff=0.02)
def coil(C):
    c = C.pick(['#1c1c1c', '#a8501e', '#2a2a2a'])
    C.G.tube('satin', [(math.cos(t) * (0.2 + 0.03 * math.sin(t * .7)), 0.015 + t * 0.002, math.sin(t) * 0.18) for t in np.linspace(0, 4 * pi, 28)] + [(0.4, 0.012, 0.1), (0.7, 0.012, -0.05)], 0.011, c, n=4)
def bookpile(C): stack(C.G, 0, 0, 0, C.R.randint(3, 6))
def shoes(C):
    c = C.pick(['#3a2a20', '#1e1e1e', '#6a4a30', '#8a3a30'])
    for s in (-1, 1):
        with C.G.at(s * 0.07, 0, C.r(-.03, .03), ry=C.r(-.2, .2)): C.G.soft('hide', 0, 0, 0, 0.09, 0.07, 0.25, c, 0.03, n=1); C.G.soft('hide', 0, 0.04, -0.06, 0.08, 0.06, 0.11, c, 0.03, n=1)
def basket(C):
    C.G.lathe('card', 0, 0, 0, [(.16, 0), (.2, .35), (.19, .35), (.16, .1)], '#b89a68', n=12)
    for i in range(3): C.G.cyl('card', 0, 0.08 + i * 0.1, 0, 0.172 + i * 0.011, 0.015, '#8a6a48', n=12, cap=False)
    C.G.ball('cloth', 0, 0.33, 0, 0.16, C.pick(['#8a4a3a', '#5a6a7a', '#c8b890']), n=8, sy=0.5)
def toy(C):
    for i in range(3):
        with C.G.at(C.r(-.15, .15), 0.012, C.r(-.15, .15), ry=C.r(0, 3)): C.G.box('satin', 0, 0, 0, 0.05, 0.05, 0.05, C.pick(TOYS), bev=0.005)
def doormat(C): C.G.box('carpet', 0, 0, 0, 0.8, 0.015, 0.45, C.pick(['#6a5a40', '#4a4a44', '#5a3a30']), skip='b')
def newspapers(C):
    for i in range(5):
        with C.G.at(C.r(-.02, .02), i * 0.025, C.r(-.02, .02), ry=C.r(-.1, .1)): C.G.box('paper', 0, 0, 0, 0.38, 0.024, 0.28, C.r(.75, 1), skip='b')
    C.G.box('card', 0, 0, 0, 0.01, 0.128, 0.285)
def bagsmall(C): P['bags'](C.G, 0.6, 0.5, 0.5, {})
def bottles(C):
    for i in range(C.R.randint(2, 4)): bottle(C.G, C.r(-.15, .15), 0, C.r(-.1, .1), C.r(.2, .28), C.pick(['#3a5a2a', '#5a3418', '#6a7a70']))
def milkcrate(C):
    G = C.G; c = C.pick(['#7a2a20', '#2a4a6a', '#3a5a3a'])
    G.box('satin', 0, 0, 0, 0.34, 0.02, 0.34, c)
    for s in (-1, 1):
        for t in (-1, 1): G.box('satin', s * .16, 0, t * .16, 0.025, 0.28, 0.025, c, skip='tb')
        for y in (0.02, 0.13, 0.24): G.box('satin', 0, y, s * .16, 0.34, 0.04, 0.015, c); G.box('satin', s * .16, y, 0, 0.015, 0.04, 0.34, c)
def valve(C):
    G = C.G; G.cyl('rust', 0, 0, -0.12, 0.04, 2.6, n=8, cap=False); G.rod('rust', (0, 1.1, -0.12), (0, 1.1, 0.02), 0.02, n=6)
    with G.at(0, 1.1, 0.03, rx=pi / 2):
        G.torus('satin', 0, 0, 0, 0.1, 0.012, '#8a2a1a', n=12, k=4)
        for a in (0, 2.1, 4.2): G.rod('iron', (0, 0, 0), (math.cos(a) * .1, 0, math.sin(a) * .1), 0.008, n=4)
def toolbox(C):
    C.G.box('dull', 0, 0, 0, 0.5, 0.2, 0.22, '#7a2a20', bev=0.01); C.G.box('dull', 0, 0.2, 0, 0.5, 0.05, 0.18, '#7a2a20', bev=0.01); C.G.rod('iron', (-.1, .28, 0), (.1, .28, 0), 0.01, n=5)
def tyre(C):
    for i in range(C.R.randint(1, 2)): C.G.torus('rubber', C.r(-.03, .03), 0.09 + i * 0.18, 0, 0.24, 0.09, n=14, k=6)


wad, chips, bookpile, bagsmall = map(seeded, (wad, chips, bookpile, bagsmall))


# ---------------------------------------------------------------- fittings
def outlet(C, x, y=0.3, z=0.0, col='#cfc8b4'):
    with C.layer(2): C.G.box('satin', x, y, z + 0.005, 0.07, 0.11, 0.01, col); [C.G.box('blackp', x, y + o, z + 0.011, 0.02, 0.022, 0.004) for o in (0.025, 0.065)]


def vent(C, x, y, w=0.5, h=0.25, z=0.0, col='#8a8a80'):
    G = C.G
    with C.layer(1):
        G.box('iron', x, y, z + 0.004, w, h, 0.008); n = max(3, int(h / 0.04))
        for i in range(n):
            with G.at(x, y + (i + .5) * h / n, z + 0.015, rx=0.6): G.cbox('dull', 0, 0, 0, w - 0.03, 0.03, 0.006, col)
        for s in (-1, 1): G.box('dull', x + s * w / 2, y - 0.02, z + 0.012, 0.03, h + 0.04, 0.024, col); G.box('dull', x, y + (h if s > 0 else -0.03), z + 0.012, w + 0.03, 0.03, 0.024, col)


def conduit(C, pts, r=0.014, m='galv'):
    with C.layer(1):
        C.G.tube(m, pts, r, n=6)
        for p in (pts[0], pts[-1]): C.G.cbox('dull', *p, 0.1, 0.1, 0.06, '#7a7e7c')


def cable(C, a, b, sag=0.4, r=0.012, col=None, layer=1):
    a, b = np.array(a, float), np.array(b, float)
    with C.layer(layer): C.G.tube('rubber' if not col else 'satin', [a + (b - a) * t - [0, sag * math.sin(pi * t), 0] for t in np.linspace(0, 1, 9)], r, col, n=4, cap=False)


def cornice(G, m, x0, x1, y, out=0.5, col=None, dentil=0.0):
    """Projecting cornice along a wall in the current frame."""
    G.mould(m, [(o * out / 0.14, u * out / 0.14) for o, u in CROWN], (x0, y, 0), (x1, y, 0), col)
    G.ext(m, x0, y, 0, x1, y + out * 0.3, out * 1.05, col, skip='n')
    if dentil:
        with G.sharp():
            for x in np.arange(x0 + dentil / 2, x1, dentil): G.box(m, x, y - out * 1.25, out * 0.15, dentil * 0.5, out * 0.3, out * 0.3, col, skip='n')


def roofplant(C, x, y, z, s=1.0):
    """Vents, ducts and plant on a roof."""
    G = C.G; k = C.R.randrange(4)
    with G.at(x, y, z, ry=C.r(0, 3), sc=s), G.sharp():
        if k == 0:
            G.box('galv', 0, 0.2, 0, 2.4, 1.4, 1.6); G.box('iron', 0, 0, 0, 2.0, 0.2, 1.2, skip='tb'); G.cyl('iron', 0.5, 1.6, 0, 0.5, 0.15, n=10); G.box('galv', -1.8, 0.4, 0, 1.4, 0.6, 0.6)
        elif k == 1:
            G.box('brick', 0, 0, 0, 0.9, 2.6, 1.4, skip='b'); G.box('concrete_d', 0, 2.6, 0, 1.1, 0.2, 1.6)
            for i in (-1, 1): G.cyl('iron', 0, 2.8, i * 0.35, 0.15, 0.5, n=6)
        elif k == 2:
            for i in range(3): G.cyl('galv', i * 0.9, 0, 0, 0.18, 1.2 + i * 0.4, n=8, cap=False); G.lathe('galv', i * 0.9, 1.2 + i * 0.4, 0, [(0.35, 0), (0, 0.25)], n=8)
        else:
            G.box('concrete_d', 0, 0, 0, 3, 2.8, 3.5, skip='b'); G.box('concrete', 0, 2.8, 0, 3.3, 0.2, 3.8); G.rod('iron', (1, 3, 1), (1, 7, 1), 0.04, n=4)
            for i in range(3): G.rod('iron', (0.4, 5.5 + i * 0.5, 1), (1.6, 5.5 + i * 0.5, 1), 0.02, n=3)


def awning(G, w, d, drop, col, col2=None, seg=0.5):
    """Sloped canvas awning from the wall at the origin, with a scalloped valance and side cheeks."""
    n = max(4, int(w / seg)); sw = w / n
    for i in range(n):
        c = col2 if col2 and i % 2 else col; x0 = -w / 2 + i * sw
        G.sheet('curtain', lambda u, v, x0=x0: (x0 + u * sw, -drop * v - 0.04 * math.sin(pi * v), d * v), 1, 2, c, uv=(sw, d))
        G.sheet('curtain', lambda u, v, x0=x0: (x0 + u * sw, -drop - (1 - v) * (0.18 + 0.07 * math.sin(pi * u)), d), 2, 1, c, uv=(sw, 0.25))
    for s in (-1, 1): G.add('curtain', [(s * w / 2, 0, 0), (s * w / 2, -drop, d), (s * w / 2, -drop, 0)], [(s, 0, 0)] * 3, [(0, 0), (d, 0), (0, drop)], [(0, 1, 2)], col)
    G.rod('iron', (-w / 2, -drop, d), (w / 2, -drop, d), 0.015, n=4)




@contextmanager
def on(C, R, side, a, y=0, z=0):
    S = Side(R, side)
    with S.frame(C.G), C.G.at(S.loc(a), y, z): yield


def finish(G, name, D, fn=None):
    G.rooms = D['layout']['rooms']
    if fn: fn(Ctx(G, name, D))
