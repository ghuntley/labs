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

def pie(p, r=0.13, n=48, lo=False, seed=0, tin=True, share=None):
    """Custard pie heaped with piped cream in a fluted tin, centred on the origin, about r*0.6 tall.
    share: a key under which every pie of one prop reuses the same texels."""
    h = r * 0.36; y0 = -h * 0.6; k = r / 0.13
    crust = Surf('custom', f=_crust, noedge=True, k=k); cream = Surf('custom', f=_cream, noedge=True, k=k); cust = Surf('custom', f=_custard, noedge=True, k=k)
    a = np.linspace(0, TAU, n + 1); fl = 16 if not lo else 12
    sh = lambda s: None if share is None else f'{share}{s}'
    def put(mat, g, s, X=None):
        p.add(mat, g, X=X, L=g.P / k, keepuv=share is not None or None, share=sh(s))
    def rev(prof, amp, crimp=0.0, wob=0.0):
        prof = A(prof); R_, Y_ = prof[:, 0:1] * r, prof[:, 1:2] * h + y0; am = A(amp)[:, None]
        w = np.sin(a * fl)[None]
        irr = 1 + wob * (np.sin(a * 3 + 1) * 0.5 + np.sin(a * 5 + 2) * 0.3)[None]
        rr = R_ * (1 + 0.03 * w * am) * irr; yy = Y_ + crimp * h * np.sin(a * fl + 1.4)[None] * am
        P = np.stack([rr * np.sin(a), np.broadcast_to(yy, rr.shape), rr * np.cos(a)], -1)
        return grid(P)
    if tin:
        pr = [(0, 0), (0.76, 0), (0.8, 0.06), (0.96, 0.78), (1.03, 0.84), (1.04, 0.9), (1.0, 0.92)] if not lo else [(0.78, 0), (0.96, 0.78), (1.04, 0.88)]
        put(STEEL(c='#b4b0a8', r=0.32, tarnish=0.25, dirt=0.25, size=0.3), rev(pr, [0, 0, 0.3, 1, 1, 1, 1] if not lo else [0, 1, 1]), 't')
    pr = [(0.99, 0.86), (1.07, 0.98), (1.08, 1.12), (1.02, 1.26), (0.93, 1.28), (0.86, 1.16), (0.83, 1.0)] if not lo else [(1.0, 0.86), (1.08, 1.06), (0.98, 1.28), (0.84, 1.05)]
    put(crust, rev(pr, [0.8, 1, 1, 1, 0.9, 0.6, 0.3] if not lo else [0.8, 1, 1, 0.4], 0.07, 0.01), 'c')
    # custard filling
    put(cust, rev([(0.86, 1.04), (0.7, 1.1), (0.4, 1.14), (0, 1.15)] if not lo else [(0.86, 1.04), (0.5, 1.12), (0, 1.15)], [0] * (3 if lo else 4)), 'f')
    # whipped cream heaped on and swirled with a spoon
    m = 10 if lo else 22; t = np.linspace(0, 1, m + 1)[:, None]; A_ = a[None]
    rr = r * 0.74 * np.cos(t * PI / 2) ** 0.8
    sw = A_ * 5 + t * 11 + 0.8 * np.sin(A_ * 2 + 1)
    fold = (0.5 + 0.5 * np.sin(sw)) ** 1.5; fold2 = 0.5 + 0.5 * np.sin(A_ * 11 - t * 17)
    env_ = np.sin(np.clip(t * 1.1 + 0.05, 0, 1) * PI) ** 0.7
    lump = 0.06 * np.sin(A_ * 3 + t * 5 + 0.5) + 0.04 * np.sin(A_ * 7 - t * 3)
    rr = rr * (1 + (0.08 * (fold - 0.5) + lump) * env_) + 1e-4
    yy = y0 + h * (1.08 + 1.0 * np.sin(t * PI / 2) ** 1.3 + 0.35 * t ** 6 + (0.22 * (fold - 0.5) + 0.06 * fold2 + lump * 2) * env_)
    lean = r * 0.08 * t ** 3
    P = np.stack([rr * np.sin(A_) + lean, np.broadcast_to(yy, rr.shape), rr * np.cos(A_)], -1)
    g = grid(P)
    X = np.c_[np.broadcast_to(t, rr.shape).ravel(), (np.broadcast_to(fold, rr.shape) * 2 - 1).ravel(), np.zeros((rr.size, 2))]
    put(cream, g, 'm', X)
    if not lo:   # dollops around the edge
        for i in range(10):
            q = i * TAU / 10 + 0.3; tt = np.linspace(0, 1, 7)[:, None]; bb = np.linspace(0, TAU, 17)[None]
            st = 1 + 0.12 * np.cos(bb * 8 + tt * 4)
            r2 = r * 0.14 * np.sqrt(np.clip(1 - tt ** 1.6, 0, 1)) * (1 - 0.5 * tt) * st + 1e-4
            Q = np.stack([r2 * np.sin(bb) + r * 0.03 * tt ** 2, h * 0.4 * tt + 0 * bb, r2 * np.cos(bb)], -1)
            d = grid(Q); M = T(math.sin(q) * r * 0.70, y0 + h * 1.08, math.cos(q) * r * 0.70) @ Ry(q)
            Xd = np.c_[np.full(r2.size, 0.2), (np.broadcast_to(np.cos(bb * 8 + tt * 3), r2.shape)).ravel(), np.zeros((r2.size, 2))]
            p.add(cream, d, M, X=Xd, L=d.P / k, keepuv=True, share=(share or 'pie') + 'd')

def _crust(X, o, k=1.0):
    P = X.L; n = fbm(P, 70, 4, 3); f = fbm(P, 500, 2, 4); up = ss(0.1, 0.9, X.N[:, 1])
    c1, c2, cid = cells(P * np.float32([1, 2.5, 1]), 160, 2); flake = ss(0.0, 0.3, c2 - c1)
    b1, _, bid = cells(P, 220, 5); bl = ss(0.45, 0.1, b1) * (bid > 0.75)
    bake_ = np.clip(0.3 + up * 0.3 + (n - 0.5) * 0.7 + (X.cvx - 0.3) * 0.4, 0, 1)
    c = mix(mix(C('#d4a060'), C('#b8742e'), ss(0.1, 0.6, bake_)), C('#84461a'), ss(0.6, 1.0, bake_))
    o.set(c=c * (0.85 + 0.15 * flake + 0.2 * (f - 0.5))[:, None], r=0.62 + (f - 0.5) * 0.25 - bl * 0.2 - bake_ * 0.12, h=(n * 0.0016 + f * 0.0004 + flake * 0.0005 + bl * 0.0008) * k, ao=0.75 + 0.25 * flake)
def _custard(X, o, k=1.0):
    P = X.L; n = fbm(P, 40, 3, 9); f = fbm(P, 300, 2, 3)
    c = mix(C('#e0a83a'), C('#f0c860'), ss(0.3, 0.7, n)); c = mix(c, C('#a8641e'), ss(0.62, 0.8, n) * 0.5)
    o.set(c=c, r=0.25 + (f - 0.5) * 0.1, h=n * 0.001 * k)
def _cream(X, o, k=1.0):
    P = X.L; n = fbm(P, 60, 3, 7); f = fbm(P, 350, 2, 8); t, rg = X.X[:, 0], X.X[:, 1]
    c = mix(C('#e6cf9c'), C('#f2e8d0'), ss(-1, 0.8, rg + (n - 0.5)))
    # custard smeared into the lower turn, and a dusting of nutmeg
    c = mix(c, C('#e8b850'), ss(0.4, 0.0, t) * ss(0.35, 0.7, n) * 0.7)
    s1, _, sid = cells(P, 400, 4); c = mix(c, C('#7a4a24'), ss(0.3, 0.15, s1) * (sid > 0.8) * ss(0.3, 0.8, X.N[:, 1]) * 0.6)
    o.set(c=c, r=0.45 + (f - 0.5) * 0.15, h=(n * 0.0012 + f * 0.0003) * k, ao=0.8 + 0.2 * ss(-1, 0.5, rg))
