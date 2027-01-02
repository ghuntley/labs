"""Batched modelling kit for act 1 sets. Runs inside Blender.

All coordinates are game space (Y up, metres). Geometry is accumulated per group and material,
then written as one object per group with box-projected metre UVs.
"""
import bpy, bmesh, math, os, sys, json, random, subprocess
from contextlib import contextmanager
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../tools'))
import mxb

OUT = 'assets/awakening/'
CACHE = os.path.join(HERE, '.cache')
os.makedirs(CACHE, exist_ok=True)
PI = math.pi


def layout(name):
    """Load a set definition from acts/awakening/sets/<name>.js as a dict."""
    src = os.path.join(mxb.GAME, 'acts/awakening/sets', name + '.js')
    js = f"import('{src}').then(m=>console.log(JSON.stringify(m)))"
    return json.loads(subprocess.check_output(['node', '--input-type=module', '-e', js]))


# ------------------------------------------------------------------ materials
_mats = {}


def _extras(kw):
    """Structured extras (finish, pom) travel as JSON text."""
    return {k: (json.dumps(v) if isinstance(v, (dict, list)) or (k in ('pom', 'finish') and isinstance(v, bool)) else v) for k, v in kw.items()}


def L(mid, tag=None, **kw):
    """Library material key. finish=dict(kind, imperfect, weather, wear, sss) and pom=depth tune the shared surface finish."""
    key = f'lib_{mid}' + (f'__{tag}' if tag else '')
    if key not in _mats:
        _mats[key] = ('lib', mid, tag, _extras(kw))
    return key


def M(name, color='#808080', rough=0.5, metal=0.0, emit=None, k=1.0, alpha=1.0, tex=None, double=False, tile=0, **kw):
    """Unique material key. tex = path to an image used as base colour (and emission when emit == 'tex')."""
    if name not in _mats:
        _mats[name] = ('mat', dict(tile=tile, color=color, rough=rough, metal=metal, emit=emit, k=k, alpha=alpha, tex=tex, double=double, kw=_extras(kw)))
    return name


TILE = dict(damask=1.6, paint=1.0, panelling=1.0, cloth=0.8, velvet=0.8, checker=1.0)


def SURF(name, surf, color='#ffffff', tile=None, double=False, **kw):
    """One of act 1's own PBR surfaces (surfaces.py). The maps are bound at load by view/surfaces.js.
    kw: finish=dict(...), bump=normal strength, relief=depth in metres or False, gloss=roughness multiplier,
    glow=light shining through from inside, in the material's own colour."""
    if 'relief' in kw and isinstance(kw['relief'], bool): kw['relief'] = json.dumps(kw['relief'])
    return M(name, color, 0.8, tile=TILE.get(surf, 0) if tile is None else tile, double=double, surf=surf, **kw)


def _glows(key):
    d = _mats[key]
    if d[0] == 'lib': return d[1] in ('emissive', 'screen', 'glass', 'glass_dirty', 'mirror', 'water', 'puddle', 'window') or d[1].startswith('facade')
    return bool(d[1]['emit']) or d[1]['alpha'] != 1.0 or d[1]['kw'].get('surf') == 'decals'


def E(name, color, k=3.0):
    return M('glow_' + name, color='#000000', emit=color, k=k, rough=1)


def _material(key):
    d = _mats[key]
    if d[0] == 'lib':
        return mxb.lib(d[1], d[2], **d[3])
    p = d[1]
    m = bpy.data.materials.get(key)
    if m:
        return m
    emit = p['emit'] if p['emit'] not in (None, 'tex') else None
    m = mxb.mat(key, p['color'], p['rough'], p['metal'], emit, p['k'], 1.0 if p['alpha'] == 'tex' else p['alpha'], **p['kw'])
    nt = m.node_tree
    b = nt.nodes.get('Principled BSDF')
    if p['tex']:
        img = bpy.data.images.load(p['tex'], check_existing=True)
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
        if p['emit'] == 'tex':
            nt.links.new(t.outputs['Color'], b.inputs['Emission Color'])
            b.inputs['Emission Strength'].default_value = p['k']
            b.inputs['Base Color'].default_value = (0.02, 0.02, 0.02, 1)
        elif p['color'] != '#808080':
            mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
            nt.links.new(t.outputs['Color'], mx.inputs[6]); mx.inputs[7].default_value = (*mxb._hex(p['color']), 1)
            nt.links.new(mx.outputs[2], b.inputs['Base Color'])
        else:
            nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if p['alpha'] == 'tex':
            nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    if p['double']:
        m.use_backface_culling = False
    return m


# ------------------------------------------------------------------ builder
class Group:
    def __init__(s, name, origin, props):
        s.name, s.origin, s.props = name, Vector(origin), props
        s.v, s.f, s.fm, s.fs, s.uv, s.n = [], [], [], [], [], []
        s.mats = []
        s.parent = None


class B:
    def __init__(s, seed=1, micro=0.0, near=None, least=0.03, most=8.0):
        """micro: width in metres of the bevel given to every plain box. near: [(x0, y0, z0, x1, y1, z1)] limits
        automatic bevels on static geometry to where cameras go. least, most: size range of boxes that get one."""
        mxb.reset(); _mats.clear()
        s.groups = {}
        s.g = s._grp('static', (0, 0, 0), {})
        s.T = Matrix.Identity(4)
        s.r = random.Random(seed)
        s.lod = 1.0
        s.minbev = 0.03 if micro else 0.06  # thinner pieces skip their chamfer
        s.micro, s.near, s.least, s.most = micro, near, least, most
        s.bevels = 0

    def _grp(s, name, origin, props):
        if name not in s.groups:
            s.groups[name] = Group(name, origin, props)
        return s.groups[name]

    @contextmanager
    def group(s, name, origin=(0, 0, 0), parent=None, **props):
        prev, pT = s.g, s.T
        s.g = s._grp(name, origin, props); s.g.parent = parent
        s.T = Matrix.Translation(origin)
        try:
            yield s
        finally:
            s.g, s.T = prev, pT

    @contextmanager
    def at(s, x=0, y=0, z=0, yaw=0, rx=0, rz=0, sc=1):
        prev = s.T
        m = Matrix.Translation((x, y, z)) @ Euler((rx, yaw, rz), 'ZXY').to_matrix().to_4x4()
        if sc != 1:
            sc = sc if isinstance(sc, (tuple, list)) else (sc, sc, sc)
            m = m @ Matrix.Diagonal((*sc, 1))
        s.T = prev @ m
        try:
            yield s
        finally:
            s.T = prev

    def rnd(s, a=0, b=1):
        return s.r.uniform(a, b)

    @contextmanager
    def extra(s, tier=2, name=None):
        """Visual-only dressing, left out below `tier` (1 low, 2 medium, 3 high). Casts no shadow."""
        keep = s.T; host = s.g
        nm = name or f'{host.name}_dress{tier}'
        with s.group(nm, tuple(host.origin), parent=host.name, mx_detail=tier, noshadow=1, nogi=1):
            s.T = keep
            yield s

    @contextmanager
    def rich(s, name=None):
        """Detailed stand-in drawn on desktop `high` and up. Pair it with cheap() holding the cheap version."""
        keep = s.T; host = s.g
        with s.group(name or f'{host.name}_rich', tuple(host.origin), parent=host.name, mx_detail=3, awk_rich=1, nogi=1):
            s.T = keep
            yield s

    @contextmanager
    def cheap(s, name=None):
        """The cheap version of what rich() holds, drawn on phones and below `high`."""
        keep = s.T; host = s.g
        with s.group(name or f'{host.name}_cheap', tuple(host.origin), parent=host.name, awk_cheap=1):
            s.T = keep
            yield s

    @contextmanager
    def plain(s, micro=0.0):
        """Change the automatic bevel inside a block (0 turns it off)."""
        keep, s.micro = s.micro, micro
        try: yield s
        finally: s.micro = keep

    def add(s, mat, verts, faces, smooth=False, uvs=None, nrm=None):
        """uvs: per-vertex (u, v) list, or None for box projection. nrm: per-vertex normals."""
        g = s.g
        if mat not in g.mats:
            g.mats.append(mat)
        mi = g.mats.index(mat); o = len(g.v); T = s.T; org = g.origin
        R3 = T.to_3x3() if nrm else None
        for i, v in enumerate(verts):
            g.v.append((T @ Vector(v)) - org)
            g.uv.append(uvs[i] if uvs else None)
            g.n.append((R3 @ Vector(nrm[i])).normalized() if nrm else None)
        flip = T.determinant() < 0
        for f in faces:
            g.f.append(tuple(o + i for i in (reversed(f) if flip else f)))
            g.fm.append(mi); g.fs.append(smooth)

    # ---------------------------------------------------------- primitives
    def box(s, mat, x, y, z, sx, sy, sz, bev=0.0, yaw=0.0, skip=''):
        """Centred box. bev chamfers every edge; a negative bev opts out of automatic bevels. skip: faces to omit from 'xXyYzZ' (unbevelled only)."""
        if yaw:
            with s.at(x, y, z, yaw):
                return s.box(mat, 0, 0, 0, sx, sy, sz, bev, 0, skip)
        hx, hy, hz = sx / 2, sy / 2, sz / 2
        lo, mid, hi = sorted((sx, sy, sz))
        if bev < 0: bev = 0  # never bevelled
        elif bev > 0 and mid < s.minbev: bev = 0
        elif bev == 0 and s.micro and not skip and mid >= s.least and lo >= s.micro * 1.5 and hi <= s.most and not _glows(mat) and s._near(x, y, z):
            bev = min(s.micro, lo * 0.25); s.bevels += 1
        if 0 < bev <= 0.03 and hi > mid * 4:  # battens, legs and rails: only the long edges catch light
            V, F, N = _bar(hx, hy, hz, min(bev, lo * 0.4), (sx, sy, sz).index(hi))
            return s.add(mat, [(x + a, y + c, z + d) for a, c, d in V], F, True, nrm=N)
        if bev <= 0:
            V = [(x + a * hx, y + b * hy, z + c * hz) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
            F = {'x': (0, 1, 3, 2), 'X': (4, 6, 7, 5), 'y': (0, 4, 5, 1), 'Y': (2, 3, 7, 6), 'z': (0, 2, 6, 4), 'Z': (1, 5, 7, 3)}
            return s.add(mat, V, [f for k, f in F.items() if k not in skip])
        b = min(bev, hx * 0.9, hy * 0.9, hz * 0.9)
        V, F = _chamfer(hx, hy, hz, b)
        P = [(x + a, y + c, z + d) for a, c, d in V]
        # Each corner keeps the normal of its face, so the narrow strip between shades like a rounded edge.
        if b <= 0.03: s.add(mat, P, F, True, nrm=_CHN)
        else: s.add(mat, P, F)

    def _near(s, x, y, z):
        if not s.near or s.g.name != 'static': return True
        p = s.T @ Vector((x, y, z))
        return any(a <= p.x <= d and b <= p.y <= e and c <= p.z <= f for a, b, c, d, e, f in s.near)

    def bx(s, mat, x0, y0, z0, x1, y1, z1, bev=0.0, skip=''):
        s.box(mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), bev, 0, skip)

    def on(s, mat, x, y, z, sx, sy, sz, bev=0.0, yaw=0.0, skip=''):
        """Box standing on y."""
        s.box(mat, x, y + sy / 2, z, sx, sy, sz, bev, yaw, skip)

    def rbox(s, mat, x, y, z, sx, sy, sz, r=0.05, n=3, bulge=0.0):
        """Smooth rounded box (cushions, casings)."""
        V, F = _round(sx / 2, sy / 2, sz / 2, min(r, sx / 2, sy / 2, sz / 2), n, bulge)
        s.add(mat, [(x + a, y + b, z + c) for a, b, c in V], F, True)

    def lathe(s, mat, prof, x=0, y=0, z=0, n=16, smooth=True, a0=0, a1=2 * PI, caps=False):
        """Revolve [(r, y), ...] bottom to top around Y."""
        n = max(4, int(n * s.lod)) if n > 8 else n
        full = abs(a1 - a0 - 2 * PI) < 1e-6
        m = n if full else n + 1
        V = []
        for r, h in prof:
            for i in range(m):
                a = a0 + (a1 - a0) * i / n
                V.append((x + r * math.cos(a), y + h, z + r * math.sin(a)))
        F = []
        for j in range(len(prof) - 1):
            for i in range(n):
                i2 = (i + 1) % m
                F.append((j * m + i, (j + 1) * m + i, (j + 1) * m + i2, j * m + i2))
        if caps and full:
            if prof[0][0] > 0: F.append(tuple(range(m)))
            if prof[-1][0] > 0: F.append(tuple(reversed(range((len(prof) - 1) * m, len(prof) * m))))
        s.add(mat, V, F, smooth)

    def cyl(s, mat, x, y, z, r, h, n=12, r2=None, caps=True):
        r2 = r if r2 is None else r2
        if s.micro and caps and n >= 10 and min(r, r2) >= max(0.06, s.least) and h >= 0.03 and h <= s.most and not _glows(mat) and s._near(x, y, z):
            e = min(s.micro, h * 0.25, min(r, r2) * 0.25)
            s.lathe(mat, [(r, 0), (r2, h - e), (r2 - e, h)], x, y, z, n)
            r2 = r2 - e
        else: s.lathe(mat, [(r, 0), (r2, h)], x, y, z, n)
        if caps:
            n2 = max(4, int(n * s.lod)) if n > 8 else n
            ring = lambda rr, hh: [(x + rr * math.cos(2 * PI * i / n2), y + hh, z + rr * math.sin(2 * PI * i / n2)) for i in range(n2)]
            if r > 0: s.add(mat, ring(r, 0), [tuple(range(n2))])
            if r2 > 0: s.add(mat, ring(r2, h), [tuple(reversed(range(n2)))])

    def ball(s, mat, x, y, z, r, n=10, sy=1.0, sz=1.0):
        k = max(3, n // 2)
        prof = [(r * math.sin(PI * i / k) + 1e-4, -r * math.cos(PI * i / k) * sy) for i in range(k + 1)]
        if sz != 1:
            with s.at(x, y, z, sc=(1, 1, sz)):
                s.lathe(mat, prof, 0, 0, 0, n)
        else:
            s.lathe(mat, prof, x, y, z, n)

    def rod(s, mat, a, b, r, n=6, caps=False, r2=None):
        s.tube(mat, [a, b], r, n, caps, r2)

    def tube(s, mat, pts, r, n=6, caps=False, r2=None, smooth=True):
        P = [Vector(p) for p in pts]
        if len(P) < 2: return
        V, F = [], []
        t0 = (P[1] - P[0]).normalized()
        up = Vector((0, 1, 0)) if abs(t0.y) < 0.9 else Vector((1, 0, 0))
        nrm = t0.cross(up).normalized()
        for j, p in enumerate(P):
            t = (P[min(j + 1, len(P) - 1)] - P[max(j - 1, 0)]).normalized()
            nrm = (nrm - t * nrm.dot(t))
            if nrm.length < 1e-5: nrm = t.orthogonal()
            nrm.normalize(); bi = t.cross(nrm)
            rr = r if r2 is None else r + (r2 - r) * j / (len(P) - 1)
            if callable(r): rr = r(j / (len(P) - 1))
            for i in range(n):
                a = 2 * PI * i / n
                V.append(tuple(p + (nrm * math.cos(a) + bi * math.sin(a)) * rr))
        for j in range(len(P) - 1):
            for i in range(n):
                i2 = (i + 1) % n
                F.append((j * n + i, j * n + i2, (j + 1) * n + i2, (j + 1) * n + i))
        if caps:
            F.append(tuple(reversed(range(n)))); F.append(tuple(range((len(P) - 1) * n, len(P) * n)))
        s.add(mat, V, F, smooth)

    def cable(s, mat, a, b, sag=0.3, r=0.008, n=8, k=4, wob=0.0):
        a, b = Vector(a), Vector(b); ph = s.rnd(0, 6)
        pts = []
        for i in range(n + 1):
            u = i / n; p = a.lerp(b, u); p.y -= sag * 4 * u * (1 - u)
            if wob: p.x += math.sin(u * 9 + ph) * wob * math.sin(u * PI); p.z += math.cos(u * 7 + ph) * wob * math.sin(u * PI)
            pts.append(p)
        s.tube(mat, pts, r, k)

    def quad(s, mat, a, b, c, d, uv=None):
        """Counter-clockwise seen from the front. uv=(u0,v0,u1,v1) maps a=bottom-left."""
        uvs = None
        if uv:
            u0, v0, u1, v1 = uv; uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        s.add(mat, [a, b, c, d], [(0, 1, 2, 3)], False, uvs)

    def panel(s, mat, x, y, z, w, h, uv=(0, 0, 1, 1), yaw=0):
        """Upright quad facing +Z, centred."""
        with s.at(x, y, z, yaw):
            s.quad(mat, (-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0), uv)

    def flat(s, mat, x, y, z, w, d, uv=(0, 0, 1, 1), yaw=0, down=False):
        with s.at(x, y, z, yaw):
            q = [(-w / 2, 0, d / 2), (w / 2, 0, d / 2), (w / 2, 0, -d / 2), (-w / 2, 0, -d / 2)]
            if down: q = [q[1], q[0], q[3], q[2]]
            s.quad(mat, *q, uv)

    def prism(s, mat, poly, y0, y1, caps=True, smooth=False):
        """Extrude a polygon [(x, z), ...] vertically."""
        area = sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))
        if area > 0: poly = poly[::-1]
        n = len(poly)
        V = [(p[0], y0, p[1]) for p in poly] + [(p[0], y1, p[1]) for p in poly]
        F = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        s.add(mat, V, F, smooth)
        if caps:
            s.add(mat, V, [tuple(reversed(range(n))), tuple(range(n, 2 * n))])

    def slab(s, mat, poly, z0, z1, caps=True):
        """Extrude a polygon [(x, y), ...] along Z."""
        area = sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))
        if area < 0: poly = poly[::-1]
        n = len(poly)
        V = [(p[0], p[1], z0) for p in poly] + [(p[0], p[1], z1) for p in poly]
        s.add(mat, V, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)])
        if caps:
            s.add(mat, V, [tuple(reversed(range(n))), tuple(range(n, 2 * n))])

    def sweep(s, mat, prof, pts, closed=False, caps=True):
        """Sweep a moulding profile [(out, up), ...] along a horizontal path [(x, y, z)]. Profile runs bottom to top; `out` points along (-dz, dx)."""
        P = [Vector(p) for p in pts]
        if closed: P = P + [P[0]]
        n = len(prof); V = []; F = []
        for j, p in enumerate(P):
            if closed:
                a, c = P[(j - 1) % (len(P) - 1)], P[(j + 1) % (len(P) - 1)]
            else:
                a, c = P[max(j - 1, 0)], P[min(j + 1, len(P) - 1)]
            d1 = (p - a); d2 = (c - p); d1.y = d2.y = 0
            if d1.length < 1e-6: d1 = d2.copy()
            if d2.length < 1e-6: d2 = d1.copy()
            d1.normalize(); d2.normalize()
            n1 = Vector((-d1.z, 0, d1.x)); n2 = Vector((-d2.z, 0, d2.x))
            m = (n1 + n2).normalized(); k = 1 / max(0.5, m.dot(n1))
            for o, u in prof:
                V.append(tuple(p + m * (o * k) + Vector((0, u, 0))))
        for j in range(len(P) - 1):
            for i in range(n - 1):
                F.append((j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i))
        s.add(mat, V, F)
        if caps and not closed:
            s.add(mat, V, [tuple(reversed(range(n))), tuple(range((len(P) - 1) * n, len(P) * n))])

    def grid(s, mat, nu, nv, fn, smooth=True, uv=True, flip=False):
        """Parametric surface fn(u, v) -> (x, y, z)."""
        V, U, F = [], [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                V.append(fn(i / nu, j / nv)); U.append((i / nu, j / nv))
        w = nu + 1
        for j in range(nv):
            for i in range(nu):
                f = (j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i)
                F.append(f[::-1] if flip else f)
        s.add(mat, V, F, smooth, U if uv else None)

    def loft(s, mat, rings, caps=True, smooth=True, closed=True):
        """Skin a list of equal-length rings of points."""
        n = len(rings[0]); V = [p for r in rings for p in r]; F = []
        for j in range(len(rings) - 1):
            for i in range(n if closed else n - 1):
                i2 = (i + 1) % n
                F.append((j * n + i, j * n + i2, (j + 1) * n + i2, (j + 1) * n + i))
        if caps and closed:
            F.append(tuple(reversed(range(n)))); F.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
        s.add(mat, V, F, smooth)

    def mesh(s, mat, bm, smooth=True):
        """Append a bmesh built in game space."""
        bm.verts.index_update()
        s.add(mat, [tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], smooth)
        bm.free()

    def text(s, mat, txt, x, y, z, size, depth=0.01, yaw=0, font=None, align='CENTER', spacing=1.0):
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.size = size; cu.extrude = depth / 2
        cu.align_x = align; cu.align_y = 'CENTER'; cu.resolution_u = 3; cu.space_character = spacing
        if font: cu.font = bpy.data.fonts.load(font, check_existing=True)
        o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        with s.at(x, y, z, yaw):
            s.add(mat, [tuple(v.co) for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
        bpy.data.objects.remove(o); bpy.data.meshes.remove(me); bpy.data.curves.remove(cu)

    # ---------------------------------------------------------- architecture
    def wall(s, mat, x0, z0, x1, z1, h, holes=(), t=0.2, y=0.0, both=False):
        """Wall from (x0,z0) to (x1,z1). Its face looks along (-dz, dx): a wall running +X faces +Z.
        holes: [(centre, width, sill, top)] measured along the wall."""
        L_ = math.hypot(x1 - x0, z1 - z0); yaw = math.atan2(-(z1 - z0), x1 - x0)
        with s.at(x0, y, z0, yaw):
            cuts = sorted([(c - w / 2, c + w / 2, a, b) for c, w, a, b in holes])
            cur = 0
            sk = '' if both else 'z'
            def seg(a, b, lo, hi):
                if b - a > 1e-3 and hi - lo > 1e-3: s.bx(mat, a, lo, -t, b, hi, 0, skip=sk)
            for a, b, lo, hi in cuts:
                seg(cur, a, 0, h); seg(a, b, 0, lo); seg(a, b, hi, h); cur = b
            seg(cur, L_, 0, h)
        return yaw

    def frame(s, mat, w, h, t=0.08, d=0.05, x=0, y=0, z=0, bottom=True, bev=0.01):
        """Rectangular trim around an opening centred at x, standing on y, protruding +Z."""
        s.bx(mat, x - w / 2 - t, y - (t if bottom else 0), z, x - w / 2, y + h + t, z + d, bev)
        s.bx(mat, x + w / 2, y - (t if bottom else 0), z, x + w / 2 + t, y + h + t, z + d, bev)
        s.bx(mat, x - w / 2, y + h, z, x + w / 2, y + h + t, z + d, bev)
        if bottom: s.bx(mat, x - w / 2, y - t, z, x + w / 2, y, z + d, bev)

    def room(s, mat, x0, z0, x1, z1, h, holes=None, t=0.2, y=0, floor=None, ceil=None, skip=''):
        """Inward-facing room. holes: {'n': [(world_x, w, sill, top)], 'e': [(world_z, ...)]}. Returns wall frames."""
        holes = holes or {}
        sides = {'n': ((x0, z0), (x1, z0), lambda c: c - x0), 'e': ((x1, z0), (x1, z1), lambda c: c - z0),
                 's': ((x1, z1), (x0, z1), lambda c: x1 - c), 'w': ((x0, z1), (x0, z0), lambda c: z1 - c)}
        out = {}
        for k, (a, b, f) in sides.items():
            if k in skip: continue
            yaw = s.wall(mat, a[0], a[1], b[0], b[1], h, [(f(c), w, lo, hi) for c, w, lo, hi in holes.get(k, [])], t, y)
            out[k] = (a, yaw, f, math.hypot(b[0] - a[0], b[1] - a[1]))
        if floor: s.quad(floor, (x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0))
        if ceil: s.quad(ceil, (x0, y + h, z0), (x1, y + h, z0), (x1, y + h, z1), (x0, y + h, z1))
        return out

    @contextmanager
    def side(s, walls, k, c=None, y=0):
        """Enter a wall's local frame: +X along the wall, +Z into the room. c = world coordinate of the origin."""
        a, yaw, f, _ = walls[k]
        with s.at(a[0], y, a[1], yaw):
            with s.at(f(c) if c is not None else 0, 0, 0):
                yield s

    # ---------------------------------------------------------- output
    def build(s, sharp=50):
        objs = {}
        for name, g in s.groups.items():
            if not g.f: continue
            me = bpy.data.meshes.new(name)
            me.from_pydata([(v.x, -v.z, v.y) for v in g.v], [], g.f)
            for k in g.mats: me.materials.append(_material(k))
            me.polygons.foreach_set('material_index', g.fm)
            me.polygons.foreach_set('use_smooth', g.fs)
            me.update()
            uvl = me.uv_layers.new(name='UVMap')
            data = [0.0] * (len(me.loops) * 2)
            org = g.origin
            tiles = [(_mats[k][1].get('tile') or 1) if _mats[k][0] == 'mat' else 1 for k in g.mats]
            for p in me.polygons:
                n = p.normal; ax = max(range(3), key=lambda i: abs(n[i])); tl = tiles[p.material_index]
                for li in p.loop_indices:
                    vi = me.loops[li].vertex_index; uv = g.uv[vi]
                    if uv is None:
                        w = g.v[vi] + org
                        # blender normal (x, y, z) = game (x, -z, y)
                        if ax == 2: uv = (w.x, -w.z)
                        elif ax == 0: uv = (-w.z if n.x > 0 else w.z, w.y)
                        else: uv = (w.x if n.y < 0 else -w.x, w.y)
                        if tl != 1: uv = (uv[0] / tl, uv[1] / tl)
                    data[li * 2] = uv[0]; data[li * 2 + 1] = uv[1]
            uvl.data.foreach_set('uv', data)
            if any(n is not None for n in g.n):
                cn = [tuple(c.vector) for c in me.corner_normals]
                for li, l in enumerate(me.loops):
                    n = g.n[l.vertex_index]
                    if n is not None: cn[li] = (n.x, -n.z, n.y)
                me.normals_split_custom_set(cn)
            me.validate(clean_customdata=False)
            o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
            o.location = mxb.G(*g.origin)
            for k, v in g.props.items(): o[k] = v
            objs[name] = o
        for name, g in s.groups.items():
            if g.parent and name in objs and g.parent in objs:
                o, p = objs[name], objs[g.parent]; o.parent = p; o.location = mxb.G(*(g.origin - s.groups[g.parent].origin))
        return objs

    def export(s, name, **kw):
        objs = s.build()
        tris = sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons)
        draws = sum(len(o.data.materials) for o in objs.values())
        print(f'[{name}] {tris} tris, {draws} draws, {len(objs)} nodes, {s.bevels} auto bevels')
        path = mxb.export(OUT + name + '.glb', **kw)
        pack = os.path.join(HERE, 'pack.mjs')
        if os.path.isdir(os.path.join(os.environ.get('GLTF_TOOLS', '/tmp/gt'), 'node_modules')):
            subprocess.run(['node', pack, path], check=True)
        return objs


# ------------------------------------------------------------------ cached shapes
_cache = {}


def _chamfer(hx, hy, hz, b):
    key = ('c', round(hx, 4), round(hy, 4), round(hz, 4), round(b, 4))
    if key in _cache: return _cache[key]
    H = (hx, hy, hz); V = []; idx = {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                S = (sx, sy, sz)
                for ax in range(3):
                    idx[(S, ax)] = len(V)
                    V.append(tuple(S[i] * (H[i] if i == ax else H[i] - b) for i in range(3)))
    F = []
    def face(vs):
        a, c, d = (Vector(V[i]) for i in vs[:3]); n = (c - a).cross(d - a)
        cen = sum((Vector(V[i]) for i in vs), Vector()) / len(vs)
        F.append(tuple(vs) if n.dot(cen) > 0 else tuple(reversed(vs)))
    def S3(ax, s, u, v):
        r = [0, 0, 0]; r[ax] = s; r[(ax + 1) % 3] = u; r[(ax + 2) % 3] = v; return tuple(r)
    for ax in range(3):
        for s in (-1, 1):
            face([idx[(S3(ax, s, u, v), ax)] for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        a2 = (ax + 1) % 3
        for s in (-1, 1):
            for t in (-1, 1):
                p, q = S3(ax, s, t, -1), S3(ax, s, t, 1)
                face([idx[(p, ax)], idx[(q, ax)], idx[(q, a2)], idx[(p, a2)]])
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                face([idx[((sx, sy, sz), i)] for i in range(3)])
    _cache[key] = (V, F); return V, F


_CHN = [tuple(S[i] if i == ax else 0 for i in range(3)) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1) for S in [(a, b, c)] for ax in range(3)]


def _bar(hx, hy, hz, b, ax):
    """Box with its four edges along `ax` chamfered."""
    key = ('b', round(hx, 4), round(hy, 4), round(hz, 4), round(b, 4), ax)
    if key in _cache: return _cache[key]
    H = (hx, hy, hz); u, v = (ax + 1) % 3, (ax + 2) % 3
    def P(l, a, c):
        p = [0, 0, 0]; p[ax] = l; p[u] = a; p[v] = c; return tuple(p)
    ring = []
    for su, sv, first in ((1, 1, 0), (-1, 1, 1), (-1, -1, 0), (1, -1, 1)):
        A = ((su * H[u], sv * (H[v] - b)), (su, 0)); C = ((su * (H[u] - b), sv * H[v]), (0, sv))
        ring += [C, A] if first else [A, C]
    V, N, F = [], [], []
    for l in (-H[ax], H[ax]):
        for (a, c), (na, nc) in ring: V.append(P(l, a, c)); N.append(P(0, na, nc))
    for i in range(8):
        j = (i + 1) % 8; F.append((i, j, 8 + j, 8 + i))
    for k, l in enumerate((-1, 1)):
        o = len(V)
        for (a, c), _ in ring: V.append(P(l * H[ax], a, c)); N.append(P(l, 0, 0))
        F.append(tuple(range(o, o + 8)) if l > 0 else tuple(reversed(range(o, o + 8))))
    _cache[key] = (V, F, N); return V, F, N


def _round(hx, hy, hz, r, n, bulge):
    key = ('r', round(hx, 4), round(hy, 4), round(hz, 4), round(r, 4), n, bulge)
    if key in _cache: return _cache[key]
    H = (hx, hy, hz); V = []; F = []; seen = {}
    def coords(h):
        inner = h - r
        e = [inner + r * math.tan(PI / 4 * i / n) for i in range(n + 1)]
        mid = [0.0] if bulge else []
        return [-c for c in reversed(e)] + mid + e
    C = [coords(h) for h in H]
    def vid(p):
        q = Vector([max(-H[i] + r, min(H[i] - r, p[i])) for i in range(3)])
        d = Vector(p) - q
        w = q + d.normalized() * r
        if bulge:
            for i in range(3):
                if abs(abs(p[i]) - H[i]) < 1e-9:
                    k = 1
                    for j in range(3):
                        if j != i: k *= max(0, 1 - (p[j] / H[j]) ** 2)
                    w[i] += math.copysign(bulge * k, p[i])
        kk = (round(w.x, 5), round(w.y, 5), round(w.z, 5))
        if kk not in seen: seen[kk] = len(V); V.append(tuple(w))
        return seen[kk]
    for ax in range(3):
        a, c = (ax + 1) % 3, (ax + 2) % 3
        for s in (-1, 1):
            G = []
            for u in C[a]:
                row = []
                for v in C[c]:
                    p = [0, 0, 0]; p[ax] = s * H[ax]; p[a] = u; p[c] = v; row.append(vid(p))
                G.append(row)
            for i in range(len(G) - 1):
                for j in range(len(G[0]) - 1):
                    f = [G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]]
                    f2 = []
                    for k in f:
                        if k not in f2: f2.append(k)
                    if len(f2) >= 3: F.append(tuple(f2) if s > 0 else tuple(reversed(f2)))
    _cache[key] = (V, F); return V, F


# ------------------------------------------------------------------ generated textures (textures.py)
def tex(n): return os.path.join(CACHE, n + '.png')


def cell(i, cols=4, rows=4, pad=0.004):
    """UV rect of atlas cell i, counted from the top-left."""
    c, r = i % cols, i // cols
    return (c / cols + pad, 1 - (r + 1) / rows + pad, (c + 1) / cols - pad, 1 - r / rows - pad)


SIGN = {n: i for i, n in enumerate('police phone wells lake exit metacortex lafayette sanitation adams liquor pawn rooms deli laundry taxi noparking'.split())}
def sign_uv(n): return cell(SIGN[n], 2, 8)
def SCR(k=1.6): return M('scr_atlas', emit='tex', k=k, tex=tex('screens'), rough=0.2)
def PAPER(): return SURF('paper_atlas', 'paper')
def SIGNS(k=0.0): return M('scr_signs', emit='tex', k=k, tex=tex('signs')) if k else SURF('signs', 'signs')
DECAL = {n: i for i, n in enumerate('soot drip scorch dirt crack crack2 damp oil skid gum rust poster notice tag tag2 patch'.split())}
def DECALS(fade=None):
    """fade < 1 makes every decal of the model fainter. Call once before placing any."""
    return SURF('decals', 'decals', **({} if fade is None else dict(fade=fade)))
def _duv(k): return cell(DECAL[k] if isinstance(k, str) else k, 4, 4, 0.006)
def decal(b, k, x, y, z, w, h=None, yaw=0, roll=0):
    """Wall decal facing +Z."""
    with b.at(x, y, z, yaw, rz=roll): b.panel(DECALS(), 0, 0, 0, w, h or w, _duv(k))
def floor_decal(b, k, x, y, z, w, d=None, yaw=0): b.flat(DECALS(), x, y, z, w, d or w, _duv(k), yaw)
def stain(b, x, y, z, w, h, i=0, yaw=0): decal(b, i, x, y, z, w, h, yaw)
def floor_stain(b, x, y, z, w, i=0, yaw=0): floor_decal(b, i, x, y, z, w, w, yaw)
def ceil_decal(b, k, x, y, z, w, d=None, yaw=0): b.flat(DECALS(), x, y, z, w, d or w, _duv(k), yaw, down=True)
def graffiti(b, x, y, z, w, h, yaw=0):
    with b.at(x, y, z, yaw):
        decal(b, 'tag', -w * 0.22, h * 0.15, 0, w * 0.55, w * 0.45, roll=0.06); decal(b, 'tag2', w * 0.22, -h * 0.12, 0.002, w * 0.55, w * 0.45, roll=-0.05)
def PAINT(name='paint_old', color='#b8b0a0', surf='paint', **kw): return SURF(name, surf, color, **kw)
def CLOTH(name, color, surf='cloth', **kw): return SURF(name, surf, color, double=True, **kw)
