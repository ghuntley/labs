"""Scanned rock, scrub and weathered timber for the dry lake. blender -b --python tests/the-hangover/homecoming/lakebed_models.py"""
import os, sys, math, random
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'afternoon'))
import pack
from model import Model, S, PI, TAU
from mathutils import Vector, noise

pack.start()
R = random.Random(20)
G = dict(sat=.7, gain=1.05)

# ---- rock
for name, src, n, size in (('boulder0', 'namaqualand_boulder_02', 2400, 2.6), ('boulder1', 'namaqualand_boulder_03', 2400, 2.6), ('boulder2', 'namaqualand_boulder_05', 1200, 1.4)):
    o = pack.scan(name, src, tris=n, tex=512, grade=G, kind='stone', size=size, move=(0, -.12, 0)); pack.lod(o, n // 4)
for i, p in enumerate('abc'):
    pack.scan(f'stone{i}', 'namaqualand_rocks_01', only='_' + p, tris=160, tex=256, grade=G, kind='stone', size=.3, move=(0, -.03, 0), nor=False)
for i, p in enumerate('ab'):
    pack.scan(f'peb{i}', 'namaqualand_stones_01', only='_' + p, tris=60, tex=128, grade=G, kind='stone', size=.12, move=(0, -.015, 0), nor=False, orm=False)
pack.scan('branch', 'dry_branches_medium_01', only='_a', tris=500, tex=256, grade=dict(sat=.6), kind='bark', size=1.1)

# ---- weathered timber
WOOD = pack.tiled('timber', 'rough_wood', 1.2, to='#7a6a58', rough=.9, kind='wood', contrast=1.4, bump=1.3)
RUST = pack.plain('rust', '#4a3a30', .8, .6)
CERAM = pack.plain('ceram', '#8a6a50', .25)


def post(name, seed, h=1.35, r=.07):
    q = random.Random(seed); m = Model(name); lean = (q.uniform(-.08, .08), q.uniform(-.08, .08)); n = 7
    pts = [(lean[0] * t * t, h * t - .1, lean[1] * t * t) for t in (0, .25, .5, .75, .93, 1)]
    m.tube(WOOD, pts, r, seg=n, radii=[r * q.uniform(.9, 1.1) for _ in range(5)] + [r * .6])
    for y in (.55, 1.0):
        t = y / h; m.lathe(RUST, [(r * 1.08, y), (r * 1.12, y + .01), (r * 1.08, y + .02)], lean[0] * t * t, 0, lean[1] * t * t, seg=n)
    return pack.done(m.build(), reach=.2)


for i in range(3): post(f'post{i}', i, 1.25 + i * .12, .065 + i * .01)


def pole():
    m = Model('pole'); h = 10
    m.tube(WOOD, [(0, -.2, 0), (.02, 3, 0), (0, 6.5, .03), (-.02, h, 0)], .16, seg=10, radii=[.17, .155, .14, .12])
    for y, w in ((h - 1.0, 2.6), (h - 2.0, 1.8)):
        m.box(WOOD, 0, y, .17, w, .12, .1, .012)
        for s in (-1, 1): m.tube(RUST, [(0, y - .6, .16), (s * w * .28, y + .02, .2)], .015, seg=4)
        for x in ((-1.2, -.5, .5, 1.2) if w > 2 else (-.8, .8)):
            m.lathe(CERAM, [(.02, 0), (.06, .03), (.03, .07), (.055, .1), (.03, .14), (.04, .18), (0, .22)], x, y + .12, .17, seg=8)
    m.cyl(pack.plain('can', '#7c8080', .5, .6), .45, h - 3.6, 0, .28, .8, seg=12); m.box(RUST, .2, h - 3.3, 0, .3, .06, .1, 0)
    return pack.done(m.build(), reach=.5)


pole()

# ---- scrub built from photographic cards
LEAF = pack.foliage('scrub', 'homecoming/lakebed/scrub.webp', 1024, sway=.5, scatter=.3, trans=.3, scatterColor='#e0d0a0')
TWIG = pack.plain('twig', '#5a4c3e', .9)


def bush(name, i, w, h, n=5, lo=False):
    m = Model(name); uv = pack.cell(i, 2, 2); q = random.Random(i * 7 + n)
    k = 3 if lo else n
    for j in range(k):
        a = j / k * PI + q.uniform(-.2, .2); side = (math.cos(a), 0, math.sin(a)); t = q.uniform(-.25, .25)
        up = (-math.sin(a) * t, 1, math.cos(a) * t); s = q.uniform(.8, 1.05)
        pack.card(m, LEAF, uv, (q.uniform(-.08, .08) * w, -.04, q.uniform(-.08, .08) * w), up, side, w * s, h * s, bend=0 if lo else .12, n=1 if lo else 3, flip=j % 2)
    if not lo:
        for j in range(4):  # smaller sprays leaning out give it depth from above
            a = j / 4 * TAU + q.random(); o = Vector((math.cos(a), 0, math.sin(a)))
            pack.card(m, LEAF, uv, o * w * .12, o * .7 + Vector((0, 1, 0)), (-o.z, 0, o.x), w * .6, h * .65, bend=.15, n=2, flip=j % 2)
        if i != 3:
            for j in range(5):
                a = q.random() * TAU; m.tube(TWIG, [(0, 0, 0), (math.cos(a) * w * .1, h * .25, math.sin(a) * w * .1), (math.cos(a) * w * .25, h * .5, math.sin(a) * w * .25)], .012, seg=3, caps=False, radii=[.018, .012, .005])
    o = m.build(); pack.crown(o, (0, h * .3, 0), (w * .5, h * .6, w * .5), k=.9, lift=.5, dark=.6, only=[LEAF])
    return pack.keep(o)


for i, (w, h) in enumerate(((1.7, 1.5), (1.4, 1.2), (1.3, 1.1), (.9, .8))):
    bush(f'bush{i}', i, w, h); bush(f'bush{i}_lo', i, w, h, lo=True)

pack.export('homecoming/lakebed.glb', 80)
