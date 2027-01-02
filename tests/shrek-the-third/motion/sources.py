"""Readers that bring five motion libraries onto one canonical T-pose skeleton.
Model space: +Y up, facing +Z, the character's left at +X.
A Clip holds W[bone] = (F,3,3) world rotations away from the T-pose, root = (F,3) hip position in
hip heights, P[bone] = joint positions in the same units, and grip = (F,4) curl of index/fingers L, R."""
import csv, glob, json, os, re, struct
from scipy.ndimage import gaussian_filter1d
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

    def shift(self, d):
        d = np.asarray(d, float)
        return Clip(self.W, self.root - d, {k: p - d for k, p in self.P.items()}, self.fps, self.grip)

    def smooth(self, s=1.0):
        g = lambda x: gaussian_filter1d(x, s, axis=0, mode='nearest')
        W = {}
        for k, v in self.W.items():
            q = quat(v); sg = np.cumprod(np.r_[1, np.where((q[1:] * q[:-1]).sum(1) < 0, -1, 1)]); W[k] = mat(norm(g(q * sg[:, None])))
        return Clip(W, g(self.root), {k: g(v) for k, v in self.P.items()}, self.fps, g(self.grip))

    def warp(self, pairs, fps=30):
        """Retime through (out seconds, source seconds) pairs."""
        o, s = np.array(pairs, float).T; n = max(2, int(round(o[-1] * fps)) + 1)
        return self.at(np.interp(np.linspace(0, o[-1], n), o, s) * self.fps, (n - 1) / o[-1])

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
FING = [f'{f}_0{i}_{m}' for m in 'lr' for f in ('index', 'middle', 'pinky') for i in (1, 2, 3)]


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
            m = s.lower(); Rh = frame(out, [0, 0, 1.]) @ frame(self.P0[f'middle_01_{m}'] - self.P0[UAL['hand' + s]], self.P0[f'index_01_{m}'] - self.P0[f'pinky_01_{m}']).T
            self.C['hand' + s] = self.C['hand' + s] @ Rh.T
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



# ------------------------------------------------------------------ BVH: CMU, ACCAD, 100STYLE
def frames(d, r):
    x = norm(d); r = np.broadcast_to(r, x.shape); y = norm(r - x * (r * x).sum(-1, keepdims=True)); z = np.cross(x, y)
    return np.stack([x, y, z], -1)


def mean_rot(M): return Rot.from_matrix(M).mean().as_matrix()
def mix(a, b, t): return mat(nlerp(quat(a), quat(b), t))


def read_bvh(path, step=1, first=0, last=None, keep0=False):
    head, mot = open(path).read().split('MOTION')
    names, parent, offs, chans, stack, ends = [], [], [], [], [], {}
    toks = head.split(); i = 0; cur = -1; in_end = False
    while i < len(toks):
        t = toks[i]
        if t in ('ROOT', 'JOINT'): names.append(toks[i + 1]); parent.append(stack[-1] if stack else -1); chans.append([]); offs.append(None); cur = len(names) - 1; i += 2; in_end = False; continue
        if t == 'End': in_end = True; i += 2; continue
        if t == '{': stack.append(cur); i += 1; continue
        if t == '}': stack.pop(); in_end = False; i += 1; continue
        if t == 'OFFSET':
            o = np.array([float(x) for x in toks[i + 1:i + 4]])
            if in_end: ends[names[stack[-1]]] = o
            else: offs[cur] = o
            i += 4; continue
        if t == 'CHANNELS': n = int(toks[i + 1]); chans[cur] = toks[i + 2:i + 2 + n]; i += 2 + n; continue
        i += 1
    lines = mot.strip().splitlines(); nf = int(lines[0].split()[1]); dt = float(lines[1].split()[-1])
    rows = lines[2:2 + nf]; sel = rows[first:last:step]
    if keep0: sel = [rows[0]] + sel
    data = np.array(' '.join(sel).split(), float).reshape(len(sel), -1)
    G, P, c = {}, {}, 0
    for j, n in enumerate(names):
        ch = chans[j]; d = data[:, c:c + len(ch)]; c += len(ch)
        rc = [k for k, x in enumerate(ch) if x.endswith('rotation')]
        L = Rot.from_euler(''.join(ch[k][0] for k in rc), d[:, rc], degrees=True).as_matrix()
        if parent[j] < 0: G[n] = L; P[n] = d[:, :3]
        else: pn = names[parent[j]]; G[n] = G[pn] @ L; P[n] = P[pn] + G[pn] @ offs[j]
    for n, o in ends.items(): P[n + '_end'] = P[n] + G[n] @ o
    return G, P, 1 / dt / step


MIXAMO = {'hips': 'Hips', 'spine': 'Spine', 'chest': 'Spine1', 'chest2': 'Spine1', 'neck': 'Neck', 'head': 'Head'}
XSENS = {'hips': 'Hips', 'spine': 'Chest', 'chest': 'Chest2', 'chest2': 'Chest4', 'neck': 'Neck', 'head': 'Head'}
for s, m in (('L', 'Left'), ('R', 'Right')):
    MIXAMO.update({'clav' + s: m + 'Shoulder', 'arm' + s: m + 'Arm', 'fore' + s: m + 'ForeArm', 'hand' + s: m + 'Hand', 'thigh' + s: m + 'UpLeg', 'shin' + s: m + 'Leg', 'foot' + s: m + 'Foot', 'toe' + s: m + 'ToeBase'})
    XSENS.update({'clav' + s: m + 'Collar', 'arm' + s: m + 'Shoulder', 'fore' + s: m + 'Elbow', 'hand' + s: m + 'Wrist', 'thigh' + s: m + 'Hip', 'shin' + s: m + 'Knee', 'foot' + s: m + 'Ankle', 'toe' + s: m + 'Toe'})
TORSO = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', 'clavL', 'clavR']


def body_frame(P):
    left = norm((P['thighL'] - P['thighR']).mean(0) * [1, 0, 1]); up = np.array([0, 1., 0])
    return np.stack([left, up, np.cross(left, up)], 1)


def foot_cal(C, G, P, s):
    f = norm((P['toe' + s] - P['foot' + s]).mean(0) * [1, 0, 1]); up = np.array([0, 1., 0]); fr = np.stack([np.cross(up, f), up, f], 1)
    C['foot' + s] = mean_rot(G['foot' + s]).T @ fr; C['toe' + s] = mean_rot(G['toe' + s]).T @ fr


def emit(G, P, C, fps, floor=None):
    W = {b: G[b] @ C[b] for b in BONES if b in C}
    leg = np.linalg.norm(P['shinL'][0] - P['thighL'][0]) + np.linalg.norm(P['footL'][0] - P['shinL'][0])
    if floor is None: floor = np.percentile(np.minimum(P['footL'][:, 1], P['footR'][:, 1]), 8)
    o = np.array([0, floor - 0.1 * leg, 0])
    Q = {b: (P[b] - o) / leg for b in BONES}
    return Clip(W, Q['hips'], Q, fps)


def cmu(path):
    G0, P0, fps = read_bvh(path, step=4, first=1, keep0=True)
    M = dict(MIXAMO, neck='Neck1')
    G = {b: G0[n] for b, n in M.items()}; P = {b: P0[n] for b, n in M.items()}
    S = {b: v[:1] for b, v in G.items()}; SP = {b: v[:1] for b, v in P.items()}
    G = {b: v[1:] for b, v in G.items()}; P = {b: v[1:] for b, v in P.items()}
    body = body_frame(SP)
    C = {b: S[b][0].T @ body for b in TORSO}
    for s in 'LR':
        foot_cal(C, S, SP, s); C['hand' + s] = S['hand' + s][0].T @ body
    c = emit(G, P, C, fps)
    for s in 'LR': c.W['hand' + s] = None; c.W['clav' + s] = mix(c.W['chest2'], c.W['clav' + s], .5)
    c.W['neck'] = mix(c.W['chest2'], c.W['head'], .5)
    return finish(c).smooth(1.0)


def finish(c):
    """Hands without trustworthy capture follow the forearm: palm faces the inside of the elbow fold."""
    for s, k in (('L', 1), ('R', -1)):
        for b in ('arm', 'fore', 'thigh', 'shin'): c.W.setdefault(b + s, c.W['hips'])
        if c.W.get('hand' + s) is None:
            a, e, h = c.P['arm' + s], c.P['fore' + s], c.P['hand' + s]
            d = norm(h - e); hinge = np.cross(norm(e - a), d)
            # thumb side (canonical +Z) points toward the inside of the fold, i.e. against the upper arm
            inside = -(e - a)
            F = frames(d, inside); C0 = frames(np.array([k, 0, 0.]), np.array([0, 0, 1.]))
            c.W['hand' + s] = F @ C0.T
    return c


class Accad:
    CAL = {'Male2': ['E8_Bounce', 'G8_RoundhouseLeft', 'G9_RoundhouseRight', 'E5_HookLeft', 'E6_HookRight', 'G2_FrontKick', 'B3_Walk', 'E7_UppercutLeft', 'E8_UppercutRight', 'C3_Run', 'A7_Crouch'],
           'Male1': ['B3_Walk', 'C03_Run', 'A7_Crouch', 'A5_PickUpBox', 'A3_SwingArms'],
           'Female1': ['B03_Walk1', 'C03_Run', 'A07_Crouch', 'A05_PickUpBox', 'A03_Swing', 'D3_ConversationGestures']}

    def __init__(self, folder, subject):
        self.files = {os.path.basename(f)[len(subject) + 1:-4]: f for f in glob.glob(f'{folder}/{subject}/**/*.bvh', recursive=True)}
        G, P, _ = self.raw(next(k for k in sorted(self.files) if k.endswith('_Stand')))
        body = body_frame(P); C = {b: mean_rot(G[b]).T @ body for b in TORSO}
        smp = [self.raw(n) for n in self.CAL[subject]]
        cat = lambda i, n: np.concatenate([x[i][n] for x in smp])
        for s, k in (('L', 1), ('R', -1)):
            foot_cal(C, G, P, s)
            Gh, Gf = cat(0, 'hand' + s), cat(0, 'fore' + s)
            a, e, h, tip = cat(1, 'arm' + s), cat(1, 'fore' + s), cat(1, 'hand' + s), cat(1, 'tip' + s)
            du, dl = norm(e - a), norm(h - e); mag = np.linalg.norm(np.cross(du, dl), axis=1); sel = mag > .6
            inside = norm(np.einsum('fji,fj->fi', Gf[sel], -du[sel]).mean(0))
            dl0 = norm(Gf[0].T @ dl[0]); dh0 = norm(Gh[0].T @ (tip[0] - h[0]))
            rel = mean_rot(np.swapaxes(Gf, 1, 2) @ Gh)
            C0 = frames(np.array([k, 0, 0.]), np.array([0, 0, 1.]))
            C['hand' + s] = frames(dh0, rel.T @ inside) @ C0.T
        self.C = C; self.floor = (P['footL'][:, 1].mean() + P['footR'][:, 1].mean()) / 2

    def raw(self, n):
        G0, P0, fps = read_bvh(self.files[n])
        P = {b: P0[m] for b, m in MIXAMO.items()}; P['tipL'] = P0['LeftHand_end']; P['tipR'] = P0['RightHand_end']
        return {b: G0[m] for b, m in MIXAMO.items()}, P, fps

    def clip(self, n):
        G, P, fps = self.raw(n)
        c = emit(G, P, self.C, fps, self.floor)
        c.W['spine'] = mix(c.W['hips'], c.W['chest2'], .5); c.W['chest'] = c.W['chest2']
        return finish(c)


class Style:
    def __init__(self, folder):
        self.dir = folder; self.cuts = {r['STYLE_NAME']: r for r in csv.DictReader(open(f'{folder}/Frame_Cuts.csv'))}
        G, P, _ = self.raw('Neutral_ID', 10); body = body_frame(P)
        self.C = {k: np.eye(3) for k in XSENS}
        for b in TORSO: self.C[b] = mean_rot(G[b]).T @ body
        for s in 'LR': foot_cal(self.C, G, P, s)
        leg = np.linalg.norm(P['shinL'][0] - P['thighL'][0]) + np.linalg.norm(P['footL'][0] - P['shinL'][0])
        self.floor = (P['footL'][:, 1].mean() + P['footR'][:, 1].mean()) / 2

    def raw(self, n, most=60):
        st, mv = n.split('_'); r = self.cuts[st]; a, b = int(r[mv + '_START']), int(r[mv + '_STOP'])
        G0, P0, fps = read_bvh(f'{self.dir}/{n}.bvh', step=2, first=a, last=min(b, a + most * 60))
        return {k: G0[m] for k, m in XSENS.items()}, {k: P0[m] for k, m in XSENS.items()}, fps

    def clip(self, n, most=60):
        G, P, fps = self.raw(n, most)
        return finish(emit(G, P, self.C, fps, self.floor))
