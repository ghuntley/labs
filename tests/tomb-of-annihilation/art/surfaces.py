"""Extra surface data for the renderer: an imperfection map, a decal atlas, carved relief,
close-up detail for characters and photographed light for interiors and forest.
python surfaces.py [env grime decals relief detail]"""
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from fetch import ENV, hdri
from pack import OUT, save_img
from noise import spectral, worley, norm01, warp


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def mix(a, b, m): m = np.asarray(m)[..., None]; return np.asarray(a) * (1 - m) + np.asarray(b) * m


def read_hdr(path):
    d = open(path, 'rb').read(); i = d.index(b'\n\n') + 2; j = d.index(b'\n', i)
    _, h, _, w = d[i:j].split(); h, w = int(h), int(w); p = j + 1
    img = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0; row = bytearray()
            while x < w:
                n = d[p]; p += 1
                if n > 128: n -= 128; row += bytes([d[p]]) * n; p += 1
                else: row += d[p:p + n]; p += n
                x += n
            img[y, :, c] = np.frombuffer(bytes(row), np.uint8)
    e = img[..., 3].astype(np.float32); s = np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)
    return img[..., :3] * s[..., None]


def env():
    for name in ENV:
        img = read_hdr(hdri(name, '1k'))
        img = img.reshape(256, 2, 512, 2, 3).mean((1, 3))
        L = img.mean(-1); img = img * (0.3 / np.minimum(L, np.percentile(L, 99)).mean())
        save_img(np.sqrt(np.clip(img / 6.0, 0, 1)), f'tex/env_{name}.webp', 85); print('env', name, flush=True)


def strokes(n, count, seed, length=(20, 120), width=1, ang=None, spread=3.14, wrap=True):
    r = np.random.default_rng(seed); im = Image.new('L', (n, n)); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = r.uniform(0, n, 2); a = r.uniform(0, 6.28) if ang is None else ang + r.normal(0, spread); L = r.uniform(*length); v = int(r.uniform(90, 255))
        bend = r.normal(0, 0.15); pts = []
        for k in range(7):
            t = k / 6; aa = a + bend * t * 3; pts.append((x + math.cos(aa) * L * t, y + math.sin(aa) * L * t))
        for ox in ((-n, 0, n) if wrap else (0,)):
            for oy in ((-n, 0, n) if wrap else (0,)): d.line([(px + ox, py + oy) for px, py in pts], fill=v, width=width)
    return np.asarray(im, np.float32) / 255


def grime():
    """grime: smudges, scratches, pitting. wear: rain streaks, moss, chipping."""
    n = 512
    a = norm01(warp(spectral(n, 2.4, 21, lo=2), spectral(n, 3, 22) * 20, spectral(n, 3, 23) * 20))
    smudge = np.clip(a * 0.8 + 0.2 * norm01(spectral(n, 1.5, 24, lo=16)), 0, 1)
    scr = np.maximum(strokes(n, 160, 3, (15, 110)), ndimage.gaussian_filter(strokes(n, 60, 4, (40, 200), 2, 0.4, 0.3), 0.7, mode='wrap'))
    d1, d2, _ = worley(n, 48, 5); pit = np.clip(ss(0.35, 0.05, d1) * (norm01(spectral(n, 2, 6, lo=6)) > 0.45) + 0.5 * norm01(spectral(n, 1.0, 7, lo=50)), 0, 1)
    streak = norm01(spectral(n, 2.0, 8, lo=3, aniso=(0.25, 3.0)))
    save_img(np.dstack([smudge, scr, pit]), 'tex/grime.webp', 88)
    moss = norm01(spectral(n, 2.2, 31, lo=3) + 0.5 * spectral(n, 1.2, 32, lo=30))
    chips = norm01(spectral(n, 1.8, 33, lo=8))
    save_img(np.dstack([streak, moss, chips]), 'tex/wear.webp', 85)


def relief_pack(h, rough, k=4.0):
    gx = ndimage.sobel(h, 1, mode='wrap'); gy = ndimage.sobel(h, 0, mode='wrap')
    nx, ny = -gx * k, gy * k; l = np.sqrt(nx ** 2 + ny ** 2 + 1)
    return np.dstack([nx / l * .5 + .5, ny / l * .5 + .5, np.broadcast_to(rough, h.shape), 0.5 + 0.5 * np.clip(h, 0, 1)])


def canvas(n, f, ss_=2):
    im = Image.new('L', (n * ss_, n * ss_)); d = ImageDraw.Draw(im); f(d, n * ss_)
    return np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255


def glyph(d, x, y, s, r, w):
    """An invented carved sign inside a rounded cartouche."""
    d.rounded_rectangle([x, y, x + s, y + s], radius=s * 0.18, outline=255, width=w)
    cx, cy = x + s / 2, y + s / 2; k = r.integers(6); q = s * 0.3
    if k == 0:
        d.ellipse([cx - q, cy - q, cx + q, cy + q], outline=255, width=w); d.ellipse([cx - q * .3, cy - q * .3, cx + q * .3, cy + q * .3], fill=255)
    elif k == 1:
        pts = [(cx + math.cos(t) * q * t / 12, cy + math.sin(t) * q * t / 12) for t in np.linspace(0, 12, 60)]; d.line(pts, fill=255, width=w)
    elif k == 2:
        for i in range(3): d.line([cx - q, cy - q + i * q, cx + q, cy - q + i * q], fill=255, width=w)
        d.line([cx, cy - q, cx, cy + q], fill=255, width=w)
    elif k == 3:
        d.polygon([(cx, cy - q), (cx + q, cy + q), (cx - q, cy + q)], outline=255, width=w); d.ellipse([cx - q * .25, cy, cx + q * .25, cy + q * .5], fill=255)
    elif k == 4:
        for i in range(4): d.ellipse([cx - q + (i % 2) * q * 1.2, cy - q + (i // 2) * q * 1.2, cx - q * .2 + (i % 2) * q * 1.2, cy - q * .2 + (i // 2) * q * 1.2], fill=255)
    else:
        d.line([(cx - q + i * q / 2, cy + (q * .6 if i % 2 else -q * .6)) for i in range(5)], fill=255, width=w)


def relief():
    n = 512; r = np.random.default_rng(8)
    def draw(d, S):
        w = S // 110
        for i in range(4):
            for j in range(4):
                c = S / 4; glyph(d, i * c + c * .1, j * c + c * .1, c * .8, r, w)
        for i in range(5): d.line([i * S / 4, 0, i * S / 4, S], fill=255, width=w * 2); d.line([0, i * S / 4, S, i * S / 4], fill=255, width=w * 2)
    g = canvas(n, draw)
    nz = spectral(n, 2.0, 41, lo=3); fine = spectral(n, 1.2, 42, lo=30)
    h = 0.85 - 0.6 * ndimage.gaussian_filter(g, 1.6, mode='wrap') + 0.06 * nz + 0.02 * fine
    h = np.clip(h - 0.25 * ss(1.3, 2.2, spectral(n, 2, 43, lo=6)), 0, 1)
    base = mix(C('#6e6452'), C('#9a8c70'), norm01(nz)); base = base * (0.45 + 0.6 * h[..., None]) * (1 + 0.06 * fine[..., None])
    save_img(base, 'tex/carved.webp', 82); save_img(relief_pack(h, 0.85 - 0.1 * h, 3.0), 'tex/carved_n.webp', 85)
    # riveted bronze plates with seams
    y, x = np.mgrid[0:n, 0:n] / n; u, v = (x * 2) % 1, (y * 2) % 1; e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    h = ss(0.0, 0.03, e) * 0.7 + 0.1
    for cx in (0.1, 0.3, 0.5, 0.7, 0.9):
        for cy in (0.08, 0.92):
            for a, b in ((cx, cy), (cy, cx)): h = np.maximum(h, 0.8 + 0.2 * np.sqrt(np.clip(1 - ((u - a) ** 2 + (v - b) ** 2) / 0.0006, 0, 1)) - 0.8 * (((u - a) ** 2 + (v - b) ** 2) > 0.0006))
    inner = ss(0.0, 0.02, np.abs(e - 0.18)); h = h - 0.25 * (1 - inner) + 0.03 * nz
    patina = ss(0.4, 1.6, nz + (0.6 - h) * 3)
    col = mix(C('#b08a50') * (0.9 + 0.1 * fine[..., None]), C('#4a7a68'), patina * 0.7) * (0.4 + 0.7 * h[..., None])
    save_img(col, 'tex/bronze.webp', 82); save_img(relief_pack(h, 0.35 + 0.5 * patina, 3.0), 'tex/bronze_n.webp', 85)
    # gold coins
    rr = np.random.default_rng(2); H = np.zeros((n, n)); T = np.zeros((n, n))
    yy, xx = np.mgrid[-20:21, -20:21]
    for i in range(2600):
        cx, cy = rr.integers(0, n, 2); R = rr.uniform(9, 15); sq = rr.uniform(0.6, 1); a = rr.uniform(0, 3.14)
        p = (xx * math.cos(a) + yy * math.sin(a)) / R; q = (-xx * math.sin(a) + yy * math.cos(a)) / R / sq; dd = np.hypot(p, q)
        m = dd < 1; val = i / 2600 * 0.8 + 0.1 + 0.03 * (dd > 0.8) + 0.02 * p
        iy, ix = (yy + cy) % n, (xx + cx) % n; H[iy[m], ix[m]] = val[m]; T[iy[m], ix[m]] = rr.uniform(0.7, 1.15)
    cav = np.clip(1 + (H - ndimage.gaussian_filter(H, 6, mode='wrap')) * 12, 0.3, 1.3)
    save_img(C('#e0b040') * (T * cav)[..., None], 'tex/coins.webp', 82); save_img(relief_pack(ndimage.gaussian_filter(H, 0.8, mode='wrap'), 0.3, 14.0), 'tex/coins_n.webp', 85)


def decals():
    """4 x 4 atlas of surface decals."""
    n = 256; y, x = (np.mgrid[0:n, 0:n] + .5) / n * 2 - 1; rad = np.hypot(x, y); r = np.random.default_rng(5)
    edge = ss(1.0, 0.7, rad)
    N = lambda s, b=2.0, lo=2: spectral(n, b, s, lo=lo)
    out = []
    def add(col, a): out.append(np.dstack([np.broadcast_to(col, (n, n, 3)), np.clip(a, 0, 1)]))
    # 0 cracks
    def crack(d, S):
        def br(px, py, a, L, w, dep):
            for _ in range(int(L)):
                a += r.normal(0, .35); nx, ny = px + math.cos(a) * S * .03, py + math.sin(a) * S * .03
                d.line([px, py, nx, ny], fill=255, width=max(1, int(w))); px, py = nx, ny; w *= .93
                if dep < 3 and r.random() < .18: br(px, py, a + r.choice([-1, 1]) * .8, L * .5, w * .7, dep + 1)
        for i in range(4): br(S / 2, S / 2, i * 1.57 + r.uniform(0, 1), 14, S / 45, 0)
    c = canvas(n, crack); add(C('#15100c'), np.maximum(c, ndimage.gaussian_filter(c, 3) * .5) * edge)
    # 1 moss
    m = ss(0.2, 0.9, N(1) + (1 - rad) * 2.2 - 1.0 + N(2, 1, 30) * .4); add(mix(C('#2c3d14'), C('#6a7a2a'), norm01(N(3, 1.5, 12))), m * edge)
    # 2 grime drips
    st = spectral(n, 2, 4, lo=3, aniso=(0.2, 4)); a = ss(0.0, 1.2, st + 0.8 - (y + 1) * 1.3) * ss(1, .6, np.abs(x)) * ss(-1, -.85, y); add(C('#1c1a12'), a * .75)
    # 3 scorch
    add(C('#0c0a08'), ss(0, 1, (1 - rad) * 2 - .4 + N(5) * .5) * .9)
    # 4 mud / puddle stain
    add(mix(C('#2a2016'), C('#4a3a26'), norm01(N(6))), ss(0, .5, (1 - rad) * 2 - .7 + N(7) * .6) * .8)
    # 5 carved maze of Ubtao
    def maze(d, S):
        w = S // 40
        for i in range(6):
            R = S * (.44 - i * .07); st_ = (i * 97) % 360; d.arc([S / 2 - R, S / 2 - R, S / 2 + R, S / 2 + R], st_, st_ + 320, fill=255, width=w)
            a_ = math.radians(st_); d.line([S / 2 + math.cos(a_) * R, S / 2 + math.sin(a_) * R, S / 2 + math.cos(a_) * (R - S * .07), S / 2 + math.sin(a_) * (R - S * .07)], fill=255, width=w)
    c = canvas(n, maze); add(C('#20180f'), c * (.6 + .4 * norm01(N(8, 1.5, 10))))
    # 6 glyphs
    def gl(d, S):
        for i in range(3):
            for j in range(3): glyph(d, S * (.08 + i * .29), S * (.08 + j * .29), S * .25, r, S // 70)
    add(C('#2a2016'), canvas(n, gl) * (.5 + .5 * norm01(N(9, 1.5, 8))))
    # 7 blue triangle of Ras Nsi
    def tri(d, S):
        P = [(S * .5, S * .14), (S * .86, S * .8), (S * .14, S * .8), (S * .5, S * .14)]; d.line(P, fill=255, width=S // 14, joint='curve')
        Q = [(S * .5, S * .4), (S * .67, S * .7), (S * .33, S * .7), (S * .5, S * .4)]; d.line(Q, fill=255, width=S // 30, joint='curve')
        d.ellipse([S * .46, S * .56, S * .54, S * .64], fill=255)
        for k, L in ((.25, .08), (.4, .12), (.62, .06), (.74, .1)): d.line([S * k, S * .8, S * k, S * (.8 + L)], fill=200, width=S // 70)
    c = canvas(n, tri); add(C('#2a5ad0'), np.maximum(c, ndimage.gaussian_filter(c, 4) * .35) * ss(-1.8, -.3, N(10, 1.5, 10)) * .9)
    # 8 chalk scrawl
    def scrawl(d, S):
        for j in range(5):
            px = S * .1
            while px < S * .85:
                L = r.uniform(.04, .1) * S; py = S * (.2 + j * .15)
                d.line([(px + L * t / 6, py + r.uniform(-.03, .03) * S) for t in range(7)], fill=255, width=S // 90); px += L + S * .03
    add(C('#e8e4d8'), canvas(n, scrawl) * .8)
    # 9 fallen leaves
    im = Image.new('RGBA', (n * 2, n * 2)); d = ImageDraw.Draw(im)
    for _ in range(70):
        a_, q = r.uniform(0, 6.28), math.sqrt(r.random()) * n * .8; cx, cy = n + math.cos(a_) * q, n + math.sin(a_) * q; t = r.uniform(0, 6.28); L = r.uniform(14, 30)
        col = tuple(int(v * r.uniform(.6, 1.2)) for v in [(120, 80, 30), (90, 100, 30), (140, 60, 25), (80, 60, 35)][r.integers(4)]) + (255,)
        pts = [(cx + math.cos(t) * L * math.cos(k) - math.sin(t) * L * .4 * math.sin(k), cy + math.sin(t) * L * math.cos(k) + math.cos(t) * L * .4 * math.sin(k)) for k in np.linspace(0, 6.28, 10)]
        d.polygon(pts, fill=col)
    out.append(np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255)
    # 10 cobweb (corner at top left)
    def web(d, S):
        A = np.linspace(0.05, 1.52, 8)
        for a_ in A: d.line([0, 0, math.cos(a_) * S, math.sin(a_) * S], fill=255, width=3)
        for k in range(1, 10):
            R = S * k / 10
            for a0, a1 in zip(A, A[1:]):
                am = (a0 + a1) / 2; d.line([(math.cos(a0) * R, math.sin(a0) * R), (math.cos(am) * R * .92, math.sin(am) * R * .92), (math.cos(a1) * R, math.sin(a1) * R)], fill=200, width=2)
    add(C('#d8d8d0'), canvas(n, web) * .7 * ss(1.9, 1.2, np.hypot(x + 1, y + 1)))
    # 11 arcane circle
    def rune(d, S):
        w = S // 80
        for R in (.46, .40, .22): d.ellipse([S / 2 - S * R, S / 2 - S * R, S / 2 + S * R, S / 2 + S * R], outline=255, width=w)
        P = [(S / 2 + math.cos(k * 2.513 * 2 - 1.57) * S * .4, S / 2 + math.sin(k * 2.513 * 2 - 1.57) * S * .4) for k in range(6)]; d.line(P, fill=255, width=w)
        for k in range(24):
            a_ = k / 24 * 6.283; d.line([S / 2 + math.cos(a_) * S * .41, S / 2 + math.sin(a_) * S * .41, S / 2 + math.cos(a_ + .05) * S * .45, S / 2 + math.sin(a_ + .05) * S * .45], fill=255, width=w)
    add(C('#ffffff'), canvas(n, rune))
    # 12 painted sun mural
    ang = np.arctan2(y, x); sun = np.maximum(ss(.36, .34, rad), ss(.2, .3, np.cos(ang * 16)) * ss(.8, .78, rad) * ss(.4, .42, rad))
    ring = ss(.03, .02, np.abs(rad - .88))
    col = mix(C('#d89a20'), C('#b03a20'), ss(.3, .5, rad)); col = mix(col, C('#1f6a78'), ring)
    add(col, np.maximum(sun, ring) * ss(-1.6, -.4, N(11, 1.8, 6)) * .9)
    # 13 painted band
    band = (np.abs(y) < .5) * 1.0; zz = np.abs(((x * 3) % 1) - .5) * 2 - .5
    col = np.where((y < zz * .6)[..., None], C('#1f7a70'), C('#c8502a')); col = np.where((np.abs(y) > .4)[..., None], C('#e0b040'), col)
    add(col, band * ss(-1.8, -.6, N(12, 1.8, 6)) * ss(1, .95, np.abs(x)) * .92)
    # 14 footprints
    def feet(d, S):
        for k in range(5):
            cx, cy = S * (.4 + .2 * (k % 2)), S * (.12 + k * .19)
            d.ellipse([cx - S * .035, cy - S * .06, cx + S * .035, cy + S * .02], fill=255); d.ellipse([cx - S * .028, cy + S * .03, cx + S * .028, cy + S * .08], fill=255)
    add(C('#20160e'), ndimage.gaussian_filter(canvas(n, feet), 1.5) * .7)
    # 15 lichen / violet mold
    m = ss(0.3, 0.8, N(13) + (1 - rad) * 2 - 1.1 + N(14, 1, 30) * .5); add(mix(C('#3a2450'), C('#8a60b0'), norm01(N(15, 1.5, 12))), m * edge * .9)
    A = np.zeros((n * 4, n * 4, 4), np.float32)
    for i, o in enumerate(out):
        o = o.copy(); cov = o[..., 3] > 0.05
        if cov.any():
            _, (iy, ix) = ndimage.distance_transform_edt(~cov, return_indices=True); o[..., :3] = o[iy, ix, :3]
        A[(i // 4) * n:(i // 4 + 1) * n, (i % 4) * n:(i % 4 + 1) * n] = o
    save_img(A, 'tex/decals.webp', 85)


def detail():
    """Close-up relief for characters, one height per channel: cloth folds and weave, mail rings, hide."""
    n = 256; y, x = np.mgrid[0:n, 0:n] / n
    weave = (np.sin(x * 6.283 * 64) * np.sin(y * 6.283 * 64)) * .5 + .5
    folds = norm01(spectral(n, 2.6, 51, lo=2, aniso=(0.6, 2.0)))
    cloth = folds * .8 + weave * .2
    # mail rings
    k = 16; v = y * k * 1.5; row = np.floor(v); u = (x * k + (row % 2) * .5) % 1 - .5; w = v % 1 - .5
    mail = np.clip(1 - np.abs(np.hypot(u, w * .8) - .36) * 7, 0, 1)
    d1, d2, _ = worley(n, 24, 52); hide = np.clip(ss(0, .3, d2 - d1) * .6 + norm01(spectral(n, 2, 53, lo=4)) * .4, 0, 1)
    save_img(np.dstack([cloth, mail, hide]), 'tex/detail.webp', 88)


if __name__ == '__main__':
    for t in sys.argv[1:] or ['grime', 'relief', 'decals', 'detail', 'env']: globals()[t]()
