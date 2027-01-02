"""Material table. Each entry: texture, metres per tile, tint, roughness, metalness, flags.
Entries that share texture and surface class are merged; the tint goes into vertex colours."""

# class -> (rough, metal)
CLASS = {'m': (0.85, 0), 's': (0.5, 0), 'g': (0.22, 0), 'x': (0.38, 0.85), 'c': (0.12, 1.0), 'r': (0.6, 0.5), 'p': (0.32, 0)}

T = {}
def M(name, tex, size=1.0, tint='#ffffff', k='m', **f): T[name] = dict(tex=tex, size=size, tint=tint, k=k, **f)

# plain vertex-coloured
M('paint', 'noise', 1.5); M('satin', 'noise', 1.5, k='s'); M('gloss', None, k='g'); M('metal', 'paintmetal', 1.0, k='x'); M('chrome', None, k='c')
M('dull', 'paintmetal', 1.2, k='r'); M('cloth', 'fabric', 0.5); M('cloth2', 'fabric', 0.5, double=1); M('hide', 'leather', 0.6, k='s')
M('brass', None, tint='#c8a050', k='x'); M('copper', None, tint='#b06a40', k='x'); M('steel', 'paintmetal', 0.8, '#b8bcbc', 'x'); M('iron', 'paintmetal', 1, '#3a3c3c', 'r')
M('galv', 'paintmetal', 0.8, '#a8acaa', 'x'); M('porcelain', None, tint='#e8e6dc', k='g'); M('blackp', None, tint='#161616', k='g'); M('rubber', 'noise', 1, '#1c1c1c')
M('paper', 'noise', 1, '#d8d2c0'); M('card', 'noise', 0.7, '#9a7a54'); M('beige', 'noise', 1, '#cfc4a8', 's')

# architecture
M('brick', 'brick', 2.0); M('brick2', 'brick2', 3.0); M('brick_dark', 'brick', 2.0, '#8a7a70'); M('brickw', 'brick', 2.0, '#b0a090')
M('plaster', 'plaster', 2.5, '#d8d4c8'); M('cream', 'plaster', 2.5, '#e6d8bc'); M('cream_old', 'plaster', 2.5, '#d6c8a4'); M('sage', 'plaster', 2.5, '#b4bc9c')
M('plaster_dirty', 'grime', 3, '#b8b09a'); M('peeling', 'peeling', 3.2, '#d0c4a4'); M('paint_green', 'grime', 3, '#9aa894'); M('shopgreen', 'grime', 3, '#3c6a58')
M('concrete', 'concrete', 3, '#b0aea6'); M('concrete_d', 'concrete', 3, '#7a7a74'); M('concrete_worn', 'floorc', 3, '#a09c90', 's'); M('concrete_gloss', 'floorc', 3, '#7c8078', 'p')
M('concrete_wet', 'floorc', 3, '#5c5c54', 'g'); M('cinder', 'cinder', 1.6, '#b4bcb0'); M('cinder_tag', 'cinder', 1.6, '#b4bcb0')
M('asphalt', 'asphalt', 4, '#8a8a8a', 's'); M('pave', 'pave', 3, '#b8b4aa')
M('parquet', 'parquet', 2.2, k='s'); M('wood_floor', 'boards', 2, '#a07850', 's'); M('wood_worn', 'oldboards', 2.4, '#a8a090', 's')
M('wood_dark', 'wood', 1.2, '#5a3a26', 's'); M('wood_mid', 'wood', 1.2, '#8a5c3a', 's'); M('wood_light', 'wood', 1.2, '#c8a070', 's'); M('wood', 'wood', 1.2, k='s')
M('panel_old', 'wood', 1.6, '#8e7660', 's'); M('slats', 'wood', 1.0, '#6a4030', 's'); M('planks', 'planks', 2, '#c0b0a0'); M('timber', 'planks', 1.5, '#8a7868')
M('carpet_dirty', 'carpet', 1.5, '#6a5a48'); M('carpet_red', 'carpet', 1.5, '#6a2c26'); M('carpet', 'carpet', 1.5)
M('checker', 'checker', 0.8, '#a8a494', 'p'); M('checker_dim', 'checker', 0.8, '#a8a898', 's'); M('tile_dirty', 'tileold', 1.5, '#e0dcc8', 's'); M('tilegreen', 'tilegreen', 0.8, k='g')
M('mosaic', 'mosaic', 1.8, k='s'); M('lino_red', 'lino', 1.6, k='s'); M('lino_dark', 'lino', 1.6, '#707070', 's'); M('floral', 'floral', 0.7)
M('tin', 'tin', 1.2, '#a0a8a0', 'r'); M('rust', 'rust', 1.2, k='r'); M('shutter', 'shutter', 2, '#8a908c', 'r'); M('corrugated', 'corrugated', 2, '#9a9a94', 'r')
M('brocade', 'brocade', 0.5); M('rubble', 'peeling', 0.8, '#b0a898'); M('lathback', 'grime', 1.5, '#8a8070'); M('lath', 'lath', 1.6, '#b0a898'); M('brickold', 'brickold', 2.2); M('grate', 'grate', 1, k='r'); M('marble', 'plaster', 1.5, '#d8d0bc', 'g')
M('rug', 'rug', 0, '#c8b8a8', uv=1); M('rug_old', 'rug', 0, '#6a6258', uv=1); M('relief', 'relief', 0, k='x', uv=1)
for i in range(1, 5): M(f'fac{i}', f'fac{i}', 12 if i in (1, 4) else 18)

# runtime-drawn and special
M('glass', None, k='glass'); M('glassd', None, k='glassd'); M('mirror', None, k='mirror'); M('water', None, k='water'); M('puddle', None, 0, k='puddle'); M('void', None, k='void')
def E(name, col, k=2.0): T[name] = dict(tex=None, size=1, tint=col, k='e', emit=k)
E('lamp', '#ffd9a0', 3); E('tube', '#e8f4e8', 3); E('sky', '#e8f0e8', 2.2); E('skyw', '#fff0d8', 2.4); E('dimlamp', '#ffc080', 1.2); E('oven', '#ff8a30', 1.1)
E('glow', '#ffffff', 2.0); E('red', '#ff3020', 3); E('amber', '#ffb040', 2.5); E('neon', '#40ffb0', 3); E('screen', '#6a8a90', 0.5); E('frost', '#e8ecd8', 1.6)
E('ember', '#ff6010', 3)

def decal(name):
    """Runtime canvas decal (signs, posters, art)."""
    n = 'd_' + name
    if n not in T: T[n] = dict(tex=None, size=0, tint='#ffffff', k='d', uv=1)
    return n

def key(name):
    t = T[name]
    if t['k'] in ('e', 'd', 'glass', 'glassd', 'mirror', 'water', 'puddle', 'void', 'marks'): return name
    k = f"{t['tex'] or 'none'}.{t['k']}"
    if t.get('var'): return f"{k}.{2 if t.get('double') else 1}.{t['var']}"
    return k + ('.2' if t.get('double') else '')
M('shell', None, tint='#9cc4d0', k='g', double=1)
E('blue', '#3080ff', 3); E('lcd', '#a8d890', 1.5)
M('leather2', 'leather', 0.6, k='g', double=1)
E('dimwin', '#c8b890', 0.8); 
# Thin surfaces light passes through, a patterned carpet and the weathering decal atlas.
M('curtain', 'fabric', 0.5, double=1, var='curtain'); M('cloth2', 'fabric', 0.5, double=1, var='drape')
M('leaf', 'leaf', 0, k='s', double=1, uv=1); M('shade', 'shade', 0.5, double=1)
M('carpet_pat', 'carpet2', 1.6, '#c8b8a8')
M('marks', None, 0, k='marks', uv=1)


# ---------------------------------------------------------------- self-describing surfaces
# Surfaces declared here carry their description in the GLB (extras.surf), so an area can add its own
# without touching view/surface.js. Maps are written by texlib.py or scans.py under the same name.
SURF = {}     # texture name -> description
KINDS = 'stone concrete brick plaster wood metal painted tile fabric leather plastic glass ground organic'.split()


def surf(name, kind='painted', size=1.0, tint='#ffffff', k='s', tex=None, metal=False, clamp=False, bump=1.0, pom=None, uncut=False, shadow=None,
         finish=None, cut=0.0, blend=False, emit=0.0, emitc='#ffffff', coat=0.0, coatr=0.1, sheen=0.0, double=False, var=None, cap=0, ao=True, orm=None, nrm=None, col=None, nobevel=False, opacity=1.0, unlit=0.0):
    """Declare material `name` over the maps `<tex>.webp`, `<tex>_n.webp` and `<tex>_o.webp` (tex defaults to name).
    size    metres per tile; 0 keeps the UVs as given (atlases, panels)
    kind    finish kind (see KINDS); `finish` adds imperfect, weather, wear, sss
    metal   read metalness from the blue channel of the _o map
    pom     parallax depth in metres; the normal map must carry height (texlib.write(..., relief=True))
    cut     alpha-test threshold; `blend` draws it as a transparent decal instead
    emit    glow strength through the colour map, tinted by `emitc`
    unlit   drawn as pure light of this strength (backdrops, screens); needs only the colour map
    coat    clear coat (car paint, lacquer); `sheen` for velvet and cloth
    cap     longest side kept on phones (default 512; atlases want 1024)
    var     separate material over the same maps, e.g. with another coat or finish
    """
    assert kind in KINDS, kind
    tex = tex or name
    d = dict(finish={'kind': kind, **(finish or {})})
    if metal: d['metal'] = 1
    if clamp or not size: d['clamp'] = 1
    if bump != 0.8: d['bump'] = bump
    if pom: d['pom'] = {'depth': pom, **({'silhouette': False} if uncut else {}), **({'shadow': shadow} if shadow else {})}
    if cut: d['cut'] = cut
    if blend: d['blend'] = 1
    if emit: d['emit'] = emit; d['emitc'] = emitc
    if coat: d['coat'] = coat; d['coatr'] = coatr
    if sheen: d['sheen'] = sheen
    if cap: d['cap'] = cap
    if not ao: d['ao'] = 0
    if opacity < 1: d['opacity'] = opacity
    if unlit: d['unlit'] = unlit; d['emitc'] = emitc; nobevel = True
    for a, v in (('orm', orm), ('normal', nrm), ('map', col)):
        if v: d[a] = v
    if cut and double is False: double = True
    T[name] = dict(tex=tex, size=size, tint=tint, k=k, **({'uv': 1} if not size else {}), **({'double': 1} if double else {}), **({'var': var} if var else {}),
                   **({'nobevel': 1} if nobevel or kind == 'fabric' or cut or blend else {}))
    SURF[key(name)] = d
    return name


_CELLS = {}
def cell(sheet, key):
    """UV rectangle (u0, v0, u1, v1) of a picture packed by texlib.Sheet, ready for G.panel(..., uv=)."""
    if sheet not in _CELLS:
        import json, os
        _CELLS[sheet] = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gen', f'{sheet}.cells.json')))
    return tuple(_CELLS[sheet][key])
def cells(sheet, prefix=''):
    if sheet not in _CELLS:
        try: cell(sheet, '')
        except KeyError: pass
    return sorted(k for k in _CELLS[sheet] if k.startswith(prefix))
