"""Shared clutter for every act 2 set: scanned workshop goods and crafted stores. Place with craft.put()."""
from craft import *
from scans import scan, dims

# name: (source, height or None, longest side or None, tris, turn)
SCANS = {
    'barrel': ('wine_barrel_01', 1.0, None, 320, 0),
    'chest': ('wooden_crate_01', None, 1.1, 360, 0),
    'longbox': ('wooden_crate_02', None, 1.3, 360, 90),
    'pail': ('wooden_bucket_01', .55, None, 300, 0),
    'washtub': ('wooden_bucket_02', None, .8, 300, 0),
    'basket': ('wicker_basket_02', None, .55, 420, 0),
    'steps': ('wooden_ladder', 1.6, None, 500, 0),
    'strongbox': ('treasure_chest', None, 1.1, 1100, 0),
    'shelving': ('wooden_bookshelf_worn', 2.2, None, 700, 0),
    'trestle': ('wooden_table_02', .9, None, 200, 0),
    'spinner': ('spinning_wheel_01', 1.1, None, 2200, 90),
    'stockpot': ('brass_pot_01', .4, None, 320, 0),
    'crockpot': ('ceramic_pot', None, .6, 320, 0),
    'stool': ('wooden_stool_02', .45, None, 260, 0),
    'pan': ('brass_pot_02', None, .45, 260, 0),
    'ewer': ('brass_vase_03', .4, None, 320, 0),
    'axe': ('wooden_axe', .8, None, 220, 0),
    'saw': ('handsaw_wood', None, .7, 220, 0),
    'can': ('watering_can_metal_01', None, .6, 400, 0),
    'flowerpot': ('planter_pot_clay', .3, None, 220, 0),
    'bowl': ('wooden_bowl_02', None, .3, 180, 0),
    'hammer': ('cross_pein_hammer', .35, None, 160, 0),
    'platter': ('carved_wooden_plate', None, .35, 160, 0),
    'lampbox': ('wooden_lantern_01', .5, None, 400, 0),
}


def build(B):
    for k, (src, h, size, tris, turn) in SCANS.items():
        m = B.model(k, ao=.3, ground=0); scan(m, src, h=h, size=size, tris=tris, ry=turn, shade=.7)
    m = B.model('crate', ao=.4); crate2(m, 1, seed=1, mark='st0')
    m = B.model('crate_lo', ao=.4); crate2(m, 1, seed=1, mark='st2', lo=True)
    m = B.model('crate_b', ao=.4); crate2(m, 1.3, .8, .8, '#7a5a3c', 'st1', 2)
    m = B.model('crate_c', ao=.4); crate2(m, .7, seed=3, col='#96744e', mark='st2')
    m = B.model('keg', ao=.4); keg(m)
    m = B.model('keg_s', ao=.3); keg(m, .28, .65, '#8a6040', 12, 2)
    m = B.model('keg_lie', ao=.4)
    with m.at(-.5, .45, 0, rz=-90): keg(m); m.use('hewn', '#6a4a30'); m.lathe([(0, .03), (.33, .03)], n=14)
    m.use(*OAK)
    for x in (-.3, .3): m.box(x, 0, 0, .1, .16, .7, bev=0, skip='y')
    m = B.model('sack', ao=.3); sack2(m, 1, seed=1)
    m = B.model('sack_lie', ao=.3); sack2(m, 1, '#94805e', True, 2)
    m = B.model('sacks', ao=.4)
    for i, (x, y, z, a) in enumerate(((-.27, 0, 0, 90), (.27, 0, .03, 85), (0, .26, -.25, 5), (.02, .26, .27, -6), (0, .52, 0, 70))):
        with m.at(x, y, z, a): bolster(m, .95, .3, .52, ['#a08a68', '#94805e', '#a8946e'][i % 3])
    m = B.model('pallet', ao=.3); pallet(m)
    for k, c in enumerate(('#8a6a4a', '#6a7468', '#a08868')):
        m = B.model(f'crock{k}', ao=.2); crock(m, 0, 0, 0, (.5, .38, .65)[k], c, k)
    m = B.model('coil', ao=0); coil(m, 0, 0, 0)
    m = B.model('planks', ao=.3); r = random.Random(4)
    for i in range(9):
        m.use('hewn', mulc('#8a6a48', r.uniform(.8, 1.15))); m.box(r.uniform(-.1, .1), (i // 3) * .06, (i % 3 - 1) * .27, 2.4 + r.uniform(-.3, .3), .055, .25, bev=0, ry=r.uniform(-3, 3), skip='y')
    m = B.model('bottles', ao=.2); crate2(m, .7, .3, .45, '#7a5a3c', seed=5, lid=False)
    for i in range(4):
        for j in range(2): vial(m, -.24 + i * .16, .2, -.1 + j * .2, .32, POTC[(i + j * 3) % 8], 1)
    m = B.model('handcart', ao=.5)
    m.use(*OAK2); plank_deck(m, -.6, -.9, .6, .9, .62, .24, .06, 'z')
    m.use(*OAK)
    for s in (-1, 1):
        hewn(m, (s * .5, .52, -1), (s * .45, .7, 2.0), .08, .1, wob=0)
        m.box(s * .6, .62, 0, .05, .3, 1.8, bev=0); m.box(0, .62, s * .9, 1.2, .3, .05, bev=0)
        post_(m, s * .5, .7, 0, .5, .08, wob=0)
        with m.at(s * .72, .5, -.2, 90): wheel(m, .5, .08, 10, OAK2)
    m.use(*IRON); m.rod((-.75, .5, -.2), (.75, .5, -.2), .04, 6)
    m = B.model('broom', ao=0)
    with m.at(rx=-14):
        m.use(*OAK2); m.rod((0, .3, 0), (0, 1.6, 0), .018, 5)
        m.use('hay'); m.lathe([(.16, 0), (.12, .2), (.04, .42), (0, .45)], n=8, sc=(1, 1, .6), cols=[.8, 1, .8, .8])
