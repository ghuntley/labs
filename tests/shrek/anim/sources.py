"""Readers that bring three motion libraries onto the shared T-pose rig (games/shrek/engine/rig.js).
Model space: +Y up, facing +Z, the character's left at +X.
A Clip holds W[bone] = (F,3,3) world rotations away from the T-pose, root = (F,3) hip position in
hip heights, P[bone] = joint positions in the same units, and grip = (F,4) curl of index/fingers L, R."""
import gzip, json, os, struct
import numpy as np
from scipy.spatial.transform import Rotation as Rot

BONES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head'] + [b + s for s in 'LR' for b in ('clav', 'arm', 'fore', 'hand')] + \
        [b + s for s in 'LR' for b in ('thigh', 'shin', 'foot', 'toe')]
PAR = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'chest2': 'chest', 'neck': 'chest2', 'head': 'neck'}
for s in 'LR':
    PAR.update({'clav' + s: 'chest2', 'arm' + s: 'clav' + s, 'fore' + s: 'arm' + s, 'hand' + s: 'fore' + s,
                'thigh' + s: 'hips', 'shin' + s: 'thigh' + s, 'foot' + s: 'shin' + s, 'toe' + s: 'foot' + s})
REPO = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..'))


def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def frame(d, ref):
    x = norm(d); y = norm(np.asarray(ref, float) - x * np.dot(ref, x)); return np.stack([x, y, np.cross(x, y)], 1)


def swing(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def quat(M): return Rot.from_matrix(M).as_quat()
def mat(q): return Rot.from_quat(q).as_matrix()


def nlerp(a, b, t):
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b)
    return norm(a * (1 - t) + b * t)


def swap(k): return k[:-1] + ('R' if k[-1] == 'L' else 'L') if k[-1] in 'LR' else k


class Clip:
    def __init__(self, W, root, P, fps=30, grip=None):
        self.W, self.root, self.P, self.fps = W, np.asarray(root, float), P, fps
        self.grip = np.full((len(self.root), 4), .3) if grip is None else grip

    def __len__(self): return len(self.root)
    @property
    def dur(self): return (len(self) - 1) / self.fps
    def map(self, f): return Clip({k: f(v) for k, v in self.W.items()}, f(self.root), {k: f(v) for k, v in self.P.items()}, self.fps, f(self.grip))
    def cut(self, a, b=None): return self.map(lambda v: v[max(0, a):b])
    def sec(self, t0, t1=None): return self.cut(int(round(t0 * self.fps)), None if t1 is None else int(round(t1 * self.fps)) + 1)
    def reverse(self): return self.map(lambda v: v[::-1].copy())

    def yaw(self, ang):
        R = Rot.from_euler('y', ang).as_matrix()
        return Clip({k: R @ v for k, v in self.W.items()}, self.root @ R.T, {k: v @ R.T for k, v in self.P.items()}, self.fps, self.grip)

    def at(self, t, fps=None):
        """Resample at frame positions t."""
        t = np.clip(np.asarray(t, float), 0, len(self) - 1); i = np.minimum(t.astype(int), len(self) - 2); f = (t - i)[:, None]
        L = lambda x: x[i] * (1 - f) + x[i + 1] * f
        W = {}
        for k, v in self.W.items():
            q = quat(v); W[k] = mat(nlerp(q[i], q[i + 1], f))
        return Clip(W, L(self.root), {k: L(v) for k, v in self.P.items()}, fps or self.fps, L(self.grip))

    def rate(self, fps):
        n = max(2, int(round(self.dur * fps)) + 1)
        return self.at(np.linspace(0, len(self) - 1, n), (n - 1) / self.dur)

    def mirror(self):
        S = np.diag([-1., 1, 1])
        return Clip({swap(k): S @ v @ S for k, v in self.W.items()}, self.root @ S, {swap(k): v @ S for k, v in self.P.items()}, self.fps, self.grip[:, [2, 3, 0, 1]])

    def then(self, o):
        c = lambda a, b: np.concatenate([a, b[1:]])
        return Clip({k: c(self.W[k], o.W[k]) for k in self.W}, c(self.root, o.root), {k: c(self.P[k], o.P[k]) for k in self.P}, self.fps, c(self.grip, o.grip))

    def loop(self, k=10):
        """Cross-fade the tail into the head; the last frame repeats the first."""
        k = min(k, len(self) // 4); n = len(self) - k; w = (np.arange(k) / k)[:, None]
        def L(x):
            o = x[:n].copy(); o[:k] = x[n:] * (1 - w) + x[:k] * w; return np.concatenate([o, o[:1]])
        W = {}
        for b, v in self.W.items():
            q = quat(v); o = q[:n].copy(); o[:k] = nlerp(q[n:], q[:k], w); W[b] = mat(np.concatenate([o, o[:1]]))
        return Clip(W, L(self.root), {b: L(v) for b, v in self.P.items()}, self.fps, L(self.grip))

    def local(self):
        return np.stack([quat(self.W[b] if PAR[b] is None else np.swapaxes(self.W[PAR[b]], 1, 2) @ self.W[b]) for b in BONES], 1)

    def facing(self, f=None):
        d = self.W['hips'] @ [0, 0, 1.]
        d = d.mean(0) if f is None else d[f]
        return np.arctan2(d[0], d[2])


def curl(a, b, c, d):
    """0 straight .. 1 fist, from four points along a finger."""
    u, v, w = norm(b - a), norm(c - b), norm(d - c)
    ang = np.arccos(np.clip((u * v).sum(-1), -1, 1)) + np.arccos(np.clip((v * w).sum(-1), -1, 1))
    return np.clip((ang - .15) / 2.6, 0, 1)


# ------------------------------------------------------------------ Quaternius
UAL = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'chest2': 'spine_03', 'neck': 'neck_01', 'head': 'Head'}
for s in 'LR':
    m = s.lower()
    UAL.update({'clav' + s: f'clavicle_{m}', 'arm' + s: f'upperarm_{m}', 'fore' + s: f'lowerarm_{m}', 'hand' + s: f'hand_{m}',
                'thigh' + s: f'thigh_{m}', 'shin' + s: f'calf_{m}', 'foot' + s: f'foot_{m}', 'toe' + s: f'ball_{m}'})
FING = [f'{f}_0{i}_{m}' for m in 'lr' for f in ('index', 'middle') for i in (1, 2, 3)]


class Ual:
    def __init__(self, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n]); self.bin = b[28 + n:]
        self.nodes = self.j['nodes']; self.idx = {nd['name']: i for i, nd in enumerate(self.nodes)}
        self.par = {c: i for i, nd in enumerate(self.nodes) for c in nd.get('children', [])}
        self.anims = {a['name']: a for a in self.j['animations']}
        G, P = self.fk('A_TPose', np.array([0.0]))
        self.G0 = {k: v[0] for k, v in G.items()}; self.P0 = {k: v[0] for k, v in P.items()}; self.hip = P['pelvis'][0, 1]
        # Straighten limbs onto the canonical axes so every source agrees.
        self.C = {b: self.G0[UAL[b]].T.copy() for b in BONES}
        for s, sg in (('L', 1), ('R', -1)):
            out = np.array([sg, 0, 0.])
            for a, c in (('arm', 'fore'), ('fore', 'hand')):
                self.C[a + s] = self.C[a + s] @ swing(self.P0[UAL[c + s]] - self.P0[UAL[a + s]], out).T
            self.C['hand' + s] = self.C['hand' + s] @ swing(self.P0[f'middle_01_{s.lower()}'] - self.P0[UAL['hand' + s]], out).T
            for a, c in (('thigh', 'shin'), ('shin', 'foot')):
                self.C[a + s] = self.C[a + s] @ swing(self.P0[UAL[c + s]] - self.P0[UAL[a + s]], [0, -1, 0.]).T

    def acc(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]
        k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(self.bin, '<f4', a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k).astype(float)

    def dur(self, name): return max(self.acc(s['input'])[-1, 0] for s in self.anims[name]['samplers'])

    def fk(self, name, ts):
        a = self.anims[name]; tr = {}
        for ch in a['channels']:
            s = a['samplers'][ch['sampler']]; t = self.acc(s['input'])[:, 0]; v = self.acc(s['output']); path = ch['target']['path']
            if path == 'scale': continue
            if len(t) == 1: out = np.repeat(v, len(ts), 0)
            else:
                i = np.clip(np.searchsorted(t, ts, 'right') - 1, 0, len(t) - 2); f = np.clip((ts - t[i]) / np.maximum(t[i + 1] - t[i], 1e-6), 0, 1)[:, None]
                out = nlerp(v[i], v[i + 1], f) if path == 'rotation' else v[i] * (1 - f) + v[i + 1] * f
            tr[(ch['target']['node'], path)] = out
        G, P = {}, {}
        def rec(i):
            if i in G: return
            nd = self.nodes[i]
            L = mat(tr.get((i, 'rotation'), np.repeat([nd.get('rotation', [0, 0, 0, 1])], len(ts), 0)))
            t = tr.get((i, 'translation'), np.repeat([nd.get('translation', [0, 0, 0])], len(ts), 0))
            if i in self.par:
                p = self.par[i]; rec(p); G[i] = G[p] @ L; P[i] = P[p] + np.einsum('fij,fj->fi', G[p], t)
            else: G[i] = L; P[i] = t
        want = list(UAL.values()) + FING
        for n in want: rec(self.idx[n])
        return {n: G[self.idx[n]] for n in want}, {n: P[self.idx[n]] for n in want}

    def clip(self, name, fps=30):
        d = self.dur(name); n = max(2, int(round(d * fps)) + 1); ts = np.linspace(0, d, n)
        G, P = self.fk(name, ts); k = 1 / self.hip
        grip = np.stack([curl(P[f'hand_{m}'], P[f'{f}_01_{m}'], P[f'{f}_02_{m}'], P[f'{f}_03_{m}']) for m in 'lr' for f in ('index', 'middle')], 1)
        o = np.array([0, 0, self.P0['pelvis'][2]])
        return Clip({b: G[UAL[b]] @ self.C[b] for b in BONES}, (P['pelvis'] - o) * k, {b: (P[UAL[b]] - o) * k for b in BONES}, (n - 1) / d, grip)


# ------------------------------------------------------------------ Rocketbox
class Rocket:
    def __init__(self, folder):
        self.dir = folder; self.bind = {}
        for g in 'mf':
            R, P = self.split(np.load(f'{folder}/bind_{g}.npz')['M'])
            S = dict(zip(BONES, P[:22])); T = {b: np.eye(3) for b in BONES}
            for s, sg, o in (('L', 1, 22), ('R', -1, 29)):
                out, fwd = np.array([sg, 0, 0.]), np.array([0, 0, 1.])
                side = P[o] - P[o + 6]
                Rh = frame(out, fwd) @ frame(P[o + 3] - S['hand' + s], side).T
                Rf0 = swing(S['hand' + s] - S['fore' + s], out)
                tw = Rh @ Rf0.T; ang = np.arctan2(tw[2, 1], tw[1, 1])
                T['arm' + s] = swing(S['fore' + s] - S['arm' + s], out)
                T['fore' + s] = Rot.from_euler('x', ang * .6).as_matrix() @ Rf0
                T['hand' + s] = Rh
                T['thigh' + s] = swing(S['shin' + s] - S['thigh' + s], [0, -1, 0.])
                T['shin' + s] = swing(S['foot' + s] - S['shin' + s], [0, -1, 0.])
                v = S['toe' + s] - S['foot' + s]; T['foot' + s] = T['toe' + s] = Rot.from_euler('y', -np.arctan2(v[0], v[2])).as_matrix()
            self.bind[g] = (np.array([R[i].T @ T[b].T for i, b in enumerate(BONES)]), P[0, 1])

    @staticmethod
    def split(M):
        C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]]); M = M.astype(float)
        R = M[..., :3, :3] / np.linalg.norm(M[..., :3, :3], axis=-2, keepdims=True)
        return C @ R @ C.T, M[..., :3, 3] @ C.T

    def clip(self, name):
        z = np.load(f'{self.dir}/{name}.npz'); C, hip = self.bind[name[0]]
        R, P = self.split(z['M']); W = R[:, :22] @ C; P = P / hip
        g = []
        for h, o in ((9, 22), (13, 29)):
            g += [curl(P[:, h], P[:, o], P[:, o + 1], P[:, o + 2]), curl(P[:, h], P[:, o + 3], P[:, o + 4], P[:, o + 5])]
        return Clip({b: W[:, i] for i, b in enumerate(BONES)}, P[:, 0], {b: P[:, i] for i, b in enumerate(BONES)}, float(z['fps']), np.stack(g, 1))


# ------------------------------------------------------------------ ACCAD, as retargeted for Freeflow
REF = {'hips': (0, .96, 0), 'spine': (0, 1.07, 0), 'chest': (0, 1.22, 0), 'chest2': (0, 1.36, 0), 'neck': (0, 1.51, 0), 'head': (0, 1.6, 0)}
for s, k in (('L', 1), ('R', -1)):
    REF.update({'clav' + s: (.03 * k, 1.45, 0), 'arm' + s: (.19 * k, 1.45, 0), 'fore' + s: (.47 * k, 1.45, 0), 'hand' + s: (.72 * k, 1.45, 0),
                'thigh' + s: (.1 * k, .92, 0), 'shin' + s: (.1 * k, .5, 0), 'foot' + s: (.1 * k, .09, 0), 'toe' + s: (.1 * k, .02, .12)})


def fk(W, root):
    P = {'hips': root}
    for b in BONES[1:]:
        p = PAR[b]; P[b] = P[p] + W[p] @ ((np.array(REF[b]) - REF[p]) / .96)
    return P


class Freeflow:
    MAP = {'upperChest': 'chest2', 'shoulder': 'clav', 'upperArm': 'arm', 'foreArm': 'fore'}

    def __init__(self):
        b = gzip.decompress(open(f'{REPO}/games/freeflow/engine/kit/anims.ffk', 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
        self.m = json.loads(b[8:8 + n]); d = b[8 + n:]
        get = lambda k, t: np.frombuffer(d, t, self.m['views'][k][2], self.m['views'][k][1])
        self.q = get('rot', '<i2').reshape(-1, len(self.m['tracks']), 4) / 32767.
        self.r = get('root', '<f4').reshape(-1, 3).astype(float)

    def name(self, t):
        for a, b in self.MAP.items():
            if t.startswith(a): return b + t[len(a):]
        return t

    def clip(self, n):
        c = self.m['clips'][n]; a, e = c['start'], c['start'] + c['frames']
        L = {self.name(t): mat(self.q[a:e, i]) for i, t in enumerate(self.m['tracks'])}
        W = {}
        for b in BONES: W[b] = L[b] if PAR[b] is None else W[PAR[b]] @ L[b]
        root = self.r[a:e].copy()
        if c['loop']:
            W = {b: np.concatenate([v, v[:1]]) for b, v in W.items()}; root = np.concatenate([root, root[:1]])
        return Clip(W, root, fk(W, root), c['fps'], np.full((len(root), 4), .9)), c.get('hit')
