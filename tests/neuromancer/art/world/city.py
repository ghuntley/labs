# Streets, frontages, skylines and terrain.
import math, random
import numpy as np
from furn import *
from furn import api, LK, lc
from arch import Wall, winmat

NEON = ['#ff3070', '#30c0ff', '#ffb020', '#40ff90', '#c060ff', '#ff5030', '#30ffd0', '#ff60c0']
SHOPS = ['electro', 'ramen', 'clinic', 'konbini', 'pachinko', 'pharmacy', 'boutique', 'coffee', 'sushi', 'bar', 'bookshop', 'sweets', 'deli', 'club', 'mahjong', 'pawn', 'flowers', 'lounge']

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
def arcology(s, x, z, k=1.0, y=-5, e=1.0, on=0.35):
    """Stepped corporate pyramid."""
    R = s.R
    with s.at(x, y, z, 0.4):
        yy = 0
        for i in range(8):
            w = (150 - i * 17) * k; h = 32 * k; m = facade('#ffd0a0' if i % 2 else '#a0c8ff', e, on, R.random())
            for j in range(4):
                a = j * PI / 2; s.panel(m, math.sin(a) * w / 2, yy + h / 2, math.cos(a) * w / 2, w, h, a, (i * 7, j * 5, i * 7 + round(w / 5), j * 5 + 6))
            s.box(Mat('plain', '#ff4020' if i % 3 == 0 else '#ffc080', e=e * 1.5, mode='emit', z=1.0), -w / 2 - 0.5, yy + h - 1.5 * k, -w / 2 - 0.5, w / 2 + 0.5, yy + h, w / 2 + 0.5, 0, skip='yY')
            s.floor(Mat('plain', '#15161a', e=1, mode='back'), -w / 2, -w / 2, w / 2, w / 2, yy + h); yy += h
        s.cyl(Mat('plain', '#202228', e=1, mode='back'), 0, yy, 0, 3 * k, 60 * k, 8, r2=0.5)
        s.ball(Mat('plain', '#ff2010', e=10, mode='pulse', x=0.2, z=1.0), 0, yy + 60 * k, 0, 3 * k, 8)

@api
def awning(s, x, y, w, d=1.2, drop=0.5, c='#802020', striped=False):
    m = Mat('awning', c, mode='cloth') if striped else cloth(c)
    q = quad((x - w / 2, y - drop, d), (w, 0, 0), (0, drop, -d)); s.add(m, q); s.add(m, q.flip())
    v = quad((x - w / 2, y - drop - 0.22, d), (w, 0, 0), (0, 0.22, 0)); s.add(m, v); s.add(m, v.flip())
    for sx in (-1, 1): s.rod(iron(), (x + sx * w / 2, y - drop - 0.3, 0), (x + sx * w / 2, y - drop, d), 0.015, 4)

@api
def noren(s, x, y, w, h, c='#1c2a4a', n=3, z=0.1):
    s.rod(wood('#6a4a30'), (x - w / 2 - 0.05, y, z), (x + w / 2 + 0.05, y, z), 0.015)
    pw = w / n; m = cloth(c)
    for i in range(n):
        d = drape(pw - 0.03, h, 2, 0.012, nx=8, ny=4, seed=i); T_ = T(x - w / 2 + (i + 0.5) * pw, y - h, z); s.add(m, d, T_); s.add(m, d.flip(), T_)

@api
def lantern(s, x, y, z, c='#ff5020', r=0.2, i=0.8, e=2.5, top=None):
    pr = [(r * (0.45 + 0.55 * math.sin(a)) + 0.005 * (j % 2), -r * 1.3 * math.cos(a)) for j, a in enumerate(np.linspace(0.1, PI - 0.1, 15))]
    s.lathe(lampglow(c, e), x, y, z, pr, 16)
    for sg in (-1, 1): s.cyl(paint('#111111'), x, y + sg * r * 1.3 - 0.03, z, r * 0.5, 0.06, 12)
    if top: s.rod(rubber(), (x, y + r * 1.3, z), (x, top, z), 0.005, 4)
    if i: s.lamp(x, y, z, c, i, rad=r, key=False)

@api
def stringlights(s, a, b, n=12, sag=0.4, c=2400, i=1.0, e=8):
    P = catenary(a, b, sag, n); s.tube(rubber(), P, 0.006, 4, caps=False); g = lampglow(lc(c), e)
    for p in P[1:-1]: s.ball(g, p[0], p[1] - 0.04, p[2], 0.025, 6)
    if i: s.strip(P[1] - (0, 0.1, 0), P[-2] - (0, 0.1, 0), c, i * LK, key=False)

@api
def shutter(s, x, w, h=2.8, z=0.0, c=None, tags=True):
    R = s.R; m = Mat('rshutter') if R.random() < 0.3 else Mat('shutter', c or R.choice(['#6a7078', '#7a5a50', '#5a6a60', '#808080']))
    s.quad(m, (x - w / 2, 0, z + 0.02), (w, 0, 0), (0, h, 0))
    s.box(iron('#3a3c40'), x - w / 2 - 0.05, h, z, x + w / 2 + 0.05, h + 0.3, z + 0.3, 0.01, skip='z')
    for sx in (-1, 1): s.box(iron('#3a3c40'), x + sx * w / 2 - 0.05, 0, z, x + sx * w / 2 + 0.05, h, z + 0.08, 0)
    if tags and R.random() < 0.6: s.decal(f'tag{R.randrange(8)}', x + R.uniform(-w / 5, w / 5), 1.3, min(w * 0.8, 2.6), z=z + 0.025, a=0.9)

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
        cc = c if R.random() < 0.75 else R.choice(['#a8c8ff', '#ff90c0', '#90ffc0', '#ffe0b0'])
        s.panel(winmat(cc, e * R.uniform(0.6, 1.3), None, 1.0 if lit else 0.0, R.random()), cx, a + wh / 2, -depth + 0.02 if detail else 0.02, ww, wh, 0, (o, o, o + cells, o + 1))
        if detail:
            z = -depth + 0.03
            s.box(frame, cx - 0.025, a, z, cx + 0.025, a + wh, z + 0.05, 0, skip='z'); s.box(frame, cx - ww / 2, a + wh * 0.65, z, cx + ww / 2, a + wh * 0.65 + 0.04, z + 0.05, 0, skip='z')
            s.box(frame, cx - ww / 2 - 0.06, a - 0.07, -depth, cx + ww / 2 + 0.06, a, 0.1, 0, skip='z')
            t = R.random()
            if t < 0.18 and style == 'grid': s.put('acunit', cx + R.uniform(-0.2, 0.2), a - 0.45, 0, 0, lod=1, lit='p')
            elif t < 0.3 and style == 'grid': s.decal('drip', cx, a - 0.8, ww, 1.5, a=0.5)
    return hs

@api
def front(s, x, z, ry, w, h, mat=None, kind='shop', room=None, c=None, lit=1.0, neon=None, nc='#ff3070', sign=None, awn=None, style=None, on=0.35, near=True, gh=3.6, D=8, ground=None, light=3.0, extra=None, nf=None):
    """One street frontage: a shop, shutter or door below and storeys of windows above."""
    R = s.R; mat = M(mat) if mat else Mat('concrete', '#707074'); c = c or R.choice(['#ffc890', '#c0e0ff', '#ffd0e0', '#ffe0b0', '#fff0e0'])
    style = style or R.choice(['grid', 'grid', 'ribbon', 'tall'])
    with s.at(x, 0, z, ry):
        # flanks and roof
        with s.mode(lmk=0.25):
            s.box(mat, -w / 2, 0, -D, w / 2, h, -0.3, 0, skip='yZz')
            s.box(mat.k(0.8), -w / 2, h, -0.3, w / 2, h + 0.5, 0.15, 0, skip='y')
        gm = M(ground) if ground else mat
        iw = w - 1.0; trim = iron('#26262a')
        if kind == 'shop':
            s.wallface(gm, -w / 2, w / 2, 0, gh, [(0, 0, iw, 2.8)], 0.3); s.shopfront(0, iw, room, c, 1.7 * max(lit, 0.5), 2.8, light=light * lit if near else 0)
        elif kind == 'door':
            s.wallface(gm, -w / 2, w / 2, 0, gh, [(0, 0, 1.6, 2.5)], 0.5)
            s.panel(winmat(c, 1.5 * max(lit, 0.5), room or 'lounge', 1.0, R.random()), 0, 1.25, -0.48, 1.6, 2.5)
            s.rectframe(trim, 0, 1.25, 1.48, 2.44, 0.06, 0.08, -0.48, bottom=False); s.box(trim, -0.03, 0, -0.48, 0.03, 2.5, -0.4, 0)
            s.box(trim, -1.2, 2.6, 0, 1.2, 2.72, 0.9, 0.01); s.ceil(lampglow(c, 5), -0.5, 0.3, 0.5, 0.6, 2.595)
            if near and lit: s.lamp(0, 2.3, 0.6, c, light * 0.7 * lit, r=6)
            if near:
                for sx in (-1, 1):
                    if w > 4.5: s.poster(f'poster{R.randrange(12)}', sx * (w / 4 + 0.4), 1.6, 1.1)
        elif kind == 'shutter':
            s.wallface(gm, -w / 2, w / 2, 0, gh, [(0, 0, iw, 2.8)], 0.15); s.shutter(0, iw, 2.8, -0.15)
        else:
            s.wallface(gm, -w / 2, w / 2, 0, gh)
        s.box(trim, -w / 2, gh - 0.1, 0, w / 2, gh + 0.12, 0.2, 0.01, skip='z')
        if neon: s.neon(neon, nc, 0, gh + 0.55, 0.75, z=0.05, i=3.5 * lit if near else 0, maxw=w - 0.6, f=nf, r=9)
        elif sign: s.sign(sign[0], 0, gh - 0.38, 0.7, z=0.0, fg=sign[1], bg=sign[2], e=1.3, maxw=w - 0.5, d=0.12, i=1.5 * lit if near else 0, f=sign[3] if len(sign) > 3 else None)
        if awn: s.awning(0, 2.95, iw, 1.1, 0.45, awn, R.random() < 0.5)
        y0 = gh + (1.0 if neon else 0.1)
        if neon: s.wallface(mat, -w / 2, w / 2, gh, y0)
        s.upper(w, y0, h, mat, style, on, 1.3, detail=near)
        if near:
            px = -w / 2 + 0.2; s.cyl(iron('#4a4c50'), px, 0, 0.1, 0.05, h, 8, caps='')
            if R.random() < 0.5: s.put('powerbox', w / 2 - 0.25, 1.6, 0, 0, 0.8, lod=1)
            if R.random() < 0.4 and h > 9:  # balcony rails
                for yy in np.arange(y0 + 0.9, min(h - 2, y0 + 10), 3.2):
                    s.box(Mat('concrete', '#606064'), -w / 2 + 0.4, yy - 0.9, 0, w / 2 - 0.4, yy - 0.78, 0.8, 0, skip='z')
                    s.quad(Mat('bars', '#303034'), (-w / 2 + 0.4, yy - 0.78, 0.78), (w - 0.8, 0, 0), (0, 1.0, 0)); s.box(iron(), -w / 2 + 0.4, yy + 0.2, 0.76, w / 2 - 0.4, yy + 0.25, 0.81, 0)
            s.decal(R.choice(['leak', 'leak2', 'soot']), R.uniform(-w / 4, w / 4), h - 1.0, min(w, 4), 2, a=0.6)
        if extra: extra(s)

def lots(R, z0, z1, marks=(), wmin=5, wmax=8, mw=7.0):
    """Split a run of street (z0 > z1) into frontages, centring one on each mark. -> [(cz, w, mark|None)]"""
    out = []; z = z0
    def fill(a, b):
        L = a - b
        if L < 0.5: return
        n = max(1, round(L / ((wmin + wmax) / 2))); ws = np.array([R.uniform(wmin, wmax) for _ in range(n)]); ws *= L / ws.sum(); c = a
        for w in ws: out.append((c - w / 2, float(w), None)); c -= w
    for m in sorted(marks, key=lambda m: -(m[0] if isinstance(m, (tuple, list)) else m)):
        mz, ww = (m[0], m[1]) if isinstance(m, (tuple, list)) else (m, mw)
        fill(z, mz + ww / 2); out.append((mz, ww, m)); z = mz - ww / 2
    fill(z, z1); return out

@api
def trash(s, x, z, n=3):
    for i in range(n): s.put('bag', x + s.R.uniform(-0.4, 0.4), 0, z + s.R.uniform(-0.5, 0.5), s.R.uniform(0, 6), s.R.uniform(0.8, 1.2), lod=1 if i else 0)

@api
def street(s, hw, z0, z1, road='asphalt2', walk='pavement', kerb=0.6, wet=True, c='#c0c0c8'):
    """Road along z with pavements."""
    md = 'wet' if wet else 'std'
    s.floor(Mat(road, c, mode=md), -hw - 1, z1, hw + 1, z0)
    if kerb:
        for sx in (-1, 1):
            a, b = sorted((sx * (hw - kerb), sx * (hw + 1)))
            s.box(Mat(walk, '#a0a0a4', mode=md), a, 0, z1, b, 0.1, z0, 0, skip='y')
            s.lift(a, z1, b, z0, 0.1)

# ------------------------------------------------------------------ terrain
@api
def terrain(s, mat, x0, z0, x1, z1, f, n=64, nz=None, col=None, lmk=1.0, lit='lm'):
    """Heightfield. f(x, z) -> y over arrays. col(x, y, z) -> rgb multipliers."""
    nz = nz or n; X, Z = np.meshgrid(np.linspace(x0, x1, n + 1), np.linspace(z1, z0, nz + 1)); Y = f(X, Z) + 0 * X
    m = grid(np.stack([X, Y, Z], -1), np.stack([X, -Z], -1))
    if col is not None: m.C = np.asarray(col(m.P[:, 0], m.P[:, 1], m.P[:, 2]))
    with s.mode(lmk=lmk): s.add(mat, m, lit=lit)
    return m

@api
def groundmap(s, f, x0, z0, x1, z1, c=1.0):
    nx, nz = int((x1 - x0) / c) + 1, int((z1 - z0) / c) + 1; X, Z = np.meshgrid(x0 + np.arange(nx) * c, z0 + np.arange(nz) * c)
    s['ground'] = dict(x0=x0, z0=z0, c=c, nx=nx, nz=nz, h=[round(float(v), 2) for v in (f(X, Z) + 0 * X).ravel()])

@api
def sea(s, x0, z0, x1, z1, y=0.0, c='#0a1a20', wave=0.3, scale=1.0, foam=0.0, e=0.0):
    """A sheet of water."""
    s.add(water(c, wave, scale, foam, e), quad((x0, y, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1), 8, 8), lit='vl')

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

@api
def weather(s, kind='rain', n=1500, c='#8090b0', box=24): s.fx('weather', kind=kind, n=n, c=c, box=box)
@api
def shaft(s, p, c='#ffffff', r=1.5, h=5, i=0.12, to=None, **k):
    if to is not None: k['to'] = [round(float(v), 2) for v in s.w(to)]
    s.fx('shaft', p=p, c=c, r=r, h=h, i=i, **k)
@api
def halo(s, p, c='#ffb060', sz=1.5, i=0.6, **k): s.fx('halo', p=p, c=c, s=sz, i=i, **k)
@api
def holo(s, shape, p, c='#40c0ff', sz=1.0, i=1.2, **k): s.fx('holo', shape=shape, p=p, c=c, s=sz, i=i, **k)
@api
def skyfx(s, kind, **k): s.look(sky=dict(kind=kind, **k))

# A shared handful of skies, so that sets reuse the same backdrops.
SKIES = {
    'clear': ('kloofendal_48d_partly_cloudy_puresky', {}),
    'fair': ('kloofendal_38d_partly_cloudy_puresky', {}),
    'overcast': ('kloofendal_overcast_puresky', dict(sun=False)),
    'grey': ('overcast_soil_puresky', dict(sun=False)),
    'mist': ('kloofendal_misty_morning_puresky', {}),
    'dawn': ('qwantani_dawn_puresky', {}),
    'dusk': ('qwantani_dusk_2_puresky', {}),
    'sunset': ('industrial_sunset_puresky', {}),
    'dusk2': ('belfast_sunset_puresky', {}),
    'night': ('kloppenheim_02_puresky', dict(sun=False)),
    'clouds': ('kloppenheim_06_puresky', {}),
    'golden': ('qwantani_late_afternoon_puresky', {}),
    'heavy': ('wasteland_clouds_puresky', {}),
}
@api
def hdri(s, name, i=1.0, **k):
    """Light the set with one of the shared HDR skies."""
    src, o = SKIES[name]; o = dict(o); o.update(k)
    if o.get('show', True): o.setdefault('share', name)
    s.sky(src, i, **o)
