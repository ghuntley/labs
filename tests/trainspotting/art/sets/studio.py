"""A garish Saturday-night quiz: pastel arches, chasing bulbs, a podium for the contestants and a booth for their son."""
from _south import *

PINK, CYAN, GOLD, VIOLET = '#e0409a', '#30c0e0', '#f0c030', '#6a3ac0'


def bulbs(m, pts, c='#ffe0a0', r=.035):
    with fine(m, 0):
        m.m('glow', c)
        for p in pts: m.ball(*p, r, 6)


def archway(m, x, w, h, c, z=0, n=14):
    with fine(m, 0):
        pts = [(x - w / 2, 0, z)] + [(x + px, h - w / 2 + py, z) for px, py in arc(0, 0, w / 2, PI, 0, n)] + [(x + w / 2, 0, z)]
        m.m('gloss', c); m.tube(pts, .12, 8)
        bulbs(m, [(px, py, pz + .13) for px, py, pz in pts[1:-1]] + [(x + sg * w / 2, y, z + .13) for sg in (-1, 1) for y in np.arange(.4, h - w / 2, .4)])


def podium(m, w, c, label):
    with fine(m):
        m.m('gloss', c); m.prism([(-w / 2, -.3), (w / 2, -.3), (w / 2 + .1, .2), (w / 2 - .1, .35), (-w / 2 + .1, .35), (-w / 2 - .1, .2)], 0, 1.0)
        m.m('gloss', '#f0f0f8'); m.prism([(-w / 2 - .05, -.35), (w / 2 + .05, -.35), (w / 2 + .15, .2), (w / 2 - .08, .4), (-w / 2 + .08, .4), (-w / 2 - .15, .2)], 1.0, 1.06)
        m.m('gloss', '#141430'); Q(m, -w / 2 + .15, .45, w / 2 - .15, .85, .355)
        text(m, label, 0, .65, .36, .2, w - .5, 'glow', '#ffd040', bold=.04)
        m.m('glow', '#ff60c0'); Q(m, -w / 2 + .1, .15, w / 2 - .1, .2, .355); Q(m, -w / 2 + .1, .28, w / 2 - .1, .31, .355)
        for x in ((-.4, .4) if w > 1.2 else (0,)): m.m('gloss', '#e01818'); m.lathe([(0, 0), (.08, 0), (.07, .04), (0, .06)], 12, x, 1.06, .1)
    solid(m, -w / 2, -.3, w / 2, .35, 1.05)


def tvcam(m):
    with fine(m):
        m.m('metal', '#3a3a40'); m.cyl(0, 0, 0, .35, .12, 12); m.cyl(0, .1, 0, .07, 1.1, 8)
        m.m('paint', '#5a5e66'); R(m, 0, 1.2, 0, .4, .45, .8, .03); m.m('gloss', '#111111'); m.rod((0, 1.42, .4), (0, 1.42, .75), .13, 12, .16)
        B(m, 0, 1.65, -.3, .25, .18, .2); m.m('glow', '#ff2010'); m.ball(0, 1.7, .3, .03, 6)
        m.m('metal', '#222222')
        for sx in (-.2, .2): m.rod((sx, 1.3, -.4), (sx * 1.5, 1.1, -.8), .015, 5)
    solid(m, -.35, -.4, .35, .6, 1.6)


def build():
    Wd, D, H = 16, 14, 7
    s, rm = box_room('studio', Wd, D, H, ('matte', '#14121c'), ('gloss', '#1c1830'), [], None, 0, 107, ('matte', '#0c0c10'), skirt=None)
    s.nodress = True
    # stage floor with rings
    with fine(s, 0):
        for i, (r0, c) in enumerate(((6.5, '#3a2a8a'), (5.2, '#5a3ab0'), (3.8, '#8a3ab0'), (2.4, '#c03a9a'))):
            s.m('gloss', c); s.cyl(0, .002 + i * .003, -1.5, r0, .003, 48)
        s.m('glow', '#40c0ff')
        for i in range(24):
            a = i / 24 * 2 * PI
            with s.at(0, .02, -1.5, ry=a): F(s, -.03, 2.5, .03, 6.4, 0)
    # backdrop: stepped pastel arches
    with s.at(0, 0, -6.2):
        s.m('paint', '#2a1a6a'); Q(s, -8, 0, 8, 6.5, 0)
        with fine(s, 0):
            for i in range(16):
                s.m('paint', mix('#e86aa8', '#6a8ae8', (i % 8) / 7)); x = -8 + i
                s.face([(x, 0, .02), (x + .5, 0, .02), (x * .3 + .2, 6.5, .02), (x * .3, 6.5, .02)], (0, 0, 1))
        for i, (x, c) in enumerate(((-5, CYAN), (-2.5, PINK), (2.5, PINK), (5, CYAN))):
            s.m('glow', shade(c, .35)); fill(s, dict(x=x, y=0, w=1.8, h=4.2, kind='round'), .05); archway(s, x, 1.9, 4.25, '#f0e8ff', .15)
        s.m('glow', '#806020'); fill(s, dict(x=0, y=0, w=2.6, h=4.8, kind='round'), .05); archway(s, 0, 2.7, 4.85, GOLD, .15, 18)
        # the show's name
        s.m('gloss', '#1a1040'); R(s, 0, 5.0, .3, 7.4, 1.3, .2, .1)
        text(s, 'KNOW YOUR FAMILY', 0, 5.65, .41, .7, 6.8, 'glow', '#ffd040', bold=.05)
        bulbs(s, [(x, y, .42) for x in np.arange(-3.6, 3.7, .3) for y in (5.05, 6.25)], '#ff80c0')
    for i in range(3): s.m('gloss', ('#e8e0f0', '#c8b8e8', '#a898d8')[i]); s.box(-6.5 + i * .4, 0, -6.2, 6.5 - i * .4, .15 * (i + 1), -4.6 - i * .4, skip='d')
    s.solid(-8, -7, 8, -4.6, 1)
    # side flats
    for sg in (-1, 1):
        with s.at(sg * 7.2, 0, -3, ry=-sg * 1.1), fine(s, 0):
            s.m('paint', '#3a2a8a'); s.box(-2.5, 0, -.1, 2.5, 5, 0)
            for i in range(5):
                for j in range(5): s.m('glow', shade((PINK, CYAN, GOLD, VIOLET)[(i + j) % 4], .5)); Q(s, -2.3 + i * .95, .4 + j * .9, -1.6 + i * .95, 1.1 + j * .9, .01)
    # contestants' podium
    with s.at(-3.4, 0, -2.0, ry=.45): podium(s, 2.0, '#2a6ad0', 'THE RENTONS')
    # the son's booth: a glass box with a stool
    with s.at(3.6, 0, -2.4, ry=-.45), fine(s):
        s.m('gloss', VIOLET); B(s, 0, 0, 0, 1.6, .15, 1.4); B(s, 0, 2.5, 0, 1.7, .5, 1.5)
        s.m('chrome', '#c0c0c0')
        for sx in (-.78, .78):
            for sz in (-.68, .68): s.cyl(sx, .15, sz, .04, 2.35, 8)
        s.m('clear'); Q(s, -.78, .15, .78, 2.5, .68); Q(s, -.78, .15, .78, 2.5, -.68)
        for sx in (-.78, .78): s.quad((sx, .15, -.68), (sx, .15, .68), (sx, 2.5, .68), (sx, 2.5, -.68), sub=0)
        text(s, 'MARK', 0, 2.75, .76, .28, 1.4, 'glow', '#60e0ff', bold=.05)
        bulbs(s, [(x, 2.53, .77) for x in np.arange(-.75, .8, .25)])
        with s.at(0, .15, -.1): stool_(s, .46, ('vinyl', '#c02a6a'))
    s.floor(2.8, -3.1, 4.4, -1.7, .15)
    # host's mark and a big question mark
    with s.at(0, 0, -5.0), fine(s, 0):
        text(s, '?', 0, 1.9, 0, 1.9, None, 'glow', '#ffcc40', bold=.06, depth=.2)
    # lighting truss
    with fine(s, 0):
        for z in (-4, -1, 2):
            s.m('metal', '#555555'); s.box(-7, 6.3, z - .15, 7, 6.6, z + .15)
            for i, x in enumerate(range(-6, 7, 2)):
                s.m('metal', '#1a1a1a'); s.cyl(x, 5.9, z, .15, .35, 8); s.m('glow', ('#ffe0c0', '#ff60c0', '#60c0ff')[i % 3]); s.cyl(x, 5.88, z, .12, .02, 8)
    for x, c in ((-4, '#ff40a0'), (0, '#ffe0a0'), (4, '#40c0ff'), (-2, '#a060ff'), (2, '#ffd040')):
        s.effect('shaft', x, 5.9, -1 if x else 2, d=[-x * .12, -1, -.4], len=6.5, w=1.3, i=.1, c=c)
    s.light(-3, 3.5, .5, '#ffe8f0', 1.6, 9); s.light(3, 3.5, .5, '#e0f0ff', 1.6, 9); s.light(0, 3, -1, '#fff0e0', 1.4, 8)
    s.light(-5, 2, -5, '#ff40a0', 1.5, 8, 'fill'); s.light(5, 2, -5, '#40c0ff', 1.5, 8, 'fill')
    for x in (-4, 0, 4): fill_light(s, x, 4, -1, 1.2, 12); fill_light(s, x, 3, 4, .6, 10)
    # cameras and the audience bank
    with s.at(-2.2, 0, 2.6, ry=PI - .2): tvcam(s)
    with s.at(2.6, 0, 2.8, ry=PI + .3): tvcam(s)
    with fine(s, 0):
        for j in range(3):
            s.m('matte', '#2a2a30'); s.box(-7, 0, 4.4 + j * .85, 7, .3 * (j + 1), 7, skip='d')
            for i in range(20): s.m('vinyl', '#6a1a3a'); B(s, -6.6 + i * .7, .3 * (j + 1), 4.85 + j * .85, .5, .45, .45, skip='d'); B(s, -6.6 + i * .7, .75 + .3 * j, 5.05 + j * .85, .5, .45, .08)
    for j in range(3): s.floor(-7, 4.4 + j * .85, 7, 7, .3 * (j + 1))
    s.solid(-7, 4.4, 7, 7, 1.5)
    with s.at(0, 4.6, 4.2, ry=PI): board(s, 'APPLAUSE', 0, 0, 2.2, .5, '#200808', '#ff3020', lit=True, bold=.04)

    anc(s, 'host', -.6, -2.6, .2); anc(s, 'host2', 1.6, -1.6, -.5)
    f = lambda cx, cz, a, x, z: (cx + x * math.cos(a) + z * math.sin(a), cz - x * math.sin(a) + z * math.cos(a))
    anc(s, 'mum', *f(-3.4, -2.0, .45, .45, -.65), .45); anc(s, 'dad', *f(-3.4, -2.0, .45, -.45, -.65), .45)
    anc(s, 'booth', *f(3.6, -2.4, -.45, 0, -.1), -.45, .15); anc(s, 'hostess', 5.2, -1.6, -.8)
    for i in range(12): j = i % 3; anc(s, f'a{i}', -5.9 + (i * 3 % 17) * .7 + (i // 6) * .7, 4.85 + j * .85, N, .3 * (j + 1))
    anc(s, 'start', 0, 3.6, N); anc(s, 'door', 0, 3.9, S_); anc(s, 'mid', -.6, .5, E); anc(s, 'mid2', .6, .5, W_)
    return done(s)
