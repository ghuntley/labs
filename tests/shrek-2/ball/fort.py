"""Castle work for act 3: dressed masonry, battlements, recessed openings, towers, iron-bound timber and live fires."""
import math, contextlib, functools, inspect
from mathutils import Vector
import kit as K
import parts as P
import masonry as Q
import scans as X
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd, jit


def iron(): return K.M('iron', '#4c4a4a', tag='forge', vc=True, scale=1.5, rough=0.5)
def dark(): return K.M('paint', '#0c0c0e', tag='void', rough=1, noEdges=True)
def coals(): return K.lamp('coals', 2.2)
def rope(): return K.M('rope', '#8a7454', tag='rope', scale=2, noEdges=True)


TIER = {'on': False, 'lo': False}


def tiers(on=True):
    """From here on, costly pieces are built twice: in full for medium and up, and plainly below."""
    TIER['on'] = on


@contextlib.contextmanager
def only(level='fine'):
    """Geometry shown from medium up ('fine') or below it ('coarse')."""
    if not TIER['on'] or K.S['cur'] != 'static':
        yield level == 'fine'; return
    with K.group(level, shade=True, **({'detail': 2} if level == 'fine' else {'coarse': 2})): yield True


def tiered(f):
    sig = inspect.signature(f)

    @functools.wraps(f)
    def w(*a, **k):
        if not TIER['on'] or K.S['cur'] != 'static': return f(*a, **k)
        b = sig.bind(*a, **k)
        if b.arguments.get('lo'): return f(*a, **k)
        st = R.getstate()
        with only('fine'): out = f(*a, **k)
        end = R.getstate(); R.setstate(st); TIER['lo'] = True; b.arguments['lo'] = True
        try:
            with only('coarse'): f(*b.args, **b.kwargs)
        finally: TIER['lo'] = False; R.setstate(end)
        return out
    return w


# ------------------------------------------------------------------ fires
def fire(p, w, h, power=1.0, reach=9.0, col='#ff8a3a', live=0, out=(0, 0, 0)):
    """Notes a flame for the view, its spill on nearby stone and, with `live`, a real light."""
    q = K.W(p); X.note('fires', [float(q[0]), float(q[1]), float(q[2]), float(w), float(h)])
    s = K.W((p[0] + out[0], p[1] + h * 0.4 + out[1], p[2] + out[2]))
    if power: X.note('spill', [float(s[0]), float(s[1]), float(s[2]), col, float(power), float(reach)])
    if live: X.note('lights', [float(s[0]), float(s[1]), float(s[2]), col, float(live), float(reach * 2)])


def cresset(x, y, z, yaw=0, s=1.0, power=1.0, reach=8.0, live=0):
    """A wall torch in an iron cage on a scrolled bracket. The wall is behind local -Z."""
    m = iron()
    with at(x, y, z, yaw, s):
        prism(m, [(0, -0.45), (0.1, -0.3), (0.1, 0.3), (0, 0.42), (-0.1, 0.3), (-0.1, -0.3)], 0, 0.04, back=False)
        rod(m, (0, 0.0, 0.03), (0, 0.0, 0.5), 0.025, 5, cap=False)
        tube(m, K.spline([(0, -0.35, 0.03), (0, -0.3, 0.2), (0, -0.12, 0.28), (0, 0.0, 0.45)], 3), 0.02, 4)
        with at(0, -0.25, 0.5, rx=0.25):
            rod(X.surf('timber', '#4a3828'), (0, -0.2, 0), (0, 0.45, 0), 0.035, 6, r2=0.05)
            for i in range(6):
                a = TAU * i / 6; c, d = math.sin(a), math.cos(a)
                tube(m, [(c * 0.05, 0.3, d * 0.05), (c * 0.13, 0.42, d * 0.13), (c * 0.15, 0.62, d * 0.15), (c * 0.18, 0.7, d * 0.18)], 0.014, 3)
            for yy, rr in ((0.42, 0.13), (0.6, 0.15)): lathe(m, [(rr, yy - 0.015), (rr, yy + 0.015)], n=10)
            K.blob(coals(), 0, 0.52, 0, 0.12, (1, 1.1, 1), 0.3, sub=1, col='#ff7020', under=1)
            fire((0, 0.5, 0), 0.5 * s, 0.95 * s, power, reach, live=live, out=(0, 0.2, 0.5))


def basket(x, y, z, s=1.0, power=1.2, reach=10.0, live=0, legs=True):
    """A standing fire basket of iron straps heaped with coals."""
    m = iron()
    with at(x, y, z, rnd(0, 3), s):
        b = 0.9 if legs else 0.1
        if legs:
            for i in range(3):
                a = TAU * i / 3; c, d = math.sin(a), math.cos(a)
                tube(m, K.spline([(c * 0.5, 0, d * 0.5), (c * 0.36, 0.15, d * 0.36), (c * 0.16, 0.55, d * 0.16), (c * 0.2, b + 0.05, d * 0.2)], 3), 0.035, 5)
            lathe(m, [(0.19, 0.47), (0.19, 0.53)], n=8)
        lathe(m, [(0, b - 0.05), (0.22, b), (0.3, b + 0.08), (0, b + 0.06)], n=12)
        for i in range(8):
            a = TAU * i / 8; c, d = math.sin(a), math.cos(a)
            tube(m, [(c * 0.25, b + 0.02, d * 0.25), (c * 0.42, b + 0.18, d * 0.42), (c * 0.52, b + 0.45, d * 0.52), (c * 0.6, b + 0.58, d * 0.6)], 0.025, 3)
        for yy, rr in ((0.18, 0.43), (0.45, 0.53)): lathe(m, [(rr, b + yy - 0.03), (rr, b + yy + 0.03)], n=14); lathe(m, [(rr - 0.01, b + yy - 0.03), (rr - 0.01, b + yy + 0.03)], n=14, inside=True)
        K.blob(coals(), 0, b + 0.32, 0, 0.44, (1, 0.6, 1), 0.35, sub=1, col='#ff6018', under=1)
        fire((0, b + 0.35, 0), 1.2 * s, 1.7 * s, power, reach, live=live, out=(0, 0.8, 0))


# ------------------------------------------------------------------ masonry
def stone(m, x, y, z, sx, sy, sz, b=0.04, col=None, yaw=0, skip='b'):
    """A cheap dressed block: a box with chamfered top edges, open underneath unless `skip` is empty."""
    if yaw:
        with at(x, y, z, yaw): return stone(m, 0, 0, 0, sx, sy, sz, b, col, 0, skip)
    hx, hy, hz = sx / 2, sy / 2, sz / 2; b = min(b, hx * 0.5, hy * 0.8, hz * 0.5)
    V, N, Fc = [], [], []
    ring = [(-1, 1), (1, 1), (1, -1), (-1, -1)]
    for i in range(4):
        (ax, az), (bx, bz) = ring[i], ring[(i + 1) % 4]; nx, nz = (ax + bx) / 2, (az + bz) / 2
        k = len(V)
        V += [(x + ax * hx, y - hy, z + az * hz), (x + bx * hx, y - hy, z + bz * hz), (x + bx * hx, y + hy - b, z + bz * hz), (x + ax * hx, y + hy - b, z + az * hz),
              (x + bx * (hx - b), y + hy, z + bz * (hz - b)), (x + ax * (hx - b), y + hy, z + az * (hz - b))]
        N += [(nx, 0, nz)] * 4 + [(0, 1, 0)] * 2
        Fc += [(k, k + 1, k + 2, k + 3), (k + 3, k + 2, k + 4, k + 5)]
    k = len(V); V += [(x + a * (hx - b), y + hy, z + c * (hz - b)) for a, c in ring]; N += [(0, 1, 0)] * 4; Fc.append((k, k + 1, k + 2, k + 3))
    if 'b' not in skip:
        k = len(V); V += [(x + a * hx, y - hy, z + c * hz) for a, c in ring]; N += [(0, -1, 0)] * 4; Fc.append((k + 3, k + 2, k + 1, k))
    K.emit(m, V, Fc, N, None, col)


def stone2(m, x0, y0, z0, x1, y1, z1, b=0.04, col=None, skip='b'):
    stone(m, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), b, col, 0, skip)


def face(m, x0, y0, x1, y1, z=0.0, cell=2.5, col=None):
    """A wall face in the local XY plane, divided so shading can vary across it."""
    nu, nv = max(1, round((x1 - x0) / cell)), max(1, round((y1 - y0) / cell))
    V = [(x0 + (x1 - x0) * i / nu, y0 + (y1 - y0) * j / nv, z) for j in range(nv + 1) for i in range(nu + 1)]
    F = [(k, k + 1, k + nu + 2, k + nu + 1) for j in range(nv) for i in range(nu) for k in [j * (nu + 1) + i]]
    K.emit(m, V, F, [(0, 0, 1)] * len(V), [(v[0], v[1]) for v in V], col)


def ground(m, x0, z0, x1, z1, y=0.0, cell=2.5, col=None):
    with at(0, y, 0, rx=-PI / 2):
        nu, nv = max(1, round((x1 - x0) / cell)), max(1, round((z1 - z0) / cell))
        V = [(x0 + (x1 - x0) * i / nu, -(z1 - (z1 - z0) * j / nv), 0) for j in range(nv + 1) for i in range(nu + 1)]
        F = [(k, k + 1, k + nu + 2, k + nu + 1) for j in range(nv) for i in range(nu) for k in [j * (nu + 1) + i]]
        K.emit(m, V, F, [(0, 0, 1)] * len(V), [(v[0], v[1]) for v in V], col)


def shell(m, x, z, r, y0, y1, n=32, r1=None, cell=3.0, arc=TAU, a0=0.0, inside=False):
    r1 = r if r1 is None else r1; k = max(1, round((y1 - y0) / cell))
    lathe(m, [(r + (r1 - r) * i / k, y0 + (y1 - y0) * i / k) for i in range(k + 1)], x, 0, z, n, arc=arc, a0=a0, inside=inside)


@tiered
def course(m, a, b, h=0.4, d=0.2, kind='flat', seg=None, lo=False):
    """A string course of separate stones along a wall path."""
    if lo: return K.moulding(m, [a, b], h, d, 0.9, kind=kind)
    a, b = Vector(a), Vector(b); L = (b - a).length; n = max(1, round(L / (seg or max(2.5, h * 5))))
    for i in range(n):
        p, q = a.lerp(b, i / n), a.lerp(b, (i + 1) / n); g = (q - p).normalized() * 0.008
        K.moulding(m, [p + g, q - g], h, d * rnd(0.95, 1.08), jit(0.18), kind=kind)


def band(m, x, y, z, r, h=0.4, d=0.2, n=32, arc=TAU, a0=0.0):
    lathe(m, [(r - 0.05, y), (r + d * 0.7, y + h * 0.15), (r + d, y + h * 0.4), (r + d, y + h * 0.75), (r - 0.05, y + h)], x, 0, z, n, arc=arc, a0=a0)


def corbel(m, x, y, d=0.8, h=1.6, w=0.5, steps=3):
    """A stepped bracket under an overhang, its top at y, projecting toward +Z."""
    hh = h / steps; o = [(-0.1, 0), (-0.1, -h)]
    for i in reversed(range(steps)):
        dd = d * (1 - i / steps); yy = -i * hh
        o += [(dd * 0.7, yy - hh), (dd, yy - hh * 0.55), (dd, yy)]
    with at(x, y, 0, -PI / 2): prism(m, o, -w / 2, w / 2, jit(0.2))


@tiered
def machicolation(m, x0, x1, y, d=0.9, h=1.8, gap=1.7, w=0.5, lo=False):
    """Corbels carrying small arches under a parapet whose underside is at y."""
    n = max(1, round((x1 - x0) / gap)); g = (x1 - x0) / n
    for i in range(n + 1):
        if lo: stone(m, x0 + i * g, y - h * 0.4, d * 0.4, w, h * 0.8, d * 0.8, 0, skip='nt')
        else: corbel(m, x0 + i * g, y, d, h, w)
    if lo: return
    sp = g - w
    for i in range(n):
        cx = x0 + (i + 0.5) * g; r = sp / 2
        o = [(cx - r, y + 0.02)] + [(cx - math.cos(PI * k / 6) * r, y - 0.55 + math.sin(PI * k / 6) * 0.4) for k in range(7)] + [(cx + r, y + 0.02)]
        prism(m, o, d * 0.45, d, jit(0.15), back=False)


def merlon(m, cap, x, y, z, w=1.3, h=1.2, t=0.8, loop=False, lo=False):
    """A merlon of stacked stones with a weathered cap."""
    if lo:
        stone(m, x, y + h / 2, z, w, h, t, 0, skip='b'); return
    k = 2; hh = h / k
    for i in range(k):
        if i % 2:
            s = rnd(-0.15, 0.15) * w
            stone2(m, x - w / 2, y + i * hh, z - t / 2, x + s, y + (i + 1) * hh, z + t / 2, 0.04, jit(0.2), 'b')
            stone2(m, x + s, y + i * hh, z - t / 2, x + w / 2, y + (i + 1) * hh, z + t / 2, 0.04, jit(0.2), 'b')
        else: stone(m, x, y + (i + 0.5) * hh, z, w, hh, t, 0.04, jit(0.2), skip='b')
    stone(cap, x, y + h + 0.06, z, w + 0.12, 0.12, t + 0.12, 0.03, jit(0.15), skip='')
    with at(x, y + h + 0.12, z, -PI / 2): prism(cap, [(-t / 2 - 0.04, 0), (t / 2 + 0.04, 0), (0, 0.2)], -w / 2 - 0.04, w / 2 + 0.04, jit(0.15))
    if loop:
        for s in (-1, 1): box(dark(), x, y + h * 0.5, z + s * (t / 2 + 0.005), 0.1, h * 0.55, 0.01, 0)


@tiered
def battlement(m, cap, x0, x1, y, z=0.0, base=1.0, h=1.2, w=1.3, gap=0.9, t=0.8, skip=(), lo=False, loop=0.3):
    """Parapet and merlons along X. `skip` lists x positions kept as open crenels. Returns the crenel centres."""
    n = max(1, round((x1 - x0 + gap) / (w + gap))); st = (x1 - x0) / n; w = min(w, st - gap * 0.8)
    if lo: stone2(m, x0, y, z - t / 2, x1, y + base, z + t / 2, 0, skip='b')
    else:
        k = max(1, round((x1 - x0) / 1.6)); seg = (x1 - x0) / k
        for r in range(2):
            o = seg / 2 if r else 0; xx = x0
            while xx < x1 - 0.01:
                e = min(x1, xx + (o or seg)); o = 0
                if x1 - e < 0.4: e = x1
                stone2(m, xx, y + r * base / 2, z - t / 2, e, y + (r + 1) * base / 2, z + t / 2, 0.035, jit(0.2), 'b'); xx = e
        for i in range(k): stone2(cap, x0 + i * seg, y + base, z - t / 2 - 0.06, x0 + (i + 1) * seg, y + base + 0.12, z + t / 2 + 0.06, 0.03, jit(0.15), '')
    out = []
    for i in range(n):
        cx = x0 + (i + 0.5) * st
        if any(abs(cx - s) < w / 2 + 0.7 for s in skip): continue
        merlon(m, cap, cx, y + base + (0 if lo else 0.12), z, w, h, t * 0.92, R.random() < loop, lo)
        out.append(cx + st / 2)
    return out


def ring_battlement(m, cap, x, y, z, r, k, base=1.0, h=1.1, t=0.6, lo=False):
    lathe(m, [(r, y), (r, y + base), (r - t, y + base), (r - t, y)], x, 0, z, max(16, k * 2))
    if not lo: band(cap, x, y + base - 0.05, z, r, 0.18, 0.08, max(16, k * 2))
    w = TAU * r / k * 0.58
    for i in range(k):
        a = TAU * i / k
        with at(x + math.sin(a) * (r - t / 2), y + base, z + math.cos(a) * (r - t / 2), a): merlon(m, cap, 0, 0, 0, w, h, t * 0.92, lo=lo)


@tiered
def archway(m, cx, y0, w, h, t=0.6, z=0.0, out=0.25, rise=None, back=-0.3, n=None, legs=True, bev=0.05, lo=False):
    """Voussoirs and alternating jamb stones around an arched opening."""
    r = w / 2; rise = rise or r; sp = y0 + h - rise
    if lo: return K.archband(m, w, h, t, z + min(back, 0) * 0.5, z + out, cx, y0, 8, 0.9, legs, rise)
    A = Q.Lay(m, lambda u, v, d: (u, v, z + d)); kw = dict(bev=bev, rough=0.008, back=back, gap=0.012, cheap=t < 0.7)
    A.arch(cx, sp, r, t, rise, n or max(7, int(PI * r / (t * 0.9)) | 1), (out * 0.85, out * 1.1), **kw)
    if legs:
        k = max(1, round((sp - y0) / (t * 1.3))); hh = (sp - y0) / k
        for q in (-1, 1):
            for i in range(k):
                a, b = sorted((cx + q * r, cx + q * (r + t * (1.35 if i % 2 else 0.95)))); A.block(a, y0 + i * hh, b, y0 + (i + 1) * hh, out * rnd(0.85, 1.1), **kw)
    A.done()


def window(m, cx, y0, w, h, z=0.0, lit=True, room=None, t=None, depth=0.3, bars=True, hood=True):
    """An arched window standing proud of the wall so the glass sits deep inside it."""
    t = t or max(0.2, w * 0.22); rise = w / 2
    archway(m, cx, y0, w, h, t, z, depth, rise, back=-0.4, n=7, bev=0.03)
    X.pane(K.arch(w + 0.04, h + 0.02, 8, y0, cx, rise), z + 0.04, room, lit)
    stone(m, cx, y0 - 0.1, z + depth * 0.5, w + t * 2.6, 0.2, depth + 0.25, 0.03, jit(0.15), skip='')
    if hood: K.archband(m, w + t * 2.1, h + t * 1.05, 0.12, z, z + depth + 0.12, cx, y0, 8, jit(0.1), legs=False, rise=rise + t * 1.05)
    if bars:
        ir = iron(); box(ir, cx, y0 + h / 2, z + 0.1, 0.05, h, 0.05, 0)
        for f in (0.33, 0.66): box(ir, cx, y0 + h * f, z + 0.1, w, 0.04, 0.05, 0)


def loop(m, cx, y0, h=2.2, z=0.0, glow=False):
    """A cross-shaped arrow loop in a splayed stone surround."""
    w = 0.9
    for s in (-1, 1):
        for i in range(4):
            ww = 0.42 if i % 2 else 0.3; stone(m, cx + s * (0.16 + ww / 2), y0 + (i + 0.5) * h / 4, z + 0.08, ww, h / 4, 0.3, 0.03, jit(0.2))
    stone(m, cx, y0 + h + 0.15, z + 0.1, w + 0.5, 0.3, 0.34, 0.03, skip=''); stone(m, cx, y0 - 0.12, z + 0.1, w + 0.3, 0.24, 0.34, 0.03, skip='')
    g = K.lamp('slit', 2.0) if glow else dark(); c = '#ff9a40' if glow else None
    K.panel(g, cx - 0.16, y0, cx + 0.16, y0 + h, z + 0.03, col=c); K.panel(g, cx - 0.45, y0 + h * 0.5 - 0.07, cx + 0.45, y0 + h * 0.5 + 0.07, z + 0.24, col=c)


def doorway(m, cx, y0, w=2.2, h=3.4, z=0.0, steps=0):
    """A scanned castle door set in a stone surround."""
    box(dark(), cx, y0 + h / 2, z + 0.02, w, h, 0.04, 0)
    with only('fine'): X.model('large_castle_door', cx, y0, z + 0.12, 0, fit=(w, h, 0.3), tris=600)
    with only('coarse') as c:
        if c: prism(X.surf('boards', '#5a4434'), K.arch(w, h, 8, y0, cx, w * 0.3), z, z + 0.2, back=False)
    archway(m, cx, y0, w, h + 0.1, 0.45, z, 0.4, w * 0.3, back=-0.2)
    prism(m, [(cx - w / 2 - 0.3, y0 + h - w * 0.3), (cx - w / 2, y0 + h - w * 0.3)] + [(cx - math.cos(PI * i / 10) * w / 2, y0 + h + 0.1 - w * 0.3 + math.sin(PI * i / 10) * w * 0.3) for i in range(1, 10)] + [(cx + w / 2, y0 + h - w * 0.3), (cx + w / 2 + 0.3, y0 + h - w * 0.3), (cx + w / 2 + 0.3, y0 + h + 0.3), (cx - w / 2 - 0.3, y0 + h + 0.3)], z, z + 0.3, 0.8, back=False)
    for i in range(steps): stone(m, cx, y0 - 0.09 - i * 0.18, z + 0.3 + i * 0.2, w + 1 + i * 0.3, 0.18, 0.6 + i * 0.4, 0.03)


def pier(m, x, y, z, w, h, d=None, course=0.6):
    """A square pier of stacked blocks."""
    d = d or w; k = max(1, round(h / course)); hh = h / k
    for i in range(k):
        yy = y + (i + 0.5) * hh
        if i % 2:
            for s in (-1, 1): stone(m, x + s * w / 4, yy, z, w / 2, hh, d, 0.04, jit(0.2), skip='b')
        else:
            for s in (-1, 1): stone(m, x, yy, z + s * d / 4, w, hh, d / 2, 0.04, jit(0.2), skip='b')


# ------------------------------------------------------------------ roofs and towers
def cone(roof, x, y, z, r, h, n=24, flare=1.2, trim=None, ribs=0):
    """A flared spire with stepped courses of slate and a finial."""
    prof = [(r * 0.85, -0.15), (r * flare, 0.0)]
    k = 10
    rad = lambda t: r * flare * (1 - t) ** 1.5 + 0.03
    for i in range(1, k + 1):
        t = i / k; prof.append((rad(t), h * t))
    prof.append((0, h * 1.01))
    lathe(roof, prof, x, y, z, n, sharp=70)
    for i in range(ribs):
        a = TAU * i / ribs; tube(trim or iron(), [(x + math.sin(a) * (rad(t / 6) + 0.03), y + h * t / 6, z + math.cos(a) * (rad(t / 6) + 0.03)) for t in range(7)], max(0.04, r * 0.02), 3)
    g = trim or P.gold(); s = max(0.6, r * 0.3)
    lathe(g, [(0.25 * s, h * 0.9), (0.12 * s, h), (0.32 * s, h + 0.35 * s), (0.1 * s, h + 0.7 * s), (0.2 * s, h + 1.0 * s), (0.06 * s, h + 1.3 * s), (0, h + 2.6 * s)], x, y, z, 8)
    return y + h + 2.4 * s


def dormer(wall, roof, x, y, z, yaw, w=1.4, h=2.0, d=2.5, lit=True):
    with at(x, y, z, yaw):
        prism(wall, [(-w / 2, -1.5), (w / 2, -1.5), (w / 2, h), (0, h + w * 0.7), (-w / 2, h)], -d, 0, back=False)
        X.pane(K.gothic(w * 0.55, h * 0.75, 5, 0.2), 0.03, R.choice(X.ROYAL), lit)
        box(iron(), 0, 0.2 + h * 0.35, 0.06, 0.05, h * 0.7, 0.05, 0)
        with at(0, 0, -d / 2 + 0.1): P.roof_uv_gable(roof, w, d, w * 0.7, h, 0.2, wall=None)
        lathe(P.gold(), [(0.06, 0), (0.1, 0.3), (0, 1.0)], 0, h + w * 0.7, 0.2, 5)


def turret(wall, trim, roof, x, y, z, r, h, rh=None, n=14, lit=True, yaw=0):
    """A bartizan corbelled out from a wall."""
    lathe(trim, [(0.05, -r * 1.8), (r * 0.3, -r * 1.5), (r * 0.35, -r * 1.3), (r * 0.65, -r * 0.9), (r * 0.7, -r * 0.7), (r * 1.02, -r * 0.25), (r * 1.06, -r * 0.1), (r, 0)], x, y, z, n)
    shell(wall, x, z, r, y, y + h, n)
    band(trim, x, y + h - 0.4, z, r, 0.45, 0.2, n)
    cone(roof, x, y + h, z, r, rh or r * 4, n)
    with at(x + math.sin(yaw) * r, y + h * 0.35, z + math.cos(yaw) * r, yaw):
        loop(trim, 0, 0, min(1.8, h * 0.4), -0.1, lit)


@tiered
def tower(wall, trim, roof, x, y, z, r, h, rh=None, n=32, wins=(), top='spire', lo=False, dormers=()):
    """A round tower. wins: [(angle, height, lit)]."""
    if TIER['lo']: n = max(12, n // 2)
    shell(wall, x, z, r, y, y + h, n, r * 0.97, cell=12 if lo else 3)
    rr = lambda yy: r * (1 - 0.03 * yy / h)
    for f in (0.33, 0.66): band(trim, x, y + h * f, z, rr(h * f), 0.5, 0.22, n)
    for a, yy, lit in wins:
        q = rr(yy)
        with at(x + math.sin(a) * q, y + yy, z + math.cos(a) * q, a):
            if lo: X.pane(K.arch(1.2, 2.6, 5), 0.1, R.choice(X.ROYAL), lit); K.archband(trim, 1.2, 2.6, 0.3, -0.3, 0.3, 0, 0, 5)
            else: window(trim, 0, 0, 1.1, 2.5, -0.12, lit, R.choice(X.ROYAL), 0.3, 0.35)
    # corbelled crown
    d = max(0.6, r * 0.16); ch = d * 2.2; k = max(10, int(TAU * r / 2.2)); top_r = rr(h)
    lathe(trim, [(top_r - 0.05, y + h - ch), (top_r + 0.1, y + h - ch * 0.9)], x, 0, z, n)
    for i in range(k):
        a = TAU * i / k
        with at(x + math.sin(a) * (top_r - 0.05), y + h, z + math.cos(a) * (top_r - 0.05), a):
            if lo: box(trim, 0, -ch * 0.35, d * 0.4, 0.45, ch * 0.7, d * 0.8, 0, skip='nt')
            else: corbel(trim, 0, 0, d, ch, 0.45, 2)
    lathe(dark(), [(top_r + 0.02, y + h - 0.6), (top_r + 0.02, y + h)], x, 0, z, n)
    lathe(trim, [(top_r, y + h - 0.3), (top_r + d, y + h - 0.3), (top_r + d + 0.08, y + h), (top_r + d, y + h + 0.2)], x, 0, z, n)
    if top == 'spire':
        shell(wall, x, z, top_r + d, y + h + 0.2, y + h + 1.4, n)
        band(trim, x, y + h + 1.2, z, top_r + d, 0.4, 0.15, n)
        rh = rh or r * 3; tip = cone(roof, x, y + h + 1.6, z, top_r + d * 0.8, rh, n)
        for a in dormers: dormer(wall, roof, x + math.sin(a) * top_r * 0.82, y + h + 1.6 + rh * 0.12, z + math.cos(a) * top_r * 0.82, a, r * 0.28, r * 0.4, r * 0.6)
        return tip
    ring_battlement(wall, trim, x, y + h + 0.2, z, top_r + d, max(8, int(r * 2.4)), lo=lo)
    K.disc(wall, x, y + h + 0.2, z, top_r + d, n)
    return y + h + 2.5


def pennant(x, y, z, h=4, L=5, col='#8a1c2a', yaw=0.3):
    m = K.M('fabric', '#ffffff', tag='flag', vc=True, noEdges=True, double=True)
    rod(iron(), (x, y - 1, z), (x, y + h, z), 0.07, 5); ball(P.gold(), x, y + h, z, 0.18, n=6)
    ph = rnd(0, 6)
    with at(x, y + h - 0.2, z, yaw):
        K.grid(m, lambda u, v: (u * L, -L * 0.32 * (1 - v) * (1 - u * 0.85) - L * 0.12 * u * u - L * 0.12 * u, L * 0.1 * math.sin(u * 8 + ph) * u), 12, 2, col, (L, L / 3), cfn=lambda u, v: (0.75 + 0.25 * math.cos(u * 8 + ph),) * 3)


# ------------------------------------------------------------------ timber and iron
def bolt(x, y, z, r=0.04, n=(0, 0, 1)):
    """A domed rivet head facing n."""
    if TIER['on'] and K.S['cur'] == 'static':
        with only('fine'): return bolt(x, y, z, r, n)
    n = Vector(n); t = n.orthogonal().normalized(); b = n.cross(t); c = Vector((x, y, z))
    V = [tuple(c + (t * math.cos(a) + b * math.sin(a)) * r) for a in (0, TAU / 5, 2 * TAU / 5, 3 * TAU / 5, 4 * TAU / 5)] + [tuple(c + n * r * 0.7)]
    N = [tuple((Vector(v) - c).normalized() + n * 0.5) for v in V[:5]] + [tuple(n)]
    K.emit(iron(), V, [(i, (i + 1) % 5, 5) for i in range(5)], N, [(0, 0)] * 6)


def timber(m, a, b, w, d=None, straps=(), bev=0.03):
    """A squared beam with iron bands at fractions along it."""
    d = d or w
    with K.along(a, b) as L:
        box(m, 0, L / 2, 0, w, L, d, bev, jit(0.25))
        for f in straps: box(iron(), 0, L * f, 0, w + 0.04, max(0.08, w * 0.35), d + 0.04, 0.01)


def strap(x0, x1, y, z, h=0.16, n=None, tip=True):
    """An iron strap with rivets across a face."""
    m = iron(); e = h * 0.8 if tip else 0
    prism(m, [(x0, y - h / 2), (x1 - e, y - h / 2), (x1, y), (x1 - e, y + h / 2), (x0, y + h / 2)], z, z + 0.035, back=False)
    n = n or max(2, int((x1 - x0) / 0.5))
    for i in range(n): bolt(x0 + (i + 0.5) * (x1 - x0 - e) / n, y, z + 0.035, h * 0.22)


def link(c, t, s, L, m=None, k=8, n=4):
    """One oval chain link of length L."""
    t, s = Vector(t), Vector(s); c = Vector(c); w = L * 0.3; e = L * 0.5 - w
    pts = []
    for i in range(k):
        a = TAU * (i + 0.5) / k; ca, sa = math.cos(a), math.sin(a)
        pts.append(tuple(c + t * (ca * w + (e if ca > 0 else -e)) + s * sa * w))
    tube(m or iron(), pts, L * 0.1, n, closed=True)


@tiered
def chain(a, b, L=0.3, drop=0.0, m=None, k=8, n=4, lo=False):
    if lo: return tube(m or iron(), K.sag(a, b, drop, 6), L * 0.2, 4)
    a, b = Vector(a), Vector(b); cnt = max(2, int((b - a).length / (L * 0.78)))
    pts = [Vector(p) for p in K.sag(a, b, drop, cnt)]
    for i in range(cnt):
        t = (pts[i + 1] - pts[i]).normalized(); s = t.orthogonal().normalized()
        link((pts[i] + pts[i + 1]) / 2, t, t.cross(s) if i % 2 else s, L, m, k, n)


def lashing(a, b, r, turns=5, w=0.3):
    """Rope wound around a post between a and b."""
    with K.along(a, b):
        for i in range(turns): lathe(rope(), [(r, i * w / turns), (r + w / turns * 0.5, (i + 0.5) * w / turns), (r, (i + 1) * w / turns)], n=10, sharp=90)


def cartwheel(m, x, y, z, r, w=0.2, spokes=8, yaw=0):
    """A heavy spoked wheel, axle along X."""
    ir = iron()
    with at(x, y, z, yaw, rz=PI / 2):
        lathe(m, [(r * 0.8, -w / 2), (r * 0.97, -w / 2), (r * 0.97, w / 2), (r * 0.8, w / 2), (r * 0.8, -w / 2)], n=20)
        lathe(ir, [(r * 0.96, -w * 0.55), (r, -w * 0.5), (r, w * 0.5), (r * 0.96, w * 0.55)], n=20)
        lathe(m, [(0, -w * 1.1), (r * 0.16, -w * 1.1), (r * 0.22, -w * 0.5), (r * 0.22, w * 0.5), (r * 0.16, w * 1.1), (0, w * 1.1)], n=10)
        for q in (-0.8, 0.8): lathe(ir, [(r * 0.2, q * w - 0.03), (r * 0.2, q * w + 0.03)], n=10)
        for i in range(spokes):
            a = TAU * i / spokes; beam(m, (math.sin(a) * r * 0.18, 0, math.cos(a) * r * 0.18), (math.sin(a) * r * 0.82, 0, math.cos(a) * r * 0.82), w * 0.5, w * 0.45, jit(0.2), 0)
            bolt(math.sin(a + 0.3) * r * 0.89, -w / 2, math.cos(a + 0.3) * r * 0.89, w * 0.15, (0, -1, 0)); bolt(math.sin(a + 0.3) * r * 0.89, w / 2, math.cos(a + 0.3) * r * 0.89, w * 0.15, (0, 1, 0))


@tiered
def shot(x, y, z, r=0.35, rows=3, m=None, lo=False):
    """A pyramid of stone shot in a timber tray."""
    m = m or X.surf('dressed', '#6a6662'); w = rows * r * 2 + 0.2; t = X.surf('timber', '#5a4432')
    for s in (-1, 1): box(t, x, y + 0.1, z + s * w / 2, w + 0.15, 0.2, 0.15, 0.02); box(t, x + s * w / 2, y + 0.1, z, 0.15, 0.2, w, 0.02)
    for k in range(rows):
        n = rows - k
        for i in range(n):
            for j in range(n): ball(m, x + (i - (n - 1) / 2) * r * 2, y + r + k * r * 1.42, z + (j - (n - 1) / 2) * r * 2, r, n=6 if lo else 8, col=jit(0.3), wob=0.04)


def rack(x, y, z, yaw=0, w=3.0):
    """A weapon rack against a wall."""
    t = X.surf('timber', '#5e4632')
    with at(x, y, z, yaw):
        for s in (-1, 1):
            box(t, s * w / 2, 0.9, 0.3, 0.14, 1.8, 0.14, 0.02); box(t, s * w / 2, 0.06, 0.4, 0.16, 0.12, 0.9, 0.02)
        box(t, 0, 1.5, 0.3, w + 0.2, 0.12, 0.16, 0.02); box(t, 0, 0.25, 0.65, w + 0.2, 0.12, 0.12, 0.02)
        n = int(w / 0.4)
        for i in range(n):
            px = -w / 2 + (i + 0.5) * w / n
            if i % 4 == 1:
                with only('fine'): X.model('antique_estoc', px, 0.1, 0.62, rnd(-.3, .3), h=1.6, rx=-0.22, tris=200)
            else:
                a, b = Vector((px, 0.05, 0.7)), Vector((px + rnd(-.05, .05), 2.7, 0.25)); d = (b - a).normalized()
                rod(t, a, b, 0.025, 5)
                with K.along(b, b + d):
                    with at(s=(1, 1, 0.3)): lathe(K.M('steel', '#9a9ea4', tag='blade'), [(0.03, 0), (0.07, 0.12), (0, 0.45)], n=4, sharp=10)
                if i % 3 == 0: box(P.stuff('cloth'), b.x, b.y - 0.3, b.z + 0.05, 0.02, 0.25, 0.02, 0, '#8a1c2a')


def shields(x, y, z, n=3, gap=1.2, yaw=0, h=1.3):
    with only('fine'), at(x, y, z, yaw):
        for i in range(n): X.model('kite_shield', (i - (n - 1) / 2) * gap, 0, 0.08, 0, h=h, rz=rnd(-0.06, 0.06), tris=240)
