"""The crooked gothic of Dragon's keep: needle spires, corbelled crowns, shattered towers."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sculpt import *

KS = M('stone_castle', None, uv=.5, var=.1, color=[1.1, 1.12, 1.4], wear=.5, weather=.5)      # keep stone
KT = M('stone_block', '#a8acc4', uv=.55, var=.12, wear=.6, weather=.5)                         # trim
KR = M('roof_slate', None, uv=.5, var=.06, color=[.6, .62, .85], weather=.4)                  # slate
KF = M('flagstone', None, uv=.8, var=.14, color=[.85, .9, 1.15], wear=.5, weather=.5)        # flags
KI = M('iron', '#8a8490', var=.1)
KW = M('wood_rough', None, var=.15, color=[1.5, .55, .4])                                      # rust-red boards
VOID = paint('#0c0a10', var=0)


def lancet(s, w, h, m=VOID, frame=KT, d=.25, t=None, z=0, y=0, x=0, n=6, mull=False):
    """A pointed window on a wall facing +Z."""
    t = t or w * .22
    pts = arch_pts(w, h, n, 1)
    s.mesh(m, [(x + p[0], y + p[1], z + .03) for p in pts], [tuple(range(len(pts)))])
    if frame:
        arc = [arch_at(w / 2 + t / 2, h, i / n, 1) for i in range(n + 1)]
        line = [(w / 2 + t / 2, 0)] + arc + [(-w / 2 - t / 2, 0)]
        s.tube(frame, [(x + p[0], y + p[1], z + d * .3) for p in line], t * .6, 4, cap=False, sm=False)
        s.box(frame, x, y - t, z + d * .4, w + t * 2.6, t, d * 1.2, b=0)
    if mull: s.box(frame or KT, x, y, z + .08, w * .1, h + w * .6, .12, b=0)


def needle(s, x, y, z, r, h, n=8, m=KR, ribs=True, dormers=0, bend=0.0, finial=True, crockets=0):
    """A tall, slightly concave needle spire with ribs."""
    def rr(u): return r * ((1 - u) ** 1.25 * .75 + (1 - u) * .25) + r * .22 * max(0, 1 - u * 6) ** 2
    K = 8
    prof = [(r * .7, -.1 * r), (rr(0), 0)] + [(rr((i / K) ** 1.3), h * (i / K) ** 1.3) for i in range(1, K)] + [(0, h)]
    a = rnd(0, TAU); bx, bz = math.sin(a) * bend, math.cos(a) * bend
    warp = lambda p: V((p.x + bx * max(0, p.y - y) ** 2 / h, p.y, p.z + bz * max(0, p.y - y) ** 2 / h))
    with s.bend(warp) if bend else s.at():
        s.lathe(m, prof, x, y, z, n=n, sm=n > 10, sharp=40)
        if ribs:
            for i in range(0, n, 1 if n <= 8 else 2):
                q = TAU * i / n
                s.tube(KI, [(x + math.sin(q) * p[0] * 1.01, y + p[1], z + math.cos(q) * p[0] * 1.01) for p in prof[1:-2:2]], r * .035, 3, cap=False, sm=False)
        for i in range(dormers):
            q = TAU * i / dormers + .3; u = .16
            with s.at(x + math.sin(q) * rr(u) * .85, y + h * u, z + math.cos(q) * rr(u) * .85, q):
                w = r * .42
                s.box(KS, 0, -w * .5, 0, w, w * 1.6, w * 1.4, b=0)
                plate(s, KR, [(-w * .65, 0), (w * .65, 0), (0, w * 1.5)], w * 1.6, y=w * 1.1)
                lancet(s, w * .45, w * .6, frame=None, z=w * .7, y=0, n=4)
        for i in range(crockets):
            for k in range(4):
                q = TAU * k / 4; u = .2 + .6 * i / max(1, crockets)
                p = V((x + math.sin(q) * rr(u), y + h * u, z + math.cos(q) * rr(u)))
                spike(s, KI, p, p + V((math.sin(q) * r * .3, r * .35, math.cos(q) * r * .3)), r * .06, 4)
        if finial: spike(s, KI, (x, y + h * .96, z), (x, y + h + r * 1.1, z), r * .06, 4)


def corbels(s, x, y, z, r, out, h, n=16, m=KT, w=None):
    """A ring of stepped brackets carrying an overhang."""
    w = w or TAU * r / n * .45
    for i in range(n):
        a = TAU * (i + .5) / n
        with s.at(x + math.sin(a) * r, y, z + math.cos(a) * r, a):
            s.extrude(m, [(-.2, -h), (out * .25, -h * .8), (out * .45, -h * .45), (out, -h * .15), (out, .05), (-.2, .05)], w, yaw=-PI / 2, b=0)


def crown_ring(s, x, y, z, r, out=1.0, h=2.0, n=16, m=KS, merlons=True, broken=0.0, spikes=0):
    """Machicolated parapet around a round tower; y is the walkway."""
    R2 = r + out
    corbels(s, x, y, z, r * .98, out * .95, out * 1.8, n)
    s.lathe(m, [(r * .9, y - out * .5), (R2, y - out * .1), (R2, y + h), (R2 - out * .6, y + h), (R2 - out * .6, y), (0, y)], x, 0, z, n=max(12, n))
    s.lathe(KT, [(R2 - .05, y - .1), (R2 + out * .15, y), (R2 + out * .15, y + out * .3), (R2 - .05, y + out * .4)], x, 0, z, n=max(12, n))
    if merlons:
        for i in range(n):
            if R.random() < broken: continue
            a = TAU * i / n; q = R2 - out * .3
            s.box(m, x + math.sin(a) * q, y + h - .05, z + math.cos(a) * q, TAU * R2 / n * .55, h * rnd(.5, .7), out * .6, yaw=a, b=0, top=(.8, 1))
    for i in range(spikes):
        a = TAU * (i + .5) / spikes; p = V((x + math.sin(a) * R2, y + h * .5, z + math.cos(a) * R2))
        spike(s, KI, p, p + V((math.sin(a) * out * 2.5, out * 2.2, math.cos(a) * out * 2.5)), out * .18, 4)


def shaft(s, m, x, y, z, r, h, n=12, taper=.85, flare=.25, bands=0, k=None, sm=True):
    """Tower shaft with a battered foot and string courses."""
    k = k or max(2, int(h / 8))
    rad = lambda t: r * lerp(1, taper, t)
    prof = [(r * (1 + flare), -1), (r * (1 + flare * .5), h * .06)] + [(rad(i / k), lerp(h * .12, h, i / k)) for i in range(k + 1)]
    s.lathe(m, prof, x, y, z, n=n, sm=sm)
    for i in range(bands):
        t = (i + 1) / (bands + 1); yy = lerp(h * .12, h, t); q = rad(t); e = max(.15, r * .07)
        s.lathe(KT, [(q - .05, yy - e), (q + e, yy - e * .3), (q + e, yy + e * .5), (q - .05, yy + e)], x, y, z, n=n, sm=sm)
    return lambda yy: rad(clamp((yy - h * .12) / (h * .88)))


def fins(s, x, y, z, r, h, n=6, w=None, out=None, m=KT, a0=0, tip=True):
    """Buttress fins up a tower."""
    w = w or r * .22; out = out or r * .45
    for i in range(n):
        a = a0 + TAU * i / n
        with s.at(x + math.sin(a) * r * .95, y, z + math.cos(a) * r * .95, a):
            plate(s, m, [(-out * .5, 0), (out * 1.3, 0), (out, h * .35), (out * .6, h * .4), (out * .55, h * .75), (out * .25, h * .8), (out * .2, h), (-out * .5, h)], w, yaw=-PI / 2)
            if tip: s.cyl(m, 0, h * .78, out * .4, w * .6, h * .12 + w * 2, 0, n=4, sm=False)


def spire_tower(s, x, y, z, r, h, rh=None, n=12, lean=(0, 0), stages=1, windows=4, lit=None, turrets=0, dormers=3, face=0.0, detail=1, boards=0):
    """Slender keep tower: finned shaft, one or more corbelled galleries, needle spire."""
    rh = rh or r * 5.5
    ctx = s.bend(lambda p: V((p.x + lean[0] * max(0, p.y - y) ** 1.5 / math.sqrt(h), p.y, p.z + lean[1] * max(0, p.y - y) ** 1.5 / math.sqrt(h)))) if lean != (0, 0) else s.at()
    with ctx:
        hh = h if stages == 1 else h * .72
        rad = shaft(s, KS, x, y, z, r, hh, n, bands=max(1, int(hh / 14)) if detail else 0)
        if detail: fins(s, x, y - 1, z, r, hh * .55, 6 if r > 3 else 4, a0=face + .5)
        for i in range(windows):
            a = face + (i % 3 - 1) * .9 + jit(.2); yy = hh * (.45 + .45 * i / max(1, windows)); q = rad(yy)
            with s.at(x + math.sin(a) * q * .97, y + yy, z + math.cos(a) * q * .97, a):
                lancet(s, r * .32, r * .9, lit if lit and i == windows - 1 else VOID, KT if detail else None, d=r * .1, n=6 if detail else 4)
        out = r * .28
        crown_ring(s, x, y + hh, z, rad(hh), out, r * .45, max(8, n), broken=.2, merlons=stages == 1 or True)
        top, tr = y + hh, r * .95
        if stages > 1:
            r2 = r * .62; h2 = h - hh
            shaft(s, KS, x, top, z, r2, h2, n, .92, .05, bands=1)
            with s.at(x + math.sin(face) * r2 * .95, top + h2 * .35, z + math.cos(face) * r2 * .95, face):
                lancet(s, r2 * .5, r2 * 1.2, lit or VOID, KT, d=r2 * .12)
            crown_ring(s, x, top + h2, z, r2 * .92, r2 * .3, r2 * .5, max(8, n - 2), merlons=False, spikes=6)
            top, tr = top + h2, r2 * 1.05
        needle(s, x, top + r * .2, z, tr, rh, 8, dormers=dormers if detail else 0, ribs=bool(detail), bend=rnd(.02, .06) * (1 if detail else 0))
        for i in range(turrets):
            a = face + TAU * (i + .5) / turrets; q = rad(hh) + out
            bartizan(s, x + math.sin(a) * q, y + hh - r * .6, z + math.cos(a) * q, r * .3, r * 1.3)
        for i in range(boards):
            a = face + jit(1.2); yy = hh * rnd(.5, .95); q = rad(yy)
            with s.at(x + math.sin(a) * q, y + yy, z + math.cos(a) * q, a):
                s.box(KW, 0, -r * 1.6, r * .5, r * .7, r * 1.8, .2, rx=-rnd(.3, .7), rz=jit(.3), b=0)


def bartizan(s, x, y, z, r, h, n=8):
    """A turret corbelled out from a wall."""
    s.lathe(KS, [(0, -r * 1.8), (r * .5, -r * .9), (r * .6, -r * .6), (r, 0), (r, h), (r * 1.15, h + r * .2), (r * 1.15, h + r * .5), (0, h + r * .5)], x, y, z, n=n)
    needle(s, x, y + h + r * .4, z, r * 1.05, r * 5, n, ribs=False)


def drum_tower(s, x, y, z, r, h, n=20, broken=.3, spikes=8):
    """Squat round bastion with a heavy machicolated crown."""
    shaft(s, KS, x, y, z, r, h, n, .93, .3, bands=2)
    crown_ring(s, x, y + h, z, r * .93, r * .22, r * .3, n, broken=broken, spikes=spikes)
    for i in range(5):
        a = (i - 2) * .7
        with s.at(x + math.sin(a) * r * .95, y + h * .6, z + math.cos(a) * r * .95, a): lancet(s, r * .12, r * .4, VOID, KT, n=4)


def shard_wall(s, m, x0, x1, h, d=1.5, y=0, z=0, lo=.3, peak=.5, teeth=1.0, step=1.2, holes=(), sharp=1.0):
    """A shattered wall along X whose top climbs to a ragged peak."""
    n = max(3, int((x1 - x0) / step)); w = (x1 - x0) / n; sd = rnd(0, 50)
    def top(u):
        k = 1 - abs(u - peak) / max(peak, 1 - peak)
        return h * lerp(lo, 1, clamp(k) ** sharp) * (.85 + .3 * nz(u * 4 + sd, sd))
    pts = [(x0, y), (x1, y)]
    for i in range(n, -1, -1):
        u = i / n; xx = x0 + i * w; t = top(u) + jit(h * .04) * teeth
        pts.append((xx, y + t))
        if i and R.random() < .6 * teeth:
            pts.append((xx - w * .15, y + t - rnd(.3, 1.2) * step * teeth)); pts.append((xx - w * .6, y + t - rnd(.3, 1.2) * step * teeth))
    hs = [[(hx + p[0], y + hy + p[1]) for p in arch_pts(hw, hh, 6, 1)] for hx, hy, hw, hh in holes if top((hx - x0) / (x1 - x0)) > hy + hh + hw * 1.2]
    s.extrude(m, pts, d, z=z, b=0, holes=hs or None)
    return lambda xx: y + top((xx - x0) / (x1 - x0))


def broken_tower(s, x, y, z, w, h, yaw=0, d=None, peak=0, t=None):
    """Square tower sheared off at the top, its corners left as jagged blades."""
    d = d or w; t = t or max(.8, w * .16)
    with s.at(x, y, z, yaw):
        core = h * .55
        s.box(KS, 0, -2, 0, w, core + 2, d, b=0, top=.94)
        s.box(KT, 0, -2, 0, w * 1.15, h * .12 + 2, d * 1.15, b=0, top=.88)
        for i in range(4):
            L = (w if i % 2 == 0 else d) * .94; o = (d if i % 2 == 0 else w) * .47
            with s.at(0, core - 1, 0, i * PI / 2):
                pk = [0, 1, .5, 0][(i + peak) % 4]; hh = (h - core) * [1, .8, .45, .9][(i + peak) % 4]
                shard_wall(s, KS, -L / 2, L / 2, hh, t, z=o - t / 2, lo=.15, peak=pk, step=max(.8, L / 7), holes=[(0, hh * .15, L * .22, hh * .25)] if hh > 8 else ())
                lancet(s, L * .16, L * .45, VOID, KT, z=o * 1.02, y=-core * .35)
        for sx in (-1, 1):
            for sz in (-1, 1):
                s.box(KT, sx * w * .47, -2, sz * d * .47, w * .2, core * rnd(.8, 1.15), w * .2, b=0, top=.6)
        s.box(KT, 0, core - 1.2, 0, w * 1.0, .8, d * 1.0, b=0)


def flying(s, a, b, w=1.0, m=KT, pier=0, drop=None):
    """Flying buttress: a straight raking strut over a curved arch, from pier top a up to wall b."""
    a, b = V(a), V(b); dv = b - a; L = math.hypot(dv.x, dv.z); yaw = math.atan2(dv.x, dv.z); rise = dv.y
    drop = drop or L * .45
    with s.at(a.x, a.y, a.z, yaw - PI / 2):
        # local +X runs toward b
        n = 8; up = [(0, w), (L, rise + w)]
        low = [(L * (1 - i / n), lerp(-drop * .2, rise - drop, 1 - i / n) + math.sin(PI * (1 - i / n)) * drop * .5 - drop * .6 * (i / n) ** 3) for i in range(n + 1)]
        low = [(p[0], min(p[1], lerp(0, rise, p[0] / L) - w * .3)) for p in low]
        plate(s, m, up + low, w * .7)
        s.beam(m, (0, w, 0), (L, rise + w, 0), w * 1.1, w * .5, bev=0)
        if pier:
            s.box(KS, -w * .6, -pier, 0, w * 2.2, pier + w * 1.5, w * 2, b=0, top=.8)
            pinnacle(s, m, -w * .6, w * 1.5, 0, w * .7, w * 6)


def gable_roof(s, w, d, h, y=0, m=KR, end=KS, broken=0.0, crest=True):
    """Steep gothic roof, ridge along Z. `broken` opens gaps in it."""
    n = max(2, int(d / 4)) if broken else 1
    for sg in (-1, 1):
        for i in range(n):
            z0, z1 = -d / 2 + d * i / n, -d / 2 + d * (i + 1) / n
            if broken and R.random() < broken:
                s.beam(KW, (sg * w / 2, y, z0), (0, y + h, z0), .4, .5, bev=0)
                s.beam(KW, (sg * w / 2, y, (z0 + z1) / 2), (sg * w * .2, y + h * .6, (z0 + z1) / 2), .4, .5, bev=0)
                continue
            q = [(sg * (w / 2 + .6), y - .6 * h / (w / 2), z0), (sg * (w / 2 + .6), y - .6 * h / (w / 2), z1), (0, y + h, z1), (0, y + h, z0)]
            s.mesh(m, q, [(0, 1, 2, 3) if sg < 0 else (3, 2, 1, 0)])
            if broken: s.mesh(m, q, [(3, 2, 1, 0) if sg < 0 else (0, 1, 2, 3)])
    for zz in (-d / 2, d / 2):
        plate(s, end, [(-w / 2, 0), (w / 2, 0), (0, h)], .8, y=y, z=zz)
        for sg in (-1, 1): s.beam(KT, (sg * (w / 2 + .4), y - .3, zz), (0, y + h + .3, zz), .7, 1.2, bev=0)
        spike(s, KT, (0, y + h - .5, zz), (0, y + h + h * .3, zz), .5, 4)
    if crest:
        for i in range(int(d / 3)): spike(s, KI, (0, y + h - .2, -d / 2 + 1.5 + i * 3), (0, y + h + 1.8, -d / 2 + 1.5 + i * 3), .18, 4)


def hat(s, x, y, z, r, h, n=14, bite=None, tilt=(0, 0), m=KR, eave=1.35):
    """A witch-hat roof: a nearly straight cone with a wide eave. bite=(angle, width, height) tears a hole in it."""
    R0 = r * eave
    def rr(u): return R0 * (1 - u) ** 1.12 + r * .12 * max(0, 1 - u * 8)
    K = 7; G, C = [], []
    for j in range(K):
        u = j / K; row = []
        for i in range(n):
            a = TAU * i / n; q = rr(u)
            row.append(V((x + math.sin(a) * q + tilt[0] * h * u * u, y + h * u, z + math.cos(a) * q + tilt[1] * h * u * u)))
        G.append(row)
    tip = V((x + tilt[0] * h, y + h, z + tilt[1] * h))
    P = [p for row in G for p in row] + [tip]; F, T = [], []
    circ = TAU * R0 * m.uvs
    for j in range(K):
        for i in range(n):
            a = TAU * (i + .5) / n
            if bite and j / K < bite[2] * (1 - .5 * abs(math.remainder(a - bite[0], TAU)) / bite[1]) + jit(.08) and abs(math.remainder(a - bite[0], TAU)) < bite[1]: continue
            i2 = (i + 1) % n; u0, u1, v0, v1 = i / n * circ, (i + 1) / n * circ, j / K * h * m.uvs, (j + 1) / K * h * m.uvs
            if j < K - 1: F.append((j * n + i, j * n + i2, (j + 1) * n + i2, (j + 1) * n + i)); T.append([(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
            else: F.append((j * n + i, j * n + i2, len(P) - 1)); T.append([(u0, v0), (u1, v0), (u0, v1)])
    emit(s, m, P, F, T, None, 60)
    if bite:
        emit(s, m.k(.3), P, [f[::-1] for f in F], [t[::-1] for t in T], None, 60)
        for i in range(0, n, 2):
            a = TAU * i / n
            if abs(math.remainder(a - bite[0], TAU)) < bite[1] + .2: s.rod(KW, G[0][i].lerp(V((x, y, z)), .08), G[4][i].lerp(V((x, y + h * 4 / 7, z)), .1), r * .05, n=4, cap=False)
    else: s.lathe(m.k(.4), [(r * .8, .3 * r), (R0, 0)], x, y, z, n=n)
    spike(s, KI, tip - UP * h * .05, tip + UP * h * .08, r * .05, 4)


def shell(s, x, y, z, r, h, a0=0, arc=TAU, n=16, t=None, lo=.4, m=KS, teeth=1.0, sd=None):
    """A round wall with a shattered top, seen from both sides."""
    t = t or max(.5, r * .18); sd = rnd(0, 40) if sd is None else sd
    full = arc >= TAU - 1e-3; cnt = n if full else n + 1
    hs = []
    for i in range(cnt):
        a = a0 + arc * i / n
        k = .5 + .9 * nz(math.cos(a) * 1.3 + sd, math.sin(a) * 1.3, sd)
        hs.append(h * lerp(lo, 1, clamp(k)) + jit(h * .06) * teeth)
    def P(i, q, yy): a = a0 + arc * i / n; return (x + math.sin(a) * q, y + yy, z + math.cos(a) * q)
    V_, F, C = [], [], []
    def quad(a, b, c, d, k=1):
        o = len(V_); V_.extend((a, b, c, d)); F.append((o, o + 1, o + 2, o + 3)); C.extend((k * .8, k * .8, k, k))
    for i in range(n):
        i2 = (i + 1) % cnt; h0, h1 = hs[i], hs[i2]
        if R.random() < .5 * teeth: h1 = h0 + (h1 - h0) * .2
        quad(P(i, r, 0), P(i + 1, r, 0), P(i + 1, r, h1), P(i, r, h0))
        quad(P(i + 1, r - t, 0), P(i, r - t, 0), P(i, r - t, h0), P(i + 1, r - t, h1), .6)
        quad(P(i, r, h0), P(i + 1, r, h1), P(i + 1, r - t, h1), P(i, r - t, h0))
        nxt = hs[i2]
        if abs(nxt - h1) > .01:
            quad(P(i + 1, r, min(h1, nxt)), P(i + 1, r - t, min(h1, nxt)), P(i + 1, r - t, max(h1, nxt)), P(i + 1, r, max(h1, nxt)))
            quad(P(i + 1, r - t, min(h1, nxt)), P(i + 1, r, min(h1, nxt)), P(i + 1, r, max(h1, nxt)), P(i + 1, r - t, max(h1, nxt)))
    if not full:
        quad(P(0, r - t, 0), P(0, r, 0), P(0, r, hs[0]), P(0, r - t, hs[0])); quad(P(n, r, 0), P(n, r - t, 0), P(n, r - t, hs[n]), P(n, r, hs[n]))
    s.mesh(m, V_, F, None, False, C)


def witch_tower(s, x, y, z, r, h, rh=None, n=14, bite=None, tilt=(0, 0), gallery=True, windows=3, face=0.0, lit=None, eave=1.4):
    """Plain slender round tower under a witch hat."""
    rh = rh or r * 4.2
    rad = shaft(s, KS, x, y, z, r, h, n, .9, .15, bands=max(1, int(h / 16)))
    q = rad(h)
    for i in range(windows):
        a = face + (i - (windows - 1) / 2) * .9; yy = h - r * (2.2 + (i % 2) * 2.5)
        with s.at(x + math.sin(a) * rad(yy) * .97, y + yy, z + math.cos(a) * rad(yy) * .97, a): lancet(s, r * .35, r * .8, lit or VOID, KT, n=4)
    if gallery:
        s.lathe(KT, [(q - .1, h - r * .7), (q + r * .18, h - r * .35), (q + r * .18, h), (0, h)], x, y, z, n=n)
        for i in range(n):
            a = TAU * i / n; s.box(KT, x + math.sin(a) * q, y + h - r * .9, z + math.cos(a) * q, r * .16, r * .5, r * .3, yaw=a, b=0, top=(1, 1.6))
    hat(s, x, y + h - r * .05, z, q, rh, n, bite, tilt, eave=eave)
    if bite:
        for i in range(n):
            a = TAU * i / n
            if R.random() < .6: s.box(KT, x + math.sin(a) * q, y + h, z + math.cos(a) * q, r * .3, r * .4, r * .2, yaw=a, b=0)


def shutters(s, x, y, z, r, y0, y1, n=5, face=0.0, spread=1.2, k=1.0):
    """Loose red shutters and planks hanging off a tower."""
    for i in range(n):
        a = face + jit(spread); yy = rnd(y0, y1)
        with s.at(x + math.sin(a) * r, y + yy, z + math.cos(a) * r, a):
            w, h = rnd(1.4, 2.6) * k, rnd(3, 5.5) * k
            with s.at(0, 0, .3, jit(.5), rx=-rnd(.3, .9), rz=jit(.4)):
                for j in range(3): s.box(KW, (j - 1) * w / 3, -h, 0, w / 3 - .05, h * rnd(.8, 1), .18, b=0)
                for v in (.25, .75): s.box(KW.k(.7), 0, -h * v, .12, w, .3 * k, .12, b=0)


def fin(s, x, y, z, yaw, L, h, t=1.2, m=KS):
    """A diagonal blade of broken wall."""
    with s.at(x, y, z, yaw):
        plate(s, m, [(0, 0), (L * .3, h * .1), (L, h * .75), (L * .95, h), (L * .7, h * .8), (L * .55, h * .82), (L * .3, h * .6), (0, h * .55)], t)
