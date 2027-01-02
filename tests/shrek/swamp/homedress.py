"""Dressing for the variants of swamp-home."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *
from props import *

BARK = M('bark', '#e0dcd0', uv=.6)


def variants(s, G, L):
    with s.part('only_camp'):
        cols = [('#c8a878', '#8a4a30'), ('#b8a888', None), ('#a88868', '#c8b088'), ('#8a8a60', None), ('#c0a070', '#5a6a80')]
        for i, (x, z, yaw) in enumerate(L['tents']):
            c, c2 = cols[i % 5]
            with s.at(x, 0, z, yaw):
                if i % 3 == 1: pavilion(s, 2.2, 2.0, '#b89868', '#8a6a48', 10)
                else: tent(s, 3.6, 4, 3.0, c, c2)
        for (x, z) in L['fires']:
            with s.at(x, 0, z): campfire(s)
        for (x, z, yaw) in ((-8, 8, 0), (10.8, 4, 1.57), (-4, 22, .2), (9.8, 17, 1.4)):
            with s.at(x, 0, z, yaw): log(s, BARK, (-1.2, .28, 0), (1.2, .28, 0), .3)
        with s.at(-1.5, 0, 21): tripod_pot(s)
        with s.at(17, 0, 26, .6): cart(s); s.solid(0, 0, 0, 2, 1.5, 3)
        for (x, z) in ((-10, 12), (14, -2), (-6, 27), (5, 26)):
            with s.at(x, 0, z, rnd(0, 3)): crate(s, .8); s.solid(0, 0, 0, .8, .8, .8, nocam=True)
            with s.at(x + .9, 0, z + .3): sack(s)
        bunting(s, (-12, 3.2, 9), (-9, 3.4, 25), 1.0, ['#c8b8a0', '#8a6a5a', '#7a8a9a'], 7, cloth=True)
    with s.part('only_empty'):
        for i, (x, z, yaw) in enumerate(L['tents'][:5]):
            with s.at(x, 0, z, yaw):
                s.rod(WOOD, (-1, 0, 0), (.5, 1.6, .3), .05); s.rod(WOOD, (1, .05, -1), (-.5, .1, 1.5), .05)
                s.grid(M('cloth', '#a89878'), lambda u, v: ((u - .5) * 3, .05 + .5 * max(0, 1 - math.hypot(u - .6, v - .5) * 2.5) + .05 * nz(u * 6, v * 6, i), (v - .5) * 3), 8, 8, two=True)
        for (x, z) in L['fires']:
            with s.at(x, 0, z): campfire(s, lit=False)
        for i in range(16):
            x, z = rnd(-11, 11), rnd(0, 24)
            k = i % 4
            with s.at(x, 0, z, rnd(0, 6)):
                if k == 0:
                    with s.at(0, .35, 0, rz=PI / 2): barrel(s, .35, .9)
                elif k == 1: s.torus(M('hay'), 0, .1, 0, .5, .14, n=12, k=5)
                elif k == 2: crate(s, .6)
                else: s.box(WOOD, 0, 0, 0, 1.6, .06, .25)
    with s.part('only_wall'):
        P = curve([(x, 0, z) for x, z in L['wall']], 6)
        for i in range(0, len(P) - 1, 2):
            a, b = P[i], P[min(i + 2, len(P) - 1)]
            if abs(a.x + 1.5) < 1.6: continue
            log(s, M('bark', '#c8c0b0'), a + V((0, .14, 0)), b + V((jit(.1), .16, jit(.1))), rnd(.1, .16), 7)
            if i % 4 == 0: log(s, M('bark', '#c8c0b0'), a + V((.3, .36, 0)), b + V((.2, .34, .1)), .1, 6)
            s.rock(M('rock'), a.x, 0, a.z + .3, rnd(.18, .3), sub=1)
            if i % 4 == 2: log(s, WOOD, (a.x, -.1, a.z), (a.x + jit(.1), .9, a.z), .07, 6)
    with s.part('only_party'):
        ax, az = L['arch']
        with s.at(ax, 0, az - 1.5):
            pts = [(math.cos(a) * 2.6, 1.2 + math.sin(a) * 2.8 if 0 <= a <= PI else 0, 0) for a in [PI * i / 12 for i in range(13)]]
            pts = [(2.6, 0, 0)] + pts + [(-2.6, 0, 0)]
            s.tube(BARK, pts, .14, 8, wob=.15)
            s.tube(M('foliage'), [(p[0] + .15 * math.sin(i * 2), p[1], .15 * math.cos(i * 2)) for i, p in enumerate(curve(pts, 3))], .08, 5)
            for i, p in enumerate(curve(pts, 3)):
                if p[1] > .6: blossom(s, (p[0] + jit(.2), p[1] + jit(.2), p[2] + .15 + jit(.1)), .16, pick(['#f4a0c0', '#fff0f0', '#f0d060', '#d080c0']))
            for sg in (-1, 1): s.post(sg * 2.6, 0, 0, .25, 3)
        s.box(M('cloth', '#e8dcc8'), ax, 0, az + 5, 2.2, .03, 12, b=0)
        poles = [(-11, 4), (11, 8), (-12, 20), (10, 22), (0, 25), (-6, -6), (6, -6)]
        for (x, z) in ((0, 4), (-6, 13), (6, 13), (0, 20)): s.light(x, 5, z, '#ffc890', 40, 22)
        for x, z in poles:
            log(s, BARK, (x, 0, z), (x, 5.2, z), .1, 6); s.ball(glow('#ffd080', 3), x, 5.3, z, .2, n=8)
        C = ['#e86a8a', '#f0c040', '#80c050', '#60a0e0', '#f09040']
        for i, j in ((0, 1), (0, 3), (2, 1), (2, 3), (5, 0), (6, 1), (4, 0), (4, 1), (5, 6)):
            bunting(s, (poles[i][0], 5, poles[i][1]), (poles[j][0], 5, poles[j][1]), 1.0, C, 16)
        x, z, yaw = L['band']
        with s.at(x, 0, z, yaw): bandstand(s)
        for (x, z, yaw) in ((-11, 7, 1.57), (8, 16, -1.9)):
            with s.at(x, 0, z, yaw):
                table(s, 3.4, 1.2, 1.0, solid=True); s.box(LINEN, 0, 1.0, 0, 3.5, .02, 1.3, b=0)
                drape(s, LINEN, 3.5, .35, 0, .66, .65, 10, .02, nv=1)
                for i in range(6):
                    with s.at(-1.4 + i * .55, 1.02, jit(.25)):
                        if i % 2: pot(s, .18, .14, M('ceramic'), 3); [s.ball(gloss(pick(['#c03020', '#e0a020', '#70a030'])), jit(.08), .16, jit(.08), .07, n=6) for _ in range(3)]
                        else: mug(s, r=.08, h=.2)
        with s.at(4.5, 0, 5.5):
            s.cyl(PLANK, 0, 0, 0, .9, .9, n=16); s.cyl(LINEN, 0, .9, 0, 1.0, .03, n=16, b=0); cake(s, 0, .93, 0); s.post(0, 0, 0, .9, 1, nocam=True)
            s.mark('cake', 0, 1.83, 0); s.mark('cakeBy', -1.6, 0, 1.0, 2.1)
        for i in range(10):
            x, z = poles[i % 7]; 
            for k in range(2):
                e = V((x + jit(.8), 3.6 + rnd(0, 1), z + jit(.8)))
                s.ball(gloss(pick(C)), e.x, e.y, e.z, .3, (1, 1.2, 1), n=10); s.rod(LINEN, (x, 2.2, z), e - V((0, .35, 0)), .008, n=3, cap=False)


def build():
    G = Ground('swamp-home', -60, -50, 60, 70, 1)
    s = Scene('homedress', reach=2.5)
    variants(s, G, G.L)
    s.export('assets/swamp/homedress.glb')


if __name__ == '__main__':
    run({'homedress': build})
