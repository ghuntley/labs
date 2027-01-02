"""Reads built nature assets for offline tools such as the light baker.

  from nature import assets
  a = assets.get('oak', variant=0)     # dict(mesh, lods, impostor, textures, info)
"""
import os
from .common import OUT, kitpack
import kitgeo


def catalog(root=None):
    return kitpack.load(os.path.join(root or OUT, 'manifest.bin'))[0]['items']


def get(id, variant=0, root=None):
    root = root or OUT
    items = catalog(root)
    info = items[id]
    meta, arrays = kitpack.load(os.path.join(root, info['file']))
    vs = meta.get('variants') or [{'mesh': None}]
    v = vs[variant % len(vs)]
    mesh = kitgeo.decode(meta, arrays, v['mesh'])
    tex = {}
    for d in info.get('deps', []):
        tex[d] = {f.rsplit('_', 1)[1].split('.')[0]: os.path.join(root, f) for f in items.get(d, {}).get('files', []) if f.endswith('.webp')}
    imp = meta.get('impostor')
    if imp: imp = {**imp, 'files': [os.path.join(root, f) for f in imp['files']], 'frame': imp['frames'][variant % len(vs)]}
    return dict(mesh=mesh, lods=[mesh.idx, *mesh.lods], impostor=imp, textures=tex, info={**info, **{k: x for k, x in v.items() if k != 'mesh'}})
