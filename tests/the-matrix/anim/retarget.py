"""Retargets every source clip onto the canonical rig (games/the-matrix/core/rig.js).

  python3 retarget.py            -> $MX_SRC/lib/<name>.bin + index.json

Each .bin holds float32 frames: hip position (3, reference metres) then a world-space
quaternion (x,y,z,w) per bone in TRACKS, then 2 finger-curl values (L, R; -1 = unknown).
"""
import glob, json, os, re, struct, sys
from multiprocessing import Pool
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d

SRC = os.environ.get('MX_SRC', '/tmp/mx/src')
OUT = os.path.join(SRC, 'lib')

TRACKS = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']
for s in 'LR':
    TRACKS += [b + s for b in ('shoulder', 'upperArm', 'foreArm', 'hand')]
for s in 'LR':
    TRACKS += [b + s for b in ('thigh', 'shin', 'foot', 'toe')]
BI = {b: i for i, b in enumerate(TRACKS)}
NB = len(TRACKS)

REST = {'hips': (0, .98, 0), 'spine': (0, 1.08, 0), 'chest': (0, 1.22, 0), 'upperChest': (0, 1.36, 0), 'neck': (0, 1.52, -.01), 'head': (0, 1.61, 0)}
for s, k in (('L', 1), ('R', -1)):
    REST.update({'shoulder' + s: (.03 * k, 1.46, .01), 'upperArm' + s: (.19 * k, 1.46, -.01), 'foreArm' + s: (.47 * k, 1.46, -.01),
                 'hand' + s: (.73 * k, 1.46, -.01), 'thigh' + s: (.095 * k, .94, 0), 'shin' + s: (.1 * k, .51, .01),
                 'foot' + s: (.1 * k, .09, -.02), 'toe' + s: (.1 * k, .02, .11)})
REST = {k: np.array(v, float) for k, v in REST.items()}
LEG = np.linalg.norm(REST['shinL'] - REST['thighL']) + np.linalg.norm(REST['footL'] - REST['shinL'])
MID = np.array([0, .94, 0])


def norm(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def frame(d, r):
    x = norm(d); r = np.asarray(r, float)
    y = norm(r - x * (r * x).sum(-1, keepdims=True)); z = np.cross(x, y)
    return np.stack([x, y, z], -1)


def T(m): return np.swapaxes(m, -1, -2)


def mean_rot(M):
    M = np.asarray(M).reshape(-1, 3, 3)
    return Rot.from_matrix(M).mean().as_matrix()


def slerp(A, B, t):
    a = Rot.from_matrix(A).as_quat(); b = Rot.from_matrix(B).as_quat()
    b[(a * b).sum(-1) < 0] *= -1
    return Rot.from_quat(norm(a * (1 - t) + b * t)).as_matrix()


def cdir(a, b): return norm(REST[b] - REST[a])


def hinge_c(kind, s):
    """Canonical hinge axis (cross of upper and lower directions when bent)."""
    if kind == 'arm':
        return np.cross(cdir('upperArm' + s, 'foreArm' + s), [0, 0, 1.])
    return np.cross(cdir('thigh' + s, 'shin' + s), [0, 0, -1.])


LIMBS = {'arm': ('upperArm', 'foreArm', 'hand'), 'leg': ('thigh', 'shin', 'foot')}


def limb_cal(C, G, P, kind, s, fallback=None):
    """Calibrate a two-bone limb from samples. G, P: dict bone -> arrays."""
    u, l, e = (b + s for b in LIMBS[kind])
    du, dl = norm(P[l] - P[u]), norm(P[e] - P[l])
    h = np.cross(du, dl); mag = np.linalg.norm(h, axis=1)
    sel = mag > 0.45
    if sel.sum() < 5:
        sel = mag > 0.2
    lu = norm(np.einsum('fji,fj->fi', G[u], du).mean(0)); ll = norm(np.einsum('fji,fj->fi', G[l], dl).mean(0))
    if sel.sum() >= 3:
        hu = norm(np.einsum('fji,fj->fi', G[u][sel], h[sel]).mean(0))
        hl = norm(np.einsum('fji,fj->fi', G[l][sel], h[sel]).mean(0))
    else:
        hw = fallback
        hu = G[u][0].T @ hw; hl = G[l][0].T @ hw
    ch = hinge_c(kind, s)
    C[u] = frame(lu, hu) @ frame(cdir(u, l), ch).T
    C[l] = frame(ll, hl) @ frame(cdir(l, e), ch).T


def hand_cal(C, G, P, s, along, across):
    """along, across: world directions per frame (wrist->knuckles, pinky->index)."""
    g = 1 if s == 'L' else -1
    a = norm(np.einsum('fji,fj->fi', G['hand' + s], norm(along)).mean(0))
    c = norm(np.einsum('fji,fj->fi', G['hand' + s], norm(across)).mean(0))
    C['hand' + s] = frame(a, c) @ frame([g, 0, 0.], [0, 0, 1.]).T


def hand_follow(C, G, s, along):
    g = 1 if s == 'L' else -1
    rel = mean_rot(T(G['foreArm' + s]) @ G['hand' + s])
    Ch = rel.T @ C['foreArm' + s]
    a = norm(np.einsum('fji,fj->fi', G['hand' + s], norm(along)).mean(0))
    C['hand' + s] = frame(a, Ch @ [0, 1., 0]) @ frame([g, 0, 0.], [0, 1., 0]).T


def body_frame(P):
    left = norm(((P['thighL'] - P['thighR']).mean(0)) * [1, 0, 1]); up = np.array([0, 1., 0])
    return np.stack([left, up, np.cross(left, up)], 1)


def emit(name, W, P, k, fps, floor=0.0, curl=None, src=''):
    """W: dict bone -> (F,3,3). P: source positions. Writes the intermediate clip."""
    mid = (P['thighL'] + P['thighR']) / 2
    m = mid * k; m[:, 1] = (mid[:, 1] - floor) * k + REST['footL'][1]
    root = m + np.einsum('fij,j->fi', W['hips'], REST['hips'] - MID)
    n = len(root)
    q = np.stack([Rot.from_matrix(W[b]).as_quat() for b in TRACKS], 1)
    for f in range(1, n):
        fl = (q[f] * q[f - 1]).sum(1) < 0; q[f][fl] *= -1
    c = np.full((n, 2), -1.) if curl is None else curl
    arr = np.concatenate([root, q.reshape(n, -1), c], 1).astype('<f4')
    os.makedirs(OUT, exist_ok=True)
    arr.tofile(os.path.join(OUT, name + '.bin'))
    return name, dict(n=n, fps=round(float(fps), 3), src=src)


def leg_len(P):
    return np.mean([np.linalg.norm(P['shin' + s] - P['thigh' + s], axis=-1).mean() + np.linalg.norm(P['foot' + s] - P['shin' + s], axis=-1).mean() for s in 'LR'])


# ------------------------------------------------------------------ BVH
def read_bvh(path, step=1, first=0, limit=None):
    txt = open(path).read(); head, mot = txt.split('MOTION')
    names, parent, offs, chans, stack, ends = [], [], [], [], [], {}
    toks = re.findall(r'\S+', head); i = 0; cur = -1; in_end = False
    while i < len(toks):
        t = toks[i]
        if t in ('ROOT', 'JOINT'):
            names.append(toks[i + 1]); parent.append(stack[-1] if stack else -1); chans.append([]); offs.append(None); cur = len(names) - 1; i += 2; in_end = False; continue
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
    nf = int(lines[0].split()[1]); dt = float(lines[1].split()[-1])
    rows = lines[2:2 + nf]
    if dt < 0.02 and step == 1: step = int(round(1 / 30 / dt))
    rows = ([rows[0]] if first else []) + rows[first::step][:limit]
    data = np.array(' '.join(rows).split(), float).reshape(len(rows), -1)
    G, P = {}, {}; c = 0
    for j, n in enumerate(names):
        ch = chans[j]; d = data[:, c:c + len(ch)]; c += len(ch)
        rc = [k for k, x in enumerate(ch) if x.endswith('rotation')]
        L = Rot.from_euler(''.join(ch[k][0] for k in rc), d[:, rc], degrees=True).as_matrix()
        if parent[j] < 0:
            G[n] = L; P[n] = d[:, :3]
        else:
            pn = names[parent[j]]; G[n] = G[pn] @ L; P[n] = P[pn] + np.einsum('fij,j->fi', G[pn], offs[j])
    for n, o in ends.items(): P[n + '_end'] = P[n] + np.einsum('fij,j->fi', G[n], o)
    return G, P, 1 / dt / step


def mb_map(spine):
    m = dict(zip(('hips', 'spine', 'chest', 'upperChest', 'neck', 'head'), spine))
    for s, w in (('L', 'Left'), ('R', 'Right')):
        for a, b in zip(('shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe'),
                        ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')):
            m[a + s] = w + b
    return m


ACC = mb_map(('Hips', 'ToSpine', 'Spine', 'Spine1', 'Neck', 'Head'))
CMU = mb_map(('Hips', 'LowerBack', 'Spine', 'Spine1', 'Neck1', 'Head'))
TORSO = ('hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'shoulderL', 'shoulderR', 'footL', 'footR', 'toeL', 'toeR')


def remap(G, P, M):
    return {b: G[M[b]] for b in TRACKS}, {b: P[M[b]] for b in TRACKS}


def foot_cal(C, G, P, s, body):
    """Feet: keep the reference pitch and roll but point the toe straight ahead."""
    f = 'foot' + s
    d = (P['toe' + s] - P[f]).mean(0) * [1, 0, 1]; d = norm(d)
    up = np.array([0, 1., 0]); fr = np.stack([np.cross(up, d), up, d], 1)
    C[f] = mean_rot(G[f]).T @ fr
    C['toe' + s] = mean_rot(G['toe' + s]).T @ fr


def accad(subject):
    files = {os.path.basename(f)[len(subject) + 1:-4]: f for f in glob.glob(f'{SRC}/accad/{subject}/**/*.bvh', recursive=True)}
    stand = next(k for k in sorted(files) if k.endswith('_Stand'))
    cal = {'Male2': ['E8_Bounce', 'G8_RoundhouseLeft', 'G9_RoundhouseRight', 'E5_HookLeft', 'E6_HookRight', 'G2_FrontKick', 'B3_Walk', 'E7_UppercutLeft', 'E8_UppercutRight', 'C3_Run', 'A7_Crouch'],
           'Male1': ['B3_Walk', 'C03_Run', 'A7_Crouch', 'A5_PickUpBox', 'A3_SwingArms', 'C07_RunBack'],
           'Female1': ['B03_Walk1', 'C03_Run', 'A07_Crouch', 'A05_PickUpBox', 'A03_Swing', 'D3_ConversationGestures']}[subject]
    G0, P0, _ = read_bvh(files[stand]); S, SP = remap(G0, P0, ACC)
    smp = [read_bvh(files[c]) for c in cal]
    cat = lambda i, n: np.concatenate([x[i][n] for x in smp])
    G = {b: cat(0, ACC[b]) for b in TRACKS}; P = {b: cat(1, ACC[b]) for b in TRACKS}
    body = body_frame(SP)
    C = {b: mean_rot(S[b]).T @ body for b in TORSO}
    for s, w in (('L', 'Left'), ('R', 'Right')):
        foot_cal(C, S, SP, s, body)
        limb_cal(C, G, P, 'arm', s); limb_cal(C, G, P, 'leg', s)
        hand_follow(C, G, s, cat(1, w + 'Hand_end') - P['hand' + s])
    k = LEG / leg_len(SP); floor = (SP['footL'][:, 1].mean() + SP['footR'][:, 1].mean()) / 2
    out = []
    for n, f in sorted(files.items()):
        g, p, fps = read_bvh(f)
        if 'ToSpine' not in g: continue  # three takes use another skeleton
        g, p = remap(g, p, ACC)
        W = {b: g[b] @ C[b] for b in TRACKS}
        W['spine'] = slerp(W['hips'], W['chest'], 0.5)
        out.append(emit(f'a{subject[0].lower()}{subject[-1]}_{n}', W, p, k, fps, floor, src='accad'))
    return out


def cmu(path):
    n = os.path.basename(path)[:-4]
    G0, P0, fps = read_bvh(path, step=4, first=1, limit=1500)
    G, P = remap(G0, P0, CMU)
    S = {b: v[:1] for b, v in G.items()}; SP = {b: v[:1] for b, v in P.items()}
    G = {b: v[1:] for b, v in G.items()}; P = {b: v[1:] for b, v in P.items()}
    body = np.eye(3)
    C = {b: S[b][0].T @ body for b in TORSO}
    for s, w in (('L', 'Left'), ('R', 'Right')):
        foot_cal(C, S, SP, s, body)
        for kind in ('arm', 'leg'):
            u, l, e = (b + s for b in LIMBS[kind])
            # hinge from the T-pose, expressed in each bone's frame
            ch = hinge_c(kind, s)
            C[u] = frame(S[u][0].T @ norm(SP[l][0] - SP[u][0]), S[u][0].T @ ch) @ frame(cdir(u, l), ch).T
            C[l] = frame(S[l][0].T @ norm(SP[e][0] - SP[l][0]), S[l][0].T @ ch) @ frame(cdir(l, e), ch).T
        g = 1 if s == 'L' else -1
        C['hand' + s] = S['hand' + s][0].T
    k = LEG / leg_len(SP)
    lows = np.minimum(P['footL'][:, 1], P['footR'][:, 1])
    floor = np.percentile(lows, 10)
    W = {b: G[b] @ C[b] for b in TRACKS}
    W['spine'] = slerp(W['hips'], W['chest'], 0.5)
    W['neck'] = slerp(W['upperChest'], W['head'], 0.5)
    for s in 'LR':
        W['hand' + s] = W['foreArm' + s].copy()
        W['shoulder' + s] = slerp(W['upperChest'], W['shoulder' + s], 0.6)
        W['toe' + s] = W['foot' + s].copy()
    # light smoothing of capture noise
    for b in TRACKS:
        q = Rot.from_matrix(W[b]).as_quat()
        for f in range(1, len(q)):
            if q[f] @ q[f - 1] < 0: q[f] *= -1
        W[b] = Rot.from_quat(norm(gaussian_filter1d(q, 0.8, axis=0, mode='nearest'))).as_matrix()
    return [emit('c' + n, W, P, k, fps, floor, src='cmu')]


# ------------------------------------------------------------------ Rocketbox
RB = {'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'upperChest': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
for s in 'LR':
    for a, b in zip(('shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe'), ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0')):
        RB[a + s] = f'{s} {b}'


def curl_of(a, b, c, d):
    """0 straight .. 1 fist from four points along a finger."""
    u, v, w = norm(b - a), norm(c - b), norm(d - c)
    ang = np.arccos(np.clip((u * v).sum(-1), -1, 1)) + np.arccos(np.clip((v * w).sum(-1), -1, 1))
    return np.clip((ang - 0.15) / 2.4, 0, 1)


_rbcal = {}


def rb_cal(sex):
    if sex in _rbcal: return _rbcal[sex]
    ref = np.load(f'{SRC}/rbd/{"Male_Adult_20" if sex == "m" else "Female_Adult_07"}.npz')
    bn = [str(x) for x in ref['bones']]
    R0 = ref['R'].astype(float); P0 = ref['P'].astype(float)
    S = {b: R0[bn.index(RB[b])][None] for b in TRACKS}; SP = {b: P0[bn.index(RB[b])][None] for b in TRACKS}
    C = {b: S[b][0].T.copy() for b in TRACKS}
    smp = [np.load(f'{SRC}/rbd/{x}.npz') for x in (f'{sex}_run_neutral', f'{sex}_walk_neutral', f'{sex}_gestic_talk_neutral_01', f'{sex}_sit_chair_idle_neutral_01')]
    G = {b: np.concatenate([x['R'][::3, bn.index(RB[b])] for x in smp]).astype(float) for b in TRACKS}
    P = {b: np.concatenate([x['P'][::3, bn.index(RB[b])] for x in smp]).astype(float) for b in TRACKS}
    for s in 'LR':
        foot_cal(C, S, SP, s, np.eye(3))
        limb_cal(C, G, P, 'arm', s); limb_cal(C, G, P, 'leg', s)
        j = lambda f: P0[bn.index(f'{s} Finger{f}')][None]
        hand_cal(C, S, SP, s, j(2) - SP['hand' + s], j(1) - j(4))
    k = LEG / leg_len(SP)
    _rbcal[sex] = (C, k, SP['footL'][0, 1], bn)
    return _rbcal[sex]


def rocketbox(path):
    n = os.path.basename(path)[:-4]
    C, k, floor, bn = rb_cal(n[0])
    d = np.load(path); R = d['R'].astype(float); PP = d['P'].astype(float)
    P = {b: PP[:, bn.index(RB[b])] for b in TRACKS}
    W = {b: R[:, bn.index(RB[b])] @ C[b] for b in TRACKS}
    curl = np.stack([curl_of(P['hand' + s], *(PP[:, bn.index(f'{s} Finger2{i}')] for i in ('', '1', '2'))) for s in 'LR'], 1)
    return [emit('r' + n, W, P, k, float(d['fps']), floor, curl, 'rocketbox')]


# ------------------------------------------------------------------ glTF
UAL2 = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'upperChest': 'spine_03', 'neck': 'neck_01', 'head': 'Head'}
UAL1 = {'hips': 'DEF-hips', 'spine': 'DEF-spine.001', 'chest': 'DEF-spine.002', 'upperChest': 'DEF-spine.003', 'neck': 'DEF-neck', 'head': 'DEF-head'}
F1, F2 = {}, {}
for s in 'LR':
    m = s.lower()
    keys = ('shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe')
    for a, b, c in zip(keys, ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball'), ('shoulder', 'upper_arm', 'forearm', 'hand', 'thigh', 'shin', 'foot', 'toe')):
        UAL2[a + s] = f'{b}_{m}'; UAL1[a + s] = f'DEF-{c}.{s}'
    F2[s] = [f'middle_0{i}_{m}' for i in (1, 2, 3)] + [f'index_01_{m}', f'pinky_01_{m}']
    F1[s] = [f'DEF-f_middle.0{i}.{s}' for i in (1, 2, 3)] + [f'DEF-f_index.01.{s}', f'DEF-f_pinky.01.{s}']


class Gltf:
    def __init__(self, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n]); self.bin = b[28 + n:]
        self.nodes = self.j['nodes']; self.idx = {nd.get('name'): i for i, nd in enumerate(self.nodes)}
        self.par = {c: i for i, nd in enumerate(self.nodes) for c in nd.get('children', [])}
        self.anims = {a['name']: a for a in self.j['animations']}

    def acc(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]
        k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(self.bin, '<f4', a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k).astype(float)

    def dur(self, name): return max(self.acc(s['input'])[-1, 0] for s in self.anims[name]['samplers'])

    def fk(self, name, ts, want):
        a = self.anims[name]; tr = {}
        for ch in a['channels']:
            path = ch['target']['path']
            if path == 'scale': continue
            s = a['samplers'][ch['sampler']]; t = self.acc(s['input'])[:, 0]; v = self.acc(s['output'])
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
        for n in want: rec(self.idx[n])
        return {n: G[self.idx[n]] for n in want}, {n: P[self.idx[n]] for n in want}


def ual(which):
    g = Gltf(f'{SRC}/ual{which}.glb'); M, F = (UAL1, F1) if which == 1 else (UAL2, F2)
    want = list(M.values()) + F['L'] + F['R']
    G0, P0 = g.fk('A_TPose', np.array([0.]), want); S, SP = remap(G0, P0, M)
    body = body_frame(SP)
    C = {b: S[b][0].T @ body for b in TRACKS}
    names = [n for n in g.anims if n != 'A_TPose']
    data = {}
    for n in names:
        d = g.dur(n); ts = np.linspace(0, d, max(2, int(round(d * 30)) + 1))
        data[n] = (g.fk(n, ts, want), (len(ts) - 1) / d)
    G = {b: np.concatenate([v[0][0][M[b]] for v in data.values()]) for b in TRACKS}
    P = {b: np.concatenate([v[0][1][M[b]] for v in data.values()]) for b in TRACKS}
    for s in 'LR':
        foot_cal(C, S, SP, s, body)
        limb_cal(C, G, P, 'arm', s); limb_cal(C, G, P, 'leg', s)
        hand_cal(C, S, SP, s, P0[F[s][0]] - SP['hand' + s], P0[F[s][3]] - P0[F[s][4]])
    k = LEG / leg_len(SP); floor = SP['footL'][0, 1]
    out = []
    for n, ((g0, p0), fps) in data.items():
        gg, pp = remap(g0, p0, M)
        W = {b: gg[b] @ C[b] for b in TRACKS}
        curl = np.stack([curl_of(pp['hand' + s], *(p0[f] for f in F[s][:3])) for s in 'LR'], 1)
        out.append(emit(f'u{which}_{n}', W, pp, k, fps, floor, curl, 'ual'))
    return out


def run(job):
    kind, arg = job
    try:
        return {'a': accad, 'c': cmu, 'r': rocketbox, 'u': ual}[kind](arg)
    except Exception as e:
        print('FAILED', job, repr(e), flush=True); return []


if __name__ == '__main__':
    jobs = [('a', s) for s in ('Male1', 'Male2', 'Female1') if os.path.isdir(f'{SRC}/accad/{s}')] + [('u', 1), ('u', 2)]
    jobs += [('c', f) for f in sorted(glob.glob(f'{SRC}/cmu/*.bvh'))]
    jobs += [('r', f) for f in sorted(glob.glob(f'{SRC}/rbd/[mf]_*.npz'))]
    if len(sys.argv) > 1: jobs = [j for j in jobs if j[0] in sys.argv[1]]
    idx_path = os.path.join(OUT, 'index.json')
    idx = json.load(open(idx_path)) if os.path.exists(idx_path) else {}
    with Pool(4) as p:
        for res in p.imap_unordered(run, jobs):
            idx.update(dict(res))
    json.dump(idx, open(idx_path, 'w'), indent=0)
    print(len(idx), 'clips')
