"""Set description, Blender-side baking (BVH ray casts) and export."""
import math, os, sys, json, random
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from pack import Pack, read as read_pack, groups as read_groups
import glob
import relief

try:
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
except ImportError:
    BVHTree = None

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/big-lebowski'))
SRC = os.environ.get('BL_SRC', '/tmp/bl/src')
NOBAKE = {'leaf', 'clear', 'glow', 'neon', 'dimglow', 'lamp', 'pane', 'glass', 'window', 'headlamp', 'decal'} | EMISSIVE
relief.SKIP |= FLAT


def hemi(n, seed=0):
    """Cosine-weighted directions around +Z."""
    i = np.arange(n) + .5; r = np.sqrt(i / n); a = i * 2.399963
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def frames(n):
    up = np.where(np.abs(n[:, 1:2]) < .9, [[0, 1, 0.]], [[1, 0, 0.]])
    t = nrm(np.cross(up, n)); b = np.cross(n, t); return t, b


def weld(v, n, uv, c, t, extra=None):
    key = np.c_[v * 500, n * 30, uv * 200, c * 100]
    if extra is not None: key = np.c_[key, extra[0] * 100, extra[1] * 1000]
    _, first, inv = np.unique(np.round(key).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel(); t = inv[t]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    out = [a[first] for a in (v, n, uv, c)] + [t]
    return out if extra is None else (out, (extra[0][first], extra[1][first]))


def prepare(mesh, extra=(), limit=.12, bounds=None):
    """Welds a mesh and finds its exposed edges. Returns arrays, the BVH and per-material edge data."""
    raw = mesh.arrays()
    bvh = bvh_of(raw, extra) if BVHTree and not os.environ.get('NOBAKE') else None
    if bvh is None: return {k: weld(*a) for k, a in raw.items()}, None, {}
    rel = relief.analyse(mesh.g, bvh, Vector, mesh.soft, limit, bounds); arrs = {}
    for k, a in raw.items(): arrs[k], rel[k] = weld(*a, rel[k])
    return arrs, bvh, rel


def mark(b, rel):
    """Carries the depth relief may reach in the spare bake channel: above one half it may clip the silhouette."""
    d = rel[1]; b[:, 3] = np.where(d >= 0, .5 + np.clip(d / .12, 0, 1) * .5, np.clip(-d / .12, 0, 1) * .49)


def bvh_of(arrs, extra=()):
    V_, T_, off = [], [], 0
    for mat, (v, n, uv, c, t) in list(arrs.items()) + list(extra):
        if mat in NOBAKE: continue
        V_.append(v); T_.append(t + off); off += len(v)
    if not V_: return None
    return BVHTree.FromPolygons(np.concatenate(V_).tolist(), np.concatenate(T_).tolist(), all_triangles=True)


def bake_ao(bvh, v, n, rays=16, dist=1.0, ground=None, eps=.01):
    """Ambient visibility per vertex. Shared positions with similar normals are computed once."""
    key = np.round(np.c_[v * 100, n * 3]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    P, N = v[first], n[first]; T, B = frames(N); H = hemi(rays)
    rng = np.random.default_rng(1); ang = rng.random(len(P)) * 6.283
    out = np.ones(len(P)); rc = bvh.ray_cast
    ca, sa = np.cos(ang)[:, None], np.sin(ang)[:, None]
    T2 = T * ca + B * sa; B2 = B * ca - T * sa
    for i in range(len(P)):
        o = Vector(P[i] + N[i] * eps); D = H[:, 0:1] * T2[i] + H[:, 1:2] * B2[i] + H[:, 2:3] * N[i]
        occ = 0.
        for d in D.tolist():
            h = rc(o, d, dist)
            if h[0] is not None: occ += 1 - (h[3] / dist) ** 2
            elif ground is not None and d[1] < -1e-3:
                g = (ground - o.y) / d[1]
                if 0 <= g < dist: occ += 1 - (g / dist) ** 2
        out[i] = 1 - occ / rays
    return out[inv]


def emit_groups(pk, arrs, bake=None, prefix='', rel=None):
    allv = np.concatenate([a[0] for a in arrs.values()])
    lo, hi = allv.min(0), allv.max(0); sc = np.maximum(hi - lo, 1e-3) / 65535
    groups = []
    for i, (mat, (v, n, uv, c, t)) in enumerate(arrs.items()):
        k = f'{prefix}{i}'
        pk.add(k + 'p', np.round((v - lo) / sc), 'u2'); pk.add(k + 'n', np.round(n * 127), 'i1')
        u0 = np.floor(uv.min(0)); uvr = uv - u0
        us = min(512., 32000 / max(uvr.max(), 1))
        pk.add(k + 'u', np.round(uvr * us), 'u2')
        g = dict(m=mat, k=k, us=us)
        if np.abs(c - 1).max() > .01:
            cm = max(1., float(c.max())); pk.add(k + 'c', np.round(np.sqrt(np.clip(c / cm, 0, 1)) * 255), 'u1'); g['cm'] = round(cm, 3)
        if bake is not None: pk.add(k + 'b', np.round(np.clip(bake[mat], 0, 1) * 255), 'u1')
        if rel and mat in rel and (rel[mat][0] < relief.FAR).any():
            e = rel[mat][0]; big = e[e < relief.FAR].max(initial=1)
            if big < 150: pk.add(k + 'e', np.round(np.clip(e, -150, 160) * 200), 'i2')
            else: pk.add(k + 'e', e, 'f4'); g['ef'] = 1
        pk.add(k + 'i', t, 'u2' if len(v) < 65536 else 'u4')
        groups.append(g)
    return dict(lo=[round(float(x), 5) for x in lo], sc=[float(x) for x in sc], g=groups)


_props, _lib = {}, {}


def library():
    """Every packed prop: name -> (views, meta). Later packs override earlier ones."""
    if not _lib:
        files = sorted(glob.glob(f'{GAME}/assets/props/*.bin'), key=lambda f: ({'base.bin': 0, 'standin.bin': 1}.get(os.path.basename(f), 2), f))
        for f in files:
            meta, views = read_pack(f)
            for k, e in meta['props'].items(): _lib[k] = (views, e)
            for k, c in meta.get('cars', {}).items(): _lib[k + '_s'] = c
    return _lib


def prop_geo(name):
    """Collision and occlusion geometry of a packed prop."""
    if name not in _props:
        e = library().get(name)
        if e is None: _props[name] = None
        elif isinstance(e, dict):
            lo, hi = np.array([-e['W'] / 2, 0, -e['L'] / 2]), np.array([e['W'] / 2, 1.4, e['L'] / 2])
            _props[name] = dict(v=np.array([lo, hi, lo]), t=np.array([[0, 1, 2]]), lo=lo, hi=hi)
        else:
            G = read_groups(*e); allv = np.concatenate([g[0] for g in G.values()]); V_, T_, off = [], [], 0
            for k, g in G.items():
                if k in ('leaf', 'clear', 'glow'): continue
                V_.append(g[0]); T_.append(g[4] + off); off += len(g[0])
            if not V_: V_, T_ = [allv[:3]], [np.array([[0, 1, 2]])]
            _props[name] = dict(v=np.concatenate(V_), t=np.concatenate(T_), lo=allv.min(0), hi=allv.max(0))
    return _props[name]


class Set(Mesh):
    """A location: static geometry plus props, colliders, anchors and lights."""
    def __init__(s, name, seed=1, indoor=True):
        super().__init__(seed); s.name = name; s.indoor = indoor
        s.props, s.cols, s.anchors, s.lights, s.floors, s.emit, s.fx, s.trees, s.zones = [], [], {}, [], [], [], [], [], []
        s.hints = []; s.clutter = None; s.parts = {}; s.extra = {}; s.decals = []; s.meta = {}; s.sub = .6 if indoor else 0; s.occ = Mesh(); s.ground = None; s.paths = {}

    # ---- annotations in the current frame
    def anchor(s, name, x, z, ry=0, y=0):
        p = s.w((x, y, z)); f = s.R @ (rotY(ry) @ V(0, 0, 1))
        s.anchors[name] = [round(float(p[0]), 2), round(float(p[1]), 2), round(float(p[2]), 2), round(math.atan2(f[0], f[2]), 3)]

    def solid(s, x0, z0, x1, z1, h=3, y=0):
        """Oriented box collider."""
        c = s.w(((x0 + x1) / 2, y, (z0 + z1) / 2)); sx = np.linalg.norm(s.R[:, 0]); sz = np.linalg.norm(s.R[:, 2])
        s.cols.append([0, round(float(c[0]), 2), round(float(c[2]), 2), round(abs(x1 - x0) / 2 * sx, 2), round(abs(z1 - z0) / 2 * sz, 2), round(s.yaw(), 3), round(h, 2)])

    def post(s, x, z, r, h=3):
        c = s.w((x, 0, z)); s.cols.append([1, round(float(c[0]), 2), round(float(c[2]), 2), round(r, 2), 0, 0, h])

    def floor(s, x0, z0, x1, z1, y0, y1=None):
        """Walkable slab; height ramps from y0 at z0 to y1 at z1."""
        y1 = y0 if y1 is None else y1
        c = s.w(((x0 + x1) / 2, 0, (z0 + z1) / 2))
        s.floors.append([round(float(c[0]), 2), round(float(c[2]), 2), round(abs(x1 - x0) / 2, 2), round(abs(z1 - z0) / 2, 2), round(s.yaw(), 3),
                         round(float(c[1] + y0), 2), round(float(c[1] + y1), 2)] if z1 > z0 else
                        [round(float(c[0]), 2), round(float(c[2]), 2), round(abs(x1 - x0) / 2, 2), round(abs(z1 - z0) / 2, 2), round(s.yaw(), 3), round(float(c[1] + y1), 2), round(float(c[1] + y0), 2)])

    def prop(s, name, x, y, z, ry=0, sc=1, solid=None, tint=None, tag=None, rx=0, rz=0):
        p = s.w((x, y, z)); e = [name, round(float(p[0]), 3), round(float(p[1]), 3), round(float(p[2]), 3), round(s.yaw() + ry, 3), round(sc, 3)]
        if tint or tag or rx or rz: e.append({k: v for k, v in (('c', tint), ('t', tag), ('rx', rx), ('rz', rz)) if v})
        s.props.append(e)
        g = prop_geo(name)
        if g is None: print('missing prop', name); return
        lo, hi = g['lo'] * sc, g['hi'] * sc
        if solid is None: solid = (hi[1] - lo[1]) > .35 and y < .5 and max(hi[0] - lo[0], hi[2] - lo[2]) > .3
        if solid:
            with s.at(x, y, z, ry): s.solid(lo[0] * .9, lo[2] * .9, hi[0] * .9, hi[2] * .9, float(hi[1]))

    def light(s, x, y, z, color='#ffb070', power=1.0, rng=8, kind='lamp', ch=1, bake=None):
        """ch 0 = daylight channel, 1 = artificial. kind: lamp|fire|candle|window|fill (fill = bake only)."""
        p = [round(float(c), 2) for c in s.w((x, y, z))]
        s.emit.append((np.array(p), power if bake is None else bake, rng, ch))
        if kind != 'fill': s.lights.append(dict(p=p, c=color, i=power, r=rng, k=kind))

    def effect(self, kind, x, y, z, **k):
        s = self
        s.fx.append(dict(k=kind, p=[round(float(c), 2) for c in s.w((x, y, z))], **k))

    def tree(s, kind, x, z, sc=1, y=None, solid=True, ry=None, col=None):
        p = s.w((x, 0, z)); yy = (s.ground(p[0], p[2]) if (y is None and s.ground) else (y or 0))
        t = [kind, round(float(p[0]), 2), round(float(yy), 2), round(float(p[2]), 2), round(sc, 2), round(s.rng.uniform(0, 6.28) if ry is None else ry, 2)]
        if col: t.append(col)
        s.trees.append(t)
        if solid and kind not in ('bush', 'fern', 'reeds', 'hedge', 'bramble', 'flowers', 'far', 'scrub', 'agave', 'yucca', 'bougainvillea', 'birdofparadise', 'iceplant', 'oleander'): s.post(x, z, .35 * sc)

    @contextlib.contextmanager
    def part(s, tag):
        """Geometry built inside this block is shown only while the scene has `tag` switched on.
        It casts no baked shadow and gets no collider."""
        keep = s.g, s.soft; s.g, s.soft = s.parts.setdefault(tag, ({}, {}))
        try: yield s
        finally: s.g, s.soft = keep

    def decal(s, kind, x, y, z, w, h, alpha=1., floor=False):
        """A hand-placed decal (see dress.CELLS): on a wall facing +Z in the current frame, or flat on the floor."""
        s.decals.append((kind, s.w((x, y, z)), nrm(s.R @ V(0, 1, 0) if floor else s.R @ V(0, 0, 1)), w, h, alpha, floor, s.yaw()))

    def gy(s, x, z): return float(s.ground(x, z)) if s.ground else 0.

    # ---- export
    def save(s, ao_dist=1.6, rays=20, bounds=None):
        extra = []
        for e in s.props:
            g = prop_geo(e[0])
            if g is None or len(e) > 6 and 't' in e[6]: continue
            R = rotY(e[4]) * e[5]; extra.append(('p', (g['v'] @ R.T + e[1:4], None, None, None, g['t'])))
        if s.occ.g: extra += list(s.occ.arrays().items())
        import dress
        if BVHTree and not os.environ.get('NOBAKE'): dress.dress(s, extra)
        arrs, bvh, rel = prepare(s, bounds=None if s.indoor else s.meta.get('bounds'))
        bake = None
        nv = sum(len(a[0]) for a in arrs.values()); nt = sum(len(a[4]) for a in arrs.values())
        print(f'{s.name}: {nv} verts {nt} tris {len(arrs)} mats {len(s.props)} props', flush=True)
        vol = None
        if bvh is not None:
            bvh = bvh_of(arrs, extra)
            if s.emit and s.indoor: vol = s.volume(bvh, bounds or s.meta.pop('vb', None))
            bake = {}
            for m, (v, n, uv, c, t) in arrs.items():
                b = np.zeros((len(v), 4)); b[:, 0] = 1
                if m not in NOBAKE:
                    ao = bake_ao(bvh, v, n, rays, ao_dist, None if s.indoor else None, .02)
                    b[:, 0] = .15 + .85 * ao
                if vol is not None:
                    L = vol(v + n * .25); b[:, 1:3] = L * (.35 + .65 * b[:, :1])
                if m in rel: mark(b, rel[m])
                bake[m] = b
        pk = Pack(name=s.name); pk.meta.update(emit_groups(pk, arrs, bake, rel=rel))
        if s.parts:
            pk.meta['parts'] = {}
            for i, (tag, (g, soft)) in enumerate(s.parts.items()):
                pm = Mesh(); pm.g, pm.soft = g, soft
                if not g: continue
                pa, pb, pr = prepare(pm, limit=.06); bk = {}
                for m, (v, n, uv, c, t) in pa.items():
                    b = np.zeros((len(v), 4)); b[:, 0] = 1
                    if pb is not None and m not in NOBAKE: b[:, 0] = .25 + .75 * bake_ao(pb, v, n, 10, 1.0, 0., .01)
                    if vol is not None: b[:, 1:3] = np.maximum(vol(v + n * .25) * (.35 + .65 * b[:, :1]), .004)
                    if m in pr: mark(b, pr[m])
                    else: b[:, 3] = .6
                    bk[m] = b
                pk.meta['parts'][tag] = emit_groups(pk, pa, bk, f'P{i}.', pr)
        if vol is not None:
            pk.meta['vol'] = vol.meta; pk.add('vol', vol.data, 'u1')
        if s.clutter is not None: pk.add('bits', s.clutter, 'f4')
        pk.meta.update(props=s.props, lights=s.lights, fx=s.fx, trees=s.trees, **s.meta)
        if hasattr(s, 'hf'):
            pk.meta['hf'] = s.hf_meta; pk.add('hf', s.hf, 'i2'); pk.add('splat', s.splat, 'u1')
        pk.save(f'{GAME}/assets/sets/{s.name}.bin')
        lay = dict(a=s.anchors, c=s.cols, f=s.floors, b=s.meta.get('bounds'), **({'w': [[*w['r'], w['y']] for w in s.water]} if getattr(s, 'water', None) else {}), **({'h': s.meta['H']} if 'H' in s.meta else {}), **({'p': s.paths} if s.paths else {}), **({'z': s.zones} if s.zones else {}))
        if s.indoor: lay['in'] = 1
        if hasattr(s, 'hf'): lay['hf'] = s.coarse()
        if s.extra: lay['x'] = s.extra
        os.makedirs(f'{GAME}/js/sets', exist_ok=True)
        with open(f'{GAME}/js/sets/{s.name}.js', 'w') as f:
            f.write(f'// Generated by tests/big-lebowski/art/build_sets.py: anchors, colliders, floors and ground of {s.name}.\nexport default ' + json.dumps(lay, separators=(',', ':')) + ';\n')

    def volume(s, bvh, bounds):
        """Irradiance volume for the two baked channels, with one diffuse bounce."""
        allv = np.concatenate([e[0] for L in s.g.values() for e in L])
        lo, hi = (np.array(bounds[0], float), np.array(bounds[1], float)) if bounds else (allv.min(0), allv.max(0))
        size = hi - lo; cell = max(.4, (np.prod(size) / 9000) ** (1 / 3))
        N = np.maximum(2, np.ceil(size / cell).astype(int) + 1); step = size / (N - 1)
        G = np.stack(np.meshgrid(*[lo[i] + np.arange(N[i]) * step[i] for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        D = np.zeros((len(G), 2)); rc = bvh.ray_cast
        jit = np.array([[0, 0, 0], [.3, .2, .1], [-.3, .1, -.2], [.1, -.2, .3], [-.1, .3, -.3]]) * .6
        for p, pw, rng, ch in s.emit:
            d = G - p; dist = np.linalg.norm(d, axis=1); idx = np.where(dist < rng)[0]
            for i in idx:
                L = dist[i]; att = pw * (1 - (L / rng) ** 2) ** 2 / (1 + L * L * .35)
                if att < .004: continue
                vis = 0
                for j in jit[:3]:
                    q = p + j; dd = G[i] - q; l = np.linalg.norm(dd)
                    if l < .05 or rc(Vector(q), Vector(dd / l), l - .05)[0] is None: vis += 1
                D[i, ch] += att * vis / 3
        D = D.reshape(*N, 2)
        # cheap bounce: blur and add back
        def blur(a, k=3):
            for _ in range(k):
                for ax in range(3):
                    p = np.pad(a, [(1, 1) if i == ax else (0, 0) for i in range(4)], mode='edge')
                    sl = lambda o: tuple(slice(o, o + a.shape[i]) if i == ax else slice(None) for i in range(4))
                    a = (p[sl(0)] + 2 * p[sl(1)] + p[sl(2)]) / 4
            return a
        E = blur(D, 1) * .7 + blur(D, 6) * .9
        scale = max(np.percentile(E, 99.5), 1e-3); E = np.clip(E / scale, 0, 1)

        def sample(P):
            q = np.clip((P - lo) / step, 0, N - 1.001); i = q.astype(int); f = q - i; out = 0
            for dx in (0, 1):
                for dy in (0, 1):
                    for dz in (0, 1):
                        w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                        out = out + E[i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz] * w[:, None]
            return out
        sample.meta = dict(lo=[round(float(x), 3) for x in lo], size=[round(float(x), 3) for x in size], n=[int(x) for x in N])
        sample.data = np.round(E.transpose(2, 1, 0, 3) * 255)  # x fastest
        return sample


# ---------------------------------------------------------------- terrain
def vnoise(x, z, seed=0):
    x = np.asarray(x, float); z = np.asarray(z, float); xi, zi = np.floor(x), np.floor(z); fx, fz = x - xi, z - zi
    def h(a, b):
        n = np.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453; return n - np.floor(n)
    u, v = fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)
    return (h(xi, zi) * (1 - u) + h(xi + 1, zi) * u) * (1 - v) + (h(xi, zi + 1) * (1 - u) + h(xi + 1, zi + 1) * u) * v


def fbm(x, z, f=.02, o=4, seed=0):
    t, a, s = 0, 1, 0
    for i in range(o): t = t + a * vnoise(np.asarray(x) * f, np.asarray(z) * f, seed + i); s += a; a *= .5; f *= 2.03
    return t / s


def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def pdist(x, z, pts):
    """Distance from points to a polyline."""
    x = np.asarray(x, float); z = np.asarray(z, float); d = np.full(np.broadcast(x, z).shape, 1e9)
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        ex, ez = bx - ax, bz - az; t = np.clip(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez + 1e-9), 0, 1)
        d = np.minimum(d, np.hypot(x - ax - ex * t, z - az - ez * t))
    return d


class Land(Set):
    def __init__(s, name, size=200, n=129, layers=('grass', 'path', 'leaves', 'mud'), seed=1, cx=0, cz=0):
        super().__init__(name, seed, False); s.least = (.07, .15, .6); s.chamfer = .01; s.size, s.n, s.cx, s.cz = size, n, cx, cz; s.layers = list(layers)
        ax = np.linspace(-size / 2, size / 2, n); s.X, s.Z = np.meshgrid(ax + cx, ax + cz)
        s.Hm = np.zeros((n, n)); s.S = np.zeros((n, n, 4)); s.S[..., 0] = 1; s.water = []

    def shape(s, f): s.Hm = np.broadcast_to(f(s.X, s.Z), s.Hm.shape).astype(float).copy(); s.ground = s.h; return s

    def h(s, x, z):
        fx = min(max((x - s.cx + s.size / 2) / s.size * (s.n - 1), 0), s.n - 1.001); fz = min(max((z - s.cz + s.size / 2) / s.size * (s.n - 1), 0), s.n - 1.001)
        i, j = int(fx), int(fz); u, v = fx - i, fz - j; H = s.Hm
        return float((H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v)

    def flatten(s, x, z, r, y=None, soft=6, rect=None):
        y = s.h(x, z) if y is None else y
        d = np.hypot(np.maximum(abs(s.X - x) - rect[0], 0), np.maximum(abs(s.Z - z) - rect[1], 0)) if rect else np.maximum(np.hypot(s.X - x, s.Z - z) - r, 0)
        k = 1 - sstep(0, soft, d); s.Hm = s.Hm * (1 - k) + y * k; return y

    def paint(s, layer, mask):
        i = s.layers.index(layer) if isinstance(layer, str) else layer; k = np.clip(mask, 0, 1)[..., None]
        s.S *= 1 - k; s.S[..., i] += k[..., 0]

    def track(s, pts, w=2., layer=1, smooth=True, flat=0, name=None):
        P = spline(pts, 6) if smooth and len(pts) > 2 else np.asarray(pts, float)
        d = pdist(s.X, s.Z, P); nz = (fbm(s.X, s.Z, .3, 2, 5) - .5) * w * .6
        s.paint(layer, (1 - sstep(w * .4, w * .5 + 1.2, d + nz)) * (.85 if w < 2 else 1))
        if flat:
            B = s.Hm.copy()
            for _ in range(6): B[1:-1, 1:-1] = (B[:-2, 1:-1] + B[2:, 1:-1] + B[1:-1, :-2] + B[1:-1, 2:] + B[1:-1, 1:-1]) / 5
            k = (1 - sstep(w, w + 4, d)) * flat; s.Hm = s.Hm * (1 - k) + B * k
        if name: s.paths[name] = [[round(float(a), 1), round(float(b), 1)] for a, b in list(P[::3]) + [P[-1]]]
        return P

    def ribbon(s, P, w, mat='road', lift=.04, tint=None):
        P = np.asarray(P, float); seg = []
        for a, b in zip(P, P[1:]):
            k = max(1, int(np.linalg.norm(b - a) / 2)); seg += [a + (b - a) * i / k for i in range(k)]
        P = np.array(seg + [P[-1]]); T = nrm(np.gradient(P, axis=0)); N = np.c_[-T[:, 1], T[:, 0]]
        G = [[(p[0] + n[0] * o, s.h(p[0] + n[0] * o, p[1] + n[1] * o) + lift, p[1] + n[1] * o) for o in np.linspace(-w / 2, w / 2, 5)] for p, n in zip(P, N)]
        s.m(mat, tint); s.sheet(G, (0, 1, 0))

    def scatter(s, kind, n, area, ok=None, sc=(.8, 1.2), mind=3, solid=True):
        x0, z0, x1, z1 = area; placed = 0; tries = 0; pts = [(t[1], t[3]) for t in s.trees]
        while placed < n and tries < n * 30:
            tries += 1; x, z = s.rng.uniform(x0, x1), s.rng.uniform(z0, z1)
            if ok and not ok(x, z): continue
            if mind and any((x - a) ** 2 + (z - b) ** 2 < mind * mind for a, b in pts): continue
            s.tree(kind, x, z, s.rng.uniform(*sc), solid=solid); pts.append((x, z)); placed += 1

    def layer_at(s, x, z, i):
        fx = int(min(max((x - s.cx + s.size / 2) / s.size * (s.n - 1), 0), s.n - 1)); fz = int(min(max((z - s.cz + s.size / 2) / s.size * (s.n - 1), 0), s.n - 1))
        return s.S[fz, fx, s.layers.index(i) if isinstance(i, str) else i]

    def on(s, x, z, ry=0, dy=0): return s.at(x, s.h(x, z) + dy, z, ry=ry)

    def put(s, name, x, z, ry=0, sc=1, dy=0, **k): s.prop(name, x, s.h(x, z) + dy, z, ry, sc, **k)

    def mark(s, name, x, z, ry=0, y=None): s.anchor(name, x, z, ry, s.h(x, z) if y is None else y)

    def coarse(s):
        import base64
        st = max(1, (s.n - 1) // 64); H = s.hf[::st, ::st]
        return dict(x=s.cx - s.size / 2, z=s.cz - s.size / 2, size=s.size, n=H.shape[0], d=base64.b64encode(H.astype('<i2').tobytes()).decode())

    def save(s, **k):
        s.hf = np.round(s.Hm * 100).astype(np.int16)
        b = s.meta['bounds']
        s.cols = [c for c in s.cols if b[0] - 5 - max(c[3], c[4]) < c[1] < b[2] + 5 + max(c[3], c[4]) and b[1] - 5 - max(c[3], c[4]) < c[2] < b[3] + 5 + max(c[3], c[4])]
        # ground occlusion from trees and buildings
        ao = np.ones_like(s.Hm)
        for t in s.trees:
            if t[0] in ('fern', 'reeds', 'flowers', 'far', 'agave', 'yucca', 'birdofparadise', 'iceplant'): continue
            r = (1.5 if t[0] in ('bush', 'hedge', 'bramble', 'scrub', 'bougainvillea', 'oleander', 'palm', 'fanpalm') else 4) * t[4]; d = np.hypot(s.X - t[1], s.Z - t[3]); ao *= 1 - .35 * np.exp(-(d / r) ** 2)
        for c in s.cols:
            if c[0] == 0 and c[6] > 2.5:
                ca, sa = math.cos(c[5]), math.sin(c[5]); dx, dz = s.X - c[1], s.Z - c[2]
                lx, lz = dx * ca - dz * sa, dx * sa + dz * ca
                d = np.hypot(np.maximum(abs(lx) - c[3], 0), np.maximum(abs(lz) - c[4], 0)); ao *= 1 - .45 * np.exp(-d / 2.5)
        S = s.S / np.maximum(s.S.sum(-1, keepdims=True), 1e-6)
        s.splat = np.round(np.concatenate([S[..., 1:], ao[..., None]], -1) * 255).astype(np.uint8)
        s.hf_meta = dict(x=s.cx - s.size / 2, z=s.cz - s.size / 2, size=s.size, n=s.n, layers=s.layers)
        s.meta['water'] = s.water
        if not s.g: s.m('matte'); s.tri((0, -50, 0), (1, -50, 0), (0, -50, 1))
        k.setdefault('ao_dist', 2.5); k.setdefault('rays', 12)
        super().save(**k)
