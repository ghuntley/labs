"""Starlite Lanes: the bowling alley.
blender -b --python build_sets.py -- alley"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/lanes'))
from setkit import *
from shared import ANCHORS, LANE, to
from geo import *
SETS = {}
import kit
kit.CHAMFER |= {'lanes_oakbar', 'lanes_panel'}

P_, HW, LEN, GW = LANE['pitch'], LANE['width'] / 2, LANE['length'], LANE['gutter']
DECK, KICK, KFROM = LEN + .868, HW + GW, LEN - .45
FIRST, LAST = -6, 7                      # two more lanes than the contract asks, so that every lane has a partner
PAIRS = [(i + .5) * P_ for i in range(FIRST, LAST, 2)]
X0, X1, Z0, Z1, H = FIRST * P_ - 1.5, LAST * P_ + 1.5, -23.2, 18.0, 4.3
MASKZ, MASKY, MASKH = -17.7, .78, 1.5
ORANGE, CREAM, TEAL, GOLD = '#d2541e', '#e6d8b8', '#1f6f78', '#d9a53a'
BALLC = ['#1c2c5a', '#6a1420', '#1f5a3a', '#151518', '#c8641e', '#4a2a7a', '#2a7a8a', '#8a1c4a', '#b89a2a', '#3a8a3a', '#7a4a2a', '#202a40']
NUM = lambda i: i + 20                   # lane 0 is lane 20


def both(s, x, y, z, p, r, c='#ffc890', live=False, warm=.8):
    """House light in both baked channels, so that every interior look reads."""
    s.light(x, y, z, c, p, r, 'fill', 0)
    s.light(x, y, z, c, p if live else p * warm, r, 'lamp' if live else 'fill', 1, bake=p * warm)


def shell(s):
    s.sub = 1.5
    # floor behind the approach
    s.m('lanes_tile'); s.quad((X0, 0, 10.0), (X1, 0, 10.0), (X1, 0, 4.6), (X0, 0, 4.6), sub=1.0)
    s.m('lanes_carpet'); s.quad((X0, 0, Z1), (X1, 0, Z1), (X1, 0, 10.0), (X0, 0, 10.0), sub=1.2)
    s.m('gold', '#b08a40'); s.box(X0, 0, 9.97, X1, .008, 10.03, skip='d', sub=0)
    s.m('chrome', '#aaaaaa'); s.box(X0, 0, 4.58, X1, .006, 4.63, skip='d', sub=0)
    # side strips beside the outer lanes
    s.m('matte', '#3a2a22')
    for a, b in ((X0, FIRST * P_ - P_ / 2), (LAST * P_ + P_ / 2, X1)): s.quad((a, 0, 0), (b, 0, 0), (b, 0, MASKZ), (a, 0, MASKZ))
    # ceiling
    s.m('lanes_ceil', '#8a7a6a'); s.quad((X0, H, MASKZ), (X1, H, MASKZ), (X1, H, Z1), (X0, H, Z1), sub=2)
    # walls: panelling below, warm plaster above
    def wallrun(x, z, ry, L, lo=1.15):
        with s.at(x, 0, z, ry=ry):
            s.m('lanes_panel'); s.quad((0, 0, .02), (L, 0, .02), (L, lo, .02), (0, lo, .02))
            s.m('plaster', '#b89878'); s.quad((0, lo, 0), (L, lo, 0), (L, H, 0), (0, H, 0))
            with fine(s, 3):
                s.m('paint', ORANGE); s.box(0, lo, 0, L, lo + .22, .012, skip='b', bev=-1)
                s.m('paint', '#e0a030'); s.box(0, lo + .22, 0, L, lo + .32, .012, skip='b', bev=-1)
                s.m('paint', TEAL); s.box(0, lo + .32, 0, L, lo + .38, .012, skip='b', bev=-1)
                s.m('lanes_oakbar'); s.box(0, lo - .03, 0, L, lo + .02, .05, skip='b')
                s.m('rubber', '#1e1a18'); s.box(0, 0, 0, L, .1, .035, skip='bd', bev=-1)
    wallrun(X0, Z1, E, Z1 - MASKZ); wallrun(X1, MASKZ, W_, Z1 - MASKZ); wallrun(X1, Z1, N, X1 - X0)
    s.solid(X0 - .3, Z0, X0, Z1, H); s.solid(X1, Z0, X1 + .3, Z1, H); s.solid(X0, Z1, X1, Z1 + .3, H); s.solid(X0, Z0 - .3, X1, Z0, H)
    # soffit over the approach, hiding the lane lights
    s.m('plaster', '#8a6a58'); s.box(X0, 3.55, -1.6, X1, H, -.4, skip='tlr')
    with fine(s, 3):
        s.m('paint', TEAL); s.box(X0, 3.55, -.4, X1, 3.7, -.38, skip='b', bev=-1)
        s.m('gold', GOLD); s.box(X0, 3.7, -.4, X1, 3.74, -.37, skip='b', bev=-1)
        s.m('neon', col('#ff7a40') * .5); s.box(X0, 3.53, -.46, X1, 3.55, -.43, skip='t')
    # lowered soffit over the concourse
    s.m('plaster', '#6a5448'); s.box(X0, 3.5, 12.2, X1, H, Z1, skip='tflr')
    with fine(s, 3):
        s.m('lanes_panel'); s.box(X0, 3.5, 12.17, X1, 3.9, 12.2, skip='f')
        s.m('neon', col('#ffb060') * .35); s.box(X0, 3.9, 12.1, X1, 3.93, 12.14)


def lights(s):
    with fine(s):
        # baffles across the lanes hide the tubes from the bowlers and throw them onto the wood
        for z in np.arange(-3.0, -17, -2.3):
            s.m('paint', '#7a6252'); s.box(X0, 3.75, z, X1, H, z + .06, skip='tlr', bev=-1)
            s.m('paint', '#8a7a6a'); s.face([(X0, 3.75, z), (X1, 3.75, z), (X1, H, z - .5), (X0, H, z - .5)], (0, -1, -1))
            s.m('gold', '#a07a30'); s.box(X0, 3.74, z - .005, X1, 3.77, z + .065, skip='t', bev=-1)
            for cx in PAIRS:
                s.m('glow', col('#fff0d8') * 1.1); s.box(cx - 1.5, 3.95, z - .32, cx + 1.5, 4.0, z - .26)
                s.m('glow', col('#fff0d8') * .5); s.box(cx - 1.5, 3.86, z - .2, cx + 1.5, 3.9, z - .16)
                both(s, cx, 3.2, z - .6, .5, 7, '#ffe8c8', warm=.7)
        # over the approach and settees
        for z in (1.2, 3.8, 6.6, 9.4):
            for k, cx in enumerate(PAIRS):
                for o in (-.85, .85):
                    s.m('paint', '#8a8078'); s.box(cx + o - .32, H - .03, z - .62, cx + o + .32, H, z + .62, skip='t', bev=-1)
                    s.m('glow', col('#ffe6c0') * .5); s.quad((cx + o - .28, H - .035, z - .58), (cx + o + .28, H - .035, z - .58), (cx + o + .28, H - .035, z + .58), (cx + o - .28, H - .035, z + .58))
                both(s, cx, 3.4, z, .6, 7, '#ffd8a8', live=(z == 6.6 and k in (1, 3, 4, 5)) or (z == 1.2 and k in (3, 4)), warm=.9)
        # ceiling fans and vents
        for cx in PAIRS[1::2]:
            for z in (1.5, 8.0):
                s.m('metal', '#8a7040'); s.rod((cx, H, z), (cx, H - .45, z), .015, 6); s.lathe([(0, H - .6), (.1, H - .58), (.13, H - .5), (.05, H - .44)], 10, cx, 0, z)
                s.m('lanes_oakbar', '#6a4028')
                for b in range(4):
                    with s.at(cx, H - .52, z, ry=b * PI / 2 + cx, rx=.12): s.box(.1, -.006, -.07, .7, .006, .07, bev=-1)
        for cx in PAIRS[::2]:
            s.m('paint', '#cfc8b8'); s.box(cx - .3, H - .04, 5.0, cx + .3, H, 5.6, skip='t', bev=-1)
            s.m('matte', '#2a2826')
            for i in range(6): s.box(cx - .25, H - .045, 5.06 + i * .085, cx + .25, H - .04, 5.1 + i * .085, skip='t', bev=-1)
        # downlights in the concourse soffit
        for x in np.arange(X0 + 1.5, X1 - 1, 2.6):
            for z in (13.2, 15.6):
                s.m('glow', col('#ffc888') * .8); s.cyl(x, 3.49, z, .09, .01, 10)
                s.m('chrome'); torus(s, x, 3.495, z, .1, .012, 12, 4)
            both(s, x, 3.1, 14.2, .55, 6.5, '#ffc080', live=abs(x - 2.5) < 1.4 or abs(x - 8) < 1.3, warm=1.1)


def lanes(s):
    s.sub = 2.0
    a, b = FIRST * P_ - P_ / 2, LAST * P_ + P_ / 2
    # approach, a hair below the reflective skin the bowling view lays over it
    s.m('lanes_maple', '#b08858'); s.quad((X0, -.006, 4.6), (X1, -.006, 4.6), (X1, -.006, 0), (X0, -.006, 0))
    for i in range(FIRST, LAST + 1):
        x = i * P_
        s.m('lanes_maple'); s.quad((x - HW, -.006, 0), (x + HW, -.006, 0), (x + HW, -.006, -DECK), (x - HW, -.006, -DECK), [(0, 0), (1, 0), (1, DECK / 1.054), (0, DECK / 1.054)])
        for g in (-1, 1):
            e = x + g * HW
            # round gutter
            prof = [(e + g * GW * t, -.05 * math.sin(PI * t) ** .7 - .004) for t in np.linspace(0, 1, 7)]
            s.m('gloss', '#2e2624')
            G = [[(px, py, z) for px, py in prof] for z in np.linspace(0, -KFROM, 10)]
            s.sheet(G, (0, 1, 0))
            # flat channel beside the deck
            s.m('matte', '#1c1a1a'); c0, c1 = sorted((e, e + g * GW))
            s.quad((c0, -.09, -KFROM), (c1, -.09, -KFROM), (c1, -.09, -DECK), (c0, -.09, -DECK), sub=0)
            s.face([(e, -.09, -KFROM), (e, -.09, -DECK), (e, 0, -DECK), (e, 0, -KFROM)], (g, 0, 0))
            s.face([(c0, -.09, -KFROM), (c1, -.09, -KFROM), (c1, 0, -KFROM), (c0, 0, -KFROM)], (0, 0, -1))
        with fine(s):
            s.m('matte', '#1c1a1a'); s.face([(x - KICK, -.32, -DECK), (x + KICK, -.32, -DECK), (x + KICK, 0, -DECK), (x - KICK, 0, -DECK)], (0, 0, -1))
            s.m('rubber', '#141414'); s.quad((x - KICK, -.32, -DECK), (x + KICK, -.32, -DECK), (x + KICK, -.32, -20.3), (x - KICK, -.32, -20.3))
            # pit curtain
            s.m('matte', '#0e0d0d'); s.box(x - KICK, -.1, -20.12, x + KICK, .5 if i == 0 else .75, -20.08, bev=-1)
            if i == 0: s.box(x - KICK, 1.0, -20.12, x + KICK, 1.25, -20.08, bev=-1)
            # light over the deck
            s.m('glow', col('#fff2e0') * .9); s.box(x - .5, MASKY + .12, MASKZ - .2, x + .5, MASKY + .15, MASKZ - .14)
            s.m('matte', '#181616'); s.box(x - P_ / 2, MASKY, MASKZ - .32, x + P_ / 2, 1.25, MASKZ - .3, bev=-1)
            s.m('matte', '#181616'); s.quad((x - P_ / 2, 1.25, MASKZ), (x + P_ / 2, 1.25, MASKZ), (x + P_ / 2, 1.25, -20.2), (x - P_ / 2, 1.25, -20.2))
        if i % 2 == 0:
            s.light(x + .85, .6, -18.3, '#fff0e0', .9, 3.2, 'fill', 0); s.light(x + .85, .6, -18.3, '#fff0e0', .8, 3.2, 'fill', 1)
    # capping between lanes and kickbacks
    for i in range(FIRST, LAST + 2):
        x = (i - .5) * P_; w = P_ / 2 - KICK
        s.m('gloss', '#5a2c1c')
        prof = [(-w, -.004), (-w, .012), (-w * .6, .03), (w * .6, .03), (w, .012), (w, -.004)]
        G = [[(x + px, py, z) for px, py in prof] for z in np.linspace(0, -KFROM, 8)]
        s.sheet(G, (0, 1, 0))
        with fine(s):
            s.face([(x + px, py, 0) for px, py in prof], (0, 0, 1))
            s.m('paint', '#2a2422'); s.box(x - w, -.32, -20.3, x + w, .62, -KFROM, skip='d')
            s.m('gloss', '#7a3a22'); s.box(x - w - .004, .6, -20.3, x + w + .004, .64, -KFROM + .01)
            s.m('metal', '#555555'); s.box(x - .02, .64, MASKZ - .1, x + .02, MASKY, MASKZ - .04, bev=-1)
            # foul detector
            if i % 2 == 0:
                s.m('plastic', '#2a2a2a'); s.rbox(x - .05, .02, -.12, x + .05, .16, .0, .015)
                s.m('dimglow', '#ff2010'); s.box(x - .052, .1, -.08, x + .052, .12, -.05, bev=-1)


def masking(s):
    with fine(s):
        for k, cx in enumerate(PAIRS):
            s.m('lanes_mask'); s.card(cx, MASKY, MASKZ, 3.4, MASKH)
            for o in (-1, 1):
                i = FIRST + 2 * k + (o > 0)
                pic(s, 'signs', f'n{NUM(i)}', cx + o * (430 / 1360) * 3.4, MASKY + MASKH * (1 - 84 / 600), MASKZ + .006, .33, .155)
            for o in (-1.25, -.45, .45, 1.25):
                s.m('dimglow', '#40ff80' if abs(o) < 1 else '#ffb030'); s.ball(cx + o, MASKY + .09, MASKZ + .01, .018, 6)
        a, b = PAIRS[0] - 1.7, PAIRS[-1] + 1.7
        s.m('paint', '#3a2420'); s.box(X0, MASKY - .05, MASKZ - .3, X1, MASKY, MASKZ + .03)
        s.m('gold', GOLD); s.box(X0, MASKY + MASKH, MASKZ - .3, X1, MASKY + MASKH + .05, MASKZ + .04)
        for p, q in ((X0, a), (b, X1)): s.m('paint', '#b8452e'); s.box(p, 0, MASKZ - .1, q, MASKY + MASKH, MASKZ)
        for k in range(len(PAIRS) + 1):
            s.m('gold', GOLD); x = a + k * 3.4; s.box(x - .015, MASKY, MASKZ - .02, x + .015, MASKY + MASKH, MASKZ + .015, bev=-1)
    s.m('plaster', '#a88868'); s.quad((X0, MASKY + MASKH, MASKZ - .1), (X1, MASKY + MASKH, MASKZ - .1), (X1, H, MASKZ - .1), (X0, H, MASKZ - .1), sub=2)
    with fine(s):
        order = ['b3', 'b5', 'b1', 'b2', 'b4', 'b6', 'b3']
        for k, cx in enumerate(PAIRS):
            if k == 3: continue
            pic(s, 'banners', order[k], cx, 3.05, MASKZ - .07, 3.1, .465)
            s.m('metal', '#333333'); s.box(cx - 1.57, 2.8, MASKZ - .1, cx + 1.57, 3.3, MASKZ - .075, skip='bf', bev=-1)
        s.m('paint', '#120e0c'); s.box(PAIRS[3] - 1.9, 2.6, MASKZ - .1, PAIRS[3] + 1.9, 3.5, MASKZ - .06)
        pic(s, 'neon', 'house', PAIRS[3], 3.05, MASKZ - .05, 3.7, .83)
        s.effect('glow', PAIRS[3], 3.05, MASKZ + .3, s=4, i=.25, c='#ff8a30')
        for k in range(len(PAIRS) + 1):
            with s.at(PAIRS[0] - 1.7 + k * 3.4, 3.85, MASKZ - .1): starburst(s, .26, ['#ff4a8a', '#40c0ff', '#ffc040'][k % 3], '#ffffff', 8, depth=.04, k=.6)


def machinery(s):
    """The pinsetters behind the masking units."""
    s.sub = 2
    s.m('matte', '#4a4640'); s.quad((X0, -.32, -20.3), (X1, -.32, -20.3), (X1, -.32, Z0), (X0, -.32, Z0))
    s.m('lanes_block', '#5a5650'); s.quad((X0, -.32, Z0), (X1, -.32, Z0), (X1, H, Z0), (X0, H, Z0))
    s.quad((X0, -.32, MASKZ), (X0, -.32, Z0), (X0, H, Z0), (X0, H, MASKZ)); s.quad((X1, -.32, Z0), (X1, -.32, MASKZ), (X1, H, MASKZ), (X1, H, Z0))
    s.m('matte', '#1a1816'); s.quad((X0, H, Z0), (X1, H, Z0), (X1, H, MASKZ), (X0, H, MASKZ))
    s.quad((X1, MASKY, MASKZ - .12), (X0, MASKY, MASKZ - .12), (X0, H, MASKZ - .12), (X1, H, MASKZ - .12))
    s.floor(X0, -21.6, X1, -20.3, .3)
    with fine(s):
        s.m('lanes_panel', '#5a4a3a'); s.box(X0, .25, -21.6, X1, .3, -20.3)
        for i in range(FIRST, LAST + 1):
            x = i * P_; rich = -1 <= i <= 2
            s.m('metal', '#2e3436')
            for g in (-1, 1):
                for z in (-18.0, -19.2, -20.25): s.box(x + g * .8 - .025, -.3, z - .025, x + g * .8 + .025, 2.1, z + .025, bev=-1)
                for y in (1.3, 2.08): s.box(x + g * .8 - .025, y, -20.25, x + g * .8 + .025, y + .05, -18.0, bev=-1)
            for z in (-18.0, -20.25): s.box(x - .8, 2.08, z - .025, x + .8, 2.13, z + .025, bev=-1)
            # pin elevator wheel
            with s.at(x, .95, -20.22, rx=PI / 2):
                s.m('metal', '#6a6e70'); torus(s, 0, 0, 0, .68, .035, 28 if rich else 14, 6 if rich else 4)
                if rich:
                    torus(s, 0, .1, 0, .68, .02, 28, 4)
                    for q in range(10):
                        a = q * TAU / 10; s.m('metal', '#555a5c'); s.beam((.66 * math.cos(a), .05, .66 * math.sin(a)), (.52 * math.cos(a), .05, .52 * math.sin(a)), .08, .1)
            # motor and belts
            s.m('enamel', '#3a5a6a'); s.rod((x + .3, 1.75, -19.9), (x + .7, 1.75, -19.9), .13, 12 if rich else 6)
            s.m('metal', '#777777')
            with s.at(x + .25, 1.75, -19.9, rz=PI / 2): s.cyl(0, 0, 0, .16, .03, 14 if rich else 8)
            s.m('rubber', '#151515'); s.beam((x + .24, 1.9, -19.9), (x + .24, 1.5, -18.6), .02, .02); s.beam((x + .24, 1.6, -19.9), (x + .24, 1.4, -18.6), .02, .02)
            # distributor and turret
            s.m('metal', '#4a5052'); s.beam((x, 1.62, -20.2), (x - .2, 1.55, -18.7), .16, .06)
            s.m('rubber', '#202020'); s.beam((x, 1.66, -20.2), (x - .2, 1.59, -18.7), .12, .02)
            with s.at(x - .1, 1.42, -18.65):
                s.m('metal', '#70767a'); torus(s, 0, 0, 0, .4, .025, 20 if rich else 10, 4); s.cyl(0, -.1, 0, .08, .3, 8)
            if rich:
                for q in range(7):
                    a = q * TAU / 7 + i
                    with s.at(x - .1 + .3 * math.cos(a), 1.36, -18.65 + .3 * math.sin(a), ry=-a, rz=.5):
                        s.m('gloss', '#e8e4da'); s.lathe([(.026, 0), (.06, .11), (.045, .19), (.023, .25), (.032, .34), (0, .38)], 8)
                for q in range(3):
                    with s.at(x - .05 - q * .05, 1.72 - q * .02, -19.9 + q * .42, rx=PI / 2):
                        s.m('gloss', '#e8e4da'); s.lathe([(.026, 0), (.06, .11), (.045, .19), (.023, .25), (.032, .34), (0, .38)], 8)
                s.m('metal', '#8a8c8e')
                for g in (-1, 1):
                    s.tube(spline([(x + g * .7, 1.3, -18.1), (x + g * .5, 1.15, -18.6), (x + g * .55, 1.2, -19.4), (x + g * .7, 1.35, -20.1)], 4), .018, 6)
                    s.rod((x + g * .75, 2.0, -18.2), (x + g * .75, 1.35, -19.1), .015, 5); s.rod((x + g * .75, 1.35, -19.1), (x + g * .75, 2.0, -20.0), .015, 5)
                    s.rod((x + g * .3, 1.26, -18.7), (x + g * .3, 2.1, -18.7), .02, 6)
                s.m('rubber', '#101010'); s.tube(spline([(x - .8, 2.15, -19), (x - .4, 1.9, -19.3), (x + .1, 1.85, -19.6), (x + .4, 1.85, -19.9)], 4), .012, 5)
                s.tube(spline([(x + .8, 2.15, -18.5), (x + .5, 1.8, -18.9), (x + .2, 1.7, -19.2)], 4), .01, 5)
                # control box
                s.m('enamel', '#8a8a80'); s.box(x - .75, 1.5, -20.3, x - .4, 1.95, -20.15)
                s.m('dimglow', '#ff3020'); s.ball(x - .65, 1.85, -20.31, .015, 6); s.m('dimglow', '#30ff60'); s.ball(x - .55, 1.85, -20.31, .015, 6)
                # gears
                with s.at(x - .6, 1.6, -19.3, rz=PI / 2):
                    s.m('metal', '#6a6050'); s.extrude([(p[0], p[1]) for p in starpts(.17, .2, 16)], 0, .03)
        # service bulbs
        for x in (-6, 0, 1.7, 6):
            s.m('glow', col('#ffc080') * .8); s.ball(x + .4, 2.9, -21.2, .05, 8); s.m('rubber', '#111111'); s.rod((x + .4, 2.9, -21.2), (x + .4, H, -21.2), .006, 4)
            s.light(x + .4, 2.7, -21.2, '#ffc080', .8, 6, 'lamp' if x == 0 else 'fill', 1, bake=.45); s.light(x + .4, 2.7, -21.2, power=.45, rng=6, kind='fill', ch=0)


def ball(s, x, y, z, c=None, seg=10):
    s.m('gloss', c or s.rng.choice(BALLC)); s.ball(x, y, z, .108, seg)


def ballreturn(s, cx, k, stock=True):
    """Hood at z 1.5..2.3, rails running back to z 3.7."""
    with s.at(cx, 0, 0), fine(s):
        # base
        s.m('enamel', CREAM); slabx(s, rrect(.36, 1.9, .16, 4, 0, 2.75), 0, .36, .04, 2)
        s.m('chrome'); slabx(s, rrect(.4, 1.94, .18, 4, 0, 2.75), 0, .05, .01, 1)
        # hood: a rounded cowl sloping up toward the bowlers
        rings = []
        for z, w, h in ((1.35, .30, .30), (1.45, .40, .46), (1.7, .46, .62), (2.0, .48, .72), (2.2, .48, .74), (2.26, .46, .72)):
            prof = [(-w / 2, 0)] + [(-w / 2 + w * t, h - .16 * (1 - math.sin(PI * t) ** .5)) for t in np.linspace(0, 1, 9)] + [(w / 2, 0)]
            rings.append([(px, py, z) for px, py in prof])
        s.m('gloss', ORANGE); loft(s, rings, closed=False, caps=(False, False), flip=True)
        cap(s, np.array(rings[0]), (0, 0, -1))
        s.m('enamel', CREAM); cap(s, np.array(rings[-1]), (0, 0, 1))
        with s.at(0, .4, 2.262): s.m('matte', '#0c0c0c'); cap(s, np.array([(px, py, 0) for px, py in roundarch(.27, .27, 8)]), (0, 0, 1))
        s.m('chrome'); s.tube([(px, .4 + py, 2.27) for px, py in roundarch(.28, .28, 8)[2:]] , .012, 5)
        # hand dryer
        s.m('metal', '#9a9a9a'); s.box(-.08, .735, 2.02, .08, .75, 2.16, bev=-1)
        s.m('matte', '#222222')
        for q in range(5): s.box(-.06 + q * .028, .75, 2.04, -.048 + q * .028, .753, 2.14, bev=-1)
        # rails
        s.m('chrome')
        s.tube([(-.07, .43, 2.2), (-.07, .42, 3.0), (-.07, .42, 3.6)] + [(.07 * -math.cos(a), .42 + .06 * math.sin(a), 3.6 + .1 * math.sin(a)) for a in np.linspace(.3, PI - .3, 6)] + [(.07, .42, 3.6), (.07, .42, 3.0), (.07, .43, 2.2)], .014, 6)
        for z in (2.6, 3.4):
            for g in (-1, 1): s.rod((g * .07, .35, z), (g * .07, .42, z), .012, 5)
        s.m('lanes_signs'); disc(s, 0, .2, 3.705, .1, RECTS['signs']['emblem'], 14)
        if stock:
            for q in range(s.rng.randint(1, 3)): ball(s, 0, .5, 3.52 - q * .225)
        s.solid(-.2, 1.4, .2, 3.7, .7)


def chair(s, c=ORANGE):
    """Moulded shell chair on chrome legs, facing +Z."""
    s.m('gloss', c)
    # one swept shell from the front lip up the back
    path = spline([(0, .41, .24), (0, .43, .18), (0, .42, 0), (0, .43, -.16), (0, .52, -.23), (0, .7, -.27), (0, .84, -.31)], 3)
    prof = [(u * .23, .05 * u * u) for u in np.linspace(-1, 1, 7)]
    prof2 = prof + [(px, py - .018) for px, py in prof[::-1]]
    sweep(s, path, prof2, up=(0, 1, .3), scale=[.85 + .15 * math.sin(PI * min(1, i / (len(path) - 1)) ) for i in range(len(path))])
    s.m('chrome')
    for gx in (-1, 1):
        for gz in (-1, 1): s.rod((gx * .14, .41, gz * .12), (gx * .2, 0, gz * .2), .011, 5, caps=False)


def console(s, num, head=None):
    """Scoring table with its projector head, centred on the origin; the lanes lie toward -Z."""
    s.m('chrome'); s.lathe([(.3, 0), (.3, .02), (.12, .08), (.07, .2), (.07, .5)], 14)
    s.m('enamel', CREAM); slabx(s, rrect(.42, .4, .08), .42, .72, .03, 2, True)
    s.m('lanes_signs')
    with s.at(0, .57, -.202, ry=PI): disc(s, 0, 0, 0, .1, RECTS['signs']['emblem'], 14)
    s.m('enamel', '#d8ccb0'); slabx(s, rrect(1.0, .62, .1), .72, .76, .012, 1, True)
    s.m('chrome'); slabx(s, rrect(1.01, .63, .105), .725, .745, 0, 1, False, False)
    for g in (-1, 1):
        s.m('dimglow', col('#fff4d0') * .5); s.box(g * .27 - .19, .76, -.1, g * .27 + .19, .764, .16, skip='d', bev=-1)
        flat(s, 'signs', 'sheet', g * .27, .766, .03, .36, .21)
    flat(s, 'signs', 'keys', 0, .764, .16, .14, .09)
    # post and projector head
    if head:
        with s.part(head): projector(s, num)
    else: projector(s, num)


def projector(s, num):
    s.m('chrome'); s.rod((0, .76, -.2), (0, 1.12, -.2), .025, 8)
    s.m('enamel', CREAM); s.rbox(-.26, 1.1, -.36, .26, 1.3, -.08, .04, 2)
    s.m('chrome'); s.box(-.265, 1.19, -.365, .265, 1.205, -.075, bev=-1)
    with s.at(0, 1.2, -.362, ry=PI): pic(s, 'signs', f'n{num}', 0, 0, 0, .2, .1)
    s.m('window', '#202020')
    for g in (-1, 1): s.box(g * .13 - .07, 1.14, -.08, g * .13 + .07, 1.26, -.075, bev=-1)
    s.m('dimglow', col('#fff0c0') * .8)
    for g in (-1, 1): s.box(g * .13 - .06, 1.097, -.3, g * .13 + .06, 1.1, -.14, bev=-1)


# Seats around a scoring table, relative to the pair's centre line: (x, z, look x, look z).
# The bench is a wide, shallow horseshoe: an arc behind the table running forward into two straight wings.
TZ = 6.7
BC, BR, WING = 7.5, 1.32, 1.1


def bench_path(u, off=0.):
    """Point and inward normal at u in -1..1 along the bench."""
    L = BR * PI / 2; tot = L + WING; d = u * tot; sg = 1 if d >= 0 else -1; d = abs(d); r = BR + off
    if d <= L: a = d / BR; return (sg * r * math.sin(a), BC + r * math.cos(a)), (-sg * math.sin(a), -math.cos(a))
    return (sg * r, BC - (d - L)), (-sg, 0.)


def bench_at(u, lean=.35):
    (x, z), (nx, nz) = bench_path(u); return (x, z, x + nx * (1 - lean), z + nz * (1 - lean) - lean)


SEATS = {'score': (-.55, TZ + .6, -.2, TZ - .6), 'r': (.55, TZ + .6, .2, TZ - .6), 'l': bench_at(-.84), 'b': bench_at(0), 'rr': bench_at(.84)}


def settee(s, cx, k):
    with s.at(cx, 0, 0), fine(s):
        own = k == 3  # our table's chairs and projector can be cleared away for a scene
        with s.at(0, 0, TZ): console(s, NUM(FIRST + 2 * k), 'projector' if own else None)
        s.post(0, TZ, .42, .8)
        for key in ('score', 'r'):
            x, z, tx, tz = SEATS[key]
            with s.at(x, 0, z, ry=face_to(x, z, tx, tz)):
                if own:
                    with s.part('chairs'): chair(s)
                else: chair(s)
        # horseshoe bench in alternating orange and cream shells
        n = 9
        P = lambda u, off=0.: (lambda q: (q[0], 0, q[1]))(bench_path(u, off)[0])
        prof = [(-.2, .37), (-.245, .385), (-.26, .42), (-.245, .448), (-.2, .458), (0, .447), (.12, .447), (.17, .465), (.2, .51), (.225, .64), (.25, .78), (.27, .825), (.295, .84), (.318, .825), (.318, .78), (.29, .52), (.265, .42), (.22, .375), (.15, .365)]
        for q in range(n):
            u0 = -1 + 2 * q / n; u1 = u0 + 2 / n
            s.m('gloss', ORANGE if q % 2 == 0 else CREAM)
            sweep(s, [P(u, .02) for u in np.linspace(u0 + .004, u1 - .004, 5)], prof)
        path = [P(u, .05) for u in np.linspace(-.97, .97, 25)]
        s.m('enamel', '#cfc2a4'); sweep(s, path, [(-.12, .04), (.14, .04), (.16, .37), (-.14, .37)])
        s.m('chrome'); sweep(s, path, [(-.13, 0), (.15, 0), (.15, .05), (-.13, .05)])
        for u in np.linspace(-.92, .92, 11):
            (x, z), (nx, nz) = bench_path(u, .2)
            with s.at(x, 0, z, ry=math.atan2(nx, nz)): s.solid(-.3, -.12, .3, .05, .8)
        if k not in (3, 4):
            # odds and ends left by other bowlers
            if s.rng.random() < .8:
                a = s.rng.choice((-.45, .45)); x, z, tx, tz = bench_at(a)
                with s.at(x, .44, z, ry=face_to(x, z, tx, tz) + s.rng.uniform(-.4, .4)):
                    s.m('vinyl', s.rng.choice(['#6a1c1c', '#1c3a6a', '#2a2a2a', '#7a5a2a'])); s.rbox(-.2, 0, -.13, .2, .26, .13, .08, 2)
                    s.m('vinyl', CREAM); s.box(-.205, .1, -.135, .205, .15, .135, bev=-1)
            s.m('gloss', '#c8a040'); s.cyl(.4, .76, TZ + .24, .035, .14, 8, .04)
            s.m('gloss', '#5a2a10'); s.lathe([(.03, 0), (.03, .14), (.012, .19), (.012, .23), (0, .23)], 8, -.42, .76, TZ + .22)


MONY, MONZ, MONS = 3.25, 4.4, (1, 3, 4, 6)
AISLES = (2, 5)


def monitor(s, cx, k):
    """A pair of score monitors hung over the approach."""
    with s.at(cx, MONY, MONZ), fine(s):
        s.m('metal', '#2a2a2a')
        for g in (-1, 1): s.rod((g * .5, .2, 0), (g * .5, H - MONY, 0), .02, 6)
        s.box(-.85, .24, -.05, .85, .29, .05, bev=-1)
        for g in (-1, 1):
            with s.at(g * .44, 0, 0, rx=.22):
                s.m('plastic', '#2c2a2a'); s.rbox(-.42, -.25, -.12, .42, .25, .12, .03)
                s.m('plastic', '#242222'); s.rbox(-.28, -.18, -.42, .28, .18, -.1, .05)
                pic(s, 'screen', f's{(k + (g > 0)) % 2}', 0, 0, .123, .74, .4)


def rack(s, x0, x1, z):
    """Ball rack on a low divider behind the settees."""
    with fine(s):
        s.m('lanes_panel'); s.box(x0, 0, z - .12, x1, .5, z + .12, skip='d')
        s.m('enamel', ORANGE); s.box(x0 - .02, .5, z - .16, x1 + .02, .56, z + .16)
        s.m('metal', '#1e1e1e')
        for x in np.linspace(x0 + .05, x1 - .05, max(2, int((x1 - x0) / 1.2) + 1)):
            for g in (-1, 1): s.box(x - .015, .56, z + g * .1 - .015, x + .015, 1.2, z + g * .1 + .015, bev=-1)
        for y in (.62, .98):
            s.m('enamel', ORANGE)
            for g in (-1, 1): s.box(x0, y - .03, z + g * .07 - .015, x1, y + .03, z + g * .07 + .015, bev=-1)
            x = x0 + .16
            while x < x1 - .12:
                if s.rng.random() < .88: ball(s, x, y + .11, z, seg=8)
                x += .235
        s.m('enamel', ORANGE); s.box(x0, 1.2, z - .13, x1, 1.25, z + .13)
    s.solid(x0, z - .15, x1, z + .15, 1.2)


def stool(s):
    s.m('chrome'); s.lathe([(.22, 0), (.22, .02), (.05, .06), (.035, .1), (.035, .66)], 12); torus(s, 0, .28, 0, .17, .012, 14, 5)
    for a in (0, 2.1, 4.2): s.rod((0, .28, 0), (.17 * math.cos(a), .28, .17 * math.sin(a)), .008, 4, caps=False)
    s.cyl(0, .64, 0, .19, .04, 14)
    s.m('vinyl', '#a8321e'); s.lathe([(.19, .67), (.205, .7), (.2, .75), (.17, .77), (0, .775)], 14)
    s.m('chrome'); s.tube([(.12, .68, -.15), (.13, .95, -.2)], .012, 5); s.tube([(-.12, .68, -.15), (-.13, .95, -.2)], .012, 5)
    s.m('vinyl', '#a8321e'); sweep(s, [(.21 * math.cos(a), .98, -.21 * math.sin(a)) for a in np.linspace(.5, PI - .5, 7)], [tuple(p) for p in rrect(.05, .14, .02, 2)])


def bottle(s, x, y, z, c=None, h=None):
    c = c or s.rng.choice(['#6a3a10', '#2a5a2a', '#8a5a1a', '#a8b8b0', '#4a1a10', '#3a4a6a', '#b07a20']); h = h or s.rng.uniform(.24, .33); r = s.rng.uniform(.032, .042)
    s.m('gloss', c); s.lathe([(r, 0), (r, h * .6), (r * .35, h * .78), (r * .3, h), (0, h)], 6, x, y, z)
    s.m('matte', s.rng.choice(['#e8dcc0', '#d8c8a0', '#202020', '#a02020'])); s.cyl(x, y + h * .18, z, r + .002, h * .28, 6, caps=False)


BX, BZ = -5.6, 13.0   # bar1


def bar(s):
    x0, x1, zf, zb = -10.4, -1.6, BZ + .38, BZ + 1.05
    with fine(s):
        s.m('lanes_panel'); s.box(x0, 0, zf + .15, x1, 1.0, zb, skip='d')
        s.m('lanes_oakbar'); slabx(s, rrect(x1 - x0 + .2, zb - zf + .05, .12, 4, (x0 + x1) / 2, (zf + zb) / 2), 1.0, 1.07, .02, 2, True)
        s.m('vinyl', '#5a1e16'); s.rod((x0, 1.07, zf + .03), (x1, 1.07, zf + .03), .045, 8)
        s.m('gold', '#c09a50'); s.rod((x0, .22, zf + .02), (x1, .22, zf + .02), .025, 8)
        for x in np.arange(x0 + .4, x1, 1.6): s.rod((x, .22, zf + .02), (x, .22, zf + .16), .015, 5)
        s.m('neon', col('#ff9a40') * .3); s.box(x0, .97, zf + .1, x1, .99, zf + .13)
        # bartender's side: drawers and a speed rail
        s.m('lanes_oakbar')
        for x in np.arange(x0 + .3, x1 - .6, 1.1):
            s.box(x, .78, zb, x + .7, .95, zb + .02); s.m('chrome'); s.box(x + .28, .86, zb + .02, x + .42, .875, zb + .04, bev=-1); s.m('lanes_oakbar')
        s.m('metal', '#8a8a8a'); s.box(x0 + .2, .6, zb + .02, x0 + 3, .72, zb + .14)
        for x in np.arange(x0 + .3, x0 + 3, .16): bottle(s, x, .62, zb + .08, h=.26)
        # returns at the ends
        s.m('lanes_panel'); s.box(x0, 0, zb, x0 + .5, 1.0, zb + 1.2, skip='d'); s.m('lanes_oakbar'); s.box(x0 - .05, 1.0, zb, x0 + .55, 1.07, zb + 1.2)
    s.solid(x0, zf + .1, x1, zb, 1.05); s.solid(x0, zb, x0 + .5, zb + 1.2, 1.05)
    with fine(s):
        # things on the bar, kept clear of the middle seats
        for x in (x0 + .8, x0 + 2.2, x1 - .7):
            s.m('gloss', '#6a4a20'); s.lathe([(0, 0), (.07, 0), (.08, .03), (.06, .03), (0, .015)], 10, x, 1.07, zf + .4)
            s.m('chrome'); s.cbox(x + .3, 1.07, zf + .45, .12, .1, .08)
            s.m('matte', '#f0ece0'); s.cbox(x + .3, 1.08, zf + .45, .1, .1, .085, bev=-1)
        s.m('gloss', '#e8e0d0'); s.lathe([(0, 0), (.08, 0), (.16, .07), (.17, .1), (.15, .1), (0, .03)], 20, BX + .45, 1.07, zf + .5)
        s.m('gloss', '#2a4a9a'); torus(s, BX + .45, 1.165, zf + .5, .165, .01, 20, 4)
        with s.part('snacks'): s.m('matte', '#c89050'); s.ball(BX + .45, 1.13, zf + .5, .13, 8, .4)
        # beer taps
        tx = x0 + 1.6
        s.m('chrome'); s.cyl(tx, 1.07, zb - .12, .04, .3, 10); s.rod((tx - .25, 1.37, zb - .12), (tx + .25, 1.37, zb - .12), .035, 8)
        for q, c in enumerate(('#c02020', '#e0b020', '#202020', '#206040')):
            s.m('gloss', c); s.rod((tx - .18 + q * .12, 1.4, zb - .1), (tx - .18 + q * .12, 1.56, zb - .06), .015, 6, .022)
        # bar phone
        with s.at(BX - 2.5, 1.07, zf + .45, ry=PI + .3):
            s.m('plastic', '#1a1a1a'); slabside(s, [(-.11, 0), (.11, 0), (.11, .05), (-.02, .1), (-.11, .1)], -.1, .1, .015)
            s.rbox(-.12, .1, -.09, .12, .14, -.03, .02)
            s.m('matte', '#d8d0c0')
            for q in range(9): s.box(-.04 + (q % 3) * .03, .07 - (q // 3) * .008, .03 + (q // 3) * .022, -.02 + (q % 3) * .03, .078 - (q // 3) * .008, .045 + (q // 3) * .022, bev=-1)
        # back bar
        zz = Z1 - .55
        s.m('lanes_panel'); s.box(x0, 0, zz, x1, .95, Z1, skip='df')
        s.m('lanes_oakbar'); s.box(x0 - .03, .95, zz - .04, x1 + .03, 1.0, Z1, skip='f')
        for x in np.arange(x0 + .2, x1 - 1, 1.3):
            s.m('lanes_oakbar', '#6a4024'); s.box(x, .12, zz - .02, x + 1.0, .85, zz); s.m('chrome'); s.box(x + .85, .55, zz - .04, x + .87, .75, zz - .02, bev=-1)
        s.m('window', '#1a1a1a'); s.quad((x1, 1.0, Z1 - .03), (x0, 1.0, Z1 - .03), (x0, 2.7, Z1 - .03), (x1, 2.7, Z1 - .03))
        for y in (1.0, 1.5, 1.95):
            if y > 1:
                s.m('lanes_oakbar'); s.box(x0, y - .04, Z1 - .3, x1, y, Z1 - .03, skip='f')
                s.m('neon', col('#ffb060') * .35); s.box(x0, y - .05, Z1 - .28, x1, y - .04, Z1 - .25)
            with s.at((x0 + x1) / 2, 0, Z1 - .04, ry=PI): pic(s, 'neon', 'shelf', 0, y + .2, 0, x1 - x0, .4, tint=.5)
            x = x0 + .15
            while x < x1 - .1:
                if not (y > 1.6 and abs(x - BX) < 1.3): bottle(s, x, y, Z1 - .17 - (.1 if y == 1 else 0))
                x += s.rng.uniform(.12, .2)
        s.m('lanes_oakbar')
        for x in (x0, x0 + 2.9, x1 - 2.9, x1): s.box(x - .06, 1.0, Z1 - .34, x + .06, 2.8, Z1, skip='f')
        s.box(x0 - .1, 2.7, Z1 - .4, x1 + .1, 2.95, Z1, skip='f')
        with s.at(BX, 0, Z1 - .42, ry=PI):
            s.m('paint', '#100c0c'); s.box(-1.05, 2.02, -.3, 1.05, 2.66, 0); pic(s, 'neon', 'cocktails', 0, 2.34, .005, 2.0, .6)
        with s.at(x0 + 1.45, 0, Z1 - .36, ry=PI): pic(s, 'signs', 'menu', 0, 2.35, 0, .8, .68)
        with s.at(x1 - 1.45, 0, Z1 - .36, ry=PI): pic(s, 'neon', 'beer', 0, 2.36, 0, .62, .62)
        # cash register and glassware
        with s.at(x1 - 1.2, 1.0, zz + .25, ry=PI):
            s.m('plastic', '#3a3632'); s.cbox(0, 0, 0, .42, .12, .4); slabside(s, [(-.2, .12), (.15, .12), (.15, .16), (-.05, .26), (-.2, .3)], -.2, .2, .01)
            s.m('dimglow', '#40ff90'); s.box(-.1, .3, -.18, .1, .38, -.14, bev=-1)
        s.m('gloss', '#b8c0c0')
        for q in range(12): s.cyl(x0 + 1 + (q % 6) * .1, 1.0, zz + .1 + (q // 6) * .1, .035, .12, 8, .04)
        # pendants over the bar
        for x in np.arange(x0 + 1.0, x1, 2.2):
            s.m('metal', '#222222'); s.rod((x, 2.45, zf + .35), (x, 3.5, zf + .35), .008, 4)
            s.m('gloss', '#1f5a40'); s.lathe([(.22, 2.25), (.2, 2.3), (.06, 2.45), (0, 2.47)], 14, x, 0, zf + .35)
            s.m('glow', col('#ffc080') * .9); s.lathe([(0, 2.27), (.2, 2.255)], 14, x, 0, zf + .35)
            s.light(x, 2.15, zf + .2, '#ffb870', .7, 5.5, 'lamp' if abs(x - BX) < 2.3 else 'fill', 1, bake=.6)
            s.light(x, 2.15, zf + .2, power=.45, rng=5.5, kind='fill', ch=0)
            s.effect('shaft', x, 2.25, zf + .35, d=[0, -1, 0], len=1.3, w=.45, i=.05, c='#ffc080')
    s.solid(x0, Z1 - .55, x1, Z1, 1.0)


def counter(s):
    x0, x1, z = 5.2, 11.6, 15.0
    with fine(s):
        s.m('lanes_panel'); s.box(x0, 0, z, x1, 1.0, z + .6, skip='d'); s.box(x1 - .6, 0, z + .6, x1, 1.0, z + 1.6, skip='d')
        s.m('gloss', CREAM); s.box(x0 - .05, 1.0, z - .08, x1 + .05, 1.05, z + .65); s.box(x1 - .65, 1.0, z + .65, x1 + .05, 1.05, z + 1.65)
        s.m('enamel', ORANGE); s.box(x0, .55, z - .015, x1, .8, z, skip='f')
        s.m('chrome'); s.box(x0, .8, z - .02, x1, .83, z, skip='f', bev=-1); s.box(x0, 0, z - .02, x1, .12, z, skip='f', bev=-1)
        # rental shoes lined up on the counter
        def shoe(x, y, zz, ry, c):
            with s.at(x, y, zz, ry=ry):
                s.m('rubber', '#2a2420'); s.box(-.045, 0, -.13, .045, .02, .13, bev=-1)
                s.m('vinyl', c); s.rbox(-.043, .02, -.125, .043, .085, .125, .025, 1)
                s.m('vinyl', '#d8ccb0'); s.box(-.045, .03, -.03, .045, .088, .04, bev=-1)
                s.m('vinyl', c); s.box(-.04, .08, -.12, .04, .11, -.04, bev=-1)
        for q in range(7):
            c = ['#a02a20', '#2a4a8a', '#3a6a3a', '#8a5a2a'][q % 4]
            for g in (-.055, .055): shoe(8.6 + q * .36 + g, 1.05, z + .2, PI + s.rng.uniform(-.1, .1), c)
        # register and clipboard stand
        with s.at(6.0, 1.05, z + .3):
            s.m('plastic', '#cfc6b0'); s.cbox(0, 0, 0, .4, .12, .38); slabside(s, [(.18, .12), (-.18, .12), (-.18, .28), (-.05, .26), (.18, .16)], -.19, .19, .01)
            s.m('plastic', '#222222'); s.cbox(0, .28, -.14, .2, .1, .05); s.m('dimglow', '#40ff90'); s.box(-.08, .3, -.17, .08, .36, -.11, bev=-1)
        with s.at(7.9, 1.05, z + .25, ry=PI):
            s.m('lanes_oakbar'); slabside(s, [(-.15, 0), (.15, 0), (.15, .03), (-.15, .2)], -.25, .25, .005)
            with s.at(0, .125, 0, rx=-1.05): pic(s, 'signs', 'rates', 0, 0, 0, .36, .3)
        s.m('gloss', '#d8d8d0'); s.cyl(5.5, 1.05, z + .3, .03, .2, 8); s.m('gloss', '#2a6ac0'); s.cyl(5.5, 1.25, z + .3, .02, .03, 6)
        # cubbies
        zz = Z1 - .4
        s.m('lanes_oakbar'); s.box(x0, 0, zz, x1, .5, Z1, skip='df'); s.box(x0, 2.3, zz, x1, 2.4, Z1, skip='f')
        s.m('matte', '#2a1c14'); s.quad((x1, .5, Z1 - .03), (x0, .5, Z1 - .03), (x0, 2.3, Z1 - .03), (x1, 2.3, Z1 - .03))
        s.m('lanes_oakbar')
        for j in range(7): s.box(x0, .5 + j * .3, zz, x1, .52 + j * .3, Z1, skip='f', bev=-1)
        nc = 20
        for i in range(nc + 1): x = x0 + (x1 - x0) * i / nc; s.box(x - .01, .5, zz, x + .01, 2.3, Z1, skip='f', bev=-1)
        for j in range(6):
            for i in range(nc):
                if s.rng.random() < .8:
                    x = x0 + (x1 - x0) * (i + .5) / nc; c = s.rng.choice(['#a02a20', '#2a4a8a', '#8a5a2a', '#3a6a3a', '#a02a20'])
                    s.m('vinyl', c)
                    for g in (-.06, .06): s.box(x + g - .045, .52 + j * .3, zz + .05, x + g + .045, .61 + j * .3, zz + .3, skip='df', bev=-1)
                    s.m('vinyl', '#d8ccb0'); s.box(x - .107, .55 + j * .3, zz + .12, x + .107, .613 + j * .3, zz + .18, skip='d', bev=-1)
        with s.at((x0 + x1) / 2, 0, Z1 - .05, ry=PI):
            s.m('paint', '#100c0c'); s.box(-1.6, 2.55, 0, 1.6, 3.3, .05); pic(s, 'neon', 'shoes', 0, 2.92, .055, 3.0, .72)
            s.m('lanes_signs'); disc(s, -2.4, 2.9, .02, .3, RECTS['signs']['clock']); disc(s, 2.4, 2.9, .02, .3, RECTS['signs']['emblem'])
    s.solid(x0, z, x1, z + .6, 1.05); s.solid(x1 - .6, z + .6, x1, z + 1.6, 1.05); s.solid(x0, Z1 - .4, x1, Z1, 2.4)
    s.light(8.4, 2.6, 14.4, '#ffd0a0', .7, 6, 'lamp', 1, bake=.5); s.light(8.4, 2.6, 14.4, power=.4, rng=6, kind='fill', ch=0)


def lobby(s):
    with fine(s):
        # entrance
        dx = 2.0
        with s.at(dx, 0, Z1 - .02, ry=PI):
            s.m('metal', '#8a8a88')
            for x in (-1.3, 0, 1.3): s.box(x - .04, 0, 0, x + .04, 2.5, .1)
            s.box(-1.34, 2.4, 0, 1.34, 2.5, .1); s.box(-1.3, 0, 0, 1.3, .15, .08)
            s.m('dimglow', col('#1a2238') * .35); s.quad((-1.3, 0, .04), (1.3, 0, .04), (1.3, 2.45, .04), (-1.3, 2.45, .04))
            for q in range(9):
                s.m('dimglow', col(s.rng.choice(['#ffb060', '#ff7040', '#80a0ff', '#ffe0b0'])) * s.rng.uniform(.3, .9)); s.cbox(s.rng.uniform(-1.2, 1.2), s.rng.uniform(.9, 2.2), .045, s.rng.uniform(.03, .12), .03, .005, bev=-1)
            s.m('metal', '#8a8a88')
            for g in (-1, 1): s.box(g * .65 - .6, .15, .04, g * .65 + .6, .4, .07, bev=-1); s.box(g * .08 - .04, 0, .03, g * .08 + .04, 2.4, .09, bev=-1)
            s.m('chrome')
            for g in (-1, 1): s.rod((g * .15, 1.05, .14), (g * 1.15, 1.05, .14), .02, 6)
            pic(s, 'neon', 'exit', 0, 2.8, .06, .5, .25); s.m('paint', '#d8d0c0'); s.box(-.27, 2.66, 0, .27, 2.94, .055)
            pic(s, 'neon', 'open', -.65, 1.7, .06, .6, .37)
            s.m('rubber', '#2a2624'); s.box(-1.4, 0, .1, 1.4, .012, 1.6, skip='d', bev=-1)
        # league board and posters on the south wall
        with s.at(4.3, 0, Z1 - .03, ry=PI):
            s.m('lanes_oakbar'); s.box(-.72, 1.05, 0, .72, 2.1, .04); pic(s, 'signs', 'board', 0, 1.575, .045, 1.36, .98)
        with s.at(-.3, 0, Z1 - .03, ry=PI): pic(s, 'signs', 'poster1', 0, 1.9, .01, .7, .96)
        with s.at(12.4, 0, Z1 - .03, ry=PI): pic(s, 'signs', 'poster2', 0, 1.9, .01, .7, .96)
        # jukebox on the east wall
        with s.at(X1 - .4, 0, 11.2, ry=W_):
            s.m('lanes_oakbar'); slabz(s, [(-.45, 0), (.45, 0)] + [(px, py) for px, py in arc(0, 1.1, .45, 0, PI, 10)], -.3, .3, .04, 2)
            s.m('lanes_neon'); 
            u0, v0, u1, v1 = RECTS['neon']['juke']; s.card(0, .72, .305, .76, .76, (u0, v0, u1, v1))
            s.m('chrome'); s.box(-.36, .15, .3, .36, .65, .32)
            s.m('matte', '#6a2a20')
            for q in range(6): s.box(-.32 + q * .11, .2, .32, -.25 + q * .11, .6, .325, bev=-1)
            for g, c in ((-1, '#ff5030'), (1, '#ffb030')): s.m('neon', col(c) * .5); s.rod((g * .42, .1, .31), (g * .42, 1.1, .31), .025, 6)
            s.solid(-.45, -.3, .45, .3, 1.5)
        s.effect('glow', X1 - .9, 1.1, 11.2, s=1.8, i=.3, c='#ff8040'); s.light(X1 - 1.2, 1.3, 11.2, '#ff9050', .5, 4, 'fill', 1)
        # arcade cabinets
        for q, c in enumerate(('#2a2a6a', '#6a1a2a', '#1a4a4a')):
            with s.at(X1 - .45, 0, 13.0 + q * .95, ry=W_):
                s.m('paint', c); slabside(s, [(-.4, 0), (.3, 0), (.3, .85), (.45, .95), (.45, 1.02), (.2, 1.08), (.05, 1.55), (.3, 1.62), (.3, 1.85), (-.4, 1.85)], -.36, .36, .01)
                with s.at(0, 1.31, .135, rx=-.31): pic(s, 'neon', 'game', 0, 0, 0, .5, .44, tint=[1, (.8, 1, .9), (1, .8, 1)][q])
                s.m('neon', col(['#ff40c0', '#40e0ff', '#ffd040'][q]) * .4); s.box(-.32, 1.65, .3, .32, 1.82, .31, bev=-1)
                s.m('gloss', '#d02020'); s.ball(-.12, 1.12, .33, .025, 6); s.m('metal', '#222222'); s.rod((-.12, 1.04, .33), (-.12, 1.1, .33), .008, 4)
                for b in range(3): s.m('gloss', ['#e0c020', '#2060e0', '#20c060'][b]); s.cyl(.05 + b * .07, 1.04, .33, .02, .03, 6)
        s.solid(X1 - .9, 12.6, X1, 15.3, 1.8)
        with s.at(X1 - .03, 0, 13.95, ry=W_): s.m('paint', '#100c0c'); s.box(-1.1, 2.2, 0, 1.1, 2.8, .04); pic(s, 'neon', 'arcade', 0, 2.5, .045, 2.1, .52)
        s.light(X1 - 1.4, 1.6, 14, '#c080ff', .5, 4, 'fill', 1)
        # starbursts down both side walls
        cols = [('#4a80ff', '#c0d8ff'), ('#ff4a9a', '#ffd0e8'), ('#40d0ff', '#ffffff'), ('#ffb040', '#fff0c0')]
        for side, x, ry in ((0, X0, E), (1, X1, W_)):
            for q, z in enumerate((-14, -9.5, -5, 1.5, 5.5, 8.8) + ((11.3,) if side == 0 else ())):
                r = (.55, .32, .45, .6, .4, .5, .45)[q]; y = (2.5, 2.9, 2.4, 2.6, 2.9, 2.5, 2.5)[q]; c, c2 = cols[(q + side) % 4]
                with s.at(x, y, z, ry=ry): starburst(s, r, c, c2, 8, k=.55)
                s.effect('glow', x + (.25 if side == 0 else -.25), y, z, s=r * 3.2, i=.35, c=c)
                if z > 0: s.light(x + (.6 if side == 0 else -.6), y, z, c, .5, 5, 'fill', 1)
        # lockers along the west wall
        with s.at(X0, 0, 10.6, ry=E):
            for q in range(8):
                for j in range(3):
                    s.m('enamel', '#b85a2a' if (q + j) % 5 else '#c8b890'); s.box(-1.6 + q * .4 + .005, .1 + j * .5, 0, -1.6 + q * .4 + .395, .59 + j * .5, .45, skip='b')
                    s.m('chrome'); s.box(-1.6 + q * .4 + .3, .35 + j * .5, .45, -1.6 + q * .4 + .34, .42 + j * .5, .47, bev=-1)
            s.solid(-1.6, 0, 1.6, .45, 1.6)
        with s.at(X0 + .03, 0, 15.5, ry=E): s.m('paint', '#100c0c'); s.box(-.4, 1.6, 0, .4, 2.4, .04); pic(s, 'neon', 'glass', 0, 2.0, .045, .76, .76)
        with s.at(X0 + .03, 0, 13.6, ry=E): pic(s, 'signs', 'poster2', 0, 2.1, .01, .6, .82)
        # cocktail tables on the concourse
        for x, z in ((-9.6, 11.0), (10.6, 11.0)):
            with s.at(x, 0, z):
                s.m('chrome'); s.lathe([(.25, 0), (.25, .02), (.04, .06), (.04, 1.0)], 10)
                s.m('lanes_oakbar'); s.lathe([(0, 1.0), (.36, 1.0), (.38, 1.02), (.36, 1.04), (0, 1.04)], 18)
                bottle(s, .1, 1.04, .05, '#5a2a10', .23); bottle(s, -.12, 1.04, -.08, '#5a2a10', .23)
                s.post(0, 0, .38, 1.0)
        # bins
        for x in (-4.6, 5.6):
            s.m('enamel', '#8a2a1e'); s.rbox(x - .22, 0, 10.1, x + .22, .85, 10.5, .04); s.m('enamel', '#6a1e16'); s.rbox(x - .23, .85, 10.09, x + .23, 1.05, 10.51, .08, 2)
            s.m('matte', '#151515'); s.box(x - .14, .88, 10.51, x + .14, .98, 10.515, bev=-1); s.post(x, 10.3, .28, 1)
        # string lights along the concourse soffit
        for i, x in enumerate(np.arange(X0 + .3, X1, .45)):
            y = 3.42 - .12 * abs(math.sin((x - X0) / 3.4 * PI))
            s.m('glow', col(['#ffc070', '#ff9060', '#ffe0a0'][i % 3]) * .8); s.ball(x, y, 12.05, .025, 6)
        s.m('rubber', '#111111'); s.tube([(x, 3.44 - .12 * abs(math.sin((x - X0) / 3.4 * PI)), 12.05) for x in np.arange(X0, X1, .3)], .006, 3)


def closed(s):
    with s.part('closed'), fine(s):
        for i in range(-5, -1):
            x = i * P_
            with s.at(x, 0, .6):
                for g in (-1, 1):
                    with s.at(0, .3, g * .12, rx=-g * .2, ry=0 if g > 0 else PI):
                        s.m('plastic', '#e8b820'); s.box(-.2, -.3, -.01, .2, .32, .01)
                        pic(s, 'signs', 'closed', 0, .1, .012, .36, .21)
        # lane machine
        with s.at(-5.1, 0, -4):
            s.m('enamel', '#2a5a8a'); s.rbox(-.55, .05, -.3, .55, .4, .3, .05); s.m('chrome'); s.rod((-.4, .4, .25), (-.4, 1.0, .6), .015, 6); s.rod((.4, .4, .25), (.4, 1.0, .6), .015, 6); s.rod((-.4, 1.0, .6), (.4, 1.0, .6), .018, 6)
            s.m('rubber', '#151515'); s.rod((-.5, .08, -.3), (.5, .08, -.3), .07, 10)
            s.m('rubber', '#d06010'); s.tube(spline([(.3, .3, .3), (.5, .02, 1.2), (.1, .02, 2.5), (.6, .02, 4.2)], 5), .01, 4)
        # rope across the approach
        for x in (-9.6, -6.2, -2.6):
            s.m('gold', '#c0a050'); s.lathe([(.16, 0), (.16, .03), (.03, .06), (.025, .95), (.04, .98), (0, 1.02)], 10, x, 0, 4.4)
        s.m('matte', '#8a1a20')
        for a, b in ((-9.6, -6.2), (-6.2, -2.6)): s.tube([(a + (b - a) * t, .92 - .25 * 4 * t * (1 - t), 4.4) for t in np.linspace(0, 1, 9)], .02, 6)


@reg
def alley():
    s = Set('alley', 1998)
    s.meta.update(bounds=[X0, Z0, X1, Z1], H=H, vb=[[X0, 0, Z0], [X1, H, Z1]], probe=[.85, 1.5, -4], neglect=.3, clean=[[X0, Z0, X1, 10.0]], env='room')
    s.extra['opts'] = {'inside': 'lounge', 'exp': .72}
    s.extra['alley'] = {'first': FIRST, 'last': LAST, 'mask': [MASKZ, MASKY], 'ret': [2.2, 3.52, .5], 'mon': [MONY, MONZ], 'mons': list(MONS), 'shown': ['chairs', 'projector', 'snacks']}
    shell(s); lights(s); lanes(s); masking(s); machinery(s)
    for k, cx in enumerate(PAIRS):
        ballreturn(s, cx, k, stock=k not in (3, 4))
        if k in MONS: monitor(s, cx, k)
        if k in AISLES:  # walkways down to the lanes
            rack(s, cx - 1.6, cx - .75, 9.75); rack(s, cx + .75, cx + 1.6, 9.75); continue
        settee(s, cx, k); rack(s, cx - 1.5, cx + 1.5, 9.75)
    bar(s); counter(s); lobby(s); closed(s)

    T = dict(ANCHORS['alley'])
    cx = .85
    def st(key, c=cx): x, z, tx, tz = SEATS[key]; return to(c + x, z, c + tx, tz)
    T.update(start=(-2.55, 11.0, N), door=(2.0, 16.8, N), mid=(-2.55, 10.8, N), aisle=(-2.55, 7.5, N), aisle2=(7.65, 7.5, N), ret=(cx, 4.25, N),
             score=st('score'), seat1=st('l'), seat2=st('r'), seat3=st('b'), seat4=st('rr'),
             rivalscore=st('score', 4.25), rival1=st('l', 4.25), rival2=st('r', 4.25), rival3=st('b', 4.25),
             lip=(cx - .5, 5.2, S_), lip2=(cx + .9, 5.1, S_),
             desk=(7.0, 14.4, S_), counter=(7.0, 16.2, N), jukebox=(X1 - 1.5, 11.2, E), board=(4.3, 16.9, S_),
             back=(0, -20.9, S_, .3), clean=(-6.8, -8, S_))
    B = {'bar4': -1.7, 'bar2': -.85, 'bar1': 0, 'barstand': .8, 'bar3': 1.6}
    for k, o in B.items(): T[k] = (BX + o, BZ + (.05 if k == 'barstand' else 0), S_)
    T['tender'] = (BX + .3, BZ + 1.6, N)
    T['bar5'] = (BX - 2.55, BZ, S_); T['bar6'] = (BX + 2.9, BZ, S_)
    with fine(s):
        for o in (-3.4, -2.55, -1.7, -.85, 0, 1.6, 2.9):
            with s.at(BX + o, 0, BZ): stool(s)
    # seats for extras around the other tables
    n = 0
    for k in (0, 1, 6):
        for key in ('score', 'r', 'l', 'b', 'rr'):
            n += 1; T[f'x{n}'] = st(key, PAIRS[k])
    for i in range(FIRST + 1, LAST):
        T[f'ap{i + 5}'] = (i * P_, 3.6, N)
    T.update(walk1=(-8.5, 11.4, E), walk2=(9.5, 11.4, W_), side=(-1.6, 6.6, E), side2=(2.55, 5.5, W_), arcade=(X1 - 1.6, 13.95, E), lockers=(X0 + 1.2, 10.6, W_))
    contract(s, T)

    cam(s, 'wide', [8.5, 2.9, 11.4], [-1.5, .8, -8], 55, dof=0)
    cam(s, 'seats', [cx + .2, 1.4, 4.2], [cx, .95, 7.4], 46)
    cam(s, 'bar', [BX + .2, 1.5, BZ + 3.0], [BX + .2, 1.35, BZ], 42)
    cam(s, 'bar2', [BX + 3.6, 1.7, BZ - 2.2], [BX - .5, 1.3, BZ + 1.5], 50)
    cam(s, 'pins', [.25, .28, -19.85], [0, .2, -17.5], 55)
    cam(s, 'lane', [.3, .3, -1.5], [0, .25, -18], 40, dof=0)
    cam(s, 'back', [.12, .82, -21.2], [0, .3, -17.5], 55)
    cam(s, 'desk', [5.6, 1.7, 12.6], [8, 1.3, 16], 50)
    cam(s, 'door', [2.0, 1.7, 11.5], [2.0, 1.4, 17.5], 50)
    s.effect('motes', 0, .5, -6, r=8)
    for x, z in ((-3, 11), (6, 12.5), (1, 15), (-8, 12)): s.decal('scuff', x, 0, z, 1.2, 1.0, .4, floor=True)
    return s
