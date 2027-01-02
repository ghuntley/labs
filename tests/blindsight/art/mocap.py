"""Readers and retargeting for BVH (ACCAD) and glTF (Quaternius UAL) motion."""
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


# ------------------------------------------------------------------ BVH
def read_bvh(path):
    txt = open(path).read(); head, mot = txt.split('MOTION')
    names, parent, offs, chans, stack, ends = [], [], [], [], [], {}
    toks = re.findall(r'\S+', head); i = 0; cur = -1; in_end = False
    while i < len(toks):
        t = toks[i]
        if t in ('ROOT', 'JOINT'):
            names.append(toks[i + 1]); parent.append(stack[-1] if stack else -1); chans.append([]); offs.append(None); cur = len(names) - 1; i += 2; in_end = False; continue
        if t == 'End': in_end = True; i += 2; continue
        if t == '{': stack.append(cur if not in_end else stack[-1]); i += 1; continue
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
    nf = int(lines[0].split()[1]); dt = float(lines[1].split()[-1])
    data = np.array(' '.join(lines[2:2 + nf]).split(), float).reshape(nf, -1)
    G, P = {}, {}; c = 0
    for j, n in enumerate(names):
        ch = chans[j]; d = data[:, c:c + len(ch)]; c += len(ch)
        rc = [k for k, x in enumerate(ch) if x.endswith('rotation')]
        order = ''.join(ch[k][0] for k in rc)
        L = Rot.from_euler(order, d[:, rc], degrees=True).as_matrix()
        if parent[j] < 0:
            G[n] = L; P[n] = d[:, :3]
        else:
            pn = names[parent[j]]; G[n] = G[pn] @ L; P[n] = P[pn] + np.einsum('fij,j->fi', G[pn], offs[j])
    for n, o in ends.items(): P[n + '_end'] = P[n] + np.einsum('fij,j->fi', G[n], o)
    return dict(G=G, P=P, off=dict(zip(names, offs)), ends=ends, fps=1 / dt)


ACC = {'hips': 'Hips', 'spine': 'Spine', 'chest': 'Spine1', 'upperChest': 'Spine1', 'neck': 'Neck', 'head': 'Head'}
for s, m in (('L', 'Left'), ('R', 'Right')):
    ACC.update({'shoulder' + s: m + 'Shoulder', 'upperArm' + s: m + 'Arm', 'foreArm' + s: m + 'ForeArm', 'hand' + s: m + 'Hand',
                'thigh' + s: m + 'UpLeg', 'shin' + s: m + 'Leg', 'foot' + s: m + 'Foot', 'toe' + s: m + 'ToeBase'})


def frames(d, r):
    x = norm(d); y = norm(r - x * (r * x).sum(-1, keepdims=True)); z = np.cross(x, y)
    return np.stack([x, y, z], -1)


class Accad:
    def __init__(self, folder):
        self.files = {os.path.basename(f)[6:-4]: f for f in glob.glob(folder + '/**/*.bvh', recursive=True)}
        self.cache = {}
        self.calibrate()

    def raw(self, name):
        if name not in self.cache:
            k = [f for f in self.files if f == name or f.endswith('_' + name)]
            self.cache[name] = read_bvh(self.files[sorted(k)[0]])
        return self.cache[name]

    def calibrate(self):
        """Find, per source bone, the fixed rotation C so that W = G @ C."""
        stand = self.raw('A1_Stand')
        sample = [self.raw(n) for n in ('E8_Bounce', 'G8_RoundhouseLeft', 'G9_RoundhouseRight', 'E5_HookLeft', 'E6_HookRight', 'G2_FrontKick', 'A1_Stand', 'B3_Walk', 'E7_UppercutLeft', 'E8_UppercutRight')]
        cat = lambda key, n: np.concatenate([s[key][n] for s in sample])
        off, ends = stand['off'], stand['ends']
        C = {}
        # Torso, head, feet, clavicles: the relaxed standing pose is the reference.
        G, P = stand['G'], stand['P']
        left = norm((P['LeftUpLeg'] - P['RightUpLeg']).mean(0) * [1, 0, 1]); up = np.array([0, 1., 0]); fwd = np.cross(left, up)
        body = np.stack([left, up, fwd], 1)  # columns: canonical axes in source world
        avg = lambda M: Rot.from_matrix(M).mean().as_matrix()
        for b in ('hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'shoulderL', 'shoulderR', 'footL', 'footR', 'toeL', 'toeR'):
            C[b] = avg(G[ACC[b]]).T @ body
        self.hip_h = P['Hips'][:, 1].mean()
        for s, m, sg in (('L', 'Left', 1), ('R', 'Right', -1)):
            for up_b, lo_b, end_b, cu, cl in ((m + 'Arm', m + 'ForeArm', m + 'Hand', 'upperArm', 'foreArm'), (m + 'UpLeg', m + 'Leg', m + 'Foot', 'thigh', 'shin')):
                Gu, Gl = cat('G', up_b), cat('G', lo_b)
                du, dl = norm(off[lo_b]), norm(off[end_b])
                wu = np.einsum('fij,j->fi', Gu, du); wl = np.einsum('fij,j->fi', Gl, dl)
                h = np.cross(wu, wl); mag = np.linalg.norm(h, axis=1); sel = mag > 0.5
                hu = norm((np.einsum('fji,fj->fi', Gu[sel], h[sel])).mean(0))
                hl = norm((np.einsum('fji,fj->fi', Gl[sel], h[sel])).mean(0))
                if cu == 'upperArm':
                    cd = np.array([sg, 0, 0.]); ch = np.cross(cd, [0, 0, 1.])   # elbow folds forward
                else:
                    cd = np.array([0, -1, 0.]); ch = np.cross(cd, [0, 0, -1.])  # knee folds backward
                Fc = frame(cd, ch)
                C[cu + s] = frame(du, hu) @ Fc.T
                C[cl + s] = frame(dl, hl) @ Fc.T
            # hand follows the forearm's twist, with its own long axis
            Gh, Gf = cat('G', m + 'Hand'), cat('G', m + 'ForeArm')
            rel = avg(np.swapaxes(Gf, 1, 2) @ Gh)          # hand in forearm space
            Ch = rel.T @ C['foreArm' + s]
            dh = norm(ends[m + 'Hand']); cd = np.array([sg, 0, 0.])
            C['hand' + s] = frame(dh, Ch @ np.array([0, 1., 0])) @ frame(cd, [0, 1., 0]).T
        self.C = C

    def clip(self, name):
        r = self.raw(name); G, P = r['G'], r['P']
        W = {b: G[ACC[b]] @ self.C[b] for b in TRACKS}
        # Spread Spine1 over two chest bones.
        a, b = Rot.from_matrix(W['spine']).as_quat(), Rot.from_matrix(W['upperChest']).as_quat()
        b[(a * b).sum(1) < 0] *= -1
        W['chest'] = Rot.from_quat(a * 0.5 + b * 0.5).as_matrix()
        k = 1 / self.hip_h
        root = P['Hips'] * k
        return Clip(W, root, {b: P[ACC[b]] * k for b in TRACKS}, r['fps'])


# ------------------------------------------------------------------ glTF
UAL = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'upperChest': 'spine_03', 'neck': 'neck_01', 'head': 'Head'}
for s, m in (('L', 'l'), ('R', 'r')):
    UAL.update({'shoulder' + s: f'clavicle_{m}', 'upperArm' + s: f'upperarm_{m}', 'foreArm' + s: f'lowerarm_{m}', 'hand' + s: f'hand_{m}',
                'thigh' + s: f'thigh_{m}', 'shin' + s: f'calf_{m}', 'foot' + s: f'foot_{m}', 'toe' + s: f'ball_{m}'})


class Ual:
    def __init__(self, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n]); self.bin = b[28 + n:]
        self.nodes = self.j['nodes']; self.idx = {nd['name']: i for i, nd in enumerate(self.nodes)}
        self.par = {c: i for i, nd in enumerate(self.nodes) for c in nd.get('children', [])}
        self.anims = {a['name']: a for a in self.j['animations']}
        G, P = self.fk('A_TPose', np.array([0.0]))
        self.G0 = {k: v[0] for k, v in G.items()}; self.hip_h = P['pelvis'][0, 1]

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
        for n in UAL.values(): rec(self.idx[n])
        return {n: G[self.idx[n]] for n in UAL.values()}, {n: P[self.idx[n]] for n in UAL.values()}

    def clip(self, name, fps=30):
        d = self.dur(name); ts = np.linspace(0, d, max(2, int(round(d * fps)) + 1))
        G, P = self.fk(name, ts); k = 1 / self.hip_h
        return Clip({b: G[UAL[b]] @ self.G0[UAL[b]].T for b in TRACKS}, P['pelvis'] * k, {b: P[UAL[b]] * k for b in TRACKS}, fps)
