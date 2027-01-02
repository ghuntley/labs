"""Facial performance: expressions, visemes and eye controls as vertex deltas on the GNM head."""
import functools
import numpy as np
from geo import *
import gnm

# Each entry: (OpenXR weights, {semantic expression: weight})
EXPR = {
    'smile':    ({'lip_corner_puller': 0.75, 'cheek_raiser': 0.45, 'lid_tightener': 0.15}, {'happy': 0.35}),
    'smirk':    ({'lip_corner_puller_l': 0.85, 'dimpler_l': 0.4, 'cheek_raiser_l': 0.3, 'outer_brow_raiser_r': 0.5, 'brow_lowerer_l': 0.2, 'lip_pressor_r': 0.3, 'mouth_left': 0.12}, {}),
    'angry':    ({'brow_lowerer': 1.1, 'lid_tightener': 0.5, 'nose_wrinkler': 0.35, 'upper_lid_raiser': 0.3, 'lip_pressor': 0.6, 'lip_corner_depressor': 0.4, 'chin_raiser_b': 0.3}, {}),
    'rage':     ({'brow_lowerer': 1.2, 'jaw_drop': 0.45, 'upper_lip_raiser': 0.8, 'lower_lip_depressor': 0.6, 'nose_wrinkler': 0.8, 'upper_lid_raiser': 0.6, 'lip_stretcher': 0.4}, {'snarl': 0.5}),
    'fear':     ({'inner_brow_raiser': 1.0, 'outer_brow_raiser': 0.5, 'brow_lowerer': 0.3, 'upper_lid_raiser': 1.0, 'lip_stretcher': 0.7, 'jaw_drop': 0.18, 'lower_lip_depressor': 0.3}, {}),
    'pain':     ({'brow_lowerer': 0.8, 'inner_brow_raiser': 0.7, 'eyes_closed': 0.55, 'lid_tightener': 0.8, 'cheek_raiser': 0.6, 'nose_wrinkler': 0.5, 'lip_stretcher': 0.6, 'upper_lip_raiser': 0.5, 'lower_lip_depressor': 0.4, 'jaw_drop': 0.12}, {'compress': 0.3}),
    'surprise': ({'inner_brow_raiser': 0.8, 'outer_brow_raiser': 1.0, 'upper_lid_raiser': 0.9, 'jaw_drop': 0.25}, {'surprise': 0.4}),
    'sad':      ({'inner_brow_raiser': 1.0, 'brow_lowerer': 0.25, 'lip_corner_depressor': 0.8, 'chin_raiser_b': 0.5, 'eyes_closed': 0.2, 'eyes_look_down': 0.3}, {}),
    'grief':    ({'inner_brow_raiser': 1.2, 'brow_lowerer': 0.5, 'lip_corner_depressor': 1.0, 'chin_raiser_b': 0.7, 'eyes_closed': 0.45, 'lid_tightener': 0.6, 'cheek_raiser': 0.5, 'lip_stretcher': 0.5, 'jaw_drop': 0.15, 'lower_lip_depressor': 0.3}, {}),
    'disgust':  ({'nose_wrinkler': 1.0, 'upper_lip_raiser': 0.6, 'brow_lowerer': 0.6, 'cheek_raiser': 0.5, 'lid_tightener': 0.4, 'lip_corner_depressor': 0.3}, {'disgust': 0.4}),
    'focus':    ({'brow_lowerer': 0.55, 'lid_tightener': 0.45, 'lip_pressor': 0.35, 'eyes_closed': 0.1}, {}),
    'awe':      ({'inner_brow_raiser': 0.8, 'outer_brow_raiser': 0.6, 'upper_lid_raiser': 0.6, 'jaw_drop': 0.22, 'lip_corner_puller': 0.15}, {}),
    'sleep':    ({'eyes_closed': 1.0, 'jaw_drop': 0.05, 'inner_brow_raiser': 0.1}, {}),
    'effort':   ({'brow_lowerer': 0.9, 'lid_tightener': 0.7, 'cheek_raiser': 0.6, 'nose_wrinkler': 0.5, 'upper_lip_raiser': 0.7, 'lower_lip_depressor': 0.6, 'lip_stretcher': 0.6, 'jaw_drop': 0.06}, {'platysma': 0.4}),
    # visemes at full openness
    'vA': ({'jaw_drop': 0.32, 'lower_lip_depressor': 0.1, 'upper_lip_raiser': 0.22, 'lip_stretcher': 0.3}, {}),
    'vE': ({'jaw_drop': 0.17, 'lip_stretcher': 0.45, 'lip_corner_puller': 0.2, 'lower_lip_depressor': 0.15, 'upper_lip_raiser': 0.25}, {}),
    'vI': ({'jaw_drop': 0.1, 'lip_stretcher': 0.4, 'lip_corner_puller': 0.25, 'lower_lip_depressor': 0.2, 'upper_lip_raiser': 0.25}, {}),
    'vO': ({'jaw_drop': 0.24, 'lip_funneler': 0.55, 'lip_pucker': 0.2, 'upper_lip_raiser': 0.12}, {}),
    'vU': ({'jaw_drop': 0.08, 'lip_pucker': 0.6, 'lip_funneler': 0.35}, {}),
    'vM': ({'lip_pressor': 0.8, 'lip_suck': 0.25, 'chin_raiser_b': 0.2}, {}),
    'vF': ({'jaw_drop': 0.06, 'lip_suck_lb': 0.9, 'lip_suck_rb': 0.9, 'upper_lip_raiser': 0.4, 'chin_raiser_b': 0.3}, {}),
    'vL': ({'jaw_drop': 0.2, 'tongue_up': 0.8, 'lower_lip_depressor': 0.2, 'upper_lip_raiser': 0.15}, {}),
    'vS': ({'jaw_drop': 0.04, 'lip_stretcher': 0.3, 'lower_lip_depressor': 0.4, 'upper_lip_raiser': 0.35}, {}),
    'vC': ({'jaw_drop': 0.1, 'lip_funneler': 0.6, 'upper_lip_raiser': 0.3, 'lower_lip_depressor': 0.3}, {}),
    'jaw': ({'jaw_drop': 0.6}, {}),
    'blink': ({'eyes_closed': 1.0}, {}),
    'lookDown': ({'eyes_look_down': 1.0}, {}),
    'lookUp': ({'eyes_look_up': 1.3}, {}),
    'lookLeft': ({'eyes_look_left': 1.0}, {}),
    'lookRight': ({'eyes_look_right': 1.0}, {}),
    'browUp': ({'inner_brow_raiser': 0.6, 'outer_brow_raiser': 0.7}, {}),
}


def lid_rings(sg):
    """Upper and lower lid margin vertex ids, inner to outer corner."""
    H = gnm.head(); V = H.V
    idx = np.where(H.g('eye_sockets') & H.g('skin_exterior') & (sg * V[:, 0] > 0))[0]
    P = V[idx]; i, o = P[np.argmin(sg * P[:, 0])], P[np.argmax(sg * P[:, 0])]
    slope = (o[1] - i[1]) / (o[0] - i[0])
    up = P[:, 1] > i[1] + slope * (P[:, 0] - i[0])
    order = lambda a: a[np.argsort(sg * V[a, 0])]
    return order(idx[up]), order(idx[~up])


@functools.lru_cache(None)
def head_adj():
    H = gnm.head(); return adjacency(H.Q[H.faces(H.g('skin'), H.Q)], len(H.V))


def seal():
    """Lips melted into smooth skin."""
    H = gnm.head(); V = H.V; A = head_adj()
    c = np.array([0, 0.231, 0.13])
    g = np.clip(np.exp(-(((V - c) / [0.036, 0.02, 0.05]) ** 2).sum(1)) * 1.8, 0, 1) * H.g('skin_exterior')
    # pull the lips' contact line together and flatten onto a smooth membrane
    X = V.copy()
    ext = H.g('skin_exterior')
    ring = (g < 0.05) & ext & (np.linalg.norm(V - c, axis=1) < 0.07) & (V[:, 2] > 0.09)
    # fit a quadratic surface z(x,y) to the surrounding skin
    def basis(P):
        x, y = P[:, 0] - c[0], P[:, 1] - c[1]
        return np.stack([np.ones_like(x), x, y, x * x, y * y, x * y, x * x * y, y ** 3], 1)
    co = np.linalg.lstsq(basis(V[ring]), V[ring, 2], rcond=None)[0]
    zt = basis(V) @ co
    # close the gap: move both lips toward the midline
    X[:, 1] = V[:, 1] + (c[1] - V[:, 1]) * 0.75 * g * np.exp(-((V[:, 1] - c[1]) / 0.012) ** 2)
    X[:, 2] = lerp(V[:, 2], zt + 0.001, g)
    X = smooth(X, A, 20, 0.5, mask=g)
    D = X - V
    inner = H.g('mouth_sock') | H.g('upper_teeth_and_gums', 'lower_teeth_and_gums', 'tongue')
    D[inner] = [0, 0, -0.012]
    return D


@functools.lru_cache(None)
def morphs():
    H, X = gnm.head(), gnm.xr()
    out = {}
    for name, (xr, sem) in EXPR.items():
        d = X.xr(xr) if xr else np.zeros_like(H.V)
        for s, w in sem.items(): d = d + H.delta(gnm.expression(s)) * w
        d[H.g('eyes')] = 0
        out[name] = d
    # make sure a full blink really closes
    out['seal'] = seal()
    return out
