"""Fine coordinates around the eyes, lips and nostrils of the template head, measured from the edges one sees."""
import functools
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnm, lids


def _front(V, T, c, ext, n):
    P = np.stack([((V[:, 0] - c[0]) / ext + 0.5) * n, (0.5 - (V[:, 1] - c[1]) / ext) * n, -V[:, 2]], 1)
    tid, b, zb = raster(P, T, n, n)
    return tid, zb


@functools.lru_cache(None)
def rim(sg, K=160):
    """The outline of one eye opening as seen from the front: (upper, lower) polylines in template space,
    inner to outer corner, each lying on the front edge of the lid."""
    H = gnm.head(); V = H.V; c = H.J[lids.eye_of(sg)]
    T = H.T[H.faces(H.g('skin_exterior'))]
    T = T[(np.linalg.norm(V[T].mean(1) - c, axis=1) < 0.05)]
    n, ext = 800, 0.06
    tid, zb = _front(V, T, c, ext, n)
    lab, _ = ndimage.label(tid < 0); hole = lab == lab[n // 2 + 20, n // 2]
    assert hole.sum() < n * n / 4
    cols = np.where(hole.any(0))[0]
    top = np.array([np.where(hole[:, i])[0].min() for i in cols]); bot = np.array([np.where(hole[:, i])[0].max() for i in cols])
    def pts(rows, off):
        r = np.clip(rows + off, 0, n - 1)
        z = -zb[r, cols]; z = np.where(np.isfinite(z), z, np.nanmedian(np.where(np.isfinite(z), z, np.nan)))
        x = c[0] + ((cols + 0.5) / n - 0.5) * ext; y = c[1] + (0.5 - (rows + 0.5) / n) * ext
        P = np.stack([x, y, z], 1)
        if sg < 0: P = P[::-1]
        P[:, 1] = ndimage.gaussian_filter1d(P[:, 1], 6, mode='nearest'); P[:, 2] = ndimage.gaussian_filter1d(P[:, 2], 10, mode='nearest')
        return lids.curve(P, np.linspace(0, 1, K))
    up, lo = pts(top, -6), pts(bot, 6)
    for i in (0, -1): up[i] = lo[i] = (up[i] + lo[i]) / 2
    return up, lo


def around_eye(P):
    """For points P in template space: distance from the visible rim in the frontal plane (negative inside the
    opening), whether above it (1) or below (0), position along the eye (0 inner .. 1 outer), and how far behind the rim."""
    H = gnm.head(); out = np.zeros((len(P), 4)); out[:, 0] = 1.0
    for sg in (1, -1):
        up, lo = rim(sg); c = H.J[lids.eye_of(sg)]
        s = np.where((P[:, 0] * sg > 0) & (np.linalg.norm(P - c, axis=1) < 0.05))[0]
        if not len(s): continue
        Q = P[s]
        du, iu = cKDTree(up[:, :2]).query(Q[:, :2]); dl, il = cKDTree(lo[:, :2]).query(Q[:, :2])
        hu, hl = lids.height_at(up), lids.height_at(lo)
        x = Q[:, 0]; yu, yl = hu(x), hl(x)
        f = (x - up[0, 0]) / (up[-1, 0] - up[0, 0])
        inside = (f > 0) & (f < 1) & (Q[:, 1] < yu) & (Q[:, 1] > yl)
        mid = (yu + yl) / 2
        above = ss(-0.0015, 0.0015, Q[:, 1] - mid)
        near_up = du < dl
        d = np.minimum(du, dl); d = np.where(inside, -d, d)
        rz = np.where(near_up, up[iu, 2], lo[il, 2])
        along = np.where(near_up, iu, il) / (len(up) - 1)
        out[s] = np.stack([d, above, along, rz - Q[:, 2]], 1)
    return out


@functools.lru_cache(None)
def mouth_line():
    H = gnm.head(); T = H.T[H.faces(H.g('skin_exterior'))]
    l = next(l for l in loops(T) if abs(H.V[l, 0].mean()) < 0.005 and H.V[l, 1].mean() > 0.2)
    P = H.V[np.r_[l, l[0]]]
    return lids.curve(P, np.linspace(0, 1, 400))


@functools.lru_cache(None)
def nostril_lines():
    H = gnm.head(); T = H.T[H.faces(H.g('skin_exterior'))]
    return np.concatenate([lids.curve(H.V[np.r_[l, l[0]]], np.linspace(0, 1, 100)) for l in loops(T) if 0.25 < H.V[l, 1].mean() < 0.27])


@functools.lru_cache(None)
def fields(n):
    """Per-texel fields: rimd, above, along, behind (eyes); dmouth, upper lip side; dnost."""
    def make():
        import skin
        H = gnm.head(); m = skin.hmap(n); P = m.get(H.V, m.ST)
        e = around_eye(P)
        dm = cKDTree(mouth_line()).query(P)[0]
        dn = cKDTree(nostril_lines()).query(P)[0]
        # which lip: by the model's own groups, spread a little
        A = lids.adj()
        ul = smooth(H.g('upper_lip').astype(float) - H.g('lower_lip').astype(float), A, 6)
        out = {k: m.img(e[:, i]).astype(np.float32) for i, k in enumerate(('rimd', 'above', 'along', 'behind'))}
        out['dmouth'] = m.img(dm).astype(np.float32); out['dnost'] = m.img(dn).astype(np.float32)
        out['ulip'] = m.img(m.get(ul, m.ST)).astype(np.float32)
        return out
    return cached(f'feat1_{n}', make)
