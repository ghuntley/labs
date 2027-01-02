"""Builds the animation library: games/big-lebowski/assets/anims.bin and assets/anim/{m,f,x}.bin.

  python3 fetch.py
  blender -b --python dump_fbx.py -- /tmp/bl/src/anim/rbd 40 /tmp/bl/src/anim/rbref/*.fbx /tmp/bl/src/anim/rb/*.fbx
  python build.py [OUT_DIR]

anims.bin keeps every clip name the game has always had. anim/<sex>.bin (x for both) holds the performances the acting
layer draws on, named `<sex>.<kind>.<style>.<n>` and described in the pack's `bank`.
"""
import os, sys, json
import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d, uniform_filter1d
from scipy.signal import find_peaks
from motion import *
from encode import Writer

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '../../../../games/big-lebowski/assets')
USED = {}


def have(n): return n[0] in 'cu' or os.path.exists(f'{SRC}/rbd/{n}.npz')


def src(n):
    t = take(n)
    if t.src.startswith('rocketbox'):
        # Rocketbox fingers rest a little curled; ease them toward the hand this rig was tuned for
        h = t.h.reshape(-1, 2, 7).copy()
        h[..., 1:5] = np.clip(0.08 + h[..., 1:5] * 0.95 + np.array([-0.04, 0, 0.04, 0.08]), 0.05, 1)
        h[..., 0] = np.clip(h[..., 0] * 0.6 + h[..., 1:5].mean(-1) * 0.35, 0.05, 0.85)
        h[..., 5] = np.clip(h[..., 5] + 0.15, 0, 1)
        h[..., 6] = np.clip(0.15 + h[..., 1:5].mean(-1) * 0.8, 0, 1)
        t.h = gaussian_filter1d(h.reshape(-1, 14), 1.0, axis=0, mode='nearest')
    return t


def put(W, name, t, loop=True, extra=None, **info):
    USED[name] = t.src
    W.add(name, t, loop, extra, y=round(float(t.r[:, 1].mean()), 3), **info)


# ------------------------------------------------------------------ the clips the game has always had
core = Writer()


def lively(t, dur):
    """Start of the liveliest stretch of `dur` seconds that stays on the spot."""
    n = len(t); k = int(dur * t.fps)
    if n <= k + 30: return 0
    c = np.r_[0, np.cumsum(t.energy())]; starts = np.arange(15, n - k - 10, 15)
    if not len(starts): return 0
    sc = (c[starts + k] - c[starts]) / (1 + np.maximum(np.array([np.ptp(t.r[i:i + k][:, [0, 2]], axis=0).max() for i in starts]) - 0.12, 0) * 12)
    return starts[np.argmax(sc)] / t.fps


def cycle(t):
    """A gait in place, starting with the left leg furthest forward."""
    d = t.r[-1] - t.r[0]; speed = np.hypot(d[0], d[2]) / t.dur
    t = t.copy(); t.r = t.r - np.linspace(0, 1, len(t))[:, None] * d * [1, 0, 1]; t.centre()
    W = to_m(world(t.q)); z = (W[:-1, BI['thighL']] @ OFF[BI['shinL']])[:, 2]; k = int(np.argmax(z))
    roll = lambda a: (lambda b: np.concatenate([b, b[:1]]))(np.roll(a[:-1], -k, 0))
    return Take(roll(t.q), roll(t.r), roll(t.h), t.fps, t.src), speed


def add_rb(name, s, t0=0, dur=None, fps=12, loop=True, move=False):
    if not have(s): print('missing', s); return
    t = src(s)
    if move:
        t, sp = cycle(t); put(core, name, t, True, speed=round(float(sp), 3)); return
    if t0 == 'auto': t0 = lively(t, dur)
    if loop and dur is not None:
        # longer than before, so that loops show less
        long = min(max(dur, min(dur * (1.8 if fps < 14 else 1.0), 16)), t.dur - t0)
        t = t.cut(t0, t0 + long).centre().rate(30 if fps >= 14 else 20).loop(0.8)
    else:
        t = t.cut(t0, None if dur is None else t0 + dur).centre()
        if loop: t = t.close()
    put(core, name, t, loop)


def add_ual(name, U, s, fps=20, loop=True, t0=0, t1=None, keep=1.0, speed=0):
    t = take(f'u{U}:{s}').cut(t0, t1); t.r = t.r * [keep, 1, keep]
    t.centre('mean' if loop else 'last' if name == 'u_getup' else 'first')
    if loop: t = t.loop(0.66) if t1 is not None else t.close()
    put(core, name, t, loop, **({'speed': speed} if speed else {}))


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

U1, U2 = 1, 2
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

# ------------------------------------------------------------------ performances
def rel(t):
    """Hands in the frame of the chest: (F, 2, 3), x outward."""
    P = t.pos(); W = to_m(world(t.q))[:, BI['upperChest']]
    H = np.stack([P[:, BI['handL']], P[:, BI['handR']]], 1) - P[:, BI['upperChest']][:, None]
    H = np.einsum('fji,fhj->fhi', W, H); H[:, 1, 0] *= -1
    return H


def sstep(a, b, x):
    u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)


def engage(t, rest=None):
    """How far each hand has left its resting place to take part in a gesture, 0..1."""
    H = rel(t)
    if rest is None:
        # raised or brought forward from hanging at the side
        e = np.maximum(sstep(-0.40, -0.27, H[..., 1]), sstep(0.16, 0.28, H[..., 2]))
    else:
        e = sstep(0.05, 0.16, np.linalg.norm(H - rest, axis=-1))
    e = maximum_filter1d(e, int(0.5 * t.fps), axis=0)
    return np.clip(gaussian_filter1d(e, 0.12 * t.fps, axis=0), 0, 1)


def strokes(t):
    """Moments a gesture lands: the end of each brisk movement of the hands."""
    H = gaussian_filter1d(rel(t), 1.5, axis=0)
    v = np.linalg.norm(np.gradient(H, axis=0), axis=-1) * t.fps
    sp = v.max(1); pk, pr = find_peaks(sp, height=0.35, distance=int(0.4 * t.fps), prominence=0.2)
    out = []
    for p in pk:
        i = p
        while i < len(sp) - 1 and i < p + 0.3 * t.fps and sp[i] > sp[p] * 0.35: i += 1
        out.append(round(i / t.fps, 2))
    return out


def phrases(t, ex, lo=2.0, hi=5.0, limit=8):
    """Cuts a long take into phrases built around its gestures, leaving out the stretches where the hands hang idle."""
    f = t.fps; n = len(t)
    e = uniform_filter1d(t.energy(('handL', 'handR')), int(0.3 * f))
    on = ex.max(1) > 0.4
    # spans of gesturing, bridging short pauses
    spans, i = [], 0
    while i < n:
        if not on[i]: i += 1; continue
        j = i
        while j < n and on[j]: j += 1
        if spans and i - spans[-1][1] < 0.7 * f: spans[-1][1] = j
        else: spans.append([i, j])
        i = j
    segs = []
    for a, b in spans:
        if b - a < 0.6 * f: continue
        a, b = max(3, a - int(0.25 * f)), min(n - 3, b + int(0.3 * f))
        if b - a < lo * f:
            pad = (int(lo * f) - (b - a)) // 2; a, b = max(3, a - pad), min(n - 3, b + pad)
        while b - a > hi * f * 1.25:
            c0, c1 = a + int(lo * 1.2 * f), a + int(hi * f); c = c0 + int(np.argmin(e[c0:c1])); segs.append((a, c)); a = c
        segs.append((a, b))
    score = lambda s: (0.5 + ex[s[0]:s[1]].max(1).mean()) * (0.3 + e[s[0]:s[1]].mean()) * min(1, (s[1] - s[0]) / (3 * f))
    segs = sorted(sorted(segs, key=lambda s: -score(s))[:limit])
    return [(a / f, b / f) for a, b in segs]


def profile(t, ex):
    """How busy the hands are in each quarter second, as digits."""
    k = max(1, int(round(t.dur * 4))); idx = np.linspace(0, len(t), k + 1).astype(int)
    e = t.energy(('handL', 'handR'))
    v = [np.clip(0.6 * ex[a:b].max(1).mean() + 0.4 * min(1, e[a:b].mean() / 1.2), 0, 0.99) for a, b in zip(idx, idx[1:])]
    return ''.join(str(int(x * 10)) for x in v)


def reach(t):
    """How far the hands stray sideways and upward from the chest, and how much of the time one is at the face."""
    H = rel(t); P = t.pos(); hd = P[:, BI['head']] + [0, 0.08, 0.05]
    near = np.minimum(np.linalg.norm(P[:, BI['handL']] - hd, axis=1), np.linalg.norm(P[:, BI['handR']] - hd, axis=1)) < 0.24
    return [round(float(np.percentile(H[..., 0], 95)), 2), round(float(np.percentile(H[..., 1], 95)), 2), round(float(near.mean()), 2)]


def active(t, pad=0.15):
    """The span of a one-shot in which something happens."""
    e = uniform_filter1d(t.energy(), 5); on = np.where(e > max(0.08, e.max() * 0.12))[0]
    if not len(on): return 0, t.dur
    return max(0, on[0] / t.fps - pad), min(t.dur, on[-1] / t.fps + pad)


def planted(t, keep=0.6, limit=0.07):
    """Keeps a standing performer on the spot and facing ahead."""
    t = t.copy().centre()
    wander = np.ptp(t.r[:, [0, 2]], axis=0).max(); swing = np.ptp(t.yaw())
    if abs(t.yaw().mean()) > 0.35 or swing > 0.9: t.steady(0.6)
    if wander > limit * 1.5: t.tame(keep, 1.0, limit)
    return t


def seated(t):
    """Faces a seated take ahead with the hips over the origin."""
    t = t.copy().centre()
    P = t.pos(); k = (P[:, BI['shinL']] + P[:, BI['shinR']] - P[:, BI['thighL']] - P[:, BI['thighR']]).mean(0)
    # knees and hips agree on the heading of a sitter
    y = 0.5 * np.arctan2(k[0], k[2]) + 0.5 * t.yaw().mean() if t.src.startswith('cmu') else 0
    return t.turn(-y)


class Bank:
    def __init__(self, sex):
        self.sex = sex; self.W = Writer(bank={}, sex=sex); self.n = {}

    def add(self, kind, style, t, loop=False, extra=None, **info):
        if t.src.startswith('cmu') and self.sex != 'x': return shared.add(kind, style, t, loop, extra, **info)
        key = f'{kind}.{style}'; i = self.n.get(key, 0); self.n[key] = i + 1
        name = f'{self.sex}.{key}.{i}'
        e = float(t.energy(('handL', 'handR')).mean())
        if extra is None: extra = engage(t)
        put(self.W, name, t, loop, extra, e=round(e, 2), k=[round(float(v), 2) for v in extra.mean(0)], **info)
        self.W.meta['bank'].setdefault(key, []).append(name)
        return name

    def talk(self, style, name, limit=7, lo=2.2, hi=5.0, sit=False, span=None):
        if not have(name): return
        t = src(name)
        if span: t = t.cut(*span)
        if sit: t = seated(t)
        H = rel(t); rest = H[np.argmin(H[..., 1], axis=0), [0, 1]] if sit else None
        for a, b in phrases(t, engage(t, rest), lo, hi, limit):
            p = t.cut(a, b)
            p = p.centre() if sit else planted(p)
            ex = engage(p, rest); r = reach(p)
            if r[2] > (0.5 if style in ('frantic', 'low', 'nervous') else 0.12): continue
            self.add('talk', style, p, extra=ex, b=strokes(p), a=profile(p, ex), s=r, **({'sit': 1} if sit else {}))

    def bed(self, kind, style, name, dur=14, t0=None, sit=False, span=None, fps=20):
        if not have(name): return
        t = src(name)
        if span: t = t.cut(*span)
        if t0 is None: t0 = lively(t, dur) if t.dur > dur + 2 else 0
        t = t.cut(t0, t0 + dur)
        t = (seated(t) if sit else planted(t, 0.8, 0.1)).rate(fps).loop(1.0)
        self.add(kind, style, t, True, extra=np.zeros((len(t), 2)))

    def life(self, style, name, torso, head, dur=20):
        """Only the quick, small motion of the spine and head, scaled to a given size in radians."""
        if not have(name): return
        t = src(name); t0 = max(0, min(2, t.dur - dur)); t = seated(t.cut(t0, t0 + dur)).rate(15)
        W = world(t.q); out = np.tile([0, 0, 0, 1.], (len(t), NB, 1))
        def small(w, size, sigma=2.5):
            v = Rot.from_quat(qmul(w, qinv(mean_q(w)))).as_rotvec()
            v = v - gaussian_filter1d(v, sigma * t.fps, axis=0, mode='nearest')
            rms = np.sqrt((v ** 2).sum(1).mean()) + 1e-6
            v = v * min(4, size / rms)
            return size * 2.5 * np.tanh(v / (size * 2.5))
        tv = small(W[:, 3], torso); hv = small(qmul(W[:, 5], qinv(W[:, 3])), head, 1.5)
        q = lambda v: Rot.from_rotvec(v).as_quat()
        for i in (1, 2, 3): out[:, i] = q(tv / 3)
        out[:, 4] = q(hv * 0.4); out[:, 5] = q(hv * 0.6)
        for i in (6, 10): out[:, i] = q(small(t.q[:, i], torso * 0.6))
        r = np.tile([0, 1., 0], (len(t), 1))
        o = Take(out, r, None, t.fps, t.src).loop(1.5)
        self.add('life', style, o, True, extra=np.zeros((len(o), 2)))

    def once(self, kind, style, name, span=None, dur=None, sit=False, most=None):
        if not have(name): return
        t = src(name)
        if sit: t = seated(t)
        a, b = span or active(t)
        if most and b - a > most:
            a = max(a, min(b - most, lively(t, most))); b = a + most
        rest = rel(t)[int(a * t.fps) if sit else 0]
        p = t.cut(a, b)
        p = p.centre() if sit else planted(p)
        if dur: p = p.rate(30, dur)
        ex = engage(p, rest)
        if not sit and kind == 'do': ex = np.maximum(ex, engage(p))
        self.add(kind, style, p, extra=ex, b=strokes(p), **({'sit': 1} if sit else {}))


def performances(s):
    B = Bank(s); g = lambda n: f'{s}_gestic_{n}'; i = lambda n: f'{s}_idle_{n}'
    sa = 'self_assured' if s == 'm' else 'self-assured'
    few = 1.6 if s == 'm' else 1.0
    L = lambda n: max(2, int(round(n * few)))
    # talking
    for n in (1, 2, 3): B.talk('calm', g(f'talk_neutral_0{n}'), L(5))
    for n in (4, 5): B.talk('open', g(f'talk_neutral_0{n}'), L(5))
    for n in (1, 2): B.talk('easy', g(f'talk_relaxed_0{n}'), L(6))
    B.talk('cool', g('talk_cool'), L(8))
    for n in (1, 2): B.talk('proud', g(f'talk_{sa}_0{n}'), L(6))
    B.talk('lively', g('talk_excited_01'), L(7)); B.talk('lively', g('talk_excited_02'), L(6))
    B.talk('angry', g('talk_angry_01'), L(8)); B.talk('angry', g('talk_angry_02'), L(8))
    B.talk('nervous', g('talk_nervous_01'), L(7)); B.talk('nervous', g('talk_nervous_02'), L(5))
    if s == 'm': B.talk('low', g('talk_sad_01'), 5)
    B.talk('frantic', g('talk_femalestressed_01'), L(6))
    B.talk('show', g('presentation_left_01'), 2); B.talk('show', g('presentation_right_01'), 2)
    if s == 'm':
        B.talk('woozy', 'm_drunk_gestic_01', 4); B.talk('woozy', 'm_drunk_gestic_02', 3)
        # the few conversations captured in a chair
        B.talk('seated', 'c18_12', 1, 2.4, 5, sit=True, span=(0, 6)); B.talk('seated', 'c19_12', 2, 2.4, 5, sit=True, span=(4.0, 9.4))
        B.talk('seated', 'c86_15', 4, 2.6, 5, sit=True, span=(16, 36))
    # listening
    for n in (1, 2, 3): B.bed('hear', 'calm', g(f'listen_neutral_0{n}'))
    B.bed('hear', 'easy', g('listen_relaxed_01') if s == 'm' else g('listen_neutral_02'), t0=None if s == 'm' else 8); B.bed('hear', 'low', g('listen_sad_01'))
    B.bed('hear', 'angry', g('listen_angry_01')); B.bed('hear', 'lively', g('listen_excited_01') if s == 'm' else g('listen_neutral_03'))
    B.bed('hear', 'nervous', g('listen_nervous_01')); B.bed('hear', 'proud', g('listen_self-assured_01'))
    for n in range(1, 6): B.once('nod', 'yes', g(f'listen_accept_0{n}'), most=3.0)
    for n in range(1, 7): B.once('nod', 'no', g(f'listen_deny_0{n}'), most=3.0)
    # standing about
    for n in (1, 3, 4, 5, 7, 9): B.bed('idle', 'calm', i(f'neutral_0{n}'), 14)
    B.bed('idle', 'restless', i('neutral_08') if s == 'm' else i('neutral_06'), 14); B.bed('idle', 'restless', i('waiting_02'), 14); B.bed('idle', 'restless', i('waiting_01'), 14)
    B.bed('idle', 'nervous', i('nervous_01'), 12); B.bed('idle', 'nervous', i('nervous_03'), 12)
    B.bed('idle', 'angry', i('angry_01'), 12); B.bed('idle', 'angry', i('angry_02'), 12)
    B.bed('idle', 'woozy', i('drunk_02') if s == 'm' else i('drunk_01'), 12)
    for n in ('scratch_head_01', 'touch_face_01', 'touch_hair_01', 'roll_head_01', 'look_around_02', 'dust_01', 'scratch_head_02', 'touch_face_02'):
        B.once('fidget', 'stand', i(n), most=5)
    B.once('fidget', 'yawn', i('yawn_01'), most=5); B.once('fidget', 'stretch', i('stretch_arms_01'), most=5)
    # sitting: the small motion of someone settled in a seat, to lay under any posture
    c = lambda n: f'{s}_sit_chair_{n}'; tb = lambda n: f'{s}_sit_table_{n}'
    B.life('calm', c('idle_neutral_01'), 0.035, 0.09); B.life('calm', c('idle_neutral_02'), 0.035, 0.09); B.life('calm', c('breathe_01'), 0.03, 0.06)
    B.life('easy', c('idle_relaxed_01'), 0.04, 0.1); B.life('easy', c('idle_waiting_01'), 0.04, 0.1)
    B.life('restless', c('idle_waiting_02'), 0.06, 0.13); B.life('nervous', c('idle_nervous_01') if s == 'm' else c('idle_waiting_02'), 0.05, 0.12)
    B.life('table', tb('idle_neutral_01'), 0.03, 0.09); B.life('table', tb('idle_neutral_02'), 0.03, 0.09); B.life('table', tb('idle_relaxed_01'), 0.04, 0.1)
    B.life('fidgety', tb('idle_waiting_01'), 0.05, 0.12)
    for n in ('scratch_head', 'touch_face', 'touch_hair', 'look_around', 'dust', 'roll_head'): B.once('fidget', 'sit', c('idle_' + n), sit=True, most=5)
    B.once('fidget', 'sityawn', c('idle_yawn'), sit=True, most=5)
    for n in ('scratch_head', 'touch_face', 'touch_hair', 'look_around', 'dust'): B.once('fidget', 'table', tb('idle_' + n), sit=True, most=5)
    # gestures
    B.once('do', 'shrug', g('shrug_02'), span=(0.7, 2.9) if s == 'm' else None, most=2.4, dur=1.6)
    B.once('do', 'sitshrug', c('gestic_shrug_02'), dur=1.5, sit=True); B.once('do', 'tableshrug', tb('gestic_shrug_02'), dur=1.5, sit=True)
    B.once('do', 'chuckle', g('laugh_low'), most=3.0); B.once('do', 'chuckle', g('laugh_loud'), most=3.0)
    B.once('do', 'laugh', g('laugh_extreme'), span=(1.6, 4.6) if s == 'm' else None, most=3.0)
    B.once('do', 'laugh', g('laugh_extreme'), span=(9.6, 12.6) if s == 'm' else (12, 15))
    B.once('do', 'roar', g('laugh_extreme'), most=3.2)
    B.once('do', 'clap', f'{s}_claphands_01', span=(1.5, 3.0)); B.once('do', 'wave', f'{s}_wave_01', dur=1.6)
    B.once('do', 'fist', f'{s}_cheer_03', most=2.4, dur=1.3); B.once('do', 'cheer', f'{s}_cheer_05', most=2.4, dur=1.5)
    B.once('do', 'cough', i('cough_01'), most=2.2, dur=1.4); B.once('do', 'sitcough', c('idle_cough'), most=2.2, dur=1.4, sit=True)
    B.once('do', 'brush', i('dust_01'), most=2.4, dur=1.5); B.once('do', 'invite', f'{s}_invite_sit', most=2.6, dur=1.6)
    B.once('do', 'stretch', i('stretch_arms_01'), most=3.0, dur=1.6)
    B.W.save(f'{OUT}/anim/{s}.bin')


shared = Bank('x')
performances('m'); performances('f')
shared.W.save(f'{OUT}/anim/x.bin')
core.save(f'{OUT}/anims.bin')
json.dump(USED, open(os.path.join(HERE, 'used.json'), 'w'), indent=0, sort_keys=True)
print(len(USED), 'clips')
