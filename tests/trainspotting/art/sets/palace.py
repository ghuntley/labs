"""The lavatory of Renton's dreams: white marble, gold taps, a throne on a dais."""
from _north import *

GOLD = ('gold', '#e0b040')


def build():
    Wd, Dp, H = 9, 12, 5.5
    ops = {'n': [gw(4.5, 2.2, 3.2, 1.8)], 'e': [gw(3.5, 1.6, 3, 1.6), gw(8.5, 1.6, 3, 1.6)], 'w': [gw(3.5, 1.6, 3, 1.6), gw(8.5, 1.6, 3, 1.6)]}
    s = interior('palace', Wd, Dp, H, ('marble', '#f0ece4'), ('checker', None), ops, 'park', neglect=0, ceil=('plaster', '#f4f0e8'), skirt='#e8e0d0', light=2.0, rng=14, seed=59)
    s.meta['wear'] = 0
    for k in 'nsew':
        L = s.R_.len(k)
        with s.R_.side(k):
            s.m(*GOLD); s.box(0, H - .3, 0, L, H - .22, .06, skip='b'); s.box(0, 1.2, 0, L, 1.26, .04, skip='b')
    for x in (-3.2, 3.2):
        for z in (-4, 0, 4):
            column(s, x, z, H, .28, ('marble', '#f4f0ea')); s.m(*GOLD); s.cyl(x, H - .5, z, .36, .12, 16); s.cyl(x, .3, z, .36, .08, 16); s.post(x, z, .35)
    # red carpet to the dais
    s.m('redcarpet'); ground(s, -.9, -3, .9, 6, .012, sub=.6)
    s.m(*GOLD)
    for k in (-.9, .9): s.box(k - .03, 0, -3, k + .03, .02, 6, bev=-1)
    for i in range(3):
        s.m('marble', '#f4f0ea'); s.box(-2 + i * .3, 0, -6, 2 - i * .3, .18 * (i + 1), -3 - i * .3, skip='bd')
        s.m(*GOLD); s.box(-2 + i * .3, .18 * (i + 1) - .02, -3 - i * .3, 2 - i * .3, .18 * (i + 1) + .005, -2.99 - i * .3, bev=-1)
    s.floor(-2, -6, 2, -3, .5)
    with s.at(0, .54, -4.6, sc=1.5):
        wc(s, '#faf8f4', '#4a1a10', True, '#a8d0f0')
        s.m(*GOLD); s.tube([(0, 1.75, -.25), (0, .3, -.25), (0, .25, -.15)], .024, 8); s.cbox(0, 2.01, -.22, .5, .03, .24); s.ball(0, 2.1, -.22, .05, 10)
        s.rod((.18, 1.85, -.12), (.18, 1.15, -.12), .008, 5); s.ball(.18, 1.1, -.12, .03, 8)
    # velvet canopy
    with s.at(0, 0, -6):
        for k in (-1, 1): drape(s, k * 1.6 - .5, k * 1.6 + .5, .5, 4.6, '#8a1020', 'velvet', .5, depth=.08)
        drape(s, -2.1, 2.1, 4.3, 4.9, '#8a1020', 'velvet', .55, depth=.06)
        s.m(*GOLD); s.box(-2.2, 4.9, .4, 2.2, 5.05, .65)
    # basins with gold taps down both sides
    for side in 'ew':
        for c in (-4.6, 0, 4.6):
            with wallat(s, side, c):
                s.m('marble', '#f4f0ea'); s.box(-.8, 0, 0, .8, .85, .6, skip='bd'); s.m('marble', '#ffffff'); s.box(-.82, .82, 0, .82, .87, .62, skip='b'); s.m(*GOLD); s.box(-.83, .83, .6, .83, .86, .63, bev=-1)
                s.m('ceramic', '#ffffff'); s.lathe([(.2, .87), (.28, .98), (.25, .98), (.15, .9), (0, .89)], 20, 0, 0, .33)
                s.m(*GOLD); s.tube([(0, .87, .08), (0, 1.15, .08), (0, 1.22, .16), (0, 1.12, .26)], .02, 8)
                for k in (-.14, .14): s.cyl(k, .87, .1, .025, .1, 8); s.cbox(k, .97, .1, .1, .02, .02, bev=-1); s.cbox(k, .97, .1, .02, .02, .1, bev=-1)
                mirror(s, 0, 1.9, .9, 1.2, GOLD)
                for i in range(3): s.m('fleece', '#fafafa'); rc(s, .55, .87 + i * .07, .3, .3, .07, .25, .03, 2)
                s.solid(-.8, 0, .8, .6, 1)
    for x, z in ((-2.4, -5.4), (2.4, -5.4), (-2.4, 5.4), (2.4, 5.4)):
        with s.at(x, 0, z): plant(s, 2.0, '#2a6a3a', '#e0b040')
    # chandeliers
    for z in (-1.5, 2.5):
        s.m(*GOLD); s.rod((0, 4.0, z), (0, H, z), .02, 6); hoop(s, 0, 4.0, z, .7, .03, 24); hoop(s, 0, 4.3, z, .4, .025, 18)
        for i in range(10):
            a = i / 10 * 2 * PI; x, zz = math.cos(a) * .7, z + math.sin(a) * .7
            s.m(*GOLD); s.rod((0, 4.1, z), (x, 4.0, zz), .012, 4); s.m('glow', '#c8a060'); s.ball(x, 4.1, zz, .05, 8, sy=1.4)
            s.m('clear'); s.ball(x, 3.85, zz, .04, 6, sy=1.8)
        s.light(0, 3.8, z, '#ffe8c0', 1.6, 12)
    s.light(0, 3, -3, '#fff0d8', 1.5, 8); s.effect('shaft', 0, 4.2, -5.8, d=[0, -.7, .7], len=6, w=1.6, i=.12, c='#fff0c8'); s.effect('motes', 0, 0, -2, r=4)
    A(s, 'start', 0, 4.5, ry=PI); A(s, 'door', 0, 5.2, ry=S_); A(s, 'mid', -.6, 1, ry=E); A(s, 'mid2', .6, 1, ry=W_)
    A(s, 'flunky', 1.6, -2.4, 0, 2); A(s, 'throne', 0, -2.6, ry=PI)
    for i in range(4): A(s, f'q{i}', -2.3 - (i % 2) * .5, -1.8 + i * .9, 1, 1)
    return s
