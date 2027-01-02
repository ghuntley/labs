# City, nature, vehicles and set pieces modelled in Blender.
import math
from mathutils import Vector, noise
from bkit import prop, M, T, X, Card
from kitlist import cell
from props_home import WAL, OAK, PINE, DARKW, WHITE, CREAM, BLACK, RUBBER, CHROME, BRASS, IRON, STEEL, PAPER, LINEN, GLASS, WARM, COOL, SCREEN, DYE, DYEV, DYEF, BOOKS, legs

CONC = T('concrete', '#6a6864'); STONE = T('rock', '#7a746a'); ASH = T('ash', '#2a2a2c'); RUST = T('rust')

# ------------------------------------------------------------------ bars, shops, labs
@prop('bar')
def _(p):
    p.box(T('panel', '#3a2014'), 0, 0, 0, 4.0, 1.05, 0.6); p.box(WAL, 0, 1.05, 0.05, 4.2, 0.07, 0.8, bev=0.02); p.rod(BRASS, (-2, 0.2, 0.45), (2, 0.2, 0.45), 0.025)
    for i in range(5): p.box(DARKW, -1.6 + i * 0.8, 0.3, 0.305, 0.6, 0.6, 0.02)
    for i in range(3): p.rod(CHROME, (0.5 + i * 0.12, 1.12, -0.1), (0.5 + i * 0.12, 1.4, -0.1), 0.02); p.box(BLACK, 0.5 + i * 0.12, 1.4, -0.1, 0.03, 0.12, 0.03)
    for i in range(5): p.cyl(M('#c8a060', rough=0.1, emis=0.2), -1.6 + i * 0.7, 1.12, 0.2, 0.035, 0.12, seg=8)
@prop('backbar')
def _(p):
    p.box(DARKW, 0, 0, 0, 4.0, 1.0, 0.5); p.box(M('#30343a', rough=0.1, metal=1), 0, 1.0, -0.22, 3.8, 1.4, 0.03, bev=0)
    cols = [M(c, rough=0.1, emis=0.35) for c in ('#a06020', '#306030', '#c0c8c0', '#702020', '#c09030')]
    for j in range(3):
        y = 1.0 + j * 0.45; p.box(WAL, 0, y, -0.08, 3.8, 0.03, 0.26, bev=0); p.box(M('#ffb060', emis=3), 0, y - 0.02, 0.03, 3.7, 0.015, 0.02, bev=0)
        for i in range(16): p.lathe(p.rng.choice(cols), [(0.04, 0), (0.04, 0.18), (0.015, 0.24), (0.015, 0.3)], -1.75 + i * 0.233, y + 0.03, -0.08, seg=6)
@prop('booth')
def _(p):
    L = T('leather', '#6a1a18')
    for s in (-1, 1):
        p.box(DARKW, 0, 0, s * 0.85, 1.4, 0.35, 0.5); p.soft(L, 0, 0.35, s * 0.82, 1.4, 0.14, 0.55); p.soft(L, 0, 0.4, s * 1.1, 1.4, 0.8, 0.16, r=0.06)
    p.box(WAL, 0, 0.72, 0, 1.3, 0.05, 0.75); p.cyl(IRON, 0, 0, 0, 0.05, 0.72); p.cyl(M('#ff8030', emis=6), 0, 0.77, 0, 0.04, 0.08, seg=8)
@prop('pooltable')
def _(p):
    p.box(WAL, 0, 0.6, 0, 2.5, 0.22, 1.4, bev=0.03); p.box(T('velvet', '#1e5a3a'), 0, 0.82, 0, 2.25, 0.01, 1.15, bev=0)
    for sx in (-1, 1):
        for sz in (-1, 1): p.box(WAL, sx * 1.05, 0, sz * 0.5, 0.16, 0.6, 0.16)
    for i, c in enumerate(('#e0e0d0', '#c02020', '#e0b020', '#2040a0', '#101010')): p.ball(M(c, rough=0.15), p.rng.uniform(-0.9, 0.9), 0.86, p.rng.uniform(-0.4, 0.4), 0.03, sub=1)
@prop('jukebox')
def _(p):
    p.box(WAL, 0, 0, 0, 0.9, 1.1, 0.6, bev=0.03); p.cyl(WAL, 0, 1.1, -0.3, 0.45, 0.6, rx=90, seg=16)
    p.torus(M('#ff8030', emis=5), 0, 1.1, 0.31, 0.4, 0.03, arc=180, seg=12); p.box(M('#ffc060', emis=3), 0, 0.8, 0.305, 0.5, 0.3, 0.01, bev=0)
    for s in (-1, 1): p.rod(M('#ff3060', emis=5), (s * 0.4, 0.1, 0.31), (s * 0.4, 1.1, 0.31), 0.03)
@prop('neon', wall=1)
def _(p):
    p.ground = False; p.aodist = 0; N = M('#808080', emis=10, dye=1)
    p.box(BLACK, 0, -0.35, 0.02, 1.8, 0.7, 0.04, bev=0)
    p.tube(N, [(-0.8, -0.28, 0.07), (0.8, -0.28, 0.07), (0.8, 0.28, 0.07), (-0.8, 0.28, 0.07), (-0.8, -0.28, 0.07)], 0.018, seg=5)
    p.tube(N, [(-0.6 + i * 0.1, 0.14 * (1 if i % 2 else -1) * (0.6 + 0.4 * ((i * 7) % 3) / 2), 0.07) for i in range(13)], 0.018, seg=5)
@prop('stage')
def _(p):
    p.box(T('oldboards', '#4a3020'), 0, 0, 0, 5, 0.5, 3); 
    for x in (-1.8, 1.8): p.box(BLACK, x, 0.5, -0.8, 0.7, 0.9, 0.4); p.cyl(M('#3a3a3a'), x, 0.9, -0.6, 0.22, 0.01, rx=90)
    p.cyl(M('#8a1a1a', rough=0.3), 0, 0.8, -1.0, 0.3, 0.4, rx=90, seg=14); p.cyl(CHROME, 0.5, 1.0, -0.7, 0.18, 0.15); p.cyl(BRASS, -0.6, 1.6, -0.8, 0.25, 0.01); p.rod(CHROME, (-0.6, 0.5, -0.8), (-0.6, 1.6, -0.8), 0.01)
    p.rod(CHROME, (0.6, 0.5, 0.8), (0.6, 2.0, 0.8), 0.012); p.ball(BLACK, 0.6, 2.03, 0.83, 0.035, sub=1)
@prop('tattoochair')
def _(p):
    L = T('leather', '#1e1e22')
    p.cyl(CHROME, 0, 0, 0, 0.3, 0.05, seg=14); p.cyl(CHROME, 0, 0, 0, 0.07, 0.5)
    p.soft(L, 0, 0.5, 0, 0.6, 0.14, 0.6); p.soft(L, 0, 0.6, -0.42, 0.6, 0.8, 0.14, rx=-25); p.soft(L, 0, 0.3, 0.55, 0.5, 0.12, 0.6, rx=30)
    for s in (-1, 1): p.soft(L, s * 0.38, 0.75, 0, 0.12, 0.06, 0.5, r=0.02, cuts=1); p.rod(CHROME, (s * 0.38, 0.55, 0), (s * 0.38, 0.75, 0), 0.015)
    p.box(STEEL, 0.85, 0.9, 0.1, 0.45, 0.02, 0.35); p.rod(CHROME, (0.85, 0, 0.1), (0.85, 0.9, 0.1), 0.02); p.cyl(CHROME, 0.85, 0, 0.1, 0.2, 0.03)
    for i, c in enumerate(('#101010', '#c02020', '#6020a0', '#2060c0', '#e0c020')): p.cyl(M(c, rough=0.2), 0.7 + i * 0.07, 0.92, 0.05, 0.02, 0.09, seg=6)
    p.box(STEEL, 0.85, 0.92, 0.2, 0.25, 0.12, 0.12)
@prop('flash', wall=1)
def _(p):
    p.ground = False; p.aodist = 0; R = p.rng
    for i in range(4):
        x = (i - 1.5) * 0.7; p.box(BLACK, x, 0, 0.01, 0.62, 0.85, 0.02, bev=0); p.box(M('#d8c8a0'), x, 0.04, 0.022, 0.54, 0.77, 0.005, bev=0)
        for k in range(6):
            c = M(R.choice(('#b02020', '#206040', '#204080', '#d09020', '#151515'))); cx, cy = x + (k % 2 - 0.5) * 0.25, 0.18 + (k // 2) * 0.25
            p.prism(c, [(math.cos(a * 0.628) * (0.09 if a % 2 else 0.05), math.sin(a * 0.628) * (0.09 if a % 2 else 0.05)) for a in range(10)], 0.005, cx, cy, 0.027)
@prop('inkspill', flat=1)
def _(p):
    p.aodist = 0; p.prism(M('#3a1060', rough=0.08), [(math.cos(a / 16 * 6.283) * (0.7 + 0.3 * math.sin(a * 2.3) + 0.2 * math.sin(a * 5.1)), math.sin(a / 16 * 6.283) * (0.6 + 0.25 * math.sin(a * 3.1))) for a in range(16)], 0.01, 0, 0.006, 0, rx=-90)
@prop('recordbin')
def _(p):
    p.box(PINE, 0, 0, 0, 1.8, 0.7, 0.7); R = p.rng
    for k in range(5):
        for i in range(6): p.box(M(R.choice(('#8a2a2a', '#2a4a7a', '#c8a040', '#202020', '#d0c8b0', '#3a6a4a'))), -0.72 + k * 0.36, 0.7, -0.28 + i * 0.11, 0.31, 0.31, 0.012, bev=0, rx=-12)
@prop('shopshelf')
def _(p):
    p.box(M('#b8b8b0', metal=0.3), 0, 0, 0, 2.4, 1.8, 0.1, bev=0); R = p.rng
    cols = [M(c, rough=0.5) for c in ('#b03028', '#d0a030', '#30609a', '#4a8a40', '#d8d0c0', '#c06020')]
    for j in range(4):
        y = 0.1 + j * 0.42
        for s in (-1, 1):
            p.box(M('#b8b8b0', metal=0.3), 0, y, s * 0.25, 2.4, 0.03, 0.4, bev=0)
            for i in range(8): p.box(cols[(i // 2 + j * 3 + s) % 6], -1.05 + i * 0.3, y + 0.03, s * 0.25, 0.26, R.uniform(0.18, 0.32), 0.3, bev=0)
@prop('labbench')
def _(p):
    p.box(M('#c8ccc8', metal=0.2), 0, 0, 0, 2.4, 0.88, 0.8); p.box(M('#1c1e20', rough=0.3), 0, 0.88, 0, 2.5, 0.05, 0.9)
    for i in range(4): p.box(M('#a8aca8', metal=0.2), -0.9 + i * 0.6, 0.1, 0.405, 0.55, 0.7, 0.02); p.box(CHROME, -0.7 + i * 0.6, 0.6, 0.425, 0.02, 0.12, 0.02, bev=0)
    for i in range(5): p.lathe(M(('#40c0a0', '#c08030', '#5080e0')[i % 3], emis=0.8, rough=0.1), [(0.05, 0), (0.05, 0.06), (0.02, 0.12), (0.02, 0.18)], -0.9 + i * 0.16, 0.93, 0.1, seg=8)
    p.box(CREAM, 0.6, 0.93, -0.1, 0.6, 0.4, 0.45, bev=0.02); p.box(M('#40ff90', emis=3), 0.5, 1.1, 0.127, 0.25, 0.15, 0.01, bev=0)
    p.box(STEEL, 0, 1.5, -0.35, 2.4, 0.03, 0.25, bev=0)
    for s in (-1, 1): p.rod(STEEL, (s * 1.15, 0.93, -0.4), (s * 1.15, 1.5, -0.4), 0.015)
    for i in range(8): p.cyl(M('#8a8a80', rough=0.2), -1 + i * 0.28, 1.53, -0.35, 0.05, 0.14, seg=8)
@prop('server')
def _(p):
    p.box(M('#8a8c88', metal=0.4), 0, 0, 0, 0.9, 2.0, 0.7, bev=0.02)
    for j in range(6):
        p.box(M('#2a2c2e'), 0, 0.2 + j * 0.28, 0.355, 0.75, 0.22, 0.02, bev=0)
        for i in range(4): p.box(M(('#ff4020', '#40ff60', '#ffc040')[(i + j) % 3], emis=5), -0.28 + i * 0.08, 0.3 + j * 0.28, 0.368, 0.03, 0.03, 0.005, bev=0)
    for x in (-0.18, 0.18): p.cyl(BLACK, x, 1.75, 0.36, 0.13, 0.02, rx=90)
@prop('tank')
def _(p):
    p.lathe(M('#c8ccc8', rough=0.3), [(0, 0.1), (0.8, 0.1), (1.0, 0.5), (1.0, 1.1), (0.7, 1.5), (0, 1.6)], seg=18, sc=(1, 1, 1.4)); p.box(IRON, 0, 0, 0, 1.2, 0.15, 1.8)
    p.box(M('#4080ff', emis=3), 0, 0.9, 1.4, 0.5, 0.06, 0.02, bev=0)
@prop('lockers')
def _(p):
    for i in range(5):
        x = (i - 2) * 0.42; p.box(M('#4a6a70', metal=0.4, rough=0.5), x, 0, 0, 0.41, 1.9, 0.5, bev=0.01); p.box(CHROME, x + 0.13, 1.0, 0.26, 0.03, 0.12, 0.02, bev=0)
        for k in range(3): p.box(BLACK, x, 1.6 + k * 0.05, 0.252, 0.2, 0.015, 0.005, bev=0)
@prop('filing')
def _(p):
    p.box(M('#7a7e78', metal=0.4), 0, 0, 0, 0.5, 1.35, 0.65)
    for i in range(4): p.box(M('#868a84', metal=0.4), 0, 0.05 + i * 0.32, 0.33, 0.44, 0.29, 0.02); p.box(CHROME, 0, 0.2 + i * 0.32, 0.35, 0.14, 0.02, 0.03, bev=0)
@prop('plinth')
def _(p): p.box(M('#d0ccc4', rough=0.6), 0, 0, 0, 0.6, 1.0, 0.6, bev=0.01); p.box(M('#d0ccc4'), 0, 0, 0, 0.7, 0.08, 0.7)
@prop('vitrine')
def _(p):
    p.box(DARKW, 0, 0, 0, 1.4, 0.9, 0.8); p.box(T('velvet', '#5a1a1a'), 0, 0.9, 0, 1.3, 0.03, 0.7, bev=0)
    for sx in (-1, 1):
        for sz in (-1, 1): p.rod(BRASS, (sx * 0.68, 0.9, sz * 0.38), (sx * 0.68, 1.4, sz * 0.38), 0.012, seg=4)
        p.rod(BRASS, (sx * 0.68, 1.4, -0.38), (sx * 0.68, 1.4, 0.38), 0.012, seg=4); p.rod(BRASS, (-0.68, 1.4, sx * 0.38), (0.68, 1.4, sx * 0.38), 0.012, seg=4)
    p.lathe(M('#a06a40'), [(0.06, 0), (0.14, 0.15), (0.06, 0.3), (0.08, 0.36)], -0.3, 0.93, 0); p.ball(M('#3a8a5a', rough=0.2), 0.3, 1.05, 0, 0.12, sc=(0.8, 1.2, 0.8)); p.box(BRASS, 0, 0.93, 0.15, 0.2, 0.05, 0.12)
GILT = M('#7a5c2c', rough=0.5, metal=0.7)
def oil(p, name, w=1.6, h=1.2, y=0.0):
    t = 0.1
    p.box(DARKW, 0, y, 0.02, w, h, 0.04, bev=0.01)
    for s in (-1, 1): p.box(GILT, s * (w - t) / 2, y, 0.05, t, h, 0.05, bev=0.02, seg=2); p.box(GILT, s * (w / 2 - t - 0.012), y + t, 0.05, 0.025, h - 2 * t, 0.03, bev=0.008)
    for v in (0, h - t): p.box(GILT, 0, y + v, 0.05, w - 2 * t + 0.02, t, 0.05, bev=0.02, seg=2)
    for v in (t, h - t - 0.025): p.box(GILT, 0, y + v, 0.05, w - 2 * t, 0.025, 0.03, bev=0.008)
    p.picture(name, 0, y + t, 0.045, w - 2 * t, h - 2 * t)
for _i, _n in enumerate(('painting', 'painting2', 'painting3', 'painting4')):
    def _(p, i=_i): p.ground = False; oil(p, f'l{i}')
    prop(_n, wall=1)(_)
@prop('pew')
def _(p):
    p.box(DARKW, 0, 0.42, 0, 3, 0.06, 0.45); p.box(DARKW, 0, 0.45, -0.24, 3, 0.55, 0.05)
    for x in (-1.5, 0, 1.5): p.box(DARKW, x, 0, -0.03, 0.07, 1.0, 0.55)
@prop('altar')
def _(p):
    p.box(T('marble'), 0, 0, 0, 2.4, 1.0, 1.0, bev=0.03); p.box(LINEN, 0, 1.0, 0, 2.5, 0.03, 1.1, bev=0); p.box(T('velvet', '#7a1a1a'), 0, 0.4, 0.56, 0.6, 0.63, 0.02, bev=0)
    for x in (-0.9, -0.6, 0.6, 0.9): p.cyl(BRASS, x, 1.03, 0, 0.04, 0.3, seg=8); p.cyl(CREAM, x, 1.33, 0, 0.025, 0.3, seg=8); p.ball(M('#ffb050', emis=14), x, 1.67, 0, 0.02, sc=(1, 1.8, 1), sub=1)
@prop('column')
def _(p):
    p.box(T('marble'), 0, 0, 0, 1.1, 0.3, 1.1, bev=0.03); p.lathe(T('marble'), [(0.5, 0.3), (0.42, 0.45), (0.4, 0.6), (0.36, 7.4), (0.45, 7.6), (0.55, 7.8)], seg=16); p.box(T('marble'), 0, 7.8, 0, 1.2, 0.25, 1.2)
@prop('ruincolumn')
def _(p):
    p.box(STONE, 0, 0, 0, 1.2, 0.3, 1.2, bev=0.04)
    for i in range(4): p.cyl(STONE, 0.02 * (i % 2), 0.3 + i * 0.8, 0, 0.45 - i * 0.01, 0.78, seg=14, bev=0.03)
    p.cyl(STONE, 1.2, 0.42, 0.4, 0.42, 0.8, seg=14, rz=90, ry=30)
@prop('screenproj')
def _(p):
    p.box(M('#e8e8f0', emis=1.2), 0, 1.0, 0, 3.2, 2.2, 0.03, bev=0)
    for s in (-1, 1): p.rod(IRON, (s * 1.6, 0, 0), (s * 1.6, 3.25, 0), 0.03)
    p.box(BLACK, 0, 3.2, 0, 3.3, 0.1, 0.1)
@prop('hotplate')
def _(p):
    p.box(CREAM, 0, 0, 0, 0.3, 0.08, 0.3); p.cyl(M('#ff4010', emis=3), 0, 0.08, 0, 0.1, 0.01); p.lathe(STEEL, [(0.08, 0.09), (0.09, 0.2), (0.05, 0.26), (0.01, 0.28)])
@prop('payphone')
def _(p):
    p.rod(IRON, (0, 0, 0), (0, 1.1, 0), 0.05); p.box(STEEL, 0, 1.0, 0, 0.6, 0.9, 0.4, bev=0.02); p.box(BLACK, 0, 1.15, 0.2, 0.25, 0.5, 0.1); p.box(M('#4080ff', emis=3), 0, 1.9, 0, 0.6, 0.15, 0.4)
@prop('ivstand')
def _(p):
    p.rod(CHROME, (0, 0, 0), (0, 1.9, 0), 0.012); p.cyl(CHROME, 0, 0, 0, 0.25, 0.03, seg=5); p.soft(M('#c0d8e0', rough=0.2), 0.1, 1.6, 0, 0.12, 0.2, 0.05, r=0.02, cuts=1)
    p.box(CREAM, -0.3, 1.1, 0, 0.35, 0.3, 0.25); p.box(M('#30ff80', emis=2.5), -0.3, 1.16, 0.127, 0.25, 0.18, 0.005, bev=0); p.rod(CHROME, (-0.3, 0, 0), (-0.3, 1.1, 0), 0.02)

# ------------------------------------------------------------------ street
def car(p, kind):
    L, W, H = {'sedan': (4.5, 1.8, 0), 'wagon': (4.8, 1.85, 1), 'bronco': (4.6, 1.95, 2)}[kind]
    P = M('#808080', rough=0.3, metal=0.4, dye=1); base = 0.45 if kind == 'bronco' else 0.3; top = base + (0.75 if kind == 'bronco' else 0.6)
    hl = L / 2
    p.prism(P, [(-hl, base), (hl, base), (hl + 0.03, base + 0.3), (hl - 0.1, top - 0.08), (hl - 1.2, top), (-hl + 0.1, top), (-hl - 0.03, top - 0.15)], W, bev=0.06, ry=-90)
    c0 = hl - 1.3; c1 = -hl + (0.15 if H else 0.8); ch = 0.62 if kind == 'bronco' else 0.5
    p.prism(GLASS, [(c1, top - 0.02), (c0, top - 0.02), (c0 - 0.5, top + ch), (c1 + (0.1 if H else 0.4), top + ch)], W - 0.2, bev=0.04, ry=-90)
    rl = (c0 - 0.5) - (c1 + (0.1 if H else 0.4)); rc = ((c0 - 0.5) + c1 + (0.1 if H else 0.4)) / 2
    p.box(WHITE if kind == 'bronco' else P, 0, top + ch - 0.03, rc, W - 0.22, 0.07, rl + 0.05, bev=0.03)
    for s in (-1, 1): p.box(P, s * (W / 2 - 0.1), top, rc, 0.03, ch, 0.1, bev=0)
    r = 0.42 if kind == 'bronco' else 0.33
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.cyl(RUBBER, sx * (W / 2 - 0.1) - 0.13, r, sz * (hl - 0.85), r, 0.26, rz=-90, seg=16, bev=0.05); p.cyl(CHROME, sx * (W / 2 + 0.035) - 0.005, r, sz * (hl - 0.85), r * 0.6, 0.01, rz=-90)
        p.box(M('#e8e4d0', rough=0.1, emis=0.3), sx * 0.6, top - 0.3, hl + 0.01, 0.35, 0.14, 0.05, bev=0); p.box(M('#a01010', rough=0.2, emis=0.5), sx * 0.62, top - 0.3, -hl - 0.03, 0.35, 0.14, 0.05, bev=0)
    for sz in (-1, 1): p.box(CHROME if kind != 'sedan' else BLACK, 0, base + 0.05, sz * (hl + 0.04), W, 0.14, 0.12, bev=0.03)
    if kind == 'wagon':
        for s in (-1, 1): p.box(T('wood', '#7a4a28'), s * (W / 2 + 0.005), base + 0.18, 0, 0.01, 0.3, 3.6, bev=0)
    if kind == 'bronco': p.cyl(RUBBER, 0, top, -hl - 0.3, 0.38, 0.25, rx=90, seg=14)
for k in ('sedan', 'wagon', 'bronco'): prop(k)(lambda p, k=k: car(p, k))
@prop('moto')
def _(p):
    for z in (-0.7, 0.7): p.torus(RUBBER, 0, 0.32, z, 0.26, 0.07, seg=16, ry=90); p.cyl(CHROME, -0.03, 0.32, z, 0.18, 0.06, rz=-90)
    p.box(STEEL, 0, 0.3, 0, 0.3, 0.35, 0.5, bev=0.05); p.soft(DYEF, 0, 0.72, 0.2, 0.32, 0.22, 0.55, r=0.1); p.soft(BLACK, 0, 0.75, -0.35, 0.28, 0.1, 0.6, r=0.04)
    for s in (-1, 1): p.rod(CHROME, (s * 0.1, 0.32, 0.7), (s * 0.1, 1.0, 0.45), 0.025); p.rod(CHROME, (s * 0.18, 0.3, 0.1), (s * 0.2, 0.4, -0.9), 0.04)
    p.rod(CHROME, (-0.38, 1.05, 0.42), (0.38, 1.05, 0.42), 0.015); p.cyl(M('#fff0d0', emis=2), 0, 0.9, 0.55, 0.09, 0.08, rx=90)
@prop('truck')
def _(p):
    p.box(DYEF, 0, 0.9, 3.2, 2.5, 2.4, 2.4, bev=0.12, seg=2); p.box(GLASS, 0, 2.2, 4.41, 2.2, 0.8, 0.03, bev=0); p.box(CHROME, 0, 1.1, 4.42, 1.4, 0.9, 0.05); p.box(CHROME, 0, 0.6, 4.45, 2.5, 0.3, 0.2)
    p.box(T('corrugated', '#9a9a98', metal=0.5), 0, 1.2, -2.2, 2.6, 2.8, 7.6, bev=0.03); p.box(IRON, 0, 0.8, -0.5, 1.2, 0.4, 10)
    for z in (3.4, 1.2, -4.2, -5.3):
        for s in (-1, 1): p.cyl(RUBBER, s * 1.05 - 0.2, 0.52, z, 0.52, 0.4, rz=-90, seg=14)
    for s in (-1, 1): p.rod(CHROME, (s * 1.2, 1.5, 1.95), (s * 1.2, 4.0, 1.95), 0.07)
@prop('bus')
def _(p):
    p.box(M('#b8bcc0', metal=0.7, rough=0.35), 0, 0.5, 0, 2.6, 2.8, 11, bev=0.2, seg=2); p.box(GLASS, 0, 1.9, 0, 2.62, 0.9, 10, bev=0); p.box(GLASS, 0, 1.6, 5.5, 2.3, 1.2, 0.03, bev=0)
    p.box(M('#2a4a8a'), 0, 1.3, 0, 2.63, 0.3, 10.6, bev=0)
    for z in (3.5, -3.5):
        for s in (-1, 1): p.cyl(RUBBER, s * 1.15 - 0.18, 0.52, z, 0.52, 0.36, rz=-90, seg=14)
@prop('boxcar')
def _(p):
    p.box(T('corrugated', '#6a2e20', metal=0.3), 0, 1.1, 0, 3.0, 3.2, 12, bev=0.05); p.box(RUST, 0, 1.3, 0, 3.08, 2.8, 3.0); p.box(IRON, 0, 0.8, 0, 2.4, 0.3, 12.5)
    for z in (-4.8, -3.6, 3.6, 4.8):
        for s in (-1, 1): p.cyl(IRON, s * 0.75 - 0.07, 0.45, z, 0.45, 0.14, rz=-90)
@prop('lamppost')
def _(p):
    p.lathe(IRON, [(0.16, 0), (0.12, 0.5), (0.07, 0.7), (0.05, 5)], seg=10); p.tube(IRON, [(0, 4.9, 0), (0, 5.3, 0.3), (0, 5.4, 1.2)], 0.04)
    p.box(IRON, 0, 5.33, 1.4, 0.3, 0.12, 0.6, bev=0.04); p.box(M('#ffc080', emis=14), 0, 5.3, 1.4, 0.22, 0.04, 0.45, bev=0)
@prop('hydrant')
def _(p):
    Y = M('#c8a020', rough=0.5); p.lathe(Y, [(0.16, 0), (0.12, 0.08), (0.12, 0.6), (0.15, 0.62), (0.1, 0.72), (0, 0.78)]); p.cyl(Y, -0.2, 0.45, 0, 0.05, 0.4, rz=-90, seg=8)
@prop('mailbox')
def _(p):
    p.box(PINE, 0, 0, 0, 0.1, 1.05, 0.1); p.box(IRON, 0, 1.05, 0, 0.2, 0.14, 0.5); p.cyl(IRON, 0, 1.19, -0.25, 0.1, 0.5, rx=90); p.box(M('#b02020'), 0.11, 1.15, 0, 0.01, 0.2, 0.04, bev=0)
@prop('dumpster')
def _(p):
    p.box(M('#2a4a3a', metal=0.4, rough=0.6), 0, 0.15, 0, 2.0, 1.2, 1.3, bev=0.03); p.box(BLACK, 0, 1.35, 0, 2.05, 0.06, 1.35, rx=5)
    for sx in (-1, 1):
        for sz in (-1, 1): p.ball(RUBBER, sx * 0.85, 0.08, sz * 0.5, 0.08, sub=1)
@prop('fence')
def _(p):
    for i in range(16): p.prism(WHITE, [(-0.05, 0), (0.05, 0), (0.05, 0.95), (0, 1.05), (-0.05, 0.95)], 0.025, -1.5 + i * 0.2, 0, 0)
    for y in (0.25, 0.7): p.box(WHITE, 0, y, -0.03, 3.2, 0.08, 0.03, bev=0)
@prop('railfence')
def _(p):
    W = T('planks')
    for x in (-1.5, 1.5): p.box(W, x, 0, 0, 0.14, 1.3, 0.14)
    for y in (0.45, 0.95): p.box(W, 0, y, 0, 3.1, 0.12, 0.05, bev=0, rz=p.rng.uniform(-2, 2))
@prop('ironfence')
def _(p):
    for i in range(20): p.rod(IRON, (-1.5 + i * 0.158, 0, 0), (-1.5 + i * 0.158, 2.0, 0), 0.012, seg=4); p.cyl(IRON, -1.5 + i * 0.158, 2.0, 0, 0.025, 0.1, 0, seg=4)
    for y in (0.2, 1.8): p.box(IRON, 0, y, 0, 3.2, 0.04, 0.04, bev=0)
@prop('gate')
def _(p):
    for s in (-1, 1):
        p.box(T('brick'), s * 2.0, 0, 0, 0.6, 2.8, 0.6); p.box(STONE, s * 2.0, 2.8, 0, 0.75, 0.15, 0.75); p.ball(STONE, s * 2.0, 3.15, 0, 0.22)
        p.push(s * 1.7, 0, 0, ry=s * 70)
        for i in range(10): p.rod(IRON, (-s * (0.1 + i * 0.17), 0.1, 0), (-s * (0.1 + i * 0.17), 2.2 + i * 0.05, 0), 0.015, seg=4)
        for y in (0.3, 1.2, 2.0): p.box(IRON, -s * 0.85, y, 0, 1.7, 0.05, 0.04, bev=0)
        p.pop()
    p.tube(IRON, [(-2 + i * 0.5, 3.3 + math.sin(i / 8 * math.pi) * 0.8, 0) for i in range(9)], 0.04)
@prop('signpost')
def _(p):
    p.rod(STEEL, (0, 0, 0), (0, 3, 0), 0.03); p.box(M('#1e6a3a', rough=0.4), 0, 2.8, 0, 1.0, 0.2, 0.02, bev=0); p.box(M('#1e6a3a', rough=0.4), 0, 2.58, 0, 0.02, 0.2, 1.0, bev=0)
    p.box(WHITE, 0, 2.88, 0, 0.7, 0.04, 0.03, bev=0); p.box(WHITE, 0, 2.66, 0, 0.03, 0.04, 0.7, bev=0)
@prop('billboard')
def _(p):
    for x in (-2.5, 2.5): p.rod(IRON, (x, 0, 0), (x, 5, 0), 0.15)
    p.box(IRON, 0, 4.5, 0, 8, 3.4, 0.3); p.box(M('#c8b8a0', emis=0.25), 0, 4.65, 0.16, 7.7, 3.1, 0.02, bev=0); p.box(DYEF, -1.8, 4.9, 0.175, 3.5, 2.6, 0.01, bev=0)
    for i in range(3): p.box(BLACK, 1.9, 6.6 - i * 0.7, 0.175, 2.8 - i * 0.5, 0.35, 0.01, bev=0)
@prop('transformer')
def _(p):
    G = M('#6a706c', metal=0.5); p.box(G, 0, 0.2, 0, 2.2, 2.4, 1.6, bev=0.05); p.box(CONC, 0, 0, 0, 3, 0.2, 2.4)
    for i in range(10): p.box(G, -1 + i * 0.22, 0.5, 0, 0.04, 1.8, 2.2, bev=0)
    for x in (-0.7, 0, 0.7):
        for k in range(6): p.cyl(M('#6a3a2a', rough=0.2), x, 2.6 + k * 0.13, 0, 0.12 if k % 2 else 0.08, 0.13, seg=8)
@prop('pylon')
def _(p):
    for sx in (-1, 1):
        for sz in (-1, 1): p.beam(STEEL, (sx * 2, 0, sz * 2), (sx * 0.5, 14, sz * 0.5), 0.12, bev=0)
    for i in range(7):
        y = i * 2; a = 2 - i * 1.5 / 7; b = 2 - (i + 1) * 1.5 / 7
        for s in (-1, 1): p.beam(STEEL, (-a, y, s * a), (b, y + 2, s * b), 0.06, bev=0); p.beam(STEEL, (s * a, y, -a), (s * b, y + 2, b), 0.06, bev=0)
    for y, w in ((10, 4), (13, 3)): p.beam(STEEL, (-w, y, 0), (w, y, 0), 0.2, bev=0)
@prop('pole')
def _(p):
    p.cyl(T('bark'), 0, 0, 0, 0.15, 8, 0.11, seg=8); p.box(T('planks'), 0, 7.3, 0, 2.4, 0.12, 0.12, bev=0)
    for x in (-1, -0.4, 0.4, 1): p.cyl(M('#6a8a80', rough=0.2), x, 7.42, 0, 0.05, 0.15, seg=6)
@prop('crane')
def _(p):
    Y = M('#c89a20', metal=0.3)
    for sx in (-1, 1):
        for sz in (-1, 1): p.beam(Y, (sx, 0, sz), (sx, 24, sz), 0.15, bev=0)
    for i in range(12):
        for s in (-1, 1): p.beam(Y, (-1, i * 2, s), (1, i * 2 + 2, s), 0.08, bev=0); p.beam(Y, (s, i * 2, 1), (s, i * 2 + 2, -1), 0.08, bev=0)
    p.beam(Y, (-8, 24.5, 0), (22, 24.5, 0), 1.0, bev=0); p.box(CONC, -7, 23, 0, 2, 2, 2); p.rod(IRON, (14, 24, 0), (14, 8, 0), 0.04, seg=4); p.box(Y, 14, 7.4, 0, 0.6, 0.6, 0.4)
@prop('grave')
def _(p):
    p.prism(STONE, [(-0.35, 0), (0.35, 0), (0.35, 0.7)] + [(0.35 * math.cos(a / 8 * math.pi), 0.7 + 0.3 * math.sin(a / 8 * math.pi)) for a in range(1, 9)], 0.14, bev=0.02, rx=p.rng.uniform(-5, 5))
    p.ball(T('dirt'), 0, 0, 1.0, 0.5, sc=(0.9, 0.3, 1.8), rough=0.2)
@prop('well')
def _(p):
    p.lathe(STONE, [(1.0, 0), (1.0, 0.9), (0.75, 0.9), (0.75, 0.1)], seg=18, cap=False); p.cyl(M('#050505'), 0, 0.3, 0, 0.76, 0.02, seg=16)
    for s in (-1, 1): p.box(T('planks'), s * 0.9, 0.8, 0, 0.12, 1.6, 0.12)
    p.rod(T('planks'), (-1, 1.9, 0), (1, 1.9, 0), 0.06); p.prism(T('roof'), [(-1.3, 0), (1.3, 0), (0, 0.7)], 1.8, 0, 2.35, 0, ry=90)
@prop('fountain')
def _(p):
    p.lathe(T('marble', '#a09a90'), [(2.4, 0), (2.5, 0.6), (2.2, 0.6), (2.2, 0.3), (0, 0.3)], seg=24); p.lathe(T('marble', '#a09a90'), [(0.4, 0.3), (0.25, 1.2), (1.1, 1.5), (1.1, 1.65), (0.2, 1.6), (0.15, 2.3), (0.5, 2.5), (0, 2.6)], seg=16)
    w = M('#1a3038'); w.id = 252; p.cyl(w, 0, 0.45, 0, 2.2, 0.02, seg=20)

# ------------------------------------------------------------------ nature
def trunk(p, B, pts, r):
    """A bole that flares into roots at the ground and swells a little as it rises."""
    import random
    Q = random.Random(p.name + 'root'); a, b = pts[0], pts[1]
    path = [a, a.lerp(b, 0.18), a.lerp(b, 0.4), b, b.lerp(pts[2], 0.5), pts[2], pts[3]]
    p.tube(B, path, [r * 1.55, r * 1.2, r * 1.02, r * 0.86, r * 0.78, r * 0.66, r * 0.42], seg=12, wrap=True)
    for i in range(5):
        g = i * 1.2566 + Q.uniform(-0.3, 0.3); o = Vector((math.cos(g), 0, math.sin(g))); L = r * Q.uniform(2.2, 3.2); c = Vector((a.x, 0, a.z))
        p.tube(B, [c + o * r * 0.5 + Vector((0, r * 1.3, 0)), c + o * r * 1.4 + Vector((0, r * 0.35, 0)), c + o * L + Vector((0, -0.08, 0))], [r * 0.42, r * 0.3, r * 0.1], seg=5, cap=False)

def branchy(p, seed_h=7, spread=3.2, leaves='leaf', tint=(1, 1, 1), n=70, bare=False, cs=1.1):
    R = p.rng; B = T('bark', '#5a4a3c'); tips = []
    def br(a, d, L, r, depth):
        pts = [a]; cur = a.copy()
        for i in range(3):
            d = (d + Vector((R.uniform(-.3, .3), R.uniform(-.1, .25), R.uniform(-.3, .3)))).normalized(); cur = cur + d * L / 3; pts.append(cur.copy())
        if depth == 0: trunk(p, B, pts, r)
        else: p.tube(B, pts, [r, r * 0.8, r * 0.6, r * 0.4], seg=7 if depth == 1 else 3, cap=False, wrap=depth == 1)
        if depth < 2:
            for k in range(5 if depth == 0 else 3):
                ang = k * 2.4 + R.random(); o = pts[min(3, 1 + k % 3 + (1 if depth == 0 else 0))] if depth == 0 else pts[2 + k % 2]
                nd = (d * 0.6 + Vector((math.cos(ang), R.uniform(0.1, 0.7), math.sin(ang)))).normalized()
                br(o, nd, L * 0.62, r * 0.5, depth + 1)
        else: tips.append(cur)
        if depth == 1: tips.append(cur)
    br(Vector((0, -0.2, 0)), Vector((0, 1, 0)), seed_h * 0.55, seed_h * 0.035, 0)
    if bare: return
    c = sum(tips, Vector()) / len(tips); mat = Card(tint)
    ext = Vector([max(abs(t[i] - c[i]) for t in tips) for i in range(3)])
    ext = Vector((max(ext.x, spread * 0.8), max(ext.y, spread * 0.6), max(ext.z, spread * 0.8)))
    for i in range(int(n * 1.7)):
        if i % 3 == 0: t = R.choice(tips) + Vector((R.gauss(0, 0.5), R.gauss(0.2, 0.4), R.gauss(0, 0.5)))
        else:
            d = Vector((R.gauss(0, 1), R.gauss(0.15, 1), R.gauss(0, 1))).normalized(); k = R.uniform(0.55, 1.05)
            t = c + Vector((d.x * ext.x, d.y * ext.y, d.z * ext.z)) * k
        out = (t - c); out = out.normalized() if out.length > 0.01 else Vector((0, 1, 0))
        a = R.uniform(0, 6.28); u = Vector((math.cos(a), R.uniform(-.6, .6), math.sin(a))).normalized(); v = u.cross(Vector((R.uniform(-1, 1), 1, R.uniform(-1, 1)))).normalized()
        s = cs * R.uniform(0.9, 1.4); p.card(mat, t, u * s, v * s, cell(leaves), 0.6, (out + Vector((0, 0.5, 0))).normalized())
@prop('tree')
def _(p): branchy(p)
@prop('tree2')
def _(p): branchy(p, 9, 3.6, 'leaf2', n=80, cs=1.3)
@prop('ashtree')
def _(p): branchy(p, 11, 4.5, 'leaf', (1.0, 1.05, 0.85), n=120, cs=1.6)
@prop('autumntree')
def _(p): branchy(p, 8, 3.4, 'autumn', n=75, cs=1.2)
@prop('jacaranda')
def _(p): branchy(p, 7, 3.6, 'jacaranda', n=75, cs=1.2)
@prop('deadtree')
def _(p): branchy(p, 8, 3, bare=True)
def pine(p, h, kind):
    """A spruce: whorls of drooping boughs, each a pair of crossed sprays so that it has body from the side."""
    R = p.rng; r = h * 0.024
    p.tube(T('bark', '#4a3a2e'), [(0, -0.2, 0), (0, 0.15, 0), (0, 0.7, 0), (0, h * 0.3, 0), (0, h * 0.95 - 0.2, 0)], [r * 1.45, r * 1.12, r * 0.97, r * 0.72, 0.03], seg=10, wrap=True)
    p.cyl(M('#141c14', rough=1), 0, h * 0.2, 0, h * 0.07, h * 0.7, 0.02, seg=6)
    C = cell(kind); up = Vector((0, 1, 0))
    for i in range(5):  # dead stubs below the crown
        a = i * 2.4; y = h * (0.08 + i * 0.02); p.rod(T('bark', '#4a3a2e'), (0, y, 0), (math.cos(a) * 0.8, y - 0.25, math.sin(a) * 0.8), 0.03, 0.01, seg=3)
    L = 17
    for i in range(L):
        t = i / (L - 1); y0 = h * (0.17 + 0.79 * t); r0 = h * 0.235 * (1 - t) ** 0.95 + 0.35; k = max(4, round(8 - t * 4))
        for j in range(k):
            a = j / k * 6.283 + i * 0.9 + R.uniform(-0.25, 0.25); y = y0 + R.uniform(-0.15, 0.15); r = r0 * R.uniform(0.8, 1.12)
            out = Vector((math.cos(a), 0, math.sin(a))); flat = Vector((-math.sin(a), 0, math.cos(a)))
            d = (out + up * (-0.42 + 0.75 * t + R.uniform(-0.1, 0.1))).normalized()
            g = R.uniform(0.85, 1.15); mat = Card((g, g * R.uniform(0.95, 1.05), g))
            nrm = (out + up * 0.75).normalized(); root = Vector((0, y, 0)); lo = 0.3 + 0.3 * t; hi = 0.75 + 0.25 * t
            tilt = R.uniform(0.25, 0.6) * (1 if j % 2 else -1)
            side = (flat + up * tilt).normalized()
            p.card(mat, root + d * r * 0.5, side * r * 0.36, d * r * 0.52, C, 0.4, nrm, (lo, hi))
            hang = d.cross(flat).normalized()
            hang = (hang + flat * R.uniform(-0.5, 0.5)).normalized()
            p.card(mat, root + d * r * 0.52 - up * r * 0.06, hang * r * 0.26, d * r * 0.5, C, 0.4, nrm, (lo * 0.9, hi * 0.9))
    for i in range(3):
        a = i * 1.047; p.card(Card(), (0, h * 0.95, 0), (math.cos(a) * 0.35, 0, math.sin(a) * 0.35), (0, h * 0.06, 0), C, 0.5, (0, 1, 0), (0.8, 1))
@prop('pine')
def _(p): pine(p, 11, 'pine')
@prop('snowpine')
def _(p): pine(p, 10, 'snowpine')
@prop('palm')
def _(p):
    pts = [(math.sin(i / 8 * 1.5) * 1.0, i * 1.2, 0) for i in range(9)]; p.tube(T('bark', '#7a6a58'), pts, [0.36] + [0.28 - i * 0.015 for i in range(1, 9)], seg=12, wrap=True)
    top = Vector(pts[-1])
    for i in range(12):
        a = i * 2.4; up = 0.6 - (i % 4) * 0.4; d = Vector((math.cos(a), up, math.sin(a))).normalized(); side = Vector((-math.sin(a), 0, math.cos(a)))
        p.card(Card(), top + d * 1.6, side * 0.9, d * 1.7, cell('frond'), 0.8, (0, 1, 0))
def bush(p, kind, r=0.8, n=16, tint=(1, 1, 1)):
    R = p.rng; p.ball(M('#1c2614', rough=1), 0, r * 0.6, 0, r * 0.6, sc=(1.2, 0.8, 1.2), sub=1, rough=0.3)
    for i in range(n):
        a = R.uniform(0, 6.28); e = R.uniform(-0.1, 1.3); d = Vector((math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)))
        u = d.cross(Vector((0.1, 1, 0.2))).normalized(); v = d.cross(u)
        p.card(Card(tint), Vector((0, r * 0.6, 0)) + Vector((d.x * 1.1, d.y * 0.8, d.z * 1.1)) * r * 0.75, u * r * 0.6, v * r * 0.6, cell(kind), 0.3, (d + Vector((0, .4, 0))).normalized())
@prop('bush')
def _(p): bush(p, 'leaf2')
@prop('rosebush')
def _(p): bush(p, 'rose', 0.7)
@prop('hedge')
def _(p):
    p.soft(M('#1e2c16', rough=1), 0, 0, 0, 3, 1.3, 0.9, r=0.2, puff=0.05); R = p.rng
    for i in range(40):
        x = R.uniform(-1.5, 1.5); s = R.choice((-1, 1)); top = i % 3 == 0
        c = (x, 1.35, R.uniform(-.4, .4)) if top else (x, R.uniform(0.3, 1.2), s * 0.5)
        p.card(Card(), c, (0.45, 0, 0.1), (0, 0.1, 0.45) if top else (0, 0.45, 0.1 * s), cell('leaf2'), 0.15, (0, 1, 0) if top else (0, 0.5, s))
def tuft(p, kind, h=0.5, w=0.5):
    p.aodist = 0
    for i in range(3):
        a = i * 1.047; p.card(Card(), (0, h * 0.95, 0), (math.cos(a) * w, 0, math.sin(a) * w), (0, h, 0), cell(kind), 1.0, (0, 1, 0))
@prop('grass', flat=1)
def _(p): tuft(p, 'grass', 0.3, 0.45)
@prop('drygrass', flat=1)
def _(p): tuft(p, 'drygrass', 0.35, 0.45)
@prop('flowers', flat=1)
def _(p): tuft(p, 'flower', 0.35, 0.5)
@prop('reeds', flat=1)
def _(p): tuft(p, 'reed', 0.9, 0.6)
@prop('weed', flat=1)
def _(p): tuft(p, 'weed', 0.4, 0.5)
@prop('ivy', wall=1)
def _(p):
    p.ground = False
    for i in range(8): p.card(Card(), (p.rng.uniform(-1, 1), p.rng.uniform(0, 2.5), 0.05 + i * 0.01), (0.7, 0, 0), (0, 0.7, 0.03), cell('ivy'), 0.05, (0, 0.3, 1))
@prop('cactus')
def _(p):
    G = M('#4a6a3a', rough=0.8); p.lathe(G, [(0.25, 0), (0.28, 1.5), (0.25, 3.2), (0.15, 3.5), (0, 3.6)], seg=10)
    for s, y in ((1, 1.3), (-1, 1.8)): p.tube(G, [(0, y, 0), (s * 0.6, y + 0.1, 0), (s * 0.75, y + 0.5, 0), (s * 0.75, y + 1.4, 0)], [0.17, 0.17, 0.16, 0.08])
@prop('log')
def _(p):
    p.tube(T('bark'), [(-2, 0.25, 0), (-1, 0.27, 0.06), (0, 0.28, 0.1), (1, 0.25, 0.06), (2, 0.22, 0)], [0.3, 0.29, 0.28, 0.25, 0.22], seg=14, wrap=True)
    E = M('#8a6a48', rough=0.9); p.cyl(E, -2.0, 0.25, 0, 0.27, 0.02, seg=14, rz=90); p.cyl(E, 1.99, 0.22, 0, 0.2, 0.02, seg=14, rz=-90)
    p.rod(T('bark'), (0.5, 0.4, 0), (1.0, 1.0, 0.4), 0.08, 0.03); p.rod(T('bark'), (-0.8, 0.4, 0.2), (-1.1, 0.75, -0.2), 0.06, 0.03, seg=6)
@prop('crag')
def _(p): p.ball(T('rock'), 0, 1.0, 0, 2.0, sc=(1.3, 1, 1), sub=3, rough=0.35, freq=1.3); p.ball(T('rock'), 1.8, 0.4, 0.6, 1.1, sub=3, rough=0.35)
@prop('mesa')
def _(p):
    p.aodist = 0; bm = p.lathe(T('rock', '#8a4a30', scale=12), [(30, -2), (24, 6), (17, 10), (15, 28), (13, 30), (0, 31)], seg=20, cap=False)
    for v in bm.verts: k = 1 + noise.noise(v.co * 0.08) * 0.35; v.co.x *= k * 1.5; v.co.z *= k
@prop('hill')
def _(p):
    p.aodist = 0; p.ground = False
    p.sheet(T('grass', '#3a4a3a', scale=20, dye=1), lambda u, v: ((u - .5) * 160, 28 * math.sin(u * math.pi) ** 1.5 * math.sin(v * math.pi) * (0.8 + 0.5 * noise.noise(Vector((u * 4, v * 3, 1)))) - 2, (v - .5) * 80), 24, 10)
@prop('peak')
def _(p):
    p.aodist = 0; p.ground = False
    def f(u, v):
        x, z = (u - .5) * 2, (v - .5) * 2; r = max(0, 1 - math.hypot(x, z)); return (x * 80, 90 * r ** 1.4 * (0.75 + 0.6 * noise.noise(Vector((u * 6, v * 6, 3)))) - 3, z * 80)
    p.sheet(T('snow', '#b8c0cc', scale=20), f, 24, 24)
@prop('campfire')
def _(p):
    for i in range(9): a = i / 9 * 6.283; p.ball(STONE, math.cos(a) * 0.55, 0.08, math.sin(a) * 0.55, 0.15, sub=1, rough=0.3)
    for i in range(4): a = i * 1.57; p.rod(T('bark', '#2a201a'), (math.cos(a) * 0.4, 0.05, math.sin(a) * 0.4), (0, 0.4, 0), 0.05)
    p.cyl(M('#ff5010', emis=6), 0, 0, 0, 0.35, 0.05, seg=10)

# ------------------------------------------------------------------ buildings & set pieces
def house(p, wall, roof, w=10, d=8, h=5.6, lit=True, porch=True):
    p.box(wall, 0, 0, 0, w, h, d, bev=0); p.box(T('brick', '#6a4a40'), 0, -0.5, 0, w + 0.1, 0.9, d + 0.1, bev=0)
    rh = d * 0.4
    p.prism(wall, [(-d / 2, 0), (d / 2, 0), (0, rh)], w, 0, h, 0, ry=90)
    ang = math.degrees(math.atan2(rh, d / 2)); sl = math.hypot(rh, d / 2) + 0.6
    for s in (-1, 1): p.box(roof, 0, 0, 0, w + 0.8, 0.15, sl, bev=0, xf=X(0, h + rh / 2 + 0.05, s * (d / 4 + 0.1), rx=s * ang))
    p.box(T('brick'), w * 0.3, h, -1, 0.9, rh + 1.2, 0.9, bev=0)
    win = M('#ffc070', emis=2.2) if lit else GLASS
    for fl in range(2 if h > 4 else 1):
        for i in range(4):
            x = (i - 1.5) * w / 4.3; y = 1.1 + fl * 2.7
            if fl == 0 and i == 1: continue
            for s in (-1, 1):
                m = win if (i * 3 + fl + s) % 3 else GLASS
                p.box(WHITE, x, y - 0.08, s * d / 2, 1.15, 1.6, 0.1, bev=0); p.box(m, x, y, s * (d / 2 + 0.01), 0.95, 1.44, 0.1, bev=0); p.box(WHITE, x, y + 0.7, s * (d / 2 + 0.02), 0.95, 0.05, 0.1, bev=0); p.box(WHITE, x, y, s * (d / 2 + 0.02), 0.05, 1.44, 0.1, bev=0)
                if s > 0:
                    for k in (-1, 1): p.box(M('#2a3a34'), x + k * 0.8, y - 0.05, d / 2 + 0.03, 0.4, 1.55, 0.05, bev=0)
        for s in (-1, 1):
            for z in (-1.8, 1.8): p.box(WHITE, s * w / 2, 1.02 + fl * 2.7, z, 0.1, 1.6, 1.15, bev=0); p.box(GLASS if fl else win, s * (w / 2 + 0.01), 1.1 + fl * 2.7, z, 0.1, 1.44, 0.95, bev=0)
    dx = -0.5 * w / 4.3; p.box(WHITE, dx, 0.4, d / 2, 1.3, 2.4, 0.12, bev=0); p.box(M('#4a1a16'), dx, 0.4, d / 2 + 0.02, 1.05, 2.25, 0.12, bev=0)
    if porch:
        p.box(T('planks'), 0, 0, d / 2 + 1.2, w, 0.4, 2.4, bev=0); p.box(roof, 0, 3.0, d / 2 + 1.25, w + 0.3, 0.15, 2.7, bev=0, rx=6)
        for i in range(5): p.box(WHITE, -w / 2 + 0.15 + i * (w - 0.3) / 4, 0.4, d / 2 + 2.25, 0.16, 2.6, 0.16, bev=0)
        p.box(T('planks'), dx, 0, d / 2 + 2.6, 1.8, 0.2, 0.4, bev=0)
@prop('farmhouse')
def _(p): house(p, T('siding'), T('roof'))
@prop('farmhouse_dark')
def _(p): house(p, T('siding', '#8a8880'), T('roof'), lit=False)
@prop('cabin')
def _(p):
    """A log cabin: notched courses, a stone footing, a stovepipe and a woodpile."""
    R = p.rng; w, d, r = 5.6, 4.6, 0.15; logs = [T('bark', c, scale=1.0) for c in ('#6a5440', '#5e4a38', '#725c46')]; end = M('#8a7050', rough=0.9)
    p.box(T('rock', '#6a6660', scale=1.5), 0, -0.5, 0, w + 0.1, 0.8, d + 0.1, bev=0.03)
    p.box(M('#2a221c', rough=1), 0, 0.3, 0, w - 0.1, 2.6, d - 0.1, bev=0)
    rh = 1.7; top = 2.9
    def log(a, b):
        m = R.choice(logs); p.tube(m, [a, b], [r, r * 0.93], seg=7, cap=False)
        for q, o in ((a, b), (b, a)):
            v = (Vector(q) - Vector(o)).normalized(); p.tube(end, [Vector(q) - v * 0.01, Vector(q)], r * 0.9, seg=7)
    for i in range(10):
        y = 0.42 + i * 0.27
        for s in (-1, 1):
            e = 0.3 + R.uniform(-0.05, 0.08)
            if y < top: log((-w / 2 - e, y, s * d / 2), (w / 2 + e, y, s * d / 2))
            if y + 0.13 < top: log((s * w / 2, y + 0.13, -d / 2 - e), (s * w / 2, y + 0.13, d / 2 + e))
    for s in (-1, 1): p.prism(T('planks', '#5a4636'), [(-d / 2, 0), (d / 2, 0), (0, rh)], 0.12, s * w / 2, top - 0.05, 0, ry=90)
    ang = math.degrees(math.atan2(rh, d / 2)); sl = math.hypot(rh, d / 2) + 0.75
    roof = T('corrugated', '#5a3e32', metal=0.4)
    for s in (-1, 1):
        p.box(roof, 0, 0, 0, w + 1.1, 0.08, sl, bev=0, xf=X(0, top + rh / 2 + 0.08, s * (d / 4 + 0.12), rx=s * ang))
        for k in range(9): p.box(roof, -w / 2 - 0.4 + k * (w + 0.8) / 8, 0, 0, 0.05, 0.05, sl, bev=0, xf=X(-w / 2 - 0.4 + k * (w + 0.8) / 8, top + rh / 2 + 0.14, s * (d / 4 + 0.15), rx=s * ang))
    p.box(roof, 0, top + rh + 0.08, 0, w + 1.15, 0.1, 0.3, bev=0.02)
    p.cyl(IRON, 1.6, top + 0.6, -0.9, 0.11, 1.9, seg=10); p.cyl(IRON, 1.6, top + 2.6, -0.9, 0.2, 0.12, 0.02, seg=10)
    fr = T('wood', '#3e2c20'); zf = d / 2 + 0.12
    # door and step
    p.box(fr, -0.9, 0.3, zf, 1.2, 2.2, 0.14, bev=0.01); p.box(T('planks', '#4a5a48'), -0.9, 0.3, zf + 0.03, 1.0, 2.08, 0.12, bev=0.01)
    for y in (0.7, 1.9): p.box(fr, -0.9, y, zf + 0.1, 0.95, 0.12, 0.03, bev=0)
    p.ball(BRASS, -0.52, 1.3, zf + 0.13, 0.04, sub=1); p.box(T('planks'), -0.9, 0, zf + 0.4, 1.6, 0.28, 0.7, bev=0.02)
    win = M('#ffc070', emis=2.2)
    def window(x, z, ry, lit):
        p.push(x, 1.15, z, ry=ry)
        p.box(fr, 0, -0.08, 0, 1.25, 1.3, 0.14, bev=0.01); p.box(win if lit else GLASS, 0, 0, 0.03, 1.05, 1.14, 0.1, bev=0)
        p.box(fr, 0, 0, 0.09, 0.04, 1.14, 0.03, bev=0); p.box(fr, 0, 0.55, 0.09, 1.05, 0.04, 0.03, bev=0); p.box(fr, 0, -0.14, 0.06, 1.4, 0.07, 0.24, bev=0.01)
        p.pop()
    window(1.3, zf, 0, True); window(-1.2, -zf, 180, False); window(1.2, -zf, 180, True); window(w / 2 + 0.12, 0, 90, False)
    for i in range(4):  # firewood stacked against the gable
        for k in range(9 - i):
            z = -1.3 + k * 0.26 + i * 0.13; y = 0.12 + i * 0.22
            p.tube(R.choice(logs), [(-w / 2 - 0.75, y, z), (-w / 2 - 0.25, y, z)], 0.12, seg=6)
@prop('barn')
def _(p):
    R = T('siding', '#7a2a20'); p.box(R, 0, 0, 0, 9, 5, 13, bev=0); g = [(-4.5, 0), (4.5, 0), (3.4, 2.6), (0, 4), (-3.4, 2.6)]; p.prism(R, g, 13, 0, 5, 0)
    for (a, b) in zip(g[1:] + g[:1], g[2:] + [g[0]]):
        if a == g[0]: break
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2; L = math.hypot(b[0] - a[0], b[1] - a[1]); p.box(T('roof'), 0, 0, 0, L + 0.3, 0.15, 13.6, bev=0, xf=X(mx, 5 + my + 0.08, 0, rz=math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))))
    p.box(WHITE, 0, 0, 6.52, 4, 4, 0.1, bev=0); p.box(R, 0, 0.1, 6.55, 3.7, 3.75, 0.1, bev=0)
    for s in (-1, 1): p.beam(WHITE, (-1.8, 0.2 if s > 0 else 3.8, 6.62), (1.8, 3.8 if s > 0 else 0.2, 6.62), 0.15, 0.05, bev=0)
def block(p, w, d, floors, wall, litp=0.35, shop=False):
    R = p.rng; h = floors * 3.2 + 0.6; p.aodist = 0
    p.box(wall, 0, 0, 0, w, h, d, bev=0); p.box(CONC, 0, h, 0, w + 0.4, 0.5, d + 0.4, bev=0); p.box(CONC, R.uniform(-2, 2), h, 0, 3, 2, 3, bev=0)
    wins = [M('#ffc880', emis=1.8), M('#ffd8a0', emis=1.2), M('#a0c0ff', emis=1.0)]
    nx = int(w / 2.6); nz = int(d / 2.6)
    for f in range(floors):
        y = 1.0 + f * 3.2
        if f == 0 and shop:
            p.box(M('#ffd8a0', emis=1.5), 0, 0.5, d / 2 + 0.02, w - 2, 2.2, 0.05, bev=0); p.box(DYE, 0, 2.9, d / 2 + 0.7, w - 1, 0.15, 1.5, bev=0, rx=12)
            for i in range(nx + 1): p.box(IRON, -w / 2 + 1 + i * (w - 2) / nx, 0.5, d / 2 + 0.05, 0.1, 2.2, 0.08, bev=0)
            continue
        for i in range(nx):
            x = (i - (nx - 1) / 2) * 2.6
            for s in (-1, 1): p.box(R.choice(wins) if R.random() < litp else GLASS, x, y, s * d / 2, 1.3, 1.7, 0.08, bev=0)
            p.box(CONC, x, y - 0.12, d / 2 + 0.05, 1.5, 0.1, 0.2, bev=0)
        for i in range(nz):
            for s in (-1, 1): p.box(R.choice(wins) if R.random() < litp else GLASS, s * w / 2, y, (i - (nz - 1) / 2) * 2.6, 0.08, 1.7, 1.3, bev=0)
@prop('block1')
def _(p): block(p, 14, 12, 4, T('brick'))
@prop('block2')
def _(p): block(p, 12, 12, 7, T('concrete', '#7a746c'), 0.3)
@prop('block3')
def _(p): block(p, 16, 10, 2, T('stucco', '#b8a890'), 0.4, True)
@prop('block4')
def _(p): block(p, 12, 10, 3, T('stucco', '#a88a80'), 0.3, True)
@prop('tower')
def _(p): block(p, 18, 18, 14, T('concrete', '#4a5058'), 0.25)
@prop('motel')
def _(p):
    p.box(T('stucco', '#b0a088'), 0, 0, 0, 20, 3.2, 7, bev=0); p.box(T('roof'), 0, 3.2, 1, 21, 0.3, 9.5, bev=0)
    for i in range(5):
        x = -8 + i * 4; p.box(M('#3a6a70'), x - 0.8, 0, 3.52, 1, 2.2, 0.06, bev=0); p.box(M('#ffc880', emis=1.5) if i % 2 else GLASS, x + 0.8, 1, 3.52, 1.6, 1.2, 0.06, bev=0); p.rod(IRON, (x + 2, 0, 5.4), (x + 2, 3.2, 5.4), 0.06)
@prop('institute')
def _(p):
    B = T('brick', '#6a3a30'); p.aodist = 3
    p.box(B, 0, 0, 0, 30, 10, 12, bev=0); p.box(B, 0, 0, 1, 9, 13, 12, bev=0)
    p.prism(T('roof'), [(-6.5, 0), (6.5, 0), (0, 4)], 31, 0, 10, 0, ry=90); p.prism(T('roof'), [(-5, 0), (5, 0), (0, 4.5)], 13, 0, 13, 7 - 6)
    for i in range(11):
        x = (i - 5) * 2.6
        for f in range(3):
            z = 7.02 if abs(x) < 4.5 else 6.02; p.box(M('#c8d0a0', emis=1.0) if (i * 7 + f * 3) % 5 == 0 else GLASS, x, 1.2 + f * 3.1, z, 1.1, 2.0, 0.08, bev=0)
            for k in (-0.3, 0, 0.3): p.box(IRON, x + k, 1.2 + f * 3.1, z + 0.06, 0.04, 2.0, 0.04, bev=0)
    for x in (-3, -1, 1, 3): p.cyl(WHITE, x, 0, 9, 0.3, 4.5)
    p.box(WHITE, 0, 4.5, 8, 8, 0.5, 3, bev=0)
@prop('rotunda')
def _(p):
    B = T('brick'); p.aodist = 3
    p.box(B, 0, 0, 0, 26, 7, 12, bev=0); p.cyl(WHITE, 0, 7, 0, 6, 3, seg=8); p.lathe(WHITE, [(6.2, 10), (5.6, 12), (4, 13.8), (2, 14.8), (0, 15.2)], seg=20)
    for i in range(6): p.cyl(WHITE, -5 + i * 2, 0.8, 10, 0.4, 6)
    p.box(WHITE, 0, 0, 8.5, 13, 0.8, 5, bev=0); p.box(WHITE, 0, 6.8, 8.5, 13, 0.8, 5, bev=0); p.prism(WHITE, [(-6.5, 0), (6.5, 0), (0, 3)], 5, 0, 7.6, 8.5)
    for i in range(10):
        x = (i - 4.5) * 2.5; p.box(GLASS, x, 1.5, 6.02, 1.2, 3.5, 0.06, bev=0)
@prop('cathedral')
def _(p):
    S = T('rock', '#8a8070', scale=6); p.aodist = 4
    p.box(S, 0, 0, -10, 14, 16, 30, bev=0); p.prism(T('roof'), [(-7, 0), (7, 0), (0, 7)], 30, 0, 16, -10)
    for s in (-1, 1): p.box(S, s * 6, 0, 5, 6, 26, 6, bev=0); p.cyl(T('roof'), s * 6, 26, 5, 4, 14, 0, seg=4, ry=45)
    p.cyl(M('#c06080', emis=2), 0, 11, 5, 2.5, 0.1, rx=90, seg=16); p.prism(BLACK, [(-2, 0), (2, 0), (2, 5), (0, 7.5), (-2, 5)], 0.2, 0, 0, 5)
@prop('castle')
def _(p):
    S = T('rock', '#8a7a64', scale=6); p.aodist = 0
    p.box(S, 0, 0, 0, 30, 10, 4, bev=0)
    for x in (-15, -5, 5, 15): p.cyl(S, x, 0, 0, 3.5, 15, seg=12); p.cyl(T('roof', '#3a4050'), x, 15, 0, 4.2, 8, 0, seg=12)
    for i in range(15): p.box(S, -14 + i * 2, 10, 1.8, 1, 1.2, 0.5, bev=0)
@prop('palisade')
def _(p):
    for i in range(14):
        h = 3.5 + p.rng.uniform(-0.3, 0.3); x = -2.6 + i * 0.4; p.cyl(T('bark'), x, 0, 0, 0.21, h, seg=7); p.cyl(T('timber'), x, h, 0, 0.21, 0.5, 0, seg=7)
@prop('hut')
def _(p):
    p.box(T('ruin', '#8a7a60'), 0, 0, 0, 5, 2.4, 4, bev=0); p.prism(T('weeds', '#7a6440'), [(-2.6, 0), (2.6, 0), (0, 2.6)], 5.8, 0, 2.3, 0, ry=90); p.box(T('planks'), 0, 0, 2.02, 1, 1.9, 0.08, bev=0)
    for x in (-2.5, 0, 2.5): p.box(DARKW, x if x else 1.2, 0, 2.03, 0.18, 2.4, 0.1, bev=0)
@prop('bridge')
def _(p):
    S = M('#7a3a2a', metal=0.5); p.aodist = 0
    p.box(CONC, 0, 0, 0, 10, 1, 80, bev=0)
    for z in (-20, 20):
        for s in (-1, 1): p.box(S, s * 5.5, -15, z, 1.5, 45, 2, bev=0)
        for y in (10, 20, 28): p.box(S, 0, y, z, 11, 1.2, 1.2, bev=0)
    for s in (-1, 1):
        pts = [(s * 5.5, (4 + 25 * (z / 20) ** 2) if abs(z) <= 20 else 29 - (abs(z) - 20) * 1.4, z) for z in range(-40, 41, 4)]; p.tube(S, pts, 0.25, seg=5)
        for q in pts[1:-1]: p.rod(S, (q[0], 1, q[2]), q, 0.06, seg=3)
@prop('boat')
def _(p):
    def hull(u, v):
        z = (u - 0.5) * 9; w = 1.6 * math.sin(min(1, u * 1.15 + 0.25) * math.pi) ** 0.7 if u > 0 else 1.0; w = max(0.02, 1.7 * (1 - max(0, (u - 0.5) * 2) ** 2) * (0.75 + 0.25 * min(1, u * 3)))
        a = (v - 0.5) * math.pi; return (math.sin(a) * w, 1.6 - math.cos(a) * 1.8 + max(0, u - 0.6) * 1.5, z)
    p.sheet(M('#7a2a24', rough=0.6), hull, 12, 8); p.prism(T('planks'), [(sx * max(0.02, 1.7 * (1 - max(0, (u - 0.5) * 2) ** 2) * (0.75 + 0.25 * min(1, u * 3))) * 0.97, (u - 0.5) * 9) for sx, us in ((1, range(13)), (-1, range(12, -1, -1))) for u in [i / 12 for i in us]], 0.1, 0, 1.4, 0, rx=90)
    p.box(WHITE, 0, 1.4, 0.3, 2.0, 1.9, 2.2, bev=0.05); p.box(GLASS, 0, 2.4, 0.3, 2.03, 0.6, 2.23, bev=0); p.rod(WHITE, (0, 1.4, -2), (0, 7, -2), 0.08); p.rod(WHITE, (0, 3, -2), (0, 5, -4.5), 0.05)
@prop('ship')
def _(p):
    p.aodist = 6
    def hull(u, v):
        z = (u - 0.5) * 60; w = max(0.1, 7 * (1 - max(0, (u - 0.7) / 0.3) ** 1.6) * (0.8 + 0.2 * min(1, u * 5))); a = (v - 0.5) * math.pi
        return (math.copysign(abs(math.sin(a)) ** 0.4, a) * w, 9 - math.cos(a) ** 0.5 * 11 if abs(a) < 1.5707 else 9, z)
    p.sheet(T('rust', '#4a2a22', scale=6), hull, 16, 10); p.prism(RUST, [(sx * max(0.1, 7 * (1 - max(0, (u - 0.7) / 0.3) ** 1.6) * (0.8 + 0.2 * min(1, u * 5))), (u - 0.5) * 60) for sx, us in ((1, range(17)), (-1, range(16, -1, -1))) for u in [i / 16 for i in us]], 0.4, 0, 8.6, 0, rx=90)
    p.box(T('rust', '#8a8478', scale=4), 0, 9, -20, 11, 8, 9, bev=0); p.box(GLASS, 0, 15, -15.45, 10, 1.2, 0.1, bev=0); p.cyl(M('#2a2a2a'), 0, 17, -22, 1.8, 6)
    for z in (0, 12): p.rod(RUST, (0, 9, z), (0, 22, z), 0.4); p.rod(RUST, (0, 12, z), (4, 18, z + 6), 0.25)
@prop('galleon')
def _(p):
    def hull(u, v):
        z = (u - 0.5) * 22; w = max(0.05, 3.4 * math.sin(0.35 + u * 2.79) ** 0.8); a = (v - 0.5) * math.pi
        return (math.sin(a) * w, 4.5 - math.cos(a) * 5 + (2 if u < 0.25 else 0) * (1 - u * 4) * 2 * abs(math.sin(a)), z)
    p.sheet(T('planks', '#4a3020'), hull, 14, 8); p.prism(T('planks'), [(sx * max(0.05, 3.4 * math.sin(0.35 + u * 2.79) ** 0.8), (u - 0.5) * 22) for sx, us in ((1, range(15)), (-1, range(14, -1, -1))) for u in [i / 14 for i in us]], 0.2, 0, 4.1, 0, rx=90); p.box(T('planks', '#4a3020'), 0, 3, -7.5, 4, 3.5, 5)
    for z, h in ((-4, 16), (1, 20), (6, 15)):
        p.rod(DARKW, (0, 4, z), (0, 4 + h, z), 0.3, 0.15)
        for k in range(2):
            y = 8 + k * 6; wdt = 5 - k * 1.2; p.rod(DARKW, (-wdt, y + 5, z), (wdt, y + 5, z), 0.12, seg=5)
            p.sheet(T('cloth', '#b8ac90'), lambda u, v, y=y, wdt=wdt, z=z: ((u - .5) * 2 * wdt, y + v * 5, z + 1.2 * math.sin(u * math.pi) * math.sin(v * math.pi)), 6, 4)
@prop('plane')
def _(p):
    Y = M('#d8b020', rough=0.4)
    p.tube(Y, [(0, 1.5, -4), (0, 1.6, -1), (0, 1.7, 1.5), (0, 1.7, 3)], [0.15, 0.5, 0.65, 0.55], seg=12); p.box(Y, 0, 1.3, 1.2, 11, 0.14, 1.6, bev=0.06); p.box(Y, 0, 1.6, -3.7, 3.6, 0.08, 0.9, bev=0.03)
    p.prism(Y, [(0, 0), (1, 0), (0.2, 1.3)], 0.08, 0, 1.6, -4, ry=-90); p.ball(GLASS, 0, 2.25, 0.3, 0.5, sc=(0.9, 0.7, 1.6)); p.box(BLACK, 0, 0.6, 3.05, 0.15, 2.2, 0.04, bev=0)
    for s in (-1, 1): p.rod(IRON, (s * 0.4, 1.3, 1.6), (s * 1.1, 0.3, 1.6), 0.04); p.cyl(RUBBER, s * 1.1 - 0.1, 0.3, 1.6, 0.3, 0.2, rz=-90)
@prop('airliner')
def _(p):
    p.ground = False; p.aodist = 0; W = M('#d0d4d8', metal=0.4, rough=0.3)
    p.tube(W, [(0, 0.8, -18), (0, 0, -12), (0, 0, 13), (0, -0.4, 18)], [0.4, 2, 2, 0.3], seg=12)
    for s in (-1, 1):
        p.prism(W, [(0, -3), (16 * s, -8), (16 * s, -6), (0, 4)][::s], 0.4, 0, -0.8, 0, rx=90); p.prism(W, [(0, -16), (6 * s, -18), (6 * s, -17), (0, -13)][::s], 0.3, 0, 0.5, 0, rx=90); p.cyl(W, s * 6, -2, -2, 1, 4, rx=90)
        p.ball(M('#ff2020' if s < 0 else '#20ff40', emis=20), s * 16, -0.8, -7, 0.4, sub=1)
    p.prism(M('#2a3a6a'), [(-17, 0), (-12, 0), (-17, 7), (-18.5, 7)], 0.4, 0, 1, 0, ry=-90)

# dreams and the deep
@prop('shell')
def _(p):
    # a great spiral shell: limacon
    # nautilus-like whorl standing on edge, axis along x
    p.aodist = 5; S = T('marble', '#d8c4b4', rough=0.3, scale=4)
    def f(u, v, k=1.0):
        a = u * 5.2 * math.pi; r = 0.25 * math.exp(a * 0.19); R0 = r * 1.25; b = v * math.tau
        rr = r * k; rad = R0 + math.cos(b) * rr
        return (math.sin(b) * rr * 0.8 + (1 - u) * 0.0, 9.5 + math.sin(a + 1.2) * rad, math.cos(a + 1.2) * rad)
    p.sheet(S, f, 110, 18)
    for i in range(60, 110, 3):
        u = i / 110; p.tube(T('marble', '#a88a78', rough=0.4), [f(u, j / 12, 1.01) for j in range(13)], 0.05 + u * 0.12, seg=4, cap=False)
    p.sheet(M('#1a1014', rough=1), lambda u, v: f(0.97 + u * 0.03, v, 0.93 * u + 0.02), 3, 18)
@prop('bluewell')
def _(p):
    p.lathe(CONC, [(1.6, 0), (1.6, 1.0), (1.3, 1.0), (1.3, 0.2)], seg=24, cap=False); p.cyl(M('#3a7aff', emis=5), 0, 0.7, 0, 1.3, 0.02, seg=24)
@prop('feast')
def _(p):
    p.box(DARKW, 0, 0.75, 0, 6, 0.08, 1.4); p.box(LINEN, 0, 0.83, 0, 6.1, 0.02, 1.5, bev=0); p.box(LINEN, 0, 0.4, 0, 6.1, 0.43, 1.5, bev=0)
    for i in range(10):
        x = -2.5 + (i % 5) * 1.25; z = 0.45 if i < 5 else -0.45; p.cyl(WHITE, x, 0.85, z, 0.16, 0.02); p.lathe(BRASS, [(0.04, 0), (0.01, 0.03), (0.01, 0.1), (0.05, 0.14), (0.05, 0.2)], x + 0.22, 0.85, z * 0.7, seg=8)
    for x in (-2, 0, 2):
        p.lathe(BRASS, [(0.1, 0), (0.03, 0.1), (0.02, 0.5), (0.25, 0.55)], x, 0.85, 0, seg=8)
        for k in (-0.22, 0, 0.22): p.cyl(CREAM, x + k, 1.4, 0, 0.02, 0.25, seg=6); p.ball(M('#ffb050', emis=14), x + k, 1.69, 0, 0.02, sc=(1, 1.8, 1), sub=1)
    for x in (-1, 1): p.ball(M('#8a4a20', rough=0.4), x, 0.98, 0, 0.25, sc=(1.3, 0.6, 1)); p.ball(M('#6a1a3a'), x + 0.4, 0.93, 0.1, 0.1, sub=1)
@prop('arch')
def _(p):
    p.aodist = 3
    for s in (-1, 1): p.box(ASH, s * 7, 0, 0, 2.5, 12, 3, bev=0.05)
    p.push(0, 12, 0, rz=0); bm = p.lathe(ASH, [(5.75, -1.5), (8.25, -1.5), (8.25, 1.5), (5.75, 1.5), (5.75, -1.5)], seg=20, cap=False, arc=180, rx=90, smooth=30); p.pop()
@prop('monolith')
def _(p): p.box(M('#0a0a0c', rough=0.25, metal=0.3), 0, 0, 0, 2.4, 6, 0.7, bev=0.02)
@prop('slab')
def _(p): p.aodist = 0; p.ground = False; p.box(T('ashfloor', '#3a3a3c'), 0, -0.6, 0, 4, 0.6, 4, bev=0.03)
@prop('floatwin', hang=1)
def _(p):
    p.ground = False; p.aodist = 0
    p.box(M('#dce8ff', emis=6), 0, 0, 0, 1.6, 2.2, 0.05, bev=0)
    for x in (-0.85, 0, 0.85): p.box(ASH, x, -0.1, 0, 0.1 if x else 0.05, 2.4, 0.15, bev=0)
    for y in (-0.1, 1.1, 2.2): p.box(ASH, 0, y, 0, 1.8, 0.1 if y != 1.1 else 0.05, 0.15, bev=0)
@prop('bones')
def _(p):
    Bn = M('#b8ae98', rough=0.7); R = p.rng
    p.ball(Bn, 0, 0.12, 0, 0.12, sc=(0.85, 0.9, 1.1)); 
    for s in (-1, 1): p.ball(BLACK, s * 0.04, 0.13, 0.11, 0.025, sub=1)
    for i in range(8): a = R.uniform(0, 6.28); x, z = R.uniform(-.6, .6), R.uniform(-.6, .6); p.rod(Bn, (x, 0.03, z), (x + math.cos(a) * 0.4, 0.04, z + math.sin(a) * 0.4), 0.022, seg=5)
    for i in range(5): p.torus(Bn, 0.5, 0.02, -0.4 + i * 0.07, 0.15, 0.012, seg=8, sides=4, arc=200)
@prop('rubble')
def _(p):
    R = p.rng
    for i in range(12): p.box(R.choice([T('planks'), T('plaster', '#8a8478'), ASH]), R.uniform(-1, 1), R.uniform(0, 0.3), R.uniform(-1, 1), R.uniform(0.3, 1.6), R.uniform(0.05, 0.25), R.uniform(0.15, 0.5), bev=0, ry=R.uniform(0, 180), rz=R.uniform(-25, 25))
@prop('ashrock')
def _(p): p.ball(T('ash', '#3a3a3e'), 0.04, 0.27, 0.02, 0.47, sc=(0.95, 1.3, 0.85), sub=3, rough=0.35)
@prop('obelisk')
def _(p):
    p.cyl(T('ash', '#34343a'), 0, 0, 0, 0.6, 3.2, 0.3, seg=4, ry=45); p.cyl(T('ash', '#34343a'), 0, 3.2, 0, 0.3, 0.6, 0, seg=4, ry=45)
    for i in range(4): p.push(ry=i * 90); p.box(M('#ff3020', emis=5), 0, 0.8, 0.36, 0.06, 1.6, 0.04, bev=0, rx=-5.4); p.pop()
@prop('shrine')
def _(p):
    p.lathe(T('ash', '#3a3a3e'), [(1.0, 0), (1.0, 0.15), (0.7, 0.2), (0.35, 0.4), (0.3, 0.9), (0.6, 1.1), (0.6, 1.2), (0, 1.15)], seg=8, smooth=20); p.cyl(M('#5a90ff', emis=6), 0, 1.17, 0, 0.45, 0.03, seg=12)
@prop('stairsdown')
def _(p):
    p.box(M('#000000', rough=1), 0, 0, 0, 3, 0.02, 4, bev=0)
    for i in range(6): p.box(T('ash', '#%02x%02x%02x' % ((60 - i * 9,) * 3)), 0, 0.02, 1.7 - i * 0.6, 3, 0.3 - i * 0.05, 0.5, bev=0)
    for s in (-1, 1): p.box(ASH, s * 1.65, 0, 0, 0.3, 1.0, 4.3)
    p.box(ASH, 0, 0, -2.15, 3.6, 1.0, 0.3)
@prop('stairsup')
def _(p):
    for i in range(14): p.box(T('ash', '#3a3a3e'), 0, 0, 2.6 - i * 0.4, 3, 0.25 * (i + 1), 0.4, bev=0)
@prop('rungs', wall=1)
def _(p):
    p.ground = False
    for i in range(16): p.tube(IRON, [(-0.3, i * 0.4, 0), (-0.3, i * 0.4, 0.18), (0.3, i * 0.4, 0.18), (0.3, i * 0.4, 0)], 0.02, seg=5)
@prop('portal')
def _(p):
    for s in (-1, 1): p.box(T('ash', '#3a3a3e'), s * 1.1, 0, 0, 0.4, 3.0, 0.5, bev=0.03)
    p.box(T('ash', '#3a3a3e'), 0, 3.0, 0, 2.6, 0.4, 0.5, bev=0.03); p.box(M('#000000', rough=1), 0, 0, 0, 1.8, 3.0, 0.1, bev=0)
@prop('lightdoor')
def _(p):
    for s in (-1, 1): p.box(WHITE, s * 0.85, 0, 0, 0.15, 2.6, 0.25)
    p.box(WHITE, 0, 2.6, 0, 1.85, 0.15, 0.25); p.box(M('#ffe8c0', emis=5), 0, 0, 0, 1.55, 2.6, 0.05, bev=0)
def stand(p, name):
    for s in (-1, 1): p.beam(PINE, (s * 0.4, 0, 0.2), (0, 1.9, -0.1), 0.04)
    p.beam(PINE, (0, 0, -0.6), (0, 1.8, -0.1), 0.04); p.box(PINE, 0, 0.85, 0.1, 0.9, 0.04, 0.1)
    p.push(0, 0.9, 0.08, rx=-9)
    if name[0] == 'l': oil(p, name, 1.1, 0.82)
    else: p.box(PAPER, 0, 0, 0, 0.9, 0.7, 0.03, bev=0); p.picture(name, 0, 0.08, 0.018, 0.74, 0.54)
    p.pop()
for _n, _k in (('easel', 'n1'), ('easel2', 'n2'), ('easel3', 'l0'), ('easel4', 's0'), ('easel5', 's1')):
    prop(_n)(lambda p, k=_k: stand(p, k))
@prop('chess')
def _(p):
    p.cyl(STONE, 0, 0, 0, 0.15, 0.75); p.cyl(STONE, 0, 0.75, 0, 0.5, 0.08, seg=16)
    for i in range(8):
        for j in range(8): p.box(BLACK if (i + j) % 2 else WHITE, (i - 3.5) * 0.07, 0.83, (j - 3.5) * 0.07, 0.07, 0.01, 0.07, bev=0)
    for i in range(10): p.cyl(BLACK if i < 5 else WHITE, p.rng.uniform(-.25, .25), 0.84, p.rng.uniform(-.25, .25), 0.02, 0.07, 0.012, seg=6)
@prop('kite', hang=1)
def _(p):
    p.ground = False; p.aodist = 0; p.prism(M('#c83a5a', emis=0.3), [(0, -0.7), (0.45, 0.1), (0, 0.5), (-0.45, 0.1)], 0.02)
    p.tube(M('#e0a0b0'), [(0, -0.7, 0), (0.2, -1.2, 0), (-0.1, -1.7, 0), (0.15, -2.2, 0)], 0.02, seg=4)
@prop('ribbon')
def _(p):
    p.aodist = 0; K = M('#ff80b0', emis=1.5)
    for s in (-1, 1): p.torus(K, s * 0.08, 0.1, 0, 0.07, 0.015, seg=10, sides=4); p.box(K, s * 0.05, -0.08, 0, 0.03, 0.16, 0.01, bev=0, rz=s * 20)
@prop('locket')
def _(p):
    p.aodist = 0; p.ball(M('#d8b050', metal=1, rough=0.25, emis=0.8), 0, 0.1, 0, 0.08, sc=(0.85, 1, 0.35)); p.torus(BRASS, 0, 0.28, 0, 0.12, 0.006, seg=14, sides=4)
@prop('birdcage')
def _(p):
    p.box(T('planks'), 0, 0, 0, 0.8, 0.05, 0.6, bev=0); p.box(T('planks'), 0, 0.7, 0, 0.8, 0.05, 0.6, bev=0)
    for i in range(9):
        for s in (-1, 1): p.rod(BRASS, (-0.38 + i * 0.095, 0, s * 0.28), (-0.38 + i * 0.095, 0.7, s * 0.28), 0.006, seg=3)
    for i, c in enumerate(('#e04020', '#e0b020', '#2080c0')): p.ball(M(c, emis=0.3), -0.2 + i * 0.2, 0.3 + (i % 2) * 0.15, 0, 0.07, sc=(1, 1, 1.5), sub=1); p.rod(M(c), (-0.2 + i * 0.2, 0.3 + (i % 2) * 0.15, -0.05), (-0.2 + i * 0.2, 0.1, -0.25), 0.02, 0.005, seg=4)
@prop('ring')
def _(p):
    p.box(T('dirt'), 0, 0, 0, 7, 0.1, 7, bev=0)
    for sx in (-1, 1):
        for sz in (-1, 1): p.rod(IRON, (sx * 3.3, 0, sz * 3.3), (sx * 3.3, 1.6, sz * 3.3), 0.07)
    for y in (0.6, 1.0, 1.4):
        for s in (-1, 1): p.rod(M('#a02020'), (-3.3, y, s * 3.3), (3.3, y, s * 3.3), 0.02, seg=4)
        p.rod(M('#a02020'), (-3.3, y, -3.3), (-3.3, y, 3.3), 0.02, seg=4)
@prop('swing')
def _(p):
    for s in (-1, 1):
        for z in (-1, 1): p.rod(IRON, (s * 1.8, 0, z), (s * 1.6, 2.6, 0), 0.04)
    p.rod(IRON, (-1.6, 2.6, 0), (1.6, 2.6, 0), 0.04)
    for x in (-0.7, 0.7):
        for s in (-0.25, 0.25): p.rod(STEEL, (x + s, 0.5, 0), (x + s, 2.6, 0), 0.008, seg=3)
        p.box(RUBBER, x, 0.48, 0, 0.55, 0.03, 0.2, bev=0)
@prop('grill')
def _(p):
    p.lathe(BLACK, [(0, 0.6), (0.25, 0.68), (0.32, 0.85), (0.25, 1.02), (0, 1.1)], seg=14)
    for i in range(3): a = i * 2.09; p.rod(STEEL, (math.cos(a) * 0.3, 0, math.sin(a) * 0.3), (math.cos(a) * 0.15, 0.7, math.sin(a) * 0.15), 0.015, seg=4)
@prop('coffin')
def _(p):
    p.prism(WAL, [(-0.25, -1), (0.25, -1), (0.38, 0.5), (0.25, 1), (-0.25, 1), (-0.38, 0.5)], 0.45, 0, 0.6, 0, rx=-90, bev=0.03); p.box(IRON, 0, 0, 0, 0.6, 0.38, 1.6)
    for i in range(6): p.ball(M('#e8e8e0'), (i % 2 - .5) * 0.2, 0.86, (i // 2 - 1) * 0.2, 0.08, sub=1)
@prop('cat')
def _(p):
    F = M('#808080', rough=0.9, dye=1)
    p.ball(F, 0, 0.11, -0.04, 0.11, sc=(0.95, 1.0, 1.15)); p.ball(F, 0, 0.2, 0.03, 0.085, sc=(0.9, 1.35, 0.95), rx=10)
    p.ball(F, 0, 0.33, 0.06, 0.075, sc=(1.1, 0.92, 0.95)); p.ball(F, 0, 0.31, 0.125, 0.03, sc=(1.3, 0.8, 0.8), sub=1)
    for s in (-1, 1):
        p.cyl(F, s * 0.045, 0.375, 0.06, 0.03, 0.06, 0.003, seg=6, rz=-s * 15); p.ball(M('#c0e040', emis=3), s * 0.03, 0.345, 0.125, 0.011, sub=1)
        p.tube(F, [(s * 0.035, 0.2, 0.07), (s * 0.035, 0.02, 0.1)], [0.028, 0.02]); p.ball(F, s * 0.035, 0.018, 0.115, 0.025, sc=(1, 0.7, 1.3), sub=1)
        p.ball(F, s * 0.08, 0.08, -0.03, 0.06, sc=(0.6, 1.1, 1.4), sub=1)
    p.tube(F, [(0, 0.04, -0.15), (0.1, 0.025, -0.17), (0.17, 0.025, -0.05), (0.14, 0.025, 0.1), (0.06, 0.03, 0.16)], [0.025, 0.024, 0.022, 0.02, 0.012])
@prop('minotaur')
def _(p):
    # a hulking horned idol
    K = T('rock', '#2a2624', scale=1.5); H = M('#8a8070', rough=0.5)
    p.box(STONE, 0, 0, 0, 2.6, 0.5, 2.0, bev=0.05); p.push(0, 0.5, 0)
    p.ball(K, 0, 1.45, 0, 0.4, sc=(1.1, 0.8, 0.8), rough=0.1); p.ball(K, 0, 1.9, 0.05, 0.42, sc=(1.05, 1.1, 0.8), rough=0.1); p.ball(K, 0, 2.4, 0.1, 0.55, sc=(1.35, 0.95, 0.85), sub=3, rough=0.1)
    p.ball(K, 0, 2.75, 0.05, 0.4, sc=(1.4, 0.7, 0.9), rough=0.1)
    p.tube(K, [(0, 2.6, 0.2), (0, 2.85, 0.5), (0, 2.85, 0.75)], [0.36, 0.3, 0.25], seg=10); p.ball(K, 0, 2.9, 0.8, 0.27, sc=(0.95, 1, 1.15), rough=0.08)
    p.tube(K, [(0, 2.88, 0.9), (0, 2.72, 1.15), (0, 2.62, 1.32)], [0.22, 0.16, 0.14], seg=10)
    p.torus(BRASS, 0, 2.5, 1.33, 0.08, 0.015, seg=10, sides=4)
    for s in (-1, 1):
        p.ball(K, s * 0.72, 2.6, 0.1, 0.3, rough=0.1); p.tube(K, [(s * 0.75, 2.6, 0.1), (s * 0.98, 2.0, 0.2), (s * 1.0, 1.45, 0.55)], [0.24, 0.19, 0.15], seg=10); p.ball(K, s * 1.0, 1.35, 0.62, 0.19, rough=0.1)
        p.tube(K, [(s * 0.28, 1.45, 0), (s * 0.42, 0.9, 0.3), (s * 0.42, 0.45, -0.05), (s * 0.42, 0.1, 0.05)], [0.28, 0.2, 0.13, 0.13], seg=10); p.cyl(BLACK, s * 0.42, 0, 0.1, 0.2, 0.18, 0.14, seg=8)
        p.tube(H, [(s * 0.18, 3.05, 0.75), (s * 0.55, 3.12, 0.72), (s * 0.82, 3.4, 0.85), (s * 0.8, 3.8, 1.1)], [0.11, 0.09, 0.055, 0.005])
        p.ball(M('#ff2010', emis=16), s * 0.17, 2.95, 1.02, 0.04, sub=1)
    p.pop()
