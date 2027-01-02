"""Fittings for pubs, clubs and halls in the southern acts."""
from _south import *


def counter(s, L, front=('wood', '#5a3018'), top=('wood', '#3a1e10'), h=1.08, d=.6, taps=4, rail=True, seed=0, glasses=True):
    """A bar counter from x=0 to L, customers at +Z."""
    r = random.Random(seed)
    with fine(s):
        M(s, front); s.box(0, 0, -d, L, h - .05, -.05, skip='d')
        n = max(1, int(L / .8)); w = L / n
        for i in range(n): s.box(i * w + .08, .2, -.05, (i + 1) * w - .08, h - .18, -.03, skip='b')
        M(s, top); s.box(-.05, h - .05, -d - .02, L + .05, h, .08, bev=.012)
        if rail:
            s.m('gold', '#b08a40'); s.rod((0, .22, .12), (L, .22, .12), .025, 8)
            for x in np.arange(.3, L, 1.5): s.rod((x, .22, -.05), (x, .22, .12), .015, 5)
        for i in range(taps):
            x = L * (.25 + .5 * i / max(1, taps - 1)) if taps > 1 else L / 2
            s.m('chrome', '#c0c0c0'); s.cyl(x, h, -.4, .03, .3, 8); s.rod((x, h + .25, -.4), (x, h + .22, -.28), .012, 5)
            s.m('gloss', r.choice(('#1a1a1a', '#8a1a1a', '#1a5a2a', '#c8a040', '#e8e0c8'))); s.lathe([(0, 0), (.02, 0), (.035, .1), (.02, .2), (0, .21)], 8, x, h + .3, -.4)
        if glasses:
            for i in range(int(L / 1.2)): pint_(s, r.uniform(.3, L - .3), h, -.12, r.choice((0, .4, 1, 1)))
    solid(s, 0, -d, L, 0, h)


def gantry(s, L, wood=('wood', '#4a2614'), h=2.5, seed=0, glow='#a06a30', optics=True):
    """Back bar against the wall from x=0 to L."""
    r = random.Random(seed)
    with fine(s, 0):
        M(s, wood); s.box(0, 0, 0, L, .95, .5, skip='bd'); s.box(-.05, h, 0, L + .05, h + .2, .35, skip='b')
        n = max(1, round(L / 1.6)); w = L / n
        for i in range(n + 1): M(s, wood); s.box(i * w - .05, .95, 0, i * w + .05, h, .3, skip='b')
        for i in range(n):
            x0, x1 = i * w + .05, (i + 1) * w - .05
            glassmirror(s, x0, .95, x1, h, .02)
            if glow: s.m('glow', glow); Q(s, x0, h - .06, x1, h - .02, .25)
            for j, y in enumerate((1.25, 1.7, 2.1)):
                if y > h - .3: break
                M(s, wood); s.box(x0, y - .03, 0, x1, y, .25, skip='b')
                x = x0 + .08
                while x < x1 - .06:
                    c = r.choice(('#2a4a20', '#7a4a14', '#a8b0b8', '#5a1a14', '#c8a040', '#20304a'))
                    hh = r.uniform(.24, .32); s.m('gloss', c); s.lathe([(.036, 0), (.036, hh * .6), (.014, hh * .8), (.013, hh)], 6, x, y, .13)
                    s.m('matte', r.choice(('#e0d8c0', '#1a1a1a', '#c8a040'))); Q(s, x - .025, y + .05, x + .025, y + .13, .168); x += r.uniform(.12, .2)
            if optics and i % 2 == 0:
                s.m('chrome', '#aaaaaa'); s.box(x0 + .2, 1.0, .3, x1 - .2, 1.03, .34)
        for i in range(int(L / 2)):
            x = 1 + i * 2; s.m('gloss', '#1a2024'); Q(s, x - .4, .15, x + .4, .8, .505); s.m('glow', '#40505a'); Q(s, x - .35, .7, x + .35, .74, .51)


def banquette(s, L, c='#6a2a1c', mat='vinyl', back=None):
    """Bench seating against the wall from x=0 to L."""
    with fine(s):
        M(s, back or ('wood', '#3a2014')); s.box(0, 0, 0, L, .36, .5, skip='bd'); s.box(0, .36, 0, L, 1.15, .08, skip='b')
        n = max(1, round(L / 1.2)); w = L / n; s.m(mat, c)
        for i in range(n):
            R(s, (i + .5) * w, .34, .3, w - .01, .13, .48, .04); R(s, (i + .5) * w, .45, .13, w - .01, .62, .12, .04)
    solid(s, 0, 0, L, .5, .9)


def fruit(s, c='#c02060'):
    with fine(s):
        s.m('gloss', '#1a1a2a'); R(s, 0, 0, 0, .65, 1.8, .55, .02)
        s.m('glow', shade(c, .6)); Q(s, -.28, 1.1, .28, 1.72, .278); s.m('glow', '#c8a040'); Q(s, -.25, .85, .25, 1.05, .278)
        for i in range(3): s.m('glow', '#e8e8e0'); Q(s, -.22 + i * .16, .88, -.1 + i * .16, 1.02, .28)
        for i in range(5): s.m('glow', ('#ff3020', '#30ff60', '#ffc020')[i % 3]); Q(s, -.22 + i * .1, .72, -.16 + i * .1, .77, .28)
    solid(s, -.33, -.28, .33, .28, 1.8)


def globe(s, x, y, z, H, c='#ffb060', p=1., r=7, light=True, rad=.16):
    with fine(s):
        s.m('metal', '#8a7040'); s.rod((x, y, z), (x, H, z), .008, 4); s.m('glow', shade(c, .8)); s.ball(x, y, z, rad, 12)
    s.light(x, y - .3, z, c, p, r, 'lamp' if light else 'fill')


def speaker(s, w=.6, h=1.0, d=.5):
    with fine(s):
        s.m('matte', '#161618'); R(s, 0, 0, 0, w, h, d, .02)
        s.m('matte', '#2a2a2e'); disc(s, 0, h * .32, d / 2 + .003, w * .38, 16); disc(s, 0, h * .76, d / 2 + .003, w * .18, 12)
        s.m('matte', '#0a0a0a'); disc(s, 0, h * .32, d / 2 + .006, w * .14, 10)


def cheap_chair(s, c='#8a2a20', mat='vinyl'):
    """A low-cost chair for filling halls."""
    with fine(s, 0):
        s.m(mat, c); B(s, 0, .4, 0, .42, .07, .42); B(s, 0, .5, -.2, .42, .4, .05)
        s.m('metal', '#2a2a2a')
        for sx in (-.18, .18):
            for sz in (-.18, .18): B(s, sx, 0, sz, .025, .4, .025, skip='dt')
