"""Body and head recipes for the cast. Faces are original statistical faces, not likenesses."""
import functools
import numpy as np
from geo import *
import gnm, shape, faces, mh, lids

ATH = {'torso/torso-vshape-incr': 0.5, 'stomach/stomach-tone-incr': 1.0, 'torso/torso-muscle-pectoral-incr': 0.5}

BODIES = {
    'm_lean':  dict(sex=1, fat=-0.9, muscle=0.6, adj={'belly': -1.0, 'bust': -0.6, 'waist': -0.3}, skel={'shoulders': 0.05, 'height': 1.0, 'legs': 0.02}, detail=ATH, define=1.0, height=1.85),
    'm_avg':   dict(sex=1, fat=-0.3, muscle=0.3, adj={'belly': -0.8, 'bust': -0.6}, skel={'shoulders': 0.05, 'height': 0.6}, detail=ATH, detail_k=0.6, define=0.5, height=1.80),
    'm_bulk':  dict(sex=1, fat=0.2, muscle=1.6, adj={'belly': -0.8, 'bust': -0.6, 'neck': 0.8}, skel={'shoulders': 0.12, 'height': 1.0}, detail={**ATH, 'arms/*-upperarm-muscle-incr': 1, 'torso/torso-muscle-dorsi-incr': 0.8}, define=1.2, height=1.87),
    'f_lean':  dict(sex=0, fat=-1.0, muscle=0.3, adj={'belly': -0.7, 'bust': -0.3, 'waist': -0.3}, skel={'shoulders': -0.02, 'height': 0.4, 'legs': 0.04}, height=1.74),
    'm_heavy': dict(sex=1, fat=1.5, muscle=0.5, adj={'belly': 0.3, 'bust': -0.8, 'neck': 0.5}, skel={'shoulders': 0.07, 'height': 0.6}, detail={'stomach/stomach-pregnant-incr': 0.12}, height=1.80),
    'm_slight': dict(sex=1, fat=-1.2, muscle=-0.3, adj={'belly': -0.8, 'bust': -0.8}, skel={'shoulders': 0.02, 'height': 0.2}, detail={'stomach/stomach-tone-incr': 0.6}, define=0.3, height=1.76),
    'f_avg':   dict(sex=0, fat=-0.2, muscle=0.0, adj={'belly': -0.5}, skel={'shoulders': -0.02, 'height': 0.0}, height=1.68),
    'f_heavy': dict(sex=0, fat=1.3, muscle=-0.2, adj={'bust': 0.2}, skel={'shoulders': 0.0, 'height': -0.4}, height=1.63),
    'child':   dict(sex=0.6, fat=0.0, muscle=-0.6, adj={'bust': -1.5, 'hip': -0.5, 'seat': -0.5, 'belly': -0.2}, skel={'shoulders': -0.03}, child=1.0, height=1.25),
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


# name: (coefficients fn, extras)
HEADS = {
    'neo':      H_(1, {'wh': 0.6, 'as': 0.4}, 11, 0.6, 1.3, width=-0.5, jaw=0.3, cheek=-1.0, cheekb=0.8, length=0.3, nosew=-0.4, chin=0.3, chinout=0.9, browh=-0.3, lips=0.2, lipout=-0.6, noseout=0.2, eyes=(0.22, -0.36), calm=0.5, tuck=0.5, even=0.8),
    'trinity':  H_(0, {'wh': 1}, 5, 0.6, 1.4, width=-0.5, jaw=-0.7, cheek=-1.0, cheekb=1.2, chinw=-0.6, nosew=-0.8, lips=0.6, eyeh=0.3, tilt=0.6, chinout=0.4, lash=1.1, eyes=(0.24, -0.36), calm=0.7, tuck=0.6, even=1.0),
    'morpheus': H_(1, {'bl': 1}, 7, 0.7, 1.3, width=0.6, jaw=0.8, chinw=0.5, neckw=1.0, browh=-0.5, browout=0.6, skullh=-0.3, eyes=(0.19, -0.37), calm=1.0, tuck=0.5, even=1.0),
    'smith':    H_(1, {'wh': 1}, 21, 0.6, 1.4, width=0.3, jaw=1.0, chinw=0.8, cheek=-1.0, cheekb=0.8, length=0.5, lips=-0.8, browh=-0.6, noseout=0.5, corner=-0.6, chinout=0.5, eyes=(0.20, -0.35), calm=0.4, tuck=0.4, even=0.6),
    'civ_m1':   H_(1, WH, 31, 1.0, 1.2),
    # agents
    'brown':    H_(1, WH, 44, 0.7, 1.3, width=0.7, jaw=1.2, chinw=1.0, length=-0.3, cheek=-0.3, nosew=0.4, browh=-0.8, lips=-0.6, corner=-0.6, neckw=0.6),
    'jones':    H_(1, WH, 58, 0.7, 1.3, width=-0.5, length=1.0, jaw=0.6, chin=0.8, cheek=-1.2, cheekb=1.0, noseout=0.8, nosel=0.6, lips=-0.8, browh=-0.6, corner=-0.6),
    # crew
    'cypher':   H_(1, {'wh': 0.7, 'me': 0.3}, 63, 0.8, 1.2, post=aged(0.4), width=0.3, jaw=0.4, chin=0.5, noseout=0.9, nosew=0.5, hump=0.6, skullh=0.5, browh=-0.5, eyeh=-0.4, ears=0.5, corner=0.3),
    'tank':     H_(1, {'bl': 0.5, 'as': 0.3, 'wh': 0.2}, 71, 0.7, 1.1, width=0.2, cheek=0.3, jaw=0.2, chin=-0.2, corner=0.8, browh=0.3, eyeh=0.2, length=-0.3),
    'dozer':    H_(1, {'bl': 0.7, 'as': 0.3}, 77, 0.7, 1.3, width=1.0, jaw=1.0, chinw=0.8, neckw=1.4, nosew=0.6, browh=-0.6, browout=0.6, cheek=0.2),
    'mouse':    H_(0.9, WH, 84, 0.7, 1.1, width=-0.4, jaw=-0.6, chin=-0.4, cheek=0.4, length=-0.4, eyeh=0.1, tipup=0.5, corner=0.5, browh=0.1),
    'apoc':     H_(1, WH, 92, 0.7, 1.2, width=-0.6, length=0.9, jaw=0.4, cheek=-1.2, cheekb=1.0, nosel=0.6, noseout=0.5, browh=-0.5, lips=-0.3),
    'switch':   H_(0.15, WH, 101, 0.7, 1.2, width=-0.3, jaw=0.2, cheek=-1.2, cheekb=1.4, chinw=-0.3, nosew=-0.6, lips=0.1, eyeh=0.3, browh=0.5, length=0.3),
    # the Oracle's house
    'oracle':   H_(0, BL, 113, 0.7, 1.2, post=aged(0.8, 0.0), rest={'lip_corner_puller': 0.15}, width=0.7, cheek=0.8, jowl=0.8, dblchin=0.8, jaw=0.4, cheekb=0.6, corner=0.6, eyeh=-0.3),
    'priestess': H_(0, {'bl': 0.6, 'wh': 0.4}, 120, 0.7, 1.3, width=-0.5, jaw=-0.6, cheek=-0.8, cheekb=1.1, chinw=-0.6, lips=0.5, eyeh=0.5, tilt=0.4, length=0.3),
    'spoonboy': H_(0.5, WH, 131, 0.4, 0.8, post=young(1.0), lash=1.1, eyeh=0.6, eyew=0.4, ears=0.6, nosew=-0.4, browout=-1.0),
    'girl':     H_(0.2, WH, 137, 0.4, 0.8, post=young(1.0), lash=1.2, eyeh=0.6, cheek=0.4, tipup=0.6, browout=-1.0),
    'girl2':    H_(0.2, {'as': 0.6, 'me': 0.4}, 141, 0.4, 0.8, post=young(1.0), lash=1.2, eyeh=0.5, width=0.3, browout=-1.0),
    'boy':      H_(0.6, {'bl': 0.5, 'wh': 0.5}, 149, 0.4, 0.8, post=young(1.0), lash=1.1, eyeh=0.5, cheek=0.5, browout=-1.0),
    # act one
    'choi':     H_(1, WH, 155, 0.8, 1.2, width=-0.5, length=0.6, cheek=-1.0, jaw=0.0, chin=0.4, noseout=0.5, corner=0.5, eyeh=0.3),
    'dujour':   H_(0, WH, 162, 0.7, 1.3, width=0.0, jaw=-0.6, cheek=0.0, chinw=-0.6, lips=0.8, eyeh=0.7, tilt=0.5, nosew=-0.6, tipup=0.5, length=-0.3),
    'rhineheart': H_(1, WH, 170, 0.8, 1.3, post=aged(0.6), width=0.4, jowl=0.8, dblchin=0.6, cheek=0.3, noseout=0.6, browh=-0.6, lips=-0.6, corner=-0.8, eyeh=-0.3),
    'courier':  H_(1, {'wh': 0.6, 'me': 0.4}, 178, 0.9, 1.1, jaw=0.3, corner=-0.2),
    'reddress': H_(0, WH, 185, 0.6, 1.4, rest={'lip_corner_puller': 0.12}, width=-0.2, jaw=-0.5, cheek=-0.2, cheekb=0.9, chinw=-0.4, nosew=-0.6, lips=0.7, eyeh=0.2, tilt=0.5, lash=1.15, eyes=(0.23, -0.35), calm=0.8, even=1.0),
    'lieutenant': H_(1, WH, 193, 0.8, 1.3, post=aged(0.6), width=0.9, jaw=1.0, jowl=1.0, dblchin=1.0, cheek=0.6, nosew=0.7, neckw=1.0, browh=-0.8, corner=-0.5),
    'bigcop':   H_(1, WH, 201, 0.8, 1.3, width=1.0, jaw=1.4, chinw=1.2, neckw=1.5, nosew=0.8, browout=1.0, browh=-0.8, skullw=0.5),
    'pilot':    H_(1, WH, 208, 0.8, 1.2, post=aged(0.3), width=0.2, jaw=0.5, noseout=0.4),
    # shared extras
    'civ_m2':   H_(1, WH, 215, 1.0, 1.2, jaw=0.6, width=0.3),
    'civ_m3':   H_(1, BL, 222, 1.0, 1.1),
    'civ_m4':   H_(1, AS, 230, 1.0, 1.1),
    'civ_m5':   H_(1, {'wh': 0.5, 'me': 0.5}, 237, 1.0, 1.2, post=aged(0.5), jowl=0.5),
    'civ_m6':   H_(1, WH, 244, 1.0, 1.2, length=0.6, width=-0.4),
    'old_m1':   H_(1, WH, 251, 0.9, 1.2, post=aged(1.2), cheek=-0.8, jowl=0.5, ears=0.8, noseout=0.6, lips=-0.8, eyeh=-0.5),
    'old_m2':   H_(1, BL, 258, 0.9, 1.2, post=aged(1.2), jowl=0.6, width=0.4, eyeh=-0.5, ears=0.5),
    'old_m3':   H_(1, AS, 265, 0.9, 1.2, post=aged(1.2), cheek=-0.6, eyeh=-0.4),
    'civ_f1':   H_(0, WH, 272, 1.0, 1.2),
    'civ_f2':   H_(0, AS, 280, 1.0, 1.2),
    'civ_f3':   H_(0, BL, 287, 1.0, 1.2),
    'civ_f4':   H_(0, {'wh': 0.5, 'me': 0.5}, 294, 1.0, 1.2, cheekb=0.6),
    'civ_f5':   H_(0, WH, 301, 1.0, 1.2, post=aged(0.5, 0.0), jowl=0.4),
    'old_f1':   H_(0, WH, 308, 0.9, 1.2, post=aged(1.2, 0.0), jowl=0.8, dblchin=0.6, lips=-0.8, eyeh=-0.5),
    'old_f2':   H_(0, AS, 315, 0.9, 1.2, post=aged(1.2, 0.0), jowl=0.6, cheek=0.3, lips=-0.6, eyeh=-0.4),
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
    V = open_eyes(V, J, 1.1 if ex['socket'] < 0.7 else 0.9)
    V = lids.socket(V, J, ex['socket'])
    if 'rest' in ex: V = V + gnm.xr().xr(ex['rest'])
    own = (lids.opening(V, J[2], 1) + lids.opening(V, J[3], -1)) / 2
    top, bot = lerp(own[2:], np.array(ex['eyes']), ex['fit'])
    V = lids.fit_opening(V, J, top, bot)
    op = [lids.opening(V, J[2], 1), lids.opening(V, J[3], -1)]
    out = dict(V=V, J=J, N=shading_normals(V, ex['even']), lash=ex.get('lash', 1.0), meta={**ex.get('meta', {}), 'lids': r4(op, 3)})
    out['blink'] = lids.close(V, J, gnm.xr().xr({'eyes_closed': 1.0})) - faces.morphs()['blink']
    return out


def photo_head(name):
    """A head fitted to portraits (portrait.py). Its own shape is kept, asymmetry and all."""
    import portrait
    o = portrait.CAST[name]; V, J = portrait.head_shape(name)
    op = [lids.opening(V, J[2], 1), lids.opening(V, J[3], -1)]
    out = dict(V=V, J=J, N=shading_normals(V, o.get('even', 0.3)), lash=o.get('lash', 1.1 if o['fem'] else 0.9),
               meta={'lids': r4(op, 3), 'face': {'tone': r4(hexc(o['tone']), 3), 'age': o['age'], **({'hero': 1} if o.get('hero') else {}), **({'iris': r4(hexc(o['iris']), 3)} if o.get('iris') else {})}})
    out['blink'] = lids.close(V, J, gnm.xr().xr({'eyes_closed': 1.0})) - faces.morphs()['blink']
    return out


_stat_head = make_head


def make_head(name):
    import portrait
    return photo_head(name) if portrait.ready(name) else _stat_head(name)
