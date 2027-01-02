# Surface painters. Each takes a Surf and a set of texels and fills colour (linear), roughness,
# metalness, height in metres, occlusion and emission. Scanned CC0 maps supply the grain.
import os, io, math, functools
import numpy as np, cv2
from core import Surf, C, srgb2lin, lin2srgb, load_img, fetch, norm, WORK
from nz import fbm, ridge, cells, ss, mix, sample

USED = set()

# ------------------------------------------------------------------ scanned maps
class Tex:
    def __init__(s, src, res=1024):
        if src[0].isupper(): f = fetch.acg(src); USED.add('acg:' + src); s.size = 1.0
        else: f = fetch.ph_tex(src); USED.add('ph:' + src); s.size = fetch.ph_size(src)
        ld = lambda k, m='RGB': load_img(f[k], m, res) if k in f else None
        c = ld('c'); s.c = srgb2lin(c) if c is not None else np.full((res, res, 3), 0.5, np.float32)
        n = ld('n'); s.n = n[..., :2] * 2 - 1 if n is not None else np.zeros((res, res, 2), np.float32)
        arm = ld('arm')
        if arm is not None: s.ao, s.r, s.m = arm[..., 0], arm[..., 1], arm[..., 2]
        else:
            s.r = ld('r', 'L'); s.ao = ld('ao', 'L'); s.m = ld('m', 'L'); s.o = ld('o', 'L')
            if s.r is None: s.r = s.o if s.o is not None else (s.c[..., 1] if c is not None else np.full((res, res), 0.5, np.float32))
            if s.ao is None: s.ao = np.ones((res, res), np.float32)
            if s.m is None: s.m = np.zeros((res, res), np.float32)
        h = ld('h', 'L'); s.h = h if h is not None else s.c.mean(-1)
        s.avg = s.c.reshape(-1, 3).mean(0); s.lum = s.c @ np.float32([0.3, 0.6, 0.1]); s.lavg = float(s.lum.mean())
        s.ravg, s.rsd = float(s.r.mean()), float(s.r.std()) + 1e-3
        lo, hi = np.percentile(s.h, [2, 98]); s.h = np.clip((s.h - lo) / max(hi - lo, 1e-3), 0, 1)
        s.pack = np.dstack([s.c, s.r, s.ao, s.h, s.m]).astype(np.float32)
        s.mips = [s.pack]
        while s.mips[-1].shape[0] > 16: s.mips.append(cv2.resize(s.mips[-1], None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA))
    def at(s, uv, foot=0.0):
        """foot: texel footprint in uv units."""
        lv = int(np.clip(math.floor(math.log2(max(foot * s.pack.shape[0], 1)) + 0.3), 0, len(s.mips) - 1)) if foot > 0 else 0
        return sample(s.mips[lv], uv)

@functools.lru_cache(None)
def tex(src): return Tex(src)


class S:  # sampled maps
    def __init__(s, a, t):
        s.c, s.r, s.ao, s.h, s.m = a[:, :3], a[:, 3], a[:, 4], a[:, 5], a[:, 6]; s.t = t
        s.l = (s.c @ np.float32([0.3, 0.6, 0.1])) / max(t.lavg, 1e-3)   # relative luminance
        s.rv = np.clip((s.r - t.ravg) / t.rsd, -2.5, 2.5)               # roughness variation in sigmas
    def tint(s, c, con=1.0, keep=0.0):
        col = C(c)[None] * np.maximum(1 + (s.l - 1) * con, 0.05)[:, None]
        return col if not keep else mix(col, s.c / np.maximum(s.t.avg, 1e-3) * C(c), keep)


def tri(X, src, size=None, rot=False, world=False, sharp=6):
    """Triplanar lookup in the piece's frame; image x runs along the piece's long axis."""
    t = tex(src); size = size or t.size
    P, N = (X.P, X.N) if world else (X.L + X.seed[:, None] * np.float32([1.37, 0.71, 2.11]), X.LN)
    w = np.abs(N) ** sharp; w /= w.sum(1, keepdims=True) + 1e-9
    foot = float(np.median(X.texel)) / size; out = np.zeros((X.n, 7), np.float32)
    for ax, (u, v) in ((0, (1, 2)), (1, (0, 2)), (2, (0, 1))):
        i = np.nonzero(w[:, ax] > 0.02)[0]
        if not len(i): continue
        uv = np.c_[P[i, u], -P[i, v]] / size
        if rot: uv = uv[:, ::-1]
        out[i] += t.at(uv, foot) * w[i, ax, None]
    out /= np.maximum(np.where(w > 0.02, w, 0).sum(1, keepdims=True), 1e-6)
    return S(out, t)

def uvs(X, src, size=None, rot=False):
    t = tex(src); size = size or t.size; uv = X.UV / size * np.float32([1, -1])
    return S(t.at(uv[:, ::-1] if rot else uv, float(np.median(X.texel)) / size), t)


# ------------------------------------------------------------------ output
class Out:
    def __init__(s, n):
        s.n = n; s.c = np.full((n, 3), 0.5, np.float32); s.r = np.full(n, 0.5, np.float32); s.m = np.zeros(n, np.float32)
        s.h = np.zeros(n, np.float32); s.ao = np.ones(n, np.float32); s.e = np.zeros((n, 3), np.float32); s.a = np.ones(n, np.float32)
        s.dn = np.zeros((n, 3), np.float32); s.hm = np.ones(n, np.float32); s.g = np.ones(n, np.float32)  # g: how much weathering sticks
        s.used_e = s.used_a = False
    K = ('c', 'r', 'm', 'h', 'ao', 'e', 'a', 'dn', 'hm', 'g')
    def set(s, **k):
        for a, v in k.items():
            if v is None: continue
            cur = getattr(s, a); v = np.asarray(v, np.float32)
            if a == 'e' and v.ndim == 1 and len(v) == s.n: v = np.repeat(v[:, None], 3, 1)
            setattr(s, a, np.broadcast_to(v, cur.shape).astype(np.float32).copy())
            if a == 'e' and np.any(v > 0): s.used_e = True
            if a == 'a' and np.any(v < 1): s.used_a = True
        return s
    def put(s, i, o):
        for a in s.K: getattr(s, a)[i] = getattr(o, a)
        s.used_e |= o.used_e; s.used_a |= o.used_a
    def over(s, k, c=None, r=None, m=None, h=None):
        """Lay another material over this one by mask k."""
        k = np.clip(k, 0, 1).astype(np.float32)
        if c is not None: s.c = mix(s.c, C(c) if isinstance(c, str) else c, k)
        if r is not None: s.r = s.r + (r - s.r) * k
        if m is not None: s.m = s.m + (m - s.m) * k
        if h is not None: s.h = s.h + h * k
        return s

PAINT = {}
def painter(f): PAINT[f.__name__] = f; return f

def paint(mat, X):
    o = Out(X.n); o.set(c=C(mat.c), r=mat.r, m=mat.m)
    PAINT[mat.kind](mat, X, o, **{k: v for k, v in mat.p.items() if k not in ('noedge', 'fn', 'emit', 'g', 'alpha')})
    if 'emit' in mat.p: o.set(e=C(mat.p['emit']) if isinstance(mat.p['emit'], str) else mat.p['emit'])
    if 'g' in mat.p: o.set(g=mat.p['g'])
    if 'alpha' in mat.p: o.set(a=mat.p['alpha'])
    if 'fn' in mat.p: mat.p['fn'](X, o)
    return o

def N3(X, f, oct=4, seed=0, st=(1, 1, 1)):
    """Noise in object space; f in cycles per metre."""
    return fbm(X.P * np.float32(st), f, oct, seed)
def NL(X, f, oct=4, seed=0, st=(1, 1, 1)):
    return fbm((X.L + X.seed[:, None] * 3.1) * np.float32(st), f, oct, seed)
def wear(X, k=0.5, f=None, seed=3):
    """Chipped-edge mask, 0..1."""
    if k <= 0: return np.zeros(X.n, np.float32)
    f = f or 40 / X.scale
    big = ss(0.02, 0.08, np.sort(X.size, 1)[:, 1] / X.scale)
    e = np.maximum(X.edge, ss(0.35, 0.7, X.cvx) * 0.6 * big)
    n = N3(X, f, 5, seed); n2 = N3(X, f * 0.12, 3, seed + 9)
    v = e * (0.5 + 0.7 * k) + (n - 0.5) * 1.1 + (n2 - 0.5) * 0.9
    return ss(0.55, 0.68, v) * min(1, k * 2.2) * (e > 0.02)

def grime(X, k=0.5, seed=5):
    n = N3(X, 8 / X.scale, 4, seed)
    return np.clip((ss(0.95, 0.35, X.ao) * 0.8 + ss(0.9, 0.4, X.cav) * 0.6) * (0.4 + 1.2 * n) * k * 1.6, 0, 1)
def streaks(X, f=None, seed=11):
    f = f or 25 / X.scale; return N3(X, f, 4, seed, (1, 0.08, 1))


# ------------------------------------------------------------------ painters
@painter
def flat(m, X, o, var=0.06, bump=0.0, f=40.0):
    n = N3(X, f / X.scale, 3, 1); o.c *= (1 + (n - 0.5) * var * 2)[:, None]; o.r = o.r + (n - 0.5) * 0.1; o.h = (n - 0.5) * bump

@painter
def scan(m, X, o, src='rough_wood', size=None, tint=False, con=1.0, keep=0.3, gain=1.0, bump=0.002, rr=None, rot=False, uv=False, sat=1.0, world=False):
    t = uvs(X, src, size, rot) if uv else tri(X, src, size, rot, world)
    c = t.tint(m.c, con, keep) if tint else t.c * gain
    if sat != 1: l = c.mean(1, keepdims=True); c = np.maximum(l + (c - l) * sat, 0)
    r = t.r if rr is None else (rr[0] + (rr[1] - rr[0]) * np.clip(0.5 + t.rv * 0.25, 0, 1)) if isinstance(rr, tuple) else rr + t.rv * 0.06
    o.set(c=c * (0.6 + 0.4 * t.ao)[:, None], r=r, h=t.h * bump, ao=0.5 + 0.5 * t.ao)

WOODS = {'raw': ('Wood049', False), 'old': ('rough_wood', True), 'pine': ('Wood092', True), 'dark': ('Wood051', False), 'oak': ('oak_veneer_01', True),
         'fine': ('Wood066', False), 'mahog': ('sapele_veneer', True), 'teak': ('teak_veneer', True), 'worn': ('wood_table_worn', True), 'ply': ('plywood', False)}
@painter
def wood(m, X, o, w='raw', size=0.8, con=1.0, keep=0.35, bump=0.0012, worn=0.4, dirt=0.4, grey=0.0, vary=0.18, planks=0.0, nails=False, end=True):
    src, rot = WOODS.get(w, (w, False))
    t = tri(X, src, size, rot)
    c = t.tint(m.c, con, keep)
    rnd_ = (np.sin(X.seed * 12.9898) * 43758.5453) % 1
    c = c * (1 + (rnd_ - 0.5) * 2 * vary)[:, None]
    h = t.h * bump; r = m.r + t.rv * 0.07
    if planks:
        q = X.L[:, 1] / planks; fr = q - np.floor(q); gap = ss(0.0, 0.04, np.minimum(fr, 1 - fr)); c = c * (0.35 + 0.65 * gap)[:, None]; h = h - (1 - gap) * 0.004
    if grey: l = c.mean(1, keepdims=True); c = mix(c, l * np.float32([1.05, 1.0, 0.95]), grey * ss(0.3, 0.7, N3(X, 6 / X.scale, 3, 21)))
    o.set(c=c, r=r, h=h, ao=0.6 + 0.4 * t.ao)
    e = wear(X, worn)
    o.over(e * 0.7, c=np.minimum(c * 1.6 + 0.02, 0.8), r=min(1, m.r + 0.05))
    o.over(grime(X, dirt), c=c * 0.35, r=0.9)

@painter
def paintm(m, X, o, worn=0.4, under='steel', rust=0.2, dirt=0.4, fade=0.25, src='PaintedMetal004', size=None, chip=0.0, gloss=0.0, bump=0.0004, streak=0.3):
    """Paint over steel (or wood): chipped edges, scratches, rust runs, grime."""
    size = size or X.scale * 0.6
    t = tri(X, src, size); c = C(m.c)[None] * (1 + (t.l - 1) * 0.25)[:, None]
    big = N3(X, 5 / X.scale, 4, 31); c = c * (0.85 + 0.3 * big)[:, None]
    l = c.mean(1, keepdims=True); c = mix(c, l * 1.25 + 0.01, fade * ss(0.4, 0.8, big) * (0.5 + 0.5 * np.clip(X.N[:, 1], 0, 1)))
    o.set(c=c, r=m.r + t.rv * 0.06 + (big - 0.5) * 0.15, m=0.0, h=(t.h - 0.5) * bump)
    e = wear(X, worn)
    if chip: e = np.maximum(e, ss(0.8 - chip * 0.3, 0.82 - chip * 0.3, N3(X, 16 / X.scale, 6, 41)) * min(1, chip * 2))
    if under == 'wood':
        wt = tri(X, 'Wood049', 0.8); o.over(e, c=wt.tint('#8a6a48', 1.0, 0.3), r=0.8, h=-0.0006)
    else:
        rt = tri(X, 'rust_coarse_01', size * 0.7)
        halo = np.clip(ss(0.1, 0.8, X.edge) * ss(0.4, 0.6, N3(X, 30 / X.scale, 4, 44)) - e, 0, 1) if rust else 0
        if rust: o.over(halo * rust, c=rt.c * 0.9, r=0.85)
        bare = mix(np.broadcast_to(C('#8c8a86'), c.shape), rt.c * 1.2, np.clip(rust * 1.6 * ss(0.3, 0.6, N3(X, 20 / X.scale, 3, 8)), 0, 1))
        rk = np.clip(rust * 1.6 * ss(0.3, 0.6, N3(X, 20 / X.scale, 3, 8)), 0, 1)
        o.over(e, c=bare, r=0.38 + 0.5 * rk, m=1 - rk, h=-0.0005)
        if rust and streak:
            st = ss(0.55, 0.8, streaks(X)) * ss(0.4, 0.7, N3(X, 4 / X.scale, 3, 77)) * (1 - np.abs(X.N[:, 1]))
            o.over(st * rust * streak * 2.5, c=C('#5a3420'), r=0.8)
    o.over(grime(X, dirt), c=c * 0.3 + C('#1c1610') * 0.5, r=0.85)

@painter
def metal(m, X, o, src='Metal032', size=None, rust=0.0, dirt=0.35, polish=0.4, tarnish=0.3, bump=0.0003, con=0.5, cast=0.0):
    size = size or X.scale * 0.5
    t = tri(X, src, size); c = t.tint(m.c, con)
    big = N3(X, 7 / X.scale, 4, 51)
    c = mix(c, c * np.float32([0.55, 0.5, 0.42]), tarnish * ss(0.35, 0.75, big))
    o.set(c=c, r=m.r + t.rv * 0.07 + (big - 0.5) * 0.2 * (0.5 + tarnish), m=m.m or 1.0, h=(t.h - 0.5) * bump)
    if cast: n = N3(X, 300 / max(X.scale, 0.3), 2, 4); o.h = o.h + n * cast
    e = wear(X, polish * 0.8); o.over(e, c=np.minimum(C(m.c) * 1.25, 1), r=max(0.12, m.r * 0.6))
    if rust:
        rt = tri(X, 'rust_coarse_01', size * 0.8)
        k = ss(0.72 - rust * 0.4, 0.85 - rust * 0.4, N3(X, 9 / X.scale, 6, 61) + (1 - X.ao) * 0.25 + (rt.h - 0.5) * 0.15)
        o.over(k, c=rt.c * 0.9, r=0.85, m=0.1, h=rt.h * 0.0015)
    o.over(grime(X, dirt), c=C('#2a221a'), r=0.8, m=0.2)

@painter
def rust(m, X, o, src='rust_coarse_01', size=0.8, gain=1.0, bump=0.003):
    t = tri(X, src, size); o.set(c=t.c * gain * C(m.c) / 0.5 if m.c != '#808080' else t.c * gain, r=0.75 + t.rv * 0.08, m=0.15, h=t.h * bump)

@painter
def cloth(m, X, o, src='Fabric036', size=0.25, con=0.8, bump=0.0006, dirt=0.3, fold=0.0, uv=False, keep=0.0):
    t = uvs(X, src, size) if uv else tri(X, src, size)
    big = N3(X, 6 / X.scale, 4, 71); c = t.tint(m.c, con, keep) * (0.85 + 0.3 * big)[:, None]
    o.set(c=c, r=m.r + t.rv * 0.04, h=t.h * bump)
    if fold: o.h = o.h + (ridge(X.P, 12 / X.scale, 3, 5) - 0.6) * fold
    o.over(grime(X, dirt), c=c * 0.45)

@painter
def leather(m, X, o, src='brown_leather', size=0.4, con=0.8, worn=0.5, bump=0.0008, dirt=0.3):
    t = tri(X, src, size); c = t.tint(m.c, con, 0.3)
    o.set(c=c, r=m.r + t.rv * 0.08, h=t.h * bump)
    o.over(wear(X, worn) * 0.8, c=np.minimum(c * 1.8 + 0.03, 0.7), r=m.r + 0.15)
    o.over(grime(X, dirt), c=c * 0.4)

@painter
def rope(m, X, o, rad=0.01, strands=3, dirt=0.3):
    r = rad
    a = np.arctan2(X.L[:, 2], X.L[:, 1]); ph = a * strands + X.L[:, 0] / (r * 7) * math.tau * strands / 1.0
    s_ = 0.5 + 0.5 * np.cos(ph); s_ = np.sqrt(s_)
    fib = 0.5 + 0.5 * np.sin(ph * 5 - X.L[:, 0] / r * 3 + N3(X, 200, 2) * 6)
    big = N3(X, 8, 3, 3); c = C(m.c)[None] * ((0.45 + 0.6 * s_) * (0.85 + 0.25 * fib) * (0.8 + 0.4 * big))[:, None]
    o.set(c=c, r=0.9, h=s_ * r * 0.35 + fib * r * 0.04, ao=0.5 + 0.5 * s_)

@painter
def plastic(m, X, o, swirl=0.0, c2=None, worn=0.2, dirt=0.25, f=None):
    """Bakelite, ebonite, celluloid."""
    f = f or 6 / X.scale; c = np.broadcast_to(C(m.c), (X.n, 3)).copy()
    if swirl:
        q = X.P * f; w = fbm(q + fbm(q, 1, 3, 2)[:, None] * 3, 1.5, 5, 3)
        c = mix(c, C(c2) if c2 else c * 2.2, ss(0.35, 0.7, w) * swirl)
    sm = tri(X, 'SurfaceImperfections003', X.scale * 0.7)
    o.set(c=c, r=m.r + sm.rv * 0.05)
    o.over(wear(X, worn) * 0.6, c=c * 1.5 + 0.02, r=m.r + 0.2)
    o.over(grime(X, dirt), c=C('#4a4034') * 0.6, r=0.7)

@painter
def ceramic(m, X, o, dirt=0.3, worn=0.2, craze=0.0):
    n = N3(X, 10 / X.scale, 3, 5); c = C(m.c)[None] * (0.95 + 0.1 * n)[:, None]
    o.set(c=c, r=m.r + (n - 0.5) * 0.08, h=(n - 0.5) * X.scale * 0.0006)
    if craze:
        f1, f2, _ = cells(X.P, 60 / X.scale, 3); o.over(ss(0.06, 0.0, f2 - f1) * craze, c=c * 0.6)
    o.over(wear(X, worn), c=C('#b8ab98'), r=0.7, h=-X.scale * 0.001)
    o.over(grime(X, dirt), c=C('#5a4a38') * 0.7, r=0.6)

@painter
def rubber(m, X, o, dirt=0.4, dust=0.3):
    n = N3(X, 60 / X.scale, 3, 8); big = N3(X, 6 / X.scale, 3, 9)
    o.set(c=C(m.c)[None] * (0.8 + 0.4 * n)[:, None], r=m.r + (n - 0.5) * 0.15, h=n * X.scale * 0.0004)
    o.over(ss(0.4, 0.8, big) * dust, c=C('#6a5e50'), r=0.95)

@painter
def paper(m, X, o, src='Paper003', size=0.3, stain=0.4, img=None, bump=0.0003, con=0.6):
    t = tri(X, src, size); c = t.tint(m.c, con)
    st = ss(0.5, 0.8, N3(X, 5 / X.scale, 5, 13)); c = mix(c, c * np.float32([0.75, 0.62, 0.45]), st * stain)
    if img is not None:
        im = sample(img, np.c_[X.UV[:, 0], 1 - X.UV[:, 1]], False); c = c * im[:, :3]
    o.set(c=c, r=m.r, h=t.h * bump)

@painter
def glow(m, X, o, k=1.0):
    o.set(c=C(m.c), r=m.r, e=C(m.c) * k, g=0.0)

@painter
def image(m, X, o, img=None, bump=0.0, rimg=None, eimg=None):
    """A picture laid over 0..1 source UVs (v up)."""
    uv = np.c_[X.UV[:, 0], 1 - X.UV[:, 1]]; im = sample(img, uv, False)
    o.set(c=im[:, :3] * C(m.c), r=m.r)
    if bump: o.h = im[:, :3].mean(1) * bump
    if eimg is not None: o.set(e=sample(eimg, uv, False))

_scans = {}
def scanned(key, d, tint=None, dens=1.0, cls='body', **k):
    if key not in _scans:
        from PIL import Image
        ld = lambda b, mode='RGB': None if b is None else np.asarray(Image.open(io.BytesIO(b) if isinstance(b, bytes) else b).convert(mode), np.float32) / 255
        c = ld(d['c']); arm = ld(d['arm']); n = ld(d['n'])
        _scans[key] = (None if c is None else srgb2lin(c), arm, n, d)
    return Surf('glbscan', tint or '#ffffff', 0.5, 0, cls, dens, skey=key, noedge=True, **k)
@painter
def glbscan(m, X, o, skey='', gain=1.0, rk=1.0):
    c, arm, n, d = _scans[skey]
    col = (sample(c, X.UV) if c is not None else np.ones((X.n, 3), np.float32)) * np.float32(d['col'][:3]) * C(m.c) * gain
    if arm is not None: a = sample(arm, X.UV); o.set(c=col, ao=a[:, 0] if d['ao'] is not None else 1.0, r=a[:, 1] * d['rough'] * rk, m=a[:, 2] * d['metal'])
    else: o.set(c=col, r=d['rough'] * rk, m=d['metal'])

@painter
def custom(m, X, o, f=None, **k): f(X, o, **k)


# ------------------------------------------------------------------ decals and weathering
def decal(d, X, o, pieces):
    rel = X.P - d['at']; u = rel @ d['r'] / d['w'] + 0.5; v = 0.5 - rel @ d['u'] / d['h']; z = rel @ d['n']
    ok = (u > 0) & (u < 1) & (v > 0) & (v < 1) & (np.abs(z) < d['depth']) & ((X.N @ d['n']) > d.get('facing', 0.3))
    if 'only' in d: ok &= np.array([q.tag in d['only'] for q in pieces])[X.pid]
    i = np.nonzero(ok)[0]
    if not len(i): return
    s = sample(d['img'], np.c_[u[i], v[i]], False); a = s[:, 3] * d.get('a', 1.0)
    Y = X.sub(i); w = d.get('wear', 0.3)
    if w: a = a * (1 - ss(0.75 - w * 0.5, 0.85 - w * 0.5, N3(Y, 60 / X.scale, 5, 91) + Y.edge * 0.3)) * (1 - 0.3 * w)
    o.c[i] = mix(o.c[i], s[:, :3] * (0.75 + 0.25 * np.clip(o.ao[i], 0, 1))[:, None], a)
    if 'rough' in d: o.r[i] += (d['rough'] - o.r[i]) * a
    if 'metal' in d: o.m[i] += (d['metal'] - o.m[i]) * a
    if 'bump' in d: o.h[i] += d['bump'] * a
    if 'emit' in d: o.e[i] = mix(o.e[i], s[:, :3] * d['emit'], a); o.used_e = True

def weather(X, o, opt):
    """Prop-wide dust on top faces, mud from the ground up, soot and damp."""
    g = o.g
    if opt.get('dust'):
        k = opt['dust'] * ss(0.4, 0.95, X.N[:, 1]) * ss(0.3, 0.7, N3(X, 7 / X.scale, 5, 101)) * g
        o.over(k, c=C(opt.get('dustc', '#8a7c68')), r=0.95, m=0.0)
    if opt.get('mud'):
        hgt, k = opt['mud'] if isinstance(opt['mud'], tuple) else (X.scale * 0.2, opt['mud'])
        y0 = opt.get('ground') or 0.0
        n = N3(X, 10 / X.scale, 5, 111); sp = cells(X.P, 120 / X.scale, 5)[0]
        v = 1 - (X.P[:, 1] - y0) / hgt + (n - 0.5) * 1.2
        mk = np.maximum(ss(0.2, 0.6, v), ss(0.25, 0.15, sp) * ss(-0.6, 0.2, v)) * k * g
        o.over(mk, c=C(opt.get('mudc', '#4a3c2c'))[None] * (0.7 + 0.6 * n)[:, None], r=0.9, m=0.0, h=0.001 * X.scale)
    if opt.get('soot'):
        o.over(opt['soot'] * ss(0.35, 0.75, N3(X, 5 / X.scale, 5, 121)) * g, c=C('#141210'), r=0.9, m=0.0)
    if opt.get('wet'):
        k = opt['wet'] * ss(0.3, 0.6, N3(X, 4 / X.scale, 4, 131) + 0.15) * g
        o.c = o.c * (1 - 0.35 * k * (1 - o.m))[:, None]; o.r = o.r + (0.18 - o.r) * k


# ------------------------------------------------------------------ shorthands
def W(c='#8a6a48', w='raw', r=0.7, **k): return Surf('wood', c, r, w=w, **k)
def PM(c, r=0.45, **k): return Surf('paintm', c, r, **k)
def MT(c='#9a9a98', r=0.4, **k): return Surf('metal', c, r, 1.0, **k)
def BRASS(**k): return MT(**{'c': '#c09a50', 'r': 0.3, 'src': 'Metal007', 'tarnish': 0.5, **k})
def COPPER(**k): return MT(**{'c': '#c07850', 'r': 0.32, 'src': 'Metal035', 'tarnish': 0.5, **k})
def IRON(**k): return MT(**{'c': '#4a4846', 'r': 0.55, 'src': 'Metal046A', 'rust': 0.3, 'cast': 0.0006, **k})
def STEEL(**k): return MT(**{'c': '#a0a09c', 'r': 0.38, **k})
def CHROME(**k): return MT(**{'c': '#d8d8d8', 'r': 0.12, 'tarnish': 0.1, 'dirt': 0.2, 'con': 0.2, **k})
def CL(c, r=0.9, **k): return Surf('cloth', c, r, **k)
def LE(c='#5a3420', r=0.5, **k): return Surf('leather', c, r, **k)
def ROPE(c='#a08a60', rad=0.01, **k): return Surf('rope', c, 0.9, rad=rad, noedge=True, **k)
def BAK(c='#1a1412', r=0.25, **k): return Surf('plastic', c, r, **k)
def CER(c='#e6e0d2', r=0.15, **k): return Surf('ceramic', c, r, **k)
def RUB(c='#1e1d1c', r=0.8, **k): return Surf('rubber', c, r, **k)
def PAP(c='#d8ccb0', r=0.85, **k): return Surf('paper', c, r, **k)
def GLOW(c, k=1.0, **kw): return Surf('glow', c, 0.3, k=k, noedge=True, **kw)
def FLAT(c, r=0.5, m=0.0, **k): return Surf('flat', c, r, m, **k)
def GLASS(cls='glass'): return Surf('flat', '#ffffff', 0.05, cls=cls)
