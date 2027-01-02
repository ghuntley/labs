"""Every face shape of head.py, made from the scanned expressions of the GNM head."""
import functools, zlib
import numpy as np
from common import *
from mesh import *
import ghead as gnm

# name -> (OpenXR units, scanned expressions). A scanned expression ending ':low' or ':up' acts on the lower or upper face only.
R = {
    'aa': ({'jaw_drop': .6, 'upper_lip_raiser': .35, 'chin_raiser_b': .28}, {}),
    'oh': ({'jaw_drop': .4, 'lip_pucker': .5, 'lip_funneler': .15, 'chin_raiser_b': .15}, {'funnel:low': .3}),
    'oo': ({'jaw_drop': .15, 'lip_pucker': .8, 'lip_funneler': .12}, {'pucker:low': .35}),
    'ee': ({'jaw_drop': .14, 'lip_stretcher': .35, 'lip_corner_puller': .2, 'upper_lip_raiser': .22, 'lower_lip_depressor': .05}, {}),
    'ff': ({'jaw_drop': .06, 'lip_suckb': .9, 'upper_lip_raiser': .4, 'chin_raiser_b': .3}, {}),
    'jaw': ({'jaw_drop': .8}, {}),
    'smile': ({'lip_corner_puller': .75, 'cheek_raiser': .5}, {'happy': .35}),
    'frown': ({'lip_corner_depressor': 1.3, 'chin_raiser_b': .25}, {}),
    'press': ({'lip_pressor': 1.0, 'lip_suck': .2, 'chin_raiser_b': .15}, {}),
    'stretch': ({'lip_stretcher': .55, 'lower_lip_depressor': .3, 'upper_lip_raiser': .2}, {'platysma:low': .25}),
    'sneer': ({'nose_wrinkler': .6, 'upper_lip_raiser': .35}, {'disgust:low': .2}),
    'browDown': ({'brow_lowerer': .75}, {}),
    'browIn': ({'inner_brow_raiser': 1.0, 'brow_lowerer': .12}, {}),
    'browUp': ({'inner_brow_raiser': .5, 'outer_brow_raiser': .7}, {}),
    'wide': ({'upper_lid_raiser': .8}, {}),
    'squint': ({'lid_tightener': .7, 'cheek_raiser': .25}, {'squint:up': .15}),
    'lookDown': ({'eyes_look_down': .75}, {}),
    'lookUp': ({'eyes_look_up': 1.2}, {}),
    # visemes
    'PP': ({'lip_pressor': 1.0, 'lip_suck': .3, 'chin_raiser_b': .2}, {}),
    'FF': ({'jaw_drop': .06, 'lip_suckb': 1.0, 'upper_lip_raiser': .4, 'chin_raiser_b': .3}, {}),
    'TH': ({'jaw_drop': .2, 'upper_lip_raiser': .22, 'chin_raiser_b': .08, 'tongue_out': .45, 'tongue_up': .12}, {}),
    'DD': ({'jaw_drop': .22, 'lip_stretcher': .12, 'upper_lip_raiser': .2, 'chin_raiser_b': .1, 'tongue_up': .4}, {}),
    'kk': ({'jaw_drop': .3, 'lip_stretcher': .1, 'upper_lip_raiser': .2, 'chin_raiser_b': .12}, {}),
    'CH': ({'jaw_drop': .12, 'lip_funneler': .25, 'lip_pucker': .3, 'tongue_up': .2}, {'funnel:low': .15}),
    'SS': ({'jaw_drop': .08, 'lip_stretcher': .25, 'upper_lip_raiser': .22, 'lower_lip_depressor': .1, 'tongue_up': .15}, {}),
    'nn': ({'jaw_drop': .26, 'upper_lip_raiser': .2, 'chin_raiser_b': .1, 'tongue_up': .45}, {}),
    'RR': ({'jaw_drop': .18, 'lip_funneler': .15, 'lip_pucker': .45, 'tongue_up': .3}, {'pucker:low': .2}),
    'E': ({'jaw_drop': .4, 'lip_stretcher': .3, 'lip_corner_puller': .1, 'upper_lip_raiser': .28, 'chin_raiser_b': .18}, {}),
    'I': ({'jaw_drop': .24, 'lip_stretcher': .38, 'lip_corner_puller': .18, 'upper_lip_raiser': .24, 'lower_lip_depressor': .04}, {}),
    'O': ({'jaw_drop': .4, 'lip_pucker': .55, 'lip_funneler': .18, 'chin_raiser_b': .15}, {'funnel:low': .35}),
    'U': ({'jaw_drop': .2, 'lip_pucker': .8, 'lip_funneler': .12}, {'pucker:low': .4}),
    # the rest
    'browOuter': ({'outer_brow_raiser': 1.0}, {}),
    'cheek': ({'cheek_raiser': .8, 'lid_tightener': .15}, {}),
    'puff': ({'cheek_puff': .9}, {}),
    'lipUp': ({'upper_lip_raiser': .9}, {}),
    'lipDown': ({'lower_lip_depressor': 1.0}, {}),
    'dimple': ({'dimpler': 1.0}, {}),
    'pucker': ({'lip_pucker': .9}, {}),
    'funnel': ({'lip_funneler': .9, 'jaw_drop': .1}, {}),
    'rollUp': ({'lip_suckt': 1.0}, {}),
    'rollLow': ({'lip_suckb': 1.0}, {}),
    'chin': ({'chin_raiser_b': .7, 'chin_raiser_t': .5}, {}),
    'mouthL': ({'mouth_left': .5}, {}), 'mouthR': ({'mouth_right': .5}, {}),
    'mouthClose': ({'lips_toward': .76}, {}),
    'jawL': ({'jaw_sideways_left': .8}, {}), 'jawR': ({'jaw_sideways_right': .8}, {}), 'jawFwd': ({'jaw_thrust': .8}, {}),
    'tongueUp': ({'tongue_up': .45}, {}), 'tongueOut': ({'tongue_out': 1.0}, {}),
    'neckTense': ({'lip_stretcher': .12}, {'platysma:low': .6}),
    'c_jawSmileL': ({'upper_lip_raiser_l': .25, 'lower_lip_depressor_l': .2, 'cheek_raiser_l': .2}, {}),
    'c_jawSmileR': ({'upper_lip_raiser_r': .25, 'lower_lip_depressor_r': .2, 'cheek_raiser_r': .2}, {}),
    'c_jawFrown': ({'lip_stretcher': .12, 'lower_lip_depressor': .06}, {}),
    'c_browWorry': ({'inner_brow_raiser': .3, 'brow_lowerer': .25}, {}),
    'c_jawStretch': ({'lip_stretcher': .2, 'upper_lip_raiser': .1}, {}),
}
# Millimetres the lips part at full weight, in the proportions perform/speech.js expects of each viseme.
GAP = {'aa': 20, 'E': 14, 'O': 15, 'I': 10, 'U': 8, 'kk': 9.5, 'nn': 9, 'DD': 8.5, 'TH': 8.5, 'RR': 8, 'CH': 8, 'SS': 5.5, 'oh': 13, 'oo': 6.5, 'ee': 8, 'jaw': 24}
VIS = 'PP FF TH DD kk CH SS nn RR aa E I O U oh oo ee ff jaw'.split()
# lift of the back of the tongue
BACK = {'kk': .008, 'I': .005, 'U': .006, 'O': .003, 'RR': .004}


@functools.lru_cache(None)
def scanned(name):
    H = gnm.head(); n, _, part = name.partition(':'); d = H.delta(gnm.expression(n))
    d = (d + d[H.mirror] * [-1, 1, 1]) / 2
    low = sstep(.285, .265, H.V[:, 1])
    if part == 'low': d = d * low[:, None]
    if part == 'up': d = d * (1 - low)[:, None]
    return d


@functools.lru_cache(None)
def soft():
    H = gnm.head(); keep = np.maximum(H.g('upper_lip', 'lower_lip', 'mouth_sock', 'eye_sockets'), sstep(.008, .003, gnm.lid_dist()))
    return (1 - np.clip(smooth(keep.astype(float), gnm.adj(), 4) * 3, 0, 1)) * H.g('skin_exterior')


def gap(d):
    u, l = gnm.lip_rings(); return (d[u[len(u) // 2], 1] - d[l[len(l) // 2], 1]) * 1000


def make(name):
    H, X = gnm.head(), gnm.xr(); xr, sc = R[name]; d = X.xr(xr) if xr else np.zeros_like(H.V)
    for s, w in sc.items(): d = d + scanned(s) * w
    if name in GAP:   # the jaw makes up the difference
        j = X.xr({'jaw_drop': 1.}); d = d + j * max((GAP[name] - gap(d)) / gap(j), -xr.get('jaw_drop', 0))
    if name not in VIS and not name.startswith(('look', 'tongue', 'jaw')): d = msmooth(d, gnm.adj(), 4, .5, soft())
    if name in BACK:
        t = H.g('tongue'); d[t, 1] += BACK[name] * sstep(.11, .08, H.V[t, 2])
    d[H.g('eyes')] = 0
    return d


def half(d, s, e=.015):
    x = gnm.head().V[:, 0]; return d * (sstep(-e, e, x) if s == 'L' else sstep(e, -e, x))[:, None]


def flare():
    H = gnm.head(); V = H.V; d = np.zeros_like(V)
    for sg in (1, -1):
        w = np.exp(-(((V - [sg * .016, .264, .128]) / [.009, .008, .012]) ** 2).sum(1)) * H.g('skin')
        d += w[:, None] * [sg * .003, .0008, -.0004]
    return smooth(d, gnm.adj(), 3)


def blink(V=None, J=None):
    H = gnm.head(); d = gnm.close(H.V if V is None else V, H.J if J is None else J, gnm.xr().xr({'eyes_closed': 1.})); d[H.g('eyes')] = 0; return d


def deltas():
    from head import SHAPES, CORRECTIVES
    def build():
        out = {'blink': blink(), 'flare': flare()}
        for n in list(SHAPES) + list(CORRECTIVES):
            if n in out: continue
            if n in R: out[n] = make(n); continue
            b, s = n[:-1], n[-1]
            if b not in out: out[b] = make(b)
            out[n] = half(out[b], s, .004 if b in ('blink', 'wide', 'squint', 'browUp', 'browOuter', 'browDown') else .015)
        return {n: out[n].astype(np.float32) for n in list(SHAPES) + list(CORRECTIVES)}
    return cached(f'gexpr4_{zlib.crc32(repr((R, GAP, BACK)).encode()):08x}', build)
