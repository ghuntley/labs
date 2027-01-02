"""Small things scattered over the ground and along walls by core/dressing.js.
Each is kept to a few hundred triangles."""
from kit import *

CLAY = S('#a8643c', .8, d=2, v=.12)
BONE = S('#d8ccb0', .6, d=2, v=.1, k='wax')
WAX = S('#efe2c0', .5, k='wax')
FLAME = S('#ffb050', .5, e=5)
TINT = S('#ffffff', .9, t=1, d=2, v=.12)

def M_(name, **k): return Model(name, ao=k.pop('ao', .5), fine=k.pop('fine', False), **k)

def stones():
    m = M_('stones', sharp=50); r = random.Random(1)
    for i in range(5):
        a, d, s = r.uniform(0, 6.3), r.uniform(0, .35), r.uniform(.04, .11)
        m.add(displace(ico(s, 1, (1.2, .65, 1)), s * .25, 12, i, 1), TINT, p=(math.cos(a) * d, s * .25, math.sin(a) * d), r=(0, a, 0))
    return m

def rubble():
    m = M_('rubble', fine=True); r = random.Random(2)
    for i in range(7):
        a, d, s = r.uniform(0, 6.3), r.uniform(0, .45), r.uniform(.08, .2) * (1.3 if i < 2 else 1)
        m.add(box(s * 1.5, s, s * 1.1, s * .15), TINT, p=(math.cos(a) * d, s * .4, math.sin(a) * d), r=(r.uniform(-.3, .3), a, r.uniform(-.3, .3)))
    return m

def twigs():
    m = M_('twigs', ao=0); r = random.Random(3); b = S('#5e4a3a', .95, d=3, v=.2)
    for i in range(4):
        a = r.uniform(0, 3.1); L = r.uniform(.3, .6); o = Vector((r.uniform(-.2, .2), .02 + i * .01, r.uniform(-.2, .2))); d = Vector((math.cos(a), 0, math.sin(a)))
        m.add(tube([o - d * L / 2, o + Vector((0, .02, 0)), o + d * L / 2], [.018, .015, .008], 4, cap=False), b)
        m.add(rod(o, o + (d + Vector((-d.z, .1, d.x)) * .7) * L * .4, .01, 3, .004), b)
    return m

def blades(name, col, n=9, H=.32, seed=4):
    """a clump of solid grass blades"""
    m = M_(name, ao=0); r = random.Random(seed)
    for i in range(n):
        a = r.uniform(0, 6.3); d = Vector((math.cos(a), 0, math.sin(a))); side = Vector((-d.z, 0, d.x)); o = d * r.uniform(0, .08)
        h = H * r.uniform(.6, 1.2); lean = r.uniform(.2, .6) * h; w = .03
        p1 = o + d * lean * .35 + Vector((0, h * .6, 0)); p2 = o + d * lean + Vector((0, h, 0))
        V = [o - side * w, o + side * w, p1 - side * w * .7, p1 + side * w * .7, p2]
        c = tuple(min(1, x * r.uniform(.8, 1.15)) for x in hexc(col))
        for F in ([(0, 1, 3, 2), (2, 3, 4)], [(2, 3, 1, 0), (4, 3, 2)]):
            bm = bmesh.new(); vs = [bm.verts.new(v) for v in V]
            for f in F: bm.faces.new([vs[k] for k in f])
            bm.normal_update(); m.add(bm, S(c, .8, k='thin', v=.1), sharp=89)
    m.meta['sway'] = 1
    return m

def fern():
    m = M_('fern', ao=0); r = random.Random(5)
    for i in range(6):
        a = i * 1.05 + r.uniform(0, .4); d = Vector((math.cos(a), 0, math.sin(a))); side = Vector((-d.z, 0, d.x))
        card(m, (0, 0, 0), side * .35, d * .5 + Vector((0, .4, 0)), '#6a8a40', FROND, (0, -.5, 0), bend=.15 if side.cross(d + Vector((0, .8, 0))).y > 0 else -.15, seg=2)
    return m

def mushrooms():
    m = M_('mushrooms')
    for x, z, s in ((0, 0, 1), (.09, .05, .7), (-.06, .08, .55)):
        m.add(cyl(.018 * s, .1 * s, 6), WAX, p=(x, .05 * s, z)); m.add(lathe([(.06 * s, 0), (.05 * s, .03 * s), (0, .05 * s)], 8), S('#9a5a34', .6, k='wax'), p=(x, .09 * s, z))
    return m

def shards():
    m = M_('shards'); r = random.Random(6)
    for i in range(6):
        a, d = r.uniform(0, 6.3), r.uniform(.05, .3)
        m.add(solid(lathe([(.12, 0), (.16, .08), (.15, .14)], 3, 1.0, cap=False), .012), CLAY, p=(math.cos(a) * d, .03, math.sin(a) * d), r=(1.4, a, 0))
    return m

def bones():
    m = M_('bones'); r = random.Random(7)
    for i in range(3):
        a = r.uniform(0, 3.1); o = Vector((r.uniform(-.2, .2), .03, r.uniform(-.2, .2))); d = Vector((math.cos(a), 0, math.sin(a))) * .2
        m.add(rod(o - d, o + d, .018, 5), BONE)
        for e in (-1, 1): m.add(ico(.032, 1), BONE, p=tuple(o + d * e))
    m.add(ball(.09, 8, 6, (.85, .9, 1.05)), BONE, p=(.25, .08, .15)); m.add(box(.08, .05, .07, .01), BONE, p=(.25, .03, .22))
    for sx in (1, -1): m.add(ico(.022, 1), S('#151210', .9), p=(.25 + sx * .033, .09, .235))
    return m

def sacks():
    m = M_('sacks', sharp=70); c = S('#a08a64', .95, d=4, v=.15)
    for x, y, z, a in ((0, .16, 0, 0), (.1, .16, .5, .3), (.05, .42, .25, 1.2)):
        m.add(displace(ball(.3, 10, 6, (1.3, .6, .85)), .03, 5, int(z * 10), 2), c, p=(x, y, z), r=(0, a, 0))
    return m

def basket():
    m = M_('basket'); w = S('#b08a50', .9, d=6, v=.15)
    m.add(lathe([(.18, 0), (.26, .15), (.3, .32), (.28, .32), (.24, .15), (.16, .03)], 12), w); m.add(torus(.29, .02, 12, 4), w.but(c='#8a6a3a'), p=(0, .32, 0))
    r = random.Random(8)
    for i in range(7): a = i * .9; d = .15 if i else 0; m.add(ico(.08, 1), S('#8a3a1a' if i % 2 else '#c8902a', .5, k='wax'), p=(math.cos(a) * d, .28 + (.06 if not i else 0), math.sin(a) * d))
    return m

def amphorae():
    m = M_('amphorae')
    for x, z, s, c in ((0, 0, 1.2, '#a8643c'), (.45, .2, .9, '#94603e'), (.15, .5, .7, '#b87a4a')):
        m.add(lathe([(.08 * s, 0), (.2 * s, .2 * s), (.22 * s, .45 * s), (.1 * s, .65 * s), (.08 * s, .75 * s), (.11 * s, .8 * s), (.07 * s, .78 * s)], 12), CLAY.but(c=c), p=(x, 0, z))
    return m

def woodpile():
    m = M_('woodpile'); b = S('#5e4a3a', .95, d=3, v=.2); e = S('#b08a5a', .8, d=3)
    for row, n in enumerate((4, 3, 2)):
        for i in range(n):
            z = (i - (n - 1) / 2) * .2; y = .1 + row * .17
            m.add(cyl(.1, 1.0, 7), b, p=(0, y, z), r=(0, 0, PI / 2))
            for sx in (1, -1): m.add(cyl(.085, .01, 7), e, p=(sx * .503, y, z), r=(0, 0, PI / 2))
    return m

def candles():
    m = M_('candles', ao=0)
    m.add(cyl(.16, .02, 10), BRASS, p=(0, .01, 0))
    for x, z, h in ((0, 0, .3), (.08, .05, .2), (-.07, .06, .14), (0, -.09, .22)):
        m.add(cyl(.03, h, 8), WAX, p=(x, h / 2 + .02, z)); m.add(lathe([(0, 0), (.014, .02), (0, .06)], 5), FLAME, p=(x, h + .03, z))
    return m

def books():
    m = M_('books'); r = random.Random(9); y = 0
    for i, c in enumerate(('#6a1a1a', '#2a3a5a', '#4a5a2a', '#7a5a2a')):
        h = r.uniform(.05, .08); mm = M((r.uniform(-.02, .02), y + h / 2, 0), (0, r.uniform(-.4, .4), 0))
        m.add(box(.3, h, .22, .008), S(c, .6, d=1), mm); m.add(box(.29, h * .75, .2), S('#e0d4b4', .9), mm @ M((.012, 0, .015))); y += h
    return m

def scrolls():
    m = M_('scrolls'); p = S('#dccba0', .85, d=4)
    for x, y, z, a in ((0, .05, 0, 0), (0, .05, .11, .05), (0, .05, .22, -.05), (0, .14, .06, .1), (0, .14, .17, 0), (.3, .05, .4, 1.0)):
        mm = M((x, y, z), (0, a, PI / 2)); m.add(cyl(.05, .45, 8), p, mm); m.add(cyl(.053, .03, 8), S('#8a1a1a', .7), mm)
    return m

def coins():
    m = M_('coins', ao=0, fine=False); r = random.Random(10)
    for i in range(14):
        a, d = r.uniform(0, 6.3), r.uniform(0, .3); m.add(cyl(.035, .008, 8), GOLD, p=(math.cos(a) * d, .006 + (.3 - d) * .1, math.sin(a) * d), r=(r.uniform(-.3, .3), 0, r.uniform(-.3, .3)))
    return m

def bench():
    m = M_('bench', seam=.15); w = WOOD.but(k='plank')
    for i in range(3): m.add(box(1.8, .05, .13, .01), w, p=(0, .45, -.14 + i * .14))
    for sx in (1, -1): m.add(box(.12, .43, .38, .02), STONE, p=(sx * .7, .215, 0))
    return m

def bucket():
    m = M_('bucket', seam=.08); m.add(lathe([(.14, 0), (.19, .34), (.17, .34), (.13, .03)], 12), WOOD.but(k='plank'))
    for y, r in ((.08, .155), (.26, .182)): m.add(torus(r, .01, 12, 3), IRON, p=(0, y, 0))
    return m

def urn():
    """a bronze temple vessel"""
    m = M_('urn'); m.add(lathe([(.16, 0), (.16, .04), (.07, .1), (.06, .25), (.24, .4), (.28, .6), (.2, .78), (.24, .86), (.2, .86), (.18, .78)], 16), BRONZE)
    m.add(torus(.28, .02, 16, 4), GOLD, p=(0, .6, 0))
    for sx in (1, -1): m.add(torus(.08, .018, 10, 4), GOLD, p=(sx * .27, .68, 0), r=(PI / 2, 0, 0))
    return m

def tyres():
    m = M_('tyres')
    for i in range(3): m.add(torus(.3, .13, 14, 6), RUBBER if i != 1 else S('#b02a20', .7, d=1), p=(0, .12 + i * .24, 0))
    return m

def cone():
    m = M_('cone'); o = S('#e85a1a', .5, d=1)
    m.add(box(.36, .03, .36, .01), o, p=(0, .015, 0)); m.add(cyl(.13, .5, 10, .03), o, p=(0, .28, 0)); m.add(cyl(.098, .1, 10, .078), S('#f0f0f0', .4), p=(0, .3, 0)); return m

def drum():
    m = M_('drum'); c = S('#ffffff', .5, .5, t=1, d=1, v=.1)
    m.add(cyl(.3, .9, 14, b=.02), c, p=(0, .45, 0))
    for y in (.3, .6): m.add(torus(.3, .015, 14, 3), c, p=(0, y, 0))
    return m

def pallet():
    m = M_('pallet')
    for i in range(5): m.add(box(1.2, .025, .14), WOOD.but(c='#a08058'), p=(0, .13, -.4 + i * .2))
    for x in (-.5, 0, .5): m.add(box(.1, .1, .95), WOOD, p=(x, .06, 0))
    return m

def dice():
    m = M_('dice', fine=False)
    for x, z, a in ((0, 0, .3), (.5, .3, 1.1)):
        mm = M((x, .2, z), (0, a, 0)); m.add(box(.4, .4, .4, .05, 2), S('#efe8d8', .35, k='wax'), mm)
        for px, pz in ((-.1, -.1), (.1, .1), (0, 0), (-.1, .1), (.1, -.1)): m.add(cyl(.035, .01, 6), S('#1a1a1a', .5), mm @ M((px, .2, pz)))
    return m

def mug():
    m = M_('mug'); c = S('#7a4a2a', .4, d=1)
    m.add(lathe([(.3, 0), (.32, .1), (.3, .8), (.26, .8), (.26, .65)], 14), c); m.add(cyl(.26, .02, 14), S('#2a160c', .1), p=(0, .68, 0)); m.add(torus(.2, .05, 10, 5), c, p=(.33, .42, 0), r=(PI / 2, 0, 0)); return m

def cable():
    m = M_('cable', ao=0, sharp=80)
    pts = [(math.cos(t * .5) * (.5 - t * .012) + (max(0, t - 30) * .08), .03 + t * .001, math.sin(t * .5) * (.5 - t * .012)) for t in range(0, 40, 2)]
    m.add(tube(pts, .03, 5), S('#1e2024', .6)); return m

def case():
    """a flight case for the studio"""
    m = M_('case', finish='panel', seam=.5); k = S('#2a2c30', .5, .3, d=1)
    m.add(box(1.0, .6, .6, .02), k, p=(0, .3, 0))
    for y in (.03, .45, .58): m.add(box(1.02, .03, .62), STEEL, p=(0, y, 0))
    for sx in (1, -1): m.add(box(.08, .1, .03), STEEL, p=(sx * .3, .45, .31))
    return m

def debris():
    m = M_('debris', ground=False, finish='panel', seam=.4); r = random.Random(11); g = S('#8c9096', .45, .8, d=1)
    for i in range(5):
        m.add(box(r.uniform(.2, .7), .04, r.uniform(.2, .5)), g if i % 2 else S('#3a3c40', .5, .8, d=1), p=(r.uniform(-1, 1), r.uniform(-.5, .5), r.uniform(-1, 1)), r=(r.uniform(0, 3), r.uniform(0, 3), 0))
    return m

def finial():
    """a gilded pomegranate finial for piers and roofs"""
    m = M_('finial'); g = S('#ffffff', .35, 1, t=1, d=7, v=.05)
    m.add(lathe([(.3, 0), (.3, .12), (.16, .22), (.12, .4), (.26, .55), (.3, .72), (.24, .9), (.1, 1.02), (.16, 1.12), (.08, 1.2), (0, 1.5)], 12), g, sharp=50); return m

ALL = [stones, rubble, twigs, lambda: blades('blades', '#66783a'), lambda: blades('straw', '#9a8458', 8, .26, 9), fern, mushrooms, shards, bones, sacks, basket, amphorae, woodpile,
       candles, books, scrolls, coins, bench, bucket, urn, tyres, cone, drum, pallet, dice, mug, cable, case, debris, finial]
