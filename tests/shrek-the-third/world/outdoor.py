"""Vehicles, street furniture, militaria and dockside props."""
from common import *
from nature import rock, log, endcap, clump, tuft, rdir, limb
from fixtures import shield, heater, lantern, pic_poly, coals

def out(name, variants=None, **kw): return model(name, 'outdoor', variants, **kw)

def wheels(M, spots, R, w=.08, m=OAK, spokes=10):
    for i, (x, z, r) in enumerate([(s[0], s[1], s[2] if len(s) > 2 else R) for s in spots]):
        with M.moving(f'wheel{i}', (x, r, z), kind='wheel', axis='x', r=r): wheel(M, r, x, r, z, w, m, spokes)

# ------------------------------------------------------------------ vehicles
@out('cart', ['empty', 'hay', 'goods', 'apples'])
def cart(M, v):
    m = 'planks:#8a6440'; y = .62
    wheels(M, [(-.82, -.2), (.82, -.2)], .55)
    M.rod((-.85, .55, -.2), (.85, .55, -.2), .04, IRON)
    M.box(1.4, .07, 1.9, 0, y, -.2, m)
    for s in (-1, 1):
        M.beam((s * .55, y - .06, -1.15), (s * .45, y - .02, 1.75), .08, .09, ROUGH)
        for z in (-1.1, -.2, .7): M.box(.07, .5, .07, s * .68, y, z, ROUGH)
        for k in range(2): M.box(.04, .16, 1.9, s * .7, y + .12 + k * .2, -.2, m)
        M.box(.06, y, .06, s * .5, 0, .6, ROUGH)
    for z in (-1.13, .73):
        for k in range(2): M.box(1.4, .16, .04, 0, y + .12 + k * .2, z, m)
    if v == 'hay': M.blob(.8, 0, y + .45, -.2, 'hay', sq=(.95, .6, 1.25), amp=.15, sub=3)
    if v == 'goods':
        barrel(M, -.3, y + .07, -.7, .28, .75, cheap=True); crate(M, .55, .55, .55, .32, y + .07, -.6, ry=.2); sack(M, -.25, y + .07, .2, .9); sack(M, .3, y + .07, .25, .8, lying=True, ry=1.2)
    if v == 'apples':
        M.box(1.3, .3, 1.8, 0, y + .07, -.2, 'flesh:#8a1a14', b=0); M.card(1.3, 1.8, 0, y + .375, -.2, 'pic:fruit', rx=-PI / 2)

@out('carriage', ['royal', 'coach', 'pumpkin'])
def carriage(M, v):
    body, trim, wc = {'royal': ('gloss:#f2ece0:t', GOLD, GOLD), 'coach': ('gloss:#5a1a20:t', BRASS, 'wood_painted:#c8a040'), 'pumpkin': ('satin:#f0e8d8:t', GOLD, GOLD)}[v]
    wheels(M, [(-.95, 1.2, .5), (.95, 1.2, .5), (-.95, -1.1, .68), (.95, -1.1, .68)], .6, .07, wc, 12)
    for z, r in ((1.2, .5), (-1.1, .68)): M.rod((-1, r, z), (1, r, z), .04, IRON)
    M.beam((0, .55, 1.3), (0, .7, -1.3), .12, .12, IRON); M.beam((0, .5, 1.3), (0, .7, 2.6), .07, .07, DARK)
    for s in (-1, 1):
        for z, r in ((1.0, .55), (-1.0, .7)): M.tube([(s * .6, r, z * 1.15), (s * .6, r + .5, z * 1.6), (s * .6, r + .75, z * 1.2), (s * .6, 1.0, z * .6)], .03, IRON, n=6, res=10)
    if v == 'pumpkin':
        M.lathe([(0, 0)] + [(math.sin(a) * 1.0, .85 - math.cos(a) * .85) for a in [i / 12 * PI for i in range(1, 12)]] + [(0, 1.7)], 0, .85, 0, body, n=40, wob=lambda a, h, r: r * (1 + .07 * math.cos(a * 10)), sc=(.95, 1, 1.1), crease=120, keep=True)
        M.tube([(0, 2.5, 0), (.05, 2.75, 0), (.25, 2.85, 0), (.3, 2.7, 0)], [.1, .07, .05, .03], GOLD, res=8)
        for s in (-1, 1):
            with M.at(s * .98, 1.75, 0, ry=s * PI / 2):
                M.ext([(math.cos(a) * .42, math.sin(a) * .5) for a in [i / 20 * TAU for i in range(20)]], .1, m='window', b=0)
                M.tube([(math.cos(a) * .44, math.sin(a) * .52, .05) for a in [i / 20 * TAU for i in range(20)]], .04, GOLD, n=6, closed=True)
    else:
        side = [(-.7, .85), (.7, .85), (1.0, 1.2), (1.1, 1.7), (1.05, 2.5), (-1.05, 2.5), (-1.1, 1.7), (-1.0, 1.2)]
        M.ext(side, 1.5, m=body, ry=PI / 2, b=.06, seg=2)
        M.cushion(1.7, .3, 2.3, 0, 2.45, 0, body if v == 'coach' else 'gloss:#e8dcc0', .5, 6)
        M.box(1.62, .06, 2.2, 0, 2.46, 0, trim, b=.02); M.box(1.56, .05, 2.24, 0, 1.62, 0, trim, b=.01)
        for s in (-1, 1):
            with M.at(s * .755, 0, 0, ry=s * PI / 2):
                for x, w in ((-.68, .42), (0, .62), (.68, .42)):
                    M.box(w, .6, .02, x, 1.78, 0, 'window', b=0); M.frame(rrect(w + .08, .68, .06, 2, False), [(a, b + .04) for a, b in rrect(w, .6, .04, 2, False)], .04, x, 1.74, .01, trim, b=0)
                    M.box(w * .25, .58, .03, x - w * .36, 1.79, .005, f'velvet:{RED}', b=0)
                M.frame([(-.4, 1.0), (.4, 1.0), (.4, 2.42), (-.4, 2.42)], [(-.37, 1.03), (.37, 1.03), (.37, 2.39), (-.37, 2.39)], .03, m=trim, b=0)
                if v == 'royal': shield(M, 0, 1.32, .02, .42, 'crest1')
                M.box(.5, .04, .25, 0, .62, .12, IRON)
            for z in (-1, 1): M.lathe([(0, 0), (.06, .05), (.03, .12), (.05, .18), (0, .3)], s * .72, 2.5, z * 1.02, trim, n=8)
        if v == 'royal':
            M.lathe([(0, 0), (.2, 0), (.25, .2), (.15, .14), (0, .3)], 0, 2.72, 0, GOLD, n=10)
    # driver's box
    M.box(1.1, .1, .5, 0, 1.35, 1.55, DARK); M.cushion(1.0, .12, .45, 0, 1.45, 1.55, f'velvet:{RED}', .5, 4); M.box(1.1, .4, .06, 0, 1.45, 1.3, DARK)
    M.beam((0, .7, 1.2), (0, 1.35, 1.55), .1, .1, IRON); M.box(1.0, .05, .4, 0, .95, 1.95, DARK, rx=.4)
    for s in (-1, 1): lantern(M, s * .72, 1.9, 1.25, .7, BRASS)

@out('wagon', ['covered', 'caravan', 'open'])
def wagon(M, v):
    wheels(M, [(-1.1, 1.5, .55), (1.1, 1.5, .55), (-1.1, -1.4, .7), (1.1, -1.4, .7)], .6, .1)
    y = .85; L = 4.0; W = 1.9
    for z, r in ((1.5, .55), (-1.4, .7)): M.box(2.2, .1, .12, 0, r - .05, z, ROUGH); M.box(1.4, y - r, .14, 0, r, z, ROUGH)
    M.box(W, .1, L, 0, y, 0, PLANK); M.beam((0, .6, 1.6), (0, .5, 3.2), .1, .1, ROUGH)
    if v == 'caravan':
        c = 'wood_painted:#2e6a6a:t'
        M.box(W, 1.7, L - .4, 0, y + .1, -.2, c, b=.03)
        M.ext([(math.cos(a) * 1.15, math.sin(a) * .55) for a in [i / 12 * PI for i in range(13)]], L - .1, 0, y + 1.78, -.2, 'wood_painted:#8a2a24', b=.03)
        for s in (-1, 1):
            for z in (-1.1, .5):
                M.box(.04, .6, .6, s * W / 2, y + .8, z, 'window', b=0)
                with M.at(s * (W / 2 + .02), y + .75, z, ry=s * PI / 2): M.frame(rrect(.72, .72, .02, 1, False), [(a, b + .06) for a, b in rrect(.6, .6, .02, 1, False)], .05, m='wood_painted:#e0b040', b=0)
            M.box(.05, .1, L - .4, s * W / 2, y + .4, -.2, 'wood_painted:#e0b040')
        M.ext(arch(.8, 1.5), .05, 0, y + .15, L / 2 - .4, 'wood_painted:#e0b040'); M.cyl(.08, .8, .5, y + 2, -1.2, IRON)
        return
    for s in (-1, 1):
        for k in range(3): M.box(.05, .17, L, s * (W / 2 + k * .03), y + .1 + k * .18, 0, 'planks:#7a5a3a' if v == 'open' else 'wood_painted:#4a6a7a:t')
        for k in range(3): M.box(W, .17, .05, 0, y + .1 + k * .18, s * L / 2, PLANK)
        for i in range(5): M.box(.08, .6, .08, s * (W / 2 + .05), y + .05, -L / 2 + .1 + i * (L - .2) / 4, ROUGH)
    if v == 'covered':
        def fn(u, t):
            a = lerp(-.25, PI + .25, u); z = (t - .5) * (L + .1); sag = 1 - .035 * abs(math.sin(t * PI * 4)); fl = 1 + .08 * abs(t - .5) ** 2 * 4
            return (math.cos(a) * 1.08 * sag * fl, y + .75 + math.sin(a) * 1.55 * sag, z * (1 + .06 * max(0, math.sin(a))))
        P = M.grid(lambda u, t: fn(1 - u, t), 16, 16, 'canvas:#e6dcc4', two=True)
        for i in range(5):
            z = (i / 4 - .5) * L * .96; M.tube([(math.cos(a) * 1.04, y + .6 + max(0, math.sin(a)) * 1.68 + min(0, math.sin(a)), z) for a in [lerp(-.1, PI + .1, k / 12) for k in range(13)]], .025, PINE, n=5)
    else:
        for i in range(3): barrel(M, -.45 + (i % 2) * .9, y + .1, -1.3 + i * .5, .32, .9, cheap=True)
        crate(M, .8, .8, .8, .3, y + .1, .9); sack(M, -.4, y + .1, 1.0)

# ------------------------------------------------------------------ street
def awning(M, w, d, y0, y1, z0, c1, c2='#f0e8d8', n=8, x=0):
    """Striped canopy sloping down toward +Z with a scalloped valance."""
    for i in range(n):
        a, b = x - w / 2 + w * i / n, x - w / 2 + w * (i + 1) / n; m = f'canvas:{c1}:t' if i % 2 == 0 else f'canvas:{c2}'
        M.grid(lambda u, v: (lerp(a, b, u), lerp(y1, y0, v) - .04 * math.sin(v * PI) * math.sin(u * PI), lerp(z0 + d, z0, v)), 2, 3, m, two=True)
        P = M.grid(lambda u, v: (lerp(a, b, u), y1 - (1 - v) * (.12 + .1 * math.sin(u * PI)), z0 + d), 4, 1, m, two=True); P.wind = [.3 if p.y < y1 - .05 else 0 for p in P.v]

@out('stall', ['fruit', 'bread', 'pottery', 'cloth'])
def stall(M, v):
    c = {'fruit': '#b8322a', 'bread': '#c88a2a', 'pottery': '#2a5a8a', 'cloth': '#6a3a8a'}[v]; W, D = 2.9, 1.8
    for sx in (-1, 1):
        M.box(.1, 2.75, .1, sx * (W / 2 - .1), 0, -D / 2 + .1, ROUGH); M.box(.1, 2.3, .1, sx * (W / 2 - .1), 0, D / 2 - .2, ROUGH)
        M.beam((sx * (W / 2 - .1), 2.72, -D / 2 + .1), (sx * (W / 2 - .1), 2.28, D / 2 - .2), .07, .07, ROUGH)
    awning(M, W + .2, D + .3, 2.82, 2.25, -D / 2, c)
    M.box(W - .2, .06, .8, 0, .86, .45, PLANK); planks(M, W - .3, .86, .04, 10, 0, 0, .8, 'planks:#8a6440')
    for s in (-1, 1): M.box(.04, .86, .7, s * (W / 2 - .17), 0, .45, PLANK)
    M.box(W - .3, .04, .4, 0, 1.3, -.7, PLANK); M.box(W - .3, .04, .4, 0, .7, -.7, PLANK)
    y = .92
    if v == 'fruit':
        for i, col in enumerate(['#c0201a', '#e88a1a', '#8aaa2a', '#e8c82a']):
            x = -1.0 + i * .67
            with M.at(x, y, .45, rx=.25):
                M.box(.6, .03, .5, m=PINE); [M.box(.6, .12, .03, 0, 0, s * .25, PINE, b=0) for s in (-1, 1)]; [M.box(.03, .12, .5, s * .3, 0, 0, PINE, b=0) for s in (-1, 1)]
                for k in range(12 if M.hi else 4): M.ball(.065 if M.hi else .13, (k % 4 - 1.5) * .13 if M.hi else (k - 1.5) * .13, .09 + (k % 2) * .02, (k // 4 - 1) * .14 if M.hi else 0, 'flesh:' + col, n=7)
        for i in range(3): M.ball(.16, -.8 + i * .8, 1.48, -.7, 'flesh:#4a7a2a', sq=(1.2, 1, 1), n=10)
    elif v == 'bread':
        for i in range(8): loaf(M, -1.05 + (i % 4) * .7, y, .28 + (i // 4) * .32, 1.3, M.rnd(0, 3))
        for i in range(6): loaf(M, -1.1 + i * .44, 1.34, -.7, 1.2, .3)
        for i in range(5): M.ball(.05, -.9 + i * .45, .9, -.7, 'flesh:#c08040', sq=(1, 4, 1), n=6, rz=(i - 2) * .08)
    elif v == 'pottery':
        for i in range(9):
            x = -1.1 + (i % 5) * .55; z = .3 + (i // 5) * .35; pot(M, x * (1 if i < 5 else 1.1) + (.27 if i > 4 else 0), y, z, .7 + (i % 3) * .25, [CLAY, 'ceramic:#3a6aa0', 'ceramic:#d8c8a0', 'ceramic:#5a8a5a'][i % 4], i % 3)
        for i in range(6): pot(M, -1.1 + i * .44, 1.34, -.7, .9, ['ceramic:#a84a3a', CLAY, 'ceramic:#e0e0e8'][i % 3], (i + 1) % 3)
    else:
        cols = ['#b8322a', '#2a5a8a', '#d8a030', '#3a7a4a', '#8a4a9a', '#e8e0d0', '#d86a8a']
        for i in range(7): M.cyl(.09, .7, -1.1 + i * .36, y + .09, .1, 'linen:' + cols[i], rx=PI / 2, n=10)
        for i in range(4): M.cyl(.09, .7, -.9 + i * .6, y + .25, .1, 'linen:' + cols[(i + 3) % 7], rx=PI / 2, n=10)
        for i in range(5): M.drape(.45, 1.0, -1.1 + i * .55, 2.4, -.72, 'linen:' + cols[(i * 2) % 7], folds=4, depth=.03)

def pot(M, x, y, z, s, m, k=0):
    P = [[(0, 0), (.08, 0), (.14, .12), (.12, .22), (.06, .28), (.08, .33), (.06, .33), (0, .28)], [(0, 0), (.1, 0), (.15, .08), (.16, .14), (.14, .14), (0, .05)], [(0, 0), (.07, 0), (.1, .15), (.05, .3), (.04, .4), (.06, .44), (0, .42)]][k]
    M.lathe([(r * s, h * s) for r, h in P], x, y, z, m, n=12, crease=70)

@out('well', relief=1)
def well(M, v):
    M.lathe([(.95, 0), (.95, .8), (1.0, .82), (1.0, .95), (.68, .95), (.68, .2), (0, .2)], m='stone_rough', n=20, mats=[None, TRIM, TRIM, TRIM, 'stone_rough:#555555', 'stone_rough'], crease=40)
    M.cyl(.68, .02, 0, .4, 0, 'gloss:#1a3a44', n=16, b=0)
    for s in (-1, 1): M.box(.14, 1.5, .14, s * .84, .93, 0, ROUGH)
    for s in (-1, 1):
        with M.at(0, 2.55, s * .42, rx=s * .62): M.box(2.3, .07, 1.15, 0, 0, 0, 'shingles:u0.6', c=True)
    M.box(2.4, .1, .1, 0, 2.84, 0, ROUGH)
    for s in (-1, 1): M.ext([(-.6, 0), (.6, 0), (0, .42)], .05, s * .84, 2.4, 0, PLANK, ry=PI / 2)
    with M.moving('winch', (0, 1.75, 0), kind='hinge', axis='x', angle=12.):
        M.cyl(.08, 1.8, -.9, 1.75, 0, OAK, rz=-PI / 2, n=10); M.cyl(.11, .5, -.25, 1.75, 0, 'rope', rz=-PI / 2, n=10)
        M.box(.04, .3, .04, 1.0, 1.5, 0, IRON); M.rod((.9, 1.75, 0), (1.02, 1.75, 0), .02, IRON); M.rod((1.0, 1.52, 0), (1.2, 1.52, 0), .025, OAK)
    M.rod((0, 1.7, .1), (0, 1.35, .1), .012, 'rope', n=4); bucket(M, 0, 1.08, .1, .9)

def bucket(M, x, y, z, s=1., m='wood_fine:#8a6040'):
    with M.at(x, y, z, sc=s):
        M.lathe([(0, 0), (.12, 0), (.16, .28), (.145, .28), (.11, .03), (0, .03)], m=m, n=14)
        hoop(M, .128, .05, .025, .006, n=14); hoop(M, .152, .21, .025, .006, n=14)
        M.tube([(-.16, .26, 0), (-.1, .42, 0), (0, .46, 0), (.1, .42, 0), (.16, .26, 0)], .008, IRON, n=4, res=8)

def frog_king(M, s=1., m='marble', y=0):
    """Seated frog monarch with crown and sceptre, about 2.4 m tall at s=1."""
    with M.at(0, y, 0, sc=s):
        B = lambda r, x, yy, z, sq=(1, 1, 1), **k: M.ball(r, x, yy, z, m, sq=sq, n=16, **k)
        B(.62, 0, .75, 0, (1, 1.15, .9)); B(.5, 0, .7, .22, (1, 1.1, .8))
        B(.55, 0, 1.55, .08, (1.15, .72, .95))
        M.tube([(-.5, 1.47, .3), (-.25, 1.42, .55), (0, 1.41, .62), (.25, 1.42, .55), (.5, 1.47, .3)], .025, m + ':d0.5', n=5, res=10)
        for sx in (-1, 1):
            B(.17, sx * .3, 1.86, .22); M.ball(.08, sx * .33, 1.88, .36, m + ':d0.6', n=8)
            B(.3, sx * .55, .4, .1, (.8, 1, 1.3)); B(.2, sx * .6, .08, .5, (1.2, .4, 1.6))
            for k in (-1, 0, 1): B(.07, sx * .6 + k * .14, .06, .82, (1, .7, 1.3))
        M.tube([(-.5, 1.15, .1), (-.72, .85, .3), (-.5, .7, .55)], [.14, .12, .1], m, n=8, res=6); B(.13, -.48, .7, .58)
        M.tube([(.5, 1.15, .1), (.8, .95, .25), (.85, 1.2, .5)], [.14, .12, .1], m, n=8, res=6); B(.13, .85, 1.22, .52)
        M.cyl(.035, 1.9, .87, .3, .55, m, n=8); M.ball(.1, .87, 2.25, .55, m, n=10); M.lathe([(0, 0), (.08, .1), (0, .3)], .87, 2.32, .55, m, n=8)
        # cape and crown
        M.grid(lambda u, v: (math.sin(lerp(1.6, TAU - 1.6, u)) * lerp(1.0, .5, v) * (1 + .05 * math.sin(u * 40)), lerp(.05, 1.35, v), math.cos(lerp(1.6, TAU - 1.6, u)) * lerp(.85, .45, v) - .05), 24, 6, m, two=True)
        M.ring(.5, .08, 0, 1.3, 0, m, n=18, k=6)
        M.lathe([(.26, 1.88), (.3, 2.05), (.27, 2.05), (.24, 1.9)], 0, 0, 0, m, n=16)
        for i in range(7): a = i / 7 * TAU; M.cone(.06, .2, math.sin(a) * .28, 2.02, math.cos(a) * .28, m, n=6); M.ball(.035, math.sin(a) * .28, 2.23, math.cos(a) * .28, m, n=6)

@out('statue', ['frog', 'knight', 'bronze'])
def statue(M, v):
    m = 'bronze' if v == 'bronze' else 'marble:#d8d2c4'
    M.box(1.5, .25, 1.5, m=TRIM, b=.03); M.box(1.15, .8, 1.15, 0, .25, 0, STONE if v != 'knight' else TRIM, b=.02); M.box(1.4, .15, 1.4, 0, 1.05, 0, TRIM, b=.04)
    M.box(.6, .35, .03, 0, .48, .58, BRASS, b=.01)
    if v == 'knight': knight(M, 1.2, 1.15, m, m, stone=True)
    else: frog_king(M, .95, 'marble' if v == 'frog' else 'brass', 1.2)

def knight(M, y=0., s=1., m=STEEL, j='chainmail', stone=False, plume=RED, pole=False):
    """Standing armoured figure, 1.95 m at s=1, holding a sword point down."""
    with M.at(0, y, 0, sc=s):
        for sx in (-1, 1):
            x = sx * .13
            M.ball(.09, x, .06, .06, m, sq=(.9, .7, 1.7), n=10)
            M.lathe([(.055, .08), (.06, .2), (.075, .36), (.06, .48)], x, 0, 0, m, n=10); M.ball(.075, x, .52, .02, m, n=10)
            M.lathe([(.065, .54), (.09, .75), (.1, .95)], x, 0, 0, m, n=10)
            M.ball(.13, sx * .27, 1.45, 0, m, sq=(1.1, .8, 1.1), n=12)
            hand = ((sx * .36, 1.1, .22) if sx > 0 else (sx * .32, .92, .06)) if pole else (sx * .07, 1.08 + sx * .04, .32)
            M.tube([(sx * .28, 1.42, 0), (sx * .33, 1.15, .06), hand], [.065, .06, .05], m, n=8, res=6); M.ball(.065, sx * .33, 1.15, .06, m, n=8); M.ball(.06, *hand, m, n=8)
        M.lathe([(.2, .78), (.24, .8), (.19, 1.0), (.17, 1.05)], m=m, n=14, sc=(1, 1, .75))
        M.lathe([(.16, 1.02), (.18, 1.1), (.23, 1.3), (.22, 1.42), (.12, 1.52), (.08, 1.56)], m=m, n=16, sc=(1, 1, .72), crease=80)
        M.lathe([(.1, 1.5), (.11, 1.56), (.08, 1.6)], m=j, n=10)
        M.lathe([(0, 1.56), (.11, 1.58), (.135, 1.68), (.135, 1.8), (.1, 1.9), (0, 1.94)], m=m, n=14, sc=(1, 1, 1.15), crease=80)
        if not stone:
            M.box(.2, .025, .05, 0, 1.74, .135, 'matte:#0a0a0a', b=0); M.box(.02, .2, .03, 0, 1.6, .155, m, b=0)
            M.tube([(0, 1.92, .05), (0, 2.05, -.05), (0, 2.0, -.22), (0, 1.8, -.3)], [.03, .07, .06, .01], f'velvet:{plume}:t', n=8, res=8)
            M.ring(.175, .02, 0, 1.04, 0, GOLD, n=14, k=4, sc=(1, 1, .75))
        if pole:
            with M.at(.37, 0, .23): spear(M, 2.1, 'halberd')
            return
        M.ext([(-.035, 0), (.035, 0), (.03, -.85), (0, -.95), (-.03, -.85)], .015, 0, .98, .33, m, b=.004)
        M.box(.3, .035, .05, 0, .97, .33, m if stone else GOLD); M.cyl(.02, .2, 0, 1.0, .33, m if stone else 'leather', n=6); M.ball(.035, 0, 1.22, .33, m if stone else GOLD, n=8)

@out('suit_of_armour', ['a', 'gold', 'halberd'])
def suit_of_armour(M, v):
    M.box(.7, .1, .6, m=DARK, b=.02)
    knight(M, .1, .95, 'gold' if v == 'gold' else STEEL, 'chainmail', plume=BLUE if v == 'halberd' else RED, pole=v == 'halberd')

@out('fountain', ['classic', 'frog'], toggle='invert')
def fountain(M, v):
    st = 'stone_trim:#d8ccb4'
    M.lathe([(2.5, 0), (2.5, .12), (2.35, .15), (2.3, .55), (2.42, .6), (2.42, .72), (2.05, .72), (2.05, .2), (0, .2)], m=st, n=8 if v == 'classic' else 32, smooth=v != 'classic', crease=40)
    M.lathe([(2.06, .56), (0, .56)], m='gloss:#2a5a6a', n=8 if v == 'classic' else 32)
    M.mark('water', 0, .6, 0, radius=2.05)
    M.lathe([(0, .2), (.6, .2), (.55, .7), (.35, .9), (.28, 1.4), (.4, 1.55), (1.0, 1.75), (1.25, 1.95), (1.2, 2.02), (1.1, 1.95), (0, 1.85)], m=st, n=24, wob=(lambda a, h, r: r * (1 + .04 * math.cos(a * 12))) if M.hi else None)
    M.lathe([(1.12, 1.96), (0, 1.96)], m='gloss:#3a7a8a', n=24)
    if v == 'frog': frog_king(M, .62, 'marble', 1.9); M.mark('fountain', 0, 2.78, .42, height=.12, jets=0, drop=.85, rate=.4); return
    M.lathe([(0, 1.9), (.22, 1.9), (.15, 2.3), (.2, 2.6), (.6, 2.8), (.7, 2.95), (.62, 2.95), (0, 2.88)], m=st, n=20)
    M.lathe([(.63, 2.93), (0, 2.93)], m='gloss:#3a7a8a', n=20)
    M.lathe([(0, 2.9), (.12, 2.9), (.08, 3.1), (.14, 3.25), (0, 3.45)], m=st, n=12)
    M.mark('fountain', 0, 3.4, 0, height=.8, jets=6, spread=.22, drop=.47)
    M.mark('fountain', 0, 2.0, 0, height=.03, jets=12, ring=1.27, drop=1.4, scale=.8, rate=.6)

@out('pillar', ['round', 'square', 'marble', 'ruin'], relief=1)
def pillar(M, v):
    m = {'round': STONE, 'square': STONE, 'marble': 'marble', 'ruin': 'castle_stone_mossy'}[v]; t = 'marble' if v == 'marble' else TRIM
    M.box(1.1, .3, 1.1, m=t, b=.03)
    if v == 'square':
        M.box(.85, 5.3, .85, 0, .3, 0, m, b=0); M.box(1.0, .15, 1.0, 0, 5.55, 0, t, b=.03); M.box(1.15, .3, 1.15, 0, 5.7, 0, t, b=.03); return
    H = 2.6 if v == 'ruin' else 5.5
    M.lathe([(.55, .3), (.56, .38), (.48, .45), (.5, .52), (.43, .6)], m=t, n=20)
    fl = (lambda a, h, r: r * (1 - .05 * (round(a / TAU * 32) % 2))) if v == 'marble' and M.hi else None
    P = M.lathe([(.43, .6), (.44, H * .4), (.38, H)], m=m, n=32 if fl else 20, wob=fl, crease=20 if fl else 60)
    if v == 'ruin':
        for i, p in enumerate(P.v):
            if p.y > H - .01: p.y += .5 * math.sin(math.atan2(p.x, p.z) * 2 + 1) + .3 * p.x
        M.blob(.36, 0, H - .1, 0, m, sq=(1, .5, 1), sub=2); rock(M, .4, .9, .2, .4, m=m, seed=3, sub=2); return
    M.lathe([(.38, 5.5), (.42, 5.52), (.42, 5.58), (.4, 5.6), (.55, 5.8)], m=t, n=20); M.box(1.15, .2, 1.15, 0, 5.8, 0, t, b=.03)

@out('flag', ['red', 'blue', 'pennant'])
def flag(M, v):
    c = {'red': '#a3202c', 'blue': '#2a4a90', 'pennant': '#d8a020'}[v]
    M.cyl(.18, .2, m=TRIM, n=10); M.cyl(.05, 4.9, m='wood_painted:#e8e0d0', r2=.035, n=8); M.ball(.08, 0, 4.95, 0, GOLD, n=8)
    kind = 'pennant' if v == 'pennant' else 'flag'; size = [1.8, .8] if kind == 'pennant' else [1.6, 1.05]
    M.mark('cloth', .04, 4.85, 0, kind=kind, size=size, color=c, emblem='crown' if v == 'red' else 'star')
    with M.moving('cloth', kind='none'):
        w, h = size; M.grid(lambda u, vv: (.04 + u * w, 4.85 - h + vv * h * (1 - u * .9 if kind == 'pennant' else 1) + (h * .45 * u if kind == 'pennant' else 0), math.sin(u * 7) * .08 * u), 8, 2, f'linen:{c}:t', two=True, wind=lambda u, vv: u * 1.5, noao=True)

@out('bunting', ['party', 'royal'], surface='cloth')
def bunting(M, v):
    M.ground = False; M.meta['ao'] = False
    cols = ['#d83a3a', '#f0c030', '#3a7ad0', '#4aa04a', '#f08a30', '#f4f0e8'] if v == 'party' else ['#8a1a2a', '#e0b040', '#2a3a7a']
    sag = lambda t: (lerp(-4, 4, t), 1 - 2.4 * t * (1 - t), 0)
    M.tube([sag(i / 16) for i in range(17)], .012, 'rope', n=4)
    n = 18
    for i in range(n):
        a, b = V(sag((i + .1) / n)), V(sag((i + .9) / n)); tip = (a + b) / 2 + V((0, -.5, .03))
        M.add([a, tip, b], [(0, 1, 2)], f'linen:{cols[i % len(cols)]}' + (':t' if i % 2 == 0 else ''), two=True, wind=[0, 1.2, 0], smooth=False)

def arrow_board(L=.9, h=.22): return [(0, -h / 2), (L - h / 2, -h / 2), (L, 0), (L - h / 2, h / 2), (0, h / 2)]

@out('signpost', ['a', 'single', 'keepout'])
def signpost(M, v):
    M.box(.12, 2.4 if v != 'keepout' else 1.5, .12, m=ROUGH, b=.02)
    if v == 'keepout':
        with M.at(0, 1.25, .08, rz=.06): M.box(1.0, .6, .05, m=WORN, c=True); M.card(.96, .56, 0, 0, .028, 'pic:keepout')
        return
    M.cone(.1, .12, 0, 2.4, 0, ROUGH, n=4, ry=PI / 4)
    for i, (y, a) in enumerate(([(2.1, .2), (1.8, 2.6), (1.5, -1.2)] if v == 'a' else [(2.0, 0)])):
        with M.at(0, y, 0, ry=a):
            M.ext(arrow_board(), .04, .02, 0, .08, 'wood_light:#b08a58', b=.01, rz=M.rnd(-.05, .05))
            if M.hi:
                for k in range(5): M.box(.07, .07 if k % 2 else .09, .05, .2 + k * .11, -.04, .08, 'matte:#3a2414', b=0)

SIGNS = ['mug', 'bread', 'shoe', 'potion', 'crown', 'sword', 'apple', 'boot']
@out('sign_hanging', SIGNS)
def sign_hanging(M, v):
    """Hangs from a bracket; the wall is at x = -.6 and the board faces ±Z."""
    M.ground = False
    M.box(.04, .5, .12, -.6, .5, 0, BLACK); M.box(1.25, .04, .04, .02, .93, 0, BLACK); M.beam((-.6, .55, 0), (-.15, .94, 0), .025, .025, BLACK)
    if M.hi: scroll(M, -.42, .82, 0, .09, .01, BLACK)
    M.ball(.035, .66, .95, 0, GOLD, n=6)
    with M.moving('board', (.1, .93, 0), kind='sway', axis='x', amp=.06):
        for x in (-.2, .4): M.rod((x, .93, 0), (x, .78, 0), .008, BLACK, n=4)
        M.ext(rrect(.86, .74, .08, 3), .05, .1, .42, 0, DARK, b=.012)
        M.card(.76, .64, .1, .42, .027, f'pic:sign_{v}'); M.card(.76, .64, .1, .42, -.027, f'pic:sign_{v}', ry=PI)

@out('fence', ['rail', 'picket', 'iron', 'wall', 'wattle'])
def fence(M, v):
    if v == 'rail':
        for x in (-1.45, 0, 1.45): M.box(.12, 1.15, .12, x, -.05, 0, 'timber:#7a6450', rz=M.rnd(-.03, .03), b=.02)
        for y in (.45, .9): M.box(3.05, .1, .05, 0, y, .08, 'planks_worn', rz=M.rnd(-.015, .015), b=.01)
    elif v == 'picket':
        m = 'wood_painted:#f0ece0:t'
        for y in (.3, .75): M.box(3, .07, .04, 0, y, -.03, m, b=0)
        for i in range(15): M.ext([(-.06, 0), (.06, 0), (.06, .95), (0, 1.08), (-.06, .95)], .03, -1.4 + i * .2, 0, 0, m, b=.006)
    elif v == 'iron':
        M.box(3, .25, .25, m=STONE, b=.02)
        for y in (.4, 1.0): M.box(3, .04, .04, 0, y, 0, BLACK, b=0)
        for i in range(20 if M.hi else 10):
            x = -1.5 + (i + .5) * 3 / (20 if M.hi else 10); M.box(.025, 1.0, .025, x, .25, 0, BLACK, b=0)
            if M.hi: M.lathe([(0, 0), (.035, .05), (0, .16)], x, 1.22, 0, GOLD, n=4)
    elif v == 'wall':
        M.box(3, .9, .5, m='stone_rough', b=0)
        for i in range(6): M.box(.52, .16, .6, -1.25 + i * .5, .9, 0, 'stone_trim:#a09888', b=.04, ry=M.rnd(-.04, .04))
    else:
        for i in range(7): M.cyl(.035, 1.1, -1.5 + i * .5, 0, 0, 'bark', n=5)
        for k in range(9 if M.hi else 1):
            if M.lod: M.box(3, .9, .06, 0, .1, 0, 'wicker:#6a5038'); break
            M.tube([(-1.5 + i * .25, .15 + k * .1, .04 * math.sin(i * PI / 2 + k * PI)) for i in range(13)], .03, 'bark:#7a6048', n=4)

@out('bridge', ['wood', 'stone', 'rope'])
def bridge(M, v):
    """Deck runs along Z; its ends meet the ground at y = 0."""
    L, W = 10., 3.
    if v == 'stone':
        rise = lambda z: 1.2 * math.cos(z / L * PI)
        top = [(z, rise(z)) for z in [lerp(L / 2, -L / 2, i / 16) for i in range(17)]]
        under = [(math.cos(a) * 3.4, -1.5 + math.sin(a) * 2.2) for a in [lerp(PI, 0, i / 14) for i in range(15)]]
        M.ext([(-L / 2, -1.5)] + under + [(L / 2, -1.5)] + top, W + .4, m=STONE, ry=-PI / 2, b=0)
        M.grid(lambda u, t: ((u - .5) * W, rise(lerp(L / 2, -L / 2, t)) + .02, lerp(L / 2, -L / 2, t)), 1, 16, 'cobble')
        for s in (-1, 1):
            M.ext(top[::-1] + [(z, y + .7) for z, y in top], .3, s * (W / 2 + .05), 0, 0, STONE, ry=-PI / 2, b=0)
            M.ext([(z, y + .7) for z, y in top[::-1]] + [(z, y + .82) for z, y in top], .4, s * (W / 2 + .05), 0, 0, TRIM, ry=-PI / 2, b=.02)
        return
    M.meta['surface'] = 'wood'
    if v == 'rope':
        sag = lambda z: -.8 * math.cos(z / L * PI) + .8
        for i in range(30):
            z = -L / 2 + (i + .5) * L / 30; M.box(1.8, .05, .28, 0, sag(z) - .05, z, WORN, rx=-math.atan(.8 * PI / L * math.sin(z / L * PI)), ry=M.rnd(-.03, .03), b=0)
        for s in (-1, 1):
            for h in (0, 1.0): M.tube([(s * .95, sag(z) + h - (.15 * math.cos(z / L * PI) if h else 0), z) for z in [lerp(-L / 2, L / 2, i / 16) for i in range(17)]], .03, 'rope', n=5)
            for i in range(11): z = -L / 2 + i; M.rod((s * .95, sag(z), z), (s * .95, sag(z) + 1 - .15 * math.cos(z / L * PI), z), .012, 'rope', n=4)
            for e in (-1, 1): M.cyl(.1, 2.2, s * 1.0, -.2, e * L / 2, ROUGH, n=8)
        return
    rise = lambda z: .5 * math.cos(z / L * PI)
    n = 36 if M.hi else 12
    for i in range(n):
        z = -L / 2 + (i + .5) * L / n; M.box(W + M.rnd(-.05, .05), .07, L / n - .02, 0, rise(z) - .07, z, 'deck' if i % 3 else PLANK, rx=-math.atan(.5 * PI / L * math.sin(z / L * PI)), b=.01 if M.hi else 0)
    for s in (-1, 1):
        M.tube([(s * 1.1, rise(z) - .2, z) for z in [lerp(-L / 2, L / 2, i / 10) for i in range(11)]], .13, ROUGH, n=4)
        M.tube([(s * 1.45, rise(z) + 1.0, z) for z in [lerp(-L / 2, L / 2, i / 10) for i in range(11)]], .05, ROUGH, n=6)
        M.tube([(s * 1.45, rise(z) + .5, z) for z in [lerp(-L / 2, L / 2, i / 10) for i in range(11)]], .03, ROUGH, n=5)
        for i in range(6):
            z = lerp(-L / 2 + .1, L / 2 - .1, i / 5); M.box(.14, 1.3 + (1.5 if i in (1, 4) else 0), .14, s * 1.45, rise(z) - .2 - (1.5 if i in (1, 4) else 0), z, ROUGH)

# ------------------------------------------------------------------ arms and training
def spear(M, L=2.2, kind='spear'):
    M.cyl(.018, L, m=PINE, n=6, b=0)
    if kind == 'spear': M.lathe([(.02, L - .05), (.025, L), (.045, L + .1), (0, L + .32)], m=STEEL, n=4, sc=(1, 1, .3), smooth=False)
    else:
        M.lathe([(.02, L), (0, L + .35)], m=STEEL, n=4); M.ext([(0, -.1), (.12, -.08), (.24, -.2), (.27, 0), (.24, .2), (.12, .08), (0, .1)], .012, 0, L - .12, 0, STEEL, b=.003); M.ext([(0, -.03), (-.16, 0), (0, .04)], .015, 0, L - .12, 0, STEEL, b=0)

def sword_up(M, L=.8):
    M.cyl(.016, .18, 0, 0, 0, 'leather:#3a2018', n=6); M.ball(.03, 0, -.01, 0, BRASS, n=6); M.box(.22, .03, .04, 0, .18, 0, BRASS, b=.008)
    M.ext([(-.028, 0), (.028, 0), (.022, L * .85), (0, L), (-.022, L * .85)], .01, 0, .21, 0, STEEL, b=.003)

@out('weapon_rack', ['spears', 'swords'])
def weapon_rack(M, v):
    for s in (-1, 1): M.box(.08, 1.5, .08, s * .85, 0, 0, ROUGH); M.box(.1, .08, .5, s * .85, 0, 0, ROUGH); M.beam((s * .85, .05, .22), (s * .85, .5, 0), .05, .05, ROUGH)
    M.box(1.8, .08, .1, 0, 1.3, 0, ROUGH); M.box(1.8, .06, .3, 0, .15, .05, ROUGH)
    for i in range(6):
        x = -.65 + i * .26
        if v == 'spears':
            with M.at(x, .2, .12, rx=-.07): spear(M, 1.9 + (i % 2) * .1, 'halberd' if i % 3 == 1 else 'spear')
        else:
            with M.at(x, 1.42, .08, rx=PI - .07):
                with M.at(0, -.25, 0): sword_up(M, .95)
    if v == 'swords': shield(M, -.45, .55, .3, .7, 'crest3'); shield(M, .5, .5, .3, .8, None)

@out('target')
def target(M, v):
    for s in (-1, 1): M.beam((s * .5, 0, .2), (s * .12, 1.85, -.12), .07, .07, ROUGH)
    M.beam((0, 0, -.75), (0, 1.6, -.12), .07, .07, ROUGH); M.box(.9, .06, .1, 0, .62, .12, ROUGH)
    with M.at(0, 1.2, .08, rx=PI / 2 - .17):
        M.cyl(.6, .22, 0, -.11, 0, 'hay:#b89a58', n=24, b=.05)
        for k in (-.06, .06): M.ring(.6, .012, 0, k, 0, 'rope', n=24, k=4)
    with M.at(0, 1.2, .08, rx=-.17): pic_poly(M, circle(.54, 28), 1.08, 1.08, 0, 0, .115, 'target')
    if M.hi:
        for x, y in ((.08, .05), (-.2, -.15), (.25, .22)):
            with M.at(x, 1.2 + y, .18, rx=-.17 + M.rnd(-.1, .1), ry=M.rnd(-.15, .15)):
                M.rod((0, 0, 0), (0, 0, .6), .007, PINE, n=4); M.box(.005, .06, .12, 0, -.03, .52, 'matte:#e8e0d0', b=0); M.box(.06, .005, .12, 0, 0, .52, 'matte:#c02a2a', b=0)

@out('dummy', ['straw', 'knight'])
def dummy(M, v):
    M.box(.9, .1, .12, m=ROUGH); M.box(.12, .1, .9, m=ROUGH); M.cyl(.06, 1.7, m=ROUGH, n=8)
    with M.moving('body', (0, .9, 0), kind='sway', axis='z', amp=.015, speed=2.):
        M.rod((-.6, 1.42, 0), (.6, 1.42, 0), .04, ROUGH)
        M.lathe([(0, .85), (.2, .88), (.25, 1.1), (.27, 1.35), (.2, 1.5), (.08, 1.56), (0, 1.56)], m='canvas:#b89a68', n=14, sc=(1, 1, .75), crease=90)
        M.ball(.17, 0, 1.72, 0, 'canvas:#c8aa78', sq=(1, 1.1, 1), n=12); M.ring(.09, .02, 0, 1.56, 0, 'rope', n=10, k=4); M.ring(.235, .02, 0, 1.05, 0, 'rope', n=14, k=4, sc=(1, 1, .78))
        for s in (-1, 1):
            M.cyl(.09, .3, s * .22, 1.42, 0, 'canvas:#b89a68', rz=-s * PI / 2, n=8); M.cone(.09, .18, s * .5, 1.42, 0, 'hay', rz=-s * PI / 2, n=8)
        M.cone(.2, .2, 0, .9, 0, 'hay', rx=PI, n=10)
        if v == 'knight':
            M.lathe([(.2, 1.74), (.19, 1.84), (.1, 1.95), (0, 1.97)], m=IRON, n=12); M.cyl(.26, .02, 0, 1.74, 0, IRON, n=14)
            with M.at(-.5, 1.3, .12, ry=-.3): shield(M, 0, 0, 0, .7, None)
        else: pic_poly(M, circle(.14, 16), .28, .28, 0, 1.25, .205, 'target')

@out('tent', ['pavilion', 'camp', 'wedge'])
def tent(M, v):
    if v == 'wedge':
        c = 'canvas:#c8b890:t'
        for s in (-1, 1): M.grid(lambda u, t, s=s: (s * 1.5 * (1 - t), 2.2 * t - .08 * math.sin(u * PI) * math.sin(t * PI), (u - .5) * 3.6), 6, 4, c, two=True)
        M.add([(-1.5, 0, -1.8), (0, 2.2, -1.8), (1.5, 0, -1.8)], [(0, 1, 2)], c, two=True)
        for s in (-1, 1): M.add([(s * 1.5, 0, 1.8), (0, 2.2, 1.8), (s * .7, 0, 2.1)], [(0, 1, 2)], c, two=True)
        for z in (-1.85, 1.85): M.cyl(.04, 2.4, 0, 0, z, ROUGH, n=6)
        M.rod((0, 2.22, -2), (0, 2.22, 2), .035, ROUGH); return
    c1 = '#a3202c' if v == 'pavilion' else '#3a5a8a'; c2 = '#efe6d0'; n = 12; R = 1.95
    for i in range(n):
        a0, a1 = (i + .5) / n * TAU, (i + 1.5) / n * TAU; m = f'canvas:{c1}:t' if i % 2 else f'canvas:{c2}'
        P = lambda a, r, y: (math.sin(a) * r, y, math.cos(a) * r)
        if i != n - 1: M.grid(lambda u, t: P(lerp(a0, a1, u), R * (1 - .03 * math.sin(u * PI)), t * 1.9), 3, 1, m, two=True)
        else:
            for s in (0, 1): M.grid(lambda u, t, s=s: P(lerp(a0, a1, (u * (.5 - .3 * (1 - t))) if s == 0 else 1 - u * (.5 - .3 * (1 - t))), R + .1 * (1 - t), t * 1.9), 2, 2, m, two=True)
        M.grid(lambda u, t: P(lerp(a0, a1, u), lerp(R + .2, .05, t) * (1 - .12 * math.sin(t * PI)), 1.9 + 1.5 * t ** 1.3 ), 3, 5, m, two=True)
        M.grid(lambda u, t: P(lerp(a0, a1, u), R + .2, 1.9 - (1 - t) * (.15 + .15 * math.sin(u * PI))), 4, 1, f'canvas:{"#e0b040" if i % 2 else c1}', two=True)
    M.cyl(.05, 4.0, m=ROUGH, n=6); M.ball(.08, 0, 3.45, 0, GOLD, n=8)
    M.grid(lambda u, t: (u * .7, 3.6 + t * .35 * (1 - u) + u * .17, math.sin(u * 6) * .05), 5, 1, 'linen:#e0b040', two=True, wind=lambda u, t: u * 1.5, noao=True)
    M.cyl(R * .98, .02, m='carpet_royal' if v == 'pavilion' else 'dirt', n=12, b=0)

@out('cannon')
def cannon(M, v):
    for s in (-1, 1):
        M.ext([(-.9, .25), (.6, .3), (.6, .75), (.2, .85), (-.2, .85), (-.3, .65), (-.6, .6), (-.9, .45)], .1, s * .27, 0, 0, 'wood_fine:#6a3a22', ry=-PI / 2, b=.015)
        for z, r in ((.4, .3), (-.65, .24)): M.cyl(r, .1, s * .42 - .05, r, z, OAK, rz=-PI / 2, n=16, b=.02)
    for z, r in ((.4, .3), (-.65, .24)): M.box(.95, .1, .12, 0, r - .05, z, ROUGH)
    M.box(.5, .1, 1.3, 0, .35, -.15, OAK)
    with M.moving('barrel', (0, .85, 0), kind='hinge', axis='x', angle=-.25):
        with M.at(0, .85, -.75, rx=PI / 2 - .06):
            prof = [(0, -.12), (.06, -.1), (.07, -.05), (.04, 0), (.2, .02), (.24, .08), (.24, .2), (.22, .22), (.2, .8), (.21, .82), (.21, .88), (.18, .9), (.15, 1.6), (.18, 1.68), (.18, 1.78), (.1, 1.78), (.1, 1.5), (0, 1.5)]
            M.lathe(prof, m='iron:#34363a', n=18, crease=40)
            M.mark('muzzle', 0, 1.8, 0, info=1)
        M.cyl(.06, .66, -.33, .85, 0, 'iron:#34363a', rz=-PI / 2, n=8)
    if M.hi:
        for i, (x, y, z) in enumerate(((.75, .1, -.9), (.95, .1, -.9), (.85, .1, -.72), (.85, .26, -.84))): M.ball(.1, x - 1.55, y, z, 'iron:#2a2a2e', n=10)

# ------------------------------------------------------------------ waterside
def hull(M, L, W, D, m, inner=None, sheer=.25, n=14, k=6, keel=.0, transom=0., th=.04, deck=None):
    """Open boat hull along Z, keel at y=0."""
    def sec(t, a, inset=0.):
        z = (t - .5) * L; w = W / 2 * max(transom if t < .5 else 0, math.sin(PI * min(1, max(0, t if not transom else .18 + t * .82))) ** .7)
        if transom and t < .3: w = W / 2 * lerp(transom, math.sin(PI * (.18 + .3 * .82)) ** .7, t / .3)
        top = D + sheer * (2 * t - 1) ** 2; bot = keel + D * .5 * max(0, abs(2 * t - 1) - .6) ** 2 * 6 * (0 if transom and t < .5 else 1)
        w = max(.001, w - inset); ang = a * PI / 2
        return (math.sin(ang) * w, top - (top - bot - inset) * math.cos(ang) ** .8, z * (1 - inset * .3))
    M.grid(lambda u, t: sec(t, u * 2 - 1), k * 2, n, m, uvk=(W * 1.6, L))
    S = M.pieces[-1]; S.f = [tuple(reversed(f)) for f in S.f]
    if inner: M.grid(lambda u, t: sec(lerp(.01, .99, t), u * 2 - 1, th), k * 2, n, inner, uvk=(W * 1.6, L))
    return sec

@out('rowboat', ['a', 'blue'])
def rowboat(M, v):
    m = 'planks:#8a6440' if v == 'a' else 'wood_painted:#3a6a9a:t'
    sec = hull(M, 3.6, 1.45, .6, m, 'wood_light:#a07a50', .18)
    for s in (-1, 1): M.tube([sec(i / 14, s) for i in range(15)], .035, DARK, n=5)
    for t in (.3, .52, .72):
        p = sec(t, .93); M.box(abs(p[0]) * 2, .04, .26, 0, p[1] - .12, p[2], PINE)
    M.box(.7, .03, 1.8, 0, .12, 0, WORN, b=0)
    for s in (-1, 1):
        with M.at(s * .25, .52, -.2, ry=s * .12):
            M.rod((0, 0, -1.1), (0, 0, .8), .022, PINE, n=6); M.box(.14, .02, .55, 0, -.01, 1.0, PINE, b=.008)

@out('anchor')
def anchor(M, v):
    m = 'iron:#3a3a3e'
    with M.at(0, .12, 0):
        M.cyl(.06, 1.3, m=m, n=8, r2=.045); M.ring(.11, .025, 0, 1.4, 0, m, rx=PI / 2, n=12, k=5)
        M.cyl(.05, 1.1, 0, 1.15, -.55, ROUGH, rx=PI / 2, n=8)
        M.ball(.09, 0, .02, 0, m, n=8)
        for s in (-1, 1):
            M.tube([(0, 0, 0), (s * .3, .05, 0), (s * .52, .25, 0), (s * .58, .5, 0)], [.07, .06, .05, .04], m, n=8, res=8)
            M.ext([(0, .18), (.13, -.08), (0, -.02), (-.13, -.08)], .05, s * .58, .52, 0, m, rz=-s * .2, b=.01)

@out('bollard', ['iron', 'wood'])
def bollard(M, v):
    if v == 'wood':
        M.cyl(.18, .9, 0, -.3, 0, 'timber:#5a4a3c', n=12, b=.03)
        for i in range(3): M.ring(.19, .025, 0, .3 + i * .05, 0, 'rope', n=14, k=5)
        return
    M.lathe([(0, 0), (.22, 0), (.22, .05), (.15, .1), (.13, .35), (.16, .45), (.21, .5), (.2, .56), (.12, .6), (0, .61)], m='iron:#2a2c30', n=16)
    M.ring(.15, .025, 0, .25, 0, 'rope', n=14, k=5); M.ring(.15, .025, 0, .3, 0, 'rope', n=14, k=5)

@out('rope_coil', surface='cloth')
def rope_coil_(M, v):
    pts = []; N = 150 if M.hi else 50
    for i in range(N + 1):
        t = i / N; layer = t * 3; a = t * 3 * 4 * TAU; f = layer % 1; f = f if int(layer) % 2 == 0 else 1 - f
        r = lerp(.14, .33, f); pts.append((math.cos(a) * r, .03 + layer * .055, math.sin(a) * r))
    pts += [(.45, .03, .1), (.6, .03, .3)]
    M.tube(pts, .03, 'rope', n=6)

def fish(M, x, y, z, s=1., ry=0, c='#8aa0b0', roll=0):
    with M.at(x, y, z, ry=ry, rz=roll, sc=s):
        M.ball(.05, 0, 0, 0, 'satin:' + c + ':g', sq=(.5, 1, 3), n=8)
        M.ext([(0, 0), (.09, .06), (.07, 0), (.09, -.06)], .01, 0, 0, -.13, 'satin:' + mixc(c, '#404850', .4), ry=PI / 2, b=0)
        if M.hi: M.ball(.012, 0, .015, .1, 'gloss:#101010', sq=(2, 1, 1), n=4)

@out('fish_crate', ['fish', 'empty'])
def fish_crate(M, v):
    w, h, d = .8, .26, .55
    M.box(w, .03, d, m=WORN, b=0)
    for s in (-1, 1):
        for k in range(2): M.box(w, .1, .025, 0, .03 + k * .12, s * d / 2, WORN, b=.005); M.box(.025, .1, d, s * w / 2, .03 + k * .12, 0, WORN, b=.005)
        for q in (-1, 1): M.box(.05, h, .05, s * (w / 2 - .03), 0, q * (d / 2 - .03), ROUGH, b=0)
    if v == 'fish':
        M.box(w - .05, .15, d - .05, 0, .03, 0, 'satin:#c8d8e0', b=0)
        for i in range(9 if M.hi else 4): fish(M, -.28 + (i % 5) * .14, .22 + (i // 5) * .06, M.rnd(-.05, .05), 1.25, (i % 2) * PI + M.rnd(-.2, .2), M.pick(['#8aa0b0', '#a0a8a0', '#c08a70', '#7090a8']), 1.3)
