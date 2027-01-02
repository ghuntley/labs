"""Modelling kit on top of Blender's bmesh. Coordinates are game space (Y up)."""
import os, sys, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector, Euler
import geo
from geo import hexc, norm
from pack import Pack, OUT, WORK, save_img

# metres per texture repeat
SCALE = dict(floor=2.0, planks=2.0, wood=1.2, darkwood=1.2, plaster=2.5, oldplaster=2.5, stone=1.6, fieldstone=2.2, cragrock=8, brick=2.0, siding=2.0, oldsiding=2.0,
             shingle=2.5, rock=4, marble=3, granite=3, concrete=4, smooth=4, facade=6, blocks=4, checker=2, metal=2, linen=0.6, velvet=0.6,
             leather=0.8, carpet=1.5, quilt=1.2, curtain=0.8, wallpaper=1.5, windows=24, panel=2, pinebark=2, bark=2, fur=0.5, soil=2,
             hull=6, hull2=6, rust=3, grime=3, plate=2, corrugated=3, tiles=1.5, terrazzo=2, mosaic=3, cobble=2.5, rooftile=2.5, greytiles=3, sandstone=4, mud=3, sand=3, regolith=4, regolith2=4, cracked=3, tracks=3)


def M(at=(0, 0, 0), rot=(0, 0, 0), s=1):
    s = (s, s, s) if np.isscalar(s) else s
    return Matrix.Translation(at) @ Euler([math.radians(a) for a in rot], 'YXZ').to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1))


class Model:
    def __init__(s, name):
        s.name = name; s.chunks = []; s.stack = [Matrix.Identity(4)]; s.marks = {}; s.col = []

    # ---- transforms
    def push(s, at=(0, 0, 0), rot=(0, 0, 0), sc=1): s.stack.append(s.stack[-1] @ M(at, rot, sc)); return s
    def pop(s): s.stack.pop()
    def __call__(s, at=(0, 0, 0), rot=(0, 0, 0), sc=1):
        m = s
        class C:
            def __enter__(c): m.push(at, rot, sc); return m
            def __exit__(c, *a): m.pop()
        return C()
    def mark(s, n, at): s.marks[n] = [round(c, 3) for c in (s.stack[-1] @ Vector(at))]
    def solid(s, c, size):
        """Collision box (axis aligned after transform)."""
        pts = np.array([s.stack[-1] @ Vector((c[0] + i * size[0] / 2, c[1] + j * size[1] / 2, c[2] + k * size[2] / 2)) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)])
        s.col.append([round(float(x), 2) for x in (*pts.min(0), *pts.max(0))])

    def _emit(s, bm, mat, col, xf, uvmode='box', uvs=1.0, smooth=False):
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.transform(s.stack[-1] @ xf); bm.normal_update()
        if (s.stack[-1] @ xf).determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.normal_update()
        uvl = bm.loops.layers.uv.active
        sc = SCALE.get(mat, 1.0) * uvs
        P, N, U = [], [], []
        off = (len(s.chunks) * 0.37) % 1
        for f in bm.faces:
            fn = f.normal; ax = max(range(3), key=lambda i: abs(fn[i]))
            for l in f.loops:
                p = l.vert.co; n = l.vert.normal if (smooth or f.smooth) else fn
                P.append(p[:]); N.append(n[:])
                if uvmode == 'keep' and uvl: U.append(l[uvl].uv[:])
                elif ax == 0: U.append((-p.z * (1 if fn.x > 0 else -1) / sc + off, p.y / sc))
                elif ax == 1: U.append((p.x / sc + off, -p.z / sc))
                else: U.append((p.x * (1 if fn.z > 0 else -1) / sc + off, p.y / sc))
        bm.free()
        if P: s.chunks.append((mat, np.array(P), np.array(N), np.array(U), np.tile(hexc(col) if isinstance(col, str) else np.asarray(col, float), (len(P), 1))))
        return s

    def box(s, c, size, mat='wood', col='#ffffff', bev=0.0, rot=(0, 0, 0), seg=1, taper=None, uvs=1.0):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
            if taper and v.co.y > 0: v.co.x *= taper[0]; v.co.z *= taper[1]
        if bev > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, min(size) * 0.45), segments=seg, profile=0.5, affect='EDGES')
        return s._emit(bm, mat, col, M(c, rot), uvs=uvs)

    def slab(s, x0, y0, z0, x1, y1, z1, mat='wood', col='#ffffff', bev=0.0, **kw):
        return s.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), mat, col, bev, **kw)

    def raw(s, g, mat='wood', col='#ffffff', at=(0, 0, 0), rot=(0, 0, 0), sc=1, uv='box', uvs=1.0, smooth=True, nrm=None, cols=None):
        v, t, u = g; v = np.asarray(v, float); t = np.asarray(t, int); u = np.asarray(u, float)
        X = np.array(s.stack[-1] @ M(at, rot, sc))
        w = v @ X[:3, :3].T + X[:3, 3]
        if np.linalg.det(X[:3, :3]) < 0: t = t[:, ::-1]
        fn = np.cross(w[t[:, 1]] - w[t[:, 0]], w[t[:, 2]] - w[t[:, 0]]); keep = np.linalg.norm(fn, axis=1) > 1e-12; t, fn = t[keep], fn[keep]
        if not len(t): return s
        if nrm is not None: n = norm(np.asarray(nrm) @ np.linalg.inv(X[:3, :3]))[t].reshape(-1, 3)
        elif smooth: n = geo.seam_normals(w, t)[t].reshape(-1, 3)
        else: n = np.repeat(norm(fn), 3, 0)
        P = w[t].reshape(-1, 3); k = SCALE.get(mat, 1.0)
        if uv == 'keep': U = u[t].reshape(-1, 2) * uvs
        else:
            ax = np.abs(fn).argmax(1); Q = w[t]
            U = np.where((ax == 0)[:, None, None], Q[..., [2, 1]], np.where((ax == 1)[:, None, None], Q[..., [0, 2]], Q[..., [0, 1]])).reshape(-1, 2) / (k * uvs)
        C = np.asarray(cols)[t].reshape(-1, 3) if cols is not None else np.tile(hexc(col) if isinstance(col, str) else np.asarray(col, float), (len(P), 1))
        s.chunks.append((mat, P, n, U, C)); return s

    def lathe(s, prof, at=(0, 0, 0), mat='wood', col='#ffffff', seg=16, rot=(0, 0, 0), sc=1, **kw):
        pr = np.asarray(prof, float); g = geo.lathe(pr, seg, **kw)
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))]); k = SCALE.get(mat, 1.0)
        u = g[2].copy(); u[:, 0] *= 2 * np.pi * pr[:, 0].mean() / k; u[:, 1] = np.tile(L / k, seg + 1)
        return s.raw((g[0], g[1], u), mat, col, at, rot, sc, uv='keep')

    def cyl(s, at, r, h, mat='wood', col='#ffffff', seg=12, r2=None, rot=(0, 0, 0), caps=True):
        r2 = r if r2 is None else r2
        side = geo.lathe([(r, 0), (r2, h)], seg); k = SCALE.get(mat, 1.0)
        s.raw((side[0], side[1], side[2] * [2 * np.pi * r / k, h / k]), mat, col, at, rot, uv='keep')
        if caps:
            for rr, y, up in ((r, 0, False), (r2, h, True)):
                if rr <= 0: continue
                a = np.linspace(0, 2 * np.pi, seg, endpoint=False); v = np.concatenate([[[0, y, 0]], np.stack([np.sin(a) * rr, np.full(seg, y), np.cos(a) * rr], 1)])
                i = np.arange(seg); t = np.stack([np.zeros(seg, int), 1 + i, 1 + (i + 1) % seg], 1)
                s.raw((v, t if up else t[:, ::-1], v[:, [0, 2]] / k), mat, col, at, rot, uv='keep', smooth=False)
        return s

    def ball(s, at, r, mat='plain', col='#ffffff', seg=12, rot=(0, 0, 0), bump=0.0, seed=0):
        r = (r, r, r) if np.isscalar(r) else r
        v, t, u = geo.ellipsoid((0, 0, 0), r, seg, max(4, seg // 2))
        if bump: v = v * (1 + bump * geo.noise3(norm(v) * 1.5, seed))[:, None]
        return s.raw((v, t, u), mat, col, at, rot)

    def tube(s, pts, r, mat='wood', col='#ffffff', seg=8, caps=True, n=0, flat=1.0, up=(0, 1, 0)):
        pts = np.asarray(pts, float)
        if n:
            rr = np.broadcast_to(np.asarray(r, float), (len(pts),)); r = np.interp(np.linspace(0, len(pts) - 1, n), np.arange(len(pts)), rr); pts = geo.spline(pts, n)
        v, t, u = geo.tube(pts, r, seg, caps=caps, flat=flat, up=up)
        L = np.linalg.norm(np.diff(pts, axis=0), axis=1).sum(); k = SCALE.get(mat, 1.0)
        return s.raw((v, t, u[:, ::-1] * [2 * np.pi * np.mean(r) / k, L / k]), mat, col, uv='keep')

    def prism(s, poly, depth, mat='wood', col='#ffffff', at=(0, 0, 0), rot=(0, 0, 0), bev=0.0):
        """Extrude an XY polygon along Z, centred."""
        bm = bmesh.new(); vs = [bm.verts.new((x, y, -depth / 2)) for x, y in poly]; f = bm.faces.new(vs)
        r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, depth))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=1, affect='EDGES')
        return s._emit(bm, mat, col, M(at, rot))

    def quad(s, c, w, h, mat='plain', col='#ffffff', rot=(0, 0, 0), uv=(0, 0, 1, 1)):
        """A card facing +Z."""
        v = np.array([[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]])
        u = np.array([[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]])
        return s.raw((v, [[0, 1, 2], [0, 2, 3]], u), mat, col, c, rot, uv='keep', smooth=False)

    def hull(s, secs, mat='hull', col='#ffffff', n=24, seg=24, at=(0, 0, 0), rot=(0, 0, 0), uvs=1.0, soft=1.0, arc=None):
        """A body lofted along z through sections (z, half width, top, bottom, y centre, squareness)."""
        from scipy import ndimage
        S = np.array([list(q) + [0, 1][len(q) - 4:] if len(q) < 6 else list(q) for q in secs], float)
        zs = np.linspace(S[0, 0], S[-1, 0], n)
        C = [np.interp(zs, S[:, 0], S[:, i]) for i in range(1, 6)]
        if soft: C = [ndimage.gaussian_filter1d(c, soft, mode='nearest') for c in C]
        a = np.linspace(0, 2 * np.pi, seg + 1) if arc is None else np.linspace(arc[0], arc[1], seg + 1)
        G = np.zeros((seg + 1, n, 3))
        for j in range(n):
            w, tp, bt, y, sq = [c[j] for c in C]; e = 1 / sq; sx, sy = np.sin(a), np.cos(a)
            G[:, j] = np.stack([w * np.sign(sx) * np.abs(sx) ** e, y + np.where(sy > 0, tp, bt) * np.sign(sy) * np.abs(sy) ** e, np.full_like(a, zs[j])], 1)
        v, t, u = geo.grid(G)
        mid = G[:, n // 2].mean(0); k = t[len(t) // 4]
        fn = np.cross(v[k[1]] - v[k[0]], v[k[2]] - v[k[0]])
        if fn @ ((v[k].mean(0) - [0, C[3][n // 2], 0]) * [1, 1, 0]) < 0: t = t[:, ::-1]
        sc = SCALE.get(mat, 1.0) * uvs; per = np.pi * (np.mean(C[0]) + np.mean(C[1]))
        u = np.stack([u[:, 0] * per / sc, np.tile(zs, seg + 1) / sc], 1)
        return s.raw((v, t, u), mat, col, at, rot, uv='keep')

    def ring(s, at, R, r, mat='steel', col='#ffffff', seg=32, k=8, rot=(0, 0, 0), flat=1.0, sc=1):
        return s.raw(geo.torus((0, 0, 0), R, r, seg, k, flat=flat), mat, col, at, rot, sc)

    def rbox(s, c, size, r, mat='gloss', col='#ffffff', rot=(0, 0, 0), n=3):
        return s.raw(geo.rbox((0, 0, 0), np.asarray(size) / 2, r, n), mat, col, c, rot)

    def cloth(s, c, w, d, drop=0.2, mat='linen', col='#ffffff', n=16, wave=0.02, seed=0, over=0.0):
        """Cloth draped over a w x d top centred at c."""
        W, D = w + 2 * drop, d + 2 * drop
        x, z = np.meshgrid(np.linspace(-W / 2, W / 2, n), np.linspace(-D / 2, D / 2, n), indexing='ij')
        ox = np.maximum(np.abs(x) - w / 2, 0); oz = np.maximum(np.abs(z) - d / 2, 0); o = np.maximum(ox, oz)
        px = np.sign(x) * np.minimum(np.abs(x), w / 2) + np.sign(x) * (1 - np.exp(-ox * 20)) * 0.03; pz = np.sign(z) * np.minimum(np.abs(z), d / 2) + np.sign(z) * (1 - np.exp(-oz * 20)) * 0.03
        P = np.stack([px, -o, pz], -1); nz = geo.noise3(P * 3, seed)
        P[..., 1] += nz * wave * 0.5 + 0.005; P[..., 0] += np.sign(x) * (ox > 0) * np.sin(z * 25) * wave; P[..., 2] += np.sign(z) * (oz > 0) * np.sin(x * 25) * wave
        v, t, _ = geo.grid(P, flip=True); k = SCALE.get(mat, 1.0)
        return s.raw((v, t, np.stack([x.ravel(), z.ravel()], 1) / k), mat, col, c, uv='keep')

    def drape(s, c, w, h, mat='curtain', col='#ffffff', folds=6, amp=0.04, rot=(0, 0, 0)):
        x, y = np.meshgrid(np.linspace(-w / 2, w / 2, folds * 6 + 1), np.linspace(-h / 2, h / 2, 6), indexing='ij')
        P = np.stack([x, y, np.sin(x / w * folds * 6.283) * amp * (1.2 - 0.4 * (y / h + .5))], -1); v, t, _ = geo.grid(P); k = SCALE.get(mat, 1.0)
        return s.raw((v, t, np.stack([x.ravel() * 1.3, y.ravel()], 1) / k), mat, col, c, rot, uv='keep')


def to_object(m):
    """Join a Model's chunks into one Blender object with a material slot per surface."""
    mats = sorted({c[0] for c in m.chunks}); ch = sorted(m.chunks, key=lambda c: mats.index(c[0]))
    P = np.concatenate([c[1] for c in ch]); N = np.concatenate([c[2] for c in ch]); U = np.concatenate([c[3] for c in ch]); C = np.concatenate([c[4] for c in ch])
    mi = np.concatenate([np.full(len(c[1]) // 3, mats.index(c[0])) for c in ch])
    ob = bl.mesh_obj(m.name, P, np.arange(len(P)).reshape(-1, 3), uv=U, nrm=N)
    for n in mats: ob.data.materials.append(bl.material(n))
    ob.data.polygons.foreach_set('material_index', mi.astype(np.int32))
    return ob, dict(P=P, N=N, U=U, C=C, mi=mi, mats=mats)


NOAO = {'glow', 'glass', 'leaf', 'screen', 'fire', 'clear', 'lamp', 'lit'}


def bake(m, d, dist=None, ground=True, rays=16):
    P, N = d['P'], d['N']; T = np.arange(len(P)).reshape(-1, 3)
    ext = np.ptp(P, 0).max(); dist = dist or float(np.clip(ext * 0.25, 0.15, 6))
    skip = np.array([d['mats'][i] in NOAO for i in d['mi']])
    key = np.concatenate([np.round(P * 500), np.round(N * 8)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    occ_t = T[~skip]
    ov, ot = P, occ_t
    if ground:
        g = len(P); e = ext * 2; y = P[:, 1].min() - 0.002
        ov = np.concatenate([P, [[-e, y, -e], [e, y, -e], [e, y, e], [-e, y, e]]]); ot = np.concatenate([occ_t, [[g, g + 1, g + 2], [g, g + 2, g + 3]]])
    # sample slightly inside each face so corners shared by walls are not buried
    cen = np.repeat(P[T].mean(1), 3, 0)[first]
    q = P[first] + (cen - P[first]) * 0.08
    ao = bl.ao_rays(q, N[first], None, rays=rays, dist=dist, occluders=(ov, ot), bias=max(0.002, dist * 0.01)) if len(occ_t) else np.ones(len(first))
    ao = (0.35 + 0.65 * ao)[inv]; ao[np.repeat(skip, 3)] = 1
    d['ao'] = ao


def export(name, models, preview=False, **kw):
    pk = Pack(kind='kit', models={}); allP, allN, allU, allC, allT, allF = [], [], [], [], [], []; vo = io = 0
    for m in models:
        ob, d = to_object(m)
        bake(m, d, **{**kw, **getattr(m, 'bake', {})})
        P, N, U, C, ao = d['P'], d['N'], d['U'], d['C'], d['ao']
        key = np.concatenate([np.round(P * 2000), np.round(N * 100), np.round(U * 512), np.round(C * 255), np.round(ao * 255)[:, None]], 1).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        groups = []; start = 0
        for i, mt in enumerate(d['mats']):
            cnt = int((d['mi'] == i).sum()) * 3; groups.append([mt, io + start, cnt]); start += cnt
        lo, hi = P.min(0), P.max(0)
        pk.meta['models'][m.name] = dict(g=groups, lo=[round(float(x), 3) for x in lo], hi=[round(float(x), 3) for x in hi], v=[vo, len(first)],
                                         **({'marks': m.marks} if m.marks else {}), **({'col': m.col} if m.col else {}))
        allF.append(np.array([d['mats'][i].startswith('scan') for i in d['mi']])[first // 3]); allP.append(P[first]); allN.append(N[first]); allU.append(U[first]); allC.append(np.concatenate([C[first], ao[first, None]], 1)); allT.append(inv + vo)
        vo += len(first); io += len(inv)
        if preview: m.ob = ob; m.d = d
        else: bpy.data.objects.remove(ob)
        print(f'  {m.name}: {len(inv)//3} tris', flush=True)
    P = np.concatenate(allP)
    pk.quant('pos', P); pk.nrm('nrm', np.concatenate(allN))
    U = np.concatenate(allU); fine = np.concatenate(allF)  # atlas coordinates need a finer step
    pk.add('uv', np.round(np.where(fine[:, None], np.clip(U, 0, 1) * 32000, np.clip(U, -250, 250) * 128)), 'i2')
    pk.add('col', np.round(np.clip(np.concatenate(allC), 0, 1) * 255), 'u1'); pk.idx('tri', np.concatenate(allT))
    os.makedirs(f'{OUT}/kit', exist_ok=True); pk.save(f'kit/{name}.bin')
    if preview: sheet(name, models)


def sheet(name, models):
    cols = math.ceil(math.sqrt(len(models) * 1.5))
    for i, m in enumerate(models):
        d = m.d; lo, hi = d['P'].min(0), d['P'].max(0); k = 1.6 / np.ptp(d['P'], 0).max()
        c = (lo + hi) / 2; x, y = (i % cols) * 2.2, -(i // cols) * 2.2
        m.ob.matrix_world = Matrix.Translation(bl.B(x, y, 0)) @ Matrix.Rotation(math.radians(18), 4, 'X') @ Matrix.Rotation(math.radians(-35), 4, 'Z') @ Matrix.Scale(k, 4) @ Matrix.Translation(-bl.B(*c))
        ca = m.ob.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
        ca.data.foreach_set('color', np.concatenate([(d['C'] ** 2.2) * d['ao'][:, None], np.ones((len(d['P']), 1))], 1).astype(np.float32).ravel())
    for mat in bpy.data.materials:
        nt = mat.node_tree; p = nt.nodes['Principled BSDF']; vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'c'
        f = f'{OUT}/tex/{mat.name}.webp'
        if os.path.exists(f) or mat.name == 'leaf':
            tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(f if mat.name != 'leaf' else f'{OUT}/tex/foliage.webp', check_existing=True)
            mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
            nt.links.new(tx.outputs[0], mx.inputs[6]); nt.links.new(vc.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], p.inputs['Base Color'])
            if mat.name == 'leaf': nt.links.new(tx.outputs[1], p.inputs['Alpha'])
        else: nt.links.new(vc.outputs[0], p.inputs['Base Color'])
    rows = math.ceil(len(models) / cols); c = np.array([(cols - 1) * 1.1, -(rows - 1) * 1.1, 0]); r = max(cols * 2.2, rows * 2.2 * 1.5)
    bl.preview(f'{WORK}/kit_{name}.png', c + np.array([0, 0, r * 1.25]), c, 40, (1500, 1000), 12)
