"""City building blocks shared by the jump and street sets."""
from kit import *


def cmats():
    return dict(
        f1=L('facade_office', 'c1', tint='#a4a8a0'), f2=L('facade_glass', 'c2', tint='#7f9490'),
        f3=L('facade_old', 'c3', tint='#a89c88'), f4=L('facade_brick', 'c4', tint='#8a6e60'),
        conc=L('concrete', 'city', tint='#9a9c96'), dconc=L('concrete_dark', 'city', tint='#5a5e5c'),
        roof=L('roof_gravel', 'city', tint='#8a8c88'), tar=L('roof_tar', 'city', tint='#55585a'),
        asph=L('asphalt', 'city', tint='#4a4e4e'), pave=L('pavement', 'city', tint='#9a8c84'),
        metal=L('metal_brushed', 'city', tint='#8a9090'), dmetal=L('metal_dark', 'city', tint='#33383a'),
        red=L('metal_painted', 'redpipe', tint='#8a2a20'), gran=L('granite', 'city', tint='#6a5a58'),
        glass=M('shopglass', '#1e2a2a', 0.08, 0.8), white=M('paint', '#c8c8c0', 0.7), leaf=L('foliage', 'city', tint='#3e5a3a'),
        bark=M('bark', '#3a3028', 0.9),
    )


def tower(k, m, x, z, w, d, h, y0=0, mat=None, detail=1):
    mat = mat or k.pick([m['f1'], m['f1'], m['f2'], m['f3'], m['f4']])
    k.blk(mat, x, y0, z, w, h, d)
    k.blk(m['tar'], x, y0 + h, z, w - 0.6, 0.05, d - 0.6)
    top = y0 + h
    if detail:
        for s in (-1, 1):
            k.blk(m['conc'], x, top, z + s * (d / 2 - 0.2), w, 1, 0.4); k.blk(m['conc'], x + s * (w / 2 - 0.2), top, z, 0.4, 1, d)
        k.blk(m['dconc'], x + k.rand(-w, w) * .2, top, z + k.rand(-d, d) * .2, w * .3, k.rand(3, 6), d * .3)
        for i in range(3): k.blk(m['metal'], x + k.rand(-.35, .35) * w, top, z + k.rand(-.35, .35) * d, 2.5, 1.5, 2)
        if k.r.random() < 0.5:
            for q in (-1, 1):
                for j in range(4): k.blk(m['conc'], x + (j - 1.5) * w / 4, y0, z + q * d / 2, 0.8, h, 0.8)
        if k.r.random() < 0.4:
            k.blk(mat, x, top, z, w * .6, h * .15, d * .6)
            if k.r.random() < 0.5: k.rod(m['metal'], (x, top + h * .15, z), (x, top + h * .15 + 25, z), 0.5, 5, 0.1)


def skyline(k, m, y0, rmin, rmax, n, hmin, hmax, cz=0, skip=None, grid=45):
    placed = 0
    cells = [(i * grid, j * grid) for i in range(-14, 15) for j in range(-14, 15)]
    k.r.shuffle(cells)
    for x, z in cells:
        r = math.hypot(x, z)
        if r < rmin or r > rmax or (skip and skip(x, z + cz)): continue
        w, d = k.rand(18, 32), k.rand(18, 32)
        h = k.rand(hmin, hmax) * (1.3 if k.r.random() < 0.15 else 1)
        tower(k, m, x + k.rand(-4, 4), z + cz + k.rand(-4, 4), w, d, h, y0, detail=r < 300)
        placed += 1
        if placed >= n: break


def hvac(k, m, x, y, z, w=3, h=1.6, d=3):
    k.blk(m['metal'], x, y, z, w, h, d, bev=0.04)
    for s in (-1, 1):
        for i in range(8): k.box(m['dmetal'], x, y + 0.3 + i * (h - 0.5) / 8, z + s * (d / 2 + 0.01), w * 0.8, 0.06, 0.04, pitch=0.5)
    for i in (-1, 1):
        k.cyl(m['dmetal'], x + i * w / 4, y + h, z, min(w, d) * 0.2, 0.1, 16); k.cyl(m['metal'], x + i * w / 4, y + h + 0.1, z, 0.1, 0.05, 8)


def car(k, m, body):
    k.rbox(body, 0, 0.6, 0, 1.8, 0.6, 4.4, 0.15, 2)
    k.side(m['glass'], [(-1.3, 0.9), (1.0, 0.9), (0.5, 1.4), (-0.9, 1.4)], 1.55)
    k.box(body, 0, 1.42, -0.2, 1.5, 0.06, 1.4)
    for sx in (-1, 1):
        for sz in (-1, 1): k.rod(m['dmetal'], (sx * 0.75, 0.33, sz * 1.4), (sx * 0.95, 0.33, sz * 1.4), 0.33, 12)
        k.box(m['white'], sx * 0.6, 0.7, 2.2, 0.35, 0.12, 0.03)


def tree(k, m, x, y, z, s=1):
    k.cyl(m['bark'], x, y, z, 0.18 * s, 3.5 * s, 7, 0.12 * s)
    for i in range(4):
        a = i * 1.6; k.rod(m['bark'], (x, y + 2.6 * s, z), (x + math.cos(a) * 1.2 * s, y + 4 * s, z + math.sin(a) * 1.2 * s), 0.08 * s, 5, 0.04 * s)
    # Canopy of crossed leaf cards around a dark core; the view supplies the cut-out texture.
    leaves = T('leaves')
    k.rock(m['leaf'], x, y + 4.7 * s, z, 1.1 * s, (1.2, .9, 1.2), 1, 0.2, True)
    for i in range(46):
        a = k.rand(0, TAU); e = k.rand(-0.5, 1.4); r = k.rand(0.9, 1.9) * s
        cx, cy, cz = x + math.cos(a) * math.cos(e) * r, y + 4.5 * s + math.sin(e) * r * 0.8, z + math.sin(a) * math.cos(e) * r
        k.panel(leaves, cx, cy, cz, 1.7 * s, 1.7 * s, yaw=k.rand(0, TAU), pitch=k.rand(-1.2, 1.2))
