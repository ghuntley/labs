"""Models weapons, props, plants, rocks, architecture and creatures in Blender.

  blender -b --python props.py -- OUT_DIR [name,name,...]
  SL_PROPS=OUT_DIR python packprops.py
Each model is a set of meshes tagged with a surface material and tint; occlusion is ray cast per vertex.
"""
import os, sys, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
for p in os.environ.get('SL_PYLIB', '/tmp/bpy').split(':'): sys.path.append(p)
import numpy as np
import bpy, bmesh
from kit import *

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = args[0] if args else '/tmp/props'
os.makedirs(OUT, exist_ok=True)
MATS = ['rock', 'cliff', 'stone', 'ashlar', 'marble', 'plaster', 'planks', 'wood', 'bark', 'cloth', 'metal', 'gold', 'glow', 'leaf', 'shell', 'crystal', 'plain', 'roof', 'obsidian', 'bands', 'paper', 'moss', 'iron', 'flame', 'cards']
MI = {m: i for i, m in enumerate(MATS)}
R = np.random.default_rng(5)
MODELS = {}
PI = math.pi


def hexc(c):
    if not isinstance(c, str): return np.asarray(c, float)
    c = c.lstrip('#'); return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def mat(m, name, col='#ffffff'):
    m.normals(); n = len(m.v); m.a = {k: v for k, v in m.a.items() if k in ('part',)}
    m.a['mat'] = np.full(n, float(MI[name])); c = hexc(col)
    m.a['col'] = np.broadcast_to(c, (n, 3)).copy(); return m


def model(name, ao=0.5, ground=0.0, rays=10):
    def deco(f):
        MODELS[name] = (f, ao, ground, rays); return f
    return deco


def at(m, x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1.0):
    m = m.copy(); Rm = rotm([0, 1, 0], ry) @ rotm([1, 0, 0], rx) @ rotm([0, 0, 1], rz); return m.xf(Rm, (x, y, z), s)


def B(sx, sy, sz, x=0, y=0, z=0, mt='wood', col='#ffffff', bev=0.02, **r):
    """Box sitting with its base at y."""
    return at(mat(box(sx, sy, sz, bev), mt, col), x, y + sy / 2, z, **r)


def L(prof, mt='stone', col='#ffffff', seg=16, x=0, y=0, z=0, cap=True, sharp=40, **r):
    m = lathe(prof, seg, cap=cap)
    m = autosmooth(m, sharp) if sharp else m
    return at(mat(m, mt, col), x, y, z, **r)


def C(r, h, mt='wood', col='#ffffff', seg=10, x=0, y=0, z=0, r2=None, **k): return L([(r, 0), (r if r2 is None else r2, h)], mt, col, seg, x, y, z, **k)


def S(r, x=0, y=0, z=0, mt='plain', col='#ffffff', s=(1, 1, 1), seg=10, **k): return at(mat(sphere(r, seg, max(4, seg * 2 // 3), s), mt, col), x, y, z, **k)


def Tb(pts, rad, mt='wood', col='#ffffff', seg=6, n=None, **k):
    p = spline(pts, n) if n else np.asarray(pts, float)
    if n and np.ndim(rad) == 1 and len(rad) != n: rad = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(rad)), rad)
    return mat(tube(p, rad, seg, **k), mt, col)


def blade(sections, mt='metal', col='#ffffff', edge=0.0):
    """sections: (y, left, right, thickness[, xoff]) -> diamond-section blade."""
    P = []
    for sct in sections:
        y, l, r, t = sct[:4]; o = sct[4] if len(sct) > 4 else 0
        P.append([[o - l, y, 0], [o - l * 0.4, y, t], [o + r * 0.4, y, t], [o + r, y, 0], [o + r * 0.4, y, -t], [o - l * 0.4, y, -t]])
    return mat(grid(np.array(P), True, True, True).outward().flat(), mt, col)


def extrude(poly, depth, mt='stone', col='#ffffff', bev=0.0):
    """Extrude a 2D polygon (x,y) along z, centred."""
    bm = bmesh.new(); vs = [bm.verts.new((x, y, -depth / 2)) for x, y in poly]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=1, affect='EDGES', profile=0.5, clamp_overlap=True)
    m = from_bm(bm, sharp=True); bm.free(); return mat(m, mt, col)


def rock(seed, s=(1, 1, 1), rough=0.35, sub=3, mt='rock', col='#ffffff', strata=0.0, flat_top=None, cuts=5):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0); m = from_bm(bm); bm.free()
    r = np.random.default_rng(seed); v = m.v.copy()
    d = noise3(v * 1.1, seed, 4); v = v * (1 + rough * d)[:, None]
    for _ in range(cuts):  # fracture planes
        n = norm(r.normal(size=3)); o = r.uniform(0.6, 0.85); e = v @ n - o; v -= np.outer(np.maximum(e, 0), n)
    v = v * s
    if strata: v[:, [0, 2]] *= (1 + strata * np.sin(v[:, 1] / s[1] * 14 + d * 2))[:, None]
    if flat_top is not None: v[:, 1] = np.minimum(v[:, 1], flat_top + d * 0.03 * s[1])
    v = v + vnormals(v, m.t) * (noise3(v * 4 / max(s), seed + 9, 2) * 0.04 * max(s))[:, None]
    return mat(autosmooth(M(v, m.t), 60), mt, col)


def vary(m, amt=0.15, f=1.0, seed=0):
    n = noise3(m.v * f, seed, 2); m.a['col'] = np.clip(m.a['col'] * (1 + amt * n)[:, None], 0, 1); return m


# ================================================================== weapons (grip at origin, +Y toward the tip, edge along X)
W = dict(ao=0.08, ground=None, rays=6)


@model('spear', **W)
def _():
    return [C(0.017, 2.1, 'wood', '#b08860', 8, y=-0.8), C(0.021, 0.25, 'cloth', '#5a3a28', 8, y=-0.1), L([(0.02, 1.25), (0.026, 1.3), (0.015, 1.38)], 'iron', seg=8),
            blade([(1.36, .012, .012, .01), (1.45, .04, .04, .012), (1.56, .028, .028, .008), (1.68, .001, .001, .001)]), C(0.02, 0.06, 'iron', seg=8, y=-0.84)]


@model('shardspear', **W)
def _():
    o = [C(0.016, 2.2, 'metal', '#cfe4ff', 8, y=-0.9), blade([(1.25, .015, .015, .012), (1.35, .07, .07, .014), (1.42, .035, .035, .014), (1.55, .05, .05, .012), (1.9, .001, .001, .001)], 'metal', '#e0f0ff'),
         blade([(-0.88, .015, .015, .01), (-1.05, .001, .001, .001)], 'metal', '#cfe4ff'), C(0.019, 0.5, 'glow', '#58b8ff', 6, y=0.5), C(0.019, 0.3, 'glow', '#58b8ff', 6, y=-0.6)]
    for sg in (1, -1): o.append(Tb([[0, 1.3, 0], [sg * 0.08, 1.33, 0], [sg * 0.12, 1.45, 0]], [0.012, 0.01, 0.001], 'glow', '#58b8ff', 5, n=6))
    return o


def sword(length=0.95, w=0.028, col='#d0d4d8', guard='#806040'):
    return [C(0.016, 0.2, 'cloth', '#3a2418', 8, y=-0.1), S(0.028, 0, -0.12, 0, 'gold', guard), B(0.2, 0.025, 0.035, 0, 0.1, 0, 'gold', guard, 0.008),
            blade([(0.12, w, w, .007), (0.12 + length * 0.8, w * 0.75, w * 0.75, .005), (0.12 + length, .001, .001, .001)], 'metal', col)]


model('sword', **W)(lambda: sword())
model('knife', **W)(lambda: sword(0.28, 0.02))


@model('shardblade', **W)
def _():
    sec = []
    for i in range(25):
        t = i / 24; y = 0.2 + t * 1.55; taper = 1 - max(t - 0.8, 0) / 0.2
        l = (0.05 + 0.03 * math.sin(t * 9) * (1 - t) + (0.035 if i % 4 == 1 and t < 0.6 else 0)) * taper + 0.001
        r = (0.055 + 0.02 * math.sin(t * 5 + 1)) * taper + 0.001
        sec.append((y, l, r, 0.012 * (0.4 + 0.6 * taper), 0.03 * math.sin(t * 3)))
    o = [blade(sec, 'metal', '#dfe6ee'), C(0.02, 0.36, 'cloth', '#2a2a30', 8, y=-0.18), S(0.035, 0, -0.21, 0, 'glow', '#ff4040', seg=6),
         blade([(0.3, .008, .008, .0135), (1.3, .006, .006, .012, 0.02), (1.5, .001, .001, .008, 0.01)], 'glow', '#9fd0ff')]
    for sg in (1, -1):
        o.append(Tb([[0, 0.18, 0], [sg * 0.1, 0.17, 0], [sg * 0.17, 0.26, 0], [sg * 0.16, 0.36, 0]], [0.025, 0.02, 0.012, 0.002], 'metal', '#c8ccd4', 6, n=8, squash=0.5))
    return o


@model('nightblood', **W)
def _():
    return [C(0.018, 0.3, 'iron', '#202024', 8, y=-0.15), B(0.22, 0.03, 0.04, 0, 0.15, 0, 'metal', '#a0a0a8', 0.01),
            blade([(0.18, .03, .03, .008), (1.1, .026, .026, .006), (1.25, .001, .001, .001)], 'obsidian', '#101014')]


@model('axe', **W)
def _():
    return [C(0.02, 1.0, 'wood', '#a07850', 8, y=-0.3), extrude([(0, 0.5), (0.12, 0.46), (0.24, 0.36), (0.27, 0.56), (0.24, 0.76), (0.12, 0.66), (0, 0.64)], 0.03, 'iron', '#b0b0b0', 0.008)]


@model('hammer', **W)
def _():
    return [C(0.025, 1.4, 'wood', '#806040', 8, y=-0.4), B(0.42, 0.2, 0.2, 0, 0.9, 0, 'iron', '#909090', 0.03), B(0.1, 0.24, 0.24, 0, 0.88, 0, 'gold', '#a08040', 0.02)]


@model('mace', **W)
def _():
    return [C(0.018, 0.7, 'iron', seg=8, y=-0.15), S(0.07, 0, 0.6, 0, 'shell', '#c06040', (1, 1.4, 1))] + [Tb([[0, 0.6, 0], [math.cos(a) * 0.13, 0.63, math.sin(a) * 0.13]], [0.025, 0.002], 'shell', '#d08060', 5) for a in np.linspace(0, 2 * PI, 6, endpoint=False)]


@model('staff', **W)
def _():
    return [Tb([[0, -0.9, 0], [0.01, 0, 0], [-0.01, 0.6, 0], [0.02, 0.95, 0]], [0.018, 0.02, 0.022, 0.03], 'bark', '#c0a080', 7, n=10),
            L([(0.001, 0.95), (0.05, 1.03), (0.001, 1.13)], 'glow', '#60ffd0', 6, sharp=10)] + [Tb([[0.02, 0.9, 0], [math.cos(a) * 0.07, 1.0, math.sin(a) * 0.07], [math.cos(a) * 0.03, 1.12, math.sin(a) * 0.03]], [0.01, 0.008, 0.002], 'gold', '#d0a850', 5, n=6) for a in (0, 2.1, 4.2)]


@model('bow', **W)
def _():
    pts = [[-0.18 * (abs(t) ** 1.6) + 0.03 * max(abs(t) - 0.8, 0) * 5, t * 0.75, 0] for t in np.linspace(-1, 1, 13)]
    return [Tb(pts, [0.008 + 0.014 * (1 - abs(t)) for t in np.linspace(-1, 1, 13)], 'wood', '#906040', 6), Tb([pts[0], pts[-1]], 0.003, 'plain', '#e0e0d0', 3)]


@model('lance', **W)
def _():
    return [C(0.025, 3.4, 'iron', '#504048', 8, r2=0.012, y=-1.2), blade([(2.1, .02, .02, .015), (2.3, .07, .07, .02), (2.9, .001, .001, .001)], 'metal', '#c0b0b8'), L([(0.03, 0.2), (0.12, 0.25), (0.03, 0.6)], 'shell', '#803040', 10)]


@model('shield', **W)
def _():
    m = L([(0.001, 0.08), (0.15, 0.065), (0.3, 0.02), (0.32, 0.0), (0.3, -0.01), (0.001, 0.05)], 'wood', '#c0a080', 18, cap=False)
    return [m, L([(0.3, -0.012), (0.335, 0.0), (0.3, 0.03)], 'iron', seg=18, cap=False), S(0.07, 0, 0.07, 0, 'iron', s=(1, 0.6, 1))]


@model('tome', **W)
def _(): return [B(0.2, 0.26, 0.06, 0, -0.1, 0, 'cloth', '#6a2a20', 0.008), B(0.19, 0.24, 0.045, 0.012, -0.09, 0, 'paper', '#e8dcc0', 0.004)]


@model('gauntlet', **W)
def _(): return [L([(0.001, -0.05), (0.05, 0), (0.001, 0.06)], 'glow', '#ff6040', 6, sharp=10), L([(0.06, -0.01), (0.07, 0), (0.06, 0.01)], 'gold', seg=12, cap=False)]


# ================================================================== small props
P_ = dict(ao=0.4)


@model('book', **P_)
def _():
    o = []; y = 0
    for i, c in enumerate(['#6a2a20', '#2a4a6a', '#4a5a2a']):
        h = 0.07 - i * 0.01; o += [B(0.34 - i * 0.03, h, 0.26 - i * 0.02, 0, y, 0, 'cloth', c, 0.008, ry=i * 17), B(0.33 - i * 0.03, h * 0.7, 0.24 - i * 0.02, 0.012, y + h * 0.15, 0, 'paper', '#e8dcc0', 0.003, ry=i * 17)]; y += h
    return o


@model('scroll', **P_)
def _():
    return [C(0.045, 0.4, 'paper', '#e6d6b0', 10, x=-0.2, y=0.045, rz=-90), C(0.015, 0.5, 'wood', x=-0.25, y=0.045, rz=-90), C(0.04, 0.36, 'paper', '#d8c8a0', 10, x=-0.1, y=0.04, z=0.14, rz=-90, ry=25),
            C(0.048, 0.03, 'cloth', '#a02020', 10, x=0, y=0.045, rz=-90)]


def gem(r, col, x=0, y=0, z=0, **k): return L([(0.001, 0), (r * 0.7, r * 0.5), (r, r), (r * 0.6, r * 1.5), (0.001, r * 1.6)], 'glow', col, 6, x, y, z, sharp=10, **k)


model('gem', **P_)(lambda: [rock(3, (0.25, 0.12, 0.22), 0.3, 2, 'shell', '#806860').xf(o=(0, 0.08, 0)), gem(0.13, '#30ff90', 0, 0.12, 0)])
model('spheres', **P_)(lambda: [L([(0.001, 0), (0.12, 0.02), (0.15, 0.1), (0.08, 0.2), (0.1, 0.25)], 'cloth', '#6a4a30', 10, sharp=0)] + [S(0.04, math.cos(a) * 0.2, 0.04, math.sin(a) * 0.2, 'glow', c, seg=8) for a, c in zip(np.linspace(0, 5, 6), ['#60a0ff', '#ff5050', '#50ff90', '#c080ff', '#ffd060', '#a0e0ff'])])


def crate(s=0.8, x=0, y=0, z=0, ry=0):
    o = [B(s, s, s, mt='planks', col='#d0b090', bev=0.01)]
    for a in (-1, 1):
        for b in (-1, 1):
            o += [B(0.08, s + 0.02, 0.08, a * s / 2 * 0.92, -0.01, b * s / 2 * 0.92, 'wood', '#a08060', 0.01), B(s + 0.03, 0.08, 0.08, 0, s / 2 + a * s * 0.45 - 0.04, b * s / 2 * 0.93, 'wood', '#a08060', 0.01),
                  B(0.08, 0.08, s + 0.03, b * s / 2 * 0.93, s / 2 + a * s * 0.45 - 0.04, 0, 'wood', '#a08060', 0.01)]
    return [at(m, x, y, z, ry=ry) for m in o]


model('crate', **P_)(lambda: crate(0.7))
model('crates', ao=0.8)(lambda: crate(1, 0, 0, 0) + crate(0.9, 1.1, 0, 0.2, 12) + crate(0.8, 0.4, 1.0, 0.1, -8))


def barrel(x=0, z=0, s=1.0):
    pr = [(0.3, 0), (0.36, 0.25), (0.38, 0.5), (0.36, 0.75), (0.3, 1.0)]
    return [L([(r * s, h * s) for r, h in pr], 'planks', '#c09870', 14, x, 0, z)] + [L([(r * s + 0.012, h * s - 0.03), (r * s + 0.012, h * s + 0.03)], 'iron', seg=14, x=x, z=z, cap=False) for r, h in ((0.345, 0.18), (0.345, 0.82))]


model('barrel', **P_)(lambda: barrel())
model('barrels', ao=0.8)(lambda: barrel() + barrel(0.8, 0.1) + barrel(0.4, 0.75, 0.9))


@model('weapon', **P_)
def _():
    o = [B(1.2, 0.08, 0.4, 0, 0, 0), B(0.08, 1.2, 0.08, -0.55, 0, 0), B(0.08, 1.2, 0.08, 0.55, 0, 0), B(1.2, 0.07, 0.07, 0, 1.0, 0)]
    for i in range(3): o += [at(m, -0.3 + i * 0.3, 0.75, 0.12, rx=-10, s=0.85) for m in MODELS['spear'][0]()]
    return o


def frond(base, d, L_, w, droop=0.5, col='#5a7a3a', n=6, mt='leaf'):
    d = norm(d); sd = norm(np.cross(d, [0, 1, 0.01])); P = []
    for i in range(n):
        t = i / (n - 1); c = np.asarray(base) + d * L_ * t + np.array([0, -droop * L_ * t * t, 0]); ww = w * math.sin(min(t * 1.1 + 0.08, 1) * PI) + 0.002
        P.append([c - sd * ww, c + np.array([0, ww * 0.3, 0]), c + sd * ww])
    m = mat(grid(np.array(P)).outward(np.asarray(base) - [0, 5, 0]), mt, col)
    m.a['col'] *= np.repeat(np.linspace(0.6, 1.15, n), 3)[:, None]; m.a['col'] = np.clip(m.a['col'], 0, 1); return m


@model('plant', **P_)
def _(): return [rockbud(1, 0.22)] + [frond([0, 0.25, 0], [math.cos(a), 1.2, math.sin(a)], 0.5, 0.05, 0.7, '#6a9a40') for a in np.linspace(0, 2 * PI, 9, endpoint=False)]


def rockbud(seed, r=0.4, x=0, z=0, col='#a89880'):
    g = np.random.default_rng(seed); a = np.linspace(0, 2 * PI, 14, endpoint=False); P = []
    for t in np.linspace(0, 1, 6):
        rr = r * math.cos(t * PI / 2) ** 0.8 * (1 + 0.08 * np.sin(a * 7 + seed)) + 0.01
        P.append(np.stack([x + np.cos(a) * rr, np.full(14, r * 1.1 * math.sin(t * PI / 2)), z + np.sin(a) * rr], -1))
    m = mat(grid(np.array(P), True, False, True).outward([x, 0, z]), 'shell', col); return vary(m, 0.2, 6, seed)


@model('rockbud', ao=0.5)
def _():
    o = [rockbud(2, 0.45), rockbud(3, 0.28, 0.6, 0.2, '#988870'), rockbud(4, 0.2, -0.3, 0.55)]
    for i in range(10):
        a = i * 0.63; o.append(Tb([[0, 0.45, 0], [math.cos(a) * 0.3, 0.55, math.sin(a) * 0.3], [math.cos(a) * 0.6, 0.2, math.sin(a) * 0.6], [math.cos(a) * (0.9 + 0.3 * (i % 3)), 0.02, math.sin(a) * 0.9]], [0.025, 0.02, 0.015, 0.005], 'leaf', '#5d7a34', 3, n=6))
    return o


@model('shalebark', ao=0.5)
def _():
    o = []; g = np.random.default_rng(8)
    for i in range(9):
        a = g.uniform(0, 2 * PI); h = g.uniform(0.3, 1.1); c = ['#c86a7a', '#d89a50', '#7a9a6a', '#9a6aa8', '#c8b070'][i % 5]
        P = []
        for t in np.linspace(0, 1, 5):
            u = np.linspace(-1, 1, 9); w = 0.35 * (0.5 + t * 0.7)
            P.append(np.stack([u * w, np.full(9, t * h) + 0.05 * np.sin(u * 8 + i) * t, 0.08 * np.sin(u * 7 + i * 2) * (0.3 + t) + t * t * 0.25], -1))
        m = mat(grid(np.array(P)), 'shell', c); m.a['col'] *= np.repeat(np.linspace(0.55, 1.1, 5), 9)[:, None]; m.a['col'] = np.clip(m.a['col'], 0, 1)
        o.append(at(m, math.cos(a) * 0.3, 0, math.sin(a) * 0.3, ry=-math.degrees(a) + 90))
    return o


@model('frillbloom', ao=0.4)
def _():
    o = []
    for i in range(14):
        a = i * 2.4; o.append(frond([0, 0, 0], [math.cos(a), 1.5 - i * 0.07, math.sin(a)], 0.7 + 0.3 * (i % 3), 0.09, 0.8, ['#4f7a3a', '#6a8a3a', '#3f6a4a'][i % 3]))
    for i in range(4): o.append(S(0.07, math.cos(i * 1.7) * 0.25, 0.75 + 0.1 * (i % 2), math.sin(i * 1.7) * 0.25, 'leaf', '#d8607a', (1, 0.6, 1), 8))
    return o


@model('grass', ao=0.2, rays=4)
def _():
    V, N, T, P = [], [], [], []
    for i in range(3):
        a = i * PI / 3; u = np.array([math.cos(a), 0, math.sin(a)]) * 0.5; k = len(V)
        for q, v in enumerate((-u, u, u + [0, 0.6, 0], -u + [0, 0.6, 0])): V.append(v); N.append([0, 1, 0]); P.append(4 + q)
        T += [[k, k + 1, k + 2], [k, k + 2, k + 3]]
    m = M(np.array(V), np.array(T), np.array(N, float)); m.a = {'part': np.array(P, float), 'mat': np.full(len(V), float(MI['cards'])), 'col': np.tile(hexc('#c8c098'), (len(V), 1))}; return [m]


@model('vine', ao=0.3, ground=None, rays=4)
def _():
    o = []; g = np.random.default_rng(4)
    for i in range(7):
        x = g.uniform(-1.5, 1.5); Ln = g.uniform(2, 6); pts = [[x + 0.2 * math.sin(t * 5 + i), -t * Ln, 0.1 + 0.1 * math.sin(t * 7)] for t in np.linspace(0, 1, 8)]
        o.append(Tb(pts, np.linspace(0.04, 0.01, 8), 'leaf', '#4a6a30', 4))
        for p in pts[1:]: o.append(frond(p, [g.normal(), -0.3, 0.6], 0.35, 0.1, 0.5, '#5a8038', 3))
    return o


def cards(g, centres, centre, size, col, n=10, spread=(1, 0.6, 1), cell=0):
    """Leaf-cluster cards. The corner and atlas cell ride in `part`; normals point out of the crown."""
    V, N, T, P, Cc = [], [], [], [], []
    for c in centres:
        for _ in range(n):
            o = np.asarray(c) + g.normal(size=3) * np.asarray(spread) * size * 0.5
            d = norm(g.normal(size=3) + [0, 0.8, 0]); u = norm(np.cross(d, g.normal(size=3))); w = np.cross(d, u); r = size * g.uniform(0.6, 1.1)
            k = len(V); tint = hexc(col) * g.uniform(0.8, 1.15)
            for q, (a, b) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
                v = o + (u * a + w * b) * r * 0.5; V.append(v); N.append(norm(v - centre + [0, 0.6, 0])); P.append(cell * 4 + q)
                Cc.append(np.clip(tint * (0.6 + 0.5 * sstep(-1.5, 1.5, v[1] - centre[1])), 0, 1))
            T += [[k, k + 1, k + 2], [k, k + 2, k + 3]]
    m = M(np.array(V), np.array(T), np.array(N)); m.a = {'part': np.array(P, float), 'mat': np.full(len(V), float(MI['cards'])), 'col': np.array(Cc)}; return m


def tree(seed, h=6, col='#5a7038', lean=0.25):
    """Wind-bent Rosharan tree: stout leaning trunk, gnarled limbs, clustered foliage."""
    g = np.random.default_rng(seed); o = []; ends = []
    trunk = [np.array([lean * h * t * t, h * 0.55 * t - 0.2, 0.25 * math.sin(t * 3 + seed)]) for t in np.linspace(0, 1, 8)]
    o.append(Tb(trunk, [h * 0.11, h * 0.075, h * 0.06, h * 0.055, h * 0.05, h * 0.045, h * 0.035, h * 0.02], 'bark', '#b0a090', 8))
    for i in range(4):
        a = i * 1.57 + g.uniform(0, 0.6); o.append(Tb([[math.cos(a) * 0.2, 0.6, math.sin(a) * 0.2], [math.cos(a) * h * 0.1, 0.1, math.sin(a) * h * 0.1], [math.cos(a) * h * 0.17, -0.15, math.sin(a) * h * 0.17]], [h * 0.04, h * 0.025, 0.03], 'bark', '#a09080', 4, cap=False))
    for i in range(7):
        a = i * 0.95 + g.uniform(0, 0.7); s0 = trunk[4 + i % 4]; e = s0 + [math.cos(a) * h * g.uniform(0.22, 0.36) + lean * 2, h * g.uniform(0.12, 0.32), math.sin(a) * h * g.uniform(0.22, 0.36)]
        mid = (s0 + e) / 2 + [0, 0.35, 0] + g.normal(size=3) * 0.15
        o.append(Tb([s0, mid, e], [h * 0.03, h * 0.018, 0.03], 'bark', '#b0a090', 5, n=4, cap=False)); ends.append(e)
        for j in range(2):
            e2 = e + g.normal(size=3) * [0.8, 0.3, 0.8] + [0, 0.3, 0]; o.append(Tb([mid + (e - mid) * 0.6, e2], [0.05, 0.015], 'bark', '#a09080', 3, cap=False)); ends.append(e2)
    c = np.mean(ends, 0)
    o.append(cards(g, ends, c, h * 0.3, col, 7, (1.1, 0.6, 1.1)))
    return o


model('tree', ao=1.5)(lambda: tree(1, 6.5, '#b8c890'))
model('tree2', ao=1.5)(lambda: tree(2, 4.8, '#c8c088', 0.4))
model('bush', ao=0.8, rays=6)(lambda: [cards(np.random.default_rng(3), [[0, 0.6, 0], [0.5, 0.45, 0.2], [-0.4, 0.5, -0.3]], np.array([0, 0.1, 0]), 1.1, '#b0b888', 8)])


@model('stump', **P_)
def _(): return [L([(0.6, 0), (0.4, 0.3), (0.35, 0.9), (0.2, 1.1), (0.25, 1.3)], 'bark', '#a09080', 9, sharp=0)]


@model('body', **P_)
def _():  # a shrouded fallen soldier with a spear laid beside
    m = sphere(1, 14, 8, (0.95, 0.2, 0.36)); m.v[:, 1] = np.maximum(m.v[:, 1], -0.02) + 0.02 + 0.03 * np.sin(m.v[:, 0] * 9); m.n = None
    return [mat(m, 'cloth', '#6a6458')] + [at(q, 0.1, 0.03, 0.55, rz=90) for q in MODELS['spear'][0]()]


@model('fabrial', **P_)
def _():
    o = [L([(0.2, 0), (0.2, 0.04), (0.05, 0.08), (0.03, 0.3)], 'gold', '#c8a050', 12), gem(0.09, '#ff5040', 0, 0.36, 0)]
    for i in range(3):
        a = np.linspace(0, 2 * PI, 25); ring_ = Tb(np.stack([np.cos(a) * 0.17, np.sin(a) * 0.17, a * 0], 1), 0.008, 'gold', '#d0a850', 4, cap=False)
        o.append(at(ring_, 0, 0.43, 0, ry=i * 60, rx=20 * i))
    return o


@model('spanreed', **P_)
def _(): return [B(0.5, 0.03, 0.36, mt='wood'), B(0.36, 0.005, 0.26, 0, 0.03, 0, 'paper', bev=0), C(0.008, 0.2, 'gold', x=0.05, y=0.04, rz=15), gem(0.02, '#ff3030', 0.0, 0.23, 0)]


@model('map', **P_)
def _(): return table(1.4, 0.9) + [B(1.1, 0.01, 0.7, 0, 0.86, 0, 'paper', '#d8c8a0', 0), C(0.03, 0.7, 'paper', '#c8b890', 8, x=0.55, y=0.89, z=-0.35, rx=90)] + [B(0.04, 0.05, 0.04, R.uniform(-.4, .4), 0.87, R.uniform(-.25, .25), 'plain', c, 0.005) for c in ['#2040a0', '#a02020', '#208040'] * 2]


def table(w=1.6, d=0.9, h=0.85, col='#c0a080'):
    return [B(w, 0.07, d, 0, h - 0.07, 0, 'wood', col)] + [B(0.09, h - 0.07, 0.09, sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1), 'wood', col, 0.01) for sx in (-1, 1) for sz in (-1, 1)] + [B(w - 0.2, 0.06, 0.06, 0, 0.25, 0, 'wood', col, 0.01)]


model('table', ao=0.6)(lambda: table() + [L([(0.04, 0), (0.05, 0.1), (0.06, 0.14)], 'gold', '#b09060', 8, 0.3, 0.85, 0.1), L([(0.2, 0), (0.22, 0.03)], 'plain', '#b0a898', 12, -0.3, 0.85, 0)])


@model('chair', **P_)
def _(): return [B(0.46, 0.05, 0.46, 0, 0.44, 0), B(0.46, 0.5, 0.05, 0, 0.5, -0.21)] + [B(0.05, 0.45, 0.05, x, 0, z, bev=0.005) for x in (-.2, .2) for z in (-.2, .2)]


@model('food', **P_)
def _():
    return [L([(0.1, 0), (0.25, 0.05), (0.3, 0.12), (0.28, 0.12), (0.1, 0.03)], 'wood', '#c09060', 14, cap=False, sharp=0)] + [S(0.08, math.cos(a) * 0.13, 0.13, math.sin(a) * 0.13, 'plain', c, seg=8) for a, c in zip(range(6), ['#c04030', '#d0a040', '#80a040', '#c06030', '#a03050', '#d0b050'])] + \
        [L([(0.2, 0), (0.2, 0.02), (0.15, 0.03)], 'plain', '#c8a070', 12, 0.5, 0, 0.1, sharp=0)]


@model('clothing', **P_)
def _(): return [B(0.5, 0.1, 0.38, 0, i * 0.1, 0, 'cloth', c, 0.04, ry=i * 9) for i, c in enumerate(['#2a4070', '#8a8070', '#6a3030'])]


@model('statue', ao=0.8)
def _():
    c = '#c8c0b0'; o = [B(1.3, 0.3, 1.3, mt='stone', bev=0.04), B(1.0, 0.8, 1.0, 0, 0.3, 0, 'ashlar', bev=0.03), B(1.15, 0.15, 1.15, 0, 1.1, 0, 'stone', bev=0.03)]
    y = 1.25; a = np.linspace(0, 2 * PI, 28, endpoint=False); P = []
    for t in np.linspace(0, 1, 12):
        r = np.interp(t, [0, .5, .62, .8, .9, 1], [.42, .26, .22, .3, .3, .1]); rz = r * 0.7; rr = 1 + 0.07 * np.sin(a * 9) * (1 - t)
        P.append(np.stack([np.cos(a) * r * rr * (1.25 if t > .7 else 1), np.full(28, y + t * 1.75), np.sin(a) * rz * rr], -1))
    o += [mat(grid(np.array(P), True, True, True).outward(), 'marble', c), S(0.15, 0, y + 1.92, 0.02, 'marble', c, (0.85, 1.1, 1)), C(0.07, 0.15, 'marble', c, y=y + 1.7)]
    o += [Tb([[0.36, y + 1.6, 0], [0.5, y + 1.25, 0.1], [0.42, y + 1.2, 0.4]], [0.09, 0.07, 0.06], 'marble', c, 8, n=6), Tb([[-0.36, y + 1.6, 0], [-0.45, y + 1.2, 0], [-0.4, y + 0.9, 0.1]], [0.09, 0.07, 0.05], 'marble', c, 8, n=6)]
    o += [blade([(y, .001, .001, .001), (y + 0.2, .06, .06, .015), (y + 1.25, .07, .07, .015)], 'marble', c).xf(o=(0.42, 0, 0.42)), B(0.4, 0.05, 0.06, 0.42, y + 1.25, 0.42, 'marble', c)]
    return o


@model('glyph', ao=0.1)
def _():
    o = [L([(0.7, 0), (0.7, 0.03), (0.62, 0.03)], 'glow', '#50b0ff', 32, cap=False)]
    for i in range(10):
        a = i * 36; o.append(at(B(0.04, 0.03, 0.3 + 0.15 * (i % 2), 0, 0, 0.3, 'glow', '#50b0ff', 0), ry=a))
    o.append(L([(0.12, 0), (0.12, 0.03), (0.08, 0.03)], 'glow', '#50b0ff', 16, cap=False)); return o


def crag(seed, r, h, top=0.5, seg=28, rings=24, col='#ffffff', jag=0.3):
    """Eroded rock stack: tapering, fluted and banded with ledges."""
    g = np.random.default_rng(seed); a = np.linspace(0, 2 * PI, seg, endpoint=False); P = []
    lobes = sum(g.uniform(0.05, 0.16) * np.sin(a * k + g.uniform(0, 6)) for k in (2, 3, 5)); ledges = g.uniform(0.94, 1.08, 12)
    for t in np.linspace(0, 1, rings):
        prof = (1 - t) * 1.0 + t * top + 0.35 * max(0, 0.25 - t) ** 1.5 * 3
        rr = r * prof * (1 + lobes) * ledges[min(11, int(t * 12))]
        P.append(np.stack([np.cos(a) * rr, np.full(seg, t * h), np.sin(a) * rr], -1))
    P = np.array(P); d = noise3(P / r * [1.6, 0.7, 1.6], seed, 4); d2 = noise3(P / r * 5, seed + 3, 2)
    P[..., [0, 2]] *= (1 + jag * d + 0.08 * d2)[..., None]; P[..., 1] += d * h * 0.04 * np.linspace(0, 1, rings)[:, None]
    cap = P[-1] * [0.5, 1, 0.5] + [0, h * 0.03, 0]; P = np.concatenate([P, cap[None]])
    m = mat(autosmooth(grid(P, True, False, True).outward([0, h / 2, 0]), 55), 'cliff', col); return vary(m, 0.15, 0.3, seed)


model('rock', **P_)(lambda: [rock(11, (0.4, 0.3, 0.35), sub=2).xf(o=(0, 0.15, 0))])
model('boulder', ao=1.2)(lambda: [vary(rock(12, (1.6, 1.2, 1.3), 0.35, 4, strata=0.05, cuts=7), 0.15, 1.2).xf(o=(0, 0.6, 0))])
model('boulder2', ao=1.2)(lambda: [vary(rock(13, (2.2, 1.0, 1.4), 0.4, 4, strata=0.08, cuts=7), 0.15, 1.2).xf(o=(0, 0.5, 0)), rock(14, (0.8, 0.6, 0.7), 0.3, 3).xf(o=(2.0, 0.3, 0.6))])
model('rocks', ao=0.6)(lambda: [rock(20 + i, (s, s * 0.7, s), 0.35, 2).xf(o=(x, s * 0.3, z)) for i, (x, z, s) in enumerate([(0, 0, .5), (.7, .3, .3), (-.5, .5, .25), (.2, -.7, .35), (-.6, -.3, .2)])])
model('spire', ao=3, rays=8)(lambda: [crag(31, 3.5, 24, 0.25)])
model('spire2', ao=3, rays=8)(lambda: [crag(32, 5.5, 15, 0.7), crag(35, 3, 8, 0.6, 16, 12).xf(o=(5, 0, 2))])
model('crag', ao=3, rays=8)(lambda: [crag(33, 7, 11, 0.35, jag=0.4).xf(s=(1.3, 1, 0.8)), crag(36, 4, 6, 0.4, 16, 12).xf(o=(-7, 0, 3))])


@model('furniture', **P_)
def _(): return [B(1.0, 0.55, 0.6, mt='wood', col='#b08060')] + [B(1.02, 0.12, 0.62, 0, 0.55, 0, 'wood', '#906040', 0.05)] + [B(0.06, 0.7, 0.64, x, 0, 0, 'iron', bev=0.01) for x in (-0.35, 0.35)] + [B(0.1, 0.12, 0.04, 0, 0.45, 0.31, 'gold')]


@model('banner', ao=0.4)
def _():
    P = np.array([[[x, 4.2 - t * 2.2 - 0.25 * t ** 4 * math.cos(x * 5), 0.08 * math.sin(t * 7 + x * 3) * t + 0.05] for x in np.linspace(-0.6, 0.6, 7)] for t in np.linspace(0, 1, 10)])
    m = mat(grid(P).outward([0, 3, -1]), 'cloth', '#ffffff')
    return [C(0.05, 4.6, 'wood', seg=8), C(0.03, 1.5, 'wood', seg=6, x=-0.75, y=4.25, rz=-90), S(0.09, 0, 4.65, 0, 'gold'), m, at(B(0.4, 0.4, 0.02, 0, -0.2, 0, 'gold', '#e0c070', 0), 0, 3.3, 0.17, rz=45), L([(0.3, 0), (0.25, 0.2), (0.06, 0.3)], 'stone', seg=8)]


@model('cage', **P_)
def _():
    o = [B(1.2, 0.08, 1.2, mt='iron'), B(1.2, 0.08, 1.2, 0, 1.6, 0, 'iron')]
    for i in range(6):
        for s_ in (-0.57, 0.57):
            u = -0.57 + i * 0.228; o += [C(0.015, 1.6, 'iron', seg=5, x=u, z=s_), C(0.015, 1.6, 'iron', seg=5, x=s_, z=u)]
    return o


@model('fire', **P_)
def _():
    o = [rock(40 + i, (0.16, 0.12, 0.14), 0.3, 1).xf(o=(math.cos(i * 0.7) * 0.55, 0.06, math.sin(i * 0.7) * 0.55)) for i in range(9)]
    o += [Tb([[math.cos(a) * 0.4, 0.05, math.sin(a) * 0.4], [0, 0.4, 0]], 0.05, 'bark', '#504030', 6) for a in (0, 1.6, 3.2, 4.7)]
    return o + [S(0.3, 0, 0.05, 0, 'glow', '#ff5010', (1, 0.3, 1))]


@model('brazier', **P_)
def _(): return [Tb([[math.cos(a) * 0.4, 0, math.sin(a) * 0.4], [math.cos(a) * 0.15, 0.6, math.sin(a) * 0.15], [math.cos(a) * 0.3, 1.0, math.sin(a) * 0.3]], 0.025, 'iron', seg=5, n=5) for a in (0, 2.1, 4.2)] + \
    [L([(0.05, 0.9), (0.3, 0.98), (0.45, 1.2), (0.42, 1.2), (0.05, 1.0)], 'iron', '#706050', 14, cap=False), S(0.36, 0, 1.13, 0, 'glow', '#ff5010', (1, 0.25, 1))]


@model('lamp', **P_)
def _():  # sphere lamp on a post
    return [L([(0.25, 0), (0.2, 0.15), (0.06, 0.3), (0.04, 2.4), (0.08, 2.5)], 'iron', '#605848', 8), S(0.13, 0, 2.68, 0, 'glow', '#a8d0ff', seg=10), L([(0.2, 2.85), (0.02, 3.05)], 'gold', '#a08850', 8)] + \
        [Tb([[math.cos(a) * 0.06, 2.5, math.sin(a) * 0.06], [math.cos(a) * 0.2, 2.68, math.sin(a) * 0.2], [math.cos(a) * 0.17, 2.86, math.sin(a) * 0.17]], 0.012, 'gold', '#a08850', 4, n=5) for a in np.linspace(0, 2 * PI, 5)[:-1]]


@model('pool', ao=0.5)
def _(): return [L([(1.3, 0), (1.3, 0.45), (1.2, 0.55), (1.05, 0.5), (1.05, 0.2)], 'stone', seg=20, cap=False), C(1.06, 0.02, 'crystal', '#2a5a6a', 20, y=0.38)]


@model('door', ao=0.6)
def _(): return arch(1.0, 2.4, 0.5, 0.6, 'stone') + [B(2.0, 2.4, 0.12, mt='planks', col='#a07850'), at(extrude([(math.cos(a), 2.4 + math.sin(a)) for a in np.linspace(0, PI, 12)], 0.12, 'planks', '#a07850'))] + [B(2.0, 0.1, 0.16, 0, y, 0, 'iron', bev=0.01) for y in (0.5, 1.9)]


def arch(r, h, th, d, mt='stone', col='#ffffff', n=12):
    o = [B(th, h, d, s_ * (r + th / 2), 0, 0, mt, col, 0.03) for s_ in (-1, 1)]
    for i in range(n):
        a0, a1 = i / n * PI + 0.004, (i + 1) / n * PI - 0.004; e = th * (1.15 if i in (n // 2,) else 1)
        o.append(extrude([(math.cos(a0) * r, h + math.sin(a0) * r), (math.cos(a0) * (r + e), h + math.sin(a0) * (r + e)), (math.cos(a1) * (r + e), h + math.sin(a1) * (r + e)), (math.cos(a1) * r, h + math.sin(a1) * r)], d, mt, col, 0.02))
    return o


@model('bones', **P_)
def _():
    o = [Tb([[-0.8, 0.1, 0], [0, 0.25, 0], [0.8, 0.1, 0]], 0.05, 'plain', '#d8ccb0', 6, n=6)]
    for i in range(6):
        x = -0.5 + i * 0.2; s_ = 0.5 - abs(i - 2.5) * 0.06
        for sg in (1, -1): o.append(Tb([[x, 0.2, 0], [x, 0.2 + s_, sg * s_ * 0.8], [x + 0.05, 0.3 + s_ * 1.2, sg * s_ * 0.5]], [0.035, 0.03, 0.005], 'plain', '#d8ccb0', 5, n=7))
    return o


@model('instrument', **P_)
def _(): return [L([(0.25, 0), (0.35, 0.3), (0.33, 0.6)], 'wood', '#a06040', 14), C(0.34, 0.02, 'plain', '#d8c8a8', 14, y=0.6), L([(0.18, 0), (0.25, 0.2), (0.24, 0.42)], 'wood', '#805030', 12, 0.6, 0, 0.2), C(0.25, 0.02, 'plain', '#d8c8a8', 12, 0.6, 0.42, 0.2)] + \
    [Tb([[math.cos(a) * 0.34, 0.6, math.sin(a) * 0.34], [math.cos(a + .4) * 0.26, 0.02, math.sin(a + .4) * 0.26]], 0.008, 'plain', '#302018', 3) for a in np.linspace(0, 6, 10)]


@model('jewelry', **P_)
def _():
    a = np.linspace(0, 2 * PI, 25)
    return [B(0.5, 0.12, 0.5, mt='cloth', col='#701828', bev=0.05), Tb(np.stack([np.cos(a) * 0.15, np.full(25, 0.14), np.sin(a) * 0.15], 1), 0.015, 'gold', '#e0b050', 5, cap=False), gem(0.05, '#4080ff', 0, 0.13, 0.15)]


# ================================================================== camp and town
@model('tent', ao=1.2)
def _():
    P = []
    for t in np.linspace(0, 1, 8):
        row = []
        for u in np.linspace(-1, 1, 13):
            x = u * 2.0; y = 2.6 * (1 - abs(u)) ** 1.3 - 0.12 * math.sin(t * PI) * (1 - abs(u) * 0.5); row.append([x, max(y, 0) + 0.02, (t - 0.5) * 4.5])
        P.append(row)
    m = vary(mat(grid(np.array(P)).outward([0, 0, 0]), 'cloth', '#b8a888'), 0.1, 1.5)
    back = mat(extrude([(-1.95, 0), (0, 2.55), (1.95, 0)], 0.03, 'cloth', '#a89878'), 'cloth', '#a89878').xf(o=(0, 0, -2.2))
    return [m, back, C(0.05, 2.8, 'wood', z=2.25), C(0.05, 2.8, 'wood', z=-2.25), C(0.04, 4.8, 'wood', y=2.6, z=-2.4, rx=90)] + [Tb([[s_ * 1.0, 1.2, z], [s_ * 2.8, 0, z * 1.2]], 0.012, 'plain', '#807060', 3) for s_ in (-1, 1) for z in (-1.8, 1.8)]


@model('pavilion', ao=1.5)
def _():
    a = np.linspace(0, 2 * PI, 32, endpoint=False); P = []
    for r, y in ((3.2, 0), (3.2, 2.2), (3.4, 2.2), (2.2, 3.0), (1.0, 4.0), (0.05, 5.2)):
        rr = r * (1 + 0.03 * np.cos(a * 8)); P.append(np.stack([np.cos(a) * rr, np.full(32, y), np.sin(a) * rr], -1))
    m = mat(grid(np.array(P), True).outward([0, 1, 0]), 'cloth', '#ffffff')
    st = (np.tile(np.arange(32), 6) // 2) % 2; m.a['col'][st == 1] = [0.75, 0.72, 0.68]
    return [m, B(1.2, 2.0, 0.1, 0, 0, 3.22, 'plain', '#201810', 0), C(0.05, 1.2, 'gold', y=5.0)]


@model('barrack', ao=2.0)
def _():  # Soulcast loaf-shaped warcamp barrack
    P = []
    for z in np.linspace(-6, 6, 13):
        e = 1 - max(abs(z) - 4.5, 0) / 1.5 * 0.25; row = []
        for a in np.linspace(0, PI, 15): row.append([math.cos(a) * 3.2 * e * (1 + 0.05 * math.cos(a)), (math.sin(a) ** 0.6) * 3.6 * e, z])
        P.append(row)
    P = np.array(P); m = grid(P, False, True, True).outward([0, 1, 0]); m.v += m.normals().n * (noise3(m.v * 0.8, 3) * 0.06)[:, None]; m.n = None
    return [vary(mat(m, 'stone', '#c8b8a0'), 0.12, 0.5), B(1.5, 2.3, 0.3, 0, 0, 6.0, 'planks', '#806048'), B(2.1, 0.3, 0.5, 0, 2.3, 6.0, 'stone'), B(0.3, 2.3, 0.5, -0.9, 0, 6.0, 'stone'), B(0.3, 2.3, 0.5, 0.9, 0, 6.0, 'stone')]


def house(w, d, h, seed, col='#d8c8b0', dome=False):
    """Rosharan house: thick sloped stormward side, flat leeward face with openings."""
    g = np.random.default_rng(seed)
    prof = [(-d / 2, 0), (d / 2, 0), (d / 2, h), (d * 0.1, h * 1.08), (-d * 0.25, h * 0.8), (-d * 0.42, h * 0.4)]
    body = at(extrude(prof, w, 'plaster', col, 0.12), ry=-90)
    o = [vary(body, 0.08, 0.7, seed), B(w + 0.2, 0.5, d + 0.2, 0, 0, 0, 'stone', '#b0a898', 0.05), B(w + 0.3, 0.25, 0.5, 0, h - 0.1, d / 2, 'stone', '#c0b8a8', 0.04)]
    o += [B(1.2, 2.2, 0.2, -w * 0.2, 0, d / 2, 'planks', '#806048'), B(1.6, 0.25, 0.35, -w * 0.2, 2.2, d / 2, 'stone')]
    for fl in range(int(h // 3)):
        for i in range(int(w // 2.2)):
            x = -w / 2 + 1.2 + i * 2.2
            if fl == 0 and abs(x + w * 0.2) < 1.2: continue
            y = 1.1 + fl * 3; lit = g.random() < 0.3
            o += [B(0.8, 1.2, 0.16, x, y, d / 2, 'glow' if lit else 'plain', '#a86a38' if lit else '#181410', 0), B(1.05, 0.12, 0.35, x, y - 0.12, d / 2 + 0.05, 'stone', bev=0.02), B(1.0, 0.15, 0.3, x, y + 1.2, d / 2 + 0.03, 'stone', bev=0.02)]
    if dome: o += [L([(w * 0.3, 0), (w * 0.3, 0.8)] + [(w * 0.3 * math.cos(t), 0.8 + w * 0.32 * math.sin(t)) for t in np.linspace(0.2, 1.55, 7)], 'roof', '#c0a890', 16, 0, h - 0.2, d * 0.15, sharp=60), C(0.06, 1.2, 'gold', y=h + 0.6 + w * 0.32, z=d * 0.15)]
    return o


model('house', ao=2)(lambda: house(6, 6, 3.6, 1))
model('house2', ao=2)(lambda: house(7, 7, 6.6, 2, '#c8b8a8'))
model('house3', ao=2)(lambda: house(8, 8, 6.6, 3, '#d0c0a0', True))
model('house4', ao=2)(lambda: house(5, 5, 9.5, 4, '#b8b0a8'))


@model('hut', ao=1.5)
def _():  # listener dwelling of grown crem and carapace
    m = rock(50, (3, 2.6, 3), 0.15, 3, 'shell', '#a08068', cuts=0); m.v[:, 1] = np.maximum(m.v[:, 1], -0.2)
    return [m, B(1.2, 1.8, 0.6, 0, 0, 2.75, 'plain', '#1a120c', 0.2)] + [at(rock(51 + i, (1.2, 0.2, 0.9), 0.2, 2, 'shell', '#b06040', cuts=2), math.cos(i * 1.26) * 1.8, 1.9, math.sin(i * 1.26) * 1.8, ry=-math.degrees(i * 1.26), rz=-40) for i in range(5)]


@model('stall', ao=1.0)
def _():
    o = table(2.6, 1.0, 0.9) + [C(0.05, 2.6 if z < 0 else 2.2, 'wood', x=x, z=z) for x in (-1.4, 1.4) for z in (-0.8, 0.9)]
    P = np.array([[[x, 2.6 - t * 0.45 - 0.1 * math.sin(t * PI) + 0.03 * math.sin(x * 9), -1.0 + t * 2.3] for x in np.linspace(-1.6, 1.6, 13)] for t in np.linspace(0, 1, 6)])
    m = mat(grid(P).outward([0, 0, 0]), 'cloth'); st = (np.tile(np.arange(13), 6) // 2) % 2; m.a['col'][st == 1] = [0.55, 0.5, 0.45]; o.append(m)
    o += [at(q, -0.7, 0.9, 0) for q in MODELS['food'][0]()] + [at(q, 0.7, 0.9, 0) for q in MODELS['clothing'][0]()]
    return o


@model('cart', ao=1.0)
def _():
    o = [B(1.8, 0.12, 3.2, 0, 0.8, 0, 'planks')] + [B(0.08, 0.5, 3.2, x, 0.9, 0, 'planks') for x in (-0.9, 0.9)] + [B(1.8, 0.5, 0.08, 0, 0.9, z, 'planks') for z in (-1.6, 1.6)]
    for x in (-1.05, 1.05):
        for z in (-1.0, 1.0):
            o.append(L([(0.5, -0.05), (0.6, -0.05), (0.6, 0.05), (0.5, 0.05), (0.5, -0.05)], 'wood', '#907050', 16, x, 0.6, z, cap=False, rz=90))
            o += [at(B(0.05, 1.05, 0.05, 0, -0.52, 0, 'wood', bev=0), x, 0.6, z, rx=a) for a in (0, 60, 120)]
    return o + [B(0.1, 0.1, 2.0, 0, 0.75, 2.5)] + crate(0.7, 0.2, 0.92, -0.5, 10)


@model('bridge', ao=1.0, ground=None)
def _():  # portable assault bridge, along z
    o = [B(0.25, 0.4, 12, x, -0.4, 0, 'wood', '#b09070') for x in (-1.3, 0, 1.3)]
    o += [B(3.2, 0.08, 0.56, R.uniform(-.03, .03), 0, z, 'planks', (0.8 + R.random() * 0.2,) * 3, 0.01) for z in np.arange(-5.7, 5.8, 0.6)]
    return o + [B(3.0, 0.15, 0.15, 0, -0.5, z, 'wood', '#907050', 0.01) for z in np.arange(-5, 5.1, 2)]


@model('lumber', ao=0.8)
def _(): return [C(0.25, 5, 'bark', '#c0a888', 9, x=-2.5, y=0.25 + r * 0.42, z=(i - (3 - r) / 2 + 0.5) * 0.52, rz=-90) for r in range(3) for i in range(3 - r)]


@model('palisade', ao=1.0)
def _(): return [L([(0.18, 0), (0.18, 2.6 + (i % 3) * 0.15), (0.01, 3.1 + (i % 3) * 0.15)], 'bark', '#b09880', 7, -2 + i * 0.4, 0, 0) for i in range(11)] + [B(4.4, 0.15, 0.12, 0, y, 0.2) for y in (0.7, 2.0)]


@model('fence', ao=0.5)
def _(): return [B(0.12, 1.1, 0.12, x, 0, 0) for x in (-1.5, 0, 1.5)] + [B(3.2, 0.1, 0.05, 0, y, 0.07, bev=0.01) for y in (0.45, 0.9)]


@model('wall', ao=2)
def _():  # city wall segment, 8 m
    return [B(8, 7, 2.5, mt='stone', bev=0.05), B(8.05, 1.2, 3.0, mt='stone', col='#c0b8b0', bev=0.1), B(8.1, 0.4, 3.0, 0, 7, 0, 'ashlar', bev=0.05)] + [B(1.1, 1.1, 0.6, -3.5 + i * 1.75 + 0.4, 7.4, 1.2, 'stone', bev=0.04) for i in range(4)] + [B(1.0, 6, 0.8, 0, 0, 1.4, 'stone', '#d0c8c0', 0.08)]


@model('tower', ao=3)
def _():
    return [L([(4.2, 0), (3.6, 2), (3.3, 12), (4.0, 13), (4.0, 14.5), (3.4, 14.5), (3.4, 14)], 'stone', seg=20), L([(3.6, 14.2), (2.5, 16.5), (0.8, 19), (0.02, 21.5)], 'roof', '#a0b0c0', 20, sharp=70)] + \
        [at(B(1.2, 1.2, 0.6, 0, 14.5, 3.7, 'stone', bev=0.04), ry=a) for a in range(0, 360, 36)] + [at(B(0.5, 1.6, 0.3, 0, 7, 3.35, 'glow', '#ffb060', 0), ry=a) for a in range(0, 360, 90)]


@model('gate', ao=2)
def _(): return arch(3, 4.5, 1.5, 3, 'stone', n=14) + [B(1.6, 9, 3.4, s_ * 4.6, 0, 0, 'stone', bev=0.08) for s_ in (-1, 1)] + [B(10.8, 1.2, 3.4, 0, 8.8, 0, 'ashlar', bev=0.08)] + [at(B(2.5, 3, 2.4, 0, 0, 0, 'stone'), s_ * 3.0, 6.0, 0) for s_ in (-1, 1)]


@model('well', ao=0.8)
def _(): return MODELS['pool'][0]() + [B(0.15, 2.4, 0.15, x, 0, 0) for x in (-1.2, 1.2)] + [B(2.8, 0.15, 0.15, 0, 2.3, 0), extrude([(-1.0, 2.4), (0, 3.1), (1.0, 2.4)], 3.0, 'roof').xf(rotm([0, 1, 0], 90))]


@model('cauldron', **P_)
def _(): return MODELS['fire'][0]() + [L([(0.1, 0.45), (0.45, 0.55), (0.55, 0.85), (0.48, 1.1), (0.52, 1.15), (0.45, 1.15), (0.44, 1.0)], 'iron', '#403c38', 16, cap=False, sharp=70), C(0.45, 0.02, 'plain', '#7a4a20', 14, y=1.02)]


@model('bedroll', ao=0.3)
def _(): return [B(0.8, 0.08, 1.9, mt='cloth', col='#7a6a58', bev=0.03), C(0.14, 0.8, 'cloth', '#5a4a40', 10, x=-0.4, y=0.16, z=-0.85, rz=-90)]


@model('chrysalis', ao=1.5)
def _():
    m = rock(60, (2.2, 1.8, 2.6), 0.18, 3, 'shell', '#8a7060', strata=0.06, cuts=0); return [vary(m.xf(o=(0, 1.0, 0)), 0.2, 1.2)]


@model('dummy', **P_)
def _(): return [C(0.06, 1.9), C(0.05, 1.3, x=-0.65, y=1.4, rz=-90), L([(0.15, 0.8), (0.25, 1.0), (0.26, 1.4), (0.15, 1.55)], 'cloth', '#b8a070', 10, sharp=0), S(0.16, 0, 1.75, 0, 'cloth', '#b8a070')]


# ================================================================== interiors
@model('pillar', ao=1.5)
def _():
    a = np.linspace(0, 2 * PI, 48, endpoint=False); r = 0.5 + 0.03 * np.cos(a * 16)
    P = np.array([np.stack([np.cos(a) * r * k, np.full(48, y), np.sin(a) * r * k], -1) for y, k in ((0.6, 1.05), (4, 1.0), (7.2, 0.9))])
    return [B(1.5, 0.4, 1.5, mt='marble', bev=0.04), L([(0.7, 0.4), (0.7, 0.5), (0.55, 0.65)], 'marble', seg=20, y=0), mat(grid(P, True).outward(), 'marble'), L([(0.45, 7.1), (0.55, 7.3), (0.8, 7.6), (0.8, 7.7)], 'gold', '#c8b080', 20), B(1.7, 0.35, 1.7, 0, 7.65, 0, 'marble', bev=0.04)]


@model('column', ao=1.5)
def _():  # Urithiru strata column
    a = np.linspace(0, 2 * PI, 24, endpoint=False)
    P = np.array([np.stack([np.cos(a) * (r + 0.06 * np.cos(a * 6 + y)), np.full(24, y), np.sin(a) * (r + 0.06 * np.cos(a * 6 + y))], -1) for y, r in ((0, 1.3), (0.5, 1.0), (1.5, 0.8), (6, 0.75), (7.2, 1.0), (8, 1.6))])
    return [mat(grid(P, True).outward(), 'bands')]


@model('archway', ao=1.5)
def _(): return arch(2.5, 4.5, 0.8, 1.0, 'ashlar', n=14)


@model('ruin', ao=1.5)
def _(): return [C(0.55, 3.2, 'ashlar', '#c8c0b0', 14), B(1.5, 0.5, 1.5, mt='stone', bev=0.05), rock(70, (0.55, 0.4, 0.55), 0.4, 2, 'ashlar').xf(o=(0, 3.2, 0)), C(0.5, 1.6, 'ashlar', '#c8c0b0', 14, x=1.2, y=0.5, z=0.8, rz=-90, ry=30), rock(71, (0.6, 0.4, 0.5), 0.3, 2, 'stone').xf(o=(-1.1, 0.2, 0.5))]


@model('ruinwall', ao=1.5)
def _():
    g = np.random.default_rng(3); pts = [(-4, 0), (4, 0)] + [(x, 1.5 + 2.5 * abs(math.sin(x * 0.5 + 1)) + g.uniform(-.4, .4)) for x in np.linspace(4, -4, 12)]
    return [extrude(pts, 1.0, 'stone', '#c0b8a8', 0.05)] + [rock(72 + i, (0.5, 0.35, 0.4), 0.3, 1, 'stone').xf(o=(g.uniform(-4, 4), 0.15, g.uniform(0.7, 1.8))) for i in range(7)]


@model('throne', ao=0.8)
def _(): return [B(3, 0.25, 2.4, mt='marble', bev=0.03), B(2.2, 0.25, 1.8, 0, 0.25, -0.2, 'marble', bev=0.03), B(1.0, 0.5, 0.8, 0, 0.5, -0.3, 'gold', '#c0a060', 0.04), B(0.9, 0.1, 0.7, 0, 1.0, -0.28, 'cloth', '#802030', 0.04),
                 extrude([(-0.55, 0.5), (0.55, 0.5), (0.6, 2.2), (0.3, 2.5), (0, 3.0), (-0.3, 2.5), (-0.6, 2.2)], 0.15, 'gold', '#c0a060', 0.03).xf(o=(0, 0, -0.7)), B(0.8, 1.2, 0.05, 0, 1.1, -0.61, 'cloth', '#802030')] + [B(0.15, 0.35, 0.8, x, 1.0, -0.3, 'gold', '#c0a060', 0.03) for x in (-0.5, 0.5)]


@model('shelf', ao=0.6)
def _():
    g = np.random.default_rng(2); o = [B(2.4, 3.2, 0.06, 0, 0, -0.22, bev=0)] + [B(0.08, 3.2, 0.5, x, 0, 0, bev=0.01) for x in (-1.2, 1.2)]
    for r in range(6):
        y = 0.1 + r * 0.6; o.append(B(2.4, 0.05, 0.5, 0, y if r < 5 else 3.15, 0, bev=0.01))
        if r == 5: break
        x = -1.14
        while x < 1.05:
            w = g.uniform(0.05, 0.12); h = g.uniform(0.32, 0.48); c = hexc(['#6a2a20', '#2a3a5a', '#3a4a2a', '#7a5a30', '#4a2a40', '#8a7a60'][g.integers(6)]) * g.uniform(0.7, 1.2)
            if g.random() > 0.06: o.append(B(min(w, 1.14 - x), h, 0.32, x + w / 2, y + 0.05, 0.02, 'plain', np.clip(c, 0, 1), 0))
            x += w + 0.004
    return o


@model('bed', ao=0.6)
def _(): return [B(1.5, 0.35, 2.2, 0, 0.1, 0), B(1.4, 0.22, 2.1, 0, 0.45, 0, 'cloth', '#d8d0c0', 0.08), B(1.46, 0.12, 1.4, 0, 0.6, 0.35, 'cloth', '#ffffff', 0.05), B(0.9, 0.14, 0.4, 0, 0.66, -0.75, 'cloth', '#e8e0d0', 0.06), B(1.6, 1.3, 0.1, 0, 0, -1.12, bev=0.03), B(1.6, 0.7, 0.1, 0, 0, 1.12, bev=0.03)]


@model('cot', ao=0.4)
def _(): return [B(0.9, 0.08, 2.0, 0, 0.4, 0), B(0.85, 0.1, 1.95, 0, 0.48, 0, 'cloth', '#a09880', 0.04)] + [B(0.07, 0.4, 0.07, x, 0, z, bev=0) for x in (-.4, .4) for z in (-.9, .9)]


@model('bench', ao=0.4)
def _(): return [B(2.0, 0.08, 0.45, 0, 0.42, 0)] + [B(0.1, 0.42, 0.4, x, 0, 0) for x in (-0.8, 0.8)]


@model('desk', ao=0.6)
def _(): return table(1.8, 0.9, 0.82, '#a07858') + [B(0.5, 0.7, 0.8, 0.6, 0.05, 0, 'wood', '#906848')] + [at(q, -0.5, 0.82, -0.1) for q in MODELS['book'][0]()] + [at(q, 0.2, 0.82, 0.1) for q in MODELS['spanreed'][0]()] + [at(q, 0.65, 0.82, -0.2, s=0.6) for q in MODELS['fabrial'][0]()]


@model('feast', ao=0.8)
def _():
    o = table(5, 1.3, 0.85) + [B(5.05, 0.02, 0.6, 0, 0.85, 0, 'cloth', '#e0d8c8', 0)]
    for i in range(5):
        x = -2 + i; o += [L([(0.16, 0), (0.18, 0.02)], 'gold', '#c0a060', 10, x, 0.85, s_) for s_ in (-0.45, 0.45)] + [L([(0.03, 0), (0.01, 0.08), (0.05, 0.12), (0.05, 0.2)], 'gold', seg=8, x=x + 0.25, y=0.85, z=0.3)]
        o += [S(0.14, x, 0.95, 0, 'plain', ['#a06030', '#c09040', '#708030'][i % 3], (1.2, 0.7, 1), 8)] if i % 2 == 0 else [gem(0.07, ['#ff6040', '#60a0ff', '#c080ff'][i % 3], x, 0.87, 0)]
    return o


@model('hearth', ao=1.0)
def _(): return [B(3.2, 0.3, 1.4, mt='stone'), B(0.7, 2.0, 1.2, -1.15, 0.3, 0, 'stone'), B(0.7, 2.0, 1.2, 1.15, 0.3, 0, 'stone'), B(3.4, 0.4, 1.5, 0, 2.3, 0, 'stone', bev=0.05), B(2.4, 4, 1.0, 0, 2.7, -0.1, 'stone'), B(1.7, 2.0, 0.2, 0, 0.3, -0.5, 'plain', '#100c0a', 0), S(0.5, 0, 0.35, 0, 'glow', '#ff5010', (1.2, 0.3, 0.7))]


@model('bar', ao=0.8)
def _(): return [B(5, 1.05, 0.7, mt='planks', col='#a07858'), B(5.2, 0.08, 0.9, 0, 1.05, 0, 'wood', '#c09070')] + [L([(0.05, 0), (0.06, 0.14)], 'plain', '#b0a080', 8, x, 1.13, 0.1) for x in (-1.8, -0.5, 0.9, 1.7)] + [at(q, x, 0, -1.3) for x in (-1.5, 0, 1.5) for q in barrel()]


@model('rug', ao=0.1, rays=2)
def _(): return [B(4, 0.02, 6, mt='cloth', bev=0), B(3.4, 0.025, 5.4, mt='cloth', col='#b0a090', bev=0), B(3.0, 0.03, 5.0, mt='cloth', bev=0), at(B(1.2, 0.035, 1.2, mt='cloth', col='#e0c890', bev=0), ry=45)]


@model('chandelier', ao=0.3, ground=None)
def _():
    a = np.linspace(0, 2 * PI, 33); o = [Tb(np.stack([np.cos(a) * 1.5, a * 0, np.sin(a) * 1.5], 1), 0.05, 'gold', '#c0a060', 6, cap=False), Tb(np.stack([np.cos(a) * 0.8, a * 0 + 0.8, np.sin(a) * 0.8], 1), 0.04, 'gold', '#c0a060', 6, cap=False), C(0.03, 4, 'iron', seg=5)]
    for i in range(8):
        t = i * PI / 4; o += [gem(0.1, ['#a0c8ff', '#ffd090'][i % 2], math.cos(t) * 1.5, 0.03, math.sin(t) * 1.5), Tb([[math.cos(t) * 1.5, 0, math.sin(t) * 1.5], [0, 1.8, 0]], 0.015, 'gold', seg=4)]
    return o


@model('bars', ao=0.4)
def _(): return [C(0.03, 3.2, 'iron', '#605850', 6, x=x) for x in np.arange(-2, 2.01, 0.25)] + [B(4.1, 0.08, 0.08, 0, y, 0, 'iron', '#605850', 0.01) for y in (0.1, 1.5, 3.1)]


@model('sconce', ao=0.2, ground=None)
def _(): return [B(0.15, 0.4, 0.05, 0, -0.2, 0, 'iron'), Tb([[0, 0, 0], [0, -0.05, 0.25], [0, 0.1, 0.35]], 0.02, 'iron', seg=5, n=5), gem(0.09, '#ffc080', 0, 0.1, 0.35)]


@model('planter', ao=0.6)
def _(): return [L([(0.4, 0), (0.6, 0.5), (0.65, 0.6), (0.55, 0.6)], 'stone', seg=14)] + [at(q, 0, 0.55, 0) for q in MODELS['shalebark'][0]()]


@model('crystalpillar', ao=2)
def _():
    g = np.random.default_rng(9); o = [L([(3, 0), (3, 0.4), (2.2, 0.6), (2.0, 1.0)], 'obsidian', seg=24)]
    for i in range(46):
        a = g.uniform(0, 2 * PI); r = g.uniform(0, 1.5) if i else 0; h = g.uniform(2, 7) if i else 11; w = g.uniform(0.2, 0.5) if i else 0.9
        c = ['#ff4060', '#4080ff', '#40e090', '#c060ff', '#ffc040', '#60e0ff'][i % 6]
        o.append(at(L([(w, 0), (w, h * 0.8), (0.01, h)], 'glow' if i % 3 == 0 else 'crystal', c, 6, sharp=10), math.cos(a) * r, 0.8 + g.uniform(0, 3) * (i % 2), math.sin(a) * r, ry=-math.degrees(a), rz=-r * 9))
    return o


@model('crystals', ao=0.6)
def _():
    g = np.random.default_rng(5)
    return [rock(80, (0.8, 0.4, 0.7), 0.3, 2, 'obsidian')] + [at(L([(w, 0), (w, h * 0.75), (0.01, h)], 'crystal', '#ffffff', 6, sharp=10), g.normal() * 0.25, 0.1, g.normal() * 0.25, ry=g.uniform(0, 360), rz=g.uniform(0, 40)) for w, h in zip(g.uniform(0.1, 0.25, 8), g.uniform(0.6, 1.8, 8))]


@model('stalagmite', ao=1.5)
def _():
    m = lathe([(1.2, 0), (0.8, 0.8), (0.55, 2), (0.3, 3.5), (0.02, 5)], 12); m.v *= (1 + 0.25 * noise3(m.v * 1.3, 4))[:, None]; return [mat(m, 'rock', '#a09890')]


@model('glasstree', ao=0.8)
def _():
    g = np.random.default_rng(6); o = []
    def br(p, d, Ln, r, k):
        e = p + d * Ln; o.append(Tb([p, e], [r, r * 0.6], 'crystal', '#8090c0', 5))
        if k == 0: o.append(S(0.12, *e, 'glow', '#c0d0ff', seg=6)); return
        for _ in range(3 if k > 1 else 2): br(e, norm(d + g.normal(size=3) * 0.7 + [0, 0.3, 0]), Ln * 0.68, r * 0.6, k - 1)
    br(np.zeros(3), np.array([0, 1., 0]), 2.2, 0.16, 3); return o


@model('oathgate', ao=2)
def _():
    o = [L([(9, 0), (9, 0.3), (8.4, 0.3), (8.4, 0.6)], 'marble', seg=40), L([(6, 0.6), (6, 0.63), (5.7, 0.63)], 'glow', '#80c0ff', 40, cap=False)]
    for i in range(10):
        a = i * 36; o += [at(q, ry=a) for q in [C(0.25, 4, 'marble', seg=10, z=7.6, y=0.6), gem(0.3, '#80c0ff', 0, 4.7, 7.6), L([(0.4, 4.6), (0.3, 4.75)], 'gold', seg=10, z=7.6)]]
    return o


@model('obelisk', ao=1.5)
def _(): return [L([(1.0, 0), (0.7, 6), (0.01, 7.2)], 'obsidian', seg=4, sharp=10), L([(0.86, 2.5), (0.84, 2.8)], 'glow', '#ffffff', 4, cap=False, sharp=10)]


# ================================================================== sea
@model('mast', ao=1.5)
def _():
    o = [C(0.35, 16, 'wood', '#b09070', 12, r2=0.18), C(1.1, 0.8, 'wood', seg=12, y=10, r2=1.3)]
    for y, w, h in ((8.5, 6, 5.5), (14.5, 4.2, 3.6)):
        o.append(C(0.14, w * 2, 'wood', seg=8, x=-w, y=y, z=0.4, rz=-90))
        P = np.array([[[u * w * (1 - 0.05 * t), y - t * h, 0.5 + 1.3 * math.cos(u * PI / 2) * math.sin(t * PI * 0.9 + 0.1)] for u in np.linspace(-1, 1, 11)] for t in np.linspace(0, 1, 8)])
        o.append(vary(mat(grid(P).outward([0, y, -5]), 'cloth', '#e0d8c4'), 0.08, 0.8))
    return o + [Tb([[0, 15.5, 0], [s_ * 5, 0, z]], 0.025, 'plain', '#504030', 3) for s_ in (-1, 1) for z in (-2, 0, 2)]


@model('ship', ao=3, ground=None, rays=6)
def _():  # distant hull with sails
    P = []
    for t in np.linspace(-1, 1, 15):
        w = 4 * (1 - abs(t) ** 2.5) + 0.05; top = 3 + 2 * abs(t) ** 3
        P.append([[math.sin(a) * w, top - math.cos(a) * (top + 1.5), t * 16] for a in np.linspace(-PI / 2, PI / 2, 9)])
    hull = mat(grid(np.array(P)).outward([0, 3, 0]), 'planks', '#907058')
    deck = mat(grid(np.array([[r[0], r[-1]] for r in np.array(P)]) - [0, 0.6, 0]).outward([0, -5, 0]), 'planks')
    return [hull, deck] + [at(q, 0, 2.5, z, s=s_) for z, s_ in ((-5, 0.9), (4, 1.1)) for q in MODELS['mast'][0]()]


@model('rail', ao=0.4)
def _(): return [B(4, 0.1, 0.16, 0, 1.0, 0)] + [L([(0.05, 0), (0.07, 0.3), (0.04, 0.6), (0.06, 1.0)], 'wood', seg=6, x=x) for x in np.arange(-1.8, 2, 0.45)]


@model('wheel', **P_)
def _():
    a = np.linspace(0, 2 * PI, 25)
    return [B(0.3, 1.1, 0.4), Tb(np.stack([np.cos(a) * 0.6, 1.3 + np.sin(a) * 0.6, a * 0 + 0.3], 1), 0.04, 'wood', seg=6, cap=False)] + [Tb([[0, 1.3, 0.3], [math.cos(t) * 0.8, 1.3 + math.sin(t) * 0.8, 0.3]], 0.025, 'wood', seg=5) for t in a[:24:3]]


@model('dock', ao=1)
def _(): return [B(4, 0.2, 8, 0, -0.2, 0, 'planks')] + [C(0.18, 4, 'bark', x=x, y=-3, z=z) for x in (-1.9, 1.9) for z in (-3.8, 0, 3.8)]


@model('skiff', ao=0.6)
def _():
    P = [[[math.sin(a) * (0.9 * (1 - t * t) + 0.02), 0.7 - math.cos(a) * 0.7 * (1 - 0.6 * t * t) + 0.2 * t * t, t * 2.4] for a in np.linspace(-PI / 2, PI / 2, 9)] for t in np.linspace(-1, 1, 11)]
    return [mat(grid(np.array(P)).outward([0, 1, 0]), 'planks', '#a08060'), B(1.6, 0.05, 0.3, 0, 0.5, 0)]


# ================================================================== landmarks
@model('urithiru', ao=20, ground=None, rays=6)
def _():
    o = []; y = 0
    for i in range(10):
        r = 100 - i * 9.3; h = 16 + (4 if i == 0 else 0); n = 64; a = np.linspace(-PI * 0.75, PI * 0.75, n)
        rr = r * (1 + 0.012 * (np.arange(n) % 2)); P = np.array([np.stack([np.sin(a) * rr * k, np.full(n, y + yy), np.cos(a) * rr * k * 0.8], -1) for yy, k in ((0, 1.0), (h * 0.8, 0.985), (h * 0.86, 1.01), (h, 1.01), (h, 0.0))])
        m = mat(autosmooth(grid(P).outward([0, y - 50, 0]), 40), 'ashlar', '#d8c8b0'); o.append(m)
        for j in range(2):
            Q = np.array([np.stack([np.sin(a) * r * 1.0, np.full(n, y + h * (0.3 + 0.3 * j) + d), np.cos(a) * r * 0.8], -1) for d in (0, 2.2)])
            w = mat(grid(Q).outward([0, y, 0]), 'glow', '#ffc890'); o.append(w.sub(np.repeat((np.arange(len(w.t)) // 1) % 3 != 0, 1)))
        y += h
    o.append(B(150, y, 6, 0, 0, -58, 'ashlar', '#c8b8a0', 0))
    return o


@model('kholinar', ao=10, ground=None, rays=4)
def _():  # palace spires over windblades
    o = [L([(30, 0), (26, 30), (20, 34)], 'ashlar', '#d0c0a8', 16)]
    for i, (x, z, h) in enumerate([(0, 0, 90), (18, 8, 60), (-18, 6, 65), (8, -16, 55), (-10, -14, 70)]):
        o += [L([(7, 0), (5, h * 0.7), (6.5, h * 0.72), (6.5, h * 0.76), (4, h * 0.78), (0.1, h)], 'ashlar', '#d8c8b0', 10, x, 20, z)]
    for i in range(7):
        a = i * 0.9; P = np.array([[[t * 60, (math.sin(t * PI) * 40 + 5) * v, 6 * math.sin(t * 4 + i) + (1 - v) * 3] for v in (0, 0.5, 1)] for t in np.linspace(0, 1, 10)])
        o.append(at(mat(grid(P), 'cliff', '#c0a890'), math.cos(a) * 50, 0, math.sin(a) * 50, ry=-math.degrees(a) + 60))
    return o


# ================================================================== creatures, built from rigid parts animated at runtime
def part(ms, i):
    for m in ms: m.a['part'] = np.full(len(m.v), float(i))
    return ms


RIGS = {}


def creature(name, fn, ao=0.6):
    def run():
        parts, rig = fn(); RIGS[name] = rig; out = []
        for i, ms in enumerate(parts): out += part(ms, i)
        return out
    MODELS[name] = (run, ao, 0.0, 8)


def seg_shell(a, b, r0, r1, col, mt='shell', n=10, spikes=0):
    a, b = np.asarray(a, float), np.asarray(b, float); ts = np.linspace(0, 1, 7)
    rad = (r0 + (r1 - r0) * ts) * (0.75 + 0.35 * np.sin(ts * PI) ** 0.5)
    o = [vary(Tb(a + (b - a) * ts[:, None], rad, mt, col, n), 0.15, 3 / max(r0, 0.05))]
    for i in range(spikes):
        p = a + (b - a) * (0.25 + 0.5 * i / max(spikes, 1)); up = np.array([0, 1., 0])
        o.append(Tb([p, p + up * r0 * 2.2 + (a - b) * 0.15], [r0 * 0.4, 0.005], mt, col, 5))
    return o


def carapace(c, s, col, seed=0, ridge=0.1, mt='shell', seg=18):
    m = sphere(1, seg, seg * 2 // 3); v = m.v
    k = 1 + ridge * np.sin(v[:, 2] * 12) + 0.08 * noise3(v * 2, seed); v = v * k[:, None]; v[:, 1] += 0.15 * np.exp(-(v[:, 0] * 5) ** 2) * (v[:, 1] > 0)
    m = M(v * s + c, m.t); return vary(mat(m, mt, col), 0.18, 2.5 / max(s), seed)


def legs(parts, rig, hips, col, r, mt='shell', spikes=1):
    """hips: list of (hip, knee, foot). Adds upper and lower segments."""
    for i, (h, k, f) in enumerate(hips):
        h, k, f = map(np.asarray, (h, k, f)); j = len(parts)
        parts.append(seg_shell(h, k, r, r * 0.8, col, mt, spikes=spikes) + [S(r * 0.95, *k, mt, col, seg=8)]); rig.append(dict(p=0, o=h.tolist(), role='leg', i=i))
        parts.append(seg_shell(k, f, r * 0.8, r * 0.12, col, mt, spikes=spikes)); rig.append(dict(p=j, o=k.tolist(), role='shin', i=i))


def chasmfiend():
    col, dk = '#6a5a78', '#4a3e58'; parts, rig = [], []
    body = [carapace([0, 4.2, 0], (2.0, 1.5, 3.6), col, 1), carapace([0, 4.6, 2.2], (1.7, 1.4, 1.8), col, 2)]
    for i in range(7):
        z = -3 + i; h = 1.6 - abs(i - 4) * 0.2
        for sg in (-1, 0, 1): body.append(Tb([[sg * 0.9, 5.2 - abs(sg) * 0.3, z], [sg * 1.5, 5.4 + h * (1 - abs(sg) * 0.4), z - 0.9]], [0.3, 0.01], 'shell', dk, 6))
    parts.append(body); rig.append(dict(p=-1, o=[0, 4.2, 0], role='body'))
    head = [carapace([0, 4.4, 4.6], (1.1, 0.9, 1.7), col, 3, 0.05), extrude([(-1.2, 0), (0, 0.5), (1.2, 0), (0, 2.6)], 0.3, 'shell', dk, 0.1).xf(rotm([1, 0, 0], 90), (0, 5.1, 4.0))]
    head += [S(0.16, sg * 0.75, 4.6, 5.5, 'glow', '#60ff90', seg=8) for sg in (-1, 1)] + [Tb([[sg * 0.6, 3.9, 5.6], [sg * 0.9, 3.4, 6.6], [sg * 0.2, 3.3, 7.4]], [0.25, 0.18, 0.01], 'shell', '#c8b8a0', 6, n=7) for sg in (-1, 1)]
    parts.append(head); rig.append(dict(p=0, o=[0, 4.4, 3.4], role='head'))
    prev = 0; z = -3.2
    for i in range(5):
        r = 1.1 - i * 0.2; y = 4.2 - i * 0.25; c = [0, y, z - 0.9]
        parts.append([carapace(c, (r, r * 0.8, 1.2), col, 10 + i, seg=12), Tb([[0, y + r * 0.6, z - 0.9], [0, y + r * 1.5, z - 1.6]], [r * 0.25, 0.01], 'shell', dk, 5)])
        rig.append(dict(p=prev, o=[0, y, z], role='tail', i=i)); prev = len(parts) - 1; z -= 1.6
    parts.append([Tb([[0, 3.2, z], [0, 3.4, z - 2.5]], [0.35, 0.01], 'shell', dk, 6)]); rig.append(dict(p=prev, o=[0, 3.2, z], role='tail', i=5))
    H = []
    for i in range(5):
        for sg in (-1, 1):
            z = 2.4 - i * 1.2; H.append(((sg * 1.5, 3.8, z), (sg * 3.6, 5.0, z * 1.25), (sg * 4.6, 0, z * 1.5)))
    legs(parts, rig, H, col, 0.38, spikes=2)
    for n, sg in enumerate((-1, 1)):
        a, b, c = np.array([sg * 1.3, 4.0, 3.2]), np.array([sg * 3.0, 4.6, 5.0]), np.array([sg * 2.6, 2.6, 7.2]); j = len(parts)
        parts.append(seg_shell(a, b, 0.5, 0.45, col, spikes=2)); rig.append(dict(p=0, o=a.tolist(), role='arm', i=n))
        parts.append(seg_shell(b, c, 0.55, 0.7, col, spikes=2) + [carapace(c, (0.8, 0.9, 1.2), dk, 20 + n, seg=12), Tb([c, c + [0, 0.3, 1.6], c + [-sg * 0.5, -0.4, 2.8]], [0.5, 0.35, 0.01], 'shell', dk, 7, n=7), Tb([c - [0, 0.5, 0], c + [0, -0.9, 1.4], c + [-sg * 0.3, -0.7, 2.3]], [0.35, 0.25, 0.01], 'shell', dk, 6, n=6)])
        rig.append(dict(p=j, o=b.tolist(), role='claw', i=n))
    return parts, rig


def chull():
    col = '#8a7460'; parts = [[carapace([0, 1.5, 0], (1.5, 1.1, 1.9), col, 5, 0.06)]]; rig = [dict(p=-1, o=[0, 1.5, 0], role='body')]
    parts.append([carapace([0, 1.2, 2.1], (0.5, 0.4, 0.6), '#7a6450', 6, seg=10)] + [Tb([[sg * 0.2, 1.4, 2.5], [sg * 0.5, 1.9, 3.2]], [0.03, 0.01], 'shell', col, 4) for sg in (-1, 1)] + [Tb([[sg * 0.6, 1.0, 1.6], [sg * 1.1, 0.9, 2.6], [sg * 0.8, 0.7, 3.2]], [0.2, 0.3, 0.05], 'shell', col, 7, n=6) for sg in (-1, 1)])
    rig.append(dict(p=0, o=[0, 1.3, 1.6], role='head'))
    legs(parts, rig, [((sg * 1.1, 1.2, z), (sg * 1.9, 1.5, z * 1.2), (sg * 2.1, 0, z * 1.4)) for z in (0.9, 0, -0.9) for sg in (-1, 1)], '#7a6450', 0.22, spikes=0)
    return parts, rig


def quadruped(col, s=1.0, spines=False, mt='shell'):
    k = s; V = lambda *a: np.array(a) * k
    parts = [[carapace(V(0, 0.95, 0), V(0.32, 0.36, 0.75), col, 7, 0.05, mt, 14), carapace(V(0, 1.0, 0.45), V(0.36, 0.42, 0.4), col, 8, 0.05, mt, 12)]]; rig = [dict(p=-1, o=V(0, 0.95, 0).tolist(), role='body')]
    if spines:
        for i in range(9):
            for sg in (-1, 1): parts[0].append(Tb([V(sg * 0.12, 1.2, 0.6 - i * 0.15), V(sg * 0.35, 1.75 - i * 0.03, 0.3 - i * 0.17)], [0.05 * k, 0.005], 'plain', '#e8e0d0', 5))
    head = [carapace(V(0, 1.15, 1.0), V(0.22, 0.22, 0.36), col, 9, 0.03, mt, 12), Tb([V(0, 1.12, 1.2), V(0, 1.05, 1.6)], [0.15 * k, 0.02 * k], mt, col, 8)] + [S(0.04 * k, *V(sg * 0.16, 1.22, 1.15), 'glow', '#ffb040', seg=6) for sg in (-1, 1)]
    head += [Tb([V(sg * 0.1, 1.3, 0.9), V(sg * 0.2, 1.6, 0.6)], [0.04 * k, 0.005], mt, col, 5) for sg in (-1, 1)]
    if spines: head += [Tb([V(sg * 0.1, 1.0, 1.4), V(sg * 0.25, 1.0, 1.65), V(sg * 0.25, 1.25, 1.75)], [0.04 * k, 0.03 * k, 0.005], 'plain', '#f0e8d8', 5, n=5) for sg in (-1, 1)]
    parts.append(head); rig.append(dict(p=0, o=V(0, 1.05, 0.7).tolist(), role='head'))
    parts.append([Tb([V(0, 1.0, -0.65), V(0, 1.05, -1.2), V(0, 0.8, -1.8)], [0.12 * k, 0.07 * k, 0.01], mt, col, 6, n=6)]); rig.append(dict(p=0, o=V(0, 1.0, -0.65).tolist(), role='tail', i=0))
    legs(parts, rig, [(V(sg * 0.25, 0.9, z), V(sg * 0.3, 0.5, z + (0.08 if z > 0 else -0.15)), V(sg * 0.3, 0, z + 0.05)) for z in (0.5, -0.5) for sg in (-1, 1)], col, 0.11 * k, mt, 0)
    return parts, rig


def thunderclast():
    parts, rig = [], []; c = '#8a8078'
    Rk = lambda seed, s, o, **kw: rock(seed, s, 0.3, kw.get('sub', 3), 'cliff', c, strata=0.06).xf(o=o)
    def limb(a, b, r, seed):
        a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; Ln = np.linalg.norm(d)
        return rock(seed, (r, Ln * 0.58, r), 0.3, 3, 'cliff', c).xf(look(d), (a + b) / 2)
    glow = lambda pts, r=0.12: Tb(pts, r, 'glow', '#ff3010', 5)
    parts.append([Rk(100, (2.6, 1.6, 1.8), (0, 9, 0))]); rig.append(dict(p=-1, o=[0, 9, 0], role='body'))
    chest = [Rk(101, (4.2, 3.6, 2.6), (0, 13.5, 0.5)), Rk(102, (2.2, 2, 1.8), (0, 11, 0.2)), S(1.0, 0, 13.5, 2.9, 'glow', '#ff3010', (1, 1.3, 0.5))]
    chest += [limb((sg * 1.5, 12 + i, 2.6), (sg * 3.6, 12.5 + i * 1.2, 1.5), 0.4, 110 + i) for i in range(3) for sg in (-1, 1)]
    chest += [limb((sg * x, 15.5, -0.5), (sg * (x + 1.5), 19.5 - x * 0.5, -2.5), 0.8, 120 + int(x)) for x in (1.5, 3) for sg in (-1, 1)]
    chest += [glow([[0, 13.5, 3.0], [sg * 1.5, 14.5, 2.9], [sg * 2.8, 15.5, 2.2]]) for sg in (-1, 1)]
    parts.append(chest); rig.append(dict(p=0, o=[0, 10, 0], role='chest'))
    head = [extrude([(-1.3, 0), (0, 0.6), (1.3, 0), (0.5, 2.5), (0, 3.6), (-0.5, 2.5)], 1.3, 'cliff', c, 0.3).xf(rotm([1, 0, 0], 100), (0, 17.6, 1.0))] + [S(0.28, sg * 0.6, 17.3, 3.3, 'glow', '#ff2010', seg=8) for sg in (-1, 1)]
    parts.append(head); rig.append(dict(p=1, o=[0, 16.5, 1.2], role='head'))
    for n, sg in enumerate((-1, 1)):
        a, b, e = [sg * 4.3, 15, 0.5], [sg * 6.5, 10, 1.5], [sg * 6.8, 4.5, 3.5]; j = len(parts)
        parts.append([Rk(130 + n, (1.9, 1.7, 1.9), a), limb(a, b, 1.1, 132 + n)]); rig.append(dict(p=1, o=a, role='arm', i=n))
        parts.append([limb(b, e, 1.2, 134 + n), Rk(136 + n, (1.7, 1.9, 1.7), e)] + [limb(np.add(e, [d, -1, 0.5]), np.add(e, [d * 1.4, -3.2, 1.4]), 0.4, 140 + i) for i, d in enumerate((-0.9, 0, 0.9))]); rig.append(dict(p=j, o=b, role='claw', i=n))
        a, b, e = [sg * 1.9, 9, 0], [sg * 2.8, 5, 1.2], [sg * 3, 0.8, 0]; j = len(parts)
        parts.append([limb(a, b, 1.3, 150 + n)]); rig.append(dict(p=0, o=a, role='leg', i=n))
        parts.append([limb(b, e, 1.2, 152 + n), Rk(154 + n, (1.7, 1.0, 2.3), (sg * 3, 0.7, 0.6), sub=2)]); rig.append(dict(p=j, o=b, role='shin', i=n))
    return parts, rig


def unmade():
    parts = [[carapace([0, 2.5, 0], (2.6, 2.8, 2.4), '#1a1020', 3, 0.12, 'obsidian', 20)]]; rig = [dict(p=-1, o=[0, 2.5, 0], role='body')]
    g = np.random.default_rng(3)
    for i in range(9):
        a = g.uniform(-1.2, 1.2); y = g.uniform(1.5, 4.5); parts[0].append(S(g.uniform(0.1, 0.25), math.sin(a) * 2.5, y, math.cos(a) * 2.35, 'glow', '#c040ff', (1.4, 0.7, 0.6), 8))
    for i in range(8):
        a = i / 8 * 2 * PI; d = np.array([math.cos(a), 0, math.sin(a)]); o = d * 2 + [0, 1.5 + (i % 2) * 1.5, 0]
        parts.append([Tb([o, o + d * 2 + [0, 1.5, 0], o + d * 4 + [0, 0.5, 0], o + d * 5 - [0, o[1] - 0.2, 0]], [0.6, 0.45, 0.25, 0.02], 'obsidian', '#1a1020', 8, n=10)]); rig.append(dict(p=0, o=o.tolist(), role='tendril', i=i))
    return parts, rig


def larkin():
    col = '#7a6a8a'; parts = [[carapace([0, 0, 0], (0.12, 0.1, 0.22), col, 1, 0.08, seg=10), S(0.08, 0, 0.02, 0.24, 'shell', col, seg=8), Tb([[0, 0, -0.2], [0, -0.03, -0.45]], [0.06, 0.005], 'shell', col, 6)] + [S(0.025, sg * 0.05, 0.05, 0.3, 'glow', '#c0e0ff', seg=6) for sg in (-1, 1)]]
    rig = [dict(p=-1, o=[0, 0, 0], role='body')]
    for n, sg in enumerate((-1, 1)):
        P = np.array([[[sg * (0.08 + u * 0.4), 0.05 + 0.05 * math.sin(u * PI), 0.1 - v * (0.25 - u * 0.15) - u * 0.1] for v in (0, 0.5, 1)] for u in np.linspace(0, 1, 5)])
        parts.append([mat(grid(P).outward([0, -1, 0]), 'crystal', '#c0b0e0')]); rig.append(dict(p=0, o=[sg * 0.08, 0.05, 0], role='wing', i=n))
    return parts, rig


creature('chasmfiend', chasmfiend, 1.5); creature('chull', chull, 0.8); creature('axehound', lambda: quadruped('#8a6a50', 0.9), 0.3)
creature('whitespine', lambda: quadruped('#b8b0a0', 1.7, True), 0.5); creature('thunderclast', thunderclast, 4); creature('unmade', unmade, 1.0); creature('larkin', larkin, 0.1)


# Further models, and replacements for those above, live in models/*.py and share these helpers.
import glob
for _f in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'models', '*.py'))):
    exec(compile(open(_f).read(), _f, 'exec'), globals())


# ================================================================== build
def build(names):
    index = {}
    for name in names:
        f, ao, ground, rays = MODELS[name]
        m = join(f())
        if 'part' not in m.a: m.a['part'] = np.zeros(len(m.v))
        keep = ~np.isin(m.a['mat'][m.t[:, 0]], [MI['glow'], MI['cards']]); solid = m.sub(keep) if keep.any() else m
        # weld lookup so split vertices share one occlusion sample per position+normal
        key = np.round(np.concatenate([m.v / (ao * 0.05), m.n * 2], 1)).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        probe = M(m.v[first], np.zeros((0, 3), int), m.n[first]); occlusion(probe, solid, ao, rays, ground, 0.85)
        occ = probe.a['ao'][inv.ravel()]; occ[np.isin(m.a['mat'], [MI['glow'], MI['cards']])] = 1
        np.savez(f'{OUT}/{name}.npz', v=m.v.astype(np.float32), n=m.n.astype(np.float32), t=m.t.astype(np.int32), col=np.concatenate([m.a['col'], occ[:, None]], 1).astype(np.float32), mat=m.a['mat'].astype(np.uint8), part=m.a['part'].astype(np.uint8))
        print(f'{name}: {len(m.t)}', flush=True)
    json.dump(dict(mats=MATS, rigs=RIGS, names=list(MODELS)), open(f'{OUT}/index_{os.getpid()}.json', 'w'))


if __name__ == '__main__':
    names = list(MODELS)
    if len(args) > 2: names = names[int(args[1])::int(args[2])]
    elif len(args) == 2: names = args[1].split(',')
    build(names)
