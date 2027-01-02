"""Reusable parts for building props: turned legs, mouldings, frames, panels, handles, fasteners, vents,
cushions, books, candles and hard-surface greebles. Each adds to a Geo in its current frame.
Flat parts lie in the xy plane facing +z."""
import math, random
import numpy as np
from . import geo, mat as M
from .geo import A, PI, TAU, norm, xf, T, Rx, Ry, Rz, Sc, join, Mesh

# ------------------------------------------------------------------ profiles
def prof(*pts, n=6):
    """Smooth a lathe or moulding profile through control points."""
    return [tuple(p) for p in geo.spline(pts, n)]


def ogee(d, h, n=8):
    """S-curved moulding from (0,0) out to (d,h)."""
    t = np.linspace(0, 1, n + 1); s = t * t * (3 - 2 * t); return [(d * v, h * u) for u, v in zip(t, s)]


LEGS = {
    'turned': [(0.55, 0), (0.7, 0.02), (0.6, 0.06), (0.75, 0.1), (0.6, 0.14), (0.7, 0.5), (1.0, 0.72), (0.7, 0.78), (0.95, 0.82), (0.7, 0.86), (0.9, 0.9), (1.0, 1.0)],
    'taper': [(0.55, 0), (0.6, 0.01), (1.0, 1.0)],
    'bun': [(0.6, 0), (1.0, 0.3), (1.05, 0.55), (0.8, 0.85), (0.8, 1)],
    'spindle': [(0.6, 0), (0.8, 0.05), (0.5, 0.2), (1.0, 0.45), (0.5, 0.7), (0.8, 0.9), (0.7, 1)],
    'baluster': [(1, 0), (1, 0.08), (0.7, 0.12), (1.0, 0.3), (0.8, 0.45), (0.4, 0.75), (0.6, 0.85), (0.45, 0.9), (0.9, 0.94), (0.9, 1)],
}


def leg(g, m, x, z, h, r=0.03, kind='turned', y=0.0, n=14, block=0.0):
    """A leg standing at (x, z). `block` leaves that top fraction square."""
    hh = h * (1 - block)
    if kind == 'square':
        g.add(m, geo.loft([np.c_[geo.rrect(r * 1.3, r * 1.3, r * 0.15, 1)[:, 0], np.zeros(8), -geo.rrect(r * 1.3, r * 1.3, r * 0.15, 1)[:, 1]],
                           np.c_[geo.rrect(r * 2, r * 2, r * 0.15, 1)[:, 0], np.full(8, h), -geo.rrect(r * 2, r * 2, r * 0.15, 1)[:, 1]]]), T(x, y, z)); return
    p = LEGS[kind] if isinstance(kind, str) else kind
    pts = geo.spline([(a * r, b * hh) for a, b in p], 3) if kind != 'taper' else A([(a * r, b * hh) for a, b in p])
    g.lathe(m, x, y, z, [(0, 0)] + [tuple(q) for q in pts] + [(0, hh)], n, angle=60)
    if block: g.cb(m, x, y + hh, z, r * 2.1, h - hh, r * 2.1, bev=r * 0.1)


def legs4(g, m, w, d, h, r=0.03, inset=0.05, **k):
    for sx in (-1, 1):
        for sz in (-1, 1): leg(g, m, sx * (w / 2 - inset), sz * (d / 2 - inset), h, r, **k)


def vessel(g, m, x, y, z, pts, n=28, wall=0.004, lip=True, k=4):
    """Hollow turned vessel from an outer profile [(r, y)] running bottom to top."""
    o = geo.spline(pts, k); o[:, 0] = np.maximum(o[:, 0], 0.001)
    inner = o[::-1].copy(); inner[:, 0] = np.maximum(inner[:, 0] - wall, 0.001); inner = inner[inner[:, 1] > wall * 2]
    top = o[-1]; rim = [(top[0] - wall * 0.5, top[1] + wall * 0.4)] if lip else []
    g.lathe(m, x, y, z, [(0, 0)] + [tuple(p) for p in o] + rim + [tuple(p) for p in inner] + [(0, max(wall * 2, inner[-1][1]))], n, angle=70)


def solid(g, m, x, y, z, pts, n=24, k=4, axis='y'):
    """Closed turned solid through [(r, y)]."""
    o = geo.spline(pts, k) if k else A(pts); o[:, 0] = np.maximum(o[:, 0], 0)
    g.lathe(m, x, y, z, [(0, o[0][1])] + [tuple(p) for p in o] + [(0, o[-1][1])], n, axis=axis, angle=60)


# ------------------------------------------------------------------ joinery
def slabtop(g, m, w, d, t, y, edge=0.01, r=0.01, x=0, z=0):
    """Table top with a rounded edge, underside at y."""
    g.add(m, geo.extrude(geo.rrect(w, d, max(r, 0.002), 3), t, bev=min(edge, t * 0.45), seg=3), T(x, y, z) @ Rx(-PI / 2))


def moulding(g, m, w, d, y, profile, x=0, z=0, back=True):
    """Run profile [(out, up)] around a w x d rectangle. back=False leaves out the side against a wall."""
    p = [(w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2), (-w / 2, -d / 2)]
    path = [(x + a, y, z + b) for a, b in p]
    g.add(m, geo.sweep(profile, path, closed=False, loop=back, fixed_up=True, caps=False))


FRAME = [(0, 0), (0, 0.5), (0.15, 0.8), (0.35, 1.0), (0.55, 0.8), (0.7, 0.55), (0.85, 0.6), (1.0, 0.35), (1.0, 0)]
FRAME_FLAT = [(0, 0), (0, 0.9), (0.1, 1), (0.9, 1), (1, 0.9), (1, 0)]


def frame(g, m, cx, cy, w, h, t=0.05, d=0.03, z=0.0, profile=FRAME):
    """Mitred picture frame around an inner w x h opening, in xy facing +z."""
    pr = [(t - a * t, b * d) for a, b in profile]   # travels inward so that faces look toward +z
    hw, hh = w / 2, h / 2
    # sweep in a frame where 'up' is +z
    path = [(cx - hw, cy - hh, z), (cx + hw, cy - hh, z), (cx + hw, cy + hh, z), (cx - hw, cy + hh, z)]
    g.add(m, geo.sweep(pr, path[::-1], closed=False, loop=True, fixed_up=True, up=(0, 0, 1), caps=False))


def raised_panel(g, m, x0, y0, x1, y1, z=0.0, rail=0.06, d=0.02, field=0.012):
    """Frame-and-panel door front."""
    w, h = x1 - x0, y1 - y0; rail = min(rail, w / 4, h / 4)
    g.box(m, x0, y0, z, x0 + rail, y1, z + d, bev=0.003); g.box(m, x1 - rail, y0, z, x1, y1, z + d, bev=0.003)
    g.box(m, x0 + rail, y0, z, x1 - rail, y0 + rail, z + d, bev=0.003); g.box(m, x0 + rail, y1 - rail, z, x1 - rail, y1, z + d, bev=0.003)
    iw, ih = w - 2 * rail, h - 2 * rail; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    g.box(m, cx - iw / 2, cy - ih / 2, z, cx + iw / 2, cy + ih / 2, z + d * 0.4, bev=0)
    b = min(0.04, iw / 4, ih / 4)
    g.add(m, geo._wall(geo.rrect(iw, ih), [(0, d * 0.4), (b * 0.3, d * 0.4), (b, d * 0.4 + field)], True, 30), T(cx, cy, z))
    g.add(m, geo.cap(geo.rrect(iw - 2 * b, ih - 2 * b), d * 0.4 + field), T(cx, cy, z))


def knob(g, m, x, y, z, r=0.015):
    g.lathe(m, x, y, z, [(r * 0.9, 0), (r * 0.9, r * 0.15), (r * 0.4, r * 0.3), (r * 0.4, r * 0.8), (r, r * 1.2), (r * 0.9, r * 1.6), (0, r * 1.8)], 14, axis='z')


def pull(g, m, x, y, z, w=0.12, out=0.03, r=0.006, vertical=False):
    """Bar handle."""
    with g.at(x, y, z, roll=PI / 2 if vertical else 0):
        g.pipe(m, [(-w / 2, 0, 0), (-w / 2, 0, out), (w / 2, 0, out), (w / 2, 0, 0)], r, bend=out * 0.6, n=8)
        for s in (-1, 1): g.cyl(m, s * w / 2, 0, 0, r * 1.8, r * 0.6, 10, axis='z')


def bail(g, m, x, y, z, w=0.1):
    """Swinging brass bail handle on two rosettes."""
    for s in (-1, 1): g.lathe(m, x + s * w / 2, y, z, [(0.016, 0), (0.016, 0.003), (0.007, 0.006), (0.006, 0.014), (0, 0.016)], 12, axis='z')
    pts = [(-w / 2, 0), (-w * 0.56, -0.02), (-w * 0.4, -0.038), (0, -0.042), (w * 0.4, -0.038), (w * 0.56, -0.02), (w / 2, 0)]
    g.tube(m, geo.spline([(x + a, y + b, z + 0.012 + 0.004 * (-b / 0.04)) for a, b in pts], 4), 0.004, 6)


def escutcheon(g, m, x, y, z, r=0.014):
    g.lathe(m, x, y, z, [(r, 0), (r, 0.002), (r * 0.8, 0.003), (0, 0.003)], 12, axis='z')
    g.box(M.flat('#151210'), x - 0.002, y - 0.008, z + 0.003, x + 0.002, y + 0.004, z + 0.0035, bev=0)


def moulded_top(g, m, w, d, t, y, r=0.02, x=0, z=0, back=True):
    """Table top with an ogee-moulded edge, underside at y."""
    e = min(t * 0.7, 0.025)
    g.add(m, geo.extrude(geo.rrect(w - 2 * e, d - 2 * e, max(r - e, 0.002), 3), t, bev=0), T(x, y, z) @ Rx(-PI / 2))
    pr = [(0, 0), (e * 0.3, 0), (e * 0.35, t * 0.2)] + [(e * 0.35 + a, t * 0.2 + b) for a, b in ogee(e * 0.65, t * 0.45, 5)[1:]] + [(e, t * 0.8), (e * 0.85, t * 0.95), (e * 0.6, t), (0, t)]
    moulding(g, m, w - 2 * e, d - 2 * e, y, pr, x, z, back)


def flutes(g, m, x0, x1, y0, y1, z, n=3, d=0.006):
    """Reeding on the face of a stile."""
    w = (x1 - x0) / n
    for i in range(n): g.add(m, geo.cyl(w * 0.45, y1 - y0, 8, caps=''), T(x0 + (i + 0.5) * w, y0, z) @ Sc(1, 1, d / (w * 0.45)))


def dentils(g, m, x0, x1, y, z, s=0.02, gap=0.012):
    n = max(1, int((x1 - x0) / (s + gap))); step = (x1 - x0) / n
    for i in range(n): g.box(m, x0 + i * step + gap / 2, y, z, x0 + (i + 1) * step - gap / 2, y + s * 1.2, z + s * 0.7, bev=0.002)


def drawer(g, m, x0, y0, x1, y1, z, d=0.02, handle=None, kind='bail'):
    """Cock-beaded drawer front with a handle."""
    g.box(m, x0, y0, z, x1, y1, z + d, bev=0.003)
    b = 0.008
    for a in ((x0 + 0.004, y0 + 0.004, x1 - 0.004, y0 + 0.004 + b), (x0 + 0.004, y1 - 0.004 - b, x1 - 0.004, y1 - 0.004), (x0 + 0.004, y0 + 0.012, x0 + 0.004 + b, y1 - 0.012), (x1 - 0.004 - b, y0 + 0.012, x1 - 0.004, y1 - 0.012)):
        g.box(m, *a[:2], z + d, *a[2:], z + d + 0.004, bev=0.002)
    if handle is None: return
    cx, cy, w = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0
    xs = [cx - w * 0.25, cx + w * 0.25] if w > 0.6 else [cx]
    for hx in xs:
        if kind == 'bail': bail(g, handle, hx, cy + 0.015, z + d)
        elif kind == 'pull': pull(g, handle, hx, cy, z + d, 0.1, 0.022, 0.005)
        else: knob(g, handle, hx, cy, z + d, 0.013)
    if w > 0.6 and kind == 'bail': escutcheon(g, handle, cx, cy, z + d)


def carcass(g, m, w, h, d, t=0.02, y=0.0, shelves=0, back=True, top=True):
    """Open box of boards standing on y, front at +z. Returns shelf heights."""
    g.box(m, -w / 2, y, -d / 2, -w / 2 + t, y + h, d / 2); g.box(m, w / 2 - t, y, -d / 2, w / 2, y + h, d / 2)
    g.box(m, -w / 2 + t, y, -d / 2, w / 2 - t, y + t, d / 2)
    if top: g.box(m, -w / 2 + t, y + h - t, -d / 2, w / 2 - t, y + h, d / 2)
    if back: g.box(m, -w / 2 + t, y + t, -d / 2, w / 2 - t, y + h - t, -d / 2 + t * 0.5, bev=0)
    ys = [y + t]
    for i in range(shelves):
        yy = y + (h - t) * (i + 1) / (shelves + 1); g.box(m, -w / 2 + t, yy, -d / 2 + t * 0.5, w / 2 - t, yy + t, d / 2 - 0.005); ys.append(yy + t)
    return ys


# ------------------------------------------------------------------ soft things
def soft(w, h, d, r=0.05, puff=0.15, sag=0.0, wrinkle=0.004, seed=0, n=10, pinch=0.0):
    """Upholstered cushion centred on the origin."""
    m = geo.rbox(w, h, d, min(r, min(w, h, d) * 0.48), 3, sub=max(w, h, d) / n).copy()
    P = m.P; u, v, s = P[:, 0] / (w / 2), P[:, 1] / (h / 2), P[:, 2] / (d / 2)
    f = np.clip((1 - u ** 2) * (1 - s ** 2), 0, 1)
    P[:, 1] += np.sign(v) * puff * h * f * np.abs(v)
    if sag: P[:, 1] -= sag * f * np.clip(v, 0, 1)
    if pinch: P[:, 0] *= 1 - pinch * (1 - s ** 2); P[:, 2] *= 1 - pinch * (1 - u ** 2)
    if wrinkle:
        q = P * [9, 14, 9] + seed * 3.1; e = (1 - f) * 0.8 + 0.2
        P += m.N * ((geo.fbm(q, 3, seed) - 0.5) * 2 * wrinkle * e)[:, None]
    return geo.resmooth(m)


def piping(g, m, w, d, y, r=0.05, t=0.005):
    p = geo.rrect(w, d, r, 4); g.add(m, geo.tube(np.c_[p[:, 0], np.full(len(p), y), p[:, 1]], t, 5, loop=True))


# ------------------------------------------------------------------ small goods
def _spine_mat(old=False): return M.image('art:spines_old' if old else 'art:spines', 0.65, wear=0.1, dirt=0.2)


def book(g, w, h, t, i=0, cover=None, old=False, x=0, y=0, z=0):
    """Upright book: thickness t along x, height h, depth w along z, spine facing +z, standing on y."""
    from .art import spine_colors, NSPINES
    i %= NSPINES
    if cover is None:
        c = spine_colors(2 if old else 1, old)[i]; cover = M.leather(c, 0.55, con=0.6) if old else M.cloth(c, 0.75, con=0.5, wear=0.4)
    sm = _spine_mat(old); b = min(0.003, t * 0.12); o = 0.003
    with g.at(x, y, z):
        g.box(cover, -t / 2, 0, -w / 2, -t / 2 + b, h, w / 2, bev=0); g.box(cover, t / 2 - b, 0, -w / 2, t / 2, h, w / 2, bev=0)
        pg = geo.rbox(t - 2 * b, h - 2 * o, w - o - b, 0).copy(); pg.UV = np.c_[(pg.P[:, 0] / max(t, 1e-3) + 0.5) * 0.15 + (i % 7) * 0.1, 0.03 + (pg.P[:, 1] / h + pg.P[:, 2] / w + 1) * 0.09]
        g.add(sm, pg, T(0, h / 2, o / 2 - b / 2))
        # rounded spine
        k = 5; a = np.linspace(-1, 1, k); bulge = min(t * 0.16, 0.006)
        P = np.array([[(s * t / 2, yy, w / 2 - b + bulge * (1 - s * s) + b) for s in a] for yy in (0, h)])
        u0 = i / NSPINES; UV = np.array([[(u0 + ((s + 1) / 2 * 0.94 + 0.03) / NSPINES, 0.25 + yy / h * 0.75) for s in a] for yy in (0, h)])
        g.add(sm, geo.grid(P, UV))


def book_flat(g, w, h, t, i=0, cover=None, old=False, x=0, y=0, z=0, yaw=0.0):
    with g.at(x, y + t / 2, z, yaw):
        with g.at(-h / 2, 0, 0, roll=-PI / 2): book(g, w, h, t, i, cover, old)


def book_row(g, length, R, hmax=0.28, depth=0.2, old=False, fill=0.9, x0=None, lean=None):
    """A run of upright books along x, spines toward +z, centred on the origin. Books come in matched sets and
    loose groups of similar height, as on a real shelf."""
    x = -length / 2 if x0 is None else x0; end = x + length; prev = 0.0
    if lean is None: lean = R.random() < 0.35
    order = list(range(32)); R.shuffle(order); n = 0; grp = 0
    while x < end - 0.016:
        if grp <= 0:
            matched = R.random() < 0.3; grp = R.randint(3, 7) if matched else R.randint(2, 5)
            gh = hmax * R.uniform(0.76, 0.98); gt = R.uniform(0.024, 0.045); gi = order[n % 32]; n += 1; gz = R.uniform(0, 0.012)
        grp -= 1
        if matched: t, h, i, dz = gt, gh, gi, gz
        else:
            t = float(np.clip(R.gauss(0.033, 0.01), 0.017, 0.06)); h = min(hmax, gh * R.uniform(0.93, 1.06)); i = order[n % 32]; n += 1; dz = gz + R.uniform(0, 0.008)
        w = min(depth, h * (0.68 if matched else R.uniform(0.64, 0.74)))
        if x + t > end:
            t = end - x
            if t < 0.016: break
        z = (depth - w) / 2 - dz
        if lean and prev and 0.08 < end - x < 0.14:
            # the last book leans back against its neighbour
            a = R.uniform(0.2, 0.3); h = min(h, prev * 1.05); run = math.sin(a) * h * 0.9 + t
            if x + run <= end + 0.02:
                with g.at(x + run - t * 0.5, math.sin(a) * t / 2, z, roll=a): book(g, w, h, t, i, None, old)
            break
        book(g, w, h, t, i, None, old, x + t / 2, 0, z); x += t + R.uniform(0, 0.001); prev = h


def candle(g, x, y, z, h=0.15, r=0.012, lit=True, light=0.0, wax=None, fx=True, R=None):
    R = R or g.rng; wax = wax or M.wax()
    g.lathe(wax, x, y, z, [(r, 0), (r, h * 0.9), (r * 0.97, h), (r * 0.8, h + r * 0.1), (r * 0.5, h - r * 0.3), (0, h - r * 0.4)], 12 if r < 0.02 else 18, angle=70)
    for _ in range(R.randint(1, 4)):
        a = R.uniform(0, TAU); L = h * R.uniform(0.15, 0.6); c, s = math.sin(a) * r, math.cos(a) * r
        g.tube(wax, [(x + c, y + h, z + s), (x + c * 1.05, y + h - L * 0.5, z + s * 1.05), (x + c * 1.08, y + h - L, z + s * 1.08)], [r * 0.12, r * 0.16, r * 0.22], 5)
    g.rod(M.flat('#151210'), (x, y + h - r * 0.4, z), (x, y + h + 0.008, z), 0.0012, 4)
    if lit:
        fy = y + h + 0.006
        flame(g, x, fy, z, 0.03 if r < 0.03 else 0.04)
        if fx: g.fx('candle', (x, fy, z), scale=1.0)
        if light: g.light('point', (x, fy + 0.04, z), 1900, light, radius=0.02, flicker='candle', range=6)


def flame(g, x, y, z, h=0.03, fire=False, e=None):
    """Stand-in flame on crossed cards, hidden at runtime when fx draws a real one."""
    m = M.image('art:fire' if fire else 'art:flame', e=e or (9.0 if fire else 8.0), mode='flame', cast=False)
    w = h * (1.0 if fire else 0.5)
    for i in range(3 if fire else 2): g.panel(m, x, y + h / 2, z, w, h, i * PI / (3 if fire else 2) + 0.3)


def sheet(g, m, w, d, x=0, y=0, z=0, yaw=0.0, curl=0.004, n=6, seed=0):
    """A sheet of paper lying flat, slightly curled."""
    u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, n + 1))
    R = random.Random(seed); k = R.uniform(0.3, 1)
    yy = curl * ((np.abs(u - 0.5) * 2) ** 3 * k + (np.abs(v - 0.5) * 2) ** 4 * (1.3 - k)) + 0.0008
    P = np.stack([(u - 0.5) * w, yy, (0.5 - v) * d], -1)
    g.add(m, geo.grid(P, np.stack([u, v], -1)), xf(x, y, z, yaw))


# ------------------------------------------------------------------ hard surface
def bolt(g, m, x, y, z, r=0.008, detail=True, axis='z'):
    mesh = geo.lathe([(r * 1.5, 0), (r * 1.5, r * 0.2), (r, r * 0.25), (r, r * 0.8), (r * 0.8, r), (0, r)], 6, angle=20)
    (g.detail if detail else g.add)(m, mesh, g._ax(x, y, z, axis))


def bolts(g, m, x0, y0, x1, y1, z=0.0, r=0.008, inset=0.02, step=None, detail=True):
    x0, y0, x1, y1 = x0 + inset, y0 + inset, x1 - inset, y1 - inset
    nx = max(1, round((x1 - x0) / step)) if step else 1; ny = max(1, round((y1 - y0) / step)) if step else 1
    for i in range(nx + 1):
        for j in range(ny + 1):
            if 0 < i < nx and 0 < j < ny: continue
            bolt(g, m, x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, z, r, detail)


def plate(g, m, cx, cy, w, h, d=0.02, z=0.0, c=0.0, r=0.0, bev=0.004, seg=1):
    """Panel in xy with chamfered (c) or rounded (r) corners."""
    p = geo.chamfer_rect(w, h, c) if c else geo.rrect(w, h, r, 4)
    g.add(m, geo.extrude(p, d, bev=min(bev, d * 0.45), seg=seg, caps='t'), T(cx, cy, z))


def bezel(g, m, cx, cy, w, h, t=0.03, d=0.02, z=0.0, c=0.0, r=0.0, bev=0.004):
    """Raised rim around a w x h opening."""
    f = (lambda W, H, k: geo.chamfer_rect(W, H, max(c - k, 0.002))) if c else (lambda W, H, k: geo.rrect(W, H, max(r - k, 0.0) if r else 0, 4))
    g.add(m, geo.extrude(f(w + 2 * t, h + 2 * t, 0), d, bev=min(bev, d * 0.45, t * 0.4), holes=[f(w, h, t * 0.4)], caps='t'), T(cx, cy, z))


def hull(g, m, w, h, d, c=0.03, bev=0.008, x=0, y=0, z=0, seg=2):
    """Chamfered hard-surface body standing on y."""
    g.add(m, geo.extrude(geo.chamfer_rect(w, h, c, 0, h / 2), d, bev=bev, seg=seg, z0=-d / 2), T(x, y, z))


def prism(g, m, side, w, bev=0.006, x=0, seg=1):
    """Extrude a side profile [(z, y)] across width w along x."""
    p = [(-a, b) for a, b in side]
    g.add(m, geo.extrude(p, w, bev=bev, seg=seg, z0=-w / 2), T(x, 0, 0) @ Ry(PI / 2))


def louvres(g, m, cx, cy, w, h, n=8, z=0.0, d=0.02, back=None):
    g.box(back or M.flat('#0c0c0d', 0.8), cx - w / 2, cy - h / 2, z - 0.002, cx + w / 2, cy + h / 2, z + 0.002, bev=0)
    s = h / n
    for i in range(n):
        with g.at(cx, cy - h / 2 + (i + 0.5) * s, z + d / 2, pitch=0.6): g.cc(m, 0, 0, 0, w, s * 1.15, 0.004, bev=0)


def ribs(g, m, x0, x1, y0, y1, n, w=0.02, d=0.015, z=0.0, vertical=True):
    for i in range(n):
        t = (i + 0.5) / n
        if vertical: x = x0 + (x1 - x0) * t; g.box(m, x - w / 2, y0, z, x + w / 2, y1, z + d, bev=min(w, d) * 0.3)
        else: y = y0 + (y1 - y0) * t; g.box(m, x0, y - w / 2, z, x1, y + w / 2, z + d, bev=min(w, d) * 0.3)


def seam(g, a, b, w=0.004, m=None):
    """A dark groove line baked into the surface between two points on it."""
    a, b = A(a), A(b); L = np.linalg.norm(b - a)
    g.detail(m or M.flat('#101010', 0.8), geo.rbox(w, w, L), geo.align(a, b) @ T(0, 0, L / 2))


def greebles(g, mats, x0, y0, x1, y1, z=0.0, n=10, dmax=0.04, seed=0, detail=False):
    """Scatter small mechanical blocks over a rectangle without overlap."""
    R = random.Random(seed); cells = [(x0, y0, x1, y1)]
    while len(cells) < n:
        cells.sort(key=lambda c: -(c[2] - c[0]) * (c[3] - c[1])); a, b, c, d = cells.pop(0); t = R.uniform(0.35, 0.65)
        if c - a > d - b: k = a + (c - a) * t; cells += [(a, b, k, d), (k, b, c, d)]
        else: k = b + (d - b) * t; cells += [(a, b, c, k), (a, k, c, d)]
    for a, b, c, d in cells:
        if R.random() < 0.2: continue
        gp = min(c - a, d - b) * 0.08; dd = dmax * R.uniform(0.3, 1); m = R.choice(mats)
        w, h = c - a - 2 * gp, d - b - 2 * gp; cx, cy = (a + c) / 2, (b + d) / 2
        if min(w, h) < 0.01: continue
        mesh = geo.cyl(min(w, h) / 2, dd, 12, bev=dd * 0.2).xf(T(cx, cy, z) @ Rx(PI / 2)) if R.random() < 0.25 else geo.cbox(w, h, dd, min(0.004, dd * 0.3, w * 0.2, h * 0.2)).move(cx, cy, z + dd / 2)
        (g.detail if detail else g.add)(m, mesh)


def hose(g, m, pts, r=0.02, ribbed=True, n=8):
    p = geo.spline(pts, 10 if ribbed else 6)
    if ribbed:
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; k = max(8, int(L[-1] / (r * 0.7)))
        s = np.linspace(0, L[-1], k); p = np.stack([np.interp(s, L, p[:, i]) for i in range(3)], 1)
        g.add(m, geo.tube(p, r * (1 + 0.12 * (np.arange(k) % 2)), n))
    else: g.add(m, geo.tube(p, r, n))


def flange(g, m, p, axis='y', r=0.05, t=0.02):
    with g.at(m=g._ax(*p, axis)): g.cyl(m, 0, -t / 2, 0, r, t, 16, bev=t * 0.2)


def lamp_strip(g, c, a, b, w=0.02, e=6.0, light=0.0, d=None, housing=None):
    a, b = A(a), A(b)
    g.beam(M.glow(c, e), a, b, w, w * 0.6, bev=0)
    if light: g.light('tube', a, c, light, to=b, radius=w, **({'dir': d} if d is not None else {}))


def screen(g, name, cx, cy, w, h, z=0.0, e=1.6, body=None, t=0.02, d=0.03):
    body = body or M.plastic('#1e2022', 0.4)
    g.box(body, cx - w / 2 - t, cy - h / 2 - t, z, cx + w / 2 + t, cy + h / 2 + t, z + d, bev=0.005)
    g.panel(M.screen('art:' + name, e), cx, cy, z + d + 0.001, w, h)


def gauge(g, m, x, y, z, r=0.04):
    g.lathe(m, x, y, z, [(r * 1.1, 0), (r * 1.1, r * 0.5), (r, r * 0.55), (r, r * 0.4)], 20, axis='z')
    d = geo.disc(r, 20).xf(Rx(PI / 2)); d.UV = d.P[:, :2] / (2 * r) + 0.5
    g.add(M.image('art:dial', 0.2), d, T(x, y, z + r * 0.42))


def array(n, a, b):
    """n positions evenly spread over [a, b], centred in their cells."""
    return [a + (b - a) * (i + 0.5) / n for i in range(n)]


def ring(n, r, a0=0.0):
    """(x, z, yaw) around a circle, facing outward."""
    return [(math.sin(a0 + i * TAU / n) * r, math.cos(a0 + i * TAU / n) * r, a0 + i * TAU / n) for i in range(n)]
