"""Hand-keyed and layered animation: fighting, football, swimming, drinking, lying about and the rest of js/core/cues.js.
Metadata read by js/cast/actor.js: floor (lying or tumbling: no head tracking or stoop), still (the head belongs to the clip),
gaze (share of head tracking kept), seat (seated), low (on the floor but upright), up (a one-shot that can play on the upper body of someone seated)."""
import math
import numpy as np
import motion as MO
from motion import Pose, E, V, gen, keys, path, seg, bump, lerp, wave, ease, ax, SG, SUB
from mocap import cap, loop, gait, phased
from rig import norm

MOVES = {}
def move(name=None, **meta):
    def deco(fn): MOVES[name or fn.__name__] = (fn, meta); return fn
    return deco


_c = {}
def sex(): return getattr(MO.SK, 'sex', 'm')
def base(k='idle'):
    key = (k, sex())
    if key not in _c:
        s = sex()
        _c[key] = {'idle': lambda: loop(f'{s}_idle_neutral_01', 0, 8, 10), 'sit': lambda: loop(f'{s}_sit_chair_idle_neutral_01', 0, 8, 8),
                   'walk': lambda: phased(gait(f'{s}_walk_neutral_01')),
                   'box': lambda: cap('Punch_Jab').centred(True)}[k]()
    return _c[key]
def idle(t=0): return base().at(t).copy()
def sit(t=0): return base('sit').at(t).copy()
H = lambda: MO.SK.hip
A = lambda: MO.SK.ankle
M3 = lambda v: None if v is None else (-v[0], v[1], v[2])
SIDES = (('L', 1), ('R', -1))


def body(at=(0, 0, 0), rot=(0, 0, 0), bend=(0, 0, 0), look=(0, 0, 0), y=None):
    """A fresh pose with the hips offset from standing height."""
    p = Pose(root=V(at[0], (H() if y is None else y) + at[1], at[2])); p.set('hips', E(*rot)); p.bend(*bend); p.look(*look); return p


def hang(p, side, fwd=0., out=0., curl=.4, up=0.):
    """An arm hanging loose."""
    g = SG[side]; s = p.pos('upperArm' + side)
    return p.arm(side, s + V(g * (.07 + out), -.53 + up, .05 + fwd), (g * .3, 0, -1), None, (-g, 0, -.1), curl)


def both(p, to, pole=(.6, -1, -.3), hand=None, palm=None, curl=.4, space='c', **k):
    p.arm('L', to, pole, hand, palm, curl, space, **k); p.arm('R', M3(to), M3(pole), M3(hand), M3(palm), curl, space, **k); return p


def feet(p, l=(.13, 0), r=(-.13, 0), out=10, lift=(0, 0), pitch=(0, 0), yaw=0, knee=.25):
    for (side, g), (x, z), u, pt in zip(SIDES, (l, r), lift, pitch):
        f = E(0, yaw, 0) @ V(g * knee, 0, 1); heel = .17 * math.sin(math.radians(max(0, pt)))
        p.leg(side, (x, A() + u + heel, z), f, (pt, yaw + g * out, 0))
        if pt > 0 and not u: p.toe(side, pt * .8)
    return p


def breathe(p, u, k=1., n=1): return p.local('chest', E(1.2 * k * wave(u, n), 0, 0))


def layered(src, fn, dur=None, fps=None):
    """Edits a captured loop. A shortened cut is closed again before editing."""
    c = base(src) if isinstance(src, str) else src
    if dur:
        c = c.cut(0, dur + .8); c = c.looped(.8)
    if fps or dur: c = c.timed(dur or c.dur, fps or c.fps)
    return c.each(fn)


def armmix(p, side, k, *a, **kw):
    """Blends an arm toward a reach."""
    if k <= 0: return p
    q = p.copy().arm(side, *a, **kw); return p.over(q, SUB['upperArm' + side], min(1, k))


# ------------------------------------------------------------ fighting
def guard(u=0.):
    p = base('box').at(0).copy(); b = wave(u, 2); sw = wave(u, 1)
    fl, fr = p.pos('footL'), p.pos('footR'); Fl, Fr = p.W['footL'].copy(), p.W['footR'].copy()
    p.root = p.root + [.015 * sw, -.018 - .018 * b, .01 * wave(u, 1, .25)]
    p.turn('spine', E(2 * b, 4 * sw, 2 * sw))
    for s, f, F in (('L', fl, Fl), ('R', fr, Fr)):
        kn = p.pos('shin' + s) - (p.pos('thigh' + s) + f) / 2; p.leg(s, f, kn + [0, 0, .05]); p.set('foot' + s, F)
    p.turn('upperArmL', E(5 * wave(u, 2, .2), 0, 0)); p.turn('upperArmR', E(4 * wave(u, 2, .4), 0, 0))
    return p.fist('L', 1.5).fist('R', 1.5)


@move('guard')
def guard_(): return gen(1.6, lambda u, t: guard(u), 20, True)


def fists(c): return c.each(lambda p, u, t: p.fist('L', 1.5).fist('R', 1.5))


@move()
def punch():
    c = cap('Punch_Jab').centred(True); return fists(c.warp([(0, .05), (.12, .2), (.2, .27), (.5, .8)]))


@move()
def punch2():
    c = cap('Punch_Cross').centred(True); return fists(c.warp([(0, .1), (.13, .3), (.22, .37), (.55, .9)]))


def stance(at=(0, -.06, 0), rot=(6, 0, 0), bend=(8, 0, 0), l=(.15, .2), r=(-.16, -.2), **k):
    return feet(body(at, rot, bend), l, r, **k)


@move()
def shove():
    a = stance((0, -.08, -.04), (0, 0, 0), (-6, 0, 0)).face(0); both(a, (.17, .04, .24), (.8, -1, -.3), (0, .8, .6), (0, -.4, 1), .2, 'o')
    b = stance((0, -.1, .2), (14, 0, 0), (12, 0, 0), (.15, .48), (-.16, -.22), pitch=(0, 30)).face(0)
    both(b, (.16, .12, .66), (1, -.6, 0), (-.1, .7, .7), (0, -.6, .8), .15, 'o')
    return keys([(0, guard()), (.06, a, 'o'), (.15, b, 'x'), (.3, b), (.55, guard())])


@move()
def headbutt():
    def grab(p, z=.5, y=.05): return both(p, (.18, y, z), (1, -.7, 0), (-.3, 0, 1), (-1, -.3, 0), 1.3, 'o')
    a = stance((0, -.04, .04), (-4, 0, 0), (-20, 0, 0)); a.look(-18); grab(a, .58, .1)
    b = stance((0, -.1, .16), (16, 0, 0), (32, 0, 0), (.15, .3), pitch=(0, 25)); b.look(14); grab(b, .4, .02)
    return keys([(0, guard()), (.07, a, 'o'), (.15, b, 'i'), (.28, b), (.55, guard())])


@move(up=1)
def slap():
    a = stance((0, -.03, 0), (0, -15, 0), (0, -28, 0), (.14, .12), (-.14, -.12)).face(0)
    a.arm('R', (-.55, .28, .05), (-.5, -1, -.5), (-.3, 1, .2), (.3, 0, 1), .1, 'o'); a.arm('L', (.22, -.1, .3), (.6, -1, 0), None, None, .6, 'o')
    m = stance((0, -.04, .05), (4, 0, 0), (5, 5, 0), (.14, .15), (-.14, -.12)).face(3)
    m.arm('R', (-.15, .28, .58), (-.8, -.6, 0), (.4, .2, 1), (1, 0, -.4), .1, 'o'); m.arm('L', (.28, -.2, .15), (.6, -1, -.3), None, None, .6, 'o')
    b = stance((0, -.05, .08), (6, 12, 0), (8, 30, 0), (.14, .18), (-.14, -.12)).face(5)
    b.arm('R', (.3, .15, .42), (-.3, -1, .3), (.8, .2, .5), (.5, 0, -.9), .1, 'o'); b.arm('L', (.3, -.3, .02), (.6, -1, -.5), None, None, .6, 'o')
    return keys([(0, idle()), (.12, a, 'o'), (.18, m, 'l'), (.25, b, 'o'), (.35, b), (.6, idle())])


@move(up=1)
def hit():
    c = cap('Hit_Head').centred(True)
    def f(p, u, t):
        k = bump(t, 0, .07, .1, .42); p.turn('spine', E(-14 * k, 12 * k, 5 * k)); p.look(-18 * k, 15 * k)
        for s, g in SIDES: p.turn('upperArm' + s, E(-20 * k, 0, g * 25 * k))
        return p
    return c.warp([(0, 0), (.08, .08), (.42, .43)]).each(f)


@move()
def stumble():
    def f(u, t):
        k = bump(u, 0, .15, .6, 1); w = wave(u, 1.5)
        p = body((.07 * w * k, -.1 * k, -.1 * k), (10 * k, 10 * w * k, 8 * w * k), (16 * k, -12 * w * k, -12 * w * k)); p.face(-5 * k, 12 * w * k, -8 * w * k)
        s1, s2 = max(0, wave(u, 2)), max(0, -wave(u, 2))
        feet(p, (.16 + .06 * k, .12 * k + .12 * wave(u, 2, .25) * k), (-.17 - .05 * k, -.18 * k - .12 * wave(u, 2, .25) * k), lift=(.1 * s1 * k, .1 * s2 * k))
        for (s, g), ph in zip(SIDES, (0, .5)):
            p.arm(s, lerp((g * .28, -.42, .05), (g * .62, .08 + .22 * wave(u, 2, ph), .2 + .15 * wave(u, 2, ph + .25)), k), (g * .5, -1, -.5), None, None, .3, 'o')
        return p
    return gen(.7, f)


@move()
def dodge():
    """A low duck that reads in any direction."""
    p = body((0, -.27, -.04), (22, 0, 0), (20, 0, 0)); p.face(5)
    feet(p, (.26, .08), (-.26, -.1), 18, knee=.4)
    both(p, (.16, .1, .3), (.7, -1, 0), (-.2, .8, .5), (-1, 0, 0), 1.1, 'o')
    return keys([(0, guard()), (.09, p, 'x'), (.24, p), (.42, guard())])


@move(up=1)
def throw():
    c = cap('OverhandThrow').centred(True); return c.warp([(0, .2), (.12, .4), (.3, .62), (.55, 1.25)])


@move(up=1)
def swing():
    c = cap('Sword_Attack').centred(True); return fists(c.warp([(0, .25), (.15, .45), (.3, .62), (.6, 1.4)]))


@move(up=1)
def grab():
    a = stance((0, -.05, .05), (8, 0, 0), (10, 0, 0), (.14, .25)).face(0)
    both(a, (.22, .1, .58), (1, -.6, 0), (-.2, .2, 1), (-1, 0, 0), .3, 'o')
    b = stance((0, -.08, .12), (10, 0, 0), (12, 0, 0), (.14, .32), pitch=(0, 15)).face(5)
    both(b, (.14, .08, .54), (1, -.6, 0), (-.3, .1, 1), (-1, -.3, 0), 1.4, 'o')
    c = stance((0, -.08, 0), (0, 0, 0), (4, 0, 0), (.14, .25), (-.14, -.22)).face(5)
    both(c, (.15, 0, .38), (.8, -1, -.3), (-.3, .1, 1), (-1, -.3, 0), 1.4, 'o')
    return keys([(0, idle()), (.14, a, 'o'), (.24, b), (.5, c), (.85, c)])


@move(floor=1)
def fall():
    c = cap('Death01'); c = c.warp([(0, .1), (.5, .8), (.9, 1.3), (1.6, 2.4)], 24)
    return c.each(lambda p, u, t: settle(p, seg(t, .6, 1.0)))


def settle(p, k=1.):
    """Keeps a captured body that lies down from sinking into the floor."""
    y = p.root[1]; q = p.copy().ground(); p.root = p.root + [0, max(0, q.root[1] - y) * k, 0]; return p


@move(floor=1)
def getup():
    c = cap('LayToIdle'); c.root = c.root - c.root[-1] * [1, 0, 1]
    return c.warp([(0, 0), (1.1, 1.5)], 24).each(lambda p, u, t: settle(p))


# ------------------------------------------------------------ football and running
@move()
def kick():
    def f(u, t):
        # the right foot swings through; contact near 0.1 s
        ft = path([(0, (-.12, .4, -.3)), (.1, (-.07, .16, .3)), (.2, (.03, .62, .66)), (.3, (.02, .55, .55)), (.5, (-.13, A(), .08))], t, 'l')
        k = bump(t, .02, .14, .25, .5); back = 1 - seg(t, 0, .12)
        p = body((.03, -.06 - .03 * k, .06 * k), (8 * back - 12 * k, -15 * back + 20 * k, -6 * k), (12 * back + 8 * k, 20 * back - 30 * k, 8 * k)); p.face(22 - 14 * k)
        p.leg('L', (.14, A(), .1), (.2, 0, 1), (0, 10, 0))
        p.leg('R', ft, (0, .4, 1), point=40 * (1 - seg(t, .3, .5)))
        e = max(k, back * .8)
        p.arm('L', lerp((.28, -.4, .05), (.62, .05, .1 + .25 * back), e), (.3, -1, -.5), None, None, .3, 'o')
        p.arm('R', lerp((-.28, -.4, .05), (-.42, -.15, .3 * k - .3 * back), e), (-.5, -1, -.5), None, None, .5, 'o')
        return p
    return gen(.5, f)


@move(floor=1)
def tackle():
    a = cap('Slide_Start').warp([(0, .08), (.14, .36), (.36, .8)]); b = cap('Slide_Exit').warp([(0, .05), (.28, .45)])
    return a.then(b, 2).each(lambda p, u, t: settle(p))


def ready():
    r = body((0, -.2, 0), (18, 0, 0), (12, 0, 0)); r.face(0); feet(r, (.28, 0), (-.28, 0), 15, knee=.4)
    return both(r, (.38, -.05, .35), (1, -.6, -.3), (.2, .5, .8), (0, 0, 1), .2, 'o')


def flying(x, y, roll):
    p = body((x, 0, .1), (8, 0, -roll), (0, 0, -8), y=y); p.look(-5, 0, 12)
    p.leg('L', (.12, -.74, .14), (0, 0, 1), space='b', point=40); p.leg('R', (-.22, -.7, -.05), (0, 0, 1), space='b', point=40)
    p.arm('L', (.22, .72, .15), (1, 0, -.3), (0, 1, .1), (0, 0, 1), .2, 'c', shrug=15); p.arm('R', (.04, .7, .25), (-1, 0, -.3), (.3, 1, .1), (0, 0, 1), .2, 'c', shrug=15); return p


@move()
def save():
    """Keeper springs sideways with both hands up."""
    s = flying(.15, H() + .05, 38)
    l = body((.2, -.3, .05), (15, 0, -12), (10, 0, -5)); l.face(0); feet(l, (.45, .05), (-.1, 0), 15)
    both(l, (.14, 0, .35), (1, -.6, 0), (-.3, .3, 1), (-1, 0, 0), .5, 'o')
    return keys([(0, ready()), (.18, s, 'o'), (.32, s), (.52, l, 'i'), (.72, ready())])


@move('saveR')
def saver(): return save().mirror()


@move(floor=1)
def dive():
    """Full-length dive to the left, ending on the ground."""
    g = flying(.8, .2, 84); g.leg('L', (.1, -.62, .28), (0, 0, 1), space='b', point=30); g.ground()
    g2 = g.copy(); g2.arm('L', (.25, .35, .3), (1, -.5, 0), None, None, .4, 'c'); g2.arm('R', (.1, .1, .35), (-1, -.5, 0), None, None, .4, 'c'); g2.ground()
    return keys([(0, ready()), (.25, flying(.5, .8, 62), 'o'), (.5, g, 'i'), (.6, g), (1.0, g2)])


@move()
def header():
    def f(u, t):
        up = math.sin(min(1, max(0, (t - .06) / .46)) * math.pi); snap = bump(t, .22, .32, .36, .55); pre = bump(t, .05, .18, .22, .3)
        cr = .14 * bump(t, 0, .05, .06, .14) + .12 * bump(t, .5, .57, .58, .7)
        p = body((0, .4 * up - cr, 0), (-8 * pre + 10 * snap + 60 * cr, 0, 0), (-20 * pre + 26 * snap, 0, 0), (-12 * pre + 22 * snap, 0, 0))
        for (s, g), z in zip(SIDES, (.12, -.22)): p.leg(s, (g * .14, A() + .4 * up + (.14 if g > 0 else .08) * up, z * up), (0, 0, 1), (35 * up, 0, 0))
        both(p, (.3 + .22 * up, -.4 + .5 * up, .1 + .1 * up), (1, -.5, -.5), None, None, .5, 'o'); return p
    return gen(.7, f)


@move()
def jump():
    def f(u, t):
        up = math.sin(min(1, max(0, t - .04) / .46) * math.pi); cr = .12 * bump(t, 0, .04, .05, .12) + .15 * bump(t, .48, .54, .55, .65)
        p = body((0, .38 * up - cr, 0), (5 + 100 * cr, 0, 0), (5 + 60 * cr, 0, 0)); p.face(0)
        p.leg('L', (.13, A() + .55 * up, .15 * up), (.1, 0, 1), (25 * up, 0, 0)); p.leg('R', (-.13, A() + .46 * up, -.12 * up), (-.1, 0, 1), (35 * up, 0, 0))
        both(p, (.3 + .1 * up, -.4 + .6 * up, .15 + .5 * cr), (1, -.6, -.4), None, None, .5, 'o'); return p
    return gen(.65, f)


@move()
def vault():
    """Side vault. The game lifts the body, so the hips stay near standing height."""
    a = body((0, -.05, 0), (20, 0, 0), (10, 0, 0)); a.face(0)
    a.leg('L', (.12, .38, .3), (0, .2, 1), point=10); a.leg('R', (-.12, .22, -.4), (0, 0, 1), point=40)
    a.arm('L', (.25, -.25, .42), (.6, -.5, -.5), (0, -.3, 1), (0, -1, 0), .2, 'o'); a.arm('R', (-.4, -.1, -.1), (-1, -.5, 0), None, None, .4, 'o')
    b = body((0, -.12, 0), (12, 15, 32), (15, -10, 0)); b.face(10, 0, 10)
    b.leg('L', (-.22, H() - .38, .38), (-.5, .8, 1), point=25); b.leg('R', (-.42, H() - .32, .18), (-.7, .8, 1), point=25)
    b.arm('L', (.32, H() - .12, .1), (1, 0, -.5), (.2, -.5, 1), (0, -1, .3), .1); b.arm('R', (-.55, .3, .2), (-1, -.5, 0), None, None, .3, 'o')
    c = body((0, -.08, 0), (15, 0, 0), (10, 0, 0)); c.face(0)
    c.leg('L', (.12, .2, -.3), (0, 0, 1), point=30); c.leg('R', (-.12, .14, .3), (0, 0, 1), point=0)
    c.arm('L', (.3, -.15, .3), (.6, -1, -.3), None, None, .8, 'o'); c.arm('R', (-.3, -.3, -.2), (-.6, -1, -.3), None, None, .8, 'o')
    return keys([(0, a), (.14, b, 'o'), (.32, b), (.55, c)])


@move(floor=1)
def roll():
    c = cap('Roll').centred(True); return c.warp([(0, .05), (.7, 1.0), (.9, 1.4)]).each(lambda p, u, t: settle(p))


# ------------------------------------------------------------ handling
def reachpose(k, z=.58, y=0., curl=.3, x=-.12):
    p = idle(); p.bend(12 * k, 12 * k, 0); p.look(14 * k)
    return armmix(p, 'R', k, (x, y, z), (-.8, -1, -.2), (.1, 0, 1), (.6, -.8, 0), curl, 'o')


@move(up=1)
def reach(): return gen(.7, lambda u, t: reachpose(bump(t, 0, .2, .45, .7), curl=.3 + .8 * seg(t, .22, .35)))


@move()
def pick():
    """Stoops to take something from low down."""
    def f(u, t):
        k = bump(t, 0, .28, .42, .8)
        p = body((0, -.36 * k, -.12 * k), (35 * k, 0, 0), (30 * k, 10 * k, 0)); p.face(50 * k)
        feet(p, (.16, .12 * k), (-.16, -.1 * k), pitch=(0, 20 * k), knee=.4)
        s = p.pos('upperArmR'); p.arm('R', lerp(s + V(-.07, -.53, .05), (-.15, .25, .5), k), (-.8, -.3, -.6), None, (.5, -1, 0), .3 + 1 * seg(t, .28, .4))
        s = p.pos('upperArmL'); p.arm('L', lerp(s + V(.07, -.53, .05), (.2, .55, .32), k), (.8, -.3, -.6), None, (-.5, -1, 0), .4)
        return p
    return gen(.8, f)


@move(up=1)
def shake():
    def f(u, t):
        k = bump(t, 0, .22, .85, 1.1); p = idle(); p.bend(4 * k, 8 * k, 0); p.look(6 * k * wave(t, 2))
        return armmix(p, 'R', k, (-.06, -.18 + .045 * wave(t, 3.5) * bump(t, .22, .3, .78, .85), .46), (-.8, -1, -.2), (.1, 0, 1), (1, 0, 0), .7, 'o')
    return gen(1.1, f, 24)


@move('wave', up=1)
def waving():
    def f(u, t):
        k = bump(t, 0, .18, .85, 1.1); w = wave(t, 3); p = idle(); p.turn('chest', E(0, 0, -3 * k)); p.look(0, 0, -4 * k)
        return armmix(p, 'R', k, (-.42 + .1 * w, .5, .15), (-1, -.8, -.2), (.4 * w, 1, 0), (0, 0, 1), .1, 'o')
    return gen(1.1, f, 24)


@move(up=1)
def knock():
    def f(u, t):
        k = bump(t, 0, .15, .8, 1.0); w = abs(math.sin(max(0, t - .15) * math.pi * 4.6)); p = idle(); p.bend(5 * k, 8 * k, 0)
        return armmix(p, 'R', k, (-.15, .18, .36 + .1 * w), (-.6, -1, -.2), (.1, .6, .8), (1, 0, 0), 1.5, 'o')
    return gen(1.0, f)


@move(up=1, still=1)
def yes():
    def f(u, t):
        p = idle(); k = bump(t, 0, .1, .7, .9); n = .5 - .5 * math.cos(t * 2 * math.pi * 2.6)
        p.look(22 * n * k - 3 * k); p.bend(3 * n * k); return p
    return gen(.9, f, 24)


@move(up=1, still=1)
def no():
    def f(u, t):
        p = idle(); k = bump(t, 0, .1, .7, .9); n = wave(t, 2.6) * k
        p.look(6 * k, 32 * n); p.bend(0, 5 * n, 0); return p
    return gen(.9, f, 24)


@move(up=1)
def shrug():
    def f(u, t):
        k = bump(t, 0, .22, .6, .95); p = idle(); p.look(-3 * k, 0, 10 * k); p.bend(-4 * k)
        for s, g in SIDES:
            p.local('shoulder' + s, E(0, 0, g * 14 * k))
            p = armmix(p, s, k, (g * .4, -.12, .26), (g * .5, -1, -.5), (g * .6, .2, .8), (0, 1, 0), .2, 'o')
        return p
    return gen(.95, f, 24)


CUP = ((-.17, -.2, .27), (-.7, -1, -.5), (.35, .05, 1), (1, 0, -.35))
def grasp(p, side, at, pole, hand, palm, curl=1., off=.03):
    """Closes a hand round a point."""
    h = norm(hand); n = np.asarray(palm, float); n = norm(n - h * (n @ h))
    return p.arm(side, np.asarray(at, float) - h * .075 - n * off, pole, h, n, curl)


def mouth(p): return p.pos('head') + p.W['head'] @ V(0, .025, .1)


def cup(p, k=0., to=None):
    """Right hand holding a glass; k raises it to the lips."""
    M = p.W['upperChest']; rest = p.pos('upperChest') + M @ V(CUP[0]); hd = p.W['head']
    lips = mouth(p) + hd @ V(-.1, -.07, .13)
    at = lerp(rest, lips, k) + V(0, 0, .05 * math.sin(k * math.pi)) if to is None else to
    hand = norm(lerp(M @ V(CUP[2]), hd @ V(.6, .6, .1), k)); palm = norm(lerp(M @ V(CUP[3]), hd @ V(.5, -.4, -.75), k))
    return p.arm('R', at, lerp(M @ V(CUP[1]), V(-1, -.5, .2), k), hand, palm, .9)


def drinking(src):
    def f(p, u, t):
        k = bump(u, .12, .27, .5, .65); tip = bump(u, .24, .36, .47, .58)
        p.look(-16 * tip + 5 * bump(u, .12, .22, .24, .32)); p.bend(-4 * tip); return cup(p, k)
    return layered(src, f, 6, 15)


@move(still=1)
def drink(): return drinking('idle')
@move(still=1, seat=1)
def sitDrink(): return drinking('sit')


def smoking(src):
    def f(p, u, t):
        k = bump(u, .12, .27, .42, .57); out = bump(u, .52, .62, .75, .95)
        p.look(-12 * out + 5 * k, 14 * out); p.bend(-3 * out)
        M = p.W['upperChest']; hd = p.W['head']
        rest = p.pos('upperChest') + M @ V(-.18, -.14, .25); lips = mouth(p) + hd @ V(-.08, -.12, .1)
        return p.arm('R', lerp(rest, lips, k), (-.6, -1, -.2), norm(lerp(M @ V(.35, .6, .75), hd @ V(.55, .8, -.2), k)), norm(lerp(M @ V(1, .1, -.4), hd @ V(.3, 0, -1), k)), .6)
    return layered(src, f, 6, 15)


@move(still=1)
def smoke(): return smoking('idle')
@move(still=1, seat=1)
def sitSmoke(): return smoking('sit')


@move(up=1)
def toast():
    def f(u, t):
        k = bump(t, 0, .22, .75, 1.05); p = idle(); p.bend(-5 * k); p.look(-6 * k)
        c = p.pos('upperChest'); return cup(p, 0, lerp(c + V(CUP[0]), c + V(-.2, .32 + .04 * bump(t, .22, .32, .36, .5), .38), k))
    return gen(1.05, f, 24)


def eating(src):
    def f(p, u, t):
        k = bump(u, .2, .4, .5, .7); p.look(12 - 8 * k + 2 * wave(u, 6))
        M = p.W['upperChest']; c = p.pos('upperChest'); hd = p.W['head']
        p.arm('L', (.1, -.22, .3), (.7, -1, -.4), (-.4, 0, 1), (0, 1, 0), .4, 'c')
        return p.arm('R', lerp(c + M @ V(-.02, -.14, .36), mouth(p) + hd @ V(-.05, -.1, .1), k), (-.7, -1, -.3), norm(lerp(V(.6, -.2, .8), hd @ V(.4, .7, -.5), k)), norm(lerp(V(0, -1, 0), hd @ V(.3, 0, -1), k)), .8)
    return layered(src, f, 3, 15)


@move(still=1)
def eat(): return eating('idle')
@move(still=1, seat=1)
def sitEat(): return eating('sit')


@move(still=1)
def read():
    def f(p, u, t):
        p.look(24, 6 * wave(u, 2)); p.bend(5)
        return both(p, (.13, -.16, .32), (.7, -1, -.4), (-.3, .4, .85), (-.5, .8, -.3), .5)
    return layered('idle', f, 6, 10)


def carryarms(p, b=0.): return both(p, (.22, -.24 + b, .32), (.8, -1, -.4), (-.15, 0, 1), (-1, .4, 0), .5)


@move()
def hold(): return layered('idle', lambda p, u, t: both(p.bend(-2), (.16, -.2, .3), (.8, -1, -.4), (-.3, .1, 1), (-1, .4, 0), .5), 5, 10)
@move()
def carry(): return layered('idle', lambda p, u, t: carryarms(p.bend(-5)), 4, 10)
@move('g_carry')
def carrywalk(): return base('walk').each(lambda p, u, t: carryarms(p.bend(-6), .01 * wave(u, 2)))


@move(still=1)
def phone():
    def f(p, u, t):
        p.look(4 + 3 * wave(u, 3), 8 * wave(u, 1), 8); hd = p.W['head']
        return grasp(p, 'R', p.pos('head') + hd @ V(-.085, .05, .05), (-.5, -1, .3), hd @ V(.1, .8, -.6), hd @ V(1, 0, 0), 1., .035)
    return layered('idle', f, 6, 10)


def clapping(src):
    def f(p, u, t):
        k = abs(math.sin(u * math.pi * 4)) ** .8; p.look(3 * wave(u, 4))
        return both(p, (.035 + .11 * k, -.04, .3), (.8, -1, -.3), (-.25, .6, .75), (-1, 0, -.3), .15)
    return layered(src, f, 1.4, 30)


@move()
def clap(): return clapping('idle')
@move(seat=1)
def sitClap(): return clapping('sit')


# ------------------------------------------------------------ pool and aiming
def cueing(s=0.):
    """Bent over the table. The bridge hand rests 0.85 m ahead at table height; the cue runs along x=0."""
    p = body((.2, -.12, -.02), (52, -38, 0), (18, 14, 0)); p.face(14, 0, 0)
    feet(p, (.36, .25), (-.02, -.42), 10, yaw=-35)
    p.arm('L', (.03, .87, .82), (1, -.3, 0), (-.15, -.15, 1), (0, -1, 0), .5)
    grasp(p, 'R', (0, .95 - .02 * s, -.02 + .2 * s), (-.6, .5, -1), (.1, -1, .25), (1, 0, 0), 1.1, .025)
    return p


@move(still=1)
def cue(): return gen(1.6, lambda u, t: cueing(.35 + .3 * wave(u, 2)), 20, True)


@move(still=1)
def pot():
    up = body((.1, -.03, 0), (8, -20, 0), (6, 5, 0)); up.face(12); feet(up, (.3, .2), (0, -.35), yaw=-25)
    up.arm('L', (.03, 1.0, .6), (1, -.5, 0), (0, 0, 1), (0, -1, 0), .6); grasp(up, 'R', (-.05, 1.0, 0), (-.5, -.5, -1), (0, -.5, 1), (1, 0, 0), 1.1, .025)
    return keys([(0, cueing(.3)), (.18, cueing(-.4)), (.28, cueing(1.3), 'i'), (.55, cueing(1.3)), (.95, up)])


def rifle(p, g, k=0.):
    """Both hands on an air rifle whose grip is at g, pointing along +Z."""
    g = np.asarray(g, float) + [0, .015 * k, -.04 * k]
    grasp(p, 'R', g, (-1, -.4, -.3), (.3, .2, 1), (1, .1, 0), 1.2)
    grasp(p, 'L', g + [0, .02 + .02 * k, .3], (.2, -1, 0), (-.6, .25, .75), (-.2, 1, 0), .9)
    return p


def aiming(k=0.):
    """An air rifle at the shoulder."""
    p = body((0, -.03, -.02 * k), (4 - 3 * k, -42, 0), (10 - 4 * k, -5, 6)); p.face(10, 0, 12)
    feet(p, (.12, .25), (-.2, -.25), 10, yaw=-35)
    sh, hd = p.pos('upperArmR'), p.pos('head')
    return rifle(p, (hd[0] - .06, hd[1] - .06, sh[2] + .36), k)


@move(still=1)
def aim(): return gen(3, lambda u, t: breathe(aiming(), u, .5), 6, True)
@move(still=1)
def shoot(): return gen(.5, lambda u, t: aiming(bump(t, 0, .05, .08, .4)))


# ------------------------------------------------------------ water
@move(still=1)
def swim():
    """Front crawl authored upright: the game tips the body forward."""
    c = loop('Swim_Fwd_Loop', fps=24).turned(E(-90, 0, 0)); c.root = c.root - c.root.mean(0) + [0, H(), 0]
    return c.timed(1.5, 24).each(lambda p, u, t: p.look(-25))


@move(gaze=.5)
def tread():
    def f(u, t):
        p = body((0, .03 * wave(u, 2), 0), (8, 0, 0), (-4, 0, 0)); p.face(-5)
        for (s, g), ph in zip(SIDES, (0, .5)):
            a = wave(u, 2); p.arm(s, (g * (.5 + .12 * a), -.1, .25 - .1 * a), (g, -.2, -.6), (g * .6, 0, .8), (g * .5 * wave(u, 2, .25), -1, 0), .15, 'o')
            c, d = wave(u, 1, ph), wave(u, 1, ph + .25); p.leg(s, (g * (.2 + .08 * c), -.6 + .1 * d, .12 + .14 * c), (g * .6, 0, 1), space='b', point=25)
        return p
    return gen(2.4, f, 20, True)


# ------------------------------------------------------------ on the floor
def lying(roll=0., y=.12):
    """On the back, head toward -Z."""
    return body(rot=(-90, 0, 0), y=y).turn('hips', ax((0, 0, 1), roll))


@move(floor=1)
def lie():
    def f(u, t):
        p = lying(); p.look(6, 3 * wave(u, 1)); breathe(p, u, 1.5)
        for s, g in SIDES:
            p.leg(s, (g * .17, .09, .78), (g * .4, 1, 0), (-75, 0, 0)); p.turn('foot' + s, ax((0, 0, 1), -g * 25))
            p.arm(s, (g * .3, .06, .06), (g, .2, 0), (g * .1, 0, 1), (-g * .6, -.8, 0), .4)
        return p
    return gen(4, f, 5, True)


@move(floor=1)
def sprawl():
    def f(u, t):
        p = lying(6); p.bend(0, 8, 6); p.look(5, 55, 10); breathe(p, u, 2)
        p.leg('L', (.4, .09, .68), (.6, 1, 0), point=25); p.leg('R', (-.32, .1, .5), (-.8, .6, 0), point=25)
        p.arm('L', (.6, .06, -.95), (.5, 0, 1), (.3, 0, -1), (0, 1, 0), .3); p.arm('R', (-.68, .06, -.3), (0, .3, -1), (-1, 0, .3), (0, -1, 0), .4)
        return p
    return gen(4, f, 5, True)


def onside(curl=1., u=0.):
    """Lying on the right side, facing -X, head toward -Z."""
    p = body(y=.2); p.bend(16 * curl, 0, 0); p.look(8, 0, -10); breathe(p, u, 1.5)
    p.leg('L', (.02, -.78 + .3 * curl, .32 * curl), (0, .3, 1), space='b', point=35); p.leg('R', (-.12, -.78 + .22 * curl, .2 * curl), (0, .3, 1), space='b', point=35)
    p.arm('R', (-.14, .18, .3), (-.3, -1, .3), (.2, .8, .5), (1, 0, 0), .5, 'c'); p.arm('L', (-.04, -.12, .28), (.6, -1, 0), (-.6, -.3, .6), (-.5, 0, -1), .5, 'c')
    p.turn('hips', E(-90, 0, 0) @ E(0, -90, 0)); return p.ground()


@move(floor=1)
def lieSide(): return gen(4, lambda u, t: onside(.8, u), 5, True)
@move(floor=1)
def sleep(): return gen(5, lambda u, t: onside(1.15, u), 5, True)


def prone(u, arch=40):
    p = body((0, 0, -.1), (84, 0, 0), (-arch, 0, 0), y=.13); breathe(p, u)
    for s, g in SIDES: p.leg(s, (g * .22, .1, -.88), (0, -1, 0), point=60)
    return p


@move(floor=1)
def lieFront():
    """Face down, propped on the elbows, head toward +Z."""
    def f(u, t):
        p = prone(u); p.face(0, 5 * wave(u, 1))
        for s, g in SIDES: p.arm(s, (g * .1, .12, .72), (g * .5, -1, -.2), (-g * .3, .3, 1), (-g, -.5, 0), .6)
        return p
    return gen(5, f, 6, True)


@move(floor=1)
def lieFrontAim():
    def f(u, t):
        p = prone(u, 30); p.turn('hips', E(0, -8, 0)); p.face(8, 0, 10); hd = p.pos('head'); sh = p.pos('upperArmR')
        g = V(hd[0] - .07, hd[1] - .07, sh[2] + .27)
        grasp(p, 'R', g, (-1, -1, -.3), (.3, .3, 1), (1, .1, 0), 1.2)
        return grasp(p, 'L', g + [0, .02, .2], (.5, -1, 0), (-.6, .4, .7), (-.2, 1, 0), .9)
    return gen(4, f, 5, True)


@move(floor=1)
def lieFrontSpecs():
    def f(u, t):
        p = prone(u, 42); p.face(0, 4 * wave(u, 1)); hd = p.W['head']; c = p.pos('head') + hd @ V(0, .09, .16)
        for s, g in SIDES: grasp(p, s, c + hd @ V(g * .07, -.01, 0), (g * .6, -1, -.2), hd @ V(0, .5, .85), hd @ V(-g, 0, 0), 1.)
        return p
    return gen(5, f, 6, True)


@move(floor=1)
def crawl():
    def f(u, t):
        p = body((0, 0, -.15), (80, 6 * wave(u), 5 * wave(u)), (-8, -8 * wave(u), 0), y=.5); p.face(15)
        for (s, g), ph in zip(SIDES, (0, .5)):
            a, b = wave(u, 1, ph), max(0, wave(u, 1, ph + .25))
            p.arm(s, (g * .2, .06 + .08 * b, .42 + .16 * a), (g * .4, 0, -1), (0, -.2, 1), (0, -1, 0), .1)
            a, b = wave(u, 1, ph + .5), max(0, wave(u, 1, ph + .75))
            p.leg(s, (g * .14, .1 + .04 * b, -.55 + .14 * a), (0, -1, .6), point=70)
        return p
    return gen(1.4, f, 20, True, speed=.6)


@move(gaze=.3)
def drag():
    """Hauling a weight that lies ahead, stepping backward."""
    def f(u, t):
        p = body((0, -.28 + .02 * wave(u, 2), -.2), (30, 8 * wave(u), 0), (22, -8 * wave(u), 0)); p.face(30)
        for (s, g), ph in zip(SIDES, (0, .5)):
            v = (u + ph) % 1; z = lerp(.2, -.3, ease(v / .4)) if v < .4 else lerp(-.3, .2, (v - .4) / .6); up = math.sin(v / .4 * math.pi) * .1 if v < .4 else 0
            p.leg(s, (g * .17, A() + up, z - .15), (g * .3, 0, 1), (0, g * 10, 0))
        return both(p, (.16, .62, .5), (1, -.2, -.6), (-.2, -.8, .6), (-1, 0, 0), 1.3, 'w')
    return gen(1.3, f, 20, True, speed=.7)


@move(floor=1)
def bonnet():
    """Sprawled back across a car bonnet whose top is at the origin; legs hang toward +Z."""
    def f(u, t):
        p = body((0, 0, 0), (-55, 0, 6), (16, 6, 0), y=.16); breathe(p, u, 2); p.face(0, 0, 5)
        p.leg('L', (.3, -.2, .66), (.4, 1, .3), point=15); p.leg('R', (-.22, -.4, .58), (-.3, 1, .5), point=20)
        p.arm('L', (.68, .12, -.45), (.3, -.5, 1), (1, 0, -.2), (0, -1, 0), .3); p.arm('R', (-.6, .14, -.68), (-.3, -.5, 1), (-.8, 0, -.6), (0, -1, 0), .3)
        return p
    return gen(4, f, 5, True)


@move(gaze=.8, low=1)
def recline():
    def f(u, t):
        p = body(rot=(-34, 0, 0), bend=(13, 0, 0), y=.21); breathe(p, u, 1.5); p.face(0, 4 * wave(u))
        p.leg('L', (.16, .14, .72), (.2, 1, .2), point=10); p.leg('R', (-.18, .14, .7), (-.3, 1, .2), point=12)
        return both(p, (.21, -.3, .22), (.8, -.6, -.4), (-.3, -.6, .8), (-.5, -1, 0), .4)
    return gen(5, f, 5, True)


@move(low=1)
def sitGround():
    def f(u, t):
        p = body(bend=(17, 0, 0), y=.14); breathe(p, u); p.face(8, 5 * wave(u))
        for s, g in SIDES: p.leg(s, (g * .17, A(), .5), (g * .35, 1, .3), (0, g * 10, 0))
        return both(p, (.13, .5, .44), (1, -.6, -.3), (-.6, -.5, .6), (-.5, -.6, -.6), .5, 'w')
    return gen(5, f, 5, True)


@move(low=1)
def kneelUp():
    def f(u, t):
        p = body(y=.5, bend=(3, 0, 0)); breathe(p, u); p.face(0, 4 * wave(u))
        for s, g in SIDES: p.leg(s, (g * .12, .08, -.36), (0, -.3, 1), point=75); hang(p, s, .06)
        return p
    return gen(4, f, 5, True)


@move(seat=1, gaze=.4)
def slump():
    def f(u, t):
        p = sit(t); p.root = p.root + [0, -.03, .05]; p.turn('hips', E(-12, 0, 3)); p.bend(24, 0, 7); p.look(30, 8, 16); breathe(p, u, 2)
        p.leg('L', (.2, A(), .52), (.4, .5, 1), (-8, 20, 0)); p.leg('R', (-.18, A(), .46), (-.4, .5, 1), (0, -20, 0))
        p.arm('L', (.3, .45, .12), (.5, 0, -1), None, (-1, 0, 0), .4); p.arm('R', (-.12, .66, .25), (-.8, -.3, -.5), (.5, -.2, 1), (0, -1, 0), .4)
        return p
    return gen(5, f, 5, True)


# ------------------------------------------------------------ standing moods
@move(gaze=.3)
def cower():
    def f(u, t):
        sh = .006 * wave(u, 8); p = body((sh, -.34, -.08), (22, 0, 0), (30, 10, 0), (25, 25, 0))
        feet(p, (.18, .1), (-.18, -.12), 15, knee=.4)
        return both(p, (.1, .2, .1), (.5, -.3, 1), (-.8, .5, -.2), (0, -.5, -1), .5, 'h', shrug=12)
    return gen(1.5, f, 20, True)


@move(gaze=.4)
def mourn():
    def f(p, u, t):
        p.bend(8); p.look(26, 3 * wave(u)); breathe(p, u)
        p.arm('L', (.04, -.36, .17), (.8, -.5, -.6), (-.8, -.6, .1), (0, 0, -1), .5, 'c'); return p.arm('R', (-.05, -.34, .2), (-.8, -.5, -.6), (.8, -.6, .1), (0, 0, -1), .5, 'c')
    return layered('idle', f, 6, 8)


@move(gaze=.6)
def lean():
    """Bent forward, hands near the knees: catching breath or peering down."""
    def f(u, t):
        b = wave(u, 3); p = body((0, -.06, -.1), (20, 0, 0), (26 + 1.5 * b, 0, 0)); p.face(22)
        feet(p, (.16, 0), (-.16, 0), 12)
        for s, g in SIDES: p.arm(s, (g * .17, .62, .2), (g, 0, -.3), (-g * .3, -.8, .5), (-g * .3, -.5, -.8), .4)
        return p
    return gen(3, f, 12, True)


@move(gaze=.6)
def stagger():
    """Swaying on the spot."""
    def f(u, t):
        a, b = wave(u, 1), wave(u, 2, .1)
        p = body((.06 * a, -.04 - .015 * b, .03 * b), (4 * b, 6 * a, -5 * a), (8 + 4 * b, 5 * wave(u, 1, .1), 9 * wave(u, 1, .12))); p.look(10 + 6 * b, -8 * a, 10 * wave(u, 1, .2))
        feet(p, (.18, .08), (-.17, -.08), 15)
        for s, g in SIDES: hang(p, s, .05 + .05 * b, .06 + .04 * g * a, .3, .03)
        return p
    return gen(4, f, 12, True)


def cheering(kind):
    def f(u, t):
        n = 4; hop = abs(math.sin(u * math.pi * n)); w = wave(u, 2)
        if kind == 0:  # both fists in the air, bouncing
            p = body((.03 * w, -.08 + .09 * hop, 0), (-3, 6 * w, 0), (-8 * hop, 6 * w, 0)); p.face(-12, 6 * w)
            feet(p, (.17, .03), (-.17, -.03), 14, lift=(max(0, hop - .7) * .12,) * 2, pitch=(15 * hop, 15 * hop))
            for s, g in SIDES: p.arm(s, (g * (.36 + .06 * hop), .5 + .16 * hop, .12), (g, -.4, .2), (g * .3, 1, .1), (-g * .5, 0, 1), 1.4, 'o', shrug=14)
        else:  # one fist pumping
            p = body((-.03 * hop, -.07 + .05 * hop, 0), (4, -10, 4), (8 * (1 - hop) - 4, -10 * hop, 6 * hop)); p.face(-8, 0, 5)
            feet(p, (.17, .1), (-.17, -.1), 14)
            p.arm('R', (-.3 - .05 * hop, .3 + .32 * hop, .2), (-1, -.6, 0), (0, 1, .1), (.5, 0, 1), 1.5, 'o', shrug=12 * hop)
            p.arm('L', (.25, -.12 + .06 * hop, .25), (.8, -1, -.3), (-.3, .6, .7), (-1, 0, 0), 1.4, 'o')
        return p
    return gen(2.0 if kind == 0 else 2.2, f, 24, True)


@move(gaze=.5)
def cheer(): return cheering(0)
@move(gaze=.5)
def cheer2(): return cheering(1)


@move(gaze=.5)
def laugh():
    def f(p, u, t):
        k = .5 + .5 * wave(u, 1); j = wave(u, 14)
        p.bend(-8 * k + 10 * (1 - k) + 2.5 * j, 0, 3 * wave(u, 1, .3)); p.look(-16 * k + 8 * (1 - k) + 3 * j)
        for s, g in SIDES: p.local('shoulder' + s, E(0, 0, g * (4 + 4 * j)))
        return p.arm('R', (-.06, -.24, .17), (-1, -.5, -.4), (1, -.1, .1), (0, 0, -1), .3, 'c')
    return layered('idle', f, 3, 20)


# ------------------------------------------------------------ gaits
def swagger():
    def f(p, u, t):
        w = wave(u, 1, .25); p.root = p.root + [.02 * w, -.01, 0]; p.turn('spine', E(-6, 10 * w, 5 * w)); p.turn('head', E(4, -8 * w, -3 * w))
        for s, g in SIDES: p.turn('upperArm' + s, E(0, 0, g * 10)); p.turn('foreArm' + s, E(-15, 0, 0))
        return p
    return phased(gait(f'{sex()}_walk_cool_01')).each(f)


def staggerwalk():
    def f(p, u, t):
        n = 2 if c.dur > 2 else 1; w = wave(u, n, .25); p.turn('spine', E(6, 6 * w, 8 * wave(u, 1, .2))); p.turn('head', E(8, 0, -8 * w))
        for s, g in SIDES: p.turn('upperArm' + s, E(-8, 0, g * (14 + 8 * wave(u, n, .3 if g > 0 else .8))))
        return p
    c = phased(gait(f'{sex()}_walk_drunk')); return c.each(f)


def sprint():
    def f(p, u, t):
        p.turn('spine', E(8, 0, 0)); p.turn('head', E(-6, 0, 0)); return p
    return phased(gait(f'{sex()}_run_fast_01')).each(f)


def sneakwalk():
    """A cautious, crouched walk."""
    def f(u, t):
        w = wave(u, 1, .25)
        p = body((.02 * w, -.2 + .015 * wave(u, 2), 0), (18, 6 * w, 0), (14, -8 * w, 0)); p.face(0, 8 * wave(u, 1, .4))
        for (s, g), ph in zip(SIDES, (0, .5)):
            v = (u + ph) % 1; S = .32
            if v < .6: z, up, pt = lerp(S, -S, v / .6), 0, 25 * seg(v, .45, .6)
            else: q = (v - .6) / .4; z, up, pt = lerp(-S, S, ease(q)), .12 * math.sin(q * math.pi), 25 * (1 - q) - 8 * q
            p.leg(s, (g * .14, A() + up + .17 * math.sin(math.radians(max(0, pt))), z), (g * .3, 0, 1), (pt, g * 8, 0))
            p.arm(s, (g * .3, -.2, .3 - g * .06 * w), (g, -.8, -.5), (-g * .2, -.1, 1), (0, -1, 0), .4, 'o')
        return p
    return gen(.9, f, 30, True, speed=.64 / .54 / H())


def sneakidle():
    def f(u, t):
        p = body((0, -.2 + .008 * wave(u, 2), 0), (18, 0, 0), (14, 0, 0)); p.face(0, 20 * wave(u, 1))
        feet(p, (.15, .15), (-.15, -.15), 10, pitch=(0, 15), knee=.3)
        return both(p, (.3, -.2, .3), (1, -.8, -.5), (-.2, -.1, 1), (0, -1, 0), .4, 'o')
    return gen(4, f, 10, True)


MOVES.update(swagger=(swagger, {}), g_stagger=(staggerwalk, {}), sprint=(sprint, {}), sneak=(sneakwalk, {}), sneakIdle=(sneakidle, {}))


@move(gaze=.4)
def dance3():
    """The reluctant shuffle of someone who does not dance."""
    def f(u, t):
        n = 8; b = abs(math.sin(u * math.pi * n)); w = wave(u, 2)
        p = body((.07 * w, -.05 + .03 * b, 0), (3, 8 * w, -4 * w), (4, -6 * w, 5 * w)); p.look(8 * (1 - b) - 2, 10 * wave(u, 1))
        feet(p, (.15, 0), (-.15, 0), 10, pitch=(18 * max(0, -w), 18 * max(0, w)))
        for (s, g), ph in zip(SIDES, (0, .5)):
            k = wave(u, 4, ph); p.arm(s, (g * .24, -.2 + .05 * k, .24 + .08 * k), (g * .5, -1, -.8), (-g * .2, .2, 1), (-g, 0, 0), 1.2, 'c')
        return p
    return gen(3.84, f, 20, True)


@move(floor=1)
def climb():
    """Hands and feet on a wall ahead, reaching in turn."""
    def f(u, t):
        w = wave(u, 1); p = body((.03 * w, -.08 + .03 * wave(u, 2), -.05), (6, 6 * w, -4 * w), (0, 6 * w, 3 * w)); p.face(-25)
        for (s, g), ph in zip(SIDES, (0, .5)):
            k = wave(u, 1, ph); out = max(0, wave(u, 1, ph + .25))
            p.arm(s, (g * .3, 1.72 + .2 * k, .3 - .08 * out), (g, -1, -.2), (0, 1, .3), (0, -.2, 1), 1.1, shrug=10 * max(0, k))
            p.leg(s, (g * .22, .25 - .14 * k, .18 - .06 * out), (g * .8, .2, 1), (0, g * 30, 0))
        return p
    return gen(1.6, f, 20, True)
