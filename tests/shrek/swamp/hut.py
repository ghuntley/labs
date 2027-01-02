"""Inside Shrek's house."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *
from props import *

R0, H = 6.6, 3.6
EARTH = M('plaster', '#c8b8a0', var=0)
BARK = M('bark', '#d8c8b0')


def build():
    s = Scene('hut', reach=1.6)
    disc(s, M('flagstone', '#b8a890', uv=.8), R0 + .5)
    with s.at(3.2, 0, .4): rug(s, 4.4, 5.0, '#5a4a30', '#8a7448')
    with s.at(-.5, 0, 2.2): rug(s, 2.6, 2.6, '#4a5a38', '#8a8050', round_=True)
    drum(s, EARTH, R0, H, n=48, wob=.03, surface='wood', cols=[.7, .8, .9, 1, 1, .95, .8])
    # domed ceiling with roots
    prof = [(R0 * math.cos(t * PI / 2) ** .8, H + 2.6 * math.sin(t * PI / 2)) for t in [i / 8 for i in range(9)]]
    prof[-1] = (0, H + 2.6)
    s.lathe(EARTH.k(.75), prof[::-1], n=40, wob=.03, sharp=180)
    s.solid(0, H + 1.2, 0, 13, .5, 13, tag='ceiling')
    for i in range(11):
        a = i / 11 * TAU + .3
        pts = [(math.sin(a + .05 * math.sin(j + i)) * (r - .12), y - .1, math.cos(a + .05 * math.sin(j + i)) * (r - .12)) for j, (r, y) in enumerate(prof[:-1])]
        s.limb(BARK, [(math.sin(a) * (R0 - .1), -.2, math.cos(a) * (R0 - .1))] + pts, .32, .08, n=8, k=2, wob=.2)
        if i % 2: hang_moss(s, pts[3], rnd(.6, 1.2), .6, MOSS('#a89878'))
    for i in range(30):
        a = rnd(0, TAU); y = rnd(.1, 3.2)
        if min(abs(math.atan2(math.sin(a - q), math.cos(a - q))) for q in (0, PI - .1, .8, -2.45, 1.95)) < .3: continue
        s.blob(M('rock', '#b0a090'), math.sin(a) * (R0 - .05), y, math.cos(a) * (R0 - .05), rnd(.15, .35), (1.3, .8, .5), sub=1, yaw=a)

    # door
    with onring(s, 0, R0 - .25):
        planks(s, RW, -2.0, 2.0, 0, 3.6, -.1, w=.32, rough=1.4, holes=[(-1.1, 1.1, 0, 3.0)])
        s.extrude(BLACK, arch_pts(2.2, 2.0, 10), .05, z=-.12, b=0)
        pts = [(-1.2, 0, .05)] + [(math.cos(PI - PI * i / 10) * 1.2, 2.0 + math.sin(PI * i / 10) * 1.15, .05) for i in range(11)] + [(1.2, 0, .05)]
        s.tube(BARK, pts, .16, 8, up=(0, 0, 1), wob=.1)
        with s.prop('door', 0, 0, 0, size=(2.1, 3, .15), pivot=(-1.05, 0, 0), hinge=-1.6): door(s, 2.1, 3.0, M('wood_plank', '#c8b8a0'), t=.1, arch=.9)
        s.box(M('straw'), 0, 0, .9, 1.8, .03, .9, b=.01)
    # windows
    for a in (.8, -2.45, 1.95):
        with onring(s, a, R0 - .2, 1.3):
            s.extrude(glow('#304868', 1.2), arch_pts(1.3, 1.0, 10, .4), .1, b=0)
            with s.part('only_alone__win'): s.extrude(glow('#b8c8e0', 2.5), arch_pts(1.3, 1.0, 10, .4), .1, z=.03, b=0)
            pts = [(-.7, -.05, .1)] + [(math.cos(PI - PI * i / 10) * .7, 1.0 + math.sin(PI * i / 10) * .95, .1) for i in range(11)] + [(.7, -.05, .1), (-.7, -.05, .1)]
            s.tube(BARK, pts, .12, 7, up=(0, 0, 1), wob=.1)
            s.limb(BARK, [(0, 0, .08), (.05, 1, .08), (0, 1.9, .08)], .04, .03, n=5); s.rod(BARK, (-.65, .9, .08), (.65, 1.0, .08), .035, n=5)
            s.box(RW, 0, -.2, .2, 1.8, .14, .45, b=.03)
    s.light(3.6, 2.4, 3.4, '#7090c0', 5, 8)

    # hearth
    with s.at(.6, 0, -6.3):
        fireplace(s, 3.0, 5.6, M('stone_wall', '#c8b8a8'), 1.8, 1.5, 1.1, mantel=BARK)
        with s.at(0, .75, .65): cauldron(s, .38)
        s.rod(IRON, (0, 1.5, .65), (0, 1.3, .65), .02, n=4)
        clutter(s, 2.6, 2.2, 'mix', .4, .7)
        s.solid(0, 0, .6, 3.2, 4, 1.3, surface='stone')
    with s.at(2.6, 0, -5.3, -.5, s=.7): woodpile(s)
    # armchair, rug, lamp
    with s.at(-3.0, 0, -2.6, .75):
        with s.at(0, 0, 1.0): rug(s, 3.2, 3.2, '#7a6a48', '#a89868', round_=True)
        ogre_chair(s)
    with s.at(-5.2, 0, -1.4):
        s.limb(BARK, [(0, 0, 0), (.1, .8, 0), (-.08, 1.6, .05), (.05, 2.2, 0)], .09, .04, n=7, wob=.2)
        s.cyl(BARK, 0, 0, 0, .3, .12, .15, n=10)
        s.lathe(glow('#ffc070', 2.2), [(.36, 2.1), (.24, 2.6)], n=10)
        s.light(0, 2.3, .3, '#ffb060', 8, 8, flicker=.2)
    with s.at(-4.3, 0, -3.6, 1.0):
        table(s, 1.2, .6, .8, RW); clutter(s, 1.0, .8, 'books')
    # dining table
    with s.at(3.4, 0, .4):
        table(s, 2.8, 1.4, 1.0, M('wood_rough'), BARK, .12, solid=True)
        for z, yaw in ((-1.55, 0), (1.55, PI)):
            with s.at(0, 0, z, yaw): chair(s, RW, .58, .8, 1.0)
        with s.at(1.0, 1.0, 0):
            pot(s, .14, .3, M('terracotta'), 2)
            for i in range(5): s.limb(BARK, [(0, .25, 0), (jit(.15), .6, jit(.15)), (jit(.3), .9, jit(.3))], .015, .006, n=4, k=2)
        with s.at(-1.0, 1.0, .1): candle(s, .3, .06, m=M('wax', '#e0c070'))
        s.light(-1.0, 1.7, .1, '#ffb060', 5, 7, flicker=.5)
        with s.part('not_guests'):
            with s.at(0, 1.0, -.35): pot(s, .25, .12, RW, 3); s.cyl(gloss('#6a7a2a'), 0, .08, 0, .2, .01, n=10, b=0)
            mug_big(s, .5, 1.0, -.4)
    # bed nook with curtain
    with s.at(-4.6, 0, 2.2, 1.95):
        bed(s, 1.9, 2.7, .65, RW, M('cloth', '#7a6a50'), 0)
        s.solid(0, 0, 0, 2.0, .65, 2.8, nocam=True)
        for sg in (-1, 1):
            log(s, BARK, (sg * 1.5, 0, 1.7), (sg * 1.5, 3.2, 1.7), .1)
            drape(s, M('cloth', '#8a3a2a'), .8, 3.0, sg * 1.2, .1, 1.75, 5, .07, tie=.4)
        log(s, BARK, (-1.7, 3.15, 1.7), (1.7, 3.15, 1.7), .07)
    # shelves and kitchen
    with s.at(4.6, 0, -3.6, -.9):
        shelf(s, 2.2, 2.6, .5, 4, RW, 'mix'); s.solid(0, 0, 0, 2.2, 2.6, .6, nocam=True)
    with s.at(5.9, 0, .6, -PI / 2):
        table(s, 2.0, .7, 1.0, RW, solid=True); clutter(s, 1.8, 1.0, 'pots', .5)
        for i in range(6):
            s.rod(ROPE, (-.8 + i * .3, 3.0, 0), (-.8 + i * .3, 2.5, 0), .008, n=3)
            s.ball(paint(pick(['#c8a060', '#a080c0', '#8a9a50'])), -.8 + i * .3, 2.4, 0, .1, (1, 1.4, 1), n=8)
        log(s, BARK, (-1.1, 3.0, 0), (1.1, 3.0, 0), .05)
    with s.at(5.6, 0, 2.9): barrel(s, .45, 1.1); s.post(0, 0, 0, .45, 1.1, nocam=True)
    with s.at(-2.2, 0, 5.6, 2.7): chest(s, 1.3, .7, .8, RW); s.solid(0, 0, 0, 1.3, 1, .8, nocam=True)
    with s.at(-3.6, 0, 4.9): sack(s, .4)
    with s.at(2.0, 0, 5.7): bucket(s, 1.4)
    # hanging wheel chandelier
    with s.at(0, 3.9, 0): chandelier(s, 1.0, 6, RW, 2.0)
    s.light(0, 3.4, .5, '#ffb878', 7, 12)
    for i in range(40):
        a = rnd(0, TAU)
        if abs(math.atan2(math.sin(a), math.cos(a))) < .3: continue
        s.blob(M('moss'), math.sin(a) * (R0 - .15), rnd(0, .3), math.cos(a) * (R0 - .15), rnd(.3, .6), (1.4, .6, .7), sub=1, yaw=a)
    for i in range(16):
        a = rnd(0, TAU); d = rnd(2, 5.5)
        hang_moss(s, (math.sin(a) * d, H + 2.6 * math.sqrt(max(0, 1 - (d / R0) ** 2.4)) - .1, math.cos(a) * d), rnd(.5, 1.1), .7, MOSS('#b0a080'))
    with s.at(-1.6, 0, -5.4, .3):
        shelf(s, 1.2, 1.8, .45, 3, RW, 'pots'); s.solid(0, 0, 0, 1.2, 1.8, .5, nocam=True)
    with s.at(-1.5, 0, -3.4): stump_seat(s, .35, .45)
    with s.part('only_guests'):
        for i in range(10):
            a = rnd(0, TAU); d = rnd(1, 4)
            with s.at(math.sin(a) * d, 0, math.cos(a) * d, rnd(0, 3)):
                if i % 3 == 0: sack(s, .25)
                elif i % 3 == 1: s.blob(M('cloth', pick(['#a05040', '#5070a0', '#c0a050'])), 0, .08, 0, .4, (1.3, .25, 1), sub=1)
                else: pot(s, .15, .25)
    s.export('assets/swamp/hut.glb')


if __name__ == '__main__':
    run({'hut': build})
