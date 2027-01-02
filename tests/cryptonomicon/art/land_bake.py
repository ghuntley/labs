# Bakes unique PBR textures for hero models built with kit.py.
#   blender -b --python land_bake.py -- <work dir> <pack> [names...]   unwrap and bake geometry maps
#   python land_bake.py <work dir> <pack> [names...]                    paint the surfaces
#   python land_bake.py pack <work dir> <pack> <assets dir>             write the pack for js/gfx/land/heroes.js
# The first pass stores position, normal, occlusion, edge wear and material per texel.
# The second paints each material from scanned textures projected in model space, then adds
# chipped edges, panel seams, rivets, mud, dust, rust streaks and markings.
import sys, os, json, math
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)

def bake(work, pack, only):
    import bpy, bmesh, importlib
    from kit import Model, reset
    spec = next(mm.PACKS[pack] for mm in (importlib.import_module(f[:-3]) for f in sorted(os.listdir(HERE)) if f.startswith('land_heroes') and f.endswith('.py')) if pack in mm.PACKS)
    out = f'{work}/props_{pack}'; os.makedirs(out, exist_ok=True)
    for name, (fn, res, cell, o) in spec.items():
        if only and name not in only: continue
        reset(); sc = bpy.context.scene
        m = Model(name, o.get('ao', 1.0), o.get('sharp', 40)); m.micro = o.get('micro', True); m.decals = []
        fn(m)
        # remember each part's recipe
        recipes = {}
        for bm, mt in m.parts: recipes[(mt.c, mt.r, mt.m, mt.k)] = getattr(mt, 'rec', {})
        if 'same' in o:  # another finish on the geometry of an earlier model
            import shutil
            keys = []
            for bm, mt in m.parts:
                k = (mt.c, mt.r, mt.m, mt.k)
                if k not in keys: keys.append(k)
            for e in ('.npz', '_lo.npz', '_g.npz'): shutil.copy(f'{out}/{o["same"]}{e}', f'{out}/{name}{e}')
            json.dump(dict(cell=cell, marks=m.marks, decals=m.decals, o=o, mats=[dict(c=list(c), r=r, m=mm, k=k, **recipes[(c, r, mm, k)]) for c, r, mm, k in keys]), open(f'{out}/{name}.json', 'w'))
            print('BAKED', name, 'as', o['same'], flush=True); continue
        ob = m.build(); me = ob.data
        for q in sc.objects: q.select_set(False)
        ob.select_set(True); bpy.context.view_layer.objects.active = ob
        me.uv_layers.new(name='uv')
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        # spend texels where they show: plain and hidden surfaces get fewer
        bm = bmesh.new(); bm.from_mesh(me); uvl = bm.loops.layers.uv[0]
        dens = []
        for key in m.mats:
            rc = recipes[key]; kd = rc.get('kind', 'paint')
            dens.append(rc.get('uv', {'rubber': .55, 'matte': .35, 'glass': .4, 'lamp': .5, 'chrome': .5}.get(kd, .6 if kd == 'metal' and key[0][0] < .25 else 1.0)))
        seen = set()
        for f in bm.faces:
            if f.index in seen: continue
            isl, todo = [], [f]; seen.add(f.index)
            while todo:
                g = todo.pop(); isl.append(g)
                for l in g.loops:
                    o2 = l.link_loop_radial_next
                    if o2.face.index not in seen and (o2[uvl].uv - l.link_loop_next[uvl].uv).length < 1e-5 and (o2.link_loop_next[uvl].uv - l[uvl].uv).length < 1e-5:
                        seen.add(o2.face.index); todo.append(o2.face)
            k = dens[f.material_index]
            if sum(g.normal.y for g in isl) / len(isl) < -.8 and not o.get('under'): k *= .5
            if k != 1:
                for g in isl:
                    for l in g.loops: l[uvl].uv *= k
        bm.to_mesh(me); bm.free()
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=4 / res, rotate=True, shape_method=o.get('pack', 'CONCAVE'))
        bpy.ops.object.mode_set(mode='OBJECT')
        nv, nl, nt = len(me.vertices), len(me.loops), len(me.polygons)
        co = np.zeros(nv * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        cn = np.zeros(nl * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
        lv = np.zeros(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
        uv = np.zeros(nl * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        mi = np.zeros(nt, np.int32); me.polygons.foreach_get('material_index', mi)
        ed = np.zeros((nl, 4), np.float32); far = .25 * o.get('scale', 1.0)
        for i in range(4):
            buf = np.zeros(nl, np.float32); me.attributes[f'e{i}'].data.foreach_get('value', buf); ed[:, i] = np.minimum(buf / far, 1)
        lo, hi = co.min(0), co.max(0); ext = hi - lo
        # one material carries everything through attributes
        ca = me.color_attributes.new('g0', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', np.concatenate([(co[lv] - lo) / ext, np.ones((nl, 1))], 1).astype(np.float32).ravel())
        ca = me.color_attributes.new('g1', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', np.concatenate([cn * .5 + .5, np.ones((nl, 1))], 1).astype(np.float32).ravel())
        g2 = np.stack([(np.repeat(mi, 3) + 1) / 255., ed[:, 3], np.ones(nl), np.ones(nl)], 1).astype(np.float32)
        ca = me.color_attributes.new('g2', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', g2.ravel())
        ca = me.color_attributes.new('g3', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', np.concatenate([ed[:, :3], np.ones((nl, 1))], 1).astype(np.float32).ravel())
        me.materials.clear(); mt = bpy.data.materials.new('bake'); mt.use_nodes = True; me.materials.append(mt)
        me.polygons.foreach_set('material_index', np.zeros(nt, np.int32))
        nt_ = mt.node_tree; nt_.nodes.clear()
        o_ = nt_.nodes.new('ShaderNodeOutputMaterial'); em = nt_.nodes.new('ShaderNodeEmission'); at = nt_.nodes.new('ShaderNodeVertexColor'); tx = nt_.nodes.new('ShaderNodeTexImage')
        nt_.links.new(at.outputs[0], em.inputs[0]); nt_.links.new(em.outputs[0], o_.inputs[0]); nt_.nodes.active = tx
        sc.render.bake.margin = 4; sc.cycles.samples = 1; sc.cycles.use_denoising = False
        maps = {}
        def grab(k, kind='EMIT'):
            img = bpy.data.images.new(k, res, res, alpha=True, float_buffer=True, is_data=True); img.generated_color = (0, 0, 0, 0); tx.image = img
            bpy.ops.object.bake(type=kind, margin=4)
            a = np.zeros(res * res * 4, np.float32); img.pixels.foreach_get(a); maps[k] = a.reshape(res, res, 4)[::-1, :, :3].copy()
        for k in ('g0', 'g1', 'g2', 'g3'): at.layer_name = k; grab(k)
        sc.world.light_settings.distance = m.ao; sc.cycles.samples = 32; grab('ao', 'AO')
        np.savez_compressed(f'{out}/{name}_g.npz', pos=maps['g0'] * ext + lo, nrm=(maps['g1'] * 2 - 1).astype(np.float16), id=np.round(maps['g2'][..., 0] * 255).astype(np.uint8), edge=(np.minimum(maps['g2'][..., 1], maps['g3'].min(2)) * far).astype(np.float16), ao=maps['ao'][..., 0].astype(np.float16))
        def export(me, path):
            nv, nl = len(me.vertices), len(me.loops)
            co = np.zeros(nv * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
            cn = np.zeros(nl * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
            lv = np.zeros(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
            uv = np.zeros(nl * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
            key = np.concatenate([lv[:, None], np.round(cn * 40), np.round(uv * 8000)], 1).astype(np.int32)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            np.savez(path, p=co[lv[first]], n=cn[first], uv=uv[first], i=inv.reshape(-1).astype(np.uint32))
            return len(first)
        nvert = export(me, f'{out}/{name}.npz')
        # a lighter copy sharing the same textures, for phones and distance
        dm = ob.modifiers.new('d', 'DECIMATE'); dm.ratio = o.get('lod', .3); dm.use_collapse_triangulate = True
        low = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        export(low, f'{out}/{name}_lo.npz')
        json.dump(dict(cell=cell, marks=m.marks, decals=m.decals, o=o, mats=[dict(c=list(c), r=r, m=mm, k=k, **recipes[(c, r, mm, k)]) for c, r, mm, k in m.mats]), open(f'{out}/{name}.json', 'w'))
        print('BAKED', name, nt, 'tris', nvert, 'verts', len(low.polygons), 'low', flush=True)

# ---------------------------------------------------------------- painting
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

class Noise:
    def __init__(s, seed=1, n=64):
        s.n = n; s.g = np.random.default_rng(seed).random((n, n, n)).astype(np.float32)
    def __call__(s, p):
        i = np.floor(p).astype(np.int32); f = p - i; f = f * f * (3 - 2 * f); n = s.n
        x0, y0, z0 = (i[:, k] % n for k in range(3)); x1, y1, z1 = (x0 + 1) % n, (y0 + 1) % n, (z0 + 1) % n; g = s.g
        l = lambda a, b, t: a + (b - a) * t
        return l(l(l(g[x0, y0, z0], g[x1, y0, z0], f[:, 0]), l(g[x0, y1, z0], g[x1, y1, z0], f[:, 0]), f[:, 1]), l(l(g[x0, y0, z1], g[x1, y0, z1], f[:, 0]), l(g[x0, y1, z1], g[x1, y1, z1], f[:, 0]), f[:, 1]), f[:, 2])
    def fbm(s, p, o=4):
        t, a, tot = 0, .5, 0
        for i in range(o): t = t + a * s(p); tot += a; a *= .5; p = p * 2.03 + 7.1
        return np.clip((t / tot - .5) * 2.2 + .5, 0, 1)

SCANS = {}
def scan(work, k):
    if k not in SCANS:
        from PIL import Image
        c = np.asarray(Image.open(f'{work}/tex/{k}_c.jpg').convert('RGB').resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255
        hp = f'{work}/tex/{k}_h.jpg'
        h = np.asarray(Image.open(hp).convert('L').resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255 if os.path.exists(hp) else c.mean(2)
        rp = f'{work}/tex/{k}_r.jpg'
        r = np.asarray(Image.open(rp).convert('L').resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255 if os.path.exists(rp) else np.full((512, 512), .5, np.float32)
        SCANS[k] = (c, c.reshape(-1, 3).mean(0), (h - h.mean()) / (h.std() + 1e-4), r - r.mean())
    return SCANS[k]

def tri(work, k, p, n, scale, rot=False):
    """Triplanar lookup; returns colour ratio to the mean, raw colour, height, roughness offset."""
    c, mean, h, r = scan(work, k); w = np.abs(n) ** 4; w /= w.sum(1, keepdims=True) + 1e-6
    C = np.zeros((len(p), 3), np.float32); H = np.zeros(len(p), np.float32); R = np.zeros(len(p), np.float32)
    for ax, (a, b) in enumerate(((2, 1), (0, 2), (0, 1))):
        if rot: a, b = b, a
        u = ((p[:, a] / scale) % 1 * 511).astype(int); v = ((-p[:, b] / scale) % 1 * 511).astype(int)
        C += c[v, u] * w[:, ax:ax + 1]; H += h[v, u] * w[:, ax]; R += r[v, u] * w[:, ax]
    return C / np.maximum(mean, .02), C, H, R

def star(u, v):
    """Inside a five-pointed star of outer radius 1, one point up."""
    w = np.pi / 5; phi = np.abs((np.arctan2(u, v) + w) % (2 * w) - w)
    return np.hypot(u, v) < .4 * np.sin(w) / (.4 * np.sin(w - phi) + np.sin(phi))

def inside(pts, u, v):
    """Signed distance to a polygon, positive inside."""
    pts = np.asarray(pts, np.float32); d = np.full(len(u), 1e9, np.float32); ins = np.zeros(len(u), bool)
    for (x0, y0), (x1, y1) in zip(pts, np.roll(pts, -1, 0)):
        ex, ey = x1 - x0, y1 - y0; wx, wy = u - x0, v - y0; t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-9), 0, 1)
        d = np.minimum(d, np.hypot(wx - ex * t, wy - ey * t))
        ins ^= ((y0 > v) != (y1 > v)) & (u < x0 + ex * (v - y0) / (ey + 1e-12))
    return np.where(ins, d, -d)

def pathdist(pts, u, v):
    d = np.full(len(u), 1e9, np.float32)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        ex, ey = x1 - x0, y1 - y0; wx, wy = u - x0, v - y0; t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-9), 0, 1)
        d = np.minimum(d, np.hypot(wx - ex * t, wy - ey * t))
    return d

def glaze(mt, p, n, c, r, m, h, mask, px):
    """Windows, shut lines and trim painted onto a body in model space. view: 'side' (z,y), 'front' (x,y), 'top' (x,z)."""
    for g in mt.get('panes', []):
        view = g.get('view', 'side')
        if view == 'side': u, v, f = p[:, 2], p[:, 1], np.abs(n[:, 0]) > g.get('f', .45)
        elif view == 'front': u, v, f = p[:, 0], p[:, 1], n[:, 2] > g.get('f', .3)
        elif view == 'back': u, v, f = p[:, 0], p[:, 1], n[:, 2] < -g.get('f', .3)
        else: u, v, f = p[:, 0], p[:, 2], n[:, 1] > g.get('f', .3)
        if 'zr' in g: f = f & (p[:, 2] > g['zr'][0]) & (p[:, 2] < g['zr'][1])
        if not f.any(): continue
        i = np.where(f)[0]
        if 'line' in g:
            d = pathdist(g['line'], u[i], v[i]); w = max(g.get('w', .006), px * .6); q = ss(w * 1.5, w * .5, d) * min(1, g.get('w', .006) / (px * .6) + .5)
            c[i] = c[i] * (1 - q[:, None]) + np.array(g.get('col', (.03, .03, .03))) * q[:, None]; h[i] -= q * g.get('bump', 1.5)
            if 'r' in g: r[i] = r[i] * (1 - q) + g['r'] * q; m[i] = m[i] * (1 - q) + g.get('m', 0) * q; mask[i] *= 1 - q
            continue
        d = inside(g['pts'], u[i], v[i]); tw = g.get('tw', .02)
        if tw:
            q = ss(-tw - px, -tw + px, d)[:, None]; c[i] = c[i] * (1 - q) + np.array(g.get('trim', (.05, .05, .05))) * q
            r[i] = r[i] * (1 - q[:, 0]) + g.get('tr', .5) * q[:, 0]; m[i] = m[i] * (1 - q[:, 0]) + g.get('tm', 0) * q[:, 0]; mask[i] *= 1 - q[:, 0]
        q = ss(-px, px, d)[:, None]
        c[i] = c[i] * (1 - q) + np.array(g.get('col', (.07, .09, .11))) * q; r[i] = r[i] * (1 - q[:, 0]) + g.get('r', .06) * q[:, 0]; m[i] = m[i] * (1 - q[:, 0]) + g.get('m', .2) * q[:, 0]
        mask[i] *= 1 - q[:, 0]; h[i] -= q[:, 0] * g.get('bump', 1.0)
    return c, r, m, h, mask

_txt = {}
def textmask(t):
    if t not in _txt:
        from PIL import Image, ImageDraw, ImageFont
        F = ImageFont.truetype(f'{WORK}/fonts/cond.ttf', 96)
        try: F.set_variation_by_axes([700])
        except Exception: pass
        b = F.getbbox(t); im = Image.new('L', (b[2] - b[0] + 8, b[3] - b[1] + 8)); ImageDraw.Draw(im).text((4 - b[0], 4 - b[1]), t, 255, F)
        _txt[t] = np.asarray(im).astype(np.float32) / 255
    return _txt[t]

def paint(work, pack, only):
    from PIL import Image
    global WORK; WORK = work
    out = f'{work}/props_{pack}'; N = Noise(3); meta = {}
    names = sorted(f[:-5] for f in os.listdir(out) if f.endswith('.json') and f != 'meta.json')
    for name in names:
        J = json.load(open(f'{out}/{name}.json'))
        meta[name] = dict(imgs=[name], cell=J['cell'], same=J['o'].get('same'), marks=J['marks'], maps=[f'{out}/{name}_{k}.png' for k in 'cnr'], paint=next((mt['c'] for mt in J['mats'] if mt.get('tint')), None))
        if only and name not in only: continue
        G = np.load(f'{out}/{name}_g.npz'); ID = G['id']; S = ID.shape[0]; ok = ID > 0
        P = G['pos'][ok]; Nn = G['nrm'][ok].astype(np.float32); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-6
        E = G['edge'][ok].astype(np.float32); from scipy.ndimage import uniform_filter
        wgt = uniform_filter(ok.astype(np.float32), 3); AO = np.clip((uniform_filter(np.where(ok, G['ao'], 0).astype(np.float32), 3) / np.maximum(wgt, 1e-3))[ok], 0, 1); ids = ID[ok] - 1
        o = J['o']; age = o.get('age', 1.0); ground = o.get('ground', 0.0); sc = o.get('scale', 1.0)
        C = np.zeros((len(P), 3), np.float32); R = np.zeros(len(P), np.float32); Mt = np.zeros(len(P), np.float32); H = np.zeros(len(P), np.float32); K = np.zeros(len(P), np.float32)
        n1 = N.fbm(P * 1.3 / sc); n2 = N.fbm(P * 7 / sc + 3); n3 = N(P * 45 / sc); n4 = N.fbm(P * 18 / sc + 11, 3)
        streak = N.fbm(P * np.array([9, .5, 9]) / sc + 5, 3)
        up = Nn[:, 1]; hgt = P[:, 1] - ground
        Pf0 = np.zeros((S, S, 3), np.float32); Pf0[ok] = P; st0 = np.linalg.norm(Pf0[:, 1:] - Pf0[:, :-1], axis=2)[ok[:, 1:] & ok[:, :-1]]; px = float(np.median(st0[st0 > 0])) if (st0 > 0).any() else .01
        for i, mt in enumerate(J['mats']):
            k = ids == i
            if not k.any(): continue
            p, n, e, ao = P[k], Nn[k], E[k], AO[k]; a1, a2, a3, a4, st, u_, hg = n1[k], n2[k], n3[k], n4[k], streak[k], up[k], hgt[k]
            kind = mt.get('kind', {0: 'matte', 1: 'paint', 2: 'wood', 3: 'metal', 4: 'cloth', 5: 'stone', 6: 'lamp', 7: 'glass'}.get(mt['k'], 'matte'))
            base = np.array(mt['c'], np.float32); c = np.tile(base, (k.sum(), 1)); r = np.full(k.sum(), mt['r'], np.float32); m = np.full(k.sum(), mt['m'], np.float32); h = np.zeros(k.sum(), np.float32); mask = np.full(k.sum(), .5 if mt.get('tint') else 0, np.float32)
            wear = mt.get('wear', 1.0) * age; dirt = mt.get('dirt', 1.0) * age
            if 'camo' in mt:
                for j, cc in enumerate(mt['camo']):
                    q = ss(.56, .6, N.fbm(p * mt.get('cs', .9) / sc + 20 * j + 4, 3))[:, None]; c = c * (1 - q) + np.array(cc) * q
            if 'under' in mt:  # two-tone: another colour below a line or on downward faces
                cc, lim = mt['under']; q = (ss(.1, -.3, u_) if lim is None else ss(lim + .03, lim - .03, p[:, 1] + (a2 - .5) * .05))[:, None]; c = c * (1 - q) + np.array(cc) * q
            for y0, y1, cc in mt.get('stripes', []):  # horizontal bands
                q = (ss(y0 - px, y0 + px, p[:, 1]) * ss(y1 + px, y1 - px, p[:, 1]))[:, None]; c = c * (1 - q) + np.array(cc) * q
            if kind in ('paint', 'metal', 'gloss'):
                ratio, raw, hh, rr = tri(work, mt.get('tex', 'b_paint'), p, n, mt.get('ts', 1.2) * sc)
                amt = mt.get('amt', .18 if kind != 'gloss' else .03)
                c *= np.clip(1 + (ratio.mean(1, keepdims=True) - 1) * amt, .6, 1.5); c *= (1 + (a1[:, None] - .5) * .16 * min(wear, 1)); r += rr * amt * wear + (a2 - .5) * (.12 if kind != 'gloss' else .04) * min(1, amt * 6); h += hh * .4 * amt
                if kind == 'paint': c = c + (ss(.3, 1, u_) * .05 * wear)[:, None] * np.array([1, .95, .85])  # sun fade
                if 'seam' in mt:
                    sx, sy = mt['seam']; an = np.abs(n); ax = an.argmax(1)
                    U_ = np.where(ax == 0, p[:, 2], p[:, 0]); V_ = np.where(ax == 1, p[:, 2], p[:, 1])
                    row = np.floor(V_ / sy); uu = (U_ / sx + (row % 2) * .5); fu = (uu % 1) * sx; fv = (V_ / sy % 1) * sy
                    du = np.minimum(fu, sx - fu); dv = np.minimum(fv, sy - fv); d = np.minimum(du, dv); wdt = mt.get('sw', .006 * sc)
                    line = ss(wdt * 1.5, wdt * .5, d); cellv = ((np.floor(uu) * 12.9898 + row * 78.233) % 1.0)
                    c *= (1 - .45 * line)[:, None] * (.95 + .1 * np.abs(cellv))[:, None]; h -= line * 1.5
                    if mt.get('rivet'):
                        sp = mt['rivet']; rv = np.minimum(np.hypot(np.abs(du - sp * .5), (V_ / sp % 1 - .5) * sp), np.hypot(np.abs(dv - sp * .5), (U_ / sp % 1 - .5) * sp))
                        rv = ss(sp * .22, sp * .1, rv); h += rv * 1.2; c *= (1 + .12 * rv)[:, None]
                if 'panes' in mt: c, r, m, h, mask = glaze(mt, p, n, c, r, m, h, mask, px)
                for dcl in (J['decals'] if mt.get('marks', True) else []):
                    ctr, ax_u, ax_v, size = np.array(dcl['c']), np.array(dcl['u']), np.array(dcl['v']), dcl['s']
                    nrm = np.cross(ax_u, ax_v); rel = p - ctr; facing = (n @ nrm > .5) & (np.abs(rel @ nrm) < dcl.get('d', .3))
                    if not facing.any(): continue
                    du_, dv_ = rel @ ax_u / size, rel @ ax_v / size
                    if dcl['t'] == 'star':
                        q = star(du_, dv_) & facing
                        if dcl.get('ring'): rr_ = np.hypot(du_, dv_); q |= (rr_ < 1.25) & (rr_ > 1.1) & facing
                        if dcl.get('bars'):
                            disc = (np.hypot(du_, dv_) < 1.05) & facing; bar = (np.abs(du_) < 2.0) & (np.abs(dv_) < .32) & facing; outer = (np.abs(du_) < 2.1) & (np.abs(dv_) < .42) & facing
                            c[outer | disc] = (.1, .13, .25); c[bar] = (.85, .85, .82); c[disc] = (.1, .13, .25)
                        q = q.astype(np.float32)
                    elif dcl['t'] == 'disc': q = ((np.hypot(du_, dv_) < 1) & facing).astype(np.float32)
                    elif dcl['t'] == 'band': q = ((np.abs(du_) < 1) & (np.abs(dv_) < dcl.get('h', 50)) & facing).astype(np.float32)
                    elif dcl['t'] == 'rect': q = ((np.abs(du_) < 1) & (np.abs(dv_) < dcl.get('h', 1)) & facing).astype(np.float32)
                    else:
                        T_ = textmask(dcl['t']); asp = T_.shape[1] / T_.shape[0]; x = ((du_ / asp) * .5 + .5); y = .5 - dv_ * .5
                        ins = facing & (x >= 0) & (x < 1) & (y >= 0) & (y < 1); q = np.zeros(len(p), np.float32); q[ins] = T_[(y[ins] * T_.shape[0]).astype(int), (x[ins] * T_.shape[1]).astype(int)]
                    q = (q * ss(.1, .4, a4 * .6 + a2 * .4 + .3 - .15 * wear))[:, None] * .9; mask = mask * (1 - q[:, 0])
                    c = c * (1 - q) + np.array(dcl.get('col', (.82, .8, .74))) * q
                if kind != 'gloss':
                    w1 = min(wear, 1.5); rust = mt.get('rust', .5)
                    chip = ss(.62, .75, (1 - np.clip(e / (.03 * sc), 0, 1)) * .7 * w1 + (a4 - .5) * .8 + (a3 - .5) * .3) * (wear > 0) * .85
                    chip = np.maximum(chip, ss(.97 - .08 * max(0, rust - .5), 1.02 - .08 * max(0, rust - .5), a4 * .5 + a2 * .6) * .8 * min(1, wear))
                    bare = np.array(mt.get('bare', (.36, .35, .33) if kind == 'paint' else (.6, .6, .6)))
                    _, rustc, rh, _ = tri(work, 'b_rust', p, n, 1.0 * sc)
                    rustc = rustc * np.array([.75, .62, .55])
                    rusty = np.clip(ss(.4, .7, a1 + (1 - ao) * .4) * rust * wear, 0, 1)
                    c = c * (1 - chip[:, None]) + (bare * (1 - rusty[:, None]) + rustc * rusty[:, None]) * chip[:, None]
                    m = m * (1 - chip) + chip * (.7 - .7 * rusty); r = r * (1 - chip) + chip * (.45 + .45 * rusty); h -= chip * .5; mask = mask * (1 - chip)
                    run = (ss(.66, .95, st) * (1 - np.abs(u_)) * min(1.2, rust * wear) * .4 * ss(.3, .7, a1))[:, None]; c = c * (1 - run) + rustc * run
                    if rust > 1:  # corrosion over whole panels
                        q = (ss(.5, .8, a1 * .5 + a2 * .6 + rh * .08) * min(1, rust - 1))[:, None]; c = c * (1 - q) + rustc * .8 * q; r = r * (1 - q[:, 0]) + .9 * q[:, 0]; m = m * (1 - q[:, 0]); h += rh * q[:, 0] * .6
            elif kind == 'wood':
                ratio, raw, hh, rr = tri(work, mt.get('tex', 'b_wood'), p, n, mt.get('ts', 1.5) * sc, mt.get('rot', False))
                c = c * np.clip(ratio, .3, 2.2) * (1 + (a1[:, None] - .5) * .3); h += hh * .8; r += rr * .5
            elif kind == 'cloth':
                ratio, raw, hh, rr = tri(work, mt.get('tex', 'b_cloth'), p, n, mt.get('ts', .5) * sc)
                c *= np.clip(1 + (ratio.mean(1, keepdims=True) - 1) * .4, .6, 1.5) * (1 + (a1[:, None] - .5) * .25)
                fold = N.fbm(p * np.array([5, 1.6, 5]) / sc, 3); h += hh * .25 + (fold - .5) * 5 * mt.get('fold', 1); c *= (.92 + .16 * fold)[:, None]
                c *= (1 - .14 * ss(.55, .95, st * .6 + a1 * .5) * min(wear, 1))[:, None]
                if 'stitch' in mt:  # sewn panels
                    sp = mt['stitch']; f = np.abs((p[:, 2] / sp) % 1 - .5) * sp; ln = ss(.012 * sc, .004 * sc, sp / 2 - f); c *= (1 - .25 * ln)[:, None]; h += ln * 1.5
            elif kind == 'rubber':
                c *= (.8 + .4 * a2)[:, None]; h += (a3 - .5) * .5
            elif kind == 'stone':
                ratio, raw, hh, rr = tri(work, mt.get('tex', 'b_stone'), p, n, mt.get('ts', 2.0) * sc)
                c = (raw * mt.get('gain', 1.0)) if mt.get('raw') else c * np.clip(ratio, .3, 2.2); h += hh; r += rr * .4
            elif kind == 'leather':
                ratio, raw, hh, rr = tri(work, 'b_leather', p, n, .4); c *= np.clip(ratio.mean(1, keepdims=True), .5, 1.6); h += hh * .5
            elif kind == 'glass':
                g = ss(.6, 1.0, a2 * .7 + (1 - ao) * .6) * .35 * min(wear, 1); c = c + g[:, None] * np.array([.16, .14, .11]); r = r + g * .5; dirt *= .3
            elif kind == 'lamp':
                dirt = 0; h += np.sin(p[:, 0] * 300) * .4; mask = np.full(k.sum(), .7 + .3 * mt.get('glow', 0), np.float32) if mt.get('glow') else mask
            elif kind == 'chrome':
                r = r + (a2 - .5) * .12 + ss(.7, .9, a4) * .2 * wear; dirt *= .4
            else:
                c *= (.9 + .2 * a2)[:, None]; h += (a3 - .5) * .3
            if 'foul' in mt:  # marine growth and corrosion over a wreck
                amt = mt['foul']; _, gc, gh, _ = tri(work, 'b_growth', p, n, 1.5 * sc)
                q = (ss(.45, .85, a1 * .5 + a2 * .5 + u_ * .2 + (amt - .6) + gh * .05) * .85)[:, None]
                g2 = gc.mean(1, keepdims=True) * np.array([.42, .46, .36]) * (.7 + .6 * a4[:, None])
                c = c * (1 - q) + g2 * q; r = r * (1 - q[:, 0]) + .95 * q[:, 0]; m = m * (1 - q[:, 0]); h += gh * q[:, 0] * 1.5
            if 'wet' in o:  # slime and wetness about the waterline
                wl, wh = o['wet']; q = ss(wl + wh, wl, p[:, 1] + (a2 - .5) * wh)
                c = c * (1 - .5 * q[:, None]) + np.array([.12, .14, .08]) * .5 * q[:, None] * (.6 + .8 * a4[:, None]); r = r * (1 - q * .6) + .3 * q * .6
            if dirt > 0:
                cav = np.clip((1 - ao) * 1.3, 0, 1)
                grime = np.clip(cav * .7 + (a2 - .5) * .5, 0, 1)[:, None] * .55 * min(1.2, dirt)
                c = c * (1 - grime) + c * np.array([.45, .4, .33]) * grime
                if o.get('mud', .8) > 0:
                    mh = o.get('mudh', .9); mud = ss(mh, mh * .2, hg + (a2 - .5) * .7 + (a4 - .5) * .3) * o.get('mud', .8) * min(1, dirt)
                    mud = np.clip(mud + ss(.8, .95, a3 * .5 + a4 * .6) * ss(mh * 1.8, mh, hg) * .5 * o.get('mud', .8), 0, 1)
                    mc = np.array(o.get('mudc', (.33, .28, .22))) * (.8 + .4 * a4)[:, None]
                    c = c * (1 - mud[:, None]) + mc * mud[:, None]; mask = mask * (1 - mud) if not mt.get('glow') else mask; r = r * (1 - mud) + .95 * mud; m = m * (1 - mud); h += mud * a3 * 1.5
                dust = (ss(.5, .95, u_) * ss(.35, .8, a1 * .6 + a2 * .5) * .35 * o.get('dust', 1) * min(1, dirt))[:, None]
                c = c * (1 - dust) + np.array([.5, .46, .4]) * dust; r = r + dust[:, 0] * .5; m = m * (1 - dust[:, 0])
            C[k], R[k], Mt[k], H[k], K[k] = c, r, m, h, mask
        def img(v, fill=0):
            a = np.full((S, S) + v.shape[1:], fill, np.float32); a[ok] = v; return a
        Hm = img(H); Pf = img(P)
        # normals from the painted height, ignoring steps across island borders
        def d(ax):
            a, b = np.roll(Hm, -1, ax), np.roll(Hm, 1, ax); jump = np.linalg.norm(np.roll(Pf, -1, ax) - np.roll(Pf, 1, ax), axis=2) > .15 * sc * 1024 / S
            return np.where(jump, 0, (a - b) * .5)
        gx, gy = d(1), d(0); kk = o.get('bump', .9)
        nx, ny = -gx * kk, gy * kk; l = np.sqrt(nx * nx + ny * ny + 1)
        nrm = np.dstack([nx / l * .5 + .5, ny / l * .5 + .5, img(K)])  # blue: paint mask up to .5, glow above .7
        col = img(np.clip(C, 0, 1) * (.8 + .2 * AO)[:, None], .3)
        arm = img(np.stack([.25 + .75 * AO, np.clip(R, .05, 1), np.clip(Mt, 0, 1)], 1), .5)
        from scipy.ndimage import distance_transform_edt
        idx = distance_transform_edt(~ok, return_distances=False, return_indices=True)
        for k, a in (('c', col), ('n', nrm), ('r', arm)): Image.fromarray((np.clip(a[idx[0], idx[1]], 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/{name}_{k}.png')
        print('PAINTED', name, flush=True)
    json.dump(meta, open(f'{out}/meta.json', 'w'))

def pack(work, pack, dst):
    """Writes <pack>.bin with full and light geometry, <pack>.webp, <pack>_n.webp (normal xy, mask) and <pack>_r.webp."""
    from PIL import Image
    from pack import Pack
    src = f'{work}/props_{pack}'; meta = json.load(open(f'{src}/meta.json'))
    U = 128; G = 4
    while True:
        occ = np.zeros((G, G), bool); at = {}
        for n in sorted(meta, key=lambda n: -meta[n]['cell']):
            c = meta[n]['cell']; pos = next(((x, y) for y in range(G - c + 1) for x in range(G - c + 1) if not occ[y:y + c, x:x + c].any()), None)
            if pos is None: break
            occ[pos[1]:pos[1] + c, pos[0]:pos[0] + c] = True; at[n] = pos
        if len(at) == len(meta): break
        G += 2
    W, Hh = (max(at[n][0] + meta[n]['cell'] for n in at)) * U, (max(at[n][1] + meta[n]['cell'] for n in at)) * U
    sheets = [Image.new('RGB', (W, Hh), f) for f in ((90, 90, 90), (128, 128, 0), (255, 180, 0))]
    pk = Pack(models={}); P, N, UV, I = [], [], [], []; vo = io = 0; pad = 4
    for n, m in meta.items():
        s = m['cell'] * U; x, y = at[n][0] * U, at[n][1] * U
        for sh, f in zip(sheets, m['maps']):
            im = Image.open(f).convert('RGB'); sh.paste(im.resize((s, s), Image.BILINEAR), (x, y)); sh.paste(im.resize((s - 2 * pad, s - 2 * pad), Image.LANCZOS), (x + pad, y + pad))
        d0 = np.load(f'{src}/{n}.npz'); lo, hi = d0['p'].min(0), d0['p'].max(0); ext = np.maximum(hi - lo, 1e-4)
        e = pk.meta['models'][n] = dict(lo=[round(float(v), 4) for v in lo], ext=[round(float(v), 4) for v in ext], marks=m['marks'])
        if m.get('paint'): e['paint'] = [round(v, 3) for v in m['paint']]
        e['cell'] = [round(v, 6) for v in ((x + pad) / W, (y + pad) / Hh, (s - 2 * pad) / W, (s - 2 * pad) / Hh)]
        if m.get('same'):
            e['same'] = m['same']; continue
        for key, f in (('', n), ('l', n + '_lo')):
            d = np.load(f'{src}/{f}.npz'); uv = np.clip(d['uv'], 0, 1); p = d['p']; assert len(p) < 65536, n
            out = np.stack([uv[:, 0], 1 - uv[:, 1]], 1)
            # coarse steps compress far better and stay well under a millimetre on a car
            P.append((np.round(np.clip((p - lo) / ext, 0, 1) * 4095) * 16).astype(np.uint16)); N.append((np.round(d['n'] * 63) * 2).astype(np.int8)); UV.append((np.round(out * 4095) * 16).astype(np.uint16)); I.append(d['i'].astype(np.uint16))
            e['v' + key] = [vo, len(p)]; e['i' + key] = [io, len(d['i'])]; vo += len(p); io += len(d['i'])
    for e in pk.meta['models'].values():
        if 'same' in e:
            b = pk.meta['models'][e.pop('same')]
            for k in ('v', 'i', 'vl', 'il', 'lo', 'ext'): e[k] = b[k]
    for k, a in (('p', P), ('n', N), ('uv', UV), ('i', I)): pk.add(k, np.concatenate(a))
    os.makedirs(dst, exist_ok=True); pk.save(f'{dst}/{pack}.bin')
    sheets[0].save(f'{dst}/{pack}.webp', quality=74, method=6)
    half = (W // 2, Hh // 2)
    sheets[1].resize(half, Image.BOX).save(f'{dst}/{pack}_n.webp', quality=72, method=6); sheets[2].resize(half, Image.BOX).save(f'{dst}/{pack}_r.webp', quality=70, method=6)
    print(pack, W, Hh, vo, 'verts', io // 3, 'tris', [os.path.getsize(f'{dst}/{pack}{e}') // 1024 for e in ('.bin', '.webp', '_n.webp', '_r.webp')], 'KB')

if __name__ == '__main__':
    if sys.argv[1] == 'pack': pack(*sys.argv[2:5]); sys.exit()
    if '--' in sys.argv: a = sys.argv[sys.argv.index('--') + 1:]; bake(a[0], a[1], a[2:])
    else: paint(sys.argv[1], sys.argv[2], sys.argv[3:])
