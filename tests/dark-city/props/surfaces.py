"""The table of surfaces shared by the model builder, the texture builder and (through meta.js) the runtime.

LAYERS are tileable PBR sets held in one texture array. Grain runs along U.
Each SURF picks a layer and says how it is finished and how it ages."""

LAYERS = ['walnut', 'oak', 'worn', 'planks', 'peel', 'leather', 'velvet', 'linen', 'tweed', 'fur', 'damask', 'quilt',
          'scuff', 'tooth', 'brushed', 'rust', 'hammered', 'alien', 'alienstone', 'marble', 'stone', 'brick', 'tuft', 'ornament']

# wear kinds: what an exposed edge turns into
PALE, WOOD, BARE, POLISH, FRAY, NONE, CHIP = range(7)


def S(layer, tile, rough, metal=0., bump=1., depth=0., wear=.5, kind=PALE, vary=.3, tone=1., sheen=0., sss=0., imp=.5, grime=.5,
      emit=0., glow=0, atlas=0, group='o', seams=0., coat=0., clip=0):
    """tile: metres per repeat. vary: how far the layer's roughness map swings. tone: how strongly its colour shows.
    emit: emissive strength. glow: 1 = switched by `on`. group: o opaque, g glass, c cutout, m mirror.
    seams: spacing in metres of joints drawn on broad faces. clip: relief may break the silhouette."""
    return dict(layer=-1 if atlas else LAYERS.index(layer), tile=tile, rough=rough, metal=metal, bump=bump, depth=depth, wear=wear, kind=kind,
                vary=vary, tone=tone, sheen=sheen, sss=sss, imp=imp, grime=grime, emit=emit, glow=glow, group=group, seams=seams, coat=coat, clip=clip)


SURF = {
    # timber
    'wood': S('walnut', .9, .42, bump=.5, depth=.0008, wear=.5, kind=WOOD, vary=.2, tone=.85, imp=.5, coat=.3),
    'polish': S('walnut', .9, .26, bump=.2, wear=.4, kind=WOOD, vary=.12, imp=.6, grime=.3, coat=.8),
    'oak': S('oak', .9, .5, bump=.6, depth=.001, wear=.6, kind=WOOD, vary=.25, imp=.5),
    'worn': S('worn', 1.0, .62, seams=.16, bump=.8, depth=.002, wear=.8, kind=WOOD, vary=.3, grime=.8),
    'planks': S('planks', 1.2, .78, bump=1., depth=.012, wear=.7, kind=WOOD, vary=.25, grime=.8, clip=1),
    'peel': S('peel', 1.0, .7, bump=1., depth=.004, wear=.8, kind=WOOD, vary=.3, grime=.8),
    'paintwood': S('oak', .9, .5, bump=.45, depth=.0008, wear=.8, kind=WOOD, vary=.25, tone=.35, grime=.6),
    'carved': S('ornament', .3, .42, bump=1.1, depth=.01, wear=.7, kind=WOOD, vary=.2, grime=.8),
    'gilt': S('ornament', .3, .35, metal=1, bump=1.1, depth=.008, wear=.6, kind=POLISH, vary=.25, grime=.8, tone=.6),
    # soft
    'leather': S('leather', .45, .5, bump=.7, depth=.0015, wear=.5, kind=PALE, vary=.3, imp=.6),
    'tuft': S('tuft', .6, .46, bump=.9, depth=.012, wear=.3, kind=PALE, vary=.2, imp=.4),
    'tuftv': S('tuft', .6, .9, bump=.9, depth=.012, wear=.3, kind=FRAY, vary=.1, sheen=1, imp=.2),
    'velvet': S('velvet', .5, .92, bump=.7, depth=.002, wear=.5, kind=FRAY, vary=.1, sheen=1, imp=.2),
    'linen': S('linen', .35, .9, bump=.7, depth=.0015, wear=.3, kind=FRAY, vary=.1, sheen=.4, sss=.4, imp=.2),
    'cloth': S('linen', .3, .88, bump=.6, depth=.001, wear=.3, kind=FRAY, vary=.1, sheen=.4, sss=.3, imp=.2),
    'tweed': S('tweed', .3, .92, bump=.9, depth=.003, wear=.5, kind=FRAY, vary=.1, sheen=.5, imp=.2),
    'fur': S('fur', .25, .95, bump=1.1, depth=.006, wear=.3, kind=FRAY, vary=.08, sheen=.9, sss=.3, imp=.1),
    'damask': S('damask', .6, .7, bump=.8, depth=.003, wear=.4, kind=FRAY, vary=.35, sheen=.8, imp=.2),
    'quilt': S('quilt', 1.0, .9, bump=1., depth=.01, wear=.2, kind=FRAY, vary=.1, sheen=.4, imp=.2),
    'carpet': S('tweed', .7, .95, bump=1.1, depth=.006, wear=.4, kind=FRAY, vary=.08, sheen=.4, imp=.2, grime=.7),
    'satin': S('linen', .4, .4, bump=.25, wear=.2, kind=FRAY, vary=.15, tone=.4, sheen=1, imp=.2),
    # plain finishes
    'paint': S('scuff', .8, .45, seams=.8, bump=.35, wear=.5, kind=BARE, vary=.3, tone=.4, imp=.6),
    'enamel': S('scuff', .8, .22, bump=.1, wear=.6, kind=CHIP, vary=.12, tone=.25, imp=.6, coat=.6),
    'bakelite': S('scuff', .4, .24, bump=.08, wear=.5, kind=PALE, vary=.12, tone=.2, imp=.7, coat=.6),
    'porcelain': S('scuff', .6, .14, bump=.05, wear=.2, kind=PALE, vary=.08, tone=.1, sss=.3, imp=.4, grime=.4, coat=.5),
    'matte': S('tooth', .6, .85, bump=.5, depth=.001, wear=.4, kind=PALE, vary=.2, tone=.6, imp=.3),
    'paper': S('tooth', .4, .85, bump=.25, wear=.2, kind=PALE, vary=.15, tone=.35, sss=.4, imp=.2),
    'pages': S('brushed', .12, .85, bump=.3, wear=.3, kind=PALE, vary=.1, tone=.6, imp=.2),
    'card': S('tooth', .5, .9, bump=.6, depth=.0015, wear=.6, kind=PALE, vary=.15, tone=.8, imp=.3, grime=.7),
    'rubber': S('tooth', .4, .75, bump=.5, wear=.3, kind=PALE, vary=.2, tone=.4),
    'wax': S('scuff', .3, .4, bump=.2, wear=0, kind=NONE, vary=.15, tone=.2, sss=1),
    'leaf': S('scuff', .3, .45, bump=.3, wear=0, kind=NONE, vary=.2, tone=.5, sss=.8),
    'pearl': S('marble', .3, .2, metal=.3, bump=.1, wear=.2, kind=POLISH, vary=.15, tone=.6, coat=.8),
    'dark': S('scuff', .6, .1, bump=.05, wear=0, kind=NONE, vary=.1, tone=.1, imp=.5),  # opaque dark glass, bottles, screens
    # metals
    'iron': S('hammered', .5, .55, metal=.8, bump=.7, depth=.002, wear=.7, kind=BARE, vary=.35, tone=.8, grime=.7),
    'steel': S('brushed', .5, .38, metal=1, bump=.4, wear=.6, kind=POLISH, vary=.3, tone=.5, imp=.7),
    'zinc': S('hammered', .5, .48, metal=.85, bump=.25, wear=.5, kind=POLISH, vary=.2, tone=.45, imp=.5, grime=.5),
    'brass': S('brushed', .4, .3, metal=1, bump=.25, wear=.6, kind=POLISH, vary=.3, tone=.4, imp=.7, grime=.7),
    'chrome': S('brushed', .5, .12, metal=1, bump=.1, wear=.3, kind=POLISH, vary=.15, tone=.15, imp=.6, grime=.4),
    'rust': S('rust', 1.0, .8, metal=.2, bump=1., depth=.005, wear=.5, kind=BARE, vary=.3, grime=.7),
    'alien': S('alien', .8, .4, metal=.85, bump=1., depth=.012, wear=.7, kind=POLISH, vary=.35, tone=1, imp=.6, grime=.7, clip=1),
    'alienplain': S('brushed', .8, .38, metal=.85, bump=.4, wear=.7, kind=POLISH, vary=.35, tone=.6, imp=.6, grime=.7, seams=.6),
    'alienstone': S('alienstone', 1.2, .6, bump=1.1, depth=.03, wear=.6, kind=PALE, vary=.3, grime=.8, clip=1),
    # mineral
    'marble': S('marble', 1.0, .2, bump=.15, wear=.4, kind=PALE, vary=.2, sss=.4, imp=.5, grime=.4, coat=.4),
    'stone': S('stone', 1.2, .8, seams=.5, bump=.9, depth=.008, wear=.6, kind=PALE, vary=.2, grime=.7),
    'plaster': S('tooth', 1.2, .85, bump=.5, depth=.002, wear=.5, kind=PALE, vary=.15, tone=.6, grime=.6),
    'brick': S('brick', 1.0, .88, bump=1., depth=.015, wear=.5, kind=PALE, vary=.15, grime=.8, clip=1),
    'soot': S('stone', .8, .95, bump=1., depth=.01, wear=0, kind=NONE, vary=.1),
    # light
    'glow': S('scuff', .5, .3, bump=0, wear=0, kind=NONE, vary=0, tone=0, imp=0, grime=0, emit=4, glow=1),
    'shade': S('linen', .3, .8, bump=.5, wear=0, kind=NONE, vary=.1, tone=.6, sss=1, imp=.1, grime=.2, emit=.9, glow=1),
    'opal': S('scuff', .5, .2, bump=.1, wear=0, kind=NONE, vary=.1, tone=.2, sss=1, imp=.3, grime=.2, emit=1.6, glow=1),
    'lume': S('scuff', .5, .3, bump=0, wear=0, kind=NONE, vary=0, tone=.3, imp=0, grime=0, emit=1.3),
    'fluid': S('scuff', .5, .15, bump=0, wear=0, kind=NONE, vary=0, tone=.2, sss=.6, imp=0, grime=0, emit=1.1, glow=1),  # luminous liquid
    'ember': S('stone', .4, .9, bump=1, wear=0, kind=NONE, vary=0, tone=1, imp=0, grime=0, emit=3, glow=1),
    # atlas
    'print': S(None, 1, .75, atlas=1, bump=.6, wear=0, kind=NONE, vary=1, sss=.2, imp=.2, grime=.3),
    'gloss': S(None, 1, .3, atlas=1, bump=.5, wear=0, kind=NONE, vary=1, imp=.5, grime=.2),
    'inlay': S(None, 1, .35, atlas=1, bump=1, depth=.004, wear=0, kind=NONE, vary=1, imp=.5, grime=.5),
    'weave': S(None, 1, .95, atlas=1, bump=1, depth=.006, wear=0, kind=NONE, vary=1, sheen=.4, imp=.2, grime=.4),
    'relief': S(None, 1, .6, atlas=1, bump=1, depth=.02, wear=0, kind=NONE, vary=1, imp=.3, grime=.5),
    'lit': S(None, 1, .3, atlas=1, bump=.3, wear=0, kind=NONE, vary=1, imp=.2, grime=0, emit=1.6, glow=1),
    'litsoft': S(None, 1, .4, atlas=1, bump=.3, wear=0, kind=NONE, vary=1, imp=.2, grime=0, emit=.7, glow=1),
    'litlume': S(None, 1, .3, atlas=1, bump=.3, wear=0, kind=NONE, vary=1, imp=.2, grime=0, emit=1.4),
    'cutout': S(None, 1, .6, atlas=1, bump=.6, wear=0, kind=NONE, vary=1, sss=.5, imp=.2, grime=.2, group='c'),
    # separate draws
    'glass': S(None, 1, .05, atlas=1, group='g'),
    'frost': S(None, 1, .4, atlas=1, group='g', emit=0),
    'water': S(None, 1, .03, atlas=1, group='g'),
    'mirror': S(None, 1, .03, metal=1, atlas=1, group='m'),
}
NAMES = list(SURF)
INDEX = {n: i for i, n in enumerate(NAMES)}
# default colours (sRGB) when a model names a surface without one
DEFAULT = {'wood': '#6a4428', 'polish': '#4a2a18', 'oak': '#8a6440', 'worn': '#6e5038', 'planks': '#7a6650', 'peel': '#8a8a80', 'paintwood': '#b8b0a0',
           'carved': '#5a3a22', 'gilt': '#c8a050', 'leather': '#5a3020', 'tuft': '#5a2018', 'tuftv': '#6a1c24', 'velvet': '#6a1c24',
           'linen': '#cfc6b0', 'cloth': '#8a8070', 'tweed': '#6a6458', 'fur': '#9a7048', 'damask': '#7a5a30', 'quilt': '#d8d0c0',
           'carpet': '#6a3a30', 'satin': '#a08870', 'paint': '#5a6458', 'enamel': '#d8d2c0', 'bakelite': '#1c1816',
           'porcelain': '#e4e0d4', 'matte': '#808080', 'paper': '#d8d0b8', 'pages': '#cfc4a4', 'card': '#9a7a54', 'rubber': '#1e1c1a', 'wax': '#e0d4b8',
           'leaf': '#3a5a2a', 'pearl': '#d8d0c0', 'dark': '#0c0c0e', 'iron': '#3a3836', 'steel': '#9a9c9e', 'zinc': '#8e9294', 'brass': '#c09a50',
           'chrome': '#d0d4d8', 'rust': '#8a7060', 'alien': '#4a5458', 'alienplain': '#4a5256', 'alienstone': '#3e4648',
           'marble': '#d8d4c8', 'stone': '#8a8478', 'plaster': '#b0a890', 'brick': '#c8b8b0', 'soot': '#1a1614', 'glow': '#ffc880',
           'shade': '#e0c090', 'opal': '#ffe0b0', 'lume': '#40d0e0', 'ember': '#ff6020', 'glass': '#c0d0d0', 'frost': '#c8d0d0', 'mirror': '#c8cccc', 'water': '#809890'}
