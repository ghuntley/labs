"""The clip library: one recipe per clip. Build with build.py.

Each recipe returns a Motion on the reference rig. Metadata keys are documented in api.md / README.md.
"""
import os, sys, re
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
import edit as E, author as A, retarget as rt

CLIPS = {}
SEAT = 0.45
SEAT_DROP = -0.05          # Rocketbox chairs are about 0.50 m


def clip(name, cat, **meta):
    def deco(fn):
        CLIPS[name] = (fn, {'cat': cat, **meta}); return fn
    return deco


def add(name, cat, fn, **meta): CLIPS[name] = (fn, {'cat': cat, **meta})


def sources():
    txt = open(__file__).read()
    return sorted(set(re.findall(r"'((?:rb|ual|accad|cmu|style|touche|gen):[^']+)'", txt)))


def load(spec, t0=0, t1=None):
    m = rt.load(spec).copy()
    if t0 or t1 is not None: m = m.cut(t0, t1)
    return m


# ------------------------------------------------------------------ recipe helpers
def lively(m, k=1.0):
    """Score windows by hand activity and by how much of the time a hand is raised."""
    P = m.P(); v = np.linalg.norm(np.gradient(P[:, [9, 13]], axis=0), axis=2).mean(1) * m.fps
    up = (P[:, [9, 13], 1].max(1) - m.root[:, 1] > 0.08).astype(float)
    c = np.r_[0, np.cumsum(v + 0.3 * up)]
    return lambda a, L: k * (c[a + L] - c[a]) / L


def loop(spec, lo=8, hi=12, t0=0.5, t1=None, how='mean', live=0.0, lock=True, fps=20, fold=0.8):
    m = load(spec)
    if m.dur > hi + 0.5:
        a, b = E.best_window(m, lo, hi, t0, t1, lively(m, live) if live else None)
        m = m.take(np.arange(a, b + 1))
        E.place(m, how); m = E.fold_loop(m, fold)
    else:
        if t0 > 0.5 or t1: m = m.cut(t0, t1)
        E.place(m, how); E.close_loop(m, 0.4)
    if fps and m.fps > fps: m = m.retime(1, fps)
    m.meta['tol'] = 0.0022
    if lock: E.lock_feet(m)
    return m


def once(spec, t0=0, t1=None, how='start', lock=True, k=1.0, root=False, fps=None):
    m = load(spec, t0, t1)
    E.place(m, how)
    if k != 1 or fps: m = m.retime(k, fps)
    if root: E.extract_root(m, **(root if isinstance(root, dict) else {}))
    if lock: E.lock_feet(m)
    return m


def gait(spec, d=0.0, k=1.0, find=None, seg=None, **kw):
    m = load(spec)
    if seg: m = E.straight(m, d, seg)
    if find is None and seg: find = dict(lo=0.55, hi=min(1.9, m.dur - 0.3), start=0.1)
    m = E.cycle(m, d, find=find, **kw)
    if k != 1: m = E.retime(m, k)
    return m


def seated(m, drop=SEAT_DROP):
    w = sstep(0.93, 0.7, m.root[:, 1])
    E.lower(m, drop * w)
    m.meta['seat'] = SEAT
    return m


def droop(m, k=1.0, head=1.0):
    """Slumped, downcast carriage."""
    E.bend(m, 0.10 * k, bones=('chest', 'chest2'))
    E.look(m, 0.22 * k * head)
    for s, g in (('L', 1), ('R', -1)):
        E.local_rot(m, 'clav' + s, ry(-0.10 * g * k) @ rz(-0.05 * g * k))
        E.local_rot(m, 'ua' + s, ry(0.06 * g * k) @ rz(0.03 * g * k))
    return m


def look_off(m, v=0.0): m.c[:, CH['look']] = v; return m


def key_at(m, bone='handR'):
    P = m.P(); d = np.linalg.norm(P[:, B[bone]] - P[0, B[bone]], axis=1)
    m.meta['key'] = round(float(np.argmax(d) / m.fps), 3); return m


def idle_ref():
    return E.place(load('rb:m_idle_neutral_01', 0, 0.1))


# ------------------------------------------------------------------ idle
add('idle', 'idle', lambda: loop('rb:m_idle_neutral_01', 10, 12, 0), sex='m', mood=['neutral'])
add('idle_2', 'idle', lambda: loop('rb:m_idle_neutral_06', 10, 13), sex='m', mood=['neutral'])
add('idle_f', 'idle', lambda: loop('rb:f_idle_neutral_01', 10, 13), sex='f', mood=['neutral'])
add('idle_2_f', 'idle', lambda: loop('rb:f_idle_neutral_02', 9, 12, 0), sex='f', mood=['neutral'])
add('idle_wait', 'idle', lambda: loop('rb:m_idle_waiting_01', 8, 10, 10), mood=['neutral', 'tired'])
add('idle_look', 'idle', lambda: look_off(loop('rb:m_idle_look_around_01', 4, 6, 0)), tags=['fidget'])
add('idle_nervous', 'idle', lambda: loop('rb:m_idle_nervous_01', 8, 11, 8, live=1), mood=['afraid', 'urgent'])
add('idle_angry', 'idle', lambda: loop('rb:m_idle_angry_02', 8, 11, 0.5, live=0.5), mood=['angry', 'stern'])
add('idle_sad', 'idle', lambda: droop(E.damp(loop('rb:m_idle_neutral_02', 8, 10), ['neck', 'head'], 0.5), 1.1), mood=['sad', 'grief'])


add('fidget_scratch', 'idle', lambda: key_at(look_off(once('rb:m_idle_scratch_head_01', 0, None, fps=24), 0.2)), tags=['fidget', 'upper'])
add('fidget_face', 'idle', lambda: key_at(look_off(once('rb:m_idle_touch_face_01', 0, None, fps=24), 0.3)), tags=['fidget', 'upper'])


# ------------------------------------------------------------------ talk
def cues(m):
    """Times at which a gesture is about to start, for entering a talk loop mid-way."""
    P = m.P(); v = smooth(np.linalg.norm(np.gradient(P[:, [9, 13]], axis=0), axis=2).max(1) * m.fps, 2)
    k = int(1.5 * m.fps); out = []
    for i in range(0, len(m) - k, k // 2):
        j = i + int(np.argmax(v[i:i + k]))
        if v[j] > 0.25: out.append(round(max(0, j / m.fps - 0.3), 2))
    if out: m.meta['cues'] = sorted(set(out))
    return m


def talk(name, spec, mood, lo=7, hi=10, t0=1.0, t1=None, live=3.0, amp=1.0, **kw):
    sex = spec[3]
    def mk():
        m = loop(spec, lo, hi, t0, t1, live=live)
        E.calm_head(m, 0.35, 0.3)
        if amp != 1: E.damp(m, ['uaL', 'uaR', 'faL', 'faR', 'handL', 'handR'], amp)
        return cues(E.seal(m))
    add(name, 'talk', mk, sex=sex, mood=mood, **kw)


talk('talk', 'rb:m_gestic_talk_neutral_03', ['neutral', 'warm', 'disgust'], amp=1.15)
talk('talk_2', 'rb:m_gestic_talk_neutral_02', ['neutral', 'determined'], amp=1.25)
talk('talk_3', 'rb:m_gestic_talk_relaxed_02', ['neutral', 'warm'], amp=1.2)
talk('talk_f', 'rb:f_gestic_talk_neutral_01', ['neutral', 'warm'], amp=1.3)
talk('talk_2_f', 'rb:f_gestic_talk_neutral_02', ['neutral', 'determined'], amp=1.3)
talk('talk_calm', 'rb:m_gestic_talk_relaxed_01', ['warm', 'amused', 'thinking', 'awe'], live=1.5)
talk('talk_calm_f', 'rb:f_gestic_talk_relaxed_01', ['warm', 'amused', 'thinking'], live=1.5, amp=1.15)
talk('talk_excited', 'rb:m_gestic_talk_excited_01', ['joy', 'surprised', 'urgent'])
talk('talk_excited_f', 'rb:f_gestic_talk_excited_01', ['joy', 'surprised', 'urgent'], amp=1.2)
talk('talk_angry', 'rb:m_gestic_talk_angry_02', ['angry', 'stern'], t1=18)
talk('talk_angry_f', 'rb:f_gestic_talk_angry_01', ['angry', 'stern'], amp=1.25)
talk('talk_nervous', 'rb:m_gestic_talk_nervous_01', ['afraid', 'pain', 'urgent'])
talk('talk_proud', 'rb:m_gestic_talk_self_assured_02', ['determined', 'stern', 'smug'])


@clip('talk_sad', 'talk', mood=['sad', 'grief', 'tired'])
def _():
    m = loop('rb:m_gestic_talk_nervous_01', 8, 10, 1, live=2)
    E.calm_head(m, 0.5, 0.5)
    E.damp(m, ['uaL', 'uaR', 'faL', 'faR', 'spine', 'chest', 'chest2'], 0.75)
    m = m.retime(0.85)
    return cues(droop(m, 1.0))


talk('listen', 'rb:m_gestic_listen_neutral_02', ['neutral'], live=0.3)
talk('listen_f', 'rb:f_gestic_listen_neutral_01', ['neutral'], live=0.3)
talk('listen_calm', 'rb:m_gestic_listen_relaxed_01', ['warm', 'amused', 'joy'], live=0.3, t1=14)
talk('listen_angry', 'rb:m_gestic_listen_angry_01', ['angry', 'stern', 'disgust'], t0=3, live=0.3)
add('listen_sad', 'talk', lambda: droop(loop('rb:m_gestic_listen_neutral_01', 9, 12, 2), 1.0), mood=['sad', 'grief', 'tired'])


def sit_over(spec, t0, w=1.0):
    m = seated(loop('rb:m_sit_chair_idle_neutral_01', 9, 10, 1))
    top = E.place(load(spec, t0, t0 + m.dur + 1))
    E.calm_head(top, 0.35, 0.3)
    msk = E.UPPER.copy(); msk[1] = 0.3; msk[2] = 0.6; msk[3] = 0.8
    E.overlay(m, top, msk, w)
    return cues(E.close_loop(m, 0.15))


add('sit_talk', 'talk', lambda: sit_over('rb:m_gestic_talk_neutral_03', 2), posture='sit', mood=['neutral'])
add('sit_listen', 'talk', lambda: sit_over('rb:m_gestic_listen_neutral_02', 8, 0.7), posture='sit', mood=['neutral'])

# ------------------------------------------------------------------ gesture
G = dict(tags=['upper'])


def prompt(m, thresh=0.25):
    """Drop the still lead-in so a gesture answers at once."""
    return E.active(m, thresh, 0.1, 0.3, ('handL', 'handR'))


add('nod', 'gesture', lambda: once('rb:m_gestic_listen_accept_02', 0.2, 2.0, k=1.15), mask='head', tags=['upper', 'additive'], key=0.5)
add('shake', 'gesture', lambda: once('rb:m_gestic_listen_deny_01', 0.2, 2.2, k=1.15), mask='head', tags=['upper', 'additive'], key=0.45)
add('shrug', 'gesture', lambda: key_at(prompt(E.amplify(once('rb:m_gestic_shrug_02', 0, None, k=1.25), 1.3, BODY[1:14]))), **G)
add('laugh', 'gesture', lambda: look_off(once('rb:m_gestic_laugh_loud', 0.3, 4.6, fps=24), 0.3), key=1.0, **G)
add('wave', 'gesture', lambda: key_at(prompt(once('rb:m_wave_01'))), mask='sideR', **G)
add('clap', 'gesture', lambda: prompt(once('rb:m_claphands_01', 0, 5.6)), key=1.5, **G)


@clip('think', 'gesture', key=1.6, tags=['upper'])
def _():
    m = load('rb:m_gestic_thoughtful_01')
    m = E.join(m.cut(0.8, 3.4), m.cut(11.2, 12.8), 0.5)
    E.place(m, 'start'); E.lock_feet(m)
    return look_off(m, 0.3)


@clip('present_r', 'gesture', mask='sideR', key=1.6, tags=['upper'])
def _():
    m = load('rb:m_gestic_presentation_right_01')
    m = E.join(m.cut(1.2, 3.6), m.cut(5.4, 7.0), 0.5)
    E.place(m, 'mean'); E.calm_head(m, 0.5, 0.5, bias=False); E.lock_feet(m)
    return look_off(m, 0.5)


def arm_over(keys, dur, side='R', hand='point', w=(0.0, 0.4, 1.6, 2.1), bend=None, base='rb:m_idle_neutral_01'):
    """Keyed arm motion over a captured idle."""
    m = E.place(load(base, 1.0, 1.0 + dur), 'start')
    e = E.env(m, *w)
    if bend: E.bend(m, *(np.asarray(b) * e for b in bend))
    A.over(m, keys, 'body', w=e)
    m.hand(side, hand, e)
    E.lock_feet(m)
    return m


# ------------------------------------------------------------------ locomotion
for n, s in [('walk', 'rb:m_walk_neutral'), ('walk_slow', 'rb:m_walk_slow_02'), ('walk_fast', 'rb:m_walk_fast_02'), ('jog', 'rb:m_run_slow_01'),
             ('walk_f', 'rb:f_walk_neutral'), ('walk_slow_f', 'rb:f_walk_slow_01'), ('jog_f', 'rb:f_run_slow_01'),
             ('sprint', 'rb:m_run_fast_01'), ('sprint_f', 'rb:f_run_fast_01')]:
    add(n, 'loco', (lambda s=s: gait(s)), sex=s[3])
add('run', 'loco', lambda: gait('rb:m_run_neutral', k=1.12), sex='m')
add('walk_fast_f', 'loco', lambda: gait('rb:f_walk_fast_02', k=1.05), sex='f')


def long_gait(spec, k, st):
    m = gait(spec, k=k); E.stride(m, st, 0.01)
    return E.plant_cycle(m)


# close the wide gap between the recorded run and sprint
add('run_f', 'loco', lambda: long_gait('rb:f_run_neutral', 1.12, 1.08), sex='f')
# ------------------------------------------------------------------ moves
def travel(spec, k=1.0, trim=True, sigma=0.15, turn=False):
    m = load(spec)
    if trim: m = E.active(m, 0.3, 0.05, 0.15)
    E.place(m, 'start')
    if k != 1: m = m.retime(k)
    E.extract_root(m, sigma, turn=turn)
    return E.lock_feet(m)


add('walk_start', 'move', lambda: travel('rb:m_walk_start', trim=False))
add('walk_stop', 'move', lambda: travel('rb:m_walk_stop'))
add('run_stop', 'move', lambda: travel('rb:m_run_stop'))
add('turn_l90', 'move', lambda: travel('rb:m_turn_left_90', 1.3, turn=np.pi / 2))
add('turn_r90', 'move', lambda: travel('rb:m_turn_right_90', 1.3, turn=-np.pi / 2))


# ------------------------------------------------------------------ seats
add('sit', 'seat', lambda: seated(loop('rb:m_sit_chair_idle_neutral_01', 9, 12)), posture='sit', sex='m')
add('sit_f', 'seat', lambda: seated(loop('rb:f_sit_chair_idle_neutral_01', 9, 12)), posture='sit', sex='f')
add('sit_relaxed', 'seat', lambda: seated(loop('rb:m_sit_chair_idle_relaxed_01', 9, 12)), posture='sit')
add('sit_table', 'seat', lambda: seated(loop('rb:m_sit_table_idle_neutral_01', 9, 12)), posture='sit')


def sit_shift(spec, how):
    m = E.active(load(spec), 0.25, 0.1, 0.2)
    E.place(m, how); m = m.retime(1.15); seated(m)
    return E.lock_feet(m)


add('sit_down', 'seat', lambda: sit_shift('rb:m_sit_down_chair_01', 'end'), posture='sit', **{'from': 'stand', 'to': 'sit'})
add('stand_up', 'seat', lambda: sit_shift('rb:m_sit_stand_up_chair_01', 'start'), posture='sit', **{'from': 'sit', 'to': 'stand'})


def crouch_clip(spec, lp=False):
    m = load(spec)
    if not lp: m = E.active(m, 0.25, 0.1, 0.15).retime(1.6)
    E.center(m, 'mean' if lp else ('start' if 'in' in spec else 'end')); E.ground(m)
    if lp: E.close_loop(m, 0.4)
    return E.lock_feet(m)


add('crouch', 'seat', lambda: crouch_clip('rb:m_crouch_idle', True), posture='crouch')
add('crouch_down', 'seat', lambda: crouch_clip('rb:m_crouch_in'), posture='crouch', **{'from': 'stand', 'to': 'crouch'})
add('crouch_up', 'seat', lambda: crouch_clip('rb:m_crouch_out'), posture='crouch', **{'from': 'crouch', 'to': 'stand'})


# ------------------------------------------------------------------ daily
PALM = 0.09
CUP = ([0, 0, 1.], [-1, 0, 0.], np.array([-0.8, -0.55, 0.05]) * PALM)
BOOK = ([-0.8, 0, 0.6], [0, -1, 0.], np.array([-1.9, -0.3, -0.75]) * PALM)


def cup_upright(m, tilt=0.0):
    """Keep a held cup upright (tilted toward the face by `tilt`) around the captured grip point."""
    H = m.W[:, B['handR']]; c = m.p('handR') + mv(H, CUP[2])
    tilt = np.broadcast_to(tilt, (len(m),))
    fwd = norm(m.p('handR') - m.p('faR'))
    to_face = norm((m.p('head') - c) * [1, 0, 1])
    y = norm(np.array([0, 1., 0]) * np.cos(tilt)[:, None] + to_face * np.sin(tilt)[:, None])
    A.hold_prop(m, 'R', c, y, fwd, *CUP)
    return m


@clip('drink', 'daily', props={'R': 'cup'}, mask='sideR', tags=['upper'])
def _():
    m = load('rb:m_drink_drinking')
    m = E.join(m.cut(2.9, 6.3), m.cut(8.6, 10.4), 0.5).retime(1.2)
    E.place(m, 'start'); E.calm_head(m, 0.7, 0.3, bias=False); E.lock_feet(m); m.hand('R', 'glass')
    y = m.p('handR')[:, 1]; up = smooth(sstep(1.3, 1.47, y), 3)
    E.look(m, -0.22 * up)
    # bring the rim to the mouth
    P = m.P(); mouth = P[:, 5] + mv(m.W[:, 5], [0, 0.035, 0.105])
    tilt = 0.05 + 0.8 * up
    H = m.W[:, B['handR']]; c = P[:, B['handR']] + mv(H, CUP[2])
    to_face = norm((mouth - c) * [1, 0, 1])
    ax = norm(np.array([0, 1., 0]) * np.cos(tilt)[:, None] + to_face * np.sin(tilt)[:, None])
    want = mouth - ax * 0.055 - to_face * 0.03
    c = c + (want - c) * up[:, None]
    fwd = norm(P[:, B['handR']] - P[:, B['faR']])
    A.hold_prop(m, 'R', c, ax, fwd, *CUP, pole=[-0.6, -1, 0.1])
    P = m.P(); A.hold_prop(m, 'R', c, ax, norm(P[:, B['handR']] - P[:, B['faR']]), *CUP)
    t = round(float(np.argmax(up > 0.9) / m.fps) + 0.3, 2); m.meta['events'] = [[t, 'gulp']]; m.meta['key'] = t
    m.c[:, CH['look']] = 1 - E.env(m, 0, 0.5, m.dur - 0.8, m.dur)
    return m


add('drink_idle', 'daily', lambda: cup_upright(loop('rb:m_drink_idle', 6, 8)).hand('R', 'glass'), props={'R': 'cup'}, mask='armR')


add('work_bench', 'work', lambda: look_off(loop('rb:m_work_table', 8, 9.5, 1.0, 10.5), 0.3))

# ------------------------------------------------------------------ this game's clips
def pingpong(m, t0, t1):
    """There and back again, for holding a captured pose that has no loop of its own."""
    a = m.cut(t0, t1); o = concat(a, a.take(np.arange(len(a))[::-1])); o.loop = True
    return o


def upper_loop(top, base='rb:m_idle_neutral_01', w=1.0, msk=None, src='cmu'):
    """A captured upper body over a captured stance, looped."""
    m = E.place(load(base, 1.0, 1.0 + top.dur))
    if len(m) != len(top): m = m.sample(np.linspace(0, m.dur, len(top))); m.fps = top.fps
    msk = E.UPPER if msk is None else msk
    E.overlay(m, top, msk, w); m.meta['src'] = 'rocketbox+' + src if src != 'rocketbox' else src
    m.loop = True
    return m


def done(m, fps=20, lock=True):
    if m.fps > fps: m = m.retime(1, fps); m.loop = True
    E.close_loop(m, 0.3); m.meta['tol'] = 0.0022
    if lock: E.lock_feet(m)
    return E.seal(m)


def pointing():
    """A captured point (CMU 14_24), turned toward the listener and held a moment."""
    src = load('cmu:14_24', 0.45, 2.5).mirror(); E.place(src, 'mean')
    # raise, linger, lower again along the same path
    up = E.warp(src, [(0, 0.05), (0.55, 0.75), (1.9, 1.7)])
    down = src.cut(0.5, 1.2).take(np.arange(len(src.cut(0.5, 1.2)))[::-1])
    down = down.retime(1.3)
    top = E.join(up, down, 0.25)
    m = E.place(load('rb:m_idle_neutral_01', 1.0, 1.0 + top.dur + 0.1), 'start').cut(0, top.dur)
    m = m.sample(np.linspace(0, m.dur, len(top))); m.fps = top.fps
    e = E.env(m, 0.0, 0.3, m.dur - 0.45, m.dur)
    msk = E.mask('clavR'); msk[1:4] = [0.2, 0.35, 0.5]
    E.overlay(m, top, msk, e)
    # swing the arm round toward whoever is addressed
    P = m.P(); v = P[:, B['handR']] - P[:, B['uaR']]
    k = smooth(sstep(0.3, 0.45, np.linalg.norm(v * [1, 0, 1], axis=1)), 3)
    ang = np.arctan2(v[:, 0], v[:, 2])
    m.rot('uaR', ry(-(ang + 0.28) * k * 0.9))
    E.bend(m, 0.04 * k, 0.12 * k)
    m.hand('R', 'point', e); E.lock_feet(m); m.meta['src'] = 'rocketbox+cmu'
    return m


add('point', 'gesture', pointing, mask='sideR', key=1.0, tags=['upper'])
add('point_loop', 'act', lambda: done(concat(pointing(), E.hold(pointing(), 0, 0.6))), tags=['upper'])


def gesture_loop(spec, t0, t1, k=1.0, rest=0.5, amp=1.0):
    m = prompt(once(spec, t0, t1, 'mean', k=k))
    if amp != 1: E.amplify(m, amp, BODY[1:14])
    m = concat(m, E.hold(m, len(m) - 1, rest))
    return done(m)


add('shrug_f', 'gesture', lambda: key_at(prompt(E.amplify(once('rb:f_gestic_shrug_01', 0, None, k=1.2), 1.3, BODY[1:14]))), **G)
add('laugh_f', 'gesture', lambda: look_off(once('rb:f_gestic_laugh_low', 0.3, 4.6, fps=24), 0.3), key=1.0, **G)
add('shrug_loop', 'act', lambda: gesture_loop('rb:m_gestic_shrug_02', 0, None, 1.2, 0.4, 1.3), tags=['upper'])
add('shrug_loop_f', 'act', lambda: gesture_loop('rb:f_gestic_shrug_01', 0, None, 1.2, 0.4, 1.3), tags=['upper'])
add('laugh_loop', 'act', lambda: look_off(done(E.place(load('rb:m_gestic_laugh_loud', 0.6, 4.4))), 0.5), tags=['upper'])
add('laugh_loop_f', 'act', lambda: look_off(done(E.place(load('rb:f_gestic_laugh_low', 0.6, 4.4))), 0.5), tags=['upper'])


@clip('cower', 'act')
def _():
    """Hands drawn up before the chest, knees soft, shoulders hunched (CMU 79_73)."""
    src = E.place(load('cmu:79_73'))
    top = E.repeat(pingpong(src, 3.6, 5.3), 2); top.loop = True
    m = upper_loop(top, 'rb:m_idle_nervous_01')
    E.lower(m, -0.07); E.bend(m, 0.16, 0.12); E.look(m, 0.06, -0.1)
    for s, g in (('L', 1), ('R', -1)): E.local_rot(m, 'clav' + s, rz(0.12 * g))
    # the captured wrists sit low; lift them a little toward the chin
    P = m.P(); C = m.W[:, 3]
    for s, g in (('L', 1), ('R', -1)):
        want = P[:, 3] + mv(C, [0.11 * g, 0.10, 0.30])
        ik(m, 'arm' + s, P[:, B['hand' + s]] * 0.45 + want * 0.55)
    m.hand('LR', 'cup')
    return look_off(done(m), 0.6)


@clip('sing', 'act', tags=['upper'])
def _():
    """Swaying in time with open, conducting arms (Rocketbox dance under CMU 120_04)."""
    m = loop('rb:m_dancing_neutral', 6, 8, 3, 16, lock=False)
    E.with_feet(m, lambda q: E.damp(q, ['hips', 'spine', 'chest', 'chest2'], 0.8))
    top = E.place(load('cmu:120_04', 17.5, 25.5)); top = E.fold_loop(top, 0.8)
    E.damp(top, ['uaL', 'uaR', 'faL', 'faR'], 0.8)
    E.overlay(m, top, E.ARMS, 0.8)
    E.calm_head(m, 0.6, 0.5); E.look(m, -0.08); E.bend(m, -0.05)
    m.hand('LR', 'open', 0.6); m.meta['src'] = 'rocketbox+cmu'
    return look_off(done(m), 0.7)


@clip('sing_hymn', 'act', tags=['upper'])
def _():
    m = loop('rb:m_idle_neutral_02', 7, 9, 2)
    ph = m.t() / m.dur * 2 * np.pi
    E.bend(m, -0.04, 0, 0.04 * np.sin(2 * ph)); E.look(m, -0.12)
    return look_off(done(m), 0.6)


talk('argue', 'rb:m_gestic_talk_angry_01', ['angry'], live=4, amp=1.2)
CLIPS['argue'][1].pop('sex')
talk('argue_f', 'rb:f_gestic_talk_angry_01', ['angry'], t0=6, live=4, amp=1.35)
talk('talk_nervous_f', 'rb:f_gestic_talk_nervous_01', ['afraid', 'pain', 'urgent'], amp=1.2)
talk('talk_excited_2', 'rb:m_gestic_talk_excited_02', ['joy', 'surprised', 'urgent'])


def scan(spec, base):
    """Suspicious scanning: a captured look around, widened and held at each side."""
    src = load(spec); m = E.place(src.cut(0.3, min(src.dur, 8.5)))
    m = E.fold_loop(m, 0.8); m = m.retime(min(1.0, m.dur / 7.0)); m.loop = True
    f = m.W[:, 5][:, :, 2]; yaw = np.arctan2(f[:, 0], f[:, 2])
    ph = m.t() / m.dur * 2 * np.pi
    want = 0.75 * np.tanh(2.2 * np.sin(ph))
    k = max(0.0, 1 - np.ptp(yaw) / 1.3)
    E.bend(m, 0.03, want * 0.25 * k); E.look(m, 0.03, want * 0.75 * k)
    return look_off(done(m), 0.2)


add('look_loop', 'act', lambda: scan('rb:m_idle_look_around_01', 0))
add('look_loop_f', 'act', lambda: scan('rb:f_idle_look_around_01', 0))
add('idle_3', 'idle', lambda: loop('rb:m_idle_neutral_04', 9, 12), sex='m', mood=['neutral'])
add('sit_2', 'seat', lambda: seated(loop('rb:m_sit_chair_idle_neutral_02', 8, 10)), posture='sit', sex='m')
add('work_mid', 'work', lambda: look_off(loop('rb:m_work_mid', 7, 9, 1.0), 0.3))

CIG = [0.45, 0.25, 0.3, 0.6, 0.7, 0.35, 0.4]


@clip('smoke', 'act', props={'R': 'cigarette'}, tags=['upper'])
def _():
    """Draws on a cigarette (CMU 80_28), the hand brought the last few centimetres to the lips."""
    src = E.place(load('cmu:80_28', 3.75, 9.3))
    top = E.fold_loop(src, 0.6)
    msk = E.UPPER.copy(); msk[1:4] = [0.2, 0.4, 0.6]; msk[6:10] = 0.3
    m = upper_loop(top, msk=msk)
    E.calm_head(m, 0.6, 0.5)
    P = m.P(); H = m.W[:, 5]; mouth = P[:, 5] + mv(H, [0, 0.03, 0.10])
    d = np.linalg.norm(P[:, B['handR']] - P[:, 5], axis=1)
    up = smooth(sstep(0.42, 0.27, d), 3)
    # fingers up and in, palm toward the face
    R = A.hand_rot(mv(H, norm([0.35, 0.9, -0.25])), mv(H, norm([0.1, 0.2, -1.0])), 'R')
    tip = mv(R, [-0.15, -0.02, 0.02])
    ik(m, 'armR', mouth - tip + mv(H, [0, 0, 0.03]), w=up)
    m.W[:, B['handR']] = slerp(m.W[:, B['handR']], R, up * 0.8)
    m.hand('R', CIG); m.c[:, CH['look']] = 1 - 0.7 * up
    return done(m)


@clip('read', 'act', props={'R': 'book', 'two': True}, tags=['upper'])
def _():
    """Reading papers held in both hands (Rocketbox documents_check)."""
    m = loop('rb:m_documents_check', 6, 8, 2.5, 12.5)
    P = m.P(); C = m.W[:, 3]
    mid = (P[:, B['handL']] + P[:, B['handR']]) / 2
    c = smooth(mid, 4) + mv(C, [0, 0.06, 0.04])
    c = c * 0.6 + (P[:, 3] + mv(C, [0, -0.12, 0.36])) * 0.4
    y = mv(C, norm([0, 0.75, 0.66])); z = mv(C, norm([0, 0.66, -0.75]))
    for s, g in (('R', -1), ('L', 1)):
        A.hold_prop(m, s, c, y, z, *BOOK, pole=mv(C, [0.6 * g, -1, -0.3]))
    m.hand('LR', 'paper'); m.c[:, CH['grip']] = 1
    return look_off(E.seal(m), 0.2)


def old_walk():
    m = gait('rb:m_walk_slow_02', k=0.95)
    E.bend(m, 0.14); E.look(m, -0.12); E.damp(m, ['uaL', 'uaR'], 0.6)
    return E.seal(m)


add('walk_old', 'loco', old_walk)
add('idle_old', 'idle', lambda: droop(loop('rb:m_idle_neutral_02', 8, 10, 4), 0.8, 0.2), mood=['neutral'])


def build(name):
    fn, meta = CLIPS[name]
    m = fn()
    for k, v in meta.items():
        if k in ('events', 'key') and k in m.meta: continue
        m.meta[k] = v
    m.aux = {}
    return E.finish(m)
