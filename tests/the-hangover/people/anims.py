"""Retargets Rocketbox (MIT) and Quaternius UAL 1+2 (CC0) motion onto the shared skeleton and writes anims.bin.
    python3 anims.py"""
import json, struct, sys
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d
from lib import *

NT = len(TRACKS); TI = {b: i for i, b in enumerate(TRACKS)}; TP = [TI[PARENT[b]] if PARENT[b] else -1 for b in TRACKS]
swap = [TI[b[:-1] + ('R' if b[-1] == 'L' else 'L')] if b[-1] in 'LR' else i for i, b in enumerate(TRACKS)]
RB = {'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'upperChest': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
for s in 'LR':
    for b, r in (('shoulder', 'Clavicle'), ('upperArm', 'UpperArm'), ('foreArm', 'Forearm'), ('hand', 'Hand'), ('thigh', 'Thigh'), ('shin', 'Calf'), ('foot', 'Foot'), ('toe', 'Toe0')): RB[b + s] = f'{s} {r}'
tr = lambda M: np.swapaxes(M, -1, -2)


def canon(J, across, mid):
    """Rotations taking a source rest pose into the canonical T-pose."""
    R = {b: np.eye(3) for b in TRACKS}; fwd, up = np.array([0, 0, 1.]), np.array([0, 1, 0.])
    for s, sg in (('L', 1), ('R', -1)):
        out = np.array([sg, 0, 0.]); ua, fa, ha = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
        R['hand' + s] = align(mid[s] - ha, across[s], out, fwd); R['foreArm' + s] = align(ha - fa, across[s], out, fwd)
        h = np.cross(fa - ua, ha - fa)
        R['upperArm' + s] = align(fa - ua, norm(h), out, -up * sg) if np.linalg.norm(norm(fa - ua) - norm(ha - fa)) > .08 else swing(fa - ua, out)
        R['thigh' + s] = swing(J['shin' + s] - J['thigh' + s], [0, -1, 0]); R['shin' + s] = swing(J['foot' + s] - J['shin' + s], [0, -1, 0])
    return np.array([R[b] for b in TRACKS])


class Clip:
    def __init__(s, W, P, fps, h, curl):
        s.W, s.P, s.fps, s.h, s.curl = W, P, fps, h, curl   # world rotations (F,NT,3,3), joint positions (F,NT,3), rest hip height
        s.root = P[:, 0] / h
    def __len__(s): return len(s.W)
    def copy(s, **k):
        c = Clip.__new__(Clip); c.__dict__.update(s.__dict__); c.__dict__.update(k); return c
    def cut(s, a, b=None):
        i, j = int(round(a * s.fps)), len(s) if b is None else min(len(s), int(round(b * s.fps)) + 1)
        return s.copy(W=s.W[i:j], P=s.P[i:j], root=s.root[i:j], curl=s.curl[i:j])
    def turn(s, a):
        R = rot([0, 1, 0], a); return s.copy(W=R @ s.W, P=s.P @ R.T, root=s.root @ R.T)
    def mirror(s):
        S = np.diag([-1., 1, 1]); return s.copy(W=S @ s.W[:, swap] @ S, P=s.P[:, swap] @ S, root=s.root @ S, curl=s.curl[:, ::-1])
    def reverse(s): return s.copy(W=s.W[::-1], P=s.P[::-1], root=s.root[::-1], curl=s.curl[::-1])
    def take(s, t):
        """Sample at fractional frames."""
        i = np.clip(t.astype(int), 0, len(s) - 2); f = np.clip(t - i, 0, 1)
        q = quats(s.W); q2 = nlerp(q[i], q[i + 1], f[:, None, None])
        L = lambda x: x[i] * (1 - f.reshape(-1, *[1] * (x.ndim - 1))) + x[i + 1] * f.reshape(-1, *[1] * (x.ndim - 1))
        return s.copy(W=mats(q2), P=L(s.P), root=L(s.root), curl=L(s.curl))
    def resample(s, n, loop):
        t = np.linspace(0, len(s) - 1, n + 1 if loop else n); return s.take(t[:-1] if loop else t)
    def j(s, b): return s.P[:, TI[b]]
    def facing(s):
        f = (s.W[:, 0] @ [0, 0, 1.]).mean(0); return np.arctan2(f[0], f[2])


def quats(M): return Rot.from_matrix(M.reshape(-1, 3, 3)).as_quat().reshape(M.shape[:-2] + (4,))
def mats(q): return Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(q.shape[:-1] + (3, 3))
def nlerp(a, b, t):
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b); return norm(a * (1 - t) + b * t)


_bind = {}
def rb(name):
    g = name[0]
    if g not in _bind:
        d = np.load(f'{SRC}/mocap/bind_{g}.npz'); ix = {str(b): i for i, b in enumerate(d['bones'])}; G = d['G'][0].astype(float)
        P = {k: G[i, :3, 3] for k, i in ix.items()}; J = {b: P[RB[b]] for b in TRACKS}
        R = canon(J, {s: norm(P[f'{s} Finger1'] - P[f'{s} Finger4']) for s in 'LR'}, {s: P[f'{s} Finger2'] for s in 'LR'})
        sel = [ix[RB[b]] for b in TRACKS]
        _bind[g] = (ix, sel, tr(G[sel, :3, :3]) @ tr(R), P['Pelvis'][1], np.array([R[TI[b]] @ (J[b] - J[PARENT[b]]) + 0 if PARENT[b] else J[b] for b in TRACKS]))
    ix, sel, C, h, _ = _bind[g]
    d = np.load(f'{SRC}/mocap/{name}.npz'); G = d['G'].astype(float)
    S = G[:, sel]; W = S[..., :3, :3] @ C
    curl = []
    for s in 'LR':
        a, b, c, e = (G[:, ix[f'{s} {k}'], :3, 3] for k in ('Hand', 'Finger2', 'Finger21', 'Finger22'))
        ang = np.arccos(np.clip((norm(b - a) * norm(e - c)).sum(1), -1, 1)); curl.append(np.clip((ang - .3) / 1.9, 0, 1))
    return Clip(W, S[..., :3, 3], float(d['fps']), h, np.stack(curl, 1))


class Ual:
    def __init__(s, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        s.j = json.loads(b[20:20 + n]); s.bin = b[28 + n:]
        s.nodes = s.j['nodes']; s.idx = {nd['name']: i for i, nd in enumerate(s.nodes)}
        s.par = {c: i for i, nd in enumerate(s.nodes) for c in nd.get('children', [])}
        s.anims = {a['name']: a for a in s.j['animations']}
        if 'pelvis' in s.idx:
            M = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'upperChest': 'spine_03', 'neck': 'neck_01', 'head': 'Head'}
            for x in 'LR':
                m = x.lower(); M.update({'shoulder' + x: f'clavicle_{m}', 'upperArm' + x: f'upperarm_{m}', 'foreArm' + x: f'lowerarm_{m}', 'hand' + x: f'hand_{m}', 'thigh' + x: f'thigh_{m}', 'shin' + x: f'calf_{m}', 'foot' + x: f'foot_{m}', 'toe' + x: f'ball_{m}',
                                         'i' + x: f'index_01_{m}', 'k' + x: f'pinky_01_{m}', 'm' + x: f'middle_01_{m}', 'n' + x: f'middle_02_{m}', 'o' + x: f'middle_03_{m}'})
        else:
            M = {'hips': 'DEF-hips', 'spine': 'DEF-spine.001', 'chest': 'DEF-spine.002', 'upperChest': 'DEF-spine.003', 'neck': 'DEF-neck', 'head': 'DEF-head'}
            for x in 'LR':
                M.update({'shoulder' + x: f'DEF-shoulder.{x}', 'upperArm' + x: f'DEF-upper_arm.{x}', 'foreArm' + x: f'DEF-forearm.{x}', 'hand' + x: f'DEF-hand.{x}', 'thigh' + x: f'DEF-thigh.{x}', 'shin' + x: f'DEF-shin.{x}', 'foot' + x: f'DEF-foot.{x}', 'toe' + x: f'DEF-toe.{x}',
                          'i' + x: f'DEF-f_index.01.{x}', 'k' + x: f'DEF-f_pinky.01.{x}', 'm' + x: f'DEF-f_middle.01.{x}', 'n' + x: f'DEF-f_middle.02.{x}', 'o' + x: f'DEF-f_middle.03.{x}'})
        s.M = M; s.keys = TRACKS + [k + x for x in 'LR' for k in 'ikmno']
        G, P = s.fk('A_TPose', np.array([0.])); Q = {k: P[0, i] for i, k in enumerate(s.keys)}
        R = canon(Q, {x: norm(Q['i' + x] - Q['k' + x]) for x in 'LR'}, {x: Q['m' + x] for x in 'LR'})
        s.C = tr(G[0, :NT]) @ tr(R); s.h = Q['hips'][1]

    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(s.bin, '<f4', a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k).astype(float)
    def dur(s, n): return max(s.acc(x['input'])[-1, 0] for x in s.anims[n]['samplers'])
    def fk(s, name, ts):
        a = s.anims[name]; T = {}
        for ch in a['channels']:
            sm = a['samplers'][ch['sampler']]; path = ch['target']['path']
            if path == 'scale': continue
            t = s.acc(sm['input'])[:, 0]; v = s.acc(sm['output'])
            if len(t) == 1: out = np.repeat(v, len(ts), 0)
            else:
                i = np.clip(np.searchsorted(t, ts, 'right') - 1, 0, len(t) - 2); f = np.clip((ts - t[i]) / np.maximum(t[i + 1] - t[i], 1e-6), 0, 1)[:, None]
                out = nlerp(v[i], v[i + 1], f) if path == 'rotation' else v[i] * (1 - f) + v[i + 1] * f
            T[(ch['target']['node'], path)] = out
        G, P = {}, {}
        def rec(i):
            if i in G: return
            nd = s.nodes[i]
            L = Rot.from_quat(T.get((i, 'rotation'), np.repeat([nd.get('rotation', [0, 0, 0, 1])], len(ts), 0))).as_matrix()
            t = T.get((i, 'translation'), np.repeat([nd.get('translation', [0, 0, 0])], len(ts), 0))
            if i in s.par: p = s.par[i]; rec(p); G[i] = G[p] @ L; P[i] = P[p] + np.einsum('fij,fj->fi', G[p], t)
            else: G[i] = L; P[i] = t
        for k in s.keys: rec(s.idx[s.M[k]])
        return np.stack([G[s.idx[s.M[k]]] for k in s.keys], 1), np.stack([P[s.idx[s.M[k]]] for k in s.keys], 1)
    def clip(s, name, fps=30):
        d = s.dur(name); ts = np.linspace(0, d, max(2, int(round(d * fps)) + 1)); G, P = s.fk(name, ts)
        curl = []
        for k, x in enumerate('LR'):
            a = P[:, TI['hand' + x]]; b, c, e = (P[:, NT + k * 5 + i] for i in (2, 3, 4))
            curl.append(np.clip((np.arccos(np.clip((norm(b - a) * norm(e - c)).sum(1), -1, 1)) - .3) / 1.9, 0, 1))
        return Clip(G[:, :NT] @ s.C, P[:, :NT], fps, s.h, np.stack(curl, 1))


# ------------------------------------------------------------------ shaping
def liveliest(c, dur, skip=.5):
    """The stretch of a long take in which the hands do the most."""
    n = int(dur * c.fps)
    if len(c) <= n + 2: return c
    e = sum(np.linalg.norm(np.diff(c.j(b) - c.j('hips'), axis=0), axis=1) for b in ('handL', 'handR', 'head'))
    lift = sum(np.maximum(0, (c.j(b)[:, 1] - c.j('hips')[:, 1])) for b in ('handL', 'handR'))[1:] * .05
    cs = np.concatenate([[0], np.cumsum(e + lift)]); a = int(skip * c.fps)
    sc = cs[n:] - cs[:-n]; i = a + int(np.argmax(sc[a:])) if len(sc) > a else 0
    return c.cut(i / c.fps, (i + n) / c.fps)


def attend(c, most=.3, pitch=.2):
    """Keeps a speaker's eyes near the listener."""
    W = c.W.copy(); n, h = TI['neck'], TI['head']
    f = W[:, h] @ [0, 0, 1.]; y = np.arctan2(f[:, 0], f[:, 2]); fix = most * np.tanh((y - np.median(y)) / most) - y
    Y = lambda a: Rot.from_euler('y', a[:, None]).as_matrix()
    W[:, n] = Y(fix * .5) @ W[:, n]; W[:, h] = Y(fix) @ W[:, h]
    f = W[:, h] @ [0, 0, 1.]; p = np.arcsin(np.clip(f[:, 1], -1, 1)); side = norm(np.stack([f[:, 2], 0 * p, -f[:, 0]], 1))
    lift = (p - pitch * np.tanh((p - np.median(p) * .6) / pitch))[:, None] * side
    W[:, n] = Rot.from_rotvec(lift * .5).as_matrix() @ W[:, n]; W[:, h] = Rot.from_rotvec(lift).as_matrix() @ W[:, h]
    return c.copy(W=W)


def calm(c, k, bones=None):
    """Scales motion about the clip's mean pose."""
    q = quats(c.W); q = np.where((q * q[:1]).sum(-1, keepdims=True) < 0, -q, q); m = norm(q.mean(0))
    q2 = nlerp(m[None], q, k)
    if bones:
        keep = [TI[b] for b in bones]; o = q.copy(); o[:, keep] = q2[:, keep]; q2 = o
    return c.copy(W=mats(q2))


def local(W):
    L = W.copy(); L[:, 1:] = tr(W[:, TP[1:]]) @ W[:, 1:]; q = quats(L)
    for f in range(1, len(q)): q[f][(q[f] * q[f - 1]).sum(1) < 0] *= -1
    return q


clips = {}
def put(name, c, fps, loop, fold=0., speed=0., **meta):
    dur = (len(c) - 1) / c.fps
    if loop and fold:
        n = max(4, int(round(dur * fps))); k = max(2, int(fold * fps)); c = c.resample(n + 1, False)
        q, r, cu = local(c.W), c.root.copy(), c.curl.copy(); t = np.arange(k) / k; t = t * t * (3 - 2 * t); m = n - k
        oq, orr, oc = q[:m].copy(), r[:m].copy(), cu[:m].copy()
        oq[:k] = nlerp(q[m:m + k], q[:k], t[:, None, None]); orr[:k] = mix(r[m:m + k], r[:k], t[:, None]); oc[:k] = mix(cu[m:m + k], cu[:k], t[:, None])
        q, r, cu, dur = oq, orr, oc, m / fps
    else:
        n = max(2, int(round(dur * fps))); c = c.resample(n if loop else n + 1, loop); q, r, cu = local(c.W), c.root, c.curl
    for f in range(1, len(q)): q[f][(q[f] * q[f - 1]).sum(1) < 0] *= -1
    clips[name] = (q, r, cu, dict(d=round(dur, 4), l=int(loop), **({'sp': round(float(speed), 3)} if speed else {}), **meta))


def centre(c, keep=1., first=False):
    r = c.root.copy(); o = r[0] if first else r.mean(0); r[:, [0, 2]] = (r[:, [0, 2]] - o[[0, 2]]) * keep; return c.copy(root=r)


def gait(name, src, cycles=1, fps=30, **k):
    c = rb(src) if isinstance(src, str) else src
    d = c.root[-1] - c.root[0]; d[1] = 0; dist = np.linalg.norm(d)
    if dist > .1: c = c.turn(-np.arctan2(d[0], d[2]))
    d = c.root[-1] - c.root[0]; d[1] = 0; dur = (len(c) - 1) / c.fps
    r = c.root - np.linspace(0, 1, len(c))[:, None] * d; r[:, [0, 2]] -= r[:, [0, 2]].mean(0)
    c = c.copy(root=r)
    n = int(round(dur * fps)); c = c.resample(n, True)
    # phase 0 is the moment the left foot is furthest ahead
    lead = (c.j('footL') - c.j('hips'))[:, 2] - (c.j('footR') - c.j('hips'))[:, 2]
    if cycles > 1: lead = lead[:n // cycles]
    i = int(np.argmax(lead)); sh = lambda a: np.roll(a, -i, 0)
    c = c.copy(W=sh(c.W), P=sh(c.P), root=sh(c.root), curl=sh(c.curl))
    clips[name] = (local(c.W), c.root, c.curl, dict(d=round(dur, 4), l=1, sp=round(float(k.pop('speed', np.linalg.norm(d) / dur)), 3), cy=cycles, **k))


def hold(name, src, dur=8, fps=10, t0=None, face=True, look=None, keep=.5, fold=1., **k):
    c = rb(src) if isinstance(src, str) else src
    c = c.cut(t0, t0 + dur) if t0 is not None else liveliest(c, dur)
    if face: c = c.turn(-c.facing())
    if look: c = attend(c, look)
    put(name, centre(c, keep), fps, True, fold, **k)


def once(name, src, t0=0, t1=None, fps=20, face=True, keep=1., anchor='first', **k):
    c = (rb(src) if isinstance(src, str) else src).cut(t0, t1)
    if face:
        f = c.W[0 if anchor == 'first' else -1, 0] @ [0, 0, 1.]; c = c.turn(-np.arctan2(f[0], f[2]))
    r = c.root.copy(); o = r[0] if anchor == 'first' else r[-1]; r[:, [0, 2]] = (r[:, [0, 2]] - o[[0, 2]]) * keep
    put(name, c.copy(root=r), fps, False, **k)


def active(src, dur):
    """The busiest `dur` seconds of a one-off take, as (clip, t0, t1)."""
    c = rb(src); n = int(dur * c.fps)
    e = sum(np.linalg.norm(c.j(b) - c.j(b)[0], axis=1) for b in ('handL', 'handR'))
    cs = np.concatenate([[0], np.cumsum(e)]); i = int(np.argmax(cs[n:] - cs[:-n])) if len(c) > n else 0
    return c, i / c.fps, (i + n) / c.fps


if __name__ == '__main__':
    U1, U2 = Ual(f'{SRC}/ual1.glb'), Ual(f'{SRC}/ual2.glb')
    # ---- moving
    gait('walk', 'm_walk_neutral_02'); gait('walk2', 'm_walk_neutral_01'); gait('walkCool', 'm_walk_cool_02'); gait('walkFast', 'm_walk_fast_02'); gait('walkSlow', 'm_walk_slow_01')
    gait('walkStroll', 'm_walk_stroll_01'); gait('walkFunny', 'm_walk_funny_01'); gait('jog', 'm_run_slow_01'); gait('jog2', 'm_run_neutral'); gait('run', 'm_run_fast_01'); gait('runPanic', 'm_run_funny_02')
    for n, s in (('drunk', 'm_walk_drunk'), ('limp', 'm_walk_bruised')):
        c = rb(s); l = c.j('footL')[:, 2] - c.j('footR')[:, 2]; cy = max(1, int(((l[:-1] < 0) & (l[1:] >= 0)).sum())); gait(n, c, cy, 24)
    gait('f.walk', 'f_walk_neutral_01'); gait('f.walkFast', 'f_walk_fast_01'); gait('f.jog', 'f_run_slow_01'); gait('f.jog2', 'f_run_neutral')
    for n, U, s, sp in (('sneak', U1, 'Crouch_Fwd_Loop', 1.3), ('push', U1, 'Push_Loop', 1.0), ('carryWalk', U2, 'Walk_Carry_Loop', 1.1)):
        c = U.clip(s); l = c.j('footL')[:, 2] - c.j('footR')[:, 2]; cy = max(1, int(((l[:-1] < 0) & (l[1:] >= 0)).sum()))
        # in-place cycles: speed from how fast the planted foot travels
        v = np.gradient(c.j('footL')[:, 2]) * c.fps / c.h; gait(n, c, cy, 20, speed=float(-np.percentile(v, 20)))
    # ---- standing
    hold('idle', 'm_idle_neutral_01', 10, 8, 0); hold('idle2', 'm_idle_neutral_02', 10, 8, 2); hold('idle3', 'm_idle_neutral_03', 10, 8, 1); hold('idle4', 'm_idle_neutral_05', 10, 8, 2)
    hold('wait', 'm_idle_waiting_01', 10, 8); hold('wait2', 'm_idle_waiting_02', 10, 8); hold('nervous', 'm_idle_nervous_01', 8, 10); hold('nervous2', 'm_idle_nervous_02', 8, 10, keep=.3)
    hold('sway', 'm_idle_drunk_01', 8, 10, keep=.6); hold('angry', 'm_idle_angry_01', 8, 10)
    hold('f.idle', 'f_idle_neutral_01', 10, 8, 0); hold('f.idle2', 'f_idle_neutral_02', 10, 8, 0); hold('f.wait', 'f_idle_waiting_01', 8, 8)
    # ---- talking
    for n, s in (('talk', 'neutral_01'), ('talk2', 'neutral_02'), ('talk3', 'neutral_03'), ('talkCalm', 'relaxed_01'), ('talkCool', 'cool'), ('talkExcited', 'excited_01'), ('talkExcited2', 'excited_02'),
                 ('talkAngry', 'angry_01'), ('talkAngry2', 'angry_02'), ('talkNervous', 'nervous_01'), ('talkSad', 'sad_01'), ('talkProud', 'self_assured_01')):
        hold(n, 'm_gestic_talk_' + s, 9, 12, look=.3, keep=.35)
    for n, s in (('talk', 'neutral_01'), ('talkCalm', 'relaxed_01'), ('talkExcited', 'excited_01'), ('talkAngry', 'angry_01'), ('talkNervous', 'nervous_01'), ('talkSad', 'sad_01')):
        hold('f.' + n, 'f_gestic_talk_' + s, 8, 12, look=.3, keep=.35)
    hold('talkDrunk', 'm_drunk_gestic_01', 8, 12, look=.4); hold('present', 'm_gestic_presentation_right_01', 8, 10, look=.4); hold('moderate', 'm_moderate_01', 8, 10, look=.4)
    hold('listen', 'm_gestic_listen_neutral_01', 8, 8, look=.25); hold('listen2', 'm_gestic_listen_relaxed_01', 8, 8, look=.25); hold('sad', 'm_gestic_listen_sad_01', 8, 8)
    hold('f.listen', 'f_gestic_listen_neutral_01', 8, 8, look=.25); hold('think', 'm_gestic_thoughtful_01', 8, 8)
    hold('laugh', 'm_gestic_laugh_loud', 5, 15, look=.4); hold('laughBig', 'm_gestic_laugh_extreme', 5, 15, keep=.4); hold('laughLow', 'm_gestic_laugh_low', 5, 12); hold('f.laugh', 'f_gestic_laugh_low', 5, 12)
    # ---- business
    hold('phone', 'm_cell_phone_talk_01', 8, 10); hold('f.phone', 'f_cell_phone_talk_01', 8, 10)
    hold('cheer', 'm_cheer_01', 5, 20, fold=.6); hold('cheer2', 'm_cheer_04', 5, 20, .5, fold=.6); hold('clap', 'm_claphands_01', 4, 20, fold=.4)
    hold('crouch', 'm_crouch_idle', 6, 8, 0)
    for n, s in (('dance', 'neutral'), ('danceCool', 'cool'), ('danceSilly', 'silly'), ('danceWild', 'aggressive')): hold(n, 'm_dancing_' + s, 8, 20, fold=.6, keep=.6)
    hold('f.dance', 'f_dancing_neutral', 8, 20, fold=.6); hold('f.danceCool', 'f_dancing_cool', 8, 20, fold=.6)
    hold('read', 'm_documents_idle', 6, 8); hold('search', 'm_documents_check', 6, 10); hold('write', 'm_documents_note', 6, 10); hold('glass', 'm_drink_idle', 6, 8)
    hold('work', 'm_work_mid', 6, 12); hold('table', 'm_work_table', 6, 12); hold('bag', 'm_hold_bag_idle', 6, 8)
    # ---- seated
    hold('sit', 'm_sit_chair_idle_neutral_01', 8, 8, 1, keep=.3); hold('sitRelax', 'm_sit_chair_idle_relaxed_01', 8, 8, 1, keep=.3); hold('sitNervous', 'm_sit_chair_idle_nervous_01', 8, 10, keep=.3)
    hold('sitTable', 'm_sit_table_idle_neutral_01', 8, 8, 1, keep=.3); hold('sitThink', 'm_sit_table_gestic_thoughtful', 8, 8, keep=.3)
    hold('f.sit', 'f_sit_chair_idle_neutral_01', 8, 8, 1, keep=.3); hold('f.sitTable', 'f_sit_table_idle_neutral_01', 8, 8, 1, keep=.3)
    put('sitTalk', centre(U1.clip('Sitting_Talking_Loop')), 12, True); put('drive', centre(U1.clip('Driving_Loop')), 10, True)
    put('arms', centre(U2.clip('Idle_FoldArms_Loop')), 10, True); put('rail', centre(U2.clip('Idle_Rail_Loop')), 10, True)
    put('sneakIdle', centre(U1.clip('Crouch_Idle_Loop')), 10, True); put('guard', centre(U1.clip('Pistol_Idle_Loop')), 10, True)
    put('brawl', centre(U1.clip('Sword_Idle')), 12, True); put('aim', centre(U1.clip('Pistol_Aim_Neutral')), 10, True)
    hold('kneel', U1.clip('Fixing_Kneeling'), 2.8, 12, 1.2, face=False, fold=.5); put('zombie', centre(U2.clip('Zombie_Idle_Loop')), 12, True)
    put('jump', centre(U1.clip('Jump_Loop')), 10, True); put('uDance', centre(U1.clip('Dance_Loop')), 20, True); put('no', centre(U2.clip('Idle_No_Loop')), 15, True)
    # ---- one-offs
    once('shrug', 'm_gestic_shrug_01'); once('wave', 'm_wave_01'); once('lookAround', 'm_idle_look_around_01', fps=12); once('scratch', 'm_idle_scratch_head_01', fps=12)
    once('touchFace', 'm_idle_touch_face_01', fps=12); once('cheer3', 'm_cheer_03', fps=20, keep=.5)
    for n, s, d in (('drink', 'm_drink_drinking', 4), ('knock', 'm_knock_door', 2.5), ('photo', 'm_take_picture', 4), ('door', 'm_try_door_inwards', 3), ('yawn', 'm_idle_yawn_01', 4)):
        c, a, b = active(s, d); once(n, c, a, b, 15)
    once('sitDown', 'm_sit_down_chair_01', anchor='last'); once('standUp', 'm_sit_stand_up_chair_01')
    for n, U, s, a, b in (('fall', U1, 'Death01', 0, None), ('hitChest', U1, 'Hit_Chest', 0, None), ('hitHead', U1, 'Hit_Head', 0, None), ('interact', U1, 'Interact', 0, None),
                          ('pick', U1, 'PickUp_Table', 0, None), ('jab', U1, 'Punch_Jab', 0, None), ('cross', U1, 'Punch_Cross', 0, None), ('swing', U1, 'Sword_Attack', 0, None),
                          ('jumpStart', U1, 'Jump_Start', 0, None), ('land', U1, 'Jump_Land', 0, None), ('roll', U1, 'Roll', 0, None), ('throw', U2, 'OverhandThrow', 0, None),
                          ('hook', U2, 'Melee_Hook', 0, None), ('hookRec', U2, 'Melee_Hook_Rec', 0, None), ('knockback', U2, 'Hit_Knockback', 0, None), ('consume', U2, 'Consume', 0, None),
                          ('harvest', U2, 'Farm_Harvest', 0, None), ('plant', U2, 'Farm_PlantSeed', 0, None), ('chest', U2, 'Chest_Open', 0, None), ('yes', U2, 'Yes', 0, None),
                          ('dash', U2, 'Shield_Dash_RM', 0, None), ('bash', U2, 'Shield_OneShot', 0, None), ('shoot', U1, 'Pistol_Shoot', 0, None), ('chop', U2, 'TreeChopping_Loop', 0, None),
                          ('slash', U2, 'Sword_Regular_C', 0, None), ('claw', U2, 'Zombie_Scratch', 0, None), ('break', U2, 'Idle_Shield_Break', 0, None)):
        once(n, U.clip(s), a, b, 24, face=False, keep=0. if n in ('dash', 'roll') else 1.)
    once('getUp', U2.clip('LayToIdle'), fps=24, face=False, anchor='last')

    pk = Pack(tracks=TRACKS, clips={}); Q, R, Cu, o = [], [], [], 0
    for n, (q, r, cu, m) in clips.items():
        pk.meta['clips'][n] = dict(o=o, n=len(q), **m); o += len(q)
        Q.append(np.round(q * 2047).astype(np.int16)); R.append(np.round(r * 4000).astype(np.int16)); Cu.append(np.round(cu * 31).astype(np.uint8))
        if '-v' in sys.argv: print(f'{n:14s} {len(q):4d} {m} root {r[0].round(2)} {r[-1].round(2)} curl {cu.mean(0).round(2)}')
    Q = np.concatenate(Q)
    # stored track by track so that deltas stay small
    pk.add('q', Q.transpose(1, 2, 0).reshape(-1, 1), 'i2', 1); pk.add('r', np.concatenate(R), 'i2', 3); pk.add('c', np.concatenate(Cu), 'u1')
    print(len(clips), 'clips', o, 'frames', pk.save('anims.bin') // 1024, 'K')
