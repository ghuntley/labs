# Light high-wing liaison aircraft in the manner of a 1940s Piper Cub. Nose +z, origin near the centre of gravity.
from _common import *

OD = '#565636'   # olive drab

def fus_sec(z, w, top, bot, wt=None):
    """Rounded-rectangle fuselage ring."""
    wt = wt or w * 0.92; h = top - bot
    pts = fillet([(0, top + 0.03), (wt, top), (w, top - h * 0.35), (w * 0.9, bot), (0, bot - 0.02), (-w * 0.9, bot), (-w, top - h * 0.35), (-wt, top)], min(w, h) * 0.3, 4)
    return np.c_[pts, np.full(len(pts), z)]

# z, half width, top, bottom
FK = [(-4.3, 0.04, 0.30, -0.05), (-3.6, 0.12, 0.36, -0.16), (-2.4, 0.24, 0.44, -0.34), (-1.2, 0.34, 0.52, -0.50), (-0.3, 0.40, 0.55, -0.58),
      (0.6, 0.41, 0.55, -0.60), (1.3, 0.40, 0.50, -0.58), (1.9, 0.36, 0.42, -0.50), (2.3, 0.27, 0.32, -0.36), (2.45, 0.16, 0.2, -0.2)]
F = curve(FK)

def fabric(X, o, ribs=0.3, axis=0):
    """Doped fabric over ribs and stringers."""
    P = X.P; q = P[:, axis] / ribs; f = np.abs(q - np.round(q)) * ribs
    tape = ss(0.03, 0.02, f); sag = np.sin(np.clip(f / (ribs / 2), 0, 1) * PI / 2)
    o.h = o.h + tape * 0.002 - sag * 0.006
    o.c = o.c * (1 + 0.10 * tape - 0.06 * sag)[:, None]
    # sun-bleached upper surfaces, oil and exhaust staining
    up = ss(0.2, 0.9, X.N[:, 1]); n = fbm(P, 1.5, 4, 3)
    o.c = mix(o.c, o.c * np.float32([1.35, 1.3, 1.15]) + 0.01, up * (0.3 + 0.5 * n))
    st = fbm(P * np.float32([6, 6, 0.4]), 3, 4, 9)
    o.c = o.c * (1 - 0.25 * ss(0.55, 0.8, st))[:, None]
    o.r = o.r + (n - 0.5) * 0.2

def fuselage_fx(X, o):
    P = X.P
    # stringers along the body and frame bays
    q = (P[:, 2] + 0.1) / 0.62; f = np.abs(q - np.round(q)) * 0.62
    s = np.abs(((P[:, 1] + 2) / 0.28) % 1 - 0.5) * 0.28
    aft = ss(1.3, 1.1, P[:, 2])
    o.h = o.h + aft * (ss(0.03, 0.0, f) * 0.006 + ss(0.03, 0.0, s) * 0.004)
    # cowling panel lines forward
    fwd = 1 - aft; pl = ss(0.012, 0.004, np.minimum(np.abs(P[:, 2] - 1.35), np.abs(P[:, 2] - 1.95)))
    pl = np.maximum(pl, ss(0.012, 0.004, np.abs(P[:, 1] - 0.05)) * fwd)
    o.h = o.h - pl * 0.004; o.c = o.c * (1 - 0.6 * pl)[:, None]
    n = fbm(P, 1.5, 4, 3); up = ss(0.2, 0.9, X.N[:, 1])
    o.c = mix(o.c, o.c * np.float32([1.35, 1.3, 1.15]) + 0.01, up * (0.3 + 0.5 * n))
    # grey underside
    o.c = mix(o.c, C('#77786e') * (0.8 + 0.4 * n)[:, None], ss(-0.5, -0.8, X.N[:, 1]))
    # exhaust soot along the lower right
    soot = ss(1.8, 1.2, P[:, 2]) * ss(-2.5, 0.5, P[:, 2]) * ss(0.35, 0.0, np.abs(P[:, 1] + 0.38 + (1.5 - P[:, 2]) * -0.03)) * (0.5 + fbm(P * np.float32([4, 8, 0.5]), 3, 3, 5))
    o.c = o.c * (1 - 0.6 * np.clip(soot, 0, 1) * np.where(P[:, 0] < 0, 1, 0.5))[:, None]
    # invasion stripes
    inv = (P[:, 2] < -1.75) & (P[:, 2] > -3.0); k = np.floor((P[:, 2] + 3.0) / 0.25).astype(int) % 2
    sc = np.where(k[:, None] == 0, C('#c8c6b8'), C('#1c1c1a')) * (0.75 + 0.35 * fbm(P, 6, 4, 2))[:, None]
    o.c = np.where(inv[:, None], mix(sc, o.c, ss(0.6, 0.8, fbm(P, 12, 4, 4)) * 0.6), o.c)

def wing_fx(X, o):
    fabric(X, o, 0.32, 0); P = X.P; ax = np.abs(P[:, 0])
    o.c = mix(o.c, C('#77786e') * (0.85 + 0.3 * fbm(P, 2, 3, 3))[:, None], ss(-0.3, -0.7, X.N[:, 1]))
    inv = (ax > 1.0) & (ax < 2.25); k = np.floor((ax - 1.0) / 0.25).astype(int) % 2
    sc = np.where(k[:, None] == 0, C('#c8c6b8'), C('#1c1c1a')) * (0.75 + 0.35 * fbm(P, 6, 4, 2))[:, None]
    o.c = np.where(inv[:, None], mix(sc, o.c, ss(0.6, 0.8, fbm(P, 12, 4, 4)) * 0.6), o.c)
    le = ss(0.75, 0.95, P[:, 2]) * ss(0.45, 0.65, fbm(P, 20, 4, 8)); o.over(le * 0.7, c=C('#8a8478'), r=0.6)

def make():
    p = Prop('plane', 2048, scale=8, ao=1.5, cav=0.15, edge=0.03, lods=(0.4, 0.12), nres=1024)
    p.cls('body', kind='plane'); p.cls('glass', kind='glass', atlas='-', clear=1, alpha=0.25, tint=[0.03, 0.04, 0.04])
    skinm = PM(OD, 0.55, worn=0.25, rust=0, dirt=0.3, fade=0.3, size=3, fn=fuselage_fx, under='steel')
    wingm = PM(OD, 0.6, worn=0.0, rust=0, dirt=0.25, fade=0.3, size=3, fn=wing_fx, noedge=True)
    tailm = PM(OD, 0.6, worn=0.0, rust=0, dirt=0.25, fade=0.3, size=3, fn=lambda X, o: fabric(X, o, 0.25, 0), noedge=True)
    finm = PM(OD, 0.6, worn=0.0, rust=0, dirt=0.25, fade=0.3, size=3, fn=lambda X, o: fabric(X, o, 0.25, 1), noedge=True)
    tube_m = PM(OD, 0.5, worn=0.4, rust=0.05, size=1); dark = FLAT('#1e1e1a', 0.8); metal = STEEL(c='#77756e', r=0.45, size=0.6)
    glass = GLASS()

    zs = np.r_[np.linspace(-4.3, 1.3, 26), np.linspace(1.4, 2.45, 12)]
    p.add(skinm, skin([fus_sec(z, *F(z)) for z in zs]))
    # cabin: open frame with glazing. wing centre section forms the roof
    WY, WZ, CH = 1.12, 0.95, 1.6
    cab = [(-1.75, 0.47), (-0.75, WY), (0.75, WY), (1.35, 0.49)]   # side silhouette (z, y)
    for s in (-1, 1):
        x = lambda z: s * (F(z)[0] * 0.93)
        pts = [(x(z) if y < 0.6 else s * 0.40, y, z) for z, y in cab]
        for a, b in zip(pts, pts[1:]): p.rod(tube_m, a, b, 0.025, 6)
        for z0, z1 in ((-0.75, -0.75), (0.05, 0.05), (0.75, 0.8)): p.rod(tube_m, (x(z0), 0.5, z0), (s * 0.40, WY, z1), 0.022, 6)
        p.rod(tube_m, (x(-1.75), 0.47, -1.75), (x(1.35), 0.5, 1.35), 0.03, 6)
        V = A([pts[0], pts[1], pts[2], pts[3], (x(0.6), 0.52, 0.6), (x(-0.8), 0.5, -0.8)])
        g = Mesh(V, np.tile([s, 0, 0.], (6, 1)), V[:, [2, 1]], [(0, 1, 5), (1, 4, 5), (1, 2, 4), (2, 3, 4)])
        p.add(glass, outward(g, (0, 0.6, 0)))
    def pane(a, b, c, d):
        V = A([a, b, c, d]); n = norm(np.cross(V[1] - V[0], V[2] - V[0])); g = Mesh(V, np.tile(n, (4, 1)), np.zeros((4, 2)), [(0, 1, 2), (0, 2, 3)])
        p.add(glass, outward(g, (0, 0.6, 0)))
    pane((-0.37, 0.5, 1.35), (0.37, 0.5, 1.35), (0.40, WY, 0.75), (-0.40, WY, 0.75))
    pane((-0.27, 0.47, -1.75), (0.27, 0.47, -1.75), (0.40, WY, -0.75), (-0.40, WY, -0.75))
    p.rod(tube_m, (0, 0.52, 1.35), (0, WY, 0.75), 0.018, 6)
    # interior and the Major at the controls
    p.box(dark, -0.36, 0.5, -1.3, 0.36, 0.56, 1.25, 0)
    p.box(dark, -0.36, 0.5, 1.0, 0.36, 0.68, 1.2, 0.02)
    seat = LE('#4a3020'); p.rb(seat, 0, 0.72, -0.55, 0.45, 0.4, 0.08, 0.03); p.rb(seat, 0, 0.72, 0.15, 0.45, 0.4, 0.08, 0.03)
    with p.on('pilot', (0, 0.55, 0.42)):
        jacket = LE('#5a3a22', 0.5); flesh = FLAT('#b08068', 0.5)
        p.blob(jacket, 0, 0.72, 0.40, 0.46, 0.42, 0.30, 0.6)
        p.ball(flesh, 0, 0.97, 0.43, 0.105, 14, sy=1.15)
        p.add(LE('#3e2818', 0.45), sphere(0.118, 14, 8, t0=-0.2), T(0, 0.985, 0.42) @ Sc(1, 1.1, 1.08))
        for s in (-1, 1):
            p.cyl(BRASS(), s * 0.045, 1.0, 0.52, 0.032, 0.03, 10, axis='z'); p.ball(LE('#3e2818'), s * 0.11, 0.95, 0.42, 0.04, 8, sc=(0.5, 1.2, 1))
            p.tube(jacket, [(s * 0.22, 0.82, 0.42), (s * 0.24, 0.66, 0.62), (s * 0.08, 0.68, 0.8)], 0.055, 8)

    # wings
    def wsec(x, k=1.0, dz=0.0):
        y = WY + 0.02 + x * 0.018; c = CH * k; return (x, y, WZ - (CH - c) * 0.35 + dz, c, 0.19 * (0.4 + 0.6 * k))
    inner = [wsec(x) for x in (0.0, 1.0, 2.0, 2.9)]
    outer = [wsec(2.9), wsec(3.8), wsec(4.6)]
    tip = [wsec(4.6), wsec(4.95, 0.93), wsec(5.2, 0.75), wsec(5.33, 0.5), wsec(5.38, 0.2)]
    for s, nm in ((1, 'L'), (-1, 'R')):
        M = Sc(s, 1, 1)
        p.add(wingm, foil(inner, 12, camber=0.03), M); p.add(wingm, foil(outer, 10, camber=0.03, t1=0.74), M); p.add(wingm, foil(tip, 12, camber=0.03), M)
        hx, hy, hz, hc, _ = wsec(3.7)
        with p.on('ail' + nm, (s * hx, hy + 0.03, hz - hc * 0.75)): p.add(wingm, foil(outer, 5, camber=0.03, t0=0.75), M)
        # V struts and jury struts
        root = A((s * 0.36, -0.5, 0.45)); f1 = A((s * 2.9, WY + 0.02, 0.62)); f2 = A((s * 2.9, WY + 0.0, -0.15))
        for a, b in ((root + (0, 0, 0.25), f1), (root - (0, 0, 0.3), f2)):
            p.add(tube_m, tube([a, b], 0.032, 8))
            m = a + (b - a) * 0.55; p.rod(tube_m, m, (m[0], WY + 0.03, m[2]), 0.016, 6)
        # star on upper left and lower right
        if s > 0: p.decal(draw.star(), (3.75, WY + 0.2, 0.3), (0, 1, 0), up=(0, 0, 1), w=1.9, depth=0.2, wear=0.25, facing=0.5)
        else: p.decal(draw.star(), (-3.75, WY + 0.05, 0.3), (0, -1, 0), up=(0, 0, 1), w=1.9, depth=0.2, wear=0.25, facing=0.5)
    # tail
    for s in (1, -1):
        M = Sc(s, 1, 1)
        st = [(0.05, 0.22, -3.35, 1.05, 0.07), (0.8, 0.22, -3.5, 0.95, 0.07), (1.3, 0.22, -3.75, 0.7, 0.06), (1.5, 0.22, -3.95, 0.45, 0.05), (1.55, 0.22, -4.1, 0.25, 0.03)]
        p.add(tailm, foil(st, 6, t1=0.55), M)
    with p.on('elev', (0, 0.22, -3.95)):
        for s in (1, -1):
            st = [(0.08, 0.22, -3.35, 1.05, 0.07), (0.8, 0.22, -3.5, 0.95, 0.07), (1.3, 0.22, -3.75, 0.7, 0.06), (1.5, 0.22, -3.95, 0.45, 0.05), (1.55, 0.22, -4.1, 0.25, 0.03)]
            p.add(tailm, foil(st, 5, t0=0.57), Sc(s, 1, 1))
    fin = [(0, 0.25, -3.3, 1.45, 0.09), (0, 0.7, -3.65, 1.15, 0.08), (0, 1.15, -3.95, 0.85, 0.07), (0, 1.4, -4.15, 0.55, 0.05), (0, 1.48, -4.3, 0.3, 0.03)]
    p.add(finm, foil(fin, 6, t1=0.55))
    with p.on('rudder', (0, 0.8, -4.25)): p.add(finm, foil(fin, 5, t0=0.57))
    for s in (1, -1):
        p.rod(metal, (0, 1.0, -4.05), (s * 1.0, 0.24, -3.9), 0.008, 4); p.rod(metal, (0, -0.05, -4.0), (s * 1.0, 0.2, -3.9), 0.008, 4)
    # engine: exposed cylinder heads, exhaust, propeller
    for s in (-1, 1):
        for z in (1.75, 2.05):
            with p.at(s * 0.3, 0.05, z):
                ax = 'x' if s > 0 else '-x'
                p.cyl(dark, 0, 0, 0, 0.07, 0.2, 10, axis=ax)
                with p.mode(lodk=2):
                    for k in range(5): p.cyl(metal, s * (0.06 + k * 0.025), 0, 0, 0.095, 0.01, 10, axis=ax)
                p.rb(metal, s * 0.22, 0, 0, 0.08, 0.13, 0.16, 0.03)
        p.add(dark, disc(0.09, 12).xf(Rx(PI / 2)), T(s * 0.17, 0.12, 2.36) @ Ry(s * 0.5))
    p.tube(IRON(rust=0.6), [(-0.3, -0.1, 1.9), (-0.36, -0.4, 1.8), (-0.38, -0.45, 1.3)], 0.035, 8)
    propw = W('#6a4020', 'fine', 0.3, size=0.6, worn=0.3, fn=lambda X, o: o.over((np.abs(X.P[:, 1] - 0.02) > 0.78).astype(float), c=C('#c8a020')))
    with p.on('prop', (0, 0.02, 2.58)):
        p.lathe(PM('#7a2a20', 0.4, worn=0.4, rust=0), 0, 0.02, 2.45, smoothprof([(0.17, 0), (0.15, 0.1), (0.09, 0.22), (0, 0.3)], 3), 16, axis='z')
        for s in (1, -1):
            secs = []
            for r_, c_, tw in ((0.08, 0.09, 0.9), (0.25, 0.15, 0.6), (0.5, 0.17, 0.4), (0.75, 0.14, 0.28), (0.9, 0.09, 0.22), (0.95, 0.03, 0.2)):
                a = np.linspace(0, TAU, 10, endpoint=False); ex, ez = np.cos(a) * c_ / 2, np.sin(a) * c_ * 0.09
                secs.append(np.c_[(ex * math.cos(tw) - ez * math.sin(tw)) * s, np.full(10, 0.02 + r_ * s), 2.58 + ex * math.sin(tw) + ez * math.cos(tw)])
            p.add(propw, skin(secs))
    p.mark('hub', 0, 0.02, 2.58)
    # undercarriage
    tyre = RUB('#232220', 0.85)
    for s in (-1, 1):
        hub = A((s * 0.92, -1.12, 0.75))
        p.rod(tube_m, (s * 0.33, -0.52, 1.05), hub, 0.03, 6); p.rod(tube_m, (s * 0.33, -0.55, 0.35), hub, 0.03, 6); p.rod(tube_m, (s * 0.05, -0.62, 0.75), hub, 0.028, 6)
        p.rod(dark, (s * 0.36, -0.55, 0.75), (s * 0.62, -0.85, 0.75), 0.045, 8)
        with p.at(*hub, ry=0 if s > 0 else PI):
            p.lathe(tyre, 0.06, 0, 0, [(0.13, -0.07), (0.2, -0.085), (0.25, -0.05), (0.26, 0), (0.25, 0.05), (0.2, 0.085), (0.13, 0.07)], 20, axis='x', angle=70)
            p.lathe(tube_m, 0.06, 0, 0, [(0, -0.06), (0.14, -0.07), (0.14, 0.07), (0.06, 0.06), (0, 0.09)], 14, axis='x')
    p.rod(metal, (0, -0.08, -3.9), (0, -0.3, -4.05), 0.02, 6); p.cyl(tyre, -0.03, -0.32, -4.07, 0.09, 0.06, 12, axis='x', bev=0.02)
    # markings
    for s in (1, -1):
        p.decal(draw.star(), (s * 0.33, 0.08, -1.15), (s, 0, 0), w=1.25, depth=0.3, wear=0.25)
        p.decal(text('480617', 'cond'), (s * 0.04, 0.75, -4.0), (s, 0, 0), w=0.42, depth=0.1, c='#c8a030', wear=0.2)
        p.decal(text('Miss Behave', 'script'), (s * 0.37, 0.22, 1.62), (s, 0, 0), w=0.55, depth=0.2, c='#d8c8a0', wear=0.2)
    # where custard lands: (x, y, z, radius)
    p.meta['splats'] = [[0.0, 0.1, 2.5, 0.75], [0.1, 0.85, 1.05, 0.7], [1.6, 1.25, 0.4, 1.0], [-0.4, 0.1, 0.2, 0.8], [-2.2, 1.25, 0.3, 1.1],
                        [0.38, 0.0, -1.0, 0.8], [3.6, 1.3, 0.2, 1.0], [-0.2, 0.6, -3.6, 0.9], [-3.9, 1.3, 0.3, 0.9], [0.3, -0.4, 1.6, 0.8]]
    return p
