"""Hard-surface modelling helpers for Blender, adapted from tests/snow-crash/art. Game space: +Y up, +Z forward.
Run through models.py under `blender -b`."""
import bpy, bmesh, math, json, struct, zlib, os
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

# material: (colour, roughness, metalness, emission, paintable). paintable 2 marks living hide.
MAT = {
    'paint': ('#ffffff', .28, .35, 0, 1), 'paint2': ('#b0b0b0', .3, .3, 0, 1),
    'black': ('#121316', .35, .3, 0, 0), 'gloss': ('#0b0c0e', .15, .5, 0, 0), 'trim': ('#1a1b1d', .6, 0, 0, 0), 'rubber': ('#141414', .85, 0, 0, 0),
    'chrome': ('#d8dade', .12, 1, 0, 0), 'steel': ('#8c9096', .35, 1, 0, 0), 'dark': ('#3a3d42', .45, .8, 0, 0), 'gun': ('#2a2c30', .4, .9, 0, 0),
    'glass': ('#0a0e14', .05, .9, 0, 0), 'white': ('#e6e6e2', .4, 0, 0, 0), 'grey': ('#6c7076', .5, .2, 0, 0), 'navy': ('#5d656e', .6, .3, 0, 0),
    'red': ('#a01818', .4, .1, 0, 0), 'orange': ('#e86a10', .5, 0, 0, 0), 'yellow': ('#e0b020', .45, .1, 0, 0), 'blue': ('#1f4fa8', .45, .1, 0, 0),
    'green': ('#2c5a34', .5, .1, 0, 0), 'olive': ('#3c4430', .6, .2, 0, 0), 'wood': ('#6a4a2e', .7, 0, 0, 0), 'wood2': ('#8a6a48', .7, 0, 0, 0),
    'rust': ('#6a3a24', .8, .3, 0, 0), 'canvas': ('#b8a888', .9, 0, 0, 0), 'tarp': ('#2a5a9a', .6, 0, 0, 0), 'card': ('#c8a878', .9, 0, 0, 0),
    'clay': ('#a8845c', .9, 0, 0, 0), 'leather': ('#2a1c14', .55, 0, 0, 0), 'gold': ('#c8a040', .3, 1, 0, 0), 'brass': ('#b08a40', .35, 1, 0, 0),
    'blade': ('#e8ecf0', .15, 1, 0, 0), 'bamboo': ('#a8a060', .5, 0, 0, 0), 'crystal': ('#a8d8f0', .05, .6, .15, 0), 'concrete': ('#8a8884', .9, 0, 0, 0),
    'lamp': ('#fff2dc', .2, 0, 1, 0), 'tail': ('#ff1a10', .2, 0, .8, 0), 'amber': ('#ff7a10', .2, 0, 1, 0), 'lblue': ('#2060ff', .2, 0, 1, 0),
    'lred': ('#ff2010', .2, 0, 1, 0), 'lgreen': ('#30ff60', .2, 0, 1, 0), 'cyan': ('#30d0ff', .2, 0, 1, 0), 'screen': ('#60a0ff', .2, 0, .5, 0),
    'hot': ('#ff5010', .4, 0, 1, 0),
    'cloth': ('#ffffff', .92, 0, 0, 1), 'hide': ('#ffffff', .6, 0, 0, 1), 'matte': ('#ffffff', .7, 0, 0, 1),
    'bone': ('#cfc3a4', .6, 0, 0, 0), 'bone2': ('#a89a78', .7, 0, 0, 0), 'chitin': ('#1c1614', .28, .1, 0, 0), 'chitin2': ('#3a2a22', .35, .1, 0, 0),
    'flesh': ('#b89a8c', .5, 0, 0, 0), 'flesh2': ('#7a5e58', .55, 0, 0, 0), 'nail': ('#e0c8c0', .25, 0, 0, 0), 'germ': ('#a08e90', .3, 0, 0, 2),
    'sclera': ('#b8b0b4', .08, 0, 0, 0), 'eye': ('#050505', .05, .3, 0, 0), 'eyeglow': ('#ff3018', .1, 0, .6, 0), 'void': ('#020202', .9, 0, 0, 0),
    'stone': ('#a89c84', .85, 0, 0, 0), 'basalt': ('#2a2a2c', .8, 0, 0, 0), 'alloy': ('#dcdedc', .3, .2, 0, 0), 'alloy2': ('#b4b8ba', .35, .4, 0, 0),
    'paper': ('#e4e0d4', .9, 0, 0, 0), 'manila': ('#c8a868', .85, 0, 0, 0), 'beige': ('#c8c0a8', .5, 0, 0, 0), 'copper': ('#b8683a', .3, 1, 0, 0),
    'varnish': ('#8a3c14', .22, 0, 0, 0), 'ebony': ('#141010', .3, 0, 0, 0), 'walnut': ('#3e2618', .4, 0, 0, 0), 'oak': ('#9a7650', .5, 0, 0, 0),
    'porcelain': ('#eeeeea', .12, 0, 0, 0), 'linen': ('#d8d4cc', .95, 0, 0, 0), 'leaf': ('#2e4a22', .6, 0, 0, 0), 'leaf2': ('#46602a', .6, 0, 0, 0),
    'bark': ('#4a3c30', .95, 0, 0, 0), 'bluestone': ('#4a5664', .7, .1, 0, 0), 'velvet': ('#5a1218', .8, 0, 0, 0), 'mint': ('#a8e0b0', .4, 0, .1, 0),
    'zglow': ('#ff7a18', .2, 0, .7, 0), 'pink': ('#ff70b0', .2, 0, .5, 0), 'dimg': ('#40c070', .2, 0, .35, 0), 'warmlamp': ('#ffb860', .2, 0, .9, 0),
    'cool': ('#d8ecff', .2, 0, .9, 0), 'violet': ('#a060ff', .2, 0, .8, 0), 'sail': ('#e8e2d4', .9, 0, 0, 0), 'heron': ('#8a9098', .8, 0, 0, 0),
    'book1': ('#6a2a24', .7, 0, 0, 0), 'book2': ('#24406a', .7, 0, 0, 0), 'book3': ('#2e5a3a', .7, 0, 0, 0), 'book4': ('#a08040', .7, 0, 0, 0), 'book5': ('#3a3430', .7, 0, 0, 0), 'neon': ('#ffffff', .3, 0, 1, 1), 'fish': ('#e88060', .4, 0, 0, 0), 'skin': ('#a0a8b0', .3, .5, 0, 0),
    'germ2': ('#86707a', .32, 0, 0, 2), 'iris': ('#5a6c9a', .1, 0, .12, 0),
    'bronze': ('#6a5230', .45, 1, 0, 0), 'patina': ('#4a6a5a', .6, .6, 0, 0), 'lacquer': ('#7a1410', .25, 0, 0, 0), 'felt': ('#2c7a50', .95, 0, 0, 0),
    'enamel': ('#7c8a80', .5, .2, 0, 0), 'iron': ('#2a2826', .7, .6, 0, 0), 'birch': ('#d8d0c0', .8, 0, 0, 0), 'husk': ('#8a6a48', .8, 0, 0, 0),
    'ember': ('#ff6a20', .6, 0, .9, 0), 'phosphor': ('#50ff80', .2, 0, .6, 0), 'hullc': ('#1c1e22', .6, .3, 0, 0), 'keel': ('#6a1c14', .6, .2, 0, 0),
    'jade': ('#5a8a70', .2, 0, 0, 0), 'straw': ('#b09a58', .95, 0, 0, 0), 'alien': ('#3a4048', .3, .8, 0, 0), 'alien2': ('#6a7078', .35, .9, 0, 0),
    'log': ('#c8a070', .8, 0, 0, 0), 'locust': ('#6a5a30', .6, 0, 0, 0), 'tileg': ('#3a4a44', .4, .1, 0, 0), 'tiley': ('#b8862a', .35, .1, 0, 0),
    # appended for the remodelled props; only ever append below
    'decal': ('#ffffff', .5, 0, 0, 0), 'lit': ('#ffffff', .15, 0, .6, 0),
    'timber': ('#7a5c40', .75, 0, 0, 0), 'timber2': ('#5c4430', .8, 0, 0, 0), 'rosewood': ('#4a2218', .32, 0, 0, 0), 'endgrain': ('#c09a6c', .8, 0, 0, 0),
    'upholstery': ('#ffffff', .9, 0, 0, 1), 'piping': ('#c8c8c8', .9, 0, 0, 1), 'suede': ('#ffffff', .5, 0, 0, 1), 'brocade': ('#8a2a20', .6, 0, 0, 0),
    'silk': ('#c8a048', .45, 0, 0, 0), 'wool': ('#6a6458', .95, 0, 0, 0), 'baize': ('#1f5a3c', .95, 0, 0, 0),
    'army': ('#5e6a5a', .55, .1, 0, 0), 'army2': ('#46504a', .6, .1, 0, 0), 'crinkle': ('#3a3e40', .7, .1, 0, 0), 'putty': ('#a8a290', .5, 0, 0, 0),
    'bakelite': ('#1a1412', .25, 0, 0, 0), 'ivory': ('#d8ccb0', .35, 0, 0, 0), 'alu': ('#b4b8bc', .38, 1, 0, 0), 'stainless': ('#b8bcc0', .28, 1, 0, 0),
    'castiron': ('#34302c', .65, .8, 0, 0), 'oldbronze': ('#7a5c36', .42, 1, 0, 0), 'gilt': ('#c09a48', .32, 1, 0, 0), 'soot': ('#1c1a18', .95, 0, 0, 0),
    'sheet': ('#d4d6d4', .45, .1, 0, 0), 'sheet2': ('#8e9498', .5, .3, 0, 0), 'hullp': ('#23262b', .6, .2, 0, 0), 'keelp': ('#6e241a', .65, .1, 0, 0),
    'deckp': ('#5a4a40', .7, .1, 0, 0), 'shipw': ('#cfccc2', .6, .05, 0, 0),
    'carpaint': ('#0e0f12', .35, .3, 0, 0), 'carpaint2': ('#ffffff', .32, .25, 0, 1), 'carglass': ('#10161c', .06, .7, 0, 0),
    'hay': ('#b89a58', .95, 0, 0, 0), 'hay2': ('#8e7440', .95, 0, 0, 0), 'stalk': ('#a89458', .8, 0, 0, 0), 'ear': ('#c8a458', .75, 0, 0, 0),
    'wicker': ('#a88a58', .8, 0, 0, 0), 'rope': ('#9a845c', .95, 0, 0, 0), 'fieldstone': ('#8a8478', .9, 0, 0, 0), 'moss': ('#4e5a34', .95, 0, 0, 0),
    'parchment': ('#9a7a58', .7, 0, 0, 0), 'tea': ('#4a2a10', .08, 0, 0, 0), 'amberglass': ('#4a2408', .08, .3, 0, 0), 'greenglass': ('#16301c', .08, .3, 0, 0),
    'clearglass': ('#8a9a9c', .06, .5, 0, 0), 'celadon': ('#9ab8a4', .15, 0, 0, 0), 'cobalt': ('#24408a', .15, 0, 0, 0), 'enamelw': ('#e4e0d4', .2, 0, 0, 0),
    'blacklac': ('#16110f', .25, 0, 0, 0), 'ash': ('#6e6a66', .95, 0, 0, 0), 'char': ('#1e1814', .9, 0, 0, 0), 'cable': ('#1e1e20', .55, 0, 0, 0),
    'signal': ('#b02818', .3, 0, 0, 0), 'mustard': ('#b08a2a', .45, 0, 0, 0), 'slate': ('#4c5862', .5, .1, 0, 0), 'kraft': ('#a88860', .9, 0, 0, 0),
    'oldpaper': ('#cfc4a8', .9, 0, 0, 0), 'terracotta': ('#9a5a3c', .85, 0, 0, 0), 'soil': ('#3a2c22', .95, 0, 0, 0), 'water': ('#141c1c', .05, .4, 0, 0),
    'monum': ('#4a5058', .4, .8, 0, 0), 'monum2': ('#7c828a', .35, .9, 0, 0), 'frost': ('#c8d4dc', .5, 0, .15, 0), 'tape': ('#3a2418', .35, .2, 0, 0),
    'rice': ('#e8e2d0', .7, 0, 0, 0), 'broth': ('#8a5a28', .15, 0, 0, 0), 'veg': ('#4a7a2a', .4, 0, 0, 0), 'meat': ('#6a3a20', .35, 0, 0, 0),
    'wax': ('#e0d4b4', .45, 0, 0, 0), 'marble': ('#c8c4bc', .25, 0, 0, 0), 'brass2': ('#9a7a40', .4, 1, 0, 0), 'zinc': ('#9a9ea0', .5, .9, 0, 0),
    'dimamber': ('#ffa040', .3, 0, .45, 0), 'dimred': ('#ff3020', .3, 0, .45, 0), 'dimcyan': ('#40c0ff', .3, 0, .45, 0), 'lampoff': ('#c8c4b8', .15, .3, 0, 0),
    'dove': ('#7e8078', .5, .05, 0, 0), 'office': ('#ffffff', .85, 0, 0, 1), 'taillens': ('#7a0c08', .15, 0, .2, 0), 'amberlens': ('#c86a10', .15, 0, .1, 0),
    'binding': ('#ffffff', .7, 0, 0, 1), 'resin': ('#ffffff', .12, 0, 0, 1), 'briar': ('#5a2a16', .3, 0, 0, 0), 'meerschaum': ('#d8c8a8', .35, 0, 0, 0),
    'cork': ('#a07a50', .9, 0, 0, 0), 'sand': ('#c0a070', .95, 0, 0, 0), 'chalk': ('#3a5a8a', .9, 0, 0, 0), 'maple': ('#c8a878', .3, 0, 0, 0),
    'vshell': ('#5c6066', .38, .2, 0, 0), 'smoked': ('#a8a49a', .08, .3, 0, 0), 'visor': ('#0c1418', .05, .6, 0, 0), 'dough': ('#d8ccb0', .6, 0, 0, 0), 'flame': ('#ffb050', .3, 0, 1, 0),
}
assert len(MAT) <= 256


_atlas = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'atlas.json')
ATLAS = json.load(open(_atlas)) if os.path.exists(_atlas) else {}


def tile_uv(tile, uv, sub=None):
    """Map 0..1 coordinates (v up) into a tile of the atlas. sub = (u0, v0, u1, v1) picks part of it."""
    x0, y0, x1, y1, _ = ATLAS[tile]; uv = np.clip(np.asarray(uv, float), 0, 1)
    if sub is not None: uv = np.array(sub[:2]) + uv * (np.array(sub[2:]) - np.array(sub[:2]))
    return np.stack([x0 + uv[..., 0] * (x1 - x0), y1 - uv[..., 1] * (y1 - y0)], -1)


def rgb(h):
    h = h.lstrip('#'); return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def M(loc=(0, 0, 0), rot=(0, 0, 0), s=1):
    sc = Matrix.Diagonal((*(s if hasattr(s, '__len__') else (s, s, s)), 1))
    return Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot], 'YXZ').to_matrix().to_4x4() @ sc


class Model:
    def __init__(self, name, ao=1.0):
        self.name = name; self.parts = {}; self.piv = {}; self.cur = 'body'; self.ao = ao; self.marks = {}
        self.extra = {}; self.opts = {}; self.lod = 0; self.minor = False
        self.part('body')

    def part(self, n, piv=(0, 0, 0)):
        self.cur = n; self.parts.setdefault(n, []); self.piv.setdefault(n, tuple(piv)); return self

    def add(self, bm, mat, mx=None, bevel=0, seg=2, smooth=40, mirror=False, sub=0, angle=30):
        """Finish a bmesh through Blender modifiers and store it."""
        if mx is not None: bmesh.ops.transform(bm, matrix=mx, verts=bm.verts)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free()
        for p in me.polygons: p.use_smooth = smooth > 0
        ob = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(ob)
        if smooth > 0: me.set_sharp_from_angle(angle=math.radians(smooth))
        if bevel:
            b = ob.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(angle); b.harden_normals = True; b.miter_outer = 'MITER_ARC'
        if sub:
            s = ob.modifiers.new('s', 'SUBSURF'); s.levels = sub; s.render_levels = sub
        if mirror:
            m = ob.modifiers.new('m', 'MIRROR'); m.use_axis[0] = True; m.use_clip = False
        self.parts[self.cur].append((ob, mat))
        if self.minor: self.extra.setdefault(ob.name, {})['fine'] = True
        return ob

    # ---- primitives
    def box(self, mat, c, s, bevel=.02, rot=(0, 0, 0), seg=2, taper=None, **k):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
            if taper and v.co.y > 0: v.co.x *= taper[0]; v.co.z = v.co.z * taper[1] + (taper[2] if len(taper) > 2 else 0)
        return self.add(bm, mat, M(c, rot), min(bevel, min(s) * .45), seg, **k)

    def cyl(self, mat, a, b, r, r2=None, n=16, bevel=0, cap=True, **k):
        a, b = Vector(a), Vector(b); d = b - a
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=cap, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
        q = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
        return self.add(bm, mat, Matrix.Translation((a + b) / 2) @ q, bevel, **k)

    def ball(self, mat, c, r, n=16, rot=(0, 0, 0), **k):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(6, n // 2), radius=1)
        s = r if hasattr(r, '__len__') else (r, r, r)
        return self.add(bm, mat, M(c, rot, s), smooth=80, **k)

    def lathe(self, mat, prof, c=(0, 0, 0), axis='y', n=24, rot=None, **k):
        """prof: [(radius, along)] revolved about an axis."""
        bm = bmesh.new(); vs = [bm.verts.new((max(r, 0), h, 0)) for r, h in prof]
        es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
        bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 1, 0), angle=math.tau, steps=n, use_merge=True)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        rot = rot or {'y': (0, 0, 0), 'x': (0, 0, -90), 'z': (90, 0, 0), '-x': (0, 0, 90)}[axis]
        return self.add(bm, mat, M(c, rot), **k)

    def loft(self, mat, rings, cap=True, closed=True, c=(0, 0, 0), rot=(0, 0, 0), **k):
        """rings: list of equal-length point lists."""
        bm = bmesh.new(); R = [[bm.verts.new(p) for p in r] for r in rings]; n = len(R[0])
        for i in range(len(R) - 1):
            for j in range(n if closed else n - 1):
                a, b, cc, d = R[i][j], R[i][(j + 1) % n], R[i + 1][(j + 1) % n], R[i + 1][j]
                try: bm.faces.new((a, b, cc, d))
                except ValueError: pass
        if cap and closed:
            for r in (R[0], R[-1]):
                try: bm.faces.new(r)
                except ValueError: pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        k.setdefault('smooth', 60)
        return self.add(bm, mat, M(c, rot), **k)

    def tube(self, mat, path, r, n=8, **k):
        P = [Vector(p) for p in path]; rings = []; up = Vector((0, 1, 0))
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            u = t.cross(up)
            if u.length < .1: u = t.cross(Vector((1, 0, 0)))
            u.normalize(); v = t.cross(u); rr = r[i] if hasattr(r, '__len__') else r
            rings.append([p + (u * math.cos(a) + v * math.sin(a)) * rr for a in np.linspace(0, math.tau, n, endpoint=False)])
        return self.loft(mat, rings, **k)

    def extrude(self, mat, pts, depth, c=(0, 0, 0), plane='zy', bevel=.01, rot=(0, 0, 0), **k):
        """Extrude a 2D outline. plane 'zy' (side profile, extruded along x), 'xy' (along z), 'xz' (along y)."""
        bm = bmesh.new()
        def P(a, b, d): return {'zy': (d, b, a), 'xy': (a, b, d), 'xz': (a, d, b)}[plane]
        f = [bm.verts.new(P(a, b, -depth / 2)) for a, b in pts]; g = [bm.verts.new(P(a, b, depth / 2)) for a, b in pts]
        bm.faces.new(f); bm.faces.new(g)
        for i in range(len(pts)): bm.faces.new((f[i], f[(i + 1) % len(pts)], g[(i + 1) % len(pts)], g[i]))
        return self.add(bm, mat, M(c, rot), bevel, **k)

    def hull(self, mat, secs, n=20, p=3.0, **k):
        """Superellipse sections along z: (z, half width, y bottom, y top[, squareness])."""
        rings = []
        for s in secs:
            z, w, y0, y1 = s[:4]; e = 2 / (s[4] if len(s) > 4 else p); xo = s[5] if len(s) > 5 else 0
            yc, hh = (y0 + y1) / 2, (y1 - y0) / 2; ring = []
            for a in np.linspace(0, math.tau, n, endpoint=False):
                ca, sa = math.cos(a), math.sin(a)
                ring.append((xo + w * math.copysign(abs(ca) ** e, ca), yc + hh * math.copysign(abs(sa) ** e, sa), z))
            rings.append(ring)
        return self.loft(mat, rings, **k)

    def cut(self, ob, cutter):
        """Boolean difference; the cutter object is consumed."""
        lst = self.parts[self.cur]; lst[:] = [x for x in lst if x[0] is not cutter]
        b = ob.modifiers.new('cut', 'BOOLEAN'); b.operation = 'DIFFERENCE'; b.object = cutter; b.solver = 'EXACT'
        cutter.hide_render = True; cutter.hide_viewport = True
        self.trash = getattr(self, 'trash', []) + [cutter]
        return ob

    def bevel(self, ob, w=.015, seg=2):
        b = ob.modifiers.new('b2', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(35); b.harden_normals = True
        return ob

    # ---- organic
    def limb(self, mat, pts, rad, n=10, sub=4, flat=1.0, **k):
        """Smooth tapered tube through control points (Catmull-Rom)."""
        P = [np.array(p, float) for p in pts]; R = list(np.broadcast_to(np.asarray(rad, float), (len(P),)))
        E = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]; path, rr = [], []
        for i in range(len(P) - 1):
            a, b, c, d = E[i:i + 4]
            for j in range(sub):
                t = j / sub; path.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)); rr.append(R[i] + (R[i + 1] - R[i]) * t)
        path.append(P[-1]); rr.append(R[-1])
        path = [Vector(p) for p in path]; rings = []
        t0 = (path[1] - path[0]).normalized(); u = t0.cross(Vector((0, 1, 0)))
        if u.length < .1: u = t0.cross(Vector((1, 0, 0)))
        u.normalize()
        for i, p in enumerate(path):
            t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            u = (u - t * u.dot(t)).normalized(); v = t.cross(u)
            rings.append([p + (u * math.cos(a) + v * math.sin(a) * flat) * rr[i] for a in np.linspace(0, math.tau, n, endpoint=False)])
        k.setdefault('smooth', 80)
        return self.loft(mat, rings, **k)

    def blob(self, mat, elems, res=.05, tris=3000, thresh=.6):
        """Metaball sculpt. elems: [(centre, radius | (rx,ry,rz), negative?)]"""
        mb = bpy.data.metaballs.new('mb'); mb.resolution = res; mb.render_resolution = res; mb.threshold = thresh
        for e in elems:
            c, r = e[0], e[1]; el = mb.elements.new()
            if hasattr(r, '__len__'):
                el.type = 'ELLIPSOID'; mx = max(r); el.radius = mx * 1.75; el.size_x, el.size_y, el.size_z = [q / mx for q in r]
            else: el.radius = r * 1.75
            el.co = c; el.use_negative = len(e) > 2 and e[2]
        ob = bpy.data.objects.new('mb', mb); bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(ob); bpy.data.metaballs.remove(mb)
        bm = bmesh.new(); bm.from_mesh(me); n = len(bm.faces) * 2; bpy.data.meshes.remove(me)
        o = self.add(bm, mat, smooth=180)
        if n > tris:
            d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n
        return o

    def rough(self, ob, amt, scale=1.0, cuts=0):
        """Displace along normals with fractal noise."""
        from mathutils import noise
        bm = bmesh.new(); bm.from_mesh(ob.data)
        if cuts: bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=cuts, use_grid_fill=True)
        bm.normal_update()
        off = [(v, v.normal * noise.fractal(v.co / scale, 1.0, 2.0, 4) * amt) for v in bm.verts]
        for v, o in off: v.co += o
        bm.to_mesh(ob.data); bm.free()
        for p in ob.data.polygons: p.use_smooth = True
        return ob

    def rock(self, mat, c, s, seed=0, sub=2, amt=.25):
        from mathutils import noise
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        for v in bm.verts:
            d = 1 + noise.fractal(v.co * 1.3 + Vector((seed * 7.1, seed, 0)), 1, 2, 3) * amt
            v.co = Vector((v.co.x * s[0] * d, v.co.y * s[1] * d, v.co.z * s[2] * d))
        return self.add(bm, mat, M(c, (0, seed * 50, 0)), smooth=50)

    def ring(self, mat, c, R, r, axis='y', n=24, k=8, **kw):
        prof = [(R + r * math.cos(a), r * math.sin(a)) for a in np.linspace(0, math.tau, k + 1)]
        return self.lathe(mat, prof, c, axis, n, smooth=80, **kw)

    # ---- meshes with painted tiles, per-vertex tint and wear
    def mesh(self, mat, V, F, uv=None, tile=None, sub=None, tint=None, wear=None, smooth=60, mx=None, recalc=False, mode=None, grain=None, two=False):
        """A mesh from vertices and faces (lists of indices, or per-corner uv with shape (corners, 2) when uv is given per corner).
        tile names a picture in atlas.json; uv is per vertex in 0..1 with v up, or ('corner', array)."""
        V = np.asarray(V, float); F = [tuple(int(i) for i in f) for f in F]
        corner = isinstance(uv, tuple)
        U = np.asarray(uv[1] if corner else uv, float) if uv is not None else None
        if two:
            off = len(V); V = np.vstack([V, V]); G = [tuple(i + off for i in f[::-1]) for f in F]
            if U is not None:
                if corner:
                    k = 0; more = []
                    for f in F: more.append(U[k:k + len(f)][::-1]); k += len(f)
                    U = np.vstack([U, *more])
                else: U = np.vstack([U, U])
            if tint is not None and not isinstance(tint, tuple) and np.ndim(tint) == 2: tint = np.vstack([tint, tint])
            elif tint is not None and not isinstance(tint, tuple) and np.ndim(tint) == 1: tint = np.concatenate([tint, tint])
            if wear is not None and np.ndim(wear) == 1: wear = np.concatenate([wear, wear])
            F = F + G
        me = bpy.data.meshes.new('m'); me.from_pydata(V.tolist(), [], F); me.update()
        if mx is not None: me.transform(mx)
        if recalc:
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        if smooth > 0:
            me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
            if smooth < 180: me.set_sharp_from_angle(angle=math.radians(smooth))
        ob = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(ob)
        self.parts[self.cur].append((ob, mat)); ex = self.extra.setdefault(ob.name, {})
        if self.minor: ex['fine'] = True
        if tile is not None:
            if not corner:
                li = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', li); U = U[li]
            lay = me.uv_layers.new(name='uv'); lay.data.foreach_set('uv', tile_uv(tile, U, sub).astype('f4').ravel())
            ex['mode'] = mode or ATLAS[tile][4]
        if tint is not None: self.tint(ob, tint)
        if wear is not None: self.wear(ob, wear)
        if grain is not None: ex['grain'] = grain
        return ob

    def _attr(self, ob, name, val):
        me = ob.data; n = len(me.vertices); val = np.asarray(val, 'f4')
        if val.ndim == 0: val = np.full((n, 3), val, 'f4')
        elif val.ndim == 1: val = np.repeat(val[:, None], 3, 1)
        a = me.color_attributes.get(name) or me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.hstack([val, np.ones((n, 1), 'f4')]).astype('f4').ravel())
        return ob

    def tint(self, ob, val):
        """Multiply a piece's colour: a number, an (r, g, b) triple, one number per vertex or an (n, 3) array. Up to 2."""
        if isinstance(val, tuple): val = np.tile(np.float32(val), (len(ob.data.vertices), 1))
        return self._attr(ob, 'tint', val)

    def wear(self, ob, val):
        """Where hands and use have rubbed a piece, 0..1."""
        return self._attr(ob, 'wear', val)

    def grain(self, ob, axis):
        self.extra.setdefault(ob.name, {})['grain'] = 'xyz'.index(axis) if isinstance(axis, str) else axis; return ob

    def paint(self, ob, tile, face='+z', sub=None, mode=None, only=True):
        """Project an atlas tile onto a piece along one axis, over its own extent. Call it after the piece is in place."""
        me = ob.data; R, Up, Nn = (np.array(v, float) for v in FACES[face])
        co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        q = np.stack([co @ R, co @ Up], 1); lo, hi = q.min(0), q.max(0); q = (q - lo) / np.maximum(hi - lo, 1e-6)
        li = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', li)
        lay = me.uv_layers.new(name='uv'); lay.data.foreach_set('uv', tile_uv(tile, q[li], sub).astype('f4').ravel())
        ex = self.extra.setdefault(ob.name, {}); ex['mode'] = mode or ATLAS[tile][4]
        if only: ex['facing'] = Nn
        return ob

    def decal(self, tile, c, w, h, face='+z', rot=(0, 0, 0), mat=None, sub=None, n=0, lift=.002, mode=None, grid=1, bulge=0):
        """A flat (or round, with n sides) picture facing `face`."""
        R, Up, Nn = (np.array(v, float) for v in FACES[face])
        md = mode or ATLAS[tile][4]; mat = mat or ('lit' if md == 3 else 'decal')
        if n:
            a = np.linspace(0, math.tau, n, endpoint=False); uv = np.vstack([[.5, .5], np.stack([.5 + .5 * np.cos(a), .5 + .5 * np.sin(a)], 1)])
            F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
        else:
            g = np.linspace(0, 1, grid + 1); uv = np.array([(u, v) for v in g for u in g]); k = grid + 1
            F = [(j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i) for j in range(grid) for i in range(grid)]
        x, y = (uv[:, 0] - .5) * w, (uv[:, 1] - .5) * h
        z = lift + bulge * (1 - ((uv[:, 0] - .5) * 2) ** 2) * (1 - ((uv[:, 1] - .5) * 2) ** 2)
        V = x[:, None] * R + y[:, None] * Up + z[:, None] * Nn
        return self.mesh(mat, V, F, uv, tile, sub, smooth=80 if bulge else 0, mx=M(c, rot), mode=md)

    def fine(self, on=True):
        """Pieces added while this is on are left out on the cheapest quality settings."""
        self.minor = on; return self

    # ---- export
    def gather(self):
        dg = bpy.context.evaluated_depsgraph_get(); out = {}; self.aux = {}; self.keep = {}
        for pn, lst in self.parts.items():
            V, N, A, T = [], [], [], []; o = 0; X = []; F = []
            for ob, mat in lst:
                ev = ob.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
                nt = len(me.loop_triangles)
                if not nt: ev.to_mesh_clear(); continue
                co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
                cn = np.empty(len(me.loops) * 3, 'f4'); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
                tl = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('loops', tl)
                tv = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('vertices', tv)
                key = np.hstack([tv[:, None], np.round(cn[tl] * 60)]).astype('i4')
                ex = self.extra.get(ob.name, {}); mode = None
                if ex.get('mode') and me.uv_layers:
                    uvl = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', uvl); uvl = uvl.reshape(-1, 2)[tl]
                    mode = np.full(len(tl), ex['mode'])
                    if 'facing' in ex:
                        fn = np.empty(nt * 3, 'f4'); me.loop_triangles.foreach_get('normal', fn)
                        mode = np.repeat(np.where(fn.reshape(-1, 3) @ ex['facing'] > .5, ex['mode'], 0), 3)
                    key = np.hstack([key, np.round(uvl * 20000 * (mode[:, None] > 0)).astype('i4'), mode[:, None]])
                _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
                V.append(co[tv[idx]]); N.append(cn[tl[idx]]); T.append(inv.reshape(-1, 3) + o); o += len(idx)
                A += [mat] * len(idx)
                # per vertex: u, v, mode, wear, grain axis + 1, tint rgb
                x = np.zeros((len(idx), 8)); x[:, 5:] = 1
                if mode is not None: x[:, :2] = uvl[idx] * (mode[idx][:, None] > 0); x[:, 2] = mode[idx]
                for nm in ('tint', 'wear'):
                    at = me.color_attributes.get(nm)
                    if at is None: continue
                    d = np.empty(len(me.vertices) * 4, 'f4'); at.data.foreach_get('color', d); d = d.reshape(-1, 4)[tv[idx]]
                    if nm == 'tint': x[:, 5:] = d[:, :3]
                    else: x[:, 3] = d[:, 0]
                if 'wear' not in me.color_attributes: x[:, 3] = convexity(co, tv.reshape(-1, 3))[tv[idx]]
                ext = co.max(0) - co.min(0)
                x[:, 4] = ex.get('grain', int(np.argmax(ext))) + 1
                X.append(x); F.append(np.full(nt, 0.0 if ex.get('fine') else float(np.linalg.norm(ext))))
                ev.to_mesh_clear()
            if V:
                out[pn] = (np.concatenate(V).astype(float), np.concatenate(N).astype(float), A, np.concatenate(T))
                self.aux[pn] = np.concatenate(X)
                # small pieces go last so that cheaper settings can stop drawing early
                f = np.concatenate(F); small = (f < self.lod) | (f == 0)
                if small.any() and not small.all():
                    g = out[pn]; out[pn] = (*g[:3], np.concatenate([g[3][~small], g[3][small]])); self.keep[pn] = int((~small).sum()) * 3
        return out

    def clear(self):
        for lst in self.parts.values():
            for ob, _ in lst: bpy.data.objects.remove(ob)
        for ob in getattr(self, 'trash', []): bpy.data.objects.remove(ob)
        for me in list(bpy.data.meshes):
            if me.users == 0: bpy.data.meshes.remove(me)


# right, up and outward for each facing
FACES = {'+z': ((1, 0, 0), (0, 1, 0), (0, 0, 1)), '-z': ((-1, 0, 0), (0, 1, 0), (0, 0, -1)), '+x': ((0, 0, -1), (0, 1, 0), (1, 0, 0)),
         '-x': ((0, 0, 1), (0, 1, 0), (-1, 0, 0)), '+y': ((1, 0, 0), (0, 0, -1), (0, 1, 0)), '-y': ((1, 0, 0), (0, 0, 1), (0, -1, 0))}


def convexity(co, tri):
    """How sharply the surface turns outward at each vertex, 0..1. Coarse pieces, where every vertex is a corner, get none."""
    n = len(co); out = np.zeros(n)
    if n < 60: return out
    a, b, c = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]; fn = np.cross(b - a, c - a)
    vn = np.zeros((n, 3))
    for k in range(3): np.add.at(vn, tri[:, k], fn)
    vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    d = co[e[:, 1]] - co[e[:, 0]]; L = np.linalg.norm(d, axis=1) + 1e-9
    s = -(d * vn[e[:, 0]]).sum(1) / L
    acc = np.bincount(e[:, 0], s, n) / np.maximum(np.bincount(e[:, 0], minlength=n), 1)
    return np.clip((acc - .06) * 4, 0, 1)


def occlusion(G, dist, ground=True, rays=20):
    allV, allT, o = [], [], 0
    for V, N, A, T in G.values(): allV.append(V); allT.append(T + o); o += len(V)
    allV = np.concatenate(allV); allT = np.concatenate(allT)
    bvh = BVHTree.FromPolygons(allV.tolist(), allT.tolist())
    i = np.arange(rays) + .5; ph = np.arccos(1 - i / rays * .95); th = i * 2.39996
    D = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)
    res = {}; qs = 1 / max(dist * .03, 1e-4)
    for pn, (V, N, A, T) in G.items():
        ao = np.ones(len(V)); cache = {}
        Q = np.round(V * qs).astype(int).tolist(); QN = np.round(N * 6).astype(int).tolist()
        for k in range(len(V)):
            key = (*Q[k], *QN[k])
            if key in cache: ao[k] = cache[key]; continue
            n = N[k]; t = np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-9; b = np.cross(n, t)
            W = D[:, :1] * t + D[:, 1:2] * b + D[:, 2:] * n
            org = Vector(V[k] + n * dist * .01); occ = 0.
            for d in W:
                h = bvh.ray_cast(org, Vector(d), dist)
                if h[0] is not None: occ += 1 - h[3] / dist * .7
                elif ground and d[1] < -.05 and V[k, 1] / -d[1] < dist * 1.5: occ += .6
            ao[k] = cache[key] = 1 - occ / rays
        res[pn] = ao
    return res


class Pack:
    def __init__(self, **meta): self.meta = meta; self.blobs = []; self.off = 0
    def add(self, a, dt):
        a = np.ascontiguousarray(a, dtype=np.dtype(dt).newbyteorder('<')); b = a.tobytes(); r = [self.off, a.size]
        pad = (-len(b)) % 4; self.blobs.append(b + b'\0' * pad); self.off += len(b) + pad; return r
    def save(self, path):
        h = json.dumps(self.meta, separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
        z = zlib.compress(b'SNC1' + struct.pack('<I', len(h)) + h + b''.join(self.blobs), 9); open(path, 'wb').write(z); return len(z)


def export(models, path):
    pk = Pack(models={}); names = list(MAT); pk.meta['mats'] = [[*rgb(MAT[n][0]), *MAT[n][1:]] for n in names]
    for m in models:
        G = m.gather()
        allV = np.concatenate([g[0] for g in G.values()]); lo, hi = allV.min(0), allV.max(0)
        size = float(np.linalg.norm(hi - lo))
        nv = len(allV)
        ao = occlusion(G, size * .18 * m.ao, ground=lo[1] > -.05 * size and m.ao > 0, rays=20 if nv < 20000 else 12) if m.ao > 0 else {k: np.ones(len(g[0])) for k, g in G.items()}
        rec = {'lo': lo.round(4).tolist(), 'hi': hi.round(4).tolist(), 'parts': {}, 'marks': m.marks, **m.opts}; tris = 0
        for pn, (V, N, A, T) in G.items():
            q = np.round((V - lo) / np.maximum(hi - lo, 1e-6) * 65535).astype(int)
            rec['parts'][pn] = {'piv': [round(x, 4) for x in m.piv[pn]], 'nv': len(V),
                                'p': pk.add(np.diff(q, axis=0, prepend=np.zeros((1, 3), int)).T.astype(np.uint16), 'u2'),
                                'n': pk.add(np.round(N * 127), 'i1'), 'm': pk.add([names.index(a) for a in A], 'u1'),
                                'o': pk.add(np.round(np.clip(ao[pn], 0, 1) * 255), 'u1'),
                                'i': pk.add(T, 'u2' if len(V) < 65536 else 'u4')}
            if pn in m.keep: rec['parts'][pn]['lo'] = m.keep[pn]
            X = m.aux.get(pn)
            if X is not None:
                P = rec['parts'][pn]
                if X[:, 2].any():
                    P['uv'] = pk.add(np.round(X[:, :2] * 65535), 'u2'); P['um'] = pk.add(X[:, 2], 'u1')
                P['w'] = pk.add(np.round(np.clip(X[:, 3], 0, 1) * 63) * 4 + X[:, 4], 'u1')
                if np.abs(X[:, 5:] - 1).max() > .01: P['t'] = pk.add(np.round(np.clip(X[:, 5:], 0, 2) * 127), 'u1')
            tris += len(T)
        pk.meta['models'][m.name] = rec; m.clear()
        print(f'{m.name}: {tris} tris', flush=True)
    print(path, pk.save(path) // 1024, 'KB')
