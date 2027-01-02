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


