"""The back of a black cab. Rear bench at z=.7 facing -Z, jump seats folded down at z=-.4, driver beyond the glass."""
from _south import *


def build():
    w, H = .82, 1.58; zb, zf, zd = 1.15, -.85, -2.1   # rear bulkhead, partition, dashboard
    s = interior('taxi', (-w, zf, w, zb), H, 'street', .3, 51, sub=.3, viewY=-60)
    s.meta['vb'] = [[-w, 0, zd], [w, H, zb]]; s.nodress = True
    s.g.clear()
    TRIM, SEAT = '#2a2a2c', '#3a3634'
    s.m('rubber', '#1e1e20'); F(s, -w, zd, w, zb, 0, sub=.3)
    with fine(s, 0):
        s.m('rubber', '#2c2c2e')
        for x in np.arange(-.7, .75, .1): F(s, x, zf + .1, x + .04, .4, .004)
    # roof lining, gently vaulted
    s.m('cloth', '#6a665e')
    G = [[(x, H - .1 * (abs(x) / w) ** 3, z) for x in np.linspace(-w, w, 11)] for z in np.linspace(zd, zb, 8)]
    s.sheet(G, (0, -1, 0))
    belt, top = .82, H - .1
    for sg in (-1, 1):
        with s.at(sg * w, 0, 0, ry=-sg * H90):
            # local x runs along the cab: for sg>0 local +x = +z
            u = (lambda z: z) if sg > 0 else (lambda z: -z)
            a, b = sorted((u(zd), u(zb)))
            s.m('vinyl', TRIM); s.quad((a, 0, 0), (b, 0, 0), (b, belt, 0), (a, belt, 0))
            with fine(s):
                s.m('vinyl', '#1c1c1e'); s.box(a, belt - .03, 0, b, belt + .02, .06)
                # door card, arm rest, handle, ashtray
                d0, d1 = sorted((u(-.7), u(.45)))
                s.m('vinyl', '#4a4440'); s.box(d0 + .08, .25, 0, d1 - .08, .7, .015, skip='b')
                s.m('vinyl', '#1c1c1e'); s.box(d0 + .2, .55, 0, d1 - .2, .6, .08, bev=.015)
                s.m('chrome', '#b0b0b0'); s.box(d0 + .3, .66, .01, d0 + .42, .68, .04); s.box(d1 - .4, .42, .01, d1 - .25, .5, .03)
                s.tube([(d0 + .5, .3, .01), (d0 + .52, .3, .05), (d0 + .62, .32, .05), (d0 + .64, .33, .01)], .008, 5)
                s.m('matte', '#0a0a0a')
                for x in (d0, d1): Q(s, x - .005, .05, x + .005, belt - .03, .003)
                # pillars and cant rail
                s.m('vinyl', '#232325')
                for z, t in ((zb - .08, .2), (zf, .1), (zd + .25, .1)): s.box(u(z) - t / 2, belt, -.02, u(z) + t / 2, top + .02, .05)
                s.box(a, top - .04, -.02, b, top + .12, .06)
                s.m('chrome', '#a0a0a0'); s.tube([(u(.1), top - .08, .05), (u(.12), top - .1, .1), (u(.38), top - .1, .1), (u(.4), top - .08, .05)], .012, 5)
                s.m('clear'); Q(s, a, belt, b, top, -.01)
                s.m('chrome', '#909090'); s.box(u(-.2) - .012, belt, -.02, u(-.2) + .012, top, .01)
    # rear bulkhead and window
    with s.at(0, 0, zb, ry=PI):
        s.m('vinyl', TRIM); Q(s, -w, 0, w, 1.0); Q(s, -w, 1.42, w, H); Q(s, -w, 1.0, -.6, 1.42); Q(s, .6, 1.0, w, 1.42)
        s.m('clear'); Q(s, -.6, 1.0, .6, 1.42, -.02)
    with fine(s):
        # bench
        s.m('vinyl', '#1c1c1e'); s.box(-w, 0, .5, w, .3, zb, skip='d')
        for i in range(3):
            x = (i - 1) * .52; s.m('leather', SEAT)
            cush(s, x, .28, .78, .52, .16, .56, .25, 6, .003, i)
            cush(s, x, .4, 1.06, .52, .68, .16, .3, 6, .003, i + 5, rx=.12)
        s.m('cloth', '#151515')
        for x in (-.7, .7): s.beam((x, 1.35, 1.1), (x * .95, .5, .98), .045, .008)
        # partition
        s.m('vinyl', TRIM); s.box(-w, 0, zf - .06, w, .85, zf, skip='d')
        s.m('vinyl', '#1c1c1e'); s.box(-w, .85, zf - .08, w, .9, zf + .04, bev=.015); s.box(-w, top - .06, zf - .06, w, H, zf); s.box(-.02, .9, zf - .05, .02, top, zf - .01)
        s.m('clear'); Q(s, -w, .9, w, top, zf - .03)
        s.m('chrome', '#b0b0b0'); s.rod((-.6, .8, zf + .06), (.6, .8, zf + .06), .014, 8)
        for x in (-.6, .6): s.rod((x, .8, zf), (x, .8, zf + .06), .012, 6)
        s.m('chrome', '#909090'); s.box(-.1, .6, zf, .1, .7, zf + .05)
        # jump seats
        for x in (-.42, .42):
            s.m('leather', SEAT); cush(s, x, .36, -.55, .44, .09, .5, .2, 5); cush(s, x, .5, zf + .04, .42, .26, .07, .2, 4)
            s.m('metal', '#555555'); s.beam((x, .1, zf), (x, .36, -.4), .03)
        # fare card and notices
        board(s, 'NO SMOKING', .5, .96, .24, .06, '#c8c8c8', '#c01818', zf - .025, .004)
        notice(s, -.62, .98, .12, .12, '#c8c0a0', '#202020', z=zf - .025, lines=3)
        # driver's compartment
        s.m('vinyl', '#1e1e20'); s.box(-w, .6, zd - .3, w, .95, zd + .1, bev=.04); s.box(-w, 0, zd - .3, w, .6, zd)
        s.m('clear'); s.quad((-w, .95, zd - .1), (w, .95, zd - .1), (w, top, zd + .25), (-w, top, zd + .25), sub=0)
        s.m('vinyl', '#1e1e20'); s.box(-w, top - .05, zd, w, H + .05, zd + .3)
        for x in (-.4, .4):
            s.m('leather', '#2a2624'); cush(s, x, .3, -1.35, .5, .14, .5, .2, 4); cush(s, x, .4, -1.08, .48, .62, .12, .25, 4, rx=.15); cush(s, x, 1.05, -1.02, .24, .16, .1, .3, 4)
        with s.at(.4, .95, -1.75, rx=-1.1): s.m('rubber', '#111111'); ring3(s, 0, 0, 0, .18, .016, 18)
        s.m('plastic', '#111111'); B(s, .1, .95, zd + .02, .2, .09, .08); s.m('glow', '#ff3010'); text(s, '4.60', .1, .995, zd + .062, .04, bold=.03)
        s.m('plastic', '#111111'); B(s, 0, 1.36, zd + .3, .22, .06, .03)
        s.m('glow', '#a08060'); down(s, -.08, -.05, .08, .05, H - .006)
    s.light(0, 1.3, 0, '#ffc890', .5, 4)
    for x in (-.5, .5): fill_light(s, x, 1.15, 0, 1.2, 4)
    fill_light(s, 0, 1.2, -1.5, 1.0, 4); fill_light(s, 0, 1.2, .6, .8, 4)

    # the street outside, kept well back so that moving scenery can pass in front of it
    with fine(s, 0):
        s.m('asphalt'); F(s, -30, -80, 30, 80, -.42)
        s.m('matte', '#c8c8c0')
        for z in range(-78, 80, 6): F(s, 2.48, z, 2.6, z + 3, -.41)
        for x in (-5, 9): s.m('paving'); s.box(min(x, x * 3), -.42, -80, max(x, x * 3), -.3, 80, skip='d')
    outside(s, 'w', 11, 170, 15, ('sandstone', None), -.3, .35, 1); outside(s, 'e', 13, 170, 15, ('tenement', None), -.3, .35, 2)
    outside(s, 'n', 80, 80, 16, ('sandstone', None), -.3, .35, 3); outside(s, 's', 80, 80, 16, ('sandstone', None), -.3, .35, 4)
    with fine(s, 0):
        for z in range(-60, 70, 16):
            for x in (9.5, -5.5):
                s.m('metal', '#333333'); s.cyl(x, -.3, z, .07, 6, 6); s.m('lamp', '#ffa040'); B(s, x - math.copysign(.6, x), 5.6, z, 1.2, .12, .3)

    for i, x in enumerate((-.48, 0, .48)): anc(s, f'r{i + 1}', x, .72, N, -.03)
    anc(s, 'j1', -.42, -.5, S_, -.02); anc(s, 'j2', .42, -.5, S_, -.02)
    anc(s, 'start', 0, .72, N, -.03); anc(s, 'door', .55, 0, E); anc(s, 'floor', 0, .1, E); anc(s, 'mid', -.48, .72, N, -.03); anc(s, 'mid2', .48, .72, N, -.03)
    anc(s, 'driver', .4, -1.35, N, -.05)
    for i in range(6): anc(s, f's{i}', (-.48, 0, .48, -.42, 0, .42)[i], .72 if i < 3 else -.5, N if i < 3 else S_, -.03)
    return done(s, check=False)
