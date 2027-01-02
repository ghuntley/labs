# Streets and terrain.
import math, random
import numpy as np
from furn import *
from furn import api, LK, lc
from arch import Wall, winmat

@api
def awning(s, x, y, w, d=1.2, drop=0.5, c='#802020', striped=False):
    m = Mat('awning', c, mode='cloth') if striped else cloth(c)
    q = quad((x - w / 2, y - drop, d), (w, 0, 0), (0, drop, -d)); s.add(m, q); s.add(m, q.flip())
    v = quad((x - w / 2, y - drop - 0.22, d), (w, 0, 0), (0, 0.22, 0)); s.add(m, v); s.add(m, v.flip())
    for sx in (-1, 1): s.rod(iron(), (x + sx * w / 2, y - drop - 0.3, 0), (x + sx * w / 2, y - drop, d), 0.015, 4)

@api
def stringlights(s, a, b, n=12, sag=0.4, c=2400, i=1.0, e=8):
    P = catenary(a, b, sag, n); s.tube(rubber(), P, 0.006, 4, caps=False); g = lampglow(lc(c), e)
    for p in P[1:-1]: s.ball(g, p[0], p[1] - 0.04, p[2], 0.025, 6)
    if i: s.strip(P[1] - (0, 0.1, 0), P[-2] - (0, 0.1, 0), c, i * LK, key=False)

def lots(R, z0, z1, marks=(), wmin=5, wmax=8, mw=7.0):
    """Split a run of street (z0 > z1) into frontages, centring one on each mark. -> [(cz, w, mark|None)]"""
    out = []; z = z0
    def fill(a, b):
        L = a - b
        if L < 0.5: return
        n = max(1, round(L / ((wmin + wmax) / 2))); ws = np.array([R.uniform(wmin, wmax) for _ in range(n)]); ws *= L / ws.sum(); c = a
        for w in ws: out.append((c - w / 2, float(w), None)); c -= w
    for m in sorted(marks, key=lambda m: -(m[0] if isinstance(m, (tuple, list)) else m)):
        mz, ww = (m[0], m[1]) if isinstance(m, (tuple, list)) else (m, mw)
        fill(z, mz + ww / 2); out.append((mz, ww, m)); z = mz - ww / 2
    fill(z, z1); return out

@api
def street(s, hw, z0, z1, road='asphalt2', walk='pavement', kerb=0.6, wet=True, c='#c0c0c8'):
    """Road along z with pavements."""
    md = 'wet' if wet else 'std'
    s.floor(Mat(road, c, mode=md), -hw - 1, z1, hw + 1, z0)
    if kerb:
        for sx in (-1, 1):
            a, b = sorted((sx * (hw - kerb), sx * (hw + 1)))
            s.box(Mat(walk, '#a0a0a4', mode=md), a, 0, z1, b, 0.1, z0, 0, skip='y')
            s.lift(a, z1, b, z0, 0.1)

# ------------------------------------------------------------------ terrain
@api
def terrain(s, mat, x0, z0, x1, z1, f, n=64, nz=None, col=None, lmk=1.0, lit='lm'):
    """Heightfield. f(x, z) -> y over arrays. col(x, y, z) -> rgb multipliers."""
    nz = nz or n; X, Z = np.meshgrid(np.linspace(x0, x1, n + 1), np.linspace(z1, z0, nz + 1)); Y = f(X, Z) + 0 * X
    m = grid(np.stack([X, Y, Z], -1), np.stack([X, -Z], -1))
    if col is not None: m.C = np.asarray(col(m.P[:, 0], m.P[:, 1], m.P[:, 2]))
    with s.mode(lmk=lmk): s.add(mat, m, lit=lit)
    return m

@api
def sea(s, x0, z0, x1, z1, y=0.0, c='#0a1a20', wave=0.3, scale=1.0, foam=0.0, e=0.0):
    """A sheet of water."""
    s.add(water(c, wave, scale, foam, e), quad((x0, y, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1), 8, 8), lit='vl')

@api
def grass(s, x0, z0, x1, z1, n, kinds=('tuft', 'tuft', 'tuft2'), sc=(0.7, 1.4), f=None, ok=None, lod=1):
    R = s.R
    for _ in range(n):
        x, z = R.uniform(x0, x1), R.uniform(z0, z1)
        if ok and not ok(x, z): continue
        s.put(R.choice(kinds), x, (float(f(x, z)) if f else 0) - 0.03, z, R.uniform(0, 6), R.uniform(*sc), lod=lod, nocast=True)

@api
def boulder(s, x, z, r, y=0.0, mat='rock', sy=0.75, c='#a0a0a0'):
    m = displace(sphere(1, 20, 12), 0.28, 1.3, s.R.randrange(999), 4); m = m.xf(xf(x, y + r * sy * 0.3, z, s.R.uniform(0, 6), s=(r, r * sy, r * 0.85)))
    m.UV = m.UV * r; s.add(M(mat, c), m, lit='vl')

@api
def fence(s, a, b, h=2.6, mat='chainlink', gap=3.0):
    a, b = A((a[0], 0, a[1])), A((b[0], 0, b[1])); L = np.linalg.norm(b - a); k = steel('#6a6e72')
    s.add(M(mat), quad(a, b - a, (0, h, 0)))
    for i in range(int(L / gap) + 1): p = a + (b - a) * (i / max(1, int(L / gap))); s.cyl(k, p[0], 0, p[2], 0.04, h + 0.1, 6)
    s.rod(k, a + (0, h, 0), b + (0, h, 0), 0.025, 6)

# A shared handful of skies, so that sets reuse the same backdrops.
SKIES = {
    'clear': ('kloofendal_48d_partly_cloudy_puresky', {}),
    'fair': ('kloofendal_38d_partly_cloudy_puresky', {}),
    'overcast': ('kloofendal_overcast_puresky', dict(sun=False)),
    'grey': ('overcast_soil_puresky', dict(sun=False)),
    'mist': ('kloofendal_misty_morning_puresky', {}),
    'dawn': ('qwantani_dawn_puresky', {}),
    'dusk': ('qwantani_dusk_2_puresky', {}),
    'sunset': ('industrial_sunset_puresky', {}),
    'dusk2': ('belfast_sunset_puresky', {}),
    'night': ('kloppenheim_02_puresky', dict(sun=False)),
    'clouds': ('kloppenheim_06_puresky', {}),
    'golden': ('qwantani_late_afternoon_puresky', {}),
    'heavy': ('wasteland_clouds_puresky', {}),
}
@api
def hdri(s, name, i=1.0, **k):
    """Light the set with one of the shared HDR skies."""
    src, o = SKIES[name]; o = dict(o); o.update(k)
    s.sky(src, i, **o)
