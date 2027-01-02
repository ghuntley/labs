"""Retargets Quaternius UAL (CC0) and Rocketbox (MIT) motion onto the shared rig."""
import json, struct
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d
from common import *


class Ual:
    def __init__(self, path):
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
        for i in range(len(self.nodes)): rec(i)
        return {n: G[i] for n, i in self.idx.items()}, {n: P[i] for n, i in self.idx.items()}

    def clip(self, name, a=0, b=None, fps=30):
        d = self.dur(name); b = d if b is None else min(b, d)
        ts = np.linspace(a, b, max(2, int(round((b - a) * fps)) + 1))
        G, P = self.fk(name, ts)
        W = np.tile(np.eye(3), (len(ts), NB, 1, 1))
        for k, v in UAL.items(): W[:, BI[k]] = G[v] @ self.G0[v].T
        W[:, BI['jaw']] = W[:, BI['head']]
        h = self.P0['pelvis'][1]
        root = (P['pelvis'] - [0, 0, self.P0['pelvis'][2]]) / h
        pos = {k: P[v] / h for k, v in UAL.items()}
        return dict(W=W, root=root, P=pos, d=b - a)


class Rb:
    def __init__(self, ref):
        d = np.load(f'{SRC}/dump/{ref}.npz'); self.J, self.b = rb_joints(d)
        self.A = canon(self.J); self.R0 = d['R'].astype(float)

    def clip(self, name, a=0, b=None, step=1, move=False):
        d = np.load(f'{SRC}/adump/{name}.npz'); names = [str(x).split(' ', 1)[-1] for x in d['bones']]
        R = d['R'].astype(float); P = d['P'].astype(float); fps = float(d['fps'])
        n = len(R); i0 = int(a * fps); i1 = n if b is None else min(n, int(b * fps) + 1)
        idx = list(range(i0, i1, step))
        if idx[-1] != i1 - 1: idx.append(i1 - 1)
        R, P = R[idx], P[idx]
        W = np.tile(np.eye(3), (len(idx), NB, 1, 1)); pos = {}
        h = self.J['hips'][1]
        for k, v in RB.items():
            i = names.index(v); W[:, BI[k]] = R[:, i] @ self.R0[self.b.index(v)].T @ self.A[BI[k]].T; pos[k] = P[:, i] / h
        W[:, BI['jaw']] = W[:, BI['head']]
        root = pos['hips'].copy(); dur = (i1 - 1 - i0) / fps
        c = dict(W=W, root=root, P=pos, d=dur)
        if move:
            tr = root[-1] - root[0]; tr[1] = 0
            c['v'] = np.linalg.norm(tr) / dur
            ramp = np.linspace(0, 1, len(idx))[:, None] * tr
            root -= ramp
            for k in pos: pos[k] = pos[k] - ramp
        root[:, [0, 2]] -= root[:, [0, 2]].mean(0)
        return c


def local(W):
    L = W.copy()
    for i, p in enumerate(PAR):
        if p >= 0: L[:, i] = np.swapaxes(W[:, p], 1, 2) @ W[:, i]
    return Rot.from_matrix(L.reshape(-1, 3, 3)).as_quat().reshape(len(W), NB, 4)


def close_loop(q, r, n=12):
    n = min(n, len(q) // 3)
    for k in range(n):
        w = (k + 1) / n; w = w * w * (3 - 2 * w); i = len(q) - n + k
        t = q[0].copy(); t[(t * q[i]).sum(1) < 0] *= -1
        q[i] = norm(q[i] * (1 - w) + t * w); r[i] = r[i] * (1 - w) + r[0] * w


def phase0(c):
    """Start locomotion cycles where the left foot is furthest forward."""
    z = (c['P']['ftL'] - c['P']['ftR'])[:, 2][:-1]; k = int(np.argmax(z))
    roll = lambda a: np.concatenate([np.roll(a[:-1], -k, 0), np.roll(a[:-1], -k, 0)[:1]])
    c['W'] = roll(c['W']); c['root'] = roll(c['root']); c['P'] = {n: roll(v) for n, v in c['P'].items()}
    return c


def stride(c):
    """Speed in hip heights per second from the planted foot."""
    n = len(c['root']); dt = c['d'] / (n - 1); vs = []
    for s in 'LR':
        f = c['P']['toe' + s]; v = np.gradient(f[:, 2]) / dt
        low = f[:, 1] < f[:, 1].min() + 0.04
        vs += list(-v[low])
    return float(np.median(vs))


def hit_time(c, limb='handR'):
    n = len(c['root']); dt = c['d'] / (n - 1)
    p = c['P'][limb] - c['P']['hips']
    v = np.linalg.norm(np.gradient(p, axis=0), axis=1) / dt
    return float(np.argmax(v) * dt)


def main():
    U1, U2 = Ual(f'{SRC}/ual1.glb'), Ual(f'{SRC}/ual2.glb')
    M, F = Rb('Male_Adult_20'), Rb('Female_Adult_07')
    clips = {}

    def put(name, c, loop=False, hit=None, close=False, keep=1.0, limb='handR'):
        r = c['root'].copy()
        if keep < 1:
            dr = gaussian_filter1d(r[:, [0, 2]], 5, axis=0, mode='nearest')
            r[:, [0, 2]] = (r[:, [0, 2]] - dr) + (dr - dr[0]) * keep
        q = local(c['W'])
        for f in range(1, len(q)):
            fl = (q[f] * q[f - 1]).sum(1) < 0; q[f][fl] *= -1
        if close: close_loop(q, r)
        m = dict(d=round(float(c['d']), 4), n=len(q), l=int(loop))
        if 'v' in c: m['v'] = round(float(c['v']), 3)
        if hit == 'auto': hit = hit_time(c, limb)
        if hit is not None: m['hit'] = round(float(hit), 3)
        clips[name] = (m, q, r)
        print(name, m)

    for n, src, R in (('walk', 'm_walk_neutral', M), ('jog', 'm_run_neutral', M), ('run', 'm_run_fast_01', M),
                      ('walkF', 'f_walk_neutral', F), ('jogF', 'f_run_neutral', F), ('runF', 'f_run_fast_01', F)):
        put(n, phase0(R.clip(src, move=True)), True)
    for n, src in (('sprint', 'Sprint_Loop'), ('sneak', 'Crouch_Fwd_Loop'), ('shamble', 'Zombie_Walk_Fwd_Loop')):
        c = (U2 if 'Zombie' in src else U1).clip(src); c['v'] = stride(c); put(n, phase0(c), True)
    for n, src, R in (('idle', 'm_idle_neutral_01', M), ('idle2', 'm_idle_neutral_03', M), ('idleF', 'f_idle_neutral_01', F),
                      ('talk', 'm_gestic_talk_neutral_01', M), ('talk2', 'm_gestic_talk_relaxed_01', M), ('talkF', 'f_gestic_talk_neutral_01', F),
                      ('listen', 'm_gestic_listen_neutral_01', M), ('angry', 'm_idle_angry_01', M), ('nervous', 'm_idle_nervous_01', M), ('cheer', 'm_cheer_01', M)):
        put(n, R.clip(src, 0, 6, 2), True, close=True)
    put('shrug', M.clip('m_gestic_shrug_01', step=2)); put('wave', M.clip('m_wave_01', step=2))
    L1 = dict(guard='Sword_Idle', crouch='Crouch_Idle_Loop', dance='Dance_Loop', drive='Driving_Loop', fall='Jump_Loop', aim='Pistol_Aim_Neutral',
              armed='Pistol_Idle_Loop', sit='Sitting_Idle_Loop', sitTalk='Sitting_Talking_Loop', cast='Spell_Simple_Idle_Loop', push='Push_Loop', kneel='Fixing_Kneeling')
    L2 = dict(crossed='Idle_FoldArms_Loop', no='Idle_No_Loop', phone='Idle_TalkingPhone_Loop', dazed='Zombie_Idle_Loop', slide='Slide_Loop', rail='Idle_Rail_Loop')
    for lib, L in ((U1, L1), (U2, L2)):
        for n, src in L.items(): put(n, lib.clip(src, fps=20 if lib.dur(src) > 2 else 30), True)
    S1 = dict(death='Death01', hit='Hit_Chest', hit2='Hit_Head', interact='Interact', land='Jump_Land', jump='Jump_Start', pickup='PickUp_Table',
              shoot='Pistol_Shoot', roll='Roll', zap='Spell_Simple_Shoot')
    S2 = dict(knock='Hit_Knockback', stagger='Idle_Shield_Break', block='Sword_Block', yes='Yes', getup='LayToIdle', drink='Consume')
    for lib, L in ((U1, S1), (U2, S2)):
        for n, src in L.items(): put(n, lib.clip(src), keep=0.5)
    A = [('cutA', U2, 'Sword_Regular_A', 'handR'), ('cutB', U2, 'Sword_Regular_B', 'handR'), ('cutC', U2, 'Sword_Regular_C', 'handR'),
         ('cutD', U1, 'Sword_Attack', 'handR'), ('dash', U2, 'Sword_Dash', 'handR'), ('jab', U1, 'Punch_Jab', 'handL'), ('cross', U1, 'Punch_Cross', 'handR'),
         ('hook', U2, 'Melee_Hook', 'handR'), ('throw', U2, 'OverhandThrow', 'handR'), ('claw', U2, 'Zombie_Scratch', 'handR'), ('chop', U2, 'TreeChopping_Loop', 'handR')]
    for n, lib, src, limb in A: put(n, lib.clip(src), hit='auto', keep=0.3, limb=limb)
    put('recA', U2.clip('Sword_Regular_A_Rec'), keep=0.3); put('recB', U2.clip('Sword_Regular_B_Rec'), keep=0.3); put('recH', U2.clip('Melee_Hook_Rec'), keep=0.3)

    pk = Pack(bones=BONES, par=PAR, clips={})
    qs, rs, off = [], [], 0
    for n, (m, q, r) in clips.items():
        m['o'] = off; off += len(q); pk.meta['clips'][n] = m; qs.append(q); rs.append(r)
    pk.meta['q'] = pk.add(np.round(np.concatenate(qs) * 32767), 'i2')
    pk.meta['h'] = pk.add(np.round(np.clip(np.concatenate(rs) / 4, -1, 1) * 32767), 'i2')
    print(pk.save('anim.bin') // 1024, 'KB')


if __name__ == '__main__':
    main()
