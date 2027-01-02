# Builds assets/anim/anim.bin: the shared clip library (games/hyperion/assets/anim.bin) plus more Rocketbox
# motion capture (clips.py) and clips retargeted from Quaternius' Universal Animation Library 1 and 2.
#   python3 tests/spaceballs/anim/anim.py list                                   clips to fetch
#   sh tests/spaceballs/anim/fetch.sh <cache dir>
#   blender -b --python tests/spaceballs/anim/mocap.py -- <cache dir>
#   python3 tests/spaceballs/anim/anim.py <cache dir>
import sys, os, zlib, struct, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clips import MORE

if sys.argv[1:] == ['list']: print('\n'.join(dict.fromkeys(s for s, _ in MORE.values()))); sys.exit()

import numpy as np
from scipy.spatial.transform import Rotation as Rot, Slerp
sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), d) for d in ('../cast', '../art')]
from rig import BONES, PAR, NB, B, tpose, src_name
from pack import GAME

cache = sys.argv[1]
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])
b = zlib.decompress(open(os.path.join(GAME, '../hyperion/assets/anim.bin'), 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
old = json.loads(b[8:8 + n]); d = b[8 + n:]
OQ = np.frombuffer(d[old['q'][0]:old['q'][0] + old['q'][1] * 2], '<i2').reshape(-1, NB, 4) / 32767.
OH = np.frombuffer(d[old['h'][0]:old['h'][0] + old['h'][1] * 2], '<i2').reshape(-1, 3) / 32767. * 4
Q, H, clips, count = [OQ], [OH], dict(old['clips']), len(OQ)


def add(name, q, hp, **meta):
    global count
    q = q.copy()
    for i in range(1, len(q)): q[i][(q[i] * q[i - 1]).sum(-1) < 0] *= -1
    clips[name] = {'o': count, 'n': len(q), **meta}; count += len(q)
    Q.append(np.round(q * 2048) / 2048); H.append(hp)


def local(W):
    L = W.copy()
    for j in range(1, NB): L[:, j] = np.einsum('fji,fjk->fik', W[:, PAR[j]], W[:, j])
    return Rot.from_matrix(L.reshape(-1, 3, 3)).as_quat().reshape(len(L), NB, 4)


def world(q):
    L = Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(len(q), NB, 3, 3); W = L.copy()
    for j in range(1, NB): W[:, j] = W[:, PAR[j]] @ L[:, j]
    return W


def base(k):
    c = old['clips'][k]; return OQ[c['o']:c['o'] + c['n']], OH[c['o']:c['o'] + c['n']]


def split(M):
    R = M[..., :3, :3] / np.linalg.norm(M[..., :3, :3], axis=-2, keepdims=True)
    return C @ R @ C.T, M[..., :3, 3] @ C.T


def loop(q, h, k=14):
    """Fold the tail into the head so the clip repeats cleanly."""
    k = min(k, len(q) // 4)
    n = len(q) - k; q2, h2 = q[:n].copy(), h[:n].copy()
    for i in range(k):
        w = i / k; w = w * w * (3 - 2 * w)
        for j in range(NB): q2[i, j] = Slerp([0, 1], Rot.from_quat([q[n + i, j], q[i, j]]))(w).as_quat()
        h2[i] = h[n + i] * (1 - w) + h[i] * w
    return np.concatenate([q2, q2[:1]]), np.concatenate([h2, h2[:1]])


def attend(W, h, most=.35):
    """Keep a speaker's attention on the listener and their feet near their mark."""
    h = h.copy(); h[:, [0, 2]] *= .4
    f = W[:, B['head']] @ np.array([0, 0, 1.]); y = np.arctan2(f[:, 0], f[:, 2])
    fix = most * np.tanh((y - np.median(y)) / most) - y
    W = W.copy()
    for j, k in ((4, .5), (5, 1.)): W[:, j] = Rot.from_euler('y', fix[:, None] * k).as_matrix() @ W[:, j]
    f = W[:, 5] @ np.array([0, 0, 1.]); p = np.arcsin(np.clip(f[:, 1], -1, 1))
    side = np.stack([f[:, 2], 0 * p, -f[:, 0]], 1); side /= np.linalg.norm(side, axis=1, keepdims=True)
    lift = (p - .2 * np.tanh((p - np.median(p) * .5) / .2))[:, None] * side
    for j, k in ((4, .5), (5, 1.)): W[:, j] = Rot.from_rotvec(lift * k).as_matrix() @ W[:, j]
    return W, h


def fk(W, h, J):
    P = np.zeros((len(W), NB, 3)); P[:, 0] = h * J[0, 1]
    for j in range(1, NB): P[:, j] = P[:, PAR[j]] + np.einsum('fij,j->fi', W[:, PAR[j]], J[j] - J[PAR[j]])
    return P


def gait(q, h, J, dur, v=None):
    """Start a gait cycle where the left foot is furthest forward, as the shared clips do, and measure its pace."""
    q, h = q[:-1], h[:-1]
    P = fk(world(q), h, J)
    z = P[:, B['ftL'], 2] - P[:, 0, 2]
    i = int(np.argmax(z)); q, h = np.roll(q, -i, 0), np.roll(h, -i, 0)
    if v is None:
        sp = []
        for s in 'LR':
            f = P[:, B['ft' + s]]; low = f[:, 1] < np.percentile(f[:, 1], 30)
            dz = (np.roll(f[:, 2], -1) - f[:, 2]) * len(f) / dur
            sp.append(-np.median(dz[low]) / J[0, 1])
        v = float(np.mean(sp))
    return np.concatenate([q, q[:1]]), np.concatenate([h, h[:1]]), round(float(v), 3)


# ------------------------------------------------------------------ Rocketbox
extra = ['Bip01 L Finger1', 'Bip01 L Finger4', 'Bip01 L Finger22', 'Bip01 R Finger1', 'Bip01 R Finger4', 'Bip01 R Finger22']
names = [src_name(x) for x in BONES] + extra
bind = {}
for g in 'mf':
    R, P = split(np.load(f'{cache}/mocap/bind_{g}.npz')['M'])
    T, TJ = tpose(P[:NB], lambda s: P[names.index(s)])
    bind[g] = (R[:NB], np.array(T), P[0], np.array(TJ))

for name, (src, o) in MORE.items():
    z = np.load(f'{cache}/mocap/{src}.npz'); fps = float(z['fps'])
    Rb, T, p0, TJ = bind[src[0]]
    R, P = split(z['M'].astype(float))
    W = R @ np.einsum('bji->bij', Rb) @ np.einsum('bji->bij', T)
    h = P[:, 0] / p0[1]
    if o.get('walk'):
        tr = h[-1] - h[0]; tr[1] = 0; dist = np.linalg.norm(tr); dur = (len(h) - 1) / fps
        t = np.linspace(0, 1, len(h))[:, None]
        h = h - h[0] * [1, 0, 1] - t * tr
        yaw = Rot.from_euler('y', -np.arctan2(tr[0], tr[2])).as_matrix(); W = yaw @ W; h = h @ yaw.T
        h[:, [0, 2]] -= h[:, [0, 2]].mean(0)
        # long captures hold several cycles: keep one
        F = fk(W, h, TJ); s = F[:, B['ftL'], 2] - F[:, B['ftR'], 2]
        up = np.nonzero((s[:-1] < 0) & (s[1:] >= 0))[0]
        if len(up) >= 3:
            a, e = up[0], up[1]; W, h = W[a:e + 1], h[a:e + 1]
            q, h = local(W), h.copy(); drift = (h[-1] - h[0]) * [1, 0, 1]; h -= np.linspace(0, 1, len(h))[:, None] * drift
            v = dist / dur; dur = (e - a) / fps
        else: q, v = local(W), dist / dur
        q, h, v = gait(q, h, TJ, dur, v)
        add(name, q, h, d=round(dur, 4), l=1, v=v)
        print(name, len(q), round(dur, 2), v); continue
    m = o.get('n', 120)
    W, h = W[:m], h[:m].copy()
    h[:, [0, 2]] -= h[:, [0, 2]].mean(0)
    f = (W[:, 0] @ np.array([0, 0, 1.])).mean(0)
    yaw = Rot.from_euler('y', -np.arctan2(f[0], f[2])).as_matrix()
    W = yaw @ W; h = h @ yaw.T
    if o.get('att'): W, h = attend(W, h)
    else: h[:, [0, 2]] *= .5
    q, h = loop(local(W), h)
    add(name, q, h, d=round((len(q) - 1) / fps, 4), l=1)
    print(name, len(q), h[0].round(2))

# ------------------------------------------------------------------ Quaternius
MAP = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'chest2': 'spine_03', 'neck': 'neck_01', 'head': 'Head'}
for s, m in (('L', 'l'), ('R', 'r')):
    MAP.update({'clav' + s: f'clavicle_{m}', 'ua' + s: f'upperarm_{m}', 'fa' + s: f'lowerarm_{m}', 'hand' + s: f'hand_{m}',
                'fing' + s: f'middle_01_{m}', 'fing2' + s: f'middle_02_{m}',
                'th' + s: f'thigh_{m}', 'sh' + s: f'calf_{m}', 'ft' + s: f'foot_{m}', 'toe' + s: f'ball_{m}'})


class Ual:
    def __init__(self, i):
        b = open(f'{cache}/ual/ual{i}.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n]); self.bin = b[28 + n:]
        self.nodes = self.j['nodes']; self.idx = {nd['name']: i for i, nd in enumerate(self.nodes)}
        self.par = {c: i for i, nd in enumerate(self.nodes) for c in nd.get('children', [])}
        self.anims = {a['name']: a for a in self.j['animations']}
        G, P = self.fk('A_TPose', np.array([0.0]))
        self.G0, self.P0 = G[0], P[0]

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
        for n in MAP.values(): rec(self.idx[n])
        return np.stack([G[self.idx[MAP[b]]] for b in BONES], 1), np.stack([P[self.idx[MAP[b]]] for b in BONES], 1)

    def clip(self, name, t0=0, t1=None, fps=30):
        d = self.dur(name); t1 = d if t1 is None else min(d, t1)
        ts = np.linspace(t0, t1, max(2, int(round((t1 - t0) * fps)) + 1))
        G, P = self.fk(name, ts)
        return G @ np.swapaxes(self.G0, 1, 2), P / self.P0[0, 1]


U1, U2 = Ual(1), Ual(2)
# The fixed offset per bone between the rigs, measured on clips both libraries share.
acc, hoff = [], []
for a, b in [('hit', 'Hit_Chest'), ('hit2', 'Hit_Head'), ('cast', 'Spell_Simple_Shoot'), ('shoot', 'Pistol_Shoot'), ('gun', 'Pistol_Idle_Loop'), ('castHold', 'Spell_Simple_Idle_Loop'), ('aim', 'Pistol_Aim_Neutral')]:
    q, h = base(a); W = world(q); d = old['clips'][a]['d']
    G, P = U1.fk(b, np.linspace(0, min(d, U1.dur(b)), len(q)))
    acc.append(np.swapaxes(G @ np.swapaxes(U1.G0, 1, 2), 2, 3) @ W); hoff.append(h - P[:, 0] / U1.P0[0, 1])
acc = np.concatenate(acc)
CAL = np.array([Rot.from_matrix(acc[:, j]).mean().as_matrix() for j in range(NB)]); HO = np.concatenate(hoff).mean(0)


def ual(n, lib, src, t0=0, t1=None, loop_=False, fps=30, xz=.4, then=None, hit=None, walk=False, limb='handR'):
    W, P = lib.clip(src, t0, t1, fps); lim = len(W)
    if then:
        W2, P2 = lib.clip(then[0], 0, then[1], fps); W, P = np.concatenate([W, W2[1:]]), np.concatenate([P, P2[1:]])
    h = P[:, 0] + HO
    if xz == 0: h[:, [0, 2]] -= h[:, [0, 2]].mean(0)
    h[:, [0, 2]] *= xz
    q = local(W @ CAL); c = {'d': round((len(q) - 1) / fps, 4), 'l': int(loop_)}
    if hit == 'auto':
        rel = P[:, B[limb]] - P[:, 0]; vel = np.linalg.norm(np.gradient(rel, axis=0), axis=1)
        c['h'] = round(min(len(q) - 1, int(np.argmax(vel[:lim])) + 1) / fps, 3)
    elif hit is not None: c['h'] = hit
    if walk:
        J = lib.P0 / lib.P0[0, 1]
        sp = []
        for s in 'LR':
            f = P[:-1, B['ft' + s]]; low = f[:, 1] < np.percentile(f[:, 1], 30)
            dz = (np.roll(f[:, 2], -1) - f[:, 2]) * fps; sp.append(-np.median(dz[low]))
        q, h, c['v'] = gait(q, h, bind['m'][3], c['d'], float(np.mean(sp)))
    add(n, q, h, **c); print(n, len(q), c, h[0].round(2))


ual('formal', U1, 'Walk_Formal_Loop', loop_=True, walk=True)
ual('sneak', U1, 'Crouch_Fwd_Loop', loop_=True, walk=True, fps=20)
ual('haul', U2, 'Walk_Carry_Loop', loop_=True, walk=True, fps=20)
ual('shamble', U2, 'Zombie_Walk_Fwd_Loop', loop_=True, walk=True, fps=20)
ual('shove', U1, 'Push_Loop', loop_=True, walk=True, fps=20)
ual('sword', U1, 'Sword_Idle', loop_=True, fps=15)
ual('cut1', U2, 'Sword_Regular_A', then=('Sword_Regular_A_Rec', 0.6), hit='auto', xz=.15)
ual('cut2', U2, 'Sword_Regular_B', then=('Sword_Regular_B_Rec', 0.6), hit='auto', xz=.15)
ual('cut3', U2, 'Sword_Regular_C', 0.2, 1.5, hit='auto', xz=0)
ual('chop', U1, 'Sword_Attack', 0, 1.2, hit='auto')
ual('thrust', U2, 'Sword_Dash_RM', 0, 1.2, hit='auto', xz=0.0)
ual('block', U2, 'Sword_Block', 0, 1.0, hit=0.2)
ual('drive', U1, 'Driving_Loop', loop_=True, fps=15)
ual('sitTalk', U1, 'Sitting_Talking_Loop', loop_=True, fps=15)
ual('jig', U1, 'Dance_Loop', loop_=True, fps=30)
ual('fold', U2, 'Idle_FoldArms_Loop', loop_=True, fps=15)
ual('phone', U2, 'Idle_TalkingPhone_Loop', loop_=True, fps=15)
ual('kneel', U1, 'Fixing_Kneeling', 1.2, 4.2, loop_=True, fps=12)
ual('pick', U1, 'PickUp_Table', fps=20)
ual('use', U1, 'Interact', 0, 1.6, fps=20)
ual('consume', U2, 'Consume', fps=20)
ual('knockback', U2, 'Hit_Knockback', fps=30)
ual('rise', U2, 'LayToIdle', fps=24)
ual('death', U1, 'Death01', fps=24)
ual('harvest', U2, 'Farm_Harvest', loop_=True, fps=20)
ual('swim', U1, 'Swim_Idle_Loop', loop_=True, fps=15)
ual('crawl', U1, 'Swim_Fwd_Loop', loop_=True, fps=20)
ual('zombie', U2, 'Zombie_Idle_Loop', loop_=True, fps=15)
ual('treechop', U2, 'TreeChopping_Loop', loop_=True, fps=24)
ual('lantern', U2, 'Idle_Lantern_Loop', loop_=True, fps=15)
ual('rail', U2, 'Idle_Rail_Loop', loop_=True, fps=15)
ual('nope', U2, 'Idle_No_Loop', loop_=True, fps=15)
ual('yes', U2, 'Yes', fps=20)
ual('overhand', U2, 'OverhandThrow', hit='auto')
ual('air', U2, 'NinjaJump_Idle_Loop', loop_=True, fps=15)

q = (np.concatenate(Q) * 32767).round().astype('<i2'); h = (np.concatenate(H) / 4 * 32767).round().astype('<i2')
meta = {'bones': BONES, 'par': PAR, 'q': [0, q.size], 'h': [q.nbytes, h.size], 'clips': clips}
j = json.dumps(meta, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(f'{GAME}/assets/anim/anim.bin', 'wb').write(zlib.compress(b'SBX1' + struct.pack('<I', len(j)) + j + q.tobytes() + h.tobytes(), 9))
print(count, 'frames', os.path.getsize(f'{GAME}/assets/anim/anim.bin') // 1024, 'K')
