"""A late-night supermarket. The open dairy case runs down the west wall; the checkouts face the street to the south."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early'))
from furn import *
import lakit as LA

SETS = {}
WHITE = ('enamel', '#e4e4e0'); STEEL = ('chrome', '#b8bcc0'); RED = '#c0282a'
CARTON = ['#c8282a', '#3a8ad8', '#d8a020', '#6a3a20']


def row(i, n=4): return (0, 1 - (i + 1) / n + .1 / n, 1, 1 - i / n)


def carton(m, x, y, z, i, ry=0):
    w, h = .037, .17
    with m.at(x, y, z, ry=ry):
        with m.use('early_shop'):
            m.card(0, 0, w, 2 * w, h, rect('shop', i))
            m.quad((w, 0, w), (w, 0, -w), (w, h, -w), (w, h, w), uvs(rect('shop', i)), sub=0); m.quad((-w, 0, -w), (-w, 0, w), (-w, h, w), (-w, h, -w), uvs(rect('shop', i)), sub=0)
        with m.use('plastic', '#f0eee6'):
            m.face([(-w, h, w), (w, h, w), (w, h + .035, 0), (-w, h + .035, 0)], (0, 1, 1)); m.face([(-w, h, -w), (w, h, -w), (w, h + .035, 0), (-w, h + .035, 0)], (0, 1, -1))
            for s in (-1, 1): m.face([(s * w, h, w), (s * w, h, -w), (s * w, h + .035, 0)], (s, 0, 0))
        with m.use('plastic', CARTON[i]): qb(m, -w, h + .033, -.002, w, h + .048, .002)


def jug(m, x, y, z, c):
    with m.use('plastic', '#f2f0ea'): soft(m, x - .07, y, z - .07, x + .07, y + .2, z + .07, .03, 1); m.cyl(x, y + .2, z, .06, .05, 8, .025)
    with m.use('plastic', c): m.cyl(x, y + .25, z, .027, .02, 8); qb(m, x - .05, y + .05, z + .07, x + .05, y + .14, z + .073, 'b')


def tub(m, x, y, z, c):
    with m.use('plastic', '#f4f2ec'): m.cyl(x, y, z, .035, .09, 8, .045)
    with m.use('plastic', c): m.cyl(x, y + .09, z, .047, .006, 8)


SHELF = [(.42, .95), (.85, .7), (1.2, .62), (1.55, .55)]  # height and depth of each dairy shelf


def dairycase(m, L, gap=None, near=True):
    """An open refrigerated case against the wall at z = 0, running from x = 0 to L. gap: (x0, x1) left bare on shelf 2."""
    r = m.rng
    with fine(m):
        with m.use(*WHITE):
            bx(m, 0, 0, 0, L, .4, 1.0, skip='bd'); bx(m, 0, 2.0, 0, L, 2.3, .75, skip='b'); bx(m, 0, .4, 0, L, 2.0, .08, skip='b')
            for x in (0, L - .06): bx(m, x, 0, 0, x + .06, 2.3, 1.0, skip='bd')
        with m.use('plastic', '#3a3c40'): qb(m, .06, .05, 1.0, L - .06, .3, 1.01, 'b')
        with m.use(*STEEL): m.rod((.05, .36, 1.03), (L - .05, .36, 1.03), .02, 6)
        with m.use('paint', RED): qb(m, 0, 2.1, .75, L, 2.2, .76, 'b')
        with m.use('glow', '#f0f8ff'): qb(m, .08, 1.98, .55, L - .08, 2.0, .68)
        n = max(1, round(L / 2.4)); bw = (L - .12) / n
        for k, (y, d) in enumerate(SHELF):
            with m.use(*WHITE): qb(m, .06, y - .03, .08, L - .06, y, d)
            with m.use('plastic', '#f0d040'): qb(m, .06, y - .045, d, L - .06, y + .005, d + .012)
            if k:
                with m.use('glow', '#e8f4ff'): qb(m, .08, y - .045, d - .08, L - .08, y - .03, d - .04)
            top = SHELF[k + 1][0] - .06 if k < 3 else 1.96
            back = d - (.3 if near else .12)
            for b in range(n):
                x0 = .06 + b * bw; u = r.random() * .4; rc = row((k + b) % 4)
                with m.use('early_dairy', (.9, .92, .95)): m.card(x0 + bw / 2, y, back, bw, top - y, (u, rc[1], u + .6, rc[3]))
                if b:
                    with m.use(*STEEL): qb(m, x0 - .015, .4, .08, x0 + .015, 2.0, .14)
            if not near: continue
            x = .15; kind = r.randrange(4); ci = r.randrange(4); left = 0
            while x < L - .2:
                if left <= 0: kind = 0 if k == 0 else r.choice([1, 1, 2, 3]); ci = r.randrange(4); left = r.randint(4, 9)
                left -= 1
                if gap and k == 2 and gap[0] - .05 < x < gap[1] + .05: x += .09; continue
                z = d - .08
                if kind == 0: jug(m, x + .04, y, z - .05, CARTON[ci]); x += .17
                elif kind == 1: carton(m, x, y, z, ci); x += .085
                elif kind == 2:
                    for j in range(2): tub(m, x, y + j * .1, z, CARTON[ci])
                    x += .1
                else: goodsbox(m, x + .03, y, z - .03, .14, .1, .1, ci * 7 + 3); goodsbox(m, x + .03, y + .1, z - .03, .14, .1, .1, ci * 7 + 3); x += .16
        for x in np.arange(.4, L - .3, .7):
            y, d = SHELF[r.randrange(4)]; pic(m, 'shop', 4 + r.randrange(4), x, y - .06, .09, .09, d + .016)
    solid(m, 0, 0, L, 1.0, 2.3)


def gondola(m, L, near=True, h=1.9):
    """A double-sided run of grocery shelving centred on the origin, along Z."""
    r = m.rng; D = .5
    with fine(m):
        with m.use('paint', '#d8d4c8'): bx(m, -.04, 0, -L / 2, .04, h, L / 2, skip='d'); bx(m, -D, 0, -L / 2, D, .15, L / 2, skip='d')
        for s in (-1, 1):
            with m.at(0, 0, 0, ry=s * PI / 2):
                n = max(1, round(L / 3)); bw = L / n
                for k in range(4):
                    y = .15 + k * .43; d = D - k * .04
                    with m.use('paint', '#d8d4c8'): qb(m, -L / 2, y - .025, .04, L / 2, y, d)
                    with m.use('plastic', '#e8e8e0'): qb(m, -L / 2, y - .04, d, L / 2, y, d + .01)
                    for b in range(n):
                        rc = row((k + b + s) % 4); u = r.random() * .3
                        with m.use('early_shelves'): m.card(-L / 2 + (b + .5) * bw, y, d - (.22 if near else .06), bw, .4, (u, rc[1], u + .7, rc[3]))
                    if near:
                        x = -L / 2 + .1; left = 0
                        while x < L / 2 - .3:
                            if left <= 0: i = r.randrange(64); w = r.choice([.12, .16, .2]); hh = r.uniform(.18, .32); left = r.randint(3, 6)
                            left -= 1
                            if r.random() > .08: goodsbox(m, x + w / 2, y, d - .08, w - .01, hh, .12, i)
                            x += w
        # end caps
        for s in (-1, 1):
            with m.at(0, 0, s * L / 2, ry=0 if s > 0 else PI):
                with m.use('paint', '#d8d4c8'): bx(m, -D, 0, 0, D, 1.6, .05, skip='d'); bx(m, -D, 0, 0, D, .3, .5, skip='d')
                i = r.randrange(64)
                for a in range(4):
                    for b in range(4): goodsbox(m, -.36 + a * .24, .3 + b * .28, .3, .22, .27, .2, i)
                pic(m, 'shop', 4 + r.randrange(4), 0, 1.75, .45, .45, .06)
                with m.use('matte', '#eeeeee'): qb(m, -.23, 1.52, .04, .23, 1.98, .055)
    solid(m, -D, -L / 2 - .5, D, L / 2 + .5, h)


def checkout(m, n, hero=False):
    """A checkout lane along Z. The belt is at x = 0; the customer walks on +X, the cashier stands on -X."""
    with fine(m):
        with m.use('formica', '#c8c0b0'): bx(m, -.35, 0, -1.6, .35, .85, 1.4, skip='d')
        with m.use('paint', RED): qb(m, .35, .6, -1.6, .36, .72, 1.4)
        with m.use('rubber', '#1c1c1e'): qb(m, -.28, .85, -1.55, .28, .88, .2)
        with m.use(*STEEL):
            for s in (-1, 1): bx(m, s * .35, .85, -1.6, s * .28, .92, 1.4)
            bx(m, -.35, .85, .2, .35, .9, 1.4)
        with m.use('gloss', '#202428'): qb(m, -.15, .9, .3, .15, .905, .6)
        # the writing shelf
        with m.use('formica', '#d8ccb0'): bx(m, .35, .93, .3, .7, .96, .85)
        with m.use(*STEEL): m.rod((.35, .7, .55), (.6, .93, .55), .015, 6)
        # register
        with m.at(-.55, 0, .5, ry=-PI / 2):
            with m.use('formica', '#c8c0b0'): bx(m, -.3, 0, -.25, .3, .9, .25, skip='d')
            with m.use('plastic', '#cfc8b8'): m.extrude_x([(-.2, .9), (.22, .9), (.22, 1.0), (0, 1.1), (-.2, 1.12)], -.22, .22)
            with m.at(0, 1.055, .11, rx=-1.14), m.use('early_shop'): m.card(0, -.1, .005, .3, .2, rect('shop', 12))
            with m.use('plastic', '#2a2a2a'): bx(m, -.15, 1.12, -.18, .15, 1.22, -.1)
            with m.use('glow', '#40ff80'): qb(m, -.12, 1.15, -.1, .12, 1.19, -.098)
        # lane light
        with m.use(*STEEL): m.rod((0, .9, 1.3), (0, 2.2, 1.3), .025, 8)
        with m.use('glow' if hero else 'plastic', '#f0e8d0'): bx(m, -.18, 2.2, 1.15, .18, 2.5, 1.45)
        for ry, x in ((PI / 2, .2), (-PI / 2, -.2)): LA.lettering(m, str(n), x, 2.35, 1.3, ry, .3, .26, '#f4ecd8', RED, 'plain', hero)
        # magazine rack
        with m.at(.45, 0, -.9, ry=PI / 2):
            with m.use('metal', '#555555'): bx(m, -.6, 0, -.1, .6, 1.3, -.05)
            for j in range(3):
                with m.use('metal', '#555555'): qb(m, -.6, .35 + j * .32, -.05, .6, .4 + j * .32, .08)
                for i in range(5): pic(m, 'shop', 8 + (i + j + n) % 4, -.48 + i * .24, .52 + j * .32, .2, .27, 0)
        # bagging well
        with m.use('matte', '#b08a60'):
            for i in range(2): bx(m, -.15 + i * .05, .9, .95, .1 + i * .05, 1.25, 1.15 + i * .02)
        if hero:
            # the little television on its bracket
            with m.use('metal', '#333333'): m.tube([(-.3, .9, -.1), (-.3, 1.5, -.1), (-.2, 1.62, -.1), (-.05, 1.6, -.1)], .015, 6)
            with m.at(0, 1.3, -.1, ry=PI / 2 - .5):
                with m.use('plastic', '#1e1e20'): soft(m, -.16, 0, -.12, .16, .3, .12, .015, 1)
                with m.use('window', '#101418'): qb(m, -.13, .1, .12, .13, .28, .125)
                with m.use(*STEEL):
                    for x in (.04, .1): m.rod((x, .05, .12), (x, .05, .135), .018, 8)
                    m.rod((-.1, .3, 0), (-.25, .6, -.05), .004, 4); m.rod((-.08, .3, 0), (.05, .62, -.05), .004, 4)
                with m.use('matte', '#555555'):
                    for i in range(4): qb(m, -.12, .025 + i * .015, .12, -.02, .032 + i * .015, .124)
            with m.at(.36, .78, 1.0, ry=PI / 2): pic(m, 'shop', 15, 0, 0, .3, .12, .005)
            with m.use('plastic', '#2050c0'): m.rod((.62, .97, .4), (.55, .97, .52), .006, 5)
    solid(m, -.35, -1.6, .5, 1.4, 1.0); solid(m, -.8, .2, -.35, .8, 1.0)


def banner(m, x, y, z, text, bg=RED, fg='#ffffff', ry=0, w=1.0, h=1.3, H=4.6):
    with m.at(x, y, z, ry=ry), fine(m):
        with m.use('matte', bg): qb(m, -w / 2, -h / 2, -.01, w / 2, h / 2, .01)
        LA.lettering(m, text, 0, 0, .03, 0, w * .95, h * .95, bg, fg, 'plain', False); LA.lettering(m, text, 0, 0, -.03, PI, w * .95, h * .95, bg, fg, 'plain', False)
        with m.use('metal', '#888888'):
            for s in (-.4, .4): m.rod((s * w, h / 2, 0), (s * w, H - y, 0), .004, 3)


def newsset(s, X, Z):
    """The lawn behind the statesman on the checkout television, out of sight beyond the wall."""
    r = random.Random(8)
    with fine(s):
        with s.use('dimglow', '#8aa8c8'): s.card(X, 0, Z - 4, 10, 5)
        with s.use('dimglow', '#3e6a30'): s.card(X, 0, Z - 3.95, 10, 1.3)
        for i in range(14):
            with s.use('dimglow', r.choice(['#2e5226', '#3a6028', '#28461e'])): s.ball(X - 4.5 + i * .7, 1.6 + r.uniform(0, 1.2), Z - 3.8, r.uniform(.6, 1.0), 8, sz=.2)
        with s.use('dimglow', '#d8d8d0'):
            qb(s, X + .8, 1.0, Z - 3.6, X + 3.5, 2.6, Z - 3.55)
        with s.use('dimglow', '#a8a8a0'):
            for i in range(5): qb(s, X + 1.0 + i * .5, 1.0, Z - 3.55, X + 1.12 + i * .5, 2.5, Z - 3.5)
        with s.use('dimglow', '#26384a'): s.ball(X - 1.8, 1.7, Z - 3.3, .8, 10, sy=.6, sz=.4); qb(s, X - 3.4, 1.65, Z - 3.35, X - 2.4, 1.8, Z - 3.25)
        with s.use('matte', '#3e6a30'): qb(s, X - 5, -.05, Z - 4, X + 5, 0, Z + 4)
        for i, (dx, a) in enumerate(((-.25, .4), (.2, -.3), (0, 0))):  # microphones
            with s.use('metal', '#222222'): s.rod((X + dx * 2, 1.0, Z + .7), (X + dx * .6, 1.38, Z + .4), .012, 5)
            with s.use('matte', ['#222222', '#803030', '#304080'][i]): s.ball(X + dx * .6, 1.4, Z + .39, .04, 8)
    fill(s, X, 2.4, Z + 2, 1.6, 8); fill(s, X + 1, 2.2, Z + 1.5, 1.2, 8, 1)


@reg
def market():
    X0, X1, Z0, Z1, H = -9., 11., -13., 13., 4.6
    s = interior('market', (X0, Z0, X1, Z1), H, 17, 1.5, view='la', probe=[-5, 1.6, 0], neglect=.15, clean=[[X0, Z0, X1, Z1]])
    s.meta['vb'] = [[X0, 0, Z0], [X1 + 12, H, Z1]]
    newsset(s, X1 + 7, 0)
    R_ = Rm(s, X0, Z0, X1, Z1, H)
    for x in (-6, -2, 6): R_.op('s', x, 3.6, 2.6, .4, t='win')
    R_.op('s', 2, 3.0, 2.6, 0, t='door')
    R_.shell(('plaster', '#e8e4da'), ('lino', '#d8d4c8'), ('acoustic', '#d8d8d4'), R_.ops, skirt='#8a8478', cornice=False)
    for k, o in R_.each():
        window(s, o, '#9a9c9c', 3, 1, mat='metal', light=0, sill=False, trim=False)
    for k in 'nsew':
        with R_.side(k):
            band(s, R_.len(k), R_.ops.get(k, []), 3.0, 3.5, 'paint', RED); band(s, R_.len(k), R_.ops.get(k, []), 3.55, 3.65, 'paint', '#e8a020')
    # rows of fluorescent tubes
    with fine(s):
        for x in np.arange(X0 + 1.5, X1, 2.6):
            with s.use('paint', '#eeeeee'): qb(s, x - .2, H - .08, Z0 + 1, x + .2, H, Z1 - 1, 't')
            with s.use('glow', '#f4f8ff'): qb(s, x - .14, H - .1, Z0 + 1.05, x + .14, H - .08, Z1 - 1.05, 't')
    for x in np.arange(X0 + 2.5, X1, 5):
        for z in np.arange(Z0 + 2.5, Z1, 5): fill(s, x, H - .6, z, 1.2, 9, 0); fill(s, x, H - .6, z, .8, 9, 1)
    for x, z in ((-6.5, -4), (-6.5, 3), (-1, 8), (4, 8), (2, -4)): s.light(x, 3.6, z, '#f0f4ff', .8, 10)
    # dairy along the west wall; the hero shelf is at z = -2
    GAPZ = -2.
    with s.at(X0, 0, 5, ry=PI / 2):  # local x runs toward -Z
        gx = 5 - GAPZ
        dairycase(s, 16, (gx - .45, gx + .45))
        for z in (-8, -2, 3): fill(s, 5 - z, 1.4, 1.3, .8, 5, 0)
    s.light(X0 + 1.4, 1.8, GAPZ, '#e0f0ff', .8, 6)
    with s.at(X0 + 1.2, 0, Z0): dairycase(s, 16, None, False)
    LA.lettering(s, 'DAIRY', X0 + .03, 3.25, -3, PI / 2, 4, .5, RED, '#ffffff', 'plain', False)
    LA.lettering(s, 'FRESH MEATS  ·  DELI', 0, 3.25, Z0 + .03, 0, 7, .5, RED, '#ffffff', 'plain', False)
    LA.lettering(s, 'VALUE GROCER', X1 - .03, 3.25, 0, -PI / 2, 6, .5, RED, '#ffffff', 'plain', False)
    # aisles
    for i, x in enumerate((-4.5, -1.2, 2.1, 5.4, 8.7)):
        with s.at(x, 0, -3.5): gondola(s, 11, near=i < 2)
        banner(s, x, 3.3, 2.6, f'{i + 1}\n' + ['SNACKS', 'CEREAL', 'CANNED', 'BAKING', 'SODA'][i], '#f4f0e4', '#203060', 0, 1.1, .6)
    banner(s, -6.3, 3.4, -7, 'MORE\nFOR\nLESS', ry=.3); banner(s, -6.3, 3.4, 3.5, 'SUPER\nSAVER', '#f0c020', RED, ry=-.3); banner(s, 0, 3.5, 5, 'OPEN\nALL NIGHT', ry=.2, w=1.4, h=1.0)
    # a jerky stand at the head of aisle one
    with s.at(-5.3, 0, 3.4, ry=-.8), fine(s):
        with s.use('metal', '#444444'): s.cyl(0, 0, 0, .02, 1.7, 6); s.cyl(0, 0, 0, .25, .03, 10)
        pic(s, 'shop', 13, 0, 1.75, .4, .4, .03)
        with s.use('matte', '#5a2a18'): qb(s, -.2, 1.55, .01, .2, 1.95, .025)
        for j in range(4):
            for a in range(4):
                with s.at(0, .6 + j * .24, 0, ry=a * PI / 2): pic(s, 'shop', 13, 0, 0, .16, .2, .12)
    s.post(-5.3, 3.4, .3, 1.5)
    # checkouts
    for i, x in enumerate((-6, -3, 0, 3, 6, 9)):
        with s.at(x, 0, 8): checkout(s, i + 1, hero=(x == -3))
    # carts, displays, odds and ends
    for i in range(4): s.prop('early_trolley', -8.2, 0, 10.5 + i * .4, 0, solid=False)
    s.solid(-8.6, 10, -7.8, 12.3, 1)
    s.prop('early_trolley', .6, 0, -5, .4); s.prop('early_trolley', 3.8, 0, 0, 2.8)
    s.prop('early_wetsign', -6.2, 0, -9.5, .5, solid=False)
    with s.at(3.5, 0, 4.6), fine(s):  # a pyramid of soda cases
        for j in range(4):
            for a in range(4 - j):
                for b in range(2): goodsbox(s, (a - (3 - j) / 2) * .42, j * .26, b * .3 - .15, .4, .25, .28, 20)
    s.solid(2.6, 4.2, 4.4, 5.0, 1)
    for x, z in ((-2.8, -10.6), (7, -11)): s.prop('early_box', x, 0, z, .3, 1.4)
    with s.at(X1, 0, -3, ry=-PI / 2), fine(s):  # freezers on the east wall
        with s.use(*WHITE): bx(s, -8, 0, 0, 8, 2.3, .8, skip='bd')
        for i in range(16):
            x = -7.5 + i
            with s.use('early_dairy', (.8, .85, 1.0)): s.card(x, .3, .81, .9, 1.8, (i / 16 * .7, 0, i / 16 * .7 + .25, 1))
            with s.use(*STEEL): qb(s, x + .35, 1.0, .81, x + .38, 1.5, .86)
    s.solid(X1 - .8, -11, X1, 5, 2.3)
    s.decal('scuff', -6, .005, 0, 2, 2, .5, True); s.decal('scuff', -2, .005, 6, 2, 2, .5, True)
    shelf_x = X0 + SHELF[2][1] - .08
    contract(s, dict(start=(-6.8, 5.0, N), door=(2, 12, N), aisle=(-6.6, 3, N), dairy=(-7.65, GAPZ, W_), jerky=(-6.0, 3.9, face_to(-6.0, 3.9, -5.3, 3.4)),
                     till=(-2.0, 8.55, W_), clerk=(-4.1, 8.0, E), till2=(1.0, 8.5, W_), x1=(-2.8, -4, W_), x2=(3.7, -6, E), x3=(-6.8, -9, W_), x4=(4, 4.0, S_), back=(-6.5, -10.5, S_)))
    for i in range(4): s.anchor(f'c{i}', shelf_x, GAPZ + .3 - i * .2, E, SHELF[2][0])
    s.anchor('pad', -3 + .52, 8.57, W_, .96)
    # the television's screen, in world space
    with s.at(-3, 1.3, 7.9, ry=PI / 2 - .5): p = s.w((0, .19, .128)); s.extra['tv'] = [round(float(v), 3) for v in p] + [round(PI / 2 - .5, 3), .26, .18]
    s.anchor('news', X1 + 7, 0, S_); cam(s, 'news', (X1 + 7.15, 1.62, 1.5), (X1 + 7, 1.55, 0), 30)
    cam(s, 'aisle', (-6.2, 1.6, -8), (-7.0, 1.3, 5), 50)
    cam(s, 'dairy', (-7.55, 1.38, GAPZ), (shelf_x, 1.3, GAPZ), 45)
    cam(s, 'till', (-.6, 1.7, 10.2), (-3.2, 1.3, 8.2), 50)
    cam(s, 'clerk', (-2.2, 1.65, 9.2), (-4.1, 1.55, 8.0), 38)
    s.extra['opts'] = dict(inside='fluor', ins=dict(bake=[.95, 1.0, 1.02], bakeI=1.3, lampI=.6, lamp=[.95, 1.0, 1.0], amb=.3, exp=1.0, sat=1.1, con=1.1))
    return fold(s)
