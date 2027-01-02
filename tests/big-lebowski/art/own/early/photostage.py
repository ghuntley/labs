"""Backdrops for the in-game photographs (see tests/big-lebowski/early/photos.mjs). Not shipped.
blender -b --python own/early/photostage.py   (writes the temporary set early_stage; delete it afterwards)
The farm lies north of the origin, the county fair to the south and a civic portico to the east."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from furn import *
import lakit as LA

s = land('early_stage', 400, (-150, -150, 150, 150), ('lawn', 'drygrass', 'soil', 'gravel'), 11, 129, grass=.7, nodress=1, hills=0)
s.shape(lambda x, z: (fbm(x, z, .01, 2, 3) - .5) * 1.5 * sstep(40, 150, np.hypot(x, z)))
r = s.rng
s.paint('drygrass', sstep(-40, -60, s.Z))
s.paint('soil', sstep(-40, -60, s.Z) * sstep(.45, .6, fbm(s.X, s.Z, .05, 3, 9)))
s.paint('gravel', (1 - sstep(1.5, 2.5, np.abs(s.X - 4 - (s.Z + 60) * .15))) * sstep(-50, -60, s.Z) * (1 - sstep(-110, -115, s.Z)))
s.paint('drygrass', np.maximum(sstep(-40, -60, s.Z), sstep(50, 60, s.Z) * sstep(.4, .6, fbm(s.X, s.Z, .08, 3, 4))))

def put(name, x, z, ry=0):
    with s.on(x, z, ry): PR.P[name][0](s)


RED, WHITE = ('siding', '#7a2e24'), '#d8d4c8'


def barn(W=10, D=14, H=4.5):
    s.m(*RED); bx(s, -W / 2, -.5, -D / 2, W / 2, H, D / 2, skip='td')
    prof = [(-W / 2, H), (-W / 2 + 1.6, H + 3), (0, H + 4.4), (W / 2 - 1.6, H + 3), (W / 2, H)]
    s.extrude(prof, -D / 2, D / 2)
    s.m('early_corrugated', '#8a8a88')
    for (a, b), (c, d) in zip(prof, prof[1:]):
        q = [(a, b + .1, D / 2 + .4), (c, d + .1, D / 2 + .4), (c, d + .1, -D / 2 - .4), (a, b + .1, -D / 2 - .4)]
        s.face(q, ((a + c) / 2, 3, 0)); s.face(q, (-(a + c) / 2, -3, 0))
    z = D / 2 + .03; s.m('paint', WHITE)
    for x0 in (-2.2, 0):
        s.m('boards', '#5a2018'); qb(s, x0, 0, z, x0 + 2.2, 3.6, z + .05); s.m('paint', WHITE)
        for a, b in (((x0, 0), (x0 + 2.2, 0)), ((x0, 3.6), (x0 + 2.2, 3.6)), ((x0, 0), (x0, 3.6)), ((x0 + 2.2, 0), (x0 + 2.2, 3.6)), ((x0, 0), (x0 + 2.2, 3.6)), ((x0 + 2.2, 0), (x0, 3.6))):
            s.beam((a[0], a[1], z + .08), (b[0], b[1], z + .08), .16, .05, up=(0, 0, 1))
    s.m('boards', '#3a1a14'); qb(s, -.9, H + .8, z, .9, H + 2.6, z + .05)
    s.m('paint', WHITE)
    for x in (-W / 2, W / 2): qb(s, x - .1, 0, z - .05, x + .1, H, z + .05)


def silo(x, z, R=2.6, H=14):
    s.m('concrete', '#a8a498'); s.cyl(x, -.5, z, R, H, 20)
    s.m('iron', '#4a4a4a')
    for y in np.arange(1, H, 1.2): s.cyl(x, y, z, R + .03, .06, 20, caps=False)
    s.m('metal', '#9a9ea0'); s.lathe([(R + .1, 0)] + [(R * math.cos(a), R * .8 * math.sin(a)) for a in np.linspace(.2, PI / 2, 7)], 20, x, H - .5, z)


def bin_(x, z):
    s.m('early_corrugated', '#b0b4b8'); s.cyl(x, -.3, z, 3.5, 5, 20); s.cyl(x, 4.7, z, 3.6, 2.2, 20, .3)


# ---- the farm
with s.on(-14, -105, .35): arch.house(s, 9, 8, 2, 3, ('siding', '#c8c4b8'), ('shingles', '#4a4a4c'), .8, 3, 'sash', '#5a2a24', lit=False, sides='nsew', wins='nsew')
with s.on(-14, -105, .35):
    s.m('planks', '#8a8478'); bx(s, -4.5, 0, 4, 4.5, .5, 6.5)
    s.m('paint', WHITE)
    for x in (-4.3, -1.4, 1.4, 4.3): qb(s, x - .08, .5, 6.2, x + .08, 3.2, 6.36)
    s.m('shingles', '#4a4a4c'); bx(s, -4.7, 3.2, 4, 4.7, 3.4, 6.7)
with s.on(14, -118, -.4): barn()
silo(25, -124); bin_(33, -112); bin_(40, -118)
with s.on(-32, -112, .2): s.m('early_corrugated', '#8a8478'); bx(s, -5, -.5, -4, 5, 3.5, 4); arch.roof(s, 10, 8, 3.5, .3, .3, ('rust', None), ('early_corrugated', '#8a8478'))
arch.fence(s, [(-60, -78), (0, -82)], 1.2, solid=False); arch.fence(s, [(8, -82), (60, -86)], 1.2, solid=False)
LA.mailbox(s, 7.5, -81, 0); LA.wires(s, [(-60 + i * 30, -92) for i in range(5)], 10, n=2)
for x, z in ((-25, -100), (-4, -122), (-26, -116), (-1, -132), (-42, -104)): s.tree('dead', x, z, r.uniform(1, 1.4), solid=False)
for i in range(40): s.tree('dead' if i % 3 else 'fir', -120 + i * 6 + r.uniform(-2, 2), -150 + r.uniform(-5, 5), r.uniform(1, 1.5), solid=False)
for i in range(6): put('bale', -40 + i * 3 + r.uniform(0, 1), -90 - r.uniform(0, 6), r.uniform(0, 3))


# ---- the county fair, seen looking south
def wheel(R=9, n=14):
    cy = R + 2.5
    s.m('paint', '#e8e8e8')
    for z in (-1, 1):
        ring(s, 0, cy, z, R, .12, 40, 5, 'z'); ring(s, 0, cy, z, R * .6, .08, 30, 4, 'z')
        for sx in (-1, 1): s.rod((sx * 5, 0, z * 3), (0, cy, z * 1.3), .22, 6)
    s.rod((0, cy, -1.5), (0, cy, 1.5), .5, 10)
    cols = ['#d83a2a', '#f0c020', '#2a7ad0', '#3aa860']
    for i in range(n):
        a = i * 2 * PI / n; x, y = R * math.cos(a), cy + R * math.sin(a)
        s.m('paint', '#e8e8e8')
        for z in (-1, 1): s.rod((0, cy, z), (x, y, z), .06, 4)
        s.rod((x, y, -1), (x, y, 1), .06, 4)
        s.m('gloss', cols[i % 4]); soft(s, x - .8, y - 1.9, -.7, x + .8, y - 1.1, .7, .15); soft(s, x - .85, y - .4, -.75, x + .85, y - .25, .75, .05)
        s.m('metal', '#888888')
        for sx in (-.7, .7): s.rod((x + sx, y - 1.1, 0), (x + sx, y - .3, 0), .03, 4)


def tent(R=6, H=2.6, c='#c8302a', n=16):
    for i in range(n):
        a, b = i * 2 * PI / n, (i + 1) * 2 * PI / n
        s.m('cloth', c if i % 2 else '#f0ece0')
        s.lathe([(R, H), (R * .5, H + R * .3), (.1, H + R * .75)], 2, a0=a, a1=b, smooth=False)
        s.lathe([(.1, H + R * .75), (R * .5, H + R * .3), (R, H)], 2, a0=a, a1=b, smooth=False)
        s.lathe([(R, H - .5), (R, H)], 2, a0=a, a1=b, smooth=False)
        if i % 2: s.m('metal', '#aaaaaa'); s.cyl(R * math.cos(a), 0, R * math.sin(a), .05, H, 5)


def bunting(a, b, sag=.8):
    a, b = np.array(a, float), np.array(b, float); n = int(np.linalg.norm(b - a) / .5)
    P = lambda t: a + (b - a) * t - [0, sag * 4 * t * (1 - t), 0]
    for i in range(n):
        p, q = P(i / n), P((i + .9) / n); s.m('cloth', ['#d83a2a', '#f0c020', '#2a7ad0', '#f0f0f0'][i % 4]); m = (p + q) / 2 - [0, .45, 0]
        s.tri(p, q, m); s.tri(q, p, m)
    s.m('wood', '#8a7a60')
    for p in (a, b): s.cyl(p[0], 0, p[2], .07, p[1] + .2, 6)


with s.on(-9, 110, PI + .3): wheel()
with s.on(12, 92, 0): tent()
with s.on(-16, 88, 0): tent(4.5, 2.4, '#2a6ab0')
with s.on(24, 110, 0): tent(7, 3, '#e0a020')
for i, (x, z) in enumerate(((5, 80), (9, 82), (-6, 80), (-10, 83), (2, 96))): put('stall' if i % 2 == 0 else 'flowerstall', x, z, PI + (.3 if x > 0 else -.3))
bunting((-8, 4.2, 84), (8, 4.2, 86)); bunting((-14, 4.5, 96), (6, 4.5, 100))
with s.on(0, 86, PI):
    s.m('paint', WHITE)
    for x in (-3, 3): qb(s, x - .12, 0, -.12, x + .12, 4.6, .12)
    qb(s, -3.2, 3.6, -.1, 3.2, 4.7, .1)
    LA.lettering(s, 'COUNTY FAIR', 0, 4.15, .12, 0, 6, .95, '#c8302a', '#fff4d8', 'shop', False)
for i in range(12):
    s.m('thatch', '#d8c088')
    with s.at(-3.5 + (i % 4) * .1 + (i // 6) * 6, (i % 6 // 3) * .45, 74 + (i % 3) * 1.0, ry=r.uniform(-.1, .1)): soft(s, -.25, 0, -.48, .25, .45, .48, .06)
for i in range(30): s.tree(r.choice(['oak', 'ash', 'beech']), -90 + i * 6, 135 + r.uniform(-8, 8), r.uniform(1, 1.5), solid=False)

# ---- the civic portico, seen looking east
with s.on(100, 0, -PI / 2):
    arch.house(s, 40, 12, 3, 4, ('early_limestone', None), ('slate', None), .3, 11, 'sash', '#3a2a20', lit=False, chim=0)
    with s.at(0, 0, 6): arch.portico(s, 16, 5, 9, 6, ('marble', '#e8e4dc'))
    s.m('metal', '#aaaaaa'); s.cyl(12, 0, 16, .08, 12, 6)
    for k in range(13):
        s.m('cloth', '#b0202a' if k % 2 == 0 else '#f0f0f0'); y = 11.8 - k * .14
        q = [(12.1, y - .14, 16), (15, y - .14, 16), (15, y, 16), (12.1, y, 16)]; s.quad(*q); s.quad(*q, flip=True)
    s.m('cloth', '#20306a'); q = [(12.1, 11.8 - .98, 16.02), (13.3, 11.8 - .98, 16.02), (13.3, 11.8, 16.02), (12.1, 11.8, 16.02)]; s.quad(*q); s.quad(*q, flip=True)
for z in (-30, -22, 24, 32): s.tree('oak', 88, z, 1.2, solid=False)
s.meta['nograss'] = [[60, -12, 95, 12], [-6, 66, 6, 80]]
horizon(s, 100)
A(s, 'start', 0, 0)
s.save()
