"""Further building blocks: rustic timber, masonry, ornament and outdoor clutter."""
from parts import *


def timber(k, a, b, w=0.2, h=None, c='#6a5440', fam='rough', wob=0.02):
    """Hand-hewn beam with a slight kink."""
    a, b = V(a), V(b); h = h or w
    with k.use(fam, k.vary(c, 0.1)):
        mid = (a + b) / 2 + V(k.r.uniform(-wob, wob), k.r.uniform(-wob, wob), k.r.uniform(-wob, wob))
        e = 0.18; prof = [(-0.5 + e, -0.5), (0.5 - e, -0.5), (0.5, -0.5 + e), (0.5, 0.5 - e), (0.5 - e, 0.5), (-0.5 + e, 0.5), (-0.5, 0.5 - e), (-0.5, -0.5 + e), (-0.5 + e, -0.5)]
        d = nrm(b - a); up = (0, 0, 1) if abs(d[1]) > 0.9 else (0, 1, 0)
        k.sweep([(p * w, q * h) for p, q in prof], [a, mid, b], up=up)


def root(k, pts, r0, r1=0.05, c='#7a6450', n=8, fam='bark', knob=0.12):
    ph = k.r.random() * 6
    with k.use(fam, k.vary(c, 0.08)): k.tube(spline(pts, 4), lambda t: (r0 + (r1 - r0) * t) * (1 + knob * math.sin(t * 17 + ph)), n)


def plank_wall(k, x0, x1, h, z=0.0, c='#7a6a58', pw=0.3, t=0.06, top=None, skip=()):
    """Individual vertical planks facing +Z. top(x) -> height."""
    x = x0
    while x < x1 - 0.05:
        w = min(pw * k.r.uniform(0.75, 1.3), x1 - x); cx = x + w / 2; x += w
        if any(a < cx < b for a, b in skip): continue
        hh = (top(cx) if top else h) + k.r.uniform(-0.04, 0.04)
        with k.use('rough', k.vary(c, 0.14)): k.box(cx, 0, z + k.r.uniform(-0.01, 0.01), w - 0.012, hh, t, b=0.012)


def flagstones(k, pts, c='#8a8070', r=0.4, top=0.03):
    for x, z in pts:
        n = 7; o = [(x + math.cos(b) * r * k.r.uniform(0.8, 1.15), z + math.sin(b) * r * k.r.uniform(0.7, 1.0)) for b in np.linspace(0, TAU, n + 1)[:-1]]
        with k.use('rock', k.vary(c, 0.12), uv=0.4): k.slab(o, -0.03, top, b=min(0.02, top))


def stone_pile(k, x, y, z, w, h, d, c='#7a7064', s=0.4):
    """A pier of stacked fieldstones."""
    rows = max(1, round(h / (s * 0.6)))
    for i in range(rows):
        m = max(1, round(w / s) + i % 2 - (1 if w / s < 2 else 0)); m = max(1, m)
        for j in range(m):
            with k.use('rock', k.vary(c, 0.15), uv=0.3):
                k.cushion(x - w / 2 + (j + 0.5) * w / m, y + i * h / rows, z + k.r.uniform(-0.03, 0.03), w / m * 1.02, h / rows * 1.05, d * k.r.uniform(0.95, 1.05), 0.45, 10)


def rustic_table(k, w=1.6, d=0.9, h=0.85, c='#7a6044'):
    n = max(2, round(d / 0.28))
    for i in range(n):
        with k.use('rough', k.vary(c, 0.12), rot=True): k.box(k.r.uniform(-0.03, 0.03), h - 0.08, -d / 2 + (i + 0.5) * d / n, w + k.r.uniform(-0.06, 0.04), 0.08, d / n - 0.01, b=0.02)
    for sx in (-1, 1):
        for sz in (-1, 1): timber(k, (sx * (w / 2 - 0.12), 0, sz * (d / 2 - 0.12)), (sx * (w / 2 - 0.14), h - 0.08, sz * (d / 2 - 0.14)), 0.12, c=c)
        timber(k, (sx * (w / 2 - 0.13), h * 0.3, -d / 2 + 0.12), (sx * (w / 2 - 0.13), h * 0.3, d / 2 - 0.12), 0.07, c=c)
    timber(k, (-w / 2 + 0.13, h * 0.3, 0), (w / 2 - 0.13, h * 0.3, 0), 0.07, c=c)


def rustic_chair(k, c='#7a6044', h=0.5, w=0.55, back=1.15):
    for sx in (-1, 1):
        timber(k, (sx * w * 0.45, 0, w * 0.42), (sx * w * 0.42, h, w * 0.4), 0.08, c=c)
        timber(k, (sx * w * 0.45, 0, -w * 0.42), (sx * w * 0.42, back, -w * 0.48), 0.08, c=c)
    with k.use('rough', c): k.box(0, h - 0.07, 0, w, 0.07, w, b=0.02)
    for y in (back - 0.12, back - 0.38): timber(k, (-w * 0.45, y, -w * 0.46), (w * 0.45, y + 0.02, -w * 0.46), 0.05, 0.13, c)


def bench(k, w=1.6, h=0.48, d=0.4, c='#7a6044', back=False):
    with k.use('rough', c, rot=True): k.box(0, h - 0.07, 0, w, 0.07, d, b=0.02)
    for sx in (-1, 1):
        for sz in (-1, 1): timber(k, (sx * (w / 2 - 0.2), 0, sz * d * 0.45), (sx * (w / 2 - 0.25), h - 0.05, sz * d * 0.3), 0.08, c=c)
        if back: timber(k, (sx * (w / 2 - 0.25), h - 0.1, -d * 0.4), (sx * (w / 2 - 0.25), h + 0.5, -d * 0.6), 0.07, c=c)
    if back: timber(k, (-w / 2, h + 0.4, -d * 0.56), (w / 2, h + 0.4, -d * 0.56), 0.05, 0.18, c)


def stump(k, x, z, r=0.35, h=0.5, c='#6e5a46', y=0):
    with k.use('bark', c): k.lathe([(r * 1.25, 0), (r * 1.02, h * 0.3), (r, h)], x, y, z, 12, hard=80)
    with k.use('wood', '#b89870'): k.cyl(x, y + h - 0.005, z, r * 0.96, 0.01, n=12)


def shelf(k, w=1.4, y=1.5, d=0.35, c='#7a6044'):
    """Wall shelf on brackets, wall at z=0."""
    with k.use('rough', c, rot=True): k.box(0, y - 0.05, d / 2, w, 0.05, d, b=0.012)
    for s in (-1, 1): timber(k, (s * w * 0.35, y - 0.35, 0.02), (s * w * 0.35, y - 0.05, d * 0.8), 0.05, c=c)


def jar(k, x, y, z, c='#c8b080', s=1.0):
    with k.use('gloss', k.vary(c, 0.12)): k.lathe([(0, 0), (0.07 * s, 0), (0.08 * s, 0.02 * s), (0.08 * s, 0.14 * s), (0.06 * s, 0.16 * s), (0, 0.16 * s)], x, y, z, 10, hard=70)
    with k.use('fabric', k.r.choice(['#8a6a50', '#a04a3a', '#6a7a50', '#c8b898'])): k.lathe([(0.085 * s, 0.13 * s), (0.07 * s, 0.18 * s), (0, 0.185 * s)], x, y, z, 10)


def crockery(k, w, y, z=0.15, kind='rustic'):
    """Fill a shelf span with odds and ends."""
    x = -w / 2 + 0.12
    while x < w / 2 - 0.15:
        q = k.r.random()
        if kind == 'bar':
            s = k.r.uniform(1.0, 1.4); r = 0.045 * s * (1.5 if q < 0.3 else 1); h = (0.2 if q < 0.3 else 0.28) * s
            with k.use('gloss', k.r.choice(['#2a5a30', '#6a3a18', '#5a1a20', '#3a4a5a', '#8a6a20', '#4a2a5a'])):
                k.lathe([(r, 0), (r, h * 0.55), (r * 0.35, h * 0.78), (r * 0.35, h), (0, h)], x, y, z + k.r.uniform(-0.04, 0.04), 6, hard=70)
            x += k.r.uniform(0.16, 0.26); continue
        if q < 0.25: jug(k, x + 0.05, y, z, k.r.choice(['#8a6040', '#6a7050', '#a08060', '#7a5040']), k.r.uniform(0.8, 1.15)); x += 0.4
        elif q < 0.45: bottle(k, x, y, z, k.r.choice(['#3a5a2a', '#6a4a20', '#4a5a6a']), 1.1, k.r.randrange(3)); x += 0.2
        elif q < 0.65: jar(k, x, y, z, k.r.choice(['#c8b080', '#a8a060', '#b08060', '#90a070']), k.r.uniform(0.9, 1.4)); x += 0.24
        elif q < 0.8:
            for i in range(k.r.randint(1, 3)): bowl(k, x + 0.08, y + i * 0.05, z, 0.14, '#8a6a48', None, 'wood')
            x += 0.4
        elif q < 0.9: mug(k, x, y, z, foam=False); x += 0.22
        else: candle(k, x, y, z, k.r.uniform(0.1, 0.25), 0.04); x += 0.2


def cauldron(k, x, y, z, r=0.35, fill='#5a6a2a', glow=False):
    with k.use('metal', '#3a3634'):
        k.lathe([(0, 0), (r * 0.6, r * 0.1), (r, r * 0.6), (r * 0.85, r * 1.15), (r * 0.95, r * 1.25), (r * 0.8, r * 1.25), (r * 0.8, r * 1.0)], x, y, z, 16, hard=70)
        k.tube([(x + px, y + r * 1.15 + py, z) for px, py in arc(0, 0, r * 0.9, 0, PI, 8)], r * 0.04, 4)
    with k.use('glow' if glow else 'gloss', fill): k.cyl(x, y + r * 1.0, z, r * 0.82, 0.01, n=14)


def onion_string(k, x, y, z, n=7, c='#d8b888', top=None):
    with k.use('rope', '#a08a60'): k.rod((x, y, z), (x, top or y + n * 0.1 + 0.2, z), 0.012, n=4)
    for i in range(n):
        with k.use('icing', k.vary(c, 0.12)): k.lathe([(0, -0.06), (0.06, -0.03), (0.07, 0.01), (0.02, 0.06), (0, 0.09)], x + 0.06 * math.cos(i * 2.4), y + i * 0.1, z + 0.06 * math.sin(i * 2.4), 8, hard=90)


def bunting(k, a, b, sag=0.6, cols=('#e04a4a', '#f0c040', '#4a90d0', '#60b050', '#e070b0'), size=0.3):
    a, b = V(a), V(b); L = np.linalg.norm(b - a); n = max(3, int(L / (size * 1.3)))
    pts = [a + (b - a) * t - (0, sag * 4 * t * (1 - t), 0) for t in np.linspace(0, 1, n + 1)]
    with k.use('fabric', '#eeeeee'): k.tube(pts, 0.012 * max(1, size * 3), 3, cap=False)
    d = nrm(b - a) * size / 2
    for i in range(n):
        m = (pts[i] + pts[i + 1]) / 2; tri = [m - d, m + d, m - (0, size * 1.2, 0)]
        with k.use('fabric', cols[i % len(cols)]): k.poly(tri); k.poly(tri, flip=True)


def torch(k, x, y, z):
    """Wall torch, wall at z, facing +Z. Flame sits at (x, y+0.35, z+0.3)."""
    with k.use('metal', '#3a3634'):
        k.box(x, y - 0.3, z + 0.02, 0.14, 0.4, 0.04, b=0.01); k.rod((x, y - 0.15, z), (x, y - 0.05, z + 0.25), 0.02, n=5); k.cyl(x, y + 0.15, z + 0.29, 0.05, 0.15, 0.09, 8)
    with k.use('wood', '#5a4030'): k.rod((x, y - 0.3, z + 0.22), (x, y + 0.2, z + 0.29), 0.03, 0.04, 6)
    with k.use('glow', '#ff8a30'): k.lathe([(0.06, 0), (0.07, 0.08), (0, 0.3)], x, y + 0.28, z + 0.29, 8, hard=90)


def brazier(k, x, y, z, s=1.0):
    with k.at(x, y, z, sc=s):
        with k.use('metal', '#3a3634'):
            k.lathe([(0, 0.9), (0.25, 0.95), (0.45, 1.15), (0.5, 1.25), (0.45, 1.25), (0.4, 1.15)], n=12)
            for i in range(3): a = i * TAU / 3; k.rod((math.cos(a) * 0.4, 0, math.sin(a) * 0.4), (math.cos(a) * 0.25, 1.0, math.sin(a) * 0.25), 0.03, n=5)
            k.torus(0, 0.4, 0, 0.34, 0.02, 12, 4)
        with k.use('glow', '#ff6a20'): k.blob(0, 1.18, 0, 0.4, (1, 0.3, 1), 0.3, sub=1)


def chain(k, a, b, sag=0.5, r=0.04):
    a, b = V(a), V(b); n = max(4, int(np.linalg.norm(b - a) / (r * 4)))
    with k.use('metal', '#4a4644'):
        for i in range(n):
            t = (i + 0.5) / n; p = a + (b - a) * t - (0, sag * 4 * t * (1 - t), 0); q = a + (b - a) * (t + 0.01) - (0, sag * 4 * (t + 0.01) * (1 - t - 0.01), 0)
            with k.at(m=T(*p) @ basis(q - p) @ RY(PI / 2 * (i % 2)) @ RX(PI / 2) @ S(1.6, 1, 1)): k.torus(0, 0, 0, r, r * 0.3, 8, 4)


def cobweb(k, x, y, z, r=1.0, a0=0.0, span=PI / 2):
    """Web fanning from a corner in the XY plane."""
    with k.use('fabric', '#c8c8c0'):
        n = 6; ang = [a0 + span * i / n for i in range(n + 1)]
        for a in ang: k.rod((x, y, z), (x + math.cos(a) * r, y + math.sin(a) * r, z), 0.006, n=3, cap=False)
        for f in (0.3, 0.5, 0.7, 0.9):
            pts = []
            for i, a in enumerate(ang):
                pts.append((x + math.cos(a) * r * f, y + math.sin(a) * r * f, z))
                if i < n: m = (a + ang[i + 1]) / 2; pts.append((x + math.cos(m) * r * f * 0.9, y + math.sin(m) * r * f * 0.9, z))
            k.tube(pts, 0.005, 3, cap=False)


def scroll(k, x, y, z, s=1.0, flip=1, t=0.04):
    """A C-scroll ornament in the XY plane."""
    pts = [(x + flip * s * (0.5 * (1 - u * 0.8)) * math.cos(u * 7), y + s * (0.5 * (1 - u * 0.8)) * math.sin(u * 7), z) for u in np.linspace(0, 1, 16)]
    k.tube(pts, lambda u: t * s * (1 - u * 0.5), 5)


def crest(k, x, y, z, s=1.0, c='#2a4a9a', c2='#d8b050'):
    """Heraldic shield with crown, facing +Z."""
    sh = [(x + px * s, y + py * s) for px, py in [(0, -0.6), (0.3, -0.4), (0.45, -0.05), (0.45, 0.45), (-0.45, 0.45), (-0.45, -0.05), (-0.3, -0.4)]]
    with k.use('gold', c2): k.prism(offset2(sh, 0.06 * s), z, z + 0.05 * s, b=0.015 * s)
    with k.use('paint', c): k.prism(sh, z, z + 0.07 * s)
    with k.use('gold', c2):
        k.prism([(x - 0.08 * s, y - 0.45 * s), (x + 0.08 * s, y - 0.45 * s), (x + 0.08 * s, y + 0.45 * s), (x - 0.08 * s, y + 0.45 * s)], z, z + 0.09 * s)
        k.box(x, y + 0.05 * s, z + 0.05 * s, 0.9 * s, 0.15 * s, 0.09 * s, b=0)
        cr = [(-0.3, 0.55), (0.3, 0.55), (0.36, 0.85), (0.17, 0.7), (0, 0.92), (-0.17, 0.7), (-0.36, 0.85)]
        k.prism([(x + px * s, y + py * s) for px, py in cr], z, z + 0.08 * s, b=0.01 * s)
        for f in (-1, 1): scroll(k, x + f * 0.68 * s, y + 0.1 * s, z + 0.05 * s, 0.4 * s, -f, 0.08)


def armour(k, x, y, z, yaw=0, s=1.0, c='#9a9ca4', fam='steel', spear=True):
    """Standing suit of armour."""
    with k.at(x, y, z, yaw, sc=s):
        with k.use('wood', '#4a3020'): k.cyl(0, 0, 0, 0.4, 0.12, n=8, b=0.02)
        with k.use(fam, c):
            for f in (-1, 1):
                k.cushion(f * 0.13, 0.12, 0.05, 0.14, 0.1, 0.28, 0.5, 8)
                k.lathe([(0.06, 0.2), (0.08, 0.45), (0.07, 0.6), (0.1, 0.9)], f * 0.13, 0, 0, 8, hard=70); k.ball(f * 0.13, 0.6, 0.03, 0.08, n=8)
                k.ball(f * 0.27, 1.5, 0, 0.13, 0.8, n=10); k.rod((f * 0.3, 1.45, 0), (f * 0.33, 1.15, 0.05), 0.07, 0.06); k.rod((f * 0.33, 1.15, 0.05), (f * 0.28, 0.95, 0.25), 0.06, 0.05); k.ball(f * 0.28, 0.93, 0.27, 0.06, n=8)
            k.lathe([(0.24, 0.85), (0.17, 1.1), (0.24, 1.4), (0.2, 1.55), (0.08, 1.62)], n=12, sz=0.7, hard=70)
            k.lathe([(0.1, 1.62), (0.14, 1.72), (0.14, 1.85), (0.08, 1.95), (0, 1.98)], n=12, hard=80)
            if spear: k.rod((0.3, 0.12, 0.28), (0.3, 2.5, 0.28), 0.02, n=5); k.lathe([(0.02, 0), (0.06, 0.1), (0, 0.35)], 0.3, 2.5, 0.28, 6, sz=0.4)
        with k.use('paint', '#151515'): k.box(0, 1.78, 0.13, 0.18, 0.025, 0.03, b=0)
        with k.use('cloth', '#a02a30'): k.ball(0, 2.02, -0.03, 0.07, 1.2, 2.0, 8)


def statue(k, x, y, z, yaw=0, s=1.0, c='#d8d0c0', fam='marble'):
    """Robed garden statue on a plinth."""
    with k.at(x, y, z, yaw, sc=s), k.use(fam, c):
        k.box(0, 0, 0, 1.0, 0.2, 1.0, b=0.03); k.box(0, 0.2, 0, 0.8, 0.8, 0.8, b=0.03); k.box(0, 1.0, 0, 0.95, 0.15, 0.95, b=0.03)
        G = np.zeros((9, 16, 3))
        for i in range(9):
            t = i / 8; r = [0.32, 0.28, 0.25, 0.22, 0.18, 0.2, 0.23, 0.2, 0.07][i]
            for j in range(16): a = j / 16 * TAU; rr = r * (1 + 0.1 * math.sin(a * 7 + t * 3) * (1 - t)); G[i, j] = (math.cos(a) * rr, 1.15 + t * 1.5, -math.sin(a) * rr * 0.75)
        k.grid(G, wrap=True); k.ball(0, 2.8, 0, 0.14, 1.2); k.ball(0, 2.9, -0.06, 0.13)
        k.tube(spline([(0.2, 2.5, 0), (0.38, 2.7, 0.1), (0.4, 3.05, 0.15)], 4), 0.06, 6); k.ball(0.4, 3.15, 0.15, 0.1)
        k.tube(spline([(-0.2, 2.5, 0), (-0.32, 2.2, 0.1), (-0.15, 2.1, 0.25)], 4), 0.06, 6)


def fountain(k, x, z, r=4.0, c='#d8ccb8', fam='marble', tiers=2):
    """Tiered fountain. Returns water levels [(radius, y)]."""
    s = r / 4; lv = [(r * 0.9, 0.6)]
    with k.use(fam, c):
        k.lathe([(r * 1.08, 0), (r * 1.08, 0.12), (r, 0.15), (r * 0.97, 0.55), (r * 1.04, 0.65), (r * 1.04, 0.78), (r * 0.98, 0.82), (r * 0.9, 0.8), (r * 0.88, 0.2), (0, 0.2)], x, 0, z, 40)
        y = 0.2; rr = r * 0.45
        for t in range(tiers):
            h = (2.0 if t == 0 else 1.5) * s * (1 - t * 0.15)
            k.lathe([(rr * 0.5, 0), (rr * 0.5, 0.2 * s), (rr * 0.25, 0.5 * s), (rr * 0.35, h * 0.5), (rr * 0.2, h * 0.8), (rr, h), (rr * 1.05, h + 0.15 * s), (rr * 0.95, h + 0.15 * s), (0, h - 0.1 * s)], x, y, z, 28, hard=60)
            lv.append((rr * 0.97, y + h + 0.08 * s)); y += h; rr *= 0.55
        k.lathe([(rr * 0.5, 0), (rr * 0.3, 0.4 * s), (rr * 0.7, 0.8 * s), (rr * 0.3, 1.2 * s), (0, 1.6 * s)], x, y, z, 14, hard=80)
    return lv


def gazebo(k, x, z, r=2.5, c='#e8e0d0', roof='#6a8a8a'):
    with k.use('marble', c):
        k.cyl(x, 0, z, r + 0.3, 0.15, n=8); k.cyl(x, 0.15, z, r, 0.15, n=8)
        for i in range(8): a = i * TAU / 8; column(k, x + math.cos(a) * r * 0.88, z - math.sin(a) * r * 0.88, 3.0, 0.14, 0.3, 10)
        k.lathe([(r * 0.95, 3.3), (r, 3.4), (r, 3.7), (r * 1.08, 3.8), (0, 3.8)], x, 0, z, 8)
    with k.use('paint', roof): k.lathe([(r * 1.05, 3.8), (r * 0.9, 4.4), (r * 0.6, 5.0), (r * 0.2, 5.5), (0.05, 6.2)], x, 0, z, 16, hard=60)
    with k.use('gold', '#d8b050'): k.ball(x, 6.25, z, 0.15)


def flag(k, x, y, z, h=4.0, c='#2a4a9a', c2='#e0b040', L=2.0, yaw=0):
    with k.at(x, y, z, yaw):
        with k.use('metal', '#555555'): k.rod((0, 0, 0), (0, h, 0), 0.05, 0.03, 6)
        with k.use('gold', '#d8b050'): k.ball(0, h + 0.08, 0, 0.1, n=8)
        fh = L * 0.55
        for band, col_ in ((0, c), (1, c2), (2, c)):
            G = np.zeros((2, 9, 3))
            for i in range(2):
                for j in range(9):
                    u = j / 8; v = (band + i) / 3; G[i, j] = (u * L, h - fh + v * fh * (1 - u * 0.3) - u * 0.2 + fh * 0.15 * u, 0.15 * L * 0.5 * math.sin(u * 7) * u)
            with k.use('cloth', col_): k.grid(G); k.grid(G, flip=True)


def pediment(k, w, h, d=0.4, x=0, y=0, z=0):
    k.prism([(x - w / 2, y), (x + w / 2, y), (x, y + h)], z - d, z, b=0.03)
    o = [(x - w / 2, y), (x + w / 2, y), (x, y + h)]; k.frame(o, min(0.4, h * 0.15), z - d, z + 0.12, b=0.03)


def dormer(k, w=1.4, h=1.6, d=2.0, wallc=('plaster', '#e8dcc8'), roofc=('slate', '#5a6070'), lit=False):
    with k.use(*wallc): k.box(0, -0.5, -d / 2, w, h + 0.5, d, b=0, skip='nb')
    far_window(k, 0, 0.15, w * 0.6, h * 0.8, 'round', lit, ('#f0e8d8', 'paint'))
    with k.use(*roofc), k.at(0, h, -d / 2, PI / 2): gable_roof(k, d, w, w * 0.55, 0.15, 0.1, gable=wallc)


def chimney(k, x, y, z, h=3, w=1.0, c='#8a6a5a', fam='brick'):
    with k.use(fam, c): k.box(x, y, z, w, h, w * 0.8, b=0.03); k.box(x, y + h, z, w * 1.2, 0.2, w, b=0.03)
    with k.use('stucco', '#a0603a'):
        for s in (-1, 1): k.cyl(x + s * w * 0.22, y + h + 0.2, z, w * 0.14, 0.4, w * 0.11, 8)


def heart(s=1.0, cx=0, cy=0, n=24):
    out = []
    for i in range(n):
        t = i / n * TAU; x = 16 * math.sin(t) ** 3; y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        out.append((cx + x / 32 * s, cy + (y + 2) / 32 * s))
    return out


def star(r=1.0, n=5, inner=0.45, cx=0, cy=0, rot=PI / 2):
    return [(cx + (r if i % 2 == 0 else r * inner) * math.cos(rot + i * PI / n), cy + (r if i % 2 == 0 else r * inner) * math.sin(rot + i * PI / n)) for i in range(n * 2)]


def lollipop(k, x, y, z, h=1.5, r=0.4, c='#e04a6a', yaw=0):
    with k.at(x, y, z, yaw):
        with k.use('icing', '#f8f4ec'): k.rod((0, 0, 0), (0, h, 0), 0.03 * max(1, r * 2), n=6)
        with k.at(0, h + r * 0.8, 0, rx=PI / 2):
            with k.use('gloss', c): k.cyl(0, -r * 0.15, 0, r, r * 0.3, n=20, b=r * 0.08)
        with k.use('icing', '#fff4f0'):
            for f in (-1, 1): k.tube([(math.cos(u * 14) * r * 0.85 * u, h + r * 0.8 + math.sin(u * 14) * r * 0.85 * u, f * r * 0.15) for u in np.linspace(0.05, 1, 30)], r * 0.07, 4)


def gumdrop(k, x, y, z, r=0.12, c='#e04a6a'):
    with k.use('gloss', c): k.lathe([(r, 0), (r * 0.95, r * 0.5), (r * 0.7, r * 0.95), (r * 0.3, r * 1.15), (0, r * 1.18)], x, y, z, 10, hard=80)


def candy_cane(k, x, y, z, h=2.0, r=0.08, yaw=0):
    with k.at(x, y, z, yaw):
        with k.use('candy', '#ffffff', uv=r * 8): k.tube([(0, 0, 0), (0, h * 0.5, 0)] + [(r * 3 + px, h + py, 0) for px, py in arc(0, 0, r * 3, PI, -0.4, 10)], r, 8)


def icing_drip(k, a, b, drop=0.25, r=0.06, c='#fff8f4'):
    a, b = V(a), V(b); L = np.linalg.norm(b - a); n = max(2, int(L / (r * 5)))
    with k.use('icing', c):
        k.rod(a, b, r, n=6)
        for i in range(n):
            p = a + (b - a) * (i + k.r.uniform(0.2, 0.8)) / n; d = drop * k.r.uniform(0.4, 1.2)
            k.lathe([(0, -d - r * 0.5), (r * 0.7, -d), (r * 0.5, -d * 0.6), (r * 1.1, 0)], p[0], p[1], p[2], 6, hard=90)


def cart(k, c='#7a5a3a', load=None):
    with k.use('boards', c):
        k.box(0, 0.7, 0, 1.4, 0.08, 2.2)
        for s in (-1, 1): k.box(s * 0.7, 0.78, 0, 0.06, 0.4, 2.2); k.box(0, 0.78, s * 1.1, 1.4, 0.4, 0.06); k.beam((s * 0.5, 0.72, 1.0), (s * 0.45, 0.3, 2.8), 0.07)
    for s in (-1, 1): wheel(k, s * 0.82, 0.55, -0.1, 0.55)
    if load == 'hay':
        with k.use('hay', '#d8b860'): k.blob(0, 1.3, 0, 1.0, (0.85, 0.6, 1.2), 0.2)
    elif load:
        for i in range(10):
            with k.use('gloss', k.vary(load, 0.15)): k.ball(k.r.uniform(-0.5, 0.5), 1.15 + k.r.uniform(0, 0.15), k.r.uniform(-0.9, 0.9), 0.16, 0.85, n=8)


def haystack(k, x, y, z, r=1.5):
    with k.use('hay', k.vary('#d8b860', 0.1)): k.lathe([(r, -0.2), (r * 1.05, r * 0.5), (r * 0.85, r * 1.1), (r * 0.4, r * 1.6), (0, r * 1.8)], x, y, z, 14, hard=80)
    with k.use('wood', '#6a5030'): k.rod((x, y + r * 1.5, z), (x, y + r * 2.3, z), 0.05)


def well(k, x, y, z):
    with k.use('rubble', '#8a8478', uv=0.6): k.lathe([(1.1, -0.2), (1.1, 0.9), (0.85, 0.9), (0.85, 0.2)], x, y, z, 16)
    with k.use('water', '#203040'): k.cyl(x, y + 0.3, z, 0.86, 0.02, n=12)
    for s in (-1, 1): timber(k, (x + s, y, z), (x + s, y + 2.4, z), 0.15)
    with k.use('wood', '#6a5030'): k.rod((x - 1, y + 1.6, z), (x + 1, y + 1.6, z), 0.08)
    with k.use('shingle', '#7a5a40'): gable_roof(k, 2.4, 1.8, 0.9, 0.2, 0.1, x, y + 2.3, z)


def cottage(k, w=6, d=5, h=3, wallc=('daub', '#e0d4b8'), roofc=('thatch', '#b89a60'), beam='#5a4030', lit=False, chim=True):
    """Half-timbered country house, front facing +Z."""
    with k.use(*wallc): k.box(0, -1, 0, w, h + 1, d, b=0.05)
    with k.use('rubble', '#8a8070'): k.box(0, -1, 0, w + 0.15, 1.6, d + 0.15, b=0.04)
    for i, (px, pz, ww) in enumerate(((0, d / 2, w), (w / 2, 0, d), (0, -d / 2, w), (-w / 2, 0, d))):
        with k.at(px, 0, pz, i * PI / 2), k.use('rough', beam):
            n = max(2, round(ww / 1.6))
            for j in range(n + 1): k.box(-ww / 2 + j * ww / n, 0.6, 0.03, 0.18, h - 0.6, 0.1, b=0)
            k.box(0, h - 0.2, 0.03, ww + 0.2, 0.2, 0.12, b=0)
            for j in range(n):
                cx = -ww / 2 + (j + 0.5) * ww / n
                if i == 0 and j == n // 2:
                    with k.use('boards', '#6a4a30'): k.prism(opening(cx, 0, 1.1, 2.1, 'round', 6), 0, 0.1)
                elif j % 2 == 0 or i == 0: far_window(k, cx, 1.2, 0.9, 1.0, 'flat', lit, ('#f0e8d8', 'paint'))
                else: k.beam((cx - ww / n / 2, 0.7, 0.04), (cx + ww / n / 2, h - 0.2, 0.04), 0.14, 0.08, 0, up=(0, 0, 1))
    with k.use(*roofc): gable_roof(k, w, d, d * 0.6, 0.5, 0.3, y=h, gable=wallc)
    if chim: chimney(k, w * 0.3, h, -d * 0.15, d * 0.6 + 0.8, 0.8, '#8a8070', 'rubble')


def windmill(k, x, y, z, s=1.0):
    """Tower only; sails are a separate part made by sails()."""
    with k.at(x, y, z, sc=s):
        with k.use('daub', '#e8dcc4'): k.lathe([(3.2, -1), (3, 2), (2, 10)], n=12)
        with k.use('shingle', '#6a4a34'): k.lathe([(2.4, 10), (2.2, 11), (1.2, 12.2), (0, 12.6)], n=12, hard=60)
        with k.use('boards', '#6a4a30'): k.prism(arch_pts(1.3, 2.3, 'round', 6), 2.8, 3.15)
        with k.at(0, 0, 2.5): far_window(k, 0, 5, 0.8, 1.1, 'round')


def sails(k, L=7):
    with k.use('wood', '#5a4030'):
        k.rod((0, 0, -1), (0, 0, 0.3), 0.3)
        for i in range(4):
            with k.at(rz=i * PI / 2):
                k.box(0, 0, 0, 0.2, L, 0.15, b=0)
                for j in range(6): k.box(0.6, 1.5 + j * (L - 1.6) / 5, 0, 1.3, 0.08, 0.08, b=0)
                k.box(1.25, 1.5, 0, 0.08, L - 1.6, 0.08, b=0)
                with k.use('fabric', '#e8e0cc'): k.box(0.65, 1.6, -0.03, 1.1, L - 1.8, 0.02, b=0)


def crag(k, x, y, z, r, h, c='#6a6470', fam='basalt', n=12, rows=8, jag=0.3, top=0.15, seed=None):
    """Jagged rock spire or cliff pillar."""
    sd = seed or k.r.randrange(500); G = np.zeros((rows + 1, n, 3))
    for i in range(rows + 1):
        t = i / rows
        for j in range(n):
            a = j / n * TAU; base = r * (1 - (1 - top) * t ** 1.2)
            q = noise3((math.cos(a) * 1.5, t * 2.5, math.sin(a) * 1.5), 1.0, sd) + 0.5 * noise3((math.cos(a) * 4, t * 6, math.sin(a) * 4), 1.0, sd + 1)
            rr = base * (1 + jag * 1.6 * q); G[i, j] = (x + math.cos(a) * rr, y + h * t + (q * h * 0.05 if i else 0), z - math.sin(a) * rr)
    with k.use(fam, k.vary(c, 0.1), uv=max(1, r / 4)):
        k.grid(G, wrap=True); k.poly(G[-1])


def mesa(k, x, y, z, r, h, c='#c87a48', n=14):
    sd = k.r.randrange(500); prof = [(1.5, -0.05), (1.15, 0.25), (1.0, 0.4), (0.97, 0.7), (0.9, 0.75), (0.88, 1.0)]
    G = np.zeros((len(prof), n, 3)); C = np.ones((len(prof), n, 3))
    for i, (f, t) in enumerate(prof):
        for j in range(n):
            a = j / n * TAU; q = 1 + 0.35 * noise3((math.cos(a) * 1.3, 0.3, math.sin(a) * 1.3), 1, sd)
            G[i, j] = (x + math.cos(a) * r * f * q * 1.4, y + h * t, z - math.sin(a) * r * f * q); C[i, j] = 0.85 + 0.15 * (i % 2)
    with k.use('sandstone', c, uv=3): k.grid(G, wrap=True, C=C); k.poly(G[-1])


def cactus(k, x, y, z, s=1.0):
    with k.at(x, y, z, k.r.random() * 6, sc=s), k.use('leaf', '#5a8a4a', uv=0.5):
        k.lathe([(0.3, -0.2), (0.32, 2.5), (0.25, 3.0), (0, 3.2)], n=10, hard=80)
        for f, hh in ((1, 1.2), (-1, 1.7)): k.tube(spline([(0, hh, 0), (f * 0.8, hh + 0.1, 0), (f * 0.9, hh + 1.2, 0)], 4), 0.2, 8); k.ball(f * 0.9, hh + 1.2, 0, 0.2, n=8)


def signpost(k, x, y, z, yaw=0, c='#7a5a3a'):
    with k.at(x, y, z, yaw):
        timber(k, (0, -0.3, 0), (0, 2.6, 0), 0.14, c=c)
        with k.use('rough', c, rot=True):
            for i, (yy, a) in enumerate(((2.3, 0.2), (1.9, 2.6))):
                with k.at(0, yy, 0, a): k.prism([(0, -0.14), (0.9, -0.14), (1.1, 0), (0.9, 0.14), (0, 0.14)], -0.03, 0.03)


def arch_bridge(k, L, w, rise, depth=20, arches=3, c='#9a9080', fam='rubble', t=1.2):
    """Arched bridge running along Z, centred, deck ends at y=0."""
    deck = lambda z: rise * math.sin(PI * (z / L + 0.5))
    zs = np.linspace(-L / 2, L / 2, 25)
    with k.use(fam, c):
        with k.at(yaw=PI / 2):  # local x = -z
            span = L / arches; pier = max(1.5, span * 0.14); holes = []
            for i in range(arches):
                cx = -L / 2 + (i + 0.5) * span; ow = span - pier; top = deck(cx) - t
                holes.append(opening(cx, -depth + 0.5, ow, top + depth - 0.5, 'round', 12))
            k.prism([(-L / 2, -depth), (L / 2, -depth)] + [(z, deck(z)) for z in zs[::-1]], -w / 2, w / 2, holes)
        for s in (-1, 1):
            k.sweep([(-0.25, -0.3), (0.25, -0.3), (0.25, 1.0), (0.32, 1.05), (0.32, 1.2), (-0.32, 1.2), (-0.32, 1.05), (-0.25, 1.0), (-0.25, -0.3)], [(s * (w / 2 - 0.2), deck(z), z) for z in zs])
    with k.use('cobble', k.tint(c, 0.9)):
        G = np.array([[(-w / 2 + 0.4 + (w - 0.8) * u, deck(z) + 0.03, z) for u in (0, 0.5, 1)] for z in zs[::-1]]); k.grid(G)


def mushroom(k, x, y, z, s=1.0, c='#b0402a'):
    with k.use('icing', '#e8dcc0'): k.cyl(x, y, z, 0.04 * s, 0.16 * s, 0.03 * s, 6)
    with k.use('gloss', c): k.lathe([(0.03 * s, 0.14 * s), (0.12 * s, 0.14 * s), (0.09 * s, 0.21 * s), (0, 0.25 * s)], x, y, z, 10, hard=90)


def throne(k, c='#8a1a2a', wood='#d8b050', fam='gold', h=2.2, w=0.9):
    with k.use(fam, wood):
        for sx in (-1, 1):
            for sz in (-1, 1): leg(k, sx * w * 0.45, sz * 0.35, 0.45, 0.06)
            k.box(sx * w * 0.45, 0.45, -0.38, 0.1, h - 0.45, 0.1); k.ball(sx * w * 0.45, h + 0.08, -0.38, 0.09, 1.3, n=8)
            k.box(sx * w * 0.47, 0.78, 0, 0.1, 0.08, 0.8); leg(k, sx * w * 0.47, 0.33, 0.35, 0.04, 0.45)
        k.box(0, 0.38, 0, w, 0.12, 0.8)
        with k.at(0, 0.5, 0): k.prism(arch_pts(w * 0.9, h - 0.3, 'ogee'), -0.45, -0.36, b=0.02)
    with k.use('cloth', c):
        k.cushion(0, 0.48, 0.02, w - 0.1, 0.14, 0.78, 0.3)
        with k.at(0, 0.7, 0): k.prism(arch_pts(w * 0.7, h - 0.75, 'ogee'), -0.36, -0.3, b=0.03)


def royal_chair(k, c='#8a1a2a', wood='#5a2e1a', h=1.7, w=0.7):
    chair(k, wood, c, 0.5, h, w, True)
    with k.use('wood', wood):
        with k.at(0, h - 0.05, -w * 0.475 + 0.03): k.prism([(-w / 2, 0), (w / 2, 0), (w * 0.3, 0.12), (0, 0.25), (-w * 0.3, 0.12)], -0.03, 0.03, b=0.01)
        for s in (-1, 1): k.box(s * w / 2, 0.75, 0, 0.07, 0.06, w * 0.9); leg(k, s * w / 2, w * 0.4, 0.28, 0.025, 0.48)


def cloth_table(k, w, d, h=0.9, c='#f4eee0', drop=0.5, runner=None):
    """Table under a hanging cloth."""
    n = int(max(w, d) / 0.25) * 4; n = min(n, 160); G = np.zeros((4, n, 3))
    per = 2 * (w + d)
    for j in range(n):
        s = j / n * per
        if s < w: px, pz, nx, nz = -w / 2 + s, d / 2, 0, 1
        elif s < w + d: px, pz, nx, nz = w / 2, d / 2 - (s - w), 1, 0
        elif s < 2 * w + d: px, pz, nx, nz = w / 2 - (s - w - d), -d / 2, 0, -1
        else: px, pz, nx, nz = -w / 2, -d / 2 + (s - 2 * w - d), -1, 0
        f = 0.03 * math.sin(s * 9)
        for i, (o, yy) in enumerate(((0.06 + f, h - drop), (0.04 + f * 0.5, h - drop * 0.4), (0.02, h - 0.02), (-0.02, h + 0.005))): G[i, j] = (px + nx * o, yy, pz + nz * o)
    with k.use('fabric', c): k.grid(G, wrap=True); k.face((-w / 2, h + 0.005, d / 2), (w, 0, 0), (0, 0, -d))
    with k.use('wood', '#4a2a18'):
        for sx in (-1, 1):
            for sz in (-1, 1): leg(k, sx * (w / 2 - 0.15), sz * (d / 2 - 0.15), h - 0.05, 0.07)
    if runner:
        with k.use('brocade', runner):
            if d > w: k.face((-w * 0.18, h + 0.012, d / 2), (w * 0.36, 0, 0), (0, 0, -d))
            else: k.face((-w / 2, h + 0.012, d * 0.18), (w, 0, 0), (0, 0, -d * 0.36))


def vault(k, w, d, y, rise, n=3, c='#8a8478', rib='#a09888', fam='castle'):
    """Ribbed vault over a room centred on the origin, bays along Z."""
    bd = d / n
    for b in range(n):
        z0 = -d / 2 + b * bd; G = np.zeros((9, 13, 3))
        for i in range(9):
            for j in range(13):
                u, v = j / 12 * 2 - 1, i / 8 * 2 - 1; hh = max(1 - abs(u) ** 1.6, (1 - abs(v) ** 1.6) * 0.9)
                G[i, j] = (u * w / 2, y + rise * hh, z0 + (v + 1) / 2 * bd)
        with k.use(fam, c): k.grid(G)
        with k.use(fam, rib):
            for s in (-1, 1):
                pts = []
                for t in np.linspace(-1, 1, 11):
                    u, v = t, t * s; hh = max(1 - abs(u) ** 1.6, (1 - abs(v) ** 1.6) * 0.9); pts.append((u * w / 2, y + rise * hh - 0.08, z0 + (v + 1) / 2 * bd))
                k.tube(pts, 0.14, 6)
            k.ball(0, y + rise - 0.15, z0 + bd / 2, 0.3, 0.7, n=8)
    with k.use(fam, rib):
        for b in range(n + 1):
            z = -d / 2 + b * bd; k.tube([(u * w / 2, y + rise * (1 - abs(u) ** 1.6) - 0.1, z) for u in np.linspace(-1, 1, 13)], 0.2, 6)


def mirror_frame(k, x, y, w, h, z=0.0, c='#d8b050', oval=True, fam='mirror'):
    o = [(x + px, y + py * h / w) for px, py in circle(w / 2, 28)] if oval else opening(x, y - h / 2, w, h, 'round', 12)
    with k.use('gold', c): k.frame(o, min(w, h) * 0.1, z, z + 0.07, b=0.02)
    with k.use(fam, '#dfe8f0'): k.shape(o, z + 0.02)
