"""The isolation pod: a smooth white egg on a cradle, fed by tubes and wires. Front is +z."""
from lib import *

H0, HT, RAD = 0.28, 2.45, 1.08


def egg(t):
    """Radius and height at t in 0..1 from bottom to top."""
    b = pi * t
    y = (1 - cos(b)) / 2
    r = RAD * sin(b) * (1.08 - 0.22 * y)
    return r, H0 + HT * y


def P(t, a, off=0.0):
    r, y = egg(t)
    r2, y2 = egg(min(1, t + 1e-3))
    r1, y1 = egg(max(0, t - 1e-3))
    n = V((y2 - y1, -(r2 - r1))).normalized()
    rr = max(0.0, r + n.x * off)
    return V((rr * sin(a), y + n.y * off, rr * cos(a)))


def build():
    R = root('pod')
    shell = mat('shell_white', '#dcdcd8', 0.28, 0.0, coat=0.8, vary=0.05)
    trim = mat('aluminium', '#b8bcc2', 0.3, 1, vary=0.06)
    glow = mat('glow_cyan', '#40b8ff', 0.3, emit=4)
    dark_m = mat('graphite', '#26282c', 0.45, 0.5, vary=0.08)
    rubber = mat('rubber', '#141416', 0.7)
    hose = mat('hose', '#8c949c', 0.5, 0.2)
    glass = mat('glass_dark', '#0c141c', 0.06, 0.3, coat=1)

    A, C = 64, 96
    p = Part('shell').use(shell)
    p.grid([[P(0.002 + 0.996 * i / A, tau * j / C) for j in range(C)] for i in range(A + 1)], close_u=True, cap0=True, cap1=True)
    p.build(80, parent=R)

    def outline(k=1.0, n=96, off=0.0):
        out = []
        for i in range(n):
            x, y = sup(tau * i / n, 2.6)
            out.append(P(0.50 + y * 0.25 * k, x * 0.62 * k, off))
        return out

    # hatch: a slightly proud door with a gasket and a lit seam
    d = Part('hatch').use(shell)
    rows = [outline(k, 96, o) for k, o in ((1.0, -0.01), (1.0, 0.012), (0.985, 0.03), (0.95, 0.04), (0.8, 0.05), (0.6, 0.056), (0.4, 0.06), (0.2, 0.062), (0.02, 0.063))]
    d.grid(rows, close_u=True, cap1=True)
    d.build(60, parent=R)
    t = Part('trim').use(rubber)
    t.tube(outline(1.012, 96, 0.004), 0.014, 8, closed=True)
    t.use(trim).tube(outline(0.93, 96, 0.042), 0.008, 8, closed=True)
    g = Part('glow').use(glow)
    g.tube(outline(1.05, 96, 0.002), 0.007, 6, closed=True)

    # porthole
    c = P(0.60, 0, 0.06)
    n = (P(0.60, 0, 0.1) - P(0.60, 0, 0)).normalized()
    M = Matrix.Translation(c) @ n.to_track_quat('Y', 'Z').to_matrix().to_4x4()
    t.push(M).use(trim).lathe([(0.20, -0.03), (0.21, 0.0), (0.2, 0.03), (0.17, 0.04), (0.155, 0.03), (0.15, 0.0)], 48, cap=False)
    t.use(glass).lathe([(0.155, 0.0), (0.15, 0.015), (0.08, 0.03), (0, 0.034)], 48)
    for i in range(12):
        a = tau * i / 12
        t.use(dark_m).rod((0.185 * cos(a), 0.03, 0.185 * sin(a)), (0.185 * cos(a), 0.042, 0.185 * sin(a)), 0.008, 6)
    t.pop()
    # handle and hinges
    t.use(trim).tube(spline([P(0.44, 0.42, 0.04), P(0.45, 0.44, 0.12), P(0.53, 0.44, 0.12), P(0.54, 0.42, 0.04)], 20), 0.016, 10)
    for tt in (0.40, 0.60):
        q = P(tt, -0.66, 0.03)
        t.use(trim).rod(q + V((0, -0.09, 0)), q + V((0, 0.09, 0)), 0.03, 16)
        t.use(dark_m).tube([P(tt, -0.66 - 0.03 * i, 0.02) for i in range(6)], 0.025, 8)
        t.tube([P(tt, -0.64 + 0.03 * i, 0.055) for i in range(6)], 0.02, 8)

    # panel seams around the body and a belt
    t.use(dark_m)
    for a in (1.5, 2.4, tau - 2.4, tau - 1.5):
        t.tube([P(0.12 + 0.76 * i / 40, a, 0.0) for i in range(41)], 0.005, 6)
    t.tube([P(0.80, tau * j / 96) for j in range(96)], 0.006, 6, closed=True)
    t.use(trim).grid([[P(tt, tau * j / 96, o) for j in range(96)] for tt, o in ((0.16, 0), (0.165, 0.02), (0.2, 0.02), (0.205, 0))], close_u=True)
    # crown cap and vent
    t.use(trim).grid([[P(tt, tau * j / 64, o) for j in range(64)] for tt, o in ((0.90, 0), (0.905, 0.015), (0.95, 0.02), (0.999, 0.02))], close_u=True, cap1=True)
    g.tube([P(0.895, tau * j / 96, 0.004) for j in range(96)], 0.006, 6, closed=True)

    # status panel beside the hatch
    c = P(0.50, 0.95, 0.0)
    n = (P(0.50, 0.95, 0.1) - c).normalized()
    M = Matrix.Translation(c) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    t.push(M).use(dark_m).box((0, 0, 0.0), (0.16, 0.26, 0.06), 0.015, 3).pop()
    g.push(M)
    for i in range(5):
        g.box((-0.02 + 0.0, 0.08 - i * 0.035, 0.031), (0.09 - 0.012 * (i % 3), 0.012, 0.004))
    g.pop()

    # cradle
    cr = Part('cradle').use(dark_m)
    cr.lathe([(0, 0), (1.05, 0), (1.07, 0.02), (1.07, 0.08), (1.04, 0.11), (0.8, 0.13), (0.62, 0.2), (0.55, 0.36), (0.6, 0.44), (0, 0.40)], 96)
    for i in range(6):
        a = tau * (i + 0.5) / 6
        dirv = V((sin(a), 0, cos(a)))
        cr.use(trim).tube(spline([dirv * 0.95 + V((0, 0.1, 0)), dirv * 0.93 + V((0, 0.3, 0)), P(0.2, a, 0.06), P(0.24, a, 0.02)], 16), lambda s: (0.05, 0.025), 10)
    cr.build(50, parent=R)
    g.torus((0, 0.115, 0), 1.0, 0.01, 96, 6)

    # service manifold at the back, with hoses and cables into the floor
    cb = Part('cables')
    c = P(0.36, pi, 0.0)
    cb.use(dark_m).box(c + V((0, 0, -0.04)), (0.6, 0.4, 0.2), 0.04, 3)
    rng = random.Random(4)
    for i in range(7):
        x = (i - 3) * 0.075
        big = i in (1, 5)
        r = 0.045 if big else 0.016
        s = V((x, c.y - 0.1 + rng.uniform(-0.05, 0.05), c.z - 0.1))
        e = V((x * 2.6, 0.0, -1.75 - rng.uniform(0, 0.2)))
        path = spline([s, s + V((x * 0.3, -0.05, -0.25)), V((x * 2, 0.35, -1.55)), V((e.x, 0.12, e.z + 0.05)), e], 60)
        cb.use(hose if big else rubber).tube(path, (lambda q, r=r: r * (1 + 0.12 * sin(q * 220))) if big else r, 12 if big else 8)
        cb.use(trim).rod(s + V((0, 0, 0.02)), s + V((0, -0.01, -0.08)), r * 1.5, 12)
    # a conduit hugs the back from the crown to the manifold
    cb.use(trim).tube([P(0.90 - 0.48 * i / 40, pi, 0.03) for i in range(41)], (0.05, 0.03), 12)
    for i in range(6):
        q = P(0.85 - 0.07 * i, pi, 0.035)
        cb.use(dark_m).box(q, (0.14, 0.03, 0.09), 0.01, 2)
    cb.use(dark_m).box((0, 0.02, -1.85), (0.9, 0.04, 0.45), 0.015, 2)
    cb.build(60, parent=R)
    t.build(60, parent=R)
    g.build(60, parent=R)
    socket('door', P(0.5, 0, 0.06), R)
    socket('inside', (0, 1.2, 0), R)
    socket('light', (0, 1.6, 1.4), R)
    return R
