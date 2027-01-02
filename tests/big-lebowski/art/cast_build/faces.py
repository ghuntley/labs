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
    'sad':      ({'inner_brow_raiser': 0.9, 'brow_lowerer': 0.25, 'lip_corner_depressor': 0.65, 'chin_raiser_b': 0.4, 'eyes_closed': 0.18, 'eyes_look_down': 0.25}, {}),
    'grief':    ({'inner_brow_raiser': 1.05, 'brow_lowerer': 0.45, 'lip_corner_depressor': 0.85, 'chin_raiser_b': 0.6, 'eyes_closed': 0.4, 'lid_tightener': 0.5, 'cheek_raiser': 0.45, 'lip_stretcher': 0.4, 'jaw_drop': 0.13, 'lower_lip_depressor': 0.25}, {}),
    'disgust':  ({'nose_wrinkler': 0.85, 'upper_lip_raiser': 0.5, 'brow_lowerer': 0.55, 'cheek_raiser': 0.45, 'lid_tightener': 0.35, 'lip_corner_depressor': 0.3}, {'disgust': 0.35}),
    'focus':    ({'brow_lowerer': 0.5, 'lid_tightener': 0.4, 'lip_pressor': 0.3, 'eyes_closed': 0.1}, {}),
    'awe':      ({'inner_brow_raiser': 0.7, 'outer_brow_raiser': 0.5, 'upper_lid_raiser': 0.35, 'jaw_drop': 0.18, 'lip_corner_puller': 0.15}, {}),
    'sleep':    ({'eyes_closed': 1.0, 'jaw_drop': 0.04, 'inner_brow_raiser': 0.1}, {}),
    'effort':   ({'brow_lowerer': 0.85, 'lid_tightener': 0.65, 'cheek_raiser': 0.55, 'nose_wrinkler': 0.45, 'upper_lip_raiser': 0.6, 'lower_lip_depressor': 0.5, 'lip_stretcher': 0.5, 'jaw_drop': 0.06}, {'platysma': 0.35}),
    # comic faces
    'laugh':    ({'lip_corner_puller': 0.6, 'cheek_raiser': 0.6, 'jaw_drop': 0.3, 'upper_lip_raiser': 0.3, 'eyes_closed': 0.35, 'lid_tightener': 0.4}, {'happy': 0.6}),
    'grin':     ({'lip_corner_puller': 0.6, 'cheek_raiser': 0.45, 'upper_lip_raiser': 0.35, 'lower_lip_depressor': 0.3, 'jaw_drop': 0.06}, {'smile_wide': 0.35, 'happy': 0.3}),
    'shout':    ({'brow_lowerer': 0.8, 'jaw_drop': 0.55, 'upper_lip_raiser': 0.5, 'lower_lip_depressor': 0.45, 'lip_stretcher': 0.5, 'upper_lid_raiser': 0.5, 'outer_brow_raiser': 0.3}, {}),
    'skeptic':  ({'outer_brow_raiser_l': 1.0, 'inner_brow_raiser_l': 0.5, 'upper_lid_raiser_l': 0.3, 'brow_lowerer_r': 0.8, 'lid_tightener_r': 0.5, 'lip_corner_depressor_r': 0.3, 'mouth_right': 0.15, 'lip_pressor': 0.3}, {}),
    'confused': ({'inner_brow_raiser_l': 0.9, 'outer_brow_raiser_l': 0.6, 'brow_lowerer_r': 0.6, 'brow_lowerer_l': 0.2, 'lid_tightener_r': 0.4, 'lip_corner_depressor': 0.35, 'mouth_left': 0.25, 'jaw_drop': 0.08, 'chin_raiser_b': 0.3}, {}),
    'weary':    ({'eyes_closed': 0.38, 'inner_brow_raiser': 0.35, 'lip_corner_depressor': 0.3, 'jaw_drop': 0.05}, {}),
    'squint':   ({'eyes_closed': 0.3, 'lid_tightener': 0.8, 'cheek_raiser': 0.4, 'brow_lowerer': 0.5}, {}),
    'wide':     ({'upper_lid_raiser': 0.9, 'inner_brow_raiser': 0.3, 'outer_brow_raiser': 0.4}, {}),
    'frown':    ({'lip_corner_depressor': 0.8, 'chin_raiser_b': 0.5, 'lip_pressor': 0.3}, {}),
    'sneer':    ({'upper_lip_raiser_l': 0.7, 'nose_wrinkler_l': 0.5, 'lip_corner_puller_l': 0.25, 'brow_lowerer': 0.4, 'lid_tightener': 0.3}, {}),
    'pout':     ({'lip_pucker': 0.25, 'chin_raiser_b': 0.6, 'lip_corner_depressor': 0.4, 'inner_brow_raiser': 0.6}, {}),
    'grimace':  ({'lip_stretcher': 0.8, 'upper_lip_raiser': 0.45, 'lower_lip_depressor': 0.5, 'inner_brow_raiser': 0.5, 'brow_lowerer': 0.3, 'jaw_drop': 0.05}, {}),
    'gasp':     ({'jaw_drop': 0.4, 'lip_funneler': 0.3, 'inner_brow_raiser': 0.8, 'outer_brow_raiser': 0.8, 'upper_lid_raiser': 0.7}, {}),
    'browDown': ({'brow_lowerer': 0.9}, {}),
    'browSad':  ({'inner_brow_raiser': 1.0, 'brow_lowerer': 0.2}, {}),
    'tongue':   ({'jaw_drop': 0.3, 'tongue_out': 1.0, 'upper_lip_raiser': 0.3, 'lower_lip_depressor': 0.3}, {}),
    'puff':     ({'cheek_puff': 0.9, 'lip_pressor': 0.5, 'lip_pucker': 0.2}, {}),
    # visemes at full openness. Conversational speech parts the lips by 3 to 10 mm.
    'vA': ({'jaw_drop': 0.28, 'lower_lip_depressor': 0.1, 'upper_lip_raiser': 0.2, 'lip_stretcher': 0.3, 'dimpler': 0.2}, {}),
    'vE': ({'jaw_drop': 0.18, 'lip_stretcher': 0.35, 'lip_corner_puller': 0.12, 'lower_lip_depressor': 0.08, 'upper_lip_raiser': 0.14}, {}),
    'vI': ({'jaw_drop': 0.08, 'lip_stretcher': 0.35, 'lip_corner_puller': 0.18, 'lower_lip_depressor': 0.1, 'upper_lip_raiser': 0.14}, {}),
    'vO': ({'jaw_drop': 0.18, 'lip_funneler': 0.18, 'lip_pucker': 0.12, 'upper_lip_raiser': 0.08, 'lower_lip_depressor': 0.05}, {}),
    'vU': ({'jaw_drop': 0.04, 'lip_pucker': 0.5, 'lip_funneler': 0.1}, {}),
    'vM': ({'lip_pressor': 0.8, 'lip_suck': 0.3, 'chin_raiser_b': 0.15}, {}),
    'vF': ({'jaw_drop': 0.03, 'lip_suck_lb': 0.9, 'lip_suck_rb': 0.9, 'upper_lip_raiser': 0.3, 'chin_raiser_b': 0.2}, {}),
    'vL': ({'jaw_drop': 0.13, 'tongue_up': 0.8, 'lower_lip_depressor': 0.08, 'upper_lip_raiser': 0.14, 'lip_stretcher': 0.15}, {}),
    'vS': ({'jaw_drop': 0.02, 'lip_stretcher': 0.3, 'lower_lip_depressor': 0.16, 'upper_lip_raiser': 0.16}, {}),
    'vC': ({'jaw_drop': 0.04, 'lip_funneler': 0.18, 'lip_pucker': 0.15, 'upper_lip_raiser': 0.08, 'lower_lip_depressor': 0.05}, {}),
    'vUh': ({'jaw_drop': 0.17, 'upper_lip_raiser': 0.1, 'lower_lip_depressor': 0.06, 'lip_stretcher': 0.15}, {}),
    'vTh': ({'jaw_drop': 0.1, 'tongue_out': 0.35, 'tongue_up': 0.5, 'upper_lip_raiser': 0.16, 'lower_lip_depressor': 0.1}, {}),
    'vR': ({'jaw_drop': 0.06, 'lip_funneler': 0.13, 'lip_pucker': 0.25, 'tongue_up': 0.5}, {}),
    'vK': ({'jaw_drop': 0.12, 'upper_lip_raiser': 0.12, 'lower_lip_depressor': 0.08, 'lip_stretcher': 0.2}, {}),
    'jaw': ({'jaw_drop': 0.6}, {}),
    'blink': ({}, {}),
    'lookDown': ({'eyes_look_down': 1.0}, {}),
    'lookUp': ({'eyes_look_up': 1.0}, {}),
    'lookLeft': ({'eyes_look_left': 1.0}, {}),
    'lookRight': ({'eyes_look_right': 1.0}, {}),
    'browUp': ({'inner_brow_raiser': 0.6, 'outer_brow_raiser': 0.7}, {}),
    # single actions, laid over an expression while speaking and listening
    'browUpL': ({'outer_brow_raiser_l': 0.9, 'inner_brow_raiser_l': 0.4}, {}),
    'browUpR': ({'outer_brow_raiser_r': 0.9, 'inner_brow_raiser_r': 0.4}, {}),
    'browDownL': ({'brow_lowerer_l': 0.9, 'lid_tightener_l': 0.3}, {}),
    'browDownR': ({'brow_lowerer_r': 0.9, 'lid_tightener_r': 0.3}, {}),
    'cheek': ({'cheek_raiser': 0.7, 'lid_tightener': 0.35}, {}),
    'smileL': ({'lip_corner_puller_l': 0.6, 'cheek_raiser_l': 0.35}, {'happy_L': 0.2}),
    'smileR': ({'lip_corner_puller_r': 0.6, 'cheek_raiser_r': 0.35}, {'happy_R': 0.2}),
    'press': ({'lip_pressor': 0.7, 'lip_tightener': 0.4, 'chin_raiser_b': 0.2}, {}),
    'lipsApart': ({'jaw_drop': 0.06, 'upper_lip_raiser': 0.1, 'lower_lip_depressor': 0.08}, {}),
    'mouthL': ({'mouth_left': 0.5, 'dimpler_l': 0.3}, {}),
    'mouthR': ({'mouth_right': 0.5, 'dimpler_r': 0.3}, {}),
    'chinUp': ({'chin_raiser_b': 0.7, 'lip_corner_depressor': 0.3}, {}),
    'wrinkle': ({'nose_wrinkler': 0.8, 'upper_lip_raiser': 0.15}, {}),
    'jawFwd': ({'jaw_thrust': 0.7}, {}),
    'stretch': ({'lip_stretcher': 0.7, 'lower_lip_depressor': 0.15}, {}),
    'doubt': ({'inner_brow_raiser_l': 0.6, 'brow_lowerer_r': 0.5, 'lip_corner_depressor_l': 0.4, 'chin_raiser_b': 0.4, 'mouth_right': 0.2}, {}),
    'wince': ({'brow_lowerer': 0.6, 'lid_tightener_l': 0.8, 'lid_tightener_r': 0.4, 'cheek_raiser_l': 0.6, 'lip_stretcher_l': 0.5, 'upper_lip_raiser_l': 0.3, 'eyes_closed': 0.25}, {}),
    'relief': ({'inner_brow_raiser': 0.5, 'eyes_closed': 0.3, 'lip_corner_puller': 0.25, 'jaw_drop': 0.06}, {}),
    'mellow': ({'eyes_closed': 0.22, 'lip_corner_puller': 0.15, 'lip_corner_puller_l': 0.08, 'cheek_raiser': 0.2, 'jaw_drop': 0.03, 'lower_lip_depressor': 0.06}, {'happy': 0.12}),
    'resolve': ({'brow_lowerer': 0.6, 'lid_tightener': 0.4, 'lip_pressor': 0.6, 'chin_raiser_b': 0.4, 'jaw_thrust': 0.3}, {}),
}



def lid_rings(sg):
    """Upper and lower lid margin vertex ids, inner to outer corner."""
    return lids.margins(sg)


def closure(name): return EXPR.get(name, ({}, {}))[0].get('eyes_closed', 0.0)


@functools.lru_cache(None)
def head_adj():
    H = gnm.head(); return adjacency(H.Q[H.faces(H.g('skin'), H.Q)], len(H.V))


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
    if name.endswith('_R'):
        return H.delta(gnm.expression(name[:-2])) * ss(-0.012, 0.02, -H.V[:, 0])[:, None]
    return H.delta(gnm.expression(name))


@functools.lru_cache(None)
def morphs():
    H, X = gnm.head(), gnm.xr()
    out = {}; A = head_adj(); soft = soft_mask()
    for name, (xr, sem) in EXPR.items():
        xr = {k: v for k, v in xr.items() if k != 'eyes_closed'}
        d = X.xr(xr) if xr else np.zeros_like(H.V)
        for s, w in sem.items(): d = d + semantic(s) * w
        if not name.startswith(('v', 'look')) and name not in ('jaw', 'blink', 'tongue'):
            d = smooth(d, A, 5, 0.5, mask=soft)  # no pinched creases
        d[H.g('eyes')] = 0
        out[name] = d
    out['blink'] = lids.close(H.V, H.J, X.xr({'eyes_closed': 1.0}))
    return out
