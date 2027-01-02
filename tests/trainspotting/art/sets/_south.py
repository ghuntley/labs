"""Shared modelling kit for the sets of acts `fall` and `london`: rooms, fittings, furniture and clutter.
Furniture stands on the origin of the current frame and faces +Z. Wall fittings sit on z=0 and face +Z."""
import math, random, contextlib, os
import numpy as np
from common import *
from arch import poster as _poster
import dress as _dress
from plan import PLAN

H90 = PI / 2

# ------------------------------------------------------------ decals placed by hand survive the automatic dressing
if not getattr(_dress, '_south', False):
    _orig = _dress.dress

    def _both(st, extra):
        bits = list(getattr(st, 'bits', []))
        if not getattr(st, 'nodress', False): _orig(st, extra)
        else: st.meta['wear'] = round(st.meta.get('neglect', .5), 2)
        if bits:
            b = np.array(bits, np.float32); st.clutter = b if st.clutter is None else np.concatenate([b, st.clutter])
    _dress.dress = _both; _dress._south = True


def decal(m, kind, x, y, w, h=None, a=.8, z=0, rot=0):
    """Decal on the wall plane z, centred at (x, y)."""
    _dress.decal(m, kind, x, y, w, h, z, a, False, rot)


def stain(m, kind, x, z, w, h=None, a=.7, y=0, rot=None):
    """Decal on the floor."""
    _dress.floordecal(m, kind, x, z, w, h, y, m.rng.uniform(0, 6.28) if rot is None else rot, a)


def cstain(m, kind, x, y, z, w, h=None, a=.7):
    with m.at(x, y, z, ry=m.rng.uniform(0, 6.28), rx=H90): decal(m, kind, 0, 0, w, h, a)


def grime(s, rm, n=8, kinds=('stain', 'damp', 'mould', 'crack', 'drip'), seed=0, a=.6, size=(.6, 1.3), sides='nsew', avoid=()):
    """Scatters marks over the walls of a room, clear of its openings."""
    r = random.Random(seed)
    for _ in range(n):
        k = r.choice(sides); lo, hi = (rm.x0, rm.x1) if k in 'ns' else (rm.z0, rm.z1)
        kind = r.choice(kinds); w = r.uniform(*size); c = r.uniform(lo + w / 2, hi - w / 2) if hi - lo > w else (lo + hi) / 2
        y = r.uniform(.6, rm.H - .6) if kind not in ('drip', 'mould') else rm.H - w * .5 - .05
        if kind == 'grime': y = .45
        u = rm.u(k, c)
        if any(abs(o['x'] - u) < o['w'] / 2 + w / 2 and o.get('y', 0) - w / 2 < y < o.get('y', 0) + o['h'] + w / 2 for o in rm.ops.get(k, [])): continue
        if any(k == kk and abs(c - cc) < d for kk, cc, d in avoid): continue
        with rm.on(k, c): decal(s, kind, 0, y, w * (2 if kind == 'grime' else 1), .8 if kind == 'grime' else None, a * r.uniform(.7, 1.1))


def bit(s, kind, x, y, z, sc=1.):
    p = s.w((x, y, z)); s.bits = getattr(s, 'bits', []); s.bits.append((_dress.CLUTTER.index(kind), float(p[0]), float(p[1]), float(p[2]), s.rng.uniform(0, 6.28), sc))


# ------------------------------------------------------------ basics
def M(m, mat, c=None):
    if isinstance(mat, tuple): return m.m(*mat)
    return m.m(mat, c)


def shade(c, k):
    """Scale a hex colour."""
    if not isinstance(c, str): return tuple(np.asarray(col(c)) * k)
    c = c.lstrip('#'); return '#' + ''.join(f'{max(0, min(255, int(int(c[i:i + 2], 16) * k))):02x}' for i in (0, 2, 4))


def tone(mat, c, k=1.):
    """A gentler tint for strongly coloured textures: keeps most of the texture's own balance."""
    avg = AVG.get(mat)
    if avg is None: return c
    t = col(c) / np.maximum(avg, .004); g = float(np.exp(np.log(t).mean()))
    return tuple(np.minimum(g * (t / g) ** .45 * k, 6))


def mix(a, b, t):
    a, b = a.lstrip('#'), b.lstrip('#'); return '#' + ''.join(f'{int(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t):02x}' for i in (0, 2, 4))


def B(m, x, y, z, w, h, d, **k): m.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, **k)
def R(m, x, y, z, w, h, d, r=.01, seg=1): m.rbox(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, r, seg)
def Q(m, x0, y0, x1, y1, z=0, uv=None): m.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), uv, sub=0)
def F(m, x0, z0, x1, z1, y=0, uv=None, sub=0): m.quad((x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0), uv, sub=sub)
def disc(m, x, y, z, r, n=16, r0=0):
    a = np.linspace(0, 2 * PI, n + 1)[:-1]
    if r0 <= 0:
        v = np.vstack([[x, y, z], np.c_[x + r * np.cos(a), y + r * np.sin(a), np.full(n, z)]])
        m.add(v, [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)], np.tile([0, 0, 1.], (n + 1, 1)))
    else:
        v = np.vstack([np.c_[x + r0 * np.cos(a), y + r0 * np.sin(a), np.full(n, z)], np.c_[x + r * np.cos(a), y + r * np.sin(a), np.full(n, z)]])
        t = []
        for i in range(n): j = (i + 1) % n; t += [[i, n + i, n + j], [i, n + j, j]]
        m.add(v, t, np.tile([0, 0, 1.], (2 * n, 1)))


def ring3(m, x, y, z, r, t=.01, n=16, seg=6):
    """Torus in the XY plane."""
    m.tube([(x + r * math.cos(a), y + r * math.sin(a), z) for a in np.linspace(0, 2 * PI, n + 1)], t, seg)


def knob(m, x, y, z, r=.015):
    with m.at(x, y, z, rx=H90): m.lathe([(r * .5, 0), (r * .5, r * .6), (r, r), (r, r * 1.5), (0, r * 1.8)], 8)


def handle(m, x, y, z, w=.12, vert=False):
    with m.at(x, y, z, rz=H90 if vert else 0):
        m.tube([(-w / 2, 0, 0), (-w / 2, 0, .025), (w / 2, 0, .025), (w / 2, 0, 0)], .007, 5)


def solid(m, x0, z0, x1, z1, h=1.):
    if hasattr(m, 'solid'): m.solid(x0, z0, x1, z1, h)


@contextlib.contextmanager
def fine(m, ch=None):
    s0, c0 = m.sub, m.chamfer; m.sub = 0
    if ch is not None: m.chamfer = ch
    try: yield m
    finally: m.sub, m.chamfer = s0, c0


def cush(m, x, y, z, w, h, d, puff=.25, n=6, wrinkle=0., seed=0, ry=0, rx=0, rz=0):
    """Soft upholstered block centred in x,z standing on y."""
    r = min(w, h, d) * (.2 + puff * .5)
    with m.at(x, y + h / 2, z, ry=ry, rx=rx, rz=rz):
        half = np.array([w / 2, h / 2, d / 2]); inner = np.maximum(half - r, 1e-4)
        k = TILE.get(m.mat, 1) or 1
        for f in range(3):
            for sg in (-1, 1):
                i, j = [(2, 1), (0, 2), (0, 1)][f]
                ni = max(3, min(10, int(half[i] * 2 / .12) + 2)) if n is None else n; nj = max(3, min(10, int(half[j] * 2 / .12) + 2)) if n is None else n
                ui = np.sin(np.linspace(-H90, H90, ni + 1)); uj = np.sin(np.linspace(-H90, H90, nj + 1))
                I, J = np.meshgrid(ui, uj); P = np.zeros(I.shape + (3,)); P[..., i] = I * half[i]; P[..., j] = J * half[j]; P[..., f] = sg * half[f]
                C = np.clip(P, -inner, inner); N = nrm(P - C); Qp = C + N * r
                bul = (1 - np.abs(I) ** 2) * (1 - np.abs(J) ** 2)
                Qp[..., f] += sg * bul * puff * min(half) * .5
                if wrinkle: Qp += N * (np.sin(Qp[..., 0] * 23 + seed) * np.sin(Qp[..., 2] * 19 + Qp[..., 1] * 17 + seed * 2))[..., None] * wrinkle
                o = np.zeros(3); o[f] = sg
                m.sheet(Qp, o, np.stack([Qp[..., i], Qp[..., j]], -1) / k)


def drape(m, w, d, top, drop, fold=.02, n=None, seed=0, lump=0., sides='lrfb', y0=0, z0=0, x0=0, over=.01, tintf=None):
    """Cloth laid over a box of w x d whose top is at `top`, hanging `drop` on the named sides."""
    r = random.Random(seed); ph = [r.uniform(0, 6) for _ in range(6)]
    dl = lambda s: drop if s in sides else 0
    def axis(half, a, b):
        k = n or max(6, min(28, int(half * 2 / .09)))
        L = list(np.linspace(-half - a, -half, max(2, int(a / .08)) + 1)[:-1]) if a else []
        Rr = list(np.linspace(half, half + b, max(2, int(b / .08)) + 1)[1:]) if b else []
        return np.array(L + list(np.linspace(-half, half, k + 1)) + Rr)
    U = axis(w / 2, dl('l'), dl('r')); W = axis(d / 2, dl('b'), dl('f'))
    X, Z = np.meshgrid(U, W)
    ex = np.maximum(np.abs(X) - w / 2, 0); ez = np.maximum(np.abs(Z) - d / 2, 0); e = np.maximum(ex, ez) + np.minimum(ex, ez) * .4
    wav = (np.sin(X * 17 + Z * 13 + ph[0]) * .6 + np.sin(X * 31 - Z * 23 + ph[1]) * .4) * fold * np.minimum(1, e / .15)
    out = over + wav + .01
    px = np.clip(X, -w / 2, w / 2) + np.sign(X) * np.where(ex > 0, out * np.minimum(1, ex / .03), 0)
    pz = np.clip(Z, -d / 2, d / 2) + np.sign(Z) * np.where(ez > 0, out * np.minimum(1, ez / .03), 0)
    py = top - np.minimum(e, drop + .05)
    if lump:
        L = (np.sin(X * 5 + ph[2]) * np.sin(Z * 4 + ph[3]) + .5 * np.sin(X * 11 - Z * 9 + ph[4]) + .3 * np.sin(X * 23 + Z * 19 + ph[5]))
        py = py + (L * .5 + .5) * lump * np.clip(1 - e / .05, 0, 1)
    G = np.stack([px + x0, py + y0, pz + z0], -1)
    k = TILE.get(m.mat, 1) or 1
    c = None if tintf is None else tintf(X, Z)
    m.sheet(G, lambda cc: (cc - [x0, top + y0 - .5, z0]), np.stack([X, Z], -1) / k, c)


def hang(m, x0, x1, top, bot, z=.05, folds=None, amp=.03, mat=None, both=True, sag=0, rows=4):
    """Hanging curtain in the XY plane."""
    if mat: M(m, mat)
    w = x1 - x0; folds = folds or max(2, int(w / .16)); n = folds * 4
    G = []
    for j in range(rows + 1):
        t = j / rows; row = []
        for i in range(n + 1):
            u = i / n; row.append((x0 + w * u, top + (bot - top) * t - sag * math.sin(u * PI) * (1 - t), z + amp * math.sin(u * folds * 2 * PI) * (.7 + .5 * t)))
        G.append(row)
    m.sheet(G, (0, 0, 1), both=both)


def heap(m, x, y, z, r=.3, h=.15, seed=0, n=10, sz=1.):
    """A crumpled heap of cloth or rubbish."""
    q = np.random.default_rng(seed); a = np.linspace(0, 2 * PI, n * 2 + 1); ph = q.uniform(0, 6, 4)
    G = []
    for t in np.linspace(0, 1, 6):
        rr = r * (1 - t) * (1 + .18 * np.sin(a * 3 + ph[0]) + .1 * np.sin(a * 5 + ph[1]))
        yy = h * (math.sin(t * H90) ** .8) * (1 + .25 * np.sin(a * 4 + ph[2] + t * 5)) + h * .08 * np.sin(a * 9 + t * 8 + ph[3]) * (t > 0)
        G.append(np.stack([x + rr * np.cos(a), y + yy, z + rr * np.sin(a) * sz], -1))
    m.sheet(np.array(G), (0, 1, 0))


# ------------------------------------------------------------ lettering
_glyphs = {}


def _text(t, bold, res, depth):
    key = (t, bold, res, depth)
    if key in _glyphs: return _glyphs[key]
    import bpy
    c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.resolution_u = res; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.offset = bold; c.extrude = depth; c.space_line = 1.05
    o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); me.calc_loop_triangles()
    v = np.array([p.co[:] for p in me.vertices]).reshape(-1, 3); tr = np.array([p.vertices[:] for p in me.loop_triangles]).reshape(-1, 3)
    e.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.curves.remove(c)
    _glyphs[key] = (v, tr); return v, tr


def text(m, t, x, y, z, h, w=None, mat=None, c=None, bold=.012, depth=0, res=2, squeeze=1., align='c', shear=0.):
    """Lettering in the XY plane facing +Z, centred on (x, y). h is the cap height; w caps the width."""
    if mat: m.m(mat, c)
    v, tr = _text(t, bold, res, .05 if depth else 0)
    if not len(tr): return 0
    v = v.copy(); k = h / .7; v[:, :2] *= k; v[:, 0] *= squeeze; v[:, 0] += v[:, 1] * shear
    lo, hi = v[:, :2].min(0), v[:, :2].max(0); W = hi[0] - lo[0]
    if w and W > w: v[:, :2] *= w / W; lo, hi = v[:, :2].min(0), v[:, :2].max(0); W = hi[0] - lo[0]
    v[:, 0] -= (lo[0] + hi[0]) / 2 if align == 'c' else lo[0] if align == 'l' else hi[0]; v[:, 1] -= (lo[1] + hi[1]) / 2
    v[:, 0] += x; v[:, 1] += y
    if depth:
        v[:, 2] = z + (v[:, 2] + .05) / .1 * depth
        P = v[tr].reshape(-1, 3); T = np.arange(len(P)).reshape(-1, 3); m.add(P, T)
    else:
        v[:, 2] = z; m.add(v, tr, np.tile([0, 0, 1.], (len(v), 1)))
    return W


def board(m, t, x, y, w, h, bg='#1c2a40', fg='#f0ece0', z=0, d=.03, lit=False, frame=None, th=None, **k):
    """A sign board with lettering, centred at (x, y) on the wall plane."""
    with fine(m):
        m.m('paint', bg); m.box(x - w / 2, y - h / 2, z, x + w / 2, y + h / 2, z + d, skip='b')
        if frame:
            m.m('paint', frame); f = min(.03, h * .06)
            for a in ((x - w / 2, y - h / 2, x + w / 2, y - h / 2 + f), (x - w / 2, y + h / 2 - f, x + w / 2, y + h / 2), (x - w / 2, y - h / 2, x - w / 2 + f, y + h / 2), (x + w / 2 - f, y - h / 2, x + w / 2, y + h / 2)):
                Q(m, *a, z + d + .002)
        n = t.count('\n') + 1
        text(m, t, x, y, z + d + .004, th or h * .62 / n / 1.25, w * .88, 'glow' if lit else 'matte', fg, **k)


# ------------------------------------------------------------ rooms
class Rm:
    """A room inside a set, addressed in world coordinates."""
    def __init__(s, st, x0, z0, x1, z1, H, y=0):
        s.st, s.x0, s.z0, s.x1, s.z1, s.H, s.y = st, x0, z0, x1, z1, H, y
        s.W, s.D, s.cx, s.cz = x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2
        s.R = Room(st, s.W, s.D, H, s.cx, s.cz, y); s.ops = {}

    def u(s, k, c):
        return {'n': c - s.x0, 's': s.x1 - c, 'w': s.z1 - c, 'e': c - s.z0}[k]

    def on(s, k, c, out=0, ry=0, y=0):
        """Frame on wall k at world coordinate c (x for n/s, z for e/w), facing into the room."""
        px, pz, a = {'n': (c, s.z0, 0), 's': (c, s.z1, PI), 'w': (s.x0, c, H90), 'e': (s.x1, c, -H90)}[k]
        return s.st.at(px + math.sin(a) * out, s.y + y, pz + math.cos(a) * out, ry=a + ry)

    def pt(s, k, c, out=0):
        with s.on(k, c, out): p = s.st.w((0, 0, 0)); return float(p[0]), float(p[2]), s.st.yaw()

    def op(s, k, c, **o):
        o = dict(o, x=s.u(k, c)); s.ops.setdefault(k, []).append(o); return o

    def win(s, k, c, w=1.3, h=1.5, y=.9, **o): return s.op(k, c, w=w, h=h, y=y, **o)
    def door(s, k, c, w=.9, h=2.05, col='#e4ded0', mat='paint', **o):
        d = o.pop('d', {}); return s.op(k, c, w=w, h=h, d=dict(c=col, mat=mat, **d), **o)
    def gap(s, k, c, w=1.0, h=2.1, walk=True, **o): return s.op(k, c, w=w, h=h, fit='none', walk=walk, **o)

    def shell(s, walls, floor, ceil=('plaster', '#e6e0d2'), light=1.3, rng=8, fit=None, curtain=None, **kw):
        kw.setdefault('cornice', False)
        s.R.shell(walls, floor, ceil, s.ops, **kw); s.R.fit(s.ops, curtain=curtain, light=light, rng=rng, **(fit or {}))
        return s

    def anchor(s, name, k, c, out=.8, face=True):
        px, pz, a = s.pt(k, c, out); s.st.anchor(name, px, pz, a + PI if face else a, s.y)


def interior(name, b, H, view='street', neglect=.4, seed=1, sub=None, **meta):
    """An empty interior whose walkable bounds are b=(x0,z0,x1,z1)."""
    s = Set(name, seed); s.meta.update(bounds=list(b), H=H, neglect=neglect, vb=[[b[0], 0, b[1]], [b[2], H, b[3]]], **meta)
    if view: s.meta['view'] = view
    area = (b[2] - b[0]) * (b[3] - b[1]); s.sub = sub or (.5 if area < 40 else .7 if area < 150 else 1.1)
    s.H = H; s.W, s.D = b[2] - b[0], b[3] - b[1]
    if view: s.m('matte', '#3a3632'); F(s, b[0] - .6, b[1] - .6, b[2] + .6, b[3] + .6, -.03)  # nothing shows under the doors
    return s


def box_room(name, W, D, H, walls, floor, ops=(), view='street', neglect=.4, seed=1, ceil=('plaster', '#e6e0d2'), light=1.3, rng=None, fit=None, curtain=None, meta=None, **kw):
    """One rectangular room. ops: [(kind, side, c, {...})]."""
    s = interior(name, (-W / 2, -D / 2, W / 2, D / 2), H, view, neglect, seed, **(meta or {}))
    r = Rm(s, -W / 2, -D / 2, W / 2, D / 2, H)
    for kind, k, c, o in ops: getattr(r, kind)(k, c, **o)
    r.shell(walls, floor, ceil, light, rng or max(7, max(W, D)), fit, curtain, **kw)
    s.rm = r; s.R_ = r.R
    return s, r


def O_(kind, k, c, **o): return (kind, k, c, o)
def W(k, c, w=1.3, h=1.5, y=.9, **o): return ('win', k, c, dict(w=w, h=h, y=y, **o))
def Dr(k, c, w=.9, h=2.05, col='#e4ded0', mat='paint', **o): return ('door', k, c, dict(w=w, h=h, col=col, mat=mat, **o))
def Gap(k, c, w=1.0, h=2.1, **o): return ('gap', k, c, dict(w=w, h=h, **o))


def part(s, a, b, H, mat, gaps=(), th=.12, mat2=None, frame='#e0dccf', skirt=None, solid_=True):
    """Partition wall from a to b (x,z). gaps: [(distance along, width, height)]. Front face is to the left of travel a->b... +Z side."""
    L = math.hypot(b[0] - a[0], b[1] - a[1]); ang = math.atan2(-(b[1] - a[1]), b[0] - a[0])
    ops = [dict(x=g[0], w=g[1], h=g[2] if len(g) > 2 else 2.05, y=g[3] if len(g) > 3 else 0) for g in gaps]
    with s.at(a[0], 0, a[1], ry=ang):
        M(s, mat); wall(s, L, H, ops, th, z=th / 2, reveal=('paint', frame) if frame else None)
        with s.at(L, 0, 0, ry=PI):
            M(s, mat2 or mat); wall(s, L, H, [dict(o, x=L - o['x']) for o in ops], .001, z=th / 2)
        with fine(s):
            runs, c = [], 0
            for o in sorted(ops, key=lambda o: o['x']):
                if o['y'] < .5: runs.append((c, o['x'] - o['w'] / 2)); c = o['x'] + o['w'] / 2
                if frame:
                    s.m('paint', frame); x0, x1, y0, y1 = o['x'] - o['w'] / 2, o['x'] + o['w'] / 2, o['y'], o['y'] + o['h']
                    for zz in (th / 2, -th / 2 - .02):
                        s.box(x0 - .07, y0, zz, x0, y1 + .07, zz + .02); s.box(x1, y0, zz, x1 + .07, y1 + .07, zz + .02); s.box(x0, y1, zz, x1, y1 + .07, zz + .02)
            runs.append((c, L))
            for p, q in runs:
                if q - p < .01: continue
                if skirt: s.m('paint', skirt); s.box(p, 0, -th / 2 - .015, q, .14, th / 2 + .015, skip='d')
                if solid_: s.solid(p, -th / 2, q, th / 2, H)


def planned(s, skip=(), **over):
    """Copies the planned anchors, then applies overrides name=(x, z, ry[, y])."""
    for k, v in PLAN.get(s.name, {}).get('a', {}).items():
        if k in skip or k in s.anchors: continue
        A(s, k, v[0], v[1], ry=math.atan2(math.sin(v[2]), math.cos(v[2])), y=v[3] if len(v) > 3 else None)
    for k, v in over.items(): A(s, k, v[0], v[1], ry=v[2] if len(v) > 2 else 0, y=v[3] if len(v) > 3 else None)


def blocked(s, x, z, r=.3):
    b = s.meta['bounds']
    if x < b[0] + r or x > b[2] - r or z < b[1] + r or z > b[3] - r: return True
    for c in s.cols:
        dx, dz = x - c[1], z - c[2]
        if c[0] == 1:
            if dx * dx + dz * dz < (c[3] + r) ** 2: return True
            continue
        ca, sa = math.cos(c[5]), math.sin(c[5]); lx, lz = dx * ca - dz * sa, dx * sa + dz * ca
        qx, qz = max(abs(lx) - c[3], 0), max(abs(lz) - c[4], 0)
        if qx * qx + qz * qz < r * r: return True
    return False


def clear_spot(s, x, z, r=.35):
    if not blocked(s, x, z, r): return x, z
    for d in np.arange(.2, 8, .2):
        for i in range(16):
            a = i / 16 * 6.283; px, pz = x + math.cos(a) * d, z + math.sin(a) * d
            if not blocked(s, px, pz, r): return px, pz
    return x, z


def done(s, walk=(), check=True):
    """Fills in any standard anchors still missing, on clear floor, and reports blocked walking anchors."""
    P = PLAN.get(s.name, {}).get('a', {})
    for k, v in P.items():
        if k in s.anchors: continue
        x, z = (v[0], v[1]) if PLAN[s.name]['shared'] else clear_spot(s, v[0], v[1])
        A(s, k, x, z, ry=math.atan2(math.sin(v[2]), math.cos(v[2])), y=v[3] if len(v) > 3 else None)
    if check:
        for k in set(walk) | {'start', 'door', 'mid', 'mid2'}:
            a = s.anchors.get(k)
            if a and blocked(s, a[0], a[2], .25): print(f'WARN {s.name}: anchor {k} at {a[0]},{a[2]} is blocked')
    fold(s)
    return s


def anc(s, name, x, z, ry=0, y=None): A(s, name, x, z, ry=ry, y=y)
def look(s, name, x, z, tx, tz, y=None): A(s, name, x, z, tx, tz, y=y)


def ringa(s, pre, n, cx, cz, r, a0=0, y=None):
    for i in range(n):
        a = a0 + i / n * 2 * PI; A(s, f'{pre}{i}', cx + math.sin(a) * r, cz + math.cos(a) * r, cx, cz, y=y)


# ------------------------------------------------------------ lights
def fill_light(s, x, y, z, p=.8, r=8, ch=0): s.light(x, y, z, power=p, rng=r, kind='fill', ch=ch)


def bulb(s, x, y, z, H, p=1., r=7, c='#ffc080', shade_=None, on=True):
    """Pendant: bare bulb or a drum shade."""
    with fine(s):
        s.m('matte', '#d8d4c8'); s.rod((x, y + .08, z), (x, H, z), .006, 4); s.cyl(x, H - .03, z, .05, .03, 10); s.cyl(x, y + .03, z, .02, .06, 8)
        s.m('glow' if on else 'gloss', c if on else '#c8c8c0'); s.ball(x, y, z, .035, 10, sy=1.2)
        if shade_:
            mat, col_, rad, hh = shade_ if len(shade_) == 4 else (*shade_, .2, .22)
            M(s, mat, col_); s.lathe([(rad, y - hh * .5), (rad * .92, y + hh * .5)], 20, x, 0, z); s.lathe([(rad * .92, y + hh * .5), (rad, y - hh * .5)], 20, x, 0, z)
    if on: s.light(x, y - .25, z, c, p, r)


def dome(s, x, z, H, p=1., r=8, c='#ffc890', rad=.18):
    with fine(s):
        s.m('glow', shade(c, .6)); s.lathe([(0, H - .12), (rad * .7, H - .09), (rad, H - .03), (rad, H)], 16, x, 0, z)
    s.light(x, H - .4, z, c, p, r)


def strip(s, x, z, H, L=1.5, along='z', p=1., r=8, c='#e8f4ff', light=True, on=True, drop=0):
    """Fluorescent batten."""
    with fine(s), s.at(x, H - drop, z, ry=H90 if along == 'z' else 0):
        s.m('paint', '#d8d8d0'); s.box(-L / 2, -.06, -.07, L / 2, 0, .07, skip='t')
        s.m('glow' if on else 'gloss', c if on else '#b0b0a8'); s.rod((-L / 2 + .04, -.08, 0), (L / 2 - .04, -.08, 0), .018, 6)
        if drop:
            s.m('metal', '#555555')
            for sx in (-.35, .35): s.rod((sx * L, 0, 0), (sx * L, drop, 0), .006, 4)
    if on: s.light(x, H - drop - .4, z, c, p, r, 'lamp' if light else 'fill')


def panel_light(s, x, z, H, w=1.2, d=.6, p=1., r=8, c='#eef4ff', light=True, on=True):
    with fine(s):
        s.m('paint', '#d0d0c8'); s.box(x - w / 2 - .02, H - .015, z - d / 2 - .02, x + w / 2 + .02, H, z + d / 2 + .02, skip='t', bev=-1)
        s.m('glow' if on else 'matte', shade(c, .8) if on else '#a8a8a0'); down(s, x - w / 2, z - d / 2, x + w / 2, z + d / 2, H - .018)
    if on: s.light(x, H - .45, z, c, p, r, 'lamp' if light else 'fill')


def down(m, x0, z0, x1, z1, y, uv=None): m.quad((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1), uv, sub=0)


def sconce(s, y=1.8, p=.6, r=5, c='#ffb870', shade_='#e8c8a0', light=True):
    with fine(s):
        s.m('gold', '#a88a48'); s.box(-.05, y - .1, 0, .05, y + .08, .02); s.rod((0, y - .04, 0), (0, y - .04, .14), .01, 5)
        s.m('glow', shade(shade_, .55)); s.lathe([(.11, y - .04), (.07, y + .14)], 12, 0, 0, .15); s.lathe([(.07, y + .14), (.11, y - .04)], 12, 0, 0, .15)
    s.light(0, y, .4, c, p, r, 'lamp' if light else 'fill')


def tlamp(m, x, y, z, base='#8a5a40', sh='#e8d0a8', on=True, sc=1., p=.6, r=4.5, c='#ffb070'):
    """Table lamp."""
    with fine(m), m.at(x, y, z, sc=sc):
        m.m('ceramic', base); m.lathe([(0, 0), (.07, 0), (.09, .08), (.07, .17), (.02, .23), (.015, .3)], 12)
        if on: m.m('glow', shade(sh, .5))
        else: m.m('linen', sh)
        m.lathe([(.16, .26), (.1, .46)], 16); m.lathe([(.1, .46), (.16, .26)], 16)
    if on and hasattr(m, 'light'): m.light(x, y + .6 * sc, z, c, p, r)


def floorlamp(m, x, z, sh='#e0c8a0', on=True, p=.8, r=6, c='#ffb070'):
    with fine(m):
        m.m('gold', '#8a7040'); m.cyl(x, 0, z, .14, .03, 14); m.rod((x, 0, z), (x, 1.4, z), .012, 6)
        if on: m.m('glow', shade(sh, .5))
        else: m.m('linen', sh)
        m.lathe([(.22, 1.3), (.15, 1.6)], 18, x, 0, z); m.lathe([(.15, 1.6), (.22, 1.3)], 18, x, 0, z)
    if on: m.light(x, 1.15, z, c, p, r)
    m.post(x, z, .18, 1.5)


# ------------------------------------------------------------ fittings
def socket(m, x, y=.3):
    with fine(m, 0):
        m.m('plastic', '#e8e4d8'); m.box(x - .07, y, 0, x + .07, y + .085, .012, skip='b')
        m.m('matte', '#222222')
        for sx in (-.03, .03): Q(m, x + sx - .004, y + .05, x + sx + .004, y + .062, .013); Q(m, x + sx - .014, y + .025, x + sx - .006, y + .03, .013); Q(m, x + sx + .006, y + .025, x + sx + .014, y + .03, .013)


def switch(m, x, y=1.25):
    with fine(m, 0):
        m.m('plastic', '#e8e4d8'); m.box(x - .043, y, 0, x + .043, y + .086, .012, skip='b'); m.box(x - .01, y + .025, .012, x + .01, y + .06, .02, skip='b')


def radiator(m, x=0, w=1.0, h=.6, y=.15, c='#e6e2d6'):
    with fine(m):
        m.m('paint', c); m.box(x - w / 2, y, .03, x + w / 2, y + h, .08, skip='b')
        n = int(w / .05)
        for i in range(n): xx = x - w / 2 + (i + .5) * w / n; m.box(xx - .012, y + .02, .08, xx + .012, y + h - .02, .092, skip='b', bev=-1)
        m.m('chrome', '#b0b0b0')
        for sx in (-1, 1): m.rod((x + sx * (w / 2 + .03), 0, .055), (x + sx * (w / 2 + .03), y + .05, .055), .01, 6); m.rod((x + sx * (w / 2 + .03), y + .05, .055), (x + sx * w / 2, y + .05, .055), .012, 6)


def clock(m, x, y, r=.15, rim='#222222', face='#f0ece0', t=(10, 10)):
    with fine(m):
        m.m('plastic', rim)
        with m.at(x, y, 0, rx=H90): m.cyl(0, 0, 0, r, .04, 20)
        m.m('matte', face); disc(m, x, y, .042, r * .88, 20)
        m.m('matte', '#151515')
        for i in range(12):
            with m.at(x, y, .044, rz=-i * PI / 6): Q(m, -r * .025, r * .68, r * .025, r * .82)
        for a, L, w in (((t[0] % 12 + t[1] / 60) / 12, .5, .04), (t[1] / 60, .75, .025)):
            with m.at(x, y, .047, rz=-a * 2 * PI): Q(m, -r * w, -r * .1, r * w, r * L)


def art(m, k, x, y, w=None, h=None, z=.004):
    """A bare picture from the atlases, centred on (x, y)."""
    if w is None: w = h * artaspect(k)
    if h is None: h = w / artaspect(k)
    with m.use(artmat(k)): m.card(x, y - h / 2, z, w, h, artrect(k))


def bill(m, k, x, y, h=.8, tilt=0, z=0, tape=True):
    with fine(m, 0): _poster(m, k, x, y, h, None, z, tilt, tape)


class _Canvas:
    """Paints in layers on a rectangle, in 0..1 coordinates, each layer a hair in front of the last."""
    def __init__(s, m, x, y, w, h, z, seed, mat='matte'):
        s.m, s.x0, s.y0, s.w, s.h, s.z, s.r, s.seed, s.mat = m, x - w / 2, y - h / 2, w, h, z, random.Random(seed), seed, mat
        s.k = .85
    def P(s, u, v): return np.stack([s.x0 + np.clip(u, 0, 1) * s.w, s.y0 + np.clip(v, 0, 1) * s.h, np.full(np.shape(u), s.z)], -1)
    def up(s):
        if not s.hold: s.z += .0005
    hold = False
    def grid(s, U, V, C):
        s.up(); s.m.m(s.mat); s.m.sheet(s.P(U, V), (0, 0, 1), c=np.clip(C * s.k, 0, 1))
    def band(s, top, bot, c0, c1, n=28, rows=4, rough=.12, u0=0, u1=1):
        """A strip between two profiles (functions of u or numbers), shaded from c0 below to c1 above."""
        u = np.linspace(u0, u1, n); T = top(u) if callable(top) else np.full(n, top); Bt = bot(u) if callable(bot) else np.full(n, bot)
        T = np.maximum(T, Bt); f = np.linspace(0, 1, rows)[:, None]
        U = np.broadcast_to(u, (rows, n)); V = Bt + (T - Bt) * f
        C = col(c0) * (1 - f[..., None]) + col(c1) * f[..., None] + 0 * U[..., None]
        if rough: C = C * (1 + (fbm(U * 9 + s.z * 900, V * 14, 1., 2, s.seed) - .5)[..., None] * rough * 2.5)
        s.grid(U, V, C)
    def blob(s, u, v, ru, rv, c, c2=None, n=14, wob=.15):
        a = np.linspace(0, 2 * PI, n + 1); k = 1 + (np.array([s.r.uniform(-1, 1) for _ in range(n)] + [0])) * wob; k[-1] = k[0]
        f = np.array([[.05], [.6], [1.]]); U = u + np.cos(a) * ru * k * f; V = v + np.sin(a) * rv * k * f
        c0, c1 = col(c), col(c2 or c); t = np.clip(.5 + np.sin(a + .6) * .5 * f, 0, 1)[..., None]
        s.grid(U, V, c0 * (1 - t) + c1 * t)
    def shape(s, pts, c):
        s.up(); s.m.m(s.mat, tuple(col(c) * s.k)); s.m.face([tuple(s.P(np.array(a), np.array(b))) for a, b in pts], (0, 0, 1))
    def rect(s, u0, v0, u1, v1, c): s.shape([(u0, v0), (u1, v0), (u1, v1), (u0, v1)], c)
    def ridge(s, base, amp, f=2., seed=0):
        ph = s.r.uniform(0, 9)
        return lambda u: base + amp * (np.sin(u * f * 3 + ph) * .5 + (fbm(u * f * 2 + ph, u * 0 + seed, 1., 3, s.seed + seed) - .5) * 2.2)
    def clouds(s, n, v0, v1, c, c2):
        for _ in range(n):
            u, v, r = s.r.uniform(.1, .9), s.r.uniform(v0, v1), s.r.uniform(.06, .12)
            for i in range(4): s.blob(u + (i - 1.5) * r * .7, v + (i % 2) * .02, r * .7, r * .45 * s.w / s.h, c, c2, 10, .12)
    def tree(s, u, v, h, c='#2e3a20', c2='#6a7a3a'):
        a = s.h / s.w; s.shape([(u - .012 * a * h * 3, v), (u + .012 * a * h * 3, v), (u + .006 * a * h * 3, v + h * .6), (u - .006 * a * h * 3, v + h * .6)], '#3a2a1c')
        for i in range(6): s.blob(u + s.r.uniform(-.2, .2) * h * a, v + h * s.r.uniform(.55, .95), h * .22 * a, h * .2, c, c2, 10, .25)
    def boat(s, u, v, k, sail='#e8dcc0', hull='#3a2a20'):
        a = s.h / s.w
        s.shape([(u - .1 * k * a, v + .03 * k), (u + .11 * k * a, v + .03 * k), (u + .07 * k * a, v - .01 * k), (u - .08 * k * a, v - .01 * k)], hull)
        s.rect(u - .004 * k * a, v, u + .004 * k * a, v + .3 * k, hull)
        s.shape([(u + .01 * k * a, v + .05 * k), (u + .12 * k * a, v + .06 * k), (u + .09 * k * a, v + .2 * k), (u + .01 * k * a, v + .28 * k)], sail)
        s.shape([(u - .01 * k * a, v + .06 * k), (u - .01 * k * a, v + .25 * k), (u - .1 * k * a, v + .06 * k)], shade(sail, .85))


def canvas(m, k, x, y, w, h, z=.012, seed=0):
    """A painted view in flat, cleanly edged layers, for pictures seen up close."""
    C = _Canvas(m, x, y, w, h, z, seed + sum(map(ord, k))); r = C.r
    if k in ('glen', 'stag'):
        dusk = k == 'stag'
        C.band(1, .3, '#e8d0a0' if dusk else '#e4dcc0', '#6a7480' if dusk else '#7c94a8', 16, 8, .1)
        C.blob(.7, .62, .05, .07, '#f4e4b8', '#f8ecd0', 14, 0)
        C.clouds(3, .72, .92, '#a89c90', '#f0e4cc')
        C.band(C.ridge(.55, .14, 1.6, 1), .3, '#b8b0a4', '#7c8494', 36, 4)
        C.band(C.ridge(.45, .1, 2.2, 2), .25, '#9a9484', '#6a6a70', 36, 4)
        C.band(C.ridge(.36, .06, 3, 3), .2, '#5a5a40', '#7a7450', 30, 3)
        C.band(.3, .12, '#8a8c84', '#c8bca0', 24, 5, .12)   # the loch
        C.up(); C.hold = True
        for i in range(6): v = .15 + i * .022; u = r.uniform(.3, .8); C.rect(u, v, u + r.uniform(.05, .15), v + .006, '#e0d4b4')
        C.hold = False
        C.band(lambda u: .1 + .22 * np.clip(1 - u * 1.6, 0, 1) ** 1.5 + .1 * np.clip(u * 2 - 1.3, 0, 1) + (fbm(u * 12, u * 0, 1., 2, 3) - .5) * .05, 0, '#2e2a1c', '#6e5e38', 40, 5, .25)
        if dusk:  # a stag on the rise
            u, v, q = .27, .2, .9; a = h / w
            P = lambda pts: [(u + i * q * a, v + j * q) for i, j in pts]
            D = '#4a2e1a'
            for lx in (-.07, -.05, .05, .07): C.shape(P([(lx - .008, 0), (lx + .006, 0), (lx + .012, .13), (lx - .012, .13)]), D)
            C.shape(P([(-.1, .12), (.08, .11), (.1, .17), (.08, .2), (-.09, .2), (-.11, .16)]), D)
            C.shape(P([(.05, .17), (.1, .15), (.13, .27), (.1, .29)]), D)
            C.shape(P([(.09, .27), (.1, .31), (.17, .28), (.17, .26)]), '#5a3a20')
            for sg in (-1, 1):
                C.shape(P([(.11, .3), (.118, .3), (.11 + sg * .06, .4), (.104 + sg * .06, .4)]), '#c8b898')
                C.shape(P([(.11 + sg * .03, .35), (.114 + sg * .03, .35), (.11 + sg * .02, .41)]), '#c8b898')
        else:
            C.tree(.1, .2, .3); C.tree(.2, .17, .22)
    elif k == 'harbour':
        C.band(1, .35, '#ecd8b0', '#6e8494', 16, 8, .1)
        C.blob(.3, .55, .045, .063, '#f8e8c0', '#fbf0d4', 14, 0)
        C.clouds(3, .68, .92, '#9a8c84', '#f0dcc0')
        C.band(lambda u: .38 + .16 * np.clip((u - .45) * 2.2, 0, 1) + (fbm(u * 8, u * 0, 1., 2, 5) - .5) * .04 * (u > .45), .37, '#8a8a88', '#70788a', 30, 3)
        for i in range(7):  # houses along the quay
            u = .58 + i * .06; t = .44 + r.uniform(0, .05); c = r.choice(('#d8c8a8', '#c8a888', '#b8b0a0', '#d0b8a0'))
            C.rect(u, .38, u + .055, t, c); C.shape([(u - .004, t), (u + .059, t), (u + .045, t + .035), (u + .01, t + .035)], '#5a4a48')
            for j in range(2): C.rect(u + .012 + j * .022, t - .03, u + .022 + j * .022, t - .012, '#3a3a40')
        C.band(.385, 0, '#2c3c44', '#b0a894', 24, 8, .18)
        C.up(); C.hold = True
        for i in range(14):
            v = .04 + i * .022; u = .3 + r.uniform(-.08, .08) * (1.4 - v * 2); C.rect(u, v, u + r.uniform(.03, .1), v + .008, '#e8d0a0')
        C.hold = False
        C.rect(.55, .36, 1, .39, '#6a645a')
        C.boat(.78, .37, .5, '#d8ccb0'); C.boat(.62, .3, .8, '#c8a070'); C.boat(.3, .16, 1.5, '#e8dcc0', '#2e2420')
    elif k == 'cottage':
        C.band(1, .4, '#e8e4d0', '#8aa0b4', 16, 6, .08)
        C.clouds(3, .75, .92, '#b8b8b4', '#f4f0e4')
        C.band(C.ridge(.55, .06, 2, 1), .4, '#a8b098', '#8c9c94', 30, 3)
        C.band(C.ridge(.48, .04, 3, 2), .3, '#6a7a48', '#84904e', 30, 3)
        C.band(.42, 0, '#4a5a2c', '#8a9450', 24, 6, .25)
        C.tree(.18, .38, .42); C.tree(.84, .4, .36)
        C.rect(.34, .3, .66, .52, '#e4dcc8'); C.rect(.56, .55, .6, .7, '#8a5a48')
        C.shape([(.31, .51), (.69, .51), (.6, .68), (.4, .68)], '#8a6c44'); C.shape([(.31, .51), (.69, .51), (.68, .53), (.32, .53)], '#5e4a30')
        C.rect(.48, .3, .53, .44, '#4a5a48')
        for u in (.38, .57):
            C.rect(u, .37, u + .06, .46, '#3c4448'); C.rect(u + .028, .37, u + .032, .46, '#e8e4d8'); C.rect(u, .413, u + .06, .418, '#e8e4d8')
        C.shape([(.48, .3), (.53, .3), (.66, 0), (.36, 0)], '#c0ae8c')
        C.up(); C.hold = True
        for i in range(26):
            v = r.uniform(.03, .3); u = r.choice((r.uniform(.03, .36), r.uniform(.66, .97)))
            C.blob(u, v, .012, .016, c := r.choice(('#c84a4a', '#e0c050', '#e8e0e0', '#a86aa0')), c, 7, .1)
        C.hold = False
    elif k == 'flowers':
        C.band(1, 0, '#6a5a44', '#3a3228', 10, 8, .2); C.band(.3, 0, '#3a2618', '#7a5434', 8, 3, .15)
        C.shape([(.4, .2), (.6, .2), (.66, .36), (.56, .48), (.44, .48), (.34, .36)], '#3c5a80'); C.shape([(.42, .22), (.46, .22), (.42, .36), (.4, .36)], '#8aa0c0')
        for i in range(9):
            a = i / 8 * 2.4 + .37; u, v = .5 + math.cos(a) * .26 * r.uniform(.6, 1), .5 + math.sin(a) * .3 * r.uniform(.6, 1)
            C.shape([(.495, .47), (.505, .47), (u + .005, v), (u - .005, v)], '#4a6a34')
            c = r.choice(('#c8403a', '#e8c050', '#ece4d8', '#d87a8a')); C.blob(u, v, .07, .056, shade(c, .7), c, 12, .2); C.blob(u, v, .02, .016, '#6a4a20', '#a07a30', 8, 0)
    else:  # an abstract in muted blocks
        C.band(1, 0, '#d8ccb4', '#e4dac4', 6, 3, .06)
        pal = r.sample(['#a85a3c', '#3c5a6a', '#c89a48', '#6a7a5a', '#8a4a4a', '#4a4a5a'], 3)
        C.band(.85, .5, shade(pal[0], .8), pal[0], 10, 5, .15, .1, .9); C.band(.42, .14, shade(pal[1], .8), pal[1], 10, 5, .15, .1, .62)
        C.blob(.78, .28, .11, .11 * w / h, shade(pal[2], .8), pal[2], 18, 0)
        C.rect(.1, .455, .9, .465, '#3a3430')


PAINTED = ('glen', 'stag', 'harbour', 'cottage', 'flowers', 'abstract')


def frame_pic(m, x, y, w, h=None, k='glen', fc='#5a3c28', frame='wood', mount=None, painted=False):
    h = h or w / artaspect(k)
    with fine(m):
        if painted and k in PAINTED:
            f = max(.03, min(w, h) * .08) if not mount else .03
            if mount:
                m.m('matte', mount); Q(m, x - w / 2, y - h / 2, x + w / 2, y + h / 2, .012); canvas(m, k, x, y, w * .76, h * .74, .014)
            else: canvas(m, k, x, y, w, h, .012)
            m.m(frame, fc)
            for a in ((x - w / 2 - f, y - h / 2 - f, x + w / 2 + f, y - h / 2), (x - w / 2 - f, y + h / 2, x + w / 2 + f, y + h / 2 + f), (x - w / 2 - f, y - h / 2, x - w / 2, y + h / 2), (x + w / 2, y - h / 2, x + w / 2 + f, y + h / 2)):
                m.box(a[0], a[1], 0, a[2], a[3], .07 if not mount else .06, skip='b')
            return
        if mount:
            m.m('matte', mount); Q(m, x - w / 2, y - h / 2, x + w / 2, y + h / 2, .012)
            art(m, k, x, y, w * .74, h * .72, .015)
            m.m(frame, fc); f = .03
            for a in ((x - w / 2 - f, y - h / 2 - f, x + w / 2 + f, y - h / 2), (x - w / 2 - f, y + h / 2, x + w / 2 + f, y + h / 2 + f), (x - w / 2 - f, y - h / 2, x - w / 2, y + h / 2), (x + w / 2, y - h / 2, x + w / 2 + f, y + h / 2)):
                m.box(a[0], a[1], 0, a[2], a[3], .03, skip='b')
        else: painting(m, k, x, y, w, h, 0, frame, fc)


def mirror(m, x, y, w, h, fc='#8a7040', frame='gold'):
    with fine(m):
        m.m(frame, fc); m.box(x - w / 2 - .04, y - h / 2 - .04, 0, x + w / 2 + .04, y + h / 2 + .04, .025, skip='b')
        glassmirror(m, x - w / 2, y - h / 2, x + w / 2, y + h / 2, .028)


def glassmirror(m, x0, y0, x1, y1, z):
    """Mirror glass: a cool sheen with a soft diagonal gleam."""
    n = 6; X, Y = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n))
    g = .16 + .12 * Y + .1 * np.exp(-((X + Y * .6 - .9) / .12) ** 2)
    G = np.stack([x0 + (x1 - x0) * X, y0 + (y1 - y0) * Y, np.full_like(X, z)], -1)
    m.m('gloss'); m.sheet(G, (0, 0, 1), c=np.stack([g * .9, g, g * 1.05], -1))


PALS = [('#c8281e', '#f0c020', '#1a1a1a'), ('#1e4aa0', '#f0f0e8', '#e86020'), ('#f0d040', '#181818', '#d03020'), ('#181820', '#40c0d0', '#f04090'), ('#2a7a4a', '#f0ece0', '#e0b020'), ('#e8e0c8', '#7a1a1a', '#222222'), ('#7a2a8a', '#f0e040', '#20c0a0'), ('#e86a1a', '#202040', '#f8f0e0')]


def poster(m, x, y, w=.5, h=.7, seed=0, title=None, pal=None, rot=0, kind=None, z=.006):
    """An invented poster built from flat shapes."""
    r = random.Random(seed * 7 + int(x * 100)); a, b, c = pal or r.choice(PALS); kind = kind if kind is not None else r.randrange(5)
    with fine(m, 0), m.at(x, y, z, rz=rot):
        m.m('matte', a); Q(m, -w / 2, -h / 2, w / 2, h / 2, 0)
        e = .002
        if kind == 0:
            m.m('matte', b); disc(m, 0, h * .1, e, w * .3, 18); m.m('matte', c); m.face([(-w * .3, -h * .15, e * 2), (w * .3, -h * .15, e * 2), (0, h * .25, e * 2)], (0, 0, 1))
        elif kind == 1:
            m.m('matte', b)
            for i in range(5): Q(m, -w / 2, -h * .1 + i * h * .1, w / 2, -h * .05 + i * h * .1, e)
            m.m('matte', c); disc(m, w * .1, h * .12, e * 2, w * .2, 16)
        elif kind == 2:  # a figure in silhouette
            m.m('matte', b); Q(m, -w * .42, -h * .2, w * .42, h * .44, e)
            m.m('matte', c); disc(m, 0, h * .26, e * 2, w * .11, 14)
            m.face([(-w * .3, -h * .2, e * 2), (w * .3, -h * .2, e * 2), (w * .24, h * .08, e * 2), (w * .06, h * .16, e * 2), (-w * .06, h * .16, e * 2), (-w * .24, h * .08, e * 2)], (0, 0, 1))
        elif kind == 3:
            m.m('matte', b)
            for i in range(4):
                for j in range(4):
                    if (i + j) % 2: Q(m, -w / 2 + i * w / 4, -h * .1 + j * h * .14, -w / 2 + (i + 1) * w / 4, -h * .1 + (j + 1) * h * .14, e)
            m.m('matte', c); Q(m, -w * .3, h * .05, w * .3, h * .3, e * 2)
        else:
            m.m('matte', b); m.face([(-w / 2, -h * .2, e), (w / 2, h * .1, e), (w / 2, h * .4, e), (-w / 2, h * .1, e)], (0, 0, 1))
            m.m('matte', c); disc(m, -w * .15, h * .3, e * 2, w * .14, 14); Q(m, w * .05, -h * .2, w * .4, -h * .05, e * 2)
        m.m('matte', b)
        if title: text(m, title, 0, -h * .33, e * 3, h * .09, w * .86, bold=.03)
        else: Q(m, -w * .38, -h * .33, w * .38, -h * .26, e)
        for i in range(2): Q(m, -w * .3 + i * .03, -h * .4 - i * h * .04, w * (.3 - i * .1), -h * .385 - i * h * .04, e)


def notice(m, x, y, w=.21, h=.3, c='#ece8dc', head=None, rot=0, z=.005, lines=7):
    with fine(m, 0), m.at(x, y, z, rz=rot):
        m.m('matte', c); Q(m, -w / 2, -h / 2, w / 2, h / 2, 0)
        if head: m.m('matte', head); Q(m, -w * .4, h * .28, w * .4, h * .4, .002)
        m.m('matte', '#6a6a6a')
        for i in range(lines): yy = h * .18 - i * h * .6 / lines; Q(m, -w * .38, yy, w * (.38 - (i * 7 % 4) * .08), yy + h * .025, .002)


def pinboard(m, x, y, w=1.0, h=.7, seed=1):
    r = random.Random(seed)
    with fine(m, 0):
        m.m('wood', '#8a6a48'); m.box(x - w / 2 - .03, y - h / 2 - .03, 0, x + w / 2 + .03, y + h / 2 + .03, .015, skip='b')
        m.m('matte', '#a8845a'); Q(m, x - w / 2, y - h / 2, x + w / 2, y + h / 2, .017)
        n = int(w * h * 12)
        for i in range(n):
            notice(m, x + r.uniform(-w / 2 + .12, w / 2 - .12), y + r.uniform(-h / 2 + .14, h / 2 - .14), r.choice((.15, .21)), r.choice((.15, .25)), r.choice(('#f0ece0', '#f0e080', '#f0b0b0', '#b0d0f0', '#c0e0b0')), r.choice((None, '#c02020', '#2040a0')), r.uniform(-.08, .08), .019 + i * .0012, 4)


def shelf(m, x, y, w=1., d=.22, mat=('wood', '#8a6444')):
    with fine(m):
        M(m, mat); m.box(x - w / 2, y - .025, 0, x + w / 2, y, d, skip='b')
        m.m('metal', '#333333')
        for sx in (-.35, .35): m.box(x + sx * w - .01, y - .15, 0, x + sx * w + .01, y - .025, .02); m.beam((x + sx * w, y - .14, .01), (x + sx * w, y - .03, d * .8), .015)


def pipe(m, pts, r=.02, c='#d8d4c8', mat='paint'):
    with fine(m): m.m(mat, c); m.tube(pts, r, 8)


def vent(m, x, y, w=.3, h=.2):
    with fine(m, 0):
        m.m('paint', '#d8d8d0'); m.box(x - w / 2, y - h / 2, 0, x + w / 2, y + h / 2, .01, skip='b'); m.m('matte', '#303030')
        for i in range(5): yy = y - h * .35 + i * h * .17; Q(m, x - w * .4, yy, x + w * .4, yy + h * .07, .012)


def extinguisher(m, x, y=.5):
    with fine(m):
        m.m('gloss', '#b01818'); m.lathe([(0, 0), (.08, 0), (.08, .42), (.05, .48), (.02, .5)], 12, x, y, .11)
        m.m('matte', '#151515'); m.cbox(x, y + .5, .11, .04, .06, .12); m.tube([(x, y + .52, .14), (x + .1, y + .45, .16), (x + .1, y + .15, .14)], .012, 5)
        m.m('matte', '#e8e8e0'); m.box(x - .04, y + .18, .185, x + .04, y + .32, .195)


def blind(m, x, top, w, drop, c='#d8d0b8', z=.03):
    with fine(m, 0):
        m.m('linen', c); Q(m, x - w / 2, top - drop, x + w / 2, top, z); m.m('wood', '#8a6a48'); m.box(x - w / 2, top - drop - .02, z - .01, x + w / 2, top - drop, z + .01)
        m.m('matte', '#c8c0a8'); m.rod((x - w / 2, top, z), (x + w / 2, top, z), .025, 8)


def venetian(m, x, top, w, h, c='#d8d4c4', z=-.05, tilt=.5):
    with fine(m, 0):
        m.m('paint', c); m.box(x - w / 2, top - .04, z - .03, x + w / 2, top, z + .03)
        for i in range(int(h / .045)):
            with m.at(x, top - .07 - i * .045, z, rx=tilt): m.quad((-w / 2, 0, .025), (w / 2, 0, .025), (w / 2, 0, -.025), (-w / 2, 0, -.025), sub=0); m.quad((-w / 2, 0, .025), (w / 2, 0, .025), (w / 2, 0, -.025), (-w / 2, 0, -.025), sub=0, flip=True)


def drapes(m, x, top, w, bot, c='#7a5a40', mat='velvet', closed=0., z=.12, cw=.4, pole='#6a4a30'):
    """Pair of curtains. closed 0..1."""
    with fine(m):
        m.m('wood', pole); m.rod((x - w / 2 - .3, top + .02, z), (x + w / 2 + .3, top + .02, z), .016, 6)
        for sg in (-1, 1): m.ball(x + sg * (w / 2 + .32), top + .02, z, .03, 8)
        ww = cw + (w / 2 + .25 - cw) * closed
        M(m, mat, c)
        hang(m, x - w / 2 - .25, x - w / 2 - .25 + ww, top, bot, z, max(3, int((w / 2 + .25) / .14)), .04)
        hang(m, x + w / 2 + .25 - ww, x + w / 2 + .25, top, bot, z, max(3, int((w / 2 + .25) / .14)), .04)


def nets(m, x, y0, y1, w, c='#e8e4d8', z=-.06):
    with fine(m): m.m('linen', c); hang(m, x - w / 2, x + w / 2, y1, y0, z, int(w / .08), .012, rows=1, both=False)


def leaf_door(m, w=.85, h=2.03, c='#e4ded0', mat='paint', glass=False, panels=True, ang=0.):
    """Door leaf hinged at the origin, extending +X. ang swings it toward +Z."""
    with fine(m), m.at(ry=-ang):
        m.m(mat, c)
        if glass:
            for a in ((0, 0, w, .9), (0, h - .12, w, h), (0, .9, .12, h - .12), (w - .12, .9, w, h - .12)): m.box(a[0], a[1], -.02, a[2], a[3], .02)
            m.m('clear'); Q(m, .12, .9, w - .12, h - .12, 0)
            m.m(mat, c); m.box(.12, 1.4, -.015, w - .12, 1.44, .015); m.box(w / 2 - .02, .9, -.015, w / 2 + .02, h - .12, .015)
        else:
            m.box(0, 0, -.022, w, h, .022)
            if panels:
                for zz, sk in ((.022, 'b'), (-.034, 'f')):
                    for a, b in ((.15, .9), (1.1, h - .15)):
                        for i in (0, 1): px = .1 + i * (w - .1) / 2; m.box(px, a, zz, px + (w - .3) / 2, b, zz + .012, skip=sk)
        m.m('gold', '#b89a50')
        for sg in (1, -1): m.box(w - .1, .95, sg * .022, w - .06, 1.1, sg * .03); m.box(w - .18, 1.03, sg * .03, w - .07, 1.05, sg * .07)


def fake_door(m, x=0, w=.85, h=2.03, c='#e4ded0', mat='paint', frame='#e8e4d8', **k):
    """A closed door applied to a wall."""
    with fine(m):
        m.m('paint', frame); m.box(x - w / 2 - .07, 0, 0, x - w / 2, h + .07, .05, skip='bd'); m.box(x + w / 2, 0, 0, x + w / 2 + .07, h + .07, .05, skip='bd'); m.box(x - w / 2, h, 0, x + w / 2, h + .07, .05, skip='b')
        with m.at(x - w / 2, 0, .022): leaf_door(m, w, h, c, mat, **k)


# ------------------------------------------------------------ furniture
def legs4(m, w, d, h, r=.025, y=0, inset=0):
    for sx in (-1, 1):
        for sz in (-1, 1): m.cbox(sx * (w / 2 - inset), y, sz * (d / 2 - inset), r * 2, h, r * 2)


def table_(m, w=1.2, d=.8, h=.75, top=('wood', '#8a5a38'), leg=None, th=.035, col_=True, metal=False):
    with fine(m):
        M(m, top); R(m, 0, h - th, 0, w, th, d, .008)
        M(m, leg or top)
        if metal:
            for sx in (-1, 1):
                for sz in (-1, 1): m.rod((sx * (w / 2 - .06), 0, sz * (d / 2 - .06)), (sx * (w / 2 - .06), h - th, sz * (d / 2 - .06)), .016, 6)
        else:
            legs4(m, w - .12, d - .12, h - th, .028); m.box(-w / 2 + .06, h - th - .08, -d / 2 + .05, w / 2 - .06, h - th, d / 2 - .05, skip='t')
    if col_: solid(m, -w / 2 + .03, -d / 2 + .03, w / 2 - .03, d / 2 - .03, h)


def rtable(m, r=.4, h=.74, top=('wood', '#5a3420'), base=('metal', '#1c1c1c'), col_=True):
    with fine(m):
        M(m, top); m.lathe([(0, h - .04), (r - .01, h - .04), (r, h - .03), (r, h - .01), (r - .01, h), (0, h)], 24)
        M(m, base); m.lathe([(0, 0), (r * .6, 0), (r * .6, .02), (.08, .06), (.035, .15), (.035, h - .04)], 12)
    if col_ and hasattr(m, 'post'): m.post(0, 0, r * .9, h)


def chair_(m, wood=('wood', '#7a5034'), seat=None, kind='slat', col_=False):
    """Dining chair; sitter's hips over the origin."""
    with fine(m):
        if kind == 'tube':
            M(m, wood)
            for sx in (-.2, .2):
                m.tube([(sx, 0, .2), (sx, .43, .18), (sx, .43, -.18), (sx, 0, -.24)], .012, 6); m.tube([(sx, .43, -.18), (sx, .85, -.24)], .012, 6)
            M(m, seat or ('vinyl', '#8a2a20')); R(m, 0, .42, 0, .44, .05, .42, .015)
            with m.at(0, .72, -.23, rx=-.14): R(m, 0, -.12, 0, .42, .26, .04, .012)
        elif kind == 'stack':
            M(m, seat or ('plastic', '#c85a20')); R(m, 0, .43, 0, .44, .03, .42, .012)
            with m.at(0, .45, -.2, rx=-.18): R(m, 0, .05, 0, .42, .36, .025, .01)
            m.m('chrome', '#a0a0a0')
            for sx in (-.19, .19): m.tube([(sx, 0, .2), (sx, .43, .17), (sx, .43, -.17), (sx, 0, -.24)], .011, 5)
        else:
            M(m, wood); R(m, 0, .42, 0, .42, .04, .42, .008); legs4(m, .36, .36, .43, .02)
            for sx in (-.18, .18): m.beam((sx, .45, -.18), (sx, .92, -.23), .035)
            m.beam((-.2, .86, -.225), (.2, .86, -.225), .03, .1)
            if kind == 'slat':
                for x in (-.08, 0, .08): m.beam((x, .46, -.18), (x, .82, -.22), .03, .015)
            else: m.beam((-.18, .66, -.2), (.18, .66, -.2), .02, .05)
            for sx in (-.18, .18): m.box(sx - .01, .15, -.18, sx + .01, .17, .18)
            if seat: M(m, seat); R(m, 0, .455, .01, .38, .04, .38, .015)
    if col_: solid(m, -.2, -.2, .2, .2, .5)


def stool_(m, h=.46, seat=('vinyl', '#7a1a1a'), leg=('wood', '#4a2a18')):
    with fine(m):
        M(m, seat); m.lathe([(0, h - .07), (.16, h - .07), (.18, h - .04), (.16, h), (0, h + .005)], 14)
        M(m, leg)
        for i in range(4): a = i * H90 + .78; m.rod((.19 * math.cos(a), 0, .19 * math.sin(a)), (.11 * math.cos(a), h - .06, .11 * math.sin(a)), .018, 6)
        m.tube([(.16 * math.cos(a), h * .35, .16 * math.sin(a)) for a in np.linspace(0, 2 * PI, 13)], .01, 5)


def sofa_(m, w=1.9, mat=('velvet', '#7a5a3a'), n=None, arm=.18, h=.85, d=.85, pillows=(), col_=True, seed=1, base=None):
    """Sofa or armchair. Seat top near .46; sitters at z=+.05."""
    n = n or max(1, round((w - 2 * arm) / .62))
    with fine(m):
        M(m, base or ('wood', '#3a2418')); legs4(m, w - .15, d - .15, .1, .03)
        M(m, mat); R(m, 0, .1, 0, w, .22, d, .04, 2)
        iw = w - 2 * arm
        for i in range(n):
            x = -iw / 2 + (i + .5) * iw / n
            cush(m, x, .3, .08, iw / n - .01, .15, d - .2, .3, 5, .004, seed + i)
            cush(m, x, .4, -d / 2 + .2, iw / n - .01, h - .42, .2, .35, 5, .004, seed + i + 9, rx=-.15)
        R(m, 0, .3, -d / 2 + .07, w - .02, h - .4, .14, .05, 2)
        for sg in (-1, 1): R(m, sg * (w / 2 - arm / 2), .1, 0, arm, .52, d, .07, 2)
        for i, p in enumerate(pillows):
            M(m, p); sg = -1 if i % 2 == 0 else 1
            cush(m, sg * (iw / 2 - .22), .45, -.08, .38, .36, .12, .6, 5, 0, i, ry=sg * -.4, rx=-.25, rz=sg * .15)
    if col_: solid(m, -w / 2, -d / 2, w / 2, d / 2 - .05, .8)


def armchair_(m, mat=('tweed', '#6a5a40'), **k): sofa_(m, .9, mat, 1, **k)


def bed_(m, w=1.0, L=2.0, top=.5, cover=('quilt', None), sheet='#e8e4da', frame=('wood', '#8a6444'), head=1.0, foot=.0, made=True, lump=.03, seed=1, col_=True, pillows=None, base=None, fold=.45):
    """Bed with its head at -Z. A lying sleeper's anchor is near z=-.1 with dy=top-.02."""
    with fine(m):
        M(m, base or frame)
        if base: R(m, 0, .08, 0, w, top - .26, L, .02); m.m('wood', '#2a2018'); legs4(m, w - .1, L - .1, .08, .025)
        else:
            m.box(-w / 2, top - .3, -L / 2, w / 2, top - .18, L / 2); legs4(m, w - .05, L - .05, top - .3, .03)
        M(m, frame)
        if head:
            m.box(-w / 2 - .03, 0 if not base else top - .2, -L / 2 - .05, w / 2 + .03, head, L / -2, bev=.015)
            m.box(-w / 2 + .06, top + .08, -L / 2, w / 2 - .06, head - .08, -L / 2 + .012, skip='b')
        if foot: m.box(-w / 2 - .03, 0, L / 2, w / 2 + .03, foot, L / 2 + .05, bev=.015)
        m.m('linen', sheet); R(m, 0, top - .19, 0, w - .02, .19, L - .02, .05, 2)
        pillows = pillows or (1 if w < 1.2 else 2)
        for i in range(pillows):
            pw = (w - .1) / pillows; cush(m, -w / 2 + .05 + (i + .5) * pw, top - .01, -L / 2 + .25, pw - .06, .13, .38, .6, 6, .006, seed + i, ry=(i - .5) * .05)
        if cover:
            M(m, cover); cl = L - fold - (.0 if made else .25)
            drape(m, w, cl, top + .025, .26 if not base else .22, .018 if made else .04, None, seed, lump if made else lump * 3, 'lrf', z0=L / 2 - cl / 2)
            if made:
                m.m('linen', sheet); R(m, 0, top + .01, L / 2 - cl + .08, w + .03, .05, .2, .02)
    if col_: solid(m, -w / 2, -L / 2, w / 2, L / 2, top)


def mattress(m, w=.9, L=1.9, c='#b8b0a0', h=.16, blanket=None, seed=1, pillow='#c8c0b0'):
    with fine(m):
        m.m('linen', c); cush(m, 0, 0, 0, w, h, L, .1, 7, .01, seed)
        if pillow: m.m('linen', pillow); cush(m, .03, h - .02, -L / 2 + .25, .6, .11, .36, .6, 5, .01, seed, ry=.15)
        if blanket:
            M(m, blanket); drape(m, w * .95, L * .55, h + .01, h, .04, 14, seed, .09, 'lrf', z0=L * .18)


def cabinet(m, w=1.0, h=.9, d=.5, mat=('wood', '#7a5034'), rows=3, cols=1, kind='drawers', pull=('gold', '#b09050'), col_=True, top=None, plinth=.08):
    """Chest, sideboard or cupboard, centred on the origin."""
    with fine(m):
        M(m, mat); m.box(-w / 2, plinth, -d / 2, w / 2, h - .03, d / 2)
        m.m('matte', '#1a1410'); m.box(-w / 2 + .03, 0, -d / 2 + .03, w / 2 - .03, plinth, d / 2 - .04, skip='dt')
        M(m, top or mat); m.box(-w / 2 - .015, h - .03, -d / 2 - .005, w / 2 + .015, h, d / 2 + .02)
        ih = (h - .03 - plinth) / rows; iw = w / cols
        for i in range(cols):
            for j in range(rows):
                x0, y0 = -w / 2 + i * iw, plinth + j * ih
                M(m, mat); m.box(x0 + .012, y0 + .012, d / 2, x0 + iw - .012, y0 + ih - .012, d / 2 + .018, skip='b')
                M(m, pull)
                if kind == 'drawers': handle(m, x0 + iw / 2, y0 + ih / 2, d / 2 + .018, min(.14, iw * .3))
                else:
                    hx = x0 + (iw - .06 if (i % 2 == 0 and cols > 1) or cols == 1 else .06)
                    handle(m, hx, y0 + (ih * .8 if h < 1.3 else min(1.0, ih * .5)) if rows == 1 else y0 + ih / 2, d / 2 + .018, .12, True)
    if col_: solid(m, -w / 2, -d / 2, w / 2, d / 2, h)


def wardrobe_(m, w=1.2, h=1.95, d=.58, mat=('wood', '#7a5034'), **k): cabinet(m, w, h, d, mat, 1, 2, 'doors', **k)


def bookcase_(m, w=.9, h=1.8, d=.3, mat=('wood', '#7a5034'), fill_=1., seed=0, kind='books'):
    r = random.Random(seed)
    with fine(m):
        M(m, mat); m.box(-w / 2, 0, -d / 2, w / 2, h, -d / 2 + .015); m.box(-w / 2, 0, -d / 2, -w / 2 + .02, h, d / 2); m.box(w / 2 - .02, 0, -d / 2, w / 2, h, d / 2); m.box(-w / 2, h - .02, -d / 2, w / 2, h, d / 2)
        n = max(1, int(h / .36)); st = (h - .08) / n
        for i in range(n):
            y = .06 + i * st; M(m, mat); m.box(-w / 2 + .02, y - .02, -d / 2, w / 2 - .02, y, d / 2, skip='lr')
            if r.random() < fill_: stock(m, -w / 2 + .03, w / 2 - .03 - (r.uniform(0, w * .4) if fill_ < 1 else 0), y, d / 2 - .04, min(.28, st - .05), kind, r)
    solid(m, -w / 2, -d / 2, w / 2, d / 2, h)


def stock(m, x0, x1, y, z, h=.28, kind='books', r=None, depth=.18):
    """A row of goods, spines facing +Z."""
    r = r or m.rng
    if x1 - x0 < .05: return
    rows, tile = {'books': (4, 1.4), 'goods': (4, 1.6), 'videos': (5, 1.1)}[kind]
    row = r.randrange(rows); v0 = 1 - (row + 1) / rows; u = r.random(); L = (x1 - x0) / (tile if kind == 'books' else h * rows)
    m.m(kind); Q(m, x0, y, x1, y + h, z, [(u, v0), (u + L, v0), (u + L, v0 + 1 / rows), (u, v0 + 1 / rows)])
    if kind != 'goods':
        m.m('matte', '#3a3028'); F(m, x0, z - depth, x1, z, y + h)
        m.face([(x0, y, z - depth), (x0, y, z), (x0, y + h, z), (x0, y + h, z - depth)], (-1, 0, 0)); m.face([(x1, y, z - depth), (x1, y, z), (x1, y + h, z), (x1, y + h, z - depth)], (1, 0, 0))


def desk_(m, w=1.4, d=.7, h=.75, mat=('wood', '#8a6444'), top=None, drawers=True):
    """Office desk; the user sits at +Z."""
    with fine(m):
        M(m, top or mat); R(m, 0, h - .03, 0, w, .03, d, .006)
        M(m, mat); m.box(-w / 2 + .02, 0, -d / 2 + .02, -w / 2 + .05, h - .03, d / 2 - .02); m.box(-w / 2 + .05, .3, -d / 2 + .03, w / 2 - .05, h - .03, -d / 2 + .05)
        if drawers:
            with m.at(w / 2 - .24, 0, 0): cabinet(m, .42, h - .03, d - .06, mat, 3, 1, col_=False, pull=('metal', '#888888'), plinth=.04)
        else: m.box(w / 2 - .05, 0, -d / 2 + .02, w / 2 - .02, h - .03, d / 2 - .02)
    solid(m, -w / 2, -d / 2, w / 2, d / 2, h)


def swivel_(m, c='#3a3a44'):
    with fine(m):
        m.m('plastic', '#1c1c1c')
        for i in range(5): a = i * 1.2566; m.beam((0, .08, 0), (.3 * math.cos(a), .05, .3 * math.sin(a)), .04, .03); m.ball(.3 * math.cos(a), .03, .3 * math.sin(a), .03, 6)
        m.m('chrome', '#999999'); m.cyl(0, .08, 0, .025, .34, 8)
        m.m('tweed', c); R(m, 0, .4, 0, .48, .08, .46, .03, 2)
        with m.at(0, .72, -.24, rx=-.12): R(m, 0, -.2, 0, .44, .42, .07, .03, 2)
        m.m('plastic', '#1c1c1c'); m.beam((0, .42, -.2), (0, .6, -.27), .05, .02)


def crt(m, x=0, y=0, z=0, w=.56, c='#2a2a2c', mat='plastic', on=None, ry=0, wood=False):
    """Portable or living-room television. Returns nothing; the screen centre is at (x - w*.06, y + w*.42, z + w*.36)."""
    h, d = w * .82, w * .75
    with fine(m), m.at(x, y, z, ry=ry):
        m.m('wood' if wood else mat, c); R(m, 0, 0, d * .15, w, h, d * .4, .02, 2)
        m.m('plastic', '#1e1e20')
        with m.at(0, h * .5, -d * .05): m.extrude_x([(0, -h * .42), (0, h * .42), (-d * .45, h * .2), (-d * .45, -h * .3)], -w * .36, w * .36)
        zf = d * .35
        m.m('plastic', '#141416'); m.box(-w * .46, h * .08, zf - .005, w * .34, h * .92, zf + .006, skip='b')
        sw, sh = w * .72, h * .74; cx = -w * .06
        G = [[(cx + (i / 6 - .5) * sw, h * .5 + (j / 6 - .5) * sh, zf + .008 + .018 * (1 - (i / 3 - 1) ** 2) * (1 - (j / 3 - 1) ** 2)) for i in range(7)] for j in range(7)]
        if on: m.m('glow', on)
        else: m.m('gloss', '#1a2224')
        m.sheet(G, (0, 0, 1))
        m.m('plastic', '#555555')
        for i in range(4): m.box(w * .38, h * (.2 + i * .1), zf, w * .45, h * (.25 + i * .1), zf + .01, skip='b')


def vcr(m, x, y, z, ry=0):
    with fine(m), m.at(x, y, z, ry=ry):
        m.m('plastic', '#1c1c1e'); R(m, 0, 0, 0, .42, .09, .3, .006); m.m('matte', '#050505'); Q(m, -.17, .035, .03, .07, .151); m.m('glow', '#20c060'); Q(m, .08, .04, .16, .06, .152)


def tel(m, x, y, z, c='#d8ccb0', ry=0):
    with fine(m), m.at(x, y, z, ry=ry):
        m.m('plastic', c); R(m, 0, 0, 0, .2, .06, .22, .015); R(m, -.06, .06, 0, .055, .045, .22, .018)
        m.m('matte', '#4a4a4a')
        for i in range(12): F(m, .005 + (i % 3) * .025, -.03 + (i // 3) * .025, .023 + (i % 3) * .025, -.012 + (i // 3) * .025, .0615)


def kitchen(m, w=2.4, mat=('formica', '#d8ccb0'), top=('formica', '#8a7a68'), sink=None, hob=None, wall_units=True, splash=('walltile', None), seed=0):
    """Run of kitchen units against the wall at z=0, centred on x=0. sink/hob are x offsets."""
    d = .6
    with fine(m):
        n = max(1, round(w / .6)); uw = w / n
        for i in range(n):
            x = -w / 2 + (i + .5) * uw
            if hob is not None and abs(x - hob) < uw / 2:
                m.m('gloss', '#e8e6e0'); m.box(x - uw / 2 + .005, 0, 0, x + uw / 2 - .005, .9, d, skip='bd')
                m.m('gloss', '#1a1a1a'); m.box(x - uw / 2 + .08, .2, d, x + uw / 2 - .08, .62, d + .01, skip='b')
                m.m('chrome', '#aaaaaa'); m.rod((x - .2, .68, d + .04), (x + .2, .68, d + .04), .012, 6)
                m.m('plastic', '#222222')
                for k in range(4): knob(m, x - .18 + k * .12, .8, d, .02)
                for a in (-.13, .13):
                    for b in (.17, .42): m.cyl(x + a, .9, b, .09, .015, 12)
                continue
            with m.at(x, 0, d / 2 - .02): cabinet(m, uw, .87, d - .04, mat, 1, 1, 'doors', ('chrome', '#aaaaaa'), False, plinth=.1)
        M(m, top); m.box(-w / 2, .87, 0, w / 2, .91, d + .02, skip='b')
        if hob is not None:
            i = min(n - 1, max(0, int((hob + w / 2) / uw))); x = -w / 2 + (i + .5) * uw
            m.m('gloss', '#e8e6e0'); m.box(x - uw / 2, .87, 0, x + uw / 2, .915, d + .02, skip='b'); m.m('metal', '#222222')
            for a in (-.13, .13):
                for b in (.17, .42): m.cyl(x + a, .915, b, .09, .015, 12)
        if sink is not None:
            m.m('chrome', '#b8bcc0'); m.box(sink - .45, .91, .08, sink + .45, .918, d - .06, skip='d'); m.m('metal', '#55585c'); F(m, sink - .4, .13, sink, d - .11, .92)
            m.m('chrome', '#c0c0c0'); m.tube([(sink - .2, .91, .07), (sink - .2, 1.12, .07), (sink - .2, 1.14, .16), (sink - .2, 1.1, .22)], .012, 6)
            for sx in (-.1, .1): m.cyl(sink - .2 + sx, .91, .07, .02, .06, 8)
        if splash: M(m, splash); Q(m, -w / 2, .91, w / 2, 1.45, .005)
        if wall_units:
            for i in range(n):
                x = -w / 2 + (i + .5) * uw
                with m.at(x, 1.45, .16): cabinet(m, uw, .7, .32, mat, 1, 1, 'doors', ('chrome', '#aaaaaa'), False, plinth=.001)
    solid(m, -w / 2, 0, w / 2, d, .9)


def fridge_(m, h=1.4, c='#e8e6dc', w=.55):
    with fine(m):
        m.m('gloss', c); R(m, 0, .03, 0, w, h, .58, .03, 2); m.m('matte', '#333333'); Q(m, -w / 2 + .02, h * .7, w / 2 - .02, h * .7 + .012, .292)
        m.m('plastic', '#bbbbbb'); handle(m, w / 2 - .06, h * .6, .29, .16, True); handle(m, w / 2 - .06, h * .82, .29, .1, True)
    solid(m, -w / 2, -.3, w / 2, .3, h)


def basin(m, x=0, y=.82, c='#eceae4', ped=True):
    with fine(m), m.at(x, 0, 0):
        m.m('ceramic', c)
        if ped: m.lathe([(.1, 0), (.08, .1), (.07, y - .15), (.12, y - .1)], 12, 0, 0, .16)
        with m.at(0, y - .14, .22, sc=(1.25, 1, 1)): m.lathe([(.05, 0), (.16, .04), (.22, .14), (.22, .16), (.19, .16), (.15, .07), (0, .05)], 18)
        m.box(-.27, y - .02, 0, .27, y + .03, .12, skip='b')
        m.m('chrome', '#c0c0c0')
        for sx in (-.1, .1): m.cyl(sx, y + .03, .08, .018, .06, 8); m.rod((sx, y + .07, .08), (sx, y + .07, .16), .01, 6); m.box(sx - .03, y + .09, .07, sx + .03, y + .1, .09)


def toilet_(m, c='#eceae4'):
    with fine(m):
        m.m('ceramic', c); R(m, 0, .45, .1, .46, .38, .18, .03, 2)
        with m.at(0, 0, .42, sc=(.85, 1, 1.1)): m.lathe([(.12, 0), (.11, .15), (.2, .32), (.21, .4), (.17, .4), (.08, .28), (0, .27)], 16)
        m.m('plastic', '#2a2a2a')
        with m.at(0, .4, .42, sc=(.85, 1, 1.1)): m.lathe([(.21, 0), (.215, .02), (.16, .025), (.15, 0)], 16)
        m.m('chrome', '#c0c0c0'); m.box(.12, .74, .19, .2, .76, .21)


def bath_(m, c='#eceae4', L=1.7):
    with fine(m):
        m.m('ceramic', c)
        for a in ((-L / 2, -.36, L / 2, -.28), (-L / 2, .28, L / 2, .36), (-L / 2, -.28, -L / 2 + .1, .28), (L / 2 - .1, -.28, L / 2, .28)): m.box(a[0], 0, a[1], a[2], .55, a[3], skip='d')
        m.m('ceramic', shade(c, .85)); F(m, -L / 2 + .1, -.28, L / 2 - .1, .28, .15)
    solid(m, -L / 2, -.36, L / 2, .36, .55)


# ------------------------------------------------------------ small things
def can_(m, x, y, z, c='#c8a030', c2='#a01c1c', lying=None, seg=8):
    with fine(m), m.at(x, y + (.033 if lying is not None else 0), z, ry=lying or 0, rx=H90 if lying is not None else 0):
        m.m('metal', c); m.cyl(0, 0, 0, .033, .12, seg); m.m('gloss', c2); m.cyl(0, .035, 0, .0345, .05, seg, caps=False)


def bottle_(m, x, y, z, c='#2a4a20', lab='#e0d8c0', h=.28, r=.036, lying=None, seg=8):
    with fine(m), m.at(x, y + (r if lying is not None else 0), z, ry=lying or 0, rx=H90 if lying is not None else 0):
        m.m('gloss', c); m.lathe([(0, 0), (r, 0), (r, h * .6), (r * .38, h * .78), (r * .36, h), (0, h)], seg)
        if lab: m.m('matte', lab); m.cyl(0, h * .18, 0, r * 1.03, h * .28, seg, caps=False)


def pint_(m, x, y, z, fill_=1., c='#b8701a'):
    with fine(m):
        if fill_ > .05:
            m.m('gloss', c); m.cyl(x, y, z, .031, .135 * fill_, 10, .031 + .011 * fill_)
            m.m('matte', '#f0e8d4'); m.cyl(x, y + .135 * fill_, z, .031 + .011 * fill_, .016, 10)
        else: m.m('gloss', '#8a8478'); m.lathe([(0, 0), (.031, 0), (.042, .15), (.039, .15), (.028, .01), (0, .01)], 10, x, y, z)


def mug_(m, x, y, z, c='#e8e4d8', ry=0):
    with fine(m), m.at(x, y, z, ry=ry):
        m.m('ceramic', c); m.lathe([(0, 0), (.038, 0), (.04, .095), (.035, .095), (.034, .07)], 10); m.m('matte', '#4a2a14'); m.cyl(0, .07, 0, .034, .002, 10)
        m.m('ceramic', c); m.tube([(.038, .075, 0), (.065, .065, 0), (.065, .035, 0), (.038, .025, 0)], .007, 4)


def plate_(m, x, y, z, r=.12, c='#ece8e0', food=None):
    with fine(m):
        m.m('ceramic', c); m.lathe([(0, 0), (r * .6, 0), (r, .018), (r * .65, .008), (0, .008)], 14, x, y, z)
        if food:
            m.m('matte', food); heap(m, x - r * .15, y + .008, z, r * .38, .018, int(abs(x) * 100) & 255, 6)
            m.m('matte', '#d8c8a0'); heap(m, x + r * .28, y + .008, z + r * .1, r * .22, .025, 3, 5)
            m.m('matte', '#4a7a2a'); heap(m, x + r * .1, y + .008, z - r * .35, r * .18, .015, 5, 5)


def ashtray(m, x, y, z):
    with fine(m):
        m.m('gloss', '#6a5a40'); m.lathe([(0, 0), (.06, 0), (.065, .025), (.05, .025), (.045, .01), (0, .01)], 10, x, y, z)
        m.m('matte', '#d8a060')
        for i in range(4): a = i * 1.7; m.rod((x + .02 * math.cos(a), y + .015, z + .02 * math.sin(a)), (x + .045 * math.cos(a + .5), y + .025, z + .045 * math.sin(a + .5)), .005, 4)


def papers(m, x, y, z, n=5, spread=.15, seed=0, c='#ece8dc'):
    r = random.Random(seed)
    with fine(m, 0):
        for i in range(n):
            m.m('matte', r.choice((c, c, shade(c, .9), mix(c, '#c8b890', .4))))
            with m.at(x + r.uniform(-spread, spread), y + .002 + i * .0015, z + r.uniform(-spread, spread), ry=r.uniform(0, 3)): F(m, -.105, -.148, .105, .148)


def books_(m, x, y, z, n=4, seed=0, ry=0):
    r = random.Random(seed)
    with fine(m, 0):
        for i in range(n):
            w, d, h = r.uniform(.14, .2), r.uniform(.2, .26), r.uniform(.02, .045)
            with m.at(x, y, z, ry=ry + r.uniform(-.3, .3)):
                m.m('matte', r.choice(('#7a2020', '#20406a', '#2a5a3a', '#c8a040', '#d8d0c0', '#303030', '#a85a20'))); m.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, skip='d')
                m.m('matte', '#e4dcc8'); m.box(-w / 2 + .004, .004, -d / 2 + .004, w / 2 + .002, h - .004, d / 2 + .002, skip='dtl')
            y += h


def cbox_(m, x, y, z, w=.45, h=.35, d=.35, ry=0, c='#a88458', open_=False):
    """Cardboard box."""
    with fine(m), m.at(x, y, z, ry=ry):
        m.m('matte', c); B(m, 0, 0, 0, w, h, d, skip='dt' if open_ else 'd')
        if open_:
            m.m('matte', shade(c, .6)); F(m, -w / 2, -d / 2, w / 2, d / 2, .02)
            for a, L, o in ((0, w, d / 2), (PI, w, d / 2), (H90, d, w / 2), (-H90, d, w / 2)):
                with m.at(ry=a):
                    m.m('matte', shade(c, .7)); m.quad((L / 2, 0, o - .003), (-L / 2, 0, o - .003), (-L / 2, h, o - .003), (L / 2, h, o - .003), sub=0)
                    m.m('matte', c)
                    with m.at(0, h, o, rx=.9): m.quad((-L / 2, 0, 0), (L / 2, 0, 0), (L / 2, .18, 0), (-L / 2, .18, 0), sub=0); m.quad((-L / 2, 0, 0), (L / 2, 0, 0), (L / 2, .18, 0), (-L / 2, .18, 0), sub=0, flip=True)
        else: m.m('gloss', '#c8a878'); F(m, -w / 2, -.025, w / 2, .025, h + .002)


def binbag(m, x, y, z, r=.3, c='#1a1a1c', seed=0):
    with fine(m):
        m.m('gloss', c); heap(m, x, y, z, r, r * 1.5, seed, 7); m.cyl(x, y + r * 1.4, z, r * .12, r * .3, 6, r * .2)


def litter(m, x0, z0, x1, z1, n=20, seed=0, kinds=('can', 'paper', 'bottle', 'box'), y=0, avoid=()):
    r = random.Random(seed)
    for i in range(n):
        x, z = r.uniform(x0, x1), r.uniform(z0, z1)
        if any(math.hypot(x - a, z - b) < d for a, b, d in avoid): continue
        k = r.choice(kinds); a = r.uniform(0, 6.28)
        if k == 'can': can_(m, x, y, z, r.choice(('#c8a030', '#b0b0b0', '#3060a0')), r.choice(('#a01c1c', '#204080', '#207040')), a if r.random() < .7 else None, 6)
        elif k == 'bottle': bottle_(m, x, y, z, r.choice(('#2a4a20', '#5a3010', '#8090a0')), lying=a if r.random() < .6 else None, seg=6)
        elif k == 'paper': papers(m, x, y, z, 1, 0, seed + i, '#a8a090')
        elif k == 'box':
            with fine(m, 0), m.at(x, y, z, ry=a): m.m('matte', r.choice(('#b8b0a0', '#9a7a50', '#803828'))); B(m, 0, 0, 0, .16, .06, .12, skip='d')
        elif k == 'cloth': m.m('cloth', r.choice(('#4a4a5a', '#6a3a30', '#8a8070', '#3a4a3a'))); heap(m, x, y, z, r.uniform(.15, .3), .08, i, 6)
        elif k == 'ball': m.m('matte', '#a8a498'); m.ball(x, y + .03, z, .035, 5)


def plant(m, x, y, z, h=.8, pot='#a85a38', seed=0, n=14):
    r = random.Random(seed)
    with fine(m):
        pr = h * .18; m.m('ceramic', pot); m.lathe([(0, 0), (pr * .7, 0), (pr, pr * 1.5), (pr * .9, pr * 1.5), (pr * .85, pr * 1.3)], 12, x, y, z)
        m.m('matte', '#2a2018'); m.cyl(x, y + pr * 1.3, z, pr * .86, .005, 10)
        for i in range(n):
            a = r.uniform(0, 6.28); L = h * r.uniform(.5, 1); up = r.uniform(.5, 1.3); c, s_ = math.cos(a), math.sin(a)
            m.m('matte', r.choice(('#2e5a2a', '#3a6a30', '#28502a')))
            G = []
            for t in np.linspace(0, 1, 5):
                d = L * .6 * t * (1.4 - up * .6); yy = y + pr * 1.3 + L * (up * t - .5 * t * t); w = L * .09 * math.sin(PI * min(.98, t + .05))
                G.append([(x + c * d - s_ * w, yy, z + s_ * d + c * w), (x + c * d, yy + w * .3, z + s_ * d), (x + c * d + s_ * w, yy, z + s_ * d - c * w)])
            m.sheet(G, (0, 1, 0), both=True)


def flowers_(m, x, y, z, cols=('#f4f0e8', '#f0e8d0'), n=12, r=.2, seed=0, vase='#c8d0d0'):
    q = random.Random(seed)
    with fine(m):
        if vase: m.m('ceramic', vase); m.lathe([(0, 0), (.06, 0), (.08, .1), (.05, .2), (.06, .24)], 10, x, y, z)
        y0 = y + (.22 if vase else 0)
        for i in range(n):
            a = q.uniform(0, 6.28); d = r * math.sqrt(q.random()); p = (x + math.cos(a) * d, y0 + r * (.6 + .8 * (1 - d / r)) * q.uniform(.8, 1.1), z + math.sin(a) * d)
            m.m('matte', '#3a5a2a'); m.rod((x, y0 - .05, z), p, .006, 3, caps=False)
            m.m('matte', q.choice(cols)); m.ball(*p, r * .22, 6, sy=.7)
            if i % 2: m.m('matte', '#3a6a30'); m.ball(p[0] * .5 + x * .5 + .03, (p[1] + y0) / 2, p[2] * .5 + z * .5, r * .25, 4, sy=.3)


def kettle_(m, x, y, z, c='#d8d8d0'):
    with fine(m):
        m.m('plastic', c); m.lathe([(0, 0), (.08, 0), (.085, .12), (.06, .2), (0, .21)], 12, x, y, z); m.rod((x + .07, y + .1, z), (x + .13, y + .18, z), .02, 6, .012)
        m.m('plastic', '#222222'); m.tube([(x - .07, y + .17, z), (x - .12, y + .15, z), (x - .12, y + .06, z), (x - .08, y + .04, z)], .012, 5)


def rug_(m, x, z, w, d, ry=0, mat='rug', c=None):
    with fine(m), m.at(x, 0, z, ry=ry):
        m.m(mat, c); F(m, -w / 2, -d / 2, w / 2, d / 2, .01, [(0, 0), (1, 0), (1, 1), (0, 1)] if mat == 'rug' else None)


def outside(s, k, dist=14, span=60, h=14, mat=('sandstone', None), y0=-4, lit=.2, seed=0):
    """A cheap row of fronts seen through the windows on side k of the bounds."""
    b = s.meta['bounds']; r = random.Random(seed)
    cx, cz, a = {'n': ((b[0] + b[2]) / 2, b[1] - dist, 0), 's': ((b[0] + b[2]) / 2, b[3] + dist, PI), 'w': (b[0] - dist, (b[1] + b[3]) / 2, H90), 'e': (b[2] + dist, (b[1] + b[3]) / 2, -H90)}[k]
    with fine(s, 0), s.at(cx, y0, cz, ry=a):
        x = -span / 2
        while x < span / 2:
            w = r.uniform(8, 14); hh = h * r.uniform(.85, 1.15)
            M(s, mat); s.tint = s.tint * r.uniform(.8, 1.1); Q(s, x, 0, x + w, hh, 0)
            s.m('slate'); s.quad((x, hh, 0), (x + w, hh, 0), (x + w, hh + 3, -4), (x, hh + 3, -4), sub=0)
            M(s, mat); s.box(x, hh, -5, x + 1, hh + 4.2, -3, skip='d')
            for f in range(int(hh / 3.2)):
                for i in range(int(w / 2.8)):
                    wx = x + 1 + i * 2.8; wy = f * 3.2 + 1
                    if r.random() < lit: s.m('lamp', r.choice(('#ffb060', '#ffc080', '#ffd0a0')))
                    else: s.m('window', '#1c2228')
                    Q(s, wx, wy, wx + 1.2, wy + 1.8, .03)
            x += w


SPINES = ['#b02a20', '#d8a820', '#2050a0', '#2a7a4a', '#e8e0d0', '#26262a', '#d86a20', '#6a2a80', '#c85a80', '#208a9a', '#8a1a2a', '#f0f0f0']


def spines(m, x0, x1, y, z, h=.24, r=None, pal=SPINES, depth=.16):
    """A run of bright modern paperbacks, built as strips of quads."""
    r = r or m.rng; x = x0
    vs, cs, ts = [], [], []
    def q(a, b, c, d, col_):
        o = len(vs); vs.extend((a, b, c, d)); cs.extend([col_] * 4); ts.extend(((o, o + 1, o + 2), (o, o + 2, o + 3)))
    while x < x1 - .03:
        c = col(mix(r.choice(pal), '#5a5048', r.uniform(.25, .6))) * r.uniform(.6, 1.1); c2 = col(r.choice(('#e8e0c8', '#d8b860', '#1a1a1a', r.choice(pal)))) * .8; w = r.uniform(.022, .05); hh = h * r.uniform(.72, 1); zz = z - r.uniform(0, .02)
        n = r.choice((1, 1, 1, 2, 3)); b0 = r.uniform(.3, .75); b1 = b0 + r.uniform(.06, .16)
        for _ in range(n):
            if x + w > x1: break
            a, b = x, x + w - .003
            q((a, y, zz), (b, y, zz), (b, y + hh, zz), (a, y + hh, zz), c)
            q((a + .004, y + hh * b0, zz + .002), (b - .004, y + hh * b0, zz + .002), (b - .004, y + hh * b1, zz + .002), (a + .004, y + hh * b1, zz + .002), c2)
            if depth: q((a, y + hh, zz), (b, y + hh, zz), (b, y + hh, zz - depth), (a, y + hh, zz - depth), np.array([.6, .57, .5]))
            x += w
        if r.random() < .06: x += .08
    if ts: m.m('matte'); m.add(vs, ts, None, None, np.array(cs))


# ------------------------------------------------------------ finishing passes over vertex colours
NOLIT = {'glow', 'pane', 'clear', 'decal', 'decal2', 'lamp', 'window', 'glass', 'headlamp', 'leaf'}
BROAD = {'plaster', 'peeling', 'decay', 'wallpaper', 'wallpaper2', 'wallpaper3', 'wallpaper4', 'woodchip', 'flock', 'walltile', 'ceilingtile', 'render', 'lino', 'lino2',
         'boards', 'redcarpet', 'concrete', 'concretefloor', 'breezeblock', 'carpet', 'pubcarpet', 'brick', 'stockbrick', 'tenement', 'sandstone', 'harling', 'trainpaper'}


def age(s, k=.5, seed=0, mats=BROAD, H=None):
    """Mottles broad surfaces and darkens walls toward floor and ceiling."""
    H = H or s.meta.get('H', 3)
    for mat in [m for m in s.g if m in mats]:
        out = []
        for v, n, uv, c, t in s.g[mat]:
            if len(v) < 9: out.append((v, n, uv, c, t)); continue
            x, y, z = v[:, 0], v[:, 1], v[:, 2]; wl = np.abs(n[:, 1]) < .5
            f = fbm(x * .8 + z * .6, y * 1.1 + z * .7 - x * .3, 1., 3, seed)
            st = fbm((x + z) * 3.5, y * .3, 1., 2, seed + 5)
            d = np.clip((f - .45) * 2.4, 0, 1) * .4 + np.where(wl, (1 - sstep(0, .9, y)) * .35 + sstep(H - .9, H, y) * .35 + np.clip((st - .58) * 3, 0, 1) * .25, 0)
            d = (d * k)[:, None]
            out.append((v, n, uv, c * (1 - d * np.array([.8, .9, 1.05])), t))
        s.g[mat] = out


def wash(s, p, c, r=4., k=.7):
    """Tints surfaces near a strong coloured light."""
    p = np.array(p, float); c = col(c); c = c / max(c.max(), 1e-3)
    for mat in [m for m in s.g if m not in NOLIT]:
        out = []
        for v, n, uv, cc, t in s.g[mat]:
            f = (np.clip(1 - np.linalg.norm(v - p, axis=1) / r, 0, 1) ** 1.4 * k)[:, None]
            out.append((v, n, uv, cc * (1 - f + f * (c * 1.6 + .1)) if f.max() > .01 else cc, t))
        s.g[mat] = out


FOLD = {'ceramic': 'gloss', 'plastic': 'gloss', 'rubber': 'matte', 'gold': 'metal', 'chrome': 'metal', 'cloth': 'linen', 'knit': 'tweed', 'fleece': 'tweed', 'oak': 'wood', 'formica': 'paint', 'leather': 'vinyl', 'wax': 'matte'}


def fold(s, limit=22, keep=()):
    """Keeps draw calls down by folding the least used finishes into near neighbours."""
    def count(): return [m for m in s.g if m not in NOLIT]
    def into(a, b):
        if a not in s.g or a == b: return
        ka = AVG.get(a) if a in AVG else None; kb = AVG.get(b) if b in AVG else None
        gain = (np.ones(3) if ka is None else ka) / (np.ones(3) if kb is None else np.maximum(kb, .004))
        off = len(s.g.get(b, []))
        s.g.setdefault(b, []).extend((v, n, uv, c * gain, t) for v, n, uv, c, t in s.g.pop(a))
        for (m, i), val in list(s.soft.items()):
            if m == a: s.soft[(b, i + off)] = val; del s.soft[(m, i)]
    for a, b in sorted(FOLD.items(), key=lambda kv: sum(len(e[4]) for e in s.g.get(kv[0], []))):
        if len(count()) <= limit: break
        if a in s.g and a not in keep and (b in s.g or b in ('gloss', 'matte', 'metal', 'paint')): into(a, b)
