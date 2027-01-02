"""The dog and the ferret: sculpted from blended shapes, rigged, painted and given fur.  python build.py animals"""
import sys
import numpy as np
from geo import *

A3 = lambda *v: np.array(v, float)
QS = 1 / 30000  # metres per stored unit


# ------------------------------------------------------------------ sculpting
class Sculpt:
    def __init__(self):
        self.parts = []; self.cuts = []

    def ell(self, c, r, bone, k=0.01, R=None, tag='', both=False):
        if both:
            for s, S in ((1, 'L'), (-1, 'R')):
                Rm = None if R is None else (R if s > 0 else np.diag([-1, 1, 1]) @ R @ np.diag([-1, 1, 1]))
                self.ell((c[0] * s, c[1], c[2]), r, bone.replace('*', S), k, Rm, tag)
            return self
        c, r = np.asarray(c, float), np.asarray(r, float)

        def f(P):
            q = P - c
            if R is not None: q = q @ R
            k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / r ** 2, axis=1)
            return k0 * (k0 - 1) / np.maximum(k1, 1e-9), None
        m = r.max()
        self.parts.append(dict(f=f, k=k, bone=bone, tag=tag, lo=c - m, hi=c + m)); return self

    def cap(self, a, b, ra, rb, bone, k=0.01, tag='', both=False, flat=None):
        """Tapered capsule. bone: name or (name at a, name at b). flat: (axis, scale) squashes the section."""
        if both:
            for s, S in ((1, 'L'), (-1, 'R')):
                bn = tuple(x.replace('*', S) for x in bone) if isinstance(bone, tuple) else bone.replace('*', S)
                self.cap((a[0] * s, a[1], a[2]), (b[0] * s, b[1], b[2]), ra, rb, bn, k, tag, flat=flat)
            return self
        a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L2 = d @ d

        def f(P):
            t = np.clip((P - a) @ d / L2, 0, 1)
            q = P - a - t[:, None] * d
            r = ra + (rb - ra) * t
            if flat is not None:
                ax, sc = flat; ax = norm(ax); e = q @ ax
                q = q + (e * (1 / sc - 1))[:, None] * ax
                return (np.linalg.norm(q, axis=1) - r) * sc, t
            return np.linalg.norm(q, axis=1) - r, t
        m = max(ra, rb)
        self.parts.append(dict(f=f, k=k, bone=bone, tag=tag, lo=np.minimum(a, b) - m, hi=np.maximum(a, b) + m)); return self

    def chain(self, pts, radii, bones, k=0.01, tag='', **o):
        for i in range(len(pts) - 1):
            self.cap(pts[i], pts[i + 1], radii[i], radii[i + 1], bones[i], k, tag, **o)
        return self

    def cut(self, c, r, k=0.004, both=False):
        t = Sculpt().ell(c, r, '', k, both=both); self.cuts += t.parts; return self

    @staticmethod
    def smin(a, b, k):
        if k <= 0: return np.minimum(a, b)
        h = np.maximum(k - np.abs(a - b), 0) / k
        return np.minimum(a, b) - h * h * k * 0.25

    def __call__(self, P):
        d = np.full(len(P), 1e3)
        for p in self.parts: d = self.smin(d, p['f'](P)[0], p['k'])
        for p in self.cuts: d = -self.smin(-d, p['f'](P)[0], p['k'])
        return d

    def grad(self, P, e=0.0008):
        return norm(np.stack([self(P + o) - self(P - o) for o in np.eye(3) * e], 1))

    def project(self, P, off=0.0, it=4):
        P = np.array(P, float)
        for _ in range(it): P -= self.grad(P) * (self(P) - off)[:, None]
        return P

    def seat(self, c, r, sink=0.45):
        """Centre of a ball of radius r set into the surface near c."""
        p = self.project([c], it=8); return (p - self.grad(p) * r * sink)[0]

    def mesh(self, h):
        lo = np.min([p['lo'] for p in self.parts], 0) - 4 * h - 0.01; hi = np.max([p['hi'] for p in self.parts], 0) + 4 * h + 0.01
        n = np.ceil((hi - lo) / h).astype(int) + 1
        F = np.full(n, 0.2)
        ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]
        for p in self.parts:
            pad = p['k'] + 4 * h
            i0 = np.maximum(((p['lo'] - pad - lo) / h).astype(int), 0); i1 = np.minimum(((p['hi'] + pad - lo) / h).astype(int) + 1, n)
            G = np.stack(np.meshgrid(*[ax[i][i0[i]:i1[i]] for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
            sl = tuple(slice(i0[i], i1[i]) for i in range(3))
            F[sl] = self.smin(F[sl].ravel(), p['f'](G)[0], p['k']).reshape(F[sl].shape)
        for p in self.cuts:
            pad = p['k'] + 4 * h
            i0 = np.maximum(((p['lo'] - pad - lo) / h).astype(int), 0); i1 = np.minimum(((p['hi'] + pad - lo) / h).astype(int) + 1, n)
            G = np.stack(np.meshgrid(*[ax[i][i0[i]:i1[i]] for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
            sl = tuple(slice(i0[i], i1[i]) for i in range(3))
            F[sl] = (-self.smin(-F[sl].ravel(), p['f'](G)[0], p['k'])).reshape(F[sl].shape)
        V, T = nets(F, lo, h)
        lab = components(T, len(V)); keep = np.bincount(lab).argmax()
        T = T[lab[T[:, 0]] == keep]; u, T = submesh(T); V = V[u]
        Ad = adjacency(T, len(V))
        V = self.project(smooth(V, Ad, 2, 0.5), it=2)
        return V, T

    def membership(self, P, soft=0.008):
        D, Tt = [], []
        for p in self.parts:
            d, t = p['f'](P); D.append(d); Tt.append(t)
        D = np.stack(D, 1)
        W = np.exp(-(D - D.min(1, keepdims=True)) / soft)
        return W / W.sum(1, keepdims=True), Tt


def nets(F, lo, h):
    """Surface nets: one vertex per cell the surface crosses."""
    ins = F < 0; n = np.array(F.shape) - 1
    C = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    cor = {c: F[c[0]:c[0] + n[0], c[1]:c[1] + n[1], c[2]:c[2] + n[2]] for c in C}
    cnt = sum((cor[c] < 0).astype(np.int8) for c in C)
    act = (cnt > 0) & (cnt < 8)
    idx = np.full(n, -1); cells = np.argwhere(act); idx[act] = np.arange(len(cells))
    acc = np.zeros((len(cells), 3)); num = np.zeros(len(cells))
    val = {c: cor[c][act] for c in C}
    for c in C:
        for a in range(3):
            if c[a]: continue
            d = list(c); d[a] = 1; d = tuple(d)
            f0, f1 = val[c], val[d]; m = (f0 < 0) != (f1 < 0)
            t = f0[m] / (f0[m] - f1[m])
            acc[m] += np.array(c) + t[:, None] * (np.array(d) - np.array(c)); num[m] += 1
    V = lo + (cells + acc / num[:, None]) * h
    Q = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        s0 = [slice(None)] * 3; s1 = [slice(None)] * 3; s0[a] = slice(0, -1); s1[a] = slice(1, None)
        e = ins[tuple(s0)] != ins[tuple(s1)]
        E = np.argwhere(e); E = E[(E[:, b] > 0) & (E[:, c] > 0) & (E[:, b] < n[b]) & (E[:, c] < n[c])]
        flip = ~ins[E[:, 0], E[:, 1], E[:, 2]]
        q = []
        for db, dc in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
            o = E.copy(); o[:, b] += db; o[:, c] += dc; q.append(idx[o[:, 0], o[:, 1], o[:, 2]])
        q = np.stack(q, 1); q[flip] = q[flip][:, ::-1]; Q.append(q)
    return V, q2t(np.concatenate(Q))


# ------------------------------------------------------------------ small solids
def ball(c, r, R=None, nu=12, nv=8, col=None):
    """Ellipsoid. col(dir) -> rgb per vertex from the unit direction."""
    c, r = np.asarray(c, float), np.broadcast_to(np.asarray(r, float), 3)
    th = np.linspace(0, np.pi, nv + 1); ph = np.linspace(0, 2 * np.pi, nu, endpoint=False)
    D = np.stack(np.broadcast_arrays(np.sin(th)[:, None] * np.cos(ph), np.sin(th)[:, None] * np.sin(ph), np.cos(th)[:, None] * np.ones(nu)), -1).reshape(-1, 3)
    T = []
    for j in range(nv):
        for i in range(nu):
            a, b, cc, d = j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + i, (j + 1) * nu + (i + 1) % nu
            if j > 0: T.append((a, cc, b))
            if j < nv - 1: T.append((b, cc, d))
    T = np.array(T); V = D * r; N = norm(D / r)
    if R is not None: V = V @ R.T; N = N @ R.T
    return dict(V=V + c, N=N, T=T, C=col(D) if callable(col) else np.tile(hexc(col), (len(V), 1)))


def look(d, up=(0, 1, 0)):
    z = norm(d); x = norm(np.cross(up, z)); y = np.cross(z, x); return np.stack([x, y, z], 1)


def cone(a, b, r, col, nu=6):
    a, b = np.asarray(a, float), np.asarray(b, float); R = look(b - a, (1, 0, 0))
    ph = np.linspace(0, 2 * np.pi, nu, endpoint=False)
    ring = np.stack([np.cos(ph), np.sin(ph), np.zeros(nu)], 1) @ R.T
    V = np.concatenate([a + ring * r, np.tile(b, (nu, 1))])
    T = np.array([(i, (i + 1) % nu, nu + i) for i in range(nu)])
    N = np.concatenate([ring, ring])
    return dict(V=V, N=N, T=T, C=np.tile(hexc(col), (len(V), 1)))


def strand(pts, r0, r1, col):
    pts = np.asarray(pts, float); n = len(pts); d = norm(np.gradient(pts, axis=0))
    s1 = norm(np.cross(d, [0, 1, 0.01])); s2 = np.cross(d, s1)
    r = np.linspace(r0, r1, n)[:, None]; V = []; N = []
    for k in range(3):
        a = k * 2.094; o = s1 * np.cos(a) + s2 * np.sin(a); V.append(pts + o * r); N.append(o)
    V = np.stack(V, 1).reshape(-1, 3); N = np.stack(N, 1).reshape(-1, 3); T = []
    for i in range(n - 1):
        for k in range(3):
            a, b = i * 3 + k, i * 3 + (k + 1) % 3; T += [(a, b, a + 3), (b, b + 3, a + 3)]
    return dict(V=V, N=N, T=np.array(T), C=np.tile(hexc(col), (len(V), 1)))


# ------------------------------------------------------------------ rig
class Rig:
    def __init__(self):
        self.names, self.par, self.pos = [], [], []

    def add(self, n, p, pos, both=False):
        if both:
            for s, S in ((1, 'L'), (-1, 'R')): self.add(n.replace('*', S), p.replace('*', S), (pos[0] * s, pos[1], pos[2]))
            return self
        self.names.append(n); self.par.append(self.names.index(p) if p else -1); self.pos.append(np.asarray(pos, float)); return self

    def __getitem__(self, n): return self.names.index(n)


def weights(S, rig, V, T, soft=0.008, it=6):
    M, Tt = S.membership(V, soft); W = np.zeros((len(V), len(rig.names)))
    for i, p in enumerate(S.parts):
        b = p['bone']
        if isinstance(b, tuple):
            t = ss(0.0, 1.0, Tt[i]); W[:, rig[b[0]]] += M[:, i] * (1 - t); W[:, rig[b[1]]] += M[:, i] * t
        else: W[:, rig[b]] += M[:, i]
    return smooth(W, adjacency(T, len(V)), it, 0.6)


def tags(S, V, soft=0.006):
    M, _ = S.membership(V, soft); out = {}
    for i, p in enumerate(S.parts): out[p['tag']] = out.get(p['tag'], 0) + M[:, i]
    return out


def top4(W):
    j = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, j, 1); w = w / w.sum(1, keepdims=True)
    q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    return j.astype(np.uint8), q.astype(np.uint8)


def reduce(V, T, target, attr=None, wts=None):
    T2 = simplify(V, T, target, attr, wts)
    return submesh(T2)


# ------------------------------------------------------------------ fur
def scatter(V, T, dens, n, rng):
    """n points over the surface in proportion to density per vertex."""
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    w = np.linalg.norm(np.cross(b - a, c - a), axis=1) * dens[T].mean(1)
    ti = rng.choice(len(T), n, p=w / w.sum())
    u, v = rng.random(n), rng.random(n); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]
    bw = np.stack([1 - u - v, u, v], 1)
    return ti, bw


def tufts(S, body, n, rng, clear=(), K=4, width=0.03, length=1.0, lift=0.5, grav=0.5, wave=0.0, tiles=(0, 1, 2, 3)):
    V, T = body['V'], body['T']
    ti, bw = scatter(V, T, body['dens'], n, rng)
    g = lambda a: (a[T[ti]] * (bw[:, :, None] if a.ndim == 2 else bw)).sum(1)
    P, N, F, L, C, W, AO = g(V), norm(g(body['N'])), norm(g(body['flow'])), g(body['len']) * length, g(body['C']), g(body['W']), g(body['ao'])
    L = L * rng.uniform(0.75, 1.25, n); wd = width * rng.uniform(0.7, 1.3, n)
    F = norm(F + rng.normal(0, 0.18, (n, 3)))
    lf = lift * rng.uniform(0.7, 1.3, n)[:, None] * np.ones((n, 1))
    ph = rng.uniform(0, 6.28, n)
    path = np.zeros((n, K + 1, 3)); path[:, 0] = P - N * 0.002
    d = norm(N * lf + F * (1 - lf * 0.5)); step = (L / K)[:, None]
    side0 = norm(np.cross(d, N) + rng.normal(0, 0.05, (n, 3)))
    for k in range(1, K + 1):
        u = k / K
        d = norm(d + F * 0.5 + A3(0, -1, 0) * grav * 0.6 + side0 * (np.sin(ph + u * 7) * wave)[:, None])
        q = path[:, k - 1] + d * step
        # keep clear of the skin
        sd = S(q); need = np.minimum(L * 0.35 * u, 0.03) * 0.8 + 0.001
        push = np.maximum(need - sd, 0)
        q = q + S.grad(q) * push[:, None]
        for c, rad in clear:
            for sg in (1, -1):
                cc = np.asarray(c) * [sg, 1, 1]; e = q - cc; el = np.linalg.norm(e, axis=1, keepdims=True)
                q = cc + e / np.maximum(el, 1e-6) * np.maximum(el, rad)
        q[:, 1] = np.maximum(q[:, 1], 0.004)
        path[:, k] = q
    D = norm(np.gradient(path, axis=1))
    out = norm(S.grad(path.reshape(-1, 3)).reshape(path.shape) * 0.6 + N[:, None] * 0.6)
    side = norm(np.cross(D, out))
    roll = rng.uniform(-0.9, 0.9, n)[:, None, None]
    side = norm(side * np.cos(roll) + np.cross(D, side) * np.sin(roll))
    u = np.linspace(0, 1, K + 1)[None, :, None]
    half = (wd[:, None, None] * 0.5) * (0.75 + 0.35 * np.sin(np.pi * np.minimum(u * 1.2, 1)))
    CV = np.stack([path - side * half, path + side * half], 2).reshape(-1, 3)
    tile = rng.choice(tiles, n)
    u0 = (tile * 0.25 + 0.01)[:, None]; u1 = u0 + 0.23
    vv = np.broadcast_to(0.02 + 0.96 * u[:, :, 0], (n, K + 1))
    UV = np.stack([np.stack([np.broadcast_to(u0, vv.shape), vv], -1), np.stack([np.broadcast_to(u1, vv.shape), vv], -1)], 2).reshape(-1, 2)
    rep = lambda a: np.repeat(a, (K + 1) * 2, 0)
    rep2 = lambda a: np.repeat(a.reshape(n * (K + 1), -1), 2, 0)
    along = np.repeat(np.broadcast_to(u[:, :, 0], (n, K + 1)).reshape(-1), 2)
    o = (np.arange(n) * (K + 1) * 2)[:, None] + np.arange(K) * 2
    o = o.ravel()
    CT = np.concatenate([np.stack([o, o + 1, o + 2], 1), np.stack([o + 1, o + 3, o + 2], 1)])
    CT = CT.reshape(2, n, K, 3).transpose(1, 2, 0, 3).reshape(-1, 3)
    tint = rng.uniform(0.93, 1.06, (n, 1))
    return dict(V=CV, N=rep2(out), D=rep2(D), UV=UV, T=CT, C=np.clip(rep(C * tint), 0, 1), W=rep(W),
                ao=rep(AO) * (0.8 + 0.2 * along), along=0.3 + 0.7 * along, rnd=rep(rng.random(n)), L=rep(L), per=K * 2)


def fur_textures():
    import cv2
    rng = np.random.default_rng(11)
    # tileable field for the shells: r strand height, g shade, b clump, a grain
    N = 256
    yy, xx = np.mgrid[0:N, 0:N]
    d1, _, id1 = worley2(N, 64, 3); d2, _, id2 = worley2(N, 16, 5)
    r1 = rng.random(64 * 64)[id1]; r2 = rng.random(16 * 16)[id2]
    clump = np.clip(1 - d2 * 1.25, 0, 1) ** 0.7 * (0.75 + 0.25 * r2)
    hgt = np.clip(1 - d1 * (1.2 + 0.8 * r1), 0, 1) ** 0.6 * (0.5 + 0.5 * rng.random(64 * 64)[id1])
    hgt = np.clip(hgt * (0.55 + 0.6 * clump) + 0.12 * clump, 0, 1)
    shade = np.clip(0.5 + (rng.random(64 * 64)[id1] - 0.5) * 0.5 + (r2 - 0.5) * 0.3, 0, 1)
    grain = fbm2(N, 16, 3, 9)
    img = np.stack([hgt, shade, clump, np.clip(grain, 0.02, 1)], -1)
    save_img(img, 'fx/fur.webp', lossless=True)
    # four tufts, root at the bottom row
    S = 2; W, H = 128 * S, 256 * S
    col = np.zeros((H, W * 4)); alp = np.zeros((H, W * 4))
    for t in range(4):
        acc = np.zeros((H, W)); cov = np.zeros((H, W))
        cnt = [110, 100, 90, 80][t]; pinch = [0.25, 0.4, 0.5, 0.3][t]; wav = [0.015, 0.03, 0.05, 0.04][t]
        locks = rng.uniform(0.25, 0.75, 3)
        for i in range(cnt):
            x0 = np.clip(rng.normal(0.5, 0.2), 0.1, 0.9)
            ln = rng.uniform(0.45, 0.98) * (1 - 0.6 * abs(x0 - 0.5))
            mid = locks[np.argmin(abs(locks - x0))] if t >= 2 else 0.5
            tipx = mid + (x0 - mid) * (1 - pinch - 0.2 * (t >= 2)) + rng.normal(0, 0.06)
            v = rng.uniform(0.35, 0.68); ph = rng.uniform(0, 6.28); th = int(rng.integers(2, 4))
            s = np.linspace(0, 1, 24)
            x = lerp(x0, tipx, s ** 1.3) + np.sin(s * 7 + ph * 0.3 + t) * wav * s
            y = s * ln
            pts = np.stack([x * W, (1 - y) * (H - 1)], 1).astype(np.int32)
            layer = np.zeros((H, W), np.uint8)
            for k in range(23):
                cv2.line(layer, tuple(pts[k]), tuple(pts[k + 1]), int(230 * (1 - 0.8 * s[k] ** 1.5)), max(1, int(th * (1.2 - s[k] * 0.8))), cv2.LINE_AA)
            l = layer / 255.0
            acc = acc * (1 - l) + v * l; cov = cov + l * (1 - cov)
        # a soft body under the strands near the root
        gy, gx = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]; s = 1 - gy
        core = np.clip(1 - np.abs(gx - 0.5) / (0.45 * (1 - s * 0.7)), 0, 1) * (1 - ss(0.1, 0.6, s))
        core = np.clip(core * 1.6, 0, 1) * 0.7
        c = np.where(cov > 0.05, acc / np.maximum(cov, 1e-3), 0.5)
        c = lerp(0.48, c, np.clip(cov * 2, 0, 1))
        a = np.maximum(cov, core * (0.6 + 0.4 * fbm2(W, 8, 3, t, H)))
        a *= ss(0.0, 0.12, gx) * ss(1.0, 0.88, gx) * ss(0.0, 0.12, s)
        col[:, t * W:(t + 1) * W] = c; alp[:, t * W:(t + 1) * W] = a
    img = np.stack([col, col, col, alp], -1)
    img = cv2.resize(img, (512, 256), interpolation=cv2.INTER_AREA)
    save_img(img, 'fx/tuft.webp', q=90)


# ------------------------------------------------------------------ the dog
def mixc(a, b, t):
    a = hexc(a) if isinstance(a, str) else a; b = hexc(b) if isinstance(b, str) else b
    return a + (b - a) * np.asarray(t)[..., None]


def dog():
    R = Rig()
    R.add('hips', None, (0, 0.16, -0.075)).add('spine', 'hips', (0, 0.165, -0.01)).add('chest', 'spine', (0, 0.165, 0.05))
    R.add('neck', 'chest', (0, 0.19, 0.1)).add('head', 'neck', (0, 0.24, 0.13)).add('jaw', 'head', (0, 0.24, 0.165))
    R.add('ear*', 'head', (0.032, 0.298, 0.145), True)
    tail = [(0, 0.19, -0.125), (0, 0.23, -0.15), (0, 0.272, -0.14), (0, 0.295, -0.105), (0, 0.295, -0.065)]
    for i in range(4): R.add(f'tail{i + 1}', 'hips' if i == 0 else f'tail{i}', tail[i])
    sh, el, wr = (0.038, 0.145, 0.08), (0.04, 0.1, 0.068), (0.038, 0.028, 0.078)
    hp, kn, an = (0.04, 0.15, -0.09), (0.046, 0.1, -0.06), (0.042, 0.05, -0.11)
    R.add('arm*', 'chest', sh, True).add('fore*', 'arm*', el, True).add('paw*', 'fore*', wr, True)
    R.add('thigh*', 'hips', hp, True).add('shin*', 'thigh*', kn, True).add('foot*', 'shin*', an, True)

    S = Sculpt()
    S.ell((0, 0.158, 0.06), (0.058, 0.064, 0.07), 'chest', 0.02, tag='body')
    S.cap((0, 0.162, 0.04), (0, 0.166, -0.03), 0.056, 0.052, ('chest', 'spine'), 0.02, tag='body')
    S.cap((0, 0.166, -0.03), (0, 0.164, -0.09), 0.052, 0.05, ('spine', 'hips'), 0.02, tag='body')
    S.ell((0, 0.162, -0.09), (0.052, 0.054, 0.052), 'hips', 0.02, tag='body')
    S.cap((0, 0.175, 0.085), (0, 0.235, 0.13), 0.048, 0.04, ('neck', 'neck'), 0.02, tag='neck')
    # head
    S.ell((0, 0.265, 0.152), (0.05, 0.045, 0.048), 'head', 0.015, tag='head')
    S.ell((0.027, 0.25, 0.168), (0.027, 0.025, 0.028), 'head', 0.012, tag='cheek', both=True)
    S.cap((0, 0.256, 0.185), (0, 0.253, 0.222), 0.025, 0.0145, 'head', 0.014, tag='muzzle')
    S.ell((0.011, 0.246, 0.204), (0.013, 0.011, 0.02), 'head', 0.008, tag='muzzle', both=True)
    S.cut((0, 0.232, 0.21), (0.014, 0.009, 0.028), 0.003)
    # ears
    S.cap((0.028, 0.292, 0.146), (0.041, 0.332, 0.146), 0.02, 0.006, 'ear*', 0.008, tag='ear', both=True, flat=((0, 0, 1), 0.5))
    # legs
    S.cap(sh, el, 0.028, 0.021, 'arm*', 0.018, tag='leg', both=True)
    S.cap(el, wr, 0.019, 0.015, 'fore*', 0.008, tag='leg', both=True)
    S.cap(wr, (0.038, 0.014, 0.086), 0.015, 0.015, 'paw*', 0.006, tag='paw', both=True)
    S.ell((0.038, 0.013, 0.092), (0.018, 0.013, 0.021), 'paw*', 0.006, tag='paw', both=True)
    S.cap(hp, kn, 0.036, 0.024, 'thigh*', 0.02, tag='haunch', both=True)
    S.cap(kn, an, 0.021, 0.014, 'shin*', 0.01, tag='leg', both=True)
    S.cap(an, (0.042, 0.014, -0.104), 0.014, 0.014, 'foot*', 0.006, tag='paw', both=True)
    S.ell((0.042, 0.013, -0.095), (0.017, 0.013, 0.02), 'foot*', 0.006, tag='paw', both=True)
    S.chain(tail, [0.018, 0.022, 0.024, 0.02, 0.012], ['tail1', 'tail2', 'tail3', 'tail4'], 0.02, tag='tail')

    J = Sculpt()
    J.cap((0, 0.239, 0.17), (0, 0.24, 0.219), 0.02, 0.012, 'jaw', 0.006, tag='jaw', flat=((0, 1, 0), 0.65))

    er = 0.0085; eye = S.seat((0.022, 0.272, 0.192), er, 0.5)
    nose = A3(0, 0.257, 0.234)

    def paint(V, N, G):
        g = lambda k: G.get(k, np.zeros(len(V)))
        x, y, z = V.T; ax = np.abs(x)
        nz = fbm3(V, 30, 3, 2) - 0.5
        back = ss(0.1, 0.8, N[:, 1]) * (g('body') + g('neck') + g('head') * 0.6)
        C = mixc('#c8a070', '#a67c50', np.clip(back * 0.9 + nz, 0, 1))
        C = mixc(C, '#e2ccaa', np.clip(ss(0.1, -0.7, N[:, 1]) * 0.9 + g('paw') + g('leg') * 0.5 + g('muzzle') * 0.8 + g('jaw') + g('cheek') * 0.5 + ss(0.08, 0.12, z) * g('body') * 0.8, 0, 1))
        C = mixc(C, '#d8c0a0', g('tail') * 0.6)
        C = mixc(C, '#9a7048', g('ear') * 0.7)
        C = mixc(C, '#6a4a38', g('ear') * ss(0.3, 0.8, N[:, 2]) * ss(0.322, 0.305, y) * 0.6)
        de = np.linalg.norm(np.stack([ax, y, z], 1) - eye, axis=1)
        C = mixc(C, '#8a6a4c', ss(0.02, 0.01, de) * 0.5)
        dn = np.linalg.norm(V - nose, axis=1)
        C = mixc(C, '#4a3a30', ss(0.018, 0.011, dn) * 0.6)
        lip = ss(-0.6, -0.9, N[:, 1]) * g('muzzle') * ss(0.185, 0.2, z) * ss(0.246, 0.242, y) * ss(0.016, 0.012, ax) + g('jaw') * ss(0.5, 0.85, N[:, 1])
        C = mixc(C, '#2a1c1a', np.clip(lip, 0, 1))
        C = C * (1 + nz[:, None] * 0.25)
        L = g('body') * 0.04 + g('neck') * 0.05 + g('head') * 0.022 + g('cheek') * 0.036 + g('muzzle') * 0.005 + g('ear') * 0.01 + g('leg') * 0.02 + g('paw') * 0.009 + g('haunch') * 0.036 + g('tail') * 0.042 + g('jaw') * 0.006
        L = L + g('body') * ss(0.05, 0.11, z) * 0.014 + g('body') * ss(0, -0.8, N[:, 1]) * 0.012
        L = L * ss(0.011, 0.028, de) * ss(0.012, 0.022, dn) * (1 - np.clip(lip, 0, 1))
        sx = np.sign(x)
        F = np.zeros_like(V)
        F += g('body')[:, None] * np.stack([sx * 0.3, -0.8 * np.ones_like(x), -0.8 * np.ones_like(x)], 1)
        F += g('neck')[:, None] * np.stack([sx * 0.5, -0.8 * np.ones_like(x), -0.4 * np.ones_like(x)], 1)
        F += (g('head') + g('muzzle') + g('jaw'))[:, None] * np.stack([sx * 0.4, 0.1 * np.ones_like(x), -np.ones_like(x)], 1)
        F += g('cheek')[:, None] * np.stack([sx * 0.8, -0.5 * np.ones_like(x), -0.7 * np.ones_like(x)], 1)
        F += g('ear')[:, None] * A3(0, 1, -0.2)
        F += (g('leg') + g('haunch'))[:, None] * A3(0, -1, -0.5)
        F += g('paw')[:, None] * A3(0, -0.5, 0.6)
        # along the tail, fanning out
        tp = np.array(tail); td = norm(np.gradient(tp, axis=0))
        near = np.argmin(np.linalg.norm(V[:, None] - tp[None], axis=2), 1)
        F += g('tail')[:, None] * (td[near] + np.stack([sx * 0.5, -0.3 * np.ones_like(x), 0 * x], 1))
        dens = L ** 1.3 * (1 + g('tail') * 0.8 + g('neck') * 0.5) * (1 - g('paw') * 0.7) * ss(0.03, 0.045, de)
        return np.clip(C, 0, 1), L, norm(F), dens

    hard = []
    def iris(D):
        r = np.linalg.norm(D[:, :2], axis=1)
        c = mixc('#0a0605', '#4a2a12', ss(0.45, 0.6, r)); c = mixc(c, '#120a06', ss(0.75, 0.9, r))
        return np.where(D[:, 2:3] > 0, c, hexc('#120a06'))
    for s in (1, -1):
        m = A3(s, 1, 1)
        E = look(A3(0.35, 0.02, 1) * m)
        hard.append((ball(eye * m, er, E, 14, 12, iris), 'head', 0.08, 1.0))
        hard.append((ball(eye * m - E[:, 2] * er * 0.35, (er * 1.3, er * 1.12, er * 0.9), E, 14, 8, '#1e1510'), 'head', 0.5, 0))
        hard.append((cone(A3(0.009, 0.243, 0.215) * m, A3(0.009, 0.235, 0.216) * m, 0.0022, '#e8e0cc'), 'head', 0.3, 0.3))
        hard.append((cone(A3(0.007, 0.241, 0.211) * m, A3(0.007, 0.248, 0.212) * m, 0.0018, '#e8e0cc'), 'jaw', 0.3, 0.3))
    def nosec(D):
        n = np.exp(-(((np.abs(D[:, 0]) - 0.45) / 0.18) ** 2 + ((D[:, 1] + 0.1) / 0.25) ** 2)) * (D[:, 2] > 0)
        return mixc('#1c1614', '#050404', n)
    hard.append((ball(nose, (0.011, 0.008, 0.008), None, 16, 10, nosec), 'head', 0.35, 0.6))
    hard.append((ball((0, 0.2435, 0.198), (0.011, 0.006, 0.021), None, 10, 6, '#3a1416'), 'head', 0.5, 0))
    hard.append((ball((0, 0.247, 0.198), (0.0085, 0.003, 0.019), None, 10, 6, '#c0606a'), 'jaw', 0.35, 0.4))
    return dict(name='dog', clear=[(eye, 0.03)], R=R, S=S, J=J, paint=paint, hard=hard, h=0.0026, tris=3200, shell=1100, soft=0.01,
                cards=dict(n=900, K=3, width=0.036, length=1.3, lift=0.6, grav=0.4, wave=0.2), shellK=0.8, tile=8.0, sheen=0.4)


# ------------------------------------------------------------------ the ferret
def ferret():
    R = Rig()
    R.add('hips', None, (0, 0.085, -0.1)).add('spine', 'hips', (0, 0.098, -0.025)).add('chest', 'spine', (0, 0.09, 0.05))
    R.add('neck', 'chest', (0, 0.092, 0.11)).add('head', 'neck', (0, 0.108, 0.155)).add('jaw', 'head', (0, 0.1, 0.19))
    R.add('ear*', 'head', (0.03, 0.135, 0.172), True)
    tail = [(0, 0.085, -0.145), (0, 0.075, -0.19), (0, 0.062, -0.235), (0, 0.052, -0.28), (0, 0.048, -0.32)]
    for i in range(4): R.add(f'tail{i + 1}', 'hips' if i == 0 else f'tail{i}', tail[i])
    sh, el, wr = (0.028, 0.075, 0.085), (0.033, 0.045, 0.07), (0.031, 0.016, 0.09)
    hp, kn, an = (0.03, 0.078, -0.105), (0.04, 0.048, -0.078), (0.035, 0.02, -0.12)
    R.add('arm*', 'chest', sh, True).add('fore*', 'arm*', el, True).add('paw*', 'fore*', wr, True)
    R.add('thigh*', 'hips', hp, True).add('shin*', 'thigh*', kn, True).add('foot*', 'shin*', an, True)

    S = Sculpt()
    sp = [(0, 0.085, -0.13), (0, 0.092, -0.085), (0, 0.1, -0.025), (0, 0.092, 0.04), (0, 0.09, 0.095)]
    S.chain(sp, [0.036, 0.05, 0.047, 0.044, 0.041], ['hips', ('hips', 'spine'), ('spine', 'chest'), 'chest'], 0.04, tag='body')
    S.cap((0, 0.092, 0.1), (0, 0.108, 0.158), 0.038, 0.032, ('neck', 'neck'), 0.015, tag='neck')
    S.ell((0, 0.116, 0.188), (0.037, 0.03, 0.042), 'head', 0.012, tag='head')
    S.ell((0.02, 0.106, 0.2), (0.02, 0.019, 0.024), 'head', 0.01, tag='cheek', both=True)
    S.cap((0, 0.112, 0.214), (0, 0.106, 0.252), 0.022, 0.012, 'head', 0.012, tag='muzzle')
    S.ell((0.01, 0.102, 0.238), (0.012, 0.01, 0.017), 'head', 0.006, tag='muzzle', both=True)
    S.cut((0, 0.089, 0.238), (0.013, 0.008, 0.03), 0.003)
    S.ell((0.031, 0.138, 0.172), (0.012, 0.012, 0.0045), 'ear*', 0.006, R=rot([0, 1, 0], 0.5) @ rot([0, 0, 1], -0.6), tag='ear', both=True)
    S.cap(sh, el, 0.022, 0.016, 'arm*', 0.014, tag='leg', both=True)
    S.cap(el, wr, 0.015, 0.0115, 'fore*', 0.006, tag='leg', both=True)
    S.ell((0.031, 0.009, 0.099), (0.014, 0.009, 0.018), 'paw*', 0.006, tag='paw', both=True)
    S.cap(hp, kn, 0.03, 0.019, 'thigh*', 0.016, tag='leg', both=True)
    S.cap(kn, an, 0.016, 0.0115, 'shin*', 0.008, tag='leg', both=True)
    S.cap(an, (0.035, 0.01, -0.11), 0.0115, 0.012, 'foot*', 0.005, tag='paw', both=True)
    S.ell((0.035, 0.009, -0.102), (0.014, 0.009, 0.021), 'foot*', 0.006, tag='paw', both=True)
    S.chain(tail, [0.022, 0.02, 0.018, 0.013, 0.006], ['tail1', 'tail2', 'tail3', 'tail4'], 0.015, tag='tail')

    J = Sculpt()
    J.cap((0, 0.097, 0.195), (0, 0.097, 0.249), 0.018, 0.0098, 'jaw', 0.005, tag='jaw', flat=((0, 1, 0), 0.65))

    er = 0.0064; eye = S.seat((0.019, 0.122, 0.22), er, 0.3)
    nose = A3(0, 0.1095, 0.2615)

    def paint(V, N, G):
        g = lambda k: G.get(k, np.zeros(len(V)))
        x, y, z = V.T; ax = np.abs(x); Q = np.stack([ax, y, z], 1)
        nz = fbm3(V, 45, 3, 4) - 0.5
        cream, sable, dark = '#cbb898', '#7a6048', '#3a2c24'
        C = mixc('#b09a7c', sable, np.clip(ss(-0.6, 0.5, N[:, 1]) + nz, 0, 1))
        C = mixc(C, dark, np.clip(ss(0.5, 1.0, N[:, 1]) * 0.5 + ss(0.03, 0.085, z) * ss(0.14, 0.1, z) * 0.6 + ss(-0.06, -0.12, z) * 0.6 + nz * 0.8, 0, 1))
        C = mixc(C, cream, ss(0.11, 0.155, z) * ss(0.2, -0.6, N[:, 1]) * 0.9)
        C = mixc(C, dark, np.clip(g('leg') * 1.2 + g('paw') + g('tail'), 0, 1))
        face = np.clip(g('head') + g('cheek') + g('muzzle') + g('jaw'), 0, 1)
        Fc = mixc(cream, '#ddd0b8', ss(0.22, 0.24, z))
        Fc = mixc(Fc, sable, ss(0.2, 0.175, z) * ss(-0.2, 0.5, N[:, 1]))
        # the mask across the eyes
        de = np.linalg.norm(Q - eye, axis=1)
        band = np.exp(-(((z - 0.217 + (y - 0.12) * 0.4) / 0.013) ** 2)) * ss(0.1, 0.11, y) * ss(0.146, 0.132, y)
        mask = np.clip(np.maximum(ss(0.022, 0.011, de), band * (0.7 + 0.5 * ss(0.004, 0.012, ax))) * 1.2 + nz * 0.5, 0, 1)
        Fc = mixc(Fc, '#3a2a22', mask * 0.95)
        C = mixc(C, Fc, face)
        C = mixc(C, mixc('#7a6454', cream, ss(0.142, 0.149, y)), g('ear'))
        lip = ss(-0.6, -0.9, N[:, 1]) * g('muzzle') * ss(0.215, 0.225, z) * ss(0.1, 0.097, y) * ss(0.014, 0.01, ax) + g('jaw') * ss(0.5, 0.85, N[:, 1])
        C = mixc(C, '#3a2224', np.clip(lip, 0, 1))
        dn = np.linalg.norm(V - nose, axis=1)
        L = g('body') * 0.013 + g('neck') * 0.011 + g('head') * 0.006 + g('cheek') * 0.007 + g('muzzle') * 0.0025 + g('ear') * 0.002 + g('leg') * 0.008 + g('paw') * 0.003 + g('tail') * 0.016 + g('jaw') * 0.003
        L = L * ss(0.009, 0.02, de) * ss(0.009, 0.017, dn) * (1 - np.clip(lip, 0, 1))
        F = np.tile(A3(0, -0.25, -1), (len(V), 1))
        F = lerp(F, np.tile(A3(0, -1, -0.4), (len(V), 1)), np.clip(g('leg'), 0, 1)[:, None])
        F = lerp(F, np.tile(A3(0, -0.3, 1), (len(V), 1)), np.clip(g('paw'), 0, 1)[:, None])
        dens = L ** 1.5 * (1 + g('tail')) * ss(0.03, 0.04, de)
        return np.clip(C, 0, 1), L, norm(F), dens

    hard = []
    rng = np.random.default_rng(3)
    for s in (1, -1):
        m = A3(s, 1, 1)
        hard.append((ball(eye * m, er, look(A3(0.6, 0.15, 1) * m), 12, 8, lambda D: mixc('#080505', '#2a160c', ss(0.5, 0.8, np.linalg.norm(D[:, :2], axis=1)))), 'head', 0.06, 1.0))
        hard.append((cone(A3(0.008, 0.1, 0.246) * m, A3(0.008, 0.091, 0.247) * m, 0.002, '#f0e8d4'), 'head', 0.3, 0.3))
        hard.append((cone(A3(0.0065, 0.098, 0.242) * m, A3(0.0065, 0.106, 0.243) * m, 0.0017, '#f0e8d4'), 'jaw', 0.3, 0.3))
        for i in range(6):
            a = A3(0.018, 0.1 + (i % 3) * 0.004, 0.238 + (i // 3) * 0.008)
            d = norm(A3(1, (i % 3 - 1) * 0.35 + rng.normal(0, 0.1), 0.1 + (i // 3) * 0.3 + rng.normal(0, 0.1)))
            ln = rng.uniform(0.035, 0.05); t = np.linspace(0, 1, 5)[:, None]
            pts = a + d * ln * t + A3(0, -0.008, -0.012) * t ** 2
            hard.append((strand(pts * m, 0.0004, 0.00012, '#b8ac98'), 'head', 0.6, 0))
        for (px, pz, b) in ((0.031, 0.115, 'paw'), (0.035, -0.083, 'foot')):
            for i in (-1, 0, 1):
                hard.append((cone(A3(px + i * 0.006, 0.007, pz - abs(i) * 0.003) * m, A3(px + i * 0.007, 0.002, pz + 0.008 - abs(i) * 0.003) * m, 0.0014, '#a89880', 4), b + ('L' if s > 0 else 'R'), 0.4, 0))
    hard.append((ball(nose, (0.008, 0.006, 0.006), None, 14, 8, lambda D: mixc('#b07c74', '#3a2020', np.exp(-(((np.abs(D[:, 0]) - 0.45) / 0.18) ** 2 + ((D[:, 1] + 0.1) / 0.25) ** 2)) * (D[:, 2] > 0))), 'head', 0.3, 0.7))
    hard.append((ball((0, 0.1, 0.226), (0.01, 0.005, 0.022), None, 10, 6, '#40161a'), 'head', 0.5, 0))
    hard.append((ball((0, 0.1028, 0.226), (0.0075, 0.0025, 0.02), None, 10, 6, '#c86a72'), 'jaw', 0.35, 0.4))
    return dict(name='ferret', clear=[(eye, 0.025)], R=R, S=S, J=J, paint=paint, hard=hard, h=0.0022, tris=3000, shell=1000, soft=0.009,
                cards=dict(n=300, K=2, width=0.022, length=1.5, lift=0.3, grav=0.15, wave=0.05, tiles=(0, 1)), shellK=1.0, tile=11.0, sheen=0.7)


# ------------------------------------------------------------------ assembly
def cat(ms, keys):
    out = {k: np.concatenate([m[k] for m in ms]) for k in keys}
    off = np.cumsum([0] + [len(m['V']) for m in ms[:-1]])
    out['T'] = np.concatenate([m['T'] + o for m, o in zip(ms, off)]); return out


def sub(m, target):
    u, T = reduce(m['V'], m['T'], target, np.concatenate([m['C'], m['keep'][:, None]], 1), [0.02] * 3 + [1.0])
    o = {k: v[u] for k, v in m.items() if k != 'T'}; o['T'] = T; return o


def build(A):
    S, J, R = A['S'], A['J'], A['R']
    V, T = S.mesh(A['h'])
    N = S.grad(V)
    if ((fnormals(V, T) * N[T[:, 0]]).sum(1) < 0).mean() > 0.5: T = T[:, ::-1]
    W = weights(S, R, V, T, A['soft'], 8)
    C, L, F, dens = A['paint'](V, N, tags(S, V))
    jv, jt = J.mesh(A['h'] * 0.7); jn = J.grad(jv)
    if ((fnormals(jv, jt) * jn[jt[:, 0]]).sum(1) < 0).mean() > 0.5: jt = jt[:, ::-1]
    jw = np.zeros((len(jv), len(R.names))); jw[:, R['jaw']] = 1
    jc, jl, jf, _ = A['paint'](jv, jn, {'jaw': np.ones(len(jv))})
    # the face keeps more of its shape
    keep = lambda P: noise3(P, 150) * 0.012 * (P[:, 2] > R.pos[R['head']][2])
    b = sub(dict(V=V, T=T, N=N, W=W, C=C, len=L, flow=F, dens=dens, keep=keep(V)), A['tris'])
    j = sub(dict(V=jv, T=jt, N=jn, W=jw, C=jc, len=jl, flow=jf, dens=jl * 0, keep=jl * 0), 160)
    allm = cat([b, j], ['V'])
    ao = ao_points(np.concatenate([b['V'], j['V']]), np.concatenate([b['N'], j['N']]), allm['V'], allm['T'], 48, 0.06, 384, 0.002)
    ao = np.clip(ao * 1.15, 0.25, 1)
    b['ao'], j['ao'] = ao[:len(b['V'])], ao[len(b['V']):]
    keys = ['V', 'N', 'W', 'C', 'len', 'flow', 'dens', 'ao', 'keep']
    body = cat([b, j], keys)
    shell = sub(b, A['shell'])
    rng = np.random.default_rng(7)
    cards = tufts(S, b, rng=rng, clear=A['clear'], **A['cards'])
    hs = []
    for m, bone, rough, coat in A['hard']:
        w = np.zeros((len(m['V']), len(R.names))); w[:, R[bone]] = 1
        hs.append(dict(m, W=w, M=np.tile([rough, 0, 0, coat], (len(m['V']), 1))))
    hard = cat(hs, ['V', 'N', 'C', 'W', 'M'])
    return dict(body=body, shell=shell, cards=cards, hard=hard)


def store(pk, m, extra=()):
    q = lambda a: np.round(np.asarray(a) / QS).astype(np.int16)
    i8 = lambda a, w=None: np.concatenate([np.round(np.clip(a, -1, 1) * 127), np.zeros((len(a), 1)) if w is None else w[:, None]], 1).astype(np.int8)
    u8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
    j, w = top4(m['W'])
    o = dict(n=len(m['V']), pos=pk.add(q(m['V']), 'i2', 3), nrm=pk.mesh(i8(m['N']), 'i1', 4), j=pk.mesh(j, 'u1', 4), w=pk.mesh(w, 'u1', 4),
             col=pk.mesh(u8(np.concatenate([m['C'], m.get('ao', np.ones(len(j)))[:, None]], 1)), 'u1', 4), idx=pk.mesh(m['T'], 'u2', 1, True))
    if 'flow' in m or 'D' in m:
        o['tan'] = pk.mesh(i8(m.get('D', m.get('flow'))), 'i1', 4)
        L = m.get('L', m.get('len')); z = np.zeros(len(j))
        o['fur'] = pk.mesh(u8(np.stack([m.get('along', z), m.get('rnd', z + 0.5), L / 0.1, z + (1 if 'UV' in m else 0)], 1)), 'u1', 4)
    if 'UV' in m: o['uv'] = pk.mesh(np.round(m['UV'] * 65535).astype(np.uint16), 'u2', 2)
    if 'M' in m: o['mat'] = pk.mesh(u8(m['M']), 'u1', 4)
    return o


def main(preview=False):
    pk = Pack(qs=QS, animals={})
    shots = []
    for A in (dog(), ferret()):
        B = build(A); R = A['R']
        print(A['name'], {k: len(v['T']) for k, v in B.items()})
        if preview:
            ms = [B['body'], B['hard']]
            for yaw in (0.6, 1.57, 2.6): shots.append(render(ms, yaw, 0.2, W=400, H=400))
            hp = R.pos[R['head']] + A3(0, 0.01, 0.05)
            shots.append(render(ms, 0.5, 0.1, center=hp, extent=0.16, W=400, H=400))
            continue
        lo = sub(B['body'], 900)
        pk.meta['animals'][A['name']] = dict(bones=R.names, par=R.par, joints=r4(R.pos), shellK=A['shellK'], tile=A['tile'], sheen=A['sheen'], per=B['cards']['per'],
                                             body=store(pk, B['body']), low=store(pk, lo), shell=store(pk, B['shell']), cards=store(pk, B['cards']), hard=store(pk, B['hard']))
    if preview: save_img(sheet(shots, 4), '/tmp/c/an.jpg'); return
    fur_textures()
    pk.save('animals.bin')


if __name__ == '__main__':
    main('preview' in sys.argv)
