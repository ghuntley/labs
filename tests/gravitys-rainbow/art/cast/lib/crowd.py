"""Background people for instanced crowds. Each is a full outfit from the wardrobe, reduced, on a 17-bone
skeleton in the T pose, with optional hats, hair and carried things. Garment shading and faces share one atlas.
   python crowd.py [preview.jpg]"""
import os, sys, pickle, functools
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
import coats, period, hats, gnm, topo, shape, export, skin, scalp
from period import *
from wearpack import vertex_ao, to_wrist, coverage

CB = ['hips', 'spine', 'upperChest', 'neck', 'head', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
CI = {n: i for i, n in enumerate(CB)}
# colour regions: the eight outfit slots, then
SKIN, FACE, HAIR, SHOE, HAT, BAND, BAG, EYE = range(8, 16)


def cmap(n):
    if n in CI: return CI[n]
    if n in ('chest', 'shoulderL', 'shoulderR'): return CI['upperChest']
    if n in ('jaw', 'eyeL', 'eyeR'): return CI['head']
    return CI[('foot' if n.startswith('toe') else 'hand') + n[-1]]


MAP = np.array([cmap(n) for n in BONES[:NCANON]])


def reduce_w(W):
    W = canon_w(np.asarray(W, float)); o = np.zeros((len(W), len(CB)))
    for i in range(NCANON): o[:, MAP[i]] += W[:, i]
    ch = W[:, BI['chest']]; o[:, CI['upperChest']] -= ch * 0.5; o[:, CI['spine']] += ch * 0.5
    return o


def rigid(n, b):
    W = np.zeros((n, len(CB))); W[:, CI[b]] = 1; return W


# ------------------------------------------------------------------ outfits made only for crowds
def stockings(F, top_=0.62, seed=1):
    st = legs(F, 0.75, 1.97, 0.003, 0, 0.1, 0.1, 0, seed, 1600); st.set(TRIM); st.meta.update(fold=0, nohem=True)
    return cut(st, F.y(top_) - st.V[:, 1])


def f_suit(F, n, seed=51, n_=512):
    s = F.s; O = Outfit(F, n, seed); v, vw = 0.16, 0.07
    g = shell_top(F, 0.86, 0.016, 1.95, v, vw, shoulder=0.014, seed=seed, folds=0.5, waist=0.010, skirt_=0.012, fall=0.2, tris=3500)
    O.add(g, p_front(F, 0.015 * s, 1.3), p_pockets(F, [(0.11, 0.98, 0.12, 0.04), (-0.11, 0.98, 0.12, 0.04)], 0))
    O.add(jacket_collar(F, g, 0.016)); O.add(lapels(F, g, 0.07, 0.25, v, vw, 0.0, 0.3))
    O.add(shirt_front(F, g, tie=False))
    sk, _ = hang_skirt(F, 0.98, 0.43, None, False, 0.014, 0.04, folds=8, famp=0.005, seed=seed, slot=LEGS)
    O.add(stockings(F)); O.add(sk, p_skirt(F, 0.5, seed, 0.5, False, (-0.5, 0.5, -1.6, 1.6, np.pi)))
    return O.done(n_, 0.6, 0)


def f_coat(F, n, seed=52, n_=512):
    s = F.s; O = Outfit(F, n, seed); v, vw, waist = 0.15, 0.08, 1.10
    g = shell_top(F, waist, 0.026, 1.96, v, vw, shoulder=0.014, seed=seed, folds=0.6, tris=3500, flare=0.008); level_hem(g, F, waist)
    O.add(g, p_front(F, 0.05 * s, 1.3)); O.add(jacket_collar(F, g, 0.026, height=0.04, fold=0.045)); O.add(lapels(F, g, 0.09, 0.25, v, vw, 0.0, 0.6))
    sc = scarf(F, 0.0, ACC, g); sc = cut(sc, sc.V[:, 1] - F.y(1.30)); O.add(sc)
    sk, _ = hang_skirt(F, waist, 0.40, g, False, 0.03, 0.06, follow=0.6, folds=9, famp=0.010, seed=seed)
    O.add(girdle(F, merge([g, sk]), waist, 0.045, MAIN, None, 0.008))
    O.add(sk, p_skirt(F, 0.65, seed, 0.8, False)); O.add(stockings(F, 0.6))
    return O.done(n_, 0.7, 0)


def f_dress(F, n, seed=53, n_=512, sleeve=0.6, print_=True):
    s = F.s; O = Outfit(F, n, seed); waist = 1.10
    g = clear_neck(F, top(F, waist, sleeve, 0.010, 0.7, 0.4, 0.4, seed, 3000, front=0.03, v=0.08, vw=0.06)); level_hem(g, F, waist)
    fl = p_floral(22, seed) if print_ else None
    O.add(g, fl, p_front(F, 0.0, 2.0))
    O.add(collar(F, g, 0.02, 0.012, 0.006, 0.04, 0.5, point=0.2, spread=0.6, thick=0.004, slot=SHIRT))
    sk, _ = hang_skirt(F, waist, 0.42, g, False, 0.012, 0.10, folds=11, famp=0.012, seed=seed)
    O.add(girdle(F, merge([g, sk]), waist, 0.035, BELT, None, 0.006))
    O.add(sk, p_skirt(F, 0.65, seed, 0.8, False, ()), fl); O.add(stockings(F, 0.6))
    return O.done(n_, 0.6, 0, 'top')


def f_blouse(F, n, seed=54, n_=512):
    O = Outfit(F, n, seed); waist = 1.08
    g = clear_neck(F, top(F, waist - 0.02, 1.5, 0.012, 0.8, 0.5, 0.6, seed, 3000, front=0.02, v=0.1, vw=0.06))
    O.add(g, p_shirt(F)); O.add(collar(F, g, 0.025, 0.012, 0.006, 0.04, 0.4, point=0.3, spread=0.6, thick=0.004))
    sk, _ = hang_skirt(F, waist, 0.42, None, False, 0.02, 0.07, folds=10, famp=0.008, seed=seed, slot=LEGS)
    O.add(band(F, waist - 0.01, 0.035, 0.026, 0.0, 32, LEGS))
    O.add(sk, p_skirt(F, 0.6, seed, 0.7, False)); O.add(stockings(F, 0.6))
    return O.done(n_, 0.7, 0, 'top')


def overalls(F, n, seed=55, n_=512):
    """Boiler suit."""
    s = F.s; O = Outfit(F, n, seed); hw = halfw(F, 1.25) / s
    g = clear_neck(F, suit_shell(F, 1.95, 1.95, ease_fn(0.022, 0.018, 0.024), 1.0, seed, 5000, front=0.005))
    O.add(g, p_front(F, 0.0, 2.0), p_pockets(F, [(hw * 0.55, 1.30, 0.12, 0.13), (-hw * 0.55, 1.30, 0.12, 0.13)]), p_pants(F, 1.06, True), p_grime(0.3, seed))
    O.add(collar(F, g, 0.03, 0.014, 0.008, 0.05, 0.2, point=0.3, spread=0.6, thick=0.005))
    O.add(girdle(F, g, 1.06, 0.045, BELT, None, 0.006))
    return O.done(n_, 1.1, 0, 'top')


def workshirt(F, n, seed=56, n_=512):
    """Work shirt with rolled sleeves, braces and heavy trousers."""
    O = Outfit(F, n, seed)
    sh = shirt_body(F.name, 1.25, 0.98, 0.012, seed, 3000).copy(); sh.set(MAIN); sh.meta.update(fold=1.0)
    O.add(sh, p_shirt(F, True), p_grime(0.2, seed)); O.add(shirt_collar(neck_of(F.name), sh, spread=0.5, gap=0.22).set(MAIN))
    O.add([limb_over(F, sh, sd, 'arm', 1.18, 0.05, 0.006, MAIN) for sd in 'LR'])
    O.add(braces(F, sh))
    O.add(trousers_under(F, None, ease=0.02, baggy=0.01), p_trousers(F, cuff=False), p_grime(0.3, seed + 1))
    return O.done(n_, 1.0, 0, 'none')


def summer(F, n, seed=57, n_=512):
    O = Outfit(F, n, seed)
    sh = shirt_body(F.name, 0.75, 0.98, 0.014, seed, 3000).copy(); sh.set(MAIN); sh.meta.update(fold=1.0)
    O.add(sh, p_shirt(F, True), p_vstripes(F, 0.05, 0.25)); O.add(shirt_collar(neck_of(F.name), sh, spread=0.5, gap=0.22).set(MAIN))
    O.add(belt(F, 1.04, 0.035, 0.016, sh, False, BELT))
    O.add(trousers_under(F, None), p_trousers(F))
    return O.done(n_, 0.9, 0, 'none')


OWN = {
    'c_fsuit': ('f_avg', f_suit, {}), 'c_fcoat': ('f_avg', f_coat, {}), 'c_dress': ('f_avg', f_dress, {}),
    'c_dress2': ('f_avg', f_dress, dict(seed=58, sleeve=1.8, print_=False)), 'c_blouse': ('f_avg', f_blouse, {}),
    'c_overalls': ('m_avg', overalls, {}), 'c_work': ('m_avg', workshirt, {}), 'c_summer': ('m_avg', summer, {}),
    'c_vest': ('m_avg', shirtsleeves, dict(vest=True, n_=512, seed=59)),
    'c_heavy': ('m_heavy', suit, dict(n_=512, seed=60)),
    'c_battle': ('m_avg', battledress, dict(n_=512, seed=61, webbing=True)),
}


def build_own(name):
    body, fn, kw = OWN[name]; F = form(body)
    keep = coats.save_map
    def save(nm, nsh, mask=None, q=88):
        img = nsh.copy(); img[..., 2] = np.clip(img[..., 2] / 1.6, 0, 1)
        if mask is not None and np.max(mask) > 0.01: img = np.concatenate([img, np.repeat(np.clip(mask, 0, 1)[..., None], 3, -1)], 0)
        p = f'{CACHE}/{nm}.png'; save_img(img, p); return p
    coats.save_map = save
    try: g, mp = fn(F, name, **kw)[:2]
    finally: coats.save_map = keep
    g = to_wrist(F, g); g.va['ao'] = vertex_ao(g, F)
    for k in list(g.va):
        if k not in ('ao', 'cu', 'cv', 'cw'): del g.va[k]
    return dict(kind='wear', body=body, g=g, map=mp, cloth=None)


def item(name):
    if name in OWN: return cached('i_' + name, lambda: build_own(name))
    return pickle.load(open(f'{CACHE}/i_{name}.pkl', 'rb'))


# ------------------------------------------------------------------ atlas
TILE, COLS = 256, 6


class Atlas:
    def __init__(self): self.tiles, self.idx = [], {}
    def add(self, key, img=None):
        if key not in self.idx: self.idx[key] = len(self.tiles); self.tiles.append(img)
        return self.idx[key]


# ------------------------------------------------------------------ mesh assembly
class Mesh:
    def __init__(self): self.parts = []

    def add(self, V, T, W, reg, uv=None, tile=-1, ao=None, opt=0, N=None, lods=(1.0, 0.35), budget=None):
        """V, T in T-pose space. uv per corner (v up). reg per triangle."""
        V = np.asarray(V, float); T = np.asarray(T, np.int64)
        if not len(T): return
        reg = np.broadcast_to(reg, len(T)).astype(int)
        N = vnormals(V, T) if N is None else N
        ao = np.ones(len(V)) if ao is None else np.asarray(ao, float)
        if uv is None: uv = np.zeros(T.shape + (2,))
        key = np.concatenate([T.reshape(-1, 1), np.round(uv.reshape(-1, 2) * 4096), np.repeat(reg, 3)[:, None]], 1).astype(np.int64)
        u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        TT = inv.reshape(-1, 3); src = u[:, 0]; ruv = uv.reshape(-1, 2)[first]
        L = []
        for f in lods:
            tgt = int((budget or len(T)) * f)
            if tgt < len(TT) * 0.95:
                t2 = simplify(V[src], TT, max(tgt, 12), ruv, [0.2, 0.2] if tile >= 0 else [0, 0], flags=['Permissive', 'Prune'] if f < 1 else ['Prune'])
                if len(t2) > tgt * 1.5: t2 = simplify(V[src], TT, max(tgt, 12), ruv, [0.05, 0.05], flags=['Permissive', 'Prune'])
            else: t2 = TT
            L.append(t2)
        used = np.unique(np.concatenate([t.ravel() for t in L])); rm = np.full(len(src), -1); rm[used] = np.arange(len(used))
        s = src[used]
        self.parts.append(dict(V=V[s], N=N[s], W=W[s], uv=ruv[used], tile=tile, reg=u[used, 3], ao=ao[s], opt=opt, L=[rm[t] for t in L]))

    def flat(self):
        out = {k: np.concatenate([p[k] for p in self.parts]) for k in ('V', 'N', 'W', 'uv', 'reg', 'ao')}
        out['opt'] = np.concatenate([np.full(len(p['V']), p['opt']) for p in self.parts])
        out['tile'] = np.concatenate([np.full(len(p['V']), p['tile']) for p in self.parts])
        off = np.cumsum([0] + [len(p['V']) for p in self.parts])
        out['L'] = [np.concatenate([p['L'][i] + o for p, o in zip(self.parts, off)]) for i in range(2)]
        return out


def drop_small(g, size=0.035):
    """Leave out buttons and other specks."""
    lab = g.comps(); keep = np.ones(len(g.T), bool)
    for c in np.unique(lab):
        k = lab == c; P = g.V[g.T[k]].reshape(-1, 3)
        if np.ptp(P, 0).max() < size: keep[k] = False
    return g.sub(keep & (g.slot != BTN)) if g.meta.get('outfit', True) else g.sub(keep)


def single(g):
    """Drop the inner faces of solidified pieces: they share UVs with the outer ones."""
    if np.ptp(g.UV) == 0: return g
    c = np.round(g.UV.mean(1) * 20000).astype(np.int64)
    _, first = np.unique(c, axis=0, return_index=True)
    k = np.zeros(len(g.T), bool); k[first] = True
    return g.sub(k)


# ------------------------------------------------------------------ heads
@functools.lru_cache(None)
def head_mesh():
    H = gnm.head(); k = H.faces(H.g('skin'))
    uv = gnm.head_uv(); T = H.T[k]
    ext = H.g('skin_exterior')[T].all(1) & (H.V[T][..., 1].min(1) > 0.10)
    T, uv = T[ext], uv[ext]
    src, ruv, TT = split_uv(T, uv)
    L = topo.lods(H.V, src, ruv, TT, [700], imp=[(np.array([0, 0.27, 0.12]), 0.06, 1.6)], uvw=0.2)[0]
    return src[L], ruv[L]


@functools.lru_cache(None)
def head_fields(n=TILE):
    H = gnm.head(); k = H.faces(H.g('skin')); src, uv, T = split_uv(H.T[k], gnm.head_uv())
    m = UVMap(uv, T, n); P = m.bake(H.V[src])
    sock = m.bake(H.g('eye_sockets').astype(float)[src]); ext = m.bake(H.g('skin_exterior').astype(float)[src])
    return P, sock, ext


def face_tile(name):
    import portrait
    a = load_img(f'{OUT}/face/{name}.webp', size=TILE).astype(float); ao = load_img(f'{OUT}/face/{name}_m.webp', size=TILE)[..., 0].astype(float)
    tone = hexc(portrait.CAST[name]['tone'])
    a = a * (0.7 + 0.3 * ao[..., None])
    P, sock, ext = head_fields()
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    # eyes painted in, since the sockets are holes
    e = np.exp(-(((x - 0.031) / 0.012) ** 4 + ((y - 0.301) / 0.004) ** 4)) * (z > 0.08)
    iris = np.exp(-(((x - 0.031) / 0.0065) ** 2 + ((y - 0.302) / 0.0065) ** 2))
    eyec = lerp(np.array([0.50, 0.46, 0.44]), np.array([0.16, 0.12, 0.10]), np.clip(iris * 1.8, 0, 1)[..., None]) * (tone / 0.72)
    a = lerp(a, eyec, np.clip(np.maximum(e, sock * (z > 0.08)), 0, 1)[..., None])
    # normalise to a neutral tone so that each person can be tinted
    a = a / tone * 0.72; l = a.mean(-1, keepdims=True)
    return np.clip(l + (a - l) * 0.8, 0, 1)


def hair_shell(kind, rows=8, cols=20):
    """A solid mass of hair over the skull, in template head space."""
    R = scalp.dome(); b = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    fem = kind in ('bob', 'bun', 'roll', 'f')
    def edge(bb):
        a = np.linspace(0.3, 2.4, 200); d = scalp.from_sph(a, np.full(200, bb)); P = scalp.C0 + d * scalp.grid_lookup(R, a, np.full(200, bb))[:, None]
        h = skin.hairline(P, 0.0, 0.006 if fem else 0.0); i = np.argmax(h < 0); return a[i]
    amax = ndimage.gaussian_filter1d(np.array([edge(x) for x in b]), 0.8, mode='wrap')
    P = []
    for t in np.linspace(0.04, 1, rows):
        a = amax * t; d = scalp.from_sph(a, b); r = scalp.grid_lookup(R, a, b); q = scalp.C0 + d * r[:, None]
        topk = ss(0.30, 0.38, q[:, 1]); fr = ss(0.02, 0.12, q[:, 2])
        if fem: th = 0.014 + 0.012 * topk + (0.012 * fr * topk if kind == 'roll' else 0.004 * fr) + 0.008 * (1 - topk)
        else: th = 0.003 + 0.010 * topk + 0.006 * fr * topk
        th = th * ss(1.0, 0.8, t) + 0.0015
        P.append(scalp.C0 + d * (r + th)[:, None])
    P = np.array(P)
    uv = np.stack(np.meshgrid(np.linspace(0, 1, cols, endpoint=False), np.linspace(0, 1, rows)), -1)
    g = orient(grid(P, True, uv, wrap_u=1.0), scalp.C0)
    parts = [g]
    if kind == 'bob':
        # falls to the jaw and turns under
        A = np.linspace(1.15, 2 * np.pi - 1.15, 16); rows_ = []
        r0 = head_r(A, np.full(16, 0.31))
        for t in np.linspace(0, 1, 7):
            y = lerp(0.33, 0.205 + 0.01 * np.cos(A), t)
            r = np.maximum(r0, 0.088) + 0.012 + 0.016 * np.sin(np.pi * min(1, t * 0.8)) - 0.02 * ss(0.75, 1, t) - 0.012 * ss(0.15, 0, t)
            r = r * (1 - 0.12 * ss(0.5, 0.0, np.minimum(A - A[0], A[-1] - A)))
            rows_.append(np.stack([np.sin(A) * r, y, HC[2] - 0.005 + np.cos(A) * r], 1))
        Q = np.array(rows_); uv2 = np.stack(np.meshgrid(np.linspace(0, 1, 16), np.linspace(0, 1, 7)), -1)
        parts.append(orient(grid(Q, False, uv2), HC))
    if kind == 'bun':
        e = ellipsoid(np.array([0, 0.285, -0.085]), np.array([0.04, 0.04, 0.035]), 10, 6); e.UV = e.UV / e.UV.max(); parts.append(e)
    if kind == 'roll':
        A = np.linspace(1.6, 2 * np.pi - 1.6, 10); r0 = head_r(A, np.full(10, 0.26)) + 0.012
        e = tube(np.stack([np.sin(A) * r0, np.full(10, 0.25), HC[2] + np.cos(A) * r0], 1), 0.02 * (0.5 + 0.5 * np.sin(np.linspace(0.2, 2.9, 10))), 6); e.UV = e.UV / e.UV.max(); parts.append(e)
    return merge(parts)


def f_hat():
    g, _ = hats.brimmed('x', 0.08, 0.05, 0.01, 0.02, 0.006, 0.05, 0.9, gap=0.02, rim=(0.355, 0.345, 0.335), bandh=0.025, cols=28, tilt=0.18)
    return g


def headscarf():
    """A scarf tied under the chin."""
    R = scalp.dome(); cols = 20; b = np.linspace(0, 2 * np.pi, cols, endpoint=False); P = []
    w = np.abs((b + np.pi) % (2 * np.pi) - np.pi)
    amax = np.interp(w, [0, 0.5, 0.9, 1.3, 1.8, 3.2], [0.95, 1.0, 1.35, 2.1, 2.2, 2.2])
    for t in np.linspace(0.04, 1, 9):
        a = amax * t; d = scalp.from_sph(a, b); r = scalp.grid_lookup(R, a, b)
        P.append(scalp.C0 + d * (r + 0.016 + 0.012 * ss(1.2, 2.0, a) * ss(0.9, 1.6, w))[:, None])
    uv = np.stack(np.meshgrid(np.linspace(0, 1, cols, endpoint=False), np.linspace(0, 1, 9)), -1)
    g = orient(grid(np.array(P), True, uv, wrap_u=1.0), scalp.C0)
    k = ellipsoid(np.array([0, 0.172, 0.085]), np.array([0.022, 0.018, 0.018]), 8, 5); k.UV = k.UV / k.UV.max()
    sides = []
    for sg in (1, -1):
        path = spline([[sg * 0.075, 0.27, 0.05], [sg * 0.068, 0.215, 0.06], [sg * 0.03, 0.18, 0.085], [0, 0.172, 0.085]], 8)
        e = tube(path, 0.012, 5, flat=0.5); e.UV = e.UV / e.UV.max(); sides.append(e)
    return merge([g, k] + sides)


def beret():
    g = dome_shell(rimline(0.352, 0.335, 0.32), 0.014, 0.02, 8, 24, thick=0, extra=lambda th, t: 0.03 * np.sin(np.pi * t) * (0.6 + 0.4 * np.sin(th)))
    g.V = (g.V - HC) @ rot([0, 0, 1], -0.15).T + HC; return g


@functools.lru_cache(None)
def headwear(name):
    if name == 'fhat': g = f_hat()
    elif name == 'scarf': g = headscarf()
    elif name == 'beret': g = beret()
    elif name == 'tin': g = item('tinhat')['g'].copy()
    else: g = item(name)['g'].copy()
    g.meta['outfit'] = False
    if name in ('tin', 'helmet'): g = g.sub(g.slot == 0)
    g = drop_small(single(g), 0.03)
    reg = np.where(g.slot == 0, HAT, BAND)
    if name in ('peaked', 'crusher'): reg = np.where(g.slot == 2, SHOE, reg)
    return g, reg


# ------------------------------------------------------------------ people
def hand(F, s, sg):
    """A relaxed hand with the fingers together."""
    J = F.bd['JT']; w = J['hand' + s]; k = J['middle1' + s]; tip = J['middle3' + s] + [sg * 0.02, 0, 0]
    L = abs(tip[0] - w[0]); path = []
    for t in np.linspace(-0.1, 1, 7):
        c = max(t - 0.45, 0) / 0.55
        path.append(w + [sg * L * (t - 0.12 * c * c), -0.004 - 0.045 * c * c, 0.0])
    r = np.array([0.026, 0.03, 0.04, 0.043, 0.041, 0.036, 0.022])
    g = tube(path, r, 8, flat=0.42, up=[0, 1, 0.])
    t0, t1 = J['thumb1' + s], J['thumb3' + s] + [sg * 0.015, -0.01, 0.005]
    th = tube([t0, lerp(t0, t1, 0.5), t1], [0.016, 0.012, 0.008], 6)
    return merge([g, th])


def carried(F, kind):
    J = F.bd['JT']; p = J['handR'] + [-0.09, -0.02, 0]
    if kind == 'case': return rbox(p + [-0.17, 0, 0], [0.28, 0.10, 0.40], 0.015, 1), 'handR'
    if kind == 'suitcase': return rbox(p + [-0.22, 0, 0], [0.38, 0.16, 0.56], 0.02, 1), 'handR'
    if kind == 'handbag': return merge([rbox(p + [-0.16, 0, 0], [0.18, 0.08, 0.26], 0.02, 1), tube([p + [-0.07, 0, -0.06], p, p + [-0.07, 0, 0.06]], 0.008, 4)]), 'handR'
    if kind == 'basket':
        q = J['handL'] + [0.09, -0.02, 0]
        return merge([tube([q + [0.08, 0, 0], q + [0.32, 0, 0]], [0.17, 0.13], 10, flat=0.7, up=[0, 1, 0.]), tube([q + [0.08, 0, -0.12], q, q + [0.08, 0, 0.12]], 0.01, 4)]), 'handL'
    if kind == 'umbrella': return tube([p + [0.06, 0, 0.02], p + [-0.15, 0, 0.04], p + [-0.7, 0, 0.1]], [0.014, 0.032, 0.008], 6), 'handR'
    if kind == 'bucket': return merge([tube([p + [-0.12, 0, 0], p + [-0.40, 0, 0]], [0.14, 0.11], 10), tube([p + [-0.12, 0, -0.13], p, p + [-0.12, 0, 0.13]], 0.006, 4)]), 'handR'
    if kind == 'pack':
        c = J['upperChest'] + [0, -0.02, -0.22]; return rbox(c, [0.32, 0.40, 0.16], 0.04, 1), 'upperChest'
    if kind == 'satchel':
        c = J['hips'] + [0.24, 0.0, 0.0]; a = J['upperArmR'] + [0.07, 0.07, 0]
        st = tube(spline([c + [0, 0.08, 0.05], J['upperChest'] + [0, 0.0, 0.17], a, J['upperChest'] + [0, 0.0, -0.16], c + [0, 0.08, -0.05]], 14), 0.012, 4)
        return merge([rbox(c, [0.08, 0.2, 0.26], 0.02, 1), st]), 'hips'
    raise KeyError(kind)


def person(spec, tiles):
    r = item(spec['wear']); F = form(r['body']); g = r['g'].copy(); fem = r['body'].startswith('f')
    off, s = export.head_frame(F.bd)
    toB = lambda V: np.asarray(V) * s + off
    M = Mesh()
    # hanging skirts follow the legs
    if 'cw' in g.va and g.va['cw'].max() > 0:
        k = g.va['cw'] > 0; tmp = G(g.V[k], np.zeros((0, 3), int)); tmp.va['gv'] = g.va['cv'][k]
        leg_skin(F, tmp, 0.85, g.W[k].astype(float), 0.2)
        W = g.W.astype(float).copy(); c = g.va['cw'][k][:, None]; W[k] = W[k] * (1 - c) + tmp.W * c; g.W = W
    full = g
    g = drop_small(single(g))
    reg = g.slot.copy()
    for a, b in spec.get('remap', {}).items(): reg[g.slot == a] = b
    Wc = canon_w(g.W.astype(float)); Vt = shape.to_t(F.bd, g.V, Wc)
    M.add(Vt, g.T, reduce_w(g.W), reg, g.UV, tiles[spec['wear']], np.clip(smooth(g.va['ao'], g.A, 6) * 1.3, 0.6, 1), budget=spec.get('tris', 1400))

    # shoes
    sh = item(spec.get('shoes', 'f_shoes' if fem else 'oxfords')); sg_ = sh['g'].copy(); sg_.meta['outfit'] = False
    if sh['body'] != r['body']:
        A = form(sh['body']); d, i = cKDTree(A.mV).query(sg_.V, k=6); w = 1 / (d + 0.01); w /= w.sum(1, keepdims=True)
        sg_.V = sg_.V + ((F.mV - A.mV)[i] * w[..., None]).sum(1)
    M.add(shape.to_t(F.bd, sg_.V, canon_w(sg_.W.astype(float))), sg_.T, reduce_w(sg_.W), np.where(sg_.slot == 0, SHOE, TRIM if fem else SHOE), budget=180)

    # bare forearms
    if spec.get('arms'):
        C = F.C; k = ((C['arm'] > 0.3) & (C['ta'] > spec['arms'] - 0.15))[F.mT].all(1)
        u, T = submesh(F.mT[k]); W = F.mW[u]
        M.add(shape.to_t(F.bd, F.mV[u], W), T, reduce_w(W), SKIN, budget=160)
    for sd, sgn in (('L', 1), ('R', -1)):
        h = hand(F, sd, sgn); M.add(h.V, h.T, rigid(len(h.V), 'hand' + sd), SKIN, lods=(1.0, 0.3))

    # head
    H = gnm.head(); b = F.b
    face = spec.get('face', 'jessica' if fem else 'guard')
    hd = export.make_head(face)
    bl = export.neck_blend()[:, None]
    HV = lerp(F.V[b.hm], toB(lerp(H.V, hd['V'], 0.7)), bl)
    T, uv = head_mesh()
    HN = vnormals(HV, H.T[H.faces(H.g('skin_exterior'))])
    cov = coverage(HV[np.unique(T)], HN[np.unique(T)], full.V, full.T, 0.08)
    hid = np.zeros(len(HV), bool); hid[np.unique(T)] = (cov > 0.7) & (H.V[np.unique(T), 1] < 0.2)
    keep = ~hid[T].all(1)
    M.add(HV, T[keep], reduce_w(b.W[b.hm]), FACE, uv[keep], tiles['face:' + face], N=HN, lods=(1.0, 0.3))
    # close the eye sockets
    for j in (2, 3):
        c = lerp(H.J[j], hd['J'][j], 0.7)
        e = ellipsoid(toB(c), np.full(3, 0.0145 * s), 6, 4); M.add(e.V, e.T, rigid(len(e.V), 'head'), EYE, lods=(1.0, 0.5))

    opts = []
    def on_head(g, reg, opt, budget, tile=-1):
        V = toB(g.V); M.add(V, g.T, rigid(len(V), 'head'), reg, g.UV if tile >= 0 else None, tile, opt=opt, budget=budget)
    hair = spec.get('hair', 'short')
    on_head(hair_shell(hair), HAIR, 0, 260, tiles['hair'])
    for i, (kind, name) in enumerate(spec.get('opts', [])):
        opts.append(name)
        if kind == 'hat':
            hg, hr = headwear(name); on_head(hg, hr, i + 1, 260)
        elif kind == 'hair': on_head(hair_shell(name), HAIR, i + 1, 260, tiles['hair'])
        else:
            c, bone = carried(F, name); M.add(c.V, c.T, rigid(len(c.V), bone), BAG, opt=i + 1)
    return M.flat(), opts, r['body']


VARIANTS = {
    'suit': dict(wear='tweed', face='agent', opts=[('hat', 'fedora'), ('hat', 'homburg'), ('bag', 'case'), ('bag', 'umbrella')]),
    'suit2': dict(wear='suit', face='guard', opts=[('hat', 'fedora'), ('hat', 'flatcap'), ('bag', 'case'), ('bag', 'suitcase')]),
    'heavy': dict(wear='c_heavy', face='warden', opts=[('hat', 'homburg'), ('hat', 'fedora'), ('bag', 'case')]),
    'coat': dict(wear='overcoat', face='gustav', opts=[('hat', 'fedora'), ('hat', 'homburg'), ('bag', 'umbrella'), ('bag', 'case')]),
    'trench': dict(wear='trench', face='watcher', opts=[('hat', 'fedora'), ('hat', 'flatcap'), ('bag', 'suitcase'), ('bag', 'umbrella')]),
    'knit': dict(wear='cardigan', face='warden', shoes='boots', opts=[('hat', 'flatcap'), ('hat', 'beret'), ('bag', 'suitcase'), ('bag', 'satchel')]),
    'vest': dict(wear='c_vest', face='pirate', opts=[('hat', 'flatcap'), ('hat', 'fedora'), ('bag', 'case')]),
    'summer': dict(wear='c_summer', face='agent', arms=0.75, opts=[('hat', 'fedora'), ('hat', 'beret'), ('bag', 'satchel')]),
    'soldier': dict(wear='c_battle', face='guard', shoes='boots', opts=[('hat', 'sidecap'), ('hat', 'beret'), ('bag', 'pack'), ('bag', 'satchel')]),
    'officer': dict(wear='us_dress', face='pirate', opts=[('hat', 'peaked'), ('hat', 'sidecap'), ('bag', 'case')]),
    'greatcoat': dict(wear='greatcoat', face='watcher', shoes='tallboots', opts=[('hat', 'sidecap'), ('hat', 'peaked'), ('bag', 'pack')]),
    'work': dict(wear='c_work', face='pirate', shoes='boots', arms=1.25, opts=[('hat', 'flatcap'), ('hat', 'tin'), ('bag', 'bucket'), ('bag', 'satchel')]),
    'overalls': dict(wear='c_overalls', face='warden', shoes='boots', opts=[('hat', 'flatcap'), ('hat', 'beret'), ('bag', 'bucket'), ('bag', 'satchel')]),
    'fsuit': dict(wear='c_fsuit', hair='f', opts=[('hat', 'fhat'), ('hair', 'bob'), ('hair', 'bun'), ('bag', 'handbag')]),
    'fcoat': dict(wear='c_fcoat', hair='f', opts=[('hat', 'fhat'), ('hat', 'scarf'), ('hair', 'roll'), ('bag', 'handbag'), ('bag', 'basket')]),
    'dress': dict(wear='c_dress', hair='short', arms=0.6, opts=[('hat', 'fhat'), ('hair', 'bob'), ('hair', 'roll'), ('bag', 'handbag')]),
    'dress2': dict(wear='c_dress2', hair='f', opts=[('hat', 'scarf'), ('hair', 'bun'), ('hair', 'bob'), ('bag', 'basket'), ('bag', 'bucket')]),
    'blouse': dict(wear='c_blouse', hair='short', arms=1.5, opts=[('hat', 'scarf'), ('hair', 'roll'), ('hair', 'bun'), ('bag', 'basket'), ('bag', 'handbag')]),
    'ats': dict(wear='ats', hair='f', opts=[('hat', 'peaked'), ('hair', 'bun'), ('bag', 'satchel')]),
}


def garment_tile(name):
    r = item(name); p = r['map'] if os.path.isabs(r['map']) else f"{OUT}/{r['map']}"
    im = load_img(p).astype(float); w = im.shape[1]
    sh = im[:w, :, 2] * 1.6; mask = im[w:, :, 0] if im.shape[0] > w else np.zeros_like(sh)
    # relief folded into the shading, lit from above
    nx, ny = im[:w, :, 0] * 2 - 1, im[:w, :, 1] * 2 - 1
    sh = sh * np.clip(1 + 0.9 * ny + 0.4 * nx, 0.6, 1.4)
    import cv2
    rs = lambda a: cv2.resize(a.astype(np.float32), (TILE, TILE), interpolation=cv2.INTER_AREA)
    return np.stack([rs(sh) / 1.6, rs(mask), np.zeros((TILE, TILE))], -1)


def hair_tile():
    rng = np.random.default_rng(3)
    n = ndimage.gaussian_filter(rng.random((TILE, TILE)), (14, 0.8), mode='wrap'); n = (n - n.mean()) / n.std()
    m = ndimage.gaussian_filter(rng.random((TILE, TILE)), (20, 6), mode='wrap'); m = (m - m.mean()) / m.std()
    return np.stack([(1 + 0.12 * n + 0.12 * m) / 1.6, np.zeros((TILE, TILE)), np.zeros((TILE, TILE))], -1)


def _own(n): item(n); return n
def _one(a): return person(*a)


def main(preview=None):
    from multiprocessing import Pool
    for b in ('m_avg', 'm_slight', 'm_heavy', 'f_avg'): form(b)
    head_mesh(); scalp.dome()
    with Pool(4) as pool: pool.map(_own, list(OWN))
    A = Atlas(); A.add('plain', np.tile([1 / 1.6, 0, 0], (TILE, TILE, 1))); A.add('hair', hair_tile())
    for v in VARIANTS.values():
        f = v.get('face', 'jessica' if item(v['wear'])['body'].startswith('f') else 'guard')
        if 'face:' + f not in A.idx: A.add('face:' + f, face_tile(f))
        if v['wear'] not in A.idx: A.add(v['wear'], garment_tile(v['wear']))
    rows = -(-len(A.tiles) // COLS)
    img = np.zeros((rows * TILE, COLS * TILE, 3))
    for i, t in enumerate(A.tiles): img[i // COLS * TILE:(i // COLS + 1) * TILE, i % COLS * TILE:(i % COLS + 1) * TILE] = t
    save_img(img, 'crowd.webp', 85)
    with Pool(4) as pool: res = pool.map(_one, [(v, A.idx) for v in VARIANTS.values()])
    pk = Pack(bones=[kit_name(n) for n in CB], variants={})
    prev = []
    for (name, v), (m, opts, body) in zip(VARIANTS.items(), res):
        t = np.maximum(m['tile'], 0); uv = np.where(m['tile'][:, None] < 0, 0.5, np.clip(m['uv'], 0.004, 0.996))
        U = (t % COLS + uv[:, 0]) / COLS; Vv = (t // COLS + 1 - uv[:, 1]) / rows
        W = m['W']; o = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, o, 1); w = w[:, 0] / np.maximum(w.sum(1), 1e-6)
        N = norm(m['N'])
        pk.meta['variants'][name] = dict(body=body, opts=opts, kinds=[k for k, _ in v.get('opts', [])],
            pos=pk.add(np.round(m['V'] * 8000), 'i2', 3),
            nrm=pk.mesh(np.concatenate([np.round(N * 127), np.round(np.clip(m['ao'], 0, 1) * 127)[:, None]], 1), 'i1', 4),
            skin=pk.mesh(np.stack([o[:, 0], o[:, 1], np.round(w * 255), m['reg'] + 16 * m['opt']], 1), 'u1', 4),
            uv=pk.mesh(np.round(np.stack([U, Vv], 1) * 65535), 'u2', 2),
            lods=[pk.mesh(l, 'u2', 1, True) for l in m['L']])
        print(name, [len(l) for l in m['L']])
        if preview: prev.append((name, m, np.stack([U, 1 - Vv], 1)))
    pk.save('crowd.bin')
    if preview:
        pal = np.array([[.4, .36, .3], [.3, .3, .32], [.85, .83, .78], [.5, .15, .12], [.2, .2, .2], [.3, .2, .1], [.6, .5, .42], [.5, .2, .2],
                        [.75, .58, .5], [1, 1, 1], [.25, .17, .1], [.12, .1, .09], [.3, .3, .3], [.1, .1, .1], [.4, .25, .15], [.2, .15, .12]])
        ims = []
        for i, (name, m, uv) in enumerate(prev):
            c = sample(img, uv); face = m['reg'] == FACE
            C = np.where(face[:, None], c * [1.05, 0.8, 0.7], pal[m['reg']] * (c[:, :1] * 1.6) * (1 + c[:, 1:2] * 0.6)) * (0.5 + 0.5 * m['ao'][:, None])
            for l, o in ((0, 1 + i % 2), (0, 0), (1, 3)):
                T = m['L'][l]; T = T[((m['opt'][T[:, 0]] == 0) | (m['opt'][T[:, 0]] == o) | (m['opt'][T[:, 0]] == o + 2))]
                ims.append(render(dict(V=m['V'], T=T, N=m['N'], C=np.clip(C, 0, 1)), 0.4, 0.05, [0, 0.92, 0], 1.95, 300, 300))
        save_img(sheet(ims, 9, [p[0] if j == 0 else '' for p in prev for j in range(3)]), preview)


if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else None)
