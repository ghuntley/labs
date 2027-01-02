"""Mikey's yellow room, where the holdall changes hands. Mustard walls over a blue-grey dado, bare boards, a nest of
blankets against the north wall. A closed door on the east wall leads to the back room, which is never seen."""
from _south import *
from shapes import label, toplabel

MUSTARD = ('plaster', '#c49a1c')
PALE = ('plaster', '#c8b890')
DADO = '#2c4a62'


def band(s, rm, y0=.42, y1=.78, c=DADO):
    """A painted band round the foot of the walls, broken by the doors."""
    with fine(s, 0):
        for k in 'nsew':
            L = rm.R.len(k); c0 = 0
            with rm.R.side(k):
                for a, b in sorted((o['x'] - o['w'] / 2 - .1, o['x'] + o['w'] / 2 + .1) for o in rm.ops.get(k, []) if o.get('y', 0) < y1) + [(L, L)]:
                    if a > c0:
                        s.m('plaster', c); s.quad((c0, y0, .004), (a, y0, .004), (a, y1, .004), (c0, y1, .004), sub=.6)
                        s.m('plaster', shade(c, .7)); Q(s, c0, 0, a, y0, .004)
                    c0 = b


def build():
    Wd, D, H = 6.4, 6.8, 3.1; r = random.Random(44)
    s, rm = box_room('handover', Wd, D, H, {'n': MUSTARD, 'e': MUSTARD, 'w': PALE, 's': PALE}, ('boards', '#7a6450'),
                     [W('w', -.4, 1.3, 1.9, .95), Dr('s', -1.8, .9, 2.1, '#b8b0a0', d=dict(frame='#a8a090')), Dr('e', -.6, .9, 2.1, '#5a4a3c', 'wood', d=dict(frame='#a89a78'))],
                     'street', .85, 173, ('plaster', '#c8bc9c'), 1.6, 8, dict(cols=2, rows=4, frame='#c8c0a8'), skirt='#22384a', cornice=True, meta=dict(street=0))
    band(s, rm)

    # Mikey's nest
    with s.at(.3, 0, -2.75), fine(s):
        mattress(s, 2.3, 1.25, '#a89c80', .16, None, 2, None)
        s.m('knit', '#d0a020'); drape(s, 1.5, 1.2, .19, .19, .05, 16, 3, .1, 'lrf', x0=.4)
        s.m('tweed', '#2a4a7a'); drape(s, .9, 1.1, .2, .2, .05, 12, 5, .08, 'lf', x0=-.7)
        s.m('velvet', '#a82a1c'); cush(s, .85, .2, -.4, .55, .45, .2, .6, 6, .01, 2, rx=-.35, ry=-.3)
        s.m('linen', '#c8c0b0'); cush(s, -.8, .18, -.4, .6, .4, .2, .6, 6, .01, 3, rx=-.4, ry=.2)
        s.m('knit', '#d0a020'); heap(s, -.2, .15, -.4, .35, .3, 7, 8, .6)
        s.m('tweed', '#6a5a48'); heap(s, 1.4, 0, .1, .3, .18, 4, 8)
    s.solid(-.85, -3.4, 1.45, -2.15, .25)
    # tea, fags and matches on the boards
    mug_(s, -.45, 0, -1.35, '#e0d8c8', 2.2); ashtray(s, .95, 0, -1.6)
    with fine(s, 0):
        with s.at(.7, 0, -1.35, ry=.5): s.m('matte', '#c8a040'); B(s, 0, 0, 0, .055, .018, .036); s.m('matte', '#a02020'); F(s, -.02, -.012, .02, .012, .019)
        with s.at(1.05, 0, -1.3, ry=-.4): s.m('matte', '#e8e8e0'); B(s, 0, 0, 0, .055, .022, .088); toplabel(s, 'cigs', 0, .023, 0, .055, .088)
        with s.at(-.7, 0, -1.7, ry=.3): s.m('matte', '#b8b4a8'); B(s, 0, 0, 0, .28, .01, .35); toplabel(s, 'news', 0, .011, 0, .28, .35)
        for i in range(9): bit(s, 'stub', r.uniform(-.8, 1.4), 0, r.uniform(-2.0, -1.2))
    can_(s, 1.6, 0, -2.0, '#b0b0b0', '#204080'); can_(s, -1.1, 0, -2.3, '#c8a030', '#a01c1c', 1.2)

    # walls
    with rm.on('n', .3):
        socket(s, -1.5, .85); socket(s, 1.5, .85)
        decal(s, 'stain', -1.4, 2.3, 1.6, None, .5); decal(s, 'crack', .6, 2.5, 1.0, None, .6)
        s.m('plaster', '#d0aa40'); Q(s, -.4, 1.5, .4, 2.1, .003)  # where a picture hung
        s.m('metal', '#333333'); B(s, 0, 2.15, .01, .015, .015, .03)
    with rm.on('w', -.4):
        s.m('linen', '#a89a80'); hang(s, -.95, -.35, 3.0, .7, .1, 5, .05); hang(s, .45, .95, 3.0, .9, .1, 4, .05, sag=.25)
        s.m('wood', '#5a4030'); s.rod((-1.05, 3.0, .1), (1.05, 3.0, .1), .015, 6)
        radiator(s, 0, 1.0, .55, .15, '#c8c0a8')
    with rm.on('w', 1.9): bill(s, 'gig', 0, 1.7, .8, .03); decal(s, 'torn', -.9, 1.8, .7, None, .7)
    with rm.on('s', .8):
        decal(s, 'damp', .6, 1.8, 1.4, None, .5); decal(s, 'stain', -1.2, 2.3, 1.4, None, .4); bill(s, 'band', -.4, 1.75, .7, -.04)
    with rm.on('s', -1.8): switch(s, -.7)
    with rm.on('e', -.6): switch(s, .7); decal(s, 'scuff', -.9, .9, .8, None, .6, .006)
    with rm.on('e', 1.8): decal(s, 'crack', 0, 2.2, 1.0, None, .5)
    grime(s, rm, 12, ('stain', 'damp', 'crack', 'scuff'), 4, .45)
    for i in range(4): cstain(s, 'stain', r.uniform(-2, 2), H, r.uniform(-2, 2), 1.5, None, .7)
    for i in range(6): stain(s, r.choice(('spill', 'stain', 'scuff')), r.uniform(-2.5, 2.5), r.uniform(-1.5, 3), 1.0, None, .5)

    # odds and ends round the edges
    with s.at(2.8, 0, 1.9, ry=W_):
        table_(s, 1.0, .6, .75, ('wood', '#6a4a30')); mug_(s, .2, .75, 0, '#2a4a8a'); mug_(s, -.1, .75, .1); papers(s, -.3, .75, 0, 3, .05, 2); ashtray(s, .35, .75, .15)
        s.prop('radio', -.25, .75, -.15, .3, solid=False)
    with s.at(-2.5, 0, 1.6, ry=1.9): armchair_(s, ('tweed', '#5a5040'), seed=3)
    with s.at(2.6, 0, -2.9, ry=-.6): chair_(s, ('wood', '#6a5038'))
    cbox_(s, -2.6, 0, -2.9, .6, .45, .45, .2, open_=True); cbox_(s, -1.95, 0, -3.05, .45, .35, .4, -.2); cbox_(s, -1.95, .35, -3.05, .35, .25, .3, .3)
    binbag(s, -2.8, 0, -2.2, .3, seed=2)
    with s.at(1.2, 0, 3.1, ry=PI):
        cabinet(s, 1.1, .8, .45, ('wood', '#7a5a3c'), 3, 1)
        crt(s, -.2, .8, 0, .4, '#8a8070', ry=.2); bottle_(s, .3, .8, .05); bottle_(s, .4, .8, -.05, '#5a3010')
    litter(s, -3, -2, 3, 3.2, 14, 6, ('can', 'paper', 'bottle', 'cloth'), avoid=((.2, -.3, 2.0), (2.4, -.6, 1)))

    # ceiling rose and a bare bulb
    with fine(s): s.m('plaster', '#d8ccb0'); s.lathe([(0, H - .05), (.25, H - .04), (.3, H - .02), (.4, H)], 20, 0, 0, -.4)
    bulb(s, 0, 2.55, -.4, H, .7, 7, '#ffd8a0')
    fill_light(s, 0, 2.3, .8, .9, 7); fill_light(s, .3, 1.8, -1.5, .5, 5)
    s.effect('shaft', -3.1, 2.5, -.4, d=[1, -.55, .2], len=5, w=.8, i=.12, sun=1); s.effect('motes', -1.2, .3, -.4, r=1.8)

    anc(s, 'mikey', .3, -2.2, S_); anc(s, 'bag', 1.25, -1.75, -.3)
    anc(s, 'back', 2.6, -.6, E); anc(s, 'start', -1.8, 2.6, N); anc(s, 'door', -1.8, 2.95, S_)
    anc(s, 'mid', -.6, .4, E); anc(s, 'mid2', .6, .4, W_)
    for i, (x, z) in enumerate(((-1.3, -.3), (-0.5, -.6), (1.05, -.6), (1.85, -.3))): look(s, f't{i}', x, z, .3 + (x - .3) * .5, -2.4)
    age(s, .7, 5)
    return done(s, ('back', 't0', 't1', 't2', 't3'))
