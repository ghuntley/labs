"""Small scatter pieces for themed dressing. Kept light because many are drawn at once."""
from common import *
from nature import rock, tuft, shroom, rdir, fronds, Canopy
from furniture import basket, BOOKC
from outdoor import bucket, pot, fish
from tabletop import onion, scroll_roll, gift, drumstick, PASTEL, BRIGHT

def cl(name, variants=None, **kw):
    kw.setdefault('lod', False)
    return model('c_' + name, 'clutter', variants, **kw)

def around(M, r): a = M.rnd(0, TAU); d = r * math.sqrt(M.r.random()); return math.cos(a) * d, math.sin(a) * d
def lying(M, x, y, z, ry=None): return M.at(x, y, z, ry=M.rnd(0, TAU) if ry is None else ry)

def paper(M, x, z, w=.21, h=.28, cell='page', y=.004):
    with lying(M, x, y, z): M.grid(lambda u, v: ((u - .5) * w, .012 * (u - .3) ** 2 * 4 + .004 * math.sin(v * 5), (.5 - v) * h), 3, 2, 'pic:' + cell, noao=True)

def wad(M, x, z, r=.04, c='#e8e0cc'): M.blob(r, x, r * .8, z, 'matte:' + c, amp=.35, freq=3, sub=1, crease=20)

def chip(M, x, y, z, r, m='stone_rough'):
    M.blob(r, x, y + r * .4, z, m, sq=(1.2, .7, 1), amp=.3, freq=2, sub=1, crease=25)

def plank(M, x, y, z, L=.8, w=.12, m=WORN, ry=None, tilt=0):
    with M.at(x, y, z, ry=M.rnd(0, TAU) if ry is None else ry, rz=tilt): M.box(L, .03, w, m=m, b=0)

def jug(M, x, y, z, s=1., m=CLAY):
    M.lathe([(0, 0), (.08 * s, 0), (.13 * s, .12 * s), (.11 * s, .22 * s), (.05 * s, .28 * s), (.06 * s, .34 * s), (0, .32 * s)], x, y, z, m, n=10, crease=70)

def jar(M, x, y, z, s=1., c='#8a5a3a'):
    M.lathe([(0, 0), (.07 * s, 0), (.09 * s, .08 * s), (.07 * s, .16 * s), (.06 * s, .18 * s), (0, .18 * s)], x, y, z, 'ceramic:' + c, n=10, crease=70)
    M.cyl(.065 * s, .03 * s, x, y + .17 * s, z, 'canvas:#c8b088', n=8, b=0)

def bottle_down(M, x, z, c='#2e6a3a'):
    with M.at(x, .042, z, ry=M.rnd(0, 6), rx=PI / 2): bottle(M, 0, -.15, 0, .3, c)

def bone(M, x, z, L=.3):
    with lying(M, x, .025, z):
        M.cyl(.015, L, -L / 2, 0, 0, 'matte:#d8ccb0', rz=-PI / 2, n=5)
        for s in (-1, 1):
            for k in (-1, 1): M.ball(.024, s * L / 2, 0, k * .016, 'matte:#d8ccb0', n=5)

def skull(M, x, y, z, ry=0):
    with M.at(x, y, z, ry=ry):
        M.ball(.09, 0, .1, 0, 'matte:#d8ccb0', sq=(.9, .9, 1.05), n=8); M.box(.09, .05, .08, 0, 0, .04, 'matte:#d0c4a8', b=.01)
        for s in (-1, 1): M.ball(.022, s * .035, .1, .08, 'matte:#201810', n=5)

def leafbit(M, x, z, s, c, y=.01):
    a = M.rnd(0, TAU); d = V((math.cos(a), 0, math.sin(a))) * s; t = V((-d.z, 0, d.x)) * .5; o = V((x, y, z))
    M.add([o - d, o + t + V((0, .01, 0)), o + d + V((0, .015, 0)), o - t + V((0, .01, 0))], [(0, 2, 1), (0, 3, 2)], 'matte:' + c, two=True, smooth=False, noao=True)

def twig(M, x, z, L=.5, r=.012):
    with lying(M, x, r, z):
        M.tube([(-L / 2, 0, 0), (0, .01, .03), (L / 2, 0, 0)], [r, r * .8, r * .4], 'bark', n=4); M.tube([(0, .01, .03), (L * .2, .02, .15)], [r * .6, r * .3], 'bark', n=3)

def cushion_(M, x, y, z, c, s=.45): M.cushion(s, .16, s, x, y, z, f'velvet:{c}:t', .9, 4, ry=M.rnd(0, 3))

# ------------------------------------------------------------------ general
@cl('rubble', ['a', 'b', 'bricks'], surface='stone')
def rubble(M, v):
    for i in range(9 if v != 'b' else 5):
        x, z = around(M, .5 if v != 'b' else .3)
        if v == 'bricks': M.box(.22, .07, .1, x, (i // 5) * .07, z, 'matte:' + M.pick(['#9a4a34', '#8a4030', '#a85a40']), ry=M.rnd(0, 3), rz=M.rnd(-.2, .2), b=0)
        else: chip(M, x, 0, z, M.rnd(.05, .16) * (1.4 if v == 'b' else 1), 'stone_rough' if v == 'a' else 'castle_stone')

@cl('planks', ['a', 'b'])
def planks_(M, v):
    for i in range(5):
        if v == 'a': plank(M, M.rnd(-.05, .05), i * .032, M.rnd(-.2, .2), M.rnd(.9, 1.3), .15, PLANK, M.rnd(-.1, .1))
        else: x, z = around(M, .3); plank(M, x, .02 + i * .03, z, M.rnd(.4, .9), .1, WORN, tilt=M.rnd(-.15, .15))

@cl('papers', ['a', 'b', 'wads'], noshadow=1, surface='paper')
def papers(M, v):
    for i in range(6):
        x, z = around(M, .45)
        if v == 'wads' or i == 5: wad(M, x, z)
        else: paper(M, x, z, cell=M.pick(['page', 'letter', 'script'] if v == 'a' else ['news', 'poster1', 'notice', 'wanted']), y=.004 + i * .004)

@cl('bucket', ['a', 'tipped'])
def bucket_(M, v):
    if v == 'a': bucket(M, 0, 0, 0); M.cyl(.14, .01, 0, .22, 0, 'gloss:#3a5a6a', n=10, b=0)
    else:
        with M.at(0, .15, 0, rz=PI / 2 + .12): bucket(M, 0, -.14, 0)

@cl('pots', ['a', 'b', 'broken'], surface='ceramic')
def pots(M, v):
    if v == 'broken':
        for i in range(10):
            x, z = around(M, .3); M.slab([(0, 0), (.08, .01), (.05, .07), (-.01, .05)], .012, x, .005, z, CLAY, ry=M.rnd(0, 6), b=0)
        M.lathe([(0, 0), (.08, 0), (.12, .08), (.11, .08), (0, .02)], m=CLAY, n=10); return
    if v == 'a': jug(M, 0, 0, 0, 1.4); jug(M, .25, 0, .1, 1.); pot(M, -.2, 0, .15, 1.2, CLAY, 1)
    else: jar(M, 0, 0, 0, 1.6); jar(M, .22, 0, .05, 1.2, '#4a6a8a'); jar(M, -.15, 0, .18, 1., '#c8b088'); jar(M, .05, 0, -.22, 1.3, '#5a7a4a')

@cl('firewood')
def firewood(M, v):
    for r in range(3):
        for i in range(5 - r):
            x = (i - (4 - r) / 2) * .15
            M.ext([(0, 0), (.13, 0), (.1, .1), (.03, .12)], .5 + M.rnd(-.05, .05), x - .06, r * .11, M.rnd(-.03, .03), 'wood_light:#b08a58', side='bark', b=0)

@cl('straw', noshadow=1, surface='hay')
def straw(M, v):
    M.blob(.45, 0, 0, 0, 'hay', sq=(1.2, .18, 1), amp=.3, sub=2)
    for i in range(24): x, z = around(M, .7); M.box(.2, .006, .008, x, .005, z, 'matte:#d8b860', ry=M.rnd(0, 3), b=0)

@cl('broom')
def broom(M, v):
    with M.at(rx=-.25):
        M.cyl(.016, 1.3, 0, .3, 0, PINE, n=6); M.lathe([(0, 0), (.14, 0), (.1, .2), (.03, .38), (0, .4)], m='hay', n=10, sc=(1, 1, .6)); M.ring(.06, .01, 0, .3, 0, 'rope', n=8, k=3, sc=(1, 1, .7))

@cl('tools')
def tools(M, v):
    with M.at(-.1, 0, 0, rx=-.22): M.cyl(.018, 1.3, 0, .25, 0, PINE, n=6); M.ext([(-.11, .28), (.11, .28), (.1, .08), (0, 0), (-.1, .08)], .015, m=IRON, b=0)
    with M.at(.2, 0, 0, rx=-.25, rz=.1):
        M.cyl(.018, 1.2, 0, .3, 0, PINE, n=6); M.box(.2, .02, .02, 0, .28, 0, IRON, b=0)
        for i in range(4): M.box(.012, .28, .012, -.09 + i * .06, 0, 0, IRON, b=0)

# ------------------------------------------------------------------ indoors
@cl('cushions', ['a', 'b'], surface='cloth')
def cushions(M, v):
    cs = (RED, '#c89a30', PURPLE) if v == 'a' else (BLUE, '#3a7a6a', '#b86a78')
    cushion_(M, 0, 0, 0, cs[0]); cushion_(M, .4, 0, .15, cs[1], .4); cushion_(M, .05, .14, .02, cs[2], .38)

@cl('pedestal', ['bust', 'urn'], surface='stone')
def pedestal(M, v):
    M.box(.45, .1, .45, m='marble', b=.02); M.box(.34, .9, .34, 0, .1, 0, 'marble', b=.01); M.box(.46, .08, .46, 0, 1.0, 0, 'marble', b=.02)
    if v == 'bust':
        M.lathe([(0, 1.08), (.1, 1.08), (.05, 1.16), (.06, 1.2)], m='marble', n=10); M.ball(.18, 0, 1.28, 0, 'marble', sq=(1.2, .6, .6), n=10)
        M.cyl(.05, .12, 0, 1.34, 0, 'marble', n=8); M.ball(.11, 0, 1.52, .01, 'marble', sq=(.85, 1.1, 1), n=10)
    else: M.lathe([(0, 1.08), (.1, 1.08), (.05, 1.15), (.16, 1.3), (.14, 1.42), (.08, 1.48), (.12, 1.55), (0, 1.52)], m=GOLD, n=12, crease=70)

@cl('plant', ['fern', 'palm', 'flowers'], surface='ceramic')
def plant(M, v):
    M.lathe([(0, 0), (.14, 0), (.2, .32), (.22, .33), (.22, .38), (0, .36)], m=CLAY if v != 'palm' else 'ceramic:#e8e4dc', n=12)
    if v == 'flowers':
        K = Canopy(M, 'broad', '#46682c:t:f', size=.36, dens=2.4, wind=.1, blend=0., lift=.4); K.pad((0, .5, 0), .22, (1, .8, 1)); K.build()
        for i in range(10): d = rdir(M, .8); p = V((0, .5, 0)) + d * .27; blossom(M, p.x, p.y, p.z, .06, ('#e83a5a', '#f4f0f0')[i % 2], 5, d, .1)
        return
    if v == 'fern': fronds(M, (0, .35, 0), 11, .6, .55, 'leaf:fern:#46682c:t:f')
    else: fronds(M, (0, .35, 0), 9, 1.05, .6, 'leaf:palm:#46682c:t:f', rise=1.3)

@cl('books', ['a', 'fallen'], surface='paper')
def books(M, v):
    if v == 'a':
        for k, (x, z, n) in enumerate(((0, 0, 7), (.3, .1, 4))):
            for i in range(n): M.box(.2, .05, .27, x, i * .052, z, 'leather:' + M.pick(BOOKC), ry=M.rnd(-.3, .3), b=0)
        return
    for i in range(7): x, z = around(M, .4); M.box(.18, .045, .25, x, (i % 3) * .03, z, 'leather:' + M.pick(BOOKC), ry=M.rnd(0, 3), rx=M.rnd(-.15, .15), b=0)
    paper(M, .3, -.3); paper(M, -.35, .2)

@cl('scrolls', surface='paper')
def scrolls(M, v):
    basket(M, .18, .3, handle=False)
    for i in range(6): a = i * 1.1; M.cyl(.025, .5, math.cos(a) * .08, .1, math.sin(a) * .08, 'parchment', n=6, rx=math.sin(a) * .25, rz=-math.cos(a) * .25, b=0)
    scroll_roll(M, .35, 0, .1, ry=.5)

@cl('bottles', ['a', 'crate'], surface='glass')
def bottles(M, v):
    cs = ['#2e6a3a', '#4a1020', '#6a3a14']
    if v == 'crate':
        M.box(.5, .2, .36, m=WORN, b=.01)
        for i in range(6): bottle(M, -.15 + (i % 3) * .15, .08, -.08 + (i // 3) * .16, .32, cs[i % 3])
        return
    for i in range(3): bottle(M, i * .12 - .1, 0, (i % 2) * .1, .3, cs[i], i % 2)
    bottle_down(M, .3, .2); bottle_down(M, -.3, .25, cs[2])

@cl('scraps', noshadow=1, surface='food')
def scraps(M, v):
    plate(M, 0, 0, 0, .14, 'wood_light:#8a6040'); drumstick(M, -.08, .03, 0, .8, rz=-1.5)
    with M.at(.3, .045, .1, rz=PI / 2): mug(M, 0, 0, 0, 1, foam=False)
    bone(M, -.25, .2, .15); M.ball(.04, .1, .03, -.25, 'flesh:#c8a060', n=6); loaf(M, -.2, 0, -.2, .6)

@cl('kegs')
def kegs(M, v):
    for s in (-1, 1): M.box(.9, .08, .08, 0, 0, s * .15, ROUGH, b=0)
    barrel(M, -.22, .05, 0, .2, .5, lying=True, cheap=True); barrel(M, .22, .05, 0, .2, .5, lying=True, cheap=True); barrel(M, 0, .4, 0, .2, .5, lying=True, cheap=True)

@cl('toys', surface='wood')
def toys(M, v):
    for i in range(6): x, z = around(M, .3); M.box(.08, .08, .08, x, 0, z, 'satin:' + BRIGHT[i], ry=M.rnd(0, 3), b=.01)
    M.ball(.1, .3, .1, -.2, 'rubber:#d83a3a', n=10); M.ring(.1, .012, .3, .1, -.2, 'rubber:#f8f8f8', n=10, k=3)
    M.cyl(.08, .1, -.3, 0, -.15, 'gloss:#3a6ad0', n=10, b=0)

@cl('laundry', surface='cloth')
def laundry(M, v):
    basket(M, .3, .35, handle=False)
    for i in range(4): M.blob(.14, math.cos(i * 1.6) * .1, .36, math.sin(i * 1.6) * .1, 'linen:' + ('#f0ece4', '#8aa0c0', '#c88a8a', '#e0d0a0')[i], sq=(1, .6, 1), amp=.3, sub=2)

@cl('onions', surface='food')
def onions(M, v):
    sack(M, 0, 0, 0, .7, lying=True)
    for i in range(6): x, z = around(M, .25); onion(M, .4 + x, 0, z, .06, 'flesh:#d8a860' if i % 2 else 'flesh:#a85a6a', shoots=i % 3 == 0)

@cl('sidetable')
def sidetable(M, v):
    M.cyl(.25, .04, 0, .6, 0, DARK, n=14); M.cyl(.03, .6, m=DARK, n=6); M.cyl(.16, .04, m=DARK, n=10)
    pot(M, 0, .64, 0, .8, 'ceramic:#e8e0f0', 2)
    for i in range(5): d = rdir(M, 1.5); p = V((0, .95, 0)) + d * .1; M.rod((0, .95, 0), p + V((0, .08, 0)), .005, 'matte:#3e6a24', n=3); blossom(M, p.x, p.y + .08, p.z, .05, '#e85a8a', 5, d, 0)

# ------------------------------------------------------------------ street and market
@cl('produce', ['apples', 'cabbage', 'melons', 'carrots'], surface='food')
def produce(M, v):
    w, d = .6, .42
    M.box(w, .03, d, m=PINE, b=0)
    for s in (-1, 1):
        for k in range(2): M.box(w, .09, .02, 0, .04 + k * .11, s * d / 2, PINE, b=0); M.box(.02, .09, d, s * w / 2, .04 + k * .11, 0, PINE, b=0)
    c = {'apples': '#c02a1a', 'cabbage': '#7aa850', 'melons': '#d8b040', 'carrots': '#e8701a'}[v]
    M.box(w - .04, .16, d - .04, 0, .03, 0, 'flesh:' + mixc(c, '#000000', .4), b=0)
    r = {'apples': .05, 'cabbage': .09, 'melons': .1, 'carrots': .03}[v]; nx, nz = int(w / (r * 2.1)), int(d / (r * 2.1))
    for i in range(nx):
        for j in range(nz):
            x, z = (i - (nx - 1) / 2) * r * 2.05, (j - (nz - 1) / 2) * r * 2.05
            if v == 'carrots':
                if j % 2 == 0: M.cone(.028, .2, x, .22, z - .1 + .1, 'flesh:' + c, rx=PI / 2 + (i % 2) * .1, n=5)
            else: M.ball(r, x, .22 + M.rnd(0, .03), z, 'flesh:' + mixc(c, '#f0e080', M.rnd(0, .25)), n=6)

@cl('litter', ['a', 'b'], noshadow=1)
def litter(M, v):
    for i in range(5): x, z = around(M, .5); wad(M, x, z, .035, M.pick(['#d8d0b8', '#b8a888', '#c8c0b0']))
    paper(M, .2, .1, cell='news' if v == 'a' else 'poster2'); paper(M, -.3, -.2, .15, .2, 'notice')
    if v == 'a': bottle_down(M, 0, -.3, '#6a3a14')
    else:
        for i in range(3): x, z = around(M, .4); M.ball(.035, x, .03, z, 'flesh:#a8a040', sq=(.7, 1, .7), n=5)

@cl('handcart')
def handcart(M, v):
    with M.at(0, .45, 0, rx=-.12):
        M.box(.7, .04, 1.0, m=PLANK, b=0)
        for s in (-1, 1): M.box(.04, .25, 1.0, s * .35, 0, 0, PLANK, b=0); M.box(.7, .25, .04, 0, 0, s * .5, PLANK, b=0); M.box(.05, .05, .7, s * .3, 0, -.8, ROUGH, b=0); M.box(.05, .5, .05, s * .3, -.5, -.4, ROUGH, b=0)
        sack(M, 0, .04, 0, .8, lying=True, ry=1.5)
    for s in (-1, 1):
        with M.at(s * .42, .28, .2, rz=PI / 2): M.cyl(.28, .05, 0, -.025, 0, OAK, n=12); M.cyl(.06, .1, 0, -.05, 0, IRON, n=6)

@cl('planter', ['box', 'round'])
def planter_(M, v):
    if v == 'box':
        M.box(1.2, .4, .45, m='wood_painted:#4a6a5a:t', b=.02); M.box(1.1, .08, .38, 0, .38, 0, 'leaves:#3a5424', b=.03)
        K = Canopy(M, 'broad', '#4c6a2c:t:f', size=.4, dens=2.2, wind=.1, blend=.3, lift=.5)
        for i in range(4): K.pad((-.42 + i * .28, .46, 0), .2, (1, .6, 1))
        K.build()
        for i in range(14): blossom(M, M.rnd(-.52, .52), .55 + M.rnd(0, .05), M.rnd(-.16, .16), .07, ('#e83a4a', '#f0c040', '#f4f0f0', '#c060d0')[i % 4], 5, (M.rnd(-.3, .3), 1, M.rnd(-.3, .3)), .1)
    else:
        M.lathe([(0, 0), (.3, 0), (.38, .45), (.42, .47), (.42, .55), (0, .53)], m=TRIM, n=12); K = Canopy(M, 'broad', '#4c6a2c:t:f', size=.45, dens=2.4, wind=.1, blend=0., lift=.5); K.pad((0, .62, 0), .36, (1, .6, 1)); K.build()
        for i in range(14): d = rdir(M, 1.); p = V((0, .6, 0)) + V((d.x * .37, d.y * .25, d.z * .37)); blossom(M, p.x, p.y, p.z, .07, ('#f08ab0', '#f4f0f0')[i % 2], 5, d, .1)

@cl('sandwich_board')
def sandwich_board(M, v):
    for s in (1, -1):
        with M.at(ry=0 if s > 0 else PI):
            with M.at(0, 0, .25, rx=-.25): M.box(.6, 1.0, .03, m=OAK, b=.01); M.card(.5, .7, 0, .58, .018, 'pic:menu')

@cl('sacks', surface='cloth')
def sacks(M, v):
    sack(M, 0, 0, 0, .9); sack(M, .45, 0, .1, .8, 'canvas:#b8a888'); sack(M, .2, 0, .5, .8, lying=True, ry=.4)

@cl('crates')
def crates(M, v):
    crate(M, .6, .6, .6, diag=False); crate(M, .45, .45, .45, .05, .6, 0, ry=.4, diag=False); crate(M, .5, .4, .5, .62, 0, .1, ry=-.2, diag=False)

# ------------------------------------------------------------------ water and ships
@cl('net', surface='cloth')
def net(M, v):
    M.blob(.5, 0, .05, 0, 'canvas:#6a6450', sq=(1.2, .35, 1), amp=.35, sub=2)
    for i in range(6):
        a = i * .5; M.tube([(math.cos(a + t) * .6 * (1 - abs(t) * .3), .25 * math.cos(t * 1.4) + .02, math.sin(a) * .5 * t * 1.2 + math.cos(a) * .1) for t in (-1, -.5, 0, .5, 1)], .012, 'rope:#a89878', n=3, res=6)
    for i in range(5): a = i * 1.3; M.ball(.06, math.cos(a) * .5, .08, math.sin(a) * .42, 'satin:#d86a2a' if i % 2 else 'matte:#c8a878', n=6)

@cl('trap')
def trap(M, v):
    for k, (x, y) in enumerate(((0, 0), (.05, .36))):
        with M.at(x, y, 0, ry=k * .4):
            M.box(.7, .03, .45, m=WORN, b=0)
            for i in range(4):
                with M.at(-.33 + i * .22, .02, 0, ry=PI / 2): M.tube([(math.cos(a) * .22, math.sin(a) * .32, 0) for a in [j / 6 * PI for j in range(7)]], .014, ROUGH, n=3)
            for j in range(1, 6): a = j / 6 * PI; M.box(.7, .015, .04, 0, .02 + math.sin(a) * .32, math.cos(a) * .22, WORN, rx=PI / 2 - a, b=0)

@cl('oars')
def oars(M, v):
    for i in range(2):
        with M.at(i * .2 - .1, .03, 0, ry=i * .25): M.rod((0, 0, -1), (0, 0, .6), .022, PINE, n=5); M.box(.15, .02, .5, 0, -.01, .8, PINE, b=0)

@cl('cannonballs', surface='metal')
def cannonballs(M, v):
    r = .09; m = 'iron:#2a2a2e'
    for i in range(3):
        for j in range(3): M.ball(r, (i - 1) * r * 2, r, (j - 1) * r * 2, m, n=8)
    for i in range(4): M.ball(r, (i % 2 - .5) * r * 2, r * 2.4, (i // 2 - .5) * r * 2, m, n=8)
    M.ball(r, 0, r * 3.8, 0, m, n=8)

@cl('capstan')
def capstan(M, v):
    M.lathe([(0, 0), (.4, 0), (.4, .08), (.28, .15), (.25, .5), (.35, .6), (.35, .75), (0, .78)], m=OAK, n=10)
    for i in range(3): M.ring(.27, .03, 0, .22 + i * .07, 0, 'rope', n=10, k=4)
    for i in range(3): M.box(1.8, .06, .06, 0, .64, 0, PINE, ry=i * PI / 3, b=0)

@cl('shells', ['a', 'star'], noshadow=1)
def shells(M, v):
    for i in range(6):
        x, z = around(M, .4); M.lathe([(0, 0), (.04, 0), (.03, .02), (0, .03)], x, 0, z, 'satin:' + M.pick(['#f0d8c8', '#e8b8a0', '#f8f0e8', '#d8c0d8']), n=7, sc=(1, 1, .8))
    if v == 'star':
        for x, z, c in ((0, 0, '#e8703a'), (.3, .2, '#c84a6a')): M.slab(star(.12, .35), .025, x, 0, z, 'satin:' + c, ry=x * 9, b=.01)

@cl('driftwood', ['a', 'b'])
def driftwood(M, v):
    m = 'bark:#a89c8c'
    M.tube([(-.8, .08, 0), (-.3, .1, .08), (.3, .08, -.05), (.8, .06, .05)], [.1, .09, .07, .04] if v == 'a' else [.06, .07, .06, .03], m, n=7, res=8)
    M.tube([(.1, .09, 0), (.4, .2, .3), (.6, .22, .5)], [.04, .03, .01], m, n=5, res=4)
    if v == 'b': M.tube([(-.4, .09, .05), (-.7, .3, -.2), (-.8, .5, -.25)], [.04, .025, .01], m, n=5, res=4)

@cl('seaweed', noshadow=1)
def seaweed(M, v):
    for i in range(8):
        x, z = around(M, .3); a = M.rnd(0, 6)
        M.tube([(x + math.cos(a + t * 2) * t * .5, .015 + .02 * math.sin(t * 9), z + math.sin(a + t * 2) * t * .5) for t in (0, .25, .5, .75, 1)], .03, 'satin:' + M.pick(['#4a5a24', '#5a4a20', '#3a5a2a']), n=4, flat=.3)

@cl('wreck')
def wreck(M, v):
    for i in range(4):
        with M.at(-.6 + i * .4, -.1, 0, ry=PI / 2, rz=.2): M.tube([(math.sin(a) * .9, .9 - math.cos(a) * .9, 0) for a in [j / 6 * 1.4 for j in range(7 - i)]], .04, WORN, n=4)
    for i in range(3): M.box(1.6 - i * .3, .03, .16, -.1 * i, .02 + i * i * .06, .2 + i * .22, WORN, rx=-i * .4, b=0)

# ------------------------------------------------------------------ wilds
@cl('twigs', ['a', 'b'], noshadow=1)
def twigs(M, v):
    for i in range(5 if v == 'a' else 3): x, z = around(M, .4); twig(M, x, z, M.rnd(.4, .9), M.rnd(.01, .025))

@cl('leafpile', ['autumn', 'green'], noshadow=1, surface='leaves')
def leafpile(M, v):
    cs = ['#a8502a', '#b87830', '#b89a40', '#7a4028'] if v == 'autumn' else ['#56662c', '#6e7034', '#7e6c38']
    for i in range(40): x, z = around(M, .6); leafbit(M, x, z, M.rnd(.05, .08), M.pick(cs), .01 + max(0, .08 - math.hypot(x, z) * .15))

@cl('pebbles', ['a', 'b'], noshadow=1, surface='stone')
def pebbles(M, v):
    for i in range(8): x, z = around(M, .45); r = M.rnd(.03, .1); M.ball(r, x, r * .3, z, 'rock' if v == 'a' else 'matte:' + M.pick(['#8a847c', '#a09888', '#706a64']), sq=(1.2, .6, 1), n=6)

@cl('pinecones', noshadow=1)
def pinecones(M, v):
    for i in range(5):
        x, z = around(M, .35)
        with M.at(x, .035, z, ry=M.rnd(0, 6), rx=PI / 2): M.lathe([(0, -.05), (.03, -.03), (.035, 0), (.02, .04), (0, .06)], m='matte:#6a4a2a', n=6, wob=lambda a, h, r: r * (1 + .2 * math.sin(a * 3 + h * 90)))

@cl('branch')
def branch(M, v):
    M.tube([(-1, .08, 0), (-.3, .1, .1), (.4, .08, 0), (1, .05, .15)], [.08, .07, .05, .02], 'bark', n=6, res=6)
    for x, s in ((-.3, 1), (.2, -1), (.5, 1)): M.tube([(x, .09, .05), (x + .3, .2, s * .35), (x + .5, .25, s * .55)], [.035, .02, .008], 'bark', n=4)

@cl('weeds', ['a', 'dry', 'clover'], noshadow=1)
def weeds(M, v):
    for i in range(3):
        x, z = around(M, .25)
        if v == 'clover': M.leafcard((x, .06, z), (M.rnd(-.3, .3), 1, .1), .4, 'leaf:broad:#46602c:t', wind=.2, ao=.2)
        else: tuft(M, x, 0, z, .5, M.rnd(.3, .55), 'leaf:grass:' + ('#56702e' if v == 'a' else '#a09050') + ':t', 2, .6)

@cl('roots')
def roots(M, v):
    for i in range(4):
        a = i * 1.6 + M.rnd(0, .5); d = V((math.cos(a), 0, math.sin(a)))
        M.tube([d * .1 + V((0, -.05, 0)), d * .4 + V((0, .25, 0)), d * .8 + V((0, .15, 0)), d * 1.1 + V((0, -.05, 0))], [.07, .06, .04, .03], 'bark:#5a4a3c', n=5, res=6)

@cl('shrooms_big')
def shrooms_big(M, v):
    shroom(M, 0, 0, .5, .3, '#8a5a8a', True); shroom(M, .35, .15, .3, .18, '#a86a5a', False)

# ------------------------------------------------------------------ dungeon and camp
@cl('bones', ['a', 'skull'], surface='stone')
def bones(M, v):
    for i in range(5): x, z = around(M, .35); bone(M, x, z, M.rnd(.2, .4))
    if v == 'skull': skull(M, 0, 0, 0, .4)

@cl('chains', surface='metal')
def chains(M, v):
    for i in range(22):
        t = i / 22; a = t * 11; r = .1 + t * .25
        M.ring(.03, .009, math.cos(a) * r, .015 + (i % 2) * .01, math.sin(a) * r, IRON, n=6, k=3, rx=(i % 2) * 1.2, ry=-a)
    M.ring(.07, .015, .45, .02, .1, IRON, n=10, k=4)

@cl('bedroll', ['a', 'rolled'], surface='cloth')
def bedroll(M, v):
    if v == 'rolled':
        M.cyl(.14, .7, -.35, .14, 0, 'linen:#7a4a3a:t', rz=-PI / 2, n=10)
        for x in (-.2, .2): M.ring(.145, .012, x, .14, 0, 'leather', rz=PI / 2, n=10, k=3)
        return
    M.cushion(.75, .08, 1.8, m='linen:#6a5a3a:t', puff=.3, n=4); M.cushion(.7, .08, 1.1, 0, .05, .3, 'linen:#8a3a30', .4, 4); M.cushion(.45, .12, .28, 0, .06, -.7, 'linen:#d8d0c0', .8, 3)

@cl('pack', surface='cloth')
def pack(M, v):
    M.cushion(.4, .5, .26, m='canvas:#7a6a48', puff=.6, n=4); M.cushion(.42, .16, .3, 0, .4, .02, 'leather:#6a4028', .5, 3); M.cushion(.24, .18, .1, 0, .1, .15, 'canvas:#6a5a3a', .6, 3)
    M.cyl(.09, .5, -.25, .62, 0, 'linen:#8a3a30:t', rz=-PI / 2, n=8)

@cl('cookpot', surface='metal')
def cookpot(M, v):
    M.lathe([(0, 0), (.14, 0), (.17, .1), (.16, .2), (.15, .2), (0, .05)], m=IRON, n=12); M.tube([(-.16, .18, 0), (0, .36, 0), (.16, .18, 0)], .008, IRON, n=3, res=6)
    M.cyl(.1, .02, .3, 0, .1, 'steel:#8a8a90', n=10, b=0); M.box(.14, .015, .03, .45, .01, .1, IRON, b=0)

# ------------------------------------------------------------------ school, stage, garden
@cl('satchel', surface='cloth')
def satchel(M, v):
    M.cushion(.38, .3, .14, m='leather:#7a4a28', puff=.4, n=4); M.box(.38, .16, .03, 0, .15, .07, 'leather:#6a3c20', b=.01); M.box(.05, .05, .02, 0, .15, .09, BRASS, b=0)
    M.box(.2, .05, .26, .35, 0, .05, 'leather:' + BLUE, ry=.5, b=0); M.ball(.04, .35, .09, .05, 'flesh:#c8201a', n=6)

@cl('pennants')
def pennants(M, v):
    bucket(M, 0, 0, 0, 1.1)
    for i in range(5):
        a = i * 1.3
        with M.at(math.cos(a) * .06, .05, math.sin(a) * .06, ry=a, rz=.2):
            M.cyl(.01, .9, m=PINE, n=4); M.add([(0, .9, 0), (0, .7, 0), (.35, .8, 0)], [(0, 1, 2)], 'linen:' + ('#8a1a2a', '#e0b040')[i % 2], two=True)

@cl('ball', surface='rubber')
def ball(M, v):
    M.ball(.14, 0, .14, 0, 'leather:#8a4a28', n=10); M.ring(.14, .008, 0, .14, 0, 'leather:#4a2a18', n=10, k=3); M.ring(.14, .008, 0, .14, 0, 'leather:#4a2a18', n=10, k=3, rx=PI / 2)

@cl('trunk')
def trunk(M, v):
    M.box(.9, .5, .5, m='leather:#3a4a5a:t', b=.03)
    for x in (-.3, .3): M.box(.06, .51, .51, x, -.005, 0, 'leather:#6a4028', b=0)
    for sx in (-1, 1):
        for y in (0, .44):
            for sz in (-1, 1): M.box(.07, .07, .07, sx * .42, y, sz * .22, BRASS, b=0)
    M.box(.08, .1, .02, 0, .3, .255, BRASS, b=0)

@cl('sandbags', surface='cloth')
def sandbags(M, v):
    for i, (x, y) in enumerate(((-.25, 0), (.25, 0), (0, .16))): M.cushion(.48, .18, .3, x, y, 0, 'canvas:#a89878', .8, 4, ry=i * .1)
    M.tube([(.1, .3, 0), (.3, .5, 0), (.35, 1.2, 0)], .015, 'rope', n=4)

@cl('flat')
def stageflat(M, v):
    """Painted scenery flat leaning back."""
    with M.at(rx=-.15):
        M.box(1.4, 2.2, .04, m=PINE, b=0); M.card(1.36, 2.16, 0, 1.1, .022, 'pic:landscape')
        for y in (.3, 1.1, 1.9): M.box(1.4, .07, .03, 0, y, -.035, PINE, b=0)
    M.beam((.4, 1.2, -.2), (.4, 0, -.8), .05, .05, PINE, b=0)

@cl('costumes', surface='cloth')
def costumes(M, v):
    for s in (-1, 1): M.cyl(.02, 1.7, s * .7, 0, 0, BRASS, n=6); M.box(.05, .04, .5, s * .7, 0, 0, BRASS, b=0)
    M.rod((-.7, 1.68, 0), (.7, 1.68, 0), .018, BRASS, n=6)
    for i in range(7): M.cushion(.14, .8 + (i % 3) * .2, .45, -.54 + i * .18, .85 - (i % 3) * .2, 0, 'velvet:' + (RED, BLUE, '#c89a30', GREEN, PURPLE, '#d87a9a', '#e8e0d0')[i], .6, 3)

@cl('paint')
def paint(M, v):
    for i, c in enumerate(('#c83a2a', '#3a6ac8', '#e8c030')):
        x, z = i * .25 - .25, (i % 2) * .15
        M.cyl(.1, .2, x, 0, z, 'steel:#9a9aa0', n=10, b=0); M.cyl(.09, .01, x, .2, z, 'gloss:' + c, n=10, b=0); M.cyl(.16, .004, x + .05, 0, z + .12, 'gloss:' + c, n=8, b=0)
    M.box(.04, .02, .25, .1, .21, .15, PINE, ry=.6, b=0)

@cl('roses', noshadow=1)
def roses(M, v):
    for i in range(4):
        x, z = around(M, .4)
        with lying(M, x, .03, z): M.rod((-.15, 0, 0), (.15, 0, 0), .006, 'matte:#3e6a24', n=3); M.ball(.04, .17, .01, 0, 'satin:#c01830', n=6)
    for i in range(16): x, z = around(M, .6); leafbit(M, x, z, .025, '#d02a40')

@cl('confetti', noshadow=1)
def confetti(M, v):
    for i in range(50): x, z = around(M, .7); M.box(.03, .003, .02, x, .004, z, 'matte:' + BRIGHT[i % 7], ry=M.rnd(0, 3), b=0)

@cl('wateringcan', surface='metal')
def wateringcan(M, v):
    m = 'gloss:#4a7a6a:t'
    M.cyl(.13, .26, m=m, n=12); M.rod((.1, .06, 0), (.34, .3, 0), .025, m, r2=.015, n=6); M.rod((.33, .29, 0), (.38, .34, 0), .02, BRASS, r2=.05, n=8)
    M.tube([(-.12, .22, 0), (-.22, .2, 0), (-.22, .08, 0), (-.12, .06, 0)], .012, m, n=4, res=6)
    pot(M, -.1, 0, .35, .8, CLAY); pot(M, .15, 0, .38, .6, CLAY)

@cl('birdbath', surface='stone')
def birdbath(M, v):
    M.lathe([(0, 0), (.25, 0), (.22, .08), (.1, .15), (.08, .6), (.14, .7), (.4, .82), (.42, .9), (.36, .9), (0, .82)], m=TRIM, n=14); M.cyl(.36, .01, 0, .86, 0, 'gloss:#4a8aa0', n=14, b=0)

@cl('gnome', surface='ceramic')
def gnome(M, v):
    M.lathe([(0, 0), (.1, 0), (.11, .1), (.08, .22), (0, .25)], m='gloss:#3a5aa0:t', n=10, crease=80); M.ball(.07, 0, .28, 0, 'flesh:#f0c0a0', n=8)
    M.cone(.07, .14, 0, .27, .03, 'satin:#f8f8f8', rx=PI - .2, n=8); M.cone(.08, .2, 0, .31, 0, 'gloss:#c82a2a', n=10)

@cl('gifts', surface='paper')
def gifts(M, v): gift(M, .3, .25, .3, c=PASTEL[0], rib='#ffffff'); gift(M, .22, .2, .22, .32, 0, .1, PASTEL[1], '#ffffff', .5)

@cl('lumber')
def lumber(M, v):
    for x in (-.6, .6): M.box(.1, .08, .8, x, 0, 0, ROUGH, b=0)
    for r in range(3):
        for i in range(4): M.box(1.8 + M.rnd(-.1, .1), .05, .16, M.rnd(-.05, .05), .08 + r * .055, -.27 + i * .18, PINE, b=0)
