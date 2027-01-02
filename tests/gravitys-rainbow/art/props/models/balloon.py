# Schnorp's patched balloon: a period gas-balloon rig (net, load ring, wicker car, sandbags) with a
# home-made burner. Basket floor at the origin. In the game the pilot's passenger stands near (-0.35, 0, -0.3) looking +z.
from _common import *

HW, RIM, TH = 0.92, 1.05, 0.07     # inner half width, rim height, wall thickness
RING_Y, RING_R = 2.55, 0.62
MOUTH_Y, MOUTH_R = 4.3, 1.5
GORES = 16
prof = fn1([(0, MOUTH_R), (0.08, 2.3), (0.2, 3.9), (0.35, 5.6), (0.5, 6.6), (0.62, 6.85), (0.75, 6.4), (0.87, 5.1), (0.95, 3.2), (1.0, 0.5)])
EH = 15.5
def env(t, a, off=0.0):
    t, a = np.broadcast_arrays(A(t), A(a)); r = prof(t)
    g = (a / TAU * GORES) % 1; bulge = np.sin(g * PI) ** 0.8 * 0.16 * np.sin(np.clip(t, 0, 1) * PI) ** 0.5
    rr = r + bulge + off
    return np.stack([rr * np.sin(a), MOUTH_Y + t * EH, rr * np.cos(a)], -1)


def wicker_maps(n=512):
    """Tileable stake-and-strand willow weave. 8 stakes across, 16 rows."""
    y, x = np.mgrid[0:n, 0:n] / n; S, Rw = 8, 16
    u, v = x * S, y * Rw; row = np.floor(v); fv = v - row
    ph = (u + row) * PI; over = np.cos(ph)                     # +1 in front of the stake
    strand = np.sqrt(np.clip(1 - ((fv - 0.5) * 2.05) ** 2, 0, 1))
    fu = (u + 0.5) % 1 - 0.5; stake = np.sqrt(np.clip(1 - (fu * 5) ** 2, 0, 1))
    hs = strand * (0.55 + 0.3 * over) + 0.1 * (strand > 0); hk = stake * 0.5
    h = np.maximum(hs, hk)
    R = np.random.default_rng(3); tint = R.random(Rw)[row.astype(int) % Rw]
    grain = tnoise(n, 4, 1, 3)
    fib = cv2.GaussianBlur(np.random.default_rng(5).random((n, n)).astype(np.float32), (0, 0), sigmaX=12, sigmaY=0.7); fib = (fib - fib.mean()) / fib.std()
    base = mix(C('#7a5530')[None, None], C('#b08a55')[None, None], np.clip(tint * 0.7 + grain * 0.5 - 0.1, 0, 1)[..., None])
    c = base * (0.35 + 0.75 * h)[..., None] * (1 + fib * 0.08)[..., None]
    c = np.where((hk > hs)[..., None], C('#5e4026') * (0.5 + hk)[..., None], c)
    return c.astype(np.float32), h.astype(np.float32), (0.55 + 0.3 * (1 - h)).astype(np.float32)


def envelope_maps(W=2048, H=1024):
    """u around the balloon, v from crown (top row) to mouth."""
    v, u = np.mgrid[0:H, 0:W].astype(np.float32); u /= W; t = 1 - v / H
    R = np.random.default_rng(11)
    g = u * GORES; gi = g.astype(int) % GORES; gf = g - np.floor(g)
    rows = 9; rv = t * rows + (gi % 2) * 0.5; ri = np.floor(rv).astype(int); rf = rv - ri
    pal = np.stack([C('#b8a27a'), C('#a8432c'), C('#c2ad84'), C('#8c7a58')])
    pick = np.where(gi % 4 == 1, 1, np.where(gi % 4 == 3, 3, (gi // 4) % 2 * 2))
    col = pal[pick]
    jit = R.random((GORES, rows + 2)).astype(np.float32); col = col * (0.82 + 0.3 * jit[gi, ri])[..., None]
    # replacement panels in odd cloth
    odd = (jit[(gi * 7) % GORES, ri] > 0.9)
    col = np.where(odd[..., None], mix(C('#6f7466'), C('#9a9480'), ((gi % 3) / 2)[..., None]), col)
    band = (np.abs(t - 0.62) < 0.035); col = np.where(band[..., None], C('#3e4a52') * (0.9 + 0.2 * jit[gi, 0])[..., None], col)
    big = tnoise(W, 6, 3, 5, H); fine = tnoise(W, 64, 4, 3, H); weave = tnoise(W, 256, 5, 1, H)
    col = col * (0.75 + 0.4 * big)[..., None] * (0.93 + 0.14 * fine)[..., None]
    # rain streaks
    st = cv2.resize(tnoise(512, 96, 6, 2, 16), (W, H)); col *= (1 - 0.25 * ss(0.55, 0.8, st) * ss(0.9, 0.3, t))[..., None]
    # seams and load tapes
    ds = np.minimum(gf, 1 - gf) * (W / GORES); dr = np.minimum(rf, 1 - rf) * (H / rows)
    seam = ss(5, 2, ds); pucker = np.sin(v * 0.9 + fine * 6) * ss(22, 3, ds) * 0.5 + np.sin(u * W * 0.7) * ss(14, 2, dr) * 0.3
    h = seam * 1.0 + ss(3, 1, dr) * 0.5 + pucker * 0.6 + (fine - 0.5) * 0.8 + (big - 0.5) * 3
    col *= (1 - 0.3 * seam - 0.15 * ss(3, 1, dr))[..., None]
    stitch = ((ds > 5) & (ds < 7) & ((v * 1.0) % 8 < 4)); col[stitch] *= 0.7
    # sewn-on patches
    pc = [C('#7d6a4a'), C('#a39a84'), C('#6a3a2a'), C('#59604a'), C('#c8b48c'), C('#4f5a66')]
    for i in range(46):
        cx, cy = R.integers(0, W), R.integers(int(H * 0.12), int(H * 0.95)); w, hh = R.integers(25, 110), R.integers(20, 90)
        ys, xs = np.mgrid[-hh - 6:hh + 6, -w - 6:w + 6]; ang = R.uniform(-0.4, 0.4)
        qx = xs * math.cos(ang) - ys * math.sin(ang); qy = xs * math.sin(ang) + ys * math.cos(ang)
        d = np.maximum(np.abs(qx) - w * 0.8, np.abs(qy) - hh * 0.8) if i % 3 else np.hypot(qx / w, qy / hh) * w - w * 0.8
        Y, X = (cy + ys) % H, (cx + xs) % W; inside = d < 0
        c = pc[i % len(pc)] * (0.8 + 0.4 * fine[Y, X])[..., None]
        if i % 5 == 0: c = c * (0.8 + 0.3 * ((qx // 10) % 2))[..., None]
        col[Y, X] = np.where(inside[..., None], c, col[Y, X] * (1 - 0.25 * ss(6, 0, d))[..., None])
        stc = (np.abs(d + 5) < 1.2) & (((qx + qy) // 4) % 2 == 0); col[Y[stc], X[stc]] = C('#2a2018')
        h[Y, X] += inside * 0.8 + stc * 0.5
    # soot toward the mouth, and the net's shadow baked lightly
    soot = ss(0.22, 0.0, t + (big - 0.5) * 0.12); col = mix(col, C('#2a2420'), (soot * 0.75)[..., None])
    rough = 0.7 + 0.2 * fine - 0.1 * seam
    trans = (1 - seam * 0.7) * (1 - soot * 0.8) * (0.7 + 0.3 * jit[gi, ri])
    return col.astype(np.float32), h.astype(np.float32), rough.astype(np.float32), trans.astype(np.float32)


def make():
    p = Prop('balloon', 2048, scale=3.0, ao=0.6, cav=0.06, cvx=0.03, th=0.2, edge=0.02, lods=(0.4, 0.15), dust=0.1)
    p.cls('body')
    c, h, r = wicker_maps()
    wick = tileset(p, 'wicker', c, h, r, strength=10, height=True, pom=0.012, pomFar=6)
    ec, eh, er, et = envelope_maps()
    envm = tileset(p, 'env', ec, eh, er, ao=et, strength=1.5, two=1, kind='env')

    leather = LE('#4a2c1a', 0.45, worn=0.7); rope = ROPE('#a8926a', 0.012); thick = ROPE('#9a845e', 0.02)
    wood = W('#7a5c3c', 'old', 0.75, size=1.0); willow = W('#8a6a40', 'pine', 0.5, size=0.5, worn=0.3)
    # ---- basket walls
    o = HW + TH / 2; path = rrect(2 * o, 2 * o, 0.16, 5)
    def wall(off, y0, y1, inward, nv=6):
        q = offset2(path, off); q = np.vstack([q, q[:1]]); q = along(q, 120)
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; ys = np.linspace(y0, y1, nv + 1)
        P = np.zeros((nv + 1, len(q), 3)); P[..., 0] = q[:, 0]; P[..., 2] = q[:, 1]; P[..., 1] = ys[:, None]
        tile = 0.32; UV = np.stack(np.meshgrid(L / (L[-1] / round(L[-1] / tile)), -ys / tile), -1)
        g = grid(P, UV); out = (g.N * g.P).sum() > 0
        return g.flip() if out == inward else g
    p.add(wick, wall(TH / 2, -0.06, RIM - 0.05, False)); p.add(wick, wall(-TH / 2, 0.0, RIM - 0.05, True))
    loop3 = lambda off, y: (lambda q: np.c_[q[:, 0], np.full(len(q), y), q[:, 1]])(offset2(path, off))
    # padded leather rim with stitched bands
    p.sweep(leather, [(math.cos(a) * 0.065, math.sin(a) * 0.05) for a in np.linspace(0, TAU, 12, endpoint=False)], loop3(0, RIM - 0.05), closed=True, loop=True, fixed_up=True)
    p.sweep(leather, rrect(0.1, 0.12, 0.03, 2), loop3(0.005, 0.0), closed=True, loop=True, fixed_up=True)
    for y in (0.36, 0.68):   # woven wales
        for k in (-1, 1): p.rope(ROPE('#8a6a40', 0.016), along(np.vstack([loop3(TH / 2 + 0.004, y + k * 0.016), loop3(TH / 2 + 0.004, y + k * 0.016)[:1]]), 100)[:-1], 0.016, 6, loop=True)
    # floor boards and skids
    for i in range(10):
        x0 = -HW + i * HW / 5; p.box(wood, x0 + 0.003, -0.04, -HW, x0 + HW / 5 - 0.003, 0, HW, 0.005)
    for x in (-0.6, 0, 0.6): p.box(wood, x - 0.04, -0.14, -1.0, x + 0.04, -0.05, 1.0, 0.01)
    # vertical load ropes woven through the wall, rising to the ring
    corners = [A((sx * o, 0, sz * o)) for sx, sz in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    anchors = []
    for s in range(4):
        a, b = corners[s], corners[(s + 1) % 4]; nrm = norm((a + b) / 2)
        for f in (0.2, 0.5, 0.8):
            q = a + (b - a) * f; anchors.append((q, nrm))
            p.rope(thick, [q + nrm * 0.04 + (0, -0.05, 0), q + nrm * 0.045 + (0, 0.5, 0), q + nrm * 0.05 + (0, RIM - 0.08, 0)], 0.018, 6)
    for i, (q, nrm) in enumerate(anchors):
        top = q + (0, RIM + 0.12, 0); ang = math.atan2(q[0], q[2]); ringp = A((math.sin(ang) * RING_R, RING_Y, math.cos(ang) * RING_R))
        p.rope(rope, [q + nrm * 0.05 + (0, RIM - 0.1, 0), q + nrm * 0.07 + (0, RIM, 0), top], 0.013, 6)
        p.rope(rope, [top, ringp], 0.011, 6)
        d = norm(ringp - top); side = norm(np.cross(d, UP3))
        p.rod(willow, top - side * 0.05 + d * 0.1, top + side * 0.05 + d * 0.1, 0.014, 6)   # toggle
    # corner uprights carrying the burner frame
    for cpos in corners:
        k = cpos * 0.93; topc = cpos * 0.36 + (0, 2.25, 0)
        p.tube(willow, spline([k + (0, 0.6, 0), k + (0, 1.3, 0), k * 0.8 + (0, 1.85, 0), topc], 5), 0.022, 8)
        p.tube(leather, [k + (0, 1.08, 0), k + (0, 1.3, 0), k * 0.93 + (0, 1.5, 0)], 0.03, 8)
    # load ring
    p.rope(ROPE('#8a7450', 0.03), [(math.sin(a) * RING_R, RING_Y, math.cos(a) * RING_R) for a in np.linspace(0, TAU, 40, endpoint=False)], 0.03, 8, loop=True)

    # ---- burner
    brass, copper, iron = BRASS(size=0.4), COPPER(size=0.4, tarnish=0.7), IRON(rust=0.2, size=0.5)
    by = 2.2
    sq = [(sx * 0.36 * o, by + 0.05, sz * 0.36 * o) for sx, sz in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    p.tube(iron, sq, 0.018, 8, loop=True); p.rod(iron, sq[0], sq[2], 0.014); p.rod(iron, sq[1], sq[3], 0.014)
    p.lathe(brass, 0, by - 0.12, 0, [(0, 0), (0.06, 0), (0.08, 0.03), (0.08, 0.12), (0.11, 0.16), (0.11, 0.2), (0.05, 0.22), (0.03, 0.3), (0, 0.3)], 20)
    p.spring(copper, (0, by + 0.1, 0), (0, by + 0.42, 0), 0.13, 0.016, 7, 14)
    p.spring(copper, (0, by + 0.12, 0), (0, by + 0.36, 0), 0.085, 0.013, 5, 12)
    for k in range(4):
        a = k * TAU / 4 + 0.4; p.rod(iron, (math.cos(a) * 0.15, by + 0.05, math.sin(a) * 0.15), (math.cos(a) * 0.15, by + 0.45, math.sin(a) * 0.15), 0.008, 6)
    p.torus(iron, 0, by + 0.45, 0, 0.15, 0.012, 24, 6); p.torus(iron, 0, by + 0.08, 0, 0.16, 0.014, 24, 6)
    p.lathe(GLOW('#ff9040', 0.6), 0, by + 0.17, 0, [(0.03, 0), (0.035, 0.03), (0, 0.05)], 10)
    # blast valve and pull cord
    p.rod(brass, (0.07, by - 0.05, 0), (0.2, by - 0.1, 0.05), 0.012, 6)
    p.rope(ROPE('#8a2a20', 0.006), [(0.2, by - 0.1, 0.05), (0.21, 1.75, 0.06)], 0.006, 5); p.cyl(willow, 0.16, 1.74, 0.06, 0.015, 0.1, 8, axis='x')
    with p.at(0, by - 0.05, 0, ry=PI * 0.85): gauge(p, 0, 0, 0.07, 0.05, dial('ATM', 5, 20, needle=0.6, px=256))
    p.mark('burner', 0, by + 0.42, 0)

    # gas cylinders in the back-right corner, hoses up the upright
    tankm = PM('#6e2a20', 0.45, worn=0.6, rust=0.3, chip=0.2, size=0.8)
    for j, (x, z) in enumerate(((0.74, -0.72), (0.74, -0.40))):
        p.lathe(tankm, x, 0, z, [(0, 0.0), (0.13, 0.0), (0.14, 0.02), (0.14, 0.62)] + [(0.14 * math.cos(a), 0.62 + 0.12 * math.sin(a)) for a in np.linspace(0.3, 1.3, 5)] + [(0.03, 0.75), (0, 0.75)], 20)
        p.cyl(brass, x, 0.74, z, 0.025, 0.08, 8); p.torus(IRON(), x, 0.84, z, 0.04, 0.008, 12, 5); p.cyl(brass, x, 0.82, z, 0.01, 0.03, 6)
        for y in (0.25, 0.55): p.torus(leather, x, y, z, 0.143, 0.012, 20, 4)
        k = corners[1] * 0.93
        p.tube(RUB('#1c1a18', 0.6), spline([(x, 0.8, z), (x + 0.05, 0.95, z - 0.05 * j), k * 0.97 + (0.03 * j, 1.3, 0), k * 0.8 + (0.03 * j, 1.83, 0), k * 0.4 + (0, 2.15, 0), (0.06, by - 0.08, -0.03 * j)], 6), 0.014, 6)

    # ---- pie crates
    slat = W('#a08058', 'raw', 0.75, size=0.7, worn=0.5)
    def piecrate(x, y, z, ry, pies=True, w=0.62, d=0.34, h=0.16):
        with p.at(x, y, z, ry):
            p.box(slat, -w / 2, 0, -d / 2, w / 2, 0.015, d / 2, 0.003)
            for sx in (-1, 1):
                for sz in (-1, 1): p.box(slat, sx * (w / 2 - 0.02) - 0.018, 0, sz * (d / 2 - 0.02) - 0.018, sx * (w / 2 - 0.02) + 0.018, h, sz * (d / 2 - 0.02) + 0.018, 0.004)
            for yy in (0.03, 0.095):
                for s in (-1, 1):
                    p.box(slat, -w / 2, yy, s * d / 2 - 0.008, w / 2, yy + 0.05, s * d / 2 + 0.008, 0.003)
                    p.box(slat, s * w / 2 - 0.008, yy, -d / 2, s * w / 2 + 0.008, yy + 0.05, d / 2, 0.003)
            if pies:
                for i in (-1, 1):
                    with p.at(i * 0.145, 0.06, 0, ry=i + x): pie(p, 0.125, 28, lo=True)
    # stack in the front-left corner, inside
    for k in range(5): piecrate(-0.56, k * 0.165, 0.70, 0.03 * (k % 2) - 0.02 + (0.1 if k == 4 else 0), pies=k == 4)
    p.decal(text('CUSTARD', 'stencil'), (-0.56, 0.165 * 3 + 0.12, 0.70 - 0.178), (0, 0, -1), w=0.3, depth=0.02, c='#3a1c14', wear=0.3)
    # more crates slung outside the front and left walls, pies showing over the rim
    for (x, z, ry) in ((0.25, 1.2, 0.0), (-1.2, 0.1, PI / 2), (-1.2, -0.6, PI / 2)):
        for k in range(3): piecrate(x, 0.62 + k * 0.165, z, ry, pies=k == 2)
        with p.at(x, 0, z, ry):
            for s in (-1, 1): p.rope(rope, [(s * 0.25, 1.0, -0.24), (s * 0.25, 1.13, -0.17), (s * 0.25, 1.13, 0.18), (s * 0.25, 0.61, 0.18), (s * 0.25, 0.61, -0.18), (s * 0.25, 0.9, -0.2)], 0.01, 5)
    # one pie waiting on the rim
    with p.at(-0.15, RIM + 0.035, o, ry=1): pie(p, 0.12, 32, lo=True)

    # sandbags hung outside
    hess = CL('#8a7656', src='hessian_230', size=0.3, fold=0.01, dirt=0.5)
    for i, (q, nrm) in enumerate(anchors):
        if i % 3 != 1 and not (q[2] > 0.9 or q[0] < -0.9):
            c0 = q + nrm * 0.16 + (0, 0.42, 0)
            g = lathe(smoothprof([(0, -0.2), (0.09, -0.18), (0.12, -0.08), (0.11, 0.05), (0.05, 0.15), (0.025, 0.19), (0.04, 0.24), (0, 0.23)], 3), 14)
            p.add(hess, roughen(g, 0.012, 12, i), T(*c0))
            p.rope(rope, [c0 + (0, 0.19, 0), q + nrm * 0.08 + (0, RIM - 0.02, 0), q + (0, RIM + 0.01, 0)], 0.008, 5)
            p.torus(rope, *(c0 + (0, 0.19, 0)), 0.03, 0.01, 10, 4)
    # instruments hung on the left
    with p.at(-0.62, 1.55, -0.25, ry=PI / 2 + 0.5):
        p.rb(W('#5a3a22', 'fine', 0.4, size=0.4), 0, 0, 0, 0.3, 0.17, 0.05, 0.01)
        gauge(p, -0.07, 0, 0.02, 0.062, dial('METRES', 8, 4000, needle=0.12, px=256, step=2)); gauge(p, 0.07, 0, 0.02, 0.062, dial('m/s', 6, 6, needle=0.5, px=256, red=None))
        for s in (-1, 1): p.rope(rope, [(s * 0.12, 0.08, 0), (s * 0.1, 1.0, -0.12)], 0.006, 4)
    coil(p, ROPE('#a8926a', 0.014), -0.68, 0.0, -0.68, 0.17, 0.014, 4, 3)

    # ---- envelope
    p.bone('env', (0, RING_Y, 0))
    nt, na = 40, GORES * 6
    t = np.linspace(0, 1, nt + 1); a = np.linspace(0, TAU, na + 1); TT, AA = np.meshgrid(t, a, indexing='ij')
    P = env(TT, AA); g = grid(P, np.stack([AA / TAU, 1 - TT], -1))
    with p.on('env'):
        p.add(envm, g)
        p.add(LE('#3a2a20', 0.6), tube(env(np.zeros(49), np.linspace(0, TAU, 49))[:-1], 0.06, 6, loop=True), dens=0.3)
        p.lathe(wood, 0, MOUTH_Y + EH - 0.05, 0, [(0.7, -0.1), (0.6, 0.1), (0, 0.2)], 16)
        # flying wires and net
        netm = FLAT('#6e5c40', 0.9, dens=0.1, noedge=True)
        NN = 16
        for i in range(NN):
            a0 = i * TAU / NN
            top = env(0.36, a0, 0.05); bot = A((math.sin(a0) * RING_R, RING_Y, math.cos(a0) * RING_R))
            mid = env(0.02, a0, 0.25)
            p.tube(netm, [bot, mid, env(0.2, a0, 0.08), top], 0.012, 4, caps=False)
        rowsN = 9
        with p.mode(lodk=2):
            for j in range(rowsN):
                t0, t1 = 0.36 + j * 0.068, 0.36 + (j + 1) * 0.068
                for i in range(NN):
                    for sgn in (1, -1):
                        a0 = (i + 0.5 * (j % 2)) * TAU / NN; a1 = a0 + sgn * TAU / NN / 2
                        ts = np.linspace(t0, t1, 3); p.tube(netm, env(ts, np.linspace(a0, a1, 3), 0.04), 0.014, 3, caps=False)
    p.meta.update(mouth=MOUTH_Y)
    return p
UP3 = A((0, 1, 0))
