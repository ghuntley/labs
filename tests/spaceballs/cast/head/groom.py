# Groomed hair: guide strands grown from the scalp along a flow, gathered into clumps, and laid out as layers of
# strand cards over a close underlayer. Everything is built in GNM space on the face it belongs to.
import numpy as np, cv2
from scipy import ndimage
from hk import *
import gnmh as gnm, lids, fields, topo
from figio import delta, planar
from photo import lin

C0 = np.array([0.0, 0.295, 0.02])
DOWN = np.array([0, -1., 0])

# ------------------------------------------------------------------ strand atlas
# Eight columns of long locks in the upper three quarters, eight short ones below. Strands run downward.
LONG = ['dense', 'dense2', 'clump', 'clump2', 'wave', 'wave2', 'wisp', 'fly']
SHORT = ['solid', 'short', 'short2', 'curl', 'frizz', 'fuzz', 'edge', 'wisp2']


def tile(name):
    """(u0, v0, u1, v1) with v up; the root is at v1."""
    if name in LONG: i = LONG.index(name); return (i / 8 + .004, .254, (i + 1) / 8 - .004, .996)
    i = SHORT.index(name); return (i / 8 + .004, .004, (i + 1) / 8 - .004, .246)


def atlas(n=1024):
    rng = np.random.default_rng(11); S = 2; M = n * S
    out = np.zeros((M, M, 3), np.float32)

    def lock(name, count, width=1.6, clumps=5, clump=.5, wave=0., freq=2., lenvar=.3, alpha=1., curl=0., root=.12, spread=.9, jit=.004, K=60, zig=0.):
        u0, v0, u1, v1 = tile(name); x0, x1, y0, y1 = int(u0 * M), int(u1 * M), int((1 - v1) * M), int((1 - v0) * M); w, h = x1 - x0, y1 - y0
        A = np.zeros((h, w), np.float32); I = np.zeros((h, w), np.float32); R = np.zeros((h, w), np.float32)
        cc = (np.arange(clumps) + rng.uniform(.2, .8, clumps)) / clumps * spread + (1 - spread) / 2
        cl = 1 - lenvar * rng.random(clumps) * .7; cph = rng.uniform(0, 6.28, clumps); cv_ = rng.uniform(-.12, .12, clumps); cdr = rng.normal(0, .04, clumps)
        for i in range(count):
            dep = i / count
            u = .5 + (rng.random() - .5) * spread
            k = np.argmin(np.abs(cc - u)); c = cc[k]
            L = min(1, cl[k] - lenvar * .5 * rng.random() ** 2); s0 = rng.random() ** 2 * root
            s = np.linspace(s0, L, K); q = (s - s0) / (L - s0)
            ph = cph[k] + rng.normal(0, .25 + (1 - clump))
            x = u + (c - u) * clump * ss(0, .8, s) + cdr[k] * s
            x = x + wave * np.sin(s * freq * 6.28 + ph) * (.4 + .6 * s) + rng.normal(0, jit) * s * 3
            y = s.copy()
            if curl: x = x + curl * np.cos(s * freq * 6.28 + ph); y = y + curl * .6 * (w / h) * np.sin(s * freq * 6.28 + ph)
            if zig: x = x + ndimage.gaussian_filter1d(rng.normal(0, zig, K), 1.2)
            px = np.clip(x, .02, .98) * w; py = np.clip(y, 0, 1) * (h - 1)
            val = np.clip(.3 + .45 * dep + rng.normal(0, .13) + cv_[k], .05, 1); rv = rng.random(); wd = width * S * rng.uniform(.7, 1.3)
            for j in range(K - 1):
                ww = max(1, int(round(wd * (1 - .6 * ss(.6, 1, q[j])))))
                p, p2 = (int(px[j] * 4), int(py[j] * 4)), (int(px[j + 1] * 4), int(py[j + 1] * 4))
                al = alpha * (1 - .7 * ss(.7, 1, q[j])) * (.4 + .6 * ss(0, .1, q[j]))
                cv2.line(A, p, p2, float(al), ww, cv2.LINE_AA, 2); cv2.line(I, p, p2, float(val), ww, 8, 2); cv2.line(R, p, p2, float(rv), ww, 8, 2)
        cov = I > 0
        out[y0:y1, x0:x1] = np.dstack([dilate(I, cov), dilate(R, cov), A])

    lock('dense', 600, 1.7, 6, .35, .006, 1.5, .25)
    lock('dense2', 480, 2.0, 5, .45, .01, 2, .3)
    lock('clump', 300, 1.8, 4, .8, .012, 1.5, .3)
    lock('clump2', 260, 1.8, 3, .85, .015, 2, .35)
    lock('wave', 320, 1.9, 4, .75, .07, 2.5, .3)
    lock('wave2', 260, 1.9, 3, .8, .09, 3, .3)
    lock('wisp', 70, 1.5, 4, .5, .03, 2, .45)
    lock('fly', 16, 1.4, 3, .1, .08, 2.5, .5, jit=.02)
    lock('short', 300, 2.0, 6, .6, .01, 1, .45, K=30)
    lock('short2', 220, 2.0, 5, .75, .02, 1, .5, K=30)
    lock('curl', 200, 2.0, 6, .7, .03, 5, .35, curl=.05)
    lock('frizz', 160, 1.8, 8, .3, .08, 6, .5, curl=.06, zig=.12)
    lock('fuzz', 90, 1.5, 6, .1, .1, 5, .6, zig=.1, alpha=.9)
    lock('edge', 160, 1.6, 8, .4, .01, 1, .6, root=.4, K=30)
    lock('wisp2', 50, 1.6, 4, .5, .04, 1.5, .5, K=30)
    u0, v0, u1, v1 = tile('solid'); x0, x1, y0, y1 = int(u0 * M), int(u1 * M), int((1 - v1) * M), int((1 - v0) * M); w, h = x1 - x0, y1 - y0
    st = ndimage.gaussian_filter(rng.random((h, w)), (30, 1.2)); st = (st - st.mean()) / st.std()
    st2 = ndimage.gaussian_filter(rng.random((h, w)), (60, 6)); st2 = (st2 - st2.mean()) / st2.std()
    out[y0:y1, x0:x1] = np.dstack([np.clip(.4 + .15 * st + .1 * st2, 0, 1), np.clip(.5 + .3 * st2, 0, 1), np.ones((h, w))])
    img = cv2.resize(out, (n, n), interpolation=cv2.INTER_AREA)
    img[..., 2] = np.clip(img[..., 2] * 1.15, 0, 1)
    save_img(img, 'heads/hair.webp', 88)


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
    mid = None
    for f in bodies:
        B = f.P - G['E']; cl = f.mt[f.T[:, 0], 1]
        T = f.T[(cl != 7) & (B[f.T][..., 1] < -.08).all(1) & (B[f.T][..., 1] > -.5).all(1) & (np.abs(B[f.T][..., 0]) < .3).all(1)]
        P, i, b = scatter(f.P, T, 40000); pts.append(P); nrm.append(norm((f.N[T[i]] * b[..., None]).sum(1)))
    P = G['unplace'](np.concatenate(pts) - G['E']); N = np.concatenate(nrm)
    # a height field of the shoulders seen from above, and the points themselves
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


def wave(paths, amp, length, rng, phase=None, start=.2, twist=1.0, grow_=1.0):
    """Waves along each strand, sideways and outward."""
    n, K, _ = paths.shape; T = tangents(paths); O = outward(paths); B = norm(np.cross(T, O)); O2 = norm(np.cross(B, T))
    arc = np.c_[np.zeros(n), np.cumsum(np.linalg.norm(np.diff(paths, axis=1), axis=2), 1)]
    s = np.linspace(0, 1, K)[None]
    ph = rng.uniform(0, 6.28, n) if phase is None else phase
    a = arc / length * 6.28 + ph[:, None]
    A = (np.broadcast_to(amp, (n,))[:, None]) * ss(start, start + .3, s) * (1 + (grow_ - 1) * s)
    return paths + B * (np.sin(a) * A)[..., None] + O2 * (np.cos(a) * A * twist)[..., None]


def clump(paths, k, strength, rng):
    """Gather strands toward the nearest of k leaders."""
    n, K, _ = paths.shape; lead = rng.choice(n, min(k, n), replace=False)
    _, j = cKDTree(paths[lead, K // 2]).query(paths[:, K // 2])
    s = (np.linspace(0, 1, K) ** 1.5 * strength)[None, :, None]
    # strands bound for different places stay apart
    far = np.linalg.norm(paths[:, -1] - paths[lead[j], -1], axis=1)
    s = s * ss(.08, .03, far)[:, None, None]
    return lerp(paths, paths[lead[j]], s), j


def resample(paths, K):
    out = np.zeros((len(paths), K, 3))
    for i, p in enumerate(paths):
        a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        t = np.linspace(0, a[-1], K); out[i] = np.stack([np.interp(t, a, p[:, c]) for c in range(3)], 1)
    return out


# ------------------------------------------------------------------ cards
class Cards:
    def __init__(self): self.parts = []; self.n = 0

    def add(self, V, N, T, uv, D, I, prio=0.):
        self.parts.append((V, N, T, uv, D, I + self.n, prio)); self.n += len(V)

    def cards(self, paths, width, tiles, rng, depth=1., taper=.5, root=.6, twist=.3, cols=2, bend=0., tint=None, along=(0, 1), cover=1., prio=1., shade=None, nrm=None, flip=True, fade=.0):
        n, K, _ = paths.shape; T = tangents(paths); O = outward(paths) if nrm is None else nrm
        s = np.linspace(0, 1, K)
        W = np.broadcast_to(np.asarray(width, float), (n,))[:, None] * (lerp(root, 1, ss(0, .25, s)) * lerp(1, taper, ss(.4, 1, s)))[None]
        dep = np.broadcast_to(np.asarray(depth, float), (n,)); pr = np.broadcast_to(np.asarray(prio, float), (n,))
        for i in range(n):
            B = norm(np.cross(T[i], O[i])); F = norm(np.cross(B, T[i]))
            a = rng.normal(0, twist) + rng.normal(0, twist * .5) * s
            B2 = B * np.cos(a)[:, None] + F * np.sin(a)[:, None]
            u = np.linspace(-1, 1, cols)
            V = paths[i][:, None] + B2[:, None] * (u[None, :, None] * W[i][:, None, None] * .5) + F[:, None] * ((1 - u ** 2) * bend)[None, :, None] * W[i][:, None, None]
            u0, v0, u1, v1 = tile(tiles[rng.integers(len(tiles))] if isinstance(tiles, (list, tuple)) else tiles)
            uu = (u + 1) / 2
            if flip and rng.random() < .5: uu = 1 - uu
            uv = np.stack(np.broadcast_arrays(u0 + uu[None] * (u1 - u0), (v1 - s * (v1 - v0))[:, None]), -1)
            sh = O[i] if shade is None else shade[i]
            NN = norm(sh[:, None] + B2[:, None] * u[None, :, None] * .35)
            t = rng.random() if tint is None else tint[i]
            D = np.stack(np.broadcast_arrays(lerp(along[0], along[1], s)[:, None], np.full((K, cols), dep[i]) * lerp(.8, 1, s)[:, None], t, (cover * lerp(1 - fade, 1, ss(0, .2, s)))[:, None]), -1)
            r, c = np.meshgrid(np.arange(K - 1), np.arange(cols - 1), indexing='ij'); q = (r * cols + c).ravel()
            I = np.r_[np.c_[q, q + cols, q + 1], np.c_[q + 1, q + cols, q + cols + 1]]
            self.add(V.reshape(-1, 3), NN.reshape(-1, 3), np.repeat(T[i], cols, 0), uv.reshape(-1, 2), D.reshape(-1, 4), I, pr[i] + rng.random() * .5)

    def cap(self, S, thick, flow, inset=.008):
        """A close opaque layer over the scalp."""
        H = gnm.head(); f = fields.hairline(H.V, *S.hl) - inset
        ok = H.g('skin_exterior') & ~H.g('ears') & (f > -.004)
        T = simplify(S.V, H.T[ok[H.T].all(1)], 900); u, T = submesh(T)
        V, N, ff = S.V[u], S.N[u], f[u]
        be = np.unique(boundary_edges(T)); ff = np.minimum(ff, cKDTree(V[be]).query(V)[0] - .003)
        th = thick(V) if callable(thick) else np.full(len(V), thick)
        V2 = V + N * (.001 + th * ss(0, .03, ff))[:, None]
        r = V - C0; u0, v0, u1, v1 = tile('solid')
        uv = np.c_[u0 + .005 + np.clip(.5 + r[:, 0] * 5, 0, 1) * (u1 - u0 - .01), v1 - .01 - np.clip((.15 - r[:, 2] - r[:, 1] * .6) / .35, 0, 1) * (v1 - v0 - .02)]
        D = np.c_[np.full(len(V), .3), .35 + .2 * ss(0, .03, ff), np.full(len(V), .3), .2 + .8 * ss(-.003, .012, ff)]
        self.add(V2, N, norm(flow(V2, N, .3)), uv, D, T, -1)
        self.occ = (V2, T)

    def done(self):
        # ordered so that the first part of the list is a thinner but complete version
        rng = np.random.default_rng(0)
        parts = sorted(self.parts, key=lambda p: -9 if p[6] < 0 else rng.random() + .25 * int(p[6])); off = np.cumsum([0] + [len(p[0]) for p in parts])
        cat = lambda i: np.concatenate([p[i] for p in parts])
        I = np.concatenate([p[5] - p[5].min() + o for p, o in zip(parts, off)])
        cnt = np.cumsum([len(p[5]) for p in parts]); pr = np.array([p[6] for p in parts])
        return dict(V=cat(0), N=cat(1), T=cat(2), uv=cat(3), D=cat(4), I=I, cnt=cnt, pr=pr, occ=getattr(self, 'occ', None))


def depth_of(allp, paths, r=.02):
    """How exposed each point is: 1 on the outside of the mass."""
    flat = allp.reshape(-1, 3); tree = cKDTree(flat); q = paths.reshape(-1, 3); O = outward(q)
    out = np.ones(len(q))
    nb = tree.query_ball_point(q, r)
    for i, l in enumerate(nb):
        if len(l) < 2: continue
        d = (flat[l] - q[i]) @ O[i]; out[i] = 1 - np.clip((d > .004).sum() / max(len(l), 8) * 2.2, 0, 1)
    return out.reshape(paths.shape[:2])


# ------------------------------------------------------------------ styles
def V3(x, y, z): return np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)
def az(P): return np.arctan2(P[..., 0], P[..., 2] - .02)


def feathered(S, rng, o):
    """Medium men's cut of the eighties: parted well to one side, swept across the brow and back over the ears."""
    part = o.get('part', -.035); C = Cards()
    def flow(P, N, s):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        side = np.tanh((x - part) / .01)
        top = ss(.325, .37, y); fr = ss(-.01, .09, z); bk = ss(.0, -.06, z)
        broad = ss(-.2, .6, side)
        # the broad side sweeps across and forward, then falls; the narrow side goes back and down
        tx = side * lerp(.8, 1.3, broad) * lerp(1, .4, bk)
        tz = lerp(lerp(-.9, -.6, broad), lerp(-.6, .3, broad), fr * (1 - ss(.2, .7, s)))
        ty = .1 - .9 * s
        sx = np.sign(x) * .05; sy = -1.; sz = lerp(-.55, -.15, bk)
        f = norm(V3(lerp(sx, tx, top), lerp(sy, ty, top), lerp(sz, tz, top)))
        # behind the parting everything radiates from the crown
        r = P - np.array([-.01, .40, -.035]); r = r * [1, .3, 1]
        return norm(lerp(f, norm(r + [0, -.03, 0]), (ss(.03, -.03, z) * ss(.3, .36, y))[..., None]))
    def length(P):
        y, z = P[:, 1], P[:, 2]
        return (.085 + .05 * ss(.32, .38, y) + .045 * ss(.02, .1, z) * ss(.34, .37, y) + .01 * ss(-.02, -.08, z)) * o.get('len', 1) * rng.uniform(.8, 1.15, len(P))
    def thick(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        swoop = np.exp(-(((P - [.02, .385, .09]) / [.05, .03, .05]) ** 2).sum(-1))
        return (.007 + .008 * ss(.33, .39, y) + .014 * swoop) * (1 - .4 * ss(-.03, -.09, z))
    C.cap(S, lambda P: thick(P) * .8, flow)
    def clear(p, s):
        p = p.copy(); ax = np.abs(p[:, 0])
        fr = (p[:, 2] > .05) & (ax < .072)
        lim = o.get('brow', .343) + .015 * ss(.01, -.04, p[:, 0]) - .03 * ss(.05, .072, ax)
        p[:, 1] = np.where(fr, np.maximum(p[:, 1], lim), p[:, 1])
        e = np.exp(-(((p - [0, .28, .015]) * [0, 1, 1] / [1, .035, .03]) ** 2).sum(1))
        p[:, 0] = np.sign(p[:, 0]) * np.maximum(ax, lerp(0, o.get('ear', .09), ss(.2, .7, e)))
        # no further back than a hand's width off the skull
        r = p - C0; d = np.linalg.norm(r, axis=1); mx = .128 + .01 * ss(0, .08, r[:, 2])
        k = np.where((r[:, 1] > -.02) & (d > mx), mx / d, 1); return C0 + r * k[:, None]
    for cnt, h, w, tl, dep, pr in ((240, .4, .026, ['dense', 'dense2'], .3, 0), (280, .8, .022, ['clump', 'clump2', 'dense2'], .65, 1), (240, 1.1, .017, ['clump', 'clump2'], 1., 2), (60, 1.2, .02, ['wisp', 'wisp2'], 1., 3)):
        P, N, e = S.roots(cnt, rng, inset=.002)
        vol = lambda s, Q, h=h: thick(Q) * h * ss(0, .3, s) * (1 - .5 * ss(.6, 1, s))
        G = grow(S, P, N, flow, length(P), 10, rng, vol, grav=.55, stiff=.6, lift=.35, jit=.07, hug=.35, extra=clear)
        G, j = clump(G, cnt // 6, .6, rng)
        G = wave(relax(G), .004, .12, rng, phase=j * 1.7, twist=.5)
        G = resample(clear(G.reshape(-1, 3), 1).reshape(G.shape), 9)
        tint = (np.sin(j * 12.9898) * 43758.5453) % 1
        C.cards(G, w * rng.uniform(.8, 1.2, cnt), tl, rng, depth=dep, taper=.4, twist=.25, cols=2, prio=pr, along=(.1, 1), tint=tint, fade=.4)
    # cover the parting and the crown
    P, N, e = S.roots(160, rng, inset=.004, where=lambda P: P[:, 1] > .36)
    G = grow(S, P, N, lambda Q, N, s: norm(flow(Q, N, s) + [.3, 0, -.8]), .08, 6, rng, lambda s, Q: thick(Q) * .7, grav=.2, lift=.2, jit=.15, hug=.8, extra=clear)
    C.cards(G, .03, ['dense', 'dense2'], rng, depth=.75, prio=1, along=(.3, .7), root=1.)
    P, N, e = S.roots(90, rng, inset=-.002, depth=.008)
    G = grow(S, P, N, flow, .03, 4, rng, lambda s, Q: .004 * s, grav=.2, lift=.3, jit=.2, extra=clear)
    C.cards(G, .014, ['edge', 'wisp2'], rng, depth=.6, prio=3, along=(0, .5))
    return C.done()


def envelope(S, o):
    """The outer surface of a full head of hair, as a radius about the vertical axis by angle and height."""
    k = o.get('vol', 1.)
    # half width, depth behind and reach in front of the axis, by height
    Y = np.array([.10, .15, .20, .25, .30, .35, .39, .42, .445, .46])
    X = np.array([.105, .122, .13, .128, .124, .12, .112, .096, .065, .0])
    Bk = np.array([.10, .115, .13, .14, .145, .145, .135, .115, .08, .0])
    Fr = np.array([.08, .09, .10, .105, .115, .13, .14, .125, .09, .0])
    def R(th, y):
        x, b, f = (np.interp(y, Y, A) for A in (X, Bk, Fr))
        c, s_ = np.cos(th), np.sin(th); z = np.where(c > 0, f, b)
        return 1 / np.sqrt((s_ / np.maximum(x, 1e-3)) ** 2 + (c / np.maximum(z, 1e-3)) ** 2) * k
    return R


def volume(S, rng, o):
    """Big eighties hair: lifted off the crown, swept back from the face and falling in loose waves to the shoulders."""
    C = Cards(); frizz = o.get('frizz', 0); R = envelope(S, o); zc = .0
    end = o.get('end', .135)
    def flow(P, N, s):
        side = np.tanh((P[..., 0] - .01) / .02)
        return norm(V3(side * .8, .3 - P[..., 1] * 0 - .6 * s, -1.))
    def thick(P): return .012 + .012 * ss(.30, .40, P[..., 1])
    C.cap(S, thick, flow)

    def guides(P, N, h, K=18, lenk=1.):
        n = len(P); th0 = np.arctan2(P[:, 0], P[:, 2] - zc); r0 = np.hypot(P[:, 0], P[:, 2] - zc)
        # no hard parting: locks near the middle cross over one another
        px = np.where(P[:, 2] > .03, P[:, 0] - .012 + rng.normal(0, .01, n), P[:, 0])
        sg = np.where(px >= 0, 1., -1.)
        a0 = np.arctan2(P[:, 0], P[:, 2] - zc) * sg
        # where each lock ends up around the head: front locks sweep back beside the face
        a1 = np.clip(lerp(1.02, 3.1, (np.maximum(a0, 0) / np.pi) ** .8) + rng.normal(0, .1, n), .98, 3.14)
        a1 = np.where(a0 > 1.6, a0 + rng.normal(0, .08, n), a1)
        over = (np.abs(P[:, 0]) < .035) & (P[:, 1] > .35) & (rng.random(n) < .7)
        yend = end + rng.normal(0, .015, n) + .02 * ss(1.8, 1.2, a1) + (1 - lenk) * .2
        lift = (.015 + .04 * ss(.33, .38, P[:, 1]) * ss(2.4, .0, a0)) * h * o.get('lift', 1.)
        out = np.zeros((n, K, 3)); t = np.linspace(0, 1, K)
        for i in range(n):
            # rise off the root, arc over, then fall
            y0 = P[i, 1]; ytop = y0 + lift[i]
            up = .22
            fall = ((t - up) / (1 - up)).clip(0, 1)
            yy = np.where(t < up, y0 + (ytop - y0) * np.sin(t / up * np.pi / 2), ytop + (yend[i] - ytop) * fall ** lerp(1.6, 1.1, ss(.5, 1.5, a0[i])))
            aa = lerp(a0[i], a1[i], ss(0, .4, t) ** .6)
            th = sg[i] * aa
            env = R(th, np.minimum(yy, .45))
            # inner layers lie nearer the head
            base = np.minimum(r0[i], env)
            rr = lerp(r0[i], lerp(np.maximum(base, env * .72), env, h), ss(0, .3, t))
            # the crown closes over the top
            out[i] = np.c_[np.sin(th) * rr, yy, zc + np.cos(th) * rr]
            if over[i]:
                # up and straight back over the crown, then down the back
                ang = np.arctan2(P[i, 2] - zc, P[i, 1] - .30) ; a_ = lerp(ang, -1.9, ss(0, .6, t))
                rad = np.hypot(P[i, 2] - zc, P[i, 1] - .30) + (.012 + .03 * h) * ss(0, .25, t) * o.get('lift', 1.)
                q = np.c_[P[i, 0] * (1 + 1.5 * t), .30 + np.cos(a_) * rad, zc + np.sin(a_) * rad * 1.1]
                q[:, 1] -= np.maximum(t - .55, 0) / .45 * max(q[-1, 1] - yend[i], 0)
                out[i] = q
            out[i, 0] = P[i]
            out[i, :4] = lerp(P[i] + N[i] * np.linspace(0, .03, 4)[:, None] * h, out[i, :4], np.linspace(0, 1, 4)[:, None] ** .7)
        return out

    def settle(G, gap=.006):
        n, K, _ = G.shape; Q = S.push(G[:, 1:].reshape(-1, 3), gap)
        # nothing hangs in front of the face
        k = ss(.05, .09, Q[:, 2]) * ss(.365, .34, Q[:, 1]); lim = .082 * k
        Q[:, 0] = np.where(np.abs(Q[:, 0]) < lim, np.where(Q[:, 0] < 0, -1, 1) * lim, Q[:, 0])
        G = G.copy(); G[:, 1:] = Q.reshape(n, K - 1, 3); return G

    spec = ((130, .35, .055, ['dense', 'dense2'], .3, 0, .006), (170, .7, .046, ['clump', 'clump2', 'dense2'], .65, 1, .010), (190, 1., .038, ['clump', 'clump2', 'dense2', 'wave'], 1., 2, .013), (70, 1.08, .04, ['wisp', 'fly'], 1., 3, .018))
    if frizz: spec = ((130, .5, .055, ['dense', 'curl'], .3, 0, .012), (180, .9, .05, ['curl', 'frizz'], .7, 1, .02), (200, 1.2, .045, ['frizz', 'curl'], 1., 2, .025), (110, 1.35, .05, ['fuzz', 'frizz'], 1., 3, .03))
    for cnt, h, w, tl, dep, pr, amp in spec:
        P, N, e = S.roots(cnt, rng, inset=.003)
        G = guides(P, N, h, lenk=1 - .35 * frizz)
        if frizz:
            # blown out stiff in every direction, worst on one side
            t = np.linspace(0, 1, G.shape[1])[None, :, None]
            side = (.6 + .6 * ss(-.05, .08, P[:, 0]))[:, None, None]
            burst = norm(outward(G[:, :1]) + rng.normal(0, .35, (cnt, 1, 3)) + [0, .5, 0])
            G = lerp(G, G[:, :1] + burst * t * rng.uniform(.08, .17, (cnt, 1, 1)), (.55 * side).clip(0, .9) * frizz)
            G = G + outward(G) * .03 * t
        G = settle(relax(G, 3))
        G, j = clump(G, cnt // 4, .55 * (1 - .5 * frizz), rng)
        th = np.arctan2(G[:, 10, 0], G[:, 10, 2])
        ph = th * 4 + G[:, 10, 1] * 40 + rng.normal(0, .6, cnt)
        G = wave(G, amp * rng.uniform(.7, 1.3, cnt), .12 if not frizz else .05, rng, phase=ph, start=.2, twist=.6, grow_=1.5)
        G = resample(settle(G, .004), 12)
        tint = (np.sin(j * 12.9898 + h) * 43758.5453) % 1
        C.cards(G, w * rng.uniform(.8, 1.25, cnt), tl, rng, depth=dep, taper=.55, root=.5, twist=.35 + .5 * frizz, cols=3 if pr == 2 else 2, bend=.12, prio=pr, along=(.05, 1), tint=tint, fade=.5)
    # shorter locks over the crown give it body
    P, N, e = S.roots(120, rng, inset=.0, where=lambda P: P[:, 1] > .35)
    G = guides(P, N, 1.05 if not frizz else 1.3, lenk=.3)[:, :10]
    G = resample(wave(settle(relax(G, 2)), .006, .1, rng), 8)
    C.cards(G, .03, ['clump', 'clump2', 'short2'] if not frizz else ['frizz', 'curl'], rng, depth=1., taper=.5, prio=2, along=(.1, .6))
    # a soft hairline, and locks that frame the temples
    P, N, e = S.roots(200, rng, inset=-.004, depth=.012, where=lambda P: P[:, 2] > .0)
    G = resample(settle(guides(P, N, .5)[:, :7], .003), 6)
    C.cards(G, .016, ['edge', 'short2', 'wisp2'], rng, depth=.7, prio=1, along=(.1, .5), fade=.6, root=.8)
    if not frizz:
        P, N, e = S.roots(50, rng, inset=-.003, depth=.015, where=lambda P: (np.abs(P[:, 0]) > .05) & (P[:, 1] < .35) & (P[:, 2] > .02))
        G = guides(P, N, .8, lenk=.6); G[..., 2] += .012 * np.linspace(0, 1, G.shape[1])[None, :]
        G = resample(wave(settle(relax(G, 2), .004), .008, .1, rng), 10)
        C.cards(G, .022, ['clump2', 'wisp', 'clump'], rng, depth=.9, prio=1, along=(.1, 1), fade=.5)
    return C.done()


def under_hat(S, rng, o):
    """What shows of the hair inside a helmet: a little at the brow and nothing that pokes through."""
    C = Cards(); flow = lambda P, N, s: norm(V3(np.full(P.shape[:-1], .5), -.6, .3))
    C.cap(S, .002, flow)
    P, N, e = S.roots(60, rng, inset=0, depth=.02, where=lambda P: P[:, 2] > .06)
    G = grow(S, P, N, flow, .025, 4, rng, lambda s, Q: .002, grav=.3, lift=.1, hug=.8)
    C.cards(G, .014, ['short', 'edge'], rng, depth=.6, along=(.2, .6))
    return C.done()


STYLES = dict(feathered=feathered, volume=volume, hat=under_hat)


def make(spec, V, J, G, bodies, c):
    o = c['look']; S = Scalp(V, collider(G, bodies, c['graft']), o.get('recede', 0), o.get('low', 0), o.get('soft', 0))
    out = {'sets': {}}
    for k, st in spec.items():
        st = dict(st); fn = STYLES[st.pop('style')]
        if k == 'hat': S.body, keep = None, S.body
        m = fn(S, np.random.default_rng(st.get('seed', 7)), st)
        if k == 'hat': S.body = keep
        m['V'] = G['place'](m['V']) + G['E']
        if m['occ'] is not None and k == 'main': out['occ'] = (G['place'](m['occ'][0]) + G['E'], m['occ'][1])
        m['spec'] = st; out['sets'][k] = m
    return out


def pack(pk, hair, origin, q16, i8, u8):
    res = {}
    for k, m in hair['sets'].items():
        st = m['spec']; V = m['V']
        assert len(V) < 65536, len(V)
        # hair below the jaw follows the neck and shoulders in part
        y = V[:, 1] - origin[1]; hang = ss(-.06, -.2, y) * st.get('hang', .7)
        w = np.c_[1 - hang, hang * .5]
        lo = int(m['cnt'][np.searchsorted(m['cnt'], m['cnt'][-1] * st.get('lo', .45))]) * 3
        res[k] = dict(p=pk.add(delta(q16(V - origin))), nr=pk.add(planar(i8(m['N']), 'i1')), t=pk.add(planar(i8(m['T']), 'i1')), uv=pk.add(delta(np.round(m['uv'] * 32767))),
                      d=pk.add(planar(u8(m['D']), 'u1')), w=pk.add(planar(u8(w), 'u1')), i=pk.add(delta(m['I'].ravel())), lo=lo,
                      c=r4(lin(hexc(st['c']))), c2=r4(lin(hexc(st.get('c2', st['c'])))), par=st.get('par', [.45, 1., .6, .3]), sway=st.get('sway', 1.))
        print('  hair', k, len(V), 'verts', len(m['I']), 'tris')
    return res
