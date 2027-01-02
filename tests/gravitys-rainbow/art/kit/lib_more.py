# Further modelled pieces.
import math, random
import numpy as np
import scene
from scene import *
from kit import piece, family
import art, bl
from lib_hero import LK, L, lc, sideext, slope, ring, bolts, scanmesh

@piece()
def candelabra(g):
    b = brass(); g.lathe(b, 0, 0, 0, [(0, 0), (0.1, 0), (0.08, 0.03), (0.02, 0.08), (0.015, 0.3), (0.03, 0.33), (0.015, 0.4)], 12)
    for i in (-2, -1, 0, 1, 2):
        x = i * 0.1; y = 0.4 - abs(i) * 0.04
        if i: g.tube(b, spline([(0, 0.25, 0), (x * 0.7, 0.24, 0), (x, y, 0)], 4), 0.008, 5)
        g.cyl(b, x, y, 0, 0.025, 0.02, 8); g.cyl(Mat('plain', '#e8dcc0', 0.5, x=0.8), x, y + 0.02, 0, 0.012, 0.14, 8); g.ball(lampglow('#ffa040', 12), x, y + 0.18, 0, 0.008, 6, sy=2.2)
    L(g, (0, 0.7, 0), 1900, 0.8, rng=6, rad=0.1)

@piece()
def urn(g):
    st = Mat('marble', mode='std'); g.cb(st, 0, 0, 0, 0.5, 0.8, 0.5, 0.02)
    g.lathe(st, 0, 0.8, 0, [(0.15, 0), (0.15, 0.05), (0.07, 0.1), (0.06, 0.18), (0.22, 0.3), (0.26, 0.5), (0.2, 0.65), (0.14, 0.7), (0.2, 0.78), (0.17, 0.78), (0, 0.7)], 20)

@piece()
def brazier(g):
    ir = iron('#2a2622'); g.lathe(ir, 0, 0.8, 0, [(0, 0), (0.2, 0.02), (0.4, 0.2), (0.42, 0.3), (0.38, 0.3), (0, 0.1)], 16)
    for i in range(3): a = i * TAU / 3; g.tube(ir, spline([(math.cos(a) * 0.3, 0.95, math.sin(a) * 0.3), (math.cos(a) * 0.15, 0.5, math.sin(a) * 0.15), (math.cos(a) * 0.35, 0, math.sin(a) * 0.35)], 4), 0.02, 6)
    g.add(glow('#ff5010', 4), disc(0.33, 12), T(0, 1.05, 0))

@piece()
def rugpile(g):
    R = random.Random(2)
    for i in range(8):
        with g.at(R.uniform(-0.05, 0.05), i * 0.06, R.uniform(-0.05, 0.05), R.uniform(-0.1, 0.1)):
            g.cb(cloth(R.choice(['#7a2a20', '#2a3a6a', '#8a6a40'])), 0, 0, 0, 1.4, 0.06, 0.9, 0.02, skip='Y' if i == 7 else '')
            if i == 7: g.floor(art.M('rug1', mode='cloth'), -0.7, -0.45, 0.7, 0.45, 0.06, uv=(0, 0, 1, 1))
    for i in range(4): g.cyl(cloth(R.choice(['#7a2a20', '#2a3a6a', '#8a6a40', '#3a5a40']), 'tweed'), 0.9 + (i % 2) * 0.22, 0, -0.2 + (i // 2) * 0.25, 0.11, 1.6 + R.random() * 0.4, 12)
