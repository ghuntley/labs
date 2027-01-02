import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

k = Kit('tr-restaurant', 91)
wood = L('wood_dark', 'rest', tint='#3e2418', rough=0.35)
carpet = L('carpet', 'rest', tint='#3a3a34')
wall = L('wallpaper', 'rest', tint='#4a5a4c')
cloth = L('fabric', 'linen', tint='#e4e0d4')
uph = L('fabric', 'uph', tint='#8a7458')
china = M('china', '#eeece6', 0.15)
silver = M('silver', '#c0c0c0', 0.25, 1)
gold = L('brass', 'rest', tint='#b08c48')
glass = M('wineglass', '#c8d0d0', 0.05, 0.3, alpha=0.25)
wine = M('wine', '#4a0810', 0.1)
meat = M('steak', '#4a2414', 0.5); rare = M('rare', '#a83a34', 0.35); green = M('parsley', '#3a6a24', 0.6)
bottle = M('bottle', '#1e3018', 0.1, 0.3)
shade = E('shade', '#ffd8a0', 2.2); flame = E('flame', '#ffb050', 5)
H = 5
k.span(carpet, -10, -0.1, -9, 10, 0, 9); k.span(wall, -10, H, -9, 10, H + .1, 9)
for x in range(-8, 9, 4): k.box(wood, x, H - 0.2, 0, 0.4, 0.4, 18)
for z in range(-6, 7, 4): k.box(wood, 0, H - 0.2, z, 20, 0.4, 0.4)


def wallrun(l, windows):
    k.box(wall, 0, H / 2, -0.05, l, H, 0.1)
    k.box(wood, 0, 0.55, 0.03, l, 1.1, 0.06); k.box(wood, 0, 1.12, 0.06, l, 0.06, 0.12); k.box(wood, 0, H - 0.5, 0.1, l, 0.2, 0.2)
    n = int(l / 3)
    for i in range(n):
        x = -l / 2 + (i + .5) * l / n
        k.box(wood, x, 0.55, 0.07, l / n - 0.5, 0.7, 0.03, 0.01)
        if windows:
            k.panel(T('night'), x, 2.8, 0.02, 2.0, 3.0, uv=[(i * .37, 0), (i * .37 + .5, 0), (i * .37 + .5, 1), (i * .37, 1)])
            for s in (-1, 0, 1): k.box(wood, x + s, 2.8, 0.06, 0.08, 3.1, 0.1)
            for y in (1.3, 3.4, 4.3): k.box(wood, x, y, 0.06, 2.1, 0.08, 0.1)
            for s in (-1, 1):
                k.grid(L('curtain', 'rest', tint='#5a2a24', double=True), lambda u, v: (x + s * (1.25 - u * 0.5), 0.1 + v * 4.4, 0.18 + 0.05 * math.sin(u * 18)), 12, 1, flip=s < 0)
        else:
            k.box(gold, x, 2.6, 0.04, 1.3, 1.6, 0.05, 0.02); k.panel(T('art'), x, 2.6, 0.07, 1.1, 1.4, uv=[((i % 2) * .5, 0), ((i % 2) * .5 + .5, 0), ((i % 2) * .5 + .5, 1), ((i % 2) * .5, 1)])
        if i:
            xx = x - l / n / 2; k.box(gold, xx, 2.4, 0.08, 0.08, 0.3, 0.12); k.cyl(shade, xx, 2.5, 0.2, 0.12, 0.2, 10, 0.08)


with k.at(0, 0, -9): wallrun(20, False)
with k.at(0, 0, 9, PI): wallrun(20, True)
with k.at(-10, 0, 0, PI / 2): wallrun(18, True)
with k.at(10, 0, 0, -PI / 2): wallrun(18, False)
for x in (-4, 4, -8, 8):
    for z in (-6, -2, 2, 6):
        if abs(x) == 4 and z in (2, -2): continue
        k.blk(wood, x * 0.75 if abs(x) == 4 else x, 0, z, 0.5, H, 0.5, bev=0.03)
        for y in (0, 1.1, H - 0.7): k.blk(wood, x * 0.75 if abs(x) == 4 else x, y, z, 0.62, 0.2, 0.62, bev=0.03)


def wglass(x, z, full=True):
    k.lathe(glass, [(0.035, 0), (0.035, 0.005), (0.004, 0.01), (0.004, 0.09), (0.03, 0.11), (0.042, 0.15), (0.035, 0.21)], x, 0.76, z, 12)
    if full: k.lathe(wine, [(0.001, 0.1), (0.028, 0.112), (0.038, 0.145), (0.001, 0.145)], x, 0.76, z, 12)


def plate(x, z):
    k.lathe(china, [(0.07, 0), (0.09, 0.005), (0.135, 0.02), (0.13, 0.022), (0.085, 0.01), (0.001, 0.01)], x, 0.76, z, 20)


def table(hero=False):
    k.lathe(cloth, [(0.78, 0.25), (0.74, 0.5), (0.7, 0.74), (0.68, 0.76), (0.001, 0.76)], n=32 if hero else 18)
    k.cyl(gold, 0, 0.76, 0, 0.05, 0.02, 10); k.cyl(gold, 0, 0.78, 0, 0.008, 0.25, 6); k.cyl(shade, 0, 0.98, 0, 0.1, 0.14, 14, 0.06)
    for s in (-1, 1):
        plate(0, s * 0.42); wglass(s * 0.2, s * 0.3); wglass(-s * 0.22, s * 0.25, False)
        for q in (-1, 1): k.box(silver, q * 0.18, 0.765, s * 0.45, 0.015, 0.005, 0.18)


with k.group('table'): table()
table(True)
# steak dinner on Cypher's side (-Z)
with k.at(0, 0.772, -0.42):
    k.lathe(M('jus', '#3a1a0c', 0.1), [(0.08, 0), (0.001, 0.002)], n=16)
    k.rbox(meat, -0.02, 0.02, 0, 0.09, 0.04, 0.07, 0.012, 2, yaw=0.3)
    for i in range(3):
        with k.at(0.045 + i * 0.012, 0.012, 0.01 * i, 0.3 + i * 0.2, 0, 1.1): k.box(meat, 0, 0, 0, 0.012, 0.04, 0.065); k.box(rare, 0, 0, 0, 0.013, 0.03, 0.052)
    for i in range(9): k.rock(green, k.rand(-.07, .07), 0.01, k.rand(-.07, .07), 0.012, (1, .6, 1), 1)
k.lathe(bottle, [(0.035, 0), (0.037, 0.2), (0.014, 0.26), (0.014, 0.32), (0.001, 0.32)], -0.3, 0.76, 0.0, 12)
for s in (-1, 1): k.cyl(silver, 0.3, 0.76, s * 0.05, 0.015, 0.07, 8, 0.012)

with k.group('chair'):
    k.rbox(uph, 0, 0.41, 0, 0.5, 0.1, 0.5, 0.03, 2)
    k.rbox(uph, 0, 0.75, -0.24, 0.5, 0.7, 0.08, 0.035, 2, pitch=-0.1)
    for sx in (-1, 1):
        for sz in (-1, 1): k.rod(wood, (sx * .21, 0, sz * .21), (sx * .21, 0.38, sz * .21), 0.018, 6, 0.025)
# harp
with k.at(-6.3, 0, 5.4, 2.4):
    k.blk(gold, 0, 0, 0, 0.3, 0.15, 0.5)
    k.rod(gold, (0, 0.1, 0.25), (0, 1.8, 0.3), 0.035, 8)
    k.beam(wood, (0, 0.15, 0.2), (0, 1.3, -0.55), 0.08, 0.14)
    k.spline(gold, [(0, 1.8, 0.3), (0, 1.6, 0.0), (0, 1.35, -0.3), (0, 1.3, -0.55)], 0.04, 6, 6)
    nk = catmull([(0, 1.8, 0.3), (0, 1.6, 0.0), (0, 1.35, -0.3), (0, 1.3, -0.55)], 6)
    for p in nk[2:-1]:
        y = 0.15 + max(0, (0.2 - p.z) / 0.75) * 1.15
        if y > p.y - 0.05: continue
        k.rod(silver, (0, y, p.z), p, 0.003, 3, cap=False)
# bar
with k.at(8.8, 0, 0, -PI / 2):
    k.blk(wood, 0, 0, 0.6, 6, 1.1, 0.6, bev=0.03); k.blk(L('marble_dark', 'rest', tint='#2a2a28'), 0, 1.1, 0.6, 6.2, 0.06, 0.75)
    for y in (1.5, 2.0, 2.5):
        k.box(wood, 0, y, -1.0, 6, 0.04, 0.3); k.box(shade, 0, y - 0.03, -1.0, 5.8, 0.01, 0.05)
        for i in range(24): k.lathe(k.pick([bottle, wine, gold]), [(0.04, 0), (0.04, 0.2), (0.015, 0.26), (0.015, 0.32)], -2.8 + i * 0.24, y + 0.02, -1.0, 6)
k.export()
