"""Foliage cards for arch/flora.js.  /tmp/hgpy/bin/python foliage_tex.py"""
from img import *

SETS = {
    'leaf': [('foliage1', 3, ['fig', 'monstera', 'bird', 'areca', 'date', 'fan', 'hydrangea', 'roses', 'orchid']),
             ('foliage2', 2, ['oak', 'box', 'olive', 'sycamore'])],
    'bloom': [('foliage3', 3, ['pinkrose', 'whiterose', 'peony', 'bougain', 'marigold', 'geranium', 'ivy', 'grass', 'fern'])],
    'scrub': [('foliage4', 3, ['creosote', 'sage', 'tumble', 'yucca', 'bunch', 'dry', 'brittle', 'agave', 'barrel'])],
}
for tag, (out, W) in {'leaf': ('morning', 1536), 'bloom': ('friday', 1024), 'scrub': ('friday', 1024)}.items():
    S = Sheet(W, 2048, pad=8, mode='RGBA')
    for src, n, names in SETS[tag]:
        for nm, c in cutouts(src, names, n, **({'warm': 1.12} if src == 'foliage4' else {'warm': 1.25} if src == 'foliage2' else {})).items():
            im = pil(bleed(c)); mx = 380 if n == 2 else 300; im.thumbnail((mx, mx), Image.LANCZOS); S.add(nm, im)
    write_js(f'morning/arch/cells-{tag}.js', tag.upper(), S.save(f'{out}/art/{tag}.webp', 82), f'Cells of assets/{out}/art/{tag}.webp.')
