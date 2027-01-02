from build import *
OWNER = 'city'
G1 = gloss('#8e949c'); G2 = gloss('#6c727a'); G3 = gloss('#a8aeb6'); OLIVE = gloss('#4a4c40'); OLIVE2 = gloss('#5c5e50')
LAMP = glow('#ffd890'); COOL = glow('#a8c0e0'); RED = glow('#ff3020'); GRN = glow('#40ff80'); AMB = glow('#ffa030')
TAU = math.tau

def lights(m, x, y, z, nx, nz, dx=.08, dz=.06, seed=0):
    r = random.Random(seed)
    for i in range(nx):
        for j in range(nz):
            if r.random() < .6: m.box(r.choice([RED, GRN, AMB, COOL, glow('#806040')]), x + i * dx, y, z + j * dz, dx * .55, .02, dz * .5)

def rivets(m, x0, x1, y, z, n, mat=STEEL):
    for i in range(n): m.box(mat, x0 + (x1 - x0) * i / max(1, n - 1), y, z, .03, .02, .03)

# ---- quarters
@model()
def desk(m):
    m.box(gloss('#1c1c1e'), 0, 0, .7, 2.4, 1.2, .08, b=.02)
    m.box(CHROME, 0, 0, .69, 2.42, 1.22, .015)
    for s in (-1, 1):
        m.box(OLIVE, s * .9, 0, 0, .55, 1.1, .7, b=.03)
        for k in range(3): m.box(OLIVE2, s * .9, .56, .08 + k * .2, .45, .03, .16, b=.01); m.box(CHROME, s * .9, .58, .15 + k * .2, .15, .02, .02)
    m.box(OLIVE, 0, -.5, .2, 1.3, .05, .5)
    # angle lamp
    m.cyl(EBONY, 1.0, .35, .78, .12, .04, n=16, b=.01)
    m.rod(CHROME, (1.0, .35, .8), (1.05, .45, 1.25), .015); m.rod(CHROME, (1.05, .45, 1.25), (.85, .2, 1.45), .015)
    m.ball(EBONY, 1.05, .45, 1.25, .03)
    with m.at(.85, .2, 1.5, rx=-30, ry=-25):
        m.lathe(EBONY, [(.03, .05), (.06, 0), (.16, -.18), (.15, -.18), (.02, .02)], n=20)
        m.ball(glow('#ffe0b0'), 0, 0, -.12, .05)
    m.box(plain('#e8e4d8'), -1.0, -.35, .78, .25, .32, .03, rz=12)

@model()
def chair(m):
    for i in range(5):
        with m.at(rz=i * 72): m.beam(CHROME, (0, 0, .1), (0, -.32, .05), .05, .04); m.ball(BLACK, 0, -.32, .04, .04, sub=1)
    m.cyl(CHROME, 0, 0, .08, .04, .3)
    L = gloss('#18181a')
    m.box(L, 0, 0, .36, .6, .58, .1, b=.04, seg=2)
    m.box(L, 0, .3, .4, .62, .12, 1.0, b=.05, seg=2, rx=-6)
    for s in (-1, 1): m.box(L, s * .34, 0, .62, .08, .45, .06, b=.02); m.box(CHROME, s * .34, .05, .42, .03, .05, .2)

@model()
def rack(m):
    m.box(OLIVE, 0, 0, 0, 1.0, .7, 2.4, b=.03)
    for k in range(5):
        z = .3 + k * .4
        m.box(DARK, 0, -.36, z, .85, .04, .32, b=.01); lights(m, -.35, -.385, z + .06, 9, 4, seed=k)
        m.box(CHROME, .38, -.39, z + .1, .02, .03, .12)
    m.cyl(DARK, 0, -.36, 2.25, .1, .03, rx=90); m.cyl(glow('#c08040'), 0, -.39, 2.25, .07, .01, rx=90)

@model()
def bunk(m):
    m.box(OLIVE, 0, 0, 0, 1.2, 2.4, .4, b=.03); m.box(M('cloth', '#303036'), 0, 0, .4, 1.1, 2.3, .18, b=.06, seg=2)
    m.box(M('cloth', '#808088'), 0, .9, .56, .8, .4, .14, b=.06, seg=2)
    m.box(OLIVE2, 0, 1.2, 0, 1.25, .1, 1.1, b=.02)

@model()
def porthole(m):
    m.torus(STEEL, 0, 0, 0, .7, .1, n=32, rx=90)
    m.cyl(glow('#101830'), 0, .02, 0, .66, .02, rx=90, n=32)
    r = random.Random(2)
    for i in range(25):
        a, d = r.uniform(0, TAU), r.uniform(0, .6); m.box(glow('#c0c8e0'), math.cos(a) * d, -.01, math.sin(a) * d, .012, .01, .012)
    for i in range(12):
        a = i / 12 * TAU; m.cyl(DARK, math.cos(a) * .7, -.08, math.sin(a) * .7, .03, .04, rx=90, n=8)

@model()
def sdoor(m):
    # one leaf, 0.8 x 2.6
    m.box(G2, 0, 0, 0, .8, .12, 2.6, b=.02)
    for s in (-1, 1):
        for k in range(3): m.box(G1, 0, s * .065, .2 + k * .8, .6, .03, .65, b=.01)
        m.box(DARK, 0, s * .07, 1.2, .8, .02, .06)

# ---- washroom
@model()
def sink(m):
    m.box(gloss('#3a3e46'), 0, 0, 0, 3.0, .7, .85, b=.03); m.box(gloss('#d8dce0'), 0, 0, .85, 3.05, .75, .06, b=.02)
    for x in (-.75, .75):
        m.lathe(gloss('#f0f0f0'), [(.01, .91), (.2, .91), (.28, 1.02), (.26, 1.03), (.01, .93)], x, -.05, 0, n=24)
        m.tube(CHROME, curve([(x, .25, .9), (x, .25, 1.15), (x, .12, 1.18), (x, .08, 1.1)], 4), .02)
        m.cyl(CHROME, x, .36, 1.7, .42, .03, rx=90, n=32); m.torus(CHROME, x, .33, 1.7, .42, .03, rx=90)
        for k in range(4): m.ball(glow('#c0d0ff'), x - .55, .32, 1.35 + k * .22, .05)
        m.box(CHROME, x, -.36, .6, .3, .02, .03)
    m.cyl(gloss('#4060c0'), 0, .1, .91, .05, .2, n=12); m.box(M('cloth', '#f0f0f0'), 1.3, 0, .91, .25, .35, .08, b=.03)

@model()
def toilet(m):
    W = gloss('#e8eaec')
    m.lathe(W, [(.01, 0), (.16, 0), (.13, .2), (.22, .38), (.22, .42), (.18, .42), (.01, .25)], n=24, s=(1, 1.3, 1))
    m.box(W, 0, .35, .4, .5, .2, .45, b=.04, seg=2); m.box(CHROME, .15, .24, .75, .1, .03, .03)

@model()
def roll(m):
    m.box(CHROME, 0, .08, -.05, .3, .03, .2, b=.01)
    for s in (-1, 1): m.box(CHROME, s * .12, 0, .03, .02, .16, .03)
    m.cyl(plain('#f4f4f0'), -.09, -.05, .045, .1, .18, ry=90, n=24)
    m.box(plain('#f4f4f0'), 0, -.15, -.35, .17, .005, .4)

# ---- surgery
@model()
def slabbase(m):
    m.cyl(G3, 0, 0, 0, .45, .08, n=24, b=.02); m.cyl(CHROME, 0, 0, .08, .1, .9)
    m.cyl(G2, 0, 0, .08, .16, .4, n=16, b=.02)
    for s in (-1, 1): m.beam(CHROME, (s * .1, 0, .8), (s * .5, 0, 1.05), .06); m.cyl(G2, s * .5 - .04, 0, 1.05, .1, .08, ry=90)

@model(ground=False)
def slab(m):
    # upright board centred on its pivot, front -Y
    m.cbox(G3, 0, 0, 0, .9, .08, 2.1, b=.03)
    m.cbox(M('cloth', '#c8d8e0'), 0, -.08, 0, .8, .1, 2.0, b=.04, seg=2)
    m.cbox(M('cloth', '#e0e8f0'), 0, -.15, .75, .5, .08, .3, b=.03)
    m.cbox(CHROME, 0, -.2, -.92, .7, .35, .05, b=.01)
    for z in (-.5, .05, .4):
        for s in (-1, 1): m.cbox(M('leather', '#ffffff'), s * .42, -.1, z, .06, .2, .1); m.cbox(CHROME, s * .45, -.15, z, .03, .06, .08)

# ---- city
@model()
def dome(m):
    # unit-ish dome, radius 10
    C = gloss('#7c828c')
    m.lathe(C, [(10, 0), (10, 5)] + [(10 * math.cos(a * math.pi / 20), 5 + 8 * math.sin(a * math.pi / 20)) for a in range(1, 11)], n=32)
    m.lathe(glow('#c8a060'), [(10.05, 3.6), (10.05, 4.4)], n=32)
    for i in range(24):
        with m.at(rz=i * 15): m.box(C, 10.05, 0, 3.5, .2, 1.4, 1.0)
    m.cyl(G2, 0, 0, 12.8, .3, 4, .1, n=8); m.ball(RED, 0, 0, 16.8, .3, sub=1)
    m.lathe(G2, [(10.4, 0), (10.4, .8), (10, 1)], n=32)

@model()
def prisonball(m):
    C = gloss('#80868e')
    R = 30
    # front opening handled by separate portal; dome sits behind
    prof = [(R, 0), (R, 10)] + [(R * math.cos(a * math.pi / 28), 10 + 22 * math.sin(a * math.pi / 28)) for a in range(1, 15)]
    m.lathe(C, prof, n=64)
    for z in (7.5, 10):
        m.lathe(G2, [(R + .3, z - .3), (R + .4, z), (R + .3, z + .3), (R, z + .3)], n=64)
    for i in range(90):
        a = i / 90 * TAU
        with m.at(rz=math.degrees(a)): m.cyl(LAMP, 0, -R + .05, 8.7, .55, .2, rx=90, n=10)
    for i in range(16):
        a = i / 16 * TAU
        m.tube(G2, [(math.cos(a) * (r + .05), math.sin(a) * (r + .05), z) for r, z in prof[1:]], .25, n=4)
    m.cyl(G2, 0, 0, 31.5, 3, 1.5, 2, n=16); m.cyl(STEEL, 0, 0, 33, .4, 12, .1, n=8); m.ball(RED, 0, 0, 45, .6)

@model()
def portal(m):
    C = M('concrete', '#b0b4bc')
    for s in (-1, 1):
        m.box(C, s * 4.5, 0, 0, 3, 6, 6, b=.1, top=(.8, 1))
        m.box(G2, s * 3.05, 0, 0, .2, 6, 4.2)
        for k in range(4): m.box(COOL, s * 2.93, -2 + k * 1.3, 3.6, .05, .8, .1)
    m.box(C, 0, 0, 4.2, 12, 6, 2.2, b=.1)
    for i in range(11): m.cyl(LAMP, -5 + i, -3, 5.3, .35, .1, rx=90, n=12)
    m.box(DARK, 0, 0, 4.1, 6, 6, .15)

@model()
def curb(m):
    m.box(M('concrete', '#c0c4cc'), 0, 0, 0, .8, 4, .6, b=.05, top=(.7, 1))
    for i in range(5): m.cyl(LAMP, 0, -1.6 + i * .8, .6, .16, .06, n=10)

@model()
def signpost(m):
    m.cyl(STEEL, 0, 0, 0, .04, 2.6, n=8); m.box(plain('#f0f0f0'), 0, -.05, 1.7, 1.1, .03, .9)

@model()
def bigdoor(m):
    m.box(G2, 0, 0, 0, 2.6, .3, 4.2, b=.04)
    for k in range(4): m.box(G1, 0, -.17, .3 + k, 2.1, .08, .8, b=.03)
    m.box(gloss('#c8a020'), -1.15, -.17, 0, .15, .06, 4.2)

# ---- prison interiors
@model()
def rib(m):
    # angled buttress panel for a corridor wall, front -Y
    m.side(G3, [(0, 0), (.5, 0), (.5, 3.6), (0, 3.6), (-.35, 2.6), (-.35, 1.0)], .7, b=.03)
    m.side(G1, [(-.36, 1.1), (-.3, 1.1), (-.3, 2.5), (-.36, 2.5)], .5)

@model()
def wallpanel(m):
    m.box(G1, 0, 0, 0, 3.0, .1, 3.0, b=.02)
    m.wall(G3, [(-1.3, .2), (1.3, .2), (1.3, 1.0), (-.6, 1.4), (-1.3, 1.0)], .08, 0, -.07, 0, b=.02)
    m.wall(G3, [(-1.3, 1.6), (-.6, 1.9), (1.3, 1.5), (1.3, 2.8), (-1.3, 2.8)], .08, 0, -.07, 0, b=.02)
    for i in range(5): m.box(DARK, .7, -.12, .4 + i * .1, .8, .03, .04)

@model()
def celldoor(m):
    m.box(DARK, 0, .05, 0, 2.6, .2, 3.0, b=.03)
    m.box(G2, 0, -.05, 0, 1.8, .15, 2.6, b=.03)
    for k in range(3): m.box(G1, 0, -.13, .2 + k * .8, 1.5, .04, .65, b=.02)
    for x in (-.8, .8):
        for k in range(10): m.box(STEEL, x, -.14, .15 + k * .25, .04, .03, .04)
    m.box(BLACK, 0, -.15, 1.55, .6, .03, .16); m.box(STEEL, 0, -.17, 1.72, .7, .04, .04)
    m.box(DARK, 1.12, -.08, 1.1, .2, .08, .35, b=.01); m.box(RED, 1.12, -.13, 1.32, .1, .02, .06); lights(m, 1.06, -.13, 1.15, 3, 3, .06, .05)

@model()
def cellleaf(m):
    m.box(G2, 0, 0, 0, 2.0, .15, 2.6, b=.03)
    for s in (-1, 1):
        for k in (0, 1): m.box(G1, 0, s * .08, .2 + k * .65, 1.6, .04, .55, b=.02)
        m.box(G1, 0, s * .08, 1.9, 1.6, .04, .55, b=.02)
        m.box(BLACK, 0, s * .08, 1.5, .6, .03, .18)
        for x in (-.9, .9):
            for k in range(10): m.box(STEEL, x, s * .08, .15 + k * .25, .04, .03, .04)

@model()
def bench(m):
    m.box(G2, 0, 0, 0, 3.6, .7, .4, b=.03); m.box(M('cloth', '#9098a8'), 0, 0, .4, 3.5, .65, .08, b=.03)

@model()
def cover(m):
    m.side(G1, [(-.4, 0), (.4, 0), (.4, .9), (.2, 1.1), (-.2, 1.1), (-.4, .9)], 2.2, b=.03)
    for s in (-1, 1):
        m.box(G2, 0, s * .41, .2, 1.8, .04, .5, b=.01); m.box(gloss('#c8a020'), 0, s * .42, .78, 2.0, .03, .08)
    for x in (-1.1, 1.1): m.box(DARK, x, 0, 0, .08, .85, .95, b=.02)

@model()
def pipes(m):
    for i in range(4):
        x = -.36 + i * .24
        pts = [(x, -.3, 1.6), (x, 0, 1.6)] + [(x, .3 * math.sin(a), 1.3 + .3 * math.cos(a)) for a in [k * math.pi / 8 for k in range(1, 9)]] + [(x, -.3, 1.0)]
        m.tube(G3, pts, .09, n=12)
        for z in (1.0, 1.6): m.cyl(DARK, x, -.3, z, .07, .01, rx=90, n=12); m.torus(STEEL, x, -.3, z, .095, .02, n=12, k=4, rx=90)
    for z in (1.0, 1.6): m.box(STEEL, 0, -.1, z - .12, 1.0, .06, .24)

@model()
def barrier(m):
    m.box(G2, 0, 0, 0, 1.2, .6, .7, b=.04)
    for s in (-1, 1):
        for i in range(4): m.box(gloss('#d0a020'), -.45 + i * .3, s * .31, .4, .15, .02, .2, ry=30)
    m.box(RED, 0, 0, .7, .3, .1, .06)

@model()
def hexrib(m):
    # half-hexagonal frame spanning a 6 m corridor
    P = [(-2.6, 0), (-3.2, 2.0), (-2.0, 4.2), (2.0, 4.2), (3.2, 2.0), (2.6, 0)]
    for a, b in zip(P, P[1:]):
        m.beam(G1, (a[0], 0, a[1]), (b[0], 0, b[1]), .35, .5, .03)
        m.beam(glow('#e0a090'), (a[0] * .95, -.26, a[1] * .97 + .05), (b[0] * .95, -.26, b[1] * .97 + .05), .06, .04)
    for p in P[1:-1]: m.cbox(G2, p[0], 0, p[1], .5, .6, .5, b=.05)

@model()
def blast(m):
    m.box(G2, 0, 0, 0, 6.2, .4, 4.4, b=.05)
    for s in (-1, 1):
        for i in range(3):
            for k in range(3): m.box(G1, -2 + i * 2, s * .22, .5 + k * 1.3, 1.7, .08, 1.1, b=.04)
        for i in range(12): m.box(gloss('#d0a020') if i % 2 else BLACK, -2.75 + i * .5, s * .21, .05, .5, .04, .3)

@model()
def console(m):
    m.side(G2, [(-.5, 0), (.5, 0), (.5, 1.1), (.1, 1.1), (-.5, .85)], 2.8, b=.03)
    with m.at(0, -.2, .98, rx=22):
        m.box(DARK, 0, 0, 0, 2.6, .55, .03)
        r = random.Random(5)
        for i in range(22):
            for j in range(4):
                if r.random() < .7: m.box(r.choice([RED, GRN, AMB, COOL]), -1.2 + i * .11, -.2 + j * .12, .03, .06, .06, .02)
    for i in range(3):
        m.box(DARK, -.9 + i * .9, .3, 1.1, .8, .2, .6, b=.02); m.box(glow(['#2a6a90', '#2a8050', '#806020'][i]), -.9 + i * .9, .19, 1.17, .66, .02, .46)

@model()
def locker(m):
    for i in range(4):
        x = -.9 + i * .6
        m.box(G2, x, 0, 0, .58, .6, 2.1, b=.02); m.box(G1, x, -.31, .1, .48, .03, 1.9, b=.01)
        for k in range(4): m.box(DARK, x, -.33, 1.6 + k * .07, .3, .02, .03)
        m.box(CHROME, x + .17, -.34, 1.0, .03, .03, .15)

@model()
def lamp(m):
    m.box(DARK, 0, 0, 0, 1.6, .6, .12, b=.02); m.box(COOL, 0, 0, -.03, 1.4, .4, .04)
