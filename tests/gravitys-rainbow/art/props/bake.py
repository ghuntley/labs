# Unwraps a Prop into unique texture atlases, ray-traces occlusion, wear and thickness masks,
# paints every texel in object space and writes the shipped model and maps.
import os, sys, ctypes as CT, subprocess, time, json, math, pickle
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from core import *
import nz, mats

# ------------------------------------------------------------------ native tracer
_lib = None
def lib():
    global _lib
    if _lib is None:
        src, so = os.path.join(HERE, 'pbake.cpp'), os.path.join(LIB, 'libpbake.so')
        if not os.path.exists(so) or os.path.getmtime(src) > os.path.getmtime(so):
            L = f'{LIB}/embree/lib'; L = L if os.path.isdir(L) else f'{LIB}/embree/lib64'
            subprocess.check_call(['g++', '-O3', '-march=native', '-fopenmp', '-shared', '-fPIC', src, f'-I{LIB}/embree/include', f'-L{L}', '-lembree4', f'-Wl,-rpath,{L}', '-o', so + f'.{os.getpid()}'])
            os.replace(so + f'.{os.getpid()}', so)
        _lib = CT.CDLL(so); P, I, F = CT.c_void_p, CT.c_int, CT.c_float
        for k, (r, a) in {'new': (P, [I, P, P, I, P, P]), 'free': (None, [P]), 'masks': (None, [P, I, P, P, P, I, P, P]), 'cast': (None, [P, I, P, P, F, P])}.items():
            f = getattr(_lib, 'pb_' + k); f.restype = r; f.argtypes = a
    return _lib
f32 = lambda a: np.ascontiguousarray(a, np.float32)
i32 = lambda a: np.ascontiguousarray(a, np.int32)
ptr = lambda a: a.ctypes.data

class Tracer:
    def __init__(s, P, N, I, G=None):
        s.P, s.N, s.I = f32(P), f32(N), i32(I); G = i32(np.zeros(len(I)) if G is None else G)
        s.h = lib().pb_new(len(s.P), ptr(s.P), ptr(s.N), len(s.I), ptr(s.I), ptr(G))
    def __del__(s):
        if getattr(s, 'h', None): lib().pb_free(s.h); s.h = None
    def masks(s, P, N, FN, R, spp=48):
        P, N, FN, R = f32(P), f32(N), f32(FN), f32(R); o = np.zeros((len(P), 6), np.float32)
        lib().pb_masks(s.h, len(P), ptr(P), ptr(N), ptr(FN), spp, ptr(R), ptr(o)); return o
    def bevel(s, P, N, G, r, spp=16):
        P, N, G = f32(P), f32(N), i32(G); o = np.zeros((len(P), 3), np.float32)
        lib().pb_bevel(s.h, len(P), ptr(P), ptr(N), ptr(G), spp, r, ptr(o)); return o
    def cast(s, O, D, tf=1e3):
        O, D = f32(O), f32(D); o = np.zeros((len(O), 4), np.float32); lib().pb_cast(s.h, len(O), ptr(O), ptr(D), tf, ptr(o)); return o
    def interp(s, hit, attr):
        t = s.I[hit[:, 1].astype(int)]; w = np.c_[1 - hit[:, 2] - hit[:, 3], hit[:, 2], hit[:, 3]]
        return (attr[t] * w[..., None]).sum(1)


def tri_area(P, I): return 0.5 * np.linalg.norm(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]), axis=1)

def clean(q):
    g = q.mesh; I = g.I; a = tri_area(g.P, I); ok = (a > 1e-12) & np.isfinite(g.P[I]).all((1, 2))
    if q.share is not None or q.lods is not None: ok[:] = True
    if not ok.all(): q.mesh = Mesh(g.P, g.N, g.UV, I[ok])
    bad = np.linalg.norm(q.mesh.N, axis=1) < 0.5
    if bad.any(): q.mesh.N = np.where(bad[:, None], vnormals(q.mesh.P, q.mesh.I), q.mesh.N)


def cull_hidden(p, scale):
    """Drop triangles buried inside other geometry of the same bone."""
    P, N, I, G = [], [], [], []; off = 0; use = [q for q in p.pieces if q.occ and not p.classes.get(q.mat.cls, {}).get('clear')]
    for k, q in enumerate(use):
        P.append(q.mesh.P); N.append(q.mesh.N); I.append(q.mesh.I + off); G.append(np.full(len(q.mesh.I), q.bone)); off += len(q.mesh.P)
    if not P: return
    P, N, I, G = map(np.concatenate, (P, N, I, G))
    for b in np.unique(G):
        J = I[G == b]; tr = Tracer(P, N, J)
        a, bb, c = P[J[:, 0]], P[J[:, 1]], P[J[:, 2]]; cen = (a + bb + c) / 3; fn = norm(np.cross(bb - a, c - a))
        vis = np.zeros(len(J), bool)
        for w in ((1 / 3, 1 / 3, 1 / 3), (0.8, 0.1, 0.1), (0.1, 0.8, 0.1), (0.1, 0.1, 0.8)):
            idx = np.nonzero(~vis)[0]
            if not len(idx): break
            S = a[idx] * w[0] + bb[idx] * w[1] + c[idx] * w[2]
            m = tr.masks(S, fn[idx], fn[idx], [scale * 3, scale, scale * 0.1, scale * 0.1, scale * 2e-4], 12)
            vis[idx[(m[:, 0] > 0.02) | (m[:, 5] < 0.5)]] = True
        o = 0
        for q in use:
            if q.bone != b: continue
            n = len(q.mesh.I); q.mesh = Mesh(q.mesh.P, q.mesh.N, q.mesh.UV, q.mesh.I[vis[o:o + n]]); o += n


def small_uv(g):
    """One cheap chart for a tiny piece: project along its thinnest axis, folding the back over."""
    c = g.P.mean(0); Q = g.P - c; _, _, vt = np.linalg.svd(Q, full_matrices=False)
    return Q @ vt[:2].T

def unwrap(pieces, res, pad, tiny=0.0):
    """-> per piece (vertex map, indices, uv in texels)."""
    first, own, src = {}, [], []
    for i, q in enumerate(pieces):
        if q.share is not None and q.share in first: src.append(first[q.share]); continue
        if q.share is not None: first[q.share] = len(own)
        src.append(len(own)); own.append(q)
    maps = _unwrap(own, res, pad, tiny)
    return [maps[k] for k in src]

def _unwrap(pieces, res, pad, tiny=0.0):
    import xatlas
    areas = [tri_area(q.mesh.P, q.mesh.I).sum() * q.dens ** 2 for q in pieces]; area = sum(areas)
    prep = []
    for q, ar in zip(pieces, areas):
        g = q.mesh
        if q.keepuv:
            e1, e2 = g.UV[g.I[:, 1]] - g.UV[g.I[:, 0]], g.UV[g.I[:, 2]] - g.UV[g.I[:, 0]]; ua = 0.5 * np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum()
            prep.append(('uv', f32(g.UV * math.sqrt(ar / max(ua, 1e-12))), np.ascontiguousarray(g.I, np.uint32)))
        elif ar < area * tiny:
            uv = small_uv(g) * q.dens * 1.3; prep.append(('uv', f32(uv), np.ascontiguousarray(g.I, np.uint32)))
        else:
            P = f32((g.P - g.P.mean(0)) * q.dens)
            idx, inv = weld(P, 1e-5 * max(1, np.ptp(P, 0).max()))   # weld so that split normals do not shatter charts
            prep.append(('m', f32(P[idx]), np.ascontiguousarray(inv[g.I], np.uint32)))
    for i, (k, V, I) in enumerate(prep):
        if k == 'uv':   # laid flat, so that hand-made and automatic charts pack together
            V = f32(np.c_[V, np.zeros(len(V))]); idx, inv = weld(V, 1e-6); prep[i] = (k, f32(V[idx]), np.ascontiguousarray(inv[I], np.uint32))
    def run(dens):
        at = xatlas.Atlas()
        for k, V, I in prep: at.add_mesh(V, I)
        co = xatlas.ChartOptions(); co.max_iterations = 1; co.max_cost = 6.0; co.normal_deviation_weight = 1.0; co.fix_winding = True
        po = xatlas.PackOptions(); po.texels_per_unit = dens; po.padding = pad; po.bilinear = True; po.blockAlign = True; po.resolution = res
        at.generate(co, po); return at
    dens = math.sqrt(res * res * 0.7 / max(area, 1e-9)); best = None; hi = None; lo = None
    for _ in range(7):
        at = run(dens)
        if at.atlas_count == 1:
            best, lo = at, dens
            if at.get_utilization(0) > 0.72 or (hi and hi / lo < 1.06): break
            dens = (lo + hi) / 2 if hi else dens * 1.15
        else:
            hi = dens; dens = (lo + hi) / 2 if lo else dens * 0.85
    while best is None:
        dens *= 0.8; at = run(dens); best = at if at.atlas_count == 1 else None
    at = best; out = []
    for i, q in enumerate(pieces):
        vm, I, uv = at.get_mesh(i); g = q.mesh
        uv = uv.astype(np.float64) * [at.width, at.height]; I = I.astype(np.int64)
        # xatlas keeps triangle order; recover original (split) vertices per corner
        if len(I) != len(g.I): raise RuntimeError('xatlas changed triangle count')
        J = prep[i][2].astype(np.int64); M = vm.astype(np.int64)[I]
        sw = (M[:, 1] != J[:, 1]) & (M[:, 1] == J[:, 2]); I[sw] = I[sw][:, [0, 2, 1]]   # undo flipped winding
        key = I.ravel() * (len(g.P) + 1) + g.I.ravel()
        _, first, inv = np.unique(key, return_index=True, return_inverse=True)
        out.append((g.I.ravel()[first].astype(np.int64), inv.ravel().reshape(-1, 3), uv[I.ravel()[first]]))
    return out


def edge_points(P, I, spacing, ang=28):
    """Points along convex creases, used for wear."""
    idx, inv = weld(P, 1e-5); W = P[idx]; J = inv[I]
    J = J[(J[:, 0] != J[:, 1]) & (J[:, 1] != J[:, 2]) & (J[:, 0] != J[:, 2])]
    if not len(J): return np.zeros((0, 3))
    a, b, c = W[J[:, 0]], W[J[:, 1]], W[J[:, 2]]; fn = norm(np.cross(b - a, c - a)); cen = (a + b + c) / 3
    E = np.concatenate([J[:, [0, 1]], J[:, [1, 2]], J[:, [2, 0]]]); F = np.tile(np.arange(len(J)), 3)
    K = np.sort(E, 1); key = K[:, 0].astype(np.int64) * len(W) + K[:, 1]; o = np.argsort(key, kind='stable'); key, K, F = key[o], K[o], F[o]
    same = np.nonzero(key[1:] == key[:-1])[0]; f1, f2 = F[same], F[same + 1]
    d = (fn[f1] * fn[f2]).sum(1); cvx = ((cen[f2] - cen[f1]) * fn[f1]).sum(1) < 0
    sel = same[(d < math.cos(math.radians(ang))) & cvx]
    if not len(sel): return np.zeros((0, 3))
    A0, A1 = W[K[sel, 0]], W[K[sel, 1]]; L = np.linalg.norm(A1 - A0, axis=1); n = np.maximum(1, np.ceil(L / spacing).astype(int))
    rep = np.repeat(np.arange(len(sel)), n); t = (np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n) + 0.5) / n[rep]
    return A0[rep] + (A1[rep] - A0[rep]) * t[:, None]


class Texels:
    """Everything a painter may read, for a set of texels."""
    F = ('P', 'N', 'L', 'LN', 'UV', 'X', 'ao', 'cav', 'cvx', 'th', 'sky', 'edge', 'seed', 'size', 'pid', 'texel')
    def __init__(s, **k): s.__dict__.update(k); s.n = len(s.P)
    def sub(s, i):
        o = Texels.__new__(Texels); o.__dict__ = {k: (v[i] if isinstance(v, np.ndarray) and len(v) == s.n and k in s.F else v) for k, v in s.__dict__.items()}
        o.n = len(o.P); return o


def fill(img, mask):
    if mask.all() or not mask.any(): return img
    i = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True); return img[i[0], i[1]]


def gather(pieces, maps):
    D = {k: [] for k in ('P', 'N', 'L', 'LN', 'S', 'X', 'J', 'W', 'I', 'A', 'pid')}; off = 0
    for k, (q, (vm, I, uv)) in enumerate(zip(pieces, maps)):
        g = q.mesh; n = len(vm)
        D['P'].append(g.P[vm]); D['N'].append(g.N[vm]); D['L'].append(q.L[vm]); D['LN'].append(q.LN[vm]); D['S'].append(g.UV[vm]); D['X'].append(q.X[vm])
        if q.J is None: D['J'].append(np.tile([q.bone, 0, 0, 0], (n, 1))); D['W'].append(np.tile([1.0, 0, 0, 0], (n, 1)))
        else: D['J'].append(q.J[vm]); D['W'].append(q.W[vm])
        D['I'].append(I + off); D['A'].append(uv); D['pid'].append(np.full(n, k)); off += n
    return {k: np.concatenate(v) for k, v in D.items()}


def bake_atlas(p, pieces, res, o, tracer, scale):
    t0 = time.time()
    if o.get('uv'):  # hand-laid UVs in 0..1 (v down)
        maps = [(np.arange(len(q.mesh.P)), q.mesh.I.astype(np.int64), q.mesh.UV * res) for q in pieces]
    else: maps = unwrap(pieces, res, o.get('pad', 2 if res <= 1024 else 3), o.get('tiny', 0.0006))
    D = gather(pieces, maps); D['maps'] = maps; P, N, I, UV = D['P'], D['N'], D['I'], D['A']
    seen, dup = set(), np.zeros(len(pieces), bool)
    for k, q in enumerate(pieces):
        if q.share is not None: dup[k] = q.share in seen; seen.add(q.share)
    tid, bary, dist = nz.raster(UV.astype(np.float64), I[~dup[D['pid'][I[:, 0]]]].astype(np.int64), res, res)
    Iall = I; I = I[~dup[D['pid'][I[:, 0]]]]
    ys, xs = np.nonzero(tid >= 0); t = tid[ys, xs]; w = bary[ys, xs].astype(np.float64)[:, :, None]; tri = I[t]
    at = lambda V: (V[tri] * w).sum(1)
    tp_, tn = at(P), norm(at(N)); pid = D['pid'][tri[:, 0]]
    a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; e1, e2 = b - a, c - a
    fn = norm(np.cross(e1, e2)); d1, d2 = UV[I[:, 1]] - UV[I[:, 0]], UV[I[:, 2]] - UV[I[:, 0]]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-10, 1e-10, det)[:, None]
    Tu = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det; Tv = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det
    lu, lv = np.linalg.norm(Tu, axis=1), np.linalg.norm(Tv, axis=1); texel = float(np.median(lu))
    lu, lv = np.clip(lu, texel * 0.2, texel * 5), np.clip(lv, texel * 0.2, texel * 5)
    S = at(D['S']); tfn = fn[t]; sp = tp_.copy(); sn = tn.copy()
    # border texels step inside
    edge = dist[ys, xs] > 0; cen = ((a + b + c) / 3)[t]; inw = cen - sp; il = np.linalg.norm(inw, axis=1, keepdims=True)
    sp = np.where(edge[:, None], sp + inw / np.maximum(il, 1e-9) * np.minimum(il, texel * 0.5), sp)
    bn = tn.copy()
    # transfer from high-detail sculpts
    for k, q in enumerate(pieces):
        if q.hi is None: continue
        i = np.nonzero(pid == k)[0]
        if not len(i): continue
        hr = o.get('cage', np.linalg.norm(np.ptp(q.mesh.P, 0)) * 0.03)
        tr = Tracer(q.hi.P, q.hi.N, q.hi.I); h = tr.cast(tp_[i] + tn[i] * hr, -tn[i], hr * 2); ok = h[:, 1] >= 0; j = i[ok]
        bn[j] = norm(tr.interp(h[ok], q.hi.N)); sp[j] = tp_[j] + tn[j] * (hr - h[ok, 0])[:, None]; sn[j] = bn[j]; tfn[j] = bn[j]
        if q.keepuv: S[j] = tr.interp(h[ok], q.hi.UV)
    R = [o.get('ao', scale * 0.35), o.get('cav', scale * 0.04), o.get('cvx', scale * 0.02), o.get('th', scale * 0.15), scale * 1.5e-4]
    # masks at reduced density, then spread
    stride = o.get('stride', 2 if res >= 1024 else 1)
    sel = np.nonzero(((ys % stride) == 0) & ((xs % stride) == 0))[0] if stride > 1 else np.arange(len(ys))
    M = tracer.masks(sp[sel], sn[sel], tfn[sel], R, o.get('spp', 40))
    if stride > 1:
        img = np.zeros((res, res, 6), np.float32); wt = np.zeros((res, res), np.float32)
        img[ys[sel], xs[sel]] = M; wt[ys[sel], xs[sel]] = 1
        k = (stride * 2 + 1,) * 2; num = cv2.blur(img, k); den = cv2.blur(wt, k)
        full = num[ys, xs] / np.maximum(den[ys, xs], 1e-6)[:, None]; miss = den[ys, xs] < 1e-6
        if miss.any(): full[miss] = tracer.masks(sp[miss], sn[miss], tfn[miss], R, 16)
        M = full
    else:
        img = np.zeros((res, res, 6), np.float32); wt = np.zeros((res, res), np.float32); img[ys, xs] = M; wt[ys, xs] = 1
        M = (cv2.GaussianBlur(img, (0, 0), 0.8) / np.maximum(cv2.GaussianBlur(wt, (0, 0), 0.8), 1e-6)[..., None])[ys, xs]
    # distance to convex creases
    er = o.get('edge', scale * 0.012); E = np.zeros(len(ys), np.float32)
    order = np.argsort(pid, kind='stable'); cuts = np.searchsorted(pid[order], np.arange(len(pieces) + 1))
    if o.get('edges', True):
        for k, q in enumerate(pieces):
            i = order[cuts[k]:cuts[k + 1]]
            if not len(i) or q.mat.p.get('noedge'): continue
            mid = np.sort(q.size)[1]
            if mid < er * 3: continue
            r = min(er, mid * 0.08)
            pts = edge_points(q.mesh.P, q.mesh.I, max(r * 0.4, texel * 0.7))
            if len(pts): d, _ = cKDTree(pts).query(tp_[i], distance_upper_bound=r * 2); E[i] = np.clip(1 - d / (r * 2), 0, 1)
    X = Texels(P=tp_.astype(np.float32), N=tn.astype(np.float32), L=at(D['L']).astype(np.float32), LN=norm(at(D['LN'])).astype(np.float32), UV=S.astype(np.float32),
               X=at(D['X']).astype(np.float32), ao=M[:, 0], cav=M[:, 1], cvx=M[:, 2], th=M[:, 3], sky=M[:, 4], edge=E, pid=pid,
               seed=np.array([q.seed for q in pieces], np.float32)[pid], size=np.array([q.size for q in pieces], np.float32)[pid],
               texel=((lu[t] + lv[t]) / 2).astype(np.float32), scale=scale, prop=p)
    out = mats.Out(len(ys))
    groups = {}
    for k, q in enumerate(pieces): groups.setdefault(q.mat.key, []).append(k)
    for ks in groups.values():
        i = np.concatenate([order[cuts[k]:cuts[k + 1]] for k in ks])
        if len(i): out.put(i, mats.paint(pieces[ks[0]].mat, X.sub(i)))
    for d in p.decals: mats.decal(d, X, out, pieces)
    for f in p.post: f(X, out)
    # weathering shared by the whole prop
    mats.weather(X, out, o)
    for k in ('c', 'r', 'm', 'h', 'ao', 'e'):
        v = getattr(out, k)
        if not np.isfinite(v).all(): print('  WARNING non-finite', k, int((~np.isfinite(v)).sum())); setattr(out, k, np.nan_to_num(v, nan=0.0, posinf=1.0, neginf=0.0))
    # ---- images
    mask = tid >= 0
    def img(v):
        v = np.asarray(v, np.float32); im = np.zeros((res, res) + v.shape[1:], np.float32); im[ys, xs] = v; return im
    H = img(out.h); grp = np.full((res, res), -1, np.int32); grp[ys, xs] = pid
    sl = np.zeros((res, res, 2), np.float32); nz.bump(H, grp, img(lu[t]) + (~mask), img(lv[t]) + (~mask), sl)
    sl = np.clip(sl[ys, xs], -3, 3)
    # tangent frame as the renderer derives it
    Tu_n = norm(Tu[t] - tn * (Tu[t] * tn).sum(1, keepdims=True)); Tv_n = norm(Tv[t] - tn * (Tv[t] * tn).sum(1, keepdims=True))
    wn = norm(bn + out.dn - Tu_n * sl[:, :1] - Tv_n * sl[:, 1:])
    ts = np.c_[(wn * Tu_n).sum(1), -(wn * Tv_n).sum(1), np.maximum((wn * tn).sum(1), 0.15)]; ts = norm(ts)
    ao = np.clip(M[:, 0] * out.ao, 0, 1); ao = 1 - (1 - ao) * o.get('aok', 1.0)
    col = out.c * (1 - o.get('aoc', 0.25) * (1 - ao))[:, None]
    res_ = dict(c=fill(img(lin2srgb(col)), mask), n=fill(img(ts * 0.5 + 0.5), mask), o=fill(img(np.c_[ao, np.clip(out.r, 0.03, 1), np.clip(out.m, 0, 1)]), mask))
    if o.get('height'): res_['o'][..., 0] = fill(img(np.clip(out.hm, 0, 1)), mask)
    if out.used_e or o.get('mask'): res_['e'] = fill(img(np.clip(out.e, 0, 1)), mask)
    if out.used_a: res_['c'] = np.dstack([res_['c'], fill(img(np.clip(out.a, 0, 1)), mask)])
    print(f'  atlas {res}: {len(pieces)} pieces, {len(I)} tris, {mask.mean():.0%} used, {texel * 1000:.1f} mm/texel, {time.time() - t0:.1f}s', flush=True)
    D['uv'] = UV / res; D['I'] = Iall
    return D, res_


def build(p, fast=False):
    t0 = time.time(); print(f'[{p.name}] {p.tris()} tris in {len(p.pieces)} pieces', flush=True)
    for q in p.pieces: clean(q)
    p.pieces = [q for q in p.pieces if len(q.mesh.I)]
    lo, hi = p.bounds(); scale = p.o.get('scale', float(np.linalg.norm(hi - lo)))
    if p.o.get('cull', True): cull_hidden(p, scale); p.pieces = [q for q in p.pieces if len(q.mesh.I)]
    # occluders
    P, N, I, G = [], [], [], []; off = 0
    for k, q in enumerate(p.pieces):
        if not q.occ or p.classes.get(q.mat.cls, {}).get('clear'): continue
        g = q.hi if q.hi is not None else q.mesh; P.append(g.P); N.append(g.N); I.append(g.I + off); G.append(np.full(len(g.I), k)); off += len(g.P)
    if p.o.get('ground') is not None:
        y = p.o['ground']; e = scale * 3; P.append(A([(-e, y, -e), (e, y, -e), (e, y, e), (-e, y, e)])); N.append(np.tile([0, 1., 0], (4, 1))); I.append(np.array([(0, 2, 1), (0, 3, 2)]) + off); G.append(np.full(2, -1))
    tracer = Tracer(np.concatenate(P), np.concatenate(N), np.concatenate(I), np.concatenate(G))
    # group classes by atlas
    atl = {}
    for q in p.pieces:
        c = p.classes.setdefault(q.mat.cls, {}); atl.setdefault(c.get('atlas', 'a'), []).append(q)
    meshes = []
    man = dict(cls={}, bones=[[b[0], b[1], *r3(b[2], 4)] for b in p.bones], marks=p.marks, box=r3([*lo, *hi], 3), **p.meta)
    skinned = len(p.bones) > 1; total = [0, 0, 0]; ratios = p.o.get('lods', (0.4, 0.12))
    for an, pieces in atl.items():
        o = {**p.o, **p.o.get('atlases', {}).get(an, {})}
        if an is None or an == '-':
            mp = [(np.arange(len(q.mesh.P)), q.mesh.I.astype(np.int64), q.mesh.UV) for q in pieces]; D = gather(pieces, mp); D['maps'] = mp; D['uv'] = D['A']; files = {}
        else:
            res = o.get('res', p.res); res = max(128, res // 2) if fast else res
            D, ims = bake_atlas(p, pieces, res, o, tracer if not o.get('selfao') else _self(pieces), scale)
            files = {}; pre = p.name if an == 'a' else f'{p.name}_{an}'
            for k, im in ims.items():
                sz = o.get(k + 'res', res if k in 'cn' else res // 2 if res >= 1024 else res)
                if sz < res and im.shape[0] > sz: im = cv2.resize(im, (sz, sz), interpolation=cv2.INTER_AREA)
                fn = f'{pre}_{k}.webp'; save_img(im, f'{OUT}/{fn}', q=o.get(k + 'q', {'c': 82, 'n': 80, 'o': 78, 'e': 80}[k])); files[k] = fn
                cv2.imwrite(f'{WORK}/{pre}_{k}.jpg', (u8(im[..., :3])[..., ::-1]))
        maps_of = D['maps']
        tcls = np.array([pieces[i].mat.cls for i in D['pid'][D['I'][:, 0]]]); tlod = np.array([pieces[i].lod for i in D['pid'][D['I'][:, 0]]])
        for cn in dict.fromkeys(tcls):
            c = dict(p.classes[cn]); c.pop('atlas', None); c.pop('clear', None)
            sel = tcls == cn; J = D['I'][sel]; tl = tlod[sel]
            u, inv = np.unique(J, return_inverse=True); J = inv.reshape(-1, 3)
            sub = {k: D[k][u] for k in ('P', 'N', 'uv', 'J', 'W', 'X')}
            L = [J]
            # explicit coarser meshes for some pieces
            fixed = np.array([pieces[i].lods is not None for i in D['pid'][D['I'][sel][:, 0]]])
            extra = [[], []]; off = 0
            for k, q in enumerate(pieces):
                vm = maps_of[k][0]
                if q.lods is not None and q.mat.cls == cn:
                    back = np.full(len(q.mesh.P), -1); back[vm] = np.arange(len(vm)) + off
                    for li in range(2):
                        if q.lods[li] is not None and len(q.lods[li]): extra[li].append(back[np.asarray(q.lods[li])])
                off += len(vm)
            if any(extra):
                u = np.union1d(u, np.concatenate(extra[0] + extra[1])); J = np.searchsorted(u, D['I'][sel])
                sub = {k: D[k][u] for k in ('P', 'N', 'uv', 'J', 'W', 'X')}; L = [J]
            for li, r in enumerate(ratios):
                keep = J[((tl == 0) | (tl > li + 1)) & ~fixed]   # lodk=1: dropped from LOD1 on; lodk=2: from LOD2 on
                if len(keep) < 4 and not extra[li]: keep = J
                n = max(8, int((~fixed).sum() * r))
                attr = f32(np.c_[sub['N'], sub['uv']])
                K = reduce(sub['P'], keep, attr, [0.4, 0.4, 0.4, 1.5, 1.5], n, li) if len(keep) else np.zeros((0, 3), int)
                L.append(np.concatenate([K] + [np.searchsorted(u, e) for e in extra[li]]) if extra[li] else K)
            for li, K in enumerate(L): total[li] += len(K)
            meshes.append(dict(name=cn, P=sub['P'], N=norm(sub['N']), uv=sub['uv'], L=L, J=sub['J'] if skinned else None, W=sub['W'], X=sub['X'] if c.pop('vx', False) else None))
            man['cls'][cn] = {**files, **c}
    for k, (im, q) in p.extra_tex.items():
        fn = f'{p.name}_{k}.webp'; save_img(im, f'{OUT}/{fn}', q=q); man.setdefault('tex', {})[k] = fn
    man['tris'] = total; man['geo'] = f'{p.name}.bin'
    if not skinned: man.pop('bones')
    write_geo(f'{OUT}/{p.name}.bin', meshes)
    os.makedirs(f'{HERE}/built', exist_ok=True)
    json.dump(dict(man=man, used=sorted(USED | mats.USED)), open(f'{HERE}/built/{p.name}.json', 'w'), separators=(',', ':'))
    print(f'[{p.name}] done {total} in {time.time() - t0:.0f}s', flush=True)
    return man

def _self(pieces):
    P, N, I = [], [], []; off = 0
    for q in pieces:
        g = q.hi if q.hi is not None else q.mesh; P.append(g.P); N.append(g.N); I.append(g.I + off); off += len(g.P)
    return Tracer(np.concatenate(P), np.concatenate(N), np.concatenate(I))


def write_geo(path, meshes):
    """Compact container read by js/props/geo.js: 'GRP1', header length, JSON header, raw-deflated body.
    16-bit streams are delta coded and split into byte planes."""
    import zlib
    body = bytearray(); head = []
    def put(a):
        while len(body) % 4: body.append(0)
        o = len(body); body.extend(np.ascontiguousarray(a).tobytes()); return o
    def planes(a):   # (n, k) uint16 -> delta, [lo/hi][k][n]
        d = np.diff(a.astype(np.int32), axis=0, prepend=0).astype(np.uint16)
        return put(d.view(np.uint8).reshape(len(a), -1, 2).transpose(2, 1, 0))
    for m in meshes:
        P = m['P']; I0, order = baker.optimize(m['L'][0], len(P))
        rest = np.setdiff1d(np.arange(len(P)), order); order = np.r_[order, rest]; inv = np.empty(len(P), np.int64); inv[order] = np.arange(len(P))
        P = P[order]; lo = P.min(0); st = max(float(np.ptp(P, 0).max()), 1e-6) / 16383
        h = dict(name=m['name'], nv=len(P), lo=[float(v) for v in lo], st=st)
        h['p'] = planes(np.round((P - lo) / st))
        h['n'] = put(np.round(m['N'][order] * 127).astype(np.int8).T)
        uv = m['uv'][order]; ulo = uv.min(0); ust = max(float(np.ptp(uv, 0).max()), 1e-6) / 16383
        h['ulo'] = [float(v) for v in ulo]; h['ust'] = ust; h['uv'] = planes(np.round((uv - ulo) / ust))
        if m['J'] is not None:
            J, Wt = m['J'][order], m['W'][order]; o = np.argsort(-Wt, 1); J = np.take_along_axis(J, o, 1); Wt = np.take_along_axis(Wt, o, 1); Wt = Wt / Wt.sum(1, keepdims=True)
            k = int(np.nonzero((Wt > 0.01).any(0))[0].max()) + 1
            J = np.where(Wt > 0.004, J, 0); h['k'] = k; h['j'] = put(J[:, :k].astype(np.uint8).T)
            if k > 1: h['w'] = put(u8(Wt[:, 1:k]).T)
        if m['X'] is not None: h['x'] = put(u8(m['X'][order]).T)
        h['i'] = []
        for li, K in enumerate(m['L']):
            K = (I0 if li == 0 else inv[np.asarray(K)]).ravel().astype(np.int64)
            d = np.diff(K, prepend=0); zz = ((d << 1) ^ (d >> 63)).astype(np.uint32)
            nb = 2 if zz.max() < 65536 else 4
            h['i'].append([put(zz.astype('<u4').view(np.uint8).reshape(-1, 4)[:, :nb].T), len(K), nb])
        head.append(h)
    co = zlib.compressobj(9, zlib.DEFLATED, -15); z = co.compress(bytes(body)) + co.flush()
    import struct
    hj = json.dumps(dict(size=len(body), meshes=head), separators=(',', ':')).encode()
    open(path, 'wb').write(b'GRP1' + struct.pack('<I', len(hj)) + hj + z)


def ship_scan(name, src, res=512, tris=4000, M=None, only=None, lods_=(0.45, 0.15), grade=None, **cls):
    """Ship a CC0 scan as it is, with its own maps."""
    import io
    from PIL import Image
    parts, ms = glb.read(fetch.ph_model(src)); parts = [q for q in parts if not only or any(o in q['name'] for o in only)]
    d = ms[parts[0]['mat']]; g = join([Mesh(q['P'], q['N'], q['UV'], q['I']).xf(q['M']) for q in parts])
    if M is not None: g = g.xf(M)
    attr = f32(np.c_[g.N, g.UV]); wts = [0.3, 0.3, 0.3, 2, 2]
    I0 = baker.simplify(g.P, g.I, tris, attr, wts, 0.05, 0); L = [I0]
    for k, r in enumerate(lods_): L.append(reduce(g.P, L[-1], attr, wts, int(len(I0) * r), k))
    u, inv = np.unique(np.concatenate(L), return_inverse=True); inv = inv.ravel(); cuts = np.cumsum([0] + [k.size for k in L]); L = [inv[cuts[i]:cuts[i + 1]].reshape(-1, 3) for i in range(len(L))]
    P = g.P[u]; write_geo(f'{OUT}/{name}.bin', [dict(name='body', P=P, N=norm(g.N[u]), uv=g.UV[u], L=L, J=None, W=None, X=None)])
    c = load_img(d['c'], 'RGB', res); n = load_img(d['n'], 'RGB', res); o = load_img(d['arm'], 'RGB', res // 2)
    if d['ao'] is None: o[..., 0] = 1
    o[..., 1] *= d['rough']; o[..., 2] *= d['metal']
    if grade: c = grade(c)
    files = {}
    for k, im in (('c', c), ('n', n), ('o', o)): files[k] = f'{name}_{k}.webp'; save_img(im, f'{OUT}/{files[k]}', q=78)
    man = dict(cls={'body': {**files, **cls}}, marks={}, box=r3([*P.min(0), *P.max(0)], 3), tris=[len(k) for k in L], geo=f'{name}.bin')
    os.makedirs(f'{HERE}/built', exist_ok=True); json.dump(dict(man=man, used=['ph-model:' + src]), open(f'{HERE}/built/{name}.json', 'w'), separators=(',', ':'))
    print(f'[{name}] scan {man["tris"]}')


def reduce(P, I, attr, wts, n, level):
    """Simplify toward n triangles without letting pruning empty the mesh."""
    n = max(n, 12)
    if len(I) <= n: return I
    K = baker.simplify(P, I, n, attr, wts, 0.02 + 0.06 * level, 0)
    if len(K) > n * 1.5:
        K2 = baker.simplify(P, I, n, attr, [w * 0.3 for w in wts], 0.1 + 0.2 * level, 0)
        if len(K2) > n * 1.8 and level:
            K3 = baker.simplify(P, I, n, attr, [w * 0.3 for w in wts], 0.15, 8)
            if len(K3) > n * 0.5: K2 = K3
        K = K2
    return K if len(K) >= 8 else I
