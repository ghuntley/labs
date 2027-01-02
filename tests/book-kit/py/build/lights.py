"""Light descriptors in the scene-list form."""
import math
import numpy as np
from .common import lightc, r3


def _n(v):
    v = np.asarray(v, float); return v / max(np.linalg.norm(v), 1e-12)


def make(type, pos, color, intensity, M=None, dir=None, target=None, range=None, radius=0.05, angle=0.6, penumbra=0.5,
         size=(1.0, 1.0), up=None, to=None, shadow=True, **k):
    """type: point, spot, rect or tube. `angle` is the spot half angle in radians (values above 3 are read as degrees)."""
    pos = np.asarray(pos, float)
    if target is not None: dir = np.asarray(target, float) - pos
    col = lightc(color)
    L = dict(type=type, pos=r3(pos), color=r3(col), intensity=round(float(intensity), 4), radius=radius, shadow=shadow)
    peak = float(col.max()) * intensity
    if type == 'spot':
        if angle > 3: angle = math.radians(angle)
        L.update(dir=r3(_n(dir if dir is not None else (0, -1, 0))), angle=round(angle, 4), penumbra=penumbra)
    elif type == 'rect':
        d = _n(dir if dir is not None else (0, -1, 0))
        u = np.asarray(up if up is not None else ((0, 1, 0) if abs(d[1]) < 0.9 else (0, 0, -1)), float)
        u = _n(u - d * (u @ d)); L.update(dir=r3(d), up=r3(u), size=r3(size)); peak *= size[0] * size[1]
    elif type == 'tube':
        L['to'] = r3(to)
        if dir is not None: L['dir'] = r3(_n(dir))
    L['range'] = round(float(range if range is not None else np.clip(math.sqrt(max(peak, 1e-4) / 0.01), 2, 60)), 2)
    L.update(k)
    return moved(L, M) if M is not None else L


def moved(L, M, k=1.0):
    L = dict(L); R, t = M[:3, :3], M[:3, 3]
    for a in ('pos', 'to'):
        if a in L: L[a] = r3(R @ np.asarray(L[a]) + t)
    for a in ('dir', 'up'):
        if a in L: L[a] = r3(_n(R @ np.asarray(L[a])))
    if k != 1: L['intensity'] = round(L['intensity'] * k, 4)
    return L
