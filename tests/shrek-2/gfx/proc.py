"""Hand-built tileable surfaces. Each returns {c, h, r, ao?, n?, m?} plus the scan ids it drew on."""
import numpy as np, cv2, math
from scipy import ndimage
from PIL import Image, ImageDraw
from texlib import *


def courses(n, rows, rng, wmin, wmax, hvar=.25, split=0.0):
    """Rows of blocks that wrap. Returns list of (x0, y0, x1, y1) in pixels."""
    hs = 1 + rng.uniform(-hvar, hvar, rows)
    hs = hs / hs.sum() * n
    ys = np.concatenate([[0], np.cumsum(hs)])
    out = []
    for r in range(rows):
        ws = []
        while sum(ws) < n - wmax * .5:
            ws.append(rng.uniform(wmin, wmax))
        ws = np.array(ws) / sum(ws) * n
        x = rng.uniform(0, n)
        for w in ws:
            y0, y1 = ys[r], ys[r + 1]
            if rng.random() < split and w > wmin * 1.3:
                ym = y0 + (y1 - y0) * rng.uniform(.45, .6)
                xm = x + w * rng.uniform(.55, .7)
                out += [(x, y0, xm, y1), (xm, y0, x + w, ym), (xm, ym, x + w, y1)]
            else:
                out.append((x, y0, x + w, y1))
            x += w
    return out


def block_field(n, blocks, gap, rnd, rng, wobble=0.0, seed=0):
    """Signed distance inside each rounded block (pixels), block id and local coords."""
    D = np.full((n, n), -50, np.float32); I = np.zeros((n, n), np.int32); L = np.zeros((n, n, 2), np.float32)
    for i, (x0, y0, x1, y1) in enumerate(blocks):
        cx, cy, hw, hh = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 - gap, (y1 - y0) / 2 - gap
        r = min(rnd * rng.uniform(.7, 1.3), hw * .95, hh * .95)
        ang = rng.uniform(-wobble, wobble)
        pad = int(gap + 12)
        xs = np.arange(int(x0) - pad, int(x1) + pad); ys = np.arange(int(y0) - pad, int(y1) + pad)
        X, Y = np.meshgrid(xs - cx, ys - cy)
        ca, sa = math.cos(ang), math.sin(ang)
        u, v = X * ca + Y * sa, -X * sa + Y * ca
        qx, qy = np.abs(u) - (hw - r), np.abs(v) - (hh - r)
        d = -(np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r)
        ix = np.ix_(ys % n, xs % n)
        cur = D[ix]; w = d > cur
        D[ix] = np.where(w, d, cur); I[ix] = np.where(w, i, I[ix])
        sub = L[ix]; sub[w] = np.stack([u / hw, v / hh], -1)[w]; L[ix] = sub
    return D, I, L


def per_block(img, I, count, rng):
    n = img.shape[0]
    ox, oy = rng.integers(0, n, count), rng.integers(0, n, count)
    y, x = np.mgrid[0:n, 0:n]
    return img[(y + oy[I]) % n, (x + ox[I]) % n]


def masonry(seed, rows, wmin, wmax, gap, rnd, bevel, cols, mortar, fill='rock_08', hvar=.25, split=0, wobble=.02, chip=6, dome=.25, detail=.18, depth=.03, n=N):
    rng = np.random.default_rng(seed)
    S = scan(fill, n)
    blocks = courses(n, rows, rng, wmin, wmax, hvar, split)
    D, I, L = block_field(n, blocks, gap, rnd, rng, wobble, seed)
    k = len(blocks)
    edge = (noise(n, 10, seed + 1, 4) - .5) * 2 * chip + (noise(n, 40, seed + 2, 2) - .5) * chip * .8
    D = D + edge
    fh = per_block(norm(S['h'] if S['h'] is not None else lum(S['c'])), I, k, np.random.default_rng(seed + 3))
    fc = per_block(S['c'], I, k, np.random.default_rng(seed + 3))
    fl = lum(fc); fl = (fl - fl.mean()) / (fl.std() + 1e-6)
    prof = np.sqrt(np.clip(D / bevel, 0, 1))
    lvl = rng.uniform(.72, 1, k)[I]
    tilt = (rng.uniform(-.08, .08, k)[I] * L[..., 0] + rng.uniform(-.08, .08, k)[I] * L[..., 1])
    bulge = dome * np.clip(1 - (L[..., 0] ** 2 + L[..., 1] ** 2) * .5, 0, 1)
    grout = .06 + .08 * noise(n, 60, seed + 4, 2)
    h = np.where(D > 0, prof * (lvl * (1 - dome) + bulge + tilt + (fh - .5) * detail), 0)
    h = np.maximum(h, grout)
    h = blur(np.clip(h, 0, 1.2), .8); h = h / np.percentile(h, 99.7)
    h = np.clip(h, 0, 1)
    pal = np.array([hexc(c) for c in cols])
    pick = pal[rng.integers(0, len(pal), k)] * rng.uniform(.9, 1.1, (k, 1))
    c = pick[I] * (1 + np.clip(fl, -2.5, 2.5)[..., None] * .09)
    c *= (.9 + .2 * noise(n, 6, seed + 5, 3))[..., None]
    # pale worn rims, darker toward the joints
    rim = ss(0, bevel * .5, D) * (1 - ss(bevel * .6, bevel * 1.8, D))
    c = c * (1 + rim[..., None] * .1)
    inside = ss(-1, 2, D)
    mc = hexc(mortar) * (.75 + .5 * noise(n, 50, seed + 6, 3))[..., None]
    c = mix(mc, c, inside)
    ao = np.clip(.35 + .65 * ss(-gap, bevel * 1.2, D), 0, 1) * cavity(h, 5, 2.5)
    r = mix(.95, .72 + .2 * fh, inside) - rim * .08
    return {'c': c, 'h': h, 'r': r, 'ao': ao, 'n': normals(h, depth), 'src': [fill]}


def stone_wall():
    return masonry(11, 6, 170, 330, 6, 40, 40, ['#a89a86', '#b0a28c', '#9f9584', '#b5a68f', '#a39a8c', '#b8a892'], '#6e6252',
                   fill='rock_boulder_dry', hvar=.35, split=.12, wobble=.04, chip=12, dome=.35, detail=.25, depth=.03)


def stone_castle():
    return masonry(21, 5, 230, 400, 4.5, 12, 20, ['#cdbfa8', '#c6b69c', '#d3c6b0', '#bfb09a', '#cbbba0'], '#8f8270',
                   fill='rock_08', hvar=.12, wobble=.006, chip=4, dome=.12, detail=.12, depth=.025)


def stone_dark():
    return masonry(31, 6, 170, 320, 6, 16, 26, ['#5d5a58', '#55555a', '#66605a', '#4f4e50', '#6a645e'], '#2e2b29',
                   fill='Rock028', hvar=.2, split=.15, wobble=.015, chip=8, dome=.2, detail=.3, depth=.035)


def flagstone():
    rng = np.random.default_rng(41); n = N
    # irregular slabs: a jittered grid of cells
    g = 5
    pts = [((i + rng.uniform(.15, .85)) / g, (j + rng.uniform(.15, .85)) / g) for i in range(g) for j in range(g)]
    dx, dy = (noise(n, 8, 42, 3) - .5) * .02, (noise(n, 8, 43, 3) - .5) * .02
    d1, d2, I, off = voronoi(n, 0, pts=pts, dx=dx, dy=dy)
    D = (d2 - d1) * .5 * n - 4 + (noise(n, 30, 44, 3) - .5) * 8
    S = scan('rock_08', n); k = len(pts)
    fh = per_block(norm(S['h']), I, k, np.random.default_rng(5)); fl = lum(per_block(S['c'], I, k, np.random.default_rng(5)))
    fl = (fl - fl.mean()) / fl.std()
    prof = np.sqrt(np.clip(D / 22, 0, 1))
    h = np.maximum(prof * (rng.uniform(.75, 1, k)[I] + (fh - .5) * .15 + off[..., 0] * rng.uniform(-1, 1, k)[I]), .05 + .1 * noise(n, 70, 45, 2))
    h = norm(blur(h, .8), 0, 99.7)
    pal = np.array([hexc(c) for c in ['#a8998a', '#b3a391', '#9d9184', '#ad9a86', '#a39a90']])
    c = pal[rng.integers(0, len(pal), k)][I] * rng.uniform(.92, 1.08, k)[I][..., None] * (1 + np.clip(fl, -2.5, 2.5)[..., None] * .1)
    inside = ss(-1, 2, D)
    c = mix(hexc('#7a6e5e') * (.7 + .6 * noise(n, 60, 46, 3))[..., None], c, inside)
    ao = .6 + .4 * ss(-4, 16, D)
    return {'c': c, 'h': h, 'r': mix(.95, .62 + .25 * fh, inside), 'ao': ao, 'n': normals(h, .02), 'src': ['rock_08']}


def shingles():
    n = N; rng = np.random.default_rng(51)
    S = scan('Wood062', n)
    wc = np.rot90(S['c']).copy(); wh = np.rot90(norm(S['h'])).copy()
    rows = 8; rh = n / rows
    H = np.zeros((n, n), np.float32); C = np.zeros((n, n, 3), np.float32); AO = np.ones((n, n), np.float32)
    wl = lum(wc); wl = wl - blur(wl, 40); wl = wl / wl.std()
    base = hexc('#7e6650')
    # draw from the bottom row upward so each upper row overlaps the one below
    for rep in range(2):
        for r in reversed(range(rows)):
            rr = np.random.default_rng(100 + r)
            ws = []
            while sum(ws) < n - 60: ws.append(rr.uniform(80, 140))
            ws = np.array(ws) / sum(ws) * n; x = rr.uniform(0, n)
            for w in ws:
                L = rh * rr.uniform(1.5, 1.75); y0 = r * rh - rh * .5
                xs = np.arange(int(x) + 2, int(x + w) - 2); ys = np.arange(int(y0), int(y0 + L + 10))
                X, Y = np.meshgrid((xs - x) / w, (ys - y0) / L)
                ox, oy = rr.integers(0, n, 2)
                sx, sy = np.meshgrid((xs + ox) % n, (ys + oy) % n)
                g, gh = wl[sy, sx], wh[sy, sx]
                bottom = 1 - .04 * (X - .5) * rr.uniform(-1, 1) - .03 * np.abs(np.sin(X * 9 + ox)) - .08 * np.maximum(np.abs(X - .5) * 2 - .85, 0) * 4
                m = Y < bottom
                ix = np.ix_(ys % n, xs % n)
                side = np.minimum(X, 1 - X) * w
                hh = (.15 + .8 * Y / 1.0) * rr.uniform(.85, 1.05) + (gh - .5) * .12 - (1 - ss(0, 6, side)) * .15 - (1 - ss(0, .05, bottom - Y)) * .12
                col = base * rr.uniform(.85, 1.12) * np.array([1, rr.uniform(.98, 1.02), rr.uniform(.96, 1.04)])
                cc = col * (1 + np.clip(g, -2.5, 2.5)[..., None] * .16)
                cc = cc * (1 + .12 * (1 - ss(0, .08, bottom - Y)))[..., None]
                H[ix] = np.where(m, hh, H[ix]); sub = C[ix]; sub[m] = cc[m]; C[ix] = sub
                AO[ix] = np.where(m, .45 + .55 * ss(.25, .7, Y), AO[ix])
                x += w
    H = np.where(H == 0, .05, H); C[C.sum(-1) == 0] = base * .3
    H = norm(blur(H, .8), 0, 99.8)
    return {'c': C, 'h': H, 'r': .8 + .1 * noise(n, 20, 3), 'ao': AO * cavity(H, 6, 2), 'n': normals(H, .03), 'src': ['Wood062']}


def marble_check():
    n = N; rng = np.random.default_rng(61)
    A = grade(scan('Marble014', n)['c'], '#e6d8c0', sat=.9, con=1.3)
    B = grade(scan('Marble012', n)['c'], '#9a6f58', sat=1.0, con=1.2)
    k = 4; s = n // k
    y, x = np.mgrid[0:n, 0:n]
    i, j = x // s, y // s; I = j * k + i
    a = per_block(A, I, k * k, rng); b = per_block(B, I, k * k, rng)
    chk = ((i + j) % 2).astype(np.float32)
    c = mix(a, b, chk) * rng.uniform(.96, 1.04, k * k)[I][..., None]
    fx, fy = x % s, y % s
    d = np.minimum(np.minimum(fx, s - 1 - fx), np.minimum(fy, s - 1 - fy)).astype(np.float32)
    h = ss(0, 5, d) * (.9 + .1 * rng.random(k * k)[I])
    c = mix(hexc('#6a5a4c'), c, ss(.5, 2.5, d))
    r = mix(.8, .16 + .12 * noise(n, 8, 62, 4), ss(1, 4, d))
    return {'c': c, 'h': h.astype(np.float32), 'r': r, 'ao': .6 + .4 * ss(0, 5, d), 'n': normals(blur(h, 1), .004), 'src': ['Marble014', 'Marble012']}


def damask_mask(n=512):
    """A symmetric ogee damask motif, tileable, drawn at 4x."""
    S = 4; W = n * S
    im = Image.new('L', (W, W), 0); d = ImageDraw.Draw(im)

    def leaf(cx, cy, ang, L, w, val=255):
        pts = []
        for t in np.linspace(0, 1, 16):
            ww = w * math.sin(math.pi * t ** .8) * (1 + .18 * math.sin(t * 18))
            pts.append((t * L, ww))
        pts += [(px, -py) for px, py in reversed(pts)]
        ca, sa = math.cos(ang), math.sin(ang)
        d.polygon([(cx + px * ca - py * sa, cy + px * sa + py * ca) for px, py in pts], fill=val)

    def curl(cx, cy, r, a0, turns, sgn, w):
        prev = None
        for t in np.linspace(0, 1, 80):
            a = a0 + sgn * t * turns * 2 * math.pi; rr = r * (1 - t * .85)
            p = (cx + rr * math.cos(a), cy + rr * math.sin(a))
            if prev: d.line([prev, p], fill=255, width=max(2, int(w * (1 - t * .7))))
            prev = p

    def motif(cx, cy, R):
        # ogee frame
        for s in (-1, 1):
            prev = None
            for t in np.linspace(-1, 1, 100):
                x = s * R * .92 * (math.cos(t * math.pi / 2) ** 1.6) * (1 + .08 * math.sin(t * 9))
                p = (cx + x, cy + t * R * 1.05)
                if prev: d.line([prev, p], fill=255, width=int(R * .045))
                prev = p
            for t in (-.55, -.2, .2, .55):
                x = s * R * .92 * (math.cos(t * math.pi / 2) ** 1.6)
                leaf(cx + x, cy + t * R, (0 if s > 0 else math.pi) + s * t * .8 - s * .5, R * .22, R * .05)
        # central palmette
        for a in np.linspace(-1.1, 1.1, 7):
            leaf(cx, cy + R * .15, -math.pi / 2 + a, R * (.62 - abs(a) * .25), R * .085)
        for a in np.linspace(-1.1, 1.1, 7):
            leaf(cx + math.cos(-math.pi / 2 + a) * R * .12, cy + R * .15 + math.sin(-math.pi / 2 + a) * R * .12, -math.pi / 2 + a, R * (.3 - abs(a) * .12), R * .02, 0)
        for s in (-1, 1):
            curl(cx + s * R * .36, cy + R * .32, R * .17, math.pi if s > 0 else 0, 1.3, -s, R * .06)
            curl(cx + s * R * .42, cy - R * .12, R * .11, math.pi if s > 0 else 0, 1.2, s, R * .045)
            leaf(cx, cy + R * .3, math.pi / 2 - s * .7, R * .35, R * .07)
            for q in range(4):
                px, py, pr = cx + s * R * (.12 + q * .07), cy - R * (.55 - q * .06), R * .025
                d.ellipse([px - pr, py - pr, px + pr, py + pr], fill=255)
        leaf(cx, cy + R * .2, math.pi / 2, R * .55, R * .08)
        leaf(cx, cy - R * .55, -math.pi / 2, R * .3, R * .06)
        pr = R * .09; d.ellipse([cx - pr, cy + R * .12 - pr, cx + pr, cy + R * .12 + pr], fill=255)
        pr = R * .045; d.ellipse([cx - pr, cy + R * .12 - pr, cx + pr, cy + R * .12 + pr], fill=0)

    R = W * .25
    for i in range(-1, 4):
        for j in range(-1, 4):
            motif(i * W / 2, j * W / 2 + (i % 2) * W / 4, R * 1.08)
    return np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255


def wallpaper():
    n = 1024
    m = damask_mask(1024)
    P = scan('Paper006', n); pl = lum(P['c']); pl = (pl - pl.mean()) / (pl.std() + 1e-6)
    x, y = grid(n)
    weave = .5 + .5 * np.sin(x * math.pi * 512) * np.sin(y * math.pi * 512)
    v = .66 + .14 * m + pl * .012 + (weave - .5) * .02
    c = np.dstack([v, v * .98, v * .95])
    h = np.clip(.3 + .6 * blur(m, 1.2) + pl * .03, 0, 1)
    return {'c': c, 'h': h, 'r': .75 - .35 * m, 'ao': cavity(h, 3, 1.5), 'n': normals(h, .004), 'm': m, 'src': ['Paper006']}


def brocade():
    n = 1024
    m = damask_mask(1024)
    F = scan('Fabric036', 512); f = tile(lum(F['c']), 2); f = (f - f.mean()) / (f.std() + 1e-6)
    fh = tile(norm(F['h']), 2)
    x, y = grid(n)
    twill = .5 + .5 * np.sin((x + y) * math.pi * 400)
    v = .55 + .22 * m * (.85 + .15 * twill) + f * .03
    c = np.dstack([v, v, v])
    h = np.clip(.25 + .55 * blur(m, 1.5) + (fh - .5) * .2 + twill * .05 * m, 0, 1)
    return {'c': c, 'h': h, 'r': .85 - .3 * m, 'ao': cavity(h, 4, 1.5), 'n': normals(h, .006), 'm': m, 'src': ['Fabric036']}


def rug():
    n = N; S = 2; W = n * S
    im = Image.new('RGB', (W, W), (120, 40, 36)); d = ImageDraw.Draw(im)
    navy, gold, cream, teal, red, dark = (44, 52, 80), (176, 132, 70), (200, 180, 146), (60, 92, 90), (132, 44, 38), (84, 30, 28)

    def star(cx, cy, r, k, col, inner=.55, rot=0):
        pts = [(cx + (r if i % 2 == 0 else r * inner) * math.cos(rot + i * math.pi / k), cy + (r if i % 2 == 0 else r * inner) * math.sin(rot + i * math.pi / k)) for i in range(2 * k)]
        d.polygon(pts, fill=col)

    def diamond(cx, cy, r, col, ry=None):
        ry = ry or r; d.polygon([(cx, cy - ry), (cx + r, cy), (cx, cy + ry), (cx - r, cy)], fill=col)

    def rosette(cx, cy, r, a, b, c):
        star(cx, cy, r, 8, a, .7); star(cx, cy, r * .7, 8, b, .6, math.pi / 8); d.ellipse([cx - r * .25, cy - r * .25, cx + r * .25, cy + r * .25], fill=c)

    def wrapped(f, cx, cy, *a):
        for ox in (-W, 0, W):
            for oy in (-W, 0, W):
                f(cx + ox, cy + oy, *a)
    # lattice of vines
    g = W // 8
    for i in range(8):
        for j in range(8):
            cx, cy = i * g + g / 2, j * g + g / 2
            d.line([(cx - g / 2, cy), (cx, cy - g / 2), (cx + g / 2, cy), (cx, cy + g / 2), (cx - g / 2, cy)], fill=dark, width=10)
            if (i + j) % 2: rosette(cx, cy, g * .26, gold, teal, cream)
            else: diamond(cx, cy, g * .22, navy); diamond(cx, cy, g * .1, cream)
            wrapped(diamond, i * g, j * g, g * .1, gold)
    for cx, cy, r in ((W / 2, W / 2, W * .3), (0, 0, W * .22)):
        wrapped(diamond, cx, cy, r * 1.08, gold); wrapped(diamond, cx, cy, r, navy); wrapped(diamond, cx, cy, r * .86, cream); wrapped(diamond, cx, cy, r * .82, red)
        wrapped(rosette, cx, cy, r * .62, navy, gold, cream); wrapped(rosette, cx, cy, r * .25, red, teal, cream)
        for a in range(4):
            ang = a * math.pi / 2
            wrapped(rosette, cx + math.cos(ang) * r * 1.2, cy + math.sin(ang) * r * 1.2, r * .13, gold, navy, cream)
    c = np.asarray(im.resize((n // 4, n // 4), Image.BOX).resize((n, n), Image.NEAREST), np.float32) / 255
    F = scan('Carpet016', n); f = lum(F['c']); f = (f - f.mean()) / (f.std() + 1e-6); fh = norm(F['h'])
    x, y = grid(n)
    knot = .5 + .5 * np.sin(x * math.pi * 512) * np.sin(y * math.pi * 512)
    abrash = noise(n, 3, 71, 3, aniso=(.2, 3))
    c = blur(c, .9) * (.86 + .22 * abrash + .06 * f + .08 * (knot - .5))[..., None]
    h = np.clip(.5 + (fh - .5) * .6 + (knot - .5) * .2 + (lum(c) - .3) * .3, 0, 1)
    return {'c': c, 'h': h, 'r': np.full((n, n), .95, np.float32) - .1 * fh, 'ao': cavity(h, 3, 1.5), 'n': normals(h, .006), 'src': ['Carpet016']}


def carpet():
    n = 1024
    F = scan('Carpet015', 512)
    f = tile(lum(F['c']), 2); f = (f - f.mean()) / (f.std() + 1e-6); fh = tile(norm(F['h']), 2)
    x, y = grid(n)
    # a quiet trellis woven into the pile
    u, v = (x + y) * 8, (x - y) * 8
    t = np.minimum(np.abs((u % 1) - .5), np.abs((v % 1) - .5))
    line = 1 - ss(.02, .06, t)
    cu, cv = (u % 1) - .5, (v % 1) - .5
    dot = 1 - ss(.1, .16, np.abs(cu) + np.abs(cv))
    m = np.maximum(line, dot)
    val = .6 + .07 * m + .05 * f + (noise(n, 4, 81) - .5) * .06
    h = np.clip(.5 + (fh - .5) * .7 + m * .2, 0, 1)
    return {'c': np.dstack([val] * 3), 'h': h, 'r': .95 - .08 * fh, 'ao': cavity(h, 3, 1.5), 'n': normals(h, .006), 'src': ['Carpet015']}


def strands(n, count, seed, length, width, spread, base_ang, cols, bg):
    rng = np.random.default_rng(seed)
    S = 2; W = n * S
    cim = Image.new('RGB', (W, W), tuple(int(v * 255) for v in hexc(bg))); him = Image.new('L', (W, W), 0)
    dc, dh = ImageDraw.Draw(cim), ImageDraw.Draw(him)
    pal = np.array([hexc(c) for c in cols])
    for i in range(count):
        t = i / count
        x, y = rng.uniform(0, W, 2); a = base_ang + rng.normal(0, spread); L = length * S * rng.uniform(.6, 1.4); w = max(1, int(width * S * rng.uniform(.7, 1.3)))
        bend = rng.normal(0, .15)
        pts = [(x + math.cos(a + bend * s) * L * s, y + math.sin(a + bend * s) * L * s) for s in np.linspace(-.5, .5, 6)]
        col = pal[rng.integers(len(pal))] * (.55 + .55 * t) * rng.uniform(.85, 1.1)
        col = tuple(int(v) for v in np.clip(col * 255, 0, 255))
        hv = int(40 + 200 * t)
        for ox in (-W, 0, W):
            for oy in (-W, 0, W):
                if not (-L < x + ox < W + L and -L < y + oy < W + L): continue
                q = [(px + ox, py + oy) for px, py in pts]
                dc.line([(px + w * .6, py + w * .8) for px, py in q], fill=tuple(int(v * .45) for v in col), width=w)
                dc.line(q, fill=col, width=w)
                dh.line(q, fill=hv, width=w)
    c = np.asarray(cim.resize((n, n), Image.LANCZOS), np.float32) / 255
    h = np.asarray(him.resize((n, n), Image.LANCZOS), np.float32) / 255
    return c, h


def hay():
    n = N
    c, h = strands(n, 5200, 91, 150, 3.2, .35, .3, ['#d8b45c', '#c9a04a', '#e6c878', '#b88c3c', '#d0b070'], '#4a3414')
    c2, h2 = strands(n, 1500, 92, 120, 3, 1.2, 1.2, ['#d8b45c', '#c9a04a', '#e6c878'], '#000000')
    m = ss(.6, .8, h2)
    c = mix(c, c2, m); h = np.maximum(h * .85, h2 * m)
    h = norm(blur(h, 1.2), 1, 99.5)
    return {'c': c, 'h': h, 'r': .7 + .2 * (1 - h), 'ao': np.clip(.3 + .8 * h, 0, 1), 'n': normals(h, .015), 'src': []}


def grass_dry():
    n = N
    S = scan('withered_grass', n)
    c, h = strands(n, 9000, 95, 60, 2.4, 1.4, 0, ['#b8a060', '#a89450', '#c8b070', '#8f8a48', '#a08048'], '#5a4a28')
    base = grade(S['c'], '#a89458', con=1.2)
    c = mix(base, c, .65)
    h = norm(blur(h, 1) * .6 + norm(S['h']) * .4)
    return {'c': c, 'h': h, 'r': .85 + .1 * (1 - h), 'ao': np.clip(.45 + .7 * h, 0, 1), 'n': normals(h, .012), 'src': ['withered_grass']}


def foliage():
    n = N; S = 2; W = n * S; rng = np.random.default_rng(101)
    cim = Image.new('RGB', (W, W), (22, 38, 12)); him = Image.new('L', (W, W), 0)
    dc, dh = ImageDraw.Draw(cim), ImageDraw.Draw(him)
    pal = np.array([hexc(c) for c in ['#4a6a26', '#56762a', '#3c5c22', '#62802e', '#50702a', '#6a8232']])
    count = 2600
    for i in range(count):
        t = i / count
        x, y = rng.uniform(0, W, 2); a = rng.uniform(0, 6.283); L = rng.uniform(50, 95) * S; w = L * rng.uniform(.24, .32)
        ca, sa = math.cos(a), math.sin(a)
        col = pal[rng.integers(len(pal))] * (.45 + .7 * t) * rng.uniform(.9, 1.1)
        side = [(s * L, w * math.sin(math.pi * s ** .75)) for s in np.linspace(0, 1, 10)]
        T = lambda p, ox, oy: (x + ox + p[0] * ca - p[1] * sa, y + oy + p[0] * sa + p[1] * ca)
        c1 = tuple(int(v) for v in np.clip(col * 255 * 1.08, 0, 255)); c2 = tuple(int(v) for v in np.clip(col * 255 * .86, 0, 255))
        c3 = tuple(int(v) for v in np.clip(col * 255 * 1.3 + 10, 0, 255)); sh = tuple(int(v) for v in col * 255 * .35)
        hv = 30 + 200 * t
        for ox in (-W, 0, W):
            for oy in (-W, 0, W):
                if not (-L < x + ox < W + L and -L < y + oy < W + L): continue
                A = [T(p, ox, oy) for p in side]; B = [T((p[0], -p[1]), ox, oy) for p in side]
                dc.polygon([(px + 8, py + 12) for px, py in A + B[::-1]], fill=sh)
                dc.polygon(A, fill=c1); dc.polygon(B, fill=c2); dc.line([A[0], A[-1]], fill=c3, width=3)
                dh.polygon(A + B[::-1], fill=int(hv)); dh.polygon([T((p[0], p[1] * .5), ox, oy) for p in side] + [T((p[0], -p[1] * .5), ox, oy) for p in side[::-1]], fill=int(hv + 18))
    c = np.asarray(cim.resize((n, n), Image.LANCZOS), np.float32) / 255
    h = norm(blur(np.asarray(him.resize((n, n), Image.LANCZOS), np.float32) / 255, 2), 1, 99.5)
    c *= (.85 + .3 * noise(n, 4, 102))[..., None]
    return {'c': c, 'h': h, 'r': .75 - .3 * h, 'ao': np.clip(.35 + .8 * h, 0, 1), 'n': normals(h, .03), 'src': []}


def gingerbread():
    n = N
    S = scan('Cork003', n)
    f = lum(S['c']); f = (f - f.mean()) / f.std()
    big = noise(n, 5, 111, 4)
    d1, d2, I, _ = voronoi(n, 900, 112)
    rng = np.random.default_rng(113)
    rad = rng.uniform(.003, .008, 900)[I] * (rng.random(900)[I] < .5)
    pore = 1 - ss(rad * .4, rad + 1e-5, d1)
    # a few baked cracks
    e1, e2, _, _ = voronoi(n, 40, 114, dx=(noise(n, 12, 115) - .5) * .06, dy=(noise(n, 12, 116) - .5) * .06)
    crack = (1 - ss(0, .006, e2 - e1)) * ss(.5, .65, noise(n, 5, 117))
    h = np.clip(.6 + (big - .5) * .5 + (norm(S['h']) - .5) * .3 - pore * .25 - crack * .4, 0, 1)
    t = np.clip(.55 + (big - .5) * .45 + f * .09 - pore * .18 - crack * .3, 0, 1)
    c = ramp(t, '#5a2e14', '#8a4e24', '#a8683a', '#c08450')
    sugar = (white(n, 118) > .9985).astype(np.float32); sugar = np.clip(blur(sugar, .8) * 4, 0, 1)
    c = mix(c, hexc('#e8c8a0'), sugar * .6)
    return {'c': c, 'h': h, 'r': .85 - sugar * .5 + (f * .03), 'ao': cavity(h, 5, 2.5), 'n': normals(h, .015), 'src': ['Cork003']}


def soft():
    """Smooth, gently uneven surface shared by icing, wax, ceramic, bone and paint."""
    n = 512
    a = noise(n, 3, 121, 4); b = noise(n, 16, 122, 3); s = noise(n, 6, 123, 3, aniso=(1, 4))
    h = np.clip(.5 + (a - .5) * .8 + (b - .5) * .25 + (s - .5) * .2, 0, 1)
    v = .8 + (a - .5) * .06 + (b - .5) * .03
    return {'c': np.dstack([v] * 3), 'h': h, 'r': np.clip(.5 + (a - .5) * .6 + (b - .5) * .4, 0, 1), 'ao': np.ones((n, n), np.float32), 'n': normals(h, .006), 'src': []}


def icing():
    n = 512
    x, y = grid(n)
    w1, w2 = noise(n, 3, 131, 3), noise(n, 3, 132, 3)
    swirl = .5 + .5 * np.sin((x * 2 + w1 * 1.2) * 2 * math.pi)
    swirl2 = .5 + .5 * np.sin((y * 3 + w2 * 1.2) * 2 * math.pi)
    h = blur(np.clip(swirl * .4 + swirl2 * .2 + noise(n, 4, 133, 3) * .5 - .05, 0, 1), 4)
    sp = (white(n, 134) > .996).astype(np.float32); sp = np.clip(blur(sp, .7) * 3, 0, 1)
    v = .86 + (h - .5) * .08
    return {'c': np.dstack([v] * 3), 'h': h, 'r': .45 + .2 * (1 - h) - sp * .4, 'ao': cavity(h, 8, 1.5), 'n': normals(h, .012), 'src': []}


def candy():
    n = 512
    x, y = grid(n)
    w = (noise(n, 3, 141, 2) - .5) * .04
    s = ((x + y) * 4 + w * 4) % 1
    band = ss(.0, .03, s) * (1 - ss(.42, .45, s))
    thin = ss(.62, .64, s) * (1 - ss(.72, .74, s))
    c = mix(hexc('#f6efe6'), hexc('#d8202c'), band)
    c = mix(c, hexc('#2e9a50'), thin)
    h = np.clip(.5 + .3 * blur(band, 3) + (noise(n, 6, 142) - .5) * .3, 0, 1)
    return {'c': c, 'h': h, 'r': .12 + .1 * noise(n, 8, 143), 'ao': np.ones((n, n), np.float32), 'n': normals(h, .01), 'src': []}


def stained():
    n = N; rng = np.random.default_rng(151)
    # leaded quarries with a roundel
    x, y = grid(n)
    u, v = x * 8 + y * 4, x * 8 - y * 4
    iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - iu, v - iv
    d = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) * n / 9
    cx = ((iu + .5) + (iv + .5)) / 16; cy = ((iu + .5) - (iv + .5)) / 8
    key = (np.round((cx % 1) * 16).astype(int) * 31 + np.round((cy % 1) * 8).astype(int) * 17) % 97
    pal = np.array([hexc(c) for c in ['#c8d4dc', '#b4c8d8', '#d8dcd8', '#a8bcd0', '#d8ccb0', '#c0ccd8']])
    c = pal[rng.integers(0, len(pal), 97)][key]
    # roundels
    for ox, oy in ((.5, .5), (0, 0), (1, 0), (0, 1), (1, 1)):
        px, py = x - ox, y - oy; r = np.hypot(px, py); a = np.arctan2(py, px)
        R = .3
        inside = r < R
        seg = np.floor((a + math.pi) / (2 * math.pi) * 12).astype(int) % 12
        ring = (r > R * .45).astype(int)
        cols = np.array([hexc(q) for q in ['#a83a40', '#4a6aa8', '#5a8a6a', '#d0a050']])
        cc = cols[(seg + ring * 1 + (0 if ox == .5 else 2)) % 4]
        cc = np.where((r < R * .2)[..., None], hexc('#f0c040'), cc)
        fa = ((a + math.pi) / (2 * math.pi) * 12) % 1
        da = np.minimum(fa, 1 - fa) * (2 * math.pi / 12) * r * n
        dr = np.minimum(np.minimum(np.abs(r - R * .45), np.abs(r - R * .2)), np.abs(r - R)) * n
        dd = np.where(r < R * .2, dr, np.minimum(da, dr))
        c = np.where(inside[..., None], cc, c)
        d = np.where(inside, dd, np.minimum(d, (r - R) * n))
    streak = noise(n, 6, 152, 4, aniso=(1, 3)); bub = noise(n, 30, 153, 2)
    c = c * (.75 + .4 * streak + .15 * (bub - .5))[..., None]
    lead = 1 - ss(3, 5, d)
    c = c * (.7 + .3 * ss(3, 18, d))[..., None]
    c = mix(c, hexc('#2a2826'), lead)
    h = np.clip(.3 + (bub - .5) * .15 + (streak - .5) * .2, 0, 1)
    h = mix(h, 1 - (np.clip(d, 0, 5) / 5) ** 2 * .5, lead)
    return {'c': c, 'h': h, 'r': mix(.1 + .15 * bub, .6, lead), 'ao': .7 + .3 * ss(3, 10, d), 'n': normals(blur(h, 1), .01), 'm': 1 - lead, 'src': []}


def wood_painted():
    n = N
    S = scan('Wood062', n)
    l = lum(S['c']); l = l - blur(l, 60); l = l / l.std(); h = norm(blur(l, 1.5), 1, 99)
    v = np.clip(.8 + l * .025, 0, 1)
    return {'c': np.dstack([v] * 3), 'h': h, 'r': np.clip(.45 + l * .06, 0, 1), 'ao': cavity(h, 4, 1), 'n': normals(h, .003), 'src': ['Wood062']}
