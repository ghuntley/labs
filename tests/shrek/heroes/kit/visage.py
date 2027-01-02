"""Teeth, tongue, lashes, brows and painted skin for a Person."""
import math, numpy as np
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy import sparse, ndimage
from sdf import *
from geo import *
import mh
from mh import NB, LM
from person import Person, sample, skin_tex, rigid_fit
from cards import card, tile_uv


# ------------------------------------------------------------------ mouth
def arch_of(P, lower=False):
    """Centre line of the dental arch (left half, front to back) from the fitted teeth helper."""
    B = P.B; p = mh.proxy('teeth/teeth_base')
    if not hasattr(B, '_teeth'):
        n, lab = connected_components(adjacency(len(p['refs']), p['T']), directed=False)
        cnt = np.bincount(lab); X = p['v0']
        ids = [i for i in range(n) if cnt[i] < 500]
        C = np.array([X[lab == i].mean(0) for i in ids]); ext = np.array([np.ptp(X[lab == i], 0) for i in ids])
        low = np.array([np.isin(p['refs'][lab == i][:, 0], B.groups['helper-lower-teeth']).mean() > 0.5 for i in ids])
        B._teeth = (p, lab, ids, low)
    p, lab, ids, low = B._teeth
    X = mh.fit(p, P.v, P.hk)
    C = np.array([X[lab == i].mean(0) for i, l in zip(ids, low) if l == lower]); E = np.array([np.ptp(X[lab == i], 0) for i, l in zip(ids, low) if l == lower])
    k = C[:, 0] > 0; C, E = C[k], E[k]; o = np.argsort(np.arctan2(C[:, 0], C[:, 2] - C[:, 2].min() + 0.01 * P.hk))
    return C[o], E[o]


def dentition(P, n=7, col='#e6dcc6', gum='#8e4446', size=1.0, width=1.04, jitter=0.0, seed=1, keep=7, gap=0.0, drop=0.0, lift=0.0, back=0.0, wide=1.0, square=0.6, lsize=0.85, skip=(), canine=0.0, detail=1):
    """Stylised teeth laid along the person's own dental arch. n teeth per quarter."""
    rng = np.random.default_rng(seed); out = []; k = P.hk
    for lower in (False, True):
        C, E = arch_of(P, lower)
        C = C[:max(keep, 4)]
        front = C[0] * [0, 1, 1] + [0, 0, 0.001 * k]
        path = resample(spline(np.concatenate([[front], C]), per=8), 60)
        for _ in range(12): path[1:-1] = 0.5 * path[1:-1] + 0.25 * (path[:-2] + path[2:])
        ctr = A([0, path[:, 1].mean(), path[-1, 2]])
        path = ctr + (path - ctr) * [wide, 1, 1] - [0, 0, back * k]
        path[:, 1] += (-drop if not lower else lift) * k
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); tot = L[-1]
        at = lambda d: np.stack([np.interp(d, L, path[:, c]) for c in range(3)], -1)
        sz = np.array(([1.25, 0.95, 1.0] if not lower else [0.85, 0.9, 1.0]) + [1.0] * n)[:n]
        ed = np.concatenate([[0], np.cumsum(sz)]) / sz.sum() * tot
        h0 = 0.0105 * k * size * (lsize if lower else 1); row = -1 if lower else 1; parts = []
        def fr(d):
            p = at(d); t = unit(at(min(d + tot * 0.03, tot)) - at(max(d - tot * 0.03, 0))); t = unit(t * [1, 0, 1]); o = np.cross([0, 1, 0], t)
            if o @ (p - ctr) < 0: o = -o
            return p, t, o
        for i in range(n):
            if (lower, i) in skip: continue
            d = (ed[i] + ed[i + 1]) / 2; tw = (ed[i + 1] - ed[i]) * (1 - gap) * width
            p, t, o = fr(d); up = A([0, row, 0])
            h = h0 * (1 + jitter * rng.uniform(-1, 1)) * (1.0 if i < 3 else 0.85) * (1 + (canine if i == 2 else 0))
            dp = tw * (0.55 if i < 3 else 0.9)
            tip = p - up * h * (0.42 + (canine * 0.6 if i == 2 else 0)) + o * jitter * h * rng.uniform(-0.3, 0.3)
            root = p + up * h * 0.75 - o * h * 0.12
            fine = detail and i < 4
            seg = 10 if fine else 6; ts = np.array([0, 0.35, 0.65, 0.85, 0.96, 1.0]) if fine else np.array([0, 0.6, 0.9, 1.0])
            Cc = root + (tip - root) * ts[:, None]
            prof = (0.78 + 0.22 * sstep(0, 0.6, ts)) * (1 - 0.22 * ts ** 8)
            if i == 2: prof = prof * (1 - (0.25 + canine) * ts ** 3)
            a = (np.arange(seg) + 0.5) / seg * TAU; sec = np.stack([np.cos(a), np.sin(a)], 1); sec = np.sign(sec) * np.abs(sec) ** square
            G = Cc[:, None] + t * (sec[None, :, :1] * tw * 0.5 * prof[:, None, None]) + o * (sec[None, :, 1:] * dp * 0.5 * (prof * (1 - 0.5 * ts * (i < 3)))[:, None, None])
            tm = grid(G, close_u=True, cap1=True).outward(Cc.mean(0)); tm.paint(col, 'teeth')
            tm.tint(hexc(col) * [0.92, 0.82, 0.66], (1 - sstep(0.2, 0.8, tm['t'])) * 0.8)
            tm.a['ao'] = mix(0.55, 1.0, sstep(0.25, 0.8, tm['t'])) * (1 - 0.55 * (i / n) ** 1.3) * (0.85 if lower else 1)
            parts.append(tm)
        ds = np.linspace(0, tot, 14); F = [fr(d) for d in ds]
        gp = np.array([p - o * h0 * 0.1 + [0, row * h0 * 0.7, 0] for p, t, o in F]); gp[0, 0] = 0
        gm = sweep(gp, h0 * 0.32, 6, up=(0, 1, 0), ry=h0 * 0.36, caps=(False, True)).paint(gum, 'mouth'); gm.a['ao'] = 0.6 - 0.3 * gm['t']
        parts.append(gm)
        # a dark backing so gaps between and behind the teeth never show through
        bk = np.array([p - o * h0 * 0.45 for p, t, o in F]); bk[0, 0] = 0
        G = np.stack([bk - [0, row * h0 * 0.3, 0], bk + [0, row * h0 * 1.6, 0]])
        bm = grid(G).outward(ctr).paint('#3a1414', 'mouth'); bm.a['ao'] = np.full(len(bm), 0.3); parts.append(bm)
        out.append(P.ride(join(parts).both(), 1.0 if lower else 0.0))
    return join(out)


def tongue(P, col="#a8505a", out=1.0, sink=0.0):
    m = P.fitted('tongue/tongue01', only=['jawOpen', 'jawFwd', 'mouth'])
    c = m.v.mean(0); m.v = c + (m.v - c) * [0.85, 0.8, 0.9] - [0, (0.004 + sink) * P.hk, (0.004 + sink) * P.hk]
    m.paint(col, 'mouth'); z = m.v[:, 2]; t = (z - z.min()) / np.ptp(z)
    m.a['ao'] = 0.25 + 0.6 * t; k = P.hk; w = t ** 1.5
    m.k['tongueUp'] = np.outer(w, [0, 0.012 * k, 0.002 * k])
    m.k['tongueOut'] = np.outer(0.3 + 0.7 * t, [0, 0.004 * k, 0.03 * k * out])
    return m


# ------------------------------------------------------------------ eyes
def lid_rim(P, side=1):
    """Ordered vertex ids around the left eye opening: (upper inner->outer, lower inner->outer)."""
    B = P.B
    if not hasattr(B, '_rim'):
        sock = P.region('socket'); head = P.region('head')
        vs = np.zeros(len(B.v), bool); vs[B.T[sock].ravel()] = True; vh = np.zeros(len(B.v), bool); vh[B.T[head].ravel()] = True
        T = B.T[head]; e = boundary(T); e = e[vs[e[:, 0]] & vs[e[:, 1]] & (B.v[e[:, 0], 0] > 0)]
        L = loops_from(e); q = B.v[L]
        i0, i1 = q[:, 0].argmin(), q[:, 0].argmax(); L = np.roll(L, -i0); j = (i1 - i0) % len(L)
        a, b = L[:j + 1], np.concatenate([L[:1], L[:j - 1:-1]])
        if B.v[a, 1].mean() < B.v[b, 1].mean(): a, b = b, a
        B._rim = (a, b)
    a, b = B._rim
    return (a, b) if side > 0 else (B.mirror[a], B.mirror[b])


def loops_from(e):
    nxt = dict(zip(e[:, 0].tolist(), e[:, 1].tolist())); s, c = nxt.popitem(); L = [s]
    while c != s and c in nxt: L.append(c); c = nxt.pop(c)
    return np.array(L)


def on_rim(P, m, ids, wts):
    """Attach card vertices to rim vertices. ids, wts: (n, 2)."""
    for n, D in P.K.items():
        d = (D[ids] * wts[..., None]).sum(1)
        if np.abs(d).max() > 1e-6: m.k[n] = d
    return m.bind('head')


def rim_samples(P, ids, k):
    C = P.v[ids]; L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); s = np.linspace(0, L[-1], k)
    j = np.clip(np.searchsorted(L, s, 'right') - 1, 0, len(ids) - 2)
    f = (s - L[j]) / np.maximum(L[j + 1] - L[j], 1e-9)
    return C[j] * (1 - f[:, None]) + C[j + 1] * f[:, None], np.stack([ids[j], ids[j + 1]], 1), np.stack([1 - f, f], 1)


def lid_margin(P, side=1, k=15):
    """The visible edge of each lid: dict(up=(points, ids, wts), lo=...)."""
    key = ('margin', side, k)
    cache = P.__dict__.setdefault('_cache', {})
    if key in cache: return cache[key]
    c, r = P.eye(side); S = surf(P); up_ids, lo_ids = lid_rim(P, side)
    x0, x1 = P.v[up_ids[0], 0], P.v[up_ids[-1], 0]; y0, y1 = P.v[up_ids[0], 1], P.v[up_ids[-1], 1]
    out = {}
    xs = np.linspace(x0, x1, k + 2)[1:-1]; xs = np.concatenate([[x0], xs, [x1]])
    ym = np.interp(np.linspace(0, 1, len(xs)), [0, 1], [y0, y1])
    steps = np.linspace(-0.15, 0.9, 60) * r
    for nm, sg, ids in (('up', 1, up_ids), ('lo', -1, lo_ids)):
        G = np.stack([np.repeat(xs, 60), (ym[:, None] + sg * steps[None]).ravel(), np.full(len(xs) * 60, c[2] + r * 3)], 1)
        t, i, bc = raycast(S.m, G, (0, 0, -1)); t = np.where((t < 0) | (t > r * 3), 1e9, t).reshape(len(xs), 60)
        # first solid sample after the opening
        open_ = t > 1e8; first = np.where(open_.any(1), 60 - np.argmax(open_[:, ::-1], 1), 0); first = np.minimum(first + 2, 59)
        rows = np.arange(len(xs)) * 60 + first
        Q = G[rows] - [0, 0, 1] * np.minimum(t.ravel()[rows], r * 3)[:, None]
        bad = ~open_.any(1) | (t.ravel()[rows] > 1e8)
        R, _, _ = rim_samples(P, ids, len(xs)); Q[bad] = R[bad]
        for _ in range(2): Q[1:-1] = 0.5 * Q[1:-1] + 0.25 * (Q[:-2] + Q[2:])
        # bind to nearby skin on the same lid
        cand = np.where((np.linalg.norm(P.v[:NB] - c, axis=1) < r * 2.2) & P.vregion('head')[:NB])[0]
        F = face_fields(P); cand = cand[(F['dup'][cand] <= F['dlo'][cand]) if sg > 0 else (F['dlo'][cand] <= F['dup'][cand])]
        d, j = cKDTree(P.v[cand]).query(Q, k=3); w = 1 / (d + r * 0.03); w /= w.sum(1, keepdims=True)
        out[nm] = (Q, cand[j], w)
    cache[key] = out
    return out


def lashes(P, length=0.75, col='#1a100c', lower=0.3, curl=0.5, flare=0.5, reps=2, liner=1.0):
    """Lash cards along both lids. Returns (soft cards, solid liner)."""
    cards, lines = [], []
    for side in (1, -1):
        c, r = P.eye(side); M = lid_margin(P, side)
        for nm, sg, ln in (('up', 1, length), ('lo', -1, length * lower)):
            if ln <= 0: continue
            Q, I, Wt = M[nm]; sl0 = slice(1, -1) if sg > 0 else slice(3, -1); Q, I, Wt = Q[sl0], I[sl0], Wt[sl0]
            k = len(Q); u = np.linspace(0, 1, k)
            rad = unit(Q - c); root = Q - [0, sg * r * 0.04, r * 0.03]
            L = r * ln * (0.35 + 0.65 * np.sin(np.pi * np.clip(u * 0.8 + 0.08, 0, 1)) ** 0.7) * (1 - flare * 0.5 + flare * u)
            fan = np.outer((u - 0.35) * 0.8 * side, [1, 0, 0])
            d1 = unit(np.outer(np.ones(k), [0, sg * 0.25, 1.0]) + fan); d2 = unit(np.outer(np.ones(k), [0, sg * curl * 1.8, 0.6]) + fan * 1.3)
            mid = root + d1 * L[:, None] * 0.5; tip = mid + d2 * L[:, None] * 0.55
            G = np.stack([root, mid, tip])
            cuts = np.linspace(0, k - 1, reps + 1).round().astype(int)
            for q in range(reps):
                sl = slice(cuts[q], cuts[q + 1] + 1); g = G[:, sl]; n = g.shape[1]
                uu, vv = np.meshgrid(np.linspace(0, 1, n), [0.03, 0.5, 1])
                m = grid(g); m.a['uv1'] = tile_uv('lash', uu, vv).reshape(-1, 2); m.a['n'] = unit(np.tile(rad[sl], (3, 1)) + [0, 0.3, 0.5])
                m.paint(col, 'plain'); m.a['ao'] = np.full(len(m), 0.8)
                cards.append(on_rim(P, m, np.tile(I[sl], (3, 1)), np.tile(Wt[sl], (3, 1))))
            if liner and sg > 0:
                th = r * 0.05 * liner * (0.35 + 0.9 * np.sin(np.pi * np.clip(u * 0.75 + 0.1, 0, 1)))
                m = sweep(Q + [0, -r * 0.01, -r * 0.01], th, 4, caps=False).paint(col, 'plain')
                lines.append(on_rim(P, m, np.repeat(I, 4, 0), np.repeat(Wt, 4, 0)))
    return join(cards), join(lines)


def wetline(P, col='#b98078'):
    """A thin glossy meniscus where the lower lid meets the eye."""
    out = []
    for side in (1, -1):
        c, r = P.eye(side); Q, I, Wt = lid_margin(P, side)['lo']; Q, I, Wt = Q[2:-2], I[2:-2], Wt[2:-2]
        rad = unit(Q - c); P0 = c + rad * (r * 1.03) + [0, r * 0.03, 0]
        th = r * 0.04 * np.sin(np.pi * np.linspace(0.05, 0.95, len(Q)))
        m = sweep(P0, th, 4, caps=False).paint(col, 'gloss'); m.a['ao'] = np.full(len(m), 0.75)
        out.append(on_rim(P, m, np.repeat(I, 4, 0), np.repeat(Wt, 4, 0)))
    return join(out)


# ------------------------------------------------------------------ surface helpers on the face
class Surf:
    """Queries against the outer skin of the head."""
    def __init__(self, P, sel=None):
        self.P = P; B = P.B
        if sel is None: sel = P.region('head') & (P.mask('ears')[B.T].mean(1) < 0.5)
        self.N = P.normals(); self.m = Mesh(P.v[:NB], B.T[sel]); self.T = self.m.f
        bc = np.array([[1, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5], [1 / 3, 1 / 3, 1 / 3]])
        self.S = (self.m.v[self.T][:, None] * bc[None, :, :, None]).sum(2).reshape(-1, 3)
        self.SN = unit((self.N[self.T][:, None] * bc[None, :, :, None]).sum(2).reshape(-1, 3))
        self.tree = cKDTree(self.S); self.top = self.S.max(0); self.bot = self.S.min(0)

    def cast(self, o, d):
        o, d = np.broadcast_arrays(np.atleast_2d(o).astype(float), unit(d))
        t, i, bc = raycast(self.m, o, d); hit = o + d * np.maximum(t, 0)[:, None]; n = unit(at_hit(self.m, self.N, i, bc))
        miss = t < 0
        if miss.any(): hit[miss], n[miss] = self.near(o[miss] + d[miss] * np.linalg.norm(o[miss] - self.S.mean(0), axis=1)[:, None])
        return hit, n

    def front(self, xy):
        """Frontmost surface point and normal at (x, y)."""
        xy = np.atleast_2d(xy); return self.cast(np.concatenate([xy, np.full((len(xy), 1), self.top[2] + 0.1)], 1), (0, 0, -1))

    def near(self, Q):
        d, i = self.tree.query(Q, k=6); w = 1 / (d + 0.0005 * self.P.hk) ** 2; w /= w.sum(1, keepdims=True)
        return (self.S[i] * w[..., None]).sum(1), unit((self.SN[i] * w[..., None]).sum(1))


def surf(P):
    if getattr(P, '_surf', None) is None or P._surf_v is not P.v: P._surf = Surf(P); P._surf_v = P.v
    return P._surf


def brow_path(P, pts=None, n=16, lift=0.0):
    """pts: (x, y) offsets from the eye centre in natural head units, inner to outer."""
    c, r = P.eye(); k = P.hk
    if pts is None: xy = np.array([P.lm('browin'), P.lm('browmid'), P.lm('browout')])[:, :2]
    else: xy = c[:2] + A(pts) * k
    xy = spline(xy, n=n); C, N = surf(P).front(xy)
    for _ in range(3): C[1:-1, 2] = 0.5 * C[1:-1, 2] + 0.25 * (C[:-2, 2] + C[2:, 2])
    return C + N * lift * k, N


def brow_hairs(P, pts=None, w=0.004, taper=(0.8, 1.0, 0.3), count=260, length=2.4, angle=0.35, seed=0, wild=0.15):
    """Lay out the hairs of the left brow as short 2D strokes in front view."""
    rng = np.random.default_rng(seed); k = P.hk; C, N = brow_path(P, pts, 24)
    T2 = unit(np.gradient(C[:, :2], axis=0)); S2 = np.stack([-T2[:, 1], T2[:, 0]], 1)
    if S2[:, 1].mean() < 0: S2 = -S2
    H = []
    for i in range(count):
        t = rng.random() ** 1.1; j = min(int(t * 23), 22); f = t * 23 - j
        hw = w * k * np.interp(t, [0, 0.3, 1], taper); off = np.clip(rng.normal(0, 0.55), -1.2, 1.2)
        p = mix(C[j, :2], C[j + 1, :2], f) + S2[j] * off * hw
        up = mix(1.5, 0.15, sstep(0, 0.3, t)) * angle * 2 - off * 0.4 + rng.normal(0, wild)
        d = unit(T2[j] + S2[j] * up); L = w * k * length * rng.uniform(0.7, 1.3) * (0.6 + 0.5 * hw / (w * k))
        bend = -S2[j] * L * 0.12
        H.append(np.array([p - d * L * 0.35, p + d * L * 0.15 + bend * 0.3, p + d * L * 0.65 + bend]))
    P.brow = dict(C=C, N=N, w=w * k, taper=taper, hairs=np.array(H))
    return P.brow


def brows(P, pts=None, w=0.004, col='#3a2618', taper=(0.8, 1.0, 0.3), count=50, length=2.4, bushy=0.2, seed=0, angle=0.35, cw=0.35, wild=0.15, hairs=260):
    """Brows: painted into the skin by Skin, with a few raised tufts of cards. Returns soft cards (or None)."""
    B = brow_hairs(P, pts, w, taper, hairs, length, angle, seed, wild); k = P.hk; rng = np.random.default_rng(seed + 1)
    if not count: return None
    out = []; rise = w * k * (0.1 + 0.6 * bushy)
    for h in B['hairs'][rng.choice(len(B['hairs']), count, replace=False)]:
        h = h[1] + (h - h[1]) * 1.2
        base_, nn = surf(P).front(h); path = base_ + nn * np.array([[0.0003 * k], [rise + 0.0005 * k], [rise * 0.7 + 0.0005 * k]])
        u0 = rng.uniform(0.05, 0.6)
        out.append(card(path, w * k * cw, nn, 'brow', np.clip(hexc(col) * rng.uniform(0.85, 1.15), 0, 1), ao=(0.85, 1.0), u=(u0, u0 + 0.35)))
    return P.follow(join(out).both(), k=6)


def stroke_mask(Q, strokes, width, res=None):
    """Coverage of 2D strokes at points Q."""
    from PIL import Image, ImageDraw
    lo = strokes.reshape(-1, 2).min(0) - width * 4; hi = strokes.reshape(-1, 2).max(0) + width * 4
    res = res or width / 2.5; size = np.minimum(np.ceil((hi - lo) / res).astype(int) + 1, 4096); sc = (size - 1) / (hi - lo)
    im = Image.new('L', tuple(size), 0); d = ImageDraw.Draw(im); rng = np.random.default_rng(5)
    for s in strokes:
        q = (spline(s, n=6) - lo) * sc; a = int(rng.uniform(150, 255))
        for i in range(5): d.line([tuple(q[i]), tuple(q[i + 1])], fill=int(a * (1 - 0.12 * i)), width=max(1, int(round(width * sc[0] * (1 - 0.15 * i)))))
    img = ndimage.gaussian_filter(np.asarray(im, float) / 255, 0.7)
    uv = (Q - lo) / (hi - lo); ins = ((uv > 0) & (uv < 1)).all(1); out = np.zeros(len(Q))
    out[ins] = sample(img, uv[ins]); return out


# ------------------------------------------------------------------ skin
def geo_dist(P, src):
    """Distance over the skin from source vertices."""
    B = P.B
    if not hasattr(P, '_graph') or P._graph[0] is not P.v:
        e = np.unique(edges_of(B.T), axis=0); w = np.linalg.norm(P.v[e[:, 0]] - P.v[e[:, 1]], axis=1) + 1e-9
        P._graph = (P.v, sparse.coo_matrix((w, (e[:, 0], e[:, 1])), (NB, NB)).tocsr())
    return np.minimum(dijkstra(P._graph[1], False, np.asarray(src), min_only=True), 10)


def face_fields(P):
    """Per-vertex fields painters use."""
    B = P.B; k = P.hk
    if getattr(P, '_ff', None) is not None: return P._ff
    a, b = lid_rim(P); a2, b2 = lid_rim(P, -1)
    F = {}
    F['lips'] = P.mask('lips')[:NB]
    F['dup'] = geo_dist(P, np.concatenate([a[2:-2], a2[2:-2]])) / k
    F['dlo'] = geo_dist(P, np.concatenate([b[2:-2], b2[2:-2]])) / k
    F['ears'] = P.mask('ears')[:NB]
    F['nails'] = np.maximum(P.mask('fingernails'), P.mask('toenails'))[:NB]
    inner = P.vregion('mouth')[:NB] & ~P.vregion('head')[:NB]
    F['inner'] = inner.astype(float)
    F['sock'] = (P.vregion('socket')[:NB] & ~P.vregion('head')[:NB]).astype(float)
    F['head'] = P.w('head')[:NB]
    F['lips'] = smooth(F['lips'], B.adj, 1, 0.4)
    P._ff = F
    return F


def skin_mesh(P, sel, sub=0, shapes=False, scale=None):
    """Skin with the fields painters need and bake coordinates."""
    F = face_fields(P); m = P.mesh(sel, sub=sub, shapes=shapes)
    src = m.meta['src']
    if src is None:
        d, i = cKDTree(P.v[:NB]).query(m.v, k=3); w = 1 / (d + 1e-4); w /= w.sum(1, keepdims=True)
        for n, x in F.items(): m.a[n] = (x[i] * w).sum(1)
    else:
        for n, x in F.items(): m.a[n] = x[src]
    m.a['buv'] = m['muv'] * (scale or 2.0 * P.k)
    # each island gets texels in proportion to its real area; hidden interiors get a token share
    n, lab = connected_components(adjacency(len(m), m.f), directed=False)
    a3 = 0.5 * np.linalg.norm(m.fnormals(), axis=1); q = m['muv'][m.f]; e1, e2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    a2 = 0.5 * np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]); fl = lab[m.f[:, 0]]
    A3 = np.bincount(fl, a3, n); A2 = np.bincount(fl, a2, n)
    for l in range(n):
        i = lab == l
        if not i.any() or A2[l] <= 0: continue
        sc = scale or math.sqrt(A3[l] / A2[l])
        if m['inner'][i].mean() > 0.5 or m['sock'][i].mean() > 0.5: sc *= 0.15
        m.a['buv'][i] = m['muv'][i] * sc
    m.paint('#c09080', 'skin')
    return m


FIELDS = ('muv', 'lips', 'dup', 'dlo', 'ears', 'nails', 'inner', 'sock', 'head')


class Skin:
    """Paints skin. Colours are sRGB hex. `tex` lends fine variation from a photographic skin."""
    def __init__(self, P, base, tex='young_caucasian_female2', detail=0.45, chroma=0.4, lip='#b86a60', lipw=0.6, blush='#d8705e', blushw=0.3,
                 lid=None, lidw=0.3, liner='#2a1810', linerw=0.5, lowliner=0.15, socket=0.12, freckles=0.0, freckc='#8a5030', stubble=0.0, stubc='#4a4038',
                 browc=None, broww=0.6, mouth='#6a2626', nail=None, mottle=0.03, scalp=None, rough=0.0, extra=None, warm=0.35, cavity=1.0):
        self.__dict__.update({k: v for k, v in locals().items() if k != 'self'})
        self.img = None
        if tex:
            img = skin_tex(tex, 2048); self.img = img
            # neutralise: divide out the broad tone, keep pores and local colour
            small = ndimage.zoom(img, (0.25, 0.25, 1), order=1)
            broad = ndimage.zoom(ndimage.gaussian_filter(small, (5, 5, 0)), (4, 4, 1), order=1)
            self.rel = img / np.maximum(broad, 0.05)
            self.soft = ndimage.zoom(ndimage.gaussian_filter(small, (3, 3, 0)), (1, 1, 1))
            B = P.B; fc = sample(img, B.uv[P.mask('face') > 0.5]); self.mean = np.median(fc, 0)

    def __call__(self, T):
        P = self.P; k = P.hk; base = hexc(self.base); o = P.o
        q = (T.P - o) / k; qs = q * [1, 1, 1]; qs[:, 0] = np.abs(qs[:, 0])
        L = lambda n: (P.lm(n) - o) / k
        g = lambda c, r: np.exp(-(((qs - A(c)) / r) ** 2).sum(1))
        head = T['head']
        col = np.tile(base, (T.n, 1))
        if self.img is not None:
            rel = sample(self.rel, T['muv']); lum = rel @ [0.3, 0.59, 0.11]
            rel = lum[:, None] + (rel - lum[:, None]) * self.chroma
            # the photo's own brows and scalp stay out
            clean = 1 - head * np.clip(sstep(0.008, 0.02, q[:, 1]) + sstep(-0.03, -0.06, q[:, 2]) * (1 - T['ears']), 0, 1)
            col = col * (1 + (np.clip(rel, 0.8, 1.2) - 1) * (self.detail * (0.25 + 0.75 * clean))[:, None])
            # broad warmth from the photo (cheeks, knuckles, ears)
            ab = sample(self.soft, T['muv']) / self.mean; al = ab @ [0.3, 0.59, 0.11]
            col = col * np.clip(1 + (ab - al[:, None]) * (self.warm * clean)[:, None], 0.85, 1.15)
        T.col = col
        if self.mottle:
            n1 = noise(T.P / k * 30, 3); n2 = noise(T.P / k * 140 + 5, 2)
            T.shade(1 + self.mottle * n1 + self.mottle * 0.5 * n2)
        bl = hexc(self.blush)
        ck = g(L('cheekin') + [0.008, 0.004, 0], (0.026, 0.02, 0.03)) * head
        T.tint(bl, ck * self.blushw); T.tint(bl, g(L('nose'), 0.014) * self.blushw * 0.7 * head); T.tint(bl, T['ears'] * self.blushw * 0.8)
        T.tint(bl, g(L('chin'), 0.02) * self.blushw * 0.4 * head)
        if self.freckles:
            wob = np.stack([noise(T.P / k * 300 + i * 9, 1) for i in range(3)], 1) * 0.0015
            c = cells((T.P / k + wob) * 420); c2 = cells((T.P / k + wob) * 260 + 3)
            zone = np.clip(g(L('bridge') + [0.02, -0.012, 0], (0.045, 0.022, 0.05)) * 1.3, 0, 1) * head
            fr = sstep(0.2 + 0.35 * c[:, 2], 0.0, c[:, 0]) * sstep(0.35, 0.8, (c[:, 2] * 7.3) % 1) * (0.5 + c[:, 2]) + 0.6 * sstep(0.45, 0.0, c2[:, 0]) * sstep(0.6, 1, c2[:, 2])
            T.tint(self.freckc, np.clip(fr, 0, 1) * zone * self.freckles)
        dup, dlo = T['dup'], T['dlo']; de = np.minimum(dup, dlo)
        T.shade(1 - self.socket * np.exp(-(de / 0.012) ** 2))
        if self.lid: T.tint(self.lid, (1 - sstep(0.004, 0.016, dup)) * (dup < dlo) * self.lidw)
        if self.stubble:
            sm = L('seam'); zone = sstep(L('subnasal')[1] + 0.004, L('subnasal')[1] - 0.012, qs[:, 1] - np.maximum(qs[:, 0] - 0.03, 0) * 0.9) * sstep(-0.16, -0.12, qs[:, 1]) * sstep(-0.09, -0.06, qs[:, 2])
            zone = zone * (1 - T['lips']) * (1 - T['ears'])
            grain = noise(T.P / k * 1800, 1) * 0.5 + 0.5
            T.tint(self.stubc, zone * self.stubble * (0.55 + 0.9 * grain))
            T.h += zone * self.stubble * (grain - 0.5) * 0.0003 * k; T.rough += zone * self.stubble * 0.15
        lips = sstep(0.2, 0.8, T['lips'])
        if self.lip:
            T.tint(self.lip, lips * self.lipw); T.rough -= lips * 0.15
            T.h += lips * np.sin(q[:, 0] * 2500 + noise(T.P / k * 300, 1) * 3) * 0.00006 * k
        if self.browc and hasattr(P, 'brow'):
            b = P.brow; from bake import line_dist
            Q = T.P.copy(); Q[:, 0] = np.abs(Q[:, 0]); d, s = line_dist(Q, b['C'])
            hw = b['w'] * np.interp(s, [0, 0.3, 1], b['taper']); near = (d < b['w'] * 5) & (T.N[:, 2] > -0.2)
            T.tint(self.browc, sstep(hw * 1.4, hw * 0.2, d) * self.broww * 0.6 * (0.4 + 0.6 * sstep(0, 0.2, s)))
            st = np.zeros(T.n); st[near] = stroke_mask(Q[near, :2], b['hairs'], max(b['w'] * 0.09, T.texel * 0.9))
            T.tint(self.browc, st * min(1, self.broww * 1.4)); T.h += st * 0.00025 * k; T.rough += st * 0.1
        if self.scalp: self.scalp(T)
        lw = 0.0045
        T.tint(self.liner, (1 - sstep(lw * 0.5, lw * 1.3, dup)) * self.linerw)
        T.tint(self.liner, (1 - sstep(lw * 0.3, lw, dlo)) * self.lowliner)
        if self.nail: T.tint(self.nail, sstep(0.3, 0.7, T['nails'])); T.rough -= T['nails'] * 0.2
        # T-zone is a little glossier
        T.rough += self.rough - 0.08 * np.clip(g(L('nose'), 0.02) + g(L('fore') - [0, 0.01, 0], (0.04, 0.02, 0.03)), 0, 1) * head + 0.05 * noise(T.P / k * 60, 2)
        if self.extra: self.extra(T, q, g, L)
        # inside the mouth and the eye corners
        T.tint('#9a5a50', sstep(0.2, 0.8, T['sock']) * 0.8)
        inner = sstep(0.1, 0.6, T['inner'])
        depth = sstep(L('seam')[2], L('seam')[2] - 0.06, q[:, 2])
        T.tint(hexc(self.mouth) * (1 - 0.6 * depth)[:, None], inner)
