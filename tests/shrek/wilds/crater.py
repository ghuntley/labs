"""The volcano: the climb, the crater, the rope bridge and the keep on its spire."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

PLANKW = M('wood_rough', '#b09880', var=.15)
ROPEW = M('rope', '#a08870', uv=.3)


def rope_bridge(s, B):
    z0, z1, sag, w = B['z0'], B['z1'], B['sag'], B['w']
    def P(u, x=0, dy=0): return V((x, -sag * 4 * u * (1 - u) + dy, lerp(z0, z1, u)))
    L = abs(z1 - z0); n = int(L / .42)
    # two halves, each hinged at its own end so the span can burn through and drop
    for half, (u0, u1, anchor) in enumerate(((0, .5, 0), (.5, 1, 1))):
        a = P(anchor)
        with s.prop('span%d' % half, a.x, a.y, a.z, size=(w, 1, L / 2), surface='wood'):
            with s.at(-a.x, -a.y, -a.z):
                for i in range(n):
                    u = (i + .5) / n
                    if not (u0 <= u < u1): continue
                    if abs(u - .5) < .012: continue
                    p = P(u); slope = math.atan2(-sag * 4 * (1 - 2 * u), z1 - z0)
                    tilt = math.atan(sag * 4 * (1 - 2 * u) / L)
                    if R.random() < .06 and .1 < u < .9: continue
                    s.cbox(PLANKW, jit(.08), p.y - .04, p.z, w + jit(.2), .07, .3 + jit(.04), yaw=jit(.04), rx=tilt, rz=jit(.02), b=.015)
                us = [lerp(u0, u1, i / 16) for i in range(17)]
                for sg in (-1, 1):
                    s.tube(ROPEW, [P(u, sg * (w / 2 - .25), -.1) for u in us], .05, 5, cap=False)
                    s.tube(ROPEW, [P(u, sg * (w / 2 + .1), 1.25 + .5 * (abs(u - .5) * 2) ** 6) for u in us], .045, 5, cap=False)
                    k = 12
                    for i in range(k):
                        ua, ub = lerp(u0, u1, i / k), lerp(u0, u1, (i + 1) / k)
                        hi = lambda u: 1.25 + .5 * (abs(u - .5) * 2) ** 6
                        A = P(ua, sg * (w / 2 - .1), -.05) if i % 2 == 0 else P(ua, sg * (w / 2 + .1), hi(ua))
                        Bp = P(ub, sg * (w / 2 + .1), hi(ub)) if i % 2 == 0 else P(ub, sg * (w / 2 - .1), -.05)
                        s.rod(ROPEW, A, Bp, .025, n=4, cap=False)
    # the plank that gives way under Donkey
    p = P(.5)
    with s.prop('plank', 0, p.y - .08, p.z, size=(w, .1, 1), surface='wood'):
        for i in (-1, 0, 1): s.box(PLANKW.k(.8), 0, 0, i * .4, w, .07, .32, b=.015)
    for u, d in ((0, 1), (1, -1)):
        p = P(u)
        for sg in (-1, 1):
            x = sg * (w / 2 + .5)
            timber(s, M('wood_beam', '#8a7868'), (x, -.5, p.z), (x + sg * .2, 3.0, p.z + d * .2), .4, .4)
            for k in range(4): s.torus(ROPEW, x + sg * .12, 1.6 + k * .1, p.z + d * .12, .27, .05, n=10, k=4)
            s.rope(ROPEW, (x + sg * .2, 2.8, p.z + d * .2), (x + sg * 1.5, 0, p.z + d * 4), .1, .05)
            s.box(WOOD, x + sg * 1.5, -.2, p.z + d * 4, .25, .7, .25)
            s.post(x, 0, p.z, .3, 3, nocam=True)


def keep(s, gz):
    """The ruined keep, gate at z = gz facing +Z."""
    s.flat = True
    # landing causeway
    s.box(KEEP, 0, -3, gz + 9, 13, 3, 20, b=0)
    s.box(FLAG, 0, -.02, gz + 9, 12.6, .04, 19.6, b=0)
    for sg in (-1, 1):
        for i in range(9):
            z = gz + 1 + i * 2.1
            if R.random() < .25: continue
            s.box(KEEP2, sg * 6.3, 0, z, .6, rnd(.5, 1.1), 1.9, b=0)
        s.box(KEEP, sg * 4.2, -3, gz + 18.5, 4.6, 3.9, 1, b=0)
        gothic_tower(s, sg * 7.5, -4, gz + 16, 1.8, 9, 6, n=10, detail=False, broken=sg > 0)
        s.box(KEEP, sg * 6.5, -14, gz + 8, 1.5, 12, 3, b=0, top=(1, 2.5))
    mesa(s, BASALT, 0, -2.5, gz + 8, 7, 30, waist=.5)
    # the great rock
    mesa(s, BASALT, 0, -1, gz - 26, 34, 40, n=28, k=8, jag=.25, waist=.55)
    for i in range(14):
        a = lerp(.7, TAU - .7, i / 13); d = rnd(26, 36)
        crag(s, BASALT, math.sin(a) * d, -30, gz - 26 + math.cos(a) * d, rnd(5, 9), rnd(25, 45), n=7, k=5)
    # gatehouse
    with s.at(0, 0, gz):
        wall(s, KEEP, -14, 14, 16, 4, [(0, 6, 0, 6, 1)], z=-2)
        s.extrude(glow('#ff4a14', .15), arch_pts(6, 6, 10, 1), .2, z=-3.0, b=0)
        s.flat = False
        archway(s, KEEP2, 6, 6, .8, 1.2, 1, z=.3, n=13); archway(s, KEEP2, 7.6, 6, .5, .6, 1, z=.2, n=13)
        stones(s, KEEP2, -13, 13, 0, 14, 0, .12, 1.1, .18, holes=[(0, 9, 0, 12)])
        s.flat = True
        for i in range(9): s.rod(IRON, (-2.8 + i * .7, 11, -1.5), (-2.8 + i * .7, 5.5 + abs(i - 4) * .3, -1.5), .07, n=4)
        for j in range(4): s.rod(IRON, (-3, 6.5 + j, -1.5), (3, 6.5 + j, -1.5), .06, n=4)
        for i in range(10):
            if i in (3, 7): continue
            s.box(KEEP2, -12.6 + i * 2.8, 16, -.4, 1.6, rnd(1, 2), .8, b=0)
        s.box(KEEP2, 0, 15.4, .2, 28.5, .8, 1, b=0)
        for sg in (-1, 1):
            gothic_tower(s, sg * 14, -6, -2, 4.5, 32, 20)
            pinnacle(s, KEEP2, sg * 5.5, 16, -1, .8, 7)
            s.box(KEEP2, sg * 5.5, 0, .4, 1.6, 16, 1.4, b=0, top=(.8, .5))
            with s.at(sg * 9, 13, .3): banner(s, 2.6, 8, '#3a1418', '#4a4034', emblem=False)
            with s.at(sg * 5, 0, 2.5): brazier(s, 1.4, .6, light=False)
    s.light(0, 8, gz + 12, '#ff8a50', 120, 35, flicker=.4, halo=0)
    # curtain walls
    for sg in (-1, 1):
        with s.at(sg * 24, -2, gz - 22, sg * 1.9): ruin_wall(s, KEEP, -18, 18, 20, 3, var=.5, sd=sg * 3, step=3)
        gothic_tower(s, sg * 27, -8, gz - 38, 5, 44 if sg < 0 else 36, 24, broken=sg > 0)
    # great hall
    with s.at(0, 0, gz - 24):
        s.box(KEEP, 0, -2, 0, 22, 30, 30, b=0)
        s.extrude(SLATE, [(-12, 0), (12, 0), (0, 14)], 31, y=28, b=0)
        s.extrude(KEEP, [(-11, 0), (11, 0), (0, 13)], .8, y=28, z=15.4, b=0)
        s.cyl(glow('#c04018', 1.2), 0, 33, 15.7, 2.6, .3, n=12, rx=PI / 2, b=0)
        s.torus(KEEP2, 0, 33, 16, 2.7, .4, n=16, rx=PI / 2)
        for i in range(5):
            z = -12 + i * 6
            for sg in (-1, 1):
                with s.at(sg * 11, 10, z, sg * PI / 2): s.extrude(glow('#ff5a20', 1.5) if (i * 7 + sg) % 3 == 0 else BLACK, arch_pts(2.4, 9, 6, 1), .3, b=0)
                s.box(KEEP2, sg * 17, -2, z + 3, 2.2, 20, 2.2, b=0); pinnacle(s, KEEP2, sg * 17, 18, z + 3, 1, 7)
                buttress(s, KEEP2, (sg * 17, 15, z + 3), (sg * 11, 24, z + 3), 1.4, 2)
        for sx in (-6, 0, 6): s.extrude(glow('#c04018', 1.2) if sx == 0 else BLACK, arch_pts(2.6, 8, 6, 1), .3, x=sx, y=14, z=15, b=0)
        for sg in (-1, 1): pinnacle(s, KEEP2, sg * 11, 28, 15, 1.2, 10)
    # the highest tower, with Fiona's lit window
    tx, tz = 8, gz - 44
    gothic_tower(s, tx, -5, tz, 6, 78, 30, n=14, lit=glow('#ffb060', 3))
    with s.at(tx, 62, tz + 5.6): s.extrude(glow('#ffc070', 5), arch_pts(2.2, 4, 8, 1), .6, b=0)
    gothic_tower(s, -10, -5, gz - 46, 4.5, 58, 26)
    gothic_tower(s, -2, 20, gz - 30, 3, 30, 22, n=10)
    gothic_tower(s, 20, -5, gz - 14, 3, 30, 16, n=10)
    gothic_tower(s, -20, -5, gz - 12, 3.2, 24, 14, n=10, broken=True)
    s.box(KEEP, 0, 40, gz - 45, 18, 3, 3, b=0)
    with s.at(-1, 30, gz - 45): arch_fill(s, KEEP, 12, 4, 10, 2.5, 1)
    s.flat = False


def crater():
    G = Ground('wilds-crater', -160, -220, 160, 200, 2); L = G.L
    s = Scene('crater', reach=4, ground=None, ao=.8)
    cx, cz = L['C']; rim, lava = L['RIM'], L['LAVA']; T = L['trail']
    rope_bridge(s, L['bridge'])
    keep(s, L['gate'][2])
    # lip under the near end of the bridge
    s.box(BASALT, 0, -6, 27.5, 9, 6, 8, b=.3, top=1.0)
    mesa(s, BASALT, 0, -.3, 30, 8, 30, waist=.8)
    for sg in (-1, 1):
        for i in range(5):
            x, z = sg * (7 + i * 3), 25 + i * 1.2 + jit(1)
            s.rock(BASALT, x, G(x, z + 3) - 1, z, rnd(2, 3.5), (1, 1.2, 1), sub=2)
    # crater wall crags
    with s.part('far', noao=1, noshadow=1):
        for i in range(26):
            a = lerp(.4, TAU - .4, i / 25) + jit(.08); d = rim + rnd(0, 20)
            x, z = cx + math.sin(a) * d, cz + math.cos(a) * d
            crag(s, BASALT, x, G(x, z) - 15, z, rnd(10, 18), rnd(25, 55) * (.5 + .5 * math.sin(a / 2)), n=9, k=6, lean=(-math.sin(a) * 5, -math.cos(a) * 5), top=.2, sm=True)
        for i in range(24):
            a = lerp(.25, TAU - .25, i / 23) + jit(.08); d = rim - rnd(8, 14)
            crag(s, BASALT, cx + math.sin(a) * d, lava - 5, cz + math.cos(a) * d, rnd(6, 11), rnd(14, 32), n=8, k=5, top=.25, sm=True)
        # stacks in the lava
        for x, z, r, h in ((-30, -5, 7, 32), (34, 2, 6, 24), (-48, -40, 9, 46), (50, -50, 8, 40), (22, -14, 4, 14), (-20, 8, 4, 12), (-55, -100, 10, 55), (55, -105, 10, 50)):
            crag(s, BASALT, x, lava - 4, z, r, h, n=10, k=7, top=.3, sm=True)
    # gully walls on the climb
    for i in range(30):
        z = 44 + i * 4.2; sg = 1 if i % 2 else -1
        x = sg * rnd(26, 34)
        crag(s, BASALT, x, G(x, z) - 4, z, rnd(5, 9), rnd(12, 26), n=9, k=6, lean=(-sg * rnd(0, 3), jit(2)), top=.2, sm=True)
    for x, z, r in ((14, 86, 3), (-22, 128, 3)): s.post(x, G(x, z) - 2, z, 6, 14, 'stone')
    # brimstone vents beside the trail
    for i, (x, z) in enumerate(L['vents']):
        y = G(x, z)
        s.lathe(M('basalt', '#c8b070'), [(1.8, -.5), (1.2, .4), (.7, .8), (.45, .7), (.3, 0)], x, y, z, n=10, wob=.2)
        s.cyl(glow('#ffb020', 3), x, y + .2, z, .4, .1, n=8, b=0)
        for k in range(5): s.rock(paint('#c8b040'), x + jit(1.5), y, z + jit(1.5), .25, sub=1)
        s.fx('steam', x, y + .8, z, 1.5)
    # bones and lost gear near the lip
    bx, bz = L['bones']
    with s.at(bx - 2, G(bx - 2, bz), bz, .5): skeleton(s, 1.1)
    s.post(bx - 2, -1, bz, 2.2, 4, 'stone', nocam=True)
    with s.at(8, G(8, 36), 36): knight_debris(s, 1.5, 3)
    with s.at(-4.5, 0, -36): knight_debris(s, 1, 2)
    with s.at(6, G(6, 141), 141, .5):
        signpost(s, 1.6, .9, 1.5); s.sign('TURN BACK\nDragon ahead', 0, 1.95, .07, 1.5, .8, style='wood')
    for x, z in ((-10, 0), (10, -12), (0, 0)): s.light(x, -10, z, '#ff5a18', 250, 45, flicker=.3, halo=0)
    s.export('assets/wilds/crater.glb')


if __name__ == '__main__':
    run({'crater': crater})
