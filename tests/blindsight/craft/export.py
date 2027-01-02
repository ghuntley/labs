"""Turns modelled parts into a compact craft pack with a baked mask atlas.
Per model the atlas holds r wide occlusion, g convex edge, b tight cavity. Read by js/gfx/craft/model.js."""
import env, os, math, time
import numpy as np, cv2
from PIL import Image
from scipy.spatial import cKDTree
from scipy import ndimage
import baker, lmap
from common import delta16, planar8, delta8, u8
from geo import norm, weld
from pack import Pack
from surfaces import LAYERS, INDEX

MODES = {None: 0, 'emit': 1, 'hot': 2}


class Flat:
    def __init__(s, **k): s.__dict__.update(k)
    def areas(s):
        a, b, c = s.P[s.I[:, 0]], s.P[s.I[:, 1]], s.P[s.I[:, 2]]; return 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
    def remap(s, u, I):
        return Flat(P=s.P[u], N=s.N[u], UV=s.UV[u], I=np.asarray(I, np.int32), x={k: v[u] for k, v in s.x.items()})


def record(m):
    mode = MODES[m.mode]
    return [INDEX[m.tex], *[round(c * 255) for c in m.c], round((m.r if m.r is not None else 0.5) * 255), round((m.m or 0) * 255),
            round((m.y if m.y is not None else 0.4) * 255), mode, round(m.e, 2), round(m.x or 0, 3)]


def flatten(g, scale=1.0, bones=None):
    pal, key, P, N, UV, I, S, L, B, C = [], {}, [], [], [], [], [], [], [], []; off = 0
    for p in g.parts:
        m = p.mesh
        if not len(m.I): continue
        r = tuple(record(p.mat))
        if r not in key: key[r] = len(pal); pal.append(list(r))
        n = len(m.P); tile = LAYERS[r[0]][1] * scale
        uv = m.UV / tile; uv = uv - np.floor(uv.min(0))
        P.append(m.P); N.append(m.N); UV.append(uv); I.append(m.I + off); off += n
        S.append(np.full(n, key[r])); L.append(np.full(n, p.lod)); B.append(np.full(n, (bones or {}).get(p.grp, 0)))
        C.append(m.C if m.C is not None else np.ones((n, 3)))
    f = Flat(P=np.concatenate(P).astype(np.float32), N=norm(np.concatenate(N)).astype(np.float32), UV=np.concatenate(UV).astype(np.float32),
             I=np.concatenate(I).astype(np.int32), x=dict(s=np.concatenate(S), lod=np.concatenate(L), b=np.concatenate(B), c=np.concatenate(C).astype(np.float32)))
    ext = float(np.ptp(f.P, 0).max()); keep = f.areas() > (ext * 1e-5) ** 2
    u, inv = np.unique(f.I[keep], return_inverse=True)
    return f.remap(u, inv.reshape(-1, 3)), pal


def unwrap(f, size, pad=2):
    import xatlas
    at = xatlas.Atlas(); at.add_mesh(f.P, f.I.astype(np.uint32), f.N)
    co = xatlas.ChartOptions(); co.max_iterations = 1
    po = xatlas.PackOptions(); po.padding = pad; po.resolution = size; po.bilinear = True
    at.generate(co, po)
    vm, I, uv = at.get_mesh(0)
    o = f.remap(vm, I); o.x['lm'] = (uv * size).astype(np.float32); return o


def convex_points(f, step):
    """Points sampled along convex creases."""
    ext = float(np.ptp(f.P, 0).max()); idx, inv = weld(f.P, ext * 2e-5); W = inv[f.I]; P = f.P[idx]
    a, b, c = P[W[:, 0]], P[W[:, 1]], P[W[:, 2]]; fn = norm(np.cross(b - a, c - a)); cen = (a + b + c) / 3
    E = np.concatenate([W[:, [0, 1]], W[:, [1, 2]], W[:, [2, 0]]]); T = np.tile(np.arange(len(W)), 3)
    E = np.sort(E, 1); o = np.lexsort((E[:, 1], E[:, 0])); E, T = E[o], T[o]
    same = np.nonzero((E[1:] == E[:-1]).all(1))[0]; t1, t2 = T[same], T[same + 1]
    d = (fn[t1] * fn[t2]).sum(1); conv = ((cen[t2] - cen[t1]) * fn[t1]).sum(1) < 0
    k = (d < 0.85) & conv; e = E[same][k]
    p0, p1 = P[e[:, 0]], P[e[:, 1]]; L = np.linalg.norm(p1 - p0, axis=1); n = np.maximum(1, np.ceil(L / step).astype(int))
    n = np.minimum(n, 400); rep = np.repeat(np.arange(len(e)), n)
    t = (np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n) + 0.5) / n[rep]
    return p0[rep] + (p1 - p0)[rep] * t[:, None]


def bake(f, size, aor=None, edge=None, spp=48, occluders=None, ground=None):
    ext = float(np.ptp(f.P, 0).max()); aor = aor or ext * 0.12; edge = edge or ext * 0.006
    P, N, I = f.P, f.N, f.I
    if ground is not None:
        q = np.array([[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]], np.float32) * ext * 3 + [0, ground, 0]
        I = np.vstack([I, np.array([[0, 2, 1], [0, 3, 2]]) + len(P)]); P = np.vstack([P, q]); N = np.vstack([N, np.tile([0, 1, 0], (4, 1))])
    B = baker.Baker(P, N, np.zeros((len(P), 2)), I, np.zeros(len(I), int), [baker.bmat()])
    R = lmap.raster(f, size, size)
    fn = R['fn'] * np.where((R['fn'] * R['N']).sum(1, keepdims=True) < 0, -1, 1)
    O = R['P'] + fn * ext * 2e-4
    ao = B.ao(O, R['N'], spp, aor)[:, 0]
    cav = 1 - B.ao(O, R['N'], spp // 2, aor * 0.2)[:, 0]
    pts = convex_points(f, edge * 0.5)
    if len(pts):
        d, _ = cKDTree(pts).query(R['P'], distance_upper_bound=edge * 2, workers=-1); cv = np.clip(1 - d / (edge * 2), 0, 1)
    else: cv = np.zeros(len(O))
    cv = cv * np.clip(1.2 - cav * 2, 0, 1)
    img = np.zeros((size, size, 3), np.float32); mask = np.zeros((size, size), bool)
    img[R['ys'], R['xs']] = np.c_[ao, cv, cav]; mask[R['ys'], R['xs']] = True
    img = lmap.fill(img, mask)
    img = cv2.GaussianBlur(img, (0, 0), 0.7)
    return lmap.pushpull(img, ndimage.binary_dilation(mask, iterations=3)), B


def save_mask(img, name, q=80):
    p = os.path.join(env.OUT, name); Image.fromarray(u8(img)).save(p, quality=q, method=6); return os.path.getsize(p)


def q16(pk, key, a, bits=16):
    a = np.asarray(a, np.float64); lo, hi = a.min(0), a.max(0); top = (1 << bits) - 1; st = np.maximum(hi - lo, 1e-9) / top
    q = np.round((a - lo) / st).astype(np.int64)
    d = delta16(q).view(np.uint8).reshape(-1, 2); pk.add(key, np.concatenate([d[:, 0], d[:, 1]]))
    return [[float(x) for x in lo], [float(x) for x in st]]


def oct8(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); x, y = n[:, 0].copy(), n[:, 1].copy(); neg = n[:, 2] < 0
    ox = (1 - np.abs(y)) * np.where(x >= 0, 1, -1); oy = (1 - np.abs(x)) * np.where(y >= 0, 1, -1)
    x[neg], y[neg] = ox[neg], oy[neg]
    return np.round(np.c_[x, y] * 127).astype(np.int8)


def encode(pk, key, f, pal, size, lods=(1.0, 0.55, 0.3), meta=None, sockets=None, extra=None):
    """Stores a model. Triangles are ordered so that each coarser level is a prefix or its own run."""
    I, order = baker.optimize(f.I, len(f.P)); f = f.remap(order, I)
    tl = f.x['lod'][f.I[:, 0]]
    levels, allI, off = [], [], 0
    for li, k in enumerate(lods):
        J = f.I if li == 0 else f.I[tl < (3 - li)]
        if li and k < 1:
            attr = np.c_[f.N, f.x['lm'] / max(size, 1)] if 'lm' in f.x else f.N
            J = baker.simplify(f.P, J, int(len(f.I) * k), attr, [0.4] * 3 + [2.0] * (attr.shape[1] - 3), 0.01 * li * 2, 8)
        levels.append([off, len(J) * 3]); allI.append(J.ravel()); off += len(J) * 3
    idx = np.concatenate(allI).astype(np.int64)
    d = dict(key=key, n=len(f.P), pal=pal, lods=levels, bounds=[round(float(x), 4) for x in np.r_[f.P.min(0), f.P.max(0)]])
    d['pos'] = q16(pk, key + '.p', f.P)
    pk.add(key + '.n', delta8(oct8(f.N).astype(np.int64)))
    d['uv'] = q16(pk, key + '.t', f.UV, 14)
    if 'lm' in f.x: d['lm'] = q16(pk, key + '.l', f.x['lm'] / size, 13)
    pk.add(key + '.s', delta8(f.x['s']))
    if f.x['b'].any(): pk.add(key + '.b', delta8(f.x['b']))
    if np.abs(f.x['c'] - 1).max() > 0.01: pk.add(key + '.c', delta8(u8(f.x['c'] * 0.5)))
    # indices as zigzag deltas
    dd = np.diff(idx, prepend=0); z = ((dd << 1) ^ (dd >> 63)).astype(np.uint32)
    pk.add(key + '.i', np.ascontiguousarray(z.view(np.uint8).reshape(-1, 4).T).ravel())
    if meta: d['meta'] = meta
    if sockets: d['sockets'] = sockets
    if extra: d.update(extra)
    return d


class Library:
    def __init__(s, name): s.name = name; s.pk = Pack(kind='craft', ver=1, models={})
    def add(s, name, g, size=1024, scale=1.0, aor=None, edge=None, bones=None, lods=(1.0, 0.55, 0.3), ground=None, q=80, spp=48):
        t = time.time(); f, pal = flatten(g, scale, bones)
        extra = dict(scale=scale)
        if size:
            f = unwrap(f, size); img, _ = bake(f, size, aor, edge, spp, ground=ground)
            kb = save_mask(img, f'{name}_m.webp', q) // 1000; extra['mask'] = f'craft/{name}_m.webp'
        else: kb = 0
        d = encode(s.pk, f'm{len(s.pk.meta["models"])}', f, pal, size, lods, g.meta, g.marks, extra)
        s.pk.meta['models'][name] = d
        print(f'{name}: {[l[1] // 3 for l in d["lods"]]} tris, {d["n"]} verts, mask {kb} kB, bounds {d["bounds"]}, {time.time() - t:.0f}s', flush=True)
        return d
    def save(s): s.pk.save(os.path.join(env.OUT, s.name + '.bin'))
