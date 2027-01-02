"""Scenery, furnishings, monuments and arms for every site, modelled in Blender.
  blender -b --python props.py -- [nature|town|tomb|arms ...] [preview]
Models stand on y=0 and face +z. Arms are held at the origin with the blade along +y."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import numpy as np
import fast_simplification
import geo
from geo import norm
from kit import Model, export
from pack import args
from scans import scan
from sdf import Sculpt
from trees import broadleaf, crown, shrub, hangers, grow, along, palm, rosette, banana, emergent, UP

REG = {}
def model(group):
    def deco(f): REG.setdefault(group, []).append(f); return f
    return deco
def reg(group, name, f): f.__name__ = name; REG.setdefault(group, []).append(f)

OAK, WALNUT, GOLD, BRONZE, IRON, BONE, STONE = '#a87a50', '#6e4a30', '#e0b050', '#b08048', '#3a3a40', '#d8ccb0', '#b0a898'
V = lambda *p: np.array(p, float)
ring = lambda n, r, y=0, o=0: [V(math.sin(i / n * 6.2832 + o) * r, y, math.cos(i / n * 6.2832 + o) * r) for i in range(n)]
def hoop(m, c, r, t, mat='steel', col=IRON, axis='y', n=20, seg=5):
    a = np.linspace(0, 6.2832, n, endpoint=False); P = np.stack([np.cos(a) * r, np.zeros(n), np.sin(a) * r], 1)
    if axis == 'z': P = P[:, [0, 2, 1]]
    if axis == 'x': P = P[:, [1, 0, 2]]
    m.raw(geo.tube(P + c, t, seg, closed=True, up={'y': (0, 1, 0), 'z': (0, 0, 1), 'x': (1, 0, 0)}[axis]), mat, col)

def sculpt(m, sc, cell, tris, mat='blocks', col=STONE, at=(0, 0, 0), s=1.0, bump=0.0, rot=(0, 0, 0)):
    v, t = sc.mesh(cell, (lambda p: geo.noise3(p * 6 / max(cell * 40, .2), 3) * bump) if bump else None, pad=cell * 3)
    if len(t) > tris: v, t = fast_simplification.simplify(v.astype(np.float32), t.astype(np.int32), 1 - tris / len(t))
    v = np.asarray(v, float); m.raw((v, np.asarray(t), v[:, :2]), mat, col, at, rot, s)

def skull(m, at, k=1.0, ry=0, col=BONE, mat='bone', eyes=None):
    with m(at, (0, ry, 0), k):
        m.ball((0, 0.1, 0), (0.075, 0.08, 0.09), mat, col, 10); m.ball((0, 0.04, 0.05), (0.05, 0.04, 0.045), mat, col, 8)
        for g in (1, -1): m.ball((g * 0.03, 0.085, 0.078), 0.02, 'glow' if eyes else 'plain', eyes or '#15100c', 6)
        m.ball((0, 0.05, 0.093), (0.01, 0.015, 0.008), 'plain', '#15100c', 6)

def plinth(m, w=1.2, h=0.5, mat='blocks', col=STONE, d=None):
    d = d or w; m.box((0, h * .15, 0), (w, h * .3, d), mat, col, 0.03); m.box((0, h * .55, 0), (w * .86, h * .5, d * .86), mat, col, 0.02); m.box((0, h * .9, 0), (w * .96, h * .2, d * .96), mat, col, 0.03)

def flame(m, at, s=0.3, col='#ff8a30'):
    x, y, z = at; m.mark('fire', at)
    for i in range(5): m.ball((x + math.cos(i * 1.3) * s * .4, y, z + math.sin(i * 1.3) * s * .4), (s * .3, s * .15, s * .3), 'glow', col, 6)

def figure(sc, k=1.0, pose='stand', o=(0, 0, 0)):
    """A robed or armoured idol."""
    f = lambda x, y, z: np.asarray(o) + V(x, y, z) * k; b = 0.06 * k
    sc.limb(f(0, 0.1, 0), f(0, 1.0, 0), 0.3 * k, 0.17 * k, b); sc.ball(f(0, 1.25, 0), V(0.2, 0.25, 0.13) * k, b); sc.ball(f(0, 1.4, 0), V(0.25, 0.1, 0.13) * k, b)
    sc.limb(f(0, 1.45, 0), f(0, 1.55, 0), 0.06 * k, 0.06 * k, b); sc.ball(f(0, 1.66, 0.01), V(0.1, 0.13, 0.12) * k, b * .5); sc.ball(f(0, 1.65, 0.12), V(0.02, 0.04, 0.03) * k, b * .3)
    for g in (1, -1):
        if pose == 'raise': pts = [f(g * .24, 1.4, 0), f(g * .4, 1.6, .05), f(g * .4, 1.95, .1)]
        elif pose == 'hold': pts = [f(g * .24, 1.4, 0), f(g * .28, 1.12, .05), f(g * .06, 1.1, .25)]
        elif pose == 'spear' and g < 0: pts = [f(g * .24, 1.4, 0), f(g * .38, 1.15, .05), f(g * .4, 1.25, .25)]
        else: pts = [f(g * .24, 1.4, 0), f(g * .3, 1.12, 0), f(g * .28, 0.88, .08)]
        sc.chain(pts, [0.07 * k, 0.055 * k, 0.045 * k], b * .6)
    return f

# ================================================================== nature
reg('nature', 'tree1', lambda m: emergent(m, 22, 1))
reg('nature', 'tree2', lambda m: emergent(m, 17, 2, tile='spray2'))
reg('nature', 'treefar', lambda m: emergent(m, 20, 3, 0.35))
reg('nature', 'tree3', lambda m: broadleaf(m, 8, 3.2, 'spray', 4, n=90, size=2.0, bark='#d0c8b8', fork=0.4))
reg('nature', 'tree4', lambda m: broadleaf(m, 7, 3.0, 'flowers', 5, n=80, size=1.9, bark='#c8b8a8', fork=0.35))
reg('nature', 'deadtree', lambda m: broadleaf(m, 9, 3.0, 'spray', 6, n=0, size=0.01, bark='#8a8078', bare=True, limbs=6))
reg('nature', 'palm1', lambda m: palm(m, 8, 1)); reg('nature', 'palm2', lambda m: palm(m, 6, 2, 2.2, 10, 3.2))
reg('nature', 'banana', lambda m: banana(m, 3))
reg('nature', 'fern', lambda m: rosette(m, 'fern', 1, 10, 1.3, 0.8))
reg('nature', 'fern2', lambda m: rosette(m, 'fern', 2, 7, 0.8, 0.55, col=(0.9, 1, 0.8)))
reg('nature', 'elephant', lambda m: rosette(m, 'heart', 3, 7, 0.8, 0.75, 0.5, 0.7, stem=0.8))
reg('nature', 'shrub', lambda m: shrub(m, 'spray', 4, (1.1, 0.9, 1.1), 26, 1.3))
reg('nature', 'shrub2', lambda m: shrub(m, 'spray2', 5, (1.4, 1.1, 1.4), 30, 1.5))
reg('nature', 'bloom', lambda m: shrub(m, 'flowers', 6, (1.0, 0.9, 1.0), 22, 1.2))
reg('nature', 'vines', lambda m: (hangers(m, [(x, 0, 0) for x in (-1.2, -0.4, 0.4, 1.2)], 7, 3.0), setattr(m, 'bake', dict(ground=False))))
for i in range(1, 5): reg('nature', f'rock{i}', (lambda i: lambda m: scan(m, 'rock_moss_set_01', part=f'rock0{i}', sink=0.15))(i))
reg('nature', 'boulder', lambda m: scan(m, 'boulder_01', sink=0.15)); reg('nature', 'boulder2', lambda m: scan(m, 'namaqualand_boulder_03', sink=0.1))
reg('nature', 'cliffrock', lambda m: scan(m, 'rock_face_01', sink=0.1))
reg('nature', 'log', lambda m: scan(m, 'dead_tree_trunk_02', sink=0.15)); reg('nature', 'stump', lambda m: scan(m, 'tree_stump_01', sink=0.2)); reg('nature', 'roots', lambda m: scan(m, 'root_cluster_01', sink=0.1))

@model('nature')
def reeds(m):
    r = np.random.default_rng(3)
    for i in range(22):
        p = V(r.normal(0, .25), 0, r.normal(0, .25)); h = r.uniform(1, 1.9); d = V(r.normal(0, .2), 0, r.normal(0, .2))
        m.tube([p, p + UP * h * .6 + d * .3, p + UP * h + d], [0.015, 0.012, 0.003], 'plain', '#6a7a3a' if i % 3 else '#8a8a50', 3, caps=False)
        if i % 4 == 0: m.cyl(p + UP * h * .8 + d * .6, 0.025, 0.16, 'plain', '#4a3020', 5)
    m.bake = dict(ground=False, rays=4)

@model('nature')
def bamboo(m):
    r = np.random.default_rng(4)
    for i in range(9):
        p = V(r.normal(0, .4), 0, r.normal(0, .4)); h = r.uniform(5, 8); top = p * 2.2 + UP * h
        m.tube([p, (p + top) / 2, top], [0.06, 0.05, 0.02], 'plain', '#7a8a48', 6, caps=False)
        for j in range(1, 8): m.cyl(p + (top - p) * j / 9, 0.068 - j * .004, 0.03, 'plain', '#5a6a38', 6)
        crown(m, top - UP, (1.0, 1.4, 1.0), 'spray2', 7, 1.6, i)
    m.bake = dict(rays=4)

@model('nature')
def mushrooms(m):
    r = np.random.default_rng(5)
    for i in range(7):
        p = V(r.normal(0, .2), 0, r.normal(0, .2)); h = r.uniform(.08, .3)
        m.cyl(p, 0.015 + h * .05, h, 'plain', '#d8d0b8', 6); m.lathe([(h * .5, 0), (h * .45, h * .15), (h * .2, h * .3), (0, h * .33)], p + UP * h * .95, 'glow' if i % 2 else 'plain', '#40c0a0' if i % 2 else '#b06030', 10)

@model('nature')
def pebbles(m):
    r = np.random.default_rng(6)
    for i in range(9): s = r.uniform(.05, .16); m.ball((r.normal(0, .4), s * .3, r.normal(0, .4)), (s, s * .6, s * .8), 'cragrock', '#a09888', 7, bump=0.25, seed=i)

@model('nature')
def twigs(m):
    r = np.random.default_rng(7)
    for i in range(6):
        a = r.uniform(0, 6.28); p = V(r.normal(0, .3), 0.03, r.normal(0, .3)); d = V(math.cos(a), 0, math.sin(a)) * r.uniform(.3, .7)
        m.tube([p, p + d * .5 + UP * .03, p + d], [0.02, 0.016, 0.008], 'bark', '#c0b0a0', 4)

@model('nature')
def spire(m):
    """A needle of volcanic glass."""
    r = np.random.default_rng(8)
    for i in range(5):
        h = r.uniform(3, 9) if i else 12; a = i * 1.5; p = V(math.cos(a), 0, math.sin(a)) * (1.5 if i else 0)
        m.cyl(p - UP, h * .16, h, 'gloss', '#1c1a20', 5, r2=0.02, rot=(r.uniform(-12, 12), i * 40, r.uniform(-12, 12)))

@model('nature')
def crag(m):
    """A tall weathered stack of rock."""
    sc = Sculpt(); sc.limb((0, -1, 0), (0.5, 14, 0), 4.5, 2.2, 1); sc.ball((2, 5, 1), (3, 5, 3), 1.5); sc.ball((-2, 9, -1), (2.2, 4, 2.2), 1.2); sc.ball((0.5, 14, 0), (2.8, 1.5, 2.6), 1)
    v, t = sc.mesh(0.5, lambda p: geo.noise3(p * .25, 2) * 1.0 + np.sin(p[:, 1] * 2.2) * 0.15, pad=2)
    v, t = fast_simplification.simplify(v.astype(np.float32), t.astype(np.int32), 0.7); m.raw((v, t, v[:, :2]), 'cragrock', '#a8a090')

@model('nature')
def coral(m):
    r = np.random.default_rng(9)
    for i in range(9):
        a = i * 0.7; pts = grow(r, (math.cos(a) * .2, 0, math.sin(a) * .2), (math.cos(a), 1.2, math.sin(a)), r.uniform(.6, 1.3), 4, 0.5, 0.3)
        m.tube(pts, np.linspace(.07, .025, 5), 'coral', ['#ffb0a0', '#ffd0a0', '#e0b0ff'][i % 3], 5)
        q, e = along(pts, .5); m.tube(grow(r, q, e + r.normal(0, .7, 3), .4, 2), [.04, .03, .015], 'coral', '#ffc0b0', 4)
    m.ball((0.5, 0.15, 0.3), (0.35, 0.25, 0.35), 'coral', '#ffe0b0', 10, bump=.15)

@model('nature')
def thorns(m):
    r = np.random.default_rng(10)
    for i in range(12):
        x = r.uniform(-1.5, 1.5); pts = [V(x + r.normal(0, .5), j * .6, r.normal(0, .3)) for j in range(5)]
        m.tube(pts, [0.08, 0.07, 0.06, 0.04, 0.01], 'bark', '#8a7a68', 5, n=10)
        for p in geo.spline(pts, 10)[1:-1:2]: m.tube([p, p + norm(r.normal(size=3)) * .18], [0.02, 0.001], 'bone', '#c8b8a0', 3, caps=False)
    crown(m, (0, 1.3, 0), (1.6, 1.1, 0.5), 'spray2', 16, 1.3, 3, (0.7, 0.75, 0.6))

@model('nature')
def ribs(m):
    """The ribcage of something enormous."""
    sp = [V(0, 4.5 - abs(i - 5) * .25, (i - 5) * 1.1) for i in range(11)]
    m.tube(sp, 0.3, 'bone', BONE, 8, n=20)
    for i, p in enumerate(sp):
        m.ball(p, (0.45, 0.4, 0.35), 'bone', BONE, 8); m.tube([p, p + V(0, .9, -.3)], [.15, .03], 'bone', BONE, 5)
        if 1 < i < 9:
            w = 3.2 - abs(i - 5) * .3
            for g in (1, -1): m.tube([p, p + V(g * w * .7, -.3, 0), p + V(g * w, -p[1] * .55, .2), p + V(g * w * .75, -p[1] - .3, .5)], [.2, .18, .14, .08], 'bone', BONE, 6, n=12)

@model('nature')
def bigskull(m):
    sc = Sculpt(); sc.ball((0, 1.0, 0), (1.0, 0.9, 1.1), .3); sc.limb((0, 0.9, 0.5), (0, 0.6, 2.8), .7, .35, .3); sc.limb((0, 0.3, 0.3), (0, 0.2, 2.5), .4, .2, .1)
    for g in (1, -1):
        sc.ball((g * .75, 1.3, .5), .35, .1, sub=True); sc.ball((g * .25, 0.95, 2.6), .13, .05, sub=True); sc.chain([(g * .6, 1.6, -.4), (g * 1.2, 2.4, -1.2), (g * 1.3, 3.0, -2.2)], [.25, .15, .04], .1)
        for i in range(7): m.tube([(g * (.55 - i * .04), .55 - i * .03, 1.0 + i * .27), (g * (.55 - i * .04), .2, 1.05 + i * .27)], [.07, .005], 'bone', BONE, 4)
    sculpt(m, sc, 0.07, 3000, 'bone', BONE)

@model('nature')
def bones(m):
    r = np.random.default_rng(11); skull(m, (0, 0, 0), 1.3, 20); skull(m, (0.35, 0, 0.2), 1.2, -40)
    for i in range(10):
        a = r.uniform(0, 6.28); p = V(r.normal(0, .35), .04 + i * .008, r.normal(0, .35)); d = V(math.cos(a), 0, math.sin(a)) * .22
        m.tube([p - d, p - d * .8, p, p + d * .8, p + d], [.035, .03, .018, .03, .035], 'bone', BONE, 5)

@model('nature')
def nest(m):
    r = np.random.default_rng(12)
    for i in range(40):
        a = r.uniform(0, 6.28); R = r.uniform(.8, 1.2); y = r.uniform(.05, .5); c = V(math.cos(a) * R, y, math.sin(a) * R); d = V(-math.sin(a), r.normal(0, .2), math.cos(a)) * .6
        m.tube([c - d, c + d], .035, 'bark', '#b0a088', 4)
    for i in range(3): m.ball((math.cos(i * 2.1) * .3, .25, math.sin(i * 2.1) * .3), (.18, .24, .18), 'bone', '#c8c0a8', 10)

@model('nature')
def orchid(m):
    rosette(m, 'heart', 4, 6, 0.6, 0.4, 0.6, 0.6)
    for i in range(5):
        a = i * 1.3; p = V(math.cos(a) * .2, .7 + i * .08, math.sin(a) * .2); m.tube([(0, 0, 0), p * [.5, .6, .5], p], .012, 'plain', '#3a5a20', 4)
        for j in range(5): b = j * 1.256; m.ball(p + V(math.cos(b) * .07, math.sin(b) * .07, 0), (.06, .06, .015), 'gloss', '#e8c020' if i else '#1a1020', 6)

@model('nature')
def vent(m):
    m.lathe([(1.6, -0.2), (1.2, 0.4), (0.7, 1.0), (0.5, 1.1), (0.35, 0.8), (0, 0.7)], (0, 0, 0), 'cragrock', '#4a4440', 14, mod=lambda A, R, Y: (R * (1 + .12 * np.sin(A * 5) + .06 * np.sin(A * 11)), Y))
    m.cyl((0, 0.85, 0), 0.4, 0.02, 'lava', '#ffffff', 12); m.mark('smoke', (0, 1.2, 0))

# ================================================================== town
for n, a, kw in [('barrel', 'wine_barrel_01', {}), ('crate', 'wooden_crate_01', {}), ('crate2', 'wooden_crate_02', {}), ('bucket', 'wooden_bucket_01', {}), ('basket', 'wicker_basket_01', dict(s=1.6)),
                 ('pot', 'ceramic_pot', {}), ('vase', 'antique_ceramic_vase_01', dict(s=1.8)), ('brasspot', 'brass_pot_01', dict(s=1.6)), ('table', 'wooden_table_02', dict(s=1.3)), ('stool', 'wooden_stool_01', {}),
                 ('armchair', 'ArmChair_01', {}), ('cabinet', 'GothicCabinet_01', {}), ('cannon', 'cannon_01', {}), ('ladder', 'wooden_ladder', dict(s=1.8)), ('firepit', 'stone_fire_pit', dict(sink=0.3)),
                 ('chest', 'treasure_chest', dict(s=1.2)), ('ship', 'ship_pinnace', dict(raw=True)), ('jug', 'jug_01', dict(s=1.5))]:
    reg('town', n, (lambda a, kw: lambda m: scan(m, a, **kw))(a, kw))

@model('town')
def crates(m):
    scan(m, 'wooden_crate_02', (0, 0, 0)); scan(m, 'wooden_crate_02', (0.6, 0, 0.1), 8); scan(m, 'wooden_crate_01', (0.3, 0.46, 0), 70); scan(m, 'wine_barrel_01', (-0.8, 0, 0.2))

@model('town')
def lantern(m):
    m.cyl((0, 0, 0), 0.07, 2.8, 'darkwood', '#ffffff', 8); m.box((0.3, 2.7, 0), (0.7, 0.08, 0.08), 'darkwood'); m.tube([(0, 2.3, 0), (0.4, 2.68, 0)], .03, 'darkwood', seg=5)
    scan(m, 'wooden_lantern_01', (0.55, 2.1, 0)); m.ball((0.55, 2.33, 0), 0.06, 'lamp', '#ffb060', 8); m.mark('light', (0.55, 2.33, 0))

@model('town')
def shelf(m):
    scan(m, 'wooden_bookshelf_worn')
    for i, y in enumerate((0.12, 0.62, 1.1, 1.58)):
        scan(m, 'book_encyclopedia_set_01', (-0.3 + (i % 2) * .1, y, 0.05), s=1.1)
        for j in range(6): m.box((0.12 + j * .07, y + .14, 0.05), (.06, .26 + (j % 3) * .03, .2), 'plain', ['#7a2e2a', '#2e4a5a', '#4a5a32', '#8a6a3a'][(i + j) % 4], 0)

@model('town')
def desk(m):
    scan(m, 'wooden_table_02', s=(1.6, 1.05, 1.3)); y = 0.84
    m.box((0, y + .005, 0), (0.8, 0.01, 0.55), 'plain', '#d8c8a0', 0, rot=(0, 8, 0))
    for i in range(5): m.box((-0.25 + i * .12, y + .012, 0.05 * math.sin(i * 2)), (0.08, 0.004, 0.01), 'plain', '#6a4a30', 0, rot=(0, i * 50, 0))
    scan(m, 'brass_goblets', (0.6, y, 0.1)); scan(m, 'book_encyclopedia_set_01', (-0.55, y, -0.25), s=0.9)
    m.cyl((0.5, y, -0.25), 0.025, 0.18, 'wax', '#f0e8d0', 8); m.ball((0.5, y + .21, -0.25), (.012, .025, .012), 'glow', '#ffb050', 6); m.mark('light', (0.5, y + .4, -0.2))

@model('town')
def hearth(m):
    for g in (1, -1): m.box((g * 1.0, 0.8, 0), (0.5, 1.6, 0.8), 'stone', '#c8c0b8', 0.03)
    m.box((0, 1.75, 0.05), (2.8, 0.3, 1.0), 'darkwood', '#ffffff', 0.03); m.box((0, 3.0, -0.1), (2.2, 2.2, 0.6), 'stone', '#c8c0b8', 0.03)
    m.box((0, 0.8, -0.3), (1.6, 1.6, 0.2), 'stone', '#403830'); m.box((0, 0.05, 0.3), (2.8, 0.1, 1.2), 'slabs')
    for i in range(3): m.tube([(-0.4, 0.2 + i * .05, 0.1 * i - .1), (0.4, 0.22, -0.1 + i * .1)], .08, 'bark', '#806050', 6)
    flame(m, (0, 0.3, 0), 0.5); scan(m, 'brass_candleholders', (0, 1.9, 0.1), s=0.7)

@model('town')
def stall(m):
    for x in (-1.4, 1.4):
        for z in (-0.8, 0.8): m.cyl((x, 0, z), 0.05, 2.6 if z < 0 else 2.2, 'wood', OAK, 6)
    m.box((0, 0.9, 0.3), (2.8, 0.07, 1.0), 'planks'); m.box((0, 0.45, 0.78), (2.7, 0.85, 0.04), 'planks')
    x, z = np.meshgrid(np.linspace(-1.6, 1.6, 13), np.linspace(-1.0, 1.2, 9), indexing='ij'); t = (z + 1) / 2.2
    P = np.stack([x, 2.65 - t * .5 - np.sin(t * 3.14) * .12 - np.cos(x * 1.0) * .05, z], -1); v, tr, uv = geo.grid(P); m.raw((v, tr, uv * [2, 1.5]), 'weave', uv='keep')
    m.drape((0, 2.02, 1.2), 3.2, 0.25, 'weave', folds=8, amp=0.03)
    r = np.random.default_rng(1)
    for i, c in enumerate(('#e08020', '#c03020', '#80a030', '#e0c030')):
        cx = -1.0 + i * .68; m.box((cx, 1.0, 0.3), (0.55, 0.14, 0.5), 'wood', OAK)
        for j in range(9): m.ball((cx + (j % 3 - 1) * .15 + r.normal(0, .02), 1.1 + (j == 4) * .08, 0.3 + (j // 3 - 1) * .14), .075, 'gloss', c, 7)

@model('town')
def stall2(m):
    for x in (-1.4, 1.4):
        for z in (-0.8, 0.8): m.cyl((x, 0, z), 0.05, 2.5, 'wood', OAK, 6)
    m.box((0, 0.85, 0.2), (2.8, 0.07, 1.1), 'planks'); legs4(m, 2.6, 0.9, 0.85, 0.2)
    m.cloth((0, 0.89, 0.2), 2.8, 1.1, 0.4, 'cloth2', '#b04a30')
    x, z = np.meshgrid(np.linspace(-1.6, 1.6, 9), np.linspace(-1, 1, 7), indexing='ij'); P = np.stack([x, 2.5 + .35 * (1 - np.abs(z)) , z], -1); v, tr, uv = geo.grid(P); m.raw((v, tr, uv * 3), 'cloth2', '#d8a040', uv='keep')
    for i in range(5): m.cyl((-1.1 + i * .3, 0.97, -0.1), 0.08, 0.6, 'linen', ['#3a6aa0', '#a03a50', '#3a8a60', '#d0a040', '#7a4a90'][i], 8, rot=(90, 0, 0))
    scan(m, 'antique_ceramic_vase_01', (0.6, 0.9, 0.2)); scan(m, 'brass_pot_01', (1.05, 0.9, 0.3)); scan(m, 'ceramic_pot', (1.9, 0, 0.4))

def legs4(m, w, d, h, z=0, t=0.07, col=OAK):
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * w / 2, h / 2, z + sz * d / 2), (t, h, t), 'wood', col)

def house(m, w, d, floors, wall, seed, roof='roof'):
    r = np.random.default_rng(seed); H = 3.2 * floors
    m.box((0, 0.25, 0), (w + .2, 0.5, d + .2), 'stone', '#d0c8b8', 0.04)
    m.box((0, H / 2, 0), (w, H, d), 'plaster', wall, 0.05)
    for f in range(floors):
        y = f * 3.2; m.box((0, y + 3.15, 0), (w + .25, 0.22, d + .25), 'plaster', '#f0e8d8', 0.03)
        for sx in (-1, 1): m.box((sx * w / 2, y + 1.6, d / 2), (0.3, 3.2, 0.3), 'plaster', '#f0e8d8', 0.03)
        n = int(w // 2.2)
        for i in range(n):
            x = (i - (n - 1) / 2) * (w / n)
            for side in (0, 180):
                with m((0, 0, 0), (0, side, 0)):
                    if f == 0 and i == n // 2 and side == 0:
                        m.box((x, 1.2, d / 2 + .02), (1.3, 2.4, 0.1), 'darkwood'); m.box((x, 2.5, d / 2 + .06), (1.7, 0.25, 0.2), 'blocks', '#e0d8c8')
                        for g in (-1, 1): m.box((x + g * .75, 1.2, d / 2 + .06), (0.2, 2.4, 0.18), 'blocks', '#e0d8c8')
                        continue
                    lit = r.random() < .35
                    m.box((x, y + 1.7, d / 2 + .01), (1.0, 1.4, 0.06), 'lamp' if lit else 'plain', '#a06830' if lit else '#1e1a18', 0)
                    m.box((x, y + 0.95, d / 2 + .1), (1.3, 0.12, 0.25), 'blocks', '#e0d8c8'); m.box((x, y + 2.48, d / 2 + .08), (1.3, 0.16, 0.2), 'blocks', '#e0d8c8')
                    sc = ['#2a7a78', '#3a5a8a', '#8a3a2a', '#4a7a3a'][seed % 4]
                    for g in (-1, 1): m.box((x + g * .78, y + 1.7, d / 2 + .06), (0.5, 1.4, 0.05), 'wood', sc)
        for side in (90, 270):
            with m((0, 0, 0), (0, side, 0)):
                m.box((0, y + 1.7, w / 2 + .01), (1.0, 1.4, 0.06), 'plain', '#1e1a18', 0); m.box((0, y + .95, w / 2 + .1), (1.3, .12, .25), 'blocks', '#e0d8c8')
    if floors > 1:  # balcony
        m.box((0, 3.2, d / 2 + .6), (w * .6, 0.15, 1.2), 'darkwood')
        for i in range(13): m.box((-w * .3 + i * w * .05, 3.7, d / 2 + 1.15), (.05, .9, .05), 'darkwood', bev=0)
        m.box((0, 4.15, d / 2 + 1.15), (w * .62, .08, .1), 'darkwood')
        for g in (-1, 1): m.tube([(g * w * .25, 2.4, d / 2), (g * w * .25, 3.15, d / 2 + 1.0)], .06, 'darkwood', seg=4)
    rh = d * .32; o = 0.5
    for g in (1, -1):
        L = math.hypot(d / 2 + o, rh); m.box((0, H + rh / 2 - .05, g * (d / 4 + o / 2)), (w + 2 * o, 0.15, L + .1), roof, '#ffffff', 0.02, rot=(g * math.degrees(math.atan2(rh, d / 2 + o)), 0, 0))
    m.prism([(-d / 2, 0), (d / 2, 0), (0, rh)], w, 'plaster', wall, (0, H, 0), (0, 90, 0))
    m.tube([(-w / 2 - o, H + rh + .02, 0), (w / 2 + o, H + rh + .02, 0)], .12, roof, '#e0c0b0', 6)
    for i in range(int(w / .8)): m.box((-w / 2 + .4 + i * .8, H - .12, d / 2 + .25), (.1, .12, .6), 'darkwood', bev=0)

reg('town', 'house1', lambda m: house(m, 7, 6, 2, '#e88a70', 1)); reg('town', 'house2', lambda m: house(m, 6, 5.5, 1, '#70c0a8', 2))
reg('town', 'house3', lambda m: house(m, 8, 6, 2, '#f0c860', 3)); reg('town', 'house4', lambda m: house(m, 5, 5, 2, '#80a8d8', 4)); reg('town', 'house5', lambda m: house(m, 6.5, 5, 1, '#e8a0b0', 5))

@model('town')
def dome(m):
    m.cyl((0, 0, 0), 5, 0.6, 'marble', '#e8e0d0', 24); m.cyl((0, 0.6, 0), 3.6, 5, 'plaster', '#f0e0c0', 24)
    for p in ring(12, 4.5, 0.6): m.cyl(p, 0.25, 5, 'marble', '#f0e8d8', 10); m.box(p + UP * 5, (.7, .3, .7), 'marble', '#f0e8d8')
    m.cyl((0, 5.7, 0), 5, 0.7, 'marble', '#e8e0d0', 24); m.cyl((0, 6.4, 0), 4, 1.2, 'carved', '#ffffff', 24)
    m.lathe([(4 * math.cos(a) * (1 + .08 * math.sin(a * 2)), 4.6 * math.sin(a)) for a in np.linspace(0, 1.5708, 12)], (0, 7.6, 0), 'gold', GOLD, 32, mod=lambda A, R, Y: (R * (1 + .02 * np.cos(A * 16)), Y))
    m.lathe([(.3, 0), (.15, .5), (.25, .8), (.05, 1.4), (0, 2.4)], (0, 12.1, 0), 'gold', GOLD, 10)
    m.box((0, 2.1, 3.55), (1.8, 3, .3), 'bronze')

@model('town')
def hut(m):
    m.cyl((0, 0, 0), 2.2, 2.4, 'clay', '#e0c0a0', 16); m.box((0, 1.0, 2.15), (1.0, 2.0, .2), 'plain', '#1a1410', 0)
    m.lathe([(3.0, 2.0), (2.9, 2.2), (1.5, 3.5), (0.1, 4.8), (0, 4.9)], (0, 0, 0), 'thatch', '#ffffff', 18, mod=lambda A, R, Y: (R * (1 + .03 * np.sin(A * 9)), Y))
    m.lathe([(0, 2.3), (2.95, 2.0)], (0, 0, 0), 'thatch', '#807060', 18)
    for p in ring(8, 2.25): m.cyl(p, .08, 2.4, 'darkwood', seg=6)
    hoop(m, V(0, 1.6, 0), 2.23, .05, 'weave', '#ffffff', n=24)

@model('town')
def shack(m):
    for x in (-1.5, 1.5):
        for z in (-1.3, 1.3): m.cyl((x, -1, z), .1, 4.6, 'darkwood', seg=6)
    m.box((0, 1.0, 0), (3.4, .15, 3.0), 'planks'); m.box((0, 2.1, -1.3), (3, 2.2, .08), 'bamboo'); m.box((-1.5, 2.1, 0), (.08, 2.2, 2.6), 'bamboo'); m.box((1.5, 2.1, 0), (.08, 2.2, 2.6), 'bamboo')
    m.box((-0.8, 2.1, 1.3), (1.4, 2.2, .08), 'bamboo'); m.box((0, 3.5, 0), (4.0, .2, 3.8), 'thatch', rot=(10, 0, 3))
    for i in range(4): m.box((0.7, .2 + i * .22, 2.6 - i * .3), (1, .06, .3), 'planks')

@model('town')
def tent(m):
    for g in (1, -1):
        x, y = np.meshgrid(np.linspace(-1.5, 1.5, 9), np.linspace(0, 1, 7), indexing='ij')
        P = np.stack([g * (1.4 * (1 - y)) - g * .08 * np.sin(y * 3.14), y * 2.0, x], -1); v, t, uv = geo.grid(P); m.raw((v, t, uv * 4), 'cloth2', '#c8b898', uv='keep')
    m.raw((np.array([[-1.4, 0, -1.5], [1.4, 0, -1.5], [0, 2, -1.5]]), np.array([[0, 2, 1]]), np.array([[0, 0], [3, 0], [1.5, 3.]])), 'cloth2', '#b0a080', uv='keep')
    m.tube([(0, 2.02, -1.7), (0, 2.02, 1.7)], .04, 'wood', OAK, 6)
    for z in (-1.55, 1.55): m.cyl((0, 0, z), .04, 2.1, 'wood', OAK, 6)

@model('town')
def bedroll(m):
    m.box((0, .05, 0), (.8, .1, 1.9), 'linen', '#7a5a48', .04); m.tube([(-.4, .14, -.8), (.4, .14, -.8)], .12, 'linen', '#a89878', 10); m.box((0, .12, .3), (.82, .06, 1.2), 'weave', '#ffffff', .02)

@model('town')
def seatlog(m): m.tube([(-1, .22, 0), (0, .24, .03), (1, .22, 0)], .22, 'bark', '#d0c0b0', 10)

@model('town')
def palisade(m):
    r = np.random.default_rng(2)
    for i in range(12):
        x = -2.75 + i * .5; h = r.uniform(3.6, 4.4); m.cyl((x, -.3, 0), .25, h, 'bark', '#c8b8a8', 7, caps=False); m.cyl((x, h - .3, 0), .25, .6, 'wood', '#b09070', 7, r2=0)
    for y in (1, 2.8): m.box((0, y, -.3), (6, .2, .15), 'darkwood')

@model('town')
def tower(m):
    for x in (-1.5, 1.5):
        for z in (-1.5, 1.5): m.cyl((x, 0, z), .18, 8, 'bark', '#c8b8a8', 7)
    m.box((0, 5, 0), (3.8, .2, 3.8), 'planks')
    for k in range(4):
        with m((0, 0, 0), (0, k * 90, 0)):
            m.box((0, 5.6, 1.85), (3.8, 1.0, .1), 'planks'); m.tube([(-1.5, .5, 1.5), (1.5, 4.8, 1.5)], .08, 'darkwood', seg=5); m.tube([(1.5, .5, 1.5), (-1.5, 4.8, 1.5)], .08, 'darkwood', seg=5)
    with m((0, 8, 0), (0, 45, 0)): m.cyl((0, 0, 0), 3.2, 2.2, 'thatch', seg=4, r2=0)

@model('town')
def banner(m):
    m.cyl((0, 0, 0), .06, 5, 'darkwood', seg=8); m.box((0, 4.7, 0), (1.4, .06, .06), 'darkwood'); m.ball((0, 5.05, 0), .1, 'gold', GOLD, 8)
    m.drape((0, 3.6, .05), 1.2, 2.2, 'cloth2', '#ffffff', 4, .04); m.cyl((0, 3.8, .1), .3, .02, 'gold', GOLD, 12, rot=(90, 0, 0))

@model('town')
def dock(m):
    r = np.random.default_rng(3)
    for i in range(20): m.box((r.normal(0, .03), -.05, -3.8 + i * .4), (3.2, .1, .37), 'planks', tuple(np.ones(3) * r.uniform(.8, 1)))
    for z in (-3.8, 0, 3.8):
        for x in (-1.6, 1.6): m.cyl((x, -4, z), .16, 4.8, 'darkwood', seg=8); hoop(m, V(x, .5, z), .18, .04, 'linen', '#a89878', n=10)
    for x in (-1.2, 1.2): m.box((x, -.2, 0), (.2, .2, 8), 'darkwood')
    m.bake = dict(ground=False)

@model('town')
def boat(m):
    """A dugout canoe."""
    L, n = 4.5, 14; z = np.linspace(-1, 1, n); a = np.linspace(0, math.pi, 9); Z, A = np.meshgrid(z, a, indexing='ij'); w = .45 * np.sqrt(np.clip(1 - Z ** 2, 0, 1)) + .01
    P = np.stack([np.cos(A) * w, .45 - np.sin(A) * w * .9 + Z ** 4 * .25, Z * L / 2], -1)
    v, t, uv = geo.grid(P); m.raw((v, t, uv * [3, 1]), 'wood', '#8a5a38', uv='keep'); m.raw((v * [.92, 1, .98] + [0, .03, 0], t[:, ::-1], uv * [3, 1]), 'wood', '#6a4028', uv='keep')
    for q in (-1, 0, 1): m.box((0, .38, q), (.75, .04, .2), 'wood', OAK)
    m.tube([(.2, .5, -1.2), (.5, .6, .8)], .02, 'wood', OAK, 5); m.box((.52, .6, 1.0), (.16, .02, .5), 'wood', OAK, rot=(0, 8, 0))

@model('town')
def cart(m):
    m.box((0, .9, 0), (1.6, .1, 2.6), 'planks')
    for g in (-1, 1):
        m.box((g * .8, 1.2, 0), (.06, .5, 2.6), 'planks'); m.box((0, 1.2, g * 1.3), (1.6, .5, .06), 'planks'); m.tube([(g * .5, .85, 1.2), (g * .4, .5, 3.0)], .05, 'wood', OAK, 6)
        hoop(m, V(g * .95, .6, -.2), .58, .05, 'darkwood', '#ffffff', 'x'); hoop(m, V(g * .95, .6, -.2), .63, .02, 'steel', IRON, 'x')
        for i in range(8): a = i * .785; m.tube([(g * .95, .6, -.2), (g * .95, .6 + math.cos(a) * .58, -.2 + math.sin(a) * .58)], .025, 'wood', OAK, 4)
    scan(m, 'wine_barrel_01', (-.3, .95, -.6), s=.8); scan(m, 'wooden_crate_01', (.2, .95, .5), 20)

@model('town')
def minecart(m):
    m.box((0, .9, 0), (1.3, .8, 1.7), 'rust', '#c0b0a0', .03, taper=(1.2, 1.15)); m.box((0, 1.31, 0), (1.4, .02, 1.8), 'plain', '#151210', 0)
    for i in range(8): m.ball(((i % 3 - 1) * .4, 1.35, (i // 3 - 1) * .5), .22, 'cragrock', '#807870', 7, bump=.3, seed=i)
    for g in (-1, 1):
        for z in (-.55, .55): m.cyl((g * .6, .25, z), .25, .1, 'steel', IRON, 12, rot=(0, 0, -90 * g))
        m.box((g * .65, .05, 0), (.08, .1, 6), 'steel', '#6a6a70')
    for i in range(8): m.box((0, .0, -2.6 + i * .75), (1.8, .08, .25), 'darkwood')

@model('town')
def fountain(m):
    m.lathe([(0, 0), (2.2, 0), (2.3, .1), (2.3, .6), (2.4, .65), (2.4, .75), (2.1, .75), (2.05, .3), (0, .3)], (0, 0, 0), 'marble', '#e0d8c8', 28)
    m.cyl((0, .55, 0), 2.08, .02, 'glass', '#3a7a88', 28)
    m.lathe([(.5, .3), (.3, .8), (.25, 1.6), (1.1, 1.9), (1.15, 2.05), (1.0, 2.05), (.2, 1.95), (.15, 2.7), (.5, 2.9), (.5, 3.0), (0, 3.0)], (0, 0, 0), 'marble', '#e8e0d0', 20)
    m.ball((0, 3.25, 0), .25, 'gold', GOLD, 12)

@model('town')
def brazier(m):
    for p in ring(3, .4): m.tube([p, p * .5 + UP * .6, p * .8 + UP * 1.0], .035, 'steel', IRON, 5)
    m.lathe([(0, .85), (.3, .9), (.5, 1.1), (.55, 1.2), (.5, 1.2), (.3, 1.0), (0, .98)], (0, 0, 0), 'bronze', '#ffffff', 16); flame(m, (0, 1.1, 0), .45)

@model('town')
def well(m):
    m.lathe([(1.1, 0), (1.1, .9), (.85, .9), (.85, .2)], (0, 0, 0), 'stone', seg=16); m.cyl((0, .4, 0), .86, .02, 'glass', '#203038', 16)
    for g in (-1, 1): m.box((g * 1.0, 1.3, 0), (.12, 2.6, .12), 'darkwood'); m.box((0, 2.75, g * .45), (2.6, .08, 1.1), 'thatch', rot=(g * 30, 0, 0))
    m.tube([(-1, 2, 0), (1, 2, 0)], .06, 'wood', OAK, 6)

@model('town')
def sacks(m):
    for i, (x, y, z) in enumerate(((0, .25, 0), (.6, .25, .1), (.3, .65, .05), (-.5, .22, .4))): m.ball((x, y, z), (.35, .26, .28), 'linen', '#b8a080', 10, rot=(0, i * 50, 0), bump=.08, seed=i)

@model('town')
def weaponrack(m):
    for g in (-1, 1): m.box((g * .8, .8, 0), (.08, 1.6, .08), 'darkwood')
    for y in (.3, 1.3): m.box((0, y, 0), (1.7, .08, .08), 'darkwood')
    for i in range(5):
        x = -.6 + i * .3; m.tube([(x, 0, .25), (x, 2.0, .02)], .02, 'wood', OAK, 5); m.prism([(-.05, 0), (.05, 0), (0, .35)], .015, 'steel', '#c0c4c8', (x, 2.0, .02))
    scan(m, 'kite_shield', (1.3, 0, .2), -20, .8)

@model('town')
def signpost(m):
    m.cyl((0, 0, 0), .07, 2.6, 'darkwood', seg=6)
    for i, a in enumerate((20, -50, 160)):
        with m((0, 2.3 - i * .35, 0), (0, a, 0)): m.prism([(0, -.12), (.8, -.12), (.95, 0), (.8, .12), (0, .12)], .04, 'wood', '#c09868', (0, 0, .08))

@model('town')
def bridge(m):
    """Rope bridge, 12 m along z."""
    for i in range(30):
        z = -6 + i * .41; y = -1.0 * (1 - (z / 6) ** 2); m.box((0, y, z), (1.6, .05, .32), 'planks', bev=0, rot=(math.degrees(math.atan(-2 * z / 36)) * -1, 0, 0))
    for g in (-1, 1):
        for h in (0, 1.0): m.tube([(g * .8, h - (1.0 if h == 0 else .8) * (1 - (z / 6) ** 2), z) for z in np.linspace(-6, 6, 13)], .03, 'linen', '#a89878', 4)
        for z in (-6, 6): m.cyl((g * .85, -.5, z), .1, 1.8, 'darkwood', seg=6)
    m.bake = dict(ground=False, rays=4)

@model('town')
def cage(m):
    m.box((0, .05, 0), (1.8, .1, 1.8), 'rust'); m.box((0, 2.3, 0), (1.8, .1, 1.8), 'rust')
    for i in range(7):
        q = -.85 + i * .283
        for a, b in ((q, .85), (q, -.85), (.85, q), (-.85, q)): m.cyl((a, 0, b), .02, 2.3, 'steel', IRON, 5, caps=False)
    for y in (.8, 1.6):
        for g in (-1, 1): m.box((0, y, g * .85), (1.75, .04, .04), 'steel', IRON, 0); m.box((g * .85, y, 0), (.04, .04, 1.75), 'steel', IRON, 0)

@model('town')
def wreck(m):
    """The broken hull of a sky ship."""
    z = np.linspace(-1, 1, 16); a = np.linspace(-1.9, 1.9, 13); Z, A = np.meshgrid(z, a, indexing='ij'); w = 2.2 * np.sqrt(np.clip(1 - Z ** 2 * .9, 0, 1))
    P = np.stack([np.sin(A) * w, 2.4 - np.cos(A) * w, Z * 7], -1); v, t, uv = geo.grid(P)
    keep = geo.noise3(v[t].mean(1) * .5, 3) > -.25; t = t[keep]
    m.raw((v, t, uv * [6, 3]), 'planks', uv='keep'); m.raw((v, t[:, ::-1], uv * [6, 3]), 'planks', '#a09080', uv='keep')
    for i in range(1, 15, 2): m.tube(P[i], .1, 'darkwood', seg=5)
    m.tube([(0, 2, 0), (3, 7, 1)], [.2, .1], 'darkwood', seg=8); m.drape((2.5, 5, 1), 3, 2.5, 'cloth2', '#c8b8a0', 5, .15, (0, 30, 20))
    hoop(m, V(0, 2.4, -7), 1.2, .12, 'gold', GOLD, 'z')

@model('town')
def goblinhut(m):
    m.lathe([(1.6, 0), (1.5, 1.0), (1.0, 1.8), (0, 2.6)], (0, 0, 0), 'thatch', '#c0b090', 10, mod=lambda A, R, Y: (R * (1 + .1 * np.sin(A * 3 + Y * 2)), Y))
    m.box((0, .6, 1.45), (.8, 1.2, .3), 'plain', '#120e0a', 0)
    for i, p in enumerate(ring(7, 1.7)): m.tube([p, p * .6 + UP * 2.2, -p * .2 + UP * 3.2], .05, 'bark', '#b0a090', 4)
    skull(m, (0, 1.4, 1.35), 1.8)

@model('town')
def statue(m):
    """A robed guardian on a plinth."""
    plinth(m, 1.6, .8); sc = Sculpt(); f = figure(sc, 1.5, 'spear', (0, .8, 0)); sculpt(m, sc, .035, 3500, 'blocks', '#c8c0b0')
    m.tube([f(-.4, 0, .25), f(-.4, 2.3, .25)], .04, 'blocks', '#c8c0b0', 6); m.cyl(f(-.4, 2.3, .25), .09, .5, 'blocks', '#c8c0b0', 4, r2=0)

@model('town')
def idol(m):
    plinth(m, 1.4, .6, 'mossy', '#ffffff'); sc = Sculpt(); f = figure(sc, 1.3, 'hold', (0, .6, 0))
    sc.ball(f(0, 1.8, -.02), V(.16, .12, .16) * 1.3, .04); sculpt(m, sc, .035, 3000, 'cragrock', '#a8a898', bump=.01)
    m.ball(f(0, 1.18, .3), .14, 'gold', GOLD, 10)

@model('town')
def shrine(m):
    plinth(m, 2.4, .5, 'mossy', '#ffffff', 1.8)
    for g in (-1, 1): m.box((g * .9, 1.5, 0), (.35, 2, 1.2), 'mossy')
    m.box((0, 1.5, -.5), (2, 2, .3), 'mossy'); m.box((0, 2.65, 0), (2.6, .3, 1.8), 'blocks'); m.box((0, 3.1, 0), (2.2, .6, 1.5), 'blocks', taper=(.4, .4))
    sc = Sculpt(); figure(sc, .8, 'hold', (0, .5, 0)); sculpt(m, sc, .025, 1500, 'marble', '#d8d0c0')
    for i in range(5): m.cyl((-.6 + i * .3, .5, .6), .03, .12 + (i % 2) * .08, 'wax', '#f0e0c0', 6); m.ball((-.6 + i * .3, .66 + (i % 2) * .08, .6), (.015, .03, .015), 'glow', '#ffb050', 6)

@model('town')
def kingstatue(m):
    """Na N'buso crowned with tyrant teeth."""
    plinth(m, 5, 3, 'blocks', '#d8d0c0'); sc = Sculpt(); f = figure(sc, 5, 'raise', (0, 3, 0)); sculpt(m, sc, .12, 5000, 'bronze', '#ffffff')
    for p in ring(9, .55): m.cyl(f(0, 1.76, 0) + p, .1, .7, 'bone', BONE, 5, r2=0)

# ================================================================== tomb
for n, a, kw in [('clock', 'vintage_grandfather_clock_01', dict(s=1.2)), ('gate', 'large_iron_gate', dict(s=1.3)), ('gstatue', 'gothic_statue', dict(s=1.6)), ('candles', 'brass_candleholders', dict(s=1.3))]:
    reg('tomb', n, (lambda a, kw: lambda m: scan(m, a, **kw))(a, kw))

@model('tomb')
def pillar(m):
    m.box((0, .25, 0), (1.5, .5, 1.5), 'blocks', STONE, .04); m.lathe([(.7, .5), (.7, .65), (.58, .8), (.55, .9)], (0, 0, 0), 'blocks', STONE, 16)
    for i in range(4): m.cyl((0, .9 + i * 1.1, 0), .55 - i * .015, 1.08, 'carved' if i == 1 else 'blocks', STONE, 16, r2=.54 - i * .015)
    m.lathe([(.5, 5.3), (.6, 5.45), (.8, 5.7), (.8, 5.75)], (0, 0, 0), 'blocks', STONE, 16); m.box((0, 5.9, 0), (1.7, .3, 1.7), 'blocks', STONE, .04)

@model('tomb')
def brokenpillar(m):
    m.box((0, .25, 0), (1.5, .5, 1.5), 'mossy', '#ffffff', .04); m.cyl((0, .5, 0), .58, 1.6, 'mossy', seg=14); m.cyl((0, 2.1, 0), .56, .7, 'mossy', seg=9, r2=.3, rot=(8, 0, 10))
    m.cyl((1.4, .5, .6), .52, 1.1, 'mossy', seg=14, rot=(0, 30, 90)); m.cyl((-.6, .45, 1.6), .5, .9, 'mossy', seg=14, rot=(80, 0, 20))

@model('tomb')
def rubble(m):
    r = np.random.default_rng(21)
    for i in range(16):
        s = r.uniform(.15, .6); p = (r.normal(0, .7), s * .3 + max(0, .5 - i * .05), r.normal(0, .6)); m.box(p, (s * 1.4, s * .8, s), 'blocks', tuple(np.array([.75, .72, .66]) * r.uniform(.8, 1.1)), .03, rot=tuple(r.uniform(-30, 30, 3)))

@model('tomb')
def arch(m):
    for g in (-1, 1):
        m.box((g * 2.2, 1.8, 0), (1.0, 3.6, 1.2), 'temple'); m.box((g * 2.2, .3, 0), (1.3, .6, 1.5), 'blocks', STONE); m.box((g * 2.2, 3.6, 0), (1.25, .3, 1.45), 'blocks', STONE)
    for i in range(11):
        a = math.pi * (i + .5) / 11; m.box((math.cos(a) * 2.2, 3.7 + math.sin(a) * 2.2, 0), (.68, 1.0 + (i == 5) * .3, 1.2 + (i == 5) * .2), 'blocks', STONE, .03, rot=(0, 0, math.degrees(a) - 90))

@model('tomb')
def door(m):
    for g in (-1, 1): m.box((g * 1.6, 1.8, 0), (.7, 3.6, .9), 'carved')
    m.box((0, 3.9, 0), (4.2, .7, 1.1), 'blocks', STONE, .04); m.box((0, 4.45, 0), (3.2, .4, .9), 'blocks', STONE, .04)
    for g in (-1, 1):
        m.box((g * .62, 1.78, 0), (1.22, 3.55, .3), 'slabs', '#c8c0b0', .03)
        for y in (.9, 2.5): m.box((g * .62, y, .16), (.85, 1.2, .06), 'carved', '#d0c8b8')
        hoop(m, V(g * .2, 1.7, .22), .12, .025, 'gold', GOLD, 'z', 12)

@model('tomb')
def stairs(m):
    for i in range(8): m.slab(-1.7, 0, -i * .45 - .45, 1.7, (i + 1) * .28, -i * .45, 'slabs', '#d0c8b8', .02)
    for g in (-1, 1): m.prism([(0, 0), (3.6, 0), (3.6, 3.0), (0, .8)], .4, 'blocks', STONE, (g * 1.9, 0, 0), (0, 90, 0))

@model('tomb')
def sarcophagus(m):
    m.box((0, .1, 0), (1.8, .2, 3.2), 'blocks', STONE); m.box((0, .65, 0), (1.4, .9, 2.8), 'carved', '#ffffff', .03); m.box((0, 1.2, 0), (1.55, .2, 2.95), 'marble', '#c8c0b0', .04)
    m.box((0, 1.38, 0), (1.2, .2, 2.6), 'marble', '#c8c0b0', .04, taper=(.7, .9))
    sc = Sculpt(); figure(sc, 1.2, 'hold'); sculpt(m, sc, .03, 2000, 'gold', GOLD, (0, 1.5, 1.1), 1, rot=(-90, 0, 0))

@model('tomb')
def obelisk(m):
    plinth(m, 3.4, 1.0, 'blocks', '#605c58'); m.box((0, 6, 0), (2.0, 10, 2.0), 'cragrock', '#2a2a30', .05, taper=(.65, .65))
    with m((0, 11, 0), (0, 45, 0)): m.cyl((0, 0, 0), .92, 1.6, 'cragrock', '#2a2a30', 4, r2=0)
    for k in range(4):
        with m((0, 0, 0), (0, k * 90, 0)):
            for i in range(7): y = 2.5 + i * 1.1; z = 1.0 - (y - 1) / 10 * .35; m.box((0, y, z + .01), (.5 - (i % 3) * .12, .08, .04), 'glow', '#40c080', 0); m.box((0, y + .25, z), (.08, .4, .04), 'glow', '#40c080', 0)

@model('tomb')
def pedestal(m):
    plinth(m, 1.0, .3); m.lathe([(.35, .3), (.25, .5), (.22, 1.0), (.4, 1.15), (.42, 1.25), (0, 1.25)], (0, 0, 0), 'marble', '#c8c0b0', 16)
    m.box((0, 1.5, 0), (.3, .3, .3), 'carved', '#e0d0b0', .02, rot=(0, 30, 0), uvs=.3); m.mark('glow', (0, 1.5, 0))

@model('tomb')
def cube(m):
    m.box((0, 0, 0), (.3, .3, .3), 'carved', '#e0d0b0', .02, uvs=.3)
    for g in (-1, 1): m.box((0, g * .1, 0), (.31, .02, .31), 'gold', GOLD, 0)
    m.bake = dict(ground=False)

@model('tomb')
def altar(m):
    m.box((0, .15, 0), (3.4, .3, 2.0), 'blocks', STONE); m.box((0, .75, 0), (2.4, .9, 1.1), 'carved'); m.box((0, 1.3, 0), (2.8, .2, 1.4), 'marble', '#a09890', .04)
    m.cloth((0, 1.41, 0), .8, 1.4, .6, 'velvet', '#8a1a20'); skull(m, (0, 1.43, 0), 1.5)
    for g in (-1, 1):
        for i in range(3): h = .2 + i * .1; m.cyl((g * (.8 + i * .15), 1.4, (i - 1) * .3), .04, h, 'wax', '#e8dcc0', 8); m.ball((g * (.8 + i * .15), 1.44 + h, (i - 1) * .3), (.02, .04, .02), 'glow', '#ffb050', 6)

@model('tomb')
def devilface(m):
    m.box((0, 2, -.3), (4, 4, .6), 'temple')
    sc = Sculpt(); sc.ball((0, 2.1, 0), (1.3, 1.5, .6), .2); sc.ball((0, 2.2, .55), (.25, .4, .3), .15)
    for g in (-1, 1):
        sc.limb((g * .2, 2.75, .5), (g * .9, 3.0, .35), .15, .12, .1); sc.ball((g * .55, 2.55, .6), (.25, .14, .2), .05, sub=True); sc.chain([(g * .9, 3.2, .1), (g * 1.6, 3.8, .3), (g * 1.5, 4.7, .5)], [.3, .2, .04], .1)
        sc.ball((g * .9, 1.9, .35), .35, .2)
    for i in range(7): sc.limb(((i - 3) * .3, 1.0, .3), ((i - 3) * .25, .1 + abs(i - 3) * .15, .4), .18, .04, .08)
    sc.ball((0, 1.45, .5), (.6, .5, .6), .05, sub=True)
    sculpt(m, sc, .05, 5000, 'cragrock', '#6a8a70', bump=.02); m.ball((0, 1.45, .25), (.62, .52, .2), 'plain', '#000000', 14)
    for g in (-1, 1): m.ball((g * .55, 2.55, .45), .1, 'glow', '#ff3010', 8)

@model('tomb')
def urn(m):
    m.lathe([(0, 0), (.3, 0), (.32, .1), (.25, .15), (.55, .6), (.6, .9), (.45, 1.3), (.25, 1.45), (.32, 1.6), (.3, 1.65), (0, 1.6)], (0, 0, 0), 'clay', '#e0a080', 20)
    hoop(m, V(0, .9, 0), .6, .03, 'gold', GOLD, n=24); hoop(m, V(0, 1.3, 0), .45, .025, 'plain', '#2a5a8a', n=24); m.lathe([(.3, 1.62), (.2, 1.75), (.05, 1.8), (.08, 1.9), (0, 1.95)], (0, 0, 0), 'gold', GOLD, 12)

@model('tomb')
def amphora(m): m.lathe([(0, 0), (.12, 0), (.3, .4), (.28, .65), (.1, .85), (.13, 1.0), (0, .98)], (0, 0, 0), 'clay', '#d09070', 14)

@model('tomb')
def shards(m):
    r = np.random.default_rng(4)
    for i in range(10): m.box((r.normal(0, .3), .02, r.normal(0, .3)), (r.uniform(.06, .16), .02, r.uniform(.06, .14)), 'clay', '#d09070', 0, rot=(r.uniform(-20, 20), r.uniform(0, 180), 0))

@model('tomb')
def hoard(m):
    m.lathe([(3.2, -.1), (2.6, .3), (1.6, .9), (.7, 1.4), (0, 1.55)], (0, 0, 0), 'coins', '#ffffff', 28, mod=lambda A, R, Y: (R * (1 + .12 * np.sin(A * 3) + .06 * np.sin(A * 7)), Y * (1 + .1 * np.sin(A * 4))))
    scan(m, 'treasure_chest', (1.8, .3, 1.6), 30); scan(m, 'brass_goblets', (-1.5, .75, 1.2), s=1.5); scan(m, 'kite_shield', (-2.2, .2, -.5), 60, .8)
    r = np.random.default_rng(5)
    for i in range(14):
        a = r.uniform(0, 6.28); d = r.uniform(.5, 2.6); m.ball((math.cos(a) * d, 1.55 * (1 - d / 3.2) + .05, math.sin(a) * d), .08, 'crystal', ['#ff2040', '#20c0ff', '#30e070'][i % 3], 6)

@model('tomb')
def coins(m): m.lathe([(.7, 0), (.5, .12), (.2, .25), (0, .28)], (0, 0, 0), 'coins', '#ffffff', 14, mod=lambda A, R, Y: (R * (1 + .15 * np.sin(A * 3)), Y))

@model('tomb')
def throne(m):
    m.box((0, .15, 0), (2.6, .3, 2.2), 'blocks', '#807870'); m.box((0, .45, 0), (2.0, .3, 1.7), 'blocks', '#807870')
    m.box((0, .9, 0), (1.2, .6, 1.0), 'marble', '#504850', .04); m.box((0, 2.0, -.45), (1.3, 2.4, .25), 'marble', '#504850', .04, taper=(.7, 1))
    for g in (-1, 1): m.box((g * .65, 1.2, 0), (.2, .8, 1.0), 'marble', '#504850', .04); skull(m, (g * .65, 1.6, .4), 1.6)
    for i in range(7): a = (i - 3) * .3; m.tube([(math.sin(a) * .4, 2.8, -.45), (math.sin(a) * 1.3, 2.8 + math.cos(a) * 1.2, -.5)], [.08, .01], 'bone', BONE, 6)
    skull(m, (0, 3.15, -.4), 2.6, eyes='#ff4020')
    for i in range(6): skull(m, (-1 + i * .4, .6 if abs(i - 2.5) < 2 else .3, .95 if abs(i - 2.5) > 2 else .75), 1.3, (i - 3) * 10)

@model('tomb')
def mirror(m):
    m.box((0, .15, 0), (2.2, .3, .8), 'marble', '#807888'); m.box((0, 1.9, 0), (1.5, 3.0, .08), 'mirror', '#c0c8d8', 0)
    for g in (-1, 1): m.box((g * .85, 1.9, 0), (.22, 3.3, .25), 'gold', GOLD, .04); m.ball((g * .85, 3.65, 0), .16, 'gold', GOLD)
    m.box((0, 3.5, 0), (1.9, .25, .25), 'gold', GOLD, .04); m.box((0, .38, 0), (1.9, .2, .25), 'gold', GOLD, .04); m.ball((0, 3.8, 0), (.3, .3, .1), 'crystal', '#a060ff')

@model('tomb')
def crystal(m):
    r = np.random.default_rng(6); m.ball((0, .1, 0), (.8, .35, .7), 'cragrock', '#706870', 10, bump=.2)
    for i in range(8):
        h = r.uniform(.6, 1.8) if i else 2.4; a = i * 2.4
        with m((math.cos(a) * .3 * (i > 0), .1, math.sin(a) * .3 * (i > 0)), (math.sin(a) * 30 * (i > 0), 0, -math.cos(a) * 30 * (i > 0))):
            m.cyl((0, 0, 0), h * .13, h * .75, 'crystal', '#70b0ff', 6, caps=False); m.cyl((0, h * .75, 0), h * .13, h * .25, 'crystal', '#90c8ff', 6, r2=0, caps=False)

@model('tomb')
def gear(m):
    """A great cog standing in the xy plane, centred on the origin."""
    n = 20; pts = []
    for i in range(n):
        for f, R in ((0, 2.6), (.15, 3.0), (.5, 3.0), (.65, 2.6)): a = (i + f) / n * 6.2832; pts.append((math.cos(a) * R, math.sin(a) * R))
    m.prism(pts, .5, 'bronze', '#ffffff', bev=.03)
    for g in (-1, 1):
        hoop(m, V(0, 0, g * .27), 2.1, .08, 'steel', IRON, 'z', 32); m.cyl((0, 0, g * .25 - (.15 if g < 0 else 0)), .6, .15, 'steel', IRON, 16, rot=(90, 0, 0))
        for i in range(6): a = i * 60; m.box((math.cos(math.radians(a)) * 1.3, math.sin(math.radians(a)) * 1.3, g * .27), (1.6, .2, .08), 'steel', IRON, rot=(0, 0, a))
    m.bake = dict(ground=False)

@model('tomb')
def console(m):
    m.box((0, .5, 0), (1.8, 1.0, .8), 'bronze', '#ffffff', .04); m.box((0, 1.1, 0), (1.8, .15, .9), 'steel', '#5a5a60', .03, rot=(20, 0, 0))
    for i, c in enumerate(('#e03020', '#3060e0', GOLD)):
        x = (i - 1) * .55; m.tube([(x, 1.1, 0), (x, 1.7, .15 * (i - 1))], .025, 'steel', '#a0a0a8', 6); m.ball((x, 1.72, .15 * (i - 1)), .08, 'gloss', c, 10)
        m.cyl((x, .55, .4), .18, .05, 'gold', GOLD, 5 if i == 2 else 16, rot=(90, 0, 0))

@model('tomb')
def orrery(m):
    m.lathe([(.8, 0), (.7, .2), (.2, .4), (.15, 1.4), (.3, 1.5)], (0, 0, 0), 'bronze', seg=16); c = V(0, 2.6, 0); m.ball(c, .3, 'glow', '#ffb040', 14)
    for i, (R, col) in enumerate(((.7, '#c06040'), (1.1, '#4080c0'), (1.5, '#d0b080'), (1.9, '#60a070'))):
        with m(c, (i * 25 - 30, i * 50, i * 15)):
            hoop(m, V(0, 0, 0), R, .025, 'gold', GOLD, n=40); a = i * 1.7; m.ball((math.cos(a) * R, 0, math.sin(a) * R), .1 + i * .03, 'gloss', col, 12)

@model('tomb')
def anvil(m):
    m.cyl((0, 0, 0), .4, .55, 'bark', '#c0a890', 12); m.box((0, .62, 0), (.5, .14, .35), 'steel', IRON); m.box((0, .78, 0), (.3, .2, .2), 'steel', IRON); m.box((0, .95, 0), (.8, .18, .3), 'steel', '#4a4a50', .02)
    m.cyl((.4, .97, 0), .13, .4, 'steel', '#4a4a50', 8, r2=.01, rot=(0, 0, -90)); scan(m, 'ornate_war_hammer', (-.1, 1.05, 0), rot=(0, 30, 90))

@model('tomb')
def forge(m):
    m.box((0, .5, 0), (3.4, 1.0, 2.4), 'stone', '#a09890', .05); m.box((0, 1.02, .1), (2.6, .06, 1.6), 'lava', '#ffffff', 0)
    m.box((0, 2.2, -.9), (3.4, 2.6, .6), 'stone', '#a09890'); m.box((0, 3.6, -.2), (3.6, 1.4, 2.2), 'stone', '#908880', .05, taper=(.4, .5)); m.box((0, 6, -.2), (1.4, 3.6, 1.1), 'stone', '#908880')
    for g in (-1, 1): m.box((g * 1.55, 2, .7), (.3, 2, .3), 'steel', IRON)
    m.mark('fire', (0, 1.2, .1))

@model('tomb')
def cauldron(m):
    m.lathe([(0, .3), (.5, .35), (.85, .7), (.9, 1.0), (.75, 1.35), (.82, 1.42), (.72, 1.42), (.7, 1.2)], (0, 0, 0), 'steel', '#2a2a2e', 20); m.cyl((0, 1.22, 0), .72, .02, 'glow', '#40e050', 20)
    for p in ring(3, .6): m.tube([p * 1.2, p + UP * .6], .06, 'steel', IRON, 5)
    flame(m, (0, .1, 0), .5)

@model('tomb')
def torch(m):
    """Wall sconce; the wall is at z=0."""
    m.box((0, 0, .02), (.15, .4, .04), 'steel', IRON); m.tube([(0, -.1, 0), (0, -.05, .25), (0, .05, .3)], .02, 'steel', IRON, 5)
    m.cyl((0, -.2, .3), .03, .5, 'wood', WALNUT, 6, r2=.05); m.cyl((0, .28, .3), .06, .1, 'plain', '#201810', 8); m.mark('fire', (0, .42, .3)); m.bake = dict(ground=False)

@model('tomb')
def candlestand(m):
    m.lathe([(.25, 0), (.2, .05), (.04, .15), (.03, 1.3), (.15, 1.4), (0, 1.42)], (0, 0, 0), 'steel', IRON, 10)
    for i, p in enumerate([V(0, 0, 0)] + ring(4, .12)):
        h = .15 + (i % 3) * .08; m.cyl(p + UP * 1.41, .03, h, 'wax', '#e8dcc0', 8); m.ball(p + UP * (1.45 + h), (.015, .035, .015), 'glow', '#ffb050', 6)
    m.mark('light', (0, 1.9, 0))

@model('tomb')
def candlepile(m):
    r = np.random.default_rng(8)
    for i in range(9):
        p = V(r.normal(0, .18), 0, r.normal(0, .18)); h = r.uniform(.08, .35); m.cyl(p, .035, h, 'wax', '#e8dcc0', 8); m.ball(p + UP * (h + .04), (.015, .03, .015), 'glow', '#ffb050', 6)

@model('tomb')
def chains(m):
    for i in range(24): hoop(m, V(0, -i * .12, 0), .06, .015, 'steel', IRON, 'z' if i % 2 else 'x', 8, 4)
    m.bake = dict(ground=False, rays=4)

@model('tomb')
def spikes(m):
    m.box((0, .03, 0), (2, .06, 2), 'rust')
    for i in range(16): m.cyl(((i % 4 - 1.5) * .48, .05, (i // 4 - 1.5) * .48), .07, .5, 'steel', '#8a8a90', 5, r2=0)

@model('tomb')
def tablet(m):
    m.box((0, .15, 0), (1.8, .3, .8), 'blocks', STONE); m.prism([(-.7, 0), (.7, 0), (.7, 1.8), (.4, 2.2), (-.4, 2.2), (-.7, 1.8)], .3, 'carved', '#ffffff', (0, .3, 0), bev=.03)

@model('tomb')
def pool(m):
    m.lathe([(2.0, 0), (2.0, .4), (1.7, .45), (1.65, .1)], (0, 0, 0), 'blocks', '#909890', 8); m.cyl((0, .28, 0), 1.68, .02, 'glow', '#1a6a50', 8)

@model('tomb')
def bottle(m):
    plinth(m, .7, 1.0); m.lathe([(0, 1.0), (.15, 1.0), (.2, 1.2), (.18, 1.35), (.06, 1.5), (.06, 1.65), (0, 1.65)], (0, 0, 0), 'crystal', '#c08040', 14); m.cyl((0, 1.63, 0), .05, .08, 'wood', OAK, 8)

@model('tomb')
def dolls(m):
    m.box((0, 1.0, 0), (1.6, .06, .4), 'darkwood'); legs4(m, 1.4, .3, 1.0)
    for i, c in enumerate(('#c8a860', '#a06040', '#8a8090')):
        x = (i - 1) * .45; m.cyl((x, 1.03, 0), .12, .25, 'linen', c, 8, r2=.06); m.ball((x, 1.36, 0), .1, 'linen', '#d8c8b0', 10)
        for g in (-1, 1): m.ball((x + g * .035, 1.38, .09), .015, 'plain', '#101010', 6); m.tube([(x + g * .06, 1.22, 0), (x + g * .18, 1.1, .05)], .025, 'linen', c, 5)

@model('tomb')
def chariot(m):
    m.box((0, .8, 0), (1.6, .1, 1.4), 'bronze'); m.lathe([(.9, .8), (.95, 1.8), (.88, 1.8), (.85, .85)], (0, 0, 0), 'bronze', seg=20, mod=lambda A, R, Y: (np.where(np.cos(A) < -.3, R * .3, R), np.where(np.cos(A) < -.3, .85, Y)))
    for g in (-1, 1):
        hoop(m, V(g * 1.05, .75, 0), .72, .06, 'gold', GOLD, 'x', 24)
        for i in range(8): a = i * .785; m.tube([(g * 1.05, .75, 0), (g * 1.05, .75 + math.cos(a) * .7, math.sin(a) * .7)], .03, 'bronze', seg=4)
    m.tube([(0, .8, .7), (0, .9, 2.5), (0, 1.3, 3.2)], .06, 'bronze', seg=6)

@model('tomb')
def gravityring(m):
    hoop(m, V(0, 3.2, 0), 3.0, .35, 'carved', '#ffffff', 'z', 40, 8); hoop(m, V(0, 3.2, 0), 2.62, .05, 'glow', '#8060ff', 'z', 40, 4); m.box((0, .2, 0), (3, .4, 1.4), 'blocks', STONE)

@model('tomb')
def mastodon(m):
    plinth(m, 3, .6, d=4.5); sc = Sculpt(); o = V(0, .6, 0); f = lambda x, y, z: o + V(x, y, z)
    sc.ball(f(0, 2.2, 0), (1.1, 1.15, 1.7), .4); sc.ball(f(0, 2.7, 1.6), (.8, .85, .8), .3); sc.chain([f(0, 2.4, 2.2), f(0, 1.5, 2.6), f(0, .8, 2.6), f(0, .6, 3.0)], [.35, .25, .18, .14], .15)
    for g in (-1, 1):
        for z in (-1, 1): sc.limb(f(g * .6, 1.8, z), f(g * .6, .2, z), .42, .38, .2)
        sc.ball(f(g * .85, 2.7, 1.3), (.12, .7, .55), .1); m.tube([f(g * .4, 2.1, 2.1), f(g * .7, 1.4, 2.8), f(g * .6, 1.6, 3.6), f(g * .3, 2.3, 3.9)], [.16, .13, .09, .02], 'gold', '#f0d080', 8, n=12)
    sculpt(m, sc, .08, 5000, 'gold', GOLD)

def beastidol(m, kind, mat='cragrock', col='#a8a898'):
    plinth(m, 1.8, .6, 'mossy', '#ffffff'); sc = Sculpt(); f = lambda x, y, z: V(x, y + .6, z)
    if kind == 'frog':
        sc.ball(f(0, .6, 0), (.75, .6, .8), .2); sc.ball(f(0, 1.0, .45), (.6, .4, .5), .2)
        for g in (-1, 1): sc.ball(f(g * .35, 1.35, .5), .18, .08); sc.ball(f(g * .65, .35, -.3), (.3, .35, .55), .1); sc.limb(f(g * .4, .6, .5), f(g * .5, .05, .75), .14, .12, .08)
        sc.ball(f(0, .88, .95), (.45, .04, .3), .03, sub=True)
    elif kind == 'snail':
        sc.limb(f(0, .2, -1), f(0, .3, .8), .2, .3, .15); sc.limb(f(0, .3, .8), f(0, .9, 1.1), .25, .18, .1)
        for i in range(14): a = i * .6; R = .7 * (1 - i / 16); sc.ball(f(0, 1.0 + math.sin(a) * R * .8, -.2 + math.cos(a) * R * .8), (.4 * (1 - i / 18), R * .6, R * .6), .08)
        for g in (-1, 1): sc.limb(f(g * .08, 1.0, 1.15), f(g * .25, 1.4, 1.3), .05, .04, .03); sc.ball(f(g * .25, 1.42, 1.3), .08, .02)
    elif kind == 'monkey':
        sc.ball(f(0, .7, 0), (.4, .55, .35), .15); sc.ball(f(0, 1.45, .1), .32, .1); sc.ball(f(0, 1.38, .38), (.18, .14, .15), .06)
        for g in (-1, 1):
            sc.chain([f(g * .35, 1.0, 0), f(g * .7, 1.3, .1), f(g * .6, 1.8, .2)], [.13, .1, .09], .06); sc.chain([f(g * .35, .8, 0), f(g * .7, .7, .3), f(g * .5, .9, .6)], [.12, .1, .08], .06)
            sc.chain([f(g * .25, .4, 0), f(g * .55, .4, .4), f(g * .4, .08, .5)], [.16, .13, .1], .06); sc.ball(f(g * .33, 1.5, .05), .1, .03)
        sc.chain([f(0, .3, -.3), f(0, .5, -.8), f(.3, 1.2, -.9), f(.2, 1.6, -.6)], [.08, .07, .06, .04], .05)
    elif kind == 'bird':
        sc.ball(f(0, 1.5, 0), (.35, .4, .6), .15); sc.chain([f(0, 1.7, .4), f(0, 2.2, .6), f(0, 2.6, .45), f(0, 2.9, .6)], [.16, .1, .09, .14], .08); sc.limb(f(0, 2.9, .7), f(0, 2.75, 1.3), .08, .02, .03)
        for g in (-1, 1): sc.chain([f(g * .15, 1.3, 0), f(g * .15, .7, -.1), f(g * .15, 0, 0)], [.08, .05, .05], .04); sc.ball(f(g * .35, 1.55, -.1), (.1, .3, .55), .06)
    elif kind == 'cat':
        sc.ball(f(0, .5, -.3), (.45, .5, .55), .2); sc.limb(f(0, .6, -.1), f(0, 1.2, .25), .38, .3, .2); sc.ball(f(0, 1.6, .4), .28, .1); sc.ball(f(0, 1.52, .65), (.14, .11, .14), .06)
        for g in (-1, 1):
            sc.limb(f(g * .2, 1.1, .35), f(g * .22, .05, .5), .12, .1, .06); sc.limb(f(g * .17, 1.8, .35), f(g * .22, 2.0, .33), .08, .02, .03)
            for i in range(3): sc.chain([f(g * .25, 1.3, .1 - i * .15), f(g * .6, 1.7 + i * .1, .1 - i * .2), f(g * .7, 2.0 + i * .1, .4 - i * .2)], [.07, .06, .06], .04)
    elif kind == 'hare':
        sc.ball(f(0, .5, 0), (.4, .5, .45), .15); sc.ball(f(0, 1.15, .2), .28, .1)
        for g in (-1, 1): sc.limb(f(g * .12, 1.35, .1), f(g * .25, 2.0, -.05), .09, .05, .04); sc.ball(f(g * .3, .2, .1), (.18, .2, .35), .08)
        sc.limb(f(0, 1.35, .35), f(0, 1.8, .6), .06, .015, .03)
    elif kind == 'serpent':
        pts = [f(math.cos(a) * (.7 - a * .04), .15 + a * .03, math.sin(a) * (.7 - a * .04)) for a in np.linspace(0, 9, 20)] + [f(0, .9, 0), f(0, 1.5, -.1), f(0, 1.9, .2)]
        sc.chain(pts, [.18] * 23, .06); sc.ball(f(0, 1.95, .4), (.2, .15, .32), .06); sc.ball(f(0, 1.7, .05), (.45, .4, .08), .1)
    elif kind == 'bear':
        sc.ball(f(0, .6, 0), (.55, .6, .5), .2); sc.ball(f(0, 1.35, .1), .42, .12); sc.ball(f(0, 1.28, .5), .14, .05)
        for g in (-1, 1): sc.ball(f(g * .35, 1.7, .05), .18, .05); sc.limb(f(g * .45, .9, .1), f(g * .6, .5, .5), .15, .13, .08); sc.ball(f(g * .35, .15, .35), (.2, .16, .28), .08)
    sculpt(m, sc, .04, 3000, mat, col, bump=.012)

for k in ('frog', 'snail', 'monkey', 'bird', 'cat', 'hare', 'serpent', 'bear'): reg('tomb', 'idol_' + k, (lambda k: lambda m: beastidol(m, k))(k))

@model('tomb')
def warrior(m):
    sc = Sculpt(); f = figure(sc, 1.05, 'spear'); sc.ball(f(0, 1.74, 0), (.13, .1, .14), .03); sc.ball(f(0, 1.3, .03), (.23, .2, .16), .04)
    sculpt(m, sc, .025, 2200, 'clay', '#d8a080'); m.tube([f(-.4, 0, .25), f(-.4, 2.2, .25)], .025, 'wood', WALNUT, 5); m.cyl(f(-.4, 2.2, .25), .05, .3, 'bronze', seg=4, r2=0)

@model('tomb')
def crocman(m):
    """The man carrying the crocodile, at Camp Righteous."""
    plinth(m, 6, 1.5, 'mossy', '#ffffff'); sc = Sculpt(); f = figure(sc, 4.5, 'raise', (0, 1.5, 0)); y = 1.5 + 4.5 * 2.05
    sc.chain([(-7, y - 1.5, 0), (-4, y - .3, 0), (0, y + .3, 0), (3, y + .2, 0), (6.5, y - .2, 0)], [.15, .7, 1.2, .8, .35], .5)
    for x in (-1.5, 2):
        for g in (-1, 1): sc.limb((x, y, g * .8), (x + .3, y - 1.3, g * 1.6), .35, .2, .2)
    sculpt(m, sc, .16, 6000, 'cragrock', '#a0a890', bump=.05)

@model('tomb')
def ziggurat(m):
    for i in range(5):
        w = 24 - i * 4.2; m.box((0, i * 3 + 1.5, 0), (w, 3, w), 'mossy', '#ffffff', .1); m.box((0, i * 3 + 2.9, 0), (w + .4, .3, w + .4), 'blocks', '#a8a090', .05)
    for i in range(30): m.box((0, (i + 1) * .5 - 1.5, 13.5 - i * .36), (4, 3, .4), 'blocks', '#b0a898', 0)
    m.box((0, 17, -1), (5, 4, 4), 'carved'); m.box((0, 19.3, -1), (6, .6, 5), 'blocks', '#a8a090'); m.box((0, 20.5, -1), (3.5, 2, 1), 'carved'); m.box((0, 16.4, 1.02), (1.8, 2.8, .1), 'plain', '#0c0a08', 0)
    m.bake = dict(rays=6, dist=4)

@model('tomb')
def ruinwall(m):
    r = np.random.default_rng(12)
    for i in range(8):
        h = int(2 + 3 * math.sin(i * .5 + 1) + r.integers(0, 2))
        for j in range(max(1, h)): m.box((-3.5 + i + (j % 2) * .3, .3 + j * .6, r.normal(0, .03)), (.98, .58, .8), 'mossy', tuple(np.ones(3) * r.uniform(.85, 1)), .04)
    hangers(m, [(-1, 2.6, .45), (.5, 2.2, .45)], 3, 2.0)

@model('tomb')
def earthmote(m):
    sc = Sculpt(); sc.limb((0, 0, 0), (1, -14, 0), 9, 1, 2); sc.ball((0, 0, 0), (11, 3, 10), 2); sc.ball((0, 30, 0), (40, 28, 40), .5, sub=True)
    v, t = sc.mesh(.8, lambda p: geo.noise3(p * .2, 5) * 1.2, pad=3); v, t = fast_simplification.simplify(v.astype(np.float32), t.astype(np.int32), .6); m.raw((v, t, v[:, :2]), 'cragrock', '#a09080')
    with m((0, 1.5, 0)): broadleaf(m, 12, 5, 'spray', 9, n=0, size=.01, bark='#d8d0c8', bare=True, mat='cragrock', girth=.06)
    m.ball((0, -3, 9.5), (1.5, 2, 1), 'plain', '#0a0808'); m.bake = dict(ground=False, rays=6)

@model('tomb')
def skullpile(m):
    r = np.random.default_rng(13)
    for j, n in enumerate((9, 6, 3, 1)):
        for p in ring(n, n * .09, j * .2, j): skull(m, p, 1.6, math.degrees(math.atan2(p[0], p[2])) + r.normal(0, 15))

# ================================================================== arms, grip at the origin, pointing +y, edge toward +z
def grip(m, L=.2, r=.016): m.cyl((0, -L / 2, 0), r, L, 'leather', '#5a3a28', 8)
def arms(f):
    def w(m): f(m); m.bake = dict(ground=False, rays=4)
    reg('arms', f.__name__, w); return f
def blade(m, L, w, y0=.1, col='#c8ccd0', curve=0.0):
    n = 8; G = []
    for i in range(n + 1):
        t = i / n; ww = w * (1 - t ** 4 * .98) * (1 - .25 * t); z = curve * t * t; G.append([(0, y0 + L * t, z - ww), (.006, y0 + L * t, z), (0, y0 + L * t, z + ww), (-.006, y0 + L * t, z), (0, y0 + L * t, z - ww)])
    v, tr, uv = geo.grid(np.array(G)); m.raw((v, tr, uv), 'steel', col, smooth=False)

@arms
def sword(m): grip(m); m.box((0, .1, 0), (.03, .03, .22), 'gold', GOLD, .008); m.ball((0, -.12, 0), .028, 'gold', GOLD, 8); blade(m, .85, .028)
@arms
def dagger(m): grip(m, .12, .014); m.box((0, .065, 0), (.025, .02, .1), 'steel', '#8a8a90', .005); blade(m, .3, .022)
@arms
def scimitar(m): grip(m); m.box((0, .1, 0), (.03, .03, .16), 'gold', GOLD, .008); blade(m, .75, .035, curve=-.15)
@arms
def flameblade(m): grip(m, .3); m.box((0, .15, 0), (.04, .04, .3), 'gold', GOLD, .01); blade(m, 1.1, .04, .15, '#ffb080'); m.box((0, .65, 0), (.016, .9, .02), 'glow', '#ff6010', 0)
@arms
def axe(m):
    m.cyl((0, -.2, 0), .02, .9, 'wood', WALNUT, 8); m.prism([(0, -.06), (.12, -.08), (.24, -.18), (.27, 0), (.24, .18), (.12, .08), (0, .06)], .025, 'steel', '#a8acb0', (0, .58, 0), (0, -90, 0), .006)
@arms
def greataxe(m):
    m.cyl((0, -.4, 0), .025, 1.5, 'darkwood', seg=8)
    for g in (-90, 90): m.prism([(0, -.08), (.15, -.1), (.32, -.26), (.37, 0), (.32, .26), (.15, .1), (0, .08)], .03, 'steel', '#a8b8c8', (0, .95, 0), (0, g, 0), .008)
@arms
def mace(m): scan(m, 'ornate_medieval_mace', (0, -.12, 0), s=1.3)
@arms
def hammer(m):
    m.cyl((0, -.25, 0), .022, .95, 'wood', WALNUT, 8); m.box((0, .68, 0), (.13, .14, .3), 'steel', '#8a8c90', .02); m.box((0, .68, 0), (.14, .15, .06), 'gold', GOLD, .01)
@arms
def club(m): m.tube([(0, -.15, 0), (0, .3, 0), (.01, .7, 0)], [.025, .05, .08], 'bark', '#c0a080', 8)
@arms
def spear(m):
    m.cyl((0, -.8, 0), .017, 1.9, 'wood', OAK, 6); m.cyl((0, 1.05, 0), .022, .1, 'leather', '#8a3a28', 6); blade(m, .4, .045, 1.12)
@arms
def staff(m):
    m.tube([(0, -.9, 0), (.015, -.3, 0), (-.01, .3, .01), (0, .8, 0), (.05, .95, 0), (0, 1.08, 0), (-.06, 1.0, 0)], [.02, .022, .022, .025, .025, .02, .012], 'bark', '#c8a888', 6, n=16); m.ball((0, .97, 0), .05, 'crystal', '#60c0ff', 8)
@arms
def lichstaff(m): m.cyl((0, -.9, 0), .02, 1.9, 'steel', '#2a2a30', 8); skull(m, (0, 1.0, 0), 1.1, eyes='#60ff60'); hoop(m, V(0, .98, 0), .05, .015, 'gold', GOLD, n=10)
@arms
def bow(m):
    pts = [(0, y, -.16 * (y / .7) ** 2 + .03 * math.sin(abs(y) / .7 * 3.14)) for y in np.linspace(-.7, .7, 13)]
    m.tube(pts, [.008 + .012 * (1 - abs(p[1]) / .7) for p in pts], 'wood', '#7a4a2a', 6); m.tube([pts[0], pts[-1]], .003, 'plain', '#e0d8c8', 3, caps=False)
@arms
def shield(m): scan(m, 'kite_shield', (0, -.45, 0), s=.7)
@arms
def buckler(m):
    with m((0, 0, 0), (90, 0, 0)): m.lathe([(0, -.02), (.32, -.02), (.33, 0), (.25, .04), (0, .07)], (0, 0, 0), 'wood', '#8a5a3a', 20); hoop(m, V(0, 0, 0), .33, .02, 'steel', '#8a8a90'); m.ball((0, .07, 0), (.08, .05, .08), 'steel', '#a0a0a8', 10)
@arms
def tome(m): m.box((0, 0, 0), (.05, .26, .2), 'leather', '#6a2a3a', .008); m.box((0, 0, .005), (.04, .24, .195), 'plain', '#e8dcc0', 0); m.box((0, 0, 0), (.056, .08, .08), 'gold', GOLD, 0)
@arms
def arrow(m): m.cyl((0, -.4, 0), .006, .8, 'wood', '#c8a878', 4); m.cyl((0, .4, 0), .015, .06, 'steel', '#a0a0a8', 4, r2=0); m.box((0, -.33, 0), (.05, .1, .003), 'plain', '#e8e8e0', 0)

if __name__ == '__main__':
    a = args(); pv = 'preview' in a; groups = [g for g in a if g in REG] or list(REG)
    for g in groups:
        bl.reset(); ms = []
        for f in REG[g]:
            m = Model(f.__name__); f(m); ms.append(m)
        export(g, ms, preview=pv, rays=10)
