"""Strand grooms for single characters: hair, beards and brows grown as strands over one person's head and
turned into layered cards (groom/<name>.bin). The same guides, with what each lock of fibres is like, go to
groom/<name>.hi.bin for the single hairs drawn on desktop. Read by js/cast/fig/strands.js and fibres.js.
The styles are in grooms.py.

Atlas groom/strands.webp (groom/strands.hi.webp at full size for desktop): R depth within the lock, G strand id, B lean of the strand across the card, A coverage.
"""
import functools, os
import numpy as np, cv2
from numba import njit, prange
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnm, faces, topo


# ------------------------------------------------------------------ drawing strands
@njit(cache=True)
def _draw(paths, lens, attr, wid, alpha, taper, fade_in, fade_out, img, acc, cov, val, stamp, touched):
    """Composite polylines back to front. attr[s,i] holds three channels per point."""
    H, W = acc.shape
    for s in range(paths.shape[0]):
        L = lens[s]
        if L < 2: continue
        nt = 0; mark = s + 1
        for i in range(L - 1):
            x0, y0 = paths[s, i, 0], paths[s, i, 1]; x1, y1 = paths[s, i + 1, 0], paths[s, i + 1, 1]
            dx, dy = x1 - x0, y1 - y0; l2 = dx * dx + dy * dy
            if l2 > 40000.0: continue
            t0 = i / (L - 1); t1 = (i + 1) / (L - 1)
            w0 = wid[s] * (1 - taper * t0 * t0); w1 = wid[s] * (1 - taper * t1 * t1)
            R = max(w0, w1) + 1.0
            xa = max(int(min(x0, x1) - R), 0); xb = min(int(max(x0, x1) + R) + 1, W - 1)
            ya = max(int(min(y0, y1) - R), 0); yb = min(int(max(y0, y1) + R) + 1, H - 1)
            for yy in range(ya, yb + 1):
                for xx in range(xa, xb + 1):
                    px = xx + 0.5 - x0; py = yy + 0.5 - y0
                    f = (px * dx + py * dy) / l2 if l2 > 1e-9 else 0.0
                    f = min(max(f, 0.0), 1.0)
                    ex = px - f * dx; ey = py - f * dy; d = np.sqrt(ex * ex + ey * ey)
                    w = w0 + (w1 - w0) * f
                    c = min(max(w + 0.5 - d, 0.0), 1.0) * min(1.0, 2 * w)
                    if c <= 0: continue
                    t = t0 + (t1 - t0) * f
                    a = alpha[s]
                    if fade_in > 0 and t < fade_in: a *= t / fade_in
                    if fade_out > 0 and t > 1 - fade_out: a *= (1 - t) / fade_out
                    c *= a
                    if stamp[yy, xx] != mark:
                        stamp[yy, xx] = mark; cov[yy, xx] = 0.0
                        if nt < touched.shape[0]:
                            touched[nt] = yy * W + xx; nt += 1
                        else:
                            stamp[yy, xx] = 0; continue
                    if c > cov[yy, xx]:
                        cov[yy, xx] = c
                        for k in range(3): val[yy, xx, k] = attr[s, i, k] + (attr[s, i + 1, k] - attr[s, i, k]) * f
        for j in range(nt):
            yy = touched[j] // W; xx = touched[j] % W
            c = cov[yy, xx]; prev = acc[yy, xx]; out = c + prev * (1 - c)
            m = c / out if out > 1e-6 else 0.0
            for k in range(3): img[yy, xx, k] += (val[yy, xx, k] - img[yy, xx, k]) * m
            acc[yy, xx] = out


def draw(paths, attr, wid, alpha, W, H, lens=None, taper=0.5, fade_in=0.05, fade_out=0.15, fill=(0.5, 0.5, 0.5)):
    """paths [n,K,2] in pixels, back to front; attr [n,K,3]. Returns channels and coverage."""
    n, K = paths.shape[:2]
    img = np.zeros((H, W, 3), np.float32); img[:] = fill; acc = np.zeros((H, W), np.float32)
    lens = np.full(n, K, np.int64) if lens is None else np.asarray(lens, np.int64)
    f = lambda v: np.broadcast_to(np.asarray(v, float), (n,)).copy()
    _draw(np.ascontiguousarray(paths, float), lens, np.ascontiguousarray(attr, float), f(wid), f(alpha), taper, fade_in, fade_out,
          img, acc, np.zeros((H, W), np.float32), np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.int32), np.zeros(200000, np.int64))
    return img, acc


def shrink(img, acc, w, h):
    """Downsample with coverage-weighted channels, then carry colour into the empty texels."""
    a = cv2.resize(acc, (w, h), interpolation=cv2.INTER_AREA)
    c = cv2.resize(img * acc[..., None], (w, h), interpolation=cv2.INTER_AREA) / np.maximum(a, 1e-4)[..., None]
    known = a > 0.08
    if known.any() and not known.all():
        c = np.where(known[..., None], c, cv2.GaussianBlur(dilate(c, known).astype(np.float32), (0, 0), 2))
    return c, a


# ------------------------------------------------------------------ atlas
def lock(w, h, rng, count=300, clumps=3, pull=0.5, spread=0.8, wave=0.02, freq=1.5, frizz=0.01, ends=(0.7, 1.0), root=0.1,
         wid=1.3, alpha=0.9, core=0.0, point=0.3, splay=0.0, aspect=4.0, stray=0.0, taper=0.6, clump_end=0.5, round_=0.0):
    """One lock of strands, root at the top. aspect: length over width the tile will be shown at."""
    S = 2; W, H = w * S, h * S; K = 48; t = np.linspace(0, 1, K)[None]
    cx = (np.arange(clumps) + 0.5) / clumps - 0.5
    cx = cx * spread * 0.8 + rng.normal(0, 0.04, clumps)
    cph, cend, cfr = rng.uniform(0, 6.28, clumps), rng.uniform(*ends, clumps), rng.uniform(0.8, 1.25, clumps) * freq
    cdep, cid, cpull = rng.random(clumps), rng.random(clumps), rng.uniform(0.7, 1.2, clumps)
    cdrift = rng.normal(0, 0.06, clumps)
    x0 = (rng.random(count) - 0.5) * spread
    x0 = lerp(x0, np.clip(rng.normal(0, spread * 0.25, count), -spread / 2, spread / 2), round_)
    ci = np.argmin(np.abs(x0[:, None] - cx[None]) + rng.uniform(0, 0.08, (count, clumps)), 1)
    edge = np.abs(x0) / (spread / 2)
    y1 = lerp(rng.uniform(*ends, count), cend[ci] + rng.normal(0, 0.05, count), clump_end) - point * edge ** 2
    y1 = np.clip(y1, 0.35, 0.985)
    y0 = 0.01 + rng.random(count) ** 1.5 * root + round_ * 0.1 * edge ** 2
    y = y0[:, None] + (y1 - y0)[:, None] * t
    p = np.clip(pull * cpull[ci][:, None] * ss(0.05, 0.95, t) * rng.uniform(0.75, 1.15, (count, 1)), 0, 0.97)
    x = lerp(x0[:, None], cx[ci][:, None] + cdrift[ci][:, None] * t, p) + splay * x0[:, None] * t
    x = x + wave * np.sin(y * 6.283 * cfr[ci][:, None] + cph[ci][:, None]) * (0.25 + y)
    ph = rng.uniform(0, 6.28, (count, 1)); fr = rng.uniform(1.5, 4, (count, 1))
    amp = frizz * rng.uniform(0.3, 1.5, (count, 1))
    if stray: amp = amp + (rng.random((count, 1)) < stray) * rng.uniform(0.05, 0.14, (count, 1))
    x = x + amp * np.sin(y * 6.283 * fr + ph) * (0.2 + t) + rng.normal(0, frizz, (count, 1)) * t
    x = 0.47 * np.tanh(x / 0.47) if stray else np.clip(x, -0.47, 0.47)
    dep = np.clip(0.55 * cdep[ci] + 0.45 * rng.random(count), 0, 1)
    sid = np.clip(0.35 * cid[ci] + 0.65 * rng.random(count), 0, 1)
    # lean of each strand across the card, in the proportions it is shown at
    dx = np.gradient(x, axis=1); dy = np.gradient(y, axis=1) * aspect
    lean = np.clip(0.5 + 1.5 * dx / np.maximum(dy, 1e-4), 0, 1)
    o = np.argsort(dep)
    attr = np.stack([np.broadcast_to(dep[:, None], x.shape), np.broadcast_to(sid[:, None], x.shape), lean], -1)
    P = np.stack([(x + 0.5) * W, y * H], -1)
    img, acc = draw(P[o], attr[o], (wid * S * 0.5 * rng.uniform(0.7, 1.3, count))[o], (alpha * rng.uniform(0.75, 1.0, count))[o], W, H,
                    taper=taper, fade_in=0.06, fade_out=0.12)
    c, a = shrink(img, acc, w, h)
    yy = (np.arange(h) / (h - 1))[:, None]; xx = (np.arange(w) / (w - 1))[None]
    if core:
        body = ndimage.gaussian_filter(a, (h / 60, w / 40))
        k = core * ss(0.3, 0.65, body) * (1 - ss(0.4, 0.75, yy)) * ss(0.02, 0.12 + root, yy)
        c[..., 0] = np.where(a < 0.5, c[..., 0] * 0.6, c[..., 0])
        a = np.maximum(a, k)
    # shade: depth, the crown of each clump, and the gaps between clumps
    crown = ndimage.gaussian_filter(a, (h / 30, w / 14)); crown = crown / max(np.percentile(crown, 98), 1e-3)
    c[..., 0] = np.clip(0.15 + 0.55 * c[..., 0] + 0.35 * np.clip(crown, 0, 1), 0, 1)
    a = a * ss(0.0, 0.04, xx) * ss(1.0, 0.96, xx) * ss(0.0, 0.01, yy) * ss(1.0, 0.985, yy)
    return np.concatenate([c, a[..., None]], -1)


ATLAS = 2048
# name: (x, y, w, h, spec)
def _layout():
    L = {}
    long_ = [
        ('base0', dict(count=900, clumps=5, pull=0.4, spread=0.92, core=1.0, ends=(0.8, 1.0), point=0.15, wave=0.015, wid=1.6, root=0.12, round_=0.3)),
        ('base1', dict(count=900, clumps=4, pull=0.5, spread=0.92, core=1.0, ends=(0.75, 1.0), point=0.2, wave=0.02, wid=1.6, root=0.12, round_=0.3)),
        ('lock0', dict(count=520, clumps=3, pull=0.75, spread=0.85, core=0.85, ends=(0.75, 1.0), point=0.25, wave=0.03, wid=1.5, root=0.15, round_=0.4)),
        ('lock1', dict(count=480, clumps=2, pull=0.85, spread=0.8, core=0.85, ends=(0.8, 1.0), point=0.3, wave=0.04, wid=1.5, root=0.15, round_=0.4)),
        ('lock2', dict(count=420, clumps=4, pull=0.75, spread=0.88, core=0.6, ends=(0.7, 1.0), point=0.2, wave=0.03, wid=1.5, stray=0.03, root=0.15, round_=0.4)),
        ('thin0', dict(count=220, clumps=3, pull=0.8, spread=0.8, ends=(0.65, 1.0), point=0.25, wave=0.04, wid=1.5, stray=0.05, root=0.25)),
        ('thin1', dict(count=150, clumps=2, pull=0.85, spread=0.7, ends=(0.7, 1.0), point=0.3, wave=0.05, wid=1.5, stray=0.06, root=0.25)),
        ('wisp', dict(count=40, clumps=3, pull=0.5, spread=0.7, ends=(0.6, 1.0), wave=0.07, frizz=0.03, wid=1.6, alpha=0.8, root=0.25, stray=0.2)),
    ]
    for i, (n, s) in enumerate(long_): L[n] = (i * 256, 0, 256, 1024, dict(aspect=8.0, **s))
    mid = [
        ('tuft0', dict(count=260, clumps=3, pull=0.6, spread=0.9, core=0.9, ends=(0.7, 1.0), point=0.25, wave=0.03, frizz=0.015, wid=1.8, freq=1.2, root=0.2, round_=0.5)),
        ('tuft1', dict(count=240, clumps=2, pull=0.7, spread=0.85, core=0.8, ends=(0.7, 1.0), point=0.3, wave=0.04, frizz=0.015, wid=1.8, freq=1.2, root=0.2, round_=0.5)),
        ('tuft2', dict(count=200, clumps=4, pull=0.6, spread=0.9, core=0.6, ends=(0.65, 1.0), point=0.2, wave=0.04, frizz=0.02, wid=1.8, freq=1.5, stray=0.04, root=0.2, round_=0.5)),
        ('tuft3', dict(count=110, clumps=3, pull=0.6, spread=0.85, ends=(0.6, 1.0), point=0.25, wave=0.05, frizz=0.025, wid=1.9, freq=1.3, stray=0.08, root=0.25, round_=0.5)),
        ('tuft4', dict(count=80, clumps=2, pull=0.65, spread=0.8, ends=(0.6, 1.0), point=0.3, wave=0.06, frizz=0.025, wid=1.9, freq=1.3, stray=0.1, root=0.25, round_=0.5)),
        ('wiry0', dict(count=160, clumps=4, pull=0.4, spread=0.85, core=0.5, ends=(0.6, 1.0), point=0.2, wave=0.05, frizz=0.04, wid=2.0, freq=1.6, stray=0.08, root=0.2, round_=0.5)),
        ('wiry1', dict(count=70, clumps=3, pull=0.45, spread=0.8, ends=(0.55, 1.0), point=0.2, wave=0.06, frizz=0.045, wid=2.0, freq=1.6, stray=0.12, root=0.25, round_=0.5)),
        ('fly', dict(count=14, clumps=3, pull=0.2, spread=0.7, ends=(0.6, 1.0), wave=0.1, frizz=0.05, wid=2.0, alpha=0.75, root=0.25, stray=0.4, freq=1.2)),
    ]
    for i, (n, s) in enumerate(mid): L[n] = (i * 256, 1024, 256, 512, dict(aspect=3.0, **s))
    short = [
        ('crop0', dict(count=220, clumps=4, pull=0.4, spread=0.92, core=0.7, ends=(0.75, 1.0), point=0.15, wave=0.01, frizz=0.012, wid=2.0, root=0.2, round_=0.3, taper=0.5)),
        ('crop1', dict(count=200, clumps=3, pull=0.5, spread=0.9, core=0.6, ends=(0.75, 1.0), point=0.2, wave=0.015, frizz=0.012, wid=2.0, root=0.2, round_=0.3, taper=0.5)),
        ('crop2', dict(count=100, clumps=4, pull=0.4, spread=0.9, ends=(0.65, 1.0), point=0.15, wave=0.02, frizz=0.02, wid=2.1, root=0.25, round_=0.4)),
        ('crop3', dict(count=50, clumps=4, pull=0.25, spread=0.9, ends=(0.6, 1.0), point=0.1, wave=0.02, frizz=0.025, wid=2.1, root=0.25, round_=0.4)),
        ('stub0', dict(count=150, clumps=5, pull=0.3, spread=0.9, core=0.5, ends=(0.6, 1.0), point=0.15, wave=0.03, frizz=0.035, wid=2.3, root=0.3, taper=0.7, round_=0.5)),
        ('stub1', dict(count=80, clumps=4, pull=0.3, spread=0.9, ends=(0.55, 1.0), point=0.15, wave=0.04, frizz=0.04, wid=2.3, root=0.3, taper=0.7, round_=0.5)),
        ('stub2', dict(count=36, clumps=4, pull=0.2, spread=0.9, ends=(0.5, 1.0), point=0.1, wave=0.04, frizz=0.045, wid=2.3, root=0.3, taper=0.7, round_=0.5)),
        ('brow0', dict(count=22, clumps=2, pull=0.4, spread=0.8, ends=(0.6, 1.0), point=0.1, wave=0.06, frizz=0.03, wid=3.0, root=0.3, taper=0.8, freq=0.6)),
    ]
    for i, (n, s) in enumerate(short): L[n] = (i * 256, 1536, 256, 512, dict(aspect=1.6, **s))
    return L


LAYOUT = _layout()
TILE = {n: i for i, n in enumerate(LAYOUT)}


def tile_rects():
    """(u0, v0, u1, v1) with v up; roots at v1."""
    p = 2 / ATLAS
    return [[x / ATLAS + p, 1 - (y + h) / ATLAS + p, (x + w) / ATLAS - p, 1 - y / ATLAS - p] for x, y, w, h, _ in LAYOUT.values()]


def _tile(i):
    x, y, w, h, s = list(LAYOUT.values())[i]
    return lock(w, h, np.random.default_rng(100 + i), **s)


def atlas():
    import multiprocessing
    with multiprocessing.get_context('fork').Pool(4) as pool: tiles = pool.map(_tile, range(len(LAYOUT)))
    A = np.zeros((ATLAS, ATLAS, 4), np.float32)
    for (x, y, w, h, _), t in zip(LAYOUT.values(), tiles): A[y:y + h, x:x + w] = t
    save_atlas(A)
    return A


def save_atlas(A):
    """The full atlas for desktop and a smaller one for every other tier."""
    from PIL import Image
    os.makedirs(f'{OUT}/groom', exist_ok=True)
    put = lambda a, n: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{OUT}/groom/{n}.webp', quality=88, alpha_quality=90, exact=True, method=5)
    put(A, 'strands.hi')
    c, a = shrink(A[..., :3], A[..., 3], ATLAS // 2, ATLAS // 2)
    put(np.concatenate([c, a[..., None]], -1), 'strands')


# ------------------------------------------------------------------ the head a groom grows on
class Head:
    """One person's head as worn on their body, in head space."""
    def __init__(self, name, body):
        import people, kit
        from body import body as bodymodel
        H = self.H = gnm.head(); b = bodymodel(); bd = people.get_body(body)
        off, s = kit.head_frame(bd); self.s = s
        B = (bd['V'] - off) / s
        hd = people.head(name); w = kit.neck_blend()[:, None]
        self.name = name
        self.V = B[b.hm] + (hd['V'] - B[b.hm]) * w
        self.T0 = H.V
        self.ext = H.g('skin_exterior'); self.ears = H.g('ears')
        self.T = H.T[H.faces(self.ext)]
        self.N = vnormals(self.V, self.T)
        self.NS = norm(smooth(self.N, faces.head_adj(), 4))
        self.S = Surface(self.V, self.T); self.S.N = self.NS
        self.ht = topo.head_topo()
        self.drawn = np.unique(self.ht.wtris(0)); self.drawn = self.drawn[self.ext[self.ht.vid[self.drawn]]]
        self.atree = cKDTree(self.V[self.ht.vid[self.drawn]])
        # dense samples with their place on the template
        rng = np.random.default_rng(1); T = self.T[~self.ears[self.T].any(1)]
        a, bb, c = (self.V[T[:, i]] for i in range(3)); area = 0.5 * np.linalg.norm(np.cross(bb - a, c - a), axis=1)
        m = 300000; ti = rng.choice(len(T), m, p=area / area.sum()); r1, r2 = np.sqrt(rng.random(m)), rng.random(m)
        bw = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1); tri = T[ti]
        g = lambda A: (A[tri] * bw[..., None]).sum(1)
        self.P, self.Q, self.PN, self.tri, self.bw = g(self.V), g(H.V), norm(g(self.NS)), tri, bw
        self.area = area.sum() / m
        self.B = B; self.BT = b.skinT[~b.ishead[b.skinT].all(1)]

    def at(self, attr):
        """A per-vertex value at the samples."""
        return (attr[self.tri] * self.bw).sum(1)

    def snap(self, P):
        ti, bw, d = self.S.closest(P)
        return self.S.point(ti, bw), norm(self.S.interp(self.NS, ti, bw))

    def template(self, P):
        ti, bw, d = self.S.closest(P); return self.S.interp(self.T0, ti, bw)

    def anchor(self, P):
        return self.drawn[self.atree.query(P)[1]]

    def roots(self, w, n, rng, even=0.0):
        """n samples drawn by weight. even>0 spaces them out."""
        w = np.maximum(np.asarray(w, float), 0)
        if not even: return rng.choice(len(w), n, p=w / w.sum())
        cand = rng.choice(len(w), min(n * 6, len(w)), p=w / w.sum(), replace=False)
        r = even * np.sqrt((w.sum() * self.area) / n)
        keep = []; grid = {}
        for i in cand:
            p = self.P[i]; k = tuple((p // r).astype(int)); ok = True
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for dz in (-1, 0, 1):
                        for q in grid.get((k[0] + dx, k[1] + dy, k[2] + dz), ()):
                            if (q - p) @ (q - p) < r * r: ok = False; break
                        if not ok: break
                    if not ok: break
                if not ok: break
            if ok:
                grid.setdefault(k, []).append(p); keep.append(i)
                if len(keep) == n: break
        return np.array(keep)

    def field(self, lo=(-0.24, 0.0, -0.24), hi=(0.24, 0.5, 0.24), cell=0.005, smooth_=1.0, ears=True):
        key = (lo, hi, cell, smooth_, ears); self.__dict__.setdefault('_f', {})
        if key not in self._f: self._f[key] = Field(self, np.array(lo), np.array(hi), cell, smooth_, ears)
        return self._f[key]


@njit(cache=True, parallel=True)
def _lookup(G, lo, cell, P):
    n = P.shape[0]; C = G.shape[3]; out = np.zeros((n, C))
    for i in prange(n):
        f = np.empty(3); k = np.empty(3, np.int64)
        for a in range(3):
            v = min(max((P[i, a] - lo[a]) / cell, 0.0), G.shape[a] - 1.001); k[a] = int(v); f[a] = v - k[a]
        for c in range(C):
            s = 0.0
            for dx in range(2):
                for dy in range(2):
                    for dz in range(2):
                        w = (f[0] if dx else 1 - f[0]) * (f[1] if dy else 1 - f[1]) * (f[2] if dz else 1 - f[2])
                        s += w * G[k[0] + dx, k[1] + dy, k[2] + dz, c]
            out[i, c] = s
    return out


class Field:
    """Signed distance to head and shoulders on a grid."""
    def __init__(self, hd, lo, hi, cell, sm, ears):
        V = hd.V.copy()
        if not ears:
            m = np.clip(smooth(hd.ears.astype(float), faces.head_adj(), 6) * 3, 0, 1); V = smooth(V, faces.head_adj(), 150, 0.8, m)
        BT = hd.BT[((hd.B[hd.BT] > lo - 0.05) & (hd.B[hd.BT] < hi + 0.05)).all(2).all(1)]
        AV = np.concatenate([V, hd.B]); AT = np.concatenate([hd.T, BT + len(V)])
        N = vnormals(AV, AT)
        rng = np.random.default_rng(0); a, b, c = (AV[AT[:, i]] for i in range(3))
        area = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1); m = int(area.sum() / (cell * 0.4) ** 2)
        ti = rng.choice(len(AT), m, p=area / area.sum()); r1, r2 = np.sqrt(rng.random(m)), rng.random(m)
        bw = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
        P = (AV[AT[ti]] * bw[..., None]).sum(1); PN = norm((N[AT[ti]] * bw[..., None]).sum(1))
        self.lo, self.cell = lo, cell; self.dim = np.ceil((hi - lo) / cell).astype(int) + 1
        X = np.stack(np.meshgrid(*[lo[i] + cell * np.arange(self.dim[i]) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        # exact near the surface, carried outward and inward from there
        tree = cKDTree(P); k = np.round((P - lo) / cell).astype(int); ok = ((k >= 0) & (k < self.dim)).all(1)
        band = np.zeros(self.dim, bool); band[tuple(k[ok].T)] = True; band = ndimage.binary_dilation(band, iterations=3)
        Xb = X[band.ravel()]; d, i = tree.query(Xb, k=4, workers=4)
        sg = ((Xb[:, None] - P[i]) * PN[i]).sum(2).mean(1)
        D = np.zeros(self.dim); D[band] = np.where(sg < 0, -d[:, 0], d[:, 0])
        far, near = ndimage.distance_transform_edt(~band, return_indices=True)
        Dn = D[tuple(near)]
        D = np.where(band, D, Dn + np.sign(Dn) * far * cell)
        self.raw = D
        self.D = ndimage.gaussian_filter(D, sm) if sm else D
        g = norm(np.stack(np.gradient(self.D), -1))
        self.G = np.concatenate([self.D[..., None], g], -1)

    def __call__(self, P):
        r = _lookup(self.G, self.lo, self.cell, np.ascontiguousarray(P, float).reshape(-1, 3))
        return r[:, 0], norm(r[:, 1:])

    def push(self, P, gap):
        sh = P.shape; Q = P.reshape(-1, 3).copy(); gap = np.broadcast_to(gap, sh[:-1]).reshape(-1)
        for _ in range(2):
            d, n = self(Q); Q += n * np.maximum(gap - d, 0)[:, None]
        return Q.reshape(sh)


# ------------------------------------------------------------------ growing
def grow(F, P, N, L, K, comb, gap, grav=1.0, stiff=0.6, hold=0.3, lift=0.3, sub=2, extra=None, hug=None):
    """Grow strands from roots P with normals N.
    comb(p, s, dist) -> wanted direction; gap(p, s, dist) -> least distance kept from the body.
    hold: share of the length over which the comb gives way to gravity. hug(p, s): pull back toward the gap."""
    n = len(P); L = np.broadcast_to(np.asarray(L, float), (n,)); steps = (K - 1) * sub; ds = L / steps
    out = np.zeros((n, K, 3)); p = P.copy(); out[:, 0] = p
    c0 = norm(comb(p, 0.0, np.zeros(n)))
    d = norm(c0 + N * np.reshape(lift, (-1, 1)))
    down = np.array([0, -1.0, 0])
    for i in range(1, steps + 1):
        s = i / steps; dist = ds * i
        g = ss(0.0, hold, s) if np.isscalar(hold) else ss(0.0, hold, s)
        want = norm(lerp(norm(comb(p, s, dist)), down, (np.clip(g * grav, 0, 1) * np.ones(n))[:, None]))
        if extra is not None: want = norm(want + extra(p, s, dist))
        d = norm(d * stiff + want * (1 - stiff))
        q = p + d * ds[:, None]
        gp = gap(q, s, dist) * np.ones(n)
        dd, nn = F(q)
        q = q + nn * np.maximum(gp - dd, 0)[:, None]
        if hug is not None:
            h = hug(q, s) * np.ones(n)
            q = q - nn * (np.maximum(dd - gp, 0) * h)[:, None]
        d = norm(q - p); p = p + d * ds[:, None]
        if i % sub == 0: out[:, i // sub] = p
    return out


def tangents(S): return norm(np.gradient(S, axis=1))


def arclen(S):
    return np.concatenate([np.zeros((len(S), 1)), np.cumsum(np.linalg.norm(np.diff(S, axis=1), axis=2), 1)], 1)


def resample(S, K, upto=None):
    """K points evenly along each strand, optionally only its first `upto` metres."""
    A = arclen(S); out = np.zeros((len(S), K, 3))
    for i in range(len(S)):
        e = A[i, -1] if upto is None else min(upto[i], A[i, -1])
        u = np.linspace(0, e, K)
        for c in range(3): out[i, :, c] = np.interp(u, A[i], S[i, :, c])
    return out


def relax(S, it=2, k=0.5):
    S = S.copy()
    for _ in range(it): S[:, 1:-1] = lerp(S[:, 1:-1], (S[:, :-2] + S[:, 2:]) / 2, k)
    return S


def frames(S, out):
    """Side and outward vectors along strands, given a rough outward direction per point."""
    T = tangents(S); side = norm(np.cross(T, out))
    return T, side, norm(np.cross(side, T))


def clump(S, centres, pull, start=0.1, end=0.8, keep=0.15, groups=None):
    """Draw strands toward the nearest of the chosen centre strands. Returns the centre each joined."""
    C = S[centres]
    key = lambda X: np.concatenate([X[:, 0], X[:, X.shape[1] // 2]], 1)
    _, gi = cKDTree(key(C)).query(key(S))
    t = np.linspace(0, 1, S.shape[1])
    w = (ss(start, end, t)[None] * np.reshape(pull, (-1, 1)) * (1 - keep))[..., None]
    return lerp(S, C[gi], w), gi


def waves(S, out, amp, length, phase, depth=0.5, start=0.15):
    T, side, o = frames(S, out); A = arclen(S); t = np.linspace(0, 1, S.shape[1])[None]
    ph = A / np.reshape(length, (-1, 1)) * 6.283 + np.reshape(phase, (-1, 1))
    a = np.reshape(amp, (-1, 1)) * ss(start * 0.3, start + 0.3, t)
    return S + side * (a * np.sin(ph))[..., None] + o * (a * depth * np.cos(ph))[..., None]


# ------------------------------------------------------------------ occlusion through the volume of hair
@njit(cache=True, parallel=True)
def _march(G, P, N, D, steps, sigma, bias):
    n = P.shape[0]; out = np.zeros(n); bent = np.zeros((n, 3))
    for i in prange(n):
        tot = 0.0; vis = 0.0
        for k in range(D.shape[0]):
            c = N[i, 0] * D[k, 0] + N[i, 1] * D[k, 1] + N[i, 2] * D[k, 2]
            w = max(c * 0.7 + 0.3, 0.0) * (0.6 + 0.4 * max(D[k, 1] + 0.5, 0.0))
            if w <= 0: continue
            tau = 0.0
            for s in range(steps):
                r = bias + s
                x = int(P[i, 0] + D[k, 0] * r); y = int(P[i, 1] + D[k, 1] * r); z = int(P[i, 2] + D[k, 2] * r)
                if x < 0 or y < 0 or z < 0 or x >= G.shape[0] or y >= G.shape[1] or z >= G.shape[2]: break
                tau += G[x, y, z]
            v = np.exp(-tau * sigma)
            vis += w * v; tot += w
            bent[i, 0] += w * v * D[k, 0]; bent[i, 1] += w * v * D[k, 1]; bent[i, 2] += w * v * D[k, 2]
        out[i] = vis / max(tot, 1e-6)
    return out, bent


def fib(n):
    i = np.arange(n) + 0.5; phi = np.arccos(1 - 2 * i / n); th = np.pi * (1 + 5 ** 0.5) * i
    return np.stack([np.cos(th) * np.sin(phi), np.cos(phi), np.sin(th) * np.sin(phi)], 1)


class Volume:
    """Density of hair on a voxel grid, for self-shadowing."""
    def __init__(self, S, W, F=None, cell=0.006, pad=0.03):
        X = S.reshape(-1, 3); self.lo = X.min(0) - pad; self.cell = cell
        self.dim = np.ceil((X.max(0) + pad - self.lo) / cell).astype(int) + 1
        G = np.zeros(self.dim)
        # splat every segment by the area it covers
        a, b = S[:, :-1].reshape(-1, 3), S[:, 1:].reshape(-1, 3); w = W[:, :-1].reshape(-1)
        l = np.linalg.norm(b - a, axis=1); m = max(1, int(np.ceil(np.percentile(l, 95) / (cell * 0.7))))
        for j in range(m):
            q = ((a + (b - a) * (j + 0.5) / m - self.lo) / cell).astype(int)
            np.add.at(G, (q[:, 0], q[:, 1], q[:, 2]), w * l / m / cell ** 2)
        self.G = ndimage.gaussian_filter(G, 0.8)
        if F is not None:
            X = np.stack(np.meshgrid(*[self.lo[i] + cell * (np.arange(self.dim[i]) + 0.5) for i in range(3)], indexing='ij'), -1)
            d, _ = F(X.reshape(-1, 3)); self.G = self.G + (d.reshape(self.dim) < -cell * 0.5) * 3.0

    def ao(self, P, N, reach=0.08, sigma=0.6, ndir=48):
        v, b = _march(self.G, (np.asarray(P, float).reshape(-1, 3) - self.lo) / self.cell, np.asarray(N, float).reshape(-1, 3), fib(ndir),
                      int(reach / self.cell), sigma, 1.0)
        return v, norm(b)


# ------------------------------------------------------------------ cards
class Cards:
    def __init__(self): self.c = []

    def add(self, path, width, out, tile, nrm=None, twist=0.0, cols=2, bend=0.0, tint=0.0, alpha=1.0, rnd=0.5, lod=1, order=0.0,
            anchor=-1, along=(0.0, 1.0), flip=False, ao=None, cover=0.6, aok=1.0, fib=None, under=False):
        """fib: (fibres, spread, clump, frizz[, thickness]) of the lock this guide carries on desktop.
        under: the card stays beneath the fibres."""
        K = len(path); f = lambda v: np.broadcast_to(np.asarray(v, float), (K,)).copy()
        out = np.broadcast_to(np.asarray(out, float), (K, 3))
        T, side, o = frames(path[None], out[None]); T, side, o = T[0], side[0], o[0]
        tw = f(twist)[:, None]
        side = norm(side * np.cos(tw) + o * np.sin(tw))
        n = o if nrm is None else norm(np.broadcast_to(np.asarray(nrm, float), (K, 3)))
        self.c.append(dict(p=np.asarray(path, float), w=f(width), s=side, n=n, tile=TILE[tile] if isinstance(tile, str) else tile, cols=cols, bend=bend,
                           tint=f(tint), alpha=f(alpha), rnd=rnd, lod=lod, order=order, anchor=anchor, along=np.linspace(along[0], along[1], K),
                           flip=flip, ao=None if ao is None else f(ao), cover=cover, aok=aok, fib=fib))
        if under: self.c[-1]['lod'] |= 8

    def bake_ao(self, F=None, cell=0.006, reach=0.08, sigma=None, floor=0.2, bend=0.5, top=90, gamma=0.8):
        """Occlusion per point, and shading normals bent toward where the light gets in."""
        C = [c for c in self.c if c['lod'] & 1 or (c['fib'] is not None and c['cover'] > 0)]
        K = max(len(c['p']) for c in C)
        S = np.zeros((len(C), K, 3)); W = np.zeros((len(C), K))
        for i, c in enumerate(C):
            k = len(c['p']); S[i, :k] = c['p']; S[i, k:] = c['p'][-1]; W[i, :k] = c['w'] * c['cover']
        vol = Volume(S, W, F, cell)
        P = np.concatenate([c['p'] for c in self.c]); N = np.concatenate([c['n'] for c in self.c])
        # density is scaled so that the mass as a whole is about as opaque as hair is
        if sigma is None:
            occ = vol.G[(vol.G > 1e-3) & (vol.G < 2.9)]
            sigma = 2.5 / max(np.mean(occ) * reach / cell * 0.4, 1e-3) if len(occ) else 1.0
        v, b = vol.ao(P, N, reach, sigma)
        v = np.clip(v / max(np.percentile(v, top), 1e-3), 0, 1) ** gamma
        o = 0
        for c in self.c:
            k = len(c['p']); a = v[o:o + k]; bb = b[o:o + k]; o += k
            a = np.convolve(np.r_[a[0], a, a[-1]], [0.25, 0.5, 0.25], 'valid')
            c['ao'] = np.clip(floor + (1 - floor) * a * c['aok'], 0, 1) if c['ao'] is None else c['ao']
            if bend: c['n'] = norm(lerp(c['n'], bb, bend * (np.linalg.norm(bb, axis=1) > 0.5)[:, None]))
        self.vol = vol
        return vol


QS = 1 / 40000
WS = 0.0004


def pack(pk, cards, quiet=False, thick=None, **meta):
    C = sorted(cards.c, key=lambda c: c['order'])
    u8 = lambda v: np.round(np.clip(v, 0, 1) * 255)
    i8 = lambda v: np.round(np.clip(v, -1, 1) * 127)
    cat = lambda k: np.concatenate([c[k] for c in C])
    hdr = np.array([[len(c['p']), c['tile'], c['cols'], c['lod'], round(c['rnd'] * 255), round(min(c['bend'], 1) * 255), int(c['flip']), thick[i] if thick else 0] for i, c in enumerate(C)])
    e = dict(n=len(C), hdr=pk.mesh(hdr, 'u1', 8), pos=pk.add(np.round(cat('p') / QS), 'i2', 3),
             side=pk.mesh(np.c_[i8(cat('s')), np.clip(np.round(cat('w') / WS), 0, 255) - 128], 'i1', 4),
             nrm=pk.mesh(np.c_[i8(cat('n')), u8(cat('ao')) - 128], 'i1', 4),
             att=pk.mesh(np.c_[u8(cat('tint')), u8(cat('alpha')), u8(cat('along')), np.zeros(sum(len(c['p']) for c in C))], 'u1', 4), **meta)
    anc = np.array([c['anchor'] for c in C])
    if (anc >= 0).all(): e['anc'] = pk.add(anc, 'u2')
    tris = [sum((len(c['p']) - 1) * (c['cols'] - 1) * 2 for c in C if c['lod'] >> l & 1) for l in range(3)]
    if not quiet: print(f"  {meta.get('name')}: {len(C)} cards, tris {tris}")
    return e


def pack_fibres(pk, cards, fibre, **meta):
    """Guides for single fibres. fibre['total'] shares that many fibres out by each guide's weight."""
    C = [c for c in cards.c if c['fib'] is not None and c['fib'][0] > 0]
    fibre = dict(fibre); total = fibre.pop('total', None); K = fibre.pop('K', 12)
    wts = np.array([c['fib'][0] for c in C], float)
    cnt = wts * (total / wts.sum() if total else 1)
    rng = np.random.default_rng(len(C)); cnt = np.minimum(255, np.floor(cnt) + (rng.random(len(C)) < cnt % 1)).astype(int)
    G = Cards(); F = []
    for c, k in zip(C, cnt):
        if k <= 0: continue
        g = dict(c); n = len(c['p'])
        if n > K:
            u = np.linspace(0, n - 1, K); i = np.arange(n)
            for key in ('p', 's', 'n', 'w', 'tint', 'alpha', 'along', 'ao'):
                v = c[key]; g[key] = np.stack([np.interp(u, i, v[:, a]) for a in range(3)], 1) if v.ndim == 2 else np.interp(u, i, v)
            g['s'], g['n'] = norm(g['s']), norm(g['n'])
        f = list(c['fib']) + [1.0] * (5 - len(c['fib']))
        g['lod'] = 1; g['tile'] = 0; g['cols'] = 2; g['bend'] = 0; g['thick'] = f[4]; g['order'] = len(G.c)
        G.c.append(g); F.append([k, round(np.clip(f[1] / 2, 0, 1) * 255), round(np.clip(f[2], 0, 1) * 255), round(np.clip(f[3], 0, 1) * 255)])
    e = pack(pk, G, quiet=True, thick=[min(255, round(g['thick'] * 128)) for g in G.c], name=meta['name'], kind=meta['kind'])
    e['fib'] = pk.mesh(np.array(F), 'u1', 4); e['fibre'] = fibre
    print(f"  {meta['name']}: {cnt.sum()} fibres on {len(G.c)} guides, {cnt.sum() * (fibre['seg'] - 1) * 2} tris")
    return e, G


def save(name, hd, parts):
    """parts: list of (Cards, meta). A `fibre` entry in meta adds guides for single hairs."""
    hi = []
    for cards, meta in parts:
        if 'fibre' in meta: hi.append((cards, meta))
    if hi:
        pk = Pack(qs=QS, ws=WS, parts=[]); used = set()
        for cards, meta in hi:
            e, G = pack_fibres(pk, cards, **meta); pk.meta['parts'].append(e)
            used |= {int(c['anchor']) for c in G.c if c['anchor'] >= 0}
        anchors(pk, hd, used); pk.save(f'groom/{name}.hi.bin')
    pk = Pack(qs=QS, ws=WS, tiles=r4(tile_rects(), 5), parts=[])
    used = set()
    for cards, meta in parts:
        meta = {k: v for k, v in meta.items() if k != 'fibre'}
        cards = _only(cards, lambda c: c['lod'] & 15)
        pk.meta['parts'].append(pack(pk, cards, **meta))
        used |= {int(c['anchor']) for c in cards.c if c['anchor'] >= 0}
    anchors(pk, hd, used)
    return pk.save(f'groom/{name}.bin')


def _only(cards, keep):
    o = Cards(); o.c = [c for c in cards.c if keep(c)]; return o


def anchors(pk, hd, used):
    # where the anchors stood when the groom was grown, so that it sits right on the face as built
    used = np.array(sorted(used), int)
    if len(used):
        pk.meta['anc'] = pk.add(used, 'u2'); pk.meta['ancp'] = pk.add(np.round(hd.V[hd.ht.vid[used]] / QS), 'i2', 3)


# ------------------------------------------------------------------ preview
def preview(hd, groups, path, yaws=(0, 0.7, 1.57, 3.14), col=(0.45, 0.35, 0.25), extent=0.42, center=(0, 0.27, 0.02), W=400):
    """Quick look at the shape of a groom."""
    V, T, C, N = [], [], [], []; o = 0
    for cards in groups:
        for c in cards.c:
            if not c['lod'] & 1: continue
            k = len(c['p']); h = c['s'] * c['w'][:, None] * 0.4
            V += [c['p'] - h, c['p'] + h]; N += [c['n'], c['n']]
            a = (c['ao'] if c['ao'] is not None else np.ones(k))[:, None] * np.array(col) * (0.8 + 0.4 * c['rnd'])
            C += [a, a]
            i = np.arange(k - 1) + o; T += [np.c_[i, i + 1, i + k], np.c_[i + 1, i + k + 1, i + k]]; o += 2 * k
    m = [dict(V=hd.V, T=hd.T, col=(0.75, 0.6, 0.52)), dict(V=np.concatenate(V), T=np.concatenate(T), C=np.concatenate(C), N=np.concatenate(N), spec=0.03)]
    save_img(sheet([render(m, y, 0.1, center, extent, W, W) for y in yaws], len(yaws)), path)


# ------------------------------------------------------------------ roots painted into the skin
class Roots:
    """Strands drawn into the UV layout of the head, which portrait.py lays over the albedo."""
    def __init__(self, hd, n=2048):
        import skin
        self.hd, self.n = hd, n; m = self.m = skin.hmap(n)
        H = hd.H; k = H.faces(hd.ext); self.T = H.T[k]; self.UV = gnm.head_uv()[hd.ext[m.ST].all(1)]
        self.S = Surface(hd.V, self.T); self.layers = []

    def px(self, P):
        ti, bw, _ = self.S.closest(P.reshape(-1, 3))
        uv = (self.UV[ti] * bw[..., None]).sum(1)
        return np.stack([uv[:, 0] * self.n, (1 - uv[:, 1]) * self.n], -1).reshape(P.shape[:-1] + (2,))

    def add(self, S, color, color2=None, tint=0.0, wid=0.8, alpha=0.7, rng=None, haze=0.0, fill=None, most=1.0, under=0.0):
        """S [n,K,3] strands on the skin. fill: per-vertex cover laid beneath them."""
        rng = rng or np.random.default_rng(0); n, K = S.shape[:2]
        q = self.px(S)
        ok = np.linalg.norm(np.diff(q, axis=1), axis=2).max(1) < 40
        t = np.broadcast_to(np.asarray(tint, float), (n,))
        pick = (rng.random(n) < t).astype(float)
        val = rng.uniform(0.6, 1.0, n)
        attr = np.broadcast_to(np.stack([val, pick, np.zeros(n)], 1)[:, None], (n, K, 3))
        img, acc = draw(q[ok], attr[ok], (wid * rng.uniform(0.7, 1.3, n))[ok], (alpha * rng.uniform(0.6, 1.2, n)).clip(0, 1)[ok], self.n, self.n, taper=0.5, fade_in=0.1, fade_out=0.3, fill=(0.7, 0, 0))
        known = acc > 0.05
        if known.any():
            sm = cv2.resize(img * acc[..., None], (256, 256), interpolation=cv2.INTER_AREA); sa = cv2.resize(acc, (256, 256), interpolation=cv2.INTER_AREA)
            sm = cv2.GaussianBlur(sm, (0, 0), 3) / np.maximum(cv2.GaussianBlur(sa, (0, 0), 3), 1e-4)[..., None]
            sm = cv2.resize(sm, (self.n, self.n)); img = np.where(known[..., None], img, sm)
        cov = acc.copy()
        if haze: cov = 1 - (1 - cov) * (1 - np.clip(cv2.GaussianBlur(acc, (0, 0), 6) * haze, 0, 1))
        if fill is not None:
            f = self.m.bake(fill, self.m.ST).astype(np.float32); cov = 1 - (1 - cov) * (1 - f)
        self.layers.append(dict(cov=np.clip(cov, 0, most).astype(np.float16), val=img[..., 0].astype(np.float16), pick=img[..., 1].astype(np.float16),
                                color=color, color2=color2 or color, under=under))

    def save(self, shade=None):
        pickle_ = dict(layers=self.layers, shade=shade)
        import pickle; pickle.dump(pickle_, open(f'{CACHE}/roots_{self.hd.name}.pkl', 'wb'))


def on_skin(hd, idx, flow, L, rng, K=5, jit=0.25):
    """Short strands lying on the skin from samples idx."""
    p, n = hd.P[idx].copy(), hd.PN[idx]; m = len(p); L = np.broadcast_to(L, (m,))
    out = np.zeros((m, K, 3)); out[:, 0] = p; off = rng.normal(0, jit, (m, 3))
    for k in range(1, K):
        f = flow(p, idx); f = norm(f + off); f = norm(f - n * (f * n).sum(1, keepdims=True))
        p, n = hd.snap(p + f * (L / (K - 1))[:, None]); out[:, k] = p
    return out
