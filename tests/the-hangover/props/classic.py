"""The hero convertible: an invented late-1960s grand tourer."""
import math, random
import numpy as np
from carbody import *

LEATHER = '#26303c'      # deep slate blue
WOOD = '#5a2e18'
TOPC = '#1b1d22'
ZF, ZR = 1.46, -1.36     # axles
D0, D1 = -.62, .60       # door span
BELT = .92
BACK = -1.60             # rear of the cabin


def shape(P, fx, h):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    ax = np.abs(x)
    top = ss(.75, 1, h)
    # fender crowns stand a little proud of the bonnet, with a valley between
    fender = np.exp(-((ax - .72) / .16) ** 2) * .018 * top
    valley = -np.exp(-((ax - .50) / .12) ** 2) * .006 * top * ss(.6, 1.2, z)
    # raised centre of the bonnet running to the grille
    spine = .022 * ss(.40, .22, ax) * ss(.9, 1.9, z) * top
    # faint fins over the tail
    fin = .018 * np.exp(-((ax - .74) / .07) ** 2) * ss(-1.2, -2.2, z) * top
    # crisp character crease along the flank
    side = ss(.8, 1, fx)
    crease = (.008 * np.exp(-((h - .70) / .05) ** 2) - .006 * np.exp(-((h - .62) / .06) ** 2)) * side
    # haunches over the wheels
    swell = (.012 * np.exp(-((z - ZF) / .6) ** 2) + .014 * np.exp(-((z - ZR) / .6) ** 2)) * side * np.exp(-((h - .55) / .35) ** 2)
    return np.stack([x + np.sign(x) * (crease + swell), y + fender + valley + spine + fin, z], -1)


def build():
    hull = dict(L=2.40, W=.905, H=.7,
                top=[(-2.40, .80), (-2.25, .86), (-1.6, .91), (-.6, BELT), (.7, BELT), (1.6, .895), (2.25, .86), (2.40, .835)],
                bot=[(-2.40, .40), (-2.0, .29), (-1.0, .25), (1.0, .25), (2.0, .27), (2.40, .33)],
                wid=[(-2.40, .90), (-1.9, .975), (-1.2, 1), (0, .99), (1.3, 1), (2.0, .965), (2.40, .93)],
                prof=[(0, .09), (.12, .045), (.35, .01), (.62, 0), (.85, .012), (1, .04)],
                crown=[(-2.4, .035), (0, .03), (2.4, .025)], rplan=(.2, .26), rsh=.07, rnose=.07, rtail=.1, rlow=.05,
                lean=([(0, -.08), (.5, 0), (1, .01)], [(0, -.1), (.5, 0), (1, -.03)]), bow=(.07, .08), shape=shape)
    c = Car('classic', dict(hull=hull, wheel=(.335, .2), axles=(ZF, ZR), track=.745, arch=.385, archk=1.08, step=.075, fine=.025,
                            zs=(D0, D1, -1.70, .74), inner=LEATHER, trim='leather', lipmat=M['chrome'], lipr=.009))
    m, b, P = c.m, c.b, c.P
    c.arches(); c.under()

    # ---- openings
    C0 = cabin()
    zc = lambda x: C0.zb + C0.bow * (1 - np.clip(x / C0.wb, 0, 1) ** 2) - .01
    c.skin = c.skin.drop(lambda k: I(box2(k.x, k.z, -1, .775, BACK, 2, .12), k.z - zc(k.x), c.H.H * .7 - k.b[:, 1]))
    c.groove(lambda k: I(box2(k.x, k.z, -1, .54, .93, 2.33, .06), c.H.H * .8 - k.b[:, 1]))
    dfield = lambda k: box2(k.v[:, 2], k.v[:, 1], D0, D1, .32, 2, .05)
    dl, dr = c.door('f', dfield, (.86, .6, D1), depth=.1, card=M['leather'](LEATHER), angle=1.15)
    tfield = lambda k: I(box2(k.v[:, 0], k.v[:, 2], -1, .64, -3, -1.74, .06), .60 - k.v[:, 1])
    trunk, TS = c.lid('trunk', tfield, (0, .95, -1.74), angle=1.05, depth=.03, under=M['matte']('#55575a'))
    # grille and lamp recesses
    gfield = lambda k: I(box2(k.v[:, 0], k.v[:, 1], -1, .24, .48, .84, .07), 2.2 - k.v[:, 2])
    c.skin = c.skin.drop(gfield)
    c.shell()


    # ---- brightwork
    yC = .765
    for z0, z1, tgt in ((D1 + .01, 2.30, None), (D0 + .01, D1 - .01, 'door'), (-2.28, D0 - .01, None)):
        for sd in (1, -1):
            part = b if tgt is None else (dl if sd > 0 else dr)
            Q = np.array([P.on('side', (z, yC + (.0 if z > -1.5 else (z + 1.5) * .03)), 0) for z in np.linspace(z0, z1, 14)])
            part.sweep(mx(Q, sd), [(-.009, -.003), (-.005, .007), (.005, .007), (.009, -.003)], frames=np.tile([sd, 0, 0], (len(Q), 1)), mat=M['chrome'])
    c.strip([(-.95, .30), (1.05, .30)], r=.008, flat=.014, n=10)
    for sd, dp in ((1, dl), (-1, dr)):
        # handle
        h = P.on('side', (D0 + .16, .83)); h = mx(h, sd)
        dp.m('chrome'); dp.box(h + [sd * .018, 0, 0], (.022, .022, .15), .009, 2); dp.box(h + [sd * .008, 0, .06], (.02, .03, .03), .006)
        dp.cyl(h + [0, -.035, .05], h + [sd * .012, -.035, .05], .01, seg=10)
        # belt moulding on the door and behind it
        Q = np.array([[.80, P.y(.80, z) + .004, z] for z in np.linspace(D0 + .01, D1 - .02, 10)])
        dp.tube(mx(Q, sd), .011, 6, mat=M['chrome'])
        Q = np.array([[.795, P.y(.80, z) + .004, z] for z in np.linspace(D0 - .01, BACK + .08, 8)])
        b.tube(mx(Q, sd), .011, 6, mat=M['chrome'])
        # mirror on a stalk
        mp = V(.80 * sd, P.y(.80, .48), .48)
        dp.m('chrome'); dp.tube([mp, mp + [sd * .06, .06, -.01], mp + [sd * .1, .09, -.02]], .011, 6, smooth=3)
        with dp.at(mp + [sd * .14, .11, -.02], ry=sd * .15):
            dp.pillow((0, 0, 0), (.15, .085, .06), n=6, e=.6)
            with dp.at(0, 0, -.031, ry=PI): dp.poly(rrect(.13, .068, .03, 3), mat=M['chrome']('#9aa4ac', r=.04))
        # side marker
        s_ = mx(P.on('side', (2.12, .66)), sd); b.m(lamp('#e08a10', AMBER)); b.box(s_, (.02, .04, .09), .008)
        s_ = mx(P.on('side', (-2.15, .62)), sd); b.m(lamp('#a01008', 0)); b.box(s_, (.02, .035, .08), .008)
    Q = np.array([[x, P.y(abs(x) + .001, BACK - .03) + .004, BACK - .03] for x in np.linspace(-.7, .7, 12)]); b.tube(Q, .011, 6, mat=M['chrome'])

    front(c); rear(c, trunk); bumpers(c); screen(c); interior(c, dl, dr); softtop(c); boot(c)
    damage(c, dl, dr, trunk)
    c.wheels(style='classic', rim=.6, white=True, cap='#a8acb0', seg=40)
    m.extra.update(paint='#b9bdc2', metal=.55, rough=.32, head=[[.68, .72, 2.4], [-.68, .72, 2.4]], exhaust=[.5, .27, -2.42])
    return c.finish(.6, 14)


def front(c):
    b, P = c.b, c.P
    zf = lambda x, y: P.z(max(abs(x), .002), y)
    # grille: an upright shield with a peaked brow, horizontal bars and one centre bar
    out = fillet([(-.25, .47), (.25, .47), (.265, .79), (.19, .865), (0, .895), (-.19, .865), (-.265, .79)], [.04, .04, .07, .08, .06, .08, .07], 5)
    out = ccw(out); zg = 2.415
    ring = np.c_[out, np.full(len(out), zg)]
    b.sweep(np.vstack([ring, ring[:1]]), [(-.004, -.03), (.0, .012), (.018, .02), (.034, .008), (.036, -.05)], closed=True, frames=np.tile([0, 0, 1.], (len(ring) + 1, 1)), mat=M['chrome'])
    # fill behind the frame back to the body
    back = np.c_[out, np.full(len(out), zg - .16)]
    b.grid(np.stack([ring, back]), out=lambda q: q - [0, .68, zg - .1], mat=M['car'])
    with b.at(0, 0, zg - .07): b.poly(out, uv=lambda A: np.c_[lerp(rect('mesh')[0], rect('mesh')[2], (A[:, 0] + .3) / .6), lerp(rect('mesh')[3], rect('mesh')[1], (A[:, 1] - .44) / .5)], mat=Mat('#ffffff', .5, .6, g='decal'))
    b.m('chrome')
    for i in range(11):
        y = .505 + i * .034; w = .245 if y < .79 else .245 - (y - .79) * 1.9
        if w > .03: b.box((0, y, zg - .012), (w * 2, .008, .03), .003)
    b.box((0, .68, zg - .004), (.02, .41, .035), .006)
    # a small plain lozenge on the brow, no maker's mark
    with b.at(0, .925, zg - .03):
        b.cyl((0, -.04, 0), (0, -.01, 0), .02, .012, 12)
        b.extrude([(0, .05), (.022, .015), (0, -.015), (-.022, .015)], -.006, .006, bev=.003)

    for sd in (1, -1):
        # paired lamps stacked in one chrome nacelle
        x = .65; z0 = zf(x, .68)
        with b.at(x * sd, .675, z0 - .05, ry=sd * .22):
            nac = rrect(.19, .345, .094, 6)
            b.m('car'); b.extrude(rrect(.215, .37, .106, 6), -.2, .03, bev=.03, seg=3, back=False)
            b.m('chrome'); b.extrude(nac, -.1, .045, bev=.012, seg=2, holes=[rrect(.165, .32, .082, 6)], back=False)
            b.m('chrome', '#b8bcc0', r=.25); b.poly(rrect(.17, .325, .084, 6), .032)
            for yy, r in ((.077, .07), (-.08, .064)): round_lamp(b, (0, yy, .04), r, depth=.02, seg=24)
        # round fog lamp
        x = .415; round_lamp(b, (x * sd, .60, zf(x, .60) + .004), .052, ch=0, col='#d88a18', seg=18)
        # indicator under the nacelle
        x = .415; b.m(lamp('#f0a030', AMBER)); b.box((x * sd, .505, zf(x, .505) + .0), (.12, .03, .04), .012, 2)


def rear(c, trunk):
    b, P = c.b, c.P
    for sd in (1, -1):
        x = .735; z = P.z(x, .66, -1)
        with b.at(x * sd, .655, z + .03, ry=PI - sd * .3, sc=(.85, .9, 1)):
            b.m('chrome'); b.extrude(rrect(.15, .30, .05, 4), -.15, .025, bev=.01, back=False)
            for y0, y1, ch, col in ((.03, .135, TAIL, '#b01008'), (-.03, .025, AMBER, '#e08010'), (-.075, -.035, REV, '#d8d8d0'), (-.135, -.08, TAIL, '#b01008')):
                b.m(lamp(col, ch)); b.extrude(rrect(.12, y1 - y0, .012, 2, 0, (y0 + y1) / 2), .015, .04, bev=.01, back=False)
    # boot handle and plate
    trunk.m('chrome'); trunk.box((0, .765, P.z(.002, .765, -1) - .012), (.26, .025, .03), .01, 2)
    plate(trunk, 'plate4', (0, .665, P.z(.002, .665, -1) - .012), (0, -.1, -1))
    b.m('chrome'); b.cyl((.5, .27, -2.1), (.5, .27, -2.44), .028, seg=12, caps=False); b.m(GAP); b.cyl((.5, .27, -2.40), (.5, .27, -2.41), .026, seg=12)


def bumpers(c):
    b, P = c.b, c.P
    for sg, y in ((1, .40), (-1, .40)):
        half = []
        for x in np.linspace(0, .80, 9): half.append((x, P.z(max(x, .002), y + .03, sg) + sg * .045))
        xe = P.x(sg * 2.15, y + .03)
        half += [(xe + .03, sg * 2.27), (xe + .035, sg * 2.12), (xe + .02, sg * 1.98)]
        half = np.array(half); half[-3] = [max(half[-3][0], half[-4][0] + .06), half[-4][1] - sg * .07]
        path = np.vstack([half[:0:-1] * [-1, 1], half])
        path = spline(np.c_[path[:, 0], np.full(len(path), y), path[:, 1]], 3)
        cen = V(0, y, sg * 1.6); F = nrm((path - cen) * [1, 0, 1])
        prof = [(-.06, -.05), (-.065, 0), (-.04, .035), (0, .045), (.04, .035), (.06, .01), (.06, -.05)]
        part = c.m.part('bumper_f' if sg > 0 else 'bumper_r', (0, y, sg * 2.4), 'body')
        part.sweep(path, prof, frames=F, mat=M['chrome'])
        part.sweep(path[4:-4] + F[4:-4] * .045, [(-.012, -.005), (-.01, .012), (.01, .012), (.012, -.005)], frames=F[4:-4], mat=M['rubber'])
        for sd in (1, -1):
            x = .36 * sd; z = P.z(.36, y + .03, sg) + sg * .09
            part.m('chrome'); part.pillow((x, y + .02, z), (.055, .16, .06), n=6, e=.5)
            part.m('rubber'); part.box((x, y + .02, z + sg * .03), (.028, .12, .02), .008)
        if sg > 0: plate(part, 'plate4', (0, y - .005, P.z(.002, y + .03) + .115))


# tall and long enough for adult heads in the back seat
WS = dict(zb=.74, zt=.40, yb=.935, yt=1.45, wb=.775, wt=.69)


def cabin():
    return Cabin(zb=WS['zb'], zt=WS['zt'], rt=-1.30, rb=BACK, yb=WS['yb'], yt=WS['yt'], wb=WS['wb'], wt=WS['wt'], bow=.13, rbow=.06, crown=.035, bulge=.008, ybr=.925, drop=.012)


def screen(c):
    b, P = c.b, c.P; C = c.C = cabin()
    G = C.screen(True, 16, 6); out = lambda q: q - [0, .5, -.4]
    sheet(G, out).put(b, M['glass'])
    fr = [(-.018, -.02), (-.02, .012), (0, .022), (.02, .012), (.018, -.02), (0, -.025)]
    for e in (G[:, 0], G[:, -1]):
        b.sweep(np.vstack([e[0] - [0, .05, -.02], e]), rrect(.028, .04, .012, 2), up=(0, 0, 1), mat=M['chrome'])
    b.sweep(G[-1], rrect(.026, .04, .01, 2), up=(0, 1, 0), mat=M['chrome'])
    b.sweep(G[0], rrect(.022, .025, .008, 2), up=(0, 1, 0), mat=M['chrome'])
    # cowl between bonnet and screen
    lo = np.array([[x, P.y(min(max(abs(x), .002), .77), z + .03) - .004, z + .03] for x, _, z in G[0]])
    b.grid(np.stack([G[0] - [0, .005, 0], lo]), out=(0, 1, 0), mat=M['car'])
    b.grid(np.stack([G[0], G[0] - [0, .06, .05]]), out=(0, 0, -1), mat=M['leather'](LEATHER))
    # wipers
    for x in (-.55, .05):
        a = C.edge(True, .06, x / .77) + [0, 0, .02]; e = C.edge(True, .12, (x + .45) / .77) + [0, 0, .02]
        b.beam(a, e, .012, .012, 0, mat=M['black'])
    # rear-view mirror and visors
    t = C.edge(True, 1, 0)
    b.m('chrome'); b.cyl(t - [0, .01, .01], t - [0, .07, .05], .007, seg=6)
    b.m('black'); b.box(t - [0, .09, .06], (.22, .06, .025), .01, 2)
    b.m('chrome', '#a0a8b0', r=.04); b.box(t - [0, .09, .074], (.2, .045, .004), 0)
    # vent windows
    for sd, dp in ((1, c.doors['fl']), (-1, c.doors['fr'])):
        y0 = BELT + .01
        A_ = V(C.zat(True, y0) - .03, y0); B_ = V(C.zat(True, 1.25) - .03, 1.25); C_ = V(A_[0] - .2, y0)
        tri = fillet([A_, B_ + [-.02, .03], C_], [.01, .04, .01], 3)
        Q = mx(C.sidep(tri[:, 0], tri[:, 1]), sd)
        dp.tube(np.vstack([Q, Q[:1]]), .009, 6, closed=True, mat=M['chrome'])
        dp.fan(Q, (sd, 0, 0), mat=M['glass'])


def interior(c, dl, dr):
    b, P, C = c.b, c.P, c.C
    L = M['leather'](LEATHER); L2 = M['leather']('#323e4c'); carpet = M['carpet']('#1e2228')
    fl = .25; X = .775
    c.tub(X, BACK, .95, fl, .80, carpet, carpet, back=False)
    # inner walls behind and ahead of the doors, and the ledge to the skin
    c.walls(X, BACK, D0, fl, BELT - .01, L); c.walls(X, D1, .95, fl, BELT, L); c.walls(X + .02, D0, D1, fl, .31, L)
    for sd in (1, -1):
        for z0, z1, part in ((BACK, D0, b), (D0, D1, c.doors['fl' if sd > 0 else 'fr']), (D1, .70, b)):
            zz = np.linspace(z0, z1, 8); a = np.array([[X - .01, P.y(.80, z) - .006, z] for z in zz]); e = np.array([[.84, P.y(.84, z) - .001, z] for z in zz])
            part.grid(mx(np.stack([a, e]), sd), out=(0, 1, 0), mat=L)
        # rear wheel tubs inside
        b.m(L); b.box((sd * .70, .5, ZR + .05), (.16, .5, .5), .05, 2)
        # rear quarter trim
        b.m('varnish', WOOD); b.box((sd * (X - .008), .86, -1.0), (.02, .05, .7), .006)
        b.m(L2); b.box((sd * (X - .04), .64, -.95), (.08, .06, .4), .025, 2)
    # back wall and parcel shelf
    b.quad((-.775, fl, BACK), (.775, fl, BACK), (.775, .925, BACK), (-.775, .925, BACK), mat=L)
    b.quad((-.78, .925, -1.30), (.78, .925, -1.30), (.78, .925, BACK - .02), (-.78, .925, BACK - .02), mat=L)
    # transmission tunnel
    b.m(carpet); b.pillow((0, fl + .04, .2), (.26, .2, 1.6), n=8, e=.5)

    # dashboard
    zd = .50
    prof = [(.86, .93), (.62, .95), (.53, .945), (zd, .925), (zd - .005, .86), (zd + .01, .76), (zd + .08, .70), (.9, .62)]
    prof = spline(prof, 3)
    xs = np.linspace(-X, X, 17)
    G = np.array([[[x, y - .01 * (x / X) ** 2, z - .03 * (x / X) ** 2] for z, y in prof] for x in xs])
    b.grid(G[:, :10], out=(0, 1, -.3), mat=M['leather']('#1c222a'))
    b.grid(G[:, 9:], out=(0, -.3, -1), mat=L)
    # wood fascia
    xs2 = np.linspace(-.74, .74, 15); zfa = lambda x: zd - .03 * (x / X) ** 2 - .008
    F = np.array([[[x, y, zfa(x)] for x in xs2] for y in (.775, .905)])
    b.grid(F, out=(0, 0, -1), mat=M['varnish'](WOOD))
    for y in (.772, .908): b.tube([[x, y, zfa(x)] for x in xs2], .005, 5, mat=M['chrome'])
    face = (0, 0, -1)
    for key, x, r in (('speedo', .47, .062), ('tacho', .32, .062), ('gauge_s', .60, .036), ('gauge_s', .20, .036)):
        z = zfa(x) - .004
        with b.at(x, .84, z, ry=PI):
            b.m('chrome')
            with b.at(R=rotX(PI / 2)): b.torus(r, .006, 28, 6)
            b.decal(rect(key), r * 2, r * 2, z=.002, mat=Mat('#ffffff', .2, g='decal', x=SCREEN))
    sticker(b, 'radio_old', (0, .85, zfa(0) - .004), .22, .068, face, rough=.3)
    b.m(GAP); b.box((-.42, .80, zfa(.42) - .002), (.36, .004, .004), 0); b.box((-.42, .885, zfa(.42) - .002), (.36, .004, .004), 0)
    b.m('chrome'); b.box((-.42, .865, zfa(.42) - .01), (.05, .015, .015), .005)
    for x in (.06, .12, -.06, -.12):
        b.cyl((x, .792, zfa(x)), (x, .792, zfa(x) - .02), .011, seg=10, mat=M['gloss']('#d8d0b8'))
    # console and gear lever
    b.m('varnish', WOOD); b.box((0, .43, .30), (.2, .06, .5), .015, 2)
    b.m(L); b.box((0, .36, .25), (.22, .12, .62), .03, 2)
    b.m('chrome'); b.box((0, .462, .25), (.07, .006, .2), .003); b.cyl((0, .46, .25), (0, .62, .21), .008, seg=8)
    b.m('gloss', '#d8d0b8'); b.ball((0, .635, .205), .024, 14)
    add_steering(c.m, (.38, .80, .27), tilt=.42, r=.2, col='#d9d2c0', style='classic')

    # seats
    for x in (.38, -.38): seat2(b, x, .42, -.15, .54, LEATHER, 'leather', back=.62, rake=.24, pleats=6, bolster=.03, head='low')
    bench2(b, .45, -1.0, 1.24, LEATHER, 'leather', back=.56, rake=.22, pleats=14)

    # door cards
    for sd, dp in ((1, dl), (-1, dr)):
        x = sd * .775; zc = (D0 + D1) / 2; ln = D1 - D0 - .12
        dp.m(L2); dp.box((x, .62, zc), (.03, .36, ln), .012, 2)
        dp.m('varnish', WOOD); dp.box((x - sd * .005, .86, zc), (.03, .06, ln + .04), .008)
        dp.m('chrome'); dp.box((x - sd * .02, .825, zc), (.008, .01, ln), 0)
        dp.m(L); dp.box((x - sd * .04, .60, zc - .08), (.07, .05, .45), .02, 2)
        dp.m('chrome'); dp.box((x - sd * .025, .74, zc + .3), (.02, .02, .1), .006)
        dp.cyl((x - sd * .01, .70, zc + .1), (x - sd * .04, .70, zc + .1), .02, seg=10); dp.beam((x - sd * .04, .70, zc + .1), (x - sd * .045, .64, zc + .18), .015, .01, .003)
        dp.m(L); dp.box((x - sd * .03, .42, zc + .15), (.05, .12, .5), .015)


def softtop(c):
    """Fabric roof, raised and folded."""
    C = c.C; m = c.m
    cloth = M['cloth'](TOPC, r=.85); lining = M['cloth']('#8c867a')
    t = m.part('top', (0, 0, 0), 'body', noao=1)
    mid = V(0, .5, -.4); out = lambda q: q - mid
    # roof and rear in one run so that the cloth flows over the back bow
    n, k = 16, 30
    u = np.linspace(-1, 1, n + 1)
    rows = []
    for i in range(k + 1):
        s_ = i / k
        if s_ < .7:
            v = s_ / .7; a, e = C.edge(True, 1, u), C.edge(False, 1, u); R = lerp(a, e, v); R[:, 1] += C.drop * math.sin(v * PI)
            R[:, 1] -= .006 * abs(math.sin(v * PI * 4))  # slight sag between bows
        else:
            v = (s_ - .7) / .3; R = C.edge(False, 1 - v, u); R[:, 2] -= .06 * math.sin(v * PI)
        rows.append(R)
    G = np.array(rows); G[..., 1] += .012; G[0, :, 2] += .02
    S = sheet(G, out)
    win = lambda q: box2(q.v[:, 0], q.v[:, 1], -.52, .52, 1.06, 1.35, .06)
    w, S2 = S.cut(lambda q: I(win(q), q.v[:, 2] + 1.25))
    S2.put(t, cloth); S2.moved(-.012).flipped().put(t, lining); w.put(t, M['glass'])
    w.rim(t, .012, M['rubber'])
    # sides: rear quarters in cloth, glass ahead
    SG = C.sidegrid(28, 8); SG[..., 1] += .012 * np.linspace(0, 1, 9)[:, None]
    SS = sheet(SG, (1, 0, 0))
    gl, fr = SS.cut(lambda q: rbox_dlo(q, C))
    for sd in (1, -1):
        F = fr if sd > 0 else fr.mirrored()
        F.put(t, cloth); F.moved(-.012).flipped().put(t, lining)
        g1, g2 = gl.cut(lambda q: D0 + .02 - q.v[:, 2])
        (g1 if sd > 0 else g1.mirrored()).put(c.doors['fl' if sd > 0 else 'fr'], M['glass'](g='glass_top'))
        (g2 if sd > 0 else g2.mirrored()).put(t, M['glass'])
        e = C.sidep(np.full(6, D0 + .02), np.linspace(.955, C.yt - .035, 6)); t.tube(mx(e, sd), .008, 5, mat=M['chrome'])
        # bright surround of the opening
        pts = dlo_outline(C); t.tube(mx(C.sidep(pts[:, 0], pts[:, 1], .004), sd), .008, 5, mat=M['chrome'])
    for sd in (1, -1):
        v = C.edge(True, 1, sd * .5); t.m('vinyl', '#8a8478'); t.box(v + [0, -.02, -.09], (.36, .018, .13), .008)
    # bows inside
    for v in (.25, .5, .75, 1.0):
        R = lerp(C.edge(True, 1, u), C.edge(False, 1, u), v); R[:, 1] += C.drop * math.sin(v * PI) - .015; t.tube(R, .012, 5, mat=M['dark'])

    # folded stack behind the rear seat
    f = m.part('topdown', (0, 0, 0), 'body', noao=1)
    xs = np.linspace(-.77, .77, 25)
    # a tonneau cover over the folded hood, with one roll of canvas showing at the front
    sec = np.array([(-1.66, .925), (-1.64, .975), (-1.56, 1.02), (-1.44, 1.035), (-1.36, 1.02), (-1.33, .985), (-1.34, .94)])
    sec[:, 0] -= .07; sec = spline(sec, 3)
    G = []
    for x in xs:
        e = ss(.77, .55, abs(x)); fwd = .16 * ss(.5, .77, abs(x))
        G.append([(x, .925 + (y - .925) * (.35 + .65 * e) + .004 * math.sin(x * 17), z + fwd * ss(-1.73, -1.47, z)) for z, y in sec])
    G = np.array(G); S = sheet(G, lambda q: q - [0, .85, -1.57]); S.put(f, M['vinyl'](TOPC, r=.55))
    for i in (0, -1): f.fan(G[i], (np.sign(xs[i]), 0, 0), mat=M['vinyl'](TOPC))
    f.tube(G[:, 12] + [0, .004, 0], .006, 5, mat=M['vinyl']('#2c2e34'))
    for x in np.linspace(-.6, .6, 7): f.ball((x, .95, -1.725), .008, 6, mat=M['chrome'])
    roll = [(x, 1.0 - .03 * ss(.5, .75, abs(x)), -1.405 + .15 * ss(.5, .77, abs(x))) for x in xs[1:-1]]
    f.tube(roll, .035, 10, mat=cloth)


def dlo_pts(C):
    y0, y1 = .955, C.yt - .035
    return [(float(C.zat(True, y0)) - .03, y0), (float(C.zat(True, y1)) - .03, y1), (-1.08, y1), (-1.24, y0)]


def dlo_outline(C): return fillet(dlo_pts(C), [.01, .05, .12, .03], 5)


def rbox_dlo(q, C): return polyf(dlo_outline(C), q.v[:, 2], q.v[:, 1])


def boot(c):
    b = c.b; mat = M['carpet']('#3a3a3c')
    x, z0, z1, y0, y1 = .645, -2.26, -1.745, .42, .88
    c.tub(x, z0, z1, y0, .62, mat, mat, front=False, back=False)
    b.quad((x, y0, z1), (-x, y0, z1), (-x, y1, z1), (x, y1, z1), mat=mat)
    b.quad((-x, y0, z0), (x, y0, z0), (x, .60, z0), (-x, .60, z0), mat=mat)
    c.walls(x, z0, z1, y0, .80, mat)
    with b.at(.25, y0 + .08, -2.0, R=rotZ(PI / 2)): wheel(b, .25, .14, 'steel', seg=16)


# ------------------------------------------------------------------ damage
def dents(v):
    """Displacement of the crashed shell: the passenger flank (-X) took the hit."""
    x, y, z = v[:, 0], v[:, 1], v[:, 2]
    d = np.zeros_like(v)
    flank = ss(-.55, -.85, x)
    def dent(zc, yc, rz, ry, k): return k * np.exp(-(((z - zc) / rz) ** 2 + ((y - yc) / ry) ** 2))
    push = (dent(-.05, .62, .55, .28, .11) + dent(-.85, .66, .3, .2, .07) + dent(.75, .6, .3, .22, .06) + dent(-1.9, .7, .25, .15, .04)) * flank
    crumple = noise3(v * [1, 1.3, .8], 3.2, 1)
    # sharp folds where the panel buckled
    fold = sum(k * np.exp(-np.abs((z - z0) + (y - .6) * sl) / .035) * np.exp(-((y - .62) / .25) ** 2) for z0, sl, k in ((-.3, .5, 1), (.15, -.4, .8), (.4, .7, .6), (-.8, -.3, .7)))
    amt = np.clip(push / .1, 0, 1.2)
    d[:, 0] += push * (1 + .35 * crumple) - .03 * fold * flank * np.clip(amt * 2, 0, 1)
    # lighter knocks on the driver's side and nose
    f2 = ss(.55, .85, x); p2 = (dent(1.95, .7, .25, .15, .035) + dent(-1.95, .72, .3, .15, .03)) * f2
    d[:, 0] -= p2 * (1 + .6 * crumple)
    nose = ss(2.0, 2.4, z) * ss(-.2, -.8, x); d[:, 2] -= .07 * nose * (1 + .4 * crumple)
    return d, np.clip(amt + p2 * 12 + nose * .8, 0, 1)


def damage(c, dl, dr, trunk):
    m, b, P = c.m, c.b, c.P

    def morph(v, n, g, p):
        if g == 'glass' or p.name in ('top', 'topdown'): return v * 0, n * 0
        d, a = dents(v)
        if p.name == 'bumper_f':  # one end hangs loose
            k = ss(.3, -.9, v[:, 0]); d = d + np.c_[k * 0, -.06 * k, .03 * k]
        if p.name == 'door_fr': d = d + np.c_[-.02 * ss(0, -.6, v[:, 2]), 0 * a, 0 * a]
        e = .03; J = np.stack([(dents(v + np.eye(3)[i] * e)[0] - d) / e for i in range(3)], 2)  # d(d_i)/d(x_j)
        n2 = nrm(n - np.einsum('nji,nj->ni', J, n))
        return d, n2 - n
    m.morphs['crash'] = morph
    for p in m.parts.values():
        for k in p.g.get('paint', []): k.c[:, 2] = dents(k.v)[1] * .75

    rng = random.Random(5)
    # ---- shredded by the tiger
    w = m.part('x_wreck', (0, 0, 0), 'body', noao=1)
    foam = M['foam']('#d9c48a'); hide = M['leather'](LEATHER)
    def gash(c0, R, L=.22, n=4):
        with w.at(c0, R=R):
            w.decal(rect('claws'), L, L, z=.004, mat=Mat('#ffffff', .9, g='decal'))
            for i in range(n):
                o = V(rng.uniform(-.3, .3) * L, rng.uniform(-.35, .35) * L, .01)
                w.m(foam); w.ball(o, rng.uniform(.012, .03), 7, (1, 1.5, .6))
                w.m(hide); a = rng.uniform(0, 6.28); tip = o + [math.cos(a) * .05, math.sin(a) * .05 - .03, .04]
                w.add([o + [.02, 0, 0], o - [.02, 0, 0], tip], [[0, 1, 2], [0, 2, 1]], n=[0, 0, 1])
    for x in (.38, -.38):
        R = rotX(-.24)
        gash(V(x + .05, .74, -.15 - .17 - .35 * .245 + .035), R, .3); gash(V(x - .1, .58, -.15 - .17 - .19 * .245 + .035), R @ rotZ(.6), .2, 3)
        gash(V(x, .428, -.02), rotX(-PI / 2) @ rotZ(rng.uniform(-1, 1)), .3)
        gash(V(x, .80, -.15 - .17 - .41 * .245 - .10), rotY(PI) @ rotX(.24), .32, 5)
    for x in (-.35, .1, .4):
        gash(V(x, .75, -1.0 - .17 - .33 * .224 + .035), rotX(-.22) @ rotZ(rng.uniform(-.8, .8)), .32, 5)
        gash(V(x, .458, -.88), rotX(-PI / 2) @ rotZ(rng.uniform(0, 3)), .3)
    for i in range(46):  # stuffing everywhere
        x, z = rng.uniform(-.65, .65), rng.uniform(-1.1, .5)
        onseat = (abs(abs(x) - .38) < .25 and -.25 < z < .2) or (z < -.65 and abs(x) < .6)
        y = (.44 if z > -.5 else .47) if onseat else .27
        if abs(x) < .12 and z > 0: y = .47
        w.m(foam if i % 4 else hide); w.ball((x, y, z), rng.uniform(.015, .045), 6, (1.2, .6, 1))
    for sd, dp in ((1, dl), (-1, dr)):
        q = m.part('x_wreck_' + dp.name, dp.pivot, dp.name, noao=1)
        sticker(q, 'claws', (sd * .757, .66, .05), .34, .34, (-sd, 0, 0), rough=.9)
    # torn headlining
    t = m.part('x_wreck_top', (0, 0, 0), 'top', noao=1)
    for i in range(7):
        x, z = rng.uniform(-.5, .5), rng.uniform(-1.2, -.1); y = c.C.yt + .02 - .03 * (x / .69) ** 2
        L = rng.uniform(.08, .2); wd = rng.uniform(.05, .12)
        G = np.array([[[x + (j / 3 - .5) * wd * (1 - k / 5), y - L * (k / 4) ** 1.5, z + k * .03 + .01 * math.sin(j * 2 + i)] for j in range(4)] for k in range(5)])
        t.grid(G, both=True, mat=M['cloth']('#8c867a'))
    # a gash through the canvas
    sticker(t, 'claws', (.25, c.C.yt + .052, -.6), .4, .4, (0, 1, 0), (0, 0, 1), rough=.9, col='#555555')

    # ---- crash extras
    k = m.part('x_crash', (0, 0, 0), 'body', noao=1)
    G = c.C.screen(True, 12, 5)[1:, 1:8] ; G = G + [0, .004, .006]
    r = rect('crack'); uu, vv = np.meshgrid(np.linspace(r[0], r[2], G.shape[1]), np.linspace(r[3], r[1], G.shape[0]))
    k.grid(G, out=(0, .5, 1), uv=np.stack([uu, vv], -1), mat=Mat('#ffffff', .3, g='decal'))
    draped(k, P, 'scrape', 'side', -1.25, -.66, .5, .78, sd=-1)
    draped(k, P, 'scrape', 'side', .64, 1.1, .62, .82, sd=-1)
    q = m.part('x_crash_door_fr', dr.pivot, 'door_fr', noao=1)
    draped(q, P, 'scrape', 'side', -.55, .55, .45, .8, sd=-1, n=10)
    # broken lamp
    z0 = P.z(.665, .70)
    with k.at(-.665, .78, z0 + .03): sticker(k, 'crack', (0, 0, 0), .16, .16, rough=.3)
