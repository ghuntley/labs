"""The back of the flat where Tommy comes asking: bare ochre plaster, a mattress under a window of green and yellow glass."""
from _north import *

OCHRE = ('plaster', '#8a6a48')


def leaded(s, w, y, h, c, seed):
    """A casement of coloured, diamond-leaded glass in the current wall frame."""
    u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 11))
    k = .8 + .4 * fbm(u * 3 + seed, v * 4, 1.3, 3, seed)
    s.m('glow', c); s.sheet(np.stack([-w / 2 + u * w, y + v * h, np.full_like(u, -.16)], -1), (0, 0, 1), c=s.tint * k[..., None])
    s.m('matte', '#14100c')
    # diamond leading, clipped to the pane
    n = 9; step = w / n
    for sg in (-1, 1):
        for i in range(-int(h / step) - 1, n + 1):
            pts = []
            for t in np.linspace(0, 1, 40):
                px = (i * step + t * h * .8); py = t * h
                if 0 <= px <= w: pts.append(((px - w / 2) * sg, y + py))
            if len(pts) > 1:
                (ax, ay), (bx_, by) = pts[0], pts[-1]; o = .004
                s.quad((ax - o, ay, -.15), (ax + o, ay, -.15), (bx_ + o, by, -.15), (bx_ - o, by, -.15), sub=0)
    s.m('wood', '#2a1c12'); f = .06
    s.box(-w / 2, y, -.2, w / 2, y + f, -.1); s.box(-w / 2, y + h - f, -.2, w / 2, y + h, -.1)
    s.box(-w / 2, y, -.2, -w / 2 + f, y + h, -.1); s.box(w / 2 - f, y, -.2, w / 2, y + h, -.1)
    s.box(-.02, y, -.18, .02, y + h, -.12, bev=-1)
    for j in (1, 2): s.box(-w / 2, y + h * j / 3 - .02, -.18, w / 2, y + h * j / 3 + .02, -.12, bev=-1)
    s.box(-w / 2 - .08, y - .05, -.2, w / 2 + .08, y, .07)


def coat(s, x, y, c, seed):
    """A coat hanging from a peg."""
    a, t = np.meshgrid(np.linspace(0, 2 * PI, 17), np.linspace(0, 1, 10))
    w = np.interp(t, [0, .12, .3, 1], [.03, .2, .19, .23]); d = np.interp(t, [0, .15, 1], [.03, .09, .11])
    f = 1 + .12 * np.sin(a * 5 + seed) * t
    s.m('cloth', c); s.sheet(np.stack([x + np.cos(a) * w * f, y - t * (1.0 - seed * .08), .12 + np.sin(a) * d * f], -1), lambda p: (p - [x, 0, .12]) * [1, 0, 1], c=s.tint * (.8 + .3 * (f - .9) * 3).clip(.5, 1.3)[..., None], both=True)


def build():
    Wd, Dp, H = 5.6, 5.4, 3.0
    X, Z = Wd / 2, Dp / 2
    g1, g2 = W(-.15, .8, 1.15, 1.25, fit='none'), W(.8, .8, 1.15, 1.25, fit='none')
    ops = {'n': [g1, g2], 's': [D_(-1.3, .95, 2.2, '#4a3424', 'wood', d=dict(frame='#5a4430'))], 'w': [D_(1.2, .9, 2.1, '#3a2c20', 'wood', d=dict(frame='#5a4430'))]}
    s = interior('stained', Wd, Dp, H, OCHRE, ('boards', '#5a4430'), ops, 'street', neglect=.9, ceil=('plaster', '#6a5a48'), cornice=False, skirt='#3a2a1c', seed=131, reveal=('plaster', '#6a5038'))
    cornice(s, '#6a5a48')
    with wallat(s, 'n', -.15): leaded(s, .8, 1.25, 1.15, '#4a7a04', 2)
    with wallat(s, 'n', .8): leaded(s, .8, 1.25, 1.15, '#9a6004', 5)
    s.light(-.3, 1.8, -Z + .9, '#b0e020', 1.6, 6); s.light(1.0, 1.8, -Z + .9, '#ffb020', 1.8, 6)
    s.light(0, 1.6, 1.2, '#ffb070', .5, 6, 'fill'); s.light(-1.5, 1.4, .5, '#ff9a50', .35, 5)
    s.effect('shaft', -.15, 1.9, -Z, d=[.15, -.8, 1], len=3, w=.7, i=.12, c='#b0e020'); s.effect('shaft', .8, 1.9, -Z, d=[.15, -.8, 1], len=3, w=.7, i=.12, c='#ffb020')
    s.effect('motes', .3, 0, -1.5, r=1.6)

    # the mattress along the wall under the glass
    with s.at(.5, 0, -Z + .62, ry=PI / 2): mattress(s, 1.15, 2.0, .18, '#a89c80', '#5a5a3a', '#b8ac90', 6, 'tweed')
    cushion(s, -.2, .18, -Z + .25, .6, .2, .45, '#6a4a2a', rx=1.1, ry=.2); cushion(s, 1.2, .18, -Z + .25, .6, .2, .45, '#4a5a4a', rx=1.1, ry=-.2)
    A(s, 'renton', .55, -Z + .55, ry=0, y=.16); A(s, 'lying', .5, -Z + .62, ry=PI / 2, y=.18)
    # a heap of bedding and clothes to the left
    heap(s, -1.3, 0, -Z + .6, 1.2, .5, .9, ('#6a5a40', '#7a3a2a', '#8a7a60', '#4a4a3a'), 3)
    cloth_over(s, -2.2, -Z + .2, -.8, -Z + 1.4, .12, '#7a6a50', 'quilt', 4, .08, drop=.12, edge=.3)
    # coats on nails
    with wallat(s, 'n', -1.6):
        s.m('wood', '#3a2a1c'); s.box(-.6, 1.85, 0, .6, 1.95, .03)
        for i, c in enumerate(('#3a3028', '#4a4030', '#2a2a30')): coat(s, -.4 + i * .4, 1.9, c, i)
    # a low crate for Tommy to sit on, facing the mattress
    with s.at(.2, 0, -.75, ry=PI):
        crate(s, '#5a3a2a', .46, .36, .4); cushion(s, 0, .36, 0, .5, .1, .45, '#5a4a3a')
    A(s, 'tommy', .2, -.75, .55, -Z + .55)
    A(s, 'beside', 1.35, -Z + .7, .3, -Z + .6)

    # the far side: a glazed inner door glowing faintly, a dead fireplace
    with wallat(s, 's', -1.3):
        for i in range(2):
            for j in range(3):
                s.m('glow', '#4a4034' if (i + j) % 2 else '#4a3a2c'); x0 = -.3 + i * .32; y0 = 1.2 + j * .28; flat(s, x0, y0, x0 + .28, y0 + .24, -.07)
    s.light(-1.3, 1.6, Z - .6, '#ffc890', .6, 5, 'fill')
    with wallat(s, 'e', .6):
        s.m(*OCHRE); s.box(-.9, 0, 0, .9, H, .3, skip='bdt'); s.solid(-.9, 0, .9, .3, 3)
        with s.at(0, 0, .3):
            fireplace(s, 'iron', False, '#2a2622', 1.4); stain(s, 'soot', 0, 1.6, 1.1, .9, .6)
            for i, x in enumerate((-.6, -.45, .5)): can(s, x, 1.21, .15)
            bottle(s, .65, 1.21, .15, '#3a2410')
    with s.at(2.2, 0, -1.9, ry=-.8): chair(s, '#4a3424')
    heap(s, 2.2, .47, -1.9, .4, .15, .35, ('#4a4a3a', '#6a5a4a'), 8)
    carton(s, 2.4, 0, -1.1, .5, .4, .4, .3)
    with wallat(s, 'w', -1.2):
        wallpeel(s, 0, 1.8, 1.0, 1.3, '#8a6a48', ('decay', '#6a5a48'), 3); stain(s, 'damp', .3, 2.4, 1.4, 1.2, .7)
        poster(s, .6, 1.4, .45, .6, 'film', 6, .05, ('#2a1a10', '#a88a50', '#6a2a14'), fade=.5)
    with wallat(s, 'n', 2.0): wallpeel(s, 0, 1.6, .7, 1.0, '#8a6a48', ('decay', '#6a5a48'), 7); stain(s, 'drip', 0, 2.3, .9, 1.2, .7)
    with wallat(s, 's', 1.0): stain(s, 'damp', 0, 2.2, 1.6, 1.4, .7); wallpeel(s, .5, 1.0, .6, .8, '#8a6a48', ('decay', '#6a5a48'), 9)
    peel(s, -2, 2, H, 6, '#6a5a48', 5, -2, 2)
    with s.at(-.9, 0, -1.2): ashtray(s, 0, 0, 0); can(s, .15, 0, .1); mug(s, -.1, 0, .2, '#8a6a4a')
    litter(s, -2.5, -1.5, 2.4, 2.4, 22, ('can', 'paper', 'crisps', 'news', 'bottle', 'butt'), 0, [(.2, -.75, .6), (.6, -.2, 1.0)])
    A(s, 'door', -1.3, Z - .5, ry=S_); A(s, 'start', -1.2, Z - 1.0, ry=N); A(s, 'mid', -.6, .6, ry=E); A(s, 'mid2', .6, .6, ry=W_)
    grime(s, .8, seed=6, least=4)
    wash(s, (.3, 1.5, -Z + .5), '#e0c040', 3.5, .35)
    return s
