# Black late-1930s British saloon with flowing wings, running boards and blackout-masked headlamps.
from _common import *

WB, TR, WR = 1.38, 0.70, 0.36   # half wheelbase, half track, wheel radius

def paint_fx(X, o):
    P = X.P; x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    side = ss(0.5, 0.8, np.abs(X.N[:, 0])) * (x > 0.6)
    def ln(d, w=0.006): return ss(w, w * 0.3, np.abs(d))
    inb = (y > 0.42) & (y < 1.12)
    seam = np.maximum.reduce([ln(z - 0.62), ln(z + 0.28), ln(z + 1.12)]) * inb
    seam = np.maximum(seam, ln(y - 0.44) * ((z > -1.12) & (z < 0.62)))
    seam = seam * side
    # bonnet hinge and louvres
    bon = (z > 0.85) & (z < 1.95)
    hinge = ln(P[:, 0], 0.005) * bon * (X.N[:, 1] > 0.5)
    lv = (z > 1.0) & (z < 1.6) & (y > 0.78) & (y < 0.98) & (side > 0.3)
    louv = lv * ss(0.3, 0.6, np.sin(z * 160) * 0.5 + 0.5)
    boot = ln(np.maximum(np.abs(P[:, 0]) - 0.45, np.abs(y - 0.85) - 0.25), 0.006) * (z < -1.7)
    g = np.maximum.reduce([seam, hinge, boot])
    o.h = o.h - g * 0.004 + louv * 0.004
    o.c = o.c * (1 - 0.7 * g - 0.5 * louv)[:, None]; o.r = o.r + g * 0.4
    # road film and water spotting
    n = fbm(P, 3, 5, 4); film = ss(0.9, 0.3, y) * (0.4 + 0.6 * n)
    o.over(film * 0.55, c=C('#4a4036'), r=0.7)
    sp = fbm(P, 25, 3, 6); o.r = o.r + ss(0.55, 0.75, sp) * 0.12 + (n - 0.5) * 0.08

def make():
    p = Prop('car', 2048, scale=4.5, ao=0.8, cav=0.08, edge=0.02, ground=0.0, lods=(0.4, 0.12), nres=1024, dust=0.12)
    p.cls('body', coat=1.0, coatR=0.08); p.cls('glass', kind='glass', atlas='-', clear=1, alpha=0.45, tint=[0.01, 0.012, 0.014])
    p.meta['blob'] = 0.6
    body = Surf('paintm', '#0c0d0f', 0.28, worn=0.12, rust=0.05, dirt=0.25, fade=0.0, size=2.5, fn=paint_fx, bump=0.0002, streak=0)
    chrome = CHROME(size=1.0); black = PM('#111111', 0.5, worn=0.3, rust=0.2, size=1); glass = GLASS()
    tyre = RUB('#1a1a1a', 0.8, dust=0.35); trim = LE('#3a2a22', 0.5); cloth = CL('#2c2a28')

    # lower body: bonnet to tail
    K = [(-2.2, 0.50, 0.62, 0.80), (-2.1, 0.62, 0.48, 0.98), (-1.85, 0.70, 0.40, 1.10), (-1.3, 0.74, 0.38, 1.13), (0.0, 0.74, 0.38, 1.13),
         (0.6, 0.70, 0.40, 1.13), (0.95, 0.52, 0.48, 1.12), (1.5, 0.45, 0.52, 1.10), (1.95, 0.40, 0.55, 1.07), (2.08, 0.36, 0.58, 1.02)]
    F = curve(K)
    def ring(z, n=40):
        w, b, t = F(z); a = np.linspace(0, TAU, n, endpoint=False); c, s = np.cos(a), np.sin(a)
        e = 0.32 if z < 0.7 else 0.32 + 0.25 * min(1, (z - 0.7) / 0.4)
        ex = np.sign(c) * np.abs(c) ** e
        ey = np.where(s > 0, np.abs(s) ** (0.45 if z > 0.8 else 0.3), -(np.abs(s) ** 0.25))
        crown = 0.03 * (1 - np.abs(ex)) * (s > 0)
        return np.c_[ex * w * (1 - 0.06 * np.clip(-ey, 0, 1)), (b + t) / 2 + ey * (t - b) / 2 + crown, np.full(n, z)]
    zs = np.r_[np.linspace(-2.2, -1.8, 8), np.linspace(-1.7, 0.5, 12), np.linspace(0.6, 1.1, 10), np.linspace(1.2, 2.08, 10)]
    p.add(body, skin([ring(z) for z in zs]))

    # cabin greenhouse as a parametric shell, split into painted and glazed faces
    def cab(u, v):
        """u around 0..1 (0 = front centre), v 0 belt .. 1 roof centre."""
        a = u * TAU; c, s = np.cos(a), np.sin(a)
        # plan: rounded rectangle from z=-1.75 to 0.72
        sq = lambda q, e: np.sign(q) * np.abs(q) ** e
        px, pz = sq(s, 0.45), sq(c, 0.45)
        zc, hl, hw = -0.52, 1.22, 0.69
        # vertical profile
        k = np.clip(v / 0.72, 0, 1); r = np.clip((v - 0.72) / 0.28, 0, 1)
        y = 1.08 + 0.40 * k + 0.13 * np.sin(r * PI / 2)
        sc = np.where(v > 0.72, 0.9 - 0.315 * (1 - np.cos(r * PI / 2)) - 0.585 * r ** 3, 1 - 0.10 * k)
        rake = np.where(pz > 0, 0.16 * k, 0.42 * k ** 1.3)   # windscreen and fastback slope
        X = px * hw * sc; Z = zc + pz * (hl - rake) * np.where(v > 0.72, sc / 0.9, 1)
        return np.stack([X, y + 0 * X, Z], -1)
    nu, nv = 96, 16
    U, Vv = np.meshgrid(np.linspace(0, 1, nu + 1), np.r_[np.linspace(0, 0.72, 10), np.linspace(0.76, 1, 7)])
    G = cab(U, Vv); full = grid(G)
    if (full.N * (full.P - (0, 1.0, -0.5))).sum() < 0: full = full.flip()
    cen = full.P[full.I].mean(1); cu = U.ravel()[full.I].mean(1); cv = Vv.ravel()[full.I].mean(1)
    ang = np.minimum(cu, 1 - cu)   # 0 front, 0.25 side, 0.5 rear
    zc_ = cen[:, 2]
    win = (cv > 0.1) & (cv < 0.66) & (((ang < 0.085) & (ang > 0.004)) | ((ang > 0.16) & (ang < 0.36) & (np.abs(zc_ + 0.28) > 0.05) & (zc_ > -1.25) & (zc_ < 0.5)) | ((ang > 0.44) & (cv > 0.25) & (cv < 0.6)))
    def part(mask):
        I = full.I[mask]; u_, inv = np.unique(I, return_inverse=True); return Mesh(full.P[u_], full.N[u_], full.UV[u_], inv.reshape(-1, 3))
    shell = part(~win); p.add(body, shell); p.add(cloth, shell.flip(), dens=0.15)
    p.add(glass, part(win))
    # interior
    p.box(trim, -0.62, 1.12, 0.45, 0.62, 1.2, 0.62, 0.02)
    for z in (-0.25, -1.15): p.rb(trim, 0, 1.2, z, 1.15, 0.3, 0.14, 0.05)
    p.torus(black, -0.33, 1.22, 0.33, 0.17, 0.015, 20, 6, axis='z')

    # wings
    def wing(s, zc, front):
        if front: path = [(zc + 0.62, 0.42), (zc + 0.50, 0.70), (zc + 0.22, 0.86), (zc - 0.1, 0.86), (zc - 0.42, 0.70), (zc - 0.62, 0.46), (zc - 0.85, 0.36), (zc - 1.3, 0.35)]
        else: path = [(zc + 0.75, 0.35), (zc + 0.55, 0.45), (zc + 0.38, 0.70), (zc + 0.08, 0.84), (zc - 0.25, 0.80), (zc - 0.52, 0.60), (zc - 0.68, 0.40)]
        pth = spline(path, 6); n = len(pth); t = np.linspace(0, 1, n)
        tang = norm(np.gradient(pth, axis=0)); nr = np.c_[-tang[:, 1], tang[:, 0]]
        if nr[n // 2, 1] < 0: nr = -nr
        secs = []
        for i in range(n):
            wdt = 0.17 * (0.55 + 0.45 * np.sin(t[i] * PI) ** 0.5) if not front else 0.19 - 0.07 * ss(0.55, 0.9, t[i]) - 0.08 * ss(0.12, 0, t[i])
            dep = 0.16 * (1 - ss(0.5, 0.75, t[i])) + 0.03 if front else 0.05 + 0.13 * np.sin(t[i] * PI)
            a = np.linspace(-0.15, PI * 1.05, 12)
            # arch over the wheel, outer edge rolled down
            ox = np.cos(a) * wdt; oy = np.sin(a) * dep * 0.6 - (1 - np.sin(a)) * dep * 0.5
            inner = np.where(np.cos(a) < 0, 1.6 if front else 1.0, 1.0)
            q = pth[i] + nr[i] * oy[:, None]
            secs.append(np.c_[s * (TR + 0.0 + ox * inner), q[:, 1], q[:, 0]])
        S = A(secs); g = grid(S)
        if g.N.reshape(S.shape)[n // 3, 6, 1] < 0: g = g.flip()
        p.add(body, g); g2 = g.flip(); g2 = Mesh(g2.P - g.N * 0.012, g2.N, g2.UV, g2.I); p.add(black, g2, dens=0.2)
        for e in (0, -1): p.tube(body, S[:, e], 0.012, 5)
    for s in (1, -1):
        wing(s, WB, True); wing(s, -WB, False)
        p.box(black, s * 0.6, 0.31, -0.75, s * 0.84, 0.35, 0.2, 0.01)   # running board
        p.box(RUB(), min(s * 0.62, s * 0.82), 0.35, -0.7, max(s * 0.62, s * 0.82), 0.358, 0.15, 0)
    # wheels
    for sx in (1, -1):
        for sz in (1, -1):
            with p.at(sx * TR, WR, sz * WB, ry=0 if sx > 0 else PI):
                p.lathe(tyre, 0, 0, 0, [(0.22, -0.07), (0.30, -0.085), (0.35, -0.06), (0.36, -0.02), (0.355, 0), (0.36, 0.02), (0.35, 0.06), (0.30, 0.085), (0.22, 0.07)], 32, axis='x', angle=70)
                p.lathe(body, 0, 0, 0, [(0.23, 0.07), (0.225, 0.08), (0.2, 0.06), (0.15, 0.07), (0.12, 0.075)], 28, axis='x')
                p.lathe(chrome, 0, 0, 0, smoothprof([(0.13, 0.07), (0.12, 0.095), (0.07, 0.115), (0, 0.12)], 3), 24, axis='x')
                p.lathe(black, 0, 0, 0, [(0, -0.06), (0.23, -0.07)], 16, axis='x')
    p.box(black, -0.5, 0.28, -1.9, 0.5, 0.45, 1.9, 0.02)
    for sz in (1, -1): p.cyl(black, -0.65, WR, sz * WB, 0.04, 1.3, 8, axis='x')

    # radiator grille
    gp = fillet([(-0.27, 0.58), (0.27, 0.58), (0.25, 0.98), (0.12, 1.07), (0, 1.09), (-0.12, 1.07), (-0.25, 0.98)], 0.06, 4)
    M = T(0, 0.6, 2.07) @ Rx(-0.1) @ T(0, -0.6, 0)
    with p.at(m=M):
        p.add(chrome, sweep(circle(0.022, 8), np.c_[gp, np.full(len(gp), 0.03)], closed=True, loop=True))
        p.add(FLAT('#080808', 0.6), cap(gp, 0.0)); p.add(body, extrude(offset2(ccw(gp), 0.02), 0.12, z0=-0.1, caps='b'))
        with p.mode(lodk=2):
            for i in range(-7, 8):
                x = i * 0.034; top = 1.07 - (abs(x) / 0.27) ** 2.5 * 0.12; p.box(chrome, x - 0.006, 0.6, 0.0, x + 0.006, top, 0.025, 0)
        p.box(chrome, -0.012, 0.58, 0.0, 0.012, 1.09, 0.04, 0.004)
    p.add(chrome, limb([(0, 1.08, 1.98), (0, 1.13, 2.0), (0, 1.15, 1.95)], [0.02, 0.015, 0.004], 8))
    # headlamps with blackout masks
    for s in (1, -1):
        with p.at(s * 0.52, 0.98, 1.86, ry=s * 0.05):
            p.lathe(body, 0, 0, 0, smoothprof([(0, -0.2), (0.07, -0.15), (0.115, -0.05), (0.12, 0.03)], 3), 20, axis='z')
            p.torus(chrome, 0, 0, 0.035, 0.118, 0.014, 24, 6, axis='z')
            p.lathe(black, 0, 0, 0.03, [(0.115, 0), (0.09, 0.03), (0, 0.04)], 20, axis='z')
            for k in (-1, 0, 1): p.box(GLOW('#ffe0b0', 0.25), -0.06, k * 0.025 - 0.006, 0.06, 0.06, k * 0.025 + 0.006, 0.072, 0)
            p.rod(chrome, (0, -0.1, -0.05), (0, -0.2, -0.08), 0.02)
        p.ball(chrome, s * 0.70, 0.93, 1.55, 0.04, 10, sc=(1, 1, 1.5))
        # door handles, mirror
        for z in (-0.18, -0.38): p.tube(chrome, [(s * 0.735, 1.04, z), (s * 0.765, 1.04, z + (0.02 if z > -0.3 else -0.02)), (s * 0.765, 1.04, z + (0.13 if z > -0.3 else -0.13))], 0.011, 6)
        p.rod(chrome, (s * 0.70, 1.12, 0.55), (s * 0.84, 1.2, 0.55), 0.01, 6); p.cyl(chrome, s * 0.86, 1.22, 0.54, 0.055, 0.02, 14, axis='z')
        # waist trim
        zz = np.linspace(-1.9, 1.95, 40); w_ = F(zz)[:, 0]
        p.tube(chrome, np.c_[s * (w_ * 1.0 + 0.004), np.full(40, 1.0) - 0.0 * zz, zz][(zz > -1.85)], 0.008, 5)
        p.ball(GLOW('#ff2010', 0.5), s * 0.5, 0.78, -2.17, 0.04, 10, sc=(1, 1.3, 0.6))
    # bumpers
    for sz, z in ((1, 2.28), (-1, -2.3)):
        xs = np.linspace(-0.85, 0.85, 17); path = np.c_[xs, np.full(17, 0.46), z - sz * 0.18 * (np.abs(xs) / 0.85) ** 3]
        p.sweep(chrome, rrect(0.025, 0.09, 0.01, 2), path, closed=True, fixed_up=True)
        for x in (-0.35, 0.35): p.rb(chrome, x, 0.47, z + sz * 0.01, 0.05, 0.2, 0.06, 0.02); p.box(black, x - 0.02, 0.44, min(z, z * 0.85), x + 0.02, 0.48, max(z, z * 0.85), 0)
    # number plates
    cv = Canvas(512, 128, '#0a0a0a'); cv.fit('GXK 507', 256, 66, 470, 100, '#d8d8d0', 'cond')
    for sz, z, y in ((1, 2.31, 0.40), (-1, -2.24, 0.66)):
        p.box(black, -0.24, y - 0.065, z - 0.01, 0.24, y + 0.065, z + 0.01, 0.004)
        g = quad((-0.23, -0.058, 0), (0.46, 0, 0), (0, 0.116, 0), uv=(0, 0, 1, 1))
        p.add(Surf('image', '#ffffff', 0.4, img=cv.lin(), dens=2, noedge=True), g, xf(0, y, z + sz * 0.012, 0 if sz > 0 else PI))
    return p
