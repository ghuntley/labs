"""Richer street dressing on top of arch.py: leafy trees, recessed storefronts, varied frontages and scaffolding."""
from arch import *

SHOP_IN = {'deli': 0, 'noodle': 0, 'pharmacy': 1, 'fresh': 1, 'cafe': 2, 'books': 3, 'shoes': 4, 'flowers': 4, 'liquor': 5, 'bank': 6, 'pawn': 7, 'hardware': 7, 'laundry': 6}


def street_mats(k):
    k.tex('leaves', 'leaves', alpha='test', cut=0.45, rough=0.85, clamp=1)
    k.tex('shops', 'shops', emit_k=0.35, rough=0.15, clamp=1)
    k.col('bark', '#4e4338', 'matte'); k.col('soil', '#2e261e', 'matte')


def cell(i, cols, rows, e=0.004):
    x, y = i % cols, i // cols
    return (x / cols + e, 1 - (y + 1) / rows + e, (x + 1) / cols - e, 1 - y / rows - e)


def card(k, mat, c, n, up, s, uv, centre, radii, shade=1.0, tint=(1, 1, 1)):
    """Two-sided leaf card whose normals follow the crown, so the canopy shades as one mass."""
    n = norm(n); r = norm(np.cross(up, n)); u = np.cross(n, r); c = np.asarray(c, float)
    V = np.array([c - r * s - u * s, c + r * s - u * s, c + r * s + u * s, c - r * s + u * s])
    N = norm((V - centre) / radii + (0, .35, 0))
    u0, v0, u1, v1 = uv; UV = np.array([(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    depth = np.clip(np.linalg.norm((V - centre) / radii, axis=1), 0, 1.2); hgt = np.clip((V[:, 1] - centre[1]) / radii[1] * .5 + .5, 0, 1)
    C = (shade * (.45 + .4 * depth + .3 * hgt))[:, None] * np.array(tint)[None]
    g = Geo(np.vstack([V, V]), np.vstack([N, N]), np.vstack([UV, UV]), [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6]])
    k.add(mat, g, world_uv=False, tint=np.minimum(np.vstack([C, C]), 1))


def tree(k, seed, h=6.5, spread=2.3, cards=70, lod=0):
    """Street tree at the origin: flared trunk, forking limbs and clustered leaf cards."""
    R = random.Random(seed); rr = R.uniform
    fork = h * .42; lean = np.array([rr(-.15, .15), 0, rr(-.15, .15)])
    trunk = spline([(0, -.05, 0), (.03, fork * .4, 0), lean * .6 + (0, fork * .8, 0), lean + (0, fork + .3, 0)], 6 if not lod else 3)
    k.tube('bark', trunk, np.linspace(.2, .12, len(trunk)) * np.r_[1.35, np.ones(len(trunk) - 1)], n=8 if not lod else 5, caps=False)
    top = trunk[-1]; centre = np.array([lean[0], h * .72, lean[2]]); radii = np.array([spread, h * .3, spread])
    tips = []
    nb = 5 if not lod else 3
    for i in range(nb):
        a = i / nb * TAU + rr(-.4, .4); d = np.array([math.cos(a), 0, math.sin(a)])
        s0 = top - (0, rr(0, .5), 0); mid = s0 + d * spread * .35 + (0, h * .14, 0); end = centre + d * spread * rr(.5, .75) + (0, rr(-.2, .9), 0)
        if i == 0: end = centre + d * .3 + (0, h * .2, 0); mid = (s0 + end) / 2 + d * .2
        limb = spline([s0, mid, end], 5 if not lod else 2); k.tube('bark', limb, np.linspace(.1, .03, len(limb)), n=5 if not lod else 3, caps=False)
        tips.append(end)
        if lod: continue
        for j in range(2):
            b = a + (j - .5) * 1.3; e2 = centre + np.array([math.cos(b) * spread * .85, rr(-.8, .6), math.sin(b) * spread * .85])
            k.tube('bark', [mid, (mid + e2) / 2 + (0, .2, 0), e2], [.05, .035, .015], n=4, caps=False); tips.append(e2)
    tint = np.array([rr(.9, 1.05), 1, rr(.85, 1.0)])
    n = cards if not lod else 16
    for i in range(n):
        t = tips[i % len(tips)]
        o = np.array([rr(-1, 1), rr(-.8, 1), rr(-1, 1)]) * (spread * (.45 if not lod else .6))
        p = t + o; q = (p - centre) / radii; l = np.linalg.norm(q)
        if l > 1: p = centre + q / l * radii
        out = norm((p - centre) / radii + 1e-3); nrm = norm(out + np.array([rr(-.9, .9), rr(-.5, .9), rr(-.9, .9)]))
        s = rr(.75, 1.1) * spread / 2.3 * (1 if not lod else 1.7)
        card(k, 'leaves', p, nrm, norm(np.array([rr(-1, 1), 1, rr(-1, 1)])), s, cell(R.randrange(4) if l > .7 else R.randrange(3), 2, 2), centre, radii, rr(.85, 1.1), tint)


def pit(k, mat='dstone', w=1.5, h=.4):
    """Stone planter for a tree."""
    t = .14; e = w / 2
    for s in (-1, 1):
        k.span(mat, -e, 0, s * e - (t if s > 0 else 0), e, h, s * e + (t if s < 0 else 0), skip='y')
        k.span(mat, s * e - (t if s > 0 else 0), 0, -e + t, s * e + (t if s < 0 else 0), h, e - t, skip='yzZ')
    k.floor('soil', -e + t, -e + t, e - t, e - t, h - .08)


def shop_pane(k, i, u, y, w, h, z):
    k.add('shops', g_quad(w, h, cell(i, 4, 2)), T(u, y, z), world_uv=False)


TRIMS = ['#2c3e34', '#5a2a24', '#26303e', '#4a4034', '#222426', '#6a5a3a', '#3e4a4a']
AWNS = ['#4e7a58', '#9a4a40', '#46607e', '#a88a50', '#6a4a5a', '#3e6a6a']


def storefront(k, a, b, y, name, rn, depth=.35, awn=None, detail=1):
    """One shop on a face frame between u=a and u=b. The glazing sits at z=0 and the surround projects forward."""
    w = b - a; c = (a + b) / 2; trim = k.c(rn.choice(TRIMS), 'satin'); trim2 = k.c(rn.choice(['#8a7a58', '#b0a890', '#2a2a2a']), 'satin')
    H = 3.1; top = 4.3; D = depth
    # pilasters and fascia
    for x in (a, b - .3):
        k.span(trim, x, y, 0, x + .3, y + top, D, skip='zy')
        if detail: k.span(trim2, x - .03, y + H - .1, 0, x + .33, y + H + .05, D + .05, skip='z'); k.span('dgrey', x - .02, y, 0, x + .32, y + .35, D + .03, skip='zy')
    k.span(trim, a, y + H + .05, 0, b, y + top, D + .08, skip='z')
    k.span(trim2, a - .05, y + top, 0, b + .05, y + top + .14, D + .2, skip='z')
    sw = min(w - .8, 4.6); k.sgn(name, (c, y + (H + .05 + top) / 2, D + .08), sw, min(.8, sw / 5.12))
    i0, i1 = a + .3, b - .3; iw = i1 - i0
    kind = SHOP_IN.get(name, rn.randrange(8))
    # recessed door at one end or in the middle
    dw = 1.2; mode = rn.choice(['l', 'r', 'm']) if iw > 5 else rn.choice(['l', 'r'])
    d0 = {'l': i0 + .1, 'r': i1 - dw - .1, 'm': c - dw / 2}[mode]; d1 = d0 + dw
    k.span('void', d0, y, 0, d1, y + H, .01, skip='zyYxX')
    k.sgn('door3', ((d0 + d1) / 2, y + 1.15, .02), dw - .2, 2.3)
    k.span(trim, d0, y + 2.3, 0, d1, y + 2.42, .12, skip='z'); k.sgn('win1', ((d0 + d1) / 2, y + 2.75, .02), dw - .2, .6)
    for x in (d0, d1 - .1): k.span(trim, x, y, 0, x + .1, y + H, .14, skip='zyY')
    if detail: k.span('brass', d1 - .3, y + .9, .03, d1 - .27, y + 1.3, .08)
    for p0, p1 in ((i0, d0), (d1, i1)):
        pw = p1 - p0
        if pw < .5:
            if pw > .01: k.span(trim, p0, y, 0, p1, y + H, .14, skip='zyY')
            continue
        n = max(1, round(pw / 2.6)); s = pw / n
        k.span(trim, p0, y, 0, p1, y + .55, .2, skip='zy')
        k.span(trim2, p0, y + .55, 0, p1, y + .6, .24, skip='z')
        for j in range(n):
            q0 = p0 + j * s
            shop_pane(k, kind, q0 + s / 2, y + 1.6, s, 2.0, .03)
            k.span(trim, q0 - .04 if j else q0, y + .6, 0, q0 + (.04 if j else .08), y + H, .12, skip='zyY')
            if detail:
                k.span(trim2, q0 + .2, y + .12, .2, q0 + s - .2, y + .43, .215, skip='z')
                if rn.random() < .35: k.sgn(rn.choice(['lease', f'poster{rn.randrange(8)}', 'notice']), (q0 + s * rn.uniform(.25, .75), y + 1.1, .04), .4)
        k.span(trim, p1 - .08, y + .6, 0, p1, y + H, .12, skip='zyY')
        k.span(trim, p0, y + 2.6, 0, p1, y + 2.68, .12, skip='zxX')
        k.sgn('win3' if rn.random() < .5 else 'win0', ((p0 + p1) / 2, y + 2.9, .03), pw, .45)
        if detail:
            for j in range(1, int(pw / .6)): k.span(trim, p0 + j * .6, y + 2.68, 0, p0 + j * .6 + .03, y + H, .08, skip='zyY')
    k.span(trim, i0, y + H, 0, i1, y + H + .05, .14, skip='z')
    if awn if awn is not None else rn.random() < .55:
        t = rn.choice(AWNS); aw = iw - .1; out = 1.5; y0, y1 = y + H + .05, y + 2.55
        L = math.hypot(out, y0 - y1); ang = math.atan2(y0 - y1, out)
        k.add('awning', g_quad(aw, L), T(c, (y0 + y1) / 2, D + out / 2) @ R(0, -PI / 2 + ang), tint=t)
        k.add('awning', g_quad(aw, .28), T(c, y1 - .14, D + out), tint=t)
        for s in (-1, 1):
            x = c + s * aw / 2; V = np.array([(x, y0, D), (x, y1, D + out), (x, y1, D)])
            k.add('awning', flat(V, [[0, 1, 2]]), tint=t)
            if detail: k.beam('iron', (x - s * .05, y + 2.3, D * .5), (x - s * .05, y1, D + out), .025)
    return (d0 + d1) / 2


def frontage(k, L, y, rn, names=None, margin=.5, width=(5.5, 8.5), **kw):
    """Fill a face frame with storefronts of uneven width. Returns door positions."""
    names = list(names or Arch.SHOPS); rn.shuffle(names); doors = []; u = margin; i = 0
    while L - margin - u > 4:
        w = rn.uniform(*width)
        if L - margin - u - w < 4.5: w = L - margin - u
        if w > 11: w /= 2
        doors.append(storefront(k, u, u + w - .3, y, names[i % len(names)], rn, **kw)); u += w; i += 1
    return doors


def scaffold(k, L, y0, y1, rn, out=1.4, bay=2.4, lift=2.0, gaps=()):
    """Tube scaffold wrapped in netting on a face frame. gaps: [(u0,u1,v0,v1)] left open."""
    nb = max(1, round(L / bay)); nl = max(1, round((y1 - y0) / lift)); bw, lh = L / nb, (y1 - y0) / nl
    open_ = lambda u, v: any(g[0] < u < g[1] and g[2] < v < g[3] for g in gaps)
    for i in range(nb + 1):
        u = i * bw; k.cyl('galv', (u, y0, out), (u, y1 + .8, out), .035, n=4, caps=False); k.cyl('galv', (u, y0, .3), (u, y1, .3), .035, n=4, caps=False)
    for j in range(nl + 1):
        v = y0 + j * lh; k.cyl('galv', (0, v, out), (L, v, out), .03, n=4, caps=False)
        if j < nl: k.span('timberc', 0, v - .05, .25, L, v, out, skip='')
    for i in range(0, nb, 3):
        for j in range(0, nl - 1, 2): k.cyl('galv', (i * bw, y0 + j * lh, out - .05), ((i + 1) * bw, y0 + (j + 2) * lh, out - .05), .025, n=3, caps=False)
    # netting in drops of uneven length and tone
    i = 0
    while i < nb:
        n = min(nb - i, rn.choice([2, 2, 3, 4])); tone = rn.uniform(.82, 1.0); hue = np.array([rn.uniform(.9, 1.05), 1, rn.uniform(.92, 1.05)]) * tone
        lo = rn.choice([0, 0, 0, 1]); hi = nl - rn.choice([0, 0, 1])
        j = lo
        while j < hi:
            if open_((i + n / 2) * bw, y0 + (j + .5) * lh): j += 1; continue
            e = j
            while e < hi and not open_((i + n / 2) * bw, y0 + (e + .5) * lh): e += 1
            rows, cols = (e - j) * 2 + 1, n * 4 + 1; P = np.zeros((rows, cols, 3)); UV = np.zeros((rows, cols, 2)); ph = rn.uniform(0, 6)
            for r in range(rows):
                for q in range(cols):
                    s, t = q / (cols - 1), r / (rows - 1); u = (i + s * n) * bw; v = y0 + (j + t * (e - j)) * lh
                    P[r, q] = (u, v, out + .1 + .25 * math.sin(s * math.pi) * (.5 + .5 * math.sin(v * .7 + ph)) + .06 * math.sin(u * 2.1 + v * .8 + ph))
                    UV[r, q] = (u / 7 + ph, v / (lh * 2))
            k.add('net', grid(P, uv=UV), world_uv=False, tint=tuple(np.minimum(hue, 1)))
            j = e
        i += n


def cafe_table(k, p, col='#a89a80'):
    with k.at(*p):
        k.cyl('iron', (0, 0, 0), (0, .72, 0), .03, n=5, caps=False); k.cyl('dgrey', (0, .72, 0), (0, .75, 0), .35, n=10)
        for s in (-1, 1):
            with k.at(s * .6, 0, 0, -s * PI / 2):
                k.box('iron', (0, .45, 0), (.4, .03, .4)); k.box('iron', (0, .7, -.2), (.4, .3, .03))
                for x in (-.18, .18): k.box('iron', (x, .22, 0), (.03, .45, .36), skip='yY')
        if col:
            k.cyl('timberc', (0, .75, 0), (0, 2.4, 0), .02, n=4, caps=False)
            g = g_lathe([(1.2, 2.05), (.05, 2.45)], 8, hard=10); m = k.c(col)
            k.add(m, g); k.add(m, Geo(g.v - (0, .01, 0), -g.n, g.uv, g.f[:, ::-1]))


def aboard(k, p, yaw, sign='price0'):
    with k.at(*p, yaw):
        for s in (1, -1):
            with k.at(yaw=0 if s > 0 else PI):
                k.box('dwood', (0, .45, .12), (.55, .9, .03), pitch=-.25); k.sgn(sign, (0, .5, .125), .45, .6, pitch=-.25, off=.02)


def newsbox(k, p, yaw, col):
    with k.at(*p, yaw):
        m = k.c(col, 'satin'); k.box(m, (0, .75, 0), (.45, .6, .4), skip='y'); k.box('dgrey', (0, .22, 0), (.25, .45, .25), skip='yY')
        k.sgn('news', (0, .85, .2), .34, .25); k.box(m, (0, 1.07, 0), (.48, .04, .44), skip='y')


def meter(k, p, yaw=0):
    with k.at(*p, yaw): k.cyl('iron', (0, 0, 0), (0, 1.1, 0), .03, n=5, caps=False); k.box('dgrey', (0, 1.25, 0), (.16, .3, .14), .03)


def flower_stand(k, p, yaw, rn):
    with k.at(*p, yaw):
        for r in range(3):
            k.box('timberc', (0, .15 + r * .15, -r * .35), (1.8, .3 + r * .3, .35), skip='y')
            for i in range(5):
                x, y, z = -.7 + i * .35, .3 + r * .3, -r * .35
                k.cyl('galv', (x, y, z), (x, y + .22, z), .1, .13, n=6, caps=False)
                c = k.c(rn.choice(['#a83a3a', '#c8a040', '#b86a8a', '#d8d0c0', '#7a5a9a', '#c86a30']))
                k.ball(k.c('#4a6a34'), (x, y + .3, z), (.16, .12, .16), 6); k.ball(c, (x, y + .4, z), (.14, .08, .14), 6)
