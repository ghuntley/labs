"""Material table shared by the Blender builders and the runtime (emitted to view/matdefs.js).

Most entries name a material of the shared library (gfx/library.js). The runtime asks for it in white
and the builders write the wanted colour into vertex colours, so one draw call carries every colour.
  lib    library id.  size: metres per repeat in the library.  k: scale multiplier.
  base   colour used when the builder gives none.
  nat    keep the texture's own colours; tints are multipliers.
  tex    one of act 2's own textures instead of the library.
  p      parameters passed to R.material / R.shade.
"""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
VIEW = os.path.abspath(os.path.join(HERE, '../../../../games/shrek-2/acts/potion/view'))
MEAN = json.load(open(os.path.join(HERE, 'texmeta.json')))

SIZE = dict(stone_wall=2.2, stone_castle=2.8, stone_dark=2.4, stone_mossy=2.2, cobble=2.4, flagstone=3.5, brick=2, marble=2.5, marble_dark=2.5, marble_check=2.4,
            rock=4, rock_mossy=4, sandstone=3, plaster=2.5, plaster_rough=2.5, stucco=2, wallpaper=1.2, paint=1.5, roof_tile=2.5, roof_slate=2.5, roof_shingle=2.5,
            thatch=2.5, tile_floor=2.4, wood_floor=2.5, wood_parquet=2.5, wood_dark=1.2, wood_light=1.2, wood_worn=2.2, wood_rough=1.5, wood_painted=1.2,
            bark=2, bark_pale=1.6, wicker=.6, grass=3, dirt=3.5, moss=2, gravel=2, hay=1.5, foliage=1.6, iron=1, iron_rust=1.2, steel=1, gold=1, brass=1, copper=1,
            silver=1, fabric=.5, linen=.5, velvet=.6, silk=.8, carpet=1.2, rug=2.5, curtain=1, leather=.6, rope=.3, icing=.8, wax=.5, parchment=.6, ceramic=.8,
            bone=.6, glass=1, glass_stained=2, mirror=2, glow=1, gingerbread=1, scorched=3)


def lin(c): c = c.lstrip('#'); return [round((int(c[i:i + 2], 16) / 255) ** 2.2, 4) for i in (0, 2, 4)]


def L(lib, base, k=1.0, **o):
    p = {a: o.pop(a) for a in list(o) if a in ('rough', 'metal', 'wear', 'grime', 'moss', 'wet', 'pom', 'normal', 'sss', 'macro', 'seam', 'noEdges', 'clip', 'accent', 'accentMix', 'double', 'opacity', 'glow', 'tile', 'rim')}
    if k != 1: p['scale'] = k
    return dict(lib=lib, base=lin(base), mean=[1, 1, 1], scale=SIZE[lib] * k, p=p, **o)


def N(lib, mean, k=1.0, **o):
    d = L(lib, '#ffffff', k, **o); d.update(nat=1, mean=lin(mean)); return d


def T(tex, scale, base, kind, nat=0, **o):
    p = {a: o.pop(a) for a in list(o) if a in ('wear', 'grime', 'moss', 'wet', 'pom', 'normal', 'sss', 'macro', 'noEdges', 'clip', 'rough')}
    p['kind'] = kind
    d = dict(tex=tex, scale=scale, mean=MEAN[tex], p=p, **o)
    if nat: d.update(nat=1, base=[1, 1, 1])
    else: d['base'] = lin(base)
    return d


def X(kind, base='#ffffff', **o): return dict(x=kind, base=lin(base), mean=[1, 1, 1], scale=o.pop('scale', 1.0), **o)


MATS = {
    # nature
    'redbark': T('redbark', 4.0, None, 'wood', nat=1, pom=.06, moss=.12, wear=0, grime=.1, macro=.5),
    'oakbark': T('oakbark', 3.2, None, 'wood', nat=1, pom=.06, moss=.2, wear=0, grime=.1, macro=.5),
    'deadbark': T('oakbark', 2.6, '#8a8078', 'wood', pom=.05, moss=.08, wear=0, grime=.1, macro=.5),
    'cushion': T('mossfloor', 3.0, None, 'ground', nat=1, pom=.04, moss=0, wear=0, grime=0, macro=.6, noEdges=True, clip=False, sss=.3),
    'bark': L('bark', '#6a5440', 1.2, moss=.3),
    'rock': L('rock', '#8a8680', moss=.55, clip=False),
    'moss': N('moss', '#3f5410'),
    'dirt': N('dirt', '#785b3e'),
    'grass': L('grass', '#5a7a28', 2.0),
    'gravel': L('gravel', '#a89c88'),
    'hedge': N('foliage', '#4f6d23', noEdges=True),
    'hay': N('hay', '#997f42', noEdges=True),
    # masonry
    'rubble': T('rubble', 3.4, '#8a8274', 'stone', pom=.05, grime=.5, macro=.5, world=1),
    'wall': L('stone_wall', '#988c7a', 1.2, world=1),
    'blocks': L('stone_castle', '#c7b9a2', world=1),
    'fine': L('stone_castle', '#d6c8b0', 1.4, world=1, grime=.1, wear=.25, macro=.25, pom=.015, normal=.6),
    'dark': L('stone_dark', '#5a5654', world=1),
    'ashlar': L('sandstone', '#cfc2a8', 1.3, world=1, grime=.2),
    'trim': L('plaster', '#d8ccb4', .8, grime=.12, wear=.4, macro=.2, rough=.7),
    'flag': T('flag', 4.0, '#8a8680', 'stone', pom=.02, grime=.4, macro=.5, rough=.85, world=1),
    'masonry': T('masonry', 3.6, '#8a867c', 'stone', pom=.06, grime=.45, wear=.2, macro=.6, world=1),
    'rampart': T('masonry', 6.0, '#a8957c', 'stone', pom=0, grime=0, wear=0, macro=.5, normal=.6, world=1, noEdges=True, clip=False, soft=.45),
    'dressed': T('dressed', 3.0, '#8a867c', 'stone', pom=.01, grime=.3, wear=.3, macro=.4, clip=False),
    'setts': T('setts', 4.5, '#807e7a', 'stone', pom=.025, grime=.4, wear=.1, macro=.6, world=1, clip=False),
    'roundel': T('roundel', 1.0, None, 'stone', nat=1, pom=.01, grime=.2, wear=0, macro=.2, clip=False, noEdges=True),
    'staves': T('staves', 4.0, '#8a6038', 'wood', pom=.02, grime=.3, wear=.3, macro=.3),
    'hewn': T('hewn', 1.8, '#7a5a3c', 'wood', pom=.015, grime=.3, wear=.4, macro=.3, grain=1),
    'reed': T('reed', 2.6, '#8a7a66', 'ground', pom=.05, grime=.2, wear=0, macro=.6, noEdges=True, clip=False, sss=.15),
    'render': T('render', 3.0, '#d8c098', 'plaster', pom=.012, grime=.35, wear=.2, macro=.5, world=1),
    'lime': T('render', 4.0, '#a8a8c0', 'plaster', pom=0, normal=.25, grime=.08, wear=.05, macro=.15, world=1, soft=.7),
    'crazy2': T('crazy2', 3.0, '#9a9284', 'stone', pom=.04, grime=.3, wear=.1, macro=.5, world=1, clip=False, noEdges=True),
    'veneer': T('veneer', 1.4, '#8a6440', 'wood', pom=0, grime=.1, wear=.3, macro=.2, grain=1),
    'tiles': T('tiles', 3.2, None, 'stone', nat=1, pom=.004, grime=.1, wear=.05, macro=.15, world=1, clip=False),
    'keepwall': T('keepwall', 3.2, '#8a8070', 'stone', pom=.06, grime=.45, wear=.2, macro=.6, world=1),
    'vaultfloor': T('vaultfloor', 1.0, '#8a8070', 'stone', pom=.02, grime=.3, wear=0, macro=.4, clip=False, noEdges=True),
    'damask': T('damask', 1.3, '#b0a0a8', 'cloth', pom=0, normal=.5, grime=.08, wear=0, macro=.2, world=1, noEdges=True, soft=.45),
    'rosefloor': T('tiles', 4.2, None, 'stone', nat=1, pom=.004, grime=.1, wear=.05, macro=.15, world=1, clip=False, soft=.35, calm=1),
    'crazy': L('flagstone', '#a39585', world=1),
    'cobble': L('cobble', '#a09282', world=1),
    'brick': L('brick', '#8a6450', world=1, grime=.5),
    'plaster': L('plaster', '#e2d6c0', grime=.2),
    'daub': L('plaster_rough', '#d6c6a8'),
    'stucco': L('stucco', '#e6d2b4'),
    'marble': L('marble', '#dcd4c4', 1.5, seam=0, grime=.05, wear=.1),
    'checker': T('checker', 3.2, '#d8d0c4', 'stone', pom=.004, grime=.1, wear=.1, macro=.15, world=1, clip=False),
    'mosaic': T('mosaic', 5.0, '#d8ccb8', 'stone', pom=.004, grime=.1, wear=.1, macro=.15, world=1, clip=False),
    'paving': T('paving', 5.0, '#b8a8a0', 'stone', pom=.01, grime=.2, wear=.2, macro=.4, world=1, clip=False),
    'tile': L('tile_floor', '#c5a686', world=1),
    'wallpaper': L('wallpaper', '#8a6a9a', 1.2, world=1, accentMix=0),
    # wood
    'planks': L('wood_floor', '#8a6040', grain=1),
    'boards': L('wood_worn', '#7c6048', grain=1),
    'wood': L('wood_light', '#8a6440', grain=1, grime=.2, rough=.5),
    'timber': L('wood_rough', '#6e5946', 1.3, grain=1),
    'parquet': N('wood_parquet', '#98683c', world=1),
    'rooftile': L('roof_tile', '#8a4a44', 1.2),
    'slate': L('roof_slate', '#545c6a', 1.2),
    'shingle': L('roof_shingle', '#6e6254', 1.2),
    'thatch': L('thatch', '#a08858'),
    'wicker': N('wicker', '#a5804e', noEdges=True),
    # finishes
    'cloth': L('fabric', '#a89878', 1.6, noEdges=True, double=True),
    'linen': L('linen', '#d8ccb0', 1.6, noEdges=True, double=True),
    'velvet': L('velvet', '#7a1e2a', 1.5, noEdges=True, double=True),
    'silk': L('silk', '#c8a8d0', noEdges=True, double=True),
    'carpet': L('carpet', '#a01c22', noEdges=True),
    'rug': N('rug', '#724135', noEdges=True, shift=0),
    'leather': L('leather', '#5f371f', noEdges=True),
    'rope': N('rope', '#a58a5e', noEdges=True),
    'metal': L('iron', '#5c5a5a', 1.5),
    'gold': L('gold', '#e8b858', 1.5),
    'copper': L('copper', '#c88a60', 2.0),
    'rust': N('iron_rust', '#733e1e'),
    'paint': L('paint', '#c8b8a0'),
    'gloss': L('ceramic', '#e8e4dc', noEdges=True),
    'matte': L('wax', '#e0d8c8', 1.5, rough=.65, sss=.4, noEdges=True),
    'paper': L('parchment', '#d8c8a8', noEdges=True),
    'icing': L('icing', '#f6eee6', noEdges=True),
    'mirror': N('mirror', '#e8ecee', clear=1),
    # special surfaces drawn by view/mats.js
    'glow': X('glow', '#ffc070', clear=1),
    'lamp': X('lamp', '#ffd8a0', clear=1),
    'glass': X('glass', '#c8dce0', clear=1),
    'potion': X('potion', '#60e080', clear=1),
    'phial': X('phial', '#ffffff', clear=1),
    'flow': X('flow', '#60e080', clear=1),
    'brew': X('brew', '#60e080', clear=1),
    'leaf': X('leaf', atlas='leaves', clear=1),
    'leaf2': X('leaf', atlas='leaves2', clear=1),
    'shag': X('leaf', atlas='leaves', clear=1, still=1),
    # scanned props packed by scanpack.py
    'wildscan': X('scan', atlas='wildscan', p=dict(kind='stone', wear=0, grime=.1, moss=.15, macro=.3, noEdges=True), cap=[.62, 0]),
    'woodscan': X('scan', atlas='wildscan', p=dict(kind='wood', wear=0, grime=.1, moss=.1, macro=.3, noEdges=True), cap=[.42, 0]),
    'workscan': X('scan', atlas='workscan', p=dict(kind='wood', wear=0, grime=.1, macro=.15, noEdges=True, metal=1)),
    'deco': X('deco', atlas='deco'),
    'decolit': X('decolit', atlas='deco', clear=1),
    'deco2': X('deco', atlas='deco2'),
    'deco2lit': X('decolit', atlas='deco2', clear=1),
    'deco3': X('deco', atlas='deco3', relief=1),
    'deco3lit': X('decolit', atlas='deco3', clear=1),
}

if __name__ == '__main__':
    keep = ('lib', 'tex', 'x', 'nat', 'p', 'clear', 'atlas', 'cap', 'still', 'soft', 'relief', 'calm')
    out = {k: {a: b for a, b in v.items() if a in keep} for k, v in MATS.items()}
    open(VIEW + '/matdefs.js', 'w').write('// Generated by tests/shrek-2/potion/art/mats.py\nexport const MATDEFS = {\n' + ''.join(f'  {k}: {json.dumps(v)},\n' for k, v in out.items()) + '};\n' + f'export const TEXMEAN = {json.dumps(MEAN)};\n')
    rd = lambda n: open(os.path.join(HERE, n + '.json')).read().strip() if os.path.exists(os.path.join(HERE, n + '.json')) else '{}'
    open(VIEW + '/atlas.js', 'w').write(f"// Generated by tests/shrek-2/potion/art/mats.py\nexport const LEAF = {rd('leaves')};\nexport const LEAF2 = {rd('leaves2')};\nexport const DECO = {rd('deco')};\nexport const DECO2 = {rd('deco2')};\n")
