"""Architecture helpers. Wall pieces are authored in a local frame: the wall face lies on z=0 and faces +Z,
x runs along the wall, y up."""
from kit import *


def facing(m, x, y, z, ry=0):
    """Local frame on a wall. ry: 0 faces +Z, 90 faces +X, 180 faces -Z, -90 faces -X."""
    return m.at(x, y, z, ry)


def sides(x0, z0, x1, z1, y=0, inward=True):
    """Frames for the four walls of a room: name -> (x, y, z, ry, width). Local x spans -w/2..w/2."""
    cx, cz, w, d = (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0
    f = 0 if inward else 180
    return {'n': (cx, y, z0, 0 + f, w), 's': (cx, y, z1, 180 + f, w), 'w': (x0, y, cz, 90 + f, d), 'e': (x1, y, cz, -90 + f, d)}


def along(frame, wx, wz):
    """World point -> local x on a wall frame."""
    x, y, z, ry, _ = frame; a = radians(ry)
    return (wx - x) * cos(a) - (wz - z) * sin(a)


def on(m, frame): return m.at(*frame[:4])


# ---------------------------------------------------------------- profiles for mouldings: (out, up)
def prof_cornice(h=.4, d=.3):
    return [(0, 0), (d * .2, 0), (d * .2, h * .15), (d * .35, h * .2), (d * .45, h * .4), (d * .7, h * .6), (d * .8, h * .65), (d, h * .7), (d, h), (0, h)]


def prof_base(h=.3, d=.06):
    return [(0, 0), (d, 0), (d, h * .7), (d * .7, h * .8), (d * .7, h * .9), (d * .3, h), (0, h)]


def prof_band(h=.2, d=.08):
    return [(0, 0), (d * .5, 0), (d, h * .25), (d, h * .75), (d * .5, h), (0, h)]


def prof_rail(w=.2, h=.12):
    return [(-w / 2, 0), (w / 2, 0), (w / 2, h * .5), (w * .35, h), (-w * .35, h), (-w / 2, h * .5)]


def mould(m, prof, path, closed=False, cap=True):
    """Sweep a (out, up) profile along a path; `out` points to the right of travel."""
    m.sweep(prof, path, closed, cap=cap)


def run(m, prof, x0, x1, y=0, z=0):
    """Moulding along local x, protruding toward +Z."""
    if x1 - x0 < .01: return
    m.sweep(prof, [(x0, y, z), (x1, y, z)])


def runs(m, prof, x0, x1, y=0, gaps=(), z=0):
    """Moulding interrupted by gaps [(a, b)...]."""
    a = x0
    for g0, g1 in sorted(gaps):
        run(m, prof, a, min(g0, x1), y, z); a = max(a, g1)
    run(m, prof, a, x1, y, z)


def ring_mould(m, prof, x0, z0, x1, z1, y, inward=True):
    P = [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
    m.sweep(prof, P if inward else P[::-1], closed=True)


# ---------------------------------------------------------------- walls and openings
def hole(x, y, w, h, kind='round', n=12):
    """Opening outline with total height h."""
    rise = arch_pts(w / 2, 0, kind, n); top = max(p[1] for p in rise)
    if kind == 'circle': return circle(w / 2, max(12, n * 2), x, y + w / 2)
    if top > h: return [(x + px, y + py * h / top) for px, py in [(-w / 2, 0), (w / 2, 0)] + rise[::-1]]
    return opening(w, h - top, kind, n, y, x)


def wall(m, w, h, t=.4, holes=(), x=0, y=0, back=True, seg=0):
    """Wall slab from x-w/2..x+w/2 with its face on z=0. holes: list of outlines."""
    if not holes:
        m.box(x, y, -t / 2, w, h, t, bev=0, seg=seg or None, skip='' if back else 'z'); return
    m.extrude([(x - w / 2, y), (x + w / 2, y), (x + w / 2, y + h), (x - w / 2, y + h)], t, z=-t / 2, holes=holes, back=back)


def grow_poly(poly, d):
    """Offset a convex-ish outline outward."""
    P = np.array(ccw(poly)); n = len(P); out = []
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        e1, e2 = nrm(b - a), nrm(c - b); n1, n2 = np.array([e1[1], -e1[0]]), np.array([e2[1], -e2[0]])
        k = (n1 + n2) / max(.4, 1 + n1.dot(n2)); out.append(tuple(b + k * d))
    return out


def frame(m, poly, w=.15, d=.08, z=0, open_bottom=False, steps=1):
    """Moulded surround around an opening outline."""
    P = ccw(poly)
    if open_bottom:
        # start at bottom right, go round to bottom left
        i = min(range(len(P)), key=lambda i: (round(P[i][1], 3), -P[i][0]))
        P = P[i:] + P[:i]
        path = [(px, py, z) for px, py in P]
        prof = [(0, 0), (w, 0), (w, d * .6), (w * .7, d), (w * .25, d), (0, d * .6)] if steps > 1 else [(0, 0), (w, 0), (w, d), (0, d)]
        m.sweep(prof, path, up=(0, 0, 1))
    else:
        path = [(px, py, z) for px, py in P]
        prof = [(0, 0), (w, 0), (w, d * .6), (w * .7, d), (w * .25, d), (0, d * .6)] if steps > 1 else [(0, 0), (w, 0), (w, d), (0, d)]
        m.sweep(prof, path, closed=True, up=(0, 0, 1))


def voussoirs(m, x, y, r, w=.35, d=.1, n=9, kind='round', key=True):
    """Individual arch stones."""
    A = arch_pts(r, y, kind, n * 2 if n < 6 else n); B = arch_pts(r + w, y, kind, n * 2 if n < 6 else n)
    if kind not in ('round', 'seg', 'ell'): B = [(px * (r + w) / r, y + (py - y) * (r + w * .8) / r) for px, py in A]
    for i in range(len(A) - 1):
        q = [A[i], B[i], B[i + 1], A[i + 1]]; c = np.mean(q, 0); q = [tuple(c + (np.array(p) - c) * .95) for p in q]
        k = key and i == (len(A) - 1) // 2
        m.extrude([(x + px, py) for px, py in q], d * (1.6 if k else 1), z=d * (.8 if k else .5) - .01, bev=.015)


def pane(m, poly, z=-.15, name=None, mat='glass', tint=None):
    """Fill an opening with glass or an atlas image."""
    old = m.mat, m.tint; m.use(mat, tint)
    P = np.array(ccw(poly)); lo, hi = P.min(0), P.max(0)
    tri = tessellate_polygon([[V((a, b, 0)) for a, b in P]])
    if name:
        if name in DECO2 and name not in DECO:
            m.use(mat.replace('deco', 'deco2') if mat in ('deco', 'decolit') else mat, tint)
        u0, v0, u1, v1 = DECO.get(name) or DECO2[name]; uv = [(u0 + (a - lo[0]) / (hi[0] - lo[0]) * (u1 - u0), v0 + (b - lo[1]) / (hi[1] - lo[1]) * (v1 - v0)) for a, b in P]
    else: uv = None
    vs = [(a, b, z) for a, b in P]
    m.tris(vs, [tuple(t) for t in tri], uvs=uv, vn=[(0, 0, 1)] * len(vs))
    if mat != 'glass': m.tris(vs, [tuple(t)[::-1] for t in tri], uvs=uv, vn=[(0, 0, -1)] * len(vs))
    m.mat, m.tint = old


def window(m, x, y, w, h, kind='round', trim=('trim', None), bars=('wood', '#4a3424'), fill='glass', img=None, cols=2, rows=4, depth=.2, sill=True, fw=.14):
    """Dressed window in an existing opening. Returns the outline."""
    P = hole(x, y, w, h, kind)
    m.use(*trim); frame(m, P, fw, .08, steps=2)
    if sill: m.box(x, y - .12, .02, w + fw * 2 + .2, .12, .3, bev=.02)
    pane(m, P, -depth, img, fill)
    if bars and cols:
        m.use(*bars); top = max(p[1] for p in P); rise = max(p[1] for p in arch_pts(w / 2, 0, kind)) if kind != 'flat' else 0
        spring = top - min(rise, h)
        for i in range(1, cols):
            bx = x - w / 2 + w * i / cols; bt = spring + (top - spring) * sqrt(max(0, 1 - ((bx - x) / (w / 2)) ** 2))
            m.box(bx, y, -depth, .06, bt - y, .07, bev=0)
        for j in range(1, rows + (1 if rise else 0)):
            by = y + (spring - y) * j / rows
            if by < top - .05: m.box(x, by - .025, -depth, w, .05, .06, bev=0)
    return P


def panel(m, x, y, w, h, d=.03, b=.06, z=0, inner=True):
    """Raised wall panel with a moulded border."""
    m.sweep([(0, 0), (b, 0), (b * .8, d), (b * .2, d)], [(x - w / 2 + b, y + b, z + d * 0), (x + w / 2 - b, y + b, z), (x + w / 2 - b, y + h - b, z), (x - w / 2 + b, y + h - b, z)], closed=True, up=(0, 0, 1))
    if inner: m.box(x, y + b * 2, z + d * .3, w - 4 * b, h - 4 * b, d * .6, bev=min(.02, d * .5))


def wainscot(m, x0, x1, h=1.2, gaps=(), step=1.2, mat=('wood', '#5a3a24'), trim=None):
    trim = trim or mat; a = x0
    for g0, g1 in sorted(gaps) + [(x1, x1)]:
        g0 = min(g0, x1)
        if g0 - a > .2:
            m.use(*mat); m.span(a, 0, 0, g0, h, .04, bev=0, skip='zy')
            n = max(1, round((g0 - a) / step)); pw = (g0 - a) / n
            for i in range(n): panel(m, a + pw * (i + .5), .3, pw - .14, h - .45, .03, .05, .04)
            m.use(*trim); run(m, prof_base(.22, .08), a, g0); run(m, prof_band(.1, .1), a, g0, h - .05)
        a = max(a, g1)


def pilaster(m, x, h, w=.6, d=.2, y=0, cap=None, mat=None):
    if mat: m.use(*mat)
    m.box(x, y, d / 2 + .04, w + .16, .4, d + .08, bev=.02)
    m.box(x, y + .4, d / 2 + .02, w + .08, .12, d + .04, bev=.02)
    m.box(x, y + .52, d / 2, w, h - 1.1, d, bev=.02, skip='z')
    for i in (-1, 0, 1): m.box(x + i * w * .28, y + .8, d, w * .12, h - 1.7, .03, bev=0)
    if cap: m.use(*cap)
    m.box(x, y + h - .6, d / 2 + .02, w + .08, .1, d + .04, bev=.02)
    m.box(x, y + h - .5, d / 2 + .05, w + .1, .35, d + .1, bev=.03, taper=(1.15, 1.2))
    m.box(x, y + h - .15, d / 2 + .08, w + .3, .15, d + .16, bev=.02)


def column(m, x, y, z, h, r=.4, n=16, cap=None, mat=None, flutes=0):
    if mat: m.use(*mat)
    m.box(x, y, z, r * 2.8, r * .6, r * 2.8, bev=.03)
    m.lathe([(r * 1.35, 0), (r * 1.35, r * .2), (r * 1.15, r * .35), (r * 1.25, r * .5), (r, r * .7)], x, y + r * .6, z, n)
    y0, y1 = y + r * 1.3, y + h - r * 1.6
    if flutes:
        K = flutes * 3; G = []
        for j, t in enumerate((0, .5, 1)):
            rr = r * (1 - .12 * t * t); G.append([(x + (rr * (.93 if k % 3 == 1 else 1)) * sin(2 * pi * k / K), y0 + (y1 - y0) * t, z + (rr * (.93 if k % 3 == 1 else 1)) * cos(2 * pi * k / K)) for k in range(K + 1)])
        m.grid(G, wrap=True, sharp=70)
    else: m.lathe([(r, 0), (r * .97, (y1 - y0) * .5), (r * .88, y1 - y0)], x, y0, z, n)
    if cap: m.use(*cap)
    m.lathe([(r * .88, 0), (r, r * .08), (r, r * .2), (r * .9, r * .28), (r * 1.05, r * .7), (r * 1.4, r * 1.2)], x, y1, z, n)
    m.box(x, y + h - r * .4, z, r * 3, r * .4, r * 3, bev=.03)


def baluster(m, x, y, z, h=.8, r=.08, n=8, gothic=False):
    if gothic:
        m.lathe([(r * 1.1, 0), (r * 1.1, h * .08), (r * .6, h * .14), (r * .55, h * .7), (r * 1.1, h * .9), (r * 1.1, h)], x, y, z, n); return
    m.lathe([(r * 1.15, 0), (r * .85, h * .12), (r * 1.15, h * .34), (r * .5, h * .74), (r * 1.1, h * .95), (r * 1.1, h)], x, y, z, n, sharp=70)


def balustrade(m, a, b, h=1.0, gap=.32, w=.26, posts=3.0, n=6, gothic=False, post=True):
    """Stone balustrade from a to b (may slope)."""
    a, b = V(a), V(b); L = (b - a).length
    if L < .2: return
    m.sweep([(-w / 2, 0), (w / 2, 0), (w / 2, .14), (-w / 2, .14)], [a, b])
    m.sweep(prof_rail(w * 1.1, .14), [a + V((0, h - .14, 0)), b + V((0, h - .14, 0))])
    k = max(1, int(L / gap)); np_ = max(1, round(L / posts)) if posts else 0
    P = [i / np_ for i in range(np_ + 1)] if np_ else []
    for i in range(k):
        t = (i + .5) / k
        if any(abs(t - p) * L < w * .9 for p in P): continue
        p = a.lerp(b, t); baluster(m, p.x, p.y + .12, p.z, h - .24, w * .3, n, gothic)
    if post:
        ry = math.degrees(atan2(b.x - a.x, b.z - a.z))
        for t in P:
            p = a.lerp(b, t); m.box(p.x, p.y - (.1 if abs(a.y - b.y) > .01 else 0), p.z, w * 1.4, h + .05 + (.1 if abs(a.y - b.y) > .01 else 0), w * 1.4, ry=ry, bev=.02)
            m.box(p.x, p.y + h + .05, p.z, w * 1.7, .08, w * 1.7, ry=ry, bev=.02)


def railing(m, a, b, h=1.05, gap=1.5, r=.03, mid=2, posts=True, sq=False):
    a, b = V(a), V(b); L = (b - a).length; up = V((0, 1, 0))
    bar = (lambda p, q, rr: m.beam(p, q, rr * 2, bev=0)) if sq else (lambda p, q, rr: m.rod(p, q, rr, 6, cap=False))
    bar(a + up * h, b + up * h, r * 1.3)
    for i in range(1, mid + 1): bar(a + up * h * i / (mid + 1), b + up * h * i / (mid + 1), r * .7)
    if posts:
        k = max(1, round(L / gap))
        for i in range(k + 1):
            p = a.lerp(b, i / k); bar(p, p + up * h, r)


def stairs(m, x, y, z, w, rise, run_, n=None, ry=0, solid=True, nose=.03):
    """Flight climbing toward local +Z from (x,y,z) at the foot centre."""
    n = n or max(1, round(rise / .18)); sh_, sd = rise / n, run_ / n
    with m.at(x, y, z, ry):
        for i in range(n):
            top = sh_ * (i + 1)
            if solid: m.span(-w / 2, 0, sd * i, w / 2, top - .04, run_ if i == n - 1 else sd * (i + 1), bev=0, skip='yZ' if i < n - 1 else 'y')
            m.span(-w / 2, top - .05, sd * i - nose, w / 2, top, sd * (i + 1), bev=.012)


def floor(m, x0, z0, x1, z1, y=0, seg=2.0, down=False):
    nx, nz = max(1, round((x1 - x0) / seg)), max(1, round((z1 - z0) / seg))
    G = [[(x0 + (x1 - x0) * i / nx, y, z1 - (z1 - z0) * j / nz) for i in range(nx + 1)] for j in range(nz + 1)]
    return m.grid(G, smooth=False, flip=down)


def ceiling(m, x0, z0, x1, z1, y, seg=2.0): return floor(m, x0, z0, x1, z1, y, seg, True)


def coffers(m, x0, z0, x1, z1, y, nx, nz, w=.3, d=.3):
    for i in range(nx + 1): m.box(x0 + (x1 - x0) * i / nx, y - d, (z0 + z1) / 2, w, d, z1 - z0, bev=.03, skip='Y')
    for j in range(nz + 1): m.box((x0 + x1) / 2, y - d * .98, z0 + (z1 - z0) * j / nz, x1 - x0, d * .98, w, bev=.03, skip='Y')


def vault(m, x0, x1, z0, z1, y, rise, n=12, seg=2.0, kind='round'):
    """Barrel vault spanning x, running along z, seen from below."""
    w = (x1 - x0) / 2; cx = (x0 + x1) / 2; A = arch_pts(w, 0, kind, n); top = max(p[1] for p in A)
    nz = max(1, round((z1 - z0) / seg))
    G = [[(cx + px, y + py / top * rise, z0 + (z1 - z0) * j / nz) for px, py in A] for j in range(nz + 1)]
    m.grid(G, sharp=50)
    return [(cx + px, y + py / top * rise) for px, py in A]


def gable(m, x, y, z, w, d, h, over=.4, t=.15, ry=0, end=None, roof=None, sag=0.0, curve=0.0):
    """Pitched roof with the ridge along local z. (x,y,z) is the centre at eave height."""
    with m.at(x, y, z, ry):
        if end:
            m.use(*end)
            for s in (-1, 1): m.extrude([(-w / 2, 0), (w / 2, 0), (0, h)], .3, z=s * (d / 2 - .15))
        if roof: m.use(*roof)
        half = w / 2 + over; drop = h * over / (w / 2); L = d + 2 * over
        slope = hypot(half, h + drop); sc = MATS[m.mat].get('scale', 2)
        for s in (-1, 1):
            nr, nc = (4 if curve or sag else 1), (6 if sag else 1)
            def pt(u, v, off=0):
                yy = h - (h + drop) * u - curve * sin(pi * u) * h * .3 - sag * sin(pi * v)
                return (s * half * u, yy + off, -L / 2 + L * v)
            G = [[pt(1 - i / nr, j / nc) for j in range(nc + 1)] for i in range(nr + 1)]
            UV = [[(L * j / nc / sc, slope * i / nr / sc) for j in range(nc + 1)] for i in range(nr + 1)]
            m.grid(G, UV, flip=s > 0, smooth=bool(curve or sag))
            G2 = [[pt(1 - i / nr, j / nc, -t) for j in range(nc + 1)] for i in range(nr + 1)]
            m.grid(G2, UV, flip=s < 0, smooth=False)
            m.box(s * half, -drop - t, 0, .06, t, L, bev=0)
            for e in (0, 1):
                for i in range(nr): m.beam(pt(i / nr, e, -t / 2), pt((i + 1) / nr, e, -t / 2), .08, t * 1.2, bev=0)
        m.beam((0, h + .02, -L / 2), (0, h + .02, L / 2), .25, .16, bev=.03)


def spire(m, x, y, z, r, h, n=12, flare=1.25, finial=True):
    m.lathe([(r * .9, -.1), (r * flare, 0), (r * .95, h * .12), (r * .6, h * .4), (r * .28, h * .72), (0, h)], x, y, z, n, sharp=60)
    if finial:
        old = m.mat, m.tint; m.use('gold'); m.rod((x, y + h * .95, z), (x, y + h + r * .8, z), max(.03, r * .04), 5); m.ball(x, y + h + r * .2, z, r * .12, 8); m.mat, m.tint = old


def tower(m, x, y, z, r, h, wallm=('blocks', None), roofm=('slate', None), rh=None, n=16, wins=4, lit=False):
    m.use(*wallm); m.lathe([(r * 1.08, 0), (r, 1), (r, h - .8), (r * 1.15, h - .3), (r * 1.15, h)], x, y, z, n)
    m.lathe([(r * 1.06, h * .5), (r * 1.06, h * .5 + .3), (r, h * .5 + .4)], x, y, z, n)
    for i in range(wins):
        a = 360 * i / wins + 20
        for k in (.62, .3) if h > 14 else (.6,):
            with m.at(x, y + h * k, z, a): m.decal('win', 0, 0, r + .03, r * .45, r * 1.0, mat='decolit' if lit else 'deco', tint=None if lit else (.25, .28, .35))
    m.use(*roofm); spire(m, x, y + h, z, r * 1.1, rh or r * 3, n)


def door_leaf(m, w, h, t=.08, kind='flat', mat=('wood', '#5a3a24'), trim=('gold', None), style='panel', side=1, full=None):
    """Door leaf hinged at the origin, extending toward +x (side=1) or -x. `full` = width of the whole arched pair."""
    with m.at(sc=(side, 1, 1)):
        if kind == 'flat': P = [(0, 0), (w, 0), (w, h), (0, h)]; spring = h
        else:
            W = full or w; O = hole(W / 2, 0, W, h, kind, 16); spring = min(p[1] for p in O if p[1] > .01)
            P = [(px, py) for px, py in O if px <= w + 1e-4]
            if full: P = [(0, 0), (w, 0)] + [p for p in P if p[1] > .01]
        m.use(*mat); m.extrude(P, t, bev=.012)
        for f in (1, -1):
            with m.at(w / 2, 0, 0, 0 if f > 0 else 180):
                hx = (w / 2 - .14) * f
                if style == 'panel':
                    m.use(*mat); k = 2 if w > 1.3 else 1; pw = (w - .2) / k
                    for i in range(k):
                        cx = -w / 2 + .1 + pw * (i + .5)
                        panel(m, cx, .2, pw - .1, spring * .32, .025, .05, t / 2); panel(m, cx, .3 + spring * .32, pw - .1, spring * .68 - .45, .025, .05, t / 2)
                    m.use(*trim); m.ball(hx, 1.1, t / 2 + .06, .045, 8); m.box(hx, .98, t / 2 + .01, .07, .26, .02, bev=0)
                else:  # planks and iron straps
                    n = max(3, round(w / .22))
                    for i in range(n):
                        px = -w / 2 + w * (i + .5) / n; lx = px * f + w / 2
                        top = h if kind == 'flat' else min([py for qx, py in P if abs(qx - lx) < W / 14 and py > .1] or [spring])
                        m.box(px, .02, t / 2, w / n - .015, top - .06, .02, bev=.006)
                    m.use('metal', '#3a3836')
                    for yy in (.45, spring - .5): m.box(-w * .1 * f, yy, t / 2 + .02, w * .8, .09, .02, bev=0)
                    m.torus(hx, 1.05, t / 2 + .04, .08, .015, 10, 4, rx=90)


def doors(B, name, w, h, double=True, swing=100, **k):
    """Build prop_<name> with swinging leaves. Positive swing opens toward -Z (away from the facing side)."""
    root = B.prop(name, ao=0, swing=swing)
    if double:
        door_leaf(B.sub(root, 'l', (-w / 2, 0, 0), swing=swing), w / 2, h, side=1, full=w, **k)
        door_leaf(B.sub(root, 'r', (w / 2, 0, 0), swing=swing), w / 2, h, side=-1, full=w, **k)
    else: door_leaf(B.sub(root, 'l', (-w / 2, 0, 0), swing=swing), w, h, side=1, **k)
    return root


def curtains(m, x, y, w, h, mat=('velvet', '#8a1c24'), tie=('gold', None), z=.18, valance=True, cw=None):
    """Pair of tied-back drapes around an opening of width w whose top is at y+h."""
    cw = cw or max(.6, w * .35); m.use(*mat)
    for s in (-1, 1): m.drape(x + s * (w / 2 + cw * .15), y + h + .3, z, cw, h + .3, folds=max(3, int(cw * 4)), depth=.07, tie=(.62, .4, s), rows=6, two=False)
    if valance: swag(m, x, y + h + .45, w + cw * 1.4, .5 + w * .08, z + .1, max(1, round(w / 1.6)))
    if tie:
        m.use(*tie)
        for s in (-1, 1): m.torus(x + s * (w / 2 + cw * .15 + cw * .3), y + h + .3 - (h + .3) * .62, z, cw * .24, .03, 10, 4)
        m.rod((x - w / 2 - cw, y + h + .45, z), (x + w / 2 + cw, y + h + .45, z), .03, 6)


def swag(m, x, y, w, drop, z=.2, n=3):
    """Scalloped valance."""
    K = n * 6; G, Cc = [], []
    for i in range(4):
        t = 1 - i / 3; row, rc = [], []
        for j in range(K + 1):
            u = j / K; f = (u * n) % 1 if j < K else 1; s = sin(pi * f)
            row.append((x - w / 2 + w * u, y - t * drop * (.35 + .65 * s), z + .06 * sin(t * 9) * s + .05 * s)); k = .75 + .25 * sin(t * 9); rc.append((k, k, k))
        G.append(row); Cc.append(rc)
    m.grid(G, C=Cc, sharp=120)
    if not MATS[m.mat].get('p', {}).get('double'): m.grid(G, C=Cc, sharp=120, flip=True)


def picture(m, name, x, y, w, h=None, fr=('gold', None), fw=.08, z=0):
    uv = DECO.get(name) or DECO2[name]; h = h or w * (uv[3] - uv[1]) / (uv[2] - uv[0])
    m.decal(name, x, y, z + .03, w, h, tint=.85)
    m.use(*fr); frame(m, [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)], fw, .07, z, steps=2)


def rug(m, name, x, z, w, d=None, y=0, ry=0, tint=.8):
    uv = DECO.get(name) or DECO2[name]; d = d or w * (uv[3] - uv[1]) / (uv[2] - uv[0])
    old = m.flags; m.flags = NO_AO | NO_OCC
    with m.at(x, y + .015, z, ry): m.decal(name, 0, 0, 0, w, d, rx=-90, tint=tint)
    m.flags = old


def hanging(m, name, x, y, w, h=None, z=.08, rod=('gold', None)):
    """Banner hanging from y."""
    uv = DECO.get(name) or DECO2[name]; h = h or w * (uv[3] - uv[1]) / (uv[2] - uv[0])
    m.decal(name, x, y - h / 2, z, w, h, two=True)
    if rod: m.use(*rod); m.rod((x - w / 2 - .1, y, z), (x + w / 2 + .1, y, z), .025, 6)


def quoins(m, x, y, z, h, s=.5, ry=0):
    with m.at(x, y, z, ry):
        for i in range(int(h / (s * .7))):
            a, b = (s * 1.3, s * .8) if i % 2 else (s * .8, s * 1.3)
            m.box(-a / 2 + .04, i * s * .7, -b / 2 + .04, a, s * .66, b, bev=.02)


def planks_floor(m, x0, z0, x1, z1, y, t=.2): m.span(x0, y - t, z0, x1, y, z1, bev=.01, seg=3)
