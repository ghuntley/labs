"""ARKit-style face shapes on the GNM head, built from its OpenXR blendshapes."""
import functools
import numpy as np
from geo import *
import gnmh, lids

# channel -> OpenXR weights. Sided channels are listed once without the suffix.
SIDED = {
    'eyeWide': {'upper_lid_raiser': 0.8},
    'eyeSquint': {'lid_tightener': 1.0},
    'browDown': {'brow_lowerer': 1.3},
    'browOuterUp': {'outer_brow_raiser': 1.15},
    'cheekSquint': {'cheek_raiser': 1.0},
    'noseSneer': {'nose_wrinkler': 0.85},
    'mouthSmile': {'lip_corner_puller': 0.85, 'cheek_raiser': 0.2, 'upper_lip_raiser': 0.12},
    'mouthFrown': {'lip_corner_depressor': 1.3},
    'mouthDimple': {'dimpler': 1.0},
    'mouthStretch': {'lip_stretcher': 0.9},
    'mouthPress': {'lip_pressor': 1.3, 'lip_tightener': 0.3},
    'mouthLowerDown': {'lower_lip_depressor': 0.85},
    'mouthUpperUp': {'upper_lip_raiser': 0.8},
}
JAW = 0.9
SINGLE = {
    'eyeLookUp': {'eyes_look_up': 1.4},
    'eyeLookDown': {'eyes_look_down': 1.0},
    'browInnerUp': {'inner_brow_raiser': 1.1},
    'cheekPuff': {'cheek_puff': 0.9},
    'jawOpen': {'jaw_drop': JAW},
    'jawLeft': {'jaw_sideways_left': 0.8},
    'jawRight': {'jaw_sideways_right': 0.8},
    'jawForward': {'jaw_thrust': 0.9},
    'mouthClose': {'lips_toward': JAW * 0.95},
    'mouthFunnel': {'lip_funneler': 0.75},
    'mouthPucker': {'lip_pucker': 0.7},
    'mouthLeft': {'mouth_left': 0.55},
    'mouthRight': {'mouth_right': 0.55},
    'mouthRollLower': {'lip_suck_lb': 1.2, 'lip_suck_rb': 1.2},
    'mouthRollUpper': {'lip_suck_lt': 1.2, 'lip_suck_rt': 1.2},
    'mouthShrugLower': {'chin_raiser_b': 0.8},
    'mouthShrugUpper': {'chin_raiser_t': 0.6},
    'tongueUp': {'tongue_up': 0.45},
    'tongueOut': {'tongue_out': 0.5},
}
ORDER = ["eyeBlinkL", "eyeBlinkR", "eyeWideL", "eyeWideR", "eyeSquintL", "eyeSquintR", "eyeLookUp", "eyeLookDown", "browDownL", "browDownR", "browInnerUp", "browOuterUpL", "browOuterUpR", "cheekPuff", "cheekSquintL", "cheekSquintR", "noseSneerL", "noseSneerR", "jawOpen", "jawLeft", "jawRight", "jawForward", "mouthClose", "mouthFunnel", "mouthPucker", "mouthLeft", "mouthRight", "mouthSmileL", "mouthSmileR", "mouthFrownL", "mouthFrownR", "mouthDimpleL", "mouthDimpleR", "mouthStretchL", "mouthStretchR", "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper", "mouthPressL", "mouthPressR", "mouthLowerDownL", "mouthLowerDownR", "mouthUpperUpL", "mouthUpperUpR", "tongueUp", "tongueOut"]


def head_adj(): return lids.adj()
def lid_rings(sg): return lids.margins(sg)


@functools.lru_cache(None)
def soft_mask():
    H = gnmh.head(); A = head_adj()
    keep = H.g('upper_lip', 'lower_lip', 'mouth_sock', 'eye_sockets').astype(float)
    keep = np.maximum(keep, ss(0.008, 0.003, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))))
    keep = np.clip(smooth(keep, A, 4) * 3, 0, 1)
    return (1 - keep) * H.g('skin_exterior')


def blink(V, J):
    """Per-side closure fitted to one face."""
    H = gnmh.head(); D = lids.close(V, J, gnmh.xr().xr({'eyes_closed': 1.0}))
    D[H.g('eyes')] = 0
    left = (H.V[:, 0] > 0)[:, None]
    return D * left, D * ~left


@functools.lru_cache(None)
def morphs():
    def make():
        H, X = gnmh.head(), gnmh.xr(); out = {}; A = head_adj(); soft = soft_mask()
        out['eyeBlinkL'], out['eyeBlinkR'] = blink(H.V, H.J)
        for n in ORDER[2:]:
            if n in SINGLE: d = X.xr(SINGLE[n])
            else: d = X.xr({k + '_' + n[-1].lower(): w for k, w in SIDED[n[:-1]].items()})
            if not n.startswith(('eye', 'jaw', 'mouthClose', 'tongue')): d = smooth(d, A, 3, 0.5, mask=soft)
            d[H.g('eyes')] = 0
            # the neck's lower edge stays put
            d *= ss(0.10, 0.17, H.V[:, 1])[:, None]
            out[n] = d
        return {k: v.astype(np.float32) for k, v in out.items()}
    return {k: v.astype(float) for k, v in cached('morphs2', make).items()}
