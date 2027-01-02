from core import *
from mats import *
import mats, draw
from draw import text, Canvas, dial, document, plate, stripes
from core import scan as model
import core

def crate(p, w, h, d, wood=None, frame=None, t=0.02, b=0.08, diag=True, slats=0, metal=None, seed=0):
    """Plank crate standing on y=0, centred."""
    wood = wood or W('#9a7a52', 'raw'); frame = frame or wood;
    hw, hd = w / 2, d / 2; e = min(0.006, t * 0.3)
    n = slats or max(2, round(h / 0.16))
    # core and planks
    p.box(FLAT('#2a2018', 0.9, dens=0.3), -hw + t, t, -hd + t, hw - t, h - t, hd - t, 0)
    ph = h / n
    for i in range(n):
        y0 = i * ph + 0.002; y1 = (i + 1) * ph - 0.002
        for s in (-1, 1):
            p.box(wood, -hw + t * 0.5, y0, s * (hd - t * 1.6) - t / 2, hw - t * 0.5, y1, s * (hd - t * 1.6) + t / 2, e)
            p.box(wood, s * (hw - t * 1.6) - t / 2, y0, -hd + t, s * (hw - t * 1.6) + t / 2, y1, hd - t, e)
    m = max(2, round(d / 0.16)); pw = d / m
    for i in range(m):
        p.box(wood, -hw + t, h - t * 2.1, -hd + i * pw + 0.002, hw - t, h - t * 1.1, -hd + (i + 1) * pw - 0.002, e)
    p.box(wood, -hw + t, 0, -hd + t, hw - t, t, hd - t, 0)
    for s in (-1, 1):
        z0, z1 = sorted((s * hd, s * (hd - t * 1.2)))
        for x in (-1, 1): p.box(frame, x * hw - (b if x > 0 else 0), 0, z0, x * hw + (0 if x > 0 else b), h, z1, e)
        for y in (0, h - b): p.box(frame, -hw + b, y, z0, hw - b, y + b, z1, e)
        if diag: p.beam(frame, ((-hw + b) * s, b, s * (hd - t * 0.6)), ((hw - b) * s, h - b, s * (hd - t * 0.6)), b * 0.85, t * 1.1, e, up=(0, 0, 1))
        x0, x1 = sorted((s * hw, s * (hw - t * 1.2)))
        for z in (-1, 1): p.box(frame, x0, 0, z * (hd - t * 1.2) - (b if z > 0 else 0), x1, h, z * (hd - t * 1.2) + (0 if z > 0 else b), e)
        for y in (0, h - b): p.box(frame, x0, y, -hd + t * 1.2 + b, x1, y + b, hd - t * 1.2 - b, e)
        p.box(frame, s * hw - (b if s > 0 else 0), h - t * 1.2, -hd + t * 1.2, s * hw + (0 if s > 0 else b), h, hd - t * 1.2, e)
        p.box(frame, -hw + b, h - t * 1.2, s * (hd - t * 1.2) - (b if s > 0 else 0), hw - b, h, s * (hd - t * 1.2) + (0 if s > 0 else b), e)
    if metal:
        for sx in (-1, 1):
            for sz in (-1, 1):
                for y in (0.0, h - b * 1.1):
                    p.box(metal, sx * (hw + 0.003) - (b * 1.1 if sx > 0 else 0), y - 0.002, sz * (hd + 0.003) - 0.003, sx * (hw + 0.003) + (0 if sx > 0 else b * 1.1), y + b * 1.1, sz * (hd + 0.003) + 0.003, 0.002)
                    p.box(metal, sx * (hw + 0.003) - 0.003, y - 0.002, sz * (hd + 0.003) - (b * 1.1 if sz > 0 else 0), sx * (hw + 0.003) + 0.003, y + b * 1.1, sz * (hd + 0.003) + (0 if sz > 0 else b * 1.1), 0.002)

def sack(p, mat, w, h, d, seed=0, n=14):
    """Slumped filled sack lying on y=0."""
    g = superellipsoid(w, h, d, 0.55, 0.35, n * 2, n)
    def f(P):
        x, y, z = P[:, 0] / (w / 2), P[:, 1] / (h / 2), P[:, 2] / (d / 2)
        pinch = 1 - 0.35 * np.abs(x) ** 3
        P[:, 1] = y * pinch * h / 2; P[:, 1] = np.maximum(P[:, 1], -h * 0.32)
        P[:, 2] *= 1 + 0.06 * np.abs(x) ** 4
        P[:, 1] += (fbm(P, 9, 3, seed) - 0.5) * h * 0.25 + h * 0.32
        return P
    return p.add(mat, deform(g, f))

def coil(p, mat, x, y, z, R, r, turns=5, layers=2, seed=0):
    """A coil of rope lying flat."""
    n = turns * layers * 20; t = np.linspace(0, turns * layers, n)
    lay = np.floor(t / turns); k = (t % turns) / turns; k = np.where(lay % 2, 1 - k, k)
    rad = R * (0.55 + 0.45 * k) + 0.01 * np.sin(t * 5 + seed)
    a = t * TAU; P = np.c_[x + np.cos(a) * rad, y + r + t / turns * r * 1.7, z + np.sin(a) * rad]
    p.rope(mat, P, r, 6)

def chain(p, mat, a, b, r=0.02, w=0.006, sag=0.0):
    a, b = A(a), A(b); L = np.linalg.norm(b - a); n = max(2, int(L / (r * 2.6)))
    path = catenary(a, b, sag, n)
    link = [(math.cos(t) * r + (r * 0.7 if math.cos(t) > 0 else -r * 0.7), math.sin(t) * r) for t in np.linspace(0, TAU, 11)[:-1] + 0.3]
    for i in range(n):
        c = (path[i] + path[i + 1]) / 2; M = align(c, path[i + 1] + (path[i + 1] - path[i])) @ Rz(PI / 2 * (i % 2))
        p.add(mat, tube([(y, 0, x) for x, y in link], w, 5, loop=True), M)

def gauge(p, x, y, z, r, face, rim=None, needle=None, depth=None, ry=0.0):
    """Round gauge facing +z (after ry)."""
    rim = rim or BRASS(); depth = depth or r * 0.5
    with p.at(x, y, z, ry):
        p.lathe(rim, 0, 0, 0, [(0, 0), (r * 0.95, 0), (r, depth * 0.2), (r, depth * 0.8), (r * 1.06, depth * 0.85), (r * 1.06, depth), (r * 0.92, depth * 1.05), (r * 0.9, depth * 0.8)], 28, axis='z', angle=45)
        g = disc(r * 0.92, 28).xf(Rx(PI / 2)); g.UV = np.c_[g.P[:, 0] / (r * 1.84) + 0.5, g.P[:, 1] / (r * 1.84) + 0.5]
        p.add(Surf('image', '#ffffff', 0.35, img=srgb2lin(face[..., :3]), dens=2.5, noedge=True, g=0.2), g, T(0, 0, depth * 0.8))

def pie(p, r=0.13, n=48, lo=False, seed=0, tin=True):
    """Custard cream pie in a fluted tin, centred on the origin, about r*0.5 tall."""
    h = r * 0.36; y0 = -h * 0.6
    crust = Surf('custom', f=_crust, noedge=True); cream = Surf('custom', f=_cream, noedge=True)
    a = np.linspace(0, TAU, n + 1); fl = 18
    def rev(prof, amp, crimp=0.0):
        prof = A(prof); R_, Y_ = prof[:, 0:1] * r, prof[:, 1:2] * h + y0; am = A(amp)[:, None]
        w = np.sin(a * fl)[None]
        rr = R_ * (1 + 0.035 * w * am); yy = Y_ + crimp * h * np.sin(a * fl + 1.2)[None] * am
        P = np.stack([rr * np.sin(a), np.broadcast_to(yy, rr.shape), rr * np.cos(a)], -1)
        return grid(P)
    if tin:
        p.add(STEEL(c='#b0aca4', r=0.35, tarnish=0.3, dirt=0.3, size=0.3), rev([(0, 0), (0.78, 0), (0.8, 0.05), (0.97, 0.8), (1.04, 0.86), (1.04, 0.92)], [0, 0, 0.3, 1, 1, 1]))
    p.add(crust, rev([(1.0, 0.85), (1.06, 0.98), (1.03, 1.14), (0.95, 1.2), (0.86, 1.1), (0.82, 0.95)], [1, 1, 1, 1, 0.7, 0.3], 0.07))
    # piped cream: a swirl of rings
    k = 8 if lo else 16; t = np.linspace(0, 1, k)
    prof = [(0.86 * (1 - u) ** 0.9, 0.98 + 0.75 * np.sin(u * PI / 2) ** 1.2) for u in t]
    prof = A(prof); R_, Y_ = prof[:, 0:1] * r, prof[:, 1:2] * h + y0
    sw = np.sin(a[None] * 9 + t[:, None] * 9) ; ring = np.sin(t[:, None] * PI * 7)
    amp = (0.05 * sw + 0.06 * ring) * np.sin(np.minimum(t, 0.97) * PI)[:, None] ** 0.5
    rr = R_ * (1 + amp); yy = Y_ + amp * h * 1.2
    P = np.stack([rr * np.sin(a), yy, rr * np.cos(a)], -1)
    g = grid(P); X = np.zeros((len(g.P), 4)); X[:, 0] = np.repeat(t, n + 1); X[:, 1] = np.broadcast_to(amp, rr.shape).ravel() * 8
    p.add(cream, g, X=X)

def _crust(X, o):
    n = fbm(X.P, 60, 4, 3); f = fbm(X.P, 400, 2, 4); up = ss(0.2, 0.9, X.N[:, 1])
    c = mix(C('#c98a3e'), C('#8a4a18'), np.clip(up * 0.6 + (n - 0.5) * 1.5, 0, 1))
    c1, _, cid = cells(X.P, 250, 2); bl = ss(0.4, 0.1, c1) * (cid > 0.7)
    o.set(c=c * (0.85 + 0.3 * f)[:, None], r=0.55 + (f - 0.5) * 0.3 - bl * 0.2, h=(n * 0.002 + f * 0.0006 + bl * 0.001))
def _cream(X, o):
    n = fbm(X.P, 50, 3, 7); ridge_ = X.X[:, 1]
    c = mix(C('#e8c878'), C('#f6ecd2'), ss(-0.3, 0.5, ridge_ + (n - 0.5)))
    c = mix(c, C('#c88a40'), ss(0.75, 1.0, X.X[:, 0]) * 0.5 * ss(0.4, 0.7, n))   # lightly browned peak
    o.set(c=c, r=0.32 + (n - 0.5) * 0.15, h=n * 0.0015)
