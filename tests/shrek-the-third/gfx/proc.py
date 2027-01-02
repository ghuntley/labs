"""Tileable procedural surfaces for the material library. Each returns dict(c, h, r[, m])."""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage


def rng(seed): return np.random.default_rng(seed)


def hexc(s):
    s = s.lstrip('#'); return np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def grid(n):
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    return x, y


def blur(a, s):
    if a.ndim == 3: return ndimage.gaussian_filter(a, (s, s, 0), mode='wrap')
    return ndimage.gaussian_filter(a, s, mode='wrap')


def noise(n, cells, seed, octaves=4, gain=.5, aspect=1):
    """Tileable fractal value noise in 0..1."""
    r = rng(seed); o = np.zeros((n, n), np.float32); amp = 1; tot = 0
    for i in range(octaves):
        f = int(cells * 2 ** i)
        if f > n: break
        fx, fy = max(1, int(f * aspect)), f
        g = r.random((fy, fx)).astype(np.float32)
        z = ndimage.zoom(g, (n / fy, n / fx), order=3, mode='grid-wrap')
        o += z[:n, :n] * amp; tot += amp; amp *= gain
    o /= tot
    return (o - o.min()) / max(np.ptp(o), 1e-6)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if t.ndim == 2: t = t[..., None]
    return a * (1 - t) + b * t


def voronoi(n, k, seed, jitter=.9):
    """Tileable cellular noise: (d1, d2, id) in cell units."""
    r = rng(seed); x, y = grid(n); x = x * k; y = y * k
    pts = (r.random((k, k, 2)).astype(np.float32) - .5) * jitter + .5
    ci, cj = np.floor(x).astype(int), np.floor(y).astype(int)
    d1 = np.full((n, n), 9., np.float32); d2 = d1.copy(); idx = np.zeros((n, n), int)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            i, j = ci + di, cj + dj
            p = pts[j % k, i % k]
            d = np.hypot(i + p[..., 0] - x, j + p[..., 1] - y)
            closer = d < d1
            d2 = np.where(closer, d1, np.minimum(d2, d))
            idx = np.where(closer, (j % k) * k + (i % k), idx)
            d1 = np.where(closer, d, d1)
    return d1, d2, idx


def canvas(n, ss_=2, bg=(0, 0, 0), mode='RGB'):
    im = Image.new(mode, (n * ss_, n * ss_), bg); return im, ImageDraw.Draw(im)


def arr(im, n):
    return np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255


def weave(n, k, seed=1):
    x, y = grid(n); u, v = x * k, y * k
    over = ((np.floor(u) + np.floor(v)) % 2)
    a = np.sin(np.pi * (u % 1)); b = np.sin(np.pi * (v % 1))
    return np.where(over > 0, .4 + .6 * a * (.6 + .4 * b), .4 + .6 * b * (.6 + .4 * a)) * (.85 + .15 * noise(n, 16, seed, 2))


# ---------------------------------------------------------------- ornaments
def damask(n, reps=2):
    """A mirrored ogee-and-palmette motif, 0..1."""
    x, y = grid(n)
    out = np.zeros((n, n), np.float32)
    for ox, oy in ((0, 0), (.5, .5)):
        u = ((x * reps + ox) % 1) - .5; v = ((y * reps + oy) % 1) - .5
        au = np.abs(u)
        # ogee frame
        w = .25 * np.cos(v * 2 * np.pi) * .5 + .125 + .0
        w = .24 * (np.maximum(np.cos(v * np.pi), 0) ** 1.5) * (1 + .12 * np.sin(v * 18))
        frame = 1 - ss(.006, .016, np.abs(au - w - .01))
        # central bud
        bud = np.hypot(au / .07, (v + .02) / .13)
        m = 1 - ss(.85, 1., bud)
        m *= ss(.25, .4, np.hypot(au / .05, (v + .02) / .09)) * .7 + .3
        # fanning petals
        for k in range(4):
            a = .35 + k * .42
            cx, cy = math.sin(a) * .13, -math.cos(a) * .17 + .04
            du, dv = au - cx, v - cy
            pu = du * math.cos(a) + dv * math.sin(a); pv = -du * math.sin(a) + dv * math.cos(a)
            e = np.hypot(pu / .028, pv / .075)
            m = np.maximum(m, 1 - ss(.8, 1., e))
        # scrolls below
        for s, (cx, cy, R) in enumerate(((.09, .2, .06), (.05, .33, .035), (.0, -.3, .05))):
            du, dv = au - cx, v - cy
            rr = np.hypot(du, dv); th = np.arctan2(dv, du)
            sp = (rr / R * 2.2 - th / (2 * np.pi)) % 1
            m = np.maximum(m, (1 - ss(.12, .22, np.abs(sp - .5))) * (1 - ss(R * .9, R, rr)))
        stem = (1 - ss(.008, .016, au)) * (1 - ss(.3, .4, np.abs(v)))
        out = np.maximum(out, np.maximum(np.maximum(m, stem), frame * .85))
    return out


def brocade(n=512):
    m = blur(damask(n, 2), .8); w = weave(n, 128, 3)
    x, y = grid(n)
    twill = .5 + .5 * np.sin((x + y) * n * .9)
    base = hexc('#7a1c2c') * (.8 + .3 * w[..., None]) * (.9 + .2 * noise(n, 4, 5)[..., None])
    gold = hexc('#d8a640') * (.75 + .35 * twill[..., None])
    c = mix(base, gold, m)
    return dict(c=c, h=.25 * w + .75 * blur(m, 1.5), r=mix(.62, .32, m[..., None])[..., 0] + (w - .6) * .1)


def wallpaper(n=512):
    m = blur(damask(n, 2), 1.0); x, y = grid(n)
    g = noise(n, 32, 8, 3)
    base = hexc('#4a5a8c'); mot = hexc('#8f8fb4')
    c = mix(base, mot, m * .75) * (.94 + .1 * g[..., None])
    return dict(c=c, h=.2 * g + .6 * m, r=.8 - .25 * m)


def carpet_royal(n=512, fib=None):
    x, y = grid(n)
    k = 4
    u = (x + y) * k; v = (x - y) * k
    cu, cv = (u % 1) - .5, (v % 1) - .5
    d = np.maximum(np.abs(cu), np.abs(cv))
    lat = 1 - ss(.02, .04, np.abs(d - .5) )
    lat = ss(.455, .475, d)
    rr = np.hypot(cu, cv); th = np.arctan2(cv, cu)
    rose = 1 - ss(-.01, .01, rr - (.2 + .06 * np.cos(th * 8)))
    core = 1 - ss(.06, .08, rr)
    ring = 1 - ss(.012, .025, np.abs(rr - .32))
    f = fib if fib is not None else noise(n, 64, 4, 3)
    red, dark, gold, navy = hexc('#7a2a2a'), hexc('#4a1a1c'), hexc('#b08c50'), hexc('#343a58')
    c = np.broadcast_to(red, (n, n, 3)).copy()
    c = mix(c, dark, ss(.3, .45, d) * .7)
    c = mix(c, navy, rose)
    c = mix(c, gold, np.maximum(np.maximum(lat, core), ring * .8))
    c = c * (.75 + .4 * f[..., None]) * (.92 + .14 * noise(n, 3, 9)[..., None])
    return dict(c=c, h=.6 * f + .3 * blur(np.maximum(lat, rose), 2), r=np.full((n, n), .92, np.float32))


def tapestry(n=512):
    """A millefleurs hanging: a stylised tree, flowers and a border."""
    S = 2; N = n * S; r = rng(11)
    im = Image.new('RGB', (N, N), (38, 62, 58)); d = ImageDraw.Draw(im)
    def P(a): return [(a[i] * N, a[i + 1] * N) for i in range(0, len(a), 2)]
    def E(cx, cy, rx, ry, col): d.ellipse(((cx - rx) * N, (cy - ry) * N, (cx + rx) * N, (cy + ry) * N), fill=col)
    # sky band and meadow
    d.rectangle((0, 0, N, N * .45), fill=(52, 70, 104))
    d.polygon(P([0, .5, .2, .42, .45, .48, .7, .4, 1, .5, 1, 1, 0, 1]), fill=(58, 84, 52))
    d.polygon(P([0, .7, .3, .62, .6, .7, 1, .64, 1, 1, 0, 1]), fill=(44, 70, 44))
    for i in range(7):
        cx, cy = r.uniform(.1, .9), r.uniform(.12, .35)
        for k in range(8):
            a = k * math.pi / 4
            d.line(P([cx, cy, cx + .018 * math.cos(a), cy + .018 * math.sin(a)]), fill=(214, 180, 100), width=4)
    # distant castle
    for bx, bw, bh in ((.2, .05, .1), (.17, .025, .15), (.25, .025, .14)):
        d.rectangle((bx * N, (.47 - bh) * N, (bx + bw) * N, .48 * N), fill=(196, 180, 150))
        d.polygon(P([bx - .006, .47 - bh, bx + bw / 2, .47 - bh - .05, bx + bw + .006, .47 - bh]), fill=(150, 50, 50))
    # tree
    d.polygon(P([.47, .82, .49, .4, .53, .4, .55, .82]), fill=(110, 74, 46))
    for a in (-1, 1):
        d.line(P([.51, .55, .51 + a * .12, .42]), fill=(110, 74, 46), width=14)
    for i in range(60):
        a = r.uniform(0, 6.28); q = math.sqrt(r.uniform()) * .17
        cx, cy = .51 + math.cos(a) * q * 1.2, .36 + math.sin(a) * q * .85
        g = int(r.uniform(70, 120)); E(cx, cy, .04, .035, (g - 30, g + 10, g - 25))
    for i in range(22):
        a = r.uniform(0, 6.28); q = math.sqrt(r.uniform()) * .17
        E(.51 + math.cos(a) * q * 1.2, .36 + math.sin(a) * q * .85, .013, .013, (190, 60, 44))
    # flowers
    for i in range(170):
        cx, cy = r.uniform(.08, .92), r.uniform(.52, .92)
        d.line(P([cx, cy, cx + r.uniform(-.01, .01), cy + .03]), fill=(110, 140, 70), width=3)
        col = [(214, 200, 160), (190, 70, 60), (210, 160, 60), (120, 130, 190)][i % 4]
        for k in range(5):
            a = k * 1.2566; E(cx + .008 * math.cos(a), cy + .008 * math.sin(a), .006, .006, col)
        E(cx, cy, .004, .004, (220, 170, 60))
    # border
    b = int(.07 * N)
    for rect in ((0, 0, N, b), (0, N - b, N, N), (0, 0, b, N), (N - b, 0, N, N)): d.rectangle(rect, fill=(120, 32, 36))
    d.rectangle((b, b, N - b, N - b), outline=(200, 160, 80), width=8)
    d.rectangle((6, 6, N - 6, N - 6), outline=(200, 160, 80), width=8)
    for i in range(14):
        t = (i + .5) / 14
        for cx, cy in ((t, .035), (t, .965), (.035, t), (.965, t)):
            d.polygon(P([cx, cy - .022, cx + .022, cy, cx, cy + .022, cx - .022, cy]), fill=(200, 160, 80) if i % 2 else (60, 80, 110))
    c = arr(im.filter(ImageFilter.GaussianBlur(1.2)), n)
    w = weave(n, 160, 6)
    c = c * (.78 + .35 * w[..., None]) * (.9 + .15 * noise(n, 4, 2)[..., None])
    return dict(c=c, h=w * .7 + blur(c.mean(2), 2) * .5, r=np.full((n, n), .95, np.float32))


def stained_glass(n=512):
    """Leaded panes in the warm oranges, pinks and blues of the film's title window."""
    x, y = grid(n)
    wx = (noise(n, 3, 21, 2) - .5) * .12; wy = (noise(n, 3, 22, 2) - .5) * .12
    r = rng(5); K = 34
    pts = r.random((K, 2)).astype(np.float32)
    X, Y = (x + wx) % 1, (y + wy) % 1
    d1 = np.full((n, n), 9., np.float32); d2 = d1.copy(); idx = np.zeros((n, n), int)
    for i, (px, py) in enumerate(pts):
        dx = np.abs(X - px); dx = np.minimum(dx, 1 - dx); dy = np.abs(Y - py); dy = np.minimum(dy, 1 - dy)
        d = np.hypot(dx * 1.2, dy)
        cl = d < d1
        d2 = np.where(cl, d1, np.minimum(d2, d)); idx = np.where(cl, i, idx); d1 = np.minimum(d1, d)
    pal = np.array([hexc(h) for h in ('#f08a2c', '#f5a83a', '#e8603a', '#e87a8c', '#f2b85a', '#3f78c8', '#5a9ad8', '#e8963a', '#d8506a', '#f0c060')])
    # group colours in sweeping bands
    band = (np.sin((pts[:, 0] + pts[:, 1]) * 2 * np.pi) + r.uniform(-.5, .5, K))
    pick = np.where(band > .55, r.choice([5, 6], K), np.where(band < -.6, r.choice([3, 8, 2], K), r.choice([0, 1, 4, 7, 9, 2], K)))
    streak = noise(n, 6, 30, 4, aspect=.4)
    c = pal[pick][idx] * (.72 + .45 * streak[..., None]) * r.uniform(.85, 1.1, K)[idx][..., None]
    lead = 1 - ss(.004, .009, d2 - d1)
    c = c * (.6 + .4 * ss(.005, .03, d2 - d1))[..., None]
    c = mix(c, hexc('#1c1614'), lead)
    return dict(c=c, h=lead * .8 + .2 * streak * (1 - lead) + .1, r=.18 + .5 * lead + .08 * streak)


def wood_carved(n, wood):
    """Raised linenfold and rosette panels over a scanned grain."""
    x, y = grid(n); k = 2
    u, v = (x * k) % 1, (y * k) % 1
    e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    frame = 1 - ss(.07, .1, e)
    groove = 1 - ss(.0, .015, np.abs(e - .13))
    cu, cv = u - .5, v - .5; rr = np.hypot(cu, cv); th = np.arctan2(cv, cu)
    rose = (1 - ss(-.01, .02, rr - (.24 + .05 * np.cos(th * 8)))) * (.6 + .4 * np.cos(th * 8) * ss(.05, .2, rr))
    boss = 1 - ss(.05, .08, rr)
    inner = ss(.13, .16, e)
    # corner leaves
    au, av = np.abs(cu), np.abs(cv)
    leaf = 1 - ss(.0, .03, np.hypot((au - .27) * 1., (av - .27)) - .05 - .02 * np.cos(np.arctan2(av - .27, au - .27) * 3))
    h = frame * .8 + inner * (.15 + .6 * rose + .25 * boss + .35 * leaf) - groove * .2
    h = blur(np.clip(h, 0, 1), 1.5)
    c = wood * (.45 + .7 * h[..., None])
    return dict(c=c, h=h, r=.62 - .25 * h)


def hay(n=512):
    S = 2; N = n * S; r = rng(4)
    im = Image.new('RGB', (N, N), (120, 88, 40)); d = ImageDraw.Draw(im)
    hm = Image.new('L', (N, N), 0); hd = ImageDraw.Draw(hm)
    for i in range(2600):
        cx, cy = r.uniform(0, N, 2); a = r.normal(0, .5) if i % 3 else r.uniform(0, 3.14)
        L = r.uniform(60, 220); dx, dy = math.cos(a) * L / 2, math.sin(a) * L / 2
        t = r.uniform(.7, 1.15); col = (int(min(255, 214 * t)), int(min(255, 172 * t)), int(min(255, 92 * t * r.uniform(.8, 1.1))))
        w = int(r.integers(3, 7)); hv = int(60 + 190 * i / 2600)
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -L < cx + ox < N + L and -L < cy + oy < N + L:
                    seg = (cx + ox - dx, cy + oy - dy, cx + ox + dx, cy + oy + dy)
                    d.line((seg[0] + 2, seg[1] + 3, seg[2] + 2, seg[3] + 3), fill=(90, 62, 26), width=w)
                    d.line(seg, fill=col, width=w); hd.line(seg, fill=hv, width=w)
    c = arr(im, n); h = blur(arr(hm, n), 1.2)
    return dict(c=c * (.7 + .4 * h[..., None]), h=h, r=np.full((n, n), .85, np.float32))


def leaves(n=512):
    """Dense overlapping foliage for hedges and canopies."""
    S = 2; N = n * S; r = rng(8)
    im = Image.new('RGB', (N, N), (22, 40, 14)); d = ImageDraw.Draw(im)
    hm = Image.new('L', (N, N), 0); hd = ImageDraw.Draw(hm)
    M = 1500
    for i in range(M):
        cx, cy = r.uniform(0, N, 2); a = r.uniform(0, 6.28); L = r.uniform(34, 60); W = L * .42
        t = i / M; k = (.45 + .7 * t) * r.uniform(.85, 1.15)
        col = (int(min(255, 92 * k * r.uniform(.85, 1.25))), int(min(255, 138 * k)), int(min(255, 44 * k)))
        ca, sa = math.cos(a), math.sin(a)
        shape = [(math.cos(q) * L * .5, math.sin(q) * W * .5 * (1 - .3 * math.cos(q))) for q in np.linspace(0, 2 * math.pi, 11)[:-1]]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                X, Y = cx + ox, cy + oy
                if -L < X < N + L and -L < Y < N + L:
                    poly = [(X + px * ca - py * sa, Y + px * sa + py * ca) for px, py in shape]
                    d.polygon([(px + 3, py + 4) for px, py in poly], fill=(18, 32, 10))
                    d.polygon(poly, fill=col)
                    d.line((X - ca * L * .45, Y - sa * L * .45, X + ca * L * .45, Y + sa * L * .45), fill=tuple(min(255, int(v * 1.25)) for v in col), width=2)
                    hd.polygon(poly, fill=int(40 + 210 * t))
    c = arr(im, n); h = blur(arr(hm, n), 2)
    return dict(c=c, h=h, r=.75 - .25 * h)


def sail(n, cloth):
    x, y = grid(n); k = 6
    u = (x * k) % 1; e = np.minimum(u, 1 - u) / k
    seam = 1 - ss(.002, .006, e)
    stitch = (1 - ss(.001, .0025, np.abs(e - .009))) * (np.sin(y * n * 1.2) > 0)
    panel = rng(3).uniform(.93, 1.05, k)[(x * k).astype(int)]
    belly = np.sin(u * np.pi)
    st = noise(n, 3, 12, 4)
    c = cloth * panel[..., None] * (1 - .22 * seam[..., None]) * (1 - .15 * stitch[..., None]) * (.9 + .14 * st[..., None])
    return dict(c=c, h=.5 * belly + .3 * seam + .2 * cloth.mean(2), r=np.full((n, n), .9, np.float32))


def parchment(n=512):
    a = noise(n, 3, 40, 5); b = noise(n, 24, 41, 3); f = noise(n, 48, 42, 2, aspect=.2)
    c = mix(hexc('#e6d3a8'), hexc('#c4a06a'), ss(.35, .9, a) * .7) * (.95 + .08 * b[..., None]) * (.97 + .05 * f[..., None])
    return dict(c=c, h=a * .6 + b * .4, r=.75 + .1 * b)


def gingerbread(n=512):
    a = noise(n, 6, 50, 4); b = noise(n, 64, 51, 2)
    d1, d2, i = voronoi(n, 40, 52)
    pore = (1 - ss(.1, .35, d1)) * (i % 3 == 0)
    d1b, d2b, _ = voronoi(n, 7, 53)
    crack = (1 - ss(.0, .05, d2b - d1b)) * ss(.5, .7, noise(n, 4, 54, 2))
    c = mix(hexc('#b86a2a'), hexc('#8a4418'), ss(.3, .8, a)) * (.85 + .3 * b[..., None]) * (1 - .4 * pore[..., None]) * (1 - .12 * crack[..., None])
    sugar = (rng(5).random((n, n)) > .997).astype(np.float32); sugar = blur(sugar, .7) * 4
    c = mix(c, hexc('#f0d8b0'), np.clip(sugar, 0, 1) * .6)
    return dict(c=c, h=.5 + .3 * a + .2 * b - .4 * pore - .12 * crack, r=.8 - .3 * np.clip(sugar, 0, 1))


def icing(n=256):
    a = noise(n, 4, 60, 3); b = noise(n, 32, 61, 2)
    c = np.broadcast_to(hexc('#f6efe6'), (n, n, 3)) * (.97 + .04 * a[..., None])
    return dict(c=c, h=a * .8 + b * .2, r=.32 + .12 * b)


def wax(n=256):
    x, y = grid(n); a = noise(n, 8, 70, 3, aspect=3); b = noise(n, 3, 71, 2)
    c = mix(hexc('#efe2c4'), hexc('#dcc8a0'), a * .6)
    return dict(c=c, h=ss(.4, .8, a) * .7 + b * .3, r=.38 + .1 * a)


def ceramic(n=256):
    a = noise(n, 4, 80, 3); b = noise(n, 32, 81, 2)
    d1, d2, _ = voronoi(n, 12, 82)
    cr = (1 - ss(0, .03, d2 - d1)) * .5
    c = np.broadcast_to(hexc('#efe9de'), (n, n, 3)) * (.97 + .04 * a[..., None]) * (1 - .06 * cr[..., None])
    return dict(c=c, h=a * .7 + b * .3 - cr * .2, r=.14 + .08 * a + .1 * cr)


def glass(n=256):
    a = noise(n, 4, 90, 3); b = noise(n, 6, 91, 4)
    c = np.broadcast_to(hexc('#cfe4e0'), (n, n, 3)) * (.95 + .05 * a[..., None])
    return dict(c=c, h=a, r=.05 + .12 * ss(.55, .9, b))


def mirror(n=256):
    a = noise(n, 5, 95, 4)
    c = np.broadcast_to(hexc('#e8ecee'), (n, n, 3)) * (.97 + .03 * a[..., None])
    return dict(c=c, h=noise(n, 2, 96, 2), r=.03 + .06 * ss(.6, .95, a))


def water(n=256):
    x, y = grid(n); r = rng(7); h = np.zeros((n, n), np.float32)
    for i in range(40):
        fx, fy = r.integers(-9, 10, 2)
        if fx == 0 and fy == 0: continue
        f = math.hypot(fx, fy)
        h += np.sin(2 * np.pi * (fx * x + fy * y) + r.uniform(0, 6.28)) / f ** 1.3
    h = (h - h.min()) / np.ptp(h)
    c = mix(hexc('#1c5a70'), hexc('#2c7a88'), h)
    return dict(c=c, h=h, r=np.full((n, n), .08, np.float32))


def emissive(n=128):
    a = noise(n, 4, 99, 3)
    return dict(c=np.ones((n, n, 3), np.float32) * (.92 + .08 * a[..., None]), h=a, r=np.full((n, n), .5, np.float32))


def birch(n=512):
    x, y = grid(n)
    a = noise(n, 6, 100, 4); s = noise(n, 64, 101, 2, aspect=.08)
    lent = ss(.72, .8, s)
    patch = ss(.74, .8, noise(n, 10, 102, 4, aspect=.35)) * .85
    c = mix(hexc('#e4e0d6'), hexc('#b8b0a4'), a * .6)
    c = mix(c, hexc('#3a3430'), np.maximum(lent * .8, patch))
    return dict(c=c, h=.7 + .2 * a - .3 * lent - .4 * patch + .1 * noise(n, 40, 103, 2), r=.6 + .3 * patch)


def flowers_on(c, n, seed=3, count=260):
    r = rng(seed); S = 2; N = n * S
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    pal = [(250, 246, 230), (250, 214, 70), (240, 120, 150), (170, 130, 230), (250, 246, 230), (240, 90, 70)]
    for i in range(count):
        cx, cy = r.uniform(0, N, 2); R = r.uniform(5, 10) * n / 512; col = pal[r.integers(len(pal))]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                X, Y = cx + ox, cy + oy
                if -20 < X < N + 20 and -20 < Y < N + 20:
                    for k in range(5):
                        a = k * 1.2566 + i; px, py = X + math.cos(a) * R * .6, Y + math.sin(a) * R * .6
                        d.ellipse((px - R * .45, py - R * .45, px + R * .45, py + R * .45), fill=col + (255,))
                    d.ellipse((X - R * .3, Y - R * .3, X + R * .3, Y + R * .3), fill=(230, 160, 30, 255))
    f = arr(im, n)
    return mix(c, f[..., :3], f[..., 3]), f[..., 3]


def books(n=512):
    r = rng(3); im = Image.new('RGB', (n, n), (20, 12, 8)); d = ImageDraw.Draw(im)
    h = np.zeros((n, n), np.float32); rg = np.full((n, n), .9, np.float32)
    pal = [(120, 34, 30), (40, 70, 50), (96, 60, 34), (40, 50, 96), (150, 110, 60), (90, 40, 80), (60, 90, 100)]
    rows = 2; H = n // rows
    for row in range(rows):
        x = 0; y0 = row * H
        while x < n - 8:
            w = int(min(r.integers(18, 44), n - x)); hh = int(r.integers(H * .68, H * .96))
            col = np.array(pal[r.integers(len(pal))]) * r.uniform(.7, 1.25)
            top = y0 + H - hh
            for k in range(w):
                s = math.sin(math.pi * (k + .5) / w)
                d.line((x + k, top, x + k, y0 + H), fill=tuple(int(min(255, v * (.5 + .6 * s))) for v in col))
                h[top:y0 + H, x + k] = .3 + .7 * s; rg[top:y0 + H, x + k] = .55
            for b in (14, 24, hh - 22, hh // 2):
                d.line((x + 3, top + b, x + w - 4, top + b), fill=(200, 160, 70), width=3)
                h[top + b:top + b + 3, x + 2:x + w - 2] += .08
            x += w
    return dict(c=arr(im, n), h=blur(h, 1), r=rg)


def window(n=256):
    """Diamond-leaded cottage glazing."""
    x, y = grid(n); k = 4
    u = ((x + y * .7 / .7) * k) % 1; v = ((x - y) * k) % 1
    e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    lead = 1 - ss(.03, .06, e)
    _, _, i = voronoi(n, 4, 3)
    a = noise(n, 8, 4, 3)
    c = mix(hexc('#ffe2a8') * (.7 + .4 * a[..., None]), hexc('#20180f'), lead)
    return dict(c=c, h=lead * .8 + a * .2, r=.15 + .5 * lead)


def spectral(n, beta=2.0, seed=0, lo=1, hi=None, aniso=(1, 1)):
    """Tileable 1/f noise, zero mean and unit deviation."""
    w = rng(seed).normal(size=(n, n)); F = np.fft.fft2(w)
    fy = np.fft.fftfreq(n)[:, None] * n * aniso[1]; fx = np.fft.fftfreq(n)[None, :] * n * aniso[0]
    f = np.sqrt(fx ** 2 + fy ** 2); f[0, 0] = 1
    amp = f ** (-beta / 2); amp[f < lo] = 0
    if hi: amp[f > hi] = 0
    o = np.real(np.fft.ifft2(F * amp)); return ((o - o.mean()) / o.std()).astype(np.float32)


def norm01(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l), 0, 1)


def warp(a, dx, dy):
    n = a.shape[0]; y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    return ndimage.map_coordinates(a, [y + dy, x + dx], order=1, mode='grid-wrap')
