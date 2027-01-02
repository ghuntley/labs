"""Finer construction for baked props: swept members, turnings, mouldings, joinery, hardware and soft forms."""
from forge import *
import sdf as sd
import native as nv

nul = contextlib.nullcontext
BOOKC = ['#5a1e1a', '#3b2416', '#1f3326', '#23304a', '#6b4a22', '#7a2f1c', '#2b2b2b', '#8a7448', '#4a1f2e']


def moving(m, live, name, p, **mo): return m.part(name, p, **mo) if live else nul()
def mat(spec, **kw):
    """A finish with adjustments, usable wherever a finish name is."""
    tint = spec.startswith('*'); name, _, hx = spec.lstrip('*').partition('#')
    d = dict(kind=name, **kw)
    if tint: d['tint'] = True
    if hx: d['c'] = '#' + hx
    elif name in DEFAULT and 'c' not in d and not kw.get('own'): d['c'] = DEFAULT[name]
    d.pop('own', None); return d
def pic(img, cls='paper', **kw): return dict(kind='pic', img=img, cls=cls, **kw)
def noise(P, f, o=3, seed=0, ridge=False): return nv.fbm(np.asarray(P, float).reshape(-1, 3), f, o, seed, ridge).astype(float)


# ------------------------------------------------------------------ sections and sweeps
def sup(w, h, e=4., n=16, cx=0, cy=0):
    """Superellipse section: e=2 an ellipse, larger squarer."""
    a = np.linspace(0, TAU, n, endpoint=False); c, s = np.cos(a), np.sin(a)
    return np.c_[cx + w / 2 * np.sign(c) * np.abs(c) ** (2 / e), cy + h / 2 * np.sign(s) * np.abs(s) ** (2 / e)]


def resample(P, n):
    P = np.asarray(P, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.linspace(0, L[-1], n); return np.stack([np.interp(t, L, P[:, i]) for i in range(P.shape[1])], 1)


def curve(pts, n=24): return resample(spline(pts, 8), n)


def along(v, n):
    v = np.asarray(v, float)
    return np.full(n, float(v)) if v.ndim == 0 else np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(v)), v)


def frames_(P, up=None, closed=False):
    T = nrm(np.gradient(P, axis=0))
    if closed: T[0] = T[-1] = nrm(P[1] - P[-2])
    ref = V(up) if up is not None else V(0, 1, 0) if abs(T[0, 1]) < .9 else V(1, 0, 0)
    X = nrm(np.cross(T[0], ref)); out = []
    for i in range(len(P)):
        X = nrm(np.cross(T[i], ref)) if up is not None else nrm(X - T[i] * (X @ T[i]))
        out.append((X, np.cross(X, T[i])))
    return T, np.array(out)


def sweep(m, path, sec, k=1., up=None, caps=True, closed=False, twist=0., ky=None, crease=.5):
    """Sweeps a 2D section along a path. Section x lies across, y toward `up`. k scales it along the way."""
    P = np.asarray(path, float); S = np.asarray(sec, float); n = len(P)
    if closed and np.linalg.norm(P[0] - P[-1]) > 1e-9: P = np.vstack([P, P[:1]]); n += 1
    T, F_ = frames_(P, up, closed); K = along(k, n); KY = K if ky is None else along(ky, n); W = along(twist, n)
    R = []
    for i in range(n):
        c, s = math.cos(W[i]), math.sin(W[i]); q = S @ np.array([[c, s], [-s, c]])
        R.append(P[i] + q[:, :1] * K[i] * F_[i, 0] + q[:, 1:] * KY[i] * F_[i, 1])
    R = np.array(R)
    # outward test on the first span
    a = R[0, 1] - R[0, 0]; b = R[1, 0] - R[0, 0]
    flip = np.cross(a, b) @ ((R[0, 0] + R[0, 1]) / 2 - R[0].mean(0)) < 0
    with m.grab() as L:
        m.loft(R, closed=True, caps='ab' if caps and not closed else '', flip=flip, _check=False, crease=crease)
    # grain along the member
    for q in L: q.UV = q.UV[:, ::-1]
    return R


def member(m, pts, w, h=None, k=1., e=5., n=12, seg=12, up=None, **kw):
    """A shaped length of timber or metal through points."""
    h = h or w; P = curve(pts, n) if len(pts) > 2 else resample(pts, max(2, min(n, 4)))
    return sweep(m, P, sup(w, h, e, seg), k, up, **kw)


def turn(m, prof, seg=20, x=0, y=0, z=0, smooth=0, **kw):
    """A lathe with an optionally smoothed profile."""
    if smooth: prof = spline(prof, smooth)
    prof = np.asarray(prof, float).copy(); prof[:, 0] = np.maximum(prof[:, 0], 0)
    m.lathe(prof, seg, x, y, z, **kw)


def turned(r, h, style='baluster'):
    """Profile of a turned leg or spindle."""
    S = {'baluster': [(.55, 0), (.75, .02), (.8, .05), (.6, .08), (.55, .12), (.7, .3), (.95, .55), (1., .64), (.85, .72), (.55, .78), (.6, .8), (.95, .82), (.95, .85), (.6, .87), (.7, .92), (.95, .96), (.95, 1)],
         'spindle': [(.6, 0), (.9, .04), (.6, .1), (.8, .3), (1., .5), (.8, .7), (.6, .9), (.9, .96), (.6, 1)],
         'taper': [(.6, 0), (.7, .03), (.62, .06), (.95, .86), (1.1, .88), (1.1, .92), (.9, .94), (1., 1)],
         'bun': [(.6, 0), (.9, .1), (1.25, .35), (1.3, .55), (1.1, .8), (.85, .9), (.95, 1)],
         'vase': [(.8, 0), (1., .04), (.7, .1), (.5, .18), (.9, .4), (1., .55), (.7, .75), (.4, .85), (.6, .92), (.5, 1)],
         'bead': [(.8, 0), (1, .1), (.7, .2), (.7, .3), (1, .4), (.7, .5), (.7, .6), (1, .7), (.7, .8), (.7, .9), (.9, 1)]}[style]
    return [(a * r, b * h) for a, b in S]


def leg(m, x, z, h, r=.025, style='baluster', y=0, block=.18, seg=14):
    k = h * (1 - block) if style not in ('bun', 'spindle') else h
    turn(m, turned(r, k, style), seg, x, y, z, smooth=2 if style in ('bun', 'spindle') else 0, sharp=.3)
    if k < h: m.cb(x, y + k, z, r * 2.05, h - k, r * 2.05, b=.002)


def legs4(m, w, d, h, r=.025, style='baluster', z=0, **kw):
    for sx in (-1, 1):
        for sz in (-1, 1): leg(m, sx * w / 2, z + sz * d / 2, h, r, style, **kw)


def post(m, x, z, h, w0, w1, y=0, e=6., dx=0, dz=0):
    """A tapered square post with eased arrises."""
    P = [(x + dx * (1 - t), y + h * t, z + dz * (1 - t)) for t in (0, .5, 1)]
    sweep(m, P, sup(w1, w1, e, 12), [w0 / w1, (w0 + w1) / 2 / w1, 1.])


# ------------------------------------------------------------------ mouldings
PROF = {
    'ogee': [(0, 0), (.15, 0), (.2, .1), (.25, .3), (.4, .5), (.65, .62), (.8, .75), (.85, .85), (1, .88), (1, 1)],
    'cove': [(0, 0), (.1, 0), (.12, .15), (.2, .4), (.35, .6), (.55, .75), (.8, .85), (1, .88), (1, 1)],
    'ovolo': [(0, 0), (.3, .05), (.6, .2), (.85, .45), (.97, .75), (1, 1)],
    'bead': [(0, 0), (.5, .1), (.9, .3), (1, .5), (.9, .7), (.5, .9), (0, 1)],
    'step': [(0, 0), (.4, 0), (.45, .05), (.45, .4), (.8, .45), (.85, .5), (1, .6), (1, 1)],
    'edge': [(-1, 0), (-.4, 0), (-.1, .15), (0, .5), (-.1, .85), (-.4, 1), (-1, 1)],
    'thumb': [(-1, 0), (-.2, 0), (0, .15), (0, .45), (-.3, .6), (-.6, .9), (-1, 1)],
}


def moulding(m, path, prof, o, h, y=0, closed=True, cap=True):
    """Runs a moulding round a plan path [(x, z)...] counter-clockwise seen from above. prof [(out, up)] in 0..1."""
    prof = np.asarray(PROF[prof] if isinstance(prof, str) else prof, float)
    p = np.asarray(path, float)
    # work in (x, -z) so that counter-clockwise seen from above is counter-clockwise in 2D
    q = np.c_[p[:, 0], -p[:, 1]]
    if area(q) < 0: q = q[::-1]
    rings = []
    for a, b in prof:
        r = inset(q, -a * o); rings.append(np.c_[r[:, 0], np.full(len(r), y + b * h), -r[:, 1]])
    rings = np.array(rings)
    if not closed: rings = rings[:, :-1]
    m.loft(rings, closed=closed, caps='b' if cap and closed else '', crease=.6, out=None)


def rect(w, d, x=0, z=0): return [(x + w / 2, z + d / 2), (x + w / 2, z - d / 2), (x - w / 2, z - d / 2), (x - w / 2, z + d / 2)]


def slab(m, w, d, y, t=.03, x=0, z=0, prof='edge', r=.006, outline=None):
    """A top with a moulded edge, its upper face at y."""
    o = outline if outline is not None else rrect(w, d, max(r, .004), 2, x, z)
    pr = PROF[prof] if isinstance(prof, str) else prof
    moulding(m, o, pr, t * .4, t, y - t)
    q = np.asarray(o, float); q = np.c_[q[:, 0], -q[:, 1]]
    if area(q) < 0: q = q[::-1]
    q = inset(q, -pr[0][0] * t * .4); m.poly(np.c_[q[:, 0], np.full(len(q), y - t), -q[:, 1]], (0, -1, 0))


def crown(m, w, d, y, h=.06, o=.03, z=0, prof='ogee', x=0):
    moulding(m, rect(w, d, x, z), prof, o, h, y)


def frame_(m, x0, y0, x1, y1, z, prof, w, d, outline=None):
    """A picture-frame moulding in XY. prof [(inward 0..1, out 0..1)]."""
    o = outline if outline is not None else [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    m.mould(o, [(a * w, b * d) for a, b in prof], z=z)


FRAME = [(0, 0), (0, .6), (.08, .9), (.2, 1), (.32, .85), (.4, .6), (.6, .45), (.75, .5), (.85, .6), (.95, .45), (1, .2), (1, 0)]
FRAME2 = [(0, 0), (0, .8), (.1, 1), (.7, 1), (.85, .7), (1, .5), (1, 0)]


# ------------------------------------------------------------------ joinery
def panelled(m, x0, y0, x1, y1, z, w=.06, d=.022, rows=1, cols=1, raised=True, glass=False, bars=None):
    """A frame-and-panel leaf with its face at z, looking toward +Z. Stiles run through; rails butt between them."""
    m.box(x0, y0, z - d, x0 + w, y1, z, b=.0015); m.box(x1 - w, y0, z - d, x1, y1, z, b=.0015)
    ih = (y1 - y0 - w * (rows + 1)) / rows; iw = (x1 - x0 - w * (cols + 1)) / cols
    for i in range(rows + 1):
        yy = y0 + i * (ih + w); m.box(x0 + w, yy, z - d, x1 - w, yy + w, z, b=.0015, skip='lr')
    for j in range(1, cols):
        xx = x0 + j * (iw + w)
        for i in range(rows): yy = y0 + w + i * (ih + w); m.box(xx, yy, z - d, xx + w, yy + ih, z, b=.0015, skip='td')
    for i in range(rows):
        for j in range(cols):
            a, b = x0 + w + j * (iw + w), y0 + w + i * (ih + w); c, e = a + iw, b + ih
            g = min(.012, w * .25)
            m.mould([(a, b), (c, b), (c, e), (a, e)], [(0, 0), (g * .3, -g * .15), (g * .6, -g * .5), (g, -g * .8)], z=z)
            if glass:
                with m.use('glass'): m.quad((a, b, z - d / 2), (c, b, z - d / 2), (c, e, z - d / 2), (a, e, z - d / 2), sub=0)
                if bars:
                    nx, ny = bars
                    for q in range(1, nx): xx = lerp(a, c, q / nx); m.box(xx - .007, b, z - d * .8, xx + .007, e, z - d * .25, b=.003)
                    for q in range(1, ny): yy = lerp(b, e, q / ny); m.box(a, yy - .007, z - d * .8, c, yy + .007, z - d * .25, b=.003)
                continue
            zz = z - g * .8
            m.quad((a, b, zz), (c, b, zz), (c, e, zz), (a, e, zz), sub=0)
            m.quad((c, b, z - d), (a, b, z - d), (a, e, z - d), (c, e, z - d), sub=0)
            if raised:
                f = min(.04, min(iw, ih) * .22); s_ = g + .008
                if iw > 2 * (s_ + f) and ih > 2 * (s_ + f):
                    m.mould([(a + s_, b + s_), (c - s_, b + s_), (c - s_, e - s_), (a + s_, e - s_)], [(0, 0), (f, g * .7)], z=zz)
                    k = s_ + f; m.quad((a + k, b + k, zz + g * .7), (c - k, b + k, zz + g * .7), (c - k, e - k, zz + g * .7), (a + k, e - k, zz + g * .7), sub=0)


def carcass(m, w, y0, y1, d, t=.02, z=0, shelves=(), back=True, x=0):
    x0, x1, z0, z1 = x - w / 2, x + w / 2, z - d / 2, z + d / 2
    m.box(x0, y0, z0, x0 + t, y1, z1, b=.002); m.box(x1 - t, y0, z0, x1, y1, z1, b=.002)
    m.box(x0 + t, y0, z0, x1 - t, y0 + t, z1, skip='lr', b=.002); m.box(x0 + t, y1 - t, z0, x1 - t, y1, z1, skip='lr', b=.002)
    for y in shelves: m.box(x0 + t, y - t, z0 + .01, x1 - t, y, z1 - .005, skip='lr', b=.002)
    if back:
        with m.tone(.8): m.box(x0 + t, y0 + t, z0, x1 - t, y1 - t, z0 + .01, b=0, skip='lrtd')


def plinth(m, w, d, h=.08, z=0, x=0, cut=True):
    """A bracket-footed base."""
    x0, x1, z0, z1 = x - w / 2, x + w / 2, z - d / 2, z + d / 2
    if cut and w > .3:
        f = min(.12, w * .2)
        for zz, sg in ((z1, 1), (z0 + .02, -1)):
            o = [(x0, 0), (x0 + f * .6, 0)] + [tuple(p) for p in spline([(x0 + f * .6, 0), (x0 + f * .8, h * .3), (x0 + f * 1.3, h * .55), (x1 - f * 1.3, h * .55), (x1 - f * .8, h * .3), (x1 - f * .6, 0)], 3)[1:-1]] + [(x1 - f * .6, 0), (x1, 0), (x1, h), (x0, h)]
            m.ext(o, zz - .02, zz, b=.002)
        for xx in (x0, x1 - .02):
            o = [(z0, 0), (z0 + f * .6, 0), (z0 + f, h * .5), (z1 - f, h * .5), (z1 - f * .6, 0), (z1, 0), (z1, h), (z0, h)]
            m.extx(o, xx, xx + .02, b=.002)
        with m.use('matte#0e0b08'): m.box(x0 + .03, 0, z0 + .03, x1 - .03, h, z1 - .03, b=0, skip='td')
    else: m.box(x0, 0, z0, x1, h, z1, skip='d', b=.002)
    moulding(m, rect(w, d, x, z), [(1, 0), (1, .3), (.5, .7), (0, 1)], .012, .02, y=h - .02, cap=False)


# ------------------------------------------------------------------ hardware
def knob(m, x, y, z, r=.014, f='f'):
    with m.face(f, x, y, z), m.at(rx=H):
        turn(m, [(r * 1.1, 0), (r * 1.1, r * .12), (r * .5, r * .3), (r * .42, r * .7), (r * .9, r * 1.0), (r, r * 1.25), (r * .85, r * 1.55), (r * .4, r * 1.75), (0, r * 1.8)], 14, sharp=.3)
    m.rub(x, y, z, .05, .6)


def pull(m, x, y, z, style='bail', w=.09):
    """Drawer furniture on a face at z."""
    m.rub(x, y, z, .07, .7)
    if style == 'knob': return knob(m, x, y, z)
    if style == 'bail':
        o = spline([(0, -.018), (w * .3, -.014), (w * .55, -.02), (w * .68, 0), (w * .55, .02), (w * .3, .014), (0, .022)], 3)
        o = [tuple(p) for p in o]; o = o + [(-a, b) for a, b in o[-2:0:-1]]
        with m.at(x, y, z):
            m.ext(o, 0, .002, b=.0008)
            for s in (-1, 1):
                with m.at(s * w / 2, 0, 0, rx=H): turn(m, [(.007, 0), (.005, .008), (.007, .012), (0, .016)], 8)
            P = curve([(w / 2, 0, .011), (w * .45, -.02, .014), (w * .2, -.03, .016), (0, -.026, .017), (-w * .2, -.03, .016), (-w * .45, -.02, .014), (-w / 2, 0, .011)], 16)
            m.tube(P, [.003, .004, .0055, .004, .003], 6)
    elif style == 'bar':
        P = curve([(x - w / 2, y, z), (x - w * .45, y, z + .018), (x - w * .3, y, z + .024), (x + w * .3, y, z + .024), (x + w * .45, y, z + .018), (x + w / 2, y, z)], 14)
        m.tube(P, [.006, .0045, .006, .0045, .006], 8)
        for s in (-1, 1):
            with m.at(x + s * w / 2, y, z, rx=H): turn(m, [(.01, 0), (.009, .003), (.005, .005)], 10)
    elif style == 'cup':
        with m.at(x, y, z):
            m.ext(arc(0, 0, .045, 0, PI, 12, .03) + [(-.045, -.004), (.045, -.004)], 0, .002, b=.0005)
            a, b = np.meshgrid(np.linspace(0, PI, 13), np.linspace(0, H, 6))
            G = np.stack([.038 * np.cos(a) * np.cos(b), .024 * np.sin(b), .024 * np.sin(a) * np.cos(b)], -1)
            m.grid(G, lambda c: c, both=True)
    elif style == 'ring':
        with m.at(x, y, z, rx=H): turn(m, [(.016, 0), (.014, .003), (.006, .006), (.006, .012), (0, .014)], 12)
        with m.at(x, y - .02, z + .01, rx=H): m.ring(0, 0, 0, .022, .003, 16, 6)


def escutcheon(m, x, y, z, s=1.):
    with m.at(x, y, z, sc=s):
        m.ext(mirror([(0, -.02), (.008, -.012), (.01, .005), (.006, .016), (0, .02)]), 0, .002, b=.0006)
        with m.use('matte#050505'): m.ext([(-.003, -.008), (.003, -.008), (.0015, 0), (.004, .005), (0, .009), (-.004, .005), (-.0015, 0)], .002, .0025, b=0)


def hinge(m, x, y, z, h=.07, r=.005):
    for i in range(3): m.cyl(x, y - h / 2 + i * h / 3, z, r, h / 3 - .001, 8)
    m.ball(x, y + h / 2, z, r, 6); m.ball(x, y - h / 2, z, r, 6)


def screw(m, x, y, z, r=.004, f='f'):
    with m.face(f, x, y, z), m.at(rx=H):
        turn(m, [(r, 0), (r * .9, r * .3), (r * .5, r * .5), (0, r * .55)], 8)
        with m.use('matte#0a0a0a'), m.at(ry=m.rng.uniform(0, 3)): m.box(-r * .8, r * .3, -r * .12, r * .8, r * .58, r * .12, b=0)


def rivets(m, pts, r=.005, c='#8a8478', **kw): m.fx('dots', at=[tuple(p) for p in pts], r=r, c=c, m=1., rough=.35, **kw)
def studs(m, a, b, n, r=.005, c='#a88848'): rivets(m, [lerp(V(a), V(b), t) for t in np.linspace(0, 1, n)], r, c)


def drawer(m, x0, y0, x1, y1, z, d=.022, hw='brass#a88848', style='bail', n=None, name=None, depth=.35, lip=True, key=False):
    def front():
        a, b, c, e = x0 + .002, x1 - .002, y0 + .002, y1 - .002
        m.box(a, c, z - d, b, e, z - (.004 if lip else 0), b=.0015)
        if lip:
            with m.opts(grain='u'):
                m.mould([(a + .004, c + .004), (b - .004, c + .004), (b - .004, e - .004), (a + .004, e - .004)], [(0, 0), (.003, .003), (.008, .004)], z=z - .004)
            m.quad((a + .012, c + .012, z), (b - .012, c + .012, z), (b - .012, e - .012, z), (a + .012, e - .012, z), sub=0)
        k = n or (2 if x1 - x0 > .6 else 1)
        with m.use(hw):
            for i in range(k): pull(m, lerp(x0, x1, (i + .5) / k), (y0 + y1) / 2, z, style)
            if key and k == 2: escutcheon(m, (x0 + x1) / 2, (y0 + y1) / 2, z)
    if not name: return front()
    with m.part(name, (0, 0, z), move=(0, 0, depth * .7)):
        front()
        with m.use('pine#8a6a48'):
            a, b, c, e = x0 + .015, x1 - .015, y0 + .015, y1 - .03; zb = z - d - depth
            m.box(a, c, zb, b, c + .01, z - d, b=0); m.box(a, c, zb, a + .012, e, z - d, b=0); m.box(b - .012, c, zb, b, e, z - d, b=0); m.box(a, c, zb, b, e, zb + .012, b=0)


def door(m, x0, y0, x1, y1, z, hinge_='l', name=None, d=.022, hw='brass#a88848', swing=1.7, w=None, **kw):
    w = w or min(.065, (x1 - x0) * .2)
    def leaf():
        a, b, c, e = x0 + .002, x1 - .002, y0 + .002, y1 - .002
        panelled(m, a, c, b, e, z, w, d, **kw)
        hx = b - w / 2 if hinge_ == 'l' else a + w / 2
        with m.use(hw):
            knob(m, hx, (c + e) / 2 if e - c < 1 else min(c + (e - c) / 2, 1.05), z)
            for yy in (c + .08, e - .08): hinge(m, a if hinge_ == 'l' else b, yy, z - .004, .05, .004)
    if not name: return leaf()
    with m.part(name, (x0 if hinge_ == 'l' else x1, y0, z), rot=(0, -swing if hinge_ == 'l' else swing, 0)): leaf()


# ------------------------------------------------------------------ soft forms
def weld(P, I, q=1e-5):
    _, first, inv = np.unique(np.round(P / q).astype(np.int64), axis=0, return_inverse=True, return_index=True)
    I = inv.ravel()[I]; I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    return P[first], I


def rbox(lo, hi, r, step=.02):
    """A dense rounded box as (P, N, I)."""
    lo, hi = V(lo), V(hi); ext = hi - lo; r = min(r, ext.min() * .49); ilo, ihi = lo + r, hi - r
    A = []
    for i in range(3):
        k = max(2, int(round((ihi[i] - ilo[i]) / step))); e = max(2, int(r / step * 1.5) + 1)
        a = [ilo[i] - r * math.tan(PI / 4 * (1 - j / e)) for j in range(e)]
        A.append(np.r_[a, np.linspace(ilo[i], ihi[i], k + 1), [ihi[i] + r * math.tan(PI / 4 * (j / e)) for j in range(1, e + 1)]])
    Ps, Is, o = [], [], 0
    for f in range(3):
        for sg in (-1, 1):
            i, j = [(2, 1), (0, 2), (0, 1)][f]
            I_, J_ = np.meshgrid(A[i], A[j]); P = np.zeros(I_.shape + (3,)); P[..., i] = I_; P[..., j] = J_; P[..., f] = hi[f] if sg > 0 else lo[f]
            P = P.reshape(-1, 3); t = gridtri(len(A[j]), len(A[i]))
            if np.cross(P[t[0, 1]] - P[t[0, 0]], P[t[0, 2]] - P[t[0, 0]])[f] * sg < 0: t = t[:, ::-1]
            Ps.append(P); Is.append(t + o); o += len(P)
    P, I = weld(np.concatenate(Ps), np.concatenate(Is), 1e-6)
    C = np.clip(P, ilo, ihi); N = nrm(P - C); return C + N * r, N, I


def cushion(m, x0, y0, z0, x1, y1, z1, r=.04, puff=.015, sag=0., crease=.004, tris=900, piping=False, step=None, seed=None, tuft=0, flat_bottom=True, shape=None, both=False):
    """An upholstered block: crowned faces, a hollow where it is sat on, creases drawn in from the seams."""
    lo, hi = np.minimum(V(x0, y0, z0), V(x1, y1, z1)), np.maximum(V(x0, y0, z0), V(x1, y1, z1)); ext = hi - lo; c = (lo + hi) / 2; hf = ext / 2
    seed = m.rng.randrange(9999) if seed is None else seed
    step = step or float(np.clip(ext.max() / 40, .004, .02))
    P, N, I = rbox(lo, hi, r, step)
    q = (P - c) / hf; th = int(ext.argmin()); a, b = [i for i in range(3) if i != th]
    crown_ = np.clip(1 - np.abs(q[:, a]) ** 2.2, 0, 1) * np.clip(1 - np.abs(q[:, b]) ** 2.2, 0, 1)
    side = np.sign(q[:, th]); wgt = np.abs(q[:, th]) ** 2
    under = (side < 0) & (th == 1) & flat_bottom
    D = puff * crown_ ** .7 * wgt * np.where(under, 0, np.where((side > 0) | both | (th != 1), 1., .3))
    D = D - sag * np.exp(-((q[:, a] / .55) ** 2 + ((q[:, b] - .1) / .55) ** 2)) * wgt * (side > 0)
    # side walls belly out a little
    D2 = puff * .25 * np.clip(1 - q[:, th] ** 2, 0, 1)
    # creases run in from the edges
    rim = np.maximum(np.abs(q[:, a]), np.abs(q[:, b]))
    S = P.copy(); S[:, a] *= np.where(np.abs(q[:, a]) > np.abs(q[:, b]), .25, 1.6); S[:, b] *= np.where(np.abs(q[:, a]) > np.abs(q[:, b]), 1.6, .25)
    f = 14 / max(ext.max(), .3) * .6
    cr = (noise(S, f, 3, seed, True) - .6) * sstep(.35, .95, rim) * 2.2 + noise(P, f * .35, 2, seed + 1) * 1.5
    if tuft:
        u, v = (P[:, a] - c[a]) / tuft, (P[:, b] - c[b]) / tuft; s1, s2 = u + v, u - v
        fa, fb = s1 - np.round(s1), s2 - np.round(s2)
        dd = np.hypot(fa, fb); inside = sstep(1., .8, rim) * (side > 0)
        D = D - inside * (tuft * .12 * np.exp(-(dd / .12) ** 2) + tuft * .04 * np.exp(-(np.minimum(np.abs(fa), np.abs(fb)) / .05) ** 2))
    Q = P.copy(); Q[:, th] += side * D
    Q = Q + N * ((D2 + crease * cr) * np.where(under, 0, 1))[:, None]
    if shape is not None: Q = shape(Q)
    Nn = vnormals(Q, I)
    m.dense(Q, I, tris, Nn)
    if piping:
        for sg in ((1, -1) if piping == 2 else (1,)):
            o = np.array(rrect(ext[a] - r * .56, ext[b] - r * .56, r * .9, 4)); L = np.zeros((len(o), 3))
            L[:, a] = c[a] + o[:, 0]; L[:, b] = c[b] + o[:, 1]; L[:, th] = c[th] + sg * (hf[th] - r * .28)
            if shape is not None: L = shape(L)
            with m.opts(detail=1.): m.tube(L, max(.003, min(.0045, ext[th] * .04)), 5, closed=True)


def pillow(m, x, y, z, w, h, d, rx=0, ry=0, rz=0, tris=700, dent=0., seed=None, n=28):
    """A stuffed pillow: two panels sewn at the edge, drawn in at the sides and creased toward the corners."""
    seed = m.rng.randrange(9999) if seed is None else seed
    u, v = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(-1, 1, n + 1))
    X = u * w / 2 * (1 - .1 * (1 - v ** 2)); Z = v * d / 2 * (1 - .12 * (1 - u ** 2))
    body = (np.clip(1 - np.abs(u) ** 2.4, 0, 1) * np.clip(1 - np.abs(v) ** 2.4, 0, 1)) ** .55
    G0 = np.stack([X, np.zeros_like(X), Z], -1).reshape(-1, 3)
    ang = np.arctan2(v, u); rad = np.hypot(u, v)
    S = np.stack([np.cos(ang) * 3, np.sin(ang) * 3, rad * .6], -1).reshape(-1, 3)
    cr = (noise(S, 2.2, 3, seed, True).reshape(u.shape) - .6) * sstep(.3, 1.1, rad)
    lump = noise(G0, 5, 2, seed + 3).reshape(u.shape)
    Y = h / 2 * body * (1 + .35 * lump + .5 * cr) - dent * h * np.exp(-(u ** 2 + v ** 2) / .25)
    Y = np.maximum(Y, 0) * (body > 0)
    top = np.stack([X, Y, Z], -1).reshape(-1, 3); bot = np.stack([X, -Y * .8, Z], -1).reshape(-1, 3)
    t = gridtri(n + 1, n + 1)[:, ::-1]
    P, I = weld(np.vstack([top, bot]), np.vstack([t, t[:, ::-1] + len(top)]), 1e-6)
    with m.at(x, y, z, rx=rx, ry=ry, rz=rz): m.dense(P, I, tris)


def sheetmesh(G, th=.004, mask=None):
    """Gives a grid of points thickness. Returns P, N, I, UV (metres)."""
    G = np.asarray(G, float); r, k, _ = G.shape; v = G.reshape(-1, 3); t = gridtri(r, k)
    du = np.concatenate([np.zeros((r, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
    dv = np.concatenate([np.zeros((1, k)), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0)
    return solidify(v, t, np.c_[du.ravel(), dv.ravel()], th)


def solidify(v, t, uv, th=.004):
    v = np.asarray(v, float); t = np.asarray(t, int); n = vnormals(v, t); N_ = len(v)
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); key = np.sort(e, 1)
    _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True); b = e[cnt[inv.ravel()] == 1]
    side = np.concatenate([np.c_[b[:, 1], b[:, 0], b[:, 0] + N_], np.c_[b[:, 1], b[:, 0] + N_, b[:, 1] + N_]])
    P = np.vstack([v + n * th / 2, v - n * th / 2]); I = np.vstack([t, t[:, ::-1] + N_, side])
    return P, np.vstack([n, -n]), I, None if uv is None else np.vstack([uv, uv])


def cloth(m, G, th=.005, tris=2500, uv=None, out=None):
    """A sheet of cloth with thickness through a grid."""
    G = np.asarray(G, float); r, k, _ = G.shape; v = G.reshape(-1, 3); t = gridtri(r, k)
    if out is not None:
        f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        if (f * (out(v[t].mean(1)) if callable(out) else np.asarray(out, float))).sum() < 0: t = t[:, ::-1]
    if uv is None:
        du = np.concatenate([np.zeros((r, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
        dv = np.concatenate([np.zeros((1, k)), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0); uv = np.stack([du, dv], -1)
    return clothmesh(m, v, t, np.asarray(uv).reshape(-1, 2), th, tris)


def clothmesh(m, v, t, uv, th=.005, tris=2500, mat=None):
    """Thickens a simulated sheet. The light copy is thickened after simplifying, so both faces agree."""
    v = np.asarray(v, float); t = np.asarray(t, int); mat = m.cur_m if mat is None else mat
    P, N, I, U = solidify(v, t, uv, th)
    mm = mat if np.isscalar(mat) else np.r_[mat, mat, _carry(t, mat, I[2 * len(t):] % len(v), len(v))]
    if len(I) <= tris * 1.2: return m.raw(P, I, N, U, mm)
    I2, _, _ = nv.simplify(v, t, tris // 2, np.c_[vnormals(v, t), uv], [.3, .3, .3, 1., 1.], 1.)
    used, inv = np.unique(I2, return_inverse=True); t2 = inv.reshape(-1, 3)
    P2, N2, J2, U2 = solidify(v[used], t2, np.asarray(uv)[used], th)
    m2 = mat if np.isscalar(mat) else (lambda a: np.r_[a, a, _carry(t2, a, J2[2 * len(t2):] % len(used), len(used))])(_carry(t, mat, I2, len(v)))
    with m.pair(max(th * 3, .012), True):
        with m.baked(): q = m.raw(P, I, N, U, mm)
        with m.proxy(): r = m.raw(P2, J2, N2, U2, m2); r.piece = q.piece
    return q


# ------------------------------------------------------------------ small things
def book(m, x, y, z, w, h, d, c=None, ry=0, rz=0, gilt=True, cover=None, kind='calf'):
    """A closed book lying flat, spine toward -X."""
    c = c or m.rng.choice(BOOKC); t = max(.002, h * .09)
    with m.at(x, y, z, ry=ry, rz=rz):
        with m.use(kind, c):
            m.box(-w / 2, 0, -d / 2, w / 2, t, d / 2, b=.0008); m.box(-w / 2, h - t, -d / 2, w / 2, h, d / 2, b=.0008)
            o = [(-w / 2 + .001 - h * .18 * math.sin(a), h / 2 - h / 2 * math.cos(a)) for a in np.linspace(0, PI, 7)]
            m.ext(o + [(-w / 2 + .004, h), (-w / 2 + .004, 0)], -d / 2, d / 2, b=0)
        with m.use(mat('pages#c8bc9c', axis=[0, 1, 0])): m.box(-w / 2 + .003, t, -d / 2 + .004, w / 2 - .004, h - t, d / 2 - .004, b=0, skip='tdl')
        if gilt:
            m.fx('bands', ax=[0, 0, 1], pitch=d / 5, duty=.08, c='#a88848', m=1., r=.4, box=[-w / 2 - h * .2, t, -d / 2, -w / 2 + .001, h - t, d / 2], on=kind)
        if cover: m.image(cover, 0, h, 0, w * .97, d * .97, 't', 'plain')


def cord(m, pts, r=.003, n=30, seg=5): m.tube(curve(pts, n), r, seg)


def coilpath(pts, R, r, pitch=None, n=None, seg=5):
    """A coiled flex following a path."""
    C = curve(pts, 200); L = np.linalg.norm(np.diff(C, axis=0), axis=1).sum(); pitch = pitch or r * 2.6; turns = L / pitch
    C = resample(C, int(turns * 8) + 1); T, F_ = frames_(C); t = np.linspace(0, 1, len(C)); a = t * turns * TAU
    e = np.minimum(1, np.minimum(t, 1 - t) * 25)
    return C + (np.cos(a)[:, None] * F_[:, 0] + np.sin(a)[:, None] * F_[:, 1]) * (R * e)[:, None]


def flex(m, pts, R=.006, r=.0025, seg=4):
    with m.opts(detail=1.): m.tube(coilpath(pts, R, r), r, seg, caps=False)


def paper(m, img, x, y, z, w, d, ry=0, curl=.004, cls='paper', back='paper#d0c6ac', n=8, sub=(0, 0, 1, 1), fold=0., **kw):
    """A loose sheet lying flat, its top toward -Z, never quite flat."""
    with m.at(x, y, z, ry=ry):
        u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, n + 1)); ph = m.rng.uniform(0, 6); cn = m.rng.randrange(4)
        cu, cv = (u if cn & 1 else 1 - u), (v if cn & 2 else 1 - v)
        Y = curl * (.4 + .4 * np.sin(u * 3 + ph) * np.cos(v * 2 + ph) + 2.5 * np.clip((cu + cv - 1.3) / .7, 0, 1) ** 2) + .0006
        if fold: Y = Y + fold * np.abs(((v * 3) % 2) - 1)
        G = np.stack([(u - .5) * w, Y, (.5 - v) * d], -1)
        kw.setdefault('under', 'paper'); kw.setdefault('show', .4)
        m.skinmap(img, G, (0, 1, 0), cls, sub, **kw)
        if back:
            with m.use(back): m.grid(G - [0, .0005, 0], (0, -1, 0))
        return G


def soft(m, x, y, z, w, h, d, rx=0, ry=0, rz=0, tris=800, dent=0., seed=None, fabric='cotton'):
    """A simulated pillow."""
    import sim
    seed = m.rng.randrange(4) if seed is None else seed
    P, T, U = sim.stuffed(round(w, 2), round(d, 2), round(h, 2), seed, fabric, dent)
    with m.at(x, y, z, rx=rx, ry=ry, rz=rz): return m.dense(P, T, tris, None, U)


def pad(m, x0, y0, z0, x1, y1, z1, tris=1000, sag=0., seed=None, piping=True, fabric='cotton', crease=.004):
    """A boxed seat or back cushion, its thin side along Y, settled and creased by use."""
    h = y1 - y0; k = .8 if fabric == 'leather' else 1.2
    cushion(m, x0, y0, z0, x1, y1 - h * .08, z1, min(.045, h * .32), h * .1, sag, crease * k, tris, 2 if piping else 0, seed=seed)


def vessel(m, levels, n=40, smooth=3, caps='', **kw):
    """A smooth skin through horizontal sections [(y, half width, half depth, z centre, squareness), ...], outside on the right going up."""
    L = np.array([(*l, *([0, 2.][len(l) - 3:])) for l in levels], float)
    if smooth: L = spline(L, smooth)
    a = np.linspace(0, TAU, n, endpoint=False); c, s = np.cos(a), np.sin(a)
    R = [np.c_[max(w, 1e-4) * np.sign(c) * np.abs(c) ** (2 / e), np.full(n, y), z + max(d, 1e-4) * np.sign(s) * np.abs(s) ** (2 / e)] for y, w, d, z, e in L]
    kw.setdefault('crease', -.5); kw.setdefault('_check', False); kw.setdefault('flip', not kw.pop('inside', False))
    m.loft(R, caps=caps, **kw)
    return np.array(R)
