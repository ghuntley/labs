"""Inside the overnight coach. Faces -Z. Rust-red moquette seats in pairs either side of the aisle, a washroom at the
back. Seats t0-t3 are the gang's: t0 and t1 across the aisle in the front pair, t2 and t3 behind them. On the west side
the pair at z=-0.9 has been turned to face the pair behind it across a little table (seats f0, f1)."""
from _south import *

SEAT = ('tweed', '#6e2618')


def pair(s, near=True):
    """Two seats side by side, sitters facing +Z."""
    with fine(s, 0 if not near else None):
        s.m('metal', '#2a2a2c'); s.box(-.4, 0, -.15, .4, .36, .15, skip='d')
        for x in (-.24, .24):
            M(s, SEAT)
            if near:
                R(s, x, .36, .02, .45, .12, .46, .04)
                with s.at(x, .42, -.2, rx=-.16): R(s, 0, 0, 0, .45, .82, .12, .05); R(s, 0, .55, .02, .5, .26, .14, .06)
                s.m('tweed', '#4a1a14')
                with s.at(x, .42, -.2, rx=-.16): Q(s, -.2, .5, .2, .56, .064); Q(s, -.2, .3, .2, .34, .064)
                with s.at(x, .42, -.2, rx=-.16): s.m('plastic', '#3a3a3c'); s.box(-.17, .2, -.075, .17, .45, -.06, skip='f')
            else:
                B(s, x, .36, .02, .45, .12, .46)
                with s.at(x, .42, -.2, rx=-.16): B(s, 0, 0, 0, .45, .82, .12)


def build():
    w, H, z0, z1 = 1.3, 2.15, -6, 6
    s = interior('coach', (-w, z0, w, z1), H, 'street', .3, 171, sub=.5, viewY=-80)
    s.nodress = True; s.g.clear()
    s.m('carpet', tone('carpet', '#2a2a34', .8)); F(s, -w, z0, w, z1, 0, sub=.5)
    s.m('matte', '#5a5650'); G = [[(x, H - .12 * (abs(x) / w) ** 4, z) for x in np.linspace(-w, w, 9)] for z in np.linspace(z0, z1, 13)]; s.sheet(G, (0, -1, 0))
    for sg in (-1, 1):
        with s.at(sg * w, 0, 0, ry=-sg * H90):
            s.m('plastic', '#4a4644'); s.quad((-6, 0, 0), (6, 0, 0), (6, .85, 0), (-6, .85, 0))
            s.m('plastic', '#4a4644'); s.quad((-6, 1.85, 0), (6, 1.85, 0), (6, H, 0), (-6, H, 0))
            s.m('pane'); Q(s, -6, .85, 6, 1.85, -.03)
            s.m('plastic', '#2a2a2c')
            for x in np.arange(-6, 6.1, 1.6): s.box(x - .06, .85, -.04, x + .06, 1.85, .02, skip='b')
            for x in np.arange(-6, 6, 1.6):
                if sg > 0 and x > 3: continue
                s.m('velvet', '#5a1a18'); hang(s, x + .05, x + .35, 1.85, .9, .04, 3, .02, rows=2)
            # luggage rack
            s.m('plastic', '#5a5650'); s.box(-6, 1.88, 0, 6, 1.93, .5, skip='b'); s.box(-6, 1.93, .46, 6, 2.0, .5)
            s.m('glow', '#1a2a6a'); down(s, -6, .4, 6, .44, 1.875)
            for x in np.arange(-5.5, 5, 1.0): s.m('plastic', '#2a2a2c'); down(s, x, .15, x + .3, .3, 1.878)
            s.solid(-6, -.3, 6, 0, H)
            s.light(0, 1.4, .4, power=.8, rng=5, kind='fill', ch=0); s.light(-4, 1.4, .4, power=.8, rng=5, kind='fill', ch=0); s.light(4, 1.4, .4, power=.8, rng=5, kind='fill', ch=0)
    r = random.Random(2)
    for i, z in enumerate(np.arange(-4.5, 4.6, .95)):
        for sg in (-1, 1):
            if sg > 0 and (z > 4.3 or z < -4.4): continue
            if sg < 0 and i == 4:
                with s.at(sg * .78, 0, -1.0): pair(s, True)
                s.solid(sg * .78 - .47, -1.3, sg * .78 + .47, -.8, .5); continue
            with s.at(sg * .78, 0, z, ry=PI): pair(s, -2.5 < z < 3)
            s.solid(sg * .78 - .47, z - .2, sg * .78 + .47, z + .3, .5)
            if r.random() < .3:
                with s.at(sg * 1.05, 1.93, z): s.m('tweed', r.choice(('#2a3a5a', '#3a3a3a', '#5a2a2a'))); R(s, 0, 0, 0, .35, .14, .5, .04)
    with fine(s):  # the table in the bay
        s.m('formica', '#6a5a4a'); R(s, -.85, .7, -.375, .8, .03, .36, .01); s.m('metal', '#333333'); s.cyl(-.95, 0, -.375, .03, .7, 8)
    # the front
    with s.at(0, 0, z0):
        s.m('plastic', '#2a2a2c'); Q(s, -w, 0, w, .8); Q(s, -w, 1.9, w, H); s.m('pane'); Q(s, -w, .8, w, 1.9, -.05)
        s.m('plastic', '#1c1c1e'); s.box(-w, .6, 0, w, .95, .5); s.m('glow', '#20a060'); Q(s, .5, .85, .8, .9, .505)
        with s.at(.7, 0, 1.0, ry=PI): s.m('vinyl', '#222222'); R(s, 0, .3, 0, .5, .15, .5, .04); R(s, 0, .4, -.25, .5, .8, .12, .04)
        with s.at(.7, 1.05, .6, rx=1.0): s.m('rubber', '#111111'); ring3(s, 0, 0, 0, .22, .02)
        text(s, 'LONDON', 0, 2.02, .01, .09, .8, 'glow', '#c08020', bold=.03)
    s.solid(-w, z0 - .3, w, z0 + .5, 1)
    # the back, with the washroom in the east corner
    with s.at(0, 0, z1, ry=PI): s.m('plastic', '#4a4644'); s.quad((-w, 0, 0), (w, 0, 0), (w, H, 0), (-w, H, 0))
    L = Rm(s, .3, 4.8, 1.28, 5.98, 2.0)
    L.gap('w', 5.4, .7, 1.9)
    L.shell(('plastic', '#a8b0b0'), ('lino', (.7, .7, .7)), ('plastic', '#b8bcbc'), skirt=None, th=.04)
    s.m('plastic', '#4a4644'); s.box(.26, 0, 4.76, 1.3, H, 4.8); s.box(.26, 0, 4.76, .3, H, 5.05); s.box(.26, 0, 5.75, .3, H, 6); s.box(.26, 1.9, 4.76, .3, H, 6)
    with L.on('e', 5.4):
        s.m('plastic', '#a8b0b0'); Q(s, -.6, 0, .6, 2.0, .08)
        with s.at(0, 0, .085): bill(s, 'nosmoking', 0, 1.72, .26, tape=False)
        with s.at(0, 0, -.05, sc=.85): toilet_(s)
    with L.on('n', .75):
        s.m('metal', '#aaaaaa'); s.box(-.25, .85, 0, .25, .9, .22); s.m('metal', '#555555'); F(s, -.12, .05, .12, .18, .902)
        s.m('plastic', '#e8e8e8'); R(s, 0, 1.4, .08, .22, .22, .16, .03)
    s.light(.8, 1.8, 5.4, '#e0f0ff', .7, 3)
    for z in (-3.5, -.5, 2.5): s.light(0, 1.9, z, '#ffb070', .5, 4.5, 'lamp' if z == -.5 else 'fill')
    s.light(0, 1.8, .5, '#ffb070', .5, 5, 'fill')
    # outside: a strip of motorway, and a second one well off to the east for shots of the coach from outside
    with fine(s, 0):
        s.m('asphalt'); F(s, -30, -150, 30, 150, -1.3); F(s, 60, -200, 120, 200, -1.3)
        s.m('matte', '#c8c8c0')
        for x in (-1.8, 1.8, 5.4):
            for z in range(-140, 140, 9): F(s, x - .07, z, x + .07, z + 3, -1.29)
        for x in (84.6, 95.4): F(s, x - .1, -200, x + .1, 200, -1.29)

    # gang seats: rows at z = -4.5 + .95*k -> k=5: .25, k=6: 1.2
    za, zb = -4.5 + .95 * 5, -4.5 + .95 * 6
    anc(s, 't0', -.54, za, N); anc(s, 't1', .54, za, N); anc(s, 't2', -.54, zb, N); anc(s, 't3', .54, zb, N)
    anc(s, 't4', -1.02, za, N); anc(s, 't5', 1.02, zb, N)
    for i, (x, k) in enumerate(((-1.02, 2), (.54, 2), (1.02, 1), (-.54, 8), (1.02, 8), (-1.02, 0), (.54, 7))): anc(s, f'p{i}', x, -4.5 + .95 * k, N)
    anc(s, 'loo', .82, 5.45, W_); anc(s, 'f0', -.54, -1.0, S_); anc(s, 'f1', -1.02, -1.0, S_); anc(s, 'driver', .7, -5.0, N)
    anc(s, 'start', 0, 3.5, N); anc(s, 'door', 0, -4.8, N); anc(s, 'mid', 0, -1.5, S_); anc(s, 'mid2', 0, -2.5, N)
    for i in range(6): anc(s, f's{i}', 0, -3 + i, N)
    return done(s, check=False)
