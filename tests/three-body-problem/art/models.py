"""Furniture, equipment and vehicles modelled in Blender. Props particular to this story are in props.py.
blender -b --factory-startup --python models.py -- [group ...]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from bkit import Model, export, M
from vehicles import car, van, heli, boat_hull, rail, wheel

OUT = os.environ.get('AM_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/three-body-problem/assets'))
REG = {}
G = ['']


def group(g): G[0] = g


def model(name=None, ao=.6):
    def deco(f):
        REG.setdefault(G[0], []).append((name or f.__name__, ao, f)); return f
    return deco


def legs4(m, mat, x, z, h, r=.02, y0=0):
    for sx in (1, -1):
        for sz in (1, -1): m.cyl(mat, (sx * x, y0, sz * z), (sx * x, h, sz * z), r, n=8)


R = random.Random(7)
BOOKS = ['book1', 'book2', 'book3', 'book4', 'book5']

# ================================================================ hand props. Grip at origin.
group('hand')


@model(ao=0)
def pistol(m):
    m.box('gun', (0, .0, 0), (.03, .11, .048), .008, rot=(-14, 0, 0))
    m.box('gun', (0, .075, .055), (.03, .036, .19), .006); m.box('dark', (0, .052, .07), (.026, .016, .15), .004)
    m.tube('gun', [(0, .045, .02), (0, .02, .04), (0, .022, .075), (0, .05, .085)], .004, 5)
    m.cyl('void', (0, .077, .148), (0, .077, .152), .007, n=8)
    m.marks = {'muzzle': [0, .077, .16]}


@model(ao=0)
def phone(m):
    m.box('black', (0, 0, 0), (.075, .15, .018), .006); m.box('screen', (0, .01, .0095), (.06, .11, .002), 0)


@model(ao=0)
def notebook(m):
    m.box('book2', (0, 0, 0), (.11, .16, .015), .003); m.box('paper', (.003, 0, 0), (.106, .152, .011), 0)
    m.cyl('blue', (.07, -.07, 0), (.07, .07, 0), .005, n=6)


@model(ao=0)
def radio(m):
    m.box('black', (0, 0, 0), (.06, .13, .035), .008); m.cyl('rubber', (.018, .06, 0), (.018, .2, 0), .007, .005, 6); m.box('lred', (-.015, .066, 0), (.01, .006, .01), 0)


@model(ao=0)
def axe(m):
    m.limb('red', [(0, -.25, 0), (0, .2, .01), (0, .6, 0)], .018, 8)
    m.extrude('red', [(-.12, .56), (.02, .53), (.14, .49), (.16, .58), (.14, .67), (.02, .63), (-.12, .6)], .03, bevel=.006)
    m.extrude('blade', [(.14, .49), (.165, .58), (.14, .67), (.13, .58)], .012, bevel=.002)


@model(ao=0)
def scope(m):
    m.cyl('dark', (0, -.07, 0), (0, .06, 0), .016, n=10); m.cyl('steel', (0, .08, -.04), (0, .08, .06), .028, .02, 14); m.cyl('lblue', (0, .08, .06), (0, .08, .063), .016, n=12)


@model(ao=0)
def torch(m):
    m.cyl('dark', (0, 0, -.1), (0, 0, .08), .018, n=10); m.cyl('dark', (0, 0, .08), (0, 0, .13), .018, .028, 12); m.cyl('lamp', (0, 0, .13), (0, 0, .133), .024, n=12)


@model(ao=0)
def violin(m):  # body along +y
    out = []
    for t in np.linspace(0, math.tau, 48, endpoint=False):
        y = math.cos(t); w = .105 if y < 0 else .085
        w *= 1 - .38 * math.exp(-((y - .08) / .22) ** 2)
        out.append((math.sin(t) * w * (1.15 - .15 * abs(y)), y * .178))
    m.extrude('varnish', out, .04, plane='xy', bevel=.012, seg=3)
    m.box('ebony', (0, .2, .03), (.03, .27, .012), .003, taper=(.8, 1)); m.box('varnish', (0, .25, .012), (.026, .16, .025), .006)
    m.ball('varnish', (0, .39, .0), (.016, .022, .022), 10); m.box('ebony', (0, -.11, .028), (.035, .1, .01), .003, taper=(1.3, 1))
    m.box('oak', (0, -.03, .035), (.04, .004, .03), 0)
    for s in (1, -1): m.box('void', (s * .035, -.02, .0205), (.006, .07, .002), 0, rot=(0, 0, s * 8))
    for i in range(4): m.cyl('steel', (-.008 + i * .005, -.07, .05), (-.006 + i * .004, .33, .036), .0008, n=3)


@model(ao=0)
def bow(m):
    m.cyl('varnish', (0, -.05, 0), (0, .68, 0), .004, .003, 5); m.box('linen', (0, .32, .012), (.008, .62, .002), 0); m.box('ebony', (0, 0, .008), (.012, .04, .02), .002)


@model(ao=0)
def mug(m):
    m.lathe('porcelain', [(0, 0), (.04, 0), (.042, .1), (.037, .1), (.036, .01), (0, .01)], n=16); m.cyl('leather', (0, .085, 0), (0, .088, 0), .037, n=12)
    m.tube('porcelain', [(.04, .08, 0), (.07, .07, 0), (.07, .035, 0), (.04, .025, 0)], .007, 6)


@model(ao=0)
def folder(m):
    m.box('manila', (0, .006, 0), (.24, .012, .32), .002); m.box('paper', (.01, .007, 0), (.23, .006, .3), 0); m.box('red', (0, .0125, .08), (.14, .001, .03), 0)


@model(ao=0)
def papers(m):
    rr = random.Random(1)
    for i in range(7): m.box('paper', (rr.uniform(-.02, .02), .008 + i * .014, rr.uniform(-.02, .02)), (.21, .013, .29), 0, rot=(0, rr.uniform(-12, 12), 0))


@model(ao=0)
def tablet(m): m.box('black', (0, 0, 0), (.18, .25, .01), .005); m.box('screen', (0, 0, .0055), (.16, .22, .001), 0)


# ================================================================ furniture
group('furn')


@model()
def desk(m):
    m.box('oak', (0, .74, 0), (1.6, .04, .8), .01)
    m.box('grey', (.55, .36, 0), (.42, .7, .7), .01)
    for i in range(3): m.box('alloy2', (.55, .14 + i * .22, .352), (.38, .19, .01), .004); m.box('dark', (.55, .18 + i * .22, .362), (.14, .015, .015), 0)
    m.box('grey', (-.76, .36, 0), (.04, .72, .74), .005); m.box('grey', (0, .5, -.36), (1.5, .4, .02), 0)


@model()
def bigdesk(m):
    m.box('walnut', (0, .76, 0), (2.0, .06, 1.0), .02)
    for s in (1, -1):
        m.box('walnut', (s * .7, .37, 0), (.52, .74, .9), .015)
        for i in range(3): m.box('wood', (s * .7, .15 + i * .22, -.455), (.44, .18, .02), .006); m.ball('brass', (s * .7, .15 + i * .22, -.47), .015, 8)
    m.box('walnut', (0, .42, .42), (1.0, .6, .04), .01); m.box('green', (0, .793, -.1), (.7, .006, .45), 0)


@model()
def officechair(m):
    for i in range(5):
        a = i / 5 * math.tau; m.cyl('dark', (0, .1, 0), (math.cos(a) * .3, .06, math.sin(a) * .3), .02, n=6); m.ball('rubber', (math.cos(a) * .3, .03, math.sin(a) * .3), .03, 8)
    m.cyl('chrome', (0, .1, 0), (0, .42, 0), .025, n=8)
    m.box('cloth', (0, .46, 0), (.5, .08, .48), .035, seg=3); m.box('cloth', (0, .82, -.25), (.46, .56, .07), .03, rot=(-8, 0, 0), seg=3)
    m.tube('dark', [(0, .43, -.1), (0, .45, -.28), (0, .7, -.3)], .02, 6)
    for s in (1, -1): m.tube('dark', [(s * .22, .44, 0), (s * .28, .5, 0), (s * .28, .66, 0)], .015, 6); m.box('trim', (s * .28, .67, .02), (.06, .03, .26), .01)


@model()
def chair(m):
    legs4(m, 'steel', .2, .2, .45, .014); m.box('cloth', (0, .46, 0), (.46, .05, .44), .02); m.box('cloth', (0, .78, -.22), (.44, .26, .04), .015, rot=(-8, 0, 0))
    for s in (1, -1): m.cyl('steel', (s * .2, .45, -.2), (s * .2, .8, -.24), .012, n=6)


@model()
def armchair(m):
    m.box('hide', (0, .25, 0), (1.0, .3, .9), .08, seg=3); m.box('hide', (0, .47, .06), (.66, .18, .74), .08, seg=3)
    m.box('hide', (0, .75, -.36), (1.0, .9, .26), .12, rot=(-10, 0, 0), seg=3)
    for s in (1, -1):
        m.box('hide', (s * .42, .5, 0), (.22, .36, .9), .1, seg=3); m.cyl('hide', (s * .43, .68, -.4), (s * .43, .68, .44), .13, n=14, bevel=.04)
    for i in range(3):
        for j in range(2): m.ball('leather', (-.22 + i * .22, .78 + j * .2, -.215 - j * .035), .018, 6)
    legs4(m, 'walnut', .4, .35, .12, .035)


@model()
def sofa(m):
    m.box('cloth', (0, .24, 0), (2.1, .26, .9), .06, seg=3); m.box('cloth', (0, .62, -.36), (2.1, .62, .22), .09, seg=3)
    for i in range(3): m.box('cloth', (-.6 + i * .6, .44, .08), (.59, .16, .7), .06, seg=3); m.box('cloth', (-.6 + i * .6, .7, -.2), (.56, .4, .16), .07, rot=(-12, 0, 0), seg=3)
    for s in (1, -1): m.box('cloth', (s * 1.0, .42, 0), (.2, .44, .92), .08, seg=3)
    legs4(m, 'walnut', .95, .36, .12, .03)


@model()
def table(m):
    m.box('oak', (0, .74, 0), (1.6, .04, .9), .012); legs4(m, 'dark', .72, .38, .73, .025)


@model()
def longtable(m):
    m.lathe('walnut', [(0, -.025), (1, -.025), (1.01, 0), (1, .025), (0, .025)], (0, 0, 0), n=40)
    ob = m.parts['body'][-1][0]
    for v in ob.data.vertices: v.co = Vector((v.co.x * .8, v.co.y + .75, v.co.z * 2.6))
    for z in (-1.4, 1.4): m.cyl('dark', (0, 0, z), (0, .73, z), .12, .08, 12); m.cyl('dark', (0, 0, z), (0, .03, z), .4, n=16)


@model()
def trestle(m):
    m.box('beige', (0, .74, 0), (1.8, .03, .75), .008)
    for s in (1, -1):
        for z in (1, -1): m.cyl('steel', (s * .8, 0, z * .33), (s * .75, .73, z * .3), .015, n=6)
        m.cyl('steel', (s * .78, .3, -.32), (s * .78, .3, .32), .012, n=6)


@model()
def cabinet(m):
    m.box('grey', (0, .66, 0), (.47, 1.32, .62), .01)
    for i in range(4):
        y = .18 + i * .32; m.box('alloy2', (0, y, .315), (.43, .29, .02), .006); m.box('chrome', (0, y + .03, .335), (.14, .02, .025), .005); m.box('paper', (0, y + .09, .327), (.08, .04, .004), 0)


def shelfcase(m, w, h, d, mat, rows):
    for s in (1, -1): m.box(mat, (s * w / 2, h / 2, 0), (.04, h, d), .005, seg=1)
    m.box(mat, (0, h / 2, -d / 2), (w, h, .02), 0)
    for i in range(rows + 1): m.box(mat, (0, .05 + i * (h - .07) / rows, 0), (w, .03, d), .004, seg=1)


@model()
def bookcase(m):
    shelfcase(m, 1.2, 2.2, .34, 'walnut', 6); rr = random.Random(4)
    for i in range(6):
        x = -.57
        while x < .52:
            w = rr.uniform(.025, .06); h = rr.uniform(.22, .31)
            if rr.random() > .06: m.box(rr.choice(BOOKS), (x + w / 2, .065 + i * .355 + h / 2, .02), (w * .95, h, .22), 0)
            x += w


@model()
def archive(m):  # double-sided archive shelving with boxes
    rr = random.Random(5)
    for x in (-1.5, 0, 1.5):
        for z in (-.4, .4): m.box('dark', (x, 1.3, z), (.05, 2.6, .05), 0)
    for i in range(5):
        y = .1 + i * .6; m.box('grey', (0, y, 0), (3.05, .03, .85), 0)
        if i == 4: break
        x = -1.45
        while x < 1.2:
            w = rr.uniform(.3, .42)
            for z in (-.2, .2):
                if rr.random() < .9:
                    h = rr.uniform(.26, .34); m.box(rr.choice(['card', 'card', 'manila', 'beige']), (x + w / 2, y + .015 + h / 2, z), (w - .03, h, .36), 0, rot=(0, rr.uniform(-4, 4), 0))
                    m.box('paper', (x + w / 2, y + .18, z * 1.91), (.12, .07, .005), 0)
            x += w


@model()
def oldshelf(m):
    shelfcase(m, 1.4, 2.3, .45, 'walnut', 5); rr = random.Random(9)
    for i in range(5):
        x = -.66
        while x < .5:
            w = rr.uniform(.12, .34); h = rr.uniform(.2, .36); y = .065 + i * .446
            m.box(rr.choice(['card', 'manila', 'book5', 'book1', 'beige']), (x + w / 2, y + h / 2, 0), (w - .015, h, .34), 0, rot=(0, 0, rr.uniform(-3, 3)))
            if rr.random() < .5: m.box('paper', (x + w / 2, y + h + .01, .02), (w * .8, .03, .3), 0, rot=(0, rr.uniform(-10, 10), 0))
            x += w


@model()
def monitor(m):
    m.box('black', (0, .3, 0), (.56, .34, .03), .008); m.box('screen', (0, .3, .016), (.53, .31, .002), 0)
    m.box('dark', (0, .1, -.03), (.05, .2, .03), .005); m.box('dark', (0, .008, -.02), (.22, .016, .16), .005)
    m.box('trim', (0, .012, .25), (.42, .02, .14), .005)


@model()
def laptop(m):
    m.box('alloy2', (0, .01, 0), (.34, .018, .24), .005); m.box('trim', (0, .02, -.02), (.3, .003, .12), 0)
    m.box('alloy2', (0, .13, -.14), (.34, .23, .012), .005, rot=(-12, 0, 0)); m.box('screen', (0, .13, -.133), (.31, .2, .002), 0, rot=(-12, 0, 0))


@model()
def crt(m):
    m.box('beige', (0, .2, .05), (.4, .36, .2), .02); m.box('beige', (0, .2, -.15), (.36, .32, .25), .03, rot=(-90, 0, 0), taper=(.6, .6))
    m.box('dimg', (0, .21, .152), (.31, .25, .01), .01); m.box('beige', (0, .02, 0), (.26, .04, .24), .01)


@model()
def desklamp(m):
    m.cyl('brass', (0, 0, 0), (0, .02, 0), .08, n=16); m.tube('brass', [(0, .02, 0), (0, .3, -.05), (0, .42, .08)], .01, 6)
    m.lathe('green', [(.03, .08), (.1, 0), (.095, 0), (.028, .075)], (0, .36, .12), n=16); m.ball('warmlamp', (0, .37, .12), .03, 10)


@model()
def bed(m):
    m.box('walnut', (0, .2, 0), (1.7, .3, 2.15), .02); m.box('walnut', (0, .6, -1.08), (1.8, 1.2, .08), .02)
    m.box('linen', (0, .45, 0), (1.6, .24, 2.05), .08, seg=3)
    m.box('cloth', (0, .56, .35), (1.72, .14, 1.45), .06, seg=3)
    for s in (1, -1): m.box('linen', (s * .4, .63, -.75), (.65, .16, .4), .07, seg=3, rot=(8, s * 4, 0))


@model()
def nightstand(m):
    m.box('walnut', (0, .3, 0), (.5, .6, .42), .01); m.box('wood', (0, .45, .212), (.42, .16, .01), .003); m.ball('brass', (0, .45, .225), .015, 8)
    m.lathe('porcelain', [(0, .6), (.06, .6), (.08, .7), (.03, .82), (.01, .86)], n=14); m.cyl('linen', (0, .84, 0), (0, 1.04, 0), .16, .1, 18)
    m.cyl('warmlamp', (0, .835, 0), (0, .84, 0), .15, n=16)


@model()
def drawers(m):
    m.box('oak', (0, .45, 0), (1.1, .9, .5), .015)
    for i in range(3):
        for s in (1, -1): m.box('wood2', (s * .27, .17 + i * .28, .255), (.5, .24, .02), .006); m.ball('brass', (s * .27, .17 + i * .28, .275), .016, 8)


@model()
def gurney(m):
    m.box('steel', (0, .75, 0), (.7, .05, 1.95), .01); m.box('tarp', (0, .82, 0), (.64, .1, 1.9), .04); m.box('linen', (0, .9, -.7), (.45, .08, .3), .03)
    legs4(m, 'chrome', .3, .85, .75, .018, .1)
    for sx in (1, -1):
        for sz in (1, -1): m.cyl('rubber', (sx * .3 - .02, .07, sz * .85), (sx * .3 + .02, .07, sz * .85), .07, n=10)
        m.cyl('chrome', (sx * .36, 1.0, -.5), (sx * .36, 1.0, .5), .012, n=6)


@model()
def medcab(m):
    m.box('white', (0, .95, 0), (.9, 1.9, .45), .01); m.box('glass', (0, 1.35, .226), (.8, .9, .01), 0); m.box('alloy2', (0, 1.35, .232), (.02, .9, .01), 0)
    for s in (1, -1): m.box('white', (s * .21, .45, .23), (.4, .75, .02), .005); m.box('chrome', (s * .05, .7, .25), (.02, .12, .02), 0)


@model()
def bench3(m):  # waiting room seats
    m.box('steel', (0, .38, 0), (1.8, .05, .08), .01)
    for i in (-1, 0, 1): m.box('cloth', (i * .58, .45, 0), (.5, .06, .46), .02); m.box('cloth', (i * .58, .72, -.24), (.5, .42, .05), .02, rot=(-10, 0, 0))
    for s in (-.7, .7): m.box('steel', (s, .19, 0), (.05, .38, .05), 0); m.box('steel', (s, .02, 0), (.06, .04, .5), 0)


@model()
def kitchen(m):
    m.box('white', (0, .44, 0), (2.4, .88, .6), .01); m.box('dark', (0, .9, .01), (2.44, .04, .64), .01); m.box('white', (0, 1.85, -.12), (2.4, .7, .36), .01)
    for i in range(4):
        x = -.9 + i * .6; m.box('beige', (x, .46, .305), (.57, .76, .02), .005); m.box('beige', (x, 1.85, .065), (.57, .66, .02), .005)
        m.box('chrome', (x + .22, .75, .325), (.015, .12, .02), 0); m.box('chrome', (x + .22, 1.62, .085), (.015, .12, .02), 0)
    m.box('steel', (.4, .922, 0), (.5, .01, .4), 0); m.tube('chrome', [(.4, .92, -.24), (.4, 1.15, -.24), (.4, 1.15, -.08), (.4, 1.1, -.06)], .014, 6)


@model()
def sink(m):
    m.lathe('porcelain', [(0, .7), (.1, .72), (.26, .82), (.28, .88), (.25, .88), (.1, .78), (0, .77)], (0, 0, .05), n=20)
    m.cyl('porcelain', (0, 0, 0), (0, .75, 0), .09, .07, 12); m.tube('chrome', [(0, .88, -.17), (0, 1.0, -.17), (0, 1.0, -.06)], .014, 6)
    m.box('porcelain', (0, .86, -.18), (.5, .06, .14), .02)


@model()
def lockers(m):
    for i in range(5):
        x = -.8 + i * .4; m.box('paint', (x, .95, 0), (.39, 1.9, .45), .008, seg=1)
        for j in range(4): m.box('void', (x, 1.6 + j * .04, .226), (.2, .015, .004), 0)
        m.box('chrome', (x + .13, 1.0, .235), (.02, .1, .02), 0)


@model()
def plant(m):
    m.lathe('clay', [(0, 0), (.14, 0), (.19, .36), (.2, .38), (.17, .38), (0, .34)], n=14); rr = random.Random(3)
    for i in range(14):
        a = i * 2.4; h = rr.uniform(.5, 1.1); d = rr.uniform(.25, .5)
        m.limb('leaf' if i % 2 else 'leaf2', [(0, .35, 0), (math.cos(a) * d * .4, .35 + h * .7, math.sin(a) * d * .4), (math.cos(a) * d, .35 + h, math.sin(a) * d)], [.01, .07, .005], 6, 4, .15)


@model()
def rug(m): m.box('cloth', (0, .006, 0), (2.6, .012, 1.8), .004, seg=1)


@model()
def door(m):  # origin bottom centre, 1.0 x 2.1
    m.box('paint', (0, 1.05, 0), (.96, 2.08, .05), .008, seg=1)
    for s in (1, -1): m.box('dark', (s * .52, 1.07, 0), (.07, 2.14, .16), .008, seg=1); m.box('chrome', (.38, 1.02, s * .05), (.13, .02, .02), .005); m.box('chrome', (.43, 1.02, s * .035), (.03, .05, .03), 0)
    m.box('dark', (0, 2.15, 0), (1.11, .07, .16), .008, seg=1)


@model()
def cot(m):
    m.box('olive', (0, .42, 0), (.7, .04, 1.9), .01)
    for z in (-.8, 0, .8):
        m.cyl('steel', (-.35, 0, z), (.35, .42, z), .012, n=5); m.cyl('steel', (.35, 0, z), (-.35, .42, z), .012, n=5)
    m.rough(m.box('cloth', (.05, .5, .1), (.6, .14, 1.5), .06, seg=4), .02, .3)


@model()
def floorlamp(m):
    m.cyl('dark', (0, 0, 0), (0, .03, 0), .15, n=16); m.cyl('brass', (0, 0, 0), (0, 1.5, 0), .012, n=6); m.cyl('warmlamp', (0, 1.4, 0), (0, 1.68, 0), .22, .15, 18)


@model()
def cafeteria(m):  # serving counter
    m.box('steel', (0, .45, 0), (4, .9, .8), .01); m.box('alloy2', (0, .92, .1), (4.05, .04, 1.0), .01)
    for i in range(6): m.box(['orange', 'leaf2', 'manila', 'red', 'beige', 'wood'][i], (-1.6 + i * .64, .95, 0), (.5, .04, .4), .01)
    m.box('crystal', (0, 1.35, .3), (4, .01, .4), 0, rot=(20, 0, 0))
    for x in (-1.9, 0, 1.9): m.cyl('chrome', (x, .9, .3), (x, 1.35, .3), .015, n=6)


@model()
def tray(m):
    m.box('cloth', (0, .01, 0), (.42, .02, .3), .008, seg=1); m.cyl('porcelain', (-.05, .02, 0), (-.05, .035, 0), .11, n=14); m.ball('manila', (-.05, .05, 0), (.07, .03, .05), 8); m.cyl('white', (.14, .02, .05), (.14, .12, .05), .03, .04, 10)


@model()
def reception(m):
    m.box('walnut', (0, .55, .3), (2.4, 1.1, .12), .02); m.box('white', (0, 1.12, .3), (2.5, .05, .4), .015); m.box('oak', (0, .74, -.1), (2.3, .04, .7), .01)
    for s in (1, -1): m.box('walnut', (s * 1.15, .55, -.1), (.1, 1.1, .8), .01)


# ================================================================ facility
group('lab')


@model()
def bulkhead(m):
    for s in (1, -1): m.box('dark', (s * 1.55, 1.5, -.3), (.3, 3.0, .5), .05)
    m.box('dark', (0, 2.92, -.3), (3.4, .16, .5), .03)
    for s in (1, -1): m.box('yellow', (s * 1.6, 1.5, 0), (.2, 3.0, .3), .03)
    m.box('yellow', (0, 2.95, 0), (3.4, .2, .3), .03)
    m.part('slab', (0, 0, 0))
    m.box('steel', (0, 1.42, .1), (2.9, 2.84, .7), .08)
    for i in range(4): m.box('dark', (0, .5 + i * .62, .46), (2.5, .12, .06), .02)
    m.ring('red', (0, 1.4, .6), .4, .04, 'z'); 
    for i in range(3): m.box('red', (0, 1.4, .6), (.8, .05, .05), 0, rot=(0, 0, i * 60))
    m.part('body'); m.box('black', (2.0, 1.4, .1), (.25, .35, .1), .02); m.box('lgreen', (2.0, 1.48, .155), (.16, .08, .01), 0)


@model()
def rack(m):
    m.box('black', (0, 1.0, 0), (.62, 2.0, .9), .015); rr = random.Random(11)
    for i in range(14):
        y = .2 + i * .125; m.box('dark', (0, y, .455), (.52, .1, .02), 0)
        for j in range(3):
            if rr.random() < .6: m.box(rr.choice(['lgreen', 'lgreen', 'amber', 'lblue']), (-.2 + j * .05 + rr.random() * .2, y, .467), (.02, .015, .005), 0)


@model()
def console(m):
    m.extrude('grey', [(-.4, 0), (.3, 0), (.3, .8), (.45, .9), (.1, 1.1), (-.1, 1.6), (-.4, 1.6)], 1.6, bevel=.03)
    for i in (-1, 0, 1):
        m.box('screen', (i * .5, 1.35, .02), (.42, .34, .02), 0, rot=(-22, 0, 0))
        for j in range(4): m.box(['lred', 'lgreen', 'amber', 'white'][(i + j) % 4], (i * .5 - .15 + j * .1, 1.01, .28), (.06, .03, .06), 0, rot=(30, 0, 0))


@model()
def workbench(m):
    m.box('steel', (0, .9, 0), (2.0, .06, .9), .01); legs4(m, 'dark', .95, .4, .9, .03); m.box('dark', (0, .25, 0), (1.9, .03, .8), 0)
    m.box('grey', (0, 1.4, -.43), (2.0, 1.0, .03), 0); m.box('beige', (-.5, 1.08, -.15), (.45, .3, .35), .02); m.box('dimg', (-.55, 1.1, .03), (.22, .16, .01), 0)
    for i in range(3): m.cyl(['crystal', 'mint', 'pink'][i], (.3 + i * .15, .93, 0), (.3 + i * .15, 1.1, 0), .05, .02, 10)
    m.box('red', (.6, .38, 0), (.5, .22, .3), .02)


@model()
def tank(m):
    m.lathe('steel', [(0, 0), (1.0, 0), (1.1, .3), (1.1, 3.2), (.8, 3.8), (.2, 4.0), (0, 4.0)], n=28)
    for y in (.8, 1.8, 2.8): m.ring('dark', (0, y, 0), 1.11, .04, n=28, k=5)
    m.tube('copper', [(0, 4, 0), (0, 4.6, 0), (1.5, 4.6, 0), (1.6, 0, 0)], .1, 8); m.box('cool', (0, 2.3, 1.1), (.2, .6, .05), 0)


@model()
def gastanks(m):
    m.box('dark', (0, 1.0, -.25), (1.6, .08, .05), 0)
    for i in range(5):
        x = -.6 + i * .3; m.lathe(['green', 'grey', 'blue', 'grey', 'red'][i], [(0, 0), (.12, 0), (.13, .05), (.13, 1.3), (.08, 1.45), (.03, 1.5), (0, 1.5)], (x, 0, 0), n=14); m.cyl('brass', (x, 1.5, 0), (x, 1.6, 0), .025, n=6)


@model()
def switchbox(m):
    m.box('olive', (0, .15, 0), (.6, .3, .4), .03); m.box('dark', (0, .305, 0), (.5, .02, .3), 0); m.cyl('lred', (.1, .3, 0), (.1, .36, 0), .06, n=14)
    m.cyl('steel', (-.12, .3, 0), (-.12, .45, .06), .012, n=6); m.ball('red', (-.12, .46, .065), .03, 8)


@model()
def lorry(m):
    m.box('dark', (0, .8, 0), (1.2, .3, 7.6), .03); m.box('olive', (0, 1.05, -1.1), (2.5, .2, 5.6), .03)
    m.box('olive', (0, 1.9, 2.7), (2.4, 1.7, 1.9), .12, seg=3); m.box('glass', (0, 2.25, 3.66), (2.1, .7, .05), .02)
    m.box('olive', (0, 1.3, 3.9), (2.0, .8, .8), .1); m.box('dark', (0, 1.3, 4.31), (1.3, .5, .04), 0); m.box('dark', (0, .8, 4.35), (2.5, .25, .2), .03)
    for s in (1, -1):
        m.box('glass', (s * 1.21, 2.25, 2.9), (.04, .6, .9), 0)
        for z in (2.9, -1.6, -2.9): m.cyl('rubber', (s * .85, .45, z), (s * 1.25, .45, z), .52, n=18); m.cyl('olive', (s * 1.2, .45, z), (s * 1.27, .45, z), .28, n=10)
    for v in [v for ob, mt in m.parts['body'] if mt == 'rubber' for v in ob.data.vertices]:
        if v.co.y < .08: v.co.y = 0


@model()
def generator(m):
    m.box('yellow', (0, .7, 0), (1.0, 1.1, 2.0), .06); m.box('dark', (0, .1, 0), (1.05, .2, 2.1), .02)
    for i in range(6): m.box('void', (.505, .5 + i * .1, .3), (.01, .05, .9), 0)
    m.cyl('dark', (.2, 1.2, -.6), (.2, 1.7, -.6), .05, n=8)


@model()
def fieldkit(m):
    for i, (x, y, z, s) in enumerate([(0, 0, 0, 1), (.9, 0, .1, .8), (.1, .6, 0, .7)]):
        m.box('olive' if i != 1 else 'grey', (x, y + .3 * s, z), (.8 * s, .6 * s, .6 * s), .04); m.box('dark', (x, y + .3 * s, z + .3 * s), (.5 * s, .05, .03), 0)
    m.box('lgreen', (0, .45, .305), (.1, .04, .01), 0)


@model()
def canopy(m):
    legs4(m, 'steel', 1.6, 1.6, 2.3, .03); m.cyl('canvas', (0, 2.3, 0), (0, 2.9, 0), 2.4, .05, 4, smooth=0)
    ob = m.parts['body'][-1][0]
    for v in ob.data.vertices: x, z = v.co.x, v.co.z; v.co.x, v.co.z = (x - z) * .7071, (x + z) * .7071


@model()
def medkit(m):
    m.box('white', (0, .12, 0), (.6, .24, .4), .03); m.box('red', (0, .245, 0), (.2, .01, .06), 0); m.box('red', (0, .245, 0), (.06, .01, .2), 0); m.box('yellow', (.45, .1, 0), (.16, .2, .16), .02)


@model()
def ycase(m): m.box('red', (0, .1, 0), (.4, .2, .3), .03); m.box('white', (0, .205, .03), (.03, .01, .1), 0); [m.box('white', (s * .03, .205, -.05), (.03, .01, .09), 0, rot=(0, s * 35, 0)) for s in (1, -1)]


@model()
def plinth(m): m.box('concrete', (0, .3, 0), (1.0, .6, 1.0), .03); m.box('dark', (0, .62, 0), (.9, .04, .9), .01)


@model()
def keypad(m): m.box('dark', (0, 0, 0), (.16, .22, .05), .01); [m.box('lgreen' if i == 0 else 'grey', ((i % 3 - 1) * .04, .06 - (i // 3) * .04, .027), (.03, .03, .01), 0) for i in range(12)]


@model()
def rubble(m):
    rr = random.Random(21)
    for i in range(22):
        a = rr.uniform(0, 6.28); d = rr.uniform(0, 2.2); s = rr.uniform(.2, .7) * (1.2 - d / 3)
        m.rock('concrete', (math.cos(a) * d, s * .4 + (2.2 - d) * .3, math.sin(a) * d), (s, s * .6, s * .8), i, 1, .4)
    for i in range(5): m.limb('rust', [(rr.uniform(-1, 1), .3, rr.uniform(-1, 1)), (rr.uniform(-1, 1), 1.2, rr.uniform(-1, 1)), (rr.uniform(-1.5, 1.5), 1.6, rr.uniform(-1.5, 1.5))], .015, 4)


@model()
def projector(m): m.box('white', (0, .06, 0), (.32, .11, .26), .02); m.cyl('cool', (.08, .06, .13), (.08, .06, .14), .035, n=12)


# ================================================================ outdoors & vehicles
group('world')


@model()
def bicycle(m):
    for z in (-.52, .52):
        m.ring('rubber', (0, .34, z), .32, .022, 'x', 28, 6); m.ring('steel', (0, .34, z), .295, .008, 'x', 28, 4)
        for i in range(8): m.box('steel', (0, .34, z), (.004, .58, .004), 0, rot=(i * 22.5, 0, 0))
    F = [((0, .34, -.52), (0, .3, -.05)), ((0, .3, -.05), (0, .85, -.2)), ((0, .34, -.52), (0, .82, -.2)), ((0, .82, -.2), (0, .85, .36)), ((0, .3, -.05), (0, .75, .38)), ((0, .9, .35), (0, .34, .52))]
    for a, b in F: m.cyl('paint', a, b, .018, n=6)
    m.box('leather', (0, .93, -.22), (.14, .05, .26), .02); m.cyl('steel', (0, .85, -.2), (0, .92, -.22), .012, n=6)
    m.tube('chrome', [(-.28, 1.0, .26), (-.15, 1.02, .36), (.15, 1.02, .36), (.28, 1.0, .26)], .012, 6); m.cyl('chrome', (0, .88, .35), (0, 1.02, .36), .014, n=6)


@model()
def parkbench(m):
    for i in range(4): m.box('wood2', (0, .45, -.18 + i * .12), (1.8, .04, .1), .01, seg=1)
    for i in range(3): m.box('wood2', (0, .62 + i * .13, -.26 - i * .03), (1.8, .1, .04), .01, seg=1, rot=(-12, 0, 0))
    for s in (-.75, .75): m.tube('black', [(s, 0, .2), (s, .43, .2), (s, .43, -.22), (s, .95, -.34)], .025, 6); m.cyl('black', (s, 0, -.25), (s, .43, -.2), .025, n=6)


@model()
def gardenchair(m):
    legs4(m, 'white', .22, .22, .42, .015); m.box('cloth', (0, .43, 0), (.48, .04, .46), .01); m.box('cloth', (0, .7, -.24), (.48, .4, .03), .01, rot=(-10, 0, 0))


@model()
def lamp(m):
    m.cyl('dark', (0, 0, 0), (0, 6, 0), .09, .06, 8); m.tube('dark', [(0, 5.9, 0), (0, 6.3, .4), (0, 6.35, 1.3)], .04, 6); m.box('dark', (0, 6.35, 1.5), (.3, .12, .6), .04, seg=1); m.box('warmlamp', (0, 6.28, 1.5), (.22, .03, .5), 0)


@model()
def fence(m):  # 4 m security fence along x
    for x in (-2, 2): m.cyl('steel', (x, 0, 0), (x, 3.2, 0), .05, n=6); m.cyl('steel', (x, 3.2, 0), (x, 3.6, .35), .03, n=5)
    for y in (.1, 1.6, 3.1): m.cyl('steel', (-2, y, 0), (2, y, 0), .02, n=4)
    for i in range(3): m.cyl('dark', (-2, 3.3 + i * .13, .1 + i * .11), (2, 3.3 + i * .13, .1 + i * .11), .008, n=3)
    for i in range(40): m.box('steel', (-1.95 + i * .1, 1.6, 0), (.008, 3.0, .008), 0)


@model()
def booth(m):
    m.box('concrete', (0, .5, 0), (2.4, 1, 2.4), .03); m.box('glass', (0, 1.7, 0), (2.3, 1.4, 2.3), 0); m.box('grey', (0, 2.55, 0), (3, .3, 3), .04)
    for x in (-1.15, 1.15):
        for z in (-1.15, 1.15): m.box('dark', (x, 1.7, z), (.1, 1.4, .1), 0)
    m.box('dark', (1.6, .5, 1), (.3, 1, .3), .03)
    for i in range(8): m.box('red' if i % 2 else 'white', (1.9 + i * .6, 1.0 + i * .25, 1), (.65, .1, .06), 0, rot=(0, 0, 22))


@model()
def busstop(m):
    for x in (-1.5, 1.5): m.box('dark', (x, 1.2, -.6), (.08, 2.4, .08), 0)
    m.box('dark', (0, 2.45, 0), (3.4, .08, 1.6), .02); m.box('glass', (0, 1.3, -.62), (3, 1.9, .03), 0); m.box('steel', (0, .5, -.35), (2.4, .05, .35), .01); m.box('white', (1, 1.4, -.59), (.6, .8, .02), 0)


@model()
def bollard(m): m.cyl('yellow', (0, 0, 0), (0, 1.0, 0), .12, n=10); m.ball('yellow', (0, 1.1, 0), .13, 10); m.cyl('white', (0, .7, 0), (0, .8, 0), .125, n=10)


@model()
def barrel(m): m.lathe('paint', [(0, 0), (.28, 0), (.3, .02), (.3, .3), (.31, .31), (.3, .32), (.3, .6), (.31, .61), (.3, .62), (.3, .9), (.27, .9), (0, .88)], n=16)


@model()
def crate(m):
    m.box('wood2', (0, .5, 0), (.96, .96, .96), .01, seg=1)
    for a in (-.46, .46):
        for b in (-.46, .46): m.box('wood', (a, .5, b), (.1, 1, .1), 0); m.box('wood', (0, .5 + a, b), (1, .1, .1), 0); m.box('wood', (a, .5 + b, 0), (.1, .1, 1), 0)


@model()
def container(m):
    m.box('paint', (0, 1.3, 0), (2.4, 2.56, 6.06), .02, seg=1)
    for i in range(22): m.box('paint', (0, 1.3, -2.8 + i * .265), (2.46, 2.3, .12), 0)
    for x in (-.8, -.3, .3, .8): m.cyl('steel', (x, .1, 3.06), (x, 2.5, 3.06), .025, n=5)


@model()
def dumpster(m): m.box('paint', (0, .7, 0), (1.9, 1.2, 1.2), .04); m.box('black', (0, 1.34, 0), (2, .08, 1.3), .02, rot=(4, 0, 0))


@model()
def lumber(m):
    rr = random.Random(3)
    for i in range(14): m.box('wood2' if i % 2 else 'wood', (rr.uniform(-.3, .3), .05 + (i // 4) * .1, (i % 4) * .25 - .4), (3, .09, .22), 0, rot=(0, rr.uniform(-8, 8), 0))


@model()
def rock(m): m.rock('concrete', (0, .3, 0), (1, .7, .8), 4, 3, .3)


@model()
def telescope(m):
    for i in range(3): a = i * 2.09; m.cyl('wood', (0, 1.2, 0), (math.cos(a) * .5, 0, math.sin(a) * .5), .02, n=6)
    m.cyl('white', (0, 1.2, -.4), (0, 1.5, .6), .07, .09, 14); m.cyl('black', (0, 1.5, .6), (0, 1.52, .66), .1, n=14)


def ambulance(m, L, W, H):
    for s in (1, -1):
        m.box('red', (s * (W / 2 + .005), 1.0, -.6), (.02, .16, 3.6), 0); m.box('red', (s * (W / 2 + .01), 1.5, -.6), (.02, .5, .16), 0); m.box('red', (s * (W / 2 + .01), 1.5, -.6), (.02, .16, .5), 0)
        m.box('glass', (s * (W / 2 + .005), 1.55, .6), (.02, .5, .7), 0)
    m.box('lblue', (-.4, H + .06, L / 2 - 1.5), (.7, .14, .3), .03); m.box('lred', (.4, H + .06, L / 2 - 1.5), (.7, .14, .3), .03)


def santana():  # a boxy black saloon
    L = 4.55
    keys = [(-L / 2, .9, .34, .86), (-L / 2 + .08, .97, .28, .92), (-L / 2 + .4, 1, .24, .94), (0, 1, .22, .93), (L / 2 - .9, 1, .22, .88), (L / 2 - .1, .98, .24, .82), (L / 2, .92, .3, .74)]
    return car('santana', L, 1.75, keys, [(-1.45, .9, .86), (-.95, 1.4, .86), (-.2, 1.42, .86), (.4, 1.4, .86), (.95, .9, .86)], 2.55, .32, paint='gloss', roof='gloss')


VEH = {'car': lambda: car('car'), 'carlo': lambda: car('carlo', lod=0), 'santana': santana, 'van': lambda: van('van', lod=0),
       'ambulance': lambda: van('ambulance', 5.4, 2.1, 2.4, lod=0, extra=ambulance), 'heli': lambda: heli('heli', 'civ')}


def build(g, only=None):
    if g == 'veh': return [f() for n, f in VEH.items() if not only or n in only]
    out = []
    for n, ao, f in REG[g]:
        if only and n not in only: continue
        m = Model(n, ao); f(m); out.append(m)
    return out


import props, glob, importlib
for g, lst in props.REG.items(): REG.setdefault(g, []).extend(lst)
# Remodelled props live in remodel_*.py. Further props live in props_*.py, each with its own REG.
# A model named again replaces the earlier one in its pack.
_dir = os.path.dirname(os.path.abspath(__file__))
for f in sorted(glob.glob(os.path.join(_dir, 'remodel_*.py'))) + sorted(glob.glob(os.path.join(_dir, 'props_*.py'))):
    for g, lst in importlib.import_module(os.path.basename(f)[:-3]).REG.items():
        for entry in lst:
            home = next((h for h, l in REG.items() if any(x[0] == entry[0] for x in l)), g)
            REG[home] = [x for x in REG.get(home, []) if x[0] != entry[0]] + [entry]


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT + '/models', exist_ok=True)
    only = os.environ.get('ONLY')  # ONLY=a,b with AM_OUT builds a few models for a look
    if only:
        for g in args: export(build(g, only.split(',')), f'{OUT}/models/{g}.bin')
        sys.exit(0)
    for g in args or [*REG, 'veh']: export(build(g), f'{OUT}/models/{g}.bin')
    import runpy; runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'index.py'))
