"""Face shapes for speech and expression, from the CC0 faceunits targets.

  python faces.py [OUT_DIR]

Writes faces.slk: for each body and each part that moves with the face, a
sparse list of offsets per shape, plus teeth so an open mouth is not hollow.
It also holds the axes along which one person's face differs from another's;
core/looks.js gives each person a weight on every axis.
"""
import os, sys
import numpy as np
from scipy.spatial import cKDTree
from pack import Pack
from mh import SYS, read_proxy, target
from body import NB, smooth
from kit import sstep, vnormals, norm, grid
from head import Head, body, lashes, proxy_tris, islands

OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/stormlight/assets'
CH = os.environ.get('SL_CHARS', '/tmp/chars')
pair = lambda n, w=1.0: {n + 'Left': w, n + 'Right': w}
SHAPES = {
    'open': {'jawOpen': 0.7, **pair('mouthUpperUp', 0.25)},
    'round': {'mouthFunnel': 0.8, 'mouthPucker': 0.4},
    'wide': {**pair('mouthStretch', 0.6), **pair('mouthSmile', 0.25)},
    'blink': pair('eyeBlink'),
    'smile': {**pair('mouthSmile'), **pair('cheekSquint', 0.5)},
    'frown': {**pair('browDown'), **pair('noseSneer', 0.3), **pair('eyeSquint', 0.4)},
    'sorrow': {'browInnerUp': 1.0, **pair('mouthFrown', 0.8)},
    'raise': {**pair('browOuterUp'), 'browInnerUp': 0.6, **pair('eyeWide', 0.8)},
}
UNIT = 2000.0  # int8 offsets in half millimetres
PUNIT = 4000.0


def ax(name, w=1.0):
    """Both ends of a MakeHuman slider, so that negative weights mirror positive ones."""
    a, b = (name.replace('+-', 'incr'), name.replace('+-', 'decr')) if '+-' in name else name.split('|')
    return {a: w / 2, b: -w / 2}


def axes(key):
    sex = 'male' if key == 'm' else 'female'; age = 'child' if key == 'c' else 'young'
    race = lambda r: f'macrodetails/{r}-{sex}-{age}'
    return [  # order matters: see FACE_AXES in core/looks.js
        {**ax('chin/chin-width-+-'), **ax('chin/chin-bones-+-', 0.8), 'head/head-square': 0.4},                       # jaw
        {**ax('chin/chin-prominent-+-'), **ax('chin/chin-height-+-', 0.6)},                                           # chin
        {**ax('nose/nose-scale-vert-+-', 0.8), **ax('nose/nose-scale-depth-+-'), **ax('nose/nose-hump-+-', 0.8)},     # nose
        {**ax('nose/nose-scale-horiz-+-'), **ax('nose/nose-nostrils-width-+-', 0.6)},                                 # nostrils
        {**ax('cheek/*-cheek-volume-+-'), **ax('head/head-fat-+-', 0.7)},                                             # cheeks
        {**ax('cheek/*-cheek-bones-+-'), **ax('cheek/*-cheek-inner-+-', -0.6)},                                       # cheekbones
        {**ax('mouth/mouth-scale-horiz-+-', 0.8), **ax('mouth/mouth-upperlip-volume-+-'), **ax('mouth/mouth-lowerlip-volume-+-')},  # lips
        {**ax('eyebrows/eyebrows-trans-forward|eyebrows/eyebrows-trans-backward'), **ax('eyebrows/eyebrows-trans-down|eyebrows/eyebrows-trans-up', 0.7)},  # brow
        {**ax('eyes/*-eye-height2-+-', 0.6), **ax('eyes/*-eye-height1-+-', 0.4), **ax('eyes/*-eye-height3-+-', 0.4), **ax('eyes/*-eye-scale-+-', 0.3)},  # eyes
        {race('caucasian'): 0.6, race('asian'): -0.6},                                                               # west
        {race('african'): 0.6, race('asian'): -0.3, race('caucasian'): -0.3},                                         # south
        {**ax('head/head-age-+-'), **ax('eyes/*-eye-bag-+-', 0.6), f'macrodetails/caucasian-{sex}-old': 0.25 if key != 'c' else 0, race('caucasian'): -0.25 if key != 'c' else 0},  # age
    ]


def delta(spec, n):
    d = np.zeros((n, 3))
    for name, w in spec.items():
        if not w: continue
        for t in ([name.replace('*', 'l'), name.replace('*', 'r')] if '*' in name else [name]):
            i, x = target(t); d[i] += x * w
    return d


def people(h):
    """Per-axis offsets of the base mesh in metres, kept to the face so hair and hats still fit."""
    B = h.B; v = h.v; u = h.u
    keep = sstep(h.c[2] - 0.01 * u, h.c[2] + 0.05 * u, v[:, 2]) * sstep(h.eye[1] + 0.075 * u, h.eye[1] + 0.03 * u, v[:, 1]) * sstep(h.chin - 0.05 * u, h.chin - 0.005 * u, v[:, 1])
    keep = smooth(keep, B.adj, 4)
    out, shift = [], []
    el = B.b.groups['joint-l-eye']
    ring = (keep > 0.05) & (keep < 0.4)
    for spec in axes(h.key):
        d = delta(spec, len(B.b.v)) * h.k
        # whole-body targets also shift the head; drop that drift
        if any(n.startswith('macrodetails') for n in spec): d = d - d[:NB][ring].mean(0)
        d[:NB] *= keep[:, None]
        m = np.linalg.norm(d[:NB], axis=1).max()
        if m > 0.008 * u: d *= 0.008 * u / m
        s = d[el].mean(0) * 0.8; shift.append(s); out.append(d)
    return np.array(out), np.array(shift)


def teeth(h):
    """Two arches of teeth, each tooth a rounded block, with a dark gum behind them.
    Built over the MakeHuman teeth so they sit right and follow the jaw."""
    pr = read_proxy(f'{SYS}/teeth/teeth_base/teeth_base.mhclo'); pv = h.fit(pr); lab = islands(proxy_tris(pr)[..., 0], len(pv))
    G = h.B.b.groups; up_i, lo_i = G['helper-upper-teeth'], G['helper-lower-teeth']
    ids = [np.where(lab == l)[0] for l in np.unique(lab)]; ids = [i for i in ids if len(i) < 300]
    cen = np.array([pv[i].mean(0) for i in ids]); front = cen[:, 2].max(); mid = np.array([0, 0, front - 0.03 * h.u])
    ang = np.arctan2(cen[:, 0], cen[:, 2] - mid[2]); upper = np.array([np.isin(pr['refs'][i], up_i).mean() > 0.5 for i in ids])
    V, T, C, U = [], [], [], []; o = 0
    def add(m, col, up):
        nonlocal o
        V.append(m.v); T.append(m.t + o); C.append(col); U.append(np.full(len(m.v), up)); o += len(m.v)
    ivory, gum = np.array([0.86, 0.81, 0.72]), np.array([0.3, 0.11, 0.1])
    for up in (True, False):
        order = [i for i in np.argsort(ang) if upper[i] == up]; ring = []
        nudge = np.array([0, -0.002, 0.003] if up else [0, -0.0015, -0.001]) * h.u
        for i in order:
            q = pv[ids[i]]; c = cen[i]; out = norm((c - mid) * [1, 0, 1]); side = np.cross([0, 1., 0], out)
            w, d = np.ptp((q - c) @ side) / 2, np.ptp((q - c) @ out) / 2; tip = q[:, 1].min() if up else q[:, 1].max(); root = q[:, 1].max() if up else q[:, 1].min()
            depth = np.clip((front - c[2]) / (0.035 * h.u), 0, 1); lit = (1 - 0.85 * depth) * (0.9 if up else 0.6)
            ring.append((c, out, d, tip, root, lit))
            if depth > 0.85: continue
            P, col = [], []
            for f, k in ((0.0, 0.75), (0.12, 1.0), (0.55, 1.02), (0.85, 0.85)):
                a = np.linspace(-2.2, 2.2, 7)
                y = tip + (root - tip) * f
                P.append(c * [1, 0, 1] + [0, y, 0] + (np.sin(a)[:, None] * side * w + np.cos(a)[:, None] * out * d) * k)
                edge = 0.9 + 0.1 * np.cos(a).clip(0)
                col.append((ivory * (1 - 0.5 * sstep(0.6, 0.9, f)) + gum * 0.5 * sstep(0.6, 0.9, f)) * (edge * lit * (1.0 - 0.2 * f))[:, None])
            add(grid(np.array(P) + nudge).outward(c + nudge), np.concatenate(col), up)
        P, col = [], []
        for f, k in ((0.55, 0.9), (1.0, 1.1), (1.5, 0.6), (1.2, -2.5), (0.6, -1.5)):
            P.append([c * [1, 0, 1] + [0, tip + (root - tip) * f, 0] + out * d * k for c, out, d, tip, root, _ in ring])
            col.append([gum * l * 0.8 for *_, l in ring])
        add(grid(np.array(P) + nudge), np.concatenate([np.array(x) for x in col]), up)
    # the tongue and the dark of the throat
    tg = h.all[G['helper-tongue']]; tc = tg.mean(0); ext = np.ptp(tg, 0) / 2
    a = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    P = np.array([[tc + ext * [np.cos(t) * r * 0.85, 0.7 * np.sin(t) * r - 0.9, z - 0.15] for t in a] for z, r in ((0.95, 0.05), (0.8, 0.6), (0.4, 0.95), (-0.3, 1.0), (-1.0, 0.9))])
    m = grid(P, True); add(m, np.repeat(np.array([[0.3, 0.12, 0.11], [0.28, 0.11, 0.1], [0.18, 0.07, 0.07], [0.08, 0.03, 0.03], [0.03, 0.01, 0.01]]), 10, 0), False)
    V, T, C, U = np.concatenate(V), np.concatenate(T), np.concatenate(C), np.concatenate(U)
    # each arch moves as one piece
    def via(X):
        out = np.zeros((len(X), len(V), 3))
        for up, g in ((True, up_i), (False, lo_i)):
            near = cKDTree(h.all[g]); _, j = near.query(V[U == up], 4); out[:, U == up] = X[:, g[j]].mean(2)
        return out
    return V, T, C, via


def main():
    B = body(); meta = {}; who = {}; pk = Pack(kind='faces', shapes=list(SHAPES), unit=UNIT, punit=PUNIT, bodies=meta, people=who)
    D = np.array([delta(spec, len(B.b.v)) for spec in SHAPES.values()])
    for key in 'mfc':
        h = Head(key); k = h.k; H = h.H
        z = np.load(f'{CH}/{key}.parts.npz'); M = meta[key] = {}; W = who[key] = {}
        A, shift = people(h)
        def store(name, d):
            keep = np.where(np.abs(d).max((0, 2)) > 0.0004)[0]
            if not len(keep): return
            M[name] = len(keep); pk.add(f'{key}.{name}.i', keep, 'u2'); pk.add(f'{key}.{name}.d', np.clip(np.round(d[:, keep] * k * UNIT), -127, 127), 'i1')
        def store_p(name, d, n=None):
            keep = np.where(np.abs(d).max((0, 2)) > 0.0003)[0]
            if not len(keep): return
            W[name] = len(A); pk.add(f'{key}.{name}.pi', keep, 'u2'); pk.add(f'{key}.{name}.pd', np.clip(np.round(d[:, keep] * PUNIT), -127, 127), 'i1')
            if n is not None: pk.add(f'{key}.{name}.pn', np.clip(np.round(n[:, keep] * 127), -127, 127), 'i1')
        v = z['head|v']; i, dist = h.src_of(v); eye = z['head|layer'] == 6; off = (dist > 0.002) | eye
        d = D[:, i].copy(); d[:, off] = 0; store('head', d)
        a = A[:, i].copy(); a[:, off] = 0
        a[:, eye] = shift[:, None] * np.stack([np.sign(v[eye, 0]), np.ones(eye.sum()), np.ones(eye.sum())], 1)[None]
        n0 = vnormals(h.v, h.T); dn = np.array([vnormals(h.v + x[:NB], h.T) - n0 for x in A])[:, i]; dn[:, off] = 0
        store_p('head', a, dn)
        _, pr = lashes(h, np.array([0, 0, 1, 1.])); src = z['lashes|src'].astype(int)
        via = lambda X: np.stack([(x[pr['refs']] * pr['w'][..., None]).sum(1) for x in X])[:, src]
        store('lashes', via(D)); store_p('lashes', via(A))
        # beards follow the skin beneath them
        near = cKDTree(h.v[h.face_i])
        for name in sorted({f.split('|')[0] for f in z.files} - {'head', 'lashes'}):
            dd, j = near.query(z[f'{name}|v'], 6); w = 1 / (dd + 0.004) ** 2; w /= w.sum(1, keepdims=True); j = h.face_i[j]
            fall = sstep(0.12, 0.03, dd[:, 0])[None, :, None]
            fol = lambda X: np.stack([(x[j] * w[..., None]).sum(1) for x in X]) * fall
            store(name, fol(D)); store_p(name, fol(A))
        # teeth
        pv, t, c, via_t = teeth(h)
        n = vnormals(pv, t)
        pk.add(f'{key}.teeth.pos', np.round(pv * 8000), 'i2'); pk.add(f'{key}.teeth.nrm', np.round(n * 127), 'i1'); pk.add(f'{key}.teeth.col', np.round(np.clip(c, 0, 1) * 255), 'u1'); pk.add(f'{key}.teeth.idx', t, 'u2')
        store('teeth', via_t(D)); store_p('teeth', via_t(A))
        print(key, M, np.abs(D * k).max((1, 2)).round(3), np.linalg.norm(A[:, :NB], axis=2).max(1).round(4))
    pk.save(f'{OUT}/faces.slk')


main()
