"""Finer modelling for the swamp sets: sculpted wood and rock, hand-hewn boards, soft cloth,
and foliage cut from nature's atlas so it sways and lights like the plants around it."""
import sys, os, re, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *

UP = V((0, 1, 0))


def lit(id, gain=(1, 1, 1), **ex):
    """Library material brightened or tinted beyond what vertex colours allow."""
    return M(id, None, ex.pop('var', .06), ex.pop('uv', 1.0), color=[round(c, 3) for c in gain], **ex)


def mixc(a, b, t): return tuple(lerp(x, y, t) for x, y in zip(a, b))
def mulc(a, k): return tuple(x * k for x in a)
def ring(a): return V((math.sin(a), 0, math.cos(a)))
def rv(k=1.0): return V((jit(k), jit(k), jit(k)))
def perp(d):
    d = V(d).normalized(); r = UP if abs(d.y) < .9 else V((1, 0, 0)); return d.cross(r).normalized()


# ------------------------------------------------------------------ foliage
_src = open(os.path.join(ROOT, 'nature', 'atlas.js')).read()
CELLS = json.loads(re.search(r'cells: (\[.*?\])', _src).group(1))
COLS = int(re.search(r'cols: (\d+)', _src).group(1)); ROWS = (len(CELLS) + COLS - 1) // COLS
HANGS = {'willow', 'moss', 'vine'}


def cell(name, sub=(0, 0, 1, 1)):
    """(u0, v0, u1, v1) in kit UVs (v up)."""
    i = CELLS.index(name); x, y = i % COLS, i // COLS; e = .006
    a, b, c, d = max(sub[0], e), max(sub[1], e), min(sub[2], 1 - e), min(sub[3], 1 - e)
    return ((x + a) / COLS, 1 - (y + d) / ROWS, (x + c) / COLS, 1 - (y + b) / ROWS)


SOLIDC = cell('solid', (.1, .1, .4, .9))
GRASS = M('flora', var=0, sway='plant')
SHRUB = M('flora', var=0, sway='bush')
HANG = M('flora', var=0, sway='hang')
BOUGH = M('flora', var=0, sway='tree')
STILL = M('flora', var=0, sway='still')


def flowercell(i): return cell('flowers' if i % 8 < 4 else 'flowers2', ((i % 2) / 2, (i % 4 // 2) / 2, (i % 2) / 2 + .5, (i % 4 // 2) / 2 + .5))


def _fmesh(s, m, verts, faces, uvs, cols, nrms, wind):
    base = len(s.p.v); s.mesh(m, verts, faces, uvs, True, cols, nrms)
    for i, w in enumerate(wind): s.p.wind[base + i] = w


def ribbon(s, pts, w, side, rect, col=(1, 1, 1), m=GRASS, sway=(0, 1), occ=(.4, 1), nrm=None, hang=False, fold=0.0, col1=None, flip=False):
    """Foliage strip from root to tip. w is the half width, or one per point."""
    P = [V(p) for p in pts]; n = len(P); u0, v0, u1, v1 = rect
    if hang: v0, v1 = v1, v0
    if flip: u0, u1 = u1, u0
    ks = (-1, 0, 1) if fold else (-1, 1); K = len(ks)
    verts, uv, cl, nr, wd = [], [], [], [], []
    for i in range(n):
        t = i / (n - 1); T = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized()
        sd = V(side); sd = (sd - T * sd.dot(T)).normalized(); fn = sd.cross(T)
        if fn.y < 0: fn = -fn
        ww = w[i] if hasattr(w, '__len__') else w
        c = mixc(col, col1, t) if col1 else col
        for k in ks:
            verts.append(P[i] + sd * ww * k + fn * abs(k) * ww * fold)
            uv.append((lerp(u0, u1, (k + 1) / 2), lerp(v0, v1, t)))
            cl.append(c); wd.append((lerp(*sway, t), lerp(*occ, t)))
            nr.append(V(nrm) if nrm is not None else (fn * .5 + UP * .6 + sd * k * fold).normalized())
    faces, uvs = [], []
    for i in range(n - 1):
        for k in range(K - 1):
            a = i * K + k; f = (a, a + 1, a + K + 1, a + K); faces.append(f); uvs.append([uv[j] for j in f])
    _fmesh(s, m, verts, faces, uvs, cl, nr, wd)


def sprig(s, c, right, up, rect, col=(1, 1, 1), m=SHRUB, nrm=None, centre=None, sway=.5, occ=1.0, sway0=None, occ0=None):
    c, right, up = V(c), V(right), V(up); u0, v0, u1, v1 = rect
    vs = [c - right - up, c + right - up, c + right + up, c - right + up]
    fn = right.cross(up).normalized()
    if centre is not None: nr = [((q - V(centre)).normalized() + UP * .3).normalized() for q in vs]
    else: nr = [V(nrm) if nrm is not None else fn] * 4
    a0 = sway if sway0 is None else sway0; o0 = occ if occ0 is None else occ0
    _fmesh(s, m, vs, [(0, 1, 2, 3)], [[(u0, v0), (u1, v0), (u1, v1), (u0, v1)]], [col] * 4, nr, [(a0, o0), (a0, o0), (sway, occ), (sway, occ)])


SHAG = M('flora', var=0, sway='plant', map='shag')
BEARD = M('flora', var=0, sway='hang', map='shag')
LOCKS = [(.004, .504, .496, .996), (.504, .504, .996, .996), (.004, .004, .496, .496), (.504, .004, .996, .496)]


def shag(s, p, n, L=1.0, w=None, col=(1, 1, 1), droop=.6, lock=None, m=SHAG, seg=3, rise=.6, occ=.35, out=None, flow=.7, roll=.9):
    """A lock of long grass springing off a surface and arching away downhill."""
    p, n = V(p), V(n).normalized()
    d = V(out) if out is not None else V((n.x, 0, n.z))
    if d.length < .12: d = ring(rnd(0, TAU))
    d = d.normalized() + rv(.4); d.y = 0; d.normalize()
    along = (d - n * d.dot(n)).normalized()
    lift = (n + UP * .6).normalized()
    w = w or L * .5
    pts = [p - n * .1 + (lift * rise * t + along * flow * t ** 1.3 - UP * droop * t * t) * L for t in [i / seg for i in range(seg + 1)]]
    side = along.cross(n).normalized(); side = (side + n * jit(roll)).normalized()
    ribbon(s, pts, w, side, LOCKS[R.randrange(2) if lock is None else lock], col, m, (0, .8), (occ, 1), (n + UP * .6).normalized(), flip=R.random() < .5)


def tussock(s, p, h=.7, n=3, col=(1, 1, 1), kind=None, lean=.3, m=None, seg=2):
    p = V(p); a0 = rnd(0, PI)
    for i in range(n):
        d = ring(a0 + i * PI / n + jit(.3)); l = d.cross(UP) * lean * h * pick((-1, 1)); hh = h * rnd(.8, 1.15)
        pts = [p - UP * .04 + UP * hh * (k / seg) + l * (k / seg) ** 2 for k in range(seg + 1)]
        ribbon(s, pts, h * .55, d, cell(kind) if kind else LOCKS[2], mulc(col, rnd(.85, 1)), m or (GRASS if kind else SHAG), (0, 1), (.35, 1), (UP + l * 2).normalized(), flip=R.random() < .5)


def beard(s, p, L=2.0, w=None, col=(1, 1, 1), yaw=None, n=2, lean=(0, 0, 0)):
    """Strands of hanging moss."""
    p = V(p); w = w or L * .6; a = rnd(0, PI) if yaw is None else yaw; lean = V(lean)
    for i in range(n):
        d = ring(a + i * PI / n)
        pts = [p + lean * t ** .7 + V((0, -L * t, 0)) for t in (0, .35, .7, 1)]
        ribbon(s, pts, w / 2, d, LOCKS[3], col, BEARD, (0, 1), (.6, 1), (d.cross(UP) * .4 + UP * .8).normalized(), flip=R.random() < .5)


def blades(s, p, n=6, h=1.0, w=.03, c0='#2c4018', c1='#8a9a40', lean=.6, seg=4, spread=.2, m=GRASS):
    """Long arching sword leaves."""
    p = V(p); a, b = lin(c0), lin(c1)
    for i in range(n):
        d = ring(rnd(0, TAU)); o = p + d * spread * R.random(); hh = h * rnd(.6, 1.1); l = lean * hh * rnd(.4, 1.3)
        pts = [o + d * l * t ** 1.6 + UP * hh * (t * 1.3 - .55 * lean * t ** 2.5) for t in [k / seg for k in range(seg + 1)]]
        f = rnd(.8, 1.1)
        ribbon(s, pts, [w * (1 - (k / seg) ** 1.8) * (.6 + .6 * math.sin(min(1, k / seg * 2 + .3))) + .002 for k in range(seg + 1)], d.cross(UP), SOLIDC, mulc(a, f), m, (0, 1), (.3, 1), (UP + d * .5).normalized(), col1=mulc(b, f))


def dangle(s, p, L=1.5, w=None, kind='moss', col=(1, 1, 1), yaw=None, n=2, m=HANG, lean=(0, 0, 0)):
    """Hanging moss, vine or willow strands."""
    p = V(p); w = w or L * .45; a = rnd(0, PI) if yaw is None else yaw; lean = V(lean)
    for i in range(n):
        d = ring(a + i * PI / n)
        pts = [p + lean * t + V((0, -L * t, 0)) + d.cross(UP) * .05 * L * math.sin(t * 3) for t in (0, .5, 1)]
        ribbon(s, pts, w / 2, d, cell(kind), col, m, (0, 1), (.6, 1), (d.cross(UP) * .4 + UP * .8).normalized(), hang=kind in HANGS, flip=R.random() < .5)


def frond(s, o, a, L=1.0, W=.3, kind='fern', rise=1.1, droop=.8, col=(1, 1, 1), seg=4, m=GRASS):
    d = ring(a); o = V(o)
    pts = [o + d * L * t * .85 + UP * L * (rise * t - droop * t * t) for t in [k / seg for k in range(seg + 1)]]
    ribbon(s, pts, W, d.cross(UP), cell(kind), mulc(col, rnd(.85, 1)), m, (0, .8), (.4, 1), fold=.2)


def fern(s, o, k=1.0, n=8, col=(1, 1, 1)):
    for i in range(n): frond(s, o, i / n * TAU + jit(.3), rnd(.7, 1.1) * k, .3 * k, rise=rnd(.9, 1.4), col=col, seg=3)


def leafy(s, c, r, count=14, size=None, kinds=('oak', 'oak2'), col=(1, 1, 1), m=BOUGH, squash=.75, crown=None, sway=.6):
    c = V(c); size = size or r * .6; crown = V(crown) if crown is not None else c
    for i in range(count):
        y = 1 - 2 * (i + .5) / count; a = i * 2.4 + rnd(); q = math.sqrt(max(0, 1 - y * y))
        d = (V((q * math.cos(a), y, q * math.sin(a))) + rv(.25)).normalized(); sh = rnd(.55, 1)
        p = c + V((d.x, d.y * squash, d.z)) * r * sh
        fn = (d + rv(.7)).normalized(); t1 = fn.cross(rv() + V((0, .01, 0))).normalized(); t2 = fn.cross(t1)
        z = size * rnd(.8, 1.2); g = (p - crown + V((0, 1e-3, 0))).normalized()
        oc = clamp(.35 + .5 * (sh - .5) + .3 * (d.y * .5 + .5) + .15 * g.y, .25, 1)
        k = rnd(.85, 1)
        sprig(s, p, t1 * z, t2 * z, cell(pick(kinds)), (col[0] * k * rnd(.92, 1), col[1] * k, col[2] * k * rnd(.85, 1)), m, (d * .55 + g * .45 + UP * .25).normalized(), sway=sway, occ=oc)


def bloom(s, c, nrm, size=.1, col='#ffffff', i=None, m=SHRUB, sway=.4):
    """Flower head as a shallow cup."""
    c, nrm = V(c), V(nrm).normalized(); t1 = perp(nrm); t2 = nrm.cross(t1); u0, v0, u1, v1 = flowercell(R.randrange(8) if i is None else i)
    cc = lin(col) if isinstance(col, str) else col
    vs = [c - nrm * size * .25]; uv = [((u0 + u1) / 2, (v0 + v1) / 2)]; nr = [nrm]
    for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        vs.append(c + (t1 * x + t2 * y) * size); uv.append((u0 if x < 0 else u1, v0 if y < 0 else v1)); nr.append((nrm + (t1 * x + t2 * y) * .4).normalized())
    F = [(0, 1 + k, 1 + (k + 1) % 4) for k in range(4)]
    _fmesh(s, m, vs, F, [[uv[j] for j in f] for f in F], [cc] * 5, nr, [(sway, 1)] * 5)


def stalk(s, pts, r0, col='#4a6a28', m=GRASS, n=4, r1=None):
    P = [V(p) for p in pts]; r1 = r0 * .6 if r1 is None else r1; c = lin(col)
    verts, uv, wd, nr, F = [], [], [], [], []
    u = perp(P[1] - P[0])
    for i, q in enumerate(P):
        t = i / (len(P) - 1); T = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); u = (u - T * u.dot(T)).normalized(); w = T.cross(u)
        for k in range(n):
            a = TAU * k / n; d = u * math.cos(a) + w * math.sin(a)
            verts.append(q + d * lerp(r0, r1, t)); nr.append(d); uv.append((SOLIDC[0] + .01, SOLIDC[1] + .01)); wd.append((t, .5 + .5 * t))
        if i: F += [((i - 1) * n + k, (i - 1) * n + (k + 1) % n, i * n + (k + 1) % n, i * n + k) for k in range(n)]
    _fmesh(s, m, verts, F, [[uv[j] for j in f] for f in F], [c] * len(verts), nr, wd)


def grow(s, kind, p, k=1.0, yaw=None, **o):
    """Ask nature to plant one of its own models here (folded into def.nature.plants)."""
    q = s.w(p); d = s.stack[-1].to_3x3() @ V((math.sin(yaw or 0), 0, math.cos(yaw or 0)))
    y = math.atan2(d.x, d.z) if yaw is not None else rnd(0, TAU)
    key = kind + ('|' + json.dumps(o, sort_keys=True) if o else '')
    only = s._only()
    if only: key += '#' + json.dumps(only, sort_keys=True)
    s.meta.setdefault('grow', {}).setdefault(key, []).append([round(q.x, 2), round(q.y, 2), round(q.z, 2), round(y, 2), round(k, 2)])


# ------------------------------------------------------------------ sculpted wood
def resample(pts, step):
    P = [V(p) for p in pts]; L = sum((b - a).length for a, b in zip(P, P[1:]))
    return curve(P, max(1, round(L / step / (len(P) - 1))))


def gnarl(s, m, pts, r0, r1, n=12, step=None, flutes=5, depth=.16, twist=.5, knots=.12, pw=1.0, flat=1.0, up=None, col=None, cap=True, sd=None, flare=0.0, rfn=None, jag=0.0):
    """A sculpted limb: twisting flutes, burls and a wandering section. col(t, up, p) tints it."""
    m = mat(m); sd = rnd(0, 50) if sd is None else sd
    P = resample(pts, step or clamp(max(r0, r1) * .7, .08, .8)); N = len(P)
    t0 = (P[1] - P[0]).normalized(); ref = V(up) if up else (UP if abs(t0.y) < .9 else V((1, 0, 0)))
    u = t0.cross(ref).normalized()
    circ = TAU * max(r0, r1) * m.uvs; verts, faces, uvs, cl = [], [], [], []; dist = 0.0; D = []
    burls = [(rnd(0, 1), rnd(0, TAU), rnd(.5, 1.2)) for _ in range(int(2 + N / 8))]
    for i, c in enumerate(P):
        if i: dist += (c - P[i - 1]).length
        D.append(dist); t = i / (N - 1)
        T = (P[min(i + 1, N - 1)] - P[max(i - 1, 0)]).normalized()
        u = u - T * u.dot(T); u = u.normalized() if u.length > 1e-4 else perp(T); w = T.cross(u)
        r = lerp(r0, r1, t ** pw) * (1 + flare * max(0, 1 - t * 6) ** 2)
        if rfn: r = rfn(t, r)
        r *= 1 + knots * .6 * nz(dist * .9 / max(r0, .2) + sd, 3.3)
        for k in range(n):
            a = TAU * k / n; ph = a * flutes + dist * twist / max(r0, .2) * .5 + 1.5 * nz(dist * .3 / max(r0, .2) + sd, 1.1)
            fl = math.sin(ph); fl = math.copysign(abs(fl) ** .7, fl)
            rr = r * (1 + depth * fl + knots * nz(math.cos(a) * 1.5 + sd, math.sin(a) * 1.5, dist * 2 / max(r0, .2)))
            for bt, ba, bk in burls:
                e = ((t - bt) * N / 3) ** 2 + (math.atan2(math.sin(a - ba), math.cos(a - ba)) * 1.6) ** 2
                if e < 4: rr += r * knots * 2.2 * bk * math.exp(-e)
            d = u * math.cos(a) + w * math.sin(a) * flat
            q = c + d * rr
            if jag and i == N - 1: q += T * jag * r * (nz(math.cos(a) * 2 + sd, math.sin(a) * 2) + .6)
            verts.append(q)
            sh = .78 + .22 * (fl * .5 + .5) if depth else 1
            cc = col(t, d.y, q) if col else 1
            cl.append(cc * sh if isinstance(cc, (int, float)) else mulc(cc, sh))
    for i in range(N - 1):
        for k in range(n):
            k2 = (k + 1) % n; faces.append((i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k))
            a0, a1 = k / n * circ, (k + 1) / n * circ
            uvs.append([(a0, D[i] * m.uvs), (a1, D[i] * m.uvs), (a1, D[i + 1] * m.uvs), (a0, D[i + 1] * m.uvs)])
    if cap:
        for i, rev in ((0, True), (N - 1, False)):
            T = (P[min(i + 1, N - 1)] - P[max(i - 1, 0)]).normalized()
            b = len(verts); rg = [verts[i * n + k] for k in range(n)]
            verts += rg; verts.append(P[i] + T * (-.3 if rev else .3) * (r0 if rev else r1) * (0 if jag else 1)); cl += [cl[i * n]] * (n + 1)
            for k in range(n):
                f = (b + k, b + (k + 1) % n, b + n); faces.append(f[::-1] if rev else f)
                uvs.append([(math.cos(TAU * (j - b) / n) * .3, math.sin(TAU * (j - b) / n) * .3) if j < b + n else (0, 0) for j in faces[-1]])
    s.mesh(m, verts, faces, uvs, True, cl)
    return P


def rootlet(s, m, pts, r0, r1=.04, forks=1, **k):
    """A root that splits as it runs."""
    k.setdefault('n', 10 if r0 > .3 else 7); k.setdefault('depth', .12); k.setdefault('flutes', 4)
    P = gnarl(s, m, pts, r0, r1, **k)
    for _ in range(forks):
        i = int(len(P) * rnd(.35, .65)); a = P[i]; T = (P[i + 1] - a).normalized(); r = lerp(r0, r1, i / len(P)) * .6
        side = T.cross(UP).normalized() * pick((-1, 1)); L = r * rnd(8, 14)
        e = a + (T + side * .9).normalized() * L; e.y = min(e.y, P[-1].y) - .2
        mid = a.lerp(e, .45) + UP * L * .12 + side * L * .1
        gnarl(s, m, [a, mid, a.lerp(e, .8) + UP * L * .05, e], r, r1 * .7, n=max(5, k['n'] - 3), depth=.1, flutes=3, col=k.get('col'))
    return P


def lash(s, c, axis, r, turns=4, t=.025, m=ROPE):
    """Rope wound round a post."""
    c, axis = V(c), V(axis).normalized(); u = perp(axis); w = axis.cross(u); n = turns * 10
    pts = [c + axis * ((i / 10 - turns / 2) * t * 2.1) + (u * math.cos(i / 10 * TAU) + w * math.sin(i / 10 * TAU)) * (r + t * .6) for i in range(n + 1)]
    s.tube(m, pts, t, 4, cap=False)


def mossy(base=(1, 1, 1), moss=(.62, .78, .4), amt=.5, f=.8):
    """Tint for gnarl(): green where the limb faces up."""
    return lambda t, up, p: mixc(base, moss, smooth((up - .2 + nz(p.x, p.y, p.z, f) * .8) * 2) * amt)


# ------------------------------------------------------------------ hewn timber
def hewn(s, m, x, y, z, w, h, t=.08, rough=1.0, top=None, bot=None, seg=None, taper=0.0, bow=.01, col=None, grain=True):
    """A thick hand-split board standing on (x, y, z), facing +Z, with worn arrises and a ragged end.
    top(u) and bot(u) give heights across the width (u -1..1)."""
    m = mat(m); sd = rnd(0, 90); seg = seg or max(2, min(8, int(h / .45)))
    top = top or (lambda u: h - abs(nz(u * 2 + sd, 1)) * .08 * rough)
    bot = bot or (lambda u: 0)
    # section: front face with chamfers, back face
    b = min(.018, w * .1, t * .3)
    sec = [(-1, -1, 0), (-1, 1, 1), (-1, 1, 2), (0, 1, 2), (1, 1, 2), (1, 1, 1), (1, -1, 0)]
    verts, faces, uvs, cl, U = [], [], [], [], []
    ou, ov = rnd(0, 9), rnd(0, 9); lean = jit(.02) * rough; K = len(sec)
    for j in range(seg + 1):
        v = j / seg
        for (su, sf, ch) in sec:
            hw = w / 2 * (1 - taper * v) + (nz(v * h * 1.5 + sd, su * 3) * .012 * rough if su else 0)
            px = su * (hw - (b if ch == 2 else 0)) + lean * v * h
            pz = (-t / 2 if sf < 0 else t / 2 - (b if ch == 1 else 0)) + (b * .5 if su == 0 else 0)
            pz += bow * math.sin(v * PI) * rough + nz(v * 3 + sd, su) * .004 * rough
            py = lerp(bot(su), top(su), v)
            verts.append((x + px, y + py, z + pz)); U.append((px * m.uvs + ou, py * m.uvs + ov) if grain else (py + ou, px + ov))
            cl.append(col(v, su) if col else 1)
    for j in range(seg):
        for k in range(K):
            k2 = (k + 1) % K; f = (j * K + k, j * K + k2, (j + 1) * K + k2, (j + 1) * K + k); faces.append(f); uvs.append([U[i] for i in f])
    for j, rev in ((0, True), (seg, False)):
        f = [j * K + k for k in range(K)]
        if rev: f.reverse()
        faces.append(f); uvs.append([(verts[i][0], verts[i][2]) for i in f])
    s.mesh(m, verts, faces, uvs, False, cl)


def hewnwall(s, m, x0, x1, y, h, z=0.0, w=.3, t=.08, top=None, holes=(), gap=.015, **k):
    x = x0
    while x < x1 - .03:
        bw = min(w * rnd(.7, 1.3), x1 - x)
        if x1 - x - bw < w * .45: bw = x1 - x
        cx = x + bw / 2; hh = (top(cx) if top else h) + jit(.06)
        segs = [(0, hh)]
        for (a, b, ya, yb) in holes:
            if a < cx < b: segs = [q for (u, v) in segs for q in ((u, min(v, ya)), (max(u, yb), v)) if q[1] - q[0] > .05]
        for u, v in segs: hewn(s, m, cx, y + u, z + jit(.012), bw - gap, v - u, t, **k)
        x += bw


def spar(s, m, a, b, w=.16, d=None, rough=1.0, up=None):
    """A rough-squared beam from a to b."""
    a, b = V(a), V(b); dv = b - a
    with s.at(m=s._along(a, dv, up)): hewn(s, m, 0, 0, 0, w, dv.length, d or w, rough, top=lambda u: dv.length, bow=.015)


def peg(s, x, y, z, r=.025, m=None):
    s.cyl(m or M('wood_beam', '#a89880'), x, y, z, r, .03, n=6, rx=PI / 2, b=0)


# ------------------------------------------------------------------ stone and earth
def stone(s, m, x, y, z, r, sc=(1, .7, 1), sub=2, rough=.22, cuts=5, moss=0.0, flat=-.35, yaw=None, sd=None):
    """Weathered stone with chipped planes and moss on top."""
    sd = rnd(0, 100) if sd is None else sd
    cols = (lambda q: mixc((.75 + .25 * clamp(q.y + .6),) * 3, (.6, .78, .38), smooth((q.y - .35 + nz(q.x * 2 + sd, q.z * 2) * .6) * 2.5) * moss))
    s.blob(m, x, y, z, r, sc, sub=sub, rough=rough, f=1.3, sd=sd, flat=flat * r * sc[1] if flat is not None else None, yaw=rnd(0, TAU) if yaw is None else yaw, cuts=cuts, cols=cols)


def flag(s, m, x, y, z, r, t=.12, yaw=None, n=9, sc=1.0):
    """A worn flat stepping stone."""
    sd = rnd(0, 50)
    prof = [(r * .95, -t), (r, -t * .3), (r * .93, 0), (r * .6, t * .12), (0, t * .15)]
    s.lathe(m, prof, x, y, z, n=n, yaw=rnd(0, TAU) if yaw is None else yaw, s=(sc, 1, 1 / sc), sharp=80, rfn=lambda a, h, rr: rr * (1 + .22 * nz(math.cos(a) * 1.2 + sd, math.sin(a) * 1.2)))


def crag(s, m, x, y, z, r, h, n=14, k=8, sub=0, lean=(0, 0), strata=.12, taper=.6, sd=None, col=None, sc=(1, 1), rough=.25, yaw=0):
    """A layered rock pillar or outcrop standing on (x, y, z)."""
    sd = rnd(0, 60) if sd is None else sd
    def f(u, v):
        a = u * TAU; ca, sa = math.cos(a), math.sin(a)
        hh = v * h
        rr = r * lerp(1.15, taper, v ** .8)
        rr *= 1 + rough * fbm(ca * 1.1 + sd, v * h / r * .8, sa * 1.1, 1, 3)
        band = (hh / (h / 5) + .4 * nz(ca + sd, sa)) % 1
        rr *= 1 + strata * (1 - band) * (1 if v < .98 else 0)
        if v > .85: rr *= math.sqrt(max(0, 1 - ((v - .85) / .15) ** 2)) * .9 + .1 * (1 - v) / .15
        return V((sa * rr * sc[0] + lean[0] * v, hh + .08 * h * nz(ca * 1.5 + sd, sa * 1.5) * v, ca * rr * sc[1] + lean[1] * v))
    with s.at(x, y, z, yaw):
        s.grid(m, f, n, k, uv=(0, 0, TAU * r * mat(m).uvs, h * mat(m).uvs), cols=col or (lambda u, v: .7 + .3 * v))


class Surface:
    """Ray queries against geometry added to the scene since `mark`."""
    def __init__(self, s, since=0, part=None):
        P = part or s.p; self.inv = s.stack[-1].inverted()
        vs = [self.inv @ v for v in P.v]
        self.t = BVHTree.FromPolygons(vs, [f for f in P.f[since:]], epsilon=0.0)

    def down(self, x, z, y=100):
        h = self.t.ray_cast(V((x, y, z)), V((0, -1, 0)))
        return (h[0], h[1]) if h[0] is not None else (None, None)

    def cast(self, o, d, far=200):
        h = self.t.ray_cast(V(o), V(d).normalized(), far)
        return (h[0], h[1]) if h[0] is not None else (None, None)

    def y(self, x, z, d=0.0):
        p, _ = self.down(x, z); return p.y if p is not None else d


def skin(s, m, f, nu, nv, col=None, uvk=1.0, wrap=False, flip=False, keep=None):
    """Smooth parametric surface with UVs measured along it. f(u, v) -> point; col(p, n, u, v); keep(p) drops faces."""
    m = mat(m); G = [[V(f(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
    U = [[0.0] * (nu + 1) for _ in G]; W = [[0.0] * (nu + 1) for _ in G]
    for j in range(nv + 1):
        for i in range(1, nu + 1): U[j][i] = U[j][i - 1] + (G[j][i] - G[j][i - 1]).length
    for i in range(nu + 1):
        for j in range(1, nv + 1): W[j][i] = W[j - 1][i] + (G[j][i] - G[j - 1][i]).length
    mid = [sum(U[j][i] for j in range(nv + 1)) / (nv + 1) for i in range(nu + 1)]
    idx = lambda i, j: j * (nu + 1) + i
    verts = [p for row in G for p in row]; cl = []
    if col:
        for j in range(nv + 1):
            for i in range(nu + 1):
                a = G[j][min(i + 1, nu)] - G[j][max(i - 1, 0)]; b = G[min(j + 1, nv)][i] - G[max(j - 1, 0)][i]
                n = a.cross(b).normalized() * (-1 if flip else 1); cl.append(col(G[j][i], n, i / nu, j / nv))
    faces, uvs = [], []; k = uvk * m.uvs
    for j in range(nv):
        for i in range(nu):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            if keep and not keep((G[j][i] + G[j + 1][i + 1]) / 2): continue
            if flip: q.reverse()
            faces.append([idx(a, b) for a, b in q]); uvs.append([(mid[a] * k, W[b][a] * k) for a, b in q])
    s.mesh(m, verts, faces, uvs, True, cl or None)
    return G


# ------------------------------------------------------------------ cloth and soft things
def cloth(s, m, f, nu=10, nv=8, col=None, uvk=1.0):
    """Two-sided cloth sheet."""
    s.grid(m, f, nu, nv, two=True, cols=col)


def cushion(s, m, x, y, z, w, h, d, yaw=0, rx=0, rz=0, puff=.25, n=6, sag=0.0, col=None):
    """A stuffed cushion or mattress centred on (x, y, z)."""
    sd = rnd(0, 40)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=n, use_grid_fill=True)
    verts, cl = [], []
    for v in bm.verts:
        p = v.co.copy(); q = p.normalized() * 1.25
        r = p.lerp(q, puff + .2)
        e = 1 - max(abs(p.x), abs(p.z)) if h < min(w, d) else 1 - max(abs(p.x), abs(p.y))
        o = V((r.x * w / 2, r.y * h / 2, r.z * d / 2))
        o += V((p.x * w, p.y * h, p.z * d)) * (puff * .25 * e)
        o.y -= sag * h * max(0, 1 - (p.x ** 2 + p.z ** 2)) * clamp(p.y)
        o += noise.noise_vector(p * 2.2 + V((sd, 0, 0))) * min(w, h, d) * .06
        verts.append(o); cl.append(col(p) if col else .8 + .2 * clamp(p.y * .5 + .6))
    faces = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    with s.at(x, y, z, yaw, rx, rz): s.mesh(m, verts, faces, None, True, cl)


def patch(s, m, c, w, h, yaw=0, rz=0, rx=0):
    with s.at(*c, yaw=yaw, rx=rx, rz=rz):
        s.grid(m, lambda u, v: ((u - .5) * w + jit(.01), (v - .5) * h + jit(.01), .012), 2, 2, two=True)
