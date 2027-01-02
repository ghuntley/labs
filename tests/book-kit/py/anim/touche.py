"""Retargets the Touché sword recordings (Ninja Theory / University of Bath, CC BY 4.0).
The recordings have no rest pose, so torso, head and feet are calibrated from geometry."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
import sources, retarget as rt

TAKES = ['00', '01', '02_A', '02_B', '02_C', '03', '04', '05']
_cal = None


def _local(t, j, v): return norm(mv(T(t.r(j)), v).mean(0))


def cal():
    global _cal
    if _cal: return _cal
    m, _ = rt.PRESETS['touche']
    ts = [sources.read_touche(k).cut(slice(None, None, 3)) for k in ('00', '03', '04')]
    t = sources.Take(ts[0].names, ts[0].parent, np.concatenate([x.R for x in ts]), np.concatenate([x.P for x in ts]), 10)
    other = np.concatenate([x.extra['other'][::3] for x in ts])
    sdir = np.concatenate([x.extra['sword'][1][::3] for x in ts])
    c = rt.Cal(); c.map, c.fing, c.hands = m, {}, 'auto'
    G, P = rt._get(t, m); C = {}
    up = np.array([0, 1., 0])
    # torso: up along the spine, left across hips or shoulders
    hipL = P['thL'] - P['thR']; shL = P['uaL'] - P['uaR']
    def torso(k, a, b, left, lean=0.0):
        u = _local(t, m[k], P[b] - P[a]); l = _local(t, m[k], left)
        # canonical: up = +y, left = +x. frame() columns (d, r, d x r) = (up, left, up x left = -z)
        F = frame(u, l); Fc = frame(rx(lean) @ [0, 1., 0], [1, 0, 0.])
        C[k] = F @ Fc.T
    torso('hips', 'hips', 'chest2', hipL)
    torso('spine', 'spine', 'chest', hipL)
    torso('chest', 'chest', 'chest2', norm(hipL) + norm(shL))
    torso('chest2', 'chest2', 'neck', shL)
    torso('neck', 'neck', 'head', shL, 0.2)
    # head: on average it looks level toward the opponent
    to = norm((other - P['head']) * [1, 0, 1])
    f = _local(t, 'head', to); u = _local(t, 'head', np.tile(up, (len(t), 1)))
    C['head'] = frame(f, u) @ frame([0, 0, 1.], up).T
    # clavicles follow the chest on average
    Wc = G['chest2'] @ C['chest2']
    for s in 'LR': C['clav' + s] = mean_rot(T(G['clav' + s]) @ Wc)
    for limb, (u, l, e) in LIMBS.items():
        du, dl, ch = limb_dirs(limb)
        lu = norm(mv(T(G[u]), norm(P[l] - P[u])).mean(0))
        ll = norm(mv(T(G[l]), norm(P[e] - P[l])).mean(0))
        hu, hl = rt.hinge_from_samples(G, P, limb)
        C[u] = frame(lu, hu) @ frame(du, ch).T; C[l] = frame(ll, hl) @ frame(dl, ch).T
    # hands: this rig runs bones along local y (source axes), mirrored between sides
    A = np.array([[0, -1, 0], [0, 0, 1], [1, 0, 0.]])
    alongR = A @ np.array([0, 1., 0])
    blade = _local(t, 'r_wrist', sdir)
    # canonical grip: blade leaves the fist toward +z, tilted toward the fingers
    C['handR'] = frame(alongR, blade) @ frame([-1, 0, 0.], GRIP_AXIS_R).T
    # left hand mirrors the right hand's axes
    alongL = A @ np.array([0, -1., 0])
    bladeL = A @ ((A.T @ blade) * [-1, -1, -1])
    C['handL'] = frame(alongL, bladeL) @ frame([1, 0, 0.], GRIP_AXIS_R * [-1, 1, 1]).T
    for s, sd in (('L', 'l'), ('R', 'r')):
        ank, ball, end = P['ft' + s], P['toe' + s], t.p(f'end_{sd}_ball')
        v = np.r_[0, np.linalg.norm(np.diff(ank, axis=0), axis=1)]
        sel = (v < np.percentile(v, 30)) & (ank[:, 1] < np.percentile(ank[:, 1], 40))
        d = norm((ball - ank) * [1, 0, 1])
        fr = np.stack([np.cross(up, d), np.tile(up, (len(d), 1)), d], -1)
        C['ft' + s] = mean_rot((T(G['ft' + s]) @ fr)[sel]); C['toe' + s] = mean_rot((T(G['toe' + s]) @ fr)[sel])
    c.C = C; c.k = LEG / rt.leg_len(P)
    c.floor = np.percentile(np.minimum(P['ftL'][:, 1], P['ftR'][:, 1]), 10)
    _cal = c
    return c


GRIP_AXIS_R = norm([-0.42, 0, 1.0])


def load(k):
    c = cal(); t = sources.read_touche(k)
    m = rt.apply(c, t, src='touche')
    hilt, d = t.extra['sword']
    place = lambda p: np.stack([p[:, 0] * c.k, (p[:, 1] - c.floor) * c.k + ANKLE, p[:, 2] * c.k], 1)
    m.aux['sword'] = place(hilt); m.aux['sword_dir'] = d; m.aux['other'] = place(t.extra['other'])
    m.aux['srcL'] = place(t.p('l_wrist')); m.aux['srcR'] = place(t.p('r_wrist'))
    m.hand('LR', 'grip')
    return m
