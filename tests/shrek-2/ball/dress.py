"""Finer dressing for act 3: branching trees, planted beds, roses, crystal chandeliers, banquet furniture."""
import math, contextlib
from mathutils import Vector, noise
import kit as K
import parts as P
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd

# cells of assets/ball/tex/sprays.webp
OAK, CLUSTER, SMALL, IVY, HANG, BLOOM, FERN, GRASS = range(8)
UP = Vector((0, 1, 0))
ROSES = ('#c8203a', '#e8607a', '#f4ece0')


def spraymat():
    key = 'leaf:sprays'
    if key not in K.S['mats']:
        K.S['mats'][key] = K.tex('sprays', '#ffffff', 0.7, double=True, noshade=True, vertexColors=True, leaves='sprays')
    return K.S['mats'][key]


def core():
    return K.M('foliage', '#2c3c1c', tag='core', vc=True, noEdges=True)


@contextlib.contextmanager
def fine(name='fine', level=2):
    """Extra dressing shown from `medium` up."""
    if K.S['cur'] not in ('static', 'small'):
        yield; return
    with K.group(name, detail=level, shade=True, noshadow=True):
        yield


@contextlib.contextmanager
def small():
    """Clutter too slight to cast shadows."""
    if K.S['cur'] != 'static':
        yield; return
    with K.group('small', shade=True, noshadow=True):
        yield


def _dir(a, up):
    return Vector((math.sin(a) * math.cos(up), math.sin(up), math.cos(a) * math.cos(up)))


def _rv(k=1.0):
    return Vector((R.gauss(0, k), R.gauss(0, k), R.gauss(0, k)))


class Cards:
    """Gathers leaf cards and emits them in one go."""
    def __init__(s): s.V, s.N, s.UV, s.C, s.F = [], [], [], [], []

    def add(s, c, right, up, cell, nrm, col, shade=None):
        u0, v1 = (cell % 4) / 4, 1 - (cell // 4) / 2; u1, v0 = u0 + 0.25, v1 - 0.5
        if R.random() < 0.5: u0, u1 = u1, u0
        b = len(s.V)
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            w = c + right * sx + up * sy; s.V.append(tuple(w))
            if shade: n, k = shade(w)
            else: n, k = nrm, (0.8 + 0.2 * sy)
            s.N.append(tuple(n)); s.C.append((min(1, col[0] * k), min(1, col[1] * k), min(1, col[2] * k)))
        s.UV += [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]; s.F.append((b, b + 1, b + 2, b + 3))

    def puff(s, c, d, size, cell, col, shade=None, tilt=0.6):
        n = (d + _rv(tilt)).normalized(); t1 = n.orthogonal().normalized(); t2 = n.cross(t1); a = rnd(0, TAU)
        rt = (t1 * math.cos(a) + t2 * math.sin(a)) * (size * rnd(0.75, 1.25) / 2)
        s.add(c, rt, n.cross(rt), cell, d, col, shade)

    def spray(s, base, d, size, cell, col, shade=None, face=None, aspect=1.0):
        """A card growing from `base` along d."""
        d = d.normalized(); f = face if face is not None else (UP + _rv(0.7))
        rt = d.cross(f)
        if rt.length < 1e-3: rt = d.orthogonal()
        rt = rt.normalized() * size * 0.5 * aspect
        s.add(base + d * size * 0.5, rt, d * size * (-0.5 if cell == HANG else 0.5), cell, f, col, shade)

    def done(s):
        K.emit(spraymat(), s.V, s.F, s.N, s.UV, None, s.C); s.__init__()


def tint(col, var=0.15, hue=0.1):
    b = K.lin(col) if isinstance(col, str) else col; v = rnd(1 - var, 1 + var); h = rnd(-hue, hue)
    return (b[0] * v * (1 + h), b[1] * v, b[2] * v * (1 - h * 0.5))


def volume(C0, span, c=None, rr=1.0, lo=0.3, lift=0.3):
    """Shading for cards in a clump at c inside a larger crown at C0."""
    c = c if c is not None else C0
    def f(w):
        o = w - C0; ol = o.length or 1; l = w - c; ll = l.length or 1
        n = ((o / ol) * 0.5 + (l / ll) * 0.5 + UP * lift).normalized()
        return n, lo + (1 - lo) * max(0, min(1, 0.42 + 0.38 * n.y + 0.55 * (ol / span - 0.6) + 0.2 * (ll / rr - 0.6)))
    return f


def limb(m, a, b, r0, r1, bend=0.15, n=6, seg=5, wob=0.0):
    """A tapering curved branch from a to b."""
    a, b = Vector(a), Vector(b); d = b - a; L = d.length
    side = d.orthogonal().normalized()
    mid = a + d * 0.5 + Vector((0, bend * L, 0)) + side * rnd(-wob, wob) * L
    path = K.spline([tuple(a), tuple(a.lerp(mid, 0.6)), tuple(mid), tuple(mid.lerp(b, 0.5)), tuple(b)], 2) if seg > 4 else [tuple(a), tuple(mid), tuple(b)]
    k = len(path) - 1
    tube(m, path, [r0 + (r1 - r0) * (i / k) ** 0.8 for i in range(k + 1)], n)
    return [Vector(p) for p in path]


def tuft(cs, c, rr, n, col, C0, span, cell=CLUSTER, edge=OAK, flat=0.75, lo=0.28):
    """One clump of leaves: a dense heart and sprays reaching outward."""
    sh = volume(C0, span, c, rr, lo); out = (c - C0).normalized()
    for i in range(n):
        d = (_rv() + UP * 0.15).normalized(); k = rr * rnd(0.35, 0.85); o = Vector((d.x, d.y * flat, d.z))
        if i % 3 == 0: cs.puff(c + o * k, d, rr * 1.25, cell, tint(col), sh)
        else: cs.spray(c + o * k * 0.4, (o + out * 0.5 + _rv(0.3)), rr * rnd(0.95, 1.3), edge, tint(col), sh)


def oak(x, y, z, h=12, r=5.5, col='#7c9a48', n=420, trunk=0.5, fork=0.36, lights=0, lcol=('#ffc070', '#ffd8a0', '#ffb060'), ribbon=None, reach=None, bark=None, boughs=(), lo=False):
    """Broad spreading tree: a flared trunk forks into limbs, each carrying branches and leaf clusters.
    reach: (dx, dz) bias of the crown. boughs: world points that a bough must pass over (for hanging things).
    lo: a cheaper tree for the distance."""
    bark = bark or K.M('bark', '#6a5444', tag='oak')
    base = Vector((x, y, z)); top = base + Vector((rnd(-.3, .3), h * fork, rnd(-.3, .3)))
    ph = rnd(0, 6); N = 6 if lo else 12

    def axis(t):
        c = base.lerp(top, t); c.x += math.sin(t * 3 + ph) * 0.12; c.z += math.cos(t * 2.5 + ph) * 0.1; return c

    def rad(t): return trunk * (1.0 - 0.25 * t) * (1 + 0.7 * max(0, 1 - t * 5) ** 2)
    rings = []
    for i in range(9 if not lo else 4):
        t = i / (8 if not lo else 3); c = axis(t); rr = rad(t)
        rings.append([(c.x + math.sin(TAU * j / N) * rr * (1 + 0.22 * max(0, 1 - t * 3) * math.sin(TAU * j / N * 5 + ph)), c.y - 0.2 * (1 - t), c.z + math.cos(TAU * j / N) * rr * (1 + 0.22 * max(0, 1 - t * 3) * math.sin(TAU * j / N * 5 + ph))) for j in range(N)])
    K.loft(bark, rings, cap1=True)
    if ribbon:
        for s in (0,):
            V, Nn, F = [], [], []; M_ = 72
            for i in range(M_ + 1):
                t = 0.14 + 0.78 * i / M_; a = s + i / M_ * TAU * 4.5; c = axis(t); d = Vector((math.sin(a), 0, math.cos(a))); q = c + d * (rad(t) + 0.02)
                V += [tuple(q - UP * 0.07), tuple(q + UP * 0.07)]; Nn += [tuple(d)] * 2
                if i: F.append((2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 1))
            K.emit(P.stuff('cloth'), V, F, Nn, None, ribbon)
    bias = Vector((reach[0], 0, reach[1])) if reach else Vector((0, 0, 0))
    C0 = top + Vector((0, h * 0.28, 0)) + bias * r * 0.3
    tufts = []
    k = 4 if lo else 6; a0 = rnd(0, TAU); seg = 3 if lo else 5
    for b in boughs:
        b = Vector(b); st = axis(0.85); d = b - st; d.y = 0; d.normalize()
        e = b + d * r * 0.3 + UP * 0.5
        mid = st.lerp(b, 0.55) + UP * 0.4
        path = [Vector(p) for p in K.spline([tuple(st), tuple(mid), tuple(b), tuple(e)], 3)]
        tube(bark, path, [trunk * (0.5 - 0.4 * i / (len(path) - 1)) for i in range(len(path))], 7)
        tufts.append((e + UP * 0.9, r * 0.3)); tufts.append((mid.lerp(b, 0.6) + UP * 1.6, r * 0.26))
        for s in (-1, 1):
            e2 = b + Vector((-d.z, 0, d.x)) * s * r * 0.3 + d * 0.5 + UP * 1.0
            limb(bark, b, e2, trunk * 0.16, trunk * 0.05, 0.1, 4, 3); tufts.append((e2 + UP * 0.4, r * 0.24))
    for i in range(k):
        a = a0 + TAU * i / k + rnd(-.3, .3); d = _dir(a, 0)
        st = axis(rnd(0.82, 1.0)) + d * trunk * 0.3
        L = r * rnd(0.62, 0.8) * (1 + 0.35 * d.dot(bias))
        e = top + d * L + Vector((0, h * rnd(0.2, 0.32), 0))
        path = limb(bark, st, e, trunk * 0.55, trunk * 0.14, 0.12, 4 if lo else 7, seg, wob=0.08)
        tufts.append((e + Vector((0, 0.4, 0)), r * (0.42 if lo else 0.3)))
        if lo:
            tufts.append((path[1] + UP * 1.0, r * 0.38)); continue
        for j, f in enumerate((3, 5, 6)):
            s = 1 if j % 2 else -1; q = path[f]
            e2 = q + _dir(a + s * rnd(0.5, 0.9), rnd(0.15, 0.6)) * r * rnd(0.3, 0.42)
            limb(bark, q, e2, trunk * 0.2, trunk * 0.05, 0.1, 4, 3)
            tufts.append((e2, r * rnd(0.22, 0.3)))
    for i in range(3):
        a = a0 + i * 2.1; e = top + _dir(a, 1.15) * h * (0.9 - fork)
        path = limb(bark, top - Vector((0, 0.3, 0)), e, trunk * 0.45, trunk * 0.1, 0.03, 4 if lo else 6, seg, wob=0.1)
        tufts.append((e, r * 0.32)); tufts.append((path[len(path) // 2 + 1] + _dir(a, 0.2) * r * 0.25, r * 0.28))
    cs = Cards(); per = max(5, n // len(tufts)); base_c = K.lin(col)
    for c, rr in tufts:
        K.blob(core(), c.x, c.y, c.z, rr * 0.55, (1, 0.75, 1), 0.4, sub=1, under=0.5)
        tuft(cs, c, rr, per, tint(base_c, 0.08, 0.06), C0, r * 1.05)
    cs.done()
    lamp = K.lamp('fairy', 5.0)
    for _ in range(lights):
        c, rr = R.choice(tufts); d = Vector((R.gauss(0, 1), R.gauss(-0.45, 0.6), R.gauss(0, 1))).normalized()
        p = c + Vector((d.x, d.y * 0.75, d.z)) * rr * rnd(1.0, 1.3)
        K.bulb(lamp, p.x, p.y, p.z, rnd(0.06, 0.1), R.choice(lcol))
    return tufts


def rose(x, y, z, r, col, nrm=(0, 1, 0), m=None):
    """A cupped bloom: two whorls of petals around a darker heart."""
    m = m or P.stuff('matte'); n = Vector(nrm).normalized(); t1 = n.orthogonal().normalized(); t2 = n.cross(t1); c = Vector((x, y, z))
    base = Vector(K.lin(col)); V, N, C, F = [], [], [], []
    ph = rnd(0, TAU)
    # a domed head: outer petals turn down, inner ones cup around the heart
    k = 10; V.append(tuple(c + n * r * 0.35)); N.append(tuple(n)); C.append(tuple(base * 0.45))
    for ring, (rr, hh, g) in enumerate(((0.5, 0.5, 0.85), (0.85, 0.3, 1.05), (1.0, -0.1, 0.7))):
        for i in range(k):
            a = ph + ring * 0.3 + TAU * i / k; d = t1 * math.cos(a) + t2 * math.sin(a); tip = i % 2 == 0
            V.append(tuple(c + d * r * rr * (1.08 if tip else 0.9) + n * r * (hh + (0.08 if tip else -0.05))))
            N.append(tuple((n * (1 - ring * 0.4) + d * (0.3 + ring * 0.5)).normalized())); C.append(tuple(min(1, v * g * (1.05 if tip else 0.85)) for v in base))
    for i in range(k):
        j = (i + 1) % k; F.append((0, 1 + i, 1 + j))
        for ring in range(2):
            o = 1 + ring * k; F.append((o + i, o + k + i, o + k + j, o + j))
    with small(): K.emit(m, V, F, N, None, None, C)


def posy(x, y, z, r, cols=ROSES, n=None, trail=0.0, leaf='#5e8438'):
    """A full arrangement of blooms over foliage; `trail` lets sprays hang down."""
    c = Vector((x, y, z)); cs = Cards(); sh = volume(c, r, c, r, 0.4)
    K.blob(core(), x, y, z, r * 0.7, (1, 0.75, 1), 0.3, sub=1)
    for _ in range(int(12 + r * 24)):
        d = (_rv() + UP * 0.3).normalized(); cs.puff(c + Vector((d.x, d.y * 0.75, d.z)) * r * rnd(0.6, 1.0), d, r * 0.95, SMALL, tint(leaf), sh)
    n = n or int(14 + r * 36)
    for i in range(n):
        t = (i + 0.5) / n; yy = 1 - t * 1.15; rr = math.sqrt(max(0, 1 - yy * yy)); a = i * 2.4 + rnd(-.2, .2)
        d = Vector((math.sin(a) * rr, yy, math.cos(a) * rr)); p = c + Vector((d.x, d.y * 0.75, d.z)) * r * rnd(0.95, 1.1)
        col = cols[int(R.random() ** 1.5 * len(cols))]
        if i % 2: cs.puff(p, d, r * 0.8, BLOOM, tint(col, 0.1, 0.03), lambda w: (d, 0.9), 0.3)
        else: rose(p.x, p.y, p.z, r * rnd(0.16, 0.22), col, d)
    for i in range(int(trail * 5)):
        a = TAU * i / 5 + rnd(-.5, .5); d = Vector((math.sin(a), 0, math.cos(a))); L = r * rnd(0.8, 1.5)
        cs.spray(c + d * r * 1.0 - UP * r * 0.1, (-UP + d * 0.3 + _rv(0.2)), L, IVY, tint(leaf), face=d, aspect=0.9)
    cs.done()


def planter(m, x, y, z, s=1.0, cols=None, fill='flowers', trail=1.0):
    """Gadrooned garden urn on a foot."""
    prof = [(0.32, 0), (0.32, 0.07), (0.24, 0.1), (0.13, 0.18), (0.11, 0.28), (0.17, 0.33), (0.13, 0.38), (0.3, 0.44), (0.44, 0.6), (0.48, 0.78), (0.45, 0.9), (0.54, 0.95), (0.55, 1.02), (0.46, 1.02), (0, 0.96)]
    lathe(m, [(r * s, h * s) for r, h in prof], x, y, z, 14)
    with fine():
        for i in range(10):
            a = TAU * i / 10; d = Vector((math.sin(a), 0, math.cos(a)))
            tube(m, [tuple(Vector((x, y + hh * s, z)) + d * rr * s) for rr, hh in ((0.2, 0.4), (0.36, 0.48), (0.46, 0.62), (0.47, 0.7))], [0.03 * s, 0.05 * s, 0.05 * s, 0.02 * s], 4)
    if fill == 'flowers':
        posy(x, y + 1.2 * s, z, 0.52 * s, **({'cols': cols} if cols else {}), trail=trail)
    elif fill == 'cone':
        cypress(x, y + 0.95 * s, z, 2.2 * s, 0.42 * s)
    elif fill == 'ball':
        rod(K.M('bark'), (x, y + s, z), (x, y + 1.6 * s, z), 0.05 * s, 5); shrub(x, y + 1.9 * s, z, 0.5 * s)


def shrub(x, y, z, r, col='#5e8438', n=None, s=(1, 0.85, 1), flowers=None, cs=None, cell=SMALL):
    c = Vector((x, y, z)); n = n or int(14 + r * 30); own = cs is None; cs = cs or Cards(); sh = volume(c, r, c, r, 0.35); pts = []
    K.blob(core(), x, y, z, r * 0.7, s, 0.25, sub=1)
    for _ in range(n):
        d = (_rv() + UP * 0.3).normalized(); k = r * rnd(0.65, 1.0); p = c + Vector((d.x * k * s[0], d.y * k * s[1], d.z * k * s[2])); pts.append((p, d))
        cs.puff(p, d, r * 0.95, cell, tint(col), sh)
    if flowers:
        for p, d in pts[: max(2, n // 4)]:
            cs.puff(p + d * r * 0.25, d, max(0.22, r * 0.5), BLOOM, tint(R.choice(flowers), 0.1, 0.03), lambda w, d=d: (d, 0.85), 0.4)
    if own: cs.done()


def cypress(x, y, z, h=3.0, r=0.6, col='#4e7434'):
    prof = [(0.7, 0), (1, 0.15), (0.95, 0.35), (0.7, 0.6), (0.4, 0.82), (0, 1)]
    lathe(core(), [(a * r * 0.8, b * h * 0.95) for a, b in prof], x, y, z, 8, wob=0.08)
    cs = Cards(); n = int(24 + h * 16)
    for i in range(n):
        t = rnd(0.02, 0.95); a = rnd(0, TAU)
        for (r0, t0), (r1, t1) in zip(prof, prof[1:]):
            if t0 <= t <= t1: rr = (r0 + (r1 - r0) * (t - t0) / (t1 - t0)) * r
        d = Vector((math.sin(a), 0.35, math.cos(a))).normalized(); g = 0.5 + 0.5 * t
        cs.puff(Vector((x + math.sin(a) * rr * 0.9, y + h * t, z + math.cos(a) * rr * 0.9)), d, r * (1.1 - t * 0.5), SMALL, tint(col), lambda w, d=d, g=g: (d, g), 0.5)
    cs.done()


def bed(x0, z0, x1, z1, y=0, h=0.45, kerb=None, cols=('#c8203a', '#e8607a', '#f4ece0', '#e8a0b0'), dens=1.0, tall=1.0):
    """Kerbed flower bed."""
    kerb = kerb or K.M('plaster', '#a39888', tag='trim', grime=0.25, wear=0.3)
    x0, x1 = sorted((x0, x1)); z0, z1 = sorted((z0, z1)); t = 0.16
    for a, b, c, d in ((x0, z0, x1, z0 + t), (x0, z1 - t, x1, z1), (x0, z0 + t, x0 + t, z1 - t), (x1 - t, z0 + t, x1, z1 - t)):
        slab(kerb, a, y, b, c, y + h, d, 0.03, skip='b')
    slab(K.M('dirt'), x0 + t, y, z0 + t, x1 - t, y + h - 0.08, z1 - t, 0, skip='bnsew')
    w, d = x1 - x0 - 2 * t, z1 - z0 - 2 * t; alongx = w > d; L, W = (w, d) if alongx else (d, w)
    rr = min(W * 0.55, 0.8); k = max(1, int(L / (rr * 1.5))); cs = Cards()
    for i in range(k):
        f = (i + 0.5) / k; px = x0 + t + (f * w if alongx else w / 2); pz = z0 + t + (d / 2 if alongx else f * d)
        q = rr * rnd(0.85, 1.2) * tall
        shrub(px + rnd(-.1, .1), y + h + q * 0.3, pz + rnd(-.1, .1), q, R.choice(('#5e8438', '#6a8a3c', '#55783a')), int(18 * dens), (1.15, 0.8, 1.15), cols, cs)
    cs.done()


def hedge_run(x0, z0, x1, z1, h=2.0, y=0, col='#55783a', dens=1.0):
    """Clipped hedge with a soft, broken surface."""
    x0, x1 = sorted((x0, x1)); z0, z1 = sorted((z0, z1))
    slab(core(), x0 + 0.12, y, z0 + 0.12, x1 - 0.12, y + h - 0.12, z1 - 0.12, 0.2, skip='b')
    w, d = x1 - x0, z1 - z0; area = 2 * (w + d) * h + w * d; cs = Cards()
    for _ in range(int(area * 9 * dens)):
        u = rnd(0, area)
        if u < w * d: p, nr = Vector((rnd(x0, x1), y + h - 0.05, rnd(z0, z1))), UP
        elif u < w * d + 2 * w * h:
            s = R.choice((-1, 1)); p, nr = Vector((rnd(x0, x1), y + rnd(0.2, h), z1 - 0.05 if s > 0 else z0 + 0.05)), Vector((0, 0, s))
        else:
            s = R.choice((-1, 1)); p, nr = Vector((x1 - 0.05 if s > 0 else x0 + 0.05, y + rnd(0.2, h), rnd(z0, z1))), Vector((s, 0, 0))
        g = 0.45 + 0.55 * min(1, (p.y - y) / h); sn = (nr + UP * 0.4).normalized()
        cs.puff(p + nr * (0.1 + 0.15 * noise.noise(p * 0.8)), nr, 1.0, SMALL, tint(col), lambda q, sn=sn, g=g: (sn, g), 0.5)
    cs.done()


def ivy(x, y, z, h, w=1.0, yaw=0, col='#4f7034', n=None, hang=False):
    """Ivy climbing (or hanging down) a wall that faces local +Z."""
    with at(x, y, z, yaw):
        cs = Cards(); n = n or int(h * w * 7); F = Vector((0, 0.25, 1)).normalized()
        for s in range(3):
            px = rnd(-w / 3, w / 3); top = h * rnd(0.6, 1.0)
            for i in range(n // 3):
                t = R.random() ** 1.3; spread = w * 0.5 * (1 - t * 0.8)
                p = Vector((px + math.sin(t * 5 + s) * w * 0.2 + R.gauss(0, spread * 0.5), (-t if hang else t) * top, 0.1 + R.random() * 0.15))
                cs.spray(p, Vector((rnd(-0.6, 0.6), -1 if hang else 1, 0.15)), rnd(0.7, 1.2), HANG if hang else IVY, tint(col), lambda q: (F, 0.85), F)
        cs.done()


def garland(a, b, drop=0.5, cols=ROSES, leaf='#5e8438', size=0.45):
    """A swag of leaves and blooms between two points."""
    cs = Cards(); L = math.dist(a, b); n = max(4, int(L / (size * 0.6)))
    for i, p in enumerate(K.sag(a, b, drop, n)):
        p = Vector(p); d = (_rv() + UP * 0.5).normalized()
        cs.puff(p, d, size, SMALL, tint(leaf), lambda q: ((UP + d * 0.5).normalized(), 0.85))
        if cols and i % 3 == 1: cs.puff(p, d, size * 0.6, BLOOM, tint(R.choice(cols), 0.1, 0.03), lambda q: ((UP + d).normalized(), 0.9))
    cs.done()


# ------------------------------------------------------------------ lights
def drop(x, y, z, r, l, col='#ffe6c0', m=None):
    m = m or K.lamp('crystal', 1.2)
    V = [(x, y, z), (x + r, y - l * 0.6, z), (x, y - l * 0.6, z + r), (x - r, y - l * 0.6, z), (x, y - l * 0.6, z - r), (x, y - l, z)]
    N = [(0, 1, 0), (1, 0, 0), (0, 0, 1), (-1, 0, 0), (0, 0, -1), (0, -1, 0)]
    K.emit(m, V, [(0, 2, 1), (0, 3, 2), (0, 4, 3), (0, 1, 4), (5, 1, 2), (5, 2, 3), (5, 3, 4), (5, 4, 1)], N, [(0, 0)] * 6, col)


def crystal(x, y, z, r=0.9, hang=None, tiers=3):
    with small(): _crystal(x, y, z, r, hang, tiers)


def _crystal(x, y, z, r, hang, tiers):
    """Cascading crystal chandelier. (x,y,z) is the widest tier; strands fall to a point below."""
    g = P.gold(); cr = K.lamp('crystal', 1.2); fl = P.flame(); wx = P.wax()
    top = hang if hang is not None else y + r * 2.5
    rod(g, (x, y + r * 0.9, z), (x, top, z), 0.02, 4, cap=False)
    lathe(g, [(0, -r * 1.3), (0.06 * r, -r * 1.1), (0.04 * r, -r * 0.4), (0.12 * r, 0), (0.05 * r, r * 0.3), (0.08 * r, r * 0.7), (0.02, r * 0.95)], x, y, z, 6)
    # upper basket
    for t in range(tiers):
        rr = r * (1 - t * 0.28); yy = y - t * r * 0.42; k = int(12 - t * 3)
        torus(g, x, yy, z, rr, 0.025 * r + 0.008, 16, 3)
        for i in range(k):
            a = TAU * (i + t * 0.5) / k; px, pz = x + math.sin(a) * rr, z + math.cos(a) * rr
            if t == 0 or i % 2 == 0:
                cyl(wx, px, yy, pz, 0.028 * r + 0.01, 0.2 * r, n=4, cap=False)
                lathe(fl, [(0, 0), (0.04 * r, 0.05 * r), (0, 0.17 * r)], px, yy + 0.2 * r, pz, 4, '#ffb860')
            for j in range(3):
                f = (j + 1) / 3.5; q = rr * (1 - f * 0.3)
                drop(x + math.sin(a) * q, yy - j * r * 0.13, z + math.cos(a) * q, 0.035 * r + 0.01, 0.14 * r, '#ffe8c8' if j % 2 else '#ffd8a0', cr)
            if t == 0:
                for j in range(4):
                    f = (j + 0.5) / 4; q = rr * (1 - f) ** 1.3
                    drop(x + math.sin(a) * q, y + f * r * 0.95, z + math.cos(a) * q, 0.03 * r + 0.008, 0.12 * r, '#ffe0b0', cr)
    drop(x, y - r * 1.25, z, 0.08 * r, 0.3 * r, '#fff0d8', cr)


def torchere(x, y, z, h=3.2, s=1.0, arms=9):
    """Tall floor candelabrum with scrolled arms."""
    g = P.gold()
    with at(x, y, z, s=s):
        lathe(g, [(0.36, 0), (0.36, 0.05), (0.26, 0.1), (0.24, 0.16), (0.12, 0.3), (0.1, 0.4), (0.16, 0.5), (0.07, 0.7), (0.05, 1.3), (0.1, 1.4), (0.05, 1.5), (0.04, h - 0.9), (0.09, h - 0.8), (0.05, h - 0.7), (0.14, h - 0.55), (0.05, h - 0.45), (0.05, h - 0.1)], n=10)
        for tier, (rr, yy, k) in enumerate(((0.62, h - 0.5, arms), (0.36, h - 0.22, max(4, arms // 2)))):
            for i in range(k):
                a = TAU * (i + tier * 0.5) / k; ca, sa = math.sin(a), math.cos(a)
                pt = lambda f, dy: (ca * rr * f, yy + dy, sa * rr * f)
                tube(g, K.spline([pt(0.1, -0.12), pt(0.45, -0.3), pt(0.85, -0.2), pt(1, 0)], 2), 0.02, 4)
                lathe(g, [(0.02, -0.02), (0.08, 0.03), (0.03, 0.04)], *pt(1, 0), 6)
                px, py, pz = pt(1, 0.03); P.candle(px, py, pz, 0.2, 0.024, n=4)
                drop(*pt(0.6, -0.3), 0.03, 0.12)
        P.candle(0, h - 0.1, 0, 0.3, 0.035)


def votive(x, y, z, s=1.0):
    """A candle in a little glass cup."""
    lathe(K.lamp('steps', 4.0), [(0.035 * s, 0), (0.045 * s, 0.07 * s), (0, 0.065 * s)], x, y, z, 5, '#c87830')
    lathe(P.flame(), [(0.015 * s, 0.07 * s), (0, 0.13 * s)], x, y, z, 4, '#ffb860')


# ------------------------------------------------------------------ furniture
def cloth_round(m, x, y, z, r, h, hem=0.03, folds=16, amp=0.035, n=96, col=None):
    rings = []; ph = rnd(0, 6)
    for rr, yy, k in ((r * 1.1, hem, 1), (r * 1.07, hem + (h - hem) * 0.4, 0.75), (r * 1.03, h - 0.08, 0.3), (r * 1.0, h - 0.01, 0.05), (r * 0.96, h, 0)):
        rings.append([(x + math.sin(TAU * i / n) * (rr + amp * k * math.sin(i * TAU * folds / n + ph)), y + yy, z + math.cos(TAU * i / n) * (rr + amp * k * math.sin(i * TAU * folds / n + ph))) for i in range(n)])
    K.loft(m, rings, col, cap1=True)


def gala_chair(x, y, z, yaw, seat, m=None, sash=None):
    """Gilded ballroom chair with a curved back."""
    m = m or P.gold(); h = 0.46
    with at(x, y, z, yaw):
        for sx in (-1, 1):
            rod(m, (sx * 0.21, 0, 0.2), (sx * 0.19, h, 0.18), 0.016, 4, r2=0.024, cap=False)
            tube(m, [(sx * 0.22, 0, -0.26), (sx * 0.19, h, -0.18), (sx * 0.19, h + 0.3, -0.22), (sx * 0.17, h + 0.58, -0.28)], 0.02, 4)
        lathe(seat, [(0, -0.03), (0.24, -0.03), (0.26, 0.01), (0.23, 0.05), (0, 0.06)], 0, h, 0, 14, sharp=80)
        with at(0, h + 0.36, -0.235, rx=PI / 2 - 0.15):
            with at(s=(0.85, 1, 1)):
                torus(m, 0, 0, 0, 0.22, 0.022, 16, 4); lathe(seat, [(0, -0.04), (0.21, -0.01), (0.21, 0.01), (0, 0.04)], n=14, sharp=80)
        if sash:
            box(P.stuff('cloth'), 0, h + 0.2, -0.25, 0.3, 0.08, 0.05, 0, sash)


def banquet(x, y, z, r=1.2, cloth=None, over=None, seat=None, chairs=5, seed=0, cols=None):
    """Round table laid for a feast."""
    h = 0.8; cloth = cloth or K.M('fabric', '#cfc6b8', tag='linen', grime=0, wear=0, macro=0.1); seat = seat or K.M('velvet', '#6a2a6a'); g = P.stuff('gloss'); f = P.stuff('food')
    cloth_round(cloth, x, y, z, r, h)
    if over is not None:
        # square overlay with hanging corners
        n = 64; ph = rnd(0, 6); rings = [[], [], []]
        for i in range(n):
            a = TAU * i / n; c = abs(math.cos(2 * a + ph)) ** 3; sa, ca = math.sin(a), math.cos(a)
            rings[0].append((x + sa * (r * 1.1 + 0.04), y + h - 0.16 - 0.36 * c, z + ca * (r * 1.1 + 0.04)))
            rings[1].append((x + sa * (r * 1.06), y + h - 0.04, z + ca * (r * 1.06))); rings[2].append((x + sa * r * 0.97, y + h + 0.012, z + ca * r * 0.97))
        K.loft(over, rings, cap1=True)
    top = y + h + 0.012
    for i in range(chairs):
        a = TAU * i / chairs + seed; sa, ca = math.sin(a), math.cos(a)
        px, pz = x + sa * r * 0.76, z + ca * r * 0.76
        with fine():
            lathe(P.gold(), [(0.15, 0), (0.17, 0.012), (0, 0.01)], px, top, pz, 10); lathe(g, [(0.09, 0.01), (0.13, 0.025), (0, 0.018)], px, top, pz, 10, '#f0ece4')
            P.goblet(x + math.sin(a + 0.28) * r * 0.62, top, z + math.cos(a + 0.28) * r * 0.62, 1.2)
            if R.random() < 0.5: ball(f, px, top + 0.05, pz, 0.05, (1, 0.7, 1), 6, R.choice(('#c08040', '#e8c0c8', '#a03030')))
        d = r + rnd(0.35, 0.75)
        gala_chair(x + sa * d, y, z + ca * d, a + PI + rnd(-.45, .45), seat)
    # centrepiece
    lathe(P.gold(), [(0.14, 0), (0.05, 0.08), (0.035, 0.4), (0.08, 0.45), (0.22, 0.55), (0.24, 0.62), (0, 0.6)], x, top, z, 10)
    posy(x, top + 0.72, z, 0.3, **({'cols': cols} if cols else {}), n=15)
    for i in range(3):
        a = TAU * i / 3 + 0.5; P.candle(x + math.sin(a) * 0.42, top, z + math.cos(a) * 0.42, rnd(0.15, 0.28), 0.03, n=5)
    P.bottle(x + 0.3, top, z - 0.4, 1.1)


def fruit(x, y, z, s=1.0):
    f = P.stuff('food'); lathe(P.gold(), [(0.1 * s, 0), (0.04 * s, 0.08 * s), (0.25 * s, 0.16 * s), (0.27 * s, 0.2 * s), (0, 0.15 * s)], x, y, z, 12)
    for lvl, (k, rr) in enumerate(((7, 0.17), (4, 0.09), (1, 0))):
        for i in range(k):
            a = TAU * i / k + lvl; ball(f, x + math.sin(a) * rr * s, y + (0.24 + lvl * 0.1) * s, z + math.cos(a) * rr * s, 0.075 * s, n=6, col=R.choice(('#b02a20', '#d88a20', '#8aa030', '#6a2a5a', '#c8b040')))


def buffet(x, y, z, L, yaw=0, cloth=None, over=None, kind=0):
    """Long dressed table against a wall; the front faces local +Z."""
    cloth = cloth or K.M('linen', '#cfc6b8'); h = 0.9; d = 1.1
    with at(x, y, z, yaw):
        box(cloth, 0, h / 2, 0, L, h, d, 0.02, skip='b')
        K.grid(cloth, lambda u, v: ((u - 0.5) * L, v * h, d / 2 + 0.03 + 0.03 * math.sin(u * L * 14) * (1 - v * 0.7)), int(L * 10), 1, uv=(L, h))
        if over is not None:
            k = max(1, round(L / 1.6))
            for i in range(k):
                a = -L / 2 + L * i / k; P.swag(over, (a, h, d / 2 + 0.08), (a + L / k, h, d / 2 + 0.08), 0.2, 0.22)
                rose(a, h - 0.08, d / 2 + 0.12, 0.1, '#e8c060', (0, 0, 1))
        if kind == 0: P.cake(0, h, 0, 0.9, 4, '#efe6dc', '#d87a90')
        else: posy(0, h + 0.45, 0, 0.42, n=18)
        for q in (-1, 1):
            torchere(q * (L / 2 - 0.4), h, -0.1, 1.8, 0.45, 5)
            with fine(): _laid(q, L, h)


def _laid(q, L, h):
    fruit(q * L * 0.24, h, -0.1)
    for k in range(5): P.goblet(q * (0.75 + (k % 3) * 0.16), h, 0.25 + (k // 3) * 0.14, 1.2)
    P.bottle(q * (L * 0.24 + 0.45), h, -0.3, 1.2); P.bottle(q * (L * 0.24 + 0.58), h, -0.15, 1.2, '#5a1a20')
    for k in range(4): lathe(P.stuff('gloss'), [(0.1, 0), (0.15, 0.02), (0, 0.015)], q * (L * 0.24), h + k * 0.022, 0.33, 10, '#f0ece4')


def candle_rail(m, a, b, h=0.8, gap=0.9):
    """Low balustrade carrying a row of votives."""
    P.balustrade(m, a, b, h, 0.4, 0.28, 3.0, 5)
    L = math.dist(a, b); k = int(L / gap)
    for i in range(k):
        t = (i + 0.5) / k; votive(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + h + 0.01, a[2] + (b[2] - a[2]) * t, 1.3)


# ------------------------------------------------------------------ distance
def palace(x, y, z, s=1.0, yaw=0, wall='#8a8494', roof='#3a4064', lit=0.8, seed=3, glow=3.0):
    """A many-spired palace for distant views, about 70 m wide and 80 m tall at s=1, its front toward local +Z."""
    import random
    rr = random.Random(seed)
    wm = K.M('stone_castle', wall, tag='far', noEdges=True, scale=5); rm = K.M('roof_slate', roof, tag='far', noEdges=True, scale=5)
    L = K.lamp('farwin', glow)
    wins = ('#ffb050', '#ffc870', '#ffa040', '#ffd890')

    def spire(tx, ty, tz, r, h, n=10):
        cyl(wm, tx, ty, tz, r, h, r * 0.94, n, cap=False)
        lathe(wm, [(r * 0.94, h - r * 0.6), (r * 1.25, h - r * 0.2), (r * 1.25, h + r * 0.3), (r, h + r * 0.3)], tx, ty, tz, n)
        rh = r * rr.uniform(3.2, 4.6)
        lathe(rm, [(r * 1.35, h + r * 0.2), (r * 0.9, h + rh * 0.25), (r * 0.45, h + rh * 0.55), (r * 0.12, h + rh * 0.85), (0, h + rh)], tx, ty, tz, n)
        rod(P.gold(), (tx, ty + h + rh * 0.95, tz), (tx, ty + h + rh + r * 0.8, tz), r * 0.06, 3, cap=False)
        for k in range(int(h / (r * 1.3))):
            wy = ty + 3 + k * r * 1.3
            if wy > ty + h - 3: break
            for j in range(3):
                if rr.random() > lit: continue
                a = (j - 1) * 0.8 + rr.uniform(-.2, .2)
                with at(tx + math.sin(a) * r, wy, tz + math.cos(a) * r, a):
                    prism(L, K.arch(r * 0.22, r * 0.6, 3), 0.1, 0.1, rr.choice(wins))

    def hall(tx, ty, tz, w, d, h, rh):
        box(wm, tx, ty + h / 2, tz, w, h, d, 0, skip='b')
        P.hip_roof(rm, w, d, rh, ty + h, 0.6, tx, tz)
        rows = max(1, int(h / 6)); cols = max(1, int(w / 3.6))
        for i in range(rows):
            for j in range(cols):
                if rr.random() > lit: continue
                wx = tx - w / 2 + (j + 0.5) * w / cols; wy = ty + 2 + i * (h - 2) / rows
                prism(L, K.arch(1.0, min(3.0, (h - 2) / rows * 0.55), 3, wy, wx), tz + d / 2 + 0.1, tz + d / 2 + 0.1, rr.choice(wins))
    with at(x, y, z, yaw, s):
        hall(0, 0, 8, 64, 12, 14, 6); hall(0, 0, -4, 40, 16, 26, 9); hall(0, 0, -10, 22, 14, 38, 10)
        for q in (-1, 1):
            hall(q * 26, 0, -2, 14, 14, 20, 7)
            spire(q * 33, 0, 12, 4.5, 26); spire(q * 20, 0, 6, 4, 36); spire(q * 11, 10, 2, 3.2, 38); spire(q * 16, 0, 15, 2.6, 22)
            spire(q * 6, 30, -4, 2.4, 22, 8); spire(q * 27, 10, -8, 3, 30); spire(q * 40, 0, 4, 3, 18, 8); spire(q * 8, 0, 15, 2.2, 20, 8)
        spire(0, 30, -10, 5.5, 26, 12); spire(0, 20, 4, 3.5, 24)
        prism(L, K.arch(5, 9, 6), 14.2, 14.2, '#ffc060')
        prism(L, K.circle(2.4, 12, 0, 20), 4.2, 4.2, '#ffd890')
        # warm light washing the foot of the walls
        for i in range(16):
            wx = -30 + i * 4; K.bulb(L, wx, 1.5, 16, 0.5, '#ffa040')
