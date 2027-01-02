"""Facial performance: expressions, visemes and eye controls as vertex deltas on the GNM head."""
import functools
import numpy as np
from geo import *
import gnm, lids

# Each entry: (OpenXR weights, {semantic expression: weight}). 'eyes_closed' is not baked in: the runtime
# closes the lids by that much through the blink, which is fitted to every head.
# A semantic name ending in _L acts on the character's left side only.
EXPR = {
    'smile':    ({'lip_corner_puller': 0.35, 'cheek_raiser': 0.25}, {'happy': 0.42}),
    'smirk':    ({'lip_corner_puller_l': 0.35, 'dimpler_l': 0.3, 'outer_brow_raiser_r': 0.4, 'brow_lowerer_l': 0.15, 'mouth_left': 0.1, 'lip_pressor_r': 0.2}, {'happy_L': 0.45}),
    'angry':    ({'brow_lowerer': 1.0, 'lid_tightener': 0.45, 'nose_wrinkler': 0.3, 'upper_lid_raiser': 0.2, 'lip_pressor': 0.55, 'lip_corner_depressor': 0.35, 'chin_raiser_b': 0.25}, {}),
    'rage':     ({'brow_lowerer': 1.1, 'jaw_drop': 0.4, 'upper_lip_raiser': 0.65, 'lower_lip_depressor': 0.5, 'nose_wrinkler': 0.65, 'upper_lid_raiser': 0.4, 'lip_stretcher': 0.35}, {'snarl': 0.4}),
    'fear':     ({'inner_brow_raiser': 0.95, 'outer_brow_raiser': 0.35, 'brow_lowerer': 0.35, 'upper_lid_raiser': 0.45, 'lip_stretcher': 0.45, 'lip_corner_depressor': 0.2, 'jaw_drop': 0.12, 'lower_lip_depressor': 0.15}, {}),
    'pain':     ({'brow_lowerer': 0.75, 'inner_brow_raiser': 0.65, 'eyes_closed': 0.5, 'lid_tightener': 0.7, 'cheek_raiser': 0.55, 'nose_wrinkler': 0.45, 'lip_stretcher': 0.5, 'upper_lip_raiser': 0.4, 'lower_lip_depressor': 0.35, 'jaw_drop': 0.12}, {'compress': 0.25}),
    'surprise': ({'inner_brow_raiser': 0.7, 'outer_brow_raiser': 0.9, 'upper_lid_raiser': 0.55, 'jaw_drop': 0.3, 'lip_funneler': 0.15}, {'surprise': 0.15}),
    'sad':      ({'inner_brow_raiser': 0.9, 'brow_lowerer': 0.25, 'lip_corner_depressor': 0.65, 'chin_raiser_b': 0.4, 'eyes_closed': 0.1, 'eyes_look_down': 0.2}, {}),
    'grief':    ({'inner_brow_raiser': 1.05, 'brow_lowerer': 0.45, 'lip_corner_depressor': 0.85, 'chin_raiser_b': 0.6, 'eyes_closed': 0.4, 'lid_tightener': 0.5, 'cheek_raiser': 0.45, 'lip_stretcher': 0.4, 'jaw_drop': 0.13, 'lower_lip_depressor': 0.25}, {}),
    'disgust':  ({'nose_wrinkler': 0.85, 'upper_lip_raiser': 0.5, 'brow_lowerer': 0.55, 'cheek_raiser': 0.45, 'lid_tightener': 0.35, 'lip_corner_depressor': 0.3}, {'disgust': 0.35}),
    'focus':    ({'brow_lowerer': 0.5, 'lid_tightener': 0.25, 'upper_lid_raiser': 0.1, 'lip_pressor': 0.3}, {}),
    'awe':      ({'inner_brow_raiser': 0.7, 'outer_brow_raiser': 0.5, 'upper_lid_raiser': 0.35, 'jaw_drop': 0.18, 'lip_corner_puller': 0.15}, {}),
    'sleep':    ({'eyes_closed': 1.0, 'jaw_drop': 0.04, 'inner_brow_raiser': 0.1}, {}),
    'effort':   ({'brow_lowerer': 0.85, 'lid_tightener': 0.65, 'cheek_raiser': 0.55, 'nose_wrinkler': 0.45, 'upper_lip_raiser': 0.6, 'lower_lip_depressor': 0.5, 'lip_stretcher': 0.5, 'jaw_drop': 0.06}, {'platysma': 0.35}),
    # visemes at full openness
    'vA': ({'jaw_drop': 0.28, 'lower_lip_depressor': 0.15, 'upper_lip_raiser': 0.38, 'lip_stretcher': 0.45, 'dimpler': 0.3}, {}),
    'vE': ({'jaw_drop': 0.17, 'lip_stretcher': 0.45, 'lip_corner_puller': 0.2, 'lower_lip_depressor': 0.15, 'upper_lip_raiser': 0.25}, {}),
    'vI': ({'jaw_drop': 0.1, 'lip_stretcher': 0.4, 'lip_corner_puller': 0.25, 'lower_lip_depressor': 0.2, 'upper_lip_raiser': 0.25}, {}),
    'vO': ({'jaw_drop': 0.22, 'lip_funneler': 0.32, 'lip_pucker': 0.06, 'upper_lip_raiser': 0.3, 'lower_lip_depressor': 0.2}, {}),
    'vU': ({'jaw_drop': 0.08, 'lip_pucker': 0.45, 'lip_funneler': 0.28}, {}),
    'vM': ({'lip_pressor': 0.8, 'lip_suck': 0.25, 'chin_raiser_b': 0.2}, {}),
    'vF': ({'jaw_drop': 0.06, 'lip_suck_lb': 0.9, 'lip_suck_rb': 0.9, 'upper_lip_raiser': 0.4, 'chin_raiser_b': 0.3}, {}),
    'vL': ({'jaw_drop': 0.2, 'tongue_up': 0.8, 'lower_lip_depressor': 0.2, 'upper_lip_raiser': 0.3, 'lip_stretcher': 0.2}, {}),
    'vS': ({'jaw_drop': 0.04, 'lip_stretcher': 0.3, 'lower_lip_depressor': 0.4, 'upper_lip_raiser': 0.35}, {}),
    'vC': ({'jaw_drop': 0.1, 'lip_funneler': 0.4, 'upper_lip_raiser': 0.3, 'lower_lip_depressor': 0.25, 'lip_stretcher': 0.1}, {}),
    'jaw': ({'jaw_drop': 0.6}, {}),
    'blink': ({}, {}),
    'lookDown': ({'eyes_look_down': 1.0}, {}),
    'lookUp': ({'eyes_look_up': 1.0}, {}),
    'lookLeft': ({'eyes_look_left': 1.0}, {}),
    'lookRight': ({'eyes_look_right': 1.0}, {}),
    'browUp': ({'inner_brow_raiser': 0.6, 'outer_brow_raiser': 0.7}, {}),
}

# Further expressions, beyond the shared vocabulary.
EXPR.update({
    'shout':    ({'jaw_drop': 0.55, 'brow_lowerer': 0.8, 'upper_lip_raiser': 0.6, 'lower_lip_depressor': 0.6, 'lip_stretcher': 0.5, 'nose_wrinkler': 0.4, 'lid_tightener': 0.5, 'cheek_raiser': 0.4}, {'platysma': 0.4}),
    'strain':   ({'brow_lowerer': 0.9, 'lid_tightener': 0.9, 'cheek_raiser': 0.7, 'nose_wrinkler': 0.6, 'lip_stretcher': 0.8, 'upper_lip_raiser': 0.7, 'lower_lip_depressor': 0.6, 'eyes_closed': 0.35, 'jaw_drop': 0.05}, {'platysma': 0.6}),
    'doubt':    ({'outer_brow_raiser_l': 0.8, 'brow_lowerer_r': 0.6, 'lid_tightener_r': 0.5, 'lip_pressor': 0.4, 'mouth_right': 0.25, 'chin_raiser_b': 0.3}, {}),
    'contempt': ({'lip_corner_puller_r': 0.3, 'dimpler_r': 0.6, 'upper_lip_raiser_r': 0.25, 'brow_lowerer': 0.2, 'eyes_closed': 0.15, 'lip_pressor_l': 0.3}, {}),
    'worry':    ({'inner_brow_raiser': 0.7, 'brow_lowerer': 0.3, 'lip_pressor': 0.35, 'lip_corner_depressor': 0.25, 'upper_lid_raiser': 0.15}, {}),
    'relief':   ({'inner_brow_raiser': 0.35, 'lip_corner_puller': 0.3, 'cheek_raiser': 0.2, 'eyes_closed': 0.3, 'jaw_drop': 0.08}, {}),
    'tired':    ({'eyes_closed': 0.35, 'inner_brow_raiser': 0.2, 'jaw_drop': 0.05, 'lip_corner_depressor': 0.15}, {}),
    'laugh':    ({'lip_corner_puller': 0.6, 'cheek_raiser': 0.6, 'jaw_drop': 0.25, 'lid_tightener': 0.4, 'upper_lip_raiser': 0.3}, {'happy': 0.6}),
    'wince':    ({'lid_tightener': 0.8, 'cheek_raiser': 0.6, 'brow_lowerer': 0.5, 'lip_stretcher': 0.5, 'eyes_closed': 0.4, 'nose_wrinkler': 0.3}, {}),
    'resolve':  ({'brow_lowerer': 0.45, 'lid_tightener': 0.3, 'lip_pressor': 0.5, 'chin_raiser_b': 0.3, 'jaw_thrust': 0.3}, {}),
})

# Single actions layered over expressions. The runtime splits the paired ones into left and right.
ACTIONS = {
    'browDown': {'brow_lowerer': 1.0},
    'browInner': {'inner_brow_raiser': 1.0},
    'browOuter': {'outer_brow_raiser': 1.0},
    'squint': {'lid_tightener': 0.8, 'cheek_raiser': 0.4},
    'widen': {'upper_lid_raiser': 0.8},
    'cheek': {'cheek_raiser': 1.0},
    'sneer': {'nose_wrinkler': 0.8, 'upper_lip_raiser': 0.5},
    'smileC': {'lip_corner_puller': 0.8, 'cheek_raiser': 0.3},
    'frown': {'lip_corner_depressor': 0.9},
    'press': {'lip_pressor': 0.8, 'lip_tightener': 0.4},
    'pucker': {'lip_pucker': 0.8},
    'stretch': {'lip_stretcher': 0.8},
    'lipUp': {'upper_lip_raiser': 0.8},
    'lipDown': {'lower_lip_depressor': 0.8},
    'chin': {'chin_raiser_b': 0.9},
    'puff': {'cheek_puff': 0.8},
    'mouthLeft': {'mouth_left': 0.8},
    'mouthRight': {'mouth_right': 0.8},
    'jawFwd': {'jaw_thrust': 0.8},
    'flare': {'nose_wrinkler': 0.25, 'upper_lip_raiser': 0.1},
}


def lid_rings(sg):
    """Upper and lower lid margin vertex ids, inner to outer corner."""
    return lids.margins(sg)


def closure(name): return EXPR.get(name, ({}, {}))[0].get('eyes_closed', 0.0)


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
def soft_mask():
    """Where an expression's displacement is eased: cheeks and folds, away from the lips and lids."""
    H = gnm.head(); A = head_adj()
    keep = H.g('upper_lip', 'lower_lip', 'mouth_sock', 'eye_sockets').astype(float)
    keep = np.maximum(keep, ss(0.008, 0.003, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))))
    keep = np.clip(smooth(keep, A, 4) * 3, 0, 1)
    return (1 - keep) * H.g('skin_exterior')


def semantic(name):
    H = gnm.head()
    if name.endswith('_L'):
        return H.delta(gnm.expression(name[:-2])) * ss(-0.012, 0.02, H.V[:, 0])[:, None]
    return H.delta(gnm.expression(name))


@functools.lru_cache(None)
def morphs():
    H, X = gnm.head(), gnm.xr()
    out = {}; A = head_adj(); soft = soft_mask()
    for name, (xr, sem) in EXPR.items():
        xr = {k: v for k, v in xr.items() if k != 'eyes_closed'}
        d = X.xr(xr) if xr else np.zeros_like(H.V)
        for s, w in sem.items(): d = d + semantic(s) * w
        if not name.startswith(('v', 'look')) and name not in ('jaw', 'blink'):
            d = smooth(d, A, 5, 0.5, mask=soft)  # no pinched creases
        d[H.g('eyes')] = 0
        out[name] = d
    for name, xr in ACTIONS.items():
        d = X.xr(xr); d[H.g('eyes')] = 0
        out['a_' + name] = d
    out['blink'] = lids.close(H.V, H.J, X.xr({'eyes_closed': 1.0}))
    out['seal'] = seal()
    return out
