"""The movements of a face (js/cast/channels.js) as displacements of the GNM head, built from its OpenXR shapes."""
import functools
import numpy as np
from scipy.spatial import cKDTree
from geo import *
import headmodel as gnm, lids

JAW = 1.6  # jaw_drop at full jawOpen: incisors about 34 mm apart

# One-sided channels, written for the left side. A trailing '_' takes the side.
SIDED = {
    'eyeWide': {'upper_lid_raiser_': 0.85},
    'eyeSquint': {'lid_tightener_': 1.0, 'eyes_closed_': 0.12},
    'browDown': {'brow_lowerer_': 1.15},
    'browOuterUp': {'outer_brow_raiser_': 1.2},
    'cheekSquint': {'cheek_raiser_': 1.0, 'lid_tightener_': 0.25},
    'noseSneer': {'nose_wrinkler_': 0.85},
    'mouthSmile': {'lip_corner_puller_': 0.75, 'cheek_raiser_': 0.15},
    'mouthFrown': {'lip_corner_depressor_': 1.15},
    'mouthStretch': {'lip_stretcher_': 0.85},
    'mouthPress': {'lip_pressor_': 1.3, 'lip_tightener_': 0.2},
    'mouthUpperUp': {'upper_lip_raiser_': 0.6},
    'mouthLowerDown': {'lower_lip_depressor_': 0.5},
    'mouthDimple': {'dimpler_': 1.0},
    'eyeLookUp': {'eyes_look_up_': 1.8},
    'eyeLookDown': {'eyes_look_down_': 0.9},
}
WHOLE = {
    'jawOpen': {'jaw_drop': JAW},
    'mouthClose': {'lips_toward': JAW},
    'mouthFunnel': {'lip_funneler_lt': 0.7, 'lip_funneler_rt': 0.7, 'lip_funneler_lb': 0.45, 'lip_funneler_rb': 0.45, 'lip_pucker': 0.35},
    'mouthPucker': {'lip_pucker': 0.8},
    'mouthRollLower': {'lip_suck_lb': 1.2, 'lip_suck_rb': 1.2, 'chin_raiser_b': 0.3, 'upper_lip_raiser': 0.4},
    'browInnerUp': {'inner_brow_raiser': 1.15},
    'jawForward': {'jaw_thrust': 0.8},
    'jawLeft': {'jaw_sideways_left': 0.8},
    'jawRight': {'jaw_sideways_right': 0.8},
    'mouthLeft': {'mouth_left': 0.45},
    'mouthRight': {'mouth_right': 0.45},
    'mouthRollUpper': {'lip_suck_lt': 1.3, 'lip_suck_rt': 1.3},
    'mouthShrugUpper': {'chin_raiser_t': 0.7},
    'mouthShrugLower': {'chin_raiser_b': 0.7},
    'cheekPuff': {'cheek_puff': 0.8},
    'tongueUp': {'tongue_up': 0.4},
    'tongueOut': {'tongue_out': 0.45, 'tongue_down': 0.08},
}
CORE = ['jawOpen', 'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthRollLower', 'browInnerUp'] + [n + s for n in
        'eyeBlink eyeWide eyeSquint browDown browOuterUp cheekSquint noseSneer mouthSmile mouthFrown mouthStretch mouthPress mouthUpperUp mouthLowerDown'.split() for s in 'LR']
EXTRA = 'jawForward jawLeft jawRight mouthLeft mouthRight mouthRollUpper mouthShrugUpper mouthShrugLower cheekPuff tongueUp tongueOut nostrilDilate'.split() + \
        [n + s for n in 'mouthDimple eyeLookUp eyeLookDown'.split() for s in 'LR']
CHANNELS = CORE + EXTRA
# Shapes round the eyes that give way to a blink, so that the lids always meet.
GIVE = ['eyeWide', 'eyeSquint', 'eyeLookUp', 'eyeLookDown']


def side(sg):
    return ss(-0.004, 0.004, gnm.head().V[:, 0] * sg)[:, None]


@functools.lru_cache(None)
def lip_rings():
    """(upper, lower) vertex ids along the inner edge of the lips, from the right corner to the left."""
    H = gnm.head(); V = H.V
    lp = next(l for l in loops(H.T[H.faces(H.g('skin_exterior'))]) if np.linalg.norm(V[l].mean(0) - [0, 0.232, 0.123]) < 0.01)
    i0, i1 = int(np.argmin(V[lp, 0])), int(np.argmax(V[lp, 0]))
    lp = np.roll(lp, -i0); k = (i1 - i0) % len(lp)
    a, b = lp[:k + 1], np.r_[lp[k:], lp[0]][::-1]
    return (a, b) if H.G['upper_lip'][a].mean() > H.G['upper_lip'][b].mean() else (b, a)


@functools.lru_cache(None)
def nostrils():
    H = gnm.head(); V = H.V
    return [l for l in loops(H.T[H.faces(H.g('skin_exterior'))]) if abs(V[l].mean(0)[1] - 0.259) < 0.01]


def lip_gap(V):
    u, l = lip_rings(); t = np.linspace(0.3, 0.7, 9)
    return (lids.curve(V[u], t)[:, 1] - lids.curve(V[l], t)[:, 1]).mean()


def seal_lips(V, overlap=0.0004, reach=0.012):
    """Displacement that brings the lips of V together."""
    H = gnm.head(); u, l = lip_rings(); t = np.linspace(0, 1, 80)
    U, L = lids.curve(V[u], t), lids.curve(V[l], t)
    mid = (U + L) / 2
    fix = np.zeros_like(V); w = np.zeros(len(V))
    for ids, sg in ((u, -1), (l, 1)):
        P = V[ids]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s /= s[-1]
        M = np.stack([np.interp(s, t, mid[:, i]) for i in range(3)], 1)
        Q = P.copy(); Q[:, 1] = M[:, 1] + sg * overlap * np.sin(np.pi * s)
        fix[ids] = Q - P; w[ids] = 30
    d = cKDTree(np.concatenate([U, L])).query(V)[0]
    skin = H.g('skin')
    hold = np.where(skin, ss(reach * 0.4, reach * 1.5, d), 1.0)
    return lids.diffuse(fix, w, hold * 2 + 0.01) * skin[:, None]


def flare():
    H = gnm.head(); V = H.V; D = np.zeros_like(V); ext = H.g('skin')
    for sg in (1, -1):
        c = np.array([sg * 0.016, 0.261, 0.128])
        g = np.exp(-(((V - c) / [0.009, 0.008, 0.012]) ** 2).sum(1)) * ext * (V[:, 0] * sg > 0.004)
        D += g[:, None] * [sg * 0.0028, 0.0008, -0.0004]
    return smooth(D, lids.adj(), 2)


@functools.lru_cache(None)
def soft_mask():
    H = gnm.head()
    keep = H.g('upper_lip', 'lower_lip', 'mouth_sock', 'eye_sockets').astype(float)
    keep = np.maximum(keep, ss(0.008, 0.003, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))))
    keep = np.clip(smooth(keep, lids.adj(), 4) * 3, 0, 1)
    return (1 - keep) * H.g('skin_exterior')


@functools.lru_cache(None)
def shared():
    """Displacements common to every head. Blinks are fitted to each head by `blinks`."""
    H, X = gnm.head(), gnm.xr(); A = lids.adj(); soft = soft_mask()
    out = {}
    for n, spec in WHOLE.items(): out[n] = X.xr(spec)
    for n, spec in SIDED.items():
        for s in 'LR': out[n + s] = X.xr({k + s.lower() if k.endswith('_') else k: w for k, w in spec.items()})
    out['nostrilDilate'] = flare()
    for n, d in out.items():
        if n not in ('jawOpen', 'mouthClose') and not n.startswith('tongue'): d = smooth(d, A, 2, 0.5, mask=soft)
        d[H.g('eyes')] = 0; out[n] = d
    # the tongue rides with the jaw
    tg, lo = H.g('tongue'), H.g('lower_teeth_and_gums')
    for n in ('jawOpen', 'jawForward', 'jawLeft', 'jawRight'):
        out[n] = out[n].copy(); out[n][tg] = out[n][lo].mean(0)
    # lips part from the teeth as soon as the jaw stirs
    part = X.xr({'upper_lip_raiser': 0.42, 'lip_stretcher': 0.12}); part[H.g('eyes')] = 0
    out['part'] = smooth(part, A, 2, 0.5, mask=soft)
    # the lips meet exactly when the open jaw is sealed
    out['mouthClose'] = out['mouthClose'] + seal_lips(H.V + out['jawOpen'] + out['mouthClose'])
    return out


# Combinations: (name, a, b). The runtime adds each with weight a*b.
def combos():
    S = shared(); H = gnm.head(); out = {}
    J = S['jawOpen']
    for s in 'LR':
        # a smile on an open jaw: the corner is drawn less far back and the lower lip follows the jaw
        sm = S['mouthSmile' + s]
        out[f'jaw_smile{s}'] = (f'mouthSmile{s}', 'jawOpen', -0.3 * sm * [0.6, 1.0, 1.2] + 0.25 * gnm.xr().xr({'lower_lip_depressor_' + s.lower(): 1}))
        st = S['mouthStretch' + s]
        out[f'jaw_stretch{s}'] = (f'mouthStretch{s}', 'jawOpen', -0.25 * st)
    # an O on an open jaw narrows further and the chin draws in
    fu = S['mouthFunnel']
    out['jaw_funnel'] = ('mouthFunnel', 'jawOpen', gnm.xr().xr({'lip_pucker': 0.4, 'lips_toward': 0.25}))
    pu = S['mouthPucker']
    out['jaw_pucker'] = ('mouthPucker', 'jawOpen', 0.3 * pu)
    # sealing the lips while they are rounded
    out['close_funnel'] = ('mouthFunnel', 'mouthClose', -0.4 * fu + seal_lips(H.V + J + S['mouthClose'] + 0.6 * fu))
    out['close_pucker'] = ('mouthPucker', 'mouthClose', -0.3 * pu + seal_lips(H.V + J + S['mouthClose'] + 0.7 * pu))
    # brows drawn down and up together knit
    for s in 'LR':
        out[f'knit{s}'] = (f'browDown{s}', 'browInnerUp', -0.25 * S['browDown' + s] - 0.2 * S['browInnerUp'] * side(1 if s == 'L' else -1))
    for k, (a, b, d) in out.items():
        d = np.array(d); d[H.g('eyes')] = 0; out[k] = (a, b, d)
    return out


def blinks(V, J):
    """A closure fitted to this head, one per eye."""
    X = gnm.xr(); D = lids.close(V, J, X.xr({'eyes_closed': 1.0}))
    D[gnm.head().g('eyes')] = 0
    return {'eyeBlinkL': D * side(1), 'eyeBlinkR': D * side(-1)}
