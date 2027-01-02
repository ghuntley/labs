"""Conversion between the canonical rig (lib format of retarget.py) and Kimodo's SOMA30 skeleton.
Both rest in a T-pose facing +Z, so world rotations carry across directly."""
import json, os
import numpy as np
from scipy.spatial.transform import Rotation as Rot

HERE = os.path.dirname(os.path.abspath(__file__))
S = json.load(open(os.path.join(HERE, 'soma.json')))
NAMES, PAR, REST = S['names'], S['par'], np.array(S['rest'])
SI = {n: i for i, n in enumerate(NAMES)}

TRACKS = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']
for s in 'LR':
    TRACKS += [b + s for b in ('shoulder', 'upperArm', 'foreArm', 'hand')]
for s in 'LR':
    TRACKS += [b + s for b in ('thigh', 'shin', 'foot', 'toe')]
BI = {b: i for i, b in enumerate(TRACKS)}
STRIDE = 3 + 22 * 4 + 2

MAP = {'hips': 'Hips', 'spine': 'Spine2', 'upperChest': 'Chest', 'neck': 'Neck1', 'head': 'Head'}
for s, w in (('L', 'Left'), ('R', 'Right')):
    for a, b in zip(('shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe'),
                    ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'Leg', 'Shin', 'Foot', 'ToeBase')):
        MAP[a + s] = w + b

# Offset from the canonical hips to SOMA's, chosen so the feet and shoulders land in the same places.
# SOMA's ankle rests 0.064 m up; ours 0.09 m. Hips-to-ankle is 0.938 against our 0.89.
OFF = np.array([0, 0.938 - 0.89 + 0.064 - 0.09, 0.0])


# SOMA's neutral posture against ours, measured over standing and walking takes (rotation vectors).
CAL = np.tile(np.eye(3), (22, 1, 1))
for _b, _v in {'spine': (0.16, 0, 0), 'head': (0.2, 0, 0), 'shoulderL': (-0.25, 0.19, 0.2), 'shoulderR': (-0.24, -0.13, -0.24)}.items():
    CAL[BI[_b]] = Rot.from_rotvec(_v).as_matrix()


def slerp(A, B, t):
    a = Rot.from_matrix(A).as_quat(); b = Rot.from_matrix(B).as_quat()
    b[(a * b).sum(-1) < 0] *= -1
    return Rot.from_quat(a * (1 - t) + b * t).as_matrix()


def read(path):
    a = np.fromfile(path, '<f4').reshape(-1, STRIDE).astype(float)
    return a[:, :3].copy(), Rot.from_quat(a[:, 3:91].reshape(-1, 4)).as_matrix().reshape(-1, 22, 3, 3)


def write(path, root, W):
    n = len(root)
    q = Rot.from_matrix(W.reshape(-1, 3, 3)).as_quat().reshape(n, 22, 4)
    for f in range(1, n):
        q[f][(q[f] * q[f - 1]).sum(1) < 0] *= -1
    np.concatenate([root, q.reshape(n, -1), np.full((n, 2), -1.)], 1).astype('<f4').tofile(path)


def to_soma(root, W):
    """-> root (F,3), global rotations (F,30,3,3)"""
    F = len(root); W = W @ np.swapaxes(CAL, -1, -2)
    G = np.tile(np.eye(3), (F, 30, 1, 1))
    for b, s in MAP.items():
        G[:, SI[s]] = W[:, BI[b]]
    G[:, SI['Spine1']] = slerp(W[:, 0], W[:, 1], 0.5)
    G[:, SI['Neck2']] = slerp(W[:, 4], W[:, 5], 0.5)
    for j, p in enumerate(PAR):
        if NAMES[j] in ('Jaw', 'LeftEye', 'RightEye') or NAMES[j].endswith('End'):
            G[:, j] = G[:, p]
    return root + np.einsum('fij,j->fi', W[:, 0], OFF), G


def from_soma(root, G):
    W = np.zeros((len(root), 22, 3, 3))
    for b, s in MAP.items():
        W[:, BI[b]] = G[:, SI[s]]
    W = W @ CAL
    W[:, 2] = slerp(W[:, 1], W[:, 3], 0.5)
    return root - np.einsum('fij,j->fi', W[:, 0], OFF), W


def local(G):
    L = G.copy()
    for j, p in enumerate(PAR):
        if p >= 0:
            L[:, j] = np.swapaxes(G[:, p], -1, -2) @ G[:, j]
    return L
