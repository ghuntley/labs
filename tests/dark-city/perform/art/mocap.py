"""Motion capture from Microsoft Rocketbox (MIT) and Quaternius UAL 1 and 2 (CC0), retargeted to the shared skeleton."""
import json, struct
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d
from skel import SRC, norm
from skel import TRACKS, PARENT, RB, align, swing
from skel import RB_REF
from skel import frame

F0 = frame('m')
HIP = float(F0.J['hips'][1])
OFF = {b: F0.J[b] - F0.J[PARENT[b]] for b in TRACKS[1:]}
TI = {b: i for i, b in enumerate(TRACKS)}
UPPER = ['spine', 'chest', 'upperChest', 'neck', 'head']
ARML = [b + 'L' for b in ('shoulder', 'upperArm', 'foreArm', 'hand')]; ARMR = [b + 'R' for b in ('shoulder', 'upperArm', 'foreArm', 'hand')]
ARMS = ARML + ARMR
LEGS = [b + s for s in 'LR' for b in ('thigh', 'shin', 'foot', 'toe')]


def swap(k): return k[:-1] + {'L': 'R', 'R': 'L'}[k[-1]] if k[-1] in 'LR' else k


def fk(W, root):
    """Joint positions for world rotations W {b: (..., 3, 3)}."""
    P = {'hips': np.asarray(root, float)}
    for b in TRACKS[1:]: P[b] = P[PARENT[b]] + W[PARENT[b]] @ OFF[b]
    return P


def slerp(A, B, t):
    """Between rotation matrices (..., 3, 3)."""
    A, B = np.broadcast_arrays(A, B); sh = A.shape
    qa = Rot.from_matrix(A.reshape(-1, 3, 3)).as_quat(); qb = Rot.from_matrix(B.reshape(-1, 3, 3)).as_quat()
    qb[(qa * qb).sum(1) < 0] *= -1; t = np.broadcast_to(t, sh[:-2]).reshape(-1, 1)
    return Rot.from_quat(qa * (1 - t) + qb * t).as_matrix().reshape(sh)


class Clip:
    """W: world rotations from the T-pose, (F, 3, 3) per bone. root: hip position in metres on the reference frame.
    grip: (F, 2) finger curl of left and right hands, or None."""
    def __init__(s, W, root, fps=30., loop=False, speed=0., grip=None, **meta):
        s.W, s.root, s.fps, s.loop, s.speed, s.grip, s.meta = W, np.asarray(root, float), fps, loop, speed, grip, meta
    def __len__(s): return len(s.root)
    @property
    def dur(s): return (len(s) if s.loop else len(s) - 1) / s.fps
    def copy(s, **kw):
        c = Clip({k: v.copy() for k, v in s.W.items()}, s.root.copy(), s.fps, s.loop, s.speed, None if s.grip is None else s.grip.copy(), **s.meta)
        c.__dict__.update(kw); return c
    def take(s, i): return s.copy(W={k: v[i] for k, v in s.W.items()}, root=s.root[i], grip=None if s.grip is None else s.grip[i])
    def cut(s, t0=0., t1=None):
        a = int(round(t0 * s.fps)); b = len(s) if t1 is None else min(len(s), int(round(t1 * s.fps)) + 1); return s.take(slice(a, b))
    def at(s, ts):
        """Sampled at times ts (seconds)."""
        f = np.asarray(ts) * s.fps
        if s.loop: f = f % len(s); i = np.floor(f).astype(int) % len(s); j = (i + 1) % len(s)
        else: f = np.clip(f, 0, len(s) - 1); i = np.minimum(f.astype(int), len(s) - 1); j = np.minimum(i + 1, len(s) - 1)
        u = f - np.floor(f); L = lambda x: x[i] * (1 - u[:, None]) + x[j] * u[:, None]
        return s.copy(W={k: slerp(v[i], v[j], u) for k, v in s.W.items()}, root=L(s.root), grip=None if s.grip is None else L(s.grip))
    def rate(s, fps, speed=1.):
        d = s.dur / speed; n = max(2, int(round(d * fps)))
        ts = np.arange(n) / n * s.dur if s.loop else np.linspace(0, s.dur, n + 1)
        c = s.at(ts); c.fps = n / d; return c
    def looped(s, k=.8):
        n = min(int(k * s.fps), len(s) // 3); m = len(s) - n; t = np.arange(n) / n; t = t * t * (3 - 2 * t)
        c = s.take(slice(0, m)); c.loop = True
        for b in TRACKS: c.W[b] = c.W[b].copy(); c.W[b][:n] = slerp(s.W[b][m:], s.W[b][:n], t)
        c.root = c.root.copy(); c.root[:n] = s.root[m:] * (1 - t[:, None]) + s.root[:n] * t[:, None]
        if s.grip is not None: c.grip = c.grip.copy(); c.grip[:n] = s.grip[m:] * (1 - t[:, None]) + s.grip[:n] * t[:, None]
        return c
    def mirror(s):
        S = np.diag([-1., 1, 1])
        return s.copy(W={swap(k): S @ v @ S for k, v in s.W.items()}, root=s.root @ S, grip=None if s.grip is None else s.grip[:, ::-1])
    def yaw(s, a):
        R = Rot.from_euler('y', a).as_matrix(); return s.copy(W={k: R @ v for k, v in s.W.items()}, root=s.root @ R.T)
    def reverse(s): return s.take(slice(None, None, -1))
    def local(s): return {b: s.W[b] if PARENT[b] is None else np.swapaxes(s.W[PARENT[b]], -1, -2) @ s.W[b] for b in TRACKS}
    def P(s): return fk(s.W, s.root)
    def centred(s, first=False):
        c = s.copy(); o = s.root[0] if first else s.root.mean(0); c.root = s.root - o * [1, 0, 1]; return c


def from_local(L, root, **kw):
    W = {}
    for b in TRACKS: W[b] = L[b] if PARENT[b] is None else W[PARENT[b]] @ L[b]
    return Clip(W, root, **kw)


def concat(*cs):
    g = None if any(c.grip is None for c in cs) else np.concatenate([c.grip for c in cs])
    return Clip({b: np.concatenate([c.W[b] for c in cs]) for b in TRACKS}, np.concatenate([c.root for c in cs]), cs[0].fps, False, 0, g)


# ------------------------------------------------------------------ Rocketbox
def _rb_ref(name):
    d = np.load(f'{SRC}/npz/{name}.npz'); G = {str(b)[6:]: m for b, m in zip(d['bones'], d['rest'])}; P = {k: m[:3, 3] for k, m in G.items()}
    J = {b: P[RB[b]] for b in TRACKS}; R = {b: np.eye(3) for b in TRACKS}; fwd, up = np.array([0, 0, 1.]), np.array([0, 1, 0.])
    for s, sg in (('L', 1), ('R', -1)):
        out = np.array([sg, 0, 0.]); ua, fa, ha = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
        across = norm(P[f'{s} Finger1'] - P[f'{s} Finger4'])
        R['hand' + s] = align(P[f'{s} Finger2'] - ha, across, out, fwd); R['foreArm' + s] = align(ha - fa, across, out, fwd)
        R['upperArm' + s] = align(fa - ua, norm(np.cross(fa - ua, ha - fa)), out, -up * sg)
        R['thigh' + s] = swing(J['shin' + s] - J['thigh' + s], [0, -1, 0]); R['shin' + s] = swing(J['foot' + s] - J['shin' + s], [0, -1, 0])
    leg = np.linalg.norm(J['shinL'] - J['thighL']) + np.linalg.norm(J['footL'] - J['shinL'])
    return {b: G[RB[b]][:3, :3].T @ R[b].T for b in TRACKS}, leg, J['footL'][1], J['hips'][1] - J['thighL'][1]


LEG = np.linalg.norm(OFF['shinL']) + np.linalg.norm(OFF['footL'])
ANK = float(F0.J['footL'][1]); DROP = float(-OFF['thighL'][1])
_ref, _cache = {}, {}


def rb(name):
    if name in _cache: return _cache[name].copy()
    s = name[0]
    if s not in _ref: _ref[s] = _rb_ref(RB_REF[s])
    C, leg, ank, drop = _ref[s]
    d = np.load(f'{SRC}/npz/anim_{name}.npz'); ix = {str(b): i for i, b in enumerate(d['bones'])}; G = d['G'].astype(float)
    W = {b: G[:, ix[RB[b]], :3, :3] @ C[b] for b in TRACKS}
    k = LEG / leg; p = G[:, 0, :3, 3].copy()
    root = p * k; root[:, 1] = (p[:, 1] - drop - ank) * k + ANK + DROP
    # finger curl from the bend of the middle finger
    grip = np.zeros((len(G), 2))
    for i, sd in enumerate('LR'):
        h, a, b = (G[:, ix[f'{sd} {n}'], :3, 3] for n in ('Hand', 'Finger2', 'Finger21'))
        ang = np.arccos(np.clip((norm(a - h) * norm(b - a)).sum(1), -1, 1))
        r2 = np.einsum('fji,fjk->fik', G[:, ix[f'{sd} Finger2'], :3, :3], G[:, ix[f'{sd} Finger21'], :3, :3])
        ang2 = np.arccos(np.clip((np.trace(r2, axis1=1, axis2=2) - 1) / 2, -1, 1))
        grip[:, i] = np.clip((ang + ang2) / 2.6, 0, 1)
    c = Clip(W, root, float(d['fps']), grip=grip)
    if '_walk_' in name or '_run_' in name:
        dv = root[-1] - root[0]; c.speed = float(np.hypot(dv[0], dv[2]) / c.dur)
        c.root = root - np.linspace(0, 1, len(root))[:, None] * dv * [1, 0, 1]
        c = c.take(slice(0, len(c) - 1)); c.loop = True; c = c.centred()
    _cache[name] = c
    return c.copy()


# ------------------------------------------------------------------ Quaternius
class Ual:
    def __init__(s, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        s.j = json.loads(b[20:20 + n]); s.bin = b[28 + n:]
        s.nodes = s.j['nodes']; s.idx = {nd['name']: i for i, nd in enumerate(s.nodes)}
        s.par = {c: i for i, nd in enumerate(s.nodes) for c in nd.get('children', [])}
        s.anims = {a['name']: a for a in s.j['animations']}
        if 'pelvis' in s.idx:
            M = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'upperChest': 'spine_03', 'neck': 'neck_01', 'head': 'Head'}
            for sd in 'LR':
                m = sd.lower(); M.update({'shoulder' + sd: f'clavicle_{m}', 'upperArm' + sd: f'upperarm_{m}', 'foreArm' + sd: f'lowerarm_{m}', 'hand' + sd: f'hand_{m}',
                                          'thigh' + sd: f'thigh_{m}', 'shin' + sd: f'calf_{m}', 'foot' + sd: f'foot_{m}', 'toe' + sd: f'ball_{m}', 'f1' + sd: f'middle_01_{m}', 'f2' + sd: f'middle_02_{m}'})
        else:
            M = {'hips': 'DEF-hips', 'spine': 'DEF-spine.001', 'chest': 'DEF-spine.002', 'upperChest': 'DEF-spine.003', 'neck': 'DEF-neck', 'head': 'DEF-head'}
            for sd in 'LR':
                M.update({'shoulder' + sd: f'DEF-shoulder.{sd}', 'upperArm' + sd: f'DEF-upper_arm.{sd}', 'foreArm' + sd: f'DEF-forearm.{sd}', 'hand' + sd: f'DEF-hand.{sd}',
                          'thigh' + sd: f'DEF-thigh.{sd}', 'shin' + sd: f'DEF-shin.{sd}', 'foot' + sd: f'DEF-foot.{sd}', 'toe' + sd: f'DEF-toe.{sd}', 'f1' + sd: f'DEF-f_middle.01.{sd}', 'f2' + sd: f'DEF-f_middle.02.{sd}'})
        s.M = M
        G, P = s.fk('A_TPose', np.array([0.0])); s.G0 = {k: v[0] for k, v in G.items()}
        leg = np.linalg.norm(P['shinL'][0] - P['thighL'][0]) + np.linalg.norm(P['footL'][0] - P['shinL'][0])
        s.k = LEG / leg; s.ank = P['footL'][0, 1]; s.drop = P['hips'][0, 1] - P['thighL'][0, 1]

    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(s.bin, '<f4', a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k).astype(float)

    def dur(s, name): return max(s.acc(x['input'])[-1, 0] for x in s.anims[name]['samplers'])

    def fk(s, name, ts):
        a = s.anims[name]; tr = {}
        for ch in a['channels']:
            sm = a['samplers'][ch['sampler']]; path = ch['target']['path']
            if path == 'scale': continue
            t = s.acc(sm['input'])[:, 0]; v = s.acc(sm['output'])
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
            nd = s.nodes[i]
            q = tr.get((i, 'rotation'), np.repeat([nd.get('rotation', [0, 0, 0, 1])], len(ts), 0))
            t = tr.get((i, 'translation'), np.repeat([nd.get('translation', [0, 0, 0])], len(ts), 0))
            L = Rot.from_quat(q).as_matrix()
            if i in s.par: p = s.par[i]; rec(p); G[i] = G[p] @ L; P[i] = P[p] + np.einsum('fij,fj->fi', G[p], t)
            else: G[i] = L; P[i] = t
        for n in s.M.values(): rec(s.idx[n])
        return {b: G[s.idx[n]] for b, n in s.M.items()}, {b: P[s.idx[n]] for b, n in s.M.items()}

    def clip(s, name, loop=None, fps=30):
        loop = name.endswith('_Loop') if loop is None else loop
        d = s.dur(name); n = max(2, int(round(d * fps))); ts = np.linspace(0, d, n + 1)
        if loop: ts = ts[:-1]
        G, P = s.fk(name, ts); W = {b: G[b] @ s.G0[b].T for b in TRACKS}
        p = P['hips']; root = p * s.k; root[:, 1] = (p[:, 1] - s.drop - s.ank) * s.k + ANK + DROP
        grip = np.zeros((len(ts), 2))
        for i, sd in enumerate('LR'):
            tot = 0
            for a, b in (('hand', 'f1'), ('f1', 'f2')):
                A = G[a + sd] @ s.G0[a + sd].T; B = G[b + sd] @ s.G0[b + sd].T; r = np.swapaxes(A, 1, 2) @ B
                tot = tot + np.arccos(np.clip((np.trace(r, axis1=1, axis2=2) - 1) / 2, -1, 1))
            grip[:, i] = np.clip(tot / 2.8, 0, 1)
        return Clip(W, root, n / d, loop, grip=grip)


_U = []
def ual(name, **kw):
    if not _U: _U.extend([Ual(f'{SRC}/ual1.glb'), Ual(f'{SRC}/ual2.glb')])
    return next(u for u in _U if name in u.anims).clip(name, **kw)


# ------------------------------------------------------------------ Project Motion (CMU, ACCAD, 100STYLE, DeCIMo, Quaternius)
PM_REV = '7ea7075bc4dc0f09c19a70a4c7663109d0cd21cd'
PM_URL = f'https://huggingface.co/datasets/jakewv/project-motion/resolve/{PM_REV}/bvh/'
PM_DIR = {'cmu': 'cmu', 'accad': 'accad', 'style': '100style', 'push': 'push', 'anim': 'anim', 'work': 'work'}
PM_MAP = {'hips': 'Hips', 'spine': 'Spine', 'upperChest': 'Chest', 'neck': 'Neck', 'head': 'Head'}
for _s, _n in (('L', 'Left'), ('R', 'Right')):
    for _b, _r in (('shoulder', 'Shoulder'), ('upperArm', 'UpperArm'), ('foreArm', 'LowerArm'), ('hand', 'Hand'), ('thigh', 'UpperLeg'), ('shin', 'LowerLeg'), ('foot', 'Foot'), ('toe', 'Toes')):
        PM_MAP[_b + _s] = _n + _r


def pm_path(name):
    import os, urllib.request
    rel = f"{PM_DIR[name.split('-')[0]]}/{name}.bvh"; p = f'{SRC}/pm/bvh/{rel}'
    if not os.path.exists(p):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        d = urllib.request.urlopen(urllib.request.Request(PM_URL + rel, headers={'User-Agent': 'dark-city-asset-build/1.0'}), timeout=300).read()
        open(p + '.part', 'wb').write(d); os.replace(p + '.part', p)
    return p


def bvh(path, fps=30):
    """World rotations and positions of every joint of a BVH file, resampled near `fps`."""
    txt = open(path).read(); head, body = txt.split('MOTION', 1)
    J, stack, cur, nch = [], [], None, 0
    for line in head.splitlines():
        w = line.split()
        if not w: continue
        if w[0] in ('ROOT', 'JOINT'): J.append(dict(n=w[1], p=stack[-1] if stack else -1, ch=[])); cur = len(J) - 1
        elif w[0] == 'End': cur = None
        elif w[0] == '{': stack.append(cur)
        elif w[0] == '}': stack.pop()
        elif w[0] == 'OFFSET' and stack[-1] is not None: J[stack[-1]]['o'] = np.array(w[1:4], float)
        elif w[0] == 'CHANNELS': J[stack[-1]]['ch'] = w[2:]; J[stack[-1]]['c0'] = nch; nch += int(w[1])
    L = body.strip().splitlines(); dt = float(L[1].split()[-1])
    D = np.array(' '.join(L[2:]).split(), float).reshape(-1, nch)
    step = max(1, int(round(1 / (dt * fps)))); D = D[::step]
    G, P = [], []
    for j in J:
        ch, c0 = j['ch'], j['c0']; rot = [i for i, c in enumerate(ch) if c.endswith('rotation')]
        R = Rot.from_euler(''.join(ch[i][0] for i in rot), D[:, [c0 + i for i in rot]], degrees=True).as_matrix()
        pos = [i for i, c in enumerate(ch) if c.endswith('position')]
        t = D[:, [c0 + i for i in pos]] if pos else np.broadcast_to(j['o'], (len(D), 3))
        if j['p'] < 0: G.append(R); P.append(t)
        else: g, p = G[j['p']], P[j['p']]; G.append(g @ R); P.append(p + np.einsum('fij,fj->fi', g, t))
    return {j['n']: g for j, g in zip(J, G)}, {j['n']: p for j, p in zip(J, P)}, {j['n']: j['o'] for j in J}, 1 / (dt * step)


def pm(name, fps=30):
    """A Project Motion clip on the shared skeleton. Both rest in the T-pose, so world rotations carry over."""
    if name in _cache: return _cache[name].copy()
    G, P, O, f = bvh(pm_path(name), fps)
    W = {b: G[n] for b, n in PM_MAP.items()}
    # the source has one joint fewer in the back: share the bend
    W['chest'] = slerp(W['spine'], W['upperChest'], .5)
    leg = np.linalg.norm(O['LeftLowerLeg']) + np.linalg.norm(O['LeftFoot']); k = LEG / leg; ank = -O['LeftToes'][1]
    p = P['Hips']; root = p * k; root[:, 1] = (p[:, 1] - ank) * k + ANK + DROP
    c = Clip(W, root, f, grip=np.full((len(root), 2), .3))
    _cache[name] = c
    return c.copy()
