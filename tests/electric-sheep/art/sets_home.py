from common import *

# ------------------------------------------------------------------ Deckard's apartment
def _home(night):
    std()
    W, D, H, y0 = 7.0, 7.0, 2.8, -1.2; y1 = y0 + D
    floor = mat('hfloor', tex='herringbone_parquet', scale=2.0, rough=0.5, val=0.7, sat=0.7, bump=0.3)
    wallm = mat('hwall', tex='beige_wall_001', scale=2.5, rough=0.85, tint=(0.75, 0.72, 0.62))
    R = room(W, D, H, floor, wallm, ceilm(), y0, holes={'n': [(2.6, 6.2, 0.7, 2.5)], 'w': [(3.0, 4.0, 0, 2.1)]})
    window(R['n'], 2.7, 6.3, 0.7, 2.5, 'darkwood', cols=3)
    blinds(R['n'], 2.75, 6.25, 1.7 if not night else 2.2, 2.48, mat('blind', (0.55, 0.5, 0.42), 0.5), n=14 if not night else 5, ang=30)
    cur = cloth('cur', (0.32, 0.17, 0.07))
    curtain(-1.5, -0.8, y1 - 0.2, 0.05, 2.7, cur, 6); curtain(2.6, 3.3, y1 - 0.2, 0.05, 2.7, cur, 6)
    skirting(W, D, y0, 'darkwood')
    slab(-3.5, -1.6, y1 - 0.03, y1, 0, H, mat('panelw', tex='wooden_panels', scale=2, rough=0.5, val=0.7), 0)
    door(R['w'], 3.0, 4.0, 2.1, 'walnut', 'darkwood'); mark('door', (-3.45, 2.3, 1.2))
    outside(night, 0.8 if not night else 1)
    if not night:
        light('SUN', (12, 30, 16), 5, (1.0, 0.8, 0.6), (0, 2, 0), size=3)
        light('AREA', (0.9, y1 - 0.3, 1.6), 220, (1.0, 0.85, 0.7), (0.5, 0, 0.8), size=3.4, size_y=1.6)
    else:
        light('AREA', (0.9, y1 - 0.3, 1.6), 60, (0.4, 0.55, 1.0), (0.5, 0, 0.8), size=3.4, size_y=1.6)
    rug((0.6, 3.4, 0), 3.4, 2.4, 'rug')
    fab = cloth('hfab', (0.30, 0.2, 0.08), 'poly_wool_herringbone')
    sofa((1.0, 4.9, 0), 0, fab, 2.2)
    prop('throw_pillows_01', (0.4, 4.95, 0.5), 0, 0.8, only=1)
    table((1.0, 3.75, 0), 1.1, 0.55, 0.4, 'walnut')
    mug((0.8, 3.7, 0.4)); flat((1.2, 3.75, 0.4), 0.3, 0.39, 'news', 80); mark('news', (1.2, 3.75, 0.42)); ashtray((1.4, 3.6, 0.4))
    mood_organ((-2.5, 5.4, 0), 15, 'r594')
    table((-3.15, 4.0, 0), 0.7, 0.45, 0.8, 'walnut', rot=90); empathy_box((-3.15, 4.0, 0.8), 75)
    frame((-2.5, y1 - 0.04, 1.85), 0.8, 0.78, 'munch_starry', 0)
    shelf((3.3, 4.6, 0), -90, 1.4, 2.1)
    tv((2.75, 3.0, 0), -50)
    floor_lamp((2.55, 5.2, 0), k=50 if night else 15)
    prop('potted_plant_02', (-1.5, 5.2, 0), 20, 1.2)
    st = prop('side_table_01', (-0.5, 4.9, 0)); vidphone((-0.5, 4.9, st['size'][2]), 10)
    armchair((-2.0, 4.3, 0), 50, 'leather')
    pendant((0.8, 3.4, H), 0.3, k=50 if night else 20, m=mat('pend', (0.7, 0.3, 0.1), 0.3))
    if night: light('POINT', (2.4, 2.5, 0.8), 8, (0.5, 0.7, 1.0), size=0.3)
    mark('a', (-0.5, 3.2, 0), (0.9, 0)); mark('b', (1.9, 2.9, 0), (0.9, 0)); mark('window', (0.9, y1, 1.5)); mark('c', (1.3, 4.8, 0), (1.3, 0), 'chair')
    rig((-0.4, 3.2, 1.55), k=25 if not night else 30, r=30, kcol=(1, .85, .7) if not night else WARM, rt=(3.0, 3.0, 0.7) if not night else (5, 4, 0.6))
    return view((0.9, 0.0, 1.45), (-0.3, 5, 1.15), 84, (-0.4, 3.1, 1.5), exposure=1.1 if not night else 1.6)

@scene
def home(): return {'home': _home(False)}
@scene
def home_night(): return {'home_night': _home(True)}

@scene
def bedroom():
    std()
    W, D, H, y0 = 5.4, 5.5, 2.7, -1.0; y1 = y0 + D
    R = room(W, D, H, mat('bcarpet', tex='dirty_carpet', scale=2, rough=1, tint=(0.8, 0.7, 0.6)), mat('bwall', tex='beige_wall_001', scale=2.5, rough=0.9, tint=(0.6, 0.68, 0.66)), ceilm(), y0, holes={'e': [(1.8, 3.8, 0.9, 2.3)]})
    window(R['e'], 1.8, 3.8, 0.9, 2.3, 'cream', cols=2); blinds(R['e'], 1.8, 3.8, 0.95, 2.28, mat('blind', (0.6, 0.56, 0.5), 0.5), n=22, ang=35, y=0.14)
    world(hdri='kloofendal_misty_morning_puresky', k=1.0, sat=0.5)
    light('SUN', (20, 4, 9), 8, (1.0, 0.78, 0.55), (0, 2.5, 0), size=1.5)
    light('AREA', (2.5, 1.8, 1.6), 80, (1, 0.85, 0.7), (0, 2.3, 1), size=2, size_y=1.3)
    skirting(W, D, y0, 'darkwood')
    bed((-1.2, 3.35, 0), 0, blanket=cloth('bl1', (0.22, 0.12, 0.08), 'quatrefoil_jacquard_fabric', 0.6))
    bed((1.2, 3.35, 0), 0, blanket=cloth('bl2', (0.12, 0.17, 0.2), 'wool_boucle'))
    for x, c, n in ((-2.25, 'r481', 'organ'), (2.25, 'r594', 'organ2')):
        mood_organ((x, 4.2, 0), 0, c, n, s=0.8)
    prop('ClassicNightstand_01', (0, 4.2, 0)); table_lamp((-0.08, 4.28, 0.7), k=20); prop('alarm_clock_01', (0.15, 4.1, 0.7), -20, 0.6)
    flat((-0.12, 4.1, 0.7), 0.15, 0.2, 'doc', 10, 0.01); mark('schedule', (-0.12, 4.1, 0.72))
    frame((0, y1 - 0.01, 1.75), 1.1, 0.92, 'munch_moon')
    rug((0, 1.9, 0), 2.4, 1.6, 'rug3')
    mark('a', (0.85, 2.9, 0.08), (-0.8, 1.6), 'chair'); mark('b', (-0.5, 2.0, 0), (0, 0)); mark('window', (2.7, 1.8, 1.6))
    rig((0.8, 2.8, 1.35), key=(1.4, -0.8, 0.8), k=20, rim=(-1.2, 1.2, 0.8), r=15, rt=(3.0, 1.8, 0.6))
    return {'bedroom': view((-0.9, -0.3, 1.45), (0.5, 4, 1.0), 80, (0.6, 2.7, 1.3), exposure=1.4)}

# ------------------------------------------------------------------ rooftop pasture
def _roof(night):
    std()
    slab(-12, 12, -6, 14, -0.5, 0, mat('roofc', tex='concrete_floor_worn_001', scale=3, rough=0.8, grime=0.4), 0)
    par = mat('parapet', tex='concrete_wall_008', scale=2.5, rough=0.9, grime=0.5)
    slab(-12, 12, 14, 14.3, 0, 1.1, par); slab(-12.3, -12, -6, 14, 0, 1.1, par); slab(12, 12.3, -6, 14, 0, 1.1, par)
    grass = mat('sod', tex='sparse_grass', scale=2.5, rough=1, bump=1.5, dye=(0.12, 0.13, 0.05))
    for x0, x1 in ((-5.5, -0.4), (0.4, 6.0)):
        slab(x0, x1, 3.5, 11, 0, 0.12, mat('soil', tex='brown_mud_dry', scale=2, rough=1), 0.02)
        terrain((x1 - x0 - 0.1, 7.4), 40, lambda x, y: 0.14 + 0.03 * fbm(x, y, 3), grass, ((x0 + x1) / 2, 7.25, 0))
        weeds((x0 + x1) / 2, 7.25, (x1 - x0) / 2 - 0.2, 3.5, 150, 0.13, 0.16, col=(0.16, 0.2, 0.08))
        fence((x0, 3.5), (x0, 11)); fence((x1, 3.5), (x1, 11)); fence((x0, 11), (x1, 11))
        fence((x0, 3.5), ((x0 + x1) / 2 - 0.9, 3.5)); fence(((x0 + x1) / 2 + 0.9, 3.5), (x1, 3.5))
    post = mat('post', (0.2, 0.22, 0.22), 0.5, 0.8, grime=0.4)
    for x in (-5.8, 0, 6.3):
        for y in (8.0, 11.2): rod((x, y, 0), (x, y, 3.2 if y > 9 else 3.5), 0.05, post)
        rod((x, 7.8, 3.52), (x, 11.4, 3.18), 0.05, post)
    for y in (8.0, 9.6, 11.2): rod((-5.9, y, 3.5 - (y - 8) * 0.094), (6.4, y, 3.5 - (y - 8) * 0.094), 0.04, post)
    o = box((12.4, 3.7, 0.03), (0.25, 9.6, 3.4), mat('corr', tex='corrugated_iron', scale=2, rough=0.6, metal=0.5), 0, rot=(-5.4, 0, 0))
    hay((-4.5, 9.5, 0.13), 20); hay((-4.3, 10.2, 0.13), 5); hay((5.0, 9.8, 0.13), 70); trough((5.3, 6.5, 0.13), 90); trough((-4.9, 7.5, 0.13), 90)
    prop('watering_can_metal_01', (-4.6, 3.1, 0), 40, 1.5); prop('compost_bags', (-7.5, 5, 0), 80)
    slab(-12, -8.5, 7, 12, 0, 3.2, par); box((0.05, 1.0, 2.1), (-8.48, 9, 1.05), mat('mdoor', (0.3, 0.12, 0.08), 0.5, 0.5, grime=0.4))
    prop('exterior_aircon_unit', (9.5, 13.3, 0)); prop('utility_box_02', (-7, 13.5, 0))
    cyl(1.4, 3, (-10, 13, 7), mat('tank', tex='weathered_planks', scale=2, rough=0.9), 24); cyl(1.5, 1, (-10, 13, 9), 'steel', 24, r2=0.1)
    for dx in (-1, 1):
        for dy in (-1, 1): rod((-10 + dx, 13 + dy, 0), (-10 + dx, 13 + dy, 5.5), 0.07, post)
    cage((-3, 12.6, 0), 1.5, 1.2, 1.2, 0, post); mark('coop', (-3, 12.6, 0.1), (0, 5))
    hovercar((8.3, 9.5, 0.05), -25, (0.32, 0.2, 0.1), lights=night); mark('car', (8.3, 9.5, 1.0))
    for x in (-3, 3.2):
        box((0.5, 0.3, 0.2), (x, 8.0, 3.35), post)
        if night:
            box((0.44, 0.24, 0.02), (x, 8.0, 3.24), glow('spot', (1, 0.9, 0.75), 20)); light('SPOT', (x, 8.0, 3.2), 1200, (1, 0.85, 0.65), (x, 6, 0), 0.2, cone=120, blend=0.6); lamp((x, 8.0, 3.2), WARM, 1.0, 0.6)
    outside(night, 1.0, 120, -80, 80, (-90, 90), 120)
    if not night: light('SUN', (-30, 40, 22), 4, (1.0, 0.8, 0.6), (0, 0, 0), size=4)
    else:
        light('SUN', (20, 30, 30), 0.25, (0.5, 0.6, 1.0), (0, 0, 0), size=5)
        light('POINT', (0, 1.5, 3.5), 150, (1, 0.8, 0.6), size=0.5)
    mark('sheep', (-2.6, 5.4, 0.14), (-1.0, 2)); mark('horse', (3.3, 7.0, 0.14), (1.0, 5.5)); mark('goat', (-3.4, 7.0, 0.14), (-1, 3))
    mark('pet1', (-1.5, 8.4, 0.14), (0, 4)); mark('pet2', (-4.2, 5.0, 0.14), (-2, 3)); mark('pet3', (-2.6, 9.8, 0.14), (0, 6))
    mark('a', (1.0, 2.9, 0), (-0.3, -1)); mark('b', (-1.0, 2.7, 0), (0, -1)); mark('city', (0, 40, 8)); mark('edge', (3, 14, 1.1))
    if night: rig((0.5, 2.9, 1.6), key=(-0.5, -1.4, 1.9), k=0, r=0, fill=0, kcol=(1, .85, .65), rim=(1.5, 2, 1.5), rcol=WARM, rt=(3.0, 2.5, 0.4))
    else: rig((0.5, 2.9, 1.6), key=(-2, -1.0, 2), k=0, r=0, fill=0, kcol=(1, .85, .7), rim=(-1.5, 2, 1.2), rcol=(1, .8, .6), rt=(3.0, 3.6, 1.2))
    return view((-1.2, -0.6, 1.7), (0.8, 8, 1.5), 80, (0.3, 3, 1.6), exposure=1.0 if not night else 1.8, far=600)

@scene
def roof(): return {'roof': _roof(False)}
@scene
def roof_night(): return {'roof_night': _roof(True)}

# ------------------------------------------------------------------ Isidore's building
def _squat(dark):
    std(); M_ = decay()
    W, D, H, y0 = 6.0, 6.5, 2.7, -1.2; y1 = y0 + D
    R = room(W, D, H, M_['carpet'], M_['wall'], M_['ceil'], y0, holes={'n': [(0.7, 2.5, 0.9, 2.3)], 'e': [(4.6, 5.6, 0, 2.1)]})
    window(R['n'], 0.8, 2.6, 0.9, 2.3, M_['wood'], cols=2, rows=2)
    cur = cloth('dcur', (0.16, 0.14, 0.1))
    curtain(-2.8, -2.2, y1 - 0.18, 0.3, 2.45, cur, 5); curtain(-0.6, -0.3, y1 - 0.18, 0.3, 2.45, cur, 3)
    door(R['e'], 4.6, 5.6, 2.1, M_['wood'], M_['wood']); mark('door', (2.95, 3.9, 1.2))
    world(hdri='kloppenheim_02_puresky', k=0.8, sat=0.5, tint=(0.7, 0.8, 1.0))
    skyline(0, 0, 80, 600, 60, -40, -20, 30, (-60, 60), k=3, val=0.5, kinds=(3, 3, 2)); fog((0.03, 0.035, 0.05), 0.004, 20)
    light('AREA', (-1.4, y1 - 0.3, 1.6), 70 if not dark else 40, (0.45, 0.6, 1.0), (-0.5, 0, 0.5), size=1.6, size_y=1.3)
    light('SUN', (-8, 20, 12), 0.8, (0.5, 0.65, 1.0), (0, 2, 0), size=3)
    km = mat('kcab', (0.45, 0.5, 0.42), 0.6, grime=0.6)
    counter((1.35, y1 - 0.33, 0), 1.6, 0, m=km, top=mat('ktop', tex='linoleum_brown', scale=1, rough=0.5, grime=0.5))
    fridge((2.58, y1 - 0.4, 0), 0, mat('fr', (0.6, 0.58, 0.5), 0.4, grime=0.6)); mark('fridge', (2.58, y1 - 0.78, 1.2))
    slab(0.55, 2.15, y1 - 0.35, y1, 1.5, 2.2, km); slab(0.55, 2.15, y1 - 0.01, y1, 0.92, 1.5, mat('tile', tex='dirty_tiles', scale=1, rough=0.4), 0)
    slab(0.9, 1.4, y1 - 0.5, y1 - 0.15, 0.915, 0.925, 'steel', 0); mark('sink', (1.15, y1 - 0.35, 0.95))
    rod((1.15, y1 - 0.1, 0.92), (1.15, y1 - 0.1, 1.15), 0.015, 'chrome'); rod((1.15, y1 - 0.1, 1.15), (1.15, y1 - 0.28, 1.15), 0.012, 'chrome')
    prop('pot_enamel_01', (1.85, y1 - 0.35, 0.92)); prop('russian_food_cans_01', (0.7, y1 - 0.3, 0.92), 20, 1.5); mug((1.6, y1 - 0.45, 0.92))
    recolor('sofa_02', sat=0.4, val=0.7); prop('sofa_02', (-2.5, 2.8, 0), 90, 1.1)
    table((-1.5, 4.3, 0), 0.9, 0.5, 0.42, M_['wood'], M_['wood'], rot=30)
    tv((-1.5, 4.3, 0.42), 30, s=0.75, body=M_['wood'], legs=False)
    table((0.1, y1 - 0.3, 0), 0.6, 0.4, 0.85, M_['wood'], M_['wood']); empathy_box((0.1, y1 - 0.3, 0.85), 0)
    rod((-2.75, 4.7, 0), (-2.75, 4.7, H), 0.015, 'brass')
    for i, z in enumerate((1.3, 1.6, 1.9)): cyl(0.07, 0.16, (-2.65, 4.65 - i * 0.05, z), 'cream', 16, r2=0.03, rot=(0, 50, i * 40))
    mark('polelamp', (-2.7, 4.7, 1.6))
    frame((-2.99, 2.8, 1.75), 0.6, 0.45, 'art2', 90); mark('picture', (-2.95, 2.8, 1.75))
    table((1.6, 2.9, 0), 1.0, 0.7, 0.75, M_['wood'], M_['wood'], rot=0); mark('ktable', (1.6, 2.9, 0.8))
    plate((1.5, 2.95, 0.75)); mug((1.3, 2.8, 0.75))
    seat('c', (1.55, 3.55, 0), (1.55, 2.0), 'chair', M_['wood'], 'bleather', 'sit')
    radiator((-1.4, y1 - 0.12, 0))
    scatter_paper(0, 3, 2.5, 2, 25); rubble(-2.4, 1.2, 0.5, 0.5, 30, M_['plaster'], 0.05, heap=0.15)
    prop('cardboard_box_01', (2.6, 1.8, 0), 20)
    if not dark:
        bulb((0.3, 3.0, H), 0.5, 45, (1, 0.68, 0.38))
        table_lamp((1.95, 3.05, 0.75), k=12)
        light('POINT', (-1.2, 3.9, 0.8), 6, (0.5, 0.7, 1.0), size=0.2)
        rig((0.2, 3.3, 1.5), key=(0.6, -0.8, 1.0), k=15, r=25, rt=(3.0, 3.0, 0.5), rim=(-1.3, 1.4, 0.5))
    else:
        rig((0.2, 3.3, 1.5), key=(0.3, -2.8, 0.1), kcol=(1, .85, .6), k=40, r=30, rcol=(0.4, 0.55, 1), rim=(-1.3, 1.4, 0.5), fill=0, rt=(3.0, 1.7, 0.3))
    mark('a', (0.0, 3.3, 0), (0, 0)); mark('b', (-0.9, 3.6, 0), (0, 0)); mark('d', (0.8, 4.2, 0), (0.3, 1)); mark('window', (-1.4, y1, 1.6)); mark('floor', (0, 2.2, 0.05))
    return view((-0.5, -0.2, 1.5), (0.3, 5, 1.15), 84, (0.1, 3.2, 1.5), exposure=1.8 if not dark else 2.4)

@scene
def squat(): return {'squat': _squat(False)}
@scene
def squat_dark(): return {'squat_dark': _squat(True)}

@scene
def ruin():
    """Pris's kipple-choked apartment."""
    std(); M_ = decay()
    W, D, H, y0 = 6.0, 6.5, 2.7, -1.2; y1 = y0 + D
    wm = mat('rwall2', tex='peeling_painted_wall', scale=2.5, rough=0.95, grime=0.6, sat=0.6)
    R = room(W, D, H, mat('rfloor', tex='old_wood_floor', scale=2.5, rough=0.8, grime=0.6, sat=0.5), wm, M_['ceil'], y0, holes={'n': [(3.4, 5.2, 0.9, 2.3)]})
    window(R['n'], 3.5, 5.3, 0.9, 2.3, M_['wood'], cols=2, rows=2, glass=False)
    for i in range(3): box((2.0, 0.03, 0.14), (1.3, y1 - 0.05, 1.15 + i * 0.45), M_['wood'], 0.005, rot=(0, rng.uniform(-10, 10), 0))
    world(hdri='kloofendal_misty_morning_puresky', k=0.6, sat=0.5, tint=(1, 0.75, 0.55))
    skyline(0, 0, 80, 600, 60, -40, -20, 30, (-40, 60), k=1, kinds=(3, 3, 2)); fog((0.4, 0.28, 0.2), 0.005, 20)
    light('SUN', (10, 25, 10), 6, (1.0, 0.6, 0.35), (0, 2, 0), size=2)
    light('AREA', (1.3, y1 - 0.3, 1.6), 90, (1.0, 0.7, 0.5), (0, 0, 0.5), size=1.6, size_y=1.2)
    recolor('Sofa_01', sat=0.3, val=0.6); prop('Sofa_01', (-1.6, 4.75, 0), 8, 1.2)
    prop('Rockingchair_01', (2.4, 4.3, 0), -50)
    table((1.3, 2.7, 0), 1.1, 0.7, 0.75, M_['wood'], M_['wood'])
    bottle((1.4, 2.8, 0.75), (0.35, 0.4, 0.15)); tumbler((1.15, 2.55, 0.75), (0.8, 0.7, 0.3)); tumbler((1.6, 2.6, 0.75), (0.8, 0.7, 0.3))
    plate((1.05, 2.85, 0.75)); plate((1.6, 2.88, 0.75))
    for i in range(4): ball(0.04, (1.01 + (i % 2) * 0.08, 2.81 + (i // 2) * 0.08, 0.795), mat('peach', (0.9, 0.4, 0.15), 0.5, sss=0.3))
    box((0.1, 0.07, 0.05), (1.6, 2.88, 0.785), mat('tofu', (0.85, 0.82, 0.72), 0.6), 0.005); prop('CheeseBox_01', (1.35, 2.5, 0.75), 30, 0.6)
    mark('feast', (1.3, 2.7, 0.85))
    chair((2.2, 2.7, 0), -90, M_['wood'], 'bleather'); seat('c', (1.3, 3.35, 0), (1.3, 2.0), 'chair', M_['wood'], 'bleather', 'sit')
    for i, (x, y, r) in enumerate(((-1.9, 3.3, 30), (-2.4, 2.3, 80), (-0.6, 4.6, -10))): prop('vintage_suitcase', (x, y, 0), r, only=i)
    mark('cases', (-1.9, 3.3, 0.4))
    prop('wooden_crate_02', (0.0, 4.95, 0), 0, 0.9); tv((0.0, 4.95, 0.42), 0, s=0.7, body=M_['wood'], legs=False)
    kipple(-1.6, 1.6, 1.0, 0.7, 50); kipple(2.4, 1.6, 0.5, 0.5, 30); kipple(0, 4.3, 2, 0.4, 40, big=False)
    rubble(2.6, 3.5, 0.4, 0.6, 60, M_['plaster'], 0.07, heap=0.3); mark('kipple', (-1.6, 1.6, 0.2))
    poster((-2.99, 3.0, 1.6), 'p_emigrate', 90, 0.6, 4)
    frame((-1.6, y1 - 0.01, 1.8), 0.5, 0.6, 'art1').rotation_euler.y = 0.15
    bulb((1.1, 2.9, H), 0.6, 30, (1, 0.65, 0.35), 1)
    mark('a', (-0.4, 3.2, 0), (0, 0)); mark('b', (-1.3, 3.9, 0), (0, 0)); mark('d', (0.5, 4.1, 0), (0, 0)); mark('window', (1.3, y1, 1.6))
    rig((-0.4, 3.2, 1.55), key=(1.3, -0.6, 0.6), k=20, rim=(1.2, 1.5, 0.5), rcol=DUSK, r=40, rt=(3.0, 4.2, 0.5))
    return {'ruin': view((0.3, -0.2, 1.5), (-0.2, 5, 1.15), 84, (-0.4, 3.1, 1.5), exposure=1.5)}

@scene
def hall():
    std(); M_ = decay()
    W, L, H = 2.6, 22, 2.8
    wm = mat('hallw', tex='worn_plaster_wall', scale=2.5, rough=0.95, grime=0.7, sat=0.5)
    R = room(W, L, H, M_['carpet'], wm, M_['ceil'], -2, holes={'e': [(4, 5, 0, 2.1), (9, 10, 0, 2.1), (15, 16, 0, 2.1)], 'w': [(6.5, 7.5, 0, 2.1), (12, 13, 0, 2.1), (17, 18, 0, 2.1)], 'n': [(0.8, 1.8, 0.8, 2.2)]})
    for u in (4, 9, 15): door(R['e'], u, u + 1, 2.1, M_['wood'], M_['wood'], open_=-40 if u == 9 else 0)
    for u in (6.5, 12, 17): door(R['w'], u, u + 1, 2.1, M_['wood'], M_['wood'])
    slab(1.5, 4, 6.5, 8.5, -0.1, 0, M_['carpet'], 0); slab(4, 4.2, 6.4, 8.6, 0, 3, wm, 0); slab(1.5, 4.2, 6.4, 6.5, 0, 3, wm, 0); slab(1.5, 4.2, 8.5, 8.6, 0, 3, wm, 0); slab(1.5, 4.2, 6.4, 8.6, 2.8, 3, wm, 0)
    light('POINT', (2.8, 7.5, 1.2), 40, (0.5, 0.7, 1.0), size=0.3); lamp((1.4, 7.5, 1.2), (0.5, 0.7, 1), 0.8, 0.4, 1)
    mark('door', (1.3, 7.5, 1.2)); mark('door2', (-1.3, 5.0, 1.2))
    for s in (-1, 1):
        slab(s * 1.3 - 0.02, s * 1.3 + 0.02, -2, 20, 0, 0.12, M_['wood'], 0)
    for i, y in enumerate((1.5, 6, 11, 16)):
        on = i in (1, 3)
        box((0.4, 0.4, 0.06), (0, y, H - 0.03), glow('hl', (1, 0.75, 0.45), 6) if on else 'cream', 0.01)
        if on: light('POINT', (0, y, H - 0.2), 35, (1, 0.72, 0.42), size=0.15); lamp((0, y, H - 0.1), WARM, 0.6, 0.5, 1 if i == 1 else 0)
    world((0.3, 0.35, 0.45), 1.0); light('AREA', (0, 19.8, 1.5), 150, (0.6, 0.7, 1.0), (0, 0, 1), size=1, size_y=1.4)
    scatter_paper(0, 8, 1.1, 9, 120); rubble(1.0, 4.5, 0.25, 1.2, 40, M_['plaster'], 0.05); rubble(-1.0, 13, 0.3, 2, 50, M_['plaster'], 0.06, heap=0.2)
    prop('trashbag', (-0.95, 9, 0)); prop('cardboard_box_01', (0.95, 11.5, 0), 30); prop('wheelchair_01', (-0.8, 17, 0), 140)
    fog((0.03, 0.03, 0.035), 0.03, 4, maxf=0.6)
    mark('a', (0.2, 3.2, 0), (0, -1)); mark('b', (-0.4, 6.0, 0), (0, 0)); mark('c', (0.5, 10, 0), (0, 0)); mark('end', (0, 20, 1.5)); mark('floor', (0.3, 2.0, 0.05))
    rig((0.2, 3.2, 1.55), key=(-0.8, -1.5, 0.6), k=18, r=30, rim=(0.3, 2.5, 0.9), rcol=WARM, rt=(3.0, 3.6, 0.4))
    return {'hall': view((-0.2, -1.0, 1.6), (0.1, 10, 1.35), 76, (0.2, 3.1, 1.5), exposure=2.0)}

@scene
def stairwell():
    std(); M_ = decay()
    wm = mat('swall', tex='concrete_wall_008', scale=3, rough=0.95, grime=0.7)
    cm = mat('scon', tex='concrete_floor_worn_001', scale=2, rough=0.9, grime=0.5)
    slab(-3, 3, -3, 8, -0.3, 0, cm, 0); slab(-3, 3, -3, 8, 6.5, 6.8, cm, 0)
    wall((-3, -3), (-3, 8), 6.5, wm); wall((3, -3), (3, 8), 6.5, wm); wall((-3, 8), (3, 8), 6.5, wm, holes=[(3.6, 5.2, 3.6, 5.2)]); wall((-3, -3), (3, -3), 6.5, wm)
    stairs((1.6, 2.0, 0), 2.2, 14, 0.18, 0.28, cm, 0, 'steel')
    slab(-3, 3, 5.92, 8, 2.3, 2.52, cm)
    stairs((-1.6, 5.9, 2.52), 2.2, 12, 0.18, 0.28, cm, 180, 'steel')
    rod((-0.5, 5.92, 3.5), (0.5, 5.92, 3.5), 0.025, 'steel')
    g = group((-2.8, 0.5, 0), 90); door(g, 0, 1, 2.1, M_['wood'], M_['wood'])
    world((0.25, 0.32, 0.5), 1.5); light('AREA', (1.4, 7.8, 4.4), 400, (0.5, 0.65, 1.0), (0, 2, 0), size=1.5, size_y=1.5)
    bulb((-1.6, 6.8, 2.3), 0.3, 25, (1, 0.6, 0.3), 1)
    scatter_paper(0, 1, 2.5, 1.5, 60); rubble(-2.0, 5, 0.6, 1, 60, cm, 0.08, heap=0.3)
    for i in range(14): scatter_paper(1.6, 2.14 + i * 0.28, 0.9, 0.06, 2, (i + 1) * 0.18)
    fog((0.03, 0.035, 0.05), 0.04, 2, maxf=0.5)
    mark('a', (1.5, 3.54, 1.08), (0.5, -1)); mark('b', (-1.2, 3.0, 0), (0, -1)); mark('c', (1.2, 6.6, 2.52), (0, 0)); mark('step', (1.4, 2.7, 0.6)); mark('d', (-0.2, 2.2, 0), (0, -1))
    rig((1.0, 3.5, 2.4), key=(-1.5, -2.5, 0.2), k=40, r=60, rim=(0.5, 2.5, 1.5), rt=(3.0, 3.4, 0.3))
    return {'stairwell': view((-0.6, -2.4, 1.6), (0.6, 5, 2.0), 80, (0.8, 3.2, 2.2), exposure=1.8)}
