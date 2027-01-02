"""Worked example of the extended pipeline. tests/the-matrix/gfx/pipeline.test.mjs checks its output.

    blender -b --python tests/the-matrix/gfx/example_set.py -- /tmp/mx-example [lightmap|vertex|none] [preview]
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mxb_ext as mx

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
out = args[0] if args else '/tmp/mx-example'
mode = args[1] if len(args) > 1 else 'lightmap'
os.makedirs(out, exist_ok=True)

mx.reset()
wall = mx.lib('plaster_dirty', 'sage', tint='#7d8a78')
shell = mx.room('r', -4, -5, 4, 5, 3.4, floor='wood_floor', wall=wall, ceiling='plaster',
        holes=[('w', -1.5, 1.6, 0.9, 2.7), ('w', 2.0, 1.6, 0.9, 2.7), ('n', 1.5, 1.1, 0, 2.2)])
mx.cull_outside(shell, (-4, 0, -5), (4, 3.4, 5))
for i, z in enumerate((-1.5, 2.0)):
    mx.window(f'win{i}', (-4.1, 1.8, z), 1.6, 1.8, yaw=math.pi / 2, bars=(1, 2))
mx.span('dado', (3.96, 0, -5), (4.0, 1.0, 5), 'wood_dark')
mx.column('pillar', (1.5, 0, 1.5), 0.25, 3.4, 'marble', solid=True)
mx.block('desk', (-1, 0.72, 0), (1.8, 0.05, 0.9), 'wood_dark', bevel=0.01)
for x in (-1.8, -0.2):
    for z in (-0.38, 0.38):
        mx.block('leg', (x, 0, z), (0.06, 0.72, 0.06), 'metal_dark')
mx.collider((-1.9, 0, -0.45), (-0.1, 0.77, 0.45), 'wood')
mx.block('crt', (-1, 0.77, 0.1), (0.45, 0.4, 0.4), 'plastic_beige', bevel=0.02)
mx.panel('crt_s', (-1, 0.98, -0.105), 0.36, 0.28, yaw=math.pi, mat=mx.lib('screen', 'crt', mode='code'))
mx.lathe('vase', (-0.4, 0.77, -0.1), [(0, 0), (0.08, 0), (0.12, 0.15), (0.05, 0.3), (0.07, 0.35)], 'brass')
mx.pipe('pipe', [(3.8, 0, -4.8), (3.8, 3.1, -4.8), (-3.8, 3.1, -4.8)], 0.06)
crate = mx.block('crate', (3.2, 0, 4.2), (0.7, 0.7, 0.7), 'wood_worn', bevel=0.02)
mx.instance(crate, (3.2, 0.7, 4.2), yaw=0.3); mx.instance(crate, (2.3, 0, 4.3), yaw=-0.2)
mx.prop(mx.block('door', (1.5, 0, -5.1), (1.0, 2.15, 0.06), mx.lib('metal_painted', 'door', tint='#5a2a20')), 'door')
mx.stairs('st', (2.8, 0, -3.5), 1.2, 0.6, 1.2, n=4, mat='concrete')

for i, (x, z) in enumerate([(-1.5, -2.5), (1.5, -1), (-1.5, 3)]):
    mx.block(f'fix{i}', (x, 3.3, z), (1.2, 0.06, 0.25), mx.glow('#ffe8c8', 5))
    mx.light(f'l{i}', (x, 3.0, z), color='#ffe0b8', intensity=10, range=9, radius=0.2)
mx.light('spot', (2.5, 3.2, 3.5), target=(3.2, 0.5, 4.2), color='#a0c8ff', intensity=30, range=8, angle=0.4, shadow=True)
mx.volume('shaft', (-4, 1.8, -1.5), type='shaft', target=(-1, 0, -1), size=[1.5, 1.6], intensity=0.6)
mx.probe('main', (0, 1.6, 0), box=(-4, 0, -5, 4, 3.4, 5))
mx.anchor('start', (0, 0, -4), 0)
mx.world('#8090a0', 0.3)

if 'preview' in args:
    mx.preview(os.path.join(out, 'preview.png'), (3, 1.7, -4.3), (-1.5, 1.2, 2), samples=16, size=(640, 360))
if 'probes' in args:
    mx.bake_probes(os.path.join(out, 'room.mxgi'), (-3, 0.5, -4), (3, 2.8, 4), step=3, samples=16, res=8)
mx.finish(os.path.join(out, f'room_{mode}.glb' if mode != 'lightmap' else 'room.glb'), bake=None if mode == 'none' else mode,
          size=512, samples=24, layout=os.path.join(out, 'layout.js'))
