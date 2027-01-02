"""Grows branches, sprays, grass and flowers in 3D from scanned leaves and renders them in Blender
to the cards of the foliage atlas.
  blender -b --python foliage.py -- [tile names...]"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import bpy
import numpy as np
from PIL import Image
from scipy import ndimage
from fetch import leaves
from pack import WORK, save_img, args
from geo import norm

D = f'{WORK}/fol'; os.makedirs(D, exist_ok=True)
TILES = ['pine', 'oak', 'maple', 'twigs', 'grass', 'flowers', 'blossom', 'drygrass',
         'birch', 'grey', 'apple', 'fern', 'pine2', 'sumac', 'ixchel', 'vines']
# which way the stems point in each scan, in degrees to turn anticlockwise so they point down
TURN = {'LeafSet019': 90}


def cut(asset):
    """Split a scan sheet into single leaves standing stem down. Returns a material and uv boxes."""
    d = leaves(asset); col, alpha = f'{d}/{asset}_1K-JPG_Color.jpg', f'{d}/{asset}_1K-JPG_Opacity.jpg'
    c = np.asarray(Image.open(col).convert('RGB')); a = np.asarray(Image.open(alpha).convert('L'))
    lab, n = ndimage.label(ndimage.binary_dilation(a > 90, iterations=3))
    objs = [(i + 1, s) for i, s in enumerate(ndimage.find_objects(lab))]
    area = ndimage.sum(np.ones_like(a), lab, range(1, n + 1))
    objs = [o for o in objs if area[o[0] - 1] > area.max() * 0.25]
    pieces = []
    for i, s in objs:
        im = np.dstack([c[s], a[s] * (lab[s] == i)]).astype(np.uint8)
        pieces.append(np.rot90(im, TURN.get(asset, 0) // 90))
    H = 256; pieces = [np.asarray(Image.fromarray(p).resize((max(8, int(p.shape[1] * H / p.shape[0])), H), Image.LANCZOS)) for p in pieces]
    W = sum(p.shape[1] + 8 for p in pieces); sheet = np.zeros((H + 8, W, 4), np.uint8); boxes = []; x = 4
    for p in pieces:
        w = p.shape[1]; sheet[4:4 + H, x:x + w] = p
        boxes.append((x / W, 4 / (H + 8), (x + w) / W, (H + 4) / (H + 8), w / H)); x += w + 8
    m = sheet[..., 3] > 100; _, (iy, ix) = ndimage.distance_transform_edt(~m, return_indices=True); sheet[..., :3] = sheet[iy, ix, :3]
    path = f'{D}/src_{asset}.png'; Image.fromarray(sheet).save(path)
    return path, boxes


def material(name, path=None, col=(0.1, 0.07, 0.05), trans=0.25, hue=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links
    b = N['Principled BSDF']; b.inputs['Roughness'].default_value = 0.6; b.inputs['Specular IOR Level'].default_value = 0.25
    vc = N.new('ShaderNodeVertexColor'); vc.layer_name = 'c'
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
    L.new(vc.outputs[0], mx.inputs[7])
    if path:
        t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path, check_existing=True); t.image.alpha_mode = 'CHANNEL_PACKED'
        src = t.outputs[0]
        if hue:
            h = N.new('ShaderNodeHueSaturation'); h.inputs['Hue'].default_value, h.inputs['Saturation'].default_value, h.inputs['Value'].default_value = hue
            L.new(src, h.inputs['Color']); src = h.outputs[0]
        L.new(src, mx.inputs[6])
    else: mx.inputs[6].default_value = (*col, 1)
    L.new(mx.outputs[2], b.inputs['Base Color'])
    tr = N.new('ShaderNodeBsdfTranslucent'); L.new(mx.outputs[2], tr.inputs[0])
    mix = N.new('ShaderNodeMixShader'); mix.inputs[0].default_value = trans; L.new(b.outputs[0], mix.inputs[1]); L.new(tr.outputs[0], mix.inputs[2])
    out = mix.outputs[0]
    if path:
        tp = N.new('ShaderNodeBsdfTransparent'); m2 = N.new('ShaderNodeMixShader')
        L.new(t.outputs[1], m2.inputs[0]); L.new(tp.outputs[0], m2.inputs[1]); L.new(out, m2.inputs[2]); out = m2.outputs[0]
    L.new(out, N['Material Output'].inputs[0])
    return m


class Grow:
    """Geometry in the card plane: x right, z up, y depth (camera looks along +y). Frame is -1..1."""
    def __init__(s, seed): s.r = np.random.default_rng(seed); s.g = {}; s.mats = {}
    def use(s, key, asset=None, **kw):
        if asset: path, boxes = cut(asset)
        else: path, boxes = None, [(0, 0, 1, 1, 1)]
        s.mats[key] = material(key, path, **kw); s.g[key] = dict(V=[], F=[], U=[], C=[], n=0, boxes=boxes); return key
    def add(s, key, P, uv, col):
        g = s.g[key]; a, b = P.shape[:2]; i = np.arange(a * b).reshape(a, b) + g['n']
        g['F'].append(np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4))
        g['V'].append(P.reshape(-1, 3)); g['U'].append(np.asarray(uv).reshape(-1, 2)); g['C'].append(np.broadcast_to(col, P.shape).reshape(-1, 3)); g['n'] += a * b
    def rv(s, k=1.0): return s.r.normal(0, k, 3)
    def leaf(s, key, p, d, L, col=(1, 1, 1), face=(0, -1, 0.3), tilt=0.6, droop=0.15, fold=0.25, n=4, wide=1.0):
        bx = s.g[key]['boxes']; u0, v0, u1, v1, asp = bx[s.r.integers(len(bx))]
        d = norm(np.asarray(d, float)); f = norm(np.asarray(face, float) + s.rv(tilt)); side = norm(np.cross(d, f)); up = np.cross(side, d)
        t = np.linspace(0, 1, n + 1)[:, None, None]; w = np.array([-1, 0, 1.])[None, :, None]; W = L * asp * wide / 2
        P = np.asarray(p) + d * L * t + side * W * w + up * W * fold * np.abs(w) + np.array([0, 0, -droop * L]) * t * t - up * 0.1 * L * t * t
        uv = np.zeros((n + 1, 3, 2)); uv[..., 0] = u0 + (u1 - u0) * (w[0, :, 0] + 1) / 2; uv[..., 1] = (v0 + (v1 - v0) * t[:, 0]).reshape(-1, 1)
        s.add(key, P, uv, np.asarray(col, float))
    def stem(s, pts, r0, r1, col=(1, 1, 1), key='stem'):
        pts = np.asarray(pts, float); T = norm(np.gradient(pts, axis=0)); A = norm(np.cross(T, [0.3, 1, 0.2])); B = np.cross(T, A)
        ang = np.linspace(0, 2 * np.pi, 6); r = np.linspace(r0, r1, len(pts))[:, None, None]
        P = pts[:, None] + (np.cos(ang)[None, :, None] * A[:, None] + np.sin(ang)[None, :, None] * B[:, None]) * r
        s.add(key, P, np.zeros(P.shape[:2] + (2,)), np.asarray(col, float))
    def blade(s, key, pts, w, c0, c1, side=(1, 0, 0)):
        pts = np.asarray(pts, float); n = len(pts); T = norm(np.gradient(pts, axis=0)); S = norm(np.cross(T, np.cross(side, T))); N = np.cross(T, S)
        t = np.linspace(0, 1, n)[:, None, None]; k = np.array([-1, 0, 1.])[None, :, None]; W = (w * (1 - t ** 1.6) * (0.7 + 0.3 * np.sin(t * 3)))
        P = pts[:, None] + S[:, None] * W * k + N[:, None] * W * 0.4 * np.abs(k)
        s.add(key, P, np.zeros((n, 3, 2)), np.asarray(c0) * (1 - t) + np.asarray(c1) * t)
    def ball(s, key, c, r, col, n=8):
        a = np.linspace(0, 2 * np.pi, n + 1)[:, None]; b = np.linspace(-1.57, 1.57, n // 2 + 2)[None]
        P = np.stack([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b) * np.ones_like(a)], -1) * r + c
        s.add(key, P, np.zeros(P.shape[:2] + (2,)), np.asarray(col, float))
    def flower(s, key, c, R, col, petals=5, face=(0, -1, 0.4), mid=(0.8, 0.5, 0.05)):
        f = norm(np.asarray(face, float) + s.rv(0.35)); A = norm(np.cross(f, [0.1, 0.2, 1])); B = np.cross(f, A)
        for i in range(petals):
            a = i / petals * 6.283 + s.r.uniform(-.1, .1); d = A * math.cos(a) + B * math.sin(a); sd = np.cross(f, d)
            t = np.linspace(0, 1, 5)[:, None, None]; k = np.array([-1, 0, 1.])[None, :, None]
            P = c + d * R * t + sd * R * (2.2 / petals + 0.1) * np.sin(t * 3.0 + 0.1) * k + f * R * 0.35 * t * t
            s.add(key, P, np.zeros((5, 3, 2)), np.asarray(col) * (0.6 + 0.45 * t))
        s.ball(key, np.asarray(c) + f * R * 0.12, R * 0.22, mid, 6)

    def render(s, name, fit=True, anchor='c'):
        allv = np.concatenate([np.concatenate(g['V']) for g in s.g.values() if g['V']])
        lo, hi = np.percentile(allv, 0.5, 0), np.percentile(allv, 99.5, 0)
        if anchor != 'c': lo, hi = np.percentile(allv, 2, 0), np.percentile(allv, 99.8, 0)
        if fit:
            if anchor == 'c': off = -(lo + hi) / 2; k = 1.9 / max(hi[0] - lo[0], hi[2] - lo[2])
            else: off = np.array([0, 0, 0.]); k = min(1.9 / (hi[2] + 1), 0.96 / max(abs(lo[0]), abs(hi[0])), 1.3)
        else: off, k = np.zeros(3), 1
        base = np.array([0, 0, -1.]) if anchor != 'c' else np.zeros(3)
        for key, g in s.g.items():
            if not g['V']: continue
            V = (np.concatenate(g['V']) + off - base) * k + base; F = np.concatenate(g['F']); U = np.concatenate(g['U']); C = np.concatenate(g['C'])
            me = bpy.data.meshes.new(key); me.from_pydata(V.tolist(), [], F.tolist())
            me.uv_layers.new(name='uv').data.foreach_set('uv', U[F.ravel()].astype(np.float32).ravel())
            ca = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype(np.float32).ravel())
            me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.materials.append(s.mats[key])
            ob = bpy.data.objects.new(key, me); bpy.context.scene.collection.objects.link(ob)
        bpy.context.scene.render.filepath = f'{D}/{name}.png'; bpy.ops.render.render(write_still=True)


def setup(res=640):
    sc = bl.reset(); sc.cycles.samples = 20; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; sc.cycles.transparent_max_bounces = 48
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = res; sc.view_settings.view_transform = 'Standard'
    bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.0
    l = bpy.data.lights.new('l', 'SUN'); l.energy = 1.3; l.angle = 0.5
    o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.rotation_euler = (math.radians(35), 0, math.radians(-25))
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 2
    co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; co.location = (0, -6, 0); co.rotation_euler = (math.radians(90), 0, 0)


def path(g, p, d, L, n=6, bend=(0, 0, 0), wob=0.08):
    pts = [np.asarray(p, float)]; d = norm(np.asarray(d, float))
    for i in range(n):
        d = norm(d + np.asarray(bend) / n + g.rv(wob)); pts.append(pts[-1] + d * L / n)
    return np.array(pts)


def at(pts, t):
    x = t * (len(pts) - 1); i = min(int(x), len(pts) - 2); return pts[i] + (pts[i + 1] - pts[i]) * (x - i), norm(pts[i + 1] - pts[i])


def jit(g, c=(1, 1, 1), k=0.2): return np.asarray(c) * g.r.uniform(1 - k, 1 + k) * g.r.uniform(0.92, 1.08, 3)


def spray(g, keys, L=0.2, per=9, twigs=11, depth=0.5, tints=((1, 1, 1),), droop=0.15, extra=None, spread=1.0, weights=None, wide=1.0):
    """A rounded clump of leafy twigs radiating from the middle."""
    g.use('stem', trans=0)
    for i in range(twigs):
        a = i / twigs * 6.283 + g.r.uniform(-.3, .3); d = norm([math.cos(a) * spread, g.r.uniform(-depth, depth), math.sin(a) + 0.25])
        o = g.rv(0.12); main = path(g, o, d, g.r.uniform(0.55, 0.8), 6, (0, 0, -0.3)); g.stem(main, 0.012, 0.003)
        branches = [main]
        for j in range(3):
            p, t = at(main, 0.3 + j * 0.22); sd = norm(np.cross(t, [0, 1, 0])) * (1 if j % 2 else -1)
            b = path(g, p, t + sd * 0.9 + g.rv(0.3), g.r.uniform(0.25, 0.4), 4); g.stem(b, 0.006, 0.002); branches.append(b)
        for b in branches:
            for j in range(per):
                p, t = at(b, g.r.uniform(0.15, 1)); k = keys[g.r.choice(len(keys), p=weights)]
                shade = 0.6 + 0.5 * np.clip(np.linalg.norm(p) / 0.8, 0, 1) - 0.5 * p[1] + 0.15 * p[2]
                g.leaf(k, p, t * 0.8 + g.rv(0.8), L * g.r.uniform(0.75, 1.25), jit(g, tints[g.r.integers(len(tints))], 0.28) * max(0.3, shade), droop=droop, wide=wide)
            if extra: extra(g, b)


def conifer(g, key, tint=(1, 1, 1), L=0.42, n=11, wide=1.0):
    g.use('stem', trans=0)
    main = path(g, (0, 0, -1), (0, 0, 1), 1.75, 10, wob=0.04); g.stem(main, 0.025, 0.006)
    for i in range(n * 2):
        t = 0.08 + 0.85 * i / (n * 2); p, d = at(main, t); sg = 1 if i % 2 else -1
        ln = (0.85 * (1 - t) ** 0.8 + 0.12) * g.r.uniform(0.8, 1.1)
        b = path(g, p, (sg * 1.0, g.r.uniform(-.5, .5), 0.75), ln, 5, (0, 0, 0.4)); g.stem(b, 0.01, 0.003)
        m = max(3, int(ln / (L * 0.17)))
        for j in range(m):
            q, e = at(b, (j + 0.5) / m); sd = norm(np.cross(e, [0, 1, 0])) * (1 if j % 2 else -1)
            g.leaf(key, q, e + sd * 0.7 + g.rv(0.25), L * g.r.uniform(0.7, 1.1) * (1 - 0.3 * t), jit(g, tint) * (0.6 + 0.5 * (j + 1) / m), tilt=0.7, droop=0.05, wide=wide)
        g.leaf(key, b[-2], e, L * 0.9, jit(g, tint) * 1.1, tilt=0.4, droop=0.05, wide=wide)
    for j in range(30):
        q, e = at(main, g.r.uniform(0.2, 1)); g.leaf(key, q, e + g.rv(0.5), L, jit(g, tint), tilt=0.8, droop=0, wide=wide)


def grass(g, c0, c1, n=150, h=1.7, w=0.022, spread=0.3):
    g.use('g', col=(1, 1, 1), trans=0.3)
    for i in range(n):
        x = float(np.clip(g.r.normal(0, spread), -0.55, 0.55)); H = h * g.r.uniform(0.35, 1); lean = float(np.clip(x * 0.6 + g.r.normal(0, 0.2), -0.45, 0.45))
        o = np.array([x, g.r.uniform(-.3, .3), -1.]); t = np.linspace(0, 1, 8)[:, None]
        pts = o + np.c_[lean * t ** 2 * 0.8, g.r.normal(0, .2) * t, H * t - abs(lean) * 0.35 * t ** 2]
        g.blade('g', pts, w * g.r.uniform(0.7, 1.3), jit(g, c0), jit(g, c1), side=(1, g.r.uniform(-.8, .8), 0))


def seeds(g, n, col, h=1.8):
    g.use('s', col=(1, 1, 1), trans=0.2)
    for i in range(n):
        x = float(np.clip(g.r.normal(0, 0.25), -.4, .4)); pts = path(g, (x, g.r.uniform(-.2, .2), -1), (x * 0.5, 0, 1), h * g.r.uniform(0.75, 1), 8, (x * .5, 0, -0.2), 0.03)
        g.stem(pts, 0.007, 0.004, np.asarray(col) * 0.7, 's')
        for j in range(12):
            p, d = at(pts, 0.72 + 0.28 * j / 12); g.ball('s', p + g.rv(0.02), (0.016, 0.016, 0.035), jit(g, col), 5)


def build(name):
    setup(); g = Grow(TILES.index(name) + 11)
    if name == 'pine': conifer(g, g.use('a', 'LeafSet019', hue=(0.5, 1.1, 0.95)), L=0.5, n=12, wide=1.3); g.render(name, anchor='b')
    elif name == 'pine2': conifer(g, g.use('a', 'LeafSet019', hue=(0.51, 0.85, 1.05)), L=0.6, n=10, wide=1.5); g.render(name, anchor='b')
    elif name == 'oak':
        spray(g, [g.use('a', 'LeafSet016', hue=(0.52, 1.0, 0.8)), g.use('b', 'LeafSet024', hue=(0.5, 1.0, 1.1))], L=0.17, per=12, weights=[0.6, 0.4], tints=((1, 1, 1), (0.85, 1, 0.9), (1.15, 1.05, 0.8))); g.render(name)
    elif name == 'maple':
        ks = [g.use('a', 'LeafSet027'), g.use('b', 'LeafSet028'), g.use('c', 'LeafSet010', hue=(0.33, 1.3, 0.9)), g.use('d', 'LeafSet010', hue=(0.39, 1.25, 1.0))]
        spray(g, ks, L=0.26, per=8, weights=[0.2, 0.25, 0.3, 0.25]); g.render(name)
    elif name == 'sumac':
        spray(g, [g.use('a', 'LeafSet022', hue=(0.28, 1.25, 0.95)), g.use('b', 'LeafSet022', hue=(0.32, 1.2, 1.05))], L=0.2, per=12, wide=0.8); g.render(name)
    elif name == 'birch':
        spray(g, [g.use('a', 'LeafSet024', hue=(0.42, 1.15, 1.3)), g.use('b', 'LeafSet024', hue=(0.45, 1.1, 1.15))], L=0.14, per=13, droop=0.4, spread=0.8); g.render(name)
    elif name == 'grey':
        spray(g, [g.use('a', 'LeafSet014', hue=(0.5, 0.25, 0.75)), g.use('b', 'LeafSet030', hue=(0.5, 0.3, 0.9))], L=0.18, per=8); g.render(name)
    elif name == 'apple':
        g.use('f', col=(1, 1, 1), trans=0.1)
        def fruit(g, b):
            if g.r.random() < 0.3: g.ball('f', b[-2] + [0, -0.15, -0.05], (0.055, 0.055, 0.05), jit(g, (0.55, 0.03, 0.02)), 10)
        spray(g, [g.use('a', 'LeafSet022', hue=(0.5, 1.0, 1.0)), g.use('b', 'LeafSet024', hue=(0.46, 1.1, 1.2))], L=0.17, per=11, extra=fruit, weights=[0.7, 0.3]); g.render(name)
    elif name == 'blossom':
        g.use('f', col=(1, 1, 1), trans=0.4)
        def fl(g, b):
            for _ in range(5):
                p, _d = at(b, g.r.uniform(0.3, 1)); g.flower('f', p + g.rv(0.05) + [0, -0.12, 0], 0.06, jit(g, [(0.95, 0.75, 0.85), (1, 0.95, 0.95), (0.95, 0.6, 0.75)][g.r.integers(3)], 0.08))
        spray(g, [g.use('a', 'LeafSet024', hue=(0.5, 1.0, 1.3))], L=0.15, per=7, extra=fl); g.render(name)
    elif name == 'twigs':
        g.use('stem', col=(0.09, 0.07, 0.06), trans=0); g.use('a', 'LeafSet027')
        def br(p, d, L, r, dep):
            pts = path(g, p, d, L, 5, (0, 0, 0.15), 0.15); g.stem(pts, r, r * 0.6)
            if dep == 0:
                if g.r.random() < 0.04: g.leaf('a', pts[-1], d, 0.09)
                return
            for j in range(3 if dep > 1 else 2):
                q, e = at(pts, 0.5 + 0.5 * j / 2); br(q, e + g.rv(0.55) * [1, 0.5, 0.6], L * g.r.uniform(0.6, 0.8), r * 0.62, dep - 1)
        br((0, 0, -1), (0, 0, 1), 0.5, 0.022, 5); br((0, 0, -0.8), (0.7, 0, 1), 0.45, 0.015, 4); br((0, 0, -0.7), (-0.7, 0, 1), 0.45, 0.015, 4); g.render(name, anchor='b')
    elif name == 'grass':
        grass(g, (0.03, 0.07, 0.01), (0.22, 0.32, 0.06), 260, 1.85, 0.026, 0.35); seeds(g, 4, (0.35, 0.3, 0.15), 1.9); g.render(name, anchor='b')
    elif name == 'drygrass':
        grass(g, (0.1, 0.06, 0.03), (0.45, 0.32, 0.16), 240, 1.7, 0.026, 0.35); seeds(g, 9, (0.45, 0.35, 0.2), 1.7); g.render(name, anchor='b')
    elif name == 'flowers':
        grass(g, (0.03, 0.07, 0.01), (0.18, 0.3, 0.05), 90, 1.2); g.use('f', col=(1, 1, 1), trans=0.4)
        pal = [((1, 1, 1), 12), ((1, 0.7, 0.05), 10), ((0.9, 0.25, 0.45), 6), ((0.45, 0.35, 1.0), 6), ((1, 0.4, 0.1), 8)]
        for i in range(20):
            x = float(np.clip(g.r.normal(0, 0.3), -0.7, 0.7)); pts = path(g, (x * 0.6, g.r.uniform(-.3, .1), -1), (x * 0.5, 0, 1), g.r.uniform(0.8, 1.6), 6, wob=0.06)
            g.stem(pts, 0.01, 0.007, (0.08, 0.16, 0.03), 'f'); c, n = pal[g.r.integers(len(pal))]
            g.flower('f', pts[-1], g.r.uniform(0.08, 0.12), jit(g, c, 0.1), n)
        g.render(name, anchor='b')
    elif name == 'fern':
        g.use('g', col=(1, 1, 1), trans=0.3)
        for i in range(11):
            a = -1.0 + 2.0 * i / 10 + g.r.uniform(-.1, .1); L = g.r.uniform(1.2, 1.7) * (1 - abs(a) * 0.25)
            pts = path(g, (0, g.r.uniform(-.2, .2), -1), (math.sin(a) * 0.5, g.r.uniform(-.3, .3), 1), L, 12, (math.sin(a) * 0.9, 0, -0.7), 0.02)
            g.stem(pts, 0.012, 0.003, (0.1, 0.12, 0.03), 'g'); c = jit(g, (0.12, 0.24, 0.04))
            for j in range(22):
                t = 0.15 + 0.85 * j / 22; p, d = at(pts, t); ln = 0.22 * math.sin(math.pi * (t * 0.9 + 0.05)) + 0.03
                for sg in (-1, 1):
                    sd = norm(np.cross(d, [0, 1, 0.3])) * sg; e = norm(sd + d * 0.5); q = np.array([p + e * ln * u + [0, 0, -0.05 * u * u] for u in np.linspace(0, 1, 5)])
                    g.blade('g', q, 0.026, c * 0.6, c * 1.3, side=d)
        g.render(name, anchor='b')
    elif name == 'ixchel':
        g.use('g', col=(1, 1, 1), trans=0.2); g.use('stem', col=(0.12, 0.1, 0.09), trans=0)
        for i in range(22):
            a = i / 22 * 6.283; d = norm([math.cos(a), g.r.uniform(-.5, .5), math.sin(a) * 0.6 + 0.2]); pts = path(g, g.rv(0.1), d, g.r.uniform(0.5, 0.8), 6, (0, 0, -0.6)); g.stem(pts, 0.015, 0.004)
            for j in range(60):
                p, e = at(pts, g.r.uniform(0.2, 1)); dd = norm(e * 0.5 + g.rv(0.7) + [0, 0, -0.5]); ln = g.r.uniform(0.12, 0.25)
                q = np.array([p + dd * ln * u + [0, 0, -0.08 * u * u] for u in np.linspace(0, 1, 5)]); c = jit(g, (0.3, 0.25, 0.21), 0.3)
                g.blade('g', q, 0.035, c * 0.5, c * 1.2, side=g.rv(1))
        g.render(name)
    elif name == 'vines':
        g.use('g', col=(1, 1, 1), trans=0.2)
        for i in range(46):
            x = g.r.normal(0, 0.3); L = g.r.uniform(0.6, 1.9) * (1 - min(0.6, abs(x))); ph = g.r.uniform(0, 6); t = np.linspace(0, 1, 12)[:, None]
            pts = np.c_[x + 0.05 * np.sin(ph + t * 6), g.r.uniform(-.2, .2) + 0 * t, 0.95 - L * t]; c = jit(g, (0.28, 0.24, 0.2), 0.3)
            g.blade('g', pts, 0.03, c * 0.6, c * 1.2, side=(1, g.r.uniform(-.5, .5), 0))
        g.render(name, fit=False)


def pack():
    S = 512; atlas = np.zeros((S * 4, S * 4, 4), np.float32)
    for i, n in enumerate(TILES):
        a = np.asarray(Image.open(f'{D}/{n}.png').convert('RGBA').resize((S, S), Image.LANCZOS), np.float32) / 255
        m = a[..., 3] > 0.4; _, (iy, ix) = ndimage.distance_transform_edt(~m, return_indices=True)
        rgb = np.where(m[..., None], a[..., :3], a[iy, ix, :3])
        al = np.clip(a[..., 3] * 1.15, 0, 1); al[:4] = 0; al[:, :4] = 0; al[:, -4:] = 0
        if n not in ('grass', 'flowers', 'drygrass', 'fern'): al[-4:] = 0
        atlas[(i // 4) * S:(i // 4 + 1) * S, (i % 4) * S:(i % 4 + 1) * S] = np.dstack([rgb, al])
    save_img(atlas, 'tex/foliage.webp', 80)


if __name__ == '__main__':
    a = args()
    for n in [x for x in a if x in TILES] or ([] if 'pack' in a else TILES): build(n); print('built', n, flush=True)
    if not a or 'pack' in a: pack()
