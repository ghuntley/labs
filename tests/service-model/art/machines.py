"""Non-humanoid machines and vehicles."""
from body import *

GOLD, STEEL, IRON, BLACK, WHITE = '#c8a050', '#8d9196', '#3a3c40', '#1c1c1e', '#e4e2dc'


def mach(name, drive, bones=(), ao=.4, grime=.2, rust=0, detail=1, **extra):
    """bones: (name, parent, pos); 'body' is always the root."""
    names, par, J = ['body'], [-1], {'body': V(0, 0, 0)}
    for n, p, pos in bones: names.append(n); par.append(names.index(p)); J[n] = V(pos)
    m = Model(name, J, names, par); m.extra.update(drive=drive, grime=grime, rust=rust, detail=detail, **extra)
    m.opts = dict(ao_dist=ao, rays=16)
    return m


def wheel(m, name, c, r, w, tyre='#1a1a1a', hub='#9a9a9a', n=18):
    c = V(c)
    if name not in m.J: m.addbone(name, 'body', c)
    with m.on(name):
        m.add(along_x([(-w / 2, r * .7, r * .7), (-w / 2, r * .92, r * .92), (-w * .35, r, r), (w * .35, r, r), (w / 2, r * .92, r * .92), (w / 2, r * .7, r * .7)], c, n=n), tyre, 'rubber')
        m.add(along_x([(-w * .52, r * .6, r * .6), (w * .52, r * .6, r * .6)], c, n=12), hub, 'metal')
        for i in range(5):
            a = i * 1.2566; m.add(box(w * 1.08, r * .12, r * .12, c + V(0, math.cos(a) * r * .38, math.sin(a) * r * .38)), '#333333', 'metal')


def leg4(m, i, a, k, f, r, c, jc=IRON, k2='paint'):
    A = m.addbone(f'leg{i}', 'body', a); Bn = m.addbone(f'leg{i}b', A, k)
    m.add(rod(a, k, r, r * .8, 8), c, k2, bone=A); m.add(ball(r * 1.3, 10, 6, c=a), jc, 'metal', bone=A)
    m.add(ball(r * 1.2, 10, 6, c=k), jc, 'metal', bone=Bn); m.add(rod(k, f, r * .8, r * .4, 8), c, k2, bone=Bn)
    m.add(cyl(r * 1.1, r * .6, 10, r * .7).move(f), jc, 'rubber', bone=Bn)


def lune():
    m = mach('lune', 'roller', [('head', 'body', (0, .95, 0)), ('arm', 'body', (.2, .6, .2))], wheel=.12)
    m.add(lathe([(.26, .2), (.3, .25), (.32, .9), (.3, .95), (0.01, .95)], 24), '#8a9096', 'metal')
    for y in (.35, .55, .75): m.add(torus(.315, .012, 24, 5).move(0, y, 0), '#70767c', 'metal')
    m.add(lathe([(.325, .58), (.327, .74)], 24), '#e8e8e8', 'paint')
    t = text('MURDER', .13, .006, bold=.002).warp(lambda p: V(math.sin(p[0] / .33) * (.332 + p[2]), .66 + p[1], math.cos(p[0] / .33) * (.332 + p[2])))
    m.add(t, '#c01818', 'paint')
    t = text('PAN-JURISDICTIONAL POLICE', .035, .004).warp(lambda p: V(math.sin(p[0] / .32) * (.325 + p[2]), .82 + p[1], math.cos(p[0] / .32) * (.325 + p[2])))
    m.add(t, '#151515', 'paint')
    for i, (x, z) in enumerate(((.22, .18), (-.22, .18), (.22, -.18), (-.22, -.18))): wheel(m, f'w{i}', (x, .12, z), .12, .08)
    with m.on('head'):
        m.add(lathe([(.33, .95), (.33, .98), (.25, 1.08), (.1, 1.13), (.01, 1.14)], 24), '#6a7078', 'metal')
        m.add(cyl(.06, .1, 12, .05, y0=1.12), '#3060ff', 'glow', .7)
        m.add(box(.25, .06, .1, (0, 1.02, .27), .01), BLACK, 'lens'); m.add(ball(.025, 8, 6, c=(0, 1.02, .32)), '#ff3020', 'glow', .6)
    with m.on('arm'):
        m.add(rod((.2, .6, .2), (.3, .6, .6), .015, n=6), STEEL, 'chrome'); m.add(rod((.28, .6, .6), (.28, .6, .7), .006, n=4), '#ffcc66', 'metal'); m.add(rod((.32, .6, .6), (.32, .6, .7), .006, n=4), '#ffcc66', 'metal')
    return m


def diag():
    m = mach('diag', 'roller', [('head', 'body', (0, 1.2, 0))], wheel=.1)
    m.add(box(.7, .9, .6, (0, .7, 0), .04), '#b8b4a4', 'paint', .5)
    m.add(box(.5, .35, .03, (0, .85, .3), .01), '#203028', 'screen', .5)
    m.add(box(.5, .3, .01, (0, .85, .315)), '#70ff90', 'screen', .5)
    for i in range(5): m.add(box(.4, .02, .02, (0, .4 + i * .04, .305)), '#333333', 'rubber')
    m.add(box(.72, .06, .62, (0, 1.1, 0), .01), '#a04030', 'paint')
    for i, (x, z) in enumerate(((.28, .2), (-.28, .2), (.28, -.2), (-.28, -.2))): wheel(m, f'w{i}', (x, .1, z), .1, .08)
    with m.on('head'):
        m.add(cyl(.05, .15, 8, y0=1.15), IRON, 'metal'); m.add(box(.4, .2, .25, (0, 1.38, 0), .03), '#b8b4a4', 'paint')
        for x, r in ((.09, .07), (-.1, .045)): m.add(rod((x, 1.38, .1), (x, 1.38, .22), r, n=14), IRON, 'metal'); m.add(cap((x, 1.38, .22), r * .8, (0, 0, 1), .02), '#ffcc66', 'lens', .6)
    return m


def courier():
    m = mach('courier', 'roller', [('head', 'body', (0, .7, 0))], ao=.2, wheel=.1)
    m.add(rbox(.4, .45, .35, .06, (0, .45, 0)), '#c85a2a', 'tint', .6)
    m.add(box(.3, .2, .02, (0, .45, .18), .005), '#f0f0e8', 'paint')
    m.add(prism([(-.1, .06), (.1, .06), (0, -.02)], .01).move(0, .45, .195), '#c85a2a', 'paint')
    wheel(m, 'w0', (.24, .12, 0), .12, .07); wheel(m, 'w1', (-.24, .12, 0), .12, .07)
    with m.on('head'):
        m.add(cyl(.03, .1, 8, y0=.67), IRON, 'metal'); m.add(ball(1, 14, 8, (.15, .1, .13), (0, .83, 0)), '#e8e4dc', 'plastic')
        m.add(ball(.03, 8, 6, c=(.05, .84, .12)), '#60e0ff', 'glow', .6, both=True)
        m.add(rod((0, .9, 0), (0, 1.1, -.05), .006, n=4), IRON, 'metal'); m.add(ball(.02, 6, 4, c=(0, 1.1, -.05)), '#ff3030', 'glow', .8)
    return m


def cleaner():
    m = mach('cleaner', 'roller', [('head', 'body', (0, .9, 0))], wheel=.1, grime=.3)
    m.add(lathe([(.3, .1), (.42, .3), (.44, .55), (.36, .8), (.2, .95), (.01, .97)], 22), '#6f8f8a', 'tint', .5)
    m.add(torus(.43, .03, 22, 6).move(0, .3, 0), BLACK, 'rubber')
    m.add(tube([(.3, .6, .2), (.5, .4, .4), (.45, .08, .55)], .04, 8, sub=3), '#333333', 'rubber')
    m.add(box(.3, .06, .12, (.45, .04, .58), .01), '#333333', 'rubber')
    for i, x in enumerate((.3, -.3)): wheel(m, f'w{i}', (x, .1, 0), .1, .08)
    with m.on('head'):
        m.add(ball(1, 14, 8, (.16, .1, .16), (0, 1.0, 0)), '#d8d8d0', 'plastic'); m.add(ball(.04, 8, 6, c=(0, 1.0, .15)), '#ffe080', 'glow', .5)
    return m


def drone():
    """Faceless kitchen drone."""
    m = mach('drone', 'hover', [('head', 'body', (0, 1.2, 0))], ao=.2, grime=.05)
    m.add(lathe([(.01, .9), (.12, .98), (.2, 1.1), (.2, 1.18), (.01, 1.2)], 20), WHITE, 'plastic')
    m.add(torus(.2, .012, 20, 5).move(0, 1.12, 0), GOLD, 'metal')
    m.add(cyl(.08, .02, 12, y0=.9), '#80c0ff', 'glow', .6)
    m.add(cyl(.26, .015, 24, y0=1.2), '#d0d4d8', 'chrome', bone='head')
    return m


def chef():
    m = mach('chef', 'roller', [('head', 'body', (0, 1.7, 0)), ('armL', 'body', (.5, 1.4, 0)), ('armR', 'body', (-.5, 1.4, 0))], grime=.1)
    m.add(rbox(.95, 1.6, .75, .08, (0, .95, 0)), '#d8dcd8', 'satin', .3)
    m.add(box(.9, .02, .02, (0, 1.2, .38)), '#555555', 'metal'); m.add(box(.04, .4, .05, (.35, 1.45, .4), .01), STEEL, 'chrome'); m.add(box(.04, .5, .05, (.35, .8, .4), .01), STEEL, 'chrome')
    m.add(box(.3, .1, .02, (-.1, 1.5, .38)), '#80d0ff', 'screen', .5)
    m.add(lathe([(.15, 1.75), (.16, 1.9), (.24, 2.0), (.2, 2.12), (.01, 2.15)], 16), '#f4f4f0', 'cloth', bone='head')
    for s, sx in (('armL', 1), ('armR', -1)):
        m.add(tube([(sx * .48, 1.4, 0), (sx * .65, 1.1, .1), (sx * .6, 1.0, .45)], .04, 8), STEEL, 'chrome', bone=s); m.add(ball(.07, 8, 6, c=(sx * .6, 1.0, .48)), IRON, 'metal', bone=s)
    return m


def crab():
    """Groundskeeper."""
    m = mach('crab', 'walker', [('head', 'body', (0, .9, .6))], stride=1.6, grime=.4)
    G = groups(m, 'vines')
    m.add(ball(1, 22, 10, (.95, .42, .75), (0, .9, 0)), '#4f6a48', 'paint', .7)
    m.add(ball(1, 16, 6, (.7, .2, .55), (0, .65, 0)), IRON, 'metal')
    m.add(torus(.9, .04, 24, 6).scale(1, 1, .8).move(0, .85, 0), '#c8a030', 'paint')
    for i in range(6):
        sx = 1 if i % 2 == 0 else -1; z = (.45, 0, -.45)[i // 2]
        leg4(m, i, (sx * .7, .85, z), (sx * 1.25, 1.25, z * 1.5), (sx * 1.5, 0, z * 1.9), .07, '#4f6a48')
    with m.on('head'):
        for sx in (1, -1):
            m.add(rod((sx * .2, .95, .6), (sx * .25, 1.3, .75), .03, n=6), IRON, 'metal'); m.add(ball(.08, 10, 6, c=(sx * .25, 1.33, .76)), '#ffe0a0', 'lens', .5)
            m.add(tube([(sx * .5, .8, .55), (sx * .7, .7, 1.0), (sx * .45, .6, 1.25)], .06, 8), '#4f6a48', 'paint')
            m.add(prism([(0, 0), (.3, .03), (0, .06)], .02).rot(0, -90).move(sx * .45, .6, 1.22), STEEL, 'chrome'); m.add(prism([(0, 0), (.3, -.03), (0, -.06)], .02).rot(0, -90).move(sx * .45, .6, 1.22), STEEL, 'chrome')
    R = random.Random(2)
    for i in range(14):
        a = R.uniform(0, 6.28); pts = [(math.cos(a + t * 2) * (1.6 - t * 1.4), t * 1.35, math.sin(a + t * 2) * (1.4 - t * 1.2)) for t in np.linspace(0, 1, 6)]
        m.add(tube(pts, .025, 5, .01, sub=2), '#3e5a2a', 'cloth', grp=G['vines'])
        for p in pts[1:5]: m.add(ball(.07, 6, 4, (1, .3, 1), p), R.choice(['#4a6a30', '#5a7a38', '#d8c0e0', '#e8d060']), 'cloth', grp=G['vines'])
    return m


def steed():
    """The librarians' gilded cherry-picker mount."""
    m = mach('steed', 'walker', [('lift', 'body', (0, 1.2, 0))], stride=2.2, grime=.1, seat=[0, 1.45, 0])
    m.add(along_z([(-.9, .3, .15), (-.7, .45, .25), (.6, .45, .25), (.9, .35, .22), (1.0, .25, .15)], (0, 1.05, 0), n=16, e=3.5, sub=1), WHITE, 'satin', .3)
    m.add(along_z([(-.92, .31, .04), (-.7, .465, .05), (.6, .465, .05), (1.01, .26, .04)], (0, 1.05, 0), n=16, e=3.5), GOLD, 'gilt')
    m.add(box(.4, .3, .03, (0, 1.05, 1.01), .01), '#f0e8d0', 'cloth')
    for dy in (-.16, .16): m.add(rod((-.24, 1.05 + dy, 1.02), (.24, 1.05 + dy, 1.02), .03, n=8), GOLD, 'metal')
    m.add(text('CLA', .15, .01, bold=.003).move(0, 1.05, 1.03), '#7a1e1e', 'paint')
    for i in range(4):
        sx = 1 if i % 2 == 0 else -1; z = .6 if i < 2 else -.6
        leg4(m, i, (sx * .42, 1.0, z), (sx * .62, .6, z * 1.25), (sx * .62, 0, z * 1.1), .11, WHITE, GOLD, 'satin')
    for sx in (.3, -.3):
        m.add(rod((sx, 1.25, -.5), (sx, 1.38, .5), .03, n=6), STEEL, 'chrome'); m.add(rod((sx, 1.25, .5), (sx, 1.38, -.5), .03, n=6), STEEL, 'chrome')
    with m.on('lift'):
        m.add(box(1.0, .08, 1.4, (0, 1.41, 0), .02), WHITE, 'satin')
        pts = [(.48, 2.0, .68), (.48, 2.0, -.68), (-.48, 2.0, -.68), (-.48, 2.0, .68)]
        m.add(tube(pts, .025, 6), GOLD, 'metal')
        for p in pts: m.add(rod((p[0], 1.45, p[2]), p, .022, n=6), GOLD, 'metal')
    return m


def kevin():
    """Fixit Kevin, a repair spider with a saw for a face."""
    m = mach('kevin', 'walker', [('head', 'body', (0, .8, .45))], stride=1.4, grime=.4)
    m.add(ball(1, 16, 10, (.4, .3, .55), (0, .85, -.1)), '#d8a020', 'tint', .7)
    m.add(rbox(.4, .25, .4, .05, (0, 1.1, -.2)), '#444444', 'metal')
    for i in range(8):
        sx = 1 if i % 2 == 0 else -1; z = (.3, .1, -.15, -.35)[i // 2]
        leg4(m, i, (sx * .3, .85, z), (sx * .8, 1.35, z * 2), (sx * 1.1, 0, z * 2.8), .045, '#d8a020', IRON, 'tint')
    m.add(ball(.25, 12, 8, c=(0, .8, .5)), '#444444', 'metal', bone='head')
    for i in range(4): m.add(ball(.035, 6, 4, c=(-.12 + i * .08, .98, .66)), '#ff4020', 'glow', .7, bone='head')
    saw = ngon(.32, 24); saw = [(x * (1 if i % 2 else .85), y * (1 if i % 2 else .85)) for i, (x, y) in enumerate(saw)]
    m.add(prism(saw, .015).rot(0, 90).move(0, .8, .9), '#c0c4c8', 'chrome', bone='head')
    return m


def bug():
    m = mach('bug', 'critter', [('head', 'body', (0, .15, .15))], ao=.1, grime=.4)
    m.add(ball(1, 10, 6, (.12, .08, .18), (0, .15, 0)), '#6a5a48', 'metal')
    m.add(ball(.06, 8, 6, c=(0, .15, .2)), '#ff5020', 'glow', .5, bone='head')
    for i in range(6):
        sx = 1 if i % 2 == 0 else -1; z = (.1, 0, -.1)[i // 2]; b = m.addbone(f'leg{i}', 'body', (sx * .08, .15, z))
        m.add(tube([(sx * .08, .15, z), (sx * .2, .22, z * 1.5), (sx * .26, 0, z * 2)], .012, 4), IRON, 'metal', bone=b)
    m.opts = dict(ao_dist=.1, rays=8, lod=0)
    return m


def gunbug():
    """Specialist Butcherboy."""
    m = mach('gunbug', 'walker', [('head', 'body', (0, 1.0, 0))], stride=1.6, grime=.5, rust=.3)
    m.add(rbox(.8, .5, 1.2, .1, (0, .9, 0)), '#5a5e48', 'paint', .9)
    for i in range(6):
        sx = 1 if i % 2 == 0 else -1; z = (.45, 0, -.45)[i // 2]
        leg4(m, i, (sx * .35, .9, z), (sx * .9, 1.3, z * 1.5), (sx * 1.15, 0, z * 1.9), .06, '#6b5a44')
    with m.on('head'):
        m.add(rbox(.6, .5, .8, .08, (0, 1.35, -.1)), '#4e5458', 'paint', .9)
        m.add(rod((0, 1.35, .2), (0, 1.35, 2.0), .13, .1, 14), '#3a3a3c', 'metal')
        for z in (.6, 1.0, 1.4): m.add(rod((0, 1.35, z), (0, 1.35, z + .08), .16, n=14), '#6b5a44', 'metal')
        m.add(rod((0, 1.35, 1.9), (0, 1.35, 2.15), .16, n=12), '#2a2a2a', 'metal')
        m.add(ball(.08, 8, 6, c=(.25, 1.6, .2)), '#ff3020', 'lens', .9); m.add(ball(.06, 8, 6, c=(-.2, 1.62, .25)), '#ff3020', 'lens', .9)
    return m


def dog():
    m = mach('dog', 'critter', [('head', 'body', (0, .6, .35)), ('tail', 'body', (0, .55, -.4))], ao=.2, grime=.5)
    m.add(along_z([(-.45, .08, .1), (-.3, .13, .15), (.1, .13, .16), (.3, .14, .18), (.4, .08, .1)], (0, .55, 0), n=12, sub=1), '#6e5e4c', 'fur')
    m.add(tube([(0, .58, .32), (0, .75, .45)], .08, 8), '#6e5e4c', 'fur', bone='head')
    m.add(along_z([(.38, .08, .08), (.5, .1, .1), (.6, .06, .06), (.72, .04, .04)], (0, .78, 0), n=10, sub=1), '#6e5e4c', 'fur', bone='head')
    m.add(cyl(.04, .1, 6, .005).move(.06, .85, .45), '#5a4a3c', 'fur', bone='head', both=True)
    m.add(tube([(0, .58, -.42), (0, .5, -.6), (0, .35, -.7)], .03, 6, .01, sub=2), '#6e5e4c', 'fur', bone='tail')
    for i in range(4):
        sx = 1 if i % 2 == 0 else -1; z = .28 if i < 2 else -.32; b = m.addbone(f'leg{i}', 'body', (sx * .08, .5, z))
        m.add(rod((sx * .08, .5, z), (sx * .08, 0 if i else .15, z + (0 if i else .08)), .045, .03, 6), '#6e5e4c', 'fur', bone=b)
    return m


def rat():
    m = mach('rat', 'critter', [('tail', 'body', (0, .06, -.12))], ao=.05)
    m.add(along_z([(-.13, .02, .02), (-.05, .06, .055), (.06, .05, .045), (.15, .01, .01)], (0, .06, 0), n=8, sub=1), '#4a4038', 'fur')
    m.add(tube([(0, .05, -.12), (.03, .02, -.25), (-.02, .01, -.38)], .008, 4, .003, sub=2), '#8a6a60', 'skin', bone='tail')
    m.opts = dict(ao_dist=.05, rays=0, lod=0)
    return m


def bird():
    m = mach('bird', 'critter', [('wingL', 'body', (.05, 0, 0)), ('wingR', 'body', (-.05, 0, 0))])
    m.add(along_z([(-.3, .02, .01), (-.1, .06, .06), (.1, .06, .06), (.22, .03, .03), (.28, .005, .005)], n=6), '#1e1c1c', 'fur')
    m.add(Geo([(.05, 0, .1), (.6, 0, .05), (.5, 0, -.12), (.05, 0, -.1)], [(0, 1, 2, 3)]), '#1e1c1c', 'fur', bone='wingL', both=True, two=True)
    m.opts = dict(rays=0, lod=0)
    return m


def hauler():
    """A haulage unit: cab and corrugated container."""
    m = mach('hauler', 'vehicle', ao=1.2, grime=.45, rust=.15, detail=.4, wheel=.55)
    G = groups(m, 'box', 'empty', 'seven', 'reefer')
    C = '#b0b0b0'
    m.add(box(1.0, .3, 11, (0, .95, -1.5), .03), '#2a2a2a', 'metal')
    # cab
    m.add(along_z([(2.2, 1.25, (1.3, 1.1)), (3.6, 1.25, (1.3, 1.1)), (4.3, 1.2, (1.0, 1.1)), (4.6, 1.1, (.2, 1.05)), (4.7, 1.0, (-.2, -.95))], (0, 2.1, 0), n=20, e=5), C, 'tint', .7)
    m.add(box(2.2, .7, .1, (0, 2.75, 4.42), .03).rot(-22, about=(0, 2.75, 4.42)), '#10161c', 'lens', 0)
    m.add(box(1.8, .12, .05, (0, 2.75, 4.5)).rot(-22, about=(0, 2.75, 4.42)), '#ffd080', 'glow', .6)
    m.add(box(1.6, .8, .1, (0, 1.6, 4.7), .02), '#222222', 'metal')
    for i in range(6): m.add(box(1.5, .04, .05, (0, 1.3 + i * .12, 4.76)), STEEL, 'chrome')
    m.add(box(2.5, .3, .4, (0, .9, 4.65), .05), '#555555', 'metal')
    m.add(box(.4, .2, .1, (.95, 1.3, 4.72), .03), '#fff0d0', 'glow', .8, both=True)
    m.add(rod((1.3, 1.2, 2.3), (1.3, 4.0, 2.3), .09, n=10), STEEL, 'chrome', both=True)
    m.add(box(.3, .06, .8, (1.35, .7, 3.0)), STEEL, 'metal', both=True)
    m.add(rod((1.3, 1.4, 3.3), (1.3, 2.4, 3.3), .025, n=6), STEEL, 'chrome', both=True)
    m.add(box(1.6, .15, .3, (0, 3.45, 3.6), .03), '#ff9020', 'glow', .4)
    i = 0
    for z in (3.9, .6, -.7, -5.0, -6.3):
        for sx in (1, -1): wheel(m, f'w{i}', (sx * 1.05, .55, z), .55, .45, n=16); i += 1
    # chassis furniture
    for z in (-.05, -5.65):
        m.add(box(.6, .05, 2.6, (1.05, 1.14, z)), '#2a2a2a', 'rubber', both=True); m.add(box(.5, .6, .03, (1.05, .7, z - 1.3)), '#1a1a1a', 'rubber', both=True)
    m.add(rod((.95, .8, 1.3), (.95, .8, 2.9), .3, n=14), STEEL, 'chrome', both=True)
    m.add(box(.5, .5, 1.4, (.95, .8, -2.8), .03), '#3a3c40', 'metal', both=True)
    m.add(box(2.4, .18, .15, (0, .75, -6.95), .02), '#444444', 'metal'); m.add(box(.35, .14, .05, (.95, .95, -7.02)), '#ff2010', 'glow', .6, both=True)
    for j in range(8): m.add(box(2.3, .1, .12, (0, 1.1, -6.6 + j * 1.15)), '#2a2a2a', 'metal')
    def container(g, c, k='tint'):
        m.group = g
        m.add(box(2.5, 2.7, 8.6, (0, 2.55, -2.6), .03), c, k, .8)
        for j in range(28):
            z = -6.7 + j * .3; m.add(box(.06, 2.5, .14, (1.26, 2.55, z)), c, k, .8, both=True)
        for y in (1.25, 3.85): m.add(box(2.6, .12, 8.7, (0, y, -2.6)), '#444444', 'metal')
        for x in (-.6, -.3, .3, .6): m.add(rod((x, 1.3, -6.95), (x, 3.8, -6.95), .03, n=6), STEEL, 'metal')
    container(G['box'], '#a8a8a8')
    m.group = G['seven']
    for sx in (1, -1):
        m.add(box(.04, 1.0, 6.4, (sx * 1.31, 2.6, -2.6)), '#e8e4d4', 'paint')
        m.add(text('HOTHOUSE AGRICULTURAL\nPRODUCE', .42, .01).rot(0, 90 * sx).move(sx * 1.335, 2.6, -2.6), '#2e5a2a', 'paint')
    m.group = G['reefer']
    m.add(box(2.0, 1.8, .5, (0, 2.8, 1.95), .05), '#d8d8d8', 'paint', .8)
    for sx in (1, -1): m.add(text('PERISHABLES', .7, .01).rot(0, 90 * sx).move(sx * 1.31, 2.7, -2.6), '#204a8a', 'paint')
    m.group = G['empty']
    R = random.Random(14)
    m.add(box(2.5, .16, 8.6, (0, 1.26, -2.6), .02), '#3a3a3a', 'metal')
    for j in range(10): m.add(box(.235, .06, 8.56, (-1.125 + j * .25, 1.37, -2.6)), R.choice(['#6a5440', '#5e4a38', '#745c44', '#54443a']), 'wood', .8)
    m.add(box(.08, .22, 8.7, (1.27, 1.3, -2.6), .01), '#8a8a8a', 'tint', .8, both=True)
    for j in range(8): m.add(box(.06, .08, .16, (1.32, 1.3, -6.3 + j * 1.05)), '#ff9020' if j < 7 else '#ffffff', 'glow', .3, both=True)
    for j in range(6): m.add(box(.1, .7, .1, (1.22, 1.72, -6.6 + j * 1.6), .01), '#444444', 'metal', both=True)
    m.add(box(.05, .06, 8.1, (1.22, 2.05, -2.6)), '#444444', 'metal', both=True); m.add(box(.05, .05, 8.1, (1.22, 1.72, -2.6)), '#444444', 'metal', both=True)
    # headboard and a little freight, clear of the passengers
    m.add(box(2.5, 1.6, .1, (0, 2.2, 1.65), .02), '#8a8a8a', 'tint', .8)
    for j in range(5): m.add(box(2.4, .08, .06, (0, 1.7 + j * .28, 1.58)), '#555555', 'metal')
    for x, z, s, y in ((-.6, .9, .9, 0), (.55, .95, .8, 0), (-.55, .9, .6, .9), (.6, .0, .7, 0)):
        m.add(box(s, s, s, (x, 1.4 + y + s / 2, z), .02).rot(0, R.uniform(-8, 8), about=(x, 0, z)), R.choice(['#7a6040', '#6a5a48', '#4e5a48']), 'wood', .8)
        m.add(box(s + .03, .08, s + .03, (x, 1.4 + y + s * .5, z)), '#3a3028', 'wood')
    for x in (-.8, -.15): m.add(cyl(.3, .9, 14, b=.02, y0=1.4).move(x, 0, -.1), R.choice(['#7a3a2a', '#3a5a6a']), 'paint', .9); m.add(torus(.3, .02, 14, 4).move(x, 1.85, -.1), '#333333', 'metal')
    m.add(rbox(2.0, .5, 1.0, .15, (0, 1.65, -6.3), 2), '#5a6048', 'cloth', .8)
    for x in (-.6, .6): m.add(box(.06, .54, 1.04, (x, 1.66, -6.3)), '#c8a030', 'cloth')
    m.group = 0
    return m


def car():
    """The Edison-Marconi, a vintage open tourer."""
    m = mach('car', 'vehicle', ao=.6, grime=.02, detail=.6, wheel=.42)
    C = '#5a1a1e'
    m.add(along_z([(-2.3, .5, .2), (-2.1, .75, (.35, .3)), (-1.2, .8, (.4, .35)), (.4, .78, (.4, .35)), (.7, .55, (.38, .3)), (1.9, .42, (.33, .28)), (2.15, .38, (.3, .25))], (0, .85, 0), n=20, e=3.2, sub=2), C, 'tint', .05)
    m.add(box(1.3, .2, 1.7, (0, 1.2, -.6), .05), '#2a1a14', 'leather')  # cockpit well
    for z in (-.25, -1.15):
        m.add(rbox(1.25, .18, .5, .07, (0, 1.3, z)), '#ece6d8', 'leather'); m.add(rbox(1.25, .5, .16, .07, (0, 1.55, z - .28)), '#ece6d8', 'leather')
    m.add(box(1.3, .4, .03, (0, 1.5, .45)).rot(-15, about=(0, 1.3, .45)), '#8090a0', 'lens', 0)
    m.add(tube([(-.66, 1.28, .45), (-.66, 1.7, .34), (.66, 1.7, .34), (.66, 1.28, .45)], .02, 6), '#d8dce0', 'chrome')
    m.add(torus(.18, .015, 16, 5).rot(60).move(-.35, 1.5, .2), '#3a2418', 'wood')
    m.add(rbox(.7, .75, .12, .05, (0, .95, 2.2)), '#d8dce0', 'chrome')
    for i in range(9): m.add(box(.02, .6, .02, (-.24 + i * .06, .95, 2.265)), '#222222', 'metal')
    for sx in (1, -1):
        m.add(ball(.14, 14, 8, c=(sx * .6, 1.15, 2.05)), '#d8dce0', 'chrome'); m.add(cap((sx * .6, 1.15, 2.17), .11, (0, 0, 1), .03), '#fff4dc', 'lens', .3)
        for z in (1.45, -1.45):
            pts = [(sx * .88, .42 + math.sin(a) * .52, z + math.cos(a) * .52) for a in np.linspace(.1, 3.0, 10)]
            m.add(tube(pts, .17, 8, flat=.15, hint=(0, 1, 0)) if False else _fender(sx * .88, z), C, 'tint', .05)
        m.add(box(.3, .04, 1.9, (sx * .9, .45, 0), .01), '#1a1a1a', 'rubber')
    m.add(box(1.9, .08, .08, (0, .55, 2.4), .03), '#d8dce0', 'chrome'); m.add(box(1.9, .08, .08, (0, .55, -2.4), .03), '#d8dce0', 'chrome')
    for i, (x, z) in enumerate(((.88, 1.45), (-.88, 1.45), (.88, -1.45), (-.88, -1.45))):
        wheel(m, f'w{i}', (x, .42, z), .42, .2, hub='#d8dce0', n=22)
        m.add(along_x([(-.105, .3, .3), (.105, .3, .3)], (x, .42, z), n=20), '#eeeae0', 'rubber', bone=f'w{i}')
        m.add(along_x([(-.11, .22, .22), (.11, .22, .22)], (x, .42, z), n=16), '#c0c4c8', 'chrome', bone=f'w{i}')
    return m


def _fender(x, z):
    R = []
    for a in np.linspace(.05, 3.1, 14):
        R.append([(x + dx, .42 + math.sin(a) * (.53 - abs(dx) * .4), z + math.cos(a) * (.53 - abs(dx) * .4)) for dx in np.linspace(-.17, .17, 5)])
    return mod(grid(R, False), ('solid', .03))


def van(name='policevan'):
    med = name == 'medvan'
    m = mach(name, 'vehicle', ao=.6, grime=.08, detail=.6, wheel=.4)
    C = '#e6e6e0' if med else '#1e2a44'; T = '#b8241e' if med else '#e4e4e0'
    # side profile (z, y) extruded across the width
    prof = [(-2.4, .45), (2.45, .45), (2.55, .7), (2.5, 1.15), (2.05, 1.35), (1.35, 2.15), (1.1, 2.3), (-2.3, 2.3), (-2.4, 2.2)]
    body = prism(prof, 2.0, .12, 3).rot(0, -90)
    cuts = [('cut', rod((-1.3, .4, z), (1.3, .4, z), .5, n=20)) for z in (1.55, -1.5)]
    m.add(mod(body, *cuts), C, 'paint', .4, sharp=35)
    m.add(box(1.5, .5, 4.4, (0, .6, 0)), '#151515', 'rubber')
    # glazing
    m.add(mod(grid([[(-.9, 1.42, 2.005), (.9, 1.42, 2.005)], [(-.86, 2.1, 1.41), (.86, 2.1, 1.41)]], False), ('solid', .03, 0)), '#0e141a', 'lens', 0)
    side = [(1.0, 1.42), (1.85, 1.42), (1.35, 2.02), (1.0, 2.02)]
    m.add(prism(side, .02).rot(0, -90).move(1.0, 0, 0), '#0e141a', 'lens', 0, both=True)
    if med: m.add(prism([(-1.9, 1.5), (-.9, 1.5), (-.9, 1.98), (-1.9, 1.98)], .02).rot(0, -90).move(1.0, 0, 0), '#0e141a', 'lens', 0, both=True)
    else:
        for i in range(6): m.add(box(.03, .3, .05, (1.0, 1.95, -2.0 + i * .12)), '#0e141a', 'lens', 0, both=True)
    # livery and seams
    m.add(box(.02, .22, 2.0, (1.003, 1.12, .02)), T, 'paint', both=True); m.add(box(.02, .22, .4, (1.003, 1.12, -2.18)), T, 'paint', both=True)
    m.add(box(.02, .06, 4.3, (1.003, 1.3, -.2)), '#e0b020' if med else '#c8a020', 'paint', both=True)
    for z in (.95, -.3):
        m.add(box(.012, 1.6, .015, (1.004, 1.35, z)), '#15171a', 'rubber', both=True)
    m.add(box(.04, .04, .16, (1.01, 1.36, 1.15)), '#222222', 'metal', both=True)
    for sx in (1, -1):
        if med:
            m.add(box(.02, .5, .16, (sx * 1.005, 1.75, .3)) + box(.02, .16, .5, (sx * 1.005, 1.75, .3)), T, 'paint')
            m.add(text('MEDICAL', .16, .01, bold=.004).rot(0, 90 * sx).move(sx * 1.012, 1.12, .1), '#f0f0f0', 'paint')
        else: m.add(text('POLICE', .42, .01, bold=.01).rot(0, 90 * sx).move(sx * 1.005, 1.68, -.4), '#e8e8e8', 'paint')
    m.add(rod((1.0, 1.5, 1.8), (1.15, 1.55, 1.8), .015, n=5), BLACK, 'rubber', both=True); m.add(rbox(.06, .22, .14, .02, (1.17, 1.6, 1.8), 2), BLACK, 'satin', both=True)
    # front and rear
    m.add(rbox(2.08, .26, .3, .08, (0, .55, 2.48), 2), '#2a2c30', 'satin'); m.add(rbox(2.08, .24, .25, .06, (0, .55, -2.42), 2), '#2a2c30', 'satin')
    m.add(box(.9, .26, .05, (0, .95, 2.53), .02), '#15171a', 'rubber')
    for i in range(4): m.add(box(.84, .02, .03, (0, .86 + i * .06, 2.56)), STEEL, 'chrome')
    m.add(rbox(.36, .16, .08, .03, (.72, 1.0, 2.51), 2), '#fff0d0', 'glow', .5, both=True)
    m.add(box(.14, .5, .05, (.88, 1.2, -2.41), .02), '#c01810', 'glow', .2, both=True)
    m.add(box(.015, 1.5, .02, (0, 1.45, -2.405)), '#15171a', 'rubber'); m.add(box(.6, .45, .03, (.42, 1.75, -2.405), .01), '#0e141a', 'lens', 0, both=True)
    m.add(box(2.0, .2, .02, (0, 1.12, -2.405)), T, 'paint')
    m.add(text('MEDICAL' if med else 'POLICE', .2, .01, bold=.005).rot(0, 180).move(0, 1.12, -2.42), '#f0f0f0' if med else '#1e2a44', 'paint')
    # light bar
    m.add(box(1.5, .06, .3, (0, 2.33, .7), .02), '#222222', 'metal')
    m.add(rbox(.6, .14, .26, .05, (.42, 2.42, .7), 2), '#ff2020', 'glow', .8); m.add(rbox(.6, .14, .26, .05, (-.42, 2.42, .7), 2), '#ff2020' if med else '#2050ff', 'glow', .8)
    for i, (x, z) in enumerate(((.86, 1.55), (-.86, 1.55), (.86, -1.5), (-.86, -1.5))): wheel(m, f'w{i}', (x, .4, z), .4, .28, n=20)
    return m


def tank():
    """Urban Tactical Unit One, a.k.a. Filthwagon."""
    m = mach('tank', 'vehicle', [('turret', 'body', (0, 1.5, 0)), ('gun', 'turret', (0, 1.95, 1.2))], ao=1, grime=.5, detail=.5, wheel=.4)
    B, K2 = '#2c4468', '#1c1e22'
    m.add(prism([(-3, .5), (2.6, .5), (3.3, 1.1), (2.4, 1.5), (-3, 1.5)], 2.4, .05).rot(0, -90), B, 'paint', .7)
    for sx in (1, -1):
        m.add(prism(rrect(6.2, 1.0, .45), .7, .05).rot(0, 90).move(sx * 1.5, .55, 0), '#1a1a1a', 'rubber')
        m.add(box(.1, .5, 6.0, (sx * 1.9, 1.05, 0), .02), K2, 'paint', .7)
        for j in range(6): m.add(along_x([(-.05, .32, .32), (.05, .32, .32)], (sx * 1.86, .45, -2.4 + j * .96), n=12), '#444444', 'metal')
        m.add(text('FILTHWAGON', .36, .01, bold=.01).rot(0, 0, 4).rot(0, 90 * sx).move(sx * 1.96, 1.05, 0), '#e8d040', 'paint')
        m.add(box(.3, .2, .1, (sx * .9, 1.3, 2.95), .03), '#fff0d0', 'glow', .7)
    with m.on('turret'):
        m.add(loft([(1.5, 1.3, (1.5, 1.6)), (2.0, 1.2, (1.3, 1.5)), (2.35, .9, (1.0, 1.2))], n=8, e=3), B, 'paint', .7, sharp=30)
        m.add(cyl(.35, .2, 12, y0=2.35).move(.5, 0, -.4), K2, 'paint'); m.add(rod((-.6, 2.3, -1), (-.7, 4, -1.3), .015, .005, 4), IRON, 'metal')
        m.add(box(.3, .3, .6, (1.35, 1.95, 0), .03), K2, 'metal', both=True)
    with m.on('gun'):
        m.add(box(.7, .5, .5, (0, 1.95, 1.35), .05), K2, 'paint')
        m.add(rod((0, 1.95, 1.5), (0, 1.95, 5.2), .13, .1, 14), '#30343a', 'metal'); m.add(rod((0, 1.95, 3), (0, 1.95, 3.6), .17, n=14), '#30343a', 'metal')
        m.add(rod((0, 1.95, 5.0), (0, 1.95, 5.4), .16, n=12), '#30343a', 'metal')
    return m


def train():
    m = mach('train', 'vehicle', ao=1, grime=.4, detail=.5, wheel=.4)
    m.add(along_z([(-9, 1.35, 1.4), (-8.8, 1.45, 1.5), (8.8, 1.45, 1.5), (9, 1.35, 1.4)], (0, 2.1, 0), n=20, e=6), '#9aa0a4', 'metal', .8)
    m.add(box(2.94, .3, 17.8, (0, 1.3, 0)), '#8a2a2a', 'paint', .8)
    R = random.Random(4)
    for sx in (1, -1):
        for j in range(8):
            z = -7.7 + j * 2.2
            if j % 3 == 1: m.add(box(.04, 2.1, 1.4, (sx * 1.46, 1.9, z)), '#70767a', 'metal')
            m.add(box(.05, .9, 1.5 if j % 3 != 1 else 1.0, (sx * 1.465, 2.5, z)), '#d8e8c8', 'glow', .15)
        for j in range(18):
            m.add(ball(1, 8, 4, (.02, R.uniform(.15, .4), R.uniform(.3, .9)), (sx * 1.47, R.uniform(1.1, 1.9), R.uniform(-8, 8))), R.choice(['#c04080', '#40a0c0', '#e0c040', '#60c060', '#e06030']), 'paint')
    for z in (-6, 6): m.add(box(2.2, .6, 2.6, (0, .4, z), .05), '#222222', 'metal')
    return m


def king():
    """King Ubot, a hundred torsos welded into one."""
    R = random.Random(8)
    pal = ['#5a5e48', '#6b5a44', '#4e5458', '#7a4a32', '#666a5e', '#8a7a5a', '#3e4246']
    arms = [(3.6, 5.5, 1.5), (-3.6, 5.5, 1.5), (4.2, 3.8, .5), (-4.2, 3.8, .5), (0, 8.2, -1)]
    bones = [('head', 'body', (0, 6.2, 3.3)), ('mawL', 'body', (2.2, 3.5, 3.2)), ('mawR', 'body', (-2.2, 3.5, 3.2))]
    ends = []
    for i, a in enumerate(arms):
        a = V(a); d = unit(V(a[0] * .5, .3 if i == 4 else -.2, 1.5)); b = a + d * 2.6 + V(0, .8, 0); c = b + unit(V(a[0] * .1, -.3, 2)) * 2.6
        bones += [(f'arm{i}', 'body', a), (f'arm{i}b', f'arm{i}', b)]; ends.append((a, b, c))
    m = mach('king', 'king', bones, ao=2.5, grime=.5, rust=.3, detail=.25)
    G = groups(m, 'whole', 'stump')
    m.group = G['whole']
    core = mod(ball(1, 24, 14, (4.4, 3.8, 3.8), (0, 4.6, -.4)), ('disp', .8, 1.5))
    m.add(core, '#3a3834', 'rust', .8)
    for i in range(150):
        u, v = R.uniform(0, 6.283), R.uniform(-.7, 1.4)
        d = V(math.cos(v) * math.cos(u), math.sin(v), math.cos(v) * math.sin(u))
        if d[2] > .6 and abs(d[0]) < .5 and d[1] < .55: continue
        p = V(0, 4.6, -.4) + d * V(4.4, 3.8, 3.8); s = R.uniform(.5, 1.3)
        t = R.random()
        g = rbox(s, s * 1.3, s * .7, s * .2, n=1) if t < .5 else cyl(s * .4, s * 1.4, 8, y0=-s * .7) if t < .8 else ball(s * .5, 8, 6)
        m.add(g.xf(M4(frame(d + V(R.uniform(-.5, .5), R.uniform(-.5, .5), 0)), p)), R.choice(pal), R.choice(['paint', 'paint', 'metal', 'rust']), .9)
    for i in range(10):
        a = R.uniform(3.4, 6.0); p = V(math.cos(a) * 2.5, 7.5, math.sin(a) * 2 - .8)
        m.add(rod(p, p + V(R.uniform(-.5, .5), R.uniform(1.5, 3.5), -.5), .25, .18, 8), '#333333', 'metal')
    m.add(ball(1, 12, 8, (2.2, 1.8, 1), (0, 3.6, 2.9)), '#ff6a20', 'glow', .3)
    for i in range(16): m.add(rod((R.uniform(-1.8, 1.8), R.uniform(2.2, 5), 3.2), (R.uniform(-1.8, 1.8), R.uniform(2.2, 5), 3.9), .08, .03, 5), '#555555', 'metal')
    for s, sx in (('mawL', 1), ('mawR', -1)):
        m.add(loft([(1.9, 2.3, .6), (2.8, 2.5, 1.0), (4.4, 2.5, 1.0), (5.2, 2.2, .6)], n=10, arc=(0, 90) if sx > 0 else (90, 180), caps=False, sub=2).move(0, 0, 3.0), '#5e5a4c', 'paint', .9, bone=s, two=True)
        for j in range(6): m.add(box(.5, .4, .3, (sx * R.uniform(.4, 1.8), R.uniform(2.4, 4.8), 3.9 - 0), .05), R.choice(pal), 'metal', bone=s)
    with m.on('head'):
        m.add(ball(1.1, 18, 12, c=(0, 6.2, 3.5)), '#6a6458', 'metal', .8)
        for i in range(12):
            a, b = R.uniform(-1, 1), R.uniform(-.6, .7); d = unit(V(a, b, 1)); r = R.uniform(.1, .28)
            m.add(rod(V(0, 6.2, 3.5) + d * .9, V(0, 6.2, 3.5) + d * 1.2, r * 1.2, n=10), '#222222', 'metal')
            m.add(cap(V(0, 6.2, 3.5) + d * 1.2, r, d, .06), R.choice(['#ff4020', '#ffb020', '#ff6020']), 'glow', .8)
        for i in range(9):
            a = i / 9 * 6.283; p = V(math.cos(a) * .8, 6.9, 3.5 + math.sin(a) * .8)
            m.add(cyl(.14, R.uniform(.6, 1.2), 6, .01).move(p), GOLD, 'metal', .6)
        m.add(torus(.82, .12, 18, 6).move(0, 6.95, 3.5), GOLD, 'metal', .6)
    for i, (a, b, c) in enumerate(ends):
        A, Bn = f'arm{i}', f'arm{i}b'; col_ = pal[i]
        m.add(ball(.8, 12, 8, c=a), IRON, 'metal', bone=A); m.add(rod(a, b, .5, .4, 10), col_, 'paint', .9, bone=A)
        m.add(ball(.55, 10, 8, c=b), IRON, 'metal', bone=Bn)
        d = unit(c - b)
        if i == 0: m.add(rod(b, c + d * 1.5, .45, .35, 14), '#333333', 'metal', bone=Bn); m.add(rod(c + d * 1.2, c + d * 1.7, .5, n=12), '#222222', 'metal', bone=Bn)
        elif i == 1:
            m.add(rbox(1.4, 1.4, 2.2, .1).xf(M4(frame(d) @ rotm(90), (b + c) / 2)), col_, 'paint', .9, bone=Bn)
            for j in range(7):
                o = frame(d) @ V(math.cos(j) * .4 * (j > 0), 0, math.sin(j) * .4 * (j > 0)); m.add(rod((b + c) / 2 + d * 1.0 + o, (b + c) / 2 + d * 1.15 + o, .14, n=8), '#111111', 'rubber', bone=Bn)
        elif i == 2:
            m.add(rod(b, c, .4, .3, 10), col_, 'paint', .9, bone=Bn)
            for j in (-1, 1): m.add(tube([c, c + d * .8 + V(j * .6, 0, 0), c + d * 1.6 + V(j * .1, 0, 0)], .18, 6, .05), STEEL, 'metal', bone=Bn)
        elif i == 3:
            for j in range(4): o = V(math.cos(j * 1.57) * .25, math.sin(j * 1.57) * .25, 0); m.add(rod(b + o, c + d + o, .12, n=8), '#333333', 'metal', bone=Bn)
        else: m.add(rod(b, c, .35, .25, 8), col_, 'paint', .9, bone=Bn); m.add(ball(.6, 10, 8, c=c), '#555555', 'rust', bone=Bn); m.add(ball(.25, 8, 6, c=c + d * .5), '#ff4020', 'glow', .8, bone=Bn)
    for i in range(8):
        a = i / 8 * 6.283 + .3; p = V(math.cos(a) * 3.2, 2.2, math.sin(a) * 2.8 - .4); f = V(math.cos(a) * 4.4, 0, math.sin(a) * 3.8 - .4)
        m.add(rod(p, f + V(0, .4, 0), .6, .5, 10), pal[i % 7], 'paint', .9); m.add(cyl(1.0, .5, 12, .7).move(f), '#333333', 'metal')
    m.group = G['stump']
    m.add(lathe([(3.5, 0), (4.2, 1.5), (4.8, 2.6)], 20).warp(lambda p: p + V(0, (mnoise.noise(Vector(p) * .8) * 1.5 if p[1] > 2 else 0), 0)), '#3a3834', 'rust', two=True)
    for i in range(30): m.add(box(R.uniform(.4, 1.2), R.uniform(.4, 1), R.uniform(.4, 1), b=.05, seg=1).rot(R.uniform(0, 90), R.uniform(0, 90)).move(R.uniform(-3, 3), R.uniform(.3, 1.5), R.uniform(-3, 3)), R.choice(pal), 'paint', .9)
    m.group = 0
    return m


def judge():
    """The face of God: a stern steel waldo hung from an armature rooted in the wall."""
    bones = [('head', 'body', (0, 1.72, 0)), ('armL', 'body', (.33, 1.56, 0)), ('foreL', 'armL', (.38, 1.2, 0)), ('armR', 'body', (-.33, 1.56, 0)), ('foreR', 'armR', (-.38, 1.2, 0)),
             ('legL', 'body', (.14, .95, 0)), ('legR', 'body', (-.14, .95, 0)), ('anchor', 'body', (0, 2.7, -4.3))]
    m = mach('judge', 'judge', bones, ao=.4, grime=.3, rust=.22)
    G = groups(m, 'leg', 'flags')
    S, S2, ROBE = '#9a9c9e', '#6e7074', '#4a1c22'
    F = Form([(.86, .1, .08), (.95, .19, .13), (1.1, .2, .14), (1.25, .21, (.15, .14)), (1.42, .28, (.18, .15)), (1.55, .3, (.16, .15)), (1.64, .22, .12), (1.7, .1, .09)], e=2.6)
    m.add(F.shell(.86, 1.68, -.02, 16, 8), '#2a2b2e', 'rubber')
    m.add(F.shell(1.27, 1.69, .008, 28, 10, lip=.02), S, 'metal', .6, sharp=60)
    for i in range(4): m.add(F.shell(1.0 + i * .068, 1.06 + i * .068, .004, 24, 1, lip=.02), S2 if i % 2 else S, 'metal', .6)
    m.add(F.shell(.87, .99, .01, 24, 4, lip=.02), S2, 'metal', .6)
    m.add(F.line([(1.3, 90), (1.45, 90), (1.62, 90)], .008, .01), GOLD, 'metal')
    for sg in (1, -1):
        m.add(F.line([(1.36, 90 + sg * 5), (1.38, 90 + sg * 30), (1.46, 90 + sg * 55)], .007, .01), S2, 'metal')
        for i in range(5): m.add(cap(F.pt(1.32 + i * .06, 90 + sg * 70, .008), .01, F.pt(1.4, 90 + sg * 70, 1) - F.pt(1.4, 90 + sg * 70), .008, 6), S2, 'metal')
    m.add(cap(F.front(0, 1.47, .01), .06, (0, 0, 1), .02, 20), GOLD, 'metal'); m.add(cap(F.front(0, 1.47, .028), .03, (0, 0, 1), .01, 16), '#e8a850', 'glow', .15)
    # what remains of the robe: a mantle and hanging tatters
    R = random.Random(11)
    def tatter(a0, a1, top, bot, n=8, rows=10):
        rag = [R.uniform(0, .35) for _ in range(n + 1)]; G_ = []
        for j in range(rows + 1):
            t = j / rows; row = []
            for i in range(n + 1):
                a = a0 + (a1 - a0) * i / n; y = top + (bot + rag[i] - top) * t
                p = F.pt(max(y, 1.0), a, .035); fl = max(0, 1.3 - y)
                d = unit(p * [1, 0, 1]); p = p * [1, 0, 1] + d * (fl * .16 + .012 * math.sin(a * .25 + j * .3) * (t + .3)); p[1] = y; row.append(p)
            G_.append(row)
        return grid(G_, False, flip=False)
    m.add(F.shell(1.5, 1.7, .04, 28, 6, arc=(125, 415), lip=.03), ROBE, 'cloth', .9, sharp=80)
    m.add(F.shell(1.49, 1.53, .05, 28, 1, arc=(125, 415), lip=.02), '#a8a294', 'fur', .8)
    for a0, a1, b in ((128, 165, .75), (170, 215, .45), (222, 262, .6), (268, 318, .4), (325, 360, .8), (372, 412, .65)):
        m.add(tatter(a0, a1, 1.52, b), ROBE, 'cloth', .9, two=True, sharp=80)
    for sx in (-1, 1): m.add(box(.05, .16, .01, (sx * .035, 1.56, 0)).rot(0, 0, sx * 6).warp(lambda p: F.front(p[0], p[1], .03 + p[2])), '#c8c4b8', 'cloth')  # bands
    for i in range(3): m.add(cyl(.075 - i * .005, .035, 14, y0=1.66 + i * .045), IRON, 'metal')
    hc = V(0, 1.92, .02)
    with m.on('head'):
        m.add(loft([(-.17, .03, (.07, .03)), (-.14, .08, (.11, .07)), (-.08, .105, (.125, .11)), (0, .118, (.13, .14)), (.08, .115, (.125, .14)), (.14, .085, (.09, .1)), (.175, .02, .02)], n=24, e=2.4, sub=2).move(hc), S, 'metal', .6, sharp=70)
        m.add(mod(face_shell(hc + V(0, -.01, .03), .122, .165, .118, n=32, m=28, feat=2.2, jaw=.9, lips=.6), ('solid', .012)), S, 'metal', .6, sharp=80)
        # a heavy brow, owlish gold-rimmed lenses, a stern mouth
        m.add(tube([hc + V(.012, .052, .158), hc + V(.055, .068, .15), hc + V(.1, .06, .11)], .013, 8, .008, sub=3), S, 'metal', .6, both=True)
        e = hc + V(.054, .018, .142)
        m.add(hinge(e, .04, .04, (.15, 0, 1), 20), IRON, 'metal', both=True)
        m.add(torus(.04, .009, 24, 6).rot(90).move(e + V(.004, 0, .022)), GOLD, 'metal', both=True)
        m.add(torus(.026, .004, 20, 4).rot(90).move(e + V(.004, 0, .026)), GOLD, 'metal', both=True)
        m.add(ball(.03, 14, 8, (1, 1, .4), e + V(.004, 0, .02)), '#e8a850', 'glow', .12, both=True)
        m.add(ball(.011, 8, 6, (1, 1, .5), e + V(.004, 0, .031)), '#1a1008', 'lens', 0, both=True)
        m.add(rod(hc + V(-.014, .02, .165), hc + V(.014, .02, .165), .006, n=6), GOLD, 'metal')
        m.add(tube([hc + V(-.04, -.108, .128), hc + V(0, -.098, .146), hc + V(.04, -.108, .128)], .006, 6, sub=3), '#1a1a1c', 'rubber')
        m.add(hinge(hc + V(.118, -.01, -.01), .04, .03, (1, 0, 0), 14), S2, 'metal', both=True); m.add(cap(hc + V(.133, -.01, -.01), .022, (1, 0, 0), .01), GOLD, 'metal', both=True)
        # scraps of a wig
        for i in range(16):
            if R.random() < .3: continue
            a = math.radians(160 + (i % 8) * 31.4 + (i // 8) * 12); y = .07 - (i // 8) * .09 - R.uniform(0, .03)
            p = hc + V(math.cos(a) * .125, y, math.sin(a) * .14 - .01); t = V(-math.sin(a), 0, math.cos(a))
            m.add(mod(along_x([(-.045, .02, .02), (-.035, .035, .035), (.035, .035, .035), (.045, .02, .02)], n=10), ('disp', .015, .03)).xf(M4(np.stack([t, V(0, 1, 0), np.cross(t, V(0, 1, 0))], 1), p)), '#b4b0a4', 'fur', .8)
        for sx in (-1, 1):
            for j in range(3 if sx > 0 else 1): m.add(along_x([(-.05, .02, .02), (-.04, .036, .036), (.04, .036, .036), (.05, .02, .02)], n=10).rot(0, 90).move(hc + V(sx * .14, -.06 - j * .07, -.06)), '#b4b0a4', 'fur', .8)
    for s, sx in (('L', 1), ('R', -1)):
        a, b, c = V(sx * .33, 1.56, 0), V(sx * .38, 1.2, 0), V(sx * .4, .88, 0)
        with m.on('arm' + s):
            m.add(ball(.1, 14, 10, c=a), S2, 'metal'); m.add(limb(a + V(0, .1, 0), a + V(sx * .03, -.12, 0), [(0, .04), (.3, .12), (.7, .12), (1, .09)], n=16), S, 'metal', .6)
            m.add(rod(a, b, .035, n=8), IRON, 'metal'); m.add(limb(a, b, [(.25, .06), (.35, .072), (.8, .058), (.9, .045)], n=14), S, 'metal', .6)
        with m.on('fore' + s):
            m.add(hinge(b, .05, .1), IRON, 'metal'); m.add(rod(b, c, .03, n=8), IRON, 'metal')
            m.add(limb(b, c, [(.1, .045), (.2, .065), (.5, .06), (.92, .042), (1, .035)], n=14), S, 'metal', .6)
            m.add(limb(b, c, [(.7, .056), (.72, .06), (.8, .056), (.82, .05)], n=14, sub=0), GOLD, 'metal')
            m.add(rbox(.045, .12, .11, .02, c - V(0, .07, 0), 2), S, 'metal')
            for k in range(4):
                f0 = c + V(0, -.12, -.04 + k * .027); m.add(tube([f0, f0 + V(-sx * .01, -.06, 0), f0 + V(-sx * .035, -.1, 0)], .012, 6, .009, sub=1), S2, 'metal')
            m.add(tube([c + V(0, -.05, .05), c + V(-sx * .02, -.1, .08), c + V(-sx * .04, -.13, .08)], .013, 6, .01), S2, 'metal')
        g = G['leg'] if s == 'L' else 0
        h, k, f = V(sx * .14, .95, 0), V(sx * .15, .5, .02), V(sx * .15, .1, 0)
        with m.on('leg' + s):
            m.group = g
            m.add(ball(.08, 12, 8, c=h), IRON, 'metal'); m.add(limb(h, k, [(.08, .07), (.2, .095), (.8, .065), (.92, .05)], n=14), S, 'metal', .6)
            m.add(hinge(k, .055, .11), IRON, 'metal'); m.add(limb(k, f, [(.1, .05), (.25, .068, (.06, .08)), (.9, .045), (1, .04)], n=14), S, 'metal', .6)
            m.add(along_z([(-.08, .05, .04), (0, .06, (.07, .04)), (.16, .06, .035), (.22, .03, .02)], f + V(0, -.05, 0), n=12, e=3), S2, 'metal')
            m.group = 0
    # the armature: jointed spars, ducts and a gut of cabling, anchored at the wall
    pts = [V(0, 1.4, -.14), V(0, 1.7, -.7), V(0, 2.5, -1.3), V(0, 2.85, -2.2), V(0, 2.75, -3.2), V(0, 2.7, -4.5)]
    def w(p):
        t = float(np.clip((-p[2] - .4) / 3.6, 0, 1)); return ('body', 'anchor', 1 - t)
    m.add(hinge(V(0, 1.4, -.17), .16, .12, (0, 0, 1), 16), IRON, 'metal'); m.add(torus(.13, .015, 16, 5).rot(90).move(0, 1.4, -.235), GOLD, 'metal')
    for i in range(len(pts) - 1):
        p, q = pts[i], pts[i + 1]; r = .07 + i * .025
        for o in (-1, 1): m.add(limb(p + V(o * r, 0, 0), q + V(o * r, 0, 0), [(0, r * .5), (.1, r * .7), (.9, r * .8), (1, r * .5)], n=8, sub=0, e=3), '#55585c', 'metal', .8, skin=w)
        m.add(rod(p + V(0, -r * 1.3, 0), (p + q) / 2 + V(0, -r * 1.3, 0), r * .4, n=8), '#7a6a40', 'paint', skin=w); m.add(rod((p + q) / 2 + V(0, -r * 1.3, 0), q + V(0, -r * 1.3, 0), r * .22, n=6), '#c8ccd0', 'chrome', skin=w)
        if i: m.add(hinge(p, r * 1.6, r * 3.4, n=14), '#6a6c70', 'metal', .8, skin=w); m.add(cap(p + V(r * 1.7, 0, 0), r * .8, (1, 0, 0), .02), GOLD, 'metal', both=True, skin=w)
    for i in range(12):
        a = i * 2.4; o = V(math.cos(a), math.sin(a), 0); sag = R.uniform(.1, .4); ph = R.uniform(0, 6)
        path = []
        for j in range(len(pts) - 1):
            for t in (0, .5):
                p = pts[j] + (pts[j + 1] - pts[j]) * t; spread = .12 + (j + t) * .09
                path.append(p + o * spread * (1 + .3 * math.sin(ph + j)) - V(0, sag * (t * 2) * (1 + j * .3), 0))
        path.append(pts[-1] + o * .9)
        duct = i % 4 == 0
        m.add(tube(path, (lambda t: .07 + .01 * math.sin(t * 120)) if duct else R.uniform(.02, .04), 8 if duct else 5, sub=10 if duct else 3), '#6a6a66' if duct else ['#1c1c1c', '#3e2620', '#262c34', '#4a4230'][(i + i // 4) % 4], 'metal' if duct else 'rubber', skin=w, sharp=80)
    for sg in (-1, 1):  # lesser arms
        p0, p1, p2 = V(sg * .25, 1.5, -.1), V(sg * .8, 2.1, -1.1), V(sg * .4, 2.8, -2.3)
        m.add(rod(p0, p1, .03, n=6), '#55585c', 'metal', skin=w); m.add(rod(p1, p2, .04, n=6), '#55585c', 'metal', skin=w); m.add(ball(.07, 10, 6, c=p1), '#6a6c70', 'metal', skin=w)
    line = [V(-1.2 + 2.4 * t, 2.7 - math.sin(t * 3.14) * .4, -1.3) for t in np.linspace(0, 1, 13)]
    m.add(tube(line, .008, 4), '#dddddd', 'cloth', grp=G['flags'], skin=w)
    for i, p in enumerate(line):
        m.add(prism([(-.1, 0), (.1, 0), (0, -.25)], .01).move(p), ['#d04040', '#e0c040', '#40a0d0', '#50b060'][i % 4], 'cloth', grp=G['flags'], skin=w)
    return m


def press():
    """Data Compression(TM)."""
    m = mach('press', 'machine', [('ram', 'body', (0, 4.2, 0))], ao=1.5, grime=.4, detail=.4, travel=2.6)
    C = '#7a6a3a'
    for sx in (-1, 1):
        for sz in (-1, 1): m.add(box(.6, 6.5, .6, (sx * 1.9, 3.25, sz * 1.9), .05), C, 'paint', .8)
        m.add(box(.3, 5, 3.4, (sx * 2.0, 3.0, 0), .03), '#5e5440', 'paint', .8)
    m.add(box(4.6, 1.6, 4.6, (0, 6.6, 0), .08), C, 'paint', .8)
    m.add(box(4.7, .4, 4.7, (0, 5.9, 0), .02), '#d0a020', 'hazard')
    m.add(cyl(.7, 1.5, 16, y0=7.4), STEEL, 'metal')
    for sx in (-1, 1): m.add(tube([(sx * .5, 8.5, 0), (sx * 2, 8.8, .5), (sx * 2.6, 7, 1), (sx * 2.4, 0, 1.2)], .12, 8, sub=4), '#222222', 'rubber')
    m.add(box(3.2, .6, .1, (0, 6.7, 2.32), .02), '#101010', 'plastic')
    m.add(text('DATA COMPRESSION', .3, .02).move(0, 6.7, 2.38), '#60ff80', 'glow', .6)
    m.add(cyl(.2, .4, 12, y0=7.4).move(1.8, 0, 1.8), '#40ff60', 'glow', 1)
    m.add(box(3.4, .5, 3.4, (0, .25, 0), .05), '#444444', 'metal')
    with m.on('ram'):
        m.add(box(3.2, 1.2, 3.2, (0, 4.8, 0), .05), '#6a6c70', 'metal', .8)
        m.add(cyl(.45, 3, 14, y0=5.3), '#c0c4c8', 'chrome')
        for i in range(5):
            for j in range(5): m.add(cyl(.2, .3, 4, .02).rot(180).move(-1.2 + i * .6, 4.2, -1.2 + j * .6), '#888888', 'metal')
    return m


def hatch():
    m = mach('hatch', 'machine', [('door', 'body', (0, 0, 0))], ao=1, grime=.5, rust=.3, detail=.5, travel=5.5)
    m.add(lathe([(3.0, -.5), (3.0, .25), (3.6, .25), (3.9, 0)], 40), '#6a6a66', 'stone')
    m.add(lathe([(2.95, -6), (2.95, .2)], 32).xf(np.diag([1, 1, 1, 1.])), '#222222', 'metal', two=True)
    with m.on('door'):
        m.add(lathe([(3.05, .25), (3.05, .5), (2.8, .6), (.01, .65)], 40, caps=True), '#5a5e58', 'paint', .9)
        for i in range(8): m.add(box(5.6, .1, .2).rot(0, i * 22.5).move(0, .62, 0), '#4a4e48', 'metal')
        m.add(torus(2.9, .08, 40, 6).move(0, .58, 0), '#c8a020', 'paint')
    return m


def flatbed():
    """Three transports welded into a throne."""
    m = mach('flatbed', 'vehicle', ao=1.5, grime=.5, rust=.3, detail=.3, wheel=.8)
    m.add(box(11, .8, 11, (0, 1.8, 0), .1), '#55504a', 'paint', .9)
    for x in (-3.7, 0, 3.7):
        m.add(box(.15, .1, 11, (x + 1.85, 2.22, 0)), '#c8a020', 'hazard')
        for z in (-4, -1.5, 1.5, 4):
            for sx in (-1.4, 1.4): m.add(along_x([(-.4, .8, .8), (.4, .8, .8)], (x + sx, .8, z), n=12), '#1a1a1a', 'rubber')
    for i in range(12):
        a = i / 12 * 6.283; p = V(math.cos(a) * 5.3, 2.2, math.sin(a) * 5.3)
        m.add(rod(p, p * [1.15, 1.3, 1.15], .1, .05, 6), '#333333', 'metal')
    return m


MODELS = dict(lune=lune, diag=diag, courier=courier, cleaner=cleaner, drone=drone, chef=chef, crab=crab, steed=steed, kevin=kevin, bug=bug, gunbug=gunbug,
              dog=dog, rat=rat, bird=bird, hauler=hauler, car=car, policevan=van, medvan=lambda: van('medvan'), tank=tank, train=train, king=king, judge=judge, press=press, hatch=hatch, flatbed=flatbed)
