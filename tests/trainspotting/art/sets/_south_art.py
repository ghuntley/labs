"""Finer joinery, upholstery and dressing for the rebuilt sets of `fall` and `london`.
Pictures come from the sheets painted by ../south/make.py."""
import os, json, math, random
import numpy as np
from _south import *
import _south
import kit as _kit
import shapes as SH
from shapes import rrect, oval, roundpoly, inset, skin, stack, slabx, slabz, slaby, sweep, hoop, soft
import labels as LB

_kit.CHAMFER |= {k for k, v in MORE.items() if k.startswith('s_') and v.get('kind') in ('wood', 'polish', 'paint', 'metal', 'laminate', 'leather')}
_south.NOLIT |= {k for k, v in MORE.items() if v.get('lit') or v.get('kind') == 'decal' or v.get('pane') or v.get('lamp')}
_south.BROAD |= {k for k, v in MORE.items() if k.startswith('s_') and v.get('tile') and v.get('kind') in ('plaster', 'paper', 'stone', 'floor', 'tile', 'cloth')}

for _k, _v in MORE.items():
    if _k.startswith('s_') and _v.get('tile'):
        {'paper': _south._dress.PAPERED, 'plaster': _south._dress.PLASTER, 'stone': _south._dress.MASONRY, 'floor': _south._dress.SMOOTH}.get(_v.get('kind'), set()).add(_k)
        if _v.get('kind') == 'cloth' and 'carpet' in _k: _south._dress.SOFT.add(_k)

_P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'south', 'sheets.json')
SHEET = json.load(open(_P)) if os.path.exists(_P) else {}


# ------------------------------------------------------------ pictures
def srect(k, part=(0, 0, 1, 1)):
    m, u0, v0, u1, v1, a = SHEET[k]; return m, (u0 + (u1 - u0) * part[0], v0 + (v1 - v0) * part[1], u0 + (u1 - u0) * part[2], v0 + (v1 - v0) * part[3])


def saspect(k): return SHEET[k][5]


def pic2(m, k, x, y, w=None, h=None, z=.004, rot=0, tint=None, part=(0, 0, 1, 1), mat=None):
    """A picture from the sheets, facing +Z and centred on (x, y)."""
    a = saspect(k) * (part[2] - part[0]) / (part[3] - part[1])
    if w is None: w = h * a
    if h is None: h = w / a
    mt, r = srect(k, part)
    with fine(m, 0), m.use(mat or mt, tint), m.at(x, y, z, rz=rot): m.card(0, -h / 2, 0, w, h, r)
    return w, h


def flat2(m, k, x, y, z, w=None, d=None, ry=0, **kw):
    """A picture lying face up, its top toward -Z."""
    with m.at(x, y, z, ry=ry, rx=-H90): return pic2(m, k, 0, 0, w, d, 0, **kw)


def wrap2(m, k, r, y0, y1, r2=None, a0=-1.6, a1=1.6, seg=10, x=0, z=0, part=(0, 0, 1, 1), tint=None):
    r2 = r if r2 is None else r2; a = np.linspace(a0, a1, seg + 1); mt, (u0, v0, u1, v1) = srect(k, part)
    G = np.array([[(x + rr * math.sin(t), y, z + rr * math.cos(t)) for t in a] for rr, y in ((r, y0), (r2, y1))])
    U, V_ = np.meshgrid(np.linspace(u0, u1, seg + 1), [v0, v1])
    with m.use(mt, tint): m.sheet(G, lambda c: c - [x, (y0 + y1) / 2, z], np.stack([U, V_], -1))


def disc2(m, k, x, y, z, r, seg=24, tint=None):
    mt, (u0, v0, u1, v1) = srect(k); a = np.linspace(0, 2 * PI, seg, endpoint=False); c, s = np.cos(a), np.sin(a)
    v = np.vstack([[x, y, z], np.stack([x + r * c, y + r * s, np.full(seg, z)], 1)])
    U, V_ = np.r_[.5, .5 + .5 * c], np.r_[.5, .5 + .5 * s]
    with m.use(mt, tint): m.add(v, [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)], np.tile([0, 0, 1.], (seg + 1, 1)), np.stack([u0 + (u1 - u0) * U, v0 + (v1 - v0) * V_], 1))


def framed(m, k, x, y, w=None, h=None, frame=('wood', '#4a3020'), f=.04, d=.035, z=0, tint=None):
    """A framed picture with a moulded surround."""
    a = saspect(k); w = w or h * a; h = h or w / a
    with fine(m), m.at(x, y, z):
        pic2(m, k, 0, 0, w, h, d * .4, tint=tint)
        M(m, frame); mould_rect(m, w, h, [(0, 0), (0, d * .55), (f * .25, d * .6), (f * .45, d), (f * .8, d), (f, d * .7), (f, 0)])


def mould_rect(m, w, h, prof, z=0):
    """A moulding mitred round a w x h rectangle in the XY plane. prof: [(outward, forward)] from the inside out."""
    P = np.asarray(prof, float); k = TILE.get(m.mat, 1) or 1
    for i in range(4):
        a = i * H90; L, D = (w / 2, h / 2) if i % 2 == 0 else (h / 2, w / 2)
        with m.at(0, 0, z, rz=a):
            for (o0, f0), (o1, f1) in zip(P, P[1:]):
                q = [(-L - o1, -D - o1, f1), (L + o1, -D - o1, f1), (L + o0, -D - o0, f0), (-L - o0, -D - o0, f0)]
                m.quad(*q, [(p[0] / k, (p[1] + p[2]) / k) for p in q], sub=0)


def moulding(m, x0, x1, y, prof, z=0, caps=True):
    """A moulding run along X on the wall plane. prof: [(forward, up)] from the bottom up."""
    P = [(f, y + u) for f, u in prof]; k = TILE.get(m.mat, 1) or 1; L = 0
    for (f0, y0), (f1, y1) in zip(P, P[1:]):
        l = math.hypot(f1 - f0, y1 - y0)
        m.quad((x0, y0, z + f0), (x1, y0, z + f0), (x1, y1, z + f1), (x0, y1, z + f1), [(x0 / k, L / k), (x1 / k, L / k), (x1 / k, (L + l) / k), (x0 / k, (L + l) / k)], sub=0); L += l
    if caps:
        Q_ = [(z, P[0][1])] + [(z + f, yy) for f, yy in P] + [(z, P[-1][1])]
        m.face([(x1, yy, zz) for zz, yy in Q_], (1, 0, 0)); m.face([(x0, yy, zz) for zz, yy in Q_], (-1, 0, 0))


SKIRT = [(.022, 0), (.022, .15), (.016, .165), (.016, .18), (.008, .2), (0, .2)]
DADO = [(0, -.03), (.015, -.025), (.03, -.005), (.035, .015), (.03, .03), (.012, .04), (0, .04)]
COVE = [(0, -.16), (.012, -.16), (.012, -.14), (.03, -.13), (.06, -.1), (.1, -.05), (.13, -.02), (.15, -.015), (.16, 0)]
CAP = [(0, 0), (.02, 0), (.03, .01), (.03, .03), (.02, .04), (0, .04)]


def runs(rm, k, top=9, pad=0.):
    """Clear stretches of wall k below height `top`, in world coordinates along it."""
    lo, hi = (rm.x0, rm.x1) if k in 'ns' else (rm.z0, rm.z1); out = []; c = lo
    G = []
    for o in rm.ops.get(k, []):
        if o.get('y', 0) >= top: continue
        w = {'n': rm.x0 + o['x'], 's': rm.x1 - o['x'], 'w': rm.z1 - o['x'], 'e': rm.z0 + o['x']}[k]; G.append((w - o['w'] / 2 - pad, w + o['w'] / 2 + pad))
    for a, b in sorted(G):
        if a > c: out.append((c, a))
        c = max(c, b)
    if c < hi: out.append((c, hi))
    return out


def along_wall(rm, k, top=9, pad=0.):
    """Yields the length of each clear stretch inside a frame at its middle."""
    for a, b in runs(rm, k, top, pad):
        with rm.on(k, (a + b) / 2): yield b - a


def trim(s, rm, y, prof, mat, sides='nsew', top=None, z=0):
    with fine(s):
        M(s, mat)
        for k in sides:
            for L in along_wall(rm, k, y + .1 if top is None else top): moulding(s, -L / 2, L / 2, y, prof, z, False)


# ------------------------------------------------------------ joinery
def panels(m, x0, x1, y0, y1, mat, w=.8, d=.025, gap=.006, z=0, vary=.07, seed=0, sub=None):
    """Flush veneered panels with shadow gaps."""
    r = random.Random(seed + int(x0 * 31 + y0 * 7)); n = max(1, round((x1 - x0) / w)); pw = (x1 - x0) / n
    m.m('matte', '#1a1410'); Q(m, x0, y0, x1, y1, z + .004)
    k = TILE.get(mat[0], 1) or 1
    for i in range(n):
        M(m, mat); m.tint = m.tint * r.uniform(1 - vary, 1 + vary); a, b = x0 + i * pw + gap / 2, x0 + (i + 1) * pw - gap / 2
        u, v = r.randrange(2) * .5, r.random()
        m.quad((a, y0, z + d), (b, y0, z + d), (b, y1, z + d), (a, y1, z + d), [(u, v), (u + (b - a) / k, v), (u + (b - a) / k, v + (y1 - y0) / k), (u, v + (y1 - y0) / k)], sub=sub)
        for xx, sg in ((a, -1), (b, 1)): m.face([(xx, y0, z), (xx, y0, z + d), (xx, y1, z + d), (xx, y1, z)], (sg, 0, 0))


def slats(m, x0, x1, y0, y1, mat, w=.06, d=.02, gap=.012, z=0, back='#1e1610'):
    """Vertical boarding with real gaps."""
    with fine(m, 0):
        if back: m.m('matte', back); Q(m, x0, y0, x1, y1, z + .002)
        n = max(1, round((x1 - x0) / (w + gap))); st = (x1 - x0) / n; M(m, mat); t0 = m.tint.copy(); r = random.Random(int(x0 * 100))
        for i in range(n):
            a = x0 + i * st + gap / 2; m.tint = t0 * r.uniform(.9, 1.08); m.box(a, y0, z, a + st - gap, y1, z + d, skip='bdt', bev=-1)


def fielded(m, x0, x1, y0, y1, mat, n=None, rows=1, z=0, stile=.08):
    """Raised and fielded panelling."""
    n = n or max(1, round((x1 - x0) / .6)); pw, ph = (x1 - x0) / n, (y1 - y0) / rows
    with fine(m):
        M(m, mat); m.box(x0, y0, z, x1, y1, z + .012, skip='b')
        for i in range(n):
            for j in range(rows):
                cx, cy = x0 + (i + .5) * pw, y0 + (j + .5) * ph; w, h = pw - stile, ph - stile
                with m.at(cx, cy, z + .012):
                    mould_rect(m, w - .06, h - .06, [(0, .012), (.0, .02), (.03, .02), (.03, 0)])
                    b = min(.06, w * .2); Q(m, -w / 2 + .04 + b, -h / 2 + .04 + b, w / 2 - .04 - b, h / 2 - .04 - b, .012)
                    mould_rect(m, w - .08 - 2 * b, h - .08 - 2 * b, [(0, .012), (b, 0)])


def top_(m, x0, z0, x1, z1, y, mat, th=.035, r=.012):
    """A slab with eased edges, its upper face at y."""
    M(m, mat); m.rbox(x0, y - th, z0, x1, y, z1, r, 2)


def turned(m, x, y, z, h, r=.025, seg=8, kind=0):
    """A turned leg."""
    P = [(.6, 0), (.7, .05), (.6, .3), (1, .45), (.75, .5), (.8, .8), (1, .85), (1, 1)] if kind == 0 else [(.55, 0), (.65, .1), (1, .7), (.8, .75), (1, .8), (1, 1)]
    m.lathe([(a * r, b * h) for a, b in P], seg, x, y, z)


def flush_door(m, x=0, w=.9, h=2.05, mat=('s_ash', None), frame=None, z=0, vision=False, kick=True, handle_='lever'):
    """A flush door in a lined frame, applied to a wall."""
    with fine(m), m.at(x, 0, z):
        M(m, frame or mat); m.box(-w / 2 - .07, 0, 0, -w / 2, h + .07, .05, skip='bd'); m.box(w / 2, 0, 0, w / 2 + .07, h + .07, .05, skip='bd'); m.box(-w / 2, h, 0, w / 2, h + .07, .05, skip='b')
        m.m('matte', '#120e0a'); Q(m, -w / 2, 0, w / 2, h, .01)
        M(m, mat); m.box(-w / 2 + .005, .008, 0, w / 2 - .005, h - .005, .03, skip='b')
        if vision:
            m.m('metal', '#8a8a88'); m.box(.05, 1.2, .03, .27, 1.75, .036, skip='b'); m.m('gloss', '#15191c'); Q(m, .07, 1.22, .25, 1.73, .037)
        m.m('chrome', '#a8a8a4')
        if kick: m.box(-w / 2 + .02, .02, .03, w / 2 - .02, .22, .033, skip='b', bev=-1)
        hx = w / 2 - .08
        if handle_ == 'lever':
            m.box(hx - .02, .92, .03, hx + .02, 1.14, .036, skip='b'); m.tube([(hx, 1.05, .036), (hx, 1.05, .09), (hx - .12, 1.05, .09)], .01, 6, True)
        else:
            m.box(hx - .04, 1.0, .03, hx + .04, 1.3, .034, skip='b', bev=-1)


# ------------------------------------------------------------ upholstery
def pad(m, x, y, z, w, h, d, r=.03, puff=.012, taper=1., n=6, tuft=None, seed=0, wob=0., lean=0.):
    """An upholstered pad centred on (x, y, z), its broad face toward +Z. taper narrows the top."""
    U, Vv = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(-1, 1, n + 1))
    k = TILE.get(m.mat, 1) or 1
    def P(u, v, f):
        hw = w / 2 * (1 + (taper - 1) * (v + 1) / 2)
        # round the outline's corners
        cu = np.maximum(np.abs(u) * hw - (hw - r), 0) / r; cv = np.maximum(np.abs(v) * h / 2 - (h / 2 - r), 0) / r
        l = np.sqrt(cu ** 2 + cv ** 2); sc = np.where(l > 1, 1 / np.maximum(l, 1e-6), 1)
        X = np.sign(u) * np.where(cu > 0, hw - r + cu * sc * r, np.abs(u) * hw); Y = np.sign(v) * np.where(cv > 0, h / 2 - r + cv * sc * r, np.abs(v) * h / 2)
        e = np.minimum((1 - np.abs(u)) * hw, (1 - np.abs(v)) * h / 2); roll = np.sqrt(np.clip(e / r, 0, 1) * (2 - np.clip(e / r, 0, 1)))
        Z = f * (d / 2 - r * .8 * (1 - roll))
        if f > 0:
            Z = Z + puff * (1 - u ** 2) * (1 - v ** 2)
            if tuft:
                tu, tv = tuft; a = (u + 1) / 2 * tu; b = (v + 1) / 2 * tv
                Z = Z + puff * 1.5 * (np.abs(np.sin(a * PI)) * (np.abs(np.sin(b * PI)) if tv else 1)) * roll
            if wob: Z = Z + wob * np.sin(u * 7 + seed) * np.sin(v * 5 + seed * 2) * roll
        return np.stack([x + X, y + Y, z + Z + lean * v], -1)
    # crowd samples toward the rim
    q = np.linspace(-1, 1, n + 1); q = np.sign(q) * (1 - (1 - np.abs(q)) ** 1.6) if n > 3 else q
    U, Vv = np.meshgrid(q, q)
    A, Bk = P(U, Vv, 1), P(U, Vv, -1)
    m.sheet(A, (0, 0, 1), A[..., :2] / k); m.sheet(Bk, (0, 0, -1), Bk[..., :2] / k)
    ring = lambda G: np.concatenate([G[0, :-1], G[:-1, -1], G[-1, :0:-1], G[:0:-1, 0], G[:1, 0]])
    ra, rb = ring(A), ring(Bk)
    m.sheet(np.array([ra, rb]), lambda c: (c - [x, y, z]) * [1, 1, 0])


def seatpad(m, x, y, z, w, d, th=.08, **k):
    """A seat cushion whose top is near y + th."""
    with m.at(x, y + th / 2, z, rx=-H90): pad(m, 0, 0, 0, w, d, th, **k)


def piping(m, w, h, r=.03, t=.006, z=0, taper=1.):
    P = rrect(w, h, r, 3); P[:, 0] *= 1 + (taper - 1) * (P[:, 1] / h + .5); P = np.vstack([P, P[:1]])
    m.tube(np.c_[P, np.full(len(P), z)], t, 4)


# ------------------------------------------------------------ small things
def tome(m, x, y, z, w=.17, d=.25, t=.045, c='#6a1a1a', ry=0, gilt=True):
    """A hardback lying flat."""
    with fine(m, 0), m.at(x, y, z, ry=ry):
        m.m('s_hide', c)
        m.box(-w / 2, 0, -d / 2, w / 2, .004, d / 2, bev=-1); m.box(-w / 2, t - .004, -d / 2, w / 2, t, d / 2, bev=-1); m.box(-w / 2, 0, -d / 2, -w / 2 + .006, t, d / 2, bev=-1)
        m.m('matte', '#cfc4a8'); m.box(-w / 2 + .006, .004, -d / 2 + .005, w / 2 - .005, t - .004, d / 2 - .005, skip='dtl', bev=-1)
        if gilt:
            m.m('gold', '#b89848')
            for f in (-.3, .3): m.box(-w / 2 - .001, .008, f * d - .004, -w / 2, t - .008, f * d + .004, skip='r', bev=-1)
            m.box(-w * .25, t, -d * .25, w * .25, t + .0008, -d * .2, skip='d', bev=-1)


def tomes(m, x, y, z, n=3, seed=0, ry=0, pal=('#6a1c1a', '#1e3a2c', '#1e2a48', '#8a7450', '#2a2624')):
    r = random.Random(seed)
    for i in range(n):
        t = r.uniform(.03, .06); tome(m, x + r.uniform(-.01, .01), y, z, r.uniform(.15, .19), r.uniform(.22, .27), t, r.choice(pal), ry + r.uniform(-.25, .25)); y += t
    return y


def sheets_(m, x, y, z, n=4, spread=.08, seed=0, ry=0, keys=('typed0', 'typed1', 'typed2')):
    r = random.Random(seed)
    for i in range(n): flat2(m, r.choice(keys), x + r.uniform(-spread, spread), y + .002 + i * .0012, z + r.uniform(-spread, spread), .21, .297, ry + r.uniform(-.4, .4), tint=.85)


def shelfrow(m, k, x0, x1, y, z, h=.26, depth=.18, seed=0):
    """A run of spines from a sheet, with page tops."""
    r = random.Random(seed); L = h * saspect(k); x = x0
    with fine(m, 0):
        while x < x1 - .02:
            a = r.uniform(0, .6) if x1 - x < L * .4 else 0; seg = min(x1 - x, L * (1 - a)); b = a + seg / L
            pic2(m, k, x + seg / 2, y + h / 2, seg, h, z, part=(a, 0, b, 1)); x += seg
        m.m('matte', '#8a7e68'); F(m, x0, z - depth, x1, z - .005, y + h * .86)


def carafe(m, x, y, z, glasses=2):
    with fine(m):
        m.m('clear'); m.lathe([(0, 0), (.05, 0), (.06, .03), (.06, .13), (.03, .2), (.035, .25)], 14, x, y, z)
        m.m('shine', '#5a6a70'); m.lathe([(0, .005), (.055, .03), (.055, .12), (0, .12)], 12, x, y, z)
        for i in range(glasses):
            gx = x + .12 + i * .08; m.m('clear'); m.lathe([(0, 0), (.028, 0), (.035, .1)], 10, gx, y, z + .03 * i); m.m('shine', '#6a7478'); m.cyl(gx, y, z + .03 * i, .028, .008, 10)


def gooseneck(m, x, y, z, ry=0):
    with fine(m), m.at(x, y, z, ry=ry):
        m.m('metal', '#1c1c1c'); m.lathe([(0, 0), (.06, 0), (.055, .02), (.02, .03)], 12)
        P = spline([(0, .03, 0), (0, .15, 0), (0, .27, .05), (0, .32, .16)], 4); m.tube(P, .006, 6)
        m.m('matte', '#141414'); m.rod(P[-1], P[-1] + nrm(P[-1] - P[-2]) * .06, .014, 8)


def wallclock(m, x, y, r=.16, k='clock', rim='#1c1c1c', z=0):
    with fine(m), m.at(x, y, z):
        m.m('plastic', rim)
        with m.at(rx=H90): m.lathe([(r, 0), (r, .035), (r * .95, .045), (r * .92, .03)], 24)
        disc2(m, k, 0, 0, .03, r * .96)


# ------------------------------------------------------------ drink
NONIC = [(.031, 0), (.033, .01), (.039, .1), (.0435, .118), (.0415, .135), (.042, .15)]
BEERS = {'lager': ('#b06a14', '#f0b040'), 'heavy': ('#6a2408', '#b0501a'), 'stout': ('#120a06', '#3a1e10'), 'bitter': ('#8a3a0c', '#d07a28')}


def lathe_c(m, prof, cols, seg=12, x=0, y=0, z=0):
    a = np.linspace(0, 2 * PI, seg + 1); P_ = np.asarray(prof, float)
    G = np.stack([x + P_[:, :1] * np.cos(a), y + np.broadcast_to(P_[:, 1:], (len(P_), seg + 1)), z + P_[:, :1] * np.sin(a)], -1)
    c = np.broadcast_to(np.array([col(k) if isinstance(k, str) else k for k in cols])[:, None], G.shape)
    m.grid(G, c=c, flip=True)


def glass_(m, x, y, z, fill_=.8, kind='lager', seg=12, hero=False):
    """A nonic pint glass, as full as asked."""
    R_ = lambda yy: float(np.interp(yy, [p[1] for p in NONIC], [p[0] for p in NONIC]))
    c0, c1 = (col(c) for c in BEERS[kind])
    with fine(m):
        m.m('shine', '#6e726c'); m.lathe([(0, 0), (.03, 0), (.0325, .012), (0, .012)], seg, x, y, z)
        top = .012 + .116 * max(fill_, .04)
        m.m('shine'); lathe_c(m, [(R_(.012) - .002, .012), (R_((top + .012) / 2) - .002, (top + .012) / 2), (R_(top) - .002, top)], [c0, c0 + (c1 - c0) * .6, c0 + (c1 - c0) * max(.5, fill_)], seg, x, y, z)
        hh = .022 if fill_ > .9 else .008 if fill_ > .1 else .002
        m.m('matte', '#cfc4aa' if kind != 'stout' else '#bfae8e'); m.lathe([(R_(top) - .002, top), (R_(top + hh) - .002, top + hh * .7), (R_(top + hh) - .006, top + hh), (0, top + hh + .002)], seg, x, y, z)
        if fill_ < .95 or hero: m.m('clear'); m.lathe(NONIC, seg, x, y, z)
        m.m('shine', '#70746f'); m.lathe([(.0423, .149), (.0424, .151), (.0405, .151)], seg, x, y, z)


def tumbler(m, x, y, z, c='#a85a14', fill_=.4):
    with fine(m):
        m.m('shine', '#7a807c'); m.cyl(x, y, z, .034, .012, 10)
        if fill_: m.m('shine', c); m.cyl(x, y + .012, z, .032, .07 * fill_, 10, .034)
        m.m('clear'); m.lathe([(.035, 0), (.039, .09)], 10, x, y, z)


def ashtray_(m, x, y, z, c='#5a3a14', seed=0):
    r = random.Random(seed)
    with fine(m):
        m.m('shine', c); m.lathe([(0, 0), (.06, 0), (.07, .012), (.07, .028), (.055, .03), (.048, .01), (0, .01)], 14, x, y, z)
        m.m('matte', '#6a6660'); m.cyl(x, y + .01, z, .045, .004, 10)
        for i in range(6):
            a = r.uniform(0, 6.28); d = r.uniform(.01, .035); b = r.uniform(0, 6.28); p = V(x + d * math.cos(a), y + .018, z + d * math.sin(a)); e = V(math.cos(b), .1, math.sin(b)) * .022
            m.m('matte', '#c08040'); m.rod(p, p + e, .004, 5); m.m('matte', '#d8d4c8'); m.rod(p + e, p + e * 1.4, .004, 5)


def spirit(m, x, y, z, i=0, seg=10, ry=0, flip=False):
    """A labelled bottle of spirits."""
    G = [('#8a4a10', .3, .04, .62, '#1a1a1a'), ('#7a3a0c', .29, .042, .6, '#a8843a'), ('#8a9498', .31, .038, .66, '#a01818'), ('#4a7a6a', .29, .04, .7, '#1a3a2a'), ('#3a1a08', .3, .042, .58, '#141414'),
         ('#5a1a10', .32, .04, .6, '#c8a048'), ('#7a8a98', .3, .038, .68, '#1a2a5a'), ('#8a4010', .28, .043, .64, '#141414'), ('#1e6a30', .3, .038, .6, '#d8d8d0'), ('#6a2a08', .28, .046, .5, '#c8a048')]
    c, h, r, nk, cap = G[i % 10]; s = h * nk; n = .014
    with fine(m), m.at(x, y + (h if flip else 0), z, ry=ry, rx=PI if flip else 0):
        m.m('shine', c); m.lathe([(r * .9, 0), (r, .01), (r, s), (r * .8, s + .03), (n * 1.2, s + .07), (n, h - .02)], seg)
        wrap2(m, 'spirit%d' % (i % 10), r + .001, .035, min(s - .01, .035 + r * 2.6), a0=-1.2, a1=1.2, seg=6)
        m.m('shine', cap); m.cyl(0, h - .035, 0, n * 1.15, .035, 8)


def beerbottle(m, x, y, z, i=0, seg=8, ry=0):
    with fine(m), m.at(x, y, z, ry=ry):
        m.m('shine', ('#3a1c08', '#1e3a18')[i % 2]); m.lathe([(.028, 0), (.031, .01), (.031, .13), (.014, .18), (.012, .225)], seg)
        SH.wrap(m, ('beer1', 'beer2')[i % 2], .0318, .03, .11, a0=-1.8, a1=1.8, seg=6); m.m('shine', '#b89840'); m.cyl(0, .222, 0, .014, .012, 6)


def tabletop(m, x, y, z, r=.3, n=6, seed=0, kinds=('lager', 'heavy', 'stout'), tray=True, mats=True):
    """The leavings of several rounds on a table."""
    q = random.Random(seed); pts = []
    if tray: ashtray_(m, x + .03, y, z - .02, seed=seed); pts.append((x + .03, z - .02))
    for i in range(n * 6):
        if len(pts) > n: break
        a, d = q.uniform(0, 6.28), r * math.sqrt(q.uniform(.15, 1)); px, pz = x + d * math.cos(a), z + d * math.sin(a)
        if any(math.hypot(px - a_, pz - b_) < .11 for a_, b_ in pts): continue
        pts.append((px, pz)); yy = y
        if mats and q.random() < .5: flat2(m, 'mat%d' % q.randrange(5), px, y + .002, pz, .09, .09, q.uniform(0, 3)); yy += .003
        glass_(m, px, yy, pz, q.choice((0, 0, .2, .45, .7, 1, 1)), q.choice(kinds), 10)


# ------------------------------------------------------------ finishing
def dim(s, fn, mats=None):
    """Scales vertex colours by fn(v, n) -> per-vertex gain, to hold parts of a room down."""
    for mat in [k for k in s.g if k not in _south.NOLIT and (mats is None or k in mats)]:
        out = []
        for v, n, uv, c, t in s.g[mat]:
            g = np.asarray(fn(v, n), float); out.append((v, n, uv, c * (g[:, None] if g.ndim == 1 else g), t))
        s.g[mat] = out


def keylight(s, x, y, z, c='#ffe0c0', p=1., r=6, bake=None, ch=1, live=True):
    s.light(x, y, z, c, p, r, 'lamp' if live else 'fill', ch, bake)
