"""Tree skeletons grown by space colonisation, dressed with branchlet sprays.

A trunk and a few scaffold limbs are laid down first. The rest of the crown then grows toward attraction
points scattered through an irregular, lobed envelope, which gives forking limbs, gaps and an uneven outline.
Radii follow the pipe model.
"""
import math
import numpy as np
from scipy.spatial import cKDTree
from scipy import ndimage
from .meshkit import Builder, nrm, perp, rot, rand_unit, tube, frames, grid_idx
from .common import smooth
from . import noise as NZ

UP = np.array([0, 1.0, 0])


class Skeleton:
    def __init__(self):
        self.P, self.par, self.limb = [], [], []

    def add(self, p, par, limb=-1):
        self.P.append(np.asarray(p, float)); self.par.append(par); self.limb.append(limb); return len(self.P) - 1

    def chain(self, par, pts, limb=-1):
        for p in pts: par = self.add(p, par, limb)
        return par

    def freeze(self):
        self.P = np.array(self.P); self.par = np.array(self.par); self.limb = np.array(self.limb)
        n = len(self.P); self.kids = [[] for _ in range(n)]
        for i, p in enumerate(self.par):
            if p >= 0: self.kids[p].append(i)
        self.dist = np.zeros(n)
        for i in range(n):
            if self.par[i] >= 0: self.dist[i] = self.dist[self.par[i]] + np.linalg.norm(self.P[i] - self.P[self.par[i]])
        return self

    def pipe(self, tip, expo=2.4, base=None):
        n = len(self.P); acc = np.zeros(n); self.tips = np.zeros(n); self.reach = np.zeros(n)
        for i in range(n - 1, -1, -1):
            if not self.kids[i]: acc[i] = tip ** expo; self.tips[i] = 1
            p = self.par[i]
            if p >= 0:
                acc[p] += acc[i]; self.tips[p] += self.tips[i]
                self.reach[p] = max(self.reach[p], self.reach[i] + self.dist[i] - self.dist[p])
        # pipe model normalised so the root has radius `base`
        f = self.tips / self.tips.max()
        R = tip + (base or 0.3) * f ** (1 / expo)
        self.R = R
        return R

    def smooth(self, it=3, k=0.5):
        for _ in range(it):
            Q = self.P.copy()
            for i in range(len(Q)):
                p = self.par[i]
                if p < 0 or not self.kids[i]: continue
                c = max(self.kids[i], key=lambda j: self.R[j])
                Q[i] = self.P[i] * (1 - k) + (self.P[p] + self.P[c]) * 0.5 * k
            self.P = Q

    def axes(self):
        """Splits the tree into axes, each following the thickest child. -> [(nodes, parent axis, level)]"""
        out = []
        stack = [([i], -1, 0) for i in range(len(self.P)) if self.par[i] < 0]
        self.axis = np.zeros(len(self.P), int)
        while stack:
            nodes, pa, lvl = stack.pop(0)
            ai = len(out); i = nodes[-1]
            while self.kids[i]:
                ks = sorted(self.kids[i], key=lambda j: -self.R[j])
                for j in ks[1:]: stack.append(([i, j], ai, lvl + 1))
                i = ks[0]; nodes.append(i)
            for j in nodes[(1 if pa >= 0 else 0):]: self.axis[j] = ai
            out.append((nodes, pa, lvl))
        return out


def colonise(sk, A, step, influence, kill, r, up=0.1, keep=0.5, wob=0.1, active=None, iters=400, out=0.0, center=None, droop=0.0, maxn=6000):
    """Grows skeleton nodes toward attraction points A."""
    P = list(sk.P); par = list(sk.par); limb = list(sk.limb)
    D = [nrm(P[i] - P[par[i]]) if par[i] >= 0 else UP for i in range(len(P))]
    act = np.ones(len(P), bool) if active is None else np.asarray(active, bool)
    idx = np.nonzero(act)[0]
    best = np.full(len(A), np.inf); who = np.full(len(A), -1)
    d, j = cKDTree(np.array(P)[idx]).query(A); best = d; who = idx[j]
    alive = best > kill
    drift = {}
    for it in range(iters):
        sel = np.nonzero(alive & (best < influence))[0]
        if not len(sel) or len(P) > maxn: break
        Pa = np.array(P)
        v = nrm(A[sel] - Pa[who[sel]])
        acc = {}
        for w, vv in zip(who[sel], v): acc[w] = acc.get(w, 0) + vv
        new = []
        for w, vv in acc.items():
            g = nrm(vv)
            dr = drift.get(w, np.zeros(3)) * 0.7 + r.normal(size=3) * wob
            f = g + D[w] * keep + UP * up + dr
            if out and center is not None: f = f + nrm((P[w] - center) * [1, 0, 1] + 1e-6) * out
            if droop: f = f - UP * droop * min(1.0, np.hypot(P[w][0], P[w][2]) / 6)
            f = nrm(f); q = P[w] + f * step
            if any(np.linalg.norm(q - P[c]) < step * 0.4 for c in sk_kids(par, w, len(P))): continue
            P.append(q); par.append(w); limb.append(limb[w]); D.append(f); drift[len(P) - 1] = dr; new.append(len(P) - 1)
        if not new: break
        Q = np.array([P[i] for i in new]); al = np.nonzero(alive)[0]
        d, j = cKDTree(Q).query(A[al])
        upd = d < best[al]; a2 = al[upd]; best[a2] = d[upd]; who[a2] = np.array(new)[j[upd]]
        alive[al[d < kill]] = False
    sk.P, sk.par, sk.limb = P, par, limb


_K = {}
def sk_kids(par, w, n):
    st = _K.get(id(par))
    if st is None or st[0] is not par: _K.clear(); st = _K[id(par)] = (par, {}, [0])
    _, kids, m = st
    for i in range(m[0], n): kids.setdefault(par[i], []).append(i)
    m[0] = n
    return kids.get(w, ())


def envelope(q, shape):
    """Normalised radius limit of a crown profile at height u in 0..1."""
    u = np.clip(q, 0, 1)
    if shape == 'cone': return (1 - u) ** 0.8 * np.minimum(1, 0.55 + u * 4)
    if shape == 'ovoid': return np.sin(np.pi * (0.12 + 0.88 * u) ** 0.8) ** 0.7
    if shape == 'dome': return np.sqrt(np.clip(1 - u ** 2.2, 0, 1)) * (0.8 + 0.2 * np.minimum(1, u * 5))
    if shape == 'vase': return np.sin(np.pi * (0.2 + 0.8 * u) ** 1.3) ** 0.6
    if shape == 'column': return np.sqrt(np.clip(1 - np.abs(2 * u - 1) ** 3, 0, 1))
    return np.sqrt(np.clip(1 - (2 * u - 1) ** 2, 0, 1)) * 0.9 + 0.1 * (1 - u)


def attractors(s, r, H, W, y0, seed):
    """Points filling a lobed crown, denser toward the shell."""
    n = s.get('points', 2500); shape = s.get('shape', 'round'); Hc = H - y0
    C = np.array([0, y0 + Hc * 0.5, 0]); lean = np.array(s.get('_lean', (0, 0, 0)))
    # lobes
    K = s.get('lobes', 9); lobes = []
    az = r.uniform(0, 6.28)
    for i in range(K):
        u = (i + r.uniform(0.1, 0.9)) / K; u = 0.08 + 0.84 * u
        az += 2.4 + r.normal() * 0.5
        e = float(envelope(u, shape)); rr = e * W * r.uniform(*s.get('lobe_at', (0.55, 0.8)))
        c = np.array([math.cos(az) * rr, y0 + u * Hc, math.sin(az) * rr]) + lean * u
        rad = W * s.get('lobe', 0.42) * r.uniform(0.7, 1.3) * (0.6 + 0.4 * e)
        lobes.append((c, rad))
    lobes.append((np.array([0, y0 + Hc * 0.86, 0]) + lean, W * s.get('lobe', 0.42) * 0.8))
    flat = s.get('flat', 0.8)
    pts = []; tries = 0
    fill = s.get('fill', 0.4)
    asym = r.normal(size=2) * s.get('asym', 0.12)
    while len(pts) < n and tries < 40:
        tries += 1; m = 4000
        if r.random() < 1:
            li = r.integers(0, len(lobes), m); d = rand_unit(r, m) * r.random((m, 1)) ** (1 / 3)
            L = np.array([lobes[i][0] for i in li]); R = np.array([lobes[i][1] for i in li])[:, None]
            A = L + d * R * [1, flat, 1]
            # plus a looser fill of the whole envelope
            k = int(m * fill)
            u = r.random(k); a = r.uniform(0, 6.283, k); e = envelope(u, shape)
            rr = e * W * r.uniform(s.get('shell', 0.5), 1.0, k)
            A[:k] = np.stack([np.cos(a) * rr, y0 + u * Hc, np.sin(a) * rr], 1) + lean * u[:, None]
        u = (A[:, 1] - y0) / Hc
        q = A - lean * np.clip(u, 0, 1)[:, None]
        rad = np.hypot(q[:, 0], q[:, 2]); ang = np.arctan2(q[:, 2], q[:, 0])
        lim = envelope(u, shape) * W * (1.12 + asym[0] * np.cos(ang) + asym[1] * np.sin(ang))
        nz = NZ.fbm_pts(A / (W * 0.6) + seed, seed, 3)
        ok = (u > -0.05) & (u < 1.05) & (rad < lim * (1 + nz * 0.5) + W * 0.05)
        # gaps between masses
        gap = NZ.fbm_pts(A / (W * s.get('gap_s', 0.45)) + 17.0, seed + 5, 2)
        ok &= gap > s.get('gaps', -0.25)
        pts += list(A[ok])
    return np.array(pts[:n]), lobes, C


def path_to(r, a, b, d0, step, bend=0.35, wob=0.05, lift=0.0):
    L = np.linalg.norm(b - a); n = max(2, int(L / step))
    c1 = a + nrm(d0) * L * bend; c2 = b - nrm(b - a) * L * 0.3 + UP * L * lift
    t = np.linspace(0, 1, n + 1)[1:, None]
    P = (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * b
    k = np.cumsum(r.normal(size=(n, 3)), 0); k -= t * k[-1]
    return P + k * wob * L / math.sqrt(n)


def grow_broadleaf(s, seed):
    r = np.random.default_rng(seed)
    H = s['h'] * r.uniform(0.92, 1.08); W = H * s.get('w', 0.4) * r.uniform(0.92, 1.1)
    y0 = H * s.get('bole', 0.25)
    step = s.get('step', H / 45)
    lean = np.array([r.normal(), 0, r.normal()]) * s.get('lean', 0.04) * H
    s = {**s, '_lean': lean}
    A, lobes, C = attractors(s, r, H, W, y0, seed % 1000)
    sk = Skeleton(); g = s.get('gnarl', 1.0)
    stems = s.get('stems', 1); tops = []
    lead = s.get('leader', 0.75)
    for i in range(stems):
        a = i / stems * 6.283 + r.uniform(0, 1)
        off = np.array([math.cos(a), 0, math.sin(a)]) * (W * 0.35 if stems > 1 else 0)
        root = sk.add(off * 0.08 - UP * min(0.4, H * 0.05), -1, i if stems > 1 else -1)
        top = lean * lead + off + UP * H * lead * (r.uniform(0.85, 1.05) if stems > 1 else 1)
        mid = sk.P[root] + (top - sk.P[root]) * 0.4 + r.normal(size=3) * [1, 0, 1] * H * 0.035 * g
        p1 = path_to(r, sk.P[root], mid, UP + off * 0.05, step, 0.4, 0.02 * g)
        e = sk.chain(root, p1, sk.limb[root])
        p2 = path_to(r, mid, top, p1[-1] - p1[-2], step, 0.4, 0.03 * g)
        tops.append((root, sk.chain(e, p2, sk.limb[root])))
    ntrunk = len(sk.P)
    fork = H * s.get('fork', s.get('bole', 0.25) * 0.9)
    active = [p[1] > fork for p in sk.P]
    # scaffold limbs toward the lower and outer lobes
    nsc = s.get('scaffold', 6)
    order = sorted(range(len(lobes) - 1), key=lambda i: lobes[i][0][1])
    chosen = [order[int((i + 0.5) * len(order) * 0.85 / nsc)] for i in range(min(nsc, len(order)))]
    trunk_nodes = [i for i in range(ntrunk) if sk.P[i][1] > fork]
    for li, i in enumerate(chosen):
        c, rad = lobes[i]
        dist = math.hypot(c[0], c[2])
        top = H * lead * 0.92
        ya = fork + (top - fork) * ((li + r.uniform(0.0, 0.8)) / nsc) * s.get('zone', 0.8)
        ya = max(fork, min(ya, c[1] - dist * s.get('rise', 0.7)))
        cand = [j for j in trunk_nodes if stems == 1 or sk.limb[j] == min(range(stems), key=lambda t: np.linalg.norm(sk.P[tops[t][1]] - c))] or trunk_nodes
        j = min(cand, key=lambda j: abs(sk.P[j][1] - ya))
        p = sk.P[j]; end = p + (c - p) * s.get('scaf_len', 0.7)
        hd = nrm((c - p) * [1, 0, 1] + 1e-6)
        d0 = nrm(hd * s.get('out', 1.0) + UP * s.get('lift', 0.7))
        pts = path_to(r, p, end, d0, step, 0.4, 0.05 * g, s.get('arch', 0.05))
        sk.chain(j, pts, li); active += [True] * len(pts)
    colonise(sk, A, step, s.get('infl', 9) * step, s.get('kill', 2.2) * step, r, up=s.get('up', 0.12), keep=s.get('keep', 0.6), wob=s.get('wob', 0.12) * g,
             active=active, droop=s.get('droop', 0.0), maxn=s.get('maxn', 5000))
    sk.freeze()
    # drop bare trunk above the last fork
    sk.pipe(0.006 * max(0.5, H / 15), s.get('expo', 2.1), H * s.get('girth', 0.022) * (0.6 if stems > 1 else 1))
    sk.R = sk.R * (1 + 0.18 * np.exp(-np.maximum(sk.P[:, 1], 0) / (H * 0.12)))
    sk.smooth(s.get('smooth', 4), 0.5)
    return sk, dict(H=H, W=W, C=C, y0=y0, lobes=lobes, step=step, s=s)


# ------------------------------------------------------------------ canopy volume
class Canopy:
    """Leaf density on a grid: sky visibility and the direction light arrives from."""

    def __init__(self, C, area, n=40, k=1.0):
        lo, hi = C.min(0), C.max(0); self.cell = float((hi - lo).max()) / n
        self.lo = lo - self.cell * 4; self.dims = np.ceil((hi - self.lo) / self.cell).astype(int) + 4
        ij = ((C - self.lo) / self.cell).astype(int)
        G = np.bincount(np.ravel_multi_index(ij.T, self.dims), area, int(np.prod(self.dims))).reshape(self.dims) / self.cell ** 2
        self.G = ndimage.gaussian_filter(G, 0.7)
        grid = np.indices(G.shape).reshape(3, -1).astype(np.float32)
        i = np.arange(20) + 0.5; y = 1 - 1.35 * i / 20; rr = np.sqrt(1 - y * y); a = i * 2.39996
        D = np.stack([np.cos(a) * rr, y, np.sin(a) * rr], 1)
        v = np.zeros(grid.shape[1]); o = np.zeros((grid.shape[1], 3)); ws = 0
        for d in D:
            acc = np.zeros(grid.shape[1])
            for st in range(1, n):
                q = np.rint(grid + d[:, None] * st * 1.4).astype(int)
                ok = np.all((q >= 0) & (q < self.dims[:, None]), 0)
                if not ok.any(): break
                acc[ok] += self.G[q[0, ok], q[1, ok], q[2, ok]] * 1.4
            t = np.exp(-acc * k); w = 0.35 + 0.65 * max(d[1], 0)
            v += t * w; ws += w; o += (t * w)[:, None] * d
        self.vis = ndimage.gaussian_filter((v / ws).reshape(G.shape), 0.7)
        o = o.reshape(G.shape + (3,))
        self.out = [ndimage.gaussian_filter(o[..., c], 1.2) for c in range(3)]
        self.wide = [ndimage.gaussian_filter(o[..., c], 3.5) for c in range(3)]

    def at(self, F, P): return ndimage.map_coordinates(F, ((np.asarray(P) - self.lo) / self.cell - 0.5).T, order=1, mode='nearest')
    def ao(self, P): return self.at(self.vis, P)
    def dir(self, P, wide=False): return np.stack([self.at(f, P) for f in (self.wide if wide else self.out)], 1)


# ------------------------------------------------------------------ cards
def quads(O, D, F, L, rects, flip, segs=1, bend=0.0, aspect=1.0):
    """Many spray cards at once. O origin, D growth direction, F facing, L length. -> pos, nrm, uv, idx, t"""
    n = len(O); D = nrm(D)
    S = np.cross(D, F); bad = np.linalg.norm(S, axis=1) < 1e-3; S[bad] = np.cross(D[bad], [0.3, 0.1, 0.9]); S = nrm(S)
    N = np.cross(S, D)
    ts = np.linspace(0, 1, segs + 1); ss = np.array([-1.0, 1.0])
    T, Sd = np.meshgrid(ts, ss, indexing='ij'); T = T.ravel(); Sd = Sd.ravel()
    b = np.broadcast_to(bend, (n,))[:, None]
    along = T[None] * L[:, None]; across = Sd[None] * (L * aspect / 2)[:, None]; off = -b * (T ** 2)[None] * L[:, None]
    P = O[:, None] + D[:, None] * along[..., None] + S[:, None] * across[..., None] + N[:, None] * off[..., None]
    u = Sd[None] * 0.5 + 0.5; u = np.where(flip[:, None], 1 - u, u)
    uv = np.stack([rects[:, :1] + u * (rects[:, 2:3] - rects[:, :1]), rects[:, 3:] + T[None] * (rects[:, 1:2] - rects[:, 3:])], -1)
    k = len(T); base = grid_idx(segs + 1, 2)[:, [0, 2, 1]]
    I = (base[None] + (np.arange(n) * k)[:, None, None]).reshape(-1, 3)
    return P.reshape(-1, 3), np.repeat(N, k, 0), uv.reshape(-1, 2), I, np.tile(T, n)


def group(X, k, seed=0, it=8):
    r = np.random.default_rng(seed); k = max(1, min(k, len(X)))
    C = X[r.choice(len(X), k, replace=False)].copy()
    for _ in range(it):
        _, l = cKDTree(C).query(X); cnt = np.bincount(l, minlength=k)
        for i in range(3): C[:, i] = np.where(cnt > 0, np.bincount(l, X[:, i], k) / np.maximum(cnt, 1), C[:, i])
    return C, l


# ------------------------------------------------------------------ dressing
def dress(sk, info, seed):
    """Places sprays along the outer twigs. -> dict of arrays."""
    s = info['s']; r = np.random.default_rng(seed + 11); H = info['H']
    size = s.get('leaf', 1.0); zone = s.get('zone_m', size * 2.6)
    nodes = np.nonzero((sk.reach < zone) & (sk.par >= 0) & (sk.P[:, 1] > info['y0'] - size))[0]
    want = s.get('cards', 4000)
    # weight toward tips
    w = (1.2 - sk.reach[nodes] / zone) + np.array([1.0 if not sk.kids[i] else 0 for i in nodes])
    pick = r.choice(nodes, want, p=w / w.sum())
    par = sk.par[pick]; T = nrm(sk.P[pick] - sk.P[par])
    u = r.random((want, 1)); O = sk.P[par] * (1 - u) + sk.P[pick] * u
    ext = np.array([info['W'], (H - info['y0']) / 2, info['W']])
    out = nrm((O - info['C']) / ext)
    J = rand_unit(r, want)
    D = nrm(T * s.get('follow', 0.8) + out * 0.5 + J * s.get('jit', 0.6) + UP * s.get('leaf_up', 0.1))
    if s.get('hang'): D = nrm(D * [1, 0.5, 1] - UP * s['hang'] * r.uniform(0.5, 1.3, (want, 1)))
    L = size * r.uniform(0.7, 1.3, want)
    # some sprays stand proud of the twig so the outline is ragged
    O = O - D * (L * r.uniform(0.0, 0.45, want))[:, None] + rand_unit(r, want) * (size * s.get('scatter', 0.25)) * r.random((want, 1))
    F = nrm(out * 0.6 + UP * s.get('face_up', 0.6) + rand_unit(r, want) * s.get('face_rand', 0.9))
    return dict(O=O, D=D, F=F, L=L, node=pick)


def wood_mesh(sk, axes, info, budget, r, wind, bark=1.5, lod=0):
    """Tubes for the thickest axes that fit the triangle budget."""
    s = info['s']; B = Builder(); used = 0; H = info['H']
    order = sorted(range(len(axes)), key=lambda a: (axes[a][2] > 0, -sk.R[axes[a][0][min(1, len(axes[a][0]) - 1)]]))
    q = [1.0, 0.6, 0.4][lod]
    for a in order:
        nodes, pa, lvl = axes[a]
        if len(nodes) < 2: continue
        r0 = sk.R[nodes[1]] if pa >= 0 else sk.R[nodes[0]]
        if lvl > 0 and (used > budget or r0 < 0.008 * H / 15): continue
        if lvl == 0 and used > budget * 1.5: continue
        P = sk.P[nodes].copy(); R = sk.R[nodes].copy()
        if pa >= 0: R[0] = R[1] * 1.15
        R[-1] = max(R[-1] * 0.5, 0.003)
        # resample: spacing grows with radius
        seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        if seg[-1] < 1e-3: continue
        keep = [0]; acc = 0
        for i in range(1, len(P) - 1):
            gap = np.clip(R[i] * 5, 0.25 * H / 15, 1.6 * H / 15) / q
            if seg[i] - seg[keep[-1]] >= gap: keep.append(i)
        keep.append(len(P) - 1)
        if lvl > 0 and len(keep) > 3 and lod: pass
        # stop thin tails that hide in foliage
        Pk, Rk = P[keep], R[keep]
        sides = int(np.clip(round(3 + r0 / (H / 15) * 45 * q), 3, [14, 8, 5][lod]))
        if lvl == 0: sides = max(sides, [10, 6, 4][lod] if r0 > 0.06 else [4, 3, 3][lod])
        lobes = None
        if lvl == 0 and r0 > 0.08:
            if lod < 2:
                extra = np.array([0.55, 0.75, 1.1, 1.6]) * max(0.6, r0 / 0.35)
                extra = extra[extra < seg[-1] * 0.5]
                ss = np.unique(np.r_[seg[keep], extra]); ss = ss[np.r_[True, np.diff(ss) > 0.08]]
                Pk = np.stack([np.interp(ss, seg, P[:, c]) for c in range(3)], 1); Rk = np.interp(ss, seg, R); keep_s = ss
            else: keep_s = seg[keep]
            fl = s.get('flare', 0.5); ph = r.uniform(0, 6); nl = r.integers(4, 6); yy = Pk[:, 1].copy()
            def lobes(an, t, fl=fl, ph=ph, nl=nl, yy=yy, r0=r0):
                k = np.exp(-np.maximum(yy, -0.3) / (r0 * 1.8))[:, None]
                return 1 + fl * k * (0.55 + 0.6 * (0.5 + 0.5 * np.sin(an[None] * nl + ph + 0.6 * np.sin(an[None] * 2))) ** 2) + 0.05 * np.sin(an[None] * 3 + yy[:, None] * 0.9 + ph)
        else: keep_s = seg[keep]
        if s.get('small') and len(Pk) > 4 and lobes is None:
            sel = np.unique(np.linspace(0, len(Pk) - 1, [6, 3, 2][lod]).astype(int)); Pk, Rk, keep_s = Pk[sel], Rk[sel], keep_s[sel]
        if lvl > 0 and len(Pk) > 2:   # taper smoothly
            Rk = np.minimum.accumulate(Rk)
        pos, n, uv, idx, t = tube(Pk, Rk, sides, bark, lobes, v0=r.random())
        ni = np.array(nodes)[np.clip(np.searchsorted(seg, keep_s), 0, len(nodes) - 1)]
        W = np.repeat(wind[ni], sides + 1, 0)
        B.add(pos, idx, n, uv, wind=W); used += len(idx)
    return B.arrays()


def wind_of(sk, axes, info, r):
    H = info['H']; n = len(sk.P); W = np.zeros((n, 4))
    W[:, 0] = np.clip(sk.P[:, 1] / H, 0, 1) ** 1.5
    start = np.zeros(n)
    for nodes, pa, lvl in axes:
        if lvl == 0: W[nodes, 2] = r.random() * 0.2; continue
        ph = r.random() if lvl == 1 else (W[nodes[0], 2] + r.normal() * 0.05) % 1
        for j in nodes[1:]:
            start[j] = sk.dist[nodes[0]] if lvl == 1 else start[nodes[0]]
            W[j, 1] = np.clip((sk.dist[j] - start[j]) / (info['W'] * 1.1), 0, 1); W[j, 2] = ph
    return W


def leaf_mesh(cards, can, info, cells, r, segs=1, bend=0.0, wind=None):
    s = info['s']; n = len(cards['O'])
    rects = np.array([c['rect'] for c in cells])[r.integers(0, len(cells), n)]
    P, N, uv, I, t = quads(cards['O'], cards['D'], cards['F'], cards['L'], rects, r.random(n) < 0.5, segs, bend * r.uniform(0.3, 1.5, n) if bend else 0.0, cells[0].get('aspect', 1.0))
    k = len(P) // n
    ext = np.array([info['W'], max(1e-3, (info['H'] - info['y0']) / 2), info['W']])
    if s.get('conifer'): g = nrm(np.stack([P[:, 0], np.full(len(P), info['W'] * 0.5), P[:, 2]], 1))
    else: g = nrm((P - info['C']) / ext)
    loc = nrm(can.dir(P) + 1e-6); wide = nrm(can.dir(P, True) + 1e-6)
    cen = np.repeat(cards['O'] + cards['D'] * cards['L'][:, None] * 0.5, k, 0)
    own = nrm(P - cen + 1e-6)
    lw = s.get('local', 0.55)
    Ns = nrm(g * 0.35 + wide * 0.45 + loc * lw + own * 0.18 + UP * 0.08)
    ao = can.ao(P)
    fl = s.get('ao0', 0.25); ao = fl + (1 - fl) * np.clip(ao * s.get('aog', 1.3), 0, 1)
    # tint varies per mass and per card
    mass = NZ.fbm_pts(cards['O'] / (info['W'] * 0.5) + 3.1, 7, 2); mass2 = NZ.fbm_pts(cards['O'] / (info['W'] * 0.4) + 9.7, 8, 2)
    var = s.get('var', 0.12)
    v = 1 - var + var * np.tanh(mass * 2.5 + r.normal(size=n) * 0.4); h = mass2 * 1.8 * s.get('hue', 0.07)
    col = np.clip(np.stack([v * (1 + h), v, v * (1 - h)], 1), 0, 1)
    W = np.repeat(wind, k, 0).copy(); W[:, 3] = t * s.get('flutter', 1.0); W[:, 1] = np.clip(W[:, 1] + t * 0.1, 0, 1)
    B = Builder(); B.add(P, I, Ns, uv, np.repeat(col, k, 0), W, ao[:, None])
    return B.arrays()


def coarsen(cards, k, seed, per=1, grow=1.0, cross=False, keep=0.0):
    """Replaces groups of sprays with fewer, larger bough cards covering the same space."""
    r = np.random.default_rng(seed)
    X = cards['O'] + cards['D'] * cards['L'][:, None] * 0.55
    if keep:   # a thinned, enlarged subset that keeps each bough's direction
        n = len(X); m = r.choice(n, max(8, int(n * keep)), replace=False); g = (1 / keep) ** 0.36 * grow
        L = cards['L'][m] * g; D = cards['D'][m]
        return dict(O=X[m] - D * (L * 0.6)[:, None], D=D, F=cards['F'][m], L=L, node=cards['node'][m], src=m)
    C, l = group(X, k, seed)
    O, D, F, L, src = [], [], [], [], []
    order = np.argsort(l); b = np.searchsorted(l[order], np.arange(len(C) + 1))
    for i in range(len(C)):
        m = order[b[i]:b[i + 1]]
        if not len(m): continue
        pts = X[m]; c = pts.mean(0)
        rad = np.sqrt(((pts - c) ** 2).sum(1).mean()) + cards['L'][m].mean() * 0.5
        d = nrm(cards['D'][m].mean(0) + 1e-6)
        size = rad * 3.0 * grow
        for j in range(per):
            dd = nrm(d + r.normal(size=3) * (0.35 if per > 1 else 0.15))
            f = nrm(cards['F'][m[r.integers(len(m))]] + r.normal(size=3) * 0.5)
            if cross and j: f = rot(F[-1], dd, 1.57)
            off = (pts[r.integers(len(m))] - c) * 0.5 if per > 1 and not cross else 0
            sz = size * (0.85 if per > 1 and not cross else 1.0)
            O.append(c + off - dd * sz * 0.55); D.append(dd); F.append(f); L.append(sz); src.append(m[0])
    src = np.array(src)
    return dict(O=np.array(O), D=np.array(D), F=np.array(F), L=np.array(L), node=cards['node'][src], src=src)


# ------------------------------------------------------------------ conifers
def grow_conifer(s, seed):
    r = np.random.default_rng(seed)
    H = s['h'] * r.uniform(0.9, 1.1); W = H * s.get('w', 0.2) * r.uniform(0.92, 1.08); y0 = H * s.get('bole', 0.08)
    sk = Skeleton(); size = s.get('leaf', 1.5)
    lean = np.array([r.normal(), 0, r.normal()]) * 0.012
    ys = np.linspace(-0.4, H, int(H / 0.25)); prev = -1; trunk = []
    for y in ys: prev = sk.add(UP * y + lean * max(y, 0), prev); trunk.append(prev)
    O, D, F, L, node, R = [], [], [], [], [], {}
    prof = s.get('profile', 'cone')
    def length(u):
        if prof == 'cone': return W * (1 - u) ** s.get('taper', 0.9) * (0.8 + 0.2 * smooth(0, 0.12, u))
        if prof == 'fir': return W * (1 - u ** 1.3) ** 0.8 * (0.55 + 0.45 * smooth(0, 0.25, u))
        return W * np.sin(np.pi * min(1, 0.2 + u * 0.85)) ** 0.7 * (1 - 0.4 * u)
    y = y0; side_bias = r.uniform(0, 6.28); bi = 0
    while y < H * 0.975:
        u = (y - y0) / (H - y0); n = r.integers(*s.get('per_whorl', (4, 7))); az = r.uniform(0, 6.28)
        wl = r.uniform(0.75, 1.15)
        for i in range(n):
            if r.random() < s.get('gaps', 0.06) * (1.5 - u): continue
            a = az + i / n * 6.283 + r.normal() * 0.3; hz = np.array([math.cos(a), 0, math.sin(a)])
            ti = trunk[min(len(trunk) - 2, int((y + 0.4 + r.normal() * 0.06) / (H + 0.4) * (len(ys) - 1)))]
            l = (length(u) * wl * r.uniform(0.78, 1.12) * (1 + 0.12 * math.cos(a - side_bias))) + 0.2
            el = math.radians(s.get('angle0', -12) + (s.get('angle1', 35) - s.get('angle0', -12)) * u ** 1.2 + r.normal() * 7)
            m = max(3, int(l / 0.35)); t = np.linspace(0, 1, m + 1)[1:]
            sag = s.get('sag', 0.18) * (1 - u * 0.8)
            rise = np.sin(el) * t * l - sag * l * np.sin(t * np.pi * 0.85) + s.get('tipup', 0.12) * l * t ** 3
            side = np.array([-hz[2], 0, hz[0]]) * r.normal() * 0.08
            p0 = sk.P[ti]; pts = p0 + (hz * math.cos(el) + side * t[:, None]) * (t * l)[:, None] + UP * rise[:, None]
            first = len(sk.P); sk.chain(ti, pts, bi); bi += 1
            for j in range(m): R[first + j] = (0.01 + l * 0.014) * (1 - t[j] * 0.85)
            full = np.vstack([p0, pts]); ids = [ti] + list(range(first, first + m))
            def at(f):
                x = np.clip(f, 0, 1) * m; j = min(int(x), m - 1); return full[j] + (full[j + 1] - full[j]) * (x - j), nrm(full[j + 1] - full[j]), ids[j + 1]
            cs = float(np.clip(l * 0.8, size * 0.55, size * 1.25))
            # terminal bough
            f0 = max(0.0, 1 - cs / l * 0.95); q, tg, ni = at(f0)
            def put(q, d, sz, ni, roll=0.0):
                face = nrm(UP + hz * 0.35 + r.normal(size=3) * 0.25); face = rot(face, nrm(d), roll + r.normal() * s.get('roll', 0.4))
                O.append(q); D.append(nrm(d)); F.append(face); L.append(sz); node.append(ni)
            put(q, tg + UP * 0.05, min(cs * 1.1, l * 1.25 + 0.2), ni)
            if l > size * 0.7: put(q, tg, cs, ni, 1.3 * r.choice([-1, 1]))
            k = int(l / (cs * s.get('spacing', 0.32)))
            for j in range(k):
                f = 0.12 + 0.75 * (j + r.random()) / max(k, 1); q, tg, ni = at(f)
                sg = 1 if j % 2 else -1
                d = rot(tg, UP, sg * r.uniform(0.5, 1.0)) - UP * s.get('hang', 0.25) * r.uniform(0.3, 1.5)
                put(q, d, cs * r.uniform(0.7, 1.0) * (1 - 0.3 * f), ni, sg * 0.3)
        y += s.get('whorl', 0.5) * r.uniform(0.75, 1.3) * (1 - 0.35 * u)
    for i in range(6):
        a = i * 1.047; ti = trunk[int(len(trunk) * 0.95)]
        O.append(sk.P[ti] - UP * size * 0.3); D.append(nrm(UP + [math.cos(a) * 0.3, 0, math.sin(a) * 0.3])); F.append(np.array([math.cos(a), 0.2, math.sin(a)])); L.append(size * 0.75); node.append(ti)
    for i in range(int(s.get('stubs', 14) * min(1.5, y0 / 3))):   # dead stubs below the crown
        ti = trunk[int((r.uniform(1.0, max(1.2, y0)) + 0.4) / (H + 0.4) * (len(ys) - 1))]
        a = r.uniform(0, 6.28); d = nrm([math.cos(a), r.uniform(-0.5, 0.0), math.sin(a)]); l = r.uniform(0.3, 1.3)
        first = len(sk.P); sk.chain(ti, [sk.P[ti] + d * l * f + r.normal(size=3) * 0.03 for f in (0.5, 1.0)], bi); bi += 1
        R[first] = 0.02; R[first + 1] = 0.008
    sk.freeze(); sk.pipe(0.01, 2.0, 0.3)
    R0 = H * s.get('girth', 0.016)
    sk.R = np.array([R.get(i, 0.01) for i in range(len(sk.P))])
    sk.R[trunk] = R0 * (1 - np.clip(ys / H, 0, 1)) ** 0.85 + 0.008
    info = dict(H=H, W=W, C=np.array([0, (H + y0) / 2, 0]), y0=y0, s={**s, 'conifer': True})
    return sk, info, dict(O=np.array(O), D=np.array(D), F=np.array(F), L=np.array(L), node=np.array(node))


# ------------------------------------------------------------------ shrubs
def grow_shrub(s, seed):
    """A mound of sprays rising from a root crown, gathered into a few uneven masses."""
    r = np.random.default_rng(seed)
    H = s['h'] * r.uniform(0.85, 1.15); W = H * s.get('w', 0.8) * r.uniform(0.9, 1.15); size = s.get('leaf', H * 0.45)
    n = s.get('cards', 200); K = s.get('lobes', 6)
    C = np.array([0, H * 0.25, 0]); lobes = [(np.array([0, H * 0.55, 0]), W * 0.6)]
    for i in range(K - 1):
        a = i / (K - 1) * 6.283 + r.uniform(-0.4, 0.4); d = W * r.uniform(0.4, 0.62)
        lobes.append((np.array([math.cos(a) * d, H * r.uniform(0.25, 0.5), math.sin(a) * d]), W * r.uniform(0.35, 0.6)))
    li = r.integers(0, K, n); Lc = np.array([l[0] for l in lobes])[li]; Lr = np.array([l[1] for l in lobes])[li][:, None]
    d = rand_unit(r, n); d[:, 1] = d[:, 1] * 0.9 + 0.15; d = nrm(d + (Lc - C) / W * 0.6)
    tip = Lc + d * Lr * [1, 0.9, 1] * r.uniform(0.55, 1.15, (n, 1))
    tip[:, 1] = np.clip(tip[:, 1], H * 0.12, H * 1.05)
    root = Lc * [0.35, 0, 0.35]
    D = nrm(nrm(tip - root) * 0.8 + d * 0.5 + rand_unit(r, n) * 0.35 + UP * s.get('leaf_up', 0.15))
    L = size * r.uniform(0.75, 1.25, n)
    O = tip - D * L[:, None]; O[:, 1] = np.maximum(O[:, 1], -0.02)
    F = nrm(d * [1, 0.7, 1] + rand_unit(r, n) * 0.7)
    wind = np.stack([np.clip(tip[:, 1] / H, 0, 1) ** 1.5, np.full(n, 0.4), (li / K + r.normal(size=n) * 0.03) % 1, np.zeros(n)], 1)
    info = dict(H=H, W=W, C=C, y0=0.0, s={'ao0': 0.3, **s})
    return info, dict(O=O, D=D, F=F, L=L, node=np.arange(n)), wind


# ------------------------------------------------------------------ assembly
def build_parts(s, seed, cells, big, bare=False):
    """-> ([(wood, leaf)] per LOD, info)"""
    r = np.random.default_rng(seed + 5)
    sk = None
    if s.get('kind') == 'shrub': info, cards, wind = grow_shrub(s, seed)
    else:
        if s.get('kind') == 'conifer': sk, info, cards = grow_conifer(s, seed)
        else: sk, info = grow_broadleaf(s, seed); cards = dress(sk, info, seed)
        axes = sk.axes(); wind = wind_of(sk, axes, info, r)
    cover = np.mean([c['cover'] for c in cells])
    X = cards['O'] + cards['D'] * cards['L'][:, None] * 0.55
    can = Canopy(X, cards['L'] ** 2 * cover, 40, s.get('aok', 1.0))
    n = len(X); out = []
    wb = s.get('wood', (3500, 600, 100)) if sk is not None else (0, 0, 0); lb = s.get('lods', (0.09, 0.022))
    for lod in range(s.get('nlod', 3)):
        wood = wood_mesh(sk, axes, info, wb[lod], r, wind, s.get('bark_scale', 1.6), lod) if wb[lod] else None
        if wood is not None:
            ao = can.ao(wood['pos']); g = 0.6 + 0.4 * smooth(-0.2, min(1.5, info['H'] * 0.2), wood['pos'][:, 1])
            wood['ao'] = ((0.35 + 0.65 * np.clip(ao * 1.2, 0, 1)) * g)[:, None] if not bare else (g * 0.95)[:, None]
        leaf = None
        if not bare:
            if lod == 0: c, cl, segs = cards, cells, s.get('segs', 1)
            elif s.get('kind') == 'conifer': c, cl, segs = coarsen(cards, 0, seed + lod, grow=(1.0, 1.25)[lod - 1], keep=(0.32, 0.13)[lod - 1]), (cells if lod == 1 else big), 1
            elif lod == 1: c, cl, segs = coarsen(cards, int(n * lb[0]), seed, 2, s.get('grow1', 1.0)), big, 1
            else: c, cl, segs = coarsen(cards, max(6, int(n * lb[1])), seed + 1, 2, s.get('grow2', 1.05), cross=True), big, 1
            leaf = leaf_mesh(c, can, info, cl, r, segs, s.get('bend', 0.15) if segs > 1 else 0.0, wind[c['node']])
            if info['H'] < 6: leaf['ao'] = leaf['ao'] * (0.6 + 0.4 * smooth(0, info['H'] * 0.5, leaf['pos'][:, 1]))[:, None]
        out.append((wood, leaf))
    # bring the dressed tree to its nominal height
    ref = out[0][1] if out[0][1] is not None else out[0][0]
    top = np.percentile(ref['pos'][:, 1], 99.7); k = info['H'] / top
    for lod in out:
        for p in lod:
            if p is None: continue
            p['pos'] = p['pos'] * k
            # coarse steps keep the files small
            p['wind'] = np.round(np.clip(p['wind'], 0, 1) * 31) / 31; p['ao'] = np.round(p['ao'] * 31) / 31; p['col'] = np.round(p['col'] * 63) / 63
    info['trunk'] = float(sk.R[0]) * k if sk is not None else 0.0
    info['radius'] = float(np.percentile(np.hypot(ref['pos'][:, 0], ref['pos'][:, 2]), 97))
    return out, info


G_, U_, Y_, K_ = 'canopy_temperate', 'canopy_under', 'canopy_dry', 'canopy_coast'
SPECIES = {
    'oak': dict(kind='grown', h=16, w=0.46, girth=0.028, bole=0.22, fork=0.18, leader=0.7, gnarl=1.6, shape='dome', zone=0.6, rise=0.5, lobes=13, lobe=0.36,
                leaf=1.05, cards=6000, atlas=G_, cell='oak', bark='bark_oak', flare=0.55, scatter=0.4, jit=0.7, bark_tint=(0.8, 0.78, 0.75),
                forms=[{}, dict(w=0.36, bole=0.32, fork=0.3, h=19, leader=0.85, shape='ovoid', rise=0.9, cards=5000), dict(w=0.55, bole=0.16, fork=0.14, h=13, lean=0.07, cards=5000)]),
    'beech': dict(kind='grown', h=20, w=0.33, girth=0.022, bole=0.24, fork=0.24, leader=0.85, gnarl=0.6, shape='ovoid', up=0.3, lift=1.4, out=0.6, rise=1.3, scaffold=8, lobes=12, lobe=0.45, flat=0.65,
                  leaf=1.2, cards=5000, face_up=1.0, leaf_up=0.0, atlas=G_, cell='beech', bark='bark_smooth',
                  forms=[{}, dict(w=0.26, bole=0.38, fork=0.36, h=23, cards=4000), dict(w=0.42, bole=0.12, fork=0.12, h=16, shape='dome')]),
    'birch': dict(kind='grown', h=16, w=0.2, girth=0.011, bole=0.28, fork=0.28, leader=0.95, gnarl=0.7, shape='cone', droop=0.4, lobe=0.55, lobes=14, fill=0.5, gaps=-0.1, scaffold=12, lift=1.2, out=0.7, points=1200, rise=1.0,
                  leaf=1.0, cards=1700, hang=1.0, aok=0.7, face_up=0.2, wood=(2200, 600, 120), atlas=G_, cell='birch', bark='bark_birch', flare=0.2,
                  forms=[{}, dict(stems=2, w=0.27, leader=0.85), dict(h=12, w=0.24, cards=1400)]),
    'spruce': dict(kind='conifer2', h=19, w=0.21, bole=0.08, whorl=0.6, leaf=2.2, taper=0.95, hang=0.4, spacing=0.4, atlas=G_, cell='spruce', bark='bark_pine', aok=0.8, ao0=0.35, trans=0.5, evergreen=True, wood=(2500, 500, 80), flare=0.4,
                   forms=[{}, dict(w=0.18, bole=0.22, h=22, gaps=0.14), dict(w=0.25, bole=0.06, h=13, leaf=1.8)]),
    'pine': dict(kind='grown', h=22, w=0.25, girth=0.017, bole=0.3, fork=0.3, leader=0.97, gnarl=0.5, lean=0.015, shape='cone', lobes=18, lobe=0.5, flat=0.5, gaps=0.0, fill=0.15, rise=0.2, lift=0.3, out=1.3, points=2000, scaffold=16, zone=1.0, asym=0.2,
                 leaf=1.5, cards=2000, leaf_up=0.5, zone_m=2.0, trans=0.5, evergreen=True, atlas=G_, cell='pine', bark='bark_pine', flare=0.25, wood=(2500, 600, 120),
                 forms=[{}, dict(bole=0.2, fork=0.2, w=0.26, h=17, shape='ovoid'), dict(bole=0.42, fork=0.4, w=0.2, h=26, shape='ovoid')]),
    'hazel': dict(kind='grown', small=True, h=4.2, w=0.5, girth=0.012, bole=0.15, fork=0.2, leader=0.8, stems=5, shape='dome', lobes=9, lobe=0.45, points=900, step=0.18, scaffold=6,
                  leaf=0.75, cards=700, zone_m=1.4, atlas=U_, cell='hazel', bark='bark_smooth', wood=(300, 0, 0), lods=(0.08, 0.025), forms=[{}, dict(h=3.4, w=0.6), dict(h=5, w=0.42)]),
    'bush': dict(kind='shrub', small=True, h=1.6, w=0.85, cards=260, leaf=0.7, atlas=U_, cell='bush', lods=(0.1, 0.03)),
    'juniper': dict(kind='grown', theme='desert', h=5, w=0.55, girth=0.035, bole=0.12, fork=0.12, leader=0.75, stems=3, gnarl=2.2, shape='dome', lobes=12, lobe=0.4, points=1400, step=0.2, scaffold=8, gaps=-0.1, asym=0.25,
                    leaf=0.85, cards=1500, zone_m=1.6, trans=0.4, evergreen=True, atlas=Y_, cell='juniper', bark='bark_rough', wood=(1500, 350, 60), lods=(0.1, 0.025),
                    forms=[{}, dict(stems=1, w=0.45, h=6, shape='ovoid', bole=0.2), dict(w=0.7, h=3.8, stems=4)]),
    'pinyon': dict(kind='grown', theme='desert', h=7, w=0.36, girth=0.025, bole=0.2, fork=0.2, leader=0.92, gnarl=1.2, shape='ovoid', lobes=14, lobe=0.42, points=1400, step=0.22, scaffold=10, zone=1.0, rise=0.4,
                   leaf=0.95, cards=1500, leaf_up=0.5, zone_m=1.6, trans=0.4, evergreen=True, atlas=Y_, cell='pine', bark='bark_pine', wood=(1400, 350, 60), lods=(0.1, 0.025),
                   forms=[{}, dict(w=0.42, h=5.5, bole=0.12)]),
    'sage': dict(kind='shrub', theme='desert', small=True, h=0.9, w=0.9, cards=110, leaf=0.5, atlas=Y_, cell='sage', lods=(0.12, 0.04), trans=0.5, leaf_up=0.5),
    'scrub': dict(kind='shrub', theme='desert', small=True, h=1.2, w=0.9, cards=130, leaf=0.6, atlas=Y_, cell='scrub', lods=(0.12, 0.04), trans=0.6),
    'cypress': dict(kind='grown', theme='coast', h=12, w=0.5, girth=0.03, bole=0.25, fork=0.25, leader=0.8, gnarl=2.0, lean=0.1, shape='vase', lobes=10, lobe=0.4, flat=0.4, gaps=-0.05, fill=0.15, points=2000, step=0.3, scaffold=8, rise=0.5, asym=0.35,
                    leaf=1.3, cards=2600, zone_m=2.6, trans=0.4, evergreen=True, atlas=K_, cell='cypress', bark='bark_rough', wood=(2500, 500, 100),
                    forms=[{}, dict(w=0.4, h=14, bole=0.35), dict(w=0.6, h=9, stems=2)]),
    'gorse': dict(kind='shrub', theme='coast', small=True, h=1.3, w=1.0, cards=160, leaf=0.65, atlas=K_, cell='gorse', lods=(0.12, 0.04), trans=0.6),
}
