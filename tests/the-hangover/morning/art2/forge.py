"""Modelling, cloth simulation and atlas baking in Blender for the authored sets.

Coordinates are game space: x right, y up, z front. A build script makes pieces and hands them to a Pack:

    P = Pack('villa', size=2048)
    m = Piece('sofa')
    m.cushion(mat('linen', '#cfc8bc', tex='rough_linen'), 0.9, 0.2, 0.8, y=0.25)
    P.add(m)
    P.bake('morning/villa')          # -> villa.glb, villa_c.webp, villa_n.webp, villa_m.webp

Every surface with a `mat()` shares one baked atlas (colour, normal, occlusion/roughness/metal).
Surfaces with a `slot()` keep metre UVs and take a library surface in the game, with occlusion in their vertex colours.
"""
import bpy, bmesh, math, os, sys, json, random, subprocess, tempfile, time
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import fetch, glb

TAU = math.tau; PI = math.pi
WORK = os.environ.get('HG_WORK', '/tmp/hgwork'); os.makedirs(WORK, exist_ok=True)
PY = os.environ.get('HG_PY', '/tmp/hgpy') + '/bin/python'
G2B = Matrix.Rotation(PI / 2, 4, 'X'); B2G = G2B.inverted()
USED = set()


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.world = bpy.data.worlds.new('w'); sc.view_settings.view_transform = 'Standard'
    return sc


def lin(h):
    if not isinstance(h, str): return tuple(h)
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def T(x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
    sc = Matrix.Diagonal((*s, 1)) if isinstance(s, (tuple, list)) else Matrix.Scale(s, 4)
    return Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'ZXY').to_matrix().to_4x4() @ sc


# ====================================================================== materials
MATS = {}


class Mat:
    def __init__(s, name, m, slot=None, cut=False): s.name, s.m, s.slot, s.cut, s.two = name, m, slot, cut, False


def slot(name, color='#888888'):
    """A surface the game fills from its library."""
    k = 'slot:' + name
    if k not in MATS:
        m = bpy.data.materials.new(k); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin(color), 1)
        MATS[k] = Mat(k, m, slot=name)
    return MATS[k]


class Graph:
    def __init__(s, m):
        s.nt = m.node_tree; s.N = s.nt.nodes; s.L = s.nt.links; s.b = s.N['Principled BSDF']

    def node(s, kind, **kw):
        n = s.N.new(kind)
        for k, v in kw.items():
            if k in n.inputs and not hasattr(n, k): s.put(n.inputs[k], v)
            else: setattr(n, k, v)
        return n

    def put(s, sock, v):
        if isinstance(v, bpy.types.NodeSocket): s.L.new(v, sock)
        elif isinstance(v, bpy.types.Node): s.L.new(v.outputs[0], sock)
        elif v is not None:
            if isinstance(v, str): v = (*lin(v), 1)
            elif isinstance(v, (tuple, list)) and len(v) == 3 and sock.type == 'RGBA': v = (*v, 1)
            sock.default_value = v

    def math(s, op, a, b=None, c=None, clamp=False):
        n = s.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if v is not None: s.put(n.inputs[i], v)
        return n.outputs[0]

    def mix(s, f, a, b, mode='MIX'):
        n = s.node('ShaderNodeMix', data_type='RGBA', blend_type=mode)
        s.put(n.inputs[0], f); s.put(n.inputs[6], a); s.put(n.inputs[7], b); return n.outputs[2]

    def mixf(s, f, a, b):
        n = s.node('ShaderNodeMix', data_type='FLOAT'); s.put(n.inputs[0], f); s.put(n.inputs[2], a); s.put(n.inputs[3], b); return n.outputs[0]

    def ramp(s, f, stops):
        n = s.node('ShaderNodeValToRGB'); s.put(n.inputs[0], f); r = n.color_ramp
        while len(r.elements) < len(stops): r.elements.new(0.5)
        for e, (p, c) in zip(r.elements, stops):
            e.position = p; e.color = (*lin(c), 1) if isinstance(c, str) else ((c, c, c, 1) if isinstance(c, (int, float)) else (*c, 1)[:4])
        return n.outputs[0]

    def noise(s, vec, scale=5, detail=4, rough=0.5, dist=0.0):
        n = s.node('ShaderNodeTexNoise'); s.put(n.inputs['Vector'], vec); n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = dist
        return n.outputs[0]

    def wave(s, vec, scale=5, dist=0.0, detail=2, kind='BANDS', axis='X', prof='SIN'):
        n = s.node('ShaderNodeTexWave', wave_type=kind, bands_direction=axis, wave_profile=prof); s.put(n.inputs['Vector'], vec)
        n.inputs['Scale'].default_value = scale; n.inputs['Distortion'].default_value = dist; n.inputs['Detail'].default_value = detail
        return n.outputs[1]

    def voronoi(s, vec, scale=10, feature='F1', out='Distance'):
        n = s.node('ShaderNodeTexVoronoi', feature=feature); s.put(n.inputs['Vector'], vec); n.inputs['Scale'].default_value = scale
        return n.outputs[out]

    def coords(s, scale=1.0, rot=(0, 0, 0), uv=False, off=(0, 0, 0)):
        if uv: src = s.node('ShaderNodeUVMap', uv_map='src').outputs[0]
        else: src = s.node('ShaderNodeAttribute', attribute_name='rest').outputs['Vector']
        n = s.node('ShaderNodeMapping'); s.put(n.inputs[0], src)
        n.inputs['Scale'].default_value = (scale,) * 3 if isinstance(scale, (int, float)) else scale
        n.inputs['Rotation'].default_value = rot; n.inputs['Location'].default_value = off
        return n.outputs[0]

    def img(s, path, vec, data=False, box=True, ext='REPEAT'):
        im = bpy.data.images.load(path, check_existing=True)
        if data: im.colorspace_settings.name = 'Non-Color'
        n = s.node('ShaderNodeTexImage', image=im, extension=ext)
        if box: n.projection = 'BOX'; n.projection_blend = 0.25
        s.put(n.inputs[0], vec); return n

    def bw(s, c):
        n = s.node('ShaderNodeRGBToBW'); s.put(n.inputs[0], c); return n.outputs[0]

    def bump(s, h, strength=0.5, dist=0.01, normal=None):
        n = s.node('ShaderNodeBump'); n.inputs['Strength'].default_value = strength; n.inputs['Distance'].default_value = dist
        s.put(n.inputs['Height'], h)
        if normal is not None: s.put(n.inputs['Normal'], normal)
        return n.outputs[0]

    def sep(s, v):
        n = s.node('ShaderNodeSeparateXYZ'); s.put(n.inputs[0], v); return n.outputs


_avg = {}
def img_avg(path):
    if path not in _avg:
        im = bpy.data.images.load(path, check_existing=True); w, h = im.size
        a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(-1, 4)[::97, :3]
        a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
        _avg[path] = float((a @ np.array([0.2126, 0.7152, 0.0722])).mean())
    return _avg[path]


def mat(name, color='#808080', rough=0.6, metal=0.0, tex=None, tile=0.5, var=0.5, bump=0.3, depth=0.004, keep=False, rot=(0, 0, 0),
        grime=0.0, wear=0.0, wear_col=None, mottle=0.0, wrinkle=0.0, wscale=6.0, rvar=0.0, uv=False, image=None, build=None, cut=False, rtex=0.5, bevel=0.0, two=False):
    """A surface to bake.
    tex: CC0 scan id, recoloured to `color` unless keep. var: how much of its contrast survives.
    image: a picture laid over the 'src' UVs. build(g, col, vec) -> col or dict(col, rough, metal, h) for custom graphs."""
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); g = Graph(m); b = g.b
    base = lin(color); col = (*base, 1); R = rough; H = None; hs = []
    vec = g.coords(1.0)
    if tex:
        USED.add(tex); d = fetch.tex(tex); tv = g.coords(1 / tile, rot, uv=uv)
        c = g.img(d + '/diff.jpg', tv, box=not uv).outputs[0]
        if keep: col = g.mix(1.0, c, (*base, 1), 'MULTIPLY') if color != '#ffffff' else c
        else:
            l = g.math('DIVIDE', g.bw(c), max(img_avg(d + '/diff.jpg'), 0.01))
            l = g.math('MULTIPLY_ADD', g.math('SUBTRACT', l, 1.0), var, 1.0)
            col = g.mix(1.0, (*base, 1), g.math('MAXIMUM', l, 0.0), 'MULTIPLY')
        if os.path.exists(d + '/disp.jpg'): hs.append((g.img(d + '/disp.jpg', tv, True, not uv).outputs[0], bump, depth))
        else: hs.append((g.bw(c), bump, depth))
        rp = d + '/rough.jpg' if os.path.exists(d + '/rough.jpg') else d + '/arm.jpg' if os.path.exists(d + '/arm.jpg') else None
        if rp and rtex:
            r = g.sep(g.img(rp, tv, True, not uv).outputs[0])[1]
            R = g.math('MULTIPLY_ADD', g.math('SUBTRACT', r, 0.5), rtex * 0.6, rough, clamp=True)
    if image:
        n = g.img(image, g.coords(1.0, uv=True), box=False, ext='EXTEND'); col = n.outputs[0]
        if color != '#ffffff' and color != '#808080': col = g.mix(1.0, col, (*base, 1), 'MULTIPLY')
        if cut: g.put(b.inputs['Alpha'], n.outputs[1])
    if mottle:
        col = g.mix(1.0, col, g.math('MULTIPLY_ADD', g.noise(vec, 3.0, 5), mottle * 2, 1 - mottle), 'MULTIPLY')
    if rvar: R = g.math('ADD', R, g.math('MULTIPLY_ADD', g.noise(vec, 7.0, 4), rvar * 2, -rvar), clamp=True)
    if wrinkle:
        w1 = g.wave(g.coords((1, 1.6, 1)), wscale, dist=9, detail=3, axis='DIAGONAL')
        w2 = g.noise(g.coords((1, 2.2, 1)), wscale * 0.8, 3, 0.5, 2.0)
        hs.append((g.math('ADD', g.math('MULTIPLY', w1, 0.35), w2), 1.0, wrinkle))
    M = metal
    if build:
        r = build(g, col, vec)
        if isinstance(r, dict):
            col = r.get('col', col); R = r.get('rough', R); M = r.get('metal', M)
            if 'h' in r: hs.append((r['h'], 1.0, r.get('depth', depth)))
            if 'alpha' in r: g.put(b.inputs['Alpha'], r['alpha'])
        else: col = r
    if wear:
        geo = g.node('ShaderNodeNewGeometry'); e = g.ramp(geo.outputs['Pointiness'], [(0.52, 0.0), (0.6, 1.0)])
        e = g.math('MULTIPLY', e, g.ramp(g.noise(vec, 18, 5), [(0.4, 0.0), (0.6, 1.0)]))
        col = g.mix(g.math('MULTIPLY', e, wear, clamp=True), col, wear_col or tuple(min(1, v * 1.8 + 0.04) for v in base))
    if grime:
        ao = g.node('ShaderNodeAmbientOcclusion', samples=8, only_local=True); ao.inputs['Distance'].default_value = 0.12
        f = g.math('MULTIPLY', g.math('SUBTRACT', 1.0, ao.outputs['AO']), grime, clamp=True)
        col = g.mix(f, col, (0.03, 0.025, 0.02, 1))
    nrm = None
    if bevel:
        bv = g.node('ShaderNodeBevel', samples=6); bv.inputs['Radius'].default_value = bevel; nrm = bv.outputs[0]
    for h, st, dp in hs: nrm = g.bump(h, st, dp, nrm)
    g.put(b.inputs['Base Color'], col); g.put(b.inputs['Roughness'], R); g.put(b.inputs['Metallic'], M)
    if nrm is not None: g.put(b.inputs['Normal'], nrm)
    MATS[name] = Mat(name, m, cut=cut); MATS[name].two = two; return MATS[name]


# ====================================================================== geometry helpers
def spline(pts, n=12, closed=False):
    P = [Vector(p) for p in pts]
    if closed: P = [P[-1]] + P + [P[0], P[1]]
    else: P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []; segs = len(P) - 3
    for i in range(n + (0 if closed else 1)):
        t = i / n * segs; k = min(int(t), segs - 1); u = t - k; a, b, c, d = P[k:k + 4]
        out.append(0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u ** 3))
    return out


def arc(cx, cy, r, a0, a1, n=10): return [(cx + math.cos(a0 + (a1 - a0) * i / n) * r, cy + math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + 1)]


def rrect(w, h, r, n=4, cx=0, cy=0):
    p = []
    for sx, sy, a in ((1, -1, -1), (1, 1, 0), (-1, 1, 1), (-1, -1, 2)):
        for i in range(n + 1):
            t = (a + i / n) * PI / 2; p.append((cx + sx * (w / 2 - r) + math.cos(t) * r, cy + sy * (h / 2 - r) + math.sin(t) * r))
    return p


def nz(p, f=1.0, o=0.0): return noise.noise(Vector(p) * f + Vector((o * 7.1, o * 3.3, o * 5.7)))
def fbm(p, f=1.0, o=0.0, oct=3): return noise.fractal(Vector(p) * f + Vector((o * 7.1, o * 3.3, o * 5.7)), 0.6, 2.0, oct)
def sstep(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)


def bm_grid(nu, nv, fn, uv=None, wrap=False):
    bm = bmesh.new(); L = bm.loops.layers.uv.new('src')
    V = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(nu + (0 if wrap else 1))] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            i2 = (i + 1) % (nu if wrap else nu + 1)
            f = bm.faces.new((V[j][i], V[j][i2], V[j + 1][i2], V[j + 1][i]))
            for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                l[L].uv = uv(a / nu, b / nv) if uv else (a / nu, b / nv)
    return bm


def bm_loft(rings, cap=True, closed=False, uv=True):
    bm = bmesh.new(); L = bm.loops.layers.uv.new('src')
    R = [[bm.verts.new(p) for p in ring] for ring in rings]; n = len(R[0]); m = len(R)
    for k in range(m if closed else m - 1):
        A, B = R[k], R[(k + 1) % m]
        for i in range(n):
            j = (i + 1) % n; f = bm.faces.new((A[i], A[j], B[j], B[i]))
            for l, (a, b) in zip(f.loops, ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))): l[L].uv = (a / n, b / max(1, m - 1))
    if cap and not closed:
        bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def bm_box(w, h, d, b=0.0, seg=2, cuts=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, h, d), verts=bm.verts)
    b = min(b, min(w, h, d) * 0.49)
    if b > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=0.5, affect='EDGES')
    if cuts: bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > max(w, h, d) / (cuts + 1) * 1.2], cuts=cuts, use_grid_fill=True)
    return bm


def bm_soft(w, h, d, r=0.05, n=(8, 4, 8), crown=0.0, sag=0.0, wr=0.0, seed=0, pinch=0.0, taper=0.0, k=None, seam=0.0, dent=None):
    """A rounded, stuffed box centred on the origin. crown swells the faces, sag sinks the top, pinch thins the rim like a pillow."""
    bm = bmesh.new(); H = Vector((w / 2, h / 2, d / 2)); r = min(r, min(H) * 0.98)
    I = Vector([max(1e-4, c - r) for c in H])
    def axis(i):
        # samples bunched toward the rounded edges
        c = n[i]; out = []
        for q in range(c + 1):
            t = q / c * 2 - 1; out.append(math.copysign(abs(t) ** 0.85, t))
        return out
    A = [axis(i) for i in range(3)]
    cache = {}
    def vert(ix):
        if ix in cache: return cache[ix]
        u = Vector([A[i][ix[i]] for i in range(3)])
        # map cube coords so the outer band covers the rounding
        p = Vector([0, 0, 0])
        for i in range(3):
            band = min(0.5, max(0.18, r / H[i])); a = abs(u[i])
            v = a / (1 - band) * I[i] if a < 1 - band else I[i] + (a - (1 - band)) / band * r * 1.0
            p[i] = math.copysign(v, u[i])
        c = Vector([max(-I[i], min(I[i], p[i])) for i in range(3)]); o = p - c
        nn = o.normalized() if o.length > 1e-9 else Vector((0, 1, 0))
        q = c + nn * r
        fx, fy, fz = [max(0, 1 - abs(u[i]) ** 2.2) for i in range(3)]
        if crown:
            q += Vector((nn.x * crown * fy * fz, nn.y * crown * fx * fz, nn.z * crown * fx * fy))
        if pinch:
            e = max(abs(u.x), abs(u.z)); e2 = (abs(u.x) ** 4 + abs(u.z) ** 4) ** 0.25
            q.y *= max(0.06, 1 - pinch * e2 ** 2.5)
            pull = 0.06 * pinch * (min(abs(u.x), abs(u.z)))
            q.x *= 1 - 0.10 * pinch * (1 - abs(u.z) ** 2) * abs(u.x); q.z *= 1 - 0.10 * pinch * (1 - abs(u.x) ** 2) * abs(u.z)
        if sag and nn.y > 0: q.y -= sag * fx * fz * nn.y
        if taper: q.x *= 1 - taper * (u.y * 0.5 + 0.5); q.z *= 1 - taper * (u.y * 0.5 + 0.5)
        if seam: q -= nn * seam * math.exp(-((u.y) / 0.12) ** 2)
        if wr:
            edge = 0.4 + 0.6 * max(abs(u.x), abs(u.y), abs(u.z)) ** 2
            q += nn * (fbm((q.x * 1.0, q.y * 2.5, q.z * 1.0), 7, seed, 2) * wr * edge)
        if dent: q = dent(q, nn, u)
        if k: q = k(q, u)
        v = bm.verts.new(q); cache[ix] = v; return v
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        for side in (0, n[a]):
            for i in range(n[b]):
                for j in range(n[c]):
                    def ix(i, j):
                        t = [0, 0, 0]; t[a] = side; t[b] = i; t[c] = j; return tuple(t)
                    vs = [vert(ix(i, j)), vert(ix(i + 1, j)), vert(ix(i + 1, j + 1)), vert(ix(i, j + 1))]
                    bm.faces.new(vs if side else vs[::-1])
    return bm


def bm_lathe(prof, seg=24, a0=0, a1=TAU, flute=0, famp=0.0, cap=False, mod=None):
    bm = bmesh.new(); L = bm.loops.layers.uv.new('src'); rings = []; full = abs(a1 - a0 - TAU) < 1e-4
    cnt = seg if full else seg + 1
    for (rad, hh) in prof:
        if rad < 1e-5: rings.append([bm.verts.new((0, hh, 0))]); continue
        ring = []
        for i in range(cnt):
            a = a0 + i / seg * (a1 - a0); rr = rad * (1 - famp * (0.5 + 0.5 * math.cos(a * flute))) if flute else rad
            p = Vector((math.sin(a) * rr, hh, math.cos(a) * rr))
            if mod: p = Vector(mod(p, a))
            ring.append(bm.verts.new(p))
        rings.append(ring)
    ln = [0]
    for (r0, y0), (r1, y1) in zip(prof, prof[1:]): ln.append(ln[-1] + math.hypot(r1 - r0, y1 - y0))
    for k in range(len(rings) - 1):
        A, B = rings[k], rings[k + 1]; v0, v1 = ln[k] / (ln[-1] or 1), ln[k + 1] / (ln[-1] or 1)
        for i in range(seg):
            j = (i + 1) % cnt
            if len(A) == 1 and len(B) == 1: break
            if len(A) == 1: vs, t = (A[0], B[j], B[i]), ((i, v0), (i + 1, v1), (i, v1))
            elif len(B) == 1: vs, t = (A[i], A[j], B[0]), ((i, v0), (i + 1, v0), (i, v1))
            else: vs, t = (A[i], A[j], B[j], B[i]), ((i, v0), (i + 1, v0), (i + 1, v1), (i, v1))
            try: f = bm.faces.new(vs)
            except ValueError: continue
            for l, (a, b) in zip(f.loops, t): l[L].uv = (a / seg, b)
    if cap and full:
        if len(rings[0]) > 2: bm.faces.new(rings[0][::-1])
        if len(rings[-1]) > 2: bm.faces.new(rings[-1])
    return bm


def bm_tube(pts, r, seg=8, r1=None, cap=True, radii=None, flat=1.0, closed=False, prof=None, up=None):
    P = [Vector(p) for p in pts]; n = len(P); rings = []; side = None
    for i, p in enumerate(P):
        a = P[(i - 1) % n] if closed or i else P[0]; b = P[(i + 1) % n] if closed or i < n - 1 else P[-1]
        t = (b - a).normalized()
        if up is not None: side = t.cross(Vector(up)).normalized()
        else:
            if side is None: side = Vector((1, 0, 0)) if abs(t.y) > 0.9 else Vector((0, 1, 0))
            side = (side - t * side.dot(t)).normalized()
        bi = t.cross(side)
        rr = radii[i] if radii else r + ((r if r1 is None else r1) - r) * i / max(1, n - 1)
        if prof: rings.append([p + side * x * rr + bi * y * rr for x, y in prof])
        else: rings.append([p + side * math.cos(k / seg * TAU) * rr + bi * math.sin(k / seg * TAU) * rr * flat for k in range(seg)])
    return bm_loft(rings, cap, closed)


def bm_ext(pts, d, b=0.0, seg=1, holes=()):
    bm = bmesh.new(); a = [bm.verts.new((x, y, -d / 2)) for x, y in pts]; c = [bm.verts.new((x, y, d / 2)) for x, y in pts]
    bm.faces.new(a[::-1]); bm.faces.new(c); n = len(pts)
    for i in range(n): j = (i + 1) % n; bm.faces.new((a[i], a[j], c[j], c[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if b: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 0.6], offset=b, segments=seg, affect='EDGES', clamp_overlap=True)
    return bm


def bm_ball(r=1, seg=16, rings=None):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings or max(4, seg * 2 // 3), radius=r)
    bmesh.ops.rotate(bm, verts=bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(-PI / 2, 3, 'X')); return bm


def bm_ico(r=1, sub=2):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r); return bm


def warp(bm, fn):
    for v in bm.verts: v.co = fn(v.co.copy())
    return bm


def solidify(bm, t):
    bm.normal_update(); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=t); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); return bm


# ====================================================================== a piece
class Piece:
    def __init__(self, name, density=1.0, ground=True, angle=48, keep_uv=False, **extras):
        self.keep_uv = keep_uv
        self.name = name; self.parts = []; self.stack = [Matrix.Identity(4)]; self.density = density; self.ground = ground; self.angle = angle; self.extras = extras

    def push(self, *a, **k): self.stack.append(self.stack[-1] @ T(*a, **k)); return self
    def pop(self): self.stack.pop(); return self

    def add(self, bm, m, M=None, smooth=True, angle=None):
        M = self.stack[-1] @ (M or Matrix.Identity(4))
        self.parts.append((bm, m, M.copy(), smooth, angle)); return self

    def box(self, m, w, h, d, x=0, y=0, z=0, b=0.006, seg=2, c=False, **r):
        bm = bm_box(w, h, d, b, seg)
        if not c: bmesh.ops.translate(bm, vec=(0, h / 2, 0), verts=bm.verts)
        return self.add(bm, m, T(x, y, z, **r))

    def soft(self, m, w, h, d, x=0, y=0, z=0, r=0.05, c=False, ry=0, rx=0, rz=0, **k):
        return self.add(bm_soft(w, h, d, r, **k), m, T(x, y if c else y + h / 2, z, ry, rx, rz), angle=80)

    def pillow(self, m, w, h, t, x=0, y=0, z=0, n=10, seed=0, wr=0.006, **r):
        """A throw pillow standing upright, centred."""
        bm = bm_soft(w, t * 1.5, h, t * 0.7, n=(n, 4, n), pinch=0.95, wr=wr, seed=seed)
        bmesh.ops.rotate(bm, verts=bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(PI / 2, 3, 'X'))
        return self.add(bm, m, T(x, y, z, **r), angle=80)

    def lathe(self, m, prof, x=0, y=0, z=0, seg=24, ry=0, rx=0, rz=0, sc=1, **k):
        return self.add(bm_lathe(prof, seg, **k), m, T(x, y, z, ry, rx, rz, sc))

    def cyl(self, m, r, h, x=0, y=0, z=0, r2=None, seg=16, b=0.0, **k):
        r2 = r if r2 is None else r2
        prof = [(0, 0), (r - b, 0), (r, b), (r2, h - b), (r2 - b, h), (0, h)] if b else [(0, 0), (r, 0), (r2, h), (0, h)]
        return self.lathe(m, prof, x, y, z, seg, **k)

    def ball(self, m, r, x=0, y=0, z=0, s3=(1, 1, 1), seg=16, **k): return self.add(bm_ball(r, seg), m, T(x, y, z, s=s3, **k), angle=80)

    def tube(self, m, pts, r, seg=8, n=0, **k):
        if n: pts = spline(pts, n, k.get('closed', False))
        return self.add(bm_tube(pts, r, seg, **k), m, angle=70)

    def ext(self, m, pts, d, x=0, y=0, z=0, b=0.0, seg=1, **r): return self.add(bm_ext(pts, d, b, seg), m, T(x, y, z, **r))
    def slab(self, m, pts, h, y=0, b=0.0, seg=1):
        """Outline in plan (x, z) extruded up from y."""
        return self.add(bm_ext([(px, -pz) for px, pz in pts], h, b, seg), m, T(0, y + h / 2, 0, rx=-PI / 2))
    def grid(self, m, nu, nv, fn, uv=None, thick=0.0, wrap=False, M=None):
        bm = bm_grid(nu, nv, fn, uv, wrap)
        if thick: solidify(bm, thick)
        return self.add(bm, m, M, angle=80)
    def loft(self, m, rings, cap=True, closed=False, M=None, angle=70): return self.add(bm_loft(rings, cap, closed), m, M, angle=angle)
    def card(self, m, w, h, x=0, y=0, z=0, uv=(0, 0, 1, 1), **r):
        """A flat picture facing +z, centred."""
        u0, v0, u1, v1 = uv
        return self.add(bm_grid(1, 1, lambda u, v: ((u - .5) * w, (v - .5) * h, 0), lambda u, v: (u0 + (u1 - u0) * u, v0 + (v1 - v0) * v)), m, T(x, y, z, **r))

    def mesh(self):
        """One Blender mesh in Blender space."""
        out = bmesh.new(); uvl = out.loops.layers.uv.new('src'); rest = out.verts.layers.float_vector.new('rest')
        mats = []
        for pi, (bm, m, M, smooth, angle) in enumerate(self.parts):
            if m not in mats: mats.append(m)
            mi = mats.index(m); src = bm.loops.layers.uv.get('src'); off = Vector(((pi * 0.37) % 3, (pi * 0.61) % 3, (pi * 0.23) % 3))
            bm.normal_update()
            vm = {}
            for v in bm.verts:
                w = out.verts.new(G2B @ (M @ v.co)); w[rest] = v.co + off; vm[v] = w
            flip = M.determinant() < 0; lim = math.radians(angle or self.angle); new = []
            for f in bm.faces:
                vs = [vm[v] for v in f.verts]; ls = list(f.loops)
                if flip: vs.reverse(); ls.reverse()
                try: nf = out.faces.new(vs)
                except ValueError: continue
                nf.material_index = mi; nf.smooth = smooth; new.append(nf)
                if src:
                    for a, b in zip(nf.loops, ls): a[uvl].uv = b[src].uv
            out.normal_update() if False else None
            for e in {e for f in new for e in f.edges}:
                if len(e.link_faces) == 2:
                    for f in e.link_faces: f.normal_update()
                    if e.calc_face_angle(0) > lim: e.smooth = False
        me = bpy.data.meshes.new(self.name); out.to_mesh(me); out.free()
        for m in mats: me.materials.append(m.m)
        return me, mats


def link(name, me):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def to_obj(bm, name='tmp', M=None):
    b2 = bm.copy(); bmesh.ops.transform(b2, matrix=G2B @ (M or Matrix.Identity(4)), verts=b2.verts)
    me = bpy.data.meshes.new(name); b2.to_mesh(me); b2.free(); return link(name, me)


def from_obj(o, keep_uv=True):
    """Evaluated mesh of an object as a bmesh in game space."""
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(e, preserve_all_data_layers=True, depsgraph=dg)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.transform(bm, matrix=B2G @ o.matrix_world, verts=bm.verts)
    bpy.data.meshes.remove(me); return bm


def drop(o):
    me = o.data; bpy.data.objects.remove(o)
    if me and me.users == 0: bpy.data.meshes.remove(me)


def modify(bm, *mods):
    """Run Blender modifiers over a bmesh: modify(bm, ('SUBSURF', {'levels': 1}), ('DECIMATE', {'ratio': .5}))."""
    o = to_obj(bm)
    for kind, kw in mods:
        md = o.modifiers.new(kind, kind)
        for k, v in kw.items(): setattr(md, k, v)
    r = from_obj(o); drop(o); return r


def decimate(bm, tris):
    n = sum(len(f.verts) - 2 for f in bm.faces)
    return bm if n <= tris else modify(bm, ('DECIMATE', {'ratio': tris / n, 'use_collapse_triangulate': True}))


def subsurf(bm, lv=1): return modify(bm, ('SUBSURF', {'levels': lv, 'render_levels': lv}))


# ====================================================================== cloth
def cloth(bm, colliders=(), frames=40, pressure=0.0, shrink=0.0, stiff=5.0, bend=0.5, mass=0.3, gravity=1.0, pin=None, self_col=False, quality=6, thick=0.006, ground=True, wind=None):
    """Simulate a bmesh as cloth and return the settled shape. colliders: bmeshes in the same space. pin(co) -> weight."""
    sc = bpy.context.scene; o = to_obj(bm, 'cloth'); cols = []
    if ground:
        g = bm_grid(1, 1, lambda u, v: (u * 20 - 10, 0, 10 - v * 20)); colliders = [*colliders, g]
    for c in colliders:
        co = to_obj(c, 'col'); co.modifiers.new('c', 'COLLISION'); co.collision.thickness_outer = thick; co.collision.cloth_friction = 8; cols.append(co)
    md = o.modifiers.new('cloth', 'CLOTH'); st = md.settings
    st.quality = quality; st.mass = mass; st.tension_stiffness = st.compression_stiffness = stiff; st.shear_stiffness = stiff; st.bending_stiffness = bend
    st.air_damping = 1.5; st.effector_weights.gravity = gravity; st.shrink_min = shrink
    if pressure: st.use_pressure = True; st.uniform_pressure_force = pressure
    if pin:
        vg = o.vertex_groups.new(name='pin')
        for i, v in enumerate(bm.verts):
            w = pin(v.co)
            if w > 0: vg.add([i], w, 'REPLACE')
        st.vertex_group_mass = 'pin'
    cs = md.collision_settings; cs.distance_min = thick; cs.use_self_collision = self_col; cs.self_distance_min = thick; cs.collision_quality = 3
    md.point_cache.frame_start = 1; md.point_cache.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    r = from_obj(o); sc.frame_set(1)
    for c in [o, *cols]: drop(c)
    return r


def cached(key, fn):
    """Remember a simulated shape between builds."""
    p = f'{WORK}/cache/{key}.npz'
    if os.path.exists(p) and not os.environ.get('HG_FRESH'):
        d = np.load(p, allow_pickle=True); bm = bmesh.new(); vs = [bm.verts.new(v) for v in d['v']]
        L = bm.loops.layers.uv.new('src'); k = 0
        for f, n in zip(np.split(d['f'], np.cumsum(d['n'])[:-1]), d['n']):
            face = bm.faces.new([vs[i] for i in f])
            for l in face.loops: l[L].uv = d['uv'][k]; k += 1
        return bm
    t = time.time(); bm = fn(); bm.verts.index_update(); L = bm.loops.layers.uv.get('src')
    os.makedirs(os.path.dirname(p), exist_ok=True)
    np.savez(p, v=np.array([v.co[:] for v in bm.verts]), f=np.array([v.index for f in bm.faces for v in f.verts]), n=np.array([len(f.verts) for f in bm.faces]),
             uv=np.array([l[L].uv[:] if L else (0, 0) for f in bm.faces for l in f.loops]))
    print(f'  sim {key}: {time.time() - t:.1f}s', flush=True); return bm


# ====================================================================== scans
class Scan:
    """A Poly Haven model, reduced, keeping its own textures."""
    def __init__(s, name, src, tris=3000, only=None, skip=None, scale=1.0, ry=0.0, density=1.0, tint=None, sat=None, val=None, rough=None, ground=True, origin='base', fit=None, swap=None, keep_uv=True, **extras):
        s.keep_uv = keep_uv
        USED.add(src); s.name, s.density, s.ground, s.extras = name, density, ground, extras
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=fetch.model(src))
        new = [o for o in bpy.data.objects if o not in before]; objs = []
        for o in new:
            if o.type != 'MESH': continue
            if (only and not any(k in o.name for k in only)) or (skip and any(k in o.name for k in skip)): continue
            me = o.data.copy(); me.transform(o.matrix_world); objs.append(link(o.name + '_', me))
        for o in new: bpy.data.objects.remove(o)
        select(objs); 
        if len(objs) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; me = o.data
        co = np.array([v.co[:] for v in me.vertices]); lo, hi = co.min(0), co.max(0)
        if fit: scale = fit / (hi[2] - lo[2])
        c = (lo + hi) / 2
        shift = Vector((-c[0], -c[1], -lo[2])) if origin == 'base' else Vector((-c[0], -c[1], -c[2])) if origin == 'center' else Vector((0, 0, 0)) if origin == 'keep' else Vector(origin)
        me.transform(Matrix.Rotation(ry, 4, 'Z') @ Matrix.Scale(scale, 4) @ Matrix.Translation(shift))
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5); bm.to_mesh(me); bm.free()
        n = sum(len(p.vertices) - 2 for p in me.polygons)
        if n > tris:
            md = o.modifiers.new('d', 'DECIMATE'); md.ratio = tris / n; md.use_collapse_triangulate = True
            dg = bpy.context.evaluated_depsgraph_get(); m2 = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
            o.modifiers.clear(); o.data = me = m2
        while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[-1])
        me.uv_layers[0].name = 'src'
        s.mats = []
        for i, m in enumerate(me.materials):
            m2 = m.copy(); m2.name = f'{name}_{i}'; me.materials[i] = m2; g = Graph.__new__(Graph); g.nt = m2.node_tree; g.N = g.nt.nodes; g.L = g.nt.links
            g.b = next(n for n in g.N if n.type == 'BSDF_PRINCIPLED')
            uvn = g.node('ShaderNodeUVMap', uv_map='src')
            for n in list(g.N):
                if n.type == 'TEX_IMAGE' and not n.inputs[0].links: g.L.new(uvn.outputs[0], n.inputs[0])
                if n.type == 'MAPPING' and not n.inputs[0].links: g.L.new(uvn.outputs[0], n.inputs[0])
            bc = g.b.inputs['Base Color']; cut = bool(g.b.inputs['Alpha'].links)
            src_c = bc.links[0].from_socket if bc.links else tuple(bc.default_value)
            if sat is not None or val is not None:
                h = g.node('ShaderNodeHueSaturation'); g.put(h.inputs['Color'], src_c); h.inputs['Saturation'].default_value = 1 if sat is None else sat; h.inputs['Value'].default_value = 1 if val is None else val; src_c = h.outputs[0]
            if tint: src_c = g.mix(1.0, src_c, tint, 'MULTIPLY')
            g.put(bc, src_c)
            if rough is not None:
                for l in list(g.b.inputs['Roughness'].links): g.L.remove(l)
                g.b.inputs['Roughness'].default_value = rough
            mm = Mat(m2.name, m2, cut=cut)
            if swap and swap(m.name, mm, g): pass
            MATS[m2.name] = mm; s.mats.append(mm)
        a = me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); a.data.foreach_set('vector', co)
        s.me = me; me.use_fake_user = True; bpy.data.objects.remove(o)

    def mesh(s): return s.me.copy(), s.mats


def select(objs):
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        if o: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


# ====================================================================== baking a pack
def arrays(me):
    me.calc_loop_triangles()
    nv, nl, nt = len(me.vertices), len(me.loops), len(me.loop_triangles)
    co = np.empty(nv * 3, np.float32); me.vertices.foreach_get('co', co)
    tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
    tm = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm)
    tp = np.empty(nt, np.int32); me.loop_triangles.foreach_get('polygon_index', tp)
    nr = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', nr)
    return co.reshape(-1, 3), tl, tv, tm, tp, nr.reshape(-1, 3)


def b2g(a): return np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)


def vert_ao(co, nr, tree, reach=0.5, rays=16, ground=True):
    dirs = [((math.sqrt((i + .5) / rays)) * math.cos(i * 2.4), (math.sqrt((i + .5) / rays)) * math.sin(i * 2.4), math.sqrt(1 - (i + .5) / rays)) for i in range(rays)]
    out = np.ones(len(co), np.float32)
    for i in range(len(co)):
        N = Vector(nr[i]); Tn = N.orthogonal().normalized(); B = N.cross(Tn); q = Vector(co[i]) + N * 0.004; hit = 0
        for x, y, z in dirs:
            d = Tn * x + B * y + N * z; h = tree.ray_cast(q, d, reach); t = h[3] if h[0] is not None else reach
            if ground and d.z < -1e-3: t = min(t, max(0, q.z) / -d.z)
            if t < reach: hit += 1 - t / reach
        out[i] = 1 - hit / rays
    return out


class Pack:
    def __init__(s, name, size=2048, ao=0.35, samples=24, margin=6):
        s.name, s.size, s.ao, s.samples, s.margin = name, size, ao, samples, margin; s.items = []
        s.only = [x for x in os.environ.get('HG_ONLY', '').split(',') if x]

    def want(s, name): return not s.only or any(name.startswith(o) for o in s.only)
    def add(s, p): s.items.append(p); return p

    def piece(s, name, **k):
        """Decorator-free guard: `if (m := P.piece('sofa')):`"""
        return s.add(Piece(name, **k)) if s.want(name) else None

    def bake(s, out, quality=82, nsize=None, msize=None, ao_in_col=0.35, preview=True, cut=False):
        sc = bpy.context.scene; t0 = time.time()
        objs, info = [], []
        x = 0.0
        for it in s.items:
            me, mats = it.mesh()
            co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
            lo, hi = co.min(0), co.max(0); off = Vector((x - lo[0], 0, 0 if it.ground else 5 - lo[2])); x += hi[0] - lo[0] + 1.5
            o = link(it.name, me); o.location = off; objs.append(o); info.append((it, mats, off, lo, hi))
        # unwrap everything that bakes into one atlas
        bake_objs = []
        for o, (it, mats, *_ ) in zip(objs, info):
            me = o.data; me.uv_layers.new(name='atlas'); me.uv_layers.active = me.uv_layers['atlas']
            flags = [not mats[p.material_index].slot for p in me.polygons]
            if any(flags): bake_objs.append(o)
            for p, f in zip(me.polygons, flags): p.select = f
            for v in me.vertices: v.select = False
            for e in me.edges: e.select = False
            for p, f in zip(me.polygons, flags):
                if f:
                    for vi in p.vertices: me.vertices[vi].select = True
        if bake_objs:
            own = []
            for o, (it, *_ ) in zip(objs, info):
                if o in bake_objs and getattr(it, 'keep_uv', False):
                    uv = o.data.uv_layers['src'].data; a = np.empty(len(uv) * 2, np.float32); uv.foreach_get('uv', a); o.data.uv_layers['atlas'].data.foreach_set('uv', a)
                elif o in bake_objs: own.append(o)
            if own:
                select(own); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE')
                bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
                bpy.ops.object.mode_set(mode='OBJECT')
            select(bake_objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE')
            bpy.ops.uv.select_all(action='SELECT')
            bpy.ops.uv.average_islands_scale()
            bpy.ops.object.mode_set(mode='OBJECT')
            for o, (it, *_ ) in zip(objs, info):
                if it.density != 1 and o in bake_objs:
                    uv = o.data.uv_layers['atlas'].data; a = np.empty(len(uv) * 2, np.float32); uv.foreach_get('uv', a); uv.foreach_set('uv', a * it.density)
            select(bake_objs); bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.uv.select_all(action='SELECT')
            bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=s.margin / s.size, shape_method='CONCAVE')
            bpy.ops.object.mode_set(mode='OBJECT')
            print(f'unwrapped in {time.time() - t0:.0f}s', flush=True)
            s._bake(objs, info, x, out, quality, nsize or s.size, msize or s.size // 2, ao_in_col, cut)
        # extract
        nodes = []
        for o, (it, mats, off, lo, hi) in zip(objs, info):
            me = o.data; co, tl, tv, tm, tp, nr = arrays(me)
            uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['atlas'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
            P, N = b2g(co), b2g(nr); parts = []; groups = {}
            for i, m in enumerate(mats): groups.setdefault(m.slot or ('cut' if m.cut else 'two' if m.two else 'atlas'), []).append(i)
            ao = None
            if any(m.slot for m in mats):
                vn = np.empty(len(co) * 3, np.float32); me.vertices.foreach_get('normal', vn)
                tree = BVHTree.FromPolygons([Vector(c) for c in co], tv.reshape(-1, 3).tolist())
                ao = vert_ao(co, vn.reshape(-1, 3), tree, 0.4, 12, it.ground)
            for gname, ids in groups.items():
                sel = np.isin(tm, ids); L = tl.reshape(-1, 3)[sel].reshape(-1); V = tv.reshape(-1, 3)[sel].reshape(-1)
                if not len(L): continue
                p, n = P[V], N[L]
                if gname in ('atlas', 'cut', 'two'): w = glb.weld(p, n, np.stack([uv[L, 0], 1 - uv[L, 1]], 1))
                else:
                    fn = n.reshape(-1, 3, 3).mean(1); ax = np.abs(fn).argmax(1).repeat(3)
                    u2 = np.where(ax[:, None] == 0, p[:, [2, 1]], np.where(ax[:, None] == 1, p[:, [0, 2]], p[:, [0, 1]]))
                    c = (0.35 + 0.65 * ao[V])[:, None].repeat(3, 1); w = glb.weld(p, n, u2, c)
                w['mat'] = gname; parts.append(w)
            g0, g1 = b2g(np.array([lo, hi])); a, b = np.minimum(g0, g1), np.maximum(g0, g1)
            nodes.append({'name': it.name, 'parts': parts, 'extras': {'lo': [round(float(v), 3) for v in a], 'hi': [round(float(v), 3) for v in b], **it.extras}})
            print(f'  {it.name:18s} {len(tm):6d} tris  {np.round(b - a, 2)}')
        if s.only: out = f'{WORK}/{s.name}_test'
        glb.write(out + '.glb', nodes, {'pack': s.name})
        if preview: s._preview(objs, info)
        rec = f'{WORK}/{s.name}.used.json'; json.dump(sorted(USED), open(rec, 'w'))
        print(f'{s.name} done in {time.time() - t0:.0f}s')

    def _bake(s, objs, info, width, out, quality, nsize, msize, ao_in_col, cut):
        sc = bpy.context.scene; S = s.size
        if s.only: out = f'{WORK}/{s.name}_test'; S = min(S, 1024); nsize = min(nsize, S); msize = min(msize, S)
        # one joined copy bakes far faster than many objects
        cps = []
        for o in objs:
            c = link(o.name + '_b', o.data.copy()); c.location = o.location; cps.append(c); o.hide_render = True
        select(cps)
        if len(cps) > 1: bpy.ops.object.join()
        J = bpy.context.view_layer.objects.active; J.data.uv_layers.active = J.data.uv_layers['atlas']; J.data.uv_layers['atlas'].active_render = True
        mats = [m for m in J.data.materials]
        dummy = bpy.data.images.new('dummy', 8, 8)
        def target(img):
            for m in mats:
                nt = m.node_tree; n = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'
                n.image = dummy if m.name.startswith('slot:') else img; nt.nodes.active = n
        def bsdf(m): return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        def outn(m): return next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL')
        def emit(fn):
            for m in mats:
                nt = m.node_tree; e = nt.nodes.get('EM') or nt.nodes.new('ShaderNodeEmission'); e.name = 'EM'
                for l in list(e.inputs[0].links): nt.links.remove(l)
                v = fn(m, bsdf(m), nt)
                if isinstance(v, bpy.types.NodeSocket): nt.links.new(v, e.inputs[0])
                else: e.inputs[0].default_value = v
                nt.links.new(e.outputs[0], outn(m).inputs[0])
        def src(sock):
            if sock.links: return sock.links[0].from_socket
            v = sock.default_value; return (v, v, v, 1) if isinstance(v, float) else tuple(v)
        def rm(m, b, nt):
            c = nt.nodes.new('ShaderNodeCombineColor')
            for i, k in ((0, 'Alpha'), (1, 'Roughness'), (2, 'Metallic')):
                v = src(b.inputs[k])
                if isinstance(v, tuple): c.inputs[i].default_value = v[0]
                else: nt.links.new(v, c.inputs[i])
            return c.outputs[0]
        def run(kind, name, float_=False, samples=4):
            img = bpy.data.images.new(name, S, S, alpha=False, float_buffer=float_)
            if kind != 'col': img.colorspace_settings.name = 'Non-Color'
            target(img); sc.cycles.samples = samples; sc.render.bake.margin = s.margin + 4; sc.render.bake.use_clear = True
            t = time.time(); bpy.ops.object.bake(type={'col': 'EMIT', 'rm': 'EMIT', 'n': 'NORMAL', 'ao': 'AO'}[kind], margin=s.margin + 4)
            a = np.empty(S * S * 4, np.float32); img.pixels.foreach_get(a); print(f'  baked {name} in {time.time() - t:.0f}s', flush=True)
            return a.reshape(S, S, 4)[::-1, :, :3].copy()
        sc.cycles.use_denoising = False; sc.cycles.max_bounces = 2
        emit(lambda m, b, nt: src(b.inputs['Base Color'])); col = run('col', 'col', samples=6)
        emit(rm); rmv = run('rm', 'rm', samples=3)
        for m in mats: m.node_tree.links.new(bsdf(m).outputs[0], outn(m).inputs[0])
        nor = run('n', 'nor', samples=8)
        g = bpy.data.meshes.new('g'); g.from_pydata([(-5, -10, -0.002), (width + 5, -10, -0.002), (width + 5, 10, -0.002), (-5, 10, -0.002)], [], [(0, 1, 2, 3)]); G = link('g', g)
        sc.world.light_settings.distance = s.ao
        ao = run('ao', 'ao', samples=s.samples)[:, :, 0]
        drop(G); drop(J)
        for o in objs: o.hide_render = False
        npz = f'{WORK}/{s.name}_maps.npz'; np.savez(npz, col=col, rm=rmv, nor=nor, ao=ao)
        dst = out if os.path.isabs(out) else os.path.join(glb.ASSETS, out); s.dst = dst
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        subprocess.run([PY, os.path.join(HERE, 'maps.py'), npz, dst, str(nsize), str(msize), str(quality), str(ao_in_col), '1' if cut else '0'], check=True)

    def _preview(s, objs, info, cell=320):
        """A contact sheet of every piece with its baked maps."""
        sc = bpy.context.scene
        if hasattr(s, 'dst'):
            for kind in ('atlas', 'cut'):
                m = bpy.data.materials.new('pv_' + kind); g = Graph(m); uvn = g.node('ShaderNodeUVMap', uv_map='atlas').outputs[0]
                c = g.img(s.dst + '_c.webp', uvn, box=False); g.put(g.b.inputs['Base Color'], c.outputs[0])
                if kind == 'cut': g.put(g.b.inputs['Alpha'], c.outputs[1])
                mm = g.sep(g.img(s.dst + '_m.webp', uvn, True, False).outputs[0]); g.put(g.b.inputs['Roughness'], mm[1]); g.put(g.b.inputs['Metallic'], mm[2])
                nm = g.node('ShaderNodeNormalMap', uv_map='atlas'); g.put(nm.inputs['Color'], g.img(s.dst + '_n.webp', uvn, True, False).outputs[0]); g.put(g.b.inputs['Normal'], nm.outputs[0])
                for o, (it, mats, *_ ) in zip(objs, info):
                    for i, mt in enumerate(mats):
                        if not mt.slot and (mt.cut == (kind == 'cut')): o.data.materials[i] = m
        w = sc.world; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.55, 0.58, 0.62, 1); bg.inputs[1].default_value = 0.8
        sun = link('sun', None) if False else bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun)
        sun.data.energy = 3; sun.data.angle = 0.2; sun.rotation_euler = (math.radians(50), 0, math.radians(35))
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60
        sc.render.resolution_x = sc.render.resolution_y = cell; sc.cycles.samples = 12; sc.cycles.use_denoising = True; sc.render.film_transparent = False
        sc.view_settings.view_transform = 'AgX'
        d = f'{WORK}/pv_{s.name}'; os.makedirs(d, exist_ok=True)
        for f in os.listdir(d): os.remove(os.path.join(d, f))
        for i, (o, (it, mats, off, lo, hi)) in enumerate(zip(objs, info)):
            for q in objs: q.hide_render = q is not o
            c = Vector((lo + hi) / 2) + off; r = float(np.linalg.norm(hi - lo)) / 2
            dirv = Vector(it.extras.get('pv', (0.6, -1, 0.45))).normalized()
            cam.location = c + dirv * r * 3.6; cam.rotation_euler = (-dirv).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = f'{d}/{i:03d}_{it.name}.png'; bpy.ops.render.render(write_still=True)
        subprocess.run([PY, os.path.join(HERE, 'maps.py'), 'sheet', d, f'{WORK}/{s.name}.jpg'], check=True)
