"""Vehicles, vessels and props modelled in Blender.
blender -b --factory-startup --python models.py -- [group ...]"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from bkit import Model, export, M

OUT = os.environ.get('SC_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/snow-crash/assets'))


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


def pizza_car():
    L, W = 4.7, 2.05
    keys = [(-2.35, .9, .3, .8), (-2.2, .98, .22, .92), (-1.4, 1.02, .18, .95), (-.3, .97, .17, .88), (1.0, 1.0, .17, .82), (1.9, .97, .18, .66), (2.35, .8, .22, .46)]
    cab = [(-1.9, .9, .8), (-.9, 1.2, .78), (-.2, 1.24, .78), (.3, 1.2, .8), (1.2, .78, .84)]
    def ex(m, L, W, top):
        for i in range(5): m.box('amber', (0, .27 + i * .035, L / 2 + .015), (1.1 - i * .08, .018, .03), 0)
        for s in (1, -1):
            m.box('amber', (s * (W / 2 + .005), .42, 0), (.02, .03, 1.5), 0)
            m.extrude('gloss', [(-.9, .45), (-.2, .5), (-.3, .75), (-.9, .78)], .06, (s * (W / 2 - .01), 0, 0))
            m.box('tail', (s * .45, .74, -L / 2 - .005), (.8, .05, .04), .01, seg=1)
            m.extrude('gloss', [(-2.3, .85), (-1.9, .9), (-2.0, 1.12), (-2.35, 1.12)], .04, (s * .6, 0, 0))
        m.box('gloss', (0, 1.13, -2.15), (1.9, .04, .38), .015, rot=(-6, 0, 0))
        m.box('lred', (0, 1.0, -1.55), (.5, .12, .05), .01, rot=(-60, 0, 0))
        m.box('gloss', (0, .2, 2.2), (1.9, .04, .4), .01)
    return car('pizza', L, W, keys, cab, 2.8, .36, .32, 'gloss', 'gloss', extra=ex, rim='dark')


def lightbar(m, L, W, top):
    m.box('trim', (0, 1.47, -.2), (1.2, .05, .3), .01); m.box('lred', (.32, 1.54, -.2), (.55, .1, .26), .03); m.box('lblue', (-.32, 1.54, -.2), (.55, .1, .26), .03)
    m.box('trim', (0, .5, L / 2 + .1), (1.0, .4, .06), .02)
    for s in (1, -1): m.box('white', (s * (W / 2 + .002), .6, .1), (.01, .45, 1.7), 0)


def taxisign(m, L, W, top):
    m.box('amber', (0, 1.53, -.2), (.6, .16, .25), .03, taper=(.8, .7))
    for s in (1, -1):
        for i in range(10): m.box('black', (s * (W / 2 + .003), .7 + (i % 2) * .06, -1 + i * .2), (.01, .06, .2), 0)


def olds():
    L, W = 5.4, 2.0
    keys = [(-2.7, .95, .35, .9), (-2.6, 1, .3, .95), (0, 1, .28, .95), (2.6, 1, .3, .93), (2.7, .96, .35, .88)]
    cab = [(-1.7, .93, .86), (-1.3, 1.42, .86), (.3, 1.42, .86), (.9, .93, .86)]
    def ex(m, L, W, top):
        m.box('chrome', (0, .42, L / 2), (W, .16, .16), .04); m.box('chrome', (0, .42, -L / 2), (W, .16, .16), .04)
        m.box('chrome', (0, .72, L / 2 + .02), (.9, .25, .04), .01)
        for s in (1, -1): m.box('chrome', (s * (W / 2 + .005), .7, 0), (.01, .03, 5), 0)
    return car('olds', L, W, keys, cab, 3.1, .36, .24, extra=ex, roof='leather')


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


def pickup(lod=1):
    L, W = 5.4, 2.0
    keys = [(-2.7, .97, .45, 1.15), (-2.6, 1, .42, 1.18), (1.2, 1, .42, 1.2), (2.6, .98, .45, 1.15), (2.7, .93, .5, 1.05)]
    cab = [(-.6, 1.15, .88), (-.5, 1.85, .88), (.6, 1.85, .88), (1.25, 1.17, .88)]
    def ex(m, L, W, top):
        m.box('trim', (0, 1.2, -1.65), (1.75, .03, 1.8), 0)
        m.box('chrome', (0, .55, L / 2), (W, .2, .15), .04); m.box('chrome', (0, .55, -L / 2), (W, .2, .15), .04)
    return car('pickup' if lod else 'pickup_lo', L, W, keys, cab, 3.4, .42, .3, extra=ex, lod=lod)


def truck(name='semi', box=True, L=14):
    """Tractor with a box trailer; origin at the middle."""
    m = Model(name); f = L / 2
    m.box('dark', (0, .8, 0), (1.0, .3, L - .6), .03)
    m.box('paint', (0, 2.1, f - 1.6), (2.5, 2.3, 2.4), .15, seg=3, taper=(.95, .9, -.1))
    m.box('paint', (0, 1.4, f - .5), (2.3, 1.2, 1.0), .15, seg=3)
    m.box('paint', (0, 3.5, f - 1.9), (2.3, .7, 1.7), .2, seg=3, taper=(.95, .6, -.3))
    m.box('glass', (0, 2.65, f - .47), (2.2, .8, .1), .03, rot=(-6, 0, 0))
    m.box('chrome', (0, 1.35, f + .01), (1.3, .8, .06), .03); m.box('chrome', (0, .65, f), (2.5, .35, .25), .05)
    for s in (1, -1):
        m.box('glass', (s * 1.24, 2.65, f - 1.1), (.05, .7, .9), .02)
        m.box('lamp', (s * .95, 1.1, f + .02), (.35, .2, .06), .02)
        m.cyl('chrome', (s * 1.2, 1.0, f - 2.9), (s * 1.2, 4.0, f - 2.9), .09, n=10)
        m.cyl('chrome', (s * 1.0, .8, f - 2.2), (s * 1.0, .8, f - 3.4), .32, n=14, bevel=.03)
        m.box('trim', (s * 1.45, 2.5, f - .7), (.08, .5, .2), .02)
        m.box('tail', (s * 1.0, 1.0, -f), (.3, .15, .06), .01)
        for i in range(5): m.box('amber', (s * 1.31, 1.35, -f + 1 + i * 2.2), (.03, .06, .12), 0)
    tl = L - 3.4; tc = -f + tl / 2
    if box:
        m.box('paint2', (0, 2.65, tc), (2.6, 2.7, tl), .04)
        for i in range(int(tl)): m.box('steel', (0, 2.65, -f + .5 + i), (2.63, 2.6, .05), 0)
        m.box('steel', (0, 1.3, tc), (2.64, .12, tl), .01); m.box('steel', (0, 4.0, tc), (2.64, .08, tl), .01)
        m.box('dark', (0, 2.65, -f - .01), (.04, 2.5, .04), 0)
    else: m.box('wood', (0, 1.25, tc), (2.6, .2, tl), .02)
    m.box('dark', (0, .7, -f + .2), (2.4, .15, .1), .01)
    for z in (f - 1.3, f - 4.2, -f + 1.5, -f + 2.8):
        for s in (1, -1): wheel(m, 'body', (s * 1.05, .52, z), .52, .4, 'steel', side=s, lod=0)
    m.marks = {'head': [.95, 1.1, f], 'tail': [1.0, 1.0, -f], 'roof': 4}
    return m


def bago():
    m = Model('bago'); L, W = 9, 2.5
    m.box('white', (0, 2.0, -.4), (W, 2.6, L - .8), .2, seg=3)
    m.box('white', (0, 2.9, L / 2 - .6), (W, .8, 1.2), .2, seg=3)
    m.box('paint', (0, 1.3, L / 2 - .7), (2.3, 1.5, 1.4), .15, seg=3, taper=(.95, .8, -.1))
    m.box('glass', (0, 1.95, L / 2 - .12), (2.0, .6, .3), .05, rot=(-25, 0, 0))
    m.box('paint', (0, 1.5, -.4), (W + .02, .25, L - 1.2), 0); m.box('paint2', (0, 1.8, -.4), (W + .02, .1, L - 1.2), 0)
    for s in (1, -1):
        for z in (-3, -1, 1.2): m.box('glass', (s * W / 2, 2.5, z), (.04, .7, 1.2), .03)
        m.box('lamp', (s * .8, 1.0, L / 2), (.35, .2, .05), .02); m.box('tail', (s * 1.0, 1.2, -L / 2), (.2, .4, .05), .02)
        for z in (L / 2 - 1.6, -2.3): wheel(m, 'body', (s * 1.05, .45, z), .45, .35, 'steel', side=s, lod=0)
    m.box('glass', (0, 2.4, -L / 2), (1.4, .6, .04), .03); m.box('grey', (0, 3.4, -1), (.9, .3, .9), .05)
    m.box('trim', (0, .6, L / 2), (2.3, .25, .2), .04)
    m.marks = {'head': [.8, 1.0, L / 2], 'tail': [1.0, 1.2, -L / 2], 'roof': 3.3}
    return m


def ngvan():
    m = Model('ngvan'); L, W = 8, 3.0
    m.extrude('steel', [(-4, .9), (3.6, .9), (4, 1.4), (4, 2.4), (3.3, 3.2), (-4, 3.2)], W, bevel=.08, seg=2)
    m.box('dark', (0, .8, 0), (2.2, .5, 7.4), .05)
    m.box('glass', (0, 2.8, 3.66), (2.4, .6, .1), .03, rot=(-41, 0, 0))
    for i in range(6): m.box('dark', (0, 1.0 + i * .25, 4.2), (3.0, .1, .12), .02)
    for s in (1, -1):
        m.box('dark', (s * 1.2, 1.6, 4.15), (.15, 1.6, .15), .02)
        m.cyl('red', (s * 1.3, 2.5, 1.8), (s * 1.3, 4.0, 1.8), .14, n=12); m.cyl('dark', (s * 1.3, 4.0, 1.8), (s * 1.3, 4.05, 1.8), .16, n=12)
        m.box('lamp', (s * 1.1, 2.1, 4.02), (.4, .2, .06), .02); m.box('tail', (s * 1.2, 1.5, -4.02), (.3, .3, .06), .02)
        m.box('red', (s * 1.51, 2.2, -.5), (.03, .3, 6.5), 0)
        for z in (-3, -1.5, 0, 1.5): m.box('dark', (s * 1.51, 1.9, z), (.04, 1.8, .06), 0)
        m.box('glass', (s * 1.51, 2.75, 2.8), (.04, .4, .8), .02)
    m.ball('dark', (0, 3.2, -1), (.8, .5, 1.2)); m.box('amber', (0, 3.3, 2.8), (1.6, .15, .3), .04)
    for i, z in enumerate((2.6, -1.2, -2.9)):
        for s in (1, -1): wheel(m, f'w{i}{"l" if s > 0 else "r"}', (s * 1.35, .75, z), .75, .6, 'dark', side=s)
    m.marks = {'head': [1.1, 2.1, 4.2], 'tail': [1.2, 1.5, -4], 'roof': 3.2}
    return m


# ---------------------------------------------------------------- bikes and boards
def bike(name='bike', style='sport'):
    m = Model(name, .6)
    if style == 'sport':
        m.hull('gloss', [(-1.05, .05, .85, .95), (-.7, .16, .7, .98), (-.3, .17, .45, .82), (.1, .24, .3, 1.0), (.45, .25, .3, 1.05), (.8, .16, .6, .98), (1.0, .05, .75, .85)], 16, 2.6)
        m.hull('glass', [(.4, .18, .98, 1.05), (.6, .17, .95, 1.22), (.85, .1, .9, 1.0)], 12, 2.2)
        m.hull('leather', [(-.65, .12, .85, .95), (-.35, .16, .78, .88), (-.05, .13, .8, .92)], 10)
        m.box('lamp', (0, .82, .98), (.16, .06, .08), .02); m.box('tail', (0, .9, -1.05), (.14, .04, .05), .01)
        for s in (1, -1):
            m.box('cyan', (s * .245, .65, .25), (.01, .025, .5), 0, rot=(-10, 0, 0))
            m.cyl('dark', (s * .12, .33, .75), (s * .12, 1.0, .45), .03, n=8); m.cyl('dark', (s * .1, 1.0, .45), (s * .35, .98, .38), .02, n=6)
            m.box('dark', (s * .13, .4, -.45), (.04, .08, .7), .01, rot=(-12, 0, 0))
        wheel(m, 'w0', (0, .33, .75), .33, .16, smart=True); wheel(m, 'w1', (0, .34, -.75), .34, .22, smart=True)
        m.marks = {'seat': [0, .88, -.35], 'head': [0, .82, 1.0], 'tail': [0, .9, -1.05]}
    elif style == 'meta':
        m.hull('gloss', [(-1.2, .08, .5, .8), (-.8, .2, .25, .95), (-.3, .2, .25, .75), (.2, .26, .22, .95), (.7, .24, .25, 1.0), (1.2, .1, .4, .7)], 16, 3)
        for s in (1, -1):
            m.tube('neon', [(s * .1, .7, -1.18), (s * .21, .7, -.8), (s * .215, .55, -.3), (s * .27, .65, .2), (s * .25, .7, .7), (s * .11, .58, 1.18)], .018, 6)
            m.cyl('dark', (s * .1, .95, .4), (s * .33, .95, .35), .02, n=6)
        m.box('lamp', (0, .6, 1.2), (.15, .08, .05), .01)
        for i, z in enumerate((.8, -.8)):
            m.part(f'w{i}', (0, .34, z)); m.lathe('rubber', [(.2, -.12), (.34, -.1), (.35, 0), (.34, .1), (.2, .12)], (0, .34, z), 'x', 28)
            for s in (-.125, .125): m.lathe('neon', [(.22, s), (.27, s), (.27, s * 1.02), (.22, s * 1.02)], (0, .34, z), 'x', 28)
            m.cyl('dark', (-.1, .34, z), (.1, .34, z), .22, n=16); m.part('body')
        m.marks = {'seat': [0, .78, -.3], 'head': [0, .6, 1.2], 'tail': [0, .7, -1.2]}
    else:  # Raven's chopper with sidecar
        m.hull('gloss', [(-.1, .1, .8, .95), (.15, .18, .78, 1.05), (.45, .14, .85, 1.05), (.55, .06, .9, 1.0)], 14, 2.4)
        m.hull('leather', [(-.6, .16, .72, .85), (-.35, .18, .7, .8), (-.05, .1, .75, .85)], 10)
        m.box('steel', (0, .55, .05), (.3, .4, .5), .05); 
        for z in (-.1, .2): m.cyl('chrome', (0, .6, z), (0, .85, z * 1.8), .1, n=10)
        m.tube('dark', [(0, .4, -.8), (0, .35, .3), (0, 1.0, .55), (0, .8, -.4), (0, .4, -.8)], .03)
        m.hull('gloss', [(-1.15, .1, .5, .6), (-.8, .14, .7, .78), (-.5, .12, .6, .7)], 10)
        for s in (1, -1):
            m.cyl('chrome', (s * .1, .35, 1.05), (s * .1, 1.1, .55), .03, n=8)
            m.tube('chrome', [(s * .1, 1.1, .55), (s * .3, 1.3, .5), (s * .4, 1.3, .3)], .018)
            m.tube('chrome', [(s * .18, .5, .2), (s * .22, .35, -.2), (s * .24, .45, -1.1)], .04)
        m.cyl('chrome', (0, 1.0, .62), (0, 1.0, .75), .1, n=14); m.cyl('lamp', (0, 1.0, .75), (0, 1.0, .76), .085, n=14)
        m.box('tail', (0, .62, -1.12), (.1, .06, .05), .01)
        # sidecar: a torpedo
        m.lathe('gloss', [(0, -1.5), (.15, -1.4), (.3, -1.0), (.36, -.3), (.36, .8), (.3, 1.3), (.15, 1.6), (0, 1.7)], (-1.0, .6, 0), 'z', 24, smooth=70)
        m.lathe('yellow', [(.362, .5), (.365, .5), (.365, .6), (.362, .6)], (-1.0, .6, 0), 'z', 24)
        m.box('gloss', (-1.0, .6, -1.3), (.03, .9, .3), .01)
        m.box('gloss', (-1.0, .6, -1.3), (.9, .03, .3), .01)
        for z in (-.4, .4): m.cyl('dark', (-.1, .45, z), (-.8, .5, z), .03, n=6)
        wheel(m, 'w0', (0, .35, 1.05), .35, .14); wheel(m, 'w1', (0, .36, -.8), .36, .24); wheel(m, 'w2', (-1.4, .3, -.3), .3, .14, side=-1)
        m.marks = {'seat': [0, .82, -.35], 'head': [0, 1.0, .76], 'tail': [0, .62, -1.12]}
    return m


def plank():
    m = Model('plank', .5); rings = []
    for z in np.linspace(-.5, .5, 17):
        t = abs(z) / .5; w = .14 * (1 - max(0, t - .6) ** 2 * 4.5); y = .16 + max(0, t - .65) ** 2 * .5
        rings.append([(-w, y, z), (w, y, z), (w, y + .025, z), (w * .9, y + .03, z), (-w * .9, y + .03, z), (-w, y + .025, z)])
    m.loft('orange', rings, smooth=50)
    m.loft('rubber', [[(x * .85, y + .006 if i > 1 else y + .02, z) for i, (x, y, z) in enumerate(r)] for r in rings[2:-2]], smooth=50)
    for s in (1, -1): m.box('cyan', (s * .141, .172, 0), (.006, .01, .55), 0)
    for i, z in enumerate((.3, -.3)):
        m.box('steel', (0, .13, z), (.08, .06, .08), .01); m.cyl('steel', (-.13, .075, z), (.13, .075, z), .015, n=6)
        for s in (1, -1):
            c = (s * .13, .075, z)
            m.cyl('blue', (c[0] - .03, .075, z), (c[0] + .03, .075, z), .04, n=10)
            for k in range(10):
                a = k / 10 * math.tau
                m.box('rubber', (c[0], .075 + math.cos(a) * .062, z + math.sin(a) * .062), (.06, .025, .03), 0, rot=(math.degrees(a), 0, 0))
    return m


# ---------------------------------------------------------------- hand props: grip at origin, business end along +y, edge toward +z
def katana(name='katana', L=.72):
    m = Model(name, 0); rings = []
    for i in range(13):
        t = i / 12; y = .14 + t * L; c = -t * t * .05 * L / .72; w = .032 * (1 - t * .25) * (1 if t < 1 else .05); th = .005
        rings.append([(0, y, c + w * .6), (th, y, c - w * .1), (0, y, c - w * .4), (-th, y, c - w * .1)])
    m.loft('blade', rings, smooth=30)
    m.cyl('gold', (0, .13, 0), (0, .14, 0), .042, n=16); m.box('gold', (0, .155, 0), (.012, .03, .036), .002)
    m.cyl('black', (0, -.14, 0), (0, .13, 0), .017, .016, n=10)
    for i in range(8): m.cyl('white' if name == 'katana' else 'red', (0, -.12 + i * .03, 0), (0, -.11 + i * .03, 0), .0175, n=8)
    m.cyl('gold', (0, -.15, 0), (0, -.135, 0), .018, n=10)
    return m


def props():
    P = [katana(), katana('waki', .5)]
    m = Model('sheath', 0); m.tube('gloss', [(0, .14 + t * .75, -t * t * .05) for t in np.linspace(0, 1, 8)], .022, 8); m.cyl('black', (0, -.14, 0), (0, .13, 0), .017, n=8); m.cyl('gold', (0, .13, 0), (0, .14, 0), .042, n=12); P.append(m)
    m = Model('rebar', 0); m.cyl('rust', (0, -.15, 0), (0, .9, 0), .016, n=8); m.cyl('white', (0, -.15, 0), (0, .15, 0), .02, n=8); P.append(m)
    m = Model('knife', 0); m.extrude('crystal', [(-.03, .08), (.035, .08), (.04, .2), (0, .36), (-.035, .2)], .012, bevel=.005); m.cyl('leather', (0, -.08, 0), (0, .08, 0), .018, n=8); P.append(m)
    m = Model('razor', 0); m.extrude('blade', [(-.01, .05), (.025, .05), (.03, .16), (-.005, .17)], .004, bevel=.001); m.box('black', (0, -.02, 0), (.014, .14, .025), .004); P.append(m)
    m = Model('spear', 0); m.cyl('bamboo', (0, -1.0, 0), (0, 1.0, 0), .018, n=8); m.cyl('bamboo', (0, 1.0, 0), (0, 1.25, 0), .018, .001, n=8)
    for y in (-.6, -.1, .4, .8): m.cyl('wood', (0, y, 0), (0, y + .015, 0), .021, n=8)
    P.append(m)
    m = Model('harpoon', 0); m.cyl('wood', (0, -1.2, 0), (0, 1.1, 0), .022, n=8); m.extrude('crystal', [(0, 1.05), (.07, 1.2), (0, 1.5), (-.07, 1.2)], .02, bevel=.008); P.append(m)
    m = Model('machete', 0); m.extrude('steel', [(-.02, .08), (.025, .08), (.05, .5), (.02, .62), (-.02, .58)], .006, bevel=.002); m.cyl('wood', (0, -.08, 0), (0, .08, 0), .017, n=8); P.append(m)
    m = Model('bat', 0); m.lathe('wood2', [(0, -.1), (.025, -.1), (.016, -.05), (.018, .2), (.035, .6), (.033, .75), (0, .76)], n=12); P.append(m)
    m = Model('pistol', 0); m.box('gun', (0, .02, .0), (.03, .12, .045), .008, rot=(-10, 0, 0)); m.box('gun', (0, .09, .06), (.032, .04, .2), .008); P.append(m)
    m = Model('rifle', 0); m.box('gun', (0, .0, 0), (.035, .12, .05), .01, rot=(-15, 0, 0)); m.box('gun', (0, .08, .15), (.05, .09, .6), .01); m.cyl('gun', (0, .09, .4), (0, .09, .75), .014, n=8)
    m.box('gun', (0, -.03, .2), (.03, .18, .07), .005, rot=(10, 0, 0)); m.box('trim', (0, .06, -.28), (.04, .12, .28), .01); P.append(m)
    m = Model('loogie', 0); m.box('grey', (0, .08, .15), (.08, .12, .5), .02); m.cyl('yellow', (0, .2, 0), (0, .2, .3), .06, n=12, bevel=.01); m.cyl('dark', (0, .08, .4), (0, .08, .55), .04, .06, n=12); m.box('trim', (0, 0, 0), (.035, .12, .05), .01); P.append(m)
    m = Model('reason', .5)  # carried, pointing +z
    m.box('gun', (0, 0, 0), (.22, .26, .7), .03); m.box('dark', (0, -.02, -.5), (.16, .2, .4), .03)
    for i in range(6): m.box('steel', (0, .16, -.25 + i * .1), (.3, .08, .02), 0)
    m.cyl('dark', (0, 0, .35), (0, 0, .5), .12, n=16); m.box('screen', (.115, .05, 0), (.01, .08, .15), 0)
    m.box('olive', (0, -.25, -.1), (.25, .25, .35), .03); m.tube('brass', [(0, -.15, .05), (.12, -.1, .1), (.1, 0, .1)], .04)
    m.part('spin', (0, 0, .5))
    for i in range(6):
        a = i / 6 * math.tau; m.cyl('steel', (math.cos(a) * .07, math.sin(a) * .07, .5), (math.cos(a) * .07, math.sin(a) * .07, 1.3), .022, n=8)
    for z in (.8, 1.2): m.cyl('gun', (0, 0, z), (0, 0, z + .04), .11, n=16)
    m.marks = {'muzzle': [0, 0, 1.35]}; P.append(m)
    m = Model('pizzabox', 0); m.box('white', (0, 0, 0), (.42, .05, .42), .005, seg=1); m.box('red', (0, .026, 0), (.3, .004, .12), 0); m.box('green', (0, .026, .1), (.3, .004, .04), 0); m.box('lred', (0, 0, .212), (.1, .025, .005), 0); P.append(m)
    m = Model('case', 0); m.box('steel', (0, -.22, 0), (.1, .34, .46), .015); m.tube('trim', [(0, -.05, -.07), (0, 0, -.06), (0, 0, .06), (0, -.05, .07)], .012); P.append(m)
    m = Model('card', 0); m.box('cyan', (0, .1, 0), (.005, .09, .14), .002); P.append(m)
    m = Model('scroll', 0); m.cyl('canvas', (-.15, .1, 0), (.15, .1, 0), .03, n=10); m.box('lamp', (0, -.05, .03), (.26, .3, .005), 0); P.append(m)
    m = Model('tablet', .3); m.box('clay', (0, 0, 0), (.3, .4, .08), .03, seg=3)
    for i in range(9):
        for j in range(5): m.box('wood', (-.1 + j * .05, .15 - i * .037, .041), (.03, .012, .004), 0, rot=(0, 0, (i * 7 + j * 13) % 60 - 30))
    P.append(m)
    m = Model('vial', 0); m.cyl('crystal', (0, 0, 0), (0, .1, 0), .015, n=8); m.cyl('lred', (0, .1, 0), (0, .13, 0), .017, n=8); P.append(m)
    m = Model('poon', 0); m.cyl('trim', (0, -.08, 0), (0, .08, 0), .02, n=8); m.cyl('orange', (0, .08, 0), (0, .16, 0), .04, .05, n=12); m.cyl('steel', (0, .16, 0), (0, .18, 0), .05, n=12); P.append(m)
    m = Model('guitar', 0); m.ball('red', (0, -.1, 0), (.17, .2, .03)); m.ball('red', (0, .08, 0), (.13, .12, .03)); m.box('wood', (0, .4, 0), (.05, .55, .025), .005); m.box('black', (0, .72, 0), (.07, .15, .02), .005); P.append(m)
    m = Model('computer', 0); m.extrude('gloss', [(-.2, 0), (.2, 0), (.2, .03), (-.2, .1)], .45, bevel=.01); m.box('lgreen', (.15, .06, .05), (.02, .01, .02), 0); P.append(m)
    return P


# ---------------------------------------------------------------- the Rat Thing
def rathing():
    m = Model('rathing', .5)
    m.part('torso', (0, .75, 0))
    m.hull('gun', [(-.6, .1, .68, .85), (-.4, .17, .6, .92), (-.1, .14, .64, .9), (.25, .2, .52, .98), (.5, .17, .58, .98), (.65, .1, .72, .95)], 16, 2.6)
    for i in range(9):  # overlapping plates
        z = -.5 + i * .12; k = 1 + .25 * math.exp(-((z - .3) / .25) ** 2)
        m.hull('dark' if i % 2 else 'steel', [(z - .07, .19 * k, .66, .97 * (1 + (k - 1) * .2)), (z + .06, .17 * k, .68, .94 * (1 + (k - 1) * .2))], 12, 2.4)
        m.extrude('hot', [(z - .05, .93), (z + .05, .93), (z - .06, 1.08 + .05 * math.sin(i))], .015, bevel=0)
    m.part('head', (0, .88, .6))
    m.hull('gun', [(.55, .1, .78, .98), (.75, .13, .82, 1.08), (.95, .08, .84, 1.0), (1.12, .05, .85, .93)], 12, 3)
    m.hull('steel', [(.7, .135, .98, 1.1), (.95, .09, .95, 1.03), (1.1, .05, .9, .95)], 10, 3)
    m.box('dark', (0, .82, .95), (.09, .04, .3), .01)
    for s in (1, -1):
        m.box('hot', (s * .1, .98, .9), (.04, .025, .08), .005, rot=(0, -s * 15, 0))
        m.extrude('dark', [(.68, 1.05), (.78, 1.06), (.66, 1.2)], .02, (s * .08, 0, 0), bevel=.005)
    for i, (x, z) in enumerate(((.17, .42), (-.17, .42), (.16, -.42), (-.16, -.42))):
        front = z > 0; s = 1 if x > 0 else -1
        m.part(f'l{i}', (x, .75, z))
        k = (x, .42, z + (-.08 if front else .12))
        m.ball('steel', (x, .75, z), .1, 12); m.cyl('gun', (x, .75, z), k, .085, .05, 10)
        m.part(f'k{i}', k)
        f = (x, .06, z + (.0 if front else -.08))
        m.ball('dark', k, .055, 10); m.cyl('steel', k, f, .045, .03, 8); m.cyl('chrome', (x + s * .04, k[1], k[2]), (x + s * .04, .2, f[2]), .012, n=6)
        m.box('gun', (x, .04, f[2] + .05), (.1, .07, .18), .02)
    prev = (0, .8, -.58)
    for i in range(6):
        m.part(f't{i}', prev); nxt = (0, .8 - .03 * i - .02, prev[2] - .2)
        m.cyl('gun' if i % 2 else 'steel', prev, nxt, .045 - i * .006, .04 - i * .006, 8); prev = nxt
    del m.parts['body']
    return m


# ---------------------------------------------------------------- aircraft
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


def jet(name='jet', big=False):
    m = Model(name, .5); k = 2.6 if big else 1; S = lambda *a: tuple(v * k for v in a)
    m.lathe('white', [(0, -8 * k), (.3 * k, -7.5 * k), (.9 * k, -4 * k), (1.1 * k, -2 * k), (1.1 * k, 4.5 * k), (.95 * k, 6 * k), (.6 * k, 7.2 * k), (.2 * k, 7.9 * k), (0, 8 * k)], S(0, 2.2, 0), 'z', 24, smooth=70)
    m.hull('glass', [S(5.6, .9, 2.5, 3.05), S(6.4, .75, 2.45, 2.95), S(7.0, .5, 2.4, 2.7)], 12, 2.5)
    for s in (1, -1):
        m.box('glass', S(s * 1.07, 2.5, 1.2), S(.06, .22, 5.5 if big else 4), .02)
        m.box('paint', S(s * 1.09, 2.1, .5), S(.04, .15, 9), 0)
        m.extrude('white', [(s * .8 * k, 1.2 * k), (s * 7.5 * k, -2.2 * k), (s * 7.5 * k, -3.0 * k), (s * .8 * k, -1.6 * k)], .22 * k, S(0, 1.6, 0), 'xz', bevel=.08 * k)
        m.extrude('white', [(0, -5.8 * k), (s * 3 * k, -7.4 * k), (s * 3 * k, -8 * k), (0, -7.6 * k)], .12 * k, S(0, 5.0 if not big else 2.6, 0), 'xz', bevel=.04 * k)
        e = S(s * 3, 1.0, .6) if big else S(s * 1.7, 2.7, -4.5)
        m.lathe('paint' if big else 'white', [(.3 * k, -1.3 * k), (.5 * k, -.5 * k), (.55 * k, 1.1 * k), (.48 * k, 1.2 * k), (.42 * k, 1.0 * k), (0, .9 * k)], e, 'z', 18, smooth=60)
        m.cyl('dark', (e[0], e[1], e[2] + .95 * k), (e[0], e[1], e[2] + 1.0 * k), .43 * k, n=16)
        if not big: m.box('white', S(s * 1.2, 2.7, -4.5), S(.8, .15, 1), .03)
        m.cyl('steel', S(s * 1.5, .35, -1), S(s * 1.5, 1.6, -1), .07 * k, n=6); m.cyl('rubber', S(s * 1.35, .35, -1), S(s * 1.65, .35, -1), .35 * k, n=14)
        m.box('lred' if s > 0 else 'lgreen', S(s * 7.5, 1.6, -2.6), S(.1, .1, .2), 0)
    m.extrude('paint', [(-5 * k, 3 * k), (-7.8 * k, 3 * k), (-8.2 * k, 5.3 * k), (-7 * k, 5.3 * k)], .2 * k, bevel=.06 * k)
    m.cyl('steel', S(0, .3, 5.5), S(0, 1.3, 5.5), .06 * k, n=6); m.cyl('rubber', S(-.12, .28, 5.5), S(.12, .28, 5.5), .28 * k, n=12)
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


def vessels():
    V = []
    m = Model('yacht', .6); top = boat_hull(m, 'white', 16, 4.6, 1.0, 1.6, .4)
    m.hull('white', [(-5, 1.8, 1.5, 3.6), (1, 1.9, 1.5, 3.7), (3.5, 1.5, 1.6, 2.6), (4.5, 1, 1.7, 2.0)], 16, 5)
    m.hull('glass', [(-4.5, 1.84, 2.6, 3.3), (1.05, 1.94, 2.6, 3.4), (2.9, 1.62, 2.4, 2.95)], 16, 5)
    m.hull('white', [(-3.5, 1.4, 3.6, 4.6), (.5, 1.4, 3.6, 4.6), (1.5, 1.1, 3.6, 3.8)], 12, 5)
    m.box('white', (0, 5.6, -1.5), (2.8, .12, 4), .05); 
    for s in (1, -1): m.cyl('steel', (s * 1.2, 4.5, -3), (s * 1.2, 5.6, -2.5), .06, n=6); m.box('blue', (s * 2.27, 1.1, -2.5), (.06, .2, 6), 0)
    m.cyl('white', (0, 5.6, -1.5), (0, 7, -1.8), .08, n=6); m.ball('white', (0, 6, -1), .35); rail(m, top[8:], .8)
    m.box('amber', (0, 7, -1.8), (.15, .15, .15), 0); V.append(m)

    m = Model('kowloon', .6); top = boat_hull(m, 'white', 30, 7, 1.5, 2.6, .3, transom=.9)
    m.box('white', (0, 3.9, -2), (6, 2.6, 20), .3, seg=3); m.box('glass', (0, 4.2, -2), (6.06, 1.1, 18), .1); m.box('glass', (0, 4.2, 8), (5, 1.1, .1), .05)
    m.box('white', (0, 6.3, -1), (5, 2.3, 12), .3, seg=3); m.box('glass', (0, 6.6, -1), (5.06, 1, 10.5), .1); m.box('glass', (0, 6.6, 5), (4.4, 1, .1), .05)
    m.box('green', (0, 5.25, -2), (6.4, .2, 21), .05); m.box('green', (0, 8.3, -4), (1.6, 2, 2.5), .3, taper=(.8, .8, -.3))
    for s in (1, -1): m.box('green', (s * 3.47, 1.8, -5), (.08, .4, 14), 0)
    m.cyl('white', (0, 7.4, 2), (0, 11, 2), .12, n=8); m.box('white', (0, 10, 2), (2.5, .15, .3), .03); rail(m, top, 1.0); V.append(m)

    m = Model('zodiac', .5)
    for s in (1, -1): m.tube('paint', [(s * .85, .25, -2.2), (s * .9, .25, 0), (s * .85, .28, 1.2), (s * .5, .38, 2.0), (0, .45, 2.4)], [.28, .3, .3, .28, .25], 12)
    m.hull('dark', [(-2, .7, -.1, .2), (1.2, .7, -.1, .2), (2.2, .1, .2, .35)], 10, 3)
    m.box('dark', (0, .4, -2), (1.5, .6, .08), .02); m.box('black', (0, .85, -2.3), (.45, .5, .6), .1); m.box('dark', (0, .3, -2.35), (.15, .9, .2), .03)
    m.box('grey', (0, .65, .3), (.6, .9, .6), .08); m.box('glass', (0, 1.2, .55), (.6, .3, .04), .01, rot=(-20, 0, 0)); V.append(m)

    m = Model('liferaft', .5)
    m.lathe('orange', [(.0, -.1), (2.2, -.1), (2.5, .1), (2.5, .5), (2.3, .7), (2.0, .6), (1.95, .15), (0, .15)], n=8, smooth=50)
    m.lathe('black', [(2.52, .25), (2.53, .25), (2.53, .35), (2.52, .35)], n=8)
    for a in (0, 90):
        m.tube('orange', [(2.2 * math.cos(t) * math.cos(math.radians(a + 45)), .6 + 1.9 * math.sin(t), 2.2 * math.cos(t) * math.sin(math.radians(a + 45))) for t in np.linspace(0, math.pi, 11)], .12)
    m.box('lamp', (0, 2.6, 0), (.15, .15, .15), .02); V.append(m)

    m = Model('speedboat', .5); boat_hull(m, 'paint', 8, 2.6, .5, .9, .3, deck='white', vee=.8)
    m.hull('glass', [(0, 1.0, .9, 1.5), (.8, .95, .9, 1.45), (1.6, .7, .95, 1.0)], 12, 4); m.box('leather', (0, 1.1, -1.2), (1.6, .4, .6), .08)
    m.box('black', (0, .9, -4.2), (.5, .7, .6), .1); m.cyl('gun', (0, 1, 2.2), (0, 1.6, 2.2), .05, n=6); m.cyl('gun', (0, 1.6, 1.9), (0, 1.6, 3.2), .05, n=6); V.append(m)

    m = Model('kayak', .3); m.hull('leather', [(-2.6, .01, .1, .15), (-1.5, .22, -.1, .2), (0, .32, -.15, .25), (1.5, .22, -.1, .22), (2.6, .01, .15, .2)], 10, 2.2)
    m.cyl('dark', (0, .2, 0), (0, .3, 0), .25, n=12); V.append(m)

    m = Model('trawler', .6); top = boat_hull(m, 'paint', 28, 8, 2, 3, .5, deck='rust', transom=.85)
    m.box('white', (0, 5, 4), (5.5, 3.5, 6), .15); m.box('white', (0, 8, 5), (4.5, 2.6, 4), .15); m.box('glass', (0, 8.4, 5), (4.56, 1, 4.06), .05)
    m.cyl('rust', (0, 3, -1), (0, 16, -1), .25, .15, 8); m.cyl('rust', (0, 6, -1), (0, 11, -10), .15, n=6); m.cyl('dark', (0, 11, -10), (0, 4, -10), .03, n=4)
    for s in (1, -1): m.cyl('rust', (s * 3.5, 3, -11), (s * 2.5, 9, -12), .2, n=6)
    m.cyl('rust', (-2.6, 9, -12), (2.6, 9, -12), .2, n=6); m.cyl('dark', (-1.5, 4, -6), (1.5, 4, -6), .9, n=12); m.cyl('black', (0, 6.5, 1.8), (0, 10, 1.8), .6, n=10)
    m.box('amber', (0, 16, -1), (.3, .3, .3), 0); rail(m, top, 1, 3); V.append(m)

    m = Model('sampan', .5); top = boat_hull(m, 'wood', 9, 2.8, .4, .7, .8, n=12, transom=.6, vee=.2)
    m.loft('canvas', [[(1.25 * math.cos(a), .7 + 1.5 * math.sin(a), z) for a in np.linspace(0, math.pi, 9)] for z in (-2.5, 1.0)], smooth=70)
    m.cyl('wood', (0, .7, 2), (0, 6, 2), .07, n=6); m.box('amber', (0, 2.4, 1.1), (.2, .25, .2), .03); m.box('tarp', (.3, 1.0, -3.3), (1.2, .5, 1), .1); V.append(m)

    m = Model('junk', .5); top = boat_hull(m, 'wood', 18, 5.5, 1, 1.8, .6, n=14, transom=.9, bow=.6, vee=.2)
    m.box('wood2', (0, 2.8, -6), (4.6, 2, 5), .1); m.box('red', (0, 3.9, -6), (5, .25, 5.4), .05); m.box('amber', (0, 2.9, -3.48), (2.5, .6, .05), 0)
    for z, h in ((3, 13), (-2, 10)):
        m.cyl('wood', (0, 1.8, z), (0, h + 2, z), .18, .1, 8)
        pts = [(z + 1.5, 4), (z + 1.2, h), (z - 1, h + 1.5), (z - 4.5, h - 2), (z - 5, 7), (z - 4, 4)]
        m.extrude('red' if z > 0 else 'canvas', pts, .06, bevel=0)
        for i in range(5): y = 5 + i * (h - 6) / 5; m.cyl('wood', (.06, y, z + 1.4), (.06, y + .8, z - 4.4), .05, n=4)
    V.append(m)

    m = Model('houseboat', .5); m.box('rust', (0, .3, 0), (6, 1.2, 12), .1); m.box('paint', (0, 2.2, -.5), (4.6, 2.6, 7), .05)
    m.extrude('steel', [(-2.8, 3.5), (2.8, 3.5), (0, 4.6)], 8, (0, 0, -.5), 'xy', bevel=.02)
    for s in (1, -1):
        for z in (-2.5, 0, 2): m.box('amber' if z else 'glass', (s * 2.31, 2.4, z), (.04, .8, 1), 0)
    m.box('wood', (0, 1.9, 3.01), (1, 2, .05), 0); m.cyl('blue', (2, .9, 4.8), (2, 1.9, 4.8), .4, n=10); m.cyl('dark', (-1, 4, -2), (-1, 5.3, -2), .12, n=8)
    m.box('tarp', (0, 3.2, 4.3), (4, .05, 2.6), 0, rot=(10, 0, 0))
    for s in (1, -1): m.cyl('wood', (s * 1.9, .9, 5.5), (s * 1.9, 3, 5.5), .05, n=5)
    V.append(m)

    m = Model('shanty', .5); m.box('wood', (0, .2, 0), (8, .5, 8), .05)
    for x in (-3.5, 3.5):
        for z in (-3, 0, 3): m.cyl('blue', (x - .5, 0, z), (x + .5, 0, z), .45, n=10)
    m.box('paint', (-1.5, 1.7, -1), (4, 2.5, 4.5), .03); m.box('rust', (-1.5, 3.1, -1), (4.8, .08, 5.3), 0, rot=(6, 0, 4))
    m.box('wood2', (2.2, 1.4, 1.5), (2.6, 2, 3), .03); m.box('tarp', (2.2, 2.5, 1.5), (3.2, .06, 3.6), 0, rot=(-8, 0, 0))
    m.box('amber', (-1.5, 1.9, 1.26), (1, .7, .04), 0); m.cyl('wood', (3.5, .4, -3.5), (3.5, 5, -3.5), .07, n=5); m.box('amber', (3.5, 5, -3.5), (.2, .3, .2), 0)
    V.append(m)

    m = Model('sub', .4); m.lathe('black', [(0, -60), (2, -52), (5.5, -35), (6.5, -20), (6.5, 40), (5.5, 50), (3, 57), (0, 60)], (0, -1, 0), 'z', 28, smooth=70)
    m.hull('black', [(14, .3, 4, 12), (16, 1.5, 4, 13), (24, 1.5, 4, 13), (27, .4, 4, 12)], 12, 4); m.box('black', (0, 10.5, 21), (10, .4, 3), .1)
    m.box('black', (0, 5, -15), (7, 1.6, 50), .5); m.extrude('black', [(-56, 0), (-48, 2), (-50, 10), (-55, 10)], .6, bevel=.1); m.cyl('dark', (0, 13, 20), (0, 17, 20), .2, n=6); V.append(m)
    return V


def ships():
    V = []
    m = Model('carrier', .5)  # 330 m
    secs = [(-160, 14, -8, 18), (-140, 18, -11, 18), (-60, 20, -11, 18), (80, 19, -11, 18), (140, 9, -10, 18), (165, 1, -2, 19)]
    m.loft('navy', [[(-w * .8, y0, z), (w * .8, y0, z), (w, 4, z), (w * 1.15, y1, z), (-w * 1.15, y1, z), (-w, 4, z)] for z, w, y0, y1 in secs], smooth=40)
    m.loft('red', [[(-w * .81, y0, z), (w * .81, y0, z), (w * 1.005, 1.5, z), (-w * 1.005, 1.5, z)] for z, w, y0, y1 in secs[1:5]], smooth=40)
    deck = [(-30, -165), (28, -165), (32, -60), (34, 40), (16, 110), (12, 170), (-12, 170), (-16, 110), (-44, 50), (-40, -60)]
    m.extrude('dark', deck, 2.5, (0, 19, 0), 'xz', bevel=.3)
    for z in (-100, -40, 20, 80): m.box('navy', (0, 15, z), (56 if z < 60 else 40, 6, 30), .5, taper=(1.1, 1.1))
    for i in range(14): m.box('white', (-8 - i * 1.6, 20.3, -150 + i * 14), (.8, .05, 8), 0, rot=(0, -7, 0))
    for x in (-5, 5): m.box('grey', (x, 20.3, 110), (.6, .06, 90), 0)
    for s in (-1, 1): m.box('yellow', (s * 11, 20.3, 135), (.5, .05, 60), 0)
    # island
    m.box('navy', (-30, 30, -30), (9, 20, 40), .5); m.box('navy', (-30, 44, -26), (11, 8, 26), .5); m.box('glass', (-30, 45, -26), (11.2, 2, 26.2), .2)
    m.box('navy', (-30, 51, -28), (8, 6, 14), .4); m.box('amber', (-30, 41.5, -26), (11.3, .8, 20), 0)
    m.cyl('navy', (-30, 54, -30), (-30, 75, -30), 1.2, .5, 8); m.box('navy', (-30, 66, -30), (14, .8, 1), .1); m.box('dark', (-30, 70, -30), (8, 4, .6), .1, rot=(0, 30, 0))
    for z in (-42, -16): m.ball('white', (-30, 57 if z < -30 else 51, z), 3)
    m.box('lred', (-30, 76, -30), (1, 1, 1), 0)
    for i in range(12): m.box('lamp', (33 if i < 6 else -40, 20.5, -100 + (i % 6) * 28), (.6, .6, .6), 0)
    V.append(m)

    m = Model('freighter', .5); top = boat_hull(m, 'paint', 160, 26, 8, 10, .2, deck='rust', transom=.8, vee=.1, bow=.8)
    m.box('white', (0, 20, -58), (22, 20, 12), .4); m.box('white', (0, 31, -56), (28, 4, 8), .3); m.box('glass', (0, 31.5, -52), (26, 1.5, .3), 0)
    m.box('dark', (0, 34, -66), (7, 12, 8), .5, taper=(.8, .8)); m.box('amber', (0, 24, -51.9), (16, 1.2, .3), 0)
    rng = np.random.default_rng(3); cols = ['red', 'blue', 'green', 'orange', 'rust', 'white', 'grey']
    for i in range(8):
        for j in range(8):
            hgt = rng.integers(1, 5) if i < 7 else 1
            for k in range(hgt): m.box(cols[rng.integers(7)], (-9.8 + j * 2.8, 11.4 + k * 2.7, -42 + i * 13), (2.6, 2.6, 12), 0)
    m.cyl('white', (0, 10, 68), (0, 26, 68), .6, .3, 6); V.append(m)

    m = Model('tanker', .5); boat_hull(m, 'black', 250, 40, 10, 12, .15, deck='rust', transom=.8, vee=.1, bow=.7)
    m.box('white', (0, 24, -100), (30, 24, 16), .5); m.box('white', (0, 38, -97), (40, 5, 10), .4); m.box('glass', (0, 38.5, -92), (38, 2, .3), 0)
    m.box('red', (0, 42, -110), (10, 14, 10), .6)
    for x in (-4, -1.5, 1.5, 4): m.cyl('steel', (x, 14, -90), (x, 14, 100), .7, n=8)
    for z in range(-80, 100, 30): m.box('grey', (0, 14, z), (30, 3, 2), .2)
    m.box('grey', (0, 20, 10), (3, 14, 3), .2); m.box('grey', (8, 26, 10), (20, 1.5, 1.5), .2); V.append(m)

    m = Model('turret', .5); m.cyl('navy', (0, 0, 0), (0, 1.5, 0), 1.4, 1.1, 16); m.part('head', (0, 1.5, 0))
    m.box('white', (0, 2.3, 0), (1.8, 1.6, 2), .2); m.lathe('white', [(0, 3), (.8, 3), (.8, 4.4), (.6, 5), (0, 5.3)], n=16, smooth=60)
    for i in range(6): a = i / 6 * math.tau; m.cyl('gun', (math.cos(a) * .15, 2.2 + math.sin(a) * .15, 1), (math.cos(a) * .15, 2.2 + math.sin(a) * .15, 3.2), .06, n=6)
    V.append(m)
    return V


# ---------------------------------------------------------------- street furniture
def street():
    V = []
    m = Model('barrier', .5); m.extrude('concrete', [(-.3, 0), (.3, 0), (.25, .1), (.1, .35), (.08, .85), (-.08, .85), (-.1, .35), (-.25, .1)], 3.9, plane='xy', bevel=.02); V.append(m)
    m = Model('cone', .5); m.box('orange', (0, .02, 0), (.4, .04, .4), .01, seg=1); m.lathe('orange', [(.15, .04), (.03, .7), (0, .7)], n=12); m.lathe('white', [(.105, .3), (.08, .45)], n=12); V.append(m)
    m = Model('barrel', .5); m.lathe('paint', [(0, 0), (.28, 0), (.3, .02), (.3, .3), (.31, .31), (.3, .32), (.3, .6), (.31, .61), (.3, .62), (.3, .9), (.27, .9), (.27, .88), (0, .88)], n=16); V.append(m)
    m = Model('crate', .5); m.box('wood2', (0, .5, 0), (.96, .96, .96), .01, seg=1)
    for a in (-.46, .46):
        for b in (-.46, .46): m.box('wood', (a, .5, b), (.1, 1, .1), 0); m.box('wood', (0, .5 + a, b), (1, .1, .1), 0); m.box('wood', (a, .5 + b, 0), (.1, .1, 1), 0)
    V.append(m)
    m = Model('dumpster', .5); m.box('paint', (0, .75, 0), (2, 1.2, 1.3), .03, taper=(1, 1.1)); m.box('black', (0, 1.4, 0), (2.05, .08, 1.5), .02, rot=(5, 0, 0))
    for x in (-.8, .8):
        for z in (-.5, .5): m.cyl('rubber', (x - .04, .08, z), (x + .04, .08, z), .08, n=8)
    V.append(m)
    m = Model('hydrant', .5); m.lathe('brass', [(0, 0), (.16, 0), (.16, .05), (.12, .08), (.11, .6), (.14, .62), (.14, .66), (.1, .75), (0, .8)], n=12); m.cyl('brass', (-.2, .45, 0), (.2, .45, 0), .05, n=8); m.cyl('brass', (0, .42, 0), (0, .42, .2), .07, n=8); V.append(m)
    m = Model('lamp', 0); m.cyl('steel', (0, 0, 0), (0, 9, 0), .14, .08, 8); m.tube('steel', [(0, 8.8, 0), (0, 9.4, .6), (0, 9.6, 2.4)], .06, 6)
    m.box('steel', (0, 9.6, 2.7), (.4, .15, .9), .05, seg=1); m.box('lamp', (0, 9.51, 2.7), (.3, .04, .7), 0); m.cyl('concrete', (0, 0, 0), (0, .6, 0), .3, n=8); V.append(m)
    m = Model('container', .4); m.box('paint', (0, 1.3, 0), (2.4, 2.56, 6.06), .02, seg=1)
    for i in range(22): m.box('paint', (0, 1.3, -2.8 + i * .265), (2.46, 2.3, .12), 0)
    for x in (-1.2, 1.2):
        for z in (-3.02, 3.02): m.box('dark', (x, 1.3, z), (.1, 2.6, .1), 0)
    for x in (-.8, -.3, .3, .8): m.cyl('steel', (x, .1, 3.06), (x, 2.5, 3.06), .025, n=5)
    V.append(m)
    m = Model('hutch', .5); m.box('gloss', (0, .6, 0), (1.2, 1.2, 1.4), .08, seg=3); m.box('trim', (0, .5, .7), (.8, .8, .04), .03); m.box('lgreen', (0, 1.05, .71), (.5, .05, .02), 0)
    for i in range(5): m.box('dark', (.61, .4 + i * .12, 0), (.02, .05, .9), 0)
    V.append(m)
    m = Model('desk', .5); m.box('grey', (0, .74, 0), (1.5, .04, .75), .01, seg=1)
    for x in (-.72, .72): m.box('grey', (x, .37, 0), (.04, .74, .7), 0)
    m.box('grey', (0, .5, -.33), (1.4, .4, .02), 0); m.box('canvas', (0, .98, -.15), (.42, .36, .4), .03); m.box('screen', (0, .99, .052), (.34, .26, .01), 0); m.box('canvas', (0, .78, -.1), (.4, .06, .4), .01)
    m.box('canvas', (0, .775, .2), (.45, .03, .16), .005, seg=1); V.append(m)
    m = Model('chair', .5); m.box('trim', (0, .46, 0), (.46, .07, .46), .02, seg=1); m.box('trim', (0, .78, -.22), (.44, .5, .06), .02, seg=1)
    for x in (-.2, .2):
        for z in (-.2, .2): m.cyl('steel', (x, 0, z), (x, .45, z), .015, n=5)
    V.append(m)
    m = Model('table', .5); m.box('wood', (0, .75, 0), (1.2, .05, .8), .01, seg=1)
    for x in (-.55, .55):
        for z in (-.35, .35): m.box('wood', (x, .37, z), (.06, .74, .06), 0)
    V.append(m)
    m = Model('rtable', .5); m.cyl('gloss', (0, .72, 0), (0, .76, 0), .6, n=24); m.cyl('neon', (0, .715, 0), (0, .725, 0), .61, n=24, cap=False); V.append(m)
    m = Model('stool', .5); m.cyl('leather', (0, .7, 0), (0, .78, 0), .2, n=14, bevel=.02); m.cyl('chrome', (0, 0, 0), (0, .7, 0), .03, n=6); m.cyl('chrome', (0, 0, 0), (0, .03, 0), .2, n=12); V.append(m)
    m = Model('sofa', .5); m.box('paint', (0, .25, 0), (2, .3, .9), .06); m.box('paint', (0, .6, -.35), (2, .6, .22), .08); m.box('paint', (0, .46, .08), (1.6, .14, .7), .05)
    for s in (1, -1): m.box('paint', (s * .92, .45, 0), (.2, .4, .9), .07)
    V.append(m)
    m = Model('bed', .5); m.box('steel', (0, .5, 0), (1, .1, 2.1), .02); m.box('white', (0, .65, 0), (.95, .2, 2), .06); m.box('white', (0, .8, -.75), (.6, .12, .35), .05); m.box('tarp', (0, .77, .35), (1, .08, 1.3), .03)
    m.box('steel', (0, .8, -1.05), (1, .7, .04), .01)
    for x in (-.45, .45):
        for z in (-1, 1): m.cyl('steel', (x, 0, z), (x, .5, z), .025, n=5)
    V.append(m)
    m = Model('tent', .5); m.extrude('paint', [(-1.2, 0), (1.2, 0), (0, 1.5)], 2.6, plane='xy', bevel=.03); m.extrude('trim', [(-.4, 0), (.4, 0), (0, 1.1)], .02, (0, 0, 1.31), 'xy', bevel=0); V.append(m)
    m = Model('sandbags', .5)
    for r in range(4):
        for i in range(5 - (r % 2)): m.ball('canvas', (-1.2 + i * .6 + (r % 2) * .3, .13 + r * .22, 0), (.34, .14, .22), 8)
    V.append(m)
    m = Model('terminal', .5); m.box('grey', (0, 1.1, 0), (1, 2.2, .9), .04); m.box('glass', (0, 1.2, .45), (.8, 1.7, .04), .02); m.box('cyan', (0, 2.1, .47), (.8, .15, .03), 0); V.append(m)
    m = Model('amp', .5); m.box('black', (0, .4, 0), (.8, .8, .4), .02); m.box('grey', (0, .4, .2), (.7, .7, .02), 0); m.box('black', (0, .95, 0), (.75, .28, .3), .02); m.box('gold', (0, .92, .155), (.65, .08, .01), 0); V.append(m)
    m = Model('dummy', .5); m.cyl('wood', (0, 0, 0), (0, 1.7, 0), .05, n=8); m.cyl('canvas', (0, .9, 0), (0, 1.5, 0), .18, n=12, bevel=.04); m.ball('canvas', (0, 1.68, 0), .13, 10); m.cyl('wood', (-.5, 1.35, 0), (.5, 1.35, 0), .04, n=6); m.cyl('dark', (0, 0, 0), (0, .08, 0), .35, n=12); V.append(m)
    m = Model('egg', 0); m.ball('lblue', (0, 0, 0), (.6, .9, .6), 24); V.append(m)
    m = Model('drone', 0); m.ball('dark', (0, 0, 0), (.2, .12, .3), 12); m.box('lred', (0, 0, .28), (.1, .04, .05), 0); m.part('r0', (0, .15, 0)); m.box('steel', (0, .15, 0), (1.2, .01, .08), 0); m.box('steel', (0, .15, 0), (.08, .01, 1.2), 0); V.append(m)
    m = Model('monorail', .3); m.hull('white', [(-12, 1.3, 0, 3), (-10, 1.5, 0, 3.3), (10, 1.5, 0, 3.3), (12.5, 1.1, .3, 2.4), (13.5, .6, .6, 1.6)], 16, 4)
    m.hull('glass', [(-11, 1.53, 1.5, 2.6), (10, 1.53, 1.5, 2.6), (12.6, 1.13, 1.3, 2.3)], 16, 4); m.box('neon', (0, .8, 0), (3.04, .12, 21), 0); V.append(m)
    return V


def suv(lod=1):
    L, W = 4.8, 1.95
    keys = [(-2.4, .95, .42, 1.1), (-2.3, 1, .38, 1.15), (1.3, 1, .38, 1.15), (2.3, .97, .4, 1.08), (2.4, .9, .45, .98)]
    cab = [(-2.3, 1.12, .9), (-2.1, 1.8, .9), (.5, 1.8, .9), (1.3, 1.12, .9)]
    return car('suv' if lod else 'suv_lo', L, W, keys, cab, 2.9, .4, .28, lod=lod)


def coupe(lod=1):
    L, W = 4.4, 1.9
    keys = [(-2.2, .9, .3, .82), (-2.0, 1, .22, .92), (0, .98, .2, .85), (1.6, .98, .2, .72), (2.2, .82, .25, .55)]
    cab = [(-1.7, .9, .82), (-.7, 1.28, .82), (.1, 1.28, .82), (.9, .8, .84)]
    return car('coupe' if lod else 'coupe_lo', L, W, keys, cab, 2.6, .35, .28, lod=lod, spoiler=True)


GROUPS = {
    'cars': lambda: [pizza_car(), car('sedan'), car('cop', extra=lightbar), car('taxi', extra=taxisign), olds(), van(), pickup(), ngvan(), suv(), coupe()],
    'traffic': lambda: [car('sedan_lo', lod=0), car('cop_lo', lod=0, extra=lightbar), car('taxi_lo', lod=0, extra=taxisign), van('van_lo', lod=0), pickup(0), suv(0), coupe(0), truck(), truck('flatbed', False), bago()],
    'bikes': lambda: [bike(), bike('metabike', 'meta'), bike('chopper', 'hog'), plank(), rathing()],
    'props': props,
    'air': lambda: [heli('chinook', 'tandem'), heli('heli', 'civ'), heli('gunship', 'gun'), jet(), jet('airliner', True)],
    'boats': vessels, 'ships': ships, 'street': street,
}

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT + '/models', exist_ok=True)
    for g in args or GROUPS: export(GROUPS[g](), f'{OUT}/models/{g}.bin')
