"""Building blocks for tailored garments: gridded cloth, hulls fitted to the body, and the maps baked onto them."""
import math
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from common import *
from rig import *
from raster import bake, raster, dense, occlusion, sample
from form import form, NA

# Surface classes known to js/cast/shade.js: roughness, sheen.
MATS = ['wool', 'tweed', 'cotton', 'leather', 'satin', 'knit', 'felt', 'metal', 'skin', 'plain', 'velvet', 'fur', 'gloss', 'denim', 'straw', 'glass']
MAT = {m: i for i, m in enumerate(MATS)}


def gnorm(G, closed=False):
    du = np.gradient(G, axis=1); dv = np.gradient(G, axis=0)
    if closed: d = G[:, 1] - G[:, -2]; du[:, 0] = du[:, -1] = d
    N = np.cross(dv, du); L = np.linalg.norm(N, axis=-1)
    bad = L < 1e-12
    if bad.any():
        for r in range(len(G)):
            if bad[r].all():
                o = 1 if r == 0 else r - 1
                N[r] = norm(N[o]).mean(0) if o < len(G) else [0, 1, 0]
        for r in range(len(G) - 1, -1, -1):
            if bad[r].all() and r + 1 < len(G) and not bad[r + 1].all(): N[r] = norm(N[r + 1]).mean(0)
    return norm(N)


def gtris(R, C, keep=None):
    i, j = np.mgrid[0:R - 1, 0:C - 1]
    if keep is not None: i, j = i[keep], j[keep]
    a = (i * C + j).ravel(); b = a + 1; c = a + C; d = c + 1
    return np.concatenate([np.stack([a, c, b], 1), np.stack([b, c, d], 1)])


def glen(G):
    """Arc length in metres across and down a grid."""
    du = np.concatenate([np.zeros((len(G), 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=-1), 1)], 1)
    dv = np.concatenate([np.zeros((1, G.shape[1])), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=-1), 0)], 0)
    return du, dv


def gsmooth(G, it=2, k=.5, closed=False, fix=None, axes=(0, 1)):
    G = G.copy()
    for _ in range(it):
        S = np.zeros_like(G); n = np.zeros(G.shape[:2])
        if 0 in axes: S[1:] += G[:-1]; n[1:] += 1; S[:-1] += G[1:]; n[:-1] += 1
        if 1 in axes:
            S[:, 1:] += G[:, :-1]; n[:, 1:] += 1; S[:, :-1] += G[:, 1:]; n[:, :-1] += 1
            if closed: S[:, 0] += G[:, -2]; n[:, 0] += 1; S[:, -1] += G[:, 1]; n[:, -1] += 1
        H = G + (S / n[..., None] - G) * k
        if fix is not None: H[fix] = G[fix]
        G = H
    return G


class Piece:
    def __init__(s, v, n, t, uv, W, zone=0, mat='wool', m=None, ao=1., paint=None, size=None, dens=1., tag=''):
        s.v, s.n, s.t, s.uv = np.asarray(v, float), np.asarray(n, float), np.asarray(t), np.asarray(uv, float)
        k = len(s.v)
        s.W = np.broadcast_to(W, (k, NB_)).astype(np.float32) if np.ndim(W) == 1 else np.asarray(W, np.float32).reshape(k, NB_)
        s.zone = np.broadcast_to(zone, (k,)).copy(); s.mat = np.broadcast_to(MAT[mat] if isinstance(mat, str) else mat, (k,)).copy()
        s.ao = np.broadcast_to(np.asarray(ao, float), (k,)).copy()
        s.size = size or (max(np.ptp(s.v, 0).max(), .02),) * 2
        s.m = s.uv * s.size if m is None else np.asarray(m, float)
        s.paint, s.dens, s.tag = paint, dens, tag
        s.extra = {}      # per-vertex channels made available to painters
        s.share = None    # another piece whose patch this one reuses
        s.occ = True


def rigid(b): return onehot(b)


def blend(**kw):
    w = np.zeros(NB_)
    for b, x in kw.items(): w[BI[b]] = x
    return w / w.sum()


class Garment:
    def __init__(s, name, fr, res=512, **meta):
        s.name, s.f, s.res, s.meta = name, form(fr), res, meta; s.pieces = []; s.u = s.f.u

    def add(s, p): s.pieces.append(p); return p

    def grid(s, G, W, zone=0, mat='wool', closed=False, out=None, flip=False, paint=None, ao=1., keep=None, uv=None, N=None, **kw):
        """A sheet of cloth. Rows run downward and columns toward +angle for outward faces; `out` (a point or points) settles it."""
        G = np.asarray(G, float); R, C, _ = G.shape
        n = gnorm(G, closed) if N is None else N
        if out is not None:
            o = np.asarray(out, float)
            if ((G - o) * n).sum() < 0: flip = not flip
        t = gtris(R, C, keep)
        if flip: n = -n; t = t[:, ::-1]
        du, dv = glen(G)
        w, h = max(du[:, -1].max(), .005), max(dv[-1].max(), .005)
        if uv is None:
            # even spacing keeps painted lines straight
            uu = np.broadcast_to(np.linspace(0, 1, C), (R, C)) if kw.pop('even', False) else du / np.maximum(du[:, -1:], 1e-9)
            vv = np.broadcast_to((dv.mean(1) / max(dv.mean(1)[-1], 1e-9))[:, None], (R, C))
            uv = np.stack([uu, vv], -1)
        kw.pop('even', None)
        m = np.stack([uv[..., 0] * w, uv[..., 1] * h], -1)
        if isinstance(W, str): W = rigid(W)
        elif callable(W): W = W(G.reshape(-1, 3))
        p = Piece(G.reshape(-1, 3), n.reshape(-1, 3), t, uv.reshape(-1, 2), W, zone, mat, m.reshape(-1, 2), np.broadcast_to(ao, (R, C)).ravel(), paint, (w, h), **kw)
        p.G, p.N, p.shape, p.closed = G, n, (R, C), closed
        return s.add(p)

    def shell(s, G, W, zone=0, mat='wool', thick=.004, inner=None, imat=None, edges='b', closed=False, lip=.03, **kw):
        """Cloth with body: the sheet, a turned edge, and a strip of lining behind each open edge."""
        p = s.grid(G, W, zone, mat, closed, **kw); N = p.N; Wg = p.W.reshape(G.shape[:2] + (NB_,))
        iz = zone if inner is None else inner; im = imat or mat
        R, C = G.shape[:2]
        def edge(sl, sl2, depth):
            a, n, w = G[sl], N[sl], Wg[sl]; d = norm(a - G[sl2])
            back = a - d * depth - n * thick * 1.3
            E = np.stack([a, a + d * thick * .5 - n * thick * .5, a - n * thick, back])
            q = s.grid(E, w[None].repeat(4, 0), iz, im, closed, out=None, dens=.3, ao=np.array([1, 1, .8, .5])[:, None], tag='edge')
            # face away from the sheet's inside
            if ((q.N[1] * d).sum() + (q.N[3] * -n).sum()) < 0: q.n = -q.n; q.t = q.t[:, ::-1]
            q.occ = False
            return q
        if 'b' in edges: edge((-1, slice(None)), (-2, slice(None)), lip)
        if 't' in edges: edge((0, slice(None)), (1, slice(None)), lip)
        if 'l' in edges: edge((slice(None), 0), (slice(None), 1), lip)
        if 'r' in edges: edge((slice(None), -1), (slice(None), -2), lip)
        return p

    def tube(s, path, r, W, zone=0, mat='wool', n=8, closed=False, caps=True, up=(0, 0, 1), flat=1., **kw):
        path = np.asarray(path, float); r = np.broadcast_to(np.asarray(r, float), (len(path),)).copy()
        if closed: path = np.concatenate([path, path[:1]]); r = np.concatenate([r, r[:1]])
        d = norm(np.gradient(path, axis=0))
        if closed: d[0] = d[-1] = norm(path[1] - path[-2])
        u = np.cross(d[0], up)
        if np.linalg.norm(u) < .1: u = np.cross(d[0], [1, 0, 0] if abs(d[0][0]) < .9 else [0, 1, 0])
        a = np.linspace(0, 2 * np.pi, n + 1); G = np.zeros((len(path), n + 1, 3))
        for i in range(len(path)):
            u = norm(u - d[i] * (u @ d[i])); v = np.cross(d[i], u)
            G[i] = path[i] + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v * flat) * r[i]
        Wg = W
        if not isinstance(W, str) and not callable(W) and np.ndim(W) == 2:
            Wg = np.asarray(W)
            if closed and len(Wg) == len(path) - 1: Wg = np.concatenate([Wg, Wg[:1]])
            Wg = np.repeat(Wg[:, None], n + 1, 1)
        if caps and not closed:
            G = np.concatenate([np.repeat(path[:1, None], n + 1, 1) - d[0] * r[0] * .3, G, np.repeat(path[-1:, None], n + 1, 1) + d[-1] * r[-1] * .3])
            path = np.concatenate([path[:1], path, path[-1:]])
            if np.ndim(Wg) == 3: Wg = np.concatenate([Wg[:1], Wg, Wg[-1:]])
        kw.setdefault('dens', .5)
        return s.grid(G, Wg, zone, mat, True, out=path[:, None], **kw)

    def blob(s, c, r, W, zone=0, mat='wool', n=10, m=6, R=None, sq=1., **kw):
        """Ellipsoid, or a rounded block when sq < 1."""
        th = np.linspace(0, np.pi, m + 1)[:, None]; ph = np.linspace(0, 2 * np.pi, n + 1)[None]
        f = lambda x: np.sign(x) * np.abs(x) ** sq
        D = np.stack(np.broadcast_arrays(f(np.sin(th)) * f(np.sin(ph)), f(np.cos(th)), f(np.sin(th)) * f(np.cos(ph))), -1) * np.asarray(r)
        if R is not None: D = D @ np.asarray(R).T
        kw.setdefault('dens', .5)
        return s.grid(D + c, W, zone, mat, True, out=np.asarray(c, float), **kw)

    def stud(s, c, nrm, r, W, zone=3, mat='gloss', h=None, n=8):
        """A button or rivet sitting on a surface."""
        nrm = norm(nrm); h = h or r * .45
        e1 = norm(np.cross(nrm, [0, 1, 0] if abs(nrm[1]) < .9 else [1, 0, 0])); e2 = np.cross(nrm, e1)
        a = np.linspace(0, 2 * np.pi, n + 1); ring = np.cos(a)[:, None] * e1 + np.sin(a)[:, None] * e2
        G = np.stack([c + nrm * h + ring * r * .01, c + nrm * h * .9 + ring * r * .8, c + nrm * h * .3 + ring * r, c - nrm * h + ring * r])
        p = s.grid(G, W, zone, mat, True, out=c - nrm * h * 2, dens=.4, tag='stud'); p.occ = False
        return p

    def mirror_from(s, i0):
        """Copies pieces added since i0 across to the other side."""
        sw = np.arange(NB_)
        for b in BONES:
            if b.endswith('L') and b[:-1] + 'R' in BI: sw[BI[b]], sw[BI[b[:-1] + 'R']] = BI[b[:-1] + 'R'], BI[b]
        for i in range(PANELS):
            j = (PANELS - i) % PANELS; sw[BI[f'c{i}']] = BI[f'c{j}']; sw[BI[f'c{i}b']] = BI[f'c{j}b']
        for p in s.pieces[i0:]:
            q = Piece(p.v * [-1, 1, 1], p.n * [-1, 1, 1], p.t[:, ::-1], p.uv.copy(), p.W[:, sw], p.zone, p.mat, p.m, p.ao, None, p.size, p.dens, p.tag)
            q.share = p.share or p; q.extra = p.extra; q.occ = p.occ
            s.add(q)
