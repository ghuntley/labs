"""Captured and re-worked motion for the poses and acts seen most."""
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from skel import TRACKS, PARENT, norm
from mocap import *
from poise import *
from shape import *

SPINE = ['spine', 'chest', 'upperChest']
NECK = ['neck', 'head']
LIMBS = {'foreArmL': .05, 'foreArmR': .05, 'handL': .09, 'handR': .09, 'head': .05, 'neck': .03}


def register(M, add, clip, redo):
    CLIPS, SEAT, TAKES = M.CLIPS, M.SEAT, M.TAKES
    old = {n: fn for n, (fn, _) in CLIPS.items()}

    def takes(name, *fns, **meta):
        """Several takes of one act; the runtime picks among them."""
        redo(name, fns[0], **meta)
        for i, fn in enumerate(fns[1:], 1): add(f'{name}_{i}', fn, **CLIPS[name][1])
        TAKES[name] = len(fns)

    def vary(name, *fns, **meta):
        """Several ways of holding one pose; each figure keeps its own."""
        takes(name, *fns, **meta)

    def idle(src_='m_idle_neutral_01', t0=0., dur=8., fps=8, k=.7):
        return calm(loop(rb(src_), t0, dur, fps, 1.), k)

    def breath(p, ph, n=2, a=1.5):
        b = S(ph, n); p.turn('chest', R(-a * b)); p.turn('upperChest', R(-a * .6 * b)); p.look(a * .8 * b)

    def dangle(p, sd, out=.05, fwd=.04, k=1., grip_=.3):
        """An arm hanging plumb from the shoulder."""
        sg = 1 if sd == 'L' else -1; a = p.P['upperArm' + sd]
        p.reach(sd, a + V(sg * out, -ARM * .97, fwd), V(sg * .3, 0, -1), V(-sg, 0, -.3), V(sg * .05, -1, .15), grip_, world=True, k=k)

    def droop(p, deg=5, fwd=6):
        for sd, sg in (('L', 1), ('R', -1)): p.turn('shoulder' + sd, R(0, -sg * fwd, -sg * deg))

    def head_to(p, nod, yaw=0, tilt=0, k=1.):
        """Sets the head in world terms whatever the back is doing."""
        f = p.W['upperChest'] @ V(0, 0, 1)
        if abs(f[1]) > .9: f = p.W['upperChest'] @ V(0, 1, 0)
        want = R(nod, np.degrees(np.arctan2(f[0], f[2])) + yaw, tilt)
        p.W['neck'] = mixr(p.W['neck'], mixr(p.W['upperChest'], want, .5), k); p.W['head'] = mixr(p.W['head'], want, k)

    # ============================================================== sleepers
    def sleeper(src_, t0, drop, lean, roll, nod, yaw, tilt, fwd=.06, shiftx=0.):
        def make():
            def fn(p, t, ph):
                sw = S(ph); b = S(ph, 2)
                p.hold_feet(lambda q: (q.move((shiftx + .008 * sw, -drop, 0)), q.turn('hips', R(lean * .3, 0, roll * .4)), q.bend(lean * .7 + 1.2 * b, 0, roll * .6 + sw)))
                droop(p, 5, 8); head_to(p, nod + 2.5 * b, yaw + 2 * sw, tilt)
                dangle(p, 'L', .05, fwd + .01 * sw); dangle(p, 'R', .06, fwd * .7 - .01 * sw)
            return edit(idle(src_, t0, 8, 6, .5), fn)
        return make
    redo('sleepStand', sleeper('m_idle_neutral_01', 0, .04, 14, 3, 42, 8, 12, .1, .02))
    redo('sleepStand2', sleeper('m_idle_neutral_03', 4, .045, -3, -5, -14, -12, -26, .02, -.02))
    add('sleepStand3', sleeper('m_idle_drunk_02', 3, .06, 20, -4, 48, -14, -8, .14, -.03), shut=1)
    add('sleepStand4', sleeper('m_idle_neutral_09', 6, .03, 8, 6, 30, 22, 22, .06, .03), shut=1)

    def tucked(c, far=.5):
        """Keeps a sitter's feet near the chair, so that they fit booths and cars."""
        P = c.P(); at = {}
        for sd, sg in (('L', 1), ('R', -1)):
            f = P['foot' + sd].mean(0)
            if f[2] > far or f[1] > ANK + .05: at[sd] = V(sg * np.clip(f[0] * sg, .1, .2), ANK, min(f[2], far))
        if not at: return c
        return edit(c, lambda p, t, ph: [p.leg(sd, f, (1 if sd == 'L' else -1) * 10, ((1 if sd == 'L' else -1) * .25, .6, 1)) for sd, f in at.items()] and None)

    def dozer(src_, t0, lean, roll, nod, yaw, tilt, hang_=None, feet=.0):
        def make():
            c = tucked(M.seated(calm(loop(rb(src_), t0, 8, 6, 1.), .4)))
            def fn(p, t, ph):
                b = S(ph, 2)
                if feet:
                    for sd, sg in (('L', 1), ('R', -1)):
                        f = p.P['foot' + sd] + V(sg * .03, 0, feet * (1 if sg > 0 else .5)); p.leg(sd, f, sg * 14, (sg * .3, .6, 1))
                set_lean(p, (lean + 8 if lean > 0 else -6) + 1.5 * b); p.bend(0, 0, roll); droop(p, 5, 6); head_to(p, nod + 3 * b, yaw, tilt)
                for sd, sg in (('L', 1), ('R', -1)):
                    if hang_ and sd in hang_: dangle(p, sd, .1, .04)
                    else: p.reach(sd, lerp(p.P['thigh' + sd], p.P['shin' + sd], .55) + V(sg * .01, .1, 0), (.5, -.6, -.6), (0, -1, 0), (-.15, -.2, 1), .3)
            return edit(c, fn)
        return make
    vary('sleepSlump', dozer('m_sit_chair_idle_neutral_01', 0, 16, 6, 40, 14, 16, 'R'),
         dozer('m_sit_chair_idle_neutral_02', 6, 20, -6, 44, -16, -14, None, .06),
         dozer('m_sit_chair_idle_relaxed_01', 3, -1, 5, -16, 18, 18, 'R', .06),
         dozer('m_sit_chair_idle_waiting_01', 8, 10, -8, 34, -24, -20, 'L', .04))

    def slumped():
        c = M.seated(calm(loop(rb('m_sit_table_idle_neutral_01'), 0, 7, 6, 1.), .3))
        def fn(p, t, ph):
            b = S(ph, 2)
            p.hold_feet(lambda q: (q.turn('hips', R(10)), set_lean(q, 50 + 1.2 * b), q.bend(0, 4, 3)))
            head_to(p, 62, 35, 14)
            p.reach('L', V(.08, .84, .42), V(1, -.2, 0), V(0, -1, 0), V(-1, 0, .2), .3, world=True)
            p.reach('R', V(-.08, .87, .46), V(-1, -.2, 0), V(0, -1, 0), V(1, 0, .1), .3, world=True)
        return edit(c, fn)
    redo('sitSlump', slumped)

    # ============================================================== sitting
    def sit(src_, t0=None, dur=10., head=.35, nod=6):
        def make():
            c = rb(src_); a = quiet(c, dur + 1) if t0 is None else t0
            o = M.seated(level_head(calm(loop(c, a, dur, 8, 1.), .8), .6, nod, head))
            return tucked(o) if src_.startswith('m_') and 'relaxed' in src_ else o
        return make
    for sx in 'mf':
        vary(f'{sx}_sit', sit(f'{sx}_sit_chair_idle_neutral_01', 0), sit(f'{sx}_sit_chair_idle_neutral_02'), sit(f'{sx}_sit_chair_breathe_01', 0),
             sit(f'{sx}_sit_chair_idle_relaxed_01', 0, nod=8))
        vary(f'{sx}_sitTable', sit(f'{sx}_sit_table_idle_neutral_01', 0, nod=8), sit(f'{sx}_sit_table_idle_neutral_02', nod=10), sit(f'{sx}_sit_table_breathe_01', 0, nod=8))
    TAKES['sit'] = TAKES.pop('m_sit'); TAKES.pop('f_sit'); TAKES['sitTable'] = TAKES.pop('m_sitTable'); TAKES.pop('f_sitTable')

    def alive(name, src_='m_idle_neutral_01', k=1., bones=SPINE + NECK, t0=0., dur=None, fps=None, arms=0.):
        """The old keyed pose, lengthened and given captured life."""
        def make():
            c = old[name]()
            if dur:
                n = max(1, round(dur / c.dur)); c2 = concat(*[c] * n); c2.loop = True; c2.meta = dict(c.meta); c = c2
            if fps: c = c.rate(fps)
            s = loop(src(src_), t0, c.dur, c.fps)
            o = life(c, s, k, bones)
            return life(o, s, arms, ARMS) if arms else o
        return make

    redo('sitWheelchair', alive('sitWheelchair', 'm_sit_chair_idle_waiting_01', 1.2, dur=12, fps=6, arms=.3))
    redo('sitDrive', alive('sitDrive', 'cmu-79-76', .35, SPINE + NECK, 4, dur=12, fps=8))
    redo('sitBath', alive('sitBath', 'm_sit_chair_idle_relaxed_01', .8, dur=12))
    redo('recline', alive('recline', 'm_sit_chair_idle_relaxed_01', .8, dur=12))

    @clip('sitGround')
    def _():
        """On the floor, one knee drawn up and the other leg let fall aside."""
        def fn(t, ph):
            p = Pose((0, .13, -.1), R(-16, 0, 3)); p.torso(28 + S(ph, 2), -4, -3, 6, 0, 3)
            p.leg('L', (.15, ANK, .36), 8, (.25, 1, .3)); p.leg('R', (-.2, ANK, .52), -25, (-.9, .7, .3))
            p.reach('L', p.P['shinL'] + V(-.03, .07, .08), (.8, -.6, 0), (-.3, -1, .2), (-.6, -.6, .5), .35)
            p.reach('R', V(-.3, .06, -.12), V(-.4, 0, -1), V(0, -1, 0), V(-.5, -.2, .6), .2, world=True)
            return p
        return life(bake(fn, 10, 6), loop(rb('m_sit_chair_idle_waiting_01'), 2, 10, 6), 1., SPINE + NECK)

    # ============================================================== kneeling and crouching
    def kneel(lean=14, nod=12, mirror=False, both=False):
        def make():
            c = square(pm('cmu-22-03_b').cut(2.0, 4.0), None, 0, 'upperChest').centred()
            c = pingpong(smoothc(c, .15)).rate(8, .5); c = calm(c, .6, root=.3); c = plant(c)
            def fn(p, t, ph):
                # square the legs under the body
                p.move((0, .55 - p.root[1], 0))
                p.leg('L', (.15, ANK, .36), 8, (.1, 1, .6)); p.leg('R', (-.14, .13, -.42), 0, (0, -.7, 1), 70, -70)
                p.hold_feet(lambda q: (upright(q, lean * .6, 0, .8), set_lean(q, lean))); head_to(p, nod, 0, 0, .8)
                p.reach('L', p.P['shinL'] + V(-.01, .09, .0), (.6, -.5, -.6), (0, -1, 0), (-.25, -.45, 1), .3)
                if both: p.reach('R', p.P['shinL'] + V(-.08, .08, .04), (.6, -.5, -.6), (-.3, -1, 0), (-.5, -.4, 1), .3)
                else: p.reach('R', lerp(p.P['thighR'], p.P['shinR'], .6) + V(-.06, .04, .08), (.5, 0, -1), (-1, 0, 0), (0, -1, .3), .3)
            o = edit(c, fn); return o.mirror() if mirror else o
        return make
    vary('kneel', kneel(10), kneel(14, 16, True), kneel(13, 14, False, True))
    redo('kneel2', alive('kneel2', 'm_idle_neutral_01', 1.5, dur=10))

    # ============================================================== lying
    def lying_from(name, t, lift=.0):
        c = src(name); p = Pose.of(c, min(len(c) - 1, int(t * c.fps)))
        d = p.P['head'] - p.P['hips']; a = np.degrees(np.arctan2(d[0], d[2]))
        p.turn('hips', R(0, 180 - a), True); p.move(V(0, 0, .08) - p.root * [1, 0, 1]); p.move((0, lift, 0)); return p

    def rest_pose(p, secs=8, a=1.2):
        def fn(t, ph):
            q = p.copy(); breath(q, ph, 2, a); return q
        return above(bake(fn, secs, 4), .03)

    def lie1():
        p = lying_from('LayToIdle', 0, .03)
        p.arm('L', **A((.32, -.9, -.02), (1, 0, -.3), (-.5, 0, 1), (.2, -1, 0), .3)); p.arm('R', **A((.25, -.85, .15), (1, 0, -.5), (-.3, 0, -1), (-.5, -1, .1), .3))
        p.look(0, 14); return rest_pose(p)
    def lie2():
        p = lying_from('Hit_Knockback', .8, .03); p.look(0, -16)
        for sd in 'LR': p.arm(sd, **A((.45, -.85, 0), (1, 0, -.3), (-.3, 0, 1), (.4, -1, 0), .3), k=.7)
        return rest_pose(p)
    vary('lie', lie1, lie2)

    def lieside():
        # on the left side, facing +X, as the scenes that use it expect
        c = pm('cmu-140-03').mirror(); p = Pose.of(c, int(.3 * c.fps))
        d = p.P['head'] - p.P['hips']; p.turn('hips', R(0, 180 - np.degrees(np.arctan2(d[0], d[2]))), True)
        p.move(V(0, 0, .08) - p.root * [1, 0, 1]); p.move((0, .2 - p.root[1], 0)); p.grip = [.3, .3]
        p.turn('spine', R(0, 0, 6), True)   # the head comes down to rest
        for sd in 'LR':
            h = p.P['hand' + sd]
            if h[1] < .05: p.reach(sd, V(h[0], .06, h[2]), p.P['foreArm' + sd] - p.P['upperArm' + sd] + V(0, .2, 0), V(0, -1, 0), h - p.P['foreArm' + sd], .3, world=True)
        return rest_pose(p)
    redo('lieSide', lieside)

    def strapped():
        c = old['lieStrapped'](); c2 = concat(c, c); c2.loop = True
        return life(c2, loop(pm('cmu-18-03_b'), 1.5, 2.5, 10), .25, NECK + ['upperChest'])
    redo('lieStrapped', strapped)

    # ============================================================== afloat
    def afloat_src(secs=8., k=.5):
        c = pm('anim-lift-air-idle'); c = c.take(slice(0, len(c) - 1)); c.loop = True
        n = max(1, round(secs / (c.dur * 2))); c2 = concat(*[c] * n); c2.loop = True
        return calm(c2.centred().rate(10 * c2.dur / secs), k)
    def drift(secs, k, lift):
        c = afloat_src(secs, k); c.fps = len(c) / secs
        u = np.arange(len(c)) / len(c) * 2 * np.pi
        c.root = np.stack([.02 * np.sin(u), HIP + lift + .04 * np.sin(u + 1.5), np.zeros(len(c))], 1); return c

    def float_():
        def fn(p, t, ph):
            upright(p, -2 + 2 * S(ph)); head_to(p, 8)
            p.limb('L', 12 + 5 * S(ph), 4, 24 + 8 * S(ph, 1, .3), 40); p.limb('R', -3 + 5 * S(ph, 1, .5), 4, 14 + 6 * S(ph, 1, .8), 45)
            for sd, o in (('L', 0), ('R', .4)): p.arm(sd, **A((.42 + .06 * S(ph, 1, o), -.8, .15 + .06 * S(ph, 1, o + .2)), (.5, 0, -1), (-.6, -.5, .5), (.35, -1, .2 + .1 * S(ph, 1, o + .3)), .2), k=.85)
        return lag(edit(drift(8, .6, .45), fn), {'foreArmL': .3, 'foreArmR': .3, 'handL': .5, 'handR': .5, 'shinL': .3, 'shinR': .3})
    redo('float', float_)

    def float_tune():
        def fn(p, t, ph):
            j = lwob(ph, 6, 11); upright(p, 10); p.bend(0, 2 * j); head_to(p, 2)
            p.limb('L', 16 + 5 * S(ph), 5, 30 + 8 * S(ph, 1, .3), 40); p.limb('R', -6 + 4 * S(ph, 1, .5), 5, 18 + 6 * S(ph, 1, .8), 45)
            p.arm('R', **A((.22 + .02 * j, .08 + .02 * j, .9), (.8, -.8, 0), (-.3, 0, 1), (.1, 1, .5), .4, fwd=10))
            p.arm('L', **A((.3 - .02 * j, -.05 + .02 * j, .85), (.8, -.8, 0), (-.3, 0, 1), (.1, 1, .5), .4, fwd=10))
        return edit(drift(4, .8, .5), fn)
    redo('floatTune', float_tune)

    # ============================================================== work
    def work(name, t0=None, dur=8., fps=12):
        def make():
            c = src(name); a = busiest(c, dur + 1) if t0 is None else t0
            c = c.cut(a, a + dur + 1)
            if name.startswith('cmu'): c = tuck(square(c, None, 0, 'upperChest'), 6)
            c = loop(c, 0, dur, fps, 1.); c.root = c.root.mean(0) * [0, 1, 0] + (c.root - c.root.mean(0)) * [.4, 1, .4]
            return c
        return make
    vary('m_work', work('m_work_mid', 0), work('m_work_table'), work('cmu-79-14', 2, 8), work('cmu-79-85', 4, 8))
    vary('f_work', work('f_work_mid', 0), work('m_work_table'), work('cmu-79-13', 1.5, 7), work('cmu-79-14', 2, 8))
    TAKES['work'] = TAKES.pop('m_work'); TAKES.pop('f_work')

    def row():
        """Drive with the legs, swing from the hips, draw with the arms; recover in reverse."""
        def fn(t, ph):
            # phase 0 is the catch; the drive is quicker than the recovery
            u = ph / .42 if ph < .42 else 1 - (ph - .42) / .58
            k = ease(u); legs = ease(u * 1.5); back = ease((u - .15) / .7); arms = ease((u - .45) / .55)
            p = Pose((0, SEAT - .03, -.02 - .05 * legs), R(16 - 26 * back)); p.torso(14 - 16 * back, 0, 0, -16 + 22 * back)
            for sd, sg in (('L', 1), ('R', -1)):
                p.leg(sd, (sg * .14, .4, .66 + .04 * legs), 0, (sg * (.35 - .15 * legs), 1, .3), pitch=-25)
                y = SEAT + .34 + .05 * np.sin(ph * 2 * np.pi)
                p.reach(sd, V(sg * (.26 - .03 * arms), y, .54 - .5 * (.5 * k + .5 * arms)), (1, -.5 - .4 * arms, -.6), (0, -1, 0), (0, 0, 1), .95, fwd=10 * (1 - arms))
            return p
        return bake(fn, 2.4, 20)
    redo('row', row)

    def sweep():
        c = square(pm('cmu-79-55').cut(4.5, 10), None, 0, 'upperChest'); c = loop(smoothc(c, .06), 0, 4.5, 15, .8)
        c.root = c.root.mean(0) * [0, 1, 0] + (c.root - c.root.mean(0)) * [.5, 1, .5]
        P = c.P(); mid = ((P['handL'] + P['handR']) / 2).mean(0)
        def fn(p, t, ph):
            m = (p.P['handL'] + p.P['handR']) / 2; d = (m - mid) * 1.6
            p.hold_feet(lambda q: upright(q, 14, 0, .7)); p.look(6)
            top = p.chest(-.14, -.08, .3) + d * .4; lo = p.chest(.08, -.36, .5) + d
            p.reach('R', top, (.8, -.5, -.5), (-1, 0, 0), (-.5, -.3, 1), .9); p.reach('L', lo, (.8, -.5, -.3), (-1, 0, 0), (-.3, -.5, 1), .9)
        return edit(c, fn)
    redo('sweep', sweep)

    # ============================================================== music. Hands are pinned to the instruments at runtime (js/perform/music.js).
    def groove(src_, t0, dur, fps=15):
        c = face(pm(src_).cut(t0, t0 + dur + 1), None, 'hips'); return loop(c, 0, dur, fps, 1.)

    @clip('playGuitar', inst='guitar')
    def _():
        base = idle('m_idle_neutral_01', 0, 4, 15)
        base = life(base, groove('cmu-80-13', 4, 4), .5, SPINE + NECK)
        def fn(p, t, ph):
            b = S(ph, 8); p.bend(4 + 1.5 * b, 8); p.look(14 + 3 * b, 10)
            M.grasp(p, 'R', V(-.09, 1.21 + .04 * b, .31), (.9, -.4, -.5), (0, 0, -1), (-.5, -.8, 0), .5)
            M.grasp(p, 'L', V(.3 + .04 * S(ph), 1.2, .27), (.4, -1, 0), (0, .8, -.6), (-.1, .6, .8), .6)
        return edit(base, fn)

    @clip('playDrums', seat=1, inst='drums')
    def _():
        base = M.seated(loop(rb('m_sit_chair_idle_neutral_01'), 0, 4, 15))
        base = life(base, groove('cmu-79-18', 3, 4), .8, SPINE + NECK)
        def fn(p, t, ph):
            p.leg('L', (.24, ANK, .4), 25, (.6, .6, 1)); p.leg('R', (-.24, ANK, .4), -25, (-.6, .6, 1))
            set_lean(p, 10 + 2 * S(ph, 8)); head_to(p, 14 + 4 * S(ph, 8))
            a, b = max(0, S(ph, 8)), max(0, S(ph, 4, .25))
            M.grasp(p, 'R', V(-.12, .84 + .08 * a, .3), (.7, -1, -.3), (-.7, -.7, 0), (-.3, -.2, 1), .9)
            M.grasp(p, 'L', V(.2, .8 + .08 * b, .24), (.7, -1, -.3), (-.7, -.7, 0), (-.2, -.2, 1), .9)
        return edit(base, fn)

    def piano():
        base = M.seated(loop(rb('m_sit_chair_idle_neutral_01'), 0, 8, 15))
        base = life(base, groove('cmu-80-70', 6, 8), 1., SPINE + NECK)
        def fn(p, t, ph):
            set_lean(p, 12 + 3 * S(ph, 2)); p.bend(0, 4 * S(ph), 3 * S(ph, 1, .2)); head_to(p, 16 + 4 * S(ph, 4), 8 * S(ph))
            for sd, sg in (('L', 1), ('R', -1)):
                M.grasp(p, sd, V(sg * .17 + .08 * S(ph, 2, .3 * sg), .75 + .025 * max(0, S(ph, 16, .5 * sg)), .42), (.6, -1, -.3), (0, -1, 0), (0, -.25, 1), .35)
        return edit(base, fn)
    redo('playPiano', piano, inst='piano')

    def bass():
        base = life(idle('m_idle_neutral_01', 0, 4, 15), groove('cmu-80-13', 6, 4), .4, SPINE + NECK)
        def fn(p, t, ph):
            p.bend(8 + 2 * S(ph, 8), 10); p.look(10 + 3 * S(ph, 8))
            M.grasp(p, 'L', V(.21, 1.5 + .05 * S(ph), .39), (1, -.6, 0), (-1, 0, .3), (-.5, .5, .5), .7)
            M.grasp(p, 'R', V(.2 + .03 * S(ph, 8), 1.03, .36), (1, -.3, -.3), (-1, 0, -.5), (-.6, -.5, .5), .5)
        return edit(base, fn)
    redo('playBass', bass, inst='bass')
    redo('playAccordion', alive('playAccordion', 'cmu-80-36', .5, SPINE + NECK, 5, dur=8, fps=12))

    def sing():
        def fn(p, t, ph):
            p.bend(-3 + 2.5 * S(ph, 2), 5 * S(ph), 3 * S(ph, 1, .25)); p.look(-5 + 4 * S(ph, 2), 6 * S(ph), 5 * S(ph, 1, .1))
            p.reach('R', p.chest(-.04, -.02, .3), (.5, -1, 0), (-1, 0, 0), (-.3, .3, 1), .8)
            k = ease(env(ph, .3, .5, .65, .9))
            p.arm('L', **mixa(A((.12, -.85, .25), (.5, -.5, -1), (-.7, 0, .7), (0, -.8, .6), .25), A((.3, -.45, .6), (.5, -1, -.3), (-.3, .7, .6), (.3, .2, 1), .15), k))
        return M.over(fn, 10, 10, 'f_idle_neutral_01')
    redo('sing', sing)

    # ============================================================== fear and force
    def cower():
        c = square(pm('cmu-76-04').cut(1.9, 3.2), None, 0, 'upperChest').centred(); c = calm(pingpong(smoothc(c, .1)).rate(12, .6), .5, root=.3)
        c = plant(ground(c))
        def fn(p, t, ph):
            j = lwob(ph, 1, 9) * .5
            p.hold_feet(lambda q: (q.move((0, .78 - q.root[1], -.06)), upright(q, 20), q.bend(0, -12)))
            head_to(p, 30, 25, 0, .8)
            p.reach('L', p.headp(.1, .06 + j * .01, .2), (.5, -1, .3), (0, 0, 1), (-.5, 1, 0), .3, k=.8)
            p.reach('R', p.headp(-.08, .1, .22), (.5, -1, .3), (0, 0, 1), (-.5, 1, 0), .3, k=.8)
        return edit(c, fn)
    redo('cower', cower)

    def strain():
        """Braced against something that pushes back: the effort of a captured heave."""
        c = face(pm('cmu-82-06').cut(3.0, 7.5), None, 'hips'); c = pin(smoothc(c, .08), 0); c = loop(c, 0, 3.5, 20, .8)
        def fn(t, ph):
            j = lwob(ph, 4, 11); j2 = lwob(ph, 7, 13); s = S(ph)
            p = Pose((.01 * j, HIP * .9, -.05 + .03 * s), R(12, -10)); p.torso(16 + 3 * s + j, 8 + 2 * j2, 2 * j, -8, 4, 3 * j2)
            p.leg('L', (.17, ANK, .3), 5); p.leg('R', (-.2, ANK + .02, -.38), -30, pitch=15, toe=-15)
            return p
        base = life(bake(fn, 3.5, 20), c, .45, SPINE + NECK, .3)
        def arms(p, t, ph):
            j = lwob(ph, 4, 11); j2 = lwob(ph, 7, 13); s = S(ph)
            p.reach('R', p.chest(-.16 + .012 * j, .12 + .012 * j2, .5 - .03 * s), (.8, -.8, 0), (0, 0, 1), (.1, 1, .3), .45, lift=6, fwd=10)
            p.reach('L', p.chest(.14 - .012 * j2, .02 + .012 * j, .46 - .03 * s), (.8, -.8, 0), (-.2, 0, 1), (-.2, 1, .3), .5, lift=6, fwd=10)
        return edit(plant(base), arms)
    redo('tuneStrain', strain)

    def braced(name, src_, t0, k, dur=6, fps=12, arms=.0):
        return alive(name, src_, k, SPINE + NECK, t0, dur, fps, arms)
    redo('tune', braced('tune', 'm_idle_nervous_01', 3, .6, 8))
    redo('tuneUp', braced('tuneUp', 'm_gestic_listen_excited_01', 3, 1.2, 8, 12, .15))
    redo('tunePush', braced('tunePush', 'cmu-82-06', 3, .35, 6, 15))
    redo('command', braced('command', 'm_idle_breathe_02', 0, 1., 10, 8))
    redo('aim', braced('aim', 'm_idle_neutral_01', 0, .8, 8, 8))
    redo('hostage', braced('hostage', 'cmu-18-03_b', 1.5, .3, 6, 12))
    redo('grapple', braced('grapple', 'cmu-18-03_b', 1.5, .5, 4.8, 15))
    redo('caged', braced('caged', 'cmu-18-03_b', 1.5, .3, 8, 10))
    redo('embrace', braced('embrace', 'm_idle_neutral_01', 0, 1.2, 10, 6))
    redo('leanWall', braced('leanWall', 'm_idle_waiting_01', 2, .8, 12, 6))
    redo('hang', braced('hang', 'cmu-13-33', 3, .3, 6, 10))

    def climb():
        c = pm('anim-climb-up').take(slice(0, -1)); c.loop = True; c = c.centred()
        c.root[:, 1] += HIP - c.root[:, 1].mean(); c.root[:, 2] += .05
        return grip(c.rate(15, c.dur / 1.6), .8)
    redo('climb', climb)

    # ============================================================== acts
    B0 = lambda: M.idle0()

    def struck(name, secs, k=1., back=0., twist=0., mirror=False):
        """Quaternius hits begin at the moment of impact; their motion is measured from where they recover to."""
        def make():
            c = src(name).centred(True)
            if mirror: c = c.mirror()
            c = warp(c, (0, 0), (.07, 0), (secs, c.dur)); L = c.local(); B = B0()
            ref = {b: (B.W[b] if PARENT[b] is None else B.W[PARENT[b]].T @ B.W[b]) for b in TRACKS}
            u = np.arange(len(c)) / c.fps; w = np.minimum(1, u / .07) * k
            D = {}
            for b in TRACKS:
                d = Rot.from_matrix(L[b][-1].T @ L[b]).as_rotvec() * (w * (0.5 if b in LEGS or b == 'hips' else 1))[:, None]
                D[b] = ref[b] @ Rot.from_rotvec(d).as_matrix()
            o = grip(from_local(D, np.tile(B.root, (len(c), 1)) + (c.root - c.root[-1]) * w[:, None] * .5, fps=c.fps), .4)
            def fn(p, t, ph):
                e = ease(t / .08) * (1 - ease((ph - .15) / .85))
                M.shift(p, (0, -.04 * e * k, -back * e), -back * 60 * e, twist * .4 * e); p.bend(-back * 80 * e, twist * e)
            return inout(edit(o, fn), B, 0, .15)
        return make
    takes('hit', struck('Hit_Chest', .6, 1.2, .05), struck('Hit_Head', .65, 1.6, .06), struck('anim-hit-shoulder-l', .6, 1.3, .04, 15), struck('anim-hit-shoulder-r', .6, 1.3, .04, -15))
    takes('hitHeavy', struck('Hit_Chest', 1.0, 1.3, .12), struck('anim-hit-shoulder-l', 1.0, 2., .12, 25), struck('Hit_Head', 1.0, 1.4, .12, 20, True))

    def stumble(name, secs=1.3, amp=2.2):
        def make():
            c = face(pm(name), 0, 'hips'); t0 = onset(c); c = c.cut(t0, t0 + 1.6).centred(True)
            L = c.local(); c = calm(c, {b: amp for b in SPINE + NECK + ARMS}, toward={b: v[0] for b, v in L.items()})
            c = fit(home(c, .5), secs, 30)
            def fn(p, t, ph):
                for sd in 'LR': p.arm(sd, **A((.45, -.6, .5), (.5, -.5, -1), (0, -1, .3), grip=.15), k=.7 * env(ph, 0, .25, .4, .9))
            return inout(edit(edit(c, lambda p, t, ph: p.bend(14 * env(ph, 0, .25, .4, .9))), fn), B0(), .1, .3)
        return make
    takes('stumble', stumble('push-0009'), stumble('push-0001', 1.3, 1.6), stumble('push-0005', 1.3, 1.6))

    def fall(name, t0, t1, secs, lift=.0, rest=.22):
        def make():
            c = face(src(name).cut(t0, t1), 0, 'hips').centred(True)
            P = c.P(); mid = (P['head'][-1] + (P['footL'][-1] + P['footR'][-1]) / 2) / 2
            # drift the travel out so the body comes to rest over the mark
            u = np.linspace(0, 1, len(c)); u = u * u * (3 - 2 * u); c.root = c.root - np.outer(u, mid * [1, 0, 1])
            c.root[:, 1] += lift * np.clip(1 - c.root[:, 1] / .6, 0, 1)
            c = grip(fit(c, secs, 24), .3)
            def fn(p, t, ph):  # the arms come to rest on the floor
                k = ease((ph - rest) / .25)
                if k > 0:
                    for sd, sg in (('L', 1), ('R', -1)):
                        a = p.P['upperArm' + sd]; d = norm(V(sg * .55, 0, .8 if sd == 'L' else .6))
                        p.reach(sd, V(a[0], .06, a[2]) + d * ARM * .9, V(sg, .3, 0), V(0, 1, 0), d, .3, world=True, k=k)
            return M.settle(above(edit(c, fn), .05), .15)
        return make
    redo('fallBack', fall('cmu-90-18', .5, 2.4, 1.8, .03))
    def collapse():
        # the knees give first, then the body topples onto its side
        end = Pose.of(lieside(), 0); a = B0(); b = a.copy(); M.shift(b, (0, -.4, -.05), 10); b.bend(25); b.look(30); b.both(hang(.3))
        c = Pose((0, .5, 0), R(10)); c.torso(25, 0, 8, 30)
        for sd, sg in (('L', 1), ('R', -1)): c.leg(sd, (sg * .14, .12, -.4), 0, (0, -.6, 1), 70, -70)
        c.both(hang(.3))
        def fn(t, ph):
            if t < .45: return blend(a, b, ease(t / .45))
            if t < .75: return blend(b, c, ease((t - .45) / .3))
            u = min(1, (t - .75) / .55); q = blend(c, end, u * u * (2 - u) * .5 + ease(u) * .5)   # gathering speed as it goes over
            low = min(q.P[n][1] for n in ('footL', 'footR', 'shinL', 'shinR', 'handL', 'handR', 'foreArmL', 'foreArmR'))
            return q.move((0, max(0, .03 - low), 0))
        return lag(smoothc(bake(fn, 1.8, 24, False), .05), {'foreArmL': .08, 'foreArmR': .08, 'head': .06})
    redo('collapse', collapse)
    takes('knockdown', old['knockdown'], fall('cmu-90-18', .55, 1.9, 1.1, .03))

    def pick():
        c = face(pm('cmu-26-09').cut(.6, 3.7), 0, 'hips', .55).centred(True)
        c = warp(c, (0, 0), (.8, 1.7), (1.0, 1.95), (1.8, 3.1), fps=24)
        def fn(p, t, ph):
            k = env(ph, .15, .42, .55, .8); p.reach('R', V(-.15, .14, .42), (.6, 0, -1), (0, -1, 0), (0, -1, .3), .3 + .5 * (ph > .45), k=k * .8)
        return inout(edit(tuck(c, 8), fn), B0(), .2, .3)
    redo('pickUp', pick)

    def knock():
        c = rb('m_knock_door').cut(2.5, 5.1); c = fit(pin(c.centred(True)), 1.7, 24); return inout(grip(c, .3, 1.), B0(), .15, .25)
    redo('knock', knock)

    def smash():
        c = face(pm('cmu-79-01').cut(4.6, 7.0), 0, 'hips').centred(True)
        c = warp(c, (0, 0), (.38, .9), (.55, 1.3), (1.15, 2.2)); return inout(grip(c, 1.), B0(), .15, .3)
    redo('smash', smash)

    def throw(secs=1.0):
        def make():
            c = face(pm('cmu-141-11').cut(4.4, 6.2), 0, 'hips').centred(True); c = home(c, .4)
            return inout(grip(warp(c, (0, 0), (.3 * secs, .45), (.45 * secs, .85), (secs, 1.8)), .3, .5), B0(), .12, .25)
        return make
    redo('throw', throw())
    def punch():
        c = src('accad-male2-e4-cross-right'); P = c.P(); d = (P['handR'] - c.root) * [1, 0, 1]; i = np.linalg.norm(d, axis=1).argmax(); t = i / c.fps
        c = c.yaw(-np.arctan2(d[i, 0], d[i, 2])).cut(t - .35, t + .7).centred(True)
        return inout(grip(warp(home(c, .5), (0, 0), (.22, .35), (.7, 1.05)), 1.), B0(), .08, .25)
    redo('punch', punch)


    # tuning acts: the release comes at once, the body follows through and settles
    def burst():
        def fn(p, t, ph):
            g = env(ph, 0, .08, .1, .18); o = env(ph, .1, .2, .5, 1); s = np.exp(-max(0, ph - .2) * 8) * (ph > .2)
            M.shift(p, (0, -.08 * g - .06 * o, -.04 * o), 6 * g - 5 * o); p.bend(16 * g - 12 * o - 4 * s); p.look(16 * g - 16 * o)
            for sd, d in (('L', .03), ('R', 0)):
                oo = env(ph, .1 + d, .2 + d, .5 + d, 1)
                p.arm(sd, **A((-.45, -.3, .45), (1, -.5, 0), (0, 0, -1), grip=1), k=g)
                p.arm(sd, **A((.75, .15 + .1 * s - d * 3, .5), (0, -1, -.5), (.4, 0, 1), (.8, .4, .5), .05), k=oo)
        return lag(M.act(fn, 1.2, 30), LIMBS)
    redo('tuneBurst', burst)

    def tthrow(mirror=False):
        def make():
            c = face(pm('cmu-141-11').cut(4.6, 6.2), 0, 'hips').centred(True); c = home(c, .4)
            c = grip(warp(c, (0, 0), (.14, .3), (.3, .7), (1.0, 1.6)), .3, .3)
            if mirror: c = c.mirror()
            return inout(c, B0(), .08, .3)
        return make

    def quick(name, secs, at, was):
        """The old act, its moment of release brought forward and its limbs given follow-through."""
        def make():
            c = old[name](); return lag(warp(c, (0, 0), (at, was * c.dur), (secs, c.dur)), LIMBS)
        return make
    takes('tuneThrow', quick('tuneThrow', 1.0, .22, .44), tthrow())
    redo('tuneLift', quick('tuneLift', 1.6, .2, .25))
    redo('tuneSlam', quick('tuneSlam', 1.3, .35, .45))
    for n, d in (('push', 1.4), ('pull', 1.4), ('shove', 1.0), ('stab', .8), ('slash', .8), ('tear', 1.3), ('inject', 2.0)): redo(n, quick(n, d, d * .4, .44))

    def jump():
        c = pin(src('Jump_Start').cut(.1, .8).centred(True), 0, (1, 1, 1)); c.root[:, 1] = HIP; return inout(grip(fit(c, .8, 30), .3), B0(), .05, .3)
    redo('jump', jump)
    def land():
        c = grip(fit(src('Jump_Land').cut(0, .8).centred(True), .6, 30), .3); b = B0()
        return inout(above(edit(c, lambda p, t, ph: blend(b, p, .6)), .0), b, .04, .25)
    redo('land', land)

    def wake():
        a = Pose.of(CLIPS['sleepStand'][0](), 0); b = B0(); m = b.copy(); m.bend(-5); m.look(-8, 18); m2 = b.copy(); m2.look(2, -12)
        return lag(keyed([(0, a), (.4, a), (.9, m), (1.5, m2), (2.0, b)], 20), {'head': .08, 'foreArmL': .1, 'foreArmR': .1})
    redo('wake', wake)
