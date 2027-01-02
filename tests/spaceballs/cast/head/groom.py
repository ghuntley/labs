# Groomed hair: locks grown from the scalp along a flow, gathered into clumps at two scales, and stored as centre
# lines that js/cast/hair.js spreads into ribbons and loose strands. Everything is built in GNM space on its own face.
import numpy as np
from numba import njit, prange
from scipy import ndimage
from hk import *
import gnmh as gnm, lids, fields, strands
from figio import delta, planar
from photo import lin

C0 = np.array([0.0, 0.295, 0.02])
DOWN = np.array([0, -1., 0])
ROUND, LOOSE = 1, 2


# ------------------------------------------------------------------ the head hair grows on
class Scalp:
    def __init__(self, V, body=None, recede=0., low=0., soft=0.):
        H = gnm.head(); self.V = V; A = lids.adj()
        ear = np.clip(smooth(H.g('ears').astype(float), A, 5) * 3, 0, 1)
        Vs = smooth(V, A, 120, .8, ear)
        T = H.T[H.faces(H.g('skin_exterior'))]
        self.S = Surface(Vs, T); self.Vs = Vs; self.T = T
        self.N = vnormals(V, lids.skin_tris())
        k = H.g('skin_exterior') & ~H.g('ears'); RT = H.T[k[H.T].all(1)]
        from graft import scatter
        self.P, i, b = scatter(V, RT, 80000, 1)
        self.PN = norm((self.N[RT[i]] * b[..., None]).sum(1))
        self.TP = (H.V[RT[i]] * b[..., None]).sum(1)          # the same points on the template
        self.hl = (recede, low, soft); self.line = fields.hairline(self.TP, *self.hl)
        self.body = body
        # radius of the skull by direction, for quick tests
        d = self.P - C0; r = np.linalg.norm(d, axis=1); a, b = self._ab(d / r[:, None])
        R = np.zeros((48, 96)); np.maximum.at(R, (a, b), r)
        _, (i, j) = ndimage.distance_transform_edt(R == 0, return_indices=True); self.R = ndimage.gaussian_filter(R[i, j], 1.)

    def _ab(self, d):
        return np.clip((np.arccos(np.clip(d[:, 1], -1, 1)) / np.pi * 48).astype(int), 0, 47), ((np.arctan2(d[:, 0], d[:, 2]) + np.pi) / (2 * np.pi) * 96).astype(int) % 96
    def radius(self, P):
        d = P - C0; return self.R[self._ab(norm(d))]

    def roots(self, n, rng, inset=0., where=None, depth=None):
        ok = self.line > inset
        if depth is not None: ok &= self.line < depth
        if where is not None: ok &= where(self.TP)
        idx = np.where(ok)[0]
        # even spacing: farthest of a few candidates
        cand = rng.choice(idx, min(len(idx), n * 4), replace=False)
        if len(cand) > n:
            pick = [cand[0]]; d = np.linalg.norm(self.P[cand] - self.P[cand[0]], axis=1)
            for _ in range(n - 1):
                j = np.argmax(d * rng.uniform(.7, 1, len(d))); pick.append(cand[j]); d = np.minimum(d, np.linalg.norm(self.P[cand] - self.P[cand[j]], axis=1))
            cand = np.array(pick)
        return self.P[cand], self.PN[cand], self.line[cand]

    def near(self, P):
        ti, bw, d = self.S.closest(P); q = self.S.point(ti, bw); n = norm(self.S.interp(self.S.N, ti, bw))
        return q, n, ((P - q) * n).sum(1), d

    def push(self, P, gap):
        q, n, sd, d = self.near(P)
        g = np.broadcast_to(gap, sd.shape)
        P = P + n * (np.maximum(g - sd, 0) * (d < .1))[:, None]
        if self.body is not None: P = self.body(P, g)
        return P


def collider(G, bodies, g):
    """Keeps hair outside the shoulders and collars of every body that wears it."""
    from graft import scatter
    pts, nrm = [], []
    for f in bodies:
        B = f.P - G['E']; cl = f.mt[f.T[:, 0], 1]
        T = f.T[(cl != 7) & (B[f.T][..., 1] < -.08).all(1) & (B[f.T][..., 1] > -.5).all(1) & (np.abs(B[f.T][..., 0]) < .3).all(1)]
        P, i, b = scatter(f.P, T, 40000); pts.append(P); nrm.append(norm((f.N[T[i]] * b[..., None]).sum(1)))
    P = G['unplace'](np.concatenate(pts) - G['E']); N = np.concatenate(nrm)
    tree = cKDTree(P)
    def push(Q, gap):
        d, i = tree.query(Q, 6); q = P[i].mean(1); n = norm(N[i].mean(1))
        sd = ((Q - q) * n).sum(1)
        return Q + n * (np.maximum(gap + .004 - sd, 0) * (d[:, 0] < .06))[:, None]
    return push


def grow(S, P, N, flow, length, K, rng, vol=None, grav=.3, stiff=.5, lift=.3, jit=.08, hug=0., gap=.003, extra=None):
    """Trace guide strands. flow(P, N, s) gives the combing direction; vol(s, P) the least height over the scalp."""
    n = len(P); L = np.broadcast_to(np.asarray(length, float), (n,)); step = (L / (K - 1))[:, None]
    out = np.zeros((n, K, 3)); p = P + N * .001; out[:, 0] = p
    J = rng.normal(0, jit, (n, 3))
    d = norm(norm(flow(p, N, 0.) + J) + N * lift)
    for k in range(1, K):
        s = k / (K - 1)
        q, nn, sd, dist = S.near(p)
        want = norm(flow(p, nn, s) + J) + DOWN * grav * s
        d = norm(d * stiff + norm(want) * (1 - stiff))
        p = p + d * step
        g = gap + (np.broadcast_to(vol(s, p), (n,)) if vol is not None else 0)
        q, nn, sd, dist = S.near(p)
        near = dist < .12
        p = p + nn * (np.maximum(g - sd, 0) * near)[:, None]
        if hug: p = p - nn * (np.maximum(sd - g, 0) * hug * near)[:, None]
        if S.body is not None: p = S.body(p, np.full(n, gap))
        if extra is not None: p = extra(p, s)
        p = out[:, k - 1] + norm(p - out[:, k - 1]) * step
        d = norm(p - out[:, k - 1]); out[:, k] = p
    return out


def relax(paths, it=2):
    for _ in range(it): paths[:, 1:-1] = paths[:, 1:-1] * .5 + (paths[:, :-2] + paths[:, 2:]) * .25
    return paths


def outward(paths):
    r = paths - C0; r = r.copy(); r[..., 1] = np.where(r[..., 1] < 0, r[..., 1] * .15, r[..., 1])
    return norm(r)


def tangents(paths):
    return norm(np.gradient(paths, axis=1))


def resample(paths, K):
    out = np.zeros((len(paths), K, 3))
    for i, p in enumerate(paths):
        a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        t = np.linspace(0, a[-1], K); out[i] = np.stack([np.interp(t, a, p[:, c]) for c in range(3)], 1)
    return out



def V3(x, y, z): return np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)
def blob3(P, c, r): return np.exp(-(((P - np.asarray(c)) / np.asarray(r)) ** 2).sum(-1))
def rnd1(j, k=0.): return (np.sin(np.asarray(j) * 12.9898 + k) * 43758.5453) % 1


def arc(G): return np.c_[np.zeros(len(G)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)]


def gather(G, k, strength, rng, start=0., reach=.06, at=.6):
    """Gather locks toward the nearest of k leaders. Returns paths and each one's leader."""
    n, K, _ = G.shape; lead = rng.choice(n, min(k, n), replace=False); m = int(K * at)
    _, j = cKDTree(G[lead, m]).query(G[:, m])
    s = (ss(start, 1, np.linspace(0, 1, K)) ** 1.2 * strength)[None, :, None]
    far = np.linalg.norm(G[:, -1] - G[lead[j], -1], axis=1)
    return lerp(G, G[lead[j]], s * ss(reach, reach * .4, far)[:, None, None]), j


def curl(G, amp, length, phase, start=.15, flat=.6, grow_=1.):
    """A helix along each path."""
    n, K, _ = G.shape; T = tangents(G); O = outward(G); B = norm(np.cross(T, O)); O2 = norm(np.cross(B, T))
    s = np.linspace(0, 1, K)[None]; a = arc(G) / np.broadcast_to(length, (n,))[:, None] * 6.28 + np.broadcast_to(phase, (n,))[:, None]
    A = np.broadcast_to(amp, (n,))[:, None] * ss(start, start + .3, s) * (1 + (grow_ - 1) * s)
    return G + B * (np.sin(a) * A)[..., None] + O2 * (np.cos(a) * A * flat)[..., None]


def wander(G, amp, f, seed, start=.1):
    """Slow coherent drift, the same for neighbours."""
    n, K, _ = G.shape; P = G.reshape(-1, 3)
    D = np.stack([fields.snoise(P, f, seed + i, 2) for i in range(3)], 1).reshape(n, K, 3)
    return G + D * amp * ss(start, 1, np.linspace(0, 1, K))[None, :, None]


# ------------------------------------------------------------------ light inside the mass
@njit(cache=True, parallel=True)
def _march(vol, P, D, step, n, dens):
    out = np.zeros(len(P))
    for i in prange(len(P)):
        acc = 0.
        for d in range(len(D)):
            tau = 0.
            for k in range(1, n):
                x = int(P[i, 0] + D[d, 0] * k * step); y = int(P[i, 1] + D[d, 1] * k * step); z = int(P[i, 2] + D[d, 2] * k * step)
                if x < 0 or y < 0 or z < 0 or x >= vol.shape[0] or y >= vol.shape[1] or z >= vol.shape[2]: break
                tau += vol[x, y, z]
            acc += np.exp(-tau * dens) * D[d, 3]
        out[i] = acc
    return out


def occlusion(P, w, Q, S, dens=1., cell=.006):
    """Share of the surrounding light that reaches each point Q through the hair at P."""
    lo = np.minimum(P.min(0), Q.min(0)) - .03; hi = np.maximum(P.max(0), Q.max(0)) + .03; dim = np.ceil((hi - lo) / cell).astype(int) + 1
    vol = np.zeros(dim); q = (P - lo) / cell; i = q.astype(int)
    np.add.at(vol, (i[:, 0], i[:, 1], i[:, 2]), w)
    vol = ndimage.gaussian_filter(vol, 1.)
    vol /= max(np.percentile(vol[vol > vol.max() * .01], 80), 1e-12)
    # the skull blocks light too
    g = np.stack(np.meshgrid(*[lo[a] + np.arange(dim[a]) * cell for a in range(3)], indexing='ij'), -1).reshape(-1, 3)
    inside = (np.linalg.norm(g - C0, axis=1) < S.radius(g) - .004).reshape(dim)
    vol[inside] = 20.
    k = np.arange(40) + .5; ph = np.arccos(1 - 2 * k / 40); th = np.pi * (1 + 5 ** .5) * k
    D = np.c_[np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)]
    wt = .35 + .65 * np.clip(D[:, 1] * .7 + .5, 0, 1)
    return _march(vol, (Q - lo) / cell, np.c_[D, wt], 1., 16, .22 * dens) / wt.sum()


# ------------------------------------------------------------------ a groom
class Groom:
    def __init__(self, S, rng): self.S, self.rng, self.layers, self.capm = S, rng, [], None

    def add(self, G, width, tiles, root=.6, taper=.6, twist=.25, bend=.1, along=(0, 1), cover=1., fade=.5, flag=0, tint=None, prio=1., loose=1, occ=1.):
        n = len(G); rng = self.rng
        if n == 0: return
        tiles = [tiles] if isinstance(tiles, str) else tiles
        self.layers.append(dict(G=np.asarray(G, float), width=np.broadcast_to(width, (n,)) * rng.uniform(.8, 1.2, n), tile=np.array([strands.NAMES.index(t) for t in tiles])[rng.integers(len(tiles), size=n)],
                                tint=rng.random(n) if tint is None else np.broadcast_to(tint, (n,)), flag=np.broadcast_to(flag, (n,)).astype(int),
                                rank=rng.random(n) + .3 * prio, o=dict(root=root, taper=taper, twist=twist, bend=bend, along=list(along), cover=cover, fade=fade, loose=loose), k=occ))

    def cap(self, thick, flow, inset=.01):
        """A close opaque layer over the scalp."""
        S = self.S; H = gnm.head(); f = fields.hairline(H.V, *S.hl) - inset
        ok = H.g('skin_exterior') & ~H.g('ears') & (f > -.004)
        T = simplify(S.V, H.T[ok[H.T].all(1)], 900); u, T = submesh(T)
        V, N, ff = S.V[u], S.N[u], f[u]
        be = np.unique(boundary_edges(T)); ff = np.minimum(ff, cKDTree(V[be]).query(V)[0] - .003)
        th = thick(V) if callable(thick) else np.full(len(V), thick)
        V2 = V + N * (.0008 + th * ss(0, .035, ff))[:, None]
        r = V - C0
        uv = np.c_[np.clip(.5 + r[:, 0] * 5, .03, .97), 1 - np.clip((.15 - r[:, 2] - r[:, 1] * .6) / .35, .03, .97)]
        self.capm = dict(V=V2, N=N, T=norm(flow(V2, N, .3)), uv=uv, D=np.c_[.3 + .2 * ss(0, .03, ff), ss(-.003, .015, ff)], I=T)

    def done(self, dens=1., floor=.12):
        P, w = [], []
        for L in self.layers:
            G = L['G']; fine = resample(G, 24) if G.shape[1] < 24 else G
            seg = arc(fine)[:, -1] / 24
            P.append(fine.reshape(-1, 3)); w.append(np.repeat(L['width'] * seg * L['o']['cover'], fine.shape[1]))
        P, w = np.concatenate(P), np.concatenate(w)
        Q = np.concatenate([L['G'].reshape(-1, 3) for L in self.layers])
        occ = occlusion(P, w, Q, self.S, dens)
        o = 0
        for L in self.layers:
            m = L['G'].shape[0] * L['G'].shape[1]; a = occ[o:o + m].reshape(L['G'].shape[:2]); o += m
            a = ndimage.uniform_filter1d(a, 3, axis=1, mode='nearest')
            L['occ'] = np.clip(floor + (1 - floor) * np.clip(a / .75, 0, 1) ** .8 * L['k'], 0, 1)
        return dict(layers=self.layers, cap=self.capm, occ=(self.capm['V'], self.capm['I']) if self.capm else None)


# ------------------------------------------------------------------ styles
def tousled(S, rng, o):
    """A man's medium cut of the eighties: full on top, parted loosely to one side, falling in separate locks
    over the brow and feathered back over the ears."""
    H = Groom(S, rng); part = o.get('part', -.03); L0 = o.get('len', 1.); vol = o.get('vol', 1.)
    crown = np.array([-.012, .395, -.04])
    def flow(P, N, s):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        side = np.tanh((x - part) / .02); broad = ss(-.3, .5, side)
        top = ss(.33, .375, y); fr = ss(.0, .09, z)
        # on top: forward and across from the parting
        tx = side * lerp(.8, 1.2, broad); tz = lerp(-.3, lerp(0., .5, broad), fr); ty = .2 - .8 * s
        # at the sides: down and back
        sx = np.sign(x) * .1; sy = -1.; sz = lerp(-.25, -.6, ss(-.02, .06, z))
        f = norm(V3(lerp(sx, tx, top), lerp(sy, ty, top), lerp(sz, tz, top)))
        r = (P - crown) * [1, .4, 1]
        return norm(lerp(f, norm(r + [0, -.04, 0]), (ss(.0, -.05, z) * ss(.28, .35, y))[..., None]))
    def length(P):
        y, z = P[:, 1], P[:, 2]
        return (.06 + .04 * ss(.32, .38, y) + .025 * ss(.03, .1, z) * ss(.35, .38, y) + .01 * ss(-.02, -.08, z) * ss(.25, .3, y)) * L0 * rng.uniform(.8, 1.15, len(P))
    def thick(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        return (.006 + .011 * ss(.32, .39, y) + .012 * blob3(P, [.015, .39, .08], [.05, .03, .05])) * vol
    H.cap(lambda P: thick(P) * .6, flow)
    brow = o.get('brow', .348)
    def clear(p, s):
        p = p.copy(); ax = np.abs(p[:, 0])
        # the fringe stops above the brows, lower on the side it falls to
        lim = brow + .012 * ss(.0, -.04, p[:, 0]) - .008 * ss(.0, .04, p[:, 0]) - .035 * ss(.052, .075, ax)
        k = ss(.04, .08, p[:, 2]) * ss(.08, .07, ax)
        p[:, 1] += np.maximum(lim - p[:, 1], 0) * k * .85
        e = np.exp(-(((p - [0, .285, .015]) * [0, 1, 1] / [1, .035, .03]) ** 2).sum(1))
        p[:, 0] = np.sign(p[:, 0]) * np.maximum(ax, lerp(0, o.get('ear', .088), ss(.2, .7, e)))
        r = p - C0; d = np.linalg.norm(r, axis=1); mx = S.radius(p) + thick(p) * 1.5 + .012
        return C0 + r * np.where((r[:, 1] > -.03) & (d > mx), mx / d, 1)[:, None]
    def fix(G): return clear(G.reshape(-1, 3), 1).reshape(G.shape)
    for cnt, h, w, tl, pr, fl, K in ((200, .45, .032, ['dense', 'dense2', 'short'], 0, 0, 6), (320, .8, .023, ['lock', 'lock2', 'short2', 'dense2'], 1, 0, 7),
                                     (380, 1.1, .017, ['lock3', 'lock4', 'short3', 'short4', 'lock2'], 2, LOOSE, 8), (100, 1.25, .014, ['wisp', 'wisp2'], 3, 0, 8)):
        P, N, e = S.roots(cnt, rng, inset=.002)
        v = lambda s, Q, h=h: thick(Q) * h * ss(0, .35, s) * (1 - .45 * ss(.6, 1, s))
        G = grow(S, P, N, flow, length(P), 12, rng, v, grav=.5, stiff=.65, lift=.4, jit=.08, hug=.4, extra=clear)
        G, big = gather(relax(G), cnt // 14, .35, rng, .25, .08)
        G, j = gather(G, cnt // 4, .6, rng, .2, .05)
        G = curl(G, .0045 * rng.uniform(.6, 1.4, cnt), .09, rnd1(j) * 6.28 + rnd1(big) * 3, .2, .7)
        G = wander(G, .004, 25, 3)
        G = resample(fix(G), K)
        H.add(G, w, tl, root=.7, taper=.55, twist=.35, along=(.1, 1), fade=.5, flag=np.where(rng.random(cnt) < .35, fl, 0), tint=rnd1(j, h) * .6 + rnd1(big, 2) * .4, prio=pr, loose=1)
    # the parting is loose: locks cross it
    P, N, e = S.roots(180, rng, inset=.004, where=lambda P: (P[:, 1] > .36) & (np.abs(P[:, 0] - part) < .04))
    G = grow(S, P, N, lambda Q, N, s: norm(flow(Q, N, s) * [.3, 1, 1] + [.8, 0, -.3]), .08, 8, rng, lambda s, Q: thick(Q) * .75, grav=.2, lift=.2, jit=.2, hug=.8, extra=clear)
    H.add(resample(G, 6), .028, ['dense', 'short'], root=.9, along=(.3, .7), fade=.6, prio=.5)
    # separate locks of the fringe
    P, N, e = S.roots(70, rng, inset=.0, depth=.03, where=lambda P: (P[:, 2] > .06) & (P[:, 0] > part - .005))
    G = grow(S, P, N, lambda Q, N, s: norm(V3(1., .5 - 1.3 * s, .6 - .6 * s)), rng.uniform(.06, .09, len(P)) * L0, 10, rng, lambda s, Q: thick(Q) * 1.1 * ss(0, .4, s), grav=.6, stiff=.55, lift=.5, jit=.12, extra=clear)
    G, j = gather(G, 12, .7, rng, .1, .06)
    H.add(resample(fix(curl(G, .003, .08, rnd1(j) * 6)), 9), .014, ['lock3', 'lock4', 'short3'], root=.7, taper=.5, along=(.1, 1), fade=.6, flag=LOOSE, tint=rnd1(j, 5), prio=1)
    # the hairline
    P, N, e = S.roots(160, rng, inset=-.004, depth=.01)
    G = grow(S, P, N, flow, .035, 5, rng, lambda s, Q: .005 * s, grav=.2, lift=.3, jit=.25, extra=clear)
    H.add(G, .014, ['edge', 'short4'], root=.9, along=(0, .5), fade=.8, prio=2)
    return H.done()


def big(S, rng, o):
    """Big eighties hair: lifted high off the crown, swept up and back from the face, and falling in full loose
    curls past the jaw."""
    H = Groom(S, rng); frizz = o.get('frizz', 0.); vol = o.get('vol', 1.); end = o.get('end', .11); part = o.get('part', -.015)
    zc = .0
    # half width and depth of the mass by height
    Y = np.array([.10, .14, .18, .22, .26, .30, .34, .38, .41, .435, .455, .47])
    X = np.array([.11, .13, .145, .152, .152, .148, .142, .132, .115, .09, .055, .0])
    Bk = np.array([.11, .125, .14, .15, .158, .16, .158, .15, .135, .11, .075, .0])
    Fr = np.array([.06, .07, .08, .09, .10, .115, .135, .15, .145, .125, .08, .0])
    def env(th, y):
        x, b, f = (np.interp(y, Y, A) * vol for A in (X, Bk, Fr))
        c, s_ = np.cos(th), np.sin(th); z = np.where(c > 0, f, b)
        return 1 / np.sqrt((s_ / np.maximum(x, 2e-3)) ** 2 + (c / np.maximum(z, 2e-3)) ** 2)
    def flow(P, N, s):
        side = np.tanh((P[..., 0] - part) / .02)
        return norm(V3(side * .7, .4 - .8 * s, -1.))
    H.cap(lambda P: .010 + .014 * ss(.30, .40, P[..., 1]), flow, inset=.014)

    def guides(P, N, h, K=22, lenk=1., front=1.0):
        """Each lock rises off its root, sweeps round to its place about the head and falls along the envelope."""
        n = len(P); t = np.linspace(0, 1, K)
        px = np.where(P[:, 2] > .02, P[:, 0] - part + rng.normal(0, .006, n), P[:, 0])
        sg = np.where(px >= 0, 1., -1.)
        a0 = np.arctan2(P[:, 0], P[:, 2] - zc) * sg; r0 = np.hypot(P[:, 0], P[:, 2] - zc)
        a1 = np.clip(lerp(front, 3.1, (np.maximum(a0, 0) / np.pi) ** .75) + rng.normal(0, .12, n), front - .05, 3.14)
        a1 = np.where(a0 > 1.7, np.minimum(a0 + rng.normal(.05, .1, n), 3.14), a1)
        yend = end + rng.normal(0, .022, n) + .02 * ss(1.9, 1.1, a1) + (1 - lenk) * .22
        top = ss(.32, .38, P[:, 1])
        lift = (.012 + .05 * top * ss(2.6, .3, a0)) * h * o.get('lift', 1.)
        out = np.zeros((n, K, 3))
        for i in range(n):
            y0 = P[i, 1]; ytop = min(y0 + lift[i], .462)
            up = .2 + .1 * top[i]
            fall = ((t - up) / (1 - up)).clip(0, 1)
            yy = np.where(t < up, y0 + (ytop - y0) * np.sin(np.minimum(t / up, 1) * np.pi / 2), ytop + (yend[i] - ytop) * (fall ** lerp(1.7, 1.15, ss(.4, 1.6, a0[i]))))
            aa = lerp(a0[i], a1[i], ss(0, .45, t) ** .7)
            th = sg[i] * aa
            E = env(th, np.minimum(yy, .465))
            inner = np.maximum(E * .62, np.minimum(r0[i], E))
            rr = lerp(r0[i], lerp(inner, E, h), ss(0, .32, t))
            # ends turn under a little
            rr = rr * (1 - .08 * ss(.8, 1, t))
            out[i] = np.c_[np.sin(th) * rr, yy, zc + np.cos(th) * rr]
            out[i, :5] = lerp(P[i] + N[i] * np.linspace(0, .04, 5)[:, None] * h, out[i, :5], (np.linspace(0, 1, 5) ** .8)[:, None])
        return out

    def over(P, N, h, K=22):
        """Locks from the middle of the brow that go up and straight back over the crown."""
        n = len(P); t = np.linspace(0, 1, K)[None]
        ang = np.arctan2(P[:, 2] - zc, P[:, 1] - .30)[:, None]; rad0 = np.hypot(P[:, 2] - zc, P[:, 1] - .30)[:, None]
        a = lerp(ang, -1.6, ss(0, .5, t))
        rad = rad0 + (.015 + .035 * h) * o.get('lift', 1.) * ss(0, .25, t)
        x = P[:, :1] * (1 + 2. * t) + rng.normal(0, .03, (n, 1)) * t
        y = .30 + np.cos(a) * rad; z = zc + np.sin(a) * rad
        yend = end + rng.normal(0, .02, (n, 1))
        f = np.maximum(t - .45, 0) / .55
        y = y - f * np.maximum(y[:, -1:] - yend, 0)
        # down the back they join the others on the envelope
        th = np.arctan2(x, z - zc); E = env(th, y); rr = lerp(E * .62, E, h) * (1 - .12 * ss(.8, 1, t))
        k = ss(.3, .6, t)
        return np.stack(np.broadcast_arrays(lerp(x, np.sin(th) * rr, k), y, lerp(z, zc + np.cos(th) * rr, k)), -1)

    def settle(G, gap=.006):
        n, K, _ = G.shape; Q = S.push(G[:, 1:].reshape(-1, 3), gap)
        # keep the face clear, softly
        k = ss(.02, .06, Q[:, 2]) * ss(.375, .345, Q[:, 1]); lim = o.get('open', .08) * k
        sg = np.repeat(np.where(G[:, K // 2, 0] < 0, -1., 1.), K - 1); ax = Q[:, 0] * sg
        Q[:, 0] = sg * np.where((ax < lim) & (k > 0), lim - np.minimum(lim - ax, .02) * .1, ax)
        G = G.copy(); G[:, 1:] = Q.reshape(n, K - 1, 3); return G

    def style(G, P, h, amp, K, cnt):
        if frizz:
            t = np.linspace(0, 1, G.shape[1])[None, :, None]
            side = (.55 + .6 * ss(-.06, .08, P[:, 0]))[:, None, None]
            burst = norm(outward(G[:, :1]) + rng.normal(0, .4, (cnt, 1, 3)) + [0, .6, 0])
            G = lerp(G, G[:, :1] + burst * t * rng.uniform(.1, .2, (cnt, 1, 1)), (.6 * side).clip(0, .9) * frizz) + outward(G) * .03 * t
        G = settle(relax(G, 3))
        G, big_ = gather(G, max(4, cnt // 12), .4 * (1 - .6 * frizz), rng, .3, .12)
        G, j = gather(G, max(6, cnt // 4), .6 * (1 - .5 * frizz), rng, .2, .07)
        m = G[:, G.shape[1] // 2]
        ph = rnd1(big_, h) * 6.28 + np.arctan2(m[:, 0], m[:, 2]) * 2 + rng.normal(0, .4, cnt)
        G = curl(G, amp * rng.uniform(.6, 1.3, cnt), (.11 if not frizz else .045) * (.8 + .4 * rnd1(big_, 1)), ph, .2, .7, 1.5)
        G = wander(G, .008 + .01 * frizz, 14, 7)
        return resample(settle(relax(G, 1), .004), K), rnd1(j, h) * .5 + rnd1(big_, 3) * .5

    spec = [(150, .3, .055, ['dense', 'dense2'], 0, 0, .008, 9), (220, .65, .042, ['dense2', 'lock', 'lock2'], 1, 0, .012, 11),
            (300, 1., .03, ['lock', 'lock2', 'lock3', 'lock4', 'wave'], 2, ROUND, .015, 13), (130, 1.08, .018, ['lock3', 'lock4', 'wisp'], 3, LOOSE, .018, 13)]
    if frizz: spec = [(150, .5, .055, ['dense', 'curl'], 0, 0, .012, 9), (220, .9, .048, ['curl', 'frizz'], 1, 0, .02, 11), (280, 1.2, .04, ['frizz', 'curl'], 2, ROUND, .025, 13), (160, 1.35, .04, ['fuzz', 'frizz'], 3, LOOSE, .03, 12)]
    for cnt, h, w, tl, pr, fl, amp, K in spec:
        P, N, e = S.roots(cnt, rng, inset=.003)
        G = guides(P, N, h, lenk=1 - .3 * frizz)
        mid = (np.abs(P[:, 0] - part) < .035) & (P[:, 1] > .35) & (rng.random(cnt) < .7)
        if mid.any(): G[mid] = over(P[mid], N[mid], h)
        G, tint = style(G, P, h, amp, K, cnt)
        H.add(G, w, tl, root=.4, taper=.6, twist=.4 + .6 * frizz, bend=.12, along=(.05, 1), fade=.8, flag=fl, tint=tint, prio=pr, loose=1 if not frizz else 2)
    # body over the crown: shorter lifted locks
    P, N, e = S.roots(130, rng, inset=.004, where=lambda P: P[:, 1] > .35)
    G = guides(P, N, 1.05 if not frizz else 1.3, lenk=.35)
    mid = rng.random(len(P)) < .5; G[mid] = over(P[mid], N[mid], 1.05)
    G = resample(G[:, :12], 16)
    G, tint = style(G, P, 1., .008, 10, len(P))
    H.add(G, .024, ['lock', 'lock2', 'lock3', 'short3'] if not frizz else ['frizz', 'curl'], root=.4, taper=.5, along=(.1, .7), fade=.85, tint=tint, prio=1.5)
    # locks that frame the face, falling forward of the ears
    if not frizz:
        P, N, e = S.roots(90, rng, inset=-.002, depth=.02, where=lambda P: (np.abs(P[:, 0]) > .035) & (P[:, 2] > .02))
        G = guides(P, N, .55, lenk=.75, front=.85)
        G, tint = style(G, P, .6, .012, 12, len(P))
        H.add(G, .02, ['lock3', 'lock4', 'lock2', 'wisp'], root=.5, taper=.5, along=(.1, 1), fade=.7, flag=LOOSE, tint=tint, prio=1)
    # a soft hairline
    P, N, e = S.roots(300, rng, inset=-.008, depth=.016, where=lambda P: P[:, 2] > -.01)
    G = grow(S, P, N, lambda Q, N, s: norm(V3(np.tanh((Q[:, 0] - part) / .03) * .8, .5, -.8)), rng.uniform(.04, .07, len(P)), 6, rng, lambda s, Q: .012 * s, grav=0, lift=.25, jit=.2, hug=.5)
    H.add(G, .014, ['edge', 'edge', 'short4', 'wisp2'], root=.8, along=(.1, .5), fade=.9, cover=.85, prio=1)
    return H.done(dens=1.2)


def under_hat(S, rng, o):
    """What shows of the hair inside a helmet: a little at the brow and nothing that pokes through."""
    H = Groom(S, rng); flow = lambda P, N, s: norm(V3(np.full(P.shape[:-1], .5), -.6, .3))
    H.cap(.002, flow)
    P, N, e = S.roots(80, rng, inset=0, depth=.02, where=lambda P: P[:, 2] > .06)
    G = grow(S, P, N, flow, .025, 4, rng, lambda s, Q: .002, grav=.3, lift=.1, hug=.8)
    H.add(G, .014, ['short3', 'edge'], along=(.2, .6))
    return H.done()


STYLES = dict(tousled=tousled, big=big, hat=under_hat)


def make(spec, V, J, G, bodies, c):
    o = c['look']; S = Scalp(V, collider(G, bodies, c['graft']), o.get('recede', 0), o.get('low', 0), o.get('soft', 0))
    out = {'sets': {}}
    for k, st in spec.items():
        st = dict(st); fn = STYLES[st.pop('style')]
        keep = S.body
        if k == 'hat': S.body = None
        m = fn(S, np.random.default_rng(st.get('seed', 7)), st); S.body = keep
        pl = lambda X: G['place'](X) + G['E']
        for L in m['layers']: L['G'] = pl(L['G']); L['width'] = L['width'] * G['s']
        if m['cap']: m['cap']['V'] = pl(m['cap']['V'])
        if m['occ'] is not None and k == 'main': out['occ'] = (pl(m['occ'][0]), m['occ'][1])
        m['centre'] = pl(C0); m['spec'] = st; out['sets'][k] = m
    return out


def pack(pk, hair, origin, q16, i8, u8):
    res = {}
    for k, m in hair['sets'].items():
        st = m['spec']; layers = []; tris = 0
        for L in m['layers']:
            n, K, _ = L['G'].shape; tris += n * (K - 1) * 2
            # each lock's points as steps from the one before
            layers.append(dict(L['o'], n=n, K=K, p=pk.add(delta(q16(L['G'].reshape(-1, 3) - origin))), occ=pk.add(u8(L['occ']).ravel()),
                               w=pk.add(np.round(L['width'] / .0005).clip(0, 255).astype('u1')), tile=pk.add(L['tile'].astype('u1')), tint=pk.add(u8(L['tint'])),
                               flag=pk.add(L['flag'].astype('u1')), rank=pk.add(u8(L['rank'] / 2.5))))
        r = dict(layers=layers, centre=r4(m['centre']), solid=strands.NAMES.index('solid'), strand=strands.NAMES.index('strand'), lo=st.get('lo', .4),
                 hang=st.get('hang', .7), c=r4(lin(hexc(st['c']))), c2=r4(lin(hexc(st.get('c2', st['c'])))), par=st.get('par', [.4, 1., .6, .3]), sway=st.get('sway', 1.))
        if m['cap']:
            C = m['cap']; r['cap'] = dict(p=pk.add(delta(q16(C['V'] - origin))), nr=pk.add(planar(i8(C['N']), 'i1')), t=pk.add(planar(i8(C['T']), 'i1')),
                                          uv=pk.add(planar(u8(C['uv']), 'u1')), d=pk.add(planar(u8(C['D']), 'u1')), i=pk.add(delta(C['I'].ravel())))
        res[k] = r
        print('  hair', k, sum(len(L['G']) for L in m['layers']), 'locks', tris, 'tris')
    return res
