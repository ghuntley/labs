"""Retargets motion capture into anims.ffk.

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

OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/freeflow/engine/kit'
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


def strike(name, src, limb, pre=0.28, post=0.4, mode='reach', mirror=False):
    """Cut one strike out of a mocap take, centred on the moment of contact, aimed down +Z."""
    c = A.clip(src)
    if mirror: c = c.mirror(); limb = limb[:-1] + ('L' if limb[-1] == 'R' else 'R')
    rel = c.P[limb] - c.P['hips']
    vel = np.linalg.norm(np.gradient(gaussian_filter1d(c.P[limb], 1, axis=0), axis=0), axis=1) * c.fps
    if mode == 'reach': score = np.linalg.norm(rel[:, [0, 2]], axis=1) + (rel[:, 1] * 0.5 if 'foot' in limb else 0)
    elif mode == 'height': score = rel[:, 1]
    elif mode == 'speed': score = vel
    else: score = rel[:, 1]
    # contact = peak of the score shortly after the fastest motion
    pk = int(np.argmax(vel)); lo, hi = max(0, pk - 3), min(len(c), pk + 12)
    hit = lo + int(np.argmax(score[lo:hi])) if mode != 'speed' else min(len(c) - 1, pk + 2)
    if mode == 'drop': hit = min(len(c) - 1, int(np.argmax(score)) + 5)
    d = rel[hit]
    ang = np.arctan2(d[0], d[2]) if mode in ('reach', 'drop') or 'Hook' in src or 'Backfist' in src else facing(c, max(0, hit - 10))
    c = c.yaw(-ang)
    a, b = hit - int(pre * c.fps), hit + int(post * c.fps)
    cc = inplace(c.cut(a, b), 0.5, hit - max(0, a))
    add(name, cc, (hit - max(0, a)) / c.fps, limb=limb)
    return cc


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


def build():
    # --- strikes from motion capture
    strike('jab', 'E1_JabLeft', 'handL', 0.2, 0.3)
    strike('jabR', 'E2_JabRight', 'handR', 0.2, 0.3)
    strike('cross', 'E3_CrossLeft', 'handL', 0.25, 0.35)
    strike('hook', 'E5_HookLeft', 'handL', 0.25, 0.35, 'speed')
    strike('hookR', 'E6_HookRight', 'handR', 0.25, 0.35, 'speed')
    strike('uppercut', 'E8_UppercutRight', 'handR', 0.3, 0.4, 'speed')
    strike('uppercutL', 'E7_UppercutLeft', 'handL', 0.3, 0.4, 'speed')
    strike('bodyBlow', 'E14_BodyCrossRight', 'handR', 0.25, 0.35)
    strike('bodyHook', 'E9_BodyHookLeft', 'handL', 0.25, 0.35, 'speed')
    strike('backfist', 'E12_BackfistRight', 'handR', 0.25, 0.35, 'speed')
    strike('frontKick', 'G2_FrontKick', 'footR', 0.3, 0.4)
    strike('pushKick', 'G18_PushKickRight', 'footR', 0.3, 0.4)
    strike('roundhouse', 'G8_RoundhouseLeft', 'footL', 0.32, 0.45)
    strike('roundhouseR', 'G9_RoundhouseRightT2', 'footR', 0.32, 0.45)
    strike('lowRound', 'G15_RoundhouseBodyRight', 'footR', 0.3, 0.4)
    strike('sideKick', 'G1_SidekickLeadingLeft', 'footL', 0.3, 0.45)
    strike('sideKickR', 'G3_SidekickLeadingRight', 'footR', 0.3, 0.45)
    strike('spinKick', 'G4_SpinningBackKick', 'footL', 0.5, 0.45)
    strike('crescent', 'G20_ReverseSpinCrescentRight', 'footR', 0.5, 0.45)
    strike('axeKick', 'G6_AxeKick', 'footR', 0.45, 0.4, 'drop')
    strike('highKick', 'G16_DoubleKick', 'footR', 0.4, 0.45)
    strike('capoeira', 'G7_Capoeira', 'footL', 0.4, 0.45)
    strike('backKick', 'G5_BackKick', 'footR', 0.35, 0.4)
    # --- stances and reactions
    seg('stance', 'E8_Bounce', 1.0, 4.0, loop=True)
    seg('block', 'E17_BlockMiddleHigh', 0.25, 1.5, hit=0.3)
    seg('blockHigh', 'E13_BlockRightHigh', 0.35, 1.6, hit=0.35)
    seg('dodgeL', 'E9_SideStepLeft', 0.5, 1.5, keep=0.3)
    seg('dodgeR', 'E10_SideStepRight', 0.4, 1.4, keep=0.3)
    seg('duck', 'E21_DuckLeft', 0.8, 2.0, keep=0.5)
    seg('taunt', 'D11_ReadyToTaunt1ToReady', 1.5, 4.5)
    seg('victory', 'D9_Victory1', 0.8, 3.2)
    # --- hand-keyed game animation
    seg('idle', 'Idle_Loop', loop=True, lib=U1)
    seg('run', 'Sprint_Loop', loop=True, lib=U1, keep=1)
    seg('jog', 'Jog_Fwd_Loop', loop=True, lib=U1, keep=1)
    seg('walk', 'Walk_Loop', loop=True, lib=U1, keep=1)
    seg('crossR', 'Punch_Cross', 0.05, 0.75, lib=U1, hit=0.25, keep=1); clips['crossR']['limb'] = 'handR'
    seg('hitHead', 'Hit_Head', lib=U1, keep=1); seg('hitBody', 'Hit_Chest', lib=U1, keep=1)
    seg('knockback', 'Hit_Knockback', lib=U2, keep=0.5)
    seg('death', 'Death01', 0.3, lib=U1, keep=1)
    seg('getup', 'LayToIdle', lib=U2, keep=1)
    seg('roll', 'Roll', 0.1, 1.2, lib=U1, keep=1)
    seg('jump', 'NinjaJump_Start', lib=U2, keep=1); seg('fall', 'NinjaJump_Idle_Loop', loop=True, lib=U2, keep=1)
    seg('land', 'NinjaJump_Land', 0, 0.9, lib=U2, keep=1)
    seg('cast', 'Spell_Simple_Shoot', lib=U1, hit=0.1, keep=1)
    seg('throw', 'OverhandThrow', 0.1, 1.0, lib=U2, hit=0.25, keep=1)
    seg('armsCrossed', 'Idle_FoldArms_Loop', loop=True, lib=U2)
    seg('kneel', 'Fixing_Kneeling', 0, 3, loop=True, lib=U1)
    seg('stagger', 'Idle_Shield_Break', lib=U2, keep=1)
    seg('crouch', 'Crouch_Idle_Loop', loop=True, lib=U1)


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
    os.makedirs(OUT, exist_ok=True); pk.save(f'{OUT}/anims.ffk')


if __name__ == '__main__':
    build(); fix_limbs(); save()
