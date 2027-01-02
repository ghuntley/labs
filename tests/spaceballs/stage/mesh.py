# Flat multi-surface meshes, the form shared by kit pieces and set geometry.
import numpy as np, json, pickle, os
import surf, baker
from geo import Mesh, Mat, MODES, norm, weld, vnormals, Part

class Geo2:
    """P, N, UV (tile units or 0..1), C (per-vertex linear multiplier or None), S (surface per vertex), I, surfs."""
    def __init__(s, P, N, UV, S, I, surfs, C=None, **extra):
        s.P = np.asarray(P, np.float32); s.N = np.asarray(N, np.float32); s.UV = np.asarray(UV, np.float32); s.S = np.asarray(S, np.int32)
        s.I = np.asarray(I, np.int32).reshape(-1, 3); s.surfs = surfs; s.C = None if C is None else np.asarray(C, np.float32); s.x = extra
    def __len__(s): return len(s.P)
    @property
    def nv(s): return len(s.P)
    def take(s, I):
        """Sub-mesh over the given triangles, compacted."""
        I = np.asarray(I, np.int32).reshape(-1, 3); u, inv = np.unique(I, return_inverse=True)
        return s.remap(u, inv.reshape(-1, 3))
    def remap(s, u, I):
        return Geo2(s.P[u], s.N[u], s.UV[u], s.S[u], I, s.surfs, None if s.C is None else s.C[u], **{k: v[u] for k, v in s.x.items()})
    def tri_s(s): return s.S[s.I[:, 0]]
    def bounds(s): return s.P.min(0), s.P.max(0)
    def xf(s, M):
        M = np.asarray(M, np.float64); R = M[:3, :3]
        P = s.P @ R.T + M[:3, 3]; N = norm(s.N @ np.linalg.inv(R))
        return Geo2(P, N, s.UV, s.S, s.I[:, ::-1] if np.linalg.det(R) < 0 else s.I, s.surfs, s.C, **s.x)
    def areas(s):
        a, b, c = s.P[s.I[:, 0]], s.P[s.I[:, 1]], s.P[s.I[:, 2]]; return 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)

def skey(d): return json.dumps(d, sort_keys=True)

def flatten(parts, extra=None):
    """Parts -> Geo2. `extra(part) -> {name: per-vertex array}` adds channels."""
    surfs, idx, cache = [], {}, {}
    P, N, UV, S, I, C, X = [], [], [], [], [], [], {}
    off = 0; anyc = any(p.mesh.C is not None for p in parts)
    for p in parts:
        m = p.mesh
        if not len(m.I): continue
        k = p.mat.key
        if k not in cache:
            d = surf.resolve(p.mat); kk = skey(d)
            if kk not in idx: idx[kk] = len(surfs); surfs.append(d)
            cache[k] = idx[kk]
        si = cache[k]; d = surfs[si]; n = len(m.P)
        P.append(m.P); N.append(m.N); UV.append(np.tile([1 / d['tile'], 0], (n, 1)) if d['mode'] == 'tri' else m.UV / d['tile'] if d['tile'] else m.UV); S.append(np.full(n, si)); I.append(m.I + off)
        if anyc: C.append(m.C if m.C is not None else np.ones((n, 3)))
        if extra:
            for a, v in extra(p).items(): X.setdefault(a, []).append(np.broadcast_to(v, (n,) + np.shape(v)[1:]) if np.ndim(v) < 1 or np.shape(v)[0] != n else v)
        off += n
    if not P: return Geo2(np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 2)), np.zeros(0), np.zeros((0, 3)), [])
    return Geo2(np.concatenate(P), np.concatenate(N), np.concatenate(UV), np.concatenate(S), np.concatenate(I), surfs, np.concatenate(C) if anyc else None, **{k: np.concatenate(v) for k, v in X.items()})

def concat(gs):
    gs = [g for g in gs if g is not None and len(g.I)]
    if len(gs) == 1: return gs[0]
    surfs, idx, S, I = [], {}, [], []; off = 0
    for g in gs:
        mp = []
        for d in g.surfs:
            k = skey(d)
            if k not in idx: idx[k] = len(surfs); surfs.append(d)
            mp.append(idx[k])
        S.append(np.array(mp, np.int32)[g.S]); I.append(g.I + off); off += g.nv
    anyc = any(g.C is not None for g in gs)
    keys = set.intersection(*[set(g.x) for g in gs])
    return Geo2(np.concatenate([g.P for g in gs]), np.concatenate([g.N for g in gs]), np.concatenate([g.UV for g in gs]), np.concatenate(S), np.concatenate(I), surfs,
                np.concatenate([g.C if g.C is not None else np.ones((g.nv, 3)) for g in gs]) if anyc else None, **{k: np.concatenate([g.x[k] for g in gs]) for k in keys})

def clean(g):
    """Drop degenerate triangles and unused vertices."""
    I = g.I; a = g.areas(); I = I[(a > 1e-10) & (I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    return g.take(I)

def lod(g, target, err=0.05, prune=False):
    """Simplified copy. Returns index array into g's vertices."""
    if len(g.I) <= target: return g.I
    attr = np.c_[g.N, g.UV].astype(np.float32)
    return baker.simplify(g.P, g.I, target, attr, [0.5, 0.5, 0.5, 1.0, 1.0], err, 8 if prune else 0)

def lod_mesh(g, target, err=0.08):
    I = lod(g, target, err, True)
    if len(I) > target * 1.6:
        # seams are holding it back: weld positions and accept some smearing
        idx, inv = weld(g.P, 1e-4); W = inv[g.I]
        J = baker.simplify(g.P[idx], W, target, None, None, err * 2, 8)
        if len(J) > target * 1.6 or len(J) < 4: J = baker.sloppy(g.P[idx], W, target, 0.5)
        if len(J) >= 4:
            # map welded verts back to one representative
            I = idx[J]
    return g.take(I) if len(I) else g.take(g.I[:4])

# ------------------------------------------------------------------ light points
def light_points(g, cell, maxn=4000):
    """Cluster vertices into light samples by position and facing. Returns (sp, sn, assign[nv,2], w[nv])."""
    from scipy.spatial import cKDTree
    P, N = g.P.astype(np.float64), g.N.astype(np.float64)
    while True:
        ax = np.abs(N).argmax(1); face = ax * 2 + (N[np.arange(len(N)), ax] > 0)
        q = np.floor(P / cell + 0.5).astype(np.int64)
        key = np.c_[q, face]; _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True); inv = inv.ravel()
        if len(cnt) <= maxn: break
        cell *= 1.25
    k = len(cnt); sp = np.zeros((k, 3)); sn = np.zeros((k, 3)); np.add.at(sp, inv, P); np.add.at(sn, inv, N)
    sp /= cnt[:, None]; sn = norm(sn)
    # snap each sample onto its most central member so that it lies on the surface
    d = np.linalg.norm(P - sp[inv], axis=1) - 0.2 * cell * (N * sn[inv]).sum(1)
    o = np.lexsort((d, inv)); first = o[np.r_[0, np.nonzero(np.diff(inv[o]))[0] + 1]]
    sp = P[first]
    # blend toward the nearest compatible neighbour
    F = np.c_[sp, sn * cell * 0.8]; tree = cKDTree(F)
    dd, nb = tree.query(np.c_[P, N * cell * 0.8], k=min(4, k))
    if k == 1: return sp, sn, np.zeros((len(P), 2), np.int32), np.zeros(len(P))
    nb = nb.reshape(len(P), -1)
    a = inv; b = np.where(nb[:, 0] == a, nb[:, 1], nb[:, 0])
    da = np.linalg.norm(P - sp[a], axis=1) + 1e-4; db = np.linalg.norm(P - sp[b], axis=1) + 1e-4
    ok = ((sn[a] * sn[b]).sum(1) > 0.5) & (db < cell * 1.5)
    w = np.where(ok, np.clip(da / (da + db), 0, 0.5) * 1.0, 0)
    return sp, sn, np.c_[a, b].astype(np.int32), w
