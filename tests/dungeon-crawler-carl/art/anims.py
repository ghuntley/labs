"""Retargets motion capture into anims.bin.

Sources:
  Open Motion Project by ACCAD / The Ohio State University (CC BY 3.0), Male2_bvh.zip
  Quaternius Universal Animation Library 1 and 2 (CC0)
"""
import sys, os
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d
from mocap import Accad, Ual, Clip, TRACKS, to_local
from mh import SRC
from pack import Pack
from rig import PARENT, norm, swing, rot

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/dungeon-crawler-carl/assets')
A = Accad(f'{SRC}/accad'); U1 = Ual(f'{SRC}/ual1.glb'); U2 = Ual(f'{SRC}/ual2.glb')
clips = {}


def facing(c, f=0):
    d = c.W['head'][f] @ [0, 0, 1.]; h = c.W['upperChest'][f] @ [0, 0, 1.]
    d = d + h * 0.5
    return np.arctan2(d[0], d[2])


def inplace(c, keep=0.3, anchor=None):
    r = c.root.copy()
    drift = gaussian_filter1d(r[:, [0, 2]], 6, axis=0, mode='nearest')
    r[:, [0, 2]] = (r[:, [0, 2]] - drift) * keep + np.clip(drift - drift[0 if anchor is None else anchor], -0.3, 0.3) * keep * 0.5
    return Clip(c.W, r, c.P, c.fps)


def add(name, c, hit=None, loop=False, limb=None):
    clips[name] = dict(c=c, hit=hit, loop=loop, limb=limb)


def strike(name, src, limb, pre=0.28, post=0.4, mode='reach', mirror=False, amp=1.0, keep=0.5, rush=1.0):
    """Cut one strike out of a mocap take, centred on the moment of contact, aimed down +Z."""
    c = A.clip(src)
    if mirror: c = c.mirror(); limb = limb[:-1] + ('L' if limb[-1] == 'R' else 'R')
    rel = c.P[limb] - c.P['hips']
    vel = np.linalg.norm(np.gradient(gaussian_filter1d(rel, 1, axis=0), axis=0), axis=1) * c.fps
    flat = np.linalg.norm(rel[:, [0, 2]], axis=1)
    score = flat + (rel[:, 1] * 0.5 if 'foot' in limb else 0)
    if mode == 'peak': hit = int(np.argmax(score))
    elif mode == 'rise': hit = int(np.argmax(rel[:, 1])) - 1
    else:
        # contact = peak of the score shortly after the fastest motion
        pk = int(np.argmax(vel)); lo, hi = max(0, pk - 3), min(len(c), pk + 12)
        hit = lo + int(np.argmax(score[lo:hi])) if mode != 'speed' else min(len(c) - 1, pk + 2)

    d = rel[hit]
    ang = np.arctan2(d[0], d[2]) if mode in ('reach', 'peak') or 'Hook' in src or 'Backfist' in src else facing(c, max(0, hit - 10))
    c = c.yaw(-ang)
    a, b = max(0, hit - int(pre * c.fps)), hit + int(post * c.fps)
    cc = inplace(c.cut(a, b), keep, hit - a)
    if amp != 1.0: cc = exaggerate(cc, hit - a, amp)
    if rush != 1.0:  # a quicker wind-up
        h = hit - a; m = max(3, int(h / rush)); x, y = cc.cut(0, h + 1).resample(m + 1).cut(0, m), cc.cut(h, len(cc))
        cc = Clip({k: np.concatenate([x.W[k], y.W[k]]) for k in TRACKS}, np.concatenate([x.root, y.root]), {k: np.concatenate([x.P[k], y.P[k]]) for k in TRACKS}, cc.fps); a = hit - m
    add(name, cc, (hit - a) / c.fps, limb=limb)
    return cc


UPPER = ['spine', 'chest', 'upperChest', 'neck', 'head', 'shoulderL', 'upperArmL', 'foreArmL', 'handL', 'shoulderR', 'upperArmR', 'foreArmR', 'handR']


def exaggerate(c, hit, k):
    """Push the upper body further from its opening pose around the moment of contact."""
    L = to_local(c.W); n = len(c); t = np.arange(n)
    w = np.exp(-((t - hit) / (0.16 * c.fps)) ** 2) * (k - 1)
    out = {}
    for b in TRACKS:
        M = L[b]
        if b in UPPER and b not in ('neck', 'head'):
            d = Rot.from_matrix(M @ M[0].T).as_rotvec()
            M = Rot.from_rotvec(d * (1 + w[:, None])).as_matrix() @ M[0]
        out[b] = M if PARENT[b] is None else out[PARENT[b]] @ M
    return Clip(out, c.root, c.P, c.fps)


def ease(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)


def track(keys, t):
    """Piecewise eased curve through (time, value) keys."""
    for (t0, v0, *_), (t1, v1, *e) in zip(keys, keys[1:]):
        if t <= t1:
            u = np.clip((t - t0) / max(t1 - t0, 1e-6), 0, 1)
            u = u * u if e and e[0] == 'in' else 1 - (1 - u) ** 2 if e and e[0] == 'out' else ease(u)
            return np.asarray(v0, float) * (1 - u) + np.asarray(v1, float) * u
    return np.asarray(keys[-1][1], float)


def ik(hip, target, l1, l2, pole):
    d = target - hip; L = np.clip(np.linalg.norm(d), 0.05, (l1 + l2) * 0.995); u = norm(d)
    a = (l1 * l1 + L * L - l2 * l2) / (2 * L); h = np.sqrt(max(l1 * l1 - a * a, 0))
    side = norm(pole - u * np.dot(pole, u))
    return hip + u * a + side * h, hip + u * L


def stomp(name='stomp'):
    """Carl's signature: the knee comes up high and the heel is driven into the floor."""
    base = clips['stance']['c']; f0 = 0; fps = 30; n = 25; hit = 0.36
    W0 = {b: base.W[b][f0] for b in TRACKS}; P0 = {b: base.P[b][f0] for b in TRACKS}; r0 = base.root[f0]
    ground = min(P0['footL'][1], P0['footR'][1])
    land = np.array([P0['hips'][0] - 0.12, ground, P0['hips'][2] + 0.42])
    up = np.array([P0['hips'][0] - 0.16, ground + 0.62, P0['hips'][2] + 0.38])
    feet = [(0, P0['footR']), (0.24, up, 'out'), (0.28, up + [0, 0.04, 0]), (hit, land, 'in'), (0.56, land), (0.68, (land + P0['footR']) / 2 + [0, 0.1, 0]), (0.8, P0['footR'])]
    lift = [(0, 0), (0.26, 1, 'out'), (hit, 0, 'in'), (0.8, 0)]
    drop = [(0, 0), (0.27, 0), (hit + 0.03, 1, 'in'), (0.5, 0.9), (0.8, 0)]
    W = {b: [] for b in TRACKS}; R = []; P = {b: [] for b in TRACKS}
    for i in range(n):
        t = i / fps; u, k = float(track(lift, t)), float(track(drop, t))
        shift = np.array([0.06 * u, 0.05 * u - 0.17 * k, 0.14 * k + 0.03 * u])
        lean = -12 * u + 24 * k
        w = dict(W0)
        for b, share in (('spine', 0.4), ('chest', 0.7), ('upperChest', 1.0)): w[b] = rot([1, 0, 0], lean * share) @ W0[b]
        for b in ('neck', 'head'): w[b] = rot([1, 0, 0], lean * 0.6 + 14 * k) @ W0[b]
        for s, sg in (('L', 1), ('R', -1)):
            # arms flare out for balance, then drive down with the heel
            M = rot([0, 0, 1], sg * (26 * u + 14 * k)) @ rot([1, 0, 0], lean - 15 * u + 25 * k)
            w['shoulder' + s] = rot([1, 0, 0], lean) @ W0['shoulder' + s]
            for b in ('upperArm', 'foreArm', 'hand'): w[b + s] = M @ W0[b + s]
        for s in 'LR':
            hip = P0['thigh' + s] + shift; l1 = np.linalg.norm(P0['shin' + s] - P0['thigh' + s]); l2 = np.linalg.norm(P0['foot' + s] - P0['shin' + s])
            tgt = track(feet, t) if s == 'R' else P0['footL']
            knee, ank = ik(hip, tgt, l1, l2, np.array([-0.15 if s == 'R' else 0.3, 0.3, 1.0]))
            d1, d2 = P0['shin' + s] - P0['thigh' + s], P0['foot' + s] - P0['shin' + s]
            w['thigh' + s] = swing(d1, knee - hip) @ W0['thigh' + s]; w['shin' + s] = swing(d2, ank - knee) @ W0['shin' + s]
            if s == 'R':
                for b in ('footR', 'toeR'): w[b] = rot([1, 0, 0], -18 * u) @ W0[b]
        for b in TRACKS: W[b].append(w[b]); P[b].append(land if b == 'footR' else P0[b])
        R.append(r0 + shift)
    add(name, Clip({b: np.array(v) for b, v in W.items()}, np.array(R), {b: np.array(v) for b, v in P.items()}, fps), hit, limb='footR')


def seg(name, src, t0=0, t1=None, loop=False, keep=0.3, face=None, hit=None, lib=None, mirror=False):
    c = (lib or A).clip(src)
    if mirror: c = c.mirror()
    n = len(c); a = int(t0 * c.fps); b = n if t1 is None else min(n, int(t1 * c.fps))
    c = c.cut(a, b)
    if lib is None: c = c.yaw(-(facing(c) if face is None else face))
    c = inplace(c, keep) if lib is None else Clip(c.W, c.root * [keep, 1, min(keep, 0.3)], c.P, c.fps)
    if loop and (lib is None or t1 is not None): c = loopify(c)
    elif loop: c = c.cut(0, len(c) - 1)
    add(name, c, hit, loop)
    return c


def loopify(c, k=8):
    """Cross-fade the tail into the head."""
    n = len(c); k = min(k, n // 3); W = {}
    for b, m in c.W.items():
        q = Rot.from_matrix(m).as_quat(); out = q[:n - k].copy()
        for i in range(k):
            t = i / k; x, y = q[n - k + i], q[i]
            if x @ y < 0: y = -y
            out[i] = x * (1 - t) + y * t
        W[b] = Rot.from_quat(out).as_matrix()
    r = c.root[:n - k].copy()
    for i in range(k): t = i / k; r[i] = c.root[n - k + i] * (1 - t) + c.root[i] * t
    return Clip(W, r, {b: p[:n - k] for b, p in c.P.items()}, c.fps)


def cat(name, srcs, lib, hit=None, keep=0.3, limb=None):
    cs = [lib.clip(n) for n in srcs]
    c = Clip({k: np.concatenate([x.W[k] for x in cs]) for k in TRACKS}, np.concatenate([x.root for x in cs]) * [keep, 1, min(keep, 0.3)],
             {k: np.concatenate([x.P[k] for x in cs]) for k in TRACKS}, cs[0].fps)
    add(name, c, hit, limb=limb)


def build():
    # --- strikes from motion capture
    strike('jab', 'E1_JabLeft', 'handL', 0.15, 0.3, 'peak')
    strike('cross', 'E4_CrossRight', 'handR', 0.18, 0.32, 'peak', amp=1.15)
    strike('hook', 'E5_HookLeft', 'handL', 0.2, 0.32, 'peak', amp=1.15)
    strike('hookR', 'E6_HookRight', 'handR', 0.2, 0.32, 'peak', amp=1.15)
    strike('uppercut', 'E8_UppercutRight', 'handR', 0.3, 0.4, 'rise', amp=1.5)

    strike('bodyCross', 'E14_BodyCrossRight', 'handR', 0.3, 0.4, 'peak', amp=1.4)
    strike('kick', 'G2_FrontKick', 'footR', 0.25, 0.4, 'peak')
    strike('pushKick', 'G18_PushKickRight', 'footR', 0.55, 0.45, 'peak', rush=1.8)
    strike('roundhouse', 'G15_RoundhouseBodyRight', 'footR', 0.28, 0.42, 'peak')

    strike('spinKick', 'G4_SpinningBackKick', 'footL', 0.45, 0.45)
    seg('stance', 'E8_Bounce', 1.0, 4.0, loop=True)
    stomp()
    seg('block', 'E17_BlockMiddleHigh', 0.25, 1.2, hit=0.3)
    seg('taunt', 'D11_ReadyToTaunt1ToReady', 1.6, 3.6)
    seg('victory', 'D10_Victory2', 0.9, 2.6)
    seg('look', 'A4_LookAround', 0.5, 6.0, loop=True)
    seg('lie', 'A9_Lie', 0.5, 3.0, loop=True)
    # --- hand-keyed game animation
    L = lambda n, s, lib=U1, **k: seg(n, s, loop=True, lib=lib, **k)
    L('idle', 'Idle_Loop'); L('talk', 'Idle_Talking_Loop'); L('run', 'Sprint_Loop', keep=1); L('jog', 'Jog_Fwd_Loop', keep=1); L('walk', 'Walk_Loop', keep=1)
    L('sneak', 'Crouch_Fwd_Loop', keep=1); L('crouch', 'Crouch_Idle_Loop'); L('sit', 'Sitting_Idle_Loop', keep=1); L('sitTalk', 'Sitting_Talking_Loop', keep=1)
    L('drive', 'Driving_Loop', keep=1); L('push', 'Push_Loop', keep=1); L('kneel', 'Fixing_Kneeling', t1=3); L('dance', 'Dance_Loop')
    L('armsCrossed', 'Idle_FoldArms_Loop', U2); L('no', 'Idle_No_Loop', U2); L('carry', 'Walk_Carry_Loop', U2, keep=1); L('fall', 'Jump_Loop', keep=1)
    L('swordIdle', 'Sword_Idle'); L('gunIdle', 'Pistol_Idle_Loop'); L('zombie', 'Zombie_Idle_Loop', U2); L('zombieWalk', 'Zombie_Walk_Fwd_Loop', U2, keep=1)
    L('channel', 'Spell_Simple_Idle_Loop'); L('work', 'TreeChopping_Loop', U2); L('torch', 'Idle_Torch_Loop')
    O = lambda n, s, lib=U1, **k: seg(n, s, lib=lib, **{'keep': 1, **k})
    O('hitHead', 'Hit_Head'); O('hitBody', 'Hit_Chest'); O('knockback', 'Hit_Knockback', U2, keep=0.5)
    O('death', 'Death01', t0=0.3); O('getup', 'LayToIdle', U2); O('roll', 'Roll', t0=0.1, t1=1.1)
    O('jump', 'Jump_Start', t1=0.6); O('land', 'Jump_Land', t1=0.6)
    O('cast', 'Spell_Simple_Shoot', hit=0.1); O('throw', 'OverhandThrow', U2, t0=0.1, t1=1.0, hit=0.25)
    O('interact', 'Interact', t0=0.2, t1=1.4, hit=0.5); O('pickup', 'PickUp_Table', hit=0.3); O('open', 'Chest_Open', U2, hit=0.6)
    O('drink', 'Consume', U2, hit=0.6); O('yes', 'Yes', U2, t1=1.5); O('shoot', 'Pistol_Shoot', hit=0.05)
    O('stagger', 'Idle_Shield_Break', U2); O('scratch', 'Zombie_Scratch', U2, t0=0.2, t1=1.4, hit=0.5)
    O('dash', 'Shield_Dash', U2, keep=0.3, hit=0.3); O('bash', 'Shield_OneShot', U2, hit=0.15)
    cat('swing', ['Sword_Regular_A', 'Sword_Regular_A_Rec'], U2, 0.25); cat('swing2', ['Sword_Regular_B', 'Sword_Regular_B_Rec'], U2, 0.28)
    O('heavy', 'Sword_Attack', t0=0.1, t1=1.2, hit=0.35, keep=0.3)
    cat('haymaker', ['Melee_Hook', 'Melee_Hook_Rec'], U2, 0.27, limb='handR')
    O('power', 'Punch_Cross', t1=0.8, hit=0.27); clips['power']['limb'] = 'handR'; clips['power']['c'] = exaggerate(clips['power']['c'], 8, 1.35)


def fix_limbs():
    """Some take names don't say which limb strikes; verify and report."""
    for n, d in clips.items():
        if d['limb'] and d['hit'] is not None:
            c = d['c']; f = min(len(c) - 1, int(round(d['hit'] * c.fps)))
            rel = c.P[d['limb']][f] - c.P['hips'][f]
            print(f"{n:12s} {d['limb']:6s} len {len(c)/c.fps:.2f} hit {d['hit']:.2f} reach {rel.round(2)}")


def save():
    pk = Pack(kind='anims', tracks=TRACKS, clips={})
    qs, rs, off = [], [], 0
    for n, d in clips.items():
        c = d['c']; L = to_local(c.W)
        q = np.stack([Rot.from_matrix(L[b]).as_quat() for b in TRACKS], 1)
        for f in range(1, len(q)):
            flip = (q[f] * q[f - 1]).sum(1) < 0; q[f][flip] *= -1
        qs.append(np.round(q * 32767).astype(np.int16)); rs.append(c.root.astype(np.float32))
        m = dict(start=off, frames=len(c), fps=round(c.fps, 3), loop=d['loop'])
        if d['hit'] is not None: m['hit'] = round(d['hit'], 3)
        if d['limb']: m['limb'] = d['limb']
        pk.meta['clips'][n] = m; off += len(c)
    pk.add('rot', np.concatenate(qs)); pk.add('root', np.concatenate(rs))
    os.makedirs(OUT, exist_ok=True); pk.save(f'{OUT}/anims.bin')


if __name__ == '__main__':
    build(); fix_limbs(); save()
