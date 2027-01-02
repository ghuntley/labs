"""Retargets Quaternius Universal Animation Library 1 and 2 (CC0) into anims.slk,
and keys a few extra clips (spear thrust, flight, bridge carry) on top."""
import os, sys
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d
from mocap import Ual, Clip, TRACKS, to_local
from rig import PARENT, swing, rot, norm
from pack import Pack
from gestures import gestures

SRC = os.environ.get('SL_SRC', '/tmp/src')
OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/stormlight/assets'
U1, U2 = Ual(f'{SRC}/ual1.glb'), Ual(f'{SRC}/ual2.glb')
clips = {}
BASE = np.array([0.0, 0.0, -0.09])


def cat(*cs):
    return Clip({k: np.concatenate([c.W[k] for c in cs]) for k in cs[0].W}, np.concatenate([c.root for c in cs]),
                {k: np.concatenate([c.P[k] for c in cs]) for k in cs[0].P}, cs[0].fps)


def add(name, c, loop=False, hit=None, keep=0.25, t0=0, t1=None):
    if isinstance(c, tuple): c = c[0].clip(c[1])
    a = int(t0 * c.fps); b = len(c) if t1 is None else int(t1 * c.fps)
    c = c.cut(a, b)
    r = c.root.copy()
    if loop:
        r[:, [0, 2]] = (r[:, [0, 2]] - r[:, [0, 2]].mean(0)) * keep + BASE[[0, 2]]
        c = Clip(c.W, r, c.P, c.fps).cut(0, len(c) - 1)
    else:
        drift = gaussian_filter1d(r[:, [0, 2]], 4, axis=0, mode='nearest')
        r[:, [0, 2]] = (r[:, [0, 2]] - drift) * keep + BASE[[0, 2]]
        c = Clip(c.W, r, c.P, c.fps)
    clips[name] = dict(c=c, loop=loop, hit=hit)
    return c


def kids(b):
    out = [b]
    for k in TRACKS:
        if PARENT[k] in out: out.append(k)
    return out


def copy(c): return Clip({k: v.copy() for k, v in c.W.items()}, c.root.copy(), {k: v.copy() for k, v in c.P.items()}, c.fps)


def turn(c, b, R):
    """Rotate bone b and its descendants about b's joint. R: (3,3) or (F,3,3)."""
    R = np.broadcast_to(R, (len(c), 3, 3)); o = c.P[b].copy()
    for k in kids(b):
        c.W[k] = R @ c.W[k]; c.P[k] = o + np.einsum('fij,fj->fi', R, c.P[k] - o)


def aim(c, b, child, d):
    """Point bone b (toward child) along direction d, per frame."""
    d = np.broadcast_to(d, (len(c), 3))
    R = np.array([swing(c.P[child][i] - c.P[b][i], d[i]) for i in range(len(c))])
    turn(c, b, R)


def hold(c, axis, n=None):
    """Orient the right hand so a gripped shaft (+Z in T-pose) points along axis."""
    axis = np.broadcast_to(axis, (len(c), 3))
    cur = c.W['handR'] @ np.array([0, 0, 1.])
    turn(c, 'handR', np.array([swing(cur[i], axis[i]) for i in range(len(c))]))


def still(c, n, f=0):
    return Clip({k: np.repeat(v[f:f + 1], n, 0) for k, v in c.W.items()}, np.repeat(c.root[f:f + 1], n, 0), {k: np.repeat(v[f:f + 1], n, 0) for k, v in c.P.items()}, c.fps)


def ease(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def lerp(a, b, t): return np.asarray(a, float) * (1 - t[:, None]) + np.asarray(b, float) * t[:, None]
def rx(deg): return Rot.from_euler('x', np.asarray(deg)[:, None], degrees=True).as_matrix()
def ry(deg): return Rot.from_euler('y', np.asarray(deg)[:, None], degrees=True).as_matrix()


def spear_pose(c, t):
    """Two-handed spear grip; t=0 guard, t=1 full thrust."""
    turn(c, 'spine', ry(-25 + 30 * t)); turn(c, 'neck', ry(20 - 25 * t))
    turn(c, 'chest', rx(4 + 14 * t))
    aim(c, 'upperArmR', 'foreArmR', lerp([-0.45, -0.75, -0.45], [-0.25, -0.45, 0.85], t))
    aim(c, 'foreArmR', 'handR', lerp([0.15, 0.05, 1], [0.25, 0.1, 1], t))
    aim(c, 'upperArmL', 'foreArmL', lerp([0.25, -0.7, 0.65], [0.1, -0.35, 0.95], t))
    aim(c, 'foreArmL', 'handL', lerp([-0.55, 0.15, 0.85], [-0.3, 0.05, 1], t))
    hold(c, norm(c.P['handL'] - c.P['handR']))
    return c


def build():
    L = lambda n, lib, s, **k: add(n, (lib, s), loop=True, **k)
    L('idle', U1, 'Idle_Loop'); L('talk', U1, 'Idle_Talking_Loop'); L('walk', U1, 'Walk_Loop'); L('stroll', U1, 'Walk_Formal_Loop')
    L('jog', U1, 'Jog_Fwd_Loop'); L('run', U1, 'Sprint_Loop'); L('crouch', U1, 'Crouch_Idle_Loop'); L('sneak', U1, 'Crouch_Fwd_Loop')
    L('guard', U1, 'Sword_Idle'); L('fold', U2, 'Idle_FoldArms_Loop'); L('sit', U1, 'Sitting_Idle_Loop'); L('sitTalk', U1, 'Sitting_Talking_Loop')
    L('channel', U1, 'Spell_Simple_Idle_Loop'); L('fall', U1, 'Jump_Loop'); L('hover', U1, 'Swim_Idle_Loop'); L('slide', U2, 'Slide_Loop')
    L('carry', U2, 'Walk_Carry_Loop'); L('push', U1, 'Push_Loop'); L('dance', U1, 'Dance_Loop'); L('work', U2, 'TreeChopping_Loop')
    L('lurk', U2, 'Zombie_Idle_Loop'); L('shamble', U2, 'Zombie_Walk_Fwd_Loop'); L('lantern', U2, 'Idle_Lantern_Loop')
    k = U1.clip('Fixing_Kneeling'); low = np.where(k.root[:, 1] < k.root[:, 1].min() + 0.08)[0]
    add('kneel', k.cut(low[0] + 5, low[-1] - 5), loop=True)
    add('slash1', cat(U2.clip('Sword_Regular_A'), U2.clip('Sword_Regular_A_Rec').cut(1, 14)), hit=0.23)
    add('slash2', cat(U2.clip('Sword_Regular_B'), U2.clip('Sword_Regular_B_Rec').cut(1, 14)), hit=0.23)
    add('slash3', (U2, 'Sword_Regular_C'), hit=0.45, t0=0.2, t1=1.4)
    add('heavy', (U1, 'Sword_Attack'), hit=0.27, t0=0.15, t1=1.1)
    add('lunge', (U2, 'Sword_Dash_RM'), hit=0.25, t0=0.05, t1=1.0)
    add('block', (U2, 'Sword_Block'), hit=0.15, t1=0.9)
    add('punch', (U1, 'Punch_Cross'), hit=0.25, t1=0.7); add('jab', (U1, 'Punch_Jab'), hit=0.2, t1=0.6)
    add('claw', (U2, 'Zombie_Scratch'), hit=0.4, t0=0.2, t1=1.2)
    add('cast', (U1, 'Spell_Simple_Shoot'), hit=0.1); add('throw', (U2, 'OverhandThrow'), hit=0.25, t0=0.12, t1=0.9)
    add('hit1', (U1, 'Hit_Chest')); add('hit2', (U1, 'Hit_Head')); add('stagger', (U2, 'Idle_Shield_Break'))
    add('down', (U2, 'Hit_Knockback'), keep=0.5); add('getup', (U2, 'LayToIdle')); add('death', (U1, 'Death01'), t0=0.4, keep=0.5)
    add('roll', (U1, 'Roll'), t0=0.05, t1=1.1); add('jump', (U1, 'Jump_Start'), t1=0.6); add('land', (U1, 'Jump_Land'), t1=0.6)
    add('interact', (U1, 'Interact'), t1=1.4); add('pickup', (U1, 'PickUp_Table')); add('drink', (U2, 'Consume')); add('nod', (U2, 'Yes'), t1=1.5)
    add('gather', (U2, 'Farm_Harvest'), t0=0.6, t1=1.9)

    # Keyed extras.
    g = U1.clip('Sword_Idle')
    add('spearGuard', spear_pose(copy(g), np.zeros(len(g)) + 0.1), loop=True)
    n = 22; t = np.arange(n) / 30; s = ease((t - 0.08) / 0.1) * (1 - ease((t - 0.3) / 0.35))
    c = spear_pose(still(g, n), s); c.root[:, 2] += s * 0.25; add('thrust', c, hit=0.18, keep=1)
    # Flight: body stretched, arms swept back. The runtime pitches the whole figure.
    h = copy(U1.clip('Jump_Loop')); n = len(h); w = np.sin(np.arange(n) / n * 2 * np.pi)
    for sd, sg in (('L', 1), ('R', -1)):
        aim(h, 'upperArm' + sd, 'foreArm' + sd, np.stack([sg * 0.35 + 0 * w, -0.9 + 0 * w, -0.3 + 0.06 * w], 1))
        aim(h, 'foreArm' + sd, 'hand' + sd, [sg * 0.25, -0.95, -0.2])
        aim(h, 'thigh' + sd, 'shin' + sd, [sg * 0.08, -1, -0.05 if sg > 0 else 0.15])
        aim(h, 'shin' + sd, 'foot' + sd, [sg * 0.05, -1, -0.15 if sg > 0 else -0.35])
        aim(h, 'foot' + sd, 'toe' + sd, [0, -0.8, 0.6])
    turn(h, 'neck', rot([1, 0, 0], -30)); turn(h, 'head', rot([1, 0, 0], -25))
    add('fly', h, loop=True)
    # Bridge carry: jog with both arms raised to the shoulder poles.
    b = copy(U1.clip('Jog_Fwd_Loop'))
    for sd, sg in (('L', 1), ('R', -1)):
        aim(b, 'upperArm' + sd, 'foreArm' + sd, [sg * 0.8, 0.1, 0.55]); aim(b, 'foreArm' + sd, 'hand' + sd, [sg * 0.1, 1, 0.15])
    add('shoulder', b, loop=True)
    # Oath: gathered inward, then flung open, the right hand reaching highest, and held trembling.
    n = 90; f = np.arange(n); t = ease((f - 4) / 16); t = t + 0.08 * np.sin(np.clip((f - 14) / 14, 0, 1) * np.pi)
    w = np.sin(f / 30 * 5) * ease((f - 20) / 10); br = np.sin(f / 30 * 2.2)
    o = still(U1.clip('Idle_Loop'), n)
    turn(o, 'spine', rx(8 - 14 * t + br)); turn(o, 'chest', rx(10 - 20 * t)); turn(o, 'chest', ry(-8 * t)); turn(o, 'head', rx(14 - 30 * t))
    for sd, sg, up, fo in (('L', 1, [0.75, -0.35, 0.35], [0.8, 0.15, 0.6]), ('R', -1, [-0.6, 0.55, 0.5], [-0.3, 0.95, 0.35])):
        aim(o, 'upperArm' + sd, 'foreArm' + sd, lerp([sg * 0.3, -0.85, 0.45], up, t) + np.stack([0 * w, 0.04 * w, 0 * w], 1))
        aim(o, 'foreArm' + sd, 'hand' + sd, lerp([-sg * 0.75, 0.35, 0.55], fo, t) + np.stack([0.03 * w, 0.05 * w, 0 * w], 1))
    add('oath', o)
    # Flung into the air: limbs windmill out of step.
    n = 31; ph = np.arange(n) / 30 * 2 * np.pi; c = still(U1.clip('Jump_Loop'), n)
    turn(c, 'chest', rx(10 * np.sin(ph))); turn(c, 'spine', ry(14 * np.cos(ph)))
    for sd, sg in (('L', 1), ('R', -1)):
        s, k = np.sin(ph + (0 if sg > 0 else 2.4)), np.cos(ph + (0 if sg > 0 else 2.4))
        aim(c, 'upperArm' + sd, 'foreArm' + sd, np.stack([sg * 0.8 + 0 * s, 0.2 + 0.6 * s, 0.2 + 0.6 * k], 1))
        aim(c, 'foreArm' + sd, 'hand' + sd, np.stack([sg * 0.4 + 0 * s, 0.6 + 0.6 * np.sin(ph + sg - 0.8), 0.5 + 0.5 * k], 1))
        aim(c, 'thigh' + sd, 'shin' + sd, np.stack([sg * 0.25 + 0 * s, -0.9 + 0 * s, 0.3 + 0.55 * sg * np.sin(ph)], 1))
        aim(c, 'shin' + sd, 'foot' + sd, np.stack([sg * 0.15 + 0 * s, -0.9 + 0 * s, -0.4 + 0.4 * sg * np.cos(ph)], 1))
    add('flail', c, loop=True)
    # Slow, looping ways of standing and speaking need few frames.
    for name, c in gestures(U1.clip('Idle_Loop'), U2.clip('Idle_FoldArms_Loop')).items():
        c = c.resample((len(c) - 1) // 2 + 1); c.fps = 15; add(name, c, loop=True)


def save():
    pk = Pack(kind='anims', tracks=TRACKS, clips={})
    qs, rs, off = [], [], 0
    for n, d in clips.items():
        c = d['c']; L = to_local(c.W)
        q = np.stack([Rot.from_matrix(L[b]).as_quat() for b in TRACKS], 1)
        for f in range(1, len(q)):
            flip = (q[f] * q[f - 1]).sum(1) < 0; q[f][flip] *= -1
        qs.append(np.round(q * 32767).astype(np.int16)); rs.append(np.round(c.root * 8000).astype(np.int16))
        m = dict(start=off, frames=len(c), fps=c.fps, loop=d['loop'])
        if d['hit'] is not None: m['hit'] = d['hit']
        pk.meta['clips'][n] = m; off += len(c)
    pk.add('rot', np.concatenate(qs)); pk.add('root', np.concatenate(rs))
    pk.save(f'{OUT}/anims.slk')


if __name__ == '__main__':
    build(); save()
