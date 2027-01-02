# Further set-building helpers: hulls, vaults, rigs, views out of windows and quick furnishing.
import math, random, contextlib
import numpy as np
from city import *
from city import api, LK, lc, lots, facade, NEON, SHOPS
from arch import Wall, winmat, edges, tiles, heightat, shelves, _spans
import bl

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
def bounds(s):
    a = np.array(s.L['areas'], float); return (*a[:, :2].min(0), *a[:, 2:].max(0))

@api
def outdoor(s, density=5, vol=None, cell=0.5, volcell=1.5):
    s.density = density; s.cell = cell; s.volcell = volcell; s.spp = 96; s.maxkeys = 64; s.emitreach = 10
    if vol: s.vol = vol
@api
def hall(s, density=7, cell=0.4):
    s.density = density; s.cell = cell; s.volcell = 1.2; s.spp = 128
@api
def nook(s):
    s.density = 18; s.cell = 0.15; s.volcell = 0.5

# ------------------------------------------------------------------ hulls and vaults
@api
def drum(s, mat, r, z0, z1, y=1.3, x=0.0, n=40, a0=0.0, a1=TAU, lit='lm'):
    """Inside of a cylinder lying along z. Angle 0 is straight down, pi/2 toward +x."""
    s.add(mat, lathe([(r, z0), (r, z1)], n, a0, a1, inside=True), T(x, y, 0) @ Rx(PI / 2), lit=lit)
@api
def rib(s, mat, r, z, y=1.3, x=0.0, w=0.14, d=0.1, n=40, a0=0.0, a1=TAU):
    s.add(mat, lathe([(r, z - w / 2), (r - d, z - w / 2 + 0.02), (r - d, z + w / 2 - 0.02), (r, z + w / 2)], n, a0, a1, inside=True, angle=30), T(x, y, 0) @ Rx(PI / 2))
@api
def ondrum(s, a, z, r, y=1.3, x=0.0):
    """Frame on the inside of a drum: z out of the hull, x along the hull, y around it. a=0 is the +x side, pi/2 the top."""
    B = np.array([[0, 0, -1, 0], [0, 1, 0, 0], [1, 0, 0, 0], [0, 0, 0, 1.0]])
    return s.at(m=T(x + math.cos(a) * r, y + math.sin(a) * r, z) @ Rz(a) @ B @ (Rz(PI) if math.cos(a) < -0.3 else np.eye(4)))
@api
def vault(s, mat, x0, x1, z0, z1, y, rise=None, n=16, pointed=False, lit='lm'):
    """Barrel vault spanning x, running along z."""
    hw = (x1 - x0) / 2; rise = rise or hw; cx = (x0 + x1) / 2
    P = vaultprof(hw, rise, n, pointed)
    G = np.array([[(cx + px, y + py, z) for px, py in P] for z in (z1, z0)])
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(A(P), axis=0), axis=1))]
    U, V = np.meshgrid(L, [z1, z0])
    s.add(mat, grid(G, np.stack([U, V], -1)), lit=lit)
    return P
def vaultprof(hw, rise, n=16, pointed=False):
    out = []
    for t in np.linspace(0, 1, n + 1):
        a = PI * (1 - t)
        if pointed:
            u = abs(math.cos(a)); out.append((math.cos(a) * hw, rise * (1 - u ** 1.6) ** 0.75))
        else: out.append((math.cos(a) * hw, math.sin(a) * rise))
    return out
@api
def vaultrib(s, mat, cx, z, hw, rise, y, r=0.1, pointed=False, sq=False):
    P = [(cx + px, y + py, z) for px, py in vaultprof(hw - r * 0.5, rise - r * 0.5, 16, pointed)]
    if sq: s.sweep(mat, rrect(r * 2, r * 2, r * 0.3, 1), P, closed=True, up=(0, 0, 1))
    else: s.tube(mat, P, r, 8, caps=False)
@api
def gable(s, mat, cx, z, hw, rise, y, ry=0.0, pointed=False, below=0.0):
    """Fill the end of a vault."""
    P = vaultprof(hw, rise, 16, pointed)
    if below: P = [(-hw, -below)] + P + [(hw, -below)]
    with s.at(cx, y, z, ry): s.add(mat, cap(P, 0), lit='lm')
@api
def tunnel(s, mat, prof, z0, z1, x=0.0, y=0.0, lit='lm'):
    """Inside of a profile [(x, y)] running left to right over the top, extruded along z."""
    G = np.array([[(x + px, y + py, z) for px, py in prof] for z in (z1, z0)])
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(A(prof), axis=0), axis=1))]; U, V = np.meshgrid(L, [z1, z0])
    s.add(mat, grid(G, np.stack([U, V], -1)), lit=lit)
@api
def hoop(s, mat, prof, z, w=0.15, d=0.1, x=0.0, y=0.0):
    """A frame following a tunnel profile."""
    P = A(prof); c = P.mean(0); c[1] = min(c[1], P[:, 1].max() * 0.4)
    inner = P + norm(c - P) * d
    s.ext(mat, [(x + a, y + b) for a, b in list(P) + list(inner[::-1])], w, z=z - w / 2, bev=0.01)
@api
def handrail(s, mat, a, b, out=(0, 0, 0.08), r=0.016):
    a, b, o = A(a), A(b), A(out); s.pipe(mat, [a, a + o, b + o, b], r, 0.03)
@api
def patchwork(s, x0, x1, y0, y1, mats, n=10, smin=0.6, smax=2.2, d=0.04):
    """Overlapping salvaged plates on the current wall."""
    R = s.R
    for i in range(n):
        w, h = min(R.uniform(smin, smax), x1 - x0), min(R.uniform(smin, smax * 0.8), y1 - y0)
        x, y = R.uniform(x0, x1 - w), R.uniform(y0, y1 - h); dd = d * R.uniform(0.5, 1.5) + i * 0.002
        m = R.choice(mats); s.box(m, x, y, 0, x + w, y + h, dd, 0.008, skip='z')
        with s.mode(lod=1):
            for (bx, by) in ((x + 0.06, y + 0.06), (x + w - 0.06, y + 0.06), (x + 0.06, y + h - 0.06), (x + w - 0.06, y + h - 0.06)): s.cyl(steel('#707070'), bx, by, dd, 0.015, 0.01, 6, axis='z', caps='t')
@api
def console(s, x, w=1.2, scr='data2', pan='cockpitp', body=None, c='#80b0ff', i=0.8, z=0.0, h=1.5, uv=None):
    """Sloped control desk against the current wall."""
    body = M(body) if body else enamel('#5a6068'); uv = uv or (0, 0, 1, 0.5)
    sideext(s, body, [(z, 0), (z + 0.55, 0), (z + 0.55, 0.7), (z + 0.75, 0.78), (z + 0.75, 0.84), (z + 0.38, 1.02), (z + 0.25, h), (z, h)], w, x, bev=0.015)
    slope(s, art.M(pan), (z + 0.745, 0.845), (z + 0.39, 1.02), w - 0.1, uv=uv, x=x)
    n = max(1, round(w / 0.8)); sw = (w - 0.1) / n
    for j in range(n):
        nm = scr[j % len(scr)] if isinstance(scr, (list, tuple)) else scr
        t0, t1 = 0.12, 0.9; f = lambda t: (z + 0.38 - 0.13 * t, 1.02 + (h - 1.02) * t)
        slope(s, art.scr(nm, 1.8, z=1.0, x=s.R.random()), f(t0), f(t1), sw - 0.08, 0.006, x=x - w / 2 + 0.05 + sw * (j + 0.5))
    if i: s.wash((x, 1.3, z + 0.5), w * 0.8, 0.4, (0, 0.2, 1), c, i)
@api
def wallpanel(s, name, x, y, w, h, z=0.0, d=0.05, body=None, e=0.0, uv=None, leds=False):
    """A framed instrument or shelf panel on the current wall."""
    R = s.R
    if uv is None: uv = (0, 0, 1, 1)
    if d: s.box(body or enamel('#3a3e44'), x - w / 2 - 0.03, y - h / 2 - 0.03, z, x + w / 2 + 0.03, y + h / 2 + 0.03, z + d, 0.01, skip='z')
    s.panel(art.lit(name, e, z=1.0) if e else art.M(name), x, y, z + d + 0.003, w, h, 0, uv)
    if leds: s.panel(art.M('leds', e=1.5, mode='add', z=1.0), x, y, z + d + 0.006, w * 0.9, h * 0.9)
@api
def callscreen(s, x, y, w=1.0, h=None, z=0.0, name='data0', c='#60ffb0', i=1.0, body=None, d=0.06):
    """The monitor that video calls and construct voices appear on."""
    h = h or w * 0.66
    s.monitor(name, x, y, w, h, z, i=i, c=c, body=body, d=d, bezel=0.05)
    s.screen(x, y, z + d + 0.012, w, h)
@api
def rig(s, x, y, z, ry=0.0, extra=True):
    """Case's working kit: deck, construct, trodes."""
    with s.at(x, y, z, ry):
        s.put('deck', 0, 0, 0, 0, 1.15); s.put('construct', 0.4, 0, 0.02, -0.3, 1.2); s.put('trodes', -0.42, 0, 0.05, 0.5, 1.1)
        s.cable(rubber('#802020'), (0.2, 0.04, -0.05), (0.36, 0.05, -0.05), 0.0, 0.006)
        s.cable(rubber(), (-0.2, 0.04, 0), (-0.35, 0.01, 0.05), -0.02, 0.005)
        if extra: s.put('kuangcart', 0.1, 0, 0.3, 1.2, 1.2)
@api
def space(s, earth=(0.3, -0.4, -1), sun=(0.6, 0.3, -0.5), dist=10, R=4.5, light=0.0):
    s.skyfx('space', sun='#fff4e8', dir=list(sun), earth=list(earth), p=[dist, R, 0, 0])
    if light: s.sky(top='#000000', hor='#101828', bot='#4060a0', i=light, show=False)
@api
def porthole(s, x, y, r, frame=None, d=0.12):
    """Round window frame in the current wall; cut the opening yourself."""
    frame = frame or steel('#6a6e72')
    s.ext(frame, circle(r * 1.25, 32), d, x, y, -d / 2, holes=[circle(r, 32)], bev=0.015)
    for i in range(12): a = i * TAU / 12; s.cyl(steel(), x + math.cos(a) * r * 1.13, y + math.sin(a) * r * 1.13, d / 2, r * 0.035, 0.012, 6, axis='z', caps='t')
    s.add(glass('#a0b8c8', 0.06), cap(circle(r, 32), 0), T(x, y, 0))
@api
def bulkhead(s, mat, r, holes=(), d=0.1, n=40):
    """Round end wall in the current frame with round holes [(x, y, r)]."""
    s.ext(mat, circle(r, n), d, z=-d, holes=[circle(q, 32, a, b) for a, b, q in holes])
@api
def stowage(s, x0, x1, y0, y1, d=0.3, n=4, cols=('#c8c4b8', '#8a8478', '#5a6a7a', '#a06040')):
    """Soft bags held to a wall by netting."""
    R = s.R; w = (x1 - x0) / n
    for i in range(n):
        y = y0
        while y < y1 - 0.2:
            h = min(R.uniform(0.25, 0.45), y1 - y); c = R.choice(cols)
            s.add(cloth(c, 'weave'), superellipsoid(w * 0.92, h * 0.92, d, 0.35, n=12, m=8), T(x0 + (i + 0.5) * w, y + h / 2, d / 2))
            s.box(cloth('#2a2a2a'), x0 + (i + 0.5) * w - 0.02, y + 0.02, d - 0.01, x0 + (i + 0.5) * w + 0.02, y + h - 0.02, d + 0.012, 0)
            y += h
    s.quad(Mat('netting', '#a09070', sc=0.6), (x0, y0, d + 0.03), (x1 - x0, 0, 0), (0, y1 - y0, 0))
@api
def drift(s, names, box, n=6, sc=1.0):
    """Small things floating free."""
    R = s.R
    for _ in range(n):
        p = [R.uniform(box[i], box[i + 3]) for i in range(3)]
        s.put(R.choice(names), *p, R.uniform(0, 6), sc, rx=R.uniform(0, 6), rz=R.uniform(0, 6), anim=dict(tumble=R.uniform(0.05, 0.2), bob=0.05, f=0.4), nocast=True, lit='p')

# ------------------------------------------------------------------ views
@api
def view(s, name, x, y, w, h, dist=30, e=1.0, c='#ffffff', span=2.2, dy=0.0, light=0, lc_='#c0d0ff', curve=1.2):
    """A painted outlook seen through an opening in the current wall."""
    W = max(w * 2.5, dist * span); H = W / art.aspect(name)
    s.backdrop(name, x, y + dy * H, -dist, W, 0, e, c, curve=curve, fog=1.0)
    if light: s.wash((x, y, 0.3), w, h, (0, -0.15, 1), lc_, light)
@api
def outlook(s, w, x, y0, ww, hh, name, cols=3, rows=1, e=1.0, light=6, lc_='#c0d0ff', frame=None, **k):
    """Glazing plus the view beyond, for an opening already cut in wall w."""
    with w:
        s.glazing(x, y0, ww, hh, cols, rows, frame)
        s.view(name, x, y0 + hh / 2, ww, hh, e=e, light=light, lc_=lc_, **k)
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
def seats(s, name='chair', skip=(), **k):
    """A chair under everyone the story seats here."""
    for m in s.poses('sit'):
        if m not in skip: s.seatmark(m, name, **k)
@api
def mattress(s, x, z, w=1.8, d=2.0, h=0.2, c='#8a8478', ry=0.0, cover='#6a4a3a'):
    with s.at(x, 0, z, ry):
        s.add(cloth(c, 'quilt'), cushion(w, h, d, 0.15, 6, 0.05))
        for sx in (-1, 1): s.add(cloth('#c8c4bc'), pillow(min(0.6, w / 2 - 0.1), 0.38, 0.13), xf(sx * w / 4, h + 0.05, -d / 2 + 0.3, sx * 0.08))
        s.add(cloth(cover, 'tweed'), displace(rbox(w * 0.95, 0.05, d * 0.5, 0.02, 1, sub=0.15), 0.04, 3, 4), xf(0.03, h + 0.02, d * 0.2, 0.06))
@api
def clutter(s, x, y, z, w=0.6, d=0.3, kind='desk', n=5, ry=0.0):
    K = {'desk': ['papers', 'mug', 'bookstack', 'can', 'papers', 'ashtray'], 'tech': ['gear0', 'gear1', 'pcb', 'meter', 'can', 'mug', 'cassette', 'gear3', 'keyboard'],
         'bar': ['tumbler', 'bottle2', 'bottle8', 'wineglass', 'bottle0'], 'fine': ['bvase2', 'bvase3', 'mclock', 'bookstack', 'shell', 'vase3'],
         'kitchen': ['pot', 'kettle', 'jar', 'mug', 'bowl', 'carton0', 'can', 'jug'], 'lab': ['jar', 'scope', 'medbox', 'clipboard', 'carton1', 'meter'], 'junk': ['tin', 'can', 'carton2', 'ammobox', 'gear1', 'toolbox', 'radio']}
    with s.at(x, 0, z, ry): return s.scatter(K.get(kind, kind) if isinstance(kind, str) else kind, -w, -d, w, d, n, y=y, sc=1.0, gap=0.05, avoid=False, lod=1)
@api
def workstation(s, x, y, z, ry=0.0, n=2, kind='mon'):
    with s.at(x, y, z, ry):
        for i in range(n):
            o = (i - (n - 1) / 2) * (0.66 if kind == 'mon' else 0.48); s.put(f'{kind}{(i + int(abs(x * 7))) % 4}', o, 0, -0.15 + abs(o) * 0.2, -o * 0.4)
        s.put('keyboard', 0, 0, 0.2, 0.05); s.put('mug', 0.4, 0, 0.22, 1)
@api
def gallery(s, w, names='art', step=2.6, y=1.9, h=1.1, frame='gold', light=0, x0=None, x1=None):
    """Evenly hung pictures along the free spans of wall w."""
    i = s.R.randrange(12)
    with w:
        for a, b in w.gaps(x0, x1):
            n = int((b - a) / step)
            for j in range(n):
                nm = names[i % len(names)] if isinstance(names, (list, tuple)) else art.pick(names, i); i += 5
                hh = h * s.R.uniform(0.8, 1.15); s.pic(nm, a + (j + 0.5) * (b - a) / n, y, hh, frame=frame, light=light)
@api
def sconces(s, w, step=4, y=2.1, c=2800, i=2.0, kind='shade', **k):
    with w:
        for x in w.slots(step, 1.0):
            if w.free(x, 0.3): s.sconce(x, y, c, i, kind, **k); w.take(x, 0.4)
@api
def along(s, w, items, gap=(0.2, 1.0), **k):
    with w: s.wallrun(w, items, gap=gap, **k)
@api
def walldoor(s, x, z, **k):
    """A door on the wall nearest a point; claims the span."""
    w, lx = s.wallat(x, z); w.take(lx, k.get('w', 1.0) + 0.6)
    with w: s.door(lx, **k)
    return w, lx
@api
def longwalls(s, mn=2.5): return [w for w in s.walls if w.len >= mn and not getattr(w, 'skipped', False)]
@api
def fire_in(s, x, z, ry=0.0, i=5, sc=1.0):
    s.put('fireplace', x, 0, z, ry, sc)
    with s.at(x, 0, z, ry):
        s.fire(0, 0.1 * sc, 0.05, 0.9 * sc); s.lamp(0, 0.6, 0.7, 1900, i, rad=0.3, vol=1.0)
@api
def plant(s, x, z, k=1.0, kind=None):
    s.put(kind or s.R.choice(['potpalm', 'potplant', 'plant']), x, 0, z, s.R.uniform(0, 6), k)
@api
def corners(s, inset=0.6, a=None):
    a = a or s.L['areas'][0]; return [(a[0] + inset, a[1] + inset), (a[2] - inset, a[1] + inset), (a[0] + inset, a[3] - inset), (a[2] - inset, a[3] - inset)]
@api
def truss(s, a, b, w=0.5, mat=None, r=0.03):
    """Lattice girder."""
    mat = mat or steel('#505458'); a, b = A(a), A(b); L = float(np.linalg.norm(b - a)); n = max(1, round(L / (w * 1.2)))
    with s.at(m=align(a, b)), s.mode(lit='vl'):
        C = [(-w / 2, -w / 2), (w / 2, -w / 2), (w / 2, w / 2), (-w / 2, w / 2)]
        for cx, cy in C: s.rod(mat, (cx, cy, 0), (cx, cy, L), r, 6, caps=False)
        for i in range(n):
            z0, z1 = L * i / n, L * (i + 1) / n
            for j in range(4):
                p, q = C[j], C[(j + 1) % 4]
                if i % 2: p, q = q, p
                s.rod(mat, (*p, z0), (*q, z1), r * 0.6, 4, caps=False)
@api
def ibeam(s, a, b, h=0.4, mat=None):
    mat = mat or iron('#3a3c40'); w = h * 0.6; t = h * 0.08
    P = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, -h / 2 + t), (t / 2, -h / 2 + t), (t / 2, h / 2 - t), (w / 2, h / 2 - t), (w / 2, h / 2), (-w / 2, h / 2), (-w / 2, h / 2 - t), (-t / 2, h / 2 - t), (-t / 2, -h / 2 + t), (-w / 2, -h / 2 + t)]
    s.sweep(mat, P, [a, b], closed=True)
@api
def banner(s, name, x, y, w, h, z=0.05, c='#ffffff', e=0.0):
    """Hanging cloth with a picture, top at y."""
    m = drape(w, h, max(2, int(w * 3)), 0.025, seed=s.R.randrange(50)); m.UV = np.c_[m.P[:, 0] / w + 0.5, m.P[:, 1] / h]
    mat = art.M(name, c, mode='cloth', e=e) if isinstance(name, str) else name
    two(s, mat, m, T(x, y - h, z)); s.rod(iron(), (x - w / 2 - 0.05, y, z), (x + w / 2 + 0.05, y, z), 0.015)
@api
def sheetwall(s, mat, a, b, h=2.6, y=0.2, sag=0.15, ext=2.0):
    """Cloth hung from a line between two floor points."""
    a, b = A(a), A(b); d = b - a; L = float(np.linalg.norm(d)); c = (a + b) / 2; u = d / L
    m = drape(L, h - y, max(3, int(L * 1.6)), 0.07, nx=int(L * 14), ny=10, seed=s.R.randrange(50)).copy()
    t = m.P[:, 0] / L + 0.5; m.P[:, 1] -= sag * 4 * t * (1 - t) * (m.P[:, 1] / (h - y))
    two(s, mat, m, xf(c[0], y, c[1], math.atan2(-d[1], d[0])))
    s.cable(rubber(), (a[0], h, a[1]), (b[0], h, b[1]), sag, 0.01)
    for p, sg in ((a, -1), (b, 1)):
        q = p + u * sg * 0.1; s.cyl(steel('#6a6a6a'), q[0], 0, q[1], 0.025, h + 0.1, 8)
@api
def cams(s, *cs):
    s.vista(*cs[0])
    for c in cs[1:]: s.cam(*c)
@api
def pool_of(s, x, z, c=3000, i=5, h=None, r=1.5, cone=70, shaft=0.0):
    """A pool of light from above."""
    h = h or (s.h or 4) - 0.2
    s.key((x, h, z), (x, 0, z), c, i, cone, vol=1.2)
    if shaft: s.shaft((x, h, z), c if isinstance(c, str) else '#ffd0a0', r, h, shaft)

@api
def daylight(s, name='overcast', i=1.0, sun=None, sc=5000, si=4.0, **k):
    """Sky light for a room with real openings. The sky itself stays hidden behind a painted view."""
    k.setdefault('show', False); s.hdri(name, i, sun=False, **k)
    if sun: s.sun(sun, sc, si)
@api
def spindle(s, night=False, i=None, sun=(0.25, 1, 0.3), si=4.0, **k):
    """Inside Freeside."""
    if night:
        s.skyfx('spindle', top='#04060e', hor='#141a30', sun='#8090ff', k=1, p=[1, 1, 0, 0], land='land', **k)
        s.hdri('overcast', i or 0.15, show=False, tint='#8090d0')
    else:
        s.skyfx('spindle', top='#4a80c0', hor='#b8d0e4', sun='#fff0d8', k=k.pop('k', 1.1), p=[0, k.pop('haze', 1), 0, 0], land='land')
        s.hdri('clear', i or 1.0, show=False, sun=False)
        if si: s.sun(sun, '#fff0dc', si)
@api
def gliders(s, n, cx, cy, cz, R=50, rz=1.0, sc=1.5):
    for i in range(n):
        s.put('glider', cx + R, cy + i * 6, cz, 0, sc, tint=['#ffffff', '#ff8080', '#80c0ff', '#a0ffa0', '#ffff80'][i % 5],
              anim=dict(orbit=[cx, cz, R + i * 6, 0.1 + i * 0.015, rz], ph=i * 1.7, bob=2.5, bank=0.4), nocast=True, lit='p')
@api
def bedset(s, x, z, ry, name='bed', tint=None, lamps=2800, i=1.5, stand='nightstand', sc=1.0):
    """Bed with nightstands and lamps."""
    with s.at(x, 0, z, ry):
        s.put(name, 0, 0, 0, 0, sc, tint=tint)
        for sx in (-1, 1):
            it = s.put(stand, sx * 1.55, 0, -0.9); y = s.top(it)
            s.tablelamp(sx * 1.55, y, -0.95, lamps, i, h=0.5)
@api
def carpet(s, x, z, w, d, c='#6a645c', tex='carpet', edge=None):
    s.box(cloth(c, tex), x - w / 2, 0, z - d / 2, x + w / 2, 0.012, z + d / 2, 0.004, skip='y')
    if edge:
        for (a, b, c_, d_) in ((-w / 2, -d / 2, w / 2, -d / 2 + 0.08), (-w / 2, d / 2 - 0.08, w / 2, d / 2), (-w / 2, -d / 2, -w / 2 + 0.08, d / 2), (w / 2 - 0.08, -d / 2, w / 2, d / 2)):
            s.floor(cloth(edge, tex), x + a, z + b, x + c_, z + d_, 0.014)

# ------------------------------------------------------------------ outdoors
@api
def spare(s, name, x, y, z, tag=None, **k):
    """Keep a piece in reserve, lit as if standing here, for the story to bring out."""
    return s.put(name, x, y, z, 0, tag='#' + (tag or name), nocast=True, lit='p', light=0, **k)
def caustic(mat, k=0.7, sc=0.3): return M(mat).but(mode='caustic', x=k, y=sc)
@api
def basin(s, x0, z0, x1, z1, y=0.0, depth=1.2, bed=None, rim=None, c='#1080a0', clear=0.6, wave=0.15, scale=2.0, e=0.0, lip=0.25, up=0.0, level=-0.1):
    """A pool sunk into the ground. Cut the matching hole in the floor around it."""
    bed = M(bed) if bed else caustic(Mat('pooltile', '#60c0d0')); rim = M(rim) if rim else Mat('travertine')
    b = y - depth
    s.floor(bed, x0, z0, x1, z1, b)
    s.wallq(bed, x0, z0, x1, z0, b, y); s.wallq(bed, x1, z1, x0, z1, b, y); s.wallq(bed, x0, z1, x0, z0, b, y); s.wallq(bed, x1, z0, x1, z1, b, y)
    if lip:
        t = y + max(up, 0.04)
        for (a, c_, d, f) in ((x0 - lip, z0 - lip, x1 + lip, z0), (x0 - lip, z1, x1 + lip, z1 + lip), (x0 - lip, z0, x0, z1), (x1, z0, x1 + lip, z1)): s.box(rim, a, y - 0.02, c_, d, t, f, 0.015, skip='y')
    s.add(water(c, wave, scale, 0, e, y=clear), quad((x0, y + level, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1), 4, 4), lit='vl')
@api
def floorcut(s, mat, x0, z0, x1, z1, holes=(), y=0.0):
    """Floor with rectangular holes."""
    s.poly(mat, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], y, [[(a, b), (c, b), (c, d), (a, d)] for a, b, c, d in holes], lit='lm')
@api
def trees(s, kinds, x0, z0, x1, z1, n, sc=(0.8, 1.2), f=None, ok=None, gap=3.0, **k):
    R = s.R; P = []
    for _ in range(n * 8):
        if len(P) >= n: break
        x, z = R.uniform(x0, x1), R.uniform(z0, z1)
        if (ok and not ok(x, z)) or any(math.hypot(x - a, z - b) < gap for a, b in P): continue
        P.append((x, z)); s.put(R.choice(kinds), x, float(f(x, z)) if f else 0.0, z, R.uniform(0, 6), R.uniform(*sc), **k)
    return P
def lawn(a=(0.8, 0.9, 0.7), b=(1.15, 1.1, 0.9), f=0.12, seed=3):
    """Patchy colour for grass terrain."""
    def col(x, y, z):
        t = np.clip((noise2(x * f, z * f, seed) - 0.35) / 0.3, 0, 1)[:, None]; return A(a) * (1 - t) + A(b) * t
    return col
from lib_late import crag
@api
def rock(s, x, z, r, y=0.0, mat=None, sy=0.75, sz=0.85, n=20, seed=None):
    m = crag(s.R.randrange(9999) if seed is None else seed, n, n // 2 + 2).xf(xf(x, y + r * sy * 0.35, z, s.R.uniform(0, 6), s=(r, r * sy, r * sz)))
    m.UV = m.UV * r; s.add(M(mat) if mat else Mat('rock', '#a0a0a0'), m, lit='vl')
@api
def mesa(s, x0, z0, x1, z1, depth=80, top=None, side=None, holes=(), seed=1, col=None):
    """A flat-topped block with craggy flanks."""
    top = top or Mat('grass'); side = side or Mat('rock', '#b0a898', sc=2)
    if col is not None and not holes: s.terrain(top, x0, z0, x1, z1, lambda x, z: 0 * x, int((x1 - x0) / 2), int((z1 - z0) / 2), col)
    else: s.floorcut(top, x0, z0, x1, z1, holes)
    per = [(x0, z0), (x1, z0), (x1, z1), (x0, z1), (x0, z0)]; pts = []; out = []
    for i, (a, b) in enumerate(zip(per[:-1], per[1:])):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(2, int(L / 1.5)); d = norm(A((b[0] - a[0], b[1] - a[1]))); o = A((d[1], -d[0]))
        for j in range(n): t = j / n; pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); out.append(o if j else norm(o - d))
    pts.append(pts[0]); out.append(out[0]); pts = A(pts); out = A(out)
    ys = -np.array([0, 0.3, 1.0, 2, 3.5, 5, 7, 10, 13, 17, 22, 28, 36, 46, 60, 80.0]) * depth / 80
    G = np.zeros((len(ys), len(pts), 3))
    for j, y in enumerate(ys[::-1]):
        base = np.c_[pts[:, 0], np.full(len(pts), y), pts[:, 1]]
        nz = fbm(base * (0.15, 0.06, 0.15), 4, seed); st = fbm(base * (0.02, 0.4, 0.02), 2, seed + 9)
        d = ((nz - 0.35) * 9 + (st - 0.5) * 3) * min(1, -y / 3) + (-y) * 0.08
        G[j] = base + np.c_[out[:, 0], 0 * d, out[:, 1]] * d[:, None]
    with s.mode(lmk=0.12): s.add(side, grid(G, flip=True), lit='lm')
@api
def fountain(s, x, z, r=1.5, mat=None):
    mat = mat or Mat('marble', mode='std')
    s.lathe(mat, x, 0, z, [(r, 0), (r, 0.1), (r * 0.95, 0.15), (r * 0.95, 0.5), (r * 1.03, 0.55), (r * 1.03, 0.62), (r * 0.86, 0.62), (r * 0.86, 0.2), (0, 0.2)], 40, angle=30)
    s.add(water('#2a8a9a', 0.3, 2.0, 0, 0, y=0.5), disc(r * 0.87, 32), T(x, 0.5, z), lit='vl')
    s.lathe(mat, x, 0.2, z, [(0.35, 0), (0.2, 0.3), (0.15, 0.9), (0.7, 1.2), (0.72, 1.3), (0.6, 1.3), (0.15, 1.2), (0.12, 1.7), (0.25, 1.8), (0, 1.85)], 24)
    s.add(water('#2a8a9a', 0.3, 2.0), disc(0.62, 20), T(x, 1.46, z), lit='vl')
@api
def balustrade(s, mat, a, b, h=1.0, y=0.0):
    a, b = A(a), A(b); L = float(np.linalg.norm(b - a)); n = int(L / 0.3)
    s.beam(mat, (a[0], y + h, a[1]), (b[0], y + h, b[1]), 0.25, 0.12); s.beam(mat, (a[0], y + 0.07, a[1]), (b[0], y + 0.07, b[1]), 0.25, 0.14)
    m = lathe([(0.07, 0), (0.07, 0.08), (0.05, 0.12), (0.09, 0.3), (0.05, 0.6), (0.07, h - 0.2)], 8)
    for i in range(n): p = a + (b - a) * (i + 0.5) / n; s.add(mat, m, T(p[0], y + 0.14, p[1]))
@api
def cavern(s, mat, cx, cz, rx, rz, h, n=72, m=16, amp=0.12, seed=1, y0=-0.5, lmk=0.5):
    """The inside of a rocky dome."""
    a, t = np.meshgrid(np.linspace(0, TAU, n + 1), np.linspace(0, 1, m + 1))
    el = t * PI / 2; r = np.cos(el) ** 0.6
    D = np.stack([np.cos(a) * r, np.sin(el), np.sin(a) * r], -1)
    k = 1 + (fbm(D * 3 + seed, 4, seed) - 0.5) * 2 * amp * 2 + (fbm(D * 9, 2, seed + 4) - 0.5) * amp
    k[-1] = k[-1].mean(); k[:, -1] = k[:, 0]
    P = np.stack([cx + D[..., 0] * rx * k, y0 + D[..., 1] * h * k, cz + D[..., 2] * rz * k], -1)
    with s.mode(lmk=lmk): s.add(mat, grid(P), lit='lm')
    return P
@api
def bookwall(s, x0, x1, h=3.2, d=0.35, mat=None, real=0.0, y0=0.0, pics=('oldbooks', 'books')):
    """Tall library shelving on the current wall. `real` is the share of shelves holding modelled books."""
    mat = M(mat) if mat else Mat('dwood'); R = s.R; bays = max(1, round((x1 - x0) / 1.1)); bw = (x1 - x0) / bays
    n = max(2, round((h - 0.5) / 0.4)); sh = (h - 0.5) / n
    s.box(mat.k(0.5), x0, y0, 0, x1, y0 + h, 0.02, 0, skip='z')
    s.box(mat, x0 - 0.03, y0, 0, x1 + 0.03, y0 + 0.35, d + 0.03, 0.01, skip='z'); s.box(mat, x0 - 0.06, y0 + h - 0.15, 0, x1 + 0.06, y0 + h, d + 0.08, 0.02, skip='z')
    for i in range(bays + 1): x = x0 + i * bw; s.box(mat, x - 0.03, y0 + 0.35, 0, x + 0.03, y0 + h - 0.15, d, 0.006, skip='z')
    for j in range(n):
        y = y0 + 0.35 + j * sh
        if j: s.box(mat, x0, y - 0.03, 0, x1, y, d - 0.01, 0, skip='z')
        for i in range(bays):
            a = x0 + i * bw + 0.03; w = bw - 0.06
            if R.random() < real and 0 < j < 5:
                for q in range(2): s.put(f'books{R.randrange(3)}', a + w * (0.25 + q * 0.5), y, d / 2, 0, (w / 2 / 0.47, 1.15, 1.1))
            else:
                k = R.randrange(2); s.panel(art.M(R.choice(pics), R.choice(['#ffffff', '#d0c0b0', '#c0c8d0'])), a + w / 2, y + (sh - 0.03) / 2, d * 0.7, w, sh - 0.03, 0, (0, 0.55 - k * 0.5, 1, 1.0 - k * 0.5) if not R.random() < 0.5 else (1, 0.55 - k * 0.5, 0, 1.0 - k * 0.5))
@api
def lancet(s, x, y0, w, h, name='stained', e=1.2, frame=None, i=0, c='#c080ff'):
    """A pointed gothic window of coloured glass on the current wall."""
    frame = M(frame) if frame else Mat('ashlar', '#a09888')
    P = [(x - w / 2, y0), (x + w / 2, y0)] + [(x + px, y0 + h + py) for px, py in vaultprof(w / 2, w * 0.8, 12, True)[::-1]]
    m = cap(P, 0.02); m.UV = np.c_[(m.P[:, 0] - x) / w + 0.5, (m.P[:, 1] - y0) / (h + w * 0.8)]
    s.add(art.lit(name, e, z=1.0), m)
    s.tube(frame, [(px, py, 0.04) for px, py in P], 0.06, 6, loop=True); s.box(frame, x - 0.025, y0, 0, x + 0.025, y0 + h + w * 0.7, 0.06, 0)
    if i: s.wash((x, y0 + h / 2, 0.4), w, h, (0, -0.2, 1), c, i, key=False)
@api
def stalactites(s, mat, pts, L=(1.0, 3.0), w=0.22, up=False):
    """Tapered dripstone hanging from (or, with `up`, rising from) each point."""
    R = s.R; ms = []; sg = 1 if up else -1
    a = np.linspace(0, TAU, 11); t = np.linspace(0, 1, 9)
    for p in pts:
        l = R.uniform(*L); r = l * w * R.uniform(0.7, 1.3); sd = R.randrange(999)
        prof = (1 - t) ** 1.5 * 0.95 + 0.02 + 0.5 * np.exp(-t * 9)
        A_, T_ = np.meshgrid(a, t); D = np.stack([np.cos(A_), T_ * 2.5, np.sin(A_)], -1)
        k = (1 + (fbm(D * (1.2, 1.5, 1.2) + sd, 3, sd) - 0.5) * 1.1) * prof[:, None]
        k[:, -1] = k[:, 0]
        G = np.stack([p[0] + np.cos(A_) * r * k, p[1] + sg * (T_ * l - 0.15 * l), p[2] + np.sin(A_) * r * k], -1)
        ms.append(grid(G, flip=up))
    if ms: s.add(M(mat), join(ms), lit='vl')
