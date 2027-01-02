"""Tableware, ornaments, food and garden produce."""
from common import *
from furniture import basket, BOOKC, VEL
from fixtures import pic_poly, cup
from outdoor import pot, fish

def tab(name, variants=None, **kw): return model(name, 'tabletop', variants, **kw)

PASTEL = ['#f0a0b8', '#a0c8f0', '#f4e08a', '#b0e0b0', '#c8b0f0']
BRIGHT = ['#d8302a', '#2a6ad0', '#f0c020', '#3aa04a', '#e86aa0', '#8a4ad0', '#f08a20']

# ------------------------------------------------------------------ shared small things
def bouquet(M, x, y, z, r=.2, n=9, cols=('#e83a5a', '#f4f0e8', '#f0a0c0'), s=.06, w=0.):
    """A dome of flower heads over leaves."""
    M.blob(r * .8, x, y + r * .3, z, 'leaves', sq=(1, .7, 1), amp=.25, sub=2)
    for i in range(n if M.hi else max(3, n // 2)):
        a = i * 2.4; t = (i + .5) / n; up = V((math.cos(a) * t, 1.1 - t * .8, math.sin(a) * t)).normalized()
        p = V((x, y + r * .25, z)) + V((up.x * r, up.y * r * .8, up.z * r))
        blossom(M, p.x, p.y, p.z, s, cols[i % len(cols)], 6, up, w)

def rose(M, x, y, z, s=.04, c='#c01830', up=(0, 1, 0)):
    with M.at(M=Matrix.Translation((x, y, z)) @ look(up)):
        m = f'satin:{c}:t'
        M.lathe([(0, 0), (s * .5, s * .1), (s * .7, s * .6), (s * .5, s), (s * .3, s * .8), (0, s * 1.05)], m=m, n=8, wob=lambda a, h, r: r * (1 + .12 * math.sin(a * 5 + h * 60)), crease=120)
        if M.hi: blossom(M, 0, s * .3, 0, s * 1.1, c, 5, (0, 1, 0), 0)

def gift(M, w, h, d, x=0, y=0, z=0, c='#d8302a', rib='#f0c040', ry=0):
    with M.at(x, y, z, ry=ry):
        m = f'satin:{c}:t'; r = f'gloss:{rib}'; k = min(w, d) * .16
        M.box(w, h * .82, d, m=m, b=.008); M.box(w + .02, h * .2, d + .02, 0, h * .8, 0, m, b=.008)
        M.box(k, h + .006, d + .026, m=r, b=0); M.box(w + .026, h + .006, k, m=r, b=0)
        if M.hi:
            for s in (-1, 1):
                M.tube([(0, h, 0), (s * k * 1.6, h + k * 1.4, 0), (s * k * 2.4, h + k * .5, 0), (0, h + .005, 0)], k * .28, r, n=4, res=8)
            M.ball(k * .45, 0, h + k * .2, 0, r, n=6)

def cake(M, x, y, z, r=.15, h=.12, c='#f6e6d0', ic='#f08aa8', n=16, top=True):
    M.lathe([(0, 0), (r, 0), (r, h), (r * .96, h + .01), (0, h + .01)], x, y, z, 'flesh:' + c, n=n)
    P = M.lathe([(r * 1.03, h * .62), (r * 1.04, h * .95), (r * .97, h + .018), (0, h + .02)], x, y, z, f'icing:{ic}:t', n=n * 2 if M.hi else n, crease=80)
    o = M.world((x, y, z))
    for p in P.v:
        if p.y < o.y + h * .7: a = math.atan2(p.x - o.x, p.z - o.z); p.y -= h * .18 * (math.sin(a * 7) * .5 + .5) ** 2
    if M.hi:
        M.ring(r, r * .07, x, y + r * .05, z, f'icing:{ic}:t', n=n, k=4)
        for i in range(8): a = i / 8 * TAU; M.ball(r * .1, x + math.cos(a) * r * .8, y + h + .03, z + math.sin(a) * r * .8, 'icing:#fff8f0', n=6)
    if top: M.ball(r * .16, x, y + h + r * .14, z, 'gloss:#c01020', n=8)

def pie(M, x, y, z, r=.14, fill='#8a1a2a'):
    h = r * .35
    M.lathe([(0, 0), (r * .8, 0), (r, h), (r * .98, h * 1.15), (r * .86, h), (0, h * .9)], x, y, z, 'flesh:#c8883a:m', n=16, mats=[None, None, None, 'gloss:' + fill, 'gloss:' + fill])
    M.ring(r * .95, r * .09, x, y + h * 1.05, z, 'flesh:#b8742e:m', n=16, k=5, wob=lambda a, hh, rr: rr + r * .02 * math.sin(a * 16))
    if M.hi:
        for i in (-1, 0, 1):
            L = 2 * math.sqrt(max(0, (r * .9) ** 2 - (i * r * .45) ** 2))
            M.box(L, .01, r * .16, x, y + h * .95, z + i * r * .45, 'flesh:#c8883a:m', b=0); M.box(r * .16, .012, L, x + i * r * .45, y + h * .97, z, 'flesh:#c08034:m', b=0)

def drumstick(M, x=0, y=0, z=0, s=1., **rot):
    """Bone end at the origin, meat toward +Y."""
    with M.at(x, y, z, sc=s, **rot):
        M.cyl(.012, .08, m='satin:#f0e8d8', n=6)
        for k in (-1, 1): M.ball(.016, k * .012, 0, 0, 'satin:#f0e8d8', n=6)
        M.lathe([(0, .05), (.02, .06), (.03, .1), (.05, .15), (.05, .19), (.03, .225), (0, .23)], m='flesh:#a85a22', n=10, crease=120)

def roast(M, x, y, z, s=1.):
    with M.at(x, y, z, sc=s):
        M.blob(.16, 0, .11, 0, 'flesh:#b0601e', sq=(1.3, .8, 1), amp=.06, sub=3, seed=2)
        for k in (-1, 1):
            with M.at(.12, .1, k * .12, rz=-.9, rx=k * .3): M.ball(.06, 0, .04, 0, 'flesh:#a8541a', sq=(1, 1.6, 1), n=8); M.cyl(.015, .08, 0, .12, 0, 'satin:#f0e8d8', n=6); M.ball(.025, 0, .2, 0, 'matte:#ffffff', n=6)

def cheese(M, x, y, z, r=.14, h=.09):
    M.lathe([(0, 0), (r, 0), (r * 1.03, h / 2), (r, h), (0, h)], x, y, z, 'flesh:#e8b830', n=14, a0=.7, a1=TAU)
    for a, sg in ((.7, 1), (TAU, -1)):
        v = [(x, y, z), (x + math.sin(a) * r, y, z + math.cos(a) * r), (x + math.sin(a) * r, y + h, z + math.cos(a) * r), (x, y + h, z)]
        M.add(v, [(0, 1, 2, 3)], 'flesh:#f8d860', two=True, smooth=False)

def platter(M, x, y, z, r=.25, m='steel', sz=1.):
    M.lathe([(0, 0), (r * .7, 0), (r, .025), (r * .98, .03), (r * .7, .012), (0, .012)], x, y, z, m, n=18, sc=(1, 1, sz))

def fruit_heap(M, x, y, z, r=.15, n=7):
    cols = [('#c0201a', 'apple'), ('#e88a1a', 'orange'), ('#a8b830', 'pear'), ('#c0201a', 'apple'), ('#6a2a7a', 'grapes'), ('#e8c82a', 'orange')]
    for i in range(n if M.hi else 4):
        a = i * 2.4; d = r * (.55 if i < n - 2 else .15); c, k = cols[i % len(cols)]
        fruit(M, x + math.cos(a) * d, y + (0 if i < n - 2 else .06), z + math.sin(a) * d, .045, c, k)

def teacup(M, x, y, z, s=1., c='#f8f4ee', saucer=True):
    with M.at(x, y, z, sc=s):
        m = 'ceramic:' + c
        if saucer: plate(M, 0, 0, 0, .075, m)
        b = .01 if saucer else 0
        M.lathe([(0, b), (.025, b), (.03, b + .008), (.045, b + .03), (.05, b + .06), (.046, b + .06), (.04, b + .03), (0, b + .012)], m=m, n=14, crease=70)
        M.cyl(.044, .002, 0, b + .048, 0, 'gloss:#8a4a1a', n=12, b=0)
        M.tube([(.046, b + .05, 0), (.07, b + .05, 0), (.068, b + .03, 0), (.04, b + .022, 0)], .005, m, n=5, res=6)
        if M.hi: M.ring(.05, .0025, 0, b + .06, 0, GOLD, n=14, k=3)

def teapot(M, x, y, z, s=1., c='#f8f4ee'):
    with M.at(x, y, z, sc=s):
        m = 'ceramic:' + c
        M.lathe([(0, 0), (.06, 0), (.1, .05), (.105, .1), (.07, .15), (.05, .16), (.04, .175), (.012, .185), (.018, .2), (0, .21)], m=m, n=14, crease=70)
        M.tube([(.09, .06, 0), (.14, .09, 0), (.17, .15, 0)], [.025, .016, .01], m, n=6, res=5)
        M.tube([(-.08, .13, 0), (-.15, .13, 0), (-.15, .07, 0), (-.1, .05, 0)], .01, m, n=5, res=6)
        if M.hi: M.ring(.104, .006, 0, .09, 0, 'ceramic:#4a6ab0', n=14, k=3)

def open_book(M, x, y, z, w=.36, d=.24, c='#6a1e20', ry=0, cell='page'):
    with M.at(x, y, z, ry=ry):
        M.box(w + .02, .008, d + .02, m='leather:' + c, b=.003)
        for s in (-1, 1):
            f = lambda u, v, s=s: (s * u * w / 2, .012 + .03 * math.sin(min(1, u * 1.6) * PI / 2) + .005 * u, (v - .5) * d * -1)
            M.grid((lambda u, v: f(u, v)) if s > 0 else (lambda u, v: f(1 - u, v)), 6, 1, 'pic:' + cell, noao=True)
            M.box(w / 2 - .02, .025, d, s * (w / 4 + .005), .008, 0, 'matte:#e8dcc0', b=0)

def scroll_roll(M, x, y, z, L=.28, r=.025, ry=0, tie=True):
    with M.at(x, y + r, z, ry=ry):
        M.cyl(r, L, -L / 2, 0, 0, 'parchment', rz=-PI / 2, n=10, b=0)
        if tie and M.hi: M.cyl(r * 1.08, .02, -.01, 0, 0, 'satin:#a01a20', rz=-PI / 2, n=10, b=0)

def onion(M, x, y, z, r=.05, m='flesh:#d8a860', shoots=True):
    with M.at(x, y, z, sc=r / .05):
        M.lathe([(0, 0), (.02, .003), (.042, .018), (.05, .04), (.042, .065), (.02, .085), (.008, .105), (0, .11)], m=m, n=12, crease=120, wob=(lambda a, h, rr: rr * (1 + .03 * math.sin(a * 6))) if M.hi else None)
        if shoots:
            for i in range(3): a = i * 2.1; M.tube([(0, .1, 0), (math.cos(a) * .02, .16, math.sin(a) * .02), (math.cos(a) * .05, .22 - i * .02, math.sin(a) * .05)], [.007, .006, .001], 'satin:#5a8a2a', n=4)

def pumpkin(M, x, y, z, r=.3, c='#e07a1a', ry=0, face=False):
    with M.at(x, y, z, ry=ry, sc=r / .3):
        prof = [(0, .03)] + [(math.sin(a) ** .8 * .3, .22 - math.cos(a) * .22) for a in [lerp(.25, PI - .3, i / 8) for i in range(9)]] + [(0, .4)]
        M.lathe(prof, m=f'flesh:{c}:t', n=32 if M.hi else 16, wob=lambda a, h, rr: rr * (1 - .1 * abs(math.cos(a * 4)) ** 6), crease=100, keep=True)
        M.tube([(0, .38, 0), (.01, .46, 0), (.05, .52, .01)], [.04, .03, .025], 'bark:#6a6a3a', n=6)
        if face:
            g = 'glow:#ffb030:e3'
            for s in (-1, 1):
                with M.at(s * .1, .27, .285, ry=s * .35): M.ext([(-.05, -.03), (.05, -.03), (0, .05)], .02, m=g, b=0)
            M.grid(lambda u, v: (math.sin((u - .5) * 1.3) * .305, .12 + (u - .5) ** 2 * .25 + v * (.06 - .03 * (int(u * 8) % 2)), math.cos((u - .5) * 1.3) * .305), 8, 1, g, two=True)

def balloon(M, x, y, z, r=.17, c='#d8302a'):
    m = f'rubber:{c}:t'
    M.lathe([(0, -r * 1.25), (r * .3, -r * 1.05), (r * .75, -r * .55), (r, 0), (r * .92, r * .45), (r * .6, r * .85), (0, r)], x, y, z, m, n=12, crease=120)
    M.cone(r * .14, r * .2, x, y - r * 1.38, z, m, n=5)

# ------------------------------------------------------------------ ornaments
@tab('vase', ['blue', 'flowers', 'amphora', 'gold'], surface='ceramic')
def vase(M, v):
    if v == 'amphora':
        M.lathe([(0, 0), (.1, 0), (.1, .03), (.06, .08), (.2, .35), (.23, .5), (.12, .65), (.08, .72), (.12, .8), (.1, .8), (.06, .7), (0, .68)], m=CLAY, n=20, crease=70)
        M.lathe([(.222, .44), (.234, .5), (.215, .55)], m='satin:#2a1a14', n=20)
        for s in (-1, 1): M.tube([(s * .09, .72, 0), (s * .24, .74, 0), (s * .26, .62, 0), (s * .2, .55, 0)], .02, CLAY, n=6, res=8)
        return
    m = {'blue': 'ceramic:#f2f0ea', 'flowers': 'ceramic:#e8c8d0:t', 'gold': GOLD}[v]; k = .7 if v == 'flowers' else 1
    prof = [(0, 0), (.12, 0), (.13, .03), (.11, .06), (.2, .25), (.24, .42), (.2, .56), (.11, .66), (.1, .72), (.14, .8), (.12, .8), (.08, .7), (0, .66)]
    M.lathe([(r * k, h * k) for r, h in prof], m=m, n=20, crease=70)
    if v == 'blue':
        b = 'ceramic:#2a4aa0:t'
        M.lathe([(.243, .41), (.236, .45), (.222, .5)], m=b, n=20); M.lathe([(.165, .16), (.19, .22)], m=b, n=20); M.lathe([(.108, .68), (.104, .72)], m=b, n=20)
        if M.hi:
            for i in range(8):
                a = i / 8 * TAU
                with M.at(math.sin(a) * .222, .32, math.cos(a) * .222, ry=a, rx=-.2): M.ext(circle(.045, 8), .01, m=b, b=0)
    if v == 'gold':
        M.ring(.24, .015, 0, .42, 0, 'gem:#c01030', n=20, k=4)
        for s in (-1, 1): M.tube([(s * .1, .7, 0), (s * .28, .72, 0), (s * .3, .6, 0), (s * .22, .52, 0)], .018, GOLD, n=6, res=8)
    if v == 'flowers': bouquet(M, 0, .5, 0, .24, 14, ('#e83a5a', '#f4f0e8', '#f0c040', '#f08ab0'), .07)

@tab('urn', ['stone', 'planted', 'bronze'], surface='stone')
def urn(M, v):
    m = 'bronze' if v == 'bronze' else 'stone_trim:#d8ccb4'
    M.box(.5, .3, .5, m=m, b=.03)
    M.lathe([(0, .3), (.2, .3), (.2, .35), (.1, .42), (.08, .52), (.14, .58), (.3, .7), (.36, .88), (.34, 1.0), (.4, 1.06), (.4, 1.12), (.32, 1.12), (.28, 1.0), (0, 1.0)], m=m, n=24, crease=60,
            wob=(lambda a, h, r: r * (1 + .05 * math.cos(a * 12)) if .58 < h < .9 else r) if M.hi else None)
    for s in (-1, 1): M.tube([(s * .34, .8, 0), (s * .46, .86, 0), (s * .46, 1.0, 0), (s * .36, 1.02, 0)], .03, m, n=6, res=8)
    if v == 'planted': bouquet(M, 0, 1.05, 0, .42, 16, ('#e83a5a', '#f4f0e8', '#a060e0'), .09, .3)
    elif v == 'bronze': M.lathe([(.36, 1.12), (.3, 1.2), (.1, 1.3), (.06, 1.36), (.08, 1.42), (0, 1.5)], m=m, n=20)

# ------------------------------------------------------------------ piano
@tab('piano', ['upright', 'grand'])
def piano(M, v):
    def keys(w, y, z):
        M.box(w, .03, .16, 0, y, z, 'satin:#f4f0e4', b=.004)
        if M.hi:
            n = 36
            for i in range(n):
                if i % 7 in (2, 6): continue
                M.box(w / n * .55, .02, .1, -w / 2 + (i + 1) * w / n, y + .03, z - .03, 'gloss:#141414', b=0)
    if v == 'grand':
        m = 'gloss:#141216:t'
        o = [(-.75, -.8), (.75, -.8)] + [(p.x, p.y) for p in spline([(.75, -.45, 0), (.6, -.05, 0), (.25, .3, 0), (.1, .75, 0), (-.25, 1.05, 0), (-.62, .98, 0), (-.75, .6, 0)], 14)]
        with M.at(0, 0, .1):
            M.slab(o, .3, 0, .65, 0, m, b=.02)
            M.slab([(a * .92, b * .92) for a, b in o], .01, 0, .95, 0, 'brass:#b08a40', b=0)
            with M.moving('lid', (-.75, .96, 0), axis='z', angle=-.6, rest=.6): M.slab(o, .03, 0, .96, 0, m, b=.01)
            M.rod((.6, .95, .5), (.36, 1.72, .5), .012, m, n=4)
            for x, z in ((-.6, .65), (.6, .65), (-.35, -.8)): M.lathe([(.04, 0), (.05, .1), (.08, .5), (.08, .65)], x, 0, z, m, n=8); M.ball(.04, x, .03, z, BRASS, n=6)
            M.box(1.5, .08, .22, 0, .62, .9, m); keys(1.3, .7, .9)
            for s in (-1, 1): M.box(.1, .14, .22, s * .7, .62, .9, m)
            M.box(.5, .25, .02, 0, .97, .6, m, rx=-.25)
        return
    m = 'wood_fine:#5a2e1a:g:t'
    M.box(1.55, 1.3, .4, 0, 0, -.15, m, b=.02); M.box(1.62, .05, .48, 0, 1.3, -.14, m, b=.015)
    panel(M, 1.2, .36, 0, .88, .06, m, .03, .05, inner='wood_carved'); panel(M, 1.2, .45, 0, .12, .06, m, .03, .05)
    M.box(1.55, .1, .34, 0, .62, .2, m, b=.015); keys(1.35, .72, .26)
    M.box(1.35, .1, .08, 0, .72, .12, m)
    for s in (-1, 1):
        M.box(.1, .16, .36, s * .725, .62, .21, m); leg(M, s * .72, 0, .3, .62, .035, m); M.box(.1, .08, .36, s * .72, 0, .2, m)
        M.box(.04, .02, .1, s * .08, .06, .1, BRASS, b=0)
        if M.hi: M.rod((s * .6, 1.0, .06), (s * .6, 1.0, .16), .01, BRASS); cup(M, s * .6, 1.0, .16); candle(M, s * .6, 1.04, .16, .12, .015, lit=False)
    M.box(.6, .02, .08, 0, .84, .1, m); M.card(.36, .24, 0, .97, .1, 'pic:script', rx=-.2)

# ------------------------------------------------------------------ food
@tab('feast', ['banquet', 'tavern', 'tea'], surface='food')
def feast(M, v):
    if v == 'tea':
        teapot(M, 0, 0, 0, 1.7)
        for i in range(6): teacup(M, -1.2 + i * .48, 0, .32 if i % 2 else -.32, 1.4)
        for x in (-.8, .8):
            M.cyl(.01, .4, x, 0, 0, GOLD, n=6)
            for k, r in enumerate((.18, .14, .1)):
                plate(M, x, .05 + k * .14, 0, r)
                for i in range(5 - k): a = i / (5 - k) * TAU; M.cyl(.025, .03, x + math.cos(a) * r * .6, .06 + k * .14, math.sin(a) * r * .6, 'flesh:' + PASTEL[i], n=8, r2=.032, b=0)
        cake(M, .4, 0, -.02, .15, .13); cake(M, -.4, 0, .02, .14, .11, ic='#a0c8f0')
        for x in (-1.25, 1.25): pot(M, x, 0, 0, .7, 'ceramic:#f0e0e8'); bouquet(M, x, .2, 0, .14, 7, ('#f08ab0', '#f4f0e8'), .05)
        return
    tav = v == 'tavern'; pm = 'wood_light:#8a6040' if tav else 'steel'
    platter(M, 0, 0, 0, .4, pm, .75); roast(M, 0, .01, 0, 1.6)
    if M.hi:
        for i in range(10): a = i / 10 * TAU; M.ball(.04, math.cos(a) * .31, .05, math.sin(a) * .22, 'flesh:' + ('#e86a1a' if i % 2 else '#5a8a2a'), n=6)
    platter(M, -.72, 0, .05, .24, pm); pie(M, -.72, .012, .05, .2)
    platter(M, .72, 0, -.05, .26, pm, .7)
    if tav: cheese(M, .72, .012, -.05, .18, .12)
    else: fish(M, .72, .06, -.05, 1.6, PI / 2, '#c89070', PI / 2); M.ball(.03, .8, .04, .08, 'flesh:#f0d020', n=6)
    bowl(M, 1.22, 0, .05, .22, .12, pm if tav else GOLD)
    with M.at(1.22, .07, .05, sc=1.35): fruit_heap(M, 0, 0, 0, .16, 8)
    platter(M, -1.22, 0, -.05, .25, pm); loaf(M, -1.22, .012, -.12, 1.4, .3); loaf(M, -1.2, .012, .06, 1.3, -.2); loaf(M, -1.22, .12, -.03, 1.1, 1.2)
    cheese(M, -.42, 0, -.33, .12, .09)
    if tav: platter(M, .42, 0, .32, .14, pm); [M.tube([(.33, .03, .27 + k * .05), (.42, .04, .28 + k * .05), (.51, .03, .27 + k * .05)], .022, 'flesh:#8a3a1a', n=6) for k in range(3)]
    else: cake(M, .42, 0, .3, .13, .13)
    for i in range(6):
        x = -1.3 + i * .5; z = .4 if i % 2 else -.4
        if tav: mug(M, x + .1, 0, z, 1.3, ry=i)
        else: goblet(M, x + .12, 0, z, 1.4)
    bottle(M, .42, 0, -.33, .4, '#4a1020'); bottle(M, -.98, 0, .36, .36, '#2e6a3a', 1); bottle(M, .98, 0, -.36, .36, '#6a3a14', 2)

@tab('cake_tier', ['wedding', 'chocolate', 'royal'], surface='food')
def cake_tier(M, v):
    c, ic = {'wedding': ('#fbf4e8', '#f4a8c0'), 'chocolate': ('#6a3a20', '#3a1c10'), 'royal': ('#f4ecd8', '#6a3a9a')}[v]
    M.lathe([(0, 0), (.14, 0), (.04, .04), (.04, .08), (.3, .11), (.3, .13), (0, .13)], m=GOLD if v != 'chocolate' else 'steel', n=20)
    y = .13
    for i, (r, h) in enumerate(((.26, .2), (.18, .17), (.11, .14))):
        cake(M, 0, y, 0, r, h, c, ic, 16, i == 2 and v != 'royal'); y += h + .02
        if v == 'wedding' and M.hi:
            for k in range(6): a = k / 6 * TAU + i; rose(M, math.cos(a) * r, y - .02, math.sin(a) * r, .025, '#e0406a', (math.cos(a), 1, math.sin(a)))
    if v == 'royal': crown(M, 0, y, 0, .07)

def crown(M, x, y, z, r=.1, m=GOLD, cap=RED, n=8):
    with M.at(x, y, z, sc=r / .1):
        M.lathe([(.095, 0), (.1, 0), (.105, .05), (.1, .05), (.095, 0)], m=m, n=20)
        M.ring(.1, .006, 0, .004, 0, m, n=20, k=4); M.ring(.105, .006, 0, .05, 0, m, n=20, k=4)
        if cap: M.lathe([(.098, .03), (.095, .07), (.06, .11), (0, .115)], m=f'velvet:{cap}:t', n=14, crease=120)
        for i in range(n):
            a = i / n * TAU; d = V((math.sin(a), 0, math.cos(a)))
            with M.at(d.x * .104, .05, d.z * .104, ry=a): M.ext([(-.03, 0), (.03, 0), (.012, .03), (.02, .045), (0, .075), (-.02, .045), (-.012, .03)], .006, m=m, b=0)
            M.ball(.009, d.x * .104, .13, d.z * .104, m, n=6)
            if M.hi:
                M.ball(.011, d.x * .104, .027, d.z * .104, 'gem:' + ('#d01030', '#1060e0', '#10b050', '#1060e0')[i % 4], n=6)
                if i % 2 == 0: M.tube([d * .1 + V((0, .05, 0)), d * .1 + V((0, .1, 0)), d * .05 + V((0, .13, 0)), V((0, .125, 0))], .006, m, n=4, res=6)
        M.ball(.016, 0, .135, 0, m, n=8); M.box(.008, .04, .008, 0, .145, 0, m, b=0); M.box(.028, .008, .008, 0, .165, 0, m, b=0)

@tab('fruit_bowl', ['a', 'gold', 'apples'], surface='food')
def fruit_bowl(M, v):
    if v == 'gold':
        M.lathe([(0, 0), (.08, 0), (.03, .03), (.025, .08), (.12, .11), (.2, .17), (.19, .175), (.1, .125), (0, .11)], m=GOLD, n=18); fruit_heap(M, 0, .12, 0, .18, 9); return
    bowl(M, 0, 0, 0, .2, .1, 'ceramic:#3a6aa0:t' if v == 'a' else 'wood_light')
    if v == 'a': fruit_heap(M, 0, .05, 0, .18, 9)
    else:
        for i in range(9 if M.hi else 4): a = i * 2.4; d = .1 if i < 6 else .04; fruit(M, math.cos(a) * d, .05 + (0 if i < 6 else .07), math.sin(a) * d, .048)

@tab('plates', ['setting', 'stack', 'dirty'], surface='ceramic')
def plates(M, v):
    if v == 'stack':
        for x, n in ((-.25, 8), (.05, 5)):
            for i in range(n): plate(M, x, i * .02, 0, .14, 'ceramic' if i % 2 else 'ceramic:#d8e0f0')
        for i in range(4): bowl(M, .35, i * .03, .05, .1, .06, 'ceramic:#c8d8e8')
        return
    for s in (-1, 1):
        x = s * .25; plate(M, x, 0, 0, .14); plate(M, x, .012, 0, .1, 'ceramic:#e8eef8')
        if M.hi:
            M.box(.015, .006, .18, x + .18, 0, 0, 'steel', b=0); M.box(.015, .006, .18, x - .18, 0, 0, 'steel', b=0); M.ring(.14, .004, x, .022, 0, GOLD, n=16, k=3)
        goblet(M, x + .17, 0, -.2)
        if v == 'dirty':
            M.cyl(.06, .004, x, .02, 0, 'gloss:#8a3a1a', n=8, b=0, sc=(1, 1, .7)); drumstick(M, x - .05, .04, 0, .5, rz=-1.5, ry=s)
        else: M.box(.08, .015, .12, x, .022, 0, f'linen:{RED}:t', ry=.6, b=.005)

@tab('bottles', ['wine', 'potions', 'tavern'], surface='glass')
def bottles(M, v):
    if v == 'potions':
        for i, c in enumerate(('#e02080', '#20c060', '#3080ff', '#f0a020', '#a040ff')):
            x = -.24 + i * .12; z = (i % 2) * .12 - .06; r = .045 + (i % 3) * .01
            if i % 2: M.lathe([(0, 0), (r, 0), (r * .3, .12), (r * .3, .18), (0, .18)], x, 0, z, f'gloss:{c}:e0.35', n=10); h = .18
            else: M.lathe([(0, 0), (r * .7, .01), (r, r), (r * .7, r * 1.7), (.015, r * 2.1), (.015, r * 2.1 + .06), (0, r * 2.1 + .06)], x, 0, z, f'gloss:{c}:e0.35', n=10, crease=80); h = r * 2.1 + .06
            M.cyl(.016, .03, x, h - .005, z, 'matte:#a07a50', n=6)
        return
    cols = ['#2e6a3a', '#4a1020', '#3a4a1a', '#6a3a1a', '#2a3a4a'] if v == 'wine' else ['#6a3a14', '#3a5a2a', '#7a5a2a', '#4a2a1a', '#5a6a4a']
    for i in range(5): bottle(M, -.24 + i * .12, 0, (i % 2) * .14 - .07, .28 + (i * 7 % 3) * .04, cols[i], 0 if v == 'wine' else i % 3)

@tab('mugs', ['a', 'pewter', 'spilled'])
def mugs(M, v):
    m = 'steel:#8a8a90' if v == 'pewter' else OAK
    for i, (x, z) in enumerate(((-.17, .05), (.02, -.08), (.18, .06), (-.05, .1))):
        if v == 'spilled' and i == 2:
            with M.at(x, .045, z, rz=PI / 2): mug(M, 0, -.06, 0, 1, m, foam=False)
            M.cyl(.12, .004, x - .02, 0, z, 'gloss:#a86a1a', n=10, b=0, sc=(1.3, 1, .8)); continue
        mug(M, x, 0, z, 1.1, m, i * 1.7, foam=v != 'spilled')

@tab('books', ['stack', 'row', 'open'], surface='paper')
def books(M, v):
    if v == 'row':
        x = -.28
        for i in range(9):
            t = .04 + (i * 5 % 3) * .012; h = .22 + (i * 7 % 4) * .02
            with M.at(x, h / 2, 0, rz=.25 if i == 8 else 0):
                with M.at(M=Matrix(((0, 1, 0, 0), (0, 0, -1, 0), (-1, 0, 0, 0), (0, 0, 0, 1)))): book(M, 0, -t / 2, 0, .18, t, h, BOOKC[i % 8])
            x += t + .004 + (.06 if i == 7 else 0)
        for s in (-1, 1): M.box(.03, .16, .14, s * .31 if s < 0 else x + .08, 0, 0, BRASS)
        return
    y = 0
    for i in range(5 if v == 'stack' else 3):
        h = .04 + (i % 3) * .012; book(M, -.14 if v == 'open' else -.12, y, 0, .2 - i * .01, h, .27 - i * .01, BOOKC[(i * 3) % 8], M.rnd(-.3, .3)); y += h
    if v == 'open': open_book(M, .14, 0, .02, .3, .22, ry=-.2); scroll_roll(M, .12, 0, -.2, ry=.3)
    else:
        for i in range(2): book(M, .16, i * .05, .03, .18, .05, .24, BOOKC[i + 5], .4 * i + .2)

@tab('gift_pile', ['bright', 'baby', 'royal'], surface='paper')
def gift_pile(M, v):
    cols, ribs = {'bright': (BRIGHT, ['#f0c040', '#ffffff', '#d8302a']), 'baby': (PASTEL, ['#ffffff', '#f0d080']), 'royal': (['#7a1a2a', '#4a2a7a', '#1a3a6a', '#f0e8d8'], ['#e8b840'])}[v]
    L = [(0, 0, 0, .6, .5, .5), (.55, 0, .15, .4, .35, .4), (-.52, 0, .1, .38, .6, .38), (.1, 0, .45, .35, .25, .3), (-.2, 0, -.45, .45, .4, .35), (.4, 0, -.4, .3, .3, .3),
         (.02, .5, 0, .42, .36, .38), (.55, .35, .15, .25, .22, .25), (-.52, .6, .1, .24, .2, .24), (0, .86, 0, .26, .24, .26), (-.4, 0, .48, .22, .2, .22)]
    for i, (x, y, z, w, h, d) in enumerate(L): gift(M, w, h, d, x, y, z, cols[i % len(cols)], ribs[i % len(ribs)], M.rnd(-.4, .4))

@tab('balloons', ['bunch', 'single', 'hearts'], surface='rubber')
def balloons(M, v):
    M.meta['ao'] = False
    M.box(.12, .1, .12, m=GOLD if v != 'single' else 'satin:#d8302a', b=.02)
    n = 1 if v == 'single' else 7
    with M.moving('bunch', (0, .1, 0), kind='sway', axis='z', amp=.04, speed=.9):
        for i in range(n):
            a = i * 2.4; d = 0 if i == 0 else .33 + (i % 2) * .08; p = (math.cos(a) * d, 2.3 - (i % 3) * .22 - (0 if i else -.1), math.sin(a) * d)
            c = BRIGHT[i % 7] if v != 'hearts' else ('#e8304a', '#f08ab0', '#f8f0f0')[i % 3]
            M.tube([(0, .1, 0), (p[0] * .5 + .03, 1.1, p[2] * .5), (p[0], p[1] - (.18 if v == 'hearts' else .28), p[2])], .004, 'matte:#f0f0f0', n=3, caps=False)
            if v == 'hearts':
                with M.at(*p, ry=a): heart(M, .46, .18, f'rubber:{c}:t')
            else: balloon(M, *p, .22, c)

def heart_o(s, n=24):
    o = []
    for i in range(n):
        t = i / n * TAU; x = 16 * math.sin(t) ** 3; y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t); o.append((x / 32 * s, (y + 2) / 32 * s))
    return o

def heart(M, s, d, m):
    """Puffy heart centred on the origin, facing +Z."""
    o = heart_o(s, 32); n = len(o)
    if area2(o) < 0: o.reverse()
    cy = -s * .08; v, f = [], []; R = 6
    for r in range(-R, R + 1):
        th = r / R * PI / 2 * .97; k = math.cos(th) ** .8
        v += [(x * k, cy + (y - cy) * k, math.sin(th) * d / 2) for x, y in o]
    for r in range(2 * R):
        for i in range(n): f.append((r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i))
    v += [(0, cy, -d / 2), (0, cy, d / 2)]
    for i in range(n): f += [(len(v) - 2, (i + 1) % n, i), (len(v) - 1, 2 * R * n + i, 2 * R * n + (i + 1) % n)]
    return M.add(v, f, m, crease=180)

@tab('pumpkin', ['a', 'pile', 'lantern', 'white'], surface='food', r=2)
def pumpkin_(M, v):
    if v == 'pile': pumpkin(M, 0, 0, 0, .3); pumpkin(M, .42, 0, .15, .2, '#d86a14', 1); pumpkin(M, -.3, 0, .3, .15, '#e8a030', 2); return
    pumpkin(M, 0, 0, 0, .3, '#e8e0c8' if v == 'white' else '#e07a1a', face=v == 'lantern')
    if v == 'lantern': M.meta['toggle'] = 'invert'; M.mark('light', 0, .25, .4, intensity=3, range=5, color='#ff9a30', night=1)

@tab('onion_patch', ['onions', 'cabbages', 'pumpkins'], surface='dirt')
def onion_patch(M, v):
    M.box(3, .06, 3, 0, -.02, 0, 'dirt:#5a3e28', b=0)
    for s in (-1, 1): M.box(3.1, .12, .08, 0, 0, s * 1.5, WORN, b=.01); M.box(.08, .12, 3, s * 1.5, 0, 0, WORN, b=.01)
    for r in range(4):
        z = -1.1 + r * .73
        M.grid(lambda u, t, z=z: (lerp(1.4, -1.4, u), .04 + .1 * math.sin(t * PI) * min(1, min(u, 1 - u) * 10), z + (t - .5) * .5), 8, 4, 'dirt:#4e3622')
        n = {'onions': 7, 'cabbages': 5, 'pumpkins': 3}[v]
        for i in range(n):
            x = -1.2 + i * 2.4 / (n - 1) + M.rnd(-.05, .05)
            if v == 'onions':
                M.ball(.07, x, .16, z, 'flesh:#d8b070', sq=.9, n=7)
                for k in range(3 if M.hi else 1):
                    a = k * 2.1 + i; M.tube([(x, .2, z), (x + math.cos(a) * .05, .36, z + math.sin(a) * .05), (x + math.cos(a) * .12, .5, z + math.sin(a) * .12)], [.016, .012, .002], 'satin:#5a8a2a:w0.3', n=3, caps=False)
            elif v == 'cabbages':
                M.ball(.14, x, .24, z, 'flesh:#8ab860', sq=.85, n=8)
                if M.hi: blossom(M, x, .14, z, .26, '#5a8a3a', 6, (0, 1, 0), 0)
            elif (i + r) % 2 == 0:
                with M.at(x, .1, z, sc=.6): pumpkin(M, 0, 0, 0, .3, ry=i)
            else: M.blob(.25, x, .15, z, 'leaves', sq=(1, .5, 1), amp=.3, sub=2)
