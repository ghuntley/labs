"""One entry point to every motion source, with per-source posture calibration and a disk cache.

  src('rb:m_walk_neutral_01')  src('u:Punch_Jab')  src('c:141_22')  src('a:Male2_E1_JabLeft')  src('s:Heavyset_FW')
"""
import os, pickle, sys
import numpy as np
from scipy.spatial.transform import Rotation as Rot
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources import *

CACHE = os.environ.get('MOCAP', '/tmp/mocap')
_lib, _mem = {}, {}
USED = set()


def lib(k, make):
    if k not in _lib: _lib[k] = make()
    return _lib[k]


def rx(deg): return Rot.from_euler('x', deg, degrees=True).as_matrix()


def bias(c, table):
    """Remove a source's habitual pitch (degrees, + forward) from torso bones."""
    W = dict(c.W)
    for b, d in table.items(): W[b] = W[b] @ rx(-d)
    return Clip(W, c.root, c.P, c.fps, c.grip)


def geometric(c, amount=1.0):
    """CMU torsos carry odd per-subject offsets. Re-derive chest tilt from where the shoulders sit over the hips."""
    P, W = c.P, dict(c.W)
    mid = (P['thighL'] + P['thighR']) / 2; sh = (P['armL'] + P['armR']) / 2
    up = norm(sh - mid); left = norm(P['armL'] - P['armR'])
    # keep the captured twist and some of its curvature
    def tilt(M, want, k):
        cur = M @ [0, 1., 0]; ax = np.cross(cur, want); s = np.linalg.norm(ax, axis=1, keepdims=True)
        ang = np.arctan2(s, (cur * want).sum(1, keepdims=True))
        return Rot.from_rotvec(norm(ax) * ang * k).as_matrix() @ M
    fwd = norm(np.cross(left, up)); want = norm(up - fwd * 0.06)
    W['chest2'] = W['chest'] = tilt(W['chest2'], want, amount)
    W['hips'] = tilt(W['hips'], norm(up * 0.5 + np.array([0, 0.5, 0]) * (up[:, 1:2] > 0.6)), amount * 0.8)
    W['spine'] = mix(W['hips'], W['chest2'], .5); W['neck'] = mix(W['chest2'], W['head'], .5)
    return Clip(W, c.root, P, c.fps, c.grip)


# habitual head pitch of CMU subjects, degrees
CMU_HEAD = {'137': -12, '82': -15, '142': -16, '120': -10, '139': 12, '17': 8, '141': 4, '143': -6}


def raw(key):
    kind, n = key.split(':')
    if kind == 'rb':
        c = lib('rb', lambda: Rocket(f'{CACHE}/npz')).clip(n)
        c.grip = np.clip(c.grip * 1.5 + 0.05, 0, 1)
        return bias(c, {'chest2': 4, 'chest': 2, 'head': 2} if n[0] == 'f' else {'head': 2})
    if kind == 'u':
        U = lib('u', lambda: [Ual(f'{CACHE}/UAL{i}_Standard.glb') for i in (1, 2)])
        c = next(u for u in U if n in u.anims).clip(n)
        c.grip = np.clip((c.grip - 0.6) / 0.4, 0.15, 1) * 0.6 + 0.1
        return bias(c, {'chest2': 12, 'chest': 8, 'neck': 8, 'head': 10})
    if kind == 'c':
        c = geometric(cmu(f'{CACHE}/cmu/{n}.bvh'), 0.8)
        return bias(c, {'head': CMU_HEAD.get(n.split('_')[0], 0)})
    if kind == 'a':
        subj, name = n.split('_', 1)
        return lib('a' + subj, lambda: Accad(f'{CACHE}/accad', subj)).clip(name)
    if kind == 's':
        c = lib('s', lambda: Style(f'{CACHE}/style')).clip(n)
        return c
    raise KeyError(key)


def src(key):
    USED.add(key)
    if key in _mem: return _mem[key]
    f = f'{CACHE}/pk/{key.replace(":", "_")}.pk'
    if os.path.exists(f): c = pickle.load(open(f, 'rb'))
    else:
        c = raw(key); os.makedirs(os.path.dirname(f), exist_ok=True); pickle.dump(c, open(f, 'wb'))
    _mem[key] = c
    return c
