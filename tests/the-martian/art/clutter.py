"""Small loose objects that the game scatters procedurally through rooms and around the base."""
import math
import numpy as np
from kit import rrect, TAU
from props import Kit, leaf


def mug(m, c='ceramic'):
    m.lathe([(0, 0), (.036, 0), (.042, .008), (.042, .1), (.038, .1), (.037, .012), (0, .012)], mat=c, n=16, smooth=60)
    m.cyl(.037, .004, (0, .08, 0), 'leather', 14)
    m.torus(.026, .006, (.045, .052, 0), c, 10, 5, axis='z')


def clutterkit():
    m = Kit('clutterkit', gap=3, size=2048, ao=.25, bevel=.004, scale=.2, cell=(1.5, 1.0), grime=.5, streak=.2, micro=True, wear=.8)
    R = np.random.default_rng(4)
    # ---- desk top
    with m.prop('mug'): mug(m)
    with m.prop('mug2'): mug(m, 'red')
    with m.prop('papers'):
        for i in range(7): m.box((.21, .006, .297), (R.normal(0, .01), .004 + i * .007, R.normal(0, .01)), 'paper', 0, rot=(0, R.normal(0, 8), 0))
        m.box((.23, .012, .31), (0, .058, 0), 'blue', .003, rot=(0, 14, 0))
    with m.prop('books'):
        y = 0
        for i, c in enumerate(('red', 'clothb', 'beige', 'green')):
            h = R.uniform(.03, .05); w = R.uniform(.17, .23)
            with m.at(0, y, 0, ry=R.uniform(-15, 15)): m.box((w, h, w * 1.35), (0, h / 2, 0), c, .004); m.box((w * .97, h * .8, w * 1.3), (.006, h / 2, 0), 'paper', 0)
            y += h
    with m.prop('laptop'):
        m.box((.34, .016, .24), (0, .008, 0), 'alu', .005); m.box((.28, .003, .11), (0, .017, -.03), 'dark', 0)
        with m.at(0, .016, -.12, rx=-15): m.box((.34, .23, .01), (0, .115, 0), 'alu', .004); m.box((.31, .2, .004), (0, .115, .006), 'screen', 0)
    with m.prop('tablet'):
        m.box((.26, .012, .18), (0, .006, 0), 'dark', .005); m.box((.23, .003, .15), (0, .0125, 0), 'screen2', 0)
    with m.prop('pens'):
        m.lathe([(.035, 0), (.04, .11), (.036, .11), (.032, .01)], mat='dark', n=12)
        for i in range(6): a = i * 1.1; m.rod((.01 * math.cos(a), .02, .01 * math.sin(a)), (.035 * math.cos(a), .16 + (i % 3) * .01, .035 * math.sin(a)), .005, ('yellow', 'blue', 'red')[i % 3], 5)
    with m.prop('bottle'):
        m.lathe([(0, 0), (.03, 0), (.034, .01), (.034, .15), (.014, .2), (.014, .215)], mat='glass', n=14, smooth=60); m.cyl(.016, .02, (0, .222, 0), 'blue', 10); m.cyl(.0345, .06, (0, .09, 0), 'paper', 14, cap=False)
    with m.prop('desklamp'):
        m.cyl(.08, .025, (0, .0125, 0), 'dark', 16, bev=.008); m.rod((0, .02, 0), (0, .3, -.08), .01, 'steel', 6); m.rod((0, .3, -.08), (0, .42, .12), .01, 'steel', 6)
        m.lathe([(.08, 0), (.03, .1), (0, .11)], (0, .36, .16), 'dark', 16, rot=(-25, 0, 0), cap=False); m.ball(.03, (0, .38, .155), 'lamp', 8)
    with m.prop('succulent'):
        m.lathe([(.05, 0), (.065, .1), (.07, .1), (.07, .115), (.06, .115)], mat='ceramic', n=14); m.cyl(.06, .01, (0, .105, 0), 'soil', 12)
        for i in range(9): leaf(m, (0, .11, 0), i * 40, 50 - (i % 2) * 20, .09, .022, .5, 'leaf2' if i % 2 else 'leaf')
    with m.prop('phone'):
        m.box((.18, .05, .2), (0, .025, 0), 'dark', .01, taper=(.9, .8)); m.box((.05, .035, .2), (-.05, .065, 0), 'black', .012); m.box((.07, .005, .05), (.04, .052, -.04), 'screen', 0)
    with m.prop('binders'):
        for i in range(6):
            c = ('blue', 'red', 'dark', 'green', 'blue', 'yellow')[i]; h = .3 - (i % 3) * .015
            m.box((.055, h, .26), (-.15 + i * .06, h / 2, 0), c, .005, rot=(0, 0, -8 if i == 5 else 0)); m.box((.035, .1, .004), (-.15 + i * .06 + (.02 if i == 5 else 0), h * .6, .131), 'paper', 0)
    # ---- lab and galley
    with m.prop('beakers'):
        m.box((.36, .015, .2), (0, .0075, 0), 'steel', .004)
        for i, (r, h, c) in enumerate(((.04, .12, 'blue'), (.03, .16, 'green'), (.045, .09, 'orange'), (.025, .1, 'red'))):
            x = -.12 + i * .085; z = (i % 2 - .5) * .06
            m.cyl(r, h, (x, .015 + h / 2, z), 'glass', 12); m.cyl(r * 1.02, h * .5, (x, .016 + h * .25, z), c, 12, cap=False)
    with m.prop('scope'):
        m.box((.16, .04, .22), (0, .02, 0), 'white', .01); m.box((.05, .28, .06), (0, .17, -.07), 'white', .01, rot=(10, 0, 0)); m.box((.13, .015, .12), (0, .13, .02), 'dark', .004)
        m.cyl(.035, .14, (0, .27, .02), 'white', 12, rot=(-20, 0, 0)); m.cyl(.018, .08, (0, .36, .0), 'black', 10, rot=(-40, 0, 0)); m.cyl(.02, .05, (0, .19, .04), 'steel', 8)
    with m.prop('vials'):
        m.box((.24, .02, .08), (0, .01, 0), 'white', .004); m.box((.24, .01, .08), (0, .08, 0), 'white', .003)
        for s in (-1, 1): m.box((.01, .08, .08), (s * .115, .05, 0), 'white', 0)
        for i in range(6): m.cyl(.012, .13, (-.09 + i * .036, .085, 0), 'glass', 8); m.cyl(.014, .02, (-.09 + i * .036, .155, 0), ('red', 'blue', 'yellow')[i % 3], 8)
    with m.prop('toolbox'):
        m.box((.46, .18, .22), (0, .09, 0), 'red', .012); m.box((.47, .06, .23), (0, .2, 0), 'red', .012, taper=(1, .8))
        m.tube([(-.1, .23, 0), (-.08, .27, 0), (.08, .27, 0), (.1, .23, 0)], .01, 'black', 6)
        for s in (-1, 1): m.box((.03, .05, .01), (s * .14, .17, .118), 'steel', .003)
    with m.prop('handtools'):
        m.box((.25, .012, .03), (0, .006, 0), 'steel', .004, rot=(0, 20, 0)); m.torus(.025, .008, (.12, .008, -.045), 'steel', 10, 4)
        with m.at(0, .018, .1, ry=-30): m.cyl(.016, .1, (0, 0, 0), 'yellow', 8, axis='x'); m.cyl(.005, .12, (.11, 0, 0), 'steel', 6, axis='x')
        m.torus(.045, .012, (-.1, .025, -.1), 'tape', 14, 4); m.cyl(.056, .05, (-.1, .025, -.1), 'tape', 14, cap=False)
    with m.prop('rations'):
        for i in range(5): m.box((.12, .025, .17), ((i % 3) * .13 - .13 + R.normal(0, .01), .013 + (i // 3) * .026, R.normal(0, .02)), ('silver', 'orange', 'silver', 'blue', 'gold')[i], .01, rot=(0, R.uniform(-20, 20), 0))
    with m.prop('tray'):
        m.box((.36, .02, .26), (0, .01, 0), 'plastic', .008)
        for i, c in enumerate(('wood2', 'green', 'orange')): m.box((.1, .02, .1 + (i % 2) * .08), (-.11 + i * .11, .025, 0), c, .008)
        with m.at(.26, 0, 0): mug(m, 'steel')
    with m.prop('samplebox'):
        m.box((.4, .12, .28), (0, .06, 0), 'alu', .01); m.box((.37, .01, .25), (0, .12, 0), 'dark', 0)
        for i in range(8): m.ball(.03, (-.13 + (i % 4) * .087, .13, -.06 + (i // 4) * .12), 'regolith', 7, s=(1.2, .7, 1), rot=(0, i * 50, 10))
    with m.prop('clipboard'):
        m.box((.23, .008, .32), (0, .004, 0), 'wood2', .003); m.box((.2, .006, .27), (0, .011, .015), 'paper', 0); m.box((.1, .015, .03), (0, .016, -.13), 'steel', .004)
    # ---- floor
    with m.prop('case'):
        m.box((.6, .36, .42), (0, .18, 0), 'dark', .03, seg=2); m.box((.62, .03, .44), (0, .26, 0), 'grey', .01)
        for i in range(4): m.box((.03, .3, .44), (-.21 + i * .14, .18, 0), 'dark', .008)
        for s in (-1, 1): m.box((.05, .07, .02), (s * .14, .25, .225), 'orange', .005)
    with m.prop('duffel'):
        m.box((.7, .34, .38), (0, .17, 0), 'bag', .1, seg=3)
        for s in (-1, 1): m.box((.05, .35, .39), (s * .18, .17, 0), 'strap', .1, seg=2)
        m.box((.2, .1, .01), (0, .18, .192), 'blue', 0); m.tube([(-.15, .33, 0), (0, .4, 0), (.15, .33, 0)], .012, 'strap', 5)
    with m.prop('carton'):
        m.box((.5, .36, .4), (0, .18, 0), 'card', .008); m.box((.51, .004, .06), (0, .361, 0), 'beige', 0); m.box((.16, .1, .004), (.1, .2, .201), 'paper', 0)
    with m.prop('cartons'):
        m.box((.6, .4, .45), (0, .2, 0), 'card', .008); m.box((.61, .004, .06), (0, .401, 0), 'beige', 0)
        with m.at(.03, .4, 0, ry=12): m.box((.45, .3, .36), (0, .15, 0), 'card', .008); m.box((.46, .004, .06), (0, .301, 0), 'beige', 0); m.box((.14, .09, .004), (0, .15, .181), 'paper', 0)
    with m.prop('wastebin'):
        m.lathe([(.12, 0), (.16, .36), (.165, .37), (.15, .37), (.11, .02)], mat='gun', n=16)
        for i in range(4): m.ball(.05, (R.normal(0, .05), .3 + i * .01, R.normal(0, .05)), 'paper', 6)
    with m.prop('extinguisher'):
        m.lathe([(0, 0), (.07, 0), (.08, .02), (.08, .42), (.05, .48), (.02, .5)], mat='red', n=16, smooth=60); m.cyl(.081, .12, (0, .25, 0), 'white', 16, cap=False)
        m.box((.04, .06, .04), (0, .53, 0), 'steel', .005); m.box((.12, .015, .03), (.03, .57, 0), 'black', .004, rot=(0, 0, 10))
        m.tube([(-.02, .53, 0), (-.12, .5, 0), (-.11, .2, .02)], .012, 'rubber', 6)
    with m.prop('gasbottle'):
        for i, c in enumerate(('green', 'blue')):
            x = (i - .5) * .26; m.lathe([(0, 0), (.1, 0), (.11, .03), (.11, .95), (.07, 1.05), (.03, 1.08)], (x, 0, 0), c, 16, smooth=60); m.cyl(.03, .1, (x, 1.12, 0), 'steel', 8); m.cyl(.035, .02, (x, 1.18, 0), 'dark', 8)
        m.box((.56, .04, .26), (0, .7, 0), 'steel', .005)
    with m.prop('jerrycan'):
        m.box((.34, .42, .18), (0, .21, 0), 'white', .04, seg=2); m.cyl(.035, .06, (.1, .44, 0), 'blue', 10); m.box((.14, .03, .04), (-.05, .45, 0), 'white', .01); m.box((.2, .12, .005), (0, .22, .091), 'blue', 0)
    with m.prop('coil'):
        for i in range(5): m.torus(.22 - (i % 2) * .02, .018, (R.normal(0, .01), .018 + i * .03, R.normal(0, .01)), 'rubber' if i % 4 else 'orange', 20, 5)
        m.tube([(.2, .02, 0), (.4, .02, .1), (.6, .02, -.05)], .018, 'rubber', 5)
    with m.prop('plantpot'):
        m.lathe([(.16, 0), (.22, .42), (.23, .44), (.2, .44)], mat='ceramic', n=20, smooth=50); m.cyl(.2, .02, (0, .41, 0), 'soil', 16)
        for i in range(22):
            a = i * 137.5; h = R.uniform(.5, 1.1); r = math.radians(a); top = (math.sin(r) * .15 * h, .4 + h * .7, math.cos(r) * .15 * h)
            m.rod((0, .4, 0), top, .008, 'leaf', 4); leaf(m, top, a, 20, .32, .09, 1.0, 'leaf' if i % 2 else 'leaf2')
    with m.prop('trolley'):
        for y in (.2, .85): m.box((.8, .03, .5), (0, y, 0), 'steel', .008)
        for x in (-.38, .38):
            for z in (-.23, .23): m.rod((x, .08, z), (x, .95, z), .014, 'steel', 6); m.cyl(.04, .03, (x, .04, z), 'rubber', 10, axis='z')
        m.rod((.38, .95, -.23), (.38, .95, .23), .014, 'steel', 6)
        m.box((.4, .2, .3), (-.1, .315, 0), 'grey', .015); m.box((.3, .15, .3), (-.15, .94, 0), 'inner', .01); m.box((.2, .08, .01), (-.15, .95, .152), 'screen', 0); m.cyl(.05, .2, (.2, .965, .05), 'orange', 10)
    with m.prop('cooler'):
        m.box((.34, 1.0, .34), (0, .5, 0), 'white', .02); m.box((.2, .2, .02), (0, .75, .17), 'dark', .005)
        for s, c in ((-1, 'blue'), (1, 'red')): m.box((.03, .04, .04), (s * .05, .8, .19), c, .005)
        m.lathe([(.04, 1.0), (.14, 1.08), (.14, 1.4), (.1, 1.44), (0, 1.44)], mat='glass', n=16, smooth=60); m.cyl(.141, .25, (0, 1.22, 0), 'blue', 16, cap=False)
    with m.prop('cone'):
        m.box((.36, .03, .36), (0, .015, 0), 'orange', .01); m.lathe([(.13, .03), (.03, .6), (0, .6)], mat='orange', n=14); m.lathe([(.098, .22), (.078, .34)], mat='white', n=14, cap=False)
    with m.prop('drum'):
        m.cyl(.28, .88, (0, .44, 0), 'blue', 20, bev=.02)
        for y in (.3, .6): m.torus(.28, .012, (0, y, 0), 'blue', 20, 4)
        m.cyl(.04, .02, (.15, .885, 0), 'steel', 8)
    with m.prop('pallet'):
        for i in range(6): m.box((1.1, .025, .12), (0, .13, -.45 + i * .18), 'wood2', .004)
        for x in (-.48, 0, .48): m.box((.1, .1, 1.0), (x, .065, 0), 'wood2', .005)
        for i in range(4): m.box((.5, .4, .46), ((i % 2 - .5) * .52, .345, (i // 2 - .5) * .48), 'white' if i % 3 else 'grey', .02, rot=(0, R.uniform(-3, 3), 0))
        m.box((.5, .35, .46), (-.2, .72, -.2), 'orange', .02, rot=(0, 8, 0))
    # ---- wall and ceiling fittings (origin on the wall, facing +Z)
    with m.prop('vent'):
        m.box((.6, .4, .04), (0, 0, .02), 'inner2', .01)
        for i in range(8): m.box((.52, .012, .04), (0, -.14 + i * .04, .045), 'dark', 0, rot=(35, 0, 0))
    with m.prop('fuse'):
        m.box((.4, .55, .14), (0, 0, .07), 'grey', .015); m.box((.34, .48, .02), (0, 0, .145), 'inner', .006); m.box((.1, .08, .005), (0, .1, .157), 'hazard', 0); m.box((.02, .1, .03), (.13, 0, .165), 'steel', .004)
        for x in (-.1, 0, .1): m.rod((x, .27, .06), (x, 1.2, .06), .018, 'steel', 6)
    with m.prop('pipes'):
        for i, (r, c) in enumerate(((.05, 'steel'), (.03, 'copper'), (.04, 'white'), (.02, 'red'))):
            y = -.15 + i * .1; m.rod((-1.2, y, .1), (1.2, y, .1), r, c, 10)
            for x in (-.6, .6): m.cyl(r * 1.3, .05, (x + i * .1, y, .1), 'gun', 10, axis='x')
        for x in (-1, 0, 1): m.box((.04, .45, .16), (x, 0, .06), 'dark', .005)
        m.torus(.07, .012, (.3, -.15, .2), 'red', 12, 4, axis='z'); m.rod((.3, -.15, .1), (.3, -.15, .2), .015, 'steel', 6)
    with m.prop('walllamp'):
        m.box((.5, .1, .08), (0, 0, .04), 'dark', .015); m.box((.44, .05, .02), (0, 0, .085), 'lamp', .005)
    with m.prop('clock'):
        m.cyl(.18, .05, (0, 0, .025), 'dark', 24, axis='z', bev=.01); m.cyl(.16, .01, (0, 0, .052), 'white', 24, axis='z')
        m.box((.012, .12, .005), (.03, .05, .06), 'black', 0, rot=(0, 0, -30)); m.box((.015, .08, .005), (-.03, .02, .06), 'black', 0, rot=(0, 0, 60))
    with m.prop('frame'):
        m.box((.9, .65, .04), (0, 0, .02), 'wood', .008); m.box((.8, .55, .01), (0, 0, .04), 'paper', 0)
    with m.prop('duct'):  # hangs from the ceiling, 3 m long
        m.cyl(.22, 3.0, (0, -.4, 0), 'alu', 16, axis='x')
        for x in (-1.4, -.5, .5, 1.4): m.torus(.225, .015, (x, -.4, 0), 'steel', 16, 4, axis='x')
        for x in (-1, 1): m.rod((x, 0, 0), (x, -.2, 0), .01, 'steel', 4)
    with m.prop('cabletray'):
        m.box((3.0, .02, .4), (0, -.4, 0), 'gun', .005)
        for z in (-.2, .2): m.box((3.0, .08, .02), (0, -.37, z), 'gun', .005)
        for i in range(6): m.rod((-1.5, -.37, -.15 + i * .06), (1.5, -.37, -.15 + i * .06), .02, ('rubber', 'orange', 'blue', 'rubber', 'grey', 'red')[i], 6)
        for x in (-1, 1):
            for z in (-.22, .22): m.rod((x, 0, z), (x, -.42, z), .008, 'steel', 4)
    with m.prop('pouch'):
        m.box((.5, .4, .16), (0, 0, .08), 'bag', .05, seg=2); m.box((.52, .04, .17), (0, .05, .08), 'strap', .01); m.box((.16, .08, .01), (.1, -.08, .162), 'orange', 0)
    with m.prop('handrail'):
        m.tube([(-.4, 0, 0), (-.38, 0, .08), (.38, 0, .08), (.4, 0, 0)], .016, 'yellow', 8)
    with m.prop('firstaid'):
        m.box((.36, .3, .12), (0, 0, .06), 'white', .02); m.box((.16, .05, .01), (0, 0, .122), 'red', 0); m.box((.05, .16, .01), (0, 0, .122), 'red', 0)
    # ---- outdoors
    with m.prop('mast'):  # weather mast
        m.truss((0, 0, 0), (0, 3.2, 0), .12, 'alu', .015, 8, 3); m.rod((-.5, 2.8, 0), (.5, 2.8, 0), .015, 'alu', 5)
        m.box((.2, .25, .2), (.5, 2.95, 0), 'white', .02); m.cyl(.01, .3, (-.5, 2.95, 0), 'dark', 5)
        for i in range(3): a = i * 2.09; m.rod((-.5, 3.1, 0), (-.5 + .12 * math.cos(a), 3.1, .12 * math.sin(a)), .006, 'dark', 4); m.ball(.03, (-.5 + .12 * math.cos(a), 3.1, .12 * math.sin(a)), 'white', 6)
        m.box((.4, .5, .3), (0, .9, .2), 'white', .02); m.box((.6, .02, .4), (0, 1.8, -.3), 'solar', 0, rot=(-30, 0, 0)); m.ball(.04, (0, 3.25, 0), 'lampr', 6)
        for i in range(3): a = i * 2.09; m.rod((0, .6, 0), (.6 * math.cos(a), 0, .6 * math.sin(a)), .02, 'alu', 5)
    with m.prop('cargo'):
        m.box((1.2, .9, 1.0), (0, .5, 0), 'hull', .05, seg=2)
        for x in (-.4, .4): m.box((.08, .94, 1.04), (x, .5, 0), 'orange', .01)
        for x in (-.45, .45): m.box((.15, .08, 1.0), (x, .04, 0), 'dark', .01)
        m.box((.4, .2, .01), (0, .6, .505), 'dark', 0)
    with m.prop('gastank'):
        m.ball(.45, (0, .75, 0), 'white', 18); m.torus(.455, .03, (0, .75, 0), 'orange', 20, 5)
        for i in range(4): a = i * 1.5708 + .78; m.rod((.3 * math.cos(a), .5, .3 * math.sin(a)), (.45 * math.cos(a), 0, .45 * math.sin(a)), .025, 'alu', 6)
        m.cyl(.08, .15, (0, 1.25, 0), 'steel', 8)
    with m.prop('beacon'):
        m.rod((0, 0, 0), (0, 1.1, 0), .02, 'alu', 6); m.cyl(.05, .1, (0, 1.15, 0), 'lamp', 8); m.cyl(.06, .03, (0, 1.21, 0), 'dark', 8); m.cyl(.025, .2, (0, .8, 0), 'orange', 6)
    with m.prop('worklight'):
        for i in range(3): a = i * 2.09; m.rod((0, .7, 0), (.45 * math.cos(a), 0, .45 * math.sin(a)), .015, 'dark', 5)
        m.rod((0, .6, 0), (0, 1.9, 0), .02, 'steel', 6)
        with m.at(0, 2.0, 0, rx=20): m.box((.4, .28, .1), (0, 0, 0), 'yellow', .02); m.box((.34, .22, .02), (0, 0, .05), 'lamp', 0)
    return m


ALL = ['clutterkit']
