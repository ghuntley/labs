"""Canonical skeleton plus helper bones."""
import numpy as np
from geo import norm, align, swing, rot

FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']
BONES, PARENT = [], {}


def _b(n, p): BONES.append(n); PARENT[n] = p


for n, p in [('hips', None), ('spine', 'hips'), ('chest', 'spine'), ('upperChest', 'chest'), ('neck', 'upperChest'), ('head', 'neck'), ('jaw', 'head')]: _b(n, p)
for s in 'LR':
    _b('eye' + s, 'head'); _b('shoulder' + s, 'upperChest'); _b('upperArm' + s, 'shoulder' + s); _b('foreArm' + s, 'upperArm' + s); _b('hand' + s, 'foreArm' + s)
    for f in FINGERS:
        for i in (1, 2, 3): _b(f'{f}{i}{s}', 'hand' + s if i == 1 else f'{f}{i-1}{s}')
    _b('thigh' + s, 'hips'); _b('shin' + s, 'thigh' + s); _b('foot' + s, 'shin' + s); _b('toe' + s, 'foot' + s)
NCANON = len(BONES)

# Helper bones driven at runtime. (name, parent, kind, driver, fraction)
HELPERS = []
for s in 'LR':
    HELPERS += [(f'uaTwist0{s}', 'upperArm' + s, 'untwist', 'upperArm' + s, 1.0),   # removes the arm's own twist near the shoulder
                (f'uaTwist1{s}', 'upperArm' + s, 'untwist', 'upperArm' + s, 0.5),
                (f'faTwist1{s}', 'foreArm' + s, 'twist', 'hand' + s, 0.4),
                (f'faTwist2{s}', 'foreArm' + s, 'twist', 'hand' + s, 0.8),
                (f'thTwist0{s}', 'thigh' + s, 'untwist', 'thigh' + s, 1.0),
                (f'thTwist1{s}', 'thigh' + s, 'untwist', 'thigh' + s, 0.5),
                (f'shTwist{s}', 'shin' + s, 'twist', 'foot' + s, 0.6),
                (f'shoulderHalf{s}', 'shoulder' + s, 'half', 'upperArm' + s, 0.5),
                (f'elbowHalf{s}', 'upperArm' + s, 'half', 'foreArm' + s, 0.5),
                (f'kneeHalf{s}', 'thigh' + s, 'half', 'shin' + s, 0.5),
                (f'hipHalf{s}', 'hips', 'half', 'thigh' + s, 0.5)]
for h in HELPERS: _b(h[0], h[1])
BI = {b: i for i, b in enumerate(BONES)}
NBONE = len(BONES)


def side(*names): return [n + s for n in names for s in 'LR']


HAND = {s: ['hand' + s] + [f'{f}{i}{s}' for f in FINGERS for i in (1, 2, 3)] for s in 'LR'}
ARM = {s: ['upperArm' + s, 'foreArm' + s] for s in 'LR'}
LEG = {s: ['thigh' + s, 'shin' + s] for s in 'LR'}
TORSO = ['hips', 'spine', 'chest', 'upperChest', 'shoulderL', 'shoulderR']


def wsum(W, names): return W[:, [BI[n] for n in names]].sum(1)


def top4(W):
    top = np.argsort(-W, 1)[:, :4]
    tw = np.take_along_axis(W, top, 1); tw = tw / np.maximum(tw.sum(1, keepdims=True), 1e-9)
    q = np.round(tw * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    top[q == 0] = 0
    return top.astype(np.uint8), q.astype(np.uint8)


def tpose_rotations(J, tips):
    """J: joint positions in the source pose. Returns A[b]: rotation taking source-pose directions to T-pose."""
    A = {b: np.eye(3) for b in BONES[:NCANON]}
    for s, g in (('L', 1), ('R', -1)):
        X = np.array([g, 0, 0.]); Z = np.array([0, 0, 1.]); D = np.array([0, -1, 0.])
        ua, fa, ha = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
        du, df = norm(fa - ua), norm(ha - fa)
        hinge = norm(np.cross(du, df))
        if np.linalg.norm(np.cross(du, df)) < 0.05: hinge = norm(np.cross(du, Z))
        ch = np.cross(X, Z)
        A['upperArm' + s] = align(du, hinge, X, ch)
        A['foreArm' + s] = align(df, hinge, X, ch)
        hd = J['middle1' + s] - ha; across = J['index1' + s] - J['pinky1' + s]
        H = align(hd, across, X, Z); A['hand' + s] = H
        for f in FINGERS[1:]:
            pts = [J[f'{f}{i}{s}'] for i in (1, 2, 3)] + [tips[f + s]]
            for i in range(3): A[f'{f}{i+1}{s}'] = align(pts[i + 1] - pts[i], across, X, Z)
        pts = [J[f'thumb{i}{s}'] for i in (1, 2, 3)] + [tips['thumb' + s]]
        want = [np.array([0.035 * g, -0.005, 0.025]), np.array([0.025 * g, 0, 0.015]), np.array([0.025 * g, 0, 0.015])]
        for i in range(3):
            d = H @ (pts[i + 1] - pts[i])
            A[f'thumb{i+1}{s}'] = swing(d, want[i]) @ H
        A['thigh' + s] = swing(J['shin' + s] - J['thigh' + s], [0.005 * g, -0.43, 0.01])
        A['shin' + s] = swing(J['foot' + s] - J['shin' + s], [0, -0.42, -0.03])
        # keep the foot pointing forward
        fd = J['toe' + s] - J['foot' + s]
        A['foot' + s] = A['toe' + s] = rot([0, 1, 0], -np.arctan2(fd[0], fd[2]))
    return A


def tpose_joints(J, A):
    out = {}
    for b in BONES[:NCANON]:
        p = PARENT[b]
        out[b] = np.array(J[b], float) if p is None else out[p] + A[p] @ (J[b] - J[p])
    return out


def lbs(V, W, M):
    """M[b] = 3x4 matrix."""
    out = np.zeros_like(V)
    for b in range(W.shape[1]):
        w = W[:, b]; k = w > 1e-5
        if k.any(): out[k] += (V[k] @ M[b][:, :3].T + M[b][:, 3]) * w[k, None]
    return out


def to_tpose_mats(J, A, JT):
    M = np.zeros((NBONE, 3, 4))
    for b in BONES[:NCANON]:
        M[BI[b], :, :3] = A[b]; M[BI[b], :, 3] = JT[b] - A[b] @ J[b]
    return M


def pose_mats(JT, local, root=None):
    """Forward kinematics in T-pose space. local: {bone: 3x3}. Returns world R, P."""
    R, P = {}, {}
    for b in BONES[:NCANON]:
        p = PARENT[b]; L = local.get(b, np.eye(3))
        if p is None: R[b] = L; P[b] = JT[b] if root is None else root
        else: R[b] = R[p] @ L; P[b] = P[p] + R[p] @ (JT[b] - JT[p])
    return R, P


# ------------------------------------------------------------------ the animator's bone order (js/cast/kit/core/rig.js)
KIT = ["hips", "spine", "chest", "chest2", "neck", "head", "clavL", "uaL", "faL", "handL", "fingL", "fing2L", "clavR", "uaR", "faR", "handR", "fingR", "fing2R", "thL", "shL", "ftL", "toeL", "thR", "shR", "ftR", "toeR", "thumbL", "thumb2L", "thumb3L", "idxL", "idx2L", "idx3L", "ringL", "ring2L", "ring3L", "pinkyL", "pinky2L", "pinky3L", "fing3L", "twistL", "uatwistL", "thtwistL", "thumbR", "thumb2R", "thumb3R", "idxR", "idx2R", "idx3R", "ringR", "ring2R", "ring3R", "pinkyR", "pinky2R", "pinky3R", "fing3R", "twistR", "uatwistR", "thtwistR", "eyeL", "eyeR", "jaw"]
_KN = {'upperChest': 'chest2', 'shoulder': 'clav', 'upperArm': 'ua', 'foreArm': 'fa', 'hand': 'hand', 'thigh': 'th', 'shin': 'sh', 'foot': 'ft', 'toe': 'toe'}
_KF = {'thumb': 'thumb', 'index': 'idx', 'middle': 'fing', 'ring': 'ring', 'pinky': 'pinky'}


def kit_name(n):
    if n in ('hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'jaw', 'eyeL', 'eyeR'): return _KN.get(n, n)
    b, s = n[:-1], n[-1]
    if b in _KN: return _KN[b] + s
    return _KF[b[:-1]] + ('' if b[-1] == '1' else b[-1]) + s


KITMAP = [KIT.index(kit_name(n)) for n in BONES[:NCANON]]   # our bone -> index in the animator's pose


def skin4(W):
    j, w = top4(np.asarray(W, float)); w = w.astype(int) // 4 * 4; w[:, 0] = 255 - w[:, 1:].sum(1)
    j = j.copy(); j[w == 0] = 0
    return j.astype(np.uint8), w.astype(np.uint8)
