"""Curated landscapes built from surveyed elevation."""
import math
import numpy as np
from .common import smooth
from . import dem, cover, noise as N
from .terrain import blur


def _north(heading):
    a = math.radians(heading)
    return (-math.sin(a), -math.cos(a))


def _dress(far, near, kind, heading, seed, paint=None, **kw):
    for t in (far, near):
        cv = cover.derive(t, kind, seed, t.meta['center'], _north(heading), **kw)
        if paint: paint(cv, t)
        cover.store(t, cv)


def meadow_valley():
    """Yosemite Valley: a meadow on the valley floor between granite walls."""
    hd = 65; site = dem.Site(37.7396, -119.6009, hd)

    def edit(X, Z, h, near):
        if not near: return h
        # gentle swells on the floor
        flat = 1 - smooth(6, 20, h)
        return h + (N.fbm(X / 90, Z / 90, 3, 3) * 1.6 + N.fbm(X / 18, Z / 18, 4, 3) * 0.18) * flat

    far, near = dem.pair(site, 14000, 1024, 1024, near_center=(0, -250), far_center=(0, -2500), shape='valley', edit=edit, clean=30)

    def paint(cv, t):
        X, Z = cv['X'], cv['Z']
        n = N.fbm(X / 45, Z / 45, 21, 4); n2 = N.fbm(X / 160, Z / 160, 22, 3)
        # an open meadow reaching down the valley, walled by forest
        ax = 10 + np.sin(Z / 140) * 18
        w = 26 + np.clip(-Z, 0, 400) * 0.32
        d = np.abs(X - ax) - w + n * 40 + n2 * 60
        d = np.maximum(d, (Z - 70) * 1.5 + n * 30)
        d = np.maximum(d, (-Z - 520) + n2 * 200)
        k = 1 - smooth(450, 800, np.hypot(X, Z + 200))
        cv['forest'] = cv['forest'] * (1 - k) + smooth(-8, 14, d) * (1 - cv['rock']) * k
        cv['scree'] = cv['scree'] * (1 - k * (1 - smooth(15, 25, cv['slope'])))
    _dress(far, near, 'temperate', hd, 5, paint, forest=0.72, treeline=1500, rock=(38, 50), fslope=(36, 48))
    return far, near


def _slope(h, cell, r=4):
    gz, gx = np.gradient(blur(h, max(0.7, r / cell)), cell)
    return np.degrees(np.arctan(np.hypot(gx, gz)))


def red_canyon():
    """Zion Canyon: sandstone towers over a scrub-covered floor."""
    hd = 25; site = dem.Site(37.237, -112.9627, hd)

    def edit(X, Z, h, near):
        if not near: return h
        sl = _slope(h, 1.0, 8); flat = 1 - smooth(8, 20, sl)
        # drifted sand and shallow braided washes
        drift = N.fbm(X / 70, Z / 50, 3, 4) * 1.8 + N.fbm(X / 14, Z / 14, 4, 3) * 0.22
        wash = -0.9 * (1 - smooth(0.0, 0.07, np.abs(N.fbm(X / 120, Z / 300, 12, 3))))
        # roughen talus
        talus = smooth(14, 26, sl) * (1 - smooth(40, 52, sl))
        return h + (drift + wash) * flat + N.fbm(X / 22, Z / 22, 7, 5) * 2.2 * talus

    far, near = dem.pair(site, 8000, 1024, 1024, near_center=(0, -200), far_center=(0, -1500), shape='canyon', edit=edit, clean=24, crisp=0.5)

    def paint(cv, t):
        X, Z, sl = cv['X'], cv['Z'], cv['slope']
        n = N.fbm(X / 60, Z / 60, 21, 4)
        # keep the view down the canyon open
        d = np.hypot((X + 10) / 70, (Z + 90) / 170) + n * 0.6
        cv['forest'] = cv['forest'] * (0.25 + 0.75 * smooth(0.7, 1.3, d))
        # bare slickrock on the steeper benches
        cv['rock'] = np.maximum(cv['rock'], smooth(24, 36, sl + n * 16) * 0.9)
        cv['forest'] *= 1 - cv['rock']
    _dress(far, near, 'desert', hd, 8, paint, forest=0.5, rock=(30, 40), fslope=(30, 40), scree=0.7, ridge=0.7)
    return far, near


def north_coast():
    """McWay Cove, Big Sur: a pocket beach between sea cliffs."""
    hd = 200; site = dem.Site(36.1586, -121.6719, hd, sea=True)

    def edit(X, Z, h, near):
        if not near: return h
        from scipy import ndimage
        sea = h <= 0
        d = ndimage.distance_transform_edt(~sea); ds = ndimage.distance_transform_edt(sea)
        sd = np.where(sea, -ds, d)
        # a smooth beach profile in the cove, reaching a little further out
        cove = 1 - smooth(60, 110, np.hypot(X - 10, Z + 20))
        prof = (sd + 10 * cove) * 0.065 + N.fbm(X / 25, Z / 25, 5, 3) * 0.25
        k = cove * (1 - smooth(5, 11, h))
        out = h * (1 - k) + prof * k
        # soften the road cut above the cove
        road = smooth(25, 45, h) * (1 - smooth(120, 200, h))
        sl = _slope(h, 1.0, 20)
        w = road * (1 - smooth(32, 42, sl))
        out = out * (1 - w) + blur(out, 14) * w
        return out

    far, near = dem.pair(site, 6000, 1024, 1024, near_center=(0, -150), far_center=(0, -1200), shape='coast', edit=edit, sea=True, clean=10)

    def paint(cv, t):
        h, sl = t.height, cv['slope']
        n = N.fbm(cv['X'] / 30, cv['Z'] / 30, 21, 4)
        # sea cliffs are bare all the way down
        low = 1 - smooth(30, 70, h + n * 30)
        cv['rock'] = np.maximum(cv['rock'], low * smooth(26, 38, sl + n * 14))
        cv['forest'] *= (1 - cv['rock']) * smooth(25, 60, h + n * 30)
    _dress(far, near, 'coast', hd, 4, paint, forest=0.5, rock=(34, 46), scree=0.3)
    return far, near
