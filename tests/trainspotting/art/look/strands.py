"""Hair of the face: brows, moustaches and stubble grown as strands, painted into the maps of the head and
stood off it on small cards. Also the shared atlas those cards and the lashes are drawn from."""
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from numba import njit
from geo import *
import headmodel as gnm, lids
from headmaps import vuv

# Atlas of 512 x 512. Tiles are (x0, y0, x1, y1) in image fractions; strands run downward from the root.
# R coverage, G brightness of the strand, B a number of its own.
TILES = {'brow': (0, 0, .25, .5), 'brow2': (.25, 0, .5, .5), 'tache': (.5, 0, .75, .5), 'tache2': (.75, 0, 1, .5),
         'lash': (0, .5, 1, .75), 'lash2': (0, .75, 1, .875)}
TILE_IDS = list(TILES)


def tile_uv(name):
    """(u0, v_root, u1, v_tip) in texture coordinates, v up."""
    x0, y0, x1, y1 = TILES[name]; e = 0.004
    return [x0 + e, 1 - y0 - e, x1 - e, 1 - y1 + e]


@njit(cache=True)
def paint(paths, lens, val, rnd, wid, alpha, img, acc):
    """Lays tapered strands over one another. img holds brightness and a number per strand, acc coverage."""
    H, W = acc.shape
    for s in range(paths.shape[0]):
        L = lens[s]
        for i in range(L - 1):
            x0, y0 = paths[s, i, 0], paths[s, i, 1]; x1, y1 = paths[s, i + 1, 0], paths[s, i + 1, 1]
            seg = np.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2)
            if seg > 80: break
            steps = int(seg / 0.6) + 1
            for k in range(steps):
                f = k / steps; x = x0 + (x1 - x0) * f; y = y0 + (y1 - y0) * f; t = (i + f) / (L - 1)
                ww = wid[s] * (1.0 - 0.6 * t * t); al = alpha[s] * (1.0 - 0.7 * t * t) * min(1.0, 0.3 + t * 6)
                R = int(ww + 1.0); cx = int(x); cy = int(y)
                for yy in range(max(cy - R, 0), min(cy + R + 1, H)):
                    for xx in range(max(cx - R, 0), min(cx + R + 1, W)):
                        c = ww + 0.5 - np.sqrt((xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2)
                        if c <= 0: continue
                        c = min(c, 1.0) * al * 0.6
                        m = c if acc[yy, xx] > 0.05 else 1.0
                        img[yy, xx, 0] += (val[s] - img[yy, xx, 0]) * m; img[yy, xx, 1] += (rnd[s] - img[yy, xx, 1]) * m
                        acc[yy, xx] += (1 - acc[yy, xx]) * c


def atlas(n=512):
    rng = np.random.default_rng(11); S = 2; M = n * S
    out = np.zeros((M, M, 3)); out[..., 1:] = 0.5

    def box(t):
        x0, y0, x1, y1 = TILES[t]; return int(x0 * M), int(y0 * M), int((x1 - x0) * M), int((y1 - y0) * M)

    def tuft(t, count, width, alpha, lean=0.08, clump=0.2, lenvar=0.4):
        x0, y0, w, h = box(t); K = 12; pad = 8
        u = np.clip(rng.normal(0.5, 0.2, count), 0.08, 0.92); s0 = rng.random(count) ** 2 * 0.3; L = (1 - lenvar * rng.random(count)) * (1 - 0.3 * np.abs(u - 0.5) * 2)
        q = np.linspace(0, 1, K)[None]; y = s0[:, None] + q * (L - s0)[:, None]
        x = u[:, None] + (0.5 - u[:, None]) * clump * q + rng.normal(0, lean, (count, 1)) * q ** 1.5 + 0.01 * np.sin(q * 4 + rng.random((count, 1)) * 6)
        P = np.stack([pad + np.clip(x, 0, 1) * (w - 2 * pad), pad + y * (h - 2 * pad)], -1)
        img = np.full((h, w, 2), 0.5); acc = np.zeros((h, w))
        paint(P, np.full(count, K), np.clip(rng.normal(0.5, 0.12, count), 0.1, 0.9), rng.random(count), width * S * rng.uniform(0.7, 1.3, count), np.full(count, alpha), img, acc)
        out[y0:y0 + h, x0:x0 + w] = np.dstack([np.clip(acc * 1.3, 0, 1), img])

    tuft('brow', 7, 1.3, 0.9); tuft('brow2', 11, 1.2, 0.8, 0.06, 0.3)
    tuft('tache', 26, 1.3, 0.9, 0.08, 0.35); tuft('tache2', 14, 1.3, 0.85, 0.12, 0.2, 0.5)
    import lashes
    L = lashes.texture()  # upper lashes in the top half with their roots below, lower lashes in the quarter beneath
    for t, (a, b) in (('lash', (0, 256)), ('lash2', (256, 384))):
        x0, y0, w, h = box(t); out[y0:y0 + h, x0:x0 + w, 0] = cv2.resize(L[a:b][::-1].astype(np.float32), (w, h), interpolation=cv2.INTER_AREA)
    return cv2.resize(out.astype(np.float32), (n, n), interpolation=cv2.INTER_AREA)


class Face:
    """The skin of the front of a head, sampled densely. Growth is laid out on the template and carried to head V."""
    def __init__(self, V, masks, seed=1):
        H = self.H = gnm.head(); self.V = V; self.rng = np.random.default_rng(seed)
        k = H.g('skin_exterior') & ~H.g('ears') & (H.V[:, 2] > 0.0) & (H.V[:, 1] > 0.15) & (H.V[:, 1] < 0.36)
        self.T = H.T[k[H.T].all(1)]
        N = vnormals(H.V, lids.skin_tris()); self.S = Surface(H.V, self.T); self.S.N = norm(smooth(N, lids.adj(), 2))
        self.NV = vnormals(V, lids.skin_tris())
        a, b, c = (H.V[self.T[:, i]] for i in range(3)); area = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
        m = 150000; self.ti = self.rng.choice(len(self.T), m, p=area / area.sum()); r1, r2 = np.sqrt(self.rng.random(m)), self.rng.random(m)
        self.bw = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
        self.Q = self.S.interp(H.V, self.ti, self.bw); self.uv = vuv(); self.quv = self.S.interp(self.uv, self.ti, self.bw)
        self.masks = masks; self.tree = cKDTree(self.Q)

    def mask(self, name): return sample(self.masks[name], self.quv).astype(float) if name in self.masks else np.zeros(len(self.Q))
    def roots(self, n, w):
        w = np.maximum(w, 0); return self.rng.choice(len(w), n, p=w / w.sum())
    def snap(self, P):
        ti, bw, _ = self.S.closest(P, k=10); return self.S.interp(self.H.V, ti, bw), norm(self.S.interp(self.S.N, ti, bw)), ti, bw

    def trace(self, P, L, flow, K=6, jitter=0.15, stop=None):
        rng = self.rng; n = len(P); p, N, ti, bw = self.snap(P)
        out = np.zeros((n, K, 3)); out[:, 0] = p; TI = np.zeros((n, K), int); BW = np.zeros((n, K, 3)); TI[:, 0] = ti; BW[:, 0] = bw
        off = rng.normal(0, jitter, n); ds = (np.broadcast_to(L, (n,)) / (K - 1))[:, None]
        alive = np.ones(n, bool); lens = np.full(n, K)
        for i in range(1, K):
            f = flow(p); f = norm(f - N * (f * N).sum(1, keepdims=True)); sd = np.cross(N, f)
            q, N2, ti, bw = self.snap(p + (f * np.cos(off)[:, None] + sd * np.sin(off)[:, None]) * ds)
            if stop is not None:
                dead = alive & stop(q) & (i > 1); lens[dead] = i; alive &= ~dead
            p = np.where(alive[:, None], q, p); N = N2; out[:, i] = p
            TI[:, i] = np.where(alive, ti, TI[:, i - 1]); BW[:, i] = np.where(alive[:, None], bw, BW[:, i - 1])
        return out, lens, TI, BW

    def on_head(self, TI, BW):
        sh = TI.shape; ti, bw = TI.ravel(), BW.reshape(-1, 3)
        return self.S.interp(self.V, ti, bw).reshape(sh + (3,)), norm(self.S.interp(self.NV, ti, bw)).reshape(sh + (3,))

    def bake(self, TI, BW, lens, n=1024, width=0.35, alpha=0.6, var=0.12):
        """(coverage, brightness) of traced strands in the layout of the head."""
        S = 2; M = n * S; m, K = TI.shape; rng = self.rng
        uv = self.S.interp(self.uv, TI.ravel(), BW.reshape(-1, 3)).reshape(m, K, 2)
        P = np.stack([uv[..., 0] * M, (1 - uv[..., 1]) * M], -1)
        img = np.full((M, M, 2), 0.5); acc = np.zeros((M, M))
        paint(P, lens.astype(np.int64), np.clip(rng.normal(0.5, var, m), 0, 1), rng.random(m), width * S * n / 1024 * rng.uniform(0.7, 1.3, m), alpha * rng.uniform(0.6, 1.2, m), img, acc)
        r = lambda a: cv2.resize(a.astype(np.float32), (n, n), interpolation=cv2.INTER_AREA).astype(float)
        return r(acc), r(img[..., 0])


class Cards:
    def __init__(self): self.L = []
    def add(self, paths, width, nrm, tiles, rng, depth=0.6, taper=0.5, twist=0.2, alpha=1.0, kind=1):
        n = len(paths)
        for i in range(n):
            t = tiles[rng.integers(len(tiles))]
            self.L.append(dict(p=paths[i], n=nrm[i], w=width * rng.uniform(0.8, 1.2), tile=TILE_IDS.index(t), r=rng.random(), depth=depth * rng.uniform(0.8, 1.2),
                               taper=taper, twist=rng.normal(0, twist), alpha=alpha, tint=0.0, kind=kind))
    def __len__(self): return len(self.L)


def lift(F, TI, BW, h):
    P, N = F.on_head(TI, BW); t = np.linspace(0, 1, TI.shape[1])[None, :, None]
    return P + N * (0.0003 + h * F.rng.uniform(0.6, 1.4, (len(P), 1, 1)) * t ** 0.7), N


# ------------------------------------------------------------------ kinds
def brow_flow(Q):
    x = np.abs(Q[:, 0]); u = np.clip((x - 0.012) / 0.045, 0, 1); sg = np.sign(Q[:, 0])
    a = np.radians(55 - 50 * np.clip(u / 0.25, 0, 1) - 25 * u)
    return np.stack([sg * np.cos(a), np.sin(a), -0.4 * u], 1)


def tache_flow(Q):
    x = np.abs(Q[:, 0]); sg = np.sign(Q[:, 0]); u = np.clip(x / 0.03, 0, 1)
    return np.stack([sg * (0.2 + 0.7 * u), -np.ones(len(Q)), -0.2 * u], 1)


def stubble_flow(Q):
    x = np.abs(Q[:, 0]); sg = np.sign(Q[:, 0])
    return np.stack([sg * 0.25 * ss(0.25, 0.24, Q[:, 1]) * ss(0.23, 0.24, Q[:, 1]) + sg * 0.1, -np.ones(len(Q)), 0.3 * ss(0.2, 0.18, Q[:, 1])], 1)


def grow(F, C, kind, o):
    """Grows one kind of facial hair. Returns (coverage, brightness) for the maps and adds cards to C."""
    rng = F.rng; n = F.masks[kind].shape[0]
    if kind == 'brow':
        w = ss(0.2, 0.8, F.mask('brow')); flow = brow_flow; L = o.get('len', 0.0065); cnt = o.get('strands', 1600); nc = o.get('n', 120); lift_ = o.get('lift', 0.0006); cw = 0.003; tiles = ['brow', 'brow2']; kid = 1; al = o.get('alpha', 0.45); wd = 0.3; ba = o.get('ink', 0.5)
    elif kind == 'tache':
        w = ss(0.1, 1.0, F.mask('tache')) ** 1.5; flow = tache_flow; L = o.get('len', 0.006); cnt = o.get('strands', 2800); nc = o.get('n', 240); lift_ = o.get('lift', 0.001); cw = 0.0035; tiles = ['tache2', 'tache2', 'tache']; kid = 2; al = o.get('alpha', 0.5); wd = 0.3; ba = o.get('ink', 0.55)
    else:
        w = ss(0.0, 0.8, F.mask('beard')) ** 1.3; flow = stubble_flow; L = o.get('len', 0.0016); cnt = o.get('strands', 16000); nc = o.get('n', 0); lift_ = 0.001; cw = 0.004; tiles = ['brow']; kid = 2; al = 0.4; wd = 0.25; ba = o.get('ink', 0.25)
    if w.sum() < 5: return np.zeros((n, n)), np.full((n, n), 0.5)
    i = F.roots(cnt, w)
    short = (0.55 + 0.45 * w[i]) if kind == 'tache' else 1.0
    _, lens, TI, BW = F.trace(F.Q[i], L * short * rng.uniform(0.6, 1.3, cnt), flow, 5 if kind != 'beard' else 3, o.get('jitter', 0.15 if kind != 'beard' else 0.4))
    cov, val = F.bake(TI, BW, lens, n, wd, ba, 0.25 if kind == 'tache' else 0.12)
    if nc:
        i = F.roots(nc, w ** 2)
        _, _, TI, BW = F.trace(F.Q[i], L * o.get('reach', 1.1) * (0.6 + 0.4 * w[i]) * rng.uniform(0.7, 1.3, nc), flow, 3, 0.18)
        P, N = lift(F, TI, BW, lift_)
        C.add(P, cw, N, tiles, rng, alpha=al, kind=kid)
    return cov, val
