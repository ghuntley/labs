from common import *
import bmesh

def velvet(n='rvel', t=(0.25, 0.02, 0.025)): return cloth(n, t, 'velour_velvet', 0.8, 0.9, 0.5)
def gold(): return mat('gold', (0.85, 0.62, 0.3), 0.35, 1, grime=0.3)

# ------------------------------------------------------------------ opera house
@scene
def opera():
    std(); world((0, 0, 0), 0)
    vel, au = velvet(), gold(); cream = mat('ocream', (0.6, 0.52, 0.4), 0.6, grime=0.3); dark = mat('odark', (0.08, 0.03, 0.03), 0.8)
    slab(-16, 16, -10, 40, -1, -0.5, dark, 0); slab(-16, 16, -10, 40, 16, 17, cream, 0)
    for s in (-1, 1): slab(s * 15, s * 16, -10, 40, -1, 17, mat('owall2', tex='dark_paneled_wood', scale=4, rough=0.6, tint=(1.2, 0.7, 0.6)), 0)
    slab(-16, 16, 38, 39, -1, 17, dark, 0)
    # raked stalls
    bm = bmesh.new(); bm2 = bmesh.new()
    from mathutils import Matrix
    for r in range(14):
        y = 2 + r * 1.05; z = -r * 0.12 + 1.2
        slab(-13, 13, y - 0.5, y + 0.6, z - 3, z, dark, 0)
        for i in range(-14, 15):
            if abs(i) == 5: continue
            x = i * 0.62; yy = y - (x * x) * 0.012
            bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((x, yy, z + 0.42)) @ Matrix.Diagonal((0.52, 0.48, 0.14, 1)))
            bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((x, yy - 0.24, z + 0.75)) @ Matrix.Rotation(0.15, 4, 'X') @ Matrix.Diagonal((0.52, 0.12, 0.7, 1)))
            bmesh.ops.create_cube(bm2, size=1, matrix=Matrix.Translation((x + 0.3, yy, z + 0.33)) @ Matrix.Diagonal((0.06, 0.5, 0.66, 1)))
    o = obj('seats', bm, vel, bevel=0.04); obj('arms', bm2, 'darkwood')
    # stage and proscenium
    sy = 20
    slab(-12, 12, sy, 36, -1, 0.8, mat('stage', tex='dark_wooden_planks', scale=3, rough=0.4), 0)
    for s in (-1, 1):
        slab(s * 8, s * 16, sy - 0.5, sy + 0.5, -1, 17, cream, 0)
        for k in range(3): column((s * (8.6 + k * 1.3), sy - 0.8, 0.8), 9, 0.35, au if k == 1 else cream)
        curtain(s * 8.2 - (2.2 if s > 0 else 0), s * 8.2 + (0 if s > 0 else 2.2), sy + 0.6, 0.8, 10.5, vel, 10, 0.18)
    slab(-8, 8, sy - 0.5, sy + 0.5, 10, 17, cream, 0); slab(-8.3, 8.3, sy - 0.7, sy - 0.5, 9.8, 10.4, au, 0.05)
    for s in (-1, 1): slab(s * 8, s * 8.3, sy - 0.7, sy - 0.5, 0.8, 10.4, au, 0.05)
    curtain(-8, 8, sy + 0.4, 8.6, 10.2, vel, 30, 0.15)
    ball(1.0, (0, sy - 0.6, 11.6), au, (1.4, 0.3, 1))
    quad(22, 11, (0, 33, 6.3), mat('bd', img='backdrop', rough=0.9, emit='img', k=0.25))
    # set pieces: temple columns and steps
    stone = mat('ostone', tex='sandstone_blocks_08', scale=3, rough=0.8)
    for i in range(4): slab(-4 + i * 0.3, 4 - i * 0.3, 27 + i * 0.4, 31, 0.8, 1.0 + i * 0.2, stone, 0.01)
    for x in (-6, -3.5, 3.5, 6): column((x, 29.5 if abs(x) < 5 else 25, 0.8), 6.5, 0.45, stone)
    slab(-4.3, 4.3, 29, 30, 7.3, 8.0, stone, 0.03)
    for s in (-1, 1):
        for k in range(3): slab(s * 7.5, s * 11, 22 + k * 3, 22.2 + k * 3, 0.8, 11, dark, 0)
    # balconies
    for s in (-1, 1):
        for lvl in range(3):
            z = 4 + lvl * 3.6
            slab(s * 11.5, s * 15, -10, sy, z, z + 0.3, cream, 0); slab(s * 11.4, s * 11.6, -10, sy, z, z + 1.2, cream, 0.03); slab(s * 11.35, s * 11.65, -10, sy, z + 1.2, z + 1.3, au, 0.03)
            slab(s * 11.36, s * 11.4, -10, sy, z + 0.4, z + 0.8, au, 0)
            for k in range(8):
                y = -4 + k * 3.2; slab(s * 11.6, s * 15, y, y + 0.15, z, z + 3.6, vel, 0)
                ball(0.12, (s * 11.3, y + 1.6, z + 0.6), glow('ob', WARM, 8), seg=10)
                if k % 3 == 0: light('POINT', (s * 11, y + 1.6, z + 0.8), 60, WARM, size=0.3)
    # orchestra pit stands
    for i in range(12):
        x = -6 + i * 1.1; y = 18 + (i % 2) * 0.8
        rod((x, y, -0.5), (x, y, 0.6), 0.015, 'black', 6); box((0.5, 0.03, 0.35), (x, y, 0.7), 'black', 0, rot=(-20, 0, 0)); ball(0.04, (x, y - 0.1, 0.95), glow('stand', WARM, 10), seg=8)
    light('AREA', (0, 18.3, 1.5), 300, WARM, (0, 18.3, -1), size=10, size_y=1.5)
    prop('Chandelier_01', (0, 10, 11), 0, 4); light('POINT', (0, 10, 12), 1500, WARM, size=1.5); lamp((0, 10, 12.5), WARM, 3, 0.4)
    # stage light
    light('SPOT', (0, 6, 13), 60000, (1, 0.9, 0.75), (0, 23.5, 1.5), 0.3, cone=14, blend=0.4)
    light('SPOT', (-9, 14, 10), 20000, (0.4, 0.5, 1.0), (2, 26, 1), 0.5, cone=40); light('SPOT', (9, 14, 10), 20000, (1, 0.6, 0.4), (-2, 26, 1), 0.5, cone=40)
    light('AREA', (0, 26, 10), 3000, (0.6, 0.6, 1.0), (0, 33, 5), size=10)
    fog((0.05, 0.04, 0.05), 0.012, 5, maxf=0.5)
    mark('a', (0, 23.5, 0.8), (0, 0)); mark('b', (2.2, 24.5, 0.8), (0, 20)); mark('c', (-3, 26, 0.8), (0, 20)); mark('d', (4.5, 26.5, 0.8), (0, 20))
    mark('stage', (0, 26, 4)); mark('pit', (0, 18.3, 0.8)); mark('boxes', (-11.4, 12, 8.5))
    rig((0, 23.5, 2.3), key=(0, -8, 6), k=0, r=0, fill=0, kcol=(1, .9, .75), rim=(-5, 3, 4), rcol=(0.5, 0.6, 1), rt=(3.0, 1.4, 0.4))
    return {'opera': view((-2.5, 8.0, 3.0), (0.3, 24, 3.6), 64, (0, 23, 2.4), exposure=1.3)}

@scene
def dressing():
    std(); world((0, 0, 0), 0)
    W, D, H, y0 = 4.6, 5.0, 2.9, -1.0; y1 = y0 + D
    R = room(W, D, H, mat('dfl', tex='diagonal_parquet', scale=2, rough=0.4, val=0.7), mat('dwp', tex='beige_wall_001', scale=2, rough=0.9, dye=(0.3, 0.17, 0.15), grime=0.3), ceilm((0.5, 0.45, 0.4)), y0)
    skirting(W, D, y0, 'darkwood', 0.15)
    # vanity on the back wall, angled subject in front
    vx = -0.5
    slab(vx - 1.0, vx + 1.0, y1 - 0.55, y1, 0.74, 0.79, 'cream', 0.01)
    for s in (-1, 1):
        slab(vx + s * 0.55, vx + s * 1.0, y1 - 0.52, y1, 0, 0.74, 'cream', 0.01)
        for k in range(3): box((0.4, 0.02, 0.2), (vx + s * 0.775, y1 - 0.53, 0.14 + k * 0.23), 'cream', 0.005); ball(0.015, (vx + s * 0.775, y1 - 0.55, 0.14 + k * 0.23), 'brass', seg=10)
    mark('drawer', (vx + 0.775, y1 - 0.56, 0.6))
    slab(vx - 0.8, vx + 0.8, y1 - 0.04, y1, 1.0, 2.1, mat('mirror', (0.9, 0.9, 0.9), 0.03, 1), 0)
    for (a, b, c, d) in ((-0.95, 0.95, 0.88, 1.0), (-0.95, 0.95, 2.1, 2.22), (-0.95, -0.8, 1.0, 2.1), (0.8, 0.95, 1.0, 2.1)): slab(vx + a, vx + b, y1 - 0.07, y1, c, d, 'cream', 0.01)
    bm_ = glow('vbulb', (1, 0.8, 0.55), 12)
    pts = [(vx - 0.875 + i * 0.25, 2.16) for i in range(8)] + [(vx + s * 0.875, 1.15 + i * 0.27) for s in (-1, 1) for i in range(4)]
    for x, z in pts: ball(0.04, (x, y1 - 0.11, z), bm_, seg=12).visible_shadow = False
    light('AREA', (vx, y1 - 0.25, 1.6), 90, (1, 0.78, 0.55), (vx, 0, 1.3), size=1.8, size_y=1.2); lamp((vx, y1 - 0.15, 2.16), WARM, 1.0, 0.3)
    for i in range(9): cyl(rng.uniform(0.015, 0.035), rng.uniform(0.05, 0.16), (vx - 0.9 + i * 0.07 + (0.9 if i > 4 else 0), y1 - 0.2 - rng.uniform(0, 0.15), 0.84), rng.choice(['glassm', 'brass', 'white', mat('rouge', (0.5, 0.05, 0.08), 0.3)]), 16)
    prop('ceramic_vase_03', (vx + 0.85, y1 - 0.15, 0.79))
    for i in range(9): ball(0.045, (vx + 0.85 + rng.uniform(-.1, .1), y1 - 0.17 + rng.uniform(-.08, .08), 1.25 + rng.uniform(-.05, .1)), mat('rose', (0.6, 0.04, 0.06), 0.6, sheen=1), seg=10)
    vidphone((vx - 0.3, y1 - 0.3, 0.79), 10)
    # side table with the score
    table((0.95, 2.55, 0), 0.6, 0.6, 0.7, 'darkwood', round_=True); flat((0.95, 2.55, 0.7), 0.26, 0.34, 'score', -15, 0.03); mark('score', (0.95, 2.55, 0.75))
    seat('a', (0.1, 2.75, 0), (0.0, 0), 'chair', 'cream', velvet('pv', (0.3, 0.12, 0.14)))
    # costume rail
    rod((1.9, 1.8, 1.8), (1.9, 3.7, 1.8), 0.015, 'brass')
    for y in (1.8, 3.7): rod((1.9, y, 0), (1.9, y, 1.8), 0.015, 'brass')
    for i in range(9):
        c = [(0.5, 0.4, 0.25), (0.15, 0.2, 0.4), (0.6, 0.55, 0.5), (0.35, 0.08, 0.1), (0.2, 0.3, 0.25)][i % 5]
        L = rng.uniform(0.9, 1.4); loft([[(math.cos(a / 8 * 6.283) * 0.25 * k, math.sin(a / 8 * 6.283) * 0.06, z) for a in range(8)] for z, k in ((1.72, 0.3), (1.62, 1), (1.3, 0.8), (1.72 - L, 1.2))],
                                         mat(f'cos{i%5}', c, 0.8, sheen=1, grime=0.3), (1.9, 1.95 + i * 0.2, 0), sub=1)
    mark('costumes', (1.8, 2.8, 1.2))
    poster((-2.29, 2.6, 1.6), 'p_opera', 90, 0.7); mark('poster', (-2.28, 2.6, 1.6))
    prop('ArmChair_01', (-1.75, 1.9, 0), 70)
    # wimple on a stand
    rod((1.2, 3.6, 0), (1.2, 3.6, 1.4), 0.015, 'darkwood'); ball(0.11, (1.2, 3.6, 1.5), 'cream', (0.9, 1, 1.2))
    lathe([(0.3, 1.05), (0.16, 1.4), (0.13, 1.55), (0.08, 1.66), (0.001, 1.68)], (1.2, 3.63, 0), mat('wimple', (0.8, 0.78, 0.72), 0.9, sheen=1), 24)
    mark('wimple', (1.2, 3.55, 1.5))
    rug((0, 2.4, 0), 2.4, 1.7, 'rug')
    sconce((-2.28, 3.5, 1.8), 90, 10)
    light('AREA', (0, 0, 2.7), 20, WARM, (0, 2, 0), size=2)
    mark('b', (-1.1, 2.6, 0), (0, 0)); mark('c', (1.3, 1.9, 0), (0, 0))
    rig((0.1, 2.75, 1.3), key=(-1.2, -1.2, 0.6), k=18, rim=(-0.6, 1.0, 0.5), rcol=(1, .78, .55), r=0, rt=(3.0, 2.4, 0.6))
    return {'dressing': view((0.0, -0.5, 1.4), (0.0, 4, 1.2), 80, (0.1, 2.6, 1.3), exposure=1.2)}

# ------------------------------------------------------------------ Mission Street
@scene
def lobby():
    std()
    W, D, H, y0 = 12, 14, 6, -2; y1 = y0 + D
    marble = mat('lmarb', tex='marble_01', scale=3, rough=0.2, coat=0.5)
    conc = mat('lconc', tex='precast_concrete_wall', scale=4, rough=0.7, tint=(0.8, 0.85, 0.9))
    R = room(W, D, H, marble, conc, ceilm((0.3, 0.32, 0.35)), y0, holes={'n': [(1, 3, 1, 5.5), (9, 11, 1, 5.5)]})
    for u in (1.1, 9.1): window(R['n'], u, u + 2, 1, 5.5, 'steel', cols=2, rows=4)
    outside(False, 1.0, 100, -30, 80)
    for x in (-4, 4): light('AREA', (x, y1 - 0.4, 3), 500, (0.7, 0.85, 1.0), (x * 0.5, 0, 0), size=2, size_y=4)
    # booking desk
    slab(-2.5, 2.5, 7, 8, 0, 1.25, 'darkwood', 0.02); slab(-2.6, 2.6, 6.9, 8.1, 1.25, 1.32, marble, 0.01); slab(-2, 2, 8, 10, 0, 0.4, 'darkwood')
    for i in range(10): slab(-2.4 + i * 0.5, -2.35 + i * 0.5, 6.97, 7, 0.1, 1.15, 'brass', 0)
    papers((0.8, 7.4, 1.32), 6); table_lamp((-1.6, 7.5, 1.32), k=20, shade=mat('gshade', (0.1, 0.4, 0.2), 0.4, emit=(0.3, 1, 0.5), k=1)); mark('desk', (0.8, 7.3, 1.4))
    frame((0, y1 - 0.02, 3.8), 5, 1.25, 's_justice', 0, 'brass', 0.08, emit=0.4); mark('sign', (0, y1, 3.8))
    # baroque fins
    for s in (-1, 1):
        for k in range(5):
            y = 1 + k * 2.6; slab(s * 5.2, s * 6, y, y + 0.5, 0, H, conc, 0.03)
            loft([[(s * 5.2 - s * d, y + 0.25 + w, z) for d, w in ((0, -0.25), (0.6 * f, 0), (0, 0.25))] for z, f in ((0, 0.2), (2, 1), (4, 1.6), (6, 3))], conc, sub=1)
    for k in range(5):
        y = 1.25 + k * 2.6; slab(-5.2, 5.2, y + 0.1, y + 0.4, H - 0.5, H, conc, 0.02)
        box((3, 0.3, 0.05), (0, y + 1.3, H - 0.05), glow('ll', (0.8, 0.9, 1), 6)); light('AREA', (0, y + 1.3, H - 0.2), 250, (0.8, 0.9, 1.0), (0, y + 1.3, 0), size=3, size_y=0.4)
    # cephalic scanner table
    table((3.2, 4.6, 0), 1.2, 0.7, 0.8, 'white', 'steel', rot=-30)
    prop('vintage_spacecraft_instrument', (3.2, 4.6, 0.8), -30, 1.5); lathe([(0.16, 0), (0.15, 0.08), (0.1, 0.15), (0.001, 0.18)], (2.85, 4.75, 0.8), 'chrome'); mark('scanner', (3.1, 4.6, 1.1))
    # payphone
    slab(-4.6, -4.5, 4.2, 5.4, 0, 2.4, 'steel'); slab(-4.6, -3.9, 4.2, 5.4, 2.3, 2.4, 'steel')
    g = vidphone((-4.35, 4.8, 1.3), 90); g.scale = (1.8, 1.8, 1.8); box((0.3, 0.6, 0.05), (-4.35, 4.8, 1.28), 'steel'); mark('phone', (-4.3, 4.8, 1.6))
    for y in (7.5, 9.5): prop('painted_wooden_bench', (-4.6, y, 0), 90, 1.5)
    g = group((5.9, 7.2, 0), -90); door(g, 0, 1.1, 2.3, 'darkwood', 'steel'); mark('corridor', (5.7, 6.65, 1.3))
    frame((5.85, 6.65, 2.75), 1.2, 0.3, 's_garland', -90, 'brass', 0.02)
    mark('a', (0.3, 4.6, 0), (0, 0)); mark('b', (-1.4, 5.4, 0), (0, 0)); mark('c', (0.2, 8.5, 0.4), (0, 0)); mark('d', (3.5, 9.5, 0), (0, 5))
    rig((0.3, 4.6, 1.6), key=(-1.5, -1.5, 1.8), kcol=(0.85, 0.92, 1), k=40, r=60, rcol=(0.7, 0.85, 1), rt=(3.0, 3.4, 0.6))
    return {'lobby': view((-0.5, 0.0, 1.65), (0.3, 10, 2.0), 80, (0.3, 4.5, 1.6), exposure=0.8)}

@scene
def mission():
    std()
    W, D, H, y0 = 6.0, 6.5, 3.4, -1.0; y1 = y0 + D
    pan = mat('mpan', tex='dark_paneled_wood', scale=2.5, rough=0.4)
    R = room(W, D, H, mat('mcarp', tex='dirty_carpet', scale=1.5, rough=1, tint=(0.5, 0.6, 0.75), sat=0.3), pan, ceilm((0.35, 0.35, 0.36)), y0, holes={'n': [(2.2, 3.8, 0.6, 3.2)]})
    window(R['n'], 2.3, 3.9, 0.6, 3.2, 'steel', cols=3, rows=1, fw=0.04)
    blinds(R['n'], 2.3, 3.9, 0.7, 3.15, mat('mblind', (0.5, 0.52, 0.55), 0.4, 0.5), n=40, ang=25)
    outside(False, 1.0, 100, -60, 80)
    light('SUN', (6, 25, 10), 9, (0.85, 0.9, 1.0), (0, 2, 0), size=1)
    light('AREA', (0, y1 - 0.3, 1.9), 150, (0.75, 0.85, 1.0), (0, 0, 1), size=1.5, size_y=2.4)
    desk((0, 3.5, 0), 0, 2.0, 0.95, 0.76, 'rosewood')
    box((0.22, 0.16, 0.06), (0.6, 3.6, 0.79), 'black', 0.01); box((0.03, 0.02, 0.01), (0.6, 3.56, 0.825), glow('ic', (1, .2, .1), 5)); mark('intercom', (0.6, 3.6, 0.83))
    ashtray((-0.6, 3.4, 0.76)); flat((-0.2, 3.45, 0.766), 0.21, 0.28, 'doc', 8); mark('sheet', (-0.2, 3.45, 0.8)); mark('drawer', (0.74, 3.05, 0.6))
    table_lamp((-0.75, 3.75, 0.76), k=18, base='brass', shade=mat('gshade', (0.1, 0.4, 0.2), 0.4, emit=(0.3, 1, 0.5), k=1))
    g = sofa((0, 4.4, 0), 0, 'bleather', 0.95); box((0.7, 0.15, 0.6), (0, 0.38, 1.1), 'bleather', 0.06, parent=g); mark('a', (0, 4.3, 0), (0, 0), 'chair')
    shelf((-2.8, 3.6, 0), 90, 1.8, 2.4, m='darkwood', n=6); shelf((2.0, y1 - 0.2, 0), 0, 1.4, 2.4, m='darkwood', n=6)
    frame((-2.0, y1 - 0.01, 1.9), 0.9, 1.1, 'art2', 0, gold())
    g = group((2.95, 3.6, 0), -90); door(g, 0, 1.0, 2.2, 'darkwood', 'black'); mark('door', (2.85, 3.1, 1.2))
    prop('ArmChair_01', (-1.7, 2.3, 0), 120)
    sconce((-1.2, y1, 2.2), 0, 12); sconce((1.05, y1, 2.2), 0, 12)
    mark('b', (1.7, 3.0, 0), (0.3, 0)); mark('c', (-1.5, 3.3, 0), (0.3, 0))
    rig((0, 4.25, 1.3), key=(-1.3, -1.5, 0.7), k=25, rim=(0.8, 1.0, 0.9), rcol=(0.75, 0.85, 1), r=40, rt=(3.0, 3.0, 0.4))
    return {'mission': view((0.4, 0.2, 1.45), (0, 4.5, 1.25), 78, (0, 4.1, 1.3), exposure=1.6)}

# ------------------------------------------------------------------ museum
@scene
def museum():
    std(); world((0, 0, 0), 0)
    sizes = json.load(open(f'{GEN}/munch.json'))
    W, D, H, y0 = 9, 16, 4.6, -2; y1 = y0 + D
    wm = mat('gwall', tex='white_plaster_02', scale=3, rough=0.9, tint=(0.42, 0.45, 0.47))
    room(W, D, H, mat('gfl', tex='herringbone_parquet', scale=2.5, rough=0.3, coat=0.4, val=0.8), wm, ceilm((0.5, 0.5, 0.5)), y0)
    skirting(W, D, y0, 'darkwood', 0.15)
    slab(-1.5, 1.5, 0, 12, H - 0.02, H, glow('sky', (1, 0.97, 0.92), 0.8), 0); light('AREA', (0, 6, H - 0.1), 500, (1, 0.97, 0.92), (0, 6, 0), size=3, size_y=12)
    def hang(n, loc, rot, h=1.3, key=None):
        w = h * sizes[n]
        if w > 2.4: h *= 2.4 / w; w = 2.4
        g = frame(loc, w, h, 'munch_' + n, rot, gold() if n in ('scream', 'anxiety', 'dance') else 'darkwood', 0.07)
        quad(0.16, 0.1, (w / 2 + 0.3, -0.01, -h / 2 + 0.1), 'paperw', parent=g)
        p = world_of(g, (0, -1.8, H - loc[2] - 0.2)); light('SPOT', p, 350, (1, 0.9, 0.78), loc, 0.1, cone=45, blend=0.6)
        cyl(0.06, 0.18, p, 'black', 12)
        if key: mark(key, world_of(g, (0, -0.05, 0)))
    # a freestanding wall closes the near bay so the principals stand close to camera
    slab(-1.2, 4.5, 8.0, 8.3, 0, 3.6, wm, 0.01); slab(-1.2, 4.5, 7.98, 8.0, 0, 0.15, 'darkwood', 0)
    hang('scream', (-4.49, 4.6, 1.75), 90, 1.3, 'scream'); hang('anxiety', (-4.49, 7.6, 1.75), 90, 1.4, 'anxiety'); hang('karl', (-2.6, y1 - 0.01, 1.75), 0, 1.4)
    hang('melancholy', (0.6, 7.99, 1.7), 0, 1.4, 'painting'); hang('starry', (3.1, 7.99, 1.7), 0, 1.3)
    hang('dance', (4.49, 5.6, 1.75), -90, 1.4, 'dance'); hang('moon', (-4.49, 11, 1.75), 90, 1.3); hang('separation', (4.49, 2.6, 1.75), -90, 1.2)
    frame((1.65, 7.99, 3.05), 2.8, 0.7, 's_munch', 0, 'black', 0)
    box((1.8, 0.55, 0.08), (-1.6, 5.6, 0.45), 'bleather', 0.03, rot=(0, 0, 90))
    for d in (-0.7, 0.7): box((0.45, 0.06, 0.42), (-1.6, 5.6 + d, 0.21), 'steel')
    counter((3.4, 3.4, 0), 1.4, -70, 1.0, 0.55, 'darkwood', 'oak')
    for i in range(4): flat((3.25 + i * 0.1, 3.0 + i * 0.27, 1.0), 0.24, 0.3, 'munch_' + ['scream', 'sun', 'moon', 'melancholy'][i], -70 + i * 5, 0.04)
    mark('stall', (3.4, 3.4, 1.15))
    mark('a', (0.5, 6.6, 0), (0.6, 8)); mark('b', (-3.0, 5.0, 0), (-4.5, 4.6)); mark('c', (3.0, 6.2, 0), (4.5, 5.6)); mark('d', (-2.6, 10.5, 0), (-4.5, 11)); mark('e', (-0.6, 3.6, 0), (0, 0))
    mark('f', (1.5, 6.4, 0), (0.6, 6.6))
    rig((0.3, 5.5, 1.6), key=(-2, -2, 2.5), k=0, r=0, fill=0, kcol=(1, .92, .8), rim=(2, 2, 2.5), rcol=(1, .95, .9), rt=(3.0, 2.4, 0.8))
    return {'museum': view((-0.4, -0.6, 1.65), (0.2, 10, 1.6), 80, (0.3, 5.5, 1.6), exposure=1.2)}

@scene
def elevator():
    std(); world((0, 0, 0), 0)
    W, D, H, y0 = 2.6, 3.2, 2.6, -1.2; y1 = y0 + D
    br = mat('bronze', (0.45, 0.32, 0.2), 0.35, 1, grime=0.4)
    room(W, D, H, mat('efl', tex='marble_tiles', scale=1.5, rough=0.25), mat('ewall', tex='dark_paneled_wood', scale=1.6, rough=0.35), 'black', y0)
    for i in range(5): slab(-1.3 + i * 0.65 - 0.01, -1.3 + i * 0.65 + 0.01, y1 - 0.02, y1, 0, H, br, 0)
    for s in (-1, 1):
        rod((s * 1.22, -0.5, 0.95), (s * 1.22, y1 - 0.1, 0.95), 0.02, 'brass')
        for i in range(4): slab(s * 1.3 - 0.02, s * 1.3 + 0.02, y0 + 0.8 * i, y0 + 0.8 * i + 0.02, 0, H, br, 0)
    rod((-1.2, y1 - 0.08, 0.95), (1.2, y1 - 0.08, 0.95), 0.02, 'brass')
    slab(-0.5, 0.5, 0.2, 1.2, H - 0.03, H, glow('el', (1, 0.9, 0.75), 1.5), 0); light('AREA', (0, 0.6, H - 0.06), 30, (1, 0.88, 0.72), (0, 0.6, 0), size=1.5, size_y=1.6)
    box((0.16, 0.02, 0.5), (1.0, y1 - 0.01, 1.3), 'brass', 0.005)
    for i in range(6): cyl(0.018, 0.01, (1.0, y1 - 0.025, 1.12 + i * 0.07), glow('eb', (1, .6, .2), 4) if i == 1 else 'chrome', 16, rot=(90, 0, 0))
    mark('panel', (1.0, y1 - 0.04, 1.3))
    mark('a', (-0.1, 1.35, 0), (0, -1)); mark('b', (0.75, 0.9, 0), (-0.3, 0.6)); mark('c', (-0.8, 1.0, 0), (0, 0.5))
    rig((0, 1.3, 1.6), key=(-0.6, -1.0, 0.8), k=6, r=0, fill=0, rt=(3.0, 1.8, 0.6))
    return {'elevator': view((0, -1.05, 1.6), (0, 2, 1.4), 84, (0, 1.2, 1.6), exposure=1.3)}

# ------------------------------------------------------------------ St. Francis
@scene
def hotel():
    std()
    W, D, H, y0 = 7, 7, 3.4, -1.0; y1 = y0 + D
    wm = mat('hwp', tex='quatrefoil_jacquard_fabric', scale=0.7, rough=0.8, dye=(0.07, 0.13, 0.09))
    R = room(W, D, H, mat('hcarp', tex='dirty_carpet', scale=1.5, rough=1, tint=(0.7, 0.5, 0.35)), wm, ceilm((0.6, 0.55, 0.45)), y0, holes={'n': [(2.3, 4.7, 0.5, 3.0)]})
    window(R['n'], 2.4, 4.8, 0.5, 3.0, 'cream', cols=3, rows=3)
    for a in ((-3.5, 3.5, y1 - 0.02, y1), (-3.5, -3.48, y0, y1), (3.48, 3.5, y0, y1)): slab(*a, 0, 0.5 if a[2] > 5 else 1.0, 'cream', 0)
    slab(-3.5, 3.5, y1 - 0.1, y1, H - 0.15, H, 'cream', 0.02)
    dv = velvet('gv', (0.3, 0.2, 0.05))
    curtain(-1.9, -1.1, y1 - 0.2, 0, 3.25, dv, 7, 0.08); curtain(1.1, 1.9, y1 - 0.2, 0, 3.25, dv, 7, 0.08); curtain(-1.9, 1.9, y1 - 0.28, 2.85, 3.3, dv, 24, 0.05)
    outside(True, 1.2, 90, -60, 80)
    neon((-30, 120, 10), 30, 'n_hotel', 10, 8)
    light('AREA', (0, y1 - 0.4, 1.8), 80, (0.5, 0.6, 1.0), (0, 0, 1), size=2.2, size_y=2.2)
    rug((0, 3.3, 0), 4, 2.8, 'rug2')
    leaf = cloth('leaf', (0.16, 0.2, 0.07), 'floral_jacquard')
    sofa((-2.9, 3.4, 0), 90, leaf, 2.2)
    armchair((1.7, 4.3, 0), -35, leaf); mark('c', (1.65, 4.25, 0), (0.2, 2.2), 'chair')
    armchair((-1.5, 4.6, 0), 30, leaf)
    table((0.2, 3.9, 0), 1.0, 1.0, 0.5, mat('mtop', tex='marble_01', scale=1, rough=0.2), gold(), round_=True)
    bottle((0.35, 4.0, 0.5), (0.45, 0.2, 0.05)); tumbler((0.1, 3.8, 0.5)); tumbler((0.45, 3.75, 0.5)); papers((0.0, 4.1, 0.5), 3)
    box((0.14, 0.1, 0.3), (0.5, 4.15, 0.65), mat('bag', (0.45, 0.33, 0.2), 0.9), 0.01, rot=(0, 0, 20))
    mark('drinks', (0.3, 3.9, 0.65)); mark('files', (0.0, 4.1, 0.55))
    prop('ClassicConsole_01', (3.15, 2.8, 0), -90); tv((3.15, 2.8, 0.95), -90, s=0.8, legs=False)
    prop('Chandelier_02', (0, 3.6, H - 1.3), 0, 1.5); light('POINT', (0, 3.6, H - 0.9), 120, WARM, size=0.4); lamp((0, 3.6, H - 0.8), WARM, 0.8, 0.4)
    prop('ClassicNightstand_01', (-2.9, 5.3, 0), 30); table_lamp((-2.9, 5.3, 0.7), k=25, base=gold())
    frame((-3.47, 3.4, 1.9), 1.4, 1.0, 'munch_moon', 90, gold(), 0.08); frame((2.7, y1 - 0.01, 1.8), 0.9, 0.98, 'munch_bridge', 0, gold(), 0.07)
    sconce((-2.6, y1, 2.0), 0, 12)
    mark('a', (-0.5, 3.0, 0), (0.2, 0)); mark('b', (0.6, 5.2, 0), (0.6, 8)); mark('window', (0, y1, 1.8)); mark('d', (1.2, 2.9, 0), (0.2, 0))
    rig((-0.5, 3.0, 1.6), key=(-1.5, -1.2, 0.8), k=25, rim=(0.8, 1.8, 0.5), rcol=(0.5, 0.6, 1), r=40, rt=(3.0, 3.0, 0.5))
    return {'hotel': view((0.3, -0.3, 1.55), (0, 5, 1.35), 82, (-0.5, 3, 1.6), exposure=1.5)}

# ------------------------------------------------------------------ outside conapt 3967-C
@scene
def garden():
    std()
    ground = mat('gground', tex='dry_ground_rocks', scale=4, rough=1, sat=0.4, val=0.7)
    zf = lambda x, y: 0.15 * fbm(x * 0.3, y * 0.3, 3) - 0.1
    terrain(80, 120, zf, ground, (0, 20, 0))
    conc = mat('gconc', tex='concrete_wall_008', scale=4, rough=0.95, grime=0.7, val=0.7)
    path = mat('gpath', tex='checkered_pavement_tiles', scale=2, rough=0.9, grime=0.6, val=0.7)
    for i in range(16):
        box((1.8, 0.9, 0.2), (0.8 * math.sin(i * 0.3), i * 1.0 - 1, 0.0), path, 0.02, rot=(rng.uniform(-3, 3), rng.uniform(-3, 3), rng.uniform(-6, 6)))
    # the slab block
    tower(0, 24, 70, 16, 0, 70, 3, 0, 0.6, cell=28)
    slab(-35, 35, 15.6, 16.2, 0, 5, conc, 0)
    for i in range(-8, 9): slab(i * 4 - 0.3, i * 4 + 0.3, 15.2, 16, 0, 70, conc, 0)
    for z in range(5, 70, 7): slab(-35, 35, 15.3, 16, z, z + 0.4, conc, 0)
    for (x, z) in ((5.6, 8.5), (6.6, 10.6), (2.2, 10.6)):
        box((1.3, 0.1, 1.5), (x, 15.9, z), glow('litwin', (1, 0.6, 0.3), 1.5), 0); box((0.08, 0.14, 1.5), (x, 15.88, z), 'black', 0); box((1.3, 0.14, 0.08), (x, 15.88, z + 0.2), 'black', 0); lamp((x, 15.8, z), WARM, 2.5, 0.5)
    mark('windows', (6, 15.8, 9.5))
    slab(-2.2, 2.2, 15.5, 15.7, 0, 3.2, 'black', 0); slab(-3.5, 3.5, 12.5, 16, 3.4, 3.8, conc, 0.03)
    for s in (-1, 1): slab(s * 3 - 0.2, s * 3 + 0.2, 12.8, 13.2, 0, 3.4, conc)
    slab(-1.0, 1.0, 15.45, 15.5, 0, 2.6, glow('doorglow', (0.9, 0.6, 0.3), 0.15), 0); light('POINT', (0, 14.5, 2.8), 80, WARM, size=0.3); lamp((0, 14.5, 3.2), WARM, 1, 0.4, 1)
    mark('entrance', (0, 15.4, 1.4))
    frame((0, 12.48, 3.6), 1.6, 0.6, 's_conapt', 0, 'steel', 0.03); mark('number', (0, 12.4, 3.6))
    # terraces
    for s in (-1, 1):
        slab(s * 2.5, s * 12, 8, 8.4, -0.5, 0.7, conc, 0.02); slab(s * 2.5, s * 12, 8.4, 15, -0.5, 0.6, ground, 0)
        for k in range(3): dead_tree((s * (4 + k * 3), 10 + rng.uniform(0, 3), 0.6), rng.uniform(3, 5), seed=k + s * 7)
    weeds(-1.9, 4.2, 0.5, 0.5, 60, 0, 0.5, zf, (0.14, 0.2, 0.08)); mark('weeds', (-1.9, 4.2, 0.3))
    for (x, y) in ((-1.9, 4.2),):
        for i in range(10): a = i / 10 * 6.28; ball(0.12, (x + 0.7 * math.cos(a), y + 0.7 * math.sin(a), zf(x, y)), conc, (1, 1, 0.6), 8)
    weeds(0, 6, 8, 6, 200, 0, 0.4, zf, (0.2, 0.18, 0.13))
    rubble(3, 5, 1.5, 1.5, 80, conc, 0.12, heap=0.3); prop('covered_car', (6.5, 4, -0.1), 30); recolor('covered_car', val=0.5)
    kipple(-4, 6.5, 1.5, 1, 30)
    hovercar((-6.5, 3.5, 0.1), 40, (0.05, 0.06, 0.08), police=True); light('POINT', (-6.5, 3.5, 2.2), 60, (1, 0.1, 0.1), size=0.3); lamp((-6.5, 3.5, 1.7), (1, .1, .1), 1.2, 0.6, 1)
    world(hdri='kloppenheim_02_puresky', k=1.0, sat=0.5, tint=(0.6, 0.7, 1.0))
    light('SUN', (-20, -10, 30), 0.3, (0.55, 0.65, 1.0), (0, 5, 0), size=3)
    fog((0.03, 0.035, 0.05), 0.02, 5, maxf=0.85)
    light('SPOT', (0.3, -0.5, 1.5), 400, (1, 0.85, 0.6), (-1.2, 4.5, 0.8), 0.05, cone=35, blend=0.6)
    mark('a', (-1.0, 4.6, 0.08), (0.3, 0)); mark('b', (0.8, 11, 0.1), (0, 0))
    rig((-1.0, 4.6, 1.6), key=(1.2, -3, 0), kcol=(1, .85, .6), k=0, rim=(-1.5, 2, 2.5), rcol=(0.55, 0.65, 1), r=0, fill=0, rt=(3.0, 2.1, 0.3))
    return {'garden': view((0.6, -1.5, 1.65), (0.5, 14, 4.0), 80, (-1, 4.5, 1.6), exposure=2.0)}

# ------------------------------------------------------------------ Mercer's hill and the tomb world
def hillside(x, y): return y * 0.5 + 0.012 * max(y, 0) ** 2 * 0.5 + 0.7 * fbm(x * 0.12, y * 0.12, 4) + 0.1 * fbm(x * 1.5, y * 1.5, 3) + max(0, abs(x) - 5) * 0.25

@scene
def hill():
    std()
    dirt = mat('hdirt', tex='rocks_ground_02', scale=3, rough=1, dye=(0.2, 0.14, 0.09), bump=2)
    terrain((80, 60), 220, hillside, dirt, (0, 22, 0))
    recolor('namaqualand_boulder_02', sat=0.6); recolor('namaqualand_boulder_05', sat=0.6)
    for i in range(26):
        x = rng.choice([-1, 1]) * rng.uniform(2.2, 12); y = rng.uniform(2, 44)
        prop(rng.choice(['namaqualand_boulder_02', 'namaqualand_boulder_05', 'boulder_01']), (x, y, hillside(x, y) - 0.3), rng.uniform(0, 360), rng.uniform(0.5, 2.0))
    for i in range(40):
        x, y = rng.uniform(-6, 6), rng.uniform(0, 20); prop('rock_07', (x, y, hillside(x, y) - 0.03), rng.uniform(0, 360), rng.uniform(0.6, 2))
    weeds(0, 14, 10, 14, 260, 0, 0.5, hillside, (0.3, 0.25, 0.18))
    for i in range(6):
        x, y = rng.choice([-1, 1]) * rng.uniform(4, 12), rng.uniform(8, 40); dead_tree((x, y, hillside(x, y) - 0.2), rng.uniform(2, 4), seed=i)
    world(hdri='overcast_soil_puresky', k=0.5, sat=0.3, tint=(1.0, 0.8, 0.62))
    light('SUN', (30, 5, 30), 3.5, (1, 0.78, 0.55), (0, 0, 0), size=4)
    ball(10, (-45, 160, 125), glow('moon', (1, 0.9, 0.75), 4), seg=32)
    fog((0.3, 0.21, 0.14), 0.03, 4, sun=(0.0, 1, 0.8), sunk=3, maxf=0.97, sky=1.0)
    for n, (x, y) in dict(a=(0.3, 5), b=(-1.5, 9), c=(1.8, 13), d=(-0.5, 20)).items(): mark(n, (x, y, hillside(x, y)), (x, y + 5) if n != 'a' else (0, 0))
    mark('top', (0, 44, hillside(0, 44) + 2))
    rig((0.3, 5, hillside(0.3, 5) + 1.6), key=(-2, -2, 2), k=0, r=0, fill=0, kcol=(1, .85, .7), rim=(1, 3, 2), rcol=(1, .8, .6), rt=(3.0, 4.2, 1.2))
    return {'hill': view((0, 0, hillside(0, 0) + 1.7), (0, 20, hillside(0, 20) - 1.0), 80, (0.3, 5, hillside(0.3, 5) + 1.6), exposure=0.8, far=300)}

@scene
def tomb():
    std()
    ash = mat('ash', tex='burned_ground_01', scale=4, rough=1, sat=0.3, val=0.8, bump=2)
    zf = lambda x, y: 0.3 * fbm(x * 0.2, y * 0.2, 4) + max(0, math.hypot(x, y - 8) - 10) * 0.5
    terrain(80, 160, zf, ash, (0, 20, 0))
    bones(0, 8, 7, 7, 160, zf)
    conc = mat('tconc', tex='concrete_debris', scale=3, rough=1, sat=0.3); recolor('namaqualand_boulder_02', sat=0.1, val=0.6)
    for i in range(14):
        x, y = rng.uniform(-12, 12), rng.uniform(6, 24)
        if abs(x) < 3 and y < 14: continue
        if i % 2: prop('namaqualand_boulder_02', (x, y, zf(x, y) - 0.5), rng.uniform(0, 360), rng.uniform(1.2, 2.5), tilt=(rng.uniform(-40, 40), 60))
        else: dead_tree((x, y, zf(x, y) - 0.2), rng.uniform(3, 6), mat('tbark', (0.05, 0.05, 0.05), 0.9), seed=i)
    for i in range(8): rubble(rng.uniform(-8, 8), rng.uniform(3, 18), 1.5, 1.5, 60, conc, 0.15, 0, 0.5)
    weeds(0, 10, 10, 10, 300, 0, 0.9, zf, (0.3, 0.28, 0.25))
    # remnants of the kitchen sinking into the ash
    M_ = decay(); g = table((2.2, 5, zf(2.2, 5) - 0.2), 1.0, 0.7, 0.75, M_['wood'], M_['wood']); g.rotation_euler = (0.15, 0.2, 0.5)
    c = chair((-2.4, 6, zf(-2.4, 6)), 40, M_['wood'], 'bleather'); c.rotation_euler.x = 0.4
    mug((0.8, 3.5, zf(0.8, 3.5)))
    world((0.25, 0.25, 0.27), 0.25)
    light('SPOT', (0, 14, 20), 30000, (1, 0.85, 0.65), (0, 10, 0), 1.0, cone=40, blend=0.8)
    light('SUN', (-10, -10, 20), 0.3, (0.7, 0.75, 0.9), (0, 0, 0), size=10)
    fog((0.07, 0.068, 0.07), 0.05, 3, sun=(0, 0.6, 0.8), sunk=2, maxf=0.97, sky=1.0)
    mark('donkey', (-2.5, 10, zf(-2.5, 10)), (0, 6)); mark('a', (0.5, 8, zf(0.5, 8)), (0, 0)); mark('floor', (0.2, 3.2, zf(0.2, 3.2)))
    rig((0.5, 8, 1.6), key=(0, 3, 6), k=0, r=0, fill=0, kcol=(1, .85, .65), rim=(-3, -4, 3), rcol=(0.7, 0.75, 0.9), rt=(3.0, 1.5, 0.4))
    return {'tomb': view((0, -0.5, 1.7), (0, 12, 1.2), 80, (0.5, 7.5, 1.6), exposure=1.6)}

# ------------------------------------------------------------------ the northern waste
def wastef(x, y): return 0.25 * fbm(x * 0.1, y * 0.1, 4) + min(max(0, y - 12), 50) * 0.22 * (0.7 + 0.3 * math.sin(x * 0.05 + 1)) + 5 * fbm(x * 0.02, y * 0.02, 5) * min(1, max(0, y) / 80) + max(0, y - 120) * 0.2 * max(0, 0.6 + fbm(x * 0.012, 3.3, 5))

@scene
def waste():
    std()
    dirt = mat('wdirt', tex='rocks_ground_02', scale=5, rough=1, sat=0.35, val=0.9, bump=2)
    terrain((500, 400), 260, wastef, dirt, (0, 180, 0))
    for n in ('namaqualand_boulder_02', 'namaqualand_boulder_05', 'namaqualand_cliff_01', 'boulder_01', 'rock_07'): recolor(n, sat=0.35)
    for i in range(40):
        x, y = rng.uniform(-60, 60), rng.uniform(8, 120)
        if abs(x) < 5 and y < 30: continue
        s = rng.uniform(0.8, 3) * (1 + y / 80); prop(rng.choice(['namaqualand_boulder_02', 'namaqualand_boulder_05', 'boulder_01']), (x, y, wastef(x, y) - 0.35 * s), rng.uniform(0, 360), s)
    for i in range(70):
        x, y = rng.uniform(-5, 5), rng.uniform(1, 14); prop(rng.choice(['rock_07', 'moon_rock_01']), (x, y, wastef(x, y) - 0.03), rng.uniform(0, 360), rng.uniform(0.5, 1.8))
    weeds(0, 15, 15, 12, 250, 0, 0.5, wastef, (0.35, 0.32, 0.26))
    rust = mat('rust', tex='rusty_metal_02', scale=1.5, rough=0.8, metal=0.4)
    prop('barrel_03', (4, 9, wastef(4, 9) - 0.1), 0, tilt=(80, 0, 30)); prop('old_tyre', (5.5, 12, wastef(5.5, 12)), 40, tilt=(70, 0, 0))
    for i in range(5): x = -20 + i * 9; y = 40 + i * 6; rod((x, y, wastef(x, y)), (x + 1, y, wastef(x, y) + 9), 0.15, rust, 8)
    hovercar((-4.2, 9, wastef(-4.2, 9) - 0.05), 120, (0.32, 0.2, 0.1), lights=False, tilt=(2, -3)); mark('car', (-4.2, 9, 1.2))
    world(hdri='kloofendal_misty_morning_puresky', k=1.0, rot=40, sat=0.4, tint=(1, 0.92, 0.85))
    light('SUN', (30, 20, 14), 4, (1, 0.85, 0.7), (0, 0, 0), size=3)
    fog((0.5, 0.46, 0.42), 0.011, 10, sun=(1, 0.6, 0.4), sunk=1.0, maxf=0.92)
    for i, (x, y) in enumerate(((0.9, 3.6), (-1.2, 6.5), (2.4, 7.5), (0.2, 10), (-0.6, 4.4))): mark(f'spot{i}', (x, y, wastef(x, y)))
    mark('a', (0.5, 6, wastef(0.5, 6)), (0, 0)); mark('slope', (0, 40, wastef(0, 40) + 2)); mark('b', (1, 22, wastef(1, 22)), (1, 40))
    rig((0.5, 6, 1.6), key=(3, 1, 1.5), k=0, r=0, fill=0, kcol=(1, .85, .7), rim=(-2, -2, 2), rcol=(0.9, 0.9, 1), rt=(3.0, 1.1, 0.8))
    return {'waste': view((0, -0.5, wastef(0, -0.5) + 1.6), (0.5, 20, 2.2), 80, (0.5, 5, 1.6), far=400, exposure=0.7, grade=dict(mul=[1.08, 1.0, 0.9]))}

# ------------------------------------------------------------------ flying wedge checkpoint
@scene
def checkpoint():
    std()
    road = mat('croad', tex='asphalt_02', scale=4, rough=0.3, val=0.6, coat=0.5)
    slab(-60, 60, -20, 200, -0.2, 0, road, 0)
    world(hdri='kloppenheim_02_puresky', k=1.0, sat=0.6, tint=(0.8, 0.8, 1.0))
    skyline(0, 40, 50, 700, 100, 0, 30, 160, (-80, 80), k=6, val=0.6, ground=False)
    for s in (-1, 1):
        for i in range(5): tower(s * 22, i * 22, 16, 20, 0, rng.uniform(20, 50), i % 3, 5, 0.7)
    fog((0.05, 0.055, 0.08), 0.015, 8, sun=(0, 1, 0.1), sunk=1.5)
    # overpass
    conc = mat('cconc', tex='concrete_wall_008', scale=4, rough=0.9, grime=0.6)
    slab(-40, 40, 16, 26, 8, 10, conc, 0.05)
    for x in (-12, -4, 4, 12): slab(x - 0.7, x + 0.7, 20, 22, 0, 8, conc, 0.05)
    for i in range(-5, 6):
        if abs(i) < 1: continue
        prop('concrete_road_barrier_02', (i * 1.7, 9 + abs(i) * 0.5, 0), -i * 6)
    stripe = mat('stripe', (0.8, 0.5, 0.05), 0.5)
    for i in range(8): box((0.5, 0.08, 0.1), (-1.75 + i * 0.5, 8.6, 1.0), stripe if i % 2 else 'black', 0)
    for x in (-2.1, 2.1): box((0.2, 0.2, 1.2), (x, 8.6, 0.6), 'steel')
    # booth and canopy
    slab(2.6, 5, 4, 6.5, 0, 2.8, mat('booth', (0.2, 0.24, 0.3), 0.5, 0.5, grime=0.4), 0.03); slab(2.58, 2.6, 4.4, 6.1, 1.2, 2.2, glow('bw', (0.7, 0.9, 1), 0.12), 0)
    slab(3.0, 4.6, 3.98, 4.0, 1.1, 2.1, 'bw', 0)
    for i in range(10): slab(3.0, 4.6, 3.96, 3.98, 1.15 + i * 0.1, 1.2 + i * 0.1, 'steel', 0)
    poster((3.3, 3.95, 1.5), 'p_mountibank', 0, 0.4)
    for x in (-2.6, 2.6):
        for y in (2.5, 6.5): rod((x, y, 0), (x, y, 3.8), 0.05, 'steel')
    slab(-2.8, 2.8, 2.3, 6.7, 3.8, 3.9, mat('tent', (0.12, 0.14, 0.18), 0.8), 0.02)
    frame((3.8, 3.97, 2.5), 1.8, 0.45, 's_check', 0, 'black', 0.03, emit=0.6)
    fluor((0, 4.3, 3.8), 120, (0.85, 0.95, 1.0), 2.0)
    table((0, 3.7, 0), 1.4, 0.7, 0.76, mat('ftop', (0.3, 0.32, 0.33), 0.4, 0.6), 'steel')
    papers((0.45, 3.7, 0.76), 3); prop('clipboard', (-0.45, 3.65, 0.76), 15)
    seat('a', (0, 4.5, 0), (0, 0), 'chair', 'steel', 'bleather', 'chair')
    hovercar((-5, 7.5, 0.05), 50, (0.05, 0.06, 0.08), police=True); hovercar((6.5, 12, 0.05), -30, (0.05, 0.06, 0.08), police=True)
    hovercar((0.5, 14, 0.05), 5, (0.3, 0.25, 0.1)); hovercar((-1.5, 30, 0.05), -5, (0.1, 0.25, 0.2))
    light('POINT', (-5, 7.5, 2.2), 150, (1, 0.08, 0.05), size=0.3); light('POINT', (-4.6, 7.8, 2.2), 150, (0.1, 0.3, 1), size=0.3)
    lamp((-5.2, 7.4, 1.6), (1, .1, .1), 1.5, 0.7, 2); lamp((-4.8, 7.6, 1.6), (.1, .3, 1), 1.5, 0.7, 3)
    light('POINT', (6.5, 12, 2.2), 150, (0.1, 0.3, 1), size=0.3); lamp((6.5, 12, 1.6), (.1, .3, 1), 1.5, 0.7, 3)
    for s in (-1, 1):
        rod((s * 7, 5, 0), (s * 7, 5, 5), 0.06, 'steel'); box((0.8, 0.3, 0.5), (s * 7, 5, 5.1), glow('flood', (1, 0.95, 0.85), 20))
        light('SPOT', (s * 6.8, 5, 5), 5000, (1, 0.92, 0.8), (0, 8, 0), 0.3, cone=70); lamp((s * 7, 5, 5.1), (1, .95, .85), 1.5, 0.6)
    for i in range(6): cyl(0.15, 0.5, (-3.2 - (i % 2) * 0.1, 3 + i * 1.0, 0.25), mat('cone', (0.9, 0.25, 0.03), 0.5), 16, r2=0.03)
    prop('ammo_box', (1.6, 5.5, 0), 20, 2); prop('portable_generator', (-2.2, 6.0, 0), 30)
    mark('b', (-1.6, 5.6, 0), (0, 0)); mark('c', (1.7, 6.2, 0), (0, 0)); mark('d', (-0.8, 7.6, 0), (0, 0)); mark('e', (1.0, 7.8, 0), (0, 0)); mark('f', (-3.5, 9.5, 0), (0, 5))
    rig((0, 4.5, 1.3), key=(-1.2, -1.4, 1.2), kcol=(0.9, 0.95, 1), k=25, rim=(1.5, 1.5, 0.8), rcol=(1, .6, .4), r=40, rt=(3.0, 3.5, 0.5))
    return {'checkpoint': view((0.2, 0.6, 1.45), (0, 5, 1.35), 78, (0, 4.4, 1.3), exposure=1.4, far=500)}
