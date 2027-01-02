"""Builds shared props and clutter in Blender, bakes occlusion and packs them.
    blender -b --python tests/shrek/nature/build_props.py [-- --only barrel,crate] [--preview out.blend]"""
import sys, os, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from propkit import Prop, bake_ao, save
from kit import to_blender
from props import PROPS
from clutter import CLUTTER

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
only = args[args.index('--only') + 1].split(',') if '--only' in args else None


def make(table):
    out = []
    for name, e in table.items():
        if only and name not in only: continue
        f, meta = e if isinstance(e, tuple) else (e, {})
        p = Prop(name, zlib.crc32(name.encode())); p.meta.update(meta)
        if name in ('crates', 'barrels', 'wheel'): p.detail = False
        f(p)
        bake_ao([p.m], ground=not (meta.get('hang') or meta.get('float')), rays=16)
        print(f'{name:16s} {p.m.tris():6d} tris  {", ".join(p.m.parts)}')
        out.append(p.m)
    return out


bpy.ops.wm.read_factory_settings(use_empty=True)
A, B = make(PROPS), make(CLUTTER)
if '--preview' in args:
    for i, m in enumerate(A + B):
        for o in to_blender(m): o.location = ((i % 10) * 5, (i // 10) * 5, 0)
    bpy.ops.wm.save_as_mainfile(filepath=args[args.index('--preview') + 1])
elif not only:
    save(A, 'assets/nature/props.bin'); save(B, 'assets/nature/clutter.bin')
