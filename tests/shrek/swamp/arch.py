"""Reusable storybook architecture and furniture on top of kit.Scene. Game coordinates, fronts face +Z."""
from kit import *

WOOD = M('wood_rough'); PLANK = M('wood_plank'); BEAM = M('wood_beam'); DARK = M('wood_dark')
IRON = M('iron'); RUST = M('iron_rust'); GOLD = M('gold', var=0.03); BRASS = M('brass', var=0.03)
STONE = M('stone_wall'); BLOCK = M('stone_block'); ROPE = M('rope'); CLOTH = M('cloth'); LINEN = M('linen')
WAX = M('wax', '#efe2c0', var=0.03); FLAME = glow('#ffb347', 4); EMBER = glow('#ff6a1a', 3)
BLACK = paint('#15110e', var=0)


# ------------------------------------------------------------------ timber
def plank(s, m, x, y, z, w, h, t=0.06, rough=1.0, **k):
    """One hand-cut vertical board standing at x,y,z."""
    j = 0.012 * rough
    pts = [(-w / 2, 0), (w / 2, jit(j)), (w / 2 + jit(j), h * 0.5), (w / 2 - rnd(0, j * 2), h - rnd(0, 0.05 * rough)), (jit(w * .2), h + jit(0.03 * rough)), (-w / 2 + rnd(0, j * 2), h - rnd(0, 0.06 * rough)), (-w / 2 + jit(j), h * .5)]
    with s.at(x, y, z + jit(0.008 * rough), rz=jit(0.012 * rough), **k):
        s.extrude(m, pts, t, b=min(0.012, t * .3))


def planks(s, m, x0, x1, y, h, z=0.0, w=0.28, t=0.06, rough=1.0, top=None, gap=0.012, holes=()):
    """Wall of vertical boards from x0 to x1. top(x) overrides height. holes: [(xa, xb, ya, yb)]."""
    x = x0
    while x < x1 - 0.02:
        bw = min(w * rnd(0.75, 1.25), x1 - x)
        if x1 - x - bw < w * 0.4: bw = x1 - x
        cx = x + bw / 2; hh = top(cx) if top else h
        segs = [(0, hh)]
        for (a, b, ya, yb) in holes:
            if a < cx < b:
                segs = [q for (u, v) in segs for q in ((u, min(v, ya)), (max(u, yb), v)) if q[1] - q[0] > 0.05]
        for u, v in segs: plank(s, m, cx, y + u, z, bw - gap, v - u, t, rough)
        x += bw


def boards(s, m, x0, x1, y0, y1, z=0.0, h=0.25, t=0.05, rough=1.0):
    """Horizontal siding."""
    y = y0
    while y < y1 - 0.02:
        bh = min(h * rnd(.85, 1.15), y1 - y)
        s.cbox(m, (x0 + x1) / 2 + jit(.02 * rough), y + bh / 2, z + jit(.01), x1 - x0 + jit(.05 * rough), bh - 0.01, t, rz=jit(.006 * rough), b=0.01)
        y += bh


def floorboards(s, m, x0, x1, z0, z1, y=0.0, w=0.3, t=0.08):
    x = x0
    while x < x1 - 0.01:
        bw = min(w, x1 - x); z = z0 - rnd(0, 2)
        while z < z1:
            L = rnd(2, 4.5); a, b = max(z, z0), min(z + L, z1)
            if b - a > 0.05: s.box(m, x + bw / 2, y - t + jit(0.004), (a + b) / 2, bw - 0.012, t, b - a - 0.012, b=0.008)
            z += L
        x += bw


def timber(s, m, a, b, w=0.2, d=None, rough=1.0):
    a, b = V(a), V(b); L = (b - a).length
    if L > 1.5 and rough:
        mid = a.lerp(b, .5) + V((jit(.02), jit(.02), jit(.02))) * rough
        s.beam(m, a, mid, w, d, bev=0.025); s.beam(m, mid, b, w * .98, d, bev=0.025)
    else: s.beam(m, a, b, w, d, bev=min(0.025, w * .15))


def log(s, m, a, b, r=0.15, n=9, end=None):
    a, b = V(a), V(b); mid = a.lerp(b, .5) + V((jit(r * .15), jit(r * .15), jit(r * .15)))
    s.tube(m, [a, mid, b], [r, r * .97, r * rnd(.85, 1)], n, wob=0.08)
    if end:
        d = (b - a).normalized()
        s.rod(end, b - d * 0.01, b + d * 0.005, r * .8, n=n)


def nails(s, pts, z, r=0.018):
    for x, y in pts: s.box(IRON, x, y - r, z, r * 2, r * 2, r, b=0)


def door(s, w=1.4, h=2.4, m=PLANK, t=0.08, arch=0.0, pointed=0.0, studs=True, hinge_left=True, brace=True, frame=None):
    """Plank door centred on x=0, standing at y=0, facing +Z."""
    r = w / 2; spring = h - r * arch * (1 + pointed * .6) if arch else h
    def top(x):
        if not arch: return h
        u = clamp(abs(x) / r)
        return spring + (h - spring) * (math.sqrt(max(0, 1 - u * u)) if not pointed else (1 - u ** 1.6) ** .8)
    n = max(3, round(w / 0.24)); bw = w / n
    for i in range(n):
        xa = -r + i * bw + 0.006; xb = xa + bw - 0.012
        pts = [(xa, 0), (xb, 0), (xb, top(xb)), ((xa + xb) / 2, top((xa + xb) / 2)), (xa, top(xa))]
        s.extrude(m, pts, t, z=jit(0.006), b=0.012)
    sg = 1 if hinge_left else -1
    for yy in (h * 0.2, min(h * 0.75, spring)):
        s.box(IRON, -sg * w * 0.12, yy - 0.04, t / 2 + 0.012, w * 0.76, 0.08, 0.025, b=0.008)
        s.cyl(IRON, -sg * r, yy - 0.08, t / 2, 0.035, 0.16, n=8, b=0)
        if studs: nails(s, [(-sg * r + sg * (0.15 + i * w * 0.18), yy) for i in range(4)], t / 2 + 0.03)
        s.box(m.k(.85) if isinstance(m, M) else m, 0, yy - 0.07, -t / 2 - 0.025, w * 0.94, 0.14, 0.05, b=0.01)
    if brace: s.beam(m, (-sg * r * .8, h * .2, -t / 2 - .025), (sg * r * .8, min(h * .75, spring), -t / 2 - .025), 0.12, 0.045, up=(0, 0, 1))
    s.torus(IRON, sg * r * 0.68, min(1.1, h * .45), t / 2 + 0.04, 0.07, 0.014, n=12, k=5, rx=PI / 2)
    s.box(IRON, sg * r * 0.68, min(1.1, h * .45) + 0.03, t / 2 + 0.01, 0.08, 0.1, 0.03, b=0)


def doorframe(s, w, h, m=BEAM, t=0.18, d=0.3, arch=False, pointed=0.0):
    if arch: return archway(s, m, w, h - w / 2 * (1 + pointed * .7), t, d, pointed)
    for sg in (-1, 1): s.box(m, sg * (w / 2 + t / 2), 0, 0, t, h + t, d, b=0.025)
    s.box(m, 0, h, 0, w + t * 2.6, t * 1.1, d * 1.08, b=0.025)


# ------------------------------------------------------------------ masonry
def archway(s, m, w, h, t=0.3, d=0.5, pointed=0.0, n=11, legs=True, key=True, x=0, y=0, z=0, yaw=0, rough=0.0):
    """Voussoir arch around an opening w wide springing at h."""
    r = w / 2
    with s.at(x, y, z, yaw):
        if legs and h > 0.01:
            k = max(1, round(h / max(0.35, t * 1.3)))
            for sg in (-1, 1):
                for i in range(k):
                    ww = t * (1.0 if i % 2 else 1.18)
                    s.box(m, sg * (r + ww / 2), i * h / k, 0, ww, h / k - 0.01, d * (1 + jit(rough)), b=min(0.03, t * .1))
        n = n | 1
        for i in range(n):
            a, b = i / n + 0.004, (i + 1) / n - 0.004
            big = key and i == n // 2
            o = r + t * (1.25 if big else 1) + jit(rough)
            p0, p1 = arch_at(r, h, a, pointed), arch_at(r, h, b, pointed)
            q0, q1 = _outer(r, h, a, pointed, o - r), _outer(r, h, b, pointed, o - r)
            s.extrude(m, [p0, q0, q1, p1], d * (1.12 if big else 1) + jit(rough), b=min(0.025, t * .08))


def _outer(r, h, t, pointed, off):
    p = V(arch_at(r, h, t, pointed)); e = 0.01
    a, b = V(arch_at(r, h, max(0, t - e), pointed)), V(arch_at(r, h, min(1, t + e), pointed))
    d = (b - a).normalized(); n = V((d.y, -d.x))
    return tuple(p + n * off)


def arch_fill(s, m, w, h, top, d, pointed=0.0, n=12, x=0, y=0, z=0, span=None):
    """Spandrel masonry above an arched opening up to `top`."""
    r = w / 2; S = (span or w) / 2
    arc = [arch_at(r, h, i / n, pointed) for i in range(n + 1)]
    pts = [(-S, h)] + ([(-r, h)] if S > r + 1e-3 else []) + arc[::-1][1:-1] + ([(r, h)] if S > r + 1e-3 else []) + [(S, h), (S, top), (-S, top)]
    s.extrude(m, pts, d, x, y, z, b=0)


def wall(s, m, x0, x1, h, d=0.5, holes=(), y=0, z=0, b=0.0):
    """Straight wall along X with openings [(cx, w, sill, spring, pointed|None)]. pointed None = rectangular to `spring`."""
    x = x0
    for (cx, w, sill, spring, pt) in sorted(holes, key=lambda q: q[0]):
        a, c = cx - w / 2, cx + w / 2
        if a > x + 1e-3: s.box(m, (x + a) / 2, y, z, a - x, h, d, b=b)
        if sill > 0: s.box(m, cx, y, z, w, sill, d, b=b)
        if pt is None:
            if spring < h: s.box(m, cx, y + spring, z, w, h - spring, d, b=b)
        else: arch_fill(s, m, w, spring, h, d, pt, x=cx, y=y, z=z)
        x = c
    if x1 > x + 1e-3: s.box(m, (x + x1) / 2, y, z, x1 - x, h, d, b=b)


def stones(s, m, x0, x1, y0, y1, z, depth=0.08, size=0.5, cover=0.35, holes=()):
    """Scattered proud blocks that break up a flat wall face."""
    y = y0; row = 0
    while y < y1 - 0.1:
        bh = size * rnd(.6, .9); x = x0 + rnd(0, size)
        while x < x1 - 0.2:
            bw = min(size * rnd(1.1, 2.0), x1 - x)
            cx, cy = x + bw / 2, y + bh / 2
            if R.random() < cover and not any(abs(cx - hx) < hw / 2 + bw / 2 and sill - bh < cy < top + bh for hx, hw, sill, top in holes):
                s.cbox(m, cx, cy, z, bw - .04, min(bh, y1 - y) - .04, depth * rnd(1, 2.2), b=min(.04, bh * .15), rz=jit(.02))
            x += bw
        y += bh; row += 1


def quoins(s, m, x, z, h, size=0.45, y=0):
    n = int(h / size)
    for i in range(n):
        a, b = (size * 1.7, size * 1.05) if i % 2 else (size * 1.05, size * 1.7)
        s.box(m, x, y + i * h / n, z, a, h / n - 0.02, b, b=0.03)


def column(s, m, x, y, z, r, h, n=14, gothic=False, cap=True):
    with s.at(x, y, z):
        if cap:
            s.box(m, 0, 0, 0, r * 2.7, r * .6, r * 2.7, b=r * .08)
            s.lathe(m, [(r * 1.3, r * .6), (r * 1.3, r * .8), (r * 1.12, r * .95), (r * 1.18, r * 1.1), (r, r * 1.3)], n=n)
            s.lathe(m, [(r, h - r * 1.5), (r * 1.12, h - r * 1.4), (r * 1.05, h - r * 1.25), (r * 1.4, h - r * .6), (r * 1.4, h - r * .5)], n=n)
            s.box(m, 0, h - r * .55, 0, r * 3, r * .55, r * 3, b=r * .08)
        y0, y1 = (r * 1.2, h - r * 1.4) if cap else (0, h)
        if gothic:
            s.cyl(m, 0, y0, 0, r * .75, y1 - y0, n=n, b=0)
            for i in range(4):
                a = i * PI / 2 + PI / 4; s.cyl(m, math.sin(a) * r * .72, y0, math.cos(a) * r * .72, r * .36, y1 - y0, n=8, b=0)
        else: s.cyl(m, 0, y0, 0, r, y1 - y0, r * .9, n=n, b=0)


def crenels(s, m, x0, x1, y, z, d=0.5, w=0.8, h=0.8, gap=0.6):
    n = max(1, int((x1 - x0 + gap) / (w + gap))); step = (x1 - x0 - w) / max(1, n - 1)
    s.box(m, (x0 + x1) / 2, y - 0.3, z, x1 - x0, 0.5, d, b=0.03)
    for i in range(n): s.box(m, x0 + w / 2 + i * step, y + 0.2, z, w, h, d, b=0.04, top=0.94)


def ring_crenels(s, m, x, y, z, r, n=12, h=0.9, d=0.5):
    s.lathe(m, [(r - d, y - .6), (r + .25, y - .2), (r + .25, y + .5), (r - d, y + .5), (r - d, y - .6)], x, 0, z, n=max(16, n * 2))
    for i in range(n):
        a = TAU * i / n
        with s.at(x + math.sin(a) * (r + .25 - d / 2 - .1), y + .5, z + math.cos(a) * (r + .25 - d / 2 - .1), a):
            s.box(m, 0, 0, 0, TAU * r / n * .55, h, d, b=0.04)


def stairs(s, m, x, y, z, w, n, rise=0.2, run=0.35, yaw=0, solid=True, rough=0.0):
    """Climbs toward local -Z... here toward +Z from the origin."""
    with s.at(x, y, z, yaw):
        for i in range(n):
            hh = (i + 1) * rise if solid else rise * 1.2
            s.box(m, jit(rough), (i + 1) * rise - hh, (i + .5) * run, w + jit(rough), hh, run + 0.03, b=0.02, yaw=jit(rough * .3))


def spiral(s, m, x, y, z, r0, r1, n, rise, turn, a0=0.0):
    for i in range(n):
        a = a0 + i * turn
        with s.at(x, y + i * rise, z, a):
            wd = abs(turn) * r1 * 1.25
            s.slab(m, [(-abs(turn) * r0 * .6 - .02, r0), (abs(turn) * r0 * .6 + .02, r0), (wd / 2, r1), (-wd / 2, r1)], rise * 1.3, b=0.015)


# ------------------------------------------------------------------ roofs and towers
def gable(s, m, w, d, h, over=0.4, t=0.18, end=None, sag=0.0, flare=0.0, rows=0, trim=None, x=0, y=0, z=0, yaw=0, n=6):
    """Pitched roof, ridge along Z, eaves at y. sag dips the ridge; flare kicks the eaves; rows adds shingle courses."""
    with s.at(x, y, z, yaw):
        hw = w / 2; k = h / hw
        def prof(u, side):  # u 0 ridge .. 1 eave edge
            X = u * (hw + over); Y = h - X * k + flare * (u ** 3) * over * 2
            return side * X, Y
        for side in (-1, 1):
            def P(u, v, off=0.0, side=side):
                X, Y = prof(u, side); Z = lerp(-d / 2 - over, d / 2 + over, v)
                return (X, Y + off - sag * math.sin(PI * v) * (1 - u * .6), Z)
            nu = n if (flare or sag) else 1; nv = n if sag else 1
            L = math.hypot(hw + over, h)
            s.grid(m, lambda a, b: P(b, a, t), nv, nu, uv=(0, 0, d + 2 * over, L), flip=side < 0, sm=bool(flare or sag))
            s.grid(trim or DARK, lambda a, b: P(b, a, 0), nv, nu, flip=side > 0, sm=False)
            for vv, fl in ((0, side < 0), (1, side > 0)):
                s.grid(trim or m, lambda a, b, vv=vv: P(a, vv, b * t), nu, 1, flip=not fl, sm=False)
            s.grid(trim or m, lambda a, b: P(1, a, b * t), nv, 1, flip=side > 0, sm=False)
            for i in range(rows):
                u0, u1 = i / rows, (i + 1.15) / rows
                cnt = max(2, int((d + 2 * over) / 0.9)) if rows < 12 else 1
                for c in range(cnt):
                    v0, v1 = c / cnt, (c + 1) / cnt
                    lift = rnd(0.0, 0.03)
                    s.grid(m, lambda a, b: P(lerp(u0, min(1.02, u1), b), lerp(v0, v1, a), t + 0.01 + b * 0.06 + lift), 1, 1, flip=side < 0, sm=False)
                    s.grid(m.k(.6) if isinstance(m, M) else m, lambda a, b: P(min(1.02, u1), lerp(v0, v1, a), t + b * (0.07 + lift)), 1, 1, flip=side > 0, sm=False)
            if trim:
                for vv in (0, 1):
                    pts = [P(i / 4, vv, t * .5) for i in range(5)]
                    for a, b in zip(pts, pts[1:]): s.beam(trim, a, b, 0.12, t + 0.12, bev=0.015)
        s.tube(trim or m, [(0, h + t - sag * math.sin(PI * i / 6), lerp(-d / 2 - over, d / 2 + over, i / 6)) for i in range(7)], 0.13, 6)
        if end:
            for zz in (-d / 2, d / 2): s.extrude(end, [(-hw, -0.05), (hw, -0.05), (0, h - sag * .3)], 0.2, z=zz, b=0)


def spire(s, m, x, y, z, r, h, n=16, flare=0.25, finial=GOLD, wob=0.0, tip=None):
    """Concave storybook cone roof."""
    prof = [(0, 0), (r * .8, 0), (r * (1 + flare), -0.05 * r)]
    for i in range(1, 9):
        u = i / 8; rr = r * (1 + flare) * (1 - u) ** 1.35 if u < 1 else 0
        prof.append((max(rr, r * (1 - u) * .92) if u < 1 else 0, h * u))
    s.lathe(m, prof, x, y, z, n=n, wob=wob, sharp=60)
    if finial:
        f = max(0.08, r * .06)
        s.rod(finial, (x, y + h * .95, z), (x, y + h + f * 12, z), f * .5, f * .15, n=6); s.ball(finial, x, y + h + f * 3, z, f * 1.5, n=8)


def tower(s, m, roof, x, y, z, r, h, rh=None, n=18, windows=3, lit=None, taper=0.92, band=None, flare=0.25):
    rh = rh or r * 3.2; band = band or m
    k = max(2, int(h / 3)); s.lathe(m, [(r * 1.18, 0), (r * 1.12, h * .06)] + [(lerp(r, r * taper, i / k), lerp(h * .1, h, i / k)) for i in range(k + 1)], x, y, z, n=n)
    rt = r * taper
    s.lathe(band, [(rt * .98, h - r * .5), (rt * 1.15, h - r * .25), (rt * 1.18, h), (0, h)], x, y, z, n=n)
    for i in range(n // 2):
        a = TAU * i / (n // 2); s.box(band, x + math.sin(a) * rt, y + h - r * .62, z + math.cos(a) * rt, r * .16, r * .4, r * .3, yaw=a, b=0)
    for i in range(windows):
        a = i * 2.4 + x; yy = h * (.35 + .5 * i / max(1, windows)); rr = lerp(r, rt, yy / h)
        with s.at(x + math.sin(a) * rr, y + yy, z + math.cos(a) * rr, a):
            ww = max(.5, r * .32)
            s.extrude(lit or BLACK, arch_pts(ww, ww * 1.5, 6, .6), 0.3, b=0)
            s.box(band, 0, -0.15, 0.1, ww * 1.5, 0.18, 0.4, b=0.02)
    if roof: spire(s, roof, x, y + h, z, r * taper * 1.2, rh, n=n, flare=flare)


def window(s, w=1.0, h=1.4, frame=DARK, pane=None, arch=None, cross=True, sill=True, shutters=None, d=0.16, lit=False):
    """Window centred on x, sill at y=0, on a wall facing +Z."""
    pane = pane or (glow('#ffc070', 2.5) if lit else gloss('#2a3440', var=0))
    t = max(0.07, w * .09)
    if arch is None:
        s.box(pane, 0, 0, 0, w, h, 0.04, b=0)
        for sg in (-1, 1): s.box(frame, sg * (w / 2 + t / 2), -t * .2, 0.03, t, h + t * 1.2, d, b=0.015)
        s.box(frame, 0, h, 0.03, w + t * 2.4, t * 1.1, d * 1.1, b=0.015)
        top = h
    else:
        s.extrude(pane, arch_pts(w, h, 8, arch), 0.06, b=0)
        pts = [(-w / 2 - t / 2, 0, .04)] + [(*_outer(w / 2, h, 1 - i / 10, arch, t / 2), .04) for i in range(11)] + [(w / 2 + t / 2, 0, .04)]
        s.tube(frame, pts, t * .62, 6, up=(0, 0, 1))
        top = arch_at(w / 2, h, .5, arch)[1]
    if cross:
        s.box(frame, 0, 0, 0.04, t * .5, top, 0.06, b=0); s.box(frame, 0, h * .55, 0.04, w, t * .5, 0.06, b=0)
    if sill: s.box(frame, 0, -t, 0.08, w + t * 3, t, d * 1.8, b=0.015)
    if shutters:
        for sg in (-1, 1):
            with s.at(sg * (w / 2 + t), 0, 0.06, sg * -0.25):
                for i in range(3): s.box(shutters, sg * (w / 6 * (i + .5)), 0, 0, w / 6 - .01, h, 0.05, b=0.008)
                for yy in (.2, .75): s.box(shutters, sg * w / 4, h * yy, 0.04, w / 2, 0.08, 0.04, b=0)


def cottage(s, w=6, d=5, h=3.2, wallm=None, roof=None, beam=DARK, floors=1, rh=None, chim=True, lit=False, shutters=None, detail=1, doorc=None, solid=True, style='timber'):
    """Half-timbered house centred on the origin, door facing +Z."""
    wallm = wallm or M('plaster'); roof = roof or M('roof_tile'); rh = rh or w * .55
    base = M('stone_wall')
    s.box(base, 0, -0.5, 0, w + .2, 1.1, d + .2, b=0.05)
    y = 0.6; W, D = w, d
    for f in range(floors):
        fh = h if f == 0 else h * .85
        if f == 0: fh = h - .6 + .4
        s.box(wallm, 0, y, 0, W, fh, D, b=0.03)
        if style == 'timber':
            for sx in (-1, 1):
                for sz in (-1, 1): s.box(beam, sx * W / 2, y, sz * D / 2, .26, fh, .26, b=.03)
            for face in range(4):
                L, off = (W, D / 2) if face % 2 == 0 else (D, W / 2)
                with s.at(yaw=face * PI / 2):
                    with s.at(z=off):
                        s.box(beam, 0, y + fh - .2, .03, L + .3, .24, .16, b=.02); s.box(beam, 0, y, .03, L + .2, .18, .14, b=.02)
                        nb = max(2, round(L / 2.2)); bw = L / nb
                        for i in range(nb):
                            cx = -L / 2 + bw * (i + .5)
                            if i: s.box(beam, -L / 2 + bw * i, y, .03, .18, fh, .13, b=.02)
                            isdoor = f == 0 and face == 0 and i == nb // 2
                            if isdoor:
                                with s.at(cx, -.6 + .0, .06):
                                    door(s, 1.3, 2.3, doorc or M('wood_plank', '#b08868'), arch=1, brace=False); doorframe(s, 1.3, 2.3 + .1, beam, .16, .24)
                            elif detail and (face == 0 or (detail > 0 and face != 2 and not getattr(s, 'flat', False)) or (face != 2 and i % 2)) and R.random() < .8:
                                with s.at(cx, y + fh * .36, .02): window(s, min(1.0, bw * .5), fh * .4, beam, shutters=shutters, lit=lit and R.random() < .7)
                            elif detail:
                                sg = 1 if i % 2 else -1
                                s.beam(beam, (cx - sg * bw * .45, y + .15, .03), (cx + sg * bw * .45, y + fh - .2, .03), .14, .1, up=(0, 0, 1))
        else:
            for face in range(4):
                L, off = (W, D / 2) if face % 2 == 0 else (D, W / 2)
                with s.at(yaw=face * PI / 2):
                    nb = max(1, round(L / 2.6))
                    for i in range(nb):
                        cx = -L / 2 + L / nb * (i + .5)
                        if f == 0 and face == 0 and i == nb // 2:
                            with s.at(cx, 0, off + .05): door(s, 1.3, 2.3, doorc or PLANK, arch=1, brace=False)
                        elif detail:
                            with s.at(cx, y + fh * .35, off + .02): window(s, .9, fh * .38, beam, arch=0.3, shutters=shutters, lit=lit and R.random() < .7)
        y += fh
        if f < floors - 1:
            s.box(beam, 0, y - .05, 0, W + .7, .22, D + .7, b=.03)
            for i in range(int(W / .8) + 1):
                for sz in (-1, 1): s.box(beam, -W / 2 + i * W / int(W / .8), y - .3, sz * (D / 2 + .15), .16, .26, .4, b=0)
            W += .5; D += .5; y += .15
    gable(s, roof, W, D, rh, over=.5, t=.22, end=wallm, sag=.12 * detail, flare=.5, trim=beam, y=y, rows=0)
    if style == 'timber' and detail:
        for sz in (-1, 1):
            s.box(beam, 0, y, sz * (D / 2 + .1), .18, rh * .95, .1, b=0); s.box(beam, 0, y + rh * .4, sz * (D / 2 + .1), W * .58, .16, .1, b=0)
    if chim:
        cx, cz = W * .25, -D * .2
        s.box(base, cx, y, cz, .9, rh + 1.0, .9, b=.04, top=.85); s.box(base, cx, y + rh + 1.0, cz, 1.0, .25, 1.0, b=.04)
    if solid: s.solid(0, 0, 0, w, y, d, surface='stone')
    return y + rh


# ------------------------------------------------------------------ fences, bridges
def fence(s, pts, m=WOOD, h=1.1, gap=2.2, rails=2, solid=False, y=0.0, broken=0.0):
    P = [V((p[0], p[1] if len(p) == 3 else y, p[-1])) for p in pts]
    for a, b in zip(P, P[1:]):
        n = max(1, round((b - a).length / gap))
        for i in range(n + (1 if b == P[-1] else 0)):
            c = a.lerp(b, i / n); s.box(m, c.x, c.y - .2, c.z, .14, h + .2 + jit(.08), .14, rx=jit(.05), rz=jit(.05), yaw=rnd(0, 1), b=.02, top=.8)
        for i in range(n):
            c, e = a.lerp(b, i / n), a.lerp(b, (i + 1) / n)
            for k in range(rails):
                if R.random() < broken: continue
                hh = V((0, h * (.4 + .45 * k / max(1, rails - 1)), 0))
                s.beam(m, c + hh + V((0, jit(.04), 0)), e + hh + V((0, jit(.04), 0)), .06, .12, bev=.01)
        if solid:
            c = (a + b) / 2; s.solid(c.x, c.y - .5, c.z, .3, h + 1, (b - a).length, yaw=math.atan2(b.x - a.x, b.z - a.z))


def railing(s, a, b, m=DARK, h=1.0, gap=0.3, post=2.0):
    a, b = V(a), V(b); L = (b - a).length
    s.beam(m, a + V((0, h, 0)), b + V((0, h, 0)), .1, .08, bev=.015); s.beam(m, a + V((0, .12, 0)), b + V((0, .12, 0)), .06, .06, bev=0)
    n = max(1, int(L / gap))
    for i in range(n + 1):
        c = a.lerp(b, i / n); big = i % max(1, int(post / gap)) == 0 or i == n
        s.box(m, c.x, c.y, c.z, .12 if big else .05, h + (.08 if big else 0), .12 if big else .05, b=.01 if big else 0)


# ------------------------------------------------------------------ furniture
def table(s, w=2.0, d=1.0, h=0.85, m=PLANK, leg=None, t=0.08, solid=False):
    leg = leg or m
    n = max(2, round(d / .3))
    for i in range(n): s.box(m, jit(.02), h - t, -d / 2 + d / n * (i + .5), w + jit(.04), t, d / n - .01, b=.015)
    for sx in (-1, 1):
        for sz in (-1, 1): s.box(leg, sx * (w / 2 - .18), 0, sz * (d / 2 - .15), .13, h - t, .13, b=.02, top=1.2)
        s.box(leg, sx * (w / 2 - .18), .18, 0, .08, .1, d - .3, b=.01)
    s.box(leg, 0, .2, 0, w - .36, .1, .08, b=.01)
    for sz in (-1, 1): s.box(leg, 0, h - t - .12, sz * (d / 2 - .15), w - .3, .12, .05, b=0)
    if solid: s.solid(0, 0, 0, w, h, d, nocam=True)


def chair(s, m=WOOD, h=0.48, w=0.5, back=0.6, seat=None):
    s.box(seat or m, 0, h - .06, 0, w, .07, w, b=.015)
    for sx in (-1, 1):
        for sz in (-1, 1): s.box(m, sx * (w / 2 - .05), 0, sz * (w / 2 - .05), .06, (h + back) if sz < 0 else h - .05, .06, b=.01)
    for i in range(3): s.box(m, (i - 1) * w * .25, h, -w / 2 + .05, .07, back, .03, b=0)
    s.box(m, 0, h + back - .1, -w / 2 + .05, w, .12, .07, b=.015)


def stool(s, m=WOOD, h=0.5, r=0.22):
    s.cyl(m, 0, h - .07, 0, r, .07, n=12)
    for i in range(3):
        a = i * TAU / 3; s.rod(m, (math.sin(a) * r * 1.05, 0, math.cos(a) * r * 1.05), (math.sin(a) * r * .6, h - .05, math.cos(a) * r * .6), .03, n=6)


def bench(s, w=2.0, h=0.46, m=PLANK, back=False):
    s.box(m, 0, h - .07, 0, w, .07, .4, b=.015)
    for sx in (-1, 1): s.box(m, sx * (w / 2 - .25), 0, 0, .08, h - .07, .36, b=.01)
    s.box(m, 0, .15, 0, w - .5, .08, .05, b=0)
    if back:
        for sx in (-1, 0, 1): s.box(m, sx * (w / 2 - .1), 0, -.2, .08, h + .5, .06, b=.01)
        s.box(m, 0, h + .2, -.22, w, .28, .04, b=.01)


def barrel(s, r=0.4, h=1.1, m=PLANK, n=14, lid=True):
    s.lathe(m, [(r * .82, 0), (r * .95, h * .25), (r, h * .5), (r * .95, h * .75), (r * .82, h), (r * .74, h), (r * .74, h * .95), (0, h * .95)], n=n)
    for u, k in ((.12, .9), (.3, .975), (.7, .975), (.88, .9)):
        s.lathe(IRON, [(r * k + .012, h * u - .03), (r * k + .015, h * u + .03)], n=n)


def crate(s, w=1.0, h=None, d=None, m=PLANK):
    h = h or w; d = d or w; t = w * .1
    s.box(m.k(.8) if isinstance(m, M) else m, 0, .01, 0, w - .04, h - .02, d - .04, b=0)
    for sx in (-1, 1):
        for sz in (-1, 1): s.box(m, sx * (w / 2 - t / 2), 0, sz * (d / 2 - t / 2), t, h, t, b=.01)
    for yy in (0, h - t):
        for sz in (-1, 1): s.box(m, 0, yy, sz * (d / 2 - t / 2 + .005), w, t, t, b=.01); s.box(m, sz * (w / 2 - t / 2 + .005), yy, 0, t, t, d, b=.01)
    for sz in (-1, 1): s.beam(m, (-w / 2 + t, t, sz * (d / 2 - .02)), (w / 2 - t, h - t, sz * (d / 2 - .02)), t * .8, .04, bev=0, up=(0, 0, 1))


def sack(s, r=0.35, m=None):
    m = m or M('burlap')
    s.blob(m, 0, r * .9, 0, r, (1, 1.15, .8), sub=2, rough=.12, flat=-r * .9)
    s.cyl(m, 0, r * 1.9, 0, r * .18, r * .4, r * .35, n=7, b=0); s.torus(ROPE, 0, r * 1.95, 0, r * .2, .02, n=8, k=4)


def pot(s, r=0.2, h=0.4, m=None, kind=0):
    m = m or M('terracotta')
    P = [[(0, 0), (.6, 0), (1, .45), (.8, .8), (.5, .9), (.6, 1), (.45, 1), (.4, .85)],
         [(0, 0), (.7, 0), (1, .3), (1, .7), (.8, .85), (.85, 1), (0, 1)],
         [(0, 0), (.5, 0), (1, .5), (.35, .8), (.3, .95), (.4, 1), (0, 1)],
         [(0, 0), (.6, 0), (1, 1), (.9, 1), (.5, .15), (0, .15)]][kind % 4]
    s.lathe(m, [(a * r, b * h) for a, b in P], n=12, sharp=70)


def bottle(s, h=0.3, c='#3a6a3a'):
    r = h * .16; s.lathe(gloss(c), [(0, 0), (r, 0), (r, h * .55), (r * .35, h * .75), (r * .35, h), (0, h)], n=8, sharp=80)
    s.cyl(M('wood_rough'), 0, h, 0, r * .3, h * .08, n=6, b=0)


def mug(s, m=None, r=0.06, h=0.14):
    m = m or WOOD
    s.lathe(m, [(0, 0), (r, 0), (r * .9, h), (r * .75, h), (r * .75, h * .8), (0, h * .8)], n=10)
    s.torus(m, r, h * .5, 0, h * .28, r * .18, n=8, k=4, rx=PI / 2)


def candle(s, h=0.2, r=0.03, lit=True, m=WAX):
    s.cyl(m, 0, 0, 0, r, h, n=8, b=0); s.ball(m, r * .3, h * .1, 0, r * 1.3, (1, .4, 1), n=6)
    if lit: s.lathe(FLAME, [(0, 0), (r * .45, r * .5), (0, r * 2.2)], 0, h + r * .2, 0, n=6, sharp=180)


def books(s, w=0.8, n=None):
    x = -w / 2
    while x < w / 2 - .05:
        t = rnd(.04, .09); h = rnd(.2, .32)
        s.box(M('leather', pick(['#8a3a2a', '#3a5a3a', '#3a4a6a', '#7a5a2a', '#5a3a5a'])), x + t / 2, 0, 0, t - .005, h, .2, b=.006, rz=-.25 if R.random() < .08 else 0)
        x += t


def shelf(s, w=1.6, h=2.0, d=0.4, n=4, m=WOOD, fill='pots'):
    for sx in (-1, 1): s.box(m, sx * w / 2, 0, 0, .06, h, d, b=.01)
    s.box(m.k(.7) if isinstance(m, M) else m, 0, 0, -d / 2, w, h, .03, b=0)
    for i in range(n + 1):
        y = .08 + i * (h - .12) / n; s.box(m, 0, y, 0, w, .05, d, b=.01)
        if i < n and fill: clutter(s, w * .9, y + .05, fill, (h / n) * .7)


def clutter(s, w, y, kind='pots', hmax=0.35, z=0.0):
    x = -w / 2 + .1
    while x < w / 2 - .1:
        k = pick(['pots', 'bottles', 'books', 'jars']) if kind == 'mix' else kind
        with s.at(x, y, z + jit(.04), rnd(0, 3) if k != 'books' else 0):
            if k == 'books':
                bw = min(.6, w / 2 - x); 
                with s.at(bw / 2): books(s, bw)
                x += bw; continue
            if k == 'bottles': bottle(s, min(hmax, rnd(.2, .34)), pick(['#3a6a3a', '#6a3a2a', '#3a4a7a', '#8a7a3a'])); x += .16
            elif k == 'jars': pot(s, .08, min(hmax, rnd(.14, .24)), M('ceramic', pick(['#d8d0c0', '#8aa0b0', '#b08a60', '#90a080'])), 1); x += .22
            else:
                r = rnd(.07, .14); pot(s, r, min(hmax, r * rnd(1.2, 2.6)), M(pick(['terracotta', 'ceramic']), pick([None, '#c0a080', '#a0b0a0'])), R.randrange(4)); x += r * 2.4
        x += rnd(0, .12)


def bed(s, w=1.6, l=2.3, h=0.55, m=WOOD, quilt=None, posts=0.0, pillow=LINEN, canopy=None):
    """Head toward -Z."""
    quilt = quilt or M('cloth', '#8a5a4a')
    s.box(m, 0, h * .35, 0, w + .1, h * .35, l + .1, b=.03)
    for sx in (-1, 1):
        for sz in (-1, 1):
            ph = posts or (h + (.7 if sz < 0 else .25)); s.box(m, sx * w / 2, 0, sz * l / 2, .14, ph, .14, b=.02); s.ball(m, sx * w / 2, ph + .06, sz * l / 2, .09, n=8)
    s.box(m, 0, h * .5, -l / 2, w, .75, .07, b=.02); s.box(m, 0, h * .4, l / 2, w, .4, .07, b=.02)
    s.box(LINEN, 0, h * .7, 0, w, h * .3, l, b=.06, seg=2)
    s.grid(quilt, lambda u, v: ((u - .5) * (w + .3) if .08 < u < .92 else (u - .5) * (w + .16), h + .04 - (max(0, abs(u - .5) - .42) * 5) + .03 * math.sin(u * 17 + v * 9) + .02 * nz(u * 5, v * 5), lerp(l / 2 + .02, -l * .18, v)), 14, 10, two=True)
    for i in range(1 if w < 1.3 else 2):
        px = 0 if w < 1.3 else (i - .5) * w / 2
        s.blob(pillow, px, h + .1, -l / 2 + .35, .3, (1.3 if w < 1.3 else w * .7, .4, .75), sub=2, rough=.06)
    if canopy and posts:
        s.box(canopy, 0, posts - .1, 0, w + .2, .12, l + .2, b=.02)
        for sz in (-1, 1): drape(s, canopy, w + .2, .4, 0, posts - .45, sz * (l / 2 + .1), folds=8)
        for sx in (-1, 1):
            with s.at(sx * (w / 2 + .1), 0, 0, PI / 2): drape(s, canopy, l + .2, .4, 0, posts - .45, 0, folds=10)


def drape(s, m, w, h, x=0, y=0, z=0, folds=6, amp=0.06, yaw=0, tie=0.0, nv=4):
    """Hanging folded cloth, bottom at y."""
    def f(u, v):
        pinch = 1 - tie * math.exp(-((v - .35) ** 2) / .03)
        return ((u - .5) * w * pinch - tie * (1 - pinch) * w * .5, v * h, math.sin(u * folds * TAU) * amp * (1.2 - v * .5))
    with s.at(x, y, z, yaw): s.grid(m, f, folds * 4, nv, two=True, cols=lambda u, v: .75 + .25 * (.5 + .5 * math.sin(u * folds * TAU)))


def rug(s, w, d, c='#7a2a24', c2='#c8a050', y=0.012, round_=False):
    a, b = M('cloth', c, var=0), M('cloth', c2, var=0)
    if round_:
        s.cyl(b, 0, y - .01, 0, w / 2, .02, n=28, b=0); s.cyl(a, 0, y - .005, 0, w / 2 * .86, .02, n=28, b=0); s.cyl(b, 0, y, 0, w / 2 * .4, .02, n=20, b=0)
    else:
        s.box(b, 0, y - .01, 0, w, .02, d, b=0); s.box(a, 0, y - .004, 0, w - .3, .02, d - .3, b=0)
        s.box(b, 0, y, 0, min(w, d) * .4, .02, min(w, d) * .4, b=0, yaw=PI / 4)


def fireplace(s, w=2.4, h=3.6, m=STONE, open_w=1.5, open_h=1.3, d=0.9, fire=True, mantel=BEAM):
    """Against a wall at z=0, opening toward +Z."""
    side = (w - open_w) / 2
    for sg in (-1, 1):
        s.box(m, sg * (open_w / 2 + side / 2), 0, d / 2, side, open_h + .2, d, b=.04)
        stones(s, m, sg * (open_w / 2 + side / 2) - side / 2, sg * (open_w / 2 + side / 2) + side / 2, 0, open_h, d, .06, .35, .7)
    s.box(M('scorched'), 0, 0, .1, open_w, open_h + .2, .2, b=0)
    s.box(m, 0, open_h, d / 2, w, .5, d, b=.04)
    s.box(mantel, 0, open_h + .5, d / 2 + .08, w + .4, .2, d + .2, b=.03)
    s.box(m, 0, open_h + .7, d * .4, w * .85, h - open_h - .7, d * .8, b=.04, taper=(.65, .8))
    s.box(m, 0, 0, d / 2 + .25, w + .4, .12, d + .5, b=.03)
    if fire: hearthfire(s, 0, .12, d * .55)


def hearthfire(s, x, y, z, k=1.0, light=True):
    for i in range(3):
        a = i * 1.1; log(s, M('scorched'), (x - math.cos(a) * .4 * k, y + .08 + i * .05, z - math.sin(a) * .2 * k), (x + math.cos(a) * .4 * k, y + .12 + i * .05, z + math.sin(a) * .2 * k), .07 * k, 6)
    s.blob(EMBER, x, y + .04, z, .3 * k, (1.3, .3, .8), sub=1, rough=.3)
    s.fx('hearth', x, y + .1, z, k)
    if light: s.light(x, y + .7 * k, z + .6, '#ff9a48', 14 * k, 12, flicker=1)


def cauldron(s, r=0.45, brew='#6a8a2a'):
    s.lathe(IRON, [(0, 0), (r * .6, r * .08), (r, r * .6), (r * .85, r * 1.15), (r * .95, r * 1.25), (r * .8, r * 1.25), (r * .78, r * 1.05)], n=16, sharp=70)
    s.cyl(gloss(brew), 0, r * 1.05, 0, r * .8, .01, n=14, b=0)
    s.tube(IRON, [(-r * .9 + r * 1.8 * i / 8, r * 1.15 + math.sin(PI * i / 8) * r * .8, 0) for i in range(9)], .02, 5)


def chest(s, w=1.0, h=0.55, d=0.6, m=PLANK):
    s.box(m, 0, 0, 0, w, h, d, b=.02)
    s.extrude(m, [(-d / 2, 0)] + [(math.cos(PI - PI * i / 8) * d / 2, math.sin(PI * i / 8) * d * .4) for i in range(1, 8)] + [(d / 2, 0)], w, y=h, yaw=PI / 2, b=.01)
    for sx in (-.35, .35):
        s.box(IRON, sx * w, 0, 0, .07, h, d + .03, b=0)
        s.tube(IRON, [(sx * w, h + math.sin(PI * i / 8) * d * .41, math.cos(PI * i / 8) * (d / 2 + .01)) for i in range(9)], .025, 4)
    s.box(BRASS, 0, h - .12, d / 2 + .01, .12, .16, .04, b=.01)


def wheel(s, r=0.5, m=WOOD, n=10, t=0.08):
    """Upright wheel in the XY plane centred on origin."""
    s.torus(m, 0, 0, 0, r - t / 2, t / 2 * 1.1, n=20, k=5, rx=PI / 2)
    s.cyl(m, 0, 0, -.1, r * .16, .2, n=8, rx=PI / 2)
    for i in range(n):
        a = TAU * i / n; s.rod(m, (0, 0, 0), (math.cos(a) * (r - t), math.sin(a) * (r - t), 0), t * .3, n=5, cap=False)


def lantern(s, k=1.0, lit=True, c='#ffc070'):
    with s.at(s=k):
        s.cyl(IRON, 0, 0, 0, .12, .04, n=6, b=0); s.cyl(glow(c, 4) if lit else glass(), 0, .04, 0, .09, .22, n=6, b=0)
        for i in range(6): a = i * TAU / 6; s.box(IRON, math.sin(a) * .1, .04, math.cos(a) * .1, .02, .22, .02, b=0)
        s.cyl(IRON, 0, .26, 0, .14, .12, 0.02, n=6); s.torus(IRON, 0, .42, 0, .05, .01, n=8, k=4, rx=PI / 2)


def torch(s, light=False):
    """Wall torch at origin sticking toward +Z."""
    s.box(IRON, 0, -.15, .02, .12, .3, .04, b=0); s.rod(IRON, (0, 0, 0), (0, .1, .3), .02, n=5)
    s.rod(WOOD, (0, -.15, .26), (0, .35, .34), .03, .045, n=6); s.cyl(IRON, 0, .28, .33, .06, .1, .08, n=8, b=0)
    s.fx('torch', 0, .42, .35, 1)
    if light: s.light(0, .7, .7, '#ff9a48', 10, 12, flicker=1)


def brazier(s, h=1.1, r=0.45, light=True):
    for i in range(3):
        a = i * TAU / 3; s.limb(IRON, [(math.sin(a) * r, 0, math.cos(a) * r), (math.sin(a) * r * .4, h * .5, math.cos(a) * r * .4), (math.sin(a) * r * .8, h, math.cos(a) * r * .8)], .035, .03, n=5, k=3)
    s.lathe(IRON, [(0, h - .2), (r * .6, h - .15), (r, h + .1), (r * .92, h + .1), (r * .5, h - .08), (0, h - .1)], n=12)
    s.blob(EMBER, 0, h, 0, r * .8, (1, .35, 1), sub=1, rough=.3)
    s.fx('fire', 0, h + .05, 0, r * 1.8)
    if light: s.light(0, h + .8, 0, '#ff9040', 16, 16, flicker=1)


def chandelier(s, r=1.2, n=8, m=IRON, drop=3.0):
    """Hangs with the ring at y=0."""
    s.torus(m, 0, 0, 0, r, .05 * max(1, r * .7), n=28, k=6); s.torus(m, 0, .25 * r, 0, r * .55, .035, n=20, k=5)
    for i in range(n):
        a = TAU * i / n; x, z = math.sin(a) * r, math.cos(a) * r
        s.cyl(m, x, 0, z, .09, .05, n=8, b=0)
        with s.at(x, .05, z): candle(s, .22, .035)
        if i % 2 == 0:
            s.rod(m, (x, 0, z), (0, r * .9, 0), .018, n=4, cap=False); s.rod(m, (x, 0, z), (x * .55, .25 * r, z * .55), .025, n=4, cap=False)
    s.rod(m, (0, -.3 * r, 0), (0, r * .9 + drop, 0), .035, n=6); s.ball(m, 0, -.3 * r, 0, .1 * r + .04, n=8)


def banner(s, w, h, c='#9a1a20', trim='#d8a840', emblem=True, pole=True, wave=0.05):
    """Hangs down from y=0, facing +Z."""
    f = lambda u, v, o=0: ((u - .5) * w, -h * (1 - v) + (0 if v > 0 else 0) + (1 - abs(u - .5) * 2) * w * .35 * (1 - v) ** 6, math.sin(u * 9 + v * 3) * wave * (1 - v * .7) + o)
    s.grid(M('cloth', c, var=0), f, 8, 10, two=True)
    tm = M('cloth', trim, var=0)
    for a, b in ((0, .07), (.93, 1)):
        for o in (.012, -.012): s.grid(tm, lambda u, v: f(lerp(a, b, u), v, o), 1, 10, flip=o < 0)
    if emblem:
        for o in (.03 + wave, -.03 - wave):
            s.extrude(GOLD if trim else tm, [(math.cos(a) * w * (.26 if i % 2 == 0 else .12), math.sin(a) * w * (.26 if i % 2 == 0 else .12)) for i, a in enumerate([PI / 2 + TAU * i / 10 for i in range(10)])], .02, y=-h * .42, z=o, b=0)
    if pole:
        s.rod(DARK, (-w * .62, 0, 0), (w * .62, 0, 0), .035, n=6)
        for sg in (-1, 1): s.ball(GOLD, sg * w * .64, 0, 0, .06, n=6)


def flag(s, w=1.5, h=1.0, c='#b02020', pole=4.0):
    s.rod(DARK, (0, 0, 0), (0, pole, 0), .05, .035, n=6); s.ball(GOLD, 0, pole, 0, .09, n=6)
    s.grid(M('cloth', c), lambda u, v: (u * w, pole - .1 - h * (1 - v) * (1 - u * .6) - h * .3 * u, math.sin(u * 7) * .12 * u), 8, 2, two=True)


def signpost(s, w=1.2, h=0.6, y=1.5, m=WOOD, post=True):
    if post: s.box(m, 0, -.2, -.06, .12, y + h + .3, .12, b=.02, rz=jit(.03))
    k = 3
    for i in range(k): s.cbox(m, jit(.03), y + h / k * (i + .5), .03, w + jit(.06), h / k - .01, .05, rz=jit(.02), b=.01)


def tent(s, w=3.5, d=4, h=2.8, c='#c8b088', c2=None, solid=True):
    a = M('cloth', c); b = M('cloth', c2) if c2 else a
    n = 6
    for sg in (-1, 1):
        for i in range(n):
            s.grid(a if i % 2 else b, lambda u, v, i=i, sg=sg: (sg * (w / 2) * (1 - v) * (1 - .0), h * v - .12 * math.sin(PI * v) * 1.0 - .05 * math.sin(PI * u), lerp(-d / 2, d / 2, (i + u) / n)), 2, 4, two=True)
    s.grid(a.k(.8), lambda u, v: ((u - .5) * w * (1 - v), v * h, -d / 2), 2, 2, two=True)
    for sg in (-1, 1): s.grid(a.k(.9), lambda u, v, sg=sg: (sg * lerp(w / 2, w * .18, u) * (1 - v), v * h, d / 2 + .1 * u * (1 - v)), 2, 2, two=True)
    for sz in (-1, 1): s.rod(WOOD, (0, 0, sz * d / 2), (0, h + .3, sz * d / 2), .05, n=6)
    s.rod(WOOD, (0, h, -d / 2 - .2), (0, h, d / 2 + .2), .05, n=6)
    if solid: s.solid(0, 0, 0, w * .8, h, d, surface='cloth')


def pavilion(s, r=3, h=2.6, c='#b03030', c2='#e8dcc0', n=12, solid=True):
    A, B = M('cloth', c, var=.03), M('cloth', c2, var=.03)
    for i in range(n):
        m = A if i % 2 else B; a0 = TAU * i / n
        s.lathe(m, [(r, 0), (r, h * .5), (r, h)], n=2, arc=TAU / n, a0=a0)
        s.lathe(m.k(.7), [(r * .98, h), (r * .98, 0)], n=2, arc=TAU / n, a0=a0)
        s.lathe(m, [(r * 1.12, h - .25), (r * 1.1, h), (r * .6, h + r * .35), (r * .2, h + r * .8), (0, h + r * 1.15)], n=2, arc=TAU / n, a0=a0, sharp=80)
    with s.at(0, h + r * 1.1, 0): flag(s, 1.0, .5, c, 1.4)
    if solid: s.post(0, 0, 0, r, h + r, surface='cloth')


def well(s):
    s.lathe(STONE, [(1.1, 0), (1.1, .9), (.8, .9), (.8, .2)], n=14)
    s.cyl(gloss('#1a2a30'), 0, .3, 0, .8, .02, n=12, b=0)
    for sg in (-1, 1): s.box(BEAM, sg * 1.0, .8, 0, .15, 1.8, .15)
    s.rod(WOOD, (-1, 2.0, 0), (1, 2.0, 0), .08); gable(s, M('shingle'), 2.6, 1.8, .9, y=2.5, yaw=PI / 2, over=.2)


# ------------------------------------------------------------------ nature-ish set pieces
def trunk(s, m, pts, r0, r1, n=12, k=5, roots=5, rootlen=None, flare=0.6, wob=0.12, sd=0):
    c = curve(pts, k); N = len(c)
    rr = [lerp(r0, r1, (i / (N - 1)) ** .8) * (1 + flare * max(0, 1 - i / (N * .25)) ** 2) for i in range(N)]
    s.tube(m, c, rr, n, wob=wob, rfn=lambda a, t, r: r * (1 + .18 * math.sin(a * roots + sd) * max(0, 1 - t * 3)))
    base = V(pts[0]); rootlen = rootlen or r0 * 2.6
    for i in range(roots):
        a = TAU * i / roots + rnd(-.3, .3) + sd; d = V((math.sin(a), 0, math.cos(a))); L = rootlen * rnd(.7, 1.3)
        side = V((d.z, 0, -d.x)) * jit(r0 * .6)
        s.limb(m, [base + d * r0 * .5 + V((0, r0 * 1.3, 0)), base + d * (r0 * 1.3) + V((0, r0 * .45, 0)) + side * .5, base + d * (r0 + L * .6) + V((0, r0 * .12, 0)) + side, base + d * (r0 + L) + V((0, -r0 * .3, 0))], r0 * .5, r0 * .08, n=7, k=3, wob=.1)
    return c


def canopy(s, c, r, m=None, n=7, sq=0.7, sub=2):
    """Clustered leafy mass in solid geometry (for distant or stylised crowns)."""
    m = m or M('foliage', var=.1); c = V(c)
    for i in range(n):
        a = rnd(0, TAU); d = r * rnd(.2, .7) if i else 0
        p = c + V((math.cos(a) * d, rnd(-.2, .35) * r * sq, math.sin(a) * d))
        s.blob(m, p.x, p.y, p.z, r * rnd(.45, .65), (1, sq, 1), sub=sub, rough=.25, f=1.8, cols=lambda q: .55 + .45 * clamp(q.y * .6 + .5))


def grass_tuft(s, x, y, z, h=0.6, n=7, c='#6a8a30', spread=0.25, m=None):
    m = m or M('leaf', c, two=1, var=.15)
    for i in range(n):
        a = rnd(0, TAU); d = V((math.cos(a), 0, math.sin(a))); sd = V((-d.z, 0, d.x)) * h * .06
        b = V((x, y, z)) + d * spread * R.random() * .5; L = h * rnd(.6, 1.2); lean = d * L * rnd(.2, .7)
        mid = b + V((0, L * .6, 0)) + lean * .3; tip = b + V((0, L, 0)) + lean
        s.mesh(m, [b - sd, b + sd, mid + sd * .7, mid - sd * .7, tip], [(0, 1, 2, 3), (3, 2, 4)], [[(0, 0), (1, 0), (1, .6), (0, .6)], [(0, .6), (1, .6), (.5, 1)]], True, [.45, .45, .8, .8, 1.1], [(d.x * .3, 1, d.z * .3)] * 5)


def mushroom(s, x, y, z, k=1.0, c='#b03a2a', spots=True):
    with s.at(x, y, z, rnd(0, 6), jit(.15), jit(.15), k):
        s.lathe(paint('#e8dcc0'), [(.09, 0), (.07, .15), (.06, .3)], n=8)
        s.lathe(gloss(c, rough=.45), [(0, .26), (.2, .26), (.22, .3), (.15, .4), (0, .45)], n=12, sharp=80)
        if spots:
            for i in range(5): a = i * 1.3; s.ball(paint('#f4ecd8'), math.sin(a) * .14, .385, math.cos(a) * .14, .025, (1, .5, 1), n=5)


def chain(s, a, b, link=0.25, sag=0.0, m=IRON):
    a, b = V(a), V(b); n = max(2, int((b - a).length / (link * .8))); P = sagline(a, b, sag, n)
    for i in range(n):
        c = P[i].lerp(P[i + 1], .5); d = P[i + 1] - P[i]
        with s.at(m=s._along(c, d)):
            s.torus(m, 0, 0, 0, link * .32, link * .09, n=8, k=4, rx=PI / 2, yaw=(i % 2) * PI / 2, s=(1, 1, 1.5))


# ------------------------------------------------------------------ foliage cards
def LEAVES(c=None): return tex('leaves', c, alpha=1, sss=0.6, var=0.12)
def FRINGE(c=None, hang=False): return tex('fringehang' if hang else 'fringe', c, alpha=1, sss=0.5, var=0.1)
def MOSS(c=None): return tex('hangmoss', c, alpha=1, sss=0.4, var=0.1)
def NEEDLES(c=None): return tex('needles', c, alpha=1, sss=0.4, var=0.1)


def crown(s, c, r, n=None, m=None, sq=0.75, core=True, size=None):
    """Leafy crown of alpha cards around a dark core."""
    m = m or LEAVES(); c = V(c); n = n or int(10 + r * r * 2.2); size = size or clamp(r * .55, .5, 2.6)
    if core: s.blob(M('foliage', '#6a7a50', var=0), c.x, c.y, c.z, r * .62, (1, sq, 1), sub=2, rough=.3, f=1.6)
    for i in range(n):
        y = 1 - 2 * (i + .5) / n; a = i * 2.39996; rr = math.sqrt(1 - y * y)
        d = V((math.cos(a) * rr, y, math.sin(a) * rr)); k = r * rnd(.7, 1.0)
        p = c + V((d.x * k, d.y * k * sq, d.z * k))
        nn = (d + V((jit(.7), jit(.7), jit(.7)))).normalized(); t = nn.orthogonal().normalized(); b = nn.cross(t)
        z = size * rnd(.8, 1.25); sh = .55 + .5 * clamp(y * .5 + .55)
        s.card(m, p, t * z, b * z, centre=c, lo=sh, hi=sh)


def fringe(s, pts, h=0.6, m=None, hang=False, lean=0.0, out=None, step=None):
    """Strip of grass blades along a polyline. out(p) gives the outward direction."""
    m = m or FRINGE(hang=hang); P = [V(p) for p in pts]; acc = 0.0
    verts, faces, uvs, nr, cl = [], [], [], [], []
    for i in range(len(P) - 1):
        a, b = P[i], P[i + 1]; L = (b - a).length
        if L < 1e-4: continue
        o = V(out((a + b) / 2)) if out else (b - a).cross(V((0, 1, 0))).normalized()
        o.y = 0; o.normalize()
        up = V((0, -h if hang else h, 0)) + o * lean
        base = len(verts)
        if hang: verts += [a + up, b + up, b, a]
        else: verts += [a, b, b + up, a + up]
        u0, u1 = acc / (h * 1.6), (acc + L) / (h * 1.6); acc += L
        faces.append((base, base + 1, base + 2, base + 3)); uvs.append([(u0, 0), (u1, 0), (u1, 1), (u0, 1)])
        nr += [(o * .5 + V((0, 1, 0))).normalized()] * 4; cl += [1, 1, 1, 1]
    s.mesh(m, verts, faces, uvs, True, cl, nr)


def hang_moss(s, p, L=2.0, w=0.8, m=None):
    p = V(p); a = rnd(0, PI); m = m or MOSS()
    for k in (0, PI / 2):
        s.card(m, p - V((0, L / 2, 0)), V((math.cos(a + k), 0, math.sin(a + k))) * w / 2, V((0, L / 2, 0)), lo=.8, hi=1)


def gnarled(s, x, y, z, h=10, r=0.8, m=None, branches=4, leaves=True, moss_=0, spread=None, lean=(0, 0), leaf=None):
    """Twisted storybook tree."""
    m = m or M('bark'); spread = spread or h * .35; b = V((x, y, z))
    w1 = V((jit(r * 1.5), 0, jit(r * 1.5)))
    top = b + V((lean[0], h * .62, lean[1]))
    trunk(s, m, [b - V((0, .5, 0)), b + V((lean[0] * .3, h * .2, lean[1] * .3)) + w1, b + V((lean[0] * .7, h * .42, lean[1] * .7)) - w1 * .6, top], r, r * .55, n=12, roots=5)
    for i in range(branches):
        a = TAU * i / branches + jit(.5); d = V((math.cos(a), 0, math.sin(a))); L = spread * rnd(.7, 1.2)
        st = top - V((0, rnd(0, h * .15), 0))
        mid = st + d * L * .5 + V((0, h * rnd(.05, .18), 0)); end = st + d * L + V((0, h * rnd(.15, .32), 0))
        s.limb(m, [st, mid, end], r * .5, r * .12, n=7, k=4, wob=.1)
        e2 = mid + V((d.z, .6, -d.x)) * L * .4
        s.limb(m, [mid, mid.lerp(e2, .5) + V((0, .2, 0)), e2], r * .25, r * .06, n=5, k=2)
        if leaves: crown(s, end + V((0, h * .06, 0)), spread * rnd(.55, .75), m=leaf)
        for _ in range(moss_): hang_moss(s, st.lerp(end, rnd(.4, 1)), rnd(1.2, 3.2), rnd(.7, 1.3))
    if leaves: crown(s, top + V((0, h * .38, 0)), spread * .8, m=leaf)


def redwood(s, x, y, z, h=45, r=1.6, m=None, n=14, top=True, solid=True):
    """Towering fluted conifer trunk."""
    m = m or M('bark_red', uv=.8); sd = rnd(0, 9); k = 10
    prof = [(r * (1.5 if i == 0 else 1.18 if i == 1 else lerp(1.0, .35, (i / k) ** .9)), (-1 if i == 0 else 1.2 if i == 1 else h * ((i - 1) / (k - 1)) ** 1.6)) for i in range(k + 1)]
    s.lathe(m, prof, x, y, z, n=n, sharp=180, wob=.04, rfn=lambda a, hh, rr: rr * (1 + .09 * math.sin(a * 7 + sd + hh * .05) * max(.3, 1 - hh / 12)))
    if top:
        for i in range(7):
            yy = h * (.55 + i * .065); a = i * 2.4 + sd; L = r * (4.5 - i * .45)
            e = V((x + math.cos(a) * L, y + yy + 1, z + math.sin(a) * L))
            s.rod(m, (x, y + yy, z), e, r * .18, r * .05, n=5, cap=False)
            for j in range(3):
                q = V((x, y + yy, z)).lerp(e, .5 + j * .3); zz = L * .6 + 1
                t = V((math.cos(a + j), .3 * j - .3, math.sin(a + j))).normalized()
                s.card(NEEDLES(), q, t * zz, V((-t.z, .5, t.x)).normalized() * zz, centre=(x, y + yy - 2, z), lo=.6, hi=.9)
    if solid: s.post(x, y - 1, z, r * 1.1, 8)


def tuft(s, p, h=0.6, w=None, m=None, n=2):
    """Crossed grass cards."""
    p = V(p); w = w or h * 1.6; m = m or tex('tuft', alpha=1, sss=0.5, var=0.12); a = rnd(0, PI)
    for k in range(n):
        d = V((math.cos(a + k * PI / n), 0, math.sin(a + k * PI / n))) * w / 2
        s.card(m, p + V((0, h / 2 - .05, 0)), d, V((0, h / 2, 0)), (0, 0, 1, 1), lo=.85, hi=1)


def hollow_log(s, a, b, r0, r1, m=None, n=16, k=10):
    """A fallen hollow trunk from a to b."""
    m = m or M('bark_moss'); a, b = V(a), V(b)
    P = [a.lerp(b, i / k) + V((0, .3 * math.sin(PI * i / k), 0)) for i in range(k + 1)]
    rr = [lerp(r0, r1, i / k) for i in range(k + 1)]
    s.tube(m, P, rr, n, cap=False, wob=.1, rfn=lambda a, t, r: r * (1 + .07 * math.sin(a * 5 + t * 3) + .1 * max(0, 1 - t * 5)))
    s.tube(M('wood_rough', '#a08c78'), P[::-1], [r * .8 for r in rr[::-1]], n, cap=False, cols=[.35 + .5 * abs(i / k - .5) * 2 for i in range(k + 1)])
    for i, sg in ((0, -1), (k, 1)):
        t = (b - a).normalized() * sg
        with s.at(m=s._along(P[i], t)): s.lathe(M('wood_rough'), [(rr[i] * 1.02, -.02), (rr[i] * .9, .04), (rr[i] * .79, -.02)], n=n, sharp=180)


# ------------------------------------------------------------------ rooms
def room(s, x0, z0, x1, z1, h, wallm, floorm=None, ceil=None, holes=None, d=0.5, solid=True, surface='stone'):
    """Box room. holes: {'n'|'s'|'e'|'w': [(at, w, sill, spring, pointed)]} with `at` in world x or z.
    Returns frames {side: (x, z, yaw, length)} on the inner face, facing inward."""
    holes = holes or {}
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    F = {'n': (cx, z0, 0, x1 - x0), 's': (cx, z1, PI, x1 - x0), 'w': (x0, cz, PI / 2, z1 - z0), 'e': (x1, cz, -PI / 2, z1 - z0)}
    for side, (fx, fz, yaw, L) in F.items():
        def loc(a): return {'n': a - cx, 's': cx - a, 'w': cz - a, 'e': a - cz}[side]
        H = [(loc(a), *rest) for a, *rest in holes.get(side, [])]
        with s.at(fx, 0, fz, yaw):
            wall(s, wallm, -L / 2 - d, L / 2 + d, h, d, H, z=-d / 2)
            if solid: s.solid(0, 0, -d / 2, L + 2 * d, h, d, surface=surface)
    if floorm: s.box(floorm, cx, -.3, cz, x1 - x0 + d, .3, z1 - z0 + d, b=0)
    if ceil: s.box(ceil, cx, h, cz, x1 - x0 + d, .3, z1 - z0 + d, b=0)
    if solid: s.solid(cx, h, cz, x1 - x0, .5, z1 - z0, surface=surface, tag='ceiling')
    return F


def onwall(s, F, side, a, off=0.0, y=0.0):
    """Frame on a room wall at world coordinate a, facing inward."""
    fx, fz, yaw, L = F[side]
    x, z = (a, fz) if side in 'ns' else (fx, a)
    return s.at(x + math.sin(yaw) * off, y, z + math.cos(yaw) * off, yaw)


def drum(s, m, r, h, n=32, cx=0, cz=0, y=0, r2=None, k=6, wob=0.0, solid=True, surface='stone', cols=None):
    """Inward-facing round wall."""
    r2 = r if r2 is None else r2
    s.lathe(m, [(lerp(r, r2, i / k), h * i / k) for i in range(k, -1, -1)], cx, y, cz, n=n, wob=wob, sharp=180, cols=cols)
    if solid:
        q = 16
        for i in range(q):
            a = (i + .5) / q * TAU
            s.solid(cx + math.sin(a) * (r + .25), y, cz + math.cos(a) * (r + .25), TAU * r / q + .4, h, .5, yaw=a, surface=surface)


def onring(s, a, r, y=0.0, cx=0, cz=0):
    """Frame on a round wall at angle a, facing the centre."""
    return s.at(cx + math.sin(a) * r, y, cz + math.cos(a) * r, a + PI)


def disc(s, m, r, y=0.0, x=0, z=0, n=32, down=False, t=0.2):
    s.lathe(m, [(0, y), (r, y)] if down else [(r, y - t), (r, y), (0, y)], x, 0, z, n=n)


def gear(s, m, r, teeth=12, t=0.2, spokes=5):
    """Cog wheel in the XY plane."""
    s.lathe(m, [(r * .78, -t / 2), (r, -t / 2), (r, t / 2), (r * .78, t / 2), (r * .78, -t / 2)], n=teeth * 2, rx=PI / 2)
    for i in range(teeth):
        a = TAU * i / teeth; s.cbox(m, math.cos(a) * (r + r * .06), math.sin(a) * (r + r * .06), 0, r * .16, TAU * r / teeth * .5, t * .9, rz=a, b=0)
    for i in range(spokes):
        a = TAU * i / spokes; s.beam(m, (0, 0, 0), (math.cos(a) * r * .8, math.sin(a) * r * .8, 0), r * .12, t * .7, bev=0, up=(0, 0, 1))
    s.cyl(m, 0, 0, -t, r * .18, t * 2, n=10, rx=PI / 2, b=0)


def candelabra(s, h=1.6, n=3, m=None):
    m = m or BRASS
    s.lathe(m, [(0, 0), (.25, 0), (.2, .05), (.05, .15), (.03, h * .5), (.06, h * .55), (.03, h * .6), (.03, h)], n=10)
    for i in range(n):
        x = (i - (n - 1) / 2) * .3; y = h + (.15 if abs(x) < .01 else 0)
        if abs(x) > .01: s.limb(m, [(0, h - .2, 0), (x * .7, h - .2, 0), (x, y, 0)], .02, .02, n=5, k=3)
        s.cyl(m, x, y, 0, .07, .03, n=8, b=0)
        with s.at(x, y + .03, 0): candle(s, .22, .03)


def throne(s, m=None, c='#8a1424', k=1.0):
    m = m or GOLD
    with s.at(s=k):
        s.box(m, 0, 0, 0, 1.0, .42, .8, b=.04); s.box(M('velvet', c), 0, .42, .03, .84, .1, .7, b=.04, seg=2)
        s.extrude(m, [(-.5, 0), (.5, 0), (.5, 1.3), (.25, 1.6), (0, 1.9), (-.25, 1.6), (-.5, 1.3)], .12, y=.4, z=-.38, b=.03)
        s.extrude(M('velvet', c), [(-.36, 0), (.36, 0), (.36, 1.1), (0, 1.5), (-.36, 1.1)], .06, y=.55, z=-.3, b=.02)
        for sg in (-1, 1):
            s.box(m, sg * .5, .4, 0, .12, .35, .8, b=.03); s.ball(m, sg * .5, .8, .38, .09, n=8); s.ball(m, sg * .5, 1.78, -.38, .08, n=8)
        s.ball(m, 0, 2.36, -.38, .1, n=8)


def pew(s, w=4.0, m=DARK):
    s.box(m, 0, .42, 0, w, .07, .45, b=.015); s.box(m, 0, .5, -.24, w, .55, .06, b=.015, rx=-.1)
    for x in (-w / 2, w / 2):
        s.extrude(m, [(-.32, 0), (.3, 0), (.3, .7), (.1, .8), (-.1, .8), (-.18, 1.15), (-.32, 1.15)], .08, x=x, yaw=-PI / 2, b=.015)
    s.solid(0, 0, 0, w, 1.0, .55, nocam=True)


def cage(s, w=1.6, h=1.8, d=1.6, m=IRON, gap=.25):
    s.box(WOOD, 0, 0, 0, w + .1, .1, d + .1, b=.02); s.box(WOOD, 0, h, 0, w + .1, .1, d + .1, b=.02)
    for sx in (-1, 1):
        for sz in (-1, 1): s.box(WOOD, sx * w / 2, 0, sz * d / 2, .1, h, .1, b=.01)
    nx, nz_ = int(w / gap), int(d / gap)
    for i in range(1, nx):
        for sg in (-1, 1): s.rod(m, (-w / 2 + w * i / nx, .1, sg * d / 2), (-w / 2 + w * i / nx, h, sg * d / 2), .02, n=4, cap=False)
    for i in range(1, nz_):
        for sg in (-1, 1): s.rod(m, (sg * w / 2, .1, -d / 2 + d * i / nz_), (sg * w / 2, h, -d / 2 + d * i / nz_), .02, n=4, cap=False)


def wagon(s, w=2.2, l=3.6, h=2.0):
    s.box(PLANK, 0, .75, 0, w, .15, l)
    for sx in (-1, 1):
        for sz in (-1, 1):
            with s.at(sx * (w / 2 + .12), .6, sz * l * .32, PI / 2): wheel(s, .6)
        s.beam(WOOD, (sx * .6, .8, l / 2), (sx * .5, .4, l / 2 + 1.8), .08)
    with s.at(0, .9, 0): cage(s, w - .1, h, l - .1, gap=.3)
    s.solid(0, 0, 0, w, 3, l)


def hoard(s, r=3.0, h=1.2, n=60):
    """A heap of gold."""
    s.lathe(M('gold'), [(r, -.1), (r * .75, h * .3), (r * .45, h * .7), (r * .15, h), (0, h)], n=20, wob=.15, sharp=180)
    for i in range(n):
        a = rnd(0, TAU); q = rnd(.1, 1.15); y = h * max(0, 1 - q) ** 1.2
        x, z = math.sin(a) * r * q, math.cos(a) * r * q
        k = R.random()
        if k < .7: s.cyl(GOLD, x, y, z, .07, .015, n=6, b=0, rx=jit(.6), rz=jit(.6))
        elif k < .85:
            with s.at(x, y - .05, z, rx=jit(.5)): s.lathe(GOLD, [(0, 0), (.1, 0), (.03, .06), (.03, .2), (.13, .3), (.14, .42), (.12, .42)], n=8)
        elif k < .93: s.ball(gloss(pick(['#c01030', '#1060c0', '#10a050'])), x, y + .05, z, .08, n=6, rings=3)
        else: s.torus(GOLD, x, y + .08, z, .18, .04, n=10, k=4, rx=jit(.5))


def bones(s, n=5, spread=.6):
    B = M('bone')
    for i in range(n):
        x, z, a = jit(spread), jit(spread), rnd(0, 3); L = rnd(.2, .4); dx, dz = math.cos(a) * L, math.sin(a) * L
        s.rod(B, (x - dx, .05, z - dz), (x + dx, .06, z + dz), .03, n=5)
        for sg in (-1, 1): s.ball(B, x + sg * dx, .06, z + sg * dz, .055, n=6, rings=3)


def armor(s, lying=True):
    """Empty suit of armour slumped on the ground."""
    S = M('steel', '#b0a8a0')
    with s.at(0, .2 if lying else 0, 0, rx=-PI / 2 + .15 if lying else 0):
        s.lathe(S, [(.2, .9), (.26, 1.2), (.28, 1.45), (.15, 1.6), (0, 1.62)], n=10, s=(1, 1, .75))
        s.ball(S, 0, 1.78, 0, .17, (1, 1.15, 1.05), n=10); s.box(BLACK, 0, 1.78, .16, .2, .03, .04, b=0)
        for sg in (-1, 1):
            s.ball(S, sg * .32, 1.5, 0, .14, n=8, rings=4); s.rod(S, (sg * .34, 1.45, 0), (sg * .5, .95, .1), .08, .06, n=6)
            s.rod(S, (sg * .13, .95, 0), (sg * .2, .1, .05), .1, .07, n=6)


def rubble(s, m, r=2.0, n=12, size=.4):
    for i in range(n):
        a, d = rnd(0, TAU), r * math.sqrt(R.random()); k = size * rnd(.4, 1.4) * (1.2 - d / r * .6)
        s.cbox(m, math.sin(a) * d, k * .3, math.cos(a) * d, k * 1.4, k * .8, k, yaw=rnd(0, 3), rx=jit(.4), rz=jit(.4), b=k * .1)


def stall(s, w=3.0, c='#b03030', c2='#e8dcc0', goods='fruit'):
    for sx in (-1, 1):
        for sz in (-1, 1): s.box(WOOD, sx * w / 2, 0, sz * .7, .12, 2.4 if sz > 0 else 2.9, .12, b=.02)
    s.box(PLANK, 0, .9, .3, w, .08, .9); s.box(PLANK.k(.8), 0, 0, .7, w, .9, .06)
    n = 8
    for i in range(n):
        m = M('cloth', c if i % 2 else c2, var=.03)
        s.grid(m, lambda u, v, i=i: (-w / 2 - .15 + (w + .3) * (i + u) / n, lerp(2.95, 2.4, v) - .06 * math.sin(PI * v), lerp(-.9, 1.1, v)), 1, 3, two=True)
        s.extrude(m, [(-.2, 0), (.2, 0), (0, -.25)], .02, x=-w / 2 - .15 + (w + .3) * (i + .5) / n, y=2.4, z=1.1, b=0)
    for i in range(int(w / .7)):
        with s.at(-w / 2 + .45 + i * .7, .98, .3):
            crate(s, .5, .2, .5)
            for j in range(6): s.ball(gloss(pick(['#c03020', '#e0a020', '#70a030', '#803070'])), jit(.15), .24, jit(.15), .08, n=6, rings=4)
    s.solid(0, 0, .2, w, 1.2, 1.2, nocam=True)


def lamppost(s, h=3.2, light=False, m=IRON):
    s.lathe(m, [(.2, 0), (.16, .3), (.07, .5), (.05, h)], n=8)
    with s.at(0, h, 0): lantern(s, 1.6)
    if light: s.light(0, h + .3, 0, '#ffc070', 14, 14, flicker=.2)
    s.post(0, 0, 0, .15, h, 'metal', nocam=True)


def sunflower(s, h=2.2, k=1.0):
    G = paint('#4a7a2a')
    s.tube(G, [(0, 0, 0), (.04, h * .5, 0), (0, h, .05)], [.035, .03, .025], 5, cap=False)
    for i in range(4):
        a = i * 2.2; y = h * (.25 + i * .15); d = V((math.sin(a), 0, math.cos(a))); w = V((d.z, 0, -d.x)) * .14
        b = V((0, y, 0)); m = b + d * .25 + V((0, .08, 0)); e = b + d * .5 - V((0, .05, 0))
        s.mesh(M('leaf', '#4f7f2c', two=1), [b, m + w, e, m - w], [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]])
    with s.at(0, h, .1, rx=-.25, s=k):
        s.cyl(paint('#4a2a10'), 0, 0, -.03, .17, .08, .14, n=10, rx=PI / 2, b=0)
        vs, fs = [], []
        for i in range(16):
            a = i / 16 * TAU; c, n = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
            b = len(vs); vs += [c * .14, c * .24 + n * .05 + V((0, 0, .03)), c * .36, c * .24 - n * .05 + V((0, 0, .03))]; fs.append((b, b + 3, b + 2, b + 1))
        s.mesh(M('leaf', '#f2b81c', two=1), vs, fs, [[(0, 0)] * 4] * 16)


def standing_stone(s, x, y, z, h=5, r=1.2, m=None):
    s.blob(m or M('rock'), x, y + h * .4, z, 1, (r, h * .6, r * .7), sub=3, rough=.15, cuts=6, yaw=rnd(0, 3))
