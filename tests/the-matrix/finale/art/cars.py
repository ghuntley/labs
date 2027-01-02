"""Road vehicles for the finale streets: shaped bodies with wheel arches, pillars, shut lines and trim.
Origin on the ground at the centre, nose toward +Z. `lite` builds a cheaper version for the middle distance."""
from kit import *

PI = math.pi


def outward(g, c=(0, 0.7, 0)):
    """Turn a surface so that it faces away from point c."""
    if ((g.v - np.asarray(c)) * g.n).sum() < 0: return Geo(g.v, -g.n, g.uv, g.f[:, ::-1])
    return g


def patch(k, mat, P, c=(0, 0.7, 0), hard=None, **kw):
    return k.add(mat, outward(grid(np.asarray(P, float), hard=hard), c), **kw)


def strip(k, mat, a, b, w, n, lift=0.004):
    """Thin flat strip lying on a surface with normal n: shut lines and trim."""
    a, b, n = (np.asarray(v, float) for v in (a, b, n)); s = norm(np.cross(b - a, n)) * w / 2; o = n * lift
    V = np.array([a - s + o, a + s + o, b + s + o, b - s + o]); f = np.array([[0, 1, 2], [0, 2, 3]])
    if np.cross(V[1] - V[0], V[2] - V[0]) @ n < 0: f = f[:, ::-1]
    k.add(mat, Geo(V, np.tile(n, (4, 1)), np.zeros((4, 2)), f))


def plate(k, mat, pts, c=(0, 0.7, 0)):
    """Flat polygon (fan) facing away from c."""
    V = np.asarray(pts, float); f = [[0, i, i + 1] for i in range(1, len(V) - 1)]
    k.add(mat, outward(flat(V, f), c))


def wheel(k, x, z, s, r=0.33, w=0.22, lite=False, flat_=False):
    """Tyre with rounded shoulders and a dished rim, outer face toward s."""
    n = 8 if lite else 12; y = r * (0.86 if flat_ else 1)
    with k.at(m=T(x, y, z) @ align((s, 0, 0))):
        if lite:
            k.lathe('black', [(r, -w), (r, 0), (r * .6, 0)], n=n, hard=50); k.lathe('steel', [(r * .6, 0), (0, -.03)], n=n); return
        k.lathe('black', [(r, -w), (r, -w * .2), (r * .9, 0), (r * .62, 0)], n=n, hard=60)
        k.lathe('steel', [(r * .62, 0), (r * .54, -.035), (0, -.01)], n=n, hard=30)
        for i in range(5):
            a = i * TAU / 5; ca, sa = math.cos(a), math.sin(a)
            strip(k, 'black', (ca * r * .24, -.012, sa * r * .24), (ca * r * .5, -.03, sa * r * .5), r * .16, (0, 1, 0), 0.006)


def body(k, mat, zs, top, half, bot, axles, arch=0.4, wy=0.33, lite=False, crown=0.03):
    """Lofted shell. top, half, bot are functions of z; the sill rises over each axle."""
    st = list(zs)
    for a in axles:
        for t in ((0, .25, .5, .75, 1) if lite else (0, .12, .3, .5, .7, .88, 1)): st.append(a - arch * math.cos(t * PI))
        st += [a - arch - .03, a + arch + .03]
    st = sorted(set(round(z, 3) for z in st)); rings = []
    for z in st:
        yt, w, yb = top(z), half(z), bot(z); ya = yb
        for a in axles:
            d = abs(z - a)
            if d < arch + 1e-3: ya = max(ya, wy + math.sqrt(max(0, arch * arch - d * d)) * .95)
        ya = min(ya, yt - .16); ym = ya + (yt - ya) * .55
        h = [(w * .93, ya), (w, ya + .07), (w * 1.01, ym), (w * .97, yt - .07), (w * .86, yt), (0, yt + crown)]
        if lite: h = [h[0], h[2], h[3], h[4], h[5]]
        ring = [(x, y, z) for x, y in h] + [(-x, y, z) for x, y in h[-2::-1]]
        rings.append(ring)
    # round the nose and tail off into a shallow dome
    def cap(r, sg):
        r = np.array(r); c = np.array([0, (r[:, 1].min() + r[:, 1].max()) / 2, r[0, 2]]); out = []
        for s, d in (((.55, .035),) if lite else ((.9, .025), (.6, .045))): out.append(c + (r - c) * s + (0, 0, sg * d))
        return out
    rings = cap(rings[0], -1)[::-1] + rings + cap(rings[-1], 1)
    G = np.array(rings)
    k.add(mat, outward(grid(G, hard=55), (0, 0.55, 0)))
    for r in (G[0], G[-1]): plate(k, mat, r, (0, .6, 0))
    # dark underbody and wheel wells
    z0, z1 = st[0], st[-1]; wi = half(0) * .68
    k.span('black', -wi, bot(0) - .02, z0 + .15, wi, bot(0) + .5, z1 - .15, -1, skip='Y')
    return G


def lerp(pts):
    P = np.array(pts, float); return lambda z: float(np.interp(z, P[:, 0], P[:, 1]))


def sedan(k, col, kind='sedan', wreck=False, lite=False):
    bodyc = k.c(col, 'dull' if wreck else 'gloss'); gl = 'void' if wreck else k.c('#141c1e', 'gloss')
    trim = 'dgrey' if wreck else 'black'
    top = lerp([(-2.3, .86), (-2.15, .95), (-1.5, .97), (1.0, .93), (1.9, .85), (2.2, .78), (2.3, .68)])
    half = lerp([(-2.3, .74), (-2.24, .82), (-2.12, .87), (-1.9, .9), (1.9, .9), (2.12, .87), (2.24, .81), (2.3, .72)])
    bot = lerp([(-2.3, .36), (-2.0, .27), (2.0, .27), (2.3, .33)])
    zs = [-2.3, -2.2, -1.9, 0, 1.9, 2.2, 2.3] if lite else [-2.3, -2.24, -2.12, -1.9, -.9, 0, .9, 1.9, 2.12, 2.24, 2.3]
    body(k, bodyc, zs, top, half, bot, (-1.4, 1.4), lite=lite)
    # cabin
    zr0, zr1, zf1, zf0 = -1.6, -.95, .3, 1.05; yb, yr = .93, 1.38; wb, wr = .8, .62
    C = (0, .9, -.3)
    xs = np.linspace(-1, 1, 3 if lite else 5)
    for z0, z1, bow in ((zf0, zf1, .06), (zr0, zr1, -.05)):
        patch(k, gl, [[(x * w, y + .04 * (1 - x * x) * t, z + bow * (1 - x * x)) for x in xs] for w, y, z, t in ((wb, yb, z0, 0), (wr, yr, z1, 1))], C)
    for s in (-1, 1):
        plate(k, gl, [(s * wb, yb, zr0), (s * wb, yb, zf0), (s * wr, yr, zf1), (s * wr, yr, zr1)], C)
        o = s * .012
        # A and C pillars and the B post
        plate(k, bodyc, [(s * wb + o, yb, zr0 - .04), (s * wb + o, yb, zr0 + .32), (s * wr + o, yr, zr1 + .14), (s * wr + o, yr, zr1 - .02)], C)
        k.beam(bodyc, (s * wb, yb, zf0), (s * wr, yr, zf1), .06, .05, -1)
        k.beam(trim, (s * wb, yb, -.28), (s * wr, yr, -.3), .04, .1, -1, up=(0, 0, 1))
        k.beam(bodyc, (s * wr, yr, zr1), (s * wr, yr, zf1), .05, .05, -1)
    patch(k, bodyc, [[(x * (wr + .02), yr + .045 * (1 - x * x), z + b * (1 - x * x)) for x in xs] for z, b in ((zr1 - .02, -.05), ((zr1 + zf1) / 2, 0), (zf1 + .02, .06))], C)
    lamp = k.c('#d8d8c8', 'gloss') if not wreck else 'dgrey'
    for s in (-1, 1):
        # lamps wrap a little round the corners
        k.box(lamp, (s * .5, .62, 2.29), (.32, .1, .08), -1, yaw=s * .16)
        k.box('red', (s * .52, .74, -2.3), (.36, .12, .08), -1, yaw=-s * .14)
        if lite: continue
        k.box(bodyc, (s * .97, 1.02, .82), (.16, .1, .09), .02); k.beam('black', (s * .84, .95, .86), (s * .93, 1.0, .83), .03, bev=-1)
        x = s * .912; n = (s, 0, 0)
        for z in (.92, -.28, -1.0): strip(k, 'black', (x, .36 if z > -.9 else .62, z), (s * .885, .88, z), .014, n)
        strip(k, trim, (x, .56, -.98), (x, .56, .98), .05, n)
        strip(k, 'black', (s * .86, .3, -1.0), (s * .86, .3, 1.0), .06, n)
        for z in (-.12, -.86): k.box('steel' if not wreck else 'dgrey', (x, .8, z), (.02, .025, .13), -1, skip='x' if s > 0 else 'X')
    if not lite:
        k.box('black', (0, .6, 2.33), (.56, .13, .06), -1, skip='z')
        for y in (.57, .63): k.box('steel', (0, y, 2.362), (.52, .015, .01), -1, skip='z')
        k.box('paperw', (0, .42, 2.385), (.3, .13, .01), -1, skip='z'); k.box('paperw', (0, .68, -2.352), (.3, .14, .01), -1, skip='Z')
        for s in (-1, 1):
            strip(k, 'black', (s * .7, top(1.12) + .008, 1.12), (s * .64, top(2.1) + .008, 2.1), .012, (0, 1, 0))
            strip(k, 'black', (s * .68, top(-1.66) + .01, -1.66), (s * .66, top(-2.15) + .01, -2.15), .012, (0, 1, 0))
        k.cyl('steel', (.5, .27, -2.1), (.5, .27, -2.36), .03, n=6)
    # bumpers wrap round the corners and end inside the wings
    path = [(-.84, 1.95), (-.895, 2.04), (-.885, 2.14), (-.85, 2.23), (-.78, 2.3), (-.66, 2.345), (-.45, 2.365), (0, 2.375)]
    if lite: path = [path[0], path[3], path[5], path[7]]
    path = np.array(path + [(-x, z) for x, z in path[-2::-1]])
    for sg in (1, -1):
        P = [[(x * (1 - d), y, sg * (z - d)) for x, z in path] for y, d in (((.3, .04), (.35, .005), (.42, 0), (.48, .01), (.53, .06)) if not lite else ((.3, .03), (.4, 0), (.52, .05)))]
        patch(k, bodyc if not wreck else 'dgrey', P, (0, .42, sg * 1.5))
    if kind == 'taxi':
        k.box('yellow', (0, 1.52, -.2), (.6, .2, .25), .02); k.sgn('taxi', (0, 1.52, -.07), .5, .18, mat='lit')
        if not lite: k.sgn('taxi', (0, 1.52, -.33), .5, .18, PI, mat='lit')
    for z in (-1.4, 1.4):
        for s in (-1, 1): wheel(k, s * .88, z, s, lite=lite, flat_=wreck and z > 0 and s > 0)
    if wreck and not lite:
        k.dec('scorch', (0, top(1.6) + .04, 1.6), 1.4, 1.0, pitch=-PI / 2 + .08)
        for s in (-1, 1): k.dec('stain1', (s * .915, .6, 0), 1.6, .55, s * PI / 2)


def van(k, col, lite=False):
    bodyc = k.c(col, 'gloss'); gl = k.c('#141c1e', 'gloss')
    top = lerp([(-2.5, 1.98), (-2.42, 2.08), (1.2, 2.08), (1.35, 2.0), (1.95, 1.3), (2.4, 1.12), (2.5, .98)])
    half = lerp([(-2.5, .9), (-2.4, .97), (1.9, .97), (2.4, .92), (2.5, .82)])
    bot = lerp([(-2.5, .36), (-2.2, .3), (2.2, .3), (2.5, .36)])
    body(k, bodyc, [-2.5, -2.42, -2.2, 0, 1.2, 1.35, 1.95, 2.2, 2.4, 2.5], top, half, bot, (-1.5, 1.6), .42, .35, lite, .05)
    plate(k, gl, [(-.8, 1.36, 1.93), (.8, 1.36, 1.93), (.76, 1.98, 1.4), (-.76, 1.98, 1.4)], (0, 1, 0))
    for s in (-1, 1):
        x = s * .985; n = (s, 0, 0)
        plate(k, gl, [(x, 1.35, .75), (x, 1.35, 1.8), (x * .99, 1.9, 1.35), (x * .99, 1.9, .75)])
        k.box(k.c('#d8d8c8', 'gloss'), (s * .6, .86, 2.52), (.34, .16, .06), -1); k.box('red', (s * .8, 1.1, -2.51), (.12, .4, .06), -1)
        plate(k, gl, [(s * .12, 1.4, -2.55), (s * .72, 1.4, -2.535), (s * .7, 1.85, -2.535), (s * .12, 1.85, -2.55)], (0, 1, 0))
        if lite: continue
        for z in (.7, 1.15, -.6): strip(k, 'black', (x, .45, z), (x, 1.3 if z > 1 else 1.9, z), .016, n, .002)
        strip(k, 'black', (x, 1.2, -2.3), (x, 1.2, -.6), .03, n, .002); strip(k, 'black', (x, .62, -1.05), (x, .62, 1.15), .08, n, .002)
        k.box('black', (s * 1.06, 1.45, 1.7), (.08, .22, .1), .015); k.box('steel', (x, 1.15, .82), (.03, .03, .14), -1)
    strip(k, 'black', (0, .5, -2.55), (0, 1.95, -2.55), .02, (0, 0, -1))
    k.box('black', (0, .84, 2.53), (.7, .18, .06), -1, skip='z')
    for sg in (1, -1): k.box('dgrey', (0, .45, sg * 2.5), (1.8, .2, .16), -1 if lite else .04)
    if not lite:
        for z in (-2, -1.2, -.4, .4): k.box(bodyc, (0, 2.12, z), (1.5, .03, .08), -1, skip='y')
    for z in (-1.5, 1.6):
        for s in (-1, 1): wheel(k, s * .95, z, s, .35, lite=lite)


def bus(k, col, lite=False):
    bodyc = k.c(col, 'gloss'); gl = k.c('#10181a', 'gloss')
    k.ext(bodyc, [(-1.25, .4), (1.25, .4), (1.25, 2.85), (1.1, 3.08), (.8, 3.14), (-.8, 3.14), (-1.1, 3.08), (-1.25, 2.85)], 11, b=.1)
    k.box(gl, (0, 2.0, -.2), (2.52, 1.0, 10.0), -1, skip='yY'); k.box(gl, (0, 1.85, 5.5), (2.2, 1.4, .04), -1, skip='z')
    k.box('white', (0, 1.2, 0), (2.53, .22, 10.8), -1, skip='yY')
    for i in range(8): k.box(bodyc, (0, 2.0, -4.5 + i * 1.3), (2.54, 1.02, .1), -1, skip='yY')
    k.sgn('bus', (0, 2.8, 5.51), 1.8, .32, mat='lit')
    k.box('dgrey', (0, 3.24, -2.5), (1.6, .24, 3.0), .06, skip='y'); k.box(bodyc, (0, 3.2, 2.5), (1.2, .14, 1.4), .04, skip='y')
    for sg in (1, -1): k.box('dgrey', (0, .52, sg * 5.52), (2.5, .28, .18), .05)
    for s in (-1, 1):
        k.box(k.c('#d8d8c8', 'gloss'), (s * .85, .9, 5.51), (.4, .18, .04), -1, skip='z'); k.box('red', (s * 1.0, 1.1, -5.51), (.2, .4, .04), -1, skip='Z')
        k.beam('black', (s * 1.2, 2.5, 5.3), (s * 1.45, 2.4, 5.7), .03, bev=-1); k.box('black', (s * 1.45, 2.2, 5.7), (.06, .4, .18), -1)
        x = s * 1.255
        for z in (-3.5, 3.5):
            plate(k, 'black', [(x + s * .012, .4, z - .62)] + [(x + s * .012, .48 + .6 * math.sin(t), z - .62 * math.cos(t)) for t in np.linspace(0, PI, 7)] + [(x + s * .012, .4, z + .62)], (0, .6, z))
            wheel(k, s * 1.28, z, s, .48, .3, lite)
        if lite: continue
        for z in (-2.2, -1.1, 0, 1.1, 2.2): strip(k, 'black', (x, .45, z), (x, 1.08, z), .02, (s, 0, 0))
        strip(k, 'black', (x, 1.08, -5.3), (x, 1.08, 5.3), .02, (s, 0, 0))
    if not lite:
        for z in (4.6, .4):   # doors on the kerb side
            k.box('black', (-1.262, 1.5, z), (.02, 2.1, 1.1), -1, skip='X')
            for d in (-.27, .27): k.box(gl, (-1.275, 1.6, z + d), (.01, 1.7, .42), -1, skip='X')
        k.sgn('vent', (0, 1.3, -5.51), 1.4, .8, PI); k.box(gl, (0, 2.3, -5.51), (1.8, .6, .02), -1, skip='Z')
