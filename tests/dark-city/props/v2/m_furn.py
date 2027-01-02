"""Furniture built member by member."""
from craft import *


def slouch(amp=.006, f=5., seed=1, crease=.003):
    """Unevenness of stuffed upholstery, for sculpt(warp_=...)."""
    def fn(P):
        d = np.stack([noise(P, f, 2, seed + i) for i in range(3)], 1)
        return P + d * amp * 2 + (noise(P * [1, .5, 1], f * 3.5, 2, seed + 7, True) - .6)[:, None] * crease * 2
    return fn


def club(m, w, d, h, n, fab, seatf=None, arm=.17, y0=.1, ah=.62, style='club'):
    """An overstuffed club chair or sofa."""
    x, z = w / 2, d / 2; seatf = seatf or fab
    m('polish#3a2014')
    for sx in (-1, 1):
        for sz in (-1, 1):
            if style == 'club': leg(m, sx * (x - .1), sz * (z - .1), y0 + .01, .035, 'bun')
            else: post(m, sx * (x - .08), sz * (z - .08), y0 + .01, .03, .05)
    front = z - .03
    if style == 'club':
        base = sd.span((-x + .03, y0, -z + .02), (x - .03, .32, z - .04), .03)
        back = sd.span((-x + .04, .2, -z), (x - .04, h - .04, -z + .16), .06)
        back = back.add(sd.cap((-x + .12, h - .085, -z + .09), (x - .12, h - .085, -z + .09), .085), .05)
        back = back.move(0, -.3, z - .1).rot(rx=-.12).move(0, .3, -z + .14)
        cx, cy, R = x - arm / 2 - .005, ah - .08, arm / 2 + .005
        side = sd.span((x - arm + .01, y0, -z + .05), (x - .04, ah - .06, front), .025)
        roll = sd.rod((cx, cy, -z + .1), (cx, cy, front), R, .03)
        side = side.add(roll, .05).add(sd.ell((cx, cy, front - .01), (R * .85, R * .85, .03)), .01)
        body = base.add(back, .04).add(side.mirror('x'), .03)
    else:  # a plainer suite with gently rolled arms
        base = sd.span((-x + .02, y0, -z + .02), (x - .02, .32, z - .04), .025)
        back = sd.span((-x + .03, .2, -z), (x - .03, h, -z + .15), .05).add(sd.ell((0, h - .06, -z + .08), (x * .9, .08, .08)), .05)
        back = back.move(0, -.3, z - .1).rot(rx=-.1).move(0, .3, -z + .13)
        side = sd.span((x - arm, y0, -z + .03), (x - .01, ah - .03, front), .03).add(sd.rod((x - arm / 2, ah - .06, -z + .08), (x - arm / 2, ah - .06, front), arm / 2 + .008, .025), .03)
        body = base.add(back, .03).add(side.mirror('x'), .02)
    m(fab); m.sculpt(body, .008 if w < 1.2 else .01, 3000 if w < 1.2 else 4500, warp_=slouch(.005, 4, 3, .003))
    # welting round the arm fronts
    R_ = (arm / 2 + .005) * .8 if style == 'club' else arm / 2 * .8; cx = x - arm / 2 - (.005 if style == 'club' else 0); cy = ah - (.08 if style == 'club' else .06)
    for s in (-1, 1):
        o = [(s * (cx + R_ * math.cos(a)), cy + R_ * math.sin(a), front + (.012 if style == 'club' else -.002)) for a in np.linspace(-.6, PI + .9, 16)]
        o += [(s * (x - arm + .025), cy - .15, front + .001), (s * (x - arm + .025), y0 + .03, front + .001)]
        m.tube(curve(o, 24), .0045, 5)
        if style == 'club': studs(m, (s * (x - .07), y0 + .05, front), (s * (x - .07), ah - .18, front), 12, .005)
    if style == 'club': studs(m, (-x + .2, y0 + .04, z - .04), (x - .2, y0 + .04, z - .04), int(w / .03), .005)
    else: m.tube([(-x + arm, y0 + .03, z - .04), (x - arm, y0 + .03, z - .04)], .0045, 5)
    iw = (w - 2 * arm - .01) / n
    m(seatf); kind = 'leather' if seatf.get('kind') in ('leather', 'hide', 'suede') else 'cotton'
    for i in range(n):
        a = -x + arm + .005 + i * iw
        pad(m, a + .003, .31, -z + .2, a + iw - .003, .465, z + .005, 1100 if n == 1 else 700, sag=.02, seed=i, fabric=kind)
        if style == 'club' or n > 1:
            with m.at(a + iw / 2, (.45 + h) / 2 - .03, -z + .235, rx=H - .2):
                pad(m, -iw / 2 + .005, -.08, -(h - .47) / 2, iw / 2 - .005, .08, (h - .47) / 2, 800 if n == 1 else 500, sag=.01, seed=i + 3, fabric=kind)
        m.seat(a + iw / 2, .45, .08)


LEA = mat('*leather#5e2c20', bevel=0, wk=1., con=.8, bump=.8)
MOQ = mat('*moquette#5a6068', bevel=0, con=.7, size=.3, wk=.6)


@model(v=['plain', 'poor', 'wing'], res=1024, tris=7000, midn=4200)
def armchair(m):
    if m.v == 'wing': m.o['res'] = 512
    if m.v == 'plain':
        club(m, .85, .85, .93, 1, LEA, LEA)
        for s in (-1, 1): m.rub(s * .34, .62, .25, .15, .8)
    elif m.v == 'poor':
        club(m, .85, .85, .93, 1, MOQ, MOQ, arm=.13, y0=.14, ah=.6, style='square')
        m('tweed#6e5a48'); soft(m, .04, .6, -.12, .38, .13, .36, rx=1.15, ry=-.3, rz=.15, dent=.2)
        for s in (-1, 1): m.rub(s * .36, .6, .25, .15, 1.)
    else:
        m('polish#4a2416')
        for sx in (-1, 1):
            for sz in (-1, 1):
                o = lambda a, t: (sx * (.34 + a * .03), .17 * t, sz * (.32 + a * .03))
                member(m, [o(.5, 0), o(.6, .1), o(0, .35), o(.6, .7), o(.8, .9), o(.3, 1.05)], .05, .05, [.6, .8, .6, 1., 1.3, 1.1], e=3)
        fab = mat('*velvet#2e4a3a', bevel=0)
        base = sd.span((-.4, .16, -.4), (.4, .34, .4), .03)
        back = sd.span((-.36, .3, -.4), (.36, .98, -.25), .06).add(sd.ell((0, .9, -.32), (.3, .12, .08)), .05).move(0, -.3, .32).rot(rx=-.14).move(0, .3, -.3)
        side = sd.span((.26, .16, -.36), (.39, .58, .38), .03).add(sd.rod((.335, .6, -.2), (.335, .6, .38), .075, .03), .04)
        wing = sd.extx(spline([(-.4, .5), (-.05, .58), (-.02, .75), (-.12, .92), (-.3, .98), (-.42, .9)], 4, True)[:-1], .08, .035).move(.34, 0, 0).rot(ry=.12)
        m.sculpt(base.add(back, .04).add(side.add(wing, .04).mirror('x'), .03), .008, 4500, [fab], warp_=slouch(.005, 5, 4, .003))
        m('*velvet#2e4a3a'); pad(m, -.255, .32, -.2, .255, .48, .42, 1200, sag=.015)
        m.seat(0, .45, .1)


@model(v=['plain', 'poor'], res=1024, tris=10000, midn=6000)
def sofa(m):
    if m.v == 'plain':
        club(m, 1.9, .85, .84, 3, LEA, LEA)
        m('damask#8a7040'); soft(m, -.55, .6, -.05, .4, .14, .4, rx=1.1, ry=.4)
    else:
        club(m, 1.9, .85, .84, 3, MOQ, MOQ, arm=.13, y0=.14, ah=.6, style='square')
        m('tweed#6e5a48'); soft(m, .58, .6, -.1, .38, .13, .36, rx=1.15, ry=-.3, rz=.2, dent=.2)


# ------------------------------------------------------------------ chairs
def bentwood(m, wood='*beech#3a2418'):
    """A café chair of steam-bent beech."""
    m(wood)
    # seat ring and dished seat
    turn(m, [(.17, .415), (.2, .412), (.212, .425), (.212, .44), (.2, .452), (.17, .452), (.17, .415)], 40, sharp=.3)
    with m.use(mat('beech#4a3020', rough=.35)): turn(m, [(0, .432), (.175, .432), (.175, .446), (.12, .443), (0, .44)], 40)
    m.fx('bands', ring=[0, .44, 0], ax=[0, 1, 0], pitch=.04, duty=.08, bump=.5, mul=.7, box=[-.16, .43, -.16, .16, .45, .16])
    m.ring(0, .24, 0, .185, .011, 36, 8)
    for a in (.75, PI - .75):
        c, s = math.cos(a), math.sin(a)
        m.tube(curve([(c * .245, 0, s * .245), (c * .215, .15, s * .215), (c * .195, .3, s * .195), (c * .185, .42, s * .185)], 12), [.013, .015, .017], 10)
    back = [(-.21, 0, -.25), (-.185, .2, -.2), (-.165, .43, -.15), (-.17, .62, -.19), (-.15, .78, -.225), (-.08, .875, -.24), (0, .895, -.245)]
    back = back + [(-a, b, c) for a, b, c in back[-2::-1]]
    m.tube(curve(back, 60), [.013, .017, .016, .014, .016, .017, .013], 10)
    inner = [(-.1, .44, -.175), (-.115, .58, -.2), (-.09, .7, -.222), (0, .755, -.23)]
    m.tube(curve(inner + [(-a, b, c) for a, b, c in inner[-2::-1]], 30), .0105, 8)
    for s in (-1, 1):  # braces
        m.tube(curve([(s * .2, .44, -.06), (s * .2, .5, -.13), (s * .17, .56, -.18)], 10), .009, 6)
        m.fx('dots', at=[(s * .165, .432, -.168), (s * .1, .44, -.19)], r=.006, c='#6a6458', m=1.)
    m.rub(0, .89, -.24, .12, .8)


def sidechair(m, wood, seat):
    """A joiner's side chair with a shaped splat."""
    m(wood); x, z, y = .19, .2, .45
    for sx in (-1, 1):
        leg(m, sx * x, z, y - .03, .021, 'taper', block=.2)
        member(m, [(sx * x, 0, -z - .04), (sx * x, .2, -z - .015), (sx * x, y, -z), (sx * x, .7, -z - .02), (sx * x, .9, -z - .05)], .036, .04, [.75, .9, 1.1, 1., .85], e=6, n=16)
        with m.along((0, 0, 1), sx * x, .17, -z - .02): turn(m, turned(.012, .4, 'spindle'), 10, smooth=2)
    with m.along((1, 0, 0), -x, .17, 0): turn(m, turned(.012, 2 * x, 'spindle'), 10, smooth=2)
    m.box(-x, y - .1, z - .011, x, y - .03, z + .011, b=.002); m.box(-x, y - .1, -z - .011, x, y - .03, -z + .011, b=.002)
    for sx in (-1, 1): m.box(sx * x - .011, y - .1, -z, sx * x + .011, y - .03, z, b=.002)
    slab(m, .44, .45, y - .025, .022, z=.01)
    with m.at(0, y, -z, rx=-.1), m.grab() as L:
        crest = mirror([(0, .37), (.2, .365)] + [tuple(p) for p in spline([(.2, .42), (.12, .432), (.05, .445), (0, .45)], 4)])
        m.ext(crest, -.014, .014, b=.004)
        m.box(-x, .08, -.011, x, .115, .011, b=.003)
        sp = mirror([(0, .11)] + [tuple(p) for p in spline([(.03, .11), (.035, .16), (.055, .22), (.03, .29), (.035, .33), (.06, .375)], 4)] + [(0, .375)])
        m.ext(sp, -.008, .008, b=.003)
        for s in (-1, 1): turn(m, turned(.011, .26, 'spindle'), 10, s * .115, .11, 0, smooth=2)
    warp(L, lambda P: P + np.c_[P[:, 0] * 0, P[:, 0] * 0, .6 * P[:, 0] ** 2])
    m.rub(0, .87, -.25, .15, .8)
    m(seat); cushion(m, -.215, y - .03, -.2, .215, y + .02, .23, .02, .012, sag=.008, tris=900, piping=1)


@model(v=['plain', 'bentwood', 'metal'], res=512, tris=4500, midn=2000)
def chair(m):
    m.seat(0, .45, .02)
    if m.v == 'bentwood': return bentwood(m)
    if m.v == 'metal':
        m('*chrome#b8bcc0')
        for s in (-1, 1):
            m.tube(bend([(s * .19, .013, -.22), (s * .19, .013, .22), (s * .19, .4, .2), (s * .19, .4, -.2), (s * .19, .85, -.24)], .08, 8), .0125, 12)
        m.rod((-.19, .4, .12), (.19, .4, .12), .011, 10); m.rod((-.19, .4, -.12), (.19, .4, -.12), .011, 10)
        m('rubber')
        for s in (-1, 1):
            for zz in (-.18, .12): m.rod((s * .19, .014, zz - .02), (s * .19, .014, zz + .02), .014, 10)
        m(mat('*patent#7a2a24', rough=.38, con=1.2)); cushion(m, -.22, .405, -.2, .22, .465, .23, .025, .012, sag=.01, tris=900, piping=1)
        with m.at(0, .72, -.225, rx=-.1):
            cushion(m, -.21, -.14, -.03, .21, .16, .03, .025, .012, tris=800, piping=1, shape=lambda P: P + np.c_[P[:, 0] * 0, P[:, 0] * 0, .5 * P[:, 0] ** 2])
        return
    sidechair(m, '*wood#6a4428', '*leather#5a2a20')


@model(v=['plain', 'poor'], res=512, tris=5000, midn=2200)
def deskChair(m):
    """A banker's swivel chair."""
    m.seat(0, .46, .02)
    wd = '*worn#6e5440' if m.poor else '*oak#6e4c30'
    m('iron#3a3a38' if m.poor else 'oak#6e4c30')
    for i in range(4):
        with m.at(ry=i * H + PI / 4):
            member(m, [(0, .22, 0), (0, .2, .12), (0, .12, .26), (0, .09, .34)], .045, .06, [1.1, 1, .8, .7], e=5, n=10)
            with m.use('iron#2e2e2c'):
                m.cyl(0, .05, .34, .012, .03, 8); m.rod((-.012, .028, .35), (.012, .028, .35), .028, 12)
    turn(m, [(0, .15), (.05, .15), (.06, .2), (.055, .26), (.03, .28)], 16)
    m('iron#3a3a38'); m.cyl(0, .27, 0, .018, .1, 10)
    m.fx('bands', ax=[0, 1, 0], pitch=.008, bump=.8, box=[-.03, .28, -.03, .03, .36, .03])
    with m.part('swivel', (0, .38, 0), rot=(0, 1.2, 0)):
        m('iron#3a3a38'); m.cb(0, .35, 0, .16, .04, .16, b=.005); m.rod((0, .36, .05), (0, .33, .16), .008, 6); m.ball(0, .33, .17, .02, 8)
        m(wd); slab(m, .5, .48, .42, .035, outline=rrect(.5, .48, .08, 4))
        with m.use('tweed#5a5040' if m.poor else '*leather#2e4a34'): cushion(m, -.23, .415, -.21, .23, .47, .23, .025, .012, sag=.012, tris=800, piping=1)
        hgt = lambda a: .66 + .26 * float(sstep(1.6, .7, abs(a)))
        rail = [(math.sin(a) * .275, hgt(a), -math.cos(a) * .265) for a in np.linspace(-2.05, 2.05, 40)]
        sweep(m, rail, sup(.065, .036, 3, 12), [.8, 1, 1, 1, .8], up=(0, 1, 0))
        for a in np.linspace(-1.95, 1.95, 13):
            p, q = V(math.sin(a) * .225, .41, -math.cos(a) * .215), V(math.sin(a) * .275, hgt(a), -math.cos(a) * .265)
            with m.along(q - p, *p): turn(m, turned(.016, np.linalg.norm(q - p), 'spindle'), 8)
        for s in (-1, 1): m.rub(s * .27, .66, .1, .1, 1.)


# ------------------------------------------------------------------ casework
BR = 'brass#a88848'
def face_frame(m, x0, y0, x1, y1, z, w=.03, rails=(), stiles=()):
    """The frame that drawers and doors sit in."""
    m.box(x0, y0, z - .02, x0 + w, y1, z, b=.0015); m.box(x1 - w, y0, z - .02, x1, y1, z, b=.0015)
    m.box(x0 + w, y0, z - .02, x1 - w, y0 + w, z, b=.0015, skip='lr'); m.box(x0 + w, y1 - w, z - .02, x1 - w, y1, z, b=.0015, skip='lr')
    for y in rails: m.box(x0 + w, y - .01, z - .02, x1 - w, y + .01, z, b=.0015, skip='lr')
    for x, a, b in stiles: m.box(x - .01, a, z - .02, x + .01, b, z, b=.0015, skip='td')


def backing(m, x0, y0, x1, y1, z):
    with m.use('matte#120e0a'): m.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), sub=0)


@model(v=['plain', 'poor'], res=1024, tris=8000, back=1., midn=3000)
def desk(m):
    """Drawers face +Z; the kneehole runs through."""
    m.anchor('top', (0, .76, 0)); m.anchor('user', (0, 0, .75))
    if m.poor:
        m('*worn#6e5440'); slab(m, 1.5, .8, .76, .035)
        for sx in (-1, 1):
            for sz in (-1, 1): post(m, sx * .67, sz * .32, .73, .045, .065)
            m.box(sx * .67 - .012, .6, -.32, sx * .67 + .012, .73, .32, b=.002); m.box(-.67, .6, sx * .32 - .012, .67, .73, sx * .32 + .012, b=.002)
        drawer(m, -.4, .61, .4, .72, .345, hw='iron#3a3836', style='knob', name='drawer', depth=.4, lip=False)
        m.o['res'] = 512; return
    m('*oak#6e4c30'); slab(m, 1.5, .8, .76, .035, prof='thumb')
    moulding(m, rect(1.44, .74), 'cove', .015, .015, .71, cap=False)
    for s in (-1, 1):
        with m.at(s * .52):
            plinth(m, .4, .72, .08)
            carcass(m, .4, .08, .725, .7)
            face_frame(m, -.2, .08, .2, .725, .37, .025, rails=(.295, .505))
            backing(m, -.18, .1, .18, .5, .34)
            for i in range(3): drawer(m, -.175, .105 + i * .2, .175, .285 + i * .2 + (.015 if i == 2 else 0), .372, name='drawer' if s > 0 and i == 2 else None, depth=.5, style='cup')
            for f in ('r', 'l'):
                with m.face(f, .2 if f == 'r' else -.2, 0, 0): panelled(m, -.33, .12, .33, .69, .012, .06, .012)
            with m.face('b', 0, 0, -.35): panelled(m, -.2, .1, .2, .71, .015, .06, .015, rows=2)
    m.box(-.32, .615, -.35, .32, .63, .35, b=.002)
    drawer(m, -.315, .63, .315, .72, .372, name='drawer2', depth=.4, n=1, style='cup')
    with m.face('b'): drawer(m, -.315, .63, .315, .72, .372, n=1, style='cup')
    m.rub(0, .76, .36, .4, .8); m.rub(0, .76, -.36, .4, .5)
    m.fx('blob', at=[.3, .76, .1], rad=[.04, .01, .04], ring=.9, mul=.6, k=.8, rough_=.1)


@model(v=['plain', 'poor'], res=512, tris=5000, front=1.5)
def nightstand(m):
    if m.poor:
        m('*worn#6e5440'); legs4(m, .42, .32, .62, .022, 'taper', block=.25); slab(m, .5, .4, .65, .03)
        m.box(-.21, .5, -.16, .21, .62, .16, b=.002); m.box(-.22, .15, -.17, .22, .17, .17, b=.003)
        drawer(m, -.18, .51, .18, .61, .175, hw='iron#3a3836', style='knob', name='drawer', depth=.25, lip=False)
        book(m, 0, .17, 0, .16, .04, .22, ry=.3); return
    m('*wood#6a4428'); legs4(m, .4, .3, .12, .024, 'taper', z=-.01)
    carcass(m, .46, .12, .62, .36, shelves=(.48,), z=-.01)
    slab(m, .5, .4, .65, .03, prof='thumb')
    face_frame(m, -.23, .12, .23, .62, .18, .025, rails=(.47,))
    drawer(m, -.205, .48, .205, .595, .182, name='drawer', depth=.25)
    door(m, -.205, .145, .205, .46, .182, name='door')


@model(v=['plain', 'poor'], res=512, tris=6000, midn=2800, front=1.5)
def dresser(m):
    m('*paintwood#8a9488' if m.poor else '*wood#6a4428'); w, d, h = 1.06, .46, .9
    plinth(m, w, d, .1); carcass(m, w, .1, h - .03, d)
    slab(m, 1.1, .5, h, .035, prof='edge' if m.poor else 'thumb')
    z = d / 2 + .012; rows = [.125, .36, .56, .715, h - .055]
    face_frame(m, -w / 2, .1, w / 2, h - .03, z, .025, rails=rows[1:4], stiles=[(0, rows[3], rows[4])])
    backing(m, -w / 2 + .02, .12, w / 2 - .02, .56, z - .03)
    st = 'knob' if m.poor else 'bail'
    for i in range(3): drawer(m, -w / 2 + .025, rows[i] + (.01 if i else 0), w / 2 - .025, rows[i + 1] - .01, z + .002, name='drawer' if i == 2 else None, style=st, key=not m.poor, lip=not m.poor)
    for s in (-1, 1): drawer(m, min(s * .01, s * (w / 2 - .025)), rows[3] + .01, max(s * .01, s * (w / 2 - .025)), rows[4], z + .002, name='drawer2' if s > 0 else None, style=st, lip=not m.poor)
    if not m.poor:
        for f, sx in (('r', 1), ('l', -1)):
            with m.face(f, sx * w / 2, 0, 0): panelled(m, -.2, .16, .2, .82, .01, .06, .01)


@model(v=['plain'], res=512, tris=8000, midn=2600, front=1.5, q=6)
def sideboard(m):
    m('*wood#6a4428'); w, d = 1.54, .46; y0 = .16
    legs4(m, w - .1, d - .1, y0, .03, 'taper')
    carcass(m, w, y0, .91, d, shelves=(.45,)); slab(m, 1.6, .5, .95, .04, prof='thumb')
    m.box(-w / 2 + .02, .74, -d / 2, w / 2 - .02, .76, d / 2, b=0)
    z = d / 2 + .012; cw = (w - .05) / 4
    face_frame(m, -w / 2, y0, w / 2, .91, z, .025, rails=(.75,))
    backing(m, -w / 2 + .02, y0 + .02, 0, .74, z - .03); backing(m, cw, y0 + .02, w / 2 - .02, .74, z - .03)
    for i in range(4):
        x0 = -w / 2 + .025 + i * cw
        drawer(m, x0, .76, x0 + cw, .885, z + .002, name='drawer' if i == 1 else None)
        door(m, x0, y0 + .025, x0 + cw, .74, z + .002, 'l' if i % 2 == 0 else 'r', 'door' if i == 2 else None)
    for f, sx in (('r', 1), ('l', -1)):
        with m.face(f, sx * w / 2, 0, 0): panelled(m, -.2, .22, .2, .86, .01, .06, .01)


@model(v=['plain', 'poor'], res=512, tris=5000, midn=2600, front=1.5)
def wardrobe(m):
    m('*peel#7a8478' if m.poor else '*wood#6a4428'); w, d = 1.12, .54
    plinth(m, w, d, .1); carcass(m, w, .1, 1.9, d, .025, shelves=(1.62,))
    crown(m, w, d, 1.9, .08, .04, prof='step' if m.poor else 'ogee')
    z = d / 2 + .025
    for s, hg in ((-1, 'L'), (1, 'R')):
        x0, x1 = (-w / 2, 0) if s < 0 else (0, w / 2)
        with m.part('door' + hg, (s * w / 2, .1, z), rot=(0, s * 1.8, 0)):
            panelled(m, x0 + .003, .11, x1 - .003, 1.895, z, .09, .025, rows=2, raised=not m.poor)
            with m.use(BR if not m.poor else 'iron#3a3836'):
                knob(m, s * .045, 1.05, z, .016); escutcheon(m, s * .045, .98, z)
                for yy in (.3, 1.7): hinge(m, s * w / 2, yy, z - .005)
    m(BR); m.rod((-w / 2 + .03, 1.56, 0), (w / 2 - .03, 1.56, 0), .01)
    for i, c in enumerate(('#3a3a40', '#5a4a3a', '#6a2a2a', '#2a3040')):
        m(mat('wool' + c, dens=.5)); cushion(m, -.42 + i * .22, .7, -.2, -.32 + i * .22, 1.5, .2, .04, .01, crease=.01, tris=200)


@model(v=['plain'], res=512, tris=8000, midn=3200, front=1.5, q=6)
def cabinet(m):
    m('*wood#6a4428'); w, d = 1.14, .42
    plinth(m, w, d, .1); carcass(m, w, .1, .85, d, shelves=(.45,)); slab(m, 1.18, .45, .88, .03, prof='thumb')
    z = d / 2 + .02
    door(m, -w / 2 + .01, .11, 0, .845, z, 'l', 'doorL'); door(m, 0, .11, w / 2 - .01, .845, z, 'r', 'doorR')
    ud = .32; uz = -d / 2 + ud / 2
    carcass(m, w - .04, .88, 1.72, ud, shelves=(1.16, 1.44), z=uz); crown(m, w - .04, ud, 1.72, .08, .03, uz)
    for s, hg in ((-1, 'l'), (1, 'r')):
        door(m, min(0, s * (w / 2 - .02)), .885, max(0, s * (w / 2 - .02)), 1.715, uz + ud / 2 + .02, hg, 'glass' + hg.upper(), glass=True, bars=(2, 3), w=.05)
    for j, y in enumerate((.9, 1.16, 1.44)):
        for i in range(4):
            x = -.39 + i * .26
            with m.at(x, y + .115, uz - .08, rx=1.35):
                m('porcelain#d8d2c4'); turn(m, [(0, 0), (.07, 0), (.11, .02), (.108, .024), (.07, .006), (0, .006)], 24)
                m.round('china' if j % 2 else 'china2', 0, .007, 0, .07, 't', 'glaze', seg=20)
            if (i + j) % 2 == 0:
                m('porcelain#c8c0b0'); turn(m, [(0, 0), (.025, 0), (.04, .05), (.037, .05), (.022, .006), (0, .006)], 14, x + .1, y, uz + .05)


def shelfbooks(m, x0, x1, y, z, h=.26, d=.18, fill=.95):
    """A run of real books, each with its own height, lean and binding."""
    R = m.rng; x = x0
    while x < x1 - .02:
        if R.random() > fill: x += R.uniform(.05, .15); continue
        if R.random() < .12 and x < x1 - .3:  # a few lying flat
            yy = y
            for _ in range(R.randint(2, 4)):
                t = R.uniform(.025, .045); book(m, x + .12, yy, z - .1, .17, t, .23, ry=H + R.uniform(-.08, .08), gilt=False); yy += t
            x += .25; continue
        run = R.randint(3, 9); hh = h * R.uniform(.75, 1); c0 = R.choice(BOOKC); same = R.random() < .4
        for _ in range(run):
            t = R.uniform(.022, .05)
            if x + t > x1: break
            bh = hh * (1 if same else R.uniform(.88, 1.05)); c = c0 if same else R.choice(BOOKC); zz = z - R.uniform(0, .02); bd = d * R.uniform(.8, 1)
            kind = 'calf' if R.random() < .5 else 'bookcloth'
            with m.use(mat(kind, c=c, tag='bk', dens=1.5)):
                o = [(x + t * (1 - math.cos(a)) / 2, zz + t * .25 * math.sin(a)) for a in np.linspace(0, PI, 5)]
                m.exty(o + [(x + t, zz - bd), (x, zz - bd)], y, y + bh, b=0, caps='f')
            with m.use(mat('pages#a89c80', dens=.5)): m.quad((x + .003, y + bh + .0005, zz - .004), (x + t - .003, y + bh + .0005, zz - .004), (x + t - .003, y + bh + .0005, zz - bd + .004), (x + .003, y + bh + .0005, zz - bd + .004), sub=0)
            x += t + .0008
        if R.random() < .3 and x < x1 - .15:
            t = .035; bh = h * .85
            with m.at(x + .07, y, z - .01, rz=.3), m.use(mat('calf', c=R.choice(BOOKC), tag='bk')): m.box(-t, 0, -d * .9, 0, bh, 0, b=.003)
            x += .09
    m.fx('spines', y=y, h=h, on='bk', box=[x0 - .01, y - .001, z - .3, x1 + .01, y + h + .02, z + .03], seed=R.randrange(999))


@model(v=['plain'], res=1024, tris=12000, midn=3000, lown=1200)
def bookshelf(m):
    m('*oak#6e4c30'); w, d = .94, .32
    plinth(m, w, d, .1); sh = [.46, .82, 1.18, 1.54]
    carcass(m, w, .1, 1.92, d, .025, shelves=sh); crown(m, w, d, 1.92, .08, .03)
    for s in (-1, 1): m.box(s * (w / 2 - .015) - .02, .1, d / 2, s * (w / 2 - .015) + .02, 1.92, d / 2 + .012, b=.004)
    for y in [.125] + sh: shelfbooks(m, -w / 2 + .03, w / 2 - .03, y, .12, .28, .2)


@model(v=['plain', 'poor'], res=512, tris=4000, midn=1300, front=1.5)
def filing(m):
    body = mat('*oldpaint#5a5e58' if m.poor else '*paint#4e5a4a', wk=1.2 if m.poor else .9, tag='body'); hd = 'nickel#b0b0a8'
    w, d, h = .45, .62, 1.35; z = d / 2 - .015
    m(body)
    m.box(-w / 2, .05, -d / 2 - .015, w / 2, h, z - .02, b=.008, seg=2, skip='f')
    m.frame(-w / 2, .05, w / 2, h, z - .02, z, .018, b=.003)
    with m.tone(.6): m.box(-w / 2 + .015, 0, -d / 2, w / 2 - .015, .05, z - .03, b=.003)
    backing(m, -w / 2 + .015, .06, w / 2 - .015, h - .01, z - .025)
    for f, sx in (('r', 1), ('l', -1)):
        with m.face(f, sx * w / 2, 0, -.015):
            o = [(-.26, .12, 0), (.26, .12, 0), (.26, 1.28, 0), (-.26, 1.28, 0), (-.26, .12, 0)]; m.fx('groove', pts=o, w=.004, dark=.3)
    for i in range(4):
        y0 = .07 + i * .315; y1 = y0 + .305
        with moving(m, i == 2, 'drawer', (0, y0, z), move=(0, 0, .42)):
            m(body); m.box(-w / 2 + .02, y0, z - .02, w / 2 - .02, y1, z + .004, b=.004)
            m.box(-w / 2 + .04, y0 + .02, z + .004, w / 2 - .04, y1 - .02, z + .008, b=.004)
            m(hd); pull(m, 0, y0 + .12, z + .008, 'bar', .12)
            m.frame(-.055, y0 + .18, .055, y0 + .24, z + .008, z + .012, .007, b=.001)
            m.image('tag%d' % i, 0, y0 + .21, z + .008, .1, .05, 'f', 'paper', dens=2.)
            if i == 3:
                with m.at(.15, y1 - .04, z + .008, rx=H): turn(m, [(.012, 0), (.012, .006), (.008, .008), (0, .008)], 12)
            if i == 2:
                m(body); m.box(-.19, y0 + .02, z - .55, .19, y0 + .03, z - .02, b=0)
                for s in (-1, 1): m.box(s * .19 - .005, y0 + .02, z - .55, s * .19 + .005, y0 + .2, z - .02, b=0)
                m(mat('card#b89a64', dens=.5))
                with m.opts(jit=.1):
                    for j in range(12): zz = z - .06 - j * .04; m.box(-.17, y0 + .03, zz, .17, y0 + .26 + (j % 3) * .008, zz + .02, b=0)


@model(v=['plain'], res=512, tris=5000)
def coffeeTable(m):
    m('*wood#6a4428'); m.anchor('top', (0, .45, 0))
    slab(m, 1.0, .55, .45, .03, prof='thumb'); legs4(m, .86, .42, .42, .026, 'baluster')
    for s in (-1, 1):
        m.box(-.43, .35, s * .21 - .01, .43, .42, s * .21 + .01, b=.002); m.box(s * .43 - .01, .35, -.21, s * .43 + .01, .42, .21, b=.002)
    m.box(-.44, .12, -.22, .44, .14, .22, b=.004)
    book(m, -.2, .14, 0, .2, .03, .26, ry=.2); book(m, -.19, .17, 0, .17, .03, .23, ry=.5)


@model(v=['plain'], res=512, tris=6000)
def tableRound(m):
    """A pedestal table on three swept feet."""
    m.anchor('top', (0, .76, 0)); m('*mahogany#5a2a18')
    turn(m, [(0, .725), (.38, .725), (.395, .73), (.4, .742), (.398, .752), (.39, .76), (0, .76)], 56, sharp=.5)
    turn(m, [(0, .65), (.3, .65), (.31, .66), (.31, .725)], 40)
    turn(m, [(.05, .1), (.07, .12), (.075, .2), (.06, .23), (.08, .25), (.06, .27), (.085, .34), (.09, .4), (.06, .5), (.035, .56), (.05, .58), (.035, .6), (.04, .62), (.08, .65)], 24, sharp=.4)
    for i in range(3):
        with m.at(ry=i * TAU / 3 + .4):
            member(m, [(0, .19, .04), (0, .17, .14), (0, .08, .24), (0, .04, .31), (0, .02, .34)], .045, .06, [1.2, 1.1, .8, .8, .7], e=5, n=14)
            with m.use(BR): m.cyl(0, 0, .335, .02, .02, 10)
