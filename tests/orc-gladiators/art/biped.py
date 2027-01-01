"""Shared biped skeleton layout and limb helpers for the human, ogre and colossus."""
import math, numpy as np
from sculpt import *


def unit(v): v = A(v); return v / np.linalg.norm(v)


class Biped:
    def __init__(self, hip=1.0, sh=(0.24, 1.50, 0.0), neck=(1.56, 0.0), head=(1.66, 0.02), arm=(0.30, 0.28), stance=0.12, hunch=0.0, hand=1.0, drop=50):
        self.hand = hand
        hx, hy, hz = sh
        S = [('root', None, (0, 0, 0)), ('hips', 'root', (0, hip, 0)),
             ('spine', 'hips', (0, hip + (hy - hip) * 0.25, hunch * 0.1)),
             ('chest', 'spine', (0, hip + (hy - hip) * 0.58, hunch * 0.3)),
             ('neck', 'chest', (0, neck[0], neck[1])), ('head', 'neck', (0, head[0], head[1])),
             ('jaw', 'head', (0, head[0], head[1] + 0.05)),
             ('cape1', 'chest', (0, hy, hz - 0.16 * hand)), ('cape2', 'cape1', (0, hy - (hy - hip) * 0.9, hz - 0.24 * hand)),
             ('cape3', 'cape2', (0, hip * 0.55, hz - 0.3 * hand)),
             ('cloth1', 'hips', (0, hip, 0.16 * hand)), ('cloth2', 'cloth1', (0, hip * 0.75, 0.18 * hand))]
        a = math.radians(drop)
        for s, x in (('L', 1), ('R', -1)):
            shp = A([hx * x, hy, hz])
            d1 = unit([math.cos(a) * x, -math.sin(a), -0.05]); el = shp + d1 * arm[0]
            d2 = unit([math.cos(a) * x, -math.sin(a), 0.25]); wr = el + d2 * arm[1]
            gr = wr + d2 * 0.085 * hand
            kx = stance * x
            S += [('clav' + s, 'chest', (hx * 0.3 * x, hy + 0.01, hz)), ('arm' + s, 'clav' + s, shp), ('fore' + s, 'arm' + s, el),
                  ('hand' + s, 'fore' + s, wr), ('grip' + s, 'hand' + s, gr),
                  ('thigh' + s, 'hips', (kx * 0.85, hip - 0.04, 0)), ('shin' + s, 'thigh' + s, (kx, hip * 0.54, 0.03)),
                  ('foot' + s, 'shin' + s, (kx * 1.08, 0.10 * min(hand, 1.4), -0.02)), ('toe' + s, 'foot' + s, (kx * 1.12, 0.035, 0.13 * hand))]
        self.skel = [(n, p, tuple(float(c) for c in v)) for n, p, v in S]
        self.bones = [b[0] for b in S]
        self.J = {b[0]: A(b[2]) for b in self.skel}

    def hand_frame(self, s):
        return frame(unit(self.J['grip' + s] - self.J['hand' + s]), (0, 0, 1))

    def fist(self, g, s, x, mat, k=0.012):
        o = -x
        g.use(mat, 'hand' + s, k=k)
        with g.at(self.J['grip' + s], self.hand_frame(s), s=self.hand * 0.85):
            g.ell((0.035 * o, -0.06, 0), (0.042, 0.08, 0.07), k=0.03)
            g.ell((0.0, -0.10, 0), (0.055, 0.05, 0.06), k=0.03)
            g.ell((0.0, -0.01, 0), (0.04, 0.055, 0.058), k=0.02)
            for i in range(4):
                z = 0.05 - i * 0.033; r = 0.02
                g.tube([(0.048 * o, -0.02, z), (0.043 * o, 0.033, z), (0.0, 0.052, z), (-0.038 * o, 0.028, z), (-0.04 * o, -0.005, z)], [r * 1.1, r, r, r * 0.95, r * 0.85], n=2, k=0.008)
            g.tube([(-0.01 * o, -0.09, 0.058), (-0.04 * o, -0.05, 0.08), (-0.048 * o, 0.0, 0.066), (-0.043 * o, 0.02, 0.04)], [0.03, 0.026, 0.022, 0.018], n=2, k=0.01)

    def limb(self, s, part):
        a, b = {'arm': ('arm', 'fore'), 'fore': ('fore', 'hand'), 'thigh': ('thigh', 'shin'), 'shin': ('shin', 'foot')}[part]
        return self.J[a + s], self.J[b + s]


SIDES = (('L', 1), ('R', -1))
