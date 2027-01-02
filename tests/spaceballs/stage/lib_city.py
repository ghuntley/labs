# Street furniture and stores of Spaceball City.
import math, random
import numpy as np
from geo import *
from kit import piece, family, scan
import art

CAST = Mat('castc', '#8e8d8a', y=0.3)
SHELL = Mat('moulded', '#7c7c7a', r=0.5, y=0.6, z=0.5)
DARK = Mat('moulded', '#2e2f31', r=0.5, y=0.6, z=0.6)
WARM = '#ffd9a8'


def kerb(g, L=2.4, w=0.7, h=0.6, n=4):
    """One cast kerb section along z, its top studded with domed lamps."""
    prof = [(-w / 2, -0.05), (w / 2, -0.05), (w / 2 - 0.06, h - 0.05), (w / 2 - 0.11, h), (-w / 2 + 0.11, h), (-w / 2 + 0.06, h - 0.05)]
    g.add(CAST, extrude(prof, L - 0.02, bev=0.015, z0=-L / 2 + 0.01))
    for i in range(n):
        z = (i - (n - 1) / 2) * L / n
        g.add(DARK, disc(0.175, 10), T(0, h + 0.004, z))
        g.lathe(lit(WARM, 2.2, 1), 0, h, z, [(0.14, 0), (0.13, 0.06), (0.08, 0.1), (0, 0.11)], 10, angle=80)
piece('kerb', lods=((0.5, 0.02), (0.25, 0.08)))(kerb)


def _crate(g, w, h, d, c):
    """A moulded freight case with ribbed sides, corner guards and latches."""
    b = Mat('moulded', c, r=0.55, y=0.8, z=0.6)
    g.box(b, -w / 2 + 0.03, 0.06, -d / 2 + 0.03, w / 2 - 0.03, h - 0.04, d / 2 - 0.03, 0.03)
    for y in (0.0, h - 0.1): g.box(b.k(0.85), -w / 2, y, -d / 2, w / 2, y + 0.1, d / 2, 0.02)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(DARK, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 0.12, h + 0.005, 0.12, 0.02)
    k = max(2, int(w / 0.3))
    for i in range(1, k):
        x = -w / 2 + i * w / k
        for sz in (-1, 1): g.box(b, x - 0.025, 0.1, sz * (d / 2 - 0.04), x + 0.025, h - 0.1, sz * (d / 2 - 0.005), 0.008)
    for sz in (-1, 1):
        for x in (-w / 4, w / 4): g.box(steel('#8a8a88'), x - 0.05, h * 0.55, sz * (d / 2 - 0.01), x + 0.05, h * 0.55 + 0.12, sz * (d / 2 + 0.015), 0.006)
    g.panel(art.M(art.board('c_crate', ['SB-LOGISTICS', 'CLASS 4 STORES'], 192, 64, '#202020', '#c8c4b8', 'cond')), 0, h * 0.35, d / 2 + 0.004, min(0.5, w * 0.4), min(0.5, w * 0.4) / 3)
family('crate0', _crate, 1.6, 1.0, 1.0, '#5e6266'); family('crate1', _crate, 1.0, 0.8, 0.8, '#6a665c'); family('crate2', _crate, 2.2, 1.3, 1.2, '#50555a')


def _drum(g):
    m = Mat('moulded', '#6c6e70', r=0.45, y=0.8, z=0.8)
    g.lathe(m, 0, 0, 0, [(0, 0), (0.28, 0), (0.3, 0.02), (0.3, 0.3), (0.315, 0.32), (0.3, 0.34), (0.3, 0.6), (0.315, 0.62), (0.3, 0.64), (0.3, 0.9), (0.28, 0.92), (0.27, 0.9), (0, 0.9)], 20)
    g.cyl(DARK, 0.15, 0.9, 0, 0.04, 0.02, 8)
    g.lathe(Mat('moulded', '#a88a30', r=0.5), 0, 0.4, 0, [(0.303, 0), (0.303, 0.14)], 20)
piece('drum')(_drum)


def _cabinet(g):
    """A wayside power cabinet."""
    g.cb(CAST, 0, 0, 0, 1.3, 0.15, 0.7, 0.02)
    g.cb(SHELL, 0, 0.15, 0, 1.1, 1.5, 0.5, 0.03); g.cb(SHELL.k(0.8), 0, 1.65, 0, 1.2, 0.06, 0.6, 0.02)
    for sx in (-1, 1):
        g.box(SHELL.k(1.08), sx * 0.02, 0.25, 0.25, sx * 0.5, 1.55, 0.265, 0.006, skip='z')
        g.panel(art.M('vent', '#777777'), sx * 0.26, 0.55, 0.268, 0.32, 0.3)
        g.box(DARK, sx * 0.06, 0.9, 0.265, sx * 0.09, 1.05, 0.29, 0.005)
    g.box(lit('#60ff90', 3, 2), -0.3, 1.35, 0.265, -0.26, 1.38, 0.272, 0); g.box(lit('#ffb040', 3, 2), -0.22, 1.35, 0.265, -0.18, 1.38, 0.272, 0)
    g.panel(art.M(art.board('c_hv', ['DANGER', 'HIGH VOLTAGE'], 128, 96, '#151515', '#d8b030', 'bold')), 0.26, 1.3, 0.269, 0.24, 0.18)
piece('cabinet')(_cabinet)


def _mast(g):
    """A slim floodlight mast."""
    g.cyl(CAST, 0, 0, 0, 0.35, 0.5, 12, bev=0.03)
    g.cyl(SHELL.k(0.7), 0, 0.5, 0, 0.12, 8.5, 12, r2=0.07, caps='')
    g.box(DARK, -0.9, 8.9, -0.06, 0.9, 9.02, 0.06, 0.01)
    for x in (-0.6, 0, 0.6):
        with g.at(x, 9.2, 0.1, rx=0.7):
            g.cc(DARK, 0, 0, 0, 0.5, 0.36, 0.22, 0.03); g.panel(art.M('diffuserbar', '#dfe6ff', e=5, mode='emit', y=2 / 255, z=1.0), 0, 0, 0.115, 0.42, 0.28)
piece('mast', lods=((0.6, 0.02), (0.4, 0.05)))(_mast)

