from common import *

# ------------------------------------------------------------------ animal row
def _street(goats=False):
    std()
    road = mat('road', tex='asphalt_02', scale=4, rough=0.3, val=0.6, coat=0.5)
    walk = mat('walk', tex='checkered_pavement_tiles', scale=3, rough=0.5, grime=0.4, val=0.7)
    slab(-60, 60, -20, 200, -0.2, 0, road, 0)
    world(hdri='kloppenheim_02_puresky', k=1.5, sat=0.6, tint=(0.9, 0.8, 0.9))
    skyline(0, 80, 60, 700, 70, 0, 50, 200, (-60, 60), k=6, val=0.6, ground=False)
    fog((0.07, 0.055, 0.07), 0.014, 8, sun=(0, 1, 0.1), sunk=1.5)
    brick = mat('brick', tex='brick_wall_006', scale=2.5, rough=0.9, grime=0.5); stone = mat('stone', tex='concrete_tile_facade', scale=3, rough=0.8, grime=0.4)
    straw = mat('straw', tex='withered_grass', scale=1, rough=1, tint=(1.3, 1.0, 0.6))
    signs = {'dog': ('s_happydog', 'n_animals', (1, .25, .35)), 'pets': (None, 'n_pets', (.5, 1, .5)), 'goats': (None, 'n_goats', (.25, .9, 1)),
             'bar': (None, 'n_bar', (1, .35, .8)), 'hotel': (None, 'n_hotel', (1, .5, .2)), 'live': (None, 'n_animals', (1, .25, .35))}
    order = {-1: ['bar', 'dog', 'goats', 'pets', 'hotel', 'live', 'bar'], 1: ['hotel', 'pets', 'live', 'bar', 'goats', 'hotel', 'pets']}
    for side in (-1, 1):
        slab(side * 4, side * 8, -20, 120, 0, 0.15, walk, 0.02)
        face = 90 if side < 0 else -90
        for i in range(7):
            y = -2 + i * 9; x = side * 8; sg, nn, col = signs[order[side][i]]
            g = group((x, y, 0.15), face)
            fm = brick if (i + side) % 2 else stone; hgt = rng.uniform(14, 30)
            tower(x + side * 4.2, y, 8, 9, 4.3, hgt, i % 3, 5, 0.8, cell=24)
            slab(-4.5, 4.5, -0.1, 0.3, 4.1, 5.2, fm, 0.02, parent=g)
            for s in (-1, 1): slab(s * 3.8, s * 4.5, 0, 0.5, 0, 4.2, fm, 0.01, parent=g)
            slab(-3.8, 3.8, 0, 0.5, 3.2, 4.2, fm, 0, parent=g); slab(-3.8, 3.8, 0, 0.4, 0, 0.5, 'darkwood', 0.01, parent=g)
            inner = mat(f'inner{i%3}', tex=['wooden_panels', 'long_white_tiles', 'red_brick'][i % 3], scale=1.5, rough=0.7, grime=0.5, val=0.6)
            slab(-3.8, 3.8, 4, 4.2, 0, 3.4, inner, 0, parent=g); slab(-3.8, 3.8, 0.3, 4, -0.1, 0.5, straw, 0, parent=g); slab(-3.8, 3.8, 0.3, 4, 3.2, 3.4, inner, 0, parent=g)
            for s in (-1, 1): slab(s * 3.8, s * 4.0, 0.3, 4, 0, 3.4, inner, 0, parent=g)
            hero = side < 0 and i == (2 if goats else 1)
            for u in ((-3.8, 3.8) if hero else (-3.8, -1.6, 1.6, 3.8)): slab(u - 0.04, u + 0.04, 0.1, 0.2, 0.5, 3.2, 'brass', 0, parent=g)
            if hero:
                # a lit backdrop so dark animals read against it
                slab(-3.7, 3.7, 3.9, 3.98, 0.5, 3.2, mat('backdropw', tex='painted_plaster_wall', scale=2, rough=0.8, dye=(0.32, 0.25, 0.18), grime=0.3), 0, parent=g)
                p = world_of(g, (0, 3.0, 3.1)); light('AREA', p, 70, (1, 0.8, 0.6), world_of(g, (0, 4, 1.2)), size=3, size_y=0.6)
            o = slab(-3.8, 3.8, 0.14, 0.15, 0.5, 3.2, pane(), 0, parent=g); o['nodepth'] = 1
            p = world_of(g, (0, 1.6, 3.0)); light('AREA', p, 160, (1, 0.75, 0.5), (p[0], p[1], 0), size=2)
            if i < 4:
                for k in (-2.6, 2.7): hay(world_of(g, (k, 3.4, 0.5)), 90 + rng.uniform(-20, 20))
                if not hero: cage(world_of(g, (2.7, 1.5, 0.5)), 1.1, 1.0, 0.9, 0, 'brass', 0.1)
                for k in range(5):
                    for zz in (1.5, 2.3):
                        if abs(-3 + k * 1.5) < 1: continue
                        cage(world_of(g, (-3 + k * 1.5, 3.6, zz)), 0.8, 0.6, 0.6, 0, 'brass', 0.1)
                for k in (-2, 0, 2):
                    q = world_of(g, (k, 1.5, 3.2)); pendant(q, 0.4, k=20, r=0.2)
                if not hero: fence(world_of(g, (-1.5, 3.0, 0))[:2], world_of(g, (1.5, 3.0, 0))[:2], 1.4)
                else: hay(world_of(g, (0.4, 3.5, 0.5)), 80); hay(world_of(g, (0.5, 3.5, 0.88)), 100)
            if sg: frame(world_of(g, (0, -0.05, 3.72)), 5.6, 1.15, sg, face, 'brass', 0.06, emit=1.2)
            else:
                neon(world_of(g, (0, -0.15, 3.75)), 3.6, nn, face, 8, col, 250 if i < 5 else 0)
                box((7.6, 1.3, 0.05), (0, -0.65, 3.15), mat(f'aw{i%2}', [(0.3, 0.05, 0.05), (0.05, 0.18, 0.14)][i % 2], 0.8, sheen=0.5), 0.01, rot=(15, 0, 0), parent=g)
            if i % 2 == 1 or sg: neon(world_of(g, (4.15, -1.3, 6.6)), 2.2, nn, 0, 8, col, 150 if i < 4 else 0)
    if goats:
        mark('shopgoat', (-9.5, 17.0, 0.65), (-7.2, 13.5)); mark('shop2', (-9.2, 14.3, 0.65), (-6, 12.5)); mark('ostrich', (-9.8, 25, 0.65), (-5, 20))
    else:
        mark('ostrich', (-9.9, 6.6, 0.65), (-6.5, 3.5)); mark('shopgoat', (-9.5, 9.2, 0.65), (-7.0, 6.0)); mark('shop2', (-9.8, 16, 0.65), (5, 12)); mark('shop3', (9.8, 25, 0.65), (5, 20))
    box((0.03, 0.45, 0.32), (-8.05, 4.6, 1.0), 'paperw', 0); mark('price', (-8.0, 4.6, 1.0)); mark('sign', (-7.9, 7, 3.9))
    for i in range(5):
        for side in (-1, 1):
            y = 11.5 + i * 18 - (side > 0) * 9; x = side * 4.4
            if goats and i == 0 and side < 0: continue
            rod((x, y, 0), (x, y, 5), 0.07, 'black'); rod((x, y, 5), (x - side * 1.2, y, 5.2), 0.05, 'black')
            box((0.6, 0.3, 0.1), (x - side * 1.3, y, 5.15), glow('sl', (1, 0.7, 0.4), 15)); lamp((x - side * 1.3, y, 5.1), WARM, 1.5, 0.5)
            if i < 3: light('SPOT', (x - side * 1.3, y, 5.0), 2500, (1, 0.65, 0.35), (x - side * 1.5, y, 0), 0.2, cone=120, blend=0.8)
    hovercar((2.6, 13, 0.1), 180, (0.1, 0.2, 0.25)); hovercar((-2.4, 32, 0.1), 0, (0.4, 0.35, 0.25))
    hovercar((1, 48, 10), 170, (0.3, 0.1, 0.1), tilt=(0, 8)); hovercar((-3, 75, 17), 10, (0.2, 0.2, 0.2))
    prop('trashbag', (-7.5, 11.6, 0.15)); prop('cardboard_box_01', (-7.6, 12.3, 0.15), 20)
    poster((-7.98, 11.5, 1.9), 'p_emigrate', 90, 0.55); mark('poster', (-7.95, 11.5, 1.9))
    neon((-22, 110, 26), 30, 'n_emigrate', 15, 8)
    if goats:
        mark('a', (-6.6, 15.0, 0.15), (-3.5, 11.5)); mark('b', (-6.4, 18.8, 0.15), (-4, 12))
        rig((-6.3, 14.6, 1.75), key=(-2.2, 0.3, 0.8), k=0, r=0, fill=0, rim=(2, 1.5, 2), rcol=(1, .45, .55), rt=(3.0, 2.6, 0.6))
        return {'street2': view((-3.0, 11.2, 1.65), (-8.4, 18.0, 2.1), 78, (-6.2, 14.6, 1.7), exposure=1.4, far=500)}
    mark('a', (-5.4, 5.6, 0.15), (-2.5, 1.5)); mark('b', (-6.4, 9.8, 0.15), (-4, 3)); mark('c', (5.5, 14, 0.15), (5, 0)); mark('d', (-5.5, 22, 0.15), (-5, 40))
    rig((-5.4, 5.6, 1.75), key=(-2.2, 0.3, 0.8), k=0, r=0, fill=0, rim=(2, 1.5, 2), rcol=(1, .45, .55), rt=(3.0, 2.6, 0.6))
    return {'street': view((-2.2, 1.0, 1.65), (-6.0, 12, 2.3), 80, (-5.3, 5.6, 1.7), exposure=1.4, far=500)}

@scene
def street(): return _street()
@scene
def street2(): return _street(True)

# ------------------------------------------------------------------ Hall of Justice
@scene
def office():
    std()
    W, D, H, y0 = 6.4, 6.5, 3.0, -1.0; y1 = y0 + D
    R = room(W, D, H, mat('ofloor', tex='old_wood_floor', scale=2.5, rough=0.45, sat=0.6, val=0.7), mat('owall', tex='painted_plaster_wall', scale=2.5, rough=0.8, tint=(0.55, 0.62, 0.55)), ceilm(), y0,
             holes={'n': [(1.0, 2.8, 1.0, 2.6), (3.6, 5.4, 1.0, 2.6)]})
    for u in (1.1, 3.7):
        window(R['n'], u, u + 1.8, 1.0, 2.6, 'darkwood', cols=2); blinds(R['n'], u, u + 1.8, 1.3, 2.58, mat('blind', (0.6, 0.58, 0.5), 0.5), n=20, ang=28)
    for a in ((-3.2, 3.2, y1 - 0.02, y1), (-3.2, -3.18, y0, y1), (3.18, 3.2, y0, y1)): slab(*a, 0, 0.95, 'darkwood', 0)
    outside(False, 1.0, 100, -60, 60)
    light('SUN', (-14, 25, 12), 7, (1.0, 0.8, 0.58), (0, 2, 0), size=1.5)
    light('AREA', (0, y1 - 0.4, 1.8), 120, (1, 0.85, 0.7), (0, 0, 1), size=4, size_y=1.5)
    desk((0, 3.6, 0), 0, 1.9, 0.9)
    papers((-0.5, 3.5, 0.76), 8); papers((0.55, 3.75, 0.76), 5, 'doc2'); prop('clipboard', (0.1, 3.8, 0.766), 170)
    vidphone((0.65, 3.4, 0.76), 200); ashtray((-0.15, 3.35, 0.766)); mug((0.3, 3.4, 0.766))
    prop('desk_lamp_arm_01', (-0.75, 3.85, 0.76), 30, 0.7); light('POINT', (-0.6, 3.7, 1.2), 15, WARM, size=0.1)
    box((0.3, 0.06, 0.07), (0.0, 3.2, 0.795), 'darkwood', 0.005); quad(0.28, 0.065, (0, 3.168, 0.795), mat('np', img='s_bryant'))
    mark('notes', (-0.5, 3.5, 0.82)); mark('specs', (0.55, 3.75, 0.82))
    seat('a', (0, 4.4, 0), (0, 0), 'chair', 'darkwood', 'bleather', 'sit')
    for i in range(4): cabinet_files((-2.85, 2.6 + i * 0.48, 0), 90)
    cabinet_files((2.85, 4.9, 0), -90)
    frame((3.19, 3.2, 1.7), 1.5, 1.0, 'cork', -90, 'oak'); mark('board', (3.15, 3.2, 1.7))
    frame((-3.19, 3.3, 2.05), 0.9, 0.9, 'map', 90, 'oak'); mark('map', (-3.15, 3.3, 2.05))
    prop('wall_clock', (0, y1 - 0.03, 2.2), 0, 1.3)
    poster((3.19, 1.8, 1.7), 'p_emigrate', -90, 0.5)
    # air filter unit
    box((0.5, 0.4, 0.7), (2.8, 4.2, 0.35), mat('filt', (0.6, 0.6, 0.55), 0.4, 0.4), 0.02)
    for i in range(8): box((0.01, 0.3, 0.02), (2.545, 4.2, 0.2 + i * 0.05), 'black', 0)
    mark('filter', (2.55, 4.2, 0.5))
    prop('ceiling_fan', (0, 3.2, H - 0.5), 20, 0.9)
    fluor((0, 1.5, H), 30, (1, 0.92, 0.8))
    chair((-1.5, 2.6, 0), 150, 'darkwood', 'leather')
    radiator((-1.3, y1 - 0.12, 0)); radiator((1.3, y1 - 0.12, 0))
    mark('b', (1.5, 2.9, 0), (0.3, 0)); mark('c', (-1.6, 3.8, 0), (0.3, 0)); mark('window', (1.3, y1, 1.8))
    rig((0, 4.2, 1.35), key=(-1.3, -1.4, 0.8), k=25, r=40, rcol=(1, .8, .6), rim=(1.2, 1.0, 0.8), rt=(3.0, 3.5, 0.5))
    return {'office': view((0.5, 0.2, 1.45), (0, 4.5, 1.2), 78, (0, 4.1, 1.35), exposure=1.1)}

# ------------------------------------------------------------------ Rosen Association
@scene
def menagerie():
    std()
    slab(-14, 14, -6, 16, -0.5, 0, mat('mfloor', tex='terrazzo_tiles', scale=3, rough=0.35, val=0.8), 0)
    conc = mat('mconc', tex='wood_textured_concrete', scale=3, rough=0.8)
    slab(-14, 14, 16, 16.4, 0, 1.0, conc)
    o = slab(-14, 14, 16.1, 16.15, 1.0, 2.2, pane(), 0); o['nodepth'] = 1
    outside(False, 0.8, 150, -150, 60, dens=0.0022)
    light('SUN', (-25, -12, 25), 4, (1.0, 0.85, 0.7), (0, 0, 0), size=3)
    # needle
    for a in range(3):
        t = a * 2.094 + 0.5; rod((90 + 14 * math.cos(t), 420 + 14 * math.sin(t), -150), (90 + 3 * math.cos(t), 420 + 3 * math.sin(t), -20), 2.2, 'white', 8); rod((90 + 3 * math.cos(t), 420 + 3 * math.sin(t), -20), (90 + 8 * math.cos(t), 420 + 8 * math.sin(t), 20), 2, 'white', 8)
    lathe([(0.1, 16), (22, 22), (26, 26), (16, 32), (2, 36), (0.4, 60)], (90, 420, 0), 'white', 40)
    # entrance pavilion
    slab(-14, -7, 4, 14, 0, 5, conc, 0.02); slab(-7.02, -6.98, 7, 10, 0, 2.8, 'blackgloss', 0)
    frame((-6.97, 8.5, 3.8), 4.4, 1.1, 's_rosen', 90, 'brass', 0.05, emit=0.8); mark('lift', (-6.9, 8.5, 1.4))
    grass = mat('mgrass', tex='sparse_grass', scale=1.5, rough=1, dye=(0.07, 0.13, 0.035), bump=1.5)
    stonew = mat('mstone', tex='marble_01', scale=2, rough=0.3, val=0.8)
    # raised habitats behind glass, so the animals stand near eye level
    def habitat(x, y, w, d, h=0.6):
        x0, x1, y0, y1 = x - w / 2, x + w / 2, y - d / 2, y + d / 2
        slab(x0, x1, y0, y1, 0, h, stonew, 0.02); slab(x0 + 0.08, x1 - 0.08, y0 + 0.08, y1 - 0.08, h, h + 0.04, grass, 0)
        slab(x0 - 0.02, x1 + 0.02, y0 - 0.02, y1 + 0.02, h - 0.06, h - 0.02, 'brass', 0.005)
        for (a, b, c, e) in ((x0, x1, y1 - 0.015, y1), (x0, x0 + 0.015, y0, y1), (x1 - 0.015, x1, y0, y1)):
            box((max(b - a, 0.03), max(e - c, 0.03), 0.03), ((a + b) / 2, (c + e) / 2, h + 0.8), 'brass', 0.005)
            n = int(max(b - a, e - c) / 0.15)
            for i in range(1, n): box((0.012, 0.012, 0.8), (a + (b - a) * i / n, c + (e - c) * i / n, h + 0.4), 'brass', 0)['nodepth'] = 1
        for cx in (x0, x1):
            for cy in (y0, y1): box((0.04, 0.04, 0.8), (cx, cy, h + 0.4), 'brass', 0.005); ball(0.035, (cx, cy, h + 0.82), 'brass', seg=12)
        weeds(x, y + d * 0.2, w / 2 - 0.2, d / 2 - 0.5, 50, h + 0.04, 0.14, col=(0.12, 0.2, 0.06))
        return h + 0.04
    z = habitat(-2.9, 5.8, 2.4, 1.8)
    prop('boulder_01', (-3.6, 6.3, z - 0.05), 30, h=0.55); prop('potted_plant_02', (-2.2, 6.3, z - 0.3), 40, h=1.0); prop('namaqualand_stones_01', (-3.6, 5.4, z), 0, h=0.12)
    mark('raccoon', (-2.8, 5.5, z), (-1.2, 2.0))
    z = habitat(3.5, 5.8, 2.6, 2.0)
    prop('dead_tree_trunk', (3.9, 6.4, z - 0.05), 10, h=0.35); prop('potted_plant_02', (2.7, 6.4, z - 0.3), 120, h=1.0); prop('rock_09', (4.4, 5.4, z), 0, h=0.2)
    mark('pen2', (3.5, 5.5, z), (0.8, 3.8))
    z = habitat(-2.6, 11.5, 3.4, 2.4)
    prop('potted_plant_02', (-3.6, 12.2, z - 0.3), 0, h=1.1); prop('boulder_01', (-1.7, 12.2, z - 0.05), 100, h=0.5)
    mark('pen3', (-2.6, 11.0, z), (0, 6))
    # owl aviary
    ox, oy = 1.7, 8.6
    cyl(1.3, 0.5, (ox, oy, 0.25), stonew, 48, bevel=0.02); cyl(1.32, 0.04, (ox, oy, 0.46), 'brass', 48); cyl(1.18, 0.04, (ox, oy, 0.51), grass, 48)
    for i in range(36):
        a = i / 36 * 6.2832; o = rod((ox + 1.2 * math.cos(a), oy + 1.2 * math.sin(a), 0.5), (ox + 1.2 * math.cos(a), oy + 1.2 * math.sin(a), 2.8), 0.007, 'brass', 6); o['nodepth'] = 1
        if i % 2 == 0: o = tube([(ox + 1.2 * math.cos(a), oy + 1.2 * math.sin(a), 2.8), (ox + 0.9 * math.cos(a), oy + 0.9 * math.sin(a), 3.5), (ox, oy, 3.9)], 0.01, 'brass'); o['nodepth'] = 1
    for z in (0.55, 2.8): lathe([(1.19, z - 0.02), (1.215, z - 0.02), (1.215, z + 0.02), (1.19, z + 0.02), (1.19, z - 0.02)], (ox, oy, 0), 'brass', 48)
    ball(0.08, (ox, oy, 3.95), 'brass')
    bark = mat('bark', tex='weathered_planks', scale=0.6, rough=0.9, dye=(0.12, 0.09, 0.07))
    dead_tree((ox + 0.3, oy + 0.5, 0.5), 2.8, bark, seed=4)
    tube([(ox + 0.3, oy + 0.5, 1.3), (ox + 0.1, oy + 0.1, 1.5), (ox - 0.1, oy - 0.2, 1.62)], 0.045, bark); rod((ox - 0.6, oy - 0.2, 1.62), (ox + 0.4, oy - 0.2, 1.62), 0.04, bark)
    prop('namaqualand_stones_01', (ox - 0.5, oy + 0.2, 0.53), 0, h=0.15)
    mark('owl', (ox - 0.1, oy - 0.2, 1.65), (0.5, 3))
    for x, y in ((-5.6, 4.5), (-5.6, 12.5), (5.5, 14.5), (7.5, 8)): prop('planter_box_02', (x, y, 0), 90, 1.3); prop('potted_plant_02', (x, y, 0.3), x * 20, h=1.3)
    # landing pad
    lathe([(3.0, 0.005), (3.2, 0.005), (3.2, 0.01), (3.0, 0.01)], (9.5, 2, 0), mat('padm', (0.8, 0.6, 0.1), 0.6), 64)
    hovercar((9.5, 3, 0.05), -60, (0.05, 0.06, 0.08), police=True, lights=False); mark('car', (9.5, 3, 1))
    mark('a', (-0.4, 4.2, 0), (-0.3, 0)); mark('b', (-5.2, 8.4, 0), (0, 3)); mark('c', (4.6, 9.5, 0), (0, 4)); mark('d', (-1.2, 5.5, 0), (0, 0))
    rig((-0.5, 4.4, 1.6), key=(-1.5, -1.5, 1.5), k=0, r=0, fill=0, kcol=(1, .92, .85), rim=(1.5, 2, 1.2), rcol=(1, .85, .7), rt=(3.0, 4.2, 1.2))
    return {'menagerie': view((0.2, 0.4, 1.75), (0.5, 10, 1.5), 76, (-0.5, 4.4, 1.6), far=800, exposure=0.6)}

@scene
def rosen():
    std()
    W, D, H, y0 = 7, 7, 3.2, -1.0; y1 = y0 + D
    carpet = mat('carpet', tex='dirty_carpet', scale=1.5, rough=1, sat=0.3, val=0.9)
    wallm = mat('rwall', tex='white_plaster_02', scale=2.5, rough=0.8, tint=(0.8, 0.76, 0.7))
    R = room(W, D, H, carpet, wallm, ceilm((0.5, 0.48, 0.45)), y0, holes={'n': [(0.4, 6.6, 0.15, 3.0)]})
    window(R['n'], 0.5, 6.7, 0.15, 3.0, 'black', cols=5, fw=0.06)
    blinds(R['n'], 0.55, 6.65, 2.3, 2.97, mat('blind', (0.5, 0.48, 0.44), 0.5), n=12, ang=40)
    for i in range(44): box((0.06, 0.05, H), (-3.47, y0 + 0.1 + i * 0.16, H / 2), 'walnut', 0.005)
    slab(3.44, 3.5, y0, y1, 0, H, mat('rpanel', tex='wood_textured_concrete', scale=2.5, rough=0.8))
    outside(False, 0.9, 120, -150, 50, dens=0.0035, sun=(0.5, 1, 0.2))
    light('SUN', (25, 50, 14), 6, DUSK, (0, 0, 0), size=1.5)
    light('AREA', (0, y1 - 0.3, 1.6), 200, (1.0, 0.72, 0.5), (0, 0, 1), size=5, size_y=2.4)
    vel = cloth('vel', (0.06, 0.16, 0.15), 'velour_velvet', 0.6, 0.9, 1)
    sofa((-1.6, 5.1, 0), 15, vel, 2.3)
    rug((0, 3.6, 0), 3.8, 2.8, 'rug3')
    table((-1.5, 3.9, 0), 1.2, 0.6, 0.4, 'rosewood', 'brass', rot=15)
    flat((-1.3, 3.9, 0.4), 0.21, 0.28, 'sidney2', 25, 0.012); mark('sidney', (-1.3, 3.9, 0.45))
    flat((-1.8, 3.85, 0.4), 0.21, 0.28, 'mag1', 5, 0.01); ashtray((-1.55, 4.05, 0.4))
    # interview table
    table((0.5, 3.0, 0), 0.9, 0.9, 0.72, 'rosewood', 'brass', round_=True)
    seat('a', (0.5, 3.75, 0), (0.4, 0), 'chair', 'rosewood', 'bleather', 'chair')
    tumbler((0.75, 3.1, 0.72), (0.8, 0.9, 1.0))
    prop('mid_century_lounge_chair', (2.3, 4.6, 0), -40)
    st = prop('side_table_tall_01', (1.6, 5.4, 0)); prop('ceramic_vase_01', (1.6, 5.4, st['size'][2]))
    st = prop('side_table_01', (-3.0, 4.6, 0)); table_lamp((-3.0, 4.6, st['size'][2]), k=30)
    prop('potted_plant_02', (3.0, 5.5, 0), 30, 1.7)
    frame((3.43, 3.0, 1.7), 1.8, 1.02, 'munch_sun', -90, 'black', 0.03)
    prop('modern_wooden_cabinet', (3.15, 3.0, 0), -90); prop('marble_bust_01', (3.15, 2.4, 0.68), -70)
    prop('security_camera_01', (-3.2, 5.7, 2.85), 40); mark('camera', (-3.15, 5.6, 3.0))
    ball(0.015, (-3.05, 5.5, 2.95), glow('rec', (1, 0, 0), 20)); lamp((-3.05, 5.5, 2.95), (1, 0.1, 0.1), 0.08, 1, 1)
    frame((-3.42, 3.0, 1.8), 2.0, 0.5, 's_rosen', 90, 'black', 0.02, emit=0.8)
    for x in (-1.5, 0.5, 2.3):
        for y in (2.2, 4.2):
            cyl(0.07, 0.02, (x, y, H - 0.01), glow('down', WARM, 10)); light('SPOT', (x, y, H - 0.05), 80, WARM, (x, y, 0), 0.05, cone=60, blend=0.8)
    mark('b', (1.7, 3.4, 0), (0.3, 0)); mark('c', (-0.6, 3.3, 0), (0.3, 0)); mark('window', (0, y1, 1.6))
    rig((0.5, 3.75, 1.3), key=(-1.4, -1.3, 0.8), k=25, kcol=(1, .85, .72), rim=(1.3, 1.4, 0.7), rcol=DUSK, r=50, rt=(3.0, 4.0, 0.5))
    return {'rosen': view((0.2, 0.0, 1.4), (0.4, 4, 1.2), 80, (0.5, 3.6, 1.3), exposure=1.2)}

# ------------------------------------------------------------------ Van Ness Pet Hospital
@scene
def vet():
    std()
    W, D, H, y0 = 6.4, 6.5, 3.0, -1.0; y1 = y0 + D
    R = room(W, D, H, mat('vfloor', tex='garage_floor', scale=3, rough=0.5, grime=0.4), mat('vwall', tex='grey_plaster', scale=2.5, rough=0.9, tint=(0.7, 0.8, 0.75), grime=0.5), ceilm((0.4, 0.4, 0.38)), y0, holes={'n': [(0.5, 2.5, 1.6, 2.6)]})
    window(R['n'], 0.6, 2.6, 1.6, 2.6, 'steel', cols=4, rows=2)
    slab(-3.2, 3.2, y1 - 0.02, y1, 0, 1.4, mat('vtile', tex='long_white_tiles', scale=1.2, rough=0.3, grime=0.5), 0)
    world(hdri='overcast_soil_puresky', k=1.5, sat=0.3); light('AREA', (-1.7, y1 - 0.3, 2.1), 150, (0.8, 0.9, 1.0), (-1, 0, 0.5), size=2, size_y=1)
    # Sloat's desk
    prop('metal_office_desk', (-1.5, 3.9, 0), 180)
    papers((-2.0, 4.1, 0.79), 8); vidphone((-0.85, 3.85, 0.79), 20)
    box((0.7, 0.46, 0.02), (-1.75, 3.75, 0.8), 'steel', 0.008, rot=(0, 0, 8)); cushion((0.62, 0.4, 0.04), (-1.75, 3.75, 0.825), cloth('towel', (0.35, 0.45, 0.5)), rot=(0, 0, 8), puff=0.15)
    mark('carrier', (-1.75, 3.75, 0.84), (-0.5, 3.4))
    cage((-2.6, 3.3, 0), 0.5, 0.34, 0.34, 20, mat('carrier', (0.5, 0.55, 0.55), 0.3), 0.07)
    prop('desk_lamp_arm_01', (-2.3, 4.1, 0.79), 20, 0.7); light('POINT', (-2.1, 3.9, 1.25), 20, WARM, size=0.1)
    chair((-1.9, 4.95, 0), 20, 'steel', 'bleather'); mark('c', (-1.25, 4.7, 0), (-0.6, 0))
    # workbench
    bench = mat('bench', tex='weathered_planks', scale=1.5, rough=0.7)
    slab(0.6, 3.2, y1 - 0.8, y1, 0.86, 0.92, bench); 
    for x in (0.7, 3.1):
        for y in (y1 - 0.7, y1 - 0.1): box((0.06, 0.06, 0.86), (x, y, 0.43), 'steel')
    slab(0.6, 3.2, y1 - 0.03, y1, 1.1, 2.3, mat('peg', tex='plywood', scale=1.5, rough=0.8, val=0.6), 0)
    for i in range(14):
        x = 0.8 + i * 0.17; z = 1.5 + (i % 3) * 0.25; box((0.03, 0.03, rng.uniform(0.15, 0.3)), (x, y1 - 0.05, z), rng.choice(['steel', 'black', mat('red', (0.5, 0.05, 0.03), 0.4)]), 0.005)
    prop('retro_multimeter', (1.0, y1 - 0.3, 0.92), 10); prop('circuit_board', (1.7, y1 - 0.45, 0.92), 15); prop('metal_tool_chest', (2.85, y1 - 0.55, 0.92), -20, 0.6)
    prop('industrial_microscope', (1.35, y1 - 0.3, 0.92), 30)
    mark('bench', (1.8, y1 - 0.5, 1.1))
    # animal chassis on the bench: a half-built mechanical frame
    g = group((2.1, y1 - 0.55, 0.92), 70)
    rod((0, -0.15, 0.2), (0, 0.15, 0.2), 0.015, 'chrome', parent=g)
    for i in range(6): lathe([(0.07, 0), (0.075, 0.005), (0.07, 0.01)], (0, -0.1 + i * 0.04, 0.17), 'steel', 16, (90, 0, 0), parent=g)
    for sx in (-1, 1):
        for y in (-0.12, 0.12): rod((sx * 0.05, y, 0.18), (sx * 0.06, y, 0), 0.01, 'chrome', parent=g)
    ball(0.06, (0, -0.22, 0.27), 'steel', parent=g); ball(0.012, (0.03, -0.27, 0.28), glow('eyed', (0.2, 1, 0.4), 10), parent=g)
    shelf((2.9, 3.2, 0), -90, 1.0, 1.9, 0.5, 'steel', 3, 0)
    for z in (0.12, 0.72, 1.32):
        for k in range(2): box((0.4, 0.36, rng.uniform(0.2, 0.4)), (2.85, 3.0 + k * 0.42, z + 0.2), rng.choice([mat('cb', (0.4, 0.28, 0.16), 0.9, grime=0.4), mat('pc', (0.1, 0.2, 0.35), 0.5), 'steel']), 0.01)
    for i in range(3):
        for j in range(2): cage((-2.8, 2.0 + j * 0.75, i * 0.62), 0.6, 0.7, 0.6, 0, 'steel', 0.08)
    mark('cages', (-2.5, 2.4, 1.0))
    frame((1.9, y1 - 0.01, 2.62), 2.2, 0.55, 's_vanness', 0, 'steel', 0.03); mark('sign', (1.9, y1, 2.6))
    prop('tool_cart', (1.9, 3.6, 0), -20, 0.9); prop('metal_stool_01', (1.2, 4.2, 0), 0, 0.8)
    fluor((-1.2, 3.5, H), 35, (0.85, 1.0, 0.95)); fluor((1.6, 4.2, H), 35, (0.85, 1.0, 0.95), flicker=1)
    cabinet_files((-2.85, 5.0, 0), 90)
    mark('a', (0.3, 3.3, 0), (0.2, 0)); mark('b', (1.2, 2.7, 0), (0.2, 0))
    rig((0.3, 3.3, 1.55), key=(-1.2, -1.2, 1.2), kcol=(0.9, 1, 0.95), k=20, r=30, rcol=WARM, rt=(3.0, 2.5, 0.5))
    return {'vet': view((0.3, 0.0, 1.55), (0, 5, 1.25), 82, (0.3, 3.2, 1.55), exposure=1.0)}

# ------------------------------------------------------------------ Tenderloin roof
@scene
def tenderloin():
    std()
    tar = mat('tar', tex='worn_asphalt', scale=3, rough=0.8, grime=0.6, val=0.8)
    slab(-10, 10, -6, 12, -0.5, 0, tar, 0)
    par = mat('tpar', tex='brick_wall_006', scale=2, rough=0.9, grime=0.6, sat=0.6)
    slab(-10, 10, 12, 12.3, 0, 1.0, par); slab(-10.3, -10, -6, 12, 0, 1.0, par)
    rust = mat('rust', tex='rusty_metal_02', scale=1.5, rough=0.7, metal=0.5)
    for i, (x, y) in enumerate(((-4, 6), (-4.2, 8.5), (-1.5, 10), (1.5, 10.3))):
        cage((x, y, 0), 2, 1.8, 1.3 if i != 1 else 0.9, rng.uniform(-8, 8), rust, 0.2)
    mark('coop', (-4, 6, 0.06), (-1, 3))
    slab(4.5, 8, 7, 11, 0, 3, par); box((1.2, 0.06, 2.2), (6.2, 6.98, 1.1), rust); mark('lift', (6.2, 6.9, 1.2))
    prop('exterior_aircon_unit', (2.5, 11.5, 0), 0, only=1); prop('old_tyre', (-2, 7.5, 0.08), 0, tilt=(90, 0, 0)); prop('barrel_03', (4, 10.5, 0))
    kipple(-2.5, 5, 1.5, 1, 40); rubble(0, 9, 3, 1, 80, par, 0.08)
    for x in (-8, -6): rod((x, 11, 0), (x, 11, 6), 0.1, rust)
    quad(2.4, 3.4, (-7, 10.9, 4.6), mat('bb', img='p_mountibank', rough=0.8)); box((2.6, 0.1, 3.6), (-7, 10.97, 4.6), rust); mark('billboard', (-7, 10.8, 4.6))
    hovercar((3.6, 4.2, 0.05), -50, (0.05, 0.06, 0.08), police=True); mark('car', (3.6, 4.2, 1.0))
    hovercar((-0.5, 16, 5), 60, (0.7, 0.5, 0.05), tilt=(5, -10))
    outside(False, 0.9, 70, -40, 90, (-90, 90), 120, dens=0.007)
    light('SUN', (20, 30, 30), 3, (1, 0.85, 0.7), (0, 0, 0), size=8)
    mark('a', (0.6, 4.0, 0), (0, 0)); mark('pad', (-1.5, 8.5, 0))
    rig((0.6, 4, 1.6), k=0, r=0, fill=0, kcol=(1, .9, .8), rcol=(1, .85, .7), rt=(3.0, 3.0, 1.2))
    return {'tenderloin': view((-0.3, 0.0, 1.65), (0.5, 10, 1.5), 80, (0.6, 4, 1.6), far=600)}

# ------------------------------------------------------------------ hovercar cabin
def _pad(w, d, h, loc, m, rot=(0, 0, 0), parent=None, r=0.4):
    """A soft rounded block."""
    secs = []
    for t, k in ((-0.5, 0.7), (-0.46, 0.9), (-0.3, 0.99), (0, 1.0), (0.3, 0.99), (0.46, 0.9), (0.5, 0.7)):
        secs.append([(x * k, y * k, t * h) for x, y in rrect(w, d, min(w, d) * r, 4)])
    return loft(secs, m, loc, rot, 2, parent)

def _bucket(x, y, m, ins, belt=None):
    g = group((x, y, 0))
    box((0.46, 0.46, 0.24), (0, 0.02, 0.22), 'black', 0.03, parent=g)
    _pad(0.6, 0.6, 0.14, (0, 0, 0.39), m, parent=g, r=0.2)
    for i in range(5): _pad(0.075, 0.5, 0.05, (-0.16 + i * 0.08, -0.02, 0.455), ins, parent=g)
    for s in (-1, 1): _pad(0.13, 0.58, 0.16, (s * 0.26, 0, 0.46), m, rot=(0, -s * 12, 0), parent=g)
    b = group((0, 0.3, 0.42), (-13, 0, 0), parent=g)
    _pad(0.6, 0.8, 0.14, (0, 0, 0.4), m, rot=(90, 0, 0), parent=b, r=0.22)
    for i in range(5): _pad(0.075, 0.62, 0.05, (-0.16 + i * 0.08, -0.065, 0.38), ins, rot=(90, 0, 0), parent=b)
    for s in (-1, 1):
        _pad(0.13, 0.66, 0.2, (s * 0.265, -0.06, 0.36), m, rot=(90, 0, -s * 14), parent=b)
        rod((s * 0.08, 0, 0.78), (s * 0.08, 0, 0.88), 0.008, 'chrome', parent=b)
    _pad(0.3, 0.2, 0.12, (0, -0.01, 0.95), m, rot=(90, 0, 0), parent=b, r=0.35)
    _pad(0.2, 0.12, 0.03, (0, -0.07, 0.95), ins, rot=(90, 0, 0), parent=b, r=0.35)
    if belt: box((0.05, 0.008, 0.8), (belt * 0.2, -0.17, 0.42), mat('belt', (0.05, 0.05, 0.05), 0.8), 0.002, rot=(0, belt * 8, 0), parent=b); box((0.06, 0.015, 0.07), (belt * 0.17, -0.18, 0.3), 'chrome', 0.004, parent=b)

def _car(night):
    """Cabin seen from the dash, looking back across the passenger seat."""
    std()
    trim = mat('trim', tex='fabric_leather_02', scale=0.35, rough=0.55, dye=(0.07, 0.06, 0.055))
    seatm = mat('seatm', tex='brown_leather', scale=0.4, rough=0.5, dye=(0.16, 0.075, 0.04), grime=0.25)
    ins = mat('ins', tex='poly_wool_herringbone', scale=0.25, rough=0.9, dye=(0.13, 0.085, 0.055), sheen=0.3)
    dash = mat('dash', tex='fabric_leather_02', scale=0.3, rough=0.6, dye=(0.035, 0.035, 0.038))
    liner = mat('liner', tex='rough_linen', scale=0.3, rough=0.95, dye=(0.11, 0.1, 0.09), sheen=0.3, bump=0.3)
    carpet = mat('ccarp', tex='dirty_carpet', scale=1, rough=1, dye=(0.05, 0.045, 0.04))
    Wd = 1.12
    # half-width of the shell at height z, leaning inward above the beltline
    def hw(z, y=1.0):
        t = max(0, (z - 0.92) / 0.75); taper = 1 - 0.12 * max(0, (y - 1.9) / 1.2) ** 2
        return (Wd - 0.3 * t ** 1.6) * taper
    def roofz(y): return 1.72 - 0.25 * max(0, (y - 1.8) / 1.3) ** 2
    slab(-Wd, Wd, -2, 3.2, 0, 0.1, carpet, 0)
    ys = [-1.5 + i * 0.25 for i in range(19)]
    # lower tub
    for s in (-1, 1):
        secs = []
        for y in ys:
            w = hw(0.5, y)
            secs.append([(s * (w - 0.06), y, 0.1), (s * (w - 0.02), y, 0.5), (s * w, y, 0.9), (s * (w + 0.03), y, 0.95), (s * (w + 0.15), y, 0.95), (s * (w + 0.15), y, 0.1)])
        loft(secs, trim, sub=1)
        tube([(s * (hw(0.95, y) + 0.01), y, 0.955) for y in ys], 0.012, 'chrome')
        # door card
        _pad(1.3, 0.34, 0.04, (s * (Wd - 0.02), 1.15, 0.68), ins, rot=(90, 0, 90), r=0.2)
        _pad(0.12, 0.7, 0.08, (s * (Wd - 0.08), 1.25, 0.66), seatm, r=0.4)
        box((0.02, 1.5, 0.05), (s * (Wd - 0.012), 1.15, 0.89), mat('cwood', tex='smoked_walnut_veneer', scale=0.8, rough=0.4, val=0.5, coat=0.4), 0.005)
        box((0.03, 0.14, 0.025), (s * (Wd - 0.04), 0.75, 0.8), 'chrome', 0.008)
        cyl(0.07, 0.02, (s * (Wd - 0.04), 0.75, 0.4), 'black', rot=(0, 90, 0)); cyl(0.075, 0.012, (s * (Wd - 0.035), 0.75, 0.4), 'chrome', rot=(0, 90, 0))
        # pillars, raked
        for y0, y1, t in ((-0.5, 0.0, 0.07), (1.72, 1.78, 0.1), (2.95, 2.45, 0.3)):
            secs = []
            for k in range(7):
                u = k / 6; y = y0 + (y1 - y0) * u; z = 0.93 + (roofz(y) - 0.93) * u; w = hw(z, y) + 0.04
                secs.append([(s * (w + a), y + b, z) for a, b in rrect(0.09, t * (1 + 0.3 * (1 - u)), 0.03, 2)])
            loft(secs, liner if t > 0.2 else trim, sub=1)
        o = quad(3.4, 0.9, (s * (Wd - 0.08), 1.2, 1.35), pane('cpane', (0.85, 0.88, 0.9), 0.12), rot=(0, 0, 90)); o['nodepth'] = 1
    # arched headliner
    secs = []
    for y in ys:
        z = roofz(y); w = hw(z, y) + 0.06
        arc = [(w * math.sin(a), y, z - 0.1 + 0.12 * math.cos(a) ** 0.5) for a in [(-1 + 2 * i / 12) * 1.5 for i in range(13)]]
        secs.append(arc + [(px, py, pz + 0.08) for px, py, pz in arc[::-1]])
    loft(secs, liner, sub=1)
    _pad(0.3, 0.14, 0.03, (0, 1.0, 1.725), glow('dome', (1, 0.8, 0.55), 0.8 if night else 0.08))
    # rear bulkhead and bench
    slab(-Wd, Wd, 2.95, 3.1, 0, 1.0, trim, 0.03)
    _pad(1.9, 0.4, 0.06, (0, 2.85, 1.0), dash, r=0.2)
    tube([(-0.95, 2.98, 1.0), (0, 3.02, 1.0), (0.95, 2.98, 1.0)], 0.015, 'chrome')
    tube([(-0.8, 2.5, 1.6), (0, 2.55, 1.66), (0.8, 2.5, 1.6)], 0.05, liner)
    _pad(1.9, 0.55, 0.16, (0, 2.35, 0.42), seatm, r=0.2); _pad(1.9, 0.6, 0.16, (0, 2.68, 0.72), seatm, rot=(75, 0, 0), r=0.2)
    for i in range(14): _pad(0.1, 0.45, 0.05, (-0.78 + i * 0.12, 2.59, 0.74), ins, rot=(75, 0, 0))
    papers((0.4, 2.35, 0.51), 5); box((0.45, 0.12, 0.32), (-0.5, 2.4, 0.66), 'bleather', 0.02, rot=(-10, 0, 15))
    _bucket(-0.56, 1.3, seatm, ins, belt=-1); _bucket(0.5, 1.3, seatm, ins)
    # centre console
    _pad(0.36, 1.3, 0.5, (-0.03, 1.05, 0.36), dash, r=0.2); _pad(0.28, 1.1, 0.03, (-0.03, 1.05, 0.61), mat('cwood', tex='smoked_walnut_veneer', scale=0.8, rough=0.4, val=0.5, coat=0.4), r=0.3)
    rod((-0.03, 0.95, 0.6), (-0.03, 1.0, 0.74), 0.01, 'chrome'); ball(0.028, (-0.03, 1.0, 0.75), 'black')
    for i in range(4): box((0.03, 0.05, 0.02), (-0.12 + i * 0.06, 0.72, 0.63), glow('sw%d' % (i % 2), [(1, 0.55, 0.2), (0.3, 0.9, 0.8)][i % 2], 1.2 if night else 0.15), 0.004)
    mug((0.0, 1.3, 0.625), 'cream')
    # dashboard lip in the foreground with the vidphone
    _pad(2.4, 1.3, 0.5, (0, -0.4, 0.56), dash, r=0.15)
    box((0.3, 0.06, 0.2), (-0.5, 0.2, 0.92), 'black', 0.015, rot=(0, 0, 20))
    g = group((-0.5, 0.2, 0.92), 20); quad(0.26, 0.16, (0, -0.033, 0), 'screenoff', parent=g)
    screen('phone', world_of(g, (0, -0.036, 0)), 0.26, 0.16, 20); mark('phone', world_of(g, (0, -0.04, 0)))
    flat((0.05, 0.12, 0.812), 0.21, 0.28, 'doc', 15); mark('files', (0.05, 0.12, 0.82))
    box((0.3, 0.015, 0.01), (0.6, 0.2, 0.815), glow('radio', (1, 0.6, 0.2), 1.0)); mark('radio', (0.6, 0.2, 0.82))
    if night:
        world(hdri='kloppenheim_02_puresky', k=0.8, sat=0.6, tint=(0.8, 0.8, 1.0))
        skyline(0, 0, 90, 800, 220, -140, -60, 80, (-180, 180), k=7, val=0.6)
        fog((0.05, 0.045, 0.07), 0.004, 10, sun=(0.2, 1, 0), sunk=2)
        for i in range(40):
            p = (rng.uniform(-80, 80), rng.uniform(30, 200), rng.uniform(-30, 20)); ball(0.4, p, glow('tl%d' % (i % 2), [(1, .2, .1), (1, .9, .7)][i % 2], 30), seg=8)
        neon((12, 110, 4), 26, 'n_buster', 0, 6); neon((70, 60, -4), 26, 'n_emigrate', -50, 6)
        light('AREA', (0.2, 0.1, 0.95), 6, (0.45, 0.8, 0.95), (0.5, 1.3, 1.25), size=0.5)
        light('AREA', (3, 1.5, 2.2), 200, (1.0, 0.5, 0.3), (0.5, 1.3, 1.2), size=1.5)
        light('AREA', (-3, 0.5, 2), 120, (0.5, 0.6, 1.0), (0, 1.3, 1), size=2)
        light('POINT', (0, 1.0, 1.6), 2, (1, 0.75, 0.5), size=0.1)
        rig((0.5, 1.3, 1.25), key=(-0.8, -1.0, 0.2), kcol=(0.65, 0.85, 1), k=0, rim=(1.5, 0.8, 0.5), rcol=(1, .55, .3), r=0, fill=0, rt=(3.0, 4.5, 0.6))
    else:
        outside(False, 1.0, 130, -80, 50, (-180, 180), 200, dens=0.005)
        for p, r_, c in (((25, 60, -6), 150, (0.5, 0.35, 0.1)), ((-20, 90, 4), 200, (0.3, 0.1, 0.1)), ((60, 50, 2), 100, (0.1, 0.2, 0.25))): hovercar(p, r_, c)
        light('SUN', (20, 10, 15), 3, (1, 0.85, 0.7), (0, 0, 0), size=5)
        light('AREA', (0, -0.6, 1.4), 25, (1, 0.9, 0.8), (0.3, 1.5, 1.0), size=1.5)
        rig((0.5, 1.3, 1.25), key=(-0.8, -1.0, 0.4), kcol=(1, .9, .8), k=0, rim=(1.5, 0.8, 0.6), rcol=(1, .85, .7), r=0, fill=0, rt=(3.0, 4.5, 1.0))
    mark('a', (0.5, 1.28, -0.04), (0.2, -1), 'chair'); mark('window', (0, 3, 1.3))
    return view((-0.3, -0.6, 1.32), (0.4, 1.5, 1.15), 70, (0.5, 1.2, 1.25), exposure=1.6 if night else 1.7, far=500)

@scene
def car(): return {'car': _car(True)}
@scene
def car_day(): return {'car_day': _car(False)}
