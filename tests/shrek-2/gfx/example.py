"""A small worked example of the pipeline: a well, a signpost and a carved stone.

    blender -b --python tests/shrek-2/gfx/example.py -- /tmp/example.glb
"""
import sys, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s2gfx as X

out = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '/tmp/example.glb'
X.reset()

stone, wood, roof = X.lib('stone_wall', moss=0.4), X.lib('wood_worn'), X.lib('roof_tile')
# well
X.lathe('well', [(1.0, 0), (1.0, 0.8), (1.08, 0.82), (1.08, 0.95), (0.75, 0.95), (0.75, 0.3)], stone, n=28)
for x in (-0.95, 0.95):
    X.box('post', (x, 1.3, 0), (0.16, 2.6, 0.16), wood, bevel=0.02)
X.tube('axle', [(-1.1, 1.7, 0), (1.1, 1.7, 0)], 0.07, wood, closed=True)
X.extrude('roof', [(-1.5, 2.4), (0, 3.3), (1.5, 2.4), (1.4, 2.3), (0, 3.15), (-1.4, 2.3)], 1.8, roof, bev=0.02)
X.collider('well', (0, 0.5, 0), (2, 1, 2))
X.marker('socket_bucket', (0, 1.2, 0))

# a custom carved material with parallax relief
N = 256
y, x = np.mgrid[0:N, 0:N] / N
r = np.hypot((x * 2) % 1 - .5, (y * 2) % 1 - .5)
h = np.clip(1 - np.exp(-((r - .3) / .05) ** 2) - np.exp(-((r - .12) / .04) ** 2) * .7, 0, 1).astype(np.float32)
col = np.dstack([.62 * (.6 + .4 * h), .58 * (.6 + .4 * h), .5 * (.6 + .4 * h)])
carved = X.pbr('carved', color=col, rough=.9 - .3 * h, height=h, pom=0.03, ao=.5 + .5 * h, kind='stone', wear=0.5)
X.box('slab', (2.6, 0.8, 0), (1.4, 1.6, 0.5), carved, bevel=0.03)

# a moving part stays separate
X.prop(X.box('hatch', (-2.4, 0.6, 0), (1, 1.2, 0.08), X.lib('wood_painted', tint='#7a2a2a')), 'hatch', hinge='left')

# baked procedural material
rock = X.sphere('pot', (0, 0, 0), 0.4, None, (1, 1.2, 1), 20)
X.place(rock, (-1.6, 0.45, 1.4))
src = X.mat('glaze_src', '#3060a0', 0.3)
nt = src.node_tree; nz = nt.nodes.new('ShaderNodeTexNoise'); ramp = nt.nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color = (.05, .15, .5, 1); ramp.color_ramp.elements[1].color = (.8, .7, .5, 1)
nt.links.new(nz.outputs[0], ramp.inputs[0]); nt.links.new(ramp.outputs[0], X._bsdf(src).inputs['Base Color'])
rock.data.materials.append(src)
X.bake(rock, size=128, samples=4, maps=('color', 'rough', 'normal'))

X.merge()
X.export(out)
