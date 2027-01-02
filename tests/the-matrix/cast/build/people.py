"""Body and head recipes for the cast. Faces are original statistical faces, not likenesses."""
import functools
import numpy as np
from geo import *
import gnm, shape, faces, mh

ATH = {'torso/torso-vshape-incr': 0.5, 'stomach/stomach-tone-incr': 1.0, 'torso/torso-muscle-pectoral-incr': 0.5}

BODIES = {
    'm_lean':  dict(sex=1, fat=-0.9, muscle=0.6, adj={'belly': -1.0, 'bust': -0.6, 'waist': -0.3}, skel={'shoulders': 0.05, 'height': 1.0, 'legs': 0.02}, detail=ATH, define=1.0, height=1.85),
    'm_avg':   dict(sex=1, fat=-0.3, muscle=0.3, adj={'belly': -0.8, 'bust': -0.6}, skel={'shoulders': 0.05, 'height': 0.6}, detail=ATH, detail_k=0.6, define=0.5, height=1.80),
    'm_bulk':  dict(sex=1, fat=0.2, muscle=1.6, adj={'belly': -0.8, 'bust': -0.6, 'neck': 0.8}, skel={'shoulders': 0.12, 'height': 1.0}, detail={**ATH, 'arms/*-upperarm-muscle-incr': 1, 'torso/torso-muscle-dorsi-incr': 0.8}, define=1.2, height=1.87),
    'f_lean':  dict(sex=0, fat=-1.0, muscle=0.3, adj={'belly': -0.7, 'bust': -0.3, 'waist': -0.3}, skel={'shoulders': -0.02, 'height': 0.4, 'legs': 0.04}, height=1.74),
}


@functools.lru_cache(None)
def get_body(name):
    return cached('body_' + name + '_' + str(abs(hash_s(repr(BODIES[name])))), lambda: shape.make_body(**BODIES[name]))


def hash_s(s):
    import zlib; return zlib.crc32(s.encode())


F = shape.face_coef
# name: (coefficients fn, extras)
HEADS = {
    'neo':      (lambda: F(1, {'wh': 0.6, 'as': 0.4}, 11, 0.7, 1.2, width=-0.8, jaw=-0.3, cheek=-1.2, cheekb=0.8, length=0.5, nosew=-0.6, chin=0.2, browh=-0.5, lips=0.2), {}),
    'trinity':  (lambda: F(0, {'wh': 1}, 5, 0.7, 1.3, width=-0.6, jaw=-0.8, cheek=-1.0, cheekb=1.2, chinw=-0.6, nosew=-0.8, lips=0.6, eyeh=0.6, tilt=0.6), {'lash': 1.25}),
    'morpheus': (lambda: F(1, {'bl': 1}, 7, 0.7, 1.2, width=0.6, jaw=0.8, chinw=0.5, neckw=1.0, browh=-0.6, browout=0.6, skullh=-0.3), {}),
    'smith':    (lambda: F(1, {'wh': 1}, 21, 0.7, 1.3, width=0.3, jaw=1.0, chinw=0.8, cheek=-1.0, cheekb=0.8, length=0.6, lips=-0.8, browh=-0.8, noseout=0.5, corner=-0.8), {}),
    'civ_m1':   (lambda: F(1, {'wh': 1}, 31, 1.0, 1.1), {}),
}


def make_head(name):
    fn, ex = HEADS[name]; H = gnm.head(); c = fn()
    V = H.shape(c); J = H.joints(c)
    # keep heads centred on the template so they sit on any body
    k = H.g('skin_exterior') & (H.V[:, 1] > 0.25)
    sh = (H.V[k] - V[k]).mean(0); sh[0] = 0
    V = V + sh; J = J + sh
    if 'post' in ex: V = ex['post'](V, J)
    if 'rest' in ex: V = V + gnm.xr().xr(ex['rest'])
    out = dict(V=V, J=J, lash=ex.get('lash', 1.0), meta=ex.get('meta', {}))
    out['blink'] = blink_fix(V, J)
    return out


def blink_fix(V, J):
    """Per-identity correction so the shared blink closes these lids exactly."""
    H = gnm.head(); D = faces.morphs()['blink']; A = faces.head_adj()
    fix = np.zeros_like(V); w = np.zeros(len(V))
    for sg in (1, -1):
        u, l = faces.lid_rings(sg)
        def gap(P):
            o = np.argsort(P[l, 0]); return P[u, 1] - np.interp(P[u, 0], P[l][o, 0], P[l][o, 1])
        err = gap(V + D) - gap(H.V + D)
        fix[u, 1] = -err; w[u] = 1; w[l] = 1
    from scipy import sparse
    from scipy.sparse.linalg import spsolve
    L = sparse.diags(np.asarray(A.sum(1)).ravel()) - A
    near = (np.linalg.norm(D, axis=1) > 1e-4).astype(float)
    wt = w * 10 + (1 - near) * 1.0 + 0.02
    y = spsolve((sparse.diags(wt) + 2.0 * L).tocsc(), wt * fix[:, 1])
    out = np.zeros_like(V); out[:, 1] = y * H.g('skin')
    return out
