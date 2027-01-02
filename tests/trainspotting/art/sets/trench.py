"""Swanney's room as it feels from inside the carpet: a grave-shaped trench lined in red, the ceiling far above."""
from _south import *

TW, TL, TD = .62, 1.35, 2.4   # half width, half length, depth


def build():
    x0, x1, z0, z1, H = -3.8, 3.8, -4.3, 4.3, 3.6
    s = interior('trench', (x0, z0, x1, z1), H, None, .9, 93, sub=.6)
    s.meta['vb'] = [[x0, -TD, z0], [x1, H, z1]]; s.nodress = True
    rm = Rm(s, x0, z0, x1, z1, H)
    rm.shell({'n': ('wallpaper4', (.75, .62, .5)), 'e': ('peeling', '#7a6454'), 'w': ('wallpaper2', (.55, .4, .36)), 's': ('peeling', '#6a5a60')}, None, ('plaster', '#9a8a70'), skirt='#4a3424', cornice=True)
    red = ('redcarpet', (1.25, .9, .9))
    s.m(*red)
    for a in ((x0, z0, x1, -TL), (x0, TL, x1, z1), (x0, -TL, -TW, TL), (TW, -TL, x1, TL)): F(s, *a, 0, sub=.6)
    F(s, -TW, -TL, TW, TL, -TD, sub=.4)
    for (ax, az, bx, bz) in ((-TW, -TL, TW, -TL), (TW, -TL, TW, TL), (TW, TL, -TW, TL), (-TW, TL, -TW, -TL)):
        s.quad((ax, -TD, az), (bx, -TD, bz), (bx, 0, bz), (ax, 0, az), sub=.4)
    # darken toward the bottom
    out = []
    for v, n, uv, c, t in s.g['redcarpet']:
        k = (1 - .55 * np.clip(-v[:, 1] / TD, 0, 1))[:, None]; out.append((v, n, uv, c * k, t))
    s.g['redcarpet'] = out
    # the ceiling rose and an amber shade
    s.m('plaster', '#b0a080'); s.lathe([(.7, H), (.62, H - .05), (.4, H - .06), (.3, H - .12), (.1, H - .16)], 24, 0, 0, -1.0)
    with fine(s), s.at(0, 0, -1.0):
        s.m('matte', '#222222'); s.rod((0, H - .1, 0), (0, H - .7, 0), .008, 4)
        s.m('glow', '#a85010'); s.lathe([(.32, H - 1.0), (.3, H - .85), (.15, H - .72), (.03, H - .7)], 20); s.lathe([(.03, H - .7), (.15, H - .72), (.3, H - .85), (.32, H - 1.0)], 20)
        s.m('glow', '#ffd890'); s.ball(0, H - .9, 0, .06, 10)
    r = random.Random(2)
    for i in range(10): cstain(s, r.choice(('damp', 'peel', 'crack', 'crack2', 'stain')), r.uniform(-3, 3), H, r.uniform(-3.5, 3.5), r.uniform(1, 2.2), None, .8)
    with fine(s, 0):  # flakes hanging off
        for i in range(40):
            x, z, w = r.uniform(-3, 3), r.uniform(-3.5, 3.5), r.uniform(.05, .16)
            with s.at(x, H, z, ry=r.uniform(0, 6)):
                s.m('plaster', '#a89878'); q = [(-w, 0, 0), (w, 0, 0), (w * .6, -w * .7, w * .8), (-w * .7, -w * .5, w)]; s.face(q, (0, -1, 0)); s.face(q, (0, 1, 0))
    # windows: one burning red
    for i, x in enumerate((-2.2, .2, 2.5)):
        with rm.on('n', x), fine(s, 0):
            s.m('glow', '#8a0a04' if i == 0 else '#6a6458'); Q(s, -.65, .7, .65, 3.0, .01)
            s.m('paint', '#3a2a20')
            for a in ((-.7, .65, .7, .72), (-.7, 2.98, .7, 3.05), (-.7, .65, -.63, 3.05), (.63, .65, .7, 3.05), (-.65, 1.82, .65, 1.88), (-.02, .7, .02, 3.0)): s.box(a[0], a[1], 0, a[2], a[3], .05, skip='b')
    with s.at(3.3, 0, -.8, ry=W_): sofa_(s, 2.0, ('velvet', '#1f8a90'), 3)
    with s.at(-2.6, 0, 1.0, ry=1.6): mattress(s, 1.2, 1.9, '#a89c88', blanket=('tweed', '#7a4a2a'))
    with rm.on('w', -2.5): fake_door(s, 0, .95, 2.25, '#1f5a48', 'paint', '#b8a880')
    with rm.on('s', 1.5): fake_door(s, 0, 1.0, 2.3, '#1e6a3a', 'paint', '#8a7a50')
    with rm.on('e', -.8): poster(s, -.5, 2.0, .7, 1.0, 2); poster(s, .6, 1.9, .5, .7, 7)
    for x, z, c in ((2.4, 1.2, '#8a6a2a'), (-1.6, 2.8, '#5a4a7a'), (1.8, -3.2, '#a84a2a')): s.m('velvet', c); cush(s, x, 0, z, .7, .18, .7, .5, 5, ry=x)
    litter(s, -3, -3.5, 3, 3.5, 24, 8, ('can', 'bottle', 'paper'), avoid=((0, 0, 2.0),))
    grime(s, rm, 14, seed=3, a=.7, size=(1, 1.8))
    s.light(-2.2, 1.8, -3.5, '#ff1a10', 3, 8); s.light(0, H - 1.2, -1.0, '#ffb060', 1.6, 9)
    fill_light(s, 0, 1.5, 2.5, 1.0, 8, 1); fill_light(s, 0, 1.5, -2.5, 1.0, 8, 0); fill_light(s, 0, 2, 0, 1.0, 8, 0)
    s.light(0, -TD + 1.2, .6, '#ff5030', .5, 4, 'fill')
    s.effect('shaft', -2.2, 2.0, -4.2, d=[.4, -.45, 1], len=4.5, w=1.0, i=.14, c='#ff2010'); s.effect('motes', 0, -1, 0, r=2)
    wash(s, (-2.2, 1.7, -4.0), '#ff2010', 4.6, .7); age(s, .7, 2)

    anc(s, 'pit', 0, .1, S_, -TD); anc(s, 'edge', 1.05, -.3, W_); anc(s, 'edge2', -1.05, .2, E); anc(s, 'headend', 0, -1.8, S_); anc(s, 'footend', 0, 1.8, N)
    anc(s, 'start', 1.6, 2.5, N); anc(s, 'door', 1.5, 3.7, S_); anc(s, 'mid', 1.4, 0, W_); anc(s, 'mid2', 2.4, 0, W_)
    ringa(s, 's', 6, 0, 0, 2.3)
    return done(s, check=False)
