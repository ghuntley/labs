"""Reader and retargeting for glTF (Quaternius UAL) motion."""
import glob, json, os, re, struct
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from rig import BONES, PARENT, BI, norm, frame

# Bones that carry baked rotation tracks. Fingers are posed procedurally at runtime.
TRACKS = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
          'shoulderL', 'upperArmL', 'foreArmL', 'handL', 'shoulderR', 'upperArmR', 'foreArmR', 'handR',
          'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR']


class Clip:
    """W: dict bone -> (F,3,3) world rotations away from T-pose. root: (F,3) hip offset in hip-heights. P: joint positions."""
    def __init__(self, W, root, P, fps=30):
        self.W, self.root, self.P, self.fps = W, root, P, fps
    def __len__(self): return len(self.root)
    def cut(self, a, b):
        a = max(0, a); b = min(len(self), b)
        return Clip({k: v[a:b] for k, v in self.W.items()}, self.root[a:b], {k: v[a:b] for k, v in self.P.items()}, self.fps)
    def yaw(self, ang):
        R = Rot.from_euler('y', ang).as_matrix()
        return Clip({k: R @ v for k, v in self.W.items()}, self.root @ R.T, {k: v @ R.T for k, v in self.P.items()}, self.fps)
    def resample(self, n):
        t = np.linspace(0, len(self) - 1, n); i = np.minimum(t.astype(int), len(self) - 2); f = (t - i)[:, None]
        W = {}
        for k, v in self.W.items():
            q = Rot.from_matrix(v).as_quat(); a, b = q[i], q[i + 1].copy()
            b[(a * b).sum(1) < 0] *= -1
            W[k] = Rot.from_quat(a * (1 - f) + b * f).as_matrix()
        L = lambda x: x[i] * (1 - f) + x[i + 1] * f
        return Clip(W, L(self.root), {k: L(v) for k, v in self.P.items()}, self.fps)
    def mirror(self):
        S = np.diag([-1., 1, 1]); sw = lambda k: k[:-1] + {'L': 'R', 'R': 'L'}[k[-1]] if k[-1] in 'LR' and k not in () else k
        return Clip({sw(k): S @ v @ S for k, v in self.W.items()}, self.root @ S, {sw(k): v @ S for k, v in self.P.items()}, self.fps)


def to_local(W):
    out = {}
    for b in TRACKS:
        p = PARENT[b]
        out[b] = W[b] if p is None else np.swapaxes(W[p], 1, 2) @ W[b]
    return out


# ------------------------------------------------------------------ glTF
UAL = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'upperChest': 'spine_03', 'neck': 'neck_01', 'head': 'Head'}
for s, m in (('L', 'l'), ('R', 'r')):
    UAL.update({'shoulder' + s: f'clavicle_{m}', 'upperArm' + s: f'upperarm_{m}', 'foreArm' + s: f'lowerarm_{m}', 'hand' + s: f'hand_{m}',
                'thigh' + s: f'thigh_{m}', 'shin' + s: f'calf_{m}', 'foot' + s: f'foot_{m}', 'toe' + s: f'ball_{m}'})


DEF = {'hips': 'DEF-hips', 'spine': 'DEF-spine.001', 'chest': 'DEF-spine.002', 'upperChest': 'DEF-spine.003', 'neck': 'DEF-neck', 'head': 'DEF-head'}
for s in 'LR':
    DEF.update({'shoulder' + s: f'DEF-shoulder.{s}', 'upperArm' + s: f'DEF-upper_arm.{s}', 'foreArm' + s: f'DEF-forearm.{s}', 'hand' + s: f'DEF-hand.{s}',
                'thigh' + s: f'DEF-thigh.{s}', 'shin' + s: f'DEF-shin.{s}', 'foot' + s: f'DEF-foot.{s}', 'toe' + s: f'DEF-toe.{s}'})


class Ual:
    def __init__(self, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n]); self.bin = b[28 + n:]
        self.nodes = self.j['nodes']; self.idx = {nd['name']: i for i, nd in enumerate(self.nodes)}
        self.M = DEF if 'DEF-hips' in self.idx else UAL
        self.par = {c: i for i, nd in enumerate(self.nodes) for c in nd.get('children', [])}
        self.anims = {a['name']: a for a in self.j['animations']}
        G, P = self.fk('A_TPose', np.array([0.0]))
        self.G0 = {k: v[0] for k, v in G.items()}; self.hip_h = P[self.M['hips']][0, 1]

    def acc(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]
        k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(self.bin, '<f4', a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k).astype(float)

    def dur(self, name): return max(self.acc(s['input'])[-1, 0] for s in self.anims[name]['samplers'])

    def fk(self, name, ts):
        a = self.anims[name]; tr = {}
        for ch in a['channels']:
            s = a['samplers'][ch['sampler']]; t = self.acc(s['input'])[:, 0]; v = self.acc(s['output'])
            path = ch['target']['path']
            if path == 'scale': continue
            if len(t) == 1: out = np.repeat(v, len(ts), 0)
            else:
                i = np.clip(np.searchsorted(t, ts, 'right') - 1, 0, len(t) - 2); f = np.clip((ts - t[i]) / np.maximum(t[i + 1] - t[i], 1e-6), 0, 1)[:, None]
                x, y = v[i], v[i + 1].copy()
                if path == 'rotation': y[(x * y).sum(1) < 0] *= -1
                out = x * (1 - f) + y * f
            tr[(ch['target']['node'], path)] = out
        G, P = {}, {}
        def rec(i):
            if i in G: return
            nd = self.nodes[i]
            q = tr.get((i, 'rotation'), np.repeat([nd.get('rotation', [0, 0, 0, 1])], len(ts), 0))
            t = tr.get((i, 'translation'), np.repeat([nd.get('translation', [0, 0, 0])], len(ts), 0))
            L = Rot.from_quat(q).as_matrix()
            if i in self.par:
                p = self.par[i]; rec(p); G[i] = G[p] @ L; P[i] = P[p] + np.einsum('fij,fj->fi', G[p], t)
            else: G[i] = L; P[i] = t
        for n in self.M.values(): rec(self.idx[n])
        return {n: G[self.idx[n]] for n in self.M.values()}, {n: P[self.idx[n]] for n in self.M.values()}

    def clip(self, name, fps=30):
        d = self.dur(name); ts = np.linspace(0, d, max(2, int(round(d * fps)) + 1))
        G, P = self.fk(name, ts); k = 1 / self.hip_h
        M = self.M
        return Clip({b: G[M[b]] @ self.G0[M[b]].T for b in TRACKS}, P[M['hips']] * k, {b: P[M[b]] * k for b in TRACKS}, fps)
