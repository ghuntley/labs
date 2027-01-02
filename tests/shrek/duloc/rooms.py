"""Interiors of the DuLoc realm: dungeon, palace, windmill."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *


def dungeon():
    s = Scene('dungeon', reach=2.5)
    F = room(s, -9, -10, 9, 9, 7, CASTLE, M('flagstone'), CASTLE)
    for z in (-6, -1, 4):
        for sx in (-1, 1):
            column(s, CASTLE, sx * 6.5, 0, z, .5, 4.5, gothic=True); s.post(sx * 6.5, 0, z, .6, 5, 'stone')
        pts = [(*arch_at(6.5, 4.5, i / 12, .5), z) for i in range(13)]
        pts = [(x, min(y, 4.5 + (y - 4.5) * .3), z) for x, y, z in pts]
        s.tube(CASTLE, pts, .35, 6)
    for side, L in (('n', 9), ('s', 9), ('e', 9.5), ('w', 9.5)):
        with onwall(s, F, side, 0 if side in 'ns' else -.5): stones(s, CASTLE, -L, L, 0, 6, 0, .08, .7, .25)
    # the table: its top rides up and down on geared posts
    with s.at(0, 0, 0):
        with s.prop('top', 0, .62, 0, size=(2.8, .1, 1.6), lift=.55):
            for i in range(5): s.box(M('wood_dark'), 0, -.1, -.64 + i * .32, 2.8, .1, .31, b=.015)
            for sx in (-1, 1):
                for sz in (-1, 1): s.box(IRON, sx * 1.22, -.62, sz * .65, .13, .52, .13, b=.02)
                s.box(IRON, sx * 1.5, -.08, 0, .3, .08, .2, b=.01)
            for sz in (-1, 1): s.box(IRON, 0, -.2, sz * .65, 2.4, .1, .06, b=0)
            s.box(M('steel'), 0, 0, 0, 2.5, .01, 1.3, b=0)
            for sx in (-1, 1): s.box(M('steel'), sx * 1.25, 0, 0, .03, .04, 1.3, b=0); s.box(M('steel'), 0, 0, sx * .65, 2.5, .04, .03, b=0)
            for i in range(14): s.ball(paint('#b87a3a'), jit(1), .015, jit(.5), .012, n=4, rings=2)
        for sx in (-1, 1):
            for sz in (-1, 1): s.box(IRON, sx * 1.22, 0, sz * .65, .2, .3, .2, b=.02)
            s.rod(IRON, (sx * 1.6, 0, 0), (sx * 1.6, 1.7, 0), .06); s.cyl(IRON, sx * 1.6, 0, 0, .16, .08, n=10)
            with s.at(sx * 1.68, 1.0, 0, PI / 2): gear(s, IRON, .25, 10, .06)
        s.solid(0, 0, 0, 2.8, .62, 1.6, nocam=True)
        with s.prop('milk', -.8, .63, .1, size=(.4, .5, .4)):
            s.lathe(glass('#e0f0ff'), [(.16, 0), (.2, .5), (.19, .5)], n=20); s.cyl(gloss('#f8f4ec', sss=.8), 0, .01, 0, .155, .36, .185, n=20, b=0)
        with s.prop('legs', .6, .63, .35, size=(.2, .05, .15)):
            for i in range(2):
                with s.at(i * .07 - .035, 0, 0, i * .5 - .2):
                    s.box(paint('#b87a3a'), 0, 0, 0, .04, .025, .1, b=.01); s.ball(paint('#b87a3a'), 0, .012, .05, .02, (1, .6, 1), n=8)
                    s.box(paint('#f8f4ec'), 0, .025, .03, .035, .004, .008, b=0)
    # cookie tray on a side table
    with s.at(-4, 0, 2.5, .5):
        table(s, 1.8, 1, .9, DARK, solid=True)
        for i in range(8): s.cyl(paint('#b87a3a'), -.6 + (i % 4) * .4, .9, (i // 4) * .4 - .2, .12, .03, n=10, b=0)
    # mirror alcove
    with onwall(s, F, 'n', 0):
        archway(s, BLOCK, 3.4, 3.2, .5, .8, .6); s.extrude(BLACK, arch_pts(3.4, 3.2, 10, .6), .1, z=.05, b=0)
        s.box(BLOCK, 0, 0, 1.2, 4.5, .6, 2.4, b=.05); s.solid(0, 0, 1.2, 4.5, .6, 2.4, surface='stone')
        for sx in (-1, 1):
            chain(s, (sx * 2.6, 6.5, .6), (sx * 2.6, 2.5, .6), .3)
            with s.at(sx * 5, 2.6, 0): torch(s, True)
            with s.at(sx * 3.6, 6, .15): crest(s, 1.4, 3.2, '#8a1420')
    with onwall(s, F, 'e', -5):
        archway(s, BLOCK, 3, 3, .4, .6, .4); door(s, 3, 4.6, DARK, arch=1, pointed=.4)
    with onwall(s, F, 'w', 3):
        for i in range(5): chain(s, (-2 + i, 4, .1), (-2 + i + jit(.3), 1.5 + rnd(0, 1), .3), .25)
        for i in range(3): s.torus(IRON, -1.5 + i * 1.5, 1.4, .3, .15, .03, n=10, k=4, rx=PI / 2)
    with onwall(s, F, 'e', 4):
        shelf(s, 3, 2.5, .5, 3, DARK, 'bottles')
    for x, z in ((-7.5, 7.5), (7.5, 7.5), (-7.8, -8.5)):
        with s.at(x, 0, z): barrel(s, .5, 1.3, DARK)
        with s.at(x * .85, 0, z): crate(s, .9)
    with s.at(5, 0, 6.5, 2.6): cage(s, 2, 2.6, 2); s.solid(0, 0, 0, 2, 2.6, 2, surface='metal')
    with s.at(0, 5.2, 3): chandelier(s, 1.3, 8, IRON, 2)
    s.light(0, 3.5, 1.5, '#ffd8a8', 14, 10); s.light(1.5, 3, -5, '#c8d8ff', 10, 10); s.light(-5, 3, 4, '#ff9a50', 8, 10, flicker=.6)
    s.export('assets/duloc/dungeon.glb')


def palace():
    s = Scene('palace', reach=2.5)
    W = M('plaster_white', '#e0d8d0')
    F = room(s, -8, -13, 8, 13, 8, W, MARBLE, W, holes={'w': [(z, 2.6, 1.2, 5, .5) for z in (-8, -2, 4)]})
    for z in (-8, -2, 4):
        with onwall(s, F, 'w', z):
            archway(s, WHITE, 2.6, 3.8, .25, .7, .5, y=1.2)
            for i in (-1, 0, 1): s.box(WHITE, i * .65, 1.2, -.25, .07, 4.6 if i == 0 else 4.2, .07, b=0)
            for y in (2.5, 3.8, 5): s.box(WHITE, 0, y, -.25, 2.6, .07, .07, b=0)
            with s.part('not_day__sky'): s.extrude(glow('#1c2c58', 1.5), arch_pts(2.6, 3.8, 10, .5), .05, y=1.2, z=-.6, b=0)
            with s.part('only_day__sky'): s.extrude(glow('#d8e8ff', 2.5), arch_pts(2.6, 3.8, 10, .5), .05, y=1.2, z=-.6, b=0)
            for sg in (-1, 1): drape(s, M('velvet', '#2a3a80'), 1.0, 6.8, sg * 1.8, .3, .25, 5, .08, tie=.3)
    with s.part('not_day__sky'): s.ball(glow('#e8f0ff', 3), -14, 6, -8, 1.6, n=16)
    s.box(paint('#101830'), -16, -5, 0, .5, 30, 60, b=0)
    for side in 'nse':
        for a in ((-5, 5) if side != 'e' else (-9, -3, 3, 9)):
            with onwall(s, F, side, a):
                column(s, WHITE, 0, 0, .3, .35, 8); 
                with s.at(2.6 if side == 'e' else 0, 6.5 if side == 'e' else 0, .2):
                    if side == 'e': crest(s, 1.8, 4.5)
    for side, a, L in (('n', 0, 16), ('s', 0, 16), ('e', 0, 26)):
        with onwall(s, F, side, a): s.box(DARK, 0, 0, .05, L, 1.2, .1); s.box(GOLD, 0, 1.2, .08, L, .06, .14, b=0); s.box(WHITE, 0, 7.5, .2, L, .5, .4)
    with s.at(0, 0, -10.5):
        s.box(MARBLE, 0, 0, 0, 5, .2, 4.6, b=.03)
        with s.at(0, .2, 0): bed(s, 2.6, 3.2, .7, DARK, M('velvet', '#8a1424'), 3.4, canopy=M('velvet', '#8a1424'))
        for sx in (-1, 1):
            drape(s, M('velvet', '#8a1424'), .7, 3.2, sx * 1.3, .3, 1.65, 4, .06, tie=.5)
            with s.at(sx * 2.1, .2, -1.3): s.box(DARK, 0, 0, 0, .7, .8, .6, b=.03); candelabra(s, .4)
        s.solid(0, 0, 0, 3, 1, 3.6, nocam=True)
    with s.at(0, 0, -3): rug(s, 5, 8, '#2a3a80', '#c8a050')
    # dining table
    with s.at(3.5, 0, 4, PI / 2):
        table(s, 9.5, 1.8, .95, DARK, solid=True); s.box(M('linen', '#f4f0e8'), 0, .95, 0, 9.6, .02, 1.9, b=0)
        for sg in (-1, 1): drape(s, M('linen', '#f4f0e8'), 9.6, .4, 0, .56, sg * .95, 20, .015, nv=1)
        for i in range(6):
            x = -4 + i * 1.6
            if abs(x) < 1: continue
            s.cyl(M('ceramic'), x, .97, .5, .22, .02, n=14, b=0); s.cyl(M('ceramic'), x, .97, -.5, .22, .02, n=14, b=0)
            if i % 2: 
                with s.at(x, .97, 0): candelabra(s, .5)
    for z, yaw in ((9.6, PI), (-1.6, 0)):
        with s.at(3.5, 0, z, yaw): chair(s, DARK, .5, .7, 1.3, M('velvet'))
    with s.part('only_day'):
        cake(s, 3.5, .97, 4)
        for i in range(3):
            with s.at(-5.5 + i * 1.2, 0, 7 + (i % 2)):
                s.rod(DARK, (0, 0, 0), (0, 1, 0), .03); s.cyl(DARK, 0, 0, 0, .25, .04, n=10)
                s.lathe(M('silk', ['#f4f0f0', '#e8c0d0', '#c0d0f0'][i]), [(.5, .1), (.3, .8), (.14, 1.2), (.18, 1.45), (.08, 1.6), (0, 1.62)], n=14, sharp=90)
    # standing mirror frame
    with s.at(-7.2, 0, 2, PI / 2):
        s.extrude(GOLD, arch_pts(1.8, 2.2, 12), .12, y=.2, b=.03); s.extrude(M('mirror_glass'), arch_pts(1.5, 2.1, 12), .05, y=.35, z=.06, b=0)
    with onwall(s, F, 'e', 0, 0):
        fireplace(s, 3.4, 8, MARBLE, 2, 1.6, 1, mantel=MARBLE); s.solid(0, 0, .5, 3.4, 4, 1.2, surface='stone')
    with onwall(s, F, 's', 0): door(s, 3, 4.5, DARK, arch=1, pointed=.5); archway(s, WHITE, 3, 2.6, .3, .4, .5)
    for z in (-6, 4):
        with s.at(0, 5.8, z): chandelier(s, 1.4, 10, GOLD, 2)
    for x, z in ((-3.5, -11.5), (3.5, -11.5), (6.5, 11.5)):
        with s.at(x, 0, z): candelabra(s, 1.8, 5, GOLD)
    for x, z in ((-6.8, -11.8), (6.8, -11.8)):
        with s.at(x, 0, z): armor(s, lying=False)
    s.light(0, 5, -6, '#ffd0a0', 30, 18); s.light(1, 5, 4, '#ffd0a0', 30, 18); s.light(-5, 4, -6, '#8098e0', 12, 12)
    s.export('assets/duloc/palace.glb')


def millin():
    s = Scene('millin', reach=2)
    R0, H = 6.0, 10
    disc(s, M('wood_plank', '#b0a090'), R0 + .3)
    drum(s, M('stone_wall', '#b8b0a8'), R0, H, r2=4.2, wob=.02)
    disc(s, DARK, 4.5, H, down=True); s.solid(0, 6, 0, 12, .5, 12, tag='ceiling')
    rad = lambda y: lerp(R0, 4.2, y / H)
    for i in range(8):
        a = i / 8 * TAU + .4
        timber(s, BEAM, (math.sin(a) * (R0 - .15), 0, math.cos(a) * (R0 - .15)), (math.sin(a) * 4.1, H, math.cos(a) * 4.1), .3)
    for y in (4.2, 7.5):
        r = rad(y) - .2
        for i in range(2):
            a = i * PI / 2 + .3; timber(s, BEAM, (math.sin(a) * r, y + (1.6 if y < 5 else 0), math.cos(a) * r), (-math.sin(a) * r, y + (1.6 if y < 5 else 0), -math.cos(a) * r), .35)
    # loft
    s.slab(PLANK, [(math.sin(a) * 5.3, math.cos(a) * 5.3) for a in [lerp(PI - 1.1, PI + 1.1, i / 10) for i in range(11)]], .2, y=4.0)
    railing(s, (-4.4, 4.2, -2.6), (2.5, 4.2, -2.6), BEAM)
    for i in range(12): s.box(WOOD, 4.3 - i * .08, .35 * i + .3, -1.6 - i * .09, .8, .06, .08, yaw=-.8, b=0)
    for sg in (-.4, .4): s.beam(WOOD, (4.35 + sg * .7, 0, -1.5 + sg * .7), (3.4 + sg * .7, 4.6, -2.6 + sg * .7), .08)
    for i in range(5):
        with s.at(-2.5 + i * 1.1, 4.2, -4.2 + abs(i - 2) * .4, i): sack(s, .4)
    # millstone and gears
    with s.at(2.6, 0, -3.4):
        s.cyl(BEAM, 0, 0, 0, 1.5, .8, n=16); s.cyl(M('rock'), 0, .8, 0, 1.3, .4, n=20, b=.05); s.cyl(M('rock'), 0, 1.25, 0, 1.25, .35, n=20, b=.05)
        s.cyl(BEAM, 0, 1.6, 0, .2, 8, n=8); s.post(0, 0, 0, 1.5, 1.6, 'stone', nocam=True)
        with s.part('spin_gear', (0, 3.2, 0), axis='y', speed=.3):
            with s.at(0, 3.2, 0, rx=PI / 2): gear(s, WOOD, 1.6, 16, .2, 6)
    with s.at(0, 7.6, -4.0, 0):
        with s.part('spin_gear2', (0, 0, 0), axis='z', speed=.2): gear(s, WOOD, 1.8, 18, .25, 6)
    with onring(s, 0, R0 - .2):
        s.extrude(BLACK, arch_pts(2, 2, 10), .05, z=-.1, b=0); door(s, 2, 3, WOOD, arch=1); archway(s, BLOCK, 2, 2, .3, .4)
    with onring(s, 2.4, rad(7.5) - .1, 7.5):
        s.extrude(glow('#8aa8f0', 3), arch_pts(1.2, 1.2, 8), .1, b=0)
    for i in range(14):
        a = pick([rnd(.6, 1.6), rnd(-2.6, -.6)]); r = rnd(4.6, 5.4)
        with s.at(math.sin(a) * r, 0 if i < 10 else .7, math.cos(a) * r, rnd(0, 3)):
            if i % 4 == 0 and i < 10: barrel(s)
            elif i % 4 == 1 and i < 10: crate(s, .8)
            else: sack(s, .4)
    for a in (1.1, -1.1, -2.1): s.post(math.sin(a) * 5.2, 0, math.cos(a) * 5.2, .9, 1.5, nocam=True)
    with s.at(-1.5, 3.6, .5):
        s.rod(IRON, (0, .5, 0), (0, 2.2, 0), .015, n=4); lantern(s, 1.3)
    s.light(-1.5, 3.6, .8, '#ffb060', 9, 12, flicker=.4); s.light(2, 5, -1, '#7090e0', 14, 14); s.light(0, 2.5, 3.5, '#8090c0', 5, 10)
    s.export('assets/duloc/millin.glb')


if __name__ == '__main__':
    run({'dungeon': dungeon, 'palace': palace, 'millin': millin})
