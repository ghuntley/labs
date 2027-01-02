"""Coachwork: car bodies modelled in Blender from a handful of curves, then trimmed.
Nose toward +Z, driver on +X."""
import math
import numpy as np
from geo import *
import blend as B


def curve(pts):
    """Monotone cubic through [(x, y), ...]."""
    P = sorted(pts); X = np.array([p[0] for p in P], float); Y = np.array([p[1] for p in P], float)
    if len(X) == 1: return lambda x: float(Y[0])
    h = np.diff(X); d = np.diff(Y) / h; M = np.zeros_like(X)
    for i in range(1, len(X) - 1):
        if d[i - 1] * d[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; M[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    M[0], M[-1] = d[0], d[-1]
    def f(x):
        x = min(max(x, X[0]), X[-1]); i = min(np.searchsorted(X, x, 'right') - 1, len(X) - 2)
        t = (x - X[i]) / h[i]; t2, t3 = t * t, t * t * t
        return float((2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h[i] * M[i] + (-2 * t3 + 3 * t2) * Y[i + 1] + (t3 - t2) * h[i] * M[i + 1])
    return f


def fn(c): return c if callable(c) else (lambda x: c) if np.isscalar(c) else curve(c)
def mix(a, b, t): return a + (b - a) * t
def sm(a, b, x):
    t = min(1., max(0., (x - a) / (b - a))); return t * t * (3 - 2 * t)


R = lambda n: RECTS['atlas'][n]


class Car:
    """A body under construction. `paint` is a hex colour or a ('look_x',) livery."""
    def __init__(s, L, W, H, wr, zf, zr, top, wid, sill=.2, prof=None, crown=.04, paint='#888888', trim=('chrome', '#c8c8c8'),
                 lod=0, track=None, arch=.05, nose=(.06, 0), tail=(.06, 0), crease=None, deck=None, n=None, lean=(0, 0)):
        s.L, s.W, s.H, s.wr, s.zf, s.zr = L, W, H, wr, zf, zr
        s.top, s.wid, s.sill = fn(top), fn(wid), fn(sill)
        s.prof = prof or [(.0, .07), (.08, .035), (.3, .01), (.6, 0), (.82, .012), (.94, .035), (1., .07)]
        s.crown, s.paint, s.trim, s.lod = fn(crown), paint, trim, lod
        s.track = track or W / 2 - .17; s.arch = arch; s.nose, s.tail = nose, tail
        s.crease = crease; s.deckfn = deck; s.n = n or (14 if lod else 22); s.lean = lean
        s.m = Mesh(7); s.hl = L / 2; s.cuts = []; s.livery = isinstance(paint, tuple) and paint[0].startswith('look_')
        s.glass = ('clear', None); s.inner = ('vinyl', '#3a3430'); s.dark = ('matte', '#0e0e0e')
        s.wheels = [(sx * s.track, wr, z) for z in (zf, zr) for sx in (1, -1)]

    # ------------------------------------------------------------ paint
    def skin(s, v, n, t, spec=None):
        """Adds body panels in the car's finish."""
        spec = spec or s.paint
        if isinstance(spec, tuple) and spec[0].startswith('look_'):
            v, n, t = np.asarray(v), np.asarray(n), np.asarray(t)
            fc = v[t].mean(1); fnm = nrm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]))
            up = np.abs(fnm[:, 1]) > .62; end = ~up & (np.abs(fnm[:, 2]) > np.abs(fnm[:, 0]))
            for kind, sel in (('top', up), ('side', ~up & ~end), ('end', end)):
                tt = t[sel]
                if not len(tt): continue
                used, inv = np.unique(tt, return_inverse=True); p = v[used]
                if kind == 'top':
                    u = (p[:, 2] + s.hl) / s.L; vv = (1 - (p[:, 0] / s.W + .5)) * (420 / 1024) + .002
                else:
                    u = (p[:, 2] + s.hl) / s.L if kind == 'side' else .35 + p[:, 0] / s.L
                    vv = 1 - (1 - np.clip(p[:, 1] / s.H, 0, 1)) * (596 / 1024)
                with s.m.use(spec[0], spec[1] if len(spec) > 1 else None):
                    s.m.add(p, inv.reshape(-1, 3), n[used], np.c_[np.clip(u, .002, .998), np.clip(vv, .002, .998)])
        else:
            mat, c = spec if isinstance(spec, tuple) else ('carpaint', spec)
            with s.m.use(mat, c): s.m.add(v, t, n)

    def painted(s, build, spec=None):
        """Runs build(mesh) and gives the result the body finish."""
        t = Mesh(3); t.m('carpaint'); build(t)
        for mat, L in t.g.items():
            for v, n, uv, c, tt in L: s.skin(v, n, tt, spec)

    # ------------------------------------------------------------ hull
    def inset(s, f):
        P = s.prof; return float(np.interp(f, [p[0] for p in P], [p[1] for p in P]))

    def flank(s, z, f):
        b, t = s.sill(z), s.top(z); return np.array([s.wid(z) - s.inset(f), mix(b, t, f), z])

    def deck(s, z, u):
        """Point on the deck at fraction u from the shoulder (0) to the centre (1)."""
        e = s.flank(z, 1.); x = e[0] * (1 - u); y = e[1] + s.crown(z) * (1 - (1 - u) ** 2)
        if s.deckfn: y += s.deckfn(z, x, u)
        return np.array([x, y, z])

    def section(s, z):
        nu = 4 if s.lod else 6
        P = [s.flank(z, f) for f, _ in s.prof] + [s.deck(z, (i / nu) ** 1.0) for i in range(1, nu + 1)]
        return np.array(P)

    def hull(s, cuts=(), zs=None, levels=1, mat=None, slots=None, extra=()):
        """Builds the closed lower body, cuts it and adds it. cuts: [(solid, slot)]."""
        e = s.hl
        if zs is None:
            zs = list(np.linspace(-e, e, s.n))
            zs += [-e + .06, -e + .16, e - .06, e - .16] + list(extra)
        zs = sorted(set(round(z, 3) for z in zs))
        keep = [zs[0]]
        for z in zs[1:]:
            if z - keep[-1] > .04: keep.append(z)
            elif abs(z - e) < 1e-3: keep[-1] = z
        zs = keep
        rings = []
        for z in zs:
            S = s.section(z)
            # rake the ends
            for sg, ln in ((1, s.lean[0]), (-1, s.lean[1])):
                if ln:
                    k = sm(e - .5, e, z * sg); b, t = s.sill(z), s.top(z)
                    S[:, 2] += sg * ln * k * ((S[:, 1] - b) / max(t - b, .05) - .5)
            bot = [np.array([S[0, 0] - .04, S[0, 1] - .015, S[0, 2]]), np.array([0, S[0, 1] - .015, S[0, 2]])]
            half = np.array(bot[::-1] + list(S))
            rings.append(np.concatenate([half, half[-2:0:-1] * [-1, 1, 1]]))
        nf = len(s.prof); nh = len(half)
        def capr(ring, sg, bulge):
            c = ring.mean(0); c[0] = 0; out = []
            for k, d in ((.93, .6), (.75, .95), (.45, 1.), (.1, 1.)):
                q = c + (ring - c) * [k, k, 1]; q[:, 2] = ring[:, 2] * (k * .6 + .4) + c[2] * (1 - (k * .6 + .4)) + sg * bulge * d; out.append(q)
            return out
        front = capr(rings[-1], 1, s.nose[0]); back = capr(rings[0], -1, s.tail[0])[::-1]
        G = np.array(back + rings + front); G = np.concatenate([G, G[:, :1]], 1)
        cg = B.Cage()
        def pick(r, c):
            cc = c if c < nh - 1 else (2 * (nh - 1) - 1 - c)
            if cc < 2 and 4 <= r < 4 + len(rings) - 1: return 'under'
            if mat: return mat(G[r:r + 2, c:c + 2].reshape(-1, 3).mean(0), cc - 2, nf) or 'body'
            return 'body'
        cols = []
        if s.crease is not None:
            j = 2 + s.crease; cols = [j, 2 * (nh - 1) - j]
        I = cg.grid(G, pick)
        for c in cols:
            for r in range(4, 4 + len(rings) - 1): cg.edge(I[r][c], I[r + 1][c], .7)
        cg.face(I[0][:-1], 'body'); cg.face(I[-1][:-1][::-1], 'body')
        o = cg.build(levels)
        B.apply(o)
        wells = []
        for wz in (s.zf, s.zr):
            for sx in (1, -1):
                r = s.wr + s.arch; a, b = sorted((sx * (s.track - .16), sx * (s.W / 2 + .4)))
                pts = [(wz + r * math.cos(t), s.wr + .01 + r * math.sin(t) * getattr(s, 'archk', 1.)) for t in np.linspace(-.5, math.pi + .5, 15 if s.lod else 25)]
                pts += [(wz - r * .8, -.5), (wz + r * .8, -.5)]
                wells.append(B.prism(pts, a, b, 'x'))
        B.cut(o, B.join(*wells), 'well')
        for vf, slot in cuts: B.cut(o, vf, slot)
        B.sharpen(o, 50)
        P = B.parts(o); s.P = P
        s.bvh = B.bvh({k: v for k, v in P.items()})
        spec = {'body': s.skin, 'under': s.dark, 'well': s.dark, 'tub': s.inner, 'recess': s.dark}
        spec.update(slots or {})
        for k, (v, n, t) in P.items():
            sp = spec.get(k, s.skin)
            if sp is None: continue
            if callable(sp): sp(v, n, t)
            else:
                with s.m.use(*sp): s.m.add(v, t, n)
        return s

    # ------------------------------------------------------------ probes
    def sx(s, z, y, side=1):
        """Half width of the built hull at (z, y)."""
        h = B.hit(s.bvh, (side * 3, y, z), (-side, 0, 0))
        return abs(h[0][0]) if h else s.wid(z) - .05

    def dy(s, x, z):
        h = B.hit(s.bvh, (x, 5, z), (0, -1, 0)); return h[0][1] if h else s.top(z)

    def fz(s, x, y, sg=1):
        h = B.hit(s.bvh, (x, y, sg * (s.hl + 2)), (0, 0, -sg)); return h[0][2] if h else sg * s.hl

    # ------------------------------------------------------------ greenhouse
    def cabin(s, zc, zh, zt, zb, gw, tw, cols, bow=.12, rbow=.08, crown=.05, bulge=.02, roof=None, pillar=None, frame=None,
              glass=None, rglass=None, belt=None, rail=None, v0=.04, v1=.93, zcs=None, zbs=None, open_=False, lining=('cloth', '#8a8070'),
              gw_r=None, tw_r=None, droop=.03, rear_solid=False, edge=.05, redge=None, rv=(None, None), arch_=0):
        """Greenhouse. cols: [(z_bottom, z_top, kind_after)] from rear to front, kinds 'p' pillar, 'g' glass, 'o' open, 'd' dark glass, 'b' black pillar.
        The first and last columns are the C and A pillar edges."""
        s.zc, s.zh, s.zt, s.zb = zc, zh, zt, zb
        zcs = zc if zcs is None else zcs; zbs = zb if zbs is None else zbs
        gw_r = gw if gw_r is None else gw_r; tw_r = tw if tw_r is None else tw_r
        s.gw = gw
        glass = glass or s.glass; rglass = rglass or glass
        belt = fn(belt) if belt is not None else (lambda z: s.top(z) - .01)
        H = s.H - crown
        rail = fn(rail) if rail is not None else (lambda z: H - droop * ((z - (zh + zt) / 2) / max((zh - zt) / 2, .1)) ** 2)
        s.belt, s.rail = belt, rail
        def bot(z):
            a = (z - zbs) / (zcs - zbs); return np.array([mix(gw_r, gw, a), belt(z), z])
        def tp(z):
            a = (z - zt) / (zh - zt); return np.array([mix(tw_r, tw, a), rail(z), z])
        s.gbot, s.gtop = bot, tp
        def side(zb_, zt_, v):
            p = mix(bot(zb_), tp(zt_), v); p[0] += bulge * math.sin(math.pi * v)
            if arch_: p[1] += arch_ * math.sin(math.pi * v) * min(1, abs(zt_ - zb_) * 2)
            return p
        s.side = side
        def screen(u, v, front=True):
            e = side(zcs, zh, v) if front else side(zbs, zt, v)
            k = 1 - u * u; sg = 1 if front else -1; bw = bow if front else rbow
            z = e[2] + sg * bw * k * (1 - .35 * v)
            y = e[1] + crown * k * v + (s.crown(zc if front else zb) * .8) * k * (1 - v)
            return np.array([e[0] * u, y, z])
        s.screen = screen
        def roofp(u, a):
            z = mix(zt, zh, a); e = tp(z); k = 1 - u * u
            return np.array([e[0] * u, e[1] + crown * k, z + k * .65 * mix(-rbow, bow, a)])
        s.roofp = roofp
        m = s.m; nu = 6 if s.lod else 10; nv = 3 if s.lod else 5
        U = np.linspace(-1, 1, nu + 1); Vv = np.linspace(0, 1, nv + 1)
        def grid(f, A, Bv): return np.array([[f(a, b) for a in A] for b in Bv])
        def put(G, out, spec, both=False):
            if spec is None or spec == 'none': return
            if spec == 'body' or (isinstance(spec, tuple) and spec[0].startswith('look_')) or isinstance(spec, str):
                sp = None if spec == 'body' else spec
                s.painted(lambda t: t.sheet(G, out, both=both), sp)
            else:
                with m.use(*spec): m.sheet(G, out, both=both)
        s.put = put
        pspec = pillar or 'body'
        # windscreen with a rubber or bright surround
        fr = frame or s.trim
        def pane(front, spec, solid=False):
            out = (0, .6, 1 if front else -1)
            f = lambda u, v: screen(u, v, front)
            if solid: put(grid(f, U, Vv), out, pspec, True); return
            e = edge if front or redge is None else redge
            a0 = v0 if front or rv[0] is None else rv[0]; a1 = v1 if front or rv[1] is None else rv[1]
            Ue = np.linspace(-1 + e, 1 - e, nu + 1); Ve = np.linspace(a0, a1, nv + 1)
            if spec != 'none': put(grid(f, Ue, Ve), out, spec)
            put(grid(f, U, [a1, 1] if a1 > .85 else np.linspace(a1, 1, 4)), out, roof or 'body', True)
            if a0 > .1: put(grid(f, U, np.linspace(0, a0, 4)), out, pspec, True)
            else: put(grid(f, U, [0, a0]), out, ('matte', '#141414'))
            for a, b in ((-1, -1 + e), (1 - e, 1)): put(grid(f, [a, b] if e < .1 else np.linspace(a, b, 4), Vv), out, pspec, True)
            if not s.lod:
                ring = [f(u, a0) for u in Ue] + [f(1 - e, v) for v in Ve[1:]] + [f(u, a1) for u in Ue[::-1][1:]] + [f(-1 + e, v) for v in Ve[::-1][1:]]
                with m.use(*fr): m.tube(ring, .011, 4)
        pane(True, glass)
        C = [(zbs, zt, 'p')] + list(cols) + [(zcs, zh, None)]
        s.cols = C
        if open_:
            for sx in (1, -1):
                with m.use(*fr): m.tube([side(zcs, zh, v) * [sx, 1, 1] for v in Vv], .022, 6)
            with m.use(*fr): m.tube([screen(u, 1) for u in U], .022, 6)
            return s
        pane(False, rglass, rear_solid)
        na = max(3, int((zh - zt) / (.5 if s.lod else .25)))
        A = np.linspace(0, 1, na + 1)
        G = grid(roofp, U, A); put(G, (0, 1, 0), roof or 'body')
        put(G - [0, .025, 0], (0, -1, 0), lining)
        for sx in (1, -1):
            F = np.array([sx, 1, 1.]); out = (sx, .3, 0)
            for (b0, t0, kind), (b1, t1, _) in zip(C, C[1:]):
                if isinstance(kind, tuple): kind = kind[0 if sx > 0 else 1]
                n = max(1, int(math.ceil(max(abs(b1 - b0), abs(t1 - t0)) / (.6 if s.lod else .3))))
                K = np.linspace(0, 1, n + 1)
                f = lambda k, v: side(mix(b0, b1, k), mix(t0, t1, k), v) * F
                if kind in ('p', 'b', 'r'):
                    sp = pspec if kind == 'p' else ('carpaint', '#121212') if kind == 'b' else (roof or 'body')
                    G = grid(f, K, Vv); put(G, out, sp)
                    put(G - [.02 * sx, 0, 0], (-sx, 0, 0), lining if kind != 'b' else ('matte', '#151515'))
                    continue
                put(grid(f, K, [v1, 1]), out, roof or 'body', True)
                put(grid(f, K, [0, v0]), out, ('matte', '#141414') if s.lod else fr)
                Vg = np.linspace(v0, v1, nv)
                if kind == 'g': put(grid(f, K, Vg), out, glass)
                elif kind == 'd': put(grid(f, K, Vg), out, ('window', '#101418'))
                elif kind == 'h': put(grid(f, K, np.linspace(v0, .5, 3)), out, glass)
                if not s.lod:
                    ring = [f(k, v0) for k in K] + [f(1, v) for v in Vg[1:]] + [f(k, v1) for k in K[::-1][1:]] + [f(0, v) for v in Vg[::-1][1:]]
                    with m.use(*fr): m.tube(ring, .01, 4)
            if not s.lod:  # drip rail
                with m.use(*fr): m.tube([tp(mix(zt, zh, a)) * F + [.004 * sx, 0, 0] for a in A], .009, 4)
        return s

    def tub(s, z0, z1, w, floor=.22):
        return (B.cube(-w, floor, z0, w, 4, z1), 'tub')

    # ------------------------------------------------------------ interior
    def interior(s, x, y, z, rz=None, seat=('vinyl', '#8a7458'), dash=('vinyl', '#3a3028'), bench=False, w=None, floor=.25, front=None, back=None,
                 head=True, pleat=None, wheel=('rubber', '#1c1a18'), burnt=False, rear=True, console=False):
        """Seats, dash and wheel for a driver mounted at (x, y, z)."""
        m = s.m; w = w or s.gw - .03; c = y + .45; rz = z - .85 if rz is None else rz
        front = front or s.zc; back = back or s.zb
        top = s.belt(front) if hasattr(s, 'belt') else s.top(front)
        seg = 1
        def cushion(x0, x1, zz, hi=.58, lean=.24, hr=head):
            if burnt:
                with m.use('rust', '#3a2a20'):
                    for xx in np.linspace(x0 + .03, x1 - .03, 5):
                        m.tube([(xx, c - .02, zz + .3), (xx, c - .05, zz - .15), (xx, c + hi, zz - .15 - lean)], .012, 4)
                    for k in range(4):
                        t = k / 3; m.rod((x0, c + hi * t - .04, zz - .15 - lean * t), (x1, c + hi * t - .04, zz - .15 - lean * t), .012, 4)
                    m.rod((x0, c - .02, zz + .3), (x1, c - .02, zz + .3), .012, 4)
                return
            with m.use(*seat):
                m.rbox(x0, c - .14, zz - .2, x1, c, zz + .32, .05, seg)
                with m.at(0, c - .06, zz - .2, rx=-math.atan2(lean, hi)):
                    m.rbox(x0, 0, -.12, x1, hi, 0, .05, seg)
                    if pleat:
                        m.m('look_atlas', col(pleat)); m.card((x0 + x1) / 2, .1, .004, (x1 - x0) - .1, hi - .18, R('pleat'))
                    if hr:
                        for xx in ([x, -x] if x1 - x0 > .9 else [(x0 + x1) / 2]):
                            m.m(*seat); m.rbox(xx - .13, hi + .04, -.11, xx + .13, hi + .2, -.01, .04)
                            m.m('chrome', '#aaaaaa')
                            for d in (-.06, .06): m.rod((xx + d, hi - .02, -.06), (xx + d, hi + .06, -.06), .008, 4)
            if pleat:
                m.m('look_atlas', col(pleat)); flat(m, 'atlas', 'pleat', (x0 + x1) / 2, c + .004, zz + .08, (x1 - x0) - .1, .4, 'look', col(pleat))
            with m.use(*dash): m.box(x0 + .03, floor, zz - .15, x1 - .03, c - .13, zz + .25, skip='dt')
        if bench: cushion(-w + .02, w - .02, z, hr=False)
        else:
            for sx in (1, -1):
                a, b = sorted((sx * (x - .25), sx * min(x + .25, w - .02))); cushion(a, b, z)
        if rear and rz is not False: cushion(-w + .02, w - .02, rz, .55, .2, False)
        # dashboard
        dy = min(top + .02, y + 1.08); dz = z + .62
        s.dash = [round(-x, 3), round(dy, 3), round(dz + .1, 3)]
        with m.use(*dash):
            m.extrude_x([(dz, dy - .28), (dz, dy - .04), (dz + .06, dy), (max(front + .15, dz + .3), dy - .01), (max(front + .15, dz + .3), dy - .3)], -w, w)
            if console: m.rbox(-.1, floor, z - .2, .1, c + .02, dz, .03)
            if rear and rz is not False: m.box(-w, top - .06, min(back, rz - .45), w, top - .02, rz - .3)
            for sx in (1, -1):  # door cards and armrests
                a, b = sorted((sx * (w - .005), sx * (w - .04)))
                m.box(a, c + .18, z - .25, b, c + .23, z + .25)
        if not s.lod and not burnt:
            with m.at(x, dy - .13, dz - .004, ry=math.pi): m.m('look_atlas'); m.card(0, -.06, 0, .44, .12, R('gauges'))
            with m.use('matte', '#111111'): m.box(-.12, dy - .2, dz - .006, .12, dy - .14, dz)
            with m.use(*dash):
                m.rbox(x - .24, dy - .02, dz - .01, x + .24, dy + .05, dz + .16, .03)
        # steering wheel where the driver's hands are
        wc = np.array([x, y + .96, z + .47]); ax = nrm([0, .42, -1.])
        with m.use(*(('rust', '#3a2a20') if burnt else wheel)):
            with m.at(*wc, R=basis(ax)):
                torus(m, 0, 0, 0, .18, .016, 12 if s.lod else 20, 4 if s.lod else 6)
                m.cyl(0, -.05, 0, .05, .05, 8)
                for a in (0, math.pi, math.pi / 2): m.beam((0, -.02, 0), (.18 * math.cos(a), 0, .18 * math.sin(a)), .03, .012)
            m.rod(wc, wc - ax * .4, .03, 6)
        if not s.lod and hasattr(s, 'screen'):
            p = s.screen(0, .85); 
            with m.use('matte', '#151515'): m.rbox(-.11, p[1] - .1, p[2] - .1, .11, p[1] - .04, p[2] - .07, .01)
        s.seats = [[round(a, 3), round(y, 3), round(b, 3)] for a, b in ((x, z), (-x, z), (x, rz if rz is not False else z - .8), (-x, rz if rz is not False else z - .8))]
        return s

    # ------------------------------------------------------------ trim on the hull
    def seam(s, pts, side=1, w=.006, spec=('matte', '#0c0c0c'), lift=.003):
        """A line laid on the flank through [(z, y)]."""
        P = resample(pts, .08 if not s.lod else .2)
        A, Bq = [], []
        for i, (z, y) in enumerate(P):
            d = nrm(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]); o = np.array([-d[1], d[0]]) * w
            for L, k in ((A, -1), (Bq, 1)):
                q = np.array([z, y]) + o * k; L.append((side * (s.sx(q[0], q[1], side) + lift), q[1], q[0]))
        with s.m.use(*spec): s.m.sheet([A, Bq], (side, 0, 0))

    def dseam(s, pts, w=.006, spec=('matte', '#0c0c0c'), lift=.004):
        """A line laid on the deck through [(x, z)]."""
        P = resample(pts, .1 if not s.lod else .25); A, Bq = [], []
        for i, (x, z) in enumerate(P):
            d = nrm(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]); o = np.array([-d[1], d[0]]) * w
            for L, k in ((A, -1), (Bq, 1)):
                q = np.array([x, z]) + o * k; L.append((q[0], s.dy(q[0], q[1]) + lift, q[1]))
        with s.m.use(*spec): s.m.sheet([A, Bq], (0, 1, 0))

    def lid(s, z0, z1, w, w1=None):
        w1 = w if w1 is None else w1
        s.dseam([(-w, z0), (w, z0), (w1, z1), (-w1, z1), (-w, z0)])

    def doors(s, zs, y0=None, y1=None, handles=True, hy=None):
        """Door cuts at each z in zs (front to back) with a handle ahead of each rear cut."""
        for sx in (1, -1):
            for i, z in enumerate(zs):
                a = y0 or s.sill(z) + .06; b = y1 or s.top(z) - .01
                for wz in (s.zf, s.zr):
                    r = s.wr + s.arch + .04
                    if abs(z - wz) < r: a = max(a, s.wr + math.sqrt(r * r - (z - wz) ** 2))
                s.seam([(z, a), (z, b)], sx)
                if i and handles:
                    y = hy or b - .1; x = s.sx(z + .13, y, sx)
                    with s.m.use('matte', '#0c0c0c'): s.m.box(sx * (x - .01), y - .025, z + .05, sx * (x + .006), y + .025, z + .22, bev=-1)
                    with s.m.use(*s.trim): s.m.box(sx * x, y - .012, z + .07, sx * (x + .022), y + .012, z + .2)
            if not s.lod:
                for a, b in zip(zs, zs[1:]):
                    r = s.wr + s.arch + .05; b2 = max(b, s.zr + r) if b < s.zr + r else b
                    if a - b2 > .2: s.seam([(a, (y0 or s.sill(a) + .06)), (b2, (y0 or s.sill(b2) + .06))], sx)

    def strip(s, z0, z1, y, h=.025, d=.012, spec=None, sides=(1, -1)):
        """A moulding along the flank, broken at the arches."""
        yf = fn(y)
        for sx in sides:
            run = []
            def flush():
                if len(run) > 1:
                    with s.m.use(*(spec or s.trim)): o_ = -sx if z1 > z0 else sx; sweep(s.m, run, [(-d * o_, -h / 2), (d * o_, -h / 3), (d * o_, h / 3), (-d * o_, h / 2)])
                run.clear()
            for z in np.linspace(z0, z1, max(3, int(abs(z1 - z0) / .15))):
                yy = yf(z)
                if any(math.hypot(z - wz, yy - s.wr) < s.wr + s.arch + .03 for wz in (s.zf, s.zr)): flush(); continue
                run.append((sx * s.sx(z, yy, sx), yy, z))
            flush()

    def decal(s, name, z, y, w, h, sides=(1, -1), lift=.006, tint=None, spec=('look_atlas', None)):
        """An atlas picture wrapped on the flank, reading the right way on both sides."""
        u0, v0, u1, v1 = R(name) if isinstance(name, str) else name
        for sx in sides:
            G, UV = [], []
            for j in range(4):
                row, ur = [], []
                for i in range(9):
                    a, b = i / 8, j / 3; zz = z + (a - .5) * w * -sx; yy = y + (b - .5) * h
                    row.append((sx * (s.sx(zz, yy, sx) + lift), yy, zz)); ur.append((mix(u0, u1, a), mix(v0, v1, b)))
                G.append(row); UV.append(ur)
            with s.m.use(spec[0], tint if tint is not None else spec[1]): s.m.sheet(G, (sx, 0, 0), UV)

    def patch(s, z0, z1, y0, y1, spec, sides=(1, -1), lift=.004, n=None):
        """A band of another finish on the flank."""
        n = n or max(2, int(abs(z1 - z0) / .12))
        for sx in sides:
            G = [[(sx * (s.sx(z, y, sx) + lift), y, z) for z in np.linspace(z0, z1, n + 1)] for y in np.linspace(y0, y1, 5)]
            with s.m.use(*spec): s.m.sheet(G, (sx, 0, 0))

    def lips(s, spec=None, r=.014, sides=(1, -1)):
        for sx in sides:
            for wz in (s.zf, s.zr):
                rr = s.wr + s.arch + r * .6; P = []
                for t in np.linspace(.05, math.pi - .05, 9 if s.lod else 17):
                    z, y = wz + rr * math.cos(t), s.wr + .01 + rr * math.sin(t) * getattr(s, 'archk', 1.)
                    if y < s.sill(z) + .02: continue
                    P.append((sx * s.sx(wz + (rr + .03) * math.cos(t), s.wr + .01 + (rr + .03) * math.sin(t) * getattr(s, 'archk', 1.), sx), y, z))
                if len(P) > 2:
                    if spec: 
                        with s.m.use(*spec): s.m.tube(P, r, 4)
                    else: s.painted(lambda t: t.tube(P, r, 4))

    def bumper(s, sg, y, h=.14, d=.1, wrap=.4, spec=None, out=.04, w=None, strip=None, guards=0, zf=None, sweepb=None):
        """A bumper wrapping the nose (sg=1) or tail (sg=-1)."""
        zc = sg * (s.hl - wrap); w = w or s.sx(zc, y) + .01
        zf = (s.fz(0, y, sg) if zf is None else sg * zf) + sg * out
        ze = s.fz(w * .8, y, sg) + sg * out if sweepb is None else zf - sg * sweepb
        ze = sg * max(abs(ze), abs(zf) - .25)
        P = [(-w, y, zc), (-w - .005, y, ze - sg * .12), (-w * .93, y, ze - sg * .01), (-w * .6, y, mix(ze, zf, .7)), (0, y, zf)]
        P = P + [(-a, b, c) for a, b, c in P[-2::-1]]
        P = spline(P, 2 if s.lod else 4)
        if sg < 0: P = P[::-1]
        # travelling +x along the nose, the right-hand side of travel is +z
        prof = [(-d, -h / 2), (-.01, -h / 2), (d * .25, -h * .25), (d * .3, h * .15), (d * .1, h * .42), (-.02, h / 2), (-d, h / 2)]
        k = mark(s.m)
        if spec == 'body': s.painted(lambda t: sweep(t, P, prof))
        else:
            with s.m.use(*(spec or s.trim)): sweep(s.m, P, prof)
        if strip:
            with s.m.use(*strip): sweep(s.m, P, [(d * .2, -h * .14), (d * .3 + .012, -h * .1), (d * .3 + .012, h * .1), (d * .2, h * .14)])
        if guards:
            for sx in (1, -1):
                with s.m.use('rubber', '#1a1a1a'): s.m.rbox(sx * guards - .04, y - h * .7, min(zf, zf + sg * (d * .3 + .06)), sx * guards + .04, y + h * .7, max(zf, zf + sg * (d * .3 + .06)), .02)
        return zf + sg * d * .3

    def fascia(s, sg, x0, x1, y0, y1, spec, lift=.006, rect=None, n=10, k=3):
        """A panel that follows the nose or tail."""
        G, UV = [], []
        for j in range(k + 1):
            y = mix(y0, y1, j / k); row, ur = [], []
            for i in range(n + 1):
                a = i / n; x = mix(x0, x1, a) if sg > 0 else mix(x1, x0, a)
                row.append((x, y, s.fz(x, y, sg) + sg * lift))
                if rect: ur.append((mix(rect[0], rect[2], a), mix(rect[1], rect[3], j / k)))
            G.append(row); UV.append(ur)
        with s.m.use(*spec): s.m.sheet(G, (0, 0, sg), UV if rect else None)

    def plate(s, name, y, z, sg=1, x=0):
        with s.m.at(x, y, z, ry=0 if sg > 0 else math.pi):
            s.m.m('matte', '#151515'); s.m.box(-.165, -.09, -.03, .165, .09, 0, bev=-1)
            pic(s.m, 'atlas', name, 0, 0, .004, .31, .155, 'look')

    def lamp(s, x, y, w, h, sg=1, c='#fff2d8', z=None, mat='headlamp', r=.02, bezel=None, d=.08, lens=None, ry=0):
        """A rectangular lamp on the nose or tail."""
        z = s.fz(x, y, sg) if z is None else z
        with s.m.at(x, y, z, ry=(0 if sg > 0 else math.pi) + ry * (1 if x > 0 else -1)):
            if bezel:
                s.m.m(*bezel); slabz(s.m, rrect(w + .03, h + .03, r + .01, 2), -d, .012, .008, 1)
            s.m.m(mat, c); slabz(s.m, rrect(w, h, r, 2), -d, .022 if bezel else .015, min(.012, r), 1)
            if lens and not s.lod:
                with s.m.use('matte', '#202020'):
                    for i in range(1, lens): xx = -w / 2 + w * i / lens; s.m.box(xx - .003, -h / 2 + .01, 0, xx + .003, h / 2 - .01, .026 if bezel else .018, bev=-1)

    def round_lamp(s, x, y, r, sg=1, c='#fff2d8', z=None, mat='headlamp', bezel=('chrome', '#c8c8c8'), d=.08, rx=0, ry=0):
        z = s.fz(x, y, sg) if z is None else z
        n = 10 if s.lod else 18
        with s.m.at(x, y, z, ry=(0 if sg > 0 else math.pi) + ry * (1 if x > 0 else -1), rx=rx), s.m.at(rx=math.pi / 2):
            if bezel:
                s.m.m(*bezel); s.m.lathe([(r * 1.25, -d), (r * 1.25, .0), (r * 1.15, .025), (r * 1.0, .02), (r * .98, 0)], n)
            s.m.m(mat, c); s.m.lathe([(r, .0), (r * .8, .018), (r * .4, .028), (0, .03)], n)

    def grille(s, kind, x, y, w, h, sg=1, z=None, bezel=None, d=.08, tint=None, r=.02):
        z = s.fz(x, y, sg) if z is None else z
        with s.m.at(x, y, z, ry=0 if sg > 0 else math.pi):
            s.m.m('matte', '#0c0c0c'); s.m.box(-w / 2, -h / 2, -d, w / 2, h / 2, .008, bev=-1)
            pic(s.m, 'atlas', 'g_' + kind, 0, 0, .012, w, h, 'look', tint)
            if bezel:
                s.m.m(*bezel); P = rrect(w + .01, h + .01, r, 2); P = np.vstack([P, P[:1]])
                s.m.tube(np.c_[P, np.full(len(P), .014)], .014, 4)

    def mirrors(s, z=None, spec=None, big=1., sides=(1, -1), stalk=False):
        z = (s.zc - .22) if z is None else z
        for sx in sides:
            b = s.gbot(z); x, y = b[0], b[1]
            def build(t):
                k = big
                if stalk:
                    t.rod((sx * (x - .02), y - .02, z), (sx * (x + .1), y + .08, z - .02), .012, 5)
                    t.rbox(*sorted((sx * (x + .06), sx * (x + .06 + .13 * k)))[:1], y + .05, z - .05, sorted((sx * (x + .06), sx * (x + .06 + .13 * k)))[1], y + .05 + .09 * k, z, .02)
                else:
                    a, c = sorted((sx * (x + .03), sx * (x + .03 + .16 * k)))
                    t.rbox(a, y + .02, z - .07, c, y + .02 + .1 * k, z + .02, .03)
                    t.beam((sx * (x - .03), y, z), (sx * (x + .08), y + .05, z - .02), .05, .04)
            if spec is None: s.painted(build)
            else:
                with s.m.use(*spec): build(s.m)
            x0 = x + (.06 if stalk else .03); y0 = y + (.05 if stalk else .02); ww, hh, zz = (.13 * big, .09 * big, z - .054) if stalk else (.16 * big, .1 * big, z - .074)
            with s.m.use('chrome', '#b0b8c0'):
                s.m.face([(sx * (x0 + .015), y0 + .015, zz), (sx * (x0 + ww - .015), y0 + .015, zz), (sx * (x0 + ww - .015), y0 + hh - .015, zz), (sx * (x0 + .015), y0 + hh - .015, zz)], (0, 0, -1))

    def wipers(s):
        with s.m.use('rubber', '#151515'):
            for u in (-.75, .05):
                a, b = s.screen(u, .06), s.screen(u + .6, .16)
                s.m.beam(a + [0, .015, .015], b + [0, .015, .015], .015, .015)

    def exhaust(s, x, y=None):
        y = y or s.sill(-s.hl + .3) + .02
        with s.m.use('chrome', '#7a7a7a'): s.m.rod((x, y, -s.hl + .5), (x, y, -s.hl - .02), .03, 8, caps=False)
        with s.m.use('matte', '#050505'): s.m.rod((x, y, -s.hl - .0), (x, y, -s.hl - .01), .026, 8)

    def aerial(s, x, z, h=.8):
        y = s.dy(x, z)
        with s.m.use('chrome', '#bbbbbb'): s.m.rod((x, y - .01, z), (x, y + h, z - .08), .005, 4, .003)

    def marker(s, z, y, c='#e08010', w=.12, h=.04):
        for sx in (1, -1):
            x = s.sx(z, y, sx)
            with s.m.use('headlamp', c): s.m.box(sx * (x - .01), y - h / 2, z - w / 2, sx * (x + .008), y + h / 2, z + w / 2, bev=-1)

    def under(s):
        with s.m.use('matte', '#121212'):
            for wz in (s.zf, s.zr): s.m.rod((-s.track, s.wr, wz), (s.track, s.wr, wz), .04, 6, caps=False)

    # ------------------------------------------------------------ damage
    def damage(s, dents=(), crush=None, since=None, crumple=.025, scuff=True):
        """dents: [((x, y, z), radius, (dx, dy, dz))]. crush: fn(points) -> points. Crumples and scuffs the panels it moves."""
        def field(p):
            q = p.copy(); K = np.zeros(len(p))
            for c, r, d in dents:
                e = (((p - c) / r) ** 2).sum(1); k = np.clip(1 - e / 2.2, 0, 1) ** 1.5
                q += k[:, None] * np.asarray(d); K = np.maximum(K, k)
            if crush:
                q2 = crush(q.copy()); K = np.maximum(K, np.clip(np.linalg.norm(q2 - q, axis=1) * 6, 0, 1)); q = q2
            w = np.stack([np.sin(p[:, 2] * 23 + p[:, 1] * 17), np.sin(p[:, 0] * 19 + p[:, 2] * 29), np.sin(p[:, 1] * 31 + p[:, 0] * 13)], 1)
            return q + w * (K * crumple)[:, None], K
        for mat, L in s.m.g.items():
            for i in range((since or {}).get(mat, 0), len(L)):
                v, n, uv, c, t = L[i]; v2, K = field(v)
                if K.max() < 1e-3: continue
                if len(v) > 200:
                    vn = vnormals(v2, t); n2 = nrm(n * (1 - np.clip(K * 3, 0, 1))[:, None] + vn * np.clip(K * 3, 0, 1)[:, None])
                else:
                    e = 1e-3; n2 = nrm((field(v + n * e)[0] - v2) / e)
                c2 = np.array(c)
                if scuff and mat == 'carpaint':
                    sp = .5 + .5 * np.sin(v[:, 0] * 41 + v[:, 2] * 37) * np.sin(v[:, 1] * 53 + v[:, 2] * 11)
                    k = (np.clip(K * 1.6 - .5, 0, 1) * (sp > .45))[:, None] * .8
                    c2 = c2 * (1 - k) + np.array([.32, .31, .3]) * k
                L[i] = (v2, n2, uv, c2, t)

    def shards(s, G_fn, seed=1, n=14):
        """Broken glass left in a frame. G_fn(u, v) -> point, u and v in 0..1."""
        r = np.random.default_rng(seed)
        with s.m.use('clear'):
            for i in range(n):
                e = r.integers(4); a = r.uniform(0, .85); w = r.uniform(.08, .2); d = r.uniform(.1, .35)
                T = [(a, 0), (a + w, 0), (a + w * r.uniform(.2, .8), d)]
                T = [[(p, q), (p, 1 - q), (q, p), (1 - q, p)][e] for p, q in T]
                s.m.tri(*[G_fn(*t) for t in T])

    def cracks(s, G_fn, c=(.6, .5), seed=2, n=9, off=(0, .004, .004)):
        r = np.random.default_rng(seed)
        with s.m.use('matte', '#c8d0d4'):
            for i in range(n):
                a = i / n * TAU + r.uniform(-.2, .2); L = r.uniform(.2, .5); P = []
                for k in range(5):
                    t = k / 4 * L; aa = a + r.uniform(-.15, .15)
                    P.append(np.asarray(G_fn(min(1, max(0, c[0] + t * math.cos(aa) * .6)), min(1, max(0, c[1] + t * math.sin(aa))))) + off)
                s.m.tube(P, .003, 3)
            for rr in (.06, .13):
                P = [np.asarray(G_fn(min(1, max(0, c[0] + rr * .6 * math.cos(a))), min(1, max(0, c[1] + rr * math.sin(a))))) + off for a in np.linspace(0, TAU, 11)]
                s.m.tube(P, .003, 3)

    def done(s): return s


def resample(pts, step):
    P = np.asarray(pts, float); out = [P[0]]
    for a, b in zip(P, P[1:]):
        n = max(1, int(math.ceil(np.linalg.norm(b - a) / step)))
        out += [mix(a, b, (i + 1) / n) for i in range(n)]
    return np.array(out)


# ---------------------------------------------------------------- wheels (radius 1, axle along X, both faces alike)
def wheel(style='steel', w=.62, rim=.62, seg=24, cap=None, white=False, burnt=False):
    m = Mesh(5); h = w / 2
    with m.at(R=rotZ(math.pi / 2)):
        if not burnt:
            m.m('rubber', '#1b1b1b')
            m.lathe([(rim, -h * .85), (rim + .08, -h), (.9, -h), (.97, -h * .85), (1, -h * .6), (1, h * .6), (.97, h * .85), (.9, h), (rim + .08, h), (rim, h * .85)], seg)
            if white:
                m.m('matte', '#d8d4c8')
                for sg in (1, -1):
                    p = [(rim + .07, sg * (h + .006)), (rim + .2, sg * (h + .006))]
                    m.lathe(p[::-1] if sg > 0 else p, seg)
        else:
            m.m('rubber', '#141210'); m.lathe([(rim, -h * .8), (rim + .1, -h * .9), (rim + .14, 0), (rim + .1, h * .9), (rim, h * .8)], seg)
        m.m('matte', '#0a0a0a'); m.lathe([(rim, -h * .85), (rim * .98, 0), (rim, h * .85)][::-1], seg)
        for sg in (1, -1):
            with m.at(R=np.eye(3) if sg > 0 else rotX(math.pi)):
                L = lambda p, n=seg, smooth=True: m.lathe(p[::-1], n, smooth=smooth)
                y = h * .8
                if burnt:
                    m.m('rust', '#4a3428'); L([(0, y * .6), (rim * .3, y * .6), (rim * .5, y * .3), (rim * .9, y * .5), (rim * 1.03, y)]); continue
                if style == 'steel':
                    m.m('carpaint', cap or '#2a2a2a'); L([(0, y * .9), (rim * .25, y * .85), (rim * .35, y * .7), (rim * .55, y * .65), (rim * .7, y * .35), (rim * .92, y * .6), (rim, y), (rim * 1.04, y * .95)])
                    m.m('matte', '#080808')
                    for i in range(8):
                        a = i * TAU / 8
                        with m.at(math.cos(a) * rim * .78, y * .5, math.sin(a) * rim * .78, ry=-a): m.box(-.05, -.02, -.07, .05, .03, .07, bev=-1)
                    m.m('chrome', '#888888')
                    for i in range(5): a = i * TAU / 5; m.cyl(math.cos(a) * rim * .42, y * .6, math.sin(a) * rim * .42, .035, .08, 5)
                elif style == 'cap':  # full chrome hubcap
                    m.m('chrome', cap or '#c0c0c0'); L([(0, y * 1.15), (rim * .3, y * 1.12), (rim * .45, y * .95), (rim * .8, y * .8), (rim * .95, y * .95), (rim * 1.03, y * .9)])
                    m.m('matte', '#151515')
                    for i in range(12):
                        a = i * TAU / 12
                        with m.at(math.cos(a) * rim * .64, y * .88, math.sin(a) * rim * .64, ry=-a): m.box(-rim * .13, -.02, -.025, rim * .13, .02, .025, bev=-1)
                elif style == 'dog':  # painted steel with a small dome
                    m.m('carpaint', cap or '#c8c8c8'); L([(0, y * .7), (rim * .5, y * .7), (rim * .7, y * .4), (rim * .92, y * .7), (rim * 1.04, y)])
                    m.m('chrome', '#c8c8c8'); L([(0, y * 1.25), (rim * .25, y * 1.2), (rim * .42, y), (rim * .48, y * .7)])
                    m.m('matte', '#0a0a0a')
                    for i in range(5):
                        a = i * TAU / 5
                        with m.at(math.cos(a) * rim * .72, y * .5, math.sin(a) * rim * .72, ry=-a): m.box(-.04, -.02, -.09, .04, .03, .09, bev=-1)
                elif style == 'wire':
                    m.m('chrome', '#c8c8c8'); L([(rim * .8, y * .5), (rim * .95, y), (rim * 1.04, y * .95)]); L([(0, y * 1.1), (rim * .2, y * 1.05), (rim * .28, y * .7), (rim * .3, y * .3)])
                    m.m('matte', '#101010'); L([(0, y * .2), (rim, y * .2)])
                    m.m('chrome', '#d0d0d0')
                    for i in range(20 if seg > 16 else 10):
                        a = i * TAU / (20 if seg > 16 else 10); b = a + (.5 if i % 2 else -.5)
                        m.rod((math.cos(a) * rim * .25, y * .85, math.sin(a) * rim * .25), (math.cos(b) * rim * .85, y * .55, math.sin(b) * rim * .85), .014, 3, caps=False)
                else:  # alloy spokes
                    n, sw = {'alloy': (5, .09), 'turbine': (12, .035), 'star': (4, .11), 'mesh': (8, .05)}[style]
                    m.m('matte', '#121212'); L([(0, y * .2), (rim, y * .2)])
                    m.m('matte', '#4a4a4a'); L([(0, y * .35), (rim * .7, y * .35)])
                    m.m('chrome', '#a8a8a8' if cap in (None, 'chrome') else cap)
                    L([(rim * .86, y * .6), (rim * .92, y), (rim * 1.04, y * 1.02), (rim * 1.05, y * .9)])
                    L([(0, y * .95), (rim * .22, y * .92), (rim * .3, y * .75)])
                    for i in range(n):
                        a = i * TAU / n
                        with m.at(ry=-a):
                            tw = .12 if style == 'turbine' else 0
                            m.beam((rim * .25, y * .78, 0), (rim * .9, y * .8, tw), sw * 2, .07)
    return m


def shell(c, stations, classify, levels=2, cuts=(), slots=None, creases=(), keep=1.):
    """A one-piece body through hand-placed half sections.
    stations: [(z, [(x, y) or (x, y, dz), ...])] from the underside centre round to the roof centre.
    classify(i, j) -> slot for the face between station i and i+1 and points j and j+1."""
    rings = []
    for z, P in stations:
        half = np.array([(p[0], p[1], z + (p[2] if len(p) > 2 else 0)) for p in P])
        rings.append(np.concatenate([half, half[-2:0:-1] * [-1, 1, 1]]))
    nh = len(stations[0][1]); G = np.array(rings); G = np.concatenate([G, G[:, :1]], 1)
    cg = B.Cage()
    I = cg.grid(G, lambda r, q: classify(r, q if q < nh - 1 else 2 * (nh - 1) - 1 - q))
    cg.face(I[0][:-1], 'body'); cg.face(I[-1][:-1][::-1], 'body')
    for j in creases:
        for q in (j, 2 * (nh - 1) - j):
            for r in range(len(I) - 1): cg.edge(I[r][q], I[r + 1][q], .8)
    o = cg.build(levels); B.apply(o)
    if keep < 1: B.mod(o, 'DECIMATE', ratio=keep); B.apply(o)
    for vf, slot in cuts: B.cut(o, vf, slot)
    P = B.parts(o); c.P = P; c.bvh = B.bvh(P)
    spec = {'body': c.skin, 'under': c.dark, 'glass': c.glass, 'well': c.dark}
    spec.update(slots or {})
    for k, (v, n, t) in P.items():
        sp = spec.get(k, c.skin)
        if sp is None: continue
        if callable(sp): sp(v, n, t)
        else:
            with c.m.use(*sp): c.m.add(v, t, n)
    return P
