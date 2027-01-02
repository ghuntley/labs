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
    txt = open(__file__).read() + open(os.path.join(os.path.dirname(__file__), 'sword.py')).read()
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


@clip('idle_arms_folded', 'idle', mood=['stern', 'cold'], tags=['noclear'])
def _():
    m = loop('rb:m_idle_neutral_02', 8, 10)
    top = E.place(load('gen:fold_0', 1, 6)); top.loop = True
    E.overlay(m, top, E.ARMS)
    m.hand('LR', 'loose'); m.meta['src'] = 'rocketbox+kimodo'
    return E.close_loop(m, 0.3)


add('fidget_scratch', 'idle', lambda: key_at(look_off(once('rb:m_idle_scratch_head_01', 0, None, fps=24), 0.2)), tags=['fidget', 'upper'])
add('fidget_face', 'idle', lambda: key_at(look_off(once('rb:m_idle_touch_face_01', 0, None, fps=24), 0.3)), tags=['fidget', 'upper'])


@clip('idle_child', 'idle', tags=['child'])
def _():
    m = loop('rb:m_idle_neutral_08', 8, 10, 9, live=0.5)
    m = m.retime(1.15)
    return m


@clip('idle_teen', 'idle', tags=['teen'])
def _():
    m = loop('rb:m_idle_neutral_05', 8, 11)
    top = E.place(load('style:hands-in-pockets-id', 4, 14)); top.loop = True
    E.overlay(m, top, E.ARMS); E.bend(m, 0.05, bones=('chest', 'chest2')); E.look(m, -0.04)
    m.meta['src'] = 'rocketbox+100style'
    return E.close_loop(m, 0.3)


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


@clip('point', 'gesture', mask='sideR', key=1.0, tags=['upper'])
def _():
    keys = [dict(t=0, hR=[-0.2, 1.25, 0.36], pR=[-0.6, -1, -0.2], dR=[0.05, 0.1, 1], nR=[0.9, -0.4, 0]),
            dict(t=0.5, ease='out', hR=[-0.16, 1.44, 0.5]), dict(t=1.5, hR=[-0.16, 1.42, 0.49]), dict(t=2.2, hR=[-0.2, 1.2, 0.34])]
    return arm_over(keys, 2.2, bend=(0.03, 0.12, 0))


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
add('walk_back', 'loco', lambda: gait('accad:B5_WalkBackwards', np.pi, 0.9, seg=2.5))


def strafe(d):
    m = gait('style:neutral-sw', d, 1.25, seg=3.0)
    E.stride(m, 1.3, 0.02); E.plant_cycle(m)
    return m


add('walk_l', 'loco', lambda: strafe(np.pi / 2))
add('walk_r', 'loco', lambda: strafe(-np.pi / 2))


@clip('sneak', 'loco', tags=['sneak'])
def _():
    m = gait('style:on-toes-crouched-fw', 0, 1.15, seg=3.0)
    E.lower(m, -0.08); E.bend(m, 0.2); E.look(m, -0.18)
    for s, g in (('L', 1), ('R', -1)):
        E.local_rot(m, 'ua' + s, rx(-0.35) @ rz(0.15 * g)); E.local_rot(m, 'fa' + s, ry(-0.8 * g))
    return E.seal(m)


add('crouch_walk', 'loco', lambda: gait('ual:Crouch_Fwd_Loop', k=1.3), posture='crouch')


@clip('swim', 'loco', posture='swim', noik=True)
def _():
    m = load('ual:Swim_Fwd_Loop'); E.center(m); m.shift([0, -m.root[:, 1].mean() - 0.1, 0])
    E.close_loop(m); m.meta['speed'] = 1.4; return look_off(m, 0)


@clip('swim_idle', 'loco', posture='swim', noik=True)
def _():
    m = load('ual:Swim_Idle_Loop'); E.center(m); m.shift([0, -m.p('head')[:, 1].mean() + 0.02, 0])
    return E.close_loop(m)


@clip('walk_child', 'loco', tags=['child'])
def _():
    m = gait('rb:m_walk_neutral_02', k=1.2)
    E.damp(m, ['uaL', 'uaR'], 1.25); E.damp(m, ['hips'], 0.7); E.arms_out(m, 0.08)
    m.root[:, 1] = m.root[:, 1].mean() + (m.root[:, 1] - m.root[:, 1].mean()) * 1.4
    return E.plant_cycle(m)


@clip('run_child', 'loco', tags=['child'])
def _():
    m = gait('rb:m_run_neutral_01', k=1.15)
    E.arms_out(m, 0.1); E.damp(m, ['uaL', 'uaR'], 1.15)
    return E.seal(m)


@clip('walk_teen', 'loco', tags=['teen'])
def _():
    m = gait('rb:m_walk_cool_01', k=1.1)
    E.bend(m, 0.06, bones=('chest', 'chest2')); E.look(m, -0.05)
    return E.seal(m)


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


def air(spec, t0=0, t1=None, lp=False):
    m = load(spec, t0, t1); E.face(m, 'mean'); E.center(m)
    if lp: E.close_loop(m)
    return look_off(m, 0.5)


add('jump_start', 'move', lambda: air('ual:Jump_Start', 0, 0.7), posture='air', noik=True, **{'from': 'stand', 'to': 'air'})
add('jump_air', 'move', lambda: air('ual:Jump_Loop', lp=True), posture='air', noik=True)


@clip('jump_land', 'move', events=[[0.03, 'land']], **{'from': 'air', 'to': 'stand'})
def _():
    m = once('ual:Jump_Land', 0, 1.0, lock=False, k=1.2)
    E.soften(m, idle_ref(), 0.25, ['spine', 'chest', 'chest2', 'neck', 'head', 'uaL', 'uaR'])
    return E.lock_feet(m)


@clip('roll', 'move', noik=True, cancel=0.9)
def _():
    m = load('ual:Roll_RM', 0, 1.3); E.center(m, 'start'); m.shift([0, -np.percentile(E.lowest(m.cut(1.0)), 10), 0])
    E.extract_root(m, 0.1, keep=0.75)
    return look_off(m, 0)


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


@clip('kneel', 'seat', posture='kneel')
def _():
    m = load('gen:kneel_0', 0.8); E.face(m); E.center(m)
    E.above_floor(m); E.calm_head(m, 0.7, 0.6)
    return E.fold_loop(m, 0.8)


@clip('get_up', 'seat', noik=True, **{'from': 'lie', 'to': 'stand'})
def _():
    m = load('gen:getup_1', 1.0, 3.9)
    E.face(m, 'end'); E.center(m, 'start')
    m = m.retime(1.2); E.above_floor(m); E.extract_root(m, 0.3)
    return look_off(m, 0)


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


@clip('read', 'daily', props={'R': 'book', 'two': True}, tags=['upper'])
def _():
    m = loop('rb:m_idle_neutral_01', 8, 9, 1)
    ph = m.t() / m.dur * 2 * np.pi
    E.bend(m, 0.05); E.look(m, 0.42, 0.05 * np.sin(3 * ph))
    P = m.P(); C = m.W[:, 3]
    c = P[:, 3] + mv(C, [0, -0.16, 0.36])
    y = mv(C, norm([0, 0.62, 0.78])); z = mv(C, norm([0, 0.78, -0.62]))
    for s, g in (('R', -1), ('L', 1)):
        A.over(m, [dict(t=0, **{'h' + s: [0.15 * g, 1.08, 0.25], 'p' + s: [0.5 * g, -1, -0.3]})], 'chest')
        A.hold_prop(m, s, c, y, z, *BOOK, pole=mv(C, [0.6 * g, -1, -0.3]))
    m.hand('LR', 'paper'); m.c[:, CH['grip']] = 1
    return look_off(E.seal(m), 0.2)


@clip('pickup', 'daily')
def _():
    m = load('gen:pickup_1', 0.1, 3.2); E.place(m, 'start')
    P = m.P()
    if P[:, 9, 1].min() < P[:, 13, 1].min(): m = m.mirror()
    m = m.retime(1.3)
    t = float(np.argmin(m.p('handR')[:, 1]) / m.fps)
    m.meta['events'] = [[round(t, 3), 'take']]; m.meta['key'] = round(t, 3)
    m.hand('R', 'open', E.env(m, t - 0.6, t - 0.3, t - 0.15, t)); m.hand('R', 'grip', E.env(m, t - 0.15, t + 0.1))
    E.lock_feet(m)
    return look_off(m, 0)


@clip('interact', 'daily', mask='sideR', tags=['upper'], events=[[0.7, 'use']], key=0.7)
def _():
    keys = [dict(t=0, hR=[-0.18, 1.05, 0.25], pR=[-0.6, -1, -0.2], dR=[0.1, 0.2, 1], nR=[0.3, -0.6, 0.7]),
            dict(t=0.55, ease='out', hR=[-0.12, 1.2, 0.44]), dict(t=0.7, hR=[-0.12, 1.2, 0.48]), dict(t=0.95, hR=[-0.12, 1.2, 0.44]), dict(t=1.6, hR=[-0.18, 1.05, 0.25])]
    return arm_over(keys, 1.6, hand='point', w=(0, 0.5, 1.0, 1.6), bend=(0.06, 0.1, 0))


add('work_bench', 'work', lambda: look_off(loop('rb:m_work_table', 8, 9.5, 1.0, 10.5), 0.3))

# ------------------------------------------------------------------ fists
STANCE = -0.95      # pelvis heading of the shared left-lead stance


def lead_left(m, limb=None):
    """Mirror a take so that the left foot leads."""
    P = m.P()[0]; f = E.axis(E.heading(m, 'head')[0])
    if (P[B['ftL']] - P[B['ftR']]) @ f < 0:
        return m.mirror(), (limb[:-1] + ('R' if limb[-1] == 'L' else 'L')) if limb else None
    return m, limb


def fist(m):
    m.hand('LR', 'fist'); m.c[:, CH['look']] = 0.6
    m.meta.setdefault('tags', ['combat', 'fist']); return m


_guard = None
def fist_idle():
    global _guard
    if _guard is None:
        m, _ = lead_left(load('accad:E8_Bounce', 1.0, 7.0))
        a, b = E.best_window(m, 2.5, 4.5); m = m.take(np.arange(a, b + 1))
        E.face(m, 'mean', STANCE); E.center(m); E.ground(m)
        E.lower(m, (m.root[:, 1].mean() - m.root[:, 1]) * 0.5)
        # the raised guard of the striking takes, with the bounce's life
        g = E.aim_strike(load('accad:E1_JabLeft'), 'handL'); t = E.find_hit(g, 'handL')['t']; g = g.cut(t + 0.45, t + 0.7)
        g.turn(-wrap(E.heading(g)[0] - STANCE) * 0.6)
        live = m.copy(); E.overlay(m, g, np.maximum(E.ARMS, E.UPPER * 0.7))
        A.life(m, live, 0.6, ['uaL', 'uaR', 'faL', 'faR'])
        E.close_loop(m, 0.5); E.lock_feet(m)
        _guard = fist(m)
    return _guard.copy()


add('fist_idle', 'fight', fist_idle)


def strike(spec, limb, pre=0.35, post=0.55, k=1.15, root=False):
    m, limb = lead_left(load(spec), limb); E.aim_strike(m, limb)
    # stay near the shared stance so strikes chain without spinning
    off = wrap(E.heading(m)[0] - STANCE); m.turn(-off * 0.6)
    h = E.find_hit(m, limb)
    m = m.cut(max(0, h['t'] - pre), h['t'] + post)
    E.center(m, 'start'); E.ground(m); m = m.retime(k)
    if root: E.extract_root(m, 0.12)
    g = fist_idle(); E.settle(m, g, 0.12, start=True); E.settle(m, g, 0.25)
    E.lock_feet(m)
    m.meta['hits'] = [E.find_hit(m, limb)]
    return fist(m)


add('fist_jab', 'fight', lambda: strike('accad:E1_JabLeft', 'handL', 0.25, 0.5))
add('fist_cross', 'fight', lambda: strike('accad:E4_CrossRight', 'handR', 0.35, 0.65))
add('fist_kick', 'fight', lambda: strike('accad:G2_FrontKick', 'ftR', 0.55, 0.75, root=True))


@clip('fist_walk', 'fight')
def _():
    m = E.retime(E.cycle(lead_left(load('accad:E3_Advance'))[0], 0, find=dict(lo=0.6, hi=1.6, start=1.0, end=4.5)), 1.3)
    g = fist_idle(); E.overlay(m, E.hold(g, 0, 0.2), E.ARMS, 0.8)
    return fist(E.seal(m))

# ------------------------------------------------------------------ sword
import sword as S
for n, f in [('sword_idle', S.idle), ('sword_walk', S.gait), ('sword_attack', S.attack), ('sword_attack_2', S.attack2),
             ('sword_heavy', S.heavy), ('sword_thrust', S.thrust), ('sword_block', S.block)]:
    add(n, 'fight', f)
add('sword_back', 'fight', lambda: S.gait(np.pi))
add('sword_l', 'fight', lambda: S.gait(np.pi / 2, 0.45))
add('sword_r', 'fight', lambda: S.gait(-np.pi / 2, 0.45))


# ------------------------------------------------------------------ reactions
TORSO = ['spine', 'chest', 'chest2', 'neck', 'head']


def react(spec, dur=1.2, k=1.3, amp=1.0, snap=0.12):
    """A hit reaction: starts on the impact, with the recoil pulled forward."""
    m = load(spec); t0 = max(0, E.onset(m, 1.0) - 0.03); m = m.cut(t0, t0 + dur)
    tr = m.root[-1] - m.root[0]
    if np.hypot(tr[0], tr[2]) > 0.2: m.turn(np.pi - np.arctan2(tr[0], tr[2]))
    else: E.face(m, 'start', bone='head')
    E.center(m, 'start'); E.ground(m)
    if amp != 1: E.with_feet(m, lambda q: E.amplify(q, amp, TORSO))
    P = m.P(); d = np.linalg.norm(P[:, 5] - P[0, 5] - (m.root - m.root[0]), axis=1); pk = np.argmax(d[:m.f(0.6)]) / m.fps
    if pk > snap: m = E.warp(m, [(0, 0), (snap, pk), (snap + (m.dur - pk) / k, m.dur)])
    else: m = m.retime(k)
    E.extract_root(m, 0.12); E.lock_feet(m)
    m.meta['cancel'] = round(m.dur * 0.6, 3)
    return look_off(m, 0)


add('hit_front', 'react', lambda: react('gen:hit_2', 1.3, 1.4, 1.2), tags=['combat'])
add('hit_head', 'react', lambda: react('gen:hithead_1', 1.0, 1.2, 1.3), tags=['combat'])
add('stagger', 'react', lambda: react('gen:stagger_1', 2.3, 1.25, 1.1, 0.2), tags=['combat'])


def dodge(mirror=False):
    m = load('gen:dodge_0'); t0 = max(0, E.onset(m, 1.2) - 0.08); m = m.cut(t0, t0 + 1.25)
    tr = m.root[-1] - m.root[0]; m.turn(np.pi / 2 - np.arctan2(tr[0], tr[2]))
    E.center(m, 'start'); E.ground(m); m = m.retime(1.5)
    if mirror: m = m.mirror()
    E.extract_root(m, 0.1); E.lock_feet(m); m.hand('LR', 'loose')
    m.meta['key'] = round(float(np.argmin(m.root[:, 1]) / m.fps), 3)
    return look_off(m, 0.3)


add('dodge_l', 'react', dodge, tags=['combat'])
add('dodge_r', 'react', lambda: dodge(True), tags=['combat'])


def death():
    m = load('gen:die_2', 0.15, 2.9); E.face(m, 'start'); E.center(m, 'start')
    m = m.retime(1.2); E.above_floor(m)
    E.extract_root(m, 0.3)
    t = float(np.argmax(m.root[:, 1] < 0.25) / m.fps); m.meta['events'] = [[round(t, 3), 'thud']]
    return look_off(m, 0)


add('die_back', 'react', death, hold=True, **{'from': 'stand', 'to': 'lie'})


@clip('dead_back', 'react', posture='lie', tags=['dead'], hold=True)
def _():
    m = death(); m = E.hold(m, len(m) - 1, 0.5); m.rm = None; m.loop = True; m.meta.pop('events'); E.center(m)
    return m


def build(name):
    fn, meta = CLIPS[name]
    m = fn()
    for k, v in meta.items():
        if k in ('events', 'key') and k in m.meta: continue
        m.meta[k] = v
    m.aux = {}
    return E.finish(m)
