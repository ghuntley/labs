"""Remodelled Red Coast equipment, laboratory machines and radio telescopes."""
import math, random
import numpy as np
from craft import *

REG = Registry(); model = REG.model


def gauge(m, x, y, z, r=.045, tile='gauge'):
    revolve(m, 'bakelite', [(r * 1.15, 0), (r * 1.15, r * .35), (r * 1.02, r * .45), (r, r * .3)], (x, y, z), 16, (90, 0, 0), two=True)
    m.decal(tile, (x, y, z + r * .3), r * 2, r * 2, n=16, lift=0)


def dialknob(m, x, y, z, r=.018, mat='bakelite'):
    with fine(m):
        revolve(m, mat, [(r * 1.25, 0), (r * 1.25, r * .25), (r, r * .35), (r * .9, r * 1.2), (0, r * 1.25)], (x, y, z), 10, (90, 0, 0))
        m.box('ivory', (x, y + r * .45, z + r * 1.25), (r * .18, r * .8, .002), 0)


def toggle(m, x, y, z, up=1):
    with fine(m):
        m.cyl('chrome', (x, y, z), (x, y, z + .008), .009, n=6); m.cyl('chrome', (x, y, z + .006), (x, y + .012 * up, z + .035), .004, .005, 5)


def pilot(m, x, y, z, mat='lred', r=.011):
    with fine(m):
        m.cyl('chrome', (x, y, z), (x, y, z + .008), r * 1.35, n=8); m.cyl(mat, (x, y, z + .008), (x, y, z + .018), r, r * .7, 8)


def scope(m, x, y, z, r, tile):
    revolve(m, 'crinkle', [(r * 1.3, 0), (r * 1.3, .03), (r * 1.18, .06), (r * 1.05, .065), (r, .04)], (x, y, z), 28, (90, 0, 0), two=True)
    # domed tube face
    a = np.linspace(0, TAU, 29); rr = np.array([0, .5, .85, 1.0])
    A, Rr = np.meshgrid(a, rr)
    P = np.stack([x + np.cos(A) * Rr * r, y + np.sin(A) * Rr * r, z + .04 + .018 * (1 - Rr ** 2)], -1)
    uv = np.stack([.5 + .5 * np.cos(A) * Rr, .5 + .5 * np.sin(A) * Rr], -1)
    surf(m, 'lit', P[::-1], uv=uv[::-1], tile=tile, smooth=80)
    bolts(m, 'chrome', [(x + math.cos(t) * r * 1.24, y + math.sin(t) * r * 1.24, z + .045) for t in np.linspace(.78, TAU, 4, endpoint=False)], .007)


def louvres(m, x, y, z, w, h, n=6, mat='army2', face='+z'):
    ry = {'+z': 0, '-z': 180, '+x': 90, '-x': -90}[face]
    with at(m, x, y, z, ry=ry):
        m.box('void', (0, 0, .001), (w, h, .002), 0)
        with fine(m):
            for i in range(n): m.box(mat, (0, -h / 2 + (i + .5) * h / n, .008), (w, h / n * .8, .006), 0, rot=(-35, 0, 0))


def hinges(m, x, ys, z):
    with fine(m):
        for y in ys: m.cyl('steel', (x, y - .04, z), (x, y + .04, z), .009, n=6)


@model(lod=.04)
def rcconsole(m):  # 1970s control desk, 2.0 x 1.5 x 0.9
    rr = random.Random(8)
    # pedestals and knee space
    for s in (1, -1):
        m.box('army', (s * .74, .37, -.1), (.5, .66, .66), .012)
        m.box('army2', (s * .74, .03, -.12), (.46, .06, .6), 0)
        m.box('army', (s * .74, .37, .235), (.42, .56, .02), .008, seg=1)
        louvres(m, s * .74, .22, .246, .28, .16, 5); pull(m, (s * .6, .45, .245), .1, 'chrome', vert=True); hinges(m, s * .955, (.2, .55), .24)
    m.box('army2', (0, .37, -.3), (1.0, .7, .26), .01, seg=1)
    m.box('crinkle', (0, .08, .05), (.9, .02, .25), .005, rot=(-15, 0, 0), seg=1)
    # desk and upper housing
    prof = [(-.45, .7), (.42, .7), (.45, .73), (.45, .79), (.42, .81), (.06, .95), (-.04, 1.47), (-.08, 1.5), (-.45, 1.5)]
    m.extrude('army', prof, 2.0, bevel=.015)
    for s in (1, -1): m.extrude('army2', [(-.44, .69), (.43, .69), (.465, .73), (.465, .8), (.43, .83), (.08, .97), (-.02, 1.49), (-.07, 1.52), (-.44, 1.52)], .03, (s * .99, 0, 0), bevel=.008, seg=1)
    m.box('timber2', (0, .76, .455), (1.94, .05, .025), .01, seg=2)  # arm rest
    # sloped desk: local +z faces up and forward
    ang = math.degrees(math.atan2(.14, .36))
    with at(m, 0, .88, .24, rx=-(90 - ang)):
        for i, x in enumerate((-.62, 0, .62)):
            m.box('crinkle', (x, 0, .004), (.58, .32, .012), .004, seg=1)
            m.decal('keys', (x, .07, .01), .54, .135, lift=.001)
            if i == 1: m.decal('typekeys', (x, -.08, .01), .3, .13, lift=.001)
            else:
                for k in range(7): toggle(m, x - .21 + k * .07, -.06, .01, rr.choice((1, -1)))
                with fine(m): m.box('ivory', (x, -.12, .011), (.46, .02, .002), 0)
        for x in (-.24, .24): dialknob(m, x, -.08, .01, .025)
    # instrument face
    lean = math.degrees(math.atan2(.1, .52))
    with at(m, 0, 1.21, .01, rx=-lean):
        m.box('crinkle', (0, 0, .004), (1.9, .48, .012), .004, seg=1)
        for x in (-.32, .32): m.box('army2', (x, 0, .014), (.02, .48, .012), .003, seg=1)
        scope(m, -.68, .03, .01, .15, 'scope0'); scope(m, -.1, .03, .01, .15, 'scope2')
        for k in range(4): dialknob(m, -.43, .15 - k * .1, .01, .016)
        for k in range(3): pilot(m, .13 + k * .05, .17, .01, ['lgreen', 'dimamber', 'dimred'][k]); dialknob(m, .18, .06 - k * .11, .01, .02)
        for x in (-.68, -.1):
            for k in range(5): pilot(m, x - .12 + k * .06, -.205, .01, rr.choice(['lgreen', 'dimamber', 'ivory', 'dimred']), .008)
        m.decal('panel0', (.63, .1, .01), .56, .26, lift=.002)
        for k in range(3): m.box('bakelite', (.45 + k * .18, -.14, .02), (.14, .12, .02), .005, seg=1); m.decal('meter', (.45 + k * .18, -.14, .03), .13, .11, lift=.001)
    # hood lamp strip and a handset on the side
    m.box('army2', (0, 1.49, -.02), (1.96, .03, .1), .008, seg=1)
    with fine(m): m.decal('plate', (0, 1.49, .03), .16, .025, lift=.001)


def reel(m, c, R, fill):
    x, y, z = c
    m.cyl('tape', (x, y, z - .012), (x, y, z + .008), fill, n=24)
    m.cyl('alu', (x, y, z - .016), (x, y, z - .012), R, n=24)
    revolve(m, 'alu', [(R * .82, .01), (R, .01), (R, .016), (R * .82, .016), (R * .82, .01)], c, 28, (90, 0, 0), recalc=True)
    revolve(m, 'alu', [(0, .01), (R * .32, .01), (R * .32, .018), (R * .15, .02), (R * .12, .035), (0, .035)], c, 16, (90, 0, 0))
    for i in range(3):
        a = i * 120; t = math.radians(a)
        m.box('alu', (x - math.sin(t) * R * .57, y + math.cos(t) * R * .57, z + .013), (R * .22, R * .6, .006), 0, rot=(0, 0, a))
    m.box('signal', (x + R * .22, y, z + .019), (.03, .015, .002), 0)


@model(lod=.04)
def mainframe(m):  # tape cabinet
    m.box('army', (0, 1.02, -.06), (.9, 1.96, .58), .015)
    m.box('army2', (0, .04, -.04), (.86, .08, .6), 0)
    # frame around a recessed transport bay
    for s in (1, -1): m.box('army', (s * .425, 1.42, .29), (.05, .86, .12), .01, seg=1)
    m.box('army', (0, 1.92, .29), (.9, .16, .12), .012); m.box('army', (0, .54, .29), (.9, .92, .12), .012)
    m.box('putty', (0, 1.42, .235), (.8, .84, .01), 0)
    for s in (1, -1):
        m.part('reel' + ('l' if s > 0 else 'r'), (s * .19, 1.55, .37)); reel(m, (s * .19, 1.55, .32), .165, .12 if s > 0 else .085)
        m.part('body'); m.cyl('steel', (s * .19, 1.55, .24), (s * .19, 1.55, .31), .03, n=10)
    # vacuum columns, heads and guides
    for s in (1, -1):
        m.box('void', (s * .25, 1.19, .242), (.1, .3, .01), 0)
        for d in (-.055, .055): m.box('alu', (s * .25 + d, 1.19, .26), (.012, .32, .04), .003, seg=1)
        sweep(m, 'tape', [(s * .19 + s * .1, 1.5, .3), (s * .3, 1.37, .28), (s * .285, 1.15 - s * .05, .26), (s * .25, 1.11 - s * .05, .26), (s * .215, 1.15 - s * .05, .26), (s * .2, 1.35, .28), (s * .06, 1.34, .28)], rect(.025, .008), up=(0, 0, 1))
        with fine(m):
            for px, py in ((.3, 1.37), (.19, 1.35), (.08, 1.34)): m.cyl('chrome', (s * px, py, .24), (s * px, py, .3), .014, n=10)
    m.box('alu', (0, 1.3, .27), (.12, .07, .06), .01, seg=1); m.box('crinkle', (0, 1.15, .25), (.26, .16, .02), .005, seg=1)
    m.decal('meter', (0, 1.15, .26), .12, .12)
    # control strip
    m.box('crinkle', (0, .9, .352), (.8, .14, .012), .004, seg=1)
    rr = random.Random(5)
    for i in range(16):
        c = rr.choice(['dimamber', 'dimred', 'ivory', 'ivory', 'lgreen'])
        m.box(c, (-.33 + (i % 8) * .07, .93 - (i // 8) * .06, .362), (.045, .035, .014), .004, seg=1)
    dialknob(m, .3, .9, .358, .03)
    m.decal('plate', (0, 1.92, .35), .22, .08)
    for k in range(3): pilot(m, .25 + k * .05, 1.92, .35, ['lgreen', 'dimamber', 'dimred'][k])
    m.box('army', (0, .45, .355), (.78, .66, .015), .006, seg=1)
    louvres(m, 0, .3, .363, .56, .24, 7); pull(m, (.33, .6, .363), .12, 'chrome', vert=True, out=.02); hinges(m, -.395, (.25, .65), .36)


@model(lod=.04)
def radiocab(m):
    m.box('army2', (0, 1.0, -.02), (1.0, 2.0, .56), .015)
    m.box('void', (0, 1.02, .261), (.9, 1.84, .005), 0)
    for s in (1, -1): m.box('army', (s * .475, 1.0, .28), (.05, 2.0, .05), .008, seg=1); m.box('army', (0, 1.0 + s * .96, .28), (1.0, .08, .05), .008, seg=1)
    y = .1
    for i, (h, t, mat) in enumerate(((.3, None, 'army'), (.4, 'panel2', 'putty'), (.4, 'panel1', 'crinkle'), (.4, 'panel3', 'slate'), (.32, 'panel0', 'army'))):
        cy = y + h / 2; y += h + .008
        m.box(mat, (0, cy, .28), (.88, h, .04), .006, seg=1)
        if t: m.decal(t, (0, cy, .3), .76, h - .03, lift=.001)
        else: louvres(m, -.15, cy, .301, .4, .2, 6); gauge(m, .25, cy, .3, .08)
        for s in (1, -1): pull(m, (s * .415, cy, .3), h * .55, 'chrome', vert=True, out=.03, r=.008)
        if t in ('panel1', 'panel0'):
            for k in range(3): dialknob(m, -.25 + k * .25 if t == 'panel0' else -.1, cy - h * .2, .3, .022 if t == 'panel0' else .04)
        if t == 'panel2':
            for k in range(5): pilot(m, -.3 + k * .07, cy + .19 - .03, .3, 'lgreen' if k % 2 else 'dimamber', .007)


@model(lod=.04)
def teletype(m):  # a teleprinter on its pedestal
    m.box('army2', (0, .02, -.05), (.56, .04, .5), .01, seg=1)
    m.box('army', (0, .36, -.08), (.46, .66, .38), .015)
    m.box('army', (0, .36, .115), (.38, .5, .015), .006, seg=1); louvres(m, 0, .25, .123, .26, .16, 5); pull(m, (.14, .45, .122), .08, 'chrome', vert=True, out=.018)
    # body
    m.extrude('dove', [(-.3, .69), (.3, .69), (.4, .72), (.4, .78), (.2, .84), (.14, .98), (.05, 1.03), (-.26, 1.03), (-.3, .98)], .62, bevel=.025, seg=3)
    m.box('army2', (0, .7, .03), (.64, .03, .66), .008, seg=1)
    with at(m, 0, .812, .3, rx=-(90 - 17)):
        m.box('crinkle', (0, 0, 0), (.5, .19, .01), .004, seg=1); m.decal('typekeys', (0, 0, .005), .46, .17, lift=.001)
    with at(m, 0, .91, .17, rx=-23):
        m.box('crinkle', (0, 0, 0), (.5, .11, .012), .005, seg=1); m.box('glass', (-.05, 0, .007), (.34, .08, .004), 0)
        for k in range(3): pilot(m, .16 + (k % 2) * .04, .02 - (k // 2) * .04, .006, ['lgreen', 'dimamber', 'signal'][k], .009)
    # platen and the paper rising from it
    m.box('void', (0, 1.03, -.08), (.46, .01, .12), 0)
    m.cyl('rubber', (-.24, 1.04, -.08), (.24, 1.04, -.08), .03, n=14)
    for s in (1, -1): m.cyl('bakelite', (s * .31, 1.0, -.08), (s * .35, 1.0, -.08), .03, n=12)
    path = spline([(0, 1.05, -.06), (0, 1.12, -.07), (0, 1.2, -.11), (0, 1.235, -.17), (0, 1.2, -.24), (0, 1.08, -.29), (0, .9, -.31)], 4)
    P = np.array([[(x, p[1], p[2]) for x in (-.19, 0, .19)] for p in path])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    uv = np.stack([np.tile([0, .5, 1], (len(path), 1)), np.repeat((1 - L / L[-1])[:, None], 3, 1)], -1)
    surf(m, 'decal', P, uv=uv, tile='doc2', two=True, smooth=80)
    # paper tape punch on the flank
    m.box('army', (-.33, .86, .0), (.05, .14, .24), .01, seg=1)
    with fine(m): m.box('manila', (-.357, .8, .1), (.002, .16, .025), 0, rot=(10, 0, 0))
    sweep(m, 'cable', spline([(.1, .7, -.28), (.15, .4, -.3), (.2, .05, -.3), (.3, .012, -.2)], 4), circle(.01, 6))


@model(lod=.04)
def redkey(m):  # the transmit key: a long red bar under a raised guard
    m.box('army2', (0, .03, 0), (.62, .06, .52), .01, seg=1)
    m.box('army', (0, .47, 0), (.56, .84, .46), .015)
    m.box('army', (0, .45, .235), (.44, .62, .015), .006, seg=1)
    m.decal('warn', (0, .58, .243), .16, .16); louvres(m, 0, .28, .243, .3, .16, 5); pull(m, (.17, .5, .243), .1, 'chrome', vert=True, out=.02)
    hinges(m, -.225, (.25, .65), .24)
    slab(m, 'crinkle', (0, .915, 0), .6, .5, .05, .03, .01)
    m.decal('hazard', (0, .94, .19), .5, .07, '+y', lift=.001)
    m.box('alu', (0, .948, .02), (.34, .016, .16), .006, seg=1); m.box('void', (0, .957, .02), (.28, .004, .1), 0)
    m.box('lred', (0, .975, .02), (.25, .04, .075), .012, seg=2)
    # guard thrown back on its hinge
    m.cyl('steel', (-.17, .965, -.09), (.17, .965, -.09), .012, n=8)
    with at(m, 0, .965, -.09, rx=-100):
        for s in (1, -1): m.box('mustard', (s * .17, .025, .1), (.015, .05, .2), .004, seg=1)
        m.box('mustard', (0, .05, .18), (.355, .012, .04), .004, seg=1); m.box('mustard', (0, .05, .03), (.355, .012, .05), .004, seg=1)
        m.decal('hazard', (0, .025, .2), .34, .05)
    for k in range(4):
        with at(m, -.23 + (k % 2) * .46, .94, -.02 + (k // 2) * .08 - .04, rx=-90): pilot(m, 0, 0, 0, ['lgreen', 'dimamber', 'dimamber', 'lgreen'][k], .012)
    with at(m, -.2, .94, -.17, rx=-90): toggle(m, 0, 0, 0); toggle(m, .06, 0, 0, -1)
    m.decal('meter', (.17, .94, -.17), .1, .09, '+y')


@model(lod=.04)
def groundcab(m):  # weatherproof grounding cabinet on the cliff
    m.rough(m.box('concrete', (0, .1, 0), (1.0, .2, .7), .03, seg=1), .006, .3)
    m.box('castiron', (0, .23, 0), (.84, .06, .54), .01, seg=1)
    bolts(m, 'steel', [(sx * .39, .26, sz * .24) for sx in (1, -1) for sz in (1, -1)], .015, (0, 1, 0))
    m.box('army', (0, .84, 0), (.78, 1.18, .48), .015)
    # rain hood
    m.extrude('army2', [(-.3, 1.42), (.34, 1.42), (.34, 1.44), (.28, 1.47), (-.26, 1.52), (-.3, 1.5)], .9, bevel=.01, seg=1)
    m.box('army', (0, .84, .25), (.7, 1.08, .025), .01, seg=1)
    hinges(m, -.36, (.45, 1.22), .255)
    m.box('crinkle', (.27, .86, .27), (.05, .16, .02), .006, seg=1); pull(m, (.27, .86, .28), .1, 'steel', vert=True, out=.03, r=.009)
    with fine(m): m.box('brass2', (.27, .74, .285), (.04, .045, .02), .005, seg=1); m.ring('steel', (.27, .77, .285), .014, .004, 'z', 10, 4)
    # inspection window with the earth-resistance meter
    m.box('crinkle', (-.05, 1.12, .265), (.3, .26, .015), .006, seg=1); m.decal('meter', (-.05, 1.12, .273), .26, .22, lift=.001)
    m.decal('warn', (-.05, .8, .263), .2, .2); m.decal('plate', (-.05, .62, .263), .18, .08)
    louvres(m, -.05, .43, .263, .4, .14, 5)
    for s in (1, -1): louvres(m, s * .391, 1.15, 0, .26, .2, 5, face='+x' if s > 0 else '-x')
    # conduit in, copper earth strap out to a driven rod
    pipe(m, 'zinc', [(-.39, .5, -.1), (-.46, .5, -.1), (-.46, .2, -.1)], .025, 10)
    for y in (.3, .4): m.cyl('castiron', (-.46, y, -.1), (-.46, y + .03, -.1), .033, n=10)
    m.box('porcelain', (.3, .36, .28), (.08, .1, .04), .01, seg=1)
    sweep(m, 'copper', spline([(.3, .36, .3), (.33, .3, .36), (.38, .22, .4), (.42, .05, .5), (.45, .015, .8), (.47, .02, 1.1), (.48, .08, 1.17)], 4), rect(.035, .006), up=(1, 0, 0))
    m.cyl('copper', (.48, 0, 1.18), (.48, .14, 1.18), .014, n=8); m.box('brass2', (.48, .08, 1.18), (.05, .04, .05), .006, seg=1)


@model(lod=.04)
def dewar(m):
    revolve(m, 'stainless', [(0, .12), (.2, .12), (.28, .16), (.32, .26), (.32, 1.08), (.29, 1.2), (.2, 1.3), (.11, 1.36), (.1, 1.5), (0, 1.5)], n=32, smooth=60)
    for y in (.4, .95): revolve(m, 'copper', [(.32, y - .02), (.335, y - .015), (.335, y + .015), (.32, y + .02)], n=32)
    revolve(m, 'steel', [(0, 1.48), (.15, 1.48), (.15, 1.52), (0, 1.52)], n=20); bolt_ring(m, 'dark', (0, 1.52, 0), .125, 8, .01)
    pipe(m, 'copper', [(0, 1.5, 0), (0, 1.9, 0), (.7, 1.9, 0)], .03, 10, bend=.12)
    for x in (.3, .6): m.cyl('brass2', (x, 1.9, 0), (x + .03, 1.9, 0), .05, n=12)
    pipe(m, 'copper', [(.08, 1.5, 0), (.08, 1.62, 0), (.2, 1.62, 0)], .015, 8)
    m.cyl('brass2', (.2, 1.62, 0), (.26, 1.62, 0), .03, n=8); m.cyl('steel', (.23, 1.62, 0), (.23, 1.62, .08), .008, n=6)
    m.ring('signal', (.23, 1.62, .08), .06, .009, 'z', 16, 5)
    for i in range(3): m.box('signal', (.23, 1.62, .08), (.12, .01, .01), 0, rot=(0, 0, i * 60))
    pipe(m, 'copper', [(-.08, 1.5, .03), (-.16, 1.6, .08)], .01, 6); gauge(m, -.17, 1.64, .07, .05)
    m.box('crinkle', (0, .68, .322), (.05, .36, .02), .005, seg=1); m.box('frost', (0, .64, .333), (.02, .24, .004), 0)
    for i in range(3):
        a = i / 3 * TAU; x, z = math.sin(a) * .24, math.cos(a) * .24
        m.cyl('dark', (x, 0, z), (x, .25, z), .025, n=8); m.cyl('dark', (x, 0, z), (x, .015, z), .05, n=10)
    m.ring('dark', (0, .1, 0), .24, .012, n=20, k=4)


@model(lod=.12)
def reactor(m):  # nanofilament reaction chamber: a sphere fed by many pipes
    C = 1.68; R = 1.36
    # the glowing hoops of the laboratory sit at radius 1.33, heights 1.04, 1.68 and 2.32
    def rad(y):
        q = (y - C) / 1.42; return 1.31 * max(0, 1 - abs(q) ** 3.2) ** (1 / 2.6)
    prof = [(0, .4)] + [(rad(y), y) for y in np.linspace(.42, 3.04, 26)] + [(0, 3.05)]
    revolve(m, 'stainless', prof, n=48, smooth=60)
    revolve(m, 'dark', [(0, 0), (1.5, 0), (1.5, .12), (1.42, .16), (1.42, .3), (1.3, .34), (0, .34)], n=48)
    for i in range(24): revolve(m, 'decal', [(1.505, .02), (1.505, .11)], n=2, arc=TAU / 24, a0=i * TAU / 24, tile='hazard')
    bolt_ring(m, 'steel', (0, .34, 0), 1.36, 24, .025)
    for i in range(6):  # cradling legs
        a = i / 6 * TAU + TAU / 12
        with at(m, ry=math.degrees(a)):
            m.extrude('slate', [(.7, .3), (1.25, .3), (1.25, .75), (1.1, .85), (.7, .55)], .12, bevel=.015, seg=1)
    for y in (1.04, 2.32):  # collars that carry the hoops
        r0 = rad(y) - .05
        revolve(m, 'steel', [(r0, y - .07), (1.31, y - .05), (1.325, y - .035), (1.325, y + .035), (1.31, y + .05), (r0, y + .07)], n=48)
    revolve(m, 'steel', [(1.28, 1.63), (1.325, 1.64), (1.325, 1.72), (1.28, 1.73)], n=48)
    for i in range(6):
        a = i / 6 * 360
        with at(m, ry=a):
            revolve(m, 'steel', [(.42, 1.15), (.4, 1.3), (.36, 1.33), (.36, 1.42), (.42, 1.42), (.42, 1.5), (.33, 1.51), (.31, 1.47)], (0, 1.6, 0), 28, (90, 0, 0), two=True)
            m.decal('core', (0, 1.6, 1.475), .64, .64, n=28, lift=0)
            bolt_ring(m, 'dark', (0, 1.6, 1.505), .375, 10, .02, 'z')
        with at(m, ry=a + 30):
            # main feed with flanges, and slimmer lines beside it
            pipe(m, 'copper', [(0, 2.8, .85), (0, 3.5, 1.0), (0, 3.5, 1.88), (0, 0, 1.88)], .055, 10, bend=.3, seg=5)
            for y in (.05, 1.2, 2.6): revolve(m, 'steel', [(.055, y), (.1, y), (.1, y + .05), (.055, y + .05)], (0, 0, 1.88), 12)
            revolve(m, 'steel', [(.06, -.1), (.11, -.1), (.11, .06), (.06, .08)], (0, 2.9, .88), 12, (16, 0, 0))
            pipe(m, 'stainless', [(.16, 2.15, 1.2), (.16, 2.15, 1.62), (.16, 0, 1.62)], .03, 8, bend=.12)
            pipe(m, 'cable', [(-.16, 1.2, 1.2), (-.16, 1.2, 1.6), (-.16, .2, 1.66), (-.2, .03, 1.75)], .025, 6, bend=.15)
            m.box('slate', (.16, 1.3, 1.62), (.12, .16, .12), .015, seg=1)
            with fine(m): m.box('dimcyan', (.16, 1.32, 1.682), (.06, .03, .005), 0)
            if i % 2 == 0:
                m.cyl('brass2', (0, 1.9, 1.88), (0, 1.9, 1.98), .02, n=6); gauge(m, 0, 1.98, 1.95, .07)
            # meridian ribs
            rib = [(0, y, rad(y) + .005) for y in np.linspace(.6, 2.95, 16)]
            sweep(m, 'steel', rib, rect(.05, .025, .006), up=(1, 0, 0))
    # injector column
    revolve(m, 'stainless', [(.5, 2.95), (.5, 3.05), (.36, 3.1), (.3, 3.15), (.3, 4.1), (.36, 4.12), (.36, 4.2), (0, 4.2)], n=28)
    bolt_ring(m, 'dark', (0, 3.05, 0), .45, 12, .02)
    for i in range(7):
        y = 3.3 + i * .11; revolve(m, 'copper', [(.3, y), (.37, y + .01), (.38, y + .04), (.37, y + .07), (.3, y + .08)], n=24)
    for i in range(4):
        a = i / 4 * TAU + .4; m.cyl('steel', (math.cos(a) * .42, 3.05, math.sin(a) * .42), (math.cos(a) * .42, 4.15, math.sin(a) * .42), .015, n=6)


# ---------------------------------------------------------------- radio telescopes
def reflector(m, R, depth, n=48, rings=10, ribs=16, hoops=(.3, .55, .8), lo=False, back='sheet'):
    f = R * R / (4 * depth); y = lambda r: r * r / (4 * f)
    a = np.linspace(0, TAU, n + 1); t = np.linspace(0, 1, rings + 1)
    A, T = np.meshgrid(a, t); X, Z = np.sin(A) * T * R, np.cos(A) * T * R; Y = y(T * R)
    P = np.stack([X, Y, Z], -1); uv = np.stack([.5 + X / R * .5, .5 - Z / R * .5], -1)
    surf(m, 'decal', P[::-1], uv=uv[::-1], tile='dishface', smooth=80)
    th = R * .012
    surf(m, back, np.stack([X, Y - th, Z], -1), smooth=80)
    revolve(m, back, [(R, depth - th * 2), (R * 1.008, depth - th), (R * 1.008, depth + th * .3), (R * .995, depth)], n=n, two=True)
    w = R * (.012 if lo else .007); k = 4 if lo else 5
    low = lambda t: y(R * t) - (R * .17 * (1 - t) ** 1.2 + R * .025)
    st = [.14, .3, .55, .8, .99] if not lo else [.15, .55, .98]
    pt = lambda a, t, yy: (math.sin(a) * R * t, yy, math.cos(a) * R * t)
    for i in range(ribs):
        a = i / ribs * TAU
        sweep(m, back, [pt(a, t, low(t)) for t in st], circle(w, k), caps=False)
        for t0, t1 in zip(st, st[1:]):
            m.cyl(back, pt(a, t0, low(t0)), pt(a, t1, y(R * t1) - th), w * .7, n=3 if lo else 4, cap=False)
            m.cyl(back, pt(a, t0, low(t0)), pt(a, t0, y(R * t0) - th), w * .7, n=3 if lo else 4, cap=False)
            if not lo: m.cyl(back, pt(a, t0, low(t0)), pt(a + TAU / ribs, t1, low(t1)), w * .5, n=3, cap=False)
    for t in hoops:
        m.ring(back, (0, low(t), 0), R * t, w, n=ribs * (1 if lo else 2), k=4)
    revolve(m, back, [(0, low(.14) - R * .02), (R * .16, low(.14) - R * .02), (R * .16, y(R * .16)), (0, 0)], n=16 if lo else 24)
    # quadrupod and feed
    F = f
    for i in range(4):
        a = i / 4 * TAU + TAU / 8; r0 = .68
        b, top = np.array(pt(a, r0, y(R * r0))), np.array(pt(a, .05, F + R * .06))
        m.cyl('sheet', b, top, R * (.011 if lo else .008), R * .006, 4 if lo else 6)
        if not lo:
            side = np.array([math.cos(a), 0, -math.sin(a)]) * R * .05
            for s in (1, -1): m.cyl('sheet', b + side * s, b + (top - b) * .5, R * .004, n=4, cap=False)
            m.box(back, b, (R * .04, R * .02, R * .04), 0)
    revolve(m, 'sheet', [(0, F + R * .1), (R * .06, F + R * .1), (R * .07, F + R * .04), (R * .07, F - R * .02), (R * .03, F - R * .04), (R * .045, F - R * .1), (0, F - R * .1)], n=10 if lo else 20)
    revolve(m, 'dark', [(R * .07, -R * .01), (R * .06, R * .1), (R * .04, R * .14), (R * .07, R * .22), (0, R * .2)], n=10 if lo else 20)
    return f


def truss(m, mat, a, b, w, n=6, r=.1, k=4):
    """A lattice girder of square section between two points."""
    a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.linalg.norm(d); d /= L
    u = np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); v = np.cross(d, u)
    C = [(u * i + v * j) * w / 2 for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    for c in C: m.cyl(mat, a + c, b + c, r, n=k, cap=False)
    for i in range(n):
        p, q = a + d * L * i / n, a + d * L * (i + 1) / n
        for j in range(4):
            c0, c1 = C[j], C[(j + 1) % 4]
            m.cyl(mat, p + (c0 if i % 2 else c1), q + (c1 if i % 2 else c0), r * .6, n=3, cap=False)


@model(ao=.5, lod=1.5)
def bigdish(m):
    R = 20; H = R * .95
    revolve(m, 'concrete', [(0, 0), (10, 0), (10, 1.6), (9.6, 2.4), (0, 2.4)], n=48)
    revolve(m, 'dark', [(8.2, 2.4), (8.2, 2.8), (8.7, 2.8), (8.7, 2.4)], n=48, two=True)
    # central king post house
    revolve(m, 'sheet', [(4.2, 2.4), (4.0, 7.5), (4.4, 7.6), (4.4, 8.2), (0, 8.2)], n=24)
    m.box('army2', (0, 3.6, 4.12), (1.4, 2.4, .3), .05, seg=1)
    for i in range(6):
        with at(m, ry=30 + i * 60): m.box('glass', (0, 6, 4.05), (1.6, .9, .2), 0)
    # alidade: a turntable on bogies carrying two A-frames
    for i in range(8):
        with at(m, ry=i * 45 + 22.5):
            m.box('army2', (0, 3.3, 8.45), (2.6, 1.0, 1.2), .1, seg=1)
            rod(m, 'sheet2', (0, 3.6, 8.2), (0, 8.0, 3.8), .7, .7)
    for s in (1, -1):
        x = s * 6.2
        m.box('sheet2', (x, 4.2, 0), (1.6, 1.4, 13), .1, seg=1)
        for z in (1, -1):
            truss(m, 'sheet', (x, 4.6, z * 5.8), (x, H - 1, z * .6), 1.5, 7, .16)
            m.box('army2', (x, 3.2, z * 5.6), (1.8, 1.0, 2.4), .1, seg=1)
        for h, zz in ((9, 4.2), (13.5, 2.6)): rod(m, 'sheet', (x, h, -zz), (x, h, zz), .6, .6)
        rod(m, 'sheet', (x, 4.8, -5), (x, 9, 4), .35); rod(m, 'sheet', (x, 9, -4), (x, 13.5, 2.5), .35)
        m.box('sheet', (x, H, 0), (2.2, 2.6, 3.0), .2, seg=1); m.cyl('dark', (x - 1.3, H, 0), (x + 1.3, H, 0), 1.0, n=16)
        # stair flights up the frame
        with fine(m):
            for i in range(5):
                y0 = 5 + i * 2.6; d = 1 if i % 2 else -1
                rod(m, 'mustard', (x + s * 1.3, y0, -2 * d), (x + s * 1.3, y0 + 2.6, 2 * d), .9, .12)
                m.box('mustard', (x + s * 1.3, y0 + 2.6, 2.4 * d), (1.0, .12, 1.0), 0)
    m.box('sheet2', (0, 8.6, 0), (13.5, 1.2, 5), .1, seg=1)
    m.box('sheet', (0, 10.4, -4.2), (6, 2.6, 3.5), .1, seg=1)
    for i in range(4): m.box('glass', (-2.1 + i * 1.4, 10.7, -5.96), (1, .8, .05), 0)
    with fine(m):
        for z in (-2.5, 2.5):
            m.cyl('mustard', (-6.5, 10.3, z), (6.5, 10.3, z), .05, n=4)
            for x in range(-6, 7, 2): m.cyl('mustard', (x, 9.2, z), (x, 10.3, z), .05, n=4)
    m.part('dish', (0, H, 0))
    m.cyl('dark', (-6, H, 0), (6, H, 0), .8, n=16)
    with at(m, 0, H, 0, rx=40):
        with at(m, 0, R * .12 + 1.5, 0):
            reflector(m, R, R * .32, 64, 12, 24, (.3, .55, .8))
            # elevation wheel and counterweight
            arc = [(0, -1.5 - 9 * math.cos(t) - 2.4, 9 * math.sin(t)) for t in np.linspace(-1.3, 1.0, 16)]
            for s in (1, -1):
                sweep(m, 'sheet2', [(s * 1.5, p[1], p[2]) for p in arc], rect(.5, .8))
                for p in arc[::3]: rod(m, 'sheet2', (s * 1.5, -3.9, 0), (s * 1.5, p[1], p[2]), .4)
            m.box('sheet', (0, -5.5, 0), (6, 4, 6), .15, seg=1)
            m.box('concrete', (0, -9.6, -5.5), (5, 3, 3), .1, seg=1)
            m.box('army2', (0, -11.5, -5.5), (5.4, .8, 3.4), .1, seg=1)
            for s in (1, -1): rod(m, 'sheet2', (s * 2, -7, -2), (s * 2, -9, -5), .6)
            m.ball('lred', (0, R * R / (4 * R * .32) + R * .1 + .3, 0), .3, 8)
    m.part('body')


@model(ao=.4, lod=.3)
def midish(m):  # one of the twenty-eight nine-metre dishes at Miyun
    R = 4.5; H = R * .95
    revolve(m, 'concrete', [(0, 0), (1.5, 0), (1.5, .4), (1.4, .5), (0, .5)], n=16)
    revolve(m, 'sheet', [(.75, .5), (.7, .7), (.5, .9), (.42, 2.6), (.6, 2.7), (.6, 3.0), (0, 3.0)], n=14)
    m.box('sheet2', (0, 1.4, .47), (.4, .9, .1), 0)
    m.box('sheet', (0, 3.1, 0), (2.9, .35, .8), .05, seg=1)
    for s in (1, -1):
        m.box('sheet', (s * 1.3, 3.7, 0), (.3, 1.3, .7), .04, taper=(1, .6), seg=1)
        m.cyl('dark', (s * 1.1, H, 0), (s * 1.5, H, 0), .25, n=10)
    with fine(m):
        for i in range(8): m.box('dark', (0, .8 + i * .28, -.62), (.4, .03, .03), 0)
        for s in (1, -1): m.box('dark', (s * .2, 1.8, -.62), (.03, 2.4, .03), 0)
    m.part('dish', (0, H, 0)); m.cyl('dark', (-1.3, H, 0), (1.3, H, 0), .15, n=8)
    with at(m, 0, H, 0, rx=40):
        with at(m, 0, R * .12 + .3, 0):
            reflector(m, R, R * .32, 28, 6, 12, (.55,), lo=True)
            m.box('sheet', (0, -1.1, 0), (2.3, .5, .6), 0)
            for s in (1, -1): rod(m, 'sheet2', (s * .5, -.8, 0), (s * .5, -1.9, -.9), .15); m.box('dark', (s * .5, -2.0, -1.0), (.5, .5, .6), 0)
    m.part('body')


@model(lod=.05)
def console(m):
    m.extrude('slate', [(-.4, .06), (.26, .06), (.26, .72), (.45, .84), (.45, .9), (.1, 1.1), (-.1, 1.58), (-.14, 1.6), (-.4, 1.6)], 1.6, bevel=.02)
    m.box('trim', (0, .04, -.08), (1.5, .08, .6), 0)
    for s in (1, -1):
        m.extrude('putty', [(-.41, .05), (.28, .05), (.28, .71), (.47, .83), (.47, .91), (.12, 1.12), (-.08, 1.6), (-.13, 1.62), (-.41, 1.62)], .03, (s * .8, 0, 0), bevel=.008, seg=1)
        m.box('slate', (s * .39, .4, .265), (.72, .56, .015), .006, seg=1); louvres(m, s * .39, .3, .273, .5, .2, 6, 'slate')
    with at(m, 0, 1.34, 0, rx=-math.degrees(math.atan2(.2, .48))):
        for i, t in ((-1, 'screen2'), (0, 'screen0'), (1, 'screen1')):
            m.box('trim', (i * .51, 0, .012), (.48, .4, .03), .01, seg=1); m.decal(t, (i * .51, 0, .027), .44, .35)
    with at(m, 0, 1.0, .275, rx=-(90 - math.degrees(math.atan2(.2, .35)))):
        m.box('crinkle', (0, 0, .004), (1.5, .36, .012), .004, seg=1)
        m.decal('keyboard', (0, -.07, .01), .6, .16); m.decal('keys', (0, .1, .01), .7, .14)
        for s in (1, -1):
            m.decal('screen2', (s * .56, .04, .01), .3, .2)
            for k in range(4): pilot(m, s * .56 - .1 + k * .066, -.12, .01, ['lgreen', 'dimamber', 'dimred', 'lgreen'][k], .014)


@model(lod=.1)
def tank(m):
    revolve(m, 'stainless', [(0, .3), (.8, .3), (1.02, .4), (1.1, .6), (1.1, 3.2), (1.02, 3.5), (.8, 3.78), (.45, 3.95), (.2, 4.0), (0, 4.0)], n=40, smooth=60)
    revolve(m, 'slate', [(1.0, 0), (1.0, .45)], n=32, two=True); revolve(m, 'dark', [(1.12, 0), (1.12, .06), (1.0, .06)], n=32)
    for y in (1.0, 2.0, 3.0): revolve(m, 'steel', [(1.1, y - .04), (1.13, y - .03), (1.13, y + .03), (1.1, y + .04)], n=40)
    revolve(m, 'steel', [(.2, 3.98), (.3, 3.98), (.3, 4.06), (.12, 4.06)], n=16)
    pipe(m, 'copper', [(0, 4.0, 0), (0, 4.6, 0), (1.58, 4.6, 0), (1.58, 0, 0)], .09, 12, bend=.35, seg=5)
    for y in (.1, 1.5, 3.2): revolve(m, 'steel', [(.09, y), (.15, y), (.15, y + .07), (.09, y + .07)], (1.58, 0, 0), 14)
    for y in (1.5, 3.0): rod(m, 'dark', (1.1, y + .2, 0), (1.55, y + .2, 0), .06)
    m.box('steel', (0, 2.5, 1.1), (.34, .8, .1), .03); m.box('cool', (0, 2.5, 1.152), (.16, .6, .01), 0)
    revolve(m, 'steel', [(.3, 1.0), (.28, 1.2), (.34, 1.2), (.34, 1.27), (0, 1.3)], (0, 1.5, 0), 24, (90, 0, 0)); bolt_ring(m, 'dark', (0, 1.5, 1.27), .3, 12, .02, 'z')
    with at(m, ry=-50):
        for s in (1, -1): m.cyl('mustard', (s * .2, 0, 1.25), (s * .2, 3.6, 1.25), .02, n=6)
        with fine(m):
            for i in range(12): m.cyl('mustard', (-.2, .3 + i * .28, 1.25), (.2, .3 + i * .28, 1.25), .015, n=5)
    with at(m, ry=40): gauge(m, 0, 1.6, 1.12, .1); m.decal('warn', (0, 2.5, 1.105), .3, .3)
