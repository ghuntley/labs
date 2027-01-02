"""Helpers for describing sets. `from setkit import *` in sets/<owner>.py."""
import math, sys
import numpy as np
from scene import *
from arch import *
import props as PR
import bridge

N, S_, E, W_ = PI, 0, PI / 2, -PI / 2  # facings: N faces -Z, S_ faces +Z, E faces +X
SETS = {}


def reg(f):
    """Registers a set builder in the calling module's SETS."""
    sys._getframe(1).f_globals.setdefault('SETS', {})[f.__name__] = f; return f


def face_to(x, z, tx, tz): return math.atan2(tx - x, tz - z)


def A(s, name, x, z, tx=None, tz=None, ry=0, y=None):
    """An anchor at (x, z), facing (tx, tz) or the yaw ry."""
    r = face_to(x, z, tx, tz) if tx is not None else ry
    if y is None: y = s.h(x, z) if hasattr(s, 'Hm') else 0
    s.anchor(name, x, z, r, y)


def bounds(s, W, D, cx=0, cz=0): s.meta['bounds'] = [cx - W / 2, cz - D / 2, cx + W / 2, cz + D / 2]


def lamp(s, x, y, z, p=1.0, r=7, c='#ffb878'): s.light(x, y, z, c, p, r)


def pendant(s, x, y, z, H, p=1.0):
    s0 = s.sub; s.sub = 0
    s.m('metal', '#222222'); s.rod((x, y + .2, z), (x, H, z), .008, 4)
    s.m('glow', '#806040'); s.lathe([(.2, y), (.07, y + .22)], 12, x, 0, z); s.lathe([(.07, y + .22), (.2, y)], 12, x, 0, z)
    s.sub = s0; lamp(s, x, y - .1, z, p)


def ceil_light(s, x, z, H, p=1.0, r=8):
    s.m('glow', '#a08060'); s.lathe([(0, H - .15), (.2, H - .08), (.22, H)], 12, x, 0, z); lamp(s, x, H - .4, z, p, r)


def win(x, w=1.3, h=1.9, y=.8, **k): return dict(x=x, y=y, w=w, h=h, **k)
def dr(x, w=1.0, h=2.2, c='#d8d0c0', mat='paint', **k): return dict(x=x, w=w, h=h, d=dict(c=c, mat=mat), **k)
def gw(x, w=1.6, h=4, y=2, **k): return dict(x=x, y=y, w=w, h=h, kind='gothic', fit='gothic', **k)


def room(name, W, D, H, walls, floor, ops, view='suburb', ceil=('plaster', '#e8e2d4'), curtain=None, light=1.3, rng=9, fit=None, seed=1, **kw):
    s = Set(name, seed); bounds(s, W, D); s.meta.update(view=view, H=H, vb=[[-W / 2, 0, -D / 2], [W / 2, H, D / 2]])
    if W * D > 150: s.sub = 1.0
    R = Room(s, W, D, H); R.shell(walls, floor, ceil, ops, **kw); R.fit(ops, curtain=curtain, light=light, rng=rng, **(fit or {}))
    s.R_ = R; s.W, s.D, s.H = W, D, H
    return s


def on(s, side, x, name, out=None, sc=1, y=0, ry=0, **k):
    """Stand a prop against a wall."""
    g = prop_geo(name); d = (-g['lo'][2] * sc + .03) if out is None else out
    px, pz, a = s.R_.pt(side, x, d); s.prop(name, px, y, pz, a + ry, sc, **k); return px, pz


def at(s, name, side, x, out=1.0, face=True):
    px, pz, a = s.R_.pt(side, x, out); s.anchor(name, px, pz, a + PI if face else a)


def pic(s, side, x, k, y=1.8, w=1.0, h=.8, **kw):
    with s.R_.on(side, x): painting(s, k, 0, y, w, h, **kw)


def seat(s, name, prop, x, z, tx, tz, sc=1):
    r = face_to(x, z, tx, tz); s.prop(prop, x, 0, z, r, sc); s.anchor(name, x, z, r)


def stand(s, name, x, z, tx=0, tz=0): A(s, name, x, z, tx, tz)


def std(s, x, z, p=1.0): s.prop('stdlamp', x, 0, z); lamp(s, x, 1.5, z, p, 7)


def chand(s, x, z, p=1.0, r=9): s.prop('chandelier', x, s.H - 1.3, z, solid=False); lamp(s, x, s.H - 1.3, z, p, r)


def candles(s, x, y, z, p=.8, r=6): s.light(x, y, z, '#ffa850', p, r, 'candle')


def truss(s, W, D, H, rise, n, wallm, mat=('wood', '#5a4434')):
    """Open timber roof with gable infill; ridge along Z."""
    s0 = s.sub; s.sub = 0
    for sg in (-1, 1):
        s.m('planks', '#5a4a3c'); s.face([(sg * W / 2, H, -D / 2), (sg * W / 2, H, D / 2), (0, H + rise, D / 2), (0, H + rise, -D / 2)], (-sg, -1, 0))
        s.m(*wallm); s.face([(-W / 2, H, sg * D / 2), (W / 2, H, sg * D / 2), (0, H + rise, sg * D / 2)], (0, 0, -sg))
    s.m(*mat)
    for i in range(n + 1):
        z = -D / 2 + .15 + (D - .3) * i / n
        s.beam((-W / 2, H, z), (W / 2, H, z), .2, .25); s.beam((0, H, z), (0, H + rise, z), .18)
        for sg in (-1, 1): s.beam((sg * W / 2, H, z), (0, H + rise - .1, z), .18, .22); s.beam((0, H + .3, z), (sg * W / 4, H + rise / 2, z), .12)
    s.beam((0, H + rise - .15, -D / 2), (0, H + rise - .15, D / 2), .2)
    s.sub = s0


def dais(s, x0, z0, x1, z1, h, mat=('flag', None)):
    s.m(*mat); s.box(x0, 0, z0, x1, h, z1, skip='d'); s.floor(x0, z0, x1, z1, h)


def land(name, size, b, layers=('grass', 'path', 'leaves', 'mud'), seed=1, n=129, season='summer', **meta):
    s = Land(name, size, n, layers, seed); s.meta.update(bounds=list(b), season=season, **meta); s.clear = []; return s


def keep(s, x, z, r): s.clear.append((x, z, r))


def free(s, x, z, pad=0):
    if any((x - a) ** 2 + (z - b) ** 2 < (r + pad) ** 2 for a, b, r in s.clear): return False
    for w in s.water:
        if w['r'][0] < x < w['r'][2] and w['r'][1] < z < w['r'][3] and s.h(x, z) < w['y'] + .3: return False
    for c in s.cols:
        if c[0] == 0:
            ca, sa = math.cos(c[5]), math.sin(c[5]); dx, dz = x - c[1], z - c[2]
            if abs(dx * ca - dz * sa) < c[3] + pad + 1 and abs(dx * sa + dz * ca) < c[4] + pad + 1: return False
    return True


def woods(s, kinds, n, area=None, ok=None, mind=5, sc=(.8, 1.25), pad=2):
    h = s.size / 2 - 3; area = area or (s.cx - h, s.cz - h, s.cx + h, s.cz + h)
    for k in kinds: s.scatter(k, max(1, n // len(kinds)), area, lambda x, z: free(s, x, z, pad) and (ok is None or ok(x, z)), sc, mind)


def undergrowth(s, n, area=None, kinds=('fern', 'bush', 'bramble'), ok=None):
    woods(s, kinds, n, area, ok, 1.5, (.7, 1.4), 0)


def horizon(s, n=120, r0=None, kind='far'):
    r0 = r0 or s.size / 2
    for i in range(n):
        a = s.rng.uniform(0, 2 * PI); r = r0 * s.rng.uniform(.95, 1.8); x, z = s.cx + math.cos(a) * r, s.cz + math.sin(a) * r
        sd = s.meta.get('seaDir')
        if sd and (math.cos(a) * sd[0] + math.sin(a) * sd[1]) > .1: continue
        s.tree(kind, x, z, s.rng.uniform(1, 1.8), s.h(x, z) - 1, False)


def river(s, pts, w, y, depth=1.6, bank=5, layer=3, local=0, **k):
    P = spline(pts, 8); d = pdist(s.X, s.Z, P)
    t = sstep(w * .25, w * .5 + bank, d)
    H = (y - depth) * (1 - t) + np.maximum(s.Hm, y + .5) * t
    if local: f = sstep(local, local * 2, d); H = H * (1 - f) + s.Hm * f
    s.Hm = H
    s.paint(layer, 1 - sstep(w * .5, w * .5 + bank * .7, d))
    lo, hi = P.min(0) - w - bank, P.max(0) + w + bank
    s.water.append(dict(r=[float(lo[0]), float(lo[1]), float(hi[0]), float(hi[1])], y=y, **k))
    return P


def pond(s, x, z, rx, rz, y, depth=1.5, layer=3, **k):
    d = np.hypot((s.X - x) / rx, (s.Z - z) / rz) + (fbm(s.X, s.Z, .1, 2, 3) - .5) * .3
    t = sstep(.5, 1.5, d); s.Hm = (y - depth) * (1 - t) + np.maximum(s.Hm, y + .4) * t
    s.paint(layer, 1 - sstep(.9, 1.25, d))
    s.water.append(dict(r=[x - rx * 1.5, z - rz * 1.5, x + rx * 1.5, z + rz * 1.5], y=y, **k))


def slab(s, x0, z0, x1, z1, mat, y=.03, tint=None):
    s.m(mat, tint); s.quad((x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0))
    s.meta.setdefault('nograss', []).append([x0, z0, x1, z1])


def streetlamp(s, x, z, ry=0, light=True):
    y = s.h(x, z); s.prop('lamp', x, y, z, ry, solid=False); s.post(x, z, .2)
    s.effect('glow', x, y + 3.5, z, s=3, i=.8, night=1)
    if light: s.light(x, y + 3.3, z, '#ffb070', 1.6, 14)


def sign(s, text, x, y, z, ry=0, w=2, h=.5, bg='#1e2a24', fg='#e8d8a8'):
    p = s.w((x, y, z)); s.meta.setdefault('signs', []).append([text, round(float(p[0]), 2), round(float(p[1]), 2), round(float(p[2]), 2), round(s.yaw() + ry, 3), w, h, bg, fg])


def hedge(s, a, b, sc=1):
    L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, int(L / (1.8 * sc)))
    for i in range(n + 1): s.tree('hedge', a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, sc * s.rng.uniform(.9, 1.1), ry=math.atan2(b[0] - a[0], b[1] - a[1]))
    with s.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry=math.atan2(b[0] - a[0], b[1] - a[1])): s.solid(-.8 * sc, -L / 2, .8 * sc, L / 2, 1.8)


def town(name, size, b, seed, **k):
    s = land(name, size, b, ('asphalt', 'paving', 'slab', 'grass'), seed, 65, 'summer', grass=0, hills=8, **k); s.shape(lambda x, z: 0 * x); return s


def pavement(s, x0, z0, x1, z1, mat='paving'):
    s.m(mat); s.box(x0, -.1, z0, x1, .12, z1, skip='d'); s.floor(x0, z0, x1, z1, .12)


def roadway(s, pts, w=6.5, name='road', mat='road', graded=False):
    P = spline(pts, 12); d = pdist(s.X, s.Z, P)
    # smooth heights along the route
    hs = np.array([s.h(*p) for p in P]); k = np.ones(15) / 15; hs = np.convolve(np.pad(hs, 7, mode='edge'), k, 'valid')
    best = np.full(s.X.shape, 1e9)
    if graded:  # a long road over hills: heights run evenly between its points, and the tarmac is laid later
        bed = np.zeros(s.X.shape)
        for i in range(len(P) - 1):
            (ax, az), (bx, bz) = P[i], P[i + 1]; ex, ez = bx - ax, bz - az
            u = np.clip(((s.X - ax) * ex + (s.Z - az) * ez) / (ex * ex + ez * ez + 1e-9), 0, 1)
            dd = (s.X - ax - ex * u) ** 2 + (s.Z - az - ez * u) ** 2; m = dd < best
            best[m] = dd[m]; bed[m] = hs[i] + (hs[i + 1] - hs[i]) * u[m]
        t = 1 - sstep(w * .6 + 2, w * .6 + 12, d); s.bed = (bed, t)
    else:
        idx = np.zeros(s.X.shape, int)
        for i, (x, z) in enumerate(P):
            dd = (s.X - x) ** 2 + (s.Z - z) ** 2; m = dd < best; best[m] = dd[m]; idx[m] = i
        t = 1 - sstep(w * .6, w * .6 + 10, d); bed = hs[idx]
    s.Hm = s.Hm * (1 - t) + bed * t
    s.paint(1, 1 - sstep(w * .5, w * .5 + 1.5, d))
    if not graded: s.ribbon(P, w, mat, .06)
    s.paths[name] = [[round(float(a), 1), round(float(b), 1)] for a, b in P[::2]]
    return P, d


def along(P, i, off):
    i = max(1, min(len(P) - 2, i)); t = P[i + 1] - P[i - 1]; t = t / np.linalg.norm(t); n = np.array([-t[1], t[0]])
    return P[i] + n * off, math.atan2(t[0], t[1])



def contract(s, table):
    """Applies the agreed anchors of a shared set: {name: (x, z, ry) or (x, z, ry, y)}."""
    for k, v in table.items(): A(s, k, v[0], v[1], ry=v[2], y=v[3] if len(v) > 3 else None)


def cam(s, name, pos, at, fov=45, **k):
    """A named camera for scenes: g.camera(name) or `!cam name`."""
    s.extra.setdefault('cams', {})[name] = dict(pos=[round(float(c), 2) for c in pos], at=[round(float(c), 2) for c in at], fov=fov, **k)


def dress_with(s, path):
    """Attaches a runtime graphics module (path under js/, e.g. 'acts/early/gfx/cabin.js') to every scene in this set."""
    s.extra['gfx'] = path
