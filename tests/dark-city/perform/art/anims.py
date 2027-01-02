"""Every pose, act and gait, as clips in assets/perform/anims.bin.
python anims.py [names...]"""
import sys, os, pickle
import numpy as np
from multiprocessing import Pool
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d
from skel import Pack, OUT, WORK, norm
from skel import TRACKS, PARENT
from mocap import *
from poise import *

CLIPS = {}
def clip(name, **meta):
    def deco(fn): CLIPS[name] = (fn, meta); return fn
    return deco
def add(name, fn, **meta): CLIPS[name] = (fn, meta)


SEAT = .45 + .105   # hip joint over a 0.45 m seat


def cap(src, t0=0., dur=6., fps=10, k=.8):
    """A loop cut from a captured clip."""
    c = rb(src); c = c.cut(t0, min(c.dur, t0 + dur + k)).centred()
    return c.looped(k).rate(fps)


def once(src, t0=0., t1=None, fps=15, speed=1.): return rb(src).cut(t0, t1).centred(True).rate(fps, speed)
def U(name, fps=15, **kw): return ual(name, **kw).centred().rate(fps)
def U1(name, fps=20, speed=1., t0=0, t1=None): return ual(name, loop=False).cut(t0, t1).centred(True).rate(fps, speed)


def seated(c, y=SEAT):
    """Moves a seated clip so the hips rest over the origin at seat height, feet kept on the floor."""
    o = c.root.mean(0); d = V(-o[0], y - o[1], -o[2] - .02)
    def fn(p, t, ph):
        feet = {sd: p.P['foot' + sd].copy() for sd in 'LR'}
        keep = {sd: (p.W['foot' + sd], p.P['shin' + sd] - p.P['thigh' + sd]) for sd in 'LR'}
        p.move(d)
        for sd in 'LR':
            f = feet[sd] + d * [1, 0, 1]; f[1] = max(f[1], ANK); p.leg(sd, f, pole=keep[sd][1] + V(0, .3, .3), F=keep[sd][0])
    return edit(c, fn)


def phase0(c):
    """Starts a gait where the left foot is furthest forward."""
    z = c.P()['footL'][:, 2] - c.root[:, 2]; i = int(np.argmax(z)); return c.take(np.roll(np.arange(len(c)), -i))


def gait(src, fps=30, cycles=1):
    c = phase0(rb(src)).rate(fps); c.meta['cycles'] = cycles; return c


BASE = {}
def idle0(i=0):
    if 'i' not in BASE: BASE['i'] = rb('m_idle_neutral_01').centred()
    return Pose.of(BASE['i'], i)


def live(secs=6., src='m_idle_neutral_01', t0=0., fps=10):
    """Captured standing, to be re-posed."""
    return cap(src, t0, secs, fps)


def over(fn, secs=6., fps=10, src='m_idle_neutral_01', t0=0.): return edit(live(secs, src, t0, fps), fn)


def act(fn, secs, fps=20):
    """A one-shot built on the standing pose."""
    b = idle0()
    def f(t, ph):
        p = b.copy(); r = fn(p, t, ph); return r or p
    return bake(f, secs, fps, False)


# ================================================================== gaits
for sx in 'mf':
    add(f'{sx}_walk', lambda sx=sx: gait(f'{sx}_walk_neutral_01'))
    add(f'{sx}_walkSlow', lambda sx=sx: gait(f'{sx}_walk_slow_01'))
    add(f'{sx}_walkFast', lambda sx=sx: gait(f'{sx}_walk_fast_01'))
    add(f'{sx}_run', lambda sx=sx: gait(f'{sx}_run_neutral'))
    add(f'{sx}_sprint', lambda sx=sx: gait(f'{sx}_run_fast_01'))
    add(f'{sx}_jog', lambda sx=sx: gait(f'{sx}_run_slow_01'))
add('m_stroll', lambda: gait('m_walk_cool_01')); add('f_stroll', lambda: gait('f_walk_self-assured'))
add('limp', lambda: gait('m_walk_bruised', 24, 2)); add('stagger', lambda: gait('m_walk_drunk', 24, 2))


@clip('sneak')
def _():
    c = gait('m_walk_slow_01', 24)
    def fn(p, t, ph):
        p.hold_feet(lambda q: (q.move((0, -.13, -.03)), q.turn('hips', R(14)), q.bend(14), q.look(-22)))
        for sd in 'LR': p.arm(sd, (.1, -.72, .38 + .06 * S(ph, 1, 0 if sd == 'L' else .5)), (.6, -.6, -.6), (-.6, -.6, .3), (0, -.5, 1), .4)
    return edit(c, fn)


@clip('carry')
def _():
    c = gait('m_walk_slow_01', 24)
    def fn(p, t, ph):
        p.bend(-6); carry_arms(p)
    return edit(c, fn)


def carry_arms(p):
    p.reach('L', p.chest(.2, -.2, .42), (.5, -1, -.3), (-.2, 1, 0), (-.3, .1, 1), .5)
    p.reach('R', p.chest(-.2, -.2, .42), (.5, -1, -.3), (-.2, 1, 0), (-.3, .1, 1), .5)


@clip('glide', cycles=1)
def _():
    """The Strangers do not so much walk as advance."""
    def fn(t, ph):
        p = Pose((0, HIP + .05 + .012 * S(ph), 0), R(7, 2 * S(ph), 0)); p.torso(3, -2 * S(ph), 0, -6)
        for sd, sg in (('L', 1), ('R', -1)): p.limb(sd, -6 + 3 * S(ph, 1, .25 * sg) + (4 if sg > 0 else 0), 1, 8 + 6 * (sg < 0), 38)
        p.both(A((.16, -.93, -.12 + .03 * S(ph)), (.3, 0, -1), (-1, 0, -.4), (.08, -1, -.05), .35))
        return p
    c = bake(fn, 2.4, 12); c.speed = 1.6; return c


# ================================================================== standing
for sx in 'mf':
    for n, src, t0, d, fps in (('idle', 'idle_neutral_01', 0, 8, 8), ('idle2', 'idle_neutral_02', 1, 8, 8), ('nervous', 'idle_nervous_01', 2, 7, 10),
                               ('listen', 'gestic_listen_neutral_01', 2, 7, 8), ('talk', 'gestic_talk_neutral_01', 1, 8, 12), ('talk2', 'gestic_talk_neutral_02', 3, 8, 12),
                               ('talkAngry', 'gestic_talk_angry_01', 2, 7, 12), ('talkSad', 'gestic_talk_sad_01', 2, 7, 10), ('talkNervous', 'gestic_talk_nervous_01', 2, 7, 12),
                               ('think', 'gestic_thoughtful_01', 2, 6, 8), ('work', 'work_mid', 0, 6, 12), ('crouch', 'crouch_idle', 0, 5, 8),
                               ('idle3', 'idle_waiting_01', 1, 7, 8), ('sadIdle', 'gestic_listen_sad_01', 2, 6, 8)):
        add(f'{sx}_{n}', lambda sx=sx, src=src, t0=t0, d=d, fps=fps: cap(f'{sx}_{src}', t0, d, fps))
    add(f'{sx}_sit', lambda sx=sx: seated(cap(f'{sx}_sit_chair_idle_neutral_01', 0, 7, 8)), seat=1)
    add(f'{sx}_sitTable', lambda sx=sx: seated(cap(f'{sx}_sit_table_idle_neutral_01', 0, 7, 8)), seat=1)
    add(f'{sx}_sit2', lambda sx=sx: seated(cap(f'{sx}_sit_chair_idle_relaxed_01', 0, 7, 8)), seat=1)
add('m_proud', lambda: cap('m_gestic_talk_self_assured_01', 2, 7, 10)); add('f_proud', lambda: cap('f_gestic_talk_self-assured_01', 2, 7, 10))
add('angryIdle', lambda: cap('m_idle_angry_01', 2, 6, 8))
add('armsCrossed', lambda: graft(live(5), U('Idle_FoldArms_Loop', 10), ARMS + ['upperChest']))
add('leanRail', lambda: U('Idle_Rail_Loop', 8))
add('dazed', lambda: cap('m_idle_drunk_01', 1, 7, 10))
add('stagger_p', lambda: edit(cap('m_drunk_gestic_01', 1, 6, 10), lambda p, t, ph: p.bend(6 * S(ph), 0, 6 * S(ph, 1, .25))))


def grasp(p, sd, at, pole, palm, point, grip=.5, **kw):
    """As reach, but puts the palm itself at `at`."""
    sg = 1 if sd == 'L' else -1; d = p.W['upperChest'] @ norm(np.asarray(point, float) * [sg, 1, 1])
    return p.reach(sd, np.asarray(at) - d * .09, pole, palm, point, grip, **kw)


def _read(p, t, ph):
    """Something held up before the chest in both hands."""
    p.bend(4); p.look(24 + 2 * S(ph, 2), 5 * S(ph, 3))
    b = .006 * S(ph, 2)
    for sd, sg in (('L', 1), ('R', -1)): grasp(p, sd, p.chest(sg * .1, -.12 + b, .42), (.5, -1, -.2), (-.5, .6, -.6), (-.3, .6, .75), .45)


def _write(p, t, ph):
    """Scribbling in a notebook held in the left hand."""
    p.bend(5); p.look(26, 4 * S(ph, 2))
    grasp(p, 'L', p.chest(.06, -.17, .4), (.5, -1, -.2), (-.3, .9, -.3), (-.5, .3, .8), .4)
    x = -.02 + .05 * S(ph, 2) + .012 * S(ph, 17); z = .4 + .012 * S(ph, 13, .25) + .02 * S(ph, 2, .25)
    grasp(p, 'R', p.chest(x, -.12, z), (.6, -1, -.2), (-.6, -.8, 0), (-.6, -.2, .8), .7)


def _examine(p, t, ph):
    """Studying one's own hands."""
    p.bend(5); p.look(22, 6 * S(ph)); k = .5 + .5 * S(ph)
    grasp(p, 'R', p.chest(-.07, -.06, .38), (.6, -1, -.2), (-.5 + .3 * k, .8, -.5), (-.5, .4, .75), .15 + .2 * k)
    grasp(p, 'L', p.chest(.08, -.1, .36), (.6, -1, -.2), (-.6, .7, -.4), (-.6, .3, .7), .25)


def _phone(p, t, ph):
    """A receiver held to the right ear."""
    p.look(4 + 2 * S(ph, 2), 3 * S(ph), 7)
    grasp(p, 'R', p.headp(-.125, -.03, .035), (.5, -1, .4), (-1, 0, -.1), (-.1, 1, -.25), .8)


for sx in 'mf':
    for n, fn, d, fps in (('read', _read, 8, 8), ('write', _write, 6, 15), ('examine', _examine, 6, 8), ('holdPhone', _phone, 6, 8)):
        add(f'{sx}_{n}', lambda sx=sx, fn=fn, d=d, fps=fps: over(fn, d, fps, f'{sx}_idle_neutral_01'))


@clip('drink', gripR='cup')
def _():
    def fn(p, t, ph):
        k = env(ph, .45, .6, .72, .88); p.look(-12 * k)
        lo = p.chest(-.16, -.16, .32); hi = p.headp(-.05, -.1, .27)
        p.reach('R', lerp(lo, hi, k), (.5, -1, -.2), (-1, 0, 0), lerp(V(.2, .1, 1), V(-.5, .3, .8), k), .7)
    return over(fn, 6, 12)


@clip('smoke')
def _():
    def fn(p, t, ph):
        k = env(ph, .3, .45, .58, .75); p.look(-8 * env(ph, .7, .8, .9, 1))
        lo = p.chest(-.2, -.12, .3); hi = p.headp(-.07, -.09, .24)
        p.reach('R', lerp(lo, hi, k), (.5, -1, -.2), lerp(V(-1, .3, 0), V(-.3, .2, -1), k), lerp(V(-.2, .6, .8), V(-.5, .8, -.2), k), .45)
        p.reach('L', p.chest(-.12, -.2, .24), (.5, -1, 0), (0, 0, -1), (-1, 0, .2), .3)
    return over(fn, 7, 10)


@clip('handsHips')
def _():
    def fn(p, t, ph):
        p.bend(-3)
        for sd, sg in (('L', 1), ('R', -1)): p.reach(sd, p.at('hips', (sg * .2, .13, .0)), (1, .1, -.5), (-1, -.2, 0), (-.3, -.6, .7), .2)
    return over(fn)


@clip('still', still=1)
def _():
    """Strangers at rest: upright, motionless but for the head."""
    def fn(t, ph):
        p = stand(ph, 0, -.01, lean=0, nod=2, tilt=4 * S(ph), look=5 * S(ph, 1, .3), sway=.3)
        return p.both(A((.1, -.965, .08), (.3, 0, -1), (-1, 0, -.3), (0, -1, .15), .3))
    return bake(fn, 8, 6)


@clip('stoop', posed=1)
def _():
    """Schreber's carriage: rounded, guarded, weight off the bad leg."""
    def fn(p, t, ph):
        p.hold_feet(lambda q: (q.move((.03, -.02, 0)), q.turn('hips', R(0, 0, 3)), q.bend(13, 0, -5), q.look(-8, 0, 5)))
        p.reach('L', p.chest(.03, -.2, .27), (.6, -1, -.3), (-1, 0, -.3), (-.8, -.3, .5), .45, k=.85)
        p.reach('R', p.chest(-.03, -.22, .29), (.6, -1, -.3), (-1, 0, -.3), (-.8, -.3, .5), .45, k=.85)
    return over(fn, 7, 8)


@clip('elder')
def _():
    """Mr. Book, leaning on his cane."""
    def fn(t, ph):
        p = stand(ph, .5, .02, lean=14, nod=-12, look=6 * S(ph), sway=.5, drop=.02)
        p.reach('R', V(-.3, .93, .22), (.6, -.3, -1), (-.3, -1, 0), (-.2, -.3, 1), .9)
        return p.arm('L', **hang(.05, .03))
    return bake(fn, 6, 8)


# ================================================================== sitting and lying
def sit0(lean=0, yaw=0, roll=0, nod=0, look=0, tilt=0, y=SEAT, z=-.02, pitch=0, spread=.14, fz=.42):
    p = Pose((0, y, z), R(pitch)); p.torso(lean, yaw, roll, nod, look, tilt)
    for sd, sg in (('L', 1), ('R', -1)): p.leg(sd, (sg * spread, ANK, fz), sg * 8, (sg * .15, .6, 1))
    return p


def lap(p, k=1.):
    for sd, sg in (('L', 1), ('R', -1)): p.reach(sd, p.P['shin' + sd] + V(0, .1, -.14), (.5, -.6, -.6), (0, -1, 0), (-.1, -.2, 1), .3, k=k)
    return p


add('sitTalk', lambda: graft(seated(cap('m_sit_chair_idle_neutral_01', 0, 7, 10)), cap('m_gestic_talk_neutral_01', 1, 7, 10), ARMS + ['neck', 'head']), seat=1)


@clip('sitSlump', seat=1, shut=1)
def _():
    def fn(t, ph):
        # folded over a table or counter, the head resting on crossed forearms
        b = S(ph, 2); p = sit0(40 + b, 4, 3, 22, 30, 12, pitch=8, fz=.36)
        p.reach('L', V(.1, .86, .42), (1, -.2, 0), (0, -1, 0), (-1, 0, .2), .3); p.reach('R', V(-.1, .88, .46), (1, -.2, 0), (0, -1, 0), (-1, 0, .1), .3)
        return p
    return bake(fn, 6, 6)


@clip('sitDrive', seat=1)
def _():
    def fn(t, ph):
        a = 8 * S(ph); p = sit0(0, 0, 0, 4, 4 * S(ph, 1, .2), pitch=-8, fz=.55)
        for sd, sg in (('L', 1), ('R', -1)):
            # hands at ten and two on a wheel 0.44 m above and 0.42 m ahead of the hips
            c = V(0, SEAT + .44, .42); o = R(-30) @ R(0, 0, a) @ V(sg * .175, .07, 0)
            grasp(p, sd, c + o, (.6, -1, -.2), (-1, 0, .4), (-.2, .5, 1), .85)
        return p
    return bake(fn, 6, 8)


@clip('sitWheelchair', seat=1)
def _():
    def fn(t, ph):
        p = sit0(4 + S(ph), 0, 0, 4, 5 * S(ph, 1, .3), y=SEAT + .03, pitch=-6, spread=.13, fz=.45)
        for sd, sg in (('L', 1), ('R', -1)):
            p.leg(sd, (sg * .13, .16, .45), sg * 5, (0, .6, 1)); p.reach(sd, V(sg * .25, .74, .16), (.4, -.5, -1), (0, -1, 0), (0, -.1, 1), .4)
        return p
    return bake(fn, 6, 6)


@clip('sitGround')
def _():
    def fn(t, ph):
        p = Pose((0, .13, -.1), R(-18)); p.torso(30 + S(ph), 0, 0, 5, 6 * S(ph, 1, .3))
        for sd, sg in (('L', 1), ('R', -1)):
            p.leg(sd, (sg * .16, ANK, .38 + .04 * sg), sg * 10, (sg * .3, 1, .3)); p.reach(sd, p.P['shin' + sd] + V(-sg * .02, .06, .06), (1, -.5, 0), (-.3, -1, 0), (-.5, -.5, .6), .35)
        return p
    return bake(fn, 6, 6)


@clip('sitBath')
def _():
    def fn(t, ph):
        p = Pose((0, .14, -.15), R(-28)); p.torso(14 + S(ph), 0, 0, 12)
        for sd, sg in (('L', 1), ('R', -1)):
            p.leg(sd, (sg * .13, .1, .55), sg * 8, (sg * .2, 1, .2), pitch=-20); p.reach(sd, V(sg * .33, .42, .12), (.6, -1, -.5), (0, -1, 0), (.1, -.2, 1), .4)
        return p
    return bake(fn, 6, 6)


@clip('recline')
def _():
    def fn(t, ph):
        p = Pose((0, .2, 0), R(-55)); p.torso(18 + S(ph), 0, 0, 25, 5 * S(ph, 1, .3))
        p.leg('L', (.14, .1, .82), 10, (0, 1, 0), pitch=-40); p.leg('R', (-.16, ANK, .5), -10, (-.2, 1, .2))
        p.reach('L', V(.3, .12, -.25), (.5, 0, -1), (0, -1, 0), (.2, 0, 1), .2, world=True); p.reach('R', p.chest(-.05, -.2, .2), (1, -.5, 0), (0, 0, -1), (-1, -.3, 0), .3)
        return p
    return bake(fn, 6, 6)


def lying(y=.12, z=.08, roll=0):
    """On the back, head toward -Z, centred on the origin."""
    return Pose((0, y, z), R(-90) @ R(0, roll, 0))


@clip('lie', lie=1)
def _():
    def fn(t, ph):
        p = lying(); p.torso(2 + S(ph) * .8, 0, 0, 8, 12)
        p.limb('L', 2, 6, 4, 30, 15); p.limb('R', 4, 7, 8, 30, 20)
        p.arm('L', **A((.3, -.92, -.02), (1, 0, -.3), (-.5, 0, 1), (.2, -1, 0), .3)); p.arm('R', **A((.22, -.9, .12), (1, 0, -.5), (-.3, 0, -1), (-.4, -1, .1), .3))
        return p
    return bake(fn, 5, 4)


@clip('lieSide', lie=1)
def _():
    def fn(t, ph):
        p = Pose((0, .19, .05), R(-90) @ R(0, 90, 0)); p.torso(18 + S(ph), 0, 0, 10, 0, 8)
        p.limb('L', 55, -4, 70, 25); p.limb('R', 40, 6, 60, 25)
        p.arm('L', **A((-.25, -.2, .6), (0, -1, .3), (1, 0, 0), (-.2, .8, .5), .4)); p.arm('R', **A((-.3, -.6, .5), (.3, -.5, -1), (-1, 0, 0), (-.3, -.6, .7), .4))
        return p
    return bake(fn, 5, 4)


@clip('lieStrapped', lie=1)
def _():
    def fn(t, ph):
        k = max(0, S(ph, 2)) ** 2; p = lying(); p.torso(-3 * k + 1, 3 * S(ph), 0, 10 + 8 * k, 18 * S(ph))
        p.limb('L', 1, 5, 2 + 6 * k, 20); p.limb('R', 1, 5, 2, 20)
        p.both(A((.42, -.88, 0), (1, 0, -.5), (0, 0, 1), (.4, -1, 0), .6 + .4 * k))
        return p
    return bake(fn, 4, 10)


@clip('kneel')
def _():
    def fn(t, ph):
        p = Pose((0, .56, 0), R(4)); p.torso(10 + S(ph), 0, 0, 10)
        p.leg('L', (.16, ANK, .4), 8, (0, 1, .6)); p.leg('R', (-.14, .13, -.42), 0, (0, -.7, 1), 70, -70)
        p.reach('L', p.P['shinL'] + V(0, .08, -.05), (.6, -.5, -.6), (0, -1, 0), (-.2, -.4, 1), .3); p.arm('R', **hang(.2))
        return p
    return bake(fn, 5, 6)


@clip('kneel2')
def _():
    def fn(t, ph):
        p = Pose((0, .54, 0), R(4)); p.torso(8 + S(ph), 0, 0, 14)
        for sd, sg in (('L', 1), ('R', -1)): p.leg(sd, (sg * .13, .12, -.4), 0, (0, -.6, 1), 70, -70)
        return p.both(A((.0, -.92, .25), (.5, 0, -1), (-1, 0, 0), (-.1, -1, .4)))
    return bake(fn, 5, 6)


# ================================================================== sleep
@clip('sleepStand', shut=1)
def _():
    """Taken by sleep where they stood."""
    def fn(t, ph):
        b = S(ph, 2); p = stand(ph, .8, .02, lean=12 + b, roll=3, nod=38 + 2 * b, look=8, tilt=14, sway=.6, drop=.035)
        return p.both(A((.06, -.95, .22), (.3, 0, -1), (-1, 0, -.5), (0, -1, .25), .3, lift=-4), A((.08, -.95, .18), (.3, 0, -1), (-1, 0, -.5), (0, -1, .2), .3, lift=-4))
    return bake(fn, 7, 6)


@clip('sleepStand2', shut=1)
def _():
    def fn(t, ph):
        b = S(ph, 2); p = stand(ph, -.8, .03, lean=-4 + b, roll=-5, nod=-18, look=-10, tilt=-24, sway=.6, drop=.04)
        return p.both(A((.1, -.96, .05), (.3, 0, -1), (-1, 0, -.5), (0, -1, .1), .3, lift=-4))
    return bake(fn, 7, 6)


@clip('sleepSlump', seat=1, shut=1)
def _():
    """Asleep in a chair, sunk back with the head fallen aside."""
    def fn(t, ph):
        b = S(ph, 2); p = sit0(22 + b, -4, 6, 34, 14, 16, pitch=-4, fz=.46)
        p.reach('L', p.P['shinL'] + V(.02, .1, -.16), (.5, -.6, -.6), (0, -1, 0), (-.1, -.2, 1), .3)
        p.arm('R', **A((.3, -.93, .1), (.3, 0, -1), (-1, 0, 0), (.1, -1, .2), .3, lift=-4))
        return p
    return bake(fn, 7, 6)


@clip('talkAlien', still=1)
def _():
    """Strangers speak without gesturing: a slow tilt of the head, one hand barely raised."""
    def fn(t, ph):
        k = env(ph, .2, .4, .6, .8)
        p = stand(ph, 0, -.01, lean=3, nod=4, tilt=9 * S(ph), look=4 * S(ph, 1, .3), sway=.3)
        return p.both(A((.1, -.965, .08), (.3, 0, -1), (-1, 0, -.3), (0, -1, .15), .3), A(tuple(lerp(V(.1, -.965, .08), V(-.1, -.55, .6), k)), (.4, -.6, -.6), tuple(lerp(V(-1, 0, -.3), V(-.3, 1, 0), k)), tuple(lerp(V(0, -1, .15), V(-.3, .1, 1), k)), .3))
    return bake(fn, 8, 8)


@clip('sleepCounter', shut=1)
def _():
    """Folded forward, as over a counter."""
    def fn(t, ph):
        b = S(ph, 2); p = Pose((0, HIP * .93, -.12), R(30)); p.torso(38 + b, 0, 3, 20, 30, 10)
        for sd, sg in (('L', 1), ('R', -1)): p.leg(sd, (sg * .14, ANK, -.08), sg * 10)
        return p.both(A((.05, -.5, .75), (.8, -.5, 0), (0, -1, 0), (-.5, -.2, 1), .3))
    return bake(fn, 7, 6)


@clip('sleepWall', shut=1)
def _():
    def fn(t, ph):
        b = S(ph, 2); p = Pose((0, HIP * .93, -.12), R(-8, 0, 4)); p.torso(2 + b, 0, 5, 32, 15, 18)
        p.leg('L', (.16, ANK, .2), 15); p.leg('R', (-.1, ANK, .12), -5)
        return p.both(A((.12, -.96, .1), (.3, 0, -1), (-1, 0, 0), (0, -1, .1), .3, lift=-3))
    return bake(fn, 7, 6)


@clip('leanWall')
def _():
    def fn(t, ph):
        p = Pose((0, HIP * .95, -.1), R(-8)); p.torso(6 + S(ph) * .6, 0, 0, 6, 10 * S(ph, 1, .2))
        p.leg('L', (.13, ANK, .22), 10); p.leg('R', (-.13, .38, -.12), 0, (0, 0, 1), 60)
        p.reach('L', p.chest(-.13, -.08, .24), (.6, -1, .2), (0, 0, -1), (-1, .2, 0), .4); p.reach('R', p.chest(.13, -.04, .27), (.6, -1, .2), (0, 0, -1), (-1, .2, 0), .4)
        return p
    return bake(fn, 6, 6)


# ================================================================== fear, force, work, music
@clip('cower', mood='fear')
def _():
    def fn(t, ph):
        j = lwob(ph, 1, 9) * .6; p = stand(ph, 0, .05, lean=28, yaw=-15, nod=15, look=25, drop=.2, sway=.3)
        p.reach('L', p.headp(.1, .08 + j * .01, .2), (.5, -1, .3), (0, 0, 1), (-.5, 1, 0), .3); p.reach('R', p.headp(-.08, .12, .22), (.5, -1, .3), (0, 0, 1), (-.5, 1, 0), .3)
        return p
    return bake(fn, 3, 12)


@clip('handsUp', mood='tense')
def _():
    return over(lambda p, t, ph: (p.bend(-4), p.both(A((.42, .5 + .02 * S(ph, 2), .18), (1, -1, 0), (0, 0, 1), (.1, 1, 0), .05, lift=6)))[0], 4, 8)


def aim_arms(p, kick=0.):
    p.reach('R', p.chest(-.1, .1 + .05 * kick, .56 - .05 * kick), (.6, -1, 0), (-1, 0, 0), (.1, .05 + .5 * kick, 1), .9, fwd=10)
    p.reach('L', p.chest(-.06, .07 + .05 * kick, .54 - .05 * kick), (.6, -1, 0), (-1, .3, 0), (-.3, .1 + .5 * kick, 1), .8, fwd=14)


@clip('aim', mood='stern', gripR='gun')
def _():
    def fn(t, ph):
        p = stand(ph, 0, .06, lean=5, yaw=-8, look=8, nod=4, drop=.03, step=.1, sway=.4); aim_arms(p); return p
    return bake(fn, 4, 8)


@clip('aimRifle', mood='stern', gripR='gun')
def _():
    def fn(t, ph):
        p = stand(ph, 0, .07, lean=8, yaw=-30, look=30, nod=10, tilt=-8, drop=.04, step=.14, sway=.4)
        p.reach('R', p.chest(-.14, .06, .26), (1, -.6, -.3), (-1, 0, 0), (.3, .1, 1), .9); p.reach('L', p.chest(.02, .08, .55), (.5, -1, 0), (-.5, 1, 0), (-.5, .2, 1), .8, fwd=15)
        return p
    return bake(fn, 4, 8)


@clip('holdUp')
def _():
    return over(lambda p, t, ph: (p.look(2), p.reach('R', p.chest(-.2, .2 + .01 * S(ph), .42), (.6, -1, 0), (-.6, 0, 1), (0, 1, .2), .6))[0], 5, 8)


@clip('playAccordion')
def _():
    def fn(t, ph):
        o = .5 + .5 * S(ph, 2); p = stand(ph, .5, .03, lean=-3, roll=4 * S(ph), nod=8, tilt=6 * S(ph), look=8 * S(ph, 1, .2))
        grasp(p, 'R', p.chest(-.2, -.12, .32), (.8, -1, 0), (-1, 0, 0), (0, .2, 1), .5); grasp(p, 'L', p.chest(.2 + .14 * o, -.14 - .04 * o, .33), (.8, -1, 0), (-1, 0, 0), (0, .2, 1), .5)
        return p
    return bake(fn, 4, 12)


@clip('sitAccordion', seat=1, over='arms')
def _():
    """Playing an accordion on the lap."""
    def fn(t, ph):
        o = .5 + .5 * S(ph, 2); p = sit0(4, 0, 3 * S(ph), 10, 6 * S(ph, 1, .2), 5 * S(ph), pitch=-4, spread=.16, fz=.42)
        grasp(p, 'R', V(-.21, SEAT + .27, .3), (.8, -1, -.2), (-1, 0, 0), (0, .2, 1), .5)
        grasp(p, 'L', V(.17 + .12 * o, SEAT + .26 - .03 * o, .3), (.8, -1, -.2), (-1, 0, 0), (0, .2, 1), .5)
        return p
    return bake(fn, 4, 12)


@clip('sing', mood='tender', sing=1)
def _():
    def fn(p, t, ph):
        p.bend(-4 + 3 * S(ph, 2), 6 * S(ph), 3 * S(ph, 1, .25)); p.look(-6 + 4 * S(ph, 2), 8 * S(ph), 5 * S(ph, 1, .1))
        p.reach('R', p.chest(-.04, -.02, .3), (.5, -1, 0), (-1, 0, 0), (-.3, .3, 1), .8)
        k = .5 + .5 * S(ph); p.arm('L', **mixa(A((.15, -.8, .35), (.5, -.5, -1), (-.5, 0, 1), (0, -.6, 1), .2), A((.5, -.35, .6), (.5, -1, -.3), (-.3, .6, .7), (.5, .2, 1), .1), k))
    return over(fn, 8, 10, 'f_idle_neutral_01')


@clip('playPiano', seat=1)
def _():
    def fn(t, ph):
        p = sit0(10, 4 * S(ph), 3 * S(ph), 12, 10 * S(ph))
        for sd, sg in (('L', 1), ('R', -1)):
            p.reach(sd, V(sg * .16 + .08 * S(ph, 1, .3 * sg), .78 + .02 * max(0, S(ph, 8, .5 * sg)), .35), (.6, -1, -.3), (0, -1, 0), (0, -.3, 1), .35)
        return p
    return bake(fn, 4, 15)


@clip('playBass')
def _():
    def fn(t, ph):
        p = stand(ph, .3, .06, lean=8 + 2 * S(ph, 4), yaw=10, nod=10 + 3 * S(ph, 4))
        p.reach('L', p.chest(.2, .28 + .05 * S(ph), .36), (1, -.6, 0), (-1, 0, .3), (-.5, .5, .5), .7)
        p.reach('R', p.chest(.02 + .03 * S(ph, 8), -.22, .4), (1, -.3, -.3), (-1, 0, -.5), (-.6, -.5, .5), .5)
        return p
    return bake(fn, 4, 15)


@clip('sweep')
def _():
    def fn(t, ph):
        s = S(ph, 2); p = stand(ph, 0, .07, lean=18, yaw=14 * s, nod=18, drop=.04, step=.1)
        top = p.chest(-.14, -.1, .3); lo = p.chest(.1 + .14 * s, -.36, .52)
        p.reach('R', top, (.8, -.5, -.5), (-1, 0, 0), (-.5, -.3, 1), .9); p.reach('L', lo, (.8, -.5, -.3), (-1, 0, 0), (-.3, -.5, 1), .9)
        return p
    return bake(fn, 3, 12)


# ================================================================== tuning
def temple(p, sd='R', k=1., j=0.):
    sg = 1 if sd == 'L' else -1
    return p.reach(sd, p.headp(sg * .15, -.03 + j, .13), (.7, -1, .3), (-1, 0, -.2), (-.45, 1, -.1), .55, k=k)


@clip('tune', mood='firm', hand='temple', tune=1)
def _():
    """Two fingers to the temple, the other hand feeling for the thing."""
    def fn(t, ph):
        j = lwob(ph, 2, 7); p = stand(ph, .3, .05, lean=7, yaw=-6, nod=10 + j, look=6, tilt=-4, drop=.02, step=.06, sway=.5)
        temple(p, 'R', j=j * .004)
        p.arm('L', **A((.12 + .03 * S(ph), -.25 + .03 * S(ph, 2), .85), (.6, -1, 0), (0, -.5, 1), (0, .8, .6), .15))
        return p
    return bake(fn, 4, 12)


@clip('tuneUp', mood='awe', hand='spread', tune=1)
def _():
    def fn(t, ph):
        j = lwob(ph, 3, 7); p = stand(ph, 0, .08, lean=-10, nod=-22 + j, drop=.02, sway=.5)
        for sd, sg in (('L', 1), ('R', -1)): p.arm(sd, **A((.55 + .04 * S(ph), .68 + .04 * S(ph, 1, .2 * sg) + .01 * j, .3), (1, -.6, -.2), (-.3, .5, 1), (.4, 1, .2), .1, lift=10))
        return p
    return bake(fn, 4, 12)


@clip('tuneStrain', mood='pain', hand='claw', tune=1)
def _():
    def fn(t, ph):
        j = lwob(ph, 4, 11); j2 = lwob(ph, 7, 13); s = S(ph)
        p = Pose((.01 * j, HIP * .9, -.05 + .03 * s), R(12, -10)); p.torso(16 + 3 * s + j, 8 + 2 * j2, 2 * j, -8, 4, 3 * j2)
        p.leg('L', (.17, ANK, .3), 5); p.leg('R', (-.2, ANK + .02, -.38), -30, pitch=15, toe=-15)
        p.reach('R', p.chest(-.16 + .012 * j, .12 + .012 * j2, .5 - .03 * s), (.8, -.8, 0), (0, 0, 1), (.1, 1, .3), .45, lift=6, fwd=10)
        p.reach('L', p.chest(.14 - .012 * j2, .02 + .012 * j, .46 - .03 * s), (.8, -.8, 0), (-.2, 0, 1), (-.2, 1, .3), .5, lift=6, fwd=10)
        return p
    return bake(fn, 3, 20)


@clip('tunePush', mood='defiant', hand='spread', tune=1)
def _():
    def fn(t, ph):
        j = lwob(ph, 5, 9); p = Pose((0, HIP * .94, 0), R(6, -18)); p.torso(8, 14, 0, -6, 4)
        p.leg('L', (.16, ANK, .22), 5); p.leg('R', (-.18, ANK, -.25), -30)
        p.reach('R', p.chest(-.12, .14 + .006 * j, .62), (.7, -1, 0), (0, 0, 1), (0, 1, .15), .1, fwd=14)
        p.arm('L', **A((.3, -.8, -.3), (.5, 0, -1), (-1, 0, 0), (.2, -1, -.3), .8))
        return p
    return bake(fn, 3, 15)


@clip('command', mood='cold', hand='claw', tune=1)
def _():
    """How the Strangers tune: erect, one long hand lifted."""
    def fn(t, ph):
        p = stand(ph, 0, 0, lean=-3, nod=-4 + 2 * S(ph), tilt=5, sway=.2)
        p.arm('R', **A((.25, .12 + .03 * S(ph), .85), (.8, -1, 0), (-.3, -.6 + .3 * S(ph), .8), (-.1, .5, 1), .35 + .15 * S(ph, 2)))
        return p.arm('L', **A((.14, -.95, .1), (.3, 0, -1), (-1, 0, 0), (0, -1, .2), .3))
    return bake(fn, 5, 10)


def afloat(ph, h=.45, lean=0, nod=0):
    p = Pose((.02 * S(ph), HIP + h + .04 * S(ph, 1, .25), 0), R(lean, 3 * S(ph), 1.5 * S(ph, 1, .1))); p.torso(2, 0, 0, nod)
    p.limb('L', 8 + 4 * S(ph), 3, 18 + 5 * S(ph, 1, .3), 40); p.limb('R', -2 + 4 * S(ph, 1, .5), 3, 10 + 5 * S(ph, 1, .8), 45)
    return p


@clip('float', air=1)
def _():
    def fn(t, ph): return afloat(ph, .45, -3, 6).both(A((.5 + .05 * S(ph), -.75, .15), (.5, 0, -1), (-.5, -.5, .6), (.4, -1, .2), .15))
    return bake(fn, 5, 10)


@clip('floatTune', air=1, mood='furious', hand='claw', tune=1)
def _():
    def fn(t, ph):
        j = lwob(ph, 6, 11); p = afloat(ph, .5, 8, -6); p.bend(4 + j, 2 * j)
        for sd, sg in (('L', 1), ('R', -1)): p.arm(sd, **A((.3 + .02 * j * sg, .05 + .02 * j, .88), (.8, -.8, 0), (-.3, 0, 1), (.1, 1, .5), .4, fwd=10))
        return p
    return bake(fn, 3, 15)


@clip('hover', air=1)
def _():
    def fn(t, ph):
        p = Pose((0, HIP + .18 + .025 * S(ph), 0), R(2)); p.torso(0, 0, 0, 8)
        p.limb('L', 2, 1, 6, 45); p.limb('R', -1, 1, 4, 45)
        return p.both(A((.22, -.93, .1), (.4, 0, -1), (-1, 0, .2), (.15, -1, .15), .3))
    return bake(fn, 5, 8)


# ================================================================== climbing, water, bodies in contact
LEDGE = 1.8   # the lip of the ledge above the root, as the game stages it


def hanging(sw=0., up=0.):
    p = Pose((sw * .03, LEDGE - .98 + up, -.02), R(-4, 0, 3 * sw)); p.torso(-4, 0, 0, -28)
    for sd, sg in (('L', 1), ('R', -1)): p.reach(sd, V(sg * .24, LEDGE - .06, .2), (1, -.3, -.3), (0, -.3, 1), (0, .6, 1), .7, lift=14)
    return p


@clip('hang', air=1, mood='pain')
def _():
    def fn(t, ph):
        p = hanging(S(ph)); p.limb('L', 10 + 6 * S(ph), 3, 20, 30); p.limb('R', 2 - 6 * S(ph), 3, 28, 30); return p
    return bake(fn, 3, 10)


@clip('climb', air=1)
def _():
    def fn(t, ph):
        p = Pose((0, HIP + .03 * S(ph, 2), -.1), R(4)); p.torso(0, 5 * S(ph), 0, -20)
        for sd, sg in (('L', 1), ('R', -1)):
            k = S(ph, 1, 0 if sg > 0 else .5)
            p.reach(sd, V(sg * .22, 1.75 + .2 * k, .22), (1, -1, 0), (0, 0, 1), (0, 1, .2), .8)
            p.leg(sd, (sg * .14, .35 - .18 * k, .12), 0, (sg * .3, .3, 1))
        return p
    return bake(fn, 1.6, 15)


@clip('row', seat=1)
def _():
    def fn(t, ph):
        # drive: legs push, back swings, arms draw in
        # phase 0 is the catch, as the oars of the city's rowboat have it
        k = .5 - .5 * np.cos(ph * 2 * np.pi); p = Pose((0, SEAT - .03, -.02 - .05 * k), R(16 - 28 * k)); p.torso(12 - 14 * k, 0, 0, -14 + 20 * k)
        for sd, sg in (('L', 1), ('R', -1)):
            p.leg(sd, (sg * .14, .4, .68), 0, (sg * .3, 1, .3), pitch=-25)
            a = np.clip((k - .3) / .7, 0, 1); y = SEAT + .34 + .05 * np.sin(ph * 2 * np.pi)
            p.reach(sd, V(sg * (.28 - .04 * (1 - abs(2 * k - 1))), y, .54 - .5 * k), (1, -.5 - .3 * a, -.6), (0, -1, 0), (0, 0, 1), .95)
        return p
    return bake(fn, 2.4, 15)


def swim_(name, y):
    c = U(name, 15); c.root[:, 1] += y - c.root[:, 1].mean(); return c
def tread_():
    """Treading water with the surface 1.1 m above the root."""
    c = U('Swim_Idle_Loop', 15); c.root[:, 1] += 1.1 + .21 - c.P()['head'][:, 1].mean(); return c
add('swim', lambda: swim_('Swim_Fwd_Loop', 1.0), air=1, water=1.0); add('tread', tread_, air=1, water=1.1)


@clip('carryBody')
def _():
    def fn(p, t, ph): p.bend(-7); carry_arms(p)
    return over(fn, 5, 8)


@clip('carried', air=1, shut=1)
def _():
    """Limp across another person's arms; the origin is the carrier's."""
    def fn(t, ph):
        p = Pose((.05, 1.2, .42), R(0, -90) @ R(-75))
        p.torso(25, 0, 0, -25, 20); p.limb('L', 50, 2, 75, 30); p.limb('R', 45, 2, 85, 30)
        p.reach('L', p.P['upperArmL'] + V(.1, -.5, .05), (0, 0, 1), (1, 0, 0), (0, -1, 0), .3, world=True); p.reach('R', p.chest(.05, -.2, .2), (1, -.5, 0), (0, 0, -1), (-1, 0, 0), .3)
        return p
    return bake(fn, 4, 4)


@clip('embrace', mood='tender')
def _():
    def fn(t, ph):
        # arms round someone standing a third of a metre ahead, chins passing each other's shoulder
        p = stand(ph, .2, .02, lean=8, nod=10, look=30, tilt=10, sway=.5)
        p.reach('L', p.chest(.17, .06, .44), (1, -.3, 0), (-.6, 0, -1), (-1, .1, .3), .3, fwd=12); p.reach('R', p.chest(-.17, -.12, .44), (1, -.5, 0), (-.6, 0, -1), (-1, .1, .3), .3, fwd=12)
        return p
    return bake(fn, 5, 6)


@clip('kiss', mood='tender', shut=1)
def _():
    def fn(t, ph):
        p = stand(ph, .2, .0, lean=7, nod=6, look=5, tilt=14, sway=.3)
        for sd, sg in (('L', 1), ('R', -1)): p.reach(sd, p.chest(sg * .17, -.12, .4), (.8, -1, 0), (-1, 0, -.3), (-.3, .2, 1), .3)
        return p
    return bake(fn, 5, 6)


@clip('grapple', mood='angry')
def _():
    def fn(t, ph):
        a, b = S(ph, 2), lwob(ph, 3, 5); p = Pose((.03 * a, HIP * .92, 0), R(10, 8 * a)); p.torso(12, 10 * a, 4 * b, -10)
        p.leg('L', (.18, ANK, .2), 10); p.leg('R', (-.18, ANK, -.25), -25)
        p.reach('L', p.chest(.16, .12 + .06 * a, .45), (1, -.6, 0), (-1, 0, .5), (0, .6, 1), .9); p.reach('R', p.chest(-.16, .05 - .06 * a, .45), (1, -.6, 0), (-1, 0, .5), (0, .6, 1), .9)
        return p
    return bake(fn, 2.4, 15)


@clip('hostage', mood='fear')
def _():
    """Held from behind."""
    def fn(t, ph):
        j = lwob(ph, 2, 5); p = stand(ph, 0, .04, lean=-8, yaw=5 * j, nod=-14, look=10 * j, drop=.03)
        for sd, sg in (('L', 1), ('R', -1)): p.reach(sd, p.chest(sg * .08, .13, .24), (1, -1, 0), (0, 0, -1), (-.6, .8, 0), .8)
        return p
    return bake(fn, 3, 12)


@clip('caged', mood='pain')
def _():
    """Upright in the restraint frame, arms pinned out."""
    def fn(t, ph):
        k = max(0, S(ph, 2)) ** 3; p = Pose((0, HIP * .99, 0), R(0)); p.torso(4 - 4 * k, 2 * S(ph), 0, 18 - 22 * k, 12 * S(ph))
        for sd, sg in (('L', 1), ('R', -1)):
            p.leg(sd, (sg * .14, ANK, 0), sg * 8); p.arm(sd, **A((.8, -.5, .12), (0, 0, -1), (0, 0, 1), (.8, -.5, .1), .5 + .4 * k))
        return p
    return bake(fn, 4, 10)


# ================================================================== acts
def gest(name, secs, fn, mask='upper', fps=20, **meta):
    """fn(p, k, t, ph) with k an ease in and out."""
    hold = meta.pop('win', (.25, .7))
    add(name, lambda: act(lambda p, t, ph: fn(p, env(ph, 0, hold[0], hold[1], 1), t, ph), secs, fps), mask=mask, **meta)


def headg(name, secs, fn, **meta): gest(name, secs, fn, 'head', **meta)


headg('nod', 1.1, lambda p, k, t, ph: p.look(k * (6 + 12 * S(ph, 2, -.25))))
headg('shake', 1.3, lambda p, k, t, ph: p.look(4 * k, 24 * k * S(ph, 2.5)))
headg('turnLook', 2.2, lambda p, k, t, ph: p.look(0, 65 * k), win=(.2, .75))
add('lookAround', lambda: once('m_idle_look_around_01', 0, 4.6, 12, 1.2), mask='upper')
add('shrug', lambda: once('m_gestic_shrug_01', 0, None, 15, 1.1), mask='upper')
add('wave', lambda: once('m_wave_01', 0, None, 15, 1.2), mask='upper')
add('laugh', lambda: once('m_gestic_laugh_loud', 1, 4, 15), mask='upper', mood='joy')


def _arm(sd, shape, body=(0, 0, 0), head=(0, 0, 0), other=None):
    def fn(p, k, t, ph):
        p.bend(*[b * k for b in body]); p.look(*[h * k for h in head])
        sh = shape(t, ph) if callable(shape) else shape
        for s_ in sd: p.arm(s_, **sh, k=k)
        if other: p.arm('L' if sd == 'R' else 'R', **other, k=k)
    return fn


gest('point', 1.8, _arm('R', A((-.12, .02, .97), (.6, -1, 0), (-.8, -.6, 0), (-.1, .05, 1), .9), (4, 8, 0)), hand='point', win=(.2, .75))
gest('give', 1.6, _arm('R', A((-.25, -.4, .82), (.5, -1, 0), (-.3, 1, 0), (-.1, 0, 1), .4), (8, 8, 0), (10, 0, 0)))
gest('reach', 1.4, _arm('R', A((-.15, -.2, .95), (.5, -1, 0), (-.3, -1, .2), (0, 0, 1), .3), (10, 10, 0), (8, 0, 0)))
gest('gasp', 1.4, lambda p, k, t, ph: (p.bend(-6 * k), p.look(-8 * k), p.reach('R', p.chest(-.05, .02, .2), (.6, -1, 0), (0, 0, -1), (-1, .5, 0), .2, k=k))[0], mood='surprise', win=(.15, .7))
gest('recoil', .9, _arm('LR', A((.1, -.1, .6), (.6, -1, 0), (0, 0, 1), (0, 1, .2), .2), (-14, 10, 0), (-8, 15, 0)), 'full', mood='fear', win=(.15, .4))
def _startle(p, k, t, ph):
    shift(p, (0, -.04 * k, -.05 * k)); p.bend(-8 * k)
    for sd in 'LR': p.arm(sd, **A((.35, -.55, .35), (.5, -.5, -1), (0, -.5, 1), (.3, -.3, 1), .1), k=k)
gest('sigh', 2.2, lambda p, k, t, ph: (p.bend(keys(ph, (0, 0), (.35, -6), (.7, 8), (1, 0))), p.look(keys(ph, (0, 0), (.35, -10), (.7, 16), (1, 0))),
                                        [p.turn('shoulder' + s_, R(0, 0, sg * 7 * env(ph, 0, .35, .4, .7))) for s_, sg in (('L', 1), ('R', -1))], None)[3], mood='weary')
gest('facepalm', 2.2, lambda p, k, t, ph: (p.bend(6 * k), p.look(18 * k, 5 * S(ph, 3) * k), p.reach('R', p.headp(-.06, -.08, .2), (.3, -1, .3), (0, 0, -1), (-.3, 1, 0), .3, k=k))[0], mood='weary')
gest('knock', 1.5, _arm('R', lambda t, ph: A((-.25, .05, .7 + .08 * max(0, S(ph, 5))), (.5, -1, 0), (-1, 0, 0), (0, .5, 1), 1.), (3, 5, 0)), fps=30, win=(.2, .8))
gest('hug', 2.6, lambda p, k, t, ph: (p.bend(6 * k), p.look(6 * k, 25 * k), [p.reach(sd, p.chest(sg * .1, .05 * sg, .5), (1, -.4, 0), (-.3, 0, -1), (-1, 0, .2), .35, k=k) for sd, sg in (('L', 1), ('R', -1))], None)[3], mood='tender', win=(.25, .75))


def full(name, secs, fn, fps=20, **meta): add(name, lambda: act(fn, secs, fps), mask='full', **meta)


def shift(p, d=(0, 0, 0), pitch=0, yaw=0, roll=0):
    return p.hold_feet(lambda q: (q.move(d), q.turn('hips', R(pitch, yaw, roll))))


gest('startle', .8, _startle, 'full', 30, mood='surprise', win=(.12, .3))


def _door(p, t, ph):
    k = env(ph, 0, .3, .75, 1); a = ease((ph - .35) / .4); shift(p, (0, 0, .05 * k)); p.bend(6 * k, 10 * k - 15 * a * k)
    p.reach('R', lerp(V(-.15, 1.05, .5), V(-.3, 1.05, .25), a), (.6, -1, -.3), (-1, -.3, 0), (0, 0, 1), .8, k=k)
full('openDoor', 1.5, _door)


def _pick(p, t, ph):
    k = env(ph, 0, .4, .55, 1); shift(p, (0, -.42 * k, -.12 * k), 40 * k); p.bend(25 * k); p.look(-10 * k)
    p.reach('R', V(-.15, .12, .4), (.6, 0, -1), (0, -1, 0), (0, -1, .3), .3 + .6 * (ph > .45), k=k); p.reach('L', p.P['shinL'] + V(.03, .1, .05), (1, 0, -.5), (0, -1, 0), k=k * .8)
full('pickUp', 1.8, _pick)


def _push(p, t, ph):
    k = env(ph, 0, .25, .7, 1); a = ease((ph - .25) / .35); shift(p, (0, -.06 * k, .12 * a * k), 10 * k); p.bend(12 * k); p.look(-15 * k)
    for sd in 'LR': p.arm(sd, **A((-.1, -.1, .55 + .42 * a), (.7, -1, 0), (0, 0, 1), (0, 1, .2), .1), k=k)
full('push', 1.4, _push)


def _pull(p, t, ph):
    k = env(ph, 0, .25, .7, 1); a = ease((ph - .3) / .35); shift(p, (0, -.06 * k, .06 * k - .16 * a * k), (8 - 18 * a) * k); p.bend((8 - 12 * a) * k)
    for sd in 'LR': p.arm(sd, **A((-.15, -.25, .95 - .45 * a), (.7, -1, -.3), (-1, 0, 0), (0, 0, 1), 1.), k=k)
full('pull', 1.4, _pull)


def _shove(p, t, ph):
    k = env(ph, 0, .2, .55, 1); a = ease((ph - .25) / .15); shift(p, (0, -.05 * k, (-.04 + .16 * a) * k), 10 * a * k); p.bend(10 * a * k)
    for sd in 'LR': p.arm(sd, **A((-.15, -.05, .4 + .58 * a), (.7, -1, 0), (0, 0, 1), (0, 1, .2), .1), k=k)
full('shove', 1.0, _shove, 30, mood='angry')


def strike(name, secs, wind, hit, tw=25, lean=10, **meta):
    """Wind up, strike, recover, with the right arm."""
    def fn(p, t, ph):
        k = env(ph, 0, .25, .6, 1); a = ease((ph - .3) / .14)
        shift(p, (0, -.05 * k, .1 * a * k), 0, (-tw * .5 + tw * 1.2 * a) * k); p.bend(lean * a * k, (-tw + tw * 2 * a) * k); p.look(0, (tw - tw * 2 * a) * .8 * k)
        p.arm('R', **mixa(wind, hit, a), k=k); p.arm('L', **A((.1, -.5, .5), (.6, -1, 0), grip=.8), k=k)
    full(name, secs, fn, 30, **{'mood': 'angry', **meta})


strike('punch', .7, A((.15, -.3, .2), (.6, -1, -.5), (-1, 0, 0), grip=1), A((-.35, .0, .97), (.6, -1, 0), (0, -1, 0), (-.2, 0, 1), 1))
strike('stab', .8, A((.2, -.6, -.1), (.5, -.3, -1), (-1, 0, 0), (0, 0, 1), 1), A((-.3, -.3, .95), (.6, -1, 0), (-1, 0, 0), (-.1, .2, 1), 1), 18)
strike('slash', .8, A((.6, .5, .1), (.8, -.6, -.3), (-.5, 0, 1), (.5, 1, 0), 1), A((-.75, -.4, .6), (.6, -1, 0), (0, -1, 0), (-1, -.4, .5), 1), 30)
strike('throw', 1.0, A((.4, .5, -.45), (1, -.3, 0), (0, 0, 1), (0, 1, -.2), .7), A((-.3, .1, .95), (.6, -1, 0), (0, -1, .3), (-.2, 0, 1), .1), 30, 14, mood='firm')
strike('smash', 1.1, A((.0, .95, -.1), (1, 0, .3), (-1, 0, 0), (0, 1, -.5), 1), A((-.3, -.5, .8), (.6, -.5, -1), (-1, 0, 0), (0, -.6, 1), 1), 8, 25)
add('shoot', lambda: bake(lambda t, ph: (lambda p: (aim_arms(p, env(ph, 0, .08, .1, .7)), p)[1])(stand(0, 0, .06, lean=5 - 3 * env(ph, 0, .1, .1, .7), yaw=-8, look=8, nod=4, drop=.03, step=.1, sway=0)), .5, 30, False), mask='upper', gripR='gun')


def _hit(p, t, ph, big=1.):
    k = env(ph, 0, .12, .2, 1) * big; shift(p, (0, -.04 * k, -.08 * k), -6 * k, 8 * k); p.bend(-14 * k, 12 * k, 5 * k); p.look(-18 * k, 15 * k, 8 * k)
    for sd in 'LR': p.arm(sd, **A((.35, -.7, .35), (.5, -.5, -1), grip=.3), k=min(1, k))
full('hit', .6, _hit, 30, mood='pain'); full('hitHeavy', 1.1, lambda p, t, ph: _hit(p, t, ph, 1.7), 30, mood='pain')


def _stumble(p, t, ph):
    k = env(ph, 0, .25, .4, 1); shift(p, (.05 * k, -.1 * k, .15 * k), 15 * k, 0, 6 * k); p.bend(18 * k, 0, -6 * k); p.look(-20 * k)
    for sd in 'LR': p.arm(sd, **A((.5, -.5, .6), (.5, -.5, -1), (0, -1, .3), grip=.1), k=k)
full('stumble', 1.2, _stumble, mood='surprise')


def grounded(c, end=True, lift=.07):
    """UAL falls end too low and off centre; centre the resting body on the origin."""
    P = c.P(); i = -1 if end else 0; mid = (P['head'][i] + P['footL'][i]) / 2
    c = c.copy(); c.root = c.root - mid * [1, 0, 1]; c.root[:, 1] += lift * np.clip(1 - c.root[:, 1] / .6, 0, 1); return c


def settle(c, secs=.3):
    """Eases the first moments of a clip out of the standing pose."""
    b = idle0()
    return edit(c, lambda p, t, ph: blend(b, p, ease(t / secs)) if t < secs else p)


add('fallBack', lambda: settle(grounded(U1('Death01', 20, 1.2)), .25), mask='full', hold=1, mood='pain')
add('knockdown', lambda: settle(grounded(U1('Hit_Knockback', 24)), .1), mask='full', hold=1, mood='pain')


def _getup():
    c = grounded(U1('LayToIdle', 20, .8), False); end = c.root[-1] * [1, 0, 1]
    n = len(c); c.root = c.root - end * np.linspace(0, 1, n)[:, None] ** 2
    return c
add('getUp', _getup, mask='full')


@clip('collapse', mask='full', hold=1, shut=1)
def _():
    a = idle0(); b = a.copy(); shift(b, (0, -.4, -.05), 10); b.bend(25); b.look(30); b.both(hang(.3))
    c = Pose((0, .5, 0), R(10)); c.torso(25, 0, 8, 30)
    for sd, sg in (('L', 1), ('R', -1)): c.leg(sd, (sg * .14, .12, -.4), 0, (0, -.6, 1), 70, -70)
    c.both(hang(.3))
    d = Pose((.1, .19, .05), R(-90) @ R(0, 90, 0)); d.torso(25, 0, 0, 10, 0, 8); d.limb('L', 50, -4, 60, 25); d.limb('R', 35, 6, 50, 25)
    d.arm('L', **A((-.2, -.5, .6), (0, -1, .3), (1, 0, 0), grip=.3)); d.arm('R', **A((-.3, -.7, .4), (.3, -.5, -1), (-1, 0, 0), grip=.3))
    return keyed([(0, a), (.5, b), (.9, c), (1.6, d), (1.8, d)])


@clip('wake', mask='full')
def _():
    a = CLIPS['sleepStand'][0](); a = Pose.of(a, 0); b = idle0(); m = b.copy(); m.bend(-6); m.look(-10, 20); m2 = b.copy(); m2.look(0, -15)
    return keyed([(0, a), (.5, a), (.8, m), (1.4, m2), (2.0, b)], 15)


def _jump(p, t, ph):
    y = keys(ph, (0, 0), (.25, -.2), (.4, .05), (.6, .35), (.8, 0), (.9, -.15), (1, 0)); air = env(ph, .35, .45, .7, .82)
    if air <= 0: shift(p, (0, y, 0), -y * 80)
    else:
        q = p.copy(); shift(q, (0, min(y, 0), 0)); r = p.copy(); r.move((0, y, 0)); r.limb('L', 50, 4, 80, 20); r.limb('R', 10, 4, 50, 30); p = blend(q, r, air)
    for sd in 'LR': p.arm(sd, **A((.4, -.3 + .5 * air, .1 + .5 * air), (.5, -.5, -1)), k=env(ph, 0, .2, .8, 1))
    return p
full('jump', 1.1, _jump, 30)
full('land', .6, lambda p, t, ph: (shift(p, (0, -.22 * env(ph, 0, .15, .25, 1), 0), 15 * env(ph, 0, .15, .25, 1)), [p.arm(sd, **A((.5, -.6, .4)), k=env(ph, 0, .15, .25, 1)) for sd in 'LR'], None)[2], 30)
add('air', lambda: U('Jump_Loop', 10), air=1)


@clip('vault', mask='full')
def _():
    a = idle0(); b = a.copy(); shift(b, (0, -.15, .1), 20)
    for sd, sg in (('L', 1), ('R', -1)): b.reach(sd, V(sg * .2, .95, .45), (.6, 0, -1), (0, -1, 0), (0, 0, 1), .2)
    c = Pose((0, 1.25, .1), R(20, 0, -35)); c.torso(15); c.limb('L', 80, 10, 90, 20); c.limb('R', 70, 0, 100, 20)
    c.reach('R', V(-.25, .95, .2), (1, 0, 0), (0, -1, 0), (0, 0, 1), .2); c.arm('L', **A((.7, .3, .2)))
    d = a.copy(); shift(d, (0, -.2, 0), 15)
    return keyed([(0, a), (.25, b), (.55, c), (.85, d), (1.15, a)], 30)


@clip('climbUp', mask='full')
def _():
    """From hanging to standing; the caller raises the root by the height gained (meta rise)."""
    a = hanging(); a.limb('L', 10, 3, 20, 30); a.limb('R', 2, 3, 28, 30)
    b = Pose((0, LEDGE - .45, -.15), R(15)); b.torso(15, 0, 0, -20); b.limb('L', 60, 5, 90, 20); b.limb('R', 10, 3, 30, 30)
    c = Pose((0, LEDGE + .35, .15), R(35)); c.torso(20, 0, 0, -30); c.leg('L', (.15, LEDGE + ANK, .2), 0, (0, 1, 1)); c.limb('R', 20, 3, 80, 30)
    for q in (b, c):
        for sd, sg in (('L', 1), ('R', -1)): q.reach(sd, V(sg * .25, LEDGE + .03, .15 if q is b else .4), (1, 0, -1), (0, -1, 0), (0, 0, 1), .3)
    d = idle0(); d.move((0, LEDGE, .45)); e = idle0(); e.move((0, LEDGE, .5))
    cl = keyed([(0, a), (.6, b), (1.1, c), (1.6, d), (1.8, e)], 20)
    u = np.linspace(0, 1, len(cl)); u = u * u * (3 - 2 * u)
    cl.meta['rise'] = round(LEDGE, 3)
    cl.root = cl.root - np.outer(u, [0, LEDGE, .5]); return cl


# ---- tuning acts
def tact(name, secs, fn, **meta): full(name, secs, fn, 30, **{'mood': 'furious', 'hand': 'spread', 'tune': 1, **meta})


def _burst(p, t, ph):
    g = env(ph, 0, .3, .32, .42); o = env(ph, .32, .42, .65, 1)
    shift(p, (0, -.1 * g - .04 * o, 0), 8 * g - 6 * o); p.bend(20 * g - 14 * o); p.look(20 * g - 20 * o)
    for sd in 'LR':
        p.arm(sd, **A((-.5, -.3, .45), (1, -.5, 0), (0, 0, -1), grip=1), k=g); p.arm(sd, **A((.85, .25, .35), (0, -1, -.5), (.5, 0, 1), (1, .4, .3), .05), k=o)
tact('tuneBurst', 1.4, _burst)


def _lift(p, t, ph):
    k = env(ph, 0, .2, .75, 1); a = ease((ph - .25) / .45); shift(p, (0, -.12 * (1 - a) * k, 0), 10 * (1 - a) * k); p.bend((15 - 22 * a) * k); p.look((10 - 30 * a) * k)
    for sd in 'LR': p.arm(sd, **mixa(A((.2, -.8, .5), (.6, 0, -1), (0, 1, 0), (0, 0, 1), .4), A((.35, .6, .65), (.8, -1, 0), (0, 1, .2), (0, .5, 1), .4), a), k=k)
tact('tuneLift', 1.8, _lift, hand='claw', mood='firm')
strike('tuneThrow', 1.1, A((.7, .1, -.4), (.5, -1, 0), (0, 0, 1), (.5, .5, -.5), .4), A((-.6, .05, .8), (.6, -1, 0), (-.5, 0, 1), (-.6, .3, 1), .1), 35, 10, hand='claw', tune=1)


def _slam(p, t, ph):
    k = env(ph, 0, .25, .7, 1); a = ease((ph - .35) / .1); shift(p, (0, -.3 * a * k, 0), (-5 + 35 * a) * k); p.bend((-10 + 30 * a) * k); p.look((-15 + 5 * a) * k)
    for sd in 'LR': p.arm(sd, **mixa(A((.2, .95, .2), (1, 0, 0), (0, 0, 1), (0, 1, 0), .6), A((.15, -.75, .6), (.6, 0, -1), (0, -1, 0), (0, -.5, 1), .2), a), k=k)
tact('tuneSlam', 1.4, _slam)


def _inject(p, t, ph):
    k = env(ph, 0, .3, .75, 1); a = ease((ph - .4) / .1); p.bend(8 * k, 10 * k); p.look(15 * k)
    p.arm('R', **A((-.3, -.25, .6 + .3 * a), (.6, -1, 0), (-1, 0, 0), (-.1, -.2, 1), .8), k=k); p.arm('L', **A((-.2, -.35, .75), (.6, -1, 0), (0, -1, 0), grip=.6), k=k)
full('inject', 2.0, _inject, mood='cold')
gest('injectSelf', 2.2, lambda p, k, t, ph: (p.look(30 * k, 10 * k), p.bend(8 * k), p.reach('L', p.chest(-.02, -.2, .36), (.6, -1, 0), (0, 1, 0), (-1, 0, .3), .8, k=k),
                                             p.reach('R', p.chest(-.08, -.08 - .05 * ease((ph - .4) / .15), .36), (.8, -.5, 0), (-1, 0, 0), (-.5, -.8, .2), .8, k=k), None)[4], mood='pain')


def _tear(p, t, ph):
    k = env(ph, 0, .25, .7, 1); a = ease((ph - .4) / .15); p.bend(5 * k, 10 * a * k); p.look(15 * k)
    for sd in 'LR': p.arm(sd, **mixa(A((-.33, -.3, .6), (.8, -1, 0), (-1, 0, 0), grip=1), A((.3, -.3, .55), (.8, -1, -.3), (-1, 0, .5), grip=1), a), k=k)
gest('tear', 1.3, lambda p, k, t, ph: _tear(p, t, ph), fps=30)


def _pry(p, t, ph):
    k = env(ph, 0, .2, .8, 1); a = S(ph, 3) * .5 + .5; shift(p, (0, -.08 * k, -.06 * a * k), (10 - 12 * a) * k); p.bend(10 * k, -10 * k)
    p.reach('R', V(-.1, 1.15, .5 - .12 * a), (.8, -1, 0), (-1, 0, 0), (0, 0, 1), 1, k=k); p.reach('L', V(-.05, 1.2, .42 - .12 * a), (.8, -1, 0), (-1, 0, 0), (0, 0, 1), 1, k=k)
full('pry', 2.0, _pry, mood='pain')


# ================================================================== packing
ALIAS = {'stagger': 'stagger_p'}
TAKES = {}   # how many takes of a clip there are: name, name_1, name_2...

import takes  # noqa: E402
takes.register(sys.modules[__name__])


def build(name):
    fn, meta = CLIPS[name]
    try: c = fn()
    except Exception as e: import traceback; print('FAIL', name, traceback.format_exc()[-400:]); return name, None
    c.meta = {**meta, **c.meta}
    if c.grip is None: c.grip = np.full((len(c), 2), .25)
    assert all(np.isfinite(v).all() for v in c.W.values()) and np.isfinite(c.root).all(), name
    return name, c


def quats(c):
    L = c.local(); q = np.stack([Rot.from_matrix(L[b]).as_quat() for b in TRACKS], 1)
    for f in range(1, len(q)): q[f][(q[f] * q[f - 1]).sum(1) < 0] *= -1
    return q


def main(names):
    os.makedirs(f'{WORK}/anim', exist_ok=True)
    todo = names or list(CLIPS)
    with Pool(4) as pool:
        for n, c in pool.imap_unordered(build, todo):
            if c is not None: pickle.dump(c, open(f'{WORK}/anim/{n}.pkl', 'wb'))
    pk = Pack(tracks=TRACKS, hip=round(HIP, 4), seat=SEAT, clips={}, alias=ALIAS, takes=TAKES)
    Q, Rt, G, off = [], [], [], 0
    for n in CLIPS:
        if not os.path.exists(f'{WORK}/anim/{n}.pkl'): continue
        c = pickle.load(open(f'{WORK}/anim/{n}.pkl', 'rb'))
        m = dict(s=off, n=len(c), fps=round(c.fps, 3), **({'loop': 1} if c.loop else {}), **({'speed': round(c.speed / HIP, 3)} if c.speed else {}), **c.meta)
        pk.meta['clips'][n] = m
        q = np.round(quats(c) * 2047).astype(np.int16); Q.append(np.diff(q, axis=0, prepend=0).transpose(1, 2, 0).ravel())
        Rt.append(np.diff(np.round(c.root / HIP * 4000).astype(np.int16), axis=0, prepend=0)); G.append(np.round(np.clip(c.grip, 0, 1) * 255)); off += len(c)
    pk.add('rot', np.concatenate(Q), 'i2'); pk.add('root', np.concatenate(Rt), 'i2'); pk.add('grip', np.concatenate(G), 'u1')
    print(off, 'frames', len(pk.meta['clips']), 'clips'); pk.save(f'{OUT}/anims.bin')


if __name__ == '__main__': main(sys.argv[1:])
