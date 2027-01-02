"""Small orthographic G-buffer rasteriser used to bake foliage cards, impostors and previews."""
import math
import numpy as np
from numba import njit


@njit(cache=True)
def _raster(P, A, I, M, tex, toff, tsize, W, H, cut, wrap, zbuf, gbuf, mbuf):
    na = A.shape[1]
    for t in range(I.shape[0]):
        i0, i1, i2 = I[t, 0], I[t, 1], I[t, 2]
        x0, y0, z0 = P[i0, 0], P[i0, 1], P[i0, 2]
        x1, y1, z1 = P[i1, 0], P[i1, 1], P[i1, 2]
        x2, y2, z2 = P[i2, 0], P[i2, 1], P[i2, 2]
        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(area) < 1e-12: continue
        inv = 1.0 / area
        minx = max(0, int(math.floor(min(x0, min(x1, x2))))); maxx = min(W - 1, int(math.ceil(max(x0, max(x1, x2)))))
        miny = max(0, int(math.floor(min(y0, min(y1, y2))))); maxy = min(H - 1, int(math.ceil(max(y0, max(y1, y2)))))
        m = M[t]; tw = tsize[m, 0]; th = tsize[m, 1]; off = toff[m]
        for y in range(miny, maxy + 1):
            py = y + 0.5
            for x in range(minx, maxx + 1):
                px = x + 0.5
                w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) * inv
                w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) * inv
                w2 = 1.0 - w0 - w1
                if w0 < 0 or w1 < 0 or w2 < 0: continue
                z = w0 * z0 + w1 * z1 + w2 * z2
                if z >= zbuf[y, x]: continue
                u = w0 * A[i0, 0] + w1 * A[i1, 0] + w2 * A[i2, 0]
                v = w0 * A[i0, 1] + w1 * A[i1, 1] + w2 * A[i2, 1]
                if wrap[m]:
                    u = u - math.floor(u); v = v - math.floor(v)
                tx = min(tw - 1, max(0, int(u * tw))); ty = min(th - 1, max(0, int(v * th)))
                k = off + ty * tw + tx
                if tex[k, 3] < cut: continue
                zbuf[y, x] = z; mbuf[y, x] = m
                for c in range(na):
                    gbuf[y, x, c] = w0 * A[i0, c] + w1 * A[i1, c] + w2 * A[i2, c]
                for c in range(tex.shape[1]):
                    gbuf[y, x, na + c] = tex[k, c]


class Scene:
    """Collects triangles with attributes [u, v, nx, ny, nz, r, g, b, extra...] and per-material textures."""

    def __init__(self):
        self.P, self.A, self.I, self.M, self.tex, self.wrap = [], [], [], [], [], []
        self.n = 0

    def material(self, tex, wrap=False):
        """tex: float (h, w, >=4) with alpha in channel 3; extra channels pass through."""
        self.tex.append(np.asarray(tex, np.float32)); self.wrap.append(wrap)
        return len(self.tex) - 1

    def add(self, P, I, uv, nrm, col, mat, extra=None):
        P = np.asarray(P, np.float32); n = len(P)
        col = np.broadcast_to(np.asarray(col, np.float32), (n, 3))
        ex = np.zeros((n, 2), np.float32) if extra is None else np.broadcast_to(np.asarray(extra, np.float32), (n, 2))
        self.P.append(P); self.A.append(np.hstack([uv, nrm, col, ex]).astype(np.float32))
        I = np.asarray(I, np.int64).reshape(-1, 3); self.I.append(I + self.n); self.M.append(np.full(len(I), mat, np.int64)); self.n += n

    def extend(self, o, fp, fn, gain=1.0):
        """Appends another scene through position and normal transforms."""
        m0 = len(self.tex); self.tex += o.tex; self.wrap += o.wrap
        A = np.concatenate(o.A).copy(); A[:, 2:5] = fn(A[:, 2:5]); A[:, 5:8] *= gain
        self.P.append(fp(np.concatenate(o.P)).astype(np.float32)); self.A.append(A)
        self.I.append(np.concatenate(o.I) + self.n); self.M.append(np.concatenate(o.M) + m0); self.n += o.n

    def freeze(self):
        self._P = np.concatenate(self.P); self._A = np.concatenate(self.A); self._I = np.concatenate(self.I); self._M = np.concatenate(self.M)
        ch = max(t.shape[2] for t in self.tex)
        ts = [np.dstack([t, np.zeros(t.shape[:2] + (ch - t.shape[2],), np.float32)]) if t.shape[2] < ch else t for t in self.tex]
        self._T = np.concatenate([t.reshape(-1, ch) for t in ts]).astype(np.float32)
        self._S = np.array([[t.shape[1], t.shape[0]] for t in ts], np.int64)
        self._O = np.concatenate([[0], np.cumsum([t.shape[0] * t.shape[1] for t in ts])[:-1]]).astype(np.int64)
        self._W = np.array(self.wrap, np.bool_)
        return self

    def render(self, R, center, half, W, H, cut=0.5, depth_only=False):
        """R: 3x3 rows = right, up, forward (view direction). half: half-width in metres (or (hw, hh))."""
        if not hasattr(self, '_P'): self.freeze()
        hw, hh = (half, half * H / W) if np.isscalar(half) else half
        Q = (self._P - np.asarray(center, np.float32)) @ np.asarray(R, np.float32).T
        S = np.empty_like(Q); S[:, 0] = (Q[:, 0] / hw * 0.5 + 0.5) * W; S[:, 1] = (0.5 - Q[:, 1] / hh * 0.5) * H; S[:, 2] = Q[:, 2]
        na = self._A.shape[1]
        z = np.full((H, W), 1e9, np.float32); g = np.zeros((H, W, na + self._T.shape[1]), np.float32); m = np.full((H, W), -1, np.int32)
        _raster(S, self._A, self._I, self._M, self._T, self._O, self._S, W, H, cut, self._W, z, g, m)
        return dict(z=z, mask=m >= 0, mat=m, uv=g[..., 0:2], n=g[..., 2:5], col=g[..., 5:8], ex=g[..., 8:10], tex=g[..., na:])


def basis(fwd, up=(0, 1, 0)):
    f = np.asarray(fwd, float); f /= np.linalg.norm(f)
    r = np.cross(f, up)
    if np.linalg.norm(r) < 1e-6: r = np.cross(f, (0, 0, 1))
    r /= np.linalg.norm(r); u = np.cross(r, f)
    return np.array([r, u, f])


def downsample(img, mask, k):
    """Box-filters by k, averaging only covered samples. Returns (img, coverage)."""
    H, W = mask.shape[0] // k, mask.shape[1] // k
    m = mask[:H * k, :W * k].astype(np.float32)
    cov = m.reshape(H, k, W, k).mean((1, 3))
    if img.ndim == 2: img = img[..., None]
    s = (img[:H * k, :W * k] * m[..., None]).reshape(H, k, W, k, -1).sum((1, 3))
    return s / np.maximum(cov * k * k, 1e-6)[..., None], cov


def hemi_dirs(n, up=(0, 1, 0), lo=-0.2):
    i = np.arange(n) + 0.5; y = 1 - (1 - lo) * i / n; r = np.sqrt(1 - y * y); a = i * 2.39996
    return np.stack([np.cos(a) * r, y, np.sin(a) * r], 1)
