"""The shared skeleton of every body (as in art/rig.py), followed by the bones the cast drives itself.
T-pose, facing +Z, character's left is +X, Y up, identity rest rotations."""
import numpy as np

BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']
PARENT = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'upperChest': 'chest', 'neck': 'upperChest', 'head': 'neck'}
for s in 'LR':
    for b, p in [('shoulder', 'upperChest'), ('upperArm', 'shoulder' + s), ('foreArm', 'upperArm' + s), ('hand', 'foreArm' + s),
                 ('thumb', 'hand' + s), ('thumb2', 'thumb' + s), ('index', 'hand' + s), ('index2', 'index' + s), ('fingers', 'hand' + s), ('fingers2', 'fingers' + s)]:
        BONES.append(b + s); PARENT[b + s] = p
for s in 'LR':
    for b, p in [('thigh', 'hips'), ('shin', 'thigh' + s), ('foot', 'shin' + s), ('toe', 'foot' + s)]:
        BONES.append(b + s); PARENT[b + s] = p
BI = {b: i for i, b in enumerate(BONES)}

# MakeHuman game_engine bone -> canonical
MH = {'pelvis': 'hips', 'Root': 'hips', 'spine_01': 'spine', 'spine_02': 'chest', 'spine_03': 'upperChest', 'neck_01': 'neck', 'head': 'head'}
for s, m in (('L', 'l'), ('R', 'r')):
    MH.update({f'clavicle_{m}': 'shoulder' + s, f'upperarm_{m}': 'upperArm' + s, f'lowerarm_{m}': 'foreArm' + s, f'hand_{m}': 'hand' + s,
               f'thumb_01_{m}': 'thumb' + s, f'thumb_02_{m}': 'thumb2' + s, f'thumb_03_{m}': 'thumb2' + s,
               f'index_01_{m}': 'index' + s, f'index_02_{m}': 'index2' + s, f'index_03_{m}': 'index2' + s,
               f'thigh_{m}': 'thigh' + s, f'calf_{m}': 'shin' + s, f'foot_{m}': 'foot' + s, f'ball_{m}': 'toe' + s})
    for f in ('middle', 'ring', 'pinky'):
        MH[f'{f}_01_{m}'] = 'fingers' + s; MH[f'{f}_02_{m}'] = 'fingers2' + s; MH[f'{f}_03_{m}'] = 'fingers2' + s


def norm(v):
    v = np.asarray(v, float); n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-12)


def frame(d, ref):
    """Rotation whose columns are (d, ref', d x ref')."""
    x = norm(d); y = np.asarray(ref, float) - x * np.dot(ref, x); y = norm(y); z = np.cross(x, y)
    return np.stack([x, y, z], 1)


def align(d0, r0, d1, r1):
    """Rotation taking direction d0/ref r0 onto d1/r1."""
    return frame(d1, r1) @ frame(d0, r0).T


def swing(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = np.dot(a, b)
    if c < -0.9999:
        ax = norm(np.cross(a, [1, 0, 0] if abs(a[0]) < 0.9 else [0, 1, 0])); return 2 * np.outer(ax, ax) - np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def rot(axis, deg):
    a = np.radians(deg); x, y, z = norm(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])

NCANON = len(BONES)


def _b(n, p): BONES.append(n); PARENT[n] = p; BI[n] = len(BONES) - 1


_b('eyeL', 'head'); _b('eyeR', 'head')
# Helper bones driven at runtime: (name, parent, kind, driver, fraction).
# untwist: undoes that share of the driver's twist. twist: takes that share of the driver's twist. half: halfway between parent and driver.
HELPERS = []
for s in 'LR':
    HELPERS += [(f'uaTwist{s}', 'upperArm' + s, 'untwist', 'upperArm' + s, 0.6),
                (f'faTwist{s}', 'foreArm' + s, 'twist', 'hand' + s, 0.6),
                (f'thTwist{s}', 'thigh' + s, 'untwist', 'thigh' + s, 0.6),
                (f'shoulderHalf{s}', 'shoulder' + s, 'half', 'upperArm' + s, 0.5),
                (f'elbowHalf{s}', 'upperArm' + s, 'half', 'foreArm' + s, 0.5),
                (f'kneeHalf{s}', 'thigh' + s, 'half', 'shin' + s, 0.5),
                (f'hipHalf{s}', 'hips', 'half', 'thigh' + s, 0.5)]
for h in HELPERS: _b(h[0], h[1])
# Where each helper sits.
AT = {'uaTwist': 'upperArm', 'faTwist': 'hand', 'thTwist': 'thigh', 'shoulderHalf': 'upperArm', 'elbowHalf': 'foreArm', 'kneeHalf': 'shin', 'hipHalf': 'thigh'}
NBONE = len(BONES)


def side(*names): return [n + s for n in names for s in 'LR']


HAND = {s: [n + s for n in ('hand', 'thumb', 'thumb2', 'index', 'index2', 'fingers', 'fingers2')] for s in 'LR'}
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


def canon_w(W):
    """Fold helper weights back onto canonical bones."""
    o = np.array(W[:, :NCANON], float)
    if W.shape[1] > NCANON:
        for h, p, k, d, f in HELPERS:
            if k == 'half': o[:, BI[p]] += W[:, BI[h]] * 0.5; o[:, BI[d]] += W[:, BI[h]] * 0.5
            else: o[:, BI[p]] += W[:, BI[h]]
    return o


def lbs(V, W, M):
    """M[b] = 3x4 matrix."""
    out = np.zeros_like(V, dtype=float)
    for b in range(W.shape[1]):
        w = W[:, b]; k = w > 1e-5
        if k.any(): out[k] += (V[k] @ M[b][:, :3].T + M[b][:, 3]) * w[k, None]
    return out


def pose_mats(JT, local):
    """Forward kinematics in T-pose space. local: {bone: 3x3}. Returns skinning matrices."""
    R, P = {}, {}; M = np.zeros((NBONE, 3, 4))
    for b in BONES[:NCANON]:
        p = PARENT[b]; L = local.get(b, np.eye(3))
        if p is None: R[b] = L; P[b] = JT[b]
        else: R[b] = R[p] @ L; P[b] = P[p] + R[p] @ (JT[b] - JT[p])
        M[BI[b], :, :3] = R[b]; M[BI[b], :, 3] = P[b] - R[b] @ JT[b]
    return M
