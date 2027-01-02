"""The skull of the template head as a polar height field, ears removed."""
import functools
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnm

C0 = np.array([0.0, 0.292, 0.026])
POLE = norm([0.0, 1.0, -0.22])
FWD = norm(np.array([0, 0, 1.0]) - POLE * POLE[2])
SIDE = np.cross(POLE, FWD)
AMAX = 2.45          # polar extent of the dome
NA, NB = 160, 256


def to_sph(P):
    d = np.asarray(P) - C0; r = np.linalg.norm(d, axis=-1); d = d / r[..., None]
    a = np.arccos(np.clip(d @ POLE, -1, 1)); b = np.arctan2(d @ SIDE, d @ FWD)
    return a, b, r


def from_sph(a, b):
    a = np.asarray(a)[..., None]; b = np.asarray(b)[..., None]
    return np.cos(a) * POLE + np.sin(a) * (np.cos(b) * FWD + np.sin(b) * SIDE)


def grid_lookup(G, a, b):
    """Bilinear lookup in a (NA, NB) polar grid with wrap in b."""
    fa = np.clip(np.asarray(a) / AMAX * (NA - 1), 0, NA - 1.001)
    fb = (np.asarray(b) / (2 * np.pi) % 1.0) * NB
    ia = fa.astype(int); ib = fb.astype(int) % NB; jb = (ib + 1) % NB
    ta = fa - ia; tb = fb - np.floor(fb)
    if G.ndim == 3: ta = ta[..., None]; tb = tb[..., None]
    return (G[ia, ib] * (1 - tb) + G[ia, jb] * tb) * (1 - ta) + (G[ia + 1, ib] * (1 - tb) + G[ia + 1, jb] * tb) * ta


def grid_blur(G, s):
    """Blur a polar grid, wrapping in azimuth and widening the kernel toward the pole."""
    out = ndimage.gaussian_filter(G, (s, s) + ((0,) if G.ndim == 3 else ()), mode=('nearest', 'wrap') + (('nearest',) if G.ndim == 3 else ()))
    a = np.linspace(0, AMAX, NA)
    for i in range(NA):
        k = s / max(np.sin(a[i]), 0.05)
        if k > s * 1.3:
            out[i] = ndimage.gaussian_filter1d(out[i], min(k, NB / 4), axis=0, mode='wrap')
    return out


@functools.lru_cache(None)
def dome():
    def make():
        H = gnm.head(); V = H.V.copy(); A = faces_adj()
        ext = H.g('skin_exterior')
        ears = smooth(H.g('ears').astype(float), A, 6)
        # flatten the ears away
        m = np.clip(ears * 3, 0, 1)
        V = smooth(V, A, 150, 0.8, m)
        T = H.T[H.faces(ext)]
        rng = np.random.default_rng(0)
        tri = V[T]; area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
        idx = rng.choice(len(T), 1500000, p=area / area.sum())
        u = rng.random((len(idx), 2)); f = u.sum(1) > 1; u[f] = 1 - u[f]
        P = tri[idx, 0] + (tri[idx, 1] - tri[idx, 0]) * u[:, :1] + (tri[idx, 2] - tri[idx, 0]) * u[:, 1:]
        a, b, r = to_sph(P)
        k = a < AMAX + 0.02
        ia = np.clip(np.round(a[k] / AMAX * (NA - 1)).astype(int), 0, NA - 1); ib = np.round((b[k] / (2 * np.pi) % 1) * NB).astype(int) % NB
        R = np.zeros((NA, NB)); np.maximum.at(R, (ia, ib), r[k])
        miss = R == 0
        if miss.any():
            big = np.concatenate([R, R, R], 1); _, (iy, ix) = ndimage.distance_transform_edt(big == 0, return_indices=True)
            R = big[iy, ix][:, NB:2 * NB]
        R[0] = R[1:3].mean()
        Rs = grid_blur(R, 1.2)
        return np.maximum(Rs, grid_blur(R, 0.6) - 0.0005)
    return cached('dome1', make)


def faces_adj():
    import faces; return faces.head_adj()


@functools.lru_cache(None)
def surface():
    H = gnm.head(); A = faces_adj(); V = H.V + (smooth(H.V, A, 60, 0.7) - H.V) * H.g('ears')[:, None]
    return Surface(V, H.T[H.faces(H.g('skin_exterior'))])
