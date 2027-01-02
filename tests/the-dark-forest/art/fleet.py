"""Warships, small craft, stations and wreckage, modelled in Blender.
  blender -b --python fleet.py -- [fleet|craft ...] [preview]
Warships are built about 40 units long; the game scales them up."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

CHROME, PALE, SLATE, BLUE = '#d8dce2', '#c4c8ce', '#5a626c', '#70b0ff'


def nozzle(m, z, r, L, seg=16, col='#80b8ff', x=0, y=0):
    """A fusion bell opening toward -z, its mouth at z."""
    with m((x, y, z), (90, 0, 0)):
        m.lathe([(r, 0), (r * 0.92, L * 0.3), (r * 0.7, L * 0.7), (r * 0.55, L)], (0, 0, 0), 'steel', '#6a7078', seg)
        m.lathe([(r * 0.5, L * 0.8), (r * 0.62, L * 0.6), (r * 0.85, L * 0.28), (r * 0.97, 0)], (0, 0, 0), 'steel', '#3a3e44', seg)
        m.cyl((0, L * 0.75, 0), r * 0.56, 0.02, 'glow', col, seg)
        m.cyl((0, L * 0.35, 0), r * 0.3, L * 0.4, 'glow', col, 8, r2=r * 0.5)
    m.mark('eng' if not x and not y else f'eng{len(m.marks)}', (x, y, z))


def zcyl(m, z0, z1, r, r2=None, mat='hull', col=PALE, seg=16, x=0, y=0):
    m.cyl((x, y, z0), r, z1 - z0, mat, col, seg, r2=r2, rot=(90, 0, 0))


def zlathe(m, prof, mat='hull', col=PALE, seg=20, x=0, y=0):
    m.lathe(prof, (x, y, 0), mat, col, seg, (90, 0, 0))


def zring(m, z, r, t, mat='steel', col=STEEL, n=32, seg=6):
    ring(m, (0, 0, z), r, t, mat, col, n, seg, (90, 0, 0))


def radiators(m, z0, z1, r0, r1, n=4, col='#3a3e46', off=45):
    for i in range(n):
        with m(rot=(0, 0, off + i * 360 / n)):
            wing(m, [(r0, z0), (r1, z0 + (z1 - z0) * 0.2), (r1, z1 - (z1 - z0) * 0.3), (r0, z1)], 0.12, 'metal', col)
            m.box(((r0 + r1) / 2, 0, (z0 + z1) / 2), (r1 - r0, 0.16, 0.15), 'glow', '#803018')


def natural(m, hi=True):
    """Natural Selection: a great mirrored disc carried ahead of a towering drive."""
    r = np.random.default_rng(11); S = 40 if hi else 12
    # the disc, standing across the line of flight
    prof = [(0, 4.0), (4, 4.2), (9, 5.2), (12.5, 6.6), (13, 7.0), (12.5, 7.4), (9, 8.8), (4, 9.8), (0, 10.0)]
    if not hi: prof = [(0, 4.0), (8, 5.0), (13, 7.0), (8, 9.0), (0, 10.0)]
    zlathe(m, prof, 'chrome', CHROME, S)
    zcyl(m, 6.75, 7.25, 13.1, mat='hull', col=SLATE, seg=S)
    zcyl(m, 6.93, 7.07, 13.16, mat='glow', col='#c8a060', seg=S)
    # prow
    zlathe(m, [(3.2, 9.6), (2.6, 12), (1.4, 15), (0.3, 19), (0, 20)], 'chrome', CHROME, S // 2)
    # spine and drive
    zlathe(m, [(3.4, -14), (3.6, -10), (2.6, -6), (1.8, -2), (1.8, 1), (3.0, 4.4)], 'hull', PALE, S // 2)
    if hi:
        nozzle(m, -20, 4.6, 6.5, 24)
        for z in (-13, -11.5, -10): zring(m, z, 3.75, 0.25, 'steel', '#8a9098', 28)
        for z in (-4, -2.5, -1, 0.5): zring(m, z, 2.3, 0.3, 'hull', SLATE, 20)
        for i in range(12):
            with m(rot=(0, 0, i * 30)):
                m.tube([(4, 0, 9.75), (9, 0, 8.85), (12.6, 0, 7.45)], 0.07, 'hull', SLATE, 4, caps=False)
                m.tube([(4, 0, 4.15), (9, 0, 5.15), (12.6, 0, 6.55)], 0.07, 'hull', SLATE, 4, caps=False)
                m.box((13.3, 0, 7), (0.6, 1.6, 1.0), 'hull', PALE, 0.08)
                if i % 3 == 0: m.tube([(13.5, 0, 7), (13.5, 0, 11)], [0.12, 0.04], 'steel', STEEL, 4)
        zring(m, 8.9, 8.8, 0.12, 'glow', '#406890', 40, 4)
        radiators(m, -12, -4, 2.8, 7.5)
        for i in range(4):
            with m(rot=(0, 0, i * 90)):
                truss(m, (2.2, 0, -6), (8, 0, 5.2), 0.7, 6, 0.08)
                zlathe(m, [(0.2, -8), (1.1, -7), (1.1, -3), (0.2, -2)], 'chrome', '#b8bec6', 12, 3.6)
        m.box((0, -2.2, 1.5), (2.4, 1.2, 3), 'hull', SLATE, 0.1); m.box((0, -2.82, 1.5), (1.6, 0.05, 2.2), 'glow', '#c09050')
        m.mark('hangar', (0, -3, 1.5))
        greebles(m, r, 30, (-2.6, 2.6), (-2.6, 2.6), (-13, -7), (0.5, 1.2), cols=(SLATE, PALE, MID))
    else:
        zlathe(m, [(4.6, -20), (3.4, -14)], 'steel', '#6a7078', 8); zcyl(m, -19.5, -19.4, 4.3, mat='glow', col='#80b8ff', seg=8)
        for i in range(2): m.box((0, 0, -8), (14, 0.3, 7), 'metal', '#3a3e46', rot=(0, 0, 45 + i * 90))
    m.bake = dict(ground=False, rays=6 if hi else 3)


def quantum(m, hi=True):
    """A long armoured hull of the Asian Fleet, with a spherical command core amidships."""
    r = np.random.default_rng(5)
    secs = [(-15, 3.2, 2.6, 0), (-9, 3.8, 3.0, 0), (-2, 3.0, 2.4, 0), (8, 2.4, 1.8, 0), (15, 1.4, 1.0, -.2), (20, .3, .25, -.4)]
    loft(m, secs if hi else [secs[0], secs[1], secs[3], secs[5]], 'hull', '#aab2bc', 8 if hi else 6, 4, False)
    m.ball((0, 0.4, 1), 4.4, 'chrome', '#c8ccd4', 28 if hi else 10)
    if hi:
        nozzle(m, -20, 3.0, 5.5, 20)
        for s in (-1, 1):
            nozzle(m, -18.5, 1.6, 4, 14, x=s * 4.6)
            loft(m, [(-15, 1.5, 1.5, 0), (-8, 1.7, 1.6, 0), (-3, 0.6, 0.6, 0)], 'hull', '#8c949e', 8, 3, False, at=(s * 4.6, 0, 0))
            m.box((s * 3.1, 0.3, -4), (0.15, 0.2, 14), 'glow', '#5078a8')
            for k in range(6): m.box((s * 2.6 - s * k * 0.12, -0.6, 6 + k * 1.4), (0.3, 0.5, 0.9), 'hull', SLATE, 0.05)
            m.tube([(s * 1.6, -1.2, 6), (s * 1.4, -1.1, 22)], [0.25, 0.12], 'steel', STEEL, 6)
            wing(m, [(s * 3, -6), (s * 9, -11), (s * 9, -13), (s * 3, -13)], 0.3, 'hull', '#8c949e', bev=0.08)
            m.box((s * 9, 0, -12), (0.4, 0.5, 3), 'hull', SLATE); m.box((s * 9, 0, -10.4), (0.3, 0.3, 0.2), 'glow', '#ff3020' if s > 0 else '#20ff60')
        ring(m, (0, 0.4, 1), 4.6, 0.25, 'hull', SLATE, 32); ring(m, (0, 0.4, 1), 4.9, 0.08, 'glow', '#c8a060', 32, 4)
        m.box((0, 3.4, -9), (2.4, 1.4, 6), 'hull', '#9aa2ac', 0.15, taper=(0.7, 0.8)); m.box((0, 4.6, -10), (1.2, 1.2, 2.4), 'hull', PALE, 0.1)
        m.box((0, 4.7, -8.78), (1.0, 0.2, 0.05), 'glow', '#a0d0ff')
        antenna(m, (0.3, 5.2, -10.5), 3.5, 0.08); antenna(m, (-0.3, 5.2, -9.5), 2.2, 0.07)
        for k in range(4):
            z = 7 + k * 2.6; y = 1.9 - k * 0.22
            m.cyl((0, y - 0.2, z), 0.7, 0.5, 'hull', SLATE, 10, r2=0.5); m.tube([(0, y + 0.15, z), (0, y + 0.2, z + 2)], 0.1, 'steel', STEEL, 5)
        for k in range(8): m.box((0, 0, -14 + k * 1.2), (7.9 - k * 0.12, 0.3, 0.3), 'metal', DARK)
        greebles(m, r, 50, (-2.2, 2.2), (-3.2, -2.2), (-14, 6), (0.4, 1.1), cols=(SLATE, MID, DARK))
        greebles(m, r, 20, (-2.4, 2.4), (2.6, 3.1), (-14, -5), (0.3, 0.7), cols=(SLATE, MID))
    else:
        zcyl(m, -19, -15, 3.2, 2.6, 'steel', '#6a7078', 6); zcyl(m, -19.1, -19, 2.8, mat='glow', col='#80b8ff', seg=6)
        m.box((0, 0, -10), (18, 0.5, 5), 'hull', '#8c949e'); m.box((0, 3.5, -9), (2, 2, 6), 'hull', '#9aa2ac')
    m.bake = dict(ground=False, rays=6 if hi else 3)


def bronze(m, hi=True):
    """A warship of another fleet: twin spines around a stack of habitat rings."""
    r = np.random.default_rng(9); S = 32 if hi else 10; C = '#b8a890'
    zcyl(m, -14, 16, 1.4, mat='hull', col=SLATE, seg=S // 2)
    zlathe(m, [(1.4, 12), (2.4, 13), (1.6, 17), (0, 21)], 'hull', C, S // 2)
    for z in (-2, 3, 8):
        if hi:
            zring(m, z, 6, 0.9, 'hull', C, 36, 8); zring(m, z + 0.9, 6, 0.1, 'glow', '#d0a060', 36, 4)
            for i in range(4):
                with m(rot=(0, 0, i * 90 + z * 10)): m.tube([(1.2, 0, z), (5.4, 0, z)], 0.35, 'steel', STEEL, 6)
        else: zcyl(m, z - 0.8, z + 0.8, 6.5, mat='hull', col=C, seg=S)
    for s in (-1, 1):
        loft(m, [(-16, 1.6, 1.8, 0), (-8, 1.8, 2.0, 0), (12, 1.0, 1.2, 0), (17, .3, .4, 0)] if hi else [(-16, 1.7, 1.9, 0), (12, 1.0, 1.2, 0), (17, .3, .4, 0)], 'hull', C, 6, 4, False, at=(s * 8.5, 0, 0))
        m.box((s * 5, 0, -11), (7, 1.2, 4), 'hull', '#9a8c78', 0.1 if hi else 0)
        if hi:
            nozzle(m, -20, 2.0, 4.5, 16, x=s * 8.5)
            m.box((s * 8.5, 1.9, -6), (0.3, 0.15, 12), 'glow', '#c08040')
            greebles(m, r, 16, (s * 8.5 - 1, s * 8.5 + 1), (-2.2, -1.6), (-14, 4), (0.4, 0.9), cols=(SLATE, MID))
            for k in range(5): m.box((s * 8.5, 0, -13 + k * 5), (3.8 - k * 0.25, 4.2 - k * 0.25, 0.3), 'metal', DARK)
            fin(m, [(-15, 1.5), (-15, 5), (-13, 5), (-9, 1.5)], 0.3, 'hull', '#9a8c78', at=(s * 8.5, 0, 0))
        else: zcyl(m, -19, -16, 2.0, 1.6, 'glow', '#80b8ff', 6, x=s * 8.5)
    if hi:
        nozzle(m, -19, 2.4, 5.5, 18); radiators(m, -13, -6, 1.4, 6, 2, off=90)
    else: zcyl(m, -18, -14, 2.4, 1.6, 'glow', '#80b8ff', 6)
    m.bake = dict(ground=False, rays=6 if hi else 3)


@model('fleet')
def warship1(m): natural(m)
@model('fleet')
def warship2(m): quantum(m)
@model('fleet')
def warship3(m): bronze(m)
@model('fleet')
def far1(m): natural(m, False)
@model('fleet')
def far2(m): quantum(m, False)
@model('fleet')
def far3(m): bronze(m, False)


def wreck(m, seed):
    """A torn section of hull, its broken edges still glowing."""
    r = np.random.default_rng(seed); n = 9; L = r.uniform(5, 9)
    a = np.linspace(0, r.uniform(2.2, 4.5), n); zs = np.linspace(-L / 2, L / 2, 6)
    R = r.uniform(2.5, 4)
    P = np.zeros((n, 6, 3))
    for i in range(n):
        e0, e1 = r.uniform(-1.5, 1.5), r.uniform(-1.5, 1.5)
        for j in range(6):
            z = zs[j] + (e0 * (1 - j / 5) + e1 * j / 5); rr = R * (1 + 0.08 * r.normal())
            P[i, j] = (math.cos(a[i]) * rr - R * 0.5, math.sin(a[i]) * rr, z)
    v, t, u = geo.grid(P); m.raw((v, t, u), 'hull', '#6a6e74', smooth=False); m.raw((v, t[:, ::-1], u), 'hull', '#3a3a3c', smooth=False)
    for j in (0, 5): m.tube(P[:, j], 0.14, 'glow', '#ff6a20', 4, caps=False)
    for j in (1, 3, 4): m.tube(P[:, j] * [0.97, 0.97, 1], 0.15, 'metal', DARK, 4, caps=False)
    for _ in range(6):
        p = P[r.integers(n), r.integers(6)]; d = norm(r.normal(size=3))
        m.tube([p, p + d * r.uniform(1.5, 4)], 0.1, 'steel', '#707478', 4)
    for _ in range(5): m.box(P[r.integers(n), r.integers(1, 5)], r.uniform(0.5, 1.6, 3), 'hull', SLATE, rot=tuple(r.uniform(0, 90, 3)))
    m.bake = dict(ground=False, rays=4)


@model('fleet')
def wreck1(m): wreck(m, 1)
@model('fleet')
def wreck2(m): wreck(m, 2)
@model('fleet')
def wreck3(m): wreck(m, 3)


@model('fleet')
def shard(m):
    """A lump of half-molten debris, about 2 units across."""
    r = np.random.default_rng(4)
    v, t, u = geo.ellipsoid((0, 0, 0), (1, 1, 1), 8, 6)
    v = v * (1 + 0.4 * geo.noise3(v * 1.3, 4))[:, None] * [1.3, 0.6, 0.9]
    g = np.clip(geo.noise3(v * 2, 8) * 1.5, 0, 1)
    m.raw((v, t, u), 'hull', '#4a4a4e', smooth=False)
    m.raw((v * [0.96, 1.12, 1.05], t, u), 'glow', cols=np.array([1.0, 0.38, 0.1]) * (0.3 + 0.7 * g)[:, None], smooth=False)
    m.bake = dict(ground=False, rays=2)


@model('fleet')
def shard2(m):
    m.prism([(-1.4, -0.3), (0.8, -0.6), (1.5, 0.1), (0.2, 0.5), (-1, 0.4)], 0.25, 'hull', '#5a5e64', rot=(70, 0, 0))
    m.box((0, 0, 0), (0.3, 0.5, 2.4), 'metal', DARK, rot=(10, 30, 0)); m.box((0.6, 0.1, 0.3), (0.9, 0.3, 0.2), 'glow', '#ff7020', rot=(0, 20, 10))
    m.bake = dict(ground=False, rays=2)


# ================================================================== small craft
@model('craft')
def fighter(m):
    """A fleet fighter, 12 m long."""
    loft(m, [(-5, 1.0, 0.6, 0), (-2.5, 1.3, 0.75, 0), (1, 0.9, 0.6, 0), (4, 0.45, 0.3, -0.1), (6.5, 0.05, 0.05, -0.2)], 'hull', '#c8ccd2', 10, 3, False)
    loft(m, [(-0.5, 0.3, 0.1, 0.6), (0.8, 0.55, 0.4, 0.6), (2.2, 0.45, 0.32, 0.5), (3.6, 0.1, 0.05, 0.25)], 'glass', '#1a2838', 10, 2.4)
    for s in (-1, 1):
        wing(m, [(s * 1, 1.5), (s * 4.6, -2.6), (s * 4.8, -4.2), (s * 1, -4.4)], 0.22, 'hull', '#a8b0ba', bev=0.05)
        wing(m, [(s * 0.8, 3.2), (s * 1.9, 2.0), (s * 1.9, 1.6), (s * 0.8, 1.8)], 0.1, 'hull', '#a8b0ba')
        loft(m, [(-5.2, 0.55, 0.55, 0), (-2, 0.65, 0.6, 0), (0.5, 0.35, 0.35, 0)], 'hull', '#8a929c', 10, 2.5, at=(s * 1.7, -0.1, 0))
        nozzle(m, -6.2, 0.6, 1.1, 14, x=s * 1.7, y=-0.1)
        m.box((s * 3, 0.12, -2.6), (1.6, 0.03, 0.3), 'plain', '#b03a28', rot=(0, s * 20, 0))
        m.box((s * 4.8, 0, -3), (0.25, 0.3, 2.6), 'hull', SLATE, 0.05); m.tube([(s * 4.8, 0, -1.8), (s * 4.8, 0, 0.5)], 0.06, 'steel', STEEL, 6)
        m.box((s * 4.8, 0.17, -3.4), (0.1, 0.05, 1.2), 'glow', '#60a0ff')
        m.mark('gunL' if s > 0 else 'gunR', (s * 4.8, 0, 0.5))
        with m((s * 1.2, 0.5, 0), (0, 0, -s * 25)): fin(m, [(-4.6, 0), (-5.2, 1.8), (-4.4, 1.8), (-2.2, 0)], 0.12, 'hull', '#a8b0ba')
        for k in range(4): m.box((s * 0.5, 0.72, -4 + k * 0.5), (0.5, 0.06, 0.25), 'metal', DARK)
    m.box((0, -0.7, -1.5), (0.8, 0.3, 3), 'hull', SLATE, 0.06)
    m.bake = dict(ground=False, rays=8)


@model('craft')
def mosquito(m):
    """One of Tyler's single-seat fighters: a cockpit, a long frame and its payload."""
    zlathe(m, [(0, -1), (0.7, -0.6), (0.8, 0.6), (0.5, 1.8), (0, 2.4)], 'hull', '#b8bcc0', 12)
    m.ball((0, 0.45, 0.9), (0.45, 0.4, 0.8), 'glass', '#203040', 10)
    truss(m, (0, 0, -1), (0, 0, -5), 0.6, 4, 0.05)
    zlathe(m, [(0.6, -6.5), (1.0, -6), (1.0, -5), (0.5, -4.6)], 'hull', '#8a9098', 12)
    nozzle(m, -7.6, 0.8, 1.2, 12)
    for s in (-1, 1):
        wing(m, [(s * 0.3, -2), (s * 3, -3.5), (s * 3, -4.2), (s * 0.3, -4.2)], 0.06, 'metal', '#2a3448')
        m.tube([(s * 0.6, -0.2, 0), (s * 1.3, -0.4, 2.5), (s * 0.8, -0.4, 4)], [0.08, 0.06, 0.03], 'steel', STEEL, 4)
    m.ball((0, -1.0, 0.5), (0.5, 0.5, 1.1), 'hull', '#6a6a60', 10)
    m.bake = dict(ground=False, rays=6)


@model('craft')
def shuttle(m):
    """A smooth passenger shuttle of the fleets, 14 m long."""
    t = np.linspace(0, 1, 12)
    loft(m, [(-7 + 14 * u, 0.4 + 2.2 * math.sin(min(1, u * 1.15 + 0.12) * math.pi) ** 0.7 * (1 - 0.3 * u), 0.3 + 1.3 * math.sin(min(1, u * 1.1 + 0.1) * math.pi) ** 0.8, 0) for u in t], 'gloss', '#dcdfe4', 20, 2.6)
    loft(m, [(1.5, 1.9, 0.5, 0.5), (3.5, 1.6, 0.6, 0.55), (5.5, 0.9, 0.3, 0.35)], 'glass', '#182430', 16, 2.6)
    for s in (-1, 1):
        m.box((s * 2.35, 0.1, -1.5), (0.08, 0.25, 5), 'glow', '#c0a070')
        wing(m, [(s * 2, 0), (s * 4, -4), (s * 4, -5.5), (s * 1.8, -5.5)], 0.25, 'gloss', '#c8ccd2', bev=0.08)
        nozzle(m, -7.6, 0.7, 1.4, 14, x=s * 1.0)
    m.box((0, -1.3, -1), (1.6, 0.3, 6), 'hull', SLATE, 0.08)
    m.bake = dict(ground=False, rays=8)


@model('craft')
def racer(m):
    """Blue Shadow, a slender two-seat pursuit craft."""
    zlathe(m, [(0.8, -8), (1.0, -5), (0.6, 0), (0.7, 4), (0.5, 8), (0.05, 12)], 'gloss', '#3a5a8a', 16)
    m.ball((0, 0.5, 5), (0.5, 0.4, 1.4), 'glass', '#182430', 12)
    for i in range(3):
        with m(rot=(0, 0, i * 120 + 90)):
            wing(m, [(0.8, -3), (3.5, -7), (3.5, -8.5), (0.8, -8)], 0.12, 'gloss', '#2a446e')
            zlathe(m, [(0.1, -6), (0.45, -5.5), (0.45, -2), (0.1, -1.2)], 'chrome', CHROME, 10, 1.3)
    nozzle(m, -10, 1.3, 2.2, 16)
    m.bake = dict(ground=False, rays=8)


@model('craft')
def mantis(m):
    """Mantis, an unmanned mining craft: exposed frames, tanks and hydraulics. 20 m long."""
    r = np.random.default_rng(21); Y = '#b08a30'
    m.box((0, 0, -2), (6, 5, 9), 'hull', '#8a8478', 0.3)
    m.box((0, 0, 2.6), (5, 4, 0.3), 'plain', '#101214')
    for s in (-1, 1):
        m.box((s * 3.1, 0, 3.4), (0.4, 5.2, 2), 'hull', Y, 0.08); m.box((0, s * 2.6, 3.4), (6.6, 0.4, 2), 'hull', Y, 0.08)
        zlathe(m, [(0.3, -6), (1.3, -5.2), (1.3, 0), (0.3, 0.8)], 'hull', '#c8c4b8', 14, s * 4.4)
        for z in (-4, -1): m.box((s * 3.6, 0, z), (1.6, 0.4, 0.4), 'metal', DARK)
        truss(m, (s * 2.5, 2.5, -6), (s * 2.5, 2.5, 3), 0.8, 8, 0.07)
        truss(m, (s * 2.8, -2.5, 2), (s * 4.5, -4, 7), 0.6, 5, 0.06)
        m.tube([(s * 2.6, -1.5, 2.5), (s * 4.2, -3.6, 6.5)], 0.12, 'steel', '#d0d4d8', 6)
        m.box((s * 4.5, -4, 7.2), (1, 0.6, 1), 'hull', Y, 0.1)
        nozzle(m, -10.5, 1.1, 2, 12, '#ffb060', x=s * 1.6)
        for k in range(3): m.tube([(s * 3.05, -1.5 + k * 0.4, -6), (s * 3.05, -1.5 + k * 0.4, 2)], 0.1, 'steel', ['#a04030', STEEL, '#406080'][k], 5)
    m.box((0, 0, -7.5), (5, 3, 2), 'hull', SLATE, 0.2)
    m.box((0, 3.4, -3), (3, 1.6, 4), 'hull', Y, 0.15); m.box((0, 3.5, -0.98), (2, 0.5, 0.05), 'glow', '#ffd090')
    for s in (-1, 1): m.ball((s * 2.6, 2.2, 4.5), 0.3, 'glow', '#fff0d0', 8)
    greebles(m, r, 30, (-2.5, 2.5), (-2.9, -2.5), (-6, 2), (0.4, 1.0), cols=(SLATE, MID, Y))
    antenna(m, (1, 4.2, -4), 3, 0.06)
    m.mark('bay', (0, 0, 4))
    m.bake = dict(ground=False, rays=8)


@model('craft')
def claw(m):
    """The six-fingered grapple of Mantis, reaching toward +z around the origin."""
    zcyl(m, -9, -2.4, 0.35, mat='steel', col=STEEL, seg=10)
    truss(m, (0, 0, -9), (0, 0, -3), 0.9, 6, 0.06, 'hull', '#b08a30')
    zcyl(m, -2.8, -2.2, 0.9, 0.7, 'hull', '#b08a30', 12)
    for i in range(6):
        with m(rot=(0, 0, i * 60)):
            pts = [(0.7, 0, -2.3), (1.5, 0, -1.2), (1.3, 0, 0.4), (0.75, 0, 1.1)]
            m.tube(pts, [0.14, 0.12, 0.1, 0.06], 'steel', '#8a8e94', 6)
            for p in pts[:3]: m.ball(p, 0.18, 'hull', '#b08a30', 8)
            m.tube([(0.4, 0.15, -3), (1.3, 0.15, -1.4)], 0.05, 'steel', '#d8dce0', 5)
    m.bake = dict(ground=False, rays=6)


@model('craft')
def lifeboat(m):
    zlathe(m, [(0, -2.2), (1.2, -2), (1.5, -1), (1.5, 1), (1.0, 2), (0, 2.4)], 'gloss', '#d8d4c8', 14)
    zcyl(m, -0.3, 0.3, 1.53, mat='plain', col='#d06020', seg=14)
    zring(m, 1.0, 1.5, 0.08, 'glow', '#40ff90', 16, 4)
    for i in range(4):
        with m(rot=(0, 0, i * 90 + 45)): m.box((1.5, 0, -1.4), (0.4, 0.5, 0.8), 'hull', SLATE)
    m.ball((0, 0, 2.4), 0.25, 'glow', '#60ffa0', 8)
    m.bake = dict(ground=False, rays=4)


@model('craft')
def spaceplane(m):
    """High Frontier, a delta-winged space plane 24 m long."""
    loft(m, [(-11, 2.2, 1.8, 0), (-4, 2.4, 2.0, 0), (4, 2.0, 1.7, 0), (9, 1.2, 1.0, -0.3), (13, 0.1, 0.1, -0.7)], 'hull', '#e0e2e4', 14, 2.6)
    loft(m, [(-11, 2.25, 0.9, -1.0), (-4, 2.45, 1.0, -1.1), (4, 2.05, 0.9, -0.9), (9, 1.25, 0.6, -0.8), (13.05, 0.12, 0.12, -0.72)], 'hull', '#2a2c30', 14, 2.6)
    loft(m, [(6, 1.5, 0.5, 0.9), (8, 1.2, 0.5, 0.6), (9.5, 0.6, 0.2, 0.3)], 'glass', '#182430', 10)
    for s in (-1, 1):
        wing(m, [(s * 2, 6), (s * 9, -8), (s * 9, -10.5), (s * 2, -10.5)], 0.5, 'hull', '#d4d6d8', at=(0, -1, 0), bev=0.15)
        with m((s * 9, -1, 0), (0, 0, -s * 15)): fin(m, [(-10.5, 0), (-11, 3), (-10, 3), (-8, 0)], 0.25, 'hull', '#d4d6d8')
        nozzle(m, -13, 1.0, 2.2, 14, '#ffb070', x=s * 1.1)
    nozzle(m, -13.2, 0.9, 2.2, 14, '#ffb070', y=1.2)
    fin(m, [(-10.5, 1.5), (-12, 6), (-10.5, 6), (-6, 1.8)], 0.3, 'hull', '#d4d6d8')
    m.bake = dict(ground=False, rays=8)


@model('craft')
def jet(m):
    """An escort fighter, 16 m long."""
    loft(m, [(-7, 1.0, 0.7, 0), (-2, 1.3, 0.9, 0), (3, 0.8, 0.8, 0), (8.5, 0.05, 0.05, -0.2)], 'hull', '#7a828c', 10, 2.6)
    m.ball((0, 0.8, 3), (0.5, 0.5, 1.6), 'glass', '#30281a', 10)
    for s in (-1, 1):
        wing(m, [(s * 1, 2), (s * 5.5, -3), (s * 5.5, -4.5), (s * 1, -4.5)], 0.2, 'hull', '#7a828c')
        wing(m, [(s * 1, -5), (s * 3.2, -7), (s * 3.2, -8), (s * 1, -7.5)], 0.15, 'hull', '#7a828c')
        with m((s * 1, 0.5, 0), (0, 0, -s * 20)): fin(m, [(-7, 0), (-7.5, 2.6), (-6.5, 2.6), (-4.5, 0)], 0.15, 'hull', '#7a828c')
        nozzle(m, -8, 0.55, 1.2, 10, '#ff9040', x=s * 0.6)
    m.bake = dict(ground=False, rays=6)


@model('craft')
def airliner(m):
    """An unmarked transport jet, 30 m long, standing on its gear."""
    with m((0, 3.2, 0)):
        zlathe(m, [(0.3, -15), (1.2, -11), (1.9, -6), (1.9, 9), (1.5, 12.5), (0.7, 14.5), (0, 15)], 'gloss', '#c8ccd0', 20)
        loft(m, [(11.6, 1.5, 0.4, 0.6), (12.8, 1.2, 0.4, 0.4)], 'glass', '#182028', 10)
        for s in (-1, 1):
            wing(m, [(s * 1.5, 3), (s * 14, -5), (s * 14, -6.5), (s * 1.5, -3)], 0.4, 'gloss', '#b8bcc0', at=(0, -0.8, 0))
            wing(m, [(s * 0.5, -11), (s * 5.5, -14), (s * 5.5, -15), (s * 0.5, -14)], 0.25, 'gloss', '#b8bcc0', at=(0, 0.5, 0))
            zlathe(m, [(0.7, -2), (1.0, -1), (1.0, 1.5), (0.9, 2)], 'gloss', '#a8acb0', 14, s * 5.5, -1.9)
            zcyl(m, 1.9, 2.02, 0.8, mat='plain', col='#15171a', seg=14, x=s * 5.5, y=-1.9)
            for k in range(14): m.box((s * 1.88, 0.4, -5 + k * 1.0), (0.06, 0.35, 0.25), 'glow', '#806040')
            m.tube([(s * 2.5, -1, -2), (s * 2.5, -2.7, -2)], 0.12, 'steel', STEEL, 6); m.cyl((s * 2.5 - 0.3, -2.7, -2), 0.5, 0.6, 'plain', '#18181a', 12, rot=(0, 0, -90))
        m.tube([(0, -1.5, 10), (0, -2.8, 10)], 0.1, 'steel', STEEL, 6); m.cyl((-0.25, -2.8, 10), 0.4, 0.5, 'plain', '#18181a', 12, rot=(0, 0, -90))
        fin(m, [(-14, 1), (-16, 7), (-14, 7), (-9, 1.5)], 0.35, 'gloss', '#b8bcc0')


@model('craft')
def station(m):
    """Yellow River Station: a turning wheel on a long hub, 60 units across."""
    ring(m, (0, 0, 0), 28, 2.6, 'hull', '#c8c4bc', 64, 10); ring(m, (0, 2.6, 0), 28, 0.15, 'glow', '#d0a060', 64, 4)
    ring(m, (0, 0, 0), 14, 1.0, 'hull', '#a8a49c', 40, 8)
    m.lathe([(0, -16), (2.5, -15), (3.5, -10), (3.5, 10), (2.5, 15), (0, 16)], mat='hull', col='#b8b4ac', seg=20)
    for i in range(6):
        with m(rot=(0, i * 60, 0)):
            m.tube([(3, 0, 0), (26, 0, 0)], 0.8, 'hull', '#a8a49c', 8)
            m.tube([(3, 6, 0), (26, 1.5, 0)], 0.15, 'steel', STEEL, 4); m.tube([(3, -6, 0), (26, -1.5, 0)], 0.15, 'steel', STEEL, 4)
            m.box((28, 0, 0), (6.5, 6.5, 5), 'hull', '#d0ccc4', 0.4); m.box((31.3, 0, 0), (0.1, 1, 3), 'glow', '#e0b070')
    for s in (-1, 1):
        truss(m, (0, s * 15, 0), (0, s * 26, 0), 1.6, 6, 0.12)
        for k in (-1, 1): m.box((k * 9, s * 23, 0), (14, 5, 0.15), 'glass', '#1c2a48')
    m.bake = dict(ground=False, rays=6)


@model('craft')
def hubble(m):
    """A great space telescope, 20 m long, looking toward +z."""
    zlathe(m, [(0, -10), (2.6, -10), (3.2, -9), (3.2, -3), (2.8, -2.5), (2.8, 9), (2.6, 9), (2.6, 4)], 'chrome', '#c8c8c8', 24)
    zcyl(m, 4, 4.1, 2.6, mat='plain', col='#08090a', seg=24)
    zcyl(m, -8, -4, 3.25, mat='steel', col='#c8a040', seg=24)
    for z in (0, 3, 6): zring(m, z, 2.82, 0.06, 'steel', STEEL, 24, 4)
    for s in (-1, 1):
        m.tube([(s * 2.8, 0, 0), (s * 4.5, 0, 0)], 0.12, 'steel', STEEL, 6)
        m.box((s * 6.5, 0, 0), (4, 0.1, 14), 'glass', '#1c2a48')
        for k in range(8): m.box((s * 6.5, 0, -7 + k * 2), (4.05, 0.14, 0.08), 'steel', STEEL)
    m.cyl((0, 2.8, 10.5), 2.8, 0.15, 'chrome', '#c8c8c8', 24, rot=(-40, 0, 0))
    m.bake = dict(ground=False, rays=6)


@model('craft')
def lens(m):
    """One of the colossal free-flying lenses, 40 units across, facing +z."""
    zring(m, 0, 20, 0.8, 'hull', '#b0b6bc', 64, 8); zring(m, 0, 21.5, 0.3, 'steel', STEEL, 64, 4)
    zlathe(m, [(0, -1.2), (10, -0.9), (19.5, -0.1), (19.5, 0.1), (10, 0.9), (0, 1.2)], 'clear', '#a0c8ff', 48)
    for i in range(8):
        with m(rot=(0, 0, i * 45)):
            m.box((21, 0, 0), (3, 2, 3), 'hull', SLATE, 0.2); m.box((22.6, 0, 0), (0.2, 0.6, 0.6), 'glow', '#60a0ff')
    m.bake = dict(ground=False, rays=4)


@model('craft')
def target(m):
    """A mock target hulk."""
    loft(m, [(-12, 3, 3, 0), (8, 3.5, 3, 0), (12, 1.5, 1.5, 0)], 'rust', '#a09080', 8, 4, False)
    for k in range(6): m.box((0, 0, -10 + k * 3.5), (7.6, 6.6, 0.5), 'metal', DARK)
    for s in (-1, 1): m.box((s * 3.6, 0, 0), (0.1, 1.5, 1.5), 'glow', '#ff4020')
    m.bake = dict(ground=False, rays=6)


@model('craft')
def turret(m):
    """A point-defense battery seen from behind its mount, barrels toward +z."""
    m.cyl((0, -3, 0), 3, 1.2, 'hull', SLATE, 20); m.cyl((0, -1.8, 0), 2.2, 0.8, 'hull', '#8a929c', 20, r2=1.8)
    m.box((0, 0, 0), (3.4, 2, 4), 'hull', '#9aa2ac', 0.25, taper=(0.8, 0.85))
    for s in (-1, 1):
        zcyl(m, 1.5, 9, 0.28, 0.22, 'steel', '#6a7078', 10, s * 0.8)
        for k in range(5): zcyl(m, 2.5 + k * 1.2, 2.8 + k * 1.2, 0.42, mat='hull', col=SLATE, seg=10, x=s * 0.8)
        zcyl(m, 8.6, 9.1, 0.34, mat='glow', col='#60a0ff', seg=10, x=s * 0.8)
        m.box((s * 2.1, 0, -0.3), (0.9, 1.5, 2.8), 'hull', SLATE, 0.1)
        m.mark('gunL' if s > 0 else 'gunR', (s * 0.8, 0, 9.2))
    m.box((0, 1.2, -0.5), (0.8, 0.5, 1.2), 'hull', DARK, 0.08); m.box((0, 1.2, 0.12), (0.5, 0.25, 0.05), 'glow', '#ff5030')
    m.bake = dict(ground=False, rays=8)


@model('craft')
def liftcar(m):
    """A cabin of the space elevator."""
    m.lathe([(0, -5), (3, -4.5), (4.5, -2), (4.5, 2), (3, 4.5), (0, 5)], mat='gloss', col='#dcdfe2', seg=28)
    m.cyl((0, -0.8, 0), 4.55, 1.6, 'glass', '#1a2634', 28); m.cyl((0, -0.1, 0), 4.58, 0.2, 'glow', '#e0b070', 28)
    for y in (-5, 5): m.cyl((0, y - 1, 0), 0.8, 2, 'hull', SLATE, 12)
    for i in range(8):
        with m(rot=(0, i * 45, 0)): m.box((4.55, 0, 0), (0.2, 4, 0.3), 'steel', STEEL)
    m.bake = dict(ground=False, rays=6)


@model('craft')
def charge(m):
    """One charge of the Snow Project with its little engine."""
    m.ball((0, 0, 0), (1, 1, 1.3), 'gloss', '#d8e0e8', 12); nozzle(m, -2, 0.4, 0.8, 8)
    for i in range(3):
        with m(rot=(0, 0, i * 120)): m.box((1.8, 0, 0), (1.8, 0.05, 0.8), 'glass', '#1c2a48')
    m.bake = dict(ground=False, rays=4)


if __name__ == '__main__':
    run(lite=('far1', 'far2', 'far3', 'wreck1', 'wreck2', 'wreck3', 'shard', 'shard2', 'mosquito', 'charge'))
