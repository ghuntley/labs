"""The car park outside Starlite Lanes.
blender -b --python build_sets.py -- lot"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/lanes'))
from setkit import *
from lakit import *
from shared import ANCHORS, to
from geo import *
SETS = {}

FZ, BH = -13.0, 5.6          # front of the building and its height
STARS = [('#40ff60', '#e0ff60'), ('#4080ff', '#c0e0ff'), ('#ffd020', '#ff8020'), ('#ff3090', '#ffc0e0'), ('#30e0ff', '#ffffff'), ('#ff5020', '#ffe060'), ('#b050ff', '#ffd0ff')]
SODIUM = '#ffa850'


def palm(s, x, z, h=14, lean=.6, solid=True):
    """A tall Mexican fan palm."""
    r = s.rng; a = r.uniform(0, TAU); y0 = s.gy(x, z)
    P = [(x + math.cos(a) * lean * t * t * h * .1, y0 + h * t - .2, z + math.sin(a) * lean * t * t * h * .1) for t in np.linspace(0, 1, 8)]
    s.m('bark', '#6a5a4a'); s.tube(P, [.34, .24, .21, .2, .19, .18, .17, .17], 7)
    top = np.array(P[-1])
    s.m('matte', '#4a3a28'); s.lathe([(.2, -2.2), (.5, -1.4), (.62, -.5), (.4, .1), (0, .3)], 8, *top)
    s.m('matte', '#3e5a2c')
    for i in range(16):
        az = i * 2.4 + a; el = -.5 + 1.6 * (i / 15); L = r.uniform(2.0, 2.8)
        d = np.array([math.cos(az) * math.cos(el), math.sin(el), math.sin(az) * math.cos(el)]); sd = nrm(np.cross(d, [0, 1, 0]))
        c = top + d * L * .55
        # fan of blades
        for b in range(7):
            u = (b - 3) / 3; e = c + (d * (1 - abs(u) * .4) + sd * u * .9) * L * .5 + np.array([0, -.5 - abs(u) * .3 - max(0, -el), 0])
            w = sd * .16 + np.array([0, .05, 0])
            for sg in (1, -1):
                q = [c - w * .3, c + w * .3, e + w * .2, e - w * .2]
                if sg < 0: q = q[::-1]
                s.quad(*q)
        s.rod(top, c, .03, 3, caps=False)
    if solid: s.post(x, z, .35)


def wallpack(s, x, y, z, ry=0, light=True, c='#ffd8a0'):
    with s.at(x, y, z, ry=ry):
        s.m('metal', '#3a3a3a'); s.box(-.2, -.12, 0, .2, .15, .25)
        s.m('lamp', c); s.box(-.16, -.16, .04, .16, -.12, .22)
        s.effect('glow', 0, -.2, .3, s=2.2, i=.6, night=1, c=c)
        if light: s.light(0, -.6, .9, c, 1.3, 12)


def lotlamp(s, x, z, h=8, c=SODIUM, ry=0, light=True):
    with s.at(x, 0, z, ry=ry):
        s.m('lanes_concrete'); s.cyl(0, 0, 0, .35, .8, 12, .3)
        s.m('metal', '#5a5a58'); s.cyl(0, .8, 0, .1, h - .8, 8, .07)
        s.box(-.9, h - .1, -.04, .9, h - .02, .04)
        for g in (-1, 1):
            s.m('metal', '#4a4a48'); s.cbox(g * 1.1, h - .15, 0, .7, .18, .45)
            s.m('lamp', c); s.box(g * 1.1 - .3, h - .17, -.18, g * 1.1 + .3, h - .15, .18)
            s.effect('glow', g * 1.1, h - .3, 0, s=4.5, i=.7, night=1, c=c)
        s.effect('shaft', 0, h - .2, 0, d=[0, -1, 0], len=h, w=4.5, i=.12, c=c)
        if light: s.light(0, h - 1.2, 0, c, 2.6, 22)
    s.post(x, z, .35)


def building(s):
    x0, x1, zb = -34, 26, -52
    # main block with the entrance recessed
    s.m('lanes_block', '#d8ccb4')
    s.box(x0, -.2, zb, -3.2, BH, FZ, skip='d'); s.box(3.2, -.2, zb, x1, BH, FZ - 2.5, skip='d'); s.box(-3.2, -.2, zb, 3.2, BH, FZ - 6, skip='d')
    s.solid(x0, zb, -3.2, FZ, BH); s.solid(3.2, zb, x1, FZ - 2.5, BH); s.solid(-3.2, zb, 3.2, FZ - 1.2, BH)
    s.m('paint', '#2e5a48'); s.box(x0 - .02, -.2, zb, -3.18, .7, FZ + .02, skip='d'); s.box(3.18, -.2, zb, x1 + .02, .7, FZ - 2.48, skip='d')
    s.m('metal', '#6a6a68'); s.box(x0 - .08, BH, zb - .08, -3.12, BH + .15, FZ + .08); s.box(3.12, BH, zb - .08, x1 + .08, BH + .15, FZ - 2.42); s.box(-3.2, BH, zb - .08, 3.2, BH + .15, FZ - 5.92)
    # glazed lobby
    gz = FZ - 1.2
    s.m('lanes_tile'); s.quad((-3.2, .12, gz), (3.2, .12, gz), (3.2, .12, FZ - 6), (-3.2, .12, FZ - 6))
    s.m('paint', '#c8b8a0'); s.quad((-3.2, 3.4, FZ - 6), (3.2, 3.4, FZ - 6), (3.2, 3.4, gz), (-3.2, 3.4, gz))
    s.m('lamp', col('#ffb070') * .55); s.quad((-3.2, .1, FZ - 5.95), (3.2, .1, FZ - 5.95), (3.2, 3.4, FZ - 5.95), (-3.2, 3.4, FZ - 5.95))
    s.m('lamp', col('#e08a50') * .4); s.quad((-3.18, .1, gz), (-3.18, .1, FZ - 6), (-3.18, 3.4, FZ - 6), (-3.18, 3.4, gz)); s.quad((3.18, .1, FZ - 6), (3.18, .1, gz), (3.18, 3.4, gz), (3.18, 3.4, FZ - 6))
    s.m('paint', '#d2541e'); s.box(-2.2, .1, FZ - 5.2, 1.5, 1.1, FZ - 4.6); s.m('paint', '#e6d8b8'); s.box(-2.3, 1.1, FZ - 5.3, 1.6, 1.16, FZ - 4.5)
    pic(s, 'lotsigns', 'mural', -.3, 2.3, FZ - 5.9, 2.6, 1.6)
    for x in (-1.6, 0, 1.6):
        for z in (gz - 1.2, gz - 3.2): s.m('glow', col('#fff0d0') * .8); s.cyl(x, 3.38, z, .18, .02, 10)
    s.m('metal', '#9a9a98')
    for x in np.linspace(-3.2, 3.2, 6): s.box(x - .04, .1, gz - .05, x + .04, 3.4, gz + .05)
    for y in (.12, 2.4, 3.35): s.box(-3.2, y, gz - .05, 3.2, y + .08, gz + .05)
    s.m('clear'); s.quad((-3.2, .2, gz), (3.2, .2, gz), (3.2, 3.35, gz), (-3.2, 3.35, gz))
    s.m('chrome')
    for g in (-1, 1): s.rod((g * .1, 1.15, gz + .1), (g * 1.15, 1.15, gz + .1), .02, 6)
    pic(s, 'lotneon', 'open', 2.5, 1.9, gz + .03, .8, .5)
    s.m('lanes_block', '#d8ccb4'); s.box(-3.2, 3.4, FZ - 6, 3.2, BH, gz, skip='d')
    # canopy
    s.m('paint', '#e4dccc'); s.box(-4.2, 3.4, gz, 9, 3.75, FZ + 2.6)
    s.m('paint', '#2e5a48'); s.box(-4.25, 3.38, FZ + 2.6, 9.05, 3.8, FZ + 2.68)
    s.m('neon', col('#ff4a9a') * .3); s.box(-4.25, 3.56, FZ + 2.68, 9.05, 3.62, FZ + 2.72)
    for x in np.arange(-3, 9, 2.2):
        s.m('lamp', '#ffe0b0'); s.cyl(x, 3.38, FZ + 1.2, .15, .02, 10)
    s.m('metal', '#8a8a88')
    for x in (-3.8, 8.6): s.cyl(x, 0, FZ + 2.2, .08, 3.4, 10); s.post(x, FZ + 2.2, .12)
    s.light(0, 3.0, FZ + .8, '#ffd8a8', 1.6, 12); s.light(6, 3.0, FZ + .8, '#ffd8a8', 1.2, 10)
    s.light(0, 2.0, gz + .6, '#ffa860', 1.0, 8)
    # starbursts along the west wall
    spots = [(-6.2, 2.6, 1.0), (-9.0, 4.3, .55), (-11.3, 3.3, .9), (-14.2, 2.2, .7), (-16.0, 4.4, .6), (-18.8, 3.0, 1.15), (-22, 4.2, .6), (-24.2, 2.5, .85), (-27.5, 3.8, .7), (-30.5, 2.8, 1.0)]
    for i, (x, y, r) in enumerate(spots):
        c, c2 = STARS[i % len(STARS)]
        with s.at(x, y, FZ): starburst(s, r, c, c2, 8 if i % 2 else 10, depth=.18, k=.3)
        s.effect('glow', x, y, FZ + .5, s=r * 3, i=.25, c=c)
        if i % 3 == 1: s.light(x, y, FZ + 2.5, c, .25, 8)
    for i, (x, y, r) in enumerate(((12, 3.2, 1.0), (16.5, 4.2, .6), (20.5, 2.8, .9))):
        c, c2 = STARS[(i + 3) % len(STARS)]
        with s.at(x, y, FZ - 2.5): starburst(s, r, c, c2, 8, depth=.18, k=.3)
        s.effect('glow', x, y, FZ - 2, s=r * 3, i=.25, c=c)
    for x in (-8, -17.5, -26): wallpack(s, x, BH - .3, FZ)
    wallpack(s, 14.5, BH - .3, FZ - 2.5); wallpack(s, 23.5, BH - .3, FZ - 2.5, light=False)
    # rooftop sign
    with s.at(2.4, BH + 1.6, FZ - 2):
        s.m('metal', '#3a3a3c')
        for x in (-3, 0, 3): s.box(x - .08, -1.8, -.1, x + .08, 4.2, .06); s.beam((x, 3.5, 0), (x, -1.8, -3.5), .08)
        s.m('paint', '#14101c'); s.box(-4.2, 1.6, .06, 4.2, 4.2, .4); pic(s, 'lotneon', 'bowl', 0, 2.9, .41, 8.2, 2.46)
        s.m('paint', '#14101c'); s.box(-2.6, .3, .06, 2.6, 1.6, .4); pic(s, 'lotneon', 'name', 0, .95, .41, 5.0, 1.28)
        with s.at(5.2, 3.6, .2): starburst(s, 1.5, '#ffd020', '#ff5020', 10, depth=.2, k=.35)
        s.m('metal', '#3a3a3c'); s.beam((4.2, 3.4, .2), (5.2, 3.6, .25), .1)
        s.effect('glow', 5.2, 3.6, .8, s=5, i=.4, c='#ffc020')
    s.light(2.4, 6, FZ + 4, '#8090ff', .4, 16)
    # roof plant, downpipes, side door
    s.m('metal', '#7a7a78')
    for x, z in ((-20, -25), (-10, -35), (14, -28)): s.cbox(x, BH, z, 3, 1.4, 2); s.cyl(x, BH + 1.4, z, .6, .3, 10)
    for x in (-33.5, -12.8): s.box(x - .06, 0, FZ, x + .06, BH, FZ + .1)
    s.m('enamel', '#2e5a48'); s.box(-26.6, .1, FZ, -25.6, 2.2, FZ + .05); s.m('chrome'); s.box(-25.8, 1.05, FZ + .05, -25.7, 1.1, FZ + .1)
    for x in (-29, -15, -7.5, -21): s.decal('drip', x, BH - 1.0, FZ + .01, 1.6, 1.8, .6)
    for x in (-31, -13, -5): s.decal('crack', x, 1.6, FZ + .01, 1.4, 1.4, .5)
    # pay phone
    with s.at(-4.4, .12, FZ):
        s.m('metal', '#a0a0a0'); s.box(-.4, .7, 0, .4, 2.0, .04); s.box(-.42, .7, 0, -.38, 2.0, .5); s.box(.38, .7, 0, .42, 2.0, .5); s.box(-.42, 2.0, 0, .42, 2.25, .52)
        pic(s, 'lotsigns', 'phone', 0, 2.125, .525, .8, .19)
        s.m('chrome'); s.box(-.14, 1.05, .04, .14, 1.65, .2); s.m('plastic', '#151515'); s.rbox(-.13, 1.25, .2, -.07, 1.5, .26, .02)
        s.m('metal', '#888888'); s.tube(spline([(-.1, 1.25, .23), (-.15, .9, .25), (-.05, .85, .2), (0, 1.05, .15)], 4), .008, 4)
        s.m('lamp', '#e0f0ff'); s.box(-.3, 1.98, .1, .3, 2.0, .4)
        s.m('metal', '#888888'); s.box(-.35, .85, .04, .35, .88, .35)
    # pavement
    pavement(s, x0, FZ, -3.2, FZ + 1.8, 'lanes_concrete'); pavement(s, -3.2, gz, 3.2, FZ + 1.8, 'lanes_concrete'); pavement(s, 3.2, FZ - 2.5, x1, FZ + 1.8, 'lanes_concrete')
    s.m('paint', '#a02a20'); s.box(-6, 0, FZ + 1.8, 9, .125, FZ + 1.83, skip='bd')
    # bins and planters
    for x in (-2.9, 3.0):
        s.m('enamel', '#2e5a48'); s.cyl(x, .12, FZ + 1.2, .28, .85, 12); s.m('metal', '#555555'); s.cyl(x, .97, FZ + 1.2, .3, .08, 12); s.post(x, FZ + 1.2, .3, 1)
    for x in (5, 11, 17, 23):
        s.m('lanes_block', '#b8a890'); s.box(x - 1.5, .1, FZ - 2.5, x + 1.5, .6, FZ - 1.6); s.solid(x - 1.5, FZ - 2.5, x + 1.5, FZ - 1.6, .6)
        for q in (-.9, 0, .9): s.tree('agave' if q else 'birdofparadise', x + q, FZ - 2.05, .8, .6, False)


def bays(s, x0, n, z, face, w=3.0, L=5.4, fill=.6, skip=(), kinds=('sedan', 'sedan2', 'sedan', 'sedan2', 'van')):
    """A row of bays centred on z. face -1: noses toward -Z."""
    for i in range(n + 1):
        x = x0 + (i - .5) * w; s.m('paint', '#c8c4b8'); s.box(x - .06, 0, z - L / 2, x + .06, .012, z + L / 2, skip='d')
    for i in range(n):
        x = x0 + i * w; hz = z + face * (L / 2 - .5)
        s.m('lanes_concrete', '#a8a49a'); s.box(x - .9, 0, hz - .1, x + .9, .13, hz + .1, skip='d')
        if s.rng.random() < .7: s.decal('oil', x + s.rng.uniform(-.3, .3), 0, z + face * .8, 1.3, 1.6, .8, floor=True)
        if i not in skip and s.rng.random() < fill:
            s.put(s.rng.choice(kinds) + '_s', x + s.rng.uniform(-.15, .15), z + s.rng.uniform(-.2, .2), (PI if face < 0 else 0) + s.rng.uniform(-.04, .04))


def pylon(s, x, z):
    with s.at(x, 0, z, ry=PI / 2):
        s.m('lanes_block', '#c8b8a0'); s.box(-1.2, 0, -.5, 1.2, 1.2, .5)
        s.m('metal', '#2e5a48')
        for g in (-1, 1): s.cyl(g * .8, 1, 0, .15, 9, 10)
        s.m('paint', '#14101c'); s.box(-2.6, 6.5, -.3, 2.6, 8.2, .3); s.box(-1.8, 5.4, -.3, 1.8, 6.4, .3)
        for ry in (0, PI):
            with s.at(ry=ry): pic(s, 'lotneon', 'bowl', 0, 7.35, .31, 5.0, 1.5); pic(s, 'lotneon', 'name', 0, 5.9, .31, 3.4, .88)
        with s.at(0, 9.4, -.1): starburst(s, 1.3, '#ff3090', '#ffd020', 10, depth=.2, k=.35)
        with s.at(0, 9.4, .1, ry=PI): starburst(s, 1.3, '#ff3090', '#ffd020', 10, depth=.2, k=.35)
    s.solid(x - .5, z - 1.2, x + .5, z + 1.2, 9); s.light(x + 2, 6, z, '#c080ff', .5, 14)


def garage(s, x, z, ry):
    """Auto repair shop across the way."""
    with s.at(x, 0, z, ry=ry):
        s.m('lanes_block', '#a89a88'); s.box(-9, -.2, -12, 9, 4.6, 0, skip='d'); s.solid(-9, -12, 9, 0, 4.6)
        for g in (-4.5, 0):
            s.m('metal', '#8a8c8a'); s.box(g - 1.8, 0, 0, g + 1.8, 3.4, .05)
            s.m('metal', '#55575a')
            for y in np.arange(.2, 3.4, .25): s.box(g - 1.8, y, .05, g + 1.8, y + .03, .07)
        s.m('lamp', col('#c0d0ff') * .4); s.box(4, 1, 0, 7.5, 2.6, .04)
        s.m('metal', '#333333'); s.box(3.9, .95, 0, 7.6, 1.0, .08); s.box(5.72, 1, 0, 5.78, 2.6, .08)
        s.m('metal', '#444444')
        for g in (-5, 0, 5): s.box(g - .08, 4.6, -1.2, g + .08, 8.5, -1.04); s.beam((g, 8, -1.1), (g, 4.6, -3.5), .08)
        s.m('paint', '#d8d0c0'); s.box(-7, 5.0, -1.04, 7, 9.1, -.9); pic(s, 'lotsigns', 'repair', 0, 7.05, -.89, 13.8, 4.0)
        for g in (-4.5, 0, 4.5):
            s.m('metal', '#333333'); s.rod((g, 9.1, -.9), (g, 9.6, .4), .03, 5); s.m('lamp', '#fff0d8'); s.cbox(g, 9.5, .4, .4, .12, .25)
            s.effect('glow', g, 9.4, .4, s=3, i=.5, night=1, c='#fff0d8')
        s.light(0, 8, 2.5, '#fff0d8', 2.0, 14); s.light(5.7, 2, 1.5, '#c0d0ff', .8, 8)
        for q in range(5): s.prop('tyre', -8 + (q % 2) * .8, (q // 2) * .25, 1.0, q)
        wallpack(s, -2.2, 4.1, 0, light=False)


def dumpster(s, x, z, ry):
    with s.at(x, 0, z, ry=ry):
        s.m('enamel', '#2a4a6a'); slabside(s, [(-.7, .15), (.6, .15), (.8, 1.3), (-.7, 1.5)], -1, 1, .03)
        s.m('plastic', '#1a1a1a')
        for g in (-1, 1): s.beam((g * .5, 1.53, -.72), (g * .5, 1.33, .82), .98, .05)
        s.m('rubber', '#111111')
        for gx in (-.8, .8):
            for gz in (-.5, .45): s.rod((gx - .03, .08, gz), (gx + .03, .08, gz), .08, 8)
        s.m('enamel', '#223c58')
        for g in (-1, 1): s.box(g * 1.0, .8, -.6, g * 1.12, 1.0, .6)
        s.solid(-1, -.7, 1, .8, 1.5)


@reg
def lot():
    s = town('lot', 320, (-36, -14.5, 36, 30), 77, neglect=.55)
    s.meta['hills'] = 25
    s.extra['opts'] = {'look': {'wet': .3, 'fog': .0025, 'fogCol': [.02, .016, .02], 'sunI': .35, 'env': .4, 'skyI': .5, 'exp': 1.35, 'glow': .0008}}
    building(s)
    # bays: the Dude's space is at x = 4
    bays(s, -29, 7, 6, -1, fill=.75)                 # -29 .. -11
    bays(s, 4, 1, 6, -1, fill=0)
    bays(s, 13, 6, 6, -1, fill=.7)                   # 13 .. 28
    bays(s, -29, 7, 11.6, 1, fill=.6); bays(s, 13, 6, 11.6, 1, fill=.6)
    # hatched island and an accessible bay by the door
    flat(s, 'lotsigns', 'access', -8, .014, 6, 1.2, 1.25)
    s.m('paint', '#3a5aa8')
    for x in (-9.5, -6.5): s.box(x - .06, 0, 3.3, x + .06, .012, 8.7, skip='d')
    for i in range(8):
        with s.at(-10.25, 0, 3.8 + i * .65, ry=.6): s.box(-.7, 0, -.05, .7, .012, .05, skip='d')
    # kerbed islands with lamps and palms
    for x in (-20, -11.6, 11.2, 30.2):
        s.m('lanes_concrete'); s.box(x - .7, 0, 8.2, x + .7, .15, 9.4, skip='d')
    lotlamp(s, -20, 8.8); lotlamp(s, -11.6, 8.8); lotlamp(s, 11.2, 8.8); lotlamp(s, 30.2, 8.8, c='#c8d8ff')
    for x, z in ((-33, 8.8), (33.5, 0), (33.5, 12), (-33, -6)):
        s.m('lanes_concrete'); s.cyl(x, 0, z, 1.1, .2, 14); s.m('soil'); s.cyl(x, .2, z, .95, .01, 14); palm(s, x, z, s.rng.uniform(12, 17))
    # arrows on the tarmac
    s.m('paint', '#c8c4b8')
    for x, z, ry in ((-18, -3, PI / 2), (20, -3, PI / 2), (0, 15, -PI / 2)):
        with s.at(x, .012, z, ry=ry): s.face([(-.15, 0, -1.2), (.15, 0, -1.2), (.15, 0, .3), (.5, 0, .3), (0, 0, 1.2), (-.5, 0, .3), (-.15, 0, .3)], (0, 1, 0))
    # street along the south
    street(s, [(-160, 24), (160, 24)], 12, 0, 4)
    s.meta.pop('roadw', None)
    s.m('paint', '#c8a030'); s.box(-160, .03, 24.2, 160, .045, 24.32, skip='d')
    for a, b in ((-160, -26), (-16, 18), (28, 160)):
        pavement(s, a, 16.2, b, 18, 'lanes_concrete')
        s.m('lanes_block', '#b0a898'); s.box(a if a > -100 else -60, 0, 15.9, b if b < 100 else 60, .8, 16.2, skip='d')
        s.solid(max(a, -60), 15.9, min(b, 60), 16.2, .8)
    pavement(s, -160, 30, 160, 33, 'lanes_concrete')
    for x in range(-120, 130, 30): lamppost(s, x, 31, PI, 8.5, abs(x) < 50, SODIUM)
    for x in range(-140, 150, 17): palm(s, x + s.rng.uniform(-3, 3), 31.8, s.rng.uniform(13, 20), solid=False)
    pylon(s, -31, 15.0)
    # neighbours
    garage(s, 6, 40, PI)
    with s.on(-22, 42, PI): storefront(s, 16, 12, 5, '#b8a890', lit=True)
    with s.at(-22, 0, 35.9, ry=PI): pic(s, 'lotsigns', 'liquor', 0, 3.6, .05, 2.4, 1.25)
    with s.on(32, 43, PI): warehouse(s, 20, 14, 6, '#7a6a60')
    with s.on(-48, 44, PI): apartments(s, 22, 14, 2, '#b0a090', lit=False)
    for x in (60, 85, 110, -75, -100, -125):
        with s.on(x, 44, PI): (storefront if x % 2 else apartments)(s, 18, 14, lit=False)
    for x in (50, 75, 100, 125, -60, -85, -110, -135):
        with s.on(x, 4, 0):
            if x % 2: storefront(s, 18, 16, lit=False)
            else: warehouse(s, 18, 16)
    # side boundaries
    blockwall(s, [(-36, -13), (-36, 15.9)], 2.0, '#a89c88'); blockwall(s, [(36, -15), (36, 15.9)], 2.0, '#a89c88')
    chainlink(s, [(26, -15.5), (36, -15.5)], 2.2); chainlink(s, [(-36, -13), (-34, -13)], 2.2)
    wires(s, [(-60, -18), (-38, -18), (-38, 15)], 11); wires(s, [(38, -40), (38, -10), (38, 15)], 11)
    with s.at(-35.88, 0, 2, ry=E): pic(s, 'lotsigns', 'tow', 0, 1.4, 0, .6, .72)
    with s.at(35.88, 0, 6, ry=W_): pic(s, 'lotsigns', 'tow', 0, 1.4, 0, .6, .72)
    dumpster(s, 31, -13.5, 0); dumpster(s, 28.5, -13.8, .1)
    for q in range(4): s.put('crate', 33.5 + (q % 2) * .7, -14 + (q // 2) * .1, q * .7)
    s.put('cone', -5.6, 3.6); s.put('cone', 10.2, 3.4, 1)
    for x in (-6, 0, 16, 32): s.tree('oleander', x, 15.4, .9, solid=False)
    for x, z in ((-45, -30), (-42, -50), (40, -45), (48, -25), (-10, -60), (15, -62)): palm(s, x, z, s.rng.uniform(14, 20), solid=False)
    for _ in range(30):
        x, z = s.rng.uniform(-150, 150), s.rng.choice((s.rng.uniform(-150, -65), s.rng.uniform(60, 150)))
        s.tree(s.rng.choice(['ficus', 'eucalyptus']), x, z, s.rng.uniform(.8, 1.2), solid=False)
    # wear on the tarmac
    for x, z, k in ((4, 5.2, 'oil'), (-1, 2, 'crack'), (7, 9, 'crack2'), (1, -6, 'repair'), (-14, 0, 'manhole'), (9, -5, 'crack'), (-4, 12, 'oil')):
        s.decal(k, x, 0, z, 2.2 if k != 'manhole' else .8, 2.2 if k != 'manhole' else .8, .8, floor=True)
    s.decal('oil', 4.1, 0, 6.5, 1.6, 2.0, 1, floor=True)

    T = dict(ANCHORS['lot'])
    T.update(away=(-14, 15, W_), phone=(-4.4, FZ + 1.0, N), burn=(4.5, 10.5, E), burnside=(4.5, 8.8, N), bikes=(10, 15, W_), bikes2=(8.4, 15.3, W_),
             squad=(-8, 0, E), walk=(-3, -8, S_), far=(-20, -2, E))
    contract(s, T)
    cam(s, 'wide', [-8, 5, 14], [1, 3, -8], 58, dof=0)
    cam(s, 'door', [-8, 1.4, -1], [-3, 2.4, -12], 50)
    cam(s, 'spot', [6.5, 1.9, 1.5], [4, .4, 7], 50)
    cam(s, 'standoff', [3, 1.5, -4], [3.5, 1.3, 4], 45)
    cam(s, 'reverse', [4, 1.6, 5], [2, 1.6, -6], 45)
    return s
