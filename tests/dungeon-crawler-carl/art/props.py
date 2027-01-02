"""Props, vehicles and weapons modelled in Blender with bmesh.
blender -b --factory-startup --python props.py -- [out.bin] [name ...] [--merge]
Game space: Y up, +Z forward, metres. Held weapons run along +Y with the edge toward +Z."""
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bkit import Model, mat, bake, save
from mathutils import Vector

for a in [('velvet', '#2a3a8a', 0.95), ('velvet2', '#5a1a4a', 0.95), ('orange', '#e07a20', 0.5), ('teal', '#2a8a8a', 0.5), ('cream', '#d8c8a0', 0.7),
          ('coal', '#18181a', 0.6, 0, 0, 0.3), ('paper', '#e8e0c8', 0.9), ('potion', '#ff2030', 0.2, 0, 0.6), ('mana', '#3060ff', 0.2, 0, 0.6),
          ('neon', '#ff40c0', 0.3, 0, 1), ('neon2', '#40e0ff', 0.3, 0, 1), ('neong', '#60ff80', 0.3, 0, 1), ('ember', '#ff5010', 0.6, 0, 0.9, 0.2),
          ('char', '#221c18', 0.9, 0, 0, 0.3), ('trash1', '#6a5a48', 0.9, 0, 0, 0.25), ('trash2', '#4a5048', 0.9, 0, 0, 0.25), ('trash3', '#8a8070', 0.9, 0, 0, 0.2),
          ('food', '#c86a20', 0.5), ('rice', '#e8d8a0', 0.8), ('cookie', '#b08040', 0.9), ('grey', '#707478', 0.5, 0.3), ('vinyl', '#8a2020', 0.4),
          ('canvas', '#6a7050', 0.95), ('blanket', '#5a6a8a', 0.95, 0, 0, 0.15), ('khaki', '#a08a60', 0.95), ('blood', '#5a1010', 0.4), ('snow', '#e0e8f0', 0.8),
          ('pine', '#a0b020', 0.7), ('gloww', '#fff0d0', 0.4, 0, 1), ('ikea', '#1a50b0', 0.6), ('skin2', '#c8a080', 0.6), ('moon', '#c8d8c0', 0.15, 0.3, 0.15),
          ('paintm', '#ffffff', 0.35, 0.6, 0, 0.04, 1), ('smoke', '#808890', 0.6), ('lava', '#ff6a10', 0.5, 0, 1), ('book1', '#6a2020', 0.7), ('book2', '#204060', 0.7), ('book3', '#3a5028', 0.7), ('mash', '#5a8a28', 0.3, 0, 0.3), ('bark', '#3e342c', 0.95, 0, 0, 0.25), ('snow2', '#a8b4c4', 0.9)]:
    mat(*a)

REG = {}
def prop(ao=0.4, ground=True):
    def d(f): REG[f.__name__] = (f, ao, ground); return f
    return d
S = math.sin; C = math.cos; PI = math.pi
def ring(n, r, y=0, a0=0): return [(S(a0 + i / n * 2 * PI) * r, y, C(a0 + i / n * 2 * PI) * r) for i in range(n)]
def legs4(m, w, d, h, r=0.03, mm='wood2', y=0):
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * w / 2, y + h / 2, sz * d / 2), (r * 2, h, r * 2), m=mm, bev=0)


# ------------------------------------------------------------------ loot
@prop(0.25)
def chest(m):
    W, H, D = 0.9, 0.5, 0.56
    m.box((0, H / 2 + 0.04, 0), (W, H, D), m='wood2', bev=0.02)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box((sx * (W / 2 - 0.03), H / 2 + 0.04, sz * (D / 2 - 0.03)), (0.1, H + 0.02, 0.1), m='tier', bev=0.015)
            m.ball((sx * (W / 2 - 0.08), 0.04, sz * (D / 2 - 0.08)), 0.05, n=8, m='tier')
        m.box((sx * 0.24, H / 2 + 0.04, 0), (0.07, H + 0.01, D + 0.02), m='tier', bev=0.008)
        m.torus((sx * (W / 2 + 0.02), 0.32, 0), 0.07, 0.015, rot=(0, 0, 90), n=10, k=4, m='tier')
    for y in (0.07, H + 0.02): m.box((0, y, 0), (W + 0.03, 0.06, D + 0.03), m='tier', bev=0.01)
    m.box((0, H + 0.045, 0), (W - 0.1, 0.01, D - 0.1), m='tierglow', bev=0)
    m.prism([(-0.08, 0.08), (0.08, 0.08), (0.08, -0.02), (0, -0.1), (-0.08, -0.02)], 0.04, c=(0, 0.42, D / 2 + 0.02), m='tier', bev=0.01)
    m.ball((0, 0.42, D / 2 + 0.045), (0.03, 0.03, 0.015), n=8, m='tierglow')
    m.part('lid', (0, H + 0.05, -D / 2))
    arc = [(C(a) * D / 2, S(a) * 0.2) for a in [i / 8 * PI for i in range(9)]]
    m.prism(arc, W, c=(0, H + 0.05, 0), rot=(0, 90, 0), m='wood2', bev=0.01, sharp=50)
    arc2 = [(x * 1.05, y * 1.1) for x, y in arc]
    for x in (-W / 2 + 0.03, -0.24, 0.24, W / 2 - 0.03): m.prism(arc2, 0.08, c=(x, H + 0.05, 0), rot=(0, 90, 0), m='tier', bev=0.008, sharp=50)
    m.box((0, H + 0.07, 0), (W + 0.03, 0.05, D + 0.03), m='tier', bev=0.01)
    m.ball((0, H + 0.26, 0), (0.08, 0.04, 0.06), n=8, m='tierglow')

@prop(0.1)
def potion(m):
    m.lathe([(0, 0), (0.07, 0), (0.1, 0.06), (0.09, 0.13), (0.035, 0.18), (0.035, 0.24), (0.045, 0.25), (0, 0.25)], n=12, m='potion', sharp=70)
    m.cyl((0, 0.24, 0), (0, 0.29, 0), 0.03, 0.035, n=8, m='wood3')

@prop(0.1)
def coin(m):
    for i in range(9):
        a = i * 2.4; r = 0.03 + i * 0.012
        m.cyl((S(a) * r, 0.0 + (8 - i) * 0.006, C(a) * r), (S(a) * r, 0.02 + (8 - i) * 0.006, C(a) * r), 0.06, n=10, m='gold')

@prop(0.2)
def giftbox(m):
    m.box((0, 0.12, 0), (0.5, 0.24, 0.34), m='card', bev=0.01); m.box((0, 0.23, 0), (0.52, 0.06, 0.36), m='card', bev=0.01)
    m.box((0, 0.13, 0), (0.05, 0.27, 0.37), m='pink'); m.box((0, 0.13, 0), (0.53, 0.27, 0.05), m='pink')
    for s in (-1, 1): m.torus((s * 0.06, 0.3, 0), 0.05, 0.015, rot=(90, 0, s * 30), n=10, k=4, m='pink')


# ------------------------------------------------------------------ held weapons
def haft(m, y0, y1, r=0.022, mm='wood'): m.cyl((0, y0, 0), (0, y1, 0), r, n=8, m=mm)

@prop(0.08, False)
def club(m):  # pineapple on a stick
    haft(m, -0.15, 0.6, 0.025)
    m.ball((0, 0.68, 0), (0.09, 0.13, 0.09), n=10, m='pine', jit=0.012, sharp=10)
    for i in range(6): m.spike((0, 0.78, 0), (S(i) * 0.5, 1, C(i) * 0.5), 0.16, 0.025, m='leaf')

@prop(0.08, False)
def cudgel(m):
    m.cyl((0, -0.15, 0), (0, 0.55, 0), 0.022, 0.06, n=8, m='wood', jit=0.006); m.ball((0, 0.56, 0), 0.06, n=8, m='wood')

@prop(0.08, False)
def spikedclub(m):
    m.cyl((0, -0.2, 0), (0, 0.75, 0), 0.03, 0.09, n=8, m='wood2', jit=0.01); m.ball((0, 0.76, 0), 0.09, n=8, m='wood2')
    for i in range(10):
        a = i * 2.4; y = 0.45 + i * 0.03; r = 0.06 + i * 0.003
        m.spike((S(a) * r, y, C(a) * r), (S(a), 0.2, C(a)), 0.1, 0.02, m='iron')

@prop(0.08, False)
def poker(m):
    haft(m, -0.15, 0.75, 0.014, 'dark'); m.spike((0, 0.75, 0), (0, 1, 0), 0.1, 0.02, m='dark'); m.spike((0, 0.68, 0), (0, 0.3, 1), 0.08, 0.015, m='dark')
    m.cyl((0, -0.12, 0), (0, 0.08, 0), 0.022, n=8, m='brass')

@prop(0.08, False)
def spear(m):
    haft(m, -0.7, 0.9, 0.018); m.cyl((0, 0.9, 0), (0, 1.15, 0), 0.04, 0, n=4, m='steel', sharp=10)
    for i in range(3): m.box((S(i * 2) * 0.04, 0.78, C(i * 2) * 0.04), (0.01, 0.16, 0.04), rot=(0, i * 120, 15), m='red' if i % 2 else 'yellow')

@prop(0.08, False)
def sword(m):
    haft(m, -0.12, 0.1, 0.02, 'leather'); m.ball((0, -0.14, 0), 0.03, n=6, m='gold')
    m.box((0, 0.11, 0), (0.04, 0.035, 0.24), m='gold', bev=0.01)
    m.prism([(-0.035, 0.12), (0.035, 0.12), (0.03, 0.85), (0, 0.97), (-0.03, 0.85)], 0.014, rot=(0, 90, 0), m='steel', bev=0.005)

@prop(0.08, False)
def dagger(m):
    haft(m, -0.08, 0.06, 0.018, 'black'); m.box((0, 0.07, 0), (0.03, 0.025, 0.12), m='dark')
    m.prism([(-0.025, 0.08), (0.025, 0.08), (0.02, 0.3), (0, 0.38), (-0.02, 0.3)], 0.012, rot=(0, 90, 0), m='magic')

@prop(0.1, False)
def hammer(m):
    haft(m, -0.3, 0.8, 0.028, 'dark'); m.cyl((0, -0.2, 0), (0, 0.2, 0), 0.034, n=8, m='leather')
    m.cyl((0, 0.85, -0.2), (0, 0.85, 0.2), 0.13, n=10, m='steel', bev=0.02)
    for z in (-0.12, 0.12): m.cyl((0, 0.85, z - 0.015), (0, 0.85, z + 0.015), 0.14, n=10, m='neon2')

@prop(0.08, False)
def axe(m):
    haft(m, -0.2, 0.7, 0.024)
    m.prism([(0, 0.5), (0.2, 0.42), (0.25, 0.58), (0.2, 0.74), (0, 0.66)], 0.03, rot=(0, -90, 0), m='steel', bev=0.008)

@prop(0.08, False)
def bow(m):
    pts = [(0, y, -0.22 * (y / 0.7) ** 2) for y in [i / 6 * 0.7 for i in range(-6, 7)]]
    m.tube(pts, [0.012 + 0.012 * (1 - abs(p[1]) / 0.7) for p in pts], n=6, m='wood2')
    m.cyl((0, -0.7, -0.22), (0, 0.7, -0.22), 0.004, n=3, m='cream')

@prop(0.06, False)
def pistol(m):
    m.box((0, 0, 0), (0.035, 0.12, 0.05), rot=(-15, 0, 0), m='dark', bev=0.006)
    m.box((0, 0.07, 0.07), (0.035, 0.045, 0.22), m='dark', bev=0.006)

@prop(0.08, False)
def staff(m):
    m.tube([(0, -0.8, 0), (0.02, -0.2, 0), (-0.02, 0.4, 0.01), (0, 0.8, 0)], 0.025, m='wood2')
    m.ball((0, 0.88, 0), 0.08, n=8, m='bone'); m.ball((0, 1.0, 0), 0.05, n=8, m='goo')

@prop(0.06, False)
def dynamite(m):
    m.cyl((0, -0.12, 0), (0, 0.12, 0), 0.03, n=8, m='red'); m.cyl((0, -0.02, 0), (0, 0.03, 0), 0.032, n=8, m='paper')
    m.tube([(0, 0.12, 0), (0.01, 0.17, 0), (0.03, 0.2, 0)], 0.006, n=4, m='cream'); m.ball((0.03, 0.21, 0), 0.02, n=6, m='fire')

@prop(0.08, False)
def jug(m):
    m.lathe([(0, -0.12), (0.08, -0.12), (0.11, -0.04), (0.09, 0.05), (0.035, 0.1), (0.035, 0.15), (0, 0.15)], n=10, m='clay', sharp=70)
    m.torus((0.07, 0.08, 0), 0.04, 0.012, rot=(90, 0, 0), n=8, k=4, m='clay')
    m.cyl((0, 0.12, 0), (0, 0.24, 0), 0.015, n=5, m='wood'); m.ball((0, 0.26, 0), 0.035, n=6, m='neon2')

@prop(0.06, False)
def grenade(m):
    m.ball((0, 0, 0), 0.08, n=10, m='dark'); m.cyl((0, 0.07, 0), (0, 0.11, 0), 0.025, n=6, m='brass'); m.ball((0, 0.14, 0), 0.02, n=6, m='fire')

@prop(0.05, False)
def shuriken(m):
    pts = [(C(i * PI / 4) * (0.1 if i % 2 == 0 else 0.03), S(i * PI / 4) * (0.1 if i % 2 == 0 else 0.03)) for i in range(8)]
    m.prism(pts, 0.01, rot=(90, 0, 0), m='dark')

@prop(0.15, False)
def plate(m):
    m.lathe([(0.04, -0.04), (0.4, -0.04), (0.42, 0), (0.4, 0.04), (0.04, 0.04), (0.04, -0.04)], n=16, m='dark')
    m.torus((0, 0, 0), 0.42, 0.03, n=16, k=4, m='fire')

@prop(0.06, False)
def torchstick(m):
    m.cyl((0, -0.2, 0), (0, 0.3, 0), 0.02, 0.035, n=6, m='wood'); m.cyl((0, 0.26, 0), (0, 0.36, 0), 0.045, n=6, m='char'); m.ball((0, 0.4, 0), (0.05, 0.08, 0.05), n=6, m='fire')


# ------------------------------------------------------------------ vehicles
@prop(0.8)
def dozer(m):
    """Goblin Murder Dozer."""
    for s in (-1, 1):
        x = s * 1.25
        m.box((x, 0.6, 0), (0.6, 1.0, 3.0), m='dark', bev=0.05)
        for z in (-1.5, 1.5): m.cyl((x - 0.3, 0.6, z), (x + 0.3, 0.6, z), 0.55, n=14, m='dark')
        for i in range(14):
            z = -1.5 + i * 3 / 13
            for y in (0.06, 1.14): m.box((x, y, z), (0.7, 0.08, 0.14), m='iron')
        for z in (-1.5, 1.5):
            for k in range(5):
                a = (k / 4 - 0.5) * PI * 0.9; sg = 1 if z > 0 else -1
                m.box((x, 0.6 + S(a) * 0.56, z + sg * C(a) * 0.56), (0.7, 0.14, 0.08), rot=(-sg * math.degrees(a), 0, 0), m='iron')
        for z in (-1.5, -0.75, 0, 0.75, 1.5): m.cyl((x + s * 0.28, 0.6, z), (x + s * 0.36, 0.6, z), 0.3 if abs(z) > 1 else 0.22, n=10, m='rust')
        m.box((x, 1.3, 0), (0.8, 0.08, 3.6), m='rust2', bev=0.02)
    m.box((0, 1.1, 0), (2.0, 0.8, 3.4), m='rust', bev=0.06)
    m.box((0, 1.55, -0.6), (2.6, 0.12, 2.2), m='wood2', bev=0.02)
    # boiler
    m.cyl((0, 2.1, -0.2), (0, 2.1, 1.7), 0.75, n=18, m='rust', bev=0.08)
    for z in (0.1, 0.75, 1.4): m.cyl((0, 2.1, z - 0.05), (0, 2.1, z + 0.05), 0.79, n=18, m='iron')
    m.cyl((0, 2.1, 1.7), (0, 2.1, 1.8), 0.45, n=14, m='ember'); m.torus((0, 2.1, 1.8), 0.47, 0.06, rot=(90, 0, 0), m='iron')
    for x in (-0.25, 0, 0.25): m.box((x, 2.1, 1.83), (0.05, 0.9, 0.05), m='dark')
    m.cyl((0.3, 2.6, 1.1), (0.3, 4.0, 1.0), 0.2, 0.16, n=10, m='dark'); m.cyl((0.3, 3.9, 1.0), (0.3, 4.25, 1.0), 0.18, 0.32, n=10, m='iron')
    m.mark('stack', (0.3, 4.3, 1.0))
    m.cyl((-0.4, 2.6, 0.4), (-0.4, 3.3, 0.4), 0.12, n=8, m='copper')
    for s in (-1, 1):
        m.tube([(s * 0.7, 2.2, 1.2), (s * 1.0, 2.3, 1.0), (s * 1.05, 1.6, 0.2), (s * 1.0, 1.5, -1.2)], 0.07, m='copper')
        m.box((s * 1.25, 2.0, -0.6), (0.06, 0.8, 2.0), rot=(0, 0, s * -8), m='rust2' if s > 0 else 'rust', bev=0.02)
        for i in range(5): m.spike((s * 1.3, 2.4, -1.4 + i * 0.4), (s * 0.5, 1, 0), 0.35, 0.06, m='iron')
        m.box((s * 1.1, 1.0, 2.1), (0.2, 0.25, 1.6), rot=(12, 0, 0), m='iron', bev=0.03)
        m.cyl((s * 0.9, 1.5, 1.6), (s * 1.1, 0.9, 2.5), 0.07, n=6, m='steel')
    m.box((0, 2.0, -1.7), (2.5, 0.8, 0.06), m='rust', bev=0.02)
    # bone ladder
    for x in (-0.3, 0.3): m.cyl((x, 0.3, -2.1), (x, 2.4, -1.75), 0.04, n=6, m='bone')
    for i in range(6):
        y = 0.5 + i * 0.33; z = -2.1 + (y - 0.3) / 2.1 * 0.35; m.cyl((-0.3, y, z), (0.3, y, z), 0.03, n=6, m='bone')
    m.box((0, 1.85, -0.9), (0.6, 0.5, 0.5), m='leather', bev=0.05)
    for x in (-0.3, 0.3): m.cyl((x, 1.6, -0.4), (x * 1.2, 2.4, -0.5), 0.03, n=6, m='iron'); m.ball((x * 1.2, 2.4, -0.5), 0.06, n=6, m='red')
    m.cyl((0.9, 1.6, -1.5), (0.9, 4.2, -1.5), 0.04, n=6, m='wood2')
    m.prism([(0, 0), (0.9, 0.1), (0.7, 0.3), (0.95, 0.5), (0, 0.6)], 0.03, c=(0.9, 3.5, -1.5), rot=(0, 90, 0), m='cloth')
    m.ball((0, 3.0, 0.6), (0.2, 0.22, 0.22), n=8, m='bone')
    m.mark('seat', (0, 1.6, -1.0)); m.mark('seat2', (0.7, 1.6, -1.2))
    m.part('drum', (0, 0.8, 2.8))
    m.cyl((-1.6, 0.8, 2.8), (1.6, 0.8, 2.8), 0.5, n=16, m='iron')
    for i in range(9):
        for k in range(6):
            a = k / 6 * 2 * PI + i * 0.5; x = -1.45 + i * 0.36
            m.spike((x, 0.8 + S(a) * 0.48, 2.8 + C(a) * 0.48), (0, S(a), C(a)), 0.35, 0.08, m='steel')

def moto(m, side=True):
    for nm, z, R in (('wf', 1.05, 0.42), ('wr', -0.8, 0.4)):
        m.part(nm, (0, R, z)); m.wheel((0, R, z), R, 0.2 if nm == 'wr' else 0.14, 'rubber', 'copper', spokes=8, n=18)
    m.part('main')
    for s in (-1, 1):
        m.cyl((s * 0.11, 0.42, 1.05), (s * 0.11, 1.15, 0.6), 0.03, n=6, m='chrome')
        m.tube([(s * 0.12, 0.4, -0.8), (s * 0.12, 0.3, -0.1), (s * 0.1, 0.35, 0.35), (s * 0.06, 1.05, 0.62)], 0.035, m='copper')
        m.tube([(s * 0.12, 0.4, -0.8), (s * 0.1, 0.8, -0.35), (s * 0.05, 1.0, 0.6)], 0.03, m='copper')
        m.tube([(0, 1.15, 0.6), (s * 0.25, 1.4, 0.55), (s * 0.4, 1.35, 0.3)], 0.022, m='chrome')
        m.cyl((s * 0.38, 1.36, 0.34), (s * 0.43, 1.33, 0.24), 0.03, n=6, m='leather')
        m.tube([(s * 0.2, 0.5, 0.2), (s * 0.28, 0.35, -0.2), (s * 0.3, 0.45, -1.2)], [0.04, 0.05, 0.07], m='rust')
    m.lathe([(0, -0.3), (0.16, -0.28), (0.22, -0.15), (0.22, 0.15), (0.16, 0.28), (0, 0.3)], c=(0, 0.58, 0.1), rot=(90, 0, 0), n=14, m='copper', sharp=70)
    for z in (-0.05, 0.25): m.torus((0, 0.58, z), 0.225, 0.02, rot=(90, 0, 0), n=14, k=4, m='brass')
    m.cyl((0, 0.75, 0.3), (0, 1.0, 0.35), 0.05, n=8, m='brass'); m.torus((0, 1.0, 0.35), 0.07, 0.015, n=8, k=4, m='red')
    m.box((0, 0.5, 0.4), (0.16, 0.12, 0.05), m='ember')
    m.ball((0, 0.98, 0.3), (0.14, 0.12, 0.28), n=10, m='patina')
    m.ball((0, 0.85, -0.35), (0.17, 0.07, 0.3), n=10, m='bone'); m.ball((0, 0.9, -0.5), (0.2, 0.1, 0.18), n=8, m='fur', jit=0.02)
    m.ball((0, 1.05, 0.75), 0.1, n=10, m='lamp'); m.torus((0, 1.05, 0.75), 0.1, 0.02, rot=(90, 0, 0), n=10, k=4, m='brass')
    m.mark('seat', (0, 0.88, -0.35)); m.mark('exhaust', (0.3, 0.45, -1.25))
    if side:
        with m.at((-0.85, 0, -0.3)):
            m.lathe([(0, -0.7), (0.25, -0.6), (0.36, -0.3), (0.36, 0.2), (0.25, 0.55), (0, 0.8)], c=(0, 0.55, 0), rot=(90, 0, 0), n=12, m='copper', sharp=70)
            m.cyl((0, 0.8, -0.1), (0, 0.92, -0.1), 0.3, n=12, m='black'); m.torus((0, 0.9, -0.1), 0.31, 0.04, n=12, k=4, m='brass')
            m.box((0, 1.1, -0.45), (0.55, 0.5, 0.1), rot=(-12, 0, 0), m='purple', bev=0.04)
            m.wheel((-0.45, 0.32, -0.1), 0.32, 0.14, 'rubber', 'copper', spokes=6)
            for z in (-0.3, 0.3): m.cyl((0.2, 0.4, z), (0.8, 0.4, z), 0.03, n=6, m='iron')
            m.mark('side', (0, 0.85, -0.1))

@prop(0.4)
def chopper(m): moto(m)

@prop(0.5)
def moabrig(m):
    moto(m, False)
    m.cyl((0, 0.45, -1.1), (0, 0.5, -1.8), 0.04, n=6, m='iron')
    m.box((0, 0.55, -2.6), (1.3, 0.1, 1.7), m='wood', bev=0.02)
    for s in (-1, 1):
        m.wheel((s * 0.75, 0.35, -2.6), 0.35, 0.16, 'rubber', 'iron', spokes=6)
        for z in (-2.0, -3.2): m.box((s * 0.55, 1.1, z), (0.1, 1.1, 0.1), m='wood2')
        m.box((s * 0.3, 1.0, -2.9), (0.06, 0.12, 2.4), rot=(-28, 0, 0), m='wood3')
    m.box((0, 0.95, -2.9), (0.6, 0.05, 2.4), rot=(-28, 0, 0), m='wood')
    m.box((0, 1.65, -2.0), (1.2, 0.08, 0.6), m='wood3', bev=0.01)
    m.box((0.62, 1.1, -2.6), (0.05, 0.6, 1.3), m='red'); m.box((-0.62, 1.1, -2.6), (0.05, 0.6, 1.3), m='red')
    for i in range(3): m.ball((-0.4 + i * 0.4, 0.8, -2.1), 0.18, n=8, m='dark')
    m.cyl((-0.4, 1.65, -2.2), (-0.45, 2.0, -2.25), 0.02, n=5, m='iron'); m.ball((-0.45, 2.0, -2.25), 0.05, n=6, m='red')
    m.mark('side', (0, 1.7, -2.0)); m.mark('drop', (0, 0.4, -4.0))

@prop(0.2)
def babybomb(m):
    m.box((0, 0.2, 0), (0.5, 0.06, 0.8), m='wood')
    for s in (-1, 1):
        for z in (-0.28, 0.28): m.wheel((s * 0.28, 0.12, z), 0.12, 0.06, n=8)
    for x in (-0.12, 0.12): m.ball((x, 0.38, 0), (0.13, 0.16, 0.13), n=8, m='clay')
    for i in range(4): m.cyl((-0.15 + i * 0.1, 0.3, -0.35), (-0.15 + i * 0.1, 0.3, -0.15), 0.04, n=6, m='red')
    m.ball((0, 0.58, 0), 0.06, n=6, m='fire')

def barrel_(m, x=0, y=0, z=0, s=1, mm='wood'):
    with m.at((x, y, z), s=s):
        m.lathe([(0, 0), (0.28, 0), (0.34, 0.25), (0.36, 0.45), (0.34, 0.65), (0.28, 0.9), (0, 0.9)], n=12, m=mm, sharp=50)
        for yy, r in ((0.15, 0.325), (0.45, 0.365), (0.75, 0.325)): m.cyl((0, yy - 0.03, 0), (0, yy + 0.03, 0), r, n=12, m='iron', caps=False)

@prop(0.3)
def barrel(m):
    barrel_(m)
    for i in (-1, 0, 1):
        for a in (-45, 45):
            with m.at((0, 0, 0), (0, i * 35, 0)): m.box((0, 0.6, 0.35), (0.14, 0.03, 0.02), rot=(0, 0, a), m='red')

@prop(0.3)
def drum(m):
    m.cyl((0, 0, 0), (0, 0.95, 0), 0.32, n=14, m='paint', bev=0.02)
    for y in (0.3, 0.65): m.torus((0, y, 0), 0.325, 0.015, n=14, k=4, m='rust')

@prop(0.3)
def firebarrel(m):
    m.lathe([(0, 0), (0.32, 0), (0.32, 0.95), (0.29, 0.95), (0.29, 0.8), (0, 0.8)], n=14, m='rust')
    for y in (0.3, 0.65): m.torus((0, y, 0), 0.325, 0.015, n=14, k=4, m='rust2')
    m.cyl((0, 0.8, 0), (0, 0.84, 0), 0.28, n=10, m='ember')
    for i in range(6): m.box((S(i) * 0.322, 0.3 + (i % 2) * 0.25, C(i) * 0.322), (0.06, 0.06, 0.02), rot=(0, math.degrees(i), 0), m='ember')
    m.mark('fire', (0, 0.9, 0))

@prop(0.5)
def cart(m):
    m.box((0, 0.6, 0), (1.5, 0.12, 2.0), m='wood', bev=0.02)
    for s in (-1, 1):
        m.box((s * 0.73, 0.85, 0), (0.06, 0.4, 2.0), m='wood2')
        for z in (-0.65, 0.65): m.wheel((s * 0.85, 0.35, z), 0.35, 0.1, 'iron', 'wood2', spokes=6, n=12)
        m.cyl((s * 0.5, 0.6, -1.0), (s * 0.5, 0.9, -1.7), 0.035, n=6, m='wood2')
    for x in (-0.36, 0.36):
        for z in (-0.45, 0.45): barrel_(m, x, 0.66, z, 0.95)
    m.ball((0.36, 1.55, -0.45), (0.14, 0.08, 0.14), n=8, m='goo'); m.ball((0.36, 1.65, -0.45), 0.04, n=6, m='potion')

def wheelchair_(m):
    for s in (-1, 1):
        m.wheel((s * 0.32, 0.3, -0.1), 0.3, 0.04, 'rubber', 'chrome', spokes=8, n=16)
        m.wheel((s * 0.25, 0.08, 0.32), 0.08, 0.04, 'rubber', 'chrome', n=8)
        m.tube([(s * 0.25, 0.1, 0.32), (s * 0.25, 0.48, 0.25), (s * 0.25, 0.48, -0.25), (s * 0.25, 0.98, -0.3), (s * 0.25, 0.98, -0.42)], 0.015, n=5, m='chrome')
        m.box((s * 0.27, 0.7, 0), (0.05, 0.04, 0.35), m='black'); m.cyl((s * 0.26, 0.48, 0.12), (s * 0.26, 0.7, 0.12), 0.012, n=4, m='chrome')
        m.box((s * 0.13, 0.12, 0.48), (0.16, 0.02, 0.14), m='black')
    m.box((0, 0.48, 0), (0.5, 0.05, 0.48), m='blue', bev=0.015); m.box((0, 0.75, -0.28), (0.5, 0.36, 0.04), rot=(-6, 0, 0), m='blue', bev=0.01)

@prop(0.3)
def wheelchair(m): wheelchair_(m)

@prop(0.5)
def train(m):
    for k in range(3):
        z = -k * 2.2
        m.box((0, 0.3, z), (1.7, 0.1, 1.6), m='wood3', bev=0.02)
        for s in (-1, 1):
            for dz in (-0.55, 0.55): m.wheel((s * 0.9, 0.25, z + dz), 0.25, 0.05, 'rubber', 'chrome', spokes=5, n=10)
            m.box((s * 0.4, 0.6, z - 0.1), (0.55, 0.08, 0.5), m='blue', bev=0.02); m.box((s * 0.4, 0.95, z - 0.36), (0.55, 0.6, 0.07), m='blue', bev=0.02)
            for dx in (-0.22, 0.22): m.box((s * 0.4 + dx, 0.45, z - 0.1), (0.04, 0.3, 0.45), m='chrome')
            m.mark(f's{k * 2 + (s > 0)}', (s * 0.4, 0.5, z - 0.05))
        if k < 2: m.cyl((0, 0.3, z - 0.8), (0, 0.3, z - 1.4), 0.04, n=6, m='iron')
    for s in (-1, 1): m.tube([(s * 0.7, 0.32, 0.8), (s * 0.4, 0.6, 1.8), (s * 0.3, 1.1, 2.6)], 0.025, n=5, m='gold')

@prop(0.3)
def shopcart(m):
    w, d = 0.28, 0.42
    for y in (0.5, 0.65, 0.8, 0.95):
        k = 0.85 + (y - 0.5) * 0.33
        pts = [(-w * k, y, -d), (w * k, y, -d), (w * k, y, d * k), (-w * k, y, d * k), (-w * k, y, -d)]
        m.tube(pts, 0.012, n=4, m='chrome', caps=False)
    for i in range(7):
        z = -d + i * d * 2 / 6
        for s in (-1, 1): m.cyl((s * w * 0.85, 0.5, z * 0.9), (s * w, 0.95, z), 0.008, n=3, m='chrome')
    m.box((0, 0.5, -0.02), (w * 1.7, 0.02, d * 1.8), m='grey')
    for s in (-1, 1):
        m.tube([(s * w, 0.95, -d), (s * w, 1.05, -d - 0.12)], 0.015, n=4, m='chrome')
        m.tube([(s * 0.22, 0.1, -d), (s * 0.2, 0.1, d * 0.8)], 0.015, n=4, m='chrome'); m.cyl((s * 0.22, 0.1, -d), (s * 0.24, 0.5, -d + 0.1), 0.015, n=4, m='chrome')
        for z in (-d, d * 0.8): m.wheel((s * 0.21, 0.06, z), 0.06, 0.04, n=8)
    m.cyl((-w, 1.05, -d - 0.12), (w, 1.05, -d - 0.12), 0.02, n=6, m='red')
    m.box((0, 0.8, 0.1), (0.45, 0.5, 0.4), rot=(5, 8, 0), m='ikea', bev=0.05); m.box((0.02, 0.85, -0.22), (0.42, 0.55, 0.3), rot=(-8, -5, 4), m='ikea', bev=0.05)
    m.ball((0, 1.1, 0), (0.25, 0.12, 0.3), n=8, m='blanket', jit=0.03)
    m.cyl((0.1, 1.1, 0.15), (0.1, 1.4, 0.15), 0.012, n=4, m='pink'); m.ball((0.1, 1.45, 0.15), (0.08, 0.09, 0.14), n=8, m='pink')
    m.tube([(0.1, 1.48, 0.25), (0.1, 1.6, 0.3), (0.1, 1.7, 0.25), (0.1, 1.75, 0.3)], 0.025, n=5, m='pink'); m.spike((0.1, 1.75, 0.32), (0, -0.6, 1), 0.08, 0.025, m='black')

@prop(0.8)
def redoubt(m):
    """The Speedbump: a wedge fortress of workbenches and gym racks."""
    L, W, H = 6.0, 4.0, 2.6
    m.prism([(-L / 2, 0), (L / 2, 0), (L / 2, H)], 0.15, c=(-W / 2, 0, 0), rot=(0, 90, 0), m='rust', bev=0.03)
    m.prism([(-L / 2, 0), (L / 2, 0), (L / 2, H)], 0.15, c=(W / 2, 0, 0), rot=(0, 90, 0), m='rust', bev=0.03)
    ang = math.degrees(math.atan2(H, L)); sl = math.hypot(H, L)
    with m.at((0, H / 2, 0), (ang, 0, 0)):
        for i in range(4):
            for j in range(3):
                m.box((-1.5 + i, 0, -sl / 3 + j * sl / 3), (0.96, 0.12, sl / 3 - 0.05), m=('steel', 'rust', 'grey', 'iron')[(i + j * 3) % 4], bev=0.02)
                m.rivets((-1.9 + i, 0.07, -sl / 3 + j * sl / 3 - 0.9), (-1.1 + i, 0.07, -sl / 3 + j * sl / 3 - 0.9), 4, 0.07, 'dark')
        for j in range(5): m.box((0, 0.12, -sl / 2 + 0.5 + j * 1.4), (W + 0.3, 0.12, 0.14), m='dark', bev=0.02)
        for i in range(8): m.spike((-1.75 + i * 0.5, 0.1, sl / 2 - 0.6), (0, 1, 0.6), 0.6, 0.08, m='steel')
    for s in (-1, 1):
        for z, h in ((-2.8, 2.5), (-1.0, 1.7), (0.8, 0.9)): m.box((s * (W / 2 + 0.12), h / 2, z), (0.14, h, 0.14), m='red', bev=0.02)
        for k in range(3): m.cyl((s * (W / 2 + 0.2 + k * 0.08), 0.6, -2.0), (s * (W / 2 + 0.26 + k * 0.08), 0.6, -2.0), 0.4, n=12, m='dark')
    m.box((0, H - 0.05, -L / 2), (W + 0.3, 0.2, 0.2), m='dark')
    m.prism([(-W / 2, 0), (W / 2, 0), (W / 2, 0.3), (-W / 2, 0.3)], 0.2, c=(0, 0, L / 2), m='iron')

@prop(0.2)
def spikes(m):
    m.box((0, 0.05, 0), (2.4, 0.1, 0.4), m='wood', bev=0.01)
    for i in range(12): m.spike((-1.1 + i * 0.2, 0.1, (i % 2 - 0.5) * 0.18), (0, 1, 0), 0.22, 0.05, n=4, m='dark')


# ------------------------------------------------------------------ dungeon furniture
@prop(0.2, False)
def sconce(m):  # mounts on a wall at z=0
    m.box((0, 0, 0.02), (0.16, 0.4, 0.04), m='iron', bev=0.01)
    m.tube([(0, -0.1, 0.03), (0, -0.12, 0.15), (0, 0, 0.25)], 0.02, n=5, m='iron')
    m.cyl((0, -0.15, 0.22), (0, 0.3, 0.32), 0.03, 0.05, n=6, m='wood2')
    m.lathe([(0.04, 0.25), (0.1, 0.38), (0.09, 0.39), (0.03, 0.27)], c=(0, 0, 0.32), n=8, m='iron')
    m.ball((0, 0.38, 0.32), (0.07, 0.05, 0.07), n=6, m='ember'); m.mark('fire', (0, 0.42, 0.32))

@prop(0.4)
def brazier(m):
    for i in range(3):
        a = i * 2.094; m.tube([(S(a) * 0.45, 0, C(a) * 0.45), (S(a) * 0.2, 0.5, C(a) * 0.2), (S(a) * 0.3, 0.95, C(a) * 0.3)], 0.035, n=5, m='iron')
    m.lathe([(0, 0.85), (0.3, 0.9), (0.5, 1.1), (0.52, 1.15), (0.46, 1.15), (0.4, 1.05), (0, 1.05)], n=14, m='iron')
    for i in range(7): m.rock((S(i * 2.4) * 0.25 * (i > 0), 1.1, C(i * 2.4) * 0.25 * (i > 0)), 0.12, m='ember' if i % 2 else 'coal')
    m.mark('fire', (0, 1.2, 0))

@prop(0.5)
def door(m):
    for i in range(6): m.box((-0.625 + i * 0.25, 1.2, 0), (0.24, 2.4 - abs(i - 2.5) * 0.06, 0.1), m='wood' if i % 2 else 'wood2', bev=0.015)
    for y in (0.5, 1.8): m.box((0, y, 0.06), (1.5, 0.12, 0.03), m='iron'); m.rivets((-0.65, y, 0.08), (0.65, y, 0.08), 7, 0.04, 'steel')
    m.torus((0.45, 1.15, 0.1), 0.09, 0.018, rot=(90, 0, 0), n=10, k=4, m='brass')
    for s in (-1, 1):
        for k in range(6): m.box((s * 0.95, 0.2 + k * 0.4, 0), (0.4 + (k % 2) * 0.1, 0.39, 0.4), m='stone' if k % 2 else 'stone2', bev=0.03)
    for k in range(7):
        a = k / 6 * PI; m.box((C(a) * 0.95, 2.3 + S(a) * 0.45, 0), (0.42, 0.4, 0.42), rot=(0, 0, math.degrees(a) - 90), m='stone' if k % 2 else 'stone2', bev=0.03)
    m.box((0, 2.45, -0.02), (1.6, 0.4, 0.08), m='wood2')

@prop(0.5)
def bossdoor(m):
    for s in (-1, 1):
        for i in range(5): m.box((s * (0.2 + i * 0.4), 2.0, 0), (0.39, 4.0, 0.2), m='wood2', bev=0.02)
        for y in (0.6, 2.0, 3.4): m.box((s * 1.0, y, 0.12), (2.0, 0.2, 0.05), m='iron'); m.rivets((s * 0.2, y, 0.15), (s * 1.8, y, 0.15), 6, 0.07, 'steel')
        m.torus((s * 0.4, 1.6, 0.18), 0.18, 0.035, rot=(90, 0, 0), n=12, k=4, m='gold')
        m.box((s * 2.35, 2.2, 0), (0.7, 4.4, 0.8), m='stone2', bev=0.05)
        m.box((s * 2.35, 0.25, 0), (0.9, 0.5, 1.0), m='stone', bev=0.05)
    m.box((0, 4.4, 0), (5.6, 0.8, 0.9), m='stone', bev=0.06)
    m.ball((0, 4.45, 0.5), (0.35, 0.38, 0.25), n=10, m='bone')
    for s in (-1, 1): m.ball((s * 0.13, 4.5, 0.72), 0.08, n=6, m='potion')
    m.box((0, 2.0, 0.11), (0.04, 4.0, 0.02), m='ember')

@prop(0.4)
def wc(m):
    m.box((0, 1.05, 0), (0.95, 2.1, 0.06), m='paint', bev=0.01)
    for s in (-1, 1): m.box((s * 0.52, 1.08, 0), (0.1, 2.16, 0.14), m='white')
    m.box((0, 2.18, 0), (1.14, 0.1, 0.14), m='white')
    m.box((0, 1.6, 0.035), (0.4, 0.25, 0.01), m='white'); m.ball((0, 1.66, 0.045), 0.035, n=6, m='black'); m.box((0, 1.56, 0.045), (0.07, 0.12, 0.01), m='black')
    m.ball((0.36, 1.0, 0.07), 0.04, n=6, m='brass')

@prop(1.0)
def gate(m):
    """Thirty-foot doors of the dungeon."""
    for s in (-1, 1):
        m.box((s * 1.8, 4.5, 0), (3.55, 9, 0.5), m='wood2', bev=0.05)
        for y in range(1, 9, 2): m.box((s * 1.8, y, 0.28), (3.5, 0.3, 0.1), m='iron', bev=0.03); m.rivets((s * 0.3, y, 0.35), (s * 3.3, y, 0.35), 8, 0.12, 'brass')
        m.box((s * 4.4, 5, 0), (1.6, 10, 1.6), m='stone2', bev=0.1)
        for y in (0.4, 3, 6, 9.6): m.box((s * 4.4, y, 0), (1.9, 0.6, 1.9), m='stone', bev=0.08)
        m.torus((s * 0.7, 3.2, 0.45), 0.4, 0.08, rot=(90, 0, 0), m='gold')
    m.box((0, 10.2, 0), (11, 1.6, 2.0), m='stone', bev=0.1)
    # kua-tin relief
    with m.at((0, 6.2, 0.3)):
        m.cyl((0, 0, -0.1), (0, 0, 0.1), 2.2, n=28, m='dark'); m.torus((0, 0, 0.1), 2.2, 0.15, rot=(90, 0, 0), n=28, m='gold')
        m.ball((0, 0.1, 0.15), (0.9, 1.4, 0.3), n=14, m='brass')
        for s in (-1, 1):
            m.ball((s * 0.45, 0.7, 0.4), 0.25, n=10, m='neon2')
            m.prism([(0.7, 0), (1.8, 0.6), (1.6, -0.6)], 0.15, c=(0, 0, 0.15), rot=(0, 0 if s > 0 else 180, 0), m='copper')
        m.prism([(-0.3, -1.1), (0.3, -1.1), (0.8, -1.9), (-0.8, -1.9)], 0.15, c=(0, 0, 0.15), m='copper')
        m.box((0, -0.1, 0.45), (0.7, 0.1, 0.1), m='black')
    m.box((0, 4.5, 0.26), (0.06, 9, 0.04), m='gloww')

@prop(0.6)
def stairwell(m):
    """The carved rim of a stairwell. The shaft itself is traced by js/well.js."""
    R = 2.2; r = m.rng
    for i in range(20):
        a = i / 20 * 2 * PI; w = 2 * PI * (R + 0.3) / 20
        m.box((S(a) * (R + 0.28), 0.07, C(a) * (R + 0.28)), (w - 0.03, 0.16 + r.uniform(0, 0.03), 0.6), rot=(0, math.degrees(a), 0), m='paint', bev=0.03)
        if i % 2 == 0: m.box((S(a) * (R + 0.28), 0.165, C(a) * (R + 0.28)), (0.22, 0.02, 0.06), rot=(0, math.degrees(a), 0), m='gloww')
    m.torus((0, 0.12, 0), R + 0.01, 0.05, n=40, k=5, m='iron')
    for i in range(4):
        a = i / 4 * 2 * PI + PI / 4; x, z = S(a) * (R + 0.75), C(a) * (R + 0.75)
        m.box((x, 0.2, z), (0.6, 0.4, 0.6), rot=(0, math.degrees(a), 0), m='paint', bev=0.04)
        m.cyl((x, 0.4, z), (x, 1.5, z), 0.2, 0.15, n=8, m='paint')
        m.lathe([(0.1, 1.45), (0.3, 1.62), (0.26, 1.66), (0.05, 1.55)], c=(x, 0, z), n=10, m='iron')
        m.ball((x, 1.75, z), 0.17, n=10, m='gloww')
        for k in range(4): b = k * PI / 2; m.spike((x + S(b) * 0.25, 1.62, z + C(b) * 0.25), (S(b) * 0.2, 1, C(b) * 0.2), 0.4, 0.04, n=4, m='iron')

@prop(0.5)
def portcullis(m):
    for i in range(11):
        x = -2.5 + i * 0.5; m.box((x, 3.6, 0), (0.12, 3.2, 0.12), m='iron'); m.spike((x, 2.0, 0), (0, -1, 0), 0.35, 0.08, n=4, m='iron')
    for y in (2.4, 3.2, 4.0, 4.8): m.box((0, y, 0), (5.2, 0.12, 0.16), m='iron')
    for s in (-1, 1): m.box((s * 3.0, 2.8, 0), (0.9, 5.6, 1.2), m='stone2', bev=0.06)
    m.box((0, 5.6, 0), (7, 1.0, 1.3), m='stone', bev=0.06)

@prop(0.4)
def neonsign(m):
    m.cyl((0, 0, 0), (0, 3.2, 0), 0.06, n=6, m='iron')
    m.prism([(-1.1, -0.4), (0.6, -0.4), (0.6, -0.7), (1.3, 0), (0.6, 0.7), (0.6, 0.4), (-1.1, 0.4)], 0.12, c=(0, 3.0, 0), m='black', bev=0.02)
    pts = [(-1.0, -0.32), (0.68, -0.32), (0.68, -0.55), (1.18, 0), (0.68, 0.55), (0.68, 0.32), (-1.0, 0.32), (-1.0, -0.32)]
    m.tube([(x, 3.0 + y, 0.09) for x, y in pts], 0.03, n=5, m='neon')
    for i in range(7): m.box((-0.85 + i * 0.22, 3.0, 0.08), (0.12, 0.3 - (i % 3) * 0.05, 0.03), m='neong')
    for i in range(8): m.ball((-1.0 + i * 0.22, 3.45, 0.07), 0.035, n=5, m='lamp')

@prop(0.4)
def crate(m):
    m.box((0, 0.45, 0), (0.9, 0.9, 0.9), m='wood3', bev=0.02)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * 0.42, 0.45, sz * 0.42), (0.1, 0.92, 0.1), m='wood2')
    for y in (0.05, 0.85):
        for s in (-1, 1): m.box((0, y, s * 0.44), (0.9, 0.1, 0.06), m='wood2'); m.box((s * 0.44, y, 0), (0.06, 0.1, 0.9), m='wood2')
    for s in (-1, 1): m.box((0, 0.45, s * 0.455), (1.05, 0.09, 0.03), rot=(0, 0, 45), m='wood')

@prop(0.3)
def dummy(m):
    m.cyl((0, 0, 0), (0, 0.1, 0), 0.4, 0.35, n=10, m='wood2'); m.cyl((0, 0, 0), (0, 1.7, 0), 0.05, n=6, m='wood')
    m.cyl((-0.6, 1.35, 0), (0.6, 1.35, 0), 0.04, n=6, m='wood')
    m.ball((0, 1.15, 0), (0.25, 0.38, 0.2), n=10, m='hay', jit=0.015); m.ball((0, 1.68, 0), 0.16, n=8, m='hay')
    m.torus((0, 1.52, 0), 0.1, 0.02, n=8, k=4, m='leather'); m.cyl((0, 1.2, 0.18), (0, 1.2, 0.21), 0.12, n=10, m='red')

@prop(0.4)
def bones(m):
    r = m.rng
    for i in range(14):
        a = r.uniform(0, 6.3); d = r.uniform(0, 0.6); b = r.uniform(0, 6.3); x, z = S(a) * d, C(a) * d; y = 0.04 + (0.6 - d) * 0.3
        m.cyl((x - S(b) * 0.2, y, z - C(b) * 0.2), (x + S(b) * 0.2, y + r.uniform(0, 0.1), z + C(b) * 0.2), 0.025, n=5, m='bone')
    for i in range(3):
        x, z = S(i * 2.1) * 0.3, C(i * 2.1) * 0.3
        m.ball((x, 0.2, z), (0.11, 0.11, 0.13), n=8, m='bone')
        for s in (-1, 1): m.ball((x + s * 0.045, 0.21, z + 0.11), 0.03, n=5, m='black')

@prop(0.8)
def bonepile(m):
    r = m.rng
    m.rock((0, 0.6, 0), (2.1, 1.5, 1.7), jit=0.15, sub=2, m='trash1', sharp=20)
    for i in range(170):
        a = r.uniform(0, 6.3); h = r.uniform(-0.2, 1); rr = (1 - h * h) ** 0.5
        p = Vector((S(a) * 2.2 * rr, 0.6 + h * 1.6, C(a) * 1.8 * rr)); d = Vector((r.uniform(-1, 1), r.uniform(-0.5, 1), r.uniform(-1, 1))).normalized() * 0.35
        if i % 4: m.cyl(p - d, p + d, 0.04, n=5, m='bone')
        else: m.ball(p, 0.16, n=6, m='bone')

@prop(0.6)
def rubble(m):
    r = m.rng
    for i in range(22):
        a = r.uniform(0, 6.3); d = r.uniform(0, 1.3); s = r.uniform(0.1, 0.4) * (1.3 - d * 0.6)
        if i % 3: m.rock((S(a) * d, s * 0.45, C(a) * d), (s * 1.2, s * 0.8, s), sub=1 if s < 0.25 else 2, jit=0.15, m='stone2' if i % 2 else 'trash3')
        else: m.box((S(a) * d, s * 0.3, C(a) * d), (s * 1.4, s * 0.6, s), rot=(r.uniform(-20, 20), r.uniform(0, 180), r.uniform(-20, 20)), m='rust2' if i % 2 else 'stone2', bev=0.02)

@prop(0.5)
def coal(m):
    r = m.rng
    m.rock((0, 0.2, 0), (1.3, 0.7, 1.1), jit=0.1, sub=2, m='coal')
    for i in range(30):
        a = r.uniform(0, 6.3); h = r.uniform(0, 1); rr = (1 - h * h) ** 0.5
        m.rock((S(a) * 1.3 * rr, 0.2 + h * 0.7, C(a) * 1.1 * rr), r.uniform(0.1, 0.22), m='coal')

@prop(0.4)
def fallen(m):  # a shrouded body
    m.ball((0, 0.14, 0), (0.36, 0.17, 0.95), n=12, m='blanket', jit=0.02, sharp=60)
    m.ball((0, 0.2, 0.7), (0.16, 0.14, 0.17), n=8, m='blanket'); m.ball((0, 0.2, 0.2), (0.3, 0.14, 0.4), n=8, m='blanket')
    m.cyl((0.3, 0.0, 0.1), (0.3, 0.012, 0.1), 0.55, n=12, m='blood')

@prop(0.3)
def corpse(m):
    m.ball((0, 0.15, 0), (0.5, 0.18, 0.4), n=10, m='trash1', jit=0.04)
    m.cyl((0, 0, 0), (0, 0.015, 0), 0.7, n=12, m='blood')
    for i in range(4): m.cyl((S(i * 1.7) * 0.2, 0.15, C(i * 1.7) * 0.2), (S(i * 1.7) * 0.75, 0.06, C(i * 1.7) * 0.6), 0.07, 0.04, n=6, m='trash1')

@prop(0.8)
def trash(m):
    r = m.rng
    m.rock((0, 0.3, 0), (2.5, 1.9, 2.2), jit=0.1, sub=3, m='trash1', sharp=80)
    for i in range(150):
        a = r.uniform(0, 6.3); h = r.uniform(-0.05, 1); rr = max(0, 1 - h * h) ** 0.5
        p = (S(a) * 2.45 * rr, max(0.15, 0.3 + h * 1.85), C(a) * 2.15 * rr); s = r.uniform(0.14, 0.36); k = i % 8
        rot = (r.uniform(-60, 60), r.uniform(0, 180), r.uniform(-60, 60))
        if k < 3: m.ball(p, (s * 1.2, s, s * 1.1), n=7, m=r.choice(['bag', 'bag', 'trash2']), jit=0.05)
        elif k == 3: m.box(p, (s * 1.6, s, s * 1.2), rot=rot, m='card')
        elif k == 4: m.rock(p, s, m=r.choice(['trash2', 'trash3', 'rust', 'paper']))
        elif k == 5: m.box(p, (s * 3, 0.04, s * 0.6), rot=rot, m=r.choice(['wood', 'wood3', 'rust']))
        elif k == 6: m.cyl(p, (p[0] + r.uniform(-.3, .3), p[1] + 0.3, p[2] + r.uniform(-.3, .3)), s * 0.4, n=6, m=r.choice(['steel', 'green', 'rust', 'grey']))
        else: m.torus(p, s * 0.9, s * 0.32, rot=rot, n=10, k=5, m='rubber')

@prop(0.3)
def bags(m):
    for i, (x, z, s) in enumerate(((0, 0, 0.4), (0.55, 0.2, 0.32), (0.2, -0.5, 0.3))):
        m.ball((x, s * 0.85, z), (s, s * 0.95, s), n=9, m='bag', jit=0.03); m.spike((x, s * 1.7, z), (0, 1, 0), 0.15, 0.07, m='bag')
    m.box((-0.5, 0.2, 0.3), (0.5, 0.4, 0.4), rot=(0, 25, 0), m='card', bev=0.01)

# ------------------------------------------------------------------ rooms
@prop(0.4)
def table(m):
    for i in range(4): m.box((0, 0.78, -0.36 + i * 0.24), (1.8, 0.07, 0.23), m='wood', bev=0.01)
    legs4(m, 1.6, 0.75, 0.76, 0.05); m.box((0, 0.25, 0), (1.6, 0.06, 0.08), m='wood2')

@prop(0.3)
def chair(m):
    m.box((0, 0.45, 0), (0.45, 0.05, 0.45), m='wood', bev=0.01); legs4(m, 0.38, 0.38, 0.45, 0.025)
    for s in (-1, 1): m.box((s * 0.19, 0.7, -0.2), (0.05, 0.5, 0.05), m='wood2')
    for y in (0.7, 0.88): m.box((0, y, -0.2), (0.42, 0.1, 0.03), m='wood')

@prop(0.2)
def stool(m):
    m.cyl((0, 0.55, 0), (0, 0.62, 0), 0.2, n=12, m='vinyl', bev=0.02); m.cyl((0, 0, 0), (0, 0.55, 0), 0.04, n=6, m='chrome'); m.cyl((0, 0, 0), (0, 0.04, 0), 0.2, n=10, m='chrome')

@prop(0.4)
def cot(m):
    for s in (-1, 1):
        m.cyl((s * 0.4, 0.4, -1), (s * 0.4, 0.4, 1), 0.025, n=6, m='iron')
        for z in (-0.8, 0.8): m.cyl((s * 0.4, 0.4, z), (-s * 0.4, 0, z), 0.02, n=5, m='iron')
    m.box((0, 0.42, 0), (0.8, 0.06, 1.95), m='canvas', bev=0.02); m.box((0, 0.47, 0.3), (0.84, 0.06, 1.3), m='blanket', bev=0.03)
    m.box((0, 0.5, -0.72), (0.5, 0.12, 0.32), m='cream', bev=0.05)

@prop(0.5)
def shelf(m):
    r = m.rng
    for s in (-1, 1): m.box((s * 0.8, 1.1, 0), (0.06, 2.2, 0.4), m='wood2')
    m.box((0, 1.1, -0.19), (1.6, 2.2, 0.03), m='wood2')
    for k in range(5):
        y = 0.1 + k * 0.52; m.box((0, y, 0), (1.6, 0.05, 0.4), m='wood')
        if k == 4: break
        x = -0.72
        while x < 0.65:
            if r.random() < 0.2:
                m.lathe([(0, 0), (0.06, 0), (0.08, 0.12), (0.03, 0.2), (0.03, 0.26), (0, 0.26)], c=(x + 0.08, y + 0.025, 0), n=8, m=r.choice(['potion', 'mana', 'goo', 'clay'])); x += 0.2
            else:
                w = r.uniform(0.04, 0.09); h = r.uniform(0.22, 0.36); m.box((x + w / 2, y + 0.025 + h / 2, 0), (w, h, 0.26), m=r.choice(['book1', 'book2', 'book3', 'leather', 'cream'])); x += w + 0.005

@prop(0.15)
def photo(m):
    m.cyl((0, 0.25, 0), (0, 0.25, 0.04), 0.2, n=16, m='gold'); m.cyl((0, 0.25, 0.04), (0, 0.25, 0.05), 0.16, n=16, m='book2')
    m.ball((0, 0.28, 0.05), (0.06, 0.07, 0.02), n=8, m='gold'); m.spike((0, 0.27, 0.06), (0, -0.5, 1), 0.05, 0.02, m='orange')
    for s in (-1, 1): m.prism([(0.03, -0.1), (0.14, 0.08), (0.12, -0.08)], 0.01, c=(0, 0.22, 0.055), rot=(0, 0 if s > 0 else 180, 0), m='gold')
    m.box((0, 0.03, 0.0), (0.2, 0.06, 0.12), m='wood2')

@prop(0.6)
def hearth(m):
    r = m.rng
    for s in (-1, 1):
        for k in range(5):
            w = 0.62 if k % 2 else 0.7
            m.box((s * 0.95, 0.16 + k * 0.31, 0), (w, 0.3, 0.8), m='hearths' if (k + s) % 2 else 'hearths2', bev=0.03, jit=0.008)
    for k in range(5): m.box((-0.9 + k * 0.45, 1.62, 0.05), (0.44, 0.26, 0.75), m='hearths2' if k % 2 else 'hearths', bev=0.03)
    m.box((0, 0.8, -0.3), (1.4, 1.6, 0.2), m='char'); m.box((0, 1.5, 0), (1.3, 0.05, 0.6), m='char')
    m.box((0, 1.84, 0.1), (2.9, 0.2, 1.05), m='wood2', bev=0.04)
    for k in range(8):  # chimney breast
        y = 2.1 + k * 0.32; n = 4 if k % 2 else 3; w = 2.0 / n
        for i in range(n): m.box((-1.0 + w * (i + 0.5), y, -0.12 + r.uniform(0, 0.03)), (w - 0.02, 0.3, 0.56), m=r.choice(['hearths', 'hearths2', 'hearths2']), bev=0.03)
    for i in range(5): m.box((-1.12 + i * 0.56, 0.05, 0.35), (0.55, 0.1, 1.3), m='hearths' if i % 2 else 'hearths2', bev=0.02)
    for i in range(4): m.cyl((-0.45, 0.22 + (i % 2) * 0.1, -0.1 + i * 0.1), (0.45, 0.25 + ((i + 1) % 2) * 0.08, 0.2 - i * 0.1), 0.07, n=6, m='char')
    for i in range(8): m.rock((r.uniform(-0.4, 0.4), 0.14, r.uniform(-0.1, 0.25)), 0.08, m='ember')
    for s in (-1, 1): m.box((s * 0.4, 0.25, 0.1), (0.04, 0.3, 0.5), m='iron'); m.ball((s * 0.4, 0.45, 0.35), 0.05, n=6, m='brass')
    for x, h in ((-1.1, 0.25), (-0.95, 0.15), (1.05, 0.2)): m.cyl((x, 1.94, 0.3), (x, 1.94 + h, 0.3), 0.04, n=6, m='cream'); m.ball((x, 1.98 + h, 0.3), (0.018, 0.04, 0.018), n=5, m='fire')
    m.lathe([(0, 0), (0.08, 0), (0.12, 0.15), (0.05, 0.3), (0.07, 0.36), (0, 0.36)], c=(0.6, 1.94, 0.25), n=10, m='clay')
    m.mark('fire', (0, 0.3, 0.1))

@prop(0.5)
def desk(m):
    m.box((0, 0.8, 0), (1.8, 0.08, 0.9), m='wood2', bev=0.02)
    for s in (-1, 1):
        m.box((s * 0.65, 0.38, 0), (0.45, 0.76, 0.8), m='wood', bev=0.02)
        for y in (0.2, 0.45, 0.65): m.ball((s * 0.65, y, 0.41), 0.025, n=5, m='brass')
    m.box((-0.5, 0.9, -0.1), (0.3, 0.12, 0.4), rot=(0, 15, 0), m='book1'); m.box((0.4, 0.845, 0.1), (0.4, 0.01, 0.3), rot=(0, -10, 0), m='paper')
    m.cyl((0.7, 0.84, -0.25), (0.7, 1.0, -0.25), 0.03, n=6, m='cream'); m.ball((0.7, 1.04, -0.25), (0.02, 0.04, 0.02), n=5, m='fire')

@prop(0.6)
def counter(m):
    m.box((0, 0.5, 0), (4.0, 1.0, 0.7), m='paint', bev=0.02); m.box((0, 1.03, 0.03), (4.1, 0.07, 0.85), m='steel', bev=0.02)
    m.box((0, 0.06, 0.36), (4.0, 0.12, 0.02), m='dark'); m.box((0, 0.7, 0.355), (4.0, 0.1, 0.02), m='yellow')
    m.box((-1.2, 1.17, 0), (0.4, 0.2, 0.35), m='dark', bev=0.02); m.box((-1.2, 1.38, -0.05), (0.35, 0.25, 0.04), rot=(-15, 0, 0), m='dark'); m.box((-1.2, 1.38, -0.025), (0.3, 0.2, 0.01), rot=(-15, 0, 0), m='screen')
    for i in range(3): m.cyl((1.0 + i * 0.15, 1.07, 0), (1.0 + i * 0.15, 1.25, 0), 0.04, 0.055, n=8, m='white')

@prop(0.4, False)
def screens(m):  # three wall screens, origin at bottom centre
    for i in (-1, 0, 1):
        m.box((i * 1.5, 0.5, 0), (1.42, 0.9, 0.08), m='black', bev=0.02); m.box((i * 1.5, 0.5, 0.042), (1.32, 0.8, 0.01), m='screen')
    m.mark('face', (0, 0.5, 0.05))

@prop(0.5)
def booth(m):
    m.box((0, 0.75, 0), (0.8, 0.05, 1.3), m='cream', bev=0.015); m.cyl((0, 0, 0), (0, 0.73, 0), 0.06, n=8, m='chrome'); m.cyl((0, 0, 0), (0, 0.04, 0), 0.3, n=10, m='chrome')
    for s in (-1, 1):
        m.box((s * 0.8, 0.22, 0), (0.5, 0.44, 1.3), m='dark'); m.box((s * 0.8, 0.48, 0), (0.52, 0.12, 1.3), m='vinyl', bev=0.04)
        m.box((s * 1.05, 0.8, 0), (0.14, 0.75, 1.3), rot=(0, 0, -s * 8), m='vinyl', bev=0.05)

@prop(0.8)
def playground(m):
    for x in (-1.5, 0, 1.5):
        for z in (-1, 1): m.cyl((x, 0, z), (x, 3.4, z), 0.07, n=8, m='blue')
    m.box((-0.75, 1.2, 0), (1.5, 0.1, 2), m='yellow', bev=0.02); m.box((0.75, 1.9, 0), (1.5, 0.1, 2), m='green', bev=0.02)
    for x, c in ((-0.75, 'red'), (0.75, 'orange')): m.cyl((x, 3.3, 0), (x, 4.1, 0), 1.3, 0.05, n=4, m=c, sharp=10)
    for i in range(6): m.cyl((-1.5 + i * 0.6, 1.2 if i < 3 else 1.9, -1), (-1.5 + i * 0.6, 2.9, -1), 0.03, n=5, m='red')
    m.tube([(1.5, 2.3, 0), (2.4, 2.2, 0.3), (2.9, 1.5, 1.0), (2.8, 0.7, 1.9), (2.3, 0.45, 2.6)], 0.42, n=10, m='red', caps=False)
    m.box((-0.75, 0.62, 1.9), (0.8, 0.06, 2.2), rot=(32, 0, 0), m='yellow')
    m.box((0, 0.15, 0), (3.4, 0.3, 2.4), m='blue', bev=0.05)
    r = m.rng
    for i in range(30): m.ball((r.uniform(-1.5, 1.5), 0.33, r.uniform(-1, 1)), 0.1, n=5, m=r.choice(['red', 'yellow', 'green', 'orange']))

def sidetable(m, h=0.8, mm='wood'):
    m.cyl((0, h - 0.05, 0), (0, h, 0), 0.45, n=16, m=mm, bev=0.01); m.cyl((0, 0, 0), (0, h - 0.05, 0), 0.05, n=8, m='dark'); m.cyl((0, 0, 0), (0, 0.05, 0), 0.28, n=10, m='dark')

@prop(0.3)
def meal(m):
    sidetable(m, mm='cream')
    m.lathe([(0, 0.8), (0.15, 0.8), (0.22, 0.83), (0, 0.82)], n=14, m='white'); m.ball((0, 0.83, 0), (0.14, 0.05, 0.14), n=8, m='rice'); m.ball((0.02, 0.87, 0), (0.1, 0.04, 0.1), n=8, m='food', jit=0.01)
    m.ball((0.25, 0.82, 0.15), (0.12, 0.02, 0.08), n=8, m='cookie'); m.cyl((-0.25, 0.8, -0.1), (-0.25, 0.95, -0.1), 0.04, 0.05, n=8, m='red')

@prop(0.3)
def cookies(m):
    sidetable(m)
    m.lathe([(0, 0.8), (0.15, 0.8), (0.22, 0.83), (0, 0.82)], n=14, m='white')
    for i in range(6): x, _, z = ring(6, 0.1)[i]; m.cyl((x, 0.82, z), (x, 0.845, z), 0.055, n=8, m='cookie')

@prop(0.3)
def fruit(m):
    sidetable(m, mm='gold')
    m.lathe([(0, 0.8), (0.15, 0.8), (0.28, 0.95), (0.26, 0.95), (0.14, 0.83), (0, 0.83)], n=12, m='hay')
    for i, c in enumerate(['red', 'green', 'orange', 'red', 'purple', 'green']):
        x, _, z = ring(6, 0.13)[i]; m.ball((x, 0.95, z), 0.08, n=8, m=c)
    m.tube([(-0.15, 1.02, 0), (0, 1.07, 0.05), (0.15, 1.02, 0)], [0.02, 0.035, 0.02], m='yellow')

@prop(0.3)
def toaster(m):
    sidetable(m, 0.9, 'steel')
    m.box((0, 1.03, 0), (0.36, 0.26, 0.22), m='chrome', bev=0.05)
    for z in (-0.05, 0.05): m.box((0, 1.162, z), (0.24, 0.01, 0.04), m='black'); m.box((0, 1.2, z), (0.16, 0.12, 0.025), m='mana')
    m.box((0.19, 1.05, 0), (0.04, 0.03, 0.06), m='black')

@prop(0.3)
def phone(m):
    m.box((0, 0.6, 0), (0.12, 1.2, 0.12), m='wood2'); m.box((0, 1.3, 0.08), (0.26, 0.5, 0.05), rot=(-20, 0, 0), m='black', bev=0.02)
    m.box((0, 1.31, 0.108), (0.22, 0.44, 0.01), rot=(-20, 0, 0), m='screen')

@prop(0.3)
def khakis(m):
    m.box((0, 0.05, 0), (0.45, 0.1, 0.35), m='khaki', bev=0.04); m.box((0.02, 0.13, 0), (0.42, 0.07, 0.33), rot=(0, 8, 0), m='khaki', bev=0.03)
    m.cyl((0.05, 0.165, 0.02), (0.05, 0.17, 0.02), 0.09, n=8, m='blood')

@prop(0.3)
def mailbox(m):
    m.box((0, 0.55, 0), (0.1, 1.1, 0.1), m='wood2'); m.box((0, 1.18, 0), (0.26, 0.16, 0.5), m='blue'); m.cyl((0, 1.26, -0.25), (0, 1.26, 0.25), 0.13, n=10, m='blue')
    m.box((0.14, 1.35, 0), (0.02, 0.25, 0.04), m='red'); m.box((0.14, 1.44, 0.06), (0.02, 0.08, 0.12), m='red')

@prop(0.5)
def sofa(m):
    m.box((0, 0.25, 0), (2.2, 0.3, 0.9), m='paint', bev=0.06); m.box((0, 0.65, -0.35), (2.2, 0.7, 0.25), m='paint', bev=0.1)
    for s in (-1, 1):
        m.box((s * 1.1, 0.45, 0), (0.28, 0.5, 0.95), m='paint', bev=0.1); m.box((s * 0.48, 0.46, 0.08), (0.94, 0.16, 0.7), m='paint', bev=0.06)
        for z in (-0.35, 0.35): m.cyl((s * 1.0, 0, z), (s * 1.0, 0.12, z), 0.03, 0.04, n=6, m='gold')

@prop(0.5)
def hostdesk(m):
    m.prism([(-1.3, 0), (1.3, 0), (1.4, 0.85), (-1.4, 0.85)], 0.7, m='wood2', bev=0.03)
    m.box((0, 0.88, 0), (2.9, 0.07, 0.85), m='black', bev=0.02); m.box((0, 0.45, 0.36), (2.4, 0.5, 0.03), m='paint')
    m.box((0, 0.75, 0.37), (2.7, 0.04, 0.03), m='tierglow'); m.cyl((0.8, 0.91, 0), (0.8, 1.03, 0), 0.05, n=8, m='white')

@prop(0.3)
def cushion(m):
    m.cyl((0, 0, 0), (0, 0.5, 0), 0.4, 0.35, n=14, m='gold', bev=0.02); m.ball((0, 0.58, 0), (0.42, 0.14, 0.42), n=12, m='velvet2')

@prop(0.5)
def tvcam(m):
    for i in range(3): a = i * 2.094; m.cyl((0, 1.2, 0), (S(a) * 0.5, 0, C(a) * 0.5), 0.025, n=5, m='dark')
    m.box((0, 1.4, 0), (0.3, 0.36, 0.6), m='grey', bev=0.03); m.cyl((0, 1.4, 0.3), (0, 1.4, 0.55), 0.1, 0.13, n=10, m='black'); m.cyl((0, 1.4, 0.55), (0, 1.4, 0.56), 0.1, n=10, m='glass')
    m.box((0, 1.68, -0.1), (0.25, 0.18, 0.2), m='black'); m.ball((0, 1.62, 0.25), 0.03, n=5, m='potion')

@prop(0.2, False)
def mexx(m):
    m.lathe([(0, -0.06), (0.15, -0.06), (0.3, -0.01), (0.3, 0.01), (0.15, 0.06), (0, 0.07)], n=20, m='black', sharp=60)
    m.torus((0, 0, 0), 0.3, 0.012, n=20, k=4, m='dark'); m.ball((0, 0, 0.3), 0.035, n=8, m='mana')

@prop(0.3, False)
def porthole(m):
    m.torus((0, 0, 0), 0.45, 0.07, rot=(90, 0, 0), n=20, m='brass'); m.cyl((0, 0, -0.02), (0, 0, 0.0), 0.42, n=20, m='screen')
    for i in range(8): m.ball((S(i * PI / 4) * 0.45, C(i * PI / 4) * 0.45, 0.07), 0.025, n=5, m='gold')

@prop(0.2, False)
def lamp(m):  # hanging lamp, origin at the bulb
    m.cyl((0, 0.3, 0), (0, 3, 0), 0.01, n=4, m='black'); m.lathe([(0.35, 0.05), (0.08, 0.3), (0.07, 0.32)], n=14, m='dark'); m.lathe([(0.07, 0.3), (0.34, 0.05)], n=14, m='lamp')
    m.ball((0, 0.1, 0), 0.08, n=8, m='lamp')

@prop(0.3)
def floorlamp(m):
    m.cyl((0, 0, 0), (0, 0.04, 0), 0.2, n=10, m='brass'); m.cyl((0, 0, 0), (0, 1.5, 0), 0.02, n=6, m='brass'); m.cyl((0, 1.4, 0), (0, 1.75, 0), 0.28, 0.18, n=12, m='lamp')

@prop(0.5)
def freezer(m):
    m.box((0, 1.2, 0), (2.4, 2.4, 2.0), m='steel', bev=0.03); m.box((0, 1.05, 1.01), (1.0, 2.0, 0.06), m='chrome', bev=0.02); m.box((0.38, 1.1, 1.07), (0.05, 0.3, 0.06), m='dark')

@prop(0.4)
def vending(m):
    m.box((0, 0.95, 0), (1.0, 1.9, 0.8), m='red', bev=0.03); m.box((-0.1, 1.15, 0.405), (0.65, 1.2, 0.02), m='screen')
    for k in range(5):
        for i in range(4): m.box((-0.33 + i * 0.15, 0.7 + k * 0.22, 0.42), (0.1, 0.14, 0.02), m=('yellow', 'green', 'orange', 'blue')[(i + k) % 4])
    m.box((0.36, 1.2, 0.41), (0.15, 0.4, 0.03), m='dark'); m.box((-0.1, 0.3, 0.41), (0.6, 0.2, 0.03), m='black')


# ------------------------------------------------------------------ workshop, gym, distillery, kennel
@prop(0.5)
def workbench(m):
    m.box((0, 0.9, 0), (2.2, 0.12, 1.0), m='wood', bev=0.02); legs4(m, 2.0, 0.8, 0.86, 0.06, 'iron'); m.box((0, 0.3, 0), (2.0, 0.05, 0.8), m='wood2')
    m.box((0, 1.5, -0.47), (2.2, 1.1, 0.05), m='wood3')
    for i in range(7): m.box((-0.9 + i * 0.3, 1.5 + (i % 2) * 0.15, -0.43), (0.05, 0.35, 0.03), rot=(0, 0, (i % 3 - 1) * 10), m='steel'); m.box((-0.9 + i * 0.3, 1.68 + (i % 2) * 0.15, -0.43), (0.14, 0.07, 0.05), m='iron')
    m.box((0.8, 1.05, 0.4), (0.2, 0.2, 0.3), m='blue', bev=0.02)
    m.torus((-0.5, 0.99, 0.1), 0.15, 0.04, n=10, k=4, m='brass'); m.box((0.1, 1.0, 0), (0.4, 0.08, 0.2), rot=(0, 20, 0), m='rust')

@prop(1.0)
def engine(m):
    m.box((0, 0.4, 0), (5, 0.8, 3), m='stone2', bev=0.08)
    m.cyl((-2.2, 2.2, 0), (1.6, 2.2, 0), 1.4, n=22, m='rust', bev=0.15)
    for x in (-1.6, -0.4, 0.8): m.cyl((x - 0.08, 2.2, 0), (x + 0.08, 2.2, 0), 1.46, n=22, m='iron')
    m.cyl((-1.2, 3.4, 0), (-1.2, 8, 0), 0.4, 0.32, n=12, m='dark'); m.cyl((0.4, 3.4, 0.3), (0.4, 4.4, 0.3), 0.35, 0.3, n=10, m='copper'); m.ball((0.4, 4.4, 0.3), 0.32, n=10, m='brass')
    m.cyl((-0.4, 1.8, 1.3), (-0.4, 1.8, 1.5), 0.5, n=14, m='ember'); m.torus((-0.4, 1.8, 1.5), 0.52, 0.08, rot=(90, 0, 0), m='iron')
    for x in (-1.5, 0.8): m.cyl((x, 2.8, 1.2), (x, 2.8, 1.35), 0.2, n=10, m='white'); m.torus((x, 2.8, 1.35), 0.2, 0.03, rot=(90, 0, 0), n=10, k=4, m='brass')
    m.tube([(0.4, 4.2, 0.3), (1.5, 4.2, 0.3), (2.2, 3.6, 0.6), (2.2, 2.4, 0.8)], 0.12, m='copper')
    m.cyl((2.2, 0.8, 0.8), (2.2, 2.4, 0.8), 0.35, n=12, m='iron', bev=0.05)
    m.mark('fire', (-0.4, 1.8, 1.6)); m.mark('spark', (2.3, 2.6, -0.6))
    m.part('fly', (2.6, 2.4, -0.6))
    m.torus((2.6, 2.4, -0.6), 1.5, 0.14, rot=(0, 0, 90), n=24, m='iron')
    for i in range(6): a = i * PI / 3; m.cyl((2.6, 2.4, -0.6), (2.6, 2.4 + S(a) * 1.5, -0.6 + C(a) * 1.5), 0.07, n=5, m='iron')
    m.cyl((1.6, 2.4, -0.6), (2.8, 2.4, -0.6), 0.25, n=10, m='brass')

@prop(0.4)
def anvil(m):
    m.cyl((0, 0, 0), (0, 0.5, 0), 0.3, 0.27, n=10, m='wood2'); m.box((0, 0.6, 0), (0.3, 0.2, 0.2), m='dark'); m.box((0, 0.78, 0), (0.6, 0.16, 0.24), m='iron', bev=0.02)
    m.cyl((0.3, 0.8, 0), (0.6, 0.84, 0), 0.09, 0.01, n=8, m='iron')

def dumbbell(m, x, y, z, s=1):
    m.cyl((x, y, z - 0.15 * s), (x, y, z + 0.15 * s), 0.02 * s, n=5, m='chrome')
    for k in (-1, 1): m.cyl((x, y, z + k * 0.1 * s), (x, y, z + k * 0.2 * s), 0.08 * s, n=6, m='dark', sharp=10)

@prop(0.4)
def rack(m):
    for s in (-1, 1): m.box((s * 1.0, 0.45, 0), (0.08, 0.9, 0.5), m='grey')
    for k, y in enumerate((0.4, 0.85)):
        m.box((0, y, 0), (2.1, 0.05, 0.4), m='grey')
        for i in range(6): dumbbell(m, -0.8 + i * 0.32, y + 0.1, 0, 0.8 + i * 0.08)

@prop(0.3)
def weights(m):
    for i in range(6): m.cyl((0.01 * (i % 2), i * 0.07, 0), (0.01 * (i % 2), i * 0.07 + 0.06, 0), 0.25, n=14, m='dark' if i % 3 else 'red', bev=0.01)
    for i in range(3): m.cyl((0.55, i * 0.07, 0.1), (0.55, i * 0.07 + 0.06, 0.1), 0.2, n=12, m='blue' if i == 2 else 'dark')
    dumbbell(m, -0.5, 0.1, 0.1, 1.3)

@prop(0.5)
def bench(m):
    m.box((0, 0.45, 0.2), (0.32, 0.1, 1.2), m='vinyl', bev=0.03)
    for z in (-0.3, 0.7): m.box((0, 0.2, z), (0.07, 0.4, 0.07), m='grey'); m.box((0, 0.03, z), (0.6, 0.06, 0.08), m='grey')
    for s in (-1, 1):
        m.box((s * 0.6, 0.6, -0.35), (0.08, 1.2, 0.08), m='grey')
        for k in range(2): m.cyl((s * (0.75 + k * 0.08), 1.25, -0.3), (s * (0.81 + k * 0.08), 1.25, -0.3), 0.24 - k * 0.04, n=14, m='dark')
    m.cyl((-1.1, 1.25, -0.3), (1.1, 1.25, -0.3), 0.02, n=6, m='chrome')

@prop(0.5)
def treadmill(m):
    m.box((0, 0.1, 0), (0.8, 0.2, 1.9), m='grey', bev=0.03); m.box((0, 0.205, 0.1), (0.6, 0.02, 1.6), m='rubber')
    for s in (-1, 1): m.cyl((s * 0.38, 0.2, -0.8), (s * 0.38, 1.25, -0.65), 0.04, n=6, m='grey'); m.cyl((s * 0.38, 1.1, -0.67), (s * 0.38, 1.1, -0.2), 0.025, n=6, m='black')
    m.box((0, 1.3, -0.65), (0.8, 0.3, 0.1), rot=(-30, 0, 0), m='dark', bev=0.02); m.box((0, 1.33, -0.6), (0.4, 0.18, 0.02), rot=(-30, 0, 0), m='screen')

@prop(0.4)
def bike(m):
    m.box((0, 0.04, 0), (0.5, 0.08, 1.1), m='dark'); m.cyl((0, 0.05, -0.2), (0, 0.85, -0.35), 0.04, n=6, m='grey'); m.cyl((0, 0.05, 0.3), (0, 1.1, 0.4), 0.04, n=6, m='grey')
    m.wheel((0, 0.4, 0.3), 0.25, 0.08, 'pink', 'chrome'); m.ball((0, 0.9, -0.38), (0.14, 0.05, 0.16), n=8, m='black')
    m.box((0, 1.15, 0.42), (0.2, 0.15, 0.2), m='white', bev=0.02); m.cyl((0, 1.22, 0.42), (0, 1.5, 0.42), 0.08, 0.11, n=10, m='pink'); m.cyl((0, 1.5, 0.42), (0, 1.54, 0.42), 0.11, n=10, m='white')
    m.cyl((-0.25, 1.1, 0.3), (0.25, 1.1, 0.3), 0.02, n=5, m='black')

def jug_(m, x, y, z, s=1.0):
    with m.at((x, y, z), s=s):
        m.lathe([(0, 0), (0.1, 0), (0.14, 0.1), (0.11, 0.22), (0.04, 0.28), (0.04, 0.34), (0, 0.34)], n=8, m='clay', sharp=70)
        m.cyl((0, 0.34, 0), (0, 0.38, 0), 0.03, n=5, m='wood3')

@prop(0.4)
def jugpile(m):
    m.box((0, 0.06, 0), (1.3, 0.12, 1.0), m='wood')
    for i in range(4):
        for j in range(3): jug_(m, -0.45 + i * 0.3, 0.12, -0.3 + j * 0.3)
    m.box((0, 0.52, 0), (1.0, 0.04, 0.7), m='wood3')
    for i in range(3):
        for j in range(2): jug_(m, -0.3 + i * 0.3, 0.54, -0.15 + j * 0.3)

@prop(0.8)
def still(m):
    m.cyl((0, 0, 0), (0, 0.6, 0), 0.9, n=12, m='stone2'); m.box((0, 0.3, 0.88), (0.5, 0.35, 0.1), m='ember')
    m.lathe([(0, 0.6), (0.8, 0.6), (1.0, 1.1), (0.9, 1.6), (0.4, 2.1), (0.25, 2.8), (0.1, 3.1), (0, 3.1)], n=16, m='copper', sharp=70)
    m.tube([(0, 3.05, 0), (0.5, 3.3, 0), (1.8, 2.6, 0), (1.9, 1.8, 0)], 0.08, m='copper')
    m.tube([(1.9 + S(i * 0.8) * 0.3, 1.8 - i * 0.04, C(i * 0.8) * 0.3) for i in range(30)], 0.04, n=5, m='copper')
    barrel_(m, 1.9, 0, 0, 0.9); m.mark('fire', (0, 0.3, 1.0))

@prop(0.6)
def vat(m):
    m.lathe([(0, 0), (1.4, 0), (1.6, 1.0), (1.5, 1.0), (1.4, 0.8), (0, 0.8)], n=18, m='wood2')
    for y, r in ((0.3, 1.47), (0.8, 1.57)): m.torus((0, y, 0), r, 0.03, n=18, k=4, m='iron')
    m.cyl((0, 0.8, 0), (0, 0.85, 0), 1.42, n=18, m='mash')

@prop(0.5)
def alchemy(m):
    m.box((0, 0.9, 0), (2.0, 0.1, 0.9), m='stone', bev=0.02); legs4(m, 1.8, 0.7, 0.86, 0.06)
    for i, c in enumerate(['goo', 'magic', 'mana', 'potion', 'pink']):
        x = -0.7 + i * 0.35; m.lathe([(0, 0), (0.1, 0), (0.12, 0.1), (0.03, 0.22), (0.03, 0.32), (0, 0.32)], c=(x, 0.95, (i % 2) * 0.2 - 0.1), n=8, m=c, sharp=70)

@prop(0.5)
def cage(m):
    W, H = 1.4, 1.5
    m.box((0, 0.05, 0), (W, 0.1, W), m='iron'); m.box((0, H, 0), (W, 0.08, W), m='iron')
    for i in range(7):
        t = -W / 2 + i * W / 6
        for s in (-1, 1): m.cyl((t, 0.1, s * W / 2), (t, H, s * W / 2), 0.018, n=4, m='iron'); m.cyl((s * W / 2, 0.1, t), (s * W / 2, H, t), 0.018, n=4, m='iron')
    m.box((0.3, 0.8, W / 2 + 0.03), (0.12, 0.14, 0.06), m='brass')

@prop(0.6)
def kennel(m):
    W, H, D = 2.4, 2.4, 2.4
    m.box((0, H / 2, -D / 2), (W, H, 0.15), m='stone2')
    for s in (-1, 1): m.box((s * W / 2, H / 2, 0), (0.15, H, D), m='stone2')
    for i in range(13): x = -W / 2 + i * W / 12; m.cyl((x, 0, D / 2), (x, H, D / 2), 0.02, n=4, m='steel')
    for y in (0.1, 1.2, H): m.box((0, y, D / 2), (W, 0.06, 0.06), m='steel')
    m.box((0, 0.05, -0.5), (1.2, 0.1, 0.9), m='hay'); m.cyl((0.7, 0, 0.6), (0.7, 0.1, 0.6), 0.18, 0.14, n=8, m='steel')

@prop(0.5)
def speaker(m):
    for k in range(2):
        y = 0.6 + k * 1.22; m.box((0, y, 0), (1.0, 1.2, 0.7), m='black', bev=0.03)
        for dy in (-0.28, 0.28): m.cyl((0, y + dy, 0.35), (0, y + dy, 0.38), 0.24, 0.2, n=12, m='grey'); m.cyl((0, y + dy, 0.38), (0, y + dy, 0.4), 0.08, n=8, m='dark')

@prop(0.3, False)
def disco(m):
    m.cyl((0, 0.5, 0), (0, 4, 0), 0.02, n=4, m='dark'); m.rock((0, 0, 0), 0.6, jit=0, sub=2, m='chrome', sharp=5)
    for i in range(10): m.box((S(i * 2.4) * 0.55 * C(i % 3 - 1), S(i % 3 - 1) * 0.5, C(i * 2.4) * 0.55 * C(i % 3 - 1)), (0.1, 0.1, 0.1), rot=(i * 30, i * 50, 0), m='neon' if i % 2 else 'neon2')

@prop(0.6)
def tent(m):
    m.prism([(-1.2, 0), (1.2, 0), (0, 1.7)], 2.4, m='paint', bev=0.03); m.prism([(-0.5, 0), (0.5, 0), (0, 1.1)], 0.02, c=(0, 0, 1.21), m='black')
    m.cyl((0, 0, 1.25), (0, 1.8, 1.25), 0.03, n=5, m='wood2')

@prop(0.3)
def bedroll(m):
    m.box((0, 0.05, 0), (0.8, 0.1, 1.9), m='paint', bev=0.04); m.cyl((-0.4, 0.15, -0.85), (0.4, 0.15, -0.85), 0.14, n=8, m='cream')


# ------------------------------------------------------------------ street
@prop(1.0)
def tree(m):
    """A bare winter street tree with one low limb a cat can sit on."""
    r = m.rng
    def jit(k): return Vector((r.uniform(-k, k), r.uniform(-k, k) * 0.5, r.uniform(-k, k)))
    def br(p, d, L, rad, depth):
        p = Vector(p); d = Vector(d).normalized(); n = 3 if depth < 2 else 2
        pts, rs = [p], [rad]
        for i in range(n):
            d = (d + jit(0.28) + Vector((0, 0.08, 0))).normalized()
            pts.append(pts[-1] + d * L / n); rs.append(rad * (1 - 0.55 * (i + 1) / n))
        m.tube(pts, rs, n=(9, 6, 4, 3, 3)[depth], caps=depth < 2, m='bark')
        if depth == 1 and d.y < 0.8: m.tube([q + Vector((0, rr * 0.75, 0)) for q, rr in zip(pts[:3], rs)], [rs[0] * 0.45, rs[1] * 0.5, 0.01], n=4, m='snow2')
        if depth >= 4: return
        kids = (5, 4, 3, 2)[depth]
        for i in range(kids):
            t = (0.55 if depth == 0 else 0.3) + (0.45 if depth == 0 else 0.7) * (i + r.random() * 0.6) / kids
            f = min(t, 0.999) * n; j = int(f); q = pts[j].lerp(pts[j + 1], f - j); rr = rs[j] + (rs[j + 1] - rs[j]) * (f - j)
            a = i * 2.4 + r.uniform(-0.5, 0.5); out = Vector((S(a), 0, C(a)))
            nd = d * (0.9 if depth == 0 else 1.0) + out * r.uniform(0.6, 1.1) + Vector((0, r.uniform(0.0, 0.4), 0))
            br(q, nd, L * r.uniform(0.5, 0.68) * (1.15 - t * 0.4), rr * 0.62, depth + 1)
    br((0, -0.2, 0), (0.03, 1, 0), 4.6, 0.3, 0)
    for i in range(5):
        a = i * 1.26; m.tube([(S(a) * 0.1, 0.4, C(a) * 0.1), (S(a) * 0.3, 0.08, C(a) * 0.3), (S(a) * 0.5, -0.05, C(a) * 0.5)], [0.14, 0.1, 0.05], n=5, m='bark')
    m.tube([(0, 2.5, 0), (0.7, 2.88, 0.25), (1.3, 2.98, 0.42), (2.1, 3.25, 0.6)], [0.15, 0.12, 0.1, 0.05], n=7, m='bark'); m.mark('perch', (1.3, 3.08, 0.42))
    br((2.0, 3.2, 0.58), (1, 0.6, 0.3), 1.2, 0.05, 3)

@prop(0.5)
def streetlamp(m):
    m.cyl((0, 0, 0), (0, 0.6, 0), 0.18, 0.12, n=8, m='dark'); m.cyl((0, 0.6, 0), (0, 5.5, 0), 0.09, 0.06, n=8, m='dark')
    m.tube([(0, 5.4, 0), (0, 5.9, 0.3), (0, 6.0, 1.4)], 0.05, m='dark'); m.box((0, 5.98, 1.6), (0.3, 0.12, 0.7), m='dark', bev=0.03); m.box((0, 5.91, 1.6), (0.22, 0.03, 0.55), m='lamp')
    m.mark('light', (0, 5.8, 1.6))

@prop(0.6)
def car(m):
    m.box((0, 0.62, 0), (1.8, 0.6, 4.3), m='paintm', bev=0.15, seg=2)
    m.prism([(-1.3, 0), (1.1, 0), (0.6, 0.55), (-0.9, 0.55)], 1.55, c=(0, 0.9, -0.2), rot=(0, -90, 0), m='glass', bev=0.05)
    m.box((0, 1.46, -0.35), (1.45, 0.06, 1.5), m='paintm', bev=0.03); m.box((0, 1.52, -0.35), (1.3, 0.08, 1.3), m='snow', bev=0.04)
    for s in (-1, 1):
        for z in (-1.35, 1.35): m.wheel((s * 0.85, 0.34, z), 0.34, 0.24, 'rubber', 'chrome')
        m.box((s * 0.6, 0.7, 2.15), (0.4, 0.14, 0.04), m='white'); m.box((s * 0.65, 0.72, -2.15), (0.35, 0.14, 0.04), m='red')

@prop(0.3)
def stopsign(m):
    m.cyl((0, 0, 0), (0, 2.4, 0), 0.03, n=6, m='grey')
    m.prism([(C(i * PI / 4 + PI / 8) * 0.4, S(i * PI / 4 + PI / 8) * 0.4) for i in range(8)], 0.03, c=(0, 2.3, 0.05), m='red')
    for i in range(4): m.box((-0.21 + i * 0.14, 2.3, 0.07), (0.09, 0.18, 0.01), m='white')

@prop(0.4)
def bikerack(m):
    for i in range(3):
        x = -0.8 + i * 0.8; m.tube([(x, 0, -0.3), (x, 0.8, -0.3), (x, 0.9, 0), (x, 0.8, 0.3), (x, 0, 0.3)], 0.03, m='steel')
    with m.at((-0.65, 0, 0)):
        for z in (-0.5, 0.5): m.wheel((0, 0.33, z), 0.33, 0.04, 'rubber', 'steel', spokes=8, n=14)
        m.tube([(0, 0.33, -0.5), (0, 0.35, 0), (0, 0.8, 0.35), (0, 0.8, -0.15), (0, 0.35, 0)], 0.02, n=4, m='teal'); m.cyl((0, 0.33, 0.5), (0, 1.0, 0.3), 0.02, n=4, m='teal')
        m.cyl((-0.25, 1.0, 0.3), (0.25, 1.0, 0.3), 0.015, n=4, m='black'); m.box((0, 0.88, -0.18), (0.12, 0.05, 0.25), m='black')
    with m.at((1.5, 0, 0)):
        for z in (-0.55, 0.55): m.wheel((0, 0.22, z), 0.22, 0.1, n=10)
        m.ball((0, 0.55, -0.3), (0.2, 0.25, 0.45), n=10, m='orange'); m.box((0, 0.82, -0.3), (0.28, 0.08, 0.6), m='black', bev=0.03)
        m.cyl((0, 0.25, 0.5), (0, 1.05, 0.4), 0.06, n=6, m='orange'); m.cyl((-0.3, 1.05, 0.4), (0.3, 1.05, 0.4), 0.02, n=4, m='black'); m.box((0, 0.22, 0.55), (0.2, 0.3, 0.2), m='yellow')

@prop(0.3)
def hydrant(m):
    m.lathe([(0, 0), (0.18, 0), (0.14, 0.1), (0.13, 0.6), (0.16, 0.62), (0.1, 0.75), (0, 0.8)], n=10, m='yellow'); m.cyl((-0.22, 0.45, 0), (0.22, 0.45, 0), 0.06, n=8, m='yellow')

@prop(0.5)
def pillar(m):
    m.box((0, 0.25, 0), (1.2, 0.5, 1.2), m='stone2', bev=0.05)
    for k in range(6): m.cyl((0, 0.5 + k * 0.8, 0), (0, 1.28 + k * 0.8, 0), 0.45, n=10, m='stone' if k % 2 else 'stone2', bev=0.03)
    m.box((0, 5.5, 0), (1.2, 0.45, 1.2), m='stone2', bev=0.05)


if __name__ == '__main__':
    import dressing; dressing.register(sys.modules[__name__])
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    merge = '--merge' in args; args = [a for a in args if a != '--merge']
    out = args[0] if args else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/dungeon-crawler-carl/assets/props.bin')
    models = []
    for i, (name, (f, ao, ground)) in enumerate(REG.items()):
        if args[1:] and name not in args[1:]: continue
        m = Model(name, ao, seed=i + 1); f(m); bake(m, rays=12, ground=ground); models.append(m)
        print(f'{name}: {sum(len(p["f"]) for p in m.parts.values()) // 3}', flush=True)
    save(models, out, merge)
