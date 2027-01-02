"""Vehicle and hull builders adapted from tests/snow-crash/art/models.py."""
import math
import numpy as np
from mathutils import Vector
from bkit import Model, M

def lerp_keys(keys, z):
    ks = np.array(keys, float); return [np.interp(z, ks[:, 0], ks[:, i]) for i in range(1, ks.shape[1])]


def wheel(m, name, c, r, w, rim='chrome', spokes=5, side=1, smart=False, lod=1):
    m.part(name, c); x, y, z = c; ax = 'x' if side > 0 else '-x'; n = 28 if lod else 14
    if smart:
        m.lathe('dark', [(0, -w * .4), (r * .45, -w * .4), (r * .5, 0), (r * .45, w * .4), (0, w * .4)], c, ax, n)
        m.lathe('chrome', [(0, w * .4), (r * .25, w * .4), (r * .2, w * .55), (0, w * .58)], c, ax, 16)
        k = 14 if lod else 10
        for i in range(k):
            a = i / k * math.tau; ca, sa = math.cos(a), math.sin(a)
            m.cyl('steel', (x, y + ca * r * .4, z + sa * r * .4), (x, y + ca * r * .92, z + sa * r * .92), r * .06, r * .045, 6)
            m.box('rubber', (x, y + ca * r * .95, z + sa * r * .95), (w, r * .1, r * .36), r * .03, rot=(math.degrees(a), 0, 0), seg=1)
        m.part('body'); return
    h = w / 2
    m.lathe('rubber', [(r * .66, -h * .9), (r * .9, -h), (r * .98, -h * .8), (r, -h * .5), (r, h * .5), (r * .98, h * .8), (r * .9, h), (r * .66, h * .9), (r * .66, -h * .9)], c, ax, n, smooth=70)
    m.lathe('dark', [(0, -h * .3), (r * .67, -h * .3), (r * .67, h * .2), (0, h * .2)], c, ax, n)
    m.lathe(rim, [(r * .6, h * .5), (r * .68, h * .85), (r * .7, h * .9), (r * .64, h * .95), (r * .58, h * .7)], c, ax, n)
    m.lathe(rim, [(0, h * .8), (r * .16, h * .78), (r * .2, h * .6), (0, h * .6)], c, ax, 12)
    if lod:
        for i in range(spokes):
            a = i / spokes * 360; ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
            m.box(rim, (x + side * h * .68, y + ca * r * .38, z + sa * r * .38), (w * .12, r * .5, r * .13), .01, rot=(a, 0, 0), seg=1)
    else: m.lathe(rim, [(0, h * .6), (r * .62, h * .6), (r * .62, h * .62), (0, h * .7)], c, ax, n)
    m.part('body')


def body_rings(L, W, keys, zs, sq=.5, tuck=.06):
    """keys: (z, width factor, bottom, top). Returns cross-section rings for a car body."""
    rings = []
    for z in zs:
        wf, y0, y1 = lerp_keys(keys, z); w = W / 2 * wf; h = y1 - y0
        half = [(0, y0), (w * .8, y0), (w * (.97 - tuck * .3), y0 + h * .06), (w, y0 + h * .3), (w, y0 + h * .62), (w * .985, y0 + h * .8),
                (w * (.95 - tuck * .3), y0 + h * .93), (w * .86, y0 + h * .99), (w * .5, y1 + h * .02), (0, y1 + h * .03)]
        ring = [(x, y, z) for x, y in half] + [(-x, y, z) for x, y in half[-2:0:-1]]
        rings.append(ring)
    return rings


def cabin_rings(W, keys, zs, base):
    rings = []
    for z in zs:
        top, wf = lerp_keys(keys, z); y0 = base(z) - .04; w = W / 2 * wf; h = max(top - y0, .01)
        half = [(0, y0), (w, y0), (w * .97, y0 + h * .3), (w * .86, y0 + h * .85), (w * .78, y0 + h * .97), (w * .5, y0 + h), (0, y0 + h * 1.01)]
        rings.append([(x, y, z) for x, y in half] + [(-x, y, z) for x, y in half[-2:0:-1]])
    return rings


def car(name, L=4.6, W=1.85, keys=None, cab=None, wb=2.7, r=.34, tw=.24, paint='paint', roof='paint', lod=1, extra=None, rim='chrome', lamp='lamp', spoiler=False, wz=0):
    m = Model(name)
    keys = keys or [(-L / 2, .86, .32, .78), (-L / 2 + .12, .95, .26, .9), (-L / 2 + .5, 1, .22, .95), (0, 1, .2, .93), (L / 2 - .9, 1, .2, .86), (L / 2 - .25, .96, .22, .76), (L / 2, .84, .28, .62)]
    cab = cab or [(-1.55, .9, .84), (-.85, 1.4, .86), (-.2, 1.44, .86), (.35, 1.4, .86), (1.05, .88, .86)]
    top = lambda z: lerp_keys(keys, z)[2]
    zs = np.unique(np.concatenate([np.linspace(-L / 2, L / 2, 30 if lod else 14), [k[0] for k in keys]]))
    body = m.loft(paint, body_rings(L, W, keys, zs), smooth=50)
    axles = [wb / 2 + wz, -wb / 2 + wz]
    if lod:
        for z in axles: m.cut(body, m.cyl('trim', (-W, r, z), (W, r, z), r * 1.13, n=24))
        for z in axles: m.cyl('trim', (-W / 2 + .3, r, z), (W / 2 - .3, r, z), r * 1.1, n=16)
    cz = np.unique(np.concatenate([np.linspace(cab[0][0], cab[-1][0], 16 if lod else 8), [k[0] for k in cab]]))
    m.loft('glass', cabin_rings(W, cab, cz, top), smooth=60)
    # roof skin and pillars
    rz = [k[0] for k in cab[1:-1]]; r0, r1 = rz[0], rz[-1]
    rk = [(z, t + .015, wf * .9) for z, t, wf in cab[1:-1]]
    rr = []
    for z in np.linspace(r0 - .02, r1 + .02, 8):
        t, wf = lerp_keys(cab, z); w = W / 2 * wf
        half = [(0, t - .03), (w * .84, t - .06), (w * .86, t - .03), (w * .79, t + .005), (w * .5, t + .02), (0, t + .025)]
        rr.append([(x, y, z) for x, y in half] + [(-x, y, z) for x, y in half[-2:0:-1]])
    m.loft(roof, rr, smooth=60)
    def edge(z, f):
        t, wf = lerp_keys(cab, z); w = W / 2 * wf; y0 = top(z) - .04
        return (w * (1 - .15 * f) + .005, y0 + (t - y0) * f, z)
    for s in (1, -1):
        S = lambda p: (p[0] * s, p[1], p[2])
        m.tube(roof, [S(edge(cab[-1][0] - .05, .05)), S(edge(r1, .9))], .035, 6)
        m.tube(roof, [S(edge(cab[0][0] + .08, .05)), S(edge(r0, .9))], .06, 6)
        zm = (r0 + r1) / 2 - .1
        m.tube('trim', [S(edge(zm, 0)), S(edge(zm, .9))], .04, 6)
        if lod:
            zf = cab[-1][0] - .25
            m.box(paint, (s * (W / 2 + .06), top(zf) + .08, zf), (.16, .1, .1), .03)
            for dz in (-.2, .8):
                m.box('chrome', (s * (W / 2 + .003), top(zm + dz) - .12, zm + dz - .5), (.02, .025, .14), .005, seg=1)
            for dz in (-.75, .1, 1.0):
                m.box('trim', (s * (W / 2 + .001), .58, zm + dz), (.008, .5, .012), 0)
    # lamps, grille, bumpers
    wf, y0, y1 = lerp_keys(keys, L / 2); fw = W / 2 * wf
    wb_, b0, b1 = lerp_keys(keys, -L / 2); bw = W / 2 * wb_
    for s in (1, -1):
        m.box(lamp, (s * fw * .68, y1 - .1, L / 2 - .03), (fw * .42, .09, .1), .02, seg=1)
        m.box('tail', (s * bw * .66, b1 - .1, -L / 2 + .02), (bw * .5, .1, .08), .02, seg=1)
    m.box('trim', (0, y0 + (y1 - y0) * .45, L / 2 - .01), (fw * .8, (y1 - y0) * .4, .06), .02, seg=1)
    m.box('trim', (0, y0 + .06, L / 2 - .12), (fw * 2.05, .1, .3), .03, seg=1)
    m.box('trim', (0, b0 + .06, -L / 2 + .12), (bw * 2.05, .12, .3), .03, seg=1)
    m.box('white', (0, b0 + (b1 - b0) * .5, -L / 2 - .005), (.32, .15, .02), 0)
    if spoiler:
        m.box(paint, (0, b1 + .2, -L / 2 + .2), (W * .95, .04, .3), .015, rot=(-8, 0, 0))
        for s in (1, -1): m.box('trim', (s * .5, b1 + .12, -L / 2 + .22), (.04, .2, .15), .01, seg=1)
    m.marks = {'head': [fw * .68, y1 - .1, L / 2], 'tail': [bw * .66, b1 - .1, -L / 2], 'roof': max(k[1] for k in cab)}
    if extra: extra(m, L, W, top)
    for i, z in enumerate(axles):
        for s in (1, -1):
            c = (s * (W / 2 - tw / 2 - .02), r, z)
            if lod: wheel(m, f'w{i}{"l" if s > 0 else "r"}', c, r, tw, rim, side=s)
            else:
                m.cyl('rubber', (c[0] - tw / 2, r, z), (c[0] + tw / 2 + s * .03, r, z), r, n=12)
                m.cyl('steel', (c[0], r, z), (c[0] + s * (tw / 2 + .04), r, z), r * .6, n=10)
    return m


def taxisign(m, L, W, top):
    m.box('amber', (0, 1.53, -.2), (.6, .16, .25), .03, taper=(.8, .7))
    for s in (1, -1):
        for i in range(10): m.box('black', (s * (W / 2 + .003), .7 + (i % 2) * .06, -1 + i * .2), (.01, .06, .2), 0)


def van(name='van', L=5.0, W=2.0, H=2.0, lod=1, extra=None):
    keys = [(-L / 2, .95, .4, H - .1), (-L / 2 + .1, 1, .35, H - .05), (L / 2 - 1.3, 1, .35, H - .05), (L / 2 - .6, 1, .35, 1.15), (L / 2 - .1, .97, .38, 1.05), (L / 2, .9, .42, .95)]
    m = Model(name)
    zs = np.unique(np.concatenate([np.linspace(-L / 2, L / 2, 20), [k[0] for k in keys]]))
    rings = []
    for z in zs:
        wf, y0, y1 = lerp_keys(keys, z); w = W / 2 * wf
        half = [(0, y0), (w * .95, y0), (w, y0 + .1), (w, min(1.1, y1 - .1)), (w * .93, y1 - .12), (w * .85, y1), (0, y1 + .02)]
        rings.append([(x, y, z) for x, y in half] + [(-x, y, z) for x, y in half[-2:0:-1]])
    body = m.loft('paint', rings, smooth=45)
    wb = L * .62
    if lod:
        for z in (wb / 2, -wb / 2):
            m.cut(body, m.cyl('trim', (-W, .38, z), (W, .38, z), .44, n=20)); m.cyl('trim', (-W / 2 + .3, .38, z), (W / 2 - .3, .38, z), .43, n=14)
    zf = L / 2 - 1.3
    m.loft('glass', [[(-W * .42, 1.18, L / 2 - .6), (W * .42, 1.18, L / 2 - .6), (W * .4, H - .12, zf + .08), (-W * .4, H - .12, zf + .08)],
                     [(-W * .42, 1.16, L / 2 - .64), (W * .42, 1.16, L / 2 - .64), (W * .4, H - .14, zf + .04), (-W * .4, H - .14, zf + .04)]], smooth=0)
    for s in (1, -1):
        m.extrude('glass', [(zf - .6, 1.2), (L / 2 - .75, 1.2), (zf, H - .22), (zf - .6, H - .22)], .04, (s * W * .475, 0, 0), bevel=0, rot=(0, 0, 0))
        m.box('lamp', (s * W * .33, .85, L / 2), (.35, .15, .06), .02, seg=1); m.box('tail', (s * W * .42, 1.0, -L / 2), (.12, .4, .06), .02, seg=1)
        m.box('trim', (s * (W / 2 + .1), 1.3, L / 2 - .8), (.08, .25, .12), .02, seg=1)
    m.box('trim', (0, .8, L / 2), (.8, .25, .05), .02, seg=1)
    for z in (L / 2, -L / 2): m.box('trim', (0, .45, z), (W, .2, .2), .04, seg=1)
    m.marks = {'head': [W * .33, .85, L / 2], 'tail': [W * .42, 1.0, -L / 2], 'roof': H}
    if extra: extra(m, L, W, H)
    for i, z in enumerate((wb / 2, -wb / 2)):
        for s in (1, -1):
            c = (s * (W / 2 - .15), .38, z)
            if lod: wheel(m, f'w{i}{"l" if s > 0 else "r"}', c, .38, .26, 'steel', side=s)
            else: m.cyl('rubber', (c[0] - .13, .38, z), (c[0] + .13 + s * .03, .38, z), .38, n=12)
    return m


def rotor(m, name, c, R, n=4, axis='y', chord=.4):
    m.part(name, c); x, y, z = c
    if axis == 'y':
        m.cyl('dark', (x, y - .2, z), (x, y + .2, z), .3, n=12)
        for i in range(n):
            a = i / n * math.tau
            m.box('black', (x + math.sin(a) * R / 2, y, z + math.cos(a) * R / 2), (chord, .05, R), .01, rot=(0, math.degrees(a), 4), seg=1)
    else:
        for i in range(n): m.box('black', c, (.05, R * 2, chord * .6), .01, rot=(i * 180 / n, 0, 0), seg=1)
    m.part('body')


def heli(name, kind):
    m = Model(name, .5)
    if kind == 'tandem':
        m.hull('gloss', [(-7, .9, 1.2, 3.6), (-6, 1.4, .8, 3.8), (4, 1.4, .7, 3.8), (6, 1.2, .9, 3.4), (7.2, .6, 1.3, 2.4)], 20, 4)
        m.hull('glass', [(5.6, 1.28, 2.0, 3.5), (6.6, 1.0, 1.9, 3.0), (7.25, .5, 1.8, 2.4)], 16, 3)
        m.hull('gloss', [(-7.2, .5, 3.4, 5.2), (-5.5, .6, 3.4, 5.0), (-4, .4, 3.5, 3.9)], 12); m.hull('gloss', [(3.5, .5, 3.6, 4.0), (4.8, .5, 3.6, 4.5), (5.6, .4, 3.4, 4.4)], 12)
        for s in (1, -1):
            m.cyl('dark', (s * 1.3, 3.6, -6.5), (s * 1.3, 3.6, -4), .55, n=14); m.hull('gloss', [(-4, .3, .8, 1.4, 3, s * 1.5), (3, .3, .8, 1.4, 3, s * 1.5)], 8)
            for z in (-4.5, 4): m.cyl('rubber', (s * 1.4, .4, z), (s * 1.8, .4, z), .4, n=12)
        m.box('lred', (0, .7, 5), (.3, .1, .3), .02)
        rotor(m, 'r0', (0, 4.7, 5), 7.5, 3); rotor(m, 'r1', (0, 5.4, -6.3), 7.5, 3)
    else:
        gun = kind == 'gun'; mat = 'olive' if gun else 'paint'; k = 1.25 if gun else 1
        S = lambda *a: tuple(v * k for v in a)
        m.hull(mat, [S(-2.5, .5, 1.2, 2.4), S(-1.5, 1.1, .7, 2.9), S(1.2, 1.15, .7, 2.9), S(2.6, .9, .8, 2.4), S(3.6, .4, 1.1, 1.8)], 20, 3)
        m.hull('glass', [S(1.3, 1.17, 1.5, 2.85), S(2.6, .93, 1.4, 2.45), S(3.5, .45, 1.4, 1.9)], 16, 3)
        m.hull(mat, [S(-8, .15, 2.0, 2.4), S(-2.3, .45, 1.6, 2.5)], 12, 2.5)
        m.extrude(mat, [S(-8.4, 2.0), S(-7.4, 2.1), S(-8.2, 3.8), S(-8.8, 3.8)], .15 * k, bevel=.03)
        m.box(mat, S(0, 2.2, -6.8), S(2.6, .08, .6), .02)
        m.hull(mat, [S(-2, .4, 2.7, 3.2), S(-1, .7, 2.7, 3.5), S(.8, .6, 2.7, 3.4), S(1.3, .3, 2.7, 3.0)], 12)
        m.cyl('dark', S(0, 3.3, -.3), S(0, 3.9, -.3), .15, n=10)
        for s in (1, -1):
            m.box('glass', S(s * 1.13, 2.1, .2), S(.06, .8, 1.6), .03)
            if gun:
                m.box(mat, S(s * 1.9, 2.0, -.3), S(1.8, .12, 1.0), .03, rot=(0, 0, -s * 10))
                m.cyl('dark', S(s * 2.4, 1.6, -1.1), S(s * 2.4, 1.6, .6), .3, n=12); m.cyl('dark', S(s * 1.7, 1.7, -1), S(s * 1.7, 1.7, .5), .25, n=12)
                for z in (1.5, -1.5): m.cyl('rubber', S(s * 1.0, .35, z), S(s * 1.3, .35, z), .35 * k, n=12); m.cyl('dark', S(s * 1.1, .35, z), S(s * .8, 1, z), .07, n=6)
            else:
                m.tube('dark', [(s * 1.2, .08, -1.8), (s * 1.2, .08, 2), (s * 1.2, .3, 2.5)], .06)
                for z in (-1, 1.2): m.cyl('dark', (s * 1.2, .08, z), (s * .7, .9, z), .05, n=6)
            m.box('lred' if s > 0 else 'lgreen', S(s * 1.18, 1.5, 0), (.08, .08, .15), 0)
        if gun: m.cyl('gun', S(0, .8, 2.8), S(0, .7, 4.2), .1, n=8); m.ball('dark', S(0, .9, 2.8), .35)
        rotor(m, 'r0', S(0, 3.95, -.3), 6.5 * k, 5 if gun else 4, chord=.45 * k); rotor(m, 'r1', S(.25, 3.2, -8.4), 1.2 * k, 2, 'x')
    return m


# ---------------------------------------------------------------- vessels. Waterline at y=0.
def boat_hull(m, mat, L, W, D, F, sheer=.3, n=18, bow=1.0, deck='wood2', vee=.5, transom=.8):
    """D draft, F freeboard."""
    rings, top = [], []
    for i in range(n + 1):
        t = i / n; z = -L / 2 + t * L
        w = W / 2 * (transom + (1 - transom) * min(1, t / .4)) if t < .4 else W / 2 * max(.02, 1 - ((t - .4) / .6) ** (2.2 / bow))
        f = F + sheer * F * max(0, (t - .4) / .6) ** 2; d = D * (1 - max(0, (t - .75) / .25) * .8)
        half = [(0, -d), (w * (.5 + .3 * (1 - vee)), -d * (1 - vee * .6)), (w * .92, -d * .1 + .02), (w, f * .6), (w * 1.02, f)]
        rings.append([(-x, y, z) for x, y in half[:0:-1]] + [(x, y, z) for x, y in half]); top.append((w, f, z))
    m.loft(mat, rings, closed=True, smooth=50)
    if deck: m.loft(deck, [[(-w * .93, f - .02, z), (w * .93, f - .02, z), (w * .93, f + .02, z), (-w * .93, f + .02, z)] for w, f, z in top[1:-1]], smooth=30)
    return top


def rail(m, top, h=1.0, step=2, mat='steel'):
    for s in (1, -1):
        pts = [(s * w * .97, f + h, z) for w, f, z in top[::step]]
        m.tube(mat, pts, .03, 5)
        for (w, f, z) in top[::step]: m.cyl(mat, (s * w * .97, f, z), (s * w * .97, f + h, z), .025, n=5)




# ---------------------------------------------------------------- remodelled hero vehicles
from craft import at, fine, surf, sweep, revolve, rect, circle, spline, fillet, pipe, rod, ss, slab, rrect


def tyre(m, c, r, w, side, rim='alu', holes=8, n=28):
    x, y, z = c; h = w / 2; rot = (0, 0, -90 * side)
    R = lambda mat, prof, k=n, **kw: revolve(m, mat, prof, c, k, rot, **kw)
    R('rubber', [(r * .62, -h * .85), (r * .85, -h), (r * .96, -h * .9), (r, -h * .6), (r, -h * .25), (r * .975, -h * .2), (r, -h * .15), (r, h * .15), (r * .975, h * .2), (r, h * .25), (r, h * .6), (r * .96, h * .9), (r * .85, h), (r * .62, h * .85)], smooth=70)
    R('dark', [(r * .64, -h * .8), (r * .64, h * .5), (0, h * .5)])
    R(rim, [(0, h * .78), (r * .2, h * .76), (r * .3, h * .66), (r * .5, h * .62), (r * .6, h * .8), (r * .66, h * .86), (r * .64, h * .5)])
    with fine(m):
        for i in range(holes):
            a = i / holes * math.tau; p = (x + side * h * .64, y + math.cos(a) * r * .42, z + math.sin(a) * r * .42)
            m.cyl('void', p, (p[0] + side * .006, p[1], p[2]), r * .07, n=8)
        for i in range(5):
            a = i / 5 * math.tau; p = (x + side * h * .76, y + math.cos(a) * r * .14, z + math.sin(a) * r * .14)
            m.cyl('chrome', p, (p[0] + side * .012, p[1], p[2]), r * .025, n=6)


def shell(m, mat, secs, half, smooth=40):
    """Loft a body from stations; half(station) gives the right-hand outline from bottom centre to top centre."""
    rings = []
    for s in secs:
        z = s[0]; H = half(*s[1:]); rings.append([(x, y, z) for x, y in H] + [(-x, y, z) for x, y in H[-2:0:-1]])
    return m.loft(mat, rings, smooth=smooth)


def quad(m, mat, pts, **k):
    return m.mesh(mat, pts, [tuple(range(len(pts)))], smooth=0, two=True, **k)


def santana():
    """A boxy black three-box saloon of the 1980s."""
    m = Model('santana'); m.lod = .12
    L, W, r, wb = 4.55, 1.70, .32, 2.55; F, B = L / 2, -L / 2; hw = W / 2
    keys = [(B, .93, .36, .9), (B + .06, .98, .3, .95), (B + .3, 1, .27, .96), (-1.4, 1, .25, .95), (0, 1, .24, .93), (1.0, 1, .24, .91), (F - .25, .99, .26, .85), (F - .05, .97, .3, .82), (F, .93, .36, .78)]
    top = lambda z: lerp_keys(keys, z)[2]
    def half(wf, y0, y1):
        w = hw * wf; h = y1 - y0
        return [(0, y0), (w * .9, y0), (w * .97, y0 + .03), (w * .99, y0 + h * .25), (w, y0 + h * .62), (w * 1.004, y0 + h * .66), (w * .985, y1 - .05), (w * .965, y1 - .012), (w * .92, y1), (w * .5, y1 + .012), (0, y1 + .018)]
    zs = np.unique(np.concatenate([np.linspace(B, F, 24), [k[0] for k in keys]]))
    body = shell(m, 'carpaint', [(z, *lerp_keys(keys, z)) for z in zs], half, 35)
    for z in (wb / 2, -wb / 2):
        m.cut(body, m.cyl('trim', (-W, r, z), (W, r, z), r * 1.14, n=28)); m.cyl('trim', (-hw + .28, r, z), (hw - .28, r, z), r * 1.12, n=16)
    # greenhouse
    z0, z1, z2, z3, roof = -1.45, -.92, .38, .98, 1.42
    gb, gt = hw * .9, hw * .72
    def side(z, t, s, o=0):
        yb = top(z) - .01
        return (s * (gb + (gt - gb) * t + o), yb + (roof - .03 - yb) * t, z)
    def cab(z):
        t = np.interp(z, [z0, z1, z2, z3], [0, 1, 1, 0]); yb = top(z) - .02; yt = yb + max(.005, (roof - yb) * t); wt = gb + (gt - gb) * t
        return [(0, yb), (gb, yb), (wt, yt - .03 * t), (wt * .93, yt), (0, yt + .015 * t)]
    rings = [[(x, y, z) for x, y in cab(z)] + [(-x, y, z) for x, y in cab(z)[-2:0:-1]] for z in (z0, z1, z2, z3)]
    m.loft('carglass', rings, smooth=20)
    slab(m, 'carpaint', (0, roof + .002, (z1 + z2) / 2), gt * 2 + .03, z2 - z1 + .06, .05, .08, .02)
    for s in (1, -1):
        P = lambda z, t, o=.006: side(z, t, s, o)
        # pillars
        quad(m, 'carpaint', [P(z0 - .02, 0), P(z0 + .42, 0), P(z1 + .2, 1), P(z1 - .01, 1)])
        rod(m, 'carpaint', P(z3, 0, 0), P(z2, 1, 0), .05, .06, .01)
        quad(m, 'trim', [P(-.3, 0), P(-.2, 0), P(-.2, 1), P(-.3, 1)])
        quad(m, 'trim', [P(-.86, 0), P(-.83, 0), P(-.78, 1), P(-.81, 1)])
        sweep(m, 'chrome', [P(z0 + .42, .02, .01), P(z3 - .04, .02, .01)], rect(.012, .018))
        sweep(m, 'chrome', [P(z1 + .2, .97, .012), P(z2 - .03, .97, .012)], rect(.01, .015))
        sweep(m, 'chrome', [P(z0 + .42, .02, .01), P(z1 + .2, .97, .012)], rect(.01, .015))
        # rubbing strip, shut lines, handles, mirror
        x = s * hw
        for a, b in ((B + .2, -wb / 2 - .4), (-wb / 2 + .4, wb / 2 - .4), (wb / 2 + .4, F - .2)): m.box('trim', (x, .56, (a + b) / 2), (.025, .05, b - a), .008, seg=1)
        m.box('trim', (x * .985, .29, 0), (.03, .07, wb - .85), .01, seg=1)
        with fine(m):
            for zz, y0 in ((.86, .3), (-.25, .3), (-.86, .62)): m.box('void', (x * 1.0, (y0 + .9) / 2, zz), (.012, .9 - y0, .008), 0)
            for zz in (-.12, -.75): m.box('trim', (x, .82, zz), (.03, .035, .15), .01, seg=1)
        m.box('trim', (s * (hw + .07), 1.0, .78), (.15, .1, .07), .025); rod(m, 'trim', (s * (hw - .06), .93, .82), (s * (hw + .03), .98, .79), .03)
        m.box('chrome', (s * (hw + .07), 1.0, .744), (.12, .075, .005), 0)
        # lamps
        m.box('trim', (s * .55, .66, F - .005), (.44, .17, .04), .01, seg=1)
        m.box('lampoff', (s * .52, .66, F + .012), (.32, .13, .02), .008, seg=1); m.decal('headlamp', (s * .52, .66, F + .023), .3, .115)
        m.box('amberlens', (s * .735, .66, F + .005), (.08, .13, .03), .008, seg=1)
        m.box('tail', (s * .52, .76, B - .004), (.46, .15, .03), .01, seg=1)
        m.box('amberlens', (s * .66, .76, B - .012), (.14, .13, .02), 0); m.box('lampoff', (s * .36, .76, B - .012), (.1, .13, .02), 0)
        for z in (wb / 2, -wb / 2):
            arc = [(s * (hw + .004), r + math.sin(a) * r * 1.16, z + math.cos(a) * r * 1.16) for a in np.linspace(.05, math.pi - .05, 14)]
            sweep(m, 'carpaint', arc, rect(.02, .03, .006))
    m.box('trim', (0, .66, F - .005), (.68, .17, .04), .005, seg=1); m.decal('cargrille', (0, .66, F + .016), .66, .15)
    m.box('trim', (0, .76, B), (.58, .15, .02), 0)
    for z, d in ((F, 1), (B, -1)):
        path = fillet([(-hw - .01, .42, z - d * .4), (-hw - .01, .42, z + d * .0), (hw + .01, .42, z + d * .0), (hw + .01, .42, z - d * .4)], .15, 4)
        sweep(m, 'trim', path, rect(.1, .14, .03)); sweep(m, 'chrome', [(p[0] * 1.01, .45, p[2] + d * .012) for p in path], rect(.1, .015))
        m.box('trim', (0, .42, z + d * .06), (.46, .15, .01), 0); m.decal('numberplate', (0, .42, z + d * .066), .44, .14, '+z' if d > 0 else '-z')
    with fine(m):
        for x in (-.35, .2): rod(m, 'trim', (x - .2, top(.95) + .03, .93), (x + .25, top(.95) + .07, .86), .012)
        m.cyl('chrome', (-.6, 1.0 - .04, -1.9), (-.6, 1.42, -2.0), .004, .002, 4)
        m.cyl('dark', (.5, .26, B + .3), (.5, .26, B - .02), .025, n=8)
    m.marks = {'head': [0.5474000000000001, 0.64, 2.275], 'tail': [0.51975, 0.76, -2.275], 'roof': 1.42}
    for i, z in enumerate((wb / 2, -wb / 2)):
        for s in (1, -1):
            c = (s * .735, r, z); m.part(f'w{i}{"l" if s > 0 else "r"}', c); tyre(m, (c[0] + s * .02, r, z), r, .2, s); m.part('body')
    return m


def ambulance():
    """A high-roofed ambulance van. The set opens its rear, so the back stays flat."""
    m = Model('ambulance'); m.lod = .15
    L, W, H = 5.4, 2.06, 2.4; F, B, hw = L / 2, -L / 2, W / 2; wb, r = L * .62, .38
    keys = [(B, .97, .42, H - .08), (B + .08, 1, .38, H - .04), (1.25, 1, .38, H - .04), (1.45, 1, .38, H - .14), (2.1, 1, .38, 1.22), (F - .15, .98, .4, 1.1), (F, .92, .45, .98)]
    def half(wf, y0, y1):
        w = hw * wf; k = min(1, max(0, (y1 - 1.2) / .8)); sh = 1.15 if y1 > 1.3 else y1 - .12
        return [(0, y0), (w * .94, y0), (w, y0 + .08), (w, sh), (w * (1 - .05 * k), y1 - .16 * k - .06), (w * (1 - .08 * k) - .03, y1 - .03), (w * .85, y1), (0, y1 + .02)]
    zs = np.unique(np.concatenate([np.linspace(B, F, 22), [k[0] for k in keys]]))
    body = shell(m, 'carpaint2', [(z, *lerp_keys(keys, z)) for z in zs], half, 40)
    for z in (wb / 2, -wb / 2):
        m.cut(body, m.cyl('trim', (-W, r, z), (W, r, z), r * 1.15, n=24)); m.cyl('trim', (-hw + .3, r, z), (hw - .3, r, z), r * 1.12, n=14)
    sx = lambda y: hw * (1 - .05 * np.clip((y - 1.15) / (H - .2 - 1.15), 0, 1))
    # windscreen
    ws = lambda x, t, o=.012: (x * (.9 - .06 * t), 1.25 + t * .98 + o * .6, 2.08 - t * .62 + o)
    quad(m, 'trim', [ws(-1.02, -.02, .006), ws(1.02, -.02, .006), ws(1.02, 1.0, .006), ws(-1.02, 1.0, .006)])
    quad(m, 'carglass', [ws(-.97, .02), ws(.97, .02), ws(.97, .96), ws(-.97, .96)])
    for s in (1, -1):
        S = lambda z, y, o=.008: (s * (sx(y) + o), y, z)
        def pane(pts):
            cz, cy = np.mean(pts, 0); quad(m, 'trim', [S(cz + (z - cz) * 1.08, cy + (y - cy) * 1.1, .006) for z, y in pts]); quad(m, 'carglass', [S(z, y, .012) for z, y in pts])
        pane([(.95, 1.3), (1.95, 1.3), (1.5, 2.0), (.95, 2.0)]); pane([(.05, 1.35), (.7, 1.35), (.7, 1.95), (.05, 1.95)])
        pane([(-2.3, 1.4), (-1.5, 1.4), (-1.5, 1.9), (-2.3, 1.9)])
        x = s * (hw + .006)
        m.box('signal', (x, 1.02, -.25), (.012, .16, 4.7), 0); m.box('blue', (x, .9, -.25), (.012, .05, 4.7), 0)
        f = '+x' if s > 0 else '-x'
        with at(m, s * (sx(1.62) + .01), 1.62, -.75, rz=s * 3):
            m.box('signal', (0, 0, 0), (.012, .5, .16), 0); m.box('signal', (0, 0, 0), (.012, .16, .5), 0)
        m.box('trim', (x, .55, 0), (.03, .1, wb - 1.0), .01, seg=1)
        with fine(m):
            for zz in (.85, -.1): m.box('void', (x, .95, zz), (.01, 1.0, .01), 0)
            for zz in (1.0, .72): m.box('trim', (x + s * .01, 1.2, zz), (.03, .04, .16), .01, seg=1)
        m.box('trim', (s * (hw + .1), 1.42, 1.9), (.1, .28, .1), .03); rod(m, 'trim', (s * (hw - .05), 1.3, 1.95), (s * (hw + .08), 1.36, 1.9), .04)
        m.box('lamp', (s * .69, .86, F - .01), (.36, .16, .06), .02, seg=1); m.box('amberlens', (s * .9, .86, F - .06), (.08, .14, .08), .01, seg=1)
        m.box('tail', (s * .9, 1.0, B - .005), (.12, .42, .04), .01, seg=1)
        m.box('lblue' if s < 0 else 'lred', (s * (sx(2.2) + .01), 2.2, B + .3), (.05, .1, .25), .02, seg=1)
        for z in (wb / 2, -wb / 2):
            tyre(m, (s * (hw - .15), r, z), r, .25, s, 'steel', 6, 22)
            sweep(m, 'trim', [(s * (hw + .005), r + math.sin(a) * r * 1.18, z + math.cos(a) * r * 1.18) for a in np.linspace(0, math.pi, 14)], rect(.04, .05, .01))
    m.box('trim', (0, .82, F - .005), (.9, .26, .05), .01, seg=1); m.decal('cargrille', (0, .82, F + .021), .86, .22)
    for z, d in ((F, 1), (B, -1)):
        m.box('trim', (0, .5, z - d * .02), (W, .22, .22), .05, seg=2); m.decal('numberplate', (0, .5, z + d * .092), .44, .14, '+z' if d > 0 else '-z')
    # rear doors
    m.box('void', (0, 1.4, B - .003), (.012, 1.6, .01), 0)
    for s in (1, -1): m.box('carglass', (s * .42, 1.75, B - .004), (.6, .5, .012), 0); m.box('signal', (s * .42, 1.02, B - .004), (.8, .16, .012), 0)
    # light bar
    m.box('trim', (0, H - .02, 1.05), (1.5, .06, .3), .02, seg=1)
    for s, c in ((-1, 'lblue'), (1, 'lred')):
        for k in range(3): m.box(c, (s * (.22 + k * .21), H + .06, 1.05), (.19, .12, .26), .03, seg=2)
    m.box('white', (0, H + .06, 1.05), (.2, .12, .26), .02, seg=1)
    m.marks = {'head': [2.1 * .33, .85, L / 2], 'tail': [2.1 * .42, 1.0, -L / 2], 'roof': 2.4}
    return m


def cheap_tyre(m, c, r, w, side, rim='alu', n=16):
    rot = (0, 0, -90 * side); h = w / 2
    revolve(m, 'rubber', [(r * .62, -h * .85), (r * .95, -h), (r, -h * .6), (r, h * .6), (r * .95, h), (r * .62, h * .85)], c, n, rot, smooth=70)
    revolve(m, rim, [(r * .64, h * .85), (r * .55, h * .7), (r * .25, h * .62), (r * .15, h * .75), (0, h * .78)], c, n, rot)
    for i in range(5):
        a = i / 5 * math.tau; p = (c[0] + side * h * .66, c[1] + math.cos(a) * r * .4, c[2] + math.sin(a) * r * .4)
        m.box('void', p, (.01, r * .2, r * .14), 0, rot=(math.degrees(a), 0, 0))


def saloon(name='car', lod=1):
    """An ordinary four-door saloon of about 2000. Same measures and marks as car()."""
    m = Model(name); m.lod = .12
    L, W, r, wb = 4.6, 1.82, .34, 2.7; F, B, hw = L / 2, -L / 2, W / 2
    keys = [(B, .84, .36, .8), (B + .08, .92, .3, .92), (B + .35, .98, .26, .97), (-1.5, 1, .24, .98), (0, 1, .22, .95), (1.0, 1, .22, .91), (F - .4, .98, .24, .82), (F - .12, .94, .27, .76), (F, .88, .32, .7)]
    K = spline(keys, 4)
    g = lambda z: [np.interp(z, K[:, 0], K[:, i]) for i in (1, 2, 3)]
    top = lambda z: g(z)[2]
    def half(wf, y0, y1):
        w = hw * wf; h = y1 - y0
        return [(0, y0), (w * .88, y0), (w * .96, y0 + .04), (w * .995, y0 + h * .3), (w, y0 + h * .6), (w * .99, y0 + h * .72), (w * .96, y1 - .07), (w * .92, y1 - .02), (w * .85, y1), (w * .45, y1 + .02), (0, y1 + .028)]
    zs = np.unique(np.concatenate([np.linspace(B, F, 30 if lod else 14), [B + .04, B + .1, F - .04, F - .1]]))
    body = shell(m, 'carpaint2', [(z, *g(z)) for z in zs], half, 45)
    for z in (wb / 2, -wb / 2):
        m.cut(body, m.cyl('trim', (-W, r, z), (W, r, z), r * 1.13, n=24 if lod else 14)); m.cyl('trim', (-hw + .3, r, z), (hw - .3, r, z), r * 1.1, n=14)
    z0, z1, z2, z3, roof = -1.6, -.9, .3, 1.05, 1.42
    gb, gt = hw * .86, hw * .68
    def ct(z): return float(np.interp(z, [z0, z1, z2, z3], [0, 1, 1, 0]))
    def ct_top(z):
        t = ct(z); yb = top(z) - .02; crown = .02 * math.sin(math.pi * np.clip((z - z1) / (z2 - z1), 0, 1))
        return yb + max(.005, (roof - .02 + crown - yb) * t)
    def side(z, t, s, o=0):
        yb = top(z) - .02; return (s * (gb + (gt - gb) * t + o), yb + (roof - .05 - yb) * t, z)
    def cab(z):
        t = ct(z); yb = top(z) - .02; yt = ct_top(z); wt = gb + (gt - gb) * t
        return [(0, yb), (gb, yb), (wt, yt - .03 * t), (wt * .9, yt), (wt * .5, yt + .015 * t), (0, yt + .02 * t)]
    cz = [z0, z0 + .35, z1, (z1 + z2) / 2, z2, z3 - .37, z3]
    m.loft('carglass', [[(x, y, z) for x, y in cab(z)] + [(-x, y, z) for x, y in cab(z)[-2:0:-1]] for z in cz], smooth=50)
    # roof skin
    rr = []
    for z in np.linspace(z1 - .03, z2 + .03, 6):
        yt = ct_top(min(max(z, z1), z2)); H = [(0, yt - .03), (gt + .012, yt - .05), (gt + .012, yt - .02), (gt * .92, yt + .012), (gt * .5, yt + .03), (0, yt + .035)]
        rr.append([(x, y, z) for x, y in H] + [(-x, y, z) for x, y in H[-2:0:-1]])
    m.loft('carpaint2', rr, smooth=60)
    for s in (1, -1):
        P = lambda z, t, o=.008: side(z, t, s, o)
        quad(m, 'carpaint2', [P(z0 - .02, 0), P(z0 + .5, 0), P(z1 + .22, 1), P(z1 - .01, 1)])
        rod(m, 'carpaint2', P(z3, 0, 0), P(z2, 1, 0), .05, .07, .01 if lod else 0)
        quad(m, 'trim', [P(-.36, 0), P(-.24, 0), P(-.24, 1), P(-.36, 1)])
        x = s * hw
        m.box('carpaint2', (s * (hw + .05), 1.0, .8), (.16, .1, .09), .03, seg=2 if lod else 1); rod(m, 'trim', (s * (hw - .1), .93, .85), (s * (hw + .02), .98, .81), .03)
        if lod:
            sweep(m, 'chrome', [P(z0 + .5, .02, .01), P(z3 - .05, .02, .01)], rect(.012, .018))
            m.box('trim', (x, .55, 0), (.02, .04, wb - .9), .008, seg=1)
            with fine(m):
                for zz, y0 in ((.9, .3), (-.3, .3), (-.92, .66)): m.box('void', (x, (y0 + .9) / 2, zz), (.012, .9 - y0, .008), 0)
                for zz in (-.15, -.8): m.box('carpaint2', (x + s * .008, .83, zz), (.03, .03, .16), .01, seg=1)
        # swept headlamps follow the nose
        with at(m, s * .57, .62, F - .04, ry=s * 10):
            m.box('trim', (0, 0, 0), (.4, .13, .1), .02, seg=1)
            if lod: m.decal('headlamp', (0, 0, .051), .37, .11)
            else: m.box('lamp', (0, 0, .05), (.34, .09, .02), 0)
            m.box('amberlens', (s * .2, 0, -.01), (.05, .1, .08), 0)
        with at(m, s * .56, .74, B + .03, ry=-s * 12):
            m.box('taillens' if lod else 'tail', (0, 0, 0), (.42, .15, .08), .02, seg=1)
            m.box('lampoff', (-s * .1, -.02, -.04), (.14, .05, .01), 0)
    m.box('trim', (0, .61, F - .01), (.7, .11, .05), .01, seg=1); m.decal('cargrille', (0, .61, F + .016), .66, .1)
    m.box('trim', (0, .36, F - .02), (.9, .08, .08), .01, seg=1)
    m.decal('numberplate', (0, .46, F + .012), .44, .13); m.decal('numberplate', (0, .66, B - .006), .44, .13, '-z')
    for z, d in ((F - .1, 1), (B + .1, -1)):
        path = fillet([(-hw + .02, .42, z - d * .4), (-hw + .08, .42, z + d * .07), (hw - .08, .42, z + d * .07), (hw - .02, .42, z - d * .4)], .25, 3)
        sweep(m, 'trim', path, rect(.06, .035))
    m.marks = {'head': [0.52836, 0.52, 2.3], 'tail': [0.52503, 0.68, -2.3], 'roof': 1.44}
    for i, z in enumerate((wb / 2, -wb / 2)):
        for s in (1, -1):
            c = (s * .785, r, z)
            if lod: m.part(f'w{i}{"l" if s > 0 else "r"}', c); tyre(m, c, r, .22, s, 'alu', 6, 24); m.part('body')
            else: cheap_tyre(m, c, r, .22, s)
    return m


def minibus(name='van'):
    """A light van. Same measures and marks as van()."""
    m = Model(name); m.lod = .15
    L, W, H = 5.0, 2.0, 2.0; F, B, hw = L / 2, -L / 2, W / 2; wb, r = L * .62, .38
    keys = [(B, .96, .42, H - .1), (B + .08, 1, .38, H - .05), (1.2, 1, .38, H - .05), (1.35, 1, .38, H - .12), (1.95, 1, .38, 1.15), (F - .12, .97, .4, 1.05), (F, .9, .45, .95)]
    def half(wf, y0, y1):
        w = hw * wf; k = min(1, max(0, (y1 - 1.15) / .6)); sh = 1.1 if y1 > 1.25 else y1 - .1
        return [(0, y0), (w * .94, y0), (w, y0 + .08), (w, sh), (w * (1 - .06 * k), y1 - .1 * k - .05), (w * (1 - .08 * k) - .03, y1 - .02), (w * .84, y1), (0, y1 + .02)]
    zs = np.unique(np.concatenate([np.linspace(B, F, 12), [k[0] for k in keys]]))
    body = shell(m, 'carpaint2', [(z, *lerp_keys(keys, z)) for z in zs], half, 40)
    for z in (wb / 2, -wb / 2):
        m.cut(body, m.cyl('trim', (-W, r, z), (W, r, z), r * 1.13, n=18)); m.cyl('trim', (-hw + .3, r, z), (hw - .3, r, z), r * 1.1, n=12)
    sx = lambda y: hw * (1 - .06 * np.clip((y - 1.1) / .7, 0, 1))
    ws = lambda x, t, o=.03: (x * (.86 - .06 * t), 1.18 + t * .66 + o * .6, 1.93 - t * .56 + o)
    quad(m, 'trim', [ws(-1.02, -.03, .022), ws(1.02, -.03, .022), ws(1.02, 1.02, .022), ws(-1.02, 1.02, .022)])
    quad(m, 'carglass', [ws(-.97, .02), ws(.97, .02), ws(.97, .97), ws(-.97, .97)])
    for s in (1, -1):
        S = lambda z, y, o=.01: (s * (sx(y) + o), y, z)
        for pts in ([(.95, 1.22), (1.82, 1.22), (1.36, 1.75), (.95, 1.75)], [(-.2, 1.25), (.8, 1.25), (.8, 1.75), (-.2, 1.75)],
                    [(-1.3, 1.25), (-.32, 1.25), (-.32, 1.75), (-1.3, 1.75)], [(-2.25, 1.25), (-1.42, 1.25), (-1.42, 1.75), (-2.2, 1.75)]):
            cz, cy = np.mean(pts, 0); quad(m, 'trim', [S(cz + (z - cz) * 1.06, cy + (y - cy) * 1.1, .006) for z, y in pts]); quad(m, 'carglass', [S(z, y, .012) for z, y in pts])
        x = s * (hw + .005)
        m.box('trim', (x, .7, 0), (.02, .05, wb - 1.0), 0); m.box('trim', (x, 1.15, -1.2), (.02, .03, 1.8), 0)
        with fine(m):
            for zz in (.88, -.26): m.box('void', (x, .8, zz), (.01, .7, .01), 0)
            for zz in (1.05, .7): m.box('trim', (x + s * .01, 1.05, zz), (.03, .035, .15), 0)
        m.box('trim', (s * (hw + .09), 1.3, 1.75), (.08, .22, .1), .02, seg=1); rod(m, 'trim', (s * (hw - .05), 1.2, 1.8), (s * (hw + .07), 1.25, 1.76), .03)
        m.box('lamp', (s * .66, .85, F - .01), (.34, .14, .05), .015, seg=1); m.box('amberlens', (s * .87, .85, F - .05), (.08, .13, .08), 0)
        m.box('tail', (s * .86, 1.0, B - .005), (.12, .4, .04), .01, seg=1)
        for z in (wb / 2, -wb / 2): cheap_tyre(m, (s * (hw - .15), r, z), r, .25, s, 'steel')
    m.box('trim', (0, .82, F - .005), (.86, .2, .05), 0); m.decal('cargrille', (0, .82, F + .021), .82, .18)
    for z, d in ((F, 1), (B, -1)):
        m.box('trim', (0, .48, z - d * .02), (W, .2, .2), .04, seg=1); m.decal('numberplate', (0, .48, z + d * .082), .44, .14, '+z' if d > 0 else '-z')
    m.box('carglass', (0, 1.5, B - .004), (1.5, .5, .012), 0)
    m.marks = {'head': [W * .33, .85, L / 2], 'tail': [W * .42, 1.0, -L / 2], 'roof': H}
    return m
