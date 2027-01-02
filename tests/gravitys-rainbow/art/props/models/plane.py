# Light high-wing liaison aircraft in the manner of a 1940s Piper L-4. Nose +z, origin near the centre of gravity.
from _common import *

OD = '#4f4f33'   # olive drab
GREY = '#6f716a'

# z, half width, top, bottom, crown
FK = [(-4.35, 0.03, 0.30, 0.02, 0.0), (-3.6, 0.10, 0.33, -0.10, 0.03), (-2.4, 0.21, 0.38, -0.27, 0.07), (-1.5, 0.30, 0.42, -0.40, 0.06), (-0.6, 0.37, 0.44, -0.50, 0.0),
      (0.5, 0.39, 0.44, -0.53, 0.0), (1.25, 0.38, 0.42, -0.52, 0.05), (1.8, 0.34, 0.36, -0.46, 0.07), (2.2, 0.27, 0.28, -0.36, 0.06), (2.42, 0.17, 0.18, -0.22, 0.03), (2.5, 0.08, 0.08, -0.1, 0.0)]
F = curve(FK)

def fus_sec(z, n=28):
    w, top, bot, cr = F(z); h = top - bot
    a = np.linspace(0, TAU, n, endpoint=False); c, s = np.cos(a), np.sin(a)
    e = 0.42 if z < 1.3 else 0.42 + 0.3 * min(1, (z - 1.3) / 0.8)
    x = np.sign(c) * np.abs(c) ** e; y = np.sign(s) * np.abs(s) ** e
    x = x * (1 - 0.12 * np.clip(-y, 0, 1))
    Y = (top + bot) / 2 + y * h / 2 + cr * np.clip(1 - x ** 2, 0, 1) * (s > 0)
    return np.c_[x * w, Y, np.full(n, z)]

def stripes_at(P, q):
    """Hand-brushed invasion stripes: five bands of 0.3 m."""
    q = q + (fbm(P, 14, 3, 21) - 0.5) * 0.03
    k = np.floor(q / 0.3).astype(int); on = (q > 0) & (q < 1.5)
    n = fbm(P * np.float32([3, 3, 3]), 5, 4, 2)
    c = np.where((k % 2)[:, None] == 0, C('#bdbbb0'), C('#1e1e1c')) * (0.8 + 0.3 * n)[:, None]
    return on * (1 - ss(0.62, 0.8, fbm(P, 10, 4, 4)) * 0.7), c

def dope(X, o):
    """Weathering common to doped fabric."""
    P = X.P; up = ss(0.2, 0.9, X.N[:, 1]); n = fbm(P, 1.2, 4, 3); f = fbm(P, 9, 3, 6)
    o.c = o.c * (0.9 + 0.2 * f)[:, None]
    o.c = mix(o.c, o.c * np.float32([1.3, 1.28, 1.2]) + 0.008, up * (0.25 + 0.5 * n))
    st = fbm(P * np.float32([7, 7, 0.5]), 3, 4, 9)
    o.c = o.c * (1 - 0.18 * ss(0.55, 0.85, st))[:, None]
    o.r = o.r + (n - 0.5) * 0.15 + (f - 0.5) * 0.1

def fabric(X, o, ribs=0.3, axis=0):
    P = X.P; q = P[:, axis] / ribs; f = np.abs(q - np.round(q)) * ribs
    tape = ss(0.028, 0.02, f); sag = np.sin(np.clip(f / (ribs / 2), 0, 1) * PI / 2)
    o.h = o.h + tape * 0.0015 - sag * 0.005
    o.c = o.c * (1 + 0.08 * tape - 0.05 * sag)[:, None]
    dope(X, o)

def fuselage_fx(X, o):
    P = X.P; z, y = P[:, 2], P[:, 1]
    q = (z + 0.1) / 0.6; f = np.abs(q - np.round(q)) * 0.6
    s = np.abs(((y + 2) / 0.22) % 1 - 0.5) * 0.22
    aft = ss(1.3, 1.25, z)
    o.h = o.h + aft * (ss(0.04, 0.0, f) * 0.005 + ss(0.04, 0.0, s) * 0.004 - 0.003 * ss(0.02, 0.2, f))
    fwd = 1 - aft
    ln = lambda d: ss(0.01, 0.003, np.abs(d))
    pl = np.maximum(ln(z - 1.3), np.maximum(ln(z - 2.15), ln(y - 0.12) * fwd))
    # door outline on the right
    door = ln(np.maximum(np.abs(z - 0.45) - 0.45, np.abs(y - 0.12) - 0.3)) * (P[:, 0] < -0.2)
    pl = np.maximum(pl, door)
    # fasteners along the cowl seam
    fz = np.hypot(((z / 0.15) % 1 - 0.5) * 0.15, y - 0.09); fast = ss(0.012, 0.006, fz) * fwd
    o.h = o.h - pl * 0.004 + fast * 0.002; o.c = o.c * (1 - 0.6 * pl)[:, None]
    dope(X, o)
    n = fbm(P, 1.5, 4, 3)
    o.c = mix(o.c, C(GREY) * (0.85 + 0.3 * n)[:, None], ss(-0.55, -0.8, X.N[:, 1]))
    on, sc = stripes_at(P, z + 3.35); o.c = mix(o.c, sc, on)
    soot = ss(1.6, 1.2, z) * ss(-2.5, 0.8, z) * ss(0.3 + (1.5 - z) * 0.08, 0.0, np.abs(y + 0.36 - (1.5 - z) * 0.04)) * (0.4 + fbm(P * np.float32([4, 9, 0.6]), 3, 3, 5))
    o.c = o.c * (1 - 0.55 * np.clip(soot, 0, 1) * np.where(P[:, 0] < 0, 1, 0.6))[:, None]
    o.r = np.where(fwd > 0.5, o.r - 0.08, o.r)

def wing_fx(X, o):
    fabric(X, o, 0.3, 0); P = X.P; ax = np.abs(P[:, 0])
    o.c = mix(o.c, C(GREY) * (0.88 + 0.24 * fbm(P, 2, 3, 3))[:, None], ss(-0.3, -0.7, X.N[:, 1]))
    on, sc = stripes_at(P, ax - 1.1); o.c = mix(o.c, sc, on)
    le = ss(0.82, 0.95, P[:, 2]) * ss(0.5, 0.7, fbm(P, 20, 4, 8)); o.over(le * 0.6, c=C('#8a8478'), r=0.6)
    # fuel caps and walkway
    cap_ = ss(0.07, 0.06, np.hypot(ax - 0.8, P[:, 2] - 0.4)) * (X.N[:, 1] > 0.5); o.over(cap_, c=C('#555550'), r=0.4, m=0.8, h=0.004)

def splat_map(n=256):
    """Four splash shapes in a 2x2 sheet: r coverage, g thickness, b crust crumbs."""
    out = np.zeros((2 * n, 2 * n, 3), np.float32)
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n * 2 - 1
    for k in range(4):
        R = np.random.default_rng(40 + k); a = np.arctan2(y, x); r = np.hypot(x, y)
        Q = np.stack([x, y, x * 0 + k], -1)
        rad = 0.36 + (fbm(np.stack([np.cos(a), np.sin(a), a * 0 + k], -1), 1.8, 3, k) - 0.5) * 0.3
        d = r - rad
        for _ in range(16):
            b = R.uniform(0, TAU); L = R.uniform(0.5, 0.85); w = R.uniform(0.03, 0.07)
            ux, uy = math.cos(b), math.sin(b); t = np.clip((x * ux + y * uy) / L, 0, 1)
            dd = np.hypot(x - ux * L * t, y - uy * L * t) - w * (1.6 - 1.2 * t)
            dd = np.minimum(dd, np.hypot(x - ux * L, y - uy * L) - w * 0.8)
            d = smin(d, dd, 0.08)
            for _ in range(2):
                bb = b + R.normal(0, 0.15); D = min(0.93, L + R.uniform(0.03, 0.2)); s = R.uniform(0.012, 0.035)
                d = np.minimum(d, np.hypot(x - math.cos(bb) * D, y - math.sin(bb) * D) - s)
        d = d + (fbm(Q, 6, 3, k) - 0.5) * 0.06
        cov = ss(0.02, -0.02, d)
        th = np.clip(-d / 0.25, 0, 1) * (0.6 + 0.8 * fbm(Q, 5, 3, k + 9)) + 0.25 * np.exp(-((d + 0.04) / 0.03) ** 2)
        c1, _, cid = cells(Q, 14, k); cr = ss(0.4, 0.25, c1) * (cid > 0.86) * (r < 0.5)
        out[(k // 2) * n:(k // 2 + 1) * n, (k % 2) * n:(k % 2 + 1) * n] = np.dstack([cov, np.clip(th, 0, 1) * cov, cr * cov])
    return out


def make():
    p = Prop('plane', 2048, scale=8, ao=1.5, cav=0.15, edge=0.03, lods=(0.4, 0.12), nres=1024, cq=80)
    p.cls('body', kind='plane'); p.cls('glass', kind='glass', atlas='-', clear=1, alpha=0.22, tint=[0.03, 0.04, 0.04])
    p.extra_tex['splat'] = (splat_map(), 80)
    skinm = PM(OD, 0.58, worn=0.2, rust=0, dirt=0.3, fade=0.2, size=3, fn=fuselage_fx)
    wingm = PM(OD, 0.62, worn=0.0, rust=0, dirt=0.25, fade=0.2, size=3, fn=wing_fx, noedge=True)
    tailm = PM(OD, 0.62, worn=0.0, rust=0, dirt=0.25, fade=0.2, size=3, fn=lambda X, o: fabric(X, o, 0.25, 0), noedge=True)
    finm = PM(OD, 0.62, worn=0.0, rust=0, dirt=0.25, fade=0.2, size=3, fn=lambda X, o: fabric(X, o, 0.25, 1), noedge=True)
    tube_m = PM(OD, 0.55, worn=0.3, rust=0.0, size=1); dark = FLAT('#23231e', 0.8, dens=0.4); inner = CL('#5a5a44', size=0.5, dens=0.4)
    metal = STEEL(c='#77756e', r=0.45, size=0.6); glass = GLASS()

    zs = np.r_[np.linspace(-4.35, 1.2, 30), np.linspace(1.3, 2.5, 14)]
    hull = skin([fus_sec(z) for z in zs])
    # open the cockpit
    cen = hull.P[hull.I].mean(1); cut_ = (cen[:, 2] > -1.45) & (cen[:, 2] < 1.2) & (cen[:, 1] > 0.36) & (np.abs(cen[:, 0]) < 0.3)
    p.add(skinm, Mesh(hull.P, hull.N, hull.UV, hull.I[~cut_]))
    tub = skin([fus_sec(z) * (0.93, 0.95, 1) for z in np.linspace(-1.5, 1.25, 10)])
    c2 = tub.P[tub.I].mean(1); tub = Mesh(tub.P, tub.N, tub.UV, tub.I[c2[:, 1] < 0.38]).flip(); p.add(inner, tub)

    # greenhouse
    WY, WZ, CH = 1.02, 0.95, 1.6
    def sill(z, s): w, top = F(z)[:2]; return A((s * w * 0.9, top - 0.02, z))
    def roof(z, s): return A((s * 0.40, WY, z))
    def quadg(a, b, c, d):
        V = A([a, b, c, d]); n = norm(np.cross(V[1] - V[0], V[2] - V[0])); g = Mesh(V, np.tile(n, (4, 1)), np.zeros((4, 2)), [(0, 1, 2), (0, 2, 3)])
        p.add(glass, outward(g, (0, 0.5, 0)))
    posts = [(-1.75, -0.7), (-1.25, -0.7), (-0.75, -0.62), (-0.2, -0.2), (0.35, 0.35), (0.85, 0.78), (1.3, 0.8)]
    for s in (-1, 1):
        lo_ = [sill(a, s) for a, _ in posts]; hi_ = [roof(b, s) for _, b in posts]
        hi_[1] = lo_[0] + (hi_[0] - lo_[0]) * 0.5
        for i in range(len(posts) - 1):
            if np.linalg.norm(hi_[i] - hi_[i + 1]) < 1e-3: hi_[i + 1] = hi_[i + 1] + (0, 0, 0.01)
            quadg(lo_[i], lo_[i + 1], hi_[i + 1], hi_[i])
        for i in (0, 1, 2, 3, 4, 5, 6): p.rod(tube_m, lo_[i], hi_[i], 0.022 if i in (0, 2, 6) else 0.014, 6)
        p.tube(tube_m, [sill(z, s) for z in np.linspace(-1.75, 1.3, 12)], 0.03, 6)
        p.rod(tube_m, roof(-0.7, s), roof(0.8, s), 0.025, 6)
        p.rod(tube_m, lo_[3] + (0, 0.3, 0), lo_[5] + (0, 0.3, -0.03), 0.012, 5)
    # curved windscreen and rear glazing
    def screen(z0, z1, bow):
        u, v = np.meshgrid(np.linspace(-1, 1, 9), np.linspace(0, 1, 5))
        w0, t0 = F(z0)[:2]; x = u * (w0 * 0.9 + (0.40 - w0 * 0.9) * v); y = t0 - 0.02 + (WY - t0 + 0.02) * v
        z = z0 + (z1 - z0) * v + bow * (1 - u ** 2) * (1 - v * 0.7)
        P = np.stack([x, y, z], -1); p.add(glass, outward(grid(P), (0, 0.5, 0)))
        p.tube(tube_m, P[0], 0.02, 6); p.tube(tube_m, P[-1], 0.02, 6); return P
    W_ = screen(1.3, 0.8, 0.14); p.tube(tube_m, W_[:, 4], 0.012, 5)
    R_ = screen(-1.75, -0.7, -0.05); p.tube(tube_m, R_[:, 4], 0.014, 5); p.tube(tube_m, R_[2], 0.012, 5)
    # interior and the Major at the controls
    p.box(dark, -0.34, 0.2, 1.0, 0.34, 0.52, 1.15, 0.02)
    for i in range(4): p.add(FLAT('#b8b0a0', 0.4), disc(0.04, 10).xf(Rx(-PI / 2)), T(-0.2 + i * 0.13, 0.42, 0.995))
    seat = LE('#4a3020', dens=0.5)
    for z in (0.3, -0.5): p.rb(seat, 0, 0.05, z - 0.25, 0.45, 0.6, 0.08, 0.03); p.rb(seat, 0, -0.2, z, 0.45, 0.1, 0.45, 0.03)
    p.rod(dark, (0, -0.4, 0.75), (0, 0.3, 0.72), 0.015)
    with p.on('pilot', (0, 0.2, 0.3)):
        jacket = LE('#5a3a22', 0.5, dens=0.6); flesh = FLAT('#a87a62', 0.5); helm = LE('#3e2818', 0.45, dens=0.6)
        p.blob(jacket, 0, 0.35, 0.25, 0.44, 0.7, 0.28, 0.6)
        p.cyl(flesh, 0, 0.62, 0.27, 0.055, 0.1, 10)
        p.torus(CL('#cfc6b0'), 0, 0.66, 0.27, 0.08, 0.035, 14, 6)
        p.ball(flesh, 0, 0.80, 0.29, 0.1, 16, sc=(0.85, 1.15, 1.0))
        p.ball(flesh, 0, 0.79, 0.39, 0.02, 8, sc=(1, 1.3, 1))
        p.add(helm, sphere(0.112, 16, 8, t0=-0.25), T(0, 0.82, 0.275) @ Sc(0.9, 1.1, 1.08))
        p.torus(dark, 0, 0.85, 0.28, 0.108, 0.01, 16, 4)
        for s in (-1, 1):
            p.cyl(BRASS(), s * 0.042, 0.85, 0.37, 0.03, 0.03, 10, axis='z'); p.cyl(FLAT('#101418', 0.1), s * 0.042, 0.85, 0.395, 0.024, 0.008, 10, axis='z')
            p.ball(helm, s * 0.095, 0.78, 0.28, 0.045, 8, sc=(0.5, 1.3, 1))
            p.add(jacket, limb([(s * 0.2, 0.58, 0.27), (s * 0.24, 0.35, 0.45), (s * 0.06, 0.32, 0.7)], [0.06, 0.05, 0.04], 8))
            p.ball(helm, s * 0.05, 0.32, 0.72, 0.045, 8)

    # wings
    def wsec(x, k=1.0):
        y = WY + 0.02 + x * 0.018; c = CH * k; return (x, y, WZ - (CH - c) * 0.4, c, 0.19 * (0.4 + 0.6 * k))
    inner_ = [wsec(x) for x in (0.0, 1.0, 2.0, 2.9)]
    outer = [wsec(2.9), wsec(3.8), wsec(4.6)]
    tip = [wsec(4.6 + 0.78 * math.sin(t), max(0.12, math.cos(t) ** 0.8)) for t in np.linspace(0, 1.5, 8)]
    for s, nm in ((1, 'L'), (-1, 'R')):
        M = Sc(s, 1, 1)
        p.add(wingm, foil(inner_, 12, camber=0.03), M); p.add(wingm, foil(outer, 10, camber=0.03, t1=0.74), M); p.add(wingm, foil(tip, 12, camber=0.03), M)
        hx, hy, hz, hc, _ = wsec(3.7)
        with p.on('ail' + nm, (s * hx, hy + 0.03, hz - hc * 0.75)): p.add(wingm, foil(outer, 5, camber=0.03, t0=0.75), M)
        root = A((s * 0.34, -0.45, 0.45)); f1 = A((s * 2.9, WY + 0.03, 0.62)); f2 = A((s * 2.9, WY + 0.0, -0.15))
        for a, b in ((root + (0, 0, 0.3), f1), (root - (0, 0, 0.35), f2)):
            p.add(tube_m, limb([a, (a + b) / 2, b], 0.045, 8, flat=0.5, up=(0, 1, 0)))
            m = a + (b - a) * 0.55; p.rod(tube_m, m, (m[0], WY + 0.04, m[2]), 0.015, 6)
            p.box(metal, b[0] - 0.04, b[1] - 0.05, b[2] - 0.05, b[0] + 0.04, b[1] + 0.03, b[2] + 0.05, 0.01)
        if s > 0: p.decal(draw.star(), (3.75, WY + 0.2, 0.3), (0, 1, 0), up=(0, 0, 1), w=1.9, depth=0.2, wear=0.25, facing=0.5)
        else: p.decal(draw.star(), (-3.75, WY + 0.05, 0.3), (0, -1, 0), up=(0, 0, 1), w=1.9, depth=0.2, wear=0.25, facing=0.5)
    p.rod(metal, (1.8, WY, 0.6), (1.8, WY - 0.25, 0.75), 0.01, 5); p.rod(metal, (1.8, WY - 0.25, 0.7), (1.8, WY - 0.25, 1.05), 0.01, 5)   # pitot
    # tail with rounded outlines
    def tailsec(x, k): c = 1.1 * k; return (x, 0.2, -3.3 - (1.1 - c) * 0.75, c, 0.07 * (0.5 + 0.5 * k))
    st = [tailsec(0.05, 1), tailsec(0.6, 0.97)] + [tailsec(0.6 + 0.95 * math.sin(t), max(0.15, 0.97 * math.cos(t) ** 0.7)) for t in np.linspace(0.3, 1.5, 7)]
    for s in (1, -1): p.add(tailm, foil(st, 6, t1=0.55), Sc(s, 1, 1))
    with p.on('elev', (0, 0.2, -3.92)):
        for s in (1, -1): p.add(tailm, foil(st, 5, t0=0.57), Sc(s, 1, 1))
    def finsec(y, k): c = 1.4 * k; return (0, y, -3.25 - (1.4 - c) * 0.8, c, 0.09 * (0.5 + 0.5 * k))
    fin = [finsec(0.25, 1), finsec(0.6, 0.88)] + [finsec(0.6 + 0.85 * math.sin(t), max(0.15, 0.88 * math.cos(t) ** 0.7)) for t in np.linspace(0.3, 1.5, 7)]
    p.add(finm, foil(fin, 6, t1=0.55))
    with p.on('rudder', (0, 0.8, -4.2)): p.add(finm, foil(fin, 5, t0=0.57))
    for s in (1, -1):
        p.rod(metal, (0, 0.95, -4.0), (s * 1.0, 0.22, -3.85), 0.008, 4); p.rod(metal, (0, -0.02, -4.0), (s * 1.0, 0.18, -3.85), 0.008, 4)
    # engine: exposed cylinder heads, intakes, exhaust, propeller
    for s in (-1, 1):
        p.rb(dark, s * 0.3, 0.02, 1.9, 0.1, 0.2, 0.56, 0.03)
        for z in (1.76, 2.04):
            with p.at(s * 0.3, 0.02, z):
                ax = 'x' if s > 0 else '-x'
                p.cyl(dark, 0, 0, 0, 0.065, 0.18, 10, axis=ax)
                with p.mode(lodk=2):
                    for k in range(5): p.cyl(metal, s * (0.05 + k * 0.024), 0, 0, 0.09, 0.01, 10, axis=ax)
                p.rb(metal, s * 0.2, 0, 0, 0.08, 0.13, 0.16, 0.03)
        p.add(dark, disc(0.07, 12).xf(Rx(PI / 2)), T(s * 0.15, 0.08, 2.40) @ Ry(s * 0.6))
        p.tube(IRON(rust=0.6), [(s * 0.36, -0.06, 1.9), (s * 0.36, -0.35, 1.8), (s * 0.3, -0.5, 1.4)], 0.03, 8)
    propw = W('#6a4020', 'fine', 0.35, size=0.6, worn=0.3, fn=lambda X, o: o.over((np.abs(X.P[:, 1]) > 0.8).astype(float), c=C('#b8902a')))
    p.lathe(metal, 0, 0, 2.48, [(0.07, 0), (0.07, 0.16), (0.03, 0.18), (0, 0.2)], 12, axis='z')
    with p.on('prop', (0, 0, 2.6)):
        for s in (1, -1):
            secs = []
            for r_, c_, tw in ((0.0, 0.09, 0.9), (0.25, 0.15, 0.6), (0.5, 0.17, 0.4), (0.75, 0.14, 0.28), (0.9, 0.09, 0.22), (0.95, 0.03, 0.2)):
                a = np.linspace(0, TAU, 10, endpoint=False); ex, ez = np.cos(a) * c_ / 2, np.sin(a) * c_ * 0.09
                secs.append(np.c_[(ex * math.cos(tw) - ez * math.sin(tw)) * s, np.full(10, r_ * s), 2.6 + ex * math.sin(tw) + ez * math.cos(tw)])
            p.add(propw, skin(secs))
    p.mark('hub', 0, 0, 2.6)
    # undercarriage
    tyre = RUB('#232220', 0.85)
    for s in (-1, 1):
        hub = A((s * 0.92, -1.08, 0.75))
        p.rod(tube_m, (s * 0.32, -0.48, 1.05), hub, 0.028, 6); p.rod(tube_m, (s * 0.32, -0.5, 0.35), hub, 0.028, 6); p.rod(tube_m, (s * 0.05, -0.56, 0.75), hub, 0.026, 6)
        p.rod(dark, (s * 0.36, -0.52, 0.75), (s * 0.6, -0.78, 0.75), 0.045, 8)
        with p.at(*hub, ry=0 if s > 0 else PI):
            p.lathe(tyre, 0.06, 0, 0, [(0.12, -0.07), (0.19, -0.085), (0.24, -0.05), (0.25, 0), (0.24, 0.05), (0.19, 0.085), (0.12, 0.07)], 20, axis='x', angle=70)
            p.lathe(tube_m, 0.06, 0, 0, [(0, -0.06), (0.13, -0.07), (0.13, 0.07), (0.06, 0.06), (0, 0.09)], 14, axis='x')
    p.rod(metal, (0, -0.02, -3.95), (0, -0.25, -4.1), 0.02, 6); p.cyl(tyre, -0.03, -0.27, -4.12, 0.09, 0.06, 12, axis='x', bev=0.02)
    p.rod(metal, (-0.36, -0.45, 0.6), (-0.55, -0.62, 0.6), 0.012, 5); p.box(metal, -0.62, -0.63, 0.5, -0.52, -0.61, 0.7, 0)   # step
    # markings
    for s in (1, -1):
        p.decal(draw.star(), (s * 0.3, 0.02, -1.1), (s, 0, 0), w=1.3, depth=0.3, wear=0.25)
        p.decal(text('480617', 'cond'), (s * 0.04, 0.7, -3.95), (s, 0, 0), w=0.4, depth=0.1, c='#c8a030', wear=0.2)
        p.decal(text('LUCKY SEVEN', 'cond'), (s * 0.35, 0.24, 1.62), (s, 0, 0), w=0.5, depth=0.2, c='#d0c098', wear=0.25)
    # where custard lands: (x, y, z, radius, projection axis 0 = from the side, 1 = from above, 2 = from ahead)
    p.meta['splats'] = [[0.0, 0.0, 2.3, 1.0, 2], [0.0, 0.75, 1.05, 0.9, 2], [1.8, 1.1, 0.3, 1.5, 1], [-0.4, 0.1, 0.3, 1.1, 0], [0.4, 0.15, -0.6, 1.1, 0],
                        [-2.4, 1.1, 0.3, 1.5, 1], [3.8, 1.15, 0.2, 1.3, 1], [0.0, 0.6, -3.8, 1.2, 0], [-4.0, 1.15, 0.3, 1.2, 1], [0.0, -0.5, 1.2, 1.2, 1]]
    return p
