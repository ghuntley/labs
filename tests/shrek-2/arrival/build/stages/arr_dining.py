"""The royal banquet hall: a great stone hearth behind Shrek, an open loggia onto the dusk behind Harold."""
from furnish import *

OAK, OAK2, RED, GILT, LIME, VELVET = '#6a4a38', '#4e3428', '#a03430', '#c8a048', '#cbbba0', '#8a1c24'
TOP = 0.9
H = 10.0
VOTIVES = [(-0.88, 3.55), (0.9, -2.75), (-0.9, 0.95), (0.92, 3.3), (-0.2, -0.4)]
SCONCES = (-6.0, -2.75, 2.75, 6.0)
LIGHTS = [((0, 1.2, -9.2), '#ff9a50', 2.2, 9), ((0, 4.5, 0), '#ffd0a0', 1.3, 11), ((0, 3, 12.5), '#8098e0', 1.0, 7), ((0, 3.5, -5), '#ffc890', .8, 8), ((0, 3.5, 5), '#ffc890', .8, 8)]
LIGHTS += [((s * 7.3, 3.8, u), '#ffc080', 1.0, 5) for s in (-1, 1) for u in (-9.4, -6, 6, 9.4)]
LIGHTS += [((10.5, 3, 0), '#ffd8a0', 1.5, 6), ((-10.5, 3, 0), '#e0c0a0', 1.2, 6)]
AO = dict(rays=12, dist=2.5, strength=0.7, lights=LIGHTS, base=(.62, .58, .6), gain=1.5)


def basket_arch(w, h, r, n=6, cx=0, y0=0):
    """Opening with a flat head and rounded shoulders."""
    return [(cx - w / 2, y0)] + arc(cx - w / 2 + r, y0 + h - r, r, PI, PI / 2, n) + arc(cx + w / 2 - r, y0 + h - r, r, PI / 2, 0, n) + [(cx + w / 2, y0)]


def high_chair(k, w=0.72, h=1.65, d=0.62, back=0.36, arms=True, rich=True):
    """Tall velvet chair with brass-capped posts and an embroidered crown. Sitter faces +Z."""
    zb, zf = -back, d - back; zm = (zb + zf) / 2
    with k.use('walnut', OAK2):
        k.box(0, .36, zm, w, .08, d, b=.015 if rich else 0)
        for s in (-1, 1):
            x = s * (w / 2 - .035)
            k.box(x, 0, zb, .07, h, .07, b=.012 if rich else 0); turned(k, x, 0, zf - .04, .38, .035, 'baluster', 8 if rich else 5)
            k.box(x, .14, zm, .03, .04, d - .06, b=0)
            if arms:
                loft(k, spline([(x + s * .02, .8, zb), (x + s * .03, .78, zb + d * .5), (x + s * .03, .8, zf - .02), (x + s * .03, .75, zf + .02)], 3), .035, .025, 8, e=.6)
                turned(k, x + s * .02, .44, zf - .05, .34, .025, 'spindle', 8)
        k.box(0, .14, zf - .04, w - .08, .04, .03, b=0); k.box(0, .62, zb, w, .06, .05, b=0); k.box(0, h - .1, zb, w, .08, .06, b=.015 if rich else 0)
    with k.use('brass', GILT):
        for s in (-1, 1):
            x = s * (w / 2 - .035); k.box(x, h - .42, zb, .085, .3, .085, b=.01 if rich else 0)
            k.lathe([(.04, 0), (.05, .02), (.02, .05), (.045, .1), (.03, .15), (0, .24)], x, h, zb, 8 if rich else 5, hard=70)
        if rich: k.box(0, .39, zf + .003, w - .1, .015, .008, b=0)
    with k.use('cloth', VELVET):
        if rich:
            soft(k, 0, .42, zm + .01, w - .02, .12, d - .02, .04, 1, .015, 2); soft(k, 0, .68, zb, w - .12, h - .78, .09, .03, 1, .02, 2)
        else: k.box(0, .42, zm, w - .02, .12, d, b=.03); k.box(0, .68, zb, w - .12, h - .78, .1, b=.02)
    if rich:
        with k.use('satin', '#c8a048'):
            y, r = h - .36, .1
            relief(k, [(-r, y - r * .5), (r, y - r * .5), (r * 1.1, y + r * .5), (r * .5, y), (0, y + r * .8), (-r * .5, y), (-r * 1.1, y + r * .5)], zb + .05, .02)


def feather(k, a, b, w):
    a, b = V(a), V(b); d = b - a
    loft(k, [a + d * t + (0, 0, .02 * math.sin(t * PI)) for t in (0, .3, .7, .92, 1)], [w * .5, w, w * .9, w * .55, .005], [.02, .025, .02, .012, .004], 6, up=(0, 0, 1), cap=False,
         C=lambda t, q, G: ramp((.6, .6, .6), (1.25, 1.2, 1.15), t))


def eagle(k, s=1.0):
    """Carved eagle with spread wings and gilt talons, facing +Z."""
    wood = '#7a5038'
    with k.at(sc=s):
        with k.use('darkwood', wood):
            loft(k, spline([(0, -.55, .1), (0, -.2, .2), (0, .2, .24), (0, .5, .22), (0, .68, .26)], 4), [.08, .24, .27, .15, .12], [.06, .18, .2, .14, .12], 14, up=(0, 0, 1))
            k.ball(0, .78, .3, .15, 1, 1.15, 12)
            for i in range(-3, 4):
                a = i * .16; feather(k, (i * .03, -.45, .12), (math.sin(a) * .8, -.45 - math.cos(a) * .8, .08 + abs(i) * .01), .09)
            for sg in (-1, 1):
                sh, el, wr = V(sg * .2, .35, .2), V(sg * .75, .75, .16), V(sg * 1.35, .95, .12)
                along = lambda t: sh + (el - sh) * t * 2 if t < .5 else el + (wr - el) * (t - .5) * 2
                loft(k, spline([sh, el, wr, wr + (sg * .3, -.05, 0)], 4), [.13, .12, .08, .02], [.08, .07, .05, .02], 8, up=(0, 0, 1))
                for i in range(11):
                    t = i / 10; o = along(t); a = .15 + t * 1.75; L = .75 + .55 * t
                    with k.use('darkwood', k.vary(wood, .12)): feather(k, o + (0, 0, -.02 - (i % 2) * .015), o + V(sg * math.sin(a) * L, -math.cos(a) * L, -.03), .11)
                with k.fine():
                    for i in range(8):
                        t = i / 7; o = along(t); a = .2 + t * 1.4; feather(k, o + (0, .03, .05), o + V(sg * math.sin(a) * .45, -math.cos(a) * .45, .04), .1)
        with k.use('gold', GILT):
            loft(k, spline([(0, .8, .42), (0, .78, .55), (0, .68, .6)], 3), [.06, .04, .005], [.06, .05, .005], 8)
            for sg in (-1, 1):
                k.ball(sg * .1, .82, .4, .025, n=6)
                loft(k, spline([(sg * .15, -.25, .25), (sg * .38, -.3, .36), (sg * .5, -.15, .42)], 3), [.09, .06, .045], n=8)
                for j in (-1, 0, 1):
                    o = V(sg * .5, -.15, .42); loft(k, spline([o, o + (sg * .12, .1 + j * .06, .08), o + (sg * .22, .02 + j * .1, .12)], 3), [.03, .025, .004], n=6)


def hearth(k):
    """Monumental chimneypiece on the north wall. Front of the surround at z=-9.85."""
    with k.at(0, 0, -11):
        o = basket_arch(4.4, 2.15, .85, 8)
        with k.use('masonry', LIME, uv=.6):
            skin(k, -4.3, 4.3, 0, H, [o], 0.01, .35)
            for s in (-1, 1): k.box(s * 4.3, 0, .17, .02, H, .36, b=0)
        with k.use('honed', LIME):
            skin(k, -3.1, 3.1, 0, 2.75, [o], 1.15, 1.15)
            for s in (-1, 1):
                k.box(s * 3.1, 0, .75, .02, 2.75, .8, b=0)
                k.box(s * 2.85, 0, 1.12, .7, .5, .3, b=.03); k.box(s * 2.85, .5, 1.12, .5, 1.9, .2, b=.03)
                with k.at(s * 2.85, 0, 1.22): panel(k, 0, 1.45, .32, 1.5, 0, .03, .04)
                bracket(k, s * 2.85, 2.75, 1.15, .5, .3, .5)
            mould(k, o, [(.42, 0), (.4, .06), (.3, .08), (.26, .14), (.12, .14), (.08, .08), (0, .06)], 1.15)
            mould(k, o, [(0, 0), (0, -.1), (-.1, -.14), (-.12, -.3)], 1.15)
            with k.fine(), k.use('honed', '#8a7c68'):
                for i in range(2, len(o) - 2, 2):
                    p = V(o[i]); c = V(max(-1.35, min(1.35, p[0])), 1.3); dd = nrm(p - c); bar(k, p + dd * .12, p + dd * .26, .015, 1.29, .006)
                for x in np.linspace(-1.2, 1.2, 7): bar(k, (x, 2.27), (x, 2.41), .015, 1.29, .006)
            relief(k, [(-.2, 2.1), (.2, 2.1), (.28, 2.68), (-.28, 2.68)], 1.15, .2, .02)
            course(k, -3.2, 3.2, 2.72, .5, .4, 1.15, 'crown', .85); k.box(0, 3.2, .95, 7.2, .1, 1.25, b=.03)
            with k.fine(): dentils(k, -3.1, 3.1, 2.74, 1.15, .1, .1)
            for y, hh, dd in ((5.6, .4, .3), (7.6, .3, .2)): course(k, -4.3, 4.3, y, hh, dd, .35, 'crown', .35)
            for s in (-1, 1): pilaster(k, s * 3.9, 0, 5.6, .6, .18, .35)
            with k.at(0, 0, .35): panel(k, 0, 6.8, 5.6, 1.3, 0, .05, .08)
        with k.use('soot', '#5a463c'):
            k.face((-2.3, 0, -.6), (4.6, 0, 0), (0, 2.4, 0), .5)
            k.face((-2.2, 0, 0), (0, 0, -.6), (0, 2.3, 0)); k.face((2.2, 0, -.6), (0, 0, .6), (0, 2.3, 0)); k.face((-2.3, 2.2, -.6), (4.6, 0, 0), (0, 0, 1.0))
            k.face((-2.6, .012, 1.9), (5.2, 0, 0), (0, 0, -2.5), .6)
        fire_bed(k, 0, 0, .55, 2.2, .6, 5)
        with k.at(0, 4.15, .42): eagle(k, 1.2)
        for s in (-1, 1):
            put(k, 'candelabra', s * 2.9, 3.3, 1.0, h=1.0); glowpt(k, (s * 2.9, 4.2, 1.0), .9)


def pier(k, x, w=1.3, d=1.0, h=H):
    """Massive square pier with a moulded plinth and sunk panels."""
    zc = d / 2 - .3
    with k.use('honed', LIME):
        k.box(x, 0, zc, w + .36, .9, d + .9, b=.04); k.box(x, .9, zc, w + .2, .18, d + .75, b=.05)
        k.box(x, 1.08, zc, w, h - 1.08, d + .6, b=.03)
        for y in (3.6, 6.4): k.box(x, y, zc, w + .16, .14, d + .7, b=.03); k.box(x, y + .14, zc, w + .26, .12, d + .75, b=.03)
        for y0, y1 in ((1.35, 3.35), (4.1, 6.15)):
            panel(k, x, (y0 + y1) / 2, w - .4, y1 - y0, d, .05, .08, 'flat')
            for s in (-1, 1):
                with k.at(x + s * w / 2, 0, zc, s * PI / 2), k.fine(): panel(k, 0, (y0 + y1) / 2, d, y1 - y0, 0, .04, .07, 'flat')


def drapes(k, cx, w, h, z, c=VELVET, cw=1.5):
    for s in (-1, 1):
        x0, x1 = (cx - w / 2 - .1, cx - w / 2 - .1 + cw) if s < 0 else (cx + w / 2 + .1 - cw, cx + w / 2 + .1)
        with k.use('cloth', c): hang(k, x0, x1, 0, h, z, 5 if cw > 1.2 else 3, .11, (.36, s, .68), 12, 4, pool=.25, hem=('satin', '#a8843c'))
        hw = cw * .2; tx = x0 + hw * .8 if s < 0 else x1 - hw * .8; ty = h * .36
        for o in (0, .1): cord(k, [(tx - hw, ty + .1 + o, z - .1), (tx - hw * .6, ty - .02 + o, z + .24), (tx + hw * .6, ty - .08 + o, z + .24), (tx + hw, ty + .02 + o, z - .1)], .03)
        tassel(k, tx - s * hw * .5, ty - .08, z + .28, 3.2)
    n = max(1, round(w / 2.6))
    for i in range(n):
        a = cx - w / 2 + w * i / n
        with k.use('cloth', c): edge = swag(k, a, a + w / n, h + .1, 1.0, z + .2, 3, .08, 10)
        with k.use('satin', '#a8843c'): k.tube(edge, .03, 5, cap=False)
        if i: tassel(k, a, h - .05, z + .25, 3.5)


def loggia(k):
    """South end: three great openings between piers, and a colonnade beyond."""
    bays = [(0, 4.0), (-5.5, 2.4), (5.5, 2.4)]; top = 6.0
    with k.at(0, 0, 11, PI):
        holes = [opening(x, 0, w, top, 'seg', 12) for x, w in bays]
        with k.use('masonry', LIME, uv=.6): skin(k, -8, 8, 0, H, holes, .8)
        with k.use('honed', LIME):
            for (x, w), o in zip(bays, holes):
                mould(k, o, [(.4, 0), (.36, .1), (.2, .12), (.15, .2), (0, .16)], 0); relief(k, [(x - .25, top - .1), (x + .25, top - .1), (x + .35, top + .6), (x - .35, top + .6)], 0, .3, .03)
            course(k, -8, 8, 7.3, .4, .3)
        for x in (-3.15, 3.15): pier(k, x, 1.5, .7)
        for x in (-7.5, 7.5): pier(k, x, 1.0, .5)
        drapes(k, 0, 4.0, 5.9, -.3, cw=1.6)
        for x in (-5.5, 5.5): drapes(k, x, 2.4, 5.9, -.3, cw=1.0)
    with k.obj('loggia', aodist=2, noshadow=True):
        with k.use('slabs', '#8a8494'): k.face((-9, 0, 16), (18, 0, 0), (0, 0, -5), 2)
        with k.use('honed', '#a8a4b0'):
            xs = (-8, -4.6, -1.5, 1.5, 4.6, 8)
            for x in xs: k.box(x, 0, 15.4, .7, 1.15, .7, b=.03); column(k, x, 15.4, 4.6, .2, 1.15, 14)
            for a, b in zip(xs[:-1], xs[1:]):
                balusters(k, (a + .35, 0, 15.4), (b - .35, 0, 15.4), 1.05, .3, .22, 6)
                with k.at((a + b) / 2, 0, 15.4, PI):
                    hw = (b - a) / 2; o = [(px, 5.75 + py * .8) for px, py in arc(0, 0, hw - .25, PI, 0, 12)]
                    k.prism([(-hw, 5.75)] + o + [(hw, 5.75), (hw, 7.6), (-hw, 7.6)], -.25, .25)
            for s in (-1, 1):
                balusters(k, (s * 8, 0, 11.8), (s * 8, 0, 15.05), 1.05, .3, .22, 5); k.box(s * 8, 5.75, 13.6, .5, 1.85, 3.8, b=0)
            k.box(0, 7.6, 13.6, 17, .5, 4.4, b=.05)
        # a tree leaning in over the balustrade
        with k.use('bark', '#5a5060'): k.tube(spline([(9, -8, 19), (7, 2, 18.5), (4.5, 6, 18), (2, 8, 17.5)], 4), lambda t: .5 - .4 * t, 8)
        with foliage(k) as C:
            for p, r in (((3.5, 6.5, 18), 2.4), ((1.2, 7.6, 18.5), 2.0), ((6, 5.5, 19), 2.6), ((-7, 4, 22), 3), ((-11, 6, 24), 3.5)): C.tuft(p, r, 'leaf', '#3a5048', 26, (1.2, .8, 1), .6)


def arcade(k, x0, x1, y0=0.25, y1=2.5):
    """Blind arcading in dark oak over fielded panels, with brass lozenges."""
    W = x1 - x0; n = max(1, round(W / .62)); pw = W / n
    with k.use('panels', '#8a6450'): k.face((x0, y0, .01), (W, 0, 0), (0, y1 - y0, 0), 1.2)
    with k.use('darkwood', OAK):
        fbox(k, (x0 + x1) / 2, 0, 0, W, y0, .1, skip='nb'); trim_x(k, x0, x1, y0 - .04, .08, .08, .05, 'band')
        fbox(k, (x0 + x1) / 2, y1, 0, W, .22, .1); trim_x(k, x0, x1, y1 + .2, .05, .16, .16, 'crown')
        fbox(k, (x0 + x1) / 2, 1.0, 0, W, .08, .07)
        for i in range(n + 1):
            with k.fine(i % 2 == 1): fbox(k, x0 + i * pw, y0, 0, .07, y1 - y0, .07, skip='ntb')
        with k.fine():
            for i in range(n):
                cx = x0 + (i + .5) * pw
                mould(k, opening(cx, 1.08, pw - .1, 1.3, 'round', 6), [(.04, .07), (.0, .07), (-.03, .02)], 0)
                panel(k, cx, .64, pw - .12, .6, .01, .05, .04)
    with k.use('brass', '#9a7a40'), k.fine():
        for i in range(0, n, 2):
            cx = x0 + (i + .5) * pw
            for dx, dy in ((0, .07), (0, -.07), (.07, 0), (-.07, 0)): k.shape([(cx + dx, 1.6 + dy - .04), (cx + dx + .04, 1.6 + dy), (cx + dx, 1.6 + dy + .04), (cx + dx - .04, 1.6 + dy)], .02)


def doorway(k, door):
    with k.use('darkwood', OAK):
        mould(k, door, [(.5, 0), (.48, .12), (.36, .14), (.3, .24), (.14, .24), (.1, .14), (0, .12)], 0)
        for s in (-1, 1):
            x = s * 2.35; k.box(x, 0, .2, .6, .7, .45, b=.03); column(k, x, .25, 4.3, .17, .7, 12); k.box(x, 5.0, .22, .6, .5, .5, b=.03)
        k.box(0, 5.0, .15, 5.3, .5, .3, b=.02); course(k, -2.75, 2.75, 5.5, .4, .35, .3, 'crown', .3); k.box(0, 5.88, .35, 6.3, .06, .7, b=0)
        with k.fine(): dentils(k, -2.6, 2.6, 5.5, .3, .09, .08)
        for s in (-1, 1):  # broken pediment
            pts = [(s * (2.9 - 2.0 * t), 5.95 + .9 * math.sin(t * PI / 2)) for t in np.linspace(0, 1, 9)]
            k.prism(pts + [(s * .9, 5.94)], 0, .3); k.tube([(px, py + .05, .3) for px, py in pts], .09, 6)
    with k.use('gold', GILT), k.at(0, 6.75, .1):
        sh = [(0, -.75), (.4, -.5), (.58, -.1), (.58, .55), (-.58, .55), (-.58, -.1), (-.4, -.5)]
        mould(k, sh, [(.1, 0), (.08, .1), (0, .1)], 0, True)
        with k.use('cloth', '#2c3e7a'): k.shape(sh, .06)
        relief(k, [(-.08, -.65), (.08, -.65), (.08, .55), (-.08, .55)], .06, .03); relief(k, [(-.58, .05), (.58, .05), (.58, .2), (-.58, .2)], .06, .03)
        relief(k, [(-.35, .7), (.35, .7), (.42, 1.05), (.2, .88), (0, 1.15), (-.2, .88), (-.42, 1.05)], 0, .1, .02)
        for s in (-1, 1): scroll(k, s * .85, .1, .08, .6, -s, .08)


def leaf(k, w, h, s, c):
    """One leaf of a great door."""
    with k.use('darkwood', c):
        k.box(0, 0, 0, w, h, .12, b=.015)
        for f in (0, PI):
            with k.at(yaw=f):
                panelling(k, -w / 2, w / 2, 0, h, 1, z=.06, stile=.16, d=.035, weights=[1, 2.4, 1])
                with k.use('brass', GILT):
                    hx = (w / 2 - .1) * (-s if f == 0 else s)
                    fbox(k, hx, 1.0, .09, .1, .5, .015)
                    with k.at(hx, 1.2, .14, rx=PI / 2): k.torus(0, 0, 0, .08, .015, 12, 5)
                    for y in (.5, 3.4): fbox(k, -hx * .7, y, .09, .5, .07, .015)


def plinth(k, w=1.0, h=1.0):
    with k.use('honed', LIME):
        k.box(0, 0, 0, w * 1.1, .15, w * 1.1, b=.03); k.box(0, .15, 0, w * .9, h - .27, w * .9, b=.02); k.box(0, h - .12, 0, w * 1.05, .12, w * 1.05, b=.03)
        panel(k, 0, h / 2, w * .6, h * .55, w * .45, .03, .05)


def sideboard(k, name, legs=False, **fit):
    """Scanned case furniture, with a plain stand-in on low tiers."""
    w, h, d = d3 = put(k, name, 0, 0, 0, fine=True, **fit)
    with k.coarse(), k.use('darkwood', col(OAK) * .75):
        if legs:
            k.box(0, h - .2, 0, w, .2, d, b=0)
            for sx in (-1, 1):
                for sz in (-1, 1): k.box(sx * (w / 2 - .08), 0, sz * (d / 2 - .08), .08, h - .2, .08, b=0)
        else: k.box(0, 0, 0, w * .95, h * .97, d * .9, b=0); k.box(0, h * .95, 0, w, h * .05, d, b=0)
    return d3


def build(k):
    k.minbevel = 0.2; k.wear = .05; k.alias = {**FOLD, 'gloss': 'glaze', 'paper': 'food', 'leaf': 'petal', 'soot': 'ash'}
    R = Room(k, -8, -11, 8, 11, H)
    k.m('slabs', '#7e6c5c', uv=.8); R.floor(1.0)
    with k.use('honed', '#5a4a44'):
        for s in (-1, 1): k.face((s * 6.6 - .25, .004, 9.35), (.5, 0, 0), (0, 0, -18.7), 2); k.face((-6.85, .005, s * 9.6 + .25), (13.7, 0, 0), (0, 0, -.5), 2)
    door = opening(0, 0, 3.2, 4.6, 'seg', 10)
    with k.use('jacquard', RED):
        for sd in 'we':
            with R.side(sd) as w:
                skin(k, -w / 2, w / 2, 0, 5.2, [door], .4); k.face((-w / 2, 5.2, 0), (w, 0, 0), (0, H - 5.2, 0), 1.5)
        with R.side('n'):
            for x in (-8, 4.3): k.face((x, 0, 0), (3.7, 0, 0), (0, H, 0), 1.5)
    hearth(k); loggia(k)

    with R.side('n'):
        for a, b in spans(16, [(-4.3, 4.3)]): arcade(k, a, b)
        for s in (-1, 1): framed(k, 'flowers' if s < 0 else 'roses', s * 6.15, 5.2, 1.7, 2.3, .02, fw=.2)
    for sd in 'we':
        with R.side(sd):
            doorway(k, door)
            for a, b in spans(22, [(-2.6, 2.6)]): arcade(k, a, b)
            with k.use('darkwood', OAK):
                for u in SCONCES[::3] + (-9.4, 9.4):
                    fbox(k, u, 0, 0, .5, H - 1, .16, skip='nb'); fbox(k, u, 0, 0, .64, .5, .24); fbox(k, u, 2.7, 0, .62, .2, .24); bracket(k, u, H - 1.0, .1, .9, .6, .4)
            for u in (-6.0, 6.0, -9.4, 9.4):
                p = wall_sconce(k, u, 3.5, .16, 1.7); m = np.mean(p, 0); k.extras.setdefault('glows', []).append([round(float(v), 2) for v in m] + [1.2])
            for i, u in enumerate((-7.7, -4.3, 4.3, 7.7)):
                j = (i + (sd == 'e') * 2) % 4; y = 4.9
                if j == 0: put(k, 'painting', u, y, .02, w=2.3, wall=True)
                elif j == 1: put(k, 'painting2', u, y, .02, h=2.5, wall=True)
                elif j == 2: framed(k, 'still', u, y, 2.2, 1.65, .03, fw=.2)
                else: framed(k, 'view0', u, y, 1.9, 1.9, .03, fw=.2)
                with k.use('darkwood', OAK): fbox(k, u, 7.0, 0, 2.6, .08, .06)

    with k.use('darkwood', OAK):
        room_trim(k, -8, -11, 8, 11, H - 1.0, .7, .6, 'crown')
        for x in (-4, 0, 4): k.box(x, H - .6, 0, .5, .6, 22, b=.05)
        for z in (-9.4, -6, -2.75, 2.75, 6, 9.4): k.box(0, H - .62, z, 16, .62, .5, b=.05)
    with k.use('darkwood', OAK2): R.ceiling(4)
    with k.use('brass', '#9a7a40'), k.fine():
        for x in (-6, -2, 2, 6):
            for z in (-7.7, -4.4, 0, 4.4, 7.7): k.lathe([(0, -.15), (.2, -.1), (.45, 0)], x, H, z, 10)

    # furnishing along the walls, clear of the doorways and the cameras beside them
    for s in (-1, 1):
        with k.at(s * 5.6, 0, -10.1), detail(.6): plinth(k, 1.0, 1.07); garden_urn(k, 0, 1.07, 0, 1.25)
        if s > 0:
            with k.at(s * 7.3, 0, s * 7.7, -s * PI / 2): sideboard(k, 'cabinet', h=2.9)
        else:
            with k.at(-7.3, 0, -7.7, PI / 2), detail(.6): plinth(k, .8, 1.2); put(k, 'horse', 0, 1.2, 0, .6, h=.8, fine=True)
        with k.at(s * 7.5, 0, -s * 4.3, -s * PI / 2):
            d = sideboard(k, 'console', w=1.9, legs=True)
            if s > 0: put(k, 'bust', 0, d[1], 0, h=.75, fine=True)
            else: put(k, 'china', 0, d[1], 0, h=.7)
            for o in (-.65, .65): put(k, 'candlestick', o, d[1], 0, h=.5); glowpt(k, (o, d[1] + .5, 0), .4)
        with k.at(s * 7.5, 0, s * 4.3, -s * PI / 2), k.fine():
            for o in (-.5, .5):
                with k.at(o, 0, 0): high_chair(k, .62, 1.6, rich=False, arms=False)
        with k.at(s * 7.45, 0, -s * 7.7, -s * PI / 2), detail(.6):
            d = sideboard(k, 'commode', w=1.7); put(k, 'china', -.4, d[1], 0, h=.6); tureen(k, .35, d[1], 0, 1.3)
        with k.at(s * 3.15, 0, 9.7, PI), k.fine():
            with k.use('honed', LIME): k.lathe([(.4, 0), (.4, .12), (.28, .2), (.24, .9), (.36, 1.0), (.36, 1.08), (0, 1.08)], n=16)
            with detail(.6): garden_urn(k, 0, 1.08, 0, .95)

    antechambers(k)
    double_door(k, 'doors', 3.2, 4.0, fn=lambda k, w, h, s: leaf(k, w, h, s, OAK))
    double_door(k, 'kdoors', 3.2, 4.0, fn=lambda k, w, h, s: leaf(k, w, h, s, '#6a4c38'))
    for s in (-1, 1):
        with k.at(s * 8.2, 0, 0, PI / 2), k.use('darkwood', OAK2): k.prism([(-1.65, 4.0)] + [(px, max(py, 4.01)) for px, py in door[1:-1]] + [(1.65, 4.0)], -.2, .2); k.box(0, 3.98, 0, 3.3, .12, .44, b=.02)

    # chandeliers, kept off the centre line so the overhead shot stays clear
    with k.obj('lib_chandelier', solo=True, aodist=.5, noshadow=True):
        put(k, 'chandelier', 0, 0, 0, h=2.6, hang=True)
        with k.use('brass', GILT): k.rod((0, -.1, 0), (0, 2, 0), .025, n=5, cap=False)
    k.extras['chandeliers'] = [[x, 8.2, z, i] for i, (x, z) in enumerate(((-5, -5), (5, 5), (-5, 5), (5, -5)))]
    for x, y, z, _ in k.extras['chandeliers']: glowpt(k, (x, 6.5, z), 2.2)
    banquet(k); feast(k)


def antechambers(k):
    for s in (-1, 1):
        A = Room(k, min(s * 8.4, s * 12.5), -2.5, max(s * 8.4, s * 12.5), 2.5, 5.2)
        k.m('slabs', '#7a6c60', uv=.6); A.floor(1, 0.4); k.m('plaster', '#8a7a68'); A.ceiling(2)
        k.m('plaster', '#b8a888' if s > 0 else '#7a5a50'); A.walls(None, 0.3, 'e' if s < 0 else 'w')
        with k.use('darkwood', OAK2): A.beams(1.3, 'z', .25, .3)
        if s > 0:
            with k.at(12.05, 0, 0, -PI / 2):
                with k.use('wood', '#8a6a4a'):
                    k.box(0, .88, 0, 3.6, .08, .8, b=.02); k.box(0, .2, 0, 3.4, .05, .6, b=0)
                    for sx in (-1, 1):
                        for sz in (-1, 1): k.box(sx * 1.65, 0, sz * .3, .1, .9, .1, b=.01)
                for i in range(3):
                    with k.use('pewter', PEWTER): turn(k, [(.25, 0), (.26, .02), (.22, .04), (.2, .16), (.1, .26), (.02, .28), (.03, .32), (0, .34)], -1.2 + i * .7, .96, 0, 16, 2)
                put(k, 'pot', 1.1, .96, 0, h=.4, fine=True); put(k, 'crock', 0, .25, 0, h=.4, fine=True)
                with k.use('iron', '#3a3634'): k.rod((-2, 2.9, -.35), (2, 2.9, -.35), .02, n=5)
                for i in range(3): put(k, 'pan', -1.2 + i * 1.2, 2.5, -.36, w=.3 + (i % 2) * .1, rx=PI / 2, fine=True)
        else:
            for sd in 'ns':
                with A.side(sd) as w, k.use('darkwood', OAK): dado(k, w, 1.3)
            with A.side('n'): framed(k, 'still', 0, 2.8, 1.8, 1.35, .02)
            with A.side('s'): framed(k, 'view0', 0, 2.8, 1.5, 1.5, .02)
            with A.side('w'):
                with k.use('darkwood', OAK): mould(k, opening(0, 0, 2.2, 3.6, 'round'), [(.3, 0), (.25, .15), (0, .15)], 0)
                with k.use('panels', '#6a4a3a'): k.shape(opening(0, 0, 2.2, 3.6, 'round'), .03)


def banquet(k):
    carpet(k, 'hall', 0, 0, 7.6, 13.0, .012, fringe='#a89478')
    with k.use('walnut', '#6a4a3a'): k.slab(rrect(2.24, 8.04, .08, 3), TOP - .09, TOP, b=.025)
    with k.use('walnut', '#5a3a2a'):
        k.slab(rrect(2.1, 7.9, .06, 2), TOP - .14, TOP - .09, b=.02); k.box(0, TOP - .26, 0, 1.8, .12, 7.6, b=.01)
        for z in (-3.0, 0, 3.0):
            for x in (-.5, .5): turned(k, x, .12, z, TOP - .38, .11, 'bulb', 12)
            k.box(0, 0, z, 1.7, .12, .26, b=.03)
        k.box(0, .1, 0, .16, .1, 6, b=.02)
    # place settings (Shrek's end is left free for the etiquette game)
    setting(k, 0, TOP, 3.62, 0); setting(k, -.74, TOP, -2, -PI / 2); setting(k, .74, TOP, 2, PI / 2)
    for x, z in VOTIVES: votive(k, x, TOP, z, 1.0); glowpt(k, (x, TOP + .13, z), .45, '#ff7a40')
    with k.at(-1.52, 0, -2, PI / 2): high_chair(k, .8, 1.7, .66, .42)
    with k.at(1.48, 0, 2, -PI / 2): high_chair(k, .7, 1.6, .6, .36)
    with k.obj('chair_n', (0, 0, -4.62), solo=True, aodist=0.6): high_chair(k, 1.15, 2.0, .8, .5)
    with k.obj('chair_s', (0, 0, 4.45), solo=True, aodist=0.6), k.at(yaw=PI): high_chair(k, .74, 1.75, .62, .38)


def feast(k):
    # In prop space (origin on the table top). The strip at x=0.6, |z|<1.5 is left for the tasting dishes.
    with k.obj('prop_feast', solo=True, aodist=0.4), detail(.6):
        setting(k, 0, 0, -3.62, PI)

        def dish(x, z, yaw, fn, rx=.26, rz=.36, s=1.0):
            with k.at(x, 0, z, yaw):
                platter(k, 0, 0, 0, rx, rz); garnish(k, 0, .015, 0, rx * .72, rz * .72, 10)
                with k.at(0, .012, 0): fn(k, s)
        dish(-.2, -2.85, .5, fowl, .3, .37, 1.5)
        dish(.05, 2.85, 1.9, lobster_, .34, .5, 1.35)
        dish(-.5, .5, .3, ham, .27, .38, 1.35)
        dish(.45, -1.95, -.4, fowl, .27, .34, 1.3)
        fruitbowl(k, -.45, 0, -1.2, 1.3)
        with k.fine(): fruitbowl(k, -.62, 0, 2.75, 1.15)
        with k.at(-.35, 0, 1.5): fondue(k, 1.35)
        tureen(k, .05, 0, -.95, 1.25)
        with k.at(.12, 0, .3, .3):
            with k.use('wood', '#9a7448'): k.slab(rrect(.26, .8, .1, 3), 0, .025, b=.008)
            with k.at(0, .025, 0): baguette(k, .7, .05)
        with k.at(-.75, 0, -.5): charger(k, 0, 0, 0, .2, lobes=0); gateau(k, .85)
        with k.at(.5, 0, -2.7): charger(k, 0, 0, 0, .2, lobes=0); pie_(k, .16)
        with k.at(-.8, 0, 2.1): charger(k, 0, 0, 0, .18, lobes=0); cheese(k, .13); grapes(k, .05, .12, .1, .8, d=(1, -.3, .5), n=10)
        with k.at(.12, 0, 1.2): charger(k, 0, 0, 0, .17, lobes=0); jelly_(k, .11, '#b02a48')
        for i, (x, z) in enumerate(((.8, -3.3), (-.8, -3.2), (.1, -2.4), (-.1, 2.15), (.75, 2.8), (-.85, 1.5), (-.55, -.05))):
            with k.fine(i % 2 == 1): veg(k, x, 0, z, .15, i % 3)
        ewer(k, .85, 0, -3.75, 1.0, yaw=2); ewer(k, -.88, 0, .05, 1.0, yaw=1); ewer(k, -.6, 0, 3.3, .9, yaw=4)
        for x, z in ((-.85, -2.75), (.2, 2.3), (-.1, -1.6)):
            with k.at(x, 0, z), k.fine(): charger(k, 0, 0, 0, .13, lobes=0); put(k, 'croissant', 0, .01, 0, x * 3, w=.2)
    with k.obj('mess', noao=True, noshadow=True):
        cols = ['#b0602a', '#6a7a30', '#e0d0b0', '#8a2a30', '#d0a040']

        def splat(x, y, z, r):
            ph = k.r.uniform(0, 6); f = lambda a: r * (1 + .3 * math.sin(a * 5 + ph) + .15 * math.sin(a * 9 + ph))
            k.poly([(x + math.cos(a) * f(a), y, z - math.sin(a) * f(a)) for a in np.linspace(0, TAU, 15)[:-1]])
        for i in range(36):
            x, z = k.r.uniform(-1.0, 1.0), k.r.uniform(-3.8, 3.8); k.m('glaze', k.r.choice(cols)); splat(x, .004 + i * .0002, z, k.r.uniform(.05, .16))
            if i % 3 == 0: k.blob(x, .02, z, .04, (1, .6, 1), .3, sub=1)
        for i in range(26):
            x, z = k.r.uniform(-3.3, 3.3), k.r.uniform(-6.3, 6.3)
            if abs(x) < 1.3 and abs(z) < 4.2: continue
            k.m('glaze', k.r.choice(cols)); splat(x, -TOP + .02 + i * .0002, z, k.r.uniform(.1, .26))
