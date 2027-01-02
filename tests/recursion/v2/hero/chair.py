"""The memory chair: one flowing shell in the spirit of a lounge chair, soft leather, and a sensor helmet over the head.
Fitted to the game's recline pose: hips 0.66 m above the origin, facing +z."""
from lib import *

# Top of the upholstery along the body: z, y, half width, side lift
LINE = [(-0.79, 1.33, 0.19, 0.12), (-0.74, 1.17, 0.21, 0.12), (-0.60, 1.01, 0.25, 0.10), (-0.50, 0.87, 0.31, 0.12),
        (-0.37, 0.73, 0.32, 0.14), (-0.22, 0.61, 0.32, 0.15), (-0.05, 0.555, 0.32, 0.15), (0.15, 0.565, 0.31, 0.12),
        (0.38, 0.60, 0.27, 0.08), (0.58, 0.52, 0.24, 0.07), (0.78, 0.425, 0.22, 0.07), (0.95, 0.39, 0.20, 0.07)]
N = 110
S = spline(LINE, N)


def frame(i):
    i = max(0, min(N, i))
    a, b = S[max(0, i - 1)], S[min(N, i + 1)]
    t = V((0, b[1] - a[1], b[0] - a[0])).normalized()
    n = V((0, t.z, -t.y))
    return V((0, S[i][1], S[i][0])), n, S[i][2], S[i][3]


def at(u):
    x = max(0, min(N - 1e-6, u * N))
    i, f = int(x), x - int(x)
    a, b = frame(i), frame(i + 1)
    return a[0].lerp(b[0], f), a[1].lerp(b[1], f).normalized(), lerp(a[2], b[2], f), lerp(a[3], b[3], f)


def taper(u):
    """Rounds off both ends of the plan."""
    e = min(u, 1 - u) / 0.07
    return 1.0 if e >= 1 else max(0.02, sqrt(max(0, 1 - (1 - e) ** 2)))


def surf(u, s, off=0.0, grow=0.0):
    """Point on the seating surface. s runs -1..1 across."""
    c, n, w, lift = at(u)
    k = taper(u)
    return c + V((s * (w + grow) * k, 0, 0)) + n * (lift * abs(s) ** 2.2 * (0.4 + 0.6 * k) + off)


def thick(u, s):
    body = 0.035 + 0.11 * math.exp(-((u - 0.52) / 0.2) ** 2) + 0.03 * math.exp(-((u - 0.1) / 0.12) ** 2)
    return body * (1 - 0.75 * abs(s) ** 2) * (0.3 + 0.7 * taper(u))


def build(dark=False):
    name = 'darkchair' if dark else 'memchair'
    R = root(name)
    if dark:
        shell = mat('shell_black', '#17181b', 0.22, 0.6, coat=1, vary=0.05)
        leather = mat('leather_black', '#1b1a1a', 0.42, grain=0.25, scale=500, vary=0.08, sheen=0.3)
        trim = mat('brass', '#b08a50', 0.28, 1, vary=0.06)
        glow = mat('glow_amber', '#ffae50', 0.3, emit=6)
    else:
        shell = mat('shell_white', '#dcdcd8', 0.28, 0.0, coat=0.8, vary=0.05)
        leather = mat('leather_grey', '#5d6168', 0.5, grain=0.25, scale=500, vary=0.08, sheen=0.4)
        trim = mat('aluminium', '#b8bcc2', 0.3, 1, vary=0.06)
        glow = mat('glow_cyan', '#40b8ff', 0.3, emit=4)
    dark_m = mat('graphite', '#26282c', 0.45, 0.5, vary=0.08)
    rubber = mat('rubber', '#141416', 0.7)
    pad = mat('padding', '#3a3d44', 0.85, grain=0.5, scale=700, sheen=0.5)
    stitch = mat('stitch', '#8a8c90' if not dark else '#6a5a48', 0.7)

    # ---- shell: one continuous sculpted hull
    p = Part('shell').use(shell)
    rows, M = [], 48
    us = [0.5 - 0.5 * cos(pi * i / 120) for i in range(121)]
    for u in us:
        row = []
        for j in range(M):
            s_, q = sup(tau * j / M, 2.6)
            d = -0.04 + (0.015 * q if q > 0 else q * thick(u, s_))
            row.append(surf(u, s_, d, 0.04))
        rows.append(row)
    p.grid(rows, close_u=True, cap0=True, cap1=True)
    # pedestal grows out of the hull
    prof = spline([(0.46, 0.035), (0.44, 0.06), (0.30, 0.10), (0.17, 0.17), (0.115, 0.27), (0.13, 0.36), (0.22, 0.45), (0.27, 0.50)], 28)
    rows = []
    for r, y in prof:
        lean = -0.06 * smooth(0.1, 0.5, y)
        rows.append([(r * 0.82 * cos(tau * j / 64), y, 0.04 + lean + r * 1.3 * sin(tau * j / 64)) for j in range(64)])
    p.grid(rows, close_u=True, cap0=True)
    p.build(70, parent=R)

    # ---- cushions
    cuts = [0.07, 0.21, 0.31, 0.41, 0.50, 0.62, 0.73, 0.84, 0.965]
    p = Part('cushions').use(leather)
    st = Part('stitching').use(stitch)
    for k in range(len(cuts) - 1):
        u0, u1 = cuts[k] + 0.003, cuts[k + 1] - 0.003
        rows, A, C = [], 16, 36

        def top(f, s_):
            e = max(0, sin(pi * f)) ** 0.4
            puff = 0.032 * e * (1 - 0.7 * abs(s_) ** 8) + 0.008
            ch = 0.007 * math.exp(-((abs(s_) - 0.6) / 0.04) ** 2) * e
            return -0.022 + puff - ch
        for i in range(A + 1):
            f = 0.5 - 0.5 * cos(pi * i / A)
            u = lerp(u0, u1, f)
            row = []
            for j in range(C):
                s_, q = sup(tau * j / C, 5)
                row.append(surf(u, s_ * 0.98, top(f, s_) if q > 0 else -0.045))
            rows.append(row)
        p.grid(rows, close_u=True, cap0=True, cap1=True)
        for s_ in (-0.6, 0.6):
            for d in range(10):
                f0 = 0.12 + d * 0.078
                st.rod(*[surf(lerp(u0, u1, f), s_ * 0.98, top(f, s_) + 0.001) for f in (f0, f0 + 0.045)], 0.0015, 4)
    p.build(80, parent=R)
    st.build(80, parent=R)

    # ---- inlaid trim and light
    p = Part('trim').use(trim)
    g = Part('glow').use(glow)
    ring = [surf(u, 1, -0.04, 0.04) for u in us[1:-1]] + [surf(u, -1, -0.04, 0.04) for u in us[-2:0:-1]]
    p.tube(ring, 0.006, 8, closed=True)
    for sd in (-1, 1):
        g.tube([surf(u / 80, sd * 0.72, -0.04 - thick(u / 80, 0.72) * 0.86, 0.04) for u in range(16, 70)], lambda t: 0.002 + 0.005 * sin(pi * t) ** 0.5, 6)
    p.use(dark_m).lathe([(0.0, 0.0), (0.52, 0.0), (0.525, 0.012), (0.51, 0.03), (0.46, 0.04)], 72, (0, 0, 0.04), sx=0.82, sz=1.3)
    g.torus((0, 0.036, 0.04), 0.485, 0.006, 72, 6, s=(0.82, 1.3))

    # ---- a channel down the back carries the cables into the pedestal
    cab = Part('cables')
    for k in range(5):
        x = (k - 2) * 0.11
        cab.use(rubber if k % 2 else dark_m)
        path = [surf(u / 80, x, -0.04 - thick(u / 80, x) * 0.97 - 0.004, 0.04) for u in range(5, 34, 3)]
        path += [V((x * 0.3, 0.42, -0.24)), V((x * 0.2, 0.33, -0.10))]
        cab.tube(spline(path, 50), 0.011, 8)
    for u in (0.14, 0.24, 0.34):
        c, n, w, lift = at(u)
        t = n.cross(V((1, 0, 0)))
        cab.use(trim).box(surf(u, 0, -0.045 - thick(u, 0)), (0.17, 0.04, 0.03), 0.008, 2, Matrix((V((1, 0, 0)), n, -t)).transposed())
    cab.build(60, parent=R)

    # ---- armrests: blades rising out of the flanks
    for sd in (-1, 1):
        a = Part(f'arm{"L" if sd > 0 else "R"}').use(shell)
        # a web between the flank and the top rail
        rail = spline([(sd * 0.30, 0.86, -0.50), (sd * 0.37, 0.80, -0.32), (sd * 0.385, 0.775, -0.10), (sd * 0.38, 0.765, 0.10), (sd * 0.36, 0.74, 0.22), (sd * 0.31, 0.64, 0.30)], 40)
        a.tube(rail, lambda t: (0.012 + 0.04 * sin(pi * min(1, t * 1.05)) ** 0.5, 0.012 + 0.012 * sin(pi * t)), 16)
        web = []
        for i in range(0, 41):
            t = i / 40
            top_ = V(rail[i])
            bot = surf(lerp(0.27, 0.70, t), sd * 0.95, -0.05, 0.03)
            web.append([top_.lerp(bot, f) + V((sd * 0.03 * sin(pi * f), 0, 0)) for f in [q / 8 for q in range(9)]])
        # leave the middle of the web open
        for part in (web[2:12], web[32:]):
            L = len(part)
            closed = []
            for i, r in enumerate(part):
                edge = min(i, L - 1 - i) / 3
                th = 0.004 + 0.012 * min(1, edge)
                closed.append([q + V((th * sin(pi * (0.1 + 0.8 * k / 8)), 0, 0)) for k, q in enumerate(r)] + [q - V((th * sin(pi * (0.1 + 0.8 * k / 8)), 0, 0)) for k, q in reversed(list(enumerate(r)))])
            a.grid(closed, close_u=True, cap0=True, cap1=True)
        a.use(leather).tube([V(q) + V((0, 0.022, 0)) for q in rail[10:30]], lambda t: (0.04 * (0.4 + 0.6 * sin(pi * t) ** 0.3), 0.013 * (0.4 + 0.6 * sin(pi * t) ** 0.3)), 14)
        for b in range(3):
            g.ball(V(rail[31 + b]) + V((0, 0.02, 0)), 0.006, 8)
        a.build(70, parent=R)

    # ---- helmet: an overhanging hood, hinged at the back so it can be lowered
    H = V((0, 1.24, -0.52))
    tilt = Matrix.Translation(H) @ Matrix.Rotation(-0.40, 4, 'X')
    h = Part('helmet').use(shell)
    h.push(tilt)

    def hood(r, t0=0.0, t1=1.0, A=20, C=48, inset=0.0):
        rows = []
        for i in range(A + 1):
            f = lerp(t0, t1, i / A)
            row = []
            for j in range(C):
                a = tau * j / C  # a=pi/2 is the front
                front = sin(a)
                # open over the face, long at the back and sides
                lim = 1.95 - 0.95 * smooth(-0.1, 0.75, front) + 0.25 * smooth(0, -1, front)
                b = max(1e-3, f * lim)
                rr = r * (1 + 0.10 * smooth(0.6, 1, f) * (1 - smooth(0, 0.7, front)))
                row.append((rr * 0.92 * sin(b) * cos(a), rr * 1.08 * cos(b), rr * 1.05 * sin(b) * sin(a) - 0.01))
            rows.append(row)
        return rows
    outer, inner = hood(0.20), hood(0.165)
    rim = [[V(o).lerp(V(i), 0.5) + (V(o) - V(outer[-2][j])).normalized() * 0.012 for j, (o, i) in enumerate(zip(outer[-1], inner[-1]))]]
    h.grid(outer + rim + [inner[-1]], close_u=True)
    h.use(pad).grid(inner[::-1], close_u=True)
    # sensor studs inside
    h.use(trim)
    for i in range(4, 19, 3):
        for j in range(0, 48, 4):
            q = V(inner[i][(j + i) % 48])
            h.ball(q * 0.985, 0.008, 8)
    # raised crown and vents
    h.use(trim).tube([V(q) for q in hood(0.201, 0.3, 0.3, 1)[0]], 0.005, 6, closed=True)
    h.use(dark_m)
    for k in range(9):
        a = pi * 1.5 + (k - 4) * 0.16
        h.tube([(0.203 * 0.92 * sin(b) * cos(a), 0.203 * 1.08 * cos(b), 0.203 * 1.05 * sin(b) * sin(a) - 0.01) for b in [0.62 + 0.08 * i for i in range(7)]], 0.006, 6)
    h.use(glow).tube([V(q) for q in hood(0.2015, 0.9, 0.9, 1)[0]], 0.003, 6, closed=True)
    # hinge arms
    h.use(trim)
    for sd in (-1, 1):
        h.rod((sd * 0.19, -0.02, -0.06), (sd * 0.215, -0.02, -0.06), 0.035, 24)
        h.use(dark_m).rod((sd * 0.215, -0.02, -0.06), (sd * 0.222, -0.02, -0.06), 0.022, 20).use(trim)
    h.build(60, parent=R)
    y = Part('yoke').use(shell)
    for sd in (-1, 1):
        a = tilt @ V((sd * 0.21, -0.02, -0.06))
        b = surf(0.16, sd * 0.9, -0.06, 0.03)
        y.tube(spline([a, a + V((sd * 0.03, -0.04, -0.03)), a.lerp(b, 0.6) + V((sd * 0.02, 0, -0.02)), b], 20), lambda t: 0.016 + 0.014 * t, 12)
    y.build(70, parent=R)

    p.build(60, parent=R)
    g.build(60, parent=R)
    socket('seat', (0, 0.56, 0), R)
    socket('hips', (0, 0.66, 0), R)
    socket('head', H, R)
    socket('light', (0, 0.3, 0), R)
    return R
