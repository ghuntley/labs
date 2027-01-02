"""Shared humanoid skeleton. T-pose, facing +Z, left is +X, Y up, identity rest rotations."""
import numpy as np

BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']
PARENT = dict(zip(BONES, [None] + BONES[:-1]))
RB = {'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'upperChest': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
for s in 'LR':
    for b, p, r in [('shoulder', 'upperChest', 'Clavicle'), ('upperArm', 'shoulder' + s, 'UpperArm'), ('foreArm', 'upperArm' + s, 'Forearm'),
                    ('hand', 'foreArm' + s, 'Hand'), ('thumb', 'hand' + s, 'Finger0'), ('fingers', 'hand' + s, 'Finger2'), ('fingers2', 'fingers' + s, 'Finger21')]:
        BONES.append(b + s); PARENT[b + s] = p; RB[b + s] = f'{s} {r}'
for s in 'LR':
    for b, p, r in [('thigh', 'hips', 'Thigh'), ('shin', 'thigh' + s, 'Calf'), ('foot', 'shin' + s, 'Foot'), ('toe', 'foot' + s, 'Toe0')]:
        BONES.append(b + s); PARENT[b + s] = p; RB[b + s] = f'{s} {r}'
TRACKS = list(BONES)
# Cloth bones, driven at runtime.
for b in ('skirtF', 'skirtB', 'skirtL', 'skirtR'):
    BONES.append(b); PARENT[b] = 'hips'
BI = {b: i for i, b in enumerate(BONES)}
INV = {'Bip01 ' + v: k for k, v in RB.items()}


def map_bone(name):
    if name in INV: return INV[name]
    n = name.replace('Bip01 ', '')
    if n[1:8] == ' Finger':
        s, f = n[0], n[8:]
        if f[0] == '0': return 'thumb' + s
        return ('fingers' if len(f) == 1 else 'fingers2') + s
    return 'head'


def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def frame(d, ref):
    x = norm(d); y = norm(np.asarray(ref, float) - x * np.dot(ref, x)); return np.stack([x, y, np.cross(x, y)], 1)


def align(d0, r0, d1, r1):
    return frame(d1, r1) @ frame(d0, r0).T


def swing(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = np.dot(a, b)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def tpose(P):
    """P: dict of Rocketbox joint positions. Returns R (A-pose -> T-pose) and T-posed joints."""
    J = {b: P[RB[b]] for b in TRACKS}
    R = {b: np.eye(3) for b in TRACKS}
    fwd, up = np.array([0, 0, 1.]), np.array([0, 1, 0.])
    for s, sg in (('L', 1), ('R', -1)):
        out = np.array([sg, 0, 0.])
        ua, fa, ha = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
        across = norm(P[f'{s} Finger1'] - P[f'{s} Finger4'])
        hd = P[f'{s} Finger2'] - ha
        R['hand' + s] = align(hd, across, out, fwd)
        R['foreArm' + s] = align(ha - fa, across, out, fwd)
        hinge = norm(np.cross(fa - ua, ha - fa))
        R['upperArm' + s] = align(fa - ua, hinge, out, -up * sg)
        R['fingers' + s] = align(P[f'{s} Finger21'] - P[f'{s} Finger2'], across, out, fwd)
        R['fingers2' + s] = align(P[f'{s} Finger22'] - P[f'{s} Finger21'], across, out, fwd)
        Rh = R['hand' + s]
        R['thumb' + s] = swing(Rh @ (P[f'{s} Finger02'] - P[f'{s} Finger0']), [sg * 0.75, -0.2, 0.62]) @ Rh
        R['thigh' + s] = swing(J['shin' + s] - J['thigh' + s], [0, -1, 0])
        R['shin' + s] = swing(J['foot' + s] - J['shin' + s], [0, -1, 0])
    T = {}
    for b in TRACKS:
        p = PARENT[b]
        T[b] = J[b].copy() if p is None else T[p] + R[p] @ (J[b] - J[p])
    return R, J, T
