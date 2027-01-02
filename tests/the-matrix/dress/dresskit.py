"""Blender helpers for micro-bevels, panel seams, trim and greebles. Import from any build script:

    import sys, os
    sys.path.insert(0, os.path.join(REPO, 'tests/the-matrix/dress')); import dresskit as dk

    dk.bevel(obj, 0.004)                          # micro-bevel hard edges, keep faces flat-shaded looking
    dk.bevel_all(0.003, max_tris=20000)           # every hard-edged mesh in the scene, within a budget
    dk.panels('hull', origin, right, up, 4, 2.5, mat, cols=4, rows=2)
    dk.seams(obj, 'x', every=1.2)                 # grooves cut across an existing mesh
    dk.recess(obj, 0.03, 0.01)                    # inset panels
    dk.trim('skirting', [(0,0,0), (4,0,0), (4,0,3)], 'skirting', mat)
    dk.greebles('plant', origin, right, up, 1.2, 0.8, [mat_a, mat_b], seed=3)
    dk.cable('drop', a, b, sag=0.3, r=0.01, mat=m); dk.pipe_run('riser', pts, 0.04, mat)

Positions given to the builders are in game space (Y up), like mxb and mxb_ext. `mat` may be a
Blender material or a library id such as 'metal_dark'. Functions ending in _bm work on bmesh data
in whatever space it is in. Everything is deterministic for a given seed.
"""
import bpy, bmesh, math, random, os, sys
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

_here = os.path.dirname(os.path.abspath(__file__))
for _p in ('../tools', '../gfx'):
    _p = os.path.normpath(os.path.join(_here, _p))
    if _p not in sys.path:
        sys.path.append(_p)


def G(x, y=None, z=None):
    """Game -> Blender coordinates."""
    if y is None:
        x, y, z = x
    return Vector((x, -z, y))


def material(m):
    if m is None or not isinstance(m, str):
        return m
    got = bpy.data.materials.get(m) or bpy.data.materials.get('lib_' + m)
    if got:
        return got
    try:
        import mxb_ext
        return mxb_ext.lib(m)
    except Exception:
        import mxb
        return mxb.lib(m)


# ------------------------------------------------------------------ bmesh core
def sharp_edges(bm, angle=40, convex_only=False, min_len=0.0):
    lim = math.radians(angle); out = []
    for e in bm.edges:
        if len(e.link_faces) != 2:
            continue
        if e.calc_face_angle(0) < lim or (min_len and e.calc_length() < min_len):
            continue
        if convex_only and not e.is_convex:
            continue
        out.append(e)
    return out


def bevel_bm(bm, width=0.004, segments=1, angle=40, profile=0.5, convex_only=False, edges=None, clamp=True):
    """Bevel hard edges. Returns the new faces."""
    if width <= 0:
        return []
    bm.normal_update()
    es = sharp_edges(bm, angle, convex_only) if edges is None else edges
    if not es:
        return []
    r = bmesh.ops.bevel(bm, geom=list(es), offset=width, offset_type='OFFSET', segments=segments, profile=profile,
                        affect='EDGES', clamp_overlap=clamp, loop_slide=True, miter_outer='SHARP')
    bm.normal_update()
    return r['faces']


def corner_normals(bm, angle=50, weighted=True, flat=None):
    """Per-loop normals {(face index, loop i): Vector}. With `weighted`, large faces dominate, so a
    chamfer shades as a rounded edge while the faces beside it stay flat (hardened normals).
    `flat`: optional set of faces that keep their own normal."""
    bm.normal_update(); bm.faces.index_update(); bm.faces.ensure_lookup_table()
    lim = math.cos(math.radians(angle))
    area = {f.index: f.calc_area() for f in bm.faces}
    out = {}
    for f in bm.faces:
        fn = f.normal
        for i, l in enumerate(f.loops):
            if flat is not None and f in flat:
                out[(f.index, i)] = fn.copy(); continue
            acc = Vector((0, 0, 0))
            for g in l.vert.link_faces:
                if g.normal.dot(fn) < lim and not (weighted and g.normal.dot(fn) > 0.5):
                    continue
                if weighted:
                    w = area[g.index] ** 2 + 1e-14
                else:
                    w = 1.0
                    for gl in g.loops:
                        if gl.vert is l.vert:
                            w = gl.calc_angle(); break
                acc += g.normal * w
            out[(f.index, i)] = acc.normalized() if acc.length > 1e-20 else fn.copy()
    return out


def box_bm(bm, c, s, M=None):
    """Axis box centred at c with size s, optionally transformed by matrix M."""
    r = bmesh.ops.create_cube(bm, size=1.0)
    T = Matrix.Translation(Vector(c)) @ Matrix.Diagonal((*s, 1))
    if M is not None:
        T = M @ T
    bmesh.ops.transform(bm, matrix=T, verts=r['verts'])
    return r['verts']


def faces_of(verts):
    return list({f for v in verts for f in v.link_faces})


def inset_bm(bm, faces, border=0.02, depth=-0.005):
    """Recess (depth < 0) or raise a panel inside each face."""
    return bmesh.ops.inset_individual(bm, faces=list(faces), thickness=border, depth=depth, use_even_offset=True)['faces']


def groove_bm(bm, co, no, width=0.006, depth=0.004, faces=None):
    """Cut a V-groove where the plane (co, no) crosses the mesh."""
    co, no = Vector(co), Vector(no).normalized()
    def geom():
        if faces is None:
            return bm.verts[:] + bm.edges[:] + bm.faces[:]
        fs = [f for f in faces if f.is_valid]
        return list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
    for o in (-width / 2, width / 2, 0):
        r = bmesh.ops.bisect_plane(bm, geom=geom(), plane_co=co + no * o, plane_no=no, dist=1e-5)
        if faces is not None:
            faces = list(set(f for f in faces if f.is_valid) | {g for g in r['geom'] if isinstance(g, bmesh.types.BMFace)})
    bm.normal_update()
    mid = [v for v in bm.verts if abs((v.co - co).dot(no)) < 1e-4 and (faces is None or any(f in faces for f in v.link_faces))]
    moves = [(v, v.normal.copy()) for v in mid]
    for v, n in moves:
        v.co -= n * depth
    bm.normal_update()
    return mid


def frame(origin, right, up):
    """Matrix whose X, Y, Z axes are right, up and right x up (the outward normal)."""
    x = Vector(right).normalized(); y = Vector(up); z = x.cross(y).normalized(); y = z.cross(x)
    M = Matrix((x, y, z)).transposed().to_4x4(); M.translation = Vector(origin)
    return M


def panels_bm(bm, M, w, h, cols=None, rows=None, cell=(1.2, 1.2), gap=0.008, depth=0.02, bevel=0.004, stagger=0.0,
              jitter=0.0, seed=1, back=True, vary=None, inset=0.0):
    """A w x h surface of separate plates in the XY plane of M, facing +Z, starting at the origin.
    Plates stand `depth` proud of the backing. stagger offsets alternate rows by that fraction."""
    rng = random.Random(seed)
    cols = cols or max(1, round(w / cell[0])); rows = rows or max(1, round(h / cell[1]))
    def cuts(n, total):
        c = [0.0] + [(i + rng.uniform(-jitter, jitter)) / n * total for i in range(1, n)] + [total]
        return c
    ys = cuts(rows, h); made = []
    for j in range(rows):
        xs = cuts(cols, w)
        if stagger and j % 2:
            o = stagger * w / cols; xs = [0.0] + [x + o for x in xs[:-1] if 0.05 < x + o < w - 0.05] + [w]
        for i in range(len(xs) - 1):
            x0, x1, y0, y1 = xs[i] + gap / 2, xs[i + 1] - gap / 2, ys[j] + gap / 2, ys[j + 1] - gap / 2
            d = depth * (1 + (rng.uniform(-vary, vary) if vary else 0))
            sub = bmesh.new(); box_bm(sub, ((x0 + x1) / 2, (y0 + y1) / 2, d / 2), (x1 - x0, y1 - y0, d))
            sub.normal_update()
            if inset:
                inset_bm(sub, [f for f in sub.faces if f.normal.z > 0.9], min(x1 - x0, y1 - y0) * 0.12, -inset)
            bmesh.ops.delete(sub, geom=[f for f in sub.faces if f.normal.z < -0.9], context='FACES_ONLY')
            if bevel:
                bevel_bm(sub, min(bevel, d * 0.45), 1, 40)
            made += merge_bm(bm, sub, M)
    if back:
        vs = [bm.verts.new(M @ Vector(p)) for p in ((0, 0, 0), (w, 0, 0), (w, h, 0), (0, h, 0))]
        f = bm.faces.new(vs); f.material_index = 1; made.append(f)
    return made


def merge_bm(dst, src, M=None, mat=None, free=True):
    """Append bmesh src to dst. Returns the new faces."""
    vm = {v: dst.verts.new((M @ v.co) if M is not None else v.co) for v in src.verts}
    out = []
    flip = M is not None and M.to_3x3().determinant() < 0
    for f in src.faces:
        vs = [vm[v] for v in f.verts]
        try:
            g = dst.faces.new(vs[::-1] if flip else vs)
        except ValueError:
            continue
        g.material_index = f.material_index if mat is None else mat; g.smooth = f.smooth; out.append(g)
    if free:
        src.free()
    return out


# Profiles as (out, up) in metres, running from the wall at the bottom round to the wall at the top.
PROFILES = {
    'skirting': [(0, 0), (0.018, 0), (0.018, 0.10), (0.012, 0.112), (0.012, 0.12), (0, 0.125)],
    'rail': [(0, 0), (0.012, 0.004), (0.024, 0.02), (0.024, 0.04), (0.012, 0.056), (0, 0.06)],
    'cornice': [(0, -0.16), (0.02, -0.16), (0.025, -0.14), (0.05, -0.12), (0.07, -0.07), (0.11, -0.05), (0.12, -0.04), (0.14, -0.04), (0.14, 0), (0, 0)],
    'cove': [(0, -0.1)] + [(0.1 - 0.1 * math.cos(a / 6 * math.pi / 2), -0.1 + 0.1 * math.sin(a / 6 * math.pi / 2)) for a in range(1, 6)] + [(0.1, 0), (0, 0)],
    'ledge': [(0, 0), (0.06, 0.02), (0.08, 0.04), (0.08, 0.10), (0.07, 0.11), (0, 0.12)],
    'coping': [(-0.14, 0), (0.14, 0), (0.14, 0.05), (0.12, 0.07), (-0.12, 0.07), (-0.14, 0.05)],
    'strip': [(0, 0), (0.01, 0), (0.012, 0.003), (0.012, 0.047), (0.01, 0.05), (0, 0.05)],
    'kerb': [(0, 0), (0.15, 0), (0.15, 0.13), (0.13, 0.15), (0, 0.15)],
    'beam': [(-0.05, 0), (0.05, 0), (0.05, 0.012), (0.006, 0.012), (0.006, 0.138), (0.05, 0.138), (0.05, 0.15), (-0.05, 0.15), (-0.05, 0.138), (-0.006, 0.138), (-0.006, 0.012), (-0.05, 0.012)],
    'channel': [(0, 0), (0.04, 0), (0.04, 0.006), (0.006, 0.006), (0.006, 0.074), (0.04, 0.074), (0.04, 0.08), (0, 0.08)],
    'angle': [(0, 0), (0.05, 0), (0.05, 0.006), (0.006, 0.006), (0.006, 0.05), (0, 0.05)],
    'frame': [(0, 0), (0.02, 0), (0.025, 0.01), (0.025, 0.06), (0.015, 0.07), (0, 0.07)],
}


def sweep_bm(bm, path, profile, up=(0, 1, 0), closed=False, caps=True, scale=1.0, loop=False):
    """Sweep a 2D profile (side, up) along a polyline with mitred corners. side = up x direction,
    which is the left of the direction of travel."""
    P = [Vector(p) for p in path]; up = Vector(up).normalized()
    if loop and (P[0] - P[-1]).length > 1e-6:
        P.append(P[0].copy())
    n = len(P); rings = []
    def side(d):
        s = up.cross(d)
        return s.normalized() if s.length > 1e-6 else d.orthogonal().normalized()
    for i, p in enumerate(P):
        a = P[i - 1] if i > 0 else (P[-2] if loop else None); b = P[i + 1] if i < n - 1 else (P[1] if loop else None)
        d0 = (p - a).normalized() if a is not None else None; d1 = (b - p).normalized() if b is not None else None
        d0 = d0 or d1; d1 = d1 or d0
        s0, s1 = side(d0), side(d1); s = (s0 + s1)
        s = s.normalized() if s.length > 1e-6 else s0
        k = 1 / max(0.35, s.dot(s0))
        u = d0.lerp(d1, 0.5).normalized().cross(s).normalized() if (d0 + d1).length > 1e-6 else up
        if u.dot(up) < 0:
            u = -u
        rings.append([bm.verts.new(p + s * (px * scale * k) + u * (py * scale)) for px, py in profile])
    m = len(profile); out = []
    area = sum(profile[i][0] * profile[(i + 1) % m][1] - profile[(i + 1) % m][0] * profile[i][1] for i in range(m))
    for i in range(n - 1):
        for j in range(m if closed else m - 1):
            q = [rings[i][j], rings[i][(j + 1) % m], rings[i + 1][(j + 1) % m], rings[i + 1][j]]
            out.append(bm.faces.new(q[::-1] if area > 0 else q))
    if caps and not loop and m > 2:
        for r, rev in ((rings[0], area > 0), (rings[-1], area <= 0)):  # start cap faces -d
            try:
                out.append(bm.faces.new(r[::-1] if rev else r))
            except ValueError:
                pass
    return out


def fillet(path, r=0.1, n=4):
    """Round the corners of a polyline."""
    P = [Vector(p) for p in path]
    if len(P) < 3 or r <= 0:
        return P
    out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]
        la, lc = (a - b).length, (c - b).length; k = min(r, la * 0.5, lc * 0.5)
        if k < 1e-6:
            out.append(b); continue
        p0, p1 = b + (a - b).normalized() * k, b + (c - b).normalized() * k
        for j in range(n + 1):
            t = j / n; out.append(p0 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p1 * t * t)
    out.append(P[-1])
    return out


def tube_bm(bm, path, r=0.02, n=8, caps=True, r2=None, twist=0.0):
    """Round tube along a polyline with parallel-transported frames. r may be a list per point."""
    P = [Vector(p) for p in path]
    P = [p for i, p in enumerate(P) if i == 0 or (p - P[i - 1]).length > 1e-6]
    if len(P) < 2:
        return []
    T = []
    for i in range(len(P)):
        a = P[max(0, i - 1)]; b = P[min(len(P) - 1, i + 1)]; T.append((b - a).normalized())
    N = T[0].orthogonal().normalized(); rings = []
    for i, p in enumerate(P):
        if i:
            q = T[i - 1].rotation_difference(T[i]); N = (q @ N); N = (N - T[i] * N.dot(T[i])).normalized()
        B = T[i].cross(N)
        rr = r[i] if isinstance(r, (list, tuple)) else (r if r2 is None else r + (r2 - r) * i / (len(P) - 1))
        rings.append([bm.verts.new(p + (N * math.cos(a) + B * math.sin(a)) * rr) for a in (twist + j / n * math.tau for j in range(n))])
    out = []
    for i in range(len(P) - 1):
        for j in range(n):
            f = bm.faces.new((rings[i][j], rings[i][(j + 1) % n], rings[i + 1][(j + 1) % n], rings[i + 1][j])); f.smooth = True; out.append(f)
    if caps:
        out.append(bm.faces.new(rings[0][::-1])); out.append(bm.faces.new(rings[-1]))
    return out


def catenary(a, b, sag=0.2, n=12, up=(0, 1, 0)):
    a, b, up = Vector(a), Vector(b), Vector(up)
    return [a.lerp(b, i / n) - up * (sag * 4 * (i / n) * (1 - i / n)) for i in range(n + 1)]


def lathe_bm(bm, profile, n=16, M=None, arc=math.tau, cap=False):
    """Revolve (radius, height) pairs about +Y. Walk the profile bottom to top on the outside."""
    full = arc >= math.tau - 1e-6; k = n if full else n + 1; rings = []
    for r, y in profile:
        if r < 1e-6:
            rings.append([bm.verts.new(Vector((0, y, 0)))])
        else:
            rings.append([bm.verts.new(Vector((r * math.sin(j / n * arc), y, r * math.cos(j / n * arc)))) for j in range(k)])
    out = []
    for i in range(len(rings) - 1):
        A, B = rings[i], rings[i + 1]
        for j in range(n):
            j1 = (j + 1) % k
            if len(A) == 1 and len(B) == 1:
                continue
            q = (A[0], B[j1], B[j]) if len(A) == 1 else (A[j], A[j1], B[0]) if len(B) == 1 else (A[j], A[j1], B[j1], B[j])
            f = bm.faces.new(q); f.smooth = True; out.append(f)
    if cap and full:
        if len(rings[0]) > 1:
            out.append(bm.faces.new(rings[0][::-1]))
        if len(rings[-1]) > 1:
            out.append(bm.faces.new(rings[-1]))
    if M is not None:
        bmesh.ops.transform(bm, matrix=M, verts=[v for r in rings for v in r])
    return out


def prism_bm(bm, outline, z0, z1, M=None):
    """Extrude a 2D outline (x, y) from z0 to z1."""
    area = sum(outline[i][0] * outline[(i + 1) % len(outline)][1] - outline[(i + 1) % len(outline)][0] * outline[i][1] for i in range(len(outline)))
    if area < 0:
        outline = outline[::-1]
    A = [bm.verts.new((x, y, z0)) for x, y in outline]; B = [bm.verts.new((x, y, z1)) for x, y in outline]
    m = len(A); out = [bm.faces.new(A[::-1]), bm.faces.new(B)]
    out += [bm.faces.new((A[i], A[(i + 1) % m], B[(i + 1) % m], B[i])) for i in range(m)]
    if M is not None:
        bmesh.ops.transform(bm, matrix=M, verts=A + B)
    return out


def rrect(w, h, r, n=3, cx=0, cy=0):
    """Rounded rectangle outline."""
    r = min(r, w / 2, h / 2); pts = []
    for (sx, sy, a0) in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n); pts.append((cx + sx * (w / 2 - r) + r * math.cos(a), cy + sy * (h / 2 - r) + r * math.sin(a)))
    return pts


def chip_bm(bm, amount=0.01, scale=4.0, seed=0, cuts=0):
    """Roughen a mesh with noise; `cuts` subdivides first."""
    if cuts:
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    bm.normal_update(); o = Vector((seed * 7.31, seed * 3.17, seed * 5.3))
    mv = [(v, v.normal * (noise.noise(v.co * scale + o) * amount)) for v in bm.verts]
    for v, d in mv:
        v.co += d


def greebles_bm(bm, M, w, h, depth=0.08, seed=1, density=1.0, mats=1, min_cell=0.12, kinds=('box', 'vent', 'pipe', 'cyl', 'stack', 'ribs'), bevel=0.004):
    """Fill a w x h rectangle in the XY plane of M with machine detail standing out along +Z."""
    rng = random.Random(seed); cells = []
    def split(x, y, cw, ch, lvl=0):
        big = max(cw, ch)
        if big < min_cell * 2 or (lvl > 1 and rng.random() < 0.28) or lvl > 6:
            cells.append((x, y, cw, ch)); return
        t = rng.uniform(0.3, 0.7)
        if cw > ch:
            split(x, y, cw * t, ch, lvl + 1); split(x + cw * t, y, cw * (1 - t), ch, lvl + 1)
        else:
            split(x, y, cw, ch * t, lvl + 1); split(x, y + ch * t, cw, ch * (1 - t), lvl + 1)
    split(0, 0, w, h)
    out = []
    def put(sub, bev=True):
        if bev and bevel:
            bevel_bm(sub, bevel, 1, 50)
        out.extend(merge_bm(bm, sub, M, rng.randrange(mats)))
    def bx(cx, cy, sx, sy, d, z=0.0, bev=True):
        s = bmesh.new(); box_bm(s, (cx, cy, z + d / 2), (sx, sy, d))
        if bev and bevel:
            bevel_bm(s, min(bevel, d * 0.4, sx * 0.2, sy * 0.2), 1, 50)
        s.normal_update(); bmesh.ops.delete(s, geom=[f for f in s.faces if f.normal.z < -0.99], context='FACES_ONLY')
        put(s, False)
    for x, y, cw, ch in cells:
        if rng.random() > density:
            continue
        g = min(cw, ch) * 0.08; cw2, ch2 = cw - 2 * g, ch - 2 * g; cx, cy = x + cw / 2, y + ch / 2
        d = depth * rng.uniform(0.3, 1.0); kind = rng.choice(kinds)
        if kind == 'box':
            bx(cx, cy, cw2, ch2, d)
        elif kind == 'stack':
            bx(cx, cy, cw2, ch2, d * 0.5); bx(cx + rng.uniform(-.1, .1) * cw2, cy, cw2 * 0.55, ch2 * 0.55, d * 0.5, d * 0.5)
        elif kind == 'vent':
            bx(cx, cy, cw2, ch2, d * 0.3); k = max(2, min(8, int(ch2 / 0.03)))
            for i in range(k):
                bx(cx, y + g + ch2 * (i + 0.5) / k, cw2 * 0.86, ch2 / k * 0.5, d * 0.3, d * 0.3, False)
        elif kind == 'ribs':
            k = max(2, min(7, int(cw2 / 0.04)))
            for i in range(k):
                bx(x + g + cw2 * (i + 0.5) / k, cy, cw2 / k * 0.45, ch2, d, 0, False)
        elif kind == 'cyl':
            r = min(cw2, ch2) / 2; s = bmesh.new()
            lathe_bm(s, [(r, 0), (r, d * 0.8), (r * 0.85, d), (0, d)], 12, Matrix.Translation((cx, cy, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
            put(s, False)
        elif kind == 'pipe':
            s = bmesh.new(); r = min(min(cw2, ch2) * 0.18, depth * 0.4); k = rng.randint(1, 3)
            for i in range(k):
                o = (i - (k - 1) / 2) * r * 2.6
                if abs(o) + r > min(cw2, ch2) / 2:
                    continue
                a, b = ((x + g, cy + o), (x + cw - g, cy + o)) if cw > ch else ((cx + o, y + g), (cx + o, y + ch - g))
                tube_bm(s, fillet([(a[0], a[1], 0), (a[0], a[1], d * 0.7), (b[0], b[1], d * 0.7), (b[0], b[1], 0)], r * 1.5, 2), r, 6, False)
            put(s, False)
    return out


# ------------------------------------------------------------------ object level
def _uv_box(bm, scale=1.0):
    uv = bm.loops.layers.uv.verify(); bm.normal_update()
    for f in bm.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            c = l.vert.co
            u, v = ((c.y * (1 if n.x > 0 else -1), c.z) if ax == 0 else (c.x * (-1 if n.y > 0 else 1), c.z) if ax == 1 else (c.x, c.y))
            l[uv].uv = (u * scale, v * scale)


def set_normals(me, bm, angle=50, weighted=True):
    """Write hardened normals for bm (already in me, same order) as custom split normals."""
    N = corner_normals(bm, angle, weighted)
    for p in me.polygons:
        p.use_smooth = True
    me.normals_split_custom_set([N[(p.index, i)] for p in me.polygons for i in range(p.loop_total)])


def to_object(name, bm, mats=(), uv=True, angle=50, weighted=True, game=True):
    """Make an object from a bmesh authored in game space."""
    if game:
        bmesh.ops.transform(bm, matrix=Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))), verts=bm.verts)
    bm.normal_update()
    if uv:
        _uv_box(bm)
    me = bpy.data.meshes.new(name); bm.to_mesh(me)
    for m in ([mats] if not isinstance(mats, (list, tuple)) else mats):
        if m is not None:
            me.materials.append(material(m))
    set_normals(me, bm, angle, weighted); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o


def bevel(obj, width=0.004, segments=1, angle=40, convex_only=False, harden=True, weld=True):
    """Micro-bevel the hard edges of a mesh object in place. Width is in metres whatever the
    object's scale. Existing UVs and materials are carried across the new faces."""
    me = obj.data; bm = bmesh.new(); bm.from_mesh(me)
    s = sum(abs(v) for v in obj.matrix_world.to_scale()) / 3 or 1
    if weld:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5 / s)
    new = bevel_bm(bm, width / s, segments, angle, convex_only=convex_only)
    if not new:
        bm.free(); return obj
    bm.to_mesh(me)
    if harden:
        set_normals(me, bm, max(angle, 50) + 10)
    bm.free(); me.update()
    return obj


def tri_count(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def bevel_all(width=0.004, objs=None, max_tris=40000, min_size=0.05, max_faces=2000, skip=('col_', 'glass', 'fx_'), **kw):
    """Bevel every suitable mesh until `max_tris` extra triangles are spent. Mid-sized props first."""
    objs = [o for o in (objs or bpy.context.scene.objects) if o.type == 'MESH' and not o.name.startswith(tuple(skip))]
    cand = []
    for o in objs:
        d = max(o.dimensions)
        if d < min_size or len(o.data.polygons) > max_faces or o.data.users > 1:
            continue
        if any(m and any(k in m.name for k in ('glass', 'emis', 'glow', 'screen', 'decal')) for m in o.data.materials):
            continue
        cand.append(o)
    cand.sort(key=lambda o: abs(math.log(max(o.dimensions) / 1.0)))
    spent, done = 0, []
    for o in cand:
        t0 = tri_count(o)
        if spent + t0 * 2.5 > max_tris:
            continue
        bevel(o, min(width, min(v for v in o.dimensions if v > 1e-4) * 0.2) if min(o.dimensions) > 1e-4 else width, **kw)
        spent += tri_count(o) - t0; done.append(o)
    return done


def box(name, c, s, mat='concrete', bevel=0.005, segments=1, yaw=0.0):
    """Bevelled box, centre c and size s in game space."""
    bm = bmesh.new(); box_bm(bm, (0, 0, 0), s); bevel_bm(bm, min(bevel, min(s) * 0.3), segments)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ Matrix.Rotation(yaw, 4, 'Y'), verts=bm.verts)
    return to_object(name, bm, mat)


def panels(name, origin, right, up, w, h, mat='metal_dark', backing=None, **kw):
    """Panelled wall, floor or hull section with real seams. See panels_bm for options."""
    bm = bmesh.new(); panels_bm(bm, frame(origin, right, up), w, h, **kw)
    return to_object(name, bm, [mat, backing or mat])


def seams(obj, axis='x', every=1.0, width=0.008, depth=0.005, offset=0.0, at=None):
    """Cut grooves across an object along a game axis, every `every` metres or at given positions."""
    me = obj.data; bm = bmesh.new(); bm.from_mesh(me)
    inv = obj.matrix_world.inverted()
    d = {'x': G(1, 0, 0), 'y': G(0, 1, 0), 'z': G(0, 0, 1)}[axis]
    n = (inv.to_3x3() @ d).normalized(); k = (inv.to_3x3() @ d).length
    ds = [v.co.dot(n) for v in bm.verts]; lo, hi = min(ds), max(ds)
    if at is None:
        cuts, t = [], lo + (offset or every) * k
        while t < hi - width * k * 2:
            cuts.append(t); t += every * k
    else:
        i = 'xyz'.index(axis); cuts = [(inv @ G(*[a if j == i else 0 for j in range(3)])).dot(n) for a in at]
    for t in cuts:
        groove_bm(bm, n * t, n, width * k, depth * k)
    bm.to_mesh(me); set_normals(me, bm, 30, False); bm.free()
    return obj


def recess(obj, border=0.03, depth=0.01, facing=None, min_area=0.05):
    """Inset a recessed panel into each large face (or those facing a game direction)."""
    me = obj.data; bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    f3 = (obj.matrix_world.inverted().to_3x3() @ G(facing)).normalized() if facing else None
    fs = [f for f in bm.faces if f.calc_area() >= min_area and (f3 is None or f.normal.dot(f3) > 0.9)]
    inset_bm(bm, fs, border, -depth); bm.to_mesh(me); bm.free()
    return obj


def trim(name, path, profile='skirting', mat='wood_dark', scale=1.0, up=(0, 1, 0), loop=False, closed=False):
    """Run a moulding along a path. The profile stands out to the left of travel seen from above
    (side = up x direction): walking +X with up +Y puts the moulding on the -Z side."""
    bm = bmesh.new(); sweep_bm(bm, path, PROFILES[profile] if isinstance(profile, str) else profile, up, closed, True, scale, loop)
    return to_object(name, bm, mat, angle=35)


def greebles(name, origin, right, up, w, h, mats=('metal_dark',), **kw):
    bm = bmesh.new(); mats = [mats] if not isinstance(mats, (list, tuple)) else list(mats)
    greebles_bm(bm, frame(origin, right, up), w, h, mats=len(mats), **kw)
    return to_object(name, bm, mats)


def cable(name, a, b, sag=0.2, r=0.01, mat='rubber', n=12, sides=6):
    bm = bmesh.new(); tube_bm(bm, catenary(a, b, sag, n), r, sides, False)
    return to_object(name, bm, mat, angle=80, weighted=False)


def pipe_run(name, path, r=0.04, mat='metal_dark', bend=None, sides=10, flanges=1.5, brackets=0.0, wall=None):
    """Pipe with rounded bends, flange collars every `flanges` metres and optional stand-off
    brackets reaching `brackets` metres toward `wall` (a direction)."""
    bm = bmesh.new(); P = [Vector(p) for p in path]
    tube_bm(bm, fillet(P, bend or r * 2.5, 4), r, sides)
    for a, b in zip(P, P[1:]):
        L = (b - a).length; d = (b - a).normalized()
        k = int(L / flanges) if flanges else 0
        for i in range(k):
            c = a + d * (L * (i + 0.5) / k)
            tube_bm(bm, [c - d * r * 0.4, c + d * r * 0.4], r * 1.35, sides)
            if brackets and wall is not None:
                e = c + d * r * 2; tube_bm(bm, [e, e + Vector(wall).normalized() * (brackets + r)], r * 0.3, 4, False)
    return to_object(name, bm, mat, angle=60, weighted=False)


def roughen(obj, amount=0.01, scale=4.0, seed=0, cuts=1):
    """Break up a clean silhouette with noise displacement."""
    me = obj.data; bm = bmesh.new(); bm.from_mesh(me); chip_bm(bm, amount, scale, seed, cuts); bm.to_mesh(me); bm.free()
    return obj
