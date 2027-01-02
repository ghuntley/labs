"""ARKit-style shapes and correctives as vertex deltas on the GNM head. Calibration follows the one the
face performer (js/cast/kit/face) was tuned against, with a slightly stronger smile and stretch."""
import functools
import numpy as np
from geo import *
import gnm, lids

JAW = 1.05 # share of the model's jaw drop that counts as jawOpen = 1


def _sided(table):
    out = {}
    for k, v in table.items():
        for S, s in (('L', 'l'), ('R', 'r')):
            out[k + S] = {n.replace('#', s): w for n, w in v.items()}
    return out


# channel -> {OpenXR shape or '@semantic': weight}
SHAPES = {
    **_sided({
        'eyeWide': {'upper_lid_raiser_#': 1.0},
        'eyeSquint': {'lid_tightener_#': 1.1},
        'browDown': {'brow_lowerer_#': 1.0},
        'browOuterUp': {'outer_brow_raiser_#': 1.2},
        'browInnerUp': {'inner_brow_raiser_#': 1.1},
        'cheekSquint': {'cheek_raiser_#': 1.1},
        'noseSneer': {'nose_wrinkler_#': 0.9},
        'mouthSmile': {'lip_corner_puller_#': 0.68, 'cheek_raiser_#': 0.25},
        'mouthFrown': {'lip_corner_depressor_#': 1.2},
        'mouthDimple': {'dimpler_#': 1.0},
        'mouthStretch': {'lip_stretcher_#': 1.1},
        'mouthPress': {'lip_pressor_#': 1.4},
        'mouthLowerDown': {'lower_lip_depressor_#': 0.9},
        'mouthUpperUp': {'upper_lip_raiser_#': 0.8},
    }),
    'eyeLookUp': {'eyes_look_up': 1.5}, 'eyeLookDown': {'eyes_look_down': 1.0},
    'eyeLookLeft': {'eyes_look_left': 1.2}, 'eyeLookRight': {'eyes_look_right': 1.2},
    'browInnerUp': {'inner_brow_raiser': 1.1},
    'cheekPuff': {'cheek_puff': 0.9}, 'cheekSuck': {'cheek_suck': 1.2},
    'jawOpen': {'jaw_drop': JAW}, 'jawLeft': {'jaw_sideways_left': 1.0}, 'jawRight': {'jaw_sideways_right': 1.0},
    'jawForward': {'jaw_thrust': 1.0},
    'mouthClose': {'lips_toward': JAW},
    'mouthFunnel': {'lip_funneler': 0.7, 'lip_pucker': 0.15},
    'mouthPucker': {'lip_pucker': 0.8},
    'mouthLeft': {'mouth_left': 0.6}, 'mouthRight': {'mouth_right': 0.6},
    'mouthRollLower': {'lip_suck_lb': 1.3, 'lip_suck_rb': 1.3}, 'mouthRollUpper': {'lip_suck_lt': 1.3, 'lip_suck_rt': 1.3},
    'mouthShrugLower': {'chin_raiser_b': 0.8}, 'mouthShrugUpper': {'chin_raiser_t': 0.7},
    'lipTighten': {'lip_tightener': 1.0},
    'neckTension': {'@platysma': 0.8},
    'tongueOut': {'tongue_out': 0.6}, 'tongueUp': {'tongue_up': 0.4},
}

# Correctives: name -> ([drivers], mode, {shape: weight}). Applied with weight = product of the drivers.
CORRECTIVES = {}
for S, s in (('L', 'l'), ('R', 'r')):
    CORRECTIVES[f'c_jaw_smile{S}'] = (['jawOpen', 'mouthSmile' + S], {'lip_corner_puller_' + s: -0.25, 'lip_stretcher_' + s: 0.2})
    CORRECTIVES[f'c_funnel_smile{S}'] = (['mouthFunnel', 'mouthSmile' + S], {'lip_corner_puller_' + s: -0.2, f'lip_funneler_{s}t': -0.15, f'lip_funneler_{s}b': -0.15})
    CORRECTIVES[f'c_brow_{S}'] = (['browInnerUp', 'browDown' + S], {'inner_brow_raiser_' + s: 0.25})
CORRECTIVES['c_jaw_funnel'] = (['jawOpen', 'mouthFunnel'], {'lip_funneler': -0.25, 'lip_pucker': 0.1})
CORRECTIVES['c_jaw_pucker'] = (['jawOpen', 'mouthPucker'], {'lip_pucker': -0.3, 'lip_funneler': 0.15})

EXTRA = ['eyeLookLeft', 'eyeLookRight', 'browInnerUpL', 'browInnerUpR', 'cheekSuck', 'nostrilDilate', 'lipTighten', 'neckTension', 'tongueOut', 'tongueUp']


@functools.lru_cache(None)
def head_adj(): return lids.adj()
def lid_rings(sg): return lids.margins(sg)


@functools.lru_cache(None)
def semantic(name): return gnm.head().delta(gnm.expression(name))


def mix(spec):
    H, X = gnm.head(), gnm.xr()
    xr = {k: w for k, w in spec.items() if not k.startswith('@')}
    d = X.xr(xr) if xr else np.zeros_like(H.V)
    for k, w in spec.items():
        if k.startswith('@'): d = d + semantic(k[1:]) * w
    d[H.g('eyes')] = 0
    return d


def flare():
    H = gnm.head(); V = H.V; D = np.zeros_like(V)
    for sg in (1, -1):
        c = np.array([sg * 0.016, 0.262, 0.128])
        w = np.exp(-(((V - c) / [0.008, 0.008, 0.012]) ** 2).sum(1)) * H.g('skin')
        D += w[:, None] * [sg * 0.0028, 0.0012, -0.0005]
    return D


def blink(V, J):
    """Per-side closures fitted to one head."""
    D = lids.close(V, J, gnm.xr().xr({'eyes_closed': 1.0}))
    D[gnm.head().g('eyes')] = 0
    k = ss(-0.006, 0.006, gnm.head().V[:, 0])[:, None]
    return {'eyeBlinkL': D * k, 'eyeBlinkR': D * (1 - k)}


@functools.lru_cache(None)
def morphs():
    """Template deltas for every channel."""
    def make():
        H = gnm.head(); out = {}
        for k, v in SHAPES.items(): out[k] = mix(v)
        for k, (_, v) in CORRECTIVES.items(): out[k] = mix(v)
        out['nostrilDilate'] = flare()
        out.update(blink(H.V, H.J))
        return {k: v.astype(np.float32) for k, v in out.items()}
    return {k: v.astype(float) for k, v in cached('morphs_k1', make).items()}


def jaw_share():
    """How much of a full jawOpen each channel carries."""
    return {k: round(v['jaw_drop'] / JAW, 3) for k, v in SHAPES.items() if 'jaw_drop' in v}


@functools.lru_cache(None)
def jaw_hinge():
    """Hinge point and angle (radians at jawOpen = 1) that best explain the lower teeth's motion."""
    H = gnm.head(); k = H.g('lower_teeth_and_gums')
    A = H.V[k][:, 1:]; B = (H.V + morphs()['jawOpen'])[k][:, 1:]
    ca, cb = A.mean(0), B.mean(0)
    U, _, Vt = np.linalg.svd((A - ca).T @ (B - cb)); R = (U @ Vt).T
    t = cb - R @ ca; c = np.linalg.solve(np.eye(2) - R, t)
    ang = np.arctan2(R[1, 0], R[0, 0])  # rotation in (y, z): positive takes +y toward +z
    return np.array([0, c[0], c[1]]), float(ang)  # about +x, positive opens downward
