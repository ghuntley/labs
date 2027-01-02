"""The cars seen close to. Each builder returns (body, wheel positions) and keeps the size and stance of the car it stands in for."""
import math
import numpy as np
from coachwork import *

BOX = [(0, .06), (.05, .03), (.15, .012), (.35, .002), (.55, 0), (.62, 0), (.645, .01), (.8, .018), (.93, .03), (.98, .045), (1, .075)]
SOFT = [(0, .09), (.06, .05), (.18, .022), (.35, .006), (.52, 0), (.62, .003), (.66, .01), (.8, .025), (.9, .045), (.96, .07), (1, .12)]


def weather(m, k=.3, seed=0):
    grime(m, k * .6, .6, (.7, .66, .6), mats=('carpaint',), seed=seed)
    return m


def family(L=4.0, W=1.66, H=1.38, belt=.9, hood=1.05, boot=.3, rake=.62, rear=.5, paint='#a01c18', wr=.29, doors=4, drop=.14, soft_=.3, lean=.17,
           bump=BLACK, cpil=.1, spoiler=False, rails=False, fog=False, cloth='#4a4642', trim=None, style='hatch', seed=0, bars=4, bright=False):
    m = Mesh(); P = ('carpaint', paint); hl = L / 2; wb = L * .62; zf, zr = wb / 2 + .04, -wb / 2 + .04
    cf, cr = hl - hood, -hl + boot
    sec = [tuple(lerp(np.array(a), np.array(b), soft_)) for a, b in zip(BOX, SOFT)]
    def bulge(x, z):  # a raised centre to the bonnet
        if z < cf: return 0.
        return .012 * float(sstep(.5, .38, abs(x))) * float(sstep(cf, cf + .3, z)) * (1 - float(sstep(hl - .3, hl - .1, z)))
    B = Hull(L, W, [(-hl, belt - .04), (cr, belt + .015), (cf, belt - .03), (hl, belt - drop)], .19, wr, zf, zr, cf=lerp(.14, .3, soft_), cr=lerp(.12, .24, soft_),
             taper=(lerp(.06, .1, soft_), .06), bow=(lerp(.04, .09, soft_), .04), sec=sec, arch=.035, crown=lerp(.025, .045, soft_), bulge=bulge, square=lerp(.6, 0, soft_),
             fsec=[(0, .1), (.1, .05), (.3, .02), (.6, .015), (.85, .02 + .03 * soft_), (.95, .035 + .04 * soft_), (1, .07 + .05 * soft_)],
             rsec=[(0, .08), (.1, .04), (.3, .015), (.6, .01), (.85, .015 + .02 * soft_), (.95, .03 + .03 * soft_), (1, .06 + .04 * soft_)])
    tf, tr = cf - rake, cr + rear
    C = Cabin(B, cf, cr, tf, tr, H - .045, lean=lean, bow=lerp(.08, .13, soft_), crown=lerp(.035, .05, soft_))
    B.build(m, P, (cr + .12, cf - .1, C.w - .06))
    zm = (tf + tr) / 2 + (.12 if doors == 4 else -.12)
    if style == 'estate': wins = [(cr + .14, zr + .3, .12, 0), (zr + .4, zm - .05), (zm + .05, None)]
    elif doors == 4: wins = [(max(cr + .12, tr - .02) + cpil * .3, zm - .05, .12), (zm + .05, None)]
    else: wins = [(tr + .05 + cpil, zm - .05, .15), (zm + .05, None)]
    C.build(m, P, wins, trim=trim, bpil=BLACK, rail=lerp(.025, .04, soft_), back=(.1, .93, .9) if style != 'saloon' else (.06, .94, .92))
    interior(m, B, C, cloth, gap=min(.85, (cf - cr) - 1.25))
    wipers(m, C); door_mirror(m, C, P if soft_ > .5 else BLACK)
    u0, v0, u1, v1 = CAR.rect('disc')  # tax disc
    with m.use('l_car', .5): m.add([C.screen(a, b) + [0, -.004, -.006] for a, b in ((.76, .1), (.85, .1), (.85, .2), (.76, .2))], [[0, 1, 2], [0, 2, 3]], None, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    # scuttle
    m.m(*BLACK); B.deckline(m, [(-C.w + .05, cf + .1), (0, cf + .16), (C.w - .05, cf + .1)], .07, BLACK, .004)
    # doors and lids
    lo, hi = B.clear + .08, belt - .05; R = wr + B.arch
    B.line(m, [(cf - .05, hi), (cf - .03, lo), (zm, lo), (zm, hi)]); handle(m, B, zm + .16, belt - .14, CHROME if bright else BLACK)
    if doors == 4:
        zd = max(zr + R + .06, cr + .15); B.line(m, [(zm, lo), (zd, lo), (zd - .04, .6), (zd - .16, hi)]); handle(m, B, zd + .04, belt - .14, CHROME if bright else BLACK)
    lx = B.hw - .2
    B.deckline(m, [(lx, cf + .14), (lx - .03, hl - .2), (-lx + .03, hl - .2), (-lx, cf + .14)])
    if boot > .6: B.deckline(m, [(lx, cr - .1), (lx - .02, -hl + .18), (-lx + .02, -hl + .18), (-lx, cr - .1)])
    B.line(m, [(zr - .12, belt - .2), (zr + .06, belt - .2), (zr + .06, belt - .08), (zr - .12, belt - .08), (zr - .12, belt - .2)], .004, sides=(-1,))
    B.strip(m, zr + R + .06, zf - R - .06, .5, .55, BLACK, .012)
    if bright: B.strip(m, zr + R + .06, zf - R - .06, .52, .53, CHROME, .016)
    for sg in (1, -1):  # repeater
        m.m('lens', '#d87a10'); x = B.x(zf - R - .1, .7); rc(m, sg * x, .69, zf - R - .1, .016, .035, .07, .006)
    # bumpers
    yb = .4
    prof = [(0, -.03), (.06, .8), (.15, 1), (.5, 1), (.56, .85), (.64, .85), (.7, 1), (.92, .9), (1, -.03)]
    for sg in (1, -1): B.wraparound(m, sg, yb - .075, yb + .075, bump, .045, .4, prof)
    plate(m, seed, 0, yb, B.zend(0, yb) + .065)
    # nose
    yt = B.top(hl - .05); we = B.halfw(B.z1) - .05; ly1 = yt - .035 - .02 * soft_; ly0 = max(yb + .1, ly1 - .15)
    lw = .36 if L > 4 else .32
    for sx in (1, -1):
        a, b = sorted((sx * (we - lw), sx * (we - .075))); lamp(m, B, 1, a, b, ly0, ly1)
        a, b = sorted((sx * (we - .065), sx * we)); B.patch(m, 1, a, b, ly0, ly1, TEX, .01, 4, 2, uv=CAR.rect('amber'))
        if fog: round_lamp(m, sx * .5, yb - .14, B.zend(.5, yb - .14) + .01, .045, BLACK, None, .04)
    gx = we - lw - .03
    grille(m, B, gx, ly0 + .01, ly1 - .01, bars, CHROME if bright else BLACK, CHROME if bright else BLACK)
    badge(m, 0, (ly0 + ly1) / 2, B.zend(0, (ly0 + ly1) / 2) + .02)
    B.patch(m, 1, -.45, .45, B.sill(hl) + .02, yb - .1, DARK, .006, 6, 1)
    # tail
    yr = B.top(-hl + .05); wr_ = B.halfw(B.z0) - .04
    if style == 'estate':
        for sx in (1, -1): a, b = sorted((sx * (wr_ - .16), sx * wr_)); lamp(m, B, -1, a, b, yb + .14, yr - .06, 'tail', flip=sx < 0)
        plate(m, seed, 0, .66, B.zend(0, .66, -1) - .02, -1)
    else:
        ty1 = yr - .06; ty0 = max(yb + .13, ty1 - .17); tw = .4 if L > 4 else .34
        for sx in (1, -1): a, b = sorted((sx * (wr_ - tw), sx * wr_)); lamp(m, B, -1, a, b, ty0, ty1, 'tail', flip=sx < 0)
        B.patch(m, -1, -wr_ + tw + .02, wr_ - tw - .02, ty0, ty1, BLACK, .005, 8, 2)
        plate(m, seed, 0, (ty0 + ty1) / 2, B.zend(0, (ty0 + ty1) / 2, -1) - .025, -1)
    exhaust(m, B)
    if style != 'saloon':
        m.m(*BLACK); m.tube([C.screen(0, .12, False) + [0, .01, -.015], C.screen(.55, .3, False) + [0, .01, -.015]], .008, 4)
    if spoiler:
        y = C.roofy(0, .05); w = C.w - lean
        with m.at(0, y - .01, tr - .04, rx=-.1): m.m(*P); slabx(m, roundpoly([(.1, -.02), (-.16, -.01), (-.17, .015), (.1, .03)], .01, 2), -w, w, .01)
    if rails:
        m.m(*BLACK)
        for sx in (1, -1):
            x = sx * (C.w - lean - .1); y = C.roofy(x)
            pipe(m, [(x, y - .02, tr + .1), (x, y + .06, tr + .22), (x, y + .06, tf - .25), (x, y - .02, tf - .12)], .016, 6)
    m.m(*BLACK); y = C.roofy(.2, .85); m.rod((.2, y - .01, tf - .3), (.2, y + .3, tf - .55), .005, 4, .002, caps=False)
    return weather(m, .3, seed), B.wheels(.1)


def cab(L=4.58, W=1.74, wr=.33, paint='#0e0f12', open_=False):
    """The black cab: tall rounded cabin, a narrow bonnet between swelling wings, chrome all round."""
    m = Mesh(); P = ('carpaint', paint); hl = L / 2; zf, zr = 1.45, -1.36
    def bulge(x, z):
        if z < .9: return 0.
        t = min(1, (z - .9) / (hl - .9)); w = lerp(.56, .36, t)
        return (.03 + .1 * t) * float(sstep(w + .08, w - .1, abs(x))) * float(sstep(.9, 1.2, z)) - .05 * t * float(sstep(w, w + .15, abs(x)))
    sec = [(0, .08), (.08, .035), (.25, .01), (.5, -.012), (.56, -.012), (.6, 0), (.8, .025), (.92, .055), (.97, .085), (1, .13)]
    B = Hull(L, W, [(-hl, .9), (-1.9, 1.02), (-1.2, 1.04), (.9, 1.03), (1.7, .96), (hl, .84)], .2, wr, zf, zr, cf=.4, cr=.32, taper=(.16, .12), bow=(.1, .08),
             sec=sec, crown=.06, lift=(.16, .16), flare=.03, bulge=bulge,
             cuts=(-1.0, -.15), fsec=[(0, .12), (.1, .06), (.3, .03), (.6, .02), (.8, .05), (.92, .1), (1, .18)], rsec=[(0, .1), (.1, .05), (.3, .02), (.6, .02), (.8, .05), (.92, .1), (1, .18)])
    C = Cabin(B, 1.0, -1.9, .72, -1.45, 1.70, inset_=.03, lean=.14, bow=.09, crown=.09, rbow=.08, belly=.025, arch=.025)
    door = (-1.0, -.15)
    B.build(m, P, (-1.75, .9, C.w - .06), cut=(lambda c: (c[..., 0] < -.5) & (c[..., 2] > door[0]) & (c[..., 2] < door[1]) & (c[..., 1] > .3)) if open_ else None)
    wins = [(-1.66, -1.2, .14, 0), (-1.1, -.2, .04, 0), (-.1, None)]
    C.build(m, P, wins, trim=CHROME, back=(.28, .88, .82), rail=.05, lining=('matte', '#4a4640'), skip=(-1, 1) if open_ else None)
    interior(m, B, C, '#2a2826', '#1a1a1a', floor=.34, gap=1.25, front=.85, open_=door if open_ else None)
    # the partition and the jump seats
    m.m(*BLACK); bx(m, 0, .34, -.12, C.w * 2 - .1, .7, .04)
    for x in (-.4, .4): cushion(m, x, .75, -.2, .4, .4, .08, ('matte', '#2a2826'))
    m.m('carglass'); Q(m, -C.w + .1, 1.04, C.w - .1, 1.6, -.12)
    wipers(m, C); door_mirror(m, C, CHROME, .85, .85)
    with m.at(0, 1.45, -.115, ry=PI), m.use(*TEX): m.card(.3, 0, 0, .16, .08, CAR.rect('sticker'))
    lo = B.clear + .09
    B.line(m, [(.95, .99), (.93, lo), (-.15, lo), (-.15, .99)], mat=('matte', '#000000'))
    B.line(m, [(-.15, lo), (-.95, lo), (-.98, .7), (-1.16, .99)], mat=('matte', '#000000'), sides=(1,) if open_ else (1, -1))
    handle(m, B, .02, .9, CHROME)
    if not open_: handle(m, B, -.9, .9, CHROME)
    B.strip(m, -hl + .45, hl - .5, .8, .815, CHROME, .008, sides=(1,) if open_ else (1, -1))
    if open_:
        B.strip(m, -.15, hl - .5, .8, .815, CHROME, .008, sides=(-1,))
        # shut faces round the opening
        m.m(*P)
        for z, sg in ((door[1], -1), (door[0], 1)):
            G = np.array([[(-B.x(z, y), y, z), (-(C.w - .04), y, z)] for y in np.linspace(.32, 1.03, 8)]); emit(m, G, (0, 0, sg), P)
        emit(m, np.array([[(-B.x(z, .32), .32, z), (-(C.w - .04), .34, z)] for z in np.linspace(*door, 5)]), (0, 1, 0), P)
        m.m('glow', (.5, .32, .14)); bx(m, 0, C.H - .02, -.8, .2, .02, .08)
        # the door itself, swung out on its front hinge
        with m.at(-B.x(-.15, .6), 0, -.15, ry=1.4):
            ox = B.x(-.15, .6)
            ys = np.linspace(.3, 1.03, 10); G = []
            for y in ys:
                zb = -.95 if y < .7 else -.95 - (y - .7) * .65
                G.append([(-(B.x(z, y) - ox), y, z + .15) for z in np.linspace(-.15, zb, 7)])
            G = np.array(G); emit(m, G, (-1, 0, 0), P)
            I = G.copy(); I[..., 0] = .08; emit(m, I, (1, 0, 0), ('matte', '#2a2826'))
            for a, b in ((G[:, 0], I[:, 0]), (G[:, -1], I[:, -1]), (G[0], I[0]), (G[-1], I[-1])): emit(m, np.array([a, b]), np.array([a, b]) - G.mean((0, 1)) - [.04, 0, 0], P)
            m.m(*CHROME); m.tube([G[6, i] + [-.008, 0, 0] for i in range(7)], .008, 4); rc(m, G[7, 5][0] - .015, .89, -.72, .02, .022, .14, .006)
            fr = [G[-1, 0] + [.06, 0, -.02], V(.2, 1.62, -.05), V(.2, 1.62, -.9), G[-1, -1] + [.06, 0, .02]]
            m.m(*P); m.tube(fr, .022, 6)
            m.m('carglass'); m.face(fr, (-1, 0, 0))
    for sg in (1, -1):
        B.wraparound(m, sg, .36, .49, CHROME, .07, .5, [(0, -.03), (.1, .6), (.3, 1), (.5, 1.05), (.7, 1), (.9, .6), (1, -.03)])
        m.m(*CHROME)
        for sx in (-.4, .4): cushion(m, sx, .45, B.zend(sx, .42, sg) + sg * .1, .07, .22, .08, CHROME, .5, (8, 6))
    plate(m, 0, 0, .42, B.zend(0, .42) + .12)
    plate(m, 0, 0, .66, B.zend(0, .66, -1) - .03, -1, -.1)
    # radiator
    zg = B.zend(0, .7) + .01
    with m.at(0, 0, zg):
        g = roundpoly([(-.28, .52), (.28, .52), (.26, .86), (0, .95), (-.26, .86)], [.04, .04, .1, .2, .1], 4)
        m.m(*CHROME); slabz(m, g, -.16, .03, .02, 2)
        gi = inset(g, .035); m.m(*DARK); m.face([(x, y, .032) for x, y in gi], (0, 0, 1))
        m.m(*CHROME)
        for i in range(-7, 8):
            x = i * .031; top = .9 - abs(x) * .3; bx(m, x, .56, .036, .01, top - .56, .012)
        bx(m, 0, .72, .04, .46, .014, .012)
        m.ball(0, .955, -.03, .025, 10, sz=1.6)
    for sx in (1, -1):
        x = sx * .54; z = B.zend(x, .72)
        with m.at(x, .72, z - .02, rx=H90): m.m(*P); m.lathe([(.15, -.2), (.14, -.05), (.12, .02), (.1, .03)], 20)
        round_lamp(m, x, .72, z + .01, .1)
        cushion(m, sx * .58, .57, B.zend(.58, .57) + .01, .1, .05, .05, ('lens', '#e07a10'), .6, (8, 6))
        # tail lamps
        z = B.zend(.6, .7, -1)
        with m.at(sx * .6, 0, z + .02, ry=PI):
            m.m(*CHROME); rc(m, 0, .58, 0, .13, .3, .1, .03, 2)
            m.m('lens', '#a00c08'); rc(m, 0, .6, .045, .1, .17, .03, .012); m.m('headlamp', '#c01008'); Q(m, -.035, .63, .035, .74, .062)
            m.m('lens', '#e07a10'); rc(m, 0, .78, .045, .1, .08, .03, .012)
    m.m(*CHROME); rc(m, 0, .77, B.zend(0, .78, -1) - .01, .3, .025, .03, .01)
    exhaust(m, B)
    # roof sign
    y = C.roofy(0, .9) - .02; z = .5
    m.m('lens', '#e8a010'); slabz(m, roundpoly([(-.2, y), (.2, y), (.17, y + .15), (-.17, y + .15)], .03), z - .06, z + .06, .015)
    for sg in (1, -1):
        with m.at(0, y + .08, z + sg * .063, ry=0 if sg > 0 else PI): label(m, 'taxi', 0, 0, 0, .3, .1, lit=True)
    return weather(m, .2), B.wheels(.12)


def van(L=4.9, W=1.96, wr=.33, paint='#e2e2dc', sign=True):
    """A panel van."""
    m = Mesh(); P = ('carpaint', paint); hl = L / 2; zf, zr = 1.6, -1.4
    sec = [(0, .05), (.06, .02), (.2, .005), (.5, 0), (.7, 0), (.72, .008), (.9, .012), (.97, .02), (1, .05)]
    B = Hull(L, W, [(-hl, 1.15), (1.5, 1.15), (hl, .98)], .3, wr, zf, zr, cf=.25, cr=.1, taper=(.08, .01), bow=(.06, .01), sec=sec, crown=.03, lift=(.1, .06), square=.5,
             fsec=[(0, .08), (.1, .04), (.3, .02), (.7, .02), (.92, .05), (1, .1)], rsec=[(0, .03), (.1, .01), (.5, 0), (.95, .005), (1, .03)])
    C = Cabin(B, 1.62, -hl + .03, 1.0, -hl + .1, 2.02, inset_=.0, lean=.1, bow=.1, crown=.06, rbow=.01, belly=.01, arch=.0, w=B.hw - .035)
    B.build(m, P, (.1, 1.5, C.w - .08))
    C.build(m, P, [(.3, None)], rear=False, rail=.05, v0=.06, v1=.86)
    class Short: pass
    K = Short(); K.__dict__.update(C.__dict__); K.zr = .1; K.tr = .1; K.y0 = C.y0
    interior(m, B, K, '#3a3c40', seats=1, floor=.55, front=1.0)
    wipers(m, C); door_mirror(m, C, BLACK, 1.4, 1.5)
    B.line(m, [(1.5, 1.12), (1.2, .8), (1.18, .4), (.2, .4), (.2, 1.14)]); B.line(m, [(-1.0, .4), (-1.0, 1.14)])
    handle(m, B, .36, 1.02); handle(m, B, .02, 1.02)
    for sg in (1, -1):
        m.m(*DARK)
        for z in (.2, -1.0): m.tube([C.side(C.u_at(z, v), v, sg) + [sg * .003, 0, 0] for v in (0, .5, .95)], .005, 3)
        m.tube([C.side(C.u_at(z, .2), .2, sg) + [sg * .004, 0, 0] for z in np.linspace(-hl + .2, -1.0, 5)], .014, 4)
        if sign:
            zz = np.linspace(-.3, -2.1, 7) if sg > 0 else np.linspace(-2.1, -.3, 7)
            G = np.array([[C.side(C.u_at(z, v), v, sg) + [sg * .006, 0, 0] for z in zz] for v in (.3, .6, .92)])
            U, V_ = np.meshgrid(np.linspace(0, 1, 7), [0, .48, 1])
            with m.use('labels'): m.sheet(G, (sg, 0, 0), luv('vansign', U, V_))
        p = C.screen(.5 * sg, .55, False)
        with m.at(p[0], p[1], p[2] - .006, ry=PI):
            with m.at(rx=-.07):
                m.m(*RUBBER); m.face([(a, b, 0) for a, b in rrect(.66, .46, .07, 3)], (0, 0, 1))
                m.m('window', '#1a2026'); m.face([(a, b, .004) for a, b in rrect(.6, .4, .05, 3)], (0, 0, 1))
    m.m(*DARK); m.tube([C.screen(0, v, False) + [0, 0, -.006] for v in (0, .5, 1)], .007, 4); bx(m, 0, .58, -hl - .004, .012, .57, .01)
    for sg in (1, -1): B.wraparound(m, sg, .36, .55, BLACK, .07, .35)
    B.strip(m, zr + .45, zf - .45, .6, .68, BLACK, .014)
    for sx in (1, -1):
        a, b = sorted((sx * .46, sx * .84)); lamp(m, B, 1, a, b, .68, .86)
        a, b = sorted((sx * .78, sx * .92)); lamp(m, B, -1, a, b, .62, 1.05, 'tail', flip=sx < 0)
    grille(m, B, .43, .69, .85, 5); badge(m, 0, .77, B.zend(0, .77) + .02, r=.045)
    plate(m, 5, 0, .455, B.zend(0, .455) + .095); plate(m, 5, -.4, .72, -hl - .02, -1)
    return weather(m, .5), B.wheels(.13)
