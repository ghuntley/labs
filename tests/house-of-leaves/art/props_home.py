# Furniture, fixtures and story objects modelled in Blender.
import math
from mathutils import Vector, noise
from bkit import prop, M, T, X

WAL = T('wood'); OAK = T('wood', '#8a5a32'); PINE = T('timber'); DARKW = T('wood', '#3a2416')
WHITE = M('#d8d4c8', rough=0.5); CREAM = M('#cfc6ae', rough=0.45); BLACK = M('#1a1a1c', rough=0.45); RUBBER = M('#141414', rough=0.8)
CHROME = M('#b8bcc0', rough=0.25, metal=1); BRASS = M('#b08a48', rough=0.35, metal=1); IRON = M('#2c2c2e', rough=0.5, metal=0.8); STEEL = M('#8a8e92', rough=0.4, metal=0.9)
PAPER = M('#d9d2bf', rough=0.9); LINEN = T('cloth', '#cfc8b8'); GLASS = M('#1c2428', rough=0.08, metal=0.3)
WARM = M('#ffcf90', emis=6); COOL = M('#d8ecff', emis=5); SCREEN = M('#7fa8c8', emis=1.6)
DYE = T('cloth', '#808080', dye=1); DYEV = T('velvet', '#808080', dye=1); DYEF = M('#808080', rough=0.5, dye=1)
BOOKS = [M(c, rough=0.7) for c in ('#6a2a22', '#2a3e5a', '#3e5a3a', '#8a6a3a', '#4a3a50', '#a89a80', '#2a2a2a', '#7a4a2a')]

def legs(p, mat, w, d, h, r=0.025, inset=0.05):
    for sx in (-1, 1):
        for sz in (-1, 1): p.cyl(mat, sx * (w / 2 - inset), 0, sz * (d / 2 - inset), r * 0.7, h, r, seg=8)
def books(p, x0, x1, y, z, d=0.2, hmax=0.28):
    x = x0; R = p.rng
    while x < x1 - 0.05:
        w = R.uniform(0.025, 0.06); h = R.uniform(hmax * 0.7, hmax)
        if R.random() < 0.08: x += 0.1; continue
        p.box(R.choice(BOOKS), x + w / 2, y, z + R.uniform(-0.01, 0.01), w - 0.003, h, d * R.uniform(0.8, 1), bev=0)
        x += w
def drawers(p, mat, x, y, z, w, h, n, knob=BRASS):
    for i in range(n):
        yy = y + i * h / n
        p.box(mat, x, yy + 0.01, z, w - 0.04, h / n - 0.02, 0.02, bev=0.006)
        for k in ((-w / 4, w / 4) if w > 0.7 else (0,)): p.ball(knob, x + k, yy + h / n / 2, z + 0.02, 0.016, sub=1)

# ------------------------------------------------------------------ home
@prop('bed')
def _(p):
    p.box(WAL, 0, 0.15, 0, 1.7, 0.2, 2.1); legs(p, WAL, 1.7, 2.1, 0.2, 0.04)
    p.box(WAL, 0, 0, -1.07, 1.8, 1.15, 0.06, bev=0.015)
    for i in range(3): p.box(DARKW, (i - 1) * 0.55, 0.6, -1.035, 0.45, 0.42, 0.02)
    for s in (-1, 1): p.cyl(WAL, s * 0.9, 0, -1.07, 0.045, 1.25, seg=10); p.ball(WAL, s * 0.9, 1.28, -1.07, 0.05, sub=1)
    p.box(WAL, 0, 0, 1.07, 1.8, 0.6, 0.06, bev=0.015)
    p.soft(LINEN, 0, 0.35, 0, 1.6, 0.24, 2.0, r=0.06)
    p.soft(DYE, 0, 0.42, 0.3, 1.7, 0.22, 1.45, r=0.08, puff=0.04, cuts=5)
    p.soft(LINEN, 0, 0.5, -0.42, 1.7, 0.15, 0.2, r=0.06)
    for s in (-1, 1): p.soft(LINEN, s * 0.4, 0.58, -0.78, 0.65, 0.13, 0.4, r=0.06, puff=0.04, rx=8)

@prop('kidbed')
def _(p):
    p.box(PINE, 0, 0.15, 0, 1.0, 0.15, 1.9); legs(p, PINE, 1.0, 1.9, 0.2)
    p.box(PINE, 0, 0, -0.97, 1.05, 0.85, 0.05); p.box(PINE, 0, 0, 0.97, 1.05, 0.5, 0.05)
    p.soft(LINEN, 0, 0.3, 0, 0.95, 0.2, 1.85); p.soft(DYE, 0, 0.36, 0.25, 1.02, 0.18, 1.35, r=0.07, puff=0.03, cuts=4)
    p.soft(LINEN, 0, 0.5, -0.7, 0.6, 0.12, 0.35, puff=0.03)

@prop('mattress')
def _(p):
    p.soft(T('cloth', '#a89c84'), 0, 0, 0, 1.3, 0.2, 1.95, r=0.05)
    p.soft(DYE, 0.05, 0.17, 0.3, 1.25, 0.08, 1.2, r=0.04, puff=0.05, cuts=5, ry=6)
    p.soft(LINEN, -0.2, 0.19, -0.7, 0.6, 0.12, 0.38, puff=0.03, ry=-10)

@prop('cot')
def _(p):
    for s in (-1, 1):
        p.rod(IRON, (s * 0.45, 0, -1), (s * 0.45, 0.95, -1), 0.02); p.rod(IRON, (s * 0.45, 0, 1), (s * 0.45, 0.75, 1), 0.02); p.rod(IRON, (s * 0.45, 0.45, -1), (s * 0.45, 0.45, 1), 0.02)
    p.rod(IRON, (-0.45, 0.95, -1), (0.45, 0.95, -1), 0.02); p.rod(IRON, (-0.45, 0.75, 1), (0.45, 0.75, 1), 0.02)
    for i in range(5): x = -0.3 + i * 0.15; p.rod(IRON, (x, 0.45, -1), (x, 0.95, -1), 0.01, seg=5); p.rod(IRON, (x, 0.45, 1), (x, 0.75, 1), 0.01, seg=5)
    p.soft(T('cloth', '#b8b8b0'), 0, 0.45, 0, 0.88, 0.14, 1.95, r=0.04); p.soft(DYE, 0, 0.5, 0.3, 0.94, 0.12, 1.3, r=0.05); p.soft(LINEN, 0, 0.58, -0.72, 0.55, 0.1, 0.35)

@prop('bedsprings')
def _(p):
    R = T('rust')
    for s in (-1, 1): p.rod(R, (s * 0.5, 0.3, -1), (s * 0.5, 0.3, 1), 0.02); p.rod(R, (-0.5, 0.3, s), (0.5, 0.3, s), 0.02); p.rod(R, (s * 0.5, 0, -1), (s * 0.5, 1.0, -1), 0.025); p.rod(R, (s * 0.5, 0, 1), (s * 0.5, 0.6, 1), 0.025)
    p.tube(R, [(-0.5, 1.0, -1), (0, 1.15, -1), (0.5, 1.0, -1)], 0.02)
    for i in range(9): p.rod(R, (-0.5, 0.3 - 0.03 * (i % 2), -0.8 + i * 0.2), (0.5, 0.28, -0.8 + i * 0.2), 0.008, seg=4)
    for i in range(5): p.rod(R, (-0.4 + i * 0.2, 0.29, -1), (-0.4 + i * 0.2, 0.29, 1), 0.008, seg=4)

@prop('table')
def _(p):
    p.box(OAK, 0, 0.72, 0, 1.8, 0.05, 0.95, bev=0.012); p.box(OAK, 0, 0.62, 0, 1.6, 0.1, 0.78)
    for sx in (-1, 1):
        for sz in (-1, 1): p.lathe(OAK, [(0.025, 0), (0.03, 0.3), (0.045, 0.4), (0.03, 0.48), (0.04, 0.62)], sx * 0.78, 0, sz * 0.37, seg=8)

@prop('smalltable')
def _(p):
    p.box(OAK, 0, 0.72, 0, 0.9, 0.04, 0.9); legs(p, OAK, 0.9, 0.9, 0.72, 0.03)

@prop('woodchair')
def _(p):
    p.box(OAK, 0, 0.43, 0, 0.44, 0.04, 0.42, bev=0.01); legs(p, OAK, 0.44, 0.42, 0.43, 0.02, 0.03)
    for s in (-1, 1): p.rod(OAK, (s * 0.19, 0.45, -0.19), (s * 0.19, 0.95, -0.23), 0.02)
    p.box(OAK, 0, 0.84, -0.225, 0.42, 0.1, 0.025)
    for i in (-1, 0, 1): p.rod(OAK, (i * 0.09, 0.46, -0.19), (i * 0.09, 0.85, -0.22), 0.01, seg=5)

@prop('couch')
def _(p):
    p.soft(DYEV, 0, 0.12, 0, 2.1, 0.25, 0.9, r=0.05, puff=0); legs(p, DARKW, 2.0, 0.8, 0.13, 0.03)
    p.soft(DYEV, 0, 0.3, -0.36, 2.1, 0.6, 0.2, r=0.08)
    for s in (-1, 1): p.soft(DYEV, s * 0.97, 0.15, 0, 0.22, 0.5, 0.92, r=0.09)
    for i in (-1, 0, 1):
        p.soft(DYEV, i * 0.58, 0.35, 0.08, 0.57, 0.16, 0.7, r=0.06, puff=0.025); p.soft(DYEV, i * 0.58, 0.48, -0.2, 0.57, 0.42, 0.16, r=0.07, puff=0.03, rx=-10)
    p.soft(T('cloth', '#a08050'), -0.65, 0.5, -0.05, 0.35, 0.33, 0.12, puff=0.04, rz=12, rx=-15, ry=20)

@prop('easy')
def _(p):
    p.soft(DYEV, 0, 0.12, 0, 0.9, 0.25, 0.85, puff=0); legs(p, DARKW, 0.8, 0.75, 0.13, 0.03)
    p.soft(DYEV, 0, 0.3, -0.34, 0.9, 0.7, 0.2, r=0.08); p.soft(DYEV, 0, 0.35, 0.08, 0.56, 0.16, 0.65, r=0.06)
    for s in (-1, 1): p.soft(DYEV, s * 0.37, 0.15, 0, 0.2, 0.5, 0.86, r=0.08)

@prop('shelves')
def _(p):
    for s in (-1, 1): p.box(WAL, s * 0.6, 0, 0, 0.04, 2.1, 0.34)
    p.box(DARKW, 0, 0, -0.16, 1.2, 2.1, 0.02, bev=0); p.box(WAL, 0, 2.1, 0, 1.3, 0.05, 0.38)
    for i in range(5):
        y = 0.08 + i * 0.4; p.box(WAL, 0, y, 0, 1.18, 0.03, 0.32, bev=0); books(p, -0.56, 0.56, y + 0.03, 0.02)

@prop('pineshelves')
def _(p):
    for s in (-1, 1): p.box(PINE, s * 0.9, 0, 0, 0.05, 2.4, 0.36)
    p.box(PINE, 0, 0, -0.17, 1.8, 2.4, 0.02, bev=0); p.box(PINE, 0, 0, 0, 0.04, 2.4, 0.34, bev=0)
    for i in range(6):
        y = 0.05 + i * 0.46; p.box(PINE, 0, y, 0, 1.8, 0.035, 0.35, bev=0)
        if i < 5:
            books(p, -0.86, -0.04, y + 0.035, 0.03)
            if i != 2: books(p, 0.04, 0.86, y + 0.035, 0.03)

@prop('bookpile')
def _(p):
    R = p.rng
    for k in range(3):
        y = 0
        for i in range(R.randint(3, 7)):
            h = R.uniform(0.03, 0.06); p.box(R.choice(BOOKS), k * 0.3 - 0.3, y, R.uniform(-0.03, 0.03) + (k % 2) * 0.15, 0.24, h, 0.17, bev=0, ry=R.uniform(-20, 20)); y += h

@prop('dresser')
def _(p):
    p.box(WAL, 0, 0.1, 0, 1.3, 0.8, 0.5); p.box(WAL, 0, 0.9, 0, 1.36, 0.04, 0.54); legs(p, WAL, 1.3, 0.5, 0.1, 0.03); drawers(p, WAL, 0, 0.12, 0.255, 1.26, 0.76, 3)

@prop('wardrobe')
def _(p):
    p.box(WAL, 0, 0.08, 0, 1.2, 1.95, 0.6); p.box(WAL, 0, 2.03, 0, 1.3, 0.08, 0.66); p.box(DARKW, 0, 0, 0, 1.24, 0.1, 0.62)
    for s in (-1, 1):
        p.box(WAL, s * 0.29, 0.15, 0.305, 0.56, 1.82, 0.02); p.box(DARKW, s * 0.29, 1.1, 0.318, 0.4, 0.75, 0.01); p.box(DARKW, s * 0.29, 0.28, 0.318, 0.4, 0.7, 0.01); p.ball(BRASS, s * 0.06, 1.05, 0.33, 0.02, sub=1)

@prop('writingdesk')
def _(p):
    p.box(WAL, 0, 0.73, 0, 1.4, 0.04, 0.7); p.box(WAL, 0.45, 0, 0, 0.42, 0.73, 0.64); drawers(p, WAL, 0.45, 0.05, 0.325, 0.42, 0.66, 3)
    p.box(WAL, -0.66, 0, 0, 0.05, 0.73, 0.64); p.box(WAL, -0.2, 0.3, -0.3, 0.9, 0.43, 0.02, bev=0)

@prop('fireplace')
def _(p):
    B = T('brick')
    for s in (-1, 1): p.box(B, s * 0.65, 0, 0, 0.4, 1.1, 0.5, bev=0)
    p.box(B, 0, 0.85, 0, 0.9, 0.25, 0.5, bev=0); p.box(M('#0c0a09', rough=1), 0, 0, -0.2, 0.9, 0.85, 0.1, bev=0)
    p.box(T('rock', '#6a645c'), 0, 0, 0.2, 2.0, 0.08, 0.9); p.box(WHITE, 0, 1.1, 0.03, 2.0, 0.08, 0.6, bev=0.015)
    for s in (-1, 1): p.box(WHITE, s * 0.9, 0.08, 0.2, 0.14, 1.02, 0.14)
    p.box(T('plaster'), 0, 1.18, -0.08, 1.6, 2.2, 0.34, bev=0)
    for i in range(3): p.rod(T('bark'), (-0.3, 0.15 + (i == 2) * 0.1, -0.05 + i * 0.08 - (i == 2) * 0.12), (0.3, 0.16 + (i == 2) * 0.1, -0.02 + i * 0.07 - (i == 2) * 0.12), 0.06)
    p.box(M('#ff5a1a', emis=4), 0, 0.08, 0.02, 0.5, 0.03, 0.2, bev=0)

@prop('rug', flat=1)
def _(p):
    p.aodist = 0
    p.box(DYE, 0, 0, 0, 2.6, 0.012, 1.8, bev=0); p.box(T('cloth', '#b09a70'), 0, 0.012, 0, 2.3, 0.003, 1.5, bev=0); p.box(DYE, 0, 0.015, 0, 2.15, 0.003, 1.35, bev=0)
    p.box(T('cloth', '#b09a70'), 0, 0.018, 0, 0.6, 0.003, 0.6, bev=0, ry=45); p.box(DYE, 0, 0.021, 0, 0.4, 0.003, 0.4, bev=0, ry=45)

@prop('floorlamp')
def _(p):
    p.lathe(BRASS, [(0.16, 0), (0.15, 0.03), (0.03, 0.06), (0.015, 0.1), (0.015, 1.35)], seg=12)
    p.lathe(M('#e8c890', emis=1.6), [(0.24, 1.3), (0.16, 1.62)], seg=16, cap=False); p.ball(WARM, 0, 1.42, 0, 0.05, sub=1)

@prop('tablelamp')
def _(p):
    p.lathe(M('#5a6a78', rough=0.2), [(0.07, 0), (0.11, 0.1), (0.08, 0.22), (0.02, 0.28), (0.015, 0.36)], seg=12)
    p.lathe(M('#f0d0a0', emis=1.8), [(0.18, 0.3), (0.11, 0.52)], seg=14, cap=False)

@prop('pendant', hang=1)
def _(p):
    p.ground = False; p.rod(BLACK, (0, -0.5, 0), (0, 0, 0), 0.008, seg=4)
    p.lathe(M('#2e4a3a', rough=0.3), [(0.22, -0.7), (0.18, -0.62), (0.05, -0.52), (0.03, -0.48)], seg=16, cap=False); p.ball(WARM, 0, -0.66, 0, 0.06, sub=1)

@prop('bulb', hang=1)
def _(p):
    p.ground = False; p.rod(BLACK, (0, -0.4, 0), (0, 0, 0), 0.007, seg=4); p.cyl(BRASS, 0, -0.46, 0, 0.02, 0.06, seg=8); p.ball(WARM, 0, -0.5, 0, 0.045, sub=1)

@prop('fluoro', hang=1)
def _(p):
    p.ground = False; p.box(M('#b0b0a8'), 0, -0.08, 0, 1.3, 0.08, 0.3); p.box(COOL, 0, -0.1, 0, 1.2, 0.02, 0.2, bev=0)

@prop('sconce', wall=1)
def _(p):
    p.ground = False; p.box(BRASS, 0, -0.1, 0.01, 0.1, 0.2, 0.02); p.rod(BRASS, (0, 0, 0), (0, 0.05, 0.15), 0.012); p.lathe(M('#ffd8a0', emis=3), [(0.05, 0.03), (0.09, 0.2)], 0, 0, 0.15, seg=10, cap=False)

@prop('counter')
def _(p):
    C = M('#c8c0a8', rough=0.5)
    p.box(C, 0, 0.1, 0, 2.4, 0.78, 0.6); p.box(BLACK, 0, 0, -0.03, 2.4, 0.1, 0.52, bev=0); p.box(T('marble', '#8a8478', rough=0.3), 0, 0.88, 0.01, 2.44, 0.04, 0.64)
    for i in range(4):
        x = -0.9 + i * 0.6; p.box(C, x, 0.14, 0.305, 0.56, 0.54, 0.02); p.box(C, x, 0.71, 0.305, 0.56, 0.14, 0.02); p.box(CHROME, x, 0.77, 0.325, 0.12, 0.015, 0.02, bev=0); p.box(CHROME, x + 0.2, 0.52, 0.325, 0.015, 0.12, 0.02, bev=0)
    p.box(C, 0, 1.5, -0.14, 2.4, 0.7, 0.34)
    for i in range(4): p.box(C, -0.9 + i * 0.6, 1.52, 0.035, 0.56, 0.66, 0.02); p.box(CHROME, -0.7 + i * 0.6, 1.58, 0.055, 0.015, 0.1, 0.02, bev=0)
    p.box(STEEL, -0.5, 0.921, 0.02, 0.6, 0.005, 0.4, bev=0); p.tube(CHROME, [(-0.5, 0.92, -0.22), (-0.5, 1.15, -0.22), (-0.5, 1.18, -0.1), (-0.5, 1.12, -0.06)], 0.015)
    p.lathe(M('#8a2a20', rough=0.3), [(0.1, 0), (0.11, 0.12), (0.05, 0.18), (0.02, 0.2)], 0.6, 0.92, 0, seg=12)

@prop('fridge')
def _(p):
    p.box(CREAM, 0, 0.05, 0, 0.8, 1.75, 0.7, bev=0.05, seg=2); p.box(CREAM, 0, 0.1, 0.37, 0.78, 1.15, 0.06, bev=0.02); p.box(CREAM, 0, 1.28, 0.37, 0.78, 0.5, 0.06, bev=0.02)
    p.box(CHROME, -0.3, 0.9, 0.42, 0.03, 0.28, 0.04); p.box(CHROME, -0.3, 1.33, 0.42, 0.03, 0.2, 0.04); p.box(BLACK, 0, 0, 0, 0.76, 0.06, 0.66, bev=0)

@prop('bookfridge')
def _(p):
    p.box(CREAM, 0, 0, -0.3, 0.8, 1.8, 0.1); p.box(CREAM, 0, 1.7, 0, 0.8, 0.1, 0.7); p.box(CREAM, 0, 0, 0, 0.8, 0.15, 0.7)
    for s in (-1, 1): p.box(CREAM, s * 0.37, 0, 0, 0.06, 1.8, 0.7)
    pale = [M(c, rough=0.8) for c in ('#d8d0b8', '#c8c4b4', '#e0dccf', '#bfb49a')]
    for i in range(4):
        y = 0.15 + i * 0.39; p.box(STEEL, 0, y, 0, 0.68, 0.01, 0.6, bev=0)
        for k in range(8): p.box(p.rng.choice(pale), -0.29 + k * 0.083, y + 0.01, 0.05, 0.075, p.rng.uniform(0.26, 0.32), 0.3, bev=0)
    p.push(0.4, 0, 0.35, ry=110); p.box(CREAM, -0.4, 0.1, 0.03, 0.8, 1.68, 0.07, bev=0.02); p.pop()

@prop('heater')
def _(p):
    p.lathe(M('#b8b4a8', rough=0.5, metal=0.3), [(0.28, 0), (0.3, 0.05), (0.3, 1.45), (0.25, 1.55), (0.06, 1.6), (0.06, 2.6)], seg=16)
    p.tube(M('#a0603a', metal=1, rough=0.4), [(0.15, 1.55, 0), (0.15, 1.9, 0), (0.6, 1.9, 0)], 0.02); p.box(IRON, 0, 0.15, 0.3, 0.16, 0.16, 0.06); p.box(M('#ff7a2a', emis=5), 0, 0.2, 0.335, 0.06, 0.04, 0.01, bev=0)

@prop('radiator')
def _(p):
    for i in range(12): p.box(M('#b8b0a0', rough=0.5, metal=0.4), -0.44 + i * 0.08, 0.1, 0, 0.05, 0.6, 0.18, bev=0.015)
    p.rod(IRON, (-0.5, 0.15, 0), (0.5, 0.15, 0), 0.025); p.rod(IRON, (-0.5, 0.65, 0), (0.5, 0.65, 0), 0.025)

@prop('bathtub')
def _(p):
    p.lathe(WHITE, [(0.3, 0.12), (0.4, 0.3), (0.42, 0.6), (0.38, 0.6), (0.34, 0.3), (0, 0.25)], seg=20, sc=(2, 1, 1))
    for sx in (-1, 1):
        for sz in (-1, 1): p.ball(BRASS, sx * 0.5, 0.08, sz * 0.2, 0.08, sub=1)

@prop('piano')
def _(p):
    L = M('#15120f', rough=0.2)
    p.box(L, 0, 0, -0.1, 1.5, 1.25, 0.4, bev=0.02); p.box(L, 0, 0.62, 0.2, 1.5, 0.1, 0.3); p.box(M('#e8e4d8', rough=0.3), 0, 0.72, 0.24, 1.3, 0.03, 0.16, bev=0)
    for i in range(36):
        if i % 7 not in (2, 6): p.box(BLACK, -0.62 + i * 0.036, 0.75, 0.2, 0.014, 0.015, 0.09, bev=0)
    for s in (-1, 1): p.box(L, s * 0.7, 0, 0.28, 0.06, 0.62, 0.06)
    p.box(L, 0, 0.45, 0.75, 0.8, 0.06, 0.35)
    for sx in (-1, 1):
        for sz in (-1, 1): p.box(L, sx * 0.36, 0, 0.75 + sz * 0.13, 0.04, 0.45, 0.04, bev=0)

@prop('curtain', wall=1)
def _(p):
    p.ground = False
    for s in (-1, 1): p.sheet(DYEV, lambda u, v, s=s: (s * (0.55 + u * 0.45), v * 2.5, 0.12 + 0.04 * math.sin(u * 18)), 12, 2, sway=0.1)
    p.rod(BRASS, (-1.1, 2.52, 0.12), (1.1, 2.52, 0.12), 0.015)

@prop('door')
def _(p):
    # hinged at x=0, extends to +x
    p.box(DYEF, 0.5, 0, 0, 1.0, 2.2, 0.05, bev=0.008)
    for z in (-0.03, 0.03):
        for x in (0.28, 0.72):
            p.box(DYEF, x, 0.2, z, 0.32, 0.8, 0.015); p.box(DYEF, x, 1.2, z, 0.32, 0.8, 0.015)
        p.ball(M('#c8d8e0', rough=0.05, metal=0.5), 0.9, 1.0, z * 2, 0.035, sub=1)

@prop('steeldoor')
def _(p):
    S = T('steel', '#5a5e62', metal=0.8)
    p.box(S, 0.6, 0, 0, 1.2, 2.3, 0.1, bev=0.015)
    for i, c in enumerate(('#c02020', '#d8b020', '#20a040', '#2050d0')):
        for z in (-0.06, 0.06): p.box(IRON, 1.05, 0.8 + i * 0.25, z, 0.16, 0.1, 0.03); p.box(M(c, emis=1.5), 1.05, 0.83 + i * 0.25, z * 1.3, 0.05, 0.04, 0.02, bev=0)
    for y in (0.4, 1.9): p.box(IRON, 0.6, y, 0.06, 1.1, 0.1, 0.03)

@prop('ashdoor')
def _(p):
    p.box(T('ash', '#3a3a3c'), 0.6, 0, 0, 1.2, 2.4, 0.08, bev=0.01)

# ------------------------------------------------------------------ story objects
def trunk(p, body, trim, open_=False):
    p.box(body, 0, 0.02, 0, 1.0, 0.5, 0.56, bev=0.02)
    for x in (-0.3, 0.3): p.box(trim, x, 0.015, 0, 0.06, 0.51, 0.575, bev=0)
    for sx in (-1, 1):
        for sz in (-1, 1): p.box(BRASS, sx * 0.47, 0, sz * 0.25, 0.08, 0.1, 0.08)
        p.box(IRON, sx * 0.51, 0.3, 0, 0.03, 0.04, 0.18)
    p.box(BRASS, 0, 0.4, 0.285, 0.1, 0.1, 0.02)
    if open_:
        p.push(0, 0.52, -0.28, rx=-100); p.box(body, 0, 0, 0.28, 1.0, 0.14, 0.56, bev=0.03)
        for x in (-0.3, 0.3): p.box(trim, x, 0, 0.28, 0.06, 0.15, 0.575, bev=0)
        p.pop(); R = p.rng
        for i in range(26): p.box(PAPER if i % 4 else M('#c8b48a', rough=0.9), R.uniform(-0.35, 0.35), 0.52 + R.uniform(0, 0.12), R.uniform(-0.15, 0.15), 0.2, 0.006, 0.26, bev=0, ry=R.uniform(0, 180), rx=R.uniform(-25, 25))
    else:
        p.box(body, 0, 0.52, 0, 1.0, 0.14, 0.56, bev=0.03, seg=2)
        for x in (-0.3, 0.3): p.box(trim, x, 0.52, 0, 0.06, 0.15, 0.575, bev=0)
@prop('trunk')
def _(p): trunk(p, T('leather', '#1c1a1a'), M('#2a2624', rough=0.5))
@prop('trunkopen')
def _(p): trunk(p, T('leather', '#1c1a1a'), M('#2a2624', rough=0.5), True)
@prop('cedartrunk')
def _(p): trunk(p, T('wood', '#8a4a2a'), DARKW)

@prop('papers', flat=1)
def _(p):
    p.aodist = 0; R = p.rng
    for i in range(22):
        a = R.uniform(0, 6.3); r = R.random() ** 0.7 * 1.2
        p.box(PAPER if i % 5 else M('#c9b88e', rough=0.9), math.cos(a) * r, 0.004 + i * 0.0015, math.sin(a) * r, 0.21, 0.003, 0.28, bev=0, ry=R.uniform(0, 180))
@prop('paperstack')
def _(p):
    R = p.rng
    for i in range(10): p.box(PAPER, R.uniform(-0.01, 0.01), i * 0.012, R.uniform(-0.01, 0.01), 0.22, 0.012, 0.29, bev=0, ry=R.uniform(-8, 8))
@prop('page', hang=1)
def _(p):
    p.ground = False; p.aodist = 0
    p.sheet(M('#e8e0c8', emis=0.5), lambda u, v: ((u - 0.5) * 0.3, (v - 0.5) * 0.4, 0.03 * math.sin(u * 3)), 4, 1)
    for i in range(9): p.box(M('#3a342c'), -0.01 * (i % 3), 0.13 - i * 0.032, 0.03, 0.2 - 0.03 * (i % 3), 0.01, 0.004, bev=0)
@prop('letter')
def _(p):
    p.aodist = 0; p.box(M('#e6dcc4', emis=0.35), 0, 0, 0, 0.26, 0.012, 0.15, bev=0); p.box(M('#a02020', emis=0.6), 0.08, 0.012, -0.04, 0.04, 0.003, 0.04, bev=0)
@prop('book')
def _(p):
    p.box(M('#1c1c20', rough=0.6), 0, 0, 0, 0.24, 0.07, 0.3, bev=0.005); p.box(PAPER, 0.008, 0.008, 0, 0.23, 0.054, 0.285, bev=0); p.box(M('#3a6ad8', emis=1.2), 0, 0.07, -0.05, 0.14, 0.003, 0.03, bev=0)
@prop('vhs')
def _(p):
    p.box(BLACK, 0, 0, 0, 0.26, 0.04, 0.15, bev=0.005); p.box(M('#e0d8c0', emis=0.4), 0, 0.04, 0.02, 0.16, 0.003, 0.07, bev=0)
@prop('tapes')
def _(p):
    for i in range(7): p.box(BLACK, 0, i * 0.03, 0, 0.19, 0.028, 0.105, bev=0, ry=i * 7); p.box(PAPER, 0, i * 0.03 + 0.006, 0.053, 0.12, 0.015, 0.004, bev=0, ry=i * 7)

@prop('candle')
def _(p):
    p.lathe(BRASS, [(0.06, 0), (0.07, 0.015), (0.03, 0.02)], seg=10); p.cyl(M('#e8dcc0', rough=0.5, emis=0.15), 0, 0.02, 0, 0.025, 0.18, seg=10)
    p.lathe(M('#ffb050', emis=14), [(0, 0.21), (0.012, 0.225), (0, 0.26)], seg=6)
@prop('candles')
def _(p):
    R = p.rng
    for i in range(7):
        a = i * 2.4; r = 0.06 + i * 0.035; h = R.uniform(0.08, 0.3); x, z = math.cos(a) * r, math.sin(a) * r
        p.cyl(M('#e0d4b8', rough=0.5, emis=0.12), x, 0, z, 0.03, h, seg=8); p.lathe(M('#ffb050', emis=14), [(0, h + 0.01), (0.012, h + 0.025), (0, h + 0.06)], x, 0, z, seg=5)

@prop('hi8')
def _(p):
    for i in range(3): a = i * 2.094; p.rod(IRON, (math.cos(a) * 0.35, 0, math.sin(a) * 0.35), (0, 1.25, 0), 0.012, seg=5)
    p.rod(IRON, (0, 1.0, 0), (0, 1.4, 0), 0.015); p.box(BLACK, 0, 1.4, 0, 0.1, 0.13, 0.26, bev=0.015)
    p.cyl(BLACK, 0, 1.465, 0.13, 0.04, 0.08, rx=90); p.cyl(GLASS, 0, 1.465, 0.21, 0.032, 0.005, rx=90); p.box(BLACK, -0.07, 1.5, -0.08, 0.04, 0.04, 0.1); p.ball(M('#ff2010', emis=8), 0.03, 1.52, 0.13, 0.01, sub=1)
@prop('wallcam', wall=1)
def _(p):
    p.ground = False; p.box(BLACK, 0, -0.06, 0.01, 0.1, 0.12, 0.02); p.rod(IRON, (0, 0, 0), (0, 0, 0.12), 0.012)
    p.push(0, 0, 0.18, rx=20); p.box(BLACK, 0, -0.05, 0, 0.09, 0.1, 0.2, bev=0.012); p.cyl(GLASS, 0, 0, 0.1, 0.03, 0.04, rx=90); p.ball(M('#ff2010', emis=8), 0.03, 0.04, 0.1, 0.008, sub=1); p.pop()
@prop('arriflex')
def _(p):
    for i in range(3): a = i * 2.094; p.beam(OAK, (math.cos(a) * 0.45, 0, math.sin(a) * 0.45), (0, 1.2, 0), 0.035)
    p.cyl(IRON, 0, 1.18, 0, 0.08, 0.1); p.box(M('#3a3c3e', metal=0.6, rough=0.4), 0, 1.28, 0, 0.16, 0.2, 0.3, bev=0.02)
    for z in (-0.1, 0.1): p.cyl(BLACK, -0.03, 1.6, z, 0.13, 0.06, rz=-90, seg=16)
    p.cyl(BLACK, 0, 1.38, 0.15, 0.05, 0.16, rx=90); p.box(BLACK, 0, 1.3, 0.33, 0.2, 0.16, 0.05); p.rod(IRON, (0.05, 1.25, -0.05), (0.15, 1.1, -0.45), 0.012)
@prop('transit')
def _(p):
    for i in range(3): a = i * 2.094; p.beam(M('#c8a030'), (math.cos(a) * 0.5, 0, math.sin(a) * 0.5), (0, 1.3, 0), 0.04)
    p.cyl(IRON, 0, 1.28, 0, 0.1, 0.06); p.cyl(M('#d8a020', metal=0.3), 0, 1.34, 0, 0.07, 0.08)
    for s in (-1, 1): p.box(M('#d8a020', metal=0.3), s * 0.06, 1.42, 0, 0.02, 0.14, 0.06)
    p.cyl(BLACK, 0, 1.52, -0.15, 0.035, 0.3, rx=90)
@prop('laser')
def _(p):
    for i in range(3): a = i * 2.094; p.rod(IRON, (math.cos(a) * 0.3, 0, math.sin(a) * 0.3), (0, 1.1, 0), 0.012, seg=5)
    p.box(M('#c02020'), 0, 1.1, 0, 0.08, 0.06, 0.18, bev=0.01); p.ball(M('#ff2010', emis=12), 0, 1.13, 0.095, 0.012, sub=1)
@prop('tape', flat=1)
def _(p):
    p.aodist = 0; p.box(M('#e0b020', rough=0.4), 0, 0.003, 0, 0.04, 0.004, 3.0, bev=0)
    for i in range(30): p.box(BLACK, 0.008, 0.007, -1.45 + i * 0.1, 0.02 if i % 5 else 0.035, 0.002, 0.008, bev=0)
    p.box(M('#e0b020'), 0, 0, 1.52, 0.08, 0.08, 0.08, bev=0.015)

@prop('monitors')
def _(p):
    p.box(T('planks'), 0, 0.72, 0, 2.2, 0.05, 0.8); legs(p, IRON, 2.2, 0.8, 0.72, 0.025)
    for i, x in enumerate((-0.75, -0.25, 0.25)):
        for k in range(2 if i < 2 else 1):
            y = 0.77 + k * 0.42; p.box(M('#2a2a2c'), x, y, -0.1, 0.46, 0.4, 0.42, bev=0.02); p.picture(f'c{(i * 2 + k) % 4}', x - 0.03, y + 0.06, 0.113, 0.32, 0.27, emis=2.2, flip=i == 2)
    p.box(CREAM, 0.78, 0.77, -0.05, 0.4, 0.14, 0.4); p.box(CREAM, 0.78, 0.91, -0.1, 0.36, 0.34, 0.36, bev=0.02); p.box(M('#60c080', emis=1.4), 0.78, 0.96, 0.082, 0.27, 0.22, 0.01, bev=0); p.box(CREAM, 0.78, 0.77, 0.28, 0.4, 0.03, 0.15)
    p.box(BLACK, 0.25, 0.77, 0.27, 0.4, 0.08, 0.2); p.box(M('#40ff60', emis=4), 0.3, 0.8, 0.372, 0.08, 0.02, 0.005, bev=0)
    for i in range(4): p.tube(BLACK, [(-0.8 + i * 0.5, 0.75, -0.35), (-0.8 + i * 0.5, 0.3, -0.5), (-0.6 + i * 0.6, 0.01, -0.7), (i * 0.7 - 0.5, 0.01, -1.4)], 0.012, seg=4)
@prop('monitor')
def _(p):
    p.box(M('#2a2a2c'), 0, 0, 0, 0.5, 0.44, 0.45, bev=0.02); p.box(SCREEN, -0.03, 0.07, 0.226, 0.36, 0.3, 0.01, bev=0)
@prop('walkie')
def _(p):
    p.box(BLACK, 0, 0, 0, 0.07, 0.18, 0.04, bev=0.008); p.rod(BLACK, (0.02, 0.18, 0), (0.02, 0.32, 0), 0.007, seg=5); p.box(M('#60ff80', emis=5), -0.01, 0.12, 0.021, 0.03, 0.02, 0.004, bev=0)
@prop('phone')
def _(p):
    p.box(DYEF, 0, 0, 0, 0.2, 0.08, 0.22, bev=0.02); p.box(DYEF, 0, 0.09, -0.03, 0.24, 0.04, 0.06, bev=0.015); p.cyl(CREAM, 0, 0.08, 0.05, 0.045, 0.01)
@prop('answering')
def _(p):
    p.box(BLACK, 0, 0, 0, 0.24, 0.06, 0.18, bev=0.01); p.ball(M('#ff2010', emis=10), 0.08, 0.065, 0.06, 0.01, sub=1)

@prop('jewelbox')
def _(p):
    p.box(WAL, 0, 0, 0, 0.3, 0.12, 0.2, bev=0.01); p.box(M('#c8b088', rough=0.3), 0, 0.12, 0, 0.31, 0.04, 0.21, bev=0.015); p.box(BRASS, 0, 0.08, 0.105, 0.03, 0.04, 0.01, bev=0)
@prop('dollhouse')
def _(p):
    p.box(OAK, 0, 0.5, 0, 1.0, 0.04, 0.6); legs(p, OAK, 1.0, 0.6, 0.5)
    W = M('#d8d0c0'); p.box(W, 0, 0.54, -0.22, 0.8, 0.6, 0.02, bev=0); p.box(W, 0, 0.84, 0, 0.8, 0.02, 0.45, bev=0); p.box(W, 0, 0.54, 0, 0.02, 0.6, 0.45, bev=0)
    for s in (-1, 1): p.box(W, s * 0.4, 0.54, 0, 0.02, 0.6, 0.45, bev=0)
    p.prism(T('roof'), [(-0.46, 0), (0.46, 0), (0, 0.3)], 0.5, 0, 1.14, 0); p.box(BLACK, 0.2, 0.56, -0.205, 0.1, 0.18, 0.01, bev=0)
    p.cyl(M('#b02030'), -0.2, 0.54, 0.05, 0.04, 0.1, 0.015, seg=8); p.ball(M('#e0c0a0'), -0.2, 0.66, 0.05, 0.025, sub=1)
@prop('basinet')
def _(p):
    p.lathe(STEEL, [(0.11, 0), (0.12, 0.1), (0.11, 0.18), (0.07, 0.26), (0, 0.33)], seg=14); p.prism(STEEL, [(0, 0.04), (0.12, 0.11), (0, 0.2)], 0.16, 0, 0, 0.09, ry=-90)
    p.box(BLACK, 0, 0.14, 0.17, 0.12, 0.012, 0.04, bev=0)
@prop('keys')
def _(p):
    p.aodist = 0
    for i, c in enumerate(('#d02020', '#e0b820', '#20b040', '#2860e0')): p.box(M(c, emis=2, metal=0.5), (i - 1.5) * 0.05, 0, 0, 0.025, 0.01, 0.12, bev=0, ry=(i - 1.5) * 15)
@prop('fishtank')
def _(p):
    p.box(DARKW, 0, 0, 0, 0.9, 0.75, 0.4); p.box(M('#3a8aa0', emis=0.9, rough=0.1), 0, 0.75, 0, 0.8, 0.45, 0.35, bev=0); p.box(BLACK, 0, 1.2, 0, 0.84, 0.05, 0.38)
    for i in range(4): p.ball(M('#ff8020', emis=3), -0.25 + i * 0.16, 0.9 + (i % 2) * 0.12, 0.18, 0.03, sc=(1.5, 1, 0.3), sub=1)
@prop('nightlight')
def _(p):
    p.ball(M('#80b0ff', emis=4), 0, 0.06, 0, 0.08, sc=(1, 0.3, 1), sub=1); p.ball(M('#c0d8ff', emis=5), 0, 0.09, 0, 0.03, sub=1)
@prop('dartgun')
def _(p):
    p.box(M('#ff6a10', emis=0.6), 0, 0.06, 0, 0.05, 0.07, 0.24, bev=0.01); p.box(M('#40e040', emis=0.6), 0, 0, -0.06, 0.04, 0.08, 0.05); p.cyl(M('#40e040', emis=0.6), 0, 0.1, 0.12, 0.02, 0.06, rx=90)
@prop('drawings', wall=1)
def _(p):
    p.ground = False; p.aodist = 0; R = p.rng
    for i in range(9):
        x, y = (i % 3 - 1) * 0.45 + R.uniform(-0.05, 0.05), (i // 3) * 0.38 + R.uniform(-0.04, 0.04)
        p.push(x, y, 0.01 + i * 0.001, rz=R.uniform(-8, 8)); p.box(PAPER, 0, 0, 0, 0.36, 0.28, 0.004, bev=0)
        p.picture(f'd{(i * 3 + i // 4) % 4}', 0, 0, 0.004, 0.36, 0.28, flip=i >= 4)
        p.pop()
@prop('wallnotes', wall=1)
def _(p):
    p.ground = False; p.aodist = 0; R = p.rng
    for i in range(24):
        p.box(R.choice([PAPER, PAPER, M('#c9b88e'), M('#9ab89a'), M('#151515')]), R.uniform(-1.1, 1.1), R.uniform(0, 1.3), 0.01 + i * 0.001, 0.2, 0.26, 0.004, bev=0, rz=R.uniform(-12, 12))
def framed(p, name, x, y, w, h, wood=DARKW, mat=0.04):
    t = 0.03
    p.box(wood, x, y, 0.012, w, h, 0.024, bev=0.004)
    for s in (-1, 1): p.box(wood, x + s * (w - t) / 2, y, 0.03, t, h, 0.016, bev=0.004)
    for v in (0, h - t): p.box(wood, x, y + v, 0.03, w - 2 * t, t, 0.016, bev=0.004)
    p.box(PAPER, x, y + t, 0.026, w - 2 * t, h - 2 * t, 0.004, bev=0)
    p.picture(name, x, y + t + mat, 0.031, w - 2 * (t + mat), h - 2 * (t + mat))
def gallery(p, first):
    p.ground = False; R = p.rng
    for i in range(8):
        x, y = (i % 4 - 1.5) * 0.56 + R.uniform(-0.03, 0.03), (i // 4) * 0.54 + R.uniform(-0.04, 0.04)
        w, h = R.choice(((0.46, 0.36), (0.34, 0.44), (0.4, 0.4), (0.48, 0.38)))
        framed(p, f'p{first + (i * 3) % 8}', x, y, w, h, R.choice((DARKW, OAK, BLACK, BRASS)), R.uniform(0.02, 0.05))
@prop('photos', wall=1)
def _(p): gallery(p, 0)
@prop('photos2', wall=1)
def _(p): gallery(p, 8)
@prop('print', wall=1)
def _(p):  # one press photograph, mounted
    p.ground = False; framed(p, 'n0', 0, 0, 0.9, 0.68, BLACK, 0.08)
@prop('polaroids', wall=1)
def _(p):
    p.ground = False; p.aodist = 0; R = p.rng
    for i in range(15):
        x, y = (i % 5 - 2) * 0.3 + R.uniform(-0.03, 0.03), (i // 5) * 0.36 + R.uniform(-0.03, 0.03)
        p.push(x, y, 0.01 + i * 0.0008, rz=R.uniform(-10, 10)); p.box(M('#d8d6cc', rough=0.5), 0, 0, 0, 0.24, 0.29, 0.004, bev=0)
        p.picture(f'h{(i * 3) % 8}', 0, 0.06, 0.004, 0.21, 0.21, flip=i >= 8); p.pop()
@prop('claws', flat=1)
def _(p):
    p.aodist = 0
    for i in range(4): p.prism(M('#080604', rough=1), [(-0.015, 0), (0, -0.3 - i % 2 * 0.06), (0.015, 0), (0, 0.3)], 0.01, (i - 1.5) * 0.07, 0.006, 0, rx=-90, rz=10)
@prop('jars')
def _(p):
    R = p.rng
    for i in range(6):
        x = (i % 3 - 1) * 0.14; z = (i // 3) * 0.14; h = R.uniform(0.12, 0.22)
        p.cyl(M(R.choice(('#7a6a50', '#5a6a60', '#8a8070', '#6a5040')), rough=0.15), x, 0, z, 0.055, h, seg=10); p.cyl(BRASS, x, h, z, 0.05, 0.02, seg=10)
@prop('cardboard')
def _(p):
    C = M('#9a7a52', rough=0.9); p.box(C, 0, 0, 0, 0.6, 0.45, 0.45, bev=0.01); p.box(M('#b8a078', rough=0.4), 0, 0.45, 0, 0.61, 0.004, 0.07, bev=0)
@prop('boxes')
def _(p):
    C = M('#9a7a52', rough=0.9); C2 = M('#8a6c48', rough=0.9)
    for x, y, z, w, h, r in ((0, 0, 0, 0.7, 0.5, 0), (0.72, 0, 0.05, 0.6, 0.45, 8), (0.1, 0.5, 0, 0.55, 0.4, -10), (0.3, 0, 0.6, 0.5, 0.35, 20)):
        p.box(C if r % 20 == 0 else C2, x - 0.3, y, z - 0.2, w, h, 0.5, bev=0.01, ry=r); p.box(M('#b8a078', rough=0.4), x - 0.3, y + h, z - 0.2, w + 0.005, 0.004, 0.07, bev=0, ry=r)
@prop('barricade')
def _(p):
    R = p.rng
    for i in range(9): p.box(T('planks'), R.uniform(-0.2, 0.2), 0.2 + i * 0.24, R.uniform(-0.1, 0.1), 2.6, 0.2, 0.05, rz=R.uniform(-14, 14), bev=0.005)
    p.box(WAL, -0.5, 0, 0.4, 1.0, 1.0, 0.5, ry=10); p.box(T('planks'), 0.6, 0, 0.4, 0.8, 0.7, 0.6, ry=-15); p.box(OAK, 0, 1.0, 0.3, 1.6, 0.06, 0.8, rz=8)
    p.lathe(STEEL, [(0.11, 0), (0.12, 0.1), (0.11, 0.18), (0.07, 0.26), (0, 0.33)], 0, 2.3, 0, seg=12)
@prop('workbench')
def _(p):
    p.box(T('planks'), 0, 0.85, 0, 2.0, 0.08, 0.8); p.box(T('planks'), 0, 0.2, 0, 1.9, 0.04, 0.7)
    for sx in (-1, 1):
        for sz in (-1, 1): p.box(PINE, sx * 0.9, 0, sz * 0.33, 0.08, 0.85, 0.08)
    p.box(T('timber', '#8a7050'), 0, 0.93, -0.38, 2.0, 0.9, 0.03, bev=0); p.box(M('#3a5a7a', metal=0.6), 0.7, 0.93, 0.3, 0.15, 0.14, 0.2)
    for i in range(6): p.box(IRON if i % 2 else M('#8a2a20'), -0.7 + i * 0.28, 1.2, -0.35, 0.04, 0.3 + (i % 3) * 0.08, 0.03, bev=0)
    p.box(PINE, -0.3, 0.93, 0.05, 1.0, 0.04, 0.15, ry=12)
@prop('lumber')
def _(p):
    for j in range(5):
        for i in range(6): p.box(PINE, -0.55 + i * 0.22 + (j % 2) * 0.03, 0.1 + j * 0.09, p.rng.uniform(-0.1, 0.1), 0.2, 0.07, 3.2, bev=0)
    for z in (-1.1, 1.1): p.box(DARKW, 0, 0, z, 1.4, 0.1, 0.1, bev=0)

# ------------------------------------------------------------------ expedition
@prop('tent')
def _(p):
    def f(u, v):
        a = u * math.tau; e = v * math.pi / 2; k = math.cos(e)
        return (math.cos(a) * 1.05 * k * (1 + 0.06 * math.cos(4 * a)), math.sin(e) * 1.3, math.sin(a) * 1.35 * k)
    p.sheet(DYE, f, 20, 7)
    for q in range(4):
        p.tube(BLACK, [tuple(c * 1.01 for c in f(0.125 + q * 0.25, j / 7)) for j in range(8)], 0.015, seg=4)
    p.sheet(M('#151515', rough=0.9), lambda u, v: tuple(c * 1.012 for c in f(0.25 + (u - 0.5) * 0.14 * (1 - v * 0.8), v * 0.62)), 4, 5)
@prop('pack')
def _(p):
    p.soft(DYE, 0, 0, 0, 0.4, 0.65, 0.28, r=0.08); p.soft(DYE, 0, 0.1, 0.16, 0.28, 0.3, 0.1, r=0.04); p.soft(M('#2a2a2a', rough=0.8), 0, 0.6, 0, 0.42, 0.12, 0.3, r=0.05)
    p.cyl(M('#3a5a8a', rough=0.8), -0.25, 0.8, 0, 0.09, 0.5, rz=-90)
    for s in (-1, 1): p.box(BLACK, s * 0.1, 0.05, 0.215, 0.03, 0.55, 0.01, bev=0)
@prop('sleepbag')
def _(p): p.soft(DYE, 0, 0, 0, 0.75, 0.14, 1.9, r=0.07, puff=0.04, cuts=4); p.soft(LINEN, 0, 0.1, -0.75, 0.5, 0.08, 0.3)
@prop('flare')
def _(p):
    p.aodist = 0; p.cyl(M('#a01818'), -0.12, 0.025, 0, 0.022, 0.24, rz=-90, seg=8); p.ball(M('#ff4020', emis=20), 0.13, 0.03, 0, 0.03, sub=1)
@prop('marker')
def _(p):
    p.aodist = 0; G = M('#50ff60', emis=5)
    p.prism(G, [(-0.05, -0.25), (0.05, -0.25), (0.05, 0.05), (0.16, 0.05), (0, 0.28), (-0.16, 0.05), (-0.05, 0.05)], 0.02, 0, 0.012, 0, rx=90)
@prop('glowstick')
def _(p): p.aodist = 0; p.cyl(M('#60ff90', emis=8), -0.1, 0.02, 0, 0.018, 0.2, rz=-90, seg=6)
@prop('spool')
def _(p):
    for y in (0, 0.3): p.cyl(OAK, 0, y, 0, 0.25, 0.03, seg=14)
    p.cyl(M('#d8d8c8', rough=0.5), 0, 0.03, 0, 0.18, 0.27, seg=14)
@prop('rope')
def _(p):
    for i in range(4): p.torus(M('#c85a20', rough=0.9), 0, 0.025 + i * 0.04, 0, 0.25 - i * 0.01, 0.022, seg=14, sides=5, rx=90)
@prop('ropecoil', hang=1)
def _(p):
    p.ground = False; p.aodist = 0; p.rod(M('#c8a060', rough=0.9), (0, 0, 0), (0, -10, 0), 0.025, seg=5)
@prop('sample')
def _(p):
    p.cyl(M('#9ab0b8', rough=0.1, emis=0.25), 0, 0, 0, 0.07, 0.18, seg=10); p.cyl(M('#303034'), 0, 0.005, 0, 0.072, 0.08, seg=10); p.cyl(M('#c03020', emis=0.5), 0, 0.18, 0, 0.075, 0.04, seg=10)
@prop('stretcher')
def _(p):
    for s in (-1, 1): p.rod(STEEL, (s * 0.32, 0.15, -1.1), (s * 0.32, 0.15, 1.1), 0.02); p.rod(STEEL, (s * 0.32, 0, -0.8), (s * 0.32, 0.15, -0.8), 0.015); p.rod(STEEL, (s * 0.32, 0, 0.8), (s * 0.32, 0.15, 0.8), 0.015)
    p.soft(T('cloth', '#a85a20'), 0, 0.12, 0, 0.62, 0.05, 1.8, r=0.02, puff=-0.03)
@prop('gurney')
def _(p):
    p.box(STEEL, 0, 0.75, 0, 0.7, 0.05, 2.0); p.soft(LINEN, 0, 0.8, 0, 0.66, 0.1, 1.95, r=0.04)
    for sx in (-1, 1):
        for sz in (-1, 1): p.rod(STEEL, (sx * 0.3, 0.1, sz * 0.8), (sx * 0.3, 0.75, sz * 0.8), 0.018); p.ball(RUBBER, sx * 0.3, 0.07, sz * 0.8, 0.07, sub=1)
        p.rod(STEEL, (sx * 0.36, 1.0, -0.6), (sx * 0.36, 1.0, 0.6), 0.012)
@prop('halogen')
def _(p):
    for i in range(3): a = i * 2.094; p.rod(IRON, (math.cos(a) * 0.5, 0, math.sin(a) * 0.5), (0, 0.8, 0), 0.015, seg=5)
    p.rod(IRON, (0, 0.6, 0), (0, 1.9, 0), 0.02); p.box(M('#c8a020'), 0, 1.85, 0, 0.4, 0.3, 0.15, bev=0.02); p.box(M('#fff0d8', emis=12), 0, 1.89, 0.078, 0.32, 0.22, 0.01, bev=0)
@prop('pulley')
def _(p):
    for i in range(3): a = i * 2.094; p.rod(M('#c8a020', metal=0.5), (math.cos(a) * 1.0, 0, math.sin(a) * 1.0), (0, 2.6, 0), 0.04)
    p.torus(STEEL, 0, 2.35, 0, 0.15, 0.04, seg=12); p.rod(M('#c85a20'), (0.15, 0, 0), (0.15, 2.35, 0), 0.015, seg=5); p.rod(M('#c85a20'), (-0.15, 1.0, 0), (-0.15, 2.35, 0), 0.015, seg=5)
def wheel(p, x, y, z, R, tyre, spokes=16):
    p.torus(RUBBER, x, y, z, R - tyre, tyre, seg=32, sides=8, ry=90)
    rim = R - tyre * 2 - 0.006
    p.torus(CHROME, x, y, z, rim, 0.009, seg=32, sides=5, ry=90)
    p.rod(STEEL, (x - 0.045, y, z), (x + 0.045, y, z), 0.02, seg=10)
    for k in range(spokes):
        a = k * math.tau / spokes; b = a + (0.5 if k % 2 else -0.5); sx = 0.03 if k % 2 else -0.03
        p.rod(STEEL, (x + sx, y + math.sin(b) * 0.025, z + math.cos(b) * 0.025), (x, y + math.sin(a) * rim, z + math.cos(a) * rim), 0.0025, seg=3)
# The mountain bike of Exploration #5. Cranks and pedals turn separately; js/gfx/figure.js keeps BIKE in step with these numbers.
@prop('bike')
def _(p):
    F = M('#2c5a78', metal=0.5, rough=0.3); G = M('#23262a', metal=0.4, rough=0.4)
    A, B, C, D, H, E = (0, 0.34, -0.5), (0, 0.30, -0.06), (0, 0.76, -0.19), (0, 0.84, 0.33), (0, 0.70, 0.375), (0, 0.34, 0.55)
    wheel(p, *A, 0.34, 0.03); wheel(p, *E, 0.34, 0.03)
    p.rod(F, B, C, 0.02, seg=10); p.rod(F, C, (0, 0.81, 0.34), 0.019, 0.022, seg=10); p.rod(F, B, (0, 0.73, 0.365), 0.026, 0.024, seg=10); p.rod(F, H, D, 0.027, seg=10)
    p.rod(F, (-0.04, B[1], B[2]), (0.04, B[1], B[2]), 0.026, seg=10)
    p.rod(G, (-0.06, 0.70, 0.375), (0.06, 0.70, 0.375), 0.022)
    for s in (-1, 1):
        p.rod(F, (s * 0.03, B[1], B[2]), (s * 0.065, A[1], A[2]), 0.013, 0.01)
        p.rod(F, (s * 0.02, 0.73, -0.18), (s * 0.065, A[1], A[2]), 0.01)
        p.rod(CHROME, (s * 0.055, 0.70, 0.375), (s * 0.055, 0.54, 0.45), 0.015)
        p.rod(G, (s * 0.055, 0.56, 0.44), (s * 0.055, E[1], E[2]), 0.021, 0.014)
    p.rod(F, (-0.035, 0.62, -0.28), (0.035, 0.62, -0.28), 0.01)
    # saddle
    p.rod(CHROME, C, (0, 0.86, -0.215), 0.014)
    p.ball(BLACK, 0, 0.875, -0.27, 0.08, sc=(1, 0.35, 1.1)); p.ball(BLACK, 0, 0.872, -0.17, 0.05, sc=(0.7, 0.5, 2.0))
    # bars, grips, brakes and the lamp
    p.rod(G, D, (0, 0.95, 0.295), 0.016); p.rod(G, (0, 0.95, 0.295), (0, 0.99, 0.37), 0.016)
    p.tube(G, [(-0.32, 1.0, 0.33), (-0.16, 1.0, 0.36), (-0.06, 0.99, 0.37), (0.06, 0.99, 0.37), (0.16, 1.0, 0.36), (0.32, 1.0, 0.33)], 0.012)
    for s in (-1, 1):
        p.rod(RUBBER, (s * 0.19, 1.0, 0.355), (s * 0.33, 1.0, 0.328), 0.018)
        p.rod(CHROME, (s * 0.18, 0.995, 0.37), (s * 0.28, 0.985, 0.40), 0.006, seg=4)
        p.tube(RUBBER, [(s * 0.18, 0.99, 0.38), (s * 0.12, 0.93, 0.47), (s * 0.03, 0.8, 0.43), (0, 0.78, 0.3)], 0.004, seg=4)
    p.rod(G, (0, 0.93, 0.36), (0, 0.93, 0.46), 0.035, 0.042, seg=12); p.rod(M('#fff0d0', emis=8), (0, 0.93, 0.46), (0, 0.93, 0.47), 0.036, seg=12)
    p.rod(G, (0, 0.93, 0.38), (0, 0.99, 0.37), 0.01)
    # chain, gears and a bottle
    p.rod(STEEL, (-0.058, B[1], B[2]), (-0.052, B[1], B[2]), 0.1, seg=18); p.rod(G, (-0.06, B[1], B[2]), (-0.05, B[1], B[2]), 0.06, seg=10)
    p.rod(STEEL, (-0.055, A[1], A[2]), (-0.035, A[1], A[2]), 0.035, 0.055, seg=12)
    p.rod(IRON, (-0.055, B[1] + 0.1, B[2]), (-0.05, A[1] + 0.045, A[2]), 0.006, seg=4); p.rod(IRON, (-0.055, B[1] - 0.1, B[2]), (-0.05, A[1] - 0.045, A[2]), 0.006, seg=4)
    p.rod(M('#b8b0a0', rough=0.4), (0, 0.47, 0.03), (0, 0.6, 0.16), 0.035, seg=10); p.rod(BLACK, (0, 0.6, 0.16), (0, 0.63, 0.19), 0.025, 0.012)
    # trailer
    p.tube(STEEL, [(0.07, 0.34, -0.5), (0.12, 0.3, -0.95), (0.2, 0.3, -1.25)], 0.016)
    p.box(IRON, 0, 0.27, -1.7, 0.64, 0.04, 0.95)
    for s in (-1, 1):
        wheel(p, s * 0.39, 0.25, -1.75, 0.25, 0.025, 10)
        p.rod(STEEL, (s * 0.32, 0.5, -2.17), (s * 0.32, 0.5, -1.23), 0.012, seg=6)
        for z in (-2.17, -1.7, -1.23): p.rod(STEEL, (s * 0.32, 0.3, z), (s * 0.32, 0.5, z), 0.01, seg=6)
    for z in (-2.17, -1.23): p.rod(STEEL, (-0.32, 0.5, z), (0.32, 0.5, z), 0.012, seg=6)
    p.soft(T('cloth', '#7a3a22'), 0, 0.31, -1.55, 0.52, 0.34, 0.5, r=0.1, puff=0.03)
    for z in (-1.68, -1.42): p.box(BLACK, 0, 0.31, z, 0.59, 0.375, 0.03, bev=0.005)
    p.rod(T('cloth', '#3a5070'), (-0.3, 0.45, -2.0), (0.3, 0.45, -2.0), 0.14, seg=14)
    for x in (-0.16, 0.16): p.rod(BLACK, (x - 0.015, 0.45, -2.0), (x + 0.015, 0.45, -2.0), 0.146, seg=14)
    p.soft(T('cloth', '#4a5040'), 0.02, 0.66, -1.58, 0.36, 0.16, 0.3, r=0.06)
    p.box(M('#c02010', emis=1.5), 0, 0.3, -2.185, 0.08, 0.04, 0.015)
@prop('h_crank', held=1)
def _(p):  # left arm up, right arm down
    p.ground = False
    p.rod(STEEL, (-0.08, 0, 0), (0.08, 0, 0), 0.014)
    for s in (-1, 1): p.beam(CHROME, (s * 0.08, -s * 0.015, 0), (s * 0.08, s * 0.185, 0), 0.016, 0.03)
@prop('h_pedal', held=1)
def _(p):
    p.ground = False; p.box(BLACK, 0, -0.012, 0, 0.09, 0.024, 0.08, bev=0.004); p.rod(STEEL, (-0.06, 0, 0), (0.06, 0, 0), 0.007, seg=5)
@prop('battery')
def _(p):
    for x in (-0.04, 0.04): p.cyl(M('#c88a20', metal=0.6, emis=0.6), x, 0, 0, 0.035, 0.13, seg=10); p.cyl(BLACK, x, 0, 0, 0.036, 0.06, seg=10); p.cyl(CHROME, x, 0.13, 0, 0.012, 0.012, seg=6)
@prop('thermos')
def _(p): p.lathe(M('#3a6a4a', metal=0.5, rough=0.4, emis=0.3), [(0.06, 0), (0.065, 0.02), (0.065, 0.25), (0.045, 0.29)], seg=12); p.cyl(CHROME, 0, 0.29, 0, 0.05, 0.07)
@prop('cache')
def _(p):
    G = M('#4a5040', rough=0.6, metal=0.3); p.box(G, 0, 0, 0, 0.8, 0.4, 0.5, bev=0.03); p.box(G, 0, 0.4, 0, 0.82, 0.12, 0.52, bev=0.03)
    for x in (-0.25, 0.25): p.box(M('#e0a020', emis=1.5), x, 0.3, 0.26, 0.08, 0.14, 0.03)
@prop('penny')
def _(p): p.aodist = 0; p.cyl(M('#c87040', metal=1, rough=0.3, emis=2), 0, 0, 0, 0.06, 0.012, seg=12)

# ------------------------------------------------------------------ held items: grip at origin, +y along the handle
@prop('h_axe', held=1)
def _(p):
    p.ground = False; p.tube(OAK, [(0, -0.15, 0), (0, 0.2, 0.01), (0, 0.6, 0)], [0.02, 0.017, 0.02])
    p.prism(STEEL, [(-0.06, 0.52), (0.05, 0.53), (0.16, 0.48), (0.18, 0.57), (0.16, 0.66), (0.05, 0.61), (-0.06, 0.61)], 0.025, ry=-90)
@prop('h_bar', held=1)
def _(p):
    p.ground = False; p.tube(M('#8a1c18', metal=0.6, rough=0.4), [(0, -0.15, -0.03), (0, -0.1, 0), (0, 0.6, 0), (0, 0.68, 0.04), (0, 0.68, 0.1), (0, 0.63, 0.13)], 0.014, seg=6)
@prop('h_torch', held=1)
def _(p):
    p.ground = False; p.aodist = 0; p.lathe(BLACK, [(0.018, -0.12), (0.018, 0.1), (0.03, 0.14), (0.03, 0.19)], seg=10); p.cyl(M('#fff4e0', emis=12), 0, 0.19, 0, 0.025, 0.005, seg=10)
@prop('h_cam', held=1)
def _(p):
    p.ground = False; p.aodist = 0; p.box(BLACK, 0, -0.04, 0, 0.15, 0.09, 0.06, bev=0.01); p.cyl(BLACK, 0, 0, 0.03, 0.032, 0.07, rx=90); p.box(CHROME, 0, 0.05, 0, 0.05, 0.03, 0.04); p.box(M('#e0e8ff', emis=3), 0, 0.09, 0.01, 0.06, 0.08, 0.04); p.box(M('#ffffff', emis=8), 0, 0.13, 0.035, 0.055, 0.035, 0.01, bev=0)
@prop('h_rifle', held=1)
def _(p):
    p.ground = False; p.box(WAL, 0, -0.06, -0.25, 0.04, 0.1, 0.35, bev=0.01); p.box(WAL, 0, 0, 0.15, 0.045, 0.05, 0.5, bev=0.01); p.rod(IRON, (0, 0.06, -0.08), (0, 0.06, 0.75), 0.013); p.rod(BLACK, (0, 0.11, -0.05), (0, 0.11, 0.25), 0.02)
@prop('h_candle', held=1)
def _(p):
    p.ground = False; p.aodist = 0; p.cyl(M('#e8dcc0', emis=0.4), 0, -0.05, 0, 0.02, 0.2, seg=8); p.lathe(M('#ffb050', emis=16), [(0, 0.16), (0.014, 0.18), (0, 0.22)], seg=6)
@prop('h_stick', held=1)
def _(p):
    p.ground = False; p.tube(T('bark'), [(0, -0.2, 0), (0.01, 0.3, 0.01), (-0.01, 0.75, 0)], [0.02, 0.022, 0.03])
@prop('h_hammer', held=1)
def _(p):
    p.ground = False; p.rod(OAK, (0, -0.1, 0), (0, 0.4, 0), 0.018); p.box(STEEL, 0, 0.38, 0.02, 0.04, 0.045, 0.16)
@prop('h_pack', held=1)
def _(p):
    p.ground = False
    WEB = M('#1e1e20', rough=0.8); BASE = T('cloth', '#2a2a2c', scale=0.3); BODY = T('cloth', '#808080', dye=1, scale=0.3); LID = T('cloth', '#6a6a6a', dye=1, scale=0.3)
    z = -0.2
    # tapered body, darker base, lid
    p.lathe(BODY, [(0.10, -0.24), (0.14, -0.2), (0.15, -0.08), (0.145, 0.06), (0.13, 0.15), (0.1, 0.19)], 0, 0, z, seg=16, sc=(1, 1, 0.62))
    p.lathe(BASE, [(0.06, -0.275), (0.12, -0.26), (0.147, -0.21), (0.153, -0.15)], 0, 0, z, seg=16, sc=(1, 1, 0.64))
    p.soft(LID, 0, 0.15, z - 0.01, 0.27, 0.08, 0.2, r=0.035, puff=0.015, cuts=3)
    p.soft(LID, 0, -0.17, z - 0.1, 0.17, 0.2, 0.06, r=0.025, puff=0.012, cuts=3)
    p.box(WEB, 0, -0.02, z - 0.14, 0.13, 0.012, 0.01, bev=0)
    for s in (-1, 1):
        p.soft(BASE, s * 0.155, -0.2, z, 0.05, 0.13, 0.1, r=0.02, puff=0.005, cuts=2)
        p.box(WEB, s * 0.07, -0.2, z - 0.142, 0.022, 0.36, 0.008, bev=0)
        p.box(WEB, s * 0.07, 0.04, z - 0.105, 0.022, 0.14, 0.012, bev=0)
        p.box(M('#55585c', rough=0.4), s * 0.07, 0.07, z - 0.112, 0.032, 0.03, 0.014, bev=0.003)
        for y in (-0.08, 0.06): p.box(WEB, s * 0.145, y, z, 0.012, 0.02, 0.14, bev=0)
        # shoulder straps
        p.tube(WEB, [(s * 0.08, 0.14, z + 0.07), (s * 0.1, 0.2, -0.06), (s * 0.11, 0.19, 0.04), (s * 0.12, 0.08, 0.12), (s * 0.14, -0.06, 0.1), (s * 0.15, -0.16, -0.02), (s * 0.12, -0.22, z + 0.06)], 0.018, seg=6)
    # rolled mat slung beneath
    p.cyl(M('#39424a', rough=0.85), -0.17, -0.32, z, 0.055, 0.34, rz=-90, seg=12, bev=0.01)
    for s in (-1, 1): p.cyl(WEB, s * 0.09 - 0.01, -0.32, z, 0.059, 0.02, rz=-90, seg=12)
@prop('h_helmet', held=1)
def _(p):
    p.ground = False; p.aodist = 0; p.lathe(DYEF, [(0.118, 0), (0.118, 0.04), (0.1, 0.1), (0.055, 0.135), (0, 0.142)], seg=14, cap=False, sc=(0.92, 1, 1.1)); p.cyl(M('#fff4e0', emis=10), 0, 0.06, 0.13, 0.025, 0.03, rx=90, seg=8)
@prop('h_horns', held=1)
def _(p):
    p.ground = False; p.aodist = 0
    for s in (-1, 1): p.tube(M('#0c0b0b', rough=0.5), [(s * 0.06, 0.1, 0), (s * 0.2, 0.14, 0.02), (s * 0.3, 0.26, 0.08), (s * 0.3, 0.42, 0.16), (s * 0.24, 0.52, 0.2)], [0.045, 0.04, 0.03, 0.018, 0.003])
