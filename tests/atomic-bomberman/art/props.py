# Bombs, power-up icons, ghost and trophy.
import sys, os, math, json, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/atomic-bomberman/assets/titan.ttf')
s = reset(samples=40, w=128, h=128)
studio(key=3.2, rim=2.4, fill=1.0)
names = []


def shot(name):
    render('p_' + name)
    names.append(name)
    clear()


def M(c, rough=0.3, metal=0.0, coat=0.5, emit=0.0):
    if c == 'GOLD':
        return mat('GOLD', '#ffc21a', 0.25, 0.55, 0.3, 0.3)
    return mat(f'{c}{rough}{metal}{coat}{emit}', c, rough, metal, coat if not metal else 0, emit)


def bomb(kind='normal', parent=None, loc=(0, 0, 0), sc=1.0):
    r = empty('bomb', parent, loc)
    r.scale = (sc,) * 3
    col = {'normal': '#1a1a2e', 'trigger': '#c8202c', 'jelly': '#2fd07a', 'ghost': '#7a5ad8', 'gold': '#ffc030'}[kind]
    body = M(col, 0.18 if kind != 'jelly' else 0.08, 1.0 if kind == 'gold' else 0.0, 1.0, 0.12 if kind in ('jelly', 'ghost') else 0)
    if kind == 'jelly':
        o = ball(body, (0, 0, 0.36), (0.42, 0.42, 0.36), parent=r, seg=40)
        for v in o.data.vertices:
            v.co *= 1 + 0.07 * math.sin(v.co.x * 7 + v.co.z * 5) * math.cos(v.co.y * 6)
        ball(M('#b8ffd8', emit=0.8), (-0.15, -0.33, 0.45), (0.07, 0.04, 0.05), parent=r)
        ball(M('#b8ffd8', emit=0.8), (0.12, -0.36, 0.28), (0.05, 0.04, 0.05), parent=r)
    else:
        ball(body, (0, 0, 0.4), 0.4, parent=r, seg=40)
    top = empty('top', r, (0.1, 0, 0.74 if kind != 'jelly' else 0.68), (0, 22, 0))
    cyl(M('#c8ccd8', 0.3, 1.0), (0, 0, 0.02), 0.14, 0.14, parent=top, bevel=0.02)
    if kind == 'trigger':
        torus(M('#ffd040', 0.3, 1.0), (0, 0, 0.4), 0.4, 0.04, parent=r)
        cyl(M('#dddddd', 0.3, 1.0), (0, 0, 0.2), 0.02, 0.3, parent=top)
        ball(M('#ff3020', emit=3), (0, 0, 0.37), 0.07, parent=top)
        ball(M('#ffe040', emit=2), (0, -0.38, 0.52), (0.1, 0.05, 0.07), parent=r)
    else:
        tube(M('#d8b888', 0.8, coat=0), [(0, 0, 0.05), (0, 0, 0.18), (0.08, 0, 0.26), (0.16, 0, 0.24)], 0.035, parent=top)
        ball(M('#ffcc33', emit=4), (0.18, 0, 0.24), 0.07, parent=top)
    return r


def flame_pts(sc=1.0):
    pts = []
    # teardrop with side licks
    raw = [(0, -0.5), (0.25, -0.45), (0.4, -0.28), (0.42, -0.05), (0.36, 0.15), (0.42, 0.32), (0.25, 0.22), (0.2, 0.38),
           (0.05, 0.62), (0.0, 0.4), (-0.12, 0.28), (-0.2, 0.42), (-0.3, 0.2), (-0.4, 0.0), (-0.4, -0.25), (-0.25, -0.45)]
    # smooth with chaikin
    for _ in range(2):
        out = []
        for i in range(len(raw)):
            a, b = raw[i], raw[(i + 1) % len(raw)]
            out += [(a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25), (a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75)]
        raw = out
    return [(x * sc, y * sc) for x, y in raw]


def flame(gold=False):
    r = empty('f', loc=(0, 0, 0))
    if gold:
        outer, inner, core = M('#f0a000', 0.25, 0.5, emit=0.35), M('#ffd21a', 0.2, 0.4, emit=0.6), M('#fffbd0', emit=1.5)
    else:
        outer, inner, core = M('#ff4a10', emit=0.8), M('#ff9a10', emit=1.0), M('#fff080', emit=1.5)
    extrude(outer, flame_pts(1.25), 0.25, parent=r, bevel=0.06)
    extrude(inner, flame_pts(0.85), 0.2, loc=(0, -0.08, -0.12), parent=r, bevel=0.05)
    extrude(core, flame_pts(0.45), 0.2, loc=(0, -0.14, -0.25), parent=r, bevel=0.04)
    if gold:
        for x, z in ((-0.5, 0.45), (0.52, -0.3)):
            star(M('#fff2a0', emit=2), (x, -0.1, z), 0.16, r)
    return r


def star(m, loc, rad, parent=None, n=4, inner=0.35):
    pts = []
    for i in range(n * 2):
        a = i * math.pi / n
        rr = rad if i % 2 == 0 else rad * inner
        pts.append((math.cos(a) * rr, math.sin(a) * rr))
    return extrude(m, pts, 0.06, loc=loc, parent=parent, bevel=0.01)


def skate():
    r = empty('s', rot=(0, 0, -20))
    c = M('#ff3d7f')
    box(c, (-0.12, 0, 0.2), (0.42, 0.36, 0.62), parent=r, bevel=0.12)
    box(c, (0.1, 0, -0.05), (0.85, 0.38, 0.32), parent=r, bevel=0.14)
    box(M('#ffffff'), (-0.12, 0, 0.5), (0.46, 0.4, 0.12), parent=r, bevel=0.05)
    box(M('#ffffff'), (0.05, -0.19, 0.0), (0.4, 0.04, 0.08), rot=(0, -20, 0), parent=r, bevel=0.02)
    box(M('#c8ccd8', 0.3, 1), (0.08, 0, -0.25), (0.85, 0.3, 0.08), parent=r, bevel=0.03)
    for x in (-0.2, 0.36):
        cyl(M('#ffd020'), (x, -0.12, -0.4), 0.15, 0.14, rot=(90, 0, 0), parent=r, bevel=0.04)
        cyl(M('#333344'), (x, -0.2, -0.4), 0.05, 0.02, rot=(90, 0, 0), parent=r)
    return r


def bootm():
    r = empty('k', rot=(0, -18, -20))
    c = M('#2f6bff')
    box(c, (-0.15, 0, 0.15), (0.45, 0.4, 0.75), parent=r, bevel=0.12)
    box(c, (0.1, 0, -0.18), (0.95, 0.42, 0.36), parent=r, bevel=0.15)
    box(M('#ffcc22'), (0.1, 0, -0.38), (1.0, 0.46, 0.12), parent=r, bevel=0.04)
    box(M('#ffcc22'), (-0.15, 0, 0.5), (0.52, 0.46, 0.14), parent=r, bevel=0.05)
    ball(M('#ffcc22'), (0.45, 0, -0.2), (0.16, 0.22, 0.16), parent=r)
    star(M('#ffffff', emit=1), (0.62, -0.2, 0.15), 0.2, r, 6, 0.45)
    return r


def boxing():
    r = empty('b', rot=(0, 25, -15))
    c = M('#e8202a', 0.22, coat=1)
    ball(c, (0, 0, 0.15), (0.42, 0.36, 0.42), parent=r)
    ball(c, (-0.36, -0.12, 0.0), (0.16, 0.18, 0.26), rot=(0, -20, 0), parent=r)
    cyl(M('#ffffff'), (0, 0, -0.35), 0.27, 0.3, parent=r, bevel=0.05)
    box(M('#222233'), (0, -0.27, -0.35), (0.2, 0.04, 0.16), parent=r, bevel=0.02)
    return r


def hand():
    r = empty('h', rot=(0, -10, -10))
    c = M('#3a8cff', 0.3)
    box(c, (0, 0, -0.05), (0.56, 0.26, 0.5), parent=r, bevel=0.12)
    for i, (x, hgt) in enumerate(((-0.21, 0.36), (-0.07, 0.46), (0.07, 0.48), (0.21, 0.4))):
        cyl(c, (x, 0, 0.15 + hgt / 2), 0.075, hgt, parent=r)
        ball(c, (x, 0, 0.15 + hgt), 0.075, parent=r)
    cyl(c, (-0.38, 0, 0.0), 0.08, 0.32, rot=(0, -50, 0), parent=r)
    ball(c, (-0.5, 0, 0.1), 0.08, parent=r)
    cyl(M('#ffffff'), (0, 0, -0.4), 0.25, 0.2, parent=r, bevel=0.05, s=(1, 0.7, 1))
    return r


def linem():
    r = empty('l')
    for i in range(3):
        bomb('normal', r, (-0.42 + i * 0.42, 0, -0.45 + i * 0.12), 0.55)
    extrude(M('#ffcc22', emit=0.5), [(-0.5, -0.06), (0.2, -0.06), (0.2, -0.18), (0.5, 0), (0.2, 0.18), (0.2, 0.06), (-0.5, 0.06)],
            0.1, loc=(0, -0.1, 0.5), parent=r, bevel=0.02)
    return r


def remote():
    r = empty('r', rot=(0, 15, -20))
    box(M('#50566e', 0.35), (0, 0, -0.1), (0.55, 0.3, 0.8), parent=r, bevel=0.08)
    cyl(M('#ffcc22'), (0, -0.16, -0.05), 0.2, 0.06, rot=(90, 0, 0), parent=r)
    ball(M('#ff2010', 0.15, coat=1, emit=0.6), (0, -0.2, -0.05), (0.16, 0.1, 0.16), parent=r)
    cyl(M('#cccccc', 0.3, 1), (0.15, 0, 0.45), 0.025, 0.4, parent=r)
    ball(M('#ff3020', emit=3), (0.15, 0, 0.67), 0.07, parent=r)
    for i in range(2):
        box(M('#222233'), (0, -0.155, -0.32 - i * 0.08), (0.3, 0.02, 0.04), parent=r, bevel=0.01)
    return r


def skull(col='#f2eedc', eye='#1a1020', glow=0.0):
    r = empty('sk')
    c = M(col, 0.35, emit=glow)
    ball(c, (0, 0, 0.12), (0.45, 0.4, 0.4), parent=r)
    box(c, (0, -0.08, -0.28), (0.46, 0.4, 0.3), parent=r, bevel=0.1)
    e = M(eye, 0.4, emit=2.5 if glow else 0)
    for sx in (-1, 1):
        ball(e, (sx * 0.17, -0.33, 0.05), (0.12, 0.08, 0.13), parent=r)
    ball(e, (0, -0.36, -0.13), (0.05, 0.05, 0.07), parent=r)
    for i in (-1, 0, 1):
        box(M('#1a1020'), (i * 0.1, -0.285, -0.33), (0.03, 0.03, 0.16), parent=r, bevel=0.005)
    return r


def question():
    r = empty('q', rot=(0, 10, -15))
    text(M('GOLD'), '?', 1.7, 0.1, parent=r, font=FONT, bevel=0.012)
    return r


# --- bombs in world view
cam = camera(elev=28, scale=1.5, target=(0, 0, 0.5))
for k in ('normal', 'trigger', 'jelly', 'ghost'):
    bomb(k)
    shot('bomb_' + k)

# ghost
def ghost(i):
    r = empty('g')
    c = mat('ghostm', '#c8d4f0', 0.45, emit=0.12)
    prof = [(0.0, 1.05), (0.15, 1.03), (0.28, 0.95), (0.36, 0.8), (0.38, 0.6), (0.38, 0.4), (0.42, 0.2), (0.44, 0.1)]
    o = lathe(c, prof, parent=r)
    for v in o.data.vertices:
        if v.co.z < 0.3:
            a = math.atan2(v.co.y, v.co.x)
            v.co.z += 0.08 * math.sin(a * 6 + i * 1.6) * (0.3 - v.co.z) / 0.2
    d = M('#1c1830')
    for sx in (-1, 1):
        ball(d, (sx * 0.13, -0.35, 0.68), (0.06, 0.05, 0.1), parent=r)
        ball(c, (sx * 0.42, -0.05, 0.5 + (0.08 if (i % 2) ^ (sx > 0) else 0)), (0.12, 0.08, 0.08), parent=r)
    ball(d, (0, -0.37, 0.5), (0.07, 0.04, 0.08), parent=r)


for i in range(4):
    ghost(i)
    shot(f'ghost{i}')

bpy.data.objects.remove(cam)
cam = camera(elev=12, scale=1.55, target=(0, 0, 0))
icons = {
    'bomb': lambda: bomb('normal', loc=(0, 0, -0.62), sc=1.25),
    'flame': lambda: flame(),
    'gold': lambda: flame(True),
    'skate': skate, 'kick': bootm, 'punch': boxing, 'glove': hand, 'line': linem,
    'jelly': lambda: bomb('jelly', loc=(0, 0, -0.58), sc=1.3),
    'trigger': remote, 'random': question,
    'disease': lambda: skull(),
    'plague': lambda: skull('#9be04a', '#ff2010', 0.3),
}
for k, fn in icons.items():
    fn()
    shot('i_' + k)


def trophy():
    r = empty('t', loc=(0, 0, -0.65))
    g = M('GOLD')
    lathe(g, [(0, 0.45), (0.08, 0.45), (0.3, 0.6), (0.42, 0.85), (0.45, 1.2), (0.4, 1.2), (0.36, 0.9), (0, 0.7)], parent=r)
    cyl(g, (0, 0, 0.32), 0.07, 0.3, parent=r)
    cyl(g, (0, 0, 0.18), 0.25, 0.1, r2=0.12, parent=r)
    box(M('#5a2a1a'), (0, 0, 0.07), (0.6, 0.6, 0.14), parent=r, bevel=0.03)
    for sx in (-1, 1):
        torus(g, (sx * 0.45, 0, 0.95), 0.15, 0.04, rot=(90, 0, 0), parent=r)


trophy()
shot('trophy')
json.dump(names, open(os.path.join(OUT, 'props.json'), 'w'))
