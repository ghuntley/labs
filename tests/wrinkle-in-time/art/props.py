"""Furniture, buildings and nature for every set, modelled in Blender.
  blender -b --python props.py -- [home|town|nature|alien ...] [preview]
Models stand on y=0 and face +z."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import numpy as np
import geo
from geo import hexc, norm
from kit import Model, export, SCALE
from pack import args
from scans import scan
from trees import broadleaf, crown, conifer, tuft, shrub, hangers, grow, along

REG = {}
def model(group):
    def deco(f): REG.setdefault(group, []).append(f); return f
    return deco

OAK, WALNUT, PINE, CREAM, BRASS, IRON = '#b98a5c', '#6e4a30', '#d8b48a', '#e8e0cc', '#c9a04a', '#2c2c30'
R = np.random.default_rng(3)

def legs(m, w, d, h, t=0.05, col=OAK, mat='wood', inset=0.06, turned=False):
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - inset), sz * (d / 2 - inset)
            if turned: m.lathe([(t * .5, 0), (t * .7, h * .1), (t * .55, h * .5), (t, h * .7), (t * .7, h * .8), (t, h * .85), (t, h)], (x, 0, z), mat, col, 8)
            else: m.box((x, h / 2, z), (t, h, t), mat, col, 0.006, taper=(1.25, 1.25))

def books(m, x0, x1, y, z, h=0.28, d=0.2, seed=0):
    """A row of bound books, each its own block."""
    r = np.random.default_rng(seed + int(y * 100)); pal = ['#7a2e2a', '#2e4a5a', '#4a5a32', '#8a6a3a', '#5a3a4a', '#a08060', '#3a3a48', '#8a4a2a', '#b0a080']
    x = x0
    while x < x1 - 0.03:
        w = min(r.uniform(0.025, 0.06), x1 - x); hh = h * r.uniform(0.72, 1.0); dd = d * r.uniform(0.8, 1.0); c = hexc(pal[r.integers(len(pal))]) * r.uniform(0.7, 1.1)
        if r.random() < 0.06 and x + 0.3 < x1:  # a stack lying flat
            for j in range(4): m.box((x + 0.13, y + 0.02 + j * 0.04, z), (0.24, 0.038, d * 0.85), 'plain', tuple(hexc(pal[r.integers(len(pal))]) * 0.9), -1, rot=(0, r.uniform(-6, 6), 0))
            x += 0.27; continue
        m.box((x + w / 2, y + hh / 2, z + (d - dd) / 2 - r.uniform(0, 0.02)), (w - 0.002, hh, dd), 'plain', tuple(np.clip(c, 0, 1)), -1)
        if r.random() < 0.6: m.quad((x + w / 2, y + hh * 0.8, z + d / 2 + 0.001), w * 0.8, 0.012, 'plain', '#c8a860')
        x += w

def plate(m, at, r=0.12): m.lathe([(0, 0), (r * .6, 0), (r, 0.018), (r * .98, 0.022), (r * .6, 0.008), (0, 0.008)], at, 'gloss', '#f0ece2', 14)

def vase(m, at, h=0.2):
    """Tiny yellow chrysanthemums."""
    x, y, z = at
    scan(m, 'ceramic_vase_01', at, fit=(None, h, None))
    crown(m, (x, y + h + 0.06, z), (0.1, 0.07, 0.1), 'oak', 8, 0.16, 3)
    r = np.random.default_rng(8)
    for i in range(16):
        a = i * 2.4; k = math.sqrt((i + 0.5) / 16); p = (x + math.cos(a) * 0.12 * k, y + h + 0.16 - 0.09 * k * k, z + math.sin(a) * 0.12 * k)
        m.lathe([(0, -0.01), (0.03, 0), (0.028, 0.015), (0.015, 0.025), (0, 0.027)], p, 'plain', '#e8b830' if i % 3 else '#f0d060', 10, rot=(math.sin(a) * 40 * k, 0, -math.cos(a) * 40 * k), mod=lambda A, Rr, Y: (Rr * (1 + 0.25 * np.cos(A * 5)), Y))

def pot_plant(m, at, s=1.0, bloom='#d83a3a'):
    x, y, z = at
    m.lathe([(0, 0), (0.06 * s, 0), (0.09 * s, 0.13 * s), (0.1 * s, 0.13 * s), (0.1 * s, 0.16 * s), (0, 0.15 * s)], at, 'plain', '#b0603c', 12)
    crown(m, (x, y + 0.24 * s, z), (0.1 * s, 0.08 * s, 0.1 * s), 'oak', 9, 0.2 * s, int(x * 100) % 97)
    if bloom: crown(m, (x, y + 0.29 * s, z), (0.08 * s, 0.05 * s, 0.08 * s), 'blossom', 5, 0.16 * s, 5, col=tuple(hexc(bloom) * 0.8 + 0.2))

def lampshade(m, at, r=0.2, h=0.22, col='#ffcf90'):
    m.lathe([(r, 0), (r * 0.6, h)], at, 'lamp', col, 16); m.lathe([(r * 0.6, h), (r, 0)], at, 'lamp', col, 16)

# ------------------------------------------------------------------ home
@model('home')
def ktable(m):
    scan(m, 'wooden_table_02', fit=(1.7, 0.76, 0.95))
    vase(m, (0, 0.76, 0))
    for i, (x, z) in enumerate(((-0.45, 0.28), (0.45, 0.28), (-0.45, -0.28), (0.45, -0.28))):
        scan(m, 'tea_set_01', (x, 0.76, z), i * 70, 1.25, part='plate_large_circular'); scan(m, 'tea_set_01', (x + 0.2, 0.76, z * 0.8), i * 50, 1.2, part='cup_small_0%d' % (1 + i % 2))
    scan(m, 'tea_set_01', (-0.55, 0.76, 0), 60, 1.3, part='teapot'); scan(m, 'jug_01', (0.55, 0.76, 0), 200, 0.9)

@model('home')
def kchair(m): scan(m, 'dining_chair_02', (0, 0, -0.08), s=1.05)

@model('home')
def stove(m):
    m.box((0, 0.47, 0), (0.78, 0.86, 0.66), 'gloss', '#ece6d6', 0.03, seg=2)
    m.box((0, 0.04, 0), (0.7, 0.08, 0.6), 'plain', '#222222')
    m.box((0, 1.02, -0.28), (0.78, 0.26, 0.1), 'gloss', '#ece6d6', 0.02)
    m.box((0, 0.42, 0.335), (0.6, 0.42, 0.03), 'gloss', '#e4dcc8', 0.01); m.box((0, 0.45, 0.352), (0.36, 0.18, 0.01), 'glass', '#202428')
    m.box((0, 0.66, 0.37), (0.56, 0.025, 0.03), 'steel', '#c8c8c8', 0.01)
    for i in range(4): m.cyl((-0.27 + i * 0.18, 1.02, -0.23), 0.025, 0.03, 'gloss', '#222222', 8, rot=(90, 0, 0))
    for x in (-0.19, 0.19):
        for z in (-0.08, 0.18): m.cyl((x, 0.9, z), 0.1, 0.012, 'plain', '#1a1a1a', 12)
    scan(m, 'pot_enamel_01', (0.19, 0.91, 0.16), 20); scan(m, 'vintage_electric_kettle', (-0.19, 0.91, -0.06), 160, 0.9)

@model('home')
def fridge(m):
    m.box((0, 0.9, 0), (0.8, 1.7, 0.7), 'gloss', '#dfe8dc', 0.09, seg=3)
    m.box((0, 0.04, 0), (0.7, 0.08, 0.6), 'plain', '#333333')
    m.box((0, 1.25, 0.352), (0.7, 0.012, 0.01), 'plain', '#555555')
    m.box((0.28, 1.0, 0.38), (0.03, 0.25, 0.04), 'steel', '#d0d0d0', 0.012); m.box((0.28, 1.42, 0.38), (0.03, 0.16, 0.04), 'steel', '#d0d0d0', 0.012)
    m.quad((-0.1, 1.0, 0.353), 0.22, 0.28, 'plain', '#f4f0e0', rot=(0, 0, 5))

@model('home')
def counter(m):
    m.box((0, 0.45, 0), (2.0, 0.86, 0.6), 'wood', '#7f9a8a', 0.01); m.box((0, 0.9, 0.01), (2.06, 0.05, 0.66), 'wood', '#c8a070', 0.01)
    for i in range(4):
        x = -0.75 + i * 0.5; m.box((x, 0.42, 0.305), (0.44, 0.6, 0.02), 'wood', '#8aa594', 0.008); m.box((x, 0.8, 0.305), (0.44, 0.12, 0.02), 'wood', '#8aa594', 0.008)
        m.ball((x + 0.15, 0.6, 0.33), 0.018, 'steel', BRASS, 6); m.ball((x, 0.8, 0.33), 0.016, 'steel', BRASS, 6)
    m.box((0, 1.85, -0.14), (2.0, 0.75, 0.34), 'wood', '#7f9a8a', 0.01)
    for i in range(4): m.box((-0.75 + i * 0.5, 1.85, 0.035), (0.44, 0.66, 0.02), 'wood', '#8aa594', 0.008); m.ball((-0.6 + i * 0.5, 1.6, 0.06), 0.016, 'steel', BRASS, 6)
    for i, c in enumerate(('#c8b8a0', '#a85a3a', '#6a8aa0')): m.cyl((-0.8 + i * 0.2, 0.925, -0.15), 0.07, 0.22 - i * 0.04, 'gloss', c, 12)
    m.box((0.5, 0.935, 0.05), (0.4, 0.02, 0.26), 'wood', PINE, 0.005); m.ball((0.5, 0.99, 0.05), (0.13, 0.06, 0.08), 'plain', '#b87a3a', 10)
    scan(m, 'wooden_bowl_01', (0.05, 0.925, 0.05))
    for i in range(4): scan(m, 'food_apple_01', (0.05 + math.cos(i * 2.1) * 0.055 * (i < 3), 0.95 + (i == 3) * 0.06, 0.05 + math.sin(i * 2.1) * 0.055 * (i < 3)), i * 80)

@model('home')
def sink(m):
    m.box((0, 0.4, 0), (1.2, 0.8, 0.6), 'wood', '#7f9a8a', 0.01); m.box((0, 0.86, 0.02), (1.24, 0.2, 0.64), 'gloss', '#f2f0ea', 0.03)
    m.box((0, 0.962, 0.03), (0.9, 0.005, 0.42), 'gloss', '#b8c0c0')
    m.tube([(0, 0.96, -0.24), (0, 1.15, -0.24), (0, 1.2, -0.15), (0, 1.14, -0.08)], 0.015, 'steel', '#c0c0c0', 6, n=8)
    for s in (-1, 1): m.cyl((s * 0.15, 0.96, -0.24), 0.02, 0.06, 'steel', '#c0c0c0', 8)
    m.drape((0, 0.42, 0.31), 1.1, 0.66, 'curtain', folds=8, amp=0.015)

@model('home')
def window(m):
    """Sash window; the pane glows with the outdoor light."""
    w, h = 1.1, 1.4
    m.quad((0, h / 2, 0.01), w, h, 'pane', '#ffffff')
    for s in (-1, 1): m.box((s * (w / 2 + 0.04), h / 2, 0.04), (0.1, h + 0.2, 0.08), 'wood', CREAM, 0.01)
    m.box((0, h + 0.05, 0.05), (w + 0.26, 0.12, 0.1), 'wood', CREAM, 0.01); m.box((0, -0.03, 0.08), (w + 0.3, 0.06, 0.18), 'wood', CREAM, 0.01)
    m.box((0, h / 2, 0.03), (w, 0.05, 0.04), 'wood', CREAM); m.box((0, h / 2, 0.03), (0.035, h, 0.03), 'wood', CREAM)
    for y in (h * .25, h * .75): m.box((0, y, 0.03), (w, 0.025, 0.03), 'wood', CREAM)
    m.bake = dict(ground=False)

@model('home')
def curtains(m):
    for s in (-1, 1): m.drape((s * 0.68, 0.72, 0.14), 0.42, 1.7, 'curtain', folds=5, amp=0.035)
    m.drape((0, 1.5, 0.16), 1.8, 0.3, 'curtain', folds=14, amp=0.03)
    m.bake = dict(ground=False)

@model('home')
def drapes(m):
    for s in (-1, 1): m.drape((s * 0.7, 0.5, 0.14), 0.5, 2.2, 'velvet', '#6a7a58', folds=5, amp=0.05)
    m.cyl((-1.0, 1.62, 0.14), 0.015, 2.0, 'steel', BRASS, 6, rot=(0, 0, -90)); m.bake = dict(ground=False)

@model('home')
def geraniums(m):
    for i in (-1, 0, 1): pot_plant(m, (i * 0.32, 0, 0), 0.9, ['#d83a3a', '#e86a8a', '#d83a3a'][i + 1])

@model('home')
def door(m):
    m.box((0, 1.05, 0.02), (0.95, 2.1, 0.05), 'wood', '#8a6a4a', 0.01)
    for x in (-0.21, 0.21):
        for y, h in ((0.55, 0.7), (1.5, 0.85)): m.box((x, y, 0.05), (0.3, h, 0.02), 'wood', '#7a5c40', 0.01)
    for s in (-1, 1): m.box((s * 0.53, 1.08, 0.04), (0.11, 2.16, 0.08), 'wood', CREAM, 0.01)
    m.box((0, 2.18, 0.04), (1.2, 0.13, 0.09), 'wood', CREAM, 0.01); m.ball((0.36, 1.0, 0.1), 0.035, 'steel', BRASS, 8)

@model('home')
def pantry(m):
    m.box((0, 1.0, -0.18), (1.3, 2.0, 0.04), 'wood', WALNUT)
    for s in (-1, 1): m.box((s * 0.65, 1.0, 0), (0.04, 2.0, 0.4), 'wood', WALNUT, 0.008)
    m.box((0, 2.02, 0.01), (1.4, 0.06, 0.44), 'wood', WALNUT, 0.01)
    cols = ['#b83a2a', '#c8a040', '#4a7a4a', '#d8d0c0', '#5a6a9a', '#c86a2a']
    for j in range(5):
        y = 0.1 + j * 0.42; m.box((0, y, 0), (1.3, 0.03, 0.4), 'wood', OAK)
        x = -0.55; c = cols[R.integers(6)]
        while x < 0.55:
            if R.random() < 0.4: c = cols[R.integers(6)]
            k = R.integers(3) if j else 0; z = R.uniform(-0.05, 0.08); b = y + 0.015
            if k == 0:
                r, h = 0.045, R.choice([0.06, 0.12]); m.cyl((x, b, z), r, h, 'plain', c, 10); m.cyl((x, b + h, z), r * 1.02, 0.006, 'steel', '#bbbbbb', 10)
                if h < 0.1: m.cyl((x, b + h + 0.006, z), r, h, 'plain', c, 10); m.cyl((x, b + 2 * h + 0.006, z), r * 1.02, 0.006, 'steel', '#bbbbbb', 10)
                x += 0.11
            elif k == 1:
                r, h = 0.05, 0.17; m.lathe([(0, 0), (r, 0), (r, h * 0.8), (r * 0.7, h), (0, h)], (x, b, z), 'gloss', c, 10); m.cyl((x, b + h, z), r * 0.75, 0.02, 'steel', BRASS, 10); x += 0.12
            else: m.box((x + 0.03, b + 0.13, z), (0.16, 0.26, 0.07), 'plain', c, rot=(0, R.uniform(-8, 8), 0)); m.quad((x + 0.03, b + 0.15, z + 0.05), 0.1, 0.1, 'plain', '#e8dcc0'); x += 0.19

@model('home')
def pendant(m):
    m.cyl((0, 0.2, 0), 0.008, 0.8, 'plain', '#222222', 4)
    m.lathe([(0.24, 0), (0.2, 0.1), (0.06, 0.2), (0.03, 0.24)], (0, 0, 0), 'gloss', '#3f6a50', 16)
    m.ball((0, 0.04, 0), (0.1, 0.09, 0.1), 'glow', '#ffd8a0', 10); m.bake = dict(ground=False)

@model('home')
def rug(m): m.quad((0, 0.012, 0), 2.6, 2.0, 'rug', rot=(-90, 0, 0)); m.bake = dict(ground=False)

@model('home')
def bed(m):
    for z, h in ((-1.0, 1.15), (1.0, 0.85)):
        for s in (-1, 1): m.cyl((s * 0.55, 0, z), 0.025, h, 'steel', BRASS, 8); m.ball((s * 0.55, h + 0.03, z), 0.045, 'steel', BRASS, 8)
        for y in (0.35, h - 0.08): m.cyl((-0.55, y, z), 0.018, 1.1, 'steel', BRASS, 6, rot=(0, 0, -90))
        for i in range(1, 8): m.cyl((-0.55 + i * 1.1 / 8, 0.35, z), 0.009, h - 0.43, 'steel', BRASS, 5, caps=False)
    m.box((0, 0.42, 0), (1.05, 0.2, 1.95), 'linen', '#e8e4dc', 0.05, seg=2)
    m.cloth((0, 0.54, 0.2), 1.06, 1.5, 0.28, 'quilt', n=22, wave=0.025)
    m.ball((0, 0.6, -0.72), (0.36, 0.09, 0.2), 'linen', '#f0ece4', 12)

@model('home')
def wardrobe(m):
    c = '#c8a890'
    m.box((0, 1.05, 0), (1.2, 1.9, 0.6), 'darkwood', c, 0.02); m.box((0, 2.04, 0), (1.32, 0.1, 0.68), 'darkwood', c, 0.02); m.box((0, 1.97, 0), (1.25, 0.06, 0.64), 'darkwood', c, 0.01)
    m.box((0, 0.08, 0), (1.22, 0.16, 0.62), 'darkwood', '#a08870', 0.01)
    for s in (-1, 1):
        m.box((s * 0.28, 1.2, 0.305), (0.54, 1.4, 0.02), 'darkwood', '#b09880', 0.008)
        m.ball((s * 0.05, 1.1, 0.34), 0.02, 'steel', BRASS, 6)
    m.quad((-0.28, 1.2, 0.318), 0.4, 1.22, 'mirror', '#c0c8d0'); m.box((0.28, 1.2, 0.318), (0.4, 1.22, 0.015), 'darkwood', c, 0.006)
    m.box((0, 0.33, 0.305), (1.1, 0.24, 0.02), 'darkwood', '#b09880', 0.008)
    for s in (-1, 1): m.ball((s * 0.3, 0.33, 0.33), 0.018, 'steel', BRASS, 6)

@model('home')
def desk(m):
    scan(m, 'wooden_table_02', fit=(1.2, 0.76, 0.62), col='#c8b0a0')
    scan(m, 'book_encyclopedia_set_01', (-0.3, 0.76, -0.15), fit=(0.45, 0.24, 0.16))
    m.quad((0.05, 0.765, 0.1), 0.3, 0.22, 'plain', '#f0ece0', rot=(-90, 0, 8))
    m.cyl((0.42, 0.76, -0.15), 0.07, 0.02, 'steel', BRASS, 10); m.cyl((0.42, 0.78, -0.15), 0.012, 0.3, 'steel', BRASS, 6); lampshade(m, (0.42, 1.02, -0.15), 0.14, 0.16)

@model('home')
def photo(m):
    m.box((0, 0.13, 0), (0.3, 0.24, 0.02), 'wood', '#3a2a1a', 0.005, rot=(-10, 0, 0))
    with m((0, 0.13, 0.012), (-10, 0, 0)):
        m.quad((0, 0, 0), 0.25, 0.19, 'plain', '#9ab0c0'); m.quad((0, -0.06, 0.001), 0.25, 0.07, 'plain', '#d8c8a0')
        for i in range(4): m.quad((-0.08 + i * 0.053, -0.02, 0.002), 0.03, 0.08, 'plain', '#3a3a40'); m.quad((-0.08 + i * 0.053, 0.035, 0.002), 0.022, 0.025, 'plain', '#c8a080')

@model('home')
def nightstand(m):
    scan(m, 'painted_wooden_nightstand', fit=(0.48, 0.6, 0.44))
    m.lathe([(0, 0), (0.08, 0), (0.1, 0.12), (0.03, 0.25), (0.02, 0.32)], (-0.06, 0.6, -0.05), 'gloss', '#6a8a9a', 12); lampshade(m, (-0.06, 0.88, -0.05), 0.18, 0.2)

@model('home')
def trunk(m): scan(m, 'wooden_crate_02', ry=90, fit=(0.5, 0.48, 0.95))

@model('home')
def rockhorse(m):
    for s in (-1, 1): m.tube([(s * 0.18, 0.15, -0.55), (s * 0.18, 0.03, 0), (s * 0.18, 0.15, 0.55)], 0.025, 'wood', '#a83a2a', 6, n=10)
    for s in (-1, 1):
        for z in (-0.3, 0.3): m.tube([(s * 0.18, 0.07, z), (s * 0.07, 0.5, z * 0.6)], 0.025, 'wood', CREAM, 6)
    m.ball((0, 0.55, 0), (0.12, 0.14, 0.32), 'wood', CREAM, 12); m.tube([(0, 0.6, 0.22), (0, 0.85, 0.35)], [0.09, 0.07], 'wood', CREAM, 8)
    m.ball((0, 0.86, 0.44), (0.07, 0.08, 0.15), 'wood', CREAM, 10, rot=(25, 0, 0)); m.box((0, 0.69, -0.02), (0.26, 0.04, 0.22), 'leather', '#8a2a20', 0.015)
    m.tube([(0, 0.72, 0.18), (0, 0.95, 0.33)], 0.03, 'plain', '#4a3020', 5); m.tube([(0, 0.6, -0.3), (0, 0.35, -0.42)], [0.03, 0.05], 'plain', '#4a3020', 5)

@model('home')
def dollhouse(m):
    """An open-fronted dolls' house with furnished rooms."""
    W, D = 0.9, 0.45
    m.box((0, 0.05, 0), (W + 0.06, 0.1, D + 0.06), 'wood', WALNUT, 0.01)
    m.box((0, 0.5, -D / 2), (W, 0.8, 0.02), 'wallpaper', '#e0c0b0')
    for s in (-1, 1): m.box((s * W / 2, 0.5, 0), (0.02, 0.8, D), 'wood', '#e8dcc0')
    m.box((0, 0.5, 0), (W, 0.02, D), 'wood', PINE); m.box((0.05, 0.3, 0), (0.02, 0.4, D), 'wood', CREAM); m.box((-0.1, 0.7, 0), (0.02, 0.4, D), 'wood', CREAM)
    m.box((0, 0.9, 0), (W + 0.04, 0.02, D + 0.04), 'wood', CREAM)
    m.prism([(-0.5, 0), (0.5, 0), (0, 0.36)], D + 0.06, 'shingle', '#8a4a40', (0, 0.91, 0)); m.prism([(-0.44, 0), (0.44, 0), (0, 0.31)], 0.01, 'wood', '#e8dcc0', (0, 0.91, D / 2 + 0.035))
    m.cyl((0, 1.03, D / 2 + 0.04), 0.06, 0.01, 'glass', '#3a4a5a', 12, rot=(90, 0, 0)); m.box((0.25, 1.15, -0.1), (0.08, 0.2, 0.08), 'brick')
    for x, y in ((-0.2, 0.33), (0.25, 0.33), (-0.28, 0.73), (0.18, 0.73)): m.quad((x, y, -D / 2 + 0.012), 0.12, 0.15, 'plain', '#90a8c0')
    m.box((-0.22, 0.2, 0), (0.16, 0.015, 0.12), 'wood', WALNUT); m.cyl((-0.22, 0.1, 0), 0.012, 0.1, 'wood', WALNUT, 6)
    for s in (-1, 1): m.box((-0.22 + s * 0.13, 0.15, 0), (0.06, 0.1, 0.06), 'wood', '#8a5a3a')
    m.box((0.25, 0.15, -0.1), (0.26, 0.1, 0.12), 'velvet', '#6a8a6a', 0.02); m.box((0.25, 0.105, 0.08), (0.2, 0.005, 0.14), 'carpet', '#a04040')
    m.box((-0.28, 0.55, -0.05), (0.16, 0.08, 0.26), 'quilt', bev=0.01); m.box((-0.28, 0.6, -0.18), (0.17, 0.18, 0.02), 'wood', WALNUT)
    m.box((0.3, 0.6, -0.15), (0.16, 0.18, 0.08), 'wood', OAK); m.box((0.1, 0.55, 0.05), (0.08, 0.08, 0.08), 'velvet', '#c08090', 0.02)

@model('home')
def sofa(m): scan(m, 'sofa_03', fit=(2.2, 1.0, 0.92))

@model('home')
def armchair(m): scan(m, 'ArmChair_01')

@model('home')
def hearth(m):
    for s in (-1, 1): m.box((s * 0.75, 0.45, 0), (0.5, 0.9, 0.5), 'brick')
    m.box((0, 1.1, 0), (2.0, 0.4, 0.5), 'brick'); m.box((0, 0.45, -0.22), (1.0, 0.9, 0.06), 'plain', '#141010')
    m.box((0, 1.34, 0.05), (2.3, 0.1, 0.66), 'darkwood', '#d0b8a0', 0.02); m.box((0, 0.03, 0.4), (2.2, 0.06, 0.5), 'stone')
    m.box((0, 2.2, -0.08), (1.8, 1.7, 0.34), 'brick')
    for i in range(3): m.cyl((-0.3, 0.12 + (i == 2) * 0.1, -0.08 + i * 0.1 - (i == 2) * 0.15), 0.06, 0.6, 'bark', '#806050', 7, rot=(0, i * 8 - 8, -90))
    for x in (-0.8, 0.8): m.cyl((x, 1.39, 0.1), 0.03, 0.12, 'steel', BRASS, 8); m.cyl((x, 1.51, 0.1), 0.015, 0.15, 'wax', '#f0e8d0', 10)
    scan(m, 'mantel_clock_01', (0, 1.39, 0.2), s=1.3); scan(m, 'fancy_picture_frame_01', (0, 2.1, 0.09), s=1.7, raw=True)

@model('home')
def shelf(m):
    m.box((0, 1.05, -0.16), (1.6, 2.1, 0.03), 'darkwood')
    for s in (-1, 1): m.box((s * 0.8, 1.05, 0), (0.05, 2.1, 0.36), 'darkwood', bev=0.008)
    m.box((0, 2.12, 0.01), (1.72, 0.06, 0.4), 'darkwood', bev=0.01)
    for j in range(5):
        y = 0.08 + j * 0.41; m.box((0, y, 0), (1.6, 0.03, 0.34), 'darkwood'); books(m, -0.77, 0.77, y + 0.015, 0.02, 0.34, 0.24, j)

@model('home')
def piano(m):
    c = '#8a6a58'
    m.box((0, 0.65, -0.1), (1.5, 1.3, 0.4), 'darkwood', c, 0.02); m.box((0, 1.32, -0.1), (1.58, 0.05, 0.46), 'darkwood', c, 0.01)
    m.box((0, 0.7, 0.22), (1.5, 0.08, 0.3), 'darkwood', c, 0.01); m.box((0, 0.75, 0.24), (1.3, 0.025, 0.16), 'gloss', '#f0ece0')
    for i in range(36):
        if i % 7 in (2, 6): continue
        m.box((-0.63 + (i + 1) * 1.3 / 36, 0.768, 0.21), (0.014, 0.015, 0.1), 'gloss', '#111111')
    for s in (-1, 1): m.box((s * 0.7, 0.35, 0.3), (0.07, 0.7, 0.07), 'darkwood', c, 0.01)
    m.box((0, 0.95, 0.13), (0.6, 0.25, 0.02), 'darkwood', c, rot=(-12, 0, 0)); m.quad((0, 0.97, 0.145), 0.4, 0.26, 'plain', '#ece4d0', rot=(-12, 0, 0))
    m.box((0, 0.48, 0.75), (0.8, 0.07, 0.36), 'leather', '#3a2a20', 0.02)
    with m((0, 0, 0.75)): legs(m, 0.8, 0.36, 0.46, 0.04, '#4a3020')

@model('home')
def phone(m):
    scan(m, 'side_table_tall_01', s=(1.2, 0.95, 1.2))
    m.box((0, 0.77, 0), (0.2, 0.1, 0.22), 'gloss', '#151515', 0.03, taper=(0.7, 0.7)); m.box((0, 0.85, -0.02), (0.24, 0.04, 0.06), 'gloss', '#151515', 0.015)
    m.cyl((0, 0.81, 0.07), 0.05, 0.01, 'gloss', '#d8d8d0', 12, rot=(50, 0, 0))

@model('home')
def floorlamp(m):
    m.lathe([(0, 0), (0.16, 0), (0.14, 0.03), (0.02, 0.06), (0.015, 1.4)], (0, 0, 0), 'steel', BRASS, 10); lampshade(m, (0, 1.3, 0), 0.26, 0.3)

@model('home')
def coffeetable(m):
    scan(m, 'WoodenTable_01', fit=(1.1, 0.44, 0.56))
    scan(m, 'tea_set_01', (0.2, 0.44, 0), 30, 1.3, part='teapot'); scan(m, 'tea_set_01', (-0.05, 0.44, 0.1), 0, 1.3, part='saucer_circular_03'); scan(m, 'tea_set_01', (-0.05, 0.455, 0.1), 0, 1.3, part='cup_small_01')
    scan(m, 'wooden_bowl_01', (-0.3, 0.44, -0.03), s=0.8)

@model('home')
def painting(m): scan(m, 'fancy_picture_frame_01', s=1.6, raw=True); m.bake = dict(ground=False)

@model('home')
def stairs(m):
    for i in range(12):
        z = -i * 0.26; y = (i + 1) * 0.2
        m.box((0, y / 2, z), (1.1, y, 0.26), 'wood', '#d8ccb4'); m.box((0.01, y - 0.015, z + 0.015), (1.14, 0.035, 0.29), 'wood', '#8a6040', 0.008)
        m.box((-0.05, y + 0.004, z), (0.7, 0.008, 0.26), 'carpet', '#8a3a30'); m.box((-0.05, y - 0.115, z + 0.134), (0.7, 0.17, 0.008), 'carpet', '#7a342c')
        for o in (-0.06, 0.06): m.lathe([(0.02, 0), (0.025, 0.1), (0.014, 0.3), (0.022, 0.5), (0.014, 0.8), (0.02, 0.9)], (0.54, y, z + o), 'wood', CREAM, 6)
    m.tube([(0.54, 1.1, 0.1), (0.54, 3.3, -2.76)], 0.035, 'darkwood', '#ffffff', 8)
    m.box((0.54, 0.6, 0.1), (0.1, 1.2, 0.1), 'wood', CREAM, 0.01); m.ball((0.54, 1.25, 0.1), 0.06, 'darkwood', '#ffffff', 10)

@model('home')
def labbench(m):
    m.box((0, 0.9, 0), (2.4, 0.06, 0.8), 'plain', '#26282a', 0.01); m.box((0, 0.45, -0.02), (2.3, 0.86, 0.72), 'wood', '#8a7a68', 0.01)
    for i in range(5): m.box((-0.92 + i * 0.46, 0.45, 0.345), (0.42, 0.7, 0.02), 'wood', '#96866f', 0.008); m.ball((-0.8 + i * 0.46, 0.7, 0.37), 0.015, 'steel', '#aaaaaa', 6)
    y = 0.93
    for i, c in enumerate(('#5aa0e0', '#e0a040', '#70c080', '#c060a0')):
        x = -1.0 + i * 0.22
        if i % 2: m.lathe([(0, 0), (0.07, 0), (0.07, 0.02), (0.02, 0.14), (0.02, 0.2)], (x, y, 0.1), 'gloss', c, 10)
        else: m.cyl((x, y, 0.05), 0.05, 0.13, 'gloss', c, 10)
    m.box((0.1, y + 0.01, -0.15), (0.2, 0.02, 0.14), 'steel', IRON); m.cyl((0.1, y, -0.18), 0.008, 0.6, 'steel', '#999999', 6)
    m.ball((0.1, y + 0.38, -0.08), 0.09, 'gloss', '#6ab0f0', 12); m.tube([(0.1, y + 0.45, -0.08), (0.3, y + 0.5, -0.08), (0.45, y + 0.2, -0.05)], 0.012, 'glass', '#a0c0e0', 5, n=8)
    m.cyl((0.45, y, -0.05), 0.06, 0.16, 'gloss', '#6ab0f0', 10)
    m.cyl((0.85, y, 0.05), 0.05, 0.02, 'steel', '#777777', 8); m.cyl((0.85, y, 0.05), 0.012, 0.14, 'steel', '#999999', 6)
    m.cyl((0.85, y + 0.14, 0.05), 0.015, 0.07, 'glow', '#4080ff', 6, r2=0.002)
    for a in range(3): m.tube([(0.85 + math.cos(a * 2.1) * .13, y, 0.05 + math.sin(a * 2.1) * .13), (0.85 + math.cos(a * 2.1) * .1, y + .24, 0.05 + math.sin(a * 2.1) * .1)], 0.006, 'steel', IRON, 4)
    m.lathe([(0, 0), (0.12, 0), (0.15, 0.12), (0.14, 0.12), (0.13, 0.1), (0, 0.1)], (0.85, y + 0.24, 0.05), 'plain', '#8a4a2a', 14)
    m.box((-0.5, y + 0.06, -0.22), (0.4, 0.02, 0.08), 'wood', OAK)
    for i in range(6): m.cyl((-0.66 + i * 0.064, y + 0.02, -0.22), 0.012, 0.15, 'gloss', ['#e05050', '#50c0e0', '#e0d050'][i % 3], 6)

@model('home')
def microscope(m): scan(m, 'vintage_microscope', ry=20)

@model('home')
def stool(m): scan(m, 'painted_wooden_stool', s=(1, 1.15, 1))

@model('home')
def blackboard(m):
    m.box((0, 0.6, 0), (2.4, 1.2, 0.05), 'wood', OAK, 0.01); m.quad((0, 0.6, 0.027), 2.3, 1.1, 'chalk', '#ffffff')
    m.box((0, 0.0, 0.06), (2.4, 0.03, 0.1), 'wood', OAK); m.bake = dict(ground=False)

@model('home')
def jars(m):
    for j in range(3):
        y = j * 0.45; m.box((0, y, 0), (1.8, 0.03, 0.3), 'wood', WALNUT)
        for s in (-1, 1): m.prism([(0, 0), (0.2, 0), (0, -0.2)], 0.03, 'wood', WALNUT, (s * 0.7, y - 0.015, -0.15), (0, -90, 0))
        x = -0.82
        while x < 0.8:
            r = R.uniform(0.035, 0.065); h = R.uniform(0.14, 0.3); c = ['#6a3a18', '#b8c8c8', '#3a5a4a', '#8a7040', '#d8d4c8'][R.integers(5)]
            m.lathe([(0, 0), (r, 0), (r, h * 0.7), (r * 0.45, h * 0.85), (r * 0.45, h), (0, h)], (x, y + 0.015, R.uniform(-0.04, 0.04)), 'gloss', c, 10)
            x += r * 2 + 0.04
    m.bake = dict(ground=False)

@model('home')
def schooldesk(m):
    scan(m, 'SchoolDesk_01', (0, 0, -0.12), s=(0.9, 0.82, 0.9)); scan(m, 'SchoolChair_01', (0, 0, 0.4), 180, 0.85)

@model('home')
def bigdesk(m):
    m.box((0, 0.76, 0), (1.8, 0.05, 0.9), 'darkwood', '#c0a090', 0.015)
    for s in (-1, 1):
        m.box((s * 0.62, 0.37, 0), (0.5, 0.74, 0.84), 'darkwood', '#b09080', 0.01)
        for j in range(3): m.box((s * 0.62, 0.15 + j * 0.23, -0.425), (0.42, 0.19, 0.02), 'darkwood', '#c0a090'); m.box((s * 0.62, 0.15 + j * 0.23, -0.44), (0.1, 0.02, 0.02), 'steel', BRASS)
    m.box((0, 0.45, 0.4), (0.8, 0.55, 0.03), 'darkwood', '#a08070')
    m.box((0, 0.79, 0), (0.6, 0.01, 0.4), 'leather', '#2a4a3a'); m.box((0.05, 0.81, 0), (0.22, 0.03, 0.3), 'plain', '#e8e0c8', rot=(0, 8, 0))
    m.box((0, 0.82, 0.36), (0.3, 0.07, 0.04), 'darkwood', '#806050', taper=(1, 0.5))
    m.cyl((-0.65, 0.785, 0.15), 0.08, 0.02, 'steel', BRASS, 10); m.cyl((-0.65, 0.8, 0.15), 0.012, 0.3, 'steel', BRASS, 6); m.box((-0.65, 1.12, 0.12), (0.26, 0.08, 0.14), 'gloss', '#1f6a3a', 0.03)

@model('home')
def cabinet(m):
    m.box((0, 0.68, 0), (0.45, 1.36, 0.65), 'metal', '#7a8478', 0.01)
    for j in range(4): m.box((0, 0.2 + j * 0.32, 0.33), (0.4, 0.29, 0.02), 'metal', '#848e80', 0.005); m.box((0, 0.22 + j * 0.32, 0.35), (0.12, 0.025, 0.03), 'steel', '#bbbbbb')

@model('home')
def globe(m):
    m.lathe([(0, 0), (0.18, 0), (0.16, 0.03), (0.04, 0.08), (0.025, 0.4), (0.04, 0.5), (0.02, 0.68)], (0, 0, 0), 'wood', WALNUT, 12)
    with m((0, 0.95, 0), (0, 0, 23)):
        v, t, u = geo.ellipsoid((0, 0, 0), 0.22, 24, 14); m.raw((v, t, u), 'globe', uv='keep')
        m.tube([(math.cos(a) * 0.25, math.sin(a) * 0.25, 0) for a in np.linspace(-1.9, 1.9, 16)], 0.012, 'steel', BRASS, 6, up=(0, 0, 1))

@model('home')
def lockers(m):
    for i in range(6):
        x = -1.0 + i * 0.4; m.box((x, 0.95, 0), (0.39, 1.9, 0.45), 'metal', '#5a7a8a', 0.005)
        for j in range(4): m.box((x, 1.6 + j * 0.04, 0.227), (0.2, 0.015, 0.005), 'plain', '#1a2024')
        m.box((x + 0.13, 1.0, 0.235), (0.03, 0.1, 0.02), 'steel', '#bbbbbb')

@model('home')
def rocker(m): scan(m, 'Rockingchair_01', (0, 0, -0.06), s=1.05)

@model('home')
def inglenook(m):
    for s in (-1, 1): m.box((s * 1.3, 0.8, 0), (0.8, 1.6, 1.0), 'fieldstone')
    m.box((0, 2.3, 0), (3.4, 1.4, 1.0), 'fieldstone'); m.box((0, 1.6, 0.45), (2.4, 0.25, 0.25), 'darkwood', bev=0.02)
    m.box((0, 0.8, -0.45), (1.8, 1.6, 0.1), 'fieldstone', '#504840'); m.box((0, 0.04, 0.3), (3.4, 0.08, 1.6), 'stone')
    for i in range(4): a = i * 0.8; m.cyl((math.cos(a) * -0.35, 0.14 + i * 0.03, math.sin(a) * -0.35), 0.07, 0.7, 'bark', '#705040', 7, rot=(0, -math.degrees(a), -90))
    m.cyl((-0.9, 1.35, 0), 0.015, 1.8, 'steel', IRON, 5, rot=(0, 0, -90)); m.cyl((0, 1.05, 0), 0.012, 0.3, 'steel', IRON, 4)

@model('home')
def cauldron(m):
    m.lathe([(0, 0), (0.2, 0.02), (0.36, 0.15), (0.38, 0.3), (0.3, 0.45), (0.33, 0.5), (0.29, 0.5), (0.28, 0.42)], (0, 0, 0), 'metal', '#3a3a3a', 18)
    m.cyl((0, 0.4, 0), 0.29, 0.02, 'glow', '#3a8a40', 16)
    m.tube([(-0.32, 0.48, 0), (0, 0.75, 0), (0.32, 0.48, 0)], 0.012, 'steel', IRON, 5, n=8)

@model('home')
def sheets(m):
    """Linen heaped on the floor."""
    for i in range(4):
        n = 22; x, z = np.meshgrid(np.linspace(-0.6, 0.6, n), np.linspace(-0.5, 0.5, n), indexing='ij')
        P = np.stack([x, x * 0, z], -1); r = np.hypot(x / 0.6, z / 0.5)
        h = np.clip(1 - r, 0, 1) ** 0.8 * (0.16 + 0.05 * i) + (0.05 * np.abs(geo.noise3(P * 3 + i, i)) + 0.02 * geo.noise3(P * 8, i + 9)) * np.clip(1.2 - r, 0, 1)
        P[..., 1] = np.maximum(h, 0.004) + i * 0.004; P[..., 0] *= 1 - 0.3 * h; P[..., 2] *= 1 - 0.3 * h
        a = i * 1.7; c, s = math.cos(a), math.sin(a); X, Z = P[..., 0].copy(), P[..., 2].copy(); P[..., 0] = X * c - Z * s + 0.25 * c; P[..., 2] = X * s + Z * c + 0.2 * s
        v, t, _ = geo.grid(P, flip=True); m.raw((v, t, np.stack([x.ravel(), z.ravel()], 1) * 1.5), 'linen', '#e4e2dc', uv='keep')

@model('home')
def ghost(m):
    """A sheet hung up in case ghosts are needed."""
    prof = [(0.46 - 0.22 * t ** 0.8, t * 1.05) for t in np.linspace(0, 1, 14)] + [(0.24 * math.cos(a), 1.05 + 0.1 + 0.26 * math.sin(a)) for a in np.linspace(0, 1.57, 8)]
    def mod(A, Rr, Y):
        k = np.clip(1.25 - Y, 0, 1.3); return Rr * (1 + 0.16 * k * np.sin(A * 9 + Y * 1.5) + 0.06 * k * np.sin(A * 17)), Y + 0.07 * np.sin(A * 5 + 1) * (Y < 0.2)
    m.lathe(prof, (0, 0, 0), 'cloth2', '#e8e8e4', 36, mod=mod)
    for s in (-1, 1): m.ball((s * 0.08, 1.18, 0.232), (0.035, 0.05, 0.02), 'plain', '#111111', 8)
    m.cyl((0, 1.38, 0), 0.005, 1.6, 'plain', '#888888', 3); m.bake = dict(ground=False)

@model('home')
def crate(m):
    scan(m, 'wooden_crate_01', fit=(0.8, 0.36, 0.5)); scan(m, 'wooden_crate_01', (0.02, 0.35, 0), 8, fit=(0.75, 0.35, 0.48))

@model('home')
def barrel(m): scan(m, 'wine_barrel_01', fit=(0.68, 0.9, 0.68))

@model('home')
def oldtable(m):
    scan(m, 'wooden_table_02', fit=(1.6, 0.8, 0.85), col='#9a9088')
    for i in range(3): m.cyl((-0.5 + i * 0.1, 0.8, 0.1 * (i % 2)), 0.025, 0.1 + i * 0.05, 'wax', '#e0d8c0', 10); m.ball((-0.5 + i * 0.1, 0.93 + i * 0.05, 0.1 * (i % 2)), (0.012, 0.025, 0.012), 'glow', '#ffa040', 6)
    m.box((0.3, 0.84, 0), (0.4, 0.08, 0.3), 'leather', '#4a2a20', 0.01, rot=(0, 20, 0)); scan(m, 'brass_pot_01', (0.6, 0.8, -0.2), s=0.7)

@model('home')
def beam(m): m.box((0, 0, 0), (0.22, 0.26, 6), 'darkwood', '#a09080', 0.02); m.bake = dict(ground=False)

@model('home')
def painting2(m): scan(m, 'fancy_picture_frame_02', s=1.25, raw=True); m.bake = dict(ground=False)
@model('home')
def painting3(m): scan(m, 'hanging_picture_frame_01', s=1.0, raw=True); m.bake = dict(ground=False)
@model('home')
def clock(m): scan(m, 'vintage_grandfather_clock_01')
@model('home')
def wallclock(m): scan(m, 'wall_clock', s=1.2, raw=True); m.bake = dict(ground=False)
@model('home')
def suitcases(m):
    scan(m, 'vintage_suitcase', part='suitcase_01'); scan(m, 'vintage_suitcase', (0.1, 0, 0.3), 12, part='suitcase_02')
@model('home')
def dresser(m):
    scan(m, 'vintage_wooden_drawer_01', fit=(1.4, 0.95, 0.6)); scan(m, 'ceramic_vase_01', (-0.4, 0.95, 0)); scan(m, 'Television_01', (0.25, 0.95, 0), -10)
@model('home')
def sidetable(m):
    scan(m, 'ClassicNightstand_01', fit=(0.5, 0.62, 0.42)); scan(m, 'alarm_clock_01', (0.1, 0.62, 0.05), 20)
@model('home')
def oldchair(m): scan(m, 'painted_wooden_chair_02', s=0.85)
@model('home')
def bucket(m): scan(m, 'wooden_bucket_01')
@model('home')
def oldshelf(m):
    scan(m, 'wooden_bookshelf_worn', fit=(1.37, 2.06, 0.45))
    scan(m, 'book_encyclopedia_set_01', (-0.25, 0.96, 0)); scan(m, 'jug_01', (0.35, 1.28, 0), 30); scan(m, 'brass_pot_01', (-0.3, 0.39, 0), s=0.8)
    books(m, -0.1, 0.6, 0.67, 0, 0.24, 0.2, 3); books(m, -0.6, 0.0, 1.66, 0, 0.26, 0.2, 5)
@model('home')
def hutch(m): scan(m, 'GothicCabinet_01', fit=(1.5, 2.1, 0.75))
@model('home')
def sideboard(m):
    scan(m, 'painted_wooden_cabinet', fit=(1.2, 1.0, 0.55)); pot_plant(m, (-0.35, 1.0, 0), 1.3); scan(m, 'jug_01', (0.3, 1.0, 0), 40)
@model('home')
def greychair(m): scan(m, 'GreenChair_01', (0, 0, -0.05), s=1.1)
@model('home')
def officedesk(m):
    scan(m, 'metal_office_desk', ry=180, fit=(1.8, 0.78, 0.9)); scan(m, 'clipboard', (0.3, 0.78, 0), 15)
    scan(m, 'food_apple_01', (-0.6, 0.78, 0.2)); m.box((-0.2, 0.8, 0.1), (0.22, 0.04, 0.3), 'plain', '#e8e0c8', rot=(0, 8, 0))
@model('home')
def mirrorframe(m): scan(m, 'ornate_mirror_01', s=1.5, raw=True); m.bake = dict(ground=False)
@model('home')
def lowtable(m):
    scan(m, 'small_wooden_table_01', s=0.9); scan(m, 'book_encyclopedia_set_01', (-0.12, 0.477, 0), s=0.8); scan(m, 'baseball_01', (0.25, 0.477, 0.05), s=1.2)

@model('home')
def teddy(m):
    c, l = '#9a6a40', '#d8b890'
    m.ball((0, 0.3, 0), (0.24, 0.3, 0.21), 'fur', c, 16); m.ball((0, 0.28, 0.13), (0.15, 0.19, 0.1), 'fur', l, 12)
    m.ball((0, 0.7, 0.02), (0.2, 0.18, 0.18), 'fur', c, 16); m.ball((0, 0.66, 0.18), (0.09, 0.07, 0.07), 'fur', l, 12); m.ball((0, 0.69, 0.245), (0.03, 0.022, 0.02), 'gloss', '#1a1210', 8)
    for s in (-1, 1):
        m.ball((s * 0.15, 0.85, 0), (0.07, 0.07, 0.04), 'fur', c, 10); m.ball((s * 0.075, 0.74, 0.18), 0.018, 'gloss', '#111111', 6)
        m.ball((s * 0.25, 0.36, 0.08), (0.08, 0.17, 0.08), 'fur', c, 10, rot=(-30, 0, s * 25)); m.ball((s * 0.15, 0.1, 0.2), (0.1, 0.1, 0.2), 'fur', c, 10, rot=(0, s * 15, 0))
        m.ball((s * 0.2, 0.1, 0.385), (0.065, 0.065, 0.02), 'fur', l, 8, rot=(0, s * 15, 0))
        m.ball((s * 0.06, 0.53, 0.17), (0.06, 0.04, 0.02), 'velvet', '#c02020', 8)

@model('home')
def trains(m):
    """The twins' electric railway."""
    m.box((0, 0.02, 0), (1.5, 0.04, 1.0), 'carpet', '#6a7a50')
    a = np.linspace(0, 2 * np.pi, 49)
    for o in (-0.025, 0.025): m.tube(np.stack([np.cos(a) * (0.6 + o), np.full(49, 0.055), np.sin(a) * (0.36 + o)], 1), 0.006, 'steel', '#888888', 4, caps=False)
    for q in a[:-1]: m.box((math.cos(q) * 0.6, 0.045, math.sin(q) * 0.36), (0.09, 0.01, 0.02), 'wood', WALNUT, rot=(0, -math.degrees(math.atan2(math.sin(q) * 0.6, math.cos(q) * 0.36)), 0))
    for i, c in enumerate(('#1c1c20', '#8a2a20', '#2a4a7a', '#b08a2a')):
        q = 1.2 + i * 0.36; x, z = math.cos(q) * 0.6, math.sin(q) * 0.36; ry = math.degrees(math.atan2(-math.sin(q) * 0.6, math.cos(q) * 0.36))
        with m((x, 0.06, z), (0, ry, 0)):
            m.box((0, 0.02, 0), (0.06, 0.03, 0.17), 'plain', '#151515')
            if i == 0: m.cyl((0, 0.065, 0.08), 0.032, 0.12, 'gloss', c, 10, rot=(-90, 0, 0)); m.box((0, 0.08, 0.06), (0.07, 0.1, 0.06), 'gloss', c); m.cyl((0, 0.09, -0.05), 0.012, 0.04, 'gloss', c, 6)
            else: m.box((0, 0.07, 0), (0.065, 0.08, 0.16), 'gloss', c, 0.005); m.box((0, 0.113, 0), (0.07, 0.01, 0.17), 'plain', '#333333')
    m.box((0, 0.1, 0), (0.2, 0.12, 0.12), 'wood', '#c8b090'); m.prism([(-0.12, 0), (0.12, 0), (0, 0.08)], 0.14, 'plain', '#7a3a30', (0, 0.16, 0))
    for x in (-0.35, 0.33): m.cyl((x, 0.04, 0.05), 0.05, 0.16, 'plain', '#3a5a30', 8, r2=0)

@model('home')
def pingpong(m):
    m.box((0, 0.74, 0), (2.0, 0.03, 1.1), 'plain', '#2e5a44'); legs(m, 2.0, 1.1, 0.73, 0.05, WALNUT, inset=0.2)
    for s in (-1, 1): m.box((0, 0.756, s * 0.54), (2.0, 0.002, 0.02), 'plain', '#eeeeee'); m.box((s * 0.99, 0.756, 0), (0.02, 0.002, 1.1), 'plain', '#eeeeee'); m.cyl((0, 0.75, s * 0.6), 0.012, 0.15, 'steel', IRON, 6)
    m.box((0, 0.756, 0), (2.0, 0.002, 0.006), 'plain', '#eeeeee'); m.box((0, 0.82, 0), (0.006, 0.13, 1.2), 'plain', '#3a3a3a'); m.box((0, 0.885, 0), (0.01, 0.015, 1.2), 'plain', '#eeeeee')
    m.cyl((0.5, 0.757, 0.2), 0.075, 0.01, 'plain', '#a02020', 12); m.box((0.62, 0.765, 0.2), (0.1, 0.02, 0.03), 'wood', PINE); m.ball((-0.4, 0.775, -0.1), 0.02, 'plain', '#f0f0e8', 8)

@model('home')
def coatrack(m):
    m.box((0, 1.7, 0.015), (1.0, 0.12, 0.03), 'wood', OAK, 0.008)
    for i, c in enumerate(('#7a3a2a', '#3a4a6a', '#c8a030', '#4a5a3a')):
        x = -0.36 + i * 0.24; L = 0.75 + (i % 2) * 0.2
        m.cyl((x, 1.7, 0.03), 0.012, 0.08, 'steel', BRASS, 6, rot=(90, 0, 0))
        if i == 3: m.lathe([(0, 0.12), (0.08, 0.11), (0.1, 0.02), (0.17, 0), (0.1, 0.0)], (x, 1.72, 0.08), 'fur', '#5a4a3a', 14, rot=(80, 0, 0)); continue
        m.lathe([(0.16, -L), (0.15, -L * 0.6), (0.13, -L * 0.25), (0.12, -0.1), (0.05, 0), (0, 0.02)], (x, 1.72, 0.1), 'linen', c, 16, sz=0.5, mod=lambda A, Rr, Y: (Rr * (1 + 0.08 * np.sin(A * 6 + Y * 4)), Y))
    for i in range(3):
        for s in (-1, 1): m.box((-0.3 + i * 0.28 + s * 0.06, 0.13, 0.12), (0.09, 0.26, 0.11), 'gloss', ['#1a1a1a', '#8a2a20', '#2a4a2a'][i], 0.03); m.box((-0.3 + i * 0.28 + s * 0.06, 0.04, 0.18), (0.095, 0.08, 0.22), 'gloss', ['#1a1a1a', '#8a2a20', '#2a4a2a'][i], 0.03)

@model('home')
def doorframe(m):
    """Architrave for a 1.6 x 2.3 opening."""
    for s in (-1, 1): m.box((s * 0.85, 1.15, 0), (0.12, 2.3, 0.28), 'wood', CREAM, 0.01); m.box((s * 0.85, 0.12, 0), (0.14, 0.24, 0.3), 'wood', CREAM, 0.01)
    m.box((0, 2.36, 0), (1.86, 0.14, 0.29), 'wood', CREAM, 0.01); m.box((0, 2.45, 0), (1.94, 0.05, 0.33), 'wood', CREAM, 0.01)

@model('home')
def labbench2(m):
    m.box((0, 0.9, 0), (2.4, 0.06, 0.8), 'plain', '#26282a', 0.01); m.box((0, 0.45, -0.02), (2.3, 0.86, 0.72), 'wood', '#8a7a68', 0.01)
    for i in range(5): m.box((-0.92 + i * 0.46, 0.45, 0.345), (0.42, 0.7, 0.02), 'wood', '#96866f', 0.008); m.ball((-0.8 + i * 0.46, 0.7, 0.37), 0.015, 'steel', '#aaaaaa', 6)
    scan(m, 'chemistry_set', (-0.4, 0.93, -0.05), s=1.3); scan(m, 'clipboard', (0.7, 0.93, 0.1), 20)
    for i in range(3): m.box((0.85, 0.95 + i * 0.04, -0.22), (0.26, 0.038, 0.19), 'plain', ['#6a2a2a', '#2a4a5a', '#5a5a3a'][i], rot=(0, i * 9, 0))

@model('home')
def chest(m):
    scan(m, 'vintage_wooden_drawer_01', fit=(1.2, 0.85, 0.55)); scan(m, 'ceramic_vase_01', (-0.35, 0.85, 0), s=0.8)
    scan(m, 'book_encyclopedia_set_01', (0.25, 0.85, -0.08), s=0.8)

@model('home')
def noticeboard(m):
    m.box((0, 0, 0.015), (1.6, 1.0, 0.03), 'wood', OAK, 0.008); m.box((0, 0, 0.03), (1.5, 0.9, 0.01), 'carpet', '#a07850')
    r = np.random.default_rng(4)
    for i in range(9):
        x, y = -0.55 + (i % 5) * 0.27 + r.uniform(-.04, .04), 0.2 - (i // 5) * 0.4 + r.uniform(-.05, .05); a = r.uniform(-6, 6)
        with m((x, y, 0.037 + i * 0.0005), (0, 0, a)):
            m.quad((0, 0, 0), 0.21, 0.28, 'plain', ['#f0ece0', '#f0e0a0', '#c8dce8', '#f0c8c0'][i % 4])
            for j in range(6): m.quad((0, 0.08 - j * 0.03, 0.001), 0.15 * r.uniform(0.5, 1), 0.008, 'plain', '#555555')
    m.bake = dict(ground=False)

@model('home')
def firewood(m):
    r = np.random.default_rng(6)
    for j in range(4):
        for i in range(6 - j):
            m.cyl((-0.5 + i * 0.17 + j * 0.085, 0.08 + j * 0.14, -0.25 + r.uniform(-.04, .04)), r.uniform(0.07, 0.085), 0.5, 'bark', '#a08070', 7, rot=(90, r.uniform(-5, 5), 0))

# ------------------------------------------------------------------ town
def gable(m, w, d, h, rise, wall, wcol, roof='shingle', rcol='#6a6460', over=0.4, trim_col=None):
    m.box((0, h / 2, 0), (w, h, d), wall, wcol)
    m.prism([(-d / 2, 0), (d / 2, 0), (0, rise)], w, wall, wcol, (0, h, 0), (0, 90, 0))
    L = math.hypot(d / 2, rise); a = math.degrees(math.atan2(rise, d / 2))
    for s in (-1, 1):
        ext = L + over; cz = s * (d / 4 + over / 2 * math.cos(math.radians(a))); cy = h + rise / 2 - over / 2 * math.sin(math.radians(a)) + 0.08
        m.box((0, cy, cz), (w + over * 2, 0.16, ext), roof, rcol, rot=(s * a, 0, 0))
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        ez, ey = cz + s * ext / 2 * ca, cy - ext / 2 * sa
        trim = trim_col or rcol
        m.box((0, ey - 0.06, ez), (w + over * 2, 0.2, 0.05), 'wood', trim)  # fascia
        m.cyl((-(w / 2 + over), ey - 0.08, ez + s * 0.08), 0.07, w + over * 2, 'metal', '#5a5a58', 8, rot=(0, 0, -90))  # gutter
        for k in (-1, 1):
            m.box((k * (w / 2 + over), cy - 0.04, cz), (0.05, 0.24, ext), 'wood', trim, rot=(s * a, 0, 0))  # barge board
            m.cyl((k * (w / 2 - 0.15), -0.6, s * (d / 2 + 0.08)), 0.05, h + 0.5, 'metal', '#5a5a58', 8)  # downpipe
        for i in range(int(w / 0.8)):  # rafter tails under the eaves
            m.box((-w / 2 + 0.4 + i * 0.8, h - 0.02, s * (d / 2 + over * 0.4)), (0.07, 0.12, over * 0.9), 'wood', trim, -1, rot=(s * a, 0, 0))
    m.box((0, h + rise + 0.17, 0), (w + over * 2 + 0.04, 0.12, 0.3), roof, rcol, rot=(45, 0, 0))  # ridge cap
    if wall in ('siding', 'oldsiding'):
        for i in (-1, 1):
            for k in (-1, 1): m.box((i * w / 2, h / 2, k * d / 2), (0.16, h, 0.16), 'wood', trim_col or CREAM)  # corner boards

def win(m, x, y, z, w=1.0, h=1.4, ry=0, lit=False, trim=CREAM, shutter=None):
    with m((x, y, z), (0, ry, 0)):
        m.quad((0, 0, 0.03), w, h, 'glow' if lit else 'glass', '#c88a40' if lit else '#1c2430')
        for s in (-1, 1):
            m.box((s * w / 2, 0, 0.05), (0.1, h + 0.1, 0.1), 'wood', trim); m.box((0, s * h / 2, 0.06), (w + 0.16, 0.1, 0.12), 'wood', trim)
            if shutter:
                m.box((s * (w / 2 + 0.3), 0, 0.04), (0.42, h, 0.05), 'wood', shutter)
                for j in range(5): m.box((s * (w / 2 + 0.3), -h * 0.34 + j * h * 0.17, 0.07), (0.3, 0.14, 0.02), 'wood', shutter, -1, rot=(30, 0, 0))
        m.box((0, 0, 0.05), (0.05, h, 0.05), 'wood', trim, -1); m.box((0, 0, 0.05), (w, 0.05, 0.05), 'wood', trim, -1)
        for k in (-1, 1): m.box((0, k * h / 4, 0.045), (w, 0.03, 0.03), 'wood', trim, -1)
        m.box((0, -h / 2 - 0.07, 0.1), (w + 0.3, 0.06, 0.2), 'wood', trim); m.box((0, h / 2 + 0.08, 0.08), (w + 0.3, 0.06, 0.16), 'wood', trim)

@model('town')
def farmhouse(m):
    W, D, H = 11, 8, 5.6
    m.box((0, 0.0, 0), (W + 0.2, 1.6, D + 0.2), 'fieldstone')
    with m((0, 0.6, 0)):
        gable(m, W, D, H, 3.2, 'siding', '#e4ddcc', rcol='#5a5550', trim_col=CREAM)
        for x in (-3.8, -1.9, 1.9, 3.8): win(m, x, 1.7, D / 2, lit=x in (-3.8, 1.9, 3.8), shutter='#3e5a48'); win(m, x, 4.3, D / 2, lit=x == -1.9, shutter='#3e5a48')
        win(m, 0, 4.3, D / 2, shutter='#3e5a48')
        for x in (-3, 0, 3): win(m, x, 1.7, -D / 2, ry=180); win(m, x, 4.3, -D / 2, ry=180)
        for s in (-1, 1): win(m, s * W / 2, 4.3, 0, ry=s * 90); win(m, s * W / 2, 6.6, 0, 0.8, 1.0, ry=s * 90, lit=s > 0)
        m.box((0, 1.1, D / 2 + 0.03), (1.1, 2.2, 0.08), 'wood', '#7a2e28'); m.box((0, 2.3, D / 2 + 0.06), (1.4, 0.15, 0.14), 'wood', CREAM)
        m.box((0, -0.1, D / 2 + 1.3), (7, 0.2, 2.6), 'planks', '#a09888')
        for x in (-3.4, -1.1, 1.1, 3.4): m.box((x, 1.4, D / 2 + 2.45), (0.16, 2.9, 0.16), 'wood', CREAM)
        m.box((0, 3.0, D / 2 + 1.4), (7.6, 0.14, 3.0), 'shingle', '#5a5550', rot=(10, 0, 0))
        for s in (-1, 1):
            m.box((s * 2.25, 0.9, D / 2 + 2.45), (2.3, 0.07, 0.08), 'wood', CREAM)
            for i in range(9): m.box((s * (1.25 + i * 0.25), 0.45, D / 2 + 2.45), (0.04, 0.9, 0.04), 'wood', CREAM)
        for i in range(3): m.box((0, -0.2 - i * 0.18, D / 2 + 2.75 + i * 0.3), (2.0, 0.2, 0.3), 'stone')
        m.box((-3, H + 2.2, -1), (1.0, 4.0, 1.0), 'brick'); m.box((-3, H + 4.2, -1), (1.2, 0.2, 1.2), 'stone')
        m.box((-3, H + 3.9, -1), (1.1, 0.15, 1.1), 'brick')
        for k in (-1, 1): m.cyl((-3 + k * 0.25, H + 4.3, -1), 0.14, 0.45, 'plain', '#8a4a34', 12, r2=0.11)
        m.cyl((3.5, H + 2.6, 0), 0.02, 1.6, 'steel', IRON, 6); m.box((3.5, H + 3.9, 0), (0.9, 0.04, 0.03), 'steel', IRON); m.prism([(0, 0), (0.3, 0.12), (0.3, -0.12)], 0.02, 'steel', IRON, (3.1, H + 3.9, 0))  # weathervane
        m.ball((0.9, 2.2, D / 2 + 0.2), 0.1, 'glow', '#ffb060', 8)
    with m((W / 2 + 2.2, 0, -1)):  # the stone dairy
        gable(m, 4.6, 5, 3.0, 1.8, 'fieldstone', '#ffffff', rcol='#5a5550', over=0.3); win(m, 0.5, 1.7, 2.5, lit=True)

@model('town')
def barn(m):
    W, D = 9, 12
    with m((0, 0, 0), (0, 90, 0)):
        m.box((0, 2, 0), (D, 4.4, W), 'oldsiding', '#b05a48')
        prof = [(-W / 2, 0), (W / 2, 0), (W * 0.36, 2.6), (0, 4.0), (-W * 0.36, 2.6)]
        m.prism(prof, D, 'oldsiding', '#b05a48', (0, 4.2, 0), (0, 90, 0))
        pts = [(-W / 2 - .3, -.2), (-W * .36, 2.65), (0, 4.08), (W * .36, 2.65), (W / 2 + .3, -.2)]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            m.box((0, 4.2 + (y0 + y1) / 2 + 0.05, (x0 + x1) / 2), (D + 0.6, 0.15, math.hypot(x1 - x0, y1 - y0) + 0.1), 'shingle', '#55524e', rot=(-math.degrees(math.atan2(y1 - y0, x1 - x0)), 0, 0))
    z = D / 2 + 0.05
    m.box((0, 1.8, z), (3.6, 3.6, 0.1), 'oldsiding', '#8a4034')
    for s in (-1, 1):
        m.box((s * 1.8, 1.8, z + 0.06), (0.15, 3.7, 0.06), 'wood', CREAM); m.box((s * 0.9, 1.8, z + 0.06), (0.12, 3.9, 0.05), 'wood', CREAM, rot=(0, 0, 26 * s)); m.box((s * 0.9, 1.8, z + 0.06), (0.12, 3.9, 0.05), 'wood', CREAM, rot=(0, 0, -26 * s))
    m.box((0, 3.65, z + 0.06), (3.8, 0.15, 0.06), 'wood', CREAM); m.box((0, 5.6, z), (1.4, 1.4, 0.1), 'plain', '#1a1410')
    m.box((0, 7.6, z + 0.5), (0.2, 0.2, 1.4), 'wood', CREAM); m.box((0, 3.85, z + 0.1), (7.4, 0.08, 0.08), 'steel', IRON)
    for s in (-1, 1):
        for k in (-1, 1): m.box((s * W / 2, 2, k * D / 2), (0.18, 4.4, 0.18), 'wood', CREAM)
        for i in range(4): win(m, s * W / 2, 2.2, -4.2 + i * 2.8, 0.9, 0.9, s * 90)
    m.box((0, 8.5, 0), (1.3, 1.2, 1.3), 'oldsiding', '#b05a48'); m.cyl((0, 9.1, 0), 1.15, 0.9, 'shingle', '#55524e', 4, r2=0.02, rot=(0, 45, 0))  # cupola
    for k in range(4):
        with m((0, 8.6, 0), (0, k * 90, 0)):
            for j in range(4): m.box((0, -0.25 + j * 0.16, 0.66), (0.8, 0.08, 0.04), 'wood', CREAM, rot=(30, 0, 0))
    m.cyl((0, 9.9, 0), 0.025, 1.0, 'steel', IRON, 6)

@model('town')
def haunthouse(m):
    c, t = '#8a8478', '#6a665c'
    m.box((0, 0, 0), (9.2, 1.6, 7.2), 'fieldstone', '#a0a0a0')
    with m((0, 0.7, 0)):
        gable(m, 9, 7, 5.4, 3.6, 'oldsiding', c, rcol='#4a4844', trim_col=t)
        with m((2.2, 0, 3.0), (0, 90, 0)): gable(m, 3.5, 4, 5.6, 2.8, 'oldsiding', c, rcol='#4a4844', trim_col=t)
        for x, y in ((-3, 1.7), (-3, 4.2), (-0.9, 4.2)): win(m, x, y, 3.5, trim=t)
        for y in (1.7, 4.2): win(m, 2.2, y, 4.75, trim=t)
        m.box((-3.85, 4.0, 3.62), (0.42, 1.4, 0.05), 'wood', '#3a4038', rot=(0, 0, 14)); m.box((-2.2, 1.7, 3.56), (0.42, 1.4, 0.05), 'wood', '#3a4038')
        m.box((-0.9, 1.1, 3.53), (1.1, 2.2, 0.08), 'darkwood'); m.box((-0.9, 1.2, 3.62), (1.6, 0.2, 0.05), 'planks', '#a09080', rot=(0, 0, 18)); m.box((-0.9, 0.8, 3.66), (1.6, 0.2, 0.05), 'planks', '#a09080', rot=(0, 0, -10))
        m.box((-2, -0.1, 4.5), (5, 0.2, 2), 'planks', '#807868')
        for i, x in enumerate((-4.3, -2.2, 0.1)): m.box((x, 1.3, 5.3), (0.14, 2.8, 0.14), 'wood', t, rot=(0, 0, (i - 1) * 4))
        m.box((-2.1, 2.8, 4.5), (5.4, 0.12, 2.4), 'shingle', '#4a4844', rot=(12, 0, 3))
        for x in (-2.5, 2.5): win(m, x, 1.7, -3.5, ry=180, trim=t, lit=x > 0); win(m, x, 4.2, -3.5, ry=180, trim=t)
        m.box((0, 1.1, -3.53), (1.1, 2.2, 0.08), 'darkwood'); m.box((0, 1.3, -3.6), (1.5, 0.18, 0.05), 'planks', '#a09080', rot=(0, 0, 8))
        m.box((0, -0.3, -4.1), (1.8, 0.6, 1.2), 'stone', '#a0a0a0')
        for s in (-1, 1): win(m, s * 4.5, 4.2, 0, ry=s * 90, trim=t); win(m, s * 4.5, 1.7, 1, ry=s * 90, trim=t)
        m.box((-2.5, 7.5, -1), (0.9, 4, 0.9), 'brick', '#a09088', rot=(0, 0, 3))
        q = np.random.default_rng(31)
        for i in range(9): m.box((-2.7 + q.uniform(-.4, .4), 9.5 + q.uniform(0, .2), -1 + q.uniform(-.4, .4)), (0.24, 0.1, 0.12), 'brick', '#a09088', rot=(q.uniform(-15, 15), q.uniform(0, 90), q.uniform(-15, 15)))
        for i in range(22):  # slates slipping off the roof
            u = q.uniform(0.3, 1.0); x = q.uniform(-4.6, 0.2); a = math.degrees(math.atan2(3.6, 3.5))
            m.box((x, 5.4 + 3.6 * (1 - u) + 0.22, 3.5 * u), (0.35, 0.03, 0.5), 'shingle', '#5a5854', rot=(a + q.uniform(-12, 6), q.uniform(-20, 20), q.uniform(-8, 8)))
        for i in range(7): m.box((-4.2 + i * 0.3 + (1.6 if i > 3 else 0), 0.4, 5.35), (0.06, q.uniform(0.4, 0.85), 0.05), 'wood', t, rot=(0, 0, q.uniform(-14, 14)))  # broken balusters
        m.box((-3.3, 0.75, 5.35), (2.0, 0.07, 0.08), 'wood', t, rot=(0, 0, -9))
        for x, y, z in ((-4.9, 9.0, 0), (4.9, 9.0, 0), (2.2, 8.4, 5.15)): m.cyl((x, y, z), 0.06, 0.7, 'wood', t, 6, r2=0.01)  # finials
        hangers(m, [(-4.5, 5.2, 3.7), (4.6, 5.2, 2.0), (-4.6, 4.5, -1.5), (3.5, 2.8, 4.9)], 8, 2.2, (0.6, 0.55, 0.45))

@model('town')
def stonewall(m):
    r = np.random.default_rng(5)
    for row in range(4):
        x = -2.0 + (row % 2) * 0.15
        while x < 1.95:
            w = r.uniform(0.3, 0.55); v = r.uniform(0.7, 1.1)
            m.ball((x + w / 2, 0.12 + row * 0.2, r.uniform(-.04, .04)), (w * 0.58, 0.13, 0.3 - row * 0.03), 'rock', (v, v * .97, v * .92), 10, rot=(0, r.uniform(-10, 10), r.uniform(-6, 6)), bump=0.2, seed=int(r.integers(99)))
            x += w * 0.95
    m.box((0, 0.38, 0), (3.9, 0.7, 0.3), 'rock', '#504c48')  # hearting, so no daylight shows through
    for i in range(9):  # coping stones set on edge
        v = r.uniform(0.75, 1.05); m.ball((-1.8 + i * 0.45, 0.86 + r.uniform(-.02, .04), 0), (0.24, 0.1, 0.24), 'rock', (v, v * .97, v * .92), 10, rot=(r.uniform(-8, 8), r.uniform(-20, 20), r.uniform(-10, 10)), bump=0.2, seed=200 + i)

@model('town')
def fence(m):
    for x in (-1.5, 0, 1.5):
        m.box((x, 0.55, 0), (0.12, 1.2, 0.12), 'planks', '#a09080', 0.01); m.cyl((x, 1.15, 0), 0.085, 0.08, 'planks', '#a09080', 4, r2=0.01, rot=(0, 45, 0))
        for y in (0.45, 0.9): m.box((x, y, 0.102), (0.02, 0.02, 0.01), 'steel', IRON)
    for y in (0.45, 0.9): m.box((0, y, 0.08), (3.1, 0.12, 0.04), 'planks', '#a89888')

@model('town')
def treefort(m):
    m.cyl((0, -0.3, 0), 0.45, 5, 'bark', '#c0b0a0', 10, r2=0.3)
    for i in range(5): a = i * 1.26; m.tube([(0, 3.5 + i * .3, 0), (math.cos(a) * 1.5, 5.5, math.sin(a) * 1.5), (math.cos(a) * 2.6, 7.5, math.sin(a) * 2.6)], [0.2, 0.12, 0.04], 'bark', '#c0b0a0', 6, n=6)
    m.box((0, 3.2, 0), (3.2, 0.12, 3.0), 'planks', '#c8b090')
    for s in (-1, 1):
        m.box((s * 1.55, 3.7, 0), (0.06, 0.9, 3.0), 'planks', '#c0a888'); m.tube([(0, 2.0, 0), (s * 1.4, 3.15, s)], 0.06, 'planks', '#a08870', 4)
        m.box((s * 0.25, 1.6, 1.75), (0.06, 3.4, 0.06), 'planks', '#c0a888', rot=(-8, 0, 0))
    m.box((0, 3.7, -1.45), (3.2, 0.9, 0.06), 'planks', '#c0a888')
    for i in range(8): m.box((0, 0.3 + i * 0.38, 1.95 - i * 0.053), (0.5, 0.05, 0.05), 'planks', '#c0a888')
    crown(m, (0, 7.4, 0), (3.6, 2.6, 3.6), 'maple', 110, 2.4, 4)

@model('town')
def vegrow(m):
    x, z = np.meshgrid(np.linspace(-0.45, 0.45, 9), np.linspace(-3.05, 3.05, 31), indexing='ij')
    P = np.stack([x, x * 0, z], -1); P[..., 1] = 0.13 * np.clip(1 - (np.abs(x) / 0.45) ** 3, 0, 1) * np.clip((3.05 - np.abs(z)) * 5, 0, 1) - 0.02 + 0.02 * geo.noise3(P * 4, 3)
    v, t, _ = geo.grid(P, flip=True); m.raw((v, t, np.stack([x.ravel(), z.ravel()], 1) / 1.5), 'soil', '#a89888', uv='keep')
    for i in range(10):
        z = -2.7 + i * 0.6
        for k in range(5): a = k * 1.26 + i; m.ball((math.cos(a) * .1, 0.2, z + math.sin(a) * .1), (0.13, 0.05, 0.1), 'flesh', '#5a8a48' if i % 2 else '#6a4a6a', 8, rot=(0, -math.degrees(a), 30))
        m.ball((0, 0.22, z), 0.11, 'flesh', '#7aa060' if i % 3 else '#3a6a30', 10, bump=0.2, seed=i)

@model('town')
def pumpkins(m):
    for i in range(6):
        x, z, s = R.uniform(-1.2, 1.2), R.uniform(-1.2, 1.2), R.uniform(0.18, 0.32)
        m.lathe([(0, 0), (s * .7, s * .05), (s, s * .6), (s * .7, s * 1.2), (0, s * 1.1)], (x, 0, z), 'flesh', '#d8701c', 30, mod=lambda A, Rr, Y: (Rr * (1 + 0.07 * np.cos(A * 10)), Y))
        m.cyl((x, s * 1.05, z), 0.025, 0.1, 'plain', '#5a5a2a', 5)
        m.ball((x + 0.35, 0.06, z + 0.1), (0.2, 0.03, 0.2), 'flesh', '#5a6a30', 8, bump=0.3, seed=i)

@model('town')
def corn(m):
    for i in range(14):
        x, z, h = R.uniform(-1, 1), R.uniform(-1.5, 1.5), R.uniform(1.8, 2.5)
        m.cyl((x, 0, z), 0.02, h, 'plain', '#a89060', 4, r2=0.008, caps=False)
        for k in range(5):
            a = k * 2.4 + i; y = 0.5 + k * 0.3
            m.tube([(x, y, z), (x + math.cos(a) * .3, y + .2, z + math.sin(a) * .3), (x + math.cos(a) * .55, y - .1, z + math.sin(a) * .55)], [0.03, 0.04, 0.005], 'plain', '#b8a070', 3, caps=False, flat=0.2)

@model('town')
def mailbox(m):
    m.box((0, 0.55, 0), (0.1, 1.1, 0.1), 'planks'); m.box((0, 1.2, 0), (0.22, 0.2, 0.5), 'metal', '#606870', 0.06, seg=2); m.box((0.12, 1.3, 0.1), (0.01, 0.2, 0.05), 'plain', '#c02020')

# Camazotz
def cwin(m, x, y, z, w, h, ry=0, frame='#b8b8b8'):
    """A recessed, identical window."""
    with m((x, y, z), (0, ry, 0)):
        m.quad((0, 0, 0.02), w, h, 'glass', '#2a3038'); m.quad((0, h * 0.36, 0.03), w, h * 0.28, 'plain', '#8c8c88')
        for s in (-1, 1): m.box((s * w / 2, 0, 0.06), (0.1, h + 0.1, 0.14), 'smooth', frame); m.box((0, s * h / 2, 0.06), (w + 0.1, 0.1, 0.14), 'smooth', frame)
        m.box((0, 0, 0.05), (0.05, h, 0.06), 'smooth', frame, -1); m.box((0, h * 0.2, 0.05), (w, 0.05, 0.06), 'smooth', frame, -1)
        m.box((0, -h / 2 - 0.08, 0.1), (w + 0.3, 0.08, 0.24), 'concrete', '#a0a0a0')

@model('town')
def boxhouse(m):
    g = '#a4a6a8'
    m.box((0, 1.7, 0), (7, 3.0, 6), 'formwork', g); m.box((0, 0.15, 0), (7.1, 0.4, 6.1), 'concrete', '#707274')
    for s in (-1, 1):  # parapet, downpipes, vents
        m.box((0, 3.68, s * 3.05), (7.3, 0.16, 0.14), 'smooth', '#8a8c8e'); m.box((s * 3.58, 3.68, 0), (0.14, 0.16, 6.2), 'smooth', '#8a8c8e')
        m.cyl((s * 3.35, 0.3, 3.08), 0.05, 2.9, 'steel', '#6a6c70', 8)
        m.cyl((s * 1.6 - 0.6, 3.6, 1.2), 0.12, 0.5, 'steel', '#707276', 10); m.cyl((s * 1.6 - 0.6, 4.1, 1.2), 0.2, 0.1, 'steel', '#707276', 10, r2=0.05)
        m.box((s * 3.53, 0.8, 2.0), (0.08, 0.4, 0.3), 'metal', '#808488')
        for j in range(4): m.box((s * 3.52, 2.5 + j * 0.07, -2.0), (0.05, 0.03, 0.5), 'steel', '#606266')
    m.box((-1.8, 3.9, -1.0), (1.2, 0.6, 0.9), 'cladding', '#8a8c90'); m.cyl((-1.8, 4.2, -1.0), 0.3, 0.05, 'steel', '#404246', 12)
    m.box((0.95, 1.9, 3.06), (0.12, 0.25, 0.12), 'steel', '#505256')
    m.box((0, 3.3, 0), (7.6, 0.22, 6.6), 'smooth', '#6e7072', 0.03); m.box((0, 3.5, 0), (7.2, 0.2, 6.2), 'concrete', '#808284')
    m.box((1.8, 3.9, -1.2), (0.7, 1.0, 0.7), 'concrete', '#8a8c8e'); m.box((1.8, 4.43, -1.2), (0.85, 0.08, 0.85), 'smooth', '#606264')
    m.box((0, 1.35, 3.02), (1.1, 2.1, 0.08), 'wood', '#5c6066'); m.box((0, 1.35, 3.03), (1.3, 2.25, 0.05), 'smooth', '#b8b8b8')
    for yy in (0.85, 1.8): m.box((0, yy, 3.07), (0.7, 0.7, 0.02), 'wood', '#54585e')
    m.ball((0.4, 1.3, 3.1), 0.04, 'steel', '#999999', 6); m.box((0, 2.7, 3.5), (2.2, 0.12, 1.1), 'smooth', '#6e7072')
    for s in (-1, 1): m.box((s * 0.95, 1.45, 3.95), (0.1, 2.5, 0.1), 'smooth', '#b0b0b0')
    m.box((0, 0.1, 3.6), (2.2, 0.2, 1.2), 'concrete', '#8a8c8e'); m.box((0, 0.2, 3.4), (2.0, 0.2, 0.8), 'concrete', '#8a8c8e')
    for x in (-2.2, 2.2): cwin(m, x, 1.8, 3.0, 1.3, 1.1); cwin(m, x, 1.8, -3.0, 1.3, 1.1, 180)
    for s in (-1, 1): cwin(m, s * 3.5, 1.8, 0, 1.3, 1.1, s * 90)
    m.box((0, 0.02, 6.1), (1.2, 0.05, 3.9), 'concrete', '#a8a8a8')
    for s in (-1, 1):
        m.box((s * 2.3, 0.3, 3.5), (2.2, 0.6, 0.6), 'fur', '#4e5e48', 0.12, seg=2)
        for i in range(7):
            z = 4.5 + i * 0.5; m.cyl((s * 0.85, 0, z), 0.012, 0.25, 'plain', '#4a5a40', 3, caps=False); m.ball((s * 0.85, 0.28, z), (0.08, 0.05, 0.08), 'plain', '#9a7078', 6)

@model('town')
def boxlight(m): m.quad((-2.2, 1.8, 3.1), 1.2, 1.0, 'glow', '#b8a070'); m.bake = dict(ground=False)

@model('town')
def apartments(m):
    m.box((0, 13.5, 0), (16, 21, 12), 'windows', '#c0c0c0')
    m.box((0, 1.5, 0), (16.3, 3, 12.3), 'formwork', '#8e8e8e'); m.box((0, 3.1, 0), (16.6, 0.3, 12.6), 'smooth', '#a0a0a0')
    m.box((0, 24.3, 0), (16.6, 0.6, 12.6), 'concrete', '#8a8a8a'); m.box((0, 24.8, 0), (16, 0.5, 12), 'concrete', '#7a7a7a'); m.box((3, 26, -2), (4, 2.5, 3), 'concrete', '#808080')
    for i in range(8):
        if i % 2 == 0:
            for z in (-1, 1): m.box((-8 + i * 2 + (0.2 if i == 0 else 0), 13.5, z * 6.1), (0.4, 21, 0.3), 'concrete', '#9a9a9a')
    for j in range(1, 7): m.box((0, 3 + j * 3, 0), (16.15, 0.15, 12.15), 'concrete', '#9a9a9a')
    m.box((0, 1.3, 6.17), (2.4, 2.6, 0.1), 'glass', '#1a1e22'); m.box((0, 1.3, 6.22), (0.1, 2.6, 0.1), 'steel', '#666666')
    m.box((0, 2.9, 7.2), (4, 0.2, 2.2), 'concrete', '#777777')
    for s in (-1, 1):
        m.box((s * 1.8, 1.4, 8.1), (0.25, 2.8, 0.25), 'concrete', '#8a8a8a')
        for i in range(2): cwin(m, s * (3.6 + i * 2.6), 1.6, 6.15, 1.6, 1.4)
    m.box((0, 0.1, 7.2), (4.4, 0.2, 2.4), 'concrete', '#808080')
    for i in range(4):  # plant on the roof
        m.box((-6 + i * 2.2, 25.6, 3), (1.4, 1.2, 1.4), 'cladding', '#808488'); m.cyl((-6 + i * 2.2, 26.2, 3), 0.45, 0.15, 'steel', '#505458', 10)
    m.cyl((-4, 25, -3), 1.3, 3, 'concrete', '#808080', 14); m.cyl((-4, 28, -3), 1.4, 0.8, 'concrete', '#707070', 14, r2=0.2)
    m.cyl((6.5, 25, -4), 0.08, 6, 'steel', '#606060', 6, r2=0.03)
    for s in (-1, 1):
        m.box((s * 8.1, 13.5, 6.1), (0.5, 21, 0.5), 'concrete', '#9a9a9a'); m.box((s * 8.1, 13.5, -6.1), (0.5, 21, 0.5), 'concrete', '#9a9a9a')
        for j in range(1, 7, 2): m.box((s * 8.4, 3.2 + j * 3, 0), (0.8, 0.15, 5), 'concrete', '#909090'); m.box((s * 8.78, 3.75 + j * 3, 0), (0.06, 1.0, 5), 'steel', '#606468')
        m.cyl((s * 7.6, 0, 6.25), 0.1, 24, 'steel', '#6a6a6a', 8)
    m.bake = dict(rays=6)

@model('town')
def office(m):
    m.box((0, 28, 0), (24, 44, 20), 'windows', '#b0b4b8'); m.box((0, 3, 0), (25, 6, 21), 'granite', '#8a8c90')
    m.box((0, 6.3, 0), (25.8, 0.6, 21.8), 'concrete', '#a0a0a0')
    for i in range(9):
        for z in (-1, 1): m.box((-12 + i * 3, 28, z * 10.2), (0.6, 44, 0.7), 'concrete', '#9a9a9c')
    for i in range(1, 7):
        for x in (-1, 1): m.box((x * 12.2, 28, -10 + i * 20 / 7), (0.7, 44, 0.6), 'concrete', '#9a9a9c')
    for i in range(8): m.box((-10.5 + i * 3, 2.4, 10.55), (2.2, 4.2, 0.1), 'glass', '#1a1e24'); m.box((-10.5 + i * 3, 3.2, 10.62), (2.2, 0.12, 0.1), 'steel', '#707070')
    m.box((0, 5, 11.5), (8, 0.4, 2.5), 'concrete', '#808080')
    m.box((0, 50.5, 0), (25.4, 1, 21.4), 'concrete', '#808080'); m.box((0, 55, 0), (16, 8, 13), 'windows', '#a0a4a8'); m.box((0, 59.3, 0), (17, 0.6, 14), 'concrete', '#808080')
    m.cyl((0, 59, 0), 0.4, 12, 'steel', '#606060', 6, r2=0.1)
    m.fine = False
    for s in (-1, 1):
        for i in range(3): m.box((s * 10.3, 52, -6 + i * 6), (2.4, 2, 3), 'cladding', '#808488')
        for k in (-1, 1): m.box((s * 12.2, 28, k * 10.2), (1.4, 46, 1.4), 'concrete', '#8e8e90')
        m.cyl((s * 5, 59.5, 3), 1.2, 2.5, 'steel', '#707070', 10)
    for j in range(1, 11): m.box((0, 6 + j * 4, 0), (24.5, 0.3, 20.5), 'concrete', '#8a8a8c')
    m.bake = dict(rays=4)

@model('town')
def central(m):
    W, H, D = 160, 220, 80; m.fine = False
    m.box((0, H / 2, -D / 2), (W, H, D), 'facade', '#8c8e90')
    for i in range(-10, 11):
        if abs(i) < 2: continue
        m.box((i * 7.5, H / 2 + 10, 1), (2.5, H - 20, 3), 'concrete', '#a0a0a0')
    for j in range(1, 22): m.box((0, 14 + j * 9, 0.3), (W - 6, 3, 0.6), 'glass', '#1a1e24')
    m.box((0, 7, 2), (W + 4, 14, 6), 'granite', '#7a7c80')
    m.box((0, 6, 5.1), (12, 12, 0.4), 'cladding', '#8a6a40', uvs=2)
    for j in range(1, 6): m.box((0, j * 40, -D / 2), (W + 3, 2.5, D + 3), 'concrete', '#84868a')
    for s in (-1, 1):
        for k in (0, 1): m.box((s * W / 2, H / 2 + 5, -k * D), (6, H + 10, 6), 'concrete', '#84868a')
        m.cyl((s * 30, H + 30, -D / 2), 1.0, 40, 'steel', '#606060', 8, r2=0.2); m.box((0, 13, 5.5), (18, 2, 2), 'granite', '#9a9a9a')
    for s in (-1, 1): m.box((s * 8, 6.5, 5.5), (2, 13, 2), 'granite', '#9a9a9a')
    for i in range(5): m.box((0, 0.1 + i * 0.0, 9 - i * 0.8), (40 - i * 2, 0.2 + i * 0.25, 6 - i * 1.0), 'granite', '#8a8a8a')
    m.box((0, H + 15, -D / 2), (W * 0.6, 30, D * 0.6), 'facade', '#808284'); m.box((0, H + 40, -D / 2), (W * 0.25, 20, D * 0.3), 'facade', '#78797c')
    m.bake = dict(rays=6, dist=10)

@model('town')
def itdome(m):
    """The great domed house of IT."""
    m.lathe([(0, 0), (23, 0), (23, 1), (22.3, 1), (22.3, 2), (21.6, 2), (21.6, 3), (20, 3)], (0, 0, 0), 'granite', '#6a6a72', 64)
    m.cyl((0, 3, 0), 19.5, 6, 'slabs', '#7a7a88', 64)
    m.lathe([(19.5, 8.6), (21, 8.8), (21.2, 9.4), (20.6, 9.8), (19.8, 9.8)], (0, 0, 0), 'granite', '#8a8a96', 64)
    prof = [(19.8 * math.cos(a), 9.6 + 16 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 18)]
    m.lathe(prof, (0, 0, 0), 'steel', '#b8b8cc', 64)
    for i in range(24):
        a = i / 24 * 6.283; d = np.array([math.sin(a), 0, math.cos(a)])
        m.tube([d * (r + 0.1) + [0, y + 0.1, 0] for r, y in prof[:-2]], np.linspace(0.45, 0.15, 16), 'steel', '#70708a', 5, caps=False)
        m.box(d * 20.2 + [0, 5.8, 0], (1.3, 5.8, 1.6), 'granite', '#8a8a96', rot=(0, math.degrees(a), 0))
        b = a + 6.283 / 48; e = np.array([math.sin(b), 0, math.cos(b)])
        if i not in (0, 23): m.box(e * 19.6 + [0, 6, 0], (1.6, 3.6, 0.3), 'glow', '#5a2cb0', rot=(0, math.degrees(b), 0))
    for k in (5, 10): r, y = prof[k]; m.cyl((0, y - 0.2, 0), r + 0.35, 0.5, 'steel', '#70708a', 64, r2=r + 0.1, caps=False)
    m.lathe([(3.2, 25), (3.2, 27), (2.4, 27.5), (2.4, 30), (3, 30.3), (0.4, 33), (0.1, 38)], (0, 0, 0), 'steel', '#9090a8', 20)
    m.cyl((0, 27.8, 0), 2.45, 1.8, 'glow', '#6a34d0', 20, caps=False)
    m.box((0, 4.2, 20.6), (7, 8.4, 3.4), 'granite', '#5a5a66'); m.box((0, 8.7, 20.8), (8, 0.8, 4), 'granite', '#7a7a88')
    for s in (-1, 1): m.cyl((s * 3.0, 0, 22.4), 0.55, 8.4, 'granite', '#8a8a96', 12)
    m.quad((0, 3.4, 22.35), 3.6, 6.2, 'glow', '#6a38c8')
    m.bake = dict(rays=6)

@model('town')
def smokestack(m):
    m.cyl((0, 0, 0), 4, 60, 'brick', '#a09088', 20, r2=2.4); m.cyl((0, 56, 0), 2.8, 2, 'concrete', '#555555', 20); m.box((10, 8, 0), (30, 16, 20), 'brick', '#908078')
    for y in (20, 32, 44): m.cyl((0, y, 0), 4 - 1.6 * y / 60 + 0.15, 0.8, 'steel', '#404040', 20)
    for i in range(5): m.prism([(-3, 0), (3, 0), (3, 4)], 20, 'concrete', '#606060', (-2 + i * 6, 16, 0))

@model('town')
def streetlamp(m):
    m.lathe([(0.16, 0), (0.16, 0.3), (0.1, 0.5), (0.07, 1.0), (0.05, 4.6)], (0, 0, 0), 'steel', '#4a4c50', 10)
    m.tube([(0, 4.5, 0), (0, 4.95, 0.1), (0, 5.05, 0.5), (0, 5.02, 1.0)], 0.04, 'steel', '#4a4c50', 6, n=8)
    m.ball((0, 5.0, 1.15), (0.17, 0.08, 0.3), 'steel', '#5a5c60', 14); m.ball((0, 4.95, 1.15), (0.13, 0.05, 0.24), 'glow', '#a0b0c0', 8)
    for y, rr in ((0.3, 0.18), (1.0, 0.09), (3.2, 0.075)): m.cyl((0, y, 0), rr, 0.06, 'steel', '#4a4c50', 10)
    m.box((0, 0.7, 0.09), (0.08, 0.2, 0.03), 'steel', '#3a3c40')

@model('town')
def ball(m): m.ball((0, 0.1, 0), 0.1, 'gloss', '#8a4a30', 12)

@model('town')
def cycle(m):
    for z in (-0.55, 0.55):
        pts = [(0, 0.33 + math.sin(a) * 0.32, z + math.cos(a) * 0.32) for a in np.linspace(0, 6.283, 17)]; m.tube(pts, 0.025, 'plain', '#1a1a1a', 5, caps=False)
    m.tube([(0, 0.33, -0.55), (0, 0.8, -0.2), (0, 0.85, 0.35), (0, 0.33, 0.55)], 0.025, 'steel', '#808890', 6); m.tube([(0, 0.8, -0.2), (0, 0.35, 0), (0, 0.85, 0.35)], 0.025, 'steel', '#808890', 6)
    m.tube([(0, 0.35, 0), (0, 0.33, -0.55)], 0.02, 'steel', '#808890', 5); m.box((0, 0.9, -0.22), (0.14, 0.05, 0.25), 'leather', '#222222', 0.02)
    m.tube([(-0.28, 1.0, 0.3), (0, 0.95, 0.35), (0.28, 1.0, 0.3)], 0.018, 'steel', '#aaaaaa', 5); m.box((0, 0.85, 0.6), (0.4, 0.25, 0.3), 'linen', '#8a8070', 0.02)

# ------------------------------------------------------------------ nature
@model('nature')
def maple(m): broadleaf(m, 11, 4, 'maple', 1, 110, 2.3)
@model('nature')
def maple2(m): broadleaf(m, 10, 4.2, 'maple', 21, 100, 2.3, col=(1, 0.8, 0.7), fork=0.35)
@model('nature')
def oak(m): broadleaf(m, 12, 5.2, 'oak', 2, 120, 2.6, limbs=8, pull=0.3, girth=0.04)
@model('nature')
def elm(m): broadleaf(m, 13, 5, 'twigs', 3, bark='#a09890', limbs=8, size=3.2, bare=True, pull=0.8)
@model('nature')
def appletree(m): broadleaf(m, 4.6, 2.3, 'apple', 4, 60, 1.5, limbs=6, fork=0.28, pull=0.3, girth=0.04)
@model('nature')
def blossom(m): broadleaf(m, 7, 3.4, 'blossom', 5, 100, 2.0, bark='#e0d0c8', pull=0.4)
@model('nature')
def greytree(m): broadleaf(m, 8, 3, 'grey', 6, 70, 2.2, bark='#a8a098', limbs=6)
@model('nature')
def birch(m): broadleaf(m, 10, 2.3, 'birch', 7, 80, 1.7, bark='#e8e4dc', mat='plaster', limbs=8, fork=0.4, girth=0.018, droop=0.5)
@model('nature')
def oakfar(m): broadleaf(m, 12, 5.2, 'oak', 2, 30, 4.0, limbs=6, lod=0.5)
@model('nature')
def blossomfar(m): broadleaf(m, 7, 3.4, 'blossom', 5, 30, 3.0, bark='#e0d0c8', limbs=6, lod=0.5)
@model('nature')
def maplefar(m): broadleaf(m, 11, 4, 'maple', 1, 30, 3.6, limbs=6, lod=0.5)
@model('nature')
def pine(m): conifer(m, 16, 1)
@model('nature')
def pine2(m): conifer(m, 12, 2, tile='pine2', low=0.12, width=0.24, col=(0.9, 1, 0.95))
@model('nature')
def pinefar(m): conifer(m, 16, 3, 0.45)
@model('nature')
def flowers(m): tuft(m, 'flowers', 3, 0.7)
@model('nature')
def tufts(m): tuft(m, 'grass', 4, 0.8, lean=0.45)
@model('nature')
def drytuft(m): tuft(m, 'dry', 4, 0.7, lean=0.45)
@model('nature')
def fern(m): tuft(m, 'fern', 5, 1.1, lean=0.9)
@model('nature')
def bush(m): shrub(m, 'oak', 11)
@model('nature')
def sumac(m): shrub(m, 'sumac', 12, (1.0, 1.0, 1.0), 24, 1.2)

def rock(m, rad, seed, mat='rock', col='#ffffff', seg=14, lo=False):
    """A weathered boulder: a lumpy core sheared by a few fracture planes."""
    r = np.random.default_rng(seed); seg = max(seg, 12)
    v, t, u = geo.ellipsoid((0, 0, 0), (1, 1, 1), *((10, 6) if lo else (seg + 6, seg * 2 // 3 + 4)))
    d = 1 + 0.25 * geo.noise3(v * 1.1, seed) + 0.1 * geo.noise3(v * 3, seed + 1) + 0.04 * geo.noise3(v * 8, seed + 2)
    v = v * d[:, None]
    for _ in range(7):
        n = norm(r.normal(size=3)); k = r.uniform(0.6, 0.9); o = v @ n - k; v = v - np.maximum(o, 0)[:, None] * n * 0.85
    v = v * rad; v[:, 1] = np.maximum(v[:, 1], -rad[1] * 0.3) + rad[1] * 0.25
    g = np.clip(0.75 + 0.35 * (v[:, 1] / rad[1]) + 0.15 * geo.noise3(v / max(rad) * 4, seed), 0.5, 1.1)
    k = SCALE[mat] * 0.6; rr = (rad[0] + rad[2]) / 2
    m.raw((v, t, u * [max(1, round(2 * np.pi * rr / k)), np.pi * (rr + rad[1]) / 2 / k] + (seed * 0.37) % 1), mat, uv='keep', cols=np.clip(hexc(col) * g[:, None], 0, 1))

@model('nature')
def rock1(m): scan(m, 'rock_moss_set_01', part='rock04', fit=(2.3, 1.3, 2.0), sink=0.25)
@model('nature')
def rock2(m): scan(m, 'boulder_01', fit=(3.4, 2.0, 3.4), sink=0.12)
@model('nature')
def rock3(m): scan(m, 'rock_moss_set_01', part='rock03', fit=(1.2, 0.7, 1.1), sink=0.25)
@model('nature')
def rock4(m): scan(m, 'namaqualand_boulder_03', fit=(2.6, 1.6, 3.0), sink=0.1, col='#c8d0e0')
@model('nature')
def rock5(m): scan(m, 'namaqualand_boulder_02', fit=(3.2, 1.2, 1.7), sink=0.1, col='#c8d0e0')
@model('nature')
def pebble(m): scan(m, 'rock_07', s=2.5, sink=0.2)
@model('nature')
def stump(m): scan(m, 'tree_stump_01', s=(0.9, 1.4, 0.9), sink=0.3)
@model('nature')
def log(m): scan(m, 'dead_tree_trunk_02', fit=(4.2, 0.9, 1.0), sink=0.3)

# ------------------------------------------------------------------ other worlds
@model('alien')
def monolith(m):
    """A towering weathered granite spire."""
    def mod(A, Rr, Y):
        P = np.stack([np.sin(A) * 1.5, Y * 0.08, np.cos(A) * 1.5], -1)
        ledge = 0.04 * (np.mod(Y * 0.17 + 0.8 * np.sin(A * 2) + geo.noise3(P, 9), 1.0) - 0.5)  # strata
        return Rr * (1 + 0.3 * geo.noise3(P, 3) + 0.08 * geo.noise3(P * 4, 4) + 0.06 * np.sin(A * 5 + Y * 0.05) + ledge), Y
    prof = [(7.5, -3)] + [(6.2 - 3.6 * (t ** 1.6) + 0.5 * math.sin(t * 11), t * 40) for t in np.linspace(0.02, 1, 48)] + [(2.0, 41.5), (1.0, 42.3), (0, 42.5)]
    m.lathe(prof, (0, 0, 0), 'cragrock', '#ffffff', 32, mod=mod); m.bake = dict(rays=6, dist=8)
    for i in range(3):  # lesser spires at its foot
        a = i * 2.2 + 0.4
        with m((math.cos(a) * 7, 0, math.sin(a) * 7), sc=(0.45, 0.25 + 0.08 * i, 0.45)): m.lathe(prof[::4] + [(0, 42.5)], (0, 0, 0), 'cragrock', '#e8e8e8', 10, mod=mod)

@model('alien')
def arch(m):
    a = np.linspace(0, math.pi, 56); pts = np.array([(math.cos(q) * 18, math.sin(q) * 30 - 2, math.sin(q * 2) * 1.0) for q in a])
    v, t, u = geo.tube(pts, 4.8 - 2.3 * np.sin(a) ** 0.7, 24, up=(0, 0, 1))
    c = np.repeat(pts, 25, 0); d = v - c; k = 1 + 0.3 * geo.noise3(v * 0.08, 5) + 0.12 * geo.noise3(v * 0.3, 6) + 0.05 * np.sin(v[:, 1] * 1.7)
    w = c + d * k[:, None]; g = np.clip(0.8 + 0.25 * geo.noise3(w * 0.15, 7) + 0.08 * np.sin(w[:, 1] * 1.7), 0.55, 1)
    m.raw((w, t, u[:, ::-1] * [4, 14]), 'cragrock', uv='keep', cols=np.stack([g, g, g], 1)); m.bake = dict(rays=6, dist=8)

@model('alien')
def bellflower(m):
    m.tube([(0, 0, 0), (0.05, 0.6, 0), (0.25, 0.95, 0), (0.4, 0.85, 0)], [0.02, 0.016, 0.012, 0.01], 'plain', '#4a7a3a', 5, n=10)
    tuft(m, 'fern', 3, 0.5, at=(0, -0.05, 0), lean=0.6)
    for i in range(22):
        a = i * 2.4; t = i / 22; rr = 0.03 + 0.14 * t; p = (0.4 + math.cos(a) * rr, 0.86 - t * 0.24, math.sin(a) * rr)
        m.lathe([(0.035, -0.06), (0.022, -0.03), (0.015, 0), (0, 0.01)], p, 'glow', ['#c08030', '#c06080', '#c0a050'][i % 3], 5, rot=(math.sin(a) * -30, 0, math.cos(a) * 30))

@model('alien')
def bonfire(m):
    for i in range(10): a = i * 0.628; m.ball((math.cos(a) * .8, 0.1, math.sin(a) * .8), (0.2, 0.15, 0.18), 'rock', '#888888', 14, bump=.2, seed=i)
    for i in range(6): a = i * 1.05; m.tube([(math.cos(a) * .6, 0.05, math.sin(a) * .6), (math.cos(a) * .05, 0.8, math.sin(a) * .05)], [0.08, 0.05], 'bark', '#604030', 12)
    m.cyl((0, 0, 0), 0.6, 0.05, 'glow', '#802000', 12)
@model('alien')
def cushions(m):
    m.cyl((0, 0, 0), 1.3, 0.03, 'carpet', '#7a3a6a', 20)
    m.box((0, 0.2, 0), (1.1, 0.36, 0.9), 'velvet', '#a0407a', 0.14, seg=3)
    for i, c in enumerate(('#c8a040', '#5a4aa0', '#a03a4a')): a = 2.2 + i * 0.95; m.box((math.cos(a) * .75, 0.3, -abs(math.sin(a)) * .6 - .1), (0.6, 0.5, 0.25), 'velvet', c, 0.1, seg=2, rot=(-20, -math.degrees(a) - 90, 0))
@model('alien')
def orbstand(m):
    m.lathe([(0, 0), (0.3, 0), (0.25, 0.08), (0.08, 0.2), (0.06, 0.6), (0.2, 0.75), (0.22, 0.82), (0, 0.78)], (0, 0, 0), 'steel', BRASS, 16)
@model('alien')
def stalag(m):
    prof = [(1.3, -0.5)] + [(1.1 * (1 - t) ** 1.3 + 0.03, t * 4.6) for t in np.linspace(0.05, 1, 18)] + [(0, 4.7)]
    def mod(A, Rr, Y):
        P = np.stack([np.sin(A), Y * 0.7, np.cos(A)], -1); return Rr * (1 + 0.3 * geo.noise3(P, 8) + 0.08 * np.sin(Y * 9 + A * 2)), Y
    m.lathe(prof, (0, 0, 0), 'rock', '#8a8490', 20, mod=mod)
    with m((0.9, 0, 0.3), sc=0.45): m.lathe(prof[::2] + [(0, 4.7)], (0, 0, 0), 'rock', '#8a8490', 12, mod=mod)
    with m((-0.5, 0, -0.9), sc=0.3): m.lathe(prof[::2] + [(0, 4.7)], (0, 0, 0), 'rock', '#8a8490', 10, mod=mod)

@model('alien')
def cavemouth(m):
    for i in range(13):
        a = i / 12 * math.pi
        with m((math.cos(a) * 9, math.sin(a) * 8 - 1, R.uniform(-1, 1)), (0, R.uniform(0, 90), 0)): rock(m, (4.5, 4, 4), 20 + i, 'rock', '#8a8a90', 16)
    for s in (-1, 1):
        for k in range(3):
            with m((s * (14 + k * 7), -1, -k * 2)): rock(m, (7, 9 - k * 2, 7), 40 + k + s, 'rock', '#808088', 12)
    with m((0, 9, -6)): rock(m, (14, 8, 10), 50, 'rock', '#808088', 14)
    m.bake = dict(rays=6)

@model('alien')
def mainframe(m):
    """A bank of three calculating cabinets with tape reels, lamps and cabling."""
    body, dark, trim = '#8a949c', '#2c3036', '#a8b0b8'
    m.box((0, 0.08, 0), (3.0, 0.16, 0.96), 'plain', dark)
    m.box((0, 1.36, -0.04), (2.96, 2.4, 0.9), 'cladding', body, 0.02)
    for i in range(3):
        x = -0.98 + i * 0.98; u = (i % 2) * 0.5; v = 0.75 - (i % 2) * 0.25
        m.box((x, 1.36, 0.42), (0.92, 2.3, 0.06), 'plain', '#3a4048')
        # upper lamp field, middle reels or dials, lower vents
        m.quad((x, 2.1, 0.455), 0.8, 0.4, 'panel', uv=(u, v, u + 0.5, v + 0.25))
        if i == 1:
            m.quad((x, 1.45, 0.455), 0.8, 0.8, 'panel', uv=(0.0, 0.25, 0.5, 0.75))
        else:
            m.box((x, 1.45, 0.46), (0.8, 0.8, 0.02), 'plain', '#1c2026')
            for s in (-1, 1):
                with m((x + s * 0.19, 1.55, 0.47), (90, 0, 0)):
                    m.cyl((0, 0, 0), 0.17, 0.03, 'steel', '#b0b4b8', 16); m.cyl((0, 0.03, 0), 0.11, 0.005, 'plain', '#4a3428', 14); m.cyl((0, 0.03, 0), 0.035, 0.03, 'steel', '#d0d0d0', 8)
                    for k in range(3): a = k * 2.09 + i; m.box((math.cos(a) * 0.14, 0.033, math.sin(a) * 0.14), (0.03, 0.01, 0.05), 'plain', '#202428', rot=(0, -math.degrees(a), 0))
            m.box((x, 1.22, 0.49), (0.5, 0.1, 0.05), 'steel', '#70767c'); m.box((x, 1.22, 0.518), (0.3, 0.02, 0.01), 'glow', '#c04020')
        m.quad((x, 0.65, 0.455), 0.8, 0.6, 'panel', uv=(0.5, 0.75, 1.0, 1.0) if i == 1 else (0.0, 0.0, 0.5, 0.25))
        for y in (0.98, 1.88): m.box((x, y, 0.47), (0.9, 0.05, 0.05), 'steel', trim)
        m.box((x + 0.43, 1.4, 0.49), (0.025, 0.3, 0.05), 'steel', '#c0c4c8')
    for i in range(4): m.box((-1.47 + i * 0.98, 1.36, 0.46), (0.07, 2.4, 0.1), 'metal', '#6a727a')
    m.box((0, 2.62, 0), (3.04, 0.14, 1.04), 'metal', '#6a727a', 0.02)
    m.box((0, 2.8, -0.15), (0.5, 0.24, 0.4), 'metal', '#5a6068'); m.cyl((0, 2.9, -0.15), 0.12, 3.7, 'steel', '#4a5058', 8, caps=False)
    for k in range(3):
        x = -1.0 + k * 0.12; m.tube([(x, 2.68, 0.1), (x, 3.1, 0.05), (x + 0.3, 3.35, -0.2), (x + 0.4, 6.6, -0.25)], 0.035, 'plain', ['#202226', '#3a2420', '#26303a'][k], 5, n=8, caps=False)
    for k in range(5): m.cyl((0, 3.2 + k * 0.7, -0.15), 0.15, 0.06, 'steel', '#6a7078', 10)  # collars on the riser
    m.box((0.9, 2.78, -0.1), (0.7, 0.18, 0.6), 'cladding', '#5a6068')
    for k in range(4): m.box((0.9, 2.88, -0.3 + k * 0.13), (0.6, 0.03, 0.04), 'steel', '#80868e')
    for s in (-1, 1):
        for k in range(6): m.box((s * 1.49, 1.6 + k * 0.08, -0.05), (0.03, 0.03, 0.5), 'steel', '#70767c')
    m.bake = dict(dist=1.0)

@model('alien')
def console(m):
    m.box((0, 0.06, 0), (1.9, 0.12, 0.8), 'plain', '#2a2c30'); m.box((0, 0.45, 0), (2.0, 0.7, 0.9), 'metal', '#7a828a', 0.02)
    for i in range(3): m.box((-0.64 + i * 0.64, 0.45, 0.455), (0.56, 0.5, 0.02), 'metal', '#6a727a'); m.box((-0.45 + i * 0.64, 0.5, 0.48), (0.03, 0.14, 0.04), 'steel', '#c0c0c0')
    m.prism([(-0.45, 0), (0.45, 0), (0.45, 0.5), (0.1, 0.5), (-0.45, 0.1)], 2.0, 'metal', '#8a929a', (0, 0.8, 0), (0, 90, 0))
    m.box((0, 0.82, 0.05), (2.1, 0.05, 1.05), 'steel', '#9aa0a8', 0.01)
    m.quad((0, 1.11, 0.185), 1.8, 0.6, 'panel', rot=(-54, 0, 0), uv=(0, 0.25, 1.5, 0.75))
    for i in range(6):
        with m((-0.75 + i * 0.3, 1.0, 0.33), (36, 0, 0)): m.cyl((0, 0, 0), 0.035, 0.04, 'gloss', '#a02020' if i % 2 else '#d0d0c8', 8)
    m.box((0, 1.5, -0.3), (1.2, 0.45, 0.25), 'metal', '#6a727a', 0.02); m.quad((0, 1.5, -0.17), 1.05, 0.34, 'panel', uv=(0, 0.8, 1, 1))

@model('alien')
def mbench(m):
    m.box((0, 0.42, 0), (3, 0.12, 0.62), 'marble', '#a8c0b0', 0.025, seg=2); m.box((0, 0.34, 0), (2.8, 0.05, 0.5), 'marble', '#88a090', 0.01)
    for x in (-1.1, 1.1):
        m.box((x, 0.17, 0), (0.26, 0.32, 0.44), 'marble', '#98b0a0', 0.02); m.box((x, 0.04, 0), (0.36, 0.08, 0.54), 'marble', '#88a090', 0.015)

@model('alien')
def throne(m):
    st = '#4a4e56'
    m.box((0, 0.06, 0), (1.1, 0.12, 1.0), 'marble', st, 0.02); m.box((0, 0.27, 0), (0.9, 0.34, 0.8), 'marble', st, 0.03)
    m.box((0, 0.48, 0.03), (0.7, 0.1, 0.7), 'velvet', '#6a1414', 0.04, seg=2)
    m.prism([(-0.48, 0), (0.48, 0), (0.48, 1.9), (0.3, 2.5), (0, 2.9), (-0.3, 2.5), (-0.48, 1.9)], 0.16, 'marble', st, (0, 0.1, -0.4), bev=0.02)
    m.prism([(-0.32, 0), (0.32, 0), (0.32, 1.4), (0, 1.9), (-0.32, 1.4)], 0.05, 'velvet', '#6a1414', (0, 0.6, -0.31))
    m.tube([(-0.4, 0.5, -0.31), (-0.4, 2.0, -0.31), (0, 2.85, -0.31), (0.4, 2.0, -0.31), (0.4, 0.5, -0.31)], 0.015, 'steel', BRASS, 5)
    m.ball((0, 2.3, -0.31), (0.07, 0.07, 0.03), 'glow', '#ff2010', 10)
    for s in (-1, 1):
        m.box((s * 0.43, 0.6, 0), (0.12, 0.3, 0.8), 'marble', st, 0.02); m.box((s * 0.43, 0.77, 0.02), (0.16, 0.05, 0.86), 'steel', '#8a7040', 0.015)
        m.ball((s * 0.43, 0.83, 0.4), 0.06, 'steel', BRASS, 10)

@model('alien')
def feast(m):
    m.cyl((0, 0, 0), 0.08, 0.74, 'steel', '#888888', 8); m.cyl((0, 0, 0), 0.4, 0.04, 'steel', '#888888', 14)
    m.lathe([(0.95, 0.3), (0.9, 0.76), (0, 0.76)], (0, 0, 0), 'linen', '#f4f4f0', 28, mod=lambda A, Rr, Y: (Rr * (1 + .03 * np.sin(A * 14) * (Y < .7)), Y))
    m.lathe([(0, 0), (0.3, 0), (0.34, 0.03), (0, 0.02)], (0, 0.76, 0), 'steel', '#cccccc', 16); m.ball((0, 0.9, 0), (0.2, 0.13, 0.15), 'gloss', '#a8602a', 12)
    for s in (-1, 1): m.ball((s * 0.17, 0.9, 0.1), (0.08, 0.06, 0.06), 'gloss', '#a0582a', 8)
    for i in range(6):
        a = i * 1.047 + 0.5; x, z = math.cos(a) * .6, math.sin(a) * .6
        if i % 2: plate(m, (x, 0.76, z))
        else: m.lathe([(0, 0), (.06, 0), (.12, .08), (0, .06)], (x, 0.76, z), 'gloss', '#eeeeee', 10); m.ball((x, 0.83, z), (0.1, 0.04, 0.1), 'plain', ['#e8e0c0', '#5a9a40', '#901020'][i // 2], 8)
@model('alien')
def steelchair(m):
    m.box((0, 0.45, 0), (0.44, 0.05, 0.44), 'steel', '#8a8e94', 0.01); m.box((0, 0.75, -0.21), (0.44, 0.5, 0.04), 'steel', '#8a8e94', 0.01); legs(m, 0.44, 0.44, 0.45, 0.03, '#8a8e94', 'steel', 0.03)
@model('alien')
def columnbase(m):
    m.lathe([(0, 0), (1.5, 0), (1.5, 0.12), (1.45, 0.15), (1.3, 0.22), (1.25, 0.25), (1.25, 0.3), (0, 0.3)], (0, 0, 0), 'steel', '#9aa0a8', 40); m.cyl((0, 0.3, 0), 1.15, 0.02, 'glow', '#406080', 32)
    m.cyl((0, 0.05, 0), 1.51, 0.03, 'glow', '#305080', 40, caps=False)
    for i in range(8): a = i * 0.785; m.box((math.sin(a) * 1.38, 0.2, math.cos(a) * 1.38), (0.12, 0.16, 0.2), 'metal', '#707880', 0.01, rot=(0, math.degrees(a), 0))
    m.lathe([(0, 3.3), (1.2, 3.3), (1.3, 3.38), (1.3, 3.45), (1.5, 3.5), (1.5, 3.6)], (0, 0, 0), 'steel', '#9aa0a8', 40)

@model('alien')
def dais(m):
    st, dk = '#6a6070', '#4a4452'
    m.lathe([(0, 0), (4, 0), (4, 0.2), (3.95, 0.25), (3.3, 0.25), (3.3, 0.45), (3.25, 0.5), (2.6, 0.5), (2.6, 0.78), (2.5, 0.84), (2.2, 0.9), (0, 0.9)], (0, 0, 0), 'marble', st, 64)
    m.cyl((0, 0.6, 0), 2.62, 0.06, 'glow', '#c02040', 64, caps=False); m.cyl((0, 0.33, 0), 3.32, 0.03, 'glow', '#801030', 64, caps=False)
    for i in range(16):
        a = i / 16 * 6.283; m.box((math.sin(a) * 4.0, 0.12, math.cos(a) * 4.0), (0.3, 0.3, 0.2), 'marble', dk, 0.02, rot=(0, math.degrees(a), 0))
    for i in range(6):  # cradling prongs
        a = i / 6 * 6.283 + 0.5; d = np.array([math.sin(a), 0, math.cos(a)])
        m.tube([d * 2.0 + [0, 0.85, 0], d * 2.25 + [0, 1.3, 0], d * 2.15 + [0, 1.8, 0], d * 1.85 + [0, 2.1, 0]], [0.13, 0.1, 0.06, 0.015], 'steel', '#8a8090', 8, n=10)
        m.ball(d * 2.0 + [0, 0.92, 0], (0.2, 0.1, 0.2), 'steel', '#6a6070', 10)

@model('alien')
def pillar(m):
    fl = lambda A, Rr, Y: (Rr * (1 - 0.06 * np.abs(np.cos(A * 8)) * ((Y > 1) & (Y < 8.8))), Y)
    m.lathe([(0, 0), (1.05, 0), (1.05, 0.35), (0.95, 0.4), (0.98, 0.5), (0.85, 0.62), (0.88, 0.72), (0.76, 0.85), (0.75, 1.2), (0.74, 4), (0.68, 8.6), (0.68, 8.9), (0.76, 9.0), (0.72, 9.1), (0.95, 9.5), (1.05, 9.6), (1.05, 9.7), (0, 9.7)], (0, 0, 0), 'blocks', '#b0a8a0', 48, mod=fl)
    m.box((0, 9.85, 0), (2.3, 0.3, 2.3), 'blocks', '#b0a8a0', 0.04)

@model('alien')
def ixplant(m):
    r = np.random.default_rng(4)
    for i in range(8):
        a = i * 2.4; L = r.uniform(0.8, 1.9); d = r.uniform(0.3, 0.9)
        pts = np.array([(math.cos(a) * d * t * t, L * t, math.sin(a) * d * t * t) for t in np.linspace(0, 1, 6)])
        m.tube(pts, np.linspace(0.05, 0.012, 6), 'bark', '#d0c8c0', 4, caps=False)
        e = pts[-1]; m.lathe([(0, -0.1), (0.06, -0.06), (0.09, 0.02), (0.07, 0.1), (0.03, 0.16), (0, 0.2)], e, 'fur', '#b0a8a0', 8, mod=lambda A, Rr, Y: (Rr * (1 + .12 * np.cos(A * 5)), Y))
    for i in range(7):
        a = i * 0.9; d = np.array([math.cos(a), 0, math.sin(a)])
        m.tube([(0, 0, 0), d * 0.3 + [0, 0.35, 0], d * 0.7 + [0, 0.3, 0], d * 0.9 + [0, 0.05, 0]], [0.02, 0.1, 0.08, 0.01], 'cloth2', '#8a8078', 4, n=6, flat=0.12, caps=False)

@model('alien')
def ixtree(m):
    r = np.random.default_rng(9); hang = []
    trunk = grow(r, (0, -0.5, 0), (0.1, 1, 0), 6.5, 8, 0.2, 0.12); m.tube(trunk, np.linspace(0.7, 0.2, 9) * [1.4, 1, 1, 1, 1, 1, 1, 1, 1], 'bark', '#e0d8d0', 18, caps=False, n=16)
    for i in range(6):
        a = i * 1.05; d = np.array([math.cos(a), 0, math.sin(a)]); m.tube([d * .3 + [0, 1.2, 0], d * 1.0 + [0, .3, 0], d * 1.8 - [0, .3, 0]], [.3, .2, .08], 'bark', '#e0d8d0', 9, n=6, caps=False)
    for i in range(8):
        a = i * 2.4; p, _ = along(trunk, 0.6 + 0.05 * i); d = np.array([math.cos(a), 0.7, math.sin(a)])
        limb = grow(r, p, d, r.uniform(3, 4.2), 5, -0.5, 0.1); m.tube(limb, np.linspace(0.22, 0.04, 6), 'bark', '#e0d8d0', 9, caps=False)
        for q in limb[2:]:
            crown(m, q + [0, 0.2, 0], (1.3, 0.5, 1.3), 'ixchel', 6, 2.0, int(r.integers(999)))
        hang += [limb[3], limb[4], limb[5]]
    hangers(m, hang, 3, 2.6); m.bake = dict(rays=6)

@model('alien')
def nest(m):
    """A deep, soft bed heaped with pelts."""
    def mod(A, Rr, Y):
        P = np.stack([np.sin(A) * 2, Y * 3, np.cos(A) * 2], -1); n = geo.noise3(P, 4)
        return Rr * (1 + 0.05 * n + 0.02 * np.sin(A * 11)), Y + (0.07 * n + 0.03 * np.sin(A * 9 + Rr * 4)) * (Y > 0.2)
    prof = [(1.7, 0), (1.85, 0.15), (1.86, 0.35), (1.78, 0.55), (1.6, 0.7), (1.4, 0.74), (1.2, 0.66), (1.05, 0.52), (0.9, 0.42), (0.5, 0.36), (0, 0.35)]
    m.lathe(prof, (0, 0, 0), 'fur', '#a89888', 56, sx=1.0, sz=1.25, mod=mod)
    m.ball((0, 0.36, 0), (1.15, 0.16, 1.45), 'fur', '#c8b8a8', 24, bump=0.08)
    r = np.random.default_rng(3)
    for i in range(9):
        a = 1.6 + i * 0.39; m.ball((math.sin(a) * 1.25, 0.62 + r.uniform(-.04, .08), math.cos(a) * 1.55), (0.42, 0.2, 0.3), 'fur', ['#b8a898', '#988878', '#c8b8a8', '#a09084'][i % 4], 14, rot=(r.uniform(-15, 15), math.degrees(a), 0), bump=0.2, seed=i)
    for i in range(4):  # pelts spilling over the rim
        a = 0.4 + i * 1.6; m.ball((math.sin(a) * 1.7, 0.3, math.cos(a) * 2.1), (0.6, 0.32, 0.25), 'fur', ['#8a7a6c', '#b0a090'][i % 2], 14, rot=(-20, math.degrees(a), 0), bump=0.2, seed=20 + i)

@model('alien')
def chimes(m):
    m.tube([(-1, 0, 0), (-0.95, 1.5, 0.05), (-0.85, 2.6, 0), (0, 3.2, 0), (0.85, 2.6, 0), (0.95, 1.5, -0.05), (1, 0, 0)], [0.12, 0.09, 0.08, 0.07, 0.08, 0.09, 0.12], 'bark', '#c0b8b0', 14, n=24)
    for i in range(9):
        x = -0.64 + i * 0.16; top = 3.15 - x * x * 0.75; L = 0.5 + ((i * 5) % 7) * 0.13
        m.cyl((x, top - L, 0), 0.006, L, 'plain', '#6a645c', 3, caps=False)
        m.lathe([(0, -0.2), (0.04, -0.15), (0.065, -0.05), (0.06, 0.05), (0.03, 0.12), (0, 0.14)], (x, top - L - 0.12, 0), 'smooth', ['#c8c0b8', '#a8a098', '#d8d0c4'][i % 3], 10, sz=0.6)

@model('alien')
def roundtable(m):
    m.lathe([(0, 0), (1.6, 0), (1.2, 0.4), (1.1, 1.0), (3.6, 1.15), (3.7, 1.3), (3.6, 1.4), (0, 1.4)], (0, 0, 0), 'blocks', '#a8a098', 40)
    r = np.random.default_rng(2)
    for i in range(10):
        a = i * 0.628; x, z = math.cos(a) * 2.6, math.sin(a) * 2.6
        m.lathe([(0, 0), (0.2, 0), (0.35, 0.12), (0, 0.05)], (x, 1.4, z), 'stone', '#c0b8b0', 12)
        for k in range(4): m.ball((x + r.uniform(-.12, .12), 1.55, z + r.uniform(-.12, .12)), r.uniform(.08, .13), 'flesh', ['#8a8078', '#a09080', '#707068'][k % 3], 10)
@model('alien')
def stonebench(m):
    m.box((0, 0.7, 0), (2.6, 0.2, 0.9), 'blocks', '#a09890', 0.05, seg=2); m.box((0, 0.57, 0), (2.4, 0.08, 0.75), 'blocks', '#908880', 0.02)
    for s in (-1, 1):
        m.lathe([(0.36, 0), (0.36, 0.1), (0.26, 0.16), (0.22, 0.3), (0.26, 0.46), (0.34, 0.55)], (s * 0.9, 0, 0), 'blocks', '#989088', 16)

@model('alien')
def greatarch(m):
    fl = lambda A, Rr, Y: (Rr * (1 - 0.05 * np.abs(np.cos(A * 8)) * ((Y > 1.3) & (Y < 8.6))), Y)
    for s in (-1, 1):
        m.box((s * 5, 0.3, 0), (2.8, 0.6, 2.8), 'blocks', '#a8a098', 0.05)
        m.lathe([(1.3, 0.6), (1.3, 0.75), (1.15, 0.9), (1.18, 1.0), (1.0, 1.2), (0.98, 1.5), (0.95, 5), (0.86, 8.4), (0.86, 8.7), (0.98, 8.8), (0.92, 8.95), (1.2, 9.3), (1.25, 9.4)], (s * 5, 0, 0), 'blocks', '#b0a8a0', 48, mod=fl)
        m.box((s * 5, 9.55, 0), (2.7, 0.35, 2.7), 'blocks', '#b0a8a0', 0.04)
    n = 17
    for i in range(n):  # voussoirs
        a0, a1 = i / n * math.pi + 0.004, (i + 1) / n * math.pi - 0.004; ro = 6.2 if i != n // 2 else 6.5
        poly = [(math.cos(a0) * 4.2, math.sin(a0) * 4.2), (math.cos(a0) * ro, math.sin(a0) * ro), (math.cos(a1) * ro, math.sin(a1) * ro), (math.cos(a1) * 4.2, math.sin(a1) * 4.2)]
        g = 0.62 + 0.06 * ((i * 7) % 3) / 2; m.prism(poly, 2.0 if i != n // 2 else 2.3, 'blocks', (g * 1.08, g * 1.03, g * 0.98), (0, 9.7, 0), bev=0.04)
        am = (a0 + a1) / 2  # a moulded band along the crown
        if i != n // 2: m.box((math.cos(am) * 6.3, 9.7 + math.sin(am) * 6.3, 0), (1.2, 0.25, 2.3), 'blocks', '#b0a8a0', rot=(0, 0, math.degrees(am) - 90))
    m.bake = dict(rays=6)

@model('alien')
def bowl(m):
    m.lathe([(0, 0), (0.5, 0), (0.5, 0.08), (0.36, 0.16), (0.28, 0.35), (0.24, 0.7), (0.3, 0.85), (0.55, 0.98), (0.72, 1.12), (0.76, 1.22), (0.74, 1.27), (0.66, 1.26), (0.5, 1.15), (0, 1.1)], (0, 0, 0), 'blocks', '#b0a8a0', 28)
    for i in range(9): a = i * 2.4; d = 0.12 + (i % 3) * 0.14; m.ball((math.cos(a) * d, 1.25 + (0.1 if i < 3 else 0), math.sin(a) * d), (0.14, 0.16, 0.14), 'flesh', ['#9a8c80', '#84786e', '#aa9c8c'][i % 3], 12, bump=0.1, seed=i)

@model('alien')
def celldoor(m):
    """A flush sliding door in the white corridor, set in the wall at z=0."""
    m.box((0, 1.3, 0.03), (1.7, 2.6, 0.06), 'metal', '#a0a8b0', 0.01)
    for s in (-1, 1): m.box((s * 0.36, 1.2, 0.07), (0.7, 2.3, 0.04), 'smooth', '#c8d0d8', 0.01); m.box((s * 0.36, 1.7, 0.092), (0.3, 0.4, 0.01), 'glass', '#303c48')
    m.box((0, 1.2, 0.09), (0.02, 2.3, 0.01), 'plain', '#30343a')
    m.box((0, 2.5, 0.07), (0.8, 0.08, 0.03), 'glow', '#5070a0')
    m.box((1.1, 1.3, 0.03), (0.22, 0.32, 0.05), 'metal', '#707880', 0.01); m.quad((1.1, 1.3, 0.057), 0.18, 0.26, 'panel', uv=(0.0, 0.8, 0.15, 1.0))

@model('alien')
def rib(m):
    """One buttress rib of the chamber of IT, rising from the wall toward -z."""
    pts = geo.spline([(0, 0, 0), (0, 3, -0.2), (0, 7, -1.6), (0, 11, -5), (0, 14, -10), (0, 15.6, -15.5)], 24)
    m.tube(pts, np.linspace(0.75, 0.18, 24), 'marble', '#5a5264', 10, flat=0.7, up=(1, 0, 0))
    T, N, B = geo.frames(pts, (1, 0, 0)); inner = pts + np.cross(T, (1, 0, 0)) * np.linspace(0.75, 0.18, 24)[:, None] * (1 if np.cross(T[5], (1, 0, 0))[2] < 0 else -1)
    m.tube(inner[1:-3], 0.05, 'glow', '#70102a', 4, caps=False)
    m.box((0, 0.3, -0.2), (1.6, 0.6, 1.6), 'marble', '#4a4452', 0.05); m.box((0, 3.9, -0.3), (1.3, 0.3, 1.5), 'marble', '#6a6074', 0.04)
    rr = np.linspace(0.75, 0.18, 24)
    for i in range(5, 21, 3): m.tube([pts[i] - T[i] * 0.12, pts[i] + T[i] * 0.12], rr[i] * 1.25, 'marble', '#6a6074', 10, flat=0.7, up=(1, 0, 0))
    m.bake = dict(rays=6)

@model('alien')
def crystals(m):
    """A cluster of faintly lit cave crystals."""
    r = np.random.default_rng(12)
    with m((0, -0.1, 0)): rock(m, (0.8, 0.45, 0.7), 61, 'rock', '#7a7488', 12)
    for i in range(11):
        a = r.uniform(0, 6.28); d = r.uniform(0, 0.5); L = r.uniform(0.4, 1.3) * (1.2 - d); w = L * 0.13
        with m((math.cos(a) * d, 0.2, math.sin(a) * d), (math.sin(a) * d * 90, 0, -math.cos(a) * d * 90)):
            v, t, u = geo.lathe([(w * 0.8, 0), (w, L * 0.75), (0, L)], 6); m.raw((v, t, u), 'glow', ['#6a3aa0', '#3a5ab0', '#8a4a90'][i % 3], smooth=False)

@model('alien')
def lanterns(m):
    """Hanging lanterns and draped cloth of the Medium's cave."""
    m.tube([(-2.5, 4.2, 0), (0, 3.6, 0), (2.5, 4.2, 0)], 0.02, 'plain', '#3a3028', 4, n=10, caps=False)
    for i, c in enumerate(('#c06020', '#a03060', '#c09030', '#6040a0', '#c06020')):
        x = -1.8 + i * 0.9; top = 3.6 + (x / 2.5) ** 2 * 0.6; y = top - 0.4 - (i % 2) * 0.35
        m.cyl((x, y + 0.2, 0), 0.008, top - y - 0.2, 'plain', '#3a3028', 3, caps=False)
        m.lathe([(0, -0.22), (0.12, -0.16), (0.18, 0), (0.12, 0.16), (0, 0.22)], (x, y, 0), 'glow', c, 12, mod=lambda A, Rr, Y: (Rr * (1 + .08 * np.cos(A * 6)), Y))
        m.cyl((x, y + 0.2, 0), 0.07, 0.05, 'steel', BRASS, 8); m.cyl((x, y - 0.4, 0), 0.02, 0.2, 'plain', '#c8a040', 4)
    m.bake = dict(ground=False)

@model('alien')
def canopy(m):
    """Swags of rich cloth hung round the Medium's seat."""
    for i, c in enumerate(('#8a2a5a', '#5a3a90', '#a0602a')):
        a = (i - 1) * 0.75
        with m((math.sin(a) * 3.2, 0, -math.cos(a) * 3.2), (0, -math.degrees(a), 0)):
            m.drape((0, 2.0, 0), 2.6, 4.0, 'velvet', c, 7, 0.1)
            m.cyl((-1.35, 0, 0.05), 0.04, 4.2, 'steel', BRASS, 6); m.ball((-1.35, 4.25, 0.05), 0.08, 'steel', BRASS, 8)
            m.tube([(-1.3, 4.0, 0.15), (0, 3.4, 0.2), (1.3, 4.0, 0.15)], [0.08, 0.2, 0.08], 'velvet', '#c8a040', 8, n=10, flat=0.4, up=(0, 0, 1))
            if i == 2: m.cyl((1.35, 0, 0.05), 0.04, 4.2, 'steel', BRASS, 6); m.ball((1.35, 4.25, 0.05), 0.08, 'steel', BRASS, 8)

@model('alien')
def pylon(m):
    """A tall machine obelisk flanking the platform in CENTRAL."""
    m.box((0, 0.3, 0), (1.8, 0.6, 1.8), 'marble', '#4a4e56', 0.04); m.box((0, 4.6, 0), (1.3, 8.4, 1.3), 'cladding', '#5a6068', 0.03, taper=(0.8, 0.8))
    for k in range(5): m.box((0, 3.4 + k * 0.8, 0), (1.32 - k * 0.025, 0.06, 1.32 - k * 0.025), 'steel', '#70767e')
    m.cyl((0, 8.8, 0), 0.7, 0.5, 'steel', '#70767e', 4, r2=0.1, rot=(0, 45, 0))
    for k in range(4):
        with m((0, 0, 0), (0, k * 90, 0)):
            m.box((0, 4.2, 0.6), (0.12, 6.5, 0.1), 'glow', '#a01810')
            m.quad((0, 1.6, 0.66), 0.9, 1.2, 'panel', uv=(0, 0.5, 0.5, 1.0))
    for y in (2.6, 7.6): m.box((0, y, 0), (1.4 if y < 5 else 1.25, 0.2, 1.4 if y < 5 else 1.25), 'steel', '#80868e', 0.02)

@model('alien')
def roots(m):
    """Roots curling down the wall of the den."""
    r = np.random.default_rng(8)
    for i in range(5):
        x = (i - 2) * 0.5; pts = [(x * 0.6, 5.2, -1.6), (x, 3.6, -0.5), (x * 1.3 + r.uniform(-.3, .3), 2.0, 0), (x * 1.6, 0.6, 0.2), (x * 2.2, -0.1, 1.2)]
        m.tube(pts, [0.12, 0.16, 0.18, 0.2, 0.08], 'bark', '#c8b8a8', 12, n=18, caps=False)
    m.bake = dict(rays=6)

import clutter
clutter.register(model, rock)

if __name__ == '__main__':
    a = args(); pv = 'preview' in a; groups = [g for g in a if g in REG] or list(REG)
    for g in groups:
        bl.reset(); ms = []
        for f in REG[g]:
            m = Model(f.__name__); f(m); ms.append(m)
        export(g, ms, preview=pv, rays=12)
