"""The royal cog: hull, figurehead, helm, lantern and carved panels.
blender -b --python tests/shrek-the-third/quest/build/ship.py
Deck at y = 0, bow toward +Z, walkable deck inside |x| < 3.8, |z| < 12, sea at y = -3."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qb import *
from mathutils import Vector as V, noise

reset(4)
HULL, TRIM, DARK, CARVE = M('plank', '#8a6444'), M('wood', '#94704c'), M('wood', '#5a4030'), M('light', '#c09a68')

Z0, Z1 = -15.5, 17.5
def half(z):
    """Half breadth at deck level."""
    if z > 9: t = (z - 9) / (Z1 - 9); return max(.05, 4.15 * (1 - t ** 2.6) ** .75)
    if z < -10: t = (-10 - z) / 5.5; return 4.15 - .9 * t ** 2
    return 4.15
def sheer(z):
    """Height of the rail."""
    return 1.05 + (.55 * smooth((z - 8) / 9)) + (.9 * smooth((-z - 7) / 8))
def keel(z):
    return -5.2 + 4.2 * smooth((z - 9) / 9) + 2.6 * smooth((-z - 11) / 5)

def section(z, n=14):
    w, top, bot = half(z), sheer(z), keel(z)
    pts = []
    for i in range(n + 1):
        t = i / n  # 0 keel -> 1 rail
        y = lerp(bot, top, t ** .9)
        # full belly, slight tumblehome
        k = math.sin(min(1, t / .62) * math.pi / 2) ** .62
        k *= 1 + .05 * math.sin(min(1, t) * math.pi) - .03 * smooth((t - .7) / .3)
        pts.append((w * k if i else 0, y, z))
    return pts

def hull_x(z, y):
    s = section(z, 40)
    for a, b in zip(s, s[1:]):
        if a[1] <= y <= b[1]: return lerp(a[0], b[0], (y - a[1]) / max(1e-6, b[1] - a[1]))
    return s[-1][0]

# ------------------------------------------------------------------ hull
m = Model('hull', ground=False, ao=2.0, sharp=50)
zs = [lerp(Z0, Z1, i / 44) for i in range(45)]
secs = []
for z in zs:
    s = section(z)
    secs.append([(-x, y, zz) for x, y, zz in s[:0:-1]] + s)
m.loft(secs, HULL, closed=False, cap=False, out=(0, 0, 0))
# transom
s = section(Z0); m.extrude([(-x, y) for x, y, _ in s[:0:-1]] + [(x, y) for x, y, _ in s], .2, 0, 0, Z0, HULL, bev=.03)
# inner bulwark and cap rail
for side in (1, -1):
    inner = [[(side * (half(z) * .97 - .22), -.05, z), (side * (half(z) * .97 - .2), sheer(z), z)] for z in zs]
    m.loft(inner, M('plank', '#80604a'), closed=False, cap=False, out=(0, .5, 0, -1))
    rail = []
    for z in zs:
        x, y = half(z) * .97, sheer(z)
        rail.append([(side * (x - .3), y - .02, z), (side * (x - .3), y + .1, z), (side * (x - .24), y + .15, z), (side * (x + .06), y + .15, z), (side * (x + .12), y + .1, z), (side * (x + .12), y - .02, z)])
    m.loft(rail, TRIM)
    # wales
    for yy, th in ((-.25, .11), (-1.3, .13), (-2.4, .1)):
        pts = [(side * (hull_x(z, yy) + .02), yy + (sheer(z) - 1.05) * .5, z) for z in zs[1:-1:2] if keel(z) < yy - .4]
        m.tube(pts, th, DARK, seg=6, n=40, flat=.8)
    # ribs outside
    for z in range(-13, 14, 2):
        pts = [(side * (hull_x(z, y) + .03), y, z) for y in [lerp(max(keel(z) + .6, -3.6), sheer(z) - .05, i / 8) for i in range(9)]]
        m.tube(pts, .09, TRIM, seg=5, n=12)
# keel and stem
m.tube([(0, -5.2, -11), (0, -5.25, 0), (0, -5.1, 9), (0, -3.6, 14), (0, -1.2, 17.3), (0, 1.6, 18.0), (0, 3.0, 18.9)], .2, DARK, seg=8, n=40, flat=.7)
m.tube([(0, -5.2, -11), (0, -4.2, -14), (0, -2.6, -15.7), (0, 2, -15.8)], .18, DARK, seg=8, n=16)
# rudder
m.extrude([(0, -5), (1.6, -4.8), (1.3, -2.5), (.5, -1), (.4, 1.5), (0, 1.5)], .18, 0, 0, -15.8, DARK, ry=math.pi / 2, bev=.03)
for y in (-4, -2.8): m.box(.24, .12, 1.2, 0, y, -16.4, 'iron')
# deck
deck = [(half(z) * .97 - .15, z) for z in zs[::2]]
outline = deck + [(-x, z) for x, z in deck[::-1]]
m.extrude([(x, -z) for x, z in outline], .2, 0, -.1, 0, M('deck', '#a88868'), rx=-math.pi / 2, bev=0)

# stern castle: cabin block |x|<2.5, z -12..-9, h 3, continuing aft
m.box(5, 3, 3.2, 0, 0, -10.6, M('panel', '#7a5a40'), bev=.04)
m.box(6.6, 3, 3.4, 0, 0, -13.8, M('plank', '#80604a'), bev=.04, taper=(1.06, 1.0))
m.box(7.4, .25, 7.0, 0, 3.0, -12.3, TRIM, bev=.05)
m.box(7.0, .06, 6.6, 0, 3.25, -12.3, M('deck', '#a88868'), bev=0)
for x in (-2.5, -1.0, 1.0, 2.5): m.box(.24, 3, .24, x, 0, -9.0, TRIM, bev=.03)
m.box(5.4, .3, .34, 0, 2.72, -8.98, TRIM, bev=.04)
# door
m.extrude(arch(1.5, 2.4), .1, 0, 0, -8.98, M('worn', '#5a3a22'), bev=.02)
m.tube([(x, y, -8.92) for x, y in arch(1.62, 2.5)], .08, CARVE, seg=6, n=30)
for y in (.6, 1.6): m.box(1.3, .08, .04, 0, y, -8.92, 'iron', bev=.005)
m.torus(.08, .015, .45, 1.1, -8.9, 'brass', rx=math.pi / 2)
for sx in (-1, 1):
    m.cyl(.42, .06, sx * 1.75, 1.7, -9.02, M('lamp', '#ffb060'), rx=math.pi / 2, seg=16)
    m.torus(.44, .07, sx * 1.75, 1.7, -8.95, CARVE, rx=math.pi / 2)
    m.box(.04, .8, .04, sx * 1.75, 1.3, -8.94, DARK, bev=0); m.box(.8, .04, .04, sx * 1.75, 1.68, -8.94, DARK, bev=0)
    # brackets under the overhang
    for z in (-9.4, -10.6, -11.8): m.tube([(sx * 2.5, 1.9, z), (sx * 2.7, 2.5, z), (sx * 3.5, 3.0, z)], .09, TRIM, seg=6, n=8)
# stern gallery windows
for i in range(5):
    x = (i - 2) * 1.2
    m.extrude(arch(.8, 1.3), .1, x, .9, -15.55, M('lamp', '#ffb060'), bev=0)
    m.tube([(px + x, py + .9, -15.62) for px, py in arch(.9, 1.4)], .07, CARVE, seg=5, n=20)
    m.box(.05, 1.3, .05, x, .9, -15.62, DARK, bev=0)
m.box(7.0, .2, .6, 0, .6, -15.7, TRIM, bev=.04)
# upper rail with balusters
def balustrade(a, b, n):
    a, b = V(a), V(b)
    m.beam(a + V((0, .95, 0)), b + V((0, .95, 0)), .16, .14, TRIM)
    for i in range(n + 1):
        p = a.lerp(b, i / n)
        if i in (0, n): m.box(.22, 1.15, .22, *p, TRIM); m.ball(.14, p.x, p.y + 1.27, p.z, CARVE)
        else: m.lathe([(.07, 0), (.05, .2), (.09, .4), (.04, .7), (.06, .9)], *p, CARVE, seg=6)
y = 3.3
balustrade((-3.55, y, -8.95), (3.55, y, -8.95), 14); balustrade((-3.55, y, -15.65), (3.55, y, -15.65), 14)
for sx in (-1, 1): balustrade((sx * 3.55, y, -8.95), (sx * 3.55, y, -15.65), 13)
# poop deck rising aft for the tall storybook silhouette
m.box(6.4, 2.2, 3.0, 0, 3.3, -14.2, M('panel', '#7a5a40'), bev=.04, taper=(1.12, 1.1))
m.box(7.6, .25, 3.8, 0, 5.5, -14.3, TRIM, bev=.05)
for i in range(4):
    x = (i - 1.5) * 1.5
    m.extrude(arch(.8, 1.2), .1, x, 3.9, -15.85, M('lamp', '#ffb060'), bev=0, rx=-.07)
    m.extrude(arch(.8, 1.2), .1, x, 3.9, -12.6, M('lamp', '#ffb060'), bev=0, rx=.07)
for sx in (-1, 1):
    m.box(.3, 2.3, .3, sx * 3.3, 3.3, -12.7, TRIM); m.box(.3, 2.3, .3, sx * 3.3, 3.3, -15.7, TRIM)
    balustrade((sx * 3.65, 5.75, -12.55), (sx * 3.65, 5.75, -16.05), 7)
balustrade((-3.65, 5.75, -12.55), (3.65, 5.75, -12.55), 14); balustrade((-3.65, 5.75, -16.05), (3.65, 5.75, -16.05), 14)
# forecastle deck beyond the walkable area
fc = [(half(z) * .97 - .1, z) for z in [12.4, 13.5, 14.5, 15.5, 16.5, 17.3]]
m.extrude([(x, -z) for x, z in fc + [(-x, z) for x, z in fc[::-1]]], 1.3, 0, .65, 0, M('plank', '#80604a'), rx=-math.pi / 2, bev=.02)
fo = [(half(z) + .5, z) for z in [12.2, 13.5, 14.5, 15.5, 16.5, 17.5]] + [(.3, 18.6)]
fo = fo + [(-x, z) for x, z in fo[::-1]]
m.extrude([(x, -z) for x, z in fo], .25, 0, 1.4, 0, TRIM, rx=-math.pi / 2, bev=.04)
m.extrude([(x * .96, -z) for x, z in fo], .05, 0, 1.54, 0, M('deck', '#a88868'), rx=-math.pi / 2, bev=0)
for a, b in zip(fo, fo[1:]):
    if a[1] > 18 and b[1] > 18: continue
    balustrade((a[0] * .97, 1.52, a[1]), (b[0] * .97, 1.52, b[1]), max(2, int(math.dist(a, b) / .5)))
for z in (13, 14.5, 16):
    for sx in (-1, 1): m.tube([(sx * hull_x(z, -.5), -.5, z), (sx * (half(z) + .1), .6, z), (sx * (half(z) + .4), 1.3, z)], .1, TRIM, seg=6, n=8)
# bowsprit
m.tube([(0, 1.4, 14), (0, 2.8, 18.5), (0, 4.6, 24)], lambda t: lerp(.24, .1, t), TRIM, seg=10, n=8)
for t in (.3, .45, .7):
    p = V((0, 1.0, 14)).lerp(V((0, 4.6, 24)), t); m.torus(lerp(.24, .1, t) + .02, .04, *p, 'rope', rx=math.pi / 2 - .34, seg=12, tube=5)

# ------------------------------------------------------------------ figurehead: a gilded sea dragon
m = Model('figurehead', ground=False, ao=.6, sharp=70)
G = M('gold', '#d8a040')
m.tube([(0, -1.6, -.6), (0, -.8, .1), (0, 0, .5), (0, .7, .6), (0, 1.2, 1.0)], lambda t: lerp(.32, .2, t), G, seg=12, n=20)
m.sculpt([(0, 1.3, 1.15, .26), (0, 1.25, 1.6, .17, (1, .8, 1.6)), (0, 1.22, 1.95, .12), (0, 1.0, 1.55, .1, (1, .6, 2.2)),
          (.16, 1.45, 1.25, .1), (-.16, 1.45, 1.25, .1), (.2, 1.36, 1.38, -.06), (-.2, 1.36, 1.38, -.06)], G, res=.035)
for sx in (-1, 1):
    m.ball(.045, sx * .19, 1.36, 1.38, M('gloss', '#b02020'))
    m.tube([(sx * .14, 1.5, 1.1), (sx * .25, 1.8, .8), (sx * .3, 1.9, .4)], lambda t: .07 * (1 - t), G, seg=6, n=8)
    m.tube([(sx * .1, 1.2, 1.95), (sx * .35, 1.1, 2.0), (sx * .45, .8, 1.8)], lambda t: .025 * (1 - t), G, seg=5, n=8)
    # wing
    with m.at(sx * .25, -.2, .2, ry=sx * 1.9, rz=0):
        wing = [(0, 0), (.5, .9), (1.3, 1.3), (2.0, 1.1), (1.6, .8), (1.7, .4), (1.2, .4), (1.1, 0), (.6, .1)]
        m.extrude(wing, .06, mat=G, bev=.02)
        for tip in ((1.3, 1.3), (2.0, 1.1), (1.7, .4), (1.1, 0)): m.rod((0, 0, 0), (*tip, 0), .05, .02, G)
for i in range(7):
    t = i / 6; p = spline([(0, -1.4, -.75), (0, -.6, -.15), (0, .2, .22), (0, 1.0, .4), (0, 1.5, .95)], 6)[i]
    m.lathe([(.09, 0), (0, .3)], *p, G, seg=6, rx=-.9)

# ------------------------------------------------------------------ helm
m = Model('helm_post', ao=.5)
for sz in (.12,):
    m.extrude([(-.3, 0), (.3, 0), (.26, 1.1)] + arc(0, 1.1, .26, 0, math.pi, 10)[1:], .22, 0, 0, sz + .1, TRIM, bev=.03, seg=2)
    m.box(.8, .12, .6, 0, 0, sz + .1, DARK, bev=.03)
    m.cyl(.13, .06, 0, 1.1, sz + .21, 'brass', rx=math.pi / 2); m.ball(.08, 0, 1.1, sz + .28, 'brass', s=(1, 1, .6))
    m.cyl(.07, .5, 0, 1.1, -.15, 'iron', rx=math.pi / 2, seg=10)
    for sx in (-1, 1): m.extrude([(0, 0), (.3, 0), (0, .4)], .1, sx * .28, 0, sz + .1, TRIM, ry=0 if sx > 0 else math.pi)

m = Model('wheel', ground=False, ao=.3)
with m.at(rx=math.pi / 2):
    m.torus(.5, .055, mat=M('fine', '#8a5530'), seg=36, tube=8, s=(1, 1.3, 1))
    m.lathe([(0, -.1), (.12, -.1), (.15, -.05), (.15, .05), (.12, .1), (0, .1)], mat=TRIM, seg=16)
    m.lathe([(0, -.14), (.07, -.13), (.09, -.09), (0, -.09)], mat='brass', seg=12)
    m.lathe([(0, .09), (.09, .09), (.07, .13), (0, .14)], mat='brass', seg=12)
for i in range(8):
    with m.at(rz=i * TAU / 8):
        m.lathe([(0, .1), (.035, .1), (.045, .22), (.028, .32), (.04, .42), (.035, .55), (.03, .6), (.045, .66), (.04, .72), (.02, .76), (0, .765)], mat=M('fine', '#9a6238'), seg=8)
        m.cyl(.05, .04, 0, .43, 0, 'brass', seg=8, bev=0)

# ------------------------------------------------------------------ lantern
m = Model('lantern', ground=False, ao=.2)
m.lathe([(0, 0), (.06, .02), (.14, .1), (.16, .13), (0, .13)], mat='iron', seg=8)
m.lathe([(0, .13), (.11, .13), (.15, .45), (0, .45)], mat=M('lamp', '#ffb45a'), seg=8)
for i in range(8):
    a = i * TAU / 8; m.rod((math.sin(a) * .13, .12, math.cos(a) * .13), (math.sin(a) * .175, .47, math.cos(a) * .175), .014, mat='iron', seg=4)
m.torus(.155, .014, 0, .3, 0, 'iron', seg=12, tube=4)
m.lathe([(0, .46), (.22, .46), (.2, .5), (.1, .58), (.05, .66), (0, .68)], mat='iron', seg=8)
m.ball(.04, 0, .71, 0, 'brass', seg=8, rings=6)

# ------------------------------------------------------------------ carved knot panel (1.2 x .8, facing +Z)
m = Model('knot', ground=False, ao=.15)
m.box(1.2, .8, .05, 0, -.4, 0, DARK, bev=0)
for (w, h, x, y) in ((1.2, .07, 0, .33), (1.2, .07, 0, -.4), (.07, .66, -.565, -.33), (.07, .66, .565, -.33)): m.box(w, h, .1, x, y, .03, TRIM, bev=0)
for k in range(3):
    a = k * TAU / 3 + math.pi / 2; pts = []
    for i in range(8):
        t = i / 8 * TAU
        px, py = math.cos(t) * .15 + .13, math.sin(t) * .085 * (1 - .3 * math.cos(t))
        pts.append((px * math.cos(a) - py * math.sin(a), px * math.sin(a) + py * math.cos(a) - .02, .05 + .012 * math.sin(t * 2)))
    m.tube(pts, .024, CARVE, seg=4, n=14, closed=True)
m.torus(.15, .018, 0, -.02, .05, CARVE, rx=math.pi / 2, seg=14, tube=3)
for sx in (-1, 1):
    m.tube([(sx * .3, -.25, .05), (sx * .42, -.1, .05), (sx * .36, .1, .05), (sx * .44, .22, .05)], .022, CARVE, seg=4, n=8)

# ------------------------------------------------------------------ newel post, pulley block, bollard
m = Model('newel', ao=.3)
m.box(.3, 1.3, .3, mat=TRIM, bev=.03); m.box(.38, .08, .38, 0, 1.3, 0, DARK, bev=.02)
m.lathe([(0, 1.38), (.1, 1.38), (.07, 1.45), (.13, 1.52), (.15, 1.6), (.12, 1.7), (0, 1.75)], mat=CARVE, seg=12)

m = Model('pulley', ground=False, ao=.1)
m.ball(.14, mat=M('fine', '#8a5530'), s=(.8, 1.25, .55), seg=10, rings=8)
m.torus(.15, .015, mat='rope', rx=math.pi / 2, s=(.8, 1, 1.2), seg=12, tube=4)
m.cyl(.03, .18, 0, 0, -.09, 'iron', rx=math.pi / 2, seg=6, bev=0)

m = Model('bitt', ao=.3)
for sx in (-.35, .35): m.box(.22, .8, .22, sx, 0, 0, TRIM, bev=.03); m.box(.26, .06, .26, sx, .8, 0, DARK)
m.box(1.2, .16, .16, 0, .45, .16, TRIM, bev=.03)
for i in range(4): m.torus(.17, .03, -.35, .2 + i * .055, 0, 'rope', seg=12, tube=5)

m = Model('coil', ao=.2)
pts = [(math.cos(t * TAU * 5) * (.12 + .25 * t), .03 + .02 * math.sin(t * 20), math.sin(t * TAU * 5) * (.12 + .25 * t)) for t in [i / 80 for i in range(81)]]
m.tube(pts, .03, 'rope', seg=4, n=70)

m = Model('hatch', ao=.3)
m.box(2.4, .12, 3.0, mat=TRIM, bev=.03); m.box(2.0, .02, 2.6, 0, .11, 0, 'dark', bev=0)
for i in range(8): m.box(.08, .05, 2.6, -.9 + i * .257, .1, 0, TRIM, bev=.008)
for i in range(10): m.box(2.0, .04, .08, 0, .1, -1.2 + i * .267, TRIM, bev=.008)

export('ship')
