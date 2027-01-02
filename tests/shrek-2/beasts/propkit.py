"""Building blocks for hand props. Metres; see games/shrek-2/beasts/README.md for orientation."""
import math, json, os
import numpy as np
from beast import *

REG = {}


class Prop:
    def __init__(self, name, **meta):
        self.name, self.meta, self.ms = name, meta, []

    def __call__(self, m, mat):
        if isinstance(m, (list, tuple)):
            for x in m: self(x, mat)
            return m
        if m.n is None: m.normals()
        shade(m, mat); self.ms.append(m); return m

    def shift(self, d, rot=None, s=1.0):
        for m in self.ms: m.xform(t=d, rot=rot, s=s)


def prop(name=None, batch='b', ref=1.8, **meta):
    """Register a builder. ref: height of the holder it was sized for."""
    def deco(fn):
        n = name or fn.__name__; REG[n] = (batch, fn, dict(ref=ref, **meta)); return fn
    return deco


# ------------------------------------------------------------------ materials
def _wear(col, amt=0.5):
    def f(t):
        e = t['edge']; n = fbm(t.P, 60, 2, 7); t.mix(col, sstep(0.3, 0.9, e + n * 0.5) * amt)
    return f


def forged(col, r=0.3, extra=(), tarnish=0.25):
    def f(t):
        n = fbm(t.P, 50, 3, 2); t.mul(1 + 0.07 * n); t.rough = t.rough + 0.08 * n
        g = sstep(0.15, 0.6, fbm(t.P, 25, 3, 9)); t.mix(rgb(col) * 0.55, g * tarnish); t.rough = t.rough + g * 0.15
    return M('metal', col, r, [f] + list(extra))


def steel(col='#b8bcc4', r=0.32): return forged(col, r, [_wear('#e8ecf0', 0.6), lambda t: t.mul(1 + 0.06 * fbm(t.P * A(1, 1, 0.1), 200, 2, 4))])
def iron(col='#5c5e64', r=0.45): return forged(col, r, [stains('#6a3a20', 0.35, 40, 0.2), _wear('#a0a4aa', 0.5)], 0.4)
def gold(col=GOLD, r=0.28): return forged(col, r, [_wear('#fff0b0', 0.5)])
def brass(col='#d0a040', r=0.3): return forged(col, r, [_wear('#ffe8a0', 0.5)])
def silver(col='#c8ccd4', r=0.3): return forged(col, r, tarnish=0.15)


def wood(col='#8a5a34', axis=(0, 0, 1), r=0.6, extra=()):
    return M('wood', col, r, [vary(0.12, 12), grain(axis, 160, 0.16, 0.0008, tone(col, 0.6)), _wear(mixc(col, '#d8b088', 0.5), 0.5)] + list(extra))


def hide(col='#5a3420', wrap=0.0, axis=2):
    ex = []
    if wrap:
        def w(t):
            s = np.abs(np.sin((t.P[:, axis] + t.P[:, (axis + 1) % 3] * 0.3) / wrap * np.pi)); t.h = t.h + s * wrap * 0.15; t.mul(0.7 + 0.35 * s)
        ex.append(w)
    return M('leather', col, 0.55, [vary(0.14, 30), _wear(mixc(col, '#c0a080', 0.5), 0.5)] + ex)


def plain(col, cls='matte', r=None, v=0.06, f=30, extra=(), **kw): return M(cls, col, r, [vary(v, f, seed=len(str(col)) * 7)] + list(extra), **kw)
def gloss(col, r=0.18, **kw): return M('gloss', col, r, [vary(0.04, 20)] + list(kw.pop('extra', ())), **kw)
def glow(col, e=0.5, cls='glow'): return M(cls, col, 0.3, [vary(0.15, 60)], emit=e)
def paper(col='#e6d8b4', extra=()): return M('matte', col, 0.85, [vary(0.06, 25), stains('#b89a68', 0.3, 20, 0.3)] + list(extra))
def cloth_(col, cls='cloth', extra=()): return fabric(col, cls, v=0.08, extra=extra)


def writing(col='#3a2a20', step=0.012, axes=(0, 1), box=None, face=None, amt=0.8):
    """Rows of scribble."""
    def f(t):
        u, v = t.P[:, axes[0]], t.P[:, axes[1]]; row = np.floor(v / step); q = (v / step) % 1
        word = fbm(np.stack([u * 90, row * 3.1, row * 0], 1), 1, 2, 5) > -0.15
        ink = sstep(0.22, 0.1, np.abs(q - 0.5 + 0.12 * np.sin(u * 900))) * word
        if box: ink = ink * ((u > box[0]) & (u < box[1]) & (v > box[2]) & (v < box[3]))
        if face is not None: ink = ink * ((t.N @ A(face)) > 0.7)
        t.mix(col, ink * amt)
    return f


# ------------------------------------------------------------------ shapes
def rod(a, b, r0, r1=None, seg=10, bev=0.15):
    """Bevelled cylinder from a to b."""
    r1 = r0 if r1 is None else r1; L = np.linalg.norm(A(b) - A(a)); e = min(0.3, bev * max(r0, r1) / max(L, 1e-6))
    return along([(1e-4, 0), (r0 * 0.85, 0), (r0, e), (r1, 1 - e), (r1 * 0.85, 1), (1e-4, 1)], a, b, seg)


def zrod(z0, z1, r0, r1=None, x=0, y=0, seg=10): return rod((x, y, z0), (x, y, z1), r0, r1, seg)
def yrod(y0, y1, r0, r1=None, x=0, z=0, seg=12): return rod((x, y0, z), (x, y1, z), r0, r1, seg)


def zturn(prof, seg=12, x=0, y=0, smooth=0, s=1.0):
    """Lathe along +Z from (r, z)."""
    return turned(prof, seg, (x, y, 0), (90, 0, 0), s, smooth)


def yturn(prof, seg=16, c=(0, 0, 0), smooth=0, s=1.0, rot=None): return turned(prof, seg, c, rot, s, smooth)


def cup(prof, th=0.004, seg=16, c=(0, 0, 0), smooth=0, floor=None):
    """Hollow vessel from an outer (r, y) profile running bottom to top."""
    P = np.asarray(prof, float)
    if smooth: P = spline(P, smooth); P[:, 0] = np.maximum(P[:, 0], 1e-4)
    fl = P[0, 1] + th if floor is None else floor
    inner = [(max(r - th, 1e-4), y) for r, y in P[::-1] if y > fl and r > th * 1.5]
    return lathe([tuple(p) for p in P] + [(P[-1, 0] - th * 0.5, P[-1, 1] + th * 0.4)] + inner + [(1e-4, fl)], seg, c)


def box(c, half, r=0.004, rot=None, seg=1):
    m = rbox(c, half, r, seg, rot)
    q = np.abs(m.n); m.a['edge'] = sstep(0.98, 0.75, q.max(1)); return m


def ball(c, r, seg=10, rings=6, rot=None): return sphere(c, r, seg, rings, rot)
def path(pts, r, n=12, seg=6, **kw): return tube(pts, r, n, seg, **kw)
def hoop(c, R, r, axis='y', seg=20, sides=6, s=1.0):
    return ring(c, R, r, {'y': None, 'z': (90, 0, 0), 'x': (0, 0, 90)}[axis], seg, sides, s)


def blade(secs, prof='diamond', c=(0, 0, 0)):
    """Faceted blade along +Z. secs: (z, halfwidth in y, half thickness in x[, y offset])."""
    P = {'diamond': [(0, 1), (1, 0), (0, -1), (-1, 0)], 'flat': [(0.3, 1), (1, 0.4), (1, -0.4), (0.3, -1), (-0.3, -1), (-1, -0.4), (-1, 0.4), (-0.3, 1)],
         'edge': [(1, 1), (1, 0), (0, -1), (-1, 0), (-1, 1)]}[prof]
    P = np.array(P, float); out = []
    S = [(s[0], s[1], s[2], s[3] if len(s) > 3 else 0) for s in secs]
    for i in range(len(P)):
        a, b = P[i], P[(i + 1) % len(P)]
        G = np.array([[(q[0] * t + c[0], q[1] * w + o + c[1], z + c[2]) for q in (a, b)] for z, w, t, o in S])
        m = grid(G); cen = A(c[0], np.mean([s[3] for s in S]) + c[1], 0)
        rel = m.centers() - cen; rel[:, 2] = 0
        if (m.fnormals() * rel).sum() < 0: m.flip()
        m.a['edge'] = np.tile([abs(a[1]) ** 4, abs(b[1]) ** 4], len(S)); out.append(m)
    return merge(out)


def plate(pts, th, c=(0, 0, 0), plane='zy', bev=0.0, edge=1.0, smooth=0, ctr=None):
    """Extruded outline (star-shaped around ctr). plane names the axes of the two outline coordinates.
    bev: fraction of the outline pulled in on the faces; edge: thickness left at the rim (0..1)."""
    P = np.asarray(pts, float)
    if smooth: P = spline(P, smooth, closed=True)
    C = P.mean(0) if ctr is None else A(ctr)
    ax = {'zy': (2, 1, 0), 'xy': (0, 1, 2), 'xz': (0, 2, 1), 'yx': (1, 0, 2)}[plane]
    def W(Q, d):
        Q = np.atleast_2d(Q); o = np.zeros((len(Q), 3)); o[:, ax[0]] = Q[:, 0]; o[:, ax[1]] = Q[:, 1]; o[:, ax[2]] = d; return o + A(c)
    I = C + (P - C) * (1 - bev) if bev else P
    h, e = th / 2, th / 2 * edge; n = len(P); ms = []
    for sg in (1, -1):
        V = np.vstack([W(C, sg * h), W(I, sg * h)]); F = np.array([(0, i + 1, (i + 1) % n + 1) for i in range(n)])
        m = Mesh(V, F).normals()
        if m.n[0, ax[2]] * sg < 0: m.flip()
        m.fill('edge', 0.0); ms.append(m)
        if bev:
            g = grid(np.array([W(I, sg * h), W(P, sg * e)]), close_u=True)
            if g.n[:, ax[2]].mean() * sg < 0: g.flip()
            g.fill('edge', 1.0); ms.append(g)
    if e > 1e-6:
        g = grid(np.array([W(P, -e), W(P, e)]), close_u=True); orient_out(g, W(C, 0)[0]); g.fill('edge', 0.6); ms.append(g)
    return merge(ms)


def star(n=5, r=0.05, ri=0.45, rot=0.0):
    return [(math.cos(rot + i * math.pi / n) * r * (1 if i % 2 == 0 else ri), math.sin(rot + i * math.pi / n) * r * (1 if i % 2 == 0 else ri)) for i in range(2 * n)]


def star3(c, r, th, n=5, ri=0.45, rot=0.0, plane='zy'):
    """Puffy faceted star."""
    P = np.array(star(n, r, ri, rot)); ax = {'zy': (2, 1, 0), 'xy': (0, 1, 2), 'xz': (0, 2, 1)}[plane]
    def W(u, v, d): o = np.zeros(3); o[ax[0]] = u; o[ax[1]] = v; o[ax[2]] = d; return o + A(c)
    V, F = [], []
    for sg in (1, -1):
        for i in range(len(P)):
            a, b = W(*P[i], 0), W(*P[(i + 1) % len(P)], 0); m = W(0, 0, sg * th)
            nn = np.cross(a - m, b - m)
            if nn[ax[2]] * sg < 0: a, b = b, a
            k = len(V); V += [m, a, b]; F.append((k, k + 1, k + 2))
    return Mesh(V, F).normals()


def handle(x0, y0, y1, out=0.04, r=0.008, z=0.0):
    """Loop handle on the -Z side, attached at z=x0 between heights y0 and y1."""
    h = y1 - y0
    return path([(0, y1, x0), (0, y1 + h * 0.05, x0 - out * 0.8), (0, y0 + h * 0.5, x0 - out), (0, y0 + h * 0.05, x0 - out * 0.7), (0, y0 + h * 0.1, x0)], r, 12, 6)


def flame(c, h, r, d=(0, 0, 1)):
    d = norm(d); c = A(c); out = []
    for i, (k, o) in enumerate(((1, (0, 0, 0)), (0.7, (0.5, 0.2, 0)), (0.6, (-0.4, -0.3, 0)), (0.55, (0.1, 0.5, 0)))):
        b = c + A(o) * r; P = bez(b, b + d * h * k * 0.5 + A(o) * r * 0.6, b + d * h * k, n=7); t = np.linspace(0, 1, 7)
        out.append(sweep(P, r * k * np.sin(np.pi * (0.12 + 0.88 * t)) ** 0.8 + 1e-4, 7, capn=1))
    return merge(out)


# ------------------------------------------------------------------ export
def build(batch, size=1024):
    sk = Skel('custom'); sk.bone('root', None, (0, 0, 0))
    P = Pack('props_' + batch, size, size // 2); info = {}
    for n, (b, fn, meta) in REG.items():
        if b != batch: continue
        p = Prop(n, **meta); fn(p)
        ms = [m for m in p.ms if len(m.f)]
        allv = np.vstack([m.v for m in ms]); lo, hi = allv.min(0), allv.max(0); ext = float((hi - lo).max())
        occ = merge([Mesh(m.v, m.f, m.n) for m in ms]).bvh()
        k = float(np.clip(0.5 / ext, 0.6, 4.0))   # even out texel density between small and long props
        for m in ms:
            m.a['ao'] = 0.35 + 0.65 * occ.ao(m.v + m.n * ext * 0.002, m.n, 12, ext * 0.25, ext * 0.002)
            m.meta['dens'] = k * m.meta.get('dens', 1.0) * meta.get('dens', 1.0)
            if 'uv' in m.a: m.a['duv'] = m.a['uv'] * 1.5
            sk.rigid(m, 'root')
        ex = {kk: v for kk, v in p.meta.items() if kk != 'dens'}
        ex['box'] = [round(float(v), 4) for v in (*lo, *hi)]
        P.part(n, ms, sk, 'body', lods=((0.4, 0.03),), **ex); info[n] = 'props_' + batch
    P.build(84)
    return info
