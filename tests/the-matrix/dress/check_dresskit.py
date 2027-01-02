"""Smoke test for dresskit.py.
    blender -b --factory-startup --python-exit-code 1 -P tests/the-matrix/dress/check_dresskit.py
"""
import os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import dresskit as dk

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)


def cube(name, at=(0, 0, 0), s=1.0):
    bpy.ops.mesh.primitive_cube_add(size=s, location=at)
    o = bpy.context.object; o.name = name; return o


def ok(o, more=0):
    assert o and o.type == 'MESH' and dk.tri_count(o) > more, o
    return o


c = ok(dk.bevel(cube('a'), 0.01), 12)
assert c.data.has_custom_normals
assert len(dk.bevel_all(0.005, [cube('b', (3, 0, 0))])) == 1
b = ok(dk.box('box', (0, 1, 2), (1, 2, 0.5), 'concrete'), 12)
assert abs(b.dimensions.z - 2) < 1e-3 and abs(b.dimensions.y - 0.5) < 1e-3, tuple(b.dimensions)
ok(dk.panels('p', (0, 0, 0), (1, 0, 0), (0, 1, 0), 4, 2.5, 'metal_dark', cols=4, rows=2), 50)
ok(dk.seams(cube('s', s=3), 'x', every=1.0), 12)
ok(dk.recess(cube('r'), 0.05, 0.02, facing=(0, 0, 1)), 12)
ok(dk.trim('t', [(0, 0, 0), (4, 0, 0), (4, 0, 3)], 'skirting'))
g1 = ok(dk.greebles('g1', (0, 0, 0), (1, 0, 0), (0, 1, 0), 1.2, 0.8, ['metal_dark', 'metal_painted'], seed=3), 50)
g2 = dk.greebles('g2', (0, 0, 0), (1, 0, 0), (0, 1, 0), 1.2, 0.8, ['metal_dark', 'metal_painted'], seed=3)
assert dk.tri_count(g1) == dk.tri_count(g2)
ok(dk.cable('c', (0, 3, 0), (4, 3, 0), sag=0.3))
ok(dk.pipe_run('pr', [(0, 0, 0), (0, 3, 0), (4, 3, 0)], 0.04, brackets=0.05, wall=(0, 0, -1)), 50)
ok(dk.roughen(cube('q'), 0.02, cuts=2), 12)
assert any(m.name.startswith('lib_') for m in bpy.data.materials)
print('dresskit ok')
