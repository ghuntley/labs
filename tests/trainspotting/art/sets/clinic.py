"""A clinic consulting room: pale green walls, a desk, a screened couch and posters nobody reads."""
from _south import *


def build():
    Wd, D, H = 4.6, 5.2, 2.8
    s, rm = box_room('clinic', Wd, D, H, ('plaster', '#b8c8b8'), ('lino', (.95, 1.0, 1.0)), [W('n', .6, 1.6, 1.4, 1.0), Dr('s', 1.2, .9, 2.05, '#7a9a8a', 'paint', d=dict(panels=False))],
                     'street', .2, 111, ('ceilingtile', (.7, .7, .68)), 1.4, 7, dict(cols=2, rows=1), skirt='#6a7a70')
    with rm.on('n', .6): venetian(s, 0, 2.4, 1.6, .9); radiator(s, 0, 1.2)
    # desk across the room
    with s.at(.3, 0, -1.0, ry=PI):
        desk_(s, 1.5, .75, .75, ('formica', '#c8b898'), ('formica', '#d8d0c0'))
        tel(s, .5, .75, -.15, '#d8d4c8', .3); papers(s, -.1, .75, .05, 4, .05, 2)
        s.m('matte', '#c8a868'); B(s, -.5, .75, -.1, .25, .08, .33)
        s.m('plastic', '#2a4a8a'); s.cyl(.3, .75, -.25, .035, .1, 8)
        s.m('matte', '#f0f0f0'); B(s, .55, .75, .15, .22, .08, .12)
    with s.at(.3, 0, -1.75): swivel_(s, '#3a4a5a')
    with s.at(.2, 0, -.1, ry=PI): chair_(s, seat=('vinyl', '#3a6a8a'), kind='stack')
    with s.at(1.0, 0, .1, ry=PI - .3): chair_(s, seat=('vinyl', '#3a6a8a'), kind='stack')
    # couch and screen
    with s.at(-1.85, 0, -.9):
        s.m('chrome', '#aaaaaa'); legs4(s, .6, 1.7, .6, .015)
        s.m('vinyl', '#2a4a7a'); R(s, 0, .6, .25, .68, .1, 1.4, .03)
        with s.at(0, .65, -.45, rx=.5): R(s, 0, -.05, -.25, .68, .1, .55, .03)
        s.m('matte', '#f0f0ec'); F(s, -.25, -.45, .25, .95, .703)
        s.m('matte', '#888888'); B(s, .5, 0, .3, .25, .22, .4)
        s.solid(-.35, -.95, .35, .95, .7)
    with fine(s):
        s.m('metal', '#aaaaaa'); s.tube([(-2.3, 2.3, .5), (-1.2, 2.3, .5), (-1.2, 2.3, -2.6)], .012, 5)
        s.m('linen', '#8ab0c0')
        with s.at(-1.2, 0, -1.6, ry=H90): hang(s, -.9, .3, 2.28, .3, 0, 10, .05)
        with s.at(-1.75, 0, .5): hang(s, -.55, -.1, 2.28, .3, 0, 4, .05)
    with rm.on('e', -1.6):
        basin(s); s.m('plastic', '#f0f0f0'); B(s, .5, 1.2, .06, .28, .36, .12); s.m('plastic', '#e8e8e8'); B(s, -.4, 1.1, .05, .1, .2, .1)
        mirror(s, 0, 1.55, .4, .5, '#cccccc', 'chrome')
    with s.at(2.0, 0, -2.3, ry=W_): cabinet(s, .5, 1.3, .6, ('paint', '#7a8088'), 4, 1, pull=('chrome', '#aaaaaa'))
    with s.at(2.05, 0, .3, ry=W_):
        cabinet(s, 1.2, .9, .45, ('formica', '#e0e0d8'), 1, 2, 'doors', ('chrome', '#aaaaaa'))
        papers(s, .3, .9, 0, 3, .05, 8); mug_(s, -.3, .9, 0, '#3a6a8a')
    with rm.on('e', .3):
        with s.at(0, 1.4, .16): cabinet(s, 1.2, .6, .32, ('formica', '#e0e0d8'), 1, 2, 'doors', ('chrome', '#aaaaaa'), False, plinth=.001)
    with rm.on('w', 1.6): bill(s, 'nosmoking', -.3, 1.6, .5); bill(s, 'health', .45, 1.6, .7)
    with rm.on('s', -.8):
        pinboard(s, 0, 1.6, 1.1, .7, 5)
        with fine(s, 0):  # leaflet rack
            s.m('chrome', '#aaaaaa'); s.box(-.4, .9, 0, .4, 1.1, .08, skip='bt')
            for i, c in enumerate(('#e8e0c0', '#c0d8e8', '#e8c0c0', '#c8e0c0')): s.m('matte', c); B(s, -.3 + i * .2, .92, .04, .15, .24, .03)
    with rm.on('n', -1.3): clock(s, 0, 2.2, .15, t=(2, 40))
    with s.at(1.9, 0, 1.7): s.m('paint', '#e0e0e0'); B(s, 0, 0, 0, .35, .08, .45); B(s, 0, 0, -.2, .06, 1.3, .06); B(s, 0, 1.3, -.15, .3, .15, .12)
    plant(s, 1.2, 1.0, -2.65, .3, seed=4, n=8)
    panel_light(s, 0, -.8, H, 1.2, .6, 1.0, 7, '#8a8e90'); panel_light(s, 0, 1.4, H, 1.2, .6, .8, 7, '#8a8e90', light=False)
    # the tiles Renton counts: a grid, a vent, a smoke alarm and an old leak
    with fine(s, 0):
        s.m('matte', '#8a8a84')
        for x in np.arange(-1.8, 2.3, .6): down(s, x - .012, -2.6, x + .012, 2.6, H - .006)
        for z in np.arange(-2.3, 2.6, .6): down(s, -2.3, z - .012, 2.3, z + .012, H - .006)
        s.m('matte', '#b8b8b0'); B(s, 1.5, H - .03, .4, .5, .03, .5, skip='t', bev=-1); s.m('matte', '#3a3a3a')
        for i in range(7): down(s, 1.3, .22 + i * .055, 1.7, .25 + i * .055, H - .033)
        s.m('plastic', '#e0e0d8'); s.cyl(-.9, H - .05, 1.6, .06, .05, 12); s.m('glow', '#a02010'); s.cyl(-.88, H - .055, 1.6, .008, .01, 6)
    cstain(s, 'stain', 1.3, H, 1.7, 1.1, None, .6); cstain(s, 'damp', -1.5, H, -.4, 1.0, None, .5)
    fill_light(s, 0, 2, .5, .5, 6)

    anc(s, 'doc', .3, -1.72, S_); anc(s, 'patient', .2, -.12, N); anc(s, 'start', 1.2, 1.8, N); anc(s, 'door', 1.2, 2.1, S_)
    anc(s, 'poster', -1.6, 1.6, W_); anc(s, 'leaflets', -.8, 1.9, S_); anc(s, 'nurse', .6, 1.3, .6); anc(s, 'mid', -.5, 1.0, E); anc(s, 'mid2', .5, 1.0, W_)
    return done(s, ('poster', 'leaflets'))
