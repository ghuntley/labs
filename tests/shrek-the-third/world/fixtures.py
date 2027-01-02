"""Lights, hearths, doors and wall fittings."""
from common import *
from nature import rock, log, endcap

def fix(name, variants=None, **kw): return model(name, 'fixtures', variants, **kw)

@fix('candle', ['a', 'dish', 'trio'], toggle='invert', surface='food')
def candle_(M, v):
    if v == 'trio':
        M.cyl(.09, .015, m=BRASS, n=14)
        for i, h in enumerate((.2, .14, .1)): a = i * 2.1; candle(M, math.cos(a) * .045, .015, math.sin(a) * .045, h, .025)
        return
    if v == 'dish':
        M.lathe([(0, 0), (.05, 0), (.08, .02), (.075, .025), (.03, .015), (.025, .05), (0, .05)], m=BRASS, n=14); M.ring(.02, .005, .09, .02, 0, BRASS, rx=PI / 2, n=8, k=4); candle(M, 0, .04, 0, .16, .02); return
    M.lathe([(0, 0), (.05, 0), (.05, .01), (.015, .03), (.012, .07), (.025, .09), (0, .09)], m=BRASS, n=12); candle(M, 0, .085, 0, .15, .016)

def cup(M, x, y, z, m=BRASS): M.lathe([(0, 0), (.012, 0), (.04, .02), (.04, .028), (.022, .028), (.022, .05), (0, .05)], x, y, z, m, n=10)

@fix('candelabra', ['floor', 'table'], toggle='invert')
def candelabra(M, v):
    s = 1 if v == 'floor' else .32; m = GOLD if v == 'floor' else BRASS
    with M.at(sc=s):
        M.lathe([(0, 0), (.22, 0), (.22, .03), (.12, .08), (.05, .16), (.035, .5), (.06, .56), (.035, .62), (.03, 1.1), (.055, 1.16), (.03, 1.22), (.025, 1.5), (0, 1.5)], m=m, n=12)
        n = 4 if v == 'floor' else 2
        for i in range(n):
            a = i / n * TAU; d = V((math.cos(a), 0, math.sin(a)))
            M.tube([V((0, 1.2, 0)), d * .15 + V((0, 1.12, 0)), d * .27 + V((0, 1.25, 0)), d * .28 + V((0, 1.4, 0))], .016 if s == 1 else .03, m, n=6, res=8)
    for i in range(n + 1):
        a = i / n * TAU; r = .28 * s if i < n else 0; x, y, z = math.cos(a) * r, (1.4 if i < n else 1.5) * s, math.sin(a) * r
        cup(M, x, y, z, m); candle(M, x, y + .04, z, .2 if s == 1 else .14, .02 if s == 1 else .014)

@fix('chandelier', ['gold', 'wheel', 'crystal'], toggle='invert')
def chandelier(M, v):
    M.ground = False
    m = {'gold': GOLD, 'wheel': IRON, 'crystal': GOLD}[v]; R = 1.1; y = .5
    for i in range(8 if M.hi else 1):
        if M.hi: M.ring(.05, .012, 0, 1.25 + i * .09, 0, m, n=8, k=4, rx=PI / 2, ry=(i % 2) * PI / 2)
        else: M.cyl(.02, .8, 0, 1.2, 0, m, n=4)
    n = 10 if v != 'wheel' else 8
    if v == 'wheel':
        M.lathe([(R - .08, y - .06), (R + .04, y - .06), (R + .04, y + .06), (R - .08, y + .06), (R - .08, y - .06)], m=ROUGH, n=24, crease=30)
        for i in range(6): a = i / 6 * TAU; M.beam((0, y, 0), (math.cos(a) * R, y, math.sin(a) * R), .06, .06, ROUGH)
        for i in range(4): a = i / 4 * TAU + .4; M.rod((math.cos(a) * R, y, math.sin(a) * R), (0, 1.3, 0), .012, IRON, n=4)
        M.cyl(.12, .2, 0, y - .1, 0, IRON)
    else:
        M.lathe([(0, 0), (.06, .08), (.04, .15), (.16, .3), (.18, .42), (.08, .55), (.05, .8), (.1, .9), (.04, 1.0), (.03, 1.25), (0, 1.25)], m=m, n=14)
        M.ring(R * .55, .02, 0, .95, 0, m, n=20, k=5)
        for i in range(n):
            a = i / n * TAU; d = V((math.sin(a), 0, math.cos(a)))
            M.tube([d * .15 + V((0, .4, 0)), d * .5 + V((0, .22, 0)), d * .9 + V((0, .3, 0)), d * R + V((0, y, 0))], .022, m, n=6, res=8)
            if i % 2 == 0:
                M.tube([d * .05 + V((0, .85, 0)), d * .3 + V((0, .8, 0)), d * R * .55 + V((0, .95, 0))], .016, m, n=5, res=5)
                p = d * R * .55; cup(M, p.x, .95, p.z, m); candle(M, p.x, .99, p.z, .14, .018, lit=M.hi and v == 'gold')
                if v != 'gold' or M.lod: M.ball(.02, p.x, 1.17, p.z, 'glow:#ffc070', sq=(1, 1.8, 1), n=6)
        if v == 'crystal':
            M.ring(R, .015, 0, y, 0, m, n=24, k=4)
            for i in range(30 if M.hi else 10):
                a = i / (30 if M.hi else 10) * TAU; L = .15 + .15 * (i % 3 == 0)
                for rr, yy in ((R, y), (R * .55, .95)):
                    x, z = math.sin(a) * rr, math.cos(a) * rr
                    M.lathe([(0, -L - .08), (.025, -L - .03), (0, -L + .02)], x, yy, z, 'gem:#e8f0ff', n=4); M.rod((x, yy, z), (x, yy - L, z), .004, 'chrome:#ffffff', n=3)
    for i in range(n):
        a = i / n * TAU; x, z = math.sin(a) * R, math.cos(a) * R; cup(M, x, y + (.05 if v == 'wheel' else 0), z, m); candle(M, x, y + .09, z, .2, .025)
    M.mark('light', 0, y - .6, 0, intensity=22, range=16, color='#ffc080', flicker='candle')

@fix('torch_wall', toggle='invert', surface='metal')
def torch_wall(M, v):
    M.ground = False
    M.ext(mirror2([(0, 0), (.06, .08), (.07, .3), (0, .42)]), .03, 0, .05, -.13, IRON)
    M.tube([(0, .2, -.12), (0, .18, 0), (0, .3, .08)], .018, IRON, n=6, res=6)
    with M.at(0, .12, .04, rx=.3):
        M.cyl(.025, .5, m=ROUGH, r2=.04, n=8); M.ring(.045, .012, 0, .2, 0, IRON, n=10, k=4)
        M.lathe([(.03, .4), (.06, .45), (.065, .55), (.04, .6), (0, .61)], m='canvas:#4a3828', n=8)
        M.mark('torch', 0, .58, 0)

def coals(M, x, y, z, r, n=10):
    M.cyl(r, .03, x, y, z, 'ash', n=12)
    for i in range(n if M.hi else 4):
        a = M.rnd(0, TAU); d = M.rnd(0, r * .8); M.ball(r * M.rnd(.15, .25), x + math.cos(a) * d, y + .04, z + math.sin(a) * d, 'glow:#ff5a1a' if i % 2 else 'matte:#2a2220', sq=.7, n=5)

@fix('brazier', ['iron', 'bronze'], toggle='invert')
def brazier(M, v):
    m = IRON if v == 'iron' else 'bronze'
    for i in range(3):
        a = i * TAU / 3; d = V((math.cos(a), 0, math.sin(a)))
        M.tube([d * .36, d * .3 + V((0, .15, 0)), d * .12 + V((0, .6, 0)), d * .3 + V((0, 1.0, 0)), d * .4 + V((0, 1.25, 0))], .028, m, n=6, res=10)
    M.ring(.17, .02, 0, .55, 0, m, n=12, k=4)
    M.lathe([(0, .9), (.15, .92), (.32, 1.05), (.4, 1.22), (.37, 1.22), (.28, 1.08), (0, 1.0)], m=m, n=18)
    M.ring(.4, .025, 0, 1.22, 0, m, n=18, k=5); coals(M, 0, 1.1, 0, .3, 14)
    M.mark('fire', 0, 1.12, 0, scale=.42, light=.8)

@fix('lamppost', ['a', 'double'], toggle='invert', surface='metal')
def lamppost(M, v):
    m = 'iron:#26302c'
    M.lathe([(0, 0), (.2, 0), (.2, .1), (.14, .18), (.12, .6), (.08, .75), (.09, .8), (.055, .9), (.045, 3.2), (.07, 3.25), (.05, 3.3), (0, 3.3)], m=m, n=12)
    def head(x, y):
        M.lathe([(0, 0), (.05, 0), (.12, .1), (0, .1)], x, y, 0, m, n=6)
        M.lathe([(.11, .1), (.17, .5)], x, y, 0, 'glow:#ffd890:l2', n=6, smooth=False)
        for i in range(6): a = i / 6 * TAU; M.rod((x + math.sin(a) * .115, y + .1, math.cos(a) * .115), (x + math.sin(a) * .175, y + .5, math.cos(a) * .175), .012, m, n=4)
        M.lathe([(0, .5), (.23, .5), (.2, .54), (.06, .68), (.03, .72), (.04, .76), (0, .84)], x, y, 0, m, n=6 if M.lod else 12)
    if v == 'a':
        head(0, 3.25); M.rod((-.25, 3.0, 0), (.25, 3.0, 0), .02, m, n=6); M.mark('light', 0, 3.5, 0, intensity=25, range=14, night=1, flicker=0)
    else:
        M.cyl(.04, .5, 0, 3.2, 0, m); M.ball(.07, 0, 3.75, 0, m)
        for s in (-1, 1): M.tube([(0, 3.0, 0), (s * .3, 3.0, 0), (s * .55, 3.2, 0)], .03, m, res=6); head(s * .55, 3.18)
        M.mark('light', 0, 3.5, 0, intensity=30, range=16, night=1, flicker=0)

def lantern(M, x=0, y=0, z=0, s=1., m=BLACK, glow=True):
    with M.at(x, y, z, sc=s):
        M.cyl(.11, .04, m=m, n=8); M.cyl(.1, .02, 0, .04, 0, BRASS, n=8)
        for i in range(4): a = i * PI / 2 + PI / 4; M.box(.018, .24, .018, math.cos(a) * .1, .05, math.sin(a) * .1, m, b=0)
        M.lathe([(.085, .06), (.085, .28)], m='glow:#ffc878:e1.2' if glow else 'clear', n=8)
        M.lathe([(0, .28), (.13, .28), (.13, .3), (.05, .37), (.04, .4), (0, .4)], m=m, n=8)
        M.ring(.05, .008, 0, .44, 0, m, rx=PI / 2, n=10, k=4)

@fix('lantern', toggle='invert')
def lantern_(M, v):
    lantern(M); M.mark('light', 0, .25, 0, intensity=6, range=7, color='#ffb060')

@fix('fireplace', ['stone', 'marble', 'brick'], toggle='invert', relief=1)
def fireplace(M, v):
    m, t = {'stone': ('stone_rough', ROUGH), 'marble': ('marble', 'marble'), 'brick': ('brick', DARK)}[v]
    W, D = 2.6, 1.0
    M.box(W, .1, D + .3, 0, 0, .15, 'flagstone' if v != 'marble' else 'marble:#8a8480', b=.02)
    for s in (-1, 1):
        M.box(.6, 1.4, D, s * 1.0, .1, 0, m, b=0 if v != 'marble' else .03)
        if v == 'marble': M.cyl(.1, 1.2, s * .95, .2, D / 2, t, n=12); M.box(.3, .1, .3, s * .95, .1, D / 2 - .05, t); M.box(.3, .1, .3, s * .95, 1.4, D / 2 - .05, t)
    M.box(1.4, 1.4, .25, 0, .1, -D / 2 + .125, 'brick:#3a302c:d0.6', b=0)
    M.box(W, .4, D, 0, 1.5, 0, m, b=0 if v != 'marble' else .03)
    if v == 'stone':
        for i in range(5): M.box(.3 + (i % 2) * .02, .32, .12, (i - 2) * .3, 1.22 + (.04 if i == 2 else 0) - abs(i - 2) * .03, D / 2 - .04, 'stone_trim:#a89c88', b=.03, rz=-(i - 2) * .08)
    else: M.box(1.5, .2, .5, 0, 1.3, .25, m, b=.02)
    M.box(W + .25, .14, D + .2, 0, 1.9, .08, t, b=.03)
    M.box(W - .3, 1.0, D - .2, 0, 2.04, -.1, m if v != 'marble' else 'plaster', b=0, taper=(.8, .9))
    if v == 'marble': M.ext(circle(.3, 20), .05, 0, 2.5, .32, GOLD)
    coals(M, 0, .1, .05, .4, 12)
    for s in (-1, 1): M.box(.04, .2, .5, s * .35, .1, .1, IRON); M.ball(.05, s * .35, .36, .36, BRASS, n=8); M.cyl(.02, .25, s * .35, .1, .36, IRON, n=6)
    log(M, .8, .08, 0, .3, 0, .2, 'bark:#3a2a20', False); log(M, .7, .07, 0, .32, .15, -.3, 'bark:#3a2a20', False)
    M.mark('fire', 0, .25, .1, scale=.7, smoke=False)

@fix('cauldron', ['brew', 'empty', 'stew'])
def cauldron(M, v):
    for i in range(3): a = i * TAU / 3; M.rod((math.cos(a) * .38, 0, math.sin(a) * .38), (math.cos(a) * .28, .3, math.sin(a) * .28), .04, IRON, r2=.06)
    M.lathe([(0, .15), (.25, .18), (.45, .32), (.54, .55), (.5, .75), (.42, .86), (.47, .92), (.46, .96), (.4, .93), (.4, .86), (.47, .7), (0, .6)], m='iron:#2c2c30', n=22, crease=70)
    for s in (-1, 1): M.ring(.08, .018, s * .5, .86, 0, IRON, rx=PI / 2, n=10, k=4)
    if v != 'empty':
        c = '#60e040' if v == 'brew' else '#a8602a'
        M.cyl(.44, .02, 0, .8, 0, f'gloss:{c}' + (':e1.2' if v == 'brew' else ''), n=18, b=0)
        for i in range(6): a = i * 2.4; d = .1 + (i % 3) * .1; M.ball(.04 + (i % 2) * .03, math.cos(a) * d, .82, math.sin(a) * d, f'gloss:{c}' + (':e1.5' if v == 'brew' else ''), n=6)
        M.mark('steam', 0, .9, 0, scale=.7, color='#a0ffa0' if v == 'brew' else '#f0f0f0')
        M.rod((.1, .7, 0), (.45, 1.3, .1), .02, PINE, n=6)

@fix('campfire', ['a', 'spit', 'cold'], toggle='invert', surface='stone')
def campfire(M, v):
    for i in range(10):
        a = i / 10 * TAU; rock(M, .15, math.cos(a) * .58, .07, math.sin(a) * .58, (1.1, .8, 1), 'rock:#77706a', seed=i, sub=2, cuts=3)
    if v == 'cold': M.cyl(.5, .04, m='ash', n=12)
    else: coals(M, 0, 0, 0, .45, 14)
    for i in range(5):
        a = i / 5 * TAU; M.rod((math.cos(a) * .4, .05, math.sin(a) * .4), (math.cos(a + .5) * .05, .5, math.sin(a + .5) * .05), .06, 'bark:#4a3828', r2=.04, n=7)
    if v != 'cold': M.mark('fire', 0, .1, 0, scale=.9)
    if v == 'spit':
        for s in (-1, 1):
            M.rod((s * .8, 0, 0), (s * .8, 1.0, 0), .03, ROUGH); M.rod((s * .8, .9, 0), (s * .8, 1.08, .1), .02, ROUGH); M.rod((s * .8, .9, 0), (s * .8, 1.08, -.1), .02, ROUGH)
        M.rod((-1, 1.0, 0), (1, 1.0, 0), .015, IRON, n=5); M.ball(.16, 0, 1.0, 0, 'flesh:#9a5424', sq=(1.6, 1, 1), n=10)

@fix('anvil')
def anvil(M, v):
    M.cyl(.3, .45, m='bark', n=12, r2=.26); endcap(M, .26, 0, .452, 0, rx=-PI / 2)
    m = 'iron:#3a3c42'
    M.box(.4, .08, .26, 0, .45, 0, m, taper=.8); M.box(.22, .14, .14, 0, .52, 0, m, taper=(1.2, 1.1)); M.box(.5, .14, .2, -.08, .65, 0, m, b=.015)
    M.box(.5, .012, .2, -.08, .79, 0, STEEL, b=0)
    with M.at(.17, .73, 0, rz=-PI / 2 + .08): M.lathe([(.09, 0), (.07, .12), (.03, .24), (0, .3)], m=m, n=10)

# ------------------------------------------------------------------ doors and gates
def door_leaf(M, w, h, m=PLANK, t=.07, pointed=0., studs=True, arched=True, hinge=-1):
    """Leaf spanning x 0..w (times -hinge) from the hinge at origin."""
    o = arch(w, h, 8, pointed) if arched else [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]
    cx = -hinge * w / 2
    with M.at(cx, 0, 0):
        M.ext(o, t, m=m, b=.01, grain='y')
        if M.hi:
            n = max(3, round(w / .2))
            for i in range(1, n):
                x = -w / 2 + i * w / n; top = h - (w / 2 - math.sqrt(max(0, (w / 2) ** 2 - x * x)) if arched and not pointed else (.3 if arched else 0)) - .02
                for s in (-1, 1): M.box(.012, top, .006, x, .01, s * t / 2, 'matte:#1e140c', b=0)
        for y in (h * .18, h * .62):
            for s in (-1, 1):
                L = w * .8; x0 = hinge * w / 2
                M.ext([(0, -.04), (L * .8, -.025), (L, 0), (L * .8, .025), (0, .04)] if hinge < 0 else [(0, -.04), (0, .04), (-L * .8, .025), (-L, 0), (-L * .8, .025)], .015, x0, y, s * (t / 2 + .006), IRON, b=0)
                if studs: rivets(M, (x0 - hinge * .08, y, s * (t / 2 + .015)), (x0 - hinge * L * .8, y, s * (t / 2 + .015)), 5)
        for s in (-1, 1):
            M.box(.08, .12, .015, -hinge * (w / 2 - .15), h * .42, s * (t / 2 + .005), IRON, b=0)
            M.ring(.055, .012, -hinge * (w / 2 - .15), h * .42, s * (t / 2 + .03), IRON, rx=PI / 2, n=10, k=4)

def door_frame(M, w, h, f=.16, d=.24, m=STONE, pointed=0., arched=True):
    inner = arch(w, h, 8, pointed) if arched else [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]
    outer = arch(w + 2 * f, h + f, 8, pointed) if arched else [(-w / 2 - f, 0), (w / 2 + f, 0), (w / 2 + f, h + f), (-w / 2 - f, h + f)]
    # open-bottomed surround: walk up the outside and back down the inside
    o = [outer[1]] + outer[2:] + [outer[0], inner[0]] + inner[:1:-1] + [inner[1]]
    M.ext(o, d, m=m, b=.02)

@fix('door', ['oak', 'red', 'plank', 'gothic'])
def door(M, v):
    w, h = 1.1, 2.25; p = .6 if v == 'gothic' else 0; ar = v != 'plank'
    m = {'oak': 'wood_fine:#6a4024', 'red': 'wood_painted:#8a2420:t', 'plank': WORN, 'gothic': DARK}[v]
    door_frame(M, w, h, .14, .26, TRIM if v != 'plank' else ROUGH, p, ar)
    with M.moving('leaf', (-w / 2, 0, 0), axis='y', angle=1.75):
        with M.at(-w / 2, 0, 0): door_leaf(M, w, h, m, pointed=p, arched=ar)

@fix('door_grand', ['castle', 'palace'])
def door_grand(M, v):
    w, h = 3.0, 4.6; pal = v == 'palace'
    door_frame(M, w, h, .3, .5, TRIM if not pal else 'marble', 0 if pal else .5, True)
    door_frame(M, w + .6, h + .3, .18, .36, STONE if not pal else GOLD, 0 if pal else .5, True)
    for s in (-1, 1):
        with M.moving('leaf' + ('L' if s < 0 else 'R'), (s * w / 2, 0, 0), axis='y', angle=-s * 1.6):
            full = arch(w, h, 10, 0 if pal else .5); half = [(0, 0)] + [p for p in full if p[0] >= -1e-6] 
            half = [(x * s, y) for x, y in half]
            if pal:
                M.ext(half, .12, m='wood_painted:#f0e8d8', b=.015)
                for z in (-.065, .065):
                    for y, hh in ((.3, 1.3), (1.9, 1.3)):
                        M.frame(rrect(1.0, hh, .05, 2, False), [(a, b + .06) for a, b in rrect(.88, hh - .12, .03, 2, False)], .03, s * .75, y, z, GOLD, b=0)
                    M.ball(.06, s * .15, 1.75, z * 1.6, GOLD, n=8)
            else:
                M.ext(half, .14, m='wood_fine:#5a3620', b=.015, grain='y')
                for z in (-.075, .075):
                    for y in (.6, 1.8, 3.0): M.box(1.4, .12, .02, s * .75, y, z, IRON, b=0); rivets(M, (s * .1, y + .06, z * 1.15), (s * 1.4, y + .06, z * 1.15), 7, .025)
                    if M.hi:
                        for i in range(1, 6): M.box(.015, 3.6, .01, s * i * .25, 0, z * .95, 'matte:#1e140c', b=0)
                    M.ring(.13, .025, s * .3, 1.5, z * 1.4, IRON, rx=PI / 2, n=12, k=5)

@fix('gate', ['iron', 'wood'])
def gate(M, v):
    for s in (-1, 1):
        if v == 'iron':
            M.box(.5, 3.0, .5, s * 2.0, 0, 0, STONE, b=.02); M.box(.64, .15, .64, s * 2.0, 3.0, 0, TRIM, b=.03); M.ball(.2, s * 2.0, 3.33, 0, TRIM, n=12)
        else: M.box(.25, 3.3, .25, s * 1.95, 0, 0, ROUGH, b=.03)
    if v == 'wood': M.box(4.6, .25, .3, 0, 3.2, 0, ROUGH, b=.03)
    for s in (-1, 1):
        W = 1.72 if v == 'iron' else 1.8
        with M.moving('leaf' + ('L' if s < 0 else 'R'), (s * (W + .02), 0, 0), axis='y', angle=-s * 1.6):
            X = lambda u: s * (W + .02) - s * u
            if v == 'iron':
                top = lambda u: 2.3 + .6 * math.sin(u / W * PI / 2) ** 2
                n = 11 if M.hi else 6
                for i in range(n + 1):
                    u = .04 + i / n * (W - .08); M.box(.035, top(u) - .1, .035, X(u), .1, 0, BLACK, b=0)
                    if M.hi: M.lathe([(0, 0), (.04, .06), (0, .2)], X(u), top(u), 0, GOLD, n=4)
                for y in (.25, 1.0, 2.1): M.box(W, .05, .05, X(W / 2), y, 0, BLACK, b=0)
                M.tube([(X(W * i / 8), top(W * i / 8) - .05, 0) for i in range(9)], .03, BLACK, n=5)
                if M.hi:
                    for i in range(5): M.ring(.13, .015, X(.2 + i * .33), 1.55, 0, BLACK, rx=PI / 2, n=12, k=4)
                    M.ring(.3, .03, X(W - .35), 1.55, .03, GOLD, rx=PI / 2, n=16, k=4)
            else:
                for i in range(7): M.box(W / 7 - .015, 2.6 + M.rnd(-.05, .05), .07, X((i + .5) * W / 7), .1, 0, WORN, b=.01)
                for y in (.5, 2.1): M.box(W - .1, .16, .06, X(W / 2), y, -.06, ROUGH)
                M.beam((X(.15), .6, -.06), (X(W - .15), 2.15, -.06), .14, .05, ROUGH)

@fix('bars', ['a', 'door'])
def bars(M, v):
    def grille(x0, w, h=3.):
        n = int(w / .16)
        for i in range(n + 1): M.cyl(.02, h, x0 + i * w / n, 0, 0, IRON, n=6, b=0)
        for y in (.05, 1.0, 2.0, h - .08): M.box(w + .04, .07, .05, x0 + w / 2, y, 0, IRON, b=.008)
    if v == 'a': grille(-1.5, 3); return
    grille(-1.5, .9); grille(.6, .9); M.box(1.2, .07, .06, 0, 2.3, 0, IRON)
    for i in range(7): M.cyl(.02, .7, -.6 + i * .2, 2.3, 0, IRON, n=6, b=0)
    M.box(1.2, .07, .05, 0, 2.92, 0, IRON)
    with M.moving('leaf', (-.58, 0, 0), axis='y', angle=-1.7): grille(-.56, 1.12, 2.28); M.box(.16, .2, .1, .45, 1.0, 0, IRON)

@fix('ladder')
def ladder(M, v):
    for s in (-1, 1): M.box(.06, 4, .08, s * .26, 0, 0, 'wood_light:#a07a50')
    for i in range(12): M.rod((-.26, .3 + i * .32, 0), (.26, .3 + i * .32, 0), .022, 'wood_light:#a07a50', n=6)

# ------------------------------------------------------------------ wall and floor dressing
@fix('rug', ['red', 'blue', 'round', 'runner'], noshadow=1)
def rug(M, v):
    M.meta['ao'] = False
    if v == 'round':
        M.lathe([(1.6, 0), (1.6, .015)], m='carpet_royal', n=40)
        mm = mat('pic:rug3:m'); n = 40; vs = [(0, .016, 0)] + [(math.sin(i / n * TAU) * 1.6, .016, math.cos(i / n * TAU) * 1.6) for i in range(n + 1)]
        M.add(vs, [(0, i + 1, i + 2) for i in range(n)], mm, uv=[cell_uv(mm, .5 + p[0] / 3.2 * .98, .5 + p[2] / 3.2 * .98) for p in vs]); return
    if v == 'runner':
        M.box(1.6, .015, 6, m='carpet_royal:t', b=0)
        for s in (-1, 1): M.box(.08, .02, 6, s * .7, 0, 0, 'linen:#d8a838', b=0)
        return
    M.box(3, .015, 4, m='linen:#5a1a1a', b=0); M.card(3, 4, 0, .017, 0, 'pic:rug1:m' if v == 'red' else 'pic:rug2:m', rx=-PI / 2)
    if M.hi:
        for s in (-1, 1):
            for i in range(40): M.box(.03, .008, .1, -1.46 + i * .0749, 0, s * 2.05, 'matte:#e0d4b8', b=0)

def gilt_frame(M, w, h, f=.1, d=.07, m=GOLD, y=0):
    o = [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]; i = [(-w / 2 + f, f), (w / 2 - f, f), (w / 2 - f, h - f), (-w / 2 + f, h - f)]
    M.frame(o, i, d, 0, y, 0, m, b=.02, seg=2)
    if M.hi:
        o2 = [(-w / 2 + f * .7, f * .7), (w / 2 - f * .7, f * .7), (w / 2 - f * .7, h - f * .7), (-w / 2 + f * .7, h - f * .7)]
        M.frame(o2, [(a * .97, f + (b - f) * .97 + (h - 2 * f) * .015) for a, b in i], d * .6, 0, y, d * .2, m, b=.008)

PAINTINGS = ['king', 'queen', 'prince', 'frog', 'landscape', 'still', 'seascape', 'ship', 'flowers']
@fix('painting', PAINTINGS, surface='wood')
def painting(M, v):
    M.ground = False; M.meta['ao'] = False
    cell = {'king': 'portrait1', 'queen': 'portrait2', 'prince': 'portrait3', 'frog': 'portrait4'}.get(v, v)
    wide = v in ('landscape', 'seascape', 'ship'); w, h = (1.6, 1.15) if wide else (1.2, 1.5)
    gilt_frame(M, w, h, .12, .08, GOLD if v not in ('still', 'flowers') else DARK)
    M.box(w - .1, h - .1, .02, 0, .05, -.02, DARK, b=0); M.card(w - .22, h - .22, 0, h / 2, .0, f'pic:{cell}:g')

@fix('tapestry_hang', ['a', 'crest', 'royal'], surface='cloth')
def tapestry_hang(M, v):
    M.ground = False; w, h = 2.4, 3.3
    M.rod((-w / 2 - .15, h + .1, 0), (w / 2 + .15, h + .1, 0), .03, DARK); [M.ball(.06, s * (w / 2 + .17), h + .1, 0, GOLD, n=8) for s in (-1, 1)]
    m = {'a': 'tapestry:u1.3', 'crest': 'pic:crest2:m', 'royal': 'pic:rug1:m'}[v]
    M.grid(lambda u, vv: ((u - .5) * w, .1 + vv * h, .02 + math.sin(u * 20) * .015 * (1.2 - vv)), 24, 4, m, uvk=(w, h * 1.0) if v == 'a' else None, two=True, noao=True)
    if M.hi:
        for i in range(30): M.box(.02, .1, .01, -w / 2 + .04 + i * (w - .08) / 29, 0, .02, 'matte:#c8a040', b=0)

@fix('banner', ['red', 'blue', 'green'], surface='cloth')
def banner(M, v):
    M.ground = False; c, em = {'red': ('#9a1c28', 'crown'), 'blue': ('#2a4a8a', 'fleur'), 'green': ('#2e6a3a', 'tree')}[v]
    M.rod((-.7, 2.95, 0), (.7, 2.95, 0), .025, DARK); [M.cone(.04, .12, s * .7, 2.95, 0, GOLD, rz=-s * PI / 2) for s in (-1, 1)]
    M.tube([(-.5, 2.95, 0), (0, 3.3, 0), (.5, 2.95, 0)], .01, 'rope', n=4)
    M.mark('cloth', 0, 2.93, .03, kind='banner', size=[1.2, 2.9], color=c, emblem=em)
    with M.moving('cloth', (0, 0, 0), kind='none'): banner_cloth(M, 1.2, 2.9, 2.93, c)

def banner_cloth(M, w, h, top, c, z=.03):
    o = [(-w / 2, 0), (0, h * .18), (w / 2, 0), (w / 2, h), (-w / 2, h)]
    P = M.ext(o, .02, 0, top - h, z, f'linen:{c}:t', b=0); P.wind = [(top - p.y) / h * .5 for p in P.v]
    for s in (-1, 1):
        P = M.box(.06, h * .9, .03, s * (w / 2 - .1), top - h * .92, z, 'linen:#d8a838', b=0); P.wind = [(top - p.y) / h * .5 for p in P.v]
    P = M.ext([(0, -.3), (.22, 0), (0, .3), (-.22, 0)], .03, 0, top - h * .4, z, 'linen:#d8a838', b=0); P.wind = [.2] * len(P.v)

@fix('shield_wall', ['a', 'b', 'c', 'round'])
def shield_wall(M, v):
    M.ground = False
    for s in (-1, 1):
        with M.at(0, .5, -.03, rz=s * .75, sc=1.15):
            M.ext([(-.035, -.3), (.035, -.3), (.035, .62), (0, .75), (-.035, .62)], .012, m=STEEL, b=.004); M.box(.26, .035, .04, 0, -.33, 0, BRASS); M.cyl(.018, .16, 0, -.49, 0, 'leather', n=6); M.ball(.03, 0, -.5, 0, BRASS, n=6)
    shield(M, 0, .5, .03, .8, {'a': 'crest1', 'b': 'crest2', 'c': 'crest4', 'round': None}[v])

def heater(w, h):
    r = [(w / 2 * math.cos(a) ** .8 if a > 0 else w / 2, h / 2 - h * .35 - math.sin(a) * h * .65) for a in [i / 8 * PI / 2 for i in range(9)]]
    return [(0, -h / 2)] + r[::-1][1:] + [(w / 2, h / 2), (-w / 2, h / 2)] + [(-x, y) for x, y in r[:-1]]

def pic_poly(M, o, w, h, x, y, z, cell, bulge=0.):
    mm = mat('pic:' + cell); n = len(o)
    if area2(o) < 0: o = o[::-1]
    vs = [(0, 0, bulge)] + [(a, b, 0) for a, b in o]
    M.add(vs, [(0, i + 1, (i + 1) % n + 1) for i in range(n)], mm, uv=[cell_uv(mm, .5 + p[0] / w, .5 + p[1] / h) for p in vs], T=Matrix.Translation((x, y, z)))

def shield(M, x, y, z, s, cell):
    if cell is None:
        R = s * .42
        with M.at(x, y, z, rx=PI / 2):
            M.lathe([(0, -.02), (R, -.02), (R, .01), (R * .6, .05), (0, .07)], m='wood_painted:#7a2a20:t', n=20); M.ring(R, .02, 0, 0, 0, IRON, n=20, k=4); M.ball(R * .25, 0, .06, 0, STEEL, sq=.7, n=10)
        return
    w, h = s * .8, s; o = heater(w, h)
    M.ext(o, .04, x, y, z, STEEL, b=.012); pic_poly(M, [(a * .9, b * .9) for a, b in o], w * .9, h * .9, x, y, z + .022, cell, .03)
