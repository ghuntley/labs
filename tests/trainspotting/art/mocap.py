"""Sources of captured motion: Rocketbox (MIT) and Quaternius UAL 1+2 (CC0), retargeted onto the shared skeleton."""
import json, struct, os, pickle, functools
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from rig import TRACKS, RB, tpose
import motion as MO

SRC = os.environ.get('TS_SRC', '/tmp/ts/src')


def ref(name):
    d = np.load(f'{SRC}/npz/{name}.npz')
    G = {str(b)[6:]: m for b, m in zip(d['bones'], d['rest'])}
    R, J, T = tpose({k: m[:3, 3] for k, m in G.items()})
    return {b: G[RB[b]][:3, :3].T @ R[b].T for b in TRACKS}, T


REF = {'m': ref('Male_Adult_05'), 'f': ref('Female_Adult_12')}


class Ual:
    def __init__(self, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n]); self.bin = b[28 + n:]
        self.nodes = self.j['nodes']; self.idx = {nd['name']: i for i, nd in enumerate(self.nodes)}
        self.par = {c: i for i, nd in enumerate(self.nodes) for c in nd.get('children', [])}
        self.anims = {a['name']: a for a in self.j['animations']}
        if 'pelvis' in self.idx:
            M = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'upperChest': 'spine_03', 'neck': 'neck_01', 'head': 'Head'}
            for s in 'LR':
                m = s.lower()
                M.update({'shoulder' + s: f'clavicle_{m}', 'upperArm' + s: f'upperarm_{m}', 'foreArm' + s: f'lowerarm_{m}', 'hand' + s: f'hand_{m}',
                          'thumb' + s: f'thumb_01_{m}', 'fingers' + s: f'middle_01_{m}', 'fingers2' + s: f'middle_02_{m}',
                          'thigh' + s: f'thigh_{m}', 'shin' + s: f'calf_{m}', 'foot' + s: f'foot_{m}', 'toe' + s: f'ball_{m}'})
        else:
            M = {'hips': 'DEF-hips', 'spine': 'DEF-spine.001', 'chest': 'DEF-spine.002', 'upperChest': 'DEF-spine.003', 'neck': 'DEF-neck', 'head': 'DEF-head'}
            for s in 'LR':
                M.update({'shoulder' + s: f'DEF-shoulder.{s}', 'upperArm' + s: f'DEF-upper_arm.{s}', 'foreArm' + s: f'DEF-forearm.{s}', 'hand' + s: f'DEF-hand.{s}',
                          'thumb' + s: f'DEF-thumb.01.{s}', 'fingers' + s: f'DEF-f_middle.01.{s}', 'fingers2' + s: f'DEF-f_middle.02.{s}',
                          'thigh' + s: f'DEF-thigh.{s}', 'shin' + s: f'DEF-shin.{s}', 'foot' + s: f'DEF-foot.{s}', 'toe' + s: f'DEF-toe.{s}'})
        self.M = M
        G, P = self.fk('A_TPose', np.array([0.0]))
        self.G0 = {k: v[0] for k, v in G.items()}; self.h = P['hips'][0, 1]

    def acc(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]
        k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(self.bin, '<f4', a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k).astype(float)

    def dur(self, name): return max(self.acc(s['input'])[-1, 0] for s in self.anims[name]['samplers'])

    def fk(self, name, ts):
        a = self.anims[name]; tr = {}
        for ch in a['channels']:
            s = a['samplers'][ch['sampler']]; path = ch['target']['path']
            if path == 'scale': continue
            t = self.acc(s['input'])[:, 0]; v = self.acc(s['output'])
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
        return {b: G[self.idx[n]] for b, n in self.M.items()}, {b: P[self.idx[n]] for b, n in self.M.items()}

    def clip(self, name, fps=30):
        d = self.dur(name); ts = np.linspace(0, d, max(2, int(round(d * fps)) + 1))
        G, P = self.fk(name, ts)
        return {b: G[b] @ self.G0[b].T for b in TRACKS}, P['hips'] / self.h

def ortho(W):
    u, _, vt = np.linalg.svd(W); return u @ vt


@functools.lru_cache(None)
def _ual(i): return Ual(f'{SRC}/ual{i}.glb')


@functools.lru_cache(None)
def raw(name):
    """A source clip at 30 fps with root motion intact, scaled to the skeleton in use."""
    cache = f'{SRC}/mocap/{name}.pkl'
    if os.path.exists(cache): W, r = pickle.load(open(cache, 'rb'))
    else:
        if name[:2] in ('m_', 'f_'):
            d = np.load(f'{SRC}/npz/anim_{name}.npz'); C, T = REF[name[0]]
            ix = {str(b)[6:]: i for i, b in enumerate(d['bones'])}; G = d['G'].astype(float)
            W = {b: ortho(G[:, ix[RB[b]], :3, :3] @ C[b]) for b in TRACKS}; r = G[:, 0, :3, 3] / T['hips'][1]
        else:
            U = _ual(1) if name in _ual(1).anims else _ual(2); W, r = U.clip(name, 30); W = {b: ortho(w) for b, w in W.items()}
        os.makedirs(f'{SRC}/mocap', exist_ok=True); pickle.dump((W, r), open(cache, 'wb'))
    return W, r


def cap(name, t0=0, t1=None):
    W, r = raw(name); c = MO.Clip({b: w.copy() for b, w in W.items()}, r * MO.SK.hip)
    return c.cut(t0, t1) if t0 or t1 is not None else c


def loop(name, t0=0, dur=None, fps=12, k=.8):
    """A seamless stretch of a source clip."""
    if dur is None:
        c = cap(name, t0).centred(); c.loop = False; c = c.resample(max(2, round(c.dur * fps)), True); c.fps = fps; return c
    c = cap(name, t0, t0 + dur).centred(); c = c.resample(max(4, round(c.dur * fps))); c.fps = fps; return c.looped(k)


def once(name, t0=0, t1=None, fps=24, keep=1.):
    c = cap(name, t0, t1); c.root = c.root * [keep, 1, keep]; c = c.centred(True); return c.rate(fps)


def gait(name, fps=30):
    c = cap(name); d = c.root[-1] - c.root[0]; sp = np.hypot(d[0], d[2]) / c.dur / MO.SK.hip
    c = c.inplace(); n = len(c) - 1; c = c.resample(n, True); c.speed = sp; c.fps = 30
    return c


def phased(c):
    """Starts a gait cycle as the left foot reaches furthest forward, so that gaits blend cleanly."""
    z = c.track('footL')[:, 2] - c.track('footR')[:, 2]
    return c.shift(int(z.argmax()))


def steady(c, k=.3):
    """Damps wandering of the hips across the floor."""
    c = c.copy(); m = c.root.mean(0); c.root = m + (c.root - m) * [k, 1, k]; return c.centred()
