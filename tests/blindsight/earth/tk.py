# Everything an Earth set builder needs: the shared toolkit plus helpers for these places.
import math, random, contextlib
import numpy as np
from furn import *
from furn import api, LK, lc
from arch import Wall, winmat, edges, tiles, heightat, shelves, _spans
import bl, export, art2

SHOPS = ['coffee', 'pharmacy', 'boutique', 'grocery']
def facade(c='#ffc890', e=1.2, on=0.4, seed=0.0, room=0):
    return Mat('plain', c, e=e, mode='facade', x=on, y=room / 255, z=seed, uv='keep', cast=False)

@api
def tower(s, x, z, w, d, h, y=0.0, c='#ffc890', e=1.2, on=0.4, fl=4.0, cw=3.0, beacon=True, ry=0.0, roof=None, tiers=None, dress=False):
    """A distant block wrapped in the facade shader."""
    R = s.R; m = facade(c, e, on, R.random()); roof = roof or Mat('plain', '#15161a', e=1.0, mode='back')
    tiers = tiers or (R.choice([1, 1, 2, 3]) if h > 50 else 1)
    with s.at(x, y, z, ry):
        y0 = 0.0
        for t in range(tiers):
            th = h / tiers * (1.3 if t == 0 and tiers > 1 else 1.0 if tiers == 1 else 0.85); k = 1 - t * 0.22; ww, dd = w * k, d * k
            rows = max(1, round(th / fl))
            for (px, pz, fw, a) in ((0, dd / 2, ww, 0), (0, -dd / 2, ww, PI), (ww / 2, 0, dd, PI / 2), (-ww / 2, 0, dd, -PI / 2)):
                cols = max(1, round(fw / cw)); o = R.randrange(40); s.panel(m, px, y0 + th / 2, pz, fw, th, a, (o, o, o + cols, o + rows))
            s.floor(roof, -ww / 2, -dd / 2, ww / 2, dd / 2, y0 + th); y0 += th
            if dress:
                # plant rooms, fins and a lit crown break up the box
                Q = random.Random(int(x * 7 + z * 13 + t))
                if Q.random() < 0.6: s.box(roof, -ww * 0.25, y0, -dd * 0.2, ww * Q.uniform(0, 0.3), y0 + Q.uniform(3, 8), dd * 0.2, 0, skip='y')
                if Q.random() < 0.4: s.box(Mat('plain', c, e=e * 1.2, mode='emit', z=1.0), -ww / 2 - 0.3, y0 - 2, -dd / 2 - 0.3, ww / 2 + 0.3, y0 - 1, dd / 2 + 0.3, 0, skip='yY')
                if t == tiers - 1 and Q.random() < 0.5: s.cyl(roof, ww * 0.2, y0, 0, 0.8, Q.uniform(10, 30), 4, r2=0.2, caps='')
                if Q.random() < 0.5:
                    for sx in (-1, 1):
                        for sz in (-1, 1): s.cb(roof, sx * ww / 2, y0 - th, sz * dd / 2, 1.6, th + 1.5, 1.6, 0)
        if beacon and h > 30:
            s.box(Mat('plain', '#ff2010', e=8, mode='pulse', x=R.random() * 0.5, z=1.0), -0.6, y0, -0.6, 0.6, y0 + 1.2, 0.6, 0)

@api
def skyline(s, cx, cz, r0, r1, n, y=-5, h0=30, h1=140, a0=0.0, a1=TAU, cols=('#ffc890', '#ffd8b0', '#a8c8ff', '#ffe0c0'), w=(15, 35), **k):
    """Blocks scattered in a ring. Angles run from +x toward +z."""
    R = s.R
    for i in range(n):
        a = R.uniform(a0, a1); d = R.uniform(r0, r1); h = R.uniform(h0, h1) * (0.6 + d / r1 * 0.6)
        s.tower(cx + math.cos(a) * d, cz + math.sin(a) * d, R.uniform(*w), R.uniform(*w), h, y, R.choice(cols), ry=R.choice([0, 0, 0.3, 0.78]), fl=5, cw=3.5, **k)

@api
def shopfront(s, x, w, room=None, c='#ffd8b0', e=1.6, h=2.6, y0=0.35, frame=None, light=3.0, recess=0.25, door=True):
    """Glazed shopfront in an opening of the current wall."""
    R = s.R; room = room or R.choice(SHOPS); frame = frame or iron('#1e1e22')
    cells = max(1, round(w / 4.0))
    for j in range(cells):
        rm = room if j == 0 or cells < 2 else R.choice([room, R.choice(SHOPS)])
        s.panel(winmat(c, e, rm, 1.0, R.random()), x - w / 2 + (j + 0.5) * w / cells, h / 2, -recess, w / cells, h, 0, (j, 0, j + 1, 1))
    s.box(frame, x - w / 2, 0, -recess, x + w / 2, y0, -recess + 0.12, 0.01)
    s.rectframe(frame, x, h / 2, w - 0.12, h - 0.12, 0.06, 0.1, -recess, bottom=False)
    n = max(2, round(w / 1.4))
    for i in range(1, n): px = x - w / 2 + w * i / n; s.box(frame, px - 0.03, y0, -recess, px + 0.03, h, -recess + 0.08, 0)
    s.box(frame, x - w / 2, h - 0.5, -recess, x + w / 2, h - 0.45, -recess + 0.08, 0)
    if door: s.rod(chrome(r=0.2), (x - w / 2 + w / n - 0.15, 0.9, -recess + 0.12), (x - w / 2 + w / n - 0.15, 1.4, -recess + 0.12), 0.015)
    if light: s.alight((x, 1.5, 0.2), w * 0.9, 2.0, (0, 0, 1), c, light * LK / (w * 1.8), rng=14)

@api
def upper(s, w, y0, h, mat, style='grid', on=0.35, e=1.3, c='#ffc890', fl=3.2, frame=None, detail=True, depth=0.2):
    """Upper storeys of a frontage in the current frame, with recessed windows."""
    R = s.R; frame = frame or paint(R.choice(['#2a2a2c', '#8a8a88', '#4a4038', '#c8c4b8']), 0.5)
    n = max(1, int(w / (2.6 if style != 'ribbon' else 99))); bw = w / n; floors = max(0, int((h - y0) / fl))
    ww, wh = (w - 1.0, 1.3) if style == 'ribbon' else (min(1.5, bw - 0.9), 1.6) if style == 'grid' else (1.1, 2.1)
    hs = [(-w / 2 + (i + 0.5) * bw, y0 + j * fl + 0.9, ww, wh) for j in range(floors) for i in range(n)]
    with s.mode(lmk=0.5): s.wallface(mat, -w / 2, w / 2, y0, h, hs, depth if detail else 0)
    seed = R.random()
    for (cx, a, _, _) in hs:
        lit = R.random() < on; o = R.randrange(60); cells = max(1, round(ww / 2.2))
        cc = c if R.random() < 0.75 else R.choice(['#a8c8ff', '#c8d8ff', '#ffe0b0', '#ffb070'])
        s.panel(winmat(cc, e * R.uniform(0.6, 1.3), None, 1.0 if lit else 0.0, R.random()), cx, a + wh / 2, -depth + 0.02 if detail else 0.02, ww, wh, 0, (o, o, o + cells, o + 1))
        if detail:
            z = -depth + 0.03
            s.box(frame, cx - 0.025, a, z, cx + 0.025, a + wh, z + 0.05, 0, skip='z'); s.box(frame, cx - ww / 2, a + wh * 0.65, z, cx + ww / 2, a + wh * 0.65 + 0.04, z + 0.05, 0, skip='z')
            s.box(frame, cx - ww / 2 - 0.06, a - 0.07, -depth, cx + ww / 2 + 0.06, a, 0.1, 0, skip='z')
            t = R.random()
            if t < 0.08 and style == 'grid': s.put('acunit', cx + R.uniform(-0.2, 0.2), a - 0.45, 0, 0, lod=1, lit='p')
            
    return hs


@api
def terrain(s, mat, x0, z0, x1, z1, f, n=64, nz=None, col=None, lmk=1.0, lit='lm'):
    """Heightfield. f(x, z) -> y over arrays. col(x, y, z) -> rgb multipliers."""
    nz = nz or n; X, Z = np.meshgrid(np.linspace(x0, x1, n + 1), np.linspace(z1, z0, nz + 1)); Y = f(X, Z) + 0 * X
    m = grid(np.stack([X, Y, Z], -1), np.stack([X, -Z], -1))
    if col is not None: m.C = np.asarray(col(m.P[:, 0], m.P[:, 1], m.P[:, 2]))
    with s.mode(lmk=lmk): s.add(mat, m, lit=lit)
    return m

@api
def grass(s, x0, z0, x1, z1, n, kinds=('tuft', 'tuft', 'tuft2'), sc=(0.7, 1.4), f=None, ok=None, lod=1):
    R = s.R
    for _ in range(n):
        x, z = R.uniform(x0, x1), R.uniform(z0, z1)
        if ok and not ok(x, z): continue
        s.put(R.choice(kinds), x, (float(f(x, z)) if f else 0) - 0.03, z, R.uniform(0, 6), R.uniform(*sc), lod=lod, nocast=True)

@api
def boulder(s, x, z, r, y=0.0, mat='rock', sy=0.75, c='#a0a0a0'):
    m = displace(sphere(1, 20, 12), 0.28, 1.3, s.R.randrange(999), 4); m = m.xf(xf(x, y + r * sy * 0.3, z, s.R.uniform(0, 6), s=(r, r * sy, r * 0.85)))
    m.UV = m.UV * r; s.add(M(mat, c), m, lit='vl')

@api
def fence(s, a, b, h=2.6, mat='chainlink', gap=3.0):
    a, b = A((a[0], 0, a[1])), A((b[0], 0, b[1])); L = np.linalg.norm(b - a); k = steel('#6a6e72')
    s.add(M(mat), quad(a, b - a, (0, h, 0)))
    for i in range(int(L / gap) + 1): p = a + (b - a) * (i / max(1, int(L / gap))); s.cyl(k, p[0], 0, p[2], 0.04, h + 0.1, 6)
    s.rod(k, a + (0, h, 0), b + (0, h, 0), 0.025, 6)


def sideext(g, mat, prof, w, x=0.0, **k):
    """Extrude a side profile given in (z, y) across x."""
    return g.ext(mat, [(-a, b) for a, b in prof], w, x=x - w / 2, axis='x', **k)
def slope(g, mat, a, b, w, off=0.004, uv=(0, 0, 1, 1), x=0.0):
    d = norm(A((b[0] - a[0], b[1] - a[1]))); n = A((d[1], -d[0])) * off
    g.add(mat, quad((x - w / 2, a[1] + n[1], a[0] + n[0]), (w, 0, 0), (0, b[1] - a[1], b[0] - a[0]), uv=uv))
def two(g, mat, m, M_=None): g.add(mat, m, M_); g.add(mat, m.flip(), M_)
def far(c, e=1.0, fog=0.0):
    """Unlit distant matter."""
    return Mat('plain', c, e=e, mode='back', x=fog)
def centre(b): return ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0], b[3] - b[1]) if len(b) == 4 else (b[0], b[1], b[2] * 2, b[2] * 2)
def facing(x, z, tx, tz): return math.atan2(tx - x, tz - z)
@api
def drapes(s, x, ww, h, c='#6a5a50', tex='velvet', side=0.5):
    m = cloth(c, tex)
    for sx in (-1, 1): s.curtain(m, x + sx * (ww / 2 + side * 0.2), side, h - 0.15, 0.02, 0.14, depth=0.05)
    s.rod(brass(), (x - ww / 2 - side, h - 0.12, 0.14), (x + ww / 2 + side, h - 0.12, 0.14), 0.015)

# ------------------------------------------------------------------ furnishing
@api
def desk(s, x, z, ry=0.0, w=1.6, d=0.8, h=0.76, top=None, leg=None, kind='four'):
    """A table drawn in place. Returns its height."""
    top = M(top) if top else wood('#7a5434'); leg = M(leg) if leg else iron('#2a2c30')
    with s.at(x, 0, z, ry):
        s.cb(top, 0, h - 0.04, 0, w, 0.04, d, 0.01, seg=2)
        if kind == 'four':
            for sx in (-1, 1):
                for sz in (-1, 1): s.cb(leg, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), 0.05, h - 0.04, 0.05, 0.006)
            s.cb(leg, 0, h - 0.12, -d / 2 + 0.06, w - 0.12, 0.08, 0.02, 0)
        elif kind == 'slab':
            for sx in (-1, 1): s.cb(leg, sx * (w / 2 - 0.1), 0, 0, 0.06, h - 0.04, d - 0.1, 0.01)
            s.cb(leg, 0, h * 0.4, -d / 2 + 0.1, w - 0.2, h * 0.6 - 0.04, 0.03, 0.005)
        elif kind == 'solid':
            s.cb(leg, 0, 0, 0, w - 0.1, h - 0.04, d - 0.1, 0.01)
        elif kind == 'ped':
            s.cyl(leg, 0, 0, 0, 0.06, h - 0.04, 12); s.cyl(leg, 0, 0, 0, min(w, d) * 0.3, 0.03, 20, bev=0.01)
    return h
@api
def rtab(s, x, z, r=0.5, h=0.75, top=None, leg=None):
    top = M(top) if top else Mat('marble', mode='std'); leg = M(leg) if leg else brass()
    s.cyl(top, x, h - 0.04, z, r, 0.04, 32, bev=0.012); s.cyl(leg, x, 0, z, 0.04, h - 0.04, 12); s.cyl(leg, x, 0, z, r * 0.55, 0.03, 24, bev=0.01)
    return h

@api
def carpet(s, x, z, w, d, c='#6a645c', tex='carpet', edge=None):
    s.box(cloth(c, tex), x - w / 2, 0, z - d / 2, x + w / 2, 0.012, z + d / 2, 0.004, skip='y')
    if edge:
        for (a, b, c_, d_) in ((-w / 2, -d / 2, w / 2, -d / 2 + 0.08), (-w / 2, d / 2 - 0.08, w / 2, d / 2), (-w / 2, -d / 2, -w / 2 + 0.08, d / 2), (w / 2 - 0.08, -d / 2, w / 2, d / 2)):
            s.floor(cloth(edge, tex), x + a, z + b, x + c_, z + d_, 0.014)

# ------------------------------------------------------------------ outdoors

# ------------------------------------------------------------------ Earth helpers
@api
def room(s, floor, wall, ceil=None, **k):
    """Enclose the game's room. Its walls are 0.2 m thick, centred on the bounds."""
    k.setdefault('pad', -0.1)
    return s.shell(floor, wall, ceil or wall, **k)

@api
def vista(s, name, x, y, z, w, ry=0.0, e=1.0, c='#ffffff', curve=1.4, glowk=1.0):
    """A painted outlook far beyond the windows. The runtime draws it, so each look can have its own."""
    f = f'{OUT}/tex/{name}.webp'
    if not os.path.exists(f): save_img(surf.maps(art.img(name))['c'], f, 80)
    p = s.w(x, y, z)
    s.meta['data'].setdefault('vistas', []).append(dict(map=f'earth/tex/{name}.webp', p=r3(p), w=w, h=round(w / art.aspect(name), 2), ry=round(s.yaw() + ry, 4), e=e, c=r3(lin(c)), curve=curve, k=glowk))

@api
def shaft(s, a, b, r=1.0, c='#ffe0b0', k=0.06):
    s.extra('shaft', x=a[0], y=a[1], z=a[2], tx=b[0], ty=b[1], tz=b[2], r=r, color=int(c.lstrip('#'), 16), a=k)

@api
def halo(s, p, c='#ffb060', r=1.0, k=0.3):
    s.fx('halo', p=r3(s.w(p)), c=r3(lin(c)), r=r, i=k)

@api
def place(s, name, it, **k):
    """Stand a library piece where the game's layout puts an item."""
    if isinstance(it, str): it = s.item(it)
    return s.put(name, it['x'], it.get('y', 0), it['z'], it.get('ry', 0), **k)

@api
def fitput(s, name, x, z, ry, w, d=None, h=None, y=0.0, **k):
    """Place a piece scaled to a footprint."""
    pc = kit.get(name); f = w / pc.size[0]
    sc = (f, (h / pc.size[1]) if h else f, (d / pc.size[2]) if d else f)
    return s.put(name, x, y, z, ry, sc=tuple(float(v) for v in sc), **k)

@api
def ontop(s, it, name, fx=0.0, fz=0.0, ry=0.0, **k):
    p = s.surface(it, fx, fz); f = td(it.M, (0, 0, 1))
    with s.at(m=np.linalg.inv(s.M)): return s.put(name, p[0], p[1], p[2], math.atan2(f[0], f[2]) + ry, **k)

@api
def skirting_dirt(s, a=0.35, h=0.35):
    for w in s.walls:
        if getattr(w, 'skipped', False): continue
        with w:
            for x0, x1 in _spans(-w.half, w.half, getattr(w, 'holes', []), 0.05):
                n = max(1, round((x1 - x0) / 2.5)); L = (x1 - x0) / n
                for i in range(n): s.decal('edge', x0 + (i + 0.5) * L, h / 2, L, h, z=0.03, a=a)

@api
def throw(s, mat, w, d, at, cols, ry=0.0, seed=1, n=24):
    """A cloth dropped over colliders given in the current frame."""
    c = bl.cloth(w, d, at, cols, n=n, frames=40, ry=ry, jitter=0.05, seed=seed); two(s, mat, c); return c

def lampc(c, e=3.0): return Mat('plain', lc(c), e=e, mode='emit', z=0.75)     # scaled per look by data.lampK
def accent(e=3.0, k=1.0): return Mat('plain', (k, k, k), e=e, mode='emit', z=0.9)  # coloured per look by data.accent

@api
def shade_lamp(s, x, y, z, h=1.5, c=2700, i=2.5, base=None, r=0.2, e=1.6):
    """A standing or table lamp with a fabric shade."""
    b = base or metal('#2a2a2c', 0.4)
    s.lathe(b, x, y, z, [(0, 0), (r * 0.7, 0), (r * 0.7, 0.02), (0.02, 0.04), (0.012, 0.06), (0.012, h - 0.1)], 16)
    sh = r * 1.3; y0 = y + h - sh * 0.8
    s.lathe(Mat('fabric', lc(c), e=e, mode='emit', z=0.75), x, y0, z, [(r, 0), (r * 0.82, sh)], 24)
    s.lathe(lampc(c, e * 2), x, y0, z, [(r - 0.004, 0), (r * 0.82 - 0.004, sh)], 24, inside=True)
    s.torus(b, x, y0, z, r, 0.006, 24, 4); s.torus(b, x, y0 + sh, z, r * 0.82, 0.006, 24, 4)
    if i: s.lamp(x, y + h - sh * 0.3, z, c, i, rad=0.1)

@api
def can(s, x, y, z, c=3500, i=3, cone=80, r=0.05, **k):
    """Recessed downlight."""
    s.cyl(paint('#c8c8c4'), x, y - 0.008, z, r * 1.4, 0.008, 16); s.add(lampc(c, 8), disc(r, 16).flip(), T(x, y - 0.01, z))
    if i: s.spot((x, y - 0.05, z), (0, -1, 0), c, i * LK * 1.5, cone, cone * 0.4, **k)

@api
def talk(s, mark, frm=None, side=1, c=3200, e=2.5, dist=1.8, y=None):
    """A soft key on whoever speaks at `mark`, from one side of the listener at `frm`."""
    m = s.G['marks'][mark]; h = A((m['x'], y or ((m['seat'] + 0.75) if 'seat' in m else 1.6), m['z']))
    a = (math.atan2(frm[0] - h[0], frm[1] - h[2]) if frm else m['yaw']) + side * 0.8
    p = h + A((math.sin(a) * dist * 0.85, dist * 0.55, math.cos(a) * dist * 0.85))
    b = s.G['bounds']; p[0] = np.clip(p[0], b['x0'] + 0.3, b['x1'] - 0.3); p[2] = np.clip(p[2], b['z0'] + 0.3, b['z1'] - 0.3)
    if s.h: p[1] = min(p[1], s.h - 0.2)
    d = float(np.linalg.norm(p - h))
    s.spot_at(p, h - (0, 0.15, 0), c, e * d * d, 75, 22, rng=d + 1.6, rad=0.25, key=True, shadow=False, visible=False, volumetric=0, near=0.8, id='talk_' + mark)
    s.meta['data'].setdefault('talk', {})[mark] = r3(h, 2)
