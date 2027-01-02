"""Carapace grown over the heads of singers, and the cords they have for hair."""
import math
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from kit import norm, sstep, join, spline, grid
from head import hairline
import scute
from scute import finish, horn, mark

SHELL, CHITIN, HAIR, STRAND = 10, 4, 6, 7


class Skull:
    """The outer surface of a head as a radius for every direction from its centre."""
    def __init__(s, sc):
        import hair
        h = s.h = sc.h; s.u = h.u; s.c = np.array([0, h.eye[1] + 0.0 * h.u, h.c[2]])
        t = h.T[h.face_t]; ear = np.zeros(len(h.v), bool); ear[h.ear_i] = True; t = t[~ear[t].any(1)]
        k, w = hair.sample(t, h.v, 40000, np.random.default_rng(1)); P = hair.at(h.v, t, k, w) - s.c
        r = np.linalg.norm(P, axis=1); D = P / r[:, None]
        tree = cKDTree(D)
        # a smoothed table for the cranium
        s.na, s.ne = 96, 64
        az, el = np.meshgrid(np.linspace(-math.pi, math.pi, s.na, endpoint=False), np.linspace(-1.3, 1.57, s.ne))
        Q = s.dir(az, el).reshape(-1, 3); d, i = tree.query(Q, 12)
        R = np.where(d[:, 0] < 0.15, np.percentile(r[i], 70, axis=1), np.nan).reshape(az.shape)
        bad = np.isnan(R); idx = ndimage.distance_transform_edt(bad, return_distances=False, return_indices=True); R = R[tuple(idx)]
        s.R = ndimage.gaussian_filter(R, 2.0, mode=('nearest', 'wrap'))

    @staticmethod
    def dir(az, el): return np.stack([np.sin(az) * np.cos(el), np.sin(el) * np.ones_like(az), np.cos(az) * np.cos(el)], -1)

    def rad(s, az, el):
        i = (np.asarray(el) + 1.3) / 2.87 * (s.ne - 1); j = (np.asarray(az) + math.pi) / (2 * math.pi) * s.na
        i, j = np.broadcast_arrays(i, j)
        return ndimage.map_coordinates(s.R, [np.clip(i, 0, s.ne - 1).ravel(), j.ravel() % s.na], order=1, mode='grid-wrap').reshape(i.shape)

    def at(s, az, el, off=0.0):
        return s.c + s.dir(az, el) * (s.rad(az, el) + off)[..., None]

    def over(s, x, y):
        """Direction for a point on a map unrolled over the crown: y runs from brow (0) over the top (pi/2) to the nape, x sideways."""
        D = np.stack([np.sin(x) * np.ones_like(y), np.cos(x) * np.sin(y), np.cos(x) * np.cos(y)], -1)
        return np.arctan2(D[..., 0], D[..., 2]), np.arcsin(np.clip(D[..., 1], -1, 1))


def scale(S, path, w, lift, rise, point=0.3, ridge=0.004, nu=9, nv=7, taper=0.4, root=0.6, sink=0.004, th=0.005, curve=1.3, over=True):
    """A scute laid along a path over the head. path: points in (x, y) of the unrolled crown, or (az, el)."""
    u = S.u; q = spline([[a, b, 0] for a, b in path], 40)[:, :2]
    ext = q[-1] + (q[-1] - q[-6]) / np.linalg.norm(q[-1] - q[-6]) * point * 2
    q = np.concatenate([q, ext[None]]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); L0 = L[-2]
    us = np.unique(np.round(np.concatenate([np.linspace(-1, 1, nu), [-0.1, 0, 0.1]]), 3))
    U, V = np.meshgrid(us, np.linspace(0, 1, nv))
    d = (L0 + point * (1 - np.abs(U) ** curve)) * V
    cx, cy = np.interp(d, L, q[:, 0]), np.interp(d, L, q[:, 1])
    g = np.gradient(q, axis=0); tx, ty = np.interp(d, L, g[:, 0]), np.interp(d, L, g[:, 1]); n = np.hypot(tx, ty) + 1e-9
    W = w * (root + (1 - root) * np.sin(np.minimum(V * 1.8, 1) * 1.57)) * (1 - taper * V ** 2.5)
    X, Y = cx - ty / n * U * W, cy + tx / n * U * W
    az, el = S.over(X, Y) if over else (X, Y)
    N = S.dir(az, el)
    across = np.sqrt(np.maximum(1 - U ** 2, 0))
    H = -sink + (sink + lift + rise * V ** 1.2) * sstep(0, 0.3, V) * (0.3 + 0.7 * across)
    H = H + ridge * np.maximum(1 - np.abs(U) * 3, 0) ** 1.3 * sstep(0.05, 0.6, V)
    R = S.rad(az, el)
    P = S.c + N * (R + H * u)[..., None]
    return finish(P, N, 'chitin', SHELL, CHITIN, th=th * u, edges='blr', shade=0.6 + 0.45 * sstep(0, 0.7, V), bevel=0.0012 * u)


def spur(pts, r, **kw):
    L = np.linalg.norm(np.diff(np.asarray(pts), axis=0), axis=1).sum()
    m = horn(pts, r, **kw); return mark(m, 'horn', SHELL, CHITIN, m.a['shade'], (r * 4, L), scute._rng.random())


def cap(S, drop, th):
    """A thin underlayer so no scalp shows between plates."""
    az, v = np.meshgrid(np.linspace(-math.pi, math.pi, 48, endpoint=False), np.linspace(0, 1, 14))
    # find the hairline along each meridian
    els = np.linspace(-1.0, 1.5, 80); e0 = []
    for a in az[0]:
        f = hairline(S.h, S.at(np.full(80, a), els)); e0.append(els[np.argmax(f > drop)])
    e0 = ndimage.gaussian_filter1d(np.array(e0), 1.5, mode='wrap')
    el = e0 + (1.56 - e0) * v
    P = S.at(az, el, (-0.002 + (th + 0.002) * sstep(0, 0.25, v)) * S.u)
    g = grid(P, True).outward(S.c)
    return mark(g, 'chitin', SHELL, CHITIN, 0.55, (0.5, 0.2), 0.3)


def crest(sc, big=False):
    S = Skull(sc); u = S.u; h = S.h; out = []; scute._rng = np.random.default_rng(5)
    b = 0.62 if h.key == 'm' else 0.66  # where the brow begins on the unrolled crown
    if big:
        out.append(cap(S, -0.012, 0.006))
        # rows of overlapping plates from the nape forward, so each laps the one behind
        for row, (y, n, w, L) in enumerate(((2.9, 1, 0.5, 0.7), (2.2, 1, 0.55, 0.8), (1.45, 1, 0.55, 0.85), (b - 0.16, 1, 0.5, 0.95))):
            for j in range(n, -1, -1):
                for sg in ((1, -1) if j else (1,)):
                    x = sg * j * 0.72
                    lift = 0.006 + 0.003 * row + 0.003 * (n - j)
                    out.append(scale(S, [(x, y + 0.08 * j), (x * 1.05, y + L * 0.5), (x * 1.1, y + L)], w, lift, 0.012, 0.3, 0.007, 11, 7, 0.35, 0.7, curve=1.8))
        for sg in (1, -1):
            # heavy brow sweeping back over the temples
            out.append(scale(S, [(sg * 0.05, 0.56), (sg * 0.5, 0.47), (sg * 1.0, 0.45), (sg * 1.6, 0.55)], 0.17, 0.006, 0.012, 0.4, 0.006, 7, 10, 0.3, 0.7, over=False))
            p = S.at(sg * 1.3, 0.6, 0.012 * u)
            out.append(spur([p, p + np.array([sg * 0.02, 0.025, -0.06]) * u, p + np.array([sg * 0.025, 0.04, -0.13]) * u], 0.016 * u, n=9, seg=7, flat=0.55, up=(sg, 0.5, 0)))
    else:
        out.append(cap(S, 0.014, 0.003))
        for row, (y, n, w, L) in enumerate(((1.9, 1, 0.36, 0.75), (1.3, 1, 0.38, 0.75), (b + 0.1, 1, 0.34, 0.7))):
            for j in range(n, -1, -1):
                for sg in ((1, -1) if j else (1,)):
                    x = sg * j * 0.6
                    out.append(scale(S, [(x, y + 0.1 * j), (x * 1.1, y + L * 0.5), (x * 1.2, y + L)], w, 0.003 + 0.002 * row, 0.006, 0.3, 0.004, 9, 6, curve=1.8))
        for sg in (1, -1):
            out.append(scale(S, [(sg * 0.6, 0.62), (sg * 0.9, 0.56), (sg * 1.3, 0.55), (sg * 1.8, 0.62)], 0.12, 0.003, 0.006, 0.4, 0.003, 7, 10, 0.3, 0.5, over=False))
    return join(out)


def cords(sc, length=0.3):
    """Thick, tapering strands gathered back from the crown."""
    import hair
    S = Skull(sc); u = S.u; r = np.random.default_rng(8); out = []
    n = 64
    for i in range(n):
        f = (i * 0.618) % 1; sg = 1 if i % 2 else -1
        az = sg * (1.35 + 1.78 * f); el = r.uniform(-0.5, 0.7)
        p = S.at(az, el, -0.004); d = S.dir(az, el)
        L = length * u * r.uniform(0.7, 1.15); t = np.linspace(0, 1, 16)[:, None]
        ph = az * 3 + r.normal(0, 0.5)
        path = p + d * 0.018 * u * np.sqrt(t) * (1 - 0.6 * t) + np.array([0, -L, -0.05 * u]) * t ** 1.2
        path = path + np.stack([np.sin(t[:, 0] * 7 + ph), 0 * t[:, 0], np.cos(t[:, 0] * 6 + ph)], 1) * 0.009 * u * t
        path = hair.smooth_path(sc.push(path, (0.006 + 0.035 * t[:, 0]) * u)[None], 3)[0]
        rad = r.uniform(0.004, 0.0065) * u
        m = horn(path, rad, n=12, seg=5, flat=0.85, up=tuple(d), taper=0.55)
        m.a['shade'] = np.repeat((0.5 + 0.5 * sstep(0, 0.5, np.linspace(0, 1, 12))) * r.uniform(0.75, 1.15), 6)
        out.append(mark(m, 'cord', HAIR, STRAND, m.a['shade'], (rad * 6, L), r.random()))
    return join(out)
