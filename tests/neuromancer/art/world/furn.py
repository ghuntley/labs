# Built-in furniture drawn straight into a set.
import math
import numpy as np
from arch import *
from arch import api, LK, lc

@api
def counter(s, x0, x1, d=0.7, h=1.05, body=None, top=None, z=0.0, kind='panel', rail=True, strip=None, over=0.08):
    """A bar or shop counter in the current frame, front face at z, running back to z-d."""
    body = M(body) if body else wood('#5a3a24'); top = M(top) if top else Mat('dwood', r=0.25)
    s.box(paint('#121212', 0.8), x0 + 0.02, 0, z - d + 0.05, x1 - 0.02, 0.12, z - 0.1, 0)
    s.box(body, x0, 0.1, z - d + 0.05, x1, h - 0.05, z - 0.04, 0.008)
    s.box(top, x0 - 0.03, h - 0.05, z - d, x1 + 0.03, h, z + over, 0.015, seg=2)
    with s.at(0, 0, z - 0.04):
        if kind == 'panel': s.raised(body, x0, x1, 0.14, h - 0.08, inset=0.08)
        elif kind == 'slats':
            n = int((x1 - x0) / 0.07)
            for i in range(n): x = x0 + (i + 0.5) * (x1 - x0) / n; s.box(body, x - 0.022, 0.12, 0, x + 0.022, h - 0.07, 0.025, 0.005, skip='z')
        elif kind == 'flat': s.panels(body, x0, x1, 0.12, h - 0.06, size=0.8, d=0.015)
        elif kind == 'tuft': s.box(body, x0 + 0.05, 0.2, 0, x1 - 0.05, h - 0.12, 0.04, 0.02, skip='z')
    if rail:
        b = brass(); s.rod(b, (x0 + 0.1, 0.22, z + 0.14), (x1 - 0.1, 0.22, z + 0.14), 0.025, 10)
        for x in np.arange(x0 + 0.4, x1 - 0.2, 1.5): s.rod(b, (x, 0.22, z + 0.14), (x, 0.22, z - 0.04), 0.015, 6); s.rod(b, (x, 0.22, z + 0.14), (x, 0, z + 0.14), 0.015, 6)
    if strip:
        s.beam(lampglow(lc(strip), 4), (x0 + 0.05, h - 0.062, z + 0.04), (x1 - 0.05, h - 0.062, z + 0.04), 0.02, 0.02, 0)
        s.strip((x0 + 0.1, h - 0.15, z + 0.2), (x1 - 0.1, h - 0.15, z + 0.2), strip, (x1 - x0) * 0.2 * LK, d=(0, -1, -0.2), soft=0.8, key=False, near=0.4)

@api
def backbar(s, x0, x1, y0=1.0, levels=3, gap=0.4, d=0.28, body=None, glowc=None, items=('bottlerow0', 'bottlerow1', 'bottlerow2'), mirror_=True, i=1.0):
    """Shelving on the current wall stocked with rows."""
    body = M(body) if body else wood('#4a2e1c')
    s.counter(x0, x1, 0.55, y0, body, Mat('bmarble', mode='std'), z=0.55, kind='flat', rail=False, over=0.03)
    top = y0 + 0.25 + levels * gap
    if mirror_: s.quad(mirror('#8a8078') if mirror_ is True else mirror_, (x0, y0, 0.01), (x1 - x0, 0, 0), (0, top - y0, 0))
    n = max(1, round((x1 - x0) / 2.0)); bw = (x1 - x0) / n
    for k in range(n + 1): x = x0 + k * bw; s.box(body, x - 0.04, y0, 0, x + 0.04, top, d + 0.02, 0.008, skip='z')
    s.box(body, x0 - 0.06, top, 0, x1 + 0.06, top + 0.12, d + 0.08, 0.012)
    for j in range(levels):
        y = y0 + 0.2 + j * gap
        s.box(glass('#a0b0b0', 0.3) if glowc else body, x0, y - 0.02, 0.01, x1, y, d, 0)
        if glowc: s.led((x0 + 0.05, y - 0.03, 0.04), (x1 - 0.05, y - 0.03, 0.04), glowc, 3, 0.015, i=i * (x1 - x0) * 0.12, d=(0, 0.3, 1), key=False)
        for k in range(n):
            m = max(1, int((bw - 0.1) / 1.0))
            for q in range(m): s.put(s.R.choice(items), x0 + k * bw + bw * (q + 0.5) / m, y, d / 2 + 0.02, 0, lit='s' if j == 1 else 'p')
    if glowc: s.led((x0 + 0.05, top - 0.02, d), (x1 - 0.05, top - 0.02, d), glowc, 4, 0.02, i=i * (x1 - x0) * 0.2, d=(0, -1, 0.2))

@api
def booth(s, x, w=1.6, mat=None, table=None, d=1.3):
    """Booth seating against the current wall: two benches facing a table."""
    mat = M(mat) if mat else Mat('tufted', '#6a1c1c'); table = M(table) if table else Mat('dwood', r=0.3)
    for sd in (-1, 1):
        with s.at(x + sd * (w / 2 + 0.0), 0, d / 2 + 0.02, -sd * PI / 2):
            s.box(wood('#2a1a10'), -d / 2, 0, -0.25, d / 2, 0.36, 0.25, 0.01); s.add(mat, cushion(d, 0.12, 0.52, 0.2), T(0, 0.35, 0.02))
            s.box(mat, -d / 2, 0.4, -0.3, d / 2, 1.25, -0.16, 0.04, seg=2); s.box(wood('#2a1a10'), -d / 2, 0, -0.36, d / 2, 1.3, -0.3, 0.01)
    s.box(table, x - 0.4, 0.72, 0.05, x + 0.4, 0.76, d - 0.1, 0.012, seg=2); s.cyl(iron(), x, 0, d / 2, 0.04, 0.72, 10); s.cyl(iron(), x, 0, d / 2, 0.25, 0.03, 16, bev=0.01)

@api
def banquette(s, x0, x1, mat=None, d=0.6, h=1.1):
    mat = M(mat) if mat else Mat('tufted', '#5a1c1c')
    s.box(wood('#2a1a10'), x0, 0, 0, x1, 0.34, d - 0.05, 0.01, skip='z'); n = max(1, round((x1 - x0) / 0.8)); w = (x1 - x0) / n
    for i in range(n): s.add(mat, cushion(w - 0.01, 0.13, d - 0.1, 0.2), T(x0 + (i + 0.5) * w, 0.33, d / 2 + 0.05))
    s.box(mat, x0, 0.4, 0, x1, h, 0.14, 0.04, seg=2, skip='z'); s.box(wood('#2a1a10'), x0, h, 0, x1, h + 0.04, 0.17, 0.01)

@api
def wallshelf(s, x, y, w, d=0.25, mat=None, items=None, **k):
    mat = M(mat) if mat else wood('#6a4a30'); s.box(mat, x - w / 2, y - 0.03, 0, x + w / 2, y, d, 0.006)
    for o in (-0.35, 0.35): s.beam(iron(), (x + o * w, y - 0.2, 0.01), (x + o * w, y - 0.03, d * 0.8), 0.02, 0.02, 0)
    if items: s.row(items, x - w / 2 + 0.03, x + w / 2 - 0.03, y, d / 2, **k)

@api
def shelving(s, x0, x1, h=2.2, d=0.4, n=5, mat=None, items=None, back=None, flat=None, **k):
    """Open shelving against the current wall. flat: a picture to stand in for goods."""
    mat = M(mat) if mat else wood('#5a3c26'); bays = max(1, round((x1 - x0) / 1.2)); bw = (x1 - x0) / bays
    for i in range(bays + 1): x = x0 + i * bw; s.box(mat, x - 0.02, 0, 0, x + 0.02, h, d, 0.005, skip='z')
    s.box(back or mat.k(0.6), x0, 0, 0, x1, h, 0.015, 0, skip='z')
    sh = (h - 0.1) / n
    for j in range(n + 1):
        y = 0.08 + j * sh; s.box(mat, x0, y - 0.03, 0, x1, y, d, 0.005, skip='z')
        if j == n: break
        for i in range(bays):
            a = x0 + i * bw + 0.03
            if flat: s.panel(art.M(flat) if isinstance(flat, str) else flat, a + bw / 2 - 0.03, y + (sh - 0.03) / 2, d * 0.6, bw - 0.06, sh - 0.03, 0, (0, (j % 3) / 3, 1, (j % 3 + 1) / 3))
            elif items:
                if isinstance(items[0], str) and ('row' in items[0] or items[0].startswith('books')):
                    nm = s.R.choice(items); pw = kit.get(nm).size[0]; m = max(1, round((bw - 0.06) / pw))
                    for q in range(m): s.put(s.R.choice(items), a + (q + 0.5) * (bw - 0.06) / m, y, d / 2, 0, sc=((bw - 0.06) / m / pw, min(1, (sh - 0.05) / kit.get(nm).size[1]), 1), lod=k.get('lod', 0))
                else: s.row(items, a, a + bw - 0.06, y, d / 2, maxh=sh - 0.05, **k)

@api
def kitchen(s, x0, x1, body=None, top=None, upper=True, splash=None):
    body = M(body) if body else paint('#c8c4b8', 0.4); top = M(top) if top else steel('#b0b4b8', 0.3)
    s.counter(x0, x1, 0.62, 0.92, body, top, z=0.6, kind='flat', rail=False, over=0.03)
    n = max(1, round((x1 - x0) / 0.8))
    for i in range(n): x = x0 + (i + 0.5) * (x1 - x0) / n; s.box(chrome(r=0.25), x - 0.1, 0.76, 0.575, x + 0.1, 0.775, 0.6, 0.004)
    if splash: s.quad(splash, (x0, 0.92, 0.005), (x1 - x0, 0, 0), (0, 0.6, 0))
    sx = x0 + (x1 - x0) * 0.35; s.box(steel('#707478', 0.3), sx - 0.3, 0.921, 0.12, sx + 0.3, 0.925, 0.5, 0)
    s.tube(chrome(), spline([(sx, 0.92, 0.07), (sx, 1.2, 0.08), (sx, 1.22, 0.22), (sx, 1.15, 0.26)], 4), 0.012)
    if upper:
        s.box(body, x0, 1.5, 0, x1, 2.25, 0.33, 0.006, skip='z'); s.panels(body, x0, x1, 1.5, 2.25, size=0.6, z=0.33, d=0.018)

@api
def plinth(s, x, z, w=0.5, h=1.0, mat=None, ry=0):
    mat = M(mat) if mat else paint('#d8d4cc', 0.5)
    with s.at(x, 0, z, ry): s.cb(mat, 0, 0, 0, w, h, w, 0.01); s.cb(mat.k(0.8), 0, 0, 0, w + 0.04, 0.08, w + 0.04, 0.008)
    return h

@api
def vitrine(s, x, z, ry=0, w=1.0, d=0.6, h=1.0, gh=0.6, mat=None, items=('bvase2', 'avase', 'shell'), i=0.5):
    mat = M(mat) if mat else Mat('walnut')
    with s.at(x, 0, z, ry):
        s.cb(mat, 0, 0, 0, w, h, d, 0.012); s.cb(cloth('#3a1018', 'velvet'), 0, h, 0, w - 0.06, 0.01, d - 0.06, 0)
        b = brass()
        for sx in (-1, 1):
            for sz in (-1, 1): s.cb(b, sx * (w / 2 - 0.015), h, sz * (d / 2 - 0.015), 0.02, gh, 0.02, 0)
        s.cb(mat, 0, h + gh, 0, w + 0.02, 0.06, d + 0.02, 0.01); s.ceil(lampglow('#ffe0b0', 3), -w / 2 + 0.1, -0.05, w / 2 - 0.1, 0.05, h + gh - 0.003)
        s.add(glass('#c0d0d8', 0.04), rbox(w - 0.03, gh, d - 0.03, skip='yY'), T(0, h + gh / 2, 0))
        s.row(list(items), -w / 2 + 0.08, w / 2 - 0.08, h + 0.01, 0, gap=(0.08, 0.2), maxh=gh - 0.1, jit=1, lod=0)
        if i: s.spot((0, h + gh - 0.03, 0), (0, -1, 0), 3000, i * LK, 130, key=False)

@api
def taps(s, x, y, z, n=4):
    c = chrome(r=0.15); w = n * 0.14
    s.cyl(c, x, y, z, 0.04, 0.35, 12); s.rod(c, (x - w / 2, y + 0.35, z), (x + w / 2, y + 0.35, z), 0.04, 12)
    for i in range(n):
        px = x - w / 2 + 0.07 + i * 0.14; s.rod(c, (px, y + 0.35, z), (px, y + 0.33, z + 0.1), 0.012); s.rod(c, (px, y + 0.33, z + 0.1), (px, y + 0.28, z + 0.1), 0.01)
        s.cyl(plastic(s.R.choice(['#111111', '#8a1a1a', '#c8a040', '#e0e0e0'])), px, y + 0.36, z + 0.08, 0.012, 0.14, 8, r2=0.02)

@api
def tabletop(s, x, y, z, kind='bar', r=0.25, n=3):
    """Dress a table top."""
    sets = {'bar': ['pint', 'tumbler', 'bottle4', 'bottle5', 'ashtray', 'tumbler'], 'cafe': ['cup', 'cup', 'plate', 'teapot'], 'dinner': ['wineglass', 'plate', 'bottle0', 'wineglass'],
            'desk': ['mug', 'papers', 'bookstack', 'can'], 'food': ['ramen', 'cup', 'bottle4', 'can'], 'office': ['papers', 'mug', 'phone', 'bookstack']}
    s.scatter(sets.get(kind, kind) if isinstance(kind, str) else kind, x - r, z - r, x + r, z + r, n, y=y, sc=1.0, gap=0.1, avoid=False, lod=1)

@api
def side(s, d, near=None):
    """The longest shell wall on a side ('n','s','e','w'), or the one nearest a point."""
    f = {'n': S_, 's': N_, 'e': W_, 'w': E_}[d]
    ws = [w for w in s.walls if w.faces(f)]
    if near: return min(ws, key=lambda w: math.hypot(w.x - near[0], w.z - near[1]))
    return max(ws, key=lambda w: w.len)

@api
def at_wall(s, x, z):
    """Context on the nearest wall with local x=0 at the given point."""
    w, lx = s.wallat(x, z); px, pz = w.xz(lx, 0); return s.at(px, w.y, pz, w.ry)

@api
def around(s, x, z, n, r, name='chair', a0=0.0, jit=0.1, seat=False, **k):
    """Chairs around a table."""
    out = []
    for i in range(n):
        a = a0 + i * TAU / n + s.R.uniform(-jit, jit); cx, cz = x + math.sin(a) * r, z + math.cos(a) * r
        out.append(s.chair(cx, cz, a + PI + s.R.uniform(-jit, jit), name, seat=seat, **k))
    return out

@api
def hang(s, name, x, z, y=None, c=2800, i=4, **k):
    """A hanging scanned lamp with a light inside it."""
    y = y or s.h; pc = kit.get(name); sc = k.get('sc', 1)
    it = s.put(name, x, y, z, **k)
    if i: s.lamp(x, y - pc.size[1] * sc * 0.75, z, c, i, rad=0.15)
    return it

@api
def chandelier(s, name, x, z, y=None, c=2700, i=5, drop=0.0, **k):
    y = y or s.h; pc = kit.get(name); sc = k.get('sc', 1)
    if drop: s.rod(brass(), (x, y - drop, z), (x, y, z), 0.012)
    it = s.put(name, x, y - drop, z, **k)
    h = pc.size[1] * sc; r = pc.size[0] * sc * 0.4
    if i:
        for j in range(6):
            a = j * TAU / 6; s.ball(lampglow(lc(c), 10), x + math.cos(a) * r, y - drop - h * 0.6, z + math.sin(a) * r, 0.025, 6, sy=1.5)
        s.lamp(x, y - drop - h - 0.1, z, c, i, rad=r * 0.6)
    return it

@api
def floorcables(s, a, b, n=3, r=0.012, cols=('#151515', '#c08020', '#202838')):
    a, b = A(a), A(b)
    with s.mode(lod=1):
        for _ in range(n):
            pts = []
            for t in np.linspace(0, 1, 6):
                p = a + (b - a) * t; j = 0.25 * math.sin(t * PI)
                pts.append((p[0] + s.R.uniform(-j, j), r, p[2] + s.R.uniform(-j, j)))
            s.tube(rubber(s.R.choice(cols), 0.5), spline(pts, 5), r * s.R.uniform(0.7, 1.3), 5, caps=False)

@api
def mood(s, kind='room', **k):
    """Starting look for a family of places."""
    P = {
        'room': dict(look=dict(wear=0.5, grime=0.3, imp=0.6), fog=('#1a1410', 0.008, 0.5), vol=dict(d=0.012), grade=dict(bloom=0.07, contrast=1.05, vig=0.4)),
        'grimy': dict(look=dict(wear=0.8, grime=0.6, imp=0.8), fog=('#16120e', 0.01, 0.5), vol=dict(d=0.018), grade=dict(bloom=0.08, contrast=1.06, vig=0.45)),
        'clean': dict(look=dict(wear=0.2, grime=0.08, imp=0.4), fog=('#18181c', 0.005, 0.5), vol=dict(d=0.008), grade=dict(bloom=0.06, contrast=1.04, vig=0.35)),
        'tech': dict(look=dict(wear=0.6, grime=0.35, imp=0.7), fog=('#10161c', 0.01, 0.5), vol=dict(d=0.015), grade=dict(bloom=0.08, contrast=1.06, vig=0.42)),
        'night': dict(look=dict(wear=0.7, grime=0.5, imp=0.8, env='night'), fog=('#1c1e28', 0.012, 1.0), vol=dict(d=0.015, far=70), grade=dict(bloom=0.09, contrast=1.06, vig=0.4, streak=0.3)),
        'day': dict(look=dict(wear=0.4, grime=0.25, imp=0.5), fog=('#a0b0c0', 0.004, 0.8), vol=dict(d=0.006, far=80), grade=dict(bloom=0.05, contrast=1.04, vig=0.3)),
    }[kind]
    s.look(**P['look']); s.fog(*P['fog']); s.look(vol=dict(P['vol'])); s.grade(**P['grade'])
    for a, v in k.items():
        if a == 'fog': s.fog(*v)
        elif a == 'vol': s.meta['look']['vol'].update(v)
        elif a == 'grade': s.grade(**v)
        else: s.look(**{a: v})

@api
def espresso(s, x, y, z, ry=0):
    with s.at(x, y, z, ry):
        c = chrome(r=0.15); s.cb(c, 0, 0, 0, 0.75, 0.06, 0.5, 0.01); s.cb(enamel('#a01818'), 0, 0.06, -0.12, 0.75, 0.4, 0.26, 0.03, seg=2); s.cb(c, 0, 0.3, 0.08, 0.75, 0.16, 0.2, 0.02)
        for o in (-0.18, 0.18): s.cyl(c, o, 0.24, 0.1, 0.04, 0.06, 12); s.rod(plastic('#111111'), (o, 0.25, 0.12), (o + 0.05, 0.23, 0.28), 0.014)
        for i in range(5): s.cyl(ceramic(), -0.28 + i * 0.14, 0.46, -0.1, 0.04, 0.07, 10)

@api
def neonframe(s, x, y, w, h, c='#ff2020', z=0.04, e=4, i=0, t=0.025):
    P = [(x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z)]
    s.tube(lampglow(c, e) if i else glow(c, e), fillet(P, 0.06, 3), t / 2, 6, loop=True)
    if i: s.alight((x, y, z + 0.2), w, h, (0, 0, 1), c, i * LK / (w * h))

@api
def crates(s, x, z, n=4, kinds=('crate', 'box', 'pcrate2', 'cargo3')):
    """A loose pile of crates."""
    R = s.R
    for i in range(n):
        a = i * 2.4; d = 0.0 if i == 0 else 0.55 + 0.1 * i
        px, pz = x + math.cos(a) * d, z + math.sin(a) * d; k = R.choice(kinds)
        s.stack([k], px, pz, R.choice([1, 2, 2, 3]) if i < 3 else 1, R.uniform(0, 3))

@api
def wallrun(s, w, items, x0=None, x1=None, gap=(0.1, 0.6), **k):
    """Line the current wall with furniture, skipping claimed spans."""
    R = s.R
    for a, b in w.gaps(x0, x1):
        x = a + R.uniform(*gap)
        while True:
            nm = R.choice(items); pw = float(kit.get(nm).size[0]) * k.get('sc', 1)
            if x + pw > b - 0.05: break
            s.against(nm, x + pw / 2, **k); w.take(x + pw / 2, pw); x += pw + R.uniform(*gap)

@api
def hangart(s, w, names, n=3, y=1.7, h=0.8, **k):
    """Hang pictures in free spots on the current wall."""
    for i in range(n):
        nm = names[i % len(names)] if isinstance(names, (list, tuple)) else art.pick(names, s.R.randrange(99)); ww = h * art.aspect(nm)
        x = w.spot(ww + 0.3)
        if x is not None: s.pic(nm, x, y, h, **k)

@api
def cove(s, x0, z0, x1, z1, y, c=3000, i=4, inset=0.5, drop=0.25, mat=None):
    """Dropped ceiling border hiding a strip of light."""
    mat = M(mat) if mat else Mat('plaster', '#c8c4bc')
    for (a, b, c_, d) in ((x0, z0, x1, z0 + inset), (x0, z1 - inset, x1, z1), (x0, z0 + inset, x0 + inset, z1 - inset), (x1 - inset, z0 + inset, x1, z1 - inset)):
        s.box(mat, a, y - drop, b, c_, y, d, 0, skip='Y')
    P = [(x0 + inset, z0 + inset), (x1 - inset, z0 + inset), (x1 - inset, z1 - inset), (x0 + inset, z1 - inset)]
    per = 2 * (x1 - x0 + z1 - z0 - 4 * inset)
    for j in range(4):
        (ax, az), (bx, bz) = P[j], P[(j + 1) % 4]; L = math.hypot(bx - ax, bz - az)
        nx, nz = ((x0 + x1) / 2 - (ax + bx) / 2), ((z0 + z1) / 2 - (az + bz) / 2); l = math.hypot(nx, nz); nx, nz = nx / l, nz / l
        s.beam(lampglow(lc(c), 3), (ax + nx * 0.02, y - drop + 0.04, az + nz * 0.02), (bx + nx * 0.02, y - drop + 0.04, bz + nz * 0.02), 0.03, 0.03, 0)
        o = 0.3; s.strip((ax + nx * o, y - drop - 0.05, az + nz * o), (bx + nx * o, y - drop - 0.05, bz + nz * o), c, i * L / per * LK, d=(nx * 0.5, -0.3, nz * 0.5), soft=0.9, key=False, near=0.8)

@api
def lights(s, x0, z0, x1, z1, nx, nz, f):
    for i in range(nx):
        for j in range(nz): f(x0 + (i + 0.5) * (x1 - x0) / nx, z0 + (j + 0.5) * (z1 - z0) / nz)

@api
def roomprobe(s, a=None, h=None, pad=None):
    a = a or s.L['areas'][0]; p = getattr(s, 'pad', 0.3) if pad is None else pad; h = h or s.h
    s.probe((a[0] + a[2]) / 2, min(1.6, h / 2), (a[1] + a[3]) / 2, (a[0] - p, 0, a[1] - p, a[2] + p, h, a[3] + p))
