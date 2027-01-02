"""Retargets Quaternius Universal Animation Library 1 and 2 (CC0) into anims.bin,
with everyday posture for conversation from poise.py."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from mocap import Ual, TRACKS, to_local
from pack import Pack, SRC
import poise

U1 = Ual(f'{SRC}/ual1.glb'); U2 = Ual(f'{SRC}/ual2.glb')
CLIPS = [  # name, lib, source, loop
    ('ready', 1, 'Idle_Loop', 1), ('walk', 1, 'Walk_Formal_Loop', 1),
    ('run', 1, 'Jog_Fwd_Loop', 1), ('dance', 1, 'Dance_Loop', 1),
    ('aim', 1, 'Pistol_Aim_Neutral', 1), ('shoot', 1, 'Pistol_Shoot', 0), ('punch', 1, 'Punch_Cross', 0),
    ('hit', 1, 'Hit_Chest', 0), ('die', 1, 'Death01', 0), ('guard', 1, 'Sword_Idle', 1),
    ('call', 2, 'Idle_Rail_Call', 0), ('slash', 2, 'Sword_Regular_A', 0), ('rise', 2, 'LayToIdle', 0),
]
pk = Pack(tracks=TRACKS, clips={})
qs, rs, off = [], [], 0
FPS = 20


def add(name, c, loop, root):
    global off
    L = to_local(c.W)
    q = np.stack([Rot.from_matrix(L[b]).as_quat() for b in TRACKS], 1)
    for f in range(1, len(q)):
        flip = (q[f] * q[f - 1]).sum(1) < 0; q[f][flip] *= -1
    qs.append(np.round(q * 32767).astype(np.int16)); rs.append(root.astype(np.float32))
    pk.meta['clips'][name] = dict(start=off, frames=len(c), fps=c.fps, loop=bool(loop)); off += len(c)
    print(name, len(c), root[0].round(2))


for name, lib, src, loop in CLIPS:
    c = (U1 if lib == 1 else U2).clip(src, FPS)
    if loop and len(c) > 2: c = c.cut(0, len(c) - 1)
    if name == 'walk':  # stand taller
        fix = {b: poise.part(Rot.from_matrix(c.W[b]).mean().as_matrix().T, .6) for b in poise.UPPER}
        D = fix['upperChest']
        for b in poise.UPPER: c.W[b] = fix[b] @ c.W[b]
        for b in poise.ARMS: c.W[b] = D @ c.W[b]
    root = c.root.copy(); root[:, [0, 2]] *= 0.5
    if name in ('die', 'rise'): root[:, 1] += 0.06 * (1 - root[:, 1])  # keep the body out of the floor
    add(name, c, loop, root)
for name, (c, loop) in poise.clips(U1, U2).items(): add(name, c, loop, c.root)
pk.add('rot', np.concatenate(qs)); pk.add('root', np.concatenate(rs))
pk.save('anims.bin')
