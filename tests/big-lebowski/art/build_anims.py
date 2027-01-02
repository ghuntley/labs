"""Retargets Rocketbox (MIT) and Quaternius UAL 1+2 (CC0) motion onto the shared skeleton.
python build_anims.py SRC_DIR OUT_DIR"""
import os
import json, struct, sys
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d
from rig import TRACKS, PARENT, RB, tpose, norm
from pack import Pack

SRC, OUT = sys.argv[1], sys.argv[2]


def ref(name):
    d = np.load(f'{SRC}/npz/{name}.npz')
    G = {str(b)[6:]: m for b, m in zip(d['bones'], d['rest'])}
    R, J, T = tpose({k: m[:3, 3] for k, m in G.items()})
    return {b: G[RB[b]][:3, :3].T @ R[b].T for b in TRACKS}, T['hips'][1], T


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
        print(path, {k: P[k][0].round(2).tolist() for k in ('hips', 'handL', 'toeL', 'head')})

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


def rb(name):
    d = np.load(f'{SRC}/npz/anim_{name}.npz'); C, h, _ = REF[name[0]]
    ix = {str(b)[6:]: i for i, b in enumerate(d['bones'])}
    G = d['G'].astype(float)
    return {b: G[:, ix[RB[b]], :3, :3] @ C[b] for b in TRACKS}, G[:, 0, :3, 3] / h


def quats(W):
    out = []
    for b in TRACKS:
        p = PARENT[b]
        L = W[b] if p is None else np.swapaxes(W[p], 1, 2) @ W[b]
        q = Rot.from_matrix(L).as_quat()
        for f in range(1, len(q)):
            if q[f] @ q[f - 1] < 0: q[f] *= -1
        out.append(q)
    return np.stack(out, 1)


def nlerp(a, b, t):
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b)
    return norm(a * (1 - t) + b * t)


def resample(q, r, n, loop):
    t = np.linspace(0, len(q) - 1, n + 1 if loop else n)
    if loop: t = t[:-1]
    i = np.minimum(t.astype(int), len(q) - 2); f = t - i
    return nlerp(q[i], q[i + 1], f[:, None, None]), r[i] * (1 - f[:, None]) + r[i + 1] * f[:, None]


def loopify(q, r, k):
    n = len(q); t = (np.arange(k) / k)
    oq, orr = q[:n - k].copy(), r[:n - k].copy()
    oq[:k] = nlerp(q[n - k:], q[:k], t[:, None, None]); orr[:k] = r[n - k:] * (1 - t[:, None]) + r[:k] * t[:, None]
    return oq, orr


clips = {}
_cache = {}


def src(name):
    if name not in _cache: _cache[name] = rb(name)
    return _cache[name]


def has(name): return os.path.exists(f'{SRC}/npz/anim_{name}.npz')


def activity(W, r, dur):
    """Start of the liveliest stretch of `dur` seconds, judged by the hands and head."""
    n = len(r); k = int(dur * 30)
    if n <= k + 30: return 0
    e = np.zeros(n)
    for b in ('handL', 'handR', 'foreArmL', 'foreArmR', 'head'):
        M = W[b]; d = np.einsum('fij,fij->f', M[1:], M[:-1]); e[1:] += np.arccos(np.clip((d - 1) / 2, -1, 1))
    c = np.r_[0, np.cumsum(e)]; starts = np.arange(15, n - k - 10, 15)
    if not len(starts): return 0
    sc = c[starts + k] - c[starts]
    # prefer stretches that stay on the spot
    wander = np.array([np.ptp(r[i:i + k][:, [0, 2]], axis=0).max() for i in starts])
    sc = sc / (1 + np.maximum(wander - 0.12, 0) * 12)
    return starts[np.argmax(sc)] / 30


def add_rb(name, s, t0=0, dur=None, fps=12, loop=True, move=False):
    if not has(s): return
    W, r = src(s); q = quats(W); speed = 0
    if move:
        d = r[-1] - r[0]; speed = np.hypot(d[0], d[2]) / ((len(r) - 1) / 30)
        r = r - np.linspace(0, 1, len(r))[:, None] * d * [1, 0, 1]
        r = r - [r[:, 0].mean(), 0, r[:, 2].mean()]
        q, r = resample(q, r, len(r) - 1, True); fps = 30
        # every gait starts with the left leg furthest forward, so that they blend in step
        T = REF[s[0]][2]; v = T['shinL'] - T['thighL']
        z = np.einsum('fij,j->fi', W['thighL'][:-1], v)[:, 2]
        k = int(np.argmax(z)); q, r = np.roll(q, -k, 0), np.roll(r, -k, 0)
    else:
        if t0 == 'auto': t0 = activity(W, r, dur)
        a = int(t0 * 30); b = len(q) if dur is None else min(len(q), a + int(dur * 30))
        q, r = q[a:b], r[a:b]
        r = r - [r[:, 0].mean(), 0, r[:, 2].mean()]
        n = max(2, int(round((len(q) - 1) / 30 * fps)))
        if loop and dur is not None:
            q, r = resample(q, r, n, False); q, r = loopify(q, r, int(fps * 0.8))
        else:
            q, r = resample(q, r, n, loop)
    clips[name] = (q, r, fps, loop, speed)


def add_ual(name, U, s, fps=20, loop=True, t0=0, t1=None, keep=1.0, speed=0):
    W, r = U.clip(s, 30); q = quats(W)
    a = int(t0 * 30); b = len(q) if t1 is None else int(t1 * 30)
    q, r = q[a:b], r[a:b] * [keep, 1, keep]
    if loop and keep: r = r - [r[:, 0].mean(), 0, r[:, 2].mean()]
    elif keep: r = r - [r[0, 0], 0, r[0, 2] if name != 'u_getup' else r[-1, 2]]
    n = max(2, int(round((len(q) - 1) / 30 * fps)))
    if loop and t1 is not None: q, r = resample(q, r, n, False); q, r = loopify(q, r, 8)
    else: q, r = resample(q, r, n, loop)
    clips[name] = (q, r, fps, loop, speed)


for s in 'mf':
    p = s + '_'
    A = lambda n, c, *a, **k: add_rb(p + n, p + c, *a, **k)
    A('walk', 'walk_neutral_01', move=True)
    A('walkFast', 'walk_fast_01', move=True)
    A('walkSlow', 'walk_slow_01', move=True)
    A('run', 'run_neutral', move=True)
    A('jog', 'run_slow_01', move=True)
    A('limp', 'walk_bruised', move=True)
    A('swagger', 'walk_cool_01', move=True)
    A('stagger', 'walk_drunk', move=True)
    A('stroll', 'walk_stroll_01', move=True)
    A('idle', 'idle_neutral_01', 0, 8, 10)
    A('idle2', 'idle_neutral_02', 0, 8, 10)
    A('idle3', 'idle_neutral_03', 0, 8, 10)
    A('nervous', 'idle_nervous_01', 2, 7, 10)
    A('talk', 'gestic_talk_neutral_01', 'auto', 9, 12)
    A('talk2', 'gestic_talk_neutral_02', 'auto', 9, 12)
    A('talkAngry', 'gestic_talk_angry_01', 'auto', 8, 14)
    A('talkSad', 'gestic_talk_sad_01', 'auto', 8, 10)
    A('talkNervous', 'gestic_talk_nervous_01', 'auto', 8, 12)
    A('talkRelaxed', 'gestic_talk_relaxed_01', 'auto', 8, 10)
    A('talkExcited', 'gestic_talk_excited_01', 'auto', 8, 14)
    A('talkCool', 'gestic_talk_cool', 'auto', 8, 12)
    A('listen', 'gestic_listen_neutral_01', 2, 8, 10)
    A('listenRelaxed', 'gestic_listen_relaxed_01', 2, 8, 10)
    A('sad', 'gestic_listen_sad_01', 2, 8, 10)
    A('sit', 'sit_chair_idle_neutral_01', 0, 8, 8)
    A('sit2', 'sit_chair_idle_neutral_02', 0, 8, 8)
    A('sitRelaxed', 'sit_chair_idle_relaxed_01', 0, 8, 8)
    A('sitTable', 'sit_table_idle_neutral_01', 0, 8, 8)
    A('sitThink', 'sit_table_gestic_thoughtful', 1, 8, 8)
    A('crouch', 'crouch_idle', 0, 6, 8)
    A('dance', 'dancing_neutral', 'auto', 6, 20)
    A('dance3', 'dancing_silly', 'auto', 6, 20)
    A('danceCool', 'dancing_cool', 'auto', 6, 20)
    A('work', 'work_mid', 0, 6, 12)
    A('table', 'work_table', 0, 6, 12)
    A('read', 'documents_idle', 0, 6, 8)
    A('hold', 'trolley_idle', 0, 5, 8)
    A('angry', 'idle_angry_01', 2, 7, 10)
    A('look', 'idle_look_around_01', fps=12)
    A('think', 'gestic_thoughtful_01', 1, 7, 10)
    A('laugh', 'gestic_laugh_loud', 'auto', 5, 15)
    A('cheer', 'cheer_01', 'auto', 4, 20)
    A('shrug', 'gestic_shrug_01', fps=20, loop=False)
    A('knock', 'knock_door', 0, 3, 20, loop=False)
add_rb('m_proud', 'm_gestic_talk_self_assured_01', 'auto', 8, 12)
add_rb('f_proud', 'f_gestic_talk_self-assured_01', 'auto', 8, 12)
add_rb('m_dance2', 'm_dancing_aggressive', 'auto', 6, 20)
add_rb('f_dance2', 'f_dancing_affective', 'auto', 6, 20)
add_rb('m_cheer2', 'm_cheer_04', 1, 4, 20)
add_rb('f_cheer2', 'f_cheer_03', fps=20)
add_rb('m_wave', 'm_wave_01', fps=20, loop=False)
add_rb('m_rant', 'm_gestic_talk_angry_02', 'auto', 8, 15)
add_rb('m_laughBig', 'm_gestic_laugh_extreme', 'auto', 5, 15)
add_rb('m_drunk', 'm_idle_drunk_01', 2, 8, 10)
add_rb('m_sitNervous', 'm_sit_chair_idle_nervous_01', 0, 8, 8)
add_rb('m_cool2', 'm_walk_cool_02', move=True)
add_rb('m_stroll2', 'm_walk_stroll_02', move=True)
add_rb('f_proudwalk', 'f_walk_self-assured', move=True)

U1, U2 = Ual(f'{SRC}/ual1.glb'), Ual(f'{SRC}/ual2.glb')
add_ual('u_sneak', U1, 'Crouch_Fwd_Loop', speed=1.3)
add_ual('u_sneakIdle', U1, 'Crouch_Idle_Loop', 10)
add_ual('u_fall', U1, 'Death01', loop=False)
add_ual('u_drive', U1, 'Driving_Loop', 10)
add_ual('u_kneel', U1, 'Fixing_Kneeling', 12, t0=1.3, t1=4.0)
add_ual('u_hit', U1, 'Hit_Chest', 30, loop=False)
add_ual('u_torch', U1, 'Idle_Torch_Loop', 12)
add_ual('u_interact', U1, 'Interact', 24, loop=False)
add_ual('u_pick', U1, 'PickUp_Table', 24, loop=False)
add_ual('u_aim', U1, 'Pistol_Aim_Neutral', 10)
add_ual('u_aimUp', U1, 'Pistol_Aim_Up', 10)
add_ual('u_shoot', U1, 'Pistol_Shoot', 30, loop=False)
add_ual('u_push', U1, 'Push_Loop', 15)
add_ual('u_sitTalk', U1, 'Sitting_Talking_Loop', 12)
add_ual('u_wade', U1, 'Swim_Idle_Loop', 12)
add_ual('u_swing', U1, 'Sword_Attack', 24, loop=False)
add_ual('u_jump', U1, 'Jump_Loop', 12)
add_ual('u_dance', U1, 'Dance_Loop', 20)
add_ual('u_punch', U1, 'Punch_Cross', 30, loop=False)
add_ual('u_arms', U2, 'Idle_FoldArms_Loop', 10)
add_ual('u_phone', U2, 'Idle_TalkingPhone_Loop', 10)
add_ual('u_no', U2, 'Idle_No_Loop', 15)
add_ual('u_yes', U2, 'Yes', 20, loop=False)
add_ual('u_getup', U2, 'LayToIdle', 20, loop=False)
add_ual('u_throw', U2, 'OverhandThrow', 24, loop=False)
add_ual('u_carry', U2, 'Walk_Carry_Loop', speed=1.1)
add_ual('u_harvest', U2, 'Farm_Harvest', 15, loop=False)
add_ual('u_consume', U2, 'Consume', 15, loop=False)
add_ual('u_rail', U2, 'Idle_Rail_Loop', 10)
add_ual('u_chop', U2, 'TreeChopping_Loop', 20)

pk = Pack(tracks=TRACKS, clips={})
Q, Rt, off = [], [], 0
for n, (q, r, fps, loop, speed) in clips.items():
    pk.meta['clips'][n] = dict(s=off, n=len(q), fps=fps, loop=loop, **({'speed': round(float(speed), 3)} if speed else {}))
    Q.append((np.round(q * 4095) * 8).astype(np.int16)); Rt.append((np.round(r * 2000) * 4).astype(np.int16)); off += len(q)
    print(f'{n:16s} {len(q):4d} root {r[0].round(2)} {r[-1].round(2)} speed {speed:.2f}')
pk.add('rot', np.concatenate(Q)); pk.add('root', np.concatenate(Rt))
pk.save(f'{OUT}/anims.bin')
