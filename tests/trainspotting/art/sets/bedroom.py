"""Renton's childhood bedroom: steam trains on every wall, a single bed under the window, a teal door."""
from _south import *

PINE = ('wood', '#8a6038')
TEAL = '#1f6a6a'
PAPER = ('trainpaper', (.62, .58, .52))
CARPET = ('carpet', tone('carpet', '#6a5a48', .7))


def rosette(s, x, y):
    with fine(s, 0):
        s.m('matte', '#1e7a3a'); disc(s, x, y, .01, .09, 16); s.m('matte', '#f0f0e8'); disc(s, x, y, .012, .06, 14); s.m('matte', '#1e7a3a'); disc(s, x, y, .014, .035, 12)
        for sg, c in ((-1, '#1e7a3a'), (1, '#f0f0e8')):
            s.m('matte', c)
            with s.at(x + sg * .03, y - .05, .008, rz=sg * .2): Q(s, -.025, -.22, .025, 0)


def engine(s, x, y, z, c='#1e5a3a', sc=1.):
    """A toy steam engine along X."""
    with fine(s, 0), s.at(x, y, z, sc=sc):
        s.m('gloss', c); s.rod((-.08, .06, 0), (.06, .06, 0), .028, 10); B(s, -.1, .03, 0, .06, .08, .06)
        s.m('gloss', '#1a1a1a'); B(s, -.02, .02, 0, .2, .015, .05); s.cyl(.04, .08, 0, .01, .04, 6); B(s, -.1, .11, 0, .07, .008, .07)
        s.m('gloss', '#a02020')
        for i in range(3):
            for sz in (-.028, .028): s.ball(-.08 + i * .055, .02, sz, .02, 8, sz=.3)


def telly(s):
    """Wood-cased portable on a stand; screen centre at (-.03, .93, .17)."""
    with fine(s):
        table_(s, .6, .45, .7, PINE)
        crt(s, 0, .7, 0, .52, '#7a4a28', wood=True, on='#3a4458')
        s.m('chrome', '#aaaaaa'); s.rod((0, 1.12, 0), (-.2, 1.45, 0), .004, 4); s.rod((0, 1.12, 0), (.2, 1.45, 0), .004, 4)


def build():
    Wd, D, H = 3.6, 5.0, 2.6
    s, rm = box_room('bedroom', Wd, D, H, PAPER, CARPET, [W('n', -.5, 1.5, 1.25, 1.05), Gap('s', .5, .84, 2.02, walk=False)], 'suburb', .25, 101,
                     ('woodchip', '#c8c0b0'), 1.5, 7, dict(cols=3, rows=1, frame='#e8e4d8'), skirt='#e4ded0')
    # the hall beyond the door
    with fine(s, 0):
        hx0, hx1, hz0, hz1 = -.6, 1.7, 2.5, 4.3
        s.m('wallpaper3', '#d8c8a8')
        s.face([(hx0, 0, hz1), (hx1, 0, hz1), (hx1, H, hz1), (hx0, H, hz1)], (0, 0, -1)); s.face([(hx0, 0, hz0), (hx0, 0, hz1), (hx0, H, hz1), (hx0, H, hz0)], (1, 0, 0)); s.face([(hx1, 0, hz0), (hx1, 0, hz1), (hx1, H, hz1), (hx1, H, hz0)], (-1, 0, 0))
        s.face([(hx0, 0, 2.8), (.08, 0, 2.8), (.08, H, 2.8), (hx0, H, 2.8)], (0, 0, 1)); s.face([(.92, 0, 2.8), (hx1, 0, 2.8), (hx1, H, 2.8), (.92, H, 2.8)], (0, 0, 1)); s.face([(.08, 2.02, 2.8), (.92, 2.02, 2.8), (.92, H, 2.8), (.08, H, 2.8)], (0, 0, 1))
        M(s, CARPET); F(s, hx0, hz0, hx1, hz1, 0); s.m('plaster', '#d8d0c0'); down(s, hx0, hz0, hx1, hz1, H)
    s.meta['vb'] = [[-Wd / 2, 0, -D / 2], [Wd / 2, H, 4.3]]
    with s.at(.5, 0, 4.3, ry=PI): frame_pic(s, 0, 1.6, .6, None, 'cottage', '#6a4a2a')
    s.light(.5, 2.2, 3.6, '#ffc890', .8, 4)
    with rm.on('s', .5), fine(s):
        s.m('paint', '#e8e4d8'); s.box(-.5, 0, 0, -.42, 2.1, .03, skip='bd'); s.box(.42, 0, 0, .5, 2.1, .03, skip='bd'); s.box(-.42, 2.02, 0, .42, 2.1, .03, skip='b')
        switch(s, -.7)
    # window
    with rm.on('n', -.5):
        drapes(s, 0, 2.45, 1.5, .95, '#8a7a68', 'linen', .12)
        with fine(s, 0):
            s.m('metal', '#888888')
            for x in (-.6, -.2, .2, .6): B(s, x, 1.66, -.1, .012, .012, .03)
    # bed, head to the window
    bx, bz = -.75, -1.35
    with s.at(bx, 0, bz):
        bed_(s, 1.0, 2.0, .5, None, '#e8e2d4', PINE, .95, .62, seed=3)
        s.m('linen', '#d8d0c0'); drape(s, 1.0, 1.5, .505, .2, .01, 10, 2, .01, 'lr', z0=.25)
    with s.at(.15, 0, -2.22):
        cabinet(s, .45, .55, .4, PINE, 2, 1); tlamp(s, -.08, .55, -.05, '#3a6a8a', '#e8d8b0', True, .8, .6)
        s.m('plastic', '#c83a2a'); s.ball(.12, .61, .05, .055, 10, sz=.6); s.m('matte', '#f0f0e8'); disc(s, .12, .61, .085, .042, 10)
    with rm.on('w', -1.6): rosette(s, 0, 1.55); bill(s, 'football', .7, 1.6, .7, .03)
    with rm.on('w', .3): frame_pic(s, 0, 1.6, .8, None, 'team', '#3a2a20')
    # desk with jotters
    with s.at(-1.5, 0, 1.2, ry=E):
        desk_(s, 1.0, .5, .74, PINE)
        for i, c in enumerate(('#c84a3a', '#3a6aa8', '#d8b040', '#4a8a5a')):
            with s.at(-.2 + i * .03, .74 + i * .008, .02, ry=i * .2): s.m('matte', c); B(s, 0, 0, 0, .2, .008, .25, bev=-1)
        s.m('matte', '#f0ece0'); F(s, .05, -.1, .3, .15, .745); s.m('matte', '#c02020'); F(s, .1, 0, .25, .01, .747)
        mug_(s, .38, .74, -.12, '#2a6a4a'); books_(s, -.35, .74, -.1, 3, 4)
    with s.at(-1.0, 0, 1.25, ry=W_ + .3): chair_(s, PINE)
    with rm.on('w', 1.2):
        shelf(s, 0, 1.45, 1.0, .2, PINE); engine(s, -.25, 1.45, .1, '#1e5a3a', 1.3); engine(s, .2, 1.45, .1, '#1c3a8a', 1.3)
        shelf(s, 0, 1.85, 1.0, .2, PINE); stock(s, -.45, .1, 1.85, .17, .22, 'books')
        s.m('gold', '#c8a040'); s.lathe([(0, 0), (.04, 0), (.015, .05), (.05, .12), (.05, .16)], 10, .3, 1.85, .1)
    # records and wardrobe on the east
    with s.at(1.55, 0, -1.3, ry=W_):
        cabinet(s, 1.0, .7, .42, PINE, 1, 2, 'doors')
        s.m('wood', '#5a3a24'); B(s, -.15, .7, 0, .45, .1, .36); s.m('gloss', '#0c0c0c'); s.cyl(-.18, .8, 0, .15, .01, 20); s.m('matte', '#d84a2a'); s.cyl(-.18, .81, 0, .05, .003, 10)
        s.m('chrome', '#aaaaaa'); s.rod((.03, .83, -.12), (-.1, .82, .08), .006, 4)
        r = random.Random(3)
        for i in range(14): s.m('matte', r.choice(SPINES)); B(s, .14 + i * .022, .7, 0, .018, .31, .31, bev=-1)
    with rm.on('e', -1.3): bill(s, 'gig', -.3, 1.65, .75, -.03); bill(s, 'band', .35, 1.7, .65, .04)
    with s.at(1.5, 0, .5, ry=W_): wardrobe_(s, 1.1, 1.95, .56, PINE); cbox_(s, .1, 1.95, 0, .5, .3, .4)
    with s.at(1.3, 0, 1.75, ry=-2.5): telly(s)
    with rm.on('s', -1.0): bill(s, 'railway', 0, 1.6, .8, .02)
    with rm.on('s', -1.0): radiator(s, 0, .8)
    bulb(s, 0, 2.2, .2, H, .8, 6, '#ffc890', ('linen', '#d8c8a0', .2, .2))
    fill_light(s, 0, 1.8, 1.0, .5, 6)
    s.m('cloth', '#3a4a6a'); heap(s, -1.5, 0, 2.1, .25, .1, 3)
    rug_(s, .3, .6, 1.2, .8, mat='carpet', c=tone('carpet', '#3a5a7a'))

    anc(s, 'bed', bx, bz - .1, S_); anc(s, 'bed2', bx + .45, bz - .1, S_); anc(s, 'edge', bx + .45, bz + .2, E); anc(s, 'foot', bx, bz + 1.5, N)
    anc(s, 'side', .25, -1.3, W_); anc(s, 'side2', .35, -.4, -1.9); anc(s, 'window', -.5, -2.2, N)
    anc(s, 'door', .5, 1.9, S_); anc(s, 'start', .5, 1.6, N); anc(s, 'hall', .5, 3.3, N); anc(s, 'hall2', 1.1, 3.7, N); anc(s, 'hinge', .92, 2.62, PI)
    anc(s, 'rosette', -1.3, -.6, W_); anc(s, 'desk', -.7, 1.9, -2.2); anc(s, 'records', .95, -1.5, E); anc(s, 'tv', 1.3, 1.75, -2.5)
    anc(s, 'guest', .6, .5, -2.2); anc(s, 'guest2', -.1, .7, -2.6); anc(s, 'wall', -1.45, .25, E); anc(s, 'corner', -1.0, 2.0, 2.6)
    anc(s, 'mid', .2, .9, E); anc(s, 'mid2', 1.0, 1.4, W_)
    return done(s, ('side', 'side2', 'foot', 'guest', 'guest2'))
