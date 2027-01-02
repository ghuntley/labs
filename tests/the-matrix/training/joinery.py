"""Sawn members and tinted surfaces for the training builds.

`tints()` draws several colours of one scanned surface in a single draw call. `member()` builds a
squared timber whose grain runs along its length, each piece with its own stretch of grain and tone."""
from parts import *


def tints(k, sid, tag, colours, **kw):
    """{name: '#rrggbb'} -> {name: material}. All share one scanned material through vertex colours."""
    C = {n: mxb._hex(h) for n, h in colours.items()}
    top = [max(c[i] for c in C.values()) for i in range(3)]
    base = SC(sid, tag, tint='#' + ''.join(f'{min(255, round(v ** (1 / 2.2) * 255)):02x}' for v in top), vcol=1, **kw)
    out = {}
    for n, c in C.items():
        s = mxb.mat(f'alias_{tag}_{n}', colours[n]); k.alias[s.name] = (base, tuple(c[i] / top[i] for i in range(3))); out[n] = s
    return out


def paints(k, base, tag, colours):
    """The same for a plain or runtime material that carries `vcol`."""
    base['vcol'] = 1; out = {}
    for n, h in colours.items():
        s = mxb.mat(f'alias_{tag}_{n}', h); k.alias[s.name] = (base, tuple(mxb._hex(h)[:3])); out[n] = s
    return out


def _tone(k, mat, var):
    base, c = k.alias.get(mat.name, (mat, (1, 1, 1)))
    g = 1 - var * k.q.random(); w = (k.q.random() - .5) * var * .6
    return base, (min(1, c[0] * g * (1 + w)), min(1, c[1] * g), min(1, c[2] * g * (1 - w)))


def member(k, mat, x, y, z, sx, sy, sz, bev=0.0, var=0.18, axis=None, skip='', seg=0, ends=True):
    """Box centred at x, y, z with grain along its longest side (or `axis` 0..2). `skip` drops faces:
    any of 'xX yY zZ' (lower case for the negative side). `seg` splits it along its length."""
    D = (sx, sy, sz); C = (x, y, z)
    ax = max(range(3), key=lambda i: D[i]) if axis is None else axis
    base, col = _tone(k, mat, var)
    ou, ov = k.q.random() * 3, k.q.random() * 3
    b = min(bev, min(D) * 0.3)
    H = [d / 2 for d in D]
    o1, o2 = [i for i in range(3) if i != ax]
    V_, F, U, N = [], [], [], []

    def P(a, p, q):
        v = [0, 0, 0]; v[ax] = C[ax] + a; v[o1] = C[o1] + p; v[o2] = C[o2] + q; return tuple(v)

    def Nn(a, p, q):
        v = [0, 0, 0]; v[ax] = a; v[o1] = p; v[o2] = q; return tuple(v)
    h1, h2, L = H[o1], H[o2], H[ax]
    # handedness of (o1, o2, ax)
    right = (ax == 2) or (ax == 0)
    if b > 0:
        ring = [((h1, -h2 + b), (1, 0)), ((h1, h2 - b), (1, 0)), ((h1 - b, h2), (0, 1)), ((-h1 + b, h2), (0, 1)),
                ((-h1, h2 - b), (-1, 0)), ((-h1, -h2 + b), (-1, 0)), ((-h1 + b, -h2), (0, -1)), ((h1 - b, -h2), (0, -1))]
    else:
        ring = [((h1, -h2), (1, 0)), ((h1, h2), (1, 0)), ((h1, h2), (0, 1)), ((-h1, h2), (0, 1)),
                ((-h1, h2), (-1, 0)), ((-h1, -h2), (-1, 0)), ((-h1, -h2), (0, -1)), ((h1, -h2), (0, -1))]
    names = 'xyz'
    def dropped(n):
        i = o1 if n[0] else o2; s = n[0] or n[1]
        return (names[i].upper() if s > 0 else names[i]) in skip
    n_seg = max(1, seg)
    run = 0.0
    for i in range(8):
        (p0, n0), (p1, n1) = ring[i], ring[(i + 1) % 8]
        w = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        if w < 1e-6: continue
        if dropped(n0) or (n0 != n1 and dropped(n1)): run += w; continue
        o = len(V_)
        for s in range(n_seg + 1):
            a = -L + 2 * L * s / n_seg
            V_ += [P(a, *p0), P(a, *p1)]; U += [(ou + run, ov + a), (ou + run + w, ov + a)]
            N += [Nn(0, *n0), Nn(0, *n1)]
        for s in range(n_seg):
            q = (o + 2 * s, o + 2 * s + 1, o + 2 * s + 3, o + 2 * s + 2)
            F.append(q if right else q[::-1])
        run += w
    if ends:
        pts = [r[0] for r in (ring if b > 0 else ring[::2])]
        for s in (-1, 1):
            if (names[ax].upper() if s > 0 else names[ax]) in skip: continue
            o = len(V_)
            V_ += [P(s * L, *p) for p in pts]; U += [(ou + p[0], ov + p[1]) for p in pts]; N += [Nn(s, 0, 0)] * len(pts)
            f = tuple(range(o, o + len(pts)))
            F.append(f if (s > 0) == right else f[::-1])
    k.add(base, V_, F, b > 0, U, nrm=N if b > 0 else None, col=[col] * len(V_))


def post(k, mat, x, y0, z, w, h, d=None, **kw):
    """Upright member standing on y0."""
    member(k, mat, x, y0 + h / 2, z, w, h, d or w, axis=1, **kw)


def run_x(k, mat, x0, x1, y, z, h, d, **kw):
    member(k, mat, (x0 + x1) / 2, y, z, abs(x1 - x0), h, d, axis=0, **kw)


def run_z(k, mat, x, y, z0, z1, w, h, **kw):
    member(k, mat, x, y, (z0 + z1) / 2, w, h, abs(z1 - z0), axis=2, **kw)


def brace(k, mat, a, b, w, d=None, **kw):
    """Member from a to b."""
    with k.along(a, b) as l: member(k, mat, 0, l / 2, 0, w, l, d or w, axis=1, **kw)


def lath(k, mat, x, y, z, w, h, t=0.02, var=0.2, back=False):
    """Thin bar on a wall facing +Z: a ridged front that catches light along both edges, four triangles."""
    base, col = _tone(k, mat, var); ou, ov = k.q.random() * 3, k.q.random() * 3
    if h >= w:
        v = [(x - w / 2, y - h / 2, z), (x, y - h / 2, z + t), (x + w / 2, y - h / 2, z), (x - w / 2, y + h / 2, z), (x, y + h / 2, z + t), (x + w / 2, y + h / 2, z)]
        F = [(0, 1, 4, 3), (1, 2, 5, 4)]; U = [(ou + i % 3 * w / 2, ov + (i // 3) * h) for i in range(6)]
        B = (0, 3, 5, 2)
    else:
        v = [(x - w / 2, y - h / 2, z), (x - w / 2, y, z + t), (x - w / 2, y + h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y, z + t), (x + w / 2, y + h / 2, z)]
        F = [(0, 3, 4, 1), (1, 4, 5, 2)]; U = [(ou + i % 3 * h / 2, ov + (i // 3) * w) for i in range(6)]
        B = (0, 2, 5, 3)
    if back: F.append(B)
    k.add(base, v, F, False, U, col=[col] * 6)


def sheet(k, mat, x, y, z, w, h, nx=1, ny=1, shade=None, uv0=(0, 0)):
    """Flat wall facing +Z, subdivided so that `shade(u, v)` can darken corners through vertex colours."""
    base, c = k.alias.get(mat.name, (mat, (1, 1, 1)))
    V_, U, C, F = [], [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx, j / ny; px, py = x - w / 2 + u * w, y - h / 2 + v * h
            V_.append((px, py, z)); U.append((uv0[0] + px, uv0[1] + py))
            s = shade(u, v) if shade else 1; s = s if isinstance(s, tuple) else (s, s, s)
            C.append((c[0] * s[0], c[1] * s[1], c[2] * s[2]))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i; F.append((a, a + 1, a + nx + 2, a + nx + 1))
    k.add(base, V_, F, False, U, col=C)


def floor_sheet(k, mat, x0, z0, x1, z1, y, nx=1, nz=1, shade=None, uv=None):
    """Flat floor facing +Y. shade(x, z); uv(x, z)."""
    base, c = k.alias.get(mat.name, (mat, (1, 1, 1)))
    V_, U, C, F = [], [], [], []
    for j in range(nz + 1):
        for i in range(nx + 1):
            px, pz = x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz
            V_.append((px, y, pz)); U.append(uv(px, pz) if uv else (px, pz))
            s = shade(px, pz) if shade else 1; s = s if isinstance(s, tuple) else (s, s, s)
            C.append((c[0] * s[0], c[1] * s[1], c[2] * s[2]))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i; F.append((a, a + nx + 1, a + nx + 2, a + 1))
    k.add(base, V_, F, False, U, col=C)


def sweep(k, mat, pts, prof, n=8, up=(0, 0, 1), cap=True, twist=0.0, lobes=0, depth=0.0):
    """Sweep an oval section along a path. prof(u) -> (half width across `up`, half depth along `up`).
    `lobes` with `twist` turns per path gives laid rope."""
    P = [V(p) for p in pts]; U = V(up); rings = []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        b = U - t * U.dot(t)
        if b.length < 1e-4: b = t.orthogonal()
        b.normalize(); a = b.cross(t); u = i / (len(P) - 1); rw, rd = prof(u)
        R = []
        for j in range(n):
            th = TAU * j / n; m = 1 - depth * (0.5 + 0.5 * math.cos(lobes * (th - twist * TAU * u))) if lobes else 1
            R.append(p + a * (math.cos(th) * rw * m) + b * (math.sin(th) * rd * m))
        rings.append(R)
    k.loft(mat, rings, True, True, cap)


def leafblade(k, mat, base, d, L, w, droop=0.3, roll=0.0, seg=4, fold=0.25):
    """Oval leaf from `base` toward `d`, folded along its midrib and arching over."""
    base, d = V(base), V(d).normalized()
    s = d.cross(V((0, 1, 0)))
    if s.length < 1e-3: s = V((1, 0, 0))
    s.normalize(); nrm = s.cross(d)
    s, nrm = s * math.cos(roll) + nrm * math.sin(roll), nrm * math.cos(roll) - s * math.sin(roll)

    def f(u, v):
        hw = w * 0.5 * math.sin(PI * min(0.999, max(0.02, v)) ** 0.8); x = (u - 0.5) * 2
        c = base + d * (L * v) - V((0, droop * L * v * v, 0))
        return tuple(c + s * (x * hw) + nrm * (abs(x) * hw * fold))
    k.grid(mat, f, 2, seg, True)
