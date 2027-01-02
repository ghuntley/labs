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


def R_(C, i): return next(r for r in C.L['rooms'] if r['id'] == i)


@contextmanager
def on(C, R, side, a, y=0, z=0):
    S = Side(R, side)
    with S.frame(C.G), C.G.at(S.loc(a), y, z): yield


# ---------------------------------------------------------------- sets
def alley(C):
    G = C.G
    for z, ry, kinds in ((-4.5, 0, ['leak', 'rust', 'damp', 'crack', 'soot', 'flyers', 'moss']), (4.5, pi, ['leak', 'damp', 'crack2', 'spall', 'flyers', 'moss', 'rust'])):
        with G.at(0, 0, z, ry=ry):
            zz = 0.05 if z < 0 else 0.01
            for x in np.arange(-20, 21, 2.6):
                x += C.r(-.8, .8); kind = C.pick(kinds)
                if z < 0 and (-7.5 < x < 0.5 or 3.3 < x < 7.7 or abs(x + 13.6) < 1.2): continue
                if z > 0 and min(abs(x - p) for p in range(-22, 24, 6)) < 1.0: continue
                w = C.r(1.2, 2.2)
                y = {'leak': 4.8 - w * .6, 'rust': 4.8 - w * .6, 'damp': w * .45, 'moss': w * .4}.get(kind, C.r(1.2, 3.2))
                mark(C, kind, x, y, w, w * (1.2 if kind in ('leak', 'rust') else 0.9), zz)
            if z > 0:
                cornice(G, 'concrete', -24, 24, 8.9, 0.45, dentil=0.5)
                for x in (-13, 5, 17): vent(C, x, 3.4, 0.9, 0.6)
                conduit(C, [(-22, 4.3, 0.33), (22, 4.3, 0.33)], 0.02)
                for x in (-19, -7, 11):
                    with G.at(x, 0, 0.12): G.cyl('rust', 0, 0, 0, 0.07, 9, n=8, cap=False); [G.cyl('iron', 0, y, 0, 0.09, 0.06, n=8) for y in (1, 3.5, 6, 8.5)]
            else:
                cornice(G, 'concrete', -24, 24, 25.6, 0.9, dentil=0.6)
                cornice(G, 'concrete', -24, 24, 5.6, 0.3)
                for x in (-9.5, 8.6, 18):
                    for y in np.arange(1, 12, 2.2): G.cyl('iron', x, y, 0.12, 0.09, 0.06, n=8)
                    mark(C, 'rust', x, 1.0, 0.8, 1.8, 0.05)
                # gas meters and a caged bulkhead
                with G.at(-11.5, 0, 0):
                    for i in range(3):
                        G.soft('dull', i * 0.5 - 0.5, 1.3, 0.2, 0.32, 0.4, 0.22, '#8a8c84', 0.05, n=1); G.cyl('iron', i * 0.5 - 0.5, 0, 0.15, 0.025, 1.3, n=6); G.cyl('iron', i * 0.5 - 0.5, 1.7, 0.15, 0.025, 0.6, n=6)
                    G.rod('iron', (-0.6, 2.3, 0.15), (0.6, 2.3, 0.15), 0.035)
                conduit(C, [(0.0, 3.75, 0.08), (0.0, 4.6, 0.08), (3.4, 4.6, 0.08), (3.4, 2.0, 0.08)])
                # brackets under the canopy
                for x in (3.3, 7.7): G.rod('iron', (x, 3.4, 0.05), (x, 4.2, 1.5), 0.03, n=6)
    for x in (-14, -3, 9, 18): roofplant(C, x, 9.2, 8 + C.r(0, 3))
    G.ext('concrete_d', -24, 8.9, 5.4, 24, 9.2, 14, skip='b')
    for x in (-12, 3, 14): cable(C, (x, 7.5, -4.5), (x + 2, 7.8, 4.5), 0.7, 0.015)
    # dock edge: bumpers and chipped nosing
    for x in (-6.3, -2.6, -0.1): G.box('rubber', x, 0.55, -2.45, 0.25, 0.45, 0.12, bev=0.02)
    for i in range(16): floor_mark(C, C.pick(['oil', 'crack', 'crack2', 'stain', 'gum', 'dust']), C.r(-18, 18), 0, C.r(-2, 3.5), C.r(1.2, 2.6), layer=1 + i % 2)
    floor_mark(C, 'tyre', 12, 0, 1.3, 2.2, 8, rot=pi / 2); floor_mark(C, 'oil', 6.2, 0, 1.3, 2.4); floor_mark(C, 'stain', 10, 0, -3.2, 3)
    for x, z in ((-16, -3.9), (-15, 3.9), (16, 3.9), (7.9, -4.1), (-10.4, -4.1), (4.5, 4.0), (-9, 4.0), (12.5, 4.0), (17, -3.9)):
        p = (x, 0, z)
        if C.free(p, 0.3, 0.8):
            C.take(p, 0.3)
            with C.layer(1), G.at(x, 0.12 if z > 4 else 0, z, ry=0 if z < 0 else pi): C.pick([cardboard, milkcrate, tyre, bottles, newspapers, bucket])(C)
    scatter(C, -18, -4.3, 18, 3.9, 40, [paper, wad, can, cup, lying_bottle, chips], clear=0.4)


def drive(C):
    G = C.G; hw = 0.98
    # Cabin trim: door seams, handles, window cranks, speaker grilles, visors and belts.
    for s in (-1, 1):
        with G.at(s * hw, 0, 0, ry=-s * pi / 2):
            X = lambda z: z * s
            for z in (-1.2, -0.2, 0.85): G.box('blackp', X(z), 0.1, 0.002, 0.012, 0.8, 0.006)
            G.box('chrome', 0.2 * s, 0.83, 0.012, 2.6, 0.012, 0.012); G.box('chrome', 0.2 * s, 0.685, 0.012, 2.6, 0.012, 0.012)
            for z in (-0.7, 0.3):
                G.box('chrome', X(z + 0.32), 0.74, 0.02, 0.12, 0.025, 0.03, bev=0.008)
                with G.at(X(z + 0.15), 0.5, 0, rx=pi / 2): G.cyl('chrome', 0, 0, 0, 0.025, 0.02, n=10); G.box('chrome', 0.04, 0.02, 0, 0.09, 0.012, 0.015)
                G.box('hide', X(z), 0.2, 0.01, 0.6, 0.18, 0.02, '#2a2626', bev=0.008)
                for i in range(6): G.box('hide', X(z) - 0.25 + i * 0.1, 0.42, 0.006, 0.012, 0.16, 0.012, '#3a3232')
                G.box('cloth', X(z - 0.42), 0.75, 0.03, 0.05, 0.6, 0.01, '#2a2a2a')
        G.soft('cloth', s * 0.42, 1.385, 0.62, 0.42, 0.03, 0.18, '#44423e', 0.012, n=1)
        G.tube('chrome', [(s * (hw - .005), 0.93, -1.6), (s * (hw - .005), 0.93, 1.2)], 0.006, n=4)
    G.box('satin', 0, 1.405, -0.2, 0.16, 0.015, 0.08, '#8a8678')
    for x in (-0.5, 0, 0.5): G.box('cloth', x, 1.415, -0.25, 0.01, 0.006, 2.0, '#2e2c2a')
    G.box('cloth', 0, 1.415, -0.2, 1.7, 0.006, 0.01, '#2e2c2a')
    G.box('blackp', -0.45, 0.68, 0.925, 0.4, 0.14, 0.01); G.box('chrome', -0.45, 0.78, 0.918, 0.06, 0.02, 0.015)
    G.box('blackp', -0.05, 0.8, 0.925, 0.22, 0.08, 0.01)
    for i in range(5): G.box('chrome', -0.13 + i * 0.04, 0.81, 0.918, 0.025, 0.015, 0.01)
    for s in (-1, 1):
        with G.at(s * 0.5, 0.95, -1.45): G.cyl('blackp', 0, 0, 0, 0.09, 0.005, n=12)
    # Street furniture and roof lines in each chunk.
    for name in [g for g in G.groups if g.startswith('chunk')]:
        g0 = G.group; G.group = name
        try:
            with G.sharp():
                for s in (-1, 1):
                    for z in (4, 18, 33, 47, 56):
                        if s < 0 and not name[-1].isdigit() and 18 < z < 42: continue
                        with G.at(s * 7.6, 0.15, z + C.r(-1, 1)):   # parking meter
                            G.cyl('iron', 0, 0, 0, 0.03, 1.1, n=5, cap=False); G.box('dull', 0, 1.1, 0, 0.14, 0.24, 0.18, '#5a6060')
                    for z in (12, 42):
                        with G.at(s * 10.9, 0.15, z + C.r(-2, 2), ry=-s * pi / 2):
                            if s < 0 and not name[-1].isdigit(): continue
                            C.pick([cardboard, newspapers, bagsmall, milkcrate])(C)
                    for z in range(5, 60, 11): floor_mark_here(C, C.pick(['oil', 'crack', 'stain', 'gum']), s * C.r(1, 6.5), 0, z + C.r(-3, 3), C.r(1.5, 3))
                    for z in range(3, 60, 9): floor_mark_here(C, C.pick(['gum', 'stain', 'crack']), s * C.r(8, 10.5), 0.15, z, C.r(1, 2))
        finally: G.group = g0


def floor_mark_here(C, kind, x, y, z, w):
    """Decal kept in the current group, for geometry that moves."""
    i = CELLS.index(kind); e = 0.004; u0, u1 = (i % 4) / 4 + e, (i % 4 + 1) / 4 - e; v1, v0 = 1 - (i // 4) / 4 - e, 1 - (i // 4 + 1) / 4 + e
    with C.G.at(x, y + 0.008, z, ry=C.r(0, 6.28)): C.G.flat('marks', -w / 2, -w / 2, w / 2, w / 2, 0, uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


def tenement(C):
    G = C.G; lob, ves, hall, alc = (R_(C, i) for i in ('lobby', 'vestibule', 'hall', 'alcove'))
    room_marks(C, lob, ['crack', 'leak', 'peel', 'scuff', 'damp'], ['stain', 'scuff', 'gum', 'crack'], ['stain', 'crack2'], 2.6)
    room_marks(C, ves, ['leak', 'peel', 'scuff', 'crack2', 'spall'], ['stain', 'gum', 'scuff'], ['stain'], 2.4)
    room_marks(C, hall, ['crack', 'leak', 'scuff', 'damp', 'stain'], ['scuff', 'stain', 'gum', 'crack'], ['stain', 'crack'], 3.2)
    room_marks(C, alc, ['scuff', 'damp'], ['scuff', 'stain'], ['stain'], 2.5)
    for R in (lob, ves, hall, alc):
        for S in walls_of(C, R):
            with S.frame(G):
                run(G, 'plaster_dirty' if R['y'] < 1 else 'concrete', [(o * .6, u * .6) for o, u in CROWN], 0, S.L, S.h)
                if R is hall:
                    for a, b in S.spans(0.8, 1.0): run(G, 'dull', [(0, -0.04), (0.02, -0.03), (0.02, 0.03), (0, 0.04)], a, b, 0.9, '#5a6a60')
    U = 12
    # Services along the corridor ceiling.
    G.tube('galv', [(-0.95, U + 2.55, 1.3), (-0.95, U + 2.55, 27)], 0.018, n=6, cap=False); G.tube('galv', [(-0.88, U + 2.58, 1.3), (-0.88, U + 2.58, 27)], 0.014, n=6, cap=False)
    for z in np.arange(3, 27, 3):
        G.box('iron', 0.9, U + 2.56, z, 0.1, 0.14, 0.03); G.box('dull', -0.92, U + 2.5, z + 1, 0.14, 0.1, 0.14, '#7a7e7c')
    for z in (6, 15, 24): G.cyl('brass', 0.9, U + 2.5, z, 0.012, 0.08, n=6)
    for z in (8.5, 17.5): G.ext('concrete', -1.1, U + 2.45, z, 1.1, U + 2.7, z + 0.3, skip='tew')
    for g in hall['gaps']:
        if g['kind'] != 'closed': continue
        with on(C, hall, g['side'], g['at']):
            with G.at(0, 0, 0.3): doormat(C)
            with C.layer(1), G.at(0.75, 1.45, 0): G.box('satin', 0, 0, 0.01, 0.06, 0.1, 0.02, '#c8c0a8')
            mark(C, 'scuff', 0, 0.3, 1.2, 0.5, 0.015)
            if C.r() < 0.6:
                with C.layer(), G.at(-0.85, 0, 0.2): C.pick([newspapers, shoes, cardboard])(C)
    with on(C, hall, 'w', 14.5): vent(C, 0, 2.05, 0.6, 0.3)
    with on(C, hall, 'e', 8): vent(C, 0, 2.05, 0.6, 0.3)
    with on(C, hall, 'w', 3.5): G.box('dull', 0, 1.1, 0.05, 0.5, 0.7, 0.1, '#6a706c', bev=0.01); conduit(C, [(0, 1.8, 0.03), (0, 2.55, 0.03)])
    with on(C, alc, 'e', 28.6): G.box('dull', 0, 0.5, 0.04, 0.5, 0.5, 0.08, '#6a706c', bev=0.01)   # rubbish chute
    with on(C, alc, 'n', 2.2): conduit(C, [(0, 2.6, 0.04), (0, 1.6, 0.04)])
    # Lobby.
    G.tube('dull', [(-3.1, 2.85, 1.4), (3.1, 2.85, 1.4)], 0.04, '#7a4a3a', n=8); G.tube('galv', [(-10.9, 2.68, 2.35), (-3.4, 2.68, 2.35)], 0.02, n=6)
    G.cyl('dull', 3.05, 0, 1.4, 0.04, 2.85, '#7a4a3a', n=8)
    with on(C, lob, 'e', 4.9): vent(C, 0, 2.3, 0.6, 0.3)
    with on(C, lob, 'n', 2.2): G.box('steel', 0, 1.1, 0.02, 0.3, 0.45, 0.04, bev=0.008); [G.box('blackp', -0.08 + (i % 3) * 0.08, 1.15 + (i // 3) * 0.06, 0.042, 0.03, 0.03, 0.01) for i in range(12)]
    with on(C, ves, 's', -10.3): G.box('dull', 0, 1.0, 0.06, 0.4, 0.6, 0.12, '#5a6a60', bev=0.01)
    with G.at(-10.4, 0, 3.4, ry=pi / 2): G.box('rubber', 0, 0, 0, 1.6, 0.015, 0.9, skip='b')
    for x, z, f in ((-5.4, 2.45, newspapers), (-8.6, 2.45, cardboard), (2.8, 5.2, bagsmall), (-2.8, 5.3, bucket)):
        with C.layer(1), G.at(x, 0, z, ry=C.r(0, 3)): f(C)
    scatter(C, -10.5, 2.3, 3, 5.4, 14, [paper, wad, cup], clear=0.5)
    scatter(C, -1.0, 2, 1.0, 29.5, 16, [paper, wad], y=U, clear=0.5)
    for b in (0, U):   # kick plates and ceiling grid in the lift cars
        for S in sides(R_(C, 'lift0' if b == 0 else 'lift1')):
            with S.frame(G):
                for a, c in S.spans(0, 2): G.ext('steel', a, 0, 0, c, 0.12, 0.035, skip='nb'); G.ext('steel', a, 2.4, 0, c, 2.46, 0.04, skip='n')
        for i in range(1, 4): G.box('steel', -0.55 + i * 0.275, b + 2.54, -0.3, 0.015, 0.015, 1.3)
        for i in range(1, 5): G.box('steel', 0, b + 2.54, -0.95 + i * 0.26, 1.1, 0.015, 0.015)


def oracle(C):
    G = C.G; W, K, E = R_(C, 'waiting'), R_(C, 'kitchen'), R_(C, 'entry')
    room_marks(C, W, ['crack', 'stain'], [], [], 5, band=(1.0, 2.5), k=1.0)
    room_marks(C, K, [], ['scuff'], [], 4.0)
    room_marks(C, E, ['crack'], ['scuff'], ['stain'], 5, band=(1.1, 2.5))
    with on(C, K, 'n', 3.3): mark(C, 'stain', 0, 1.3, 0.8, 0.45, 0.03)
    # Stepped inner moulding in each coffer and a picture light over the relief.
    for i in range(8):
        for j in range(6):
            x, z = -3.5 + i, -2.5 + j
            with C.layer(2), G.sharp():
                for s in (-1, 1): G.box('satin', x + s * 0.44, 2.875, z, 0.04, 0.025, 0.92, '#c4bca8', skip='t'); G.box('satin', x, 2.875, z + s * 0.44, 0.84, 0.025, 0.04, '#c4bca8', skip='t')
    with on(C, W, 'n', 0, 2.2): G.rod('brass', (-0.3, 0.05, 0.15), (0.3, 0.05, 0.15), 0.025); G.rod('brass', (0, 0, 0), (0, 0.05, 0.15), 0.01)
    for S in walls_of(C, W):
        with S.frame(G):
            for a, b in S.spans(0, 1.0):
                run(G, 'wood_dark', [(0, 0), (0.02, 0), (0.02, 0.06), (0, 0.07)], a, b, 0.13)
                if b - a > 1.5: outlet(C, (a + b) / 2 + 0.15, 0.3, 0.006)
    for S in walls_of(C, K):
        with S.frame(G): run(G, 'cream', [(o * .7, u * .7) for o, u in CROWN], 0, S.L, S.h)
    G.box('satin', 3.6, 2.65, -9.41, 5.2, 0.1, 0.4, '#a8705e', bev=0.01)   # pelmet over the cabinets
    # Odds and ends at home.
    for x, z, f in ((-6.7, -5.35, shoes), (-4.5, -5.4, basket), (3.7, -2.7, bookpile), (-1.6, 2.75, basket), (0.85, 2.75, bookpile), (4.75, -5.0, basket)):
        with C.layer(1), G.at(x, 0, z, ry=C.r(-.4, .4)): f(C)
    for x, z in ((-1.3, -0.2), (0.6, -1.0), (-0.2, 0.6)):
        with C.layer(2), G.at(x, 0, z): toy(C)
    with C.layer(1):
        # teapot and fruit on the side table, plants on the sill
        G.lathe('porcelain', 5.3, 0.85, -5.0, [(.06, 0), (.1, .06), (.08, .12), (.03, .15), (0, .17)], '#c8b890', n=12)
        for i, c in enumerate(['#c8402a', '#d8a030', '#7a9a3a']): G.ball('satin', 5.12 + i * 0.03, 0.9, -5.05 + (i - 1) * 0.04, 0.035, c, n=8)
        for z in (-7.0, -7.9):
            G.lathe('satin', 6.25, 1.11, z, [(.04, 0), (.055, .09)], '#b86a4a', n=10)
            for i in range(7):
                a = i * 0.9; G.sheet('leaf', lambda u, v, a=a, z=z: (6.25 + math.cos(a) * v * .1 - math.sin(a) * (u - .5) * .05 * math.sin(pi * min(v, .97) + .03), 1.2 + 0.12 * math.sin(v * 2.2), z + math.sin(a) * v * .1 + math.cos(a) * (u - .5) * .05 * math.sin(pi * min(v, .97) + .03)), 2, 3, '#4a7a34')
        # tea towel on a hook
        with on(C, K, 's', 4.6, 1.5): G.sheet('curtain', lambda u, v: ((u - .5) * 0.25, -v * 0.4, 0.03 + 0.012 * math.sin(u * 12)), 6, 3, '#c8c0a0', uv=(0.25, 0.4))
        G.cyl('porcelain', 3.9, 0.92, -9.45, 0.06, 0.28, '#e8e4d8', n=12)   # paper towel roll
    # coat hooks with a coat in the hall
    with on(C, E, 's', -4.8, 1.7):
        G.box('wood_dark', 0, 0, 0.015, 0.8, 0.1, 0.03, bev=0.008)
        for i in range(4): G.rod('brass', (-0.3 + i * 0.2, 0.05, 0.03), (-0.3 + i * 0.2, 0.08, 0.1), 0.008, n=5)
        G.sheet('cloth2', lambda u, v: (0.1 + (u - .5) * (0.5 - 0.3 * v), -0.85 + v * 0.92, 0.08 + 0.04 * math.sin(u * 14) * (1 - v) + 0.05 * math.sin(pi * u)), 10, 6, '#5a4a3a', uv=(0.5, 0.9))


def stairs(C):
    G = C.G; W = R_(C, 'well')
    for S in sides(W):
        with S.frame(G):
            for lvl in (0, 4, 8):
                base = lvl + 16 + (2 if S.side == 'n' else 0)
                for a, b in S.spans(base + 1.2, base + 3.3):
                    for i in range(int((b - a) / 2.2)):
                        w = C.r(0.9, 1.5); kind = C.pick(['crack', 'crack2', 'leak', 'peel', 'spall', 'stain'])
                        mark(C, kind, C.r(a + w / 2, max(a + w / 2, b - w / 2)), base + (2.6 if kind == 'leak' else C.r(1.9, 2.5)), w, w, 0.015 if S.side in 'ns' else 0.01, layer=1 + i % 2)
                if S.side in 'ew':   # capitals and bases on the pilasters
                    for c in np.arange(0.3, S.L, 2.65):
                        G.box('plaster_dirty', c, base + 3.45, 0.09, 0.52, 0.14, 0.18, skip='n'); G.box('plaster_dirty', c, base + 3.59, 0.11, 0.6, 0.08, 0.22, skip='n')
                        G.box('plaster_dirty', c, base + 1.0, 0.07, 0.26, 2.3, 0.13, 0.85, skip='n')
    for y, z0, z1 in ((0, 3, 5.6), (2, -5.6, -3), (4, 3, 5.6), (6, -5.6, -3), (8, 3, 5.6)):
        for i in range(4): floor_mark(C, C.pick(['dust', 'crack', 'stain', 'scuff']), C.r(-3.3, 3.3), y, C.r(z0 + .6, z1 - .6), C.r(0.9, 1.5), layer=1 + i % 2)
        wz = z1 - 0.3 if z0 > 0 else z0 + 0.3
        scatter(C, -3.8, wz - 0.15, 3.8, wz + 0.15, 10, [chips, chips, slat, paper], y=y, clear=0.7)
        for x in (-3.6, 3.6):
            p = (x, y, wz)
            if C.free(p, 0.3, 0.8) and not (y == 2 and x > 0):
                with C.layer(1), G.at(x, y, wz, ry=pi if z0 > 0 else 0): C.pick([paintcans, bucket, sack, leaning])(C)
        # moulded fascia on the landing edge
        ez = z0 if z0 > 0 else z1; sg = 1 if z0 > 0 else -1
        G.ext('satin', -1.8, y - 0.42, ez - 0.02, 1.8, y - 0.35, ez + sg * 0.12, '#cfc6b0', bev=0.015)
    # Brass stair rods on the runners.
    for s in C.L['stairs']:
        if s.get('lod'): continue
        (x, y, z), (w, rise, L) = s['p'], s['s']; n = max(2, round(rise / 0.17)); dz, dy = L / n, rise / n
        with G.at(x, y, z, ry=s['r']), C.layer(1):
            for i in range(1, n): G.rod('brass', (-w / 2 + 0.42, i * dy + 0.02, -L / 2 + i * dz - 0.05), (w / 2 - 0.42, i * dy + 0.02, -L / 2 + i * dz - 0.05), 0.008, n=4)
    cat = R_(C, 'catroom')
    room_marks(C, cat, ['crack', 'peel', 'stain'], ['dust'], ['stain'], 1.8, z=0.008, band=(1.1, 2.9), fz=0.004)


def eighth(C):
    G = C.G
    for R in C.L['rooms']:
        if R['style'] == 'grand':
            room_marks(C, R, ['crack', 'crack2', 'leak', 'peel', 'stain', 'spall'], ['dust', 'stain', 'soot'], ['stain', 'crack2', 'soot'], 3.4 if R['id'].startswith('room') else 5, z=0.008, band=(1.15, 3.1), fz=0.02)
            if R['id'].startswith('room'):
                along(C, R, [paintcans, bucket, leaning, sack, cardboard, coil, brickbit, chips], every=3.2, depth=0.3, r=0.35, clear=1.1)
                x0, z0, x1, z1 = R['b']; scatter(C, x0 + .3, z0 + .3, x1 - .3, z1 - .3, 16, [chips, slat, paper, wad], y=0.018, clear=0.6)
                # beamed border on the ceiling
                for (a, b, c, d) in ((x0 + .8, z0 + .8, x1 - .8, z0 + .95), (x0 + .8, z1 - .95, x1 - .8, z1 - .8), (x0 + .8, z0 + .8, x0 + .95, z1 - .8), (x1 - .95, z0 + .8, x1 - .8, z1 - .8)):
                    G.ext('plaster_dirty', a, 3.48, b, c, 3.6, d, skip='t')
                # torn strips of wallpaper hanging off
                for S in walls_of(C, R):
                    with S.frame(G):
                        for a, b in S.spans(1, 3):
                            if b - a > 2 and C.r() < 0.6:
                                x = C.r(a + .5, b - .5); L = C.r(0.5, 1.0)
                                with C.layer(1): G.sheet('curtain', lambda u, v, x=x, L=L: (x + (u - .5) * 0.4, 3.0 - v * L, 0.04 + 0.25 * v * v + 0.02 * math.sin(u * 6)), 3, 5, '#8a7c64', uv=(0.4, L))
            else:
                scatter(C, -1.3, R['b'][1], 1.3, R['b'][3], 14, [chips, paper, slat], clear=0.6)
                for z in np.arange(R['b'][1] + 4.5, R['b'][3], 5): G.ext('plaster_dirty', -1.4, 3.4, z, 1.4, 3.6, z + 0.25, skip='tew')
        else: room_marks(C, R, ['leak', 'rust', 'crack', 'damp', 'moss'], ['stain', 'dust'], ['stain', 'moss'], 2.0, z=0.025)
    # Chipped brick edges around the bricked-up windows and loose bricks on the sills.
    for R in C.L['rooms']:
        for S in sides(R):
            for g in S.gaps:
                if not g.get('bricked'): continue
                with S.frame(G), G.at(g['c'], 0, 0):
                    for i in range(9):
                        s = C.pick((-1, 1)); G.box('brick', s * (g['w'] / 2 - 0.06), C.r(g['sill'], g['h'] - 0.1), -0.12, 0.14, 0.065, 0.1, C.r(.7, 1))
                    mark(C, 'dust', 0, g['sill'] + 0.4, 2.0, 0.8, -0.15)
                    for i in range(4):
                        with G.at(C.r(-1, 1), g['sill'] + 0.01, 0.0, ry=C.r(-.5, .5)): G.box('brick', 0, 0, 0, 0.2, 0.065, 0.1)
    B = R_(C, 'bath')
    G.tube('rust', [(-13.9, 3.0, -14.4), (-13.9, 3.0, -9.6)], 0.04, n=8); G.cyl('rust', -13.9, 0, -9.65, 0.04, 3.0, n=8)
    with on(C, B, 's', -11.8): vent(C, 0, 2.6, 0.5, 0.3)
    for x, z in ((-7, 6), (-7.5, -14)):   # ragged plaster lips around the lit ceiling holes
        for i in range(14):
            a = i / 14 * math.tau
            with G.at(x + math.cos(a) * 0.68, 3.56, z + math.sin(a) * 0.58, ry=-a, rz=C.r(0.1, 0.6)): G.box('rubble', 0, -0.02, 0, C.r(.15, .3), 0.03, C.r(.15, .3), 0.8)


def walls(C):
    G = C.G; B = 14; bath, base = R_(C, 'bath'), R_(C, 'basement')
    room_marks(C, bath, ['leak', 'rust', 'crack', 'crack2', 'damp', 'moss'], ['stain', 'dust', 'crack'], ['stain', 'moss', 'crack2'], 2.2, z=0.025)
    room_marks(C, base, ['leak', 'rust', 'damp', 'soot', 'moss', 'crack2'], ['oil', 'stain', 'dust', 'crack'], [], 3.5)
    room_marks(C, R_(C, 'bathhall'), ['peel', 'leak'], ['dust'], [], 2.5, z=0.008, band=(1.1, 3))
    # The burst pipe beside the window.
    G.tube('rust', [(6.6, B + 3.6, -3.72), (6.6, B + 2.5, -3.72), (5.72, B + 2.5, -3.72), (5.62, B + 2.42, -3.7)], 0.035, n=8)
    G.cyl('iron', 6.6, B + 2.9, -3.72, 0.05, 0.06, n=8); G.cyl('rust', 6.6, B, -3.72, 0.035, 1.2, n=8); G.cyl('rust', 5.66, B, -3.72, 0.03, 1.25, n=8)
    with on(C, bath, 'n', 5.9): mark(C, 'leak', 0, 1.6, 1.0, 2.2, 0.025); mark(C, 'rust', -0.3, 1.2, 0.6, 1.4, 0.028)
    G.tube('rust', [(1, B + 3.25, 3.45), (8.3, B + 3.25, 3.45)], 0.03, n=6); G.tube('iron', [(8.2, B + 3.4, -3.7), (8.2, B + 3.4, 3.7)], 0.05, n=8)
    for x in (2, 4, 6, 8): G.box('iron', x, B + 3.2, 3.6, 0.04, 0.4, 0.3)
    with on(C, bath, 'e', -2.9): vent(C, 0, 2.6, 0.6, 0.35)
    with on(C, bath, 's', 2.5): G.rod('chrome', (-0.3, 1.3, 0.08), (0.3, 1.3, 0.08), 0.012)
    # Basement services: flanges, hangers, valves, gauges and a cable tray.
    for k, z in enumerate((-6.5, -5.9, 2.6, 6.8)):
        y, r = 3.9 - k * .05, 0.08 + 0.03 * (k % 3)
        for x in np.arange(-7.5 + k * .4, 11, 3.2):
            with G.at(x, y, z, rz=pi / 2): G.cyl('iron', 0, -0.03, 0, r * 1.35, 0.06, n=10)
            G.rod('iron', (x + 1.2, y, z), (x + 1.2, 4.5, z), 0.012, n=4)
    for x in (-8.9,):
        G.box('galv', x + 0.3, 3.5, 0, 0.4, 0.04, 15.5)
        for i in range(4): G.tube('rubber', [(x + 0.18 + i * 0.08, 3.56, -7.8), (x + 0.18 + i * 0.08, 3.56, 7.8)], 0.02, n=4, cap=False)
    for side, a in (('n', -6), ('n', 5), ('n', 8.5), ('s', -1), ('s', 3), ('w', -5), ('w', 6.5)):
        with on(C, base, side, a, 0, 0.2): valve(C)
    for side, a in (('n', -1.5), ('s', 0.8), ('w', -3)):
        with on(C, base, side, a):
            G.box('dull', 0, 1.1, 0.12, 0.8, 1.0, 0.24, '#5a6a60', bev=0.02); G.box('iron', 0.3, 1.5, 0.25, 0.03, 0.15, 0.03)
            for i in (-1, 0, 1): G.cyl('galv', i * 0.2, 2.1, 0.08, 0.02, 2.4, n=6, cap=False)
            mark(C, 'rust', 0, 0.6, 0.8, 1.0, 0.01)
    along(C, base, [sack, bucket, cardboard, coil, toolbox, brickbit, leaning, paintcans], every=3.0, depth=0.35, r=0.4, clear=1.3)
    scatter(C, -8.5, -7.5, 10.5, 7.5, 40, [chips, brickbit, slat, paper], clear=0.8)
    for x, z in ((-6.8, 0), (1.5, -6.4), (6.5, 6.5)): floor_mark(C, 'soot', x, 0.004, z, 5)
    # Boiler rivet bands and extra gauges.
    for it in C.L['items']:
        if it['k'] != 'boiler': continue
        r, h = it['s'][0] / 2, it['s'][1]
        with G.at(*it['p'], ry=it['r']):
            for a in np.linspace(0, math.tau, 9)[:-1]: G.box('iron', math.cos(a + .4) * r, 0.3, math.sin(a + .4) * r, 0.05, h * .75 - 0.4, 0.05, skip='tb')
            G.tube('copper', [(r * .7, 1.0, r * .7), (r * .85, 1.0, r * .85), (r * .85, 2.6, r * .85), (r * .6, 2.9, r * .6)], 0.03, n=6)
            with G.at(-0.5, 1.6, r - 0.08, rx=pi / 2): G.cyl('brass', 0, 0, 0, 0.09, 0.08, n=12); G.cyl('porcelain', 0, 0.08, 0, 0.075, 0.005, n=12)
            with G.at(r * .85 + 0.05, 1.8, r * .85 + 0.05, ry=pi / 4), G.at(rx=pi / 2): G.torus('satin', 0, 0.05, 0, 0.12, 0.015, '#8a2a1a', n=12, k=4)


def streets(C):
    G = C.G
    F = lambda x0, z0, x1, z1: {'s': ((x0 + x1) / 2, z1, 0, x1 - x0), 'n': ((x0 + x1) / 2, z0, pi, x1 - x0), 'e': (x1, (z0 + z1) / 2, pi / 2, z1 - z0), 'w': (x0, (z0 + z1) / 2, -pi / 2, z1 - z0)}
    for s in C.L['slabs']:
        if s['k'] != 'warehouse': continue
        x0, _, z0, x1, y1, z1 = s['b']
        for f in s.get('faces', ''):
            cx, cz, ry, w = F(x0, z0, x1, z1)[f]
            with G.at(cx, 0, cz, ry=ry):
                loc = lambda a: (a - cx) if f == 's' else (cx - a) if f == 'n' else (cz - a) if f == 'e' else (a - cz)
                lo, hi = -w / 2, w / 2; sp = s.get('span', {}).get(f)
                if sp: lo, hi = sorted((loc(sp[0]), loc(sp[1])))
                lo, hi = max(lo, -55), min(hi, 55)
                with G.sharp(): cornice(G, 'concrete_d', lo, hi, y1 - 0.1, 0.6, dentil=1.2 if hi - lo < 60 else 0)
                for x in np.arange(lo + 6, hi - 3, 14): roofplant(C, x + C.r(-3, 3), y1 + 0.5, -C.r(2.5, 6))
                alley_ = f in s.get('alley', '')
                for i, x in enumerate(np.arange(lo + 2, hi - 1, 4.5 if alley_ else 6)):
                    x += C.r(-1.5, 1.5); kind = C.pick(['leak', 'rust', 'damp', 'crack2', 'soot', 'flyers', 'spall', 'moss'])
                    if 'shop' in s and abs(x - loc(s['shop'])) < 5: continue
                    if 'bay' in s and f == 's' and abs(x - loc(s['bay'])) < 4.5: continue
                    if s.get('shops'): kind = C.pick(['leak', 'crack2', 'rust']); ww = C.r(1.5, 2.5); mark(C, kind, x, C.r(7, 12), ww, ww, 0.012, layer=1 + i % 2); continue
                    ww = C.r(1.4, 2.6); y = {'leak': 4.3 - ww * .6, 'rust': 4.3 - ww * .6, 'damp': 0.6 + ww * .4, 'moss': 0.6 + ww * .35}.get(kind, C.r(1.6, 3.0))
                    mark(C, kind, x, y, ww, ww * (1.2 if kind in ('leak', 'rust') else 0.85), 0.012, layer=1 + i % 2)
                    if alley_ and i % 2 == 0:
                        p = G.world((x + 1, 0, 0.4))
                        if C.free(p, 0.35, 1.5):
                            C.take(p, 0.35)
                            with C.layer(), G.at(x + 1, 0, 0.4): C.pick([cardboard, milkcrate, tyre, bottles, flatcard, bucket])(C)
                if alley_ and hi - lo > 10:
                    for x in np.arange(lo + 4, hi, 8): G.box('iron', x, 4.3, 0.17, 0.05, 0.45, 0.34, skip='n')
    for i in range(46):
        x, z = C.r(-46, 40), C.r(-4, 4)
        if math.hypot(x - 2, z - 1.5) < 2.5: continue
        floor_mark(C, C.pick(['oil', 'crack', 'crack2', 'stain', 'oil']), x, 0.006, z, C.r(1.5, 3.5), layer=1 + i % 2)
    for x, z in ((-16, -1.5), (-10, 0.5), (8, 2.5), (24, -1)): floor_mark(C, 'tyre', x, 0.008, z, 2.4, 9, rot=pi / 2 + C.r(-.15, .15))
    floor_mark(C, 'soot', -7, 0.01, -3.5, 11, 8, rot=0)
    for i in range(24):
        x = C.r(-45, 40); z = C.pick((-5.8, 5.8))
        if z < 0 and (-36 < x < -30 or 17 < x < 23): continue
        floor_mark(C, C.pick(['gum', 'stain', 'crack']), x, 0.15, z, C.r(1, 1.8), layer=1 + i % 2)
    for s in C.L['slabs']:
        if s['k'] == 'asphalt' and not s.get('road'):
            x0, _, z0, x1, _, z1 = s['b']
            for i in range(8): floor_mark(C, C.pick(['oil', 'crack', 'stain', 'dust', 'moss']), C.r(x0 + 1, x1 - 1), 0.006, C.r(z0 + 1, z1 - 1), C.r(1.2, 2.4), layer=1 + i % 2)
            scatter(C, x0 + .2, z0 + .2, x1 - .2, z1 - .2, 9, [paper, wad, can, cup, lying_bottle], clear=0.5)
    scatter(C, -45, -4.4, 40, 4.4, 24, [paper, wad, can, cup], clear=1.5)
    # Kerbside clutter on the pavement.
    for x in np.arange(-44, 40, 5.5):
        for z, ry in ((-6.6, 0), (6.6, pi)):
            if z < 0 and (-37 < x < -29 or 16 < x < 24 or -12 < x < -2): continue
            p = (x + C.r(-1, 1), 0.15, z)
            if C.free(p, 0.4, 1.5) and C.free((p[0], 0, z), 0.4, 1.5):
                with C.layer(), G.at(*p, ry=ry): C.pick([cardboard, newspapers, milkcrate, bagsmall])(C)


def tvshop(C):
    G = C.G; S = R_(C, 'shop')
    room_marks(C, S, ['crack', 'leak', 'peel', 'stain', 'spall'], ['scuff', 'stain', 'dust', 'oil'], ['stain', 'soot'], 2.4)
    room_marks(C, R_(C, 'shopfront'), ['peel', 'scuff'], ['gum'], [], 2)
    # Conduit and junction boxes above the shelving, a dado rail and a ceiling fan.
    conduit(C, [(3.55, 3.2, -6.8), (3.55, 3.2, 6.8)], 0.018); conduit(C, [(3.55, 3.2, 0.6), (3.55, 1.2, 0.6)], 0.014)
    G.tube('rust', [(-3.4, 3.55, -6.9), (-3.4, 3.55, 6.9)], 0.04, n=8)
    for z in (-2, 2):
        G.rod('iron', (0, 3.8, z), (0, 3.35, z), 0.015); G.cyl('dull', 0, 3.25, z, 0.12, 0.12, '#5a5048', n=10)
        for i in range(4):
            with G.at(0, 3.3, z, ry=i * pi / 2 + z, rx=0.15): G.box('wood_dark', 0.4, 0, 0, 0.6, 0.012, 0.14)
    with on(C, S, 'w', -0.2): vent(C, 0, 0.25, 0.6, 0.3)
    for x in (-2.2, 2.2):
        with on(C, S, 'n', x): mark(C, 'leak', 0, 0.3, 1.4, 0.5, 0.01); G.box('wood_dark', 0, 0.46, 0.05, 1.7, 0.05, 0.12, bev=0.01)
    for x, z, f in ((2.6, -5.3, coil), (-2.6, -4.8, cardboard), (2.6, 0.6, toolbox), (-2.7, 3.2, newspapers), (1.2, -6.6, coil), (2.6, 3.6, cardboard)):
        if C.free((x, 0, z), 0.2, 0.8):
            with C.layer(1), G.at(x, 0, z, ry=C.r(0, 3)): f(C)
    scatter(C, -2.7, -6.5, 2.7, 4, 22, [paper, wad, cup, chips], clear=0.5)
    for i in range(5):
        s = 1 if i % 2 else -1; z = -5.5 + i * 2.3; cable(C, (s * 3.3, 2.9, z), (s * 3.3, 2.9, z + 1.6), 0.5, 0.01)
    # Stock on top of the shelving.
    for it in C.L['items']:
        if it['k'] != 'tvshelf': continue
        w = it['s'][0]
        with G.at(*it['p'], ry=it['r']):
            G.box('planks', 0, 2.8, 0, w, 0.04, it['s'][2])
            x = -w / 2 + 0.4
            while x < w / 2 - 0.4:
                if C.r() < 0.7:
                    with C.layer(), G.at(x, 2.84, 0, ry=C.r(-.2, .2), sc=0.8): C.pick([cardboard, newspapers, coil])(C)
                x += C.r(0.7, 1.3)


SETS = dict(alley=alley, drive=drive, tenement=tenement, oracle=oracle, stairs=stairs, eighth=eighth, walls=walls, streets=streets, tvshop=tvshop)


def finish(G, name, D):
    G.rooms = D['layout']['rooms']
    if name in SETS: SETS[name](Ctx(G, name, D))
