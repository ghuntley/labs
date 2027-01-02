"""Shared skeleton. T-pose, facing +Z, the figure's left is +X, Y up, identity rest rotations."""
import numpy as np
from common import norm

TRACKS = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']
PARENT = dict(zip(TRACKS, [None] + TRACKS[:-1]))
RB = {'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'upperChest': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
for s in 'LR':
    for b, p, r in [('shoulder', 'upperChest', 'Clavicle'), ('upperArm', 'shoulder' + s, 'UpperArm'), ('foreArm', 'upperArm' + s, 'Forearm'), ('hand', 'foreArm' + s, 'Hand')]:
        TRACKS.append(b + s); PARENT[b + s] = p; RB[b + s] = f'{s} {r}'
for s in 'LR':
    for b, p, r in [('thigh', 'hips', 'Thigh'), ('shin', 'thigh' + s, 'Calf'), ('foot', 'shin' + s, 'Foot'), ('toe', 'foot' + s, 'Toe0')]:
        TRACKS.append(b + s); PARENT[b + s] = p; RB[b + s] = f'{s} {r}'
FINGERS = []
for s in 'LR':
    for b, p in [('thumb', 'hand'), ('thumb2', 'thumb'), ('index', 'hand'), ('index2', 'index'), ('fingers', 'hand'), ('fingers2', 'fingers')]:
        FINGERS.append(b + s); PARENT[b + s] = p + s
BODY = TRACKS + FINGERS
# Driven at runtime: eyes, a ring of two-joint cloth panels hanging from the hips, and hair.
EYES = ['eyeL', 'eyeR']
for e in EYES: PARENT[e] = 'head'
PANELS = 8   # panel 0 hangs in front, counting toward the figure's left
CLOTH = []
for i in range(PANELS):
    a, b = f'c{i}', f'c{i}b'; CLOTH += [a, b]; PARENT[a] = 'hips'; PARENT[b] = a
HAIRB = ['hairB', 'hairL', 'hairR']
for h in HAIRB: PARENT[h] = 'head'
BONES = BODY + EYES + CLOTH + HAIRB
BI = {b: i for i, b in enumerate(BONES)}
NB_ = len(BONES)


def side(*n): return [x + s for x in n for s in 'LR']
HANDS = side('hand') + FINGERS
ARMS = side('upperArm', 'foreArm')
LEGS = side('thigh', 'shin')
FEET = side('foot', 'toe')
TORSO = ['hips', 'spine', 'chest', 'upperChest', 'shoulderL', 'shoulderR']


def wsum(W, names): return W[..., [BI[n] for n in names]].sum(-1)


def onehot(b, n=None):
    w = np.zeros(NB_ if n is None else (n, NB_), np.float32); w[..., BI[b]] = 1; return w


MH = {'pelvis': 'hips', 'Root': 'hips', 'spine_01': 'spine', 'spine_02': 'chest', 'spine_03': 'upperChest', 'neck_01': 'neck', 'head': 'head'}
for s, m in (('L', 'l'), ('R', 'r')):
    MH.update({f'clavicle_{m}': 'shoulder' + s, f'upperarm_{m}': 'upperArm' + s, f'lowerarm_{m}': 'foreArm' + s, f'hand_{m}': 'hand' + s,
               f'thumb_01_{m}': 'thumb' + s, f'thumb_02_{m}': 'thumb2' + s, f'thumb_03_{m}': 'thumb2' + s,
               f'index_01_{m}': 'index' + s, f'index_02_{m}': 'index2' + s, f'index_03_{m}': 'index2' + s,
               f'thigh_{m}': 'thigh' + s, f'calf_{m}': 'shin' + s, f'foot_{m}': 'foot' + s, f'ball_{m}': 'toe' + s})
    for f in ('middle', 'ring', 'pinky'):
        MH[f'{f}_01_{m}'] = 'fingers' + s; MH[f'{f}_02_{m}'] = 'fingers2' + s; MH[f'{f}_03_{m}'] = 'fingers2' + s


def frame(d, ref):
    x = norm(d); y = norm(np.asarray(ref, float) - x * np.dot(ref, x)); return np.stack([x, y, np.cross(x, y)], 1)


def align(d0, r0, d1, r1): return frame(d1, r1) @ frame(d0, r0).T


def swing(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = np.dot(a, b)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def rot(axis, deg):
    a = np.radians(deg); x, y, z = norm(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])


# Geometry is bound with the arms lowered, close to how they usually hang, so shoulders keep their shape.
# Animation stays in T-pose terms; BIND[b] is the world rotation of each bone in the bound pose.
BIND_DEG = 50
BIND = {b: np.eye(3) for b in BONES}
for s, sg in (('L', 1), ('R', -1)):
    for b in ['upperArm' + s, 'foreArm' + s, 'hand' + s] + [f for f in FINGERS if f.endswith(s)]: BIND[b] = rot([0, 0, 1], -sg * BIND_DEG)


def to_bind(J):
    """T-pose joints -> bound joints."""
    out = {}
    for b in BONES:
        if b not in J: continue
        p = PARENT[b]
        out[b] = np.array(J[b], float) if p is None else out[p] + BIND[p] @ (J[b] - J[p])
    return out


def rebind(v, W, J, JB, inverse=False):
    """Carry points between the T-pose and the bound pose."""
    out = np.zeros_like(v, dtype=float); tot = np.zeros(len(v))
    for b in BONES:
        w = W[:, BI[b]]; m = w > 1e-5
        if not m.any() or b not in J: continue
        q = ((v[m] - JB[b]) @ BIND[b] + J[b]) if inverse else ((v[m] - J[b]) @ BIND[b].T + JB[b])
        out[m] += q * w[m, None]; tot[m] += w[m]
    return out / np.maximum(tot, 1e-9)[:, None]


def extra_joints(J, eyeL, eyeR, u):
    """Joints of the runtime-driven bones for a frame."""
    out = {'eyeL': np.array(eyeL), 'eyeR': np.array(eyeR)}
    hip, knee, tx = J['hips'][1], J['shinL'][1], J['thighL'][0]
    for i in range(PANELS):
        a = i / PANELS * 2 * np.pi; x = np.sin(a) * tx * .9; z = np.cos(a) * .02 * u + J['thighL'][2]
        out[f'c{i}'] = np.array([x, hip, z]); out[f'c{i}b'] = np.array([x, knee, z])
    h = J['head']
    out['hairB'] = h + np.array([0, .06, -.07]) * u; out['hairL'] = h + np.array([.07, .04, .0]) * u; out['hairR'] = h + np.array([-.07, .04, .0]) * u
    return out
