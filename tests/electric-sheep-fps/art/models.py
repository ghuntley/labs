# blender -b --python models.py [-- name ...]   (named models replace their entries in the pack)
# Hero assets modelled in Blender for this game. Held items point along +z with the grip at the origin.
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from kit import Model, Mat, save_pack, ROOT
from sculpt import Sculpt, col, mix, ss, noise, fbm, v3
import animals

pi, sin, cos, tau = math.pi, math.sin, math.cos, math.tau
REG = {}
def model(f): REG[f.__name__] = f; return f

STEEL = Mat('#8a8e94', .35, 1); CHROME = Mat('#d0d4da', .15, 1); DARK = Mat('#1e1f22', .5, .3); BLACK = Mat('#101012', .6)
BRASS = Mat('#b08a48', .3, 1); COPPER = Mat('#b0683c', .32, 1); WHITE = Mat('#d8d6d0', .4); CREAM = Mat('#cfc6ae', .45)
RUBBER = Mat('#161616', .85); GUN = Mat('#3c3f44', .38, .85); BLUED = Mat('#2a2e36', .3, .9); WALNUT = Mat('#5a3420', .45); GLASS = Mat('#0c1014', .06, .8)
def lit(c, e=3): return Mat(c, .3, 0, e)
RED, AMBER, CYAN, GREEN = lit('#ff3a20', 4), lit('#ffa030', 3), lit('#40c8ff', 3), lit('#50ff90', 3)

def grip(m, mat=WALNUT, tilt=.28, h=.11, d=.048, w=.032, y=0, z=0):
    m.push(0, y, z, rx=tilt); m.mat(mat).box(0, 0, 0, w, h, d, .008, 3)
    for i in range(6): m.mat(BLACK).box(0, -h * .35 + i * h * .12, 0, w + .001, .003, d * .7)
    m.mat(GUN).box(0, -h / 2, 0, w + .004, .01, d + .004, .003); m.pop()
def guard(m, z=.045, y=.02):
    m.mat(GUN).tube([(0, y + .015, z - .03), (0, y - .018, z - .022), (0, y - .024, z), (0, y - .018, z + .025), (0, y + .015, z + .032)], .004, 6)
    m.mat(STEEL).tube([(0, y + .015, z - .004), (0, y, z), (0, y - .01, z - .006)], .0035, 5)
def fins(m, y, z0, z1, n, r, t=.004, mat=GUN):
    m.mat(mat)
    for i in range(n): m.cyl(0, y, z0 + (z1 - z0) * i / max(1, n - 1), r, t, 20, 'z')
def screws(m, pts, r=.003):
    for p in pts: m.mat(STEEL).cyl(*p, r, .004, 8, 'x')
def wear(c, c2='#6a4a34', f=8, k=.5, rough=.5):
    return lambda P, N: (mix(col(c) * (.85 + .3 * fbm(P, f * 3, 2))[:, None], c2, ss(.55, .75, fbm(P, f, 3)) * k), rough)

# ------------------------------------------------------------------ held items
@model
def laser():
    """Police laser tube: a long glass emitter in a finned jacket."""
    m = Model('laser'); y = .075
    m.mat(BLUED).prism([(-.06, .045), (.12, .045), (.14, .06), (.14, .1), (-.04, .105), (-.065, .085)], .036, 'x', bev=.005, seg=2)
    m.mat(STEEL).box(0, .075, .04, .038, .012, .15, .002)
    m.mat(GUN).cyl(0, y + .005, .2, .02, .14, 20, 'z', bev=.003)
    fins(m, y + .005, .145, .215, 8, .027)
    m.mat(lit('#ff4020', 2.5)).cyl(0, y + .005, .3, .011, .08, 14, 'z')
    for i in range(4):
        a = i / 4 * tau + pi / 4; m.mat(STEEL).rod((cos(a) * .017, y + .005 + sin(a) * .017, .26), (cos(a) * .017, y + .005 + sin(a) * .017, .34), .003)
    m.mat(BRASS).lathe([(.012, 0), (.022, 0), (.024, .01), (.02, .03), (.014, .03), (.012, .02)], 20, (0, y + .005, .335), 'z')
    m.mat(lit('#ffb090', 6)).cyl(0, y + .005, .358, .011, .004, 14, 'z')
    m.mat(BRASS).cyl(0, y + .005, .265, .022, .012, 20, 'z', bev=.002)
    # cell on the side and charge window
    m.mat(COPPER).cyl(0, .045, .17, .013, .09, 14, 'z', bev=.003)
    for i in range(5): m.mat(lit('#ff5020', 3)).box(.0185, .09, .0 + i * .016, .003, .008, .01)
    m.mat(GUN).box(0, .112, .1, .008, .014, .02, .002); m.mat(GUN).box(.01, .112, -.03, .008, .014, .014, .002).box(-.01, .112, -.03, .008, .014, .014, .002)
    m.mat(lit('#ffb080', 3)).box(0, .116, .089, .004, .004, .002)
    m.mat(GUN).cyl(0, y + .005, -.066, .011, .01, 14, 'z', bev=.002); m.mat(lit('#ff5020', 1.5)).cyl(0, y + .005, -.0715, .004, .002, 10, 'z')
    screws(m, [(.019, .06, .11), (.019, .06, -.04), (-.019, .06, .11), (-.019, .06, -.04)])
    grip(m); guard(m, .05, .028)
    m.mark('muzzle', 0, y + .005, .37); m.mark('sight', 0, .118, 0)
    return m.finish(dist=.04, rays=10)

@model
def carbine():
    """Department pulse carbine."""
    m = Model('carbine'); y = .085
    m.mat('#4a4c48', .5, .5).prism([(-.14, .05), (.3, .05), (.34, .07), (.34, .11), (.28, .125), (-.1, .125), (-.15, .1)], .05, 'x', bev=.007, seg=2)
    m.mat(GUN).box(0, .13, .08, .026, .012, .4, .002)
    for i in range(18): m.box(0, .138, -.1 + i * .021, .03, .006, .01)
    m.mat(DARK).box(0, .09, .22, .056, .05, .16, .006, 2)
    for i in range(6): m.mat(BLACK).box(0, .09, .16 + i * .024, .058, .026, .01)
    m.mat(GUN).cyl(0, y, .42, .017, .18, 18, 'z'); fins(m, y, .36, .44, 7, .026, .005)
    m.mat(BLUED).lathe([(.014, 0), (.024, 0), (.026, .015), (.026, .06), (.02, .07), (.014, .07)], 18, (0, y, .5), 'z')
    m.mat(lit('#ffb060', 5)).cyl(0, y, .565, .013, .004, 12, 'z')
    m.mat(lit('#ff9030', 2.5)).box(0, .068, .05, .053, .008, .16)
    # cell
    m.push(0, .0, .12, rx=-.12); m.mat(BLUED).box(0, 0, 0, .036, .12, .06, .005, 2); m.mat(lit('#ff9030', 3)).box(0, -.01, 0, .038, .07, .012); m.mat(GUN).box(0, -.062, 0, .042, .012, .066, .003); m.pop()
    m.mark('cell', 0, 0, .12)
    # fore grip
    m.push(0, .01, .26, rx=-.15); m.mat(RUBBER).cyl(0, 0, 0, .017, .09, 14, bev=.004); m.pop(); m.mark('fore', 0, .005, .26)
    # sight
    m.mat(DARK).box(0, .148, .06, .036, .014, .07, .003)
    m.mat(DARK).lathe([(.02, -.03), (.024, -.03), (.024, .03), (.02, .03), (.02, -.03)], 20, (0, .176, .06), 'z', cap=False)
    m.mat(lit('#ff4020', 5)).ball(0, .176, .08, .0016, 6)
    # stock
    m.mat(GUN).cyl(0, .09, -.24, .016, .2, 12, 'z'); m.mat(DARK).prism([(-.2, .115), (-.365, .115), (-.365, -.01), (-.33, -.01), (-.22, .06)], .04, 'x', bev=.005)
    m.mat(RUBBER).box(0, .05, -.372, .044, .13, .015, .005)
    screws(m, [(.026, .1, -.08), (.026, .1, .1), (-.026, .1, -.08), (-.026, .1, .1)], .004)
    m.mat('#c8a040', .5).box(.026, .105, 0, .002, .012, .05)
    grip(m, RUBBER, .3); guard(m, .05, .032)
    m.mark('muzzle', 0, y, .58); m.mark('sight', 0, .176, 0)
    return m.finish(dist=.05, rays=10)

@model
def scatter():
    """Heavy arc projector with twin coils."""
    m = Model('scatter'); y = .09
    m.mat('#5a3a2a', .45, .6).box(0, y, .05, .07, .09, .34, .012, 3)
    m.mat(GUN).box(0, y + .05, .05, .04, .016, .3, .004)
    for s in (-1, 1):
        m.mat(BLUED).cyl(s * .022, y, .32, .02, .24, 16, 'z')
        for i in range(9): m.mat(COPPER).torus(s * .022, y, .25 + i * .016, .022, .005, 14, 5, 'z')
        m.mat(lit('#60b0ff', 4)).cyl(s * .022, y, .445, .015, .01, 12, 'z')
    m.mat(GUN).box(0, y, .42, .1, .06, .03, .008, 2).box(0, y, .23, .1, .07, .03, .008, 2)
    m.mat(lit('#60b0ff', 3)).cyl(0, y + .005, .02, .03, .1, 16, 'z')
    for s in (-1, 1):
        for i in range(5): m.mat(GUN).box(s * .038, y + .005, -.03 + i * .025, .008, .075, .01)
    m.mat(lit('#60b0ff', 2.5)).box(0, y + .005, .02, .072, .05, .1)
    m.mat(WALNUT).box(0, .035, .3, .06, .045, .16, .014, 3); m.mark('fore', 0, .03, .3)
    m.mat(GUN).cyl(0, .035, .3, .014, .2, 10, 'z')
    m.mat(WALNUT).prism([(-.1, .12), (-.366, .08), (-.366, -.05), (-.33, -.05), (-.12, .05)], .05, 'x', bev=.008)
    m.mat(RUBBER).box(0, .015, -.372, .052, .14, .016, .005)
    m.mat(BRASS).ball(0, y + .04, .42, .006, 8)
    m.mat(STEEL).tube([(.036, y + .02, -.08), (.05, y + .02, .0), (.05, y + .01, .2), (.04, y, .23)], .005, 6)
    grip(m, WALNUT, .3); guard(m, .05, .03)
    m.mark('muzzle', 0, y, .46); m.mark('sight', 0, .15, 0)
    return m.finish(dist=.05, rays=10)

@model
def stunner():
    m = Model('stunner'); y = .075
    m.mat('#8a7440', .5, .2).loft([(-.06, .016, .025, y), (-.04, .022, .032, y), (.1, .022, .032, y), (.16, .02, .028, y)], 16, power=3)
    m.mat(DARK).box(0, y - .005, .04, .046, .03, .12, .005, 2)
    m.mat(DARK).box(0, y, .18, .04, .05, .05, .006, 2)
    for s in (-1, 1):
        m.mat(STEEL).rod((s * .012, y + .012, .2), (s * .012, y + .012, .25), .004); m.mat(STEEL).rod((s * .012, y - .012, .2), (s * .012, y - .012, .25), .004)
        m.mat(lit('#70c0ff', 5)).ball(s * .012, y + .012, .252, .006, 8).ball(s * .012, y - .012, .252, .006, 8)
    m.mat(lit('#70c0ff', 3)).box(0, y - .005, .04, .048, .008, .08)
    m.mat(DARK).box(0, y + .036, .0, .02, .01, .06, .003)
    grip(m, RUBBER, .25); guard(m, .05, .028)
    m.mark('muzzle', 0, y, .26); m.mark('sight', 0, .12, 0)
    return m.finish(dist=.04, rays=10)

@model
def revolver():
    m = Model('revolver'); y = .085
    m.mat(BLUED).cyl(0, y, .16, .011, .16, 16, 'z').box(0, y + .012, .16, .012, .008, .16, .002).box(0, y - .014, .13, .014, .014, .1, .003)
    m.mat(BLACK).cyl(0, y, .2405, .006, .002, 10, 'z')
    m.mat(BLUED).box(0, y + .022, .23, .005, .012, .015)
    m.mat('#4a4e56', .3, .9).cyl(0, y - .012, .05, .022, .045, 18, 'z', bev=.003)
    for i in range(6): a = i / 6 * tau; m.mat(BLACK).cyl(cos(a) * .021, y - .012 + sin(a) * .021, .052, .004, .03, 6, 'z')
    m.mat(BLUED).box(0, y + .016, .045, .014, .01, .08, .002).box(0, y - .04, .045, .02, .012, .08, .003).box(0, y - .015, .015, .026, .06, .025, .004, 2)
    m.mat(STEEL).prism([(.012, y - .01), (.005, y + .012), (-.014, y + .02), (-.016, y + .014), (.0, y - .02)], .008, 'x')
    m.mat(BLUED).prism([(.02, y - .045), (.02, y), (.0, y + .005), (-.02, y - .04)], .026, 'x', bev=.003)
    grip(m, WALNUT, .35, .105, .045, .034, .0, -.005); guard(m, .05, .025)
    m.mark('muzzle', 0, y, .25); m.mark('sight', 0, .112, 0)
    return m.finish(dist=.04, rays=10)

@model
def sweeper():
    """Isidore's repair beam: a workshop tool with a dish emitter."""
    m = Model('sweeper'); y = .09
    m.mat('#9a5a30', .55, .2).box(0, y, .06, .07, .08, .22, .015, 3)
    m.mat(CREAM).box(0, y + .005, .04, .074, .04, .12, .006, 2)
    for i in range(5): m.mat(BLACK).box(0, y + .005, .0 + i * .02, .076, .026, .008)
    m.mat(GUN).cyl(0, y, .22, .022, .12, 16, 'z'); fins(m, y, .19, .26, 6, .03, .006, COPPER)
    m.mat(STEEL).lathe([(.02, 0), (.05, .03), (.07, .06), (.066, .062), (.046, .034), (.016, .006)], 24, (0, y, .27), 'z', cap=False)
    m.mat(lit('#60ffb0', 4)).ball(0, y, .31, .016, 12); m.mat(STEEL).rod((0, y, .27), (0, y, .31), .005)
    m.mat(lit('#60ffb0', 2)).torus(0, y, .331, .068, .004, 24, 5, 'z')
    m.mat(CREAM).cyl(.0, y + .05, .02, .025, .02, 18); m.mat(WHITE).cyl(0, y + .061, .02, .021, .003, 18); m.mat(lit('#ff4020', 2)).box(.005, y + .064, .025, .003, .002, .018)
    m.mat('#3a6a8a', .5, .3).cyl(0, .02, .14, .025, .1, 16, bev=.006); m.mat(lit('#60ffb0', 2.5)).cyl(0, .02, .14, .026, .02, 16)
    m.mark('fore', 0, .01, .14)
    m.mat(RUBBER).tube([(0, y, -.05), (0, y - .02, -.12), (.02, y - .12, -.16), (.03, y - .22, -.2)], .008, 6)
    m.mat('#d8d0b0', .9).cyl(0, y, .2, .034, .02, 14, 'z')
    grip(m, RUBBER, .25); guard(m, .05, .032)
    m.mark('muzzle', 0, y, .34); m.mark('sight', 0, .16, 0)
    return m.finish(dist=.05, rays=10)

@model
def sidearm():
    """Low-detail laser tube carried by others."""
    m = Model('sidearm')
    m.mat(GUN).box(0, .07, .05, .036, .05, .2, .005).cyl(0, .075, .2, .018, .14, 8, 'z')
    m.mat(lit('#ff4020', 4)).cyl(0, .075, .275, .013, .01, 8, 'z').box(0, .075, .05, .04, .01, .1)
    m.push(0, 0, 0, rx=.28).mat(DARK).box(0, 0, 0, .03, .11, .045).pop()
    m.mark('muzzle', 0, .075, .29)
    return m.finish(ao=0)

@model
def longarm():
    m = Model('longarm')
    m.mat('#3a3c40', .5, .6).box(0, .08, .1, .05, .08, .46, .008).cyl(0, .085, .42, .018, .2, 8, 'z').box(0, .07, -.22, .04, .1, .2)
    m.mat(DARK).box(0, 0, .14, .035, .12, .06)
    m.mat(lit('#ff4020', 4)).cyl(0, .085, .525, .014, .01, 8, 'z').box(0, .08, .12, .054, .012, .2)
    m.push(0, 0, 0, rx=.28).mat(DARK).box(0, 0, 0, .03, .11, .045).pop()
    m.mark('muzzle', 0, .085, .54)
    return m.finish(ao=0)

@model
def stasis():
    m = Model('stasis')
    m.mat(CHROME).lathe([(0, 0), (.03, .002), (.04, .012), (.04, .02), (.03, .03), (0, .032)], 24)
    m.mat(lit('#80d0ff', 4)).torus(0, .016, 0, .041, .004, 24, 5); m.mat(BRASS).cyl(0, .04, 0, .006, .02, 8).cyl(0, .052, 0, .01, .006, 10)
    return m.finish(ao=.3)

# ------------------------------------------------------------------ machines
@model
def drone():
    m = Model('drone')
    m.mat('#b8b4a8', .45, .3).loft([(-.3, .08, .06), (-.22, .17, .12), (0, .2, .14), (.18, .16, .12), (.28, .08, .07)], 20, power=2.6)
    m.mat(DARK).loft([(-.26, .1, .04, -.08), (0, .19, .07, -.09), (.2, .13, .05, -.07)], 16, power=3)
    m.mat(GUN).cyl(0, 0, .27, .085, .06, 20, 'z', bev=.01); m.mat(GLASS).ball(0, 0, .29, .065, 16, (1, 1, .6)); m.mat(lit('#ff2a10', 6)).ball(0, 0, .325, .028, 12)
    m.mat('#c86a20', .5).loft([(-.05, .203, .143), (.02, .203, .143)], 20, power=2.6)
    for s in (-1, 1):
        m.mat(GUN).rod((s * .15, .02, 0), (s * .36, .04, 0), .025, 8)
        m.mat('#8a867c', .45, .4).lathe([(.13, -.05), (.16, -.05), (.17, 0), (.16, .05), (.13, .05), (.13, -.05)], 24, (s * .46, .04, 0), cap=False)
        m.mat(DARK).cyl(s * .46, .04, 0, .035, .08, 10)
        for i in range(3): a = i / 3 * tau; m.push(s * .46, .05, 0, a).mat(BLACK).box(.07, 0, 0, .11, .006, .035).pop()
        m.mat(lit('#ffa040', 3)).cyl(s * .46, -.012, 0, .12, .005, 16)
        m.mat(GUN).cyl(s * .1, -.14, .12, .018, .2, 8, 'z'); m.mat(lit('#ff4020', 4)).cyl(s * .1, -.14, .222, .012, .01, 8, 'z')
    m.mat(GUN).rod((0, .12, -.15), (0, .3, -.25), .006); m.mat(RED).ball(0, .3, -.25, .012, 6)
    m.mark('muzzle', 0, -.14, .25)
    return m.finish(dist=.15)

@model
def stray():
    """A malfunctioning electric pet: half fur, half chassis."""
    m = Model('stray')
    m.mat(GUN).box(0, .3, 0, .16, .12, .5, .02, 2)
    for i in range(6): m.mat(STEEL).torus(0, .3, -.18 + i * .07, .11, .012, 14, 5, 'z', -pi * .1, pi * 1.1)
    m.mat(lit('#ffb030', 4)).cyl(0, .3, 0, .05, .3, 10, 'z')
    s = Sculpt(.012, 900, .04); s.ell((0, .34, -.14), (.14, .13, .16)); s.disp = lambda P: (noise(P, 30) - .5) * .02
    m.sculpt(s, lambda P, N: col('#8a6a48') * (.7 + .5 * fbm(P, 40, 2))[:, None], .9, 1)
    m.mat('#b0aca0', .4, .5).loft([(.22, .06, .06, .36), (.3, .09, .08, .4), (.4, .07, .06, .39), (.48, .04, .035, .36)], 14, power=2.5)
    for sx in (-1, 1):
        m.mat(lit('#ffb030', 6)).ball(sx * .055, .42, .4, .018, 8); m.mat(GUN).prism([(.27, .46), (.33, .46), (.28, .55)], .02, 'x', (sx * .05, 0, 0))
        for z in (.18, -.18):
            m.mat(STEEL).ball(sx * .1, .28, z, .035, 8).tube([(sx * .1, .28, z), (sx * .13, .16, z - .05), (sx * .13, .03, z)], .018, 6)
            m.mat(GUN).ball(sx * .13, .16, z - .05, .026, 8).box(sx * .13, .02, z + .02, .05, .04, .08, .01)
    m.mat(RUBBER).tube([(0, .32, -.25), (0, .4, -.38), (.05, .52, -.42)], .012, 6)
    return m.finish(dist=.12)

def kip(name, seed):
    m = Model(name, seed); r = m.rng
    s = Sculpt(.02, 600, .06); s.ell((0, .2, 0), (.26, .22, .25)).ell((.05, .36, 0), (.15, .14, .15)); s.disp = lambda P: (fbm(P, 9, 2) - .5) * .12; s.cut(.02)
    m.sculpt(s, lambda P, N: mix('#4a443c', '#6e665a', fbm(P, 12, 2)), 1, 0)
    cols = ['#b8b0a0', '#a09888', '#8a7a60', '#c8c0b0', '#7a6a58', '#9a8a70', '#6a7078']
    for i in range(80):
        a = r.uniform(0, tau); e = r.uniform(0, 1.5); d = r.uniform(.2, .3)
        x, y, z = cos(a) * cos(e) * d, .2 + sin(e) * d * .9, sin(a) * cos(e) * d
        m.push(x, y, z, r.uniform(0, 6), r.uniform(-1, 1), r.uniform(-1, 1)).mat(r.choice(cols), .95).box(0, 0, 0, r.uniform(.08, .2), .006, r.uniform(.06, .16)).pop()
    for i in range(5):
        a = r.uniform(0, tau); m.push(cos(a) * .27, r.uniform(.1, .35), sin(a) * .27, a, r.uniform(0, 3)).mat(r.choice(['#8a8e90', '#8a3a2a', '#5a6a4a']), .4, .7).cyl(0, 0, 0, .033, .11, 10).pop()
    for i in range(4):
        a = r.uniform(0, tau); m.push(cos(a) * .2, .42, sin(a) * .2, a, .6).mat('#c8b890', .9).box(0, 0, 0, .008, .008, .06).pop()
    for sx in (-1, 1): m.mat(BLACK).ball(sx * .08, .3, .25, .045, 8); m.mat(lit('#e8d8a0', 3)).ball(sx * .08, .3, .285, .02, 8)
    return m.finish(dist=.15, rays=8)
@model
def kipple(): return kip('kipple', 3)
@model
def kipple2(): return kip('kipple2', 11)

@model
def stone():
    m = Model('stone'); s = Sculpt(.012, 160, .03); s.ell((0, 0, 0), (.09, .07, .08)); s.disp = lambda P: (fbm(P, 14, 2) - .5) * .05
    m.sculpt(s, lambda P, N: col('#6a6058') * (.7 + .6 * fbm(P, 20, 2))[:, None], .9, 0)
    return m.finish(ao=0)

# Armour for the Synthetic Freedom Fighter, one piece per bone, in bind space around that joint.
ARM, ARM2 = Mat('#6a6a5e', .55, .5), Mat('#3a3c38', .5, .6)
@model
def ff_chest():
    m = Model('ff_chest')
    m.mat(ARM).loft([(-.13, .17, .17, .02), (-.08, .22, .2, .02), (.1, .22, .2, .02), (.16, .17, .15, .03)], 16, power=3.5)
    m.mat(ARM2).box(0, .06, .165, .24, .14, .03, .01).box(0, -.12, .14, .2, .1, .05, .01)
    m.mat(lit('#ff5a20', 5)).cyl(0, .06, .185, .035, .02, 14, 'z')
    for i in range(4): m.mat(BLACK).box(-.06 + i * .04, -.12, .168, .02, .07, .01)
    m.mat(ARM2).box(0, .05, -.2, .3, .34, .14, .02, 2)
    for s in (-1, 1): m.mat(GUN).cyl(s * .1, .28, -.22, .03, .16, 10); m.mat(lit('#ff7a30', 3)).cyl(s * .1, .365, -.22, .022, .01, 8)
    m.mat('#a8862a', .6).box(.12, .15, .162, .06, .03, .01)
    return m.finish(dist=.12)
@model
def ff_head():
    m = Model('ff_head')
    m.mat(ARM).loft([(-.12, .08, .1, .1), (-.06, .115, .135, .1), (.08, .115, .135, .1), (.15, .09, .1, .09)], 16, power=3)
    m.mat(BLACK).box(0, .11, .15, .17, .05, .03, .008); m.mat(lit('#ff3a10', 7)).box(0, .11, .166, .14, .018, .01)
    m.mat(ARM2).box(0, .02, .13, .12, .07, .07, .012)
    for i in range(4): m.mat(BLACK).box(-.03 + i * .02, .02, .167, .01, .05, .006)
    for s in (-1, 1): m.mat(ARM2).cyl(s * .12, .1, 0, .04, .03, 12, 'x')
    m.mat(GUN).rod((.12, .13, -.03), (.14, .32, -.06), .006)
    return m.finish(dist=.08)
@model
def ff_pad():
    m = Model('ff_pad'); m.mat(ARM).ball(0, .02, 0, .12, 14, (1.1, .8, 1)); m.mat(ARM2).box(0, -.04, 0, .2, .04, .22, .01)
    return m.finish(ao=.4)
@model
def ff_arm():
    """Along -x from the elbow (right forearm in bind pose)."""
    m = Model('ff_arm'); m.mat(ARM).cyl(-.13, 0, 0, .065, .22, 12, 'x', .055, .01); m.mat(ARM2).box(-.13, .06, 0, .16, .03, .08, .008)
    return m.finish(ao=.4)
@model
def ff_gun():
    m = Model('ff_gun'); m.mat(ARM2).cyl(-.16, 0, 0, .08, .3, 14, 'x', bev=.01)
    for i in range(3): a = i / 3 * tau; m.mat(GUN).cyl(-.4, cos(a) * .035, sin(a) * .035, .02, .22, 8, 'x'); m.mat(lit('#ff5a20', 5)).cyl(-.512, cos(a) * .035, sin(a) * .035, .014, .01, 6, 'x')
    m.mat(lit('#ff5a20', 3)).cyl(-.12, 0, 0, .083, .03, 14, 'x')
    return m.finish(ao=.4)
@model
def ff_leg():
    m = Model('ff_leg'); m.mat(ARM).cyl(0, -.2, .01, .085, .34, 12, 'y', .1, .01); m.mat(ARM2).box(0, -.02, .09, .13, .13, .06, .015).box(0, -.22, .09, .1, .24, .04, .01)
    return m.finish(ao=.4)
@model
def ff_thigh():
    m = Model('ff_thigh'); m.mat(ARM2).cyl(0, -.2, 0, .1, .32, 12, 'y', .115, .01); m.mat(ARM).box(0, -.2, .1, .14, .26, .05, .015)
    return m.finish(ao=.4)
@model
def ff_hips():
    m = Model('ff_hips'); m.mat(ARM2).box(0, 0, 0, .38, .16, .26, .03, 2); m.mat(ARM).box(0, -.04, .14, .16, .16, .04, .01)
    return m.finish(ao=.4)

# ------------------------------------------------------------------ vehicles
def hovercar(name, body, trim, police=False, wreck=False):
    m = Model(name, 5)
    B = Mat(body, .32 if not wreck else .8, .5 if not wreck else .2)
    if wreck: m.painted(wear(body, '#5a3a26', 1.5, .9, .8))
    else: m.mat(B)
    m.loft([(-2.3, .7, .18, .62), (-2.15, .92, .28, .64), (-1.2, 1.0, .34, .66), (.6, 1.0, .33, .64), (1.7, .94, .26, .58), (2.25, .8, .16, .52), (2.4, .6, .08, .5)], 28, power=4)
    m.mat(DARK).loft([(-2.1, .75, .12, .38), (0, .88, .14, .36), (2.0, .75, .1, .38)], 16, power=4)
    m.mat(GLASS if not wreck else Mat('#1a1a1a', .5)).loft([(-1.5, .8, .05, .95), (-.9, .7, .29, 1.12), (.3, .7, .3, 1.12), (1.05, .82, .05, .93)], 20, power=3.5)
    m.mat(B).loft([(-.95, .62, .04, 1.4), (-.8, .66, .05, 1.43), (.2, .66, .05, 1.44), (.35, .62, .04, 1.4)], 16, power=4)
    for s in (-1, 1):
        m.mat(B).rod((s * .8, .95, 1.02), (s * .6, 1.41, .32), .04).rod((s * .8, .97, -1.47), (s * .6, 1.41, -.92), .06).rod((s * .84, .97, -.3), (s * .64, 1.42, -.3), .04)
        m.mat(trim).box(s * 1.0, .72, -.1, .03, .05, 3.6)
        m.mat(BLACK).box(s * 1.003, .66, .75, .01, .5, .015).box(s * 1.003, .66, -.35, .01, .5, .015)
        m.mat(CHROME).box(s * 1.01, .85, -.15, .02, .03, .16)
        for z in (1.35, -1.4):
            m.mat(GUN).cyl(s * .78, .36, z, .36, .22, 20, bev=.04)
            m.mat(DARK).torus(s * .78, .27, z, .34, .05, 20, 6)
            if not wreck: m.mat(lit('#ffb060', 2.5)).cyl(s * .78, .245, z, .27, .01, 16)
        if not wreck:
            m.mat(lit('#fff0d0', 4)).box(s * .55, .58, 2.3, .36, .09, .12, .02)
            m.mat(lit('#ff2010', 3)).box(s * .5, .72, -2.3, .4, .08, .06)
        m.mat(GUN).cyl(s * .45, .55, -2.28, .13, .12, 14, 'z'); m.mat(BLACK if wreck else lit('#ff9040', 2)).cyl(s * .45, .55, -2.345, .09, .01, 12, 'z')
        m.mat(B).prism([(-2.2, .8), (-1.4, .95), (-2.15, 1.05)], .05, 'x', (s * .78, 0, 0), bev=.01)
    m.mat(CHROME if not wreck else GUN).box(0, .45, 2.33, 1.5, .07, .14, .03).box(0, .5, -2.32, 1.6, .08, .12, .03)
    m.mat(BLACK).box(0, .58, 2.36, .6, .1, .06)
    if police:
        m.mat('#d8d8d4', .35, .2).loft([(-.35, 1.008, .335, .655), (.75, 1.008, .33, .64)], 28, power=4, cap=False)
        m.mat(DARK).box(0, 1.5, -.3, 1.0, .05, .25)
        m.mat(lit('#ff2010', 6)).box(-.27, 1.57, -.3, .42, .1, .2, .03, 2); m.mat(lit('#2060ff', 6)).box(.27, 1.57, -.3, .42, .1, .2, .03, 2)
    else: m.mat(GUN).rod((.6, .95, -1.7), (.65, 1.7, -1.9), .008)
    m.mark('door', 1.5, 0, .2)
    return m.finish(dist=.6, rays=8)
@model
def hover(): return hovercar('hover', '#5e6a5a', CHROME)
@model
def patrol(): return hovercar('patrol', '#1c2230', CHROME, True)
@model
def wreck(): return hovercar('wreck', '#6a5e52', GUN, wreck=True)
@model
def hover2(): return hovercar('hover2', '#7a3a2c', CHROME)

@model
def truck():
    """Van Ness Pet Hospital van."""
    m = Model('truck'); W = Mat('#d6d4cc', .4, .2); G = Mat('#2e6a5a', .45, .2)
    m.mat(W).box(0, 1.45, -.7, 2.2, 1.9, 3.8, .1, 3)
    m.mat(W).loft([(1.1, 1.08, .8, 1.3), (1.8, 1.06, .78, 1.28), (2.4, 1.0, .45, .98), (2.8, .9, .3, .85)], 24, power=5)
    m.mat(GLASS).prism([(1.75, 2.0), (1.85, 2.05), (2.42, 1.42), (2.3, 1.4)], 1.9, 'x')
    m.mat(G).box(0, 1.0, -.7, 2.22, .3, 3.7)
    for s in (-1, 1):
        m.mat(GLASS).box(s * 1.075, 1.7, 1.5, .03, .5, .6)
        m.mat(G).cyl(s * 1.105, 1.6, -.7, .2, .02, 16, 'x')
        for i in range(4): m.cyl(s * 1.105, 1.85 + (.1 if i in (1, 2) else 0), -1.0 + i * .2, .08, .02, 10, 'x')
        for z in (1.8, -1.7): m.mat(GUN).cyl(s * .8, .42, z, .42, .26, 20, bev=.05); m.mat(lit('#ffb060', 2.5)).cyl(s * .8, .285, z, .32, .01, 16)
        m.mat(lit('#fff0d0', 4)).box(s * .6, .9, 2.8, .35, .14, .06); m.mat(lit('#ff2010', 3)).box(s * .9, .9, -2.61, .15, .3, .04)
        for i in range(5): m.mat(DARK).box(s * 1.11, 1.9 + i * .07, -2.0, .02, .03, .6)
    m.mat(DARK).box(0, .5, 0, 1.9, .2, 5); m.mat(CHROME).box(0, .62, 2.82, 2.0, .14, .14, .03).box(0, .62, -2.66, 2.1, .14, .14, .03)
    m.mat(BLACK).box(0, 1.45, -2.605, .02, 1.7, .02)
    m.mat(lit('#ffa020', 5)).cyl(0, 2.47, 1.0, .12, .14, 12)
    return m.finish(dist=.6, rays=8)

@model
def cabin():
    """Hovercar interior seen from the driver's seat. Eye at the origin, looking +z."""
    m = Model('cabin'); D = Mat('#2c2a28', .75); L = Mat('#5a4230', .65); W = Mat('#4a2c1c', .4)
    # a low, shallow dash with a padded brow
    m.mat(D).prism([(.72, -.44), (.8, -.4), (1.15, -.42), (1.3, -.5), (1.15, -.95), (.85, -.95), (.76, -.62)], 2.0, 'x', (0.4, 0, 0), bev=.03, seg=2)
    m.mat(L).tube([(-.58, -.415, .78), (0, -.405, .77), (.8, -.405, .77), (1.38, -.415, .78)], .028, 10)
    m.mat(W).box(.4, -.56, .745, 1.9, .16, .02, .005); m.mat(CHROME).box(.4, -.475, .735, 1.9, .008, .012)
    for i in range(14): m.mat(BLACK).box(-.4 + i * .12, -.412, 1.05, .08, .01, .05)
    # instrument binnacle
    m.mat(D).loft([(.7, .25, .075, -.385), (.74, .26, .085, -.38), (.95, .22, .05, -.41)], 20, power=4)
    m.mat(BLACK).box(0, -.39, .7, .44, .12, .01)
    for i, x in enumerate((-.14, 0, .14)):
        r = .05 if i == 1 else .042
        m.mat(CHROME).cyl(x, -.39, .694, r + .006, .012, 24, 'z'); m.mat(lit('#c88a48' if i != 1 else '#70b0a0', .7)).cyl(x, -.39, .688, r, .004, 24, 'z')
        m.mat(BLACK)
        for t in range(9):
            a = -2.2 + t * .55; m.push(x + sin(a) * r * .82, -.39 + cos(a) * r * .82, .685, rz=-a).box(0, 0, 0, .003, .009, .002).pop()
        m.push(x, -.39, .684, rz=(.7, -.5, 1.2)[i]).mat(lit('#ff4020', 2)).box(0, r * .35, 0, .004, r * .8, .002).pop()
        m.mat(BLACK).cyl(x, -.39, .683, .007, .004, 10, 'z')
    m.mat(BLACK).box(.42, -.55, .733, .26, .15, .01); m.mat(lit('#60c0a0', .8)).box(.42, -.55, .727, .22, .12, .005); m.mark('screen', .42, -.55, .723)
    for i in range(6): m.mat(lit(['#ff4020', '#ffa030', '#50ff90'][i % 3], 1.5)).box(.32 + i * .04, -.66, .75, .022, .014, .01)
    for x in (-.4, .85, 1.15):
        m.mat(BLACK).box(x, -.55, .733, .16, .07, .01)
        for k in range(4): m.mat(CHROME).box(x, -.575 + k * .017, .727, .15, .004, .006)
    m.mat(D).box(.4, -.78, .3, .22, .3, .9, .03); m.mat(CHROME).rod((.4, -.63, .35), (.4, -.5, .38), .01); m.mat(BLACK).ball(.4, -.49, .38, .025, 10)
    # yoke
    m.mat(D).rod((0, -.62, .78), (0, -.52, .5), .03, 10)
    m.mat(L).tube([(-.17, -.44, .48), (-.18, -.52, .5), (-.1, -.57, .51), (.1, -.57, .51), (.18, -.52, .5), (.17, -.44, .48)], .018, 8)
    m.mat(D).box(0, -.54, .51, .12, .07, .05, .015)
    # frame
    for x, s in ((-.58, -1), (1.4, 1)):
        m.mat(D).tube([(x, -.45, 1.2), (x - s * .04, -.05, .92), (x - s * .1, .3, .6)], .03, 10)
        m.mat(D).box(x + s * .03, -.68, .1, .08, .56, 2.6, .02); m.mat(L).box(x - s * .02, -.58, .15, .08, .06, .6, .02); m.mat(CHROME).box(x, -.4, .1, .03, .015, 2.4)
        m.mat(D).box(x - s * .02, -.1, -.7, .08, .9, .12)
    m.mat('#3a3836', .9).box(.41, .36, -.3, 1.95, .06, 1.9, .02); m.mat(D).box(.41, .32, .62, 1.85, .05, .1, .02)
    m.mat(D).box(.41, .26, .6, .2, .06, .025, .01).rod((.41, .28, .6), (.41, .32, .62), .01)
    m.mat('#4e5a4e', .45, .4).loft([(1.2, .98, .1, -.56, .41), (2.0, .92, .09, -.66, .41), (2.5, .7, .05, -.78, .41)], 24, power=3)
    # seats
    for x, z in ((0, -.05), (.85, .12)):
        m.mat(L).box(x, -.86, z, .5, .14, .5, .05, 2).push(x, -.5, z - .3, rx=-.12).box(0, 0, 0, .5, .72, .14, .05, 2).box(0, .48, 0, .28, .2, .12, .05, 2).pop()
    m.mark('seat', .85, -1.3, .1)
    m.mat(D).box(.41, -1.05, .1, 2.1, .05, 2.8)
    return m.finish(dist=.3, rays=8)

# ------------------------------------------------------------------ story props
@model
def organ():
    """Penfield mood organ."""
    m = Model('organ')
    m.mat(WALNUT).box(0, .4, 0, .9, .8, .45, .015, 2).box(0, .02, 0, .84, .04, .4)
    m.mat('#8a7a5a', .95).box(0, .38, .226, .74, .5, .01)
    for i in range(12): m.mat(WALNUT).box(-.33 + i * .06, .38, .232, .02, .5, .012)
    m.mat(WALNUT).prism([(-.22, .8), (.22, .8), (.22, .86), (-.05, 1.0), (-.22, 1.0)], .9, 'x', bev=.01)
    m.push(0, .93, .085, rx=.48)
    m.mat(CREAM).box(0, 0, 0, .82, .01, .26)
    for r in range(3):
        for c in range(10): m.mat(WHITE if (r + c) % 7 else Mat('#b03a2a', .4)).box(-.36 + c * .045, .012, -.07 + r * .06, .036, .02, .045, .004)
    for i in range(3): m.mat(CHROME).cyl(.16 + i * .1, .02, .05, .03, .03, 16, bev=.005); m.mat(BLACK).box(.16 + i * .1, .036, .06, .006, .004, .03)
    m.mat(BLACK).box(.26, .008, -.06, .26, .01, .08)
    for i in range(3): m.mat(lit('#ffa030', 3)).box(.18 + i * .08, .015, -.06, .05, .006, .05)
    m.pop(); m.mark('top', 0, .95, .08)
    return m.finish(dist=.2)

@model
def ebox():
    """Empathy box with twin handles."""
    m = Model('ebox')
    m.mat('#1c1a1a', .55).box(0, .2, 0, .5, .4, .36, .02, 2)
    m.mat(BRASS).box(0, .22, .181, .4, .28, .01, .004)
    m.mat(lit('#c89a60', .9)).box(0, .22, .187, .36, .24, .006); m.mark('screen', 0, .22, .192)
    for s in (-1, 1):
        m.mat(BRASS).rod((s * .25, .2, .05), (s * .36, .2, .05), .015, 8).rod((s * .36, .2, .05), (s * .38, .2, .2), .015, 8)
        m.mat('#3a2a20', .5).cyl(s * .38, .24, .22, .022, .16, 12, bev=.006); m.mat(BRASS).ball(s * .38, .325, .22, .024, 10)
    m.mat(BRASS).cyl(.18, .05, .185, .015, .02, 10, 'z'); m.mat(lit('#ffb060', 3)).cyl(-.18, .05, .185, .008, .01, 8, 'z')
    return m.finish(dist=.1)

@model
def vk():
    """Voigt-Kampff apparatus in its open case. Faces +z (the subject)."""
    m = Model('vk')
    m.mat('#2a2624', .5).box(0, .05, 0, .46, .1, .34, .012, 2)
    m.mat('#8a8c88', .4, .6).box(0, .102, 0, .42, .01, .3)
    m.push(0, .1, -.17, rx=-1.25); m.mat('#2a2624', .5).box(0, .16, 0, .46, .32, .05, .012, 2); m.mat('#5a1e1e', .95).box(0, .16, .026, .42, .28, .005); m.pop()
    for s in (-1, 1):
        m.push(s * .1, .11, -.04, rx=-.5)
        m.mat(CHROME).cyl(0, .01, 0, .07, .02, 24); m.mat(lit('#f0e6c8', .8)).cyl(0, .021, 0, .062, .004, 24)
        for i in range(9): a = -1.2 + i * .3; m.push(sin(a) * .05, .024, -cos(a) * .05 + .02, -a).mat(BLACK).box(0, 0, 0, .003, .002, .01).pop()
        m.push(0, .025, .03, s * .4).mat(Mat('#c02010', .4)).box(0, 0, -.03, .004, .003, .07).pop(); m.pop()
    for i in range(5): m.mat(BLACK if i % 2 else Mat('#b02a20', .4)).cyl(-.16 + i * .05, .115, .1, .012, .02, 10)
    m.mat(lit('#ff3020', 3)).cyl(.14, .112, .1, .01, .01, 8); m.mat(GREEN).cyl(.17, .112, .1, .01, .01, 8)
    m.mat(CHROME).tube([(.18, .1, 0), (.24, .25, .02), (.2, .38, .12), (.12, .4, .2)], .007, 6)
    m.push(.12, .4, .2, ry=-.3); m.mat(GUN).cyl(0, 0, 0, .022, .08, 14, 'z', bev=.004); m.mat(lit('#fff0d0', 6)).cyl(0, 0, .041, .016, .004, 12, 'z'); m.pop()
    m.mat(RUBBER).tube([(-.15, .11, .05), (-.25, .12, .15), (-.3, .01, .25), (-.22, .005, .4), (-.1, .005, .45)], .004, 5)
    m.mat(WHITE).cyl(-.1, .008, .46, .02, .01, 14)
    return m.finish(dist=.08)

@model
def vidphone():
    m = Model('vidphone')
    m.mat(CREAM).prism([(-.15, 0), (.16, 0), (.16, .06), (.06, .12), (-.15, .12)], .36, 'x', bev=.012, seg=2).box(0, .22, -.05, .35, .24, .19, .015, 2)
    m.mat(DARK).box(0, .23, .05, .28, .19, .03, .01); m.mat(lit('#6a9a90', .7)).box(0, .23, .061, .24, .15, .005); m.mark('screen', 0, .23, .066)
    m.push(0, .09, .11, rx=.54)
    for i in range(12): m.mat(DARK).box(-.04 + (i % 3) * .04, .005, -.03 + (i // 3) * .022, .03, .012, .016)
    m.pop()
    m.mat('#b8ae96', .4).box(.21, .12, 0, .06, .05, .24, .02, 2).box(.21, .1, .1, .07, .07, .07, .02, 2).box(.21, .1, -.1, .07, .07, .07, .02, 2)
    m.mat(GLASS).cyl(0, .355, .0, .015, .03, 10, 'z')
    return m.finish(dist=.08)

@model
def consoletv():
    m = Model('consoletv')
    m.mat(WALNUT).box(0, .55, 0, 1.2, .7, .5, .02, 2)
    for x in (-.5, .5):
        for z in (-.18, .18): m.mat(WALNUT).cyl(x, .1, z, .02, .2, 8, r2=.03)
    m.mat(DARK).box(-.14, .56, .25, .78, .58, .02, .02); m.mat(lit('#8aa0b0', .6)).box(-.14, .56, .262, .68, .5, .01); m.mark('screen', -.14, .56, .27)
    m.mat('#8a7a5a', .95).box(.43, .45, .252, .24, .36, .01)
    for i in range(2): m.mat(CHROME).cyl(.38 + i * .1, .76, .26, .03, .03, 14, 'z')
    m.mat(CHROME).rod((0, .9, -.1), (-.3, 1.4, -.1), .005).rod((0, .9, -.1), (.25, 1.45, -.15), .005); m.mat(BLACK).ball(0, .9, -.1, .06, 10, (1, .6, 1))
    return m.finish(dist=.2)

@model
def fridge():
    m = Model('fridge'); C = Mat('#b8b49a', .4, .1)
    m.mat(C).box(0, .9, 0, .75, 1.7, .7, .08, 3); m.mat(DARK).box(0, .04, 0, .68, .08, .62)
    m.mat(BLACK).box(0, 1.25, .351, .7, .01, .005)
    m.mat(CHROME).box(-.28, 1.05, .37, .03, .25, .04, .01).box(-.28, 1.42, .37, .03, .15, .04, .01).box(.15, 1.6, .352, .16, .03, .01)
    return m.finish(dist=.2)

@model
def range_():
    """Enamelled kitchen range."""
    m = Model('range'); C = Mat('#b8b49a', .4, .1)
    m.mat(C).box(0, .47, 0, .62, .86, .62, .02, 2); m.mat(DARK).box(0, .03, 0, .56, .06, .56)
    m.mat(C).box(0, 1.0, -.27, .62, .22, .08, .02, 2); m.mat(CHROME).box(0, .9, .312, .62, .02, .01)
    for x in (-.15, .15):
        for z in (-.1, .15):
            m.mat(CHROME).cyl(x, .903, z, .1, .008, 20); m.mat(BLACK).torus(x, .912, z, .07, .008, 18, 5).torus(x, .912, z, .04, .008, 14, 5)
    for i in range(4): m.mat(BLACK).cyl(-.2 + i * .09, 1.01, -.225, .022, .03, 12, 'z')
    m.mat(lit('#ff9040', 1.2)).box(.18, 1.01, -.228, .1, .04, .005)
    m.mat(BLACK).box(0, .45, .311, .54, .5, .005); m.mat(C).box(0, .45, .318, .52, .48, .015, .006); m.mat(GLASS).box(0, .44, .327, .34, .22, .005)
    m.mat(CHROME).rod((-.22, .65, .36), (.22, .65, .36), .012, 8)
    for x in (-.2, .2): m.rod((x, .65, .32), (x, .65, .36), .01)
    m.mat(BLACK).box(0, .8, .311, .54, .004, .005).box(0, .17, .311, .54, .004, .005)
    return m.finish(dist=.2)

@model
def bed():
    m = Model('bed')
    m.mat(WALNUT).box(0, .18, 0, 1.1, .2, 2.1, .02).box(0, .5, -1.06, 1.16, 1.0, .06, .02)
    for x in (-.5, .5): m.cyl(x, .05, .98, .03, .1, 8)
    m.mat('#cfc8b8', .95).box(0, .38, 0, 1.02, .22, 2.0, .06, 3)
    m.mat('#6a5a48', .95).box(0, .42, .3, 1.08, .24, 1.45, .06, 3); m.mat('#d8d2c4', .95).box(0, .5, -.45, 1.06, .1, .2, .04, 2)
    m.mat('#e0dacc', .95).box(0, .55, -.75, .66, .13, .4, .06, 3)
    return m.finish(dist=.25)

@model
def mattress():
    m = Model('mattress')
    m.painted(wear('#a89c84', '#6a5a40', 3, .8, 1)).box(0, .1, 0, 1.0, .2, 1.95, .06, 3)
    m.mat('#5a5048', .95).push(.1, .23, .3, .2).box(0, 0, 0, .9, .08, 1.0, .04, 2).pop()
    return m.finish(dist=.2)

@model
def carrier():
    m = Model('carrier')
    m.mat('#7a8a94', .5).box(0, .08, 0, .36, .16, .52, .02, 2); m.mat('#c8c4b8', .5).box(0, .24, 0, .36, .17, .52, .03, 2)
    m.mat(BLACK).box(0, .16, .262, .26, .22, .005)
    for i in range(7): m.mat(STEEL).rod((-.12 + i * .04, .05, .268), (-.12 + i * .04, .27, .268), .004, 4)
    for s in (-1, 1):
        for i in range(5): m.mat(BLACK).box(s * .181, .24, -.15 + i * .07, .005, .06, .03)
    m.mat(DARK).box(0, .345, 0, .04, .03, .18, .01)
    return m.finish(dist=.1)

@model
def pen():
    """Animal crate with bars."""
    m = Model('pen')
    m.mat('#8a7a60', .8).box(0, .05, 0, 1.4, .1, 1.0).box(0, 1.25, 0, 1.4, .06, 1.0)
    for x in (-.68, .68):
        for z in (-.48, .48): m.box(x, .65, z, .06, 1.2, .06)
    m.mat(GUN)
    for i in range(13):
        for z in (-.48, .48): m.rod((-.6 + i * .1, .1, z), (-.6 + i * .1, 1.22, z), .008, 4)
    for i in range(9):
        for x in (-.68, .68): m.rod((x, .1, -.4 + i * .1), (x, 1.22, -.4 + i * .1), .008, 4)
    m.mat('#b09a58', 1).box(0, .11, 0, 1.3, .03, .9)
    return m.finish(ao=.3)

@model
def perch():
    m = Model('perch')
    m.mat('#4a3a2a', .9).tube([(-.5, .9, 0), (-.1, 1.0, .03), (.3, 1.02, 0), (.55, 1.1, -.05)], .035, 8, .02).rod((0, 0, 0), (0, 1.0, .02), .04, 8)
    m.mat(GUN).cyl(0, .03, 0, .3, .06, 16); m.mark('top', .05, 1.03, .02)
    return m.finish(ao=.4)

@model
def trough():
    m = Model('trough'); m.mat(STEEL).box(0, .2, 0, 1.2, .04, .45).box(0, .32, .22, 1.2, .26, .03).box(0, .32, -.22, 1.2, .26, .03).box(.6, .32, 0, .03, .26, .45).box(-.6, .32, 0, .03, .26, .45)
    for x in (-.5, .5): m.mat(GUN).box(x, .1, 0, .05, .2, .5)
    m.mat('#a8924e', 1).box(0, .36, 0, 1.15, .1, .4, .04, 2)
    return m.finish(dist=.2)
@model
def bale():
    m = Model('bale'); s = Sculpt(.03, 500, .02); s.box((0, .22, 0), (.5, .22, .28), .06); s.disp = lambda P: (noise(P * v3((8, 30, 30)), 1) - .5) * .03
    m.sculpt(s, lambda P, N: col('#a08a50') * (.6 + .7 * noise(P * v3((10, 60, 60)), 1))[:, None], 1, 1)
    for x in (-.25, .25): m.mat('#4a3a2a', .9).box(x, .22, 0, .015, .46, .58)
    return m.finish(ao=.4)

@model
def meal():
    """Peaches, cheese, bean curd and wine."""
    m = Model('meal')
    for x in (-.3, .3):
        m.mat(WHITE).lathe([(0, 0), (.08, 0), (.13, .015), (.12, .018), (0, .008)], 20, (x, 0, 0))
        m.mat('#c8b860', .1, .3).lathe([(.03, 0), (.005, .01), (.005, .08), (.035, .12), (.03, .18)], 12, (x + .12, 0, .14))
    m.mat('#2a4a2a', .15, .2).lathe([(0, 0), (.038, 0), (.038, .2), (.014, .25), (.014, .31), (0, .31)], 16, (0, 0, -.1)); m.mat(CREAM).cyl(0, .1, -.1, .039, .08, 16)
    m.mat('#7a5a3a', .6).lathe([(0, 0), (.08, 0), (.15, .07), (.14, .075), (0, .01)], 18, (0, 0, .12))
    for i in range(5): a = i * 1.3; m.mat('#e08a40', .7).ball(cos(a) * .06 * (i > 0), .07 + (.04 if i == 0 else 0), .12 + sin(a) * .06 * (i > 0), .04, 12)
    m.mat('#e8e4d8', .6).box(-.3, .03, 0, .07, .04, .07, .005); m.mat('#e8d8a0', .6).cyl(.3, .03, 0, .05, .04, 14)
    return m.finish(dist=.05)

@model
def book():
    m = Model('book'); m.mat('#6a2a20', .6).box(0, .025, 0, .24, .05, .3, .004); m.mat('#d8d0b8', .9).box(.004, .025, 0, .236, .04, .29); m.mat(BRASS).box(0, .051, -.05, .14, .002, .02)
    return m.finish(ao=0)
@model
def files():
    m = Model('files', 4)
    for i in range(5): m.push(m.rng.uniform(-.2, .2), .006 + i * .008, m.rng.uniform(-.1, .1), m.rng.uniform(-.6, .6)).mat('#b89a60' if i % 2 else '#d8d4c8', .9).box(0, 0, 0, .23, .006, .31).pop()
    m.mat('#555555', .5).box(.05, .045, 0, .08, .002, .1)
    return m.finish(ao=0)
@model
def bag2():
    m = Model('bag2'); m.mat('#2a2024', .35).box(0, .11, 0, .32, .22, .14, .04, 3, taper=(.85, .6)); m.mat(BRASS).box(0, .17, .06, .04, .03, .01)
    m.mat('#2a2024', .35).torus(0, .21, 0, .09, .008, 14, 5, 'z', 0, pi)
    return m.finish(ao=.4)
@model
def mug():
    m = Model('mug'); m.mat(WHITE).lathe([(0, 0), (.04, 0), (.042, .1), (.037, .1), (.036, .01)], 16, cap=False); m.mat('#1a0e08', .1).cyl(0, .085, 0, .037, .005, 16)
    m.mat(WHITE).torus(.045, .05, 0, .025, .007, 10, 5, 'z', -pi / 2, pi / 2)
    return m.finish(ao=0)
@model
def toadbox():
    m = Model('toadbox'); C = Mat('#9a7a54', .95)
    m.mat(C).box(0, .005, 0, .3, .01, .24).box(0, .08, .12, .3, .16, .01).box(0, .08, -.12, .3, .16, .01).box(.15, .08, 0, .01, .16, .24).box(-.15, .08, 0, .01, .16, .24)
    m.push(0, .16, .12, rx=1.0).box(0, 0, .06, .3, .008, .12).pop(); m.push(0, .16, -.12, rx=-1.0).box(0, 0, -.06, .3, .008, .12).pop()
    m.mat('#c8b890', 1).box(0, .08, .126, .3, .008, .003).box(0, .08, -.126, .3, .008, .003).box(.156, .08, 0, .003, .008, .25).box(-.156, .08, 0, .003, .008, .25)
    m.mat('#6a5a48', 1).box(0, .03, 0, .28, .04, .22, .01)
    return m.finish(ao=.6, dist=.1)
@model
def sensor():
    """Roy's alarm node."""
    m = Model('sensor'); m.mat(GUN).box(0, .08, 0, .2, .16, .12, .01); m.mat(RED).ball(0, .1, .065, .02, 8); m.mat(STEEL).rod((.06, .16, 0), (.08, .5, 0), .005)
    m.mat(COPPER).torus(-.04, .2, 0, .04, .01, 12, 5, 'z')
    m.mat(RUBBER).tube([(-.1, .05, 0), (-.3, .01, .05), (-.6, .01, -.05), (-1, .01, 0)], .008, 5)
    return m.finish(ao=.3)
@model
def flamp():
    m = Model('flamp'); m.mat(BRASS).cyl(0, .02, 0, .16, .04, 16).cyl(0, .7, 0, .015, 1.4, 8)
    m.mat(lit('#e8c890', .9)).lathe([(.24, 1.3), (.15, 1.6), (.145, 1.6), (.235, 1.3), (.24, 1.3)], 20, cap=False)
    return m.finish(ao=.3)

# ------------------------------------------------------------------ interiors
@model
def ochair():
    m = Model('ochair')
    for i in range(5): a = i / 5 * tau; m.mat(DARK).rod((0, .08, 0), (cos(a) * .3, .05, sin(a) * .3), .02); m.ball(cos(a) * .3, .03, sin(a) * .3, .03, 6)
    m.mat(CHROME).cyl(0, .25, 0, .025, .35, 8)
    m.mat('#3a3430', .6).box(0, .45, 0, .5, .09, .48, .03, 2).box(0, .8, -.25, .46, .55, .08, .03, 2)
    for s in (-1, 1): m.mat(DARK).box(s * .27, .64, 0, .05, .03, .3).box(s * .27, .55, -.05, .03, .18, .03)
    return m.finish(ao=.5)
@model
def cabinet():
    m = Model('cabinet'); m.mat('#6e7268', .5, .4).box(0, .66, 0, .46, 1.32, .65, .01)
    for i in range(4):
        y = .18 + i * .32; m.mat('#7a7e74', .5, .4).box(0, y, .33, .42, .29, .02, .005); m.mat(CHROME).box(0, y + .02, .35, .14, .02, .03); m.mat(WHITE).box(0, y + .08, .342, .08, .04, .005)
    return m.finish(ao=.5)
@model
def locker():
    m = Model('locker')
    for i in range(3):
        x = (i - 1) * .4; m.mat('#4e5e66', .5, .5).box(x, .95, 0, .39, 1.9, .5, .008); m.mat('#56666e', .5, .5).box(x, .97, .255, .34, 1.76, .01)
        for j in range(5): m.mat(BLACK).box(x, 1.6 + j * .04, .262, .2, .015, .005)
        m.mat(CHROME).box(x + .12, 1.0, .27, .02, .12, .02)
    return m.finish(ao=.5)
@model
def terminal():
    m = Model('terminal'); m.mat('#b8b0a0', .5).box(0, .2, -.05, .42, .38, .4, .03, 2).box(0, .2, -.3, .28, .26, .2, .03)
    m.mat(DARK).box(0, .21, .152, .36, .28, .01); m.mat(lit('#50c080', 1.2)).box(0, .21, .158, .31, .23, .005); m.mark('screen', 0, .21, .163)
    m.mat('#b8b0a0', .5).box(0, .02, .32, .44, .04, .18, .01); m.mat('#6a665e', .6).box(0, .043, .32, .4, .01, .13)
    return m.finish(ao=.5)
@model
def typer():
    m = Model('typer'); m.mat('#3e4a44', .4, .3).prism([(-.17, 0), (.17, 0), (.17, .05), (-.02, .13), (-.17, .14)], .4, 'x', bev=.01)
    m.mat(BLACK).cyl(0, .16, -.1, .03, .46, 10, 'x'); m.mat(WHITE).push(0, .26, -.13, rx=-.2).box(0, 0, 0, .22, .2, .003).pop()
    m.push(0, .09, .08, rx=.4)
    for i in range(30): m.mat(CREAM).cyl(-.15 + (i % 10) * .033, .01, -.04 + (i // 10) * .04, .011, .02, 6)
    m.pop(); return m.finish(ao=.4)
@model
def scanner():
    """Police brain-pattern scanner."""
    m = Model('scanner')
    m.mat('#5a6066', .45, .5).box(0, .05, 0, 1.0, .1, 1.0, .02).box(0, .5, -.4, .7, 1.0, .3, .03, 2)
    m.mat('#3a2a24', .6).box(0, .48, 0, .55, .1, .55, .03, 2).box(0, .85, -.24, .55, .7, .1, .03, 2)
    m.mat(GUN).box(0, .27, 0, .3, .36, .3)
    for s in (-1, 1): m.mat(CHROME).box(s * .32, .68, 0, .06, .04, .45, .01)
    m.mat(STEEL).tube([(0, 1.0, -.45), (0, 1.7, -.45), (0, 1.85, -.2), (0, 1.75, 0)], .04, 10)
    m.mat('#c8c8c4', .35, .3).lathe([(.2, 1.35), (.22, 1.45), (.18, 1.62), (.06, 1.72), (0, 1.73)], 24)
    m.mat(lit('#ff4020', 4)).torus(0, 1.37, 0, .21, .015, 24, 5)
    for i in range(8): a = i / 8 * tau; m.mat(CHROME).rod((cos(a) * .21, 1.45, sin(a) * .21), (cos(a) * .3, 1.5, sin(a) * .3), .012)
    return m.finish(dist=.3)
@model
def seatrow():
    """Four opera seats."""
    m = Model('seatrow'); V = Mat('#6a1418', .9)
    for i in range(4):
        x = (i - 1.5) * .56
        m.mat(V).box(x, .45, 0, .48, .12, .46, .04, 2); m.push(x, .78, -.24, rx=-.15).box(0, 0, 0, .48, .66, .1, .04, 2).pop()
    for i in range(5):
        x = (i - 2) * .56; m.mat(WALNUT).box(x, .64, -.02, .06, .05, .46, .01).box(x, .32, -.05, .04, .62, .36)
    return m.finish(ao=.6, dist=.2, rays=6)
@model
def vanity():
    m = Model('vanity'); m.mat('#d8d0c0', .5).box(0, .76, 0, 1.4, .05, .5).box(-.5, .37, 0, .4, .74, .48).box(.5, .37, 0, .4, .74, .48)
    m.mat(BRASS).box(0, 1.35, -.22, 1.1, .9, .04); m.mat('#a0a8b0', .05, 1).box(0, 1.35, -.198, 1.0, .8, .005)
    for i in range(7): m.mat(lit('#ffd8a0', 5)).ball(-.54 + i * .18, 1.83, -.18, .035, 8)
    for i in range(4):
        for s in (-1, 1): m.ball(s * .58, 1.0 + i * .2, -.18, .035, 8)
    for i, c in enumerate(('#a04060', '#c0a060', '#406080', '#e0e0e0')): m.mat(c, .3).cyl(-.5 + i * .09, .84, -.1, .025, .11 + (i % 2) * .05, 8)
    return m.finish(dist=.2)
@model
def costumes():
    m = Model('costumes', 9); m.mat(CHROME).rod((-.8, 1.7, 0), (.8, 1.7, 0), .015)
    for s in (-1, 1): m.rod((s * .8, 0, 0), (s * .8, 1.7, 0), .015).rod((s * .8, .03, -.25), (s * .8, .03, .25), .015)
    for i in range(9):
        c = m.rng.choice(['#7a2a3a', '#2a4a7a', '#c8a040', '#e0d8c8', '#3a6a4a', '#5a3a6a']); L = m.rng.uniform(.8, 1.3)
        m.mat(c, .9).box(-.64 + i * .16, 1.62 - L / 2, 0, .1, L, .5, .04, 2, taper=(.8, .8))
    return m.finish(dist=.2, rays=6)
@model
def examtable():
    m = Model('examtable'); m.mat(CHROME).box(0, .9, 0, 1.4, .04, .65, .01); m.mat(STEEL).cyl(0, .45, 0, .08, .9, 12); m.mat(GUN).box(0, .04, 0, .8, .08, .5, .02)
    return m.finish(ao=.4)
@model
def workbench():
    m = Model('workbench', 12); r = m.rng
    m.mat('#7a6448', .7).box(0, .9, 0, 2.2, .07, .8, .01); m.mat(GUN).box(0, .25, 0, 2.1, .03, .7)
    for x in (-1.05, 1.05):
        for z in (-.35, .35): m.box(x, .45, z, .05, .9, .05)
    m.mat('#8a7a60', .9).box(0, 1.5, -.4, 2.2, 1.1, .03)
    for i in range(14): m.mat(r.choice([STEEL, Mat('#a02a20', .5), Mat('#c8a020', .5), DARK])).box(-.95 + i * .145, 1.55 + r.uniform(-.2, .2), -.37, r.uniform(.03, .08), r.uniform(.12, .3), .03)
    m.mat('#2a5a3a', .5).box(-.3, .94, .05, .4, .015, .3)
    for i in range(20): m.mat(r.choice([BLACK, COPPER, STEEL, Mat('#c8b080', .5)])).box(-.3 + r.uniform(-.17, .17), .96, .05 + r.uniform(-.12, .12), .03, .025, .02)
    m.mat('#5a6a70', .5, .4).box(.6, 1.08, -.15, .45, .3, .35, .01); m.mat(lit('#50ff90', 1.5)).cyl(.52, 1.1, .03, .09, .01, 16, 'z')
    for i in range(4): m.mat(BLACK).cyl(.72 + (i % 2) * .06, 1.04 + (i // 2) * .08, .03, .02, .03, 8, 'z')
    m.mat(GUN).box(-.85, 1.0, .25, .14, .14, .2, .01)
    for i in range(4): m.mat(r.choice(['#6a5a48', '#4a5a6a', '#7a3a2a']), .7).box(-.75 + i * .5, .4, 0, .4, .28, .5, .01)
    m.mat(RUBBER).tube([(.5, 1.0, .03), (.3, .95, .2), (0, .945, .25), (-.1, .95, .1)], .006, 4)
    return m.finish(dist=.2, rays=6)
@model
def chassis():
    """An unfinished android frame on a stand."""
    m = Model('chassis')
    m.mat(GUN).cyl(0, .04, 0, .4, .08, 20).rod((0, 0, -.25), (0, 1.9, -.25), .03).rod((0, 1.5, -.25), (0, 1.5, 0), .02)
    P = Mat('#d8d4cc', .35, .1)
    m.mat(STEEL).rod((0, .95, 0), (0, 1.55, 0), .03, 8)
    for i in range(6): m.mat(STEEL).push(0, 1.15 + i * .05, 0, sc=(1, 1, .7)).torus(0, 0, 0, .1 + .05 * sin(i / 5 * pi), .01, 16, 4).pop()
    m.mat(lit('#40c8ff', 3)).ball(0, 1.3, .02, .04, 10)
    m.mat(P).ball(0, 1.68, .01, .1, 16, (.85, 1.15, 1)); m.mat(DARK).box(0, 1.69, .1, .1, .02, .02)
    m.mat(P).box(0, .98, 0, .3, .14, .18, .05, 2).box(.09, 1.4, .08, .14, .14, .06, .03, 2)
    for s in (-1, 1):
        m.mat(STEEL).rod((0, 1.48, 0), (s * .2, 1.46, 0), .02).ball(s * .21, 1.46, 0, .045, 10)
        m.rod((s * .21, 1.46, 0), (s * .25, 1.18, 0), .02).ball(s * .25, 1.18, 0, .03, 8)
        m.rod((s * .1, .95, 0), (s * .11, .52, 0), .025).ball(s * .11, .52, 0, .04, 8).rod((s * .11, .52, 0), (s * .11, .12, 0), .02)
        if s > 0: m.mat(P).cyl(.23, 1.32, 0, .045, .2, 12).cyl(.105, .74, 0, .07, .32, 12, r2=.085)
        m.mat(STEEL).rod((s * .25, 1.18, 0), (s * .27, .93, .04), .016)
    return m.finish(dist=.15, rays=6)
@model
def pod():
    m = Model('pod'); m.mat('#c8ccd0', .3, .4).cyl(0, .15, 0, .6, .3, 24, bev=.04).cyl(0, 2.45, 0, .6, .3, 24, bev=.04)
    m.mat(lit('#80d0ff', 2.5)).torus(0, .31, 0, .5, .02, 24, 4).torus(0, 2.29, 0, .5, .02, 24, 4)
    for i in range(3): a = i / 3 * tau + .5; m.mat(CHROME).rod((cos(a) * .55, .3, sin(a) * .55), (cos(a) * .55, 2.3, sin(a) * .55), .025, 8)
    return m.finish(ao=.4)
@model
def console():
    m = Model('console', 3)
    m.mat('#5e646a', .5, .4).box(0, .45, 0, 1.6, .9, .6, .02)
    m.push(0, .95, .1, rx=.3).mat(DARK).box(0, 0, 0, 1.5, .05, .5)
    for i in range(30): m.mat(m.rng.choice([CREAM, CREAM, Mat('#b03020', .5), lit('#ffa030', 2), lit('#50ff90', 2)])).box(-.6 + (i % 10) * .07, .035, -.1 + (i // 10) * .08, .05, .02, .05)
    for i in range(6): m.mat(CHROME).cyl(.25 + (i % 3) * .12, .04, -.06 + (i // 3) * .14, .035, .03, 10)
    m.pop(); m.mat('#5e646a', .5, .4).box(0, 1.35, -.22, 1.6, .7, .16, .02)
    for i in range(3): m.mat(lit(['#50c080', '#e0a040', '#50a0d0'][i], 1.1)).box(-.5 + i * .5, 1.38, -.135, .42, .32, .01)
    return m.finish(dist=.3, rays=6)

# ------------------------------------------------------------------ outdoors
@model
def crusher():
    m = Model('crusher', 2); Y = Mat('#b08a2a', .6, .4)
    m.painted(wear('#a8842a', '#4a3020', 1.2, .8, .6)).box(0, .5, 0, 5, 1, 7, .05)
    for x in (-2.2, 2.2):
        for z in (-3.2, 3.2): m.mat(Y).box(x, 3.2, z, .5, 5.4, .5, .04)
        m.box(x, 5.8, 0, .6, .7, 7, .04)
    for z in (-3.2, 0, 3.2): m.mat(Y).box(0, 5.8, z, 3.8, .66, .56, .04)
    m.mat(GUN).box(0, 3.4, 0, 3.8, .5, 5.6, .05)
    for z in (-1.8, 1.8): m.mat(CHROME).cyl(0, 4.4, z, .25, 1.8, 14); m.mat(Y).cyl(0, 5.6, z, .45, 1.6, 16, bev=.05)
    for i in range(10): m.mat(BLACK if i % 2 else Mat('#c8a020', .6)).box(-2.25 + i * .5, .5, 3.51, .5, .3, .02)
    m.mat(GUN).box(2.9, 1.0, 2.5, .8, 2.0, 1.2, .03); m.mat(RED).cyl(3.31, 1.4, 2.3, .08, .05, 10, 'x'); m.mat(GREEN).cyl(3.31, 1.4, 2.7, .06, .05, 10, 'x')
    m.mat(RUBBER).tube([(2.9, 2, 2.5), (2.9, 4, 2.8), (2.3, 5.8, 3), (.3, 6.4, 1.8)], .06, 6)
    return m.finish(dist=1.5, rays=6)
@model
def scrap():
    m = Model('scrap', 7); r = m.rng
    for i in range(5):
        m.push(r.uniform(-.15, .15), .25 + i * .48, r.uniform(-.2, .2), r.uniform(-.12, .12), r.uniform(-.03, .03), r.uniform(-.03, .03))
        c = r.choice(['#6a4a3a', '#4a5a6a', '#6a6a60', '#7a3a2a', '#5a6a4a'])
        m.painted(wear(c, '#4a2e20', 2, .8, .8))
        m.loft([(-1.8 + r.uniform(-.1, .1), .7, .12), (-1.5, .92, .2, .01), (-.6, .95, .22, -.01), (.4, .93, .21, .02), (1.4, .9, .19), (1.8 + r.uniform(-.1, .1), .65, .1, -.02)], 12, power=4)
        m.mat(DARK).box(0, .0, r.uniform(-.4, .2), 1.93, .1, 1.1)
        for j in range(4):
            sx = r.choice((-1, 1)); m.push(sx * .9, r.uniform(-.1, .1), r.uniform(-1.5, 1.5), r.uniform(-.6, .6), r.uniform(-.4, .4), r.uniform(-.5, .5))
            m.mat(r.choice([c, '#4a2e20', '#3a3a3a']), .7, .5).box(sx * .08, 0, 0, .3, .03, r.uniform(.3, .7)); m.pop()
        if i % 2: m.mat(GUN).cyl(r.choice((-.6, .6)), 0, 1.75, .3, .14, 12, 'x')
        m.pop()
    return m.finish(dist=.6, rays=6)
@model
def booth():
    m = Model('booth'); m.mat('#8a8c88', .6).box(0, .55, 0, 2.2, 1.1, 2.2, .03).box(0, 2.7, 0, 2.8, .2, 2.8, .03)
    for x in (-1.05, 1.05):
        for z in (-1.05, 1.05): m.mat(GUN).box(x, 1.85, z, .1, 1.5, .1)
    m.mat(GLASS).box(0, 1.85, 0, 2.0, 1.45, 2.0)
    for a in range(4):
        m.push(0, 0, 0, a * pi / 2); m.mat(lit('#ffc890', .35)).box(0, 2.1, 1.005, 1.8, .7, .01); m.mat(GUN).box(0, 1.85, 1.01, .06, 1.45, .03).box(0, 1.7, 1.01, 2.0, .06, .03); m.pop()
    m.mat('#2a3a5a', .5).box(0, .8, 0, 2.22, .25, 2.22); m.mat(lit('#ffa020', 6)).cyl(0, 2.9, 0, .15, .2, 12)
    return m.finish(dist=.5, rays=6)
@model
def floodlight():
    m = Model('floodlight'); m.mat(GUN).cyl(0, 3, 0, .08, 6, 8, r2=.06).box(0, 6, 0, 1.4, .08, .08)
    for x in (-.45, 0, .45): m.push(x, 6.15, .05, rx=.4).mat(GUN).box(0, 0, 0, .38, .3, .15).mat(lit('#fff0d8', 8)).box(0, 0, .08, .32, .24, .01).pop()
    return m.finish(ao=0)
@model
def watertower():
    m = Model('watertower'); m.mat('#6a5444', .9).cyl(0, 4.5, 0, 1.8, 3.4, 20); m.mat('#3a3430', .8).lathe([(1.95, 6.2), (0, 7.4)], 20)
    for y in (3.3, 4.2, 5.1, 5.9): m.mat(GUN).torus(0, y, 0, 1.81, .03, 20, 4)
    m.mat(GUN).box(0, 2.75, 0, 3.4, .15, 3.4)
    for x in (-1.4, 1.4):
        for z in (-1.4, 1.4): m.box(x, 1.4, z, .15, 2.8, .15)
        m.rod((x, .2, -1.4), (x, 2.7, 1.4), .03).rod((-1.4, .2, x), (1.4, 2.7, x), .03)
    return m.finish(ao=.4)
@model
def vent():
    m = Model('vent'); m.mat('#8a8c8a', .5, .6).box(0, .6, 0, 1.8, 1.2, 1.2, .03)
    for x in (-.45, .45): m.mat(BLACK).cyl(x, 1.21, 0, .38, .02, 18); m.mat(GUN).torus(x, 1.22, 0, .38, .03, 18, 4); m.box(x, 1.23, 0, .74, .02, .04).box(x, 1.23, 0, .04, .02, .74)
    for i in range(8): m.mat(DARK).box(0, .25 + i * .1, .605, 1.5, .04, .01)
    return m.finish(ao=.5)
@model
def antenna():
    m = Model('antenna'); m.mat(GUN)
    for i in range(3): a = i / 3 * tau; m.rod((cos(a) * .5, 0, sin(a) * .5), (0, 8, 0), .04)
    for i in range(1, 8): m.torus(0, i, 0, .5 * (1 - i / 8), .02, 3, 4)
    m.rod((0, 8, 0), (0, 10, 0), .03); m.mat(lit('#ff2010', 8)).ball(0, 10, 0, .12, 8)
    m.mat(STEEL).push(.3, 5, 0, rx=1.2).lathe([(0, 0), (.5, .1), (.8, .3)], 16, cap=False).lathe([(.8, .31), (.5, .11), (0, .01)], 16, cap=False).pop()
    return m.finish(ao=0)
@model
def dumpster():
    m = Model('dumpster'); m.painted(wear('#3e5a48', '#5a3a26', 3, .7, .7)).box(0, .7, 0, 1.9, 1.1, 1.1, .03, taper=(1.05, 1.1))
    m.mat(DARK).push(0, 1.3, 0, rx=.08).box(0, 0, 0, 2.05, .06, 1.25, .02).pop()
    for x in (-.8, .8):
        for z in (-.4, .4): m.mat(RUBBER).cyl(x, .08, z, .08, .06, 8, 'x')
    return m.finish(dist=.4, rays=6)
@model
def sandbags():
    m = Model('sandbags', 3)
    for r in range(4):
        for i in range(5 - (r % 2)):
            m.push((i - 2 + (r % 2) * .5) * .52, .11 + r * .2, m.rng.uniform(-.03, .03), m.rng.uniform(-.1, .1)).mat(m.rng.choice(['#8a7c60', '#7e7058', '#94866a']), 1).ball(0, 0, 0, .3, 10, (1, .42, .62)).pop()
    return m.finish(dist=.3, rays=6)
@model
def deadtree():
    m = Model('deadtree', 21); r = m.rng; m.mat('#4e463e', .95)
    def br(p, d, L, R, n):
        pts = [Vector(p)]; d = Vector(d)
        for i in range(3): d = (d + Vector((r.uniform(-.3, .3), r.uniform(-.1, .25), r.uniform(-.3, .3)))).normalized(); pts.append(pts[-1] + d * L / 3)
        m.tube(pts, R, 7 if n > 1 else 4, R * .55)
        if n > 0:
            for i in range(3 if n > 1 else 2):
                a = r.uniform(0, tau); br(pts[2 + i % 2], (d + Vector((cos(a), .2, sin(a))) * .9).normalized(), L * .68, R * .55, n - 1)
    br((0, -.2, 0), (0, 1, 0), 2.6, .2, 3)
    return m.finish(ao=.3)
@model
def bones():
    m = Model('bones', 5); r = m.rng; B = Mat('#b8ae98', .8); m.mat(B)
    m.tube([(0, .08, -1), (0, .12, 0), (0, .08, 1)], .05, 6)
    for i in range(8):
        z = -.7 + i * .2; R = .35 + .25 * sin(i / 7 * pi)
        for s in (-1, 1):
            if r.random() < .2: continue
            m.tube([(s * R * sin(a), .1 + R * (1 - cos(a)) * .9, z + a * .05) for a in np.linspace(0, 2.2 - r.random() * .8, 7)], .025, 5, .012)
    for i in range(10):
        m.push(r.uniform(-1.2, 1.2), .03, r.uniform(-1.2, 1.2), r.uniform(0, 6)); L = r.uniform(.15, .35)
        m.rod((0, 0, -L), (0, 0, L), .02, 5).ball(0, 0, L, .035, 6).ball(0, 0, -L, .035, 6).pop()
    return m.finish(ao=.4)
@model
def skull():
    """A weathered animal skull for the tomb world."""
    m = Model('skull'); s = Sculpt(.008, 900, .03)
    s.ell((0, .12, 0), (.12, .1, .13)); s.cone((0, .11, .05), (0, .06, .32), .08, .04, sq=(.9, .8, 1))
    s.ell((.08, .14, .08), .04, .01, sub=True, both=True); s.ell((0, .08, .36), (.025, .03, .06), .01, sub=True)
    m.sculpt(s, lambda P, N: col('#b0a48c') * (.7 + .5 * fbm(P, 20, 2))[:, None], .85, 0)
    for sx in (-1, 1): m.mat('#8a7e68', .7).tube([(sx * .08, .18, -.05), (sx * .25, .22, -.08), (sx * .35, .35, 0), (sx * .33, .45, .08)], .035, 8, .005)
    return m.finish(dist=.1)
@model
def billboard():
    m = Model('billboard'); m.mat(GUN)
    for x in (-3, 3): m.box(x, 4, -.3, .4, 8, .4)
    m.box(0, 8, -.2, 10.4, 4.4, .3); m.box(0, 5.7, .4, 10.4, .08, 1.0)
    for x in (-3.5, 0, 3.5): m.mat(GUN).rod((x, 5.7, .8), (x, 6.0, 1.4), .03); m.mat(lit('#ffe8c0', 6)).box(x, 6.05, 1.4, .4, .1, .2)
    return m.finish(ao=0)

if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    out = []; failed = []
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for k, f in {**REG, **animals.REG}.items():
        if only and k not in only: continue
        try: out.append(f())
        except Exception:
            import traceback; traceback.print_exc(); print('FAIL', k); failed.append(k)
    if failed: sys.exit(1)
    save_pack(f'{ROOT}/models/hero.bin', out, merge=bool(only))
