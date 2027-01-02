"""blender -b -P arms.py -- [-p] [names]   Weapons and hand-held relics. Grip at origin, business end +Z, top +Y."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

REG = {}
def reg(f): REG[f.__name__] = f; return f


def blade(m, z0, L, w, t, mat, curve=0.0, n=10, tip=0.15, belly=0.0):
    rings = []
    for i in range(n + 1):
        u = i / n; z = z0 + L * u; y = curve * u * u
        ww = w * (1 + belly * math.sin(u * math.pi)) * (1 if u < 1 - tip else max(0.02, (1 - u) / tip))
        tt = t * (1 - 0.5 * u)
        rings.append([(0, y + ww, z), (tt, y + ww * .3, z), (tt, y - ww * .3, z), (0, y - ww, z), (-tt, y - ww * .3, z), (-tt, y + ww * .3, z)])
    m.loft(rings, mat, smooth=20)


def grip(m, z0, z1, r, mat=LEATH, wrap=GOLD):
    m.cyl((0, 0, z0), (0, 0, z1), r, r * .95, mat, 10)
    for i in range(6):
        z = z0 + (z1 - z0) * (i + .5) / 6
        with m.at(0, 0, z, rx=90): m.torus((0, 0, 0), r, r * .16, wrap, 10, 4)


@reg
def sword(m):
    """The blade of coherent light blessed by the Provost of Inx."""
    m.ao = .5
    grip(m, -.1, .09, .017)
    m.ball((0, 0, -.12), (.026, .026, .03), GOLD, 10, 6)
    m.box((0, 0, .11), (.04, .2, .035), GOLD, b=.008)
    for s in (-1, 1):
        m.tube([(0, s * .09, .11), (0, s * .14, .13), (0, s * .16, .18)], [.016, .012, .004], GOLD, 6)
    m.box((0, 0, .15), (.03, .06, .06), STEEL, b=.006)
    blade(m, .17, .85, .026, .007, glow('#9fd8ff', .9))
    blade(m, .17, .8, .012, .009, glow('#e8f6ff', 1))
    m.marks = {'tip': [0, 0, 1.02], 'base': [0, 0, .17]}


@reg
def barbarisater(m):
    """Carthean power sabre: long, curved, single edged."""
    m.ao = .5
    grip(m, -.16, .1, .017, LEATHB, STEEL)
    m.cyl((0, 0, -.16), (0, 0, -.2), .02, .012, STEEL, 10)
    with m.at(0, 0, .11, rx=90): m.lathe([(0, -.01), (.06, -.008), (.065, 0), (.06, .008), (0, .01)], STEEL, 16)
    m.tube([(0, -.05, .11), (0, -.07, .0), (0, -.05, -.12), (0, -.015, -.18)], .006, STEEL, 6)
    blade(m, .12, 1.0, .024, .006, CHROME, curve=.11, n=14, tip=.2, belly=.25)
    pts = [(0, .11 * (u := i / 12) ** 2 - .02, .14 + .9 * u) for i in range(13)]
    m.tube(pts, .004, glow('#7fc8ff', 1), 4)
    for i in range(7):
        u = .08 + i * .1; m.box((0, .11 * u * u, .14 + .9 * u), (.014, .012, .02), glow('#7fc8ff', .8), b=0)
    m.marks = {'tip': [0, .11, 1.12], 'base': [0, 0, .14]}


@reg
def sabre(m):
    m.ao = .5
    grip(m, -.09, .08, .016, LEATH, BRASS)
    m.ball((0, 0, -.1), .022, BRASS, 8, 5)
    m.box((0, 0, .1), (.03, .16, .025), BRASS, b=.005)
    blade(m, .11, .8, .024, .006, STEEL, curve=.05)
    m.marks = {'tip': [0, .05, .9], 'base': [0, 0, .12]}


@reg
def greatsword(m):
    m.ao = .5
    grip(m, -.2, .12, .022, LEATHB, GOLD)
    m.ball((0, 0, -.23), .035, GOLD, 8, 6)
    m.prism([(-.03, -.04), (.03, -.04), (.03, .04), (-.03, .04)], .05, GOLD, z=.15)
    for s in (-1, 1):
        m.tube([(0, 0, .15), (0, s * .12, .16), (0, s * .2, .24)], [.03, .022, .005], GOLD, 6)
    blade(m, .17, 1.15, .05, .012, M('#2a2630', .3, 1, 'metal'), tip=.2)
    blade(m, .2, 1.0, .012, .014, TINTG)
    m.marks = {'tip': [0, 0, 1.3], 'base': [0, 0, .2]}


@reg
def knife(m):
    m.ao = .5
    grip(m, -.06, .06, .014, LEATHB, IRON)
    m.box((0, 0, .07), (.025, .08, .015), IRON, b=.003)
    blade(m, .08, .32, .02, .005, STEEL, tip=.4, n=5)
    m.marks = {'tip': [0, 0, .4], 'base': [0, 0, .08]}


@reg
def axe(m):
    m.ao = .5
    m.cyl((0, 0, -.15), (0, 0, .6), .018, .02, WOODL, 8)
    m.side([(.48, 0), (.46, -.1), (.42, -.2), (.62, -.2), (.6, -.1), (.58, 0)], .02, IRON, b=.004)
    m.side([(.5, 0), (.53, .12), (.56, 0)], .025, IRON)
    m.box((0, 0, .53), (.05, .06, .12), IRON, b=.01)
    m.marks = {'tip': [0, -.15, .55], 'base': [0, 0, .2]}


@reg
def club(m):
    m.ao = .5
    m.cyl((0, 0, -.12), (0, 0, .6), .018, .04, IRON, 8)
    for i in range(8):
        a = i * 2.4; z = .35 + i * .03
        m.spike((0, 0, z), (math.cos(a) * .09, math.sin(a) * .09, z), .015, STEEL, 4)
    m.marks = {'tip': [0, 0, .6], 'base': [0, 0, .2]}


@reg
def hammer(m):
    m.ao = .5
    grip(m, -.25, .2, .022, LEATH, GOLD)
    m.cyl((0, 0, .2), (0, 0, .85), .02, .022, DARK, 10)
    m.ball((0, 0, -.28), .035, GOLD, 8, 6)
    m.box((0, 0, .92), (.16, .34, .18), IRON, b=.02)
    for s in (-1, 1):
        m.box((0, s * .18, .92), (.19, .05, .21), GOLD, b=.012)
        m.box((0, s * .1, .92), (.17, .02, .19), TINTG, b=0)
    with m.at(.085, 0, .92, ry=90): m.rosette((0, 0, 0), .14, GOLD)
    m.spike((0, 0, 1.0), (0, 0, 1.15), .03, GOLD)
    m.marks = {'tip': [0, 0, .95], 'base': [0, 0, .5]}


@reg
def staff(m):
    """Bure's runestaff, crowned with a psyber-skull. Held a third of the way up."""
    m.ao = .3
    m.cyl((0, 0, -.9), (0, 0, .75), .018, .022, M('#3b3f46', .35, 1, 'metal'), 10)
    for i in range(9):
        z = -.8 + i * .18
        with m.at(0, 0, z, rx=90): m.torus((0, 0, 0), .022, .006, GOLD if i % 3 == 0 else STEEL, 10, 4)
        m.box((0, .021, z + .09), (.008, .006, .06), glow('#8fd0ff', .9), b=0)
    m.spike((0, 0, -.9), (0, 0, -1.0), .02, STEEL)
    m.cyl((0, 0, .72), (0, 0, .8), .025, .05, GOLD, 10)
    with m.at(0, 0, .9, rx=90, ry=180):
        m.skull((0, 0, 0), .13, M('#b8b0a0', .35, .8, 'metal'))
        for s in (-1, 1): m.ball((s * .022, -.003, .052), .012, glow('#8fd0ff', 1), 6, 4)
    with m.at(0, 0, .9, rz=90): m.torus((0, 0, 0), .12, .008, GOLD, 20, 5)
    for i in range(8):
        a = i / 8 * TAU; m.spike((0, math.cos(a) * .12, .9 + math.sin(a) * .12), (0, math.cos(a) * .17, .9 + math.sin(a) * .17), .01, GOLD, 4)
    m.marks = {'tip': [0, 0, .92], 'base': [0, 0, .3]}


def pistol_grip(m, mat=LEATH):
    m.side([(-.035, .04), (.02, .04), (.0, -.09), (-.06, -.09)], .032, mat, b=.006)
    m.tube([(0, .03, .07), (0, -.01, .065), (0, -.015, .01)], .005, IRON, 5)


@reg
def bolter(m):
    """Bolt pistol with gilded furniture."""
    m.ao = .6
    pistol_grip(m, M('#cfc4a8', .4, 0, 'bone'))
    m.box((0, .075, .07), (.045, .075, .26), DARK, b=.008)
    m.box((0, .118, .06), (.03, .015, .2), GOLD, b=.004)
    m.cyl((0, .085, .19), (0, .085, .25), .024, .026, STEEL, 10)
    m.cyl((0, .085, .245), (0, .085, .252), .015, .015, RUBBER, 8)
    m.side([(.09, .04), (.15, .04), (.17, -.07), (.12, -.08)], .03, IRON, b=.005)
    for s in (-1, 1):
        with m.at(s * .024, .075, .06, ry=90 * s): m.aquila((0, 0, 0), .05, GOLD, .1)
    m.marks = {'tip': [0, .085, .26]}


@reg
def pistol(m):
    m.ao = .6
    pistol_grip(m, RUBBER)
    m.box((0, .065, .06), (.034, .05, .22), IRON, b=.006)
    m.cyl((0, .07, .16), (0, .07, .22), .014, .014, DARK, 8)
    m.box((0, .065, .1), (.038, .015, .06), TINTG, b=0)
    m.marks = {'tip': [0, .07, .23]}


@reg
def rifle(m):
    m.ao = .4
    pistol_grip(m, RUBBER)
    m.box((0, .07, .15), (.05, .09, .5), DARK, b=.01)
    m.side([(-.08, .1), (-.1, .02), (-.38, -.04), (-.38, .1)], .045, WOOD, b=.01)
    m.cyl((0, .08, .4), (0, .08, .72), .016, .014, IRON, 8)
    for i in range(5): m.cyl((0, .08, .42 + i * .04), (0, .08, .435 + i * .04), .026, .026, BRASS, 8)
    m.box((0, -.03, .2), (.035, .13, .07), IRON, b=.006)
    m.cyl((0, .15, .05), (0, .15, .25), .018, .022, DARK, 8)
    m.marks = {'tip': [0, .08, .73]}


@reg
def heavy(m):
    m.ao = .4
    pistol_grip(m, RUBBER)
    m.box((0, .06, .15), (.11, .14, .55), IRON, b=.015)
    for i in range(4):
        a = i * TAU / 4; m.cyl((math.cos(a) * .035, .07 + math.sin(a) * .035, .4), (math.cos(a) * .035, .07 + math.sin(a) * .035, .85), .016, .016, DARK, 6)
    m.cyl((0, .07, .75), (0, .07, .78), .065, .065, BRASS, 10)
    with m.at(.1, -.05, .15, rz=90): m.cyl((0, -.05, 0), (0, .05, 0), .1, .1, paint('#4a4a30'), 12)
    m.box((0, .06, -.2), (.07, .1, .2), DARK, b=.01)
    m.marks = {'tip': [0, .07, .86]}


@reg
def tome(m):
    """The Malus Codicium."""
    cov = M('#3a1a16', .55, 0, 'leather')
    m.box((0, 0, 0), (.2, .27, .06), cov, b=.008)
    m.box((.008, 0, 0), (.19, .25, .045), M('#b8a47a', .9), b=.002)
    m.box((0, 0, .031), (.19, .26, .006), cov, b=.002)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box((sx * .085, sy * .12, 0), (.04, .04, .068), BRASS, b=.005)
    with m.at(0, 0, .036, rx=90): m.torus((0, 0, 0), .05, .006, glow('#c060ff', 1), 16, 4)
    m.ball((0, 0, .036), (.02, .02, .008), glow('#e0a0ff', 1), 8, 4)


@reg
def rosette(m):
    m.rosette((0, 0, 0), .3, GOLD, .12)
    with m.at(rx=90): m.torus((0, 0, 0), .2, .012, GOLD, 32, 6)
    for i in range(16):
        a = i / 16 * TAU; L = .3 if i % 2 else .25
        m.spike((math.cos(a) * .2, math.sin(a) * .2, 0), (math.cos(a) * L, math.sin(a) * L, 0), .015, GOLD, 4)


run(REG, 'arms.bin')
