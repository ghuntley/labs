"""Merlin's retreat and the pirate ambush: dolmen hut, door, lantern box, standing stones, piano, cannon, chest.
blender -b --python tests/shrek-the-third/quest/build/wilds.py"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qb import *
from mathutils import Vector as V, noise

reset(12)
ROCK, ROCK2 = M('rock', '#8e8478'), M('rock', '#9a8c7c')
OAK, OAKD = M('wood', '#8a6038'), M('wood', '#5a3c24')


def slabstone(m, w, h, d, x=0, y=0, z=0, mat=ROCK, seed=0, taper=.8, lean=(0, 0), ry=0, rx=0, rz=0, sub=3, boxy=.45, amp=.12):
    """A weathered megalith: a rounded, lumpy block standing on y."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    o = V((seed * 5.3, seed * 2.1, seed * .7))
    for v in bm.verts:
        c = v.co.copy()
        # superellipsoid
        q = V([math.copysign(abs(k) ** boxy, k) for k in c])
        t = (q.y + 1) / 2
        k = lerp(1, taper, t)
        n = noise.fractal(c * 1.6 + o, 1, 2, 3) * amp + noise.noise(c * 5 + o) * amp * .25
        p = V((q.x * w / 2 * k, t * h, q.z * d / 2 * k)) * 1
        p += V((c.x * w, c.y * h * .5, c.z * d)) * n
        p.x += lean[0] * t * t; p.z += lean[1] * t * t
        v.co = p
    return m.add(bm, mat, T(x, y, z, ry, rx, rz))


# ---------------------------------------------------------------- dolmen hut. Doorway 1.5 wide, 2.3 tall at z = 0.
m = Model('dolmen', ao=1.6, sharp=70)
slabstone(m, 1.5, 3.0, 1.6, -1.45, -.3, -.2, seed=1, taper=.75, lean=(.25, 0), ry=.15)
slabstone(m, 1.6, 3.0, 1.7, 1.5, -.3, -.25, seed=2, taper=.8, lean=(-.2, 0), ry=-.1, mat=ROCK2)
slabstone(m, 4.6, 1.15, 3.0, 0, 2.35, -.7, seed=3, taper=.85, rz=.04, boxy=.4, amp=.1, sub=4)
for s in (-1, 1):
    slabstone(m, 1.4, 2.9, 2.4, s * 1.9, -.3, -2.2, seed=4 + s, taper=.8, lean=(-s * .3, 0))
    slabstone(m, 1.3, 1.5, 1.3, s * 2.9, -.3, .1, seed=7 + s, taper=.6, boxy=.6, mat=ROCK2)
    slabstone(m, .7, .6, .6, s * 2.3, -.1, .8, seed=9 + s, taper=.6, boxy=.7, sub=2)
slabstone(m, 3.4, 3.0, 1.2, 0, -.3, -3.4, seed=11)
# dark interior and frame
m.box(1.9, 2.6, .1, 0, -.1, -1.6, 'dark', bev=0)
for s in (-1, 1): m.box(.1, 2.6, 1.8, s * .85, -.1, -.8, M('rock', '#4a443e'), bev=0)
m.box(1.8, .1, 1.8, 0, 2.3, -.8, M('rock', '#4a443e'), bev=0)
for s in (-1, 1): m.box(.16, 2.4, .2, s * .78, -.05, 0, OAKD, jit=.01)
m.box(1.9, .2, .24, 0, 2.22, 0, OAKD, jit=.01)
slabstone(m, 1.8, .16, .8, 0, -.08, .35, seed=12, boxy=.35, amp=.05, sub=2)

# door leaf hinged at x = 0, extending to +x
m = Model('hutdoor', ground=False)
for i in range(5):
    m.box(.27, 2.2 + random.uniform(-.03, .02), .08, .14 + i * .28, 0, random.uniform(-.01, .01), M('wood', ['#8a6038', '#7c5632', '#94703f'][i % 3]), bev=.012, jit=.006)
for y in (.4, 1.7): m.box(1.3, .14, .05, .7, y, -.06, OAKD)
m.beam((.15, .5, -.06), (1.25, 1.75, -.06), .12, .04, OAKD)
m.torus(.3, .025, .7, 1.75, .05, 'iron', seg=24, tube=6, rx=math.pi / 2)
m.torus(.2, .015, .7, 1.75, .05, 'iron', seg=20, tube=5, rx=math.pi / 2)
for i in range(8):
    a = i / 8 * TAU; m.beam((.7 + math.cos(a) * .08, 1.75 + math.sin(a) * .08, .05), (.7 + math.cos(a) * .29, 1.75 + math.sin(a) * .29, .05), .025, .02, 'iron', bev=0)
m.ball(.07, .7, 1.75, .06, 'brass', s=(1, 1, .5))
for y in (.4, 1.7): m.box(.6, .07, .02, .3, y + .03, .05, 'iron', bev=.005)
m.tube([(1.2, 1.2, .04), (1.2, 1.15, .12), (1.2, 1.0, .12), (1.2, .95, .04)], .018, 'iron')

# the lantern box that projects Merlin's greeting. Mounted at origin, faces +Z.
m = Model('lightbox', ground=False)
m.box(.42, .5, .3, 0, -.25, .15, OAKD, bev=.02)
m.box(.5, .06, .38, 0, .25, .17, OAK); m.box(.48, .06, .36, 0, -.31, .17, OAK)
m.box(.3, .3, .1, 0, .31, .15, OAK, taper=(.1, 1))
m.cyl(.17, .06, 0, 0, .28, 'brass', rx=math.pi / 2, seg=20)
m.ball(.13, 0, 0, .33, M('gloss', '#70f0d0', glow=1.2), s=(1, 1, .45))
for i in range(6):
    a = i / 6 * TAU; m.ball(.02, math.cos(a) * .2, math.sin(a) * .2, .31, 'brass', seg=6, rings=4)
m.torus(.05, .012, .23, -.1, .15, 'iron', rz=math.pi / 2, seg=10, tube=4)

# standing stones
for i, (w, h, d, ln) in enumerate([(1.8, 4.2, 1.1, .7), (1.5, 3.2, 1.0, -.4), (2.2, 2.4, 1.3, .3), (1.3, 5.0, 1.0, 1.0)]):
    m = Model(f'menhir{i}', ao=1.2, sharp=70)
    slabstone(m, w, h + .4, d, 0, -.4, 0, seed=20 + i, taper=.35 if i != 2 else .6, lean=(ln, .1), boxy=.55, amp=.16, sub=4, mat=ROCK if i % 2 else ROCK2)
    slabstone(m, .9, .6, .8, w * .55, -.15, .3, seed=30 + i, taper=.6, boxy=.7, sub=2)
    slabstone(m, .6, .4, .5, -w * .5, -.1, -.2, seed=40 + i, taper=.6, boxy=.7, sub=2)
m = Model('trilithon', ao=1.4, sharp=70)
slabstone(m, 1.3, 3.6, 1.1, -1.6, -.4, 0, seed=50, taper=.8, lean=(.2, 0))
slabstone(m, 1.3, 3.6, 1.1, 1.6, -.4, 0, seed=51, taper=.8, lean=(-.25, 0), mat=ROCK2)
slabstone(m, 4.8, 1.0, 1.4, 0, 3.0, 0, seed=52, taper=.9, rz=-.06, boxy=.45)

m = Model('cairn', sharp=70)
y = 0
for i, r in enumerate([.5, .4, .33, .26, .19, .12]):
    m.blob(r, random.uniform(-.03, .03), y + r * .35, 0, M('rock', ['#9a9088', '#80786e', '#a89c8c'][i % 3]), s=(1.2, .5, 1), amp=.12, sub=3, ry=i)
    y += r * .72

# ---------------------------------------------------------------- upright piano, keys toward +Z
m = Model('piano', ao=.5)
PW, PD = M('fine', '#5a3020'), M('fine', '#3e2014')
m.box(1.6, 1.35, .42, 0, .05, -.1, PW, bev=.02)
m.box(1.7, .06, .5, 0, 1.4, -.1, PD, bev=.015)
m.box(1.5, .14, .34, 0, .62, .27, PW)
m.box(1.36, .03, .16, 0, .76, .35, M('gloss', '#f2ead8'), bev=.004)
for i in range(36):
    if i % 7 in (2, 6): continue
    m.box(.022, .02, .1, -.66 + (i + 1) * 1.32 / 36, .79, .32, M('gloss', '#1a1412'), bev=0)
for s in (-1, 1):
    m.box(.08, .2, .36, s * .73, .62, .27, PD)
    m.lathe([(.05, 0), (.06, .08), (.035, .2), (.05, .4), (.035, .55), (.05, .62)], s * .7, 0, .36, PD, seg=10)
    m.box(.1, .08, .5, s * .7, 0, .2, PD)
    m.box(.6, .36, .03, s * .36, .92, .115, PD, bev=.012)
    m.box(.5, .26, .03, s * .36, .97, .125, M('carved', '#6a3a24'), bev=.01)
    m.box(.04, .02, .1, s * .08, .08, .16, 'brass')
m.box(1.3, .45, .03, 0, .12, .115, PD)
m.box(.7, .3, .02, 0, .86, .2, PD, rx=-.3)
m.box(.5, .3, .01, 0, .9, .22, 'paper', rx=-.3, bev=0)
m.box(.6, .05, .34, 0, .48, .85, PD); m.box(.56, .05, .3, 0, .53, .85, M('velvet', '#5a2a6a'), bev=.02)
for sx in (-1, 1):
    for sz in (-1, 1): m.lathe([(.025, 0), (.02, .2), (.03, .35), (.025, .48)], sx * .25, 0, .85 + sz * .12, PD, seg=8)

# ---------------------------------------------------------------- cannon on a carriage, muzzle toward +Z
m = Model('cannon', ao=.6)
IR = M('iron', '#3c3c40')
m.lathe([(0, -.95), (.08, -.93), (.09, -.86), (.05, -.82), (.24, -.78), (.27, -.7), (.27, -.6), (.25, -.58), (.22, .3), (.24, .32), (.24, .38), (.21, .4), (.18, 1.0), (.23, 1.05), (.23, 1.15), (.14, 1.15), (.13, .8), (0, .8)],
        0, .85, 0, IR, seg=20, rx=math.pi / 2 - .08)
m.cyl(.07, .8, -.4, .85, 0, IR, rz=-math.pi / 2, seg=10)
for s in (-1, 1):
    m.extrude([(-.9, .3), (.6, .3), (.6, .85), (-.1, .85), (-.1, .7), (-.5, .7), (-.5, .55), (-.9, .55)], .12, s * .36, 0, 0, OAK, ry=-math.pi / 2, bev=.02)
    for z in (-.6, .4):
        m.cyl(.24, .12, s * .5 - .06, .24, z, OAKD, rz=-math.pi / 2, seg=16)
        m.cyl(.07, .16, s * .5 - .08, .24, z, IR, rz=-math.pi / 2, seg=8)
for z in (-.6, .4): m.box(1.0, .1, .1, 0, .19, z, OAKD)
m.box(.62, .1, 1.4, 0, .3, -.15, OAK)
m.tube([(0, 1.08, -.65), (.05, 1.2, -.75), (.15, 1.18, -.9)], .015, 'rope')

m = Model('cannonballs')
for (x, y, z) in [(-.16, .15, .1), (.16, .15, .1), (0, .15, -.18), (0, .4, 0)]: m.ball(.16, x, y, z, IR, seg=14, rings=10)

# ---------------------------------------------------------------- big chest, body and lid apart
CW, CH, CD = 2.2, 1.0, 1.3
m = Model('bigchest', ao=.6)
for s in (-1, 1):
    m.box(CW, CH, .08, 0, 0, s * CD / 2, M('plank', '#7a4a2a'))
    m.box(.08, CH, CD, s * CW / 2, 0, 0, M('plank', '#7a4a2a'))
    for x in (-.8, 0, .8): m.box(.12, CH, .03, x, 0, s * (CD / 2 + .05), 'iron', bev=.005)
    m.box(CW + .12, .1, .03, 0, CH - .1, s * (CD / 2 + .05), 'iron', bev=.005)
    m.box(CW + .12, .1, .03, 0, 0, s * (CD / 2 + .05), 'iron', bev=.005)
m.box(CW, .08, CD, 0, 0, 0, OAKD)
m.box(.3, .3, .06, 0, CH - .35, CD / 2 + .07, 'gold', bev=.02)
m.blob(.8, 0, .45, 0, 'gold', s=(1.25, .3, .7), amp=.2)
m = Model('biglid', ground=False, ao=.5)  # hinge at origin, lid extends toward +Z
prof = [(math.cos(math.pi * i / 10) * CD / 2 + CD / 2, math.sin(math.pi * i / 10) * .45) for i in range(11)]
m.extrude(prof, CW, 0, 0, 0, M('plank', '#7a4a2a'), ry=-math.pi / 2, bev=.02)
for x in (-.8, 0, .8):
    m.extrude([(math.cos(math.pi * i / 10) * (CD / 2 + .02) + CD / 2, math.sin(math.pi * i / 10) * .47) for i in range(11)], .12, x, 0, 0, 'iron', ry=-math.pi / 2, bev=.005)

# ---------------------------------------------------------------- Merlin's frame drum and gong
m = Model('framedrum', ground=False)
m.lathe([(.34, -.06), (.36, -.06), (.36, .06), (.34, .06), (.34, -.06)], mat=OAK, seg=28)
m.cyl(.355, .01, 0, .055, 0, M('leather', '#d8b888'), seg=28, bev=0)
for k in range(3):
    a = k / 3 * TAU
    m.tube([(math.cos(a + t * 2.4) * (.06 + t * .2), .068, math.sin(a + t * 2.4) * (.06 + t * .2)) for t in [i / 8 for i in range(9)]], .014, M('paint', '#8a3a20'), seg=5, flat=.3)
m.rod((-.34, -.03, 0), (.34, -.03, 0), .015, mat=OAKD)

m = Model('gong', ao=.5)
for s in (-1, 1):
    m.tube([(s * .9, 0, 0), (s * .85, 1, .03), (s * .8, 2.1, 0)], lambda t: .07 - t * .02, OAKD)
    m.box(.14, .1, .8, s * .9, 0, 0, OAKD)
m.tube([(-1.15, 2.15, 0), (0, 2.0, 0), (1.15, 2.15, 0)], .06, OAK)
m.lathe([(0, .06), (.12, .06), (.18, 0), (.55, 0), (.6, -.06), (.58, -.07), (.53, -.02), (0, -.02)], 0, 1.15, 0, 'brass', seg=28, rx=math.pi / 2)
for s in (-1, 1): m.rod((s * .3, 1.65, 0), (s * .4, 2.03, 0), .012, mat='rope')

# wind chimes, hanging from origin
m = Model('chimes', ground=False)
m.rod((0, 0, 0), (0, -.3, 0), .008, mat='rope')
m.cyl(.2, .03, 0, -.33, 0, OAK, seg=14)
for i in range(6):
    a = i / 6 * TAU; L = .3 + i * .06
    m.cyl(.022, L, math.cos(a) * .15, -.4 - L, math.sin(a) * .15, 'brass', seg=8, bev=0)
m.rod((0, -.33, 0), (0, -1.0, 0), .006, mat='rope'); m.box(.12, .14, .01, 0, -1.14, 0, M('paint', '#6a8ac0'))

# casserole of pebbles
m = Model('casserole', ground=False)
m.lathe([(0, 0), (.2, 0), (.26, .12), (.24, .12), (.19, .03), (0, .03)], mat=M('gloss', '#3a6a8a'), seg=18, s=(1.3, 1, 1))
for i in range(14):
    a = i * 2.4; r = .2 * math.sqrt(i / 14)
    m.blob(.05, math.cos(a) * r * 1.3, .1 + (.03 if i < 6 else 0), math.sin(a) * r, M('rock', ['#8a847c', '#a09888', '#6e6860'][i % 3]), s=(1.2, .8, 1), sub=1)

# spellbook on a lectern of twisted root
m = Model('lectern', ao=.4)
for k in range(3):
    a = k / 3 * TAU
    m.tube([(math.cos(a) * .4, 0, math.sin(a) * .4), (math.cos(a + 1) * .1, .5, math.sin(a + 1) * .1), (math.cos(a + 2) * .15, 1.0, math.sin(a + 2) * .15)], lambda t: .07 - t * .03, 'bark')
m.box(.7, .05, .5, 0, 1.0, 0, OAK, rx=.4)

# telescope on a tripod
m = Model('scope', ao=.3)
for k in range(3):
    a = k / 3 * TAU; m.rod((math.cos(a) * .45, 0, math.sin(a) * .45), (0, 1.2, 0), .025, mat=OAK)
with m.at(0, 1.25, 0, rx=-.5):
    m.cyl(.07, 1.0, 0, 0, -.4, 'brass', r2=.1, rx=math.pi / 2); m.cyl(.085, .4, 0, 0, -.1, M('leather', '#6a3020'), r2=.095, rx=math.pi / 2)
    m.cyl(.04, .2, 0, 0, -.6, 'brass', rx=math.pi / 2)

export('wilds')
