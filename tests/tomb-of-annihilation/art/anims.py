"""Retargets Quaternius Universal Animation Library 1 and 2 (CC0) onto the shared rig."""
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from mocap import Ual, Clip, TRACKS, to_local
from mh import SRC
from pack import Pack
from rig import align, norm, rot, swing

U1 = Ual(f'{SRC}/ual1.glb'); U2 = Ual(f'{SRC}/ual2.glb')
CLIPS = [  # name, source, loop, keep, t0, t1
    ('idle', 'Idle_Loop', 1, .3), ('talk', 'Idle_Talking_Loop', 1, .3), ('walk', 'Walk_Loop', 1, 1), ('jog', 'Jog_Fwd_Loop', 1, 1), ('run', 'Sprint_Loop', 1, 1),
    ('sit', 'Sitting_Idle_Loop', 1, 1), ('sittalk', 'Sitting_Talking_Loop', 1, 1), ('interact', 'Interact', 0, 1), ('pickup', 'PickUp_Table', 0, 1),
    ('kneel', 'Fixing_Kneeling', 1, .5, 0, 3), ('crouch', 'Crouch_Idle_Loop', 1, .5), ('sneak', 'Crouch_Fwd_Loop', 1, 1),
    ('reach', 'Spell_Simple_Idle_Loop', 1, .5), ('cast', 'Spell_Simple_Shoot', 0, 1), ('hit', 'Hit_Chest', 0, 1), ('hit2', 'Hit_Head', 0, 1),
    ('punch', 'Punch_Cross', 0, 1), ('fall', 'Death01', 0, 1, 0.3), ('getup', 'LayToIdle', 0, 1), ('knock', 'Hit_Knockback', 0, .6),
    ('fold', 'Idle_FoldArms_Loop', 1, .3), ('no', 'Idle_No_Loop', 1, .3), ('yes', 'Yes', 0, .5), ('eat', 'Consume', 0, .5),
    ('throw', 'OverhandThrow', 0, 1), ('dance', 'Dance_Loop', 1, 1), ('jump', 'Jump_Loop', 1, 1), ('roll', 'Roll', 0, .3),
    ('guard', 'Sword_Idle', 1, .3), ('slash', 'Sword_Attack', 0, .3), ('slash2', 'Sword_Regular_A', 0, .3), ('slash3', 'Sword_Regular_B', 0, .3),
    ('heavy', 'Sword_Regular_C', 0, .3), ('block', 'Sword_Block', 0, .3), ('shield', 'Idle_Shield_Loop', 1, .3), ('bash', 'Shield_OneShot', 0, .3),
    ('hook', 'Melee_Hook', 0, .3), ('shamble', 'Zombie_Walk_Fwd_Loop', 1, 1), ('slump', 'Zombie_Idle_Loop', 1, .5), ('claw', 'Zombie_Scratch', 0, .3),
    ('hold', 'Idle_Torch_Loop', 1, .3), ('chest', 'Chest_Open', 0, .5), ('fly', 'NinjaJump_Idle_Loop', 1, .3), ('shoot', 'Pistol_Shoot', 0, .3),
    ('climb', 'ClimbUp_1m', 0, .3),
]


def loopify(c, k=8):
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
    return Clip(W, r, {}, c.fps)


# The source clips stand in a wide, hunched fighting stance. These corrections give
# ordinary people an upright, relaxed posture and keep the motion of each clip.
TORSO = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']
mean = lambda M: Rot.from_matrix(M).mean().as_matrix()
part = lambda M, k: Rot.from_rotvec(Rot.from_matrix(M).as_rotvec() * k).as_matrix()
REF = U1.clip('Idle_Loop', 24)
BIAS = {b: mean(REF.W[b]) for b in TORSO}
BIAS['shoulderL'] = BIAS['shoulderR'] = BIAS['upperChest']
KEEP = {'hips': .2, 'spine': .2, 'chest': .3, 'upperChest': .3, 'neck': .3, 'head': .25, 'shoulderL': .3, 'shoulderR': .3}
FIX = {b: part(BIAS[b], KEEP[b]) @ BIAS[b].T for b in KEEP}
# leg geometry in hip heights, shared by the cast
HIP, THIGH, SHIN, ANKLE = np.array([.118, -.005, -.012]), .46, .46, .077
STANCE = {'L': (np.array([.125, ANKLE, .03]), 8), 'R': (np.array([-.135, ANKLE, -.05]), -12)}


def leg(hip, ankle, yaw):
    d = ankle - hip; L = min(np.linalg.norm(d), THIGH + SHIN - 1e-4); u = norm(d)
    a = (THIGH ** 2 + L ** 2 - SHIN ** 2) / (2 * L); h = np.sqrt(max(0, THIGH ** 2 - a ** 2))
    fwd = rot([0, 1, 0], yaw) @ [0, 0, 1.]; pole = norm(fwd - u * (fwd @ u))
    knee = hip + u * a + pole * h; t, s = norm(knee - hip), norm(hip + u * L - knee)
    hinge = norm(np.cross(t, -fwd)); h0 = np.cross([0, -1, 0.], [0, 0, -1.])
    T = align([0, -1, 0.], h0, t, hinge)
    return T, swing(t, s) @ T, rot([0, 1, 0], yaw)


def stand(c, loop, calm=()):
    """Square the body to the front, lift the chest and plant the feet under the hips."""
    W = {k: v.copy() for k, v in c.W.items()}; n = len(c)
    if loop and n < 100:  # two rounds, so a slow shift of weight fits inside the loop
        W = {k: np.concatenate([v, v]) for k, v in W.items()}; root = np.concatenate([c.root, c.root]); n *= 2
    else: root = c.root.copy()
    for b, F in FIX.items(): W[b] = F @ W[b]
    Y = rot([0, 1, 0], -Rot.from_matrix(BIAS['hips']).as_euler('YXZ', degrees=True)[0])
    for s, sg in (('L', 1), ('R', -1)):
        chain = [b + s for b in ('upperArm', 'foreArm', 'hand')]
        for b in chain: W[b] = Y @ W[b]
        if s in calm:  # arms hang beside the body
            ax = np.array([sg, 0, 0.])
            U = swing(mean(W[chain[0]]) @ ax, [sg * .25, -1, -.04])
            for b in chain: W[b] = U @ W[b]
            Fm = swing(mean(W[chain[1]]) @ ax, [sg * .16, -1, .22])
            for b in chain[1:]: W[b] = Fm @ W[b]
    ph = np.arange(n) / n * 2 * np.pi if loop else np.zeros(n)
    sway = np.sin(ph)
    base = root.mean(0) if loop else root[0]
    r = (root - base) * [.5, .5, .5] + [0, .993, 0]
    r[:, 0] += .012 * sway
    tilt = np.stack([rot([0, 0, 1], 1.2 * w) for w in sway]); back = np.stack([rot([0, 0, 1], -1.0 * w) for w in sway])
    W['hips'] = tilt @ W['hips']
    for b in ('chest', 'upperChest', 'neck', 'head', 'shoulderL', 'shoulderR'): W[b] = back @ W[b]
    for s, sg in (('L', 1), ('R', -1)):
        ankle, yaw = STANCE[s]
        hips = r + np.einsum('fij,j->fi', W['hips'], HIP * [sg, 1, 1])
        T, S, Fo = zip(*[leg(h, ankle, yaw) for h in hips])
        W['thigh' + s], W['shin' + s], W['foot' + s] = np.array(T), np.array(S), np.array(Fo)
        W['toe' + s] = W['foot' + s].copy()
    return Clip(W, r, {}, c.fps)


def lift(c, k):
    """Take some of the hunch out of the upper back."""
    W = dict(c.W); F = {}
    for b in ('chest', 'upperChest', 'neck', 'head'):
        pitch = Rot.from_matrix(mean(W[b])).as_euler('YXZ', degrees=True)[1]
        F[b] = rot([1, 0, 0], -pitch * k); W[b] = F[b] @ W[b]
    for s in 'LR': W['shoulder' + s] = F['upperChest'] @ W['shoulder' + s]
    return Clip(W, c.root, c.P, c.fps)


STAND = {'idle': 'LR', 'talk': '', 'fold': '', 'hold': 'R', 'no': 'LR', 'yes': 'R', 'eat': ''}
LIFT = {'walk': .5, 'sit': .45, 'sittalk': .45, 'jog': .2}

pk = Pack(kind='anims', tracks=TRACKS, clips={}); qs, rs, off = [], [], 0
for name, src, loop, keep, *cut in CLIPS:
    lib = U1 if src in U1.anims else U2
    c = lib.clip(src, 24)
    if cut: c = c.cut(int(cut[0] * c.fps), int(cut[1] * c.fps) if len(cut) > 1 else len(c))
    c = Clip(c.W, c.root * [keep, 1, keep if keep >= 1 else min(keep, .5)], c.P, c.fps)
    if loop: c = loopify(c) if len(cut) > 1 else c.cut(0, len(c) - 1)
    if name in STAND: c = stand(c, loop, STAND[name])
    if name in LIFT: c = lift(c, LIFT[name])
    L = to_local(c.W); q = np.stack([Rot.from_matrix(L[b]).as_quat() for b in TRACKS], 1)
    for f in range(1, len(q)): q[f][(q[f] * q[f - 1]).sum(1) < 0] *= -1
    qs.append(np.round(q * 32767).astype(np.int16)); rs.append(c.root.astype(np.float32))
    pk.meta['clips'][name] = dict(start=off, frames=len(c), fps=c.fps, loop=bool(loop)); off += len(c)
    print(name, round(len(c) / c.fps, 2))
pk.add('rot', np.concatenate(qs)); pk.add('root', np.concatenate(rs)); pk.save('anims.bin')
