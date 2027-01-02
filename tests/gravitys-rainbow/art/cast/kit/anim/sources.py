"""Readers that turn BVH, glTF, dumped FBX and Touché CSV motion into one common form.

A Take holds world-space transforms in kit axes (+y up):
  names   [str]            joint names
  parent  [int]            parent index or -1
  R       (F,J,3,3)        world rotations
  P       (F,J,3)          world positions
  R0, P0  (J,3,3), (J,3)   rest transforms (may be None)
  ends    {name: (3,)}     end-site offsets in the joint's own frame
  fps     float
"""
import glob, json, os, re, struct, csv, io
import numpy as np
from scipy.spatial.transform import Rotation as Rot

SRC = os.environ.get('ANIM_SRC', os.environ.get('CAST_SRC', '/tmp/src') + '/anim')
WORK = os.environ.get('ANIM_WORK', '/tmp/gr/work/anim')


class Take:
    def __init__(self, names, parent, R, P, fps, R0=None, P0=None, ends=None, name='', src=''):
        self.names = [re.sub(r'^Bip0\d', 'Bip01', str(n)) for n in names]; self.parent = [int(p) for p in parent]
        self.R, self.P, self.fps = np.asarray(R, float), np.asarray(P, float), float(fps)
        self.R0 = None if R0 is None else np.asarray(R0, float)
        self.P0 = None if P0 is None else np.asarray(P0, float)
        self.ends = ends or {}; self.name, self.src = name, src
        self.idx = {n: i for i, n in enumerate(self.names)}
        self.extra = {}

    def __len__(self): return len(self.P)
    def r(self, n): return self.R[:, self.idx[n]]
    def p(self, n): return self.P[:, self.idx[n]]
    def has(self, n): return n in self.idx
    def cut(self, a, b=None):
        sl = a if isinstance(a, slice) else slice(a, b)
        t = Take(self.names, self.parent, self.R[sl], self.P[sl], self.fps, self.R0, self.P0, self.ends, self.name, self.src)
        t.extra = self.extra; return t


def qmat(q):
    q = np.asarray(q, float)
    return Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(q.shape[:-1] + (3, 3))


def fk(parent, L, O):
    """L (F,J,3,3) local rotations, O (F,J,3) or (J,3) local offsets -> world R, P."""
    F, J = L.shape[:2]
    O = np.broadcast_to(O, (F, J, 3))
    R, P = np.empty_like(L), np.empty((F, J, 3))
    done = [False] * J

    def rec(j):
        if done[j]: return
        p = parent[j]
        if p < 0: R[:, j] = L[:, j]; P[:, j] = O[:, j]
        else:
            rec(p); R[:, j] = R[:, p] @ L[:, j]; P[:, j] = P[:, p] + np.einsum('fij,fj->fi', R[:, p], O[:, j])
        done[j] = True
    for j in range(J): rec(j)
    return R, P


# ------------------------------------------------------------------ BVH
def read_bvh(path, fps=30, first=0, limit=None):
    txt = open(path, errors='replace').read(); head, mot = txt.split('MOTION', 1)
    names, parent, offs, chans, stack, ends = [], [], [], [], [], {}
    toks = re.findall(r'[{}]|[^\s{}]+', head); i = 0; cur = -1; in_end = False
    while i < len(toks):
        t = toks[i]
        if t in ('ROOT', 'JOINT'):
            j = i + 1; nm = []
            while toks[j] != '{': nm.append(toks[j]); j += 1
            names.append(' '.join(nm)); parent.append(stack[-1] if stack else -1); chans.append([]); offs.append(np.zeros(3)); cur = len(names) - 1; i = j; in_end = False; continue
        if t == 'End': in_end = True; i += 2; continue
        if t == '{': stack.append(cur); i += 1; continue
        if t == '}': stack.pop(); in_end = False; i += 1; continue
        if t == 'OFFSET':
            o = np.array([float(x) for x in toks[i + 1:i + 4]])
            if in_end: ends[names[stack[-1]]] = o
            else: offs[cur] = o
            i += 4; continue
        if t == 'CHANNELS':
            n = int(toks[i + 1]); chans[cur] = toks[i + 2:i + 2 + n]; i += 2 + n; continue
        i += 1
    lines = mot.strip().splitlines()
    nf = int(lines[0].split()[-1]); dt = float(lines[1].split()[-1])
    rows = [l for l in lines[2:2 + nf] if l.strip()]
    step = max(1, int(round(1 / fps / dt)))
    sel = rows[first::step]
    if limit: sel = sel[:int(limit * fps)]
    data = np.array(' '.join([rows[0]] + sel).split(), float).reshape(len(sel) + 1, -1)
    J = len(names); L = np.tile(np.eye(3), (len(data), J, 1, 1)); O = np.tile(np.array(offs), (len(data), 1, 1)); c = 0
    for j in range(J):
        ch = chans[j]; d = data[:, c:c + len(ch)]; c += len(ch)
        rc = [k for k, x in enumerate(ch) if x.endswith('rotation')]
        if rc: L[:, j] = Rot.from_euler(''.join(ch[k][0] for k in rc), d[:, rc], degrees=True).as_matrix()
        for k, x in enumerate(ch):
            if x.endswith('position'):
                a = 'XYZ'.index(x[0])
                O[:, j, a] = d[:, k] if parent[j] < 0 else offs[j][a] + d[:, k]
    R, P = fk(parent, L, O)
    R0, P0 = fk(parent, np.tile(np.eye(3), (1, J, 1, 1)), np.array(offs))
    t = Take(names, parent, R[1:], P[1:], 1 / dt / step, R0[0], P0[0], ends, os.path.basename(path)[:-4])
    t.extra['first'] = (R[0], P[0])
    return t


# ------------------------------------------------------------------ glTF
class Gltf:
    CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
    NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

    def __init__(self, path):
        b = open(path, 'rb').read()
        if b[:4] == b'glTF':
            n = struct.unpack('<I', b[12:16])[0]
            self.j = json.loads(b[20:20 + n]); self.bufs = [b[28 + n:]]
        else:
            self.j = json.loads(b); d = os.path.dirname(path)
            self.bufs = [open(os.path.join(d, x['uri']), 'rb').read() for x in self.j['buffers']]
        self.nodes = self.j['nodes']; self.names = [nd.get('name', f'n{i}') for i, nd in enumerate(self.nodes)]
        self.parent = [-1] * len(self.nodes)
        for i, nd in enumerate(self.nodes):
            for c in nd.get('children', []): self.parent[c] = i
        self.anims = {a.get('name', f'a{i}'): a for i, a in enumerate(self.j.get('animations', []))}
        self.rest = [self._local(nd) for nd in self.nodes]
        self.path = path

    def _local(self, nd):
        if 'matrix' in nd:
            M = np.array(nd['matrix']).reshape(4, 4).T; s = np.linalg.norm(M[:3, :3], axis=0)
            return M[:3, 3], Rot.from_matrix(M[:3, :3] / s).as_quat(), s
        return np.array(nd.get('translation', [0, 0, 0.])), np.array(nd.get('rotation', [0, 0, 0, 1.])), np.array(nd.get('scale', [1, 1, 1.]))

    def acc(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]
        k = self.NC[a['type']]; dt = np.dtype(self.CT[a['componentType']])
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', dt.itemsize * k)
        arr = np.ndarray((a['count'], k), dt, self.bufs[v.get('buffer', 0)], off, (st, dt.itemsize)).astype(float)
        if a.get('normalized'): arr /= np.iinfo(dt).max
        return arr

    def dur(self, name): return max(self.acc(s['input'])[-1, 0] for s in self.anims[name]['samplers'])

    def world(self, name=None, ts=(0.,)):
        ts = np.asarray(ts, float); F = len(ts); J = len(self.nodes)
        T = np.tile(np.array([r[0] for r in self.rest]), (F, 1, 1)); Q = np.tile(np.array([r[1] for r in self.rest]), (F, 1, 1)); S = np.tile(np.array([r[2] for r in self.rest]), (F, 1, 1))
        if name is not None:
            a = self.anims[name]
            for ch in a['channels']:
                path = ch['target']['path']; nd = ch['target'].get('node')
                if nd is None or path not in ('translation', 'rotation', 'scale'): continue
                s = a['samplers'][ch['sampler']]; t = self.acc(s['input'])[:, 0]; v = self.acc(s['output'])
                mode = s.get('interpolation', 'LINEAR')
                if mode == 'CUBICSPLINE': v = v[1::3]
                if len(t) == 1: out = np.repeat(v, F, 0)
                else:
                    i = np.clip(np.searchsorted(t, ts, 'right') - 1, 0, len(t) - 2)
                    f = np.clip((ts - t[i]) / np.maximum(t[i + 1] - t[i], 1e-6), 0, 1)[:, None]
                    if mode == 'STEP': f = (f >= 1).astype(float)
                    x, y = v[i], v[i + 1].copy()
                    if path == 'rotation': y[(x * y).sum(1) < 0] *= -1
                    out = x * (1 - f) + y * f
                {'translation': T, 'rotation': Q, 'scale': S}[path][:, nd] = out
        L = qmat(Q); R = np.empty_like(L); P = np.empty((F, J, 3)); W = np.empty((F, J))
        done = [False] * J

        def rec(j):
            if done[j]: return
            p = self.parent[j]
            if p < 0: R[:, j] = L[:, j]; P[:, j] = T[:, j]; W[:, j] = S[:, j, 0]
            else:
                rec(p); R[:, j] = R[:, p] @ L[:, j]; W[:, j] = W[:, p] * S[:, j, 0]
                P[:, j] = P[:, p] + np.einsum('fij,fj->fi', R[:, p], T[:, j] * W[:, p, None])
            done[j] = True
        for j in range(J): rec(j)
        return R, P

    def take(self, name, fps=30, rest=None):
        d = self.dur(name); n = max(2, int(round(d * fps)) + 1)
        R, P = self.world(name, np.linspace(0, d, n))
        R0, P0 = self.world(rest) if rest else self.world(None)
        return Take(self.names, self.parent, R, P, (n - 1) / max(d, 1e-6), R0[0], P0[0], name=name)


# ------------------------------------------------------------------ dumped FBX
def read_npz(path):
    d = np.load(path)
    R = d['R'] if 'R' in d else d['R0'][None]; P = d['P'] if 'P' in d else d['P0'][None]
    t = Take(d['names'], d['parent'], R, P, float(d['fps']) if 'fps' in d else 30, d['R0'], d['P0'], name=os.path.basename(path)[:-4])
    if 'total' in d: t.extra['total'] = float(d['total'])
    return t


# ------------------------------------------------------------------ Touché (Ninja Theory sword mocap)
TOUCHE_PAR = {'root': None, 'COG': 'root', 'spine_00': 'COG', 'spine_01': 'spine_00', 'spine_02': 'spine_01', 'spine_03': 'spine_02', 'sternum': 'spine_03',
              'neck': 'sternum', 'head': 'neck', 'l_shoulder': 'sternum', 'l_arm': 'l_shoulder', 'l_elbow': 'l_arm', 'l_wrist': 'l_elbow',
              'l_weapon_01': 'root', 'l_weapon_02': 'root', 'r_shoulder': 'sternum', 'r_arm': 'r_shoulder', 'r_elbow': 'r_arm', 'r_wrist': 'r_elbow',
              'r_weapon_01': 'r_wrist', 'r_weapon_02': 'r_wrist', 'l_leg': 'COG', 'l_knee': 'l_leg', 'l_ankle': 'l_knee', 'l_ball': 'l_ankle', 'end_l_ball': 'l_ball',
              'r_leg': 'COG', 'r_knee': 'r_leg', 'r_ankle': 'r_knee', 'r_ball': 'r_ankle', 'end_r_ball': 'r_ball'}


def touche_csv(path):
    """Parse one Touché CSV into (joints, (F,J,7) xyz + quat xyzw), caching an .npz beside it."""
    cache = path[:-4] + '.npz'
    if os.path.exists(cache):
        d = np.load(cache); return [str(x) for x in d['joints']], d['A']
    with open(path) as fh:
        head = fh.readline().strip().split(','); rows = [l.rstrip('\n').split(',') for l in fh if l.strip()]
    idx = {c: i for i, c in enumerate(head)}
    joints = [c.split(':')[0] for c in head if c.endswith(':cs:position:x')]
    cols = [idx[c] for j in joints for c in [f'{j}:cs:position:{a}' for a in 'xyz'] + [f'{j}:cs:quaternion:{a}' for a in 'xyzw']]
    A = np.array([[float(r[c]) for c in cols] for r in rows], np.float32).reshape(len(rows), len(joints), 7)
    np.savez(cache, joints=joints, A=A)
    return joints, A


def read_touche(take):
    """take like '00' or '02_A': all chunks of one recording joined."""
    files = sorted(glob.glob(f'{SRC}/touche/data/data/captures/*/mf_crz_swd_static_{take}.*.CSV'), key=os.path.basename)
    parts = [touche_csv(f) for f in files]
    joints = parts[0][0]; A = np.concatenate([p[1] for p in parts]).astype(float)
    # Unreal: x forward, y right, z up, left-handed, centimetres. Kit: x left, y up, z forward.
    C = np.array([[0, -1, 0], [0, 0, 1], [1, 0, 0.]])
    P = A[..., :3] @ C.T / 100
    R = C @ qmat(A[..., 3:]) @ C.T
    par = [joints.index(TOUCHE_PAR[j]) if TOUCHE_PAR.get(j) else -1 for j in joints]
    t = Take(joints, par, R, P, 30, name='touche_' + take, src='touche')
    w = joints.index('r_weapon_01')
    ax = R[:, w] @ (C @ np.array([1., 0, 0]))
    tip = P[:, w] - ax * 0.2
    t.extra['sword'] = (tip + ax * 0.9, -ax)          # hilt, direction toward the tip
    o = joints.index('l_weapon_01'); t.extra['other'] = P[:, o]
    return t
