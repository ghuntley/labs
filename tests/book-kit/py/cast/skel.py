"""The canonical rig (py/kitrig.py) plus cast-driven helper bones, posing and skinning."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import kitrig
from .geo import norm, align, swing, rot

CANON = list(kitrig.BONES)
NCANON = len(CANON)
FINGERS = ['thumb', 'idx', 'fing', 'ring', 'pinky']
GFING = dict(thumb='thumb', idx='index', fing='middle', ring='ring', pinky='pinky')


def fb(f, i, s): return f + ('' if i == 1 else str(i)) + s


# (name, parent, kind, driver, fraction). Helpers sit at the driver's joint.
HELPERS = []
for s in 'LR':
    HELPERS += [('shTwist' + s, 'sh' + s, 'twist', 'ft' + s, 0.6),
                ('halfShoulder' + s, 'clav' + s, 'half', 'ua' + s, 0.5),
                ('halfElbow' + s, 'ua' + s, 'half', 'fa' + s, 0.5),
                ('halfHip' + s, 'hips', 'half', 'th' + s, 0.5),
                ('halfKnee' + s, 'th' + s, 'half', 'sh' + s, 0.5)]
# Canonical twist bones: (bone, kind, driver, fraction)
TWISTS = []
for s in 'LR':
    TWISTS += [('twist' + s, 'twist', 'hand' + s, 0.65), ('uatwist' + s, 'untwist', 'ua' + s, 0.8), ('thtwist' + s, 'untwist', 'th' + s, 0.8)]

BONES = CANON + [h[0] for h in HELPERS]
PARENTS = list(kitrig.PARENTS) + [CANON.index(h[1]) for h in HELPERS]
BI = {b: i for i, b in enumerate(BONES)}
NBONE = len(BONES)
PARENT = {b: (BONES[p] if p >= 0 else None) for b, p in zip(BONES, PARENTS)}
DRIVES = {b: (k, d, f) for b, k, d, f in TWISTS} | {h: (k, d, f) for h, _, k, d, f in HELPERS}

HAND = {s: ['hand' + s] + [fb(f, i, s) for f in FINGERS for i in (1, 2, 3)] for s in 'LR'}
ARM = {s: ['ua' + s, 'fa' + s, 'twist' + s, 'uatwist' + s, 'halfElbow' + s] for s in 'LR'}
LEG = {s: ['th' + s, 'sh' + s, 'thtwist' + s, 'shTwist' + s, 'halfKnee' + s] for s in 'LR'}
TORSO = ['hips', 'spine', 'chest', 'chest2', 'clavL', 'clavR']
# The segment each helper belongs to, for region logic.
OWNER = {}
for s in 'LR':
    OWNER.update({'twist' + s: 'fa' + s, 'uatwist' + s: 'ua' + s, 'thtwist' + s: 'th' + s, 'shTwist' + s: 'sh' + s,
                  'halfShoulder' + s: 'ua' + s, 'halfElbow' + s: 'fa' + s, 'halfHip' + s: 'th' + s, 'halfKnee' + s: 'sh' + s})
OWNER['jaw'] = 'head'


def wsum(W, names): return W[:, [BI[n] for n in names]].sum(1)


def top4(W):
    top = np.argsort(-W, 1)[:, :4]
    tw = np.take_along_axis(W, top, 1); tw = tw / np.maximum(tw.sum(1, keepdims=True), 1e-9)
    q = np.round(tw * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    top[q == 0] = 0
    return top.astype(np.uint8), q.astype(np.uint8)


def dense(i, w, nb):
    W = np.zeros((len(i), nb)); np.add.at(W, (np.repeat(np.arange(len(i)), i.shape[1]), i.ravel().astype(int)), w.ravel() / 255.0)
    return W


def fold(W):
    """Weights with helpers folded into their owning segment."""
    out = W.copy()
    for h, o in OWNER.items():
        if BI[h] < W.shape[1]: out[:, BI[o]] += out[:, BI[h]]; out[:, BI[h]] = 0
    return out


def tpose_rotations(J, tips):
    """A[b]: rotation taking source-pose directions of bone b to the T-pose."""
    A = {b: np.eye(3) for b in CANON}
    for s, g in (('L', 1), ('R', -1)):
        X = np.array([g, 0, 0.]); Z = np.array([0, 0, 1.])
        ua, fa, ha = J['ua' + s], J['fa' + s], J['hand' + s]
        du, df = norm(fa - ua), norm(ha - fa)
        hinge = np.cross(du, df)
        hinge = norm(hinge) if np.linalg.norm(hinge) > 0.05 else norm(np.cross(du, Z))
        ch = np.cross(X, Z)
        A['ua' + s] = align(du, hinge, X, ch)
        A['fa' + s] = align(df, hinge, X, ch)
        hd = J['fing' + s] - ha; across = J['idx' + s] - J['pinky' + s]
        H = align(hd, across, X, Z); A['hand' + s] = H
        for f in FINGERS[1:]:
            pts = [J[fb(f, i, s)] for i in (1, 2, 3)] + [tips[f + s]]
            for i in range(3): A[fb(f, i + 1, s)] = align(pts[i + 1] - pts[i], across, X, Z)
        pts = [J[fb('thumb', i, s)] for i in (1, 2, 3)] + [tips['thumb' + s]]
        want = [np.array([0.035 * g, -0.008, 0.025]), np.array([0.025 * g, -0.002, 0.016]), np.array([0.025 * g, 0, 0.015])]
        for i in range(3):
            A[fb('thumb', i + 1, s)] = swing(H @ (pts[i + 1] - pts[i]), want[i]) @ H
        A['th' + s] = swing(J['sh' + s] - J['th' + s], [0.005 * g, -0.43, 0.01])
        A['sh' + s] = swing(J['ft' + s] - J['sh' + s], [0, -0.42, -0.03])
        fd = J['toe' + s] - J['ft' + s]
        A['ft' + s] = A['toe' + s] = rot([0, 1, 0], -np.arctan2(fd[0], fd[2]))
    return A


def tpose_joints(J, A):
    out = {}
    for b in CANON:
        if b not in J: continue
        p = PARENT[b]
        out[b] = np.array(J[b], float) if p is None else out[p] + A[p] @ (J[b] - J[p])
    return place_helpers(out)


def place_helpers(J):
    for s in 'LR':
        J['twist' + s] = J['fa' + s] + (J['hand' + s] - J['fa' + s]) * 0.65
        J['uatwist' + s] = J['ua' + s] + (J['fa' + s] - J['ua' + s]) * 0.25
        J['thtwist' + s] = J['th' + s] + (J['sh' + s] - J['th' + s]) * 0.25
        J['shTwist' + s] = J['sh' + s] + (J['ft' + s] - J['sh' + s]) * 0.65
        for h, _, k, d, _f in HELPERS:
            if k == 'half' and h.endswith(s): J[h] = J[d].copy()
    return J


def lbs(V, W, M):
    """M[b] = 3x4 matrix."""
    out = np.zeros((len(V), 3))
    for b in range(W.shape[1]):
        w = W[:, b]; k = w > 1e-5
        if k.any(): out[k] += (V[k] @ M[b][:, :3].T + M[b][:, 3]) * w[k, None]
    return out


def lbs_dir(N, W, M):
    out = np.zeros((len(N), 3))
    for b in range(W.shape[1]):
        w = W[:, b]; k = w > 1e-5
        if k.any(): out[k] += (N[k] @ M[b][:, :3].T) * w[k, None]
    return out


def mats(src, R, dst, names=BONES):
    M = np.zeros((len(names), 3, 4))
    for i, n in enumerate(names):
        r = R.get(n, R.get(OWNER.get(n, n), np.eye(3)))
        M[i, :, :3] = r; M[i, :, 3] = dst[n] - r @ src[n]
    return M


def twist_of(R, ax):
    """Twist part of rotation R about axis ax, as an angle."""
    from scipy.spatial.transform import Rotation
    q = Rotation.from_matrix(R).as_quat()
    return 2 * np.arctan2(q[:3] @ ax, q[3])


def drive(J, local, drives=DRIVES, parents=None):
    """Fill in helper rotations. Mirrors runtime/cast/rig.js."""
    from scipy.spatial.transform import Rotation, Slerp
    L = dict(local)
    for b, (k, d, f) in drives.items():
        R = L.get(d)
        if R is None: continue
        if k == 'half':
            L[b] = Rotation.from_rotvec(Rotation.from_matrix(R).as_rotvec() * f).as_matrix()
        else:
            ax = axis_of(J, b, k, d)
            a = twist_of(R, ax); a = (a + np.pi) % (2 * np.pi) - np.pi
            L[b] = rot(ax, a * f if k == 'twist' else -a * f)
    return L


def axis_of(J, b, k, d):
    s = b[-1]
    seg = {'twist': ('fa', 'hand'), 'uatwist': ('ua', 'fa'), 'thtwist': ('th', 'sh'), 'shTwist': ('sh', 'ft')}[b[:-1]]
    return norm(J[seg[1] + s] - J[seg[0] + s])


def fk(J, local, names=BONES, parents=PARENTS):
    """Forward kinematics from bind joints. Returns world R, P dicts."""
    local = drive(J, local)
    R, P = {}, {}
    for i, b in enumerate(names):
        p = parents[i]; L = local.get(b, np.eye(3))
        if p < 0: R[b] = L; P[b] = np.asarray(J[b], float)
        else:
            pn = names[p]; R[b] = R[pn] @ L; P[b] = P[pn] + R[pn] @ (J[b] - J[pn])
    return R, P


def pose_mats(J, local, names=BONES, parents=PARENTS):
    R, P = fk(J, local, names, parents)
    return mats(J, R, P, names), P


def apose():
    a = np.radians(45)
    return {'uaL': rot([0, 0, 1], -a), 'uaR': rot([0, 0, 1], a)}


def stand():
    return {'uaL': rot([0, 0, 1], -1.3), 'uaR': rot([0, 0, 1], 1.3), 'faL': rot([0, 1, 0], -0.2), 'faR': rot([0, 1, 0], 0.2)}
