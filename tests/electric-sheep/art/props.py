# Hero props and set dressing modelled for Electric Sheep.
import bpy, bmesh, math, json
from mathutils import Vector, Matrix, Euler, noise
from kit import *

def std():
    mat('walnut', tex='natural_walnut_veneer', scale=1.2, rough=0.35, coat=0.3)
    mat('rosewood', tex='rosewood_veneer1', scale=1.0, rough=0.3, coat=0.5)
    mat('oak', tex='oak_veneer_01', scale=1.2, rough=0.45)
    mat('darkwood', tex='smoked_walnut_veneer', scale=1.2, rough=0.4)
    mat('chrome', (0.9, 0.9, 0.9), 0.15, 1); mat('steel', (0.55, 0.56, 0.58), 0.4, 1); mat('brass', (0.8, 0.6, 0.3), 0.3, 1)
    mat('black', (0.02, 0.02, 0.022), 0.4); mat('blackgloss', (0.015, 0.015, 0.017), 0.15, coat=1)
    mat('cream', (0.72, 0.66, 0.55), 0.4); mat('white', (0.8, 0.8, 0.78), 0.5); mat('rubber', (0.03, 0.03, 0.03), 0.8)
    mat('leather', tex='brown_leather', scale=0.6, rough=0.45); mat('bleather', tex='fabric_leather_02', scale=0.5, rough=0.4, val=0.25, sat=0.3)
    mat('linen', tex='rough_linen', scale=0.5, rough=0.9, sheen=0.5); mat('concrete', tex='concrete_wall_008', scale=3, rough=0.85, grime=0.4)
    mat('screenoff', (0.02, 0.025, 0.025), 0.12, coat=1)
    mat('paperw', (0.75, 0.72, 0.65), 0.9)
    mat('glassm', (1, 1, 1), 0.02, glass=1.0)

def G(loc, rot=0, parent=None, s=1): return group(loc, rot, scale=s, parent=parent)

def world_of(g, p):
    bpy.context.view_layer.update(); return tuple(g.matrix_world @ Vector(p))

def yaw_of(g):
    bpy.context.view_layer.update(); return math.degrees(g.matrix_world.to_euler().z)

# ------------------------------------------------------------------ devices
def mood_organ(loc, rot=0, code='r594', name='organ', s=1.0):
    g = G(loc, rot, s=s)
    box((0.62, 0.4, 0.7), (0, 0, 0.35), 'walnut', 0.01, parent=g)
    for i in range(12): box((0.012, 0.01, 0.5), (-0.22 + i * 0.04, -0.203, 0.36), 'darkwood', 0, parent=g)
    secs = [[(x, y, z) for y, z in ((-0.24, 0.7), (0.2, 0.7), (0.2, 1.12), (0.02, 1.12), (-0.06, 0.86), (-0.24, 0.8))] for x in (-0.34, 0.34)]
    loft(secs, 'cream', sub=0, parent=g).modifiers.new('b', 'BEVEL').width = 0.012
    quad(0.56, 0.17, (0, -0.152, 0.834), mat('keys', img='keys', rough=0.4), rot=(-71.5, 0, 0), parent=g)
    quad(0.2, 0.075, (-0.12, -0.024, 1.0), mat(code, img=code, emit='img', k=3), rot=(-17, 0, 0), parent=g)
    for i in range(3): cyl(0.025, 0.03, (0.08 + i * 0.08, -0.03, 0.99), 'chrome', rot=(73, 0, 0), parent=g)
    quad(0.3, 0.05, (0, 0.0, 1.075), mat('penf', img='s_penfield'), rot=(-17, 0, 0), parent=g)
    mark(name, world_of(g, (0, -0.1, 0.95)))
    return g

def empathy_box(loc, rot=0, name='empathy', live=True):
    g = G(loc, rot)
    box((0.36, 0.3, 0.34), (0, 0, 0.17), 'blackgloss', 0.02, parent=g)
    quad(0.24, 0.18, (0, -0.152, 0.2), 'screenoff' if live else glow('emp', (0.6, 0.4, 0.9), 2), parent=g)
    box((0.27, 0.01, 0.21), (0, -0.148, 0.2), 'steel', 0.004, parent=g)
    for s in (-1, 1):
        tube([(s * 0.17, 0, 0.12), (s * 0.27, -0.05, 0.14), (s * 0.28, -0.12, 0.26), (s * 0.25, -0.14, 0.34)], 0.012, 'chrome', parent=g)
        cyl(0.02, 0.12, (s * 0.262, -0.132, 0.3), 'rubber', rot=(10, -s * 15, 0), parent=g)
    if live: screen(name, world_of(g, (0, -0.156, 0.2)), 0.24, 0.18, yaw_of(g))
    mark(name, world_of(g, (0, -0.1, 0.2)))
    return g

def tv(loc, rot=0, name='tv', s=1.0, body='walnut', legs=True):
    """Console television with a live screen."""
    g = G(loc, rot, s=s); z = 0.3 if legs else 0
    if legs:
        for x in (-0.4, 0.4):
            for y in (-0.15, 0.15): cyl(0.015, 0.32, (x, y, 0.15), 'darkwood', r2=0.025, parent=g)
    box((1.0, 0.48, 0.66), (0, 0, z + 0.33), body, 0.02, parent=g)
    box((0.66, 0.03, 0.52), (-0.12, -0.235, z + 0.34), 'black', 0.02, parent=g)
    quad(0.58, 0.44, (-0.12, -0.252, z + 0.34), 'screenoff', parent=g)
    box((0.2, 0.02, 0.52), (0.35, -0.24, z + 0.34), mat('grille', tex='hessian_230', scale=0.2, rough=1, val=0.6), 0.005, parent=g)
    for i in range(2): cyl(0.03, 0.03, (0.35, -0.26, z + 0.5 - i * 0.1), 'chrome', rot=(90, 0, 0), parent=g)
    screen(name, world_of(g, (-0.12, -0.258, z + 0.34)), 0.58 * s, 0.44 * s, yaw_of(g))
    mark(name, world_of(g, (-0.12, -0.25, z + 0.34)))
    return g

def vidphone(loc, rot=0, name='phone'):
    g = G(loc, rot)
    box((0.26, 0.22, 0.06), (0, 0, 0.03), 'cream', 0.015, parent=g)
    h = G((0, 0.05, 0.06), (0, 0, 0), parent=g); h.rotation_euler.x = math.radians(-15)
    box((0.24, 0.08, 0.2), (0, 0, 0.11), 'cream', 0.015, parent=h)
    quad(0.17, 0.13, (0, -0.042, 0.12), glow('vid', (0.2, 0.4, 0.45), 0.25), parent=h)
    box((0.05, 0.2, 0.04), (0.17, 0, 0.05), 'cream', 0.015, parent=g)
    for i in range(9): box((0.025, 0.018, 0.01), (-0.04 + (i % 3) * 0.04, -0.09 + (i // 3) * 0.025, 0.063), 'black', 0.002, parent=g)
    mark(name, world_of(g, (0, 0, 0.15)))
    return g

def vk_machine(loc, rot=0, s=1.0, parent=None, lid_ang=-12, arm=0.46):
    """The Voigt-Kampff apparatus in its open briefcase. Operator side faces -y."""
    g = G(loc, rot, parent, s)
    case = mat('vkcase', tex='fabric_leather_02', scale=0.4, rough=0.45, val=0.3, sat=0.4)
    panel = mat('vkpanel', (0.32, 0.33, 0.31), 0.35, 0.8)
    box((0.46, 0.34, 0.08), (0, 0, 0.04), case, 0.012, parent=g)
    box((0.43, 0.31, 0.01), (0, 0, 0.078), panel, 0.003, parent=g)
    lid = G((0, 0.17, 0.08), parent=g); lid.rotation_euler.x = math.radians(lid_ang)
    box((0.46, 0.05, 0.34), (0, 0.0, 0.17), case, 0.012, parent=lid)
    box((0.42, 0.01, 0.30), (0, -0.026, 0.17), mat('vklid', (0.06, 0.065, 0.06), 0.5, 0.3), 0.003, parent=lid)
    for i, x in enumerate((-0.1, 0.1)):
        cyl(0.075, 0.02, (x, -0.035, 0.19), 'chrome', 48, rot=(90, 0, 0), parent=lid)
        d = cyl(0.066, 0.004, (x, -0.046, 0.19), mat('dialface', (0.85, 0.82, 0.72), 0.4, emit=(1, 0.9, 0.7), k=0.25), 48, rot=(90, 0, 0), parent=lid)
        for t in range(21):
            a = math.radians(210 - t * 12)
            c = mat('tickg', (0.1, 0.45, 0.15), 0.5) if t < 12 else mat('tickr', (0.7, 0.08, 0.05), 0.5)
            box((0.004, 0.002, 0.012 if t % 5 == 0 else 0.007), (x + 0.054 * math.cos(a), -0.049, 0.19 + 0.054 * math.sin(a)), c, 0, rot=(0, -math.degrees(a) + 90, 0), parent=lid)
        a = math.radians(150 - i * 70)
        box((0.003, 0.002, 0.05), (x + 0.022 * math.cos(a), -0.051, 0.19 + 0.022 * math.sin(a)), 'black', 0, rot=(0, 90 - math.degrees(a), 0), parent=lid)
        cyl(0.007, 0.006, (x, -0.052, 0.19), 'black', rot=(90, 0, 0), parent=lid)
    quad(0.2, 0.03, (0, -0.032, 0.07), mat('vklabel', img='s_vk'), parent=lid)
    for i in range(5): ball(0.008, (-0.16 + i * 0.08, -0.033, 0.295), glow(f'led{i%3}', [(1, .2, .1), (.2, 1, .3), (1, .6, .1)][i % 3], 4), parent=lid, seg=12)
    # bellows
    for i in range(7):
        k = 1 - (i % 2) * 0.12
        box((0.07 * k, 0.1 * k, 0.012), (-0.14, 0.04, 0.09 + i * 0.011), mat('bellows', (0.25, 0.05, 0.04), 0.6), 0.004, parent=g)
    box((0.08, 0.11, 0.01), (-0.14, 0.04, 0.168), 'steel', 0.003, parent=g)
    # chart recorder
    box((0.14, 0.16, 0.02), (0.0, 0.03, 0.09), 'black', 0.004, parent=g)
    box((0.11, 0.14, 0.004), (0.0, 0.03, 0.101), 'paperw', 0, parent=g)
    rod((0.0, 0.09, 0.11), (0.02, 0.0, 0.105), 0.002, 'chrome', parent=g)
    for i in range(5):
        cyl(0.014, 0.02, (-0.16 + i * 0.05, -0.1, 0.093), 'black', parent=g); cyl(0.01, 0.004, (-0.16 + i * 0.05, -0.1, 0.104), 'chrome', parent=g)
    for i in range(4): rod((0.1 + i * 0.025, -0.1, 0.08), (0.1 + i * 0.025, -0.11, 0.11), 0.003, 'chrome', parent=g)
    # articulated arm with the pencil beam, pointing away from the operator (+y)
    rod((0.15, 0.06, 0.08), (0.15, 0.06, 0.2), 0.008, 'chrome', parent=g); ball(0.014, (0.15, 0.06, 0.2), 'steel', parent=g)
    rod((0.15, 0.06, 0.2), (0.2, 0.02, arm), 0.007, 'chrome', parent=g); ball(0.013, (0.2, 0.02, arm), 'steel', parent=g)
    rod((0.2, -0.06, arm + 0.01), (0.2, 0.12, arm + 0.02), 0.016, 'black', 20, parent=g)
    rod((0.2, 0.1, arm + 0.019), (0.2, 0.13, arm + 0.021), 0.019, 'chrome', 20, parent=g)
    ball(0.012, (0.2, 0.132, arm + 0.021), glow('vkbeam', (1, 0.95, 0.85), 20), parent=g)
    tube([(0.2, -0.06, arm + 0.01), (0.24, -0.1, arm * 0.76), (0.22, 0.0, 0.15), (0.18, 0.1, 0.085)], 0.004, 'rubber', parent=g)
    return g

def laser_tube(loc=(0, 0, 0), rot=0, parent=None):
    g = G(loc, rot, parent)
    rod((0, 0.08, 0), (0, -0.2, 0), 0.016, 'steel', 20, parent=g)
    for i in range(6): rod((0, -0.04 - i * 0.022, 0), (0, -0.048 - i * 0.022, 0), 0.022, 'black', 20, parent=g)
    rod((0, -0.2, 0), (0, -0.23, 0), 0.012, 'chrome', 20, r2=0.018, parent=g)
    ball(0.009, (0, -0.232, 0), glow('laser', (1, 0.15, 0.08), 10), parent=g)
    box((0.03, 0.045, 0.11), (0, 0.05, -0.06), 'black', 0.01, rot=(-15, 0, 0), parent=g)
    box((0.036, 0.1, 0.04), (0, 0.04, 0), 'black', 0.01, parent=g)
    return g

# ------------------------------------------------------------------ furniture
def table(loc, w=1.2, d=0.7, h=0.75, top='walnut', leg='darkwood', rot=0, round_=False):
    g = G(loc, rot)
    if round_:
        cyl(w / 2, 0.04, (0, 0, h - 0.02), top, 64, bevel=0.008, parent=g)
        lathe([(0.001, 0), (w * 0.28, 0), (w * 0.25, 0.03), (0.05, 0.12), (0.04, h - 0.1), (0.12, h - 0.04), (0.001, h - 0.04)], (0, 0, 0), leg, parent=g)
    else:
        box((w, d, 0.04), (0, 0, h - 0.02), top, 0.008, parent=g)
        for x in (-1, 1):
            for y in (-1, 1): cyl(0.018, h - 0.04, (x * (w / 2 - 0.07), y * (d / 2 - 0.07), (h - 0.04) / 2), leg, r2=0.028, parent=g)
    return g

def desk(loc, rot=0, w=1.7, d=0.85, h=0.76, m='walnut'):
    g = G(loc, rot)
    box((w, d, 0.05), (0, 0, h - 0.025), m, 0.01, parent=g)
    for s in (-1, 1):
        box((0.45, d - 0.08, h - 0.05), (s * (w / 2 - 0.26), 0, (h - 0.05) / 2), m, 0.008, parent=g)
        for i in range(3):
            box((0.4, 0.02, 0.19), (s * (w / 2 - 0.26), (d - 0.08) / 2, 0.14 + i * 0.22), m, 0.006, parent=g)
            box((0.12, 0.03, 0.015), (s * (w / 2 - 0.26), (d - 0.08) / 2 + 0.02, 0.18 + i * 0.22), 'brass', 0.004, parent=g)
    box((w - 0.9, 0.03, 0.5), (0, -d / 2 + 0.1, 0.45), m, 0.005, parent=g)
    box((0.7, 0.45, 0.006), (0, 0.1, h + 0.003), mat('blotter', (0.05, 0.12, 0.08), 0.6), 0.002, parent=g)
    return g

def chair(loc, rot=0, m='walnut', seat='leather', h=0.47):
    g = G(loc, rot)
    box((0.46, 0.44, 0.04), (0, 0, h - 0.04), m, 0.01, parent=g); cushion((0.42, 0.4, 0.05), (0, 0, h), seat, parent=g)
    for x in (-0.2, 0.2):
        cyl(0.016, h - 0.04, (x, -0.18, (h - 0.04) / 2), m, r2=0.022, parent=g)
        rod((x, 0.2, 0), (x, 0.22, h + 0.45), 0.02, m, parent=g)
    box((0.46, 0.03, 0.16), (0, 0.22, h + 0.36), m, 0.01, parent=g)
    return g

def sofa(loc, rot=0, m='linen', w=2.0, cush=None):
    g = G(loc, rot); cush = cush or m
    box((w, 0.9, 0.22), (0, 0, 0.25), m, 0.04, parent=g)
    box((w, 0.2, 0.55), (0, 0.36, 0.6), m, 0.06, parent=g)
    for s in (-1, 1):
        box((0.18, 0.9, 0.4), (s * (w / 2 - 0.09), 0, 0.45), m, 0.06, parent=g)
        for y in (-0.35, 0.35): cyl(0.02, 0.15, (s * (w / 2 - 0.1), y, 0.075), 'darkwood', r2=0.03, parent=g)
    n = 3 if w > 1.7 else 2 if w > 1.1 else 1; cw = (w - 0.36) / n
    for i in range(n):
        x = -w / 2 + 0.18 + cw * (i + 0.5)
        cushion((cw, 0.7, 0.15), (x, -0.09, 0.42), cush, parent=g, puff=0.1)
        cushion((cw, 0.46, 0.16), (x, 0.2, 0.68), cush, rot=(78, 0, 0), parent=g, puff=0.12)
    return g

def bed(loc, rot=0, sheet='linen', blanket=None, w=1.0, frame='walnut'):
    g = G(loc, rot); blanket = blanket or cloth('blanket', (0.3, 0.2, 0.14), 'wool_boucle')
    box((w + 0.06, 2.06, 0.2), (0, 0, 0.25), frame, 0.01, parent=g); box((w + 0.1, 0.06, 1.0), (0, 1.05, 0.5), frame, 0.01, parent=g)
    cushion((w, 2.0, 0.22), (0, 0, 0.45), sheet, parent=g, puff=0.08)
    cushion((w + 0.06, 1.4, 0.12), (0, -0.32, 0.56), blanket, parent=g, puff=0.1)
    cushion((w * 0.7, 0.4, 0.14), (0, 0.72, 0.62), sheet, rot=(10, 0, 4), parent=g, puff=0.4)
    return g

def floor_lamp(loc, col=(1, 0.72, 0.45), k=40, h=1.55, shade=None, key=None, rt=3):
    g = G(loc); shade = shade or mat('shade', (0.8, 0.7, 0.55), 0.9, emit=col, k=1.2)
    cyl(0.15, 0.03, (0, 0, 0.015), 'brass', parent=g); cyl(0.012, h, (0, 0, h / 2), 'brass', parent=g)
    o = cyl(0.24, 0.3, (0, 0, h), shade, 40, r2=0.16, caps=False, parent=g); o.visible_shadow = False
    p = (loc[0], loc[1], loc[2] + h); light('POINT', p, k, col, size=0.2, key=key, rt=rt); lamp(p, col, 0.5, 0.5)
    return g

def table_lamp(loc, col=(1, 0.72, 0.45), k=25, base='cream', key=None, rt=3, shade=None):
    g = G(loc); shade = shade or mat('shade', (0.8, 0.7, 0.55), 0.9, emit=col, k=1.2)
    lathe([(0.001, 0), (0.08, 0), (0.1, 0.1), (0.06, 0.22), (0.015, 0.26), (0.015, 0.36)], (0, 0, 0), base, parent=g)
    o = cyl(0.17, 0.22, (0, 0, 0.42), shade, 40, r2=0.11, caps=False, parent=g); o.visible_shadow = False
    p = (loc[0], loc[1], loc[2] + 0.42); light('POINT', p, k, col, size=0.15, key=key, rt=rt); lamp(p, col, 0.35, 0.4)
    return g

def pendant(loc, drop=0.6, col=(1, 0.75, 0.5), k=60, m='brass', r=0.25, key=None, rt=4):
    x, y, z = loc
    rod((x, y, z), (x, y, z - drop), 0.006, 'black')
    o = lathe([(r, 0), (r * 0.9, r * 0.4), (r * 0.5, r * 0.75), (0.001, r * 0.88)], (x, y, z - drop - r * 0.85), m)
    o.modifiers.new('s', 'SOLIDIFY').thickness = 0.01
    ball(0.05, (x, y, z - drop - r * 0.6), glow(f'bulb{col}', col, 15)).visible_shadow = False
    p = (x, y, z - drop - r * 0.9); light('SPOT', p, k * 2, col, (x, y, p[2] - 2), size=0.1, cone=130, blend=0.7, key=key, rt=rt); lamp(p, col, 0.4, 0.5)

def frame(loc, w, h, img, rot=0, m='darkwood', fw=0.05, emit=0):
    g = G(loc, rot)
    mm = mat('img_' + img + str(emit), img=img, rough=0.6, emit='img' if emit else None, k=emit)
    quad(w, h, (0, -0.012, 0), mm, parent=g)
    if fw:
        for sx, sz, x, z in ((w + 2 * fw, fw, 0, h / 2 + fw / 2), (w + 2 * fw, fw, 0, -h / 2 - fw / 2), (fw, h, w / 2 + fw / 2, 0), (fw, h, -w / 2 - fw / 2, 0)):
            box((sx, 0.04, sz), (x, -0.015, z), m, 0.008, parent=g)
    return g

def flat(loc, w, h, img, rot=0, t=0.004):
    """A document or book lying flat."""
    g = G(loc, rot)
    box((w, h, t), (0, 0, t / 2), 'paperw', 0, parent=g)
    quad(w, h, (0, 0, t + 0.001), mat('img_' + img + '0', img=img, rough=0.6), rot=(-90, 0, 0), parent=g)
    return g

def rug(loc, w, d, img='rug', rot=0):
    g = G(loc, rot); quad(w, d, (0, 0, 0.008), mat('rug_' + img, img=img, rough=1, sheen=0.5), rot=(-90, 0, 0), parent=g); return g

def shelf(loc, rot=0, w=1.2, h=2.0, d=0.32, m='walnut', n=5, fill=1.0):
    g = G(loc, rot)
    for s in (-1, 1): box((0.03, d, h), (s * w / 2, 0, h / 2), m, 0.004, parent=g)
    box((w, 0.02, h), (0, d / 2, h / 2), m, 0, parent=g)
    cols = [(0.2, 0.05, 0.04), (0.05, 0.09, 0.13), (0.08, 0.12, 0.07), (0.3, 0.22, 0.12), (0.12, 0.08, 0.05), (0.35, 0.31, 0.25), (0.04, 0.04, 0.05)]
    bms = [bmesh.new() for _ in cols]
    for i in range(n + 1):
        z = 0.05 + i * (h - 0.08) / n; box((w, d, 0.03), (0, 0, z), m, 0.004, parent=g)
        if i == n: break
        x = -w / 2 + 0.03; gap = (h - 0.08) / n
        while x < w / 2 - 0.08:
            if rng.random() > fill: x += rng.uniform(0.1, 0.3); continue
            bw, bh, bd = rng.uniform(0.02, 0.06), gap * rng.uniform(0.55, 0.85), d * rng.uniform(0.6, 0.85)
            bmesh.ops.create_cube(bms[rng.randrange(len(cols))], size=1, matrix=Matrix.Translation((x + bw / 2, -d / 2 + bd / 2 + 0.03, z + 0.015 + bh / 2)) @ Matrix.Diagonal((bw * 0.95, bd, bh, 1)))
            x += bw
    for i, bm in enumerate(bms): obj('books', bm, mat(f'book{i}', cols[i], 0.6, grime=0.3), parent=g)
    return g

def cabinet_files(loc, rot=0, m=None):
    g = G(loc, rot); m = m or mat('filecab', (0.25, 0.28, 0.26), 0.45, 0.5, grime=0.3)
    box((0.45, 0.65, 1.32), (0, 0, 0.66), m, 0.01, parent=g)
    for i in range(4):
        box((0.41, 0.02, 0.3), (0, -0.33, 0.18 + i * 0.32), m, 0.006, parent=g)
        box((0.14, 0.03, 0.025), (0, -0.35, 0.2 + i * 0.32), 'chrome', 0.005, parent=g)
        box((0.08, 0.005, 0.04), (0, -0.342, 0.27 + i * 0.32), 'paperw', 0, parent=g)
    return g

def mug(loc, m='white'):
    return lathe([(0.001, 0), (0.04, 0), (0.042, 0.1), (0.037, 0.1), (0.035, 0.01), (0.001, 0.01)], loc, m, 24)

def tumbler(loc, fill=(0.6, 0.25, 0.05)):
    lathe([(0.001, 0), (0.035, 0), (0.04, 0.09), (0.037, 0.09), (0.032, 0.012), (0.001, 0.012)], loc, 'glassm', 32)
    cyl(0.032, 0.035, (loc[0], loc[1], loc[2] + 0.03), mat(f'drink{fill}', fill, 0.05, glass=0.9), 32)

def bottle(loc, col=(0.1, 0.25, 0.1)):
    lathe([(0.001, 0), (0.038, 0), (0.04, 0.2), (0.015, 0.25), (0.014, 0.32), (0.001, 0.32)], loc, mat(f'btl{col}', col, 0.08, coat=1), 32)
    cyl(0.0405, 0.09, (loc[0], loc[1], loc[2] + 0.11), 'paperw', 32)

def plate(loc): return lathe([(0.001, 0), (0.07, 0), (0.12, 0.02), (0.118, 0.024), (0.07, 0.006), (0.001, 0.006)], loc, 'white', 32)

def papers(loc, n=6, img='doc'):
    for i in range(n): flat((loc[0] + rng.uniform(-0.05, 0.05), loc[1] + rng.uniform(-0.05, 0.05), loc[2] + i * 0.004), 0.21, 0.28, img if i % 2 else 'doc2', rng.uniform(-25, 25), 0.002)

def ashtray(loc): lathe([(0.001, 0), (0.06, 0), (0.07, 0.03), (0.055, 0.03), (0.05, 0.01), (0.001, 0.01)], loc, mat('ceram', (0.2, 0.35, 0.35), 0.2, coat=1))

def radiator(loc, rot=0, n=12):
    g = G(loc, rot); m = mat('rad', (0.6, 0.58, 0.52), 0.5, 0.3, grime=0.4)
    for i in range(n): box((0.05, 0.16, 0.6), ((i - n / 2) * 0.07, 0, 0.42), m, 0.02, parent=g)
    return g

# ------------------------------------------------------------------ outdoors
def facade_mat(i, k=2.0, val=1.0):
    name = f'fac{i}_{k}_{val}'
    from kit import _mats, _new, _img
    if name in _mats: return _mats[name]
    m, nt, b = _new(name); N, L = nt.nodes, nt.links
    c = _img(nt, f'{GEN}/fac{i}.png'); e = _img(nt, f'{GEN}/fac{i}_e.png')
    hs = N.new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value = val; L.new(c.outputs[0], hs.inputs['Color'])
    L.new(hs.outputs[0], b.inputs['Base Color']); L.new(e.outputs[0], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = k; b.inputs['Roughness'].default_value = 0.7
    _mats[name] = m; return m

def tower(x, y, w, d, z0, z1, i=0, k=2.0, val=1.0, cell=26, rot=0):
    """A distant block with a tiled facade."""
    bm = bmesh.new(); uv = bm.loops.layers.uv.new(); ou, ov = rng.random(), rng.random()
    C = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    for j in range(4):
        (ax, ay), (bx, by) = C[j], C[(j + 1) % 4]; L = math.hypot(bx - ax, by - ay)
        f = bm.faces.new([bm.verts.new(p) for p in ((ax, ay, z0), (bx, by, z0), (bx, by, z1), (ax, ay, z1))])
        for l, t in zip(f.loops, ((0, z0), (L, z0), (L, z1), (0, z1))): l[uv].uv = (t[0] / cell + ou, t[1] / cell + ov)
    o = obj('tower', bm, facade_mat(i, k, val), (x, y, 0), (0, 0, rot))
    roofm = mat('roofdark', (0.12, 0.12, 0.12), 0.9)
    box((w + 0.6, d + 0.6, 1.0), (x, y, z1), roofm, 0, rot=(0, 0, rot))
    if rng.random() < 0.6: box((w * 0.4, d * 0.4, rng.uniform(3, 8)), (x, y, z1 + 2), roofm, 0, rot=(0, 0, rot))
    if rng.random() < 0.3:
        rod((x, y, z1), (x, y, z1 + 18), 0.3, roofm, 6); ball(0.6, (x, y, z1 + 18), glow('beacon', (1, 0.1, 0.05), 30), seg=8)
    return o

def skyline(cx=0, cy=0, r0=60, r1=500, n=80, z0=-80, hmin=-20, hmax=120, arc=(-80, 80), k=2.0, val=1.0, kinds=(0, 1, 2), ground=True):
    for i in range(n):
        a = math.radians(rng.uniform(*arc)); t = rng.random() ** 1.2; r = r0 + (r1 - r0) * t
        w = rng.uniform(20, 42) * (1 + r / 500); d = w * rng.uniform(0.7, 1.3)
        top = hmin + (hmax - hmin) * (rng.random() ** 1.8) * (0.5 + t)
        x, y = cx + math.sin(a) * r, cy + math.cos(a) * r; kind = rng.choice(kinds); rot = rng.choice([0, 0, 20, -15, 35]); v = val * rng.choice([0.7, 0.85, 1.0])
        cell = rng.choice([24, 28, 32])
        if rng.random() < 0.4:
            tower(x, y, w, d, z0, top - 25, kind, k, v, cell, rot); tower(x, y, w * 0.65, d * 0.65, top - 25, top, kind, k, v, cell, rot)
        else: tower(x, y, w, d, z0, top, kind, k, v, cell, rot)
    if ground: slab(cx - 3000, cx + 3000, cy - 3000, cy + 3000, z0 - 1, z0, mat('groundfar', (0.08, 0.08, 0.08), 0.9), 0)

def hovercar(loc, rot=0, col=(0.35, 0.08, 0.06), police=False, s=1.0, lights=True, tilt=(0, 0), name='car'):
    """A 1960s-futurist hovercar, nose toward -y."""
    g = G(loc, (tilt[0], tilt[1], rot), s=s)
    paint = mat(f'paint{col}', col, 0.28, 0.4, coat=1.0, grime=0.15)
    def ring(y, w, zb, zt, n=16):
        pts = []
        for i in range(n):
            a = 2 * math.pi * i / n; c, sn = math.cos(a), math.sin(a)
            pts.append((w * math.copysign(abs(c) ** 0.6, c), y, (zb + zt) / 2 + (zt - zb) / 2 * math.copysign(abs(sn) ** 0.7, sn)))
        return pts
    prof = [(-2.3, 0.55, 0.42, 0.55), (-2.1, 0.85, 0.32, 0.68), (-1.4, 0.98, 0.28, 0.8), (-0.5, 1.0, 0.28, 0.86), (0.8, 1.0, 0.28, 0.88), (1.7, 0.97, 0.3, 0.9), (2.2, 0.88, 0.36, 0.86), (2.3, 0.7, 0.45, 0.75)]
    loft([ring(*p) for p in prof], paint, parent=g, name=name)
    cab = [(-1.0, 0.7, 0.78, 0.84), (-0.5, 0.78, 0.8, 1.22), (0.1, 0.76, 0.8, 1.36), (0.8, 0.74, 0.8, 1.32), (1.5, 0.7, 0.82, 0.9)]
    loft([ring(*p) for p in cab], mat('canopy', (0.02, 0.03, 0.035), 0.05, 0.5, coat=1), parent=g)
    loft([ring(y, w * 0.8, zt - 0.06, zt + 0.025) for y, w, zb, zt in cab[1:4]], paint, parent=g)
    for sx in (-1, 1):
        for y in (-1.4, 1.4):
            lathe([(0.001, 0.0), (0.3, 0.0), (0.36, 0.08), (0.34, 0.22), (0.001, 0.25)], (sx * 0.72, y, 0.12), 'steel', parent=g)
            if lights: cyl(0.26, 0.02, (sx * 0.72, y, 0.115), glow('thrust', (0.4, 0.7, 1.0), 8), parent=g)
        box((0.04, 3.6, 0.04), (sx * 1.0, 0.1, 0.6), 'chrome', 0.01, parent=g)
        ball(0.11, (sx * 0.6, -2.18, 0.56), glow('headl', (1, 0.9, 0.75), 12 if lights else 0.2), (1.4, 0.5, 0.7), parent=g)
        box((0.5, 0.06, 0.07), (sx * 0.5, 2.28, 0.66), glow('taill', (1, 0.05, 0.03), 8 if lights else 0.3), 0.02, parent=g)
        box((0.04, 0.7, 0.3), (sx * 0.85, 1.9, 0.98), paint, 0.015, rot=(-12, 0, 0), parent=g)
    box((1.5, 0.12, 0.08), (0, -2.28, 0.42), 'chrome', 0.03, parent=g); box((1.6, 0.12, 0.08), (0, 2.3, 0.45), 'chrome', 0.03, parent=g)
    if police:
        box((0.9, 0.25, 0.06), (0, 0.4, 1.4), 'black', 0.01, parent=g)
        box((0.4, 0.2, 0.12), (-0.23, 0.4, 1.48), glow('polr', (1, 0.05, 0.05), 15), 0.03, parent=g)
        box((0.4, 0.2, 0.12), (0.23, 0.4, 1.48), glow('polb', (0.1, 0.3, 1), 15), 0.03, parent=g)
        for sx in (-1, 1): quad(0.9, 0.22, (sx * 1.012, 0.2, 0.7), mat('polsign', img='s_police'), rot=(0, 0, 90 * sx), parent=g)
    return g

def fence(a, b, h=1.0, m=None, posts=1.5, rails=2):
    m = m or mat('fencewood', tex='weathered_planks', scale=1.5, rough=0.9)
    a, b = Vector((*a, 0)), Vector((*b, 0)); L = (b - a).length; n = max(1, round(L / posts)); ang = math.degrees(math.atan2(b.y - a.y, b.x - a.x))
    for i in range(n + 1):
        p = a.lerp(b, i / n); box((0.08, 0.08, h), (p.x, p.y, h / 2), m, 0.01)
    for r in range(rails):
        p = (a + b) / 2; box((L, 0.04, 0.1), (p.x, p.y, h * (0.9 - r * 0.45)), m, 0.008, rot=(0, 0, ang))

def cage(loc, w, d, h, rot=0, m='steel', gap=0.12):
    g = G(loc, rot); bm = bmesh.new()
    def bar(x, y, z, sx, sy, sz): bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((x, y, z)) @ Matrix.Diagonal((sx, sy, sz, 1)))
    t = 0.012
    for i in range(int(w / gap) + 1):
        x = -w / 2 + i * w / int(w / gap); bar(x, -d / 2, h / 2, t, t, h); bar(x, d / 2, h / 2, t, t, h); bar(x, 0, h, t, d, t)
    for j in range(int(d / gap) + 1):
        y = -d / 2 + j * d / int(d / gap); bar(-w / 2, y, h / 2, t, t, h); bar(w / 2, y, h / 2, t, t, h)
    for z in (0.02, h / 2, h):
        bar(0, -d / 2, z, w, 0.025, 0.025); bar(0, d / 2, z, w, 0.025, 0.025); bar(-w / 2, 0, z, 0.025, d, 0.025); bar(w / 2, 0, z, 0.025, d, 0.025)
    obj('cage', bm, m, parent=g); box((w + 0.05, d + 0.05, 0.06), (0, 0, 0.03), m, 0.01, parent=g)
    return g

def weeds(cx, cy, rx, ry, n, z=0, h=0.5, zf=None, col=(0.32, 0.27, 0.18)):
    bm = bmesh.new()
    for i in range(n):
        x, y = cx + rng.uniform(-rx, rx), cy + rng.uniform(-ry, ry); zz = zf(x, y) if zf else z
        for k in range(7):
            a = rng.uniform(0, 6.28); L = h * rng.uniform(0.4, 1.2); lean = rng.uniform(0.2, 0.9); w = 0.008
            dx, dy = math.cos(a), math.sin(a); px, py = -dy * w, dx * w
            p0 = (x, y, zz); p1 = (x + dx * L * lean * 0.4, y + dy * L * lean * 0.4, zz + L * 0.6); p2 = (x + dx * L * lean, y + dy * L * lean, zz + L * (1 - lean * 0.5))
            v = [bm.verts.new(p) for p in ((p0[0] - px, p0[1] - py, p0[2]), (p0[0] + px, p0[1] + py, p0[2]), (p1[0] + px, p1[1] + py, p1[2]), (p1[0] - px, p1[1] - py, p1[2]), p2)]
            bm.faces.new(v[:4]); bm.faces.new((v[3], v[2], v[4]))
    return obj('weeds', bm, mat(f'weed{col}', col, 0.8))

def kipple(cx, cy, rx, ry, n=60, z=0, big=True):
    scatter_paper(cx, cy, rx, ry, n, z)
    rubble(cx, cy, rx * 0.7, ry * 0.7, n // 2, mat('kip', (0.3, 0.28, 0.25), 0.9, grime=0.6), 0.05, z, 0.1)
    if big:
        for i in range(max(1, n // 15)):
            nm = rng.choice(['cardboard_box_01', 'trashbag', 'can_rusted', 'russian_food_cans_01', 'plastic_bottle_gallon'])
            prop(nm, (cx + rng.uniform(-rx, rx) * 0.8, cy + rng.uniform(-ry, ry) * 0.8, z), rng.uniform(0, 360), only=rng.randrange(4) if nm == 'russian_food_cans_01' else None)

def seat(name, loc, face, kind='chair', m='walnut', up='leather', pose='chair'):
    """Place a chair and the actor mark that sits in it."""
    ang = math.degrees(math.atan2(face[0] - loc[0], -(face[1] - loc[1])))
    if kind == 'chair': chair(loc, ang, m, up)
    elif kind == 'arm': sofa(loc, ang, up, 0.95)
    elif kind: prop(kind, loc, ang)
    mark(name, loc, face, pose)

def armchair(loc, rot=0, m='leather'): return sofa(loc, rot, m, 0.95)

def fluor(loc, k=40, col=(0.8, 0.95, 1.0), L=1.2, rot=0, on=True, flicker=0):
    g = G(loc, rot); box((L + 0.06, 0.22, 0.06), (0, 0, -0.03), 'white', 0.01, parent=g)
    for y in (-0.05, 0.05):
        o = rod((-L / 2, y, -0.08), (L / 2, y, -0.08), 0.018, glow(f'fl{col}', col, 8) if on else 'white', parent=g); o.visible_shadow = False
    if on:
        p = (loc[0], loc[1], loc[2] - 0.14); l = light('AREA', p, k, col, (p[0], p[1], p[2] - 1), size=L, size_y=0.2); l.rotation_euler.z = math.radians(rot)
        lamp(p, col, 0.6, 0.35, flicker)

def bulb(loc, drop=0.5, k=30, col=(1, 0.7, 0.4), flicker=0, key=None, rt=4):
    x, y, z = loc; rod((x, y, z), (x, y, z - drop), 0.005, 'black', 6)
    cyl(0.018, 0.05, (x, y, z - drop), 'black', 12)
    o = ball(0.035, (x, y, z - drop - 0.06), glow(f'bulb{col}', col, 25), (1, 1, 1.3)); o.visible_shadow = False
    p = (x, y, z - drop - 0.06); light('POINT', p, k, col, size=0.04, key=key, rt=rt); lamp(p, col, 0.35, 0.6, flicker)

def sconce(loc, rot=0, k=15, col=(1, 0.7, 0.4)):
    g = G(loc, rot); box((0.1, 0.03, 0.2), (0, 0, 0), 'brass', 0.01, parent=g); rod((0, 0, 0), (0, -0.15, 0.02), 0.01, 'brass', parent=g)
    o = cyl(0.1, 0.16, (0, -0.16, 0.1), mat('shade', (0.8, 0.7, 0.55), 0.9, emit=col, k=1.2), 24, r2=0.07, caps=False, parent=g); o.visible_shadow = False
    p = world_of(g, (0, -0.16, 0.1)); light('POINT', p, k, col, size=0.05); lamp(p, col, 0.3, 0.4)

def neon(loc, w, img, rot=0, k=6, col=None, power=0):
    h = w / (2 if img == 'n_open' else 4)
    g = G(loc, rot); box((w + 0.06, 0.08, h + 0.06), (0, 0.05, 0), 'black', 0.01, parent=g)
    quad(w, h, (0, 0.005, 0), mat('neon_' + img, img=img, emit='img', k=k, rough=0.3), parent=g)
    if col and power:
        p = world_of(g, (0, -0.5, 0)); light('POINT', p, power, col, size=w / 3); lamp(world_of(g, (0, -0.05, 0)), col, w * 0.6, 0.25, 1)

def poster(loc, img, rot=0, w=0.6, tilt=0):
    o = quad(w, w * 1.406, loc, mat('img_' + img, img=img, rough=0.7), rot=(0, tilt, rot)); return o

def counter(loc, w, rot=0, h=0.92, d=0.62, m='cream', top='darkwood'):
    g = G(loc, rot); box((w, d, h - 0.14), (0, 0.02, 0.1 + (h - 0.14) / 2), m, 0.005, parent=g); box((w, d - 0.08, 0.1), (0, 0.05, 0.05), 'black', 0, parent=g)
    box((w + 0.02, d + 0.04, 0.04), (0, 0, h - 0.02), top, 0.006, parent=g)
    n = max(1, round(w / 0.5))
    for i in range(n):
        x = -w / 2 + (i + 0.5) * w / n; box((w / n - 0.02, 0.02, h - 0.2), (x, -d / 2 + 0.01, 0.1 + (h - 0.14) / 2), m, 0.006, parent=g)
        box((0.12, 0.03, 0.015), (x, -d / 2 - 0.01, h - 0.14), 'chrome', 0.004, parent=g)
    return g

def fridge(loc, rot=0, m='cream'):
    g = G(loc, rot); box((0.75, 0.7, 1.75), (0, 0, 0.875), m, 0.05, parent=g); box((0.76, 0.01, 0.012), (0, -0.35, 1.2), 'black', 0, parent=g)
    for z in (0.95, 1.4): box((0.03, 0.05, 0.25), (0.28, -0.37, z), 'chrome', 0.01, parent=g)
    return g

def stairs(loc, w, n, rise=0.18, run=0.28, m='concrete', rot=0, rail='steel'):
    g = G(loc, rot)
    for i in range(n): slab(-w / 2, w / 2, i * run, (i + 1) * run + 0.02, i * rise - 0.2 if i else 0, (i + 1) * rise, m, 0.01, parent=g)
    if rail:
        for s in (-1, 1):
            rod((s * w / 2, 0, 1.0), (s * w / 2, n * run, n * rise + 1.0), 0.025, rail, parent=g)
            for i in range(0, n, 3): rod((s * w / 2, i * run + 0.1, i * rise), (s * w / 2, i * run + 0.1, i * rise + 1.05), 0.015, rail, parent=g)
    return g

def column(loc, h, r=0.3, m='white'):
    return lathe([(r * 1.4, 0), (r * 1.4, 0.2), (r * 1.15, 0.3), (r, 0.4), (r * 0.88, h - 0.5), (r * 1.05, h - 0.4), (r * 1.4, h - 0.15), (r * 1.45, h), (0.001, h)], loc, m, 32)

def drape(x0, x1, y, z0, z1, m, folds=12): return curtain(x0, x1, y, z0, z1, m, folds, 0.08)

def hay(loc, rot=0):
    return box((0.9, 0.45, 0.38), (loc[0], loc[1], loc[2] + 0.19), mat('hay', tex='withered_grass', scale=0.5, rough=1, tint=(1.3, 1.05, 0.6), bump=2), 0.05, rot=(0, 0, rot))

def trough(loc, rot=0):
    g = G(loc, rot); m = mat('galv', (0.5, 0.5, 0.5), 0.45, 1, grime=0.5)
    box((1.2, 0.45, 0.35), (0, 0, 0.3), m, 0.03, parent=g); box((1.1, 0.36, 0.02), (0, 0, 0.47), mat('water', (0.05, 0.06, 0.06), 0.05), 0, parent=g)
    for x in (-0.5, 0.5): box((0.05, 0.4, 0.15), (x, 0, 0.07), m, 0, parent=g)

def dead_tree(loc, h=2.5, m=None, seed=1):
    import random
    r = random.Random(seed); m = m or mat('bark', (0.12, 0.1, 0.08), 0.9, grime=0.5)
    def br(p, d, L, rad, depth):
        q = p + d * L; mid = p + d * L * 0.5 + Vector((r.uniform(-.1, .1), r.uniform(-.1, .1), 0)) * L
        rod(p, mid, rad, m, 8, r2=rad * 0.8); rod(mid, q, rad * 0.8, m, 8, r2=rad * 0.6)
        if depth:
            for i in range(r.randint(2, 3)):
                nd = (d + Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-0.2, 0.6)))).normalized(); br(q, nd, L * 0.68, rad * 0.6, depth - 1)
    br(Vector(loc), Vector((0.05, 0, 1)).normalized(), h * 0.4, h * 0.035, 4)

def bones(cx, cy, rx, ry, n, zf=lambda x, y: 0):
    m = mat('bone', (0.55, 0.5, 0.42), 0.7, grime=0.5)
    for i in range(n):
        x, y = cx + rng.uniform(-rx, rx), cy + rng.uniform(-ry, ry); z = zf(x, y) + 0.03; a = rng.uniform(0, 6.28); L = rng.uniform(0.2, 0.5)
        p, q = Vector((x, y, z)), Vector((x + math.cos(a) * L, y + math.sin(a) * L, z + rng.uniform(0, 0.1)))
        rod(p, q, 0.018, m, 8); ball(0.035, p, m, seg=10); ball(0.035, q, m, seg=10)
        if i % 5 == 0:
            for k in range(6):
                c = p + Vector((k * 0.07, 0.3, 0)); tube([c, c + Vector((0, -0.15, 0.15)), c + Vector((0, -0.05, 0.3)), c + Vector((0, 0.1, 0.28))], 0.012, m)
