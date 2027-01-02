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


def wicker_maps(W=512, H=1024):
    """Willow weave for the full height of the wall, tiling sideways (0.55 m across, 1.1 m tall).
    Bands of close randing alternate with twisted wales and darker unpeeled willow."""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); u = x / W; v = y / H
    R = np.random.default_rng(3); S = 10
    rows = 64
    # rows wander a little
    wob = (tnoise(W, 4, 11, 2, H) - 0.5) * 0.25
    rv = v * rows + wob; row = np.floor(rv).astype(int); fv = rv - row; ri = row % rows
    band = np.zeros(rows, int)   # 0 randing, 1 wale, 2 dark
    for b0 in (6, 30, 54): band[b0:b0 + 4] = 1
    band[18:22] = 2; band[42:46] = 2
    kind = band[ri]
    su = u * S
    thick = (0.86 + 0.14 * R.random(rows))[ri]
    # randing: one strand over and under
    over = np.cos((su + row) * PI)
    prof = np.sqrt(np.clip(1 - ((fv - 0.5) * 2 / thick) ** 2, 0, 1))
    hs = prof * (0.62 + 0.28 * over)
    # wale: three strands twisted
    tw = (su * 1.0 + (fv - 0.5) * 0.9 + (row % 2) * 0.5) % 1
    hw = np.sqrt(np.clip(1 - ((tw - 0.5) * 2) ** 2, 0, 1)) * np.sqrt(np.clip(1 - ((fv - 0.5) * 2) ** 2, 0, 1) * 0.6 + 0.4) * 1.05
    hs = np.where(kind == 1, hw, hs)
    fu = (su + 0.5) % 1 - 0.5; stake = np.sqrt(np.clip(1 - (fu * 6) ** 2, 0, 1)) * 0.42
    h = np.maximum(hs, stake)
    # colour per strand, drifting along its length
    tint = R.random(rows)[ri]
    along_ = cv2.resize(R.random((rows, 4)).astype(np.float32), (W, rows), interpolation=cv2.INTER_CUBIC)[ri, x.astype(int)]
    fib = cv2.GaussianBlur(R.random((H, W)).astype(np.float32), (0, 0), sigmaX=14, sigmaY=0.6); fib = (fib - fib.mean()) / fib.std()
    big = tnoise(W, 3, 1, 4, H)
    k = np.clip(tint * 0.6 + along_ * 0.5 - 0.05, 0, 1)[..., None]
    base = mix(C('#6e4a2a')[None, None], C('#a8804e')[None, None], k)
    base = np.where((kind == 2)[..., None], mix(C('#3e2a1a')[None, None], C('#5c3e26')[None, None], k), base)
    base = np.where((kind == 1)[..., None], base * 0.85, base)
    c = base * (0.4 + 0.85 * np.clip(h, 0, 1))[..., None] * (1 + fib * 0.07)[..., None] * (0.85 + 0.3 * big)[..., None]
    c = np.where((stake > hs)[..., None], C('#4e3622') * (0.4 + stake)[..., None], c)
    # grime gathers low on the wall
    c = c * (1 - 0.3 * ss(0.7, 1.0, v + (big - 0.5) * 0.2))[..., None]
    r = 0.5 + 0.35 * (1 - np.clip(h, 0, 1)) + (big - 0.5) * 0.15
    return c.astype(np.float32), np.clip(h, 0, 1).astype(np.float32), r.astype(np.float32)


def envelope_maps(W=2048, H=1024):
    """u around the balloon, v from crown (top row) to mouth."""
    v, u = np.mgrid[0:H, 0:W].astype(np.float32); u /= W; t = 1 - v / H
    R = np.random.default_rng(11)
    g = u * GORES; gi = g.astype(int) % GORES; gf = g - np.floor(g)
    rows = 11; rv = t * rows + (gi % 2) * 0.5; ri = np.floor(rv).astype(int); rf = rv - ri
    # faded doped cotton in alternating gores
    pal = np.stack([C('#b5a27e'), C('#8e3b2a'), C('#bcae8c'), C('#8a7a5c')])
    pick = np.where(gi % 4 == 1, 1, np.where(gi % 4 == 3, 3, (gi // 4) % 2 * 2))
    col = pal[pick]
    jit = R.random((GORES, rows + 2)).astype(np.float32); col = col * (0.88 + 0.22 * jit[gi, ri])[..., None]
    odd = (jit[(gi * 7) % GORES, ri] > 0.93)
    col = np.where(odd[..., None], mix(C('#7a7a68'), C('#9c927a'), ((gi % 3) / 2)[..., None]), col)
    band = (np.abs(t - 0.64) < 0.03); col = np.where(band[..., None], C('#454c50') * (0.9 + 0.2 * jit[gi, 0])[..., None], col)
    big = tnoise(W, 6, 3, 5, H); fine = tnoise(W, 64, 4, 3, H); mid = tnoise(W, 20, 8, 4, H)
    # sun fade on the crown, general weathering
    lum = col.mean(-1, keepdims=True)
    col = mix(col, lum * 1.15 + 0.02, (ss(0.55, 1.0, t) * 0.35 + (big - 0.5) * 0.3).clip(0, 1)[..., None])
    col = col * (0.82 + 0.3 * big)[..., None] * (0.94 + 0.12 * fine)[..., None] * (0.93 + 0.14 * mid)[..., None]
    st = cv2.resize(tnoise(512, 128, 6, 2, 12), (W, H)); col *= (1 - 0.2 * ss(0.55, 0.85, st) * ss(0.95, 0.3, t))[..., None]
    # seams, load tapes and the wrinkles that radiate from them
    gw = W / GORES; rh = H / rows
    ds = np.minimum(gf, 1 - gf) * gw; dr = np.minimum(rf, 1 - rf) * rh
    seam = ss(4, 2, ds); hseam = ss(2.5, 1, dr)
    wr = np.sin(v * 0.35 + gf * 9 + mid * 8) * ss(30, 3, ds) * mid
    wr2 = np.sin(u * W * 0.45 + rf * 8 + fine * 4) * ss(18, 2, dr) * 0.6
    # tension creases fanning up from the mouth
    fan = np.sin(g * TAU * 5 + t * 30 + mid * 6) * ss(0.35, 0.02, t)
    h = seam * 1.2 + hseam * 0.6 + wr * 0.5 + wr2 * 0.3 + fan * 1.5 + (fine - 0.5) * 0.6 + (mid - 0.5) * 2.0
    col *= (1 - 0.28 * seam - 0.15 * hseam - 0.06 * wr)[..., None]
    trans = (1 - seam * 0.75) * (1 - hseam * 0.5) * (0.75 + 0.25 * jit[gi, ri])
    trans = np.where(pick == 1, trans * 0.75, trans) * np.where(band, 0.5, 1)
    # sewn-on repairs, sized for the stretch of the mapping at their latitude
    pc = [C('#8a7656'), C('#a89c80'), C('#74402e'), C('#6c6c58'), C('#c0ae88'), C('#5e6468')]
    for i in range(34):
        cy = int(R.integers(int(H * 0.15), int(H * 0.9))); cx = int(R.integers(0, W)); tt = 1 - cy / H
        circ = TAU * float(prof(tt)); mx, my = W / circ, H / EH   # pixels per metre
        wm, hm = R.uniform(0.25, 0.8), R.uniform(0.2, 0.6)
        w, hh = int(wm * mx * 1.3) + 6, int(hm * my * 1.3) + 6
        ys, xs = np.mgrid[-hh:hh, -w:w]; ang = R.uniform(-0.25, 0.25)
        X_, Y_ = xs / mx, ys / my
        qx = X_ * math.cos(ang) - Y_ * math.sin(ang); qy = X_ * math.sin(ang) + Y_ * math.cos(ang)
        rr_ = 0.06
        ex, ey = np.abs(qx) - wm + rr_, np.abs(qy) - hm + rr_
        d = np.hypot(np.maximum(ex, 0), np.maximum(ey, 0)) + np.minimum(np.maximum(ex, ey), 0) - rr_
        Y, X = (cy + ys) % H, (cx + xs) % W; inside = d < 0
        c = pc[i % len(pc)] * (0.85 + 0.3 * fine[Y, X])[..., None] * (0.9 + 0.2 * mid[Y, X])[..., None]
        if i % 6 == 0: c = c * (0.9 + 0.15 * ((qx // 0.08) % 2))[..., None]
        col[Y, X] = np.where(inside[..., None], c, col[Y, X] * (1 - 0.2 * ss(0.05, 0, d))[..., None])
        stc = (np.abs(d + 0.035) < 0.012) & (((qx + qy) / 0.05).astype(int) % 2 == 0); col[Y[stc], X[stc]] *= 0.55
        h[Y, X] += inside * 0.7 + stc * 0.4
        trans[Y, X] *= np.where(inside, 0.45, 1)
    soot = ss(0.2, 0.0, t + (big - 0.5) * 0.12); col = mix(col, C('#2a2420'), (soot * 0.75)[..., None])
    rough = 0.62 + 0.2 * fine - 0.1 * seam + (big - 0.5) * 0.1
    trans = trans * (1 - soot * 0.85)
    return col.astype(np.float32), h.astype(np.float32), rough.astype(np.float32), trans.astype(np.float32)


def rim_fx(X, o):
    # hand-polished and scuffed along the top of the padding
    n = fbm(X.P, 9, 4, 5); f = fbm(X.P, 60, 3, 6); top = ss(0.3, 0.9, X.N[:, 1])
    o.over(top * ss(0.45, 0.75, n) * 0.5, c=C('#7a5236'), r=0.38)
    o.over(ss(0.7, 0.8, f) * top * 0.4, c=C('#8a6448'), r=0.6)
    o.h = o.h + (fbm(X.P, 14, 3, 9) - 0.5) * 0.004


def make():
    p = Prop('balloon', 2048, scale=3.0, ao=0.6, cav=0.06, cvx=0.03, th=0.2, edge=0.02, lods=(0.4, 0.15), dust=0.08, nres=1024, cq=78, tiny=0.0003)
    p.cls('body')
    c, h, r = wicker_maps()
    wick = tileset(p, 'wicker', c, h, r, strength=7, height=True, pom=0.007, pomFar=5, small={'o': 0.5})
    ec, eh, er, et = envelope_maps()
    envm = tileset(p, 'env', ec, eh, er, ao=et, strength=1.5, two=1, kind='env', small={'o': 0.5, 'n': 0.5})

    leather = LE('#4a2c1a', 0.5, src='Leather037', size=0.35, worn=0.0, con=1.0, fn=rim_fx); rope = ROPE('#a8926a', 0.012); thick = ROPE('#9a845e', 0.02)
    wood = W('#7a5c3c', 'old', 0.75, size=1.0); willow = W('#8a6a40', 'pine', 0.55, size=0.5, worn=0.2, dens=0.6)
    # ---- basket walls
    o = HW + TH / 2; path = rrect(2 * o, 2 * o, 0.16, 5)
    def wall(off, y0, y1, inward, nv=6):
        q = offset2(path, off); q = np.vstack([q, q[:1]]); q = along(q, 120)
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; ys = np.linspace(y0, y1, nv + 1)
        P = np.zeros((nv + 1, len(q), 3)); P[..., 0] = q[:, 0]; P[..., 2] = q[:, 1]; P[..., 1] = ys[:, None]
        tile = 0.55; UV = np.stack(np.meshgrid(L / (L[-1] / round(L[-1] / tile)), 1 - (ys + 0.06) / 1.1), -1)
        g = grid(P, UV); out = (g.N * g.P).sum() > 0
        return g.flip() if out == inward else g
    p.add(wick, wall(TH / 2, -0.06, RIM - 0.05, False, 2)); p.add(wick, wall(-TH / 2, 0.0, RIM - 0.05, True, 2))
    loop3 = lambda off, y: (lambda q: np.c_[q[:, 0], np.full(len(q), y), q[:, 1]])(offset2(path, off))
    # padded leather rim with stitched bands
    p.sweep(leather, [(math.cos(a) * 0.065, math.sin(a) * 0.05) for a in np.linspace(0, TAU, 12, endpoint=False)], loop3(0, RIM - 0.05), closed=True, loop=True, fixed_up=True)
    p.sweep(leather, rrect(0.1, 0.12, 0.03, 2), loop3(0.005, 0.0), closed=True, loop=True, fixed_up=True)
    # lashings that bind the rim padding
    ring_ = along(np.vstack([loop3(0, 0), loop3(0, 0)[:1]]), 17)[:-1]
    with p.mode(lodk=1):
        for i, q in enumerate(ring_):
            tg = norm(ring_[(i + 1) % 16] - ring_[i - 1])
            p.add(LE('#2e1c12', 0.55, src='Leather037', worn=0), torus(0.058, 0.005, 12, 4).xf(Sc(1.13, 2.5, 0.88)).xf(Rx(PI / 2)), align(q + (0, RIM - 0.05, 0), q + (0, RIM - 0.05, 0) + tg))
    # floor boards and skids
    for i in range(10):
        x0 = -HW + i * HW / 5; e_ = HW - (0.08 if i in (0, 9) else 0); p.box(wood, x0 + 0.003, -0.04, -e_, x0 + HW / 5 - 0.003, 0, e_, 0.005)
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
        d = norm(ringp - top); side = norm(np.cross(d, UP3)); tg_ = top + d * 0.12
        p.rope(rope, spline([q + nrm * 0.05 + (0, RIM - 0.1, 0), q + nrm * 0.075 + (0, RIM - 0.03, 0), q + nrm * 0.05 + (0, RIM + 0.03, 0), top], 3), 0.013, 6)
        # eye spliced around a wooden toggle
        p.rope(rope, spline([top, tg_ - side * 0.022 - d * 0.04, tg_ + d * 0.022, tg_ + side * 0.022 - d * 0.04, top], 2), 0.007, 5)
        p.rope(rope, [tg_, ringp], 0.011, 6)
        p.add(willow, limb([tg_ - side * 0.045, tg_ - side * 0.015, tg_ + side * 0.015, tg_ + side * 0.045], [0.007, 0.013, 0.013, 0.007], 6))
        p.add(ROPE('#6a5a40', 0.008), tube([top - d * 0.03, top + d * 0.03], 0.016, 6))   # whipping
    # corner uprights carrying the burner frame
    for cpos in corners:
        k = cpos * 0.93; topc = cpos * 0.36 + (0, 2.25, 0)
        up_ = spline([k + (0, 0.6, 0), k + (0, 1.3, 0), k * 0.8 + (0, 1.85, 0), topc], 6)
        p.tube(willow, up_, 0.022, 8)
        p.tube(leather, up_[3:9], 0.03, 10)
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
                    with p.at(i * 0.145, 0.045, 0, ry=i + x): pie(p, 0.125, 24, lo=True, share='pie')
    # stack in the front-left corner, inside
    for k in range(5): piecrate(-0.56, k * 0.165, 0.70, 0.03 * (k % 2) - 0.02 + (0.1 if k == 4 else 0), pies=k == 4)
    p.decal(text('CUSTARD', 'stencil'), (-0.56, 0.165 * 3 + 0.12, 0.70 - 0.178), (0, 0, -1), w=0.3, depth=0.02, c='#3a1c14', wear=0.3)
    # more crates slung outside the front and left walls, pies showing over the rim
    for (x, z, ry) in ((0.3, 1.2, 0.0), (-1.2, 0.35, -PI / 2), (-1.2, -0.4, -PI / 2)):
        for k in range(3): piecrate(x, 0.62 + k * 0.165, z, ry, pies=k == 2)
        with p.at(x, 0, z, ry):
            for s in (-1, 1): p.rope(rope, fillet([(s * 0.25, 0.9, -0.3), (s * 0.25, 1.07, -0.3), (s * 0.25, 1.07, -0.19), (s * 0.25, 1.12, -0.17), (s * 0.25, 1.12, 0.185), (s * 0.25, 0.61, 0.185), (s * 0.25, 0.61, -0.185), (s * 0.25, 1.0, -0.2)], 0.03, 2, closed=False), 0.01, 5)
    # one pie waiting on the rim
    with p.at(-0.15, RIM + 0.03, o, ry=1): pie(p, 0.125, 24, lo=True, share='pie')

    # sandbags hung outside
    hess = CL('#8a7656', src='hessian_230', size=0.3, fold=0.01, dirt=0.5)
    for i, (q, nrm) in enumerate(anchors):
        if i % 3 != 1 and not (q[2] > 0.9 or q[0] < -0.9):
            c0 = q + nrm * 0.16 + (0, 0.42, 0)
            g = lathe(smoothprof([(0, -0.2), (0.1, -0.19), (0.13, -0.12), (0.12, 0.0), (0.07, 0.12), (0.028, 0.19), (0.05, 0.25), (0, 0.235)], 3), 20)
            def folds(P, i=i):
                an = np.arctan2(P[:, 0], P[:, 2]); k_ = 1 + 0.12 * np.sin(an * 9 + i) * ss(0.0, 0.2, P[:, 1]); P = P.copy(); P[:, 0] *= k_; P[:, 2] *= k_ * 0.8; return P
            p.add(hess, roughen(deform(g, folds), 0.01, 12, i), T(*c0) @ Ry(math.atan2(nrm[0], nrm[2])))
            p.rope(rope, [c0 + (0, 0.19, 0), q + nrm * 0.08 + (0, RIM - 0.02, 0), q + (0, RIM + 0.01, 0)], 0.008, 5)
            p.torus(rope, *(c0 + (0, 0.19, 0)), 0.03, 0.01, 10, 4)
    # instruments strapped to the front-right upright, facing the passenger
    ip = A((0.86, 1.36, 0.86))
    with p.at(*ip, ry=-PI * 0.75):
        p.rb(W('#5a3a22', 'fine', 0.4, size=0.4), 0, 0, 0.06, 0.3, 0.17, 0.05, 0.01)
        gauge(p, -0.07, 0, 0.08, 0.062, dial('METRES', 8, 4000, needle=0.12, px=256, step=2)); gauge(p, 0.07, 0, 0.08, 0.062, dial('m/s', 6, 6, needle=0.5, px=256, red=None))
        for y_ in (-0.05, 0.05): p.box(leather, -0.16, y_ - 0.012, -0.0, 0.16, y_ + 0.012, 0.04, 0.004)
    # inside: rope grab handles, a map case, a canteen and a folded blanket
    for (x_, z_, ry_) in ((0.35, HW, PI), (-HW, -0.1, PI / 2), (0.1, -HW, 0.0), (HW, 0.55, -PI / 2)):
        with p.at(x_, 0.72, z_, ry_):
            p.rope(thick, spline([(-0.16, 0, -0.01), (-0.1, -0.03, 0.06), (0.1, -0.03, 0.06), (0.16, 0, -0.01)], 4), 0.014, 6)
            for s_ in (-1, 1): p.rb(leather, s_ * 0.16, 0, 0.005, 0.07, 0.09, 0.02, 0.006)
    with p.at(-HW, 0.55, 0.25, PI / 2):
        p.rb(LE('#6a4428', 0.5, src='Leather037', size=0.3, worn=0.5), 0, 0, 0.04, 0.34, 0.28, 0.07, 0.02)
        p.rb(LE('#5e3c22', 0.5, src='Leather037', size=0.3, worn=0.5), 0, 0.07, 0.08, 0.35, 0.16, 0.015, 0.006)
        for s_ in (-1, 1): p.box(BRASS(), s_ * 0.09 - 0.015, -0.02, 0.085, s_ * 0.09 + 0.015, 0.02, 0.095, 0.003); p.tube(leather, [(s_ * 0.14, 0.13, 0.04), (s_ * 0.15, 0.5, 0.0), (s_ * 0.15, 0.52, -0.08)], 0.008, 5)
    with p.at(0.05, 0.5, HW, PI):
        p.add(CL('#5e5a44', src='Fabric061', size=0.2), superellipsoid(0.17, 0.22, 0.09, 0.7, n=16, m=10), T(0, 0, 0.05))
        p.cyl(STEEL(), 0, 0.1, 0.05, 0.02, 0.04, 10); p.tube(leather, [(-0.08, 0.02, 0.05), (-0.06, 0.3, 0.02), (0, 0.42, 0.01), (0.06, 0.3, 0.02), (0.08, 0.02, 0.05)], 0.007, 5)
    blanket = CL('#6a4a3a', src='Fabric066', size=0.25, fold=0.01, dirt=0.4)
    with p.at(0.15, 0, -0.72, 0.08):
        for k_ in range(3): p.add(blanket, roughen(cushion(0.5 - k_ * 0.02, 0.05, 0.3, 0.3, 6), 0.008, 10, k_), xf(0.01 * k_, k_ * 0.048, 0, 0.05 * k_))
    coil(p, ROPE('#a8926a', 0.014), -0.68, 0.0, -0.68, 0.17, 0.014, 4, 3)

    # ---- envelope
    p.bone('env', (0, RING_Y, 0))
    nt, na = 32, GORES * 6
    t = np.linspace(0, 1, nt + 1); a = np.linspace(0, TAU, na + 1); TT, AA = np.meshgrid(t, a, indexing='ij')
    P = env(TT, AA); g = grid(P, np.stack([AA / TAU, 1 - TT], -1))
    with p.on('env'):
        p.add(envm, g)
        p.add(LE('#3a2a20', 0.6), tube(env(np.zeros(49), np.linspace(0, TAU, 49))[:-1], 0.06, 6, loop=True), dens=0.3)
        p.lathe(wood, 0, MOUTH_Y + EH - 0.05, 0, [(0.7, -0.1), (0.6, 0.1), (0, 0.2)], 16)
        # flying wires and net
        netm = FLAT('#6e5c40', 0.9, dens=0.05, noedge=True)
        NN = 20
        for i in range(NN):
            a0 = i * TAU / NN
            top = env(0.36, a0, 0.05); bot = A((math.sin(a0) * RING_R, RING_Y, math.cos(a0) * RING_R))
            mid = env(0.02, a0, 0.25)
            p.tube(netm, [bot, mid, env(0.2, a0, 0.1), top], 0.014, 4, caps=False)
        rowsN = 11
        with p.mode(lodk=1):
            for j in range(rowsN):
                t0, t1 = 0.36 + j * 0.055, 0.36 + (j + 1) * 0.055
                for i in range(NN):
                    for sgn in (1, -1):
                        a0 = (i + 0.5 * (j % 2)) * TAU / NN; a1 = a0 + sgn * TAU / NN / 2
                        ts = np.linspace(t0, t1, 2); p.tube(netm, env(ts, np.linspace(a0, a1, 2), 0.06), 0.016, 3, caps=False)
    p.meta.update(mouth=MOUTH_Y)
    return p
UP3 = A((0, 1, 0))
