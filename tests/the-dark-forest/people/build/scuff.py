"""Where clothes wear: along hems, cuffs and sharp folds (edge), and where the body rubs against the world (rub).
Computed per vertex when garments are packed; cast/surface.js turns it into fading, fraying and scuffs.
Adapted from tests/the-matrix/cast/build/scuff.py."""
import os, hashlib, inspect
import numpy as np
from scipy.spatial import cKDTree
from geo import *
from garment import canon_w


def _weld(V, T, eps=2e-4):
    _, first, inv = np.unique(np.round(V / eps).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    W = inv[T]; ok = (W[:, 0] != W[:, 1]) & (W[:, 1] != W[:, 2]) & (W[:, 0] != W[:, 2])
    return V[first], W[ok], inv


def _dense(V, E, step=0.006):
    a, b = V[E[:, 0]], V[E[:, 1]]
    n = np.maximum(1, np.ceil(np.linalg.norm(b - a, axis=1) / step).astype(int))
    i = np.repeat(np.arange(len(E)), n); t = (np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n) + 0.5) / np.repeat(n, n)
    return a[i] + (b[i] - a[i]) * t[:, None]


def creases(V, T, sharp=0.35):
    """Edges where the surface folds sharply outward, as along the rim of a thickened collar or lapel."""
    fn = fnormals(V, T)
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); f = np.tile(np.arange(len(T)), 3)
    o = np.concatenate([T[:, 2], T[:, 0], T[:, 1]])
    s = np.sort(e, 1); key = s[:, 0].astype(np.int64) * 10_000_000 + s[:, 1]
    order = np.argsort(key, kind='stable'); k = key[order]
    pair = np.where(k[1:] == k[:-1])[0]
    i, j = order[pair], order[pair + 1]
    d = (fn[f[i]] * fn[f[j]]).sum(1)
    convex = ((V[o[j]] - V[e[i, 0]]) * fn[f[i]]).sum(1) < 0
    return e[i[(d < sharp) & convex]]


def _open(P, W, be):
    """Boundary edges that are truly free: not pinholes, and not seams where another panel of the garment carries on."""
    lab = components(np.stack([be[:, 0], be[:, 1], be[:, 1]], 1), len(P))
    L = np.linalg.norm(P[be[:, 0]] - P[be[:, 1]], axis=1); tot = np.bincount(lab[be[:, 0]], L, len(P))
    be = be[tot[lab[be[:, 0]]] > 0.06]
    if not len(be): return be
    comp = components(W, len(P))
    if len(np.unique(comp[W[:, 0]])) < 2: return be
    # sample every panel; an edge lying on a different panel that extends past it is a join
    A, B, C = P[W[:, 0]], P[W[:, 1]], P[W[:, 2]]
    S = np.concatenate([(A + B + C) / 3, (A + B) / 2, (B + C) / 2, (C + A) / 2]); sc = np.tile(comp[W[:, 0]], 4)
    mid = P[be].mean(1); tree = cKDTree(S)
    keep = np.ones(len(be), bool)
    size = np.bincount(comp[W[:, 0]], minlength=len(P))
    for i, nb in enumerate(tree.query_ball_point(mid, 0.012)):
        me = comp[be[i, 0]]
        if size[me] < 400: continue  # trims, pockets and straps keep their edges
        other = sc[nb]; other = other[(other != me)]
        if len(other) and (size[other] >= 400).any(): keep[i] = False
    return be[keep]


def edge_field(V, T, reach=0.035, crease=0.6):
    P, W, inv = _weld(V, T)
    out = np.zeros(len(P))
    be = boundary_edges(W)
    if len(be): be = _open(P, W, be)
    if len(be): out = np.maximum(out, ss(reach, 0.0, cKDTree(_dense(P, be)).query(P)[0]))
    ce = creases(P, W) if crease > 0 else []
    if len(ce): out = np.maximum(out, crease * ss(reach * 0.6, 0.0, cKDTree(_dense(P, ce)).query(P)[0]))
    return out[inv]


def footwear(g, F): return g.V[:, 1].max() < F.y(0.75)


def rub_field(g, F):
    V = g.V; N = g.N; s = F.s; J = F.J
    C = F.coords(V, canon_w(np.asarray(g.W, float)))
    g1 = lambda d, r: np.exp(-(d / r) ** 2)
    arm, leg = ss(0.3, 0.7, C['arm']), ss(0.3, 0.7, C['leg'])
    back = ss(1.4, 2.6, np.abs(C['aa'])); front = ss(1.6, 0.5, np.abs(C['al']))
    r = np.zeros(len(V))
    # elbows, forearms and cuffs
    r = np.maximum(r, arm * g1(C['ta'] - 1.0, 0.28) * (0.25 + 0.75 * back))
    r = np.maximum(r, arm * 0.55 * ss(1.5, 1.95, C['ta']))
    r = np.maximum(r, 0.7 * ss(0.3, 0.8, C['hand']))
    # knees, the front of the thighs, the seat; cloth hanging free of the legs is spared
    hang = 1 - ss(0.05, 0.4, g.va['cw']) if 'cw' in g.va else 1.0
    close = ss(0.16 * s, 0.11 * s, C['rl']) * hang
    r = np.maximum(r, leg * close * g1(C['tl'] - 1.0, 0.22) * front)
    r = np.maximum(r, leg * close * 0.45 * g1(C['tl'] - 0.55, 0.3) * front)
    r = np.maximum(r, 0.6 * hang * g1(V[:, 1] - F.y(0.86), 0.08 * s) * ss(-0.2, -0.7, N[:, 2]) * (1 - arm))
    # tops of the shoulders
    r = np.maximum(r, 0.5 * ss(0.5, 0.9, N[:, 1]) * ss(F.y(1.36), F.y(1.44), V[:, 1]) * ss(0.08, 0.14, C['ax']))
    # footwear: toe caps, heels and the crease over the instep
    if footwear(g, F):
        for sd, sg in (('L', 1), ('R', -1)):
            k = V[:, 0] * sg > 0
            if not k.any(): continue
            z0, z1 = V[k, 2].min(), V[k, 2].max(); u = (V[:, 2] - z0) / max(z1 - z0, 1e-3)
            low = ss(0.16 * s, 0.08 * s, V[:, 1])
            toe = ss(0.7, 0.95, u) * low; heel = ss(0.22, 0.03, u) * low
            r = np.where(k, np.maximum(np.maximum(toe, 0.8 * heel), 0.4 * g1(u - 0.62, 0.1) * ss(0.3, 0.8, N[:, 1]) * low), r)
    # raised ridges of the form catch more than hollows
    P, W, inv = _weld(V, g.T); A = adjacency(W, len(P)); PN = vnormals(P, W)
    S = smooth(P, A, 12, 0.6)
    ridge = ((P - S) * PN).sum(1)
    ridge = smooth(np.clip(ridge / 0.006, -1, 1), A, 2)[inv]
    ao = g.va.get('ao', np.ones(len(V)))
    r = np.clip(r + 0.35 * np.maximum(ridge, 0) * (0.4 + 0.6 * np.clip(r * 2, 0, 1)), 0, 1) * (1 + 0.5 * np.minimum(ridge, 0))
    return np.clip(r * ss(0.35, 0.75, ao), 0, 1)


def scuffs(g, F=None):
    """[n, 2] edge and rub, 0..1."""
    h = hashlib.sha1(inspect.getsource(inspect.getmodule(scuffs)).encode())
    for a in (g.V, g.T, g.va.get('ao', 0), g.va.get('cw', 0)): h.update(np.asarray(a, np.float32).tobytes())
    h.update(str(F.name if F is not None else '').encode())
    os.makedirs(os.path.join(CACHE, 'scuff'), exist_ok=True)
    return cached('scuff/' + h.hexdigest(), lambda: _scuffs(g, F))


def _scuffs(g, F):
    if F is not None and footwear(g, F):
        # shoes are modelled in many panels; only the opening and the welt count
        V = g.V; top = V[:, 1].max()
        edge = np.maximum(ss(top - 0.03, top, V[:, 1]) * 0.7, np.exp(-((V[:, 1] - 0.022 * F.s) / (0.012 * F.s)) ** 2) * 0.8)
        edge = np.maximum(edge, 0.5 * edge_field(V, g.T, 0.015, 0.5))
    else: edge = edge_field(g.V, g.T, 0.035 if F is not None else 0.02)
    ao = g.va.get('ao', np.ones(len(g.V)))
    edge = edge * (0.4 + 0.6 * ss(0.3, 0.7, ao))
    rub = rub_field(g, F) if F is not None else 0.4 * ss(0.3, 0.9, g.N[:, 1])
    return np.stack([edge, rub], 1)
