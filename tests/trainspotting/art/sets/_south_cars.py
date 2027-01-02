"""Vehicles modelled for the southern acts. Nose points +Z."""
from _south import *
import vehicles as VH


def wheels(m, pts, r=.32, w=.2, seg=16):
    wm = Mesh(); VH.wheel(wm, r, w, seg)
    for p in pts:
        with m.at(*p): m.merge(wm)


def cab(m, paint='#0c0d10', lit=True):
    """A London-style black cab."""
    body, wp = VH.car(L=4.6, W=1.76, H=1.78, belt=1.0, clear=.24, hood=1.25, boot=.45, rake=.35, rear=.3, paint=paint, wr=.33, boxy=.55, chrome=True, seg=24)
    m.merge(body)
    with fine(m):
        # roof sign
        m.m('glow' if lit else 'gloss', '#e89020' if lit else '#c88020'); R(m, 0, 1.8, .55, .5, .15, .16, .03)
        text(m, 'TAXI', 0, 1.875, .635, .09, .42, 'matte', '#1a1008', bold=.04)
        # tall grille and round lamps
        m.m('chrome', '#c8c8c8'); R(m, 0, .5, 2.29, .5, .42, .06, .03); m.m('matte', '#111111')
        for i in range(7): x = -.18 + i * .06; m.box(x - .012, .55, 2.32, x + .012, .87, 2.325, bev=-1)
        for sx in (-1, 1):
            with m.at(sx * .58, .82, 2.26, rx=H90):
                m.m('chrome', '#c8c8c8'); m.cyl(0, 0, 0, .11, .06, 14); m.m('glow' if lit else 'gloss', '#fff0d0'); m.cyl(0, .06, 0, .09, .01, 14)
            m.m('carpaint', paint); m.ball(sx * .78, .62, 1.45, .3, 12, sx=.45, sz=1.7, sy=.8); m.ball(sx * .8, .62, -1.35, .3, 12, sx=.4, sz=1.7, sy=.8)
            m.m('rubber', '#151515'); m.box(sx * .86 - .05, .3, -.9, sx * .86 + .05, .34, 1.0)
            if lit: m.m('glow', '#c01008'); B(m, sx * .7, .75, -2.3, .12, .2, .03)
            m.m('gloss', '#e8e0c0'); m.box(sx * .885 - .004, .62, -.2, sx * .885 + .004, .78, .1, bev=-1)


def ambulance(m):
    body, wp = VH.car(L=5.4, W=2.05, H=2.5, belt=1.15, clear=.28, hood=.75, boot=.06, rake=.5, rear=.05, paint='#e8e8e4', wr=.36, boxy=.9, van=True, seg=22)
    m.merge(body)
    with fine(m):
        for sx in (-1, 1):
            m.m('gloss', '#e85a10'); m.box(sx * 1.03 - .012, .85, -2.6, sx * 1.03 + .012, 1.08, 2.3, bev=-1)
            with m.at(sx * .95, 0, -.9, ry=sx * H90): text(m, 'AMBULANCE', 0, 1.75, .03, .26, 2.6, 'matte', '#c01818', bold=.04)
            m.m('glow', '#2040ff'); m.cyl(sx * .7, 2.5, 1.2, .1, .16, 10, .08); m.cyl(sx * .8, 2.5, -2.5, .09, .14, 10, .07)
            m.m('glow', '#fff0d0'); B(m, sx * .7, .85, 2.71, .3, .14, .03); m.m('glow', '#c01008'); B(m, sx * .9, .9, -2.71, .12, .3, .03)
        m.m('gloss', '#e85a10'); m.box(-.95, .85, -2.72, .95, 1.08, -2.69, bev=-1)


def police(m):
    body, wp = VH.car(L=4.5, W=1.78, H=1.42, paint='#ececec', hood=1.3, boot=.9, boxy=.5, seg=22)
    m.merge(body)
    with fine(m):
        m.m('gloss', '#e85a10'); m.box(-.9, .62, -2.0, .9, .76, 2.0, bev=-1)
        m.m('glow', '#2040ff'); R(m, 0, 1.45, -.1, 1.0, .12, .25, .03)


def bus(m, open_top=False):
    """A red double-decker."""
    L, Wd, H = 8.6, 2.44, 4.3; hl, hw = L / 2, Wd / 2; red = '#b8141a'
    with fine(m):
        top = 2.75 if open_top else H
        m.m('carpaint', red)
        R(m, 0, .35, -.5, Wd, top - .35 if open_top else 3.95, L - 1.0, .12, 2)
        # bonnet and half cab
        R(m, .25, .45, hl - .6, 1.5, .95, 1.2, .15, 2); R(m, -.75, .45, hl - .55, .9, 2.0, 1.1, .1, 2)
        m.m('chrome', '#c0c0c0'); R(m, .25, .6, hl, .9, .7, .05, .03); m.m('matte', '#151515'); Q(m, -.12, .68, .62, 1.22, hl + .03)
        m.m('matte', '#e8dcc0')
        for y in (1.25, 2.55): m.box(-hw - .008, y, -hl + .1, hw + .008, y + .12, hl - 1.1, bev=-1)
        m.m('window', '#1c2228')
        for i in range(5):
            z = -hl + .5 + i * 1.45
            for sx in (-1, 1):
                for y in ((1.42,) if open_top else (1.42, 2.85)):
                    if y < 2 and i == 0 and sx > 0: continue
                    m.box(sx * hw - .01, y, z, sx * hw + .01, y + .8, z + 1.2, bev=-1)
        m.box(-.7, 1.5, hl - .01, -1.1, 2.3, hl + .01, bev=-1)
        if open_top:
            m.m('matte', '#2a2a2a'); F(m, -hw + .1, -hl + .1, hw - .1, hl - 1.1, top + .005)
            m.m('chrome', '#c0c0c0')
            for sx in (-1, 1): m.rod((sx * (hw - .05), top + .5, -hl + .1), (sx * (hw - .05), top + .5, hl - 1.1), .025, 6)
            m.rod((-hw + .05, top + .5, -hl + .1), (hw - .05, top + .5, -hl + .1), .025, 6); m.rod((-hw + .05, top + .5, hl - 1.1), (hw - .05, top + .5, hl - 1.1), .025, 6)
            for z in np.arange(-hl + .1, hl - 1, 1.5):
                for sx in (-1, 1): m.rod((sx * (hw - .05), top, z), (sx * (hw - .05), top + .5, z), .02, 5)
            m.m('vinyl', '#3a4a7a')
            for z in np.arange(-hl + .6, hl - 1.4, .85):
                for sx in (-.6, .6): B(m, sx, top, z, .9, .55, .12)
            for sx in (-1, 1):
                with m.at(sx * (hw + .012), 0, -.5, ry=sx * H90): text(m, 'CITY SIGHTSEEING TOUR', 0, 2.4, 0, .2, 6.5, 'matte', '#f8f0d8', bold=.04)
        else:
            m.m('window', '#1c2228'); m.box(-1.0, 2.85, hl - 1.01, 1.0, 3.65, hl - .99, bev=-1); m.box(-.9, 2.85, -hl - .01, .9, 3.65, -hl + .01, bev=-1); m.box(-.9, 1.42, -hl - .01, .3, 2.2, -hl + .01, bev=-1)
            m.m('matte', '#111111'); m.box(-.8, 3.75, hl - 1.01, .8, 4.1, hl - .98, bev=-1); text(m, '15  TOWER HILL', 0, 3.92, hl - .975, .17, 1.5, 'glow', '#c8b890', bold=.03)
            for sx in (-1, 1):
                with m.at(sx * (hw + .012), 0, -.5, ry=sx * H90):
                    m.m('matte', '#f0e8d0'); Q(m, -2.6, 2.28, 2.6, 2.52); text(m, 'LONDON GENERAL', 0, 2.4, .004, .15, 4.5, 'matte', '#1c2a6a', bold=.04)
        # open platform at the back
        m.m('matte', '#151515'); m.box(hw - .005, .4, -hl + .15, hw + .012, 2.3, -hl + 1.3, bev=-1); m.m('chrome', '#d0d0d0'); m.rod((hw + .03, .5, -hl + .7), (hw + .03, 2.3, -hl + .7), .02, 6)
        for sx in (-1, 1):
            m.m('glow', '#a89880'); B(m, sx * .8 if sx < 0 else .85, .8, hl + .01, .2, .16, .03); m.m('glow', '#a01008'); B(m, sx * 1.0, .8, -hl - .01, .14, .2, .03)
        m.m('matte', '#111111'); m.box(-1, .25, -hl + .3, 1, .4, hl - .3)
    wheels(m, [(sx * 1.05, .5, z) for z in (2.9, -2.2) for sx in (-1, 1)], .5, .3, 14)


def lorry(m, c='#d8d8d0', cabc='#2a5a9a'):
    with fine(m):
        m.m('carpaint', cabc); R(m, 0, .6, 3.2, 2.4, 2.3, 1.9, .12, 2)
        m.m('window', '#1c2228'); m.box(-1.05, 1.8, 4.14, 1.05, 2.6, 4.16, bev=-1); m.box(-1.21, 1.8, 3.2, 1.21, 2.5, 4.0, bev=-1)
        m.m('paint', c); R(m, 0, 1.0, -1.0, 2.5, 2.7, 6.2, .04); m.m('paint', cabc); m.box(-1.26, 1.3, -4.0, 1.26, 1.6, 2.0, bev=-1)
        for sx in (-1, 1):
            with m.at(sx * 1.262, 0, -1.0, ry=sx * H90): text(m, 'NORTHWAY HAULAGE', 0, 2.6, 0, .45, 5.4, 'matte', cabc, bold=.04)
            m.m('glow', '#a89880'); B(m, sx * .9, .8, 4.16, .3, .16, .03); m.m('glow', '#a01008'); B(m, sx * 1.0, .8, -4.12, .2, .14, .03)
        m.m('matte', '#151515'); m.box(-.9, .5, -4, .9, 1.0, 4); m.box(-.7, 1.1, 4.14, .7, 1.6, 4.17, bev=-1)
    wheels(m, [(sx * 1.05, .5, z) for z in (3.0, -2.6) for sx in (-1, 1)], .5, .3, 12)
