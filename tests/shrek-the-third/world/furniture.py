"""Furniture and containers."""
from common import *

def fur(name, variants=None, **kw): return model(name, 'furniture', variants, **kw)
VEL = lambda c=RED: f'velvet:{c}:t'

@fur('barrel', ['a', 'b', 'open'])
def barrel_(M, v):
    if v == 'a': barrel(M)
    elif v == 'b':
        barrel(M, r=.34, h=.98, m='wood_light:#9a7048'); M.cyl(.04, .03, 0, .5, .33, DARK, rx=PI / 2, n=8)
    else:
        R = lambda t: .35 * (.82 + .18 * math.sin(PI * t))
        M.lathe([(0, 0)] + [(R(i / 6), i / 6) for i in range(7)] + [(R(1) - .03, 1), (R(.8) - .03, .8), (0, .8)], m='wood_fine:#7a4e30', n=18)
        for t in (.1, .3, .7, .88): hoop(M, R(t + .02), t, .045, .01, n=18)
        for i in range(9 if M.hi else 3): a = i * 2.4; d = .05 + (i % 3) * .08; fruit(M, math.cos(a) * d, .82 + (.06 if i > 5 else 0) + (0 if i < 6 else .02), math.sin(a) * d, .075, M.pick(['#b8201a', '#c8a020', '#7a9a2a']))

@fur('crate', ['a', 'b', 'long'])
def crate_(M, v):
    if v == 'a': crate(M, 1, 1, 1)
    elif v == 'b':
        crate(M, .96, .96, .96, m=WORN, fm='timber:#6a5040', diag=False)
        for sx in (-1, 1):
            for sz in (-1, 1):
                if M.hi:
                    for y in (0, .84): M.box(.16, .14, .16, sx * .41, y, sz * .41, IRON, b=.01)
    else: crate(M, 1.3, .8, .8, m='planks:#a07850')

@fur('sack', ['a', 'b', 'pile'], surface='cloth')
def sack_(M, v):
    if v == 'a': sack(M)
    elif v == 'b':
        sack(M, s=1.05, m='canvas:#b8a888')
        if M.hi: M.box(.2, .16, .02, 0, .2, .235, 'canvas:#8a6a48', rx=-.05)
    else: sack(M, -.2, 0, 0, .8, lying=True, ry=.3); sack(M, .25, 0, .1, .8, 'canvas:#a89878', lying=True, ry=1.4); sack(M, 0, .26, 0, .75, lying=True, ry=.9)

def basket(M, r=.25, h=.3, x=0, y=0, z=0, handle=True, sz=1.):
    with M.at(x, y, z, sc=(1, 1, sz)):
        M.lathe([(0, 0), (r * .7, 0), (r * .75, .02), (r, h), (r * .93, h), (r * .68, .03), (0, .03)], m='wicker', n=16)
        M.ring(r * .98, .022, 0, h, 0, 'wicker:#8a6030', n=16, k=5)
    if handle: M.tube([(x - r, y + h, z), (x - r * .6, y + h + r * .8, z), (x + r * .6, y + h + r * .8, z), (x + r, y + h, z)], .016, 'wicker:#8a6030', n=6, res=10)

@fur('basket', ['empty', 'apples', 'bread'])
def basket_(M, v):
    basket(M, handle=v != 'empty')
    if v == 'apples':
        for i in range(8 if M.hi else 3): a = i * 2.4; d = .13 if i < 6 else .04; fruit(M, math.cos(a) * d, .2 + (.07 if i > 5 else 0), math.sin(a) * d, .06)
    if v == 'bread': loaf(M, -.05, .22, .03, 1.1, .4); loaf(M, .07, .25, -.06, 1, 1.9)

# ------------------------------------------------------------------ tables and seats
@fur('bench', ['a', 'garden', 'pew'])
def bench(M, v):
    if v == 'garden':
        for i in range(4): M.box(1.9, .035, .09, 0, .43, -.17 + i * .115, 'wood_painted:#3a6a4a:t')
        for i in range(3): M.box(1.9, .09, .03, 0, .56 + i * .12, -.24 - i * .025, 'wood_painted:#3a6a4a:t', rx=-.2)
        for x in (-.85, .85):
            M.tube([(x, 0, .22), (x, .25, .15), (x, .42, .2), (x, .42, -.2), (x, .2, -.18), (x, 0, -.25)], .025, BLACK, n=6, res=12)
            M.tube([(x, .42, -.2), (x, .7, -.26), (x, .95, -.32)], .025, BLACK, n=6, res=5)
            M.tube([(x, .42, .2), (x, .62, .24), (x, .66, 0), (x, .64, -.25)], .022, BLACK, n=6, res=8)
        return
    if v == 'pew':
        side = [(-.28, 0), (.25, 0), (.25, .5), (.1, .62), (-.12, .62), (-.2, 1.0), (-.3, 1.0)]
        for x in (-.97, .97): M.ext(side, .06, x, 0, 0, DARK, ry=-PI / 2)
        M.box(1.9, .05, .42, 0, .42, 0, DARK); M.box(1.9, .4, .04, 0, .52, -.22, DARK, rx=-.15); M.box(1.9, .06, .07, 0, .92, -.28, DARK); return
    M.box(2, .07, .42, 0, .4, 0, PLANK, b=.015)
    for x in (-.75, .75):
        M.ext([(-.2, 0), (-.08, 0), (0, .12), (.08, 0), (.2, 0), (.14, .4), (-.14, .4)], .07, x, 0, 0, OAK, ry=PI / 2)
    M.box(1.5, .08, .05, 0, .2, 0, OAK)

def table(M, w, d, h=.8, m=OAK, top=None, style='turn', th=.06):
    top = top or m
    M.box(w, th, d, 0, h - th, 0, top, b=.018, seg=2)
    if M.hi: M.box(w - .06, .02, d - .06, 0, h - th - .02, 0, m, b=.008)
    ah = .1; ins = .1
    for s in (-1, 1):
        M.box(w - ins * 2, ah, .03, 0, h - th - ah, s * (d / 2 - ins), m); M.box(.03, ah, d - ins * 2, s * (w / 2 - ins), h - th - ah, 0, m)
    legs4(M, w, d, h - th, .04 if w < 3 else .055, m, ins, style)

def trestle(M, w, d, h=.8, m=PLANK):
    n = max(3, round(d / .25))
    for i in range(n if M.hi else 1):
        k = n if M.hi else 1; M.box(w - M.rnd(0, .03), .07, d / k - .008, 0, h - .07, -d / 2 + d / k * (i + .5), m, b=.012)
    for x in (-w / 2 + .35, w / 2 - .35):
        M.box(.1, .08, d * .8, x, h - .15, 0, ROUGH); M.box(.12, .08, d * .8, x, 0, 0, ROUGH); M.box(.1, h - .2, .14, x, .07, 0, ROUGH)
    M.box(w - .6, .1, .07, 0, .3, 0, ROUGH)

def cloth_over(M, w, d, h, drop=.3, m='linen:#f4eee0:t', x=0, z=0):
    """Tablecloth with hanging sides."""
    M.box(w + .02, .012, d + .02, x, h, z, m, b=.004)
    per = 2 * (w + d); n = int(per * 14)
    def edge(u):
        s = u * per
        for (ax, az, bx, bz, L) in ((-w / 2, d / 2, w / 2, d / 2, w), (w / 2, d / 2, w / 2, -d / 2, d), (w / 2, -d / 2, -w / 2, -d / 2, w), (-w / 2, -d / 2, -w / 2, d / 2, d)):
            if s <= L + 1e-6:
                t = s / L; nx, nz = -(bz - az) / L, (bx - ax) / L; return lerp(ax, bx, t), lerp(az, bz, t), nx, nz, min(t, 1 - t) * L
            s -= L
        return -w / 2, d / 2, 0, 1, 0
    def fn(u, v):
        px, pz, nx, nz, c = edge(u); t = 1 - v; o = .012 + t * (.03 + .02 * math.sin(u * per * 22)) + max(0, .15 - c) * t * .5
        return (x + px + nx * o, h + .01 - t * (drop + max(0, .2 - c) * .8), z + pz + nz * o)
    M.grid(fn, n, 2, m, uvk=(per, drop), two=True)

@fur('table', ['a', 'rustic', 'cloth', 'fine'])
def table_(M, v):
    if v == 'a': table(M, 1.8, 1.0)
    elif v == 'rustic': trestle(M, 1.8, 1.0)
    elif v == 'cloth': table(M, 1.8, 1.0); cloth_over(M, 1.8, 1.0, .8, .35)
    else:
        table(M, 1.8, 1.0, m=DARK, top='wood_fine:#5a2e1a:g'); M.box(1.84, .015, .3, 0, .8, 0, 'brocade', b=0)
        for s in (-1, 1): M.box(.012, .3, .3, s * .915, .51, 0, 'brocade', b=0)

@fur('table_long', ['a', 'rustic', 'banquet'])
def table_long(M, v):
    if v == 'rustic': trestle(M, 5, 1.2, .85); return
    table(M, 5, 1.2, .85, DARK if v == 'a' else OAK, th=.08)
    for s in (-1, 1): leg(M, 0, 0, s * .5, .77, .055, DARK if v == 'a' else OAK)
    if v == 'banquet': cloth_over(M, 5, 1.2, .85, .6); M.box(5.06, .01, .4, 0, .862, 0, VEL(), b=0)

@fur('table_round', ['a', 'cloth', 'cafe'])
def table_round(M, v):
    m = OAK if v != 'cafe' else 'wood_fine:#6a4028'
    M.lathe([(0, .74), (.6, .74), (.65, .77), (.65, .79), (.63, .8), (0, .8)], m=m if v != 'cafe' else 'marble', n=28)
    M.lathe([(0, .05), (.12, .05), (.08, .2), (.1, .35), (.05, .55), (.07, .68), (.2, .74), (0, .74)], m=m, n=12)
    for i in range(4):
        a = i * PI / 2 + .78; M.tube([(0, .22, 0), (math.cos(a) * .25, .14, math.sin(a) * .25), (math.cos(a) * .42, .03, math.sin(a) * .42)], [.05, .04, .03], m, n=6, res=6)
    if v == 'cloth':
        M.lathe([(.665, .812), (0, .812)], m='linen:#f4eee0:t', n=28)
        M.grid(lambda u, vv: (math.sin(u * TAU) * (.665 + (1 - vv) * (.06 + .03 * math.sin(u * TAU * 14))), .812 - (1 - vv) * .55, math.cos(u * TAU) * (.665 + (1 - vv) * (.06 + .03 * math.sin(u * TAU * 14)))), 56, 3, 'linen:#f4eee0:t', two=True)

def chair(M, m=OAK, seat=None, style='ladder', h=1.0):
    w, d, s = .46, .44, .46
    for sx in (-1, 1):
        x = sx * (w / 2 - .03)
        if style == 'fine': leg(M, x, 0, d / 2 - .03, s - .04, .025, m)
        else: M.box(.045, s - .04, .045, x, 0, d / 2 - .03, m, b=.008)
        M.beam((x, 0, -d / 2 + .01), (x, s, -d / 2 + .03), .045, .045, m, b=.008); M.beam((x, s - .02, -d / 2 + .03), (x, h, -d / 2 - .03), .045, .045, m, b=.008)
        if M.hi: M.box(.025, .03, d - .08, x, .16, 0, m, b=0)
    if M.hi: M.box(w - .08, .03, .025, 0, .2, d / 2 - .03, m, b=0)
    M.box(w, .045, d, 0, s - .045, 0, m, b=.012)
    if seat: M.cushion(w - .03, .07, d - .04, 0, s - .01, .01, seat, .5, 4)
    with M.at(0, s, -d / 2 + .03, rx=-.11):
        H = h - s
        M.box(w, .09, .035, 0, H - .1, 0, m, b=.01)
        if style == 'ladder':
            for i in range(3): M.box(.05, H - .1, .02, (i - 1) * .11, 0, 0, m, b=.005)
        elif style == 'fine':
            M.cushion(w - .1, H - .2, .05, 0, .08, 0, seat or VEL(), .4, 4); M.ball(.03, -w / 2 + .03, H + .02, 0, GOLD, n=8); M.ball(.03, w / 2 - .03, H + .02, 0, GOLD, n=8)
        else:
            for i in range(2): M.box(w - .06, .07, .025, 0, .14 + i * .16, 0, m, b=.006)

@fur('chair', ['ladder', 'slat', 'fine', 'tavern'])
def chair_(M, v):
    {'ladder': lambda: chair(M), 'slat': lambda: chair(M, PINE, style='slat'), 'fine': lambda: chair(M, DARK, VEL(), 'fine', 1.1), 'tavern': lambda: chair(M, 'wood_fine:#6a4428', None, 'slat', .95)}[v]()

@fur('stool', ['round', 'square', 'foot'])
def stool(M, v):
    if v == 'foot':
        legs4(M, .4, .4, .3, .025, GOLD, .05); M.box(.4, .06, .4, 0, .28, 0, DARK); M.cushion(.42, .16, .42, 0, .33, 0, VEL(), .7); return
    if v == 'square': M.box(.38, .05, .38, 0, .45, 0, PLANK, b=.012); legs4(M, .38, .38, .45, .025, OAK, .05, 'square'); [M.box(.3, .03, .03, 0, .15, s * .14, OAK) for s in (-1, 1)]; return
    M.cyl(.19, .05, 0, .45, 0, OAK, n=18, b=.015)
    for i in range(3):
        a = i * TAU / 3; M.rod((math.cos(a) * .19, 0, math.sin(a) * .19), (math.cos(a) * .1, .46, math.sin(a) * .1), .022, OAK, r2=.028)
    M.ring(.155, .012, 0, .18, 0, OAK, n=12, k=4)

@fur('throne', ['gold', 'wood'])
def throne(M, v):
    g = GOLD if v == 'gold' else DARK; c = VEL() if v == 'gold' else VEL(BLUE)
    M.box(1.4, .12, 1.1, 0, 0, 0, g, b=.03); M.box(1.2, .1, .95, 0, .12, -.03, 'marble' if v == 'gold' else OAK, b=.02)
    M.box(.9, .36, .7, 0, .22, 0, g, b=.03); M.cushion(.86, .16, .68, 0, .56, .03, c, .6)
    back = [(.5, 0), (.5, 1.5), (.42, 1.75), (.2, 1.95), (0, 2.3)]
    M.ext(mirror2([(0, 0)] + back), .14, 0, .22, -.36, g, b=.03, seg=2)
    M.ext(mirror2([(0, 0), (.36, 0), (.36, 1.05), (.28, 1.25), (0, 1.5)]), .08, 0, .62, -.27, c, b=.03, seg=2)
    if M.hi:
        for i in range(4):
            for j in range(3): M.ball(.018, (j - 1) * .18 + (i % 2) * .05 - .025, .85 + i * .25, -.225, GOLD, n=6)
    for s in (-1, 1):
        M.box(.14, .4, .66, s * .52, .5, 0, g, b=.03); M.cushion(.16, .08, .6, s * .52, .9, 0, c, .5, 4)
        M.ball(.08, s * .52, .98, .34, g, n=10); M.cyl(.06, 1.7, s * .54, .22, -.36, g, n=10); M.ball(.09, s * .54, 2.0, -.36, g, n=10); M.cone(.05, .2, s * .54, 2.06, -.36, g)
    M.ext(star(.13, .5, 8), .05, 0, 2.5, -.36, GOLD); M.ball(.05, 0, 2.5, -.33, 'gem:#d01030', n=8)

def sofa(M, w, c, m=DARK, seats=1):
    d = .95; fab = VEL(c)
    legs4(M, w - .1, d - .1, .16, .04, m, .06)
    M.box(w - .04, .2, d - .06, 0, .14, 0, fab, b=.05, seg=2)
    M.cushion(w - .1, .78, .26, 0, .3, -d / 2 + .14, fab, .5)
    M.tube([(-w / 2 + .12, 1.02, -d / 2 + .13), (w / 2 - .12, 1.02, -d / 2 + .13)], .1, fab, n=10)
    iw = (w - .44) / seats
    for i in range(seats):
        x = -w / 2 + .22 + iw * (i + .5); M.cushion(iw - .01, .2, .68, x, .32, .1, fab, .6)
        with M.at(x, .48, -.2, rx=-.2): M.cushion(iw - .04, .46, .16, 0, 0, 0, fab, .7, 4)
    for s in (-1, 1):
        x = s * (w / 2 - .12); M.box(.22, .36, d - .1, x, .3, 0, fab, b=.06, seg=2)
        M.cyl(.13, d - .08, x + s * .02, .68, -d / 2 + .04, fab, rx=PI / 2, n=12, b=.03)
        if M.hi: M.cyl(.07, .02, x + s * .02, .68, d / 2 - .045, m, rx=PI / 2, n=10)

@fur('armchair', ['red', 'green', 'wing'], surface='cloth')
def armchair(M, v):
    if v == 'wing':
        sofa(M, 1.0, '#7a5a2a', OAK); fab = 'velvet:#7a5a2a:t'
        M.cushion(.8, .6, .2, 0, .9, -.36, fab, .5)
        for s in (-1, 1): M.cushion(.14, .7, .5, s * .4, .7, -.15, fab, .5, 4)
        return
    sofa(M, 1.05, RED if v == 'red' else '#2e5a3a')

@fur('sofa', ['red', 'blue', 'rose'], surface='cloth')
def sofa_(M, v): sofa(M, 2.2, {'red': RED, 'blue': BLUE, 'rose': '#b86a78'}[v], DARK if v != 'rose' else GOLD, 3)

# ------------------------------------------------------------------ beds
def pillow(M, x, y, z, w=.6, m='linen:#f6f0e4'):
    with M.at(x, y, z, rx=.25): M.cushion(w, .16, .4, 0, 0, 0, m, 1., 5)

def bedding(M, w, d, y, cover, m2='linen:#f6f0e4'):
    M.cushion(w, .24, d, 0, y, 0, m2, .25, 6)
    L = d * .68; zc = d / 2 - L / 2 + .02
    M.cushion(w + .08, .3, L, 0, y - .02, zc, cover, .3, 6)
    M.cushion(w + .1, .1, .3, 0, y + .22, zc - L / 2 + .12, m2, .6, 4)

@fur('bed', ['a', 'quilt', 'single'])
def bed(M, v):
    w = 1.1 if v == 'single' else 1.7; d = 2.2; m = OAK if v != 'single' else PINE
    for sx in (-1, 1):
        for sz in (-1, 1):
            h = 1.05 if sz < 0 else .7; x, z = sx * w / 2, sz * d / 2
            M.box(.09, h, .09, x, 0, z, m); M.ball(.06, x, h + .04, z, m, n=8)
        M.box(.05, .18, d, sx * w / 2, .22, 0, m)
    M.box(w, .18, .05, 0, .22, d / 2, m); M.box(w, .3, .04, 0, .36, d / 2, m)
    M.ext([(-w / 2, 0), (w / 2, 0), (w / 2, .6)] + [(math.cos(a) * w / 2, .6 + math.sin(a) * .15) for a in [i / 8 * PI for i in range(1, 8)]] + [(-w / 2, .6)], .05, 0, .3, -d / 2, m)
    cover = {'a': 'linen:#8a3a30:t', 'quilt': 'gingham:t', 'single': 'linen:#4a6a8a:t'}[v]
    bedding(M, w - .08, d - .1, .36, cover)
    if v == 'quilt': M.card(w - .3, 1.2, 0, .645, .36, 'pic:quilt:m', rx=-PI / 2)
    for i in ((0,) if w < 1.5 else (-.4, .4)): pillow(M, i, .58, -d / 2 + .35)

@fur('bed_royal')
def bed_royal(M, v):
    w, d, H = 2.3, 2.6, 2.9; c = VEL('#7a1424')
    M.box(w, .3, d, 0, .1, 0, DARK, b=.03); M.box(w + .04, .05, d + .04, 0, .38, 0, GOLD)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * w / 2, sz * d / 2
            M.box(.16, .7, .16, x, 0, z, DARK); M.lathe([(.07, .7), (.08, .8), (.05, .9), (.07, 1.3), (.045, 2.2), (.07, 2.6), (.06, H)], x, 0, z, GOLD, n=10)
            M.lathe([(0, H), (.08, H + .05), (.03, H + .2), (0, H + .3)], x, 0, z, GOLD, n=8)
            # tied-back drape
            M.grid(lambda u, vv, x=x, z=z, sx=sx, sz=sz: (x - sx * (.05 + u * (.15 + .5 * abs(vv - .4) ** 1.5 * 1.6)), .1 + vv * (H - .2), z - sz * .1 + math.sin(u * 18) * .03 - sz * u * .1), 12, 8, c, two=True)
    M.ext(mirror2([(0, 0), (w / 2, 0), (w / 2, 1.1), (.7, 1.3), (.3, 1.6), (0, 1.7)]), .1, 0, .4, -d / 2, GOLD, b=.03)
    M.ext(mirror2([(0, 0), (w / 2 - .15, 0), (w / 2 - .15, .95), (.6, 1.12), (0, 1.45)]), .08, 0, .5, -d / 2 + .06, c, b=.03)
    bedding(M, w - .15, d - .15, .42, 'brocade')
    for x in (-.55, .55): pillow(M, x, .66, -d / 2 + .4, .8)
    M.box(w + .2, .12, d + .2, 0, H - .1, 0, DARK); M.box(w + .26, .05, d + .26, 0, H + .02, 0, GOLD); M.box(w + .1, .04, d + .1, 0, H + .05, 0, c)
    for s in (-1, 1):
        M.drape(w + .2, .4, 0, H - .05, s * (d / 2 + .12), c, folds=12, depth=.03, wave=.05); M.drape(d + .2, .4, s * (w / 2 + .12), H - .05, 0, c, folds=14, depth=.03, wave=.05, ry=PI / 2)

@fur('crib')
def crib(M, v):
    w, d, m = 1.2, .7, 'wood_painted:#f0e6d0:t'
    for sx in (-1, 1):
        for sz in (-1, 1): M.box(.06, 1.0, .06, sx * w / 2, 0, sz * d / 2, m); M.ball(.045, sx * w / 2, 1.03, sz * d / 2, m, n=8)
        for y in (.3, .92): M.box(.04, .05, d, sx * w / 2, y, 0, m)
        for i in range(1, 6): M.box(.025, .6, .025, sx * w / 2, .33, -d / 2 + i * d / 6, m, b=0)
    for sz in (-1, 1):
        for y in (.3, .92): M.box(w, .05, .04, 0, y, sz * d / 2, m)
        for i in range(1, 11):
            if M.hi or i % 2: M.box(.025, .6, .025, -w / 2 + i * w / 11, .33, sz * d / 2, m, b=0)
    M.box(w, .04, d, 0, .3, 0, m); M.cushion(w - .06, .12, d - .06, 0, .34, 0, 'linen:#f8f4ee', .3, 4); M.cushion(.6, .06, d - .1, .2, .44, 0, 'linen:#a8c8e8', .5, 4)

@fur('pram', ['a', 'wicker'])
def pram(M, v):
    body = 'gloss:#2a3a5a:t' if v == 'a' else 'wicker'; hood = 'velvet:#e8dcc8' if v == 'a' else 'canvas:#e8dcc0'
    for sx in (-1, 1):
        for sz in (-1, 1):
            with M.moving(f'wheel{sx}{sz}', (sx * .3, .2, sz * .28), kind='wheel', axis='x', r=.2): wheel(M, .2, sx * .3, .2, sz * .28, .025, 'wood_painted:#e8e0d0', 10, BLACK)
        M.tube([(sx * .22, .2, -.28), (sx * .22, .42, 0), (sx * .22, .2, .28)], .012, BLACK, n=5, res=6)
        M.tube([(sx * .22, .2, .28), (sx * .22, .35, -.3), (sx * .22, .8, -.55), (sx * .22, 1.0, -.68)], .014, BLACK, n=5, res=8)
    for sz in (-1, 1): M.rod((-.3, .2, sz * .28), (.3, .2, sz * .28), .012, BLACK, n=5)
    M.rod((-.24, 1.0, -.68), (.24, 1.0, -.68), .02, 'ceramic', n=8)
    M.lathe([(0, 0), (.5, .02), (.85, .3), (1, .8), (1, 1), (.93, 1), (.8, .4), (0, .3)], 0, .45, 0, body, n=20, sc=(.27, .32, .45), crease=80)
    M.cushion(.4, .08, .6, 0, .62, 0, 'linen:#f8f4f0', .6, 4)
    # folding hood over the front half
    def fn(u, vv):
        a = u * PI; b = vv * PI * .55; r = 1 + .03 * math.sin(vv * 30)
        return (math.cos(a) * .28 * r, .76 + math.sin(a) * math.sin(b) * .36 * r, .02 + math.sin(a) * math.cos(b) * .44 * r)
    M.grid(fn, 14, 8, hood, two=True)

# ------------------------------------------------------------------ storage
def carcass(M, w, h, d, m=OAK, y=.1, t=.04, back=True):
    for s in (-1, 1): M.box(t, h, d, s * (w / 2 - t / 2), y, 0, m)
    M.box(w, t, d, 0, y, 0, m); M.box(w + .06, .06, d + .05, 0, y + h, .01, m, b=.015)
    if M.hi: M.box(w + .1, .04, d + .08, 0, y + h + .06, .02, m, b=.015)
    if back: M.box(w - t, h, .02, 0, y, -d / 2 + .01, m, b=0)
    if y > 0: M.box(w - .04, y, d - .04, 0, 0, 0, m)

@fur('wardrobe', ['a', 'painted'])
def wardrobe(M, v):
    m = DARK if v == 'a' else 'wood_painted:#7a9a8a:t'; w, h, d = 1.5, 2.15, .65
    carcass(M, w, h, d, m)
    M.ext([(-.5, 0), (.5, 0), (.3, .08), (0, .2), (-.3, .08)], .04, 0, h + .2, d / 2, m)
    for s in (-1, 1):
        with M.moving('door' + ('L' if s < 0 else 'R'), (s * (w / 2 - .03), 0, d / 2), axis='y', angle=s * 1.9):
            panel(M, w / 2 - .035, h - .06, s * w / 4, .13, d / 2, m, .04, .09); knob(M, s * .06, 1.15, d / 2 + .03, .025)
    if M.hi:
        M.rod((-w / 2 + .05, 1.9, 0), (w / 2 - .05, 1.9, 0), .015, BRASS)
        for i in range(6): M.cushion(.12, .9 + M.rnd(0, .3), .45, -.5 + i * .2, .95 - (i % 3) * .1, 0, 'linen:' + M.pick([RED, BLUE, GREEN, '#c8a060', PURPLE]), .5, 3)

@fur('dresser', ['a', 'mirror'])
def dresser(M, v):
    m = OAK if v == 'a' else 'wood_painted:#e8dcc8:t'; w, h, d = 1.4, .95, .55
    legs4(M, w, d, .14, .04, m, .08); M.box(w - .04, h - .18, d - .04, 0, .13, 0, m); M.box(w + .02, .05, d + .02, 0, h - .05, 0, m if v == 'a' else 'marble', b=.015)
    for r in range(3):
        for c in ((-1, 1) if r == 2 else (0,)):
            ww = (w - .12) / (2 if r == 2 else 1) - .02; x = c * (w - .12) / 4; y = .18 + r * .24
            M.box(ww, .21, .03, x, y, d / 2 - .015, m, b=.01)
            for k in ((-.3, .3) if r < 2 else (0,)): knob(M, x + k, y + .1, d / 2, .02)
    if v == 'mirror':
        M.ext([(math.cos(a) * .4, math.sin(a) * .5) for a in [i / 24 * TAU for i in range(24)]], .04, 0, h + .6, -.2, GOLD, holes=[[(math.cos(a) * .34, math.sin(a) * .44) for a in [i / 24 * TAU for i in range(24)]]])
        M.ext([(math.cos(a) * .35, math.sin(a) * .45) for a in [i / 24 * TAU for i in range(24)]], .01, 0, h + .6, -.2, 'mirror', b=0)
        for s in (-1, 1): M.box(.04, .6, .04, s * .42, h, -.2, m)

BOOKC = ['#7a1e24', '#2a4a6a', '#3a5a2a', '#6a4a2a', '#8a6a2a', '#4a2a4a', '#a8452a', '#2a2a30']
def shelf_books(M, w, x, y, z, hmax=.36, d=.24):
    if M.lod: M.box(w, hmax * .85, d, x, y, z, 'books:u0.8', b=0); return
    cx = -w / 2
    while cx < w / 2 - .05:
        if M.r.random() < .08 and cx < w / 2 - .3:
            for k in range(3): M.box(.24, .045, d * .8, x + cx + .13, y + k * .047, z, 'leather:' + M.pick(BOOKC), b=0, ry=M.rnd(-.1, .1))
            cx += .28; continue
        t = M.rnd(.03, .07); h = hmax * M.rnd(.7, 1); c = 'leather:' + M.pick(BOOKC); lean = .2 if M.r.random() < .06 else 0
        if lean: cx += h * .2
        M.box(t - .003, h, d * M.rnd(.8, 1), x + cx + t / 2, y, z, c, b=0, rz=lean)
        cx += t

@fur('bookshelf', ['a', 'wide'])
def bookshelf(M, v):
    m = DARK if v == 'a' else OAK; w, h, d = 2, 2.45, .45
    carcass(M, w, h, d, m); M.box(.04, h, d - .02, 0, .1, 0, m)
    for i in range(5):
        y = .14 + i * .48
        if i: M.box(w - .06, .035, d - .03, 0, y - .035, 0, m, b=.006)
        for s in (-1, 1): shelf_books(M, w / 2 - .1, s * w / 4, y, .02, .38)

def chest(M, w=1., h=.7, d=.6, m=PLANK, band=IRON, treasure=False):
    bh = h * .62; lh = h - bh
    M.box(w, .04, d, 0, 0, 0, m)
    for s in (-1, 1): M.box(w, bh, .04, 0, 0, s * (d / 2 - .02), m); M.box(.04, bh, d - .08, s * (w / 2 - .02), 0, 0, m)
    for x in (-w * .32, w * .32):
        for s in (-1, 1): M.box(.06, bh, .012, x, 0, s * (d / 2 + .004), band, b=0)
    for s in (-1, 1):
        for y in (.02, bh - .06): M.box(w + .01, .04, .01, 0, y, s * (d / 2 + .003), band, b=0)
        if M.hi: M.ring(.06, .01, s * (w / 2 + .015), bh * .6, 0, band, rz=PI / 2, n=10, k=4)
    M.box(.12, .14, .02, 0, bh - .14, d / 2 + .01, GOLD if not treasure else BRASS, b=.005)
    if treasure:
        M.blob(.4, 0, bh - .08, 0, GOLD, sq=(1.1, .3, .62), amp=.15, sub=3)
        if M.hi:
            for i in range(26): M.cyl(.03, .008, M.rnd(-.38, .38), bh - .02 + M.rnd(0, .05), M.rnd(-.2, .2), GOLD, n=8, rx=M.rnd(-.6, .6), rz=M.rnd(-.6, .6), b=0)
            for i in range(6): M.ball(.03, M.rnd(-.3, .3), bh + .04, M.rnd(-.15, .15), 'gem:' + M.pick(['#e01030', '#10c060', '#2060ff', '#c040ff']), n=6)
    lid = [(math.cos(a) * d / 2, math.sin(a) * lh) for a in [i / 10 * PI for i in range(11)]]
    with M.moving('lid', (0, bh, -d / 2), axis='x', angle=-1.9):
        M.ext(lid, w, 0, bh, 0, m, ry=PI / 2, b=.01)
        big = [(math.cos(a) * (d / 2 + .01), math.sin(a) * (lh + .01)) for a in [i / 10 * PI for i in range(11)]]
        for x in (-w * .32, w * .32): M.ext(big, .06, x, bh, 0, band, ry=PI / 2, b=0)
        M.box(.08, .1, .02, 0, bh - .04, d / 2 + .022, GOLD, b=.004)

@fur('chest', ['a', 'fine'])
def chest_(M, v):
    if v == 'a': chest(M)
    else: chest(M, m=DARK, band=BRASS)

@fur('chest_treasure')
def chest_treasure(M, v): chest(M, 1, .8, .7, 'wood_fine:#6a3a20', GOLD, True)
