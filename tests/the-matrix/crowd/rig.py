"""Shared definitions for the crowd build: paths, the reduced skeleton and rotation helpers."""
import os
import numpy as np
from scipy.spatial.transform import Rotation as Rot

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/the-matrix'))
OUT = os.path.join(GAME, 'assets/crowd')
CACHE = os.environ.get('MX_CROWD_CACHE', '/tmp/mx-crowd-cache')
SRC, DUMP, WORK = (os.path.join(CACHE, d) for d in ('src', 'dump', 'work'))

# name, source bone, parent
BONES = [('hips', 'Pelvis', -1), ('spine', 'Spine', 0), ('chest', 'Spine1', 1), ('upperChest', 'Spine2', 2), ('neck', 'Neck', 3), ('head', 'Head', 4)]
for s in 'LR':
    b = len(BONES)
    BONES += [('shoulder' + s, f'{s} Clavicle', 3), ('upperArm' + s, f'{s} UpperArm', b), ('foreArm' + s, f'{s} Forearm', b + 1), ('hand' + s, f'{s} Hand', b + 2)]
for s in 'LR':
    b = len(BONES)
    BONES += [('thigh' + s, f'{s} Thigh', 0), ('shin' + s, f'{s} Calf', b), ('foot' + s, f'{s} Foot', b + 1), ('toe' + s, f'{s} Toe0', b + 2)]
BONES += [('fingersL', 'L Finger2', 9), ('fingersR', 'R Finger2', 13)]
NAMES = [b[0] for b in BONES]
SRCN = [b[1] for b in BONES]
PARENT = [b[2] for b in BONES]
BI = {n: i for i, n in enumerate(NAMES)}
NB = len(BONES)
REF = {'m': 'Business_Male_01', 'f': 'Business_Female_01'}


def T(m):
    return np.swapaxes(m, -1, -2)


def norm(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def quat(M):
    M = np.asarray(M, float)
    return Rot.from_matrix(M.reshape(-1, 3, 3)).as_quat().reshape(M.shape[:-2] + (4,))


def mat(q):
    q = np.asarray(q, float)
    return Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(q.shape[:-1] + (3, 3))


def nlerp(a, b, t):
    """Blend rotation matrices."""
    qa, qb = quat(a), quat(b)
    qb = np.where((qa * qb).sum(-1, keepdims=True) < 0, -qb, qb)
    t = np.asarray(t, float)
    while t.ndim < qa.ndim:
        t = t[..., None]
    return mat(norm(qa * (1 - t) + qb * t))


def rx(a): return Rot.from_rotvec(np.asarray(a, float)[..., None] * np.eye(3)[0]).as_matrix()
def ry(a): return Rot.from_rotvec(np.asarray(a, float)[..., None] * np.eye(3)[1]).as_matrix()
def rz(a): return Rot.from_rotvec(np.asarray(a, float)[..., None] * np.eye(3)[2]).as_matrix()
def axis_angle(ax, a): return Rot.from_rotvec(norm(ax) * a).as_matrix()


def mean_rot(M):
    return Rot.from_matrix(np.asarray(M).reshape(-1, 3, 3)).mean().as_matrix()


def load(name):
    return dict(np.load(os.path.join(DUMP, name + '.npz')))


class Rig:
    def __init__(self, sex):
        d = load(REF[sex])
        self.sex = sex
        self.all = [str(b) for b in d['bones']]
        self.Rall, self.Pall = d['R'].astype(float), d['P'].astype(float)
        ix = [self.all.index(s) for s in SRCN]
        self.R0, self.J = self.Rall[ix], self.Pall[ix].copy()
        # the finger hinge sits between the knuckles
        for s, k in (('L', 22), ('R', 23)):
            self.J[k] = (self.p(f'{s} Finger1') + self.p(f'{s} Finger4')) / 2

    def p(self, n): return self.Pall[self.all.index(n)].copy()
    def r(self, n): return self.Rall[self.all.index(n)].copy()

    def hand_frame(self, s):
        """along the fingers, across the knuckles toward the thumb, out of the palm"""
        f = norm(self.p(f'{s} Finger2') - self.p(f'{s} Hand'))
        a = self.p(f'{s} Finger1') - self.p(f'{s} Finger4')
        a = norm(a - f * (a @ f))
        n = np.cross(f, a) if s == 'L' else np.cross(a, f)
        return f, a, n


def fk(J, L, root):
    """L: (F, NB, 3, 3) local rotations. Returns world rotations and joint positions."""
    W = np.zeros_like(L); P = np.zeros(L.shape[:2] + (3,))
    W[:, 0] = L[:, 0]; P[:, 0] = root
    for i in range(1, NB):
        p = PARENT[i]
        W[:, i] = W[:, p] @ L[:, i]
        P[:, i] = P[:, p] + W[:, p] @ (J[i] - J[p])
    return W, P


def to_local(W):
    L = W.copy()
    for i in range(1, NB):
        L[:, i] = T(W[:, PARENT[i]]) @ W[:, i]
    return L
