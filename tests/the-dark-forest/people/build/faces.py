"""Facial performance on the GNM head: separate actions of brows, lids, cheeks and mouth, which the game mixes
into moods, and the mouth shapes of speech. Adapted from tests/the-matrix/cast/build/faces.py."""
import functools
import numpy as np
from geo import *
import model, lids

# name: (OpenXR weights, {semantic expression: weight}). Names ending in L or R act on one side.
def both(name, xr, sem=None):
    return {name + 'L': ({k + '_l': v for k, v in xr.items()}, {}), name + 'R': ({k + '_r': v for k, v in xr.items()}, {})}


EXPR = {
    **both('browIn', {'inner_brow_raiser': 1.0}),
    **both('browOut', {'outer_brow_raiser': 1.0}),
    **both('browDown', {'brow_lowerer': 1.0}),
    **both('smile', {'lip_corner_puller': 1.0, 'dimpler': 0.2}),
    'squint': ({'lid_tightener': 1.0}, {}),
    'widen': ({'upper_lid_raiser': 1.0}, {}),
    'cheek': ({'cheek_raiser': 1.0}, {}),
    'sneer': ({'nose_wrinkler': 1.0}, {}),
    'sneerL': ({'nose_wrinkler_l': 1.0, 'upper_lip_raiser_l': 0.6}, {}),
    'frown': ({'lip_corner_depressor': 1.0}, {}),
    'stretch': ({'lip_stretcher': 1.0}, {}),
    'lipUp': ({'upper_lip_raiser': 1.0}, {}),
    'lipDown': ({'lower_lip_depressor': 1.0}, {}),
    'press': ({'lip_pressor': 1.0, 'lip_tightener': 0.3}, {}),
    'pucker': ({'lip_pucker': 0.8, 'lip_funneler': 0.3}, {}),
    'chin': ({'chin_raiser_b': 1.0, 'chin_raiser_t': 0.5}, {}),
    'mouthL': ({'mouth_left': 1.0}, {}),
    'happy': ({}, {'happy': 1.0}),
    'jaw': ({'jaw_drop': 0.6}, {}),
    # mouth shapes of speech at full openness
    'vA': ({'jaw_drop': 0.36, 'lower_lip_depressor': 0.2, 'upper_lip_raiser': 0.28, 'lip_stretcher': 0.15, 'dimpler': 0.15}, {}),
    'vE': ({'jaw_drop': 0.13, 'lip_stretcher': 0.5, 'lip_corner_puller': 0.22, 'lower_lip_depressor': 0.25, 'upper_lip_raiser': 0.3}, {}),
    'vO': ({'jaw_drop': 0.24, 'lip_funneler': 0.42, 'lip_pucker': 0.12, 'upper_lip_raiser': 0.3, 'lower_lip_depressor': 0.22}, {}),
    'vU': ({'jaw_drop': 0.08, 'lip_pucker': 0.55, 'lip_funneler': 0.35, 'upper_lip_raiser': 0.1}, {}),
    'vM': ({'lip_pressor': 0.8, 'lip_suck': 0.25, 'chin_raiser_b': 0.2}, {}),
    'vF': ({'jaw_drop': 0.06, 'lip_suck_lb': 0.9, 'lip_suck_rb': 0.9, 'upper_lip_raiser': 0.4, 'chin_raiser_b': 0.3}, {}),
    'vS': ({'jaw_drop': 0.05, 'lip_stretcher': 0.35, 'lower_lip_depressor': 0.4, 'upper_lip_raiser': 0.38}, {}),
    'vC': ({'jaw_drop': 0.1, 'lip_funneler': 0.45, 'upper_lip_raiser': 0.35, 'lower_lip_depressor': 0.3, 'lip_stretcher': 0.1}, {}),
    'vD': ({'jaw_drop': 0.17, 'tongue_up': 0.4, 'lower_lip_depressor': 0.2, 'upper_lip_raiser': 0.28, 'lip_stretcher': 0.2}, {}),
    'blink': ({}, {}),
    'lookDown': ({'eyes_look_down': 1.0}, {}),
    'lookUp': ({'eyes_look_up': 1.0}, {}),
    'lookLeft': ({'eyes_look_left': 1.0}, {}),
    'lookRight': ({'eyes_look_right': 1.0}, {}),
}
SPEECH = ('vA', 'vE', 'vO', 'vU', 'vM', 'vF', 'vS', 'vC', 'vD', 'jaw')


def jaw_of(name): return EXPR[name][0].get('jaw_drop', 0.0)


@functools.lru_cache(None)
def head_adj(): return lids.adj()


@functools.lru_cache(None)
def soft_mask():
    """Where an action's displacement is eased: cheeks and folds, away from the lips and lids."""
    H = model.head(); A = head_adj()
    keep = H.g('upper_lip', 'lower_lip', 'mouth_sock', 'eye_sockets').astype(float)
    keep = np.maximum(keep, ss(0.008, 0.003, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))))
    keep = np.clip(smooth(keep, A, 4) * 3, 0, 1)
    return (1 - keep) * H.g('skin_exterior')


@functools.lru_cache(None)
def morphs():
    def make():
        H, X = model.head(), model.xr()
        out = {}; A = head_adj(); soft = soft_mask()
        for name, (xr, sem) in EXPR.items():
            d = X.xr(xr) if xr else np.zeros_like(H.V)
            for s, w in sem.items(): d = d + H.delta(model.expression(s)) * w
            if name not in SPEECH and not name.startswith('look'):
                d = smooth(d, A, 4, 0.5, mask=soft)  # no pinched creases
            d[H.g('eyes')] = 0
            out[name] = d.astype(np.float32)
        out['blink'] = lids.close(H.V, H.J, X.xr({'eyes_closed': 1.0})).astype(np.float32)
        return out
    import zlib
    return {k: v.astype(float) for k, v in cached(f'morphs_{zlib.crc32(repr(EXPR).encode())}', make).items()}
