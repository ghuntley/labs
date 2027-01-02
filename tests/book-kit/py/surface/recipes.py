"""The surface catalogue: one recipe per id.

S(id, source, sizeM, depthM, tags, **opts)
  source  'ph:<id>' Poly Haven, 'acg:<id>' ambientCG, 'gen:<name>' authored in gen.py
  sizeM   metres covered by one repeat
  depthM  relief depth for parallax, 0 for flat finishes
Options
  alb     (lo, hi) allowed mean linear luminance, or a single target
  col     '#rrggbb' target mean colour (sRGB); keep = share of original chroma variation kept
  sat, con, flat   saturation, contrast, removal of broad blotches
  r       (lo, hi) roughness range, or a fixed value
  m       fixed metalness or 'map'
  k       normal strength
  rot     quarter turns anticlockwise
  h       height shaping: dict(hp, keep, lo, hi, gamma, soft, mix, level, stones, dome, slope, fit)
          stones = typical stone size as a share of the tile; seats and tones each stone on its own
          crisp / dress = shoulder width for rebuilt brickwork / setts; hull traces tight setts one by one
          relay = dict(...) lifts sound faces out of the scan and lays them afresh in true courses (relay.py)
  tone, spread, hue   even out and re-scatter the colour of individual stones
  joint   brightness of what lies in the joints of rebuilt masonry
  tile    'hex' (rotated stochastic), 'shift' (offset stochastic), 'bays', 'courses' (relaid masonry), 'none'
  sub     substrate exposed by wear: (hex, rough, metal)
"""

R = {}
GROUPS = {}
_g = {}

# kind -> defaults. kinds drive wear style, porosity, impact sounds.
KINDS = {
    'brick':    dict(alb=(0.08, 0.30), r=(0.72, 0.95), h=dict(level=0.06, keep=0.25, lo=1.0, hi=90, top=0.85), tile='none', flat=0.3),
    'stone':    dict(alb=(0.10, 0.45), r=(0.65, 0.95), h=dict(level=0.1, keep=0.3, lo=1.0, hi=92, top=0.8), tile='none', flat=0.3),
    'concrete': dict(alb=(0.15, 0.42), r=(0.70, 0.95), h=dict(hp=0.05, keep=0.2, lo=0.5, hi=90, soft=1.2), tile='hex', flat=0.5),
    'plaster':  dict(alb=(0.25, 0.70), r=(0.75, 0.95), h=dict(hp=0.06, keep=0.25, lo=1, hi=93, soft=1.4), tile='hex', flat=0.6),
    'marble':   dict(alb=(0.04, 0.72), r=(0.12, 0.28), tile='none', flat=0.2),
    'tile':     dict(alb=(0.08, 0.65), r=(0.15, 0.55), h=dict(hp=0.05, keep=0.2, lo=0.7, hi=85), tile='none', flat=0.3),
    'wood':     dict(alb=(0.05, 0.40), r=(0.40, 0.70), h=dict(hp=0.06, keep=0.3, lo=0.5, hi=90), tile='none', flat=0.4),
    'fabric':   dict(alb=(0.05, 0.60), r=(0.80, 1.0), h=dict(hp=0.05, keep=0.3, lo=1, hi=97, soft=1.2), tile='none', flat=0.5),
    'leather':  dict(alb=(0.04, 0.40), r=(0.35, 0.60), tile='shift', flat=0.5),
    'asphalt':  dict(alb=(0.06, 0.16), r=(0.75, 0.95), h=dict(hp=0.03, keep=0.2, lo=1, hi=95, soft=1.0), tile='hex', flat=0.6),
    'ground':   dict(alb=(0.06, 0.30), r=(0.80, 1.0), h=dict(hp=0.10, keep=0.4, lo=1, hi=96, soft=1.0), tile='hex', flat=0.6),
    'sand':     dict(alb=(0.15, 0.50), r=(0.85, 1.0), h=dict(hp=0.12, keep=0.5, lo=1, hi=97, soft=1.2), tile='shift', flat=0.6),
    'grass':    dict(alb=(0.06, 0.20), r=(0.70, 0.95), h=dict(hp=0.06, keep=0.3, lo=1, hi=96, soft=1.2), tile='hex', flat=0.6, sat=0.8),
    'snow':     dict(alb=(0.70, 0.85), r=(0.55, 0.80), h=dict(hp=0.12, keep=0.5, lo=1, hi=98, soft=1.5), tile='hex', flat=0.5),
    'ice':      dict(alb=(0.15, 0.60), r=(0.08, 0.35), tile='hex', flat=0.4),
    'rock':     dict(alb=(0.06, 0.40), r=(0.70, 0.95), h=dict(hp=0.15, keep=0.5, lo=1, hi=97, mix=0.2), tile='hex', flat=0.4),
    'bark':     dict(alb=(0.05, 0.25), r=(0.75, 1.0), h=dict(hp=0.12, keep=0.4, lo=1, hi=96), tile='shift', flat=0.4),
    'metal':    dict(alb=(0.20, 0.92), r=(0.25, 0.50), m=1.0, tile='shift', flat=0.5),
    'painted':  dict(alb=(0.05, 0.70), r=(0.35, 0.60), tile='shift', flat=0.4, sub=('#a8a8a6', 0.35, 1.0)),
    'rust':     dict(alb=(0.06, 0.25), r=(0.65, 0.95), tile='hex', flat=0.4, sub=('#8d8b88', 0.4, 1.0)),
    'panel':    dict(alb=(0.05, 0.75), r=None, m='map', tile='none', flat=0.0, h=dict(raw=True), sub=('#a0a2a4', 0.32, 1.0)),
    'rubber':   dict(alb=(0.03, 0.10), r=(0.70, 0.90), tile='shift', flat=0.5),
    'plastic':  dict(alb=(0.04, 0.75), r=(0.30, 0.50), tile='shift', flat=0.6),
    'ceramic':  dict(alb=(0.10, 0.80), r=(0.08, 0.25), tile='shift', flat=0.6),
    'paper':    dict(alb=(0.20, 0.80), r=(0.80, 0.95), tile='shift', flat=0.6),
    'organic':  dict(alb=(0.05, 0.40), r=(0.40, 0.80), h=dict(hp=0.12, keep=0.5, lo=1, hi=97), tile='hex', flat=0.4),
}


def group(name, kind, tags='', **d):
    GROUPS[name] = []
    _g.clear()
    _g.update(group=name, kind=kind, tags=tags.split(), d=d)


def S(id, src, size, depth=0.0, tags='', kind=None, **o):
    assert id not in R, id
    kind = kind or _g['kind']
    e = dict(KINDS[kind])
    e.update(_g['d'])
    h = dict(e.get('h') or {})
    h.update(o.pop('h', {}))
    e.update(o)
    e.update(id=id, src=src, size=size, depth=depth, kind=kind, group=_g['group'], h=h,
             tags=list(dict.fromkeys([_g['group'], kind] + _g['tags'] + tags.split())))
    R[id] = e
    GROUPS[_g['group']].append(id)


# ------------------------------------------------------------------ masonry
group('brick', 'brick', 'wall masonry')
# 225 x 75 mm courses, 12 mm joints raked about 9 mm
S('brick_red', 'acg:Bricks022', 1.35, 0.014, 'red victorian georgian city period modern', tile='courses', alb=0.11, sat=1.05, warm=0.03, con=1.1, knee=1.7, even=0.55,
  h=dict(slope=2.5, relay=dict(
        stones=0.055, rows=18, cols=6, aspect=4.1, bond='running', inset=0.09, trim=0.92, gap=0.012, gapVary=0.08,
        shoulder=0.006, out=0.5, round=0.5, corner=0.002, cut=0.004, skew=0.0008, rot=0.004, shift=0.0008,
        wobble=0.0008, chips=1.2, chipSize=0.012, chipTone=1.1, tilt=0.0008, jit=0.0012, scan=0.0006, edge=0.3,
        edgeW=0.006, bed=0.1, bedVary=0.15, bank=0.08, top=0.86, tone=0.5, spread=0.08, hue=0.03, deal=0.1,
        fillSrc='ph:white_plaster_rough_01', fillReps=2, fill='#8f867a', fillCon=1.3, bedGrain=0.03, grain=1.1)))
S('brick_old', 'ph:medieval_red_brick', 2.0, 0.025, 'red old worn medieval period')
S('brick_dark', 'ph:brick_wall_10', 1.9, 0.02, 'dark brown industrial soot city')
S('brick_yellow', 'acg:Bricks105', 2.4, 0.018, 'yellow london victorian period')
S('brick_painted', 'ph:painted_brick', 1.8, 0.018, 'painted white tintable modern', alb=0.6, sat=0.1, sub=('#8a5a48', 0.9, 0))
S('brick_floor', 'ph:herringbone_brick', 2.0, 0.015, 'floor herringbone paving')

group('stone', 'stone', 'masonry')
S('stone_grey', 'ph:stone_brick_wall_001', 2.5, 0.035, 'wall grey castle medieval gothic dungeon ashlar', alb=0.2, sat=0.5)
S('stone_rubble', 'ph:stone_wall', 2.0, 0.06, 'wall rubble rustic village medieval', alb=0.2, sat=0.7)
S('stone_blocks', 'ph:medieval_blocks_05', 2.0, 0.05, 'wall rough dungeon medieval', alb=0.18, sat=0.6)
S('stone_ashlar', 'ph:white_sandstone_blocks_02', 2.5, 0.02, 'wall ashlar classical baroque pale')
S('stone_sandstone', 'ph:sandstone_blocks_08', 3.0, 0.015, 'wall sandstone temple ancient desert')
S('stone_red', 'ph:sandstone_blocks_08', 2.5, 0.02, 'wall red sandstone medieval castle', col='#7c5448', keep=0.4, con=1.6)
S('stone_temple', 'ph:large_sandstone_blocks', 3.0, 0.04, 'wall temple ancient monumental')
S('stone_mossy', 'ph:mossy_stone_wall', 2.0, 0.05, 'wall moss ruin jungle')
S('stone_japanese', 'ph:japanese_stone_wall', 2.5, 0.06, 'wall japanese castle')
S('stone_smooth', 'acg:Travertine009', 2.0, 0.0, 'wall limestone trim column classical tintable', tile='hex', r=(0.5, 0.75), sat=0.35)
S('stone_carved', 'gen:carved_stone', 2.0, 0.04, 'wall carved relief temple ancient ornate')
S('flagstone', 'ph:monastery_stone_floor', 2.2, 0.025, 'floor flagstone medieval dungeon monastery', r=(0.5, 0.85))
S('flagstone_slate', 'ph:slate_floor', 2.5, 0.012, 'floor slate dark', sat=0.25, alb=0.12)

# ------------------------------------------------------------------ concrete and plaster
group('concrete', 'concrete', '')
S('concrete_wall', 'ph:concrete_wall_008', 2.7, 0.005, 'wall plain modern brutalist tintable', alb=0.3, sat=0.5, tile='shift')
S('concrete_worn', 'ph:concrete_wall_006', 2.5, 0.006, 'wall worn stained industrial brutalist', alb=0.22, sat=0.45, tile='shift', k=0.7)
S('concrete_board', 'ph:concrete', 3.0, 0.015, 'wall board brutalist formed', tile='shift')
S('concrete_block', 'ph:concrete_block_wall', 2.4, 0.015, 'wall block cinder industrial', tile='none', alb=0.3, sat=0.3)
S('concrete_damaged', 'ph:cracked_concrete_wall', 1.5, 0.02, 'wall cracked damaged ruin')
S('concrete_floor', 'ph:concrete_floor_worn_001', 3.0, 0.003, 'floor worn industrial garage', alb=0.22, sat=0.6, con=0.8, flat=0.8, r=(0.62, 0.82), h=dict(hp=0.015, keep=0.1, lo=0.5, hi=97))
S('concrete_polished', 'ph:concrete_floor_01', 3.0, 0.0, 'floor polished smooth modern', alb=0.25, sat=0.3, con=0.6, flat=0.8, r=(0.2, 0.38), k=0.4)
S('concrete_hangar', 'ph:hangar_concrete_floor', 3.0, 0.003, 'floor hangar sealed industrial', alb=0.16, sat=0.5, r=(0.4, 0.65))

group('plaster', 'plaster', 'wall')
S('plaster_white', 'ph:painted_plaster_wall', 2.0, 0.0, 'white painted interior tintable modern domestic', alb=0.68, sat=0.2, con=0.6, k=0.5)
S('plaster_rough', 'ph:white_stucco', 2.0, 0.008, 'rough stucco exterior tintable', sat=0.2, alb=0.6)
S('plaster_old', 'ph:grey_plaster', 2.0, 0.01, 'old stained worn')
S('plaster_peeling', 'ph:worn_plaster_wall', 2.0, 0.008, 'peeling decay abandoned', sat=0.7)
S('plaster_damaged', 'ph:damaged_plaster', 2.0, 0.02, 'damaged broken ruin', tile='shift')
S('plaster_clay', 'ph:clay_plaster', 2.0, 0.012, 'clay adobe mud desert ancient')
S('wallpaper_damask', 'gen:damask', 1.0, 0.002, 'wallpaper damask victorian ornate tintable', tile='none', kind='paper', h=dict(raw=True), r=None)
S('wallpaper_retro', 'gen:wallpaper50s', 1.0, 0.0, 'wallpaper retro 1950s floral midcentury domestic', tile='none', kind='paper', h=dict(raw=True), r=None)
S('wallpaper_plain', 'acg:Wallpaper001A', 1.0, 0.0, 'wallpaper plain modern domestic tintable', kind='paper', tile='hex', sat=0.0, alb=0.6)
S('ceiling_office', 'acg:OfficeCeiling001', 2.4, 0.012, 'ceiling office tiles modern', tile='none')

# ------------------------------------------------------------------ polished stone and tile
group('marble', 'marble', 'polished classical palace')
S('marble_white', 'acg:Marble021', 2.0, 0.0, 'white carrara imperial wall floor', alb=0.62, r=(0.12, 0.24))
S('marble_black', 'acg:Marble006', 2.0, 0.0, 'black dark wall floor', alb=0.035, con=0.8, r=(0.1, 0.2))
S('marble_green', 'acg:Marble006', 2.0, 0.0, 'green imperial serpentine', col='#3a4a40', con=0.7, r=(0.2, 0.35))
S('marble_red', 'acg:Onyx010', 2.0, 0.0, 'red imperial porphyry')
S('marble_floor', 'ph:marble_01', 2.0, 0.003, 'floor tiles slabs', sat=0.45, alb=0.5)
S('marble_inlay', 'gen:marble_inlay', 2.0, 0.002, 'floor inlay ornate checker palace')
S('granite_grey', 'ph:granite_tile', 2.5, 0.004, 'floor granite grey modern')
S('terrazzo', 'acg:Terrazzo005', 1.5, 0.0, 'floor terrazzo midcentury modern', r=(0.2, 0.35), alb=0.45)

group('tile', 'tile', '')
S('tile_white', 'acg:Tiles107', 1.2, 0.005, 'wall floor white ceramic bathroom lab tintable')
S('tile_subway', 'acg:Tiles010', 1.2, 0.005, 'wall subway metro bathroom kitchen white ceramic tintable', sat=0.0, alb=0.65)
S('tile_checker', 'ph:floor_tiles_06', 2.0, 0.004, 'floor checker kitchen midcentury')
S('tile_dirty', 'ph:dirty_tiles', 2.0, 0.006, 'floor dirty worn', r=(0.35, 0.8))
S('tile_terracotta', 'ph:terracotta_floor_tiles', 2.0, 0.01, 'floor terracotta clay', r=(0.5, 0.8))
S('tile_mosaic', 'ph:marble_mosaic_tiles', 1.2, 0.005, 'floor mosaic ornate classical')
S('tile_glazed', 'acg:GlazedTerracotta001', 1.2, 0.006, 'wall glazed ornate palace')
S('linoleum', 'ph:linoleum_brown', 2.0, 0.0, 'floor linoleum vinyl midcentury office', kind='plastic', r=(0.3, 0.5), col='#9a958a', con=1.3)
S('floor_epoxy', 'ph:garage_floor', 3.0, 0.0, 'floor epoxy resin lab garage sealed tintable', kind='plastic', tile='hex', sat=0.0, alb=0.4, con=0.35, flat=0.9, r=(0.18, 0.32), k=0.3)
S('floor_nonslip', 'ph:rubberized_track', 2.0, 0.003, 'floor nonslip deck grip flight carrier ship tintable', kind='rubber', tile='hex', sat=0.0, alb=0.1, r=(0.8, 0.95))

# ------------------------------------------------------------------ wood
group('wood', 'wood', '')
S('wood_oak', 'ph:oak_veneer_01', 1.2, 0.0, 'oak furniture trim plain', alb=0.24, r=(0.4, 0.6), tile='shift')
S('wood_walnut', 'acg:Wood027', 1.2, 0.0, 'walnut dark furniture trim', r=(0.3, 0.5), tile='shift', alb=0.07)
S('wood_mahogany', 'ph:lacquered_cherry_wood', 1.2, 0.0, 'mahogany red dark furniture japanese', r=(0.25, 0.45), tile='shift', alb=0.07, sat=1.1)
S('wood_laminate', 'ph:laminate_floor_02', 2.0, 0.002, 'floor laminate modern office domestic', r=(0.3, 0.5), sat=0.8)
S('wood_pine', 'acg:Wood096', 1.2, 0.0, 'pine light plain', tile='shift')
S('wood_rough', 'ph:rough_wood', 1.0, 0.012, 'rough beam timber medieval', r=(0.7, 0.95), tile='shift', alb=0.13)
S('planks_floor', 'ph:wood_floor', 2.0, 0.006, 'floor planks boards domestic', r=(0.35, 0.6))
S('planks_old', 'ph:old_wood_floor', 2.5, 0.012, 'floor planks old worn tavern', r=(0.55, 0.85))
S('planks_weathered', 'ph:weathered_planks', 2.0, 0.018, 'wall planks weathered fence barn exterior', r=(0.7, 0.95), alb=0.14)
S('planks_painted', 'ph:distressed_painted_planks', 2.0, 0.015, 'wall painted siding tintable', alb=0.55, sat=0.15, sub=('#7a6248', 0.85, 0))
S('wood_siding', 'ph:exterior_wall_cladding_03', 2.4, 0.02, 'wall siding clapboard suburb tintable', sat=0.3)
S('siding_vinyl', 'ph:exterior_wall_cladding_03', 2.4, 0.015, 'wall siding vinyl suburb tintable', kind='plastic', tile='none', alb=0.6, sat=0.0, con=0.6, r=(0.45, 0.6))
S('wood_logs', 'ph:wood_trunk_wall', 2.0, 0.08, 'wall logs cabin', r=(0.7, 0.95))
S('parquet_oak', 'ph:herringbone_parquet', 2.5, 0.003, 'floor parquet herringbone oak victorian', r=(0.25, 0.45))
S('parquet_palace', 'ph:diagonal_parquet', 2.5, 0.003, 'floor parquet ornate palace baroque', r=(0.2, 0.4))
S('wood_panels', 'ph:dark_paneled_wood', 2.0, 0.025, 'wall panels wainscot library victorian', r=(0.3, 0.55), sat=0.7, alb=0.07)
S('wood_wainscot', 'ph:white_planks_clean', 1.8, 0.008, 'wall wainscot beadboard painted tongue groove domestic tintable', alb=0.65, sat=0.1, r=(0.4, 0.6), sub=('#7a6248', 0.85, 0))
S('bamboo', 'acg:Bamboo001C', 1.5, 0.02, 'wall bamboo jungle japanese')

# ------------------------------------------------------------------ soft
group('fabric', 'fabric', 'soft')
S('carpet_plain', 'acg:Carpet016', 1.2, 0.004, 'floor carpet plain tintable domestic', sat=0.1, alb=0.4, tile='hex')
S('carpet_office', 'acg:Carpet012', 1.2, 0.003, 'floor carpet office', tile='hex', sat=0.35, alb=0.14)
S('carpet_ornate', 'gen:rug', 1.6, 0.004, 'floor carpet rug persian ornate palace', h=dict(raw=True), r=None)
S('tatami', 'ph:tatami_mat', 1.8, 0.005, 'floor tatami straw mat japanese')
S('fabric_linen', 'ph:rough_linen', 0.5, 0.0, 'linen canvas cloth tintable', sat=0.1, alb=0.5)
S('fabric_wool', 'ph:poly_wool_herringbone', 0.4, 0.0, 'wool tweed herringbone cloth medieval tintable', sat=0.0, alb=0.45)
S('fabric_upholstery', 'acg:Fabric036', 0.5, 0.0, 'upholstery weave sofa furniture cloth tintable', sat=0.0, alb=0.45)
S('fabric_velvet', 'ph:velour_velvet', 0.4, 0.0, 'velvet curtain cloth tintable palace', sat=0.0, alb=0.45)
S('fabric_hessian', 'ph:hessian_230', 0.5, 0.003, 'hessian burlap sack cloth', k=0.6)
S('fabric_brocade', 'ph:floral_jacquard', 0.5, 0.002, 'brocade jacquard ornate palace cloth', col='#7a2e2a', keep=0.4, con=1.4, r=(0.5, 0.85))
S('fabric_quilted', 'acg:Fabric048', 0.6, 0.01, 'quilted padded cloth scifi tintable', sat=0.1, alb=0.5)
S('fabric_patchwork', 'gen:quilt', 1.2, 0.012, 'quilt patchwork blanket domestic cloth', h=dict(raw=True), r=None)
S('fur', 'gen:fur', 0.5, 0.01, 'fur pelt hide wool animal tintable', tile='shift', h=dict(raw=True), r=None)
S('leather_brown', 'ph:brown_leather', 0.5, 0.0, 'leather brown furniture', kind='leather', sat=0.7, alb=0.07)
S('leather_plain', 'ph:leather_white', 0.5, 0.0, 'leather plain furniture tintable', kind='leather', sat=0.0, alb=0.5)
S('leather_tufted', 'acg:Leather034C', 0.8, 0.02, 'leather tufted chesterfield', kind='leather', tile='none')

# ------------------------------------------------------------------ streets
group('paving', 'stone', 'floor street exterior')
# hand-cut granite setts of about 11 cm in loose courses
S('cobble_grey', 'acg:PavingStones033', 1.6, 0.015, 'cobble cobblestone setts grey european period', tile='courses', col='#6c6964', keep=0.5, sat=0.8, con=1.15, r=(0.55, 0.92),
  h=dict(slope=2.5, relay=dict(
        stones=0.06, rows=15, cols=14, band=3, rowVary=0.08, bond='random', vary=0.15, lean=0.006, gap=0.009,
        gapVary=0.2, shoulder=0.008, out=0.5, round=0.6, corner=0.004, cut=0.01, skew=0.003, rot=0.025, shift=0.0015,
        shrink=0.001, wobble=0.0012, own=0.004, chips=0.8, chipSize=0.014, tilt=0.0015, jit=0.0012, crown=0.0012,
        scan=0.0007, turn=True, sweep=True, clean=0.8, fillSrc='ph:gravel_floor', fillReps=4, fill='#4c453c',
        fillSat=0.7, bed=0.15, bedVary=0.2, bedGrain=0.05, bank=0.12, top=0.82, tone=0.4, spread=0.1, hue=0.02,
        polish=0.1, edge=0.3, edgeW=0.008)))
S('cobble_old', 'ph:cobblestone_floor_07', 2.0, 0.045, 'cobble cobblestone old worn medieval')
S('cobble_mossy', 'ph:mossy_cobblestone', 2.0, 0.04, 'cobble moss grass')
S('paving_slabs', 'ph:large_grey_tiles', 3.0, 0.012, 'slabs pavement sidewalk city', alb=0.22)
S('paving_concrete', 'ph:concrete_pavement', 2.0, 0.01, 'concrete pavement sidewalk modern')
S('asphalt', 'ph:asphalt_02', 3.0, 0.008, 'asphalt road tarmac modern', kind='asphalt', alb=0.09, sat=0.5)
S('asphalt_new', 'ph:clean_asphalt', 2.5, 0.004, 'asphalt road new dark', kind='asphalt', alb=0.06)
S('asphalt_cracked', 'ph:road_damaged', 3.0, 0.02, 'asphalt road cracked damaged', kind='asphalt')

# ------------------------------------------------------------------ ground
group('ground', 'ground', 'floor ground terrain exterior nature')
S('soil', 'ph:forest_ground_04', 3.0, 0.03, 'soil dirt earth temperate', alb=0.11)
S('soil_dry', 'ph:dry_ground_rocks', 3.0, 0.03, 'dirt dry dusty savanna desert')
S('soil_red', 'ph:red_laterite_soil_stones', 3.0, 0.03, 'dirt red laterite jungle')
S('dirt_path', 'ph:stony_dirt_path', 2.5, 0.03, 'dirt path trail')
S('mud', 'ph:brown_mud_rocks_01', 2.0, 0.03, 'mud wet swamp', r=(0.3, 0.75), alb=0.08)
S('mud_cracked', 'ph:mud_cracked_dry_03', 2.5, 0.02, 'mud cracked dry desert')
S('ground_burnt', 'ph:burned_ground_01', 1.6, 0.03, 'burnt ash scorched battlefield wasteland')
S('gravel', 'ph:gravel_floor', 2.0, 0.025, 'gravel path')
S('scree', 'ph:rocks_ground_01', 3.0, 0.06, 'scree rocky rubble alpine', alb=0.18, sat=0.7)
S('sand', 'ph:sand_01', 2.5, 0.015, 'sand beach desert coast', kind='sand', alb=0.36, sat=0.85)
S('sand_dune', 'acg:Ground080', 3.0, 0.03, 'sand dune ripples desert', kind='sand')
S('sand_wet', 'ph:damp_beach_sand', 2.5, 0.012, 'sand wet beach shore coast', kind='sand', r=(0.4, 0.75), alb=0.2)
S('grass', 'acg:Grass004', 2.5, 0.025, 'grass lawn meadow temperate', kind='grass', alb=0.11)
S('grass_dry', 'ph:withered_grass', 2.5, 0.025, 'grass dry savanna', kind='grass', alb=0.18)
S('straw', 'gen:straw', 1.5, 0.02, 'straw hay stubble farm barn medieval', kind='grass', h=dict(raw=True), r=None, alb=None)
S('forest_floor', 'ph:forest_leaves_03', 2.5, 0.035, 'forest floor needles boreal temperate', alb=0.09)
S('forest_leaves', 'ph:leaves_forest_ground', 2.0, 0.035, 'floor forest leaves autumn litter', alb=0.14, sat=0.85)
S('moss', 'acg:Moss002', 1.5, 0.02, 'moss forest swamp', kind='grass', alb=0.09)
S('snow', 'ph:snow_02', 3.0, 0.03, 'snow fresh winter tundra arctic', kind='snow', alb=0.8, sat=0.5)
S('snow_trodden', 'acg:Snow014', 2.5, 0.04, 'snow trodden dirty path winter', kind='snow', alb=0.6)
S('ice', 'acg:Ice003', 3.0, 0.0, 'ice frozen lake glacier arctic', col='#8a9ca6', con=0.6, r=(0.08, 0.3))
S('ice_rough', 'acg:Ice002', 3.0, 0.03, 'ice glacier rough arctic', kind='ice', r=(0.2, 0.55), h=dict(hp=0.1, keep=0.4))

# ------------------------------------------------------------------ rock and bark
group('rock', 'rock', 'nature cliff terrain')
S('rock_grey', 'ph:rock_face_03', 3.0, 0.1, 'rock grey granite cliff temperate alpine', alb=0.2, sat=0.5)
S('rock_dark', 'ph:rock_face_04', 3.0, 0.1, 'rock dark basalt cave mine', alb=0.07, sat=0.5)
S('rock_layered', 'ph:cliff_side', 3.0, 0.1, 'rock layered strata canyon desert', tile='shift', sat=0.75, alb=0.18)
S('rock_sandstone', 'ph:sandstone_cracks', 3.0, 0.08, 'rock sandstone desert canyon', alb=0.28, sat=0.9)
S('rock_mossy', 'ph:mossy_rock', 3.0, 0.1, 'rock moss jungle temperate')
S('rock_coastal', 'ph:seaside_rock', 3.0, 0.08, 'rock coast shore')

group('bark', 'bark', 'nature tree')
S('bark_pine', 'ph:pine_bark', 1.6, 0.035, 'pine conifer boreal', alb=0.11)
S('bark_oak', 'ph:jolcham_oak_bark_01', 1.5, 0.035, 'oak rough temperate', alb=0.1, sat=0.8)
S('bark_palm', 'ph:palm_tree_bark', 1.3, 0.03, 'palm tropical jungle')
S('bark_mossy', 'acg:Bark016', 1.5, 0.03, 'moss jungle')
S('bark_birch', 'gen:birch', 1.2, 0.008, 'birch white aspen temperate', h=dict(raw=True), r=None)

group('alien', 'rock', 'alien scifi terrain')
S('regolith_mars', 'ph:red_sand', 3.0, 0.03, 'floor regolith mars red dust', kind='sand', tile='hex')
S('regolith_moon', 'ph:moon_01', 4.0, 0.06, 'floor regolith moon lunar grey dust', kind='ground', sat=0.1)
S('rock_alien', 'ph:rock_boulder_cracked', 2.0, 0.1, 'rock alien strange')
S('rock_obsidian', 'ph:dark_rock_02', 2.5, 0.06, 'rock obsidian volcanic black glass', r=(0.2, 0.6))
S('rock_crystal', 'gen:crystal', 2.0, 0.08, 'crystal mineral alien')
S('lava_crust', 'acg:Lava001', 3.0, 0.06, 'floor lava volcanic emissive', alb=0.06, sat=0.5, crust=True)
S('organic_membrane', 'gen:membrane', 2.0, 0.04, 'organic flesh membrane hive alien', kind='organic', h=dict(raw=True), r=None)
S('chitin_plates', 'gen:chitin', 1.5, 0.03, 'chitin shell hive alien', kind='organic')

# ------------------------------------------------------------------ metal
group('metal', 'metal', '')
S('metal_steel', 'acg:Metal011', 1.0, 0.0, 'steel bare scuffed iron', col='#b4b4b2', keep=0.3, r=(0.3, 0.5))
S('metal_brushed', 'acg:Metal009', 1.0, 0.0, 'steel brushed stainless aluminium', col='#c0c2c4', r=(0.28, 0.42))
S('metal_iron', 'acg:Metal046B', 1.0, 0.0, 'iron cast wrought dark black forged', col='#6a696c', keep=0.3, con=0.6, r=(0.45, 0.65))
S('metal_chrome', 'acg:Metal049A', 1.0, 0.0, 'chrome polished mirror silver', col='#d8d8d8', r=(0.06, 0.14))
S('metal_brass', 'acg:Metal048A', 0.8, 0.0, 'brass gold ornate', col='#e0c080', keep=0.3, r=(0.22, 0.4))
S('metal_gold', 'acg:Metal048A', 0.8, 0.0, 'gold gilt palace ornate', col='#f0c070', con=0.5, r=(0.18, 0.3))
S('metal_copper', 'acg:Metal058A', 0.8, 0.0, 'copper', col='#e8a888', r=(0.25, 0.4))
S('metal_bronze', 'acg:Metal007', 0.8, 0.0, 'bronze aged statue', col='#b08a60', keep=0.5, r=(0.35, 0.55))
S('metal_patina', 'acg:Metal058C', 1.0, 0.0, 'copper patina verdigris roof', m='map', r=None, alb=(0.1, 0.6))
S('metal_foil', 'acg:Foil002', 0.8, 0.01, 'foil insulation spacecraft gold', r=(0.2, 0.4))
S('metal_rust', 'ph:rust_coarse_01', 1.5, 0.006, 'rust corroded', kind='rust')
S('metal_rusted', 'ph:rusty_metal_04', 1.5, 0.006, 'rusted corroded scrap wasteland', kind='rust', m='map', r=(0.45, 0.95))
S('metal_painted', 'ph:green_metal_rust', 1.5, 0.0, 'painted paint industrial tintable green', kind='painted', alb=0.3, sat=0.0, con=0.9, k=1.0, r=(0.3, 0.6), sub=('#b4b3b0', 0.42, 1.0))
S('metal_painted_worn', 'acg:PaintedMetal006', 1.2, 0.004, 'painted chipped worn industrial', kind='painted', m='map', r=(0.4, 0.9))
S('metal_diamond', 'acg:DiamondPlate008C', 1.0, 0.005, 'floor diamond tread plate industrial', tile='none', m='map', r=(0.3, 0.6), alb=0.4)
S('metal_plates', 'ph:metal_plate_02', 2.0, 0.012, 'plates riveted industrial floor wall', tile='none', m='map', r=(0.4, 0.8), alb=0.25, sat=0.6)
S('metal_corrugated', 'ph:corrugated_iron_02', 2.0, 0.025, 'corrugated sheet roof wall industrial', tile='none', m=0.8, r=(0.4, 0.65))
S('metal_corrugated_rust', 'ph:rusty_corrugated_iron', 2.0, 0.025, 'corrugated rust roof shack', kind='rust', tile='none')
S('metal_container', 'ph:container_side', 2.4, 0.04, 'wall container shipping tintable', kind='painted', tile='none', sat=0.1, alb=0.4)
S('metal_shutter', 'ph:painted_metal_shutter', 2.0, 0.02, 'wall shutter roller rollup garage shop tintable', kind='painted', tile='none', sat=0.0, alb=0.4)
S('metal_ship', 'gen:ship_steel', 3.0, 0.012, 'wall ship hull welded seams marine naval painted tintable', kind='painted', tile='none', m='map', r=None, h=dict(raw=True))
S('metal_hazard', 'acg:PaintedMetal016', 1.0, 0.0, 'hazard stripes warning industrial', kind='painted', tile='none', m='map', r=None)
S('grate_steel', 'acg:MetalWalkway006', 1.0, 0.0, 'floor grate grating walkway catwalk cutout industrial', tile='none', m=0.9, r=(0.35, 0.6), cut=True, col='#a4a6a8')
S('grate_rust', 'acg:MetalWalkway014', 1.0, 0.0, 'floor grate grating walkway rust cutout', tile='none', m='map', r=None, cut=True, alb=(0.06, 0.5))

# ------------------------------------------------------------------ sci-fi
group('scifi', 'panel', 'scifi')
S('hull_panel', 'gen:hull', 4.0, 0.04, 'wall hull exterior spacecraft panels grey')
S('hull_panel_dark', 'gen:hull_dark', 4.0, 0.04, 'wall hull exterior spacecraft dark military')
S('hull_greeble', 'gen:greeble', 4.0, 0.12, 'hull greeble machinery dense exterior')
S('scifi_wall', 'gen:scifi_wall', 2.4, 0.035, 'wall interior panels corridor spacecraft', tile='bays', bays=[2, 0.175, 0.675, 0.925])
S('scifi_wall_clean', 'gen:scifi_clean', 2.4, 0.015, 'wall interior clean white utopia lab')
S('scifi_wall_worn', 'gen:scifi_worn', 2.4, 0.035, 'wall interior worn industrial grimy')
S('scifi_floor', 'gen:scifi_floor', 2.4, 0.015, 'floor deck plates spacecraft')
S('scifi_floor_clean', 'gen:scifi_floor_clean', 2.4, 0.004, 'floor clean glossy utopia')
S('scifi_ceiling', 'gen:scifi_ceiling', 2.4, 0.04, 'ceiling panels lights emissive')
S('scifi_padded', 'gen:padded', 1.2, 0.02, 'wall padded quilted cabin', kind='fabric', tile='none')
S('scifi_tech', 'gen:tech', 1.6, 0.05, 'wall machinery pipes cables tech')
S('computer_retro', 'gen:computer60s', 1.6, 0.025, 'wall computer mainframe console retro 1960s midcentury lamps emissive')

group('trim', 'panel', 'trim sheet')
S('trim_scifi', 'gen:trim_scifi', 2.0, 0.02, 'scifi hard surface panels')
S('trim_classical', 'gen:trim_classical', 2.0, 0.04, 'classical moulding stone ornate', kind='stone')
S('trim_wood', 'gen:trim_wood', 1.0, 0.015, 'wood moulding interior domestic', kind='wood')
S('trim_ornate', 'gen:trim_ornate', 1.0, 0.02, 'ornate gilt palace baroque', kind='metal')

# ------------------------------------------------------------------ misc, roofing
group('misc', 'plastic', '')
S('rubber', 'acg:Rubber004', 0.5, 0.0, 'rubber black matte', kind='rubber')
S('plastic', 'acg:Plastic010', 0.6, 0.0, 'plastic smooth tintable', sat=0.0, alb=0.6, con=0.5)
S('plastic_worn', 'acg:Plastic013B', 0.6, 0.0, 'plastic scratched worn tintable', sat=0.0, alb=0.6, r=(0.35, 0.65))
S('ceramic', 'acg:Porcelain001', 0.5, 0.0, 'ceramic porcelain glazed tintable', kind='ceramic', sat=0.0, alb=0.7)
S('paper', 'acg:Paper001', 0.4, 0.0, 'paper', kind='paper')
S('shoji', 'gen:shoji', 1.8, 0.02, 'wall shoji screen rice paper japanese', kind='paper', tile='none', h=dict(raw=True), r=None)
S('floor_mirror', 'gen:mirror_floor', 2.0, 0.0, 'floor mirror gloss black reflective metaverse club', kind='ceramic', tile='none', h=dict(raw=True), r=None)
S('car_paint', 'gen:car_paint', 1.0, 0.0, 'car paint vehicle automotive clearcoat gloss tintable', kind='painted', m='map', coat=1.0, h=dict(raw=True), r=None)
S('cardboard', 'acg:Cardboard002', 0.6, 0.0, 'cardboard box', kind='paper')

group('roof', 'tile', 'roof exterior', r=(0.6, 0.9), h=dict(hp=0.15, keep=0.6, lo=1, hi=98))
S('roof_clay', 'ph:clay_roof_tiles_02', 2.5, 0.06, 'clay terracotta tiles mediterranean', rot=1, sat=0.8, alb=0.16)
S('roof_slate', 'ph:roof_slates_03', 3.0, 0.025, 'slate tiles victorian', kind='stone', alb=0.12, sat=0.5)
S('roof_shingle', 'acg:RoofingTiles003', 2.5, 0.015, 'shingles asphalt suburb')
S('roof_thatch', 'ph:reed_roof_04', 2.5, 0.06, 'thatch straw medieval village', kind='grass', alb=(0.1, 0.3), tile='shift')
S('roof_bitumen', 'ph:tarred_gravel', 3.0, 0.008, 'bitumen tar flat roof', kind='asphalt')

# Ids built for the first drop.
FIRST = ['brick_red', 'stone_grey', 'concrete_wall', 'concrete_worn', 'concrete_floor', 'plaster_white', 'marble_white',
         'wood_oak', 'planks_floor', 'planks_weathered', 'cobble_grey', 'paving_slabs', 'asphalt', 'soil', 'grass', 'sand',
         'snow', 'rock_grey', 'bark_pine', 'metal_steel', 'metal_brushed', 'metal_painted', 'metal_rusted', 'scifi_wall', 'hull_panel']

# Impact class understood by fx.
IMPACT = dict(brick='stone', stone='stone', concrete='stone', plaster='stone', marble='stone', tile='stone', wood='wood', fabric='cloth',
              leather='cloth', asphalt='stone', ground='dirt', sand='sand', grass='grass', snow='snow', ice='ice', rock='stone', bark='wood',
              metal='metal', painted='metal', rust='metal', panel='metal', rubber='cloth', plastic='wood', ceramic='stone', paper='wood', organic='flesh')
