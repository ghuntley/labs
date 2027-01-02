"""Builds every plant, tree and rock in Blender and packs them.
    blender -b --python tests/shrek/nature/build.py [-- --preview scene.blend]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, noise
from kit import Model, save, to_blender, from_blender, Part
from trees import TREES
from plants import PLANTS

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def rock_mesh(seed, size, cuts=7, sub=4, rough=.12, flat=-.45, sharp=.5):
    """A boulder: an icosphere sliced by random fracture planes, weathered with noise."""
    r = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    planes = []
    for i in range(cuts):
        n = Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-.3, 1))).normalized(); planes.append((n, r.uniform(.62, .85)))
    off = Vector((seed * 3.1, seed * 1.7, seed * .3))
    for v in bm.verts:
        p = v.co.copy()
        for n, d in planes:
            k = p.dot(n) - d
            if k > -.15:  # soft-edged fracture
                e = max(0, k + .15); p -= n * (e - .3 * (1 - math.exp(-e / .3)) * (1 - sharp) if e > 0 else 0) * (.6 + .4 * sharp)
        p *= 1 + rough * noise.fractal(p * 1.3 + off, 1., 2., 4)
        p.z = max(p.z, flat) if p.z > flat - .3 else flat - .1
        v.co = Vector((p.x * size[0], p.y * size[2], (p.z - flat) * size[1] - size[1] * .12))
    me = bpy.data.meshes.new('rock'); bm.to_mesh(me); bm.free()
    for f in me.polygons: f.use_smooth = True
    o = bpy.data.objects.new('rock', me); bpy.context.scene.collection.objects.link(o)
    return o


def decimated(o, ratio):
    md = o.modifiers.new('d', 'DECIMATE'); md.ratio = ratio; return o


def add_rock(m, o, mat='rock', at=(0, 0, 0), yaw=0., h=1.):
    o.location = (at[0], -at[2], at[1]); o.rotation_euler.z = yaw; bpy.context.view_layer.update()
    from_blender(o, m, mat, occ=lambda p, n: min(1, .45 + .55 * max(0, p[1]) / max(h * .5, .05) + .1))


def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)


def spire(seed, H, R, lod=0):
    """A jagged, leaning blade of volcanic rock with stepped ledges."""
    r = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=R, radius2=R * .12, depth=H)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1], cuts=14 if lod == 0 else 6)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    off = Vector((seed, 0, 0)); lean = r.uniform(.1, .3); sq = r.uniform(.45, .8); ph = r.uniform(0, 5)
    for v in bm.verts:
        u = max(0., min(1., (v.co.z + H / 2) / H)); p = v.co.copy()
        k = 1 + .45 * noise.fractal(Vector((p.x, p.y, p.z * .6)) / R + off, 1, 2, 3)
        k *= 1 + .12 * ((u * 5 + ph) % 1) + .25 * (1 - u) ** 3
        v.co = Vector((p.x * k + lean * H * u ** 1.3, p.y * k * sq, p.z + H / 2 - .8))
    me = bpy.data.meshes.new('spire'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('spire', me); bpy.context.scene.collection.objects.link(o); return o


def rocks():
    out = []
    for i, (sz, cuts, sharp) in enumerate([((1.6, 1.5, 1.3), 7, .4), ((2.2, 1.3, 1.5), 8, .5), ((1.3, 2.0, 1.2), 6, .6), ((1.8, 1.6, 1.7), 5, .2)]):
        for l, ratio in enumerate([1, .25, .07]):
            m = Model(f'boulder.{i}.{l}'); m.meta.update(r=sz[0] * .8, h=sz[1] * 1.3)
            add_rock(m, decimated(rock_mesh(10 + i, sz, cuts, 4, .1, sharp=sharp), ratio), h=sz[1]); out.append(m); clear()
    for i in range(3):
        for l, ratio in enumerate([1, .3]):
            m = Model(f'rocks.{i}.{l}'); r = random.Random(i)
            for k in range(5):
                s = r.uniform(.25, .6) * (1.3 if k == 0 else 1); a = k * 1.4; d = 0 if k == 0 else r.uniform(.5, 1.1)
                add_rock(m, decimated(rock_mesh(30 + i * 7 + k, (s, s * r.uniform(.6, 1), s * .85), 6, 3 if l == 0 else 2, .12), ratio if l == 0 else 1), at=(math.cos(a) * d, 0, math.sin(a) * d), yaw=a, h=s)
            out.append(m); clear()
    for i in range(2):
        m = Model(f'pebbles.{i}.0'); r = random.Random(50 + i)
        for k in range(16):
            s = r.uniform(.03, .1); a = r.uniform(0, 6.28); d = r.uniform(0, .8)
            add_rock(m, rock_mesh(k, (s, s * .6, s * .8), 4, 1, .1), at=(math.cos(a) * d, 0, math.sin(a) * d), yaw=a, h=s)
        out.append(m); clear()
    for i in range(3):
        for l in range(2):
            m = Model(f'spire.{i}.{l}'); r = random.Random(70 + i); H = [9, 14, 6][i]; m.meta.update(r=H * .18, h=H)
            for k in range(4 if l == 0 else 2):
                h = H * (1 if k == 0 else r.uniform(.35, .7)); a = k * 2.1
                o = spire(i * 10 + k, h, h * .3, l); o.rotation_euler = (r.uniform(-.2, .2) * (k > 0), r.uniform(-.25, .25) * (k > 0), a)
                add_rock(m, o, 'basalt', at=(math.cos(a) * H * .15 * (k > 0), 0, math.sin(a) * H * .15 * (k > 0)), yaw=i + (a * .3 if k else 0), h=h)
            out.append(m); clear()
    for i in range(2):  # broad slabs for outcrops and stream banks
        for l, ratio in enumerate([1, .2]):
            m = Model(f'slab.{i}.{l}'); m.meta.update(r=3, h=1.5)
            add_rock(m, decimated(rock_mesh(90 + i, (4, 1.6 + i, 3), 9, 4, .14, sharp=.8), ratio), 'cliff', h=2); out.append(m); clear()
    return out


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    trees, plants = [], []
    for k, fs in TREES.items():
        for i, f in enumerate(fs):
            for l in range(3): trees.append(f(f'{k}.{i}.{l}', l))
    for k, (f, n, lods, meta) in PLANTS.items():
        for i in range(n):
            for l in range(lods):
                m = Model(f'{k}.{i}.{l}'); m.meta.update(meta); f(m, random.Random(sum(map(ord, k)) + i * 31), i, l); plants.append(m)
    rk = rocks()
    if '--preview' in args:
        x = 0
        for m in trees[::3] + plants:
            for o in to_blender(m): o.location.x = x
            x += 12
        bpy.ops.wm.save_as_mainfile(filepath=args[args.index('--preview') + 1]); return
    save(trees, 'assets/nature/trees.bin'); save(plants, 'assets/nature/plants.bin'); save(rk, 'assets/nature/rocks.bin')


main()
