"""Descriptions of each vehicle."""
import math
import numpy as np
from fleet import *

WHITE2 = M['car2']


def shoulder(h0=.68, k=.008):
    def f(P, fx, h):
        s = ss(.8, 1, fx); d = (k * np.exp(-((h - h0) / .06) ** 2) - k * .7 * np.exp(-((h - h0 + .1) / .08) ** 2)) * s
        return np.stack([P[..., 0] + np.sign(P[..., 0]) * d, P[..., 1], P[..., 2]], -1)
    return f


# ------------------------------------------------------------------ full-size sedan shared by cruiser and taxi
def fullsize(**kw):
    D = dict(L=5.3, W=1.96, belt=.98, beltr=1.02, nose=.84, tail=.98, clr=.2, axles=(1.62, -1.30), wheel=(.345, .23),
             cab=(1.02, .38, -.82, -1.42, 1.52), doors=[('f', -.28, .98), ('r', -1.22, -.28)], lid=('boot', .70, -1.62, .72),
             seats=[(-.4, .5, .1), (.4, .5, .1), (-.4, .52, -.85), (.4, .52, -.85)], inside=(-1.36, 1.25), cpost=.16, tumble=.17,
             rplan=(.38, .3), rsh=.08, rnose=.12, rtail=.1, shape=shoulder(.7, .004), lean=([(0, -.04), (.4, 0), (1, -.14)], [(0, -.05), (.5, 0), (1, -.05)]),
             face=dict(y=.70, grille=(.36, .17), gtex='honey', lamp=(.42, 1.2, .15), iy=.40, iw=.5), rear=dict(y=.84, h=.16, x=.52),
             mould=(.52, TRIM), platey=(.40, .80), handle=TRIM, mirmat=TRIM, glassend=-1.12)
    D.update(kw); return D


def cruiser_extra(c):
    b, C, P, m = c.b, c.C, c.P, c.m; hero = c.hero
    # light bar of separate beacons
    y = float(C.roofy(0, -.2)); z = -.2
    b.m('black'); b.box((0, y + .035, z), (1.36, .035, .26), .012)
    for sd in (1, -1): b.box((sd * .6, y + .0, z), (.05, .06, .2), .01)
    pods = [(.58, '#c01810', SA), (.39, '#c8c8c8', SC), (.2, '#c01810', SA), (0, '#d08010', SD), (-.2, '#1838c0', SB), (-.39, '#c8c8c8', SC), (-.58, '#1838c0', SB)]
    for x, col, ch in pods:
        with b.at(x, y + .05, z):
            b.m('black'); b.lathe([(.085, 0), (.085, .025), (0, .025)], 14)
            b.lathe([(.08, .025), (.074, .07), (.06, .115), (.03, .125), (0, .125)], 14, mat=Mat(col, .12, .2, x=ch))
    # push bar
    zf = c.H.L + .1
    b.m('paint', '#151517', r=.5)
    for sd in (1, -1):
        b.box((sd * .36, .58, zf), (.06, .56, .08), .015); b.box((sd * .36, .40, zf - .15), (.05, .06, .3), .01)
        b.tube([(sd * .36, .72, zf), (sd * .7, .70, zf - .08), (sd * .86, .66, zf - .25)], .022, 8, smooth=3 if hero else 0)
    for yy in (.48, .74): b.box((0, yy, zf), (.72, .05, .05), .012)
    # spotlight and aerials
    b.m('chrome'); b.cyl((.86, 1.08, .78), (.86, 1.08, .9), .07, .075, 14); b.cyl((.80, 1.0, .8), (.86, 1.08, .84), .012, seg=6)
    with b.at(.86, 1.08, .905, R=rotX(PI / 2)): b.lathe([(.065, 0), (0, .01)], 14, mat=Mat('#d0d0c8', .1, .4, x=SC))
    b.m('black')
    for x, zz, h in ((.5, -2.2, .7), (-.3, -.7, .35)):
        y0 = P.y(abs(x), zz) if zz < -1.5 else y; b.cyl((x, y0, zz), (x, y0 + h, zz - .05), .006, .003, 5)
    # livery
    for sd, suf in ((1, 'l'), (-1, 'r')):
        f = c.doors['f' + suf] if hero else b; r = c.doors['r' + suf] if hero else b
        n = 8 if hero else 2
        draped(f, P, 'police', 'side', -.2, .9, .36, .58, sd, n, .006)
        draped(f, P, 'star', 'side', .22, .50, .60, .88, sd, 3, .006)
        draped(r, P, 'motto', 'side', -.95, -.36, .80, .855, sd, 4, .006)
        draped(b, P, '911w', 'side', -2.3, -2.06, .72, .88, sd, 2, .006)
        for part, d0, d1 in ((f, -.26, .96), (r, -.98, -.30)):
            Q = np.array([[P.on('side', (zz, yy), .005) for zz in np.linspace(d0, d1, 8)] for yy in (.585, .60)])
            part.grid(mx(Q, sd), out=(sd, 0, 0), mat=M['gloss']('#10162a'))
    tgt = c.lidp if hero else b
    sticker(tgt, 'police_w', (.42, .80, P.z(.42, .80, -1) - .02), .36, .075, (0, 0, -1))
    sticker(tgt, 'unit_s', (-.42, .80, P.z(.42, .80, -1) - .02), .2, .066, (0, 0, -1))
    sticker(b, 'unit', (0, y + .012, -.58), .5, .25, (0, 1, 0), (0, 0, 1))
    if hero:
        # partition: frame and mesh above the seat backs, leaving the middle open enough to see through
        zc = -.36; X = C.wb - .1
        b.m('black')
        for sd in (1, -1): b.beam((sd * X, .5, zc), (sd * (C.wt - .03), C.yt - .02, zc), .03, .03, .005)
        b.beam((-C.wt + .03, C.yt - .02, zc), (C.wt - .03, C.yt - .02, zc), .03, .03, .005); b.beam((-X, 1.02, zc), (X, 1.02, zc), .03, .03, .005)
        r = rect('cage')
        for x0 in (-.72, -.36, 0, .36):
            with b.at(x0 + .18, 1.22, zc):
                b.decal(r, .36, .38, mat=Mat('#ffffff', .5, .5, g='decal'))
                with b.at(ry=PI): b.decal(r, .36, .38, mat=Mat('#ffffff', .5, .5, g='decal'))
        # laptop on a mount
        b.m('black'); b.cyl((0, .55, .45), (0, .78, .42), .02, seg=8)
        with b.at(-.02, .80, .40, ry=PI - .5):
            b.box((0, 0, 0), (.32, .03, .24), .008)
            with b.at(0, .01, -.12, rx=-.25):
                b.box((0, .11, 0), (.32, .22, .02), .008); b.decal(rect('laptop'), .29, .19, y=.11, z=.012, mat=Mat('#ffffff', .2, g='decal', x=ALWAYS))
        b.box((0, .62, .55), (.2, .08, .16), .01)


def cruiser():
    return fullsize(paint='#0d0e11', paint2='#e8e8e4', metal=.3, metal2=.05, fixed=1, two=WHITE2, rim=dict(style='steel', cap='#17181a', rim=.6),
                    extra=cruiser_extra, siren=1.6, plate='plate2', seatcol='#3c3d40', crash=(-.3, -1, .07, .06), bright=TRIM, tint=.25)


def taxi_extra(c):
    b, C, P = c.b, c.C, c.P; y = float(C.roofy(0, 0))
    with b.at(0, y - .01, -.05):
        b.m('black'); b.box((0, .02, 0), (.7, .04, .26), .01)
        b.side([(-.12, .04), (.12, .04), (.07, .24), (-.07, .24)], -.32, .32, bev=.01, mat=Mat('#f0e0b0', .3, x=ALWAYS))
        for sg in (1, -1): sticker(b, 'taxi', (0, .14, sg * .1), .56, .17, (0, .25, sg), ch=SCREEN)
    for sd, suf in ((1, 'l'), (-1, 'r')):
        for dn, d0, d1 in (('f', -.26, .96), ('r', -1.0, -.30)):
            part = c.doors[dn + suf] if c.hero else b
            draped(part, P, 'checker', 'side', d0, d1, .70, .80, sd, 6 if c.hero else 2, .006)
        draped(c.doors['f' + suf] if c.hero else b, P, 'cabco', 'side', .05, .65, .40, .60, sd, 4 if c.hero else 2, .006)


def taxi():
    return fullsize(L=5.1, W=1.9, paint='#e0a81c', metal=.15, fixed=1, extra=taxi_extra, plate='plate5', axles=(1.55, -1.28), rim=dict(style='steel', cap='#8a8c90'),
                    doors=[('f', -.28, .98), ('r', -1.18, -.28)], seatcol='#55504a', q=.7)


# ------------------------------------------------------------------ others
def sedan():
    return dict(L=4.7, W=1.84, belt=.95, beltr=1.0, nose=.78, tail=.98, clr=.18, axles=(1.42, -1.36), wheel=(.33, .22), cab=(1.0, .25, -.85, -1.5, 1.47),
                doors=[('f', -.3, .95), ('r', -1.2, -.3)], seats=[(-.38, .5, 0), (.38, .5, 0), (-.38, .52, -.9), (.38, .52, -.9)], inside=(-1.4, 1.2), cpost=.2, drop=.03,
                rplan=(.45, .38), rnose=.16, shape=shoulder(.72, .005), face=dict(y=.66, grille=(.34, .13), gtex='slats', lamp=(.40, 1.2, .11), ly=.69, iy=.36),
                rear=dict(y=.86, h=.12, x=.5), platey=(.48, .80), rim=dict(style='alloy', spokes=5), paint='#7a1c1c', q=.7, lid=('boot', .66, -1.66, .74))


def luxury():
    return dict(L=5.4, W=1.98, belt=1.0, beltr=1.03, nose=.88, tail=1.0, clr=.2, axles=(1.68, -1.5), wheel=(.37, .25), cab=(.95, .25, -1.0, -1.6, 1.54),
                doors=[('f', -.35, .92), ('r', -1.35, -.35)], seats=[(-.4, .5, 0), (.4, .5, 0), (-.4, .52, -1.0), (.4, .52, -1.0)], inside=(-1.5, 1.2), cpost=.18,
                rplan=(.35, .3), rsh=.07, rnose=.1, shape=shoulder(.75, .005), lean=([(0, -.03), (.5, 0), (1, -.08)], [(0, -.05), (.5, 0), (1, -.04)]),
                face=dict(y=.72, grille=(.36, .24), gtex='mesh', gr=.02, lamp=(.42, 1.2, .12), ly=.76, iy=.38), rear=dict(y=.88, h=.1, x=.4),
                platey=(.50, .80), rim=dict(style='twin', spokes=7, rim=.7), paint='#14181e', paints=['#14181e', '#0c0c0e', '#b8bcc0', '#e8e8e6', '#3a1014', '#1c2a3a'],
                metal=.6, rough=.3, wtrim=M['chrome'], handle=M['chrome'], seatcol='#b89a78', seatmat='leather', inner='#4a3a2e', cardtrim=M['varnish']('#4a2a18'), privacy=1, q=.75,
                lid=('boot', .72, -1.75, .76))


def hybrid():
    return dict(L=4.45, W=1.76, belt=.98, beltr=1.06, nose=.74, tail=1.02, clr=.18, axles=(1.38, -1.32), wheel=(.32, .2), cab=(1.25, .2, -1.0, -2.02, 1.52),
                top=[(-2.225, 1.02), (-2.0, 1.06), (1.25, .98), (1.8, .88), (2.225, .74)],
                doors=[('f', -.3, 1.0), ('r', -1.2, -.3)], seats=[(-.38, .5, 0), (.38, .5, 0), (-.38, .52, -.9), (.38, .52, -.9)], inside=(-1.9, 1.3), cpost=.3, drop=.04,
                bposts=[-.3, -1.25], rplan=(.45, .3), rnose=.18, rtail=.08, lean=([(0, -.02), (.4, 0), (1, -.2)], [(0, -.08), (.5, 0), (1, -.05)]),
                face=dict(y=.62, grille=(.25, .06), gy=.66, lamp=(.36, 1.2, .12), ly=.68, iy=.38, iw=.5), rear=dict(y=.92, h=.2, x=.62),
                platey=(.52, .72), rim=dict(style='alloy', spokes=5, cap='#c0c4c8'), paint='#7f98a8', paints=['#7f98a8', '#c8ccd0', '#e8e8e8', '#8a2a24', '#5a6a50'],
                lid=('hatch', .62, 0, .62), shelf=False, q=.7)


def suv_extra(c):
    b, C, P = c.b, c.C, c.P
    for sd in (1, -1):
        b.m('black'); b.box((sd * .98, .30, .1), (.14, .04, 1.9), .015)
        y = C.yt + .03; b.m('chrome' if c.hero else 'black'); b.tube([(sd * .62, y - .03, .5), (sd * .62, y + .03, .4), (sd * .62, y + .03, -1.9), (sd * .62, y - .03, -2.0)], .018, 6)
    if c.hero:
        for i in range(4):
            y = .80 + i * .075; Q = [(x, y, P.z(max(abs(x), .002), y) + .015) for x in np.linspace(-.5, .5, 9)]; b.tube(Q, .014, 6, mat=M['chrome'])


def suv():
    return dict(L=5.1, W=2.04, belt=1.24, beltr=1.27, nose=1.14, tail=1.24, clr=.3, axles=(1.58, -1.42), wheel=(.41, .28), cab=(1.25, .62, -2.25, -2.45, 1.92),
                top=[(-2.55, 1.24), (-2.3, 1.27), (1.25, 1.24), (2.2, 1.2), (2.55, 1.14)], bot=[(-2.55, .45), (-2.1, .33), (2.1, .32), (2.55, .4)],
                doors=[('f', -.15, 1.12), ('r', -1.12, -.15)], bposts=[-.15, -1.2], seats=[(-.42, .75, .3), (.42, .75, .3), (-.42, .78, -.7), (.42, .78, -.7)], inside=(-2.35, 1.4),
                floor=.48, cpost=.1, tumble=.12, wbow=.1, rbow=.04, rplan=(.3, .2), rsh=.08, rnose=.1, rtail=.08, shape=shoulder(.7, .006),
                prof=[(0, .06), (.15, .02), (.5, 0), (.8, .01), (1, .05)], lean=([(0, -.05), (.5, 0), (1, -.08)], [(0, -.03), (1, -.02)]),
                face=dict(y=.92, grille=(.52, .3), gtex='honey', gr=.022, lamp=(.58, 1.3, .2), ly=.98, iy=.52, iw=.55), rear=dict(y=1.02, h=.4, x=.84),
                platey=(.66, .78), rim=dict(style='twin', spokes=6, rim=.68, cap='#3a3c40'), paint='#0e0f11', metal=.4, rough=.3, fixed=1, privacy=1, tint=.4,
                lid=('hatch', .78, 0, .66), shelf=False, seatcol='#2a2624', seatmat='leather', inner='#222224', handle=M['chrome'], wtrim=M['chrome'], mirsize=(.22, .16, .12),
                extra=suv_extra, crash=(1.6, 1, .06, .1), doory=.42)


def limo_extra(c):
    for sd in (1, -1):
        Q = np.array([c.P.on('side', (z, .62), .004) for z in np.linspace(-2.4, 2.6, 12)]); c.b.tube(mx(Q, sd), .012, 5, mat=M['chrome'])


def limo():
    return dict(L=8.5, W=2.0, belt=1.0, beltr=1.02, nose=.86, tail=1.0, clr=.2, axles=(3.2, -2.95), wheel=(.36, .25), cab=(3.05, 2.4, -2.75, -3.25, 1.56),
                top=[(-4.25, 1.0), (-3.9, 1.02), (3.05, 1.0), (3.9, .93), (4.25, .86)], wid=[(-4.25, .94), (-3.4, 1), (3.4, 1), (4.25, .94)],
                doors=[('f', 1.85, 3.0), ('r', -2.6, -1.5)], bposts=[1.85, .6, -.5, -1.5], bw=.06, seats=[(-.4, .5, 2.2), (.4, .5, 2.2)], inside=(1.6, 3.2), shelf=False,
                cpost=.2, rplan=(.38, .32), face=dict(y=.72, grille=(.38, .2), gtex='slats', gr=.02, lamp=(.44, 1.2, .14)), rear=dict(y=.86, h=.14, x=.5),
                platey=(.42, .78), rim=dict(style='chrome', spokes=7), paint='#f0f0ec', paints=['#f0f0ec', '#0e0e10', '#0e0e10', '#e8e4dc'], fixed=0, privacy=1, wtrim=M['chrome'],
                handle=M['chrome'], extra=limo_extra, n=16, q=.7, seatcol='#222222', seatmat='leather')


def pickup_pre(c):
    b = c.b; x, z0, z1, y0 = .86, -2.68, -.62, .78
    c.skin = c.skin.drop(lambda k: I(box2(k.x, k.z, -1, x, z0, z1, .04), c.H.H * .7 - k.b[:, 1]))
    liner = M['plastic']('#232325', r=.8)
    c.tub(x, z0, z1, y0, 1.2, liner, liner); c.walls(x, z0, z1, y0, 1.2, liner)
    for sd in (1, -1):
        b.m(liner); b.box((sd * .76, y0 + .1, -1.75), (.22, .24, .9), .06)
        b.m(TRIM); b.box((sd * .93, 1.215, (z0 + z1) / 2), (.1, .03, z1 - z0 + .1), .01)
    if c.hero:
        for i in range(9): b.m(liner); b.box(((i - 4) * .14, y0 + .008, (z0 + z1) / 2), (.05, .016, z1 - z0 - .1), 0)
    c.seam([(-.52, .48), (-.52, 1.15)], n=6, w=.008)


def pickup_extra(c):
    band(c, .42, .62, c.H.L - .25, -1, M['chrome'], .03)
    band(c, .40, .58, c.H.L - .35, 1, M['chrome'], .02)
    c.b.m(TRIM); c.b.box((0, 1.08, -c.H.L - .005), (.2, .05, .03), .01)


def pickup():
    return dict(L=5.6, W=2.0, belt=1.22, beltr=1.22, nose=1.14, tail=1.2, clr=.36, axles=(1.85, -1.75), wheel=(.41, .28), cab=(1.35, .8, -.38, -.45, 1.92),
                top=[(-2.8, 1.2), (-2.6, 1.21), (1.35, 1.22), (2.5, 1.19), (2.8, 1.14)], bot=[(-2.8, .55), (-2.4, .42), (2.4, .4), (2.8, .45)], crown=.01,
                doors=[('f', -.3, 1.3)], bposts=[], seats=[(-.42, .8, .5), (.42, .8, .5)], inside=(-.36, 1.5), floor=.55, shelf=False, cpost=.1, tumble=.12, wbow=.08, rbow=.02,
                rplan=(.25, .1), rsh=.06, rnose=.08, rtail=.04, bow=(.06, .01), lean=([(0, -.03), (1, -.06)], 0), prof=[(0, .05), (.2, .01), (.6, 0), (1, .04)],
                face=dict(y=.95, grille=(.5, .3), gtex='slats', gr=.025, lamp=(.56, 1.3, .2), ly=1.0, intake=False), rear=dict(y=.98, h=.36, x=.86),
                platey=(.5, .52), rim=dict(style='alloy', spokes=6), paint='#2c4a6a', paints=['#2c4a6a', '#8a1c18', '#e0e0dc', '#6a6e72', '#1a1a1c', '#a89878'],
                pre=pickup_pre, extra=pickup_extra, skip=('hood',), q=.7, mirsize=(.2, .2, .1), mirmat=TRIM, doory=.5)


def van_dlo(C):
    return lambda k: I(k.z - (C.zat(True, k.y) - .04), .62 - k.z, k.y - (C.yt - .1), 1.24 - k.y)


def van_extra(c):
    b, C, P = c.b, c.C, c.P; n = 8 if c.hero else 3
    def livery(part, sd, u0, u1, k):
        # livery on the flat of the cargo side
        r = rect('van'); U_, W_ = np.meshgrid(np.linspace(u0, u1, k + 1), np.linspace(0, 1, 5))
        z = lerp(.2, -2.0, U_) if sd > 0 else lerp(-2.0, .2, U_); y = lerp(1.24, 1.98, W_)
        part.grid(mx(C.sidep(z, y, .012), sd), out=(sd, 0, 0), uv=np.stack([lerp(r[0], r[2], U_), lerp(r[3], r[1], W_)], -1), mat=Mat('#ffffff', .4, g='decal'))
    def rub(part, sd, z0, z1):
        Q = np.array([[P.on('side', (zz, yy), .008) for zz in np.linspace(z0, z1, 6)] for yy in (.62, .70)]); part.grid(mx(Q, sd), out=(sd, 0, 0), mat=TRIM)
    livery(b, 1, 0, 1, n); rub(b, 1, -1.15, 1.45)
    if c.hero:
        z0, z1 = c.slidez; dp = c.doors['rr']; u = (z0 + 2.0) / 2.2
        livery(b, -1, 0, u - .004, 4); livery(dp, -1, u + .004, 1, 6)
        rub(dp, -1, z0 + .02, z1 - .02); rub(b, -1, z1 + .02, .54); rub(c.doors['fr'], -1, .57, 1.45)
        h = P.side(z1 - .15, 1.1); dp.box(mx(h, -1) - [.01, 0, 0], (.03, .16, .03), .01, mat=TRIM)
        # step and rail
        b.m(TRIM); b.box((-.95, .5, (z0 + z1) / 2), (.12, .05, z1 - z0), .01)
        b.tube(mx(C.sidep(np.linspace(-2.3, z0, 5), np.full(5, 1.22), .006), -1), .012, 5)
        c.seam([(.5, .5), (.5, 1.15)], n=5); c.seam([(-.7, .5), (-.7, 1.15)], n=5)
    else: livery(b, -1, 0, 1, n); rub(b, -1, -1.15, 1.45)
    band(c, .36, .56, c.H.L - .3, -1, TRIM, .03); band(c, .34, .54, c.H.L - .4, 1, TRIM, .02)
    # rear doors
    for sd in (1, -1):
        part = c.m.part('gate_' + ('l' if sd > 0 else 'r'), (sd * .8, 1.2, -c.H.L - .01), 'body', open=-sd * 1.7, axis='y') if c.hero else b
        zz = -c.H.L - .012
        G = np.array([[[sd * xx, yy, zz if yy < 1.2 else min(zz, float(C.zat(False, yy)) - .05)] for xx in np.linspace(.01, .8, 4)] for yy in (.6, .9, 1.19, 1.25, 1.6, 1.98)])
        G[..., 0] = np.clip(G[..., 0], -1, 1) * np.where(G[..., 1] > 1.2, .97, 1)
        S = sheet(G, (0, 0, -1)); S.put(part, M['car']); S.rim(part, .04, M['car']); S.moved(-.04).flipped().put(part, M['matte']('#8a8a88'))
        part.quad(*[(sd * a, yv, min(zz, float(C.zat(False, yv)) - .05) - .006) for a, yv in (((.12, 1.5), (.68, 1.5), (.68, 1.88), (.12, 1.88)) if sd < 0 else ((.68, 1.5), (.12, 1.5), (.12, 1.88), (.68, 1.88)))], mat=Mat('#141a1e', .08, .6))
        if sd < 0: sticker(part, 'van_rear', (-.42, 1.0, zz - .004), .6, .3, (0, 0, -1))
        else: plate(part, 'plate3', (.42, .85, zz - .012), (0, 0, -1))
        part.m(TRIM); part.box((sd * .08, 1.1, zz - .01), (.03, .16, .03), .01)
    if c.hero:
        # garment bags on a rail inside
        b.m('chrome'); b.cyl((.45, 1.95, -2.3), (.45, 1.95, .3), .015, seg=8)
        for i in range(10):
            z = -2.15 + i * .25; b.m('cloth', ['#1c1c22', '#2a2c34', '#e8e4dc', '#3a2a30'][i % 4]); b.pillow((.45, 1.42, z), (.55, .95, .07), n=5, e=.3)
            b.m('chrome'); b.cyl((.45, 1.88, z), (.45, 1.95, z), .005, seg=4)


def van_pre(c):
    if c.hero:
        c.skin = c.skin.drop(lambda k: I(k.x - .78, .58 - k.y, k.z + c.H.L - .2))
        z0, z1 = c.slidez = c.D['slide']
        c.slider(lambda k: box2(k.z, k.y, z0, z1, .53, 3, .04), -1.3)
        c.slidef = lambda k: box2(k.z, k.y, z0, z1, 0, 2.02, .04)


def van():
    return dict(L=5.2, W=2.0, belt=1.2, beltr=1.2, nose=1.0, tail=1.2, clr=.26, axles=(1.85, -1.6), wheel=(.36, .24), cab=(1.95, 1.35, -2.5, -2.56, 2.14),
                top=[(-2.6, 1.2), (1.95, 1.2), (2.35, 1.1), (2.6, 1.0)], bot=[(-2.6, .4), (-2.2, .3), (2.2, .3), (2.6, .36)], wid=[(-2.6, .98), (-2, 1), (2, 1), (2.6, .95)],
                doors=[('f', .55, 1.62)], bposts=[], dlo=van_dlo, seats=[(-.45, .8, 1.0), (.45, .8, 1.0)], inside=(-2.5, 2.1), floor=.52, shelf=False, norear=1,
                wb=.95, wt=.86, tumble=.09, wbow=.1, rbow=.0, drop=0, crown=.0, rplan=(.35, .12), rsh=.05, rnose=.14, rtail=.05, bow=(.08, 0),
                prof=[(0, .05), (.15, .01), (.6, 0), (1, .03)], lean=([(0, -.03), (.5, 0), (1, -.15)], 0),
                face=dict(y=.86, grille=(.4, .2), gtex='slats', lamp=(.46, 1.3, .17), ly=.88, iy=.64, iw=.4), rear=dict(y=.95, h=.4, x=.84), bright=TRIM,
                plate='plate3', platey=(.45, 0), rim=dict(style='steel', cap='#9a9c9e'), paint='#ecebe6', metal=.05, fixed=1, pre=van_pre, extra=van_extra, slide=(-1.14, .2),
                handle=TRIM, mirmat=TRIM, mirsize=(.16, .24, .1), skip=('hood',), doory=.45, inner='#55565a', lining='#b0b0ac')


def truck(lite):
    import truck as T; return T.build(lite)


ALL = {f.__name__: (lambda lite, f=f: generic(f.__name__, f(), lite)) for f in (cruiser, suv, van, taxi, sedan, luxury, hybrid, limo, pickup)}
ALL['truck'] = truck
