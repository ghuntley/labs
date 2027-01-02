"""The cathedral nave and the DuLoc prop pack."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *


def lancet(s, ST, w, h, y=0, tint='#f0dcc8', k=1.0):
    """A tall leaded window of pale glass with a coloured border and diamond quarries."""
    lead = paint('#3a3438', var=0)
    with s.at(0, y, 0):
        s.extrude(glow(tint, k), arch_pts(w, h, 10, 1), .05, z=.03, b=0)
        archway(s, ST, w, h, .3, .5, 1, z=.15, n=11)
        s.box(ST, 0, -.3, .2, w + .8, .3, .5, b=.04)
        cols = ['#e88a50', '#7a8ad8', '#e8c060']
        for sx in (-1, 1):
            for i in range(int(h / .8)):
                s.box(glow(cols[i % 3], k * .8), sx * (w / 2 - .2), i * .8 + .05, .07, .3, .7, .02, b=0)
        for i in range(1, int(h / 1.2) + 1): s.box(lead, 0, i * 1.2, .08, w, .06, .04, b=0)
        s.box(lead, 0, 0, .08, .07, h + w * .8, .04, b=0)
        for i in range(0, int(h / 1.2), 2):
            s.extrude(glow(cols[(i // 2) % 3], k), ngon(.32, 4), .03, y=i * 1.2 + .6, z=.09, b=0)
        s.torus(lead, 0, h + w * .25, .1, w * .22, .05, n=16, rx=PI / 2)


def church():
    s = Scene('church', reach=4)
    ST = M('stone_white', '#dfe2ea'); H = 20
    bays = [24 - i * 8 for i in range(7)]  # 24 .. -24
    holes = [(z, 3.2, 7, 14, 1) for z in bays[1:6]]
    F = room(s, -13, -30, 13, 32, H, ST, M('marble', '#c8c8cc'), None, holes={'e': holes, 'w': holes, 's': [(0, 6, 0, 6, 1)]}, d=1)
    # chequered border and carpet
    for i in range(30):
        for sx in (-1, 1): s.box(M('marble', '#706860'), sx * 2.6, 0, 30 - i * 1.5, .6, .01, .75, b=0)
    s.box(M('velvet', '#8a1424'), 0, 0, 8, 3.6, .03, 46, b=0)
    for sx in (-1, 1): s.box(GOLD, sx * 1.7, 0, 8, .1, .035, 46, b=0)
    # vault
    for i, z in enumerate(bays[:-1]):
        zc = z - 4
        s.grid(ST.k(.9), lambda u, v, zc=zc: ((u - .5) * 26, H + 6 * math.sin(PI * u) * (.8 + .2 * math.sin(PI * v)), zc - 4 + v * 8), 12, 4)
    for z in (28, -28): s.box(ST, 0, H, z + (2 if z > 0 else -1) * (1 if z > 0 else 0), 26, .5, 8 if z > 0 else 4, b=0)
    s.grid(ST.k(.9), lambda u, v: ((u - .5) * 26, H + 6 * math.sin(PI * u) * .8, -30 + v * 6), 12, 1)
    s.grid(ST.k(.9), lambda u, v: ((u - .5) * 26, H + 6 * math.sin(PI * u) * .8, 24 + v * 8), 12, 1)
    for z, f in ((-30, False), (32, True)): s.grid(ST, lambda u, v, z=z: ((u - .5) * 26, H + v * 6 * math.sin(PI * u), z), 12, 1, flip=f)
    for i in range(8):
        z = 28 - i * 8
        rib = [((u / 12 - .5) * 26, H + 4.8 * math.sin(PI * u / 12) - .2, z) for u in range(13)]
        s.tube(ST, rib, .35, 6)
        for sx in (-1, 1):
            column(s, ST, sx * 12.3, 0, z, .6, H, gothic=True)
            if -14 < z < 26:
                column(s, ST, sx * 10, 0, z, .55, 12, gothic=True); s.post(sx * 10, 0, z, .7, 12, 'stone')
                s.beam(ST, (sx * 10, 12, z), (sx * 12.5, 16, z), .6, .6)
                with s.at(sx * 9.3, 9, z, -sx * PI / 2): crest(s, 1.6, 5)
                with s.at(sx * 9.2, 0, z):
                    s.cyl(WHITE, 0, 0, 0, .3, 1.2, .2, n=8)
                    for k in range(7): blossom(s, (jit(.3), 1.35 + rnd(0, .3), jit(.3)), .18, pick(['#ffffff', '#f4b0c8']))
    for side in 'ew':
        for z, *_ in holes:
            with onwall(s, F, side, z):
                s.extrude(M('stained_glass', glow=2.2), arch_pts(3.2, 7, 10, 1), .05, y=7, z=-.6, b=0)
                archway(s, ST, 3.2, 7, .3, .6, 1, y=7, z=-.2, n=9)
                for x in (-.55, .55): s.box(ST, x, 7, -.5, .12, 8.6, .12, b=0)
                s.torus(ST, 0, 15, -.5, .7, .08, n=12, k=4, rx=PI / 2)
    # pews
    for i in range(8):
        for sx in (-1, 1):
            with s.at(sx * 5.55, 0, 20 - i * 3.4, PI): pew(s, 5.6)
    # chancel
    s.box(MARBLE, 0, 0, -23, 26, .6, 14, b=.03); s.solid(0, 0, -23, 26, .6, 14, surface='stone')
    for i in range(3): s.box(MARBLE, 0, 0, -15.8 + (2 - i) * .4 - .8 + .8, 12, .2 * (i + 1), .45, b=.02)
    s.ramp(0, 0, -14.6, 0, .6, -16, 26)
    s.box(M('velvet', '#8a1424'), 0, .6, -19, 3.6, .03, 6, b=0)
    with s.at(0, .6, -23):
        s.box(MARBLE, 0, 0, 0, 4, 1.2, 1.4, b=.05); s.box(M('linen', '#ffffff'), 0, 1.2, 0, 4.2, .04, 1.6, b=0); s.box(M('cloth', '#c8a040'), 0, .4, .72, 1, .8, .03, b=0)
        for sx in (-1.5, -.8, .8, 1.5):
            with s.at(sx, 1.24, 0): s.cyl(GOLD, 0, 0, 0, .08, .3, .04, n=8); 
            with s.at(sx, 1.54, 0): candle(s, .4, .05)
        s.solid(0, 0, 0, 4, 1.3, 1.4, surface='stone', nocam=True)
    for sx in (-1, 1):
        for z in (-18, -26):
            with s.at(sx * 9, .6, z): candelabra(s, 2.2, 5, GOLD)
        with s.at(sx * 8.6, 1.4, -29.95): lancet(s, ST, 3.6, 10)
        for side in ('e',) if sx > 0 else ('w',):
            for z in (-16, -24):
                with onwall(s, F, side, z, .05): lancet(s, ST, 4, 9, 1.6)
    # great window, which the dragon breaks
    with s.at(0, 2.4, -29.9):
        s.extrude(glow('#f0b890', 1.1), arch_pts(10, 9, 12, 1), .05, z=.02, b=0)
        s.extrude(glow('#c88a90', 0.8), [(-4.9, 0), (4.9, 0), (4.9, 2), (2, 2.8), (0, 2.2), (-2.5, 3), (-4.9, 2.1)], .03, z=.06, b=0)
        archway(s, ST, 10, 9, .7, .8, 1, z=.3, n=15)
        s.box(ST, 0, -.5, .3, 12, .5, .8, b=.05)
        with s.prop('glass', 0, 0, .15, size=(10, 17, .3), surface='stone', smashFx='glass_break', smashSound='glass_break'):
            s.extrude(M('stained_glass', glow=1.2), arch_pts(10, 9, 12, 1), .1, b=0)
            for x in (-3, -1, 1, 3): s.box(ST, x, 0, .1, .2, 13 if abs(x) < 2 else 11, .2, b=0)
            for y in (3, 6, 9): s.box(ST, 0, y, .1, 10, .15, .18, b=0)
            s.torus(ST, 0, 12.5, .1, 2, .15, n=20, rx=PI / 2)
    with onwall(s, F, 's', 0):
        archway(s, ST, 6, 6, .6, .8, 1, z=.3)
        # A short porch and the sunlit street beyond it.
        s.box(M('cobble', '#d8c8b0'), 0, -.3, -8, 40, .3, 16, b=0)
        s.box(M('velvet', '#8a1424'), 0, 0, -3, 3.6, .03, 8, b=0)
        s.box(glow('#e8c4a4', .8), 0, 0, -16, 60, 30, .2, b=0)
        for i in range(-7, 8):
            x, hh = i * 3.4 + 1.2, 4.2 + (i * 7 % 4) * .9
            s.box(glow('#c8a48c' if i % 2 else '#b89480', .7), x, 0, -15, 3.2, hh, .4, b=0)
            s.extrude(glow('#8a7890', .7), [(-1.9, 0), (1.9, 0), (0, 2.6)], .5, x=x, y=hh, z=-15, b=0)
            for k in (-1, 1):
                for y in (1.3, 2.9): s.box(glow('#8a6c70', .7), x + k * .75, y, -14.75, .55, .9, .1, b=0)
        s.box(glow('#a89484', .7), 0, 0, -14.4, 60, .7, .4, b=0)
        for sg in (-1, 1):
            with s.at(sg * 3.1, 0, .6, sg * 1.25):
                with s.at(-sg * 1.5, 0, 0): door(s, 3, 8, DARK, t=.2, hinge_left=sg < 0)
    for z in (16, 0, -12):
        with s.at(0, 11, z): chandelier(s, 2.2, 12, GOLD, 12)
        s.light(0, 10, z, '#f0e8f0', 80, 30)
    s.light(0, 6, -14, '#f4ece8', 30, 20)
    s.export('assets/duloc/church.glb')


def pack():
    P = Pack('duloc')
    with P.model('dl_sails', noao=1, spinZ=.5):
        P.cyl(BEAM, 0, 0, -.3, .5, .8, .3, n=10, rx=PI / 2)
        for i in range(4):
            with P.at(rz=i * PI / 2):
                P.box(BEAM, 0, 0, 0, .25, 10, .25, b=.03)
                for k in range(8): P.box(WOOD, .9, 2.5 + k, 0, 1.8, .08, .08, b=0)
                P.box(WOOD, 1.8, 2.5, 0, .08, 7, .08, b=0)
                P.grid(M('linen', '#e8dcc0'), lambda u, v: (.15 + u * 1.6, 2.6 + v * 6.8, .08 + .1 * math.sin(PI * u)), 3, 4, two=True)
    with P.model('dl_keg'):
        for sx in (-1, 1): P.box(BEAM, sx * .9, 0, 0, .3, .8, 2.4)
        with P.at(0, 1.9, -1.7, rx=PI / 2): barrel(P, 1.5, 3.4, PLANK, 20)
        P.cyl(BRASS, 0, 1.4, 1.6, .12, .5, n=8, rx=PI / 2)
    with P.model('dl_rollbarrel'):
        with P.at(-.6, .5, 0, rz=-PI / 2): barrel(P, .5, 1.2)
    with P.model('dl_crumb'): P.blob(paint('#b87a3a'), 0, .02, 0, .025, sub=1, rough=.4)
    with P.model('dl_gumdrop'): P.ball(gloss('#c030c0', sss=.8), 0, 0, 0, .04, half=True, n=10)
    with P.model('dl_doll'): puppet(P, '#c02020', 1.2)
    with P.model('dl_photo'):
        P.box(paint('#f8f8f0'), 0, 0, 0, .5, .6, .01, b=0); P.box(paint('#6a9a40'), 0, .15, .006, .4, .38, .005, b=0)
    with P.model('dl_tray'):
        P.box(M('steel'), 0, 0, 0, .7, .03, .5, b=.01)
        for sx in (-1, 1): P.box(M('steel'), sx * .35, 0, 0, .03, .1, .5, b=0); P.box(M('steel'), 0, 0, sx * .25, .7, .1, .03, b=0)
    with P.model('dl_spit'):
        P.rod(WOOD, (-1.4, 0, 0), (1.4, 0, 0), .03, n=5)
        for x in (-.6, 0, .6): P.ball(gloss('#8a4a24'), x, 0, 0, .13, (1.6, 1, 1), n=8)
    with P.model('dl_crown'):
        P.lathe(GOLD, [(.16, 0), (.18, .12), (.16, .12), (.15, 0)], n=16)
        for i in range(8):
            a = i / 8 * TAU; P.cyl(GOLD, math.sin(a) * .17, .1, math.cos(a) * .17, .03, .1, 0, n=5); P.ball(gloss('#c01030'), math.sin(a) * .175, .06, math.cos(a) * .175, .02, n=5)
    with P.model('dl_cloud', noao=1):
        for i in range(6): P.blob(paint('#fff4ec', var=0), jit(8), jit(1.5), jit(4), rnd(4, 7), (1.3, .7, 1), sub=2, rough=.15, cols=lambda q: .75 + .25 * clamp(q.y + .5))
    with P.model('dl_spire'):
        P.blob(M('cliff'), 0, 0, 0, 1, (5, 9, 5), sub=2, rough=.3, cuts=5)
    with P.model('dl_balloon'):
        P.ball(gloss('#d03040'), 0, 0, 0, 3, (1, 1.2, 1), n=14); P.box(M('wicker'), 0, -6, 0, 1.4, 1.2, 1.4)
        for sx in (-1, 1):
            for sz in (-1, 1): P.rod(ROPE, (sx * .6, -4.8, sz * .6), (sx * 1.5, -2.8, sz * 1.5), .05, n=3)
    with P.model('dl_glove'):
        # a red-gloved hand reaching along +Z
        R_ = M('velvet', '#b01824')
        P.ball(R_, 0, 0, 0, .06, (1, .5, 1.1), n=10)
        for i in range(4): P.rod(R_, (-.04 + i * .027, 0, .04), (-.05 + i * .033, -.03, .13), .013, .01, n=6)
        P.rod(R_, (.05, 0, 0), (.1, -.02, .06), .014, .01, n=6)
        P.rod(R_, (0, 0, -.05), (0, .12, -.7), .04, .06, n=8); P.torus(GOLD, 0, .02, -.12, .045, .01, n=10, k=4, rx=PI / 2)
    with P.model('dl_sunflower'): sunflower(P, .7, .6)
    with P.model('dl_tallflower'): sunflower(P, 1.9, 1.0)
    with P.model('dl_wood'):
        for x, y in ((-.12, .08), (.06, .08), (.22, .07), (-.03, .22), (.14, .21)): log(P, M('bark'), (x, y, -.4 + jit(.05)), (x, y, .4 + jit(.05)), .08, 7, M('wood_rough'))
    with P.model('dl_apple'):
        P.ball(gloss('#c01818'), 0, .08, 0, .08, (1, .9, 1), n=10); P.rod(WOOD, (0, .14, 0), (.01, .19, 0), .008, n=4)
    with P.model('dl_scroll'):
        P.box(M('parchment'), 0, 0, 0, .36, .5, .01, b=0)
        for y in (0, .5): P.cyl(M('parchment'), -.2, y, 0, .025, .4, n=8, rz=-PI / 2)
        for i in range(7): P.box(BLACK, 0, .12 + i * .045, .006, .26 - (i % 3) * .03, .012, .004, b=0)
        P.cyl(gloss('#b01818'), .1, .07, .005, .035, .015, n=10, rx=PI / 2, b=0)
    with P.model('dl_bolt'):
        P.rod(WOOD, (0, 0, -.3), (0, 0, .3), .015, n=5); P.rod(IRON, (0, 0, .3), (0, 0, .4), .03, 0, n=5)
        P.box(paint('#c02020'), 0, -.04, -.25, .005, .08, .1, b=0)
    with P.model('dl_ring'):
        P.torus(GOLD, 0, 0, 0, 5, .25, n=40, k=6, rx=PI / 2)
        for i in range(12):
            a = i / 12 * TAU; P.ball(glow('#ffd060', 3), math.cos(a) * 5, math.sin(a) * 5, 0, .45, n=6, rings=3)
    with P.model('dl_post'):
        P.cyl(WOOD, 0, 0, 0, .12, 1.8, n=8); P.cyl(M('cloth', '#c02020'), 0, 1.4, 0, .2, .4, n=8)
    P.save()


if __name__ == '__main__':
    run({'church': church, 'props': pack})
