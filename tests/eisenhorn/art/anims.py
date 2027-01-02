"""Builds assets/anim.bin: locomotion from the shared rig library plus sword,
spell and reaction clips retargeted from Quaternius UAL 1 and 2 (CC0)."""
import json, struct, os, urllib.request
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from pack import read, Pack, BASE, SRC

MAP = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'chest2': 'spine_03', 'neck': 'neck_01', 'head': 'Head'}
for s, m in (('L', 'l'), ('R', 'r')):
    MAP.update({'clav' + s: f'clavicle_{m}', 'ua' + s: f'upperarm_{m}', 'fa' + s: f'lowerarm_{m}', 'hand' + s: f'hand_{m}',
                'fing' + s: f'middle_01_{m}', 'fing2' + s: f'middle_02_{m}',
                'th' + s: f'thigh_{m}', 'sh' + s: f'calf_{m}', 'ft' + s: f'foot_{m}', 'toe' + s: f'ball_{m}'})


class Ual:
    def __init__(self, i):
        path = f'{SRC}/ual{i}.glb'
        if not os.path.exists(path):
            os.makedirs(SRC, exist_ok=True)
            urllib.request.urlretrieve(f'https://cdn.jsdelivr.net/npm/metaverse-avatar@0.1.2/anims/UAL{i}_Standard.glb', path)
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n]); self.bin = b[28 + n:]
        self.nodes = self.j['nodes']; self.idx = {nd['name']: i for i, nd in enumerate(self.nodes)}
        self.par = {c: i for i, nd in enumerate(self.nodes) for c in nd.get('children', [])}
        self.anims = {a['name']: a for a in self.j['animations']}
        G, P = self.fk('A_TPose', np.array([0.0]))
        self.G0 = {k: v[0] for k, v in G.items()}; self.P0 = {k: v[0] for k, v in P.items()}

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
            t = tr.get((i, 'translation'), np.repeat([nd.get('translation', [0, 0, 0, 1][:3])], len(ts), 0))
            L = Rot.from_quat(q).as_matrix()
            if i in self.par:
                p = self.par[i]; rec(p); G[i] = G[p] @ L; P[i] = P[p] + np.einsum('fij,fj->fi', G[p], t)
            else: G[i] = L; P[i] = t
        for n in MAP.values(): rec(self.idx[n])
        return {b: G[self.idx[n]] for b, n in MAP.items()}, {b: P[self.idx[n]] for b, n in MAP.items()}

    def clip(self, name, t0=0, t1=None, fps=30):
        d = self.dur(name); t1 = d if t1 is None else min(d, t1)
        ts = np.linspace(t0, t1, max(2, int(round((t1 - t0) * fps)) + 1))
        G, P = self.fk(name, ts)
        k = 1 / self.P0['hips'][1]
        return {b: G[b] @ self.G0[b].T for b in MAP}, {b: P[b] * k for b in MAP}


meta, get = read(BASE + '/anim.bin')
BONES, PAR = meta['bones'], meta['par']
Q = get(meta['q'], '<i2').reshape(-1, 26, 4) / 32767
H = get(meta['h'], '<i2').reshape(-1, 3) / 32767 * 4


def world(q):
    L = Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(len(q), 26, 3, 3); W = {}
    for i, b in enumerate(BONES): W[b] = L[:, i] if PAR[i] < 0 else W[BONES[PAR[i]]] @ L[:, i]
    return W


def base(n):
    c = meta['clips'][n]; return Q[c['o']:c['o'] + c['n']], H[c['o']:c['o'] + c['n']]


U1, U2 = Ual(1), Ual(2)
# Calibrate the fixed per-bone offset between the two rigs on clips both libraries share.
pairs = [('hit', 'Hit_Chest'), ('hit2', 'Hit_Head'), ('cast', 'Spell_Simple_Shoot'), ('shoot', 'Pistol_Shoot'), ('gun', 'Pistol_Idle_Loop'), ('castHold', 'Spell_Simple_Idle_Loop'), ('aim', 'Pistol_Aim_Neutral')]
acc = {b: [] for b in BONES}; hoff = []
for a, b in pairs:
    q, h = base(a); W = world(q); d = meta['clips'][a]['d']
    G, P = U1.fk(b, np.linspace(0, min(d, U1.dur(b)), len(q)))
    for k in BONES: acc[k].append(np.swapaxes(G[k] @ U1.G0[k].T, 1, 2) @ W[k])
    hoff.append(h - P['hips'] / U1.P0['hips'][1])
    err = Rot.from_matrix(acc['uaR'][-1]).as_rotvec()
    print(a, np.round(np.degrees(np.linalg.norm(err - err.mean(0), axis=1)).max(), 1), np.round(hoff[-1].mean(0), 3))
C = {k: Rot.from_matrix(np.concatenate(v)).mean().as_matrix() for k, v in acc.items()}
HO = np.concatenate(hoff).mean(0)
print({k: round(float(np.degrees(Rot.from_matrix(v).magnitude()))) for k, v in C.items()})

out = {}


def keep(n, new=None):
    q, h = base(n); c = dict(meta['clips'][n]); out[new or n] = (q, h, {k: v for k, v in c.items() if k not in ('o', 'n')})


def local(W):
    L = np.stack([W[b] if PAR[i] < 0 else np.swapaxes(W[BONES[PAR[i]]], 1, 2) @ W[b] for i, b in enumerate(BONES)], 1)
    return Rot.from_matrix(L.reshape(-1, 3, 3)).as_quat().reshape(-1, 26, 4)


def add(n, lib, src, t0=0, t1=None, loop=False, hit=None, fps=30, keepxz=0.4, then=None, limb='handR', v=None, grip=False):
    W, P = lib.clip(src, t0, t1, fps)
    if then:
        W2, P2 = lib.clip(then[0], 0, then[1], fps)
        W = {k: np.concatenate([W[k], W2[k][1:]]) for k in W}; P = {k: np.concatenate([P[k], P2[k][1:]]) for k in P}
    h = P['hips'] + HO
    if keepxz < 0.4: h[:, [0, 2]] -= h[:, [0, 2]].mean(0) if keepxz == 0 else h[0, [0, 2]]
    h[:, [0, 2]] *= keepxz
    q = local({k: W[k] @ C[k] for k in BONES})
    if grip:
        g = base('slash')[0][0]
        for k in ('fingR', 'fing2R'): q[:, BONES.index(k)] = g[BONES.index(k)]
    c = {'d': round((len(q) - 1) / fps, 4), 'l': int(loop)}
    if hit == 'auto':
        rel = P[limb] - P['hips']; vel = np.linalg.norm(np.gradient(rel, axis=0), axis=1)
        lim = len(q) if not then else int(lib.dur(src) * fps) + 1
        c['h'] = round(min(len(q) - 1, int(np.argmax(vel[:lim])) + 1) / fps, 3)
        print(n, c, np.round(rel[int(c['h'] * fps)], 2))
    elif hit is not None: c['h'] = hit
    if v: c['v'] = v
    out[n] = (q, h, c)


for n in ['walk', 'walkF', 'jog', 'jogF', 'run', 'runF', 'sprint', 'idle', 'idleF', 'idle2', 'idle3', 'talk', 'work', 'stun', 'sit', 'guard',
          'jab', 'cross', 'hook', 'kick', 'heavy', 'throw', 'hit', 'hit2', 'knock', 'die', 'getup', 'roll', 'dash', 'aim', 'shoot', 'gun',
          'cast', 'castHold', 'float', 'crouch', 'lunge', 'shieldBreak']:
    keep(n)
add('sword', U1, 'Sword_Idle', loop=True, fps=15, grip=True)
add('cut1', U2, 'Sword_Regular_A', then=('Sword_Regular_A_Rec', 0.6), hit='auto', grip=True, keepxz=.15)
add('cut2', U2, 'Sword_Regular_B', then=('Sword_Regular_B_Rec', 0.6), hit='auto', grip=True, keepxz=.15)
add('cut3', U2, 'Sword_Regular_C', 0.2, 1.5, hit='auto', grip=True, keepxz=0)
add('chop', U1, 'Sword_Attack', 0, 1.2, hit='auto', grip=True)
add('thrust', U2, 'Sword_Dash_RM', 0, 1.2, hit='auto', keepxz=0.0, grip=True)
add('block', U2, 'Sword_Block', 0, 1.0, hit=0.2, grip=True)
add('sneak', U1, 'Crouch_Fwd_Loop', loop=True, fps=20, v=1.3)
add('kneel', U1, 'Fixing_Kneeling', 1.2, 4.2, loop=True, fps=12)
add('use', U1, 'Interact', 0, 1.6, fps=20)
add('pick', U1, 'PickUp_Table', fps=20)
add('fold', U2, 'Idle_FoldArms_Loop', loop=True, fps=12)
add('no', U2, 'Idle_No_Loop', loop=True, fps=15)
add('yes', U2, 'Yes', fps=15)
add('chat', U1, 'Idle_Talking_Loop', loop=True, fps=15)
add('zidle', U2, 'Zombie_Idle_Loop', loop=True, fps=15)
add('zwalk', U2, 'Zombie_Walk_Fwd_Loop', loop=True, fps=20, v=1.2)
add('claw', U2, 'Zombie_Scratch', 0.2, 1.5, hit='auto')
add('staff', U1, 'Idle_Torch_Loop', loop=True, fps=12, grip=True)
add('castIn', U1, 'Spell_Simple_Enter', fps=20)
add('drive', U1, 'Driving_Loop', loop=True, fps=8)

pk = Pack(bones=BONES, par=PAR, clips={})
qs, hs, off = [], [], 0
for n, (q, h, c) in out.items():
    q = q.copy()
    for f in range(1, len(q)):
        fl = (q[f] * q[f - 1]).sum(1) < 0; q[f][fl] *= -1
    pk.meta['clips'][n] = {'o': off, 'n': len(q), **c}; off += len(q); qs.append(q); hs.append(h)
pk.meta['q'] = pk.add(np.round(np.concatenate(qs) * 32767).astype('<i2'))
pk.meta['h'] = pk.add(np.round(np.clip(np.concatenate(hs) / 4, -1, 1) * 32767).astype('<i2'))
print('anim.bin', pk.save('anim.bin'), off, 'frames')
