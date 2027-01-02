# Building blocks for the Chiba sets.
import math, random, contextlib
import numpy as np
from tk import *
from tk import api, LK, lc, lots, facade, NEON, SHOPS, Wall, winmat, edges, tiles, heightat, shelves
import chibaart as ca
import lib_chiba


@contextlib.contextmanager
def own():
    """File any sign made inside this block under a ch_ name."""
    keep = art._cached; art._cached = lambda name, build: keep('ch_' + name, build)
    try: yield
    finally: art._cached = keep


def hx(c): return c if isinstance(c, str) else '#%02x%02x%02x' % tuple(int(v * 255) for v in lc(c))
def addm(name, c, e): return art.M(name, hx(c), e=e, mode='add', z=1.0)
def litm(name, e=1.2, c='#ffffff'): return art.lit(name, e, c, z=1.0)


@api
def cneon(s, *a, **k):
    with own(): return s.neon(*a, **k)
@api
def csign(s, *a, **k):
    with own(): return s.sign(*a, **k)
@api
def cblade(s, *a, **k):
    with own(): return s.blade(*a, **k)
@api
def cstencil(s, *a, **k):
    with own(): return s.stencil(*a, **k)


# ------------------------------------------------------------------ air and light
@api
def smoke(s, x, y, z, w=4, h=1.2, c='#ffb070', e=0.08, ry=0.0, n=2):
    """A stratum of lit smoke on crossed cards."""
    with s.mode(lod=max(s.lod, 1)):
        for i in range(n): s.panel(addm('ch_smoke', c, e), x, y, z, w, h, ry + i * PI / n)
@api
def plume(s, x, y, z, h=2.5, c='#c0c8d0', e=0.12, live=True):
    if live: s.steam(x, y, z)
    with s.mode(lod=max(s.lod, 1)):
        for i in range(2): s.panel(addm('ch_plume', c, e), x, y + h / 2, z, h / 2, h, 0.6 + i * PI / 2)
@api
def halo_(s, x, y, z, r=0.6, c='#ffb060', e=0.3):
    """Soft glow on the current wall."""
    s.panel(addm('ch_glow', c, e), x, y, z, r * 2, r * 2)
@api
def spill(s, x, y, w, h, c='#ffb060', e=0.3, z=0.01, up=False):
    """Glow washing down (or up) the current wall from y."""
    s.panel(addm('ch_spill', c, e), x, y + (h / 2 if up else -h / 2), z, w, h, 0, (0, 1, 1, 0) if up else (0, 0, 1, 1))
@api
def sidekey(s, mark, c=3000, i=3, side=1, dist=1.8, up=1.0, fwd=0.6, cone=45, y=1.5, **k):
    """A shaped key on whoever stands at a mark, from one side."""
    x, z, ry = s.mk(mark) if isinstance(mark, str) else mark
    f = A((math.sin(ry), 0, math.cos(ry))); r = A((f[2], 0, -f[0]))
    t = A((x, y, z)); d = norm(f * fwd + r * side); p = t + d * dist + (0, up, 0)
    k.setdefault('key', True); k.setdefault('vol', 0.3)
    return s.key(p, t, c, i, cone, **k)
@api
def hanglamp(s, x, y, z, c=2500, i=3.5, cone=75, shaft=0.0, tint=None, sc=1.0, **k):
    s.put('ch_pendant', x, y, z, 0, sc, tint=tint, nocast=True, lit='p')
    k.setdefault('vol', 1.6)
    s.spot((x, y - 0.1, z), (0, -1, 0), c, i * LK * 1.6, cone, cone * 0.45, rad=0.06, **k)
    if shaft: s.shaft((x, y - 0.05, z), hx(c), (y - 0.7) * math.tan(math.radians(cone / 2)) * 0.8, y - 0.7, shaft, top=0.2)


# ------------------------------------------------------------------ signs
@api
def tallsign(s, i, x, y, h=2.4, out=0.25, e=1.3, light=0, c=None):
    """Two-sided light box standing out from the current wall."""
    w = h / 4; fr = iron('#1c1c20'); zc = out + w / 2
    s.box(fr, x - 0.07, y - h / 2 - 0.03, out - 0.03, x + 0.07, y + h / 2 + 0.03, out + w + 0.03, 0)
    for o in (-0.35, 0.35): s.box(fr, x - 0.02, y + o * h - 0.02, 0, x + 0.02, y + o * h + 0.02, out, 0)
    m = litm('ch_tall', e)
    s.panel(m, x + 0.074, y, zc, w, h, E_, ca.talluv(i)); s.panel(m, x - 0.074, y, zc, w, h, W_, ca.talluv(i))
    if light:
        t, fg, bg = ca.TALL[i % 8]; s.strip((x, y - h * 0.4, zc + w * 0.6), (x, y + h * 0.4, zc + w * 0.6), c or (bg if sum(hexc(bg)) > 0.6 else fg), light * LK, 12, rad=0.3, key=False)
@api
def widesign(s, i, x, y, w=2.4, z=0.0, e=1.2, light=0, d=0.1):
    h = w / 4; s.box(iron('#1c1c20'), x - w / 2 - 0.03, y - h / 2 - 0.03, z, x + w / 2 + 0.03, y + h / 2 + 0.03, z + d, 0, skip='z')
    s.panel(litm('ch_wide', e) if e else art.M('ch_wide'), x, y, z + d + 0.005, w, h, 0, ca.wideuv(i))
    if light:
        bg = ca.WIDE[i % 8][3]; s.alight((x, y, z + d + 0.15), w, h, (0, 0, 1), bg if sum(hexc(bg)) > 0.6 else '#ffd0a0', light * LK / (w * h), rng=10, key=False)
@api
def glyph(s, i, x, y, sz=1.0, z=0.0, e=2.5, light=0, plate=True, both=False):
    """A small neon emblem from the shared atlas."""
    t, c = ca.NEONS[i % 16]
    if plate: s.box(paint('#0c0c10', 0.5), x - sz / 2, y - sz / 2, z, x + sz / 2, y + sz / 2, z + 0.04, 0, skip='' if both else 'z')
    s.panel(addm('ch_neons', '#ffffff', e), x, y, z + 0.05, sz, sz, 0, ca.neonuv(i))
    if both: s.panel(addm('ch_neons', '#ffffff', e), x, y, z - 0.01, sz, sz, PI, ca.neonuv(i))
    if light: s.point((x, y, z + 0.5), c, light * LK, 9, 0.25, near=0.5, key=False)
@api
def outglyph(s, i, x, y, sz=1.0, out=0.3, **k):
    s.box(iron(), x - 0.02, y + sz / 2, 0, x + 0.02, y + sz / 2 + 0.04, out + sz, 0)
    with s.at(x, 0, out + sz / 2, E_): s.glyph(i, 0, y, sz, -0.02, both=True, **k)
@api
def curtainjp(s, i, x, y, w, h=0.6, z=0.1, n=4, e=0.0):
    """Printed noren."""
    s.rod(wood('#6a4a30'), (x - w / 2 - 0.05, y, z), (x + w / 2 + 0.05, y, z), 0.015, 5)
    u0, v0, u1, v1 = ca.norenuv(i); m = art.M('ch_noren', mode='cloth', e=e) if e else art.M('ch_noren', mode='cloth')
    reps = max(1, round(w / (h * 4))); n = reps * 4; pw = w / n
    for j in range(n):
        f = (j % 4) / 4
        q = quad((x - w / 2 + j * pw + 0.01, y - h, z), (pw - 0.02, 0, 0), (0, h, 0), 2, 2, uv=(u0 + (u1 - u0) * f, v0, u0 + (u1 - u0) * (f + 0.25), v1))
        t = (y - q.P[:, 1]) / h; q.P[:, 2] += (0.03 * np.sin(q.P[:, 0] * 9 + j) + 0.03) * t; q = resmooth(q); two(s, m, q)
@api
def chochin(s, i, x, y, z, sc=1.0, top=None, light=0, **k):
    s.put(f'ch_lantern{i % 4}', x, y, z, s.R.uniform(0, 6), sc, nocast=True, **k)
    if top: s.rod(rubber(), (x, y + 0.3 * sc, z), (x, top, z), 0.006, 3, caps=False)
    if light: s.lamp(x, y, z, ['#ff6030', '#ffb060', '#ff4020', '#ffd0a0'][i % 4], light, r=5, rad=0.2, key=False)
@api
def lanternrow(s, a, b, n=6, sag=0.4, kinds=(0, 2), sc=0.8, light=0, c='#ff7040'):
    P = catenary(a, b, sag, n + 1); s.tube(rubber(), P, 0.01, 3, caps=False)
    for j, p in enumerate(P[1:-1]): s.chochin(kinds[j % len(kinds)], p[0], p[1] - 0.3 * sc, p[2], sc)
    if light: s.strip(P[1] - (0, 0.6, 0), P[-2] - (0, 0.6, 0), c, light * LK, 12, rad=0.4, key=False)


# ------------------------------------------------------------------ dressing
@api
def bunting(s, a, b, n=14, sag=0.3, sz=0.22):
    P = catenary(a, b, sag, n); s.tube(rubber('#403830'), P, 0.005, 3, caps=False); m = art.M('ch_flags', mode='cloth')
    with s.mode(lod=1):
        for j in range(n):
            p, q = P[j], P[j + 1]; mid = (p + q) / 2; d = norm(q - p) * sz / 2; u0, v0, u1, v1 = art.sub(j * 3, 4, 2, 0.02)
            V = [mid - d, mid + d, mid + (0, -sz * 1.3, 0)]; N = norm(np.cross(d, (0, -1, 0)))
            two(s, m, Mesh(V, [N] * 3, [(u0, v1), (u1, v1), ((u0 + u1) / 2, v0)], [(0, 1, 2)]))
@api
def collage(s, x, y, w, h, name='ch_barwall', z=0.0, frame=None, crop=None):
    """A patch of a busy picture on the current wall."""
    R = s.R
    if crop is None:
        k = min(1.0, max(w, h) / 2.2); cw, chh = (k, k * h / w) if w >= h else (k * w / h, k); u, v = R.uniform(0, 1 - cw), R.uniform(0, 1 - chh); crop = (u, v, u + cw, v + chh)
    if frame: s.rectframe(frame, x, y, w, h, 0.04, 0.03, z)
    s.panel(art.M(name), x, y, z + 0.008, w, h, 0, crop)
@api
def snaps(s, x, y, w, h, n=8, z=0.0):
    """Framed snapshots clustered on a wall."""
    R = s.R; cols = max(1, round(math.sqrt(n * w / h))); rows = max(1, math.ceil(n / cols)); cw, chh = w / cols, h / rows
    for i in range(n):
        cx = x - w / 2 + (i % cols + 0.5) * cw + R.uniform(-0.1, 0.1) * cw; cy = y - h / 2 + (i // cols + 0.5) * chh + R.uniform(-0.1, 0.1) * chh
        f = R.uniform(0.6, 0.85); pw, ph = cw * f, chh * f * R.uniform(0.8, 1)
        with s.at(cx, cy, z, rz=R.uniform(-0.05, 0.05)):
            s.box(R.choice([wood('#2a1a10'), paint('#151515'), brass('#8a6a30', 0.4)]), -pw / 2 - 0.02, -ph / 2 - 0.02, 0, pw / 2 + 0.02, ph / 2 + 0.02, 0.02, 0, skip='z')
            s.panel(art.M('ch_photos'), 0, 0, 0.023, pw, ph, 0, art.sub(R.randrange(8), 4, 2))
@api
def footgrime(s, x0, x1, h=0.6, a=0.7, z=0.0):
    n = max(1, round((x1 - x0) / (h * 4))); w = (x1 - x0) / n
    for i in range(n): s.decal('ch_grime', x0 + (i + 0.5) * w, h / 2, w * 1.15, h, z, a)
@api
def debris(s, x, z, w=1.5, a=0.9, y=0.0):
    s.fdecal('ch_debris', x, z, w, w, y + 0.004, s.R.uniform(0, 6), a)
@api
def lattice(s, mat, x0, x1, y0, y1, z=0.0, step=0.12, t=0.025, d=0.04, cross=0):
    """Vertical slats (koshi)."""
    n = max(1, int((x1 - x0) / step)); ms = []
    for i in range(n + 1): ms.append(rbox(t, y1 - y0, d, skip='yY').xf(T(x0 + i * (x1 - x0) / n, (y0 + y1) / 2, z)))
    for j in range(cross + 2): ms.append(rbox(x1 - x0, t * 1.4, d * 1.2).xf(T((x0 + x1) / 2, y0 + j * (y1 - y0) / (cross + 1), z)))
    s.add(mat, join(ms))
@api
def slats(s, mat, x0, x1, z0, z1, y, step=0.3, t=0.05, h=0.12):
    """Ceiling battens running along z."""
    n = max(1, int((x1 - x0) / step)); s.add(mat, join([rbox(t, h, z1 - z0, skip='Y').xf(T(x0 + (i + 0.5) * (x1 - x0) / n, y - h / 2, (z0 + z1) / 2)) for i in range(n)]))
@api
def eave(s, x, y, w, d=1.0, drop=0.4, mat=None, under=None):
    """A pitched canopy projecting from the current wall."""
    mat = mat or Mat('roof', '#707078'); under = under or wood('#2e2018')
    sideext(s, mat, [(0, y), (d, y - drop), (d, y - drop + 0.06), (0, y + 0.08)], w, x)
    s.add(under, quad((x - w / 2, y - 0.005, 0), (w, 0, 0), (0, -drop, d)))
    s.box(under, x - w / 2, y - drop - 0.08, d - 0.05, x + w / 2, y - drop + 0.02, d + 0.02, 0)
    for sx in (-1, 1): s.beam(under, (x + sx * (w / 2 - 0.1), y - drop - 0.6, 0), (x + sx * (w / 2 - 0.1), y - drop * 0.8 - 0.02, d * 0.8), 0.05, 0.05, 0)
@api
def tarp(s, a, b, c, d, mat, sag=0.2, n=6):
    """Cloth stretched between four corners."""
    a, b, c, d = A(a), A(b), A(c), A(d); u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, n + 1))
    P = (a * (1 - u[..., None]) + b * u[..., None]) * (1 - v[..., None]) + (d * (1 - u[..., None]) + c * u[..., None]) * v[..., None]
    P[..., 1] -= sag * np.sin(u * PI) * np.sin(v * PI) + 0.02 * np.sin(u * 20 + v * 7)
    two(s, mat, grid(P))
@api
def bundle(s, a, b, n=6, sag=0.6, r=0.014):
    """A heavy loom of cables."""
    R = s.R; ms = []
    for i in range(n):
        j = lambda: np.array([R.uniform(-0.2, 0.2), R.uniform(-0.2, 0.2), R.uniform(-0.2, 0.2)])
        ms.append(tube(catenary(A(a) + j(), A(b) + j(), sag * R.uniform(0.8, 1.25), 10), r * R.uniform(0.6, 1.8), 4, caps=False))
    s.add(rubber('#141416', 0.5), join(ms))
@api
def conduit(s, pts, r=0.02, mat=None):
    s.pipe(mat or steel('#707478'), pts, r, 0.08, 6)
@api
def floormat(s, x0, z0, x1, z1, mat=None, y=0.0):
    s.box(mat or Mat('rtile', '#808080'), x0, y, z0, x1, y + 0.015, z1, 0.005, skip='y')
@api
def alcove(s, x, w, h, d, wall, floor=None, ceil=None, y0=0.0):
    """The inside of a recess behind an opening in the current wall."""
    wall = M(wall); a, b = x - w / 2, x + w / 2
    s.wallq(wall, a, -d, b, -d, y0, y0 + h); s.wallq(wall, a, 0, a, -d, y0, y0 + h); s.wallq(wall, b, -d, b, 0, y0, y0 + h)
    s.floor(M(floor) if floor else wall, a, -d, b, 0, y0); s.ceil(M(ceil) if ceil else wall, a, -d, b, 0, y0 + h)


# ------------------------------------------------------------------ Ninsei frontages
GOODS = {'food': ('ch_food', '#ffb070'), 'stars': ('ch_stars', '#ffd0c0'), 'carp': ('ch_carp', '#50a0ff'), 'cages': ('ch_cages', '#ffb060'),
         'softs': ('softs', '#c080ff'), 'elec': ('junkwall', '#a0c8ff'), 'meds': ('labgear', '#80ffd0'), 'books': ('books', '#ffc080'), 'mags': ('mags', '#ffe0c0'), 'bar': ('ch_backbar', '#ff9848')}


def goods(s, kind, x, y, z, w, h, e=0.35):
    name = GOODS[kind][0]; n = max(1, round(w / (h * art.aspect(name)))); pw = w / n
    for i in range(n):
        uv = (0, 0, 1, 1) if (i + int(x * 7)) % 2 else (1, 0, 0, 1)
        s.panel(art.M(name, e=e), x - w / 2 + (i + 0.5) * pw, y, z, pw, h, 0, uv)


@api
def openshop(s, x, w, kind, lit=1.0, d=2.2, h=2.8, light=5.0, wall=None, crowd=None, R=None):
    """A shop standing open to the street, with real depth behind the frontage."""
    R = R or s.R; c = GOODS[kind][1]; wall = wall or Mat('concrete', '#8a8078'); fr = iron('#1e1e22')
    s.alcove(x, w, h, d, wall, Mat('concrete', '#4a4a4a'), paint('#2a2624', 0.8), 0.0)
    s.box(Mat('concrete', '#55555a'), x - w / 2, 0, -d, x + w / 2, 0.1, 0, 0, skip='y')
    goods(s, kind, x, 1.55, -d + 0.02, w - 0.1, 2.3, 0.45)
    for sx in (-1, 1):
        with s.at(x + sx * (w / 2 - 0.02), 0, -d / 2 - 0.2, -sx * PI / 2): goods(s, kind, 0, 1.6, 0, d - 0.7, 1.8, 0.2)
    # counter and the things on it
    cw = w * R.uniform(0.55, 0.8); cx = x + R.uniform(-1, 1) * (w - cw) / 2 * 0.8; cz = -d + 1.25
    top = wood('#8a6440') if kind in ('food', 'cages', 'bar', 'books') else steel('#8a8e94', 0.35)
    s.cb(wood('#3a281c') if kind != 'meds' else enamel('#b8c0c0'), cx, 0.1, cz, cw, 0.85, 0.5, 0.01); s.cb(top, cx, 0.95, cz, cw + 0.08, 0.05, 0.62, 0.01)
    s.beam(lampglow(c, 2.5), (cx - cw / 2, 0.93, cz + 0.3), (cx + cw / 2, 0.93, cz + 0.3), 0.02, 0.02, 0)
    if kind == 'food':
        for i in range(3): s.cyl(steel('#b0b0b0', 0.3), cx - cw / 2 + 0.3 + i * 0.42, 1.0, cz - 0.05, 0.17, R.uniform(0.2, 0.4), 12, caps='t')
        for i in range(4): s.cyl(ceramic('#d8d0c0'), cx + cw / 2 - 0.3, 1.0 + i * 0.05, cz + 0.1, 0.09, 0.05, 10, r2=0.11, caps='t')
        for i in range(int(cw / 0.7)): s.cyl(iron(), cx - cw / 2 + 0.35 + i * 0.7, 0.1, cz + 0.65, 0.025, 0.62, 5, caps='')
        for i in range(int(cw / 0.7)): s.cyl(plastic('#7a1c1c'), cx - cw / 2 + 0.35 + i * 0.7, 0.7, cz + 0.65, 0.17, 0.07, 12)
        s.steam(cx - cw / 2 + 0.5, 1.4, cz)
    elif kind == 'cages':
        for i in range(int(w / 0.45)): s.put('ch_cage', x - w / 2 + 0.3 + i * 0.45, h - R.uniform(0, 0.5), -0.4 - R.uniform(0, 0.5), i, 1.3, lod=1)
    elif kind in ('elec', 'softs'):
        for i in range(int(cw / 0.5)): s.put(R.choice(['crt1', 'crt2', 'gear1', 'gear2']), cx - cw / 2 + 0.3 + i * 0.5, 1.0, cz, R.uniform(-0.3, 0.3), 0.8, light=0.5 * lit, lod=1)
    elif kind == 'stars':
        s.cb(cloth('#8a1010', 'fabric'), cx, 1.0, cz, cw - 0.2, 0.03, 0.45, 0)
        for i in range(8): s.put('shuriken', cx - cw / 2 + 0.3 + (i % 8) * (cw - 0.6) / 7, 1.04, cz + (0.1 if i % 2 else -0.1), i, 1.0, rx=-PI / 2, lod=1)
    elif kind == 'carp':
        for i in range(max(1, int(cw / 1.7))): s.put('ch_fishtank', cx - cw / 2 + 0.85 + i * 1.7, 1.0, cz, 0, 0.8, light=0.5 * lit)
    elif kind == 'bar':
        for i in range(int(cw / 1.1)): s.put(f'bottlerow{i % 3}', cx - cw / 2 + 0.55 + i * 1.1, 1.0, cz - 0.1, 0, 1, lod=1, lit='p')
    elif kind == 'books':
        for i in range(int(cw / 0.5)): s.put(f'books{i % 3}', cx - cw / 2 + 0.3 + i * 0.5, 1.0, cz, R.uniform(-0.2, 0.2), 1.2, lod=1)
    else:
        for i in range(int(cw / 0.3)):
            hh = R.uniform(0.1, 0.28); px, pz = cx - cw / 2 + 0.2 + i * 0.3, cz + R.uniform(-0.12, 0.12); c = R.choice(['#a03030', '#306090', '#c0a040', '#d0d0c8', '#408060'])
            if kind == 'mags':
                with s.at(px, 1.0, pz, R.uniform(-0.2, 0.2), rx=-0.35): s.box(paint('#c8c4b8'), -0.12, 0, -0.03, 0.12, 0.32, 0, 0); u = (i % 4) * 0.25; s.panel(art.M('mags'), 0, 0.16, 0.003, 0.23, 0.31, 0, (u, 0.5, u + 0.25, 0.75))
            elif i % 2: s.cyl(plastic(c, 0.3), px, 1.0, pz, 0.05, hh, 8, caps='t'); s.cyl(plastic('#e0e0e0'), px, 1.0 + hh, pz, 0.03, 0.04, 6, caps='t')
            else: s.cb(plastic(c), px, 1.0, pz, 0.16, hh * 0.8, 0.08, 0); s.panel(paint('#e8e8e0'), px, 1.0 + hh * 0.4, pz + 0.043, 0.1, 0.05)
    # frame, half-raised shutter, tube lights
    s.box(fr, x - w / 2 - 0.05, h, -0.1, x + w / 2 + 0.05, h + 0.32, 0.25, 0.01, skip='z')
    for sx in (-1, 1): s.box(fr, x + sx * w / 2 - 0.06, 0, -0.15, x + sx * w / 2 + 0.06, h, 0.06, 0)
    drop = R.choice([0, 0, 0.3, 0.5])
    if drop: s.quad(Mat('shutter', '#707478'), (x - w / 2, h - drop, -0.08), (w, 0, 0), (0, drop, 0))
    for zz in (-0.6, -d + 0.5): s.beam(lampglow(c, 5), (x - w / 2 + 0.4, h - 0.06, zz), (x + w / 2 - 0.4, h - 0.06, zz), 0.04, 0.04, 0)
    s.strip((x - w / 2 + 0.5, h - 0.3, -0.7), (x + w / 2 - 0.5, h - 0.3, -0.7), c, light * 0.6 * lit * LK, 10, key=False)
    s.alight((x, 2.0, 0.4), w * 0.8, 1.4, (0, -0.35, 1), c, light * 2.6 * lit * LK / (w * 1.12), rng=16)
    if crowd is not None: crowd.append((*s.w(cx + R.uniform(-0.5, 0.5), 0.1, -d + 0.55), s.yaw()))


@api
def storeys(s, w, y0, h, mat, R, lit=1.0, near=True, style=None):
    """Upper floors with depth: recessed windows, balconies, condensers, signboards."""
    style = style or R.choice(['grid', 'balc', 'signs', 'grid', 'ribbon'])
    fl = 3.1; floors = max(1, int((h - y0) / fl)); n = max(1, int(w / 2.4)); bw = w / n
    frame = paint(R.choice(['#2a2a2c', '#6a6a68', '#4a4038']), 0.5)
    if style == 'ribbon': ww, wh, n, bw = w - 1.2, 1.4, 1, w
    else: ww, wh = min(1.6, bw - 0.7), 1.5 if style != 'balc' else 2.0
    sill = 0.9 if style != 'balc' else 0.35
    hs = [(-w / 2 + (i + 0.5) * bw, y0 + j * fl + sill, ww, wh) for j in range(floors) for i in range(n)]
    dep = 0.22 if near else 0
    with s.mode(lmk=0.3): s.wallface(mat, -w / 2, w / 2, y0, h, hs, dep)
    tint = R.choice(['#ffc890', '#ffd8b0', '#c0d8ff', '#ffe0c0'])
    for (cx, a, _, _) in hs:
        on = R.random() < 0.4; o = R.randrange(60); cells = max(1, round(ww / 2.2))
        cc = tint if R.random() < 0.7 else R.choice(['#80b0ff', '#ff70a0', '#70ffb0', '#ff9050'])
        s.panel(winmat(cc, R.uniform(0.7, 1.5), None, 1.0 if on else 0.0, R.random()), cx, a + wh / 2, -dep + 0.02, ww, wh, 0, (o, o, o + cells, o + 1))
        if not near or a > 16: continue
        z = -dep + 0.03
        for q in range(1, max(2, cells * 2)): px = cx - ww / 2 + ww * q / max(2, cells * 2); s.box(frame, px - 0.025, a, z, px + 0.025, a + wh, z + 0.05, 0, skip='zyY')
        s.box(frame, cx - ww / 2, a + wh * 0.7, z, cx + ww / 2, a + wh * 0.7 + 0.04, z + 0.05, 0, skip='zxX')
        if style != 'balc': s.box(mat.k(0.8), cx - ww / 2 - 0.08, a - 0.08, -dep, cx + ww / 2 + 0.08, a, 0.12, 0, skip='z')
        t = R.random()
        if style == 'signs' and t < 0.75: s.widesign(R.randrange(8), cx, a + wh * 0.3, ww + 0.3, 0.05, e=1.0)
        elif style == 'grid' and t < 0.3: s.put('ch_ac', cx + R.uniform(-0.3, 0.3), a - 0.42, 0, 0, 0.9, lod=1, lit='p')
        elif style == 'grid' and t < 0.45: s.quad(Mat('bars', '#2a2a2c'), (cx - ww / 2, a, 0.08), (ww, 0, 0), (0, wh, 0))
        elif t < 0.6 and style != 'balc': s.decal('drip', cx, a - 0.8, ww, 1.4, a=0.5)
    if near:
        for j in range(min(floors, 4)):
            y = y0 + j * fl
            if style == 'balc':
                s.box(Mat('concrete', '#5c5c60'), -w / 2 + 0.3, y + 0.2, 0, w / 2 - 0.3, y + 0.34, 0.95, 0, skip='z')
                if (j + int(w)) % 2: s.box(mat.k(0.85), -w / 2 + 0.3, y + 0.34, 0.88, w / 2 - 0.3, y + 1.3, 0.95, 0)
                else: s.quad(Mat('bars', '#303034'), (-w / 2 + 0.3, y + 0.34, 0.92), (w - 0.6, 0, 0), (0, 1.0, 0)); s.box(iron(), -w / 2 + 0.3, y + 1.32, 0.9, w / 2 - 0.3, y + 1.37, 0.95, 0)
                for sx in (-1, 1): s.box(mat.k(0.85), sx * (w / 2 - 0.33) - 0.04, y + 0.34, 0, sx * (w / 2 - 0.33) + 0.04, y + 1.3, 0.95, 0)
                if R.random() < 0.7: s.put('ch_ac', R.uniform(-w / 3, w / 3), y + 0.7, 0.3, 0, 1, lod=1, lit='p')
                if R.random() < 0.5:
                    for q in range(R.randint(2, 4)):
                        px = R.uniform(-w / 2 + 0.8, w / 2 - 0.8); two(s, cloth(R.choice(['#8a8478', '#5a6a80', '#8a5a50', '#a0a0a0'])), quad((px, y + 0.75, 0.97), (0.5, 0, 0), (0, 0.62, 0)))
            elif style != 'ribbon' and j: s.box(mat.k(0.75), -w / 2, y - 0.05, 0, w / 2, y + 0.1, 0.1, 0, skip='z')
    return hs


@api
def frontage(s, x, z, ry, w, h, mat, kind, R, lit=1.0, near=True, arg=None, c=None, light=5.0, crowd=None, ground=None, style=None, extra=None):
    """One Ninsei lot. kind: open | glass | door | shut | lane."""
    gh = 3.7; iw = w - 0.9; gm = ground or mat; D = 3.0
    with s.at(x, 0, z, ry):
        with s.mode(lmk=0.12):
            s.box(mat.k(0.8), -w / 2, 0, -9, w / 2, h, -D if kind != 'lane' else -9.5, 0, skip='yz' + ('' if kind == 'lane' else 'Z'))
            if kind != 'lane':
                s.box(mat.k(0.8), -w / 2, gh, -D, w / 2, h, -0.3, 0, skip='zZ')
                for sx in (-1, 1): s.box(mat.k(0.8), sx * w / 2 - 0.01, 0, -D, sx * w / 2 + 0.01, gh, -0.3, 0)
            s.box(mat.k(0.7), -w / 2, h, -0.3, w / 2, h + 0.6, 0.12, 0, skip='y')
        if kind == 'open':
            s.wallface(gm, -w / 2, w / 2, 0, gh, [(0, 0, iw, 2.8)]); s.openshop(0, iw, arg, lit, light=light, crowd=crowd, R=R)
        elif kind == 'glass':
            c = c or R.choice(['#ffc890', '#c0e0ff', '#ffd0e0', '#ffe0b0'])
            s.wallface(gm, -w / 2, w / 2, 0, gh, [(0, 0, iw, 2.8)], 0.45); s.shopfront(0, iw, arg, c, 1.5, 2.8, light=max(light * 1.8 * lit, 0.01) if near else 0, recess=0.45)
        elif kind == 'door':
            c = c or '#ffc890'; holes = [(0, 0, 1.7, 2.5)]
            side = (w - 1.7) / 2 - 0.9
            if side > 1.0: holes += [(sx * (w / 4 + 0.42), 0.9, side, 1.5) for sx in (-1, 1)]
            s.wallface(gm, -w / 2, w / 2, 0, gh, holes, 0.9)
            s.panel(winmat(c, 1.4, arg or 'lounge', 1.0, R.random()), 0, 1.25, -0.88, 1.7, 2.5); s.floor(Mat('concrete', '#555558'), -0.85, -0.9, 0.85, 0, 0.1)
            s.rectframe(iron('#1e1e22'), 0, 1.25, 1.58, 2.44, 0.06, 0.08, -0.88, bottom=False); s.box(iron('#1e1e22'), -0.03, 0, -0.88, 0.03, 2.5, -0.8, 0)
            s.ceil(lampglow(c, 4), -0.4, -0.6, 0.4, -0.3, 2.49)
            for (hx_, hy, hw, hh) in holes[1:]:
                s.panel(winmat(c, 1.1, arg or 'bar', 1.0, R.random()), hx_, hy + hh / 2, -0.3, hw, hh)
                s.box(gm.k(0.8), hx_ - hw / 2 - 0.08, hy - 0.1, -0.3, hx_ + hw / 2 + 0.08, hy, 0.12, 0.01)
                s.lattice(wood('#2a1c14'), hx_ - hw / 2, hx_ + hw / 2, hy, hy + hh, -0.12, 0.14, 0.035, 0.05, 1)
                if near: s.alight((hx_, hy + hh / 2, 0.2), hw, hh, (0, 0, 1), c, light * 0.25 * lit * LK / (hw * hh), rng=8, key=False)
            if near: s.lamp(0, 2.4, 0.8, c, light * 1.2 * lit, r=8)
        elif kind == 'shut':
            s.wallface(gm, -w / 2, w / 2, 0, gh, [(0, 0, iw, 2.8)], 0.2)
            s.quad(Mat('shutter', R.choice(['#5a6068', '#6a5048', '#4a5a54'])), (-iw / 2, 0, -0.18), (iw, 0, 0), (0, 2.8, 0))
            s.box(iron('#303236'), -iw / 2 - 0.05, 2.8, -0.2, iw / 2 + 0.05, 3.1, 0.15, 0.01)
            if arg == 'mural': s.panel(art.M('ch_mural', '#c0c0c0'), 0, 1.4, -0.17, min(iw, 5.0), 2.7, 0, (0, 0.2, 1, 0.75))
            else:
                s.collage(-iw / 4, 1.5, min(2.2, iw / 2 - 0.2), 1.6, 'ch_flyers', -0.18); s.decal(f'tag{R.randrange(8)}', iw / 4, 1.3, min(2.4, iw / 2), z=-0.17, a=0.9)
        elif kind == 'lane':
            lw = min(w - 1.0, 2.6); L_ = 9.5
            s.wallface(gm, -w / 2, w / 2, 0, gh, [(0, 0, lw, 3.0)])
            lm = Mat('concrete', '#4a4a50'); s.alcove(0, lw, 3.0, L_, lm, Mat('asphalt', '#606068', mode='wet'))
            for sx in (-1, 1):
                with s.at(sx * lw / 2, 0, -L_ / 2, -sx * PI / 2):
                    for q in (-2.5, 0.5, 3):
                        if R.random() < 0.7: s.panel(winmat(R.choice(['#ffb070', '#ff6040', '#80c0ff']), 1.3, R.choice(['bar', 'ramen', 'sushi']), 1, R.random()), q, 1.2, 0.02, 1.2, 2.2)
                    s.pipes((-4, 2.6, 0.08), (4, 2.6, 0.08), 2, 0.04, side=(0, 1, 0))
            s.panel(winmat('#ff8050', 1.6, 'bar', 1, 0.3), 0, 1.3, -L_ + 0.03, lw - 0.4, 2.4)
            for q in range(5): s.chochin(q % 2 * 2, (0.5 if q % 2 else -0.5) * lw * 0.6, 2.45, -1.2 - q * 1.7, 0.8)
            s.lamp(0, 2.2, -3, '#ff6030', 3 * lit, r=6, key=False); s.lamp(0, 2.2, -7.5, '#ff8040', 3 * lit, r=6, key=False)
            s.put('ch_crates', lw / 2 - 0.3, 0, -2.0, 1.5); s.put('ch_keg', -lw / 2 + 0.3, 0, -4)
            if crowd is not None: crowd.append((*s.w(0.3, 0, -4.5), s.yaw()))
        s.box(iron('#26262a'), -w / 2, gh - 0.08, 0, w / 2, gh + 0.1, 0.18, 0, skip='z')
        y0 = gh + 1.0
        with s.mode(lmk=0.5): s.wallface(mat, -w / 2, w / 2, gh, y0)
        s.storeys(w, y0, h, mat, R, lit, near, style)
        if near:
            px = -w / 2 + 0.18; s.cyl(iron('#44464a'), px, 0, 0.1, 0.05, min(h, 14), 6, caps='')
            if R.random() < 0.6: s.conduit([(w / 2 - 0.2, 0.1, 0.05), (w / 2 - 0.2, 3.3, 0.05), (w / 2 - 1.5, 3.3, 0.05)], 0.02)
            if R.random() < 0.5: s.box(enamel('#6a6e70'), w / 2 - 0.38, 1.3, 0, w / 2 - 0.08, 1.8, 0.16, 0.01, skip='z')
        if extra: extra(s)


@api
def flat(s, mat, x, z, w, d, ry=0.0, uv=(0, 0, 1, 1), y=0.006):
    """A picture lying on the ground; its top points along -z before turning."""
    s.add(mat, quad((-w / 2, 0, d / 2), (w, 0, 0), (0, 0, -d), uv=uv), xf(x, y, z, ry))
