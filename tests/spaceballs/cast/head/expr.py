# The shapes a principal face performs with: thirteen visemes, the expressions every face knows, and extra
# one-sided and comic shapes. Each is a mix of OpenXR actions and sampled GNM expressions.
import functools
import numpy as np
from hk import *
import gnmh as gnm, lids

# name: (OpenXR weights, {sampled expression: weight}). '_L' on a sampled name keeps the character's left half.
SHAPES = {
    # ---- speech, at full voice
    'aa': ({'jaw_drop': .36, 'upper_lip_raiser': .3, 'lower_lip_depressor': .2, 'lip_stretcher': .25, 'dimpler': .2}, {}),
    'eh': ({'jaw_drop': .24, 'upper_lip_raiser': .3, 'lower_lip_depressor': .25, 'lip_stretcher': .45, 'lip_corner_puller': .12}, {}),
    'ee': ({'jaw_drop': .12, 'upper_lip_raiser': .35, 'lower_lip_depressor': .3, 'lip_stretcher': .5, 'lip_corner_puller': .25}, {}),
    'oh': ({'jaw_drop': .3, 'lip_funneler': .5, 'lip_pucker': .2, 'upper_lip_raiser': .2, 'lower_lip_depressor': .15}, {'funnel': .2}),
    'oo': ({'jaw_drop': .1, 'lip_pucker': .6, 'lip_funneler': .4}, {'pucker': .2}),
    'mm': ({'lip_pressor': .9, 'lip_suck': .3, 'chin_raiser_b': .25, 'lip_tightener': .3}, {}),
    'ff': ({'jaw_drop': .05, 'lip_suck_lb': 1., 'lip_suck_rb': 1., 'upper_lip_raiser': .45, 'chin_raiser_b': .35}, {}),
    'th': ({'jaw_drop': .16, 'tongue_out': .45, 'tongue_up': .3, 'upper_lip_raiser': .35, 'lower_lip_depressor': .25, 'lip_stretcher': .15}, {}),
    'dd': ({'jaw_drop': .17, 'tongue_up': .9, 'upper_lip_raiser': .3, 'lower_lip_depressor': .25, 'lip_stretcher': .25}, {}),
    'kk': ({'jaw_drop': .2, 'tongue_down': .4, 'upper_lip_raiser': .25, 'lower_lip_depressor': .2, 'lip_stretcher': .3}, {}),
    'ch': ({'jaw_drop': .1, 'lip_funneler': .55, 'upper_lip_raiser': .4, 'lower_lip_depressor': .35, 'lip_pucker': .1}, {}),
    'ss': ({'jaw_drop': .04, 'upper_lip_raiser': .4, 'lower_lip_depressor': .4, 'lip_stretcher': .35}, {}),
    'rr': ({'jaw_drop': .14, 'lip_funneler': .4, 'lip_pucker': .25, 'upper_lip_raiser': .25, 'tongue_up': .5}, {}),
    # ---- eyes
    'blink': ({}, {}),
    'gaze': ({'eyes_look_left': 1.}, {}),      # toward the character's left; negative looks right
    'look': ({'eyes_look_up': 1.}, {}),        # up; negative looks down
    # ---- feelings
    'smile': ({'lip_corner_puller': .6, 'cheek_raiser': .55, 'lid_tightener': .15}, {'happy': .45}),
    'smirk': ({'lip_corner_puller_l': .7, 'dimpler_l': .4, 'cheek_raiser_l': .5, 'outer_brow_raiser_l': .7, 'brow_lowerer_r': .35, 'mouth_left': .12, 'lip_pressor_r': .3}, {'happy_L': .4}),
    'frown': ({'brow_lowerer': 1.1, 'lid_tightener': .2, 'nose_wrinkler': .3, 'upper_lid_raiser': .35, 'lip_corner_depressor': .5, 'lip_pressor': .35, 'chin_raiser_b': .2}, {}),
    'sad': ({'inner_brow_raiser': 1.1, 'brow_lowerer': .25, 'lip_corner_depressor': .8, 'chin_raiser_b': .45, 'eyes_look_down': .2}, {}),
    'wide': ({'upper_lid_raiser': .9, 'inner_brow_raiser': .5, 'outer_brow_raiser': .6}, {}),
    'sneer': ({'nose_wrinkler': .9, 'upper_lip_raiser_l': .6, 'upper_lip_raiser_r': .4, 'brow_lowerer': .5, 'cheek_raiser': .4, 'lid_tightener': .3}, {'disgust': .35}),
    'brow': ({'inner_brow_raiser': .9, 'outer_brow_raiser': 1.2, 'upper_lid_raiser': .2}, {}),
    'squint': ({'lid_tightener': .8, 'cheek_raiser': .4, 'eyes_closed': .12}, {}),
    'grin': ({'upper_lip_raiser': .35, 'lower_lip_depressor': .3, 'lip_stretcher': .5, 'lip_corner_puller': .4, 'jaw_drop': .06}, {'smile_wide': .4}),
    'pout': ({'lip_pucker': .7, 'lip_funneler': .2, 'chin_raiser_b': .3}, {'pucker': .3}),
    'jaw': ({'jaw_drop': .65, 'lower_lip_depressor': .15, 'lip_stretcher': .3}, {}),
    'puff': ({'cheek_puff': 1.5, 'lip_pressor': .4}, {'blow': .9}),
    # ---- more for the principals
    'laugh': ({'jaw_drop': .3, 'lip_corner_puller': .6, 'cheek_raiser': .7, 'lid_tightener': .4, 'upper_lip_raiser': .2}, {'happy': .5}),
    'shout': ({'jaw_drop': .5, 'brow_lowerer': 1., 'upper_lip_raiser': .5, 'lower_lip_depressor': .4, 'nose_wrinkler': .5, 'upper_lid_raiser': .5, 'lip_stretcher': .3}, {'snarl': .3}),
    'gasp': ({'jaw_drop': .35, 'lip_funneler': .35, 'inner_brow_raiser': .7, 'outer_brow_raiser': .7, 'upper_lid_raiser': .8}, {'surprise': .3}),
    'wince': ({'brow_lowerer': .7, 'inner_brow_raiser': .6, 'lid_tightener': .8, 'eyes_closed': .35, 'cheek_raiser': .6, 'nose_wrinkler': .5, 'lip_stretcher': .5, 'upper_lip_raiser': .4, 'lower_lip_depressor': .35}, {}),
    'fear': ({'inner_brow_raiser': 1., 'outer_brow_raiser': .4, 'brow_lowerer': .4, 'upper_lid_raiser': .7, 'lip_stretcher': .6, 'lip_corner_depressor': .3, 'jaw_drop': .1}, {}),
    'browL': ({'outer_brow_raiser_l': 1.3, 'inner_brow_raiser_l': .6, 'upper_lid_raiser_l': .2}, {}),
    'browR': ({'outer_brow_raiser_r': 1.3, 'inner_brow_raiser_r': .6, 'upper_lid_raiser_r': .2}, {}),
    'smileL': ({'lip_corner_puller_l': .8, 'cheek_raiser_l': .5}, {}),
    'smileR': ({'lip_corner_puller_r': .8, 'cheek_raiser_r': .5}, {}),
    'sneerL': ({'upper_lip_raiser_l': .8, 'nose_wrinkler_l': .8, 'lip_corner_depressor_r': .2}, {}),
    'cheek': ({'cheek_raiser': 1.}, {}),
    'worry': ({'inner_brow_raiser': 1.3, 'brow_lowerer': .3}, {}),
    'glower': ({'brow_lowerer': 1.0, 'upper_lid_raiser': .3}, {}),
    'flare': ({'upper_lip_raiser': .15, 'nose_wrinkler': .25}, {}),
    'aside': ({'mouth_left': .5, 'jaw_sideways_left': .3}, {}),   # negative goes right
    'tongue': ({'jaw_drop': .3, 'tongue_out': 1.3, 'tongue_down': .4}, {'tongue': .5}),
    'press': ({'lip_pressor': .8, 'chin_raiser_b': .3, 'lip_corner_depressor': .2}, {}),
}
VISEMES = 'aa eh ee oh oo mm ff th dd kk ch ss rr'.split()
# which wrinkle layer each shape draws out: forehead, around the eyes, between the brows and beside the mouth
WRINKLE = {'brow': (1, 0, 0), 'wide': (.7, 0, 0), 'gasp': (1, 0, 0), 'browL': (.5, 0, 0), 'browR': (.5, 0, 0), 'sad': (.6, 0, .3), 'worry': (.7, 0, .3), 'fear': (.8, 0, .3),
           'smile': (0, .8, .6), 'laugh': (0, 1, .8), 'grin': (0, .4, .6), 'smirk': (.3, .4, .4), 'squint': (0, .9, 0), 'cheek': (0, .7, .3), 'wince': (.3, 1, .8),
           'frown': (0, .3, 1), 'glower': (0, 0, .8), 'sneer': (0, .5, 1), 'shout': (0, .3, 1), 'sneerL': (0, .2, .5), 'smileL': (0, .4, .3), 'smileR': (0, .4, .3)}


@functools.lru_cache(None)
def sampled(name):
    H = gnm.head()
    if name.endswith('_L'): return H.delta(gnm.expression(name[:-2])) * ss(-0.012, 0.02, H.V[:, 0])[:, None]
    return H.delta(gnm.expression(name))


@functools.lru_cache(None)
def soft():
    """Cheeks and folds, away from lips and lids, where displacement is eased so that nothing pinches."""
    H = gnm.head(); A = lids.adj()
    keep = H.g('upper_lip', 'lower_lip', 'mouth_sock', 'eye_sockets').astype(float)
    keep = np.maximum(keep, ss(0.008, 0.003, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))))
    return (1 - np.clip(smooth(keep, A, 4) * 3, 0, 1)) * H.g('skin_exterior')


def mix(xr, sem={}):
    H, X = gnm.head(), gnm.xr()
    d = X.xr(xr) if xr else np.zeros_like(H.V)
    for s, w in sem.items(): d = d + sampled(s) * w
    return d


@functools.lru_cache(None)
def shapes():
    """Deltas on the template, without the blink, which is fitted to each face."""
    def make():
        H = gnm.head(); A = lids.adj(); out = {}
        for n, (xr, sem) in SHAPES.items():
            d = mix(xr, sem)
            if n not in VISEMES and n not in ('jaw', 'gaze', 'look'): d = smooth(d, A, 4, 0.5, mask=soft())
            d[H.g('eyes')] = 0
            # speech stays below the eyes
            if n in VISEMES: d *= ss(0.30, 0.275, H.V[:, 1])[:, None]
            out[n] = d.astype(np.float32)
        return out
    return cached('shapes3', make)


def for_face(V, J):
    S = {k: v.astype(float) for k, v in shapes().items()}
    S['blink'] = lids.close(V, J, gnm.xr().xr({'eyes_closed': 1.0}))
    S['blink'][gnm.head().g('eyes')] = 0
    return S
