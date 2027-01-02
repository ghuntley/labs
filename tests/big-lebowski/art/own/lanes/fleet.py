"""The shared vehicles. Each builder returns a coach.Car."""
import math
import numpy as np
from coach import *
import blend as B

CHROME = ('chrome', '#c8c8c8')
BLACK = ('rubber', '#1a1a1a')
TRIM = ('carpaint', '#161616')
RED, AMBER, WHITE = '#c01008', '#e07a10', '#fff2d8'


def torino(state=''):
    wreck, burnt = state == 'wreck', state == 'burnt'
    paint = ('look_burnt',) if burnt else ('look_torinow',) if wreck else ('look_torino',)
    c = Car(5.2, 2.0, 1.4, .34, 1.62, -1.38,
            top=[(-2.6, .86), (-2.3, .9), (-1.5, .935), (-.6, .905), (.6, .91), (1.6, .915), (2.6, .86)],
            wid=[(-2.6, .9), (-2.2, .96), (-1.4, 1.0), (-.3, .965), (.8, .975), (1.6, .995), (2.3, .97), (2.6, .93)],
            sill=[(-2.6, .36), (-2.0, .24), (0, .22), (2.0, .23), (2.6, .3)],
            prof=[(0, .09), (.1, .05), (.35, .022), (.62, .012), (.66, 0), (.72, .006), (.9, .03), (.97, .06), (1, .1)],
            crown=.035, paint=paint, crease=4, nose=(.05, 0), tail=(.04, 0), trim=('chrome', '#a8a8a0') if not burnt else ('rust', '#3a3028'),
            n=36 if wreck else None, lean=(.08, -.06), deck=lambda z, x, u: .02 * sm(.5, .4, abs(x)) * sm(1.0, 1.3, z))
    c.inner = ('vinyl', '#7a6a50') if not burnt else ('matte', '#151210')
    cuts = [c.tub(-1.45, .78, .82, .2), (B.cube(-.86, .56, 2.5, .86, .8, 3), 'recess'), (B.cube(-.84, .6, -3, .84, .78, -2.52), 'recess')]
    c.hull(cuts)
    glass = 'none' if burnt else None
    cols = [(-1.18, -1.0, 'o' if wreck else 'g'), (-.52, -.54, 'p'), (-.45, -.47, 'o' if wreck else 'g'), (.72, .12, 'p')]
    if wreck: cols[2] = (-.45, -.47, ('o', 'g'))
    c.cabin(.8, .16, -1.12, -1.72, .83, .66, cols, bow=.1, rbow=.08, crown=.05, gw_r=.85, tw_r=.69, zbs=-1.66, glass=glass, droop=.045,
            frame=('chrome', '#a0a098') if not burnt else ('rust', '#3a3028'), lining=('cloth', '#a89878') if not burnt else ('matte', '#151210'))
    c.interior(.42, -.12, -.28, -1.12, seat=('vinyl', '#b09a70'), dash=('vinyl', '#6a5a40'), bench=True, pleat='#d8c8a0', burnt=burnt, floor=.2)
    m = c.m
    # nose: egg-crate grille between single round lamps
    if not burnt:
        c.grille('egg', 0, .68, 1.0, .22, z=2.53, bezel=c.trim, tint=(.8, .8, .75))
        c.grille('bars', 0, .69, .56, .15, -1, z=-2.54, tint=(.6, .6, .6))
        with m.use(*c.trim): m.box(-.012, .57, 2.53, .012, .79, 2.56)
        for sx in (1, -1):
            c.round_lamp(sx * .68, .68, .095, z=2.54, bezel=c.trim, c=WHITE if not (wreck and sx < 0) else '#504c44')
            c.lamp(sx * .57, .69, .48, .13, -1, RED, z=-2.55, bezel=c.trim, lens=4)
            c.lamp(sx * .42, .69, .1, .08, -1, '#d8d8d0', z=-2.565, mat='carpaint')
    else:
        with m.use('rust', '#2a2420'):
            m.box(-.5, .57, 2.5, .5, .79, 2.53)
            for sx in (1, -1): c.round_lamp(sx * .68, .68, .095, z=2.54, bezel=c.trim, mat='matte', c='#0a0a0a')
    k = mark(m)
    zf = c.bumper(1, .46, .17, .12, .45, out=.1, strip=BLACK if not burnt else None, guards=.42 if not burnt else 0)
    if not burnt:
        c.plate('plate1', .46, zf + .02)
        for sx in (1, -1): c.lamp(sx * .68, .46, .16, .06, 1, AMBER, z=zf - .03, d=.03)
    if wreck: c.damage([((-.7, .46, 2.7), .5, (0, -.07, -.1))], since=k)
    zr = c.bumper(-1, .5, .16, .1, .4, out=.06, strip=BLACK if not burnt else None)
    if not burnt: c.plate('plate1', .5, zr - .02, -1)
    c.doors([.74, -.47, -1.2])
    c.lid(.92, 2.5, .74, .7); c.lid(-1.84, -2.52, .72, .68)
    c.lips(c.trim, .012)
    c.strip(-2.5, 2.5, .3, .03, .01, c.trim)
    if not burnt:
        c.marker(2.3, .62); c.marker(-2.35, .66, RED)
        c.mirrors(.55, c.trim, stalk=True, sides=(1,)); c.wipers(); c.aerial(-.86, 1.0)
    c.exhaust(.5); c.under()
    if wreck:
        # crumpled nose and a buckled bonnet
        def crush(p):
            k = np.clip((p[:, 2] - 1.7) / 1.0, 0, 1)[:, None] * np.clip(1.2 - p[:, 0] * .8, .4, 1.6)[:, None]
            q = p + k * np.array([.05, -.05, -.28])
            b = np.exp(-((p[:, 2] - 1.75) / .22) ** 2) * np.clip((p[:, 1] - .8) * 10, 0, 1) * np.clip(1 - np.abs(p[:, 0]) / .8, 0, 1)
            q[:, 1] += b * .16; return q
        c.damage([((1.0, .6, .2), .35, (-.1, 0, 0)), ((1.0, .75, -2.0), .35, (-.1, -.03, 0)), ((-1.0, .6, -.8), .4, (.1, 0, 0)), ((.3, .92, -2.1), .35, (0, -.1, 0)), ((-.2, 1.4, -.5), .4, (0, -.08, 0)), ((-1.0, .7, 1.9), .4, (.12, -.04, 0)), ((.4, .93, 1.3), .3, (0, -.08, 0))], crush)
        c.cracks(lambda u, v: c.screen(u * 1.8 - .9, .05 + v * .87), (.3, .45))
    if burnt:
        c.damage([((0, 1.4, -.5), .5, (0, -.06, 0)), ((0, .92, 1.7), .5, (0, .05, 0)), ((1, .6, 0), .4, (-.05, 0, 0))])
        with m.use('matte', '#1a1816'):  # ash on the floor and engine bay
            m.box(-.8, .2, -1.4, .8, .3, .7)
    c.wstyle, c.wname = 'steel', 'look_w_burnt' if burnt else 'look_w_steel'
    if burnt: c.wheels = [(x, .25, z) for x, y, z in c.wheels]; warp(m, lambda p: p - [0, .09, 0]); c.seats = [[x, round(y - .09, 3), z] for x, y, z in c.seats]; c.dash[1] = round(c.dash[1] - .09, 3)
    return c


def fender(c, wz, x0, x1, r, front=.5, back=.5, lift=.0, y0=.3, n=12, spec=None):
    """A separate bulbous wing over a wheel, as on a Beetle."""
    rows = []
    for i in range(n + 1):
        t = i / n; a = mix(-.25, math.pi + .25, t)
        ext = front if a < math.pi / 2 else back
        z = wz + math.cos(a) * ext; y = max(y0, c.wr + lift + math.sin(a) * r) if 0 <= a <= math.pi else y0
        k = math.sin(math.pi * t) ** .5
        w = mix(x0 + .05, x1, .35 + .65 * k)
        yi = max(y0 - .02, c.wr + math.sin(a) * (c.wr + .06)) if 0 < a < math.pi else y0 - .02
        zi = wz + math.cos(a) * (c.wr + .07) if 0 < a < math.pi else wz + math.cos(a) * (c.wr + .07)
        rows.append([(x0 - .05, y - .12 * k, z), (x0 + .03, y - .01, z), (mix(x0, w, .55), y + .02 * k, z + math.cos(a) * .02), (w, mix(y, yi, .45), mix(z, zi, .5)), (w - .01, yi, zi), (w - .05, yi - .01, zi)])
    G = np.array(rows)
    for sx in (1, -1):
        Q = G * [sx, 1, 1]
        cg = B.Cage(); cg.grid(Q, 'b')
        P = B.parts(cg.build(1, recalc=False))
        v, nn, t = P['b']
        out = (v[t].mean(1) - [sx * x0, c.wr, wz])
        f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        if (f * out).sum() < 0: t = t[:, ::-1]; nn = -nn
        c.skin(v, nn, t, spec)
        with c.m.use('matte', '#101010'): c.m.add(v - nn * .01, t[:, ::-1], -nn)


def beetle():
    blue = '#28488f'
    c = Car(4.0, 1.56, 1.52, .32, 1.2, -1.2, top=1.0, wid=.66, sill=.26, paint=blue, track=.65)
    c.inner = ('vinyl', '#2a2a2c')

    def st(z, w, b, h, rw, dz=0, y0=.26):
        """w half width, b belt height, h roof height, rw roof half width."""
        g = h - b
        return (z, [(0, y0), (w - .06, y0), (w - .01, y0 + .1), (w, mix(y0, b, .6)), (w - .02, b), (w - .04, b + g * .1, dz * .1),
                    (mix(w, rw, .85), b + g * .82, dz * .82), (rw, b + g * .93, dz * .93), (rw * .6, h - g * .01, dz), (0, h, dz)])
    S = [st(-1.98, .2, .46, .52, .12, y0=.34),
         st(-1.9, .36, .52, .62, .22, y0=.3),
         st(-1.7, .5, .66, .84, .32),
         st(-1.42, .58, .84, 1.1, .4),      # 3 rear glass bottom
         st(-1.36, .59, .87, 1.15, .41),
         st(-1.08, .63, .96, 1.34, .46),    # 5 rear glass top
         st(-1.0, .64, .97, 1.38, .47),
         st(-.86, .65, .98, 1.43, .49),     # 7 quarter window
         st(-.62, .66, .99, 1.49, .51),
         st(-.42, .66, 1.0, 1.52, .52),     # 9 B pillar
         st(-.33, .66, 1.0, 1.53, .52),
         st(.05, .66, 1.0, 1.53, .52),
         st(.5, .65, 1.0, 1.49, .51, -.2),  # 12 door front
         st(.6, .64, 1.0, 1.47, .5, -.24),  # 13 screen top
         st(.66, .63, 1.0, 1.42, .5, -.22),
         st(.88, .6, .99, 1.08, .48, -.02),  # 15 screen bottom
         st(.94, .59, .98, 1.05, .46),
         st(1.3, .52, .9, 1.0, .38),
         st(1.65, .43, .76, .86, .3),
         st(1.88, .32, .6, .68, .22, y0=.3),
         st(1.97, .18, .5, .55, .1, y0=.36)]

    def cl(i, j):
        if j == 0: return 'under'
        if j == 5 and i in (7, 8, 10, 11): return 'glass'
        if j in (7, 8) and i in (4, 14): return 'glass'
        return 'body'
    P = shell(c, S, cl, 2, keep=.55)
    v, n, t = P['body']; fc = v[t].mean(1); t = t[(fc[:, 2] > -1.5) & (fc[:, 2] < 1.0)]
    with c.m.use('cloth', '#8a8478'): c.m.add(v - n * .02, t[:, ::-1], -n)
    c.zc, c.zb, c.gw = .9, -1.4, .6
    c.belt = lambda z: 1.0; c.gbot = lambda z: np.array([.62, 1.0, z])
    fender(c, 1.2, .44, .8, .47, .66, .66, y0=.28)
    fender(c, -1.2, .5, .8, .48, .62, .7, y0=.28)
    m = c.m
    for sx in (1, -1):
        with m.use('rubber', '#1a1a1a'): m.rbox(min(sx * .6, sx * .79), .26, -.62, max(sx * .6, sx * .79), .3, .62, .015)
        with m.use(*CHROME): m.box(sx * .785, .275, -.6, sx * .795, .29, .6, bev=-1)
        with m.use(*CHROME): m.tube([(sx * (c.sx(z, 1.02, sx) + .005), 1.02, z) for z in np.linspace(-.85, .55, 8)], .008, 4)
    c.interior(.3, -.01, -.1, -.8, seat=('vinyl', '#3a3634'), dash=('carpaint', blue), w=.58, floor=.3, head=False, front=.85, back=-1.3)
    with m.use('matte', '#1a1a1a'): m.box(-.6, .28, -1.3, .6, .3, .9)
    for sx in (1, -1):
        c.round_lamp(sx * .64, .64, .095, z=1.7, rx=-.2, d=.16)
        c.painted(lambda t: t.ball(sx * .64, .63, 1.55, .118, 12, sz=1.5))
        c.lamp(sx * .63, .775, .06, .035, 1, AMBER, z=1.4, d=.12)
        c.round_lamp(sx * .66, .6, .065, -1, RED, z=-1.78, rx=-.45, d=.14)
    zf = c.bumper(1, .38, .1, .05, .45, out=.08, w=.74, zf=1.95, sweepb=.16)
    zr = c.bumper(-1, .38, .1, .05, .45, out=.08, w=.74, zf=1.95, sweepb=.16)
    with m.use(*CHROME):
        for sx in (1, -1):
            for z, sg in ((zf, 1), (zr, -1)):
                zz = z - sg * .05; m.rbox(sx * .36 - .03, .29, zz - .04, sx * .36 + .03, .52, zz + .04, .02)
                m.box(sx * .36 - .02, .36, min(zz, sg * 1.7), sx * .36 + .02, .4, max(zz, sg * 1.7))
    with m.at(0, .66, -1.86, ry=math.pi, rx=-.6):
        m.m('matte', '#151515'); m.box(-.165, -.09, -.06, .165, .09, 0, bev=-1); pic(m, 'atlas', 'plate3', 0, 0, .004, .31, .155, 'look')
    c.plate('plate3', .38, zf + .01)
    c.doors([.62, -.38], .36, .98)
    c.dseam([(-.44, .98), (-.36, 1.5), (-.2, 1.88), (0, 1.93), (.2, 1.88), (.36, 1.5), (.44, .98), (-.44, .98)])
    c.dseam([(-.4, -1.5), (-.3, -1.8), (.3, -1.8), (.4, -1.5), (-.4, -1.5)])
    for i in range(5):
        z = -1.56 - i * .035
        for sx in (1, -1): c.dseam([(sx * .1, z), (sx * .28, z)], .008)
    with m.use(*CHROME):
        y = c.dy(0, 1.84); m.rbox(-.07, y - .01, 1.82, .07, y + .025, 1.86, .01)
        m.tube([(0, c.dy(0, z) + .005, z) for z in np.linspace(1.0, 1.8, 8)], .007, 4)
    c.mirrors(.55, CHROME, .8, (1,), True)
    with m.use(*BLACK):
        for x in (-.4, .05): m.beam((x, 1.1, .83), (x + .35, 1.16, .78), .015, .015)
    c.exhaust(.28, .24); c.exhaust(-.28, .24); c.under()
    c.wname = 'look_w_dog'; c.wstyle = 'dog'; c.wopt = dict(cap='#8a8a90', w=.5)
    return c


def vette(state=''):
    wreck = state == 'wreck'
    c = Car(4.5, 1.8, 1.22, .32, 1.3, -1.15,
            top=[(-2.25, .8), (-2.1, .86), (-1.2, .88), (-.3, .82), (.5, .82), (1.3, .8), (1.9, .66), (2.25, .52)],
            wid=[(-2.25, .78), (-1.9, .87), (-1.15, .91), (-.2, .86), (1.3, .9), (1.9, .85), (2.25, .74)],
            sill=[(-2.25, .36), (-1.8, .2), (0, .17), (1.8, .17), (2.25, .24)],
            prof=[(0, .1), (.12, .05), (.26, .03), (.4, .015), (.5, .005), (.6, 0), (.7, .008), (.8, .02), (.87, .037), (.93, .06), (.97, .09), (1, .13)], crown=.03, paint='#b01214', crease=5,
            nose=(.06, 0), tail=(.05, 0), trim=BLACK, arch=.035, n=34, deck=lambda z, x, u: -.04 * sm(.62, .4, abs(x)) * sm(.6, 1.0, z) * sm(2.2, 1.8, z))
    c.inner = ('leather', '#8a1a18')
    c.hull([c.tub(-1.0, .55, .72, .2)])
    g = 'o' if wreck else 'g'
    c.cabin(.62, -.12, -.62, -1.8, .74, .58, [(-.95, -.56, g), (.54, -.15, 'b')], bow=.16, rbow=.06, crown=.04, gw_r=.72, tw_r=.57, zcs=.6,
            frame=BLACK, pillar='body', roof=TRIM, rglass='none' if wreck else ('window', '#101418'), lining=('cloth', '#2a2424'),
            rail=curve([(-.62, 1.15), (-.35, 1.18), (-.12, 1.16)]), redge=.14, rv=(.12, .95))
    m = c.m
    c.interior(.37, -.3, -.38, False, seat=('leather', '#a02820'), dash=('vinyl', '#2a1a1a'), w=.7, floor=.2, front=.55, back=-1.0, rear=False, console=True)
    # pop-up lamps
    for sx in (1, -1):
        y = c.dy(sx * .52, 1.9); y2 = c.dy(sx * .52, 1.62)
        c.painted(lambda t: slabside(t, [(1.9, y - .06), (1.9, y + .12), (1.62, y2 + .01), (1.62, y2 - .06)], sx * .52 - .13, sx * .52 + .13, .015, 1))
        c.lamp(sx * .52, y + .055, .2, .1, 1, WHITE, z=1.9, d=.03, bezel=BLACK)
        c.fascia(1, min(sx * .3, sx * .64), max(sx * .3, sx * .64), .36, .43, ('headlamp', AMBER), .008, n=5, k=1)
        for dx in (.4, .6): c.round_lamp(sx * dx, .67, .08, -1, RED, z=c.fz(sx * dx, .67, -1) - .005, bezel=BLACK, ry=.12)
        c.exhaust(sx * .45, .3); c.exhaust(sx * .53, .3)
        for i in range(3): c.seam([(.72 + i * .07, .5), (.78 + i * .07, .68)], sx, .018)
    c.fascia(1, -.26, .26, .28, .36, ('look_atlas', None), .008, R('g_mesh'), 6, 1)
    c.fascia(-1, -.72, .72, .58, .76, ('carpaint', '#121212'))
    c.plate('plate2', .48, c.fz(0, .48, -1) - .02, -1)
    c.strip(-2.05, 2.0, .48, .03, .01, BLACK)
    c.doors([.55, -.72], handles=False)
    c.lid(.72, 2.1, .7, .6)
    c.mirrors(.42); c.wipers(); c.under()
    c.fascia(1, -.7, .7, .22, .27, BLACK, .01)
    if wreck:
        c.damage([((.2, .8, 1.3), .4, (0, -.2, 0)), ((-.35, .8, .95), .3, (0, -.14, 0)), ((.9, .65, 0), .4, (-.18, -.04, 0)), ((.9, .75, -1.6), .35, (-.15, -.06, 0)),
                  ((-.9, .65, .3), .35, (.15, -.04, 0)), ((0, 1.2, -.4), .4, (0, -.16, 0)), ((.3, .88, -1.95), .4, (0, -.16, 0)), ((-.6, .55, 2.2), .4, (.05, -.05, -.25)), ((.85, .75, 1.3), .3, (-.1, -.1, 0))])
        c.cracks(lambda u, v: c.screen(u * 1.8 - .9, .05 + v * .87), (.6, .5), n=12)
        c.cracks(lambda u, v: c.screen(u * 1.8 - .9, .05 + v * .87), (.25, .6), seed=5)
        c.shards(lambda u, v: c.screen(u * 1.8 - .9, .05 + v * .87, False))
    c.wname = 'look_w_turbine'; c.wstyle = 'turbine'; c.wopt = dict(w=.8, rim=.64)
    return c


BOXY = [(0, .06), (.08, .025), (.3, .008), (.62, 0), (.66, -.004), (.9, .012), (.97, .03), (1, .06)]


def stretch():
    """An eighties Lincoln-style stretch limousine in gunmetal grey."""
    c = Car(7.6, 1.96, 1.46, .34, 2.85, -2.55, top=[(-3.8, .93), (-3.5, .96), (0, .95), (2.5, .95), (3.8, .92)],
            wid=[(-3.8, .92), (-3.5, .97), (0, .98), (3.4, .97), (3.8, .93)], sill=[(-3.8, .34), (-3.2, .24), (3.3, .24), (3.8, .32)],
            prof=BOXY, crown=.025, paint='#5c6066', crease=4, nose=(.03, 0), tail=(.03, 0), n=30)
    c.inner = ('leather', '#4a4a50')
    c.hull([c.tub(-2.3, 2.05, .84, .24), (B.cube(-.88, .62, 3.74, .88, .88, 4.2), 'recess')])
    vinyl = ('vinyl', '#3a3c40')
    cols = [(-2.25, -2.2, 'd'), (-1.45, -1.45, 'r'), (-1.2, -1.2, 'd'), (.6, .6, 'r'), (.85, .85, 'g'), (2.0, 1.46, 'p')]
    c.cabin(2.08, 1.5, -2.45, -2.75, .86, .72, cols, bow=.08, rbow=.05, crown=.035, droop=.01, roof=vinyl, rglass=('window', '#101418'), redge=.15, rv=(.1, .9),
            lining=('cloth', '#6a6a70'), bulge=.01)
    c.interior(.42, -.06, 1.15, -1.95, seat=('leather', '#6a6c74'), dash=('vinyl', '#2a2a2e'), bench=True, pleat='#8a8c94', floor=.24)
    m = c.m
    with m.use('leather', '#6a6c74'):
        m.rbox(-.82, .3, -1.5, -.4, .42, .6, .05); m.rbox(-.84, .4, -1.5, -.7, .9, .6, .05)
        m.rbox(-.8, .3, .75, .8, 1.0, .85, .03)
    c.grille('vert', 0, .76, .62, .28, z=3.8, bezel=CHROME, r=.03)
    with m.use(*CHROME): m.rod((0, .95, 3.7), (0, 1.03, 3.7), .01, 4); m.box(-.004, .99, 3.67, .004, 1.04, 3.73)
    for sx in (1, -1):
        for dx in (.46, .7): c.lamp(sx * dx, .77, .21, .13, 1, WHITE, z=3.77, bezel=CHROME, r=.01)
        c.lamp(sx * .58, .66, .44, .05, 1, AMBER, z=3.77)
        c.lamp(sx * .84, .76, .1, .26, -1, RED, z=c.fz(sx * .84, .76, -1) + .01, bezel=CHROME)
        c.fascia(-1, min(sx * .25, sx * .78), max(sx * .25, sx * .78), .7, .78, ('headlamp', RED), .01, n=4, k=1)
        c.marker(3.5, .7); c.marker(-3.5, .7, RED)
        with m.use(*CHROME):  # coach lamps
            p = c.side(-2.45, -2.33, .5) * [sx, 1, 1]; m.rbox(p[0] - .03, p[1] - .08, p[2] - .03, p[0] + .03, p[1] + .08, p[2] + .03, .01)
    zf = c.bumper(1, .5, .18, .1, .5, out=.08, strip=BLACK, guards=.4); c.plate('plate5', .5, zf + .02)
    zr = c.bumper(-1, .52, .18, .1, .5, out=.06, strip=BLACK); c.plate('plate5', .74, c.fz(0, .74, -1) - .02, -1)
    c.doors([2.05, .85]); c.doors([-1.2, -2.1])
    c.strip(-3.7, 3.7, .62, .03, .012, CHROME); c.strip(-3.7, 3.7, .32, .05, .01, CHROME)
    c.lid(2.2, 3.72, .8, .78); c.lid(-2.85, -3.72, .78, .76)
    c.lips(CHROME, .012); c.mirrors(1.85, CHROME); c.wipers(); c.exhaust(.55); c.exhaust(-.55); c.under()
    c.wname = 'look_w_wire'; c.wstyle = 'wire'
    return c


def wvan():
    """Walter's off-white full-size van."""
    col_ = '#cfc8b4'
    c = Car(5.0, 2.02, 2.05, .36, 1.75, -1.4, top=[(-2.5, 1.12), (1.9, 1.12), (2.2, 1.08), (2.5, 1.02)],
            wid=[(-2.5, .97), (-2.3, 1.01), (2.1, 1.01), (2.5, .95)], sill=[(-2.5, .4), (-2.1, .32), (2.2, .32), (2.5, .38)],
            prof=[(0, .06), (.08, .025), (.3, .005), (.55, 0), (.58, -.006), (.9, .01), (.97, .025), (1, .05)], crown=.03, paint=col_, crease=4,
            nose=(.04, 0), tail=(.02, 0), lean=(-.06, 0), arch=.06)
    c.inner = ('vinyl', '#5a5048')
    c.hull([c.tub(-2.35, 2.0, .9, .45), (B.cube(-.9, .7, 2.44, .9, .96, 3), 'recess')])
    cols = [(-2.4, -2.38, ('p', 'p')), (.95, .95, 'p'), (1.05, 1.05, 'g'), (1.98, 1.5, 'p')]
    c.cabin(2.08, 1.56, -2.44, -2.48, .95, .84, cols, bow=.08, rbow=.0, crown=.05, droop=0, frame=BLACK, redge=.12, rv=(.25, .85),
            lining=('matte', '#6a645a'), bulge=.01, zcs=2.06)
    c.interior(.5, .42, 1.35, False, seat=('vinyl', '#6a5a48'), dash=('vinyl', '#4a4038'), w=.88, floor=.45, front=2.0, back=-2.3, rear=False, head=False)
    m = c.m
    with m.use('vinyl', '#4a4038'): m.rbox(-.22, .45, 1.2, .22, .95, 2.0, .08)  # engine cover
    with m.use('matte', '#3a3a3a'): m.box(-.01, 1.3, -2.5, .01, 1.9, -2.46)
    c.grille('egg', 0, .83, .9, .24, z=2.47, bezel=CHROME)
    for sx in (1, -1):
        c.lamp(sx * .68, .86, .3, .15, 1, WHITE, z=2.47, bezel=CHROME, r=.01)
        c.lamp(sx * .68, .745, .3, .05, 1, AMBER, z=2.47)
        c.lamp(sx * .9, .95, .1, .3, -1, RED, z=c.fz(sx * .9, .95, -1) + .01)
        c.marker(2.3, .9)
    zf = c.bumper(1, .56, .2, .1, .4, out=.08); c.plate('plate2', .56, zf + .02)
    zr = c.bumper(-1, .52, .18, .12, .3, out=.08); c.plate('plate2', .75, c.fz(0, .75, -1) - .02, -1)
    with m.use('matte', '#0c0c0c'):
        z = c.fz(0, .9, -1) - .005; m.box(-.006, .62, z - .003, .006, 1.12, z + .01, bev=-1)
        for sx in (1, -1): m.box(sx * .78 - .006, .62, z - .003, sx * .78 + .006, 1.12, z + .01, bev=-1)
    c.doors([2.0, 1.0], .45, 1.11, hy=1.0)
    for z in (.9, -.3): c.seam([(z, .42), (z, 1.11)], -1)
    c.strip(-2.4, 2.4, .72, .04, .012, BLACK)
    c.decal('security', -.9, 1.55, 1.3, .49)
    c.lips(None, .02)
    for sx in (1, -1):  # big mirrors on arms
        with m.use(*BLACK):
            m.rod((sx * .95, 1.15, 1.85), (sx * 1.15, 1.25, 1.8), .012, 4); m.rod((sx * .97, 1.0, 1.85), (sx * 1.15, 1.25, 1.8), .012, 4)
            m.rbox(min(sx * 1.08, sx * 1.24), 1.22, 1.76, max(sx * 1.08, sx * 1.24), 1.48, 1.82, .02)
    c.wipers(); c.exhaust(.6); c.under()
    # road grime low on the panels
    recolor(m, lambda v, n, cc: cc * (1 - .35 * np.clip((.9 - v[:, 1]) / .6, 0, 1))[:, None] * np.array([1, .98, .94]), mats=['carpaint'])
    c.wname = 'look_w_cap'; c.wstyle = 'cap'
    return c


def roadster(state=''):
    """A seventies Italian convertible with the top folded."""
    wreck = state == 'wreck'
    c = Car(4.1, 1.66, 1.25, .3, 1.2, -1.08, top=[(-2.05, .78), (-1.8, .82), (-.5, .82), (.5, .82), (1.5, .76), (2.05, .7)],
            wid=[(-2.05, .74), (-1.7, .81), (-1.0, .83), (0, .81), (1.2, .82), (2.05, .76)], sill=[(-2.05, .32), (-1.6, .22), (1.6, .22), (2.05, .3)],
            prof=[(0, .08), (.1, .04), (.4, .01), (.7, 0), (.74, 0), (.92, .02), (1, .06)], crown=.03, paint='#b81c18', crease=3, nose=(.04, 0), tail=(.04, 0), n=30 if wreck else None,
            deck=lambda z, x, u: .025 * sm(.3, .2, abs(x)) * sm(.6, .9, z) * sm(1.8, 1.5, z))
    c.inner = ('leather', '#2a2420')
    c.hull([c.tub(-1.0, .5, .68, .22), (B.cube(-.7, .52, 1.98, .7, .68, 2.5), 'recess')])
    c.cabin(.55, .05, -.5, -1.0, .7, .6, [], bow=.1, crown=.03, open_=True, pillar=CHROME, roof=CHROME, glass=('clear', None), v1=.97, edge=.03)
    c.interior(.35, -.2, -.35, False, seat=('leather', '#a88a60'), dash=('vinyl', '#1e1c1a'), w=.66, floor=.22, front=.5, back=-1.0, rear=False, console=True, wheel=('wood', '#6a3a20'))
    m = c.m
    with m.use('vinyl', '#1c1c1c'): m.rbox(-.69, .76, -1.15, .69, .88, -.88, .055, 2)
    c.grille('mesh', 0, .6, 1.36, .15, z=2.0, bezel=CHROME)
    for sx in (1, -1):
        c.round_lamp(sx * .55, .6, .08, z=2.02); c.round_lamp(sx * .38, .6, .065, z=2.02)
        c.lamp(sx * .5, .66, .32, .1, -1, RED, z=c.fz(sx * .5, .66, -1) + .01, bezel=CHROME, lens=3)
        c.lamp(sx * .55, .36, .14, .05, 1, AMBER)
    c.bumper(1, .45, .09, .07, .4, out=.1, guards=.4, strip=BLACK)
    zr = c.bumper(-1, .47, .09, .07, .4, out=.08, guards=.4, strip=BLACK); c.plate('plate5', .64, c.fz(0, .64, -1) - .02, -1)
    c.doors([.5, -.6]); c.lid(.65, 1.98, .62, .58); c.lid(-1.3, -1.98, .6, .56)
    c.mirrors(.4, CHROME, .8, (1, -1), True); c.wipers(); c.exhaust(.45); c.under()
    with m.use(*CHROME):
        for sx in (1, -1): m.tube([(sx * .69, .83, z) for z in (.5, -.2, -.85)], .01, 4)
    if wreck:
        def crush(p):
            k = np.clip((p[:, 2] - 1.1) / 1.0, 0, 1)[:, None]
            q = p + k * np.array([.06, .08, -.4])
            q[:, 1] += np.exp(-((p[:, 2] - 1.3) / .2) ** 2) * np.clip((p[:, 1] - .7) * 10, 0, 1) * .18; return q
        c.cracks(lambda u, v: c.screen(u * 1.8 - .9, .05 + v * .87), (.5, .5), n=12)
        c.damage([((.8, .6, .9), .3, (-.08, 0, 0)), ((-.8, .6, -.2), .3, (.06, 0, 0))], crush)
    c.wname = 'look_w_alloy'; c.wstyle = 'alloy'; c.wopt = dict(w=.6)
    return c


def fullsize(paint, kind, roof=None):
    """A boxy eighties full-size sedan: police cruiser or cab."""
    two = kind == 'squad'
    c = Car(5.3, 1.94, 1.44, .34, 1.6, -1.35, top=[(-2.65, .9), (-2.4, .93), (0, .93), (2.0, .92), (2.65, .89)],
            wid=[(-2.65, .9), (-2.3, .96), (0, .97), (2.3, .96), (2.65, .91)], sill=[(-2.65, .34), (-2.1, .24), (2.1, .24), (2.65, .32)],
            prof=BOXY, crown=.03, paint=paint, crease=4, nose=(.03, 0), tail=(.03, 0), n=20)
    c.inner = ('vinyl', '#2a2a2c')
    mat = (lambda p, j, nf: 'door' if j <= nf - 1 and -.98 < p[2] < .95 else None) if two else None
    c.hull([c.tub(-1.45, .95, .83, .24), (B.cube(-.88, .62, 2.58, .88, .84, 3), 'recess')], mat=mat, slots={'door': ('carpaint', '#e4e4e0')}, extra=(-.98, .95))
    cols = [(-1.2, -1.08, 'g'), (-.25, -.27, 'b' if two else 'p'), (-.17, -.19, 'g'), (.9, .38, 'p')]
    c.cabin(.98, .42, -1.2, -1.6, .85, .7, cols, bow=.1, rbow=.06, crown=.04, droop=.02, roof=roof, frame=BLACK if two else CHROME, lining=('cloth', '#7a7a78'))
    c.interior(.42, -.08, .05, -.85, seat=('vinyl', '#3a3a40' if two else '#5a2a24'), dash=('vinyl', '#222224'), bench=True, floor=.24, pleat='#707078' if two else '#a06050')
    m = c.m
    c.grille('egg' if two else 'bars', 0, .73, .72, .2, z=2.61, bezel=CHROME)
    for sx in (1, -1):
        for dx in (.5, .74): c.lamp(sx * dx, .75, .21, .13, 1, WHITE, z=2.61, bezel=CHROME, r=.01)
        c.lamp(sx * .62, .655, .44, .045, 1, AMBER, z=2.61)
        c.lamp(sx * .62, .76, .46, .14, -1, RED, z=c.fz(sx * .62, .76, -1) + .01, bezel=CHROME, lens=3)
    pl = 'plate4' if two else 'plate3'
    zf = c.bumper(1, .5, .17, .1, .45, out=.08, strip=BLACK); c.plate(pl, .5, zf + .02)
    zr = c.bumper(-1, .52, .17, .1, .45, out=.06, strip=BLACK); c.plate(pl, .74, c.fz(0, .74, -1) - .02, -1)
    c.doors([.95, -.21, -.98]); c.lid(1.1, 2.58, .8, .78); c.lid(-1.7, -2.58, .78, .76)
    c.strip(-2.55, 2.55, .55, .03, .012, BLACK)
    c.mirrors(.8, BLACK if two else None); c.wipers(); c.exhaust(.55); c.under()
    y = c.H - .01
    if two:
        c.decal('police', .37, .72, .9, .316)
        with m.use(*BLACK):
            m.box(-.6, y + .02, -.5, .6, y + .06, -.25)
            for sx in (1, -1): m.box(sx * .5 - .03, y - .05, -.45, sx * .5 + .03, y + .03, -.3)
            for sx in (1, -1): m.box(sx * .3 - .03, .35, zf - .05, sx * .3 + .03, .85, zf + .08)
            m.box(-.3, .72, zf, .3, .78, zf + .06)
        with m.use('headlamp', '#ff1008'): m.rbox(.05, y + .06, -.5, .6, y + .17, -.25, .03)
        with m.use('headlamp', '#1030ff'): m.rbox(-.6, y + .06, -.5, -.05, y + .17, -.25, .03)
        with m.use(*CHROME): m.box(-.05, y + .06, -.5, .05, y + .17, -.25)
        c.round_lamp(.9, 1.08, .07, z=.85, d=.1)
        with m.use('metal', '#555555'):  # cage behind the front seat
            for x in np.linspace(-.7, .7, 12): m.rod((x, .9, -.42), (x * .85, 1.38, -.42), .006, 3, caps=False)
            for yy in (1.0, 1.15, 1.3): m.rod((-.75, yy, -.42), (.75, yy, -.42), .006, 3, caps=False)
        c.aerial(.3, -2.2, .9); c.aerial(-.3, -2.2, .7)
        c.wname = 'look_w_dog'; c.wstyle = 'dog'
    else:
        c.decal('cab', .37, .73, .95, .33)
        c.decal('checker', -.6, .62, .7, .06); c.decal('checker', 1.7, .86, 1.4, .05); c.decal('checker', -1.9, .86, 1.2, .05)
        with m.use('carpaint', '#e8e4d8'): m.extrude_x([(-.2, y - .02), (.1, y - .02), (.03, y + .2), (-.13, y + .2)], -.3, .3)
        for sg, z in ((1, .066), (-1, -.166)):
            with m.at(0, y + .09, z, ry=0 if sg > 0 else math.pi, rx=-.3): pic(m, 'atlas', 'taxisign', 0, 0, .006, .5, .18, 'look')
        c.wname = 'look_w_cap'; c.wstyle = 'cap'
    return c


def squad(): return fullsize('#141518', 'squad', '#e4e4e0')
def taxi(): return fullsize('#a3201c', 'taxi', '#e4e0d6')


def traffic(L, W, H, paint, wb, hood, boot, rake, rear, soft=0., kind='bars', roof=None, wagon=False):
    """Cheaper period traffic for parked rows."""
    e = L / 2; zf, zr = wb / 2 + .12, -wb / 2 + .12
    prof = [(0, .07 + .04 * soft), (.15, .02 + .02 * soft), (.6, 0), (.9, .02 + .04 * soft), (1, .06 + .08 * soft)]
    c = Car(L, W, H, .31, zf, zr, top=[(-e, .86), (-e + .3, .9), (e - hood, .9), (e - .3, .86 - .08 * soft), (e, .82 - .12 * soft)],
            wid=[(-e, W / 2 - .08 - .06 * soft), (-e + .4, W / 2), (e - .4, W / 2), (e, W / 2 - .08 - .08 * soft)],
            sill=[(-e, .32), (-e + .5, .22), (e - .5, .22), (e, .3)], prof=prof, crown=.03, paint=paint, lod=1, nose=(.04 + .06 * soft, 0), tail=(.04 + .04 * soft, 0),
            trim=BLACK if soft > .3 else CHROME, n=12)
    c.glass = ('window', '#1a2026')
    c.hull()
    zc, zb = e - hood, -e + boot; zh, zt = zc - rake, zb + rear; zm = (zh + zt) / 2
    cols = [(zb + .3, zt + .1, 'g'), (zm - .04, zm - .04, 'b'), (zm + .04, zm + .04, 'g'), (zc - .08, zh - .04, 'p')]
    if wagon: cols = [(zb + .12, zt + .1, 'g'), (zt + .9, zt + .9, 'b'), (zt + 1.0, zt + 1.0, 'g')] + cols[1:]
    c.cabin(zc, zh, zt, zb, W / 2 - .12 - .05 * soft, W / 2 - .28 - .04 * soft, cols, bow=.1, rbow=.06, crown=.04, roof=roof)
    y = c.top(e) - .14
    c.fascia(1, -.36, .36, y - .08, y + .08, ('look_atlas', None), .01, R('g_' + kind), 4, 1)
    for sx in (1, -1):
        a, b = sorted((sx * .42, sx * (W / 2 - .16)))
        c.fascia(1, a, b, y - .07, y + .07, ('headlamp', '#e8e4d8'), .01, n=3, k=1)
        a, b = sorted((sx * .35, sx * (W / 2 - .14)))
        c.fascia(-1, a, b, .68, .8, ('headlamp', RED), .01, n=3, k=1)
    zf_ = c.bumper(1, .46, .16, .08, .35, out=.05); c.plate('plate2', .46, zf_ + .01)
    zr_ = c.bumper(-1, .48, .16, .08, .35, out=.05); c.plate('plate5', .48, zr_ - .01, -1)
    c.doors([zc - .03, zm, zm - .85], handles=False)
    c.mirrors(zc - .2, BLACK)
    c.seats = [[round(a, 2), -.1, round(b, 2)] for a, b in ((.4, zm + .3), (-.4, zm + .3), (.4, zm - .55), (-.4, zm - .55))]
    c.wname = 'look_w_cheap'
    return c


def sedan(): return traffic(4.9, 1.85, 1.42, '#7a6450', 2.8, 1.5, 1.1, .6, .5, .1, 'egg', roof=('vinyl', '#4a3a2c'))
def sedan2(): return traffic(4.6, 1.78, 1.4, '#3e5a78', 2.65, 1.35, 1.0, .7, .65, .7, 'bars')
