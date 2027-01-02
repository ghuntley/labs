# Shared surface detail, decals and foliage normals.
# usage: detail.py <work dir> <assets dir>
#   detail.webp  8 stacked 256px layers for modelled props: R,G normal x,y  B albedo variation
#   detail2.webp same layers: R height  G roughness variation
#   wear.webp    tileable imperfections: R smudges  G scratches  B chips
#   decals.webp  4x4 atlas of stains, cracks, leaks and marks
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

S = 256
rng = np.random.default_rng(11)

def fbm(n=S, base=4, oct=5, aniso=(1, 1), seed=None):
    r = np.random.default_rng(seed) if seed is not None else rng
    out = np.zeros((n, n)); amp = 1; tot = 0
    for o in range(oct):
        cy, cx = max(1, int(base * aniso[0]) << o), max(1, int(base * aniso[1]) << o)
        if cy > n or cx > n: break
        g = r.random((cy, cx))
        g = np.pad(g, 2, mode='wrap')
        z = ndimage.zoom(g, (n / cy, n / cx), order=3, mode='grid-wrap', grid_mode=True)
        oy, ox = int(round(2 * n / cy)), int(round(2 * n / cx))
        out += amp * z[oy:oy + n, ox:ox + n]; tot += amp; amp *= .5
    out /= tot
    return (out - out.min()) / (out.max() - out.min() + 1e-9)

def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')
def norm(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(h - l, 1e-6), 0, 1)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def normals(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    l = np.sqrt(dx * dx + dy * dy + 1)
    return -dx / l, -dy / l  # tilt along +u and +v (v runs down the image)

def strokes(n, count, length, width, curve=.3, angle=None, spread=math.pi, seed=0):
    r = np.random.default_rng(seed); im = Image.new('L', (n * 2, n * 2)); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = r.random(2) * n * 2; a = (angle if angle is not None else 0) + (r.random() - .5) * 2 * spread
        L = length * 2 * (.4 + r.random()); v = int(90 + r.random() * 165); pts = [(x, y)]
        for _ in range(8):
            a += (r.random() - .5) * curve; x += math.cos(a) * L / 8; y += math.sin(a) * L / 8; pts.append((x, y))
        for ox in (-2 * n, 0, 2 * n):
            for oy in (-2 * n, 0, 2 * n): d.line([(px + ox, py + oy) for px, py in pts], fill=v, width=max(1, int(width * 2 * (.5 + r.random()))))
    return np.asarray(im.resize((n, n), Image.LANCZOS)).astype(np.float32) / 255

def scan(work, k, s, m='L', crop=1.0):
    im = Image.open(f'{work}/tex/{k}_{s}.jpg').convert(m)
    if crop < 1: w = int(im.width * crop); im = im.crop((0, 0, w, w))
    return np.asarray(im.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255

def hp(a, s=24): return a - blur(a, s)

def cells(n, count, seed):
    r = np.random.default_rng(seed); p = r.random((count, 2)) * n
    y, x = np.mgrid[0:n, 0:n]; d1 = np.full((n, n), 1e9); d2 = d1.copy()
    for px, py in p:
        dx = np.abs(x - px); dx = np.minimum(dx, n - dx); dy = np.abs(y - py); dy = np.minimum(dy, n - dy); d = np.sqrt(dx * dx + dy * dy)
        d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = np.minimum(d1, d)
    return d1, d2

def layers(work):
    L = []
    y, x = np.mgrid[0:S, 0:S] / S
    # 0 matte: fine pitting
    h = fbm(base=8, seed=1) * .6 + fbm(base=32, oct=3, seed=2) * .4
    L.append((norm(h), 2.0, norm(fbm(base=4, seed=3)) * .6 + norm(h) * .4, norm(fbm(base=6, seed=4))))
    # 1 paint: orange peel, a few scratches and chips
    sc = strokes(S, 26, 50, 1, seed=5); ch = ss(.72, .78, fbm(base=10, seed=6)) * ss(.45, .6, fbm(base=3, seed=7))
    h = .7 + (fbm(base=24, oct=3, seed=8) - .5) * .25 - sc * .5 - ch * .5
    L.append((np.clip(h, 0, 1), 2.5, np.clip(.5 + (fbm(base=4, seed=9) - .5) * .5 + sc * .3 - ch * .4, 0, 1), np.clip(.5 + (fbm(base=5, seed=10) - .5) * .8 + ch * .4 + sc * .2, 0, 1)))
    # 2 wood grain along u
    w = fbm(base=3, aniso=(2, 1), seed=11); g = fbm(base=2, aniso=(16, 1), oct=4, seed=12)
    rings = .5 + .5 * np.sin((y * 14 + w * 3 + g * .8) * 2 * np.pi)
    h = norm(rings * .5 + g * .5)
    L.append((h, 1.6, norm(rings * .6 + g * .4 + (w - .5) * .5), norm(1 - h * .6 + g * .4)))
    # 3 brushed, dented metal
    br = fbm(base=2, aniso=(32, 1), oct=3, seed=13); dent = fbm(base=4, oct=3, seed=14); sc = strokes(S, 40, 60, 1, seed=15)
    h = norm(dent * .7 + br * .3 - sc * .3)
    L.append((h, 2.0, norm(br * .5 + dent * .5 + sc * .4), norm(br * .6 + fbm(base=5, seed=16) * .6 - sc * .3)))
    # 4 woven cloth with soft folds
    weave = (np.sin(x * 2 * np.pi * 48) * np.sin(y * 2 * np.pi * 48)) * .5 + .5
    fold = fbm(base=3, aniso=(1, 2), oct=4, seed=17)
    h = norm(fold * .8 + weave * .2)
    L.append((h, 4.0, norm(fold * .6 + weave * .25 + fbm(base=16, oct=2, seed=18) * .3), norm(fbm(base=6, seed=19))))
    # 5 stone
    c = scan(work, 'fort', 'c'); hh = scan(work, 'fort', 'h'); r = scan(work, 'fort', 'r')
    L.append((norm(hp(hh, 30)), 4.0, norm(hp(c, 30)), norm(hp(r, 40))))
    # 6 organic: scales and pores
    d1, d2 = cells(S, 160, 20); sc = ss(0, 6, d2 - d1)
    h = norm(sc * .7 + fbm(base=6, seed=21) * .3)
    L.append((h, 2.5, norm(sc * .5 + fbm(base=5, seed=22) * .6), norm(1 - sc * .5 + fbm(base=8, seed=23) * .5)))
    # 7 concrete / plaster
    c = scan(work, 'stucco', 'c'); hh = scan(work, 'concrete', 'h'); r = scan(work, 'stucco', 'r')
    L.append((norm(hp(hh, 20) * 3 + fbm(base=32, oct=3, seed=24) * .05), 2.5, norm(hp(c, 30)), norm(hp(r, 40))))
    A, B = [], []
    for h, k, alb, rough in L:
        nx, ny = normals(blur(h, .5), k)
        A.append(np.stack([nx * .5 + .5, ny * .5 + .5, alb], 2)); B.append(np.stack([h, rough, np.full_like(h, .5)], 2))
    return np.concatenate(A), np.concatenate(B)

def wear():
    n = 512
    smudge = norm(fbm(n, 4, 6, seed=31) * .8 + blur(strokes(n, 40, 140, 16, curve=.6, seed=32), 10) * .8)
    scratch = np.maximum(strokes(n, 140, 70, 1.5, seed=33), strokes(n, 100, 30, 1.5, angle=.4, spread=.3, seed=34) * .8)
    scratch *= ss(.2, .5, fbm(n, 4, 3, seed=35))
    chips = norm(fbm(n, 12, 5, seed=36) * .65 + fbm(n, 48, 3, seed=37) * .35)
    return np.stack([smudge, scratch, chips], 2)

# ---------------------------------------------------------------- decals
D = 256
yy, xx = (np.mgrid[0:D, 0:D] + .5) / D * 2 - 1
rad = np.hypot(xx, yy)
edge = ss(1.0, .8, np.maximum(abs(xx), abs(yy)))

def crack(seed, branches=5, w=3):
    r = np.random.default_rng(seed); im = Image.new('L', (D * 2, D * 2)); d = ImageDraw.Draw(im)
    def walk(x, y, a, L, w, depth):
        a0 = a
        for i in range(L):
            a += (r.random() - .5) * .7; a += (a0 - a) * .25; nx, ny = x + math.cos(a) * 9, y + math.sin(a) * 9
            d.line([(x, y), (nx, ny)], fill=255, width=max(1, int(w * (1 - i / L) + 1))); x, y = nx, ny
            if depth < 2 and r.random() < .07: walk(x, y, a + (r.random() - .5) * 2.4, int(L * .5), w * .6, depth + 1)
    for b in range(branches):
        a = b / branches * 6.283 + r.random() * .6 if branches > 2 else (0.3 + b * 3.14 + r.random() * .4)
        walk(D, D, a, 24, w * 2, 0)
    return np.asarray(im.resize((D, D), Image.LANCZOS)).astype(np.float32) / 255

def rgba(col, a):
    col = np.broadcast_to(np.asarray(col, np.float32), (D, D, 3)) if np.ndim(col) == 1 else col
    return np.concatenate([np.clip(col, 0, 1), np.clip(a * edge, 0, 1)[..., None]], 2)

def blob(seed, r0=.6, rough=.5):
    return r0 - rad + (fbm(D, 4, 5, seed=seed) - .5) * rough

def decals():
    out = []
    F = lambda s, b=6, **k: fbm(D, b, 5, seed=s, **k)
    tint = lambda c, v: np.asarray(c)[None, None] * (.7 + .6 * v[..., None])
    # 0 branching crack
    c = crack(1, 5); out.append(rgba((.06, .05, .04), np.maximum(c, blur(c, 4) * .5) * .9))
    # 1 long crack
    c = crack(2, 2, 4); out.append(rgba((.06, .05, .04), np.maximum(c, blur(c, 5) * .5) * .9))
    # 2 grime blotch
    b = blob(3, .55, .8); out.append(rgba(tint((.16, .13, .1), F(4)), ss(0, .4, b) * (.35 + .5 * F(5, 8))))
    # 3 oil stain
    b = blob(6, .5, .6); out.append(rgba((.03, .03, .035), ss(0, .15, b) * (.55 + .35 * F(7)) + ss(.02, 0, abs(b)) * .2))
    # 4 water leak running down from the top
    st = fbm(D, 2, 4, aniso=(1, 10), seed=8); ln = fbm(D, 6, 2, aniso=(1, 4), seed=9)[0]
    t = (yy + 1) / 2; a = ss(.0, .5, (ln[None] * 1.1 + .1) - t) * ss(.35, .7, st) * ss(1, .5, abs(xx))
    out.append(rgba(tint((.14, .12, .09), st), a * .75))
    # 5 rust streak
    st = fbm(D, 2, 4, aniso=(1, 8), seed=10); a = ss(.9, .0, t + (st - .5) * .6) * ss(.7, .0, abs(xx) + (st - .5) * .5)
    out.append(rgba(tint((.42, .2, .08), st), a * .8))
    # 6 water tide mark
    b = blob(11, .6, .4); ring = ss(.06, 0, abs(b)) + ss(.05, 0, abs(b - .18)) * .5
    out.append(rgba((.3, .24, .15), ring * .5 + ss(0, .1, b) * .18))
    # 7 moss
    b = blob(12, .6, .9); m = F(13, 24); out.append(rgba(tint((.2, .27, .1), m), ss(0, .25, b + (m - .5) * .4) * .85))
    # 8 peeling plaster showing brick
    b = blob(14, .6, .7); row = np.floor((yy + 1) * 8); bx = ((xx + 1) * 4 + row % 2 * .5) % 1; by = ((yy + 1) * 8) % 1
    joint = ((bx < .06) | (by < .12)).astype(np.float32); var = (np.sin(row * 12.9 + np.floor((xx + 1) * 4 + row % 2 * .5) * 78.2) * 437.5) % 1
    col = tint((.36, .22, .17), var * .5 + F(15, 16) * .5) * (1 - joint[..., None]) + joint[..., None] * np.array([.4, .37, .33]) * (.8 + .3 * F(25, 12))[..., None]
    rim = ss(.08, 0, abs(b))[..., None]; out.append(rgba(col * (1 - rim * .5), ss(-.01, .02, b)))
    # 9 soot
    b = blob(16, .55, .7); out.append(rgba((.03, .03, .03), ss(-.1, .5, b) * .85))
    # 10 scuffs and footprints
    sc = strokes(D, 40, 50, 2, angle=0, spread=.5, seed=17); out.append(rgba((.08, .07, .06), sc * ss(.9, .3, rad) * .6))
    # 11 scattered leaves
    im = Image.new('RGBA', (D * 2, D * 2)); r = np.random.default_rng(18)
    for _ in range(46):
        a = r.random() * 6.28; q = math.sqrt(r.random()) * 190; cx, cy = D + math.cos(a) * q, D + math.sin(a) * q
        lf = Image.new('RGBA', (60, 60)); col = [(120, 80, 30), (90, 70, 30), (140, 95, 35), (80, 85, 35), (70, 50, 30)][r.integers(5)]
        dd = ImageDraw.Draw(lf); dd.ellipse((12, 22, 48, 38), fill=col + (255,)); dd.line((12, 30, 48, 30), fill=tuple(int(v * .6) for v in col) + (255,), width=2)
        im.alpha_composite(lf.rotate(r.random() * 360, resample=Image.BICUBIC), (int(cx) - 30, int(cy) - 30))
    a = np.asarray(im.resize((D, D), Image.LANCZOS)).astype(np.float32) / 255; a[..., :3][a[..., 3] < .05] = (.4, .3, .15); out.append(a)
    # 12 manhole cover
    ringm = ss(.8, .78, rad); grid = ((np.abs(((xx + yy) * 6) % 1 - .5) < .12) | (np.abs(((xx - yy) * 6) % 1 - .5) < .12)).astype(np.float32)
    v = .16 + grid * .1 * (rad < .66) + ss(.03, 0, abs(rad - .7)) * .12 + (F(19, 8) - .5) * .08
    out.append(rgba(np.stack([v, v * .97, v * .95], 2), ringm))
    # 13 drain grate
    box = ((abs(xx) < .8) & (abs(yy) < .5)).astype(np.float32); bars = ((abs((xx * 7) % 1 - .5) < .22) | (abs(xx) > .7) | (abs(yy) > .4)).astype(np.float32)
    v = .03 + bars * (.2 + F(20, 8) * .1); out.append(rgba(np.stack([v, v, v], 2), box))
    # 14 faded poster with abstract blocks, no lettering
    pm = ((abs(xx) < .62) & (abs(yy) < .85)).astype(np.float32) * ss(-.1, .0, .95 - rad * .8 + (F(21, 8) - .5) * .9 + .2)
    col = np.ones((D, D, 3)) * np.array([.72, .66, .52])
    col[(abs(xx) < .5) & (yy > -.72) & (yy < -.5)] = (.45, .2, .15)
    col[(abs(xx) < .45) & (yy > -.4) & (yy < .2)] = (.3, .33, .33)
    col[(abs(xx) < .45) & (yy > -.05 - .2 * np.sin(xx * 5)) & (yy < .2)] = (.2, .22, .2)
    for i in range(5): col[(abs(yy - (.32 + i * .09)) < .02) & (abs(xx) < .45 - (i % 2) * .15)] = (.25, .23, .2)
    col = col * (.6 + .45 * F(22, 5))[..., None]; out.append(rgba(col, pm * .92))
    # 15 hazard chevrons, worn
    pm = ((abs(xx) < .9) & (abs(yy) < .3)).astype(np.float32); ch = (((xx + yy) * 3) % 1 < .5)[..., None]
    col = np.where(ch, np.array([.75, .58, .1]), np.array([.08, .08, .08])); out.append(rgba(col, pm * ss(.3, .5, F(23, 10)) * .85))
    A = np.zeros((D * 4, D * 4, 4), np.float32)
    for i, d in enumerate(out): A[(i // 4) * D:(i // 4 + 1) * D, (i % 4) * D:(i % 4 + 1) * D] = d
    return A

def save(a, p, q=80):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(p, quality=q, method=6, **({'exact': True} if a.shape[2] == 4 else {}))
    print(p, os.path.getsize(p) // 1024, 'KB')

def foliage(out):
    im = Image.open(f'{out}/foliage.webp').convert('RGBA').resize((1024, 512), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255
    l = a[..., :3].mean(2); h = ndimage.gaussian_filter(l, 1.0) * .6 + ndimage.gaussian_filter(a[..., 3], 4) * .4
    nx, ny = normals(h, 5)
    thick = np.clip(ndimage.gaussian_filter(a[..., 3], 6) * (1.1 - l * 1.5), 0, 1)
    save(np.stack([nx * .5 + .5, ny * .5 + .5, thick], 2), f'{out}/foliage_n.webp', 70)

if __name__ == '__main__':
    work, out = sys.argv[1:3]
    A, B = layers(work); save(A, f'{out}/detail.webp', 78); save(B, f'{out}/detail2.webp', 70)
    save(wear(), f'{out}/wear.webp', 75); save(decals(), f'{out}/decals.webp', 80); foliage(out)
