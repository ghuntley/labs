"""The plain fitted base layer every figure wears when nothing else dresses it."""
import functools
import numpy as np
from .geo import *
from . import anatomy, topo
from .model import model
from .skel import *
from .assemble import fit_index


@functools.lru_cache(None)
def field(kind='suit'):
    """Signed field over model vertices in template space: > 0 inside the garment (metres)."""
    b = model(); V = b.B.V; J, _ = b.joints(b.B.J); x, y, z = V.T; ax = np.abs(x)
    arm = wsum(b.W, ARM['L'] + ARM['R'] + HAND['L'] + HAND['R'])
    # neckline dips at the front
    neck = (1.425 - 0.04 * ss(0.0, 0.10, z) * ss(0.11, 0.0, ax) - 0.005 * ss(0.0, -0.08, z)) - y
    neck = np.where(ax > 0.12, 1.0, neck)
    # sleeves end mid upper arm, legs above the knee
    sl = np.full(b.n, 1.0); hem = y - 0.60
    for s, g in (('L', 1), ('R', -1)):
        a = J['fa' + s] - J['ua' + s]; t = (V - J['ua' + s]) @ a / (a @ a)
        k = (x * g > 0) & (arm > 0.3)
        sl[k] = (0.55 - t[k]) * np.linalg.norm(a)
    f = np.minimum(np.minimum(neck, sl), hem)
    f[b.ishead & (y > 1.47)] = -1
    return smooth(np.clip(f, -0.2, 0.2), b.A, 6)


def cut(V, T, f, attrs):
    """Clip a triangle mesh to f > 0, interpolating attributes."""
    inside = f > 0; n_in = inside[T].sum(1)
    keep = T[n_in == 3]; mixed = T[(n_in > 0) & (n_in < 3)]
    cache, newV, newA, tris = {}, [], [[] for _ in attrs], []
    nv = len(V)
    def mid(a, c):
        key = (min(a, c), max(a, c))
        if key not in cache:
            a, c = key; t = f[a] / (f[a] - f[c])
            cache[key] = nv + len(newV); newV.append(V[a] + (V[c] - V[a]) * t)
            for i, A in enumerate(attrs): newA[i].append(A[a] + (A[c] - A[a]) * t)
        return cache[key]
    for tri in mixed:
        poly = []
        for i in range(3):
            a, c = tri[i], tri[(i + 1) % 3]
            if inside[a]: poly.append(a)
            if inside[a] != inside[c]: poly.append(mid(a, c))
        for i in range(1, len(poly) - 1): tris.append([poly[0], poly[i], poly[i + 1]])
    V2 = np.concatenate([V, np.array(newV).reshape(-1, 3)])
    A2 = [np.concatenate([A, np.array(n).reshape((-1,) + A.shape[1:])]) for A, n in zip(attrs, newA)]
    T2 = np.concatenate([keep, np.array(tris, int).reshape(-1, 3)])
    u, T2 = submesh(T2)
    return V2[u], T2, [A[u] for A in A2]


def dress(body, color=(0.16, 0.18, 0.21), removable=True):
    ids, _, _ = fit_index()
    f = field()[ids]
    V, T, (W, F) = cut(body.V, body.T, f, [body.W, f[:, None]])
    A = adjacency(T, len(V))
    # cloth bridges hollows
    S = smooth(V, A, 25, 0.5)
    N = vnormals(V, T)
    out = np.maximum(((S - V) * N).sum(1), 0)
    P = V + N * (out + 0.004)[:, None]
    P = taubin(P, A, 6)
    P = body.surface.push_out(P, 0.003)
    # a turned hem gives the edge thickness
    loops_ = loops(T)
    N = vnormals(P, T)
    ext, extW, extT = [], [], []
    o = len(P)
    for lp in loops_:
        if len(lp) < 8: continue
        k = len(lp); ext.append(P[lp] - N[lp] * 0.006); extW.append(W[lp])
        for i in range(k):
            a, c = lp[i], lp[(i + 1) % k]; a2, c2 = o + i, o + (i + 1) % k
            extT += [[c, a, a2], [c, a2, c2]]
        o += k
    P2 = np.concatenate([P] + ext); W2 = np.concatenate([W] + extW); T2 = np.concatenate([T] + ([np.array(extT)] if extT else []))
    W2 = smooth(W2, adjacency(T2, len(P2)), 4)
    target = {'hero': 5000, 'support': 3000, 'extra': 1500}.get(body.meta.get('tier'), 800)
    T0 = simplify(P2, T2, target)
    u, _ = submesh(T0); rm = np.full(len(P2), -1); rm[u] = np.arange(len(u))
    N2 = vnormals(P2, T)
    N2[len(P):] = -N[np.concatenate([lp for lp in loops_ if len(lp) >= 8])] if ext else 0
    part = body.add_part(name='base', V=P2[u], T=rm[T0], N=N2[u], W=W2[u], slot='base',
                         material={'family': 'cloth', 'params': {'fabric': 'jersey', 'color': list(color), 'roughness': 0.85, 'avg': list(color)}})
    R = anatomy.regions()
    cover = [n for n in anatomy.expand('torso') if (field()[R == anatomy.RI[n]] > 0.02).all()]
    if removable: part.runtime_hide = cover
    else: body.hide(f > 0.03, margin=0)
    return part


# ------------------------------------------------------------------ the fixed garment worn by minors
SHIRTS = ['#3f6f8f', '#5d7f4a', '#7a4a6a', '#4a5a8a', '#8a6a2a', '#2f6f6a', '#6a6f78']
TROUSERS = ['#2c3444', '#3a3a3c', '#34402f', '#40384a']


def modest_colors(r):
    """Garment colours for a minor. Anything near a skin tone is refused."""
    import colorsys
    g = np.random.default_rng(r['seed'] + 17)
    top, bot = SHIRTS[g.integers(len(SHIRTS))], TROUSERS[g.integers(len(TROUSERS))]
    want = r.get('cover') or {}
    def ok(c, d):
        if not isinstance(c, str) or len(c) != 7: return d
        try: h, l, s = colorsys.rgb_to_hls(*hexc(c))
        except ValueError: return d
        skinlike = (h < 0.14 or h > 0.93) and 0.12 < l < 0.92 and s > 0.12
        return d if skinlike or l > 0.8 else c
    return hexc(ok(want.get('top'), top)), hexc(ok(want.get('bottom'), bot))


def modest(p, lods_n=(6000, 3000, 1400, 600)):
    """Shirt and trousers over the envelope of a minor's body, in bind space.
    Returns V, N, T per lod, W, colour (sRGB) and the model vertices whose skin is dropped."""
    from . import growth
    b = model(); shirt, legs = growth.cover_fields()
    T = b.skinT[b.ext[b.skinT].all(1)]
    u = p.r['height'] / 1.7
    top, bot = modest_colors(p.r)
    Vs, Ts, Ws, Cs = [], [], [], []; o = 0
    N0 = vnormals(p.V, b.skinT)
    legs = np.minimum(legs, 0.05 - shirt)   # trousers stop just inside the shirt
    for f, col, lift in ((legs, bot, 0.0), (shirt, top, 0.007)):
        V, TT, (W, N, F) = cut(p.V, T, f, [b.Wh, N0, f[:, None]])
        F = F[:, 0]; N = norm(N)
        # cloth stands off toward each hem
        hem = ss(0.10, 0.0, F) if lift else ss(0.06, 0.0, F) * (V[:, 1] < p.J['shL'][1])
        V = V + N * ((lift * (0.4 + 0.6 * hem) + 0.002 + 0.007 * hem) * u)[:, None]
        shade = 1 - 0.18 * ss(0.012, 0.004, F) * ss(0.0, 0.004, F)   # a stitched band near the edge
        C = np.tile(col, (len(V), 1)) * shade[:, None]
        # turn the edge inward so the cloth has thickness
        ext, eT, eW, eC = [], [], [], []; k0 = len(V)
        for lp in loops(TT):
            if len(lp) < 8: continue
            n = len(lp); ext.append(V[lp] - N[lp] * 0.012 * u); eW.append(W[lp]); eC.append(C[lp] * 0.6)
            i = np.arange(n); j = (i + 1) % n
            eT += [np.c_[lp[j], lp[i], k0 + i], np.c_[lp[j], k0 + i, k0 + j]]; k0 += n
        V2 = np.concatenate([V] + ext); T2 = np.concatenate([TT] + eT)
        Vs.append(V2); Ts.append(T2 + o); Ws.append(np.concatenate([W] + eW)); Cs.append(np.concatenate([C] + eC)); o += len(V2)
    V, T, W, C = map(np.concatenate, (Vs, Ts, Ws, Cs))
    N = vnormals(V, T)
    L = [simplify(V, T, n, C, [0.5, 0.5, 0.5]) for n in lods_n]
    return V, N, L, W, C
