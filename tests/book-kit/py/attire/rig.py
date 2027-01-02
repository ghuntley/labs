"""Bone groups, skin weights and posing on the canonical rig."""
import numpy as np
from .geo import norm, rot, align, swing
from kitrig import BONES, PARENTS, B

NB = len(BONES)
FINGERS = ['thumb', 'idx', 'fing', 'ring', 'pinky']
TORSO = ['hips', 'spine', 'chest', 'chest2', 'clavL', 'clavR']
ARM = {s: ['ua' + s, 'uatwist' + s, 'fa' + s, 'twist' + s] for s in 'LR'}
HAND = {s: ['hand' + s] + [f + n + s for f in FINGERS for n in ('', '2', '3')] for s in 'LR'}
LEG = {s: ['th' + s, 'thtwist' + s, 'sh' + s] for s in 'LR'}
FOOT = {s: ['ft' + s, 'toe' + s] for s in 'LR'}
HEAD = ['head', 'eyeL', 'eyeR', 'jaw']
NECK = ['neck']
# Body parts used for coverage and fitting. Order is shared with runtime/attire/fit.js.
PARTS = ['torso', 'neck', 'head', 'armL', 'armR', 'handL', 'handR', 'legL', 'legR', 'footL', 'footR']
PART_BONES = {'torso': TORSO, 'neck': NECK, 'head': HEAD}
for s in 'LR': PART_BONES.update({'arm' + s: ARM[s], 'hand' + s: HAND[s], 'leg' + s: LEG[s], 'foot' + s: FOOT[s]})
PART_OF = np.zeros(NB, int)
for i, p in enumerate(PARTS):
    for b in PART_BONES[p]: PART_OF[B[b]] = i


def ix(names): return [B[n] if isinstance(n, str) else n for n in names]
def wsum(W, names): return W[..., ix(names)].sum(-1)
def both(d): return d['L'] + d['R']


def part_weights(W):
    M = np.zeros((NB, len(PARTS))); M[np.arange(NB), PART_OF] = 1
    return W[:, :NB] @ M


def dense(J, W, nb=NB):
    J, W = np.asarray(J, int), np.asarray(W, float)
    if W.max() > 1.5: W = W / 255
    out = np.zeros((len(J), max(nb, J.max() + 1)))
    r = np.repeat(np.arange(len(J)), J.shape[1]); np.add.at(out, (r, J.ravel()), W.ravel())
    return out / np.maximum(out.sum(1, keepdims=True), 1e-9)


def top4(W):
    W = np.maximum(np.asarray(W, float), 0)
    j = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, j, 1)
    s = w.sum(1, keepdims=True); bad = s[:, 0] < 1e-9
    w = w / np.maximum(s, 1e-9); w[bad] = [1, 0, 0, 0]; j[bad] = 0
    q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    j = np.where(q == 0, 0, j)
    return j.astype(np.uint8), q.astype(np.uint8)


def onehot(b, n=1, nb=NB):
    W = np.zeros((n, nb)); W[:, B[b] if isinstance(b, str) else b] = 1; return W


def mixw(d, n=1, nb=NB):
    W = np.zeros((n, nb))
    for k, v in d.items(): W[:, B[k]] = v
    return W / W.sum(1, keepdims=True)


def fk(joints, local):
    """local: {bone: 3x3}. Returns per-bone skin matrices [NB,3,4] (bind -> posed) and posed joints."""
    R = np.tile(np.eye(3), (NB, 1, 1)); P = np.array(joints, float).copy()
    for i in range(NB):
        p = PARENTS[i]; L = local.get(BONES[i], np.eye(3))
        if p < 0: R[i] = L
        else: R[i] = R[p] @ L; P[i] = P[p] + R[p] @ (joints[i] - joints[p])
    M = np.zeros((NB, 3, 4)); M[:, :, :3] = R; M[:, :, 3] = P - np.einsum('nij,nj->ni', R, joints)
    return M, P


def blend(M, W):
    return (W[:, :len(M)] @ M.reshape(len(M), 12)).reshape(-1, 3, 4)


def skin(V, M, W):
    A = blend(M, W); return np.einsum('nij,nj->ni', A[:, :, :3], V) + A[:, :, 3]


def skin_n(N, M, W):
    A = blend(M, W); return norm(np.einsum('nij,nj->ni', A[:, :, :3], N))


def unskin(V, M, W):
    A = blend(M, W); inv = np.linalg.inv(A[:, :, :3])
    return np.einsum('nij,nj->ni', inv, V - A[:, :, 3])


def unskin_n(N, M, W):
    A = blend(M, W); inv = np.linalg.inv(A[:, :, :3])
    return norm(np.einsum('nij,nj->ni', inv, N))


def tailor_pose(joints, down=np.pi / 4, bend=0.0, legs=0.0):
    """The fitting A-pose shared with cast: upper arms 45 degrees below horizontal, elbows straight."""
    L = {}
    for s, g in (('L', 1), ('R', -1)):
        L['ua' + s] = rot([0, 0, 1], -g * down)
        L['fa' + s] = rot([0, 1, 0], -g * bend)
        if legs: L['th' + s] = rot([0, 0, 1], g * legs)
    return fk(joints, L)
