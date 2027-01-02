"""Editing helpers for retargeted clips: forward kinematics, cutting, looping, mirroring."""
import os, sys
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from retarget import TRACKS, BI, REST, MID, OUT, norm, frame, slerp, mean_rot, T

PAR = {'spine': 'hips', 'chest': 'spine', 'upperChest': 'chest', 'neck': 'upperChest', 'head': 'neck'}
for s in 'LR':
    PAR.update({'shoulder' + s: 'upperChest', 'upperArm' + s: 'shoulder' + s, 'foreArm' + s: 'upperArm' + s, 'hand' + s: 'foreArm' + s,
                'thigh' + s: 'hips', 'shin' + s: 'thigh' + s, 'foot' + s: 'shin' + s, 'toe' + s: 'foot' + s})
PI = [-1] + [BI[PAR[b]] for b in TRACKS[1:]]
OFF = np.array([REST[b] - (REST[TRACKS[p]] if p >= 0 else MID) for b, p in zip(TRACKS, PI)])
SWAP = [BI[b[:-1] + ('R' if b[-1] == 'L' else 'L')] if i >= 6 else i for i, b in enumerate(TRACKS)]


def rot(axis, deg):
    return Rot.from_rotvec(np.radians(deg) * norm(axis)).as_matrix()


def ry(a): return Rot.from_euler('y', a).as_matrix()


def quats(W):
    q = Rot.from_matrix(W.reshape(-1, 3, 3)).as_quat().reshape(*W.shape[:2], 4)
    for f in range(1, len(q)): q[f][(q[f] * q[f - 1]).sum(1) < 0] *= -1
    return q


def mats(q): return Rot.from_quat(norm(q).reshape(-1, 4)).as_matrix().reshape(*q.shape[:2], 3, 3)


def mix(A, B, t):
    a, b = quats(A), quats(B); b[(a * b).sum(-1) < 0] *= -1
    t = np.asarray(t, float)
    if t.ndim == 1: t = t[:, None, None]
    return mats(a * (1 - t) + b * t)


def yaw_of(M):
    """Heading of a rotation, robust when the body lies down."""
    left = M[..., :, 0]
    return np.arctan2(-left[..., 2], left[..., 0])


class Clip:
    def __init__(s, W, mid, curl, fps):
        s.W, s.mid, s.curl, s.fps = np.asarray(W, float), np.asarray(mid, float), np.asarray(curl, float), float(fps)

    @staticmethod
    def load(src):
        k, n = src.split(':'); d = np.load(f'{OUT}/{"u_" if k == "u" else k}{n}.npz')
        return Clip(d['W'], d['mid'], d['curl'], d['fps'])

    def __len__(s): return len(s.mid)
    @property
    def dur(s): return (len(s) - 1) / s.fps
    def copy(s): return Clip(s.W.copy(), s.mid.copy(), s.curl.copy(), s.fps)
    def w(s, b): return s.W[:, BI[b]]
    def sl(s, a, b): return Clip(s.W[a:b].copy(), s.mid[a:b].copy(), s.curl[a:b].copy(), s.fps)
    def cut(s, t0=0, t1=None): return s.sl(int(round(t0 * s.fps)), len(s) if t1 is None else min(len(s), int(round(t1 * s.fps)) + 1))

    def fk(s):
        P = np.zeros((len(s), len(TRACKS), 3))
        P[:, 0] = s.mid + s.W[:, 0] @ OFF[0]
        for i in range(1, len(TRACKS)): P[:, i] = P[:, PI[i]] + s.W[:, PI[i]] @ OFF[i]
        return P

    def p(s, b, P=None): return (s.fk() if P is None else P)[:, BI[b]]

    def at(s, t):
        """Resample at times t (seconds)."""
        f = np.clip(np.asarray(t) * s.fps, 0, len(s) - 1); i = np.minimum(f.astype(int), len(s) - 2); u = f - i
        L = lambda x: x[i] * (1 - u.reshape(-1, *[1] * (x.ndim - 1))) + x[i + 1] * u.reshape(-1, *[1] * (x.ndim - 1))
        return Clip(mix(s.W[i], s.W[i + 1], u), L(s.mid), L(s.curl), s.fps)

    def rate(s, fps, speed=1.0):
        n = max(2, int(round(s.dur / speed * fps)) + 1)
        c = s.at(np.linspace(0, s.dur, n)); c.fps = (n - 1) / (s.dur / speed); return c

    def turn(s, a):
        R = ry(a); return Clip(R @ s.W, s.mid @ R.T, s.curl.copy(), s.fps)

    def mirror(s):
        S = np.diag([-1., 1, 1]); return Clip(S @ s.W[:, SWAP] @ S, s.mid @ S, s.curl[:, ::-1].copy(), s.fps)

    def smooth(s, sig):
        return Clip(mats(gaussian_filter1d(quats(s.W), sig, axis=0, mode='nearest')), gaussian_filter1d(s.mid, sig, axis=0, mode='nearest'), s.curl.copy(), s.fps)

    def loop(s, sec=0.8):
        """Fold the tail over the head so the clip repeats without a seam."""
        k = max(2, min(int(sec * s.fps), len(s) // 4)); n = len(s) - k
        u = np.arange(k) / k; u = u * u * (3 - 2 * u); c = s.sl(0, n)
        c.W[:k] = mix(s.W[n:], s.W[:k], u)
        c.mid[:k] = s.mid[n:] * (1 - u[:, None]) + s.mid[:k] * u[:, None]
        c.curl[:k] = s.curl[n:] * (1 - u[:, None, None]) + s.curl[:k] * u[:, None, None]
        return c

    def local(s):
        L = s.W.copy()
        for i in range(1, len(TRACKS)): L[:, i] = T(s.W[:, PI[i]]) @ s.W[:, i]
        return L

    def set_local(s, L):
        s.W[:, 0] = L[:, 0]
        for i in range(1, len(TRACKS)): s.W[:, i] = s.W[:, PI[i]] @ L[:, i]
        return s
