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
from head import Head, body, lashes, proxy_tris, islands, isle_rect, AW, AH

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
PUNIT = 6000.0


def ax(name, w=1.0):
    """Both ends of a MakeHuman slider, so that negative weights mirror positive ones."""
    a, b = (name.replace('+-', 'incr'), name.replace('+-', 'decr')) if '+-' in name else name.split('|')
    return {a: w / 2, b: -w / 2}


def mix(*ds):
    out = {}
    for d in ds:
        for k, v in d.items(): out[k] = out.get(k, 0) + v
    return out


def axes(key):
    """(targets, reach in metres) for each axis. Order matters: see FACE_AXES in core/looks.js."""
    sex = 'male' if key == 'm' else 'female'; age = 'child' if key == 'c' else 'young'
    race = lambda r: f'macrodetails/{r}-{sex}-{age}'
    old = 0.5 if key != 'c' else 0
    asym = lambda *n: {**{f'asym/asym-{x}-l': 1.0 for x in n}, **{f'asym/asym-{x}-r': -1.0 for x in n}}
    return [
        (mix(ax('chin/chin-width-+-'), ax('chin/chin-bones-+-', 0.9), {'head/head-square': 0.5, 'head/head-invertedtriangular': -0.3}), 0.013),  # jaw
        (mix(ax('chin/chin-prominent-+-'), ax('chin/chin-prognathism-+-', 0.4)), 0.010),                                                       # chin
        (mix(ax('nose/nose-scale-vert-+-', 0.7), ax('nose/nose-scale-depth-+-'), ax('nose/nose-hump-+-', 0.6)), 0.009),                        # nose
        (mix(ax('nose/nose-scale-horiz-+-'), ax('nose/nose-nostrils-width-+-', 0.6), ax('nose/nose-volume-+-', 0.6)), 0.006),                  # nostrils
        (mix(ax('cheek/*-cheek-volume-+-'), ax('head/head-fat-+-', 0.8)), 0.010),                                                              # cheeks
        (mix(ax('cheek/*-cheek-bones-+-'), ax('cheek/*-cheek-inner-+-', -0.4), {'head/head-diamond': 0.3}), 0.0055),                            # cheekbones
        (mix(ax('mouth/mouth-upperlip-volume-+-'), ax('mouth/mouth-lowerlip-volume-+-'), ax('mouth/mouth-upperlip-height-+-', 0.5), ax('mouth/mouth-lowerlip-height-+-', 0.5)), 0.005),  # lips
        (mix(ax('eyebrows/eyebrows-trans-forward|eyebrows/eyebrows-trans-backward'), ax('eyebrows/eyebrows-trans-down|eyebrows/eyebrows-trans-up', 0.7)), 0.008),  # brow
        (mix(ax('eyes/*-eye-height2-+-', 0.8), ax('eyes/*-eye-height1-+-', 0.6), ax('eyes/*-eye-height3-+-', 0.6), ax('eyes/*-eye-scale-+-', 0.3)), 0.0035),  # eyes
        ({race('caucasian'): 0.6, race('asian'): -0.6}, 0.010),                                                                                # west
        ({race('african'): 0.6, race('asian'): -0.3, race('caucasian'): -0.3}, 0.010),                                                         # south
        (mix(ax('head/head-age-+-'), ax('eyes/*-eye-bag-+-', 0.7), ax('mouth/mouth-laugh-lines-in|mouth/mouth-laugh-lines-out', 0.6),
             ax('neck/neck-double-+-', 0.3), {'mouth/mouth-angles-down': 0.3},
             {f'macrodetails/caucasian-{sex}-old': old / 2, f'macrodetails/asian-{sex}-old': old / 2, race('caucasian'): -old / 2, race('asian'): -old / 2}), 0.011),  # age
        (mix(ax('chin/chin-height-+-'), {'head/head-rectangular': 0.5, 'head/head-round': -0.4}, ax('nose/nose-trans-down|nose/nose-trans-up', 0.3),
             ax('mouth/mouth-trans-down|mouth/mouth-trans-up', 0.4)), 0.010),                                                                  # length
        (mix(ax('head/head-scale-horiz-+-'), ax('eyes/*-eye-trans-out|eyes/*-eye-trans-in', 0.25)), 0.008),                                    # width
        (mix(ax('nose/nose-hump-+-'), ax('nose/nose-curve-convex|nose/nose-curve-concave'), ax('nose/nose-point-down|nose/nose-point-up', 0.7)), 0.006),  # hook
        (mix(ax('mouth/mouth-scale-horiz-+-'), ax('mouth/mouth-scale-depth-+-', 0.3)), 0.006),                                                 # mouth
        (mix(ax('mouth/mouth-angles-down|mouth/mouth-angles-up', 0.8), ax('eyebrows/eyebrows-angle-down|eyebrows/eyebrows-angle-up', 0.6),
             {'browDownLeft': 0.15, 'browDownRight': 0.15, 'mouthPressLeft': 0.2, 'mouthPressRight': 0.2}), 0.004),                            # stern
        (mix(ax('eyes/*-eye-corner2-up|eyes/*-eye-corner2-down'), ax('eyes/*-eye-epicanthus-in|eyes/*-eye-epicanthus-out', 0.6),
             ax('eyes/*-eye-eyefold-down|eyes/*-eye-eyefold-up', 0.5)), 0.0035),                                                               # tilt
        (asym('nose-1', 'nose-3', 'mouth-1', 'brown-1', 'cheek-1', 'jaw-1'), 0.004),                                                           # skew
        (asym('nose-2', 'nose-4', 'mouth-2', 'brown-2', 'cheek-2', 'jaw-2', 'eye-3'), 0.004),                                                  # skew2
        (mix({'chin/chin-triangle': 0.6, 'head/head-invertedtriangular': 0.5, 'head/head-triangular': -0.5}, ax('chin/chin-width-+-', -0.3)), 0.008),  # taper
        (mix(ax('mouth/mouth-trans-forward|mouth/mouth-trans-backward', 0.6), ax('nose/nose-trans-forward|nose/nose-trans-backward', 0.5),
             ax('chin/chin-prognathism-+-', 0.5)), 0.008),                                                                                     # profile
        (mix(ax('cheek/*-cheek-bones-+-'), ax('cheek/*-cheek-inner-+-', -1.0), ax('forehead/forehead-temple-+-', -0.8), ax('chin/chin-bones-+-', 0.8),
             ax('nose/nose-width1-+-', 0.8), ax('nose/nose-greek-+-', 0.8), ax('mouth/mouth-upperlip-volume-+-', -0.6),
             ax('eyebrows/eyebrows-trans-forward|eyebrows/eyebrows-trans-backward', 0.8), {'head/head-diamond': 0.5, 'chin/chin-triangle': 0.4}), 0.011),  # singer
        (mix(ax('chin/chin-height-+-', 0.6), ax('cheek/*-cheek-volume-+-', -0.5 if key == 'f' else -0.3), ax('cheek/*-cheek-inner-+-', -0.4),
             ax('cheek/*-cheek-bones-+-', 0.5), ax('nose/nose-scale-vert-+-', 0.35), ax('nose/nose-scale-depth-+-', 0.3),
             ax('eyes/*-eye-scale-+-', -0.2), ax('eyes/*-eye-bag-+-', 0.3), ax('chin/chin-bones-+-', 0.4), ax('head/head-age-+-', 0.4),
             ax('mouth/mouth-laugh-lines-in|mouth/mouth-laugh-lines-out', 0.3), ax('forehead/forehead-temple-+-', -0.4)), 0.008),              # grown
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
    keep = sstep(h.c[2] - 0.03 * u, h.c[2] + 0.03 * u, v[:, 2]) * sstep(h.eye[1] + 0.07 * u, h.eye[1] + 0.025 * u, v[:, 1]) * sstep(h.chin - 0.06 * u, h.chin - 0.01 * u, v[:, 1])
    keep = smooth(keep, B.adj, 6)
    out, shift = [], []
    el, er = B.b.groups['joint-l-eye'], B.b.groups['joint-r-eye']
    ring = (keep > 0.05) & (keep < 0.4)
    for spec, reach in axes(h.key):
        d = delta(spec, len(B.b.v)) * h.k
        # whole-body targets also shift the head; drop that drift
        if any(n.startswith('macrodetails') for n in spec): d = d - d[:NB][ring].mean(0)
        d[:NB] *= keep[:, None]
        m = np.linalg.norm(d[:NB], axis=1).max()
        reach *= u * (0.6 if h.key == 'c' else 1)
        d *= min(reach / max(m, 1e-6), 1.8)
        shift.append(np.array([d[el].mean(0), d[er].mean(0)]) * 0.9); out.append(d)
    return np.array(out), np.array(shift)


def teeth(h):
    """Two arches of teeth set close together, gums, a tongue and the dark of the throat.
    Laid out over the MakeHuman teeth so they sit right and follow the jaw."""
    pr = read_proxy(f'{SYS}/teeth/teeth_base/teeth_base.mhclo'); pv = h.fit(pr); lab = islands(proxy_tris(pr)[..., 0], len(pv))
    G = h.B.b.groups; up_i, lo_i = G['helper-upper-teeth'], G['helper-lower-teeth']
    ids = [np.where(lab == l)[0] for l in np.unique(lab)]; ids = [i for i in ids if len(i) < 300]
    cen = np.array([pv[i].mean(0) for i in ids]); upper = np.array([np.isin(pr['refs'][i], up_i).mean() > 0.5 for i in ids])
    u = h.u; rng = np.random.default_rng(11)
    V, T, C, U = [], [], [], []; o = 0
    def add(m, col, up):
        nonlocal o
        V.append(m.v); T.append(m.t + o); C.append(np.broadcast_to(col, (len(m.v), 3))); U.append(np.full(len(m.v), float(up))); o += len(m.v)
    ivory, neck, gum = np.array([0.90, 0.85, 0.76]), np.array([0.78, 0.68, 0.55]), np.array([0.55, 0.26, 0.25])
    # widths and heights from the midline outward, in millimetres
    SPEC = {True: [(8.4, 10.5), (6.6, 9.2), (7.6, 10.4), (7.0, 8.4), (6.8, 7.8), (9.5, 7.0)], False: [(5.4, 8.6), (5.8, 8.8), (6.8, 9.6), (7.0, 8.0), (7.2, 7.6), (10, 7.0)]}
    arch = {}
    for up in (True, False):
        c = cen[upper & (cen[:, 0] > 0) if up else ~upper & (cen[:, 0] > 0)].copy(); c = c[np.argsort(c[:, 2])[::-1]]; c[:, 0] *= 0.9
        front = c[0, 2]; half = (c[-1, 0])
        # a parabola through the stock teeth: x = half * sqrt(depth)
        A = np.polyfit(c[:, 0] ** 2, front - c[:, 2], 1)[0]
        bite = (np.array([pv[i][:, 1].min() for i, k in zip(ids, upper) if k]).min() if up else np.array([pv[i][:, 1].max() for i, k in zip(ids, upper) if not k]).max())
        bite += (-0.003 if up else -0.0005) * u; z0 = front + (0.0025 if up else 0.0005) * u
        xs = np.linspace(0, half * 1.1, 200); zs = z0 - A * xs ** 2
        L = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xs), np.diff(zs)))])
        def at(s, sg=1):
            x, z = np.interp(s, L, xs), np.interp(s, L, zs); out = norm([2 * A * x * sg, 0, 1.0]); return np.array([x * sg, bite, z]), out
        arch[up] = at
        light = lambda s: (1 - 0.7 * sstep(0.01 * u, 0.045 * u, s)) * (1.0 if up else 0.85)
        sg_y = 1 if up else -1
        for sg in (1, -1):
            s = 0.0
            for j, (w, ht) in enumerate(SPEC[up]):
                w, ht = w * 0.00095 * u, ht * 0.00095 * u; mid = s + w / 2; s += w * 0.98
                c0, out = at(mid, sg); side = np.cross([0, 1., 0], out)
                canine = j == 2; back = j > 2; dep = w * (0.55 if back else 0.32)
                lift = (0.0007 if (up and j == 1) else -0.0001 if canine else 0.0006 if back else 0) * u + rng.normal(0, 0.00015)
                tone = rng.uniform(0.95, 1.03) * light(mid); tint = np.array([1, 0.97, 0.92]) if canine else np.ones(3)
                P, col = [], []
                a = np.linspace(-2.6, 2.6, 11)
                for f, kw, kd in ((0.0, 0.82, 0.35), (0.06, 0.96, 0.6), (0.25, 1.03, 0.9), (0.55, 1.0, 1.0), (0.8, 0.86, 0.95), (1.0, 0.7, 0.8)):
                    sx = np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 0.75; sz = np.cos(a)
                    tipc = (0.1 if canine else 0.06) * (1 - f) ** 3 * np.abs(sx) ** 2
                    y = (f + tipc) * ht + lift
                    P.append(c0 + [0, sg_y, 0] * y[:, None] + (sx[:, None] * side * w / 2 * kw) + (sz[:, None] * out * dep * kd) - out * dep * 0.6)
                    k = sstep(0.35, 0.95, f); cc = ivory * (1 - k) + neck * k
                    edge = 0.62 + 0.38 * sstep(-0.2, 0.8, sz)
                    cc = cc * tint * (0.9 if f == 0 else 1) * (1 - 0.25 * sstep(0.6, 1, f))
                    col.append(cc * (edge * tone)[:, None])
                add(grid(np.array(P)).outward(c0 - out * dep), np.concatenate(col), up)
        # gums scalloped over the roots, and the palate or floor behind them
        ss = np.linspace(-0.042 * u, 0.042 * u, 35); P, col = [], []
        for f, k, dk in ((0.0068, -0.0005, 0.8), (0.0076, 0.0008, 1.0), (0.0095, 0.001, 0.9), (0.011, -0.001, 0.6), (0.011, -0.008, 0.5), (0.009, -0.008, 0.55), (0.006, -0.005, 0.6)):
            row, cc = [], []
            for s in ss:
                c0, out = at(abs(s), 1 if s >= 0 else -1); sc = 0.0008 * u * np.cos(abs(s) / (0.0075 * u) * 6.283) if f < 0.009 else 0
                row.append(c0 + [0, sg_y * (f * u + sc), 0] + out * (k * u - 0.001)); cc.append(gum * dk * light(abs(s)))
            P.append(row); col.append(cc)
        add(grid(np.array(P)), np.array(col).reshape(-1, 3), up)
    # tongue, resting behind the lower teeth
    c0, _ = arch[False](0); a = np.linspace(0, 2 * np.pi, 16, endpoint=False); P, col = [], []
    for z, r, dy, l in ((0.008, 0.1, -0.009, 0.7), (0.011, 0.5, -0.0085, 0.75), (0.018, 0.8, -0.008, 0.65), (0.028, 1.0, -0.007, 0.45), (0.04, 1.0, -0.006, 0.25), (0.05, 0.9, -0.009, 0.1)):
        groove = 0.0012 * u * np.exp(-(np.cos(a) / 0.25) ** 2) * (np.sin(a) > 0)
        P.append(np.stack([np.cos(a) * 0.016 * u * r, c0[1] + dy * u + np.sin(a) * 0.0055 * u * r - groove, np.full(16, c0[2] - z * u)], 1))
        col.append(np.array([0.58, 0.30, 0.29]) * (l * (0.7 + 0.3 * np.sin(a)))[:, None])
    add(grid(np.array(P), True).outward(c0 - [0, 0.004, 0.03]), np.concatenate(col), False)
    # the throat: a dark lining stretched between the arches
    P, col, W = [], [], []
    ss = np.linspace(-0.042 * u, 0.042 * u, 15)
    for f, back, l in ((-0.3, 0.012, 0.5), (0.0, 0.02, 0.4), (0.5, 0.035, 0.25), (1.0, 0.02, 0.4), (1.3, 0.012, 0.5)):
        row = []
        for s in ss:
            sg = 1 if s >= 0 else -1; pu, ou = arch[True](abs(s), sg); pl, ol = arch[False](abs(s), sg)
            g = np.clip(f, 0, 1); p = pu * (1 - g) + pl * g; p = p + [0, (0.009 * (1 - g) - 0.01 * g) * u * abs(f - 0.5) * 2, 0]
            row.append(p - ou * 0.006 * u - [0, 0, back * u * 0.7 * (1 - abs(s) / (0.05 * u))])
        P.append(row); col.append(np.tile(np.array([0.30, 0.10, 0.10]) * l, (15, 1))); W.append(np.full(15, 1 - np.clip(f, 0, 1)))
    add(grid(np.array(P)), np.concatenate(col), 0); U[-1] = np.concatenate(W)
    V, T, C, U = np.concatenate(V), np.concatenate(T), np.concatenate(C), np.concatenate(U)
    # each arch moves as one piece
    def via(X):
        du, dl = X[:, up_i].mean(1), X[:, lo_i].mean(1)
        return du[:, None] * U[None, :, None] + dl[:, None] * (1 - U[None, :, None])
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
            keep = np.where(np.abs(d).max((0, 2)) > 0.0005)[0]
            if not len(keep): return
            W[name] = len(A); pk.add(f'{key}.{name}.pi', keep, 'u2'); pk.add(f'{key}.{name}.pd', np.clip(np.round(d[:, keep] * PUNIT), -127, 127), 'i1')
            if n is not None: pk.add(f'{key}.{name}.pn', np.clip(np.round(n[:, keep] * 127), -127, 127), 'i1')
        v = z['head|v']; i, dist = h.src_of(v); eye = z['head|layer'] == 6; off = (dist > 0.002) | eye
        d = D[:, i].copy(); d[:, off] = 0; store('head', d)
        a = A[:, i].copy(); a[:, off] = 0
        # the lining of the mouth goes with the face around it, so it never breaks through
        x0, y0, w0, h0 = isle_rect(5); px = z['head|uv'] * [AW, AH]
        lining = ~eye & (px[:, 0] > x0 - 2) & (px[:, 0] < x0 + w0 + 2) & (px[:, 1] > y0 - 2)
        outer = h.face_i[h.v[h.face_i, 1] < h.nose[1] + 0.01]
        dd, j = cKDTree(h.v[outer]).query(v[lining], 16); w = 1 / (dd + 0.008) ** 2; w /= w.sum(1, keepdims=True)
        a[:, lining] = np.stack([(x[outer[j]] * w[..., None]).sum(1) for x in A])
        a[:, eye] = shift[:, (v[eye, 0] < 0).astype(int)]
        n0 = vnormals(h.v, h.T); dn = np.array([vnormals(h.v + x[:NB], h.T) - n0 for x in A])[:, i]; dn[:, off] = 0
        store_p('head', a, dn)
        _, pr = lashes(h, np.array([0, 0, 1, 1.])); src = z['lashes|src'].astype(int)
        via = lambda X: np.stack([(x[pr['refs']] * pr['w'][..., None]).sum(1) for x in X])[:, src]
        store('lashes', via(D)); store_p('lashes', via(A))
        # beards follow the skin beneath them
        near = cKDTree(h.v[h.face_i])
        for name in sorted({f.split('|')[0] for f in z.files} - {'head', 'lashes'}):
            dd, j = near.query(z[f'{name}|v'], 6); w = 1 / (dd + 0.004) ** 2; w /= w.sum(1, keepdims=True); j = h.face_i[j]
            fall = (sstep(0.05, 0.015, dd[:, 0]) if name in ('ridges', 'warcrest') else sstep(0.12, 0.03, dd[:, 0]))[None, :, None]
            fol = lambda X: np.stack([(x[j] * w[..., None]).sum(1) for x in X]) * fall
            store(name, fol(D)); store_p(name, fol(A))
        # teeth
        pv, t, c, via_t = teeth(h)
        n = vnormals(pv, t)
        pk.add(f'{key}.teeth.pos', np.round(pv * 8000), 'i2'); pk.add(f'{key}.teeth.nrm', np.round(n * 127), 'i1'); pk.add(f'{key}.teeth.col', np.round(np.clip(c, 0, 1) * 255), 'u1'); pk.add(f'{key}.teeth.idx', t, 'u2')
        store('teeth', via_t(D))
        # teeth keep their place behind the lips however the face is shaped
        lips_i = h.face_i[(np.linalg.norm((h.v[h.face_i] - h.mouth) * [1, 1.6, 1], axis=1) < 0.035 * h.u)]
        dd, j = cKDTree(h.v[lips_i]).query(pv, 12); w = 1 / (dd + 0.006) ** 2; w /= w.sum(1, keepdims=True)
        ta = np.stack([(x[lips_i[j]] * w[..., None]).sum(1) for x in A])
        # and a little further back, since shapes add up
        ta[..., 2] -= 0.15 * np.linalg.norm(ta, axis=2); ta[..., 0] *= 0.9
        store_p('teeth', ta)
        print(key, M, np.abs(D * k).max((1, 2)).round(3), np.linalg.norm(A[:, :NB], axis=2).max(1).round(4))
    pk.save(f'{OUT}/faces.slk')


main()
