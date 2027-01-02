"""Retargets Quaternius Universal Animation Library 1 and 2 (CC0) onto the shared rig."""
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from mocap import Ual, Clip, TRACKS, to_local
from mh import SRC
from pack import Pack

U1 = Ual(f'{SRC}/ual1.glb'); U2 = Ual(f'{SRC}/ual2.glb')
CLIPS = [  # name, source, loop, keep, t0, t1
    ('idle', 'Idle_Loop', 1, .3), ('talk', 'Idle_Talking_Loop', 1, .3), ('walk', 'Walk_Loop', 1, 1), ('march', 'Walk_Formal_Loop', 1, 1),
    ('jog', 'Jog_Fwd_Loop', 1, 1), ('run', 'Sprint_Loop', 1, 1), ('sit', 'Sitting_Idle_Loop', 1, 1), ('sittalk', 'Sitting_Talking_Loop', 1, 1),
    ('interact', 'Interact', 0, 1), ('pickup', 'PickUp_Table', 0, 1), ('kneel', 'Fixing_Kneeling', 1, .5, 0, 3), ('crouch', 'Crouch_Idle_Loop', 1, .5),
    ('sneak', 'Crouch_Fwd_Loop', 1, 1), ('push', 'Push_Loop', 1, 1), ('reach', 'Spell_Simple_Idle_Loop', 1, .5), ('cast', 'Spell_Simple_Shoot', 0, 1),
    ('hit', 'Hit_Chest', 0, 1), ('punch', 'Punch_Cross', 0, 1), ('fall', 'Death01', 0, 1, 0.3), ('getup', 'LayToIdle', 0, 1), ('knock', 'Hit_Knockback', 0, .6),
    ('fold', 'Idle_FoldArms_Loop', 1, .3), ('no', 'Idle_No_Loop', 1, .3), ('yes', 'Yes', 0, .5), ('phone', 'Idle_TalkingPhone_Loop', 1, .3),
    ('eat', 'Consume', 0, .5), ('carry', 'Walk_Carry_Loop', 1, 1), ('throw', 'OverhandThrow', 0, 1), ('dance', 'Dance_Loop', 1, 1),
    ('jump', 'Jump_Loop', 1, 1), ('ride', 'Driving_Loop', 1, 1), ('stagger', 'Idle_Shield_Break', 0, .6), ('lunge', 'Shield_Dash', 0, .6),
    ('call', 'Idle_Rail_Call', 0, .5), ('lean', 'Idle_Rail_Loop', 1, .5), ('swim', 'Swim_Idle_Loop', 1, 1), ('shamble', 'Zombie_Walk_Fwd_Loop', 1, 1),
    ('slump', 'Zombie_Idle_Loop', 1, .5), ('work', 'Farm_Harvest', 1, .5), ('hold', 'Idle_Torch_Loop', 1, .3),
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


pk = Pack(kind='anims', tracks=TRACKS, clips={}); qs, rs, off = [], [], 0
for name, src, loop, keep, *cut in CLIPS:
    lib = U1 if src in U1.anims else U2
    c = lib.clip(src, 24)
    if cut: c = c.cut(int(cut[0] * c.fps), int(cut[1] * c.fps) if len(cut) > 1 else len(c))
    c = Clip(c.W, c.root * [keep, 1, keep if keep >= 1 else min(keep, .5)], c.P, c.fps)
    if loop: c = loopify(c) if len(cut) > 1 else c.cut(0, len(c) - 1)
    L = to_local(c.W); q = np.stack([Rot.from_matrix(L[b]).as_quat() for b in TRACKS], 1)
    for f in range(1, len(q)): q[f][(q[f] * q[f - 1]).sum(1) < 0] *= -1
    qs.append(np.round(q * 32767).astype(np.int16)); rs.append(c.root.astype(np.float32))
    pk.meta['clips'][name] = dict(start=off, frames=len(c), fps=c.fps, loop=bool(loop)); off += len(c)
    if name in ('sit', 'fall', 'idle', 'walk', 'ride'): print(name, c.root[0].round(2), c.root[-1].round(2))
pk.add('rot', np.concatenate(qs)); pk.add('root', np.concatenate(rs)); pk.save('anims.bin')
