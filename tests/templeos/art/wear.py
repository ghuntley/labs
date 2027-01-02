"""Paint the maps that age surfaces.
usage: python3 wear.py WORKDIR OUTDIR
wear.webp    tileable: R smudges, G scratches and scuffs, B rain streaks
decals.webp  4x5 cells of 256: R coverage, G shade, B relief (0.5 is flat)
detail.webp  4x2 cells of 256 for models: rg normal, b height. Cell 0 holds
             smudges, scratches and chips instead."""
import sys, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

W, OUT = sys.argv[1], sys.argv[2]
u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def fbm(n, beta=2.0, ax=1, ay=1, seed=0):
    r = np.random.default_rng(seed); F = np.fft.fft2(r.standard_normal((n, n)))
    fy = np.fft.fftfreq(n)[:, None] * ay; fx = np.fft.fftfreq(n)[None, :] * ax; f = np.sqrt(fx ** 2 + fy ** 2); f[0, 0] = 1
    o = np.real(np.fft.ifft2(F / f ** (beta / 2))); return (o - o.mean()) / o.std()

def canvas(n): im = Image.new('L', (n, n), 0); return im, ImageDraw.Draw(im)
arr = lambda im: np.asarray(im).astype(np.float32) / 255

def scratches(n, count, seed, L=(.03, .2), wrap=True, ang=None):
    k = 2; im, d = canvas(n * k); r = random.Random(seed); N = n * k
    for _ in range(count):
        x, y = r.uniform(0, N), r.uniform(0, N); a = r.uniform(0, math.pi) if ang is None else ang + r.gauss(0, .25)
        l = r.uniform(*L) * N; bend = r.gauss(0, .5); v = r.randint(70, 255); w = r.choice([1, 1, 2, 2, 3])
        pts = [(x, y)]
        for i in range(8): a += bend / 8; x += math.cos(a) * l / 8; y += math.sin(a) * l / 8; pts.append((x, y))
        for ox in ((-N, 0, N) if wrap else (0,)):
            for oy in ((-N, 0, N) if wrap else (0,)): d.line([(p + ox, q + oy) for p, q in pts], fill=v, width=w)
    return arr(im.resize((n, n), Image.LANCZOS))

# ------------------------------------------------------------------ wear
N = 512
smudge = fbm(N, 2.6, seed=101) * .7 + fbm(N, 1.6, seed=102) * .3
scuff = np.maximum(scratches(N, 260, 3), sm(1.0, 2.2, fbm(N, 2.2, 3, 1, 103)) * .45 * (.6 + .4 * fbm(N, 1.2, seed=104)))
streak = fbm(N, 2.0, 1, 9, 105) * .8 + fbm(N, 1.4, 1, 5, 106) * .3
Image.fromarray(u8(np.dstack([smudge * .22 + .5, scuff, streak * .22 + .5]))).save(f'{OUT}/wear.webp', quality=82, method=6)

# ------------------------------------------------------------------ decals
C = 256; S = 512
yy, xx = (np.mgrid[0:S, 0:S] + .5) / S * 2 - 1; R = np.hypot(xx, yy); A = np.arctan2(yy, xx)
edge = sm(1.0, .72, R)
F = lambda seed, beta=2.2, ax=1, ay=1: fbm(S, beta, ax, ay, seed)

def crack(seed, n=3, w0=7):
    im, d = canvas(S); r = random.Random(seed)
    def run(x, y, a, l, w, depth):
        a0 = a
        for i in range(int(l)):
            a += r.gauss(0, .4) + (a0 - a) * .3; st = 9; x2, y2 = x + math.cos(a) * st, y + math.sin(a) * st
            ww = max(1, w * (1 - i / l)); d.line((x, y, x2, y2), fill=255, width=int(ww + .5)); d.ellipse((x2 - ww / 2, y2 - ww / 2, x2 + ww / 2, y2 + ww / 2), fill=255)
            x, y = x2, y2
            if depth < 2 and r.random() < .16: run(x, y, a + r.choice([-1, 1]) * r.uniform(.5, 1.1), (l - i) * .6, ww * .7, depth + 1)
    a0 = r.uniform(0, 6.3)
    for i in range(n): run(S / 2, S / 2, a0 + i * 6.28 / n + r.uniform(-.3, .3), r.uniform(18, 26), w0, 0)
    return arr(im)

def d_crack(seed, n, w):
    c = crack(seed, n, w); halo = ndimage.gaussian_filter(c, 10)
    cov = np.clip(ndimage.gaussian_filter(c, .8) * 1.2 + halo * .9, 0, 1) * edge
    return cov, 1 - c * .9 - halo * .5, .5 - ndimage.gaussian_filter(c, 1.6) * .5

def d_stain(seed):
    f = F(seed) * .28 + F(seed + 1, 1.6) * .08; m = sm(.75, .55, R + f)
    rim = sm(.1, .5, m) * sm(.95, .55, m)
    return np.clip(m * .45 + rim * .4 + m * F(seed + 2) * .15, 0, 1) * edge, .7 - rim * .4 + F(seed + 3) * .1, np.full_like(R, .5)

def d_drip(seed):
    r = random.Random(seed); im, d = canvas(S)
    for _ in range(26):
        x = S / 2 + r.gauss(0, 70); l = r.uniform(.25, .95) * S; w = r.uniform(3, 16); v = r.randint(90, 255)
        d.polygon([(x - w, 30), (x + w, 30), (x + w * .2, l), (x - w * .2, l)], fill=v)
    d.ellipse((S / 2 - 150, 10, S / 2 + 150, 90), fill=200)
    m = ndimage.gaussian_filter(arr(im), (6, 3)) * (.75 + .3 * F(seed, 2, 1, 6))
    m *= sm(-1, -.85, yy) * sm(1, .3, yy) * sm(1, .6, np.abs(xx))
    return np.clip(m, 0, 1), .8 - m * .4, .5 + m * .05

def d_moss(seed):
    f = F(seed) * .3; g = F(seed + 1, 1.5)
    m = sm(.8, .45, R + f + g * .12); clump = sm(-1.2, .8, g + F(seed + 2, 2.4) * .6)
    return np.clip(m * (.35 + clump), 0, 1) * edge, .35 + .6 * clump, .5 + m * clump * .4

def d_soot(seed):
    f = F(seed, 2.4) * .2; rays = F(seed + 1, 2.0)
    m = np.clip(1.15 - R * 1.25 + f + .12 * rays, 0, 1) ** 1.3
    return m * edge, .2 + .5 * (1 - m), .5 - m * .1 * (F(seed + 2, 1.5) * .5 + .5)

def d_scuff(seed):
    s = scratches(S, 220, seed, (.05, .3), False, .3); m = sm(.9, .2, R + F(seed) * .2)
    return np.clip(s * 1.3 + .25 * sm(-.5, 1.5, F(seed + 1)), 0, 1) * m, .5 + s * .5, .5 - s * m * .3

def d_leaves(seed, n=110):
    r = random.Random(seed); cov, shade = np.zeros((S, S)), np.zeros((S, S))
    for _ in range(n):
        a, q = r.uniform(0, 6.3), abs(r.gauss(0, .38)) * S / 2
        if q > S * .42: continue
        cx, cy = S / 2 + math.cos(a) * q, S / 2 + math.sin(a) * q; b = r.uniform(0, 6.3); L = r.uniform(9, 20); Wd = L * r.uniform(.3, .5)
        pts = [(cx + math.cos(b) * t * L - math.sin(b) * s * Wd * math.sin((t + 1) * math.pi / 2), cy + math.sin(b) * t * L + math.cos(b) * s * Wd * math.sin((t + 1) * math.pi / 2)) for s, ts in ((1, np.linspace(-1, 1, 7)), (-1, np.linspace(1, -1, 7))) for t in ts]
        im, d = canvas(S); d.polygon(pts, fill=255); m = arr(im); v = r.uniform(.25, 1)
        shade = shade * (1 - m) + m * v; cov = np.maximum(cov, m)
    return cov, shade, .5 + ndimage.gaussian_filter(cov, 2) * .3

def d_grit(seed):
    r = random.Random(seed); cov, shade = np.zeros((S, S)), np.zeros((S, S))
    a, da = canvas(S); b, db = canvas(S)
    for _ in range(420):
        t, q = r.uniform(0, 6.3), abs(r.gauss(0, .4)) * S / 2
        if q > S * .45: continue
        x, y, s = S / 2 + math.cos(t) * q, S / 2 + math.sin(t) * q, r.uniform(1.5, 7) * (1.6 if r.random() < .08 else 1)
        e = (x - s, y - s * .8, x + s, y + s * .8); da.ellipse(e, fill=255); db.ellipse(e, fill=r.randint(60, 255))
    cov = arr(a); return cov, arr(b), .5 + ndimage.gaussian_filter(cov, 2.5) * .45

def d_puddle(seed):
    f = ndimage.gaussian_filter(F(seed, 3.2), 12) * .3; m = sm(.62, .56, R + f); wet = sm(.9, .55, R + f)
    return np.clip(m * .9 + wet * .35, 0, 1) * edge, m, np.full_like(R, .5)

def d_tyre(seed):
    # two dark tracks running along y
    t = np.exp(-((np.abs(xx) - .45) / .13) ** 4); tread = .75 + .25 * np.sin(yy * 90 + np.abs(xx) * 30)
    return np.clip(t * tread * (.7 + .3 * F(seed, 2, 1, 8)), 0, 1) * sm(1, .5, np.abs(yy)), np.full_like(R, .3), np.full_like(R, .5)

def d_inlay(seed):
    """a worn rosette set into paving"""
    ring = lambda r0, w: sm(w, w * .6, np.abs(R - r0))
    pet = sm(.02, -.02, R - (.5 + .16 * np.cos(A * 12))) * sm(-.02, .02, R - (.42 + .14 * np.cos(A * 12)))
    star = sm(.02, -.02, R - (.2 + .12 * np.abs(np.cos(A * 4))))
    m = np.clip(ring(.9, .035) + ring(.8, .015) + pet + star + ring(.36, .015), 0, 1)
    worn = sm(-1.6, -.4, F(seed, 2.0))
    return m * (.35 + .65 * worn), .6 + .4 * worn, .5 + ndimage.gaussian_filter(m, 2) * .35

def d_glyph(seed):
    """a carved cartouche"""
    im, d = canvas(S); r = random.Random(seed)
    d.rounded_rectangle((150, 40, 362, 472), 100, outline=255, width=12)
    for i in range(5):
        y = 110 + i * 72; k = r.randrange(5); x = 256
        if k == 0: d.ellipse((x - 26, y - 26, x + 26, y + 26), outline=255, width=9)
        elif k == 1: [d.line([(x - 55 + j * 14, y + o + (8 if j % 2 else -8)) for j in range(9)], fill=255, width=7) for o in (-12, 12)]
        elif k == 2: d.polygon([(x, y - 28), (x + 40, y + 24), (x - 40, y + 24)], outline=255, width=8)
        elif k == 3: d.arc((x - 55, y - 30, x + 55, y + 30), 180, 360, fill=255, width=9); d.arc((x - 55, y - 30, x + 55, y + 30), 0, 180, fill=255, width=9); d.ellipse((x - 12, y - 12, x + 12, y + 12), fill=255)
        else: [d.line((x + o, y - 26, x + o, y + 26), fill=255, width=9) for o in (-36, -12, 12, 36)]
    c = arr(im) * (.55 + .45 * sm(-1.5, 0, F(seed)))
    return c, 1 - c * .7, .5 - ndimage.gaussian_filter(c, 2.5) * .45

def d_hazard(seed):
    band = (np.abs(yy) < .32) & (np.abs(xx) < .94); st = (np.floor((xx + yy) * 5) % 2)
    worn = sm(-1.3, -.3, F(seed, 1.8)); return band * (.3 + .7 * worn), st.astype(float), np.full_like(R, .5) + band * .05

def d_vent(seed):
    box = (np.abs(xx) < .8) & (np.abs(yy) < .8); inner = (np.abs(xx) < .68) & (np.abs(yy) < .68)
    slat = inner & ((yy * 7) % 1 < .55)
    bolt = np.zeros_like(R)
    for sx in (-1, 1):
        for sy in (-1, 1): bolt = np.maximum(bolt, sm(.05, .035, np.hypot(xx - sx * .74, yy - sy * .74)))
    return box.astype(float), np.where(slat, .05, np.where(inner, .6, .8)) + bolt * .2, np.where(slat, .1, np.where(inner, .5, .7)) + bolt * .2

def d_print(seed):
    """a pair of footprints"""
    m = np.zeros_like(R)
    for sx, oy in ((-1, .3), (1, -.3)):
        x, y = xx - sx * .3, yy - oy
        m = np.maximum(m, sm(1, .8, np.hypot(x / .15, (y + .15) / .22))); m = np.maximum(m, sm(1, .8, np.hypot(x / .11, (y - .25) / .13)))
    m = ndimage.gaussian_filter(m, 3) * (.8 + .2 * F(seed))
    return np.clip(m, 0, 1), 1 - m * .6, .5 - m * .4

CELLS = [d_crack(1, 3, 7), d_crack(2, 2, 5), d_stain(10), d_stain(20), d_drip(3), d_drip(4), d_moss(30), d_moss(40),
         d_soot(50), d_scuff(60), d_leaves(70), d_grit(80), d_puddle(90), d_tyre(5), d_inlay(6), d_glyph(7)]
EXTRA = [d_hazard(8), d_vent(9), d_print(11), d_soot(55)]
atlas = np.zeros((C * 5, C * 4, 3), np.uint8); atlas[..., 2] = 128
for i, cell in enumerate(CELLS + EXTRA):
    t = np.dstack([np.broadcast_to(c, (S, S)) for c in cell]).astype(np.float32)
    t = t.reshape(C, 2, C, 2, 3).mean((1, 3)); t[..., 0] = np.clip(t[..., 0] * 1.04 - .04, 0, 1); 
    on = t[..., 0] > .02; idx = ndimage.distance_transform_edt(~on, return_distances=False, return_indices=True); t[..., 1] = t[..., 1][idx[0], idx[1]]
    t[:3, :, 0] = t[-3:, :, 0] = t[:, :3, 0] = t[:, -3:, 0] = 0
    atlas[(i // 4) * C:(i // 4 + 1) * C, (i % 4) * C:(i % 4 + 1) * C] = u8(t)
Image.fromarray(atlas).save(f'{OUT}/decals.webp', quality=80, method=6)

# ------------------------------------------------------------------ model detail
def scan(k, c='h'):
    return np.asarray(Image.open(f'{W}/tex/{k}_{c}.jpg').convert('RGB').resize((N, N), Image.LANCZOS)).astype(np.float32) / 255
def high(a, s=40): a = a - ndimage.gaussian_filter(a, s, mode='wrap'); return (a - a.mean()) / (a.std() + 1e-6)
def cells(n, seed):
    r = np.random.default_rng(seed); p = r.random((n, 2)) * N; y, x = np.mgrid[0:N, 0:N]; best = np.full((N, N), 1e9)
    for px, py in p:
        dx = np.abs(x - px); dx = np.minimum(dx, N - dx); dy = np.abs(y - py); dy = np.minimum(dy, N - dy); best = np.minimum(best, dx * dx + dy * dy)
    return np.sqrt(best) / (N / math.sqrt(n))
def nrm(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-gx, -gy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=2, keepdims=True)
v, u = np.mgrid[0:N, 0:N] / N
weave = np.sin(u * math.pi * 96) * np.sign(np.sin(v * math.pi * 48)) * .5 + np.sin(v * math.pi * 96) * np.sign(np.sin(u * math.pi * 48 + 1.57)) * .5
H = {
    1: fbm(N, 1.8, seed=11) * .5 + fbm(N, 1.0, 8, 1, 12) * .15 - scratches(N, 90, 5) * 1.5,   # grime and scratches
    2: high(scan('rock')[..., 0], 50) + fbm(N, 2.0, seed=13) * .5,                            # stone
    3: high(scan('wood')[..., 0].T, 40) + fbm(N, 1.8, 1, 10, 15) * .6,                        # wood
    4: weave + fbm(N, 2.6, seed=17) * .9,                                                     # cloth
    5: fbm(N, 2.0, seed=18),                                                                  # foliage
    6: fbm(N, 1.8, 1, 6, 19),                                                                 # fur
    7: cells(140, 20) * 2 + fbm(N, 2.5, seed=21) * .3,                                        # hammered
}
K = {1: 1.5, 2: 4, 3: 2.5, 4: 2.5, 5: 3, 6: 2.5, 7: 9}
det = np.zeros((512, 1024, 3), np.uint8)
small = lambda t: np.asarray(Image.fromarray(u8(t)).resize((256, 256), Image.LANCZOS))
chips = sm(.3, 1.3, fbm(N, 1.7, seed=120) + fbm(N, 2.4, seed=121) * .6)
det[:256, :256] = small(np.dstack([smudge * .22 + .5, scratches(N, 120, 8, (.08, .4)), chips]))
for i, h in H.items():
    h = (h - h.mean()) / h.std(); n = nrm(h, K[i] * .5)
    det[(i // 4) * 256:(i // 4 + 1) * 256, (i % 4) * 256:(i % 4 + 1) * 256] = small(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, h * .2 + .5]))
Image.fromarray(det).save(f'{OUT}/detail.webp', quality=72, method=6)
