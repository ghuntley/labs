import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

k = Kit('dojo', 5)
wood = L('wood_dark', 'dojo', tint='#30221a')
wood2 = L('wood_worn', 'dojo', tint='#4c3624')
floor = L('wood_floor', 'dojo', tint='#4a3424', rough=0.3)
tat = T('mats')
# Warm daylight behind the screens on the sun side; the far side stays in shade.
paper = L('paper_screen', 'dojo', tint='#f2e2c4', emit='#ffe6c0', emit_k=0.8, glow=0.45)
paper2 = L('paper_screen', 'dim', tint='#c0b098', emit='#f0dcc0', emit_k=0.14, glow=0.15)
paper3 = L('paper_screen', 'mid', tint='#ecdcc0', emit='#ffe2b8', emit_k=0.4, glow=0.3)
plaster = L('plaster', 'dojo', tint='#a09078', grime=0.4)
gold = L('brass', 'dojo', tint='#b08a40')
black = M('lacquer', '#1a1410', 0.35)
white = M('ceramic', '#d8d4c8', 0.3)
flame = E('candle', '#ffb060', 4)
X0, X1, Z0, Z1, H, G = -11, 9.5, -7, 7, 7, 3.3

# Floor: boards around a field of tatami laid in long rows running toward the shrine, as in the film.
k.span(floor, X0, -0.1, Z0, X1 + 1, 0, Z1)
# One slab; the view paints nine rows with a single soft seam between each (see view/dojo.js).
MX0, MX1, ROWS, RW, TOP = -7.0, 6.5, 9, 1.0, 0.03
MZ0 = -ROWS * RW / 2
k.quad(tat, (MX0, TOP, -MZ0), (MX1, TOP, -MZ0), (MX1, TOP, MZ0), (MX0, TOP, MZ0), uv=[(0, 0), ((MX1 - MX0) / 3, 0), ((MX1 - MX0) / 3, ROWS / 3), (0, ROWS / 3)])
for z in (MZ0 - 0.04, -MZ0 + 0.04): k.box(wood, (MX0 + MX1) / 2, 0.016, z, MX1 - MX0 + 0.16, 0.032, 0.08)
for x in (MX0 - 0.04, MX1 + 0.04): k.box(wood, x, 0.016, 0, 0.08, 0.032, ROWS * RW)


def shoji(w, h, nx=4, ny=8, mat=paper, kick=0.3, grp='static'):
    """Shoji panel in local XY, standing on y=0, centred on x."""
    with k.group(grp, **({'noshadow': 1, 'nogi': 1} if grp != 'static' else {})): k.box(mat, 0, kick + (h - kick) / 2, 0, w - 0.04, h - kick - 0.04, 0.01)
    if kick: k.box(wood2, 0, kick / 2, 0, w - 0.04, kick, 0.03)
    for s in (-1, 1): k.box(wood, s * (w / 2 - 0.025), h / 2, 0, 0.05, h, 0.05)
    for y in (0.025, kick, h - 0.025): k.box(wood, 0, y, 0, w, 0.05, 0.05)
    y0, y1 = kick, h
    with k.group(grp, **({'noshadow': 1, 'nogi': 1} if grp != 'static' else {})): lattice(w, h, nx, ny, kick)


def lattice(w, h, nx, ny, kick):
    y0, y1 = kick, h
    for zz, f in ((0.012, 1), (-0.012, -1)):
        def strip(a, b, c, d):
            q = [(a, b, zz), (c, b, zz), (c, d, zz), (a, d, zz)]
            k.quad(wood, *(q if f > 0 else q[::-1]), uv=None)
        for i in range(1, nx): x = -w / 2 + w * i / nx; strip(x - .01, y0, x + .01, y1)
        for j in range(1, ny): y = kick + (h - kick) * j / ny; strip(-w / 2, y - .01, w / 2, y + .01)


def slats(w, h, y, step=0.12):
    k.box(wood2, 0, y + h / 2, -0.03, w, h, 0.03)
    n = int(w / step)
    for i in range(n): k.box(wood, -w / 2 + (i + .5) * w / n, y + h / 2, 0, 0.04, h, 0.04)
    for yy in (y, y + h): k.box(wood, 0, yy, 0.01, w, 0.08, 0.08)


def wall(length, bays, mat, lower=True):
    """Run of wall in local X, facing +Z."""
    bw = length / bays
    for b in range(bays):
        x = -length / 2 + (b + .5) * bw
        k.box(wood, x - bw / 2, H / 2, 0.05, 0.2, H, 0.2, 0.01)
        with k.at(x, 0, 0):
            if lower:
                n = max(2, round(bw / 1.1))
                for i in range(n):
                    with k.at(-bw / 2 + 0.1 + (i + .5) * (bw - .2) / n, 0.05, 0.03 * (i % 2)): shoji((bw - .2) / n, 2.35, 4, 7, mat)
                with k.at(0, 2.6, 0): shoji(bw - .2, 0.6, int(bw * 8), 2, mat, 0)
    for y, t in ((0.03, 0.06), (2.5, 0.2), (3.25, 0.12)): k.box(wood, 0, y, 0.05, length, t, 0.16)


def upper(length, bays, mat):
    bw = length / bays
    for b in range(bays):
        with k.at(-length / 2 + (b + .5) * bw, 0, 0):
            slats(bw - .2, 1.0, G + 0.2)
            for r in range(2):
                with k.at(0, G + 1.35 + r * 1.15, 0): shoji(bw - .2, 1.0, int(bw * 4), 4, mat, 0, 'lattice')
        k.box(wood, -length / 2 + b * bw, (G + H) / 2, 0, 0.24, H - G, 0.24, 0.01)
    for y in (G + 0.1, G + 1.28, G + 2.42, H - 0.1): k.box(wood, 0, y, 0, length, 0.16, 0.2)


# side walls
with k.at(-0.75, 0, Z0): wall(20.5, 8, paper3)
with k.at(-0.75, 0, Z1, PI): wall(20.5, 8, paper2)
with k.at(X0, 0, 0, PI / 2): wall(14, 6, paper2)
# galleries
for s, mt in ((-1, paper), (1, paper2)):
    with k.at(-2, 0, s * 5, 0 if s < 0 else PI): upper(18, 6, mt)
    k.span(wood2, X0, G - 0.05, s * 5, 7, G + 0.05, s * 7)
    for i in range(60): k.box(wood, X0 + 0.15 + i * 0.3, G - 0.12, s * 6, 0.08, 0.14, 2)
    k.box(wood, -2, G - 0.25, s * 5, 18, 0.3, 0.26, 0.01)
with k.at(7, 0, 0, -PI / 2): upper(10, 3, paper2)
with k.at(X0 + 0.15, 0, 0, PI / 2): upper(10, 3, paper2)
k.span(wood2, 7, G - 0.05, -7, X1, G + 0.05, 7)
for i in range(46): k.box(wood, 8.25, G - 0.12, -6.8 + i * 0.3, 2.5, 0.14, 0.08)
k.box(wood, 7, G - 0.25, 0, 0.26, 0.3, 10, 0.01)
for x, z in ((-5, -5), (5, -5), (-5, 5), (5, 5), (0, -5), (0, 5), (7, -1.8), (7, 1.8), (7, -5), (7, 5), (-8.5, -5), (-8.5, 5)):
    k.blk(wood, x, 0, z, 0.3, G, 0.3, bev=0.02)
    k.blk(wood2, x, 0, z, 0.36, 0.12, 0.36, bev=0.02)
    k.blk(wood, x, G - 0.55, z, 0.4, 0.15, 0.4, bev=0.02)
# ceiling
k.span(wood2, X0, H, -5, X1, H + 0.1, Z1)
# The eave over the sun-side gallery must not shade the clerestory beneath it.
with k.group('eave', noshadow=1, nogi=1): k.span(wood2, X0, H, Z0, X1, H + 0.1, -5)
for i in range(10): k.box(wood, X0 + 1 + i * 2, H - 0.2, 0, 0.25, 0.4, 10, 0.01)
for z in (-2.5, 0, 2.5): k.box(wood, -2, H - 0.08, z, 18, 0.16, 0.14)

# end wall with shrine alcove
with k.at(X1, 0, 0, -PI / 2):
    for s in (-1, 1):
        # plaster bays in a dark timber frame, as behind the shrine in the film
        with k.at(s * 4.4, 0, 0):
            k.box(plaster, 0, 1.65, -0.05, 5.2, 3.3, 0.1)
            k.box(wood2, 0, 0.45, 0.02, 5.2, 0.9, 0.04)
            for i in range(26): k.box(wood, -2.5 + i * 0.2, 0.45, 0.05, 0.03, 0.9, 0.02)
            for x in (-2.6, 0, 2.6): k.box(wood, x, 1.65, 0.05, 0.2, 3.3, 0.2, 0.01)
            for y, t in ((0.92, 0.1), (2.5, 0.2), (3.25, 0.12)): k.box(wood, 0, y, 0.05, 5.2, t, 0.16)
            with k.at(0, 2.6, 0.03): shoji(5.0, 0.6, 40, 2, paper2, 0)
    k.box(plaster, 0, 1.7, -0.6, 3.6, 3.4, 0.1)
    k.box(wood2, 0, 1.5, -0.54, 1.5, 2.6, 0.03)
    for s in (-1, 1):
        k.box(plaster, s * 1.8, 1.7, -0.3, 0.1, 3.4, 0.7)
        k.box(wood, s * 1.8, 1.65, 0.05, 0.2, 3.3, 0.2, 0.01)
    k.box(wood, 0, 2.9, 0.05, 3.8, 0.2, 0.2); k.box(plaster, 0, 3.15, 0, 3.6, 0.4, 0.1)
    k.box(wood, 0, 0.08, -0.25, 3.6, 0.16, 0.7, 0.01)
    # shrine stand
    for sx in (-1, 1):
        for sz in (-1, 1): k.blk(wood, sx * 0.4, 0.16, -0.25 + sz * 0.2, 0.07, 1.0, 0.07)
    k.box(wood, 0, 0.4, -0.25, 0.85, 0.05, 0.45); k.box(wood, 0, 1.18, -0.25, 1.0, 0.06, 0.55, 0.01)
    k.box(wood2, 0, 1.0, -0.25, 0.8, 0.3, 0.4)
    k.blk(wood2, 0, 1.21, -0.3, 0.6, 0.4, 0.3)
    for i in (-1, 0, 1): k.box(gold, i * 0.18, 1.4, -0.145, 0.14, 0.28, 0.01)
    for s in (-1, 1): k.box(wood, 0, 1.72, -0.3 + s * 0.16, 0.9, 0.04, 0.45, pitch=s * 0.55)
    k.box(wood, 0, 1.85, -0.3, 0.95, 0.06, 0.06)
    for s in (-1, 1):
        k.lathe(white, [(0.03, 0), (0.05, 0.06), (0.02, 0.13), (0.025, 0.16), (0.001, 0.16)], s * 0.4, 1.21, -0.1, 10)
        k.cyl(white, s * 0.2, 1.21, -0.05, 0.015, 0.1, 8); k.sphere(flame, s * 0.2, 1.33, -0.05, 0.012, 6, 4, (1, 1.8, 1))
    k.lathe(gold, [(0.05, 0), (0.08, 0.05), (0.07, 0.09), (0.001, 0.08)], 0, 1.21, -0.06, 12)
    # scrolls
    for i, s in enumerate((-1, 1)):
        with k.at(s * 1.15, 1.75, -0.53):
            k.box(L('fabric', 'scroll', tint='#5a5040'), 0, 0, 0, 0.55, 1.7, 0.01)
            k.panel(T('scroll'), 0, 0.05, 0.008, 0.42, 1.3, uv=[(i * .5, 0), (i * .5 + .5, 0), (i * .5 + .5, 1), (i * .5, 1)])
            for y in (-0.86, 0.86): k.rod(black, (-0.32, y, 0.01), (0.32, y, 0.01), 0.02, 8)
    # weapon rack (screen left = -Z = local -X)
    with k.at(-4.2, 0, 0.35):
        for s in (-1, 1):
            k.blk(wood, s * 0.8, 0, 0, 0.08, 1.9, 0.08); k.blk(wood, s * 0.8, 0, 0, 0.1, 0.08, 0.6)
        for j in range(5):
            y = 0.5 + j * 0.3
            k.box(wood, 0, y, 0.05, 1.7, 0.05, 0.12)
            k.rod(black if j % 2 else wood2, (-0.95, y + 0.05, 0.08), (0.95, y + 0.05, 0.08), 0.02, 6)
            if j % 2: k.rod(gold, (0.5, y + 0.05, 0.08), (0.52, y + 0.05, 0.08), 0.045, 8)
    # low cabinet and drum on the right
    with k.at(4.2, 0, 0.35):
        k.blk(wood, 0, 0, 0, 1.8, 0.8, 0.5, bev=0.02)
        for i in range(3): k.box(wood2, -0.58 + i * 0.58, 0.42, 0.255, 0.52, 0.6, 0.02); k.box(gold, -0.58 + i * 0.58, 0.45, 0.27, 0.06, 0.06, 0.02)
        k.lathe(black, [(0.08, 0), (0.16, 0.15), (0.12, 0.35), (0.06, 0.45), (0.08, 0.5), (0.001, 0.5)], -0.5, 0.8, 0, 14)
        with k.at(0.45, 1.15, 0, roll=PI / 2):
            k.lathe(wood2, [(0.25, -0.3), (0.32, 0), (0.25, 0.3)], n=16)
            for y in (-0.31, 0.3): k.cyl(white, 0, y, 0, 0.26, 0.01, 16)
# entrance doors
with k.at(X0 + 0.12, 0, 0, PI / 2):
    for s in (-1, 1):
        k.blk(wood, s * 0.6, 0, 0, 1.18, 2.4, 0.08, bev=0.01)
        for j in range(3): k.box(wood2, s * 0.6, 0.45 + j * 0.75, 0.045, 0.9, 0.6, 0.02)
        k.box(gold, s * 0.12, 1.1, 0.06, 0.04, 0.2, 0.03)
k.export()
