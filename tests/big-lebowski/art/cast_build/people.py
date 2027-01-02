"""Body and head recipes for the cast. Faces are original statistical faces, not likenesses."""
import functools, sys
import numpy as np
from geo import *
import gnm, shape, faces, mh, lids

ATH = {'torso/torso-vshape-incr': 0.5, 'stomach/stomach-tone-incr': 1.0, 'torso/torso-muscle-pectoral-incr': 0.5}

BODIES = {
    'm_avg':   dict(sex=1, fat=0.0, muscle=0.2, adj={'belly': -0.4, 'bust': -0.6}, skel={'shoulders': 0.04, 'height': 0.5}, detail=ATH, detail_k=0.4, define=0.3, height=1.78),
    'm_dude':  dict(sex=1, fat=0.7, muscle=0.2, adj={'belly': 0.0, 'waist': 0.4, 'bust': -0.9, 'chest': 0.2}, skel={'shoulders': 0.05, 'height': 0.9}, paunch=0.018, height=1.84),
    'm_walter': dict(sex=1, fat=1.9, muscle=0.9, adj={'belly': 0.0, 'waist': 0.4, 'bust': -0.9, 'neck': 0.8, 'chest': 0.5, 'chestd': 0.5, 'thigh': 0.3}, skel={'shoulders': 0.12, 'height': 0.9}, paunch=0.03, height=1.86),
    'm_slight': dict(sex=1, fat=-1.0, muscle=-0.3, adj={'belly': -0.6, 'bust': -0.8}, skel={'shoulders': 0.0, 'height': 0.2}, detail={'stomach/stomach-tone-incr': 0.5}, define=0.2, height=1.74),
    'm_lean':  dict(sex=1, fat=-0.8, muscle=0.4, adj={'belly': -0.9, 'bust': -0.6, 'waist': -0.3}, skel={'shoulders': 0.04, 'height': 0.8, 'legs': 0.02}, detail=ATH, define=0.8, height=1.82),
    'm_heavy': dict(sex=1, fat=1.6, muscle=0.2, adj={'belly': 0.0, 'waist': 0.3, 'bust': -0.8, 'neck': 0.6}, skel={'shoulders': 0.06, 'height': 0.3}, paunch=0.025, height=1.76),
    'm_bulk':  dict(sex=1, fat=0.3, muscle=1.3, adj={'belly': -0.6, 'bust': -0.6, 'neck': 0.7}, skel={'shoulders': 0.10, 'height': 0.8}, detail={**ATH, 'arms/*-upperarm-muscle-incr': 0.8}, define=0.9, height=1.84),
    'f_avg':   dict(sex=0, fat=0.0, muscle=0.0, adj={'belly': -0.4, 'bust': -0.3}, skel={'shoulders': -0.01, 'height': 0.0}, height=1.67),
    'f_lean':  dict(sex=0, fat=-0.8, muscle=0.2, adj={'belly': -0.6, 'bust': -0.5, 'waist': -0.2}, skel={'shoulders': -0.01, 'height': 0.3, 'legs': 0.03}, height=1.70),
    'f_heavy': dict(sex=0, fat=1.3, muscle=-0.2, adj={'bust': 0.0}, skel={'shoulders': 0.0, 'height': -0.4}, paunch=0.012, height=1.62),
    'm_teen':  dict(sex=0.9, fat=-0.8, muscle=-0.6, adj={'bust': -1.2, 'belly': -0.6, 'neck': -0.5}, skel={'shoulders': -0.02, 'height': -0.2}, child=0.25, height=1.66),
}


@functools.lru_cache(None)
def get_body(name):
    return cached('body_' + name + '_' + str(abs(hash_s(repr(BODIES[name])))), lambda: shape.make_body(**BODIES[name]))


def hash_s(s):
    import zlib; return zlib.crc32(s.encode())


F = shape.face_coef


@functools.lru_cache(None)
def _mh_head_delta(kind, male):
    """Shape change of a MakeHuman age macro on GNM head vertices, with global scale and shift removed."""
    from body import body, from_mh
    b = body(); H = gnm.head()
    base = b.M.shape(mh.macro(male)) * 0.1
    alt = b.M.shape(mh.macro(male, **({'child': 1.0} if kind == 'child' else {'age': 1.0}))) * 0.1
    A, B = from_mh(base)[b.hm], from_mh(alt)[b.hm]
    k = H.g('skin_exterior') & (H.V[:, 1] > 0.2)
    ca, cb = A[k].mean(0), B[k].mean(0)
    s = np.sqrt(((A[k] - ca) ** 2).sum() / ((B[k] - cb) ** 2).sum())
    D = (B - cb) * s - (A - ca)
    D = D * ss(0.14, 0.22, H.V[:, 1])[:, None]
    D[~H.g('skin_exterior')] = 0
    return smooth(D, faces.head_adj(), 25)


def spread(D):
    """Carry a skin displacement field to the teeth, tongue, inner mouth and eyes."""
    from scipy.spatial import cKDTree
    H = gnm.head(); ext = np.where(H.g('skin_exterior'))[0]
    tree = cKDTree(H.V[ext]); out = D.copy()
    other = np.where(~H.g('skin_exterior'))[0]
    d, i = tree.query(H.V[other], k=24); w = 1 / (d + 0.01) ** 2; w /= w.sum(1, keepdims=True)
    out[other] = (D[ext[i]] * w[..., None]).sum(1)
    return out


def warp(D, V, J):
    """Apply a displacement field defined on the template skin."""
    from scipy.spatial import cKDTree
    H = gnm.head(); D = spread(D); ext = np.where(H.g('skin_exterior'))[0]; tree = cKDTree(H.V[ext])
    J = J.copy()
    for j, side_ in ((2, 'left_eye'), (3, 'right_eye')):
        d, i = tree.query(H.J[j], k=60); m = D[ext[i]].mean(0)
        D[H.g(side_)] = m; J[j] += m
    return V + D, J


def aged(k=1.0, male=1.0):
    """Sagging lower face and hollow temples of an older person."""
    def f(V, J):
        H = gnm.head(); T = H.V; D = _mh_head_delta('old', male) * 0.8
        for sg in (1, -1):
            D = D + shape.gauss(T, [sg * 0.045, 0.215, 0.09], [0.02, 0.02, 0.03])[:, None] * [sg * 0.002, -0.003, 0.001]
            D = D + shape.gauss(T, [sg * 0.07, 0.325, 0.06], [0.015, 0.02, 0.02])[:, None] * [-sg * 0.002, 0, 0]
            D = D + shape.gauss(T, [sg * 0.032, 0.285, 0.115], [0.012, 0.006, 0.02])[:, None] * [0, -0.0008, 0.0018]
            D = D + shape.gauss(T, [sg * 0.04, 0.31, 0.115], [0.012, 0.006, 0.02])[:, None] * [0, -0.0015, 0.001]
        D = D + shape.gauss(T, [0, 0.265, 0.145], [0.012, 0.012, 0.02])[:, None] * [0, -0.002, 0.001]
        return warp(D * k, V, J)
    return f


def young(k=1.0):
    """Child proportions: short lower face, small nose and chin, full cheeks, rounder cranium."""
    def f(V, J):
        H = gnm.head(); T = H.V; x, y, z = T.T
        D = _mh_head_delta('child', 0.5) * 1.0
        low = ss(0.295, 0.19, y) * ss(0.13, 0.19, y)
        D = D + np.stack([-x * 0.08, (0.30 - y) * 0.16, -(z - 0.03) * 0.08], 1) * low[:, None]
        D = D + shape.gauss(T, [0, 0.272, 0.14], [0.02, 0.022, 0.03])[:, None] * [0, 0.003, -0.011]
        D = D + shape.gauss(T, [0, 0.30, 0.125], [0.012, 0.012, 0.02])[:, None] * [0, 0, -0.004]
        D = D + shape.gauss(T, [0, 0.365, 0.11], [0.05, 0.03, 0.04])[:, None] * [0, 0.002, 0.006]
        D = D + np.stack([x * 0.06, (y - 0.3) * 0.05, (z - 0.02) * 0.04], 1) * ss(0.30, 0.36, y)[:, None]
        for sg in (1, -1): D = D + shape.gauss(T, [sg * 0.04, 0.25, 0.10], [0.02, 0.02, 0.03])[:, None] * [sg * 0.004, 0, 0.004]
        return warp(D * k, V, J)
    return f


def sculpt(*bumps):
    """Direct soft edits: (centre on the left side, radius, displacement), mirrored."""
    def f(V, J):
        T = gnm.head().V; D = np.zeros_like(T)
        for c, r, d in bumps:
            for sg in ((1, -1) if c[0] else (1,)):
                m = np.array([sg, 1, 1.0]); D += shape.gauss(T, np.array(c) * m, r)[:, None] * np.array(d) * m
        return warp(D, V, J)
    return f


def flesh(jaw=0, jowl=0, chin=0, neck=0, under=0, bags=0, hood=0, longer=0, narrow=0, hollow=0, nose=0, brow=0, asym=0.0, full=0):
    """Direct shaping of a fitted head, in millimetres: a squarer jaw, jowls, a broader chin, a thicker neck, flesh under the chin,
    bags beneath the eyes, hooded lids, a longer or narrower lower face, hollow or full cheeks, a heavier nose and brow."""
    def f(V, J):
        H = gnm.head(); T = H.V; x, y, z = T.T; D = np.zeros_like(T)
        g = lambda c, r: shape.gauss(T, c, r)[:, None]
        for sg in (1, -1):
            m = np.array([sg, 1, 1.0]) * 0.001 * (1 + asym * sg)
            G = lambda c, r: g(np.array(c) * [sg, 1, 1], r)
            D += G([0.064, 0.222, 0.05], [0.02, 0.022, 0.03]) * m * [jaw, -0.5 * jaw, -0.2 * jaw]
            D += G([0.045, 0.212, 0.095], [0.016, 0.018, 0.025]) * m * [0.6 * jowl, -0.8 * jowl, 0.5 * jowl]
            D += G([0.022, 0.196, 0.115], [0.014, 0.014, 0.025]) * m * [chin, -0.3 * chin, 0.2 * chin]
            D += G([0.033, 0.287, 0.112], [0.011, 0.0045, 0.02]) * m * [0, -0.3 * bags, bags]
            D += G([0.034, 0.278, 0.112], [0.013, 0.004, 0.02]) * m * [0, 0, -0.5 * bags]
            D += G([0.038, 0.311, 0.115], [0.012, 0.005, 0.02]) * m * [0.2 * hood, -0.8 * hood, 0.6 * hood]
            D += G([0.048, 0.248, 0.095], [0.014, 0.014, 0.025]) * m * [-hollow, 0, -0.5 * hollow]
            D += G([0.046, 0.258, 0.098], [0.02, 0.022, 0.03]) * m * [0.7 * full, 0, 0.8 * full]
            D += G([0.035, 0.322, 0.118], [0.02, 0.008, 0.02]) * m * [0, -0.3 * brow, brow]
        D += g([0, 0.180, 0.085], [0.035, 0.02, 0.03]) * [0, -0.0007 * under, 0.0007 * under]
        D += g([0, 0.266, 0.145], [0.012, 0.012, 0.02]) * [0, -0.0005 * nose, 0.001 * nose]
        D[:, 0] += x * 0.06 * nose * shape.gauss(T, [0, 0.264, 0.135], [0.02, 0.012, 0.03])
        # the neck swells about its axis
        nk = ss(0.215, 0.175, y) * ss(0.11, 0.15, y) * (1 - ss(0.08, 0.11, z) * ss(0.17, 0.19, y))
        rad = norm(np.stack([x, 0 * x, z - 0.01], 1)); D += rad * (nk * neck * 0.001)[:, None]
        low = ss(0.29, 0.20, y) * ss(0.12, 0.18, y) * ss(-0.02, 0.06, z)
        D[:, 1] -= low * longer * 0.001
        D[:, 0] -= x / 0.07 * low * narrow * 0.001
        # ears ride along whole
        A = faces.head_adj(); ears = H.g('ears')
        D = smooth(D * H.g('skin_exterior')[:, None], A, 3)
        for sg in (1, -1):
            e = ears & (x * sg > 0); ring = (smooth(e.astype(float), A, 3) > 0.05) & ~e
            w = np.clip(smooth(e.astype(float), A, 2) * 1.5, 0, 1)[:, None]
            D = lerp(D, D[ring].mean(0), w)
        return warp(D, V, J)
    return f


def chainf(*fs):
    def f(V, J):
        for g in fs: V, J = g(V, J)
        return V, J
    return f


WH, BL, AS, ME = {'wh': 1}, {'bl': 1}, {'as': 1}, {'me': 1}
def H_(male, eth, seed, var=0.8, gain=1.2, post=None, rest=None, lash=None, eyes=None, calm=0.0, tuck=0.0, even=None, **adj):
    """eyes: (top, bottom) of the visible opening in eyeball radii; by default a relaxed opening for the sex."""
    fem = male < 0.5
    ex = {'lash': lash if lash is not None else (1.1 if fem else 0.85), 'eyes': eyes or ((0.23, -0.37) if fem else (0.20, -0.36)),
          'fit': 0.8 if eyes else 0.6, 'socket': 0.5 if fem else 0.6, 'calm': calm, 'tuck': tuck,
          'even': even if even is not None else (0.4 if post else 0.8 if fem else 0.6)}
    if post: ex['post'] = post
    if rest: ex['rest'] = rest
    return (lambda: F(male, eth, seed, var, gain, **adj), ex)


def P_(name, gain=1.0, expr=0.6, post=None, rest=None, lash=0.85, eyes=(0.18, -0.38), fit=0.5, socket=0.25, even=0.25, tuck=0.0, wide=0.3, **adj):
    """A head fitted to the portrait of that name (portrait.py). Its skin is assets/cast/skin/<name>.webp."""
    import portrait
    ex = dict(lash=lash, eyes=eyes, fit=fit, socket=socket, calm=0.0, tuck=tuck, even=even, wide=wide, own=name, expr=expr, meta={'own': name})
    if post: ex['post'] = post
    if rest: ex['rest'] = rest
    return (lambda: portrait.coef(name, gain, **adj), ex)


# name: (coefficients fn, extras)
HEADS = {
    # leads
    'dude':     P_('dude', 1.1, post=chainf(aged(0.2), flesh(bags=1.0, hood=1.6, full=2.5, jowl=1.5, jaw=1.5, under=2, nose=0.6, asym=0.15)), eyes=(0.13, -0.35), fit=0.85, socket=0.15, even=0.4, wide=0.5, tuck=0.6, cheek=0.3, rest={'lip_corner_puller': 0.08, 'cheek_raiser': 0.1, 'inner_brow_raiser': -0.1}),
    'walter':   P_('walter', 1.15, post=chainf(aged(0.4), flesh(jaw=6, jowl=4, chin=3, neck=6, under=5, bags=1.2, brow=1.5, nose=0.8, asym=0.1)), eyes=(0.21, -0.37), fit=0.8, even=0.3, wide=0.5, tuck=0.7, width=0.3, jaw=0.6, chinw=0.4, jowl=0.4, corner=-0.2),
    'donny':    H_(1, WH, 517, 0.7, 1.2, width=-0.7, length=0.8, jaw=-0.5, chin=-0.3, chinw=-0.6, chinout=-0.7, cheek=-0.6, noseout=0.9, nosel=0.5, browh=0.6, eyeh=0.6, eyew=0.4, ears=0.4, corner=0.2, eyes=(0.27, -0.38)),
    'stranger': H_(1, WH, 623, 0.7, 1.3, post=aged(0.8), width=-0.2, length=0.9, jaw=0.6, cheek=-1.0, cheekb=1.0, noseout=0.8, nosel=0.6, hump=0.5, browh=-0.5, browout=0.7, philtrum=0.5, eyes=(0.17, -0.35)),
    'lebowski': H_(1, WH, 731, 0.7, 1.3, post=aged(1.1), width=1.0, cheek=0.8, jowl=1.3, dblchin=1.2, neckw=1.2, nosew=0.6, browh=-0.5, lips=-0.7, corner=-0.8, ears=0.6, eyes=(0.17, -0.36)),
    'brandt':   H_(1, WH, 838, 0.7, 1.2, width=0.7, cheek=1.0, jowl=0.6, dblchin=0.6, chin=-0.3, chinout=-0.3, length=-0.4, browh=0.5, corner=0.8, nosew=0.2, rest={'lip_corner_puller': 0.18}, eyes=(0.22, -0.36)),
    'maude':    H_(0, WH, 944, 0.6, 1.3, width=-0.2, jaw=0.0, cheek=-0.7, cheekb=1.0, chinw=-0.3, chin=0.3, chinout=0.4, nosew=-0.5, lips=0.2, browh=0.4, length=0.3, eyes=(0.22, -0.36), calm=0.6, tuck=0.5, even=0.9),
    'bunny':    H_(0, WH, 1051, 0.6, 1.3, rest={'lip_corner_puller': 0.12}, width=0.1, jaw=-0.5, cheek=0.3, cheekb=0.6, chinw=-0.5, nosew=-0.5, tipup=0.5, lips=0.5, eyeh=0.5, length=-0.3, lash=1.15, eyes=(0.25, -0.36), calm=0.8, tuck=0.5, even=1.0),
    'uli':      H_(1, WH, 1158, 0.7, 1.3, width=-0.7, length=1.1, jaw=0.5, chin=0.7, cheek=-1.3, cheekb=1.3, noseout=0.6, nosel=0.5, lips=-0.4, browh=-0.6, browout=0.5, corner=-0.5, eyes=(0.18, -0.36)),
    'quintana': H_(1, {'wh': 0.5, 'me': 0.5}, 1264, 0.7, 1.3, width=-0.4, length=0.6, jaw=0.4, cheek=-1.1, cheekb=1.1, noseout=1.0, nosel=0.7, hump=0.9, chin=0.5, chinout=0.5, browh=-0.5, eyes=(0.18, -0.36)),
    'treehorn': H_(1, WH, 1370, 0.7, 1.3, post=aged(0.6), rest={'lip_corner_puller': 0.15}, width=0.4, jaw=0.8, chinw=0.6, chinout=0.6, jowl=0.4, cheekb=0.6, noseout=0.3, corner=0.6, eyes=(0.18, -0.35)),
    'kiefer':   H_(1, WH, 1477, 0.8, 1.2, width=-0.5, length=0.7, cheek=-1.0, cheekb=0.7, jaw=0.2, noseout=0.5, browh=-0.2, corner=-0.4, lips=-0.3),
    'franz':    H_(1, WH, 1583, 0.8, 1.2, width=0.3, jaw=0.7, chinw=0.6, cheek=-0.4, nosew=0.5, browh=-0.7, browout=0.7, corner=-0.6, eyes=(0.16, -0.36)),
    # supporting
    'blond':    H_(1, WH, 1690, 0.8, 1.2, width=0.5, jaw=1.0, chinw=0.8, neckw=0.8, browh=-0.6, browout=0.8, nosew=0.5, lips=-0.4),
    'woo':      H_(1, AS, 1796, 0.8, 1.1, width=-0.2, jaw=0.3, cheek=-0.5, cheekb=0.6, corner=-0.2, browh=-0.3),
    'smokey':   H_(1, WH, 1902, 0.8, 1.2, post=aged(0.4), width=-0.8, length=1.0, cheek=-1.2, cheekb=0.8, chinw=-0.6, noseout=0.7, nosel=0.6, browh=0.4, lips=-0.4),
    'marty':    H_(1, WH, 2009, 0.8, 1.2, post=aged(0.6), width=0.4, cheek=0.5, jowl=0.5, length=-0.3, browh=0.5, corner=0.5, skullh=0.4, ears=0.6, nosew=0.4),
    'knox':     H_(1, WH, 2115, 0.8, 1.2, width=-0.6, length=0.6, cheek=-1.0, cheekb=1.0, chinw=-0.5, noseout=0.6, browh=0.6, corner=0.7, rest={'lip_corner_puller': 0.15}),
    'dafino':   H_(1, {'wh': 0.8, 'me': 0.2}, 2221, 0.8, 1.2, post=aged(0.4), width=0.9, cheek=0.9, jowl=0.8, dblchin=0.8, length=-0.5, nosew=0.6, skullw=0.6, corner=0.3, neckw=0.8),
    'chief':    H_(1, WH, 2328, 0.8, 1.3, post=aged(0.7), width=0.5, jaw=1.0, chinw=0.7, jowl=0.6, cheek=-0.4, browh=-0.8, browout=0.8, lips=-0.8, corner=-0.9, noseout=0.5),
    'tony':     H_(1, {'wh': 0.7, 'me': 0.3}, 2434, 0.8, 1.2, post=aged(0.4), width=0.6, jaw=0.6, cheek=0.5, noseout=0.8, nosew=0.5, corner=0.7),
    'gary':     H_(1, WH, 2540, 0.8, 1.2, post=aged(0.8), length=0.5, jowl=0.6, cheek=-0.4, noseout=0.6, nosew=0.5, corner=-0.5, eyes=(0.15, -0.35)),
    'waitress': H_(0, WH, 2647, 0.8, 1.2, post=aged(0.6, 0.0), width=0.6, cheek=0.6, jowl=0.6, dblchin=0.5, browh=-0.3, corner=-0.3, lips=-0.3),
    'cop':      H_(1, WH, 2753, 0.8, 1.2, width=0.0, jaw=0.5, cheek=0.0, chin=0.3, browh=0.3),
    'cop2':     H_(1, WH, 2860, 0.8, 1.2, post=aged(0.7), width=0.7, jowl=0.8, dblchin=0.7, cheek=0.4, corner=-0.5, eyes=(0.16, -0.35)),
    'lotcop':   H_(1, {'wh': 0.5, 'me': 0.5}, 2966, 0.8, 1.2, post=aged(0.3), width=0.2, jaw=0.5, cheekb=0.5, corner=0.6, rest={'lip_corner_puller': 0.15}),
    'pilar':    H_(0, {'wh': 0.5, 'me': 0.5}, 3072, 0.8, 1.2, post=aged(0.7, 0.0), width=0.5, cheek=0.5, jowl=0.5, corner=0.3, nosew=0.3),
    'neighbor': H_(1, {'wh': 0.6, 'me': 0.4}, 3179, 0.8, 1.2, post=aged(0.3), width=0.8, jaw=0.8, cheek=0.6, dblchin=0.5, browh=-0.5, nosew=0.5, neckw=0.8),
    'cabbie':   H_(1, BL, 3285, 0.8, 1.2, post=aged(0.4), width=0.6, jaw=0.8, chinw=0.5, browh=-0.6, corner=-0.5, neckw=0.6),
    'doctor':   H_(1, WH, 3391, 0.8, 1.2, post=aged(0.7), width=-0.2, length=0.5, cheek=-0.4, noseout=0.4, corner=0.4, browh=0.3),
    'donnelly': H_(1, WH, 3498, 0.8, 1.2, post=aged(0.8), width=-0.6, length=0.9, cheek=-1.0, chin=0.5, nosel=0.7, noseout=0.6, lips=-0.7, browh=0.3),
    'chauffeur': H_(1, WH, 3604, 0.8, 1.2, post=aged(0.3), width=0.6, jaw=1.1, chinw=0.8, browh=-0.7, browout=0.7, neckw=1.0, corner=-0.5),
    'larry':    H_(0.85, WH, 3710, 0.6, 1.0, post=young(0.3), width=-0.2, jaw=-0.5, chin=-0.3, cheek=0.2, browout=-0.7, nosew=-0.2, corner=-0.4, eyes=(0.20, -0.37)),
    'franziska': H_(0, WH, 3817, 0.7, 1.2, width=-0.4, length=0.4, cheek=-0.8, cheekb=0.9, chinw=-0.4, lips=0.1, browh=0.2, corner=-0.2, calm=0.5),
    'liam':     H_(1, WH, 3923, 0.8, 1.2, post=aged(0.6), width=0.3, jowl=0.5, nosew=0.5, noseout=0.4, corner=-0.2),
    'digby':    H_(1, WH, 4030, 0.8, 1.2, post=aged(1.4), cheek=-1.2, jowl=0.3, ears=1.0, noseout=0.7, lips=-1.0, eyeh=-0.5),
    'shoeman':  H_(1, {'me': 0.7, 'wh': 0.3}, 4136, 0.8, 1.2, post=aged(0.6), width=0.7, jaw=0.8, cheek=0.5, jowl=0.6, nosew=0.6, browh=-0.6),
    # shared extras
    'civ_m1':   H_(1, WH, 4242, 1.0, 1.2),
    'civ_m2':   H_(1, WH, 4349, 1.0, 1.2, post=aged(0.5), jaw=0.5, width=0.4, jowl=0.4),
    'civ_m3':   H_(1, BL, 4455, 1.0, 1.1),
    'civ_m4':   H_(1, {'wh': 0.5, 'me': 0.5}, 4561, 1.0, 1.2),
    'civ_m5':   H_(1, AS, 4668, 1.0, 1.1, post=aged(0.4)),
    'civ_f1':   H_(0, WH, 4774, 1.0, 1.2),
    'civ_f2':   H_(0, WH, 4880, 1.0, 1.2, post=aged(0.5, 0.0), jowl=0.3),
    'civ_f3':   H_(0, BL, 4987, 1.0, 1.2),
    'civ_f4':   H_(0, {'wh': 0.5, 'me': 0.5}, 5093, 1.0, 1.2, cheekb=0.5),
    'civ_f5':   H_(0, AS, 5200, 1.0, 1.2),
    'civ_f6':   H_(0, WH, 5306, 0.9, 1.2, post=aged(0.4, 0.0), cheek=0.4),
}


def open_eyes(V, J, k=1.0):
    """The statistical mean has narrow eyes; widen the opening a little."""
    H = gnm.head(); T = H.V; D = np.zeros_like(T)
    for sg, j in ((1, 2), (-1, 3)):
        c = H.J[j] + [0.001 * sg, -0.001, 0.012]; r = T - c
        w = np.exp(-((r / [0.02, 0.014, 0.03]) ** 2).sum(1)) * (sg * T[:, 0] > 0) * H.g('skin')
        d = r * [0.16 * k, 0.04 * k, 0] * w[:, None]
        # keep the lids on the eyeball
        P = V + d - J[j]; r0 = np.linalg.norm(V - J[j], axis=1); r1 = np.linalg.norm(P, axis=1)
        near = ss(0.022, 0.016, r0)
        d -= norm(P) * ((r1 - r0) * near)[:, None]
        D += d
    return V + D


@functools.lru_cache(None)
def calm_mask():
    """Under the eyes and down the sides of the nose, clear of the lids and the nostrils."""
    H = gnm.head(); T = H.V.copy(); T[:, 0] = np.abs(T[:, 0])
    m = np.maximum(shape.gauss(T, [0.032, 0.286, 0.112], [0.018, 0.010, 0.03]), shape.gauss(T, [0.016, 0.284, 0.12], [0.009, 0.018, 0.03]))
    m = m * ss(0.004, 0.010, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))) * ss(0.262, 0.272, T[:, 1]) * H.g('skin_exterior')
    return np.clip(smooth(m, faces.head_adj(), 3) * 1.3, 0, 1)


def calm(V, k):
    """Ease the bags and creases some statistical faces carry around the eyes."""
    A = faces.head_adj(); m = calm_mask()
    S = smooth(V, A, 30, 0.6, mask=m)
    return V + (S - V) * k


def tuck(V, k):
    """Lay the ears a little closer to the head."""
    H = gnm.head(); A = faces.head_adj(); D = np.zeros_like(V)
    for sg in (1, -1):
        e = H.g('ears') & (H.V[:, 0] * sg > 0)
        root = np.array([sg * 0.070, 0.272, 0.030])
        w = smooth(e.astype(float), A, 4)
        r = V - root; out = np.maximum(r[:, 0] * sg, 0)
        D[:, 0] -= sg * out * 0.6 * k * w
        D[:, 1:] -= r[:, 1:] * (0.12 * k * w)[:, None]
    return V + D


@functools.lru_cache(None)
def even_mask():
    """Broad skin of forehead, cheeks and skull, clear of lids, lips, nostrils and ears."""
    from scipy.spatial import cKDTree
    H = gnm.head(); V = H.V; A = lids.adj(); ext = H.g('skin_exterior')
    far = lambda g: cKDTree(V[H.g(*g)]).query(V)[0]
    T = V.copy(); T[:, 0] = np.abs(T[:, 0])
    nose = np.clip(1.6 * shape.gauss(T, [0.0, 0.262, 0.135], [0.024, 0.014, 0.03]), 0, 1)
    m = ss(0.006, 0.016, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))) * ss(0.002, 0.012, far(('upper_lip', 'lower_lip'))) * ss(0.0, 0.01, far(('ears',)))
    m = m * (1 - nose) * (1 - 0.5 * smooth(H.g('nose_region').astype(float), A, 6)) * ext
    return smooth(m, A, 4) * ext


def shading_normals(V, k=0.6):
    """Normals of the full head with the small lumps of the statistical shape evened out, which would break up highlights."""
    N = vnormals(V, lids.skin_tris())
    return norm(lerp(N, norm(smooth(N, lids.adj(), 16, 0.5, mask=even_mask())), k))


def make_head(name):
    fn, ex = HEADS[name]; H = gnm.head(); c = fn()
    V = H.shape(c); J = H.joints(c)
    # keep heads centred on the template so they sit on any body
    k = H.g('skin_exterior') & (H.V[:, 1] > 0.25)
    sh = (H.V[k] - V[k]).mean(0); sh[0] = 0
    V = V + sh; J = J + sh
    if 'post' in ex: V, J = ex['post'](V, J)
    if ex['calm']: V = calm(V, ex['calm'])
    if ex['tuck']: V = tuck(V, ex['tuck'])
    if 'own' in ex:
        import portrait
        V = portrait.seat_teeth(V + portrait.expression(ex['own']) * ex['expr'])
    V = open_eyes(V, J, ex.get('wide', 1.1 if ex['socket'] < 0.7 else 0.9))
    V = lids.socket(V, J, ex['socket'])
    if 'rest' in ex: V = V + gnm.xr().xr(ex['rest'])
    own = (lids.opening(V, J[2], 1) + lids.opening(V, J[3], -1)) / 2
    top, bot = lerp(own[2:], np.array(ex['eyes']), ex['fit'])
    V = lids.fit_opening(V, J, top, bot)
    op = [lids.opening(V, J[2], 1), lids.opening(V, J[3], -1)]
    out = dict(V=V, J=J, N=shading_normals(V, ex['even']), lash=ex.get('lash', 1.0), meta={**ex.get('meta', {}), 'lids': r4(op, 3)})
    out['blink'] = lids.close(V, J, gnm.xr().xr({'eyes_closed': 1.0})) - faces.morphs()['blink']
    return out


@functools.lru_cache(None)
def _keys():
    import inspect, re
    return {m.group(1): hash_s(m.group(0)) for m in re.finditer(r"'(\w+)':\s*[HP]_\(.*", inspect.getsource(sys.modules[__name__]))}


def head_key(name):
    k = _keys()[name]; own = HEADS[name][1].get('own')
    if own:
        import portrait; k = f'{k}_{portrait.stamp(own)}_3'
    return k


def head(name): return cached(f'head_{name}_{head_key(name)}', lambda: make_head(name))
