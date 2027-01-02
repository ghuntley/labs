"""Shared rig, maths and packed container. Adapted from tests/snow-crash/art."""
import json, os, struct, zlib
import numpy as np

SRC = os.environ.get('AM_SRC', '/tmp/am/src')
OUT = os.environ.get('AM_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/three-body-problem/assets'))

# Canonical skeleton: +Y up, facing +Z, left is +X. Rest pose is a T-pose with identity rotations.
BONES = ['hips', 'spine', 'chest', 'upper', 'neck', 'head', 'jaw']
PAR = [-1, 0, 1, 2, 3, 4, 5]
RB = {'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'upper': 'Spine2', 'neck': 'Neck', 'head': 'Head', 'jaw': 'MJaw'}
UAL = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'upper': 'spine_03', 'neck': 'neck_01', 'head': 'Head'}


def add(n, p, rb, ual):
    PAR.append(BONES.index(p)); BONES.append(n); RB[n] = rb; UAL[n] = ual


for s in 'LR':
    m = s.lower()
    add('clav' + s, 'upper', f'{s} Clavicle', f'clavicle_{m}')
    add('ua' + s, 'clav' + s, f'{s} UpperArm', f'upperarm_{m}')
    add('fa' + s, 'ua' + s, f'{s} Forearm', f'lowerarm_{m}')
    add('hand' + s, 'fa' + s, f'{s} Hand', f'hand_{m}')
    add('fing' + s, 'hand' + s, f'{s} Finger2', f'middle_01_{m}')
    add('fing2' + s, 'fing' + s, f'{s} Finger21', f'middle_02_{m}')
for s in 'LR':
    m = s.lower()
    add('th' + s, 'hips', f'{s} Thigh', f'thigh_{m}')
    add('sh' + s, 'th' + s, f'{s} Calf', f'calf_{m}')
    add('ft' + s, 'sh' + s, f'{s} Foot', f'foot_{m}')
    add('toe' + s, 'ft' + s, f'{s} Toe0', f'ball_{m}')
BI = {b: i for i, b in enumerate(BONES)}
NB = len(BONES)


def rb_map(name):
    n = name.split(' ', 1)[1] if ' ' in name else name
    for k, v in RB.items():
        if v == n: return BI[k]
    if n in ('MBottomLip', 'MTongue', 'LMouthBottom', 'RMouthBottom'): return BI['jaw']
    if 'Finger' in n:
        s, f = n[0], n.split('Finger')[1]
        if f[0] == '0': return BI['hand' + s]
        return BI[('fing' if len(f) == 1 else 'fing2') + s]
    return BI['head']


def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def frame(d, r):
    x = norm(d); r = np.asarray(r, float); y = norm(r - x * (r * x).sum(-1, keepdims=True)); z = np.cross(x, y)
    return np.stack([x, y, z], -1)


def align(d0, r0, d1, r1):
    return frame(d1, r1) @ np.swapaxes(frame(d0, r0), -1, -2)


def swing(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = np.dot(a, b)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def rot(axis, ang):
    x, y, z = norm(axis); c, s = np.cos(ang), np.sin(ang); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])


def canon(J):
    """J: dict joint name -> position in the source rest pose. Returns A[NB,3,3] taking source rest to T-pose."""
    A = np.tile(np.eye(3), (NB, 1, 1))
    for s, g in (('L', 1), ('R', -1)):
        X = np.array([g, 0, 0.]); Z = np.array([0, 0, 1.]); D = np.array([0, -1, 0.])
        ua, fa, h = J['ua' + s], J['fa' + s], J['hand' + s]
        du, df = norm(fa - ua), norm(h - fa)
        hinge = norm(np.cross(du, df))
        ch = np.cross(X, Z)
        A[BI['ua' + s]] = align(du, hinge, X, ch)
        A[BI['fa' + s]] = align(df, hinge, X, ch)
        dh = J['fing' + s] - h; across = J['idx' + s] - J['pk' + s]
        A[BI['hand' + s]] = align(dh, across, X, Z)
        A[BI['fing' + s]] = align(J['fing2' + s] - J['fing' + s], across, X, Z)
        A[BI['fing2' + s]] = align(J['fing3' + s] - J['fing2' + s], across, X, Z)
        A[BI['th' + s]] = swing(J['sh' + s] - J['th' + s], D)
        A[BI['sh' + s]] = swing(J['ft' + s] - J['sh' + s], D)
    return A


def rb_joints(d):
    b = [str(x).split(' ', 1)[-1] for x in d['bones']]
    J = {k: d['P'][b.index(v)].astype(float) for k, v in RB.items()}
    for s in 'LR':
        J['idx' + s] = d['P'][b.index(f'{s} Finger1')].astype(float)
        J['pk' + s] = d['P'][b.index(f'{s} Finger4')].astype(float)
        J['fing3' + s] = d['P'][b.index(f'{s} Finger22')].astype(float)
        J['eye' + s] = d['P'][b.index(f'{s}Eye')].astype(float)
    J['nose'] = d['P'][b.index('MNose')].astype(float)
    J['lip'] = d['P'][b.index('MUpperLip')].astype(float)
    J['brow'] = d['P'][b.index('MMiddleEyebrow')].astype(float)
    return J, b


class Pack:
    """zlib( 'SNC1' | u32 json length | json | blobs )"""
    def __init__(self, **meta):
        self.meta = meta; self.blobs = []; self.off = 0

    def add(self, a, dt):
        a = np.ascontiguousarray(a, dtype=np.dtype(dt).newbyteorder('<'))
        b = a.tobytes(); r = [self.off, a.size]
        pad = (-len(b)) % 4; self.blobs.append(b + b'\0' * pad); self.off += len(b) + pad
        return r

    def save(self, path):
        h = json.dumps(self.meta, separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
        raw = b'SNC1' + struct.pack('<I', len(h)) + h + b''.join(self.blobs)
        path = os.path.join(OUT, path); os.makedirs(os.path.dirname(path), exist_ok=True)
        z = zlib.compress(raw, 9)
        open(path, 'wb').write(z)
        return len(z)
