# The PBR surface library. Each layer is a tiling (or atlas) set of albedo, normal, roughness and metalness.
# Sources: 'ph:<id>' Poly Haven, 'acg:<id>' ambientCG, 'gen:<name>' made by gentex.py.
import os, json, sys
import numpy as np
from common import *
import fetch

# name: (source, metres per tile, options)
#  n: neutralise colour so tints work (value = target mean, linear-ish in sRGB)   k: normal strength
#  r: (lo, hi) remap of roughness or a fixed value    m: fixed metalness or 'map'    ao: how much AO folds into albedo
#  res: shipped size    mode: default shading mode    sat, gain: colour tweaks    rot: quarter turns
L = {}
def T(name, src, size, **o): L[name] = dict(src=src, size=size, **o)

# generic detail layers, tinted per object
T('plain', 'gen:plain', 1, res=64, r=0.5)
T('paint', 'acg:PaintedPlaster017', 1.5, n=0.8, k=0.25, r=(0.4, 0.6), con=0.35, res=512)
T('plastic', 'acg:Plastic010', 0.6, n=0.8, k=0.4, r=(0.4, 0.6), con=0.3, res=512)
T('worn', 'acg:Plastic006', 1.0, n=0.8, k=0.5, r=(0.38, 0.65), con=0.3, res=512)
T('brushed', 'acg:Metal009', 1.0, n=0.8, k=0.5, r=(0.38, 0.62), m=1, con=0.4, res=512)
T('scuffed', 'acg:Metal032', 1.2, n=0.8, k=0.8, r=(0.35, 0.7), m=1, con=0.7, res=512)
T('rubber', 'acg:Rubber004', 0.5, n=0.8, k=0.6, r=(0.7, 0.9), con=0.5, res=512)
T('ceramic', 'acg:Porcelain001', 0.8, n=0.8, k=0.3, r=(0.1, 0.2), con=0.3, res=512)
T('paper', 'acg:Paper001', 0.5, n=0.8, k=0.5, r=(0.8, 0.95), con=0.5, res=512)
T('cardboard', 'acg:Cardboard002', 0.8, res=512)

# ground
T('asphalt', 'ph:asphalt_02', 3.5, n=0.55, mode='wet')
T('asphalt2', 'ph:worn_asphalt', 3, mode='wet')
T('road', 'acg:Road012A', 8, mode='wet')
T('paving', 'ph:large_grey_tiles', 3, mode='wet')
T('pavement', 'ph:concrete_pavement', 2.5, mode='wet')
T('pavers', 'ph:hexagonal_concrete_paving', 2, mode='wet')
T('cobble', 'ph:cobblestone_floor_08', 2, mode='wet', k=1.2)
T('cobble2', 'ph:patterned_cobblestone', 2.5, mode='wet')
T('tactile', 'acg:TactilePaving001', 0.6, res=512)
# concrete and masonry
T('cfloor', 'ph:concrete_floor_worn_001', 4, n=0.6, mode='floor')
T('cfloor2', 'ph:concrete_floor_02', 3, mode='floor')
T('polish', 'ph:smooth_concrete_floor', 4, n=0.6, r=(0.15, 0.4), mode='floor')
T('garage', 'ph:garage_floor', 3, mode='floor')
T('concrete', 'ph:concrete_wall_008', 3, n=0.65)
T('concrete2', 'ph:concrete_wall_006', 3)
T('boardform', 'ph:concrete_wall_007', 3, n=0.65)
T('grime', 'ph:concrete_wall_003', 3.5)
T('cpanels', 'ph:concrete_slab_wall', 4, n=0.65)
T('cblock', 'ph:concrete_block_wall', 2.5)
T('precast', 'ph:precast_concrete_wall', 4, n=0.65)
T('ribbed', 'ph:ribbed_concrete_wall', 3, n=0.65)
T('cladding', 'ph:concrete_tile_facade', 4, n=0.65)
T('ftile', 'ph:rectangular_facade_tiles', 2.5, n=0.7)
T('ftile2', 'ph:rectangular_facade_tiles_02', 2.5)
T('siding', 'ph:exterior_wall_cladding_03', 2.5, n=0.75)
T('wtile', 'ph:rounded_square_tiled_wall', 2, n=0.7)
T('plaster', 'ph:painted_plaster_wall', 2.5, n=0.8, k=0.3, con=0.25, r=(0.75, 0.9))
T('plaster2', 'ph:plastered_wall_04', 2.5, n=0.8, k=0.5, con=0.5)
T('stucco', 'ph:white_plaster_02', 2.5, n=0.8)
T('oldplaster', 'ph:grey_plaster', 2.5)
T('peel', 'ph:peeling_painted_wall', 2.5)
T('damaged', 'ph:damaged_plaster', 2.5)
T('wallpaper', 'ph:decrepit_wallpaper', 2.5)
T('brick', 'ph:red_brick', 1.8)
T('brick2', 'ph:factory_brick', 2.2)
T('dbrick', 'ph:dark_brick_wall', 2)
T('pbrick', 'ph:painted_brick', 2, n=0.75)
T('obrick', 'ph:castle_brick_02_white', 2.5)
T('byz', 'ph:byzantine_stone_wall', 3)
T('ashlar', 'ph:sandstone_blocks_08', 3)
T('sandstone', 'ph:white_sandstone_blocks_02', 3)
T('blocks', 'ph:medieval_blocks_03', 3)
T('jstone', 'ph:japanese_stone_wall', 2.5)
T('rstone', 'ph:rustic_stone_wall', 2.5)
T('flag', 'ph:monastery_stone_floor', 2.5, mode='floor')
# tile and stone floors
T('subway', 'ph:long_white_tiles', 1.5, n=0.85, r=(0.1, 0.5))
T('tiles', 'acg:Tiles107', 1.5, n=0.85, r=(0.1, 0.5))
T('dtiles', 'ph:dirty_tiles', 2, mode='floor')
T('checker', 'ph:floor_tiles_06', 2.5, mode='floor')
T('ftiles', 'ph:large_floor_tiles_02', 3, n=0.7, mode='floor', r=(0.2, 0.5))
T('itiles', 'ph:interior_tiles', 2.4, mode='floor')
T('mosaic', 'ph:marble_tiles', 1.5, r=(0.15, 0.5))
T('terra', 'ph:terracotta_floor_tiles', 2.5, mode='floor')
T('granite', 'ph:granite_tile', 3, n=0.6, r=(0.12, 0.35), mode='floor')
T('marble', 'acg:Marble012', 2.5, r=(0.08, 0.2), mode='floor')
T('bmarble', 'acg:Marble016', 2.5, r=(0.08, 0.2), mode='floor')
T('gmarble', 'acg:Marble006', 2.5, r=(0.08, 0.2), mode='floor')
T('terrazzo', 'acg:Terrazzo013', 2, r=(0.15, 0.35), mode='floor')
T('travertine', 'acg:Travertine009', 2.5)
T('slate', 'ph:slate_floor', 2.5, mode='floor')
T('lino', 'ph:old_linoleum_flooring_01', 2.5, mode='floor')
T('rtile', 'ph:rubber_tiles', 2)
T('antiskid', 'ph:anti_skid_tiles', 2, n=0.7)
T('oceiling', 'acg:OfficeCeiling001', 3.6)
T('acoustic', 'acg:AcousticFoam003', 1, n=0.7, res=512)
# wood
T('walnut', 'ph:american_walnut_veneer', 1.2, r=(0.3, 0.5), gain=0.8)
T('dwood', 'ph:dark_wood', 1.5, r=(0.3, 0.55))
T('oak', 'ph:oak_veneer_01', 1.2, r=(0.35, 0.55))
T('rosewood', 'ph:rosewood_veneer1', 1.2, r=(0.2, 0.4))
T('lacquer', 'ph:lacquered_cherry_wood', 1.2, r=(0.15, 0.3))
T('wood', 'ph:fine_grained_wood', 1.2, n=0.7, r=(0.35, 0.6))
T('table', 'ph:wood_table_001', 1.5, r=(0.25, 0.5))
T('ply', 'ph:plywood', 1.2)
T('osb', 'ph:oriented_strand_board', 2)
T('hinoki', 'ph:hinoki_planks', 2)
T('cedar', 'ph:japanese_cedar_planks', 1.5)
T('dplanks', 'ph:dark_wooden_planks', 2, mode='floor', r=(0.3, 0.6))
T('wfloor', 'ph:wood_floor_worn', 2.5, mode='floor', r=(0.3, 0.6))
T('ofloor', 'ph:old_wood_floor', 2.5, mode='floor')
T('laminate', 'ph:laminate_floor_02', 2.5, mode='floor', r=(0.25, 0.45))
T('parquet', 'ph:herringbone_parquet', 3, mode='floor', r=(0.25, 0.45))
T('wpanels', 'ph:wooden_panels', 2.5)
T('dpanels', 'ph:dark_paneled_wood', 2.5)
T('planks', 'ph:weathered_planks', 2.5)
T('bplanks', 'ph:weathered_brown_planks', 2.5)
T('rplanks', 'ph:raw_plank_wall', 2)
T('pplanks', 'ph:distressed_painted_planks', 2, n=0.75)
T('bamboo', 'ph:bamboo_wall_02', 2)
T('tatami', 'ph:tatami_mat_borderless', 1.8)
T('wicker', 'acg:Wicker010A', 0.6, res=512)
T('cork', 'acg:Cork002', 0.8, res=512)
# metal
T('plate', 'ph:metal_plate', 1.5, m='map')
T('diamond', 'acg:DiamondPlate008C', 1, n=0.7, m=1)
T('mplates', 'acg:MetalPlates006', 2.5, n=0.75, m=1)
T('mplates2', 'acg:MetalPlates013', 2.5, m='map')
T('mplates3', 'acg:MetalPlates017A', 2.5, m='map')
T('sheet', 'ph:blue_metal_plate', 2, n=0.75, m=0.3)
T('rust', 'ph:rust_coarse_01', 2, m=0.2)
T('rust2', 'ph:rusty_metal_sheet', 2, m='map')
T('rpaint', 'acg:PaintedMetal006', 1.5, m='map')
T('rpaint2', 'ph:rusty_painted_metal', 2)
T('gpaint', 'ph:green_metal_rust', 2)
T('hazard', 'acg:PaintedMetal016', 1.5, res=512)
T('corr', 'ph:corrugated_iron_02', 2.5, n=0.7, m=0.6)
T('rcorr', 'acg:CorrugatedSteel007A', 2.5, m='map')
T('container', 'ph:container_side', 2.5, n=0.7, m=0.3)
T('shutter', 'ph:painted_metal_shutter', 2.5, n=0.75, m=0.4)
T('rshutter', 'ph:rusted_shutter', 2.5, m=0.3)
T('foil', 'acg:Foil002', 1, n=0.85, m=1, res=512)
T('patina', 'acg:Metal058C', 1, m='map', res=512)
T('galv', 'acg:Metal032', 1.5, m=1, res=512)
T('solar', 'acg:SolarPanel004', 2, res=512)
T('roof', 'ph:grey_roof_tiles', 3)
T('croof', 'ph:clay_roof_tiles_02', 3)
T('bitumen', 'ph:bitumen', 4)
# soft
T('fabric', 'ph:rough_linen', 0.6, n=0.8, mode='cloth', res=512)
T('weave', 'acg:Fabric036', 0.5, n=0.8, mode='cloth', res=512)
T('velvet', 'ph:velour_velvet', 0.8, n=0.8, mode='cloth', res=512)
T('satin', 'ph:crepe_satin', 0.8, n=0.8, mode='cloth', r=(0.3, 0.5), res=512)
T('denim', 'ph:denim_fabric', 0.5, mode='cloth', res=512)
T('hessian', 'ph:hessian_230', 0.6, mode='cloth', res=512)
T('jacquard', 'ph:quatrefoil_jacquard_fabric', 0.8, n=0.8, mode='cloth')
T('damask', 'ph:floral_jacquard', 0.8, n=0.8, mode='cloth')
T('tweed', 'ph:poly_wool_herringbone', 0.5, n=0.8, mode='cloth', res=512)
T('boucle', 'acg:Fabric028', 0.6, n=0.8, mode='cloth', res=512)
T('quilt', 'acg:Fabric048', 0.8, n=0.8, mode='cloth', res=512)
T('plaid', 'acg:Fabric054', 0.6, mode='cloth', res=512)
T('gingham', 'acg:Fabric055', 0.5, mode='cloth', res=512)
T('stripe', 'acg:Fabric076', 0.8, n=0.8, mode='cloth', res=512)
T('fur', 'ph:curly_teddy_natural', 0.6, n=0.8, mode='cloth', res=512)
T('leather', 'ph:leather_white', 0.6, n=0.8, r=(0.35, 0.6), res=512)
T('bleather', 'ph:brown_leather', 0.6, r=(0.3, 0.6), res=512)
T('oleather', 'acg:Leather033C', 0.6, res=512)
T('tufted', 'acg:Leather034C', 0.8, n=0.8, r=(0.3, 0.55))
T('carpet', 'acg:Carpet016', 1.5, n=0.8)
T('dcarpet', 'ph:dirty_carpet', 2, n=0.7)
T('hcarpet', 'acg:Carpet015', 1.5, n=0.8)
T('foam', 'ph:polystyrene', 0.6, n=0.85, res=512)
# nature
T('sand', 'ph:coast_sand_01', 4, n=0.7, mode='sand')
T('wsand', 'ph:damp_beach_sand_02', 4, n=0.6, mode='sand')
T('grass', 'acg:Grass004', 3)
T('grass2', 'ph:leafy_grass', 3, n=0.6)
T('soil', 'ph:forest_ground_04', 3)
T('gravel', 'ph:gravel_floor', 2.5, n=0.7)
T('pebbles', 'ph:clean_pebbles', 2)
T('raked', 'ph:raked_dirt', 3, n=0.75)
T('rock', 'ph:rock_face_03', 4, n=0.65, k=1.2)
T('drock', 'ph:dark_rock', 4, k=1.2)
T('srock', 'ph:seaside_rock', 4, k=1.2)
T('cliff', 'ph:cliff_side', 8, k=1.2)
T('snow', 'ph:snow_02', 5)
T('bark', 'ph:bark_brown_02', 1.5)
T('bark2', 'ph:japanese_zelkova_bark', 1.5)
T('moss', 'acg:Moss002', 2, res=512)
T('leaves', 'ph:forest_leaves_02', 3)
T('moon', 'ph:moon_dusted_01', 6, n=0.6)


# Relief depth in metres for parallax occlusion mapping.
DEPTH = dict(asphalt=0.012, asphalt2=0.015, paving=0.015, pavement=0.012, pavers=0.015, cobble=0.05, cobble2=0.03, tactile=0.006, cfloor2=0.008, garage=0.006,
             concrete=0.008, concrete2=0.015, boardform=0.012, grime=0.012, cpanels=0.02, cblock=0.02, precast=0.03, ribbed=0.04, cladding=0.015, ftile=0.008, ftile2=0.008,
             siding=0.02, wtile=0.01, stucco=0.008, oldplaster=0.01, peel=0.008, damaged=0.02, brick=0.025, brick2=0.03, dbrick=0.025, pbrick=0.025, obrick=0.04, byz=0.05,
             ashlar=0.02, sandstone=0.035, blocks=0.05, jstone=0.06, rstone=0.07, flag=0.03, subway=0.006, tiles=0.006, dtiles=0.008, checker=0.006, ftiles=0.006, itiles=0.008,
             mosaic=0.006, terra=0.012, slate=0.012, rtile=0.006, antiskid=0.006, oceiling=0.015, acoustic=0.03, hinoki=0.01, cedar=0.01, dplanks=0.012, wfloor=0.008, ofloor=0.012,
             parquet=0.004, wpanels=0.03, dpanels=0.03, planks=0.02, bplanks=0.02, rplanks=0.02, pplanks=0.02, bamboo=0.015, tatami=0.005, wicker=0.01, plate=0.006, diamond=0.005,
             mplates=0.015, mplates2=0.015, mplates3=0.015, rust2=0.008, corr=0.03, rcorr=0.03, container=0.05, shutter=0.025, rshutter=0.025, roof=0.05, croof=0.06, quilt=0.012,
             tufted=0.025, sand=0.02, wsand=0.015, grass=0.03, grass2=0.03, soil=0.03, gravel=0.03, pebbles=0.04, raked=0.02, rock=0.12, drock=0.12, srock=0.1, cliff=0.3, snow=0.04,
             bark=0.04, bark2=0.03, moss=0.03, leaves=0.03, moon=0.08, road=0.01)
for _k, _v in DEPTH.items(): L[_k]['d'] = _v


def _maps(src, S=1024):
    kind, i = src.split(':', 1)
    if kind == 'ph': f = fetch.ph_tex(i, '2k' if S > 1024 else '1k')
    elif kind == 'acg': f = fetch.acg(i, '2K' if S > 1024 else '1K')
    else:
        import gentex; return gentex.make(i)
    out = {}
    out['c'] = load_img(f['c'], 'RGB', S)
    out['n'] = load_img(f['n'], 'RGB', S) if 'n' in f else np.full((S, S, 3), (0.5, 0.5, 1), np.float32)
    if 'arm' in f:
        a = load_img(f['arm'], 'RGB', S); out['ao'], out['r'], out['m'] = a[..., 0], a[..., 1], a[..., 2]
    else:
        out['r'] = load_img(f['r'], 'L', S) if 'r' in f else np.full((S, S), 0.6, np.float32)
        out['ao'] = load_img(f['ao'], 'L', S) if 'ao' in f else np.ones((S, S), np.float32)
        out['m'] = load_img(f['m'], 'L', S) if 'm' in f else np.zeros((S, S), np.float32)
    if 'h' in f: out['h'] = load_img(f['h'], 'L', S)
    if 'o' in f: out['o'] = load_img(f['o'], 'L', S)
    if 'e' in f: out['e'] = load_img(f['e'], 'RGB', S)
    return out


def resize(a, s):
    import cv2
    if a.shape[0] == s and a.shape[1] == s: return a
    return cv2.resize(a, (s, s), interpolation=cv2.INTER_AREA if s < a.shape[0] else cv2.INTER_CUBIC)


def process(name):
    """Build the finished maps of a layer: c (sRGB), n (xy -1..1, GL), r, m."""
    d = L[name]; M = _maps(d['src'], max(1024, d.get('res', 1024)))
    c, n, r, ao, m = M['c'].copy(), M['n'][..., :2] * 2 - 1, M['r'].copy(), M.get('ao', np.ones_like(M['r'])), M.get('m', np.zeros_like(M['r'])).copy()
    h = M.get('h')
    if h is not None and d.get('d'):
        lo, hi = np.percentile(h, [0.5, 99.5]); h = np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1).astype(np.float32)
    else: h = None
    if d.get('rot'):
        q = d['rot']; c, n, r, ao, m = (np.rot90(x, q).copy() for x in (c, n, r, ao, m))
        if h is not None: h = np.rot90(h, q).copy()
        for _ in range(q): n = np.stack([-n[..., 1], n[..., 0]], -1)
    lum = c @ np.array([0.3, 0.59, 0.11], np.float32)
    if 'n' in d:
        con = d.get('con', 1.0); mean = lum.mean()
        v = d['n'] * (1 + (lum / max(mean, 1e-3) - 1) * con)
        c = np.repeat(np.clip(v, 0, 1)[..., None], 3, -1)
    else:
        if 'sat' in d: c = lum[..., None] + (c - lum[..., None]) * d['sat']
        if 'gain' in d: c = c * d['gain']
        if 'con' in d: c = c.mean((0, 1)) + (c - c.mean((0, 1))) * d['con']
    k = d.get('ao', 0.7); c = np.clip(c * (1 - k + k * ao[..., None]), 0, 1)
    n = n * d.get('k', 1.0)
    rr = d.get('r')
    if isinstance(rr, (int, float)): r = np.full_like(r, rr)
    elif rr:
        lo, hi = np.percentile(r, [2, 98]); r = rr[0] + (rr[1] - rr[0]) * np.clip((r - lo) / max(hi - lo, 1e-3), 0, 1)
    mm = d.get('m', 0)
    if mm != 'map': m = np.full_like(r, float(mm))
    out = dict(c=c.astype(np.float32), n=n.astype(np.float32), r=r.astype(np.float32), m=m.astype(np.float32))
    for k in ('o', 'e'):
        if k in M: out[k] = M[k]
    if h is not None: out['h'] = h
    return out


CACHE = f'{WORK}/tex'
def layer(name):
    """Finished maps plus summary, cached."""
    if name not in L and not ensure(name):
        import gentex; gentex.register(T)
    d = L[name]; key = hashlib.md5(json.dumps(d, sort_keys=True).encode()).hexdigest()[:10]
    f = f'{CACHE}/{name}.{key}.npz'
    if os.path.exists(f): return dict(np.load(f))
    os.makedirs(CACHE, exist_ok=True)
    M = process(name); res = d.get('res', 1024)
    M = {k: resize(v, res).astype(np.float16) for k, v in M.items()}
    np.savez(f + '.tmp.npz', **M); os.replace(f + '.tmp.npz', f)
    return M


def info(name):
    """Summary used by the baker and the exporter."""
    if name in _info: return _info[name]
    if name not in L and not ensure(name):
        import gentex; gentex.register(T)
    if name not in L: raise KeyError(f'unknown texture layer {name}')
    d = L[name]; key = hashlib.md5(json.dumps(d, sort_keys=True).encode()).hexdigest()[:10]
    f = f'{CACHE}/{name}.{key}.json'
    if os.path.exists(f): _info[name] = json.load(open(f)); return _info[name]
    M = {k: v.astype(np.float32) for k, v in layer(name).items()}
    small = resize(srgb2lin(M['c']), 64)
    i = dict(size=d['size'], avg=[round(float(x), 4) for x in small.mean((0, 1))], r=round(float(M['r'].mean()), 3), m=round(float(M['m'].mean()), 3),
             mmap=bool(M['m'].std() > 0.08), neutral='n' in d, mode=d.get('mode', 'std'), cut='o' in M, atlas=bool(d.get('atlas')), res=M['c'].shape[0])
    if 'h' in M: i['d'] = d['d']
    if 'o' in M:
        o = resize(M['o'], 64); small = np.dstack([small, o]); i['avg'] = [round(float(x), 4) for x in (small[..., :3] * o[..., None]).sum((0, 1)) / max(o.sum(), 1e-3)]
    else: small = np.dstack([small, np.ones((64, 64), np.float32)])
    np.save(f[:-5] + '.npy', small.astype(np.float32)); json.dump(i, open(f, 'w')); _info[name] = i
    return i
def small(name):
    info(name); key = hashlib.md5(json.dumps(L[name], sort_keys=True).encode()).hexdigest()[:10]
    return np.load(f'{CACHE}/{name}.{key}.npy')
_info = {}



# ------------------------------------------------------------------ 1940s Europe
def P(name, src, d=0, size=None, **o):
    T(name, 'ph:' + src, size or 0, **o)
    if d: L[name]['d'] = d
P('stock', 'yellow_brick', 0.025, 2.0, sat=0.8)            # London stock brick
P('stock2', 'brick_wall_07', 0.025, 2.0, sat=0.85)
P('sootbrick', 'brick_wall_10', 0.025, 2.0)
P('rbrick', 'red_brick_03', 0.03, 2.0)
P('rbrick2', 'brick_wall_001', 0.03, 2.0)
P('rbrick3', 'red_bricks_04', 0.025, 2.0)
P('wornbrick', 'worn_brick_wall', 0.03, 2.0)
P('brokenbrick', 'broken_brick_wall', 0.06, 2.0)
P('brickgravel', 'brick_gravel', 0.05, 2.5)
P('rubble', 'rubble', 0.08, 2.5)
P('brickfloor', 'brick_floor_003', 0.015, 2.0, mode='floor')
P('scarred', 'rough_plaster_brick_02', 0.04, 2.5)
P('scarred2', 'wall_bricks_plaster', 0.04, 2.5)
P('scarred3', 'red_brick_plaster_patch_02', 0.04, 2.5)
P('brokenplaster', 'rough_plaster_broken', 0.03, 2.5)
P('cracked', 'worn_cracked_plaster', 0.015, 2.5)
P('wornplaster', 'worn_plaster_wall', 0.01, 2.5)
P('render', 'white_stucco', 0.006, 2.5, n=0.8)
P('render2', 'white_stucco_02', 0.012, 2.5, n=0.8)
P('ochre', 'yellow_plaster', 0.008, 2.5)
P('ochre2', 'yellow_plaster_02', 0.012, 2.5)
P('redrender', 'red_plaster_weathered', 0.01, 2.5)
P('bluerender', 'blue_plaster_weathered', 0.01, 2.5)
P('portland', 'white_sandstone_bricks_03', 0.03, 3.0)
P('sandblocks', 'sandstone_blocks_05', 0.04, 3.0)
P('limestone', 'large_sandstone_blocks', 0.03, 3.0)
P('slates', 'roof_slates_03', 0.03, 3.0)
P('slates2', 'roof_slates_02', 0.04, 3.0)
P('pantile', 'clay_roof_tiles_03', 0.06, 2.5)
P('oldtile', 'roof_tiles_14', 0.05, 2.5)
P('setts', 'cobblestone_floor_05', 0.04, 2.5, mode='wet')
P('setts2', 'cobblestone_01', 0.04, 2.5, mode='wet')
P('cobbles', 'cobblestone_floor_04', 0.06, 2.5, mode='wet')
P('flags', 'cobblestone_pavement', 0.015, 3.0, mode='wet')
P('tarmac', 'road_damaged', 0.02, 4.0, mode='wet')
P('boards', 'wood_floor', 0.006, 2.5, mode='floor', r=(0.3, 0.6))
P('boards2', 'old_planks_02', 0.012, 2.5, mode='floor')
P('parquet2', 'diagonal_parquet', 0.004, 3.0, mode='floor', r=(0.25, 0.5))
P('parquet3', 'rectangular_parquet', 0.004, 3.0, mode='floor', r=(0.25, 0.5))
P('stonefloor', 'floor_tiles_02', 0.008, 3.0, mode='floor')
P('bunker', 'concrete_wall_004', 0.012, 3.0)
P('bunker2', 'concrete_wall_005', 0.015, 3.5)
P('bunker3', 'dirty_concrete', 0.015, 3.5)
P('bunker4', 'cracked_concrete_wall', 0.03, 3.5)
P('hewn', 'rock_face_04', 0.12, 4.0, k=1.2)
P('hewn2', 'rock_wall_08', 0.1, 4.0, k=1.2)
P('pinebark', 'pine_bark', 0.04, 1.5)
P('heathgrass', 'withered_grass', 0.03, 3.0)
P('sparsegrass', 'sparse_grass', 0.03, 3.0)
P('forestfloor', 'forest_floor', 0.03, 3.0)
P('track', 'forrest_sand_01', 0.03, 3.0)
P('sandtrack', 'sandy_gravel', 0.02, 3.0)
P('beach', 'coast_sand_03', 0.02, 4.0, mode='sand')
P('shingle', 'ganges_river_pebbles', 0.05, 2.5)
P('shingle2', 'pebbles', 0.03, 2.0)
P('gravelroad', 'gravel_road', 0.03, 3.0)
P('mud', 'brown_mud_02', 0.04, 3.0)
P('rust3', 'rusty_metal_02', 0.006, 2.0, m=0.3)
P('rustcorr', 'rusty_corrugated_iron', 0.03, 2.5, m=0.3)

P('goldsand', 'dense_sand', 0.015, 3.0, gain=1.45, sat=0.9, mode='sand')
P('wetsand', 'dense_sand', 0.01, 3.0, gain=1.05, sat=0.9, r=(0.3, 0.6))
P('palegravel', 'gravel_floor_02', 0.02, 2.0, gain=1.1)
P('shingle3', 'ganges_river_pebbles', 0.04, 2.0, gain=1.35, sat=0.7)
P('limerock', 'rock_boulder_dry', 0.1, 4.0, k=1.2)
P('cragrock', 'marble_rock_01', 0.1, 5.0, k=1.2)
P('patio', 'marble_01', 0.006, 3.0, mode='floor', r=(0.35, 0.6))
P('quaystone', 'precast_stone_paving', 0.02, 3.0, gain=1.4)
P('hillside', 'aerial_rocks_02', 0, 60, gain=1.5)
P('hillgrass', 'rocky_terrain_02', 0, 50, gain=1.3)
P('meadow', 'forrest_ground_01', 0.03, 3.0, gain=1.3)
P('sandpath', 'park_sand', 0.02, 3.0, gain=1.5, sat=0.6)
P('riverbed', 'river_small_rocks', 0.04, 2.0, gain=1.3)
P('mineface', 'rock_face_03', 0.12, 5.0, k=1.3, sat=0.5, gain=1.1)
P('thatch', 'thatch_roof_angled', 0.05, 2.5, gain=1.8)
P('whitestone', 'white_sandstone_bricks', 0.03, 2.5)


def ensure(name):
    """Any Poly Haven texture can be used as 'ph:<id>'."""
    if name not in L and name.startswith('ph:'):
        P(name, name[3:], 0.02, fetch.ph_size(name[3:]))
    return name in L
