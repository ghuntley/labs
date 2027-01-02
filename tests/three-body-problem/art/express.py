"""Facial shapes for each figure, mixed from the blend shapes of the Rocketbox head it was built on
(dumped by dump_face.py). The mixes follow tests/hyperion/art/cast.py, which pushes the slight authored expressions."""
import os
import numpy as np
from scipy.spatial import cKDTree
from common import SRC, BI

PAIRS = {'BrowDown': (1, 2), 'BrowOuterUp': (4, 5), 'CheekSquint': (7, 8), 'EyeBlink': (9, 10), 'EyeWide': (21, 22), 'EyeSquint': (19, 20),
         'MouthFrown': (30, 31), 'MouthPress': (36, 37), 'MouthSmile': (44, 45), 'MouthUpperUp': (48, 49), 'NoseSneer': (50, 51)}


def both(k, w):
    a, b = PAIRS[k]; return [(f'AK_{a:02}_{k}Left', w), (f'AK_{b:02}_{k}Right', w)]


SHAPES = {
    # speech
    'aa': [('AA_VI_10_aa', 1)],
    'oo': [('AA_VI_13_O', 1), ('AA_VI_14_U', .6)],
    'ee': [('AA_VI_11_E', 1.2), ('AA_VI_12_I', .6)],
    'ff': [('AA_VI_02_FF', 1)],
    'mm': [('AA_VI_01_PP', 1.2)] + both('MouthPress', .4),
    # eyes
    'blink': both('EyeBlink', 1),
    'gaze': [('AU_61_EyesTurnLeft', .6)],
    'gazeup': [('AU_63_EyesUp', 1)],
    # feeling
    'smile': both('MouthSmile', 2.0) + both('CheekSquint', .9) + both('EyeSquint', .8),
    'smirk': [('AK_44_MouthSmileLeft', 2.4), ('AK_45_MouthSmileRight', .5), ('AK_07_CheekSquintLeft', .8), ('AK_04_BrowOuterUpLeft', 1.3), ('AK_02_BrowDownRight', 1.0)],
    'frown': both('BrowDown', 1.8) + both('NoseSneer', .5) + both('EyeSquint', .7) + both('MouthFrown', 1.4) + both('MouthPress', .4),
    'sad': [('AK_03_BrowInnerUp', .9)] + both('MouthFrown', 1.8) + [('AU_41_LidDroop', .6), ('AK_42_MouthShrugLower', .2)],
    'wide': both('EyeWide', 1.5) + both('BrowOuterUp', 1.5) + [('AK_03_BrowInnerUp', .5)],
    'sneer': both('NoseSneer', 1.3) + both('MouthUpperUp', .9) + both('BrowDown', 1.0) + both('EyeSquint', .8),
}
RANGE = .04
_cache = {}


def source(name):
    if name not in _cache:
        p = f'{SRC}/face/{name}.npz'
        if not os.path.exists(p): _cache[name] = None
        else:
            d = np.load(p); keys = [str(k) for k in d['keys']]; D = d['D'].astype(np.float32)
            _cache[name] = (cKDTree(d['V']), np.stack([sum(D[:, keys.index(k)] * w for k, w in mix) for mix in SHAPES.values()], 1))
    return _cache[name]


def shapes(f, parts):
    """[n, K, 3] offsets for the emitted parts of a figure, or None when it has no moving face.
    parts: list of (owner, V, W)."""
    if getattr(f, 'stretch', None) or getattr(f, 'still', False): return None
    src = source(f.h.name)
    if src is None: return None
    tree, S = src; K = len(SHAPES); g = f.h.grow

    def of(part):
        dist, i = tree.query(part.V0 / g); out = S[i].copy(); out[dist > 2e-4] = 0; return out
    head = of(f.head)
    # beards follow the chin they hang from
    o = (f.J['eyeL'] + f.J['eyeR']) / 2; V = f.head.V
    jaw = np.where(f.head.W[:, BI['jaw']] > .6)[0]
    low = jaw[(np.abs(V[jaw, 0]) < .02) & (V[jaw, 2] > o[2] - .04) & (V[jaw, 1] < f.J['lip'][1] - .02)]
    chin = head[low].mean(0) if len(low) else np.zeros((K, 3), np.float32)
    out = []
    for owner, V, W in parts:
        if owner is f.head: out.append(head)
        elif owner is not None and owner is f.hair: out.append(of(f.hair))
        elif owner is None and W[:, BI['jaw']].max() > 0: out.append(W[:, BI['jaw']][:, None, None] * chin[None])
        else: out.append(np.zeros((len(V), K, 3), np.float32))
    return np.concatenate(out) * f.scale


def pack(pk, S):
    q = np.clip(np.round(S / RANGE * 127), -127, 127).astype(int)
    q[np.abs(q) < 2] = 0
    moving = np.nonzero(np.abs(q).max((1, 2)))[0]
    if not len(moving): return
    pk.meta['shapes'] = list(SHAPES)
    pk.meta['si'] = pk.add(np.diff(moving, prepend=0), 'u2')
    pk.meta['sd'] = pk.add(q[moving].transpose(1, 2, 0), 'i1')
