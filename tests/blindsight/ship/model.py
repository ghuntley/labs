# Surfaces, the builder that collects geometry, and the registry of reusable modules.
import math, random, contextlib, functools
import numpy as np
from common import hexc, lin, lightc
from shape3 import *
import shape3 as geo

# Tiling surface layers, in the order they are shipped. name: metres per tile.
LAYERS = [('plain', 1.0), ('paint', 1.2), ('plastic', 0.6), ('brushed', 0.8), ('scuffed', 1.2), ('rubber', 0.5), ('fabric', 0.5), ('webbing', 0.12),
          ('quilt', 0.8), ('leather', 0.5), ('foil', 0.8), ('carbon', 0.25), ('deck', 2.0), ('grate', 0.8), ('louver', 0.6), ('perf', 0.4),
          ('plating', 2.4), ('greeble', 1.6), ('ribbed', 0.5), ('braid', 0.2), ('tread', 0.6), ('clean', 2.4), ('ripstop', 1.0), ('worn', 1.0),
          ('frost', 1.0), ('mesh', 0.3), ('cast', 1.0), ('velcro', 0.3), ('hazard', 0.5), ('knurl', 0.1), ('cells', 0.6), ('wrap', 0.6)]
NPROC = len(LAYERS)
PHOTO = ['p_works', 'p_panel', 'p_avion', 'p_bags', 'p_deck', 'p_heavy', 'p_life', 'p_lab', 'p_pad', 'p_hull', 'p_grow', 'p_foil', 'p_ctrl', 'p_case', 'p_cryo', 'p_food', 'p_cloth', 'p_lock', 'p_cab', 'p_steel']
LAYERS += [(n, {'p_deck': 2.0, 'p_hull': 2.4, 'p_panel': 2.4, 'p_pad': 1.6, 'p_foil': 1.2, 'p_cloth': 1.6, 'p_steel': 1.0}.get(n, 1.8)) for n in PHOTO]
LIDX = {n: i for i, (n, _) in enumerate(LAYERS)}
LSIZE = dict(LAYERS)

# Shading modes carried in the top bits of the layer byte.
STD, EMIT, ATLAS, SOFT = 0, 1, 2, 3
# Draw classes.
OPAQUE, DECAL, GLASS, CUT, HIDE = 'o', 'd', 'g', 'c', 'h'
# Light channels. A light and the lamp that shows it share a channel; each look sets every channel's colour and level.
CH = ['fixed', 'key', 'key2', 'warm', 'bio', 'fab', 'hot', 'cryo', 'bridge', 'red', 'emerg', 'fail', 'screen', 'tent', 'guide', 'out', 'aux', 'nerve', 'holo', 'dome', 'side', 'face']
CHI = {c: i for i, c in enumerate(CH)}
FIXED = 'fixed'


class Mat:
    __slots__ = ('layer', 'c', 'r', 'm', 'w', 'mode', 'cls', 'e', 'g', 'anim', 's', 'cast', 'alb', 'key', 'rect', 'a')
    def __init__(s, layer='paint', c='#b0b0b0', r=0.5, m=0.0, w=0.3, mode=STD, cls=OPAQUE, e=0.0, g=FIXED, anim=0, s_=1.0, cast=True, rect=None, a=1.0):
        s.layer, s.c, s.r, s.m, s.w, s.mode, s.cls, s.e, s.g, s.anim, s.s, s.cast, s.rect, s.a = layer, hexc(c), r, m, w, mode, cls, e, g, anim, s_, cast, rect, a
        s.alb = lin(s.c)
        s.key = (layer, s.c, r, m, w, mode, cls, e, g, anim, s_, cast, rect, a)
    def but(s, **k):
        d = dict(layer=s.layer, c=s.c, r=s.r, m=s.m, w=s.w, mode=s.mode, cls=s.cls, e=s.e, g=s.g, anim=s.anim, s_=s.s, cast=s.cast, rect=s.rect, a=s.a); d.update(k); return Mat(**d)
    def __call__(s, c=None, **k):
        if c is not None: k['c'] = c
        return s.but(**k)
    def k(s, f): return s.but(c=tuple(min(1, v * f) for v in s.c))
    def bytes(s):
        """(r,g,b) tint and (layer|mode, rough, metal, wear) as bytes."""
        c = [int(round(v * 255)) for v in s.alb]
        q = lambda v: int(round(min(1, max(0, v)) * 255))
        L = LIDX.get(s.layer, 0) | (s.mode << 6)
        if s.cls in (GLASS, DECAL): return c, [0, q(s.r), q(s.m), q(s.a)]
        if s.mode == EMIT: return c, [L, q(math.log2(1 + s.e) / 6), CHI[s.g], s.anim]
        if s.mode == ATLAS: return c, [CHI[s.g] | (ATLAS << 6), q(math.log2(1 + s.e) / 6), q(s.r), s.anim]
        return c, [L, q(s.r), q(s.m), q(s.w)]


def photo(name, c='#ffffff', r=0.55, m=0.0, k=1.0, w=0.0, **kw):
    """A photographic layer. The shader doubles its tint, so k=1 shows the picture as it is."""
    from common import lin2srgb
    return Mat(name, tuple(lin2srgb(lin(c) * 0.5 * k)), r, m, w, **kw)
def carved(name, **kw): return Mat(name, '#ffffff', 0.5, 0, 0, cls='pbr', **kw)   # drawn by light's pbr family, with carved relief
def fabric(c='#ffffff', k=1.0, w=0.4, **kw): return photo('p_cloth', c, 0.8, 0, k, w, mode=SOFT, **kw)
def paint(c='#b8b6b0', r=0.48, w=0.35, **k): return Mat('paint', c, r, 0.0, w, **k)
def comp(c='#c4c2bc', r=0.42, w=0.2, **k): return Mat('plastic', c, r, 0.0, w, **k)        # moulded composite
def worn(c='#8a8c8c', r=0.55, w=0.6, **k): return Mat('worn', c, r, 0.0, w, **k)
def alloy(c='#b4b6b8', r=0.36, w=0.2, **k): return Mat('brushed', c, r, 1.0, w, **k)
def steel(c='#8e9094', r=0.45, w=0.3, **k): return Mat('scuffed', c, r, 1.0, w, **k)
def dark(c='#3a3c3e', r=0.5, w=0.4, **k): return Mat('scuffed', c, r, 0.6, w, **k)
def chrome(c='#d8dadc', r=0.1, **k): return Mat('plain', c, r, 1.0, 0.0, **k)
def rubber(c='#1e1f20', r=0.75, **k): return Mat('rubber', c, r, 0.0, 0.0, **k)
def gloss(c='#202224', r=0.12, m=0.0, **k): return Mat('plain', c, r, m, 0.0, **k)
def cloth(c='#8a8478', layer='fabric', r=0.85, w=0.3, **k): return Mat(layer, c, r, 0.0, w, mode=SOFT, **k)   # w = translucency
def glow(c='#ffffff', e=4.0, g=FIXED, anim=0, layer='plain', **k): return Mat(layer, c, mode=EMIT, e=e, g=g, anim=anim, w=0, cast=False, **k)
def glass(c='#8090a0', a=0.2, r=0.06, **k): return Mat('plain', c, r, 0.0, cls=GLASS, a=a, cast=False, **k)
def hide(): return Mat('plain', '#404040', cls=HIDE)


# Global detail switch: 0 full, 1 light (phones and distance).
LOD = [0]
def lo(): return LOD[0] > 0
def seg(n, mn=4): return n if not LOD[0] else max(mn, int(round(n * 0.5)))


class Part:
    __slots__ = ('mesh', 'mat', 'lm', 'fine')
    def __init__(s, mesh, mat, lm=0.0, fine=False): s.mesh, s.mat, s.lm, s.fine = mesh, mat, lm, fine


class G:
    """Collects parts, lights and module placements under a transform stack."""
    def __init__(s, seed=1):
        s.parts = []; s.M = np.eye(4); s.rng = random.Random(seed); s.bev = 0.008; s.lm = 0.0; s.fine = False
        s.lights = []; s.insts = []; s.marks = {}; s.zone = ''; s.ch = None
    @contextlib.contextmanager
    def at(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1, m=None):
        old = s.M; s.M = old @ (xf(x, y, z, ry, rx, rz, sc) if m is None else m)
        try: yield s
        finally: s.M = old
    @contextlib.contextmanager
    def mode(s, **k):
        old = {a: getattr(s, a) for a in k}
        for a, v in k.items(): setattr(s, a, v)
        try: yield s
        finally:
            for a, v in old.items(): setattr(s, a, v)
    def w(s, x=0, y=0, z=0):
        return tp(s.M, x) if isinstance(x, (tuple, list, np.ndarray)) else tp(s.M, (x, y, z))
    def wd(s, x=0, y=0, z=0):
        return norm(td(s.M, x if isinstance(x, (tuple, list, np.ndarray)) else (x, y, z)))
    def sc(s): return float(np.linalg.norm(s.M[:3, 0]))

    def add(s, mat, mesh, m=None, lm=None):
        if mesh is None or not len(mesh.I): return s
        if s.fine and LOD[0]: return s
        if s.ch and mat.g == 'key': mat = mat.but(g=s.ch)
        W = s.M if m is None else s.M @ m
        g = mesh.xf(W)
        if mat.mode != ATLAS and mat.rect is None:
            t = LSIZE.get(mat.layer, 1.0) * mat.s
            g.UV = g.UV / t
        elif mat.rect is not None:
            u0, v0, u1, v1 = rect_of(mat.rect); g.UV = np.c_[u0 + g.UV[:, 0] * (u1 - u0), v0 + g.UV[:, 1] * (v1 - v0)]
        s.parts.append(Part(g, mat, s.lm if lm is None else lm, s.fine)); return s

    # boxes
    def box(s, mat, x0, y0, z0, x1, y1, z1, bev=None, seg=1, skip='', sub=0.0, lm=None):
        x0, x1 = min(x0, x1), max(x0, x1); y0, y1 = min(y0, y1), max(y0, y1); z0, z1 = min(z0, z1), max(z0, z1)
        w, h, d = x1 - x0, y1 - y0, z1 - z0
        if min(w, h, d) <= 1e-6: return s
        if bev is None: bev = min(s.bev, min(w, h, d) * 0.2) if min(w, h, d) > 0.012 else 0
        if LOD[0] and bev < 0.02: bev = 0; seg = 1
        if LOD[0]: seg = 1
        if bev <= 0 or sub: g = rbox(w, h, d, bev, seg, skip, sub)
        elif seg == 1 and not skip: g = cbox(w, h, d, bev)
        else: g = rbox(w, h, d, bev, seg, skip)
        c = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
        g = g.copy()
        if bev <= 0: g.UV = boxuv(g.P + c, g.N)
        else: g.UV = g.UV + boxuv(np.tile(c, (len(g.P), 1)), g.N)
        return s.add(mat, g, T(*c), lm)
    def cb(s, mat, x, y, z, w, h, d, bev=None, **k): return s.box(mat, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, bev, **k)
    def cc(s, mat, x, y, z, w, h, d, bev=None, **k): return s.box(mat, x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, bev, **k)
    def beam(s, mat, a, b, w, h=None, bev=None, up=(0, 1, 0)):
        h = w if h is None else h; L = np.linalg.norm(A(b) - A(a))
        with s.at(m=align(a, b, up)): s.cc(mat, 0, 0, L / 2, w, h, L, bev)
        return s

    # flats
    def quad(s, mat, o, u, v, lm=None, **k): return s.add(mat, quad(o, u, v, **k), lm=lm)
    def floor(s, mat, x0, z0, x1, z1, y=0.0, lm=None):
        g = quad((x0, y, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1)); g.UV = np.c_[g.P[:, 0], -g.P[:, 2]]; return s.add(mat, g, lm=lm)
    def ceil(s, mat, x0, z0, x1, z1, y, lm=None):
        g = quad((x0, y, z0), (x1 - x0, 0, 0), (0, 0, z1 - z0)); g.UV = np.c_[g.P[:, 0], g.P[:, 2]]; return s.add(mat, g, lm=lm)
    def panel(s, mat, x, y, z, w, h, ry=0.0, uv=(0, 0, 1, 1), two=False, lm=None):
        g = quad((-w / 2, -h / 2, 0), (w, 0, 0), (0, h, 0), uv=uv)
        M = xf(x, y, z, ry); s.add(mat, g, M, lm)
        if two: s.add(mat, g, M @ Ry(PI), lm)
        return s
    def skin(s, mat, x, y, z, w, h, uv=(0, 0, 1, 1), n=1, ry=0.0):
        """A rectangle facing +z with one photographic tile fitted to it."""
        t = LSIZE.get(mat.layer, 1.0) * mat.s
        return s.add(mat, quad((-w / 2, -h / 2, 0), (w, 0, 0), (0, h, 0), n, n, uv=tuple(v * t for v in uv)), xf(x, y, z, ry))
    def tskin(s, mat, x, y, z, w, d, uv=(0, 0, 1, 1)):
        with s.at(x, y, z, rx=-PI / 2): return s.skin(mat, 0, 0, 0, w, d, uv)
    def pbox(s, mat, body, x, y, z, w, h, d, uv=(0, 0, 1, 1), bev=0.015):
        """A box standing on y with a photographic tile on its front."""
        s.box(body, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, bev=bev)
        return s.skin(mat, x, y + h / 2, z + d / 2 + 0.003, w - 2 * bev, h - 2 * bev, uv)
    def top(s, mat, x, y, z, w, d, ry=0.0, uv=(0, 0, 1, 1)):
        """Horizontal rectangle facing up; the top of the image points to -z."""
        return s.add(mat, quad((-w / 2, 0, d / 2), (w, 0, 0), (0, 0, -d), uv=uv), xf(x, y, z, ry))
    def wallq(s, mat, x0, z0, x1, z1, y0, y1, lm=None):
        g = quad((x0, y0, z0), (x1 - x0, 0, z1 - z0), (0, y1 - y0, 0)); g.UV = g.UV + (x0 + z0, y0); return s.add(mat, g, lm=lm)
    def poly(s, mat, p, y=0.0, holes=(), down=False, lm=None):
        p = A(p); c = cap(np.c_[p[:, 0], -p[:, 1]], y, [np.c_[A(h)[:, 0], -A(h)[:, 1]] for h in holes], down)
        return s.add(mat, c, Rx(-PI / 2), lm)
    def face(s, mat, p, z=0.0, holes=(), lm=None): return s.add(mat, cap(ccw(p), z, holes), lm=lm)

    # round things
    def _ax(s, x, y, z, axis):
        return T(x, y, z) @ {'y': np.eye(4), 'x': Rz(-PI / 2), 'z': Rx(PI / 2), '-y': Rx(PI), '-x': Rz(PI / 2), '-z': Rx(-PI / 2)}[axis]
    def cyl(s, mat, x, y, z, r, h, n=None, r2=None, bev=0.0, axis='y', caps='tb'):
        n = seg(n or int(np.clip(r * 80, 8, 40)), 6)
        if LOD[0] and bev < 0.03: bev = 0
        return s.add(mat, cyl(r, h, n, r2, bev, caps), s._ax(x, y, z, axis))
    def lathe(s, mat, x, y, z, prof, n=24, axis='y', **k): return s.add(mat, lathe(prof, seg(n, 6), **k), s._ax(x, y, z, axis))
    def ball(s, mat, x, y, z, r, n=16, sy=1.0, sc=None):
        M = T(x, y, z)
        if sc: M = M @ Sc(*sc)
        return s.add(mat, sphere(r, seg(n, 6), sy=sy), M)
    def torus(s, mat, x, y, z, R, r, n=24, m=8, axis='y', **k): return s.add(mat, torus(R, r, seg(n, 8), seg(m, 4), **k), s._ax(x, y, z, axis))
    def rod(s, mat, a, b, r, n=None, r2=None, caps=True):
        n = seg(n or (6 if r < 0.015 else 8 if r < 0.05 else 12), 4); return s.add(mat, tube([a, b], r, n, caps and not (LOD[0] and r < 0.03), r2))
    def tube(s, mat, path, r, n=None, **k):
        rr = float(np.max(r)); n = seg(n or (5 if rr < 0.01 else 6 if rr < 0.02 else 8 if rr < 0.06 else 12), 4)
        path = A(path)
        if LOD[0] and len(path) > 8:
            idx = np.unique(np.r_[np.arange(0, len(path), 2), len(path) - 1]); path = path[idx]
            if np.ndim(r): r = A(r)[idx]
        return s.add(mat, tube(path, r, n, **k))
    def pipe(s, mat, pts, r, bend=None, n=None, caps=False):
        return s.tube(mat, fillet(pts, bend or r * 2.5, 2 if LOD[0] else 4, closed=False), r, n, caps=caps)
    def cable(s, mat, a, b, sag=0.3, r=0.01, n=10): return s.tube(mat, catenary(a, b, sag, n), r, 5, caps=False)

    def ext(s, mat, p, d, x=0, y=0, z=0, axis='z', **k):
        if LOD[0] and k.get('bev', 0) < 0.02: k['bev'] = 0
        g = extrude(p, d, **k)
        R = {'z': np.eye(4), 'y': Rx(-PI / 2), 'x': Ry(PI / 2)}[axis]
        return s.add(mat, g, T(x, y, z) @ R)
    def slab(s, mat, p, h, y0=0.0, **k): return s.add(mat, slab(p, h, y0, **k))
    def sweep(s, mat, prof, path, **k): return s.add(mat, sweep(prof, path, **k))
    def grid(s, mat, P, lm=None, **k): return s.add(mat, grid(P, **k), lm=lm)
    def soft(s, mat, x, y, z, w, h, d, e=0.3, n=16, m=10, e2=None):
        return s.add(mat, superellipsoid(w, h, d, e, e2, seg(n, 8), seg(m, 6)), T(x, y, z))
    def cushion(s, mat, x, y, z, w, h, d, puff=0.3, n=4, r=None):
        if LOD[0]: return s.cb(mat, x, y, z, w, h, d, bev=min(h * 0.4, 0.04))
        return s.add(mat, cushion(w, h, d, puff, n, r), T(x, y, z))
    def strap(s, mat, path, w=0.04, t=0.004, up=(0, 1, 0)):
        """Flat webbing along a path; `up` is the face normal."""
        prof = [(-w / 2, -t / 2), (w / 2, -t / 2), (w / 2, t / 2), (-w / 2, t / 2)]
        return s.add(mat, sweep(prof, path, closed=True, up=up, caps=False))

    # lights. i is irradiance at one metre (point, spot, tube) or radiance (area).
    def light(s, kind, p, i, g='key', c=None, **k):
        if s.ch and g == 'key': g = s.ch
        L = dict(kind=kind, p=s.w(p), i=float(i), g=g, c=c, zone=s.zone, **k)
        if 'd' in k and k['d'] is not None: L['d'] = s.wd(k['d'])
        if 'to' in k: L['to'] = s.w(k['to'])
        for a in ('u', 'v'):
            if a in k: L[a] = td(s.M, k[a])
        s.lights.append(L); return L
    def point(s, p, i=5, g='key', rng=None, rad=0.08, **k): return s.light('point', p, i, g, rng=rng, rad=rad, **k)
    def spot(s, p, d, i=10, g='key', cone=70, rng=None, rad=0.08, inner=0.5, **k): return s.light('spot', p, i, g, d=d, cone=cone, rng=rng, rad=rad, inner=inner, **k)
    def aim(s, p, t, i=10, g='key', **k): return s.spot(p, A(t) - A(p), i, g, **k)
    def bar(s, a, b, i=4, g='key', rng=None, rad=0.04, d=None, soft=0.7, **k): return s.light('tube', a, i, g, to=b, rng=rng, rad=rad, d=d, soft=soft, **k)
    def area(s, p, u, v, i=4, g='key', rng=None, d=None, **k): return s.light('area', p, i, g, u=u, v=v, rng=rng, d=d, **k)

    def put(s, name, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1, m=None, **k):
        M = s.M @ (xf(x, y, z, ry, rx, rz, sc) if m is None else m)
        mod = module(name)
        if s.ch: k.setdefault('lg', s.ch)
        s.insts.append(dict(name=name, M=M, zone=s.zone, **k))
        for L in mod.lights:
            L = dict(L); L['p'] = tp(M, L['p']); L['zone'] = s.zone
            if L.get('d') is not None: L['d'] = norm(td(M, L['d']))
            if 'to' in L: L['to'] = tp(M, L['to'])
            for a in ('u', 'v'):
                if a in L: L[a] = td(M, L[a])
            if s.ch and L['g'] == 'key': L['g'] = s.ch
            if 'lg' in k: L['g'] = k['lg']
            if 'lk' in k: L['i'] = L['i'] * k['lk']
            if L['i'] > 0: s.lights.append(L)
        return s
    def merge(s, o, m=None):
        W = s.M if m is None else s.M @ m
        for p in o.parts: s.parts.append(Part(p.mesh.xf(W), p.mat, p.lm or s.lm, p.fine or s.fine))
        return s
    def tris(s): return sum(len(p.mesh.I) for p in s.parts)


def rect_of(name):
    import atlas
    return atlas.rect(name)


# ------------------------------------------------------------------ modules
REG = {}; _built = {}
def mod(name=None, **meta):
    def w(f):
        REG[name or f.__name__] = (f, meta); return f
    return w
def family(name, f, *a, **meta):
    REG[name] = ((lambda g, f=f, a=a: f(g, *a)), meta)

def module(name, lod=0):
    k = (name, lod)
    if k in _built: return _built[k]
    f, meta = REG[name]
    old = LOD[0]; LOD[0] = lod
    try:
        g = G(sum(map(ord, name))); g.meta = meta; g.name = name
        f(g)
    finally: LOD[0] = old
    # nested placements are flattened into the module
    for I in g.insts:
        sub = module(I['name'], lod); g.parts += [Part(p.mesh.xf(I['M']), p.mat, 0, p.fine) for p in sub.parts]
    g.insts = []
    _built[k] = g
    return g
