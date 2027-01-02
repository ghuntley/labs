"""Maude's loft: a long industrial hall under a flying rig, with her living quarters down one side.
A cramped corner set for the workout tape stands out of sight beyond the east wall."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early'))
from furn import *

SETS = {}
STEEL = ('metal', '#2e2c2a'); PLAST = ('plaster', '#b8a88c'); TIMBER = ('wood', '#6a4a30')
PAINTS = ['#962024', '#2a3c6a', '#c08a28', '#1a1a1e', '#3a6a60', '#a05040', '#cfc8b8']


def ibeam(m, a, b, w=.2, h=.3):
    a, b = V(a), V(b); d = b - a; L = np.linalg.norm(d); z = d / L
    up = V(0, 1, 0) if abs(z[1]) < .99 else V(1, 0, 0); x = nrm(np.cross(up, z)); y = np.cross(z, x)
    with m.at(*a, R=np.stack([x, y, z], 1)), m.use(*STEEL):
        qb(m, -w / 2, -h / 2, 0, w / 2, -h / 2 + .025, L); qb(m, -w / 2, h / 2 - .025, 0, w / 2, h / 2, L); qb(m, -.012, -h / 2, 0, .012, h / 2, L)


def truss(m, W, y, z, rise=1.2):
    with m.use(*STEEL):
        m.beam((-W, y, z), (W, y, z), .12, .16); m.beam((-W, y + rise, z), (W, y + rise, z), .12, .16)
        n = 12
        for i in range(n):
            a, b = -W + 2 * W * i / n, -W + 2 * W * (i + 1) / n
            m.beam((a, y + (rise if i % 2 else 0), z), (b, y + (0 if i % 2 else rise), z), .06)
            m.beam((a, y, z), (a, y + rise, z), .05)


def bigwin(m, x, y, w, h, nx=3, ny=2, tint=1., kind='rect'):
    """An industrial window glowing from outside, in the wall plane z = 0."""
    with fine(m):
        with m.use('early_glowwin', tint):
            for i in range(nx):
                for j in range(ny): m.card(x - w / 2 + w * (i + .5) / nx, y + h * j / ny, .02, w / nx, h / ny)
        with m.use(*STEEL):
            for i in range(nx + 1): xx = x - w / 2 + w * i / nx; qb(m, xx - .05, y, 0, xx + .05, y + h, .1, 'b')
            for j in range(ny + 1): yy = y + h * j / ny; qb(m, x - w / 2, yy - .05, 0, x + w / 2, yy + .05, .1, 'b')
        with m.use('concrete', '#8a8478'): bx(m, x - w / 2 - .15, y - .15, 0, x + w / 2 + .15, y - .03, .25, skip='b')


def paintcan(m, x, y, z, c=None, r=.09):
    c = c or m.rng.choice(PAINTS)
    with m.use('metal', '#9a9a98'): m.cyl(x, y, z, r, r * 2.1, 10)
    with m.use('gloss', c): m.cyl(x, y + r * 2.1, z, r * .92, .005, 10); m.cyl(x, y + r * .5, z, r * 1.02, r * 1.1, 10, caps=False)


def worktable(m, w=2.4, d=1.0, h=.9, stuff=True):
    r = m.rng
    with fine(m):
        with m.use('planks', '#8a6a48'): bx(m, -w / 2, h - .06, -d / 2, w / 2, h, d / 2)
        with m.use(*TIMBER):
            for sx in (-1, 1):
                for sz in (-1, 1): bx(m, sx * (w / 2 - .15) - .04, 0, sz * (d / 2 - .1) - .04, sx * (w / 2 - .15) + .04, h - .06, sz * (d / 2 - .1) + .04)
            qb(m, -w / 2 + .15, .25, -d / 2 + .1, w / 2 - .15, .28, d / 2 - .1)
        if not stuff: return
        for i in range(9): paintcan(m, r.uniform(-w / 2 + .15, w / 2 - .15), h, r.uniform(-d / 2 + .12, -d / 2 + .4), r=r.uniform(.05, .1))
        for i in range(5): paintcan(m, r.uniform(-w / 2 + .3, w / 2 - .3), .28, r.uniform(-.2, .2), r=.13)
        with m.use('clear'): m.cyl(.3, h, .2, .05, .14, 8)
        with m.use('wood', '#a07a50'):
            for i in range(6): m.rod((.3, h + .02, .2), (.3 + r.uniform(-.08, .08), h + .32, .2 + r.uniform(-.08, .08)), .007, 4)
        flatpic(m, 'canvasart', r.randrange(4), -.5, h + .004, .15, .6, .45, .2)
        papers(m, .8, h, .2, 3, .1)
        with m.use('linen', '#c8c0b0'): PR.heapof(m, -.95, h + .04, .25, .3, .08, .25, seed=r.randrange(50))


def corbu(m):
    """A chrome-framed leather cube chair."""
    with fine(m):
        with m.use('hide', '#1c1a1a'):
            cushion(m, -.36, .2, -.36, .36, .46, .38, .06)
            for s in (-1, 1): cushion(m, s * .36, .3, -.38, s * .52, .68, .38, .07)
            cushion(m, -.4, .4, -.5, .4, .74, -.28, .08); cushion(m, -.36, .2, -.5, .36, .42, -.34, .05)
        with m.use('chrome', '#c8c8c8'):
            for s in (-1, 1):
                x = s * .54
                m.tube([(x, 0, .4), (x, .6, .4), (x, .6, -.52), (x, 0, -.52)], .016, 6); m.rod((x, .18, .4), (x, .18, -.52), .014, 5)
            for y, z in ((.18, .4), (.18, -.52), (.6, -.52)): m.rod((-.54, y, z), (.54, y, z), .014, 5)


def screenwall(m):
    """A big monitor set in a slab of timber and black steel. Returns the screen rectangle."""
    with fine(m):
        with m.use('planks', '#9a7a58'): bx(m, -1.1, 0, -.2, 1.1, 2.3, 0)
        with m.use(*STEEL):
            for s in (-1, 1): bx(m, s * 1.1 - .05, 0, -.25, s * 1.1 + .05, 2.4, .08); bx(m, s * 1.1 - .05, 0, -.6, s * 1.1 + .05, .06, .5)
        with m.use('gloss', '#141414'): bx(m, -.85, .75, 0, .85, 2.05, .12)
        with m.use('window', '#101418'): m.card(0, .85, .125, 1.5, 1.1)
        with m.use(*STEEL): bx(m, -.7, .4, 0, .7, .44, .45)
        with m.use('gloss', '#222222'): bx(m, -.25, .44, .05, .25, .54, .4)
        with m.use('glow', '#20ff60'): qb(m, .1, .48, .4, .2, .5, .402)
        for i in range(8):
            with m.use('matte', '#1a1a1a'): qb(m, -.65 + i * .035, .44, .15, -.62 + i * .035, .63, .27)


def barcounter(m, w=3.2):
    with fine(m):
        with m.use('early_corrugated', '#8a8680'): bx(m, -w / 2, 0, -.3, w / 2, 1.02, .3, skip='d')
        with m.use('wood', '#5a3a26'): bx(m, -w / 2 - .08, 1.02, -.38, w / 2 + .08, 1.08, .4)
        with m.use('chrome', '#aaaaaa'): m.rod((-w / 2, .22, .5), (w / 2, .22, .5), .02, 6)
        bottlerow(m, -w / 2 + .2, -.3, 1.08, -.2, 8)
        for i in range(5): tumbler(m, .5 + i * .12, 1.08, -.15 + (i % 2) * .1)
        with m.use('chrome', '#b0b0b0'): m.lathe([(0, 0), (.09, 0), (.11, .2), (.1, .2), (0, .02)], 12, .2, 1.08, -.15); m.lathe([(0, 0), (.04, 0), (.05, .15), (.02, .22), (0, .23)], 10, 1.3, 1.08, .1)


def backbar(m, w=3.2):
    with fine(m):
        cabinet(m, w, .9, .5, ('wood', '#4a3020'), ('wood', '#5a3a26'), 5)
        for y in (1.35, 1.8):
            with m.use('wood', '#5a3a26'): bx(m, -w / 2, y, 0, w / 2, y + .04, .28, skip='b')
            bottlerow(m, -w / 2 + .1, w / 2 - .1, y + .04, .14, 14)
            with m.use('dimglow', '#a06a30'): qb(m, -w / 2, y - .02, .2, w / 2, y, .24)
        with m.use(*STEEL):
            for s in (-1, 0, 1): qb(m, s * w / 2 - .02, .9, .26, s * w / 2 + .02, 2.3, .3)


def sculpture(m, kind=0):
    r = m.rng
    with fine(m):
        with m.use('paint', '#d8d4cc'): bx(m, -.35, 0, -.35, .35, .8, .35, skip='d')
        with m.at(0, .8, 0):
            if kind == 0:
                for i in range(7):
                    with m.use('gloss', PAINTS[i % 6]): m.ball(r.uniform(-.15, .15), .12 + i * .11, r.uniform(-.15, .15), r.uniform(.1, .2), 10, sy=r.uniform(.5, 1.2))
            elif kind == 1:
                with m.use('rust'):
                    for i in range(5):
                        with m.at(0, .4, 0, ry=i * .7, rx=i * .5): ring(m, 0, 0, 0, .3 + i * .03, .025, 18, 5, 'z')
            else:
                with m.use('gloss', '#c02020'): m.tube([(math.sin(t * 9) * .2, t * 1.1, math.cos(t * 7) * .2) for t in np.linspace(0, 1, 30)], [.08 - .05 * t for t in np.linspace(0, 1, 30)], 8, caps=True)


def easel(m, i=0):
    with fine(m):
        with m.use('oak', '#a08058'):
            for s in (-1, 1): m.beam((s * .45, 0, .2), (s * .05, 2.1, -.1), .05)
            m.beam((0, 0, -.7), (0, 2.0, -.1), .05); bx(m, -.5, .8, .05, .5, .85, .2)
        with m.at(0, 0, .12, rx=-.14): canvas(m, i, 0, 1.35, 1.1, 1.0)


def leaning(m, i, w, h, z=.3):
    with m.at(0, 0, z, rx=-.12): canvas(m, i, 0, h / 2, w, h)


def recordbin(m, w=1.6):
    """A browser's bin of LPs, faces out."""
    r = m.rng
    with fine(m):
        with m.use(*TIMBER):
            bx(m, -w / 2, .55, 0, w / 2, .6, .6); bx(m, -w / 2, .6, .57, w / 2, .78, .6); bx(m, -w / 2, .6, 0, w / 2, 1.0, .03)
            for s in (-1, 0, 1): bx(m, s * w / 2 - .015, .6, 0, s * w / 2 + .015, .8, .6)
            for s in (-1, 1):
                for z in (.05, .55): bx(m, s * (w / 2 - .05) - .03, 0, z - .03, s * (w / 2 - .05) + .03, .55, z + .03)
        for s in (-1, 1):
            for k in range(9):
                with m.at(s * w / 4, .6, .08 + k * .055, rx=-.25):
                    with m.use('matte', r.choice(PAINTS)): qb(m, -.16, 0, -.01, .16, .32, .01)
                    if k in (8, 5): pic(m, 'misc', r.randrange(6), 0, .16, .31, .31, .012)


def corkwall(m, w=4, h=1.6, y=1.1):
    r = m.rng
    with fine(m):
        with m.use('matte', '#8a6a48'): bx(m, -w / 2, y, 0, w / 2, y + h, .03, skip='b')
        for i in range(int(w * 9)):
            x, yy = r.uniform(-w / 2 + .2, w / 2 - .2), r.uniform(y + .2, y + h - .2); s = r.uniform(.15, .4)
            with m.at(x, yy, .035 + i * .0008, rz=r.uniform(-.15, .15)):
                k = r.random()
                if k < .35: pic(m, 'canvasart', r.randrange(4), 0, 0, s, s)
                elif k < .6: pic(m, 'misc', r.choice(['page', 'news', 'map']), 0, 0, s * .8, s)
                elif k < .8: pic(m, 'posters', r.choice([1, 3, 4]), 0, 0, s * .75, s)
                else:
                    with m.use('matte', r.choice(PAINTS)): m.card(0, -s / 3, 0, s * .66, s * .66)


def tapeset(s, X, Z):
    """The flimsy living room of the workout tape."""
    T = Rm(s, X - 3, Z - 2.5, X + 3, Z + 3.5, 3.0)
    T.shell(('plaster', '#d8b860'), ('carpet', '#8a6a50'), ('plaster', '#e0d8c8'), {}, skirt='#e8e0d0', cornice=False)
    with T.by('n', -.8):
        with fine(s):
            casing(s, 0, 1.0, 2.1, '#e8e0d0')
            with s.at(-.5, 0, .03): slabdoor(s, 1.0, 2.1, '#6a3a24', 'wood')
    with T.by('n', 1.6):
        cabinet(s, 1.2, 1.8, .4, ('wood', '#6a4a30'), None, 2)
        pic(s, 'posters', 5, -1.2, 1.7, .5, .66, .01)
    with s.at(X + 1.8, 0, Z + .2, ry=-1.2): sofa(s, 1.8, '#7a8a5a', 'tweed', n=2)
    with s.at(X - 2.4, 0, Z - 1.9): plant(s, 'rubber', 1.1)
    with s.at(X + .4, 0, Z - 2.2): floorlamp(s, 1.5, '#e8d0a0', 0)
    for i in range(3):  # a stack of logs, for the aerobics
        with fine(s), s.use('bark', '#6a5040'): s.rod((X - 2.6, .15 + (i == 2) * .24, Z - .6 + (i % 2) * .3 + (i == 2) * .15), (X - 1.6, .15 + (i == 2) * .24, Z - .6 + (i % 2) * .3 + (i == 2) * .15), .14, 8)
    fill(s, X, 2.4, Z + 1.5, 1.6, 8); fill(s, X, 2.4, Z + 1, 1.4, 8, 1); fill(s, X - 1.5, 2, Z, .8, 6, 1)


@reg
def loft():
    W, Z0, Z1, H = 9., -17., 15., 8.
    s = interior('loft', (-W, Z0, W, Z1), H, 31, 1.2, probe=[0, 2, 0], neglect=.55, env='room')
    TX, TZ = 16., 0.
    s.meta['vb'] = [[-W, 0, Z0], [TX + 3, H, Z1]]
    s.meta['clean'] = [[-2.2, -12, 2.2, 6]]
    r = s.rng
    L = Rm(s, -W, Z0, W, Z1, H)
    L.shell({'n': ('warehouse', '#7a5a48'), 's': PLAST, 'e': ('warehouse', '#80604c'), 'w': PLAST}, ('cement', '#5e544a'), ('planks', '#4a3a2e'), {}, skirt=None, cornice=False)
    # structure
    with fine(s):
        for z in np.arange(Z0 + 4, Z1, 5.3):
            truss(s, W, H - 1.6, z, 1.4)
            for x in (-4.2, 4.2):
                ibeam(s, (x, 0, z), (x, H - 1.6, z), .25, .25); s.post(x, z, .2)
                with s.use('concrete', '#8a8478'): bx(s, x - .25, 0, z - .25, x + .25, .4, z + .25, skip='d')
        for x in (-4.2, 4.2): ibeam(s, (x, H - 1.8, Z0), (x, H - 1.8, Z1))
        with s.use('metal', '#7a7a78'):  # ducting
            s.rod((6.8, H - 2.3, Z0), (6.8, H - 2.3, Z1), .4, 12, caps=False)
            for z in np.arange(Z0 + 1, Z1, 2): ring(s, 6.8, H - 2.3, z, .41, .02, 12, 3, 'z')
        with s.use('metal', '#6a2a20'): s.rod((-7.5, H - 2.0, Z0), (-7.5, H - 2.0, Z1), .06, 6); s.rod((-7.7, H - 2.1, Z0), (-7.7, H - 2.1, Z1), .04, 6)
    # the flying rig
    RY = 5.2
    with fine(s):
        ibeam(s, (0, RY, -14), (0, RY, 9), .22, .3)
        with s.use(*STEEL):
            for z in (-13, -7.7, -2.4, 2.9, 8.2):
                for q in (-1, 1): s.rod((0, RY + .15, z), (q * 1.5, H - 1.6, z), .02, 4)
            for z in (-14, 9): bx(s, -.2, RY - .3, z - .05, .2, RY + .2, z + .05)
    s.extra['rig'] = dict(y=RY - .15, z0=-13, z1=8)
    # great windows
    with L.by('n', 0):
        bigwin(s, 0, .8, 9, 5.6, 4, 2)
        for x in (-3, 0, 3): fill(s, x, 3.5, 1.5, 2.4, 20)
        s.effect('shaft', -1.5, 5, .5, d=[.1, -.45, 1], len=14, w=3, i=.05, c='#ffd8a0'); s.effect('shaft', 2, 4.5, .5, d=[.1, -.4, 1], len=12, w=2.4, i=.04, c='#ffd8a0')
    with L.by('n', -6.8): canvas(s, 0, 0, 3.6, 3.4, 4.2)
    with L.by('n', 6.8): canvas(s, 1, 0, 3.4, 3.2, 3.6)
    for z in (-11, -5.7, 10.5):
        with L.by('w', z): bigwin(s, 0, 4.2, 4, 2.2, 2, 1, .8); fill(s, 0, 5, 1.5, 1.4, 14)
    for z in (-11, 5, 10.5):
        with L.by('e', z): bigwin(s, 0, 4.4, 4, 2.0, 2, 1, .8); fill(s, 0, 5, 1.5, 1.4, 14)
    # entrance: a freight door in a white partition
    with L.by('s', 0), fine(s):
        with s.use('early_corrugated', '#6a6e70'): bx(s, -1.6, 0, 0, 1.6, 3.4, .08, skip='b')
        with s.use(*STEEL): bx(s, -1.8, 3.4, 0, 3.4, 3.55, .15); bx(s, -1.7, 0, 0, -1.6, 3.4, .12); bx(s, 1.6, 0, 0, 1.7, 3.4, .12); bx(s, 1.2, 1.0, .08, 1.25, 1.5, .16)
        with s.use('glow', '#c02010'): qb(s, -.25, 3.8, 0, .25, 4.0, .08)
    with fine(s):
        for q in (-1, 1):  # white partitions make an approach corridor
            s.m('plaster', '#cfc6b4'); s.box(q * 3.0 - .1, 0, 10.5, q * 3.0 + .1, 3.6, Z1, skip='d'); s.solid(q * 3 - .1, 10.5, q * 3 + .1, Z1, 3.6)
        with s.at(-2.9, 0, 12.7, ry=E): canvas(s, 3, 0, 1.8, 2.2, 1.8)
        with s.at(2.9, 0, 12.7, ry=W_): canvas(s, 2, 0, 1.8, 1.6, 2.0)
        s.solid(-W, 10.5, -3, Z1); s.solid(3, 10.5, W, Z1)
        for q in (-1, 1):
            s.m('plaster', '#cfc6b4'); s.box(min(q * 3, q * W), 0, 10.4, max(q * 3, q * W), 3.6, 10.6, skip='d')
    with s.at(-6, 0, 10.4, ry=PI): canvas(s, 0, 0, 1.9, 4.2, 2.8)
    with s.at(6, 0, 10.4, ry=PI): corkwall(s, 4.5, 2.0, .9)
    fill(s, 0, 3, 12.5, .5, 8); fill(s, 0, 3, 12.5, .5, 8, 1)

    # ------------------------------------------------------------ the working floor
    for x, z, a in ((-3.3, -9, 1.3), (3.3, -6, -1.8), (-3.4, 1, 1.9), (3.5, 6.0, -1.4), (-2.8, -13.5, .6), (2.8, -13.5, -.6)):
        with s.at(x, 0, z, ry=a): studiolamp(s, 2.3, .45, 1.3, 10, '#ffe8c8'); s.post(0, 0, .3, 1)
        cable(s, [(x, .01, z), (x * 1.2, .01, z + .8), (x * 1.25, .01, z + 2), (math.copysign(4.2, x), .01, z + 2.5)])
    for z in (-11, -5, 1, 7):
        s.prop('early_hanglamp', -6.5, 4.2, z, 0, 1.3, solid=False); s.prop('early_hanglamp', 6.5, 4.2, z + 1, 0, 1.3, solid=False)
        with fine(s), s.use('matte', '#111111'): s.rod((-6.5, 5.9, z), (-6.5, H, z), .01, 3); s.rod((6.5, 5.9, z + 1), (6.5, H, z + 1), .01, 3)
        with fine(s), s.use('lamp', '#ffd8a8'): s.ball(-6.5, 4.3, z, .12, 8); s.ball(6.5, 4.3, z + 1, .12, 8)
        fill(s, -6.5, 3.4, z, 1.0, 9, 1); fill(s, 6.5, 3.4, z + 1, 1.0, 9, 1); fill(s, 0, 4, z, .5, 12); fill(s, 0, 3.5, z, .6, 11, 1)
    s.effect('motes', 0, 0, -8, r=6)
    # paint splashes that never come off the concrete
    for i in range(12):
        flatpic(s, 'cut', 'splat', r.gauss(0, 2.2), .006 + i * .0004, r.uniform(-13, 7), *(2 * [r.uniform(.2, .6)]), r.uniform(0, 6), tuple(col(r.choice(PAINTS)) * 1.2))
    with s.part('canvas'), fine(s):
        with s.use('early_floorart'): s.quad((-2, .02, 5), (2, .02, 5), (2, .02, -11), (-2, .02, -11), [(0, 0), (1, 0), (1, 1), (0, 1)], sub=1)
        with s.use('linen', '#d8d0c0'): qb(s, -2, 0, -11, 2, .019, 5, 'td'); s.rod((-2, .12, -11.1), (2, .12, -11.1), .12, 10)
        for i in range(14): paintcan(s, r.choice((-1, 1)) * r.uniform(2.2, 2.7), 0, r.uniform(-11, 5), r=r.uniform(.08, .14))
        for i in range(10): flatpic(s, 'cut', 'splat', r.uniform(-1.8, 1.8), .024 + i * .0005, r.uniform(-10, 4.5), .7, .7, r.uniform(0, 6), tuple(col(r.choice(PAINTS))))

    # ------------------------------------------------------------ east side: bar, screen, work tables
    with s.at(6.6, 0, -1.5, ry=W_): barcounter(s); s.solid(-1.6, -.35, 1.6, .4, 1.1)
    with L.by('e', -1.5): backbar(s); s.solid(-1.6, 0, 1.6, .5, 1)
    for z in (-2.6, -.4):
        with s.at(5.75, 0, z + (0 if z < -1 else .5)): stool(s, .75, '#2a2220'); s.post(0, 0, .2, .7)
    s.light(7.6, 2.2, -1.5, '#ffb870', 1.0, 7)
    VX, VZ, VR = 7.4, -5.6, -1.35
    with s.at(VX, 0, VZ, ry=VR): screenwall(s); s.solid(-1.15, -.3, 1.15, .3, 2.3)
    s.extra['screen'] = [round(VX + .13 * math.sin(VR), 3), 1.4, round(VZ + .13 * math.cos(VR), 3), VR, 1.48, 1.08]
    with s.at(7.3, 0, 5.5, ry=W_): worktable(s, 3.0); s.solid(-1.5, -.5, 1.5, .5, .9)
    with L.by('e', 5.5): corkwall(s, 5, 1.8, 1.3)
    with L.by('e', -13.5):
        for i, (x, w, h) in enumerate(((-1.5, 1.8, 2.4), (.2, 1.4, 1.8), (1.6, 1.2, 1.5))):
            with s.at(x, 0, 0): leaning(s, i + 1, w, h, .5 + i * .05)
        s.solid(-2.5, 0, 2.3, .6, 1.5)
    s.prop('early_cart', 7.4, 0, -9.4, W_, 1)
    s.prop('early_rack', 8.6, 0, 2.0, W_); s.prop('early_rack', 8.6, 0, 9.2, W_)
    s.prop('early_barrel', 8.3, 0, -10.8); s.prop('early_barrel', 7.6, 0, -11.0, 1)
    s.prop('early_ladder', 3.6, 0, -15.6, .3, 1.6); s.prop('early_ladder', -3.8, 0, -15.8, -.4, 1.8)
    with s.at(5.8, 0, 8.6, ry=-2.2): easel(s, 1); s.post(0, 0, .4, 1.5)
    with s.at(-5.6, 0, -12.5, ry=.7): easel(s, 3); s.post(0, 0, .4, 1.5)
    with s.at(6.8, 0, -14.5, ry=.2): worktable(s, 2.2); s.solid(-1.1, -.5, 1.1, .5, .9)
    s.prop('early_spray', 7.2, .9, 5.0, W_, 1.5); s.prop('early_box', 8.2, 0, 8.0, .4); s.prop('early_crate', 5.9, 0, 3.6, .3)

    # ------------------------------------------------------------ west side: chairs, records, telephone
    C1, C2, CT = (-6.6, -4.6), (-5.0, -6.4), (-5.4, -4.4)
    c1r, c2r = face_to(*C1, *CT), face_to(*C2, *CT)
    for (x, z), a in ((C1, c1r), (C2, c2r)):
        with s.at(x, 0, z, ry=a): corbu(s); s.solid(-.5, -.5, .5, .4, .6)
    rug(s, -5.9, -5.2, 3.0, 4.2, 0, PI / 2, .012)
    with s.at(-7.4, 0, -6.6):
        rtable(s, .3, .55, ('gloss', '#1a1a1a'), ('chrome', '#aaaaaa')); tablelamp(s, 0, .55, 0, 1.1, '#c8c0b0', '#e8c898', 1.0, 7); s.post(0, 0, .3, .5)
    s.prop('early_indtable', -6.9, 0, -2.6, .3, .9)
    with L.by('w', -5.5): canvas(s, 0, 0, 2.4, 4.6, 3.0)
    with L.by('w', -10.5): canvas(s, 2, 0, 2.3, 2.6, 2.8)
    # records
    with L.by('w', 2.6):
        shelfunit(s, 4.4, 2.3, .38, 6, ('wood', '#3a2a20'), 'records'); s.solid(-2.2, 0, 2.2, .4, 2.3)
    with s.at(-7.6, 0, 6.6, ry=E): recordbin(s); s.solid(-.8, 0, .8, .6, .8)
    with s.at(-8.4, 0, -.6, ry=E):
        cabinet(s, 1.4, .75, .5, ('wood', '#3a2a20'), ('wood', '#4a3424'), 2); s.solid(-.7, 0, .7, .5, .8)
        stereo(s, -.3, .75, .25, .5)
        with fine(s):
            with s.use('wood', '#6a4a30'): bx(s, .1, .75, .05, .6, .85, .45)
            with s.use('gloss', '#0a0a0a'): s.cyl(.32, .85, .25, .15, .01, 18)
            with s.use('chrome', '#aaaaaa'): s.rod((.55, .88, .1), (.42, .88, .32), .006, 4)
    for z in (-1.6, 5.2):
        with L.by('w', z): speaker(s, 0, 0, .2, 1.1, .45); s.solid(-.22, 0, .22, .36, 1.1)
    # telephone on a stand by the column
    with s.at(-3.6, 0, -8.4):
        rtable(s, .28, .8, ('wood', '#3a2a20'), STEEL); phone(s, 0, .8, 0, '#1a1a1a', .6); s.post(0, 0, .28, .8)
    with s.at(-6.5, 0, 8.8, ry=2.6): sculpture(s, 0); s.post(0, 0, .45, 1.2)
    with s.at(3.0, 0, 8.8): sculpture(s, 1); s.post(0, 0, .45, 1.2)
    with s.at(-7.8, 0, -15.5): sculpture(s, 2); s.post(0, 0, .45, 1.2)
    with s.at(-8.2, 0, 9.4): plant(s, 'palm', 1.5, '#3a3a3a')
    # the winch that works the rig
    with s.at(-2.6, 0, 8.6, ry=E), fine(s):
        with s.use(*STEEL): bx(s, -.3, 0, -.25, .3, .9, .25)
        with s.use('metal', '#8a8a88'): s.rod((-.25, 1.05, 0), (.25, 1.05, 0), .14, 12)
        with s.use('gloss', '#c02020'): s.ball(0, .7, .26, .04, 8)
        with s.use('matte', '#151515'): s.rod((0, 1.15, 0), (0, RY, -2.6), .012, 4)
        s.solid(-.3, -.25, .3, .25, 1)

    # more of the studio's accumulation
    with L.by('e', -1.5): corkwall(s, 3.4, 1.2, 2.5)
    with L.by('e', -6.5): canvas(s, 1, 0, 3.0, 3.0, 2.4)
    with L.by('w', 8.0): canvas(s, 3, 0, 2.2, 2.4, 2.4)
    with L.by('w', -14.5): corkwall(s, 3.5, 2.2, 1.0)
    with s.at(-6.6, 0, -14.6, ry=-.2): worktable(s, 2.0); s.solid(-1, -.5, 1, .5, .9)
    with s.at(5.6, 0, 2.6, ry=W_ + .2): worktable(s, 1.6, .8); s.solid(-.8, -.4, .8, .4, .9)
    with fine(s):
        for i in range(7):  # rolled canvases in a drum and stacked stretchers
            a = i * .9
            with s.use('linen', '#cfc6b0'): s.rod((8.3 + .1 * math.cos(a), .2, -3.9 + .1 * math.sin(a)), (8.3 + .3 * math.cos(a), 1.6 + (i % 3) * .2, -3.9 + .3 * math.sin(a)), .06, 6)
        with s.use('rust'): s.cyl(8.3, 0, -3.9, .3, .8, 12)
        s.post(8.3, -3.9, .35, 1)
        for i in range(6):
            with s.at(-8.7 + i * .07, 0, -8.2, ry=E, rx=-.1), s.use('oak', '#b09068'):
                for q in ((-.8, 0, .8, .05), (-.8, 1.95, .8, 2.0), (-.8, 0, -.75, 2), (.75, 0, .8, 2), (-.02, 0, .02, 2)): qb(s, q[0], q[1], 0, q[2], q[3], .03)
        for i in range(5):  # hanging cloth banners between the trusses
            x = (-6.5, 6.5)[i % 2]; z = -10 + i * 4.3
            with s.at(x, 0, z + 2, ry=PI / 2 if i % 2 else 0):
                G = [[(-.8 + 1.6 * u / 8, 6.2 - 2.4 * v / 6, .06 * math.sin(u * 1.4 + v)) for u in range(9)] for v in range(7)]
                rr = rect('canvasart', i); U = [[(rr[0] + (rr[2] - rr[0]) * u / 8, rr[3] - (rr[3] - rr[1]) * v / 6) for u in range(9)] for v in range(7)]
                with s.use('early_canvasart'): s.sheet(G, (0, 0, 1), U, both=True)
        for i in range(30): paintcan(s, r.choice((8.5, 8.7, -8.6)) + r.uniform(-.2, .2), 0, r.choice((r.uniform(7.3, 8.5), r.uniform(-16.5, -15.8))), r=r.uniform(.08, .15))
    for x, z in ((-4.6, 9.6), (4.8, -15.8), (8.2, 0.9)): s.prop('early_crate', x, 0, z, r.uniform(0, 3)); s.prop('early_box', x + .5, 0, z + .2, r.uniform(0, 3))

    tapeset(s, TX, TZ)

    # ------------------------------------------------------------ anchors and cameras
    fx, fz = math.sin(VR), math.cos(VR)
    A_ = dict(ANCHORS['loft'])
    A_.update(start=(0, 13.5, N), door=(0, 14.2, N), mid=(0, 6.5, N),
              track0=(0, -12, S_, 1.9), track1=(0, 6.5, S_, 1.9),
              land=(0, 7.2, N), land2=to(1.3, 7.6, 0, 7.2), land3=to(-1.3, 7.6, 0, 7.2),
              talk=to(3.0, 0.0, 3.0, 1.7), talk2=to(3.0, 1.7, 3.0, 0.0),
              bar=(5.85, -1.4, E), tv=(VX + fx * 3.0 - fz * .6, VZ + fz * 3.0 + fx * .6, VR + PI), tv2=(VX + fx * 2.8 + fz * .8, VZ + fz * 2.8 - fx * .8, VR + PI),
              seat1=(*C1, c1r), seat2=(*C2, c2r), records=(-7.3, 1.8, W_), records2=(-7.3, 3.4, W_),
              phone=to(-3.0, -7.8, -3.6, -8.4), back=(0, -15, S_),
              bin=(-6.4, 6.6, W_), art=to(-6.2, -9.5, -9, -10.5), art2=(-6, 8.0, S_), sculpt=to(-5.6, 7.9, -6.5, 8.8), winch=to(-1.8, 8.6, -2.6, 8.6),
              glass=(6.45, -1.4, E, 1.08), table=(6.3, 5.5, E), stereo=(-7.4, -.6, W_), duck=(0, 3.5, N),
              tape1=to(TX - .8, TZ - 1.2, TX + .3, TZ - .6), tape2=to(TX + .3, TZ - .6, TX - .8, TZ - 1.2), tape3=to(TX + .9, TZ - 1.7, TX - .8, TZ - 1.2))
    contract(s, A_)
    cam(s, 'wide', (1.8, 3.6, 10.2), (-.5, 1.2, -8), 64)
    cam(s, 'tv', (VX + fx * 4.8 + fz * .1, 2.1, VZ + fz * 4.8 - fx * .1), (VX + fx * .8, 1.3, VZ + fz * .8), 50)
    cam(s, 'screen', (VX + fx * 2.0, 1.45, VZ + fz * 2.0), (VX, 1.4, VZ), 40)
    cam(s, 'corridor', (0, 1.6, 14.6), (0, 1.8, -10), 55)
    cam(s, 'high', (2.2, 4.6, 9.5), (0, 0, -4), 60)
    cam(s, 'seats', (-3.0, 1.5, -2.4), (-5.9, .9, -5.5), 52)
    cam(s, 'records', (-5.2, 1.6, 5.2), (-8.6, 1.2, 2.4), 55)
    cam(s, 'bar', (3.6, 1.7, .8), (6.6, 1.2, -1.6), 52)
    cam(s, 'tape', (TX, 1.5, TZ + 2.2), (TX, 1.3, TZ - 1.2), 42)
    dress_with(s, 'acts/early/gfx/loft.js')
    return fold(s)
