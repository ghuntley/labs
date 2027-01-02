"""Shared pieces of the Far Far Away palace exterior."""
from arch import *
from furn import *

STONE = ('blocks', '#cfc4b0')
TRIM = ('trim', '#ddd2bc')
ROOF = ('slate', '#5a6a8a')


def leaded(m, x, y, w, h, z=-.2, cell=.42, c='#2a2a30', glass=True):
    """Leaded glazing with diamond bosses, as in the palace windows."""
    if glass: pane(m, [(x - w / 2, y), (x + w / 2, y), (x + w / 2, y + h), (x - w / 2, y + h)], z)
    m.use('metal', c); nx, ny = max(1, round(w / cell)), max(1, round(h / cell)); cw, ch = w / nx, h / ny
    for i in range(nx + 1): m.box(x - w / 2 + i * cw, y, z, .022, h, .022, bev=0)
    for j in range(ny + 1): m.box(x, y + j * ch - .011, z, w, .022, .022, bev=0)
    for i in range(1, nx):
        for j in range(1, ny):
            cx, cy = x - w / 2 + i * cw, y + j * ch; r = .06
            m.use('metal', c); m.extrude([(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)], .03, z=z)
            m.use('gloss', '#7a9ac0'); m.extrude([(cx, cy - r * .65), (cx + r * .65, cy), (cx, cy + r * .65), (cx - r * .65, cy)], .036, z=z)


def gothic_rail(m, a, b, h=1.05, mat=TRIM, gap=.42):
    """Balustrade of slim shafts under pointed arches."""
    a, b = V(a), V(b); L = (b - a).length; d = (b - a).normalized(); ry = math.degrees(atan2(-d.z, d.x))
    m.use(*mat); m.sweep([(-.14, 0), (.14, 0), (.14, .12), (-.14, .12)], [a, b]); m.sweep(prof_rail(.3, .13), [a + V((0, h - .13, 0)), b + V((0, h - .13, 0))])
    n = max(1, round(L / gap)); s = L / n; top = h - .13 - .12
    with m.at(a.x, a.y + .12, a.z, ry):
        holes = [hole(s * (i + .5), .04, s - .09, top - .1, 'point', 6) for i in range(n)]
        m.extrude([(0, 0), (L, 0), (L, top), (0, top)], .12, holes=holes)


def blind_window(m, x, y, w, h, lit=False, kind='point', cheap=False):
    P = hole(x, y, w, h, kind, 8)
    m.use(*TRIM)
    if cheap: m.extrude(grow_poly(P, .2), .1, z=.05, back=False)
    else: frame(m, P, .22, .15); m.box(x, y - .25, .1, w + .6, .2, .3, bev=0)
    pane(m, P, .12 if cheap else .03, 'leadedlit' if lit else 'leaded', 'decolit' if lit else 'deco')
    if not lit:
        c = m.chunks[-2]; c.C = c.C * np.array([.3, .36, .45])
    if not cheap: m.use(*TRIM); m.box(x, y, .06, .1, h * .85, .08, bev=0)


def facade(m, w, h, bays=None, floors=None, lit=False, cheap=False, door=None, fh=6.0, y0=0, depth=8, roof=True):
    """Palace front on z=0 facing +Z, centred on x=0."""
    bays = bays or max(1, round(w / 5)); floors = floors or max(1, int(h / fh)); bw = w / bays
    m.use(*STONE); m.box(0, y0, -depth / 2, w, h, depth, bev=0, skip='y')
    m.use(*TRIM)
    run(m, prof_base(1.0, .3), -w / 2, w / 2, y0)
    for f in range(1, floors): run(m, prof_band(.4, .25), -w / 2, w / 2, y0 + f * fh - .2)
    run(m, prof_cornice(1.0, .7), -w / 2 - .3, w / 2 + .3, y0 + h - 1)
    for i in range(bays + 1):
        x = -w / 2 + i * bw; m.use(*TRIM); m.box(x, y0, .2, .7, h - 1, .5, bev=0 if cheap else .04)
        if not cheap: m.lathe([(.4, 0), (.4, 1.2), (0, 3.2)], x, y0 + h, .1, 4, phase=45, smooth=False)
    for f in range(floors):
        for i in range(bays):
            x = -w / 2 + (i + .5) * bw
            if door and f == 0 and abs(x) < door: continue
            on_ = lit and m.r.random() < .6
            if cheap: m.decal('win', x, y0 + f * fh + fh * .5, .05, bw * .4, fh * .65, mat='decolit' if on_ else 'deco', tint=None if on_ else (.22, .25, .32))
            else: blind_window(m, x, y0 + f * fh + 1.2, min(2.2, bw * .45), fh - 2.2, on_)
    if roof:
        m.use(*ROOF); m.box(0, y0 + h, -depth / 2, w, min(6, depth * .6), depth, bev=0, taper=(.97, .15), skip='y')


def keep(m, x, y, z, s=1.0, lit=False, ry=0):
    """Distant silhouette of the palace."""
    with m.at(x, y, z, ry, sc=s):
        facade(m, 50, 24, 8, 4, lit, True, depth=20)
        for sx in (-1, 1):
            tower(m, sx * 26, 0, -2, 5, 34, STONE, ROOF, 16, 12, 4, lit); tower(m, sx * 14, 20, -10, 3.5, 22, STONE, ROOF, 14, 10, 3, lit)
        tower(m, 0, 20, -10, 6, 34, STONE, ROOF, 24, 12, 6, lit)
        for i in range(5): tower(m, -20 + i * 10, 22, -1, 1.2, 6, STONE, ROOF, 6, 6, 0)


def town(m, cx, cz, r0, r1, n, y=0, a0=0, a1=360, lit=False, seed=1, H=None):
    """Scatter of simple houses for distant views."""
    r = random.Random(seed)
    for i in range(n):
        a = radians(r.uniform(a0, a1)); d = r.uniform(r0, r1); x, z = cx + sin(a) * d, cz + cos(a) * d
        w, dd, h = r.uniform(6, 11), r.uniform(6, 10), r.uniform(5, 11); yy = (H(x, z) if H else y) - 2
        with m.at(x, yy, z, r.uniform(0, 90)):
            m.use('stucco', r.choice(['#e6d2b4', '#d8c0a0', '#e0c8b8', '#cfc0a8'])); m.box(0, 0, 0, w, h + 2, dd, bev=0, skip='yY')
            m.use('rooftile', r.choice(['#a85a40', '#98503c', '#b06a48']))
            m.tris([(-w / 2 - .3, h + 2, dd / 2 + .3), (w / 2 + .3, h + 2, dd / 2 + .3), (w / 2 + .3, h + 2, -dd / 2 - .3), (-w / 2 - .3, h + 2, -dd / 2 - .3), (-w / 4, h + 5.5, 0), (w / 4, h + 5.5, 0)],
                   [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)])
            if lit and r.random() < .7:
                m.use('glow', '#ffb060')
                for k in range(2): m.box(r.uniform(-w / 3, w / 3), 4 + k * 3, 0, .9, 1.3, dd + .1, bev=0); m.box(0, 4.5 + k * 3, r.uniform(-dd / 3, dd / 3), w + .1, 1.3, .9, bev=0)
