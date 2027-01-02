"""Architectural elements. Wall-mounted ones work in wall space: x along the wall, y up, +z out of the face."""
import math, random, functools
import numpy as np
from . import geo, mat as Mt
from .geo import A, PI, TAU, norm, xf, T, Rx, Ry, Rz, Sc, join, Mesh, quad

# ------------------------------------------------------------------ moulding profiles (out, up), bottom to top
def _curve(pts, n=4): return [tuple(p) for p in geo.spline(pts, n)]

PROF = {
    'flat': [(0.012, 0), (0.012, 0.09), (0.006, 0.1), (0, 0.1)],
    'skirt': [(0.018, 0), (0.018, 0.11), (0.014, 0.118), (0.014, 0.125), (0.008, 0.135), (0.006, 0.15), (0, 0.155)],
    'skirt2': [(0.028, 0), (0.028, 0.03), (0.024, 0.035), (0.024, 0.17), (0.02, 0.178), (0.022, 0.19), (0.016, 0.2), (0.01, 0.215), (0.008, 0.23), (0, 0.235)],
    'rail': [(0, -0.045), (0.012, -0.04), (0.016, -0.025), (0.03, -0.012), (0.038, 0.0), (0.036, 0.015), (0.028, 0.025), (0.03, 0.035), (0, 0.04)],
    'crown': [(0, -0.14), (0.015, -0.135), (0.018, -0.115), (0.03, -0.105), *_curve([(0.035, -0.1), (0.05, -0.07), (0.09, -0.045), (0.11, -0.03)], 3), (0.125, -0.028), (0.13, 0)],
    'crown2': [(0, -0.3), (0.02, -0.295), (0.025, -0.27), (0.04, -0.265), (0.045, -0.24), (0.06, -0.235), *_curve([(0.065, -0.23), (0.08, -0.17), (0.13, -0.12), (0.17, -0.1)], 3),
               (0.2, -0.095), (0.2, -0.07), (0.215, -0.065), *_curve([(0.22, -0.06), (0.235, -0.03), (0.26, -0.02)], 3), (0.27, -0.015), (0.27, 0)],
    'cove': [(0, -0.2), *[(0.2 - 0.2 * math.cos(a), -0.2 + 0.2 * math.sin(a)) for a in np.linspace(0.1, PI / 2, 8)]],
    'plinth': [(0.12, 0), (0.12, 0.35), (0.1, 0.37), (0.1, 0.4), (0.07, 0.42), (0.075, 0.45), (0.06, 0.48), (0.03, 0.5), (0.02, 0.55), (0, 0.56)],
    'string': [(0, -0.16), (0.04, -0.15), (0.06, -0.12), (0.1, -0.1), (0.13, -0.06), (0.14, -0.02), (0.13, 0.0), (0.1, 0.01), (0, 0.06)],
    'cornice': [(0, -0.5), (0.05, -0.49), (0.06, -0.42), (0.1, -0.4), *_curve([(0.11, -0.39), (0.14, -0.3), (0.22, -0.25)], 3), (0.4, -0.24), (0.4, -0.14), (0.43, -0.13),
                *_curve([(0.44, -0.12), (0.47, -0.05), (0.52, -0.03)], 3), (0.53, 0), (0, 0.02)],
    'entablature': [(0, -1.0), (0.06, -1.0), (0.06, -0.88), (0.08, -0.87), (0.08, -0.74), (0.11, -0.72), (0.11, -0.69), (0.07, -0.68), (0.07, -0.45), (0.1, -0.43), (0.14, -0.36),
                    (0.16, -0.3), (0.38, -0.28), (0.38, -0.16), (0.41, -0.15), *_curve([(0.42, -0.14), (0.45, -0.06), (0.5, -0.03)], 3), (0.51, 0)],
    'cavetto': [(0, -0.6), (0.06, -0.58), (0.08, -0.54), (0.06, -0.5), *[(0.05 + 0.4 * (1 - math.cos(a)), -0.48 + 0.4 * math.sin(a)) for a in np.linspace(0, PI / 2, 8)], (0.46, 0), (0, 0)],
    'kick': [(0.06, 0), (0.06, 0.12), (0.02, 0.18), (0, 0.18)],
    'glowline': [(0.01, 0), (0.01, 0.08), (0, 0.08)],
    'ledge': [(0, -0.08), (0.06, -0.06), (0.1, -0.02), (0.1, 0.03), (0, 0.05)],
}
# casings run from the outer edge (0) inward (1), as (across, depth) fractions
CASING = {
    'classic': [(0, 0), (0, 0.7), (0.06, 1.0), (0.16, 1.0), (0.22, 0.75), (0.35, 0.6), (0.6, 0.55), (0.7, 0.45), (0.85, 0.45), (0.92, 0.6), (1, 0.5), (1, 0)],
    'plain': [(0, 0), (0, 0.8), (0.1, 1), (0.9, 1), (1, 0.8), (1, 0)],
    'gothic': [(0, 0), (0.05, 0.5), (0.15, 0.9), (0.28, 1.0), (0.4, 0.8), (0.45, 0.4), (0.55, 0.35), (0.62, 0.7), (0.75, 0.8), (0.88, 0.6), (0.92, 0.3), (1, 0.2), (1, 0)],
    'chamfer': [(0, 0), (0, 0.5), (0.3, 1), (0.8, 1), (1, 0.6), (1, 0)],
}


def moulding(g, m, prof, x0, x1, y=0.0, z=0.0, k=1.0, caps=True):
    """Run a moulding along the current wall from x0 to x1."""
    if x1 - x0 < 0.01: return
    P = [(a * k, b * k) for a, b in (PROF[prof] if isinstance(prof, str) else prof)]
    g.add(m, geo.sweep(P, [(x1, y, z), (x0, y, z)], closed=False, fixed_up=True, caps=False))
    if caps:
        for x, s in ((x0, -1), (x1, 1)):
            c = geo.cap([(a, b) for a, b in P] + ([(0, P[0][1])] if P[0][0] > 0 else []))
            # cap in (out, up) -> wall (z, y)
            M = np.eye(4); M[:3, 0] = (0, 0, 1); M[:3, 1] = (0, 1, 0); M[:3, 2] = (-1, 0, 0); M[:3, 3] = (x, y, z)
            g.add(m, c if s < 0 else c.flip(), M)


def run(g, m, prof, path, y=0.0, k=1.0, loop=False):
    """Moulding along a floor path [(x, z)]; it stands out to the left of travel (seen from above, x right, z down)."""
    P = [(a * k, b * k) for a, b in (PROF[prof] if isinstance(prof, str) else prof)]
    g.add(m, geo.sweep(P, [(q[0], y, q[1]) for q in path], closed=False, loop=loop, fixed_up=True, caps=False))


# ------------------------------------------------------------------ opening outlines
def head(kind, w, n=12, rise=None):
    """Top of an opening from the right springing (w/2, 0) to the left (-w/2, 0)."""
    h = w / 2
    if kind == 'round': return geo.arc(h, 0, PI, n * 2)
    if kind == 'segment':
        r = rise or w * 0.18; R = (h * h + r * r) / (2 * r); a = math.asin(h / R); return geo.arc(R, PI / 2 - a, PI / 2 + a, n, 0, r - R)
    if kind == 'pointed':
        r = rise or w * 0.85; R = (h * h + r * r) / w   # two-centred arch
        a = math.acos((R - h) / R); right = geo.arc(R, 0, a, n, h - R, 0); left = right[::-1][1:] * [-1, 1]
        return np.vstack([right, left])
    if kind == 'chamfer':
        c = rise or min(w * 0.2, 0.4); return A([(h, 0), (h - c, c), (-h + c, c), (-h, 0)])
    if kind == 'rounded':
        c = rise or min(w * 0.25, 0.5); return np.vstack([geo.arc(c, 0, PI / 2, 6, h - c, 0), geo.arc(c, PI / 2, PI, 6, -h + c, 0)])
    if kind == 'tudor':
        r = rise or w * 0.3; R1 = w * 0.2; a1 = geo.arc(R1, 0, PI / 3, 5, h - R1, 0); right = np.vstack([a1, [(0, r)]]); return np.vstack([right, right[::-1][1:] * [-1, 1]])
    return A([(h, 0), (-h, 0)])


def outline(kind, w, h, cx=0.0, y0=0.0, n=12, rise=None, bottom=None):
    """Counter-clockwise outline of an opening whose total height is h."""
    hd = head(kind, w, n, rise); top = hd[:, 1].max()
    if top > 0 and top > h * 0.9: hd = hd * [1, h * 0.9 / top]; top = h * 0.9
    spring = h - top
    if bottom and kind in ('chamfer', 'rounded'):
        c = bottom
        lo = A([(-w / 2 + c, 0), (w / 2 - c, 0), (w / 2, c)]) if kind == 'chamfer' else np.vstack([geo.arc(c, PI, 1.5 * PI, 5, -w / 2 + c, c), geo.arc(c, 1.5 * PI, TAU, 5, w / 2 - c, c)])
        tail = A([(-w / 2, c)]) if kind == 'chamfer' else np.zeros((0, 2))
        P = np.vstack([lo, hd + [0, spring], tail])
    else: P = np.vstack([[(-w / 2, 0), (w / 2, 0)], hd + [0, spring]])
    return P + [cx, y0]


def springline(kind, w, h, rise=None): return h - min(head(kind, w, 12, rise)[:, 1].max(), h * 0.9)


def surround(g, m, path, t, d, z=0.0, kind='classic', closed=False):
    """Moulded surround outside a counter-clockwise outline."""
    pr = [(t * (1 - a), b * d) for a, b in CASING.get(kind, CASING['classic'])] if isinstance(kind, str) else kind
    P = np.c_[A(path), np.full(len(path), z)][::-1]
    g.add(m, geo.sweep(pr, P, closed=False, loop=closed, fixed_up=True, up=(0, 0, 1), caps=False))


def open_path(P, y0):
    """Outline without its bottom edge, starting bottom right."""
    P = A(P); k = [i for i in range(len(P)) if P[i][1] <= y0 + 1e-6]
    r = max(k, key=lambda i: P[i][0]); return np.roll(P, -r, 0)


def reveal(g, m, P, z0, z1, splay=0.0, skip_bottom=False):
    """Inner faces of an opening through a wall, from z0 (front) back to z1."""
    P = geo.ccw(P); Q = geo.offset2(P, -splay) if splay else P
    ms = []
    n = len(P); acc = 0.0
    for i in range(n):
        a, b, c, d = P[i], P[(i + 1) % n], Q[(i + 1) % n], Q[i]
        L = np.linalg.norm(b - a)
        if L < 1e-6: continue
        if skip_bottom and abs(a[1] - P[:, 1].min()) < 1e-6 and abs(b[1] - a[1]) < 1e-6: acc += L; continue
        V = np.array([[a[0], a[1], z0], [b[0], b[1], z0], [c[0], c[1], z1], [d[0], d[1], z1]])
        nn = norm(np.cross(V[1] - V[0], V[3] - V[0]))
        # ccw outline seen from +z: inward face has winding a, b, c
        ms.append(Mesh(V, np.tile(nn, (4, 1)), [(acc, z0), (acc + L, z0), (acc + L, z1), (acc, z1)], [(0, 1, 2), (0, 2, 3)])); acc += L
    if ms: g.add(m, join(ms))


def face(g, m, x0, x1, y0, y1, holes=(), z=0.0, back=False, off=0.0, top=None):
    """Wall face with polygonal holes. Rectangular holes give clean quads."""
    from shapely.geometry import Polygon, box
    from shapely.ops import unary_union
    outer = Polygon(top).buffer(0) if top is not None else box(x0, y0, x1, y1)
    H = [Polygon(h).buffer(0) for h in holes]
    shape = outer.difference(unary_union(H)) if H else outer
    ms = []
    rect = top is None and all(len(h) == 4 for h in holes)
    if rect:
        bs = [h.bounds for h in H]
        xs = sorted({x0, x1, *[min(x1, max(x0, v)) for b in bs for v in (b[0], b[2])]}); ys = sorted({y0, y1, *[min(y1, max(y0, v)) for b in bs for v in (b[1], b[3])]})
        for j in range(len(ys) - 1):
            st = None
            for i in range(len(xs)):
                on = i < len(xs) - 1 and not any(b[0] < (xs[i] + xs[i + 1]) / 2 < b[2] and b[1] < (ys[j] + ys[j + 1]) / 2 < b[3] for b in bs)
                if on and st is None: st = xs[i]
                if not on and st is not None: ms.append(quad((st, ys[j], z), (xs[i] - st, 0, 0), (0, ys[j + 1] - ys[j], 0))); st = None
    else:
        for p in getattr(shape, 'geoms', [shape]):
            if p.is_empty or p.area < 1e-6: continue
            p = p.simplify(1e-4)
            ms.append(geo.cap(np.array(p.exterior.coords)[:-1], z, [np.array(i.coords)[:-1] for i in p.interiors]))
    if not ms: return
    g_ = join(ms); g_ = g_.copy(); g_.UV = np.c_[g_.P[:, 0] + off, g_.P[:, 1]]
    if back: g_ = g_.flip(); g_.UV[:, 0] *= -1
    g.add(m, g_, lit='lightmap')


def spans(x0, x1, cuts):
    """[x0, x1] minus the (a, b) intervals."""
    out, c = [], x0
    for a, b in sorted(cuts):
        if a > c + 1e-3: out.append((c, min(a, x1)))
        c = max(c, b)
    if c < x1 - 1e-3: out.append((c, x1))
    return [s for s in out if s[1] - s[0] > 1e-3]


# ------------------------------------------------------------------ windows and doors
def glazing(g, frame, glass, x0, y0, x1, y1, z, cols=2, rows=2, t=0.05, d=0.05, bar=0.022):
    """A framed sash with glazing bars."""
    for a, b, c, e in ((x0, y0, x0 + t, y1), (x1 - t, y0, x1, y1), (x0 + t, y0, x1 - t, y0 + t * 1.3), (x0 + t, y1 - t, x1 - t, y1)):
        g.box(frame, a, b, z - d / 2, c, e, z + d / 2, bev=0.006)
    ix0, ix1, iy0, iy1 = x0 + t, x1 - t, y0 + t * 1.3, y1 - t
    for i in range(1, cols): x = ix0 + (ix1 - ix0) * i / cols; g.box(frame, x - bar / 2, iy0, z - d * 0.3, x + bar / 2, iy1, z + d * 0.3, bev=0.005)
    for j in range(1, rows): y = iy0 + (iy1 - iy0) * j / rows; g.box(frame, ix0, y - bar / 2, z - d * 0.28, ix1, y + bar / 2, z + d * 0.28, bev=0.005)
    if glass is not None: g.quad(glass, (ix0, iy0, z), (ix1 - ix0, 0, 0), (0, iy1 - iy0, 0))


def pane(g, m, P, z, aspect=None):
    """Fill an outline with one sheet, UVs fitted to its bounds (cropped to keep `aspect` when given)."""
    c = geo.cap(P, z); lo, hi = A(P).min(0), A(P).max(0); ext = np.maximum(hi - lo, 1e-6); uv = (c.P[:, :2] - lo) / ext
    if aspect:
        k = np.array([min(1, ext[0] / ext[1] / aspect), min(1, aspect * ext[1] / ext[0])]); uv = (uv - 0.5) * k + 0.5
    c.UV = uv; g.add(m, c)


def tracery_layout(w, h, lights=None, t=None):
    """Where the lights, lancet heads and roundel of a gothic window fall, relative to its bottom centre."""
    from shapely.geometry import Polygon
    lights = lights or max(2, round(w / 0.8)); t = t or max(0.06, w * 0.045)
    lw = (w - t * (lights - 1)) / lights; sp = springline('pointed', w, h)
    clip = Polygon(outline('pointed', w, h, 0, 0)).buffer(t * 0.3)
    rise = min(lw * 0.85, (h - sp) * 0.6); base = sp - rise * 0.25
    top = base + rise * 0.8; room_ = h - top
    R = min(w * (0.27 if lights == 2 else 0.22), room_ * 0.42); cy = top + R * 0.75
    while R > 0.12 and not clip.contains(Polygon(geo.circle(R, 16, 0, cy))): R *= 0.93; cy = top + R * 0.75
    n = int(base / 0.9)
    return dict(w=w, h=h, n=lights, t=t, lw=lw, rise=rise, base=base, xs=[-w / 2 + lw / 2 + i * (lw + t) for i in range(lights)],
                R=R if R > 0.12 else 0.0, cy=cy, bars=[j * base / (n + 1) for j in range(1, n + 1)])


@functools.lru_cache(64)
def _web(lw, rise, n):
    """Stone filling between a pointed head and the trefoil cut inside it, as polygons."""
    from shapely.geometry import Polygon, Point
    from shapely.ops import unary_union
    from shapely import affinity
    hd = head('pointed', lw, 10, rise); drop = rise * 0.12
    outer = Polygon(np.vstack([[(-lw / 2, -drop)], hd[::-1], [(lw / 2, -drop)]])).buffer(0)
    r1 = lw * 0.3; c1 = (lw * 0.5 - r1 * 1.02, rise * 0.06)
    lobes = [Point(s * c1[0], c1[1]).buffer(r1, n) for s in (-1, 1)]
    top = affinity.scale(Point(0, rise * 0.5).buffer(lw * 0.25, n), 1.0, 1.25)
    neck = Polygon([(-lw * 0.5, -drop - 0.1), (lw * 0.5, -drop - 0.1), (lw * 0.5, c1[1]), (0, rise * 0.5), (-lw * 0.5, c1[1])])
    inner = unary_union([*lobes, top, neck])
    web = outer.difference(inner).buffer(-lw * 0.004).buffer(lw * 0.004)
    return tuple(np.array(q.simplify(lw * (0.006 if n > 4 else 0.012)).exterior.coords)[:-1] for q in getattr(web, 'geoms', [web]) if q.geom_type == 'Polygon' and q.area > lw * lw * 0.002)


def cusping(g, m, cx, y, lw, rise, d, z, n=5, bev=0.0):
    """Solid trefoil cusping filling the head of a lancet that springs at height y."""
    for q in _web(round(lw, 4), round(rise, 4), n):
        g.add(m, geo.extrude(q + [cx, y], d, bev=bev, z0=z - d / 2, caps='tb' if bev else 't'))


def tracery(g, m, cx, y0, w, h, z, lights=None, d=0.12, t=None, iron=None):
    """Gothic bar tracery: mullions, lancet heads and a foiled roundel, kept inside the opening."""
    from shapely.geometry import Polygon, LineString
    L = tracery_layout(w, h, lights, t); t, lw, rise, base = L['t'], L['lw'], L['rise'], y0 + L['base']
    clip = Polygon(outline('pointed', w, h, cx, y0)).buffer(t * 0.3)
    def bar(path, k=1.0, loop=False):
        path = A(path)
        if loop and clip.contains(Polygon(path)): return _bar(g, m, path, t * k, d, z, True)
        q = LineString(np.vstack([path, path[:1]]) if loop else path).intersection(clip)
        for seg in getattr(q, 'geoms', [q]):
            if seg.geom_type == 'LineString' and seg.length > t: _bar(g, m, np.array(seg.coords), t * k, d * (0.6 + 0.4 * k), z)
    for i, x in enumerate(L['xs']):
        c = cx + x
        if i: _bar(g, m, [(c - lw / 2 - t / 2, y0), (c - lw / 2 - t / 2, base + 0.02)], t, d, z)
        bar(head('pointed', lw + t, 10, rise) + [c, base], 0.85)
        cusping(g, m, c, base, lw + t * 0.3, rise, d * 0.6, z, 5, t * 0.08)
    R, cy = L['R'], y0 + L['cy']
    if R:
        bar(geo.circle(R, 40, cx, cy), 0.85, True)
        k = 6 if R > 0.35 else 4; r = R * math.sin(PI / k) / (1 + math.sin(PI / k)) * 1.05
        for i in range(k):
            a = i * TAU / k + PI / 2; o = R - r
            _bar(g, m, geo.arc(r, a - PI * 0.62, a + PI * 0.62, 10, cx + math.cos(a) * o, cy + math.sin(a) * o), t * 0.4, d * 0.7, z)
        # struts tying the roundel to the lancets
        for s in (-1, 1):
            if L['n'] > 2: bar([(cx + s * R * 0.8, cy - R * 0.6), (cx + s * (w / 2 - lw * 0.5), base + rise)], 0.7)
        bar([(cx, cy + R), (cx, y0 + h)], 0.7)
        # smaller foiled eyes in the spandrels either side
        from shapely.geometry import Point
        from shapely.ops import unary_union, polylabel
        solid_ = [Point(cx, cy).buffer(R + t * 0.4, 8), LineString([(cx, cy), (cx, y0 + h + 1)]).buffer(t * 0.4)]
        for x in L['xs']: solid_.append(Polygon(outline('pointed', lw + t, L['base'] + rise, cx + x, y0, 8, rise)).buffer(t * 0.4))
        if L['n'] > 2: solid_ += [LineString([(cx + s * R * 0.8, cy - R * 0.6), (cx + s * (w / 2 - lw * 0.5), base + rise)]).buffer(t * 0.4) for s in (-1, 1)]
        free = Polygon(outline('pointed', w, h, cx, y0)).buffer(-t * 0.6).difference(unary_union(solid_))
        for q in getattr(free, 'geoms', [free]):
            if q.geom_type != 'Polygon' or q.area < 0.05: continue
            o = polylabel(q, 0.01); r = q.exterior.distance(o)
            if r < 0.11: continue
            r = min(r, R * 0.6)
            _bar(g, m, geo.circle(r, 20, o.x, o.y), t * 0.5, d * 0.8, z, True)
            if r > 0.16: _bar(g, m, foil(r * 0.92, 3, o.x, o.y, 6, PI / 2), t * 0.3, d * 0.6, z, True)
    # saddle bars across the lights
    for y in L['bars']: g.box(iron or m, cx - w / 2, y0 + y - 0.012, z - 0.03, cx + w / 2, y0 + y + 0.012, z - 0.005, bev=0)
    return L


def foil(r, k=4, cx=0.0, cy=0.0, n=8, rot=PI / 4):
    """Outline of a trefoil, quatrefoil or cinquefoil."""
    from shapely.geometry import Point
    from shapely.ops import unary_union
    lr = r * (0.5 if k <= 4 else 0.4); o = r - lr
    u = unary_union([Point(cx, cy).buffer(o * 1.05, 6)] + [Point(cx + math.cos(rot + i * TAU / k) * o, cy + math.sin(rot + i * TAU / k) * o).buffer(lr, max(2, n // 2)) for i in range(k)])
    return geo.ccw(np.array(u.simplify(r * 0.01).exterior.coords)[:-1])


def arcade(g, m, x0, x1, y0, h, pitch=0.7, d=0.1, z=0.0, back=None, shaft=None, kind='pointed', foils=True, n=None, lit=None):
    """Blind arcading on a wall: recessed cusped arches between slender shafts on a moulded sill."""
    n = n or max(1, round((x1 - x0) / pitch)); pw = (x1 - x0) / n; t = min(0.09, pw * 0.14); back = back or m; shaft = shaft or m
    sill = min(0.12, h * 0.08); top = y0 + h; cap_ = min(0.1, h * 0.07)
    aw, ah = pw - 2 * t, h - sill - cap_ - t * 0.8
    holes = [outline(kind, aw, ah, x0 + (i + 0.5) * pw, y0 + sill, 6) for i in range(n)]
    outer = A([(x0, y0), (x1, y0), (x1, top), (x0, top)])
    g.add(m, geo.cap(outer, z + d, holes), lit=lit)
    lite = [(0, 0), (0.25, 0.8), (0.5, 1.0), (0.8, 0.7), (1, 0.3), (1, 0)]
    sp = springline(kind, aw, ah)
    for i, P in enumerate(holes):
        c = x0 + (i + 0.5) * pw
        reveal(g, m, P, z + d, z + 0.004, skip_bottom=True); g.add(back, geo.cap(P, z + 0.004), lit=lit)
        surround(g, m, open_path(P, y0 + sill), t * 0.7, d * 0.35, z + d, [(t * 0.7 * (1 - a), b * d * 0.35) for a, b in lite])
        if foils and kind == 'pointed':
            cusping(g, m, c, y0 + sill + sp, aw, ah - sp, d * 0.7, z + d * 0.35, 4)
    r = t * 0.55
    for i in range(n + 1):
        x = x0 + i * pw; x = min(max(x, x0 + r), x1 - r); yb = y0 + sill
        half = dict(a0=-PI / 2, a1=PI / 2)   # only the half standing out of the wall
        g.lathe(shaft, x, yb, z + d, [(r, 0), (r, sp)], 6, **half)
        g.lathe(m, x, yb, z + d, [(r * 1.5, 0), (r * 1.5, r), (r * 1.2, r * 1.4), (r * 1.3, r * 1.8), (r, r * 2.4)], 6, **half)
        g.lathe(m, x, yb + sp - r * 2.5, z + d, [(r, 0), (r * 1.3, r * 0.3), (r, r * 0.6), (r * 1.6, r * 2.2), (r * 1.7, r * 2.8), (0, r * 2.8)], 6, **half)
    for x in (x0, x1): g.box(m, x - 0.005, y0, z, x + 0.005, top, z + d, bev=0)
    moulding(g, m, [(d + 0.05, 0), (d + 0.05, sill * 0.6), (d + 0.02, sill), (0, sill)], x0, x1, y0, z)
    moulding(g, m, [(d, -cap_), (d + 0.03, -cap_ * 0.8), (d + 0.06, -cap_ * 0.4), (d + 0.06, 0), (0, 0.01)], x0, x1, top, z)


def pinnacle(g, m, x, y, z, w, h, crockets=True):
    """A square gothic pinnacle with gablets and a crocketed spire."""
    b = h * 0.4
    g.cb(m, x, y, z, w, b, w, bev=w * 0.06)
    for i in range(4):
        with g.at(x, y + b, z, i * PI / 2):
            g.add(m, geo.extrude([(-w / 2, -w * 0.3), (w / 2, -w * 0.3), (w / 2, 0), (0, w * 0.9), (-w / 2, 0)], w * 0.12, z0=w * 0.4))
    sh = h - b
    g.add(m, geo.lathe([(w * 0.62, 0), (w * 0.05, sh), (0, sh)], 4, a0=PI / 4, a1=PI / 4 + TAU, angle=20), T(x, y + b, z))
    g.ball(m, x, y + h, z, w * 0.12, 8, sy=1.6)
    if crockets:
        for j in range(3):
            f = 0.25 + j * 0.22; rr = w * 0.62 * (1 - f)
            for i in range(4):
                a = PI / 4 + i * PI / 2; g.ball(m, x + math.sin(a) * rr, y + b + sh * f, z + math.cos(a) * rr, w * 0.1 * (1.2 - f), 6)


def _bar(g, m, path, t, d, z, loop=False, lite=False):
    pr = [(-t / 2, -d / 2), (t / 2, -d / 2), (t / 2, d * 0.1), (t * 0.2, d / 2), (-t * 0.2, d / 2), (-t / 2, d * 0.1)]
    if lite: pr = [(-t / 2, -d / 2), (t / 2, -d / 2), (t * 0.25, d / 2), (-t * 0.25, d / 2)]
    g.add(m, geo.sweep(pr, np.c_[A(path), np.full(len(path), z)], closed=True, loop=loop, fixed_up=True, up=(0, 0, 1), miter=True))


def door_leaf(g, m, metal, w, h, kind='panel', t=0.045):
    """A door leaf hinged at x=0, extending to +x, centred on z=0."""
    from . import kitbash as K
    if kind in ('panel', 'grand'):
        g.box(m, 0, 0, -t / 2 + 0.012, w, h, t / 2 - 0.012, bev=0)
        rows = [(0.0, 0.42), (0.42, 0.82), (0.82, 1.0)] if h > 2.2 else [(0, 0.45), (0.45, 1)]
        for s in (1, -1):
            with g.at(w / 2 if s < 0 else w / 2, 0, 0, PI if s < 0 else 0):
                for a, b in rows:
                    cols = 2 if w > 0.7 else 1
                    for i in range(cols): K.raised_panel(g, m, -w / 2 + w * i / cols, h * a, -w / 2 + w * (i + 1) / cols, h * b, t / 2 - 0.014, rail=0.07 if cols == 2 else 0.1, d=0.016, field=0.01)
    elif kind in ('plank', 'gothic'):
        n = max(4, round(w / 0.16)); pw = w / n
        for i in range(n): g.box(m, i * pw + 0.002, 0, -t / 2, (i + 1) * pw - 0.002, h, t / 2, bev=0.006)
        for y in (h * 0.15, h * 0.5, h * 0.82):
            for s in (1, -1):
                g.box(metal, 0.02, y - 0.035, s * t / 2, w * 0.8, y + 0.035, s * (t / 2 + 0.012), bev=0.004)
                for i in range(n): g.ball(metal, (i + 0.5) * pw, y, s * (t / 2 + 0.012), 0.014, 6) if (i + 0.5) * pw < w * 0.8 else None
    elif kind == 'metal':
        g.box(m, 0, 0, -t / 2, w, h, t / 2, bev=0.005)
        for s in (1, -1):
            with g.at(w / 2, 0, s * t / 2, PI if s < 0 else 0): K.bezel(g, m, 0, h * 0.55, w * 0.6, h * 0.6, 0.03, 0.01)
    else: g.box(m, 0, 0, -t / 2, w, h, t / 2, bev=0.004)
    for s in (1, -1):
        with g.at(w - 0.07, min(1.0, h * 0.45), s * t / 2, PI if s < 0 else 0):
            if kind in ('plank', 'gothic'): g.torus(metal, 0, -0.05, 0.02, 0.06, 0.01, 16, 6, axis='z'); g.cyl(metal, 0, 0, 0, 0.05, 0.015, 12, axis='z')
            elif kind == 'panel' or kind == 'grand': K.knob(g, metal, 0, 0, 0, 0.028); g.box(metal, -0.025, -0.14, 0, 0.025, 0.06, 0.006, bev=0.002)
            else:
                g.cyl(metal, 0, 0, 0, 0.028, 0.01, 14, axis='z'); sx = -1 if s > 0 else 1
                g.pipe(metal, [(0, 0, 0), (0, 0, 0.055), (sx * 0.12, 0, 0.055)], 0.01, bend=0.02)


# ------------------------------------------------------------------ columns and supports
def fluted(r, h, n=20, depth=0.06, y0=0.0, taper=0.86, seg=4, rows=6):
    """Fluted shaft with entasis."""
    k = n * seg; a = np.linspace(0, TAU, k + 1); f = np.abs(np.sin(a * n / 2)) ** 0.6
    P = []
    for j in range(rows + 1):
        t = j / rows; R = r * (1 - (1 - taper) * max(0, t - 0.3) / 0.7 * (0.4 + 0.6 * t))
        e = min(1, min(t, 1 - t) * 12)
        rr = R * (1 - depth * f * e); P.append(np.c_[rr * np.sin(a), np.full(k + 1, y0 + t * h), rr * np.cos(a)])
    return geo.grid(np.array(P))


def column(g, m, x, z, r, h, kind='round', y=0.0, n=24, cap=None):
    cap = cap or m
    with g.at(x, y, z):
        if kind == 'square':
            g.cb(m, 0, 0, 0, r * 2, h, r * 2, bev=r * 0.08); g.cb(cap, 0, 0, 0, r * 2.3, r * 0.6, r * 2.3, bev=r * 0.06); g.cb(cap, 0, h - r * 0.5, 0, r * 2.3, r * 0.5, r * 2.3, bev=r * 0.06); return
        if kind == 'rib':
            g.cb(m, 0, 0, 0, r * 1.2, h, r * 2, bev=0.02); g.cb(cap, 0, 0, 0, r * 2, h, r * 0.5, bev=0.02); return
        b = r * 0.9; c = r * (1.3 if kind in ('ionic', 'clustered', 'papyrus') else 0.8)
        g.cb(cap, 0, 0, 0, r * 2.7, b * 0.45, r * 2.7, bev=r * 0.04)
        g.lathe(cap, 0, b * 0.45, 0, [(r * 1.3, 0), (r * 1.35, b * 0.1), (r * 1.28, b * 0.22), (r * 1.12, b * 0.26), (r * 1.08, b * 0.36), (r * 1.18, b * 0.42), (r * 1.14, b * 0.52), (r, b * 0.6)], n, angle=60)
        y0, y1 = b * 1.05, h - c
        if kind == 'clustered':
            g.cyl(m, 0, y0, 0, r * 0.72, y1 - y0, 16, caps='')
            for i in range(8):
                a = i * TAU / 8; rr = r * (0.3 if i % 2 == 0 else 0.2); d = r * 0.78
                g.cyl(m, math.sin(a) * d, y0, math.cos(a) * d, rr, y1 - y0, 12, caps='')
                for yy in (y0, (y0 + y1) / 2): g.lathe(cap, math.sin(a) * d, yy - rr * 0.3, math.cos(a) * d, [(rr, 0), (rr * 1.3, rr * 0.2), (rr * 1.3, rr * 0.4), (rr, rr * 0.6)], 12)
            g.lathe(cap, 0, y1, 0, _curve([(r * 1.05, 0), (r * 1.15, c * 0.08), (r * 1.05, c * 0.15), (r * 1.15, c * 0.5), (r * 1.45, c * 0.8)], 3), n)
            for i in range(12):   # stiff-leaf crockets
                a = i * TAU / 12; g.ball(cap, math.sin(a) * r * 1.25, y1 + c * (0.55 if i % 2 else 0.35), math.cos(a) * r * 1.25, r * 0.2, 8, sy=1.3)
            g.lathe(cap, 0, y1 + c * 0.8, 0, [(r * 1.5, 0), (r * 1.55, c * 0.05), (r * 1.55, c * 0.2), (0, c * 0.2)], 8, angle=20)
            return
        if kind == 'papyrus':
            g.lathe(m, 0, y0, 0, _curve([(r * 0.9, 0), (r * 1.05, (y1 - y0) * 0.1), (r, (y1 - y0) * 0.5), (r * 0.85, y1 - y0)], 4), n)
            for i in range(4): g.torus(cap, 0, y1 - r * (0.1 + i * 0.12), 0, r * 0.87, r * 0.05, n, 6)
            g.lathe(cap, 0, y1, 0, _curve([(r * 0.85, 0), (r * 1.0, c * 0.3), (r * 1.6, c * 0.8)], 4), n); g.cb(cap, 0, y1 + c * 0.8, 0, r * 1.8, c * 0.2, r * 1.8); return
        if kind in ('ionic', 'doric', 'corinthian'): g.add(m, fluted(r, y1 - y0, 20, 0.07, y0))
        else: g.lathe(m, 0, y0, 0, [(r, 0), (r, (y1 - y0) * 0.33), (r * 0.95, (y1 - y0) * 0.7), (r * 0.86, y1 - y0)], n)
        rt = r * 0.86
        g.lathe(cap, 0, y1, 0, [(rt, 0), (rt * 1.1, c * 0.05), (rt, c * 0.1), (rt, c * 0.3), *_curve([(rt * 1.02, c * 0.32), (rt * 1.2, c * 0.5), (rt * 1.35, c * 0.72)], 3)], n)
        if kind == 'ionic':
            for s in (-1, 1): g.cyl(cap, s * r * 1.05, y1 + c * 0.5, -r * 1.1, r * 0.32, r * 2.2, 16, bev=r * 0.05, axis='z')
        g.cb(cap, 0, y1 + c * 0.72, 0, r * 2.5, c * 0.28, r * 2.5, bev=r * 0.04)


def pilaster(g, m, x, h, w=0.4, d=0.1, y=0.0, kind='classic', cap=None):
    cap = cap or m
    if kind == 'shaft':   # engaged gothic shafts
        r = w / 2
        for dx, rr, dz in ((0, r * 0.55, d), (-r * 0.75, r * 0.3, d * 0.45), (r * 0.75, r * 0.3, d * 0.45)):
            g.cyl(m, x + dx, y, dz, rr, h, 14, caps='')
            g.lathe(cap, x + dx, y, dz, [(rr * 1.6, 0), (rr * 1.6, 0.3), (rr * 1.4, 0.34), (rr * 1.45, 0.4), (rr * 1.2, 0.46), (rr * 1.25, 0.5), (rr, 0.56)], 14)
            g.lathe(cap, x + dx, y + h - 0.45, dz, [(rr, 0), (rr * 1.25, 0.03), (rr, 0.07), (rr * 1.1, 0.2), (rr * 1.6, 0.36), (rr * 1.7, 0.38), (rr * 1.7, 0.45), (0, 0.45)], 14)
            for yy in np.arange(2.4, h - 1.0, 2.4):   # annulets binding the shafts
                g.lathe(cap, x + dx, y + yy, dz, [(rr, 0), (rr * 1.25, 0.03), (rr * 1.25, 0.06), (rr, 0.09)], 14)
            if dx == 0:
                for i in range(5):   # carved leaves under the abacus
                    a = (i - 2) * 0.6; g.ball(cap, x + math.sin(a) * rr * 1.35, y + h - 0.2 + 0.06 * (i % 2), dz + math.cos(a) * rr * 1.35, rr * 0.32, 8, sy=1.3)
        return
    g.box(m, x - w / 2, y, 0, x + w / 2, y + h, d, bev=0.01)
    g.box(cap, x - w / 2 - 0.03, y, 0, x + w / 2 + 0.03, y + 0.3, d + 0.03, bev=0.01)
    g.box(cap, x - w / 2 - 0.015, y + 0.3, 0, x + w / 2 + 0.015, y + 0.36, d + 0.015, bev=0.01)
    g.box(cap, x - w / 2 - 0.015, y + h - 0.3, 0, x + w / 2 + 0.015, y + h - 0.26, d + 0.015, bev=0.008)
    g.box(cap, x - w / 2 - 0.04, y + h - 0.14, 0, x + w / 2 + 0.04, y + h - 0.07, d + 0.04, bev=0.015)
    g.box(cap, x - w / 2 - 0.06, y + h - 0.07, 0, x + w / 2 + 0.06, y + h, d + 0.06, bev=0.01)
    if kind == 'classic' and w > 0.25:
        for i in range(4): xx = x - w * 0.3 + i * w * 0.2; g.box(m, xx - w * 0.05, y + 0.5, d, xx + w * 0.05, y + h - 0.45, d + 0.008, bev=0.004)


# ------------------------------------------------------------------ vaults and roofs
def arch_y(u, half, rise, pointed=True):
    """Height of an arch at offset u from its centre."""
    u = np.abs(np.asarray(u, float))
    if not pointed or rise <= half: return rise * np.sqrt(np.clip(1 - (u / half) ** 2, 0, 1))
    R = (half * half + rise * rise) / (2 * half); c = R - half
    return np.sqrt(np.clip(R * R - (u + c) ** 2, 0, None))


RIB = [(-0.5, 0.1), (-0.5, -0.3), (-0.35, -0.45), (-0.38, -0.6), (-0.2, -0.75), (-0.15, -0.95), (0, -1.05), (0.15, -0.95), (0.2, -0.75), (0.38, -0.6), (0.35, -0.45), (0.5, -0.3), (0.5, 0.1)]


def rib(g, m, path, w=0.25, h=0.3):
    """Moulded vault rib hanging below a 3D path."""
    pr = [(a * w, b * h) for a, b in RIB]; path = A(path)
    # start from the crown so that the frame is upright even where the rib springs vertically
    run = path[-1] - path[0]; run[1] = 0
    if np.linalg.norm(run) < 1e-3: run = path[len(path) // 2] - path[0]; run[1] = 0
    side = norm(np.cross((0, 1, 0), run))
    t = norm(np.gradient(path, axis=0)); up = norm(np.cross(t, side))
    if up[len(up) // 2][1] < 0: up = -up
    g.add(m, geo.sweep(pr, path, closed=False, up=tuple(up[0]), angle=50))


def vault(g, m, x0, z0, x1, z1, y, rise=None, kind='ribbed', ribm=None, n=12, rw=None, edges='nsew', tiercerons=False, boss=None):
    """One bay of vaulting springing at height y. kind: ribbed, groin, barrel (running along the longer side)."""
    cx, cz, hx, hz = (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2
    pointed = kind == 'ribbed'; rise = rise or (max(hx, hz) * (1.5 if pointed else 1.0))
    ribm = ribm or m; rw = rw or max(0.12, min(hx, hz) * 0.09)
    if kind == 'barrel':
        alongx = hx > hz; half = hz if alongx else hx; rise = min(rise, half * 1.2) if not pointed else rise
        u = np.linspace(-half, half, n * 2 + 1); v = arch_y(u, half, rise, False)
        L = np.linspace(-1, 1, 2)
        P = np.array([[(cx + l * hx, y + vv, cz + uu) if alongx else (cx + uu, y + vv, cz + l * hz) for uu, vv in zip(u, v)] for l in L])
        g.add(m, _down(geo.grid(P)), lit='lightmap'); return rise
    t = np.linspace(0, 1, n + 1); s = np.linspace(-1, 1, n + 1)
    s = np.sign(s) * (1 - (1 - np.abs(s)) ** 1.3)   # denser near the springing
    def H(u, v):   # u, v in -1..1
        return np.maximum(arch_y(u * hx, hx, rise, pointed), arch_y(v * hz, hz, rise, pointed))
    # four webs, each a triangle from an edge to the centre
    for k in range(4):
        P = []
        for j in range(n + 1):
            d = 1 - j / n * 0.999
            row = []
            for q in s:
                a = q * d
                u, v = [(a, d), (d, -a), (-a, -d), (-d, a)][k]
                row.append((cx + u * hx, y + float(H(u, v)), cz + v * hz))
            P.append(row)
        P = np.array(P)
        # courses follow the arch: v is the distance travelled up the web, u the distance across it
        across, half = (P[..., 0] - cx, hx) if k % 2 == 0 else (P[..., 2] - cz, hz)
        uu = np.linspace(0, half, 64); arc = np.r_[0, np.cumsum(np.hypot(np.diff(uu), np.diff(arch_y(uu, half, rise, pointed))))]
        g.add(m, _down(geo.grid(P, np.stack([across, np.interp(np.abs(across), uu, arc)], -1))), lit='lightmap')
    if kind == 'ribbed':
        tt = np.linspace(0, 1, 17); tt = 1 - (1 - tt) ** 1.4
        for sx in (-1, 1):
            for sz in (-1, 1):
                d = 1 - tt; rib(g, ribm, np.c_[cx + sx * d * hx, y + H(d, d), cz + sz * d * hz], rw, rw * 1.3)
        def knob(x, yy, z, k=1.0):
            b = boss or ribm; q = rw * k
            g.lathe(b, x, yy - q * 1.8, z, [(0, 0), (q * 0.6, q * 0.1), (q * 1.1, q * 0.6), (q * 1.3, q * 1.2), (q * 1.1, q * 2.2)], 12)
            if boss is not None:
                for i in range(8): a = i * TAU / 8; g.ball(b, x + math.sin(a) * q * 0.95, yy - q * 1.25, z + math.cos(a) * q * 0.95, q * 0.42, 6)
        knob(cx, y + rise, cz)
        if tiercerons:
            # ridge ribs along both crowns, and a pair of tiercerons from each corner to each ridge
            for ax in (0, 1):
                l = np.linspace(-1, 1, 9); u, v = (l, l * 0) if ax == 0 else (l * 0, l)
                rib(g, ribm, np.c_[cx + u * hx, y + H(u, v), cz + v * hz], rw * 0.8, rw)
                for e in (-1, 1):
                    tu, tv = (e * 0.55, 0.0) if ax == 0 else (0.0, e * 0.55)
                    for f in (-1, 1):
                        su, sv = (e, f) if ax == 0 else (f, e)
                        u, v = su + (tu - su) * tt, sv + (tv - sv) * tt
                        rib(g, ribm, np.c_[cx + u * hx, y + H(u, v), cz + v * hz], rw * 0.75, rw)
                    knob(cx + tu * hx, y + float(H(tu, tv)), cz + tv * hz, 0.7)
        q = np.linspace(-1, 1, 25); q = np.sign(q) * (1 - (1 - np.abs(q)) ** 1.4)
        for e, (fixed, alongx) in dict(n=(-1, True), s=(1, True), w=(-1, False), e=(1, False)).items():
            if e not in edges: continue
            P = np.c_[cx + q * hx, y + arch_y(q * hx, hx, rise, True), np.full(25, cz + fixed * hz)] if alongx else np.c_[np.full(25, cx + fixed * hx), y + arch_y(q * hz, hz, rise, True), cz + q * hz]
            rib(g, ribm, P, rw * 1.3, rw * 1.5)
    return rise


def _down(m):
    return m.flip() if m.N[:, 1].mean() > 0 else m


def dome(g, m, x, y, z, r, rise=None, n=40, ribs=0, ribm=None, inside=True, oculus=0.0):
    rise = rise or r; t1 = math.acos(oculus / r) if oculus else PI / 2
    pr = [(r * math.cos(a), rise * math.sin(a)) for a in np.linspace(0, t1, 17)]
    g.lathe(m, x, y, z, pr, n, inside=inside, angle=80)
    for i in range(ribs):
        a = i * TAU / ribs; P = [(x + math.sin(a) * rr, y + yy, z + math.cos(a) * rr) for rr, yy in pr[:-1]]
        rib(g, ribm or m, P, r * 0.05, r * 0.05)


def coffers(g, m, x0, z0, x1, z1, y, step=1.5, w=0.2, h=0.25):
    nx, nz = max(1, round((x1 - x0) / step)), max(1, round((z1 - z0) / step))
    for i in range(nx + 1): x = x0 + (x1 - x0) * i / nx; g.box(m, x - w / 2, y - h, z0, x + w / 2, y, z1, bev=0.02, skip='Y')
    for j in range(nz + 1): z = z0 + (z1 - z0) * j / nz; g.box(m, x0, y - h + 0.005, z - w / 2, x1, y, z + w / 2, bev=0.02, skip='Y')


def beams(g, m, x0, z0, x1, z1, y, step=1.2, w=0.2, h=0.28, joists=True):
    alongx = (x1 - x0) < (z1 - z0); L = (z1 - z0) if alongx else (x1 - x0); n = max(1, round(L / step))
    for i in range(n):
        c = (i + 0.5) * L / n
        if alongx: g.box(m, x0, y - h, z0 + c - w / 2, x1, y, z0 + c + w / 2, bev=0.02, skip='Y')
        else: g.box(m, x0 + c - w / 2, y - h, z0, x0 + c + w / 2, y, z1, bev=0.02, skip='Y')


def roof(g, m, x0, z0, x1, z1, y, kind='gable', pitch=0.6, over=0.4, wallm=None, t=0.15):
    """Roof over a rectangle: gable, hip, mansard, flat, shed."""
    wallm = wallm or m; w, d = x1 - x0, z1 - z0; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    if kind == 'flat':
        g.box(m, x0 - 0.05, y, z0 - 0.05, x1 + 0.05, y + 0.3, z1 + 0.05)
        for a, b, c, e in ((x0, z0, x1, z0 + 0.25), (x0, z1 - 0.25, x1, z1), (x0, z0, x0 + 0.25, z1), (x1 - 0.25, z0, x1, z1)): g.box(wallm, a, y + 0.3, b, c, y + 1.0, e)
        return
    rot = d > w
    with g.at(cx, y, cz, PI / 2 if rot else 0):
        L, S = (d, w) if rot else (w, d); hl, hs = L / 2 + over, S / 2 + over; rise = S / 2 * pitch
        def slab(pts):
            P = A(pts); n = norm(np.cross(P[1] - P[0], P[2] - P[0]))
            if n[1] < 0: P = P[::-1]; n = -n
            u = norm(np.cross((0, 1, 0), n)) if abs(n[1]) < 0.999 else A((1, 0, 0)); v = np.cross(n, u)
            I = [(0, i, i + 1) for i in range(1, len(P) - 1)]; top = Mesh(P, np.tile(n, (len(P), 1)), np.c_[P @ u, P @ v], I)
            g.add(m, top); g.add(wallm, Mesh(P - [0, t, 0], np.tile(-n, (len(P), 1)), top.UV, [i[::-1] for i in I]))
            for i in range(len(P)):
                a, b = P[i], P[(i + 1) % len(P)]; g.add(wallm, quad(a - [0, t, 0], b - a, (0, t, 0)))
        e = -over * pitch
        if kind == 'shed': slab([(-hl, e, hs), (hl, e, hs), (hl, rise, -hs), (-hl, rise, -hs)]); return
        inset = 0 if kind == 'gable' else min(hs, hl)
        if kind == 'mansard':
            k = S * 0.15; r1 = S * 0.35
            lo = [(-hl, 0, hs), (hl, 0, hs), (hl, 0, -hs), (-hl, 0, -hs)]; hi = [(-hl + k, r1, hs - k), (hl - k, r1, hs - k), (hl - k, r1, -hs + k), (-hl + k, r1, -hs + k)]
            for i in range(4): slab([lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]])
            slab(hi); return
        r = hl - inset
        slab([(-hl, e, hs), (hl, e, hs), (r, rise, 0), (-r, rise, 0)]); slab([(hl, e, -hs), (-hl, e, -hs), (-r, rise, 0), (r, rise, 0)])
        if inset: slab([(hl, e, hs), (hl, e, -hs), (r, rise, 0)]); slab([(-hl, e, -hs), (-hl, e, hs), (-r, rise, 0)])
        else:
            for s in (-1, 1): g.add(wallm, geo.extrude([(-S / 2, 0), (S / 2, 0), (0, rise - 0.05)], 0.2, z0=-0.1), T(s * (L / 2 - 0.1), 0, 0) @ Ry(PI / 2))


# ------------------------------------------------------------------ circulation
def stairs(g, m, x, z, yaw, w, n, rise=0.17, run=0.29, y=0.0, solid=True, nose=0.03):
    """Straight flight climbing in the direction `yaw` faces. Returns the top point."""
    with g.at(x, y, z, yaw):
        for i in range(n):
            top = (i + 1) * rise
            g.box(m, -w / 2, 0 if solid else top - rise, i * run, w / 2, top - 0.04, (i + 1) * run, bev=0, skip='Y')
            g.box(m, -w / 2, top - 0.04, i * run - nose, w / 2, top, (i + 1) * run, bev=0.012)
        g.collider(-w / 2, 0, 0, w / 2, n * rise, n * run)
        return g.w(0, n * rise, n * run)


def balustrade(g, m, a, b, h=1.0, y=0.0, gap=0.28, kind='baluster'):
    from . import kitbash as K
    a, b = A(a), A(b); L = np.linalg.norm(b - a); yaw = math.atan2(b[0] - a[0], b[1] - a[1])
    with g.at(a[0], y, a[1], yaw):
        g.box(m, -0.12, 0, 0, 0.12, 0.12, L, bev=0.015); g.box(m, -0.13, h - 0.1, -0.02, 0.13, h, L + 0.02, bev=0.025); g.box(m, -0.09, h - 0.15, 0, 0.09, h - 0.1, L, bev=0.01)
        n = max(1, int(L / gap)); posts = max(1, round(L / 2.5))
        for i in range(posts + 1): g.cb(m, 0, 0, L * i / posts, 0.26, h + 0.04, 0.26, bev=0.02)
        pr = [(0, 0)] + [(r * 0.075, t * (h - 0.27)) for r, t in K.LEGS['baluster']]
        bal = geo.lathe(pr, 10, angle=60)
        for i in range(n): g.add(m, bal, T(0, 0.12, (i + 0.5) * L / n))
        g.collider(-0.12, 0, 0, 0.12, h, L)


def railing(g, m, pts, h=1.0, y=0.0, gap=1.5, r=0.022, bars=0.0, mid=1):
    Q = [A((p[0], y if len(p) == 2 else p[1], p[1] if len(p) == 2 else p[2])) for p in pts]
    up = A((0, h, 0)); g.tube(m, [q + up for q in Q], r * 1.2, 8)
    for k in range(mid): g.tube(m, [q + up * (k + 1) / (mid + 1) for q in Q], r * 0.7, 6)
    for a, b in zip(Q[:-1], Q[1:]):
        L = np.linalg.norm(b - a); n = max(1, round(L / gap))
        for i in range(n + 1): p = a + (b - a) * i / n; g.rod(m, p, p + up, r, 8)
        if bars:
            k = int(L / bars)
            for i in range(1, k): p = a + (b - a) * i / k; g.rod(m, p + up * 0.08, p + up, r * 0.4, 5, caps=False)


# ------------------------------------------------------------------ services
def pipes(g, mats, path, n=3, r=0.05, gap=None, side=None, every=2.0, flange=None):
    """A bundle of parallel pipes with flanges and brackets."""
    mats = mats if isinstance(mats, (list, tuple)) else [mats]; P = A(path); gap = gap or r * 2.8
    d = norm(P[1] - P[0]); side = norm(side) if side is not None else norm(np.cross(d, (0, 1, 0)) if abs(d[1]) < 0.9 else (1, 0, 0))
    for i in range(n):
        rr = r * (1.0, 0.7, 1.25, 0.55, 0.9)[i % 5]; o = side * (i - (n - 1) / 2) * gap; m = mats[i % len(mats)]
        Q = P + o; g.pipe(m, Q, rr, bend=max(rr * 2.5, 0.12), n=12)
        for a, b in zip(Q[:-1], Q[1:]):
            L = np.linalg.norm(b - a); k = int(L / every)
            for j in range(k):
                c = a + (b - a) * (j + 0.5 + 0.13 * (i % 2)) / max(k, 1) if k else a
                if np.linalg.norm(c - a) > L - 0.2: continue
                g.add(flange or m, geo.cyl(rr * 1.45, rr * 0.6, 12, bev=rr * 0.1, y0=-rr * 0.3), geo.align(c, c + (b - a)) @ Rx(PI / 2))


def cables(g, a, b, n=4, sag=0.3, r=0.012, spread=0.12, mats=None, seed=0):
    R = random.Random(seed); mats = mats or [Mt.rubber('#1a1a1c'), Mt.rubber('#1a1a1c'), Mt.rubber('#5a2420'), Mt.rubber('#26344a'), Mt.rubber('#6a5a30')]
    for i in range(n):
        o = lambda: A((R.uniform(-spread, spread), R.uniform(-spread, spread) * 0.4, R.uniform(-spread, spread)))
        g.tube(R.choice(mats), geo.catenary(A(a) + o(), A(b) + o(), sag * R.uniform(0.7, 1.3), 12), r * R.uniform(0.6, 1.4), 6, caps=False)


def duct(g, m, a, b, w=0.6, h=0.4, every=1.2):
    a, b = A(a), A(b); L = np.linalg.norm(b - a)
    with g.at(m=geo.align(a, b)):
        g.box(m, -w / 2, -h / 2, 0, w / 2, h / 2, L, bev=0.01)
        for i in range(int(L / every) + 1): z = min(L - 0.02, max(0.02, i * every)); g.box(m, -w / 2 - 0.02, -h / 2 - 0.02, z - 0.02, w / 2 + 0.02, h / 2 + 0.02, z + 0.02, bev=0.005)


def tray(g, m, a, b, w=0.4, seed=0):
    a, b = A(a), A(b); L = np.linalg.norm(b - a); R = random.Random(seed)
    with g.at(m=geo.align(a, b)):
        for s in (-1, 1): g.box(m, s * w / 2 - 0.01, 0, 0, s * w / 2 + 0.01, 0.08, L, bev=0)
        for i in range(int(L / 0.3)): g.box(m, -w / 2, 0, i * 0.3, w / 2, 0.015, i * 0.3 + 0.03, bev=0)
        for i in range(7):
            x = R.uniform(-w * 0.4, w * 0.4); r = R.uniform(0.012, 0.025)
            g.tube(Mt.rubber(R.choice(['#1c1c1e', '#2a2c30', '#6a3a20', '#3a4a5a'])), [(x + 0.02 * math.sin(k + i), 0.015 + r + (i % 2) * 0.02, k * L / 8) for k in range(9)], r, 6, caps=False)


def tech_panels(g, m, trim, x0, x1, y0, y1, seed=0, d=0.04, cell=(1.2, 1.0), accent=None, z=0.0):
    """Layered hard-surface wall plating with seams, insets and fasteners."""
    from . import kitbash as K
    R = random.Random(seed); nx = max(1, round((x1 - x0) / cell[0])); ny = max(1, round((y1 - y0) / cell[1])); cw, ch = (x1 - x0) / nx, (y1 - y0) / ny
    for i in range(nx):
        for j in range(ny):
            a, b = x0 + i * cw + 0.01, y0 + j * ch + 0.01; w, h = cw - 0.02, ch - 0.02; cx, cy = a + w / 2, b + h / 2; k = R.random()
            K.plate(g, m, cx, cy, w, h, d, z, c=0.04, bev=0.008)
            if k < 0.3: K.bezel(g, m, cx, cy, w * 0.7, h * 0.6, 0.03, 0.015, z + d, c=0.05)
            elif k < 0.5: K.louvres(g, trim, cx, cy, w * 0.6, h * 0.4, 7, z + d + 0.002); K.bezel(g, trim, cx, cy, w * 0.6, h * 0.4, 0.03, 0.03, z + d)
            elif k < 0.7: K.ribs(g, trim, a + w * 0.15, a + w * 0.85, b + h * 0.2, b + h * 0.8, 6, 0.03, 0.02, z + d, vertical=R.random() < 0.5)
            elif k < 0.85: K.plate(g, accent or trim, cx, b + h * 0.8, w * 0.8, h * 0.08, 0.01, z + d)
            for sx in (-1, 1):
                for sy in (-1, 1): K.bolt(g, trim, cx + sx * (w / 2 - 0.05), cy + sy * (h / 2 - 0.05), z + d, 0.01, detail=False)
