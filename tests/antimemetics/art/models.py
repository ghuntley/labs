"""Key props, furniture, vehicles and creatures modelled in Blender.
blender -b --factory-startup --python models.py -- [group ...]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from bkit import Model, export, M
from vehicles import car, van, heli, boat_hull, rail, wheel

OUT = os.environ.get('AM_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/antimemetics/assets'))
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


@model(ao=.3)
def raygun(m):  # U-7381, points +z
    m.hull('gloss', [(-.55, .03, -.08, .06), (-.4, .045, -.07, .09), (-.1, .05, -.03, .1), (.3, .04, 0, .09), (.55, .025, .02, .07)], 14, 2.6)
    for s in (1, -1):
        m.limb('gloss', [(s * .02, .05, .5), (s * .06, .06, .7), (s * .065, .06, 1.0), (s * .05, .06, 1.15)], [.022, .018, .012, .004], 8)
        m.ball('violet', (s * .05, .06, 1.14), .008, 8)
    rr = random.Random(3)
    for i in range(16):  # asymmetric watchmaker's pipework
        a = rr.uniform(0, 6.28); z0 = rr.uniform(-.6, -.1); L = rr.uniform(.15, .4); o = rr.uniform(.05, .11)
        pts = [(math.cos(a + t * 2) * o * (1 + .3 * math.sin(t * 9 + i)), .02 + math.sin(a + t * 2) * o * .9, z0 + t * L) for t in np.linspace(0, 1, 6)]
        m.limb('gun' if i % 3 else 'chrome', pts, rr.uniform(.006, .013), 6, 3)
    for i in range(5): m.ring('chrome', (.05, .05, -.45 + i * .07), .03 - i * .003, .005, 'x', 16, 5)
    m.ball('violet', (0, .11, .05), (.02, .015, .06), 10)
    m.box('gloss', (0, -.08, -.05), (.035, .13, .05), .01, rot=(-15, 0, 0))
    m.marks = {'muzzle': [0, .06, 1.15]}


@model(ao=0)
def pistol(m):
    m.box('gun', (0, .0, 0), (.03, .11, .048), .008, rot=(-14, 0, 0))
    m.box('gun', (0, .075, .055), (.03, .036, .19), .006); m.box('dark', (0, .052, .07), (.026, .016, .15), .004)
    m.tube('gun', [(0, .045, .02), (0, .02, .04), (0, .022, .075), (0, .05, .085)], .004, 5)
    m.cyl('void', (0, .077, .148), (0, .077, .152), .007, n=8)
    m.marks = {'muzzle': [0, .077, .16]}


@model(ao=0)
def injector(m):  # Class Z
    m.lathe('white', [(0, -.08), (.014, -.08), (.016, -.07), (.016, .05), (.012, .07), (0, .07)], n=16)
    m.cyl('zglow', (0, -.03, 0), (0, .025, 0), .0165, n=16)
    m.lathe('grey', [(0, .06), (.015, .06), (.012, .1), (0, .115)], n=12)
    m.box('black', (0, -.055, .016), (.012, .003, .002), 0); m.box('black', (0, -.065, .016), (.012, .003, .002), 0); m.box('black', (0, -.06, .016), (.014, .003, .002), 0, rot=(0, 0, 40))


@model(ao=0)
def pills(m):
    m.box('steel', (0, 0, 0), (.06, .002, .1), 0)
    for i in range(2):
        for j in range(4): m.cyl('mint', (-.014 + i * .028, 0, -.036 + j * .024), (-.014 + i * .028, .007, -.036 + j * .024), .008, n=6, smooth=0)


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
def knife(m):
    m.box('steel', (0, 0, 0), (.014, .1, .025), .004); m.extrude('blade', [(-.01, .05), (.012, .05), (.012, .11), (-.004, .14)], .003, bevel=.001)


@model(ao=0)
def needle(m): m.cyl('steel', (0, -.05, 0), (0, .3, 0), .003, .001, 6); m.ball('red', (0, -.05, 0), .008, 8)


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


@model(ao=.3)
def drives(m):
    m.box('steel', (0, 0, 0), (.25, .25, .25), .01)
    for i in range(5):
        m.box('black', (0, -.09 + i * .045, .126), (.22, .036, .01), .003); m.box('lgreen', (.09, -.09 + i * .045, .132), (.012, .008, .004), 0)
    for s in (1, -1): m.box('dark', (s * .135, 0, .11), (.02, .25, .03), .003)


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


@model(ao=0)
def keycard(m): m.box('white', (0, 0, 0), (.055, .002, .085), 0); m.box('orange', (0, .0012, 0), (.07, .001, .015), 0, rot=(0, 50, 0))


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
def crtbroken(m):
    rr = random.Random(2)
    m.box('wood', (0, .2, 0), (.6, .4, .45), .03, rot=(0, 20, 12)); m.box('void', (.08, .22, .21), (.4, .28, .02), 0, rot=(0, 20, 12))
    for i in range(26):
        a = rr.uniform(0, 6.28); d = rr.uniform(.3, 1.3); s = rr.uniform(.02, .08)
        m.extrude('crystal' if i % 3 else 'glass', [(0, 0), (s, s * .3), (s * .4, s)], .008, (math.cos(a) * d, .006, abs(math.sin(a)) * d + .2), 'xz', 0, rot=(0, rr.uniform(0, 360), 0))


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
def musicstand(m):
    for i in range(3): a = i * 2.09; m.cyl('black', (0, .3, 0), (math.cos(a) * .25, 0, math.sin(a) * .25), .008, n=5)
    m.cyl('black', (0, .3, 0), (0, 1.05, 0), .01, n=6); m.box('black', (0, 1.15, 0), (.5, .34, .01), 0, rot=(-20, 0, 0)); m.box('paper', (0, 1.15, .01), (.42, .28, .004), 0, rot=(-20, 0, 0))


@model()
def cello(m):
    m.ball('varnish', (0, .45, 0), (.22, .26, .1), 14); m.ball('varnish', (0, .78, 0), (.17, .18, .1), 14); m.box('ebony', (0, 1.0, .08), (.05, .6, .03), .005); m.cyl('steel', (0, 0, 0), (0, .25, 0), .006, n=4)


@model()
def seatrow(m):
    for i in range(6):
        x = -1.5 + i * .6; m.box('velvet', (x, .45, 0), (.52, .12, .48), .04, seg=1); m.box('velvet', (x, .78, -.24), (.52, .62, .1), .04, rot=(-10, 0, 0), seg=1); m.box('walnut', (x + .29, .35, 0), (.05, .7, .5), 0)


@model()
def podium(m): m.box('walnut', (0, .12, 0), (1.1, .24, 1.0), .02); m.tube('brass', [(-.5, .2, -.45), (-.5, 1.1, -.45), (.5, 1.1, -.45), (.5, .2, -.45)], .015, 6)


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
def airlock(m):  # Hix single-person rotating cylinder, 2.6 tall
    m.lathe('alloy', [(0, 0), (.95, 0), (1.0, .08), (1.0, .2), (.9, .25)], n=40); m.lathe('alloy', [(.9, 2.45), (1.0, 2.5), (1.0, 2.75), (.8, 2.95), (0, 3.0)], n=40)
    for i in range(8):
        a = math.radians(50 + i * 37)
        m.box('alloy2', (math.sin(a) * .93, 1.35, math.cos(a) * .93), (.5, 2.25, .1), .03, rot=(0, math.degrees(a), 0))
    m.part('drum', (0, 0, 0))
    rings = []
    for y in (.25, 2.45):
        outer = [(math.sin(a) * .86, y, math.cos(a) * .86) for a in np.linspace(.75, math.tau - .75, 28)]
        inner = [(math.sin(a) * .74, y, math.cos(a) * .74) for a in np.linspace(math.tau - .75, .75, 28)]
        rings.append(outer + inner)
    m.loft('alloy', rings, smooth=40)
    m.box('lgreen', (0, 2.3, -.73), (.5, .04, .02), 0)
    m.part('body')
    m.box('dark', (1.25, 1.3, .55), (.22, .34, .08), .02, rot=(0, 30, 0)); m.box('orange', (1.27, 1.36, .59), (.14, .04, .02), 0, rot=(0, 30, 35)); m.box('lgreen', (1.275, 1.22, .6), (.1, .03, .02), 0, rot=(0, 30, 0))


@model()
def bigairlock(m):  # truck-sized petal door, 7 m
    m.lathe('alloy', [(3.2, -.6), (4.4, -.6), (4.6, 0), (4.4, .6), (3.4, .7), (3.2, .4), (3.2, -.6)], (0, 3.4, 0), 'z', 48)
    for i in range(12):
        a = i / 12 * math.tau; m.box('alloy2', (math.cos(a) * 4.0, 3.4 + math.sin(a) * 4.0, .68), (.5, .3, .2), .05, rot=(0, 0, math.degrees(a)))
        m.box('amber' if i % 3 == 0 else 'dark', (math.cos(a) * 3.5, 3.4 + math.sin(a) * 3.5, .72), (.12, .12, .05), 0)
    m.part('iris', (0, 3.4, 0))
    for i in range(8):
        a0 = i / 8 * math.tau; pts = [(0, 0)] + [(math.cos(a0 + t) * 3.3, math.sin(a0 + t) * 3.3) for t in np.linspace(0, math.tau / 8, 6)]
        m.extrude('alloy' if i % 2 else 'alloy2', pts, .3, (0, 3.4, (i % 2) * .04), 'xy', .04)
    m.cyl('alloy2', (0, 3.4, .1), (0, 3.4, .3), .6, .4, 24)


@model()
def holedlock(m):
    m.lathe('alloy', [(3.2, -.6), (4.4, -.6), (4.6, 0), (4.4, .6), (3.4, .7), (3.2, .4), (3.2, -.6)], (0, 3.4, 0), 'z', 48)
    d = m.cyl('alloy2', (0, 3.4, -.15), (0, 3.4, .15), 3.3, n=40)
    rr = random.Random(8)
    for i in range(8):
        x, y = rr.uniform(-1.1, 1.1), rr.uniform(1.0, 2.8) if i else 1.3
        if i == 0: x = 0
        m.cut(d, m.cyl('dark', (x, y, -1), (x, y, 1), .75, n=20))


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
def warhead(m):  # the wrong machine, sits on a truck bed; origin at base
    m.box('olive', (0, 1.2, 0), (2.4, 2.4, 5.0), .08)
    rr = random.Random(12)
    for i in range(6):
        z = -2.1 + i * .84
        for s in (1, -1): m.box('dark', (s * 1.22, 1.2, z), (.08, 2.2, .12), .02)
    for i in range(10):
        s = rr.choice((1, -1)); y = rr.uniform(.3, 2.1); z = rr.uniform(-2.3, 1)
        m.limb(rr.choice(['copper', 'steel', 'rubber']), [(s * 1.2, y, z), (s * 1.4, y + .2, z + .4), (s * 1.35, y - .1, z + 1.0), (s * 1.2, y + .1, z + 1.3)], rr.uniform(.03, .07), 6)
    for i in range(4):
        m.cyl('steel', (0, 2.4, -1.8 + i * 1.2), (0, 3.0, -1.8 + i * 1.2), .5, .35, 16)
        for j in range(4): m.ring('copper', (0, 2.5 + j * .13, -1.8 + i * 1.2), .52 - j * .03, .04, n=20, k=5)
    m.cyl('void', (0, 1.2, 2.5), (0, 1.2, 2.56), .8, n=24); m.ring('lred', (0, 1.2, 2.56), .8, .04, 'z')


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
def guastone(m):  # 1.07 m worn egg
    o = m.lathe('stone', [(0, 0)] + [(.36 * math.sin(t) * (1.12 - .3 * (1 - math.cos(t)) / 2), .535 - .535 * math.cos(t)) for t in np.linspace(.15, math.pi - .1, 22)] + [(0, 1.07)], n=32, smooth=80)
    m.rough(o, .025, .25)
    for i in range(3): m.ring('bone2', (0, .35 + i * .17, 0), [.375, .385, .35][i], .008, n=32, k=4)


@model()
def cage(m):
    m.box('steel', (0, .02, 0), (.6, .04, .5), .005); m.box('steel', (0, .5, 0), (.6, .03, .5), .005)
    for i in range(7):
        for z in (-.24, .24): m.cyl('steel', (-.29 + i * .0967, 0, z), (-.29 + i * .0967, .5, z), .006, n=4)
    for i in range(1, 5):
        for x in (-.29, .29): m.cyl('steel', (x, 0, -.24 + i * .096), (x, .5, -.24 + i * .096), .006, n=4)


@model()
def scanner(m):
    m.box('white', (0, .5, 0), (1.0, 1.0, 1.6), .05); m.box('void', (0, .75, 0), (.7, .4, 1.62), 0); m.box('rubber', (0, .56, 0), (.7, .04, 2.6), .01); m.box('screen', (.4, 1.25, .5), (.4, .3, .03), .01, rot=(0, 30, 0))


@model()
def trap(m):  # six bulbs on a hacked board
    m.box('alloy2', (0, 0, 0), (1.3, .08, .2), .01); m.box('cool', (0, -.05, 0), (1.2, .03, .1), 0); m.box('green', (.3, -.1, .2), (.5, .02, .35), 0)
    for i in range(6):
        a = i / 6 * math.tau; m.ball('violet', (.3 + math.cos(a) * .15 * (1 + .2 * (i % 2)), -.18, .2 + math.sin(a) * .12), (.035, .06, .035), 10)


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


@model()
def oldbomb(m):  # 1940s device
    m.ball('olive', (0, 1.2, 0), (.75, .75, 1.1), 24)
    for i in range(10):
        a = i / 10 * math.tau; m.limb('copper', [(math.cos(a) * .3, 1.2 + math.sin(a) * .3, 1.0), (math.cos(a + .4) * .82, 1.2 + math.sin(a + .4) * .82, 0), (math.cos(a) * .4, 1.2 + math.sin(a) * .4, -.95)], .025, 6)
    for i in range(4): m.box('olive', (0, 1.2, -1.3), (1.4 if i % 2 else .04, .04 if i % 2 else 1.4, .6), 0, rot=(0, 0, 45 * (i // 2)))
    for z in (-.5, .5): m.box('wood', (0, .3, z), (1.2, .6, .15), .02)


@model()
def pendulum(m):
    m.part('swing', (0, 6, 0)); m.cyl('steel', (0, 6, 0), (0, .8, 0), .006, n=4); m.rock('concrete', (0, .65, 0), (.2, .17, .18), 3, 2)
    m.part('body'); m.ring('brass', (0, .02, 0), 1.4, .03, n=40, k=4)
    for i in range(12): a = i / 12 * math.tau; m.box('white', (math.cos(a) * 1.4, .03, math.sin(a) * 1.4), (.2, .02, .03), 0, rot=(0, -math.degrees(a), 0))


@model()
def amplifier(m):  # the irreality amplifier, ~40 m across, stage at origin
    m.lathe('alloy2', [(0, 0), (7, 0), (7, .5), (6.5, .8), (0, .8)], n=48); m.ring('cool', (0, .82, 0), 6.2, .08, n=48, k=4); m.ring('cool', (0, .82, 0), 3, .05, n=40, k=4)
    for i in range(10):
        a = i / 10 * math.tau; c, s = math.cos(a), math.sin(a); P = lambda r, y, o=0: (c * r - s * o, y, s * r + c * o)
        m.limb('steel', [P(18, 0), P(17, 10), P(12, 20), P(5, 25)], [1.1, .9, .7, .5], 10)
        m.limb('copper', [P(20, 0, 1.5), P(19, 9, 1.5), P(13, 18, 1.2), P(6, 23, .6)], .35, 8)
        m.cyl('dark', P(9, .8), P(13, 9), .45, n=10); m.cyl('chrome', P(9, .8), P(11, 5), .55, n=10)
        m.box('alloy', P(18, 2), (4, 4, 4), .3, rot=(0, -math.degrees(a), 0))
        m.cyl('dark', P(14, 12), P(12.5, 11), 2.2, .4, 20); m.ball('cool', P(13.6, 11.8), .4, 8)
    for y, r in ((10, 17), (20, 12), (25, 5)): m.ring('alloy2', (0, y, 0), r, .6, n=48)
    m.part('halo', (0, 16, 0))
    for k, r in enumerate((4.5, 3.6, 2.7)):
        m.lathe('brass' if k % 2 else 'chrome', [(r + .15 * math.cos(t), .15 * math.sin(t)) for t in np.linspace(0, math.tau, 7)], (0, 16, 0), n=48, rot=(60 * k + 20, 40 * k, 0), smooth=80)
    m.ball('cool', (0, 16, 0), .9, 16)
    m.part('body'); m.cyl('dark', (0, 25, 0), (0, 34, 0), 3, 5, 24); m.cyl('alloy', (0, 21, 0), (0, 25, 0), .5, 3, 24)


@model()
def autofac(m):
    o = m.box('bluestone', (0, 3.5, 0), (2.6, 7, 1.6), .25, seg=2, taper=(.8, .85)); m.box('cool', (0, 3.5, .78), (.12, 5, .1), 0, rot=(-1, 0, 0)); m.box('dark', (0, .3, 0), (3.2, .6, 2.2), .1)


@model()
def gantry(m):  # yellow crane over a shaft
    for s in (1, -1):
        for z in (-4, 4): m.box('yellow', (s * 18, 8, z), (1.2, 16, 1.2), .1)
        m.box('yellow', (s * 18, 1, 0), (1.4, 1.4, 10), .1)
    for z in (-4, 4): m.box('yellow', (0, 16.5, z), (38, 2, 1.4), .1)
    m.box('dark', (4, 18, 0), (5, 2, 10), .1); m.cyl('dark', (4, 17, 0), (4, 4, 0), .08, n=5); m.box('yellow', (4, 3.5, 0), (1.5, 1.2, 1), .1)


# ================================================================ creatures
group('beasts')


@model(ao=.4)
def walker(m):
    """Cryptomorpha gigantes, 100 units tall, facing +z. Legs are separate parts."""
    m.blob('hide', [((0, 62, 6), (6, 7, 9)), ((0, 61, -4), (5.5, 6, 9)), ((0, 60, -12), (4.5, 5, 6)), ((0, 66, 12), (4, 5, 5))], 1.2, 2500)
    for i in range(9): m.limb('hide', [(0, 66 - abs(i - 3) * .4, 10 - i * 2.8), (0, 71 - abs(i - 3) * .7, 9 - i * 3)], [1.0, .1], 6, 2)
    m.limb('hide', [(0, 60, -15), (0, 56, -26), (2, 46, -36), (5, 34, -42)], [3, 1.8, .9, .1], 8)
    m.part('neck', (0, 66, 12))
    m.limb('hide', [(0, 64, 10), (0, 74, 17), (0, 86, 20), (0, 95, 23), (0, 99, 27)], [4.2, 2.8, 2.0, 1.7, 1.8], 12, 5)
    m.part('head', (0, 99, 27))
    m.blob('hide', [((0, 100, 28), (2.6, 2.6, 3.5)), ((0, 99.3, 33), (1.7, 1.5, 4)), ((0, 98.8, 37), (1.3, 1.0, 1.8))], .5, 1200)
    for s in (1, -1):
        m.ball('eye', (s * 2.3, 100.8, 29.5), .55, 10)
        m.limb('bone', [(s * 1.2, 102, 27), (s * 2.5, 106, 24), (s * 3, 108, 20)], [.6, .35, .05], 6)
        for i in range(3): m.limb('hide', [(s * 1.2, 98, 31 + i * 2), (s * 2, 93 - i, 31 + i * 2.5), (s * 2.4, 88 - i * 2, 30 + i * 3)], [.3, .2, .03], 5)
    for n, x, z in (('fl', 4.5, 8), ('fr', -4.5, 8), ('bl', 4, -10), ('br', -4, -10)):
        m.part(n, (x, 60, z)); k = 3 if z > 0 else -4; sx = 1 if x > 0 else -1
        m.limb('hide', [(x * .8, 62, z), (x * 1.5, 46, z + k * .5), (x * 1.9, 30, z + k), (x * 2.1, 14, z + k * .3), (x * 2.2, 2, z)], [3.4, 2.0, 1.5, 1.0, 1.3], 10, 4)
        m.ball('hide', (x * 1.9, 30, z + k), 2.0, 10)
        m.lathe('hide', [(0, 2.5), (1.5, 2.6), (4, 1.2), (7.5, .3), (8, 0), (0, 0)], (x * 2.2, 0, z), n=20, smooth=80)


@model(ao=.4)
def spider(m):
    """Metaspider, about 10 units tall, 16 across."""
    m.blob('chitin', [((0, 6, 1.5), (1.8, 1.4, 2.2)), ((0, 7.2, -3), (2.8, 2.6, 3.6)), ((0, 6.3, -.6), (.8, .8, 1))], .35, 2500)
    rr = random.Random(5)
    for i in range(14):
        a = rr.uniform(-1.2, 1.2); e = rr.uniform(-.3, .9); r = rr.uniform(.12, .34)
        m.ball('eyeglow' if i % 4 else 'bone', (math.sin(a) * 1.6, 6.2 + e * 1.2, 1.8 + math.cos(a) * 1.9), r, 8)
    for s in (1, -1):
        m.limb('chitin2', [(s * .6, 5.4, 3.3), (s * .9, 4.4, 4.2), (s * .3, 3.4, 4.0)], [.35, .25, .03], 6)
        m.limb('chitin', [(s * 1.1, 5.6, 3), (s * 2, 5.5, 4.6), (s * 1.8, 4, 5.4)], [.25, .2, .08], 6)
    for i in range(12):
        a = rr.uniform(0, 6.28); m.limb('chitin2', [(math.cos(a) * 2, 8.5, -3 + math.sin(a) * 2.5), (math.cos(a) * 2.8, 10.3, -3.5 + math.sin(a) * 3)], [.25, .02], 5, 2)
    for i in range(8):
        s = 1 if i < 4 else -1; j = i % 4; a = math.radians(-50 + j * 33)
        d = Vector((s * math.cos(a), 0, -math.sin(a))); b = Vector((s * 1.3, 6, 2.4 - j * .8))
        m.part(f'l{i}', tuple(b))
        k1 = b + d * 3.5 + Vector((0, 4.5, 0)); k2 = b + d * 6.5 + Vector((0, 2.5, 0)); k3 = b + d * 8 + Vector((0, -6, 0))
        m.limb('chitin', [b, k1], [.45, .35], 8, 2); m.limb('chitin', [k1, k2], [.35, .25], 8, 2); m.limb('chitin2', [k2, k3], [.27, .03], 8, 2)
        m.ball('chitin2', k1, .45, 8); m.ball('chitin2', k2, .33, 8)


@model(ao=.3)
def spire(m):
    """A pillar of spiders / thread-thin giant, 100 tall."""
    rr = random.Random(6)
    for i in range(7):
        a = i / 7 * math.tau; c, s = math.cos(a), math.sin(a); h = rr.uniform(55, 80)
        m.limb('chitin', [(c * 14, 0, s * 14), (c * 9, h * .45, s * 9), (c * 11, h * .8, s * 11), (c * 2, h, s * 2)], [.3, .9, 1.1, 1.4], 6, 5)
    m.limb('chitin', [(0, 45, 0), (1.5, 65, 0), (-1, 82, 1), (0, 96, 3)], [.8, 2.6, 2.0, 1.2], 8, 5)
    for i in range(26):
        y = rr.uniform(55, 95); a = rr.uniform(0, 6.28); c, s = math.cos(a), math.sin(a); L = rr.uniform(5, 13)
        m.limb('chitin2', [(0, y, 1), (c * L * .6, y + 4, 1 + s * L * .6), (c * L, y - 3, 1 + s * L)], [.5, .35, .05], 5, 2)
    m.part('head', (0, 96, 3))
    m.blob('chitin', [((0, 98, 5), (5, 3.5, 4)), ((0, 96, 8), (3, 2.5, 2.5))], .8, 900)
    for i in range(22):
        a = rr.uniform(-1.4, 1.4); e = rr.uniform(-.8, .8)
        m.ball('eyeglow' if i % 3 else 'bone', (math.sin(a) * 4.6, 97.5 + e * 3, 5.5 + math.cos(a) * 4.3), rr.uniform(.3, .8), 6)
    for s in (1, -1):
        for i in range(3): m.limb('chitin', [(s * 2, 95, 8), (s * (4 + i), 91, 11), (s * (1 + i), 87 - i, 11)], [.6, .4, .05], 5)


@model(ao=0)
def spiderling(m):
    m.ball('chitin', (0, .05, -.04), (.05, .04, .06), 8); m.ball('chitin2', (0, .045, .03), .03, 6)
    for i in range(8):
        s = 1 if i < 4 else -1; z = .05 - (i % 4) * .025
        m.tube('chitin', [(s * .02, .05, z * .5), (s * .07, .09, z * 1.6), (s * .11, 0, z * 2.4)], .006, 3)


@model(ao=0)
def spiderleg(m):  # erupts upward, 3 m
    m.limb('chitin', [(0, 0, 0), (.2, 1.2, .1), (.5, 2.2, 0)], [.09, .08, .07], 8); m.ball('chitin2', (.5, 2.2, 0), .1, 8); m.limb('chitin2', [(.5, 2.2, 0), (1.2, 2.6, .1), (1.9, 1.8, .2)], [.07, .05, .005], 8)


def germeye(m, c, r):
    """One oversized eye with four pupils, sunk in a ring of hide."""
    c = Vector(c); m.ball('sclera', c, r, 20)
    m.ball('iris', c + Vector((0, 0, r * .62)), (r * .74, r * .74, r * .42), 18)
    for i in range(4):
        a = math.tau * (i + .5) / 4; o = Vector((math.cos(a) * r * .3, math.sin(a) * r * .3, r * .99))
        m.ball('eye', c + o, (r * .13, r * .17, r * .08), 8)
    m.ring('germ2', c + Vector((0, 0, r * .55)), r * .9, r * .2, 'z', 20, 8)


@model(ao=.6)
def germ(m):  # worn over a head like a mask; origin between the wearer's eyes
    rr = random.Random(5)
    C = Vector((0, .005, -.07)); RAD = Vector((.1, .128, .128))
    def on(az, el, k=1.0): return C + Vector((math.sin(az) * math.cos(el) * RAD.x, math.sin(el) * RAD.y, math.cos(az) * math.cos(el) * RAD.z)) * k
    els = [((0, .02, -.07), (.1, .122, .122)), ((0, -.005, .015), (.075, .062, .05)), ((0, -.075, .0), (.055, .048, .052)), ((.06, -.05, -.04), (.04, .05, .06)), ((-.06, -.05, -.04), (.04, .05, .06)), ((0, -.01, -.14), (.07, .08, .065)), ((-.032, .008, .035), .038), ((0, -.09, -.12), (.05, .055, .05))]
    m.rough(m.blob('germ', els, .012, 2600), .005, .035)
    germeye(m, (-.033, .01, .058), .036)
    # tendrils radiate from the eye, wrap crown and chin, and gather at the nape
    for i in range(12):
        th = (i + .3) / 12 * math.tau; s = 1 if math.cos(th) > 0 else -1
        el0 = .08 + math.sin(th) * .3; az0 = -.35 + math.cos(th) * .3
        top = math.sin(th)
        w = rr.uniform(-.12, .12)
        if top > .3:
            pts = [on(az0, el0, .98), on(az0 + s * .5 + w, .75, 1.0), on(s * 1.9 + w, .95 - (i % 3) * .15, 1.0), on(s * 2.8, .35, 1.02), Vector((s * .02, -.13, -.16))]
        elif top > -.4:
            pts = [on(az0, el0, 1.0), on(s * .8, el0 + w, 1.02), on(s * 1.6, el0 - .1 + w, 1.03), on(s * 2.5, el0 - .4, 1.03), Vector((s * .015, -.16, -.155))]
        else:
            pts = [on(az0, el0, 1.02), Vector((s * .05, -.075 + w * .1, .05)), Vector((s * .085, -.09 + w * .1, -.02)), Vector((s * .07, -.105, -.1)), Vector((s * .01, -.17 - (i % 3) * .015, -.15))]
        r0 = rr.uniform(.009, .014)
        m.limb('germ2' if i % 3 == 0 else 'germ', pts, [r0 * .8, r0, r0, r0 * .8, .003], 6, 4, flat=.7)
    for j in range(5): m.ball('germ2', (0, -.12 - j * .022, -.152 - j * .004), (.018 - j * .002, .012, .012), 8)


@model(ao=.5)
def germfree(m):
    m.rough(m.blob('germ', [((0, .11, 0), (.11, .08, .14)), ((0, .12, -.12), (.08, .07, .1)), ((.05, .13, -.06), .05), ((-.05, .13, -.06), .05)], .015, 1600), .008, .04)
    germeye(m, (0, .14, .125), .042)
    for i in range(10):
        a = (i + .5) / 10 * math.tau; c, s = math.cos(a), math.sin(a); L = .42 if i in (2, 7) else .3
        w = .06 if i % 2 else -.06
        m.limb('germ2' if i % 3 == 0 else 'germ', [(c * .07, .1, s * .09), (c * L * .4 + s * w, .09, s * L * .4 - c * w), (c * L * .75 - s * w, .03, s * L * .75 + c * w), (c * L + s * w, .012, s * L)], [.026, .02, .012, .003], 7, 4)


def finger(m, base, d, L, r, curl, mat='flesh'):
    d = Vector(d).normalized(); side = d.cross(Vector((0, 1, 0)))
    if side.length < .1: side = Vector((1, 0, 0))
    side.normalize(); up = side.cross(d); b = Vector(base)
    p1 = b + d * L * .4; p2 = p1 + (d + up * curl).normalized() * L * .33; d3 = (d + up * curl * 2.2).normalized(); p3 = p2 + d3 * L * .27
    m.limb(mat, [b, p1, p2, p3], [r, r * .95, r * .85, r * .6], 6, 2); m.ball('nail', p3 - d3 * r * .3 + up * r * .3, r * .55, 6)


@model(ao=.3)
def mass(m):  # U-8051, restrained: a pale heaving mound of grasping digits. 3 m wide.
    rr = random.Random(13)
    m.blob('flesh2', [((rr.uniform(-.8, .8), rr.uniform(.5, 1.5), rr.uniform(-.5, .4)), rr.uniform(.6, .8)) for _ in range(14)] + [((0, 1, 0), (1.1, 1.0, .9))], .2, 1500)
    for i in range(170):
        a = rr.uniform(0, 6.28); e = rr.uniform(-.5, 1.4); d = Vector((math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)))
        finger(m, Vector((0, 1.0, -.05)) + Vector((d.x * 1.15, d.y * 1.0, d.z * .95)), d, rr.uniform(.3, .6), rr.uniform(.045, .075), rr.uniform(.2, .7), 'flesh' if i % 3 else 'flesh2')


@model(ao=.3)
def growth(m):  # wall growth blocking a stair, 2 m
    rr = random.Random(14)
    m.blob('flesh2', [((x, y, 0), (rr.uniform(.3, .45), rr.uniform(.3, .45), .3)) for x in np.linspace(-.9, .9, 5) for y in np.linspace(.1, 2.1, 6) if rr.random() < .8], .15, 1200)
    for i in range(110):
        finger(m, (rr.uniform(-1.1, 1.1), rr.uniform(.05, 2.3), .15), (rr.uniform(-.6, .6), rr.uniform(-.4, .6), 1), rr.uniform(.2, .42), .035, rr.uniform(.2, .8), 'flesh' if i % 3 else 'flesh2')


@model(ao=0)
def crawler(m): finger(m, (0, .02, -.06), (0, .1, 1), .13, .018, -.25)


@model(ao=.4)
def skull(m):  # 45 long, 16 wide, 15 tall; snout +z
    o = m.blob('bone', [((0, 8, -12), (8, 7, 10)), ((0, 7, 0), (6, 5.5, 9)), ((0, 5, 11), (4, 3.6, 9)), ((0, 4, 19), (3, 2.6, 4)),
                        ((7.5, 9, -6), (4, 4, 4.5), True), ((-7.5, 9, -6), (4, 4, 4.5), True), ((0, 8.5, 12), (1.6, 2, 4), True),
                        ((5, 6, 5), (2, 2, 3.5), True), ((-5, 6, 5), (2, 2, 3.5), True)], 1.0, 5000)
    for s in (1, -1):
        m.ball('void', (s * 5.2, 9, -6), (1.5, 3.2, 3.6), 12)
        m.limb('bone2', [(s * 6, 3, -14), (s * 6.5, 1.2, 0), (s * 3.5, 1, 14), (0, 1.2, 21)], [1.4, 1.1, .8, .7], 8)
        m.limb('bone', [(s * 4, 13, -16), (s * 8, 20, -22), (s * 9, 24, -30)], [1.8, 1.1, .1], 8)
        for i in range(9): m.cyl('bone', (s * (4.6 - i * .25), 3.6 - i * .1, 2 + i * 2), (s * (4.5 - i * .25), 1.8, 2.3 + i * 2), .45, .05, 6)


@model(ao=.3)
def longbone(m):  # 100 long lying on z
    m.limb('bone', [(0, 4, -46), (0, 4.5, -20), (1, 4, 10), (0, 4, 46)], [5, 3, 2.8, 5], 14, 5)
    for z in (-47, 47):
        for s in (1, -1): m.ball('bone', (s * 3, 4.5, z), (4.5, 4.5, 5), 14)


@model(ao=.3)
def rib(m): m.limb('bone', [(0, 0, 0), (6, 14, 0), (6, 28, 2), (-2, 38, 4), (-12, 42, 5)], [1.6, 1.4, 1.2, .9, .3], 8, 5, .6)


@model(ao=.2)
def heron(m):
    m.ball('heron', (0, 0, 0), (.12, .12, .35), 10); m.limb('linen', [(0, 0, .3), (0, .08, .42), (0, .05, .55)], .04, 6); m.cyl('yellow', (0, .05, .55), (0, .03, .75), .025, .002, 6)
    m.cyl('bark', (-.4, .02, .68), (.4, .04, .72), .012, n=4)
    for s, n in ((1, 'wl'), (-1, 'wr')):
        m.part(n, (s * .08, .05, 0)); m.limb('heron', [(s * .08, .05, 0), (s * .5, .1, .05), (s * 1.0, .05, -.1)], [.16, .17, .04], 6, 3, .12)


@model(ao=0)
def entity(m):
    """U-3125: a fivefold grasping hand around a pentagonal mouth. Radius ~10, facing +z."""
    def branch(p, d, L, r, depth, n=0):
        side = d.cross(Vector((0, 0, 1))).normalized(); q = p + d * L
        mid = p + d * L * .5 + Vector((0, 0, L * .18))
        m.limb('chitin' if depth > 1 else 'chitin2', [p, mid, q + Vector((0, 0, L * .25))], [r, r * .8, r * .55], 8 if depth > 1 else 5, 3 if depth > 1 else 1)
        e = q + Vector((0, 0, L * .25))
        if depth > 1: m.ball('chitin2', e, r * .75, 8)
        if depth == 0: m.ball('eyeglow', e, r * .9, 6); return
        for k in (-1, 1): branch(e, (d + side * k * .55).normalized(), L * .62, r * .6, depth - 1)
    for i in range(5):
        a = i / 5 * math.tau + math.pi / 2; d = Vector((math.cos(a), math.sin(a), 0))
        branch(d * 2.2, d, 4.2, .9, 3)
        m.limb('lgreen', [d * 2.4 + Vector((0, 0, .9)), d * 4.3 + Vector((0, 0, 1.5)), d * 6.2 + Vector((0, 0, 1.6))], .08, 4)
    m.lathe('chitin', [(1.6, -.5), (2.0, .6), (3.0, .5), (3.4, -.4), (2.5, -1.5), (1.6, -.5)], (0, 0, 0), 'z', 5, smooth=30)
    m.cyl('eyeglow', (0, 0, -1.2), (0, 0, -1.0), 1.9, n=5, smooth=0)
    for i in range(20):
        a = i / 20 * math.tau; m.cyl('bone', (math.cos(a) * 2, math.sin(a) * 2, .4), (math.cos(a) * 1.1, math.sin(a) * 1.1, .9), .16, .01, 5)


# ================================================================ outdoors & vehicles
group('world')


@model()
def sailboat(m):
    top = boat_hull(m, 'white', 9, 3.0, .7, .8, .25, deck='oak', transom=.75)
    m.hull('white', [(.2, .9, .8, 1.3), (1.8, .85, .82, 1.3), (2.8, .5, .9, 1.0)], 12, 4)
    for s in (1, -1): m.box('glass', (s * .88, 1.1, 1.0), (.04, .16, 1.0), 0); m.box('oak', (s * 1.0, .95, -2.2), (.4, .3, 2.6), .03)
    m.cyl('steel', (0, .8, 1.2), (0, 11, 1.2), .08, .05, 10)
    m.part('boom', (0, 2.6, 1.2)); m.cyl('steel', (0, 2.6, 1.2), (0, 2.6, -2.8), .06, n=8)
    m.limb('sail', [(0, 2.75, 1.1), (0, 2.78, -.8), (0, 2.72, -2.7)], [.16, .15, .08], 8); m.part('body')
    for p in ((0, 1.0, 4.4), (1.4, .8, .6), (-1.4, .8, .6), (0, .8, -4.4)): m.cyl('steel', (0, 10.8, 1.2), p, .008, n=3)
    rail(m, top[2:], .6, 3)
    m.box('tarp', (0, .86, -2.0), (.8, .08, 1.9), .03)


@model()
def ferry(m):
    boat_hull(m, 'navy', 30, 8, 1.5, 2, .2, deck='grey', transom=.9); m.box('white', (0, 3.4, -1), (6.5, 2.6, 20), .3); m.box('glass', (0, 3.7, -1), (6.6, 1, 18), .1); m.box('white', (0, 5.6, 2), (4, 2, 6), .2); m.box('red', (0, 6, -6), (1.5, 3, 2), .2)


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
def bbq(m):
    m.lathe('black', [(0, .7), (.2, .74), (.3, .9), (.29, .92), (0, .9)], n=18); m.cyl('hot', (0, .9, 0), (0, .915, 0), .26, n=14)
    for i in range(3): a = i * 2.09; m.cyl('steel', (math.cos(a) * .15, .75, math.sin(a) * .15), (math.cos(a) * .28, 0, math.sin(a) * .28), .012, n=5)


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
def sarcophagus(m):  # 200 x 120 x 300 windowless mass
    m.box('basalt', (0, 50, 0), (200, 100, 300), 4, taper=(.85, .9)); m.box('basalt', (0, 115, 0), (130, 40, 220), 3, taper=(.8, .85)); m.box('concrete', (0, 8, 0), (230, 16, 330), 2)
    for i in range(15):
        z = -140 + i * 20
        for s in (1, -1): m.box('concrete', (s * 100, 45, z), (10, 95, 6), 1, seg=1, rot=(0, 0, s * 8))
    for i in range(9): m.box('concrete', (-80 + i * 20, 45, 150), (6, 95, 10), 1, seg=1, rot=(-8, 0, 0))
    m.box('void', (0, 22, 152), (24, 44, 8), 0); m.box('eyeglow', (0, 45, 156.5), (26, 1.5, 1), 0)
    for i in range(6): m.cyl('dark', (-50 + i * 20, 130, -60 + (i % 3) * 60), (-50 + i * 20, 175 + (i % 2) * 20, -60 + (i % 3) * 60), 5, 3, 8)


@model()
def telescope(m):
    for i in range(3): a = i * 2.09; m.cyl('wood', (0, 1.2, 0), (math.cos(a) * .5, 0, math.sin(a) * .5), .02, n=6)
    m.cyl('white', (0, 1.2, -.4), (0, 1.5, .6), .07, .09, 14); m.cyl('black', (0, 1.5, .6), (0, 1.52, .66), .1, n=14)


@model()
def dish(m):  # field generator
    m.box('olive', (0, .4, 0), (1, .8, .8), .04); m.cyl('steel', (0, .8, 0), (0, 1.8, 0), .06, n=8)
    m.lathe('white', [(0, 0), (.4, .08), (.8, .3), (1.0, .5), (.98, .52), (.78, .33), (.4, .12), (0, .04)], (0, 1.9, 0), n=24, rot=(70, 0, 0))
    m.cyl('steel', (0, 1.9, 0), (0, 2.15, .7), .02, n=5); m.ball('lred', (0, 2.15, .7), .06, 8)


def limo():
    L = 7.4
    keys = [(-L / 2, .86, .32, .8), (-L / 2 + .12, .95, .26, .92), (-L / 2 + .5, 1, .22, .97), (0, 1, .2, .95), (L / 2 - .9, 1, .2, .88), (L / 2 - .25, .96, .22, .78), (L / 2, .84, .28, .64)]
    return car('limo', L, 1.95, keys, [(-2.95, .92, .84), (-2.3, 1.45, .86), (0, 1.48, .86), (1.75, 1.44, .86), (2.45, .9, .86)], 5.4, paint='gloss', roof='gloss')


VEH = {'car': lambda: car('car'), 'carlo': lambda: car('carlo', lod=0), 'limo': limo, 'van': lambda: van('van', lod=0), 'heli': lambda: heli('heli', 'civ')}


def build(g):
    if g == 'veh': return [f() for f in VEH.values()]
    out = []
    for n, ao, f in REG[g]:
        m = Model(n, ao); f(m); out.append(m)
    return out


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT + '/models', exist_ok=True)
    for g in args or [*REG, 'veh']: export(build(g), f'{OUT}/models/{g}.bin')
    import runpy; runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'index.py'))
