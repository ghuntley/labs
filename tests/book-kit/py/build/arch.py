"""Architecture generators that fit any footprint and set of openings.

    room = arch.room(s, [(-4, -3), (4, -3), (4, 3), (-4, 3)], 3.2, 'georgian',
                     openings=[dict(kind='window', at=(0, -3)), dict(kind='door', at=(4, 1))])
"""
import math, random
import numpy as np
from shapely.geometry import Polygon, Point, box as sbox
from shapely.ops import unary_union
from . import geo, mat as Mt, elements as E, kitbash as K
from .geo import A, PI, TAU, norm, xf, T, Rx, Ry, Rz, tp, join
from .styles import style as _style, STYLES, Style
style = _style
from .elements import (moulding, column, pilaster, vault, dome, coffers, beams, roof, stairs, balustrade, railing, pipes, cables, duct, tray,
                       tech_panels, glazing, tracery, tracery_layout, arcade, pinnacle, cusping, foil, rib, PROF)


def _footprint(fp):
    """-> counter-clockwise (x, z) polygon."""
    if hasattr(fp, 'exterior'): P = fp
    else:
        a = list(fp)
        if np.isscalar(a[0]): P = sbox(*a)
        elif len(a[0]) == 4: P = unary_union([sbox(*r) for r in a])
        else: P = Polygon([(p[0], p[-1]) for p in a])
    if P.geom_type == 'MultiPolygon': P = max(P.geoms, key=lambda g: g.area)
    return geo.ccw(np.array(P.simplify(1e-4).exterior.coords)[:-1])


footprint = _footprint


class Wall:
    """One wall seen from the side it faces. Inside `with wall:` x runs left to right about 0, y up, z out of the face."""
    def __init__(w, s, a, b, h, y=0.0, i=0, inward=True):
        a, b = A(a), A(b); d = b - a; w.length = float(np.linalg.norm(d)); d = d / w.length
        n = A((-d[1], d[0])) if inward else A((d[1], -d[0]))
        w.s, w.i, w.height, w.y = s, i, h, y; w.n = n; w.c = (a + b) / 2; w.yaw = math.atan2(n[0], n[1])
        w.M = s.M @ xf(w.c[0], y, w.c[1], w.yaw); w.openings = []; w.used = []; w.skipped = False; w.a, w.b = a, b
    def __enter__(w): w._o = w.s.M; w.s.M = w.M; return w
    def __exit__(w, *e): w.s.M = w._o
    @property
    def half(w): return w.length / 2
    def point(w, x=0, y=0, z=0): return tp(w.M, (x, y, z))
    def local(w, x, z): q = tp(np.linalg.inv(w.M), (x, 0, z)); return float(q[0]), float(q[2])
    def take(w, x, width): w.used.append((x - width / 2, x + width / 2)); return x
    def free(w, x, width=0.5): return abs(x) + width / 2 <= w.half + 1e-6 and all(x + width / 2 <= a or x - width / 2 >= b for a, b in w.used)
    def gaps(w): return E.spans(-w.half, w.half, w.used)
    def bays(w, width):
        n = max(1, round(w.length / width)); b = w.length / n; return [(-w.half + (i + 0.5) * b, b) for i in range(n)]
    def put(w, id, x=0.0, gap=0.03, y=None, **k):
        """Stand a prop with its back to this wall (or hang a wall prop on it)."""
        from . import props
        e = props.info(id); b = e['bounds']
        if e.get('mount') == 'wall': return w.s.put(id, m=w.M @ T(x, e.get('hangY', 1.55) if y is None else y, 0.005), **k)
        w.take(x, e['size'][0]); return w.s.put(id, m=w.M @ T(x, y or 0, gap - b[2]), **k)


class Room:
    def __init__(r, s, P, h, y, st):
        r.s, r.footprint, r.height, r.y, r.style = s, P, h, y, st; r.walls = []; r.openings = []; r.blocks = []; r.top = h
        r.lo, r.hi = P.min(0), P.max(0); c = Polygon(P).centroid; r.center = (c.x, c.y)
    def wall(r, x, z):
        """(wall, local x) nearest a point."""
        best = min(((abs(w.local(x, z)[1]) + max(0, abs(w.local(x, z)[0]) - w.half) * 2, i) for i, w in enumerate(r.walls)))
        w = r.walls[best[1]]; return w, w.local(x, z)[0]
    def side(r, name):
        """Longest wall on the named side: 'n' (-z), 's' (+z), 'e' (+x), 'w' (-x)."""
        d = dict(n=(0, 1), s=(0, -1), e=(-1, 0), w=(1, 0))[name]
        c = [w for w in r.walls if w.n @ d > 0.7]; return max(c, key=lambda w: w.length) if c else None
    @property
    def bounds(r): return [r.lo[0], r.y, r.lo[1], r.hi[0], r.y + r.top, r.hi[1]]
    def layout(r):
        return dict(footprint=[[round(float(a), 3), round(float(b), 3)] for a, b in r.footprint], y=r.y, height=r.height,
                    openings=[dict(id=o['id'], kind=o['kind'], at=o['at'], w=o['w'] + o.get('pad', 0), h=o['h'], sill=o['sill']) for o in r.openings],
                    blocks=list(r.blocks), skipWalls=[w.i for w in r.walls if w.skipped])


def _glass(st): return Mt.glass('#b8c4c8', st.glass)


def _opening(o, st, i, H):
    o = dict(o); k = o.setdefault('kind', 'door'); win = k == 'window'
    dw, dh, ds = (st.win if win else (*st.doorway, 0.0))
    if k == 'arch': dw, dh = max(dw, 1.6), max(dh, 2.8)
    if win and 'sill' not in o and ds > H - 1.0: ds = max(0.3, H * 0.45)
    o.setdefault('w', dw); o.setdefault('h', min(dh, H - o.get('sill', ds) - 0.3)); o.setdefault('sill', ds if win else 1.0 if k == 'niche' else 0.0)
    o.setdefault('id', f'{"window" if win else "door"}{i}')
    if 'shape' not in o:
        if k in ('door',) and st.door in ('panel', 'flush', 'metal', 'grand'): o['shape'] = 'flat'
        elif win and st.window in ('sash', 'casement', 'picture', 'slot', 'industrial', 'french'): o['shape'] = 'flat'
        elif k == 'open': o['shape'] = st.arch if st.arch != 'flat' else 'flat'
        else: o['shape'] = st.arch
    return o


# ------------------------------------------------------------------ fitted openings
def _splayed(P, sp):
    return geo.offset2(P, sp)


def window(g, st, o, depth):
    """Dress a window opening in wall space. o: x, w, h, sill, shape."""
    x, w, h, y0, shape = o['x'], o['w'], o['h'], o['sill'], o['shape']; kind = o.get('style', st.window)
    fr, tr, me = st.m('frame'), st.m('trim'), st.m('metal'); z = -min(o.get('reveal', st.reveal), depth - 0.03)
    P = E.outline(shape, w, h, x, y0, bottom=o.get('bottom')); gl = o.get('glass', _glass(st))
    if isinstance(gl, str): gl = Mt.image(gl, 0.2, e=o.get('glow', 1.5), nocast=True, noemit=True)
    cols, rows = o.get('bars', st.bars); cas = st.casing
    x0, x1, y1 = x - w / 2, x + w / 2, y0 + h
    if kind == 'gothic':
        sp = o.get('splay', 0.0)
        if sp:
            # splayed reveal: the opening widens toward the room, with a sloping sill
            Q = _splayed(P, sp); E.surround(g, tr, E.open_path(Q, Q[:, 1].min()), cas * 0.7, 0.1, 0, 'gothic')
            E.reveal(g, tr, Q, 0, z + 0.08, splay=sp)
            E.reveal(g, tr, P, z + 0.08, -depth)
            # a second order of moulding halfway down the splay
            E.surround(g, tr, E.open_path(geo.offset2(P, sp * 0.5 - 0.03), y0 - sp * 0.5 + 0.03), 0.08, 0.07, (z + 0.08) * 0.5, 'chamfer')
        else:
            E.surround(g, tr, P, cas, 0.12, 0, 'gothic', closed=True)
            g.box(tr, x0 - cas - 0.05, y0 - 0.14, -0.05, x1 + cas + 0.05, y0, 0.16, bev=0.03)
        E.surround(g, tr, geo.offset2(P, -0.02), 0.14, 0.1, z + 0.02, 'gothic', closed=True)
        L = E.tracery(g, tr, x, y0, w, h, z, o.get('lights'), iron=me)
        gz = o.get('glazing', None if o.get('glass') else st.get('glazing'))
        if gz:
            o['glazing'] = gz; deep = gz == 'stained'
            # stained glass stops the sun and lights the room in its own colours; pale glass lets daylight through
            gl = Mt.image(f"art:glazing:{gz}|{w:.2f}|{h:.2f}|{L['n']}|{o.get('seed', 0)}", 1.0, e=o.get('glow', 4.0 if deep else 1.6), mode='emissive',
                          glaze=o.get('spill', 5.0 if deep else 0.0), **({} if deep else dict(nocast=True, noemit=True)))
            E.pane(g, gl, P, z - 0.02)
        else: E.pane(g, gl, P, z - 0.02, 0.5625 if isinstance(o.get('glass'), str) else None)
        return
    if kind in ('port', 'round'):
        E.surround(g, fr, P, max(cas, 0.08), 0.06, 0, 'chamfer', closed=True); E.surround(g, fr, geo.offset2(P, -0.05), 0.06, 0.05, z, 'chamfer', closed=True)
        E.pane(g, gl, P, z); return
    if shape != 'flat':
        E.surround(g, tr, E.open_path(P, y0), cas or 0.15, 0.06, 0, 'classic' if kind != 'slit' else 'chamfer')
        g.box(tr, x0 - (cas or 0.15) - 0.06, y0 - 0.1, -depth * 0.5, x1 + (cas or 0.15) + 0.06, y0, 0.1, bev=0.015)
        if kind == 'slit':
            for i in range(1, 3): g.rod(me, (x0 + w * i / 3, y0, z), (x0 + w * i / 3, y1 - 0.05, z), 0.015)
            if o.get('glass'): E.pane(g, gl, P, z - 0.03)
            return
        sp = y0 + E.springline(shape, w, h)
        E.glazing(g, fr, gl, x0, y0, x1, sp, z, cols, max(1, rows - 1))
        hd = E.head(shape, w) + [x, sp]; E.pane(g, gl, hd, z)
        for a in (0.25, 0.5, 0.75): q = hd[int(a * (len(hd) - 1))]; g.beam(fr, (x, sp, z), (q[0], q[1], z), 0.025, 0.03, up=(0, 0, 1))
        return
    # rectangular
    if kind == 'sash':
        mid = y0 + h / 2; r2 = max(1, rows // 2)
        E.glazing(g, fr, gl, x0 + 0.03, y0 + 0.03, x1 - 0.03, mid + 0.02, z + 0.03, cols, r2)
        E.glazing(g, fr, gl, x0 + 0.03, mid - 0.02, x1 - 0.03, y1 - 0.03, z - 0.025, cols, r2)
        g.box(me, x - 0.03, mid + 0.02, z + 0.04, x + 0.03, mid + 0.035, z + 0.06, bev=0.003)
    elif kind in ('french', 'casement'):
        tr_y = y1 - (0.45 if kind == 'french' and h > 2.2 else 0)
        n = 2 if w > 0.9 else 1
        for i in range(n): E.glazing(g, fr, gl, x0 + 0.03 + i * (w - 0.06) / n, y0 + 0.03, x0 + 0.03 + (i + 1) * (w - 0.06) / n, tr_y - (0.03 if tr_y == y1 else 0), z, max(1, cols // n) if kind == 'casement' else 1 if n == 2 else cols, rows, bar=0.025)
        if tr_y < y1: E.glazing(g, fr, gl, x0 + 0.03, tr_y, x1 - 0.03, y1 - 0.03, z, cols, 1)
    else: E.glazing(g, fr, gl, x0 + 0.03, y0 + 0.03, x1 - 0.03, y1 - 0.03, z, cols, rows, t=0.04, bar=0.03 if kind == 'industrial' else 0.04)
    for a, b, c, d in ((x0, y0, x0 + 0.035, y1), (x1 - 0.035, y0, x1, y1), (x0, y1 - 0.035, x1, y1), (x0, y0, x1, y0 + 0.035)): g.box(fr, a, b, z - 0.06, c, d, z + 0.065, bev=0.004)
    if cas >= 0.06:
        E.surround(g, tr, E.open_path(P, y0), cas, 0.025, 0, 'classic' if cas > 0.08 else 'plain')
        g.box(st.m('sill') or tr, x0 - cas - 0.03, y0 - 0.03, z, x1 + cas + 0.03, y0 + 0.005, 0.06, bev=0.008)       # stool
        g.box(tr, x0 - cas * 0.8, y0 - 0.13, 0, x1 + cas * 0.8, y0 - 0.03, 0.018, bev=0.005)                        # apron
        if kind == 'french' or o.get('pediment'): E.moulding(g, tr, 'crown', x0 - cas - 0.08, x1 + cas + 0.08, y1 + cas + 0.14, 0, 0.8)
    elif cas > 0: E.surround(g, tr, P, cas, 0.012, 0, 'plain', closed=True)
    if o.get('curtains', st.curtains) and o.get('inside', True):
        cm = o.get('curtain') or Mt.surface(o.get('curtain_fabric', 'fabric_linen'), recolor=o.get('curtain_color', '#b8ab94'), side='double', scatter=o.get('curtain_scatter', 0.25 if 'velvet' in o.get('curtain_fabric', '') else 0.6))
        top = y1 + cas + 0.12
        if o.get('H'): top = min(top, o['H'] - (0.36 if st.crown == 'crown2' else 0.2 if st.crown else 0.08))
        o['curtain_w'] = curtains(g, cm, x, w, max(top, y1 + 0.04), me, sheer=o.get('sheer', False), limit=o.get('limit', 9), seed=int(abs(x) * 10) + 3, tie=o.get('tie'), **o.get('curtain_opts', {}))


def curtain_panel(w, h, seed=0, folds=None, depth=0.05, pool=0.0, sway=0.0, tie=None, res=1.0):
    """A hung curtain in xy from y=h down to y=0: uneven pleats that wander, merge and open toward the hem.
    tie=(height, side) gathers the cloth toward that side at that height."""
    R = np.random.default_rng(seed); folds = folds or max(3, round(w / 0.12))
    nx, ny = max(8, int(folds * 8 * res)), max(10, int(h / (0.07 if tie else 0.12) * res))
    u, v = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1))
    knots = np.r_[0, np.cumsum(R.uniform(0.6, 1.45, folds))]; knots /= knots[-1]
    ph0 = np.interp(u[0], knots, np.arange(folds + 1)) * TAU
    amp = np.interp(u[0], knots, R.uniform(0.65, 1.3, folds + 1))
    fall = 1 - v
    drift = (geo.fbm(np.stack([u * 2.5 + seed, v * 1.3, u * 0 + 0.3], -1), 2, seed) - 0.5) * 6.0 * fall ** 0.7
    ph = ph0[None] + drift
    prof = np.sin(ph + 0.6 * np.sin(ph)) + 0.18 * np.sin(2 * ph + 0.8)
    z = prof * depth * amp[None] * (0.7 + 0.5 * fall)
    z += (geo.fbm(np.stack([u * 6, v * 4, u * 0 + 1.7], -1), 3, seed + 9) - 0.5) * depth * 1.0 * fall
    x = (u - 0.5) * w * (1 + 0.05 * fall ** 1.5) + 0.1 * depth * np.cos(ph) * fall + sway * fall ** 1.5
    y = v * h
    if tie:
        ty, side = tie; tv = ty / h; anchor = side * w / 2
        above = np.clip((v - tv) / (1 - tv), 0, 1); below = np.clip((tv - v) / tv, 0, 1)
        # the free edge sweeps down in a catenary to the tie, then flares gently to the floor
        sweep = 1 - (1 - above) ** 1.8
        k = np.where(v > tv, TIE_K + (1 - TIE_K) * (0.55 * sweep + 0.45 * above ** 1.2), TIE_K + 0.2 * (1 - (1 - below) ** 2))
        inner = (0.5 - side * (u - 0.5))                       # 0 at the anchored edge, 1 at the free edge
        x = anchor + (x - anchor) * k
        squeeze = 1 - k
        z = z * (1 + 0.25 * squeeze) * np.where(v > tv, 1.0, 0.9) + 0.03 * squeeze * np.sin(inner * PI)
        # cloth pulled sideways rides up on the free edge
        y = y + inner ** 2 * 0.05 * np.clip(below, 0, 1) * (v < tv)
    if pool:
        k = np.clip(1 - y / 0.2, 0, 1) ** 2; z = z + k * pool
    return geo.grid(np.stack([x, y, z], -1), np.stack([u * w * 2.0, v * h], -1))


TIE_K = 0.34


def curtains(g, m, x, w, top, rod=None, y0=0.012, cover=0.12, z=0.14, sheer=False, limit=9.0, seed=3, tie=None, sheer_y=None, reach=None):
    """Rod, rings and two drawn-back curtains. `tie` gathers them at that height; `sheer` adds voile behind
    (True across the window, 'side' at its edges). Returns the full width they occupy."""
    rod = rod or Mt.surface('metal_brass'); cw = (0.42 if tie else 0.28) + w * cover
    reach = reach if reach is not None else (0.26 if tie else cw * 0.75)
    ext = max(w / 2 + 0.1, min(w / 2 + reach, limit - abs(x) - 0.12))
    g.rod(rod, (x - ext - 0.04, top, z), (x + ext + 0.04, top, z), 0.013, 10)
    for s in (-1, 1):
        g.ball(rod, x + s * (ext + 0.06), top, z, 0.026, 10); g.rod(rod, (x + s * (ext - 0.03), top, 0), (x + s * (ext - 0.03), top, z), 0.008)
        cx = x + s * (ext - cw / 2 - 0.02)
        c = curtain_panel(cw, top - y0 - 0.03, seed + s, sway=-s * 0.02, pool=0.01 if y0 < 0.05 else 0, tie=(tie, s) if tie else None)
        g.add(m, c, T(cx, y0, z), lit='vertex')
        if tie:
            # a band of the same cloth hugging the gathered bundle
            near = c.P[np.abs(c.P[:, 1] - tie) < 0.06]
            lo, hi = near.min(0), near.max(0); mid = (lo + hi) / 2; rx, rz = (hi[0] - lo[0]) / 2 + 0.008, (hi[2] - lo[2]) / 2 + 0.008
            a = np.linspace(0, TAU, 21); ring = [(cx + mid[0] + math.cos(t) * rx, y0 + tie + 0.02 * math.cos(t) * s, z + mid[2] + math.sin(t) * rz) for t in a]
            g.add(m, geo.tube(ring, 0.016, 6, caps=False), lit='vertex')
            g.rod(rod, (cx + mid[0] + s * rx * 0.8, y0 + tie, 0), (cx + mid[0] + s * rx * 0.8, y0 + tie, z), 0.007, 6)
        n = max(3, round(cw / 0.12))
        for i in range(n + 1): g.torus(rod, cx + (i / n - 0.5) * cw, top - 0.008, z, 0.022, 0.004, 8, 4, axis='x')
    if sheer:
        sm = Mt.surface('fabric_linen', recolor='#d8d4cc', side='double', scatter=1.0, sheer=0.4)
        full = sheer is True or sheer == 'full'; sw = w * 0.5 + 0.1 if full else w * 0.22
        sb = sheer_y if sheer_y is not None else y0 + 0.03
        for s in (-1, 1):
            g.add(sm, curtain_panel(sw, top - sb - 0.05, seed + 7 + s, max(3, int(sw * 10)), 0.018, res=0.7), T(x + s * (w / 2 - sw / 2 + 0.1), sb, z - 0.09), lit='vertex')
    return 2 * ext


def door(g, st, o, depth):
    x, w, h, shape = o['x'], o['w'], o['h'], o['shape']; kind = o.get('style', st.door)
    fr, tr, me, dm = st.m('frame'), st.m('trim'), st.m('metal'), st.m('door'); cas = st.casing; op = o.get('open', 0.0)
    P = E.outline(shape, w, h, x, 0); z = -min(depth / 2, o.get('reveal', 0.12 if depth < 0.5 else depth * 0.4))
    if kind in ('hatch', 'slide'): return hatch(g, st, o, depth)
    ck = 'gothic' if kind == 'gothic' else 'chamfer' if kind == 'plank' else 'classic' if cas > 0.08 else 'plain'
    if cas > 0:
        E.surround(g, tr, E.open_path(P, 0), cas, 0.15 if ck == 'gothic' else 0.08 if ck == 'chamfer' else 0.03, 0, ck)
        if ck == 'classic':
            for s in (-1, 1): g.box(tr, x + s * w / 2, 0, 0, x + s * (w / 2 + cas + 0.01), 0.26, 0.04, bev=0.006)
        if kind == 'grand' or o.get('pediment'):
            if shape == 'flat': E.moulding(g, tr, 'cornice', x - w / 2 - cas - 0.1, x + w / 2 + cas + 0.1, h + cas + 0.3, 0, 0.5); g.box(tr, x - w / 2 - cas, h + cas, 0, x + w / 2 + cas, h + cas + 0.06, 0.03)
    if o.get('leaf', True) is False: return
    lh = h if shape == 'flat' else E.springline(shape, w, h)
    if shape != 'flat':
        hd = E.head(shape, w) ; hd = hd * [1, (h - lh) / max(hd[:, 1].max(), 1e-6)] + [x, lh]
        g.add(dm if kind in ('plank', 'gothic') else tr, geo.extrude(hd, 0.06, z0=z - 0.03))
    # lining and stops
    if shape == 'flat':
        for s in (-1, 1): g.box(fr, x + s * w / 2, 0, -depth, x + s * (w / 2 - 0.02), h, 0, bev=0.003); g.box(fr, x + s * (w / 2 - 0.02), 0, z - 0.06, x + s * (w / 2 - 0.035), h, z - 0.025, bev=0.003)
        g.box(fr, x - w / 2, h - 0.02, -depth, x + w / 2, h, 0, bev=0.003)
    n = 2 if (w > 1.3 or o.get('double')) else 1; lw = (w - 0.04) / n
    for i in range(n):
        s = 1 if i == 0 else -1; hinge = x - s * (w / 2 - 0.02)
        M = T(hinge, 0.005, z) @ Ry(-s * op * 1.6) @ (geo.Sc(-1, 1, 1) if s < 0 else np.eye(4))
        with g.at(m=M): E.door_leaf(g, dm, me, lw - 0.004, lh - 0.03, kind, 0.07 if kind in ('plank', 'gothic') else 0.045)


def hatch(g, st, o, depth):
    x, w, h = o['x'], o['w'], o['h']; fr, dm, ac = st.m('frame'), st.m('door'), st.m('accent'); op = o.get('open', 0.0)
    P = E.outline(o['shape'], w, h, x, 0, bottom=o.get('bottom'))
    E.surround(g, fr, E.open_path(P, 0) if not o.get('bottom') else P, st.casing, 0.1, 0, 'chamfer', closed=bool(o.get('bottom')))
    E.surround(g, fr, geo.offset2(P, -0.06) if o.get('bottom') else E.open_path(geo.offset2(P, -0.06), geo.offset2(P, -0.06)[:, 1].min()), 0.07, 0.08, -depth / 2 - 0.04, 'chamfer', closed=bool(o.get('bottom')))
    if o.get('leaf', True) is not False:
        from shapely.geometry import Polygon as Pg, box as B
        for s in (-1, 1):
            half = Pg(P).intersection(B(x if s > 0 else x - w, -1, x + w if s > 0 else x, h + 1))
            if half.is_empty: continue
            q = np.array(half.exterior.coords)[:-1] + [s * op * w / 2, 0]
            g.add(dm, geo.extrude(q, 0.08, bev=0.015, z0=-depth / 2 - 0.04))
            if op < 0.5:
                cx = x + s * (w / 4 + op * w / 2)
                K.plate(g, fr, cx, h * 0.62, w * 0.22, h * 0.3, 0.02, -depth / 2 + 0.04, c=0.05); K.plate(g, ac, cx, h * 0.2, w * 0.3, 0.08, 0.015, -depth / 2 + 0.04)
    if o.get('style', st.door) == 'hatch':
        K.plate(g, fr, x + w / 2 + st.casing + 0.2, 1.3, 0.16, 0.24, 0.04, 0, c=0.02)
        g.box(Mt.glow('#ff5030' if op == 0 else '#40ff90', 4, noemit=True), x + w / 2 + st.casing + 0.16, 1.33, 0.04, x + w / 2 + st.casing + 0.24, 1.38, 0.045, bev=0)


def arch_(g, st, o, depth):
    """An open archway with moulded archivolt and imposts."""
    st = _style(st) if isinstance(st, str) else st
    x, w, h = o.get('x', 0), o['w'], o['h']; shape = o.get('shape', st.arch); tr = st.m('trim'); cas = max(st.casing, 0.1)
    P = E.outline(shape, w, h, x, 0); ck = 'gothic' if shape == 'pointed' else 'chamfer' if shape in ('chamfer', 'rounded') else 'classic'
    E.surround(g, tr, E.open_path(P, 0), cas, cas * 0.5, 0, ck)
    if shape in ('round', 'pointed', 'segment'):
        sp = E.springline(shape, w, h)
        for s in (-1, 1): g.box(tr, x + s * (w / 2 - 0.04), sp - 0.12, -depth, x + s * (w / 2 + cas + 0.05), sp, cas * 0.5 + 0.04, bev=0.02); g.box(tr, x + s * (w / 2 - 0.03), 0, -depth, x + s * (w / 2 + cas + 0.04), 0.3, cas * 0.5 + 0.03, bev=0.02)
        if shape == 'round': g.add(tr, geo.extrude([(x - 0.12, h - 0.05), (x + 0.12, h - 0.05), (x + 0.17, h + cas + 0.08), (x - 0.17, h + cas + 0.08)], cas * 0.5 + 0.06, bev=0.015))


# ------------------------------------------------------------------ walls
def wall(g, st, length, h, openings=(), depth=None, outside=False, top=None, seed=0, trim=True, back=False):
    """Build one wall in the current frame, centred on x=0, face at z=0, body toward -z."""
    st = _style(st) if isinstance(st, str) else st; depth = depth or st.thick; hw = length / 2
    wm, tr = st.m('wall'), st.m('trim'); R = random.Random(seed)
    ops = [_opening(o, st, i, h) for i, o in enumerate(openings)]
    holes = []
    for o in ops:
        o.setdefault('x', 0.0); o['H'] = h; o['limit'] = hw
        if o['shape'] in ('chamfer', 'rounded') and o['kind'] == 'window': o.setdefault('bottom', min(o['w'], o['h']) * 0.18)
        o['poly'] = o.pop('custom') if 'custom' in o else E.outline(o['shape'], o['w'], o['h'], o['x'], o['sill'], bottom=o.get('bottom'))
        if o['kind'] == 'window' and o.get('style', st.window) == 'gothic': o.setdefault('splay', st.get('splay') or 0.0)
        else: o.pop('splay', None)
        holes.append(_splayed(o['poly'], o['splay']) if o.get('splay') else o['poly'])
    off = float(g.w(0, 0, 0)[[0, 2]].sum())
    wsk = st.wainscot if st.m('wainscot') is not None and top is None else 0
    if wsk:
        E.face(g, st.m('wainscot'), -hw, hw, 0, wsk, holes, 0, off=off); E.face(g, wm, -hw, hw, wsk, h, holes, 0, off=off)
    else: E.face(g, wm, -hw, hw, 0, h, holes, 0, off=off, top=top)
    if back: E.face(g, st.m('outside') or wm, -hw - (depth if outside else 0), hw + (depth if outside else 0), 0, h, holes, -depth, back=True, off=off)
    for o in ops:
        k = o['kind']; P = o['poly']; floor = o['sill'] <= 1e-3
        rv = tr if k in ('door', 'window') and st.window in ('sash', 'french') else wm
        if k == 'niche':
            d = o.get('depth', min(0.4, depth)); E.reveal(g, wm, P, 0, -d); g.add(wm, geo.cap(P, -d)); E.surround(g, tr, P, max(st.casing, 0.08) * 0.7, 0.05, 0, 'gothic' if o['shape'] == 'pointed' else 'classic', True); continue
        if not o.get('splay'): E.reveal(g, rv, P, 0, -depth, skip_bottom=floor)
        if floor: g.box(st.m('floor'), o['x'] - o['w'] / 2, -0.05, -depth, o['x'] + o['w'] / 2, 0.0, 0, bev=0)
        if k == 'window': window(g, st, o, depth)
        elif k in ('door', 'hatch'): door(g, st, o, depth)
        elif k == 'arch': arch_(g, st, o, depth)
    if not trim: return ops
    pad = st.casing
    cut = lambda y0, y1: [(o['x'] - o['w'] / 2 - pad - o.get('splay', 0), o['x'] + o['w'] / 2 + pad + o.get('splay', 0)) for o in ops if o['sill'] - o.get('splay', 0) < y1 and o['sill'] + o['h'] > y0]
    if st.skirt:
        if st.skirt == 'glowline':
            for a, b in E.spans(-hw, hw, cut(0, 0.1)): g.box(Mt.glow('#bfe0ff', 3), a, 0.02, 0, b, 0.05, 0.01, bev=0)
        else:
            for a, b in E.spans(-hw, hw, cut(0, 0.2)): E.moulding(g, tr, st.skirt, a, b)
    if st.crown and top is None: E.moulding(g, tr if st.crown not in ('crown', 'crown2', 'cove') or st.name == 'baroque' else (st.m('ceiling') or tr), st.crown, -hw, hw, h, caps=False)
    ry = wsk or st.get('rail_y') or (min(o['sill'] - o.get('splay', 0) for o in ops if o['kind'] == 'window') - 0.2 if st.rail == 'string' and any(o['kind'] == 'window' for o in ops) else 0)
    if st.rail and ry > 0.3:
        for a, b in E.spans(-hw, hw, cut(ry - 0.1, ry + 0.1)): E.moulding(g, tr, st.rail, a, b, ry)
    if st.get('picture_rail') and top is None:
        py = h - st.picture_rail
        for a, b in E.spans(-hw, hw, [(o['x'] - o['w'] / 2 - pad, o['x'] + o['w'] / 2 + pad) for o in ops if o['sill'] + o['h'] + pad > py - 0.05]): E.moulding(g, tr, 'rail', a, b, py, 0, 0.6)
    if st.panels == 'raised' and wsk:
        for a, b in E.spans(-hw, hw, cut(0, wsk)):
            n = int((b - a - 0.1) / 0.7)
            for i in range(n):
                pw = (b - a - 0.1) / n; x = a + 0.05 + i * pw
                E.surround(g, st.m('wainscot'), geo.rrect(pw - 0.16, wsk - 0.5, 0, cx=x + pw / 2, cy=0.3 + (wsk - 0.42) / 2 + 0.02), 0.035, 0.015, 0, 'classic', True)
    if st.panels == 'arcade' and ry > 1.6:
        # blind arcading below the string course, bay by bay
        piers = [(x - 0.4, x + 0.4) for x in (getattr(g, '_piers', None) or (-hw, hw))]
        y0_ = st.get('arcade_y') or 0.56; ah_ = ry - 0.18 - y0_
        for a, b in E.spans(-hw + 0.3, hw - 0.3, cut(0, ry) + piers):
            if b - a > 0.8 and ah_ > 0.8: E.arcade(g, tr, a + 0.03, b - 0.03, y0_, ah_, st.get('arcade_pitch') or 0.75, 0.1, back=st.m('recess') or wm, shaft=st.m('shaft'), lit='lightmap')
    if st.panels == 'tech':
        for a, b in E.spans(-hw, hw, cut(0, h)):
            if b - a > 0.5: E.tech_panels(g, wm, tr, a, b, 0.2, h - 0.1, R.randrange(999), accent=st.m('accent'))
    return ops


# ------------------------------------------------------------------ rooms
def room(s, footprint, height=3.0, style=None, openings=(), y=0.0, thickness=None, damage=0.0, decay=None, mats=None, ceiling=True, floor=True,
         skip=(), outside=False, lights=True, **opts):
    """Enclose a footprint with walls, floor, ceiling, trim and fitted openings. Returns a Room."""
    st = _style(style or getattr(s, 'style', 'modern'), mats, **opts)
    if decay is not None: st['age'] = decay; st['mats'] = {k: ((v, dict(wear=round(decay * 0.8, 2), dirt=round(decay, 2))) if isinstance(v, str) else (v[0], dict(v[1], wear=round(decay * 0.8, 2), dirt=round(decay, 2))) if isinstance(v, (tuple, list)) else v) for k, v in st['mats'].items()}
    P = _footprint(footprint); r = Room(s, P, height, y, st); th = thickness or st.thick; r.thick = th
    R = random.Random(s.rng.random())
    for i in range(len(P)): r.walls.append(Wall(s, P[i], P[(i + 1) % len(P)], height, y, i))
    per = {w.i: [] for w in r.walls}; nd = nw = 0
    for o in openings:
        o = dict(o)
        if 'wall' in o: w = r.walls[o['wall']] if isinstance(o['wall'], int) else r.side(o['wall']); x = o.get('x', 0.0)
        else: w, x = r.wall(*o['at'])
        win = o.get('kind') == 'window'
        o = _opening(o, st, nw if win else nd, height); nw += win; nd += not win
        o['x'] = float(np.clip(x, -w.half + o['w'] / 2 + 0.05, w.half - o['w'] / 2 - 0.05)) if w.length > o['w'] + 0.1 else 0.0
        per[w.i].append(o)
    if damage > 0:
        for w in r.walls:
            if w.length > 3 and R.random() < damage * 0.8:
                bw = min(w.length * 0.5, 1.5 + damage * 3); bx = R.uniform(-w.half + bw / 2 + 0.3, w.half - bw / 2 - 0.3)
                if all(abs(bx - o['x']) > (bw + o['w']) / 2 + 0.3 for o in per[w.i]): per[w.i].append(dict(kind='breach', id=f'breach{w.i}', x=bx, w=bw, h=min(height * 0.8, bw * 1.1), sill=R.uniform(0, 0.6), shape='flat'))
    ck = st.ceiling if ceiling is True else ceiling
    rect = len(P) == 4 and abs(Polygon(P).area - np.prod(r.hi - r.lo)) < 1e-3
    if ck in ('ribbed', 'groin', 'barrel') and not rect: ck = 'flat'
    bays = []
    if ck in ('ribbed', 'groin', 'barrel'):
        (x0, z0), (x1, z1) = r.lo, r.hi; alongx = x1 - x0 > z1 - z0; L, Wd = (x1 - x0, z1 - z0) if alongx else (z1 - z0, x1 - x0)
        n = 1 if ck == 'barrel' else st.get('bays') or max(1, round(L / max(min(Wd, st.bay * 1.3), st.bay * 0.8)))
        rise = st.get('rise') or (Wd / 2) * (1.25 if ck == 'ribbed' else 0.8 if ck == 'barrel' else 1.0); r.top = height + rise
        for i in range(n):
            a, b = i * L / n, (i + 1) * L / n
            bays.append((x0 + a, z0, x0 + b, z1) if alongx else (x0, z0 + a, x1, z0 + b))
    for w in r.walls:
        if w.i in skip or any(isinstance(k, str) and r.side(k) is w for k in skip): w.skipped = True; continue
        top = None
        if bays:
            # carry the wall up into the lunettes
            pts = [(-w.half, 0), (w.half, 0)]
            segs = []
            for b in bays:
                c = round(w.local((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)[0], 4); half = ((b[2] - b[0]) if abs(w.n[1]) > 0.5 else (b[3] - b[1])) / 2; segs.append((c, half))
            if ck == 'barrel':
                if abs(w.n[0 if alongx else 1]) > 0.5: segs = [(0, w.half)]
                else: segs = []
            arc = []
            for c, half in sorted(set(segs), reverse=True):
                u = np.linspace(half, -half, 33); arc += [(c + uu, height + float(E.arch_y(uu, half, r.top - height, ck == 'ribbed'))) for uu in u]
            if arc: top = pts + [(min(w.half, max(-w.half, a)), b) for a, b in arc]
        with w:
            ops = per[w.i]
            for o in ops:
                if o['kind'] == 'breach': o['custom'] = _jag(o, R)
            xs = []
            if st.pilasters and w.length > st.bay * 0.8:
                xs = sorted({round(w.local(b[0], b[1])[0], 3) for b in bays} | {round(w.local(b[2], b[3])[0], 3) for b in bays}) if bays else [-w.half + k * w.length / max(1, round(w.length / st.bay)) for k in range(max(1, round(w.length / st.bay)) + 1)]
            s._piers = xs
            built = wall(s, st, w.length, w.height, ops, th, outside, top, R.randrange(9999), back=outside)
            s._piers = None
            if xs:
                for x in xs:
                    if any(abs(x - o['x']) < o['w'] / 2 + o.get('splay', 0) + st.casing + 0.25 for o in built): continue
                    if st.column_kind == 'clustered': E.pilaster(s, st.m('column'), x, height, 0.5, 0.16, kind='shaft', cap=st.m('trim'))
                    else: E.pilaster(s, st.m('column'), float(np.clip(x, -w.half + 0.25, w.half - 0.25)), height - (1.0 if st.crown == 'entablature' else 0.3 if st.crown else 0), 0.45, 0.1, cap=st.m('trim'))
                    w.take(x, 0.6)
                    p = w.point(x, 0, 0.15); r.blocks.append([round(p[0] - 0.3, 2), round(p[2] - 0.3, 2), round(p[0] + 0.3, 2), round(p[2] + 0.3, 2)])
        for o in built:
            p = w.point(o['x'], 0, 0); o['at'] = [round(float(p[0]), 3), round(float(p[2]), 3)]; o['wall'] = w; o['pad'] = max(st.casing * 2 + o.get('splay', 0) * 2, o.get('curtain_w', 0) - o['w'])
            w.openings.append(o); w.take(o['x'], o['w'] + st.casing * 2)
            if o['kind'] != 'breach': r.openings.append(o)
            c = w.point(o['x'], o['sill'] + o['h'] / 2, 0)
            if o['kind'] == 'window' and hasattr(s, 'portal'): s.portal(c, (w.n[0], 0, w.n[1]), (o['w'], o['h']), **({'stained': True} if isinstance(o.get('glass'), str) or o.get('glazing') == 'stained' else {}))
            if o['kind'] == 'breach': rubble(s, st.m('wall'), *w.point(o['x'], 0, 0.6)[[0, 2]], r=o['w'] * 0.7, n=int(20 + 40 * damage), y=y, seed=R.randrange(999))
        # collision
        with w:
            for a, b in E.spans(-w.half, w.half, [(o['x'] - o['w'] / 2, o['x'] + o['w'] / 2) for o in built if o['sill'] < 0.3 and (o['kind'] in ('open', 'arch', 'breach') or o.get('open') or o.get('leaf') is False)]):
                s.collider(a, 0, -th, b, height, 0)
    # fill the corners between walls so that sunlight cannot leak through the joints
    for i, w in enumerate(r.walls):
        v = r.walls[(i + 1) % len(r.walls)]
        if w.skipped or v.skipped or w.n @ v.n > 0.95: continue
        d = w.n + v.n; c = A(w.b) - d * th * 0.5 - d * 0.02
        if Polygon(P).contains(Point(*c)): continue
        s.box(st.m('wall'), c[0] - th * 0.45, y, c[1] - th * 0.45, c[0] + th * 0.45, y + height, c[1] + th * 0.45, bev=0, lit='vertex')
    if floor: s.poly(st.m('floor'), P, y, lit='lightmap')
    cm = st.m('ceiling') or st.m('wall'); (x0, z0), (x1, z1) = r.lo, r.hi; yc = y + height
    if bays:
        for i, b in enumerate(bays): E.vault(s, cm, *b, yc, r.top - height, ck, st.m('trim'), edges='nsew' if i == 0 else ('nse' if alongx else 'sew'), tiercerons=bool(st.get('tiercerons')), boss=st.m('boss'))
    elif ck:
        s.poly(cm, P, yc, down=True, lit='lightmap')
        if st.get('rose') and ck == 'flat':
            R_ = min(0.45, float(min(r.hi - r.lo)) * 0.08); pr = [(R_, 0), (R_ * 0.95, 0.012), (R_ * 0.85, 0.012), (R_ * 0.8, 0.03), (R_ * 0.7, 0.03), (R_ * 0.62, 0.018), (R_ * 0.4, 0.03), (R_ * 0.3, 0.05), (R_ * 0.15, 0.05), (0, 0.07)]
            s.lathe(cm, r.center[0], yc, r.center[1], pr, 40, axis='-y')
            for x_, z_, a_ in K.ring(16, R_ * 0.52): s.ball(cm, r.center[0] + x_, yc - 0.025, r.center[1] + z_, R_ * 0.07, 8, sy=0.5)
        if rect and ck == 'coffered': E.coffers(s, st.m('trim') if st.name != 'brutalist' else cm, x0, z0, x1, z1, yc, 1.6 if st.name != 'brutalist' else 1.2, 0.22, 0.25 if st.name != 'brutalist' else 0.4)
        if rect and ck == 'beams': E.beams(s, st.m('frame') if st.name != 'temple' else st.m('trim'), x0, z0, x1, z1, yc, 1.4 if st.name != 'temple' else 2.5, 0.22 if st.name != 'temple' else 0.6, 0.3 if st.name != 'temple' else 0.5)
        if rect and ck == 'services': services(s, st, x0, z0, x1, z1, yc, R.randrange(999), lights)
        if rect and ck == 'cove':
            for i in range(max(1, int((x1 - x0) / 2))):
                xx = x0 + (i + 0.5) * (x1 - x0) / max(1, int((x1 - x0) / 2)); s.box(Mt.glow('#e8f0ff', 5), xx - 0.15, yc - 0.01, z0 + 0.6, xx + 0.15, yc, z1 - 0.6, bev=0)
    if outside:
        Q = geo.offset2(P, th); s.poly(st.m('outside') or cm, Q, y + r.top + 0.3)
        for i in range(len(Q)):
            a, b = Q[i], Q[(i + 1) % len(Q)]; s.wallq(st.m('outside') or cm, b[0], b[1], a[0], a[1], yc, y + r.top + 0.3)
    if hasattr(s, 'rooms'):
        s.rooms.append(r)
        if s.play is None: s.play = list(r.bounds)
        else: s.play = [*np.minimum(s.play[:3], r.bounds[:3]), *np.maximum(s.play[3:], r.bounds[3:])]
        s.probe((r.center[0], y + min(1.6, height / 2), r.center[1]), r.bounds)
    return r


def _jag(o, R, n=22):
    cx, cy, rx, ry = o['x'], o['sill'] + o['h'] / 2, o['w'] / 2, o['h'] / 2; pts = []
    for i in range(n):
        a = i * TAU / n; k = R.uniform(0.72, 1.12); pts.append((cx + math.cos(a) * rx * k, max(0.0 if o['sill'] < 0.3 else 0.2, cy + math.sin(a) * ry * k)))
    return geo.ccw(np.array(Polygon(pts).buffer(0).exterior.coords)[:-1])


def rubble(g, m, x, z, r=1.5, n=30, y=0.0, size=0.25, seed=0):
    R = random.Random(seed); ms = []
    base = [geo.displace(geo.rbox(1, 0.7, 0.8, 0.12, 1, sub=0.5), 0.12, 1.5, k) for k in range(4)]
    for i in range(n):
        a = R.uniform(0, TAU); d = r * R.random() ** 0.8; k = size * R.uniform(0.3, 1.4) * (1.2 - d / r * 0.6)
        ms.append(base[i % 4].xf(xf(x + math.cos(a) * d, y + k * 0.2 + (1 - d / r) * size * 0.5 * R.random(), z + math.sin(a) * d, R.uniform(0, TAU), R.uniform(-0.6, 0.6), R.uniform(-0.6, 0.6), k)))
    g.add(m, join(ms))


def services(g, st, x0, z0, x1, z1, y, seed=0, lights=True):
    """Exposed pipes, ducts, trays and strip lights under a ceiling."""
    R = random.Random(seed); alongx = x1 - x0 > z1 - z0; me, tr, ac = st.m('metal'), st.m('trim'), st.m('accent')
    L, Wd = (x1 - x0, z1 - z0) if alongx else (z1 - z0, x1 - x0)
    with g.at((x0 + x1) / 2, y, (z0 + z1) / 2, PI / 2 if alongx else 0):
        E.duct(g, me, (-Wd * 0.22, -0.32, -L / 2), (-Wd * 0.22, -0.32, L / 2))
        E.pipes(g, [me, ac, tr], [(Wd * 0.25, -0.2, -L / 2), (Wd * 0.25, -0.2, L / 2)], 4, 0.045)
        E.tray(g, tr, (Wd * 0.02, -0.45, -L / 2), (Wd * 0.02, -0.45, L / 2), 0.4, seed)
        n = max(1, int(L / 3))
        for i in range(n + 1): z = -L / 2 + i * L / n; g.box(tr, -Wd / 2, -0.12, z - 0.08, Wd / 2, 0, z + 0.08, bev=0.01)
        if lights:
            for i in range(n):
                z = -L / 2 + (i + 0.5) * L / n
                for sx in (-0.38, 0.4):
                    g.box(tr, Wd * sx - 0.08, -0.62, z - 0.65, Wd * sx + 0.08, -0.55, z + 0.65, bev=0.01); g.box(Mt.glow('#dce8ff', 6, noemit=True), Wd * sx - 0.05, -0.63, z - 0.6, Wd * sx + 0.05, -0.62, z + 0.6, bev=0)
                    for e in (-0.5, 0.5): g.rod(me, (Wd * sx, -0.55, z + e), (Wd * sx, 0, z + e), 0.006)
                    g.light('tube', (Wd * sx, -0.7, z - 0.6), '#dce8ff', 9, to=(Wd * sx, -0.7, z + 0.6), dir=(0, -1, 0))


# ------------------------------------------------------------------ larger assemblies
def hall(s, footprint, height=8.0, style='gothic', bays=None, aisles=0.0, openings=None, windows=True, **k):
    """A long hall divided into bays. `aisles` (metres) adds arcades and lower side aisles."""
    st = _style(style, k.pop('mats', None)); P = _footprint(footprint); lo, hi = P.min(0), P.max(0)
    alongx = hi[0] - lo[0] > hi[1] - lo[1]; L, W = (hi - lo) if alongx else (hi - lo)[::-1]
    n = bays or max(1, round(L / st.bay)); c = (lo + hi) / 2; yaw = PI / 2 if alongx else 0.0
    F = xf(c[0], 0, c[1], yaw)   # hall space: x across, z along
    def W2(x, z): p = tp(F, (x, 0, z)); return (float(p[0]), float(p[2]))
    def rect(x0, z0, x1, z1): a, b = W2(x0, z0), W2(x1, z1); return [min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])]
    ops = list(openings or [])
    nw = W - 2 * aisles; bl = L / n
    auto = k.pop('auto_windows', openings is None); wopt = k.pop('window', {})
    if windows and auto:
        ww, wh, ws = st.win; ww = min(ww, bl * 0.5)
        for i in range(n):
            z = -L / 2 + (i + 0.5) * bl
            for sx in (-1, 1):
                hh = height if not aisles else height * 0.5
                sill = min(ws, hh * 0.3); ops.append(dict(kind='window', at=W2(sx * W / 2, z), w=ww, h=min(wh, hh - sill - 0.6), sill=sill, **wopt))
    if not aisles: return room(s, rect(-W / 2, -L / 2, W / 2, L / 2), height, st, ops, bays=n, **k)
    ah = height * 0.5; th = 0.8
    arc = [dict(kind='arch', at=W2(sx * nw / 2, -L / 2 + (i + 0.5) * bl), w=bl - 1.4, h=ah - 0.4, id=f'arcade{sx}_{i}') for i in range(n) for sx in (-1, 1)]
    inner = lambda o: abs(tp(np.linalg.inv(F), (o['at'][0], 0, o['at'][1]))[0]) < nw / 2 + 0.01
    cler = [dict(kind='window', at=a['at'], w=min(st.win[0], bl * 0.45), sill=ah + aisles * 0.7 + 0.6, h=max(1.5, height - ah - aisles * 0.7 - 0.8)) for a in arc] if windows and height - ah - aisles * 0.7 > 2.5 else []
    nave = room(s, rect(-nw / 2, -L / 2, nw / 2, L / 2), height, st, arc + cler + [o for o in ops if inner(o)], bays=n, thickness=th, **k)
    for sx in (-1, 1):
        x0, x1 = sorted((sx * (nw / 2 + th), sx * W / 2))
        side = room(s, rect(x0, -L / 2, x1, L / 2), ah, st, [o for o in ops if not inner(o) and (tp(np.linalg.inv(F), (o['at'][0], 0, o['at'][1]))[0] > 0) == (sx > 0)], bays=n,
                    skip=[i for i, w in enumerate(_probe_walls(s, rect(x0, -L / 2, x1, L / 2))) if abs(tp(np.linalg.inv(F), (w[0], 0, w[1]))[0] - sx * (nw / 2 + th)) < 0.01], pilasters=False)
        nave.openings += side.openings; nave.walls += [w for w in side.walls if not w.skipped]
    nave.footprint = P
    return nave


def _probe_walls(s, fp):
    P = footprint(fp); return [(P[i] + P[(i + 1) % len(P)]) / 2 for i in range(len(P))]


def backdrop(s, wall, image='art:view_city', dist=14.0, width=40.0, y=2.0, e=2.0, x=0.0, tint=None, span=1.6):
    """A distant view outside a wall: a gently curved unlit card that neither casts shadows nor lights the bake."""
    from .bake import _image
    im = _image(image)['c']; h = width * im.shape[0] / im.shape[1]
    m = Mt.backdrop(image, e, **({'color': tint} if tint is not None else {}))
    a = np.linspace(-span / 2, span / 2, 17); R = width / span
    P = np.array([[(x + math.sin(t) * R, y + v * h, -dist - R + math.cos(t) * R) for t in a] for v in (-0.5, 0.5)])
    UV = np.array([[(i / 16, v) for i in range(17)] for v in (0, 1)])
    with wall: s.add(m, geo.grid(P, UV), lit='none')
