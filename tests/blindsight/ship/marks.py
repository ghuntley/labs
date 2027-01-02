"""A key light for every place where someone speaks, set on the side the listener sees them from."""
import math
import numpy as np
from model import *
from parts import downlight, GRAPH

# mark: (where the listener stands (x, z), side of the key, strength)
TALK = {
    'dome1': ((-0.6, -39.6), -1, 1.3), 'dome2': ((0.2, -39.8), 1, 1.2),
    'backups': ((0.6, -24.6), 1, 1.0), 'pod2': ((-1.0, -18.5), 1, 0.8), 'pod3': ((0.6, -19.6), -1, 0.8), 'pod4': ((-0.6, -19.4), 1, 0.8),
    'bio1': ((1.0, -8.6), 1, 1.0), 'bio2': ((1.0, -8.6), -1, 1.0),
    's2': ((0, -2.25), 1, 0.7), 's3': ((0, -2.25), -1, 0.7), 's4': ((0, -2.25), 1, 0.7), 's5': ((0, -2.25), -1, 0.7), 'over': ((0, -2.25), 1, 0.8),
    'g1': ((-0.3, 6.9), 1, 1.6), 'deck1': ((0.4, 1.6), 1, 1.0), 'deck2': ((0.2, 0.0), -1, 1.0), 'deck3': ((0.6, 5.0), 1, 1.0), 'tentGang': ((0.6, 7.4), 1, 1.0),
    'deck4': ((0.4, 10.0), 1, 0.8), 'deck5': ((0.6, 9.4), -1, 0.8), 'deck6': ((0.4, 11.4), 1, 0.8),
    'spineF': ((0, 18.5), 1, 0.9), 'spineF2': ((0, 15.8), -1, 0.9), 'spineF3': ((0, 18.0), 1, 0.9), 'spineM': ((0.8, 23.6), 1, 0.9),
    'tentSarasti': ((0.2, 24), 1, 0.6), 'charybdis2': ((0.4, 32.2), 1, 1.3), 'fab1': ((1.0, 36.3), 1, 1.3),
}

# the bakes in which each mark is used, where that is not the everyday light
LOOKS = {'dome1': 'default close', 'backups': 'close', 'pod2': 'wake', 'pod3': 'wake', 'pod4': 'wake', 'bio1': 'default close night', 'bio2': 'default close',
         's2': 'default close', 's3': 'default close alarm', 's4': 'default close', 'deck4': 'alarm', 'deck5': 'alarm', 'deck6': 'alarm',
         'spineF': 'alarm', 'spineF2': 'alarm', 'spineF3': 'alarm', 'spineM': 'default alarm', 'charybdis2': 'alarm'}


def head(m, floor=lambda x, z: 0.0):
    y = m.get('y', floor(m['x'], m['z'])) + (0.75 + m['seat'] if 'seat' in m else 1.6)
    return A((m['x'], y, m['z']))


def light(S, talk=TALK, e=2.6, dist=1.9, floor=lambda x, z: 0.0, clamp=lambda p: p, lamp_at=None):
    """`e` is the irradiance wanted on the face. `clamp` keeps lamps inside the room; `lamp_at(S, p, d)` may draw a fitting."""
    out = S.data.setdefault('talk', {})
    for n, (v, side, k) in talk.items():
        m = S.L['marks'][n]; h = head(m, floor)
        a = math.atan2(v[0] - h[0], v[1] - h[2]) + side * 0.75
        p = A(clamp(h + A((math.sin(a) * dist * 0.85, dist * 0.55, math.cos(a) * dist * 0.85))))
        d = float(np.linalg.norm(p - h))
        S.aim(p, h - (0, 0.15, 0), e * k * d * d, 'face', cone=75, inner=0.3, rng=d + 1.6, rad=0.25, key=True, shadow=False, visible=False, volumetric=0, near=0.8)
        if lamp_at: lamp_at(S, n, p, h - p)
        out[n] = dict(p=[round(float(c), 2) for c in h], looks=LOOKS.get(n, 'default').split() if talk is TALK else ['default'])
