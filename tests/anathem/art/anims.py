"""Retargets Quaternius Universal Animation Library 1 and 2 (CC0) clips to the shared rig."""
import os
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from mocap import Ual, Clip, TRACKS, to_local
from mh import SRC
from pack import Pack

OUT = os.environ.get('AN_OUT', '../../../games/anathem/assets')
U1 = Ual(f'{SRC}/ual1.glb'); U2 = Ual(f'{SRC}/ual2.glb')
CLIPS = [  # name, lib, source, loop, t0, t1
    ('idle', U1, 'Idle_Loop', 1), ('talk', U1, 'Idle_Talking_Loop', 1), ('walk', U1, 'Walk_Loop', 1), ('stroll', U1, 'Walk_Formal_Loop', 1),
    ('jog', U1, 'Jog_Fwd_Loop', 1), ('run', U1, 'Sprint_Loop', 1), ('interact', U1, 'Interact', 0), ('pickup', U1, 'PickUp_Table', 0),
    ('push', U1, 'Push_Loop', 1), ('kneel', U1, 'Fixing_Kneeling', 1), ('crouch', U1, 'Crouch_Idle_Loop', 1), ('sneak', U1, 'Crouch_Fwd_Loop', 1),
    ('cast', U1, 'Spell_Simple_Shoot', 0), ('channel', U1, 'Spell_Simple_Idle_Loop', 1), ('jab', U1, 'Punch_Jab', 0), ('cross', U1, 'Punch_Cross', 0),
    ('hit', U1, 'Hit_Chest', 0), ('hitHead', U1, 'Hit_Head', 0), ('fall', U1, 'Death01', 0), ('roll', U1, 'Roll', 0, 0.1, 1.2),
    ('float', U1, 'Swim_Idle_Loop', 1), ('swim', U1, 'Swim_Fwd_Loop', 1), ('dance', U1, 'Dance_Loop', 1), ('sit', U1, 'Sitting_Idle_Loop', 1),
    ('sitTalk', U1, 'Sitting_Talking_Loop', 1), ('torch', U1, 'Idle_Torch_Loop', 1), ('jump', U1, 'Jump_Loop', 1),
    ('arms', U2, 'Idle_FoldArms_Loop', 1), ('no', U2, 'Idle_No_Loop', 1), ('yes', U2, 'Yes', 0), ('hook', U2, 'Melee_Hook', 0),
    ('getup', U2, 'LayToIdle', 0), ('carry', U2, 'Walk_Carry_Loop', 1), ('harvest', U2, 'Farm_Harvest', 0),
    ('throw', U2, 'OverhandThrow', 0), ('guard', U2, 'Idle_Shield_Loop', 1), ('stagger', U2, 'Idle_Shield_Break', 0),
    ('lantern', U2, 'Idle_Lantern_Loop', 1), ('block', U2, 'Sword_Block', 0),
]
pk = Pack(kind='anims', tracks=TRACKS, clips={})
qs, rs, off = [], [], 0
for name, lib, src, loop, *cut in CLIPS:
    c = lib.clip(src, 30)
    if cut: c = c.cut(int(cut[0] * 30), int(cut[1] * 30))
    if loop: c = c.cut(0, len(c) - 1)
    # ground speed of locomotion: how fast the planted foot travels backward
    sp = 0
    if name in ('walk', 'stroll', 'jog', 'run', 'sneak', 'carry'):
        f = c.P['footL']; v = np.gradient(f[:, 2]) * 30; low = f[:, 1] < np.percentile(f[:, 1], 35)
        sp = float(-np.median(v[low]))
    r = c.root.copy(); r[:, [0, 2]] *= 0.5 if name not in ('fall', 'knock', 'getup') else 0.3
    # The mannequin's head hangs low in most clips; lift the gaze.
    lift = Rot.from_euler('x', -11 if lib is U1 else -9, degrees=True).as_matrix()
    c.W['head'] = c.W['head'] @ lift
    L = to_local(c.W)
    q = np.stack([Rot.from_matrix(L[b]).as_quat() for b in TRACKS], 1)
    for i in range(1, len(q)): q[i][(q[i] * q[i - 1]).sum(1) < 0] *= -1
    # keep 15 fps for long loops
    step = 2 if len(c) > 70 and loop else 1
    q, r = q[::step], r[::step]
    qs.append(np.round(q * 32767).astype(np.int16)); rs.append(r.astype(np.float32))
    pk.meta['clips'][name] = dict(start=off, frames=len(q), fps=30 / step, loop=bool(loop), speed=round(sp, 3)); off += len(q)
    print(name, len(q), round(sp, 2), r[0].round(2), (c.W['head'][0] @ [0, 0, 1.]).round(2))
pk.add('rot', np.concatenate(qs)); pk.add('root', np.concatenate(rs))
pk.save(f'{OUT}/anims.bin')
