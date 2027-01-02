"""Locks of hair laid over a shaped volume around the head, and beards grown from the jaw.
Every lock is a ribbon that follows the volume, so the outline stays controlled while the edges fray."""
import os
import numpy as np
from lib import *
from mesh import Part

# ------------------------------------------------------------------ strand sheet
# Cells of the shared sheet. Strands run from the top (root) down to the tip.
SHEET_W, SHEET_H = 1024, 1024
CELLS = {}
def _cells():
    x = 0
    # top row: long locks
    for n, w in (('dense', 128), ('lock', 128), ('lock2', 128), ('wave', 128), ('wave2', 128), ('thin', 128), ('wisp', 128), ('fly', 128)):
        CELLS[n] = (x, 0, w, 512); x += w
    x = 0
    for n, w in (('tuft', 128), ('tuft2', 128), ('short', 128), ('fuzz', 128), ('beard', 128), ('beard2', 128), ('sparse', 128), ('solid', 128)):
        CELLS[n] = (x, 512, w, 256); x += w
    x = 0
    for n, w in (('curl', 128), ('curl2', 128), ('curl3', 128), ('curlw', 128), ('sweep', 128), ('sweep2', 128), ('edge', 128), ('crop', 128)):
        CELLS[n] = (x, 768, w, 256); x += w
_cells()


def lock_strands(rng, W, H, n, groups=5, gather=.6, spread=.36, L=(.7, 1.), rad=1.1, wave=0., freq=2., frizz=1.5, val=(.42, .72), root=.12, alpha=1., stray=.05, taper=.5, k=40, curl=0., start=0., sync=0., bend=0.):
    """Strands of one lock in a W x H cell."""
    t = np.linspace(0, 1, k)[None]
    gx = np.linspace(-1, 1, groups) * spread * .8 + rng.normal(0, .04, groups) if groups > 1 else np.zeros(1)
    gl = rng.uniform(*L, groups); gph = rng.uniform(0, 6.28, groups); gv = rng.uniform(-.08, .08, groups); gtip = gx * (1 - gather * .7) + rng.normal(0, .05, groups)
    g = rng.integers(0, groups, n)
    x0 = np.clip(rng.normal(0, spread * .55, n) * .6 + gx[g] * .5, -spread * 1.15, spread * 1.15)
    off = x0 - gx[g]
    ln = np.clip(gl[g] * rng.uniform(.82, 1.04, n), .25, 1.)
    y0 = rng.uniform(0, start, n) if start else np.zeros(n)
    tt = t * ln[:, None]
    pull = gather * tt ** .8
    centre = gx[g][:, None] + (gtip[g] - gx[g])[:, None] * tt
    x = centre + off[:, None] * (1 - pull * .85)
    gph = mix(gph, gph[0] + rng.normal(0, .5, groups), sync)
    ph = gph[g][:, None] + rng.normal(0, .25, (n, 1))
    if wave: x = x + wave * np.sin(tt * freq * 6.283 + ph) * (.25 + tt)
    if bend: x = x + bend * (tt ** 2 - .3)
    # gentle wandering of each strand
    f1, f2 = rng.uniform(1, 3, (n, 1)), rng.uniform(3, 7, (n, 1)); p1, p2 = rng.uniform(0, 6.28, (2, n, 1))
    amp = frizz / W * rng.uniform(.3, 1.5, (n, 1))
    x = x + amp * (np.sin(tt * f1 * 6.283 + p1) + .4 * np.sin(tt * f2 * 6.283 + p2)) * (.3 + tt)
    if curl: x = x + curl * np.sin(tt * rng.uniform(3, 6, (n, 1)) * 6.283 + p1) * rng.uniform(.5, 1.2, (n, 1))
    s = rng.random(n) < stray
    if s.any(): x[s] += rng.normal(0, .12, (s.sum(), 1)) * tt[s] ** 1.5
    X = (.5 + x) * W; Y = (y0[:, None] + tt * (1 - y0[:, None])) * (H - 4) + 2
    R = rad * rng.uniform(.7, 1.3, (n, 1)) * (1 - taper * t ** 2)
    depth = np.linspace(0, 1, n)[:, None]
    v = (val[0] + (val[1] - val[0]) * (.55 * depth + .45 * rng.random((n, 1)))) + gv[g][:, None]
    v = v * (.82 + .25 * t) * (1 + .08 * np.sin(tt * 9 + p2))
    if sync: v = v * (1 + .16 * np.cos(tt * freq * 6.283 + ph))
    a = alpha * ss(0, root, t + .0) * (1 - ss(.8, 1, t) * .85) if root else alpha * (1 - ss(.8, 1, t) * .85) + 0 * t
    a = np.broadcast_to(a, X.shape) * rng.uniform(.75, 1, (n, 1))
    return np.stack([X, Y, R, v, a], -1)


def sheet():
    import hashlib, inspect
    key = hashlib.sha1((inspect.getsource(sheet) + inspect.getsource(lock_strands) + repr(CELLS)).encode()).hexdigest()[:10]
    f = f'{WORK}/groom_{key}.npy'
    if os.path.exists(f): return np.load(f)
    rng = np.random.default_rng(21); G = np.zeros((SHEET_H, SHEET_W), np.float32); A = np.zeros_like(G)
    spec = {
        'dense': dict(n=520, groups=6, gather=.45, spread=.42, L=(.72, 1.), rad=1.5, frizz=2, val=(.36, .66), root=.08),
        'lock': dict(n=300, groups=5, gather=.7, spread=.4, L=(.65, 1.), rad=1.4, frizz=2.5, val=(.4, .74)),
        'lock2': dict(n=260, groups=3, gather=.85, spread=.38, L=(.75, 1.), rad=1.4, frizz=3, val=(.4, .76)),
        'wave': dict(n=280, groups=4, gather=.75, spread=.32, L=(.7, 1.), rad=1.4, wave=.07, freq=1.6, frizz=3, val=(.4, .76)),
        'wave2': dict(n=220, groups=6, gather=.7, spread=.34, L=(.6, 1.), rad=1.3, wave=.06, freq=2.4, frizz=4, val=(.4, .76)),
        'thin': dict(n=110, groups=5, gather=.6, spread=.4, L=(.55, 1.), rad=1.3, wave=.03, frizz=4, val=(.45, .8), stray=.15),
        'wisp': dict(n=45, groups=4, gather=.5, spread=.38, L=(.5, 1.), rad=1.2, wave=.05, frizz=6, val=(.5, .82), stray=.3, alpha=.9),
        'fly': dict(n=14, groups=5, gather=.2, spread=.3, L=(.5, 1.), rad=1.1, wave=.12, freq=1.3, frizz=10, val=(.55, .85), stray=.6, alpha=.8),
        'tuft': dict(n=260, groups=7, gather=.6, spread=.42, L=(.6, 1.), rad=1.5, frizz=2.5, val=(.4, .74), root=.15, taper=.7),
        'tuft2': dict(n=180, groups=5, gather=.75, spread=.4, L=(.55, 1.), rad=1.5, wave=.04, freq=1, frizz=3, val=(.42, .76), root=.15, taper=.7),
        'short': dict(n=320, groups=10, gather=.4, spread=.44, L=(.5, 1.), rad=1.4, frizz=3, val=(.4, .72), root=.25, taper=.8, start=.3),
        'fuzz': dict(n=90, groups=8, gather=.3, spread=.42, L=(.4, 1.), rad=1.2, frizz=6, val=(.48, .8), root=.25, taper=.8, start=.3, stray=.3, alpha=.85),
        'beard': dict(n=260, groups=7, gather=.65, spread=.42, L=(.6, 1.), rad=1.4, curl=.015, wave=.03, freq=1.2, frizz=4, val=(.4, .72), root=.3, taper=.7, start=.3, stray=.12),
        'beard2': dict(n=170, groups=5, gather=.75, spread=.4, L=(.55, 1.), rad=1.4, curl=.02, wave=.04, freq=1.5, frizz=5, val=(.42, .74), root=.3, taper=.7, start=.3, stray=.2),
        'sparse': dict(n=70, groups=8, gather=.3, spread=.42, L=(.4, 1.), rad=1.3, curl=.03, frizz=6, val=(.45, .8), root=.25, taper=.8, start=.35, stray=.3, alpha=.85),
        'curl': dict(n=320, groups=4, gather=.8, spread=.28, L=(.7, 1.), rad=1.5, wave=.1, freq=1.8, sync=1., frizz=3, val=(.4, .74), root=.2, start=.15),
        'curl2': dict(n=240, groups=3, gather=.85, spread=.26, L=(.7, 1.), rad=1.5, wave=.12, freq=1.4, sync=1., frizz=3.5, val=(.4, .76), root=.2, start=.15, stray=.1),
        'curl3': dict(n=300, groups=6, gather=.7, spread=.32, L=(.6, 1.), rad=1.5, wave=.08, freq=2.2, sync=.6, frizz=4, val=(.38, .72), root=.2, start=.2),
        'curlw': dict(n=60, groups=4, gather=.6, spread=.28, L=(.5, 1.), rad=1.3, wave=.12, freq=1.6, sync=.5, frizz=7, val=(.5, .82), root=.25, start=.2, stray=.3, alpha=.9),
        'sweep': dict(n=340, groups=6, gather=.7, spread=.4, L=(.65, 1.), rad=1.5, wave=.03, freq=1, sync=1., bend=.08, frizz=2.5, val=(.4, .76), root=.2, start=.15),
        'sweep2': dict(n=240, groups=4, gather=.85, spread=.38, L=(.6, 1.), rad=1.5, wave=.04, freq=1.2, sync=1., bend=-.08, frizz=3, val=(.42, .78), root=.2, start=.2, stray=.1),
        'edge': dict(n=120, groups=10, gather=.3, spread=.44, L=(.4, 1.), rad=1.2, frizz=3, val=(.45, .78), root=.4, taper=.8, start=.45, stray=.2, alpha=.8),
        'crop': dict(n=360, groups=12, gather=.35, spread=.45, L=(.5, 1.), rad=1.4, frizz=2.5, val=(.4, .72), root=.3, taper=.8, start=.4),
    }
    for name, o in spec.items():
        x, y, w, h = CELLS[name]
        c, a = draw_strands(lock_strands(rng, w, h, **o), w, h)
        g = c / np.maximum(a, 1e-3); g = fill(g, a > .15); g = np.clip(g * (.58 / g[a > .3].mean()), 0, 1)
        edge = ss(0, 10, np.minimum(np.arange(w), w - 1 - np.arange(w)))[None]
        G[y:y + h, x:x + w] = g; A[y:y + h, x:x + w] = np.clip(a * 1.15, 0, 1) * edge
    x, y, w, h = CELLS['solid']
    st = noise(h, (30, 1.2), 5, w) * .6 + noise(h, (60, 6), 6, w) * .5
    G[y:y + h, x:x + w] = np.clip(.5 + st * .07, 0, 1); A[y:y + h, x:x + w] = 1
    out = np.stack([G, G, G, A], -1).astype(np.float32); np.save(f, out); return out


def cell_uv(name, u, v, flip=False):
    x, y, w, h = CELLS[name]; u = 1 - u if flip else u
    return np.stack([(x + 3 + u * (w - 6)) / SHEET_W, 1 - (y + 3 + v * (h - 6)) / SHEET_H], -1)


# ------------------------------------------------------------------ ribbons
class Ribbons:
    def __init__(s): s.V, s.N, s.UV, s.T, s.AO, s.SW, s.FADE, s.R, s.L = [], [], [], [], [], [], [], [], []; s.S = []; s.n = 0; s.count = 0
    def add(s, P, N, width, cell, ao=(.6, 1.), sway=(0, 0), fade=(0, 0), root=None, tilt=0., taper=.6, base=.7, flip=False, arch=0., far=False, v0=0., v1=1.):
        """A ribbon along P facing N. width in metres; fade thins it out (0 solid, 1 gone)."""
        k = len(P); t = np.linspace(0, 1, k); d = norm(np.gradient(P, axis=0)); side = norm(np.cross(d, N))
        up = norm(np.cross(side, d))
        if np.ndim(tilt) or tilt:
            tl = np.broadcast_to(tilt, (k,))[:, None]; side = norm(side * np.cos(tl) + up * np.sin(tl))
        w = width * (1 - (1 - taper) * t ** 1.5) * (base + (1 - base) * ss(0, .2, t))
        cols = np.array([-.5, 0, .5]) if arch else np.array([-.5, .5]); C = len(cols)
        V = P[None] + side[None] * (w[None, :, None] * cols[:, None, None])
        NN = np.broadcast_to(N, V.shape).copy()
        if arch:
            V = V + up[None] * (w[None, :, None] * arch * (1 - 4 * cols[:, None, None] ** 2))
            NN = norm(NN + side[None] * cols[:, None, None] * arch * 2.5)
        i = np.arange(k - 1); T = []
        for c in range(C - 1):
            a = i + c * k; T += [np.stack([a, a + k, a + k + 1], 1), np.stack([a, a + k + 1, a + 1], 1)]
        T = np.concatenate(T)
        U = np.concatenate([cell_uv(cell, np.full(k, c + .5), v0 + (v1 - v0) * t, flip) for c in cols])
        ramp = lambda r: np.tile(np.asarray(r) if np.ndim(r) and len(r) == k and k != 2 else mix(r[0], r[1], t), C)
        s.V.append(V.reshape(-1, 3)); s.N.append(NN.reshape(-1, 3)); s.UV.append(U); s.T.append(T + s.n)
        s.AO.append(ramp(ao)); s.SW.append(ramp(sway)); s.FADE.append(ramp(fade)); s.R.append(np.tile(P[0] if root is None else root, (C * k, 1)))
        if far:   # at a distance every other joint will do
            j = np.unique(np.r_[np.arange(0, k - 1, 2 if k > 3 else 1), k - 1]); a, b = j[:-1], j[1:]; e = (C - 1) * k
            s.L.append(np.concatenate([np.stack([a, a + e, b + e], 1), np.stack([a, b + e, b], 1)]) + s.n)
        s.S.append(False); s.n += C * k; s.count += 1
    def mesh(s, V, N, UV, T, ao, far=True, sway=None):
        s.V.append(V); s.N.append(N); s.UV.append(UV); s.T.append(T + s.n); s.AO.append(ao); s.SW.append(np.zeros(len(V)) if sway is None else sway)
        s.FADE.append(np.zeros(len(V))); s.R.append(V); s.S.append(True)
        if far is not False: s.L.append((T if far is True else far) + s.n)
        s.n += len(V)
    def part(s, name):
        V = np.concatenate(s.V); p = Part(name, V, np.concatenate(s.T), np.concatenate(s.UV), rigid(len(V), 'head'), norm(np.concatenate(s.N)), kind='hair', alpha=True)
        p.ao = np.concatenate(s.AO); p.aux = np.concatenate(s.SW); p.aux2 = np.concatenate(s.FADE); p.roots = np.concatenate(s.R)
        p.auv = np.stack([p.uv[:, 0], 1 - p.uv[:, 1]], 1); p.shared = True; p.farI = np.concatenate(s.L) if s.L else np.zeros((0, 3), int)
        p.vtint = np.concatenate([np.full(len(v), 3 if sh else (2 if name == 'beard' else 1)) for v, sh in zip(s.V, s.S)])
        return p


# ------------------------------------------------------------------ the volume hair fills
class Volume:
    """A dome over the skull that continues downward as a curtain. Coordinates: azimuth (0 front, +pi/2 the figure's left)
    and m, the way down a meridian (0 at the crown, pi/2 level with the centre, beyond that straight down)."""
    NA, NM = 96, 72
    def __init__(s, h, drop=.22):
        s.h = h; k = s.k = h.k
        i, V, T, N = h.surface(); q = (V - h.eye) / k
        band = q[(q[:, 1] > .03) & (q[:, 1] < .07)]
        zc = (np.percentile(band[:, 2], 1) + np.percentile(band[:, 2], 99)) / 2
        s.c = h.eye + np.array([0, .015, zc]) * k; s.R0 = .1 * k
        s.M = np.pi / 2 + drop * k / s.R0
        s.az = np.linspace(-np.pi, np.pi, s.NA, endpoint=False); s.m = np.linspace(0, s.M, s.NM)
        A, M = np.meshgrid(s.az, s.m); s.A, s.Mg = A, M
        o, d = s.ray(A.ravel(), M.ravel())
        t, hit, _ = h.bvh.cast(o + d * .4, -d, .4); R = np.where(hit >= 0, .4 - t, np.nan).reshape(s.NM, s.NA)
        R = np.minimum(R, .16 * k)
        for r in range(s.NM):
            ok = ~np.isnan(R[r]); R[r] = np.interp(np.arange(s.NA), np.where(ok)[0], R[r][ok], period=s.NA) if ok.any() else (R[r - 1] if r else .09 * k)
        s.raw = R; s.skin = s.smooth(ndimage.median_filter(R, (3, 5), mode='wrap'), 1.2)
        s.inner = s.skin; s.outer = s.skin
    def smooth(s, R, sg=1.5):
        R = ndimage.gaussian_filter(R, sg, mode=('nearest', 'wrap')); R[0] = R[0].mean(); return R
    def ray(s, az, m):
        az, m = np.broadcast_arrays(np.asarray(az, float), np.asarray(m, float))
        th = np.minimum(m, np.pi / 2); d = np.stack([np.sin(az) * np.sin(th), np.cos(th), np.cos(az) * np.sin(th)], -1)
        o = np.broadcast_to(s.c, d.shape).copy(); o[..., 1] -= np.maximum(m - np.pi / 2, 0) * s.R0
        return o, d
    def coord(s, P):
        q = P - s.c; az = np.arctan2(q[..., 0], q[..., 2]); rh = np.hypot(q[..., 0], q[..., 2])
        up = q[..., 1] >= 0; r = np.where(up, np.linalg.norm(q, axis=-1), rh)
        m = np.where(up, np.arctan2(rh, q[..., 1]), np.pi / 2 - q[..., 1] / s.R0)
        return az, m, r
    def look(s, G, az, m):
        i = np.clip(m / s.M, 0, 1) * (s.NM - 1); j = ((az + np.pi) / (2 * np.pi) * s.NA) % s.NA
        W = np.concatenate([G, G[:, :1]], 1)
        return ndimage.map_coordinates(W, [np.ravel(i), np.ravel(j)], order=1, mode='nearest').reshape(np.shape(i))
    def at(s, az, m, f=1., extra=0.):
        """Point a fraction f of the way from the inner to the outer surface."""
        o, d = s.ray(az, m); r = mix(s.look(s.inner, az, m), s.look(s.outer, az, m), f) + extra
        return o + d * r[..., None]
    def grid(s, f=1.):
        o, d = s.ray(s.A, s.Mg); return o + d * mix(s.inner, s.outer, f)[..., None]
    def rel(s, P): return (P - s.c) / s.k
    def shape(s, thick, hang=0., taper=0., flare=0., smooth=3.):
        """thick(q, az, m) in head units over the skin. hang lets the curtain fall from the widest point;
        taper and flare narrow or widen it per unit of drop."""
        k = s.k
        base = s.smooth(np.maximum(s.skin, ndimage.maximum_filter(s.skin, (5, 9), mode='wrap') - .004 * k), 2.5)
        o, d = s.ray(s.A, s.Mg); P = o + d * base[..., None]; q = s.rel(P)
        T = np.broadcast_to(thick(q, s.A, s.Mg), s.A.shape) * k
        O = base + T; I = base.copy()
        if callable(hang) or hang:
            hg = np.broadcast_to(hang(s.A) if callable(hang) else hang, s.A.shape); dm = s.M / (s.NM - 1) * s.R0
            for r in range(1, s.NM):
                if s.m[r] < np.pi / 2: continue
                fall = O[r - 1] + (flare - taper) * dm
                O[r] = np.maximum(O[r], mix(O[r], fall, hg[r]))
                I[r] = np.maximum(I[r], mix(I[r], np.minimum(I[r - 1] - taper * dm, O[r] - .015 * k), hg[r]))
        s.outer = np.maximum(s.smooth(O, smooth), s.skin + .002 * k); s.outer = s.smooth(s.outer, 1.)
        s.inner = np.minimum(s.smooth(I, 2.), s.outer)
        s.normals(); return s
    def normals(s):
        P = s.grid(1.); da = np.roll(P, -2, 1) - np.roll(P, 2, 1); dm = np.gradient(P, axis=0)
        N = norm(np.cross(dm, da)); _, d = s.ray(s.A, s.Mg)
        if (N * d).sum() < 0: N = -N
        # lean toward a sphere so that the whole head of hair shades as one soft mass
        sph = norm(P - (s.c - [0, .03 * s.k, 0]))
        N = norm(N * .45 + sph * .55)
        N = np.stack([ndimage.gaussian_filter(N[..., i], 3, mode=('nearest', 'wrap')) for i in range(3)], -1); N = norm(N); N[0] = [0, 1, 0]; s.Ng = N
    def normal(s, az, m): return norm(np.stack([s.look(s.Ng[..., i], az, m) for i in range(3)], -1))
    def project(s, P, f, extra=0.):
        az, m, _ = s.coord(P); return s.at(az, m, f, extra)
    def trace(s, az, m, length, flow, f0, f1, seg=8, rise=.25, stop=None, stiff=.5):
        """Follows flow(q, t) over the volume from each root. Returns points (n, seg+1, 3)."""
        n = len(az); P = np.zeros((n, seg + 1, 3)); step = np.broadcast_to(length, (n,)) / seg
        cur = s.at(az, m, f0); P[:, 0] = cur; d = None; alive = np.ones(n, bool)
        for i in range(seg):
            t = (i + .5) / seg; a, mm, _ = s.coord(cur); N = s.normal(a, mm)
            nd = flow(s.rel(cur), t); nd = norm(nd - N * (nd * N).sum(1, keepdims=True))
            d = nd if d is None else norm(d * stiff + nd * (1 - stiff)); d = norm(d - N * (d * N).sum(1, keepdims=True))
            f = mix(f0, f1, ss(0, rise, (i + 1) / seg))
            nxt = s.project(cur + d * step[:, None], f)
            if stop is not None:
                alive &= ~stop(s.rel(nxt)); nxt = np.where(alive[:, None], nxt, cur + d * step[:, None] * .15)
            cur = nxt; P[:, i + 1] = cur
        return P


def along(P):
    return np.concatenate([np.zeros((len(P), 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=-1), 1)], 1)


def resample(P, n):
    """Even spacing along each path."""
    L = along(P); out = np.zeros((len(P), n, 3))
    for i in range(len(P)):
        u = np.linspace(0, L[i, -1], n)
        for c in range(3): out[i, :, c] = np.interp(u, L[i], P[i, :, c])
    return out


def soften(P, it=2):
    P = P.copy()
    for _ in range(it): P[:, 1:-1] = P[:, 1:-1] * .5 + (P[:, :-2] + P[:, 2:]) * .25
    return P


# ------------------------------------------------------------------ styles
V3 = lambda x, y, z: np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)
def around(az, A, Y): return np.interp(np.abs(az), A, Y)


def scalp_line(q, recede=0., low=0., nape=0.):
    """Height of the hairline (relative to the volume's centre) at each azimuth."""
    az = np.arctan2(q[..., 0], q[..., 2])
    A = [0, .35, .6, .85, 1.1, 1.25, 1.38, 1.5, 1.75, 2.0, 2.4, 3.15]
    Y = np.array([.048, .046, .042, .032, .016, -.004, -.012, .012, .012, -.04, -.09, -.105])
    Y = Y + np.array([.3, .8, 1, .6, .1, 0, 0, 0, 0, 0, 0, 0]) * recede - low * np.array([1, 1, 1, .8, .5, 0, 0, 0, 0, 0, 0, 0]) - nape * np.array([0, 0, 0, 0, 0, 0, 0, 0, 0, .3, .8, 1])
    return q[..., 1] - around(az, A, Y)


def roots(vol, n, where, seed):
    """Even-ish random roots over the part of the volume `where(q)` accepts."""
    rng = np.random.default_rng(seed); out = []
    N = n * 12; az = rng.uniform(-np.pi, np.pi, N)
    # uniform over area: cosine on the dome, linear below
    mm = vol.M; dome = 1.; below = max(mm - np.pi / 2, 0); u = rng.uniform(0, 1 + below, N)
    m = np.where(u < dome, np.arccos(np.clip(1 - u, -1, 1)), np.pi / 2 + (u - dome))
    q = vol.rel(vol.at(az, m, 0)); w = np.broadcast_to(where(q), (N,))
    keep = np.where(rng.random(N) < w)[0][:n]
    return az[keep], m[keep]


def waves(vol, P, amp, length, phase, out=.5):
    """S-waves along each path, sideways and in and out."""
    L = along(P); k = vol.k; t = np.linspace(0, 1, P.shape[1])[None]
    az, m, _ = vol.coord(P); N = vol.normal(az, m); d = norm(np.gradient(P, axis=1)); S = norm(np.cross(d, N))
    a = L / (length * k) * 6.283 + phase[:, None]; e = ss(0, .35, t) * np.broadcast_to(amp, (len(P),))[:, None] * k
    return P + S * (np.sin(a) * e)[..., None] + N * (np.cos(a) * e * out)[..., None]


def under(vol, R, f, m_end, ao=.5, rows=9, cols=28):
    """A dark inner shell that hides gaps between locks. m_end(az) is where it stops."""
    az = np.linspace(-np.pi, np.pi, cols + 1); end = m_end(az); t = np.linspace(0, 1, rows)[:, None]
    M = .02 + t * (end[None] - .02); A = np.broadcast_to(az, M.shape)
    ff = f * (1 - ss(.75, 1, t) * .8)
    P = vol.at(A, M, ff); N = vol.normal(A, M)
    v, tri, uv = grid(P); uv = cell_uv('solid', np.abs(((uv[:, 0] * 6) % 2) - 1), 1 - uv[:, 1])
    ri, ci = np.unique(np.r_[np.arange(0, rows - 1, 2), rows - 1]), np.unique(np.r_[np.arange(0, cols, 2), cols])
    ids = np.arange(len(v)).reshape(rows, cols + 1)[np.ix_(ri, ci)]
    R.mesh(v, N.reshape(-1, 3), uv, tri, np.full(len(v), ao), far=ids.ravel()[grid(P[np.ix_(ri, ci)])[1]])


def m_at(vol, y):
    """Meridian coordinate of a height relative to the centre."""
    return np.where(y > 0, np.arccos(np.clip(y * vol.k / (vol.R0 * 1.1), 0, 1)), np.pi / 2 - y * vol.k / vol.R0)


def lay(vol, R, P, cells, width, tone, rng, seg=9, sway=.3, fade=0., tilt=.15, taper=.5, far=0, arch=0., rootfade=.35, tipfade=.0, up=.15, ao0=.8, minlen=.015):
    """Lays ribbons along paths, innermost first."""
    k = vol.k; L = along(P)[:, -1]
    t = np.linspace(0, 1, seg)
    for i in range(len(P)):
        if L[i] < minlen * k: continue
        Q = resample(P[i:i + 1], seg)[0]; az, m, _ = vol.coord(Q); n = norm(vol.normal(az, m) + [0, up, 0])
        cell = cells[rng.integers(len(cells))]; tn = tone[i] if np.ndim(tone) else tone
        ao = np.clip(tn * mix(ao0, 1., ss(0, .6, t)), 0, 1)
        fd = np.maximum(rootfade * (1 - ss(0, .25, t)), tipfade * ss(.6, 1, t)) + fade
        sw = sway * min(1, L[i] / (.15 * k))
        R.add(Q, n, width * k * rng.uniform(.8, 1.25), cell, ao, (0, sw), fd, tilt=rng.normal(0, tilt), taper=taper, flip=rng.random() < .5, far=bool(far) and i % far == 0, arch=arch)


def clump(P, gi, amt):
    """Draws the tips of neighbouring locks together."""
    n = gi.max() + 1; M = np.zeros((n,) + P.shape[1:]); np.add.at(M, gi, P); M /= np.maximum(np.bincount(gi, minlength=n), 1)[:, None, None]
    t = np.linspace(0, 1, P.shape[1])[None, :, None]
    return P + (M[gi] - P) * amt * t ** 1.3


class Clumps:
    """Shared habits for neighbouring locks, so that hair gathers into locks rather than a uniform mass."""
    def __init__(s, vol, n, where, seed, mess=1., tone=.07):
        rng = np.random.default_rng(seed); az, m = roots(vol, n, where, seed); s.G = vol.at(az, m, 0); s.tree = cKDTree(s.G); n = len(s.G)
        s.ph, s.tone, s.len, s.jit = rng.uniform(0, 6.28, n), rng.normal(0, tone, n), rng.normal(0, 1, n), rng.normal(0, .3 * mess, (n, 3))
        s.amp, s.dep, s.flick = rng.uniform(.6, 1.4, n), rng.uniform(-.1, .1, n), rng.uniform(-.4, .6, n)
    def of(s, vol, az, m): return s.tree.query(vol.at(az, m, 0))[1]


def outside(vol, P, gap=.003):
    """Keeps paths out of the head."""
    az, m, r = vol.coord(P); o, d = vol.ray(az, m); lo = vol.look(vol.skin, az, m) + gap * vol.k
    return o + d * np.maximum(r, lo)[..., None]


def shaggy(h, seed=1, n=340, part=.012, length=1., full=1.05, wave=1.15, fringe=.016, mess=1., side=-.075, curl=1., hat=False):
    """A loose, curly mop that covers the ears, with locks falling over the forehead."""
    vol = Volume(h, .2); k = vol.k; rng = np.random.default_rng(seed)
    def thick(q, az, m):
        sd = np.abs(np.sin(az)); back = ss(0, -1, np.cos(az)); front = ss(.4, 1, np.cos(az))
        base = .022 + .004 * sd + .004 * back
        base = base + .012 * ss(.08, -.01, q[..., 1]) * (1 - front * .7)
        base = base - .004 * np.exp(-((q[..., 0] - part) / .016) ** 2) * ss(-.02, .04, q[..., 2])
        lump = fbm3(q * 16, seed + 3, 2)
        return np.maximum(base * full * (1 + .35 * lump * mess), .006)
    vol.shape(thick, hang=lambda az: ss(.5, 1.1, np.abs(az)), taper=.28)
    ext = (length - 1) * .08
    def hem(az): return around(az, [0, .3, .55, .8, 1.05, 1.5, 2.2, 3.15], [fringe + .008, fringe, fringe - .012, -.03, side + .015, side, side - .02, side - .028]) - ext * ss(.6, 1.2, np.abs(az))
    crown = np.array([part * .4, .09, -.035])
    def flow(q, t):
        x, y, z = q[:, 0], q[:, 1], q[:, 2]
        s = np.tanh((x - part) / .012); fr = ss(-.04, .03, z)
        rad = norm(V3(x - crown[0], 0 * x, z - crown[2]))
        sweep = V3(s * .65, -.8 + 0 * x, .8 + 0 * x)
        d = mix(rad + V3(0, -.6, 0), sweep, fr[:, None])
        face = ss(.05, .1, z) * ss(.05, .01, y)
        d = d + V3(s * .8 * face, 0 * x, -.2 * face)
        g = ss(.05, -.02, y)
        return mix(norm(d), V3(s * .1, -1 + 0 * x, 0 * x), (g * .8)[:, None])
    where = lambda q: ss(-.004, .01, scalp_line(q, low=.008))
    if hat:   # only what shows below the brim
        where = lambda q: ss(-.004, .01, scalp_line(q, low=.008)) * ss(.07, .05, q[..., 1]) * ss(.8, 1.1, np.abs(np.arctan2(q[..., 0], q[..., 2])))
        n = int(n * .7)
    R = Ribbons()
    under(vol, R, .4, lambda az: m_at(vol, hem(az) + .025 + .03 * ss(1.2, .6, np.abs(az))), .58)
    C = Clumps(vol, 70, where, seed + 11, mess, .06)
    curly = ['wave', 'wave2', 'curl3', 'curl'] if curl else ['wave', 'wave2', 'lock2']
    layers = [  # share, depth, cells, width, tone, far, length
        (.2, .45, ['dense', 'lock', 'dense'], .05, .62, 1, .2),
        (.3, .72, curly + ['lock', 'dense'], .042, .75, 4, .15),
        (.32, .95, curly + ['lock2'], .037, .88, 3, .14),
        (.12, 1.05, ['wave2', 'thin', 'wisp'], .032, .98, 0, .12),
        (.06, 1.1, ['wisp', 'fly', 'curlw'], .032, 1., 0, .12)]
    for li, (share, f1, cells, width, ao, far, L) in enumerate(layers):
        cnt = int(n * share); az, m = roots(vol, cnt, where, seed + 20 + li); cnt = len(az)
        gi = C.of(vol, az, m)
        jit = rng.normal(0, .1 * mess, (cnt, 3)) + C.jit[gi]
        end = C.len[gi] * .01 + rng.normal(0, .005, cnt) + (.018, .008, 0, -.003, -.005)[li]
        def stop(q, end=end):
            az_ = np.arctan2(q[:, 0], q[:, 2]); fr = ss(1.1, .6, np.abs(az_))
            return q[:, 1] < hem(az_) + mix(end, np.clip(end * 1.3, -.006, .025), fr)
        depth = f1 + C.dep[gi] * (li > 0) * (1 if li < 3 else .5) + rng.uniform(-.05, .05, cnt)
        ln = L * k * length * rng.uniform(.75, 1.3, cnt) * (1 + .15 * C.len[gi])
        P = vol.trace(az, m, ln, lambda q, t: norm(flow(q, t)) + jit, np.full(cnt, max(.15, f1 - .3)), depth, seg=20, rise=.2, stop=stop, stiff=.6)
        P = soften(resample(P, 12), 2)
        if li: P = clump(P, gi, .3)
        a2, m2, _ = vol.coord(P); N = vol.normal(a2, m2); t = np.linspace(0, 1, 12)[None, :, None]
        P = P + N * (C.flick[gi][:, None, None] * .008 * k * mess * ss(.55, 1, t) * (li > 0))
        P = waves(vol, P, .008 * C.amp[gi] * wave * (1.2 if li == 4 else 1), .075, C.ph[gi] + rng.normal(0, .4, cnt), .4)
        P = outside(vol, P)
        lay(vol, R, P, cells, width, ao + C.tone[gi] + rng.normal(0, .03, cnt), rng, seg=8, sway=.3, tilt=.15 if li < 4 else .45, far=far, tipfade=.3 if li > 1 else .1, fade=.2 if li == 4 else 0, rootfade=.5)
    return vol, R


def swept(h, seed=1, n=320, length=1., full=1.1, lift=.9, wave=1.3, mess=1.2, sweep=.3, nape=-.1, ear=-.03, recede=.004, loose=0, streak=.05, hang=.8):
    """Hair swept back off the forehead, falling over the tops of the ears and down to a soft nape.
    sweep leans it to one side; loose drops a few locks forward."""
    vol = Volume(h, .2); k = vol.k; rng = np.random.default_rng(seed)
    line = lambda q: scalp_line(q, recede=recede)
    def thick(q, az, m):
        top = ss(-.01, .07, q[..., 1]); front = ss(.0, .08, q[..., 2]); back = ss(0, -.08, q[..., 2])
        base = .014 + .01 * top + .012 * lift * top * front + .005 * back
        base = base * (.4 + .6 * ss(-.005, .035, line(q)))
        base = mix(base, base * .5, ss(-.04, -.11, q[..., 1]))
        return np.maximum(base * full * (1 + .3 * fbm3(q * 14, seed + 3, 2) * mess), .004)
    vol.shape(thick, hang=lambda az: hang * ss(1.2, 2., np.abs(az)), taper=.35)
    ext = (length - 1) * .06
    def hem(az): return around(az, [0, .8, 1.15, 1.4, 1.75, 2.05, 2.5, 3.15], [.03, .03, .005, ear + .01, ear, ear - .04, nape + .018, nape]) - ext * ss(1.2, 2., np.abs(az))
    def flow(q, t):
        x, y, z = q[:, 0], q[:, 1], q[:, 2]
        top = ss(-.01, .06, y); s = np.tanh(x / .03)
        back = V3(sweep * top + s * .35 + x * 3, .5 * ss(.02, .09, z) - .2, -1 + 0 * x)
        down = V3(s * .15, -1 + 0 * x, -.35 * ss(1.9, 1.2, np.abs(np.arctan2(x, z))) - .05)
        return mix(down, back, top[:, None])
    where = lambda q: ss(-.002, .008, line(q))
    R = Ribbons()
    under(vol, R, .3, lambda az: np.minimum(m_at(vol, hem(az) + .03), m_at(vol, around(az, [0, .6, 1., 1.3, 1.6, 2., 3.15], [.07, .065, .04, .02, .015, -.03, -.08]))), .6)
    C = Clumps(vol, 60, where, seed + 11, mess, streak)
    layers = [(.22, .45, ['dense', 'lock', 'dense'], .046, .64, 1, .2), (.32, .72, ['lock', 'wave', 'lock2', 'sweep'], .037, .76, 4, .17),
              (.3, .95, ['wave', 'lock2', 'wave2', 'sweep2'], .032, .88, 3, .15), (.11, 1.05, ['thin', 'wisp', 'wave2'], .03, 1., 0, .13), (.05, 1.07, ['wisp', 'fly'], .03, 1., 0, .12)]
    for li, (share, f1, cells, width, ao, far, L) in enumerate(layers):
        cnt = int(n * share)
        # more roots toward the front, where the long locks start
        az, m = roots(vol, cnt, lambda q: where(q) * (.55 + .45 * ss(-.06, .05, q[..., 2])), seed + 20 + li); cnt = len(az)
        gi = C.of(vol, az, m); q0 = vol.rel(vol.at(az, m, 0))
        jit = rng.normal(0, .08 * mess, (cnt, 3)) + C.jit[gi] * .8
        end = np.maximum(C.len[gi] * .007 + rng.normal(0, .004, cnt), -.01) + (.02, .008, 0, -.003, -.004)[li]
        stop = lambda q, end=end: q[:, 1] < hem(np.arctan2(q[:, 0], q[:, 2])) + end
        depth = f1 + C.dep[gi] * (li > 0) * (1 if li < 3 else .5) + rng.uniform(-.05, .05, cnt)
        ln = L * k * length * (.9 + .4 * ss(-.05, .07, q0[:, 2])) * rng.uniform(.8, 1.25, cnt)
        P = vol.trace(az, m, ln, lambda q, t: norm(flow(q, t)) + jit, np.full(cnt, max(.05, f1 - .5)), depth, seg=20, rise=.25, stop=stop, stiff=.6)
        P = soften(resample(P, 12), 2)
        if li: P = clump(P, gi, .35)
        a2, m2, _ = vol.coord(P); N = vol.normal(a2, m2); t = np.linspace(0, 1, 12)[None, :, None]
        P = P + N * (C.flick[gi][:, None, None] * .005 * k * mess * ss(.55, 1, t) * (li > 0))
        P = waves(vol, P, .006 * C.amp[gi] * wave * (1.3 if li == 4 else 1), .08, C.ph[gi] + rng.normal(0, .4, cnt), .45)
        P = outside(vol, P)
        lay(vol, R, P, cells, width, ao + C.tone[gi] + rng.normal(0, .03, cnt), rng, seg=8, sway=.25, tilt=.12 if li < 4 else .4, far=far, tipfade=.4 if li > 1 else .2, fade=.2 if li == 4 else 0, rootfade=.6, ao0=.9)
    # soft short hairs along the nape and in front of the ears
    edge(vol, R, line, rng, int(n * .15), lambda q: ss(1.0, 1.3, np.abs(np.arctan2(q[..., 0], q[..., 2]))), width=.02)
    hairline(vol, R, line, flow, rng, int(n * .15))
    if loose:
        cnt = loose; az = rng.normal(.2, .12, cnt); m = m_at(vol, rng.uniform(.055, .07, cnt))
        jit = rng.normal(0, .15, (cnt, 3)); lim = rng.uniform(.018, .032, cnt)
        P = vol.trace(az, m, .08 * k * rng.uniform(.8, 1.2, cnt), lambda q, t: V3(.9 + sweep + 0 * q[:, 0], -.8 + 0 * q[:, 0], .4 + 0 * q[:, 0]) + jit, np.full(cnt, .9), np.full(cnt, 1.1), seg=12, rise=.3,
                      stop=lambda q: q[:, 1] < lim, stiff=.5)
        P = outside(vol, waves(vol, soften(resample(P, 10)), .004, .06, rng.uniform(0, 6, cnt), .5), .008)
        lay(vol, R, P, ['thin', 'wisp', 'wisp'], .016, .9, rng, seg=8, sway=.4, tipfade=.4, rootfade=.7)
    vol.line = line
    return vol, R


def edge(vol, R, line, rng, n, mask=None, L=.025, width=.016, tone=.8):
    """Fine short hairs that soften the hairline."""
    k = vol.k
    where = lambda q: ss(-.004, .004, line(q)) * ss(.03, .015, line(q)) * (mask(q) if mask else 1)
    az, m = roots(vol, n, where, int(rng.integers(1000))); cnt = len(az)
    if not cnt: return
    jit = rng.normal(0, .2, (cnt, 3))
    P = vol.trace(az, m, L * k * rng.uniform(.7, 1.3, cnt), lambda q, t: V3(0 * q[:, 0], -1 + 0 * q[:, 0], -.2 + 0 * q[:, 0]) + jit, np.full(cnt, .1), np.full(cnt, .6), seg=6, rise=.4)
    lay(vol, R, P, ['edge', 'fuzz', 'short'], width, tone + rng.normal(0, .05, cnt), rng, seg=4, sway=.05, tilt=.2, fade=.15, tipfade=.4, rootfade=.5, minlen=.008)


def hairline(vol, R, line, flow, rng, n, L=.05, width=.018, tone=.82):
    """Fine hairs rooted right on the front hairline, so that it does not start as a hard band."""
    k = vol.k
    where = lambda q: ss(-.008, .0, line(q)) * ss(.016, .006, line(q)) * ss(1.3, 1.0, np.abs(np.arctan2(q[..., 0], q[..., 2])))
    az, m = roots(vol, n, where, int(rng.integers(1000))); cnt = len(az)
    if not cnt: return
    jit = rng.normal(0, .15, (cnt, 3))
    P = vol.trace(az, m, L * k * rng.uniform(.7, 1.3, cnt), lambda q, t: norm(flow(q, t)) + jit, np.full(cnt, .05), rng.uniform(.5, .9, cnt), seg=8, rise=.5)
    lay(vol, R, outside(vol, P, .0015), ['thin', 'edge', 'tuft2', 'wisp'], width, tone + rng.normal(0, .05, cnt), rng, seg=5, sway=.05, tilt=.15, fade=.1, tipfade=.3, rootfade=.6, minlen=.01)


def combed(h, seed=1, n=240, length=1., full=1., part=.035, back=.6, recede=.012, thin=0., mess=.5, lift=.5, nape=-.015, seg=5):
    """Short, tidy hair combed from a side part (part=None: straight back). thin bares the crown."""
    vol = Volume(h, .16); k = vol.k; rng = np.random.default_rng(seed)
    def line(q):
        d = scalp_line(q, recede=recede, nape=nape)
        if thin: d = np.minimum(d, (np.hypot(q[..., 0], (q[..., 2] + .01) * .8) - .07 * thin))
        return d
    def thick(q, az, m):
        top = ss(.0, .07, q[..., 1]); front = ss(.0, .08, q[..., 2])
        base = .006 + .01 * top + .008 * lift * top * front
        return np.maximum(base * full * (.25 + .75 * ss(-.005, .035, line(q))), .002)
    vol.shape(thick, smooth=2.5)
    def flow(q, t):
        x, y, z = q[:, 0], q[:, 1], q[:, 2]; top = ss(.0, .06, y)
        if part is None: up = V3(x * 4, .3 + 0 * x, -1 + 0 * x)
        else:
            s = np.where(x > part, 1., -1.); fr = ss(-.06, .02, z)
            up = V3(s * fr + x * 5 * (1 - fr), .2 * ss(.03, .09, z), -back - .6 * (1 - fr) + 0 * x)
        dn = V3(np.sign(x) * .1, -1 + 0 * x, -.5 + 0 * x)
        return mix(dn, up, top[:, None])
    where = lambda q: ss(.0, .01, line(q))
    R = Ribbons()
    C = Clumps(vol, 40, where, seed + 11, mess, .04)
    layers = [(.3, .5, ['crop', 'tuft', 'dense'], .036, .72, 1), (.4, .8, ['sweep', 'tuft', 'tuft2', 'lock'], .03, .84, 2), (.22, 1., ['sweep2', 'tuft2', 'thin'], .026, .94, 3), (.08, 1.08, ['wisp', 'fuzz'], .024, 1., 0)]
    wk = 1. if n > 300 else 1.3
    for li, (share, f1, cells, width, ao, far) in enumerate(layers):
        az, m = roots(vol, int(n * share), where, seed + 20 + li); cnt = len(az)
        if not cnt: continue
        gi = C.of(vol, az, m); q0 = vol.rel(vol.at(az, m, 0)); top = ss(.0, .06, q0[:, 1])
        jit = rng.normal(0, .08 * mess, (cnt, 3)) + C.jit[gi] * .6
        ln = (.035 + .065 * top) * k * length * rng.uniform(.8, 1.2, cnt)
        stop = lambda q: (line(q) < -.004) & (q[:, 1] < .04)
        P = vol.trace(az, m, ln, lambda q, t: norm(flow(q, t)) + jit, np.full(cnt, max(.1, f1 - .4)), f1 + rng.uniform(-.05, .05, cnt), seg=10, rise=.3, stop=stop, stiff=.6)
        P = outside(vol, soften(resample(P, 8)), .002)
        lay(vol, R, P, cells, width * wk, ao + C.tone[gi] + rng.normal(0, .02, cnt), rng, seg=seg, sway=.08, tilt=.12, far=far, tipfade=.35, rootfade=.5, minlen=.01, ao0=.9)
    edge(vol, R, line, rng, int(n * .15), lambda q: ss(1.0, 1.3, np.abs(np.arctan2(q[..., 0], q[..., 2]))), L=.018, tone=.85)
    hairline(vol, R, line, flow, rng, int(n * .12), .035)
    vol.line = line
    return vol, R


def shave(h, ref='Business_Male_04', amt=1., keep=.004):
    """Takes the sculpted hair off a head: pulls the scalp in to the skull of a bare head and clears painted hair."""
    from head import source
    S = source(ref); h.used.append(f'rb:{ref}'); k = h.k; h.necktone
    c = np.array([0, .0, -.08])
    RV = (S.v - S.eye) / S.k; bvh = BVH(RV, S.t[S.cls == 0])
    i, V, T, N = h.surface(); q = (V - h.eye) / k; A = adjacency(len(V), T)
    hm = h.vert(blur(h.hairm, h.N / 100))
    d = norm(q - c); r = np.linalg.norm(q - c, axis=1)
    t, hit, _ = bvh.cast(c + d * .4, -d, .4); rr = np.where(hit >= 0, .4 - t, r)
    az = np.abs(np.arctan2(q[:, 0], q[:, 2] + .08))
    # never touch the face or the ears
    ear = ss(.06, .075, np.abs(q[:, 0])) * ss(.035, .02, q[:, 1]) * ss(-.075, -.06, q[:, 1]) * ss(-.135, -.12, q[:, 2]) * ss(-.07, -.085, q[:, 2])
    face = ss(-.06, -.03, q[:, 2]) * ss(.075, .05, q[:, 1])
    zone = np.maximum(hm, ss(-.01, .02, q[:, 1] - np.interp(az, [0, .8, 1.3, 2., 2.4, 3.2], [.07, .05, .03, -.03, -.1, -.12]))) * (1 - ear) * (1 - face)
    pull = np.maximum(r - (rr + keep), 0) * np.clip(zone * 1.5, 0, 1) * amt
    pull = relax(pull, A, 4, .5) * (1 - ear * .8) * (1 - face)
    disp = -d * pull[:, None]
    # below the skull, hair hanging over the nape goes back to the neck
    V2 = V + disp * k
    sm = relax(V2, A, 6, .5); w = np.clip(relax(pull * 200, A, 3, .5), 0, 1)[:, None]
    V2 = mix(V2, sm, w * .7)
    h.v[i] = V2; del h._surf; h.bvh = BVH(h.v, h.skinT)
    h.top = V2[:, 1].max(); h.cls[(h.cls == 3) | (h.cls == 4)] = 9; h.nohair = True
    # clear the paint
    m = np.clip(blur(h.hairm, h.N / 200) * 1.6, 0, 1) * h.outer
    L = lum(h.col); det = np.clip(L - blur(L, h.N / 200), -.03, .03)
    h.col = over(h.col, np.clip(h.tone * (.93 + .03 * h.nz(30, 40))[..., None] + det[..., None] * .3, 0, 1), m)
    h.nrm = h.nrm * (1 - m)[..., None]; h.sethair(h.hairm * 0)
    return h


def wear(h, vol, R, col, paint=.95, line=None, soft=.016, shade=.75, gain=1.):
    """Puts a groom on a head and colours the scalp beneath it."""
    col = hexc(col); q = vol.rel(h.pos); line = line or getattr(vol, 'line', scalp_line)
    d = line(q) + h.nz(80, 31) * .003 + h.nz(400, 32) * .0015
    m = blur(ss(-soft * .5, soft, d), h.N / 400) * h.outer
    st = noise(h.N, (h.N / 100, h.N / 900), h.seed + 33)
    h.col = over(h.col, np.clip(col * (shade * (1 + .15 * st))[..., None], 0, 1), m * paint); h.sethair(np.maximum(m, 0)); h.matte = np.maximum(h.matte, m)
    h.nrm = h.nrm * (1 - m)[..., None]
    h.haircol = np.clip(col * gain, 0, 1).astype(np.float32); h.nohair = True
    p = R.part('hair'); p.W = h.hang(p.v, p.aux * .5); h.cards.append(p); h.meta['groom'] = 1
    return p


# ------------------------------------------------------------------ beards
class Jaw:
    """The lower face as a radius around a vertical axis, by azimuth and height above the mouth."""
    NA, NY = 96, 72
    def __init__(s, h):
        s.h = h; k = s.k = h.k; s.c = h.mouth + np.array([0, 0, -.11]) * k; s.c[0] = 0
        s.az = np.linspace(-2.2, 2.2, s.NA); s.y = np.linspace(-.16, .1, s.NY)
        A, Y = np.meshgrid(s.az, s.y); s.A, s.Y = A, Y
        o, d = s.ray(A.ravel(), Y.ravel()); t, hit, _ = h.bvh.cast(o + d * .3, -d, .3)
        R = np.where(hit >= 0, .3 - t, np.nan).reshape(s.NY, s.NA)
        for r in range(s.NY):
            ok = ~np.isnan(R[r]); R[r] = np.interp(np.arange(s.NA), np.where(ok)[0], R[r][ok]) if ok.any() else .06 * k
        s.raw = R; s.skin = ndimage.gaussian_filter(R, 1., mode='nearest')
        # where the jaw turns under, per azimuth
        ref = s.look(s.skin, s.az, np.full(s.NA, -.025)); edge = np.full(s.NA, -.05)
        for j in range(s.NA):
            col = s.skin[:, j]; below = np.where((s.y < -.02) & (col < ref[j] - .012 * k))[0]
            if len(below): edge[j] = s.y[below.max()]
        edge = np.clip(edge, -.07, -.02); mid = np.abs(s.az) < .9
        # toward the ears the jaw line climbs
        e0 = np.median(edge[mid]); edge = mix(np.minimum(np.maximum(edge, e0 - .005), e0 + .03), e0 + .035, ss(.9, 1.6, np.abs(s.az)))
        s.edge = ndimage.gaussian_filter1d(edge, 4, mode='nearest')
        # the front of the ear: where the side of the head first juts out
        i, V, T, N = h.surface(); q = (V - h.mouth) / k
        band = (q[:, 0] > .05) & (q[:, 1] > .04) & (q[:, 1] < .09) & (q[:, 2] < -.07) & (q[:, 2] > -.18)
        E = V[band]; out = E[E[:, 0] > np.percentile(E[:, 0], 80)] if len(E) > 10 else np.array([h.mouth + [.08 * k, .06 * k, -.13 * k]])
        s.ear = float(np.clip(np.percentile(s.coord(out)[0], 10), 1.4, 1.9))
    def ray(s, az, y):
        az, y = np.broadcast_arrays(np.asarray(az, float), np.asarray(y, float))
        d = np.stack([np.sin(az), 0 * az, np.cos(az)], -1); o = np.broadcast_to(s.c, d.shape).copy(); o[..., 1] += y * s.k; return o, d
    def coord(s, P):
        q = P - s.c; return np.arctan2(q[..., 0], q[..., 2]), q[..., 1] / s.k, np.hypot(q[..., 0], q[..., 2])
    def look(s, G, az, y):
        i = (np.clip(y, s.y[0], s.y[-1]) - s.y[0]) / (s.y[-1] - s.y[0]) * (s.NY - 1); j = (np.clip(az, -2.2, 2.2) + 2.2) / 4.4 * (s.NA - 1)
        return ndimage.map_coordinates(G, [np.ravel(i), np.ravel(j)], order=1, mode='nearest').reshape(np.shape(i))
    def at(s, az, y, r):
        o, d = s.ray(az, y); return o + d * np.asarray(r)[..., None]
    def jaw(s, az): return np.interp(az, s.az, s.edge)


def beard_zone(h, J, P, cheek=0., neck=0.):
    """Signed distance inside the beard, in head units, and the distance outside the lips."""
    k = h.k; az, y, _ = J.coord(P); q = (P - h.mouth) / k
    w = h.mouthW / k; corner = np.arctan2(w, .1); burn = J.ear - .1
    # 0 at the corner of the mouth, 1 at the sideburn
    u = (np.abs(az) - corner) / (burn - corner); m = np.abs(az) / corner
    top = np.where(u < 0, np.interp(m, [0, .4, .8, 1], [.021, .021, .018, .014]),
                   np.interp(u, [0, .1, .25, .45, .65, .8, .9, .96, 1.3], [.014, .013 + cheek * .5, .015 + cheek, .021 + cheek, .03 + cheek, .042 + cheek * .6, .062, .09, .09]))
    bot = J.jaw(az) - .024 - neck + .02 * ss(.6, 1.05, u)
    d = np.minimum(np.minimum(top - y, y - bot), (1.06 - u) * .1)
    ax = np.abs(q[..., 0]) / (w * .88); ly = q[..., 1] + .0025; ry = np.where(ly > 0, .003, .0055)
    e = np.hypot(ax ** 1.5, ly / ry)
    lips = np.where(e < 1, (e - 1) * ry, np.maximum((e - 1) * ry, np.hypot(np.maximum(np.abs(q[..., 0]) - w * .88, 0), np.maximum(np.abs(ly) - ry, 0))))
    lips = np.where(q[..., 2] > -.05, lips, 1.)
    return d, lips


def strokes(J, h, n, length, seed, rad=1., val=(.4, .8), where=None, S=(1024, 512)):
    """Short hairs drawn in the jaw's own layout, running downward."""
    rng = np.random.default_rng(seed); W, H = S; kk = 8; t = np.linspace(0, 1, kk)[None]
    az = rng.uniform(-2, 2, n); y = rng.uniform(-.13, .1, n)
    if where is not None:
        w = where(az, y); keep = rng.random(n) < w; az, y = az[keep], y[keep]; n = len(az)
    L = length * rng.uniform(.5, 1.3, (n, 1)); drift = rng.normal(0, .35, (n, 1)) + np.sign(az)[:, None] * .7 * ss(.5, .1, np.abs(az))[:, None] * (y > 0)[:, None]
    wob = np.sin(t * rng.uniform(3, 8, (n, 1)) + rng.uniform(0, 6, (n, 1))) * .0015
    yy = y[:, None] - L * t; aa = az[:, None] + (drift * L * t + wob) / .1
    X = (aa + 2.2) / 4.4 * W; Y = (1 - (yy - J.y[0]) / (J.y[-1] - J.y[0])) * H
    v = np.broadcast_to(rng.uniform(*val, (n, 1)), X.shape) * (.85 + .3 * t)
    c, a = draw_strands(np.stack([X, Y, rad * (1 - .6 * t) + 0 * X, v, (1 - .7 * t) * ss(0, .2, t + .1) + 0 * X], -1), W, H)
    return c / np.maximum(a, 1e-3), a


def on_jaw(J, img, P):
    az, y, _ = J.coord(P); H, W = img.shape[:2]
    return ndimage.map_coordinates(img, [(1 - (y - J.y[0]) / (J.y[-1] - J.y[0])) * H - .5, (az + 2.2) / 4.4 * W - .5], order=1, mode='nearest')


def full_beard(h, col, seed=2, n=420, thick=.012, drop=.026, length=.043, cheek=0., neck=0., soft=.02, blend=.7, stache=1., wave=1., width=.019):
    """A full beard: painted softly into the cheeks, filled out under the chin and covered in fine tufts."""
    col = hexc(col); k = h.k; rng = np.random.default_rng(seed); J = Jaw(h); h.beardcol = col; h.necktone
    wob = lambda P: fbm3((P - h.mouth) / k * 40, seed + 1, 2) * .005
    def zone(P):
        d, lips = beard_zone(h, J, P, cheek, neck); return d + wob(P), lips
    # ---- paint
    G = 384; Pg = resize(h.pos, G).reshape(-1, 3).astype(float); dg, lg = zone(Pg)
    D = resize(dg.reshape(G, G), h.N); LP = resize(lg.reshape(G, G), h.N)
    def dens(az, y):
        P = J.at(az, y, J.look(J.skin, az, y)); d, l = zone(P); return ss(-soft * 1.4, soft * .8, d) ** 1.5 * ss(-.002, .004, l)
    g1, a1 = strokes(J, h, 90000, .01, seed + 3, 1., (.35, .8), dens)
    g2, a2 = strokes(J, h, 12000, .018, seed + 4, 2.2, (.3, .8), dens)
    P = h.pos.reshape(-1, 3).astype(float)
    sel = (D.ravel() > -soft * 3)
    def fetch(img):
        o = np.zeros(len(P), np.float32); o[sel] = on_jaw(J, img, P[sel]); return o.reshape(h.N, h.N)
    A1, G1, A2, G2 = fetch(a1), fetch(g1), fetch(a2), fetch(g2)
    lipm = ss(-.003, .003, LP); keep = lipm * h.outer * ss(-.005, .02, h.nh)
    core = ss(-soft * .3, soft * 1.2, D); edge = ss(-soft * 1.8, soft * .5, D)
    cover = np.clip(np.maximum(core * .96, edge * np.clip(A1 * 1.2 + A2 * .3, 0, 1) * .8), 0, 1) * keep
    # a shadow of stubble reaches a little further up the cheek
    haze = ss(-soft * 2.4, soft * .3, D) * keep * blend
    h.col = over(h.col, h.col * [.74, .72, .76], haze * .8)
    h.col = over(h.col, col, haze * .25)
    h.col = over(h.col, h.col * [.72, .68, .68], (1 - lipm) * h.outer * .8)   # lips in the shade of the beard
    tone = mix(.55, G1, np.clip(A1 * 1.5, 0, 1)) * .65 + mix(.55, G2, np.clip(A2, 0, 1)) * .35
    h.col = over(h.col, np.clip(col * (.2 + .95 * tone)[..., None], 0, 1), cover)
    h.nrm = h.nrm * (1 - core * keep)[..., None]
    h.h = h.h + (A1 * .5 + A2 * .6) * cover * .8; h.matte = np.maximum(h.matte, np.maximum(cover, haze * .5)); h.beardm = cover
    # ---- fill out the jaw
    i, V, T, N = h.surface(); Adj = adjacency(len(V), T)
    d, l = zone(V); q = (V - h.mouth) / k
    w = relax(ss(.0, .035, d) * ss(.006, .03, l), Adj, 5, .5) * ss(0, .03, h.neckh[i])
    low = ss(.01, -.05, q[:, 1]); chin = ss(.09, .01, np.abs(q[:, 0])) * ss(-.13, -.04, q[:, 2])
    lump = 1 + .2 * noise3(q * 40, seed + 5)
    Ns = norm(relax(N, Adj, 8, .5))
    disp = Ns * (thick * .4 * w * (.3 + .7 * low) * (.4 + .6 * chin) * lump)[:, None] + np.array([0, -1, .4]) * (drop * .4 * w * low * chin * lump)[:, None]
    h.v[i] += relax(disp * k, Adj, 4, .5); del h._surf; h.bvh = BVH(h.v, h.skinT)
    if not n: return None
    # ---- the envelope the tufts fill
    J2 = Jaw(h); J2.edge, J2.ear = J.edge, J.ear
    Gp = J2.at(J2.A, J2.Y, J2.skin); gd, gl = zone(Gp.reshape(-1, 3)); gd = gd.reshape(J2.A.shape); gl = gl.reshape(J2.A.shape)
    a = np.abs(J2.A); front = ss(1.2, .2, a); lower = ss(.01, -.04, J2.Y)
    must_g = ss(.4, .25, a) * ss(-.005, .005, J2.Y)
    th = thick * (.4 + .8 * lower) * (.4 + .85 * front) * ss(-soft * .5, soft * 1.8, gd) * (.7 + .3 * ss(0, .015, gl)) * (1 + .1 * must_g)
    th = th * (1 + .3 * fbm3((Gp - h.mouth) / k * 30, seed + 7, 2))
    O = J2.skin + th * k
    # below the jaw the mass hangs on and rounds under
    hangd = drop * (.3 + .7 * ss(1.1, .1, np.abs(J.az))) * ss(J.ear - .15, J.ear - .6, np.abs(J.az))
    r0 = J2.look(O, J2.az, J.edge + .015)
    for r in range(J2.NY - 2, -1, -1):
        y = J2.y[r]; b = (J.edge + .015 - y) / (hangd + .015)
        fall = r0 - (.035 * np.clip(b, 0, 1.5) ** 2.2) * k * (b > 0)
        O[r] = np.where(b > 0, np.maximum(O[r], fall), O[r])
    O = np.maximum(ndimage.gaussian_filter(O, 1.5, mode='nearest'), J2.skin)
    hem = lambda az: J.jaw(az) - .006 - np.interp(az, J.az, hangd)
    # ---- tufts
    i, V, T, N = h.surface(); mw = h.mouthW / k
    M = n * 12; az = rng.uniform(-J.ear, J.ear, M); y = rng.uniform(-.1, .09, M); r0 = J2.look(J2.raw, az, y); Rt = J2.at(az, y, r0)
    d, l = zone(Rt); c = ss(-soft * .7, soft * 1.1, d) * ss(-.001, .006, l) * ss(J.jaw(az) - .012, J.jaw(az) + .004, y)
    qq = (Rt - h.mouth) / k; near = (np.abs(qq[:, 0]) < mw + .008) & (qq[:, 1] > -.025)
    pr = np.where(near, c ** .8, c ** 1.6 * .6) * (r0 / (.1 * k))
    keep_ = np.where(rng.random(M) < pr)[0][:n]
    az, y, r0, Rt, c = az[keep_], y[keep_], r0[keep_], Rt[keep_], c[keep_]; n = len(c); q = (Rt - h.mouth) / k
    Nr = norm(relax(N, Adj, 4, .5))[h._tree.query(Rt, k=4)[1]].mean(1); Nr = norm(Nr)
    must = (q[:, 1] > -.001) & (np.abs(q[:, 0]) < mw + .004)
    low = ss(.0, -.04, q[:, 1]); chin = ss(.08, .02, np.abs(q[:, 0]))
    L = length * (.5 + .5 * c) * (.65 + .6 * low * (.5 + .5 * chin)) * rng.uniform(.75, 1.25, n) * mix(1, .55, ss(J.ear - .6, J.ear - .15, np.abs(az)))
    L = np.where(must, np.minimum(.02 * stache * rng.uniform(.8, 1.25, n), (q[:, 1] + .004 + .012 * ss(.6, 1.2, np.abs(q[:, 0]) / mw)) * 1.3), L)
    f1 = rng.uniform(.5, 1.08, n) * (.5 + .5 * c)
    sg = np.sign(q[:, 0] + 1e-5)
    da = np.where(must, sg * (.5 + .8 * np.abs(q[:, 0]) / mw), sg * .25 * ss(.06, .025, np.abs(q[:, 0])) * (q[:, 1] > -.02) - sg * .45 * low) + rng.normal(0, .15, n)
    dy = np.where(must, -1., -1.) + 0 * da
    dd = np.hypot(da, dy); da, dy = da / dd, dy / dd
    seg = 4; t = np.linspace(0, 1, seg + 1); ph = rng.uniform(0, 6.28, (n, 1))
    # stop at the hem
    room = np.maximum(y - (hem(az) + rng.normal(0, .004, n)), .012)
    L = np.maximum(L, .008)
    L = np.minimum(L, room / -dy)
    aa = az[:, None] + (da[:, None] * L[:, None] * t + .0018 * wave * np.sin(t * 6 + ph) * t) / .1
    yy = y[:, None] + dy[:, None] * L[:, None] * t
    base = J2.look(J2.skin, aa, yy); out = J2.look(O, aa, yy)
    rr = base + (out - base) * f1[:, None] * np.sin(np.minimum(t * 1.6, 1) * 1.57)
    rr = np.maximum(rr, base + .0012 * k * (t > 0)); rr[:, 0] = r0 - .0008 * k
    Pts = J2.at(aa, yy, rr)
    _, lp = beard_zone(h, J, Pts.reshape(-1, 3), cheek, neck); lp = lp.reshape(n, seg + 1)
    R = Ribbons(); centre = h.mouth + np.array([0, .0, -.09]) * k
    for j in np.argsort(f1):
        Pj = Pts[j]
        bad = np.where(lp[j, 1:] < (-9 if must[j] else 0.))[0]
        if len(bad):
            if bad[0] < 1: continue
            Pj = resample(Pj[None, :bad[0] + 1], seg + 1)[0]
        nj = norm(norm(Pj - centre) * .6 + Nr[j] * .4 + [0, .2, .15])
        edge_ = 1 - c[j]
        if must[j]: cell = ['tuft2', 'beard2', 'short'][rng.integers(3)]
        elif edge_ > .4: cell = ['sparse', 'fuzz', 'sparse', 'beard2'][rng.integers(4)]
        else: cell = ['beard', 'beard2', 'beard', 'beard2', 'tuft2'][rng.integers(5)]
        tn = np.clip(.72 + .22 * f1[j] + rng.normal(0, .04) + .08 * fbm3(q[j:j + 1] * 35, seed + 9, 2)[0], .4, 1)
        wd = width * (.85 + .4 * low[j]) * k * rng.uniform(.75, 1.25) * (.65 if must[j] else 1)
        R.add(Pj, nj, wd, cell, (tn * .85, tn), (0, .03 * low[j]),
              (.5 + .3 * edge_, .25 + .3 * edge_), Rt[j], rng.normal(0, .2), taper=.55, flip=rng.random() < .5, far=j % 5 == 0 and edge_ < .3)
    p = R.part('beard')
    p.W, E = h.follow(p.roots, 6)
    # the mass moves with the jaw more than with the neck
    hw = .4; p.W = p.W * (1 - hw) + rigid(len(p.v), 'head') * hw
    p.E = {s_: e for s_, e in E.items() if s_ in ('open', 'oo', 'ee', 'mm', 'smileL', 'smileR', 'frown', 'sneer', 'stretch', 'press', 'pucker') and np.abs(e).max() > 6e-4}
    h.cards.append(p); h.meta['groom'] = 1
    return p
