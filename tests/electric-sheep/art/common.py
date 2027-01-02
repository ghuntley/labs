import math, json, os
from mathutils import Vector
from kit import *
from props import *

SETS = {}
def scene(f): SETS[f.__name__] = f; return f

WARM = (1.0, 0.72, 0.45); COOL = (0.6, 0.75, 1.0); DUSK = (1.0, 0.62, 0.35); AMBER = (1.0, 0.55, 0.25); TEAL = (0.35, 0.7, 0.8)

def view(loc, target, hfov=78, probe=None, **kw): return dict(loc=loc, target=target, hfov=hfov, probe=probe, **kw)

def rig(subject, key=(-1.5, -1.3, 0.9), kcol=WARM, k=40, rim=(1.3, 1.3, 0.8), rcol=COOL, r=40, fill=6, rt=(3.0, 3.0, 0.6), fcol=(0.8, 0.85, 1.0)):
    """Three-point portrait rig. Blender gets area lights; the runtime gets matching directions
    with irradiance `rt` (key, rim, fill) measured at the subject."""
    s = Vector(subject)
    for i, (off, col, p, size) in enumerate(((key, kcol, k, 0.8), (rim, rcol, r, 0.5), ((-key[0], key[1] - 0.6, 0.0), fcol, fill, 1.5))):
        if p: light('AREA', s + Vector(off), p, col, s, size=size)
        META['lights'].append(dict(order=i, col=list(col), k=rt[i], size=0.25, dir=cv(Vector(off).normalized())))

def outside(night=False, k=1.0, r0=110, z0=-90, hmax=70, arc=(-75, 75), n=110, dens=0.004, sun=(-0.5, 1, 0.3)):
    if night:
        world(hdri='kloppenheim_02_puresky', k=0.5 * k, sat=0.6, tint=(0.7, 0.75, 1.0))
        skyline(0, 0, r0, 900, n, z0, z0 + 50, hmax, arc, k=6, val=0.5)
        fog((0.03, 0.035, 0.055), dens * 0.8, 20, sun=(0.3, 1, 0.1), sunk=1.5, maxf=0.92)
    else:
        world(hdri='kloofendal_misty_morning_puresky', k=1.0 * k, rot=160, sat=0.5, tint=(1.0, 0.86, 0.7))
        skyline(0, 0, r0, 900, n, z0, z0 + 50, hmax, arc, k=2.5)
        fog((0.55, 0.45, 0.35), dens, 25, sun=sun, sunk=1.5, maxf=0.95)

def ceilm(c=(0.6, 0.58, 0.54)): return mat('ceil', c, 0.9, grime=0.2)

def decay():
    return dict(wall=mat('dwall', tex='decrepit_wallpaper', scale=2.2, rough=0.9, grime=0.6, sat=0.6),
                plaster=mat('dplas', tex='damaged_plaster', scale=2.5, rough=0.95, grime=0.5),
                carpet=mat('dcarp', tex='dirty_carpet', scale=2, rough=1, sat=0.2, val=0.8, grime=0.5),
                ceil=mat('dceil', tex='grey_plaster', scale=3, rough=1, grime=0.6, val=0.8),
                wood=mat('dwood', tex='wood_cabinet_worn_long', scale=1.5, rough=0.7, grime=0.4))
