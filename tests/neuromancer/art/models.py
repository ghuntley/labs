# blender -b --python models.py [-- name ...]
# Hero assets modelled in Blender for Neuromancer.
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from kit import Model, Mat, save_pack, ROOT

pi, sin, cos, tau = math.pi, math.sin, math.cos, math.tau
REG = {}
def model(f): REG[f.__name__] = f; return f

STEEL = Mat('#8a8e94', .35, 1); CHROME = Mat('#d8dce2', .12, 1); DARK = Mat('#1c1d20', .5, .3); BLACK = Mat('#0e0e10', .6)
BRASS = Mat('#b08a48', .3, 1); GOLD = Mat('#d4a94a', .22, 1); BRONZE = Mat('#8a6038', .38, 1); WHITE = Mat('#d8d8d4', .4)
RUBBER = Mat('#151515', .85); GUN = Mat('#3a3d42', .4, .8)

# ------------------------------------------------------------------ hardware
@model
def deck():
    """Ono-Sendai Cyberspace 7."""
    m = Model('deck')
    m.mat('#2a2c30', .35, .6).prism([(-.16, 0), (.16, 0), (.16, .025), (.10, .045), (-.16, .06)], .46, 'x', bev=.006, seg=2)
    m.mat('#b8bcc2', .3, 1).box(0, .012, 0, .47, .008, .325, .002)
    m.push(0, .052, -.02, rx=.057)
    m.mat(BLACK).box(-.02, 0, .02, .36, .006, .17)
    for r in range(5):
        for c in range(14):
            m.mat('#c8c4b8' if (r + c) % 9 else '#d0602a', .5).box(-.185 + c * .0255, .006, -.045 + r * .03, .021, .01, .025, .002)
    m.mat('#101418', .1, .5).box(-.06, .004, -.105, .26, .006, .05)
    for i in range(8): m.mat('#40e0ff' if i % 3 else '#ff4060', .3, 0, 3).box(-.17 + i * .03, .008, -.105, .02, .003, .008 + (i % 4) * .008)
    m.mat(CHROME).cyl(.17, .008, -.1, .016, .016, 16)
    for i in range(12): a = i / 12 * tau; m.box(.17 + cos(a) * .016, .008, -.1 + sin(a) * .016, .004, .016, .004)
    m.mat('#ff3020', .3, 0, 4).cyl(.12, .006, -.1, .006, .006, 8)
    m.pop()
    for i in range(6): m.mat(GUN).box(-.15 + i * .06, .03, -.162, .04, .02, .006)
    m.mat('#c0c0c0', .3, 1).box(.12, .022, .161, .12, .008, .004)
    m.mat(BLACK).tube([(.23, .03, -.08), (.3, .02, -.1), (.36, .005, 0), (.34, .005, .12), (.42, .005, .2)], .006)
    return m.finish(dist=.05)

@model
def trodes():
    m = Model('trodes')
    m.mat('#18181a', .9).torus(0, .018, 0, .095, .012, 24, 6)
    for i in range(8):
        a = i / 8 * tau; m.mat(CHROME).box(cos(a) * .1, .018, sin(a) * .1, .02, .022, .02, .003)
    return m.finish(ao=0)

@model
def hosaka():
    m = Model('hosaka')
    m.mat('#cfc8b8', .45).box(0, .25, 0, .5, .5, .55, .02, 2)
    m.mat('#2a2a2c', .5).box(0, .25, .276, .44, .42, .01)
    for i in range(5): m.mat('#55575a', .4, .6).box(-.08, .4 - i * .07, .285, .24, .05, .012, .003)
    for i in range(12): m.mat(['#ffb030', '#40ff80', '#ff4030'][i % 3], .3, 0, 3).box(.1 + (i % 3) * .035, .4 - (i // 3) * .04, .284, .02, .012, .006)
    for i in range(8): m.mat(BLACK).box(.13, .1 + i * .018, .283, .12, .008, .006)
    m.mat('#b02a20', .4).box(-.08, .07, .285, .2, .02, .01)
    for s in (-1, 1):
        for i in range(10): m.mat('#8a8478', .6).box(s * .251, .15 + i * .025, 0, .006, .01, .35)
    return m.finish(dist=.15)

@model
def monitor():
    """CRT monitor."""
    m = Model('monitor')
    m.mat('#3a3a3c', .5).box(0, .24, .05, .5, .42, .2, .015, 2)
    m.push(0, .24, -.05, rx=-pi / 2).mat('#303032', .5).box(0, .15, 0, .46, .3, .38, .01, taper=(.55, .6)).pop()
    m.mat(BLACK).box(0, .26, .151, .42, .32, .006)
    m.mat('#3a8a9a', .1, 0, 1.2).box(0, .26, .155, .38, .28, .004)
    for i in range(7): m.mat('#a0f0ff', .1, 0, 2).box(-.08 + (i % 3) * .02, .36 - i * .032, .158, .16 - (i % 4) * .03, .01, .002)
    m.mat(CHROME).box(-.15, .07, .152, .1, .012, .004)
    for i in range(4): m.mat(GUN).cyl(.08 + i * .035, .07, .155, .01, .012, 8, 'z')
    m.mat(DARK).box(0, .015, .02, .3, .03, .25, .005)
    return m.finish(dist=.15)

@model
def construct():
    """Dixie Flatline ROM construct."""
    m = Model('construct')
    m.mat('#141416', .4, .4).box(0, .03, 0, .1, .06, .28, .006, 2)
    for i in range(7): m.mat('#222326', .4, .5).box(0, .03, -.1 + i * .03, .106, .05, .012)
    m.mat('#d8b020', .5).box(0, .061, .08, .07, .002, .05); m.mat('#c02020', .5).box(0, .061, -.09, .06, .002, .03)
    m.mat(GOLD).box(0, .03, .15, .07, .03, .03)
    m.mat('#ff6020', .3, 0, 4).box(.03, .062, .12, .012, .004, .012)
    return m.finish(dist=.04)

@model
def kuangcart():
    m = Model('kuangcart')
    m.mat('#9aa0a6', .3, 1).box(0, .025, 0, .14, .05, .2, .006, 2)
    m.mat('#b01818', .4).box(0, .051, 0, .1, .003, .12)
    m.mat(GOLD).box(0, .053, 0, .05, .003, .05)
    for i in range(5): m.mat(GUN).box(-.05 + i * .025, .025, .101, .012, .03, .006)
    return m.finish(dist=.04)

@model
def shuriken():
    m = Model('shuriken'); pts = []
    for i in range(18):
        a = i / 18 * tau; r = .07 if i % 2 == 0 else .024; pts.append((cos(a) * r, sin(a) * r))
    V = [(x, y, 0) for x, y in pts]; F = []
    for s in (1, -1):
        b = len(V)
        V += [(cos(i / 18 * tau) * .022, sin(i / 18 * tau) * .022, s * .004) for i in range(18)] + [(cos(i / 18 * tau) * .008, sin(i / 18 * tau) * .008, s * .004) for i in range(18)]
        for i in range(18):
            j = (i + 1) % 18; F += [(i, j, b + j, b + i), (b + i, b + j, b + 18 + j, b + 18 + i)]
    for i in range(18): j = (i + 1) % 18; F.append((36 + i, 36 + j, 72 + j, 72 + i))
    m.mat(CHROME).mesh(V, F)
    return m.finish(ao=0)

@model
def fletcher():
    m = Model('fletcher')
    m.mat('#26282c', .4, .7).cyl(0, .06, .08, .022, .2, 12, 'z', bev=.004)
    m.mat(GUN).cyl(0, .06, .19, .028, .05, 12, 'z', bev=.004)
    for i in range(6): a = i / 6 * tau; m.mat(BLACK).cyl(cos(a) * .016, .06 + sin(a) * .016, .216, .005, .004, 6, 'z')
    m.mat(BLACK).cyl(0, .06, .216, .005, .004, 6, 'z')
    m.push(0, 0, -.01, rx=.25).mat('#3a3028', .7).box(0, 0, 0, .03, .11, .045, .006).pop()
    m.mat(GUN).box(0, .035, .05, .02, .02, .1).torus(0, .015, .04, .02, .004, 10, 4, 'x')
    m.mat(STEEL).cyl(0, .06, -.03, .015, .03, 10, 'z')
    return m.finish(ao=.5)

@model
def pistol():
    m = Model('pistol')
    m.mat(GUN).box(0, .055, .06, .028, .035, .19, .005)
    m.push(0, 0, -.01, rx=.25).mat('#8a1c18', .5).box(0, 0, 0, .03, .11, .045, .006).pop()
    m.mat(GUN).torus(0, .02, .04, .018, .004, 10, 4, 'x').box(0, .035, .08, .022, .012, .12)
    return m.finish(ao=0)

@model
def shotgun():
    m = Model('shotgun')
    m.mat('#1e1f22', .35, .9).cyl(0, .07, .25, .016, .4, 10, 'z').cyl(0, .04, .2, .014, .3, 10, 'z')
    m.box(0, .055, .02, .04, .07, .18, .008)
    m.mat('#5a3a22', .6).box(0, .04, .22, .05, .05, .16, .012, 2)
    m.push(0, -.01, -.06, rx=.4).mat('#4a3020', .7).box(0, 0, 0, .035, .12, .05, .008).mat(BLACK).box(0, 0, 0, .038, .06, .053).pop()
    return m.finish(ao=.5)

@model
def cobra():
    m = Model('cobra')
    m.mat(STEEL).cyl(0, .1, 0, .014, .2, 10)
    m.mat(GUN).tube([(sin(i * .8) * .008, .2 + i * .008, cos(i * .8) * .008) for i in range(50)], .006, 4)
    m.mat(BRONZE).lathe([(.02, .6), (0, .64)], 4, smooth=False)
    return m.finish(ao=0)

@model
def knife():
    m = Model('knife')
    m.mat(BLACK).box(0, 0, 0, .025, .11, .03, .005)
    m.mat(CHROME).prism([(-.015, .06), (.015, .06), (.012, .22), (0, .28), (-.012, .22)], .005, 'x')
    return m.finish(ao=0)

@model
def bow():
    m = Model('bow')
    pts = [(0, (i / 16 - .4) * 1.8, .18 * cos((i / 16 - .5) * pi) - .15) for i in range(17)]
    m.mat('#a08a58', .5).tube(pts, .014, 6, radii=[.006 + .01 * sin(i / 16 * pi) for i in range(17)])
    m.mat('#d8d0c0', .8).rod(pts[0], pts[-1], .002, 3)
    return m.finish(ao=0)

@model
def chubb():
    m = Model('chubb')
    m.mat(BRASS).cyl(0, 0, 0, .03, .006, 20, 'z', bev=.002).cyl(0, -.06, 0, .008, .07, 10)
    return m.finish(ao=0)

@model
def crane():
    m = Model('crane'); m.mat('#f0eee8', .8)
    V = [(0, 0, .05), (0, 0, -.05), (0, .04, 0), (0, -.02, 0), (.14, .06, 0), (-.14, .06, 0), (0, .09, .1), (0, .08, .13), (0, .09, -.11), (.015, .01, 0), (-.015, .01, 0)]
    F = [(0, 2, 9), (1, 2, 9), (0, 3, 9), (1, 3, 9), (0, 2, 10), (1, 2, 10), (0, 3, 10), (1, 3, 10)]
    for w in (4, 5): F += [((0, .02, .03), (0, .02, -.03), V[w])]
    F += [((0, 0, .04), (0, .02, .03), V[6]), (V[6], (0, .075, .095), V[7]), ((0, 0, -.04), (0, .02, -.03), V[8])]
    for f in F:
        if isinstance(f[0], tuple):
            b = len(V); V += list(f) + [(x, y - .002, z + .002) for x, y, z in f]; m.mesh(V[b:], [(0, 1, 2), (5, 4, 3), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)])
    m.mesh(V[:11], F[:8])
    return m.finish(ao=0)

# ------------------------------------------------------------------ machines
@model
def drone():
    """Braun microdrone: a matte black daddy longlegs."""
    m = Model('drone')
    m.mat('#1a1a1c', .6, .3).ball(0, .16, 0, .045, 16)
    m.mat(GUN).torus(0, .16, 0, .045, .004, 20, 4)
    m.mat('#ff2010', .3, 0, 6).ball(0, .16, .045, .009, 8)
    m.mat(CHROME).cyl(0, .205, 0, .012, .01, 10)
    for i in range(8):
        a = (i + .5) / 8 * tau; c, s = cos(a), sin(a)
        m.mat('#202022', .4, .6).tube([(c * .04, .16, s * .04), (c * .1, .27, s * .1), (c * .15, .2, s * .15), (c * .17, 0, s * .17)], .004, 5, .002)
        m.mat(STEEL).ball(c * .1, .27, s * .1, .007, 6)
    return m.finish(ao=.4)

@model
def crab():
    """Bronze gardening crab."""
    return _crab('crab', BRONZE, Mat('#5a4028', .4, 1))
@model
def crab2():
    return _crab('crab2', Mat('#d8a818', .45, .3), Mat('#181818', .5, .3))
def _crab(name, A, B):
    m = Model(name)
    m.mat(A).ball(0, .32, 0, .4, 20, (1.2, .45, .9))
    for i in range(5): m.mat(B).push(0, .32, -.24 + i * .12, rx=pi / 2).lathe([(.36 - abs(i - 2) * .05, -.02), (.37 - abs(i - 2) * .05, 0), (.36 - abs(i - 2) * .05, .02)], 16, a0=pi, a1=tau, cap=False, sx=1.3, sz=.5).pop()
    m.mat(B).cyl(0, .22, 0, .3, .1, 16)
    m.mat('#80e0ff', .2, 0, 5).ball(0, .33, .35, .04, 8)
    for s in (-1, 1):
        m.mat(B).rod((s * .12, .4, .28), (s * .15, .52, .34), .012); m.mat('#ffb040', .2, 0, 4).ball(s * .15, .53, .34, .025, 8)
        for i in range(3):
            z = -.2 + i * .18
            m.mat(A).tube([(s * .35, .28, z), (s * .65, .45, z * 1.3), (s * .8, 0, z * 1.6)], .035, 6, .012)
            m.mat(B).ball(s * .65, .45, z * 1.3, .045, 8)
        m.mat(A).tube([(s * .25, .28, .25), (s * .4, .3, .5), (s * .25, .3, .65)], .04, 6)
        m.ball(s * .22, .3, .72, .09, 10, (1, .7, 1.5)); m.mat(B).rod((s * .2, .3, .8), (s * .12, .3, .95), .03, 6, .005)
    return m.finish(dist=.3)

@model
def cart():
    """Six-wheeled Straylight service cart."""
    m = Model('cart')
    m.mat('#a82a20', .4, .2).box(0, .45, 0, 1.3, .3, 2.2, .08, 2)
    m.mat(DARK).box(0, .32, 0, 1.1, .12, 2.0)
    m.mat('#a82a20', .4, .2).box(0, .7, .85, 1.2, .3, .45, .08, 2)
    m.mat('#3a3430', .7).box(0, .68, -.2, 1.15, .16, .6, .06, 2).box(0, .95, -.52, 1.15, .5, .14, .06, 2)
    m.mat(GUN).box(0, .75, -.9, 1.1, .3, .35, .03)
    for i in range(6): m.mat(BLACK).box(-.4 + i * .16, .75, -1.08, .08, .2, .02)
    for s in (-1, 1):
        for z in (-.75, 0, .75):
            m.mat('#55575a', .9).lathe([(.12, -.14), (.24, -.13), (.28, -.06), (.28, .06), (.24, .13), (.12, .14)], 16, (s * .72, .28, z), 'x')
            m.mat(STEEL).cyl(s * .72, .28, z, .12, .3, 10, 'x')
        m.mat('#fff0d0', .2, 0, 5).cyl(s * .4, .72, 1.08, .07, .03, 10, 'z')
        m.mat(STEEL).tube([(s * .6, .6, -.6), (s * .6, 1.5, -.6), (s * .6, 1.5, .6), (s * .6, .8, .8)], .02)
    m.mat(GUN).rod((.3, .8, .7), (.3, 1.0, .45), .02); m.mat(BLACK).push(.3, 1.0, .45, rx=.9).torus(0, 0, 0, .14, .015, 16, 5).pop()
    m.mark('seat', 0, .75, -.2)
    return m.finish(dist=.5)

@model
def trike():
    m = Model('trike')
    m.mat('#c01818', .25, .2).loft([(-1.1, .3, .15, .55), (-.8, .6, .3, .6), (0, .55, .3, .55), (.7, .35, .25, .55), (1.2, .1, .1, .5)], 16, power=3)
    m.mat('#101418', .05, .8).loft([(.2, .4, .1, .8), (.45, .35, .25, .85), (.8, .2, .05, .72)], 12)
    m.mat('#202020', .7).box(0, .85, -.3, .7, .12, .8, .05, 2)
    for x, z in ((0, 1.0), (-.65, -.75), (.65, -.75)):
        m.mat(RUBBER).lathe([(.15, -.1), (.28, -.1), (.32, -.05), (.32, .05), (.28, .1), (.15, .1)], 18, (x, .32, z), 'x'); m.mat(CHROME).cyl(x, .32, z, .16, .22, 12, 'x')
    for s in (-1, 1): m.mat(CHROME).rod((s * .5, .7, -.6), (s * .62, .35, -.75), .03).cyl(s * .3, .4, -1.1, .05, .3, 8, 'z')
    m.mat('#fff4e0', .2, 0, 5).ball(0, .55, 1.22, .08, 8)
    return m.finish(dist=.4)

@model
def sedan():
    m = Model('sedan')
    body = Mat('#1a1c20', .25, .6)
    m.mat(body).loft([(-2.4, .8, .25, .7), (-2.2, .9, .32, .72), (-1, .93, .35, .72), (1, .93, .33, .7), (2.1, .88, .28, .66), (2.4, .78, .2, .62)], 20, power=4)
    m.mat('#0c1014', .05, .9).loft([(-1.5, .8, .05, 1.0), (-.9, .72, .28, 1.15), (.4, .72, .28, 1.15), (1.1, .8, .05, .98)], 16, power=4)
    m.mat(body).box(0, 1.42, -.25, 1.2, .05, 1.2, .02)
    m.mat(CHROME).box(0, .62, 2.4, .7, .2, .05).box(0, .45, 2.38, 1.6, .06, .1).box(0, .45, -2.4, 1.6, .06, .1)
    for s in (-1, 1):
        m.mat('#fff0d8', .2, 0, 4).box(s * .58, .7, 2.38, .3, .12, .06); m.mat('#ff2010', .2, 0, 3).box(s * .55, .78, -2.4, .4, .1, .05)
        m.mat(CHROME).box(s * .935, .8, 0, .02, .03, 4)
        for z in (-1.45, 1.45): m.mat(RUBBER).cyl(s * .82, .34, z, .34, .24, 18, 'x', bev=.05); m.mat(CHROME).cyl(s * .83, .34, z, .2, .24, 12, 'x')
    return m.finish(dist=.6)

# ------------------------------------------------------------------ street and interiors
@model
def arcade():
    m = Model('arcade')
    side = [(-.4, 0), (.35, 0), (.35, .85), (.5, .95), (.5, 1.02), (.25, 1.1), (.1, 1.55), (.3, 1.62), (.3, 1.85), (-.4, 1.85)]
    for s in (-1, 1): m.mat('#1c1a28', .5).prism(side, .03, 'x', (s * .34, 0, 0))
    m.mat('#14141a', .6).prism([(z * .97, y * .99 + .005) for z, y in side], .66, 'x')
    m.push(0, 1.32, .18, rx=-.32).mat('#2040a0', .1, 0, 1.5).box(0, 0, 0, .56, .42, .02)
    for i in range(6): m.mat(['#ff40a0', '#40ffd0', '#ffd040'][i % 3], .2, 0, 3).box(m.rng.uniform(-.2, .2), m.rng.uniform(-.15, .15), .012, .06, .04, .004)
    m.pop()
    m.mat('#ff8030', .3, 0, 3).box(0, 1.73, .3, .6, .18, .02)
    m.push(0, 1.065, .38, rx=.3).mat('#303040', .4).box(0, 0, 0, .64, .02, .24)
    m.mat(CHROME).cyl(-.15, .05, 0, .01, .08, 6); m.mat('#d02020', .3).ball(-.15, .1, 0, .025, 8)
    for i in range(3): m.mat(['#e03030', '#30a0e0', '#e0c030'][i], .3, 0, 1).cyl(.02 + i * .07, .015, (i % 2) * .04, .02, .02, 8)
    m.pop()
    m.mat(GUN).box(0, .5, .345, .2, .25, .02); m.mat('#ff4020', .3, 0, 3).box(0, .55, .357, .03, .05, .005)
    for s in (-1, 1): m.mat('#40c0ff', .3, 0, 2).tube([(s * .357, y, z) for z, y in side[1:9]], .008, 4)
    return m.finish(dist=.3)

@model
def vending():
    m = Model('vending')
    m.mat('#b82020', .35, .2).box(0, .92, 0, 1.0, 1.84, .7, .02, 2)
    m.mat('#e8f0ff', .3, 0, 1.6).box(-.05, 1.25, .352, .8, .9, .01)
    cols = ['#d03030', '#3060d0', '#e0a020', '#30a050', '#f0f0f0', '#804020']
    for r in range(3):
        for c in range(8):
            m.mat(cols[(r * 3 + c) % 6], .3, .3, .6).cyl(-.39 + c * .097, 1.55 - r * .29, .37, .032, .14, 8)
            m.mat('#40a0ff', .3, 0, 3).box(-.39 + c * .097, 1.45 - r * .29, .365, .05, .015, .01)
    m.mat(BLACK).box(-.1, .3, .352, .6, .2, .02); m.mat(GUN).box(.38, .6, .355, .12, .3, .02)
    m.mat(WHITE).box(0, .62, .353, .7, .12, .01)
    return m.finish(dist=.3)

@model
def coffin():
    """Fibreglass sleeping capsule, hatch facing +z."""
    m = Model('coffin')
    m.mat('#d8d6cc', .35).box(0, .65, 0, 1.3, 1.3, 2.6, .06, 2)
    m.mat('#b8b6ac', .4).box(0, .65, 1.3, 1.15, 1.15, .04, .02)
    m.mat('#2a2c2e', .3, .3).box(0, .68, 1.325, .9, .95, .02, .01)
    m.mat('#c8c6bc', .35).box(0, .68, 1.34, .84, .89, .02, .01)
    m.mat(GUN).box(.3, .68, 1.36, .04, .2, .03)
    m.mat('#40ff80', .3, 0, 3).box(.48, 1.1, 1.325, .06, .03, .01)
    m.mat(DARK).box(-.4, 1.2, 1.325, .2, .06, .01)
    return m.finish(dist=.3)

@model
def stall():
    """Yakitori / street food stall."""
    m = Model('stall')
    wood = Mat('#5a3c26', .7)
    m.mat(wood).box(0, .5, 0, 2.0, .9, .8, .01)
    for i in range(10): m.mat('#4a3020', .8).box(-.9 + i * .2, .5, .405, .02, .85, .02)
    m.mat('#7a5a3a', .5).box(0, 1.0, .1, 2.2, .06, 1.1, .01)
    for x in (-.95, .95):
        for z in (-.35, .35): m.mat(wood).box(x, 1.6, z, .06, 1.2, .06)
    m.mat('#2a2a30', .7).prism([(-.8, 2.15), (.9, 2.15), (.1, 2.5)], 2.5, 'x')
    for i in range(5): m.mat('#8a1a18', .9).box(-.8 + i * .4, 1.98, .62, .37, .36, .01)
    m.mat(GUN).box(-.4, 1.08, -.1, .8, .1, .4)
    m.mat('#ff5010', .5, 0, 4).box(-.4, 1.135, -.1, .7, .01, .3)
    for i in range(8): m.mat('#8a5020', .6).box(-.7 + i * .085, 1.16, -.1, .04, .04, .2, .01)
    m.mat(STEEL).cyl(.5, 1.18, -.1, .2, .3, 14).cyl(.85, 1.1, .2, .08, .14, 10)
    for i in range(4): m.mat('#e0d8c8', .3).lathe([(.04, 0), (.08, .06), (.075, .06), (.035, .01)], 10, (.1 + i * .2, 1.03, .45))
    for s in (-1, 1):
        m.mat('#ff4020', .5, 0, 2.5).lathe([(.08, -.2), (.15, -.1), (.16, 0), (.15, .1), (.08, .2)], 12, (s * 1.15, 1.85, .7))
        m.mat(BLACK).cyl(s * 1.15, 2.06, .7, .08, .03, 10).cyl(s * 1.15, 1.64, .7, .08, .03, 10)
    for i in range(3): m.mat(wood).cyl(-.6 + i * .6, .6, .95, .16, .05, 12); m.mat(GUN).cyl(-.6 + i * .6, .3, .95, .03, .6, 6)
    return m.finish(dist=.4)

@model
def lantern():
    m = Model('lantern')
    m.mat('#ff5028', .5, 0, 2.5).lathe([(.1, -.25), (.18, -.14), (.2, 0), (.18, .14), (.1, .25)], 12)
    m.mat(BLACK).cyl(0, .26, 0, .1, .04, 10).cyl(0, -.26, 0, .1, .04, 10)
    for i in range(5): m.mat('#601808', .6).torus(0, -.16 + i * .08, 0, .2 - abs(i - 2) * .012, .006, 12, 3)
    return m.finish(ao=0)

@model
def locker():
    m = Model('locker')
    m.mat('#6a6e72', .45, .6).box(0, 1.0, 0, .9, 2.0, .6, .01)
    for i in range(4):
        m.mat('#7a7e82', .4, .6).box(0, .27 + i * .49, .305, .82, .45, .02, .005)
        m.mat(GUN).box(.3, .27 + i * .49, .32, .03, .12, .02)
        m.mat('#60ff90' if i != 2 else '#ffb040', .3, 0, 2).box(-.3, .4 + i * .49, .318, .05, .02, .005)
    return m.finish(dist=.3)

@model
def vault():
    """Stepped cabinet holding the construct."""
    m = Model('vault')
    for i in range(5): m.mat('#4a4e54' if i % 2 else '#5a5e64', .35, .8).box(0, .2 + i * .4, 0, 1.6 - i * .22, .4, .9 - i * .1, .02)
    m.mat(DARK).box(0, .8, .42, .7, .9, .1, .01)
    for i in range(6): m.mat(BLACK).box(-.25 + i * .1, .8, .48, .07, .5, .04)
    m.mat('#40ff80', .3, 0, 4).box(.05, .8, .505, .04, .04, .01)
    for i in range(3): m.mat(BRASS).cyl(-.5 + i * .5 if i != 1 else 0, 1.4 if i == 1 else .5, .4 if i == 1 else .46, .06, .04, 12, 'z')
    return m.finish(dist=.4)

@model
def pylon():
    m = Model('pylon')
    m.mat(WHITE).cyl(0, .02, 0, .2, .04, 12).rod((0, 0, 0), (0, 2, 0), .02)
    for i in range(9): m.mat(DARK).box(.04, .3 + i * .2, 0, .06, .05, .08); m.mat('#ff3020', .3, 0, 3).box(.072, .3 + i * .2, 0, .01, .015, .015)
    return m.finish(ao=0)

@model
def junk():
    """A heap of impacted scrap."""
    m = Model('junk', 7); R = m.rng
    cols = [Mat(c, .6, mt) for c, mt in (('#4a4038', .5), ('#6a6458', .3), ('#2e3034', .6), ('#7a5a3a', .4), ('#8a8478', .1), ('#3a4a50', .5), ('#5a2a20', .3))]
    m.mat('#2a2622', .9).ball(0, 0, 0, 1.0, 10, (1.3, 1.3, .8))
    for i in range(90):
        a = R.uniform(0, tau); e = R.uniform(0, 1.4); r = R.uniform(.85, 1.1)
        x, y, z = cos(a) * cos(e) * 1.3 * r, sin(e) * 1.3 * r, sin(a) * cos(e) * .8 * r
        m.mat(R.choice(cols)).push(x, y, z, R.uniform(0, 6), R.uniform(-1, 1), R.uniform(-1, 1))
        k = R.random()
        if k < .5: m.box(0, 0, 0, R.uniform(.15, .5), R.uniform(.1, .4), R.uniform(.15, .4))
        elif k < .75: m.cyl(0, 0, 0, R.uniform(.03, .12), R.uniform(.3, .9), 6)
        elif k < .88: m.torus(0, 0, 0, .15, .03, 10, 4)
        else: m.lathe([(0, 0), (.2, .05), (.3, .15)], 10, cap=False)
        m.pop()
    return m.finish(dist=.5, rays=8)

@model
def dali():
    """Melting clock."""
    m = Model('dali')
    def warp(u, v):
        # u,v in -1..1 on the face; lower half sags and spills forward
        s = max(0, -v); return (u * .5 * (1 - s * .3) + s * .1, 1.6 + v * .5 - s * s * 1.0, .02 + max(0, s - .6) * 1.2 + .05 * sin(u * 3))
    V, F = [], []; n, k = 24, 6
    for j in range(k + 1):
        for i in range(n):
            a = i / n * tau; r = j / k; V.append(warp(cos(a) * r, sin(a) * r))
    for j in range(k):
        for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; F += [(a, b, b + n, a + n)]
    m.mat('#d8ccb0', .5).sheet(V, F[n:], .01, (0, 0, 1))
    m.mat(GOLD).tube([warp(cos(i / n * tau), sin(i / n * tau)) for i in range(n + 1)], .03, 6, cap=False)
    for i in range(12):
        a = i / 12 * tau; p = warp(cos(a) * .85, sin(a) * .85); m.mat(BLACK).box(p[0], p[1], p[2] + .01, .03, .05, .02)
    m.mat('#60e0ff', .3, 0, 4).rod((0, 1.6, .05), (.25, 1.75, .05), .012).rod((0, 1.6, .05), (-.1, 1.25, .06), .012)
    return m.finish(ao=0)

@model
def module():
    m = Model('module')
    m.mat('#dcdcd4', .4).box(0, .4, 0, 1.2, .8, .8, .06, 2)
    m.mat('#b0b0a8', .5).box(0, .55, 0, 1.22, .03, .82)
    for s in (-1, 1): m.mat(GUN).box(s * .35, .55, .41, .08, .12, .03)
    m.mat('#c89030', .6).box(0, .3, .402, .4, .15, .005)
    return m.finish(dist=.2)

@model
def typewriter():
    m = Model('typewriter')
    m.mat('#1e2420', .4, .5).prism([(-.15, 0), (.17, 0), (.17, .05), (-.02, .14), (-.15, .14)], .34, 'x', bev=.01)
    m.mat(BLACK).cyl(0, .17, -.1, .03, .42, 10, 'x')
    for r in range(4):
        for c in range(9): m.mat('#d8d0b8', .4).cyl(-.13 + c * .032, .075 + r * .02, .13 - r * .035, .011, .015, 6)
    m.mat('#d8cca0', .9).box(0, .25, -.13, .22, .16, .003)
    return m.finish(dist=.05)

@model
def banklamp():
    m = Model('banklamp')
    m.mat(BRASS).cyl(0, .015, 0, .09, .03, 14, bev=.01).rod((0, 0, -.05), (0, .36, -.05), .012).rod((0, .36, -.05), (0, .38, 0), .012)
    m.mat('#1a6a3a', .15, 0, .5).lathe([(.08, -.14), (.08, .14)], 12, (0, .36, 0), 'x', a0=-pi / 2, a1=pi / 2)
    m.mat('#ffe0a0', .3, 0, 6).box(0, .355, 0, .22, .01, .1)
    return m.finish(ao=.3)

@model
def aztec():
    m = Model('aztec')
    for i in range(6):
        w = 1.4 - (i % 3) * .25
        m.mat('#6a4a30', .6).box(0, .18 + i * .36, 0, w, .04, .4)
        for s in (-1, 1): m.box(s * w / 2, .36 + i * .36, 0, .04, .36, .4)
        x = -w / 2 + .06
        while x < w / 2 - .1:
            t = m.rng.uniform(.03, .07); h = m.rng.uniform(.2, .3)
            m.mat(m.rng.choice(['#6a2a20', '#2a3a50', '#5a5030', '#304030', '#7a6a50']), .8).box(x, .2 + i * .36 + h / 2, .02, t, h, .25); x += t + .005
    m.box(0, 2.34, 0, 1.4, .04, .4)
    return m.finish(dist=.2)

@model
def bookshelf():
    m = Model('bookshelf', 4)
    m.mat('#c8c8c4', .5, .4)
    for s in (-1, 1): m.box(s * 1.0, 1.3, 0, .04, 2.6, .4)
    m.box(0, 1.3, -.19, 2, 2.6, .02)
    for i in range(7):
        m.mat('#c8c8c4', .5, .4).box(0, .05 + i * .42, 0, 2, .03, .4)
        if i == 6: break
        x = -.96
        while x < .9:
            t = m.rng.uniform(.04, .12); h = m.rng.uniform(.24, .36)
            m.mat(m.rng.choice(['#5a2420', '#3a3028', '#2a3440', '#6a5a40', '#34402c', '#7a6a58', '#4a3a2a']), .8).box(x + t / 2, .065 + i * .42 + h / 2, .02, t - .004, h, .26); x += t
    return m.finish(dist=.25, rays=6)

@model
def vitrine():
    m = Model('vitrine', 5); wood = Mat('#4a2a18', .35)
    m.mat(wood).box(0, .4, 0, 1.4, .8, .6, .02).box(0, 1.75, 0, 1.46, .1, .66, .02)
    for x in (-.68, .68):
        for z in (-.28, .28): m.box(x, 1.25, z, .05, .9, .05)
    m.mat('#3a1418', .9).box(0, .81, 0, 1.3, .02, .5).box(0, 1.25, -.27, 1.3, .9, .02)
    m.mat('#8a5a3a', .6).lathe([(0, 0), (.1, 0), (.16, .15), (.1, .3), (.07, .35), (.09, .38)], 12, (-.4, .82, 0))
    m.mat(BRASS).lathe([(0, 0), (.08, 0), (.03, .1), (.1, .25), (.12, .3)], 10, (.05, .82, 0))
    m.mat('#5a4030', .8, .5).ball(.45, .97, 0, .13, 8)
    for i in range(14):
        d = Vector((m.rng.uniform(-1, 1), m.rng.uniform(-.3, 1), m.rng.uniform(-1, 1))).normalized(); c = Vector((.45, .97, 0))
        m.mat('#6a4a3a', .7, .6).rod(c + d * .1, c + d * .22, .008, 4)
    m.mat('#ffe0b0', .3, 0, 3).box(0, 1.69, 0, 1.0, .01, .1)
    return m.finish(dist=.3)

@model
def chandelier():
    """Inverted crystal tree reaching nearly to the floor."""
    m = Model('chandelier', 2)
    cr = Mat('#e8f0ff', .05, .9); lit = Mat('#ffe8c0', .2, 0, 5)
    m.mat(GOLD).rod((0, 6, 0), (0, .6, 0), .04, 8)
    for t in range(7):
        y = 5.4 - t * .7; R = 2.0 - t * .27; n = 14 - t
        m.mat(GOLD).torus(0, y, 0, R, .025, 28, 4)
        for i in range(n):
            a = (i + t * .5) / n * tau; x, z = cos(a) * R, sin(a) * R
            m.mat(GOLD).tube([(0, y + .5, 0), (x * .5, y + .1, z * .5), (x, y, z)], .015, 4)
            m.mat(lit).ball(x, y + .12, z, .05, 6)
            for k in range(3): m.mat(cr).lathe([(0, -.12), (.04, 0), (0, .08)], 4, (x, y - .15 - k * .2, z), smooth=False)
            a2 = (i + 1 + t * .5) / n * tau
            for k in range(1, 5):
                f = k / 5; aa = a + (a2 - a) * f
                m.mat(cr).lathe([(0, -.06), (.03, 0), (0, .06)], 4, (cos(aa) * R, y - sin(f * pi) * .25, sin(aa) * R), smooth=False)
    m.mat(cr).lathe([(0, .2), (.15, .5), (0, .8)], 8, smooth=False)
    return m.finish(ao=0)

@model
def bathchair():
    m = Model('bathchair')
    wood = Mat('#5a3420', .4); cane = Mat('#a08050', .8)
    for s in (-1, 1):
        m.mat(wood).torus(s * .38, .45, -.05, .44, .025, 28, 5, 'x')
        for i in range(12): a = i / 12 * tau; m.rod((s * .38, .45, -.05), (s * .38, .45 + cos(a) * .44, -.05 + sin(a) * .44), .008, 4)
        m.mat(BRASS).cyl(s * .38, .45, -.05, .05, .08, 10, 'x')
        m.mat(wood).tube([(s * .3, .5, .3), (s * .3, .75, .25), (s * .3, .75, -.3), (s * .3, 1.3, -.4), (s * .3, 1.35, -.6)], .02)
    m.mat(wood).torus(0, .15, .6, .14, .02, 14, 4, 'x').rod((0, .15, .6), (0, .5, .3), .02)
    m.mat(cane).box(0, .5, 0, .58, .06, .6, .02)
    m.push(0, .5, -.3, rx=-.15).mat(cane).box(0, .5, 0, .56, 1.0, .04).mat(wood).torus(0, 1.0, 0, .28, .025, 14, 5, 'z', 0, pi).pop()
    for i in range(8): m.mat('#8a1a1a' if i % 2 else '#1a1414', .95).box(0, .62, -.22 + i * .08, .6, .2, .085, .03)
    for i in range(5): m.mat('#8a1a1a' if i % 2 else '#1a1414', .95).box(0, .55 - i * .07, .42, .58, .075, .1, .03)
    return m.finish(dist=.3)

@model
def cryo():
    m = Model('cryo')
    m.mat(CHROME).torus(0, 1.6, 0, 1.5, .15, 40, 8, 'z').torus(0, 1.6, .05, 1.2, .04, 40, 5, 'z')
    m.mat('#08090c', .05, .9).cyl(0, 1.6, 0, 1.45, .1, 40, 'z')
    m.mat('#60c0ff', .3, 0, 3).torus(0, 1.6, .08, 1.33, .015, 40, 4, 'z')
    for i in range(12): a = i / 12 * tau; m.mat(STEEL).cyl(cos(a) * 1.5, 1.6 + sin(a) * 1.5, .15, .05, .06, 6, 'z')
    m.mat(GUN).box(0, .1, 0, 2.4, .2, .5)
    return m.finish(ao=.5)

@model
def pedestal():
    m = Model('pedestal')
    m.mat('#c8d4dc', .5, 0, .25).box(0, .55, 0, .5, 1.1, .5, .01)
    m.mat('#e0f0ff', .3, 0, 1.5).box(0, 1.1, 0, .52, .02, .52).box(0, .01, 0, .52, .02, .52)
    return m.finish(ao=0)

@model
def head():
    """The jewelled terminal: a Poly Haven bust re-cast in platinum, cloisonne, lapis and pearl."""
    src = os.environ.get('PROPS', '/tmp/work/props') + '/bust.npz'
    D = np.load(src); P = D['P0'].reshape(-1, 3); P = P - [0, P[:, 1].min(), 0]; P = P * (.5 / P[:, 1].max())
    nose = P[(P[:, 1] > .3) & (P[:, 1] < .38)]; nose = nose[nose[:, 2].argmax()]
    hc = P[P[:, 1] > .3].mean(0); ang = math.atan2(nose[0] - hc[0], nose[2] - hc[2])
    ca, sa = math.cos(-ang), math.sin(-ang); X, Z = P[:, 0] - hc[0], P[:, 2] - hc[2]
    P = np.stack([X * ca + Z * sa, P[:, 1], -X * sa + Z * ca], 1).astype(np.float32); ny = float(nose[1])
    m = Model('head', 9)
    bm = bmesh.new(); V = [bm.verts.new(p) for p in P]
    for i in range(0, len(V), 3): bm.faces.new(V[i:i + 3])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    plat = Mat('#c8ccd4', .2, 1); lapis = Mat('#1a3a9a', .15, .2); enam = Mat('#1a8a8a', .15, .2); red = Mat('#a01830', .15, .2)
    for M in (plat, lapis, enam, red, GOLD): m.mat(M)
    idx = {id(M): [i for i, o in enumerate(m.mats) if o is M][0] for M in (plat, lapis, enam, red, GOLD)}
    for f in bm.faces:
        c = f.calc_center_median(); y = c.y / .5
        pat = sin(c.x * 90) * sin(c.y * 90 + c.z * 40)
        if y < .42: M = GOLD if abs(pat) < .18 else (lapis if pat > 0 else enam)
        elif y > .88 or (c.z < .0 and y > .55): M = GOLD if abs(pat) < .2 else (red if pat > .5 else lapis)
        else: M = plat
        f.material_index = idx[id(M)]; f.smooth = True
    pts = np.array([v.co[:] for v in bm.verts])
    m.bm.free(); m.bm = bm
    # find the face: front-most points
    cx = 0.0
    ey = ny + .032
    band = pts[(abs(pts[:, 1] - ey) < .01)]
    for s in (-1, 1):
        col = band[abs(band[:, 0] - (cx + s * .032)) < .008]
        z = float(col[:, 2].max()) if len(col) else .1
        m.mat('#ff1030', .1, 0, 5).ball(cx + s * .032, ey, z - .004, .012, 10)
        m.mark('eye' + ('L' if s > 0 else 'R'), cx + s * .032, ey, z)
    pearl = Mat('#f0ece4', .2, .3)
    for i in range(0, len(pts), max(1, len(pts) // 400)):
        p = pts[i]; y = p[1] / .5
        if (abs(y - .42) < .02 or abs(y - .88) < .015 or (y < .40 and m.rng.random() < .25)):
            m.mat(pearl).ball(*map(float, p), .007, 6)
    back = pts[(abs(pts[:, 1] - .36) < .02)]; bz = float(back[:, 2].min())
    m.mat(GOLD).box(cx, .36, bz, .06, .06, .01)
    for i in range(5): m.mat('#c0f0ff', .05, .5, 2).ball(cx + cos(i / 5 * tau) * .02, .36 + sin(i / 5 * tau) * .02, bz - .006, .006, 6)
    return m.finish(dist=.08)

@model
def nest():
    m = Model('nest', 3)
    prof = [(0.001, 0)] + [(.25 * sin(pi * (i / 12)) ** .8 * (1 + .06 * sin(i * 2.5)) + .01, i / 12 * .6) for i in range(1, 12)] + [(.03, .6)]
    m.mat('#6a645c', .95).lathe(prof, 14)
    for i in range(8):
        y = .08 + i * .06; r = .25 * sin(pi * y / .6) ** .8
        m.mat('#57524a' if i % 2 else '#7a746a', .95).torus(0, y, 0, r, .02, 14, 4)
    m.mat('#ff8030', .4, 0, 3).box(-.04, .3, .255, .06, .015, .01).box(-.04, .27, .255, .015, .07, .01).box(.04, .27, .255, .015, .07, .01).box(.07, .27, .255, .015, .07, .01).box(.055, .3, .255, .04, .015, .01)
    return m.finish(dist=.1)

@model
def umbrella():
    m = Model('umbrella')
    m.mat('#d8d0c0', .5).rod((0, 0, 0), (0, 2.5, 0), .025)
    for i in range(10):
        a, b = i / 10 * tau, (i + 1) / 10 * tau
        V = [(0, 2.55, 0), (cos(a) * 1.4, 2.1, sin(a) * 1.4), (cos(b) * 1.4, 2.1, sin(b) * 1.4)]
        m.mat('#c83a30' if i % 2 else '#ece6d8', .8).sheet(V, [(0, 1, 2)])
    return m.finish(ao=0)

@model
def brolly():
    m = Model('brolly')
    m.mat(DARK).rod((0, -.1, 0), (0, 1.1, 0), .01)
    m.mat('#1c2030', .3, .2).lathe([(.58, .85), (.45, 1.0), (.25, 1.1), (0, 1.14)], 10, cap=False)
    m.lathe([(0, 1.13), (.25, 1.09), (.45, .99), (.58, .845)], 10, cap=False)
    return m.finish(ao=0)

@model
def poolchair():
    m = Model('poolchair'); w = Mat('#e8e8e4', .3, .2)
    for s in (-1, 1): m.mat(w).tube([(s * .3, 0, .3), (s * .3, .6, .25), (s * .3, .6, -.25), (s * .3, 0, -.3)], .015).rod((s * .28, .4, .28), (s * .28, .4, -.28), .012)
    m.box(0, .42, 0, .56, .04, .55, .015)
    m.push(0, .42, -.27, rx=-.2).box(0, .28, 0, .56, .56, .04, .015).pop()
    return m.finish(ao=.4)

@model
def diveboard():
    m = Model('diveboard'); w = Mat('#e8e8e4', .3, .3)
    for s in (-1, 1): m.mat(w).rod((s * .3, 0, -.5), (s * .3, 3, -.2), .04).rod((s * .3, 0, .4), (s * .3, 3, 0), .04).rod((s * .3, 3.8, -.4), (s * .3, 3.8, .8), .02).rod((s * .3, 3, -.2), (s * .3, 3.8, -.4), .02)
    for i in range(9): m.rod((-.3, .3 + i * .32, -.47 + i * .032), (.3, .3 + i * .32, -.47 + i * .032), .02)
    m.mat('#3a8ab0', .6).box(0, 3.02, 1.0, .55, .06, 3.0)
    return m.finish(ao=.3)

@model
def scrubber():
    """Old Russian air scrubber daubed in Zion colours."""
    m = Model('scrubber', 8)
    m.mat('#5a6058', .6, .5).box(0, .8, 0, 1.2, 1.6, .7, .04, 2)
    for i, c in enumerate(['#b02a20', '#d8a820', '#2a7a3a']): m.mat(c, .7).box(0, 1.3 - i * .3, .352, 1.1, .26, .01)
    m.mat('#d8a820', .6).cyl(0, 1.0, .36, .22, .01, 16, 'z'); m.mat('#1a1a1a', .6).cyl(0, 1.0, .366, .12, .01, 5, 'z')
    for i in range(6): m.mat(DARK).box(0, .15 + i * .05, .355, .9, .025, .02)
    for s in (-1, 1): m.mat(STEEL).tube([(s * .4, 1.6, 0), (s * .4, 1.9, 0), (s * .7, 2.0, 0), (s * 1.2, 2.0, 0)], .08, 10)
    for i in range(3): m.mat(WHITE).cyl(-.3 + i * .3, 1.3, .365, .08, .02, 12, 'z'); m.mat(BLACK).box(-.3 + i * .3, 1.32, .378, .01, .06, .005)
    return m.finish(dist=.3)

@model
def cockpit():
    """Garvey's hot pink pilot module."""
    m = Model('cockpit')
    pink = Mat('#d83a8a', .45, .1)
    m.mat(pink).prism([(-.4, 0), (.5, 0), (.5, .7), (.2, .9), (-.1, 1.5), (-.4, 1.5)], 1.6, 'x', bev=.03)
    m.push(0, 1.2, .06, rx=-.46)
    m.mat(BLACK).box(0, 0, 0, 1.4, .55, .02)
    m.mat('#20c060', .2, 0, 1.5).box(0, 0, .012, .6, .45, .005); m.mat('#80ffa0', .2, 0, 3).torus(0, 0, .016, .15, .008, 20, 3, 'z')
    for i in range(6): m.mat('#ff3020', .2, 0, 4).box(-.25 + i * .04, -.18 + i * .03, .017, .02, .02, .004)
    for s in (-1, 1):
        m.mat('#2060a0', .2, 0, 1.5).box(s * .5, .05, .012, .3, .3, .005)
        for i in range(4): m.mat('#a0d0ff', .2, 0, 3).box(s * .5, .15 - i * .06, .016, .2 - i * .03, .015, .004)
    m.pop()
    m.push(0, .81, .35, rx=.59)
    for i in range(24): m.mat(['#e0e0e0', '#ffb020', '#ff3020', '#40ff80'][i % 4], .4, 0, 1.5 if i % 4 else 0).box(-.6 + (i % 12) * .11, .01, -.06 + (i // 12) * .1, .05, .03, .05)
    m.pop()
    for s in (-1, 1): m.mat(pink).tube([(s * .82, .7, .3), (s * .95, .8, .4), (s * .95, 1.1, .25), (s * .82, 1.2, .1)], .025)
    return m.finish(dist=.3)

@model
def gweb():
    m = Model('gweb')
    m.mat(STEEL).tube([(-.4, 0, -.9), (-.4, .5, -.9), (-.4, .5, .9), (-.4, 0, .9)], .02).tube([(.4, 0, -.9), (.4, .5, -.9), (.4, .5, .9), (.4, 0, .9)], .02)
    for i in range(10): m.mat('#3a4a3a', .9).rod((-.4, .5, -.85 + i * .19), (.4, .45, -.85 + i * .19), .012, 4)
    for i in range(5): m.rod((-.32 + i * .16, .46, -.9), (-.32 + i * .16, .46, .9), .012, 4)
    return m.finish(ao=0)

@model
def rack():
    m = Model('rack', 6)
    m.mat(GUN).box(0, 1.1, -.3, 1.8, 2.2, .05)
    for x in (-.9, .9): m.box(x, 1.1, 0, .05, 2.2, .6)
    for r in range(4):
        m.mat(GUN).box(0, .1 + r * .52, 0, 1.8, .03, .6)
        for c in range(3):
            x = -.58 + c * .58; y = .35 + r * .52
            m.mat('#2a2a2c', .5).box(x, y, 0, .54, .44, .5, .01)
            on = m.rng.random() < .6
            m.mat(m.rng.choice(['#406080', '#607080', '#806040']) if on else '#101214', .1, .3, 1.2 if on else 0).box(x - .03, y + .02, .252, .4, .32, .01)
    return m.finish(dist=.3)

@model
def console():
    """Straylight custodial console."""
    m = Model('console', 3)
    m.mat('#6a6458', .5, .4).box(0, .45, 0, 1.6, .9, .6, .02)
    m.push(0, .95, .1, rx=.3).mat(DARK).box(0, 0, 0, 1.5, .05, .5)
    for i in range(40): m.mat(m.rng.choice(['#c8c0a8', '#c8c0a8', '#b03020', '#d0a020']), .5).box(-.6 + (i % 10) * .06, .035, -.1 + (i // 10) * .06, .05, .02, .05)
    for i in range(16): m.mat(CHROME).cyl(.15 + (i % 8) * .07, .035, -.08 + (i // 8) * .12, .02, .02, 8)
    m.pop()
    m.mat('#6a6458', .5, .4).box(0, 1.4, -.2, 1.6, .8, .2)
    for i in range(30): m.mat(CHROME if i % 5 else Mat('#ff4020', .3, 0, 3)).cyl(-.7 + (i % 15) * .1, 1.7 - (i // 15) * .12, -.09, .025, .03, 8, 'z')
    return m.finish(dist=.3)

@model
def projector():
    m = Model('projector')
    m.mat('#d8d8d4', .4).cyl(0, .4, 0, .25, .8, 20, r2=.18, bev=.02).cyl(0, .82, 0, .3, .05, 20)
    m.mat('#60c0ff', .2, 0, 5).cyl(0, .85, 0, .2, .01, 20)
    return m.finish(ao=.5)

@model
def stove():
    m = Model('stove')
    rust = Mat('#5a3424', .8, .5)
    m.mat(rust).box(0, .05, 0, .9, .1, .6).box(0, .45, -.27, .9, .8, .06).box(-.42, .45, 0, .06, .8, .6).box(.42, .45, 0, .06, .8, .6)
    m.push(0, .85, 0).box(0, .15, 0, .95, .3, .65, taper=(.3, .4)).pop()
    m.tube([(0, 1.1, 0), (0, 1.8, 0), (.05, 2.2, 0), (0, 3, 0)], .12, 10)
    m.mat('#ff6010', .5, 0, 6).box(0, .13, 0, .6, .06, .35)
    for i in range(4): m.mat('#3a2a20', .9).rod((-.3 + i * .05, .16, -.15 + i * .1), (.3 - i * .04, .25, .1 - i * .08), .04)
    return m.finish(dist=.3)

@model
def canister():
    m = Model('canister')
    m.mat('#7a6a50', .9).cyl(0, .45, 0, .4, .9, 16, bev=.03)
    m.mat(GUN).torus(0, .88, 0, .4, .02, 16, 4).torus(0, .03, 0, .4, .02, 16, 4)
    for i in range(5): m.push(cos(i * 1.3) * .18, .93, sin(i * 1.3) * .18, i).mat('#e0b820', .4).box(0, 0, 0, .16, .06, .24, .02).pop()
    return m.finish(dist=.2)

@model
def futon():
    m = Model('futon')
    m.mat('#d8a8b0', .95).box(0, .12, 0, 2.0, .24, 2.2, .08, 3)
    m.mat('#e8e0d8', .95).box(-.5, .3, -.8, .6, .12, .4, .05, 2).box(.5, .3, -.8, .6, .12, .4, .05, 2)
    return m.finish(ao=.5)

@model
def bed():
    m = Model('bed')
    m.mat('#8a7458', .6).box(0, .15, 0, 2.2, .3, 2.3, .03).box(0, .6, -1.15, 2.4, 1.2, .1, .03)
    m.mat('#d8c8a8', .95).box(0, .42, 0, 2.1, .26, 2.2, .08, 3)
    m.mat('#ece6da', .95).box(-.5, .6, -.8, .7, .14, .4, .06, 2).box(.5, .6, -.8, .7, .14, .4, .06, 2)
    m.mat('#8a5a3a', .95).box(0, .56, .6, 2.14, .04, .7, .02)
    return m.finish(dist=.3)

@model
def worktable():
    m = Model('worktable')
    m.mat('#b8b4aa', .5).box(0, .76, 0, 2.4, .05, .9, .01)
    for x in (-1.1, 1.1):
        for z in (-.38, .38): m.mat(GUN).box(x, .37, z, .05, .74, .05)
        m.box(x, .2, 0, .04, .04, .76)
    return m.finish(ao=.5)

@model
def officechair():
    m = Model('officechair')
    for i in range(5): a = i / 5 * tau; m.mat(DARK).rod((0, .08, 0), (cos(a) * .3, .05, sin(a) * .3), .02); m.ball(cos(a) * .3, .03, sin(a) * .3, .03, 6)
    m.mat(CHROME).cyl(0, .25, 0, .025, .35, 8)
    m.mat('#2a2c30', .8).box(0, .46, 0, .5, .08, .48, .03, 2).box(0, .8, -.25, .46, .55, .07, .03, 2)
    return m.finish(ao=.5)

@model
def bartable():
    m = Model('bartable')
    m.mat('#4a2e1e', .4).cyl(0, .75, 0, .45, .04, 20, bev=.01)
    m.mat(DARK).cyl(0, .37, 0, .04, .74, 8).cyl(0, .02, 0, .25, .04, 14)
    for i in range(2):
        x, z = cos(i * 2.5) * .2, sin(i * 2.5) * .2
        m.mat('#d89020', .1, 0, .4).cyl(x, .84, z, .04, .14, 10); m.mat('#f0e8d8', .6).cyl(x, .92, z, .041, .025, 10)
    return m.finish(ao=.5)

@model
def dintable():
    m = Model('dintable')
    m.mat('#e8e4dc', .9).lathe([(.75, .2), (.7, .74), (.68, .77), (0, .77)], 24)
    m.mat('#f0e8d0', .6).cyl(0, .84, 0, .025, .14, 8); m.mat('#ffb040', .3, 0, 8).ball(0, .94, 0, .018, 6, (1, 1.6, 1))
    for i in range(3):
        a = i / 3 * tau; x, z = cos(a) * .45, sin(a) * .45
        m.mat('#f4f4f0', .2).cyl(x, .78, z, .14, .015, 14)
        m.mat('#a0b0b8', .05, .9).lathe([(.03, 0), (.005, .02), (.005, .1), (.04, .14), (.035, .2)], 8, (x * .7 - z * .3, .77, z * .7 + x * .3))
    return m.finish(ao=.5)

@model
def reception():
    m = Model('reception')
    m.mat('#e4e2de', .25).lathe([(3, 0), (3, 1.05), (3.1, 1.05), (3.1, 1.1), (2.5, 1.1), (2.5, 0)], 48, cap=False)
    m.mat(GOLD).torus(0, .9, 0, 3.01, .03, 48, 4).torus(0, .15, 0, 3.01, .03, 48, 4)
    m.mat('#ffe8c0', .3, 0, 3).torus(0, 1.03, 0, 3.03, .015, 48, 4)
    return m.finish(ao=.5)

@model
def payphones():
    m = Model('payphones')
    for i in range(5):
        x = (i - 2) * .8
        m.mat('#8a8478', .5, .5).box(x, 1.4, 0, .7, .9, .08)
        m.mat(STEEL).box(x, 1.4, .1, .3, .5, .14, .01)
        m.mat(BLACK).box(x - .08, 1.45, .2, .06, .24, .06, .02)
        for k in range(9): m.mat(CHROME).box(x + .03 + (k % 3) * .035, 1.45 - (k // 3) * .035, .172, .025, .025, .01)
        m.mat('#ffd080', .3, 0, 2).box(x, 1.8, .05, .5, .05, .02)
        m.mark(f'p{i}', x, 1.5, .2)
    return m.finish(ao=.5)

@model
def spices():
    m = Model('spices', 11)
    m.mat('#5a3c26', .7).box(0, .4, 0, 2.4, .8, 1.0)
    cols = ['#b8401a', '#d89a20', '#7a5a2a', '#8a2a1a', '#6a7a2a', '#c86a20', '#e0c070', '#5a3a20']
    for i in range(8):
        x, z = -.9 + (i % 4) * .6, -.22 + (i // 4) * .45
        m.mat('#a89878', .95).lathe([(.2, 0), (.26, .15), (.25, .25)], 12, (x, .8, z), cap=False)
        m.mat(cols[i], .95).lathe([(.24, .22), (.15, .35), (0, .5)], 12, (x, .8, z), cap=False)
    return m.finish(dist=.3)

@model
def bamboo():
    m = Model('bamboo', 12)
    for i in range(14):
        x, z = m.rng.uniform(-.8, .8), m.rng.uniform(-.5, .5); h = m.rng.uniform(3, 5); lx = m.rng.uniform(-.4, .4)
        m.mat('#5a7a30', .4).tube([(x, 0, z), (x + lx * .3, h * .5, z), (x + lx, h, z)], .035, 6, .02)
        for k in range(1, 8): f = k / 8; m.mat('#3a5020', .5).cyl(x + lx * f * f, h * f, z, .04, .02, 6)
        for k in range(10):
            f = m.rng.uniform(.55, 1); c = Vector((x + lx * f * f, h * f, z)); a = m.rng.uniform(0, tau)
            d = Vector((cos(a) * .5, -.2, sin(a) * .5)); s = Vector((-sin(a), 0, cos(a))) * .04
            V = [c, c + d * .5 + s, c + d, c + d * .5 - s]
            m.mat('#4a7a28', .6).sheet(V, [(0, 1, 2, 3)], .005)
    return m.finish(ao=0)

@model
def gull():
    m = Model('gull')
    m.mat('#e8e8e8', .7).ball(0, 0, 0, .1, 8, (.8, .8, 2.5))
    for s in (-1, 1):
        V = [(0, 0, .1), (s * .35, .1, .08), (s * .7, .02, -.1), (s * .3, .08, -.08), (0, 0, -.1)]
        m.mat('#b8bcc0', .7).sheet(V, [(0, 1, 3, 4), (1, 2, 3)])
    return m.finish(ao=0)

# ------------------------------------------------------------------ spacecraft and flight
@model
def kuang():
    """Kuang Grade Mark Eleven's sting: an obsidian shark."""
    m = Model('kuang')
    ob = Mat('#0c0e14', .08, 1)
    prof = [(-4.2, .08, .14, 0), (-3.4, .16, .24, 0), (-2.4, .32, .42, .02), (-1.2, .55, .68, .05), (0, .72, .85, .08), (1.0, .74, .84, .08), (2.0, .64, .68, .05), (2.8, .5, .48, 0), (3.5, .32, .28, -.04), (4.0, .14, .12, -.06), (4.3, .02, .02, -.08)]
    secs = []
    for (z0, *p0), (z1, *p1) in zip(prof, prof[1:]):
        for k in range(3): t = k / 3; secs.append((z0 + (z1 - z0) * t, *[u + (v - u) * t for u, v in zip(p0, p1)]))
    secs.append(prof[-1])
    m.mat(ob).loft(secs, 24)
    def fin(pts, d, axis, at=(0, 0, 0)): m.mat(ob).prism(pts, d, axis, at, bev=d * .4)
    fin([(1.0, .8), (-.6, .7), (-1.2, 2.3), (-.5, 1.9), (.3, 1.3)], .14, 'x')
    fin([(-3.8, .1), (-4.4, .9), (-5.6, 2.4), (-5.0, .9), (-4.7, 0), (-5.3, -1.5), (-4.5, -.8), (-3.8, -.1)], .1, 'x')
    fin([(-2.6, .35), (-3.0, .3), (-3.2, .8)], .06, 'x'); fin([(-2.6, -.3), (-3.0, -.25), (-3.2, -.7)], .06, 'x')
    for s in (-1, 1):
        m.push(s * .55, -.4, 1.0, rz=s * -.3); fin([(0, .7), (0, -.6), (s * 2.6, -1.6), (s * 1.6, -.3)], .1, 'y'); m.pop()
        m.push(s * .3, -.3, -1.8, rz=s * -.4); fin([(0, .3), (0, -.3), (s * .8, -.7)], .06, 'y'); m.pop()
        for i in range(5): m.mat('#40ffc0', .2, 0, 4).box(s * (.70 - i * .0), .05, 1.75 - i * .17, .06, .55, .035)
        m.mat('#ff3060', .2, 0, 6).ball(s * .40, .12, 3.1, .07, 8)
        m.mat('#60a0ff', .2, 0, 2.5).tube([(s * (q[1] + .005), q[3], q[0]) for q in secs[3:27]], .015, 4)
    m.mat('#60a0ff', .2, 0, 3).tube([(0, q[2] + q[3] + .005, q[0]) for q in secs[3:28]], .02, 4)
    return m.finish(ao=.3, angle=60)

@model
def icebreaker():
    """The cowboy's point of view made visible: a faceted dart of light."""
    m = Model('icebreaker')
    m.mat('#101820', .1, 1).loft([(-1.2, .05, .05), (-.4, .45, .18), (.4, .3, .14), (1.6, .01, .01)], 4, smooth=False)
    for s in (-1, 1):
        m.mat('#101820', .1, 1).prism([(s * .3, .2), (s * 1.3, -.9), (s * 1.2, -1.1), (s * .2, -.7)], .05, 'y')
        m.mat('#40e0ff', .2, 0, 6).tube([(s * .3, 0, .2), (s * 1.3, 0, -.9)], .03, 4).tube([(0, 0, 1.6), (s * .3, 0, .4), (s * .45, 0, -.4)], .025, 4)
    m.mat('#a0f0ff', .2, 0, 8).ball(0, 0, -1.0, .15, 8)
    return m.finish(ao=0)

def hullmats(): return [Mat('#c8c8c4', .5, .3), Mat('#a8aaa8', .55, .3), Mat('#8a8c90', .5, .5), Mat('#d8d6d0', .45, .2), Mat('#5a5e64', .5, .6)]

@model
def garvey():
    """Marcus Garvey: a nine-metre steel drum."""
    m = Model('garvey', 21); R = m.rng
    base = Mat('#6a6a64', .6, .6)
    m.mat(base).lathe([(.6, -4.5), (1.0, -4.2), (1.0, 3.6), (.8, 4.3), (.5, 4.5)], 20, axis='z')
    cols = ['#7a7468', '#5a6068', '#8a6a50', '#6a7060', '#9a9488', '#a83a28', '#c89a28', '#3a7a40']
    for i in range(46):
        a = R.uniform(0, tau); z = R.uniform(-3.8, 3.2); w = R.uniform(.3, .9); l = R.uniform(.4, 1.4)
        m.mat(R.choice(cols), .65, .4).lathe([(1.03, z), (1.03, z + l)], 4, axis='z', a0=a, a1=a + w, cap=False)
    for z in (-3.5, -1.5, .5, 2.5): m.mat(GUN).torus(0, 0, z, 1.04, .06, 20, 4, 'z')
    m.mat(GUN).lathe([(.5, -4.4), (.4, -4.8), (.8, -5.8), (.75, -5.8), (.3, -4.9)], 16, axis='z', cap=False)
    m.mat('#ff9040', .3, 0, 6).cyl(0, 0, -4.95, .35, .05, 12, 'z')
    for i in range(4):
        a = i / 4 * tau + .78; c, s = cos(a), sin(a)
        m.mat('#8a8478', .5, .6).cyl(c * 1.25, s * 1.25, -2.5, .3, 2.4, 10, 'z', bev=.1)
        m.mat(GUN).rod((c, s, -2), (c * 1.25, s * 1.25, -2), .06).lathe([(.1, -3.7), (.2, -4.1)], 8, (c * 1.25, s * 1.25, 0), 'z', cap=False)
    m.mat(GUN).rod((0, 1, 1), (0, 2.6, .6), .03).rod((.3, 1, -1), (.8, 2, -1.5), .02)
    m.mat('#b0aca0', .5, .4).push(0, 2.6, .6, rx=.6).lathe([(0, 0), (.4, .1), (.6, .3)], 12, cap=False).pop()
    m.mat('#ffc060', .3, 0, 4).box(0, .55, 4.25, .5, .15, .1)
    m.mat('#ff2010', .3, 0, 6).ball(1.05, 0, 1, .06, 6); m.mat('#20ff40', .3, 0, 6).ball(-1.05, 0, 1, .06, 6)
    m.mat(STEEL).torus(0, 0, 4.5, .5, .08, 16, 5, 'z')
    for i in range(3): m.mat(BLACK).tube([(1.02 * cos(.2 + i * .1), 1.02 * sin(.2 + i * .1) + .03, z) for z in (-3, -1, 1, 3)], .03, 4)
    return m.finish(dist=1.5)

@model
def haniwa():
    """Haniwa: a sleek insectile yacht."""
    m = Model('haniwa', 5)
    g1, g2 = Mat('#7c8088', .3, .7), Mat('#4a4e56', .35, .7)
    m.mat(g1).loft([(-22, .5, .4), (-18, 2.5, 2), (-10, 4, 3.2), (-4, 3.2, 2.6), (-1, 1.6, 1.4)], 24)
    m.loft([(-1.5, 1.4, 1.2), (2, 3, 2.4), (9, 3.2, 2.5), (13, 1.8, 1.5)], 24)
    m.mat(g2).loft([(12.5, 1.2, 1), (15, 2.2, 1.8), (19, 1.8, 1.4), (23, .2, .15)], 20)
    for z in (-18, -15, -12, -9, -6): r = {18: 2.5, 15: 3.1, 12: 3.65, 9: 3.9, 6: 3.55}[-z]; m.mat(g2).lathe([(r * 1.01, z), (r * 1.03, z + .3), (r * 1.01, z + .6)], 24, axis='z', cap=False, sz=.8)
    m.mat('#ffd8a0', .2, 0, 4).loft([(16, 2.12, .3, .5), (19, 1.85, .3, .45), (21, 1.1, .2, .3)], 16)
    for s in (-1, 1):
        for i in range(8): m.mat('#ffe0b0', .2, 0, 3).box(s * 3.15, .3, 3 + i * .8, .1, .25, .5)
        m.mat(g2).prism([(s * 3, -6), (s * 11, -16), (s * 11, -19), (s * 2.5, -15)], .2, 'y', bev=.08)
        m.mat(g1).lathe([(.8, -20), (1.2, -18), (1.2, -13), (.6, -11)], 14, (s * 11, 0, 0), 'z')
        m.mat('#80b0ff', .2, 0, 8).cyl(s * 11, 0, -20.05, .7, .1, 12, 'z')
        for z in (3, 8): m.mat(g2).tube([(s * 2, -1.8, z), (s * 3.5, -3.5, z + .5), (s * 2.2, -5.5, z + 1), (s * 1.2, -6, z + 1)], .25, 6, .12)
        m.mat(g2).tube([(s * .8, 1, 20), (s * 2, 3, 24), (s * 3, 3.5, 28)], .08, 4, .03)
    m.mat('#d8d8d0', .7).tube([(0, -2.3, 5.5), (.5, -3.5, 5), (0, -5, 4.5)], .5, 10)
    m.mark('dock', 0, -6, 6)
    return m.finish(dist=4)

@model
def freeside():
    """Freeside: a blunt white spindle. Long axis z, Straylight at +z."""
    m = Model('freeside', 31); R = m.rng; H = hullmats()
    prof = lambda z: 20 * max(0, 1 - (abs(z) / 100) ** 2.6) ** .6
    m.mat(H[0]).lathe([(max(.5, prof(z)), z) for z in range(-100, 101, 5)], 40, axis='z')
    for z in range(-80, 81, 10):
        r = prof(z); m.mat(H[2] if z % 20 else H[4]).lathe([(r * .99, z - 1.2), (r + .8, z - .8), (r + .8, z + .8), (r * .99, z + 1.2)], 40, axis='z', cap=False)
    for i in range(8):
        a = i / 8 * tau
        m.push(rz=a)
        m.mat(H[4]).box(0, 20.2, 0, 1.2, 1.2, 110)
        for z in (-40, 0, 40):
            if i % 2: m.mat('#3a4050', .3, .8).box(0, 30, z, .3, 18, 22); m.mat(H[2]).box(0, 30, z, .6, 18, .8).box(0, 39, z, .6, .6, 22)
            else:
                m.mat(H[3]).ball(0, 20.5, z, 5, 12, (1, .6, 1.4)); m.greeble(-3, z + 8, 3, z + 16, 19.6, 8, 2, H, 1, 3)
        m.pop()
    for k in range(260):
        a = R.uniform(0, tau); z = R.uniform(-75, 75); r = prof(z) + .05
        m.push(cos(a) * r, sin(a) * r, z, rz=a)
        if k % 3: m.mat(R.choice(['#ffd8a0', '#ffe8c0', '#a0d0ff']), .3, 0, 3).box(0, 0, 0, .3, .5, R.uniform(1, 4))
        else: m.mat(R.choice(H)).box(.3, 0, 0, 1.2, R.uniform(1.5, 4), R.uniform(2, 6))
        m.pop()
    # docks at -z
    m.mat(H[2]).cyl(0, 0, -108, 3, 20, 16, 'z').torus(0, 0, -112, 10, 1.5, 24, 6, 'z')
    for i in range(6): a = i / 6 * tau; m.rod((0, 0, -112), (cos(a) * 10, sin(a) * 10, -112), .6)
    # Villa Straylight: a gothic growth on the tip
    S = [Mat('#6a625a', .7, .2), Mat('#8a8070', .7, .2), Mat('#4a4644', .6, .4), Mat('#a89a80', .6, .3)]
    for i in range(70):
        z = R.uniform(72, 112); a = R.uniform(0, tau); r = prof(min(z, 99)) * R.uniform(.6, 1.05) if z < 98 else R.uniform(0, 6)
        sz = R.uniform(2, 6)
        m.push(cos(a) * r, sin(a) * r, z, R.uniform(0, 3), R.uniform(-.6, .6), a - pi / 2).mat(R.choice(S))
        k = R.random()
        if k < .4: m.box(0, 0, 0, sz, sz * 1.5, sz); m.lathe([(sz * .7, sz * .75), (0, sz * 2)], 4, smooth=False)
        elif k < .7: m.cyl(0, sz * .5, 0, sz * .5, sz * 2.5, 8); m.lathe([(sz * .6, sz * 1.75), (0, sz * 3.2)], 8)
        else: m.ball(0, 0, 0, sz * .8, 10)
        m.mat('#ffb860', .3, 0, 4).box(0, sz * .3, sz * .52, sz * .2, sz * .5, .3)
        m.pop()
    m.mat(S[2]).lathe([(5, 95), (3, 115), (.3, 135)], 10, axis='z')
    return m.finish(dist=12, rays=8)

@model
def zion():
    m = Model('zion', 41); R = m.rng
    cols = [Mat(c, .7, .4) for c in ('#7a6a58', '#5a6460', '#8a8070', '#6a5040', '#a03a28', '#c8a030', '#3a7040', '#707880')]
    n = 28
    for i in range(n):
        a = i / n * tau; m.push(cos(a) * 30, 0, sin(a) * 30, ry=-a)
        m.mat(R.choice(cols[:4] + cols[7:])).cyl(0, 0, 0, 5 + R.uniform(-.5, .8), 7.2, 10, 'z')
        for k in range(4): m.mat(R.choice(cols)).box(R.uniform(-3, 3), R.choice([-5, 5]), R.uniform(-3, 3), R.uniform(1, 4), 1, R.uniform(1, 4))
        m.mat('#ffc070', .3, 0, 4).box(5.3, R.uniform(-1, 1), 0, .3, .8, 1.5)
        m.pop()
    for i in range(5): a = i / 5 * tau; m.mat(cols[1]).rod((0, 0, 0), (cos(a) * 28, 0, sin(a) * 28), 1.2, 8)
    m.mat(cols[2]).cyl(0, 0, 0, 7, 24, 14, bev=1.5)
    for i in range(40):
        c = Vector((R.gauss(0, 8), R.choice([-1, 1]) * R.uniform(12, 34), R.gauss(0, 8)))
        m.push(c.x, c.y, c.z, R.uniform(0, 3), R.uniform(0, 3)).mat(R.choice(cols))
        if R.random() < .5: m.cyl(0, 0, 0, R.uniform(2, 4), R.uniform(5, 12), 10, bev=.5)
        else: m.box(0, 0, 0, R.uniform(3, 7), R.uniform(3, 7), R.uniform(3, 8), .3)
        m.mat('#ffb060', .3, 0, 4).box(0, 0, 0, 0.8, .8, 8.5)
        m.pop(); m.mat(GUN).rod(c, (0, c.y * .6, 0), .4, 5)
    m.mat(cols[3]).torus(0, 30, 0, 12, 2.5, 20, 8)
    return m.finish(dist=8, rays=8)

@model
def scooter():
    m = Model('scooter')
    f = Mat('#b0a890', .5, .7)
    for s in (-1, 1):
        m.mat(f).tube([(s * .4, 0, -1.2), (s * .45, 0, .6), (s * .15, .3, 1.4)], .03).tube([(s * .4, 0, -1.2), (s * .3, .7, -.8), (s * .15, .3, 1.4)], .03)
        for z in (-1.2, -.4, .5): m.rod((s * .42, 0, z), (-s * .42, 0, z), .025)
        m.mat('#c8c8c0', .4, .5).cyl(s * .6, .1, -.7, .18, .9, 12, 'z', bev=.08)
    m.mat(GUN).lathe([(.15, -1.1), (.12, -1.3), (.3, -1.7)], 12, (0, .2, 0), 'z', cap=False)
    m.mat('#ffa050', .3, 0, 8).cyl(0, .2, -1.35, .13, .05, 10, 'z')
    m.mat(DARK).box(0, .15, .3, .5, .1, .5).box(0, .15, -.5, .5, .1, .5).box(0, .5, .9, .4, .25, .1)
    m.mat('#40ff80', .3, 0, 3).box(0, .52, .84, .25, .12, .01)
    return m.finish(ao=.5)

@model
def nightwing():
    m = Model('nightwing')
    c = Mat('#1a1c22', .7)
    for s in (-1, 1):
        V = [(0, 1.2, 2.2), (s * 5, 1.0, -1.2), (s * 2.5, 1.25, -.9), (0, 1.2, -1.4)]
        m.mat(c).sheet(V, [(0, 1, 2), (0, 2, 3)], .03)
        m.mat(GUN).rod((0, 1.2, 2.2), (s * 5, 1.0, -1.2), .04).rod((0, 1.2, 1), (s * .6, -.6, .3), .025).rod((s * 2.5, 1.1, .5), (s * .5, -.3, 0), .01, 3)
    m.mat(GUN).rod((0, 1.2, 2.2), (0, 1.2, -1.6), .04).rod((-.6, -.6, .3), (.6, -.6, .3), .025)
    m.mat('#22252a', .5, .3).loft([(-1.2, .1, .1, -.2), (-.5, .4, .35, -.2), (.6, .4, .35, -.2), (1.3, .1, .1, -.25)], 12)
    m.mat('#40ff80', .3, 0, 3).box(0, .16, .3, .3, .02, .2)
    return m.finish(ao=.3)

@model
def glider():
    """Butterfly microlight drone."""
    m = Model('glider')
    m.mat('#d8d8d8', .4).loft([(-1.5, .05, .05), (0, .2, .2), (1.2, .15, .15), (1.5, .02, .02)], 8)
    for s in (-1, 1):
        for (pts, c) in (([(0, .6), (1.5, 1.4), (3, 1.0), (2.6, -.1), (0, -.2)], '#e07a20'), ([(0, -.1), (2.2, -.2), (1.8, -1.4), (.6, -1.6)], '#d8a020')):
            V = [(s * x, .1 + x * .08, z) for x, z in pts]; n = len(V)
            F = [(0, i, i + 1) for i in range(1, n - 1)]
            m.mat(c, .5, 0, .3).sheet(V, F, .02)
            cx, cz = sum(p[0] for p in pts) / n, sum(p[1] for p in pts) / n
            V2 = [(s * (cx + (x - cx) * .55), .12 + (cx + (x - cx) * .55) * .08, cz + (z - cz) * .55) for x, z in pts]
            m.mat('#1a2a6a', .5).sheet(V2, F, .06)
    m.mat('#ff2020', .2, 0, 5).ball(0, -.1, 1.3, .08, 6)
    return m.finish(ao=0)

@model
def hover():
    m = Model('hover')
    m.mat(RUBBER).loft([(-6, 2.5, .6, .6), (-5, 3.2, .7, .7), (5, 3.2, .7, .7), (6.5, 2, .5, .6)], 16, power=4)
    m.mat('#c8ccd0', .4, .3).loft([(-5, 2.4, .6, 1.6), (4, 2.4, .6, 1.6), (5.5, 1.5, .3, 1.4)], 16, power=4)
    m.mat('#101820', .1, .8).loft([(-3, 1.8, .6, 2.4), (2.5, 1.8, .6, 2.4), (3.8, 1.4, .2, 2.1)], 12, power=4)
    for s in (-1, 1): m.mat(GUN).torus(s * 1.4, 3.2, -4.5, 1.2, .2, 20, 6, 'z'); m.mat('#ff3020', .3, 0, 4).box(s * 2.45, 1.7, 0, .05, .1, 8)
    return m.finish(ao=.5)

@model
def lifeboat():
    m = Model('lifeboat')
    m.mat('#4a4e56', .35, .7).loft([(-5, 1.2, 1), (-2.5, 2.2, 1.8), (1.5, 1.8, 1.4), (5.5, .2, .15)], 20)
    m.mat('#ffd8a0', .2, 0, 4).loft([(-1.5, 2.12, .3, .5), (1.5, 1.85, .3, .45), (3.5, 1.1, .2, .3)], 16)
    m.mat(BLACK).cyl(0, 0, -5.02, 1, .05, 16, 'z')
    return m.finish(ao=.3)

@model
def tower():
    """Blue neon RCA-like data spire, unit-ish: 10 wide, 60 tall."""
    m = Model('tower')
    body = Mat('#060a18', .2, .8); edge = Mat('#3a80ff', .2, 0, 4)
    tiers = [(10, 0, 30, 6), (8, 30, 42, 5), (6, 42, 50, 4), (4, 50, 56, 3), (2.4, 56, 60, 2.4)]
    for w, y0, y1, d in tiers:
        m.mat(body).slab(-w / 2, y0, -d / 2, w / 2, y1, d / 2)
        m.mat(edge)
        for sx in (-1, 1):
            for sz in (-1, 1): m.box(sx * w / 2, (y0 + y1) / 2, sz * d / 2, .15, y1 - y0, .15)
            m.box(0, y1, sx * d / 2, w, .15, .15).box(sx * w / 2, y1, 0, .15, .15, d)
        for i in range(1, int(w)):
            x = -w / 2 + i
            for sz in (-1, 1): m.mat('#2050c0', .2, 0, 1.5).box(x, (y0 + y1) / 2, sz * d / 2, .06, y1 - y0 - 1, .06)
    for i in range(9):
        a = i / 8 * pi; m.mat('#80c0ff', .2, 0, 5).rod((0, 60, 0), (cos(a) * 3, 60 + sin(a) * 3, 0), .08, 4)
    m.rod((0, 60, 0), (0, 68, 0), .1, 4, .02)
    return m.finish(ao=0)

@model
def leech():
    m = Model('leech')
    for i in range(5):
        m.push(rz=i / 5 * pi).mat('#ff4080' if i % 2 else '#ffb040', .2, 0, 4).prism([(0, 1.2), (.35, 0), (0, -1.2), (-.35, 0)], .02, 'y').pop()
    return m.finish(ao=0)

# ------------------------------------------------------------------ worn accessories, in head space:
# origin between the eyes, +z forward. Fitted per body at runtime.
@model
def mirrors():
    m = Model('mirrors')
    for s in (-1, 1):
        m.push(s * .033, .002, .012, ry=s * .3).mat('#e8ecf4', .1, .85).ball(0, 0, 0, .02, 16, (1.3, .8, .35)).pop()
    m.mat(CHROME).box(0, .006, .02, .024, .006, .006, .002)
    return m.finish(ao=0)

@model
def shades():
    m = Model('shades')
    for s in (-1, 1): m.push(s * .033, 0, .022, ry=s * .2).mat('#08080a', .08, .6).box(0, 0, 0, .058, .045, .01, .004).pop(); m.mat(BLACK).rod((s * .062, .01, .015), (s * .078, .01, -.09), .004, 4)
    m.box(0, .012, .026, .02, .008, .008)
    return m.finish(ao=0)

@model
def specs():
    m = Model('specs')
    for s in (-1, 1):
        m.mat(GOLD).torus(s * .032, 0, .02, .02, .002, 16, 4, 'z').rod((s * .052, .005, .018), (s * .076, .01, -.09), .002, 3)
        m.mat('#a86070', .1, .5).cyl(s * .032, 0, .02, .019, .003, 14, 'z')
    m.mat(GOLD).rod((-.012, .004, .022), (.012, .004, .022), .002, 3)
    return m.finish(ao=0)

@model
def patch():
    m = Model('patch')
    m.mat('#d8d4cc', .8).ball(.033, 0, .016, .02, 12, (1.5, 1.1, .4))
    return m.finish(ao=0)

@model
def headband():
    m = Model('headband', 2)
    m.mat('#7a2a3a', .8).lathe([(.083, .035), (.086, .05), (.083, .068)], 24, (0, 0, -.085), cap=False, sz=1.22)
    for i in range(24):
        a = i / 24 * tau; m.push(cos(a) * .087, .05 + (i % 2) * .006 - .003, -.085 + sin(a) * .106, ry=-a).mat('#d8c070', .6).box(0, 0, 0, .003, .004, .016).pop()
    return m.finish(ao=0)

@model
def dreads():
    return _dreads('dreads', ['#1a120e', '#241a14', '#2e221a'], 70, .36)
@model
def dreads2():
    return _dreads('dreads2', ['#5e5a54', '#77736c', '#8c8880'], 60, .32)
def _dreads(name, cols, n, L):
    """Many thin locks falling from the scalp around the sides and back."""
    m = Model(name, 4); R = m.rng
    def scalp(a, t, k=1.0):
        # t runs from the crown (0) to the hairline (1), which sits high over the brow and low at the nape
        f = cos(a); low = -.25 + (.62 if f > 0 else .35) * f
        el = pi / 2 - (pi / 2 - low) * t
        return Vector((sin(a) * cos(el) * .094 * k, .035 + sin(el) * .1 * k, -.085 + cos(a) * cos(el) * .11 * k))
    NA, NT = 32, 10
    V = [scalp(i / NA * tau, j / NT, 1 - .06 * max(0, j / NT - .85) / .15) for j in range(NT + 1) for i in range(NA)]
    m.mat(cols[0], .95).mesh(V, [(j * NA + i, j * NA + (i + 1) % NA, (j + 1) * NA + (i + 1) % NA, (j + 1) * NA + i) for j in range(NT) for i in range(NA)], True)
    for i in range(n):
        a = pi + (i / (n - 1) * 2 - 1) * 2.2 + R.uniform(-.05, .05)
        t = R.uniform(.25, .95); p = scalp(a, t, .97); out = Vector((sin(a), 0, cos(a)))
        l = L * R.uniform(.65, 1.1); w = R.uniform(-.02, .02); side = Vector((out.z, 0, -out.x))
        rad = .112 + R.uniform(0, .025); c = Vector((0, 0, -.085))
        q1 = c + out * rad + Vector((0, .03 + R.uniform(-.01, .03), 0))
        back = Vector((0, 0, -.03))
        pts = [p, scalp(a, (t + 1) / 2, 1.1), q1]
        for k in range(1, 5):
            t = k / 4
            pts.append(q1 + out * (.02 + .05 * t * t) + side * (w * t + .008 * sin(t * 7 + i)) + back * t + Vector((0, -l * t, 0)))
        m.mat(R.choice(cols), .95).tube(pts, R.uniform(.008, .011), 5, .006)
    for i in range(14):  # locks combed back from the hairline
        a = (i / 13 * 2 - 1) * .95; sg = 1 if a >= 0 else -1
        pts = [scalp(a + sg * k * .28, max(.3, 1 - k * .16), 1.0 + .02 * k) for k in range(5)]
        m.mat(R.choice(cols), .95).tube(pts, .009, 5, .011)
    return m.finish(ao=.5, dist=.04, rays=6, angle=100)

@model
def dreadbag():
    m = Model('dreadbag')
    m.mat('#4a2a5a', .95).ball(0, .06, -.1, .112, 16, (.95, .95, 1.15)).ball(0, .02, -.2, .1, 12)
    for i, c in enumerate(['#a02a20', '#c8a020', '#2a7a3a']): m.mat(c, .9).lathe([(.1, .045 + i * .012), (.1, .057 + i * .012)], 24, (0, 0, -.085), cap=False, sz=1.12)
    return m.finish(ao=.4)

@model
def softs():
    m = Model('softs', 3)
    for i in range(7):
        m.mat(['#ff40a0', '#40e0ff', '#ffe040', '#60ff60', '#a060ff'][i % 5], .2, 0, 2).rod((.08, .01 + i * .004, -.1), (.13 + m.rng.random() * .03, .03 + (i - 3) * .02, -.12 - m.rng.random() * .05), .006, 4, .002)
    return m.finish(ao=0)

@model
def crest():
    m = Model('crest')
    for i in range(9):
        a = -.3 + i * .25; y, z = .03 + cos(a) * .1, -.09 + sin(-a) * .11
        m.mat('#e050a0', .8).rod((0, y, z), ((i % 3 - 1) * .012, y + cos(a) * .09, z - sin(a) * .09), .018, 5, .003)
    return m.finish(ao=0)

@model
def helmet():
    m = Model('helmet')
    m.mat('#d8d8d4', .35).ball(0, -.02, -.09, .17, 20)
    m.mat('#c89030', .05, 1).ball(0, -.01, -.03, .15, 16, (1, .8, 1))
    m.mat(GUN).torus(0, -.16, -.09, .12, .025, 20, 6)
    return m.finish(ao=0)

@model
def strawhat():
    m = Model('strawhat')
    m.mat('#b89a60', .9).lathe([(0, .16), (.085, .15), (.095, .08), (.22, .05), (.22, .042), (.095, .07)], 28, (0, 0, -.09))
    m.mat(BLACK).cyl(0, .095, -.09, .097, .025, 20)
    return m.finish(ao=0)

@model
def ratzarm():
    """Grubby pink prosthesis along -x from the elbow (right forearm)."""
    m = Model('ratzarm'); pk = Mat('#c89088', .45)
    m.mat(pk).lathe([(.05, .02), (.058, -.05), (.05, -.2), (.04, -.26)], 12, axis='x')
    for i in range(4): m.mat(GUN).torus(-.06 - i * .05, 0, 0, .056 - i * .004, .006, 12, 4, 'x')
    m.mat(STEEL).rod((0, .06, 0), (-.24, .045, 0), .008)
    m.mat(GUN).ball(-.27, 0, 0, .035, 10)
    for s in (-1, 0, 1): m.mat(pk).tube([(-.28, 0, s * .02), (-.34, .0, s * .045), (-.4, -.03, s * .03)], .012, 6, .006)
    return m.finish(ao=.4)

@model
def claws():
    m = Model('claws')
    for i in range(4): m.mat(CHROME).prism([(0, -.005), (-.06, 0), (0, .005)], .002, 'z', (-.16, -.005, -.03 + i * .02))
    return m.finish(ao=0)

@model
def sling():
    """Deck and construct slung on the back; origin at the chest."""
    m = Model('sling')
    m.mat('#2a2c30', .35, .6).box(0, 0, 0, .42, .3, .06, .01)
    m.mat('#141416', .4, .4).box(0, -.05, -.05, .26, .09, .05, .005)
    m.mat('#ff6020', .3, 0, 4).box(.1, -.05, -.077, .015, .015, .005)
    m.mat(RUBBER).box(0, .08, -.005, .44, .03, .07)
    return m.finish(ao=.3)

if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = []
    for k, f in REG.items():
        if only and k not in only: continue
        try: out.append(f())
        except Exception:
            import traceback; traceback.print_exc(); print('FAIL', k)
    save_pack(f'{ROOT}/models/hero.bin' if not only else '/tmp/work/hero_test.bin', out)
