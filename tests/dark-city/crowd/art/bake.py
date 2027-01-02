"""Lighter bodies for the crowd, sharing one atlas of the look of the full ones."""
import numpy as np
from geo import *
from source import *


def seen(S, T=None, n=100, res=384, low=-.6, P=None):
    """Which triangles can be seen from anywhere around."""
    T = S.T if T is None else T; P = S.P if P is None else P; vis = np.zeros(len(T), bool)
    used = P[np.unique(T)]; c = (used.min(0) + used.max(0)) / 2; r = np.linalg.norm(used - c, axis=1).max() * 1.01
    for d in fib(n):
        if d[1] < low: continue
        q = (P - c) @ view(np.arctan2(d[0], d[2]), np.arcsin(np.clip(d[1], -1, 1))).T
        tid, _, _ = raster(np.stack([(q[:, 0] / r * .5 + .5) * res, (q[:, 1] / r * .5 + .5) * res, -q[:, 2]], 1), T, res, res)
        vis[tid[tid >= 0]] = True
    return vis


class Mesh:
    def __init__(self, V, T, N=None, **k):
        self.V, self.T = np.asarray(V, float), np.asarray(T, np.int64); self.N = normals(self.V, self.T) if N is None else np.asarray(N, float)
        self.k = dict(k)

    def __getitem__(self, a): return self.k[a]
    def __setitem__(self, a, b): self.k[a] = b

    def take(self, T):
        u, t = subset(T); return Mesh(self.V[u], t, self.N[u], **{a: b[u] for a, b in self.k.items()})

    @staticmethod
    def join(ms):
        ms = [m for m in ms if m is not None and len(m.T)]; o = np.cumsum([0] + [len(m.V) for m in ms])
        return Mesh(np.concatenate([m.V for m in ms]), np.concatenate([m.T + o[i] for i, m in enumerate(ms)]), np.concatenate([m.N for m in ms]),
                    **{a: np.concatenate([m.k[a] for m in ms]) for a in ms[0].k})


def reduce(V, T, target, attr=None, weights=None, loose=False, lock=None):
    """Down to about `target` triangles, loosening the rules only as far as needed."""
    target = int(target)
    if len(T) <= target: return T
    r = simplify(V, T, target, attr, weights, lock=lock)
    if len(r) > target * 1.12:
        r2 = simplify(V, T, target, attr, weights, flags=('Prune',), lock=lock)
        if len(r2) >= target * .6: r = r2
    if loose and len(r) > target * 1.2:
        r2 = simplify(V, T, target, attr, weights, flags=('Permissive', 'Prune'))
        if len(r2) >= target * .5: r = r2
    if loose and len(r) > target * 1.4: r = sloppy(V, T, target)
    return r


# ---------------------------------------------------------------- atlas of the source's own islands
class Islands:
    """Cuts the source's texture layouts into islands and lays them out again at chosen densities."""
    def __init__(self, S, keep, weight, extra=()):
        self.S = S; T = S.T[keep]
        # islands: connected in the source's own indexing, within one material
        key = np.concatenate([np.round(S.UV * 20000).astype(np.int64), np.zeros((len(S.P), 1), np.int64)], 1)
        key[T.ravel(), 2] = np.repeat(S.mat[keep], 3)
        key[T.ravel(), 2] = key[T.ravel(), 2] * 16 + np.where(S.vhead[T.ravel()] == 5, 0, S.vhead[T.ravel()] + 1)
        _, wid = np.unique(key, axis=0, return_inverse=True); wid = wid.ravel()
        lab = components(wid[T], wid.max() + 1)[wid[T[:, 0]]]
        _, lab = np.unique(lab, return_inverse=True); self.lab = lab; self.keep = np.asarray(keep)
        self.items = []
        A3 = areas(S.P0, T); uv = S.UV[T]; e1, e2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
        A2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2
        for i in range(lab.max() + 1):
            s = np.where(lab == i)[0]; q = uv[s].reshape(-1, 2); lo, hi = q.min(0), q.max(0)
            a2, a3 = A2[s].sum(), A3[s].sum(); M = S.mats[S.mat[keep[s[0]]]][1]
            mpu = np.sqrt(a3 / a2) if a2 > 1e-10 else 0.   # metres per uv unit
            w = weight(keep[s], a3)
            self.items.append(dict(tris=s, lo=lo, ext=np.maximum(hi - lo, 1e-6), mpu=mpu, w=w, res=M['A'].shape[0], flat=a2 < 1e-9 or a3 < 1e-7))
        for e in extra: self.items.append(dict(extra=e, ext=np.array(e['ext'], float), mpu=1., w=e.get('w', 1.), res=1e9, flat=False))

    def layout(self, W, H, pad=3, ss=1):
        """Finds the finest density that fits. Returns texels per metre."""
        def sizes(d):
            out = []
            for it in self.items:
                if it['flat']: out.append((2, 2)); continue
                px = it['ext'] * it['mpu'] * d * it['w']
                cap = it['ext'] * it['res'] * 1.5 if 'extra' not in it else px
                px = np.minimum(px, np.maximum(cap, 4)); out.append(tuple(np.maximum(np.ceil(px), 3).astype(int)))
            return out
        lo, hi, best = 20., 6000., None
        for _ in range(18):
            d = (lo * hi) ** .5; r = pack(sizes(d), W, H, pad)
            if r is None: hi = d
            else: lo, best = d, (d, sizes(d), r)
        d, sz, at = best
        for it, s, a in zip(self.items, sz, at): it['size'] = np.array(s, float); it['at'] = np.array(a, float)
        self.W, self.H, self.d, self.pad = W, H, d, pad
        # per source vertex, the new uv
        self.uv = np.zeros_like(self.S.UV); T = self.S.T[self.keep]
        for it in self.items:
            if 'extra' in it: it['extra']['at'], it['extra']['size'] = it['at'], it['size']; continue
            v = np.unique(T[it['tris']])
            f = np.full((len(v), 2), .5) if it['flat'] else (self.S.UV[v] - it['lo']) / it['ext']
            self.uv[v] = (it['at'] + f * it['size']) / [W, H]
        return d


def pack(sizes, W, H, pad):
    """Shelf packing, tallest first."""
    order = sorted(range(len(sizes)), key=lambda i: (-sizes[i][1], -sizes[i][0]))
    at = [None] * len(sizes); x = y = pad; row = 0
    shelves = []   # [y, h, x]
    for i in order:
        w, h = sizes[i]
        if w + 2 * pad > W: return None
        for sh in shelves:
            if h <= sh[1] and sh[2] + w + pad <= W: at[i] = (sh[2], sh[0]); sh[2] += w + pad; break
        else:
            if y + h + pad > H: return None
            shelves.append([y, h, pad + w + pad]); at[i] = (pad, y); y += h + pad
    return at


CH = ['col', 'n', 'rough', 'ao', 'skin', 'metal', 'sheen', 'eye', 'hair', 'tint']


class Maps:
    """Baked channels over an atlas."""
    def __init__(self, W, H):
        self.W, self.H = W, H; self.cov = np.zeros((H, W), bool)
        self.c = {k: np.zeros((H, W, 3) if k in ('col', 'n', 'xy') else (H, W), np.float32) for k in CH + ['xy', 'P']}
        self.c['P'] = np.zeros((H, W, 3), np.float32); self.c['xy'] = np.zeros((H, W, 2), np.float32)

    def put(self, ys, xs, o):
        for k, v in o.items():
            if k in self.c: self.c[k][ys, xs] = v
        self.cov[ys, xs] = True

    def finish(self):
        ind = ndimage.distance_transform_edt(~self.cov, return_distances=False, return_indices=True)
        for k in self.c: self.c[k] = self.c[k][ind[0], ind[1]]
        return self


def bake_islands(S, isl, maps, ss=2, ao=None):
    """Evaluates the source's shading over every texel of the new layout."""
    T = S.T[isl.keep]; W, H = maps.W * ss, maps.H * ss
    tid, bw, _ = raster(isl.uv * [W, H], T, W, H, grow=1.5 * ss)
    # flat islands: one sample in the middle
    for it in isl.items:
        if it['flat']:
            x, y = (it['at'] * ss).astype(int); w, h = (it['size'] * ss).astype(int)
            tid[y:y + h, x:x + w] = it['tris'][0]; bw[y:y + h, x:x + w] = 1 / 3
    cov = tid >= 0; ti = isl.keep[tid[cov]]; b = bw[cov]
    o = S.shade(ti, b)
    N = norm(interp(S.N, S.T, ti, b)); tg = interp(S.Tq, S.T, ti, b); tg[:, 3] = np.sign(tg[:, 3] + 1e-9)
    o['xy'] = unperturb(N, tg, o['n']); o['P'] = interp(S.P, S.T, ti, b); o['g'] = N
    if ao is not None: o['ao'] = ao(o, ti, b)
    # resolve supersamples
    big = {}
    cf = cov.astype(np.float32); wsum = down(cf, ss); ok = wsum > 0
    for k, v in o.items():
        if k not in maps.c: continue
        img = np.zeros((H, W) + v.shape[1:], np.float32); img[cov] = v
        r = down(img, ss); r = r / np.maximum(wsum, 1e-6).reshape(wsum.shape + (1,) * (v.ndim - 1))
        maps.c[k][ok] = r[ok]
    maps.c['n'][ok] = norm(maps.c['n'][ok]); maps.cov |= ok
    return maps


# ---------------------------------------------------------------- looking at the result
class Look:
    """Lets `shoot` photograph a baked mesh."""
    def __init__(self, m, maps, P=None, N=None):
        self.m, self.maps = m, maps; self.P = m.V if P is None else P; self.N = m.N if N is None else N
        self.tg = tangents(self.P, self.N, m['uv'], m.T); self.S = self; self.r = Rays(self.P, m.T)

    def hit(self, O, D): return self.r.hit(O, D)

    def shade(self, ti, bw):
        T = self.m.T; uv = interp(self.m['uv'], T, ti, bw)
        o = {k: sample(self.maps.c[k], uv).astype(float) for k in CH + ['xy']}
        N = norm(interp(self.N, T, ti, bw)); tg = interp(self.tg, T, ti, bw); tg[:, 3] = np.sign(tg[:, 3] + 1e-9)
        o['n'] = perturb(N, tg, o['xy']); return o


# ---------------------------------------------------------------- coarse shells
def transfer(tr, P, N, reach=.03, near=None, deep=2.2):
    """Finds, for points on a coarse skin, the outermost surface of the source beneath."""
    S = tr.S
    ti, d, bw = tr.hit(P + N * reach, -N)
    ok = (ti >= 0) & (d < reach * deep)
    # a surface met from behind belongs to something else
    if ok.any():
        fn = fnormals(S.P, S.T[ti[ok]]); bad = ((fn * N[ok]).sum(1) < -.1) & (S.kind[ti[ok]] != HAIR)
        ok[np.where(ok)[0][bad]] = False
    if (~ok).any():
        near = near or Near(S.P, S.T[tr.keep])
        t2, b2, _ = near.closest(P[~ok], N[~ok], pen=.02)
        ti[~ok] = tr.keep[t2]; bw[~ok] = b2
    return ti, bw


def tube(V, T, axis, na=8, R=.5, ref=(0, 0, 1.), pct=70, caps=(True, True), rmin=.01, rmax=None, sub=3, inset=1.):
    """A skin of rings fitted round the surface about a polyline `axis`. Same arguments, same topology.
    Returns a Mesh with `uv` laid out as a strip (u around, v along) and `ring` per vertex."""
    import warnings
    axis = np.asarray(axis, float); nr = len(axis); rays = Rays(V, T)
    tg = norm(np.gradient(axis, axis=0)); ref = np.asarray(ref, float)
    seg = np.linalg.norm(np.diff(axis, axis=0), axis=1).mean()
    az = (np.arange(na) + .5) / na * 2 * np.pi; da = 2 * np.pi / na
    fr = []
    for t in tg:
        a = ref - t * (ref @ t)
        if np.linalg.norm(a) < .1: a = np.cross(t, [1., 0, 0])
        a = norm(a); fr.append((a, np.cross(t, a)))
    offs = [(i, j) for i in np.linspace(-.35, .35, sub) for j in np.linspace(-.4, .4, sub)]
    D = np.zeros((nr, na, len(offs), 3)); O = np.zeros_like(D)
    for k in range(nr):
        a, b = fr[k]
        for q, (i, j) in enumerate(offs):
            an = az + i * da; D[k, :, q] = np.cos(an)[:, None] * a + np.sin(an)[:, None] * b; O[k, :, q] = axis[k] + tg[k] * j * seg
    _, d, _ = rays.hit((O + D * R).reshape(-1, 3), -D.reshape(-1, 3))
    r = np.where(d < R, R - d, np.nan).reshape(nr, na, -1)
    with warnings.catch_warnings():
        warnings.simplefilter('ignore'); r = np.nanpercentile(r, pct, axis=-1)
    if np.isnan(r).all(): r[:] = rmin * 3
    for k in range(nr):   # close gaps round each ring
        row = r[k]; ok = ~np.isnan(row)
        if ok.any() and not ok.all():
            x = np.arange(na); r[k] = np.interp(x, x[ok], row[ok], period=na)
    for i in range(na):
        col = r[:, i]; ok = ~np.isnan(col)
        if ok.any() and not ok.all(): r[:, i] = np.interp(np.arange(nr), np.where(ok)[0], col[ok])
    r = np.clip(np.nan_to_num(r, nan=rmin) * inset, rmin, rmax or R)
    # ease along and around
    r = .6 * r + .1 * np.roll(r, 1, 1) + .1 * np.roll(r, -1, 1) + .1 * np.vstack([r[:1], r[:-1]]) + .1 * np.vstack([r[1:], r[-1:]])
    dirs = np.stack([np.cos(az)[:, None] * a + np.sin(az)[:, None] * b for a, b in fr])
    P = axis[:, None] + dirs * r[..., None]
    # seam column duplicated for uv
    P2 = np.concatenate([P, P[:, :1]], 1); m = na + 1
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(axis, axis=0), axis=1))])
    circ = (r.mean() * 2 * np.pi)
    cap = r.mean() * .8
    vs = (along + cap) / (along[-1] + 2 * cap)
    uv = np.stack(np.meshgrid(np.arange(m) / na, vs), -1).reshape(-1, 2)
    pts = [P2.reshape(-1, 3)]; uvs = [uv]; F = []
    for k in range(nr - 1):
        for i in range(na):
            a, b, c, d = k * m + i, k * m + i + 1, (k + 1) * m + i, (k + 1) * m + i + 1
            F += [[a, b, c], [b, d, c]] if (k + i) % 2 else [[a, b, d], [a, d, c]]
    n0 = nr * m; extra = []
    for e, (on, k, v) in enumerate(((caps[0], 0, 0.), (caps[1], nr - 1, 1.))):
        # a cap is a short row of its own so that the strip stays rectangular
        c = P[k].mean(0) + tg[k] * (cap * .25 if e else -cap * .25) * (1 if on else 0)
        ring = np.repeat(c[None], m, 0) if on else P2[k] * .5 + c * .5
        extra.append(ring); uvs.append(np.stack([np.arange(m) / na, np.full(m, v)], 1))
        base = n0 + e * m
        for i in range(na):
            a, b = k * m + i, k * m + i + 1
            F.append([b, a, base + i] if e == 0 else [a, b, base + i])
    pts = np.concatenate(pts + extra); uv = np.concatenate(uvs); F = np.array(F)
    w = weld(pts, 1e-6); N = normals(pts, w[F])[w]
    out = Mesh(pts, F, N, uv=uv); out.ext = np.array([max(circ, .05), along[-1] + 2 * cap])
    return out


def dome(V, T, c, na=10, ne=6, lo=-1.15, hi=1.2, R=.45, pct=65, turn=0.):
    """A rounded skin about centre c, with uv laid out as a strip. Fixed topology for given na, ne."""
    import warnings
    rays = Rays(V, T); el = np.linspace(lo, hi, ne); da, de = 2 * np.pi / na, (hi - lo) / (ne - 1)
    az = (np.arange(na)) / na * 2 * np.pi + np.pi + turn   # seam at the back
    A, E = np.meshgrid(az, el)
    D = lambda a, e: np.stack([np.sin(a) * np.cos(e), np.sin(e) * np.ones_like(a), np.cos(a) * np.cos(e)], -1)
    offs = [(i, j) for i in (-.33, 0, .33) for j in (-.33, 0, .33)]
    Ds = np.stack([D(A + i * da, E + j * de) for i, j in offs], -2).reshape(-1, 3)
    _, d, _ = rays.hit(c + Ds * R, -Ds); r = np.where(d < R, R - d, np.nan).reshape(ne, na, -1)
    with warnings.catch_warnings(): warnings.simplefilter('ignore'); r = np.nanpercentile(r, pct, axis=-1)
    if np.isnan(r).all(): r[:] = .09
    for k in range(ne):
        ok = ~np.isnan(r[k]); x = np.arange(na)
        if ok.any() and not ok.all(): r[k] = np.interp(x, x[ok], r[k][ok], period=na)
    for i in range(na):
        ok = ~np.isnan(r[:, i])
        if ok.any() and not ok.all(): r[:, i] = np.interp(np.arange(ne), np.where(ok)[0], r[ok, i])
    _, dt, _ = rays.hit(c + np.array([[0, R, 0.], [.01, R, 0], [-.01, R, 0]]), np.array([0, -1., 0]))
    top = R - np.min(dt) if np.isfinite(dt).any() else r[-1].mean()
    P = c + D(A, E) * r[..., None]; m = na + 1
    P2 = np.concatenate([P, P[:, :1]], 1).reshape(-1, 3)
    bot = P[0].mean(0); tp = c + [0, top, 0]
    pts = np.concatenate([P2, np.repeat(bot[None], m, 0), np.repeat(tp[None], m, 0)])
    vs = (el - (lo - .4)) / (np.pi / 2 - (lo - .4)); us = np.arange(m) / na
    uv = np.concatenate([np.stack(np.meshgrid(us, vs), -1).reshape(-1, 2), np.stack([us, us * 0], 1), np.stack([us, us * 0 + 1], 1)])
    F = []
    for k in range(ne - 1):
        for i in range(na):
            a, b, cc, dd = k * m + i, k * m + i + 1, (k + 1) * m + i, (k + 1) * m + i + 1
            F += [[a, b, cc], [b, dd, cc]] if (k + i) % 2 else [[a, b, dd], [a, dd, cc]]
    B0, T0, L = ne * m, ne * m + m, (ne - 1) * m
    for i in range(na): F += [[i + 1, i, B0 + i], [L + i, L + i + 1, T0 + i]]
    F = np.array(F)
    w = weld(pts, 1e-6); N = normals(pts, w[F])[w]
    out = Mesh(pts, F, N, uv=uv); rm = r.mean(); out.ext = np.array([2 * np.pi * rm, (np.pi / 2 - lo + .4) * rm])
    return out
