"""Hair and beards: guide strands grown over any head, turned into layered cards that share one strand atlas.
   python -m attire.build crop long_wavy"""
import os, functools
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from .geo import *
from .rig import *
from .mesh import G, cut, largest, remesh, resample, grid, tube
from .field import SDF, Rays, sample_surface, occlusion
from .pack import Writer, clean
from .export import oct_enc, write_skin
from . import strands as ST
from . import motion

TAU = 2 * np.pi
DOWN = np.array([0, -1.0, 0])


class Head:
    """A head measured for grooming. Local coordinates q are in reference metres about the skull centre."""
    def __init__(self, F):
        self.F = F; L = F.L
        eye = (L['eyeL'] + L['eyeR']) / 2
        self.k = (L['crown'][1] - eye[1]) / 0.115
        k = self.k
        self.c = np.array([0, eye[1] + 0.008 * k, (L['forehead'][2] + L['occiput'][2]) / 2 - 0.004 * k])
        self.rx = (abs(L['earL'][0]) + abs(L['earR'][0])) / 2
        self.rz = (L['forehead'][2] - L['occiput'][2]) / 2
        V = F.V
        near = (V[:, 1] > L['menton'][1] - 0.10 * k) & (np.abs(V[:, 0]) < 0.16 * k)
        self.ears = F.masks.get('ears', np.zeros(len(V)))
        inner = F.masks.get('mouthin', np.zeros(len(V)))
        keep = near & (inner < 0.5)
        self.T = F.tris(keep)
        # skin without ears, for growing over
        A = adjacency(F.T, len(V)); self.A = A
        em = np.clip(smooth((self.ears > 0.3).astype(float), A, 4) * 2.5, 0, 1)
        Vs = V.copy()
        idx = np.where(em > 0)[0]
        if len(idx):
            sub = np.unique(np.concatenate([idx, A[idx].indices]))
            for _ in range(3): sub = np.unique(np.concatenate([sub, A[sub].indices]))
            Vs[sub] = smooth(V[sub], A[sub][:, sub], 200, 0.8, em[sub])
        self.Vs = Vs; self.N = vnormals(Vs, F.T)
        self.S = Surface(Vs, self.T)
        self.P, self.ti, self.bw = sample_surface(Vs, self.T, n=60000, seed=3)
        self.PN = norm(self.S.interp(self.N, self.ti, self.bw))
        self.q = {n: self.loc(v) for n, v in L.items()}

    def loc(self, P): return (np.asarray(P) - self.c) / self.k
    def wld(self, q): return self.c + np.asarray(q) * self.k

    def sample(self, attr): return self.S.interp(attr, self.ti, self.bw)

    @property
    def sdf(self):
        def make():
            F = self.F; k = self.k
            # hair falls over a body standing with its arms down
            M, _ = tailor_pose(F.joints[:NB], np.radians(74))
            V = skin(np.asarray(F.VT, float), M, F.Wc); V = V + (self.Vs - F.V)
            keep = (V[:, 1] > self.c[1] - 0.8) & (np.abs(V[:, 0]) < 0.4)
            T = F.tris(keep); lo = self.c + [-0.36, -0.82, -0.34]; hi = self.c + [0.36, 0.25, 0.34]
            extra, caps = [], []
            for l in loops(T):
                if len(l) < 3: continue
                ci = len(V) + len(extra); extra.append(V[l].mean(0)); caps.append(np.stack([np.roll(l, -1), l, np.full(len(l), ci)], 1))
            if extra: V = np.concatenate([V, extra]); T = np.concatenate([T] + caps)
            return SDF.from_mesh(V, T, 0.005, bounds=(lo, hi))
        return self.F.memo('headsdf', lambda: cached(f'headsdf2_{self.F.key}', make))

    def az(self, q): return np.arctan2(q[..., 0], q[..., 2])

    @property
    def dome(self):
        """Smooth radius of the skull about its centre, in reference metres. f(d) for unit directions."""
        def make():
            na, nb = 40, 64; A, Bz = np.meshgrid(np.linspace(0, 2.6, na), np.arange(nb) / nb * TAU, indexing='ij')
            D = np.stack([np.sin(A) * np.sin(Bz), np.cos(A), np.sin(A) * np.cos(Bz)], -1)
            r = self.sdf.cast(self.c, D, 0.0, 0.3, True) / self.k; r = np.where(np.isfinite(r), r, 0.16)
            r = ndimage.gaussian_filter(np.minimum(r, 0.17), (1.0, 1.2), mode=('nearest', 'wrap'))
            def f(d):
                d = np.asarray(d); a = np.arccos(np.clip(d[..., 1], -1, 1)) / 2.6 * (na - 1); b = (np.arctan2(d[..., 0], d[..., 2]) / TAU % 1) * nb
                R = np.concatenate([r, r[:, :1]], 1)
                return ndimage.map_coordinates(R, [np.minimum(a, na - 1).ravel(), b.ravel()], order=1, mode='nearest').reshape(a.shape)
            return f
        return self.F.memo('dome', make)

    def on(self, d, h=0.0):
        """World point on the skull in direction d, lifted by h."""
        d = norm(d); return self.wld(d * (self.dome(d) + h)[..., None])

    @property
    def envelope(self):
        """Outer radius of head and body about a vertical axis, R(y, azimuth), in reference metres."""
        def make():
            zc = -0.03; ys = np.linspace(0.08, -0.85, 94); A = np.arange(72) / 72 * TAU
            Y, AA = np.meshgrid(ys, A, indexing='ij'); D = np.stack([np.sin(AA), 0 * AA, np.cos(AA)], -1)
            C = self.wld(np.stack([0 * AA, Y, 0 * AA + zc], -1)); reach = 0.3
            r = reach - self.sdf.cast(C + D * reach, -D, 0.0, reach); r = np.where(np.isfinite(r), r, 0) / self.k
            return ys, r, zc
        return self.F.memo('env', make)

    def curtain(self, gap=0.01, relax=0.25, start=0.02):
        """Surface hair falls along: the envelope held open below each widest point. Returns f(y, az, off) -> world points."""
        ys, r, zc = self.envelope; dy = ys[0] - ys[1]
        R = ndimage.maximum_filter(r, (3, 3), mode=('nearest', 'wrap')) + gap
        for i in range(1, len(ys)):
            if ys[i] < start: R[i] = np.maximum(R[i], R[i - 1] - relax * dy)
        # ease outward ahead of the shoulders
        for i in range(len(ys) - 2, -1, -1):
            if ys[i] < -0.06: R[i] = np.maximum(R[i], R[i + 1] - 0.9 * dy)
        R = ndimage.gaussian_filter(R, (1.5, 1.5), mode=('nearest', 'wrap')); R = np.concatenate([R, R[:, :1]], 1)
        def rad(y, a):
            y, a = np.broadcast_arrays(y, a)
            return ndimage.map_coordinates(R, [((ys[0] - y) / dy).ravel(), ((a / TAU) % 1 * 72).ravel()], order=1, mode='nearest').reshape(y.shape)
        def f(y, a, off=0.0):
            rr = rad(y, a) + off; return self.wld(np.stack([np.sin(a) * rr, np.broadcast_to(y, rr.shape), zc + np.cos(a) * rr], -1))
        f.r = rad; f.zc = zc
        return f

    # ---- regions, as signed distance in reference metres (> 0 inside)
    def hairline(self, q, recede=0.0, low=0.0, burn=0.0, nape=0.0, peak=0.0):
        """Analytic hairline fitted to this head's landmarks."""
        Q = self.q; a = np.abs(self.az(q))
        hl = Q['hairline'][1]; et = Q['earTopL'][1]; em = Q['earL'][1]
        ea = abs(float(self.az(Q['earL'])))
        ny = np.clip(Q['nape'][1], -0.105, -0.085) - nape
        A = [0, 0.3, 0.6, 0.85, 1.0, ea - 0.42, ea - 0.32, ea - 0.24, ea - 0.12, ea + 0.1, ea + 0.3, ea + 0.5, 2.5, np.pi]
        Y = [hl - peak, hl + recede * 0.3, hl - 0.004 + recede, hl - 0.014 + recede * 0.6, lerp(hl, et, 0.6), et + 0.012, em + 0.004 - burn, em + 0.002 - burn,
             et + 0.006, et + 0.006, et - 0.02, ny + 0.04, ny + 0.01, ny]
        o = np.argsort(A); A, Y = np.array(A)[o], np.array(Y)[o]
        A2 = np.linspace(0, np.pi, 200); Y2 = ndimage.gaussian_filter1d(np.interp(A2, A, Y), 3, mode='nearest')
        return q[..., 1] - (np.interp(a, A2, Y2) - low)

    def scalp_field(self, P, **kw):
        """Signed distance inside the scalp at world points."""
        return self.hairline(self.loc(P), **kw)

    def mask_field(self, name):
        """Signed distance (reference metres) over body vertices from a soft mask or several."""
        def make():
            m = np.max([self.F.masks[n] for n in name.split('+')], 0) > 0.5; V = self.F.V; idx = np.unique(self.T); out = np.full(len(V), -0.2)
            i, o = idx[m[idx]], idx[~m[idx]]
            out[i] = np.minimum(cKDTree(V[o]).query(V[i])[0] / self.k, 0.2); out[o] = -np.minimum(cKDTree(V[i]).query(V[o])[0] / self.k, 0.2)
            return smooth(out, self.A, 4)
        return self.F.memo('mf' + name, make)

    def at(self, attr, P):
        """Per-vertex attribute at the nearest surface samples."""
        tree = self.F.memo('htree', lambda: cKDTree(self.P))
        d, i = tree.query(np.asarray(P).reshape(-1, 3), k=4)
        w = 1 / (d + 1e-3); w /= w.sum(1, keepdims=True)
        return (self.sample(attr)[i] * w).sum(1).reshape(np.shape(P)[:-1]), d[:, 0].reshape(np.shape(P)[:-1])

    def beard_field(self, q, cheek=0.0, neck=0.0):
        """Full beard region."""
        Q = self.q; x, y, z = np.abs(q[..., 0]), q[..., 1], q[..., 2]
        mo, sn, ch, mc = Q['mouth'], Q['subnasale'], Q['chin'], Q['mouthCornerL']
        ear = Q['earL']; mw = abs(mc[0])
        a = np.abs(self.az(q)); ea = abs(float(self.az(ear)))
        # upper edge: under the nose, across the cheek, up to the sideburn
        top = np.interp(a, [0, 0.2, 0.36, 0.6, 0.9, ea - 0.42, ea - 0.32, ea - 0.2], [sn[1] - 0.003, sn[1] - 0.006, mo[1] + 0.002, mo[1] + 0.006 + cheek, mo[1] + 0.02 + cheek, ear[1] - 0.02, ear[1] + 0.01, ear[1] + 0.01])
        back = (ea - 0.24 - a) * 0.08
        # lower edge under the jaw
        men = ch[1] - 0.022
        bot = np.interp(a, [0, 0.6, 1.2], [men - 0.022 - neck, men - 0.012 - neck, men + 0.02 - neck])
        f = np.minimum(np.minimum(top - y, back), y - bot)
        # keep the lips clear
        lip = (np.hypot(x / (mw + 0.003), (y - mo[1]) / 0.012) - 1) * 0.012
        return np.minimum(f, np.where(z > 0.05, lip, 1))


def head_of(F): return F.memo('head', lambda: Head(F))


# ------------------------------------------------------------------ growing
def grow(H, P, N, flow, length, K=10, rng=None, lift=0.3, vol=0.01, grav=0.0, stiff=0.5, jitter=0.1, gap=0.002, hug=0.0, wave=0.0, wfreq=3.0, phase=None,
         floor=None, push=None, grav_from=0.0, sub=2, stop=None, bias=None):
    """Trace guide strands. flow(q, N, s) -> direction. vol: number or f(s, q) -> clearance from the skin in reference metres.
    Returns [n,K,3] world points."""
    rng = rng or np.random.default_rng(0); n = len(P); k = H.k
    L = np.broadcast_to(np.asarray(length, float), (n,)) * k
    M = (K - 1) * sub + 1; step = L / (M - 1)
    out = np.zeros((n, M, 3)); p = P + N * 0.0005; out[:, 0] = p
    jit = rng.normal(0, jitter, (n, 3)) if bias is None else bias + rng.normal(0, jitter * 0.4, (n, 3)); ph = rng.uniform(0, TAU, n) if phase is None else phase
    S = H.sdf; volf = vol if callable(vol) else (lambda s, q: vol)
    d = norm(flow(H.loc(p), N, 0.0) + jit); d = norm(d - N * (d * N).sum(1, keepdims=True) * 0.8 + N * lift)
    for i in range(1, M):
        s = i / (M - 1); q = H.loc(p)
        nn = S.n(p); dist = S.d(p)
        want = norm(flow(q, nn, s) + jit)
        g = grav(q, s) if callable(grav) else grav * ss(grav_from, grav_from + 0.4, s)
        want = want + DOWN * np.asarray(g)[..., None] if np.ndim(g) else want + DOWN * g
        if wave:
            side = norm(np.cross(nn, d)); a = ph + s * L / k * wfreq * TAU * 3
            want = want + (side * np.sin(a)[:, None] + nn * np.cos(a)[:, None] * 0.5) * wave * min(1, s * 3)
        d = norm(d * stiff + norm(want) * (1 - stiff))
        p = p + d * step[:, None]
        cl = (gap + np.broadcast_to(volf(s, H.loc(p)), (n,))) * k
        p = S.push(p, cl, 2)
        if hug:
            dd = S.d(p); hg = hug(q, s) if callable(hug) else hug
            p = p - S.n(p) * (np.maximum(dd - cl, 0) * hg)[:, None]
        if push is not None: p = push(p, s)
        p = out[:, i - 1] + norm(p - out[:, i - 1]) * step[:, None]
        d = norm(p - out[:, i - 1]); out[:, i] = p
    if stop is not None:
        dead = stop(out) & (np.arange(M)[None] > 2 * sub)
        for j in np.where(dead.any(1))[0]: out[j] = resample(out[j, :np.argmax(dead[j]) + 1], M, False)
    if floor is not None:
        fy = H.wld([0, floor, 0])[1] if np.isscalar(floor) else floor
        for j in range(n):
            b = np.where(out[j, :, 1] < (fy if np.isscalar(fy) else fy[j]))[0]
            if len(b) and b[0] > 1: out[j] = resample(out[j, :b[0] + 1], M, False)
    out = out[:, ::sub]
    out[:, 1:-1] = (out[:, :-2] + 2 * out[:, 1:-1] + out[:, 2:]) / 4
    return out


def lay(H, P, flow, length, height, K=6, rng=None, jitter=0.08, bias=None, stop=None, stiff=0.4, wave=0.0, phase=None, sub=2):
    """Strands combed over the skin inside a sculpted volume. height(q, t) -> clearance in reference metres."""
    rng = rng or np.random.default_rng(0); n = len(P); k = H.k; S = H.sdf
    L = np.broadcast_to(np.asarray(length, float), (n,)) * k
    M = (K - 1) * sub + 1; step = L / (M - 1)
    ang = rng.normal(0, jitter, n) + (0 if bias is None else bias)
    ph = rng.uniform(0, TAU, n) if phase is None else phase
    out = np.zeros((n, M, 3)); p = S.project(P, 0.0); out[:, 0] = p
    alive = np.ones(n, bool); ln = np.full(n, M)
    d = norm(flow(H.loc(p), S.n(p), 0.0))
    for i in range(1, M):
        s = i / (M - 1); N = S.n(p); f = flow(H.loc(p), N, s)
        f = norm(f - N * (f * N).sum(1, keepdims=True) + 1e-6); side = np.cross(N, f)
        a = ang + (wave * np.sin(ph + s * L / k * 120) if wave else 0)
        g = f * np.cos(a)[:, None] + side * np.sin(a)[:, None]
        d = norm(d * stiff + g * (1 - stiff)); d = norm(d - N * (d * N).sum(1, keepdims=True) + 1e-6)
        q = S.project(p + d * step[:, None], 0.0, 3)
        q = p + norm(q - p) * step[:, None]
        if stop is not None:
            dead = alive & stop(q, s) & (i > 2); ln[dead] = i; alive &= ~dead
        p = np.where(alive[:, None], q, p); out[:, i] = p
    for j in np.where(ln < M)[0]: out[j] = resample(out[j, :ln[j]], M, False)
    out = out[:, ::sub].copy(); t = np.linspace(0, 1, K)[None]
    N = S.n(out); h = np.broadcast_to(height(H.loc(out), t), out.shape[:2]) * k
    return out + N * h[..., None]


def clump(paths, n, amt, rng, power=1.5):
    """Pull strands toward the nearest of n leaders."""
    if amt <= 0 or len(paths) < 4: return paths
    lead = rng.choice(len(paths), min(n, len(paths)), replace=False)
    _, j = cKDTree(paths[lead, 0]).query(paths[:, 0])
    t = np.linspace(0, 1, paths.shape[1])[None, :, None] ** power * amt
    return lerp(paths, paths[lead[j]], t)


def groups(P, n, rng):
    """Index of the nearest of n random leaders, for coherent clumps."""
    lead = rng.choice(len(P), max(1, min(n, len(P))), replace=False)
    return cKDTree(P[lead]).query(P)[1]


def outward(H, paths):
    """Shading normals for a hair mass: away from the skull, horizontal below it."""
    r = paths - H.c; r = r.copy(); r[..., 1] = np.where(r[..., 1] < 0, r[..., 1] * 0.15, r[..., 1])
    rad = norm(r)
    nn = H.sdf.n(paths); d = H.sdf.d(paths)
    w = ss(0.01, 0.05, d)[..., None]
    return norm(lerp(nn, rad, 0.5 + 0.5 * w))


# ------------------------------------------------------------------ assembly
class Groom:
    def __init__(self, F, id, kind='hair', seed=1):
        self.F, self.H, self.id, self.kind = F, head_of(F), id, kind
        self.rng = np.random.default_rng(seed); self.cards = []; self.caps = []; self.sims = []; self.meta = {}
        self.field = None; self.scalp = None

    def roots(self, n, field, lo=0.0, hi=9.0, where=None, even=True):
        """n root points where field(P) is within [lo, hi]. Returns P, N, f."""
        H = self.H; f = field(H.P); ok = (f > lo) & (f < hi)
        w = np.ones(len(f)) if where is None else np.clip(where(H.loc(H.P), f), 0, None) * np.ones(len(f))
        idx = np.where(ok & (w > 1e-3))[0]
        if not len(idx): return np.zeros((0, 3)), np.zeros((0, 3)), np.zeros(0)
        pr = w[idx] / w[idx].sum()
        if even and len(idx) > n * 2:
            # thin a larger draw so roots spread evenly
            cand = self.rng.choice(idx, min(len(idx), n * 4), replace=False, p=pr)
            C = H.P[cand]; pick = [0]; d = np.linalg.norm(C - C[0], axis=1)
            for _ in range(min(n, len(cand)) - 1):
                j = int(np.argmax(d)); pick.append(j); d = np.minimum(d, np.linalg.norm(C - C[j], axis=1))
            sel = cand[pick]
        else: sel = self.rng.choice(idx, min(n, len(idx)), replace=False, p=pr)
        return H.P[sel], H.PN[sel], f[sel]

    def add(self, paths, width, tiles, taper=0.4, layer=0.5, twist=0.1, shade=1.0, nrm=None, root=0.7, alpha=1.0, keep=0.5, tint=0.0, sim=None, fade=0.0, rnd=None, jitter=0.3):
        """Add cards along paths [n,K,3]. width in reference metres. layer 0 inner .. 1 outer. keep: priority in lower LODs."""
        if not len(paths): return
        H, rng = self.H, self.rng; n, K, _ = paths.shape; t = np.linspace(0, 1, K)
        N = outward(H, paths) if nrm is None else nrm
        T = norm(np.gradient(paths, axis=1))
        tiles = [tiles] if isinstance(tiles, str) else list(tiles)
        W = np.broadcast_to(np.asarray(width, float), (n,)) if np.ndim(width) < 2 else width
        for i in range(n):
            w = (W[i] if W.ndim == 2 else W[i] * rng.uniform(0.8, 1.2) * lerp(root, 1, ss(0, 0.25, t)) * (1 - taper * t ** 1.6)) * H.k
            if np.linalg.norm(paths[i][-1] - paths[i][0]) < 0.003: continue
            self.cards.append(dict(p=paths[i], n=N[i], sn=N[i], tw=float(np.clip(rng.normal(0, twist), -1, 1)), w=w, tile=ST.TILE_IDS.index(tiles[rng.integers(len(tiles))]),
                                   rnd=rng.random() if rnd is None else float(rnd[i]),
                                   shade=np.broadcast_to(np.asarray(shade, float) if np.ndim(shade) < 2 else shade[i], (K,)) * (0.6 + 0.4 * layer),
                                   alpha=alpha if np.isscalar(alpha) else alpha[i], keep=keep + rng.random() * jitter, tint=tint if np.isscalar(tint) else tint[i], sim=sim, fade=fade, layer=layer))

    def cap(self, field, thick=0.002, flow=None, soft=0.012, edge=0.008, shade=0.6, alpha=1.0, inset=0.0, out=0.3):
        """Underlayer on the skin with a soft edge."""
        H, F = self.H, self.F
        f = field(H.Vs) - inset
        f = np.where(self.H.ears > 0.5, -0.05, f)
        g = G(H.Vs, H.T, W=F.W); g.va['f'] = f
        g = largest(cut(g, f + soft * out), 1, 20)
        V, T = remesh(g.V, g.T, edge * H.k)
        ti, bw, _ = H.S.closest(V); V = H.S.point(ti, bw); N = norm(H.S.interp(H.N, ti, bw))
        f = field(V) - inset; A = adjacency(T, len(V))
        th = np.broadcast_to(thick(H.loc(V), f) if callable(thick) else thick, (len(V),)) * H.k * ss(-soft * out, soft, f)
        th = smooth(th, A, 4)
        c = G(V + N * (th + 0.0007)[:, None], T)
        c.W = H.S.interp(F.W, ti, bw)
        N2 = norm(lerp(N, norm(smooth(vnormals(c.V, T), A, 6)), 0.6))
        D = norm(flow(H.loc(V), N, 0.0)) if flow else np.tile(DOWN, (len(V), 1))
        D = norm(smooth(D - N * (D * N).sum(1, keepdims=True), A, 6) + 1e-6)
        al = alpha(H.loc(V), f) if callable(alpha) else alpha
        sh = shade(H.loc(V), f) if callable(shade) else np.full(len(V), shade)
        c.va.update(n=N2, t=D, a=ss(-soft * out, soft, f) * al, s=sh)
        self.caps.append(c); self.field = field
        return c

    def chains(self, kind='hair', cols=10, rows=5, y0=None, closed=False, arc=None, **kw):
        """Secondary motion: a curtain of chains fitted through the hanging cards."""
        H = self.H; y0 = H.c[1] - 0.02 * H.k if y0 is None else y0
        pts = np.concatenate([c['p'] for c in self.cards if c['sim'] is None or c['sim'] == 'auto'])
        pts = pts[pts[:, 1] < y0 + 0.01]
        if len(pts) < 50: return None
        zc = H.c[2] - 0.01
        a = np.arctan2(pts[:, 0], pts[:, 2] - zc) % TAU
        a0, a1 = arc or (np.percentile(a, 2), np.percentile(a, 98))
        A = np.linspace(a0, a1, cols)
        y1 = np.percentile(pts[:, 1], 3)
        P = np.zeros((rows, cols, 3))
        for j, aj in enumerate(A):
            m = np.abs((a - aj + np.pi) % TAU - np.pi) < (a1 - a0) / cols
            q = pts[m] if m.sum() > 10 else pts
            yb = max(np.percentile(q[:, 1], 5), y1 - 0.05); yb = min(yb, y0 - 0.05)
            for r in range(rows):
                y = lerp(y0, yb, r / (rows - 1)); mm = np.abs(q[:, 1] - y) < 0.03
                rr = np.hypot(q[mm, 0], q[mm, 2] - zc).mean() if mm.sum() > 3 else (np.hypot(P[r - 1, j, 0], P[r - 1, j, 2] - zc) if r else 0.09)
                P[r, j] = [rr * np.sin(aj), y, zc + rr * np.cos(aj)]
        P = ndimage.gaussian_filter(P, (0.6, 0.8, 0), mode='nearest')
        free = np.repeat(np.clip(np.arange(rows) / (rows - 1) * 1.3, 0, 1)[:, None], cols, 1)
        s = dict(kind=kind, rows=rows, cols=cols, closed=closed, P=P.reshape(-1, 3), W=onehot('head', rows * cols, self.F.nb), free=free.ravel(), **{**motion.KINDS[kind], **kw})
        s['_map'] = (A, P, zc); self.sims.append(s)
        return len(self.sims) - 1

    def chain(self, path, kind='tail', rows=5, **kw):
        P = resample(np.asarray(path, float), rows, False)
        free = np.clip(np.arange(rows) / (rows - 1) * 1.3, 0, 1)
        self.sims.append(dict(kind=kind, rows=rows, cols=1, closed=False, P=P, W=onehot('head', rows, self.F.nb), free=free, **{**motion.KINDS[kind], **kw}))
        return len(self.sims) - 1

    def occlude(self):
        """Depth-based occlusion of every card point from the density of hair outside it."""
        if not self.cards: return
        H = self.H; pts = np.concatenate([c['p'] for c in self.cards]); nrm = np.concatenate([c['sn'] for c in self.cards])
        tree = cKDTree(pts); occ = np.zeros(len(pts))
        for d, w in ((0.008, 0.5), (0.018, 0.3), (0.035, 0.2)):
            occ += w * np.array([len(x) for x in tree.query_ball_point(pts + nrm * d * H.k, d * 0.8 * H.k)])
        ref = np.percentile(occ, 90) + 1e-6
        ao = 1 - self.meta.pop('_occ', 0.45) * np.clip(occ / ref, 0, 1)
        o = 0
        for c in self.cards:
            K = len(c['p']); a = ndimage.uniform_filter1d(ao[o:o + K], 3, mode='nearest'); o += K
            c['shade'] = c['shade'] * a


def jaw_weight(gr, P):
    """How far points follow the jaw. Bodies that open the mouth by morphs alone get it from that shape."""
    F = gr.F
    def make():
        jw = F.Wc[:, B['jaw']]
        if jw.max() < 0.1 and 'jawOpen' in F.shapes:
            m = np.linalg.norm(F.shapes['jawOpen'], axis=1); jw = np.clip(m / (m.max() * 0.8), 0, 1)
        return jw
    return gr.H.at(F.memo('jaww', make), P)[0]


def _skin(gr, P, sim):
    """Weights for card points: head, blended into sim nodes."""
    F = gr.F; nb = NB; n = len(P); tot = nb + sum(len(s['P']) for s in gr.sims)
    W = np.zeros((n, tot))
    if gr.kind == 'beard':
        jw = jaw_weight(gr, P); W[:, B['jaw']] = jw; W[:, B['head']] = 1 - jw
        return W
    W[:, B['head']] = 1
    base = nb
    for si, s in enumerate(gr.sims):
        if '_map' in s and (sim is None or sim == 'auto'):
            A, G_, zc = s['_map']; a = np.arctan2(P[:, 0], P[:, 2] - zc) % TAU
            u = np.clip((a - A[0]) / (A[-1] - A[0]), 0, 1)
            y0 = G_[0, :, 1].mean(); yb = np.interp(u, np.linspace(0, 1, len(A)), G_[-1, :, 1])
            v = np.clip((y0 - P[:, 1]) / (y0 - yb), 0, 1)
            i, w = motion.grid_weights(u, v, s['rows'], s['cols'], False); k = ss(0.0, 0.25, v)
        elif sim == si and '_map' not in s:
            Q = s['P']; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
            dense = resample(Q, 60, False); v = cKDTree(dense).query(P)[1] / 59
            i, w = motion.grid_weights(np.zeros(n), v, s['rows'], 1, False); k = ss(0.0, 0.2, v)
        else:
            base += len(s['P']); continue
        W[:, :nb] *= (1 - k)[:, None]
        for c in range(4): np.add.at(W, (np.arange(n), base + i[:, c]), w[:, c] * k)
        base += len(s['P'])
    return W


def write(gr, out=None, name=None, sub='hair'):
    out = out or OUT; name = name or gr.id; os.makedirs(f'{out}/{sub}', exist_ok=True)
    F, H = gr.F, gr.H
    gr.occlude()
    # most important cards first, so lower tiers take a prefix
    cards = sorted(gr.cards, key=lambda c: -c['keep'])
    w = Writer(type=gr.kind, id=gr.id, nb=NB, tiles=[ST.tile_rect(t) for t in ST.TILE_IDS])
    u8 = lambda a: np.clip(np.round(np.asarray(a) * 255), 0, 255).astype(np.uint8)
    if cards:
        P = np.concatenate([c['p'] for c in cards]); N = np.concatenate([c['n'] for c in cards])
        W = np.concatenate([_skin(gr, c['p'], c['sim']) for c in cards])
        w.quant('cpos', P, 16); w.ints('cnrm', oct_enc(N), 16)
        w.quant('cwid', np.concatenate([c['w'] for c in cards])[:, None], 8, 0.0, 0.12)
        w.raw('csh', u8(np.concatenate([c['shade'] for c in cards])), 'u1')
        w.raw('card', np.array([[len(c['p']), c['tile'], int(c['rnd'] * 255), int(c['alpha'] * 255)] for c in cards]), 'u1')
        w.raw('card2', np.array([[int(c['tint'] * 255), int(c['fade'] * 255), int(c['layer'] * 255), int(128 + c['tw'] * 127)] for c in cards]), 'u1')
        j, ww = top4(W); write_skin(w, j, ww, 'c')
        w.meta['cards'] = len(cards)
    if gr.caps:
        from .mesh import merge
        c = merge(gr.caps) if len(gr.caps) > 1 else gr.caps[0]
        # cap UVs in tiles of the cap pattern, which the shader wraps inside its atlas cell
        q = H.loc(c.V)
        if gr.kind == 'beard': uv = np.stack([np.arctan2(q[:, 0], q[:, 2]) * 0.09, -q[:, 1] - np.maximum(0.08 - q[:, 2], 0) * 0.5], 1) / 0.05
        else:
            # azimuthal about the crown, so strands run outward from it
            d = norm(q - [0, 0.0, -0.03]); pol = np.arccos(np.clip(d @ norm([0, 1, -0.5]), -1, 1))
            uv = np.stack([np.abs(np.arctan2(d[:, 0], d[:, 2])) * 0.1, pol * 0.1], 1) / 0.07
        w.meta['capTile'] = ST.tile_rect('cap', 0)
        if gr.kind == 'beard':
            jw = jaw_weight(gr, c.V); Wc = np.zeros((len(c.V), NB)); Wc[:, B['jaw']] = jw; Wc[:, B['head']] = 1 - jw
        else: Wc = onehot('head', len(c.V))
        w.quant('pos', c.V, 16); w.ints('nrm', oct_enc(c.va['n']), 16); w.ints('tan', oct_enc(c.va['t']), 16); w.quant('uv', uv, 16)
        w.raw('caux', u8(np.stack([c.va['s'], c.va['a']], 1)), 'u1')
        j, ww = top4(Wc); write_skin(w, j, ww)
        w.ints('idx', c.T.ravel(), 16)
    base = NB; sims = []
    for s in gr.sims:
        e = {k: v for k, v in s.items() if k not in ('P', 'W', 'free') and not k.startswith('_')}
        j, ww = top4(s['W'][:, :NB]); e.update(base=base, P=r4(s['P'].ravel(), 4), j=j.ravel().tolist(), w=ww.ravel().tolist(), free=r4(s['free'], 2)); base += len(s['P']); sims.append(e)
    if sims: w.meta['sims'] = clean(sims); w.meta['colliders'] = [c for c in motion.colliders(F) if c[0][:2] in ('he', 'ne', 'ch', 'ua', 'sp')]
    from .export import fit_profile
    w.meta['fit'] = clean(fit_profile(F))
    w.meta['fit']['skull'] = r4([*H.c, H.rx, H.k * 0.115, H.rz], 4)
    from . import fit
    fit.attach(F, w)
    w.meta['tris'] = int(sum((len(c['p']) - 1) * 2 for c in cards) + sum(len(c.T) for c in gr.caps))
    w.meta.update(clean({k: v for k, v in gr.meta.items() if not k.startswith('_')}))
    size = w.save(f'{out}/{sub}/{name}.bin')
    print(f'  {name}: {len(cards)} cards, {w.meta["tris"]} tris, {size/1e3:.0f} kB')
    return dict(bytes=size, meta=w.meta, scalp=None if gr.field is None else ss(-0.004, 0.01, gr.field(F.V)) * (H.ears < 0.5) * (F.V[:, 1] > F.L['menton'][1] - 0.08))


def build(id, F=None, out=None):
    """Builds one style into <out>/hair/ and lists it in <out>/hair.bin."""
    from . import form, styles
    from .build import manifest_update
    out = out or OUT
    fn, body = styles.STYLES[id]
    F = F or form.base(body)
    if not os.path.exists(f'{out}/hair/strands.webp'): ST.build(out)
    gr = fn(F); r = write(gr, out)
    manifest_update(out, {id: {'file': f'hair/{id}.bin', 'tris': [r['meta']['tris']], 'bytes': r['bytes']}}, file='hair.bin')
    return r


def dress(F, R, out_dir, name, tier='hero'):
    """Offline hook for one figure. R is the normalised recipe (R['hair'], R['beard']).
    Returns None to let the runtime refit shared grooms, or dict(files=[{'file': path relative to out_dir}],
    scalp=(n,) mask, scalp_color=[r,g,b], stubble=(n,) mask, extra=[other files written])."""
    return None
