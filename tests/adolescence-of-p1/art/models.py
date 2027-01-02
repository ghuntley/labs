# blender -b --python models.py [-- name ...]
# Hero assets modelled in Blender: 1970s mainframes, the cryogenic lab, offices, cars.
# Fronts face +z and origins sit on the floor. Marks named a*/b* bound the panels the game lights up.
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from kit import Model, Mat, save_pack, ROOT, PAINT, WOOD, CLOTH, PLAIN, LEAF, SEAMED

pi, sin, cos, tau = math.pi, math.sin, math.cos, math.tau
REG = {}
def model(f): REG[f.__name__] = f; return f

STEEL = Mat('#9a9ea4', .35, 1); CHROME = Mat('#d8dce2', .14, 1); DARK = Mat('#1e1f22', .5, .3); BLACK = Mat('#0e0e10', .6)
BRASS = Mat('#b08a48', .3, 1); RUBBER = Mat('#151515', .85); GLASS = Mat('#10161c', .06, .8)
GREY = Mat('#b9b7ae', .45, .1, k=SEAMED); GREY2 = Mat('#8e8f8c', .5, .2); BLUE = Mat('#3f6a9c', .38, .1); BLUE2 = Mat('#2c4c78', .4, .1)
RED = Mat('#a8322a', .38, .1); CREAM = Mat('#d6cfba', .45); WALNUT = Mat('#5a3a24', .45, k=WOOD); OAK = Mat('#9a7448', .55, k=WOOD); PAPER = Mat('#e6e2d4', .9, k=PLAIN)
BODY = Mat('#7c8288', .45, .3, k=SEAMED)

def panel(m, k, x0, y0, x1, y1, z):
    """A dark recess the game fills with lamps or a screen."""
    m.mat(BLACK).slab(x0, y0, z - .01, x1, y1, z)
    m.mark('a' + k, x0, y0, z + .004); m.mark('b' + k, x1, y1, z + .004)

def vents(m, x, y, z, w, n, gap=.03, mat=BLACK):
    m.mat(mat)
    for i in range(n): m.box(x, y + i * gap, z, w, gap * .45, .008)

def keys(m, x, y, z, cols=12, rows=4, p=.024, c='#d8d4c8'):
    m.mat(BLACK).box(x, y, z, cols * p + .02, .008, rows * p + .02)
    for r in range(rows):
        for k in range(cols):
            m.mat('#b03a2a' if (k == cols - 1 and r % 2) else c, .5).box(x + (k - (cols - 1) / 2) * p + (r % 2) * .004, y + .008, z + (r - (rows - 1) / 2) * p, p * .78, .012, p * .78)

def buttons(m, x, y, z, n, p=.05, cols=('#e8e0c8', '#e8e0c8', '#d8a020', '#c02a20', '#3a7ac0')):
    for i in range(n): m.mat(cols[i % len(cols)], .35, 0, .6 if i % 3 == 0 else 0).box(x + (i - (n - 1) / 2) * p, y, z, p * .7, p * .7, .02)

def cabinet(m, w, h, d, body=GREY, door=BLUE, doors=2, y0=.08):
    m.mat(DARK).box(0, y0 / 2, 0, w - .06, y0, d - .06)
    m.mat(body).box(0, y0 + (h - y0) / 2, 0, w, h - y0, d, .012)
    m.mat(CHROME).box(0, h - .03, d / 2, w, .025, .012)
    dw = (w - .06) / doors
    for i in range(doors):
        x = -w / 2 + .03 + dw * (i + .5)
        m.mat(door).box(x, y0 + (h - y0) / 2 - .02, d / 2 + .008, dw - .02, h - y0 - .12, .02, .006)
        hx = 1 if i % 2 == 0 else -1
        m.mat(CHROME).box(x + (dw / 2 - .06) * hx, 1.0, d / 2 + .03, .02, .16, .03, .005)
        for y in (y0 + .25, h - .3): m.mat(STEEL).cyl(x - (dw / 2 - .008) * hx, y, d / 2 + .012, .008, .07, 6)
    # a lid that overhangs, and a cable duct on the back
    m.mat(body).box(0, h + .008, 0, w + .012, .016, d + .012, .005)
    m.mat(DARK).box(w * .25, .3, -d / 2 - .03, .16, .4, .06)

def typewriter_at(m, x, y, z, body='#6f86a0', s=1):
    m.push(x, y, z, sc=s)
    m.mat(body, .35, .1).prism([(-.2, 0), (.2, 0), (.2, .05), (.04, .12), (-.08, .17), (-.2, .15)], .46, 'x', bev=.015, seg=2)
    m.push(0, .088, .12, rx=.41); keys(m, 0, 0, 0, 12, 4, .026, '#3a3c40'); m.mat('#3a3c40', .5).box(0, .0, .065, .18, .012, .018); m.pop()
    m.mat(RUBBER).cyl(0, .17, -.1, .025, .4, 12, 'x')
    for sx in (-1, 1): m.mat(DARK).cyl(sx * .245, .17, -.1, .03, .03, 12, 'x')
    m.mat(CHROME).ball(0, .165, -.06, .018, 8).box(0, .19, -.07, .36, .006, .006)
    m.push(0, .18, -.12, rx=-.25).mat(PAPER).box(0, .1, 0, .22, .2, .003).pop()
    m.pop()

# ------------------------------------------------------------------ the computer room
@model
def cpu():
    """A mid-sized mainframe processor with its operator panel."""
    m = Model('cpu')
    cabinet(m, 1.6, 1.6, .8, GREY, BLUE, 2)
    m.mat(GREY2).box(0, 1.25, .43, 1.3, .5, .04, .01)
    panel(m, '0', -.58, 1.14, .58, 1.44, .455)
    m.mat(DARK).box(0, 1.07, .455, 1.2, .1, .012)
    for i in range(24): m.mat(CHROME).rod((-.55 + i * .048, 1.07, .46), (-.55 + i * .048, 1.085 + (i % 3) * .008, .5), .005, 4)
    m.mat('#c01a14', .3).cyl(.7, 1.42, .43, .035, .05, 12, 'z')
    m.mat(CHROME).box(-.5, 1.55, .405, .3, .03, .01)
    vents(m, -.4, .2, .42, .5, 6); vents(m, .4, .2, .42, .5, 6)
    # wing
    m.push(1.25, 0, -.05); cabinet(m, .9, 1.6, .7, GREY, BLUE2, 1); vents(m, 0, .25, .37, .6, 8); m.mat(CHROME).box(0, 1.4, .37, .5, .02, .01); m.pop()
    # reading table
    m.mat(GREY).box(-.2, .74, .62, 1.0, .04, .42, .01)
    m.mat(GREY2).box(-.2, .36, .6, .05, .72, .3)
    return m.finish(dist=.4)

@model
def frame():
    m = Model('frame'); cabinet(m, 1.2, 1.8, .8, GREY, BLUE, 2)
    for x in (-.3, .3): vents(m, x, .2, .42, .4, 7); m.mat(CHROME).box(x, 1.6, .42, .3, .02, .01)
    panel(m, '0', -.5, 1.3, -.1, 1.45, .425)
    return m.finish(dist=.4)

@model
def frame2():
    m = Model('frame2'); cabinet(m, 1.2, 1.8, .8, GREY, RED, 2)
    for x in (-.3, .3): vents(m, x, .2, .42, .4, 7); m.mat(DARK).box(x, 1.0, .42, .5, .5, .01)
    panel(m, '0', -.5, .85, .5, 1.15, .43)
    return m.finish(dist=.4)

@model
def frame3():
    """Tall grey frame of the great machine."""
    m = Model('frame3'); cabinet(m, 1.5, 2.2, 1.0, BODY, Mat('#4a6a8a', .4, .2), 3)
    for x in (-.48, 0, .48):
        vents(m, x, .25, .52, .34, 8); vents(m, x, 1.75, .52, .34, 6)
        m.mat(CHROME).box(x, 1.6, .52, .4, .02, .01)
    m.mat(DARK).box(0, 2.3, 0, 1.3, .2, .7, .02)
    for i in range(5): m.mat(STEEL).box(-.5 + i * .25, 2.42, 0, .04, .05, .74)
    m.mat(RUBBER).tube([(.4, 2.4, -.2), (.45, 2.6, -.3), (.7, 2.55, -.5), (.75, 2.2, -.56)], .03, 5)
    return m.finish(dist=.5)

def reel_at(m, x, y, z, tape=.09, c='#3a6aa0'):
    m.push(x, y, z)
    m.mat('#3a2a20', .4, k=PLAIN).cyl(0, 0, 0, tape, .016, 20, 'z')
    m.mat(c, .3, .2).lathe([(.05, .01), (.135, .01), (.135, .014), (.05, .014)], 24, axis='z', cap=False)
    m.mat(CHROME).cyl(0, 0, .01, .055, .03, 16, 'z'); m.mat(DARK).cyl(0, 0, .03, .025, .02, 10, 'z')
    for i in range(3):
        a = i / 3 * tau; m.push(0, 0, .016, rz=a).mat(DARK).box(.095, 0, 0, .05, .03, .004).pop()
    m.pop()

@model
def reel():
    m = Model('reel'); reel_at(m, 0, 0, 0, .1); return m.finish(ao=0)

@model
def tape():
    """Tape drive. Reels are separate so they can turn."""
    m = Model('tape')
    m.mat(DARK).box(0, .04, 0, .7, .08, .7)
    m.mat(GREY).box(0, .95, -.1, .76, 1.74, .56, .012)
    for s in (-1, 1): m.box(s * .36, .95, .27, .04, 1.74, .18)
    m.box(0, 1.78, .27, .76, .08, .18)
    m.mat(BLUE).box(0, .36, .3, .7, .54, .12, .01); vents(m, 0, .2, .362, .5, 5)
    m.mat('#2a2c30', .6).box(0, 1.18, .185, .68, 1.1, .01)
    m.mat(DARK).box(0, 1.66, .3, .68, .14, .1); buttons(m, -.05, 1.66, .355, 8, .06)
    m.mat(STEEL).box(0, 1.2, .22, .16, .08, .06, .01)
    for s in (-1, 1):
        m.mat(BLACK).box(s * .1, .9, .2, .06, .5, .02); m.mat('#4a3426', .4, k=PLAIN).box(s * .1, .95 + s * .06, .215, .014, .4 - s * .1, .004)
        m.mat(CHROME).cyl(s * .24, 1.18, .22, .02, .03, 8, 'z')
    m.mat(CHROME).box(0, .64, .36, .7, .02, .02).box(.33, 1.15, .365, .015, 1.0, .015)
    m.mark('r0', -.17, 1.4, .23); m.mark('r1', .17, 1.4, .23)
    return m.finish(dist=.3)

@model
def tape2():
    """Tape drive with fixed reels, for distant rows."""
    m = Model('tape2'); m.micro = False
    m.mat(GREY).box(0, .92, -.05, .76, 1.8, .66)
    m.mat(BLUE).box(0, .36, .3, .7, .6, .06)
    m.mat('#2a2c30', .6).box(0, 1.18, .285, .66, 1.0, .01)
    for s in (-1, 1): m.mat('#3a6aa0', .3).cyl(s * .17, 1.4, .3, .13, .02, 12, 'z'); m.mat(CHROME).cyl(s * .17, 1.4, .31, .05, .02, 8, 'z')
    m.mat(DARK).box(0, 1.68, .3, .66, .12, .04); m.mat('#ffc060', .3, 0, 1.5).box(-.1, 1.68, .325, .2, .03, .01)
    return m.finish(ao=.5, dist=.3)

@model
def disk():
    """Disk drive bank."""
    m = Model('disk')
    m.mat(DARK).box(0, .04, 0, 1.7, .08, .74)
    m.mat(GREY).box(0, .8, 0, 1.76, 1.44, .8, .012)
    for i in range(3):
        for j in range(3):
            x, y = (i - 1) * .57, .34 + j * .45
            if i == 1 and j == 2:
                m.mat(GREY2).box(x, y, .41, .54, .42, .02); buttons(m, x, y + .05, .425, 6, .07); buttons(m, x, y - .06, .425, 6, .07, ('#e8e0c8', '#c02a20')); continue
            out = .45 if (i, j) == (2, 1) else 0
            m.mat(BLUE).box(x, y, .415 + out, .54, .42, .03, .008)
            m.mat(CHROME).box(x, y + .12, .44 + out, .3, .025, .03)
            m.mat('#ffb040' if (i + j) % 2 else '#f0f0e0', .3, 0, 2).box(x - .2, y + .15, .435 + out, .04, .03, .01)
            if out:
                m.mat(BLACK).box(x, y, .405, .54, .42, .01); m.mat(GREY2).box(x, y - .18, .62, .5, .04, .45)
                for k in range(8): m.mat('#8a5a48', .25, .9).cyl(x, y - .1 + k * .022, .63, .18, .006, 20)
                m.mat(CHROME).cyl(x, y, .63, .05, .24, 12)
    return m.finish(dist=.3)

@model
def disk1():
    m = Model('disk1')
    m.mat(DARK).box(0, .04, 0, .7, .08, .56); m.mat(GREY).box(0, .5, 0, .76, .84, .62, .015)
    m.mat(BLUE).box(0, .45, .315, .66, .6, .02, .006); vents(m, 0, .25, .328, .4, 5)
    m.mat(DARK).cyl(0, .93, 0, .24, .03, 24)
    for k in range(6): m.mat('#8a5a48', .25, .9).cyl(0, .97 + k * .022, 0, .18, .006, 20)
    m.mat(CHROME).cyl(0, 1.03, 0, .05, .18, 12); m.mat('#c8d0d8', .1, .6).torus(0, 1.12, 0, .22, .01, 24)
    buttons(m, 0, .84, .32, 4, .07)
    return m.finish(dist=.3)

@model
def printer():
    m = Model('printer')
    m.mat(GREY2).box(0, .35, 0, 1.1, .7, .6, .01)
    m.mat(GREY).prism([(-.4, .7), (.4, .7), (.4, 1.0), (.2, 1.3), (-.3, 1.35), (-.4, 1.2)], 1.3, 'x', bev=.02)
    m.mat(BLUE).box(0, .85, .405, 1.2, .24, .02, .006)
    m.push(0, 1.15, .3, rx=-.59).mat(GLASS).box(-.1, 0, .005, .8, .26, .02).pop()
    m.push(0, 1.15, .3, rx=-.59)
    for i in range(4): m.mat(['#e8e0c8', '#d8a020', '#c02a20', '#3a7ac0'][i], .35, 0, .5).box(.48, .09 - i * .06, .01, .08, .04, .02)
    m.pop()
    # fanfold paper
    m.mat(PAPER).box(0, .12, .5, .4, .24, .3); m.mat('#b8d0b0', .9)
    for i in range(6): m.box(0, .03 + i * .04, .652, .4, .015, .004)
    m.mat(PAPER).prism([(.4, .7), (.42, .7), (.62, .24), (.6, .24)], .38, 'x')
    m.mat(GREY2).box(0, .01, .5, .5, .02, .36)
    return m.finish(dist=.3)

@model
def reader():
    m = Model('reader')
    m.mat(GREY).box(0, .5, 0, 1.2, .9, .7, .015); m.mat(DARK).box(0, .03, 0, 1.1, .06, .6)
    m.mat(BLUE).box(0, .5, .355, 1.1, .7, .02, .006)
    m.mat(GREY2).box(-.3, 1.05, -.05, .5, .2, .5, .01)
    m.push(-.3, 1.2, .1, rx=.5).mat(STEEL).box(0, 0, 0, .24, .02, .4).mat('#e0d0a0', .8).box(0, .06, -.05, .19, .1, .25).pop()
    for i in range(5):
        m.mat(DARK).box(.1 + i * .1, .97, .1, .08, .05, .3); m.mat(['#e0d0a0', '#c8d8e8', '#e8c8c0'][i % 3], .8).box(.1 + i * .1, 1.0, .1, .06, .04 + (i % 3) * .02, .19)
    buttons(m, .3, .88, .36, 5, .07)
    return m.finish(dist=.3)

@model
def keypunch():
    m = Model('keypunch')
    m.mat(GREY).box(0, .72, 0, 1.0, .05, .7, .01).box(.3, .36, 0, .4, .7, .66, .01).box(-.47, .36, 0, .04, .7, .6)
    m.mat(BLUE).box(.3, .4, .335, .34, .5, .02)
    m.mat(GREY2).box(0, .92, -.15, .9, .36, .36, .02); m.mat(DARK).box(0, .9, .035, .7, .14, .02)
    m.mat('#e0d0a0', .8).box(-.2, .9, .05, .19, .08, .01).box(.05, .9, .05, .19, .08, .01)
    m.push(.3, 1.15, -.1, rz=-.4).mat(STEEL).box(0, 0, 0, .25, .02, .2).mat('#e0d0a0', .8).box(0, .05, 0, .2, .08, .18).pop()
    m.push(-.1, .76, .18, rx=.15); m.mat(GREY2).box(0, 0, 0, .36, .04, .18, .01); keys(m, 0, .022, 0, 11, 4, .026); m.pop()
    return m.finish(dist=.25)

@model
def typewriter():
    m = Model('typewriter'); typewriter_at(m, 0, 0, 0); return m.finish(dist=.1)

@model
def console():
    """Console typewriter on its stand, with a small display."""
    m = Model('console')
    m.mat(GREY).box(0, .7, 0, 1.1, .05, .7, .01)
    m.mat(GREY2).box(0, .35, -.15, .5, .68, .35, .01).box(0, .03, 0, .9, .06, .6, .01)
    typewriter_at(m, -.15, .725, .1, '#5d7ea6', 1.15)
    m.mat(PAPER).box(-.15, .3, -.3, .38, .5, .004)
    # display
    m.mat(CREAM).box(.33, .98, -.12, .4, .36, .4, .03, 2); m.mat(GREY2).box(.33, .76, -.12, .2, .08, .2)
    panel(m, 's', .18, .86, .48, 1.1, .085)
    m.mark('seat', -.1, 0, .75)
    return m.finish(dist=.3)

@model
def crt():
    """Video terminal."""
    m = Model('crt')
    m.mat(CREAM).prism([(-.25, 0), (.3, 0), (.3, .05), (.1, .1), (.08, .42), (-.1, .44), (-.25, .3)], .46, 'x', bev=.015, seg=2)
    m.push(0, .078, .2, rx=.24); keys(m, 0, 0, 0, 13, 4, .025, '#4a4640'); m.pop()
    panel(m, 's', -.17, .15, .17, .39, .1)
    m.mat(DARK).cyl(.2, .2, .095, .012, .01, 8, 'z')
    return m.finish(dist=.12)

@model
def termdesk():
    m = Model('termdesk')
    m.mat(OAK).box(0, .73, 0, 1.2, .04, .7, .008)
    for s in (-1, 1): m.mat(GREY2).box(s * .56, .36, 0, .04, .72, .64)
    m.box(0, .5, -.3, 1.1, .4, .02)
    m.push(0, .75, -.02)
    m.mat('#c8c2b0', .45).prism([(-.25, 0), (.3, 0), (.3, .05), (.1, .1), (.08, .42), (-.1, .44), (-.25, .3)], .46, 'x', bev=.015, seg=2)
    m.push(0, .078, .2, rx=.24); keys(m, 0, 0, 0, 13, 4, .025, '#4a4640'); m.pop()
    panel(m, 's', -.17, .15, .17, .39, .1); m.pop()
    m.mat(PAPER).box(.42, .77, .1, .22, .04, .3)
    return m.finish(dist=.3)

@model
def bigcon():
    """Master console of the great machine, under a wall of lamps."""
    m = Model('bigcon')
    m.mat(Mat('#6c747c', .45, .3, k=SEAMED)).box(0, 1.5, -.4, 3.6, 3.0, .6, .02)
    m.mat(DARK).box(0, 1.95, -.09, 3.3, 1.8, .04)
    for i in range(3):
        for j in range(2):
            x0, y0 = -1.58 + i * 1.07, 1.12 + j * .86
            panel(m, str(i * 2 + j), x0, y0, x0 + 1.02, y0 + .8, -.065)
    m.mat(CHROME).box(0, 2.9, -.08, 3.5, .04, .03)
    m.mat(Mat('#4a6a8a', .4, .2)).prism([(-.1, 0), (.5, 0), (.5, .72), (.7, .72), (.7, .78), (.2, .82), (-.1, 1.05)], 3.2, 'x', bev=.015)
    m.mat(CREAM).box(0, .79, .55, 3.2, .03, .32)
    m.push(0, .94, .05, rx=.65)
    m.mat(DARK).box(0, 0, 0, 3.0, .01, .34)
    for i in range(40):
        for j in range(3): m.mat(['#e8e0c8', '#d8a020', '#c02a20', '#3a7ac0', '#e8e0c8'][(i * 7 + j * 3) % 5], .35, 0, 1.2 if (i + j) % 4 == 0 else 0).box(-1.42 + i * .073, .012, -.1 + j * .1, .045, .02, .05)
    m.pop()
    typewriter_at(m, 0, .8, .5, '#5d7ea6', 1.1)
    phone_at(m, 1.1, .8, .55, '#3a7a4a'); phone_at(m, -1.1, .8, .55, '#b02018')
    for s in (-1, 1):
        m.push(s * 2.3, 0, .1, ry=-s * .6); cabinet(m, 1.2, 2.2, .8, BODY, Mat('#4a6a8a', .4, .2), 2)
        panel(m, '6' if s < 0 else '7', -.45, 1.3, .45, 1.9, .43); m.pop()
    m.mark('seat', 0, 0, 1.15)
    return m.finish(dist=.6, rays=8)

@model
def linebox():
    m = Model('linebox'); cabinet(m, .7, 1.5, .7, GREY, GREY2, 1)
    m.mat(DARK).box(0, 1.2, .37, .4, .2, .01); buttons(m, 0, 1.2, .38, 5, .07)
    m.mat('#c8c4b8', .5).box(.1, .07, .65, .4, .14, .3, .01)
    m.mat('#ffb040', .3, 0, 3).box(.0, .09, .805, .03, .03, .01); m.mat('#60ff80', .3, 0, 3).box(.08, .09, .805, .03, .03, .01)
    m.mat(RUBBER).tube([(.1, .05, .5), (.15, .02, .42), (.05, .1, .36)], .012)
    return m.finish(dist=.3)

@model
def taperack():
    m = Model('taperack', 3); m.micro = False
    m.mat(GREY2)
    for s in (-1, 1): m.box(s * .9, 1.0, 0, .04, 2.0, .4)
    for j in range(5):
        y = .2 + j * .38; m.mat(GREY2).box(0, y, 0, 1.8, .03, .4)
        for i in range(26):
            if m.rng.random() < .12: continue
            m.mat(m.rng.choice(['#3a6aa0', '#3a6aa0', '#b03a30', '#d8d4c8', '#d8a020', '#2a2a2a']), .4).box(-.82 + i * .065, y + .16, 0, .035, .28, .28)
    return m.finish(dist=.2, rays=6)

@model
def paperstack():
    m = Model('paperstack')
    for k, (x, z, h) in enumerate(((0, 0, .5), (.45, .05, .32), (.1, .02, 0))):
        if not h: continue
        m.mat(PAPER).box(x, h / 2, z, .4, h, .3)
        for i in range(int(h / .04)): m.mat('#a8c8a8', .9).box(x, .02 + i * .04, z + .151, .4, .014, .003)
    return m.finish(ao=.4)

@model
def cards():
    m = Model('cards')
    m.mat(STEEL).box(0, .04, 0, .21, .08, .4); m.mat('#e0d0a0', .8).box(0, .06, 0, .19, .08, .36)
    for i in range(4): m.mat('#c05050', .8).box(0, .065, -.12 + i * .08, .192, .09, .005)
    return m.finish(ao=.3)

# ------------------------------------------------------------------ the laboratory
@model
def cryostat():
    m = Model('cryostat')
    m.mat(DARK).cyl(0, .05, 0, .4, .1, 20)
    for i in range(3): a = i / 3 * tau; m.mat(STEEL).rod((cos(a) * .32, .1, sin(a) * .32), (cos(a) * .3, 1.9, sin(a) * .3), .02)
    m.mat(CHROME).lathe([(0, .3), (.15, .33), (.24, .45), (.25, .6), (.25, 1.4), (.2, 1.5), (.1, 1.55), (.1, 1.8), (0, 1.8)], 24)
    m.mat(BRASS).cyl(0, .6, 0, .265, .05, 24).cyl(0, 1.4, 0, .265, .05, 24).cyl(0, 1.82, 0, .16, .04, 20)
    m.mat(DARK).cyl(0, 1.0, .24, .1, .06, 16, 'z'); m.mat('#80d0ff', .2, 0, 3).cyl(0, 1.0, .272, .075, .01, 16, 'z')
    m.mat(STEEL).tube([(.05, 1.84, 0), (.05, 2.05, 0), (.3, 2.15, -.1), (.6, 2.1, -.3)], .025, 8)
    m.mat(RUBBER).tube([(-.08, 1.84, 0), (-.1, 2.0, .05), (-.4, 1.8, -.2), (-.45, .05, -.3)], .015)
    m.mat('#c02a20', .4).torus(.05, 2.0, .06, .05, .01, 12, 4, 'z')
    m.mat(CREAM).cyl(-.12, 1.95, .05, .05, .03, 12, 'z'); m.mat(BLACK).box(-.12, 1.96, .067, .005, .04, .004)
    m.mat(GREY).box(.45, 1.0, 0, .2, .3, .25, .01); buttons(m, .45, 1.05, .13, 3, .05)
    return m.finish(dist=.4)

@model
def crysto():
    """The white cylinder that is to hold a mind."""
    m = Model('crysto')
    W_ = Mat('#e4e4de', .28, .1)
    m.mat(DARK).lathe([(1.5, 0), (1.5, .15), (1.35, .25), (0, .25)], 40)
    m.mat(W_).lathe([(1.15, .25), (1.25, .4), (1.25, 1.9), (1.15, 2.15), (.8, 2.35), (.3, 2.42), (0, 2.43)], 48)
    m.mat(CHROME).cyl(0, .45, 0, 1.27, .08, 48).cyl(0, 1.85, 0, 1.27, .08, 48)
    m.mat('#70c8ff', .2, 0, 4).cyl(0, 1.15, 0, 1.256, .05, 48)
    m.mat('#70c8ff', .2, 0, 3).cyl(0, .27, 0, 1.3, .03, 48)
    for i in range(8):
        a = i / 8 * tau + .39; m.push(ry=a)
        m.mat('#c8c8c2', .35, .2).box(0, 1.15, 1.26, .08, 1.4, .05, .01)
        if i % 2 == 0:
            m.mat(DARK).box(0, 1.5, 1.27, .3, .3, .06, .02); m.mat('#90dcff', .1, 0, 5).cyl(0, 1.5, 1.305, .1, .02, 16, 'z')
        m.mat(STEEL).tube([(0, .3, 1.2), (0, .3, 1.6), (0, .1, 1.9), (0, .05, 2.6)], .05, 8)
        m.pop()
    m.mat(STEEL).cyl(0, 2.6, 0, .25, .4, 20).cyl(0, 2.82, 0, .32, .06, 20)
    for i in range(4): a = i / 4 * tau; m.mat(CHROME).tube([(cos(a) * .15, 2.8, sin(a) * .15), (cos(a) * .2, 3.4, sin(a) * .2), (cos(a) * .6, 4.2, sin(a) * .6), (cos(a) * .7, 7, sin(a) * .7)], .06, 8)
    m.mat(BRASS).cyl(0, 3.2, 0, .3, .06, 20)
    return m.finish(dist=.8)

@model
def meters():
    """Plywood board of gauges."""
    m = Model('meters', 8)
    m.mat('#b08a58', .8, k=WOOD).box(0, 1.4, 0, 3.6, 1.8, .04)
    for x in (-1.7, 0, 1.7): m.mat(OAK).box(x, 1.15, -.06, .08, 2.3, .08).box(x, .04, -.1, .08, .08, .9)
    for i in range(8):
        for j in range(3):
            x, y = -1.5 + i * .43, .9 + j * .5
            if (i + j) % 4 == 3:
                m.mat(DARK).box(x, y, .05, .3, .3, .06); m.mat(PAPER).box(x, y - .02, .082, .2, .2, .005); m.mat('#c02020').box(x + .03, y, .086, .01, .18, .004); continue
            m.mat(DARK).box(x, y, .05, .3, .26, .06, .01); m.mat(CREAM).box(x, y + .02, .082, .24, .16, .005)
            m.push(x, y - .05, .087, rz=m.rng.uniform(-.8, .8)).mat(BLACK).box(0, .06, 0, .008, .12, .003).pop()
            m.mat(['#ff4020', '#ffb030', '#60e080'][(i + j) % 3], .3, 0, 2).cyl(x + .1, y - .17, .03, .018, .02, 8, 'z')
    m.mat(RUBBER)
    for i in range(5): m.tube([(-1.4 + i * .7, .5, .03), (-1.3 + i * .7, .2, .1), (-1 + i * .7, .02, .4)], .012)
    return m.finish(dist=.3, rays=6)

@model
def scope():
    m = Model('scope')
    m.mat('#5a7a8a', .45, .2).box(0, .16, 0, .4, .32, .5, .015)
    m.mat(DARK).box(0, .16, .252, .36, .28, .01)
    m.mat('#0a2a14', .1, 0, .5).box(-.07, .18, .26, .18, .15, .01)
    m.mat('#60ff90', .1, 0, 4).tube([(-.15 + i * .01, .18 + sin(i * .8) * .04, .267) for i in range(17)], .003, 3)
    for i in range(6): m.mat(CREAM).cyl(.08 + (i % 2) * .06, .24 - (i // 2) * .07, .27, .018, .03, 8, 'z')
    return m.finish(ao=.4)

@model
def labbench():
    m = Model('labbench', 5)
    m.mat('#2a2c2e', .35).box(0, .9, 0, 2.4, .05, .8, .01)
    m.mat('#7a8a80', .5).box(0, .45, -.02, 2.3, .86, .72)
    for i in range(4): m.mat('#8a9a90', .5).box(-.86 + i * .575, .45, .345, .54, .7, .02, .005); m.mat(CHROME).box(-.86 + i * .575 + .2, .65, .365, .02, .12, .02)
    m.mat(STEEL).box(0, 1.4, -.3, 2.3, .03, .22)
    for s in (-1, 1): m.box(s * 1.1, 1.16, -.35, .03, .5, .03)
    for i in range(9):
        x = -1 + i * .25 + m.rng.uniform(-.05, .05); h = m.rng.uniform(.1, .25)
        m.mat(m.rng.choice(['#8a5a20', '#a0c0c8', '#c8c8c0', '#406080']), .1, .3).lathe([(.05, 0), (.05, h * .7), (.02, h * .85), (.02, h)], 10, (x, 1.415, -.3))
    for i in range(3): m.mat('#b0d0d8', .1, .3).lathe([(.07, 0), (.07, .02), (.02, .15), (.02, .22)], 12, (-.8 + i * .2, .925, .1))
    m.mat('#1e5a34', .5).box(.5, .935, .1, .3, .015, .2)
    return m.finish(dist=.3)

@model
def dewar():
    m = Model('dewar')
    m.mat(CHROME).lathe([(0, .15), (.25, .17), (.3, .3), (.3, 1.0), (.2, 1.15), (.06, 1.2), (.06, 1.35), (0, 1.35)], 20)
    m.mat('#3a6a9a', .4).cyl(0, .7, 0, .305, .15, 20)
    m.mat(DARK).torus(0, .15, 0, .28, .02, 20)
    for i in range(4): a = i / 4 * tau; m.mat(RUBBER).ball(cos(a) * .25, .06, sin(a) * .25, .06, 8)
    m.mat(BRASS).cyl(0, 1.38, 0, .04, .06, 8)
    return m.finish(dist=.3)

@model
def safe():
    m = Model('safe')
    m.mat('#2e3430', .5, .4).box(0, .5, 0, .7, .9, .65, .02).box(0, .03, 0, .6, .06, .55)
    m.mat('#3a423c', .45, .4).box(0, .5, .33, .56, .74, .03, .01)
    m.mat(CHROME).cyl(0, .62, .36, .06, .03, 16, 'z')
    for i in range(3): m.push(0, .42, .37, rz=i / 3 * tau).box(0, .06, 0, .015, .12, .015).pop()
    return m.finish(dist=.2)

@model
def breaker():
    m = Model('breaker')
    m.mat(GREY2).box(0, 1.4, .1, .6, .9, .2, .01); m.mat('#d8b020', .5).box(0, 1.7, .205, .3, .12, .01)
    m.mat(DARK).box(.33, 1.4, .1, .06, .3, .1); m.mat('#c02018', .4).rod((.36, 1.4, .1), (.4, 1.6, .2), .015).ball(.4, 1.6, .2, .03, 8)
    m.mat(STEEL).rod((-.15, 1.85, .08), (-.15, 3.2, .08), .03).rod((.15, 1.85, .08), (.15, 3.2, .08), .03)
    return m.finish(ao=.4)

# ------------------------------------------------------------------ offices and homes
def phone_at(m, x, y, z, c='#1a1a1a', ry=0):
    m.push(x, y, z, ry=ry)
    m.mat(c, .25).prism([(-.1, 0), (.11, 0), (.11, .04), (.02, .11), (-.08, .11), (-.1, .06)], .2, 'x', bev=.015, seg=2)
    m.push(0, .08, .065, rx=.66).mat(CREAM).cyl(0, 0, 0, .045, .01, 16).mat(c, .25).cyl(0, .006, 0, .018, .006, 10)
    for i in range(8): a = i / 10 * tau; m.mat(DARK).cyl(cos(a) * .032, .006, sin(a) * .032, .006, .004, 6)
    m.pop()
    m.mat(c, .25).tube([(-.11, .12, -.03), (-.06, .145, -.03), (.06, .145, -.03), (.11, .12, -.03)], .016, 8)
    for s in (-1, 1): m.cyl(s * .11, .115, -.03, .03, .035, 12, bev=.008)
    m.pop()

@model
def phone():
    m = Model('phone'); phone_at(m, 0, 0, 0); return m.finish(ao=.3)
@model
def redphone():
    m = Model('redphone'); phone_at(m, 0, 0, 0, '#b02018'); return m.finish(ao=.3)
@model
def wallphone():
    m = Model('wallphone')
    m.mat('#c8b890', .3).box(0, 0, .04, .14, .26, .08, .015, 2).box(0, .02, .11, .06, .24, .05, .02, 2)
    m.mat(DARK).box(0, -.08, .082, .08, .06, .005)
    return m.finish(ao=0)

@model
def execdesk():
    """Executive desk; the sitter is at -z."""
    m = Model('execdesk')
    m.mat(WALNUT).box(0, .75, 0, 2.0, .05, .95, .012)
    for s in (-1, 1):
        m.box(s * .72, .37, 0, .5, .72, .88, .01)
        for j in range(3): m.mat('#6a4630', .45).box(s * .72, .14 + j * .22, -.445, .44, .19, .02); m.mat(BRASS).box(s * .72, .16 + j * .22, -.46, .12, .015, .02)
    m.box(0, .45, .4, 1.0, .56, .03)
    m.mat('#2e4a36', .6).box(0, .778, -.1, .7, .006, .45)
    m.mat(PAPER).box(-.1, .79, -.1, .22, .015, .3)
    m.mat(DARK).box(.6, .8, .2, .3, .05, .24); m.mat(PAPER).box(.6, .83, .2, .22, .02, .2)
    phone_at(m, -.65, .775, .05, '#1a1a1a', pi + .4)
    m.mat(BRASS).box(0, .8, .38, .3, .05, .05, .01)
    return m.finish(dist=.4)

@model
def files():
    m = Model('files')
    m.mat('#7c8078', .45, .3).box(0, .66, 0, .46, 1.32, .7, .01)
    for j in range(4):
        y = .18 + j * .32; m.mat('#868a82', .45, .3).box(0, y, .355, .42, .3, .02, .005)
        m.mat(CHROME).box(0, y, .375, .14, .025, .025); m.mat(PAPER).box(0, y + .08, .367, .08, .04, .004)
    return m.finish(dist=.2)

@model
def swivel():
    m = Model('swivel')
    for i in range(4): a = i / 4 * tau + .78; m.mat(CHROME).rod((0, .1, 0), (cos(a) * .3, .05, sin(a) * .3), .018); m.mat(DARK).ball(cos(a) * .3, .03, sin(a) * .3, .03, 6)
    m.mat(CHROME).cyl(0, .26, 0, .025, .32, 8)
    m.mat('#4a5a48', .45).box(0, .44, 0, .48, .08, .46, .03, 2)
    m.mat(CHROME).tube([(0, .4, -.1), (0, .45, -.27), (0, .7, -.27)], .015)
    m.mat('#4a5a48', .45).box(0, .76, -.25, .42, .26, .07, .03, 2)
    return m.finish(ao=.5)

@model
def execchair():
    m = Model('execchair')
    for i in range(5): a = i / 5 * tau; m.mat(WALNUT).rod((0, .1, 0), (cos(a) * .32, .05, sin(a) * .32), .025)
    m.mat(BRASS).cyl(0, .25, 0, .03, .3, 8)
    L = Mat('#3a2018', .4, k=CLOTH)
    m.mat(L).box(0, .43, 0, .56, .12, .54, .04, 2).box(0, .85, -.27, .54, .8, .12, .05, 2)
    for s in (-1, 1): m.box(s * .3, .64, -.02, .08, .07, .44, .03, 2); m.mat(WALNUT).box(s * .3, .55, .12, .04, .16, .04)
    return m.finish(ao=.5)

@model
def conftable():
    m = Model('conftable')
    pts = [(cos(i / 40 * tau) * 1.1, sin(i / 40 * tau) * 2.8) for i in range(40)]
    m.mat('#4a2c1c', .25, k=WOOD).prism(pts, .06, 'y', (0, .74, 0), bev=.015, seg=2)
    for z in (-1.5, 0, 1.5): m.mat('#3a2216', .4).box(0, .36, z, .5, .72, .3, .02).box(0, .03, z, .9, .06, .5, .01)
    for i in range(6):
        s = 1 if i % 2 else -1; z = -1.6 + (i // 2) * 1.6
        m.mat('#2e4a36', .6).box(s * .75, .775, z, .4, .008, .55); m.mat(PAPER).box(s * .75, .785, z, .22, .01, .3)
        m.mat('#c0d0d8', .1, .4).cyl(s * .5, .83, z + .3, .035, .12, 10)
    m.mat('#c0d0d8', .1, .4).lathe([(.07, 0), (.09, .1), (.05, .22), (.06, .26)], 14, (0, .77, .3))
    return m.finish(dist=.5)

@model
def flag():
    m = Model('flag')
    m.mat(BRASS).cyl(0, .03, 0, .18, .06, 16, r2=.1).rod((0, 0, 0), (0, 2.4, 0), .015).ball(0, 2.44, 0, .04, 8)
    V, F = [], []
    for j in range(9):
        for i in range(13):
            a = i / 12 * tau; t = j / 8; r = .04 + t * .2 + sin(a * 5) * .03 * t
            V.append((cos(a) * r + .05 * t, 2.3 - t * 1.3, sin(a) * r))
    for j in range(8):
        for i in range(12): k = j * 13 + i; F.append((k, k + 1, k + 14, k + 13))
    m.mat('#7a1c20', .9, k=LEAF).mesh(V, F, True)
    m.mat('#c8a040', .5, .5).torus(.05, 1.0, 0, .2, .012, 16, 4)
    return m.finish(ao=.3)

@model
def globe():
    m = Model('globe')
    m.mat(WALNUT).torus(0, .8, 0, .36, .03, 24)
    for i in range(3): a = i / 3 * tau; m.rod((cos(a) * .34, .8, sin(a) * .34), (cos(a) * .3, 0, sin(a) * .3), .025)
    m.mat('#b8a878', .4).ball(0, .8, 0, .3, 20); m.mat(BRASS).torus(0, .8, 0, .32, .01, 24, 4, 'z')
    return m.finish(ao=.4)

@model
def banklamp():
    m = Model('banklamp')
    m.mat(BRASS).cyl(0, .015, 0, .09, .03, 14, bev=.01).rod((0, 0, -.05), (0, .36, -.05), .012).rod((0, .36, -.05), (0, .38, 0), .012)
    m.mat('#1a6a3a', .15, 0, .5).lathe([(.08, -.14), (.08, .14)], 12, (0, .36, 0), 'x', a0=-pi / 2, a1=pi / 2)
    m.mat('#ffe0a0', .3, 0, 6).box(0, .355, 0, .22, .01, .1)
    return m.finish(ao=.3)

@model
def floorlamp():
    m = Model('floorlamp')
    m.mat(BRASS).cyl(0, .015, 0, .15, .03, 16).rod((0, 0, 0), (0, 1.4, 0), .012)
    m.mat('#ffd8a0', .8, 0, 1.6).lathe([(.24, 1.3), (.16, 1.62)], 20, cap=False)
    return m.finish(ao=0)

@model
def cooler():
    m = Model('cooler')
    m.mat(CREAM).box(0, .5, 0, .36, 1.0, .36, .02)
    m.mat('#8ab8d8', .1, .3).lathe([(.04, 1.0), (.14, 1.08), (.14, 1.4), (.1, 1.45), (0, 1.45)], 16)
    m.mat('#3060c0').box(-.06, .8, .2, .03, .04, .05); m.mat('#c03030').box(.06, .8, .2, .03, .04, .05)
    return m.finish(ao=.4)

@model
def vending():
    m = Model('vending')
    m.mat('#a82420', .35, .1).box(0, .92, 0, .95, 1.84, .8, .02)
    m.mat('#f0e8d8', .3, 0, 1.4).box(-.15, 1.15, .405, .5, 1.1, .01)
    m.mat('#c02a24', .3, 0, 1.2).box(-.15, 1.2, .412, .5, .3, .005)
    m.mat(DARK).box(.3, 1.2, .405, .2, .8, .02)
    for i in range(6): m.mat(CREAM).box(.3, 1.5 - i * .1, .42, .12, .06, .02)
    m.mat(BLACK).box(-.1, .35, .405, .5, .2, .02); m.mat(CHROME).box(-.1, .24, .43, .52, .03, .08)
    return m.finish(dist=.3)

@model
def coffee():
    m = Model('coffee')
    m.mat('#5a4030', .45, .2, k=PAINT).box(0, .92, 0, .9, 1.84, .75, .02)
    m.mat('#e8b060', .3, 0, 1.3).box(0, 1.55, .38, .8, .4, .01)
    m.mat(CHROME).box(-.1, .95, .38, .4, .4, .02); m.mat(BLACK).box(-.1, .95, .392, .3, .3, .01)
    m.mat(PAPER).cyl(-.1, .86, .41, .035, .1, 10, r2=.045)

    for i in range(6): m.mat(CREAM).box(.28, 1.15 - i * .08, .385, .14, .05, .02)
    return m.finish(dist=.3)

@model
def urn():
    m = Model('urn')
    m.mat(CHROME).lathe([(0, .1), (.2, .1), (.28, .2), (.3, .7), (.26, .8), (.1, .88), (0, .9)], 24)
    m.mat(BLACK).ball(0, .93, 0, .04, 8)
    for i in range(3): a = i / 3 * tau; m.mat(CHROME).rod((cos(a) * .2, .15, sin(a) * .2), (cos(a) * .24, 0, sin(a) * .24), .02)
    for s in (-1, 1): m.mat(BLACK).torus(s * .32, .6, 0, .06, .012, 10, 4, 'z'); m.mat(CHROME).rod((s * .1, .25, .26), (s * .1, .25, .38), .015); m.mat(BLACK).box(s * .1, .3, .36, .02, .06, .02)
    return m.finish(ao=.4)

@model
def recorder():
    """Reel-to-reel recorder in a rack."""
    m = Model('recorder')
    m.mat(DARK).box(0, .9, 0, .6, 1.8, .5, .01)
    m.mat('#a8a8a0', .35, .7).box(0, 1.3, .255, .52, .7, .02)
    for s in (-1, 1): reel_at(m, s * .13, 1.45, .28, .08 + s * .02, '#b0b0b0')
    m.mat(DARK).box(0, 1.2, .28, .14, .08, .04)
    for s in (-1, 1): m.mat('#ffd890', .3, 0, 1.2).box(s * .12, 1.05, .268, .12, .07, .01)
    m.mat('#6a6c70', .4, .5).box(0, .6, .255, .52, .5, .02); buttons(m, 0, .75, .27, 6, .07)
    for i in range(4): m.mat(BLACK).cyl(-.18 + i * .12, .55, .28, .03, .03, 10, 'z')
    return m.finish(dist=.25)

@model
def radar():
    """Air traffic controller's position."""
    m = Model('radar')
    m.mat('#4a5058', .5, .3).prism([(-.5, 0), (.3, 0), (.3, .7), (.5, .75), (.5, .8), (.1, .85), (-.2, 1.35), (-.5, 1.35)], 1.3, 'x', bev=.015)
    m.push(0, 1.1, -.05, rx=-.54)
    m.mat(DARK).cyl(0, 0, .02, .27, .06, 28, 'z'); m.mat('#0a3a1a', .2, 0, .8).cyl(0, 0, .052, .23, .01, 28, 'z')
    for r in (.08, .15, .22): m.mat('#50ff80', .2, 0, 1.5).torus(0, 0, .058, r, .003, 28, 3, 'z')
    for i in range(6): a = i * 1.1; m.mat('#90ffb0', .2, 0, 4).box(cos(a) * (.06 + i * .03), sin(a) * (.06 + i * .03), .06, .015, .015, .005)
    m.pop()
    m.mat(DARK).box(0, .81, .35, 1.1, .02, .25)
    for i in range(10): m.mat(['#e8e0c8', '#d8a020', '#c02a20'][i % 3], .35, 0, .8).box(-.45 + i * .1, .83, .35, .06, .02, .05)
    m.mat(CREAM).box(.5, 1.1, .0, .2, .4, .1)
    for i in range(6): m.mat(PAPER).box(.5, .95 + i * .06, .055, .18, .04, .01)
    return m.finish(dist=.4)

@model
def fridge():
    m = Model('fridge')
    m.mat('#c8b070', .3, .1).box(0, .85, 0, .75, 1.7, .7, .04, 2)
    m.mat(DARK).box(0, 1.2, .352, .72, .01, .005)
    m.mat(CHROME).box(.3, 1.35, .37, .03, .2, .04).box(.3, 1.0, .37, .03, .3, .04)
    return m.finish(dist=.3)

@model
def kitchen():
    m = Model('kitchen')
    m.mat('#7a8a4a', .5).box(0, .45, 0, 2.4, .86, .6); m.mat('#d8c8a0', .3).box(0, .9, .02, 2.44, .05, .66, .01)
    for i in range(4): m.mat('#86964e', .5).box(-.9 + i * .6, .42, .305, .56, .62, .02, .005); m.mat(CHROME).box(-.9 + i * .6 + .2, .62, .325, .02, .1, .02)
    m.mat(STEEL).box(-.5, .927, 0, .6, .01, .42); m.mat(CHROME).tube([(-.5, .92, -.25), (-.5, 1.15, -.25), (-.5, 1.15, -.1)], .015)
    m.mat('#7a8a4a', .5).box(0, 1.85, -.14, 2.4, .7, .34)
    for i in range(4): m.mat('#86964e', .5).box(-.9 + i * .6, 1.85, .035, .56, .64, .02, .005)
    m.mat('#c85a2a', .3).cyl(.6, 1.02, 0, .12, .18, 14); m.mat(PAPER).cyl(.2, .94, .1, .13, .02, 16)
    return m.finish(dist=.3)

@model
def stereo():
    m = Model('stereo')
    m.mat(WALNUT).box(0, .35, 0, 1.4, .6, .45, .01)
    for s in (-1, 1): m.box(s * .6, .03, 0, .05, .06, .4)
    m.mat(DARK).box(-.3, .35, .226, .7, .45, .01)
    for i in range(30): m.mat(m.rng.choice(['#c8a040', '#8a3020', '#304a6a', '#d8d0c0', '#202020', '#6a7a3a']), .6).box(-.62 + i * .022, .33, .235, .018, .32, .02)
    m.mat(WALNUT).box(-.3, .7, 0, .5, .1, .4, .01); m.mat(BLACK).cyl(-.33, .76, 0, .15, .015, 24); m.mat('#c04030').cyl(-.33, .77, 0, .05, .005, 12)
    m.mat(CHROME).rod((-.1, .78, -.12), (-.22, .78, .05), .006)
    m.mat(STEEL).box(.35, .72, 0, .5, .14, .35, .005); m.mat('#ffc060', .3, 0, 1.5).box(.3, .74, .177, .28, .04, .005)
    for s in (-1, 1):
        m.mat(WALNUT).box(s * 1.05, .45, 0, .45, .9, .35, .01); m.mat('#3a3028', .95, k=CLOTH).box(s * 1.05, .45, .178, .39, .82, .01)
    return m.finish(dist=.3)

@model
def couch():
    m = Model('couch'); C = Mat('#8a5a2a', .9, k=CLOTH)
    m.mat(C).box(0, .22, 0, 2.1, .26, .9, .05, 2).box(0, .6, -.35, 2.1, .6, .22, .07, 2)
    for s in (-1, 1): m.box(s * .97, .45, 0, .2, .36, .9, .07, 2)
    for i in (-1, 0, 1): m.mat('#9a6a34', .9, k=CLOTH).box(i * .58, .4, .08, .56, .14, .7, .05, 2)
    m.mat(WALNUT)
    for s in (-1, 1):
        for z in (-.35, .35): m.cyl(s * .95, .05, z, .03, .1, 8)
    return m.finish(dist=.4)

@model
def bed():
    m = Model('bed')
    m.mat(WALNUT).box(0, .15, 0, 1.6, .3, 2.1, .02).box(0, .55, -1.05, 1.7, 1.1, .08, .02)
    m.mat('#3e5a8a', .95).box(0, .42, 0, 1.56, .26, 2.04, .07, 3)
    m.mat('#e8e2d6', .95).box(-.38, .6, -.75, .6, .13, .38, .06, 2).box(.38, .6, -.75, .6, .13, .38, .06, 2)
    return m.finish(dist=.3)

@model
def toilet():
    m = Model('toilet'); W_ = Mat('#e0dcd0', .2)
    m.mat(W_).lathe([(.12, 0), (.1, .15), (.18, .3), (.2, .4), (0, .4)], 16, sz=1.25).box(0, .6, -.3, .46, .38, .2, .03, 2).box(0, .8, -.3, .5, .04, .23, .01)
    return m.finish(ao=.4)

@model
def laundry():
    m = Model('laundry', 2)
    for i in range(14):
        a = m.rng.random() * tau; r = m.rng.random() * .4
        m.mat(m.rng.choice(['#6a7a9a', '#a85a3a', '#c8c0a8', '#5a6a4a', '#8a7a5a', '#3a4a6a']), .95).ball(cos(a) * r, .08 + (.4 - r) * .6, sin(a) * r, .2, 8, (1.2, .45, 1))
    m.push(.1, .42, .1, ry=.4, rz=.15).mat('#8ab0d8', .6).box(0, 0, 0, .2, .04, .26).pop()
    return m.finish(dist=.3)

@model
def bookshelf():
    m = Model('bookshelf', 4); m.micro = False
    m.mat(WALNUT)
    for s in (-1, 1): m.box(s * .6, 1.0, 0, .04, 2.0, .34)
    m.box(0, 1.0, -.16, 1.2, 2.0, .02)
    for i in range(6):
        m.mat(WALNUT).box(0, .05 + i * .39, 0, 1.2, .03, .34)
        if i == 5: break
        x = -.57
        while x < .5:
            t = m.rng.uniform(.03, .08); h = m.rng.uniform(.22, .32)
            m.mat(m.rng.choice(['#6a2420', '#3a3028', '#2a3440', '#8a6a40', '#34402c', '#a89a78', '#b06a2a']), .8, k=PLAIN).box(x + t / 2, .065 + i * .39 + h / 2, .02, t - .004, h, .24); x += t
    return m.finish(dist=.25, rays=6)

@model
def dinette():
    m = Model('dinette')
    m.mat('#d8b860', .3).cyl(0, .74, 0, .5, .03, 24); m.mat(CHROME).torus(0, .74, 0, .5, .015, 24, 4).cyl(0, .37, 0, .03, .72, 8).cyl(0, .02, 0, .25, .04, 16, r2=.1)
    return m.finish(ao=.3)

@model
def dchair():
    m = Model('dchair')
    m.mat(CHROME)
    for s in (-1, 1): m.tube([(s * .2, 0, .2), (s * .2, .43, .18), (s * .2, .43, -.2), (s * .2, 0, -.24)], .012); m.rod((s * .2, .43, -.2), (s * .2, .85, -.25), .012)
    m.mat('#b8482a', .4).box(0, .45, 0, .44, .06, .42, .02, 2).box(0, .75, -.24, .42, .24, .05, .02, 2)
    return m.finish(ao=.3)

@model
def shake():
    m = Model('shake')
    m.mat('#e8c8c0', .2).lathe([(.04, 0), (.01, .02), (.01, .05), (.03, .07), (.045, .2), (0, .2)], 12)
    m.mat('#fff4ec', .6).ball(0, .2, 0, .045, 10, (1, .7, 1)); m.mat('#c02020').rod((.01, .2, 0), (.03, .3, 0), .004, 4)
    return m.finish(ao=0)

@model
def matchboxes():
    m = Model('matchboxes', 6)
    for i in range(6):
        for j in range(4):
            x, z = (i - 2.5) * .075, (j - 1.5) * .1
            m.mat(['#c8a040', '#b04a30', '#4a6a8a'][(i + j) % 3], .7).box(x, .015, z, .06, .03, .08); m.mat(PAPER).box(x, .031, z, .04, .002, .05)
    return m.finish(ao=.3)

@model
def lounger():
    m = Model('lounger')
    m.mat('#e8e4d8', .4)
    for s in (-1, 1): m.tube([(s * .32, 0, .8), (s * .32, .35, .8), (s * .32, .35, -.3), (s * .32, 0, -.4)], .018); m.rod((s * .32, .35, -.3), (s * .32, .9, -.7), .018)
    for i in range(10): m.mat('#d8a030' if i % 2 else '#e8e0c8', .6).box(0, .36, .78 - i * .115, .62, .02, .1)
    m.push(0, .36, -.3, rx=.94)
    for i in range(6): m.mat('#d8a030' if i % 2 else '#e8e0c8', .6).box(0, 0, -.06 - i * .115, .62, .02, .1)
    m.pop()
    return m.finish(ao=.3)

@model
def parasol():
    m = Model('parasol')
    m.mat('#e8e4d8', .4).rod((0, 0, 0), (0, 2.4, 0), .02).cyl(0, .03, 0, .25, .06, 12)
    for i in range(8):
        a, b = i / 8 * tau, (i + 1) / 8 * tau
        V = [(0, 2.45, 0), (cos(a) * 1.3, 2.0, sin(a) * 1.3), (cos(b) * 1.3, 2.0, sin(b) * 1.3)]
        m.mat('#c8602a' if i % 2 else '#e8dcc0', .8, k=LEAF).sheet(V, [(0, 1, 2)], .01)
    return m.finish(ao=0)

@model
def palm():
    m = Model('palm', 9)
    pts = [(sin(t / 10 * 1.5) * .8, t * .8, 0) for t in range(11)]
    m.mat('#7a6a58', .95, k=WOOD).tube(pts, .22, 8, .14)
    top = Vector(pts[-1])
    for i in range(14):
        a = i / 14 * tau + m.rng.random() * .3; L = m.rng.uniform(2.4, 3.2); lift = m.rng.uniform(.2, 1.0)
        d = Vector((cos(a), 0, sin(a))); s = Vector((-sin(a), 0, cos(a))); V, F = [], []
        for k in range(7):
            t = k / 6; c = top + d * L * t + Vector((0, lift * sin(t * 2.2) - t * t * 1.4, 0)); w = .45 * sin(min(1, t * 1.1 + .08) * pi) + .02
            V += [c - s * w - Vector((0, .15, 0)), c, c + s * w - Vector((0, .15, 0))]
            if k: b = k * 3; F += [(b - 3, b - 2, b + 1, b), (b - 2, b - 1, b + 2, b + 1)]
        m.mat(m.rng.choice(['#4a6a2a', '#5a7a30', '#3e5e28']), .7, k=LEAF).sheet([tuple(v) for v in V], F, .01)
    return m.finish(ao=.3)

# ------------------------------------------------------------------ outside
def wheels(m, x, zs, r=.34, w=.22):
    for s in (-1, 1):
        for z in zs: m.mat(RUBBER).cyl(s * x, r, z, r, w, 20, 'x', bev=.05); m.mat(CHROME).cyl(s * (x + .01), r, z, r * .58, w, 14, 'x')

def car(name, col, L=2.6, roof=None):
    m = Model(name); body = Mat(col, .3, .4)
    m.mat(body).loft([(-L, .86, .24, .66), (-L + .15, .95, .3, .68), (-1, .98, .32, .68), (1, .98, .31, .67), (L - .15, .95, .28, .65), (L, .88, .24, .63)], 20, power=6)
    m.mat(GLASS).loft([(-1.5, .86, .04, .98), (-.95, .78, .26, 1.14), (.35, .78, .26, 1.14), (.95, .86, .04, .97)], 16, power=5)
    m.mat(roof or body).box(0, 1.4, -.3, 1.36, .06, 1.3, .03, 2)
    for s in (-1, 1): m.mat(body).rod((s * .84, .98, .95), (s * .66, 1.39, .33), .03).rod((s * .84, .98, -1.45), (s * .66, 1.39, -.93), .06).rod((s * .86, .98, -.3), (s * .68, 1.39, -.3), .03)
    m.mat(CHROME).box(0, .45, L, 1.9, .14, .14, .03).box(0, .45, -L, 1.9, .14, .14, .03).box(0, .7, L, 1.0, .22, .04)
    m.mat(DARK).box(0, .7, L + .015, .9, .16, .03)
    for s in (-1, 1):
        for k in (0, 1): m.mat('#fff0d0', .2, 0, 4).cyl(s * (.62 + k * .18), .7, L + .01, .08, .04, 12, 'z')
        m.mat('#ff2010', .2, 0, 3).box(s * .65, .72, -L - .01, .4, .14, .04)
        m.mat(CHROME).box(s * .985, .75, 0, .02, .03, L * 1.8)
        for z in (.75, -.3, -1.25): m.mat(BLACK).box(s * .978, .7, z, .012, .42, .012)
        for z in (-.15, -1.1): m.mat(CHROME).box(s * .99, .86, z, .03, .025, .14)
        m.mat(CHROME).rod((s * .9, .98, .6), (s * 1.06, 1.06, .6), .012); m.mat(body).box(s * 1.08, 1.08, .6, .1, .08, .06, .02)
        m.mat(STEEL).cyl(s * .5, .3, -L, .035, .2, 8, 'z')
    m.mat(CHROME).rod((.8, .98, 1.6), (.82, 1.9, 1.5), .005, 3)
    m.mat('#d8d8c8', .5, k=PLAIN).box(0, .62, -L - .01, .32, .15, .02)
    wheels(m, .86, (-L * .6, L * .6))
    return m.finish(dist=.6)

@model
def sedan(): return car('sedan', '#5a6a4a')
@model
def sedan2(): return car('sedan2', '#1c1e24', 2.7, Mat('#101012', .6))
@model
def sedan3(): return car('sedan3', '#8a4a2a', 2.5, Mat('#d8d0c0', .6))

@model
def bug():
    """A small round car."""
    m = Model('bug'); body = Mat('#c8a040', .35, .2)
    m.mat(body).loft([(-2.0, .4, .15, .5), (-1.7, .62, .35, .65), (-1.0, .68, .6, .85), (-.2, .7, .68, .88), (.5, .68, .6, .82), (1.0, .6, .35, .65), (1.7, .45, .25, .55), (2.0, .25, .12, .48)], 24, power=2.6)
    m.mat(GLASS).loft([(-1.25, .6, .05, 1.15), (-.8, .66, .2, 1.22), (.4, .66, .2, 1.2), (.85, .6, .05, 1.0)], 20, power=2.8)
    for s in (-1, 1):
        for z in (-1.2, 1.2): m.mat(body).ball(s * .62, .5, z, .45, 14, (.45, .7, 1.3))
        m.mat('#fff0d0', .2, 0, 4).cyl(s * .62, .62, 1.72, .1, .06, 12, 'z'); m.mat('#ff2010', .2, 0, 3).ball(s * .62, .6, -1.75, .06, 8)
        m.mat(DARK).box(s * .72, .3, 0, .16, .03, 1.4)
    m.mat(CHROME).tube([(-.7, .4, 1.85), (0, .4, 2.08), (.7, .4, 1.85)], .04).tube([(-.7, .4, -1.85), (0, .4, -2.08), (.7, .4, -1.85)], .04)
    wheels(m, .66, (-1.2, 1.2), .32, .18)
    return m.finish(dist=.5)

@model
def mast():
    """Lattice microwave tower, 24 m."""
    m = Model('mast'); H = 24; n = 12
    P = lambda i, k: (cos(i / 3 * tau) * (1.6 - 1.1 * k / n), H * k / n, sin(i / 3 * tau) * (1.6 - 1.1 * k / n))
    for k in range(n):
        m.mat('#b8b8b4' if (k // 2) % 2 else '#b03a2a', .5, .4)
        for i in range(3):
            m.rod(P(i, k), P(i, k + 1), .06, 5); m.rod(P(i, k + 1), P(i + 1, k + 1), .03, 4); m.rod(P(i, k), P(i + 1, k + 1), .025, 4)
    m.mat(STEEL).cyl(0, 20, 0, 1.4, .1, 12)
    for i in range(4):
        m.push(0, 21 + (i % 2) * 1.8, 0, ry=i * tau / 4 + .3)
        m.mat('#d8d8d4', .5).lathe([(0, 0), (.5, .1), (.8, .35), (.8, .8)], 16, (0, 0, .7), 'z'); m.mat(STEEL).rod((0, 0, 0), (0, 0, .8), .05); m.pop()
    m.mat('#ff2010', .2, 0, 8).ball(0, H + .3, 0, .2, 8)
    return m.finish(ao=0)

@model
def horn():
    m = Model('horn')
    m.mat(STEEL).box(0, .6, 0, .3, 1.2, .3).box(0, .05, 0, 1.2, .1, 1.2)
    m.push(0, 1.6, 0)
    m.mat('#c8c8c4', .45, .3).loft([(-1.2, .15, .15), (-.4, .4, .4), (.8, .9, .8)], 16, power=5, cap=False)
    m.mat('#8a8a88', .8).box(0, 0, .78, 1.7, 1.5, .04)
    m.pop()
    return m.finish(ao=.4)

@model
def heli():
    m = Model('heli'); G = Mat('#4a5040', .6, .2)
    m.mat(G).loft([(-7, 1.0, .8, 2.6), (-5, 1.6, 1.5, 2.2), (5, 1.6, 1.5, 2.2), (6.8, 1.2, 1.1, 2.0), (7.6, .5, .5, 1.8)], 16, power=3)
    m.mat(GLASS).loft([(6.0, 1.45, .5, 2.6), (7.0, 1.1, .5, 2.4), (7.5, .5, .2, 2.1)], 12, power=3)
    m.mat(G).box(0, 4.2, -5.8, 1.2, 2.4, 2.6, .2, taper=(.8, .7)).box(0, 3.9, 5.2, 1.0, 1.0, 1.8, .2)
    for s in (-1, 1):
        m.mat(G).cyl(s * 1.7, 1.2, 0, .5, 8, 10, 'z').cyl(s * 1.3, 3.6, -5.5, .5, 2.2, 10, 'z')
        for z in (-4, 4): m.mat(RUBBER).cyl(s * 1.6, .4, z, .4, .4, 10, 'x')
    m.mark('f', 0, 4.6, 5.2); m.mark('r', 0, 5.6, -5.8)
    return m.finish(dist=2)

@model
def rotor():
    m = Model('rotor'); m.mat(DARK).cyl(0, 0, 0, .4, .4, 10)
    for i in range(3): m.push(ry=i / 3 * tau).box(4.5, 0, 0, 8.5, .06, .6).pop()
    return m.finish(ao=0)

@model
def pump():
    m = Model('pump')
    m.mat('#d8d0c0', .4).box(0, .8, 0, .7, 1.6, .45, .04, 2); m.mat('#b03a2a', .4).box(0, .4, .23, .66, .7, .02)
    m.mat('#fff0d0', .3, 0, 1.2).box(0, 1.2, .23, .5, .4, .02); m.mat('#fff0d0', .3, 0, 2).cyl(0, 1.85, 0, .25, .15, 16, 'z')
    m.mat(RUBBER).tube([(.35, 1.2, 0), (.6, .8, .05), (.55, .3, .05), (.4, .9, .1)], .02)
    return m.finish(ao=.4)

@model
def booth():
    m = Model('booth')
    m.mat(STEEL)
    for x in (-.45, .45):
        for z in (-.45, .45): m.box(x, 1.1, z, .06, 2.2, .06)
    m.box(0, 2.25, 0, 1.0, .2, 1.0, .02).box(0, .15, 0, .96, .3, .96)
    m.mat('#4080d0', .3, 0, 2).box(0, 2.25, .505, .8, .14, .01)
    m.mat('#fff4e0', .3, 0, 3).box(0, 2.14, 0, .7, .02, .7)
    m.mat(DARK).box(0, 1.4, -.38, .25, .5, .12, .01); m.mat(BLACK).box(-.08, 1.45, -.3, .06, .24, .06, .02)
    return m.finish(ao=.3)

@model
def signal():
    m = Model('signal')
    m.mat(STEEL).rod((0, 0, 0), (0, 6, 0), .1, 8).rod((0, 5.8, 0), (5, 5.8, 0), .07, 6)
    m.mat('#c8a020', .5, k=PAINT).box(4.5, 5.2, 0, .36, 1.0, .3, .03)
    for i, c in enumerate(('#ff2010', '#402a08', '#08301a')): m.mat(c, .2, 0, 6 if i == 0 else 0).cyl(4.5, 5.5 - i * .3, .16, .11, .03, 12, 'z')
    return m.finish(ao=0)

@model
def gate():
    """Chain-link security gate."""
    m = Model('gate'); w, h = 2.4, 2.6
    m.mat(STEEL)
    for x in (-w / 2, 0, w / 2): m.box(x, h / 2, 0, .06, h, .06)
    for y in (.05, 1.2, h): m.box(0, y, 0, w, .06, .06)
    m.mat('#8a8e94', .5, .8)
    for i in range(-16, 17):
        for s in (-1, 1):
            # diagonal wire clipped to the frame
            pts = []
            for t in range(0, 61):
                y = t / 60 * h; x = i * .16 + s * (y - h / 2) * .8
                if abs(x) <= w / 2: pts.append((x, y, 0))
            if len(pts) > 1: m.rod(pts[0], pts[-1], .006, 3)
    m.mat(DARK).box(.12, 1.2, .05, .14, .2, .08); m.mat('#ff3020', .2, 0, 4).box(.12, 1.25, .095, .05, .03, .01)
    return m.finish(ao=0)

@model
def palmreader():
    m = Model('palmreader')
    m.mat(GREY2).box(0, .5, 0, .2, 1.0, .2)
    m.push(0, 1.05, 0, rx=.4).mat(DARK).box(0, 0, 0, .36, .12, .4, .02).mat('#60c0ff', .2, 0, 2.5).box(0, .065, .02, .22, .01, .26).pop()
    return m.finish(ao=.4)

@model
def lift():
    m = Model('lift')
    m.mat(STEEL).box(0, 1.2, .03, 1.8, 2.4, .06)
    for s in (-1, 1): m.mat('#b0b0aa', .3, .9).box(s * .36, 1.1, .07, .71, 2.2, .03)
    m.mat(DARK).box(0, 2.55, .04, .8, .2, .06)
    for i in range(7): m.mat('#ffb040', .3, 0, 3 if i == 2 else .2).box(-.3 + i * .1, 2.55, .075, .05, .06, .01)
    m.mat(BRASS).box(1.1, 1.2, .03, .12, .25, .03)
    return m.finish(ao=.3)

# ------------------------------------------------------------------ clutter
@model
def binders():
    m = Model('binders', 5); x = -.2
    for i in range(7):
        t = m.rng.uniform(.04, .07); lean = -.25 if i == 6 else 0
        m.push(x + t / 2 + (.03 if lean else 0), 0, m.rng.uniform(-.02, .02), rz=lean)
        m.mat(m.rng.choice(['#2a3a5a', '#6a2420', '#2a2a2a', '#3a5a3a', '#8a7a5a']), .6, k=PLAIN).box(0, .15, 0, t - .004, .3, .26, .004)
        m.mat(PAPER).box(0, .2, .131, t * .6, .08, .002); m.pop(); x += t
    return m.finish(ao=.4, rays=6)

@model
def reelpile():
    m = Model('reelpile', 7)
    for i in range(m.rng.randint(4, 6)):
        m.mat(m.rng.choice(['#3a6aa0', '#3a6aa0', '#b03a30', '#d8d4c8', '#2a2a2a']), .4).cyl(m.rng.uniform(-.02, .02), .015 + i * .03, m.rng.uniform(-.02, .02), .14, .028, 20)
    m.mat(PAPER).box(0, (i + 1) * .03, .05, .08, .002, .04)
    return m.finish(ao=.4)

@model
def cablecoil():
    m = Model('cablecoil', 2); m.mat(RUBBER)
    pts = [(cos(a / 8 * tau) * (.2 + .02 * sin(a)), .012 + a / 40 * .05, sin(a / 8 * tau) * (.2 + .015 * cos(a * .7))) for a in range(41)]
    m.tube(pts + [(.35, .012, .1), (.6, .012, .05), (.8, .012, .2)], .012, 5)
    return m.finish(ao=0)

@model
def wastebin():
    m = Model('wastebin', 3)
    m.mat('#4a4e50', .5, .5).lathe([(0, 0), (.12, 0), (.15, .34), (.145, .34), (.115, .01), (0, .01)], 16, cap=False)
    for i in range(6): m.mat(PAPER).ball(m.rng.uniform(-.07, .07), .3 + m.rng.uniform(0, .06), m.rng.uniform(-.07, .07), .05, 6)
    return m.finish(ao=.4)

@model
def coatrack():
    m = Model('coatrack')
    m.mat(WALNUT).cyl(0, .02, 0, .22, .04, 16, r2=.18).cyl(0, .9, 0, .02, 1.8, 8).ball(0, 1.82, 0, .035, 8)
    for i in range(4):
        a = i / 4 * tau; m.mat(BRASS).tube([(0, 1.6, 0), (cos(a) * .12, 1.62, sin(a) * .12), (cos(a) * .16, 1.72, sin(a) * .16)], .008, 4)
    m.push(.14, 1.68, 0, rx=pi / 2).mat('#6a5a44', .95, k=CLOTH).loft([(0, .05, .04), (.08, .17, .08), (.5, .19, .1), (.95, .22, .11)], 12).pop()
    m.mat('#3a3a3c', .9, k=CLOTH).cyl(-.14, 1.74, 0, .16, .012, 16).cyl(-.14, 1.79, 0, .09, .1, 14, r2=.08)
    return m.finish(ao=.4)

@model
def deskset():
    """Pencil cup, stapler, ashtray and a memo spike."""
    m = Model('deskset', 4)
    m.mat(DARK).cyl(0, .05, 0, .035, .1, 12)
    for i in range(5): a = i * 1.3; m.mat('#d8a020' if i % 2 else '#2a4a8a', .5, k=PLAIN).rod((cos(a) * .015, .05, sin(a) * .015), (cos(a) * .04, .17, sin(a) * .04), .004, 4)
    m.mat(DARK).box(.16, .01, .03, .04, .02, .15).box(.16, .04, .03, .035, .03, .14, .006)
    m.mat('#8a5a20', .15, .2, k=PLAIN).lathe([(0, 0), (.06, 0), (.07, .03), (.055, .03), (.04, .012), (0, .012)], 14, (-.16, 0, .05), cap=False)
    m.mat(PAPER).rod((-.17, .03, .05), (-.12, .04, .07), .004, 4)
    m.mat(DARK).cyl(.05, .008, -.14, .04, .016, 12); m.mat(STEEL).rod((.05, .01, -.14), (.05, .15, -.14), .002, 3)
    for i in range(4): m.push(.05, .03 + i * .008, -.14, ry=i * .7).mat(PAPER).box(0, 0, 0, .08, .002, .1).pop()
    return m.finish(ao=0)

@model
def condiment():
    m = Model('condiment')
    m.mat(CHROME).box(0, .06, 0, .12, .12, .08, .006); m.mat(PAPER).box(0, .07, .041, .09, .08, .002).box(0, .07, -.041, .09, .08, .002)
    for s, c in ((-1, '#e8e8e0'), (1, '#3a3028')): m.mat(c, .2, k=PLAIN).cyl(s * .1, .04, 0, .02, .08, 10, r2=.016); m.mat(CHROME).cyl(s * .1, .09, 0, .017, .02, 10)
    m.mat('#a01c14', .2, k=PLAIN).lathe([(.03, 0), (.03, .13), (.014, .17), (.014, .2)], 12, (0, 0, .1))
    return m.finish(ao=0)

@model
def tray():
    m = Model('tray', 8)
    m.mat('#8a5a3a', .5, k=PLAIN).box(0, .01, 0, .44, .02, .34, .006)
    m.mat('#f0ece4', .3, k=PLAIN).cyl(-.05, .028, 0, .12, .015, 18); m.mat('#8a5a2a', .8, k=PLAIN).ball(-.06, .05, .01, .05, 8, (1.3, .5, 1)); m.mat('#5a7a2a', .8, k=PLAIN).ball(-.01, .045, -.05, .035, 8, (1, .5, 1))
    m.mat('#c8d8e0', .1, .3).cyl(.15, .08, -.08, .032, .12, 12, r2=.038); m.mat('#e8e0c8', .3, k=PLAIN).cyl(.15, .06, .08, .04, .08, 12)
    return m.finish(ao=0)

@model
def toolbox():
    m = Model('toolbox')
    m.mat(RED).box(0, .1, 0, .5, .2, .22, .01); m.mat(CHROME).rod((-.1, .23, 0), (.1, .23, 0), .01).rod((-.1, .2, 0), (-.1, .23, 0), .008).rod((.1, .2, 0), (.1, .23, 0), .008)
    for s in (-.15, .15): m.box(s, .15, .113, .03, .05, .01)
    return m.finish(ao=.3)

@model
def roofvent():
    m = Model('roofvent')
    m.mat(STEEL).box(0, .4, 0, 1.6, .8, 1.2, .03).cyl(.4, 1.2, 0, .25, .8, 12).cyl(.4, 1.7, 0, .4, .25, 12, r2=.05)
    m.mat(DARK)
    for i in range(6): m.box(0, .15 + i * .1, .605, 1.3, .05, .02)
    m.mat(STEEL).tube([(-.8, .4, 0), (-1.6, .4, 0), (-1.8, .2, 0), (-1.8, 0, 0)], .15, 8)
    return m.finish(ao=.4)

# ------------------------------------------------------------------ carried and worn
@model
def specs():
    m = Model('specs')
    for s in (-1, 1):
        m.mat('#2a1c14', .3)
        m.box(s * .032, .016, .02, .05, .007, .005).box(s * .032, -.016, .02, .044, .004, .004)
        for k in (-1, 1): m.box(s * .032 + k * .023, 0, .02, .004, .034, .004)
        m.rod((s * .056, .01, .018), (s * .076, .01, -.09), .0025, 3)
    m.rod((-.01, .008, .021), (.01, .008, .021), .003, 3)
    return m.finish(ao=0)

@model
def headset():
    m = Model('headset')
    m.mat(DARK).torus(0, 0, -.085, .1, .006, 16, 4, 'z', 0, pi)
    for s in (-1, 1): m.cyl(s * .098, -.02, -.085, .035, .03, 12, 'x')
    m.mat(CHROME).tube([(.1, -.03, -.07), (.09, -.07, 0), (.03, -.08, .03)], .004, 4); m.mat(DARK).ball(.03, -.08, .03, .01, 6)
    return m.finish(ao=0)

@model
def tireiron():
    m = Model('tireiron'); m.mat('#3a3c40', .4, .9).tube([(0, 0, -.1), (0, 0, .4), (0, .06, .46)], .012, 6); return m.finish(ao=0)

@model
def strut():
    m = Model('strut'); m.mat(STEEL).box(0, 0, .45, .05, .05, 1.2); m.box(0, 0, 1.05, .2, .05, .05); return m.finish(ao=0)

@model
def briefcase():
    m = Model('briefcase'); m.mat('#1e1a18', .4).box(0, -.2, 0, .1, .32, .44, .015); m.mat(CHROME).box(0, -.04, 0, .105, .015, .44); m.mat(DARK).box(0, -.02, 0, .02, .04, .12)
    return m.finish(ao=0)

# ------------------------------------------------------------------ inside the machine
@model
def core():
    """A ferrite core on its wires."""
    m = Model('core'); m.mat('#ffffff', .35, .6).torus(0, 0, 0, .3, .11, 14, 6); return m.finish(ao=0)

@model
def node():
    """A claimable block of memory."""
    m = Model('node')
    m.mat('#2a3038', .35, .8).cyl(0, .2, 0, 1.6, .4, 6, r2=1.4).cyl(0, .5, 0, 1.0, .3, 6)
    for i in range(6):
        a = i / 6 * tau; m.mat('#3a424c', .3, .8).rod((cos(a) * 1.2, .4, sin(a) * 1.2), (cos(a) * .7, 2.6, sin(a) * .7), .08, 5)
    m.mat('#3a424c', .3, .8).torus(0, 2.6, 0, .7, .08, 6, 4)
    return m.finish(ao=.4)

@model
def watcher():
    m = Model('watcher')
    m.mat('#3a1418', .3, .8).lathe([(0, -1), (.7, -.2), (.8, 0), (.7, .2), (0, 1)], 4, smooth=False)
    m.mat('#ff3020', .2, 0, 6).torus(0, 0, 0, .85, .05, 16, 4).ball(0, 0, .6, .22, 8)
    return m.finish(ao=0)

@model
def shard():
    m = Model('shard', 3)
    for i in range(7):
        a = i / 7 * tau; h = 3 if i == 0 else m.rng.uniform(1.2, 2.2); r = .5 if i == 0 else .3
        m.push(0 if i == 0 else cos(a) * .4, 0, 0 if i == 0 else sin(a) * .4, ry=-a, rz=0 if i == 0 else -.4)
        m.mat('#cfeeff', .1, .3, .4).lathe([(r, 0), (r, h * .75), (0, h)], 6, smooth=False); m.pop()
    return m.finish(ao=0)

@model
def spark():
    m = Model('spark')
    m.mat('#ffffff', .2, 0, 6).lathe([(0, -.35), (.3, 0), (0, .35)], 6, smooth=False)
    m.mat('#ffffff', .2, 0, 3).torus(0, 0, 0, .55, .03, 20, 4)
    return m.finish(ao=0)

if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = []
    for k, f in REG.items():
        if only and k not in only: continue
        try: out.append(f())
        except Exception:
            import traceback; traceback.print_exc(); print('FAIL', k)
    save_pack(f'{ROOT}/models/hero.bin' if not only else '/tmp/hero_test.bin', out)
