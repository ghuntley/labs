"""Prepares world materials and skies from Poly Haven (CC0) scans, plus a few generated surfaces."""
import os, sys, json, base64, zlib
import numpy as np
from PIL import Image
from scipy import ndimage
from fetch import TEX, SKY, SRC

OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/stormlight/assets'
os.makedirs(f'{OUT}/tex', exist_ok=True); os.makedirs(f'{OUT}/sky', exist_ok=True)
rng = np.random.default_rng(11)


def load(p, size, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((size, size), Image.LANCZOS), float) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
def save(a, path, q=80): img(a).save(f'{OUT}/{path}.webp', quality=q, method=5)


def fbm(n, base=4, octaves=5, seed=0):
    """Value noise that wraps at the edges."""
    r = np.random.default_rng(seed); out = np.zeros((n, n)); amp = 1; tot = 0
    for o in range(octaves):
        f = base * 2 ** o; g = r.random((f, f))
        z = ndimage.zoom(g, n / f, order=3, mode='grid-wrap', grid_mode=True)
        out += z * amp; tot += amp; amp *= 0.5
    out /= tot; return (out - out.min()) / (out.max() - out.min())


def nrm_from(h, k=4.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * 0.5 + 0.5


def emit(name, d, n, rough, ao=None, size=512):
    """<name>.webp colour (with occlusion folded in); <name>_n.webp = normal xy + roughness."""
    if ao is not None: d = d * (0.35 + 0.65 * ao[..., None])
    save(d, f'tex/{name}', 78)
    nr = np.stack([n[..., 0], n[..., 1], rough], -1)
    img(nr).resize((size, size), Image.LANCZOS).save(f'{OUT}/tex/{name}_n.webp', quality=80, method=5)


BIG = {'ground', 'cliff', 'blocks', 'flag', 'dirt'}
NEUTRAL = {'cloth', 'burlap', 'leather', 'brocade', 'wool', 'satin', 'metal'}


def bands():
    """Urithiru strata: gently folded beds of many thicknesses, with fine laminae, over scanned stone."""
    S = 1024; y, x = np.mgrid[0:S, 0:S] / S; rr = np.random.default_rng(23)
    base = load(f'{SRC}/tex/marble_d.jpg', S).mean(2); grain = highpass(load(f'{SRC}/tex/plaster_d.jpg', S).mean(2), 20)
    w = fbm(S, 2, 2, 5); w2 = fbm(S, 4, 2, 8)
    v = (y + (w - 0.5) * 0.1 + (w2 - 0.5) * 0.015 + 0.025 * np.sin(x * 2 * np.pi)) % 1.0
    pal = np.array([[.62, .47, .34], [.74, .63, .49], [.52, .36, .27], [.68, .56, .42], [.47, .44, .40], [.70, .50, .35], [.58, .50, .42], [.78, .70, .58], [.50, .40, .33], [.64, .42, .30]])
    pal = pal.mean(0) * 0.55 + pal * 0.45; pal = pal.mean(1, keepdims=True) * 0.3 + pal * 0.7
    N = 64; th = rr.gamma(1.6, size=N) + 0.25; edges = np.concatenate([[0], np.cumsum(th) / th.sum()])
    # neighbouring beds tend to resemble one another
    pick = [0]
    for i in range(1, N): pick.append(pick[-1] if rr.random() < 0.2 else (rr.integers(len(pal)) if rr.random() < 0.5 else (pick[-1] + rr.integers(1, 3)) % len(pal)))
    cols = pal[pick] * rr.uniform(0.93, 1.07, (N, 1)); hard = rr.random(N)
    i = np.clip(np.searchsorted(edges, v, side='right') - 1, 0, N - 1); t = (v - edges[i]) / (edges[i + 1] - edges[i])
    nxt = (i + 1) % N; blend = np.clip((t - 0.6) / 0.4, 0, 1)[..., None]
    col = cols[i] * (1 - blend) + cols[nxt] * blend
    lam = np.sin(v * 2 * np.pi * 180 + w2 * 8) * 0.5 + np.sin(v * 2 * np.pi * 97 + w * 20) * 0.5
    col = col * (1 + 0.05 * lam[..., None]) * (0.95 + 0.1 * t[..., None])
    col = col * (1 + (base[..., None] - base.mean()) * 0.5 + grain[..., None] * 1.2) * (0.92 + 0.16 * fbm(S, 12, 4, 6)[..., None])
    h = hard[i] * (1 - blend[..., 0]) + hard[nxt] * blend[..., 0]
    h = ndimage.gaussian_filter(h, 2.5, mode='wrap') * 0.8 + lam * 0.06 + grain * 1.5
    h = spread(h, 0.5, 99.5)
    emit('bands', col, nrm_from(h, 1.5), 0.5 + 0.15 * (1 - h) + 0.1 * w2, size=512)
    img(resize(h, 256)).save(f'{OUT}/tex/bands_h.webp', quality=85, method=5)
    return [round(float(c), 3) for c in col.reshape(-1, 3).mean(0)]


def world():
    avg = {}
    for k in TEX:
        S = 1024 if k in BIG else 512
        d, n, a = load(f'{SRC}/tex/{k}_d.jpg', S), load(f'{SRC}/tex/{k}_n.jpg', S), load(f'{SRC}/tex/{k}_a.jpg', S)
        if k in NEUTRAL: continue
        if k == 'obsidian': a[..., 1] *= 0.45
        if k == 'marble': a[..., 1] *= 0.6
        avg[k] = [round(float(x), 3) for x in d.reshape(-1, 3).mean(0)]
        ao = a[..., 0]
        if k in COURSED:
            # The joints' relief also shapes the normals and darkens the crevices.
            h = coursed(k); hn = nrm_from(resize(h, S), {'marble': 0.8, 'ashlar': 3}.get(k, 5) * S / 512) * 2 - 1
            v = n * 2 - 1; v = np.stack([v[..., 0] + hn[..., 0], v[..., 1] + hn[..., 1], v[..., 2] * hn[..., 2]], -1)
            n = v / np.linalg.norm(v, axis=-1, keepdims=True) * 0.5 + 0.5
            ao = ao * (0.7 + 0.3 * np.clip(resize(h, S) * 2.2, 0, 1)) if k != 'marble' else ao * (0.8 + 0.2 * np.clip(resize(h, S) * 2, 0, 1))
        emit(k, d, n, a[..., 1], ao, 512 if k in BIG or k in COURSED else 256)
    avg['bands'] = bands()
    noise()
    json.dump(avg, open(f'{OUT}/tex/avg.json', 'w'))


def noise():
    """Tileable noise for shaders and water."""
    nz = np.stack([fbm(256, 4, 5, s) for s in (1, 2, 3)], -1); img(nz).save(f'{OUT}/tex/noise.webp', lossless=True, method=6)  # lossy blocks would show at the seams
    save(nrm_from(fbm(256, 8, 4, 9), 10), 'tex/water_n', 90)


def integrate(n):
    """Height from a tileable OpenGL normal map, by solving Poisson's equation in frequency space."""
    v = n * 2 - 1; z = np.maximum(v[..., 2], 0.2)
    gx = -v[..., 0] / z; gy = v[..., 1] / z
    H, W = gx.shape; fx = np.fft.fftfreq(W)[None] * 2 * np.pi; fy = np.fft.fftfreq(H)[:, None] * 2 * np.pi
    den = fx ** 2 + fy ** 2; den[0, 0] = 1
    F = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / (den + 4e-4); F[0, 0] = 0
    return np.real(np.fft.ifft2(F))


def spread(h, lo=1.5, hi=98.5):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / (b - a + 1e-6), 0, 1)


def zscore(a): return (a - a.mean()) / (a.std() + 1e-6)


def highpass(h, s): return h - ndimage.gaussian_filter(h, s, mode='wrap')


def resize(h, S): return np.asarray(Image.fromarray(h.astype(np.float32)).resize((S, S), Image.BILINEAR), float)


def peaks(p, prom, dist):
    from scipy.signal import find_peaks
    n = len(p); z = (p - np.median(p)) / (p.std() + 1e-9)
    pk, _ = find_peaks(np.concatenate([z, z, z]), prominence=prom, distance=dist)
    return pk[(pk >= n) & (pk < 2 * n)] - n


# Coursed masonry and boards: course spacing, joint spacing, joint prominence, bevel (px at 512),
# per-block offset, surface detail, chipping.
COURSED = {
    'blocks': dict(row=70, col=70, prom=3.0, bev=9, off=0.22, det=0.3, chip=5),
    'ashlar': dict(row=70, col=60, prom=2.0, bev=4, off=0.2, det=0.15, chip=2, depth=0.7),
    'paving': dict(row=60, col=60, prom=2.5, bev=10, off=0.25, det=0.25, chip=6),
    'marble': dict(row=70, col=60, prom=2.0, bev=3, off=0.15, det=0.05, chip=0.5, depth=0.6),
    'wood': dict(row=35, col=100, prom=6, bev=4, off=0.2, det=0.25, chip=1),
    'planks': dict(row=35, col=100, prom=99, bev=5, off=0.25, det=0.3, chip=1.5),
}


def coursed(k, S=512):
    """Rebuilds the relief of coursed stone and boards from their joints, since their scans carry little or none."""
    P = COURSED[k]; d = load(f'{SRC}/tex/{k}_d.jpg', S).mean(2); h = load(f'{SRC}/tex/{k}_h.jpg', S, 'L')
    a = load(f'{SRC}/tex/{k}_a.jpg', S); n = load(f'{SRC}/tex/{k}_n.jpg', S); g = ndimage.gaussian_filter(d, 1.0, mode='wrap')
    if k == 'blocks':
        r = ndimage.gaussian_filter(a[..., 1], 1.2, mode='wrap'); J = zscore(r - ndimage.grey_opening(r, size=11, mode='wrap')) + 0.5 * zscore(ndimage.grey_closing(g, size=9, mode='wrap') - g)
    elif k == 'paving': J = zscore(g - ndimage.grey_opening(g, size=11, mode='wrap')) + zscore(1 - a[..., 0])
    else: J = zscore(np.hypot(ndimage.sobel(h, 0, mode='wrap'), ndimage.sobel(h, 1, mode='wrap'))) + zscore(1 - a[..., 0])
    T = k == 'planks'
    if T: J = J.T
    rows = peaks(ndimage.gaussian_filter1d(J.mean(1), 1.5, mode='wrap'), 2.0, P['row'])
    rr = np.random.default_rng(len(k)); M = np.zeros((S, S), bool); off = np.zeros((S, S))
    for i, r in enumerate(rows):
        L = (rows[(i + 1) % len(rows)] - r) % S or S; ys = np.arange(r, r + L) % S
        band = J[ys[8:-8]]; p = ndimage.gaussian_filter1d(band.mean(0) if k == 'blocks' else np.median(band, 0), 1.2, mode='wrap')
        cols = peaks(p, P['prom'], P['col']) if P['prom'] < 50 else []
        M[r] = True
        if not len(cols): off[ys] = rr.random(); continue
        for j, c in enumerate(cols):
            W = (cols[(j + 1) % len(cols)] - c) % S or S; M[ys, c] = True; off[np.ix_(ys, np.arange(c, c + W) % S)] = rr.random()
    if T: M, off = M.T, off.T
    dist = ndimage.distance_transform_edt(~np.tile(M, (3, 3)))[S:2 * S, S:2 * S]
    dist = np.maximum(dist - 1 - P['chip'] * (fbm(S, 24, 3, 61) - 0.3) * 1.6, 0)
    e = np.clip(dist / P['bev'], 0, 1); e = 1 - (1 - e) ** 2
    det = spread(highpass(integrate(n) if k == 'blocks' else highpass(g, 6) + highpass(h, 12), 10))
    return np.clip(1 - P.get('depth', 1) * (1 - e * (1 - P['off'] * off - P['det'] * (1 - det))), 0, 1)


def height(k, S=512):
    if k in COURSED: return coursed(k, S)
    h = load(f'{SRC}/tex/{k}_h.jpg', S, 'L'); ao = load(f'{SRC}/tex/{k}_a.jpg', S)[..., 0]
    broad = {'flag': 16, 'cliff': 10, 'obsidian': 10, 'roof': 40, 'bark': 16, 'cracked': 14, 'plaster': 24}.get(k, 10)
    f = zscore(highpass(h, S / broad))
    cav = zscore(highpass(ndimage.gaussian_filter(ao, 1.0, mode='wrap'), S / 12))
    w = {'cracked': 1.6, 'bark': 1.0, 'roof': 0.8, 'dirt': 0.5, 'mud': 0.4, 'ground': 0.5, 'cliff': 0.5}.get(k, 0.3)
    f = ndimage.gaussian_filter(f + w * cav, 2.0 if k in ('dirt', 'mud', 'ash', 'sand', 'grass') else 1.0, mode='wrap')
    return spread(f) ** 0.8


def heights():
    """<name>_h.webp: height for silhouette parallax occlusion mapping (white is the outer surface)."""
    for k in TEX:
        if k in NEUTRAL: continue
        S = 512 if k in BIG or k in COURSED else 256
        img(resize(height(k), S)).save(f'{OUT}/tex/{k}_h.webp', quality=85, method=5)


def wear():
    """wear.webp, tileable masks: R grime and smudges, G scratches and scuffs, B chipping."""
    S = 512; rr = np.random.default_rng(91); y, x = np.mgrid[0:S, 0:S] / S
    # grime: blotches with soft smudged streaks
    g = fbm(S, 4, 6, 71) * 0.7 + fbm(S, 16, 3, 72) * 0.3
    sm = ndimage.gaussian_filter(rr.random((S, S)), (18, 3), mode='wrap'); sm = spread(sm)
    g = spread(g * 0.75 + sm * 0.25, 1, 99)
    # scratches
    sc = np.zeros((S, S))
    for _ in range(260):
        x0, y0 = rr.uniform(0, S, 2); a = rr.normal(0.5, 0.5) if rr.random() < 0.6 else rr.uniform(0, 6.3); L = int(rr.uniform(10, 110)); bend = rr.normal(0, 0.004); w = rr.uniform(0.3, 1)
        t = np.arange(L * 2) / 2; ang = a + bend * t
        px = x0 + np.cumsum(np.cos(ang)) / 2; py = y0 + np.cumsum(np.sin(ang)) / 2
        np.maximum.at(sc, (py.astype(int) % S, px.astype(int) % S), w * np.sin(t / L * np.pi) ** 0.5)
    sc = np.clip(ndimage.gaussian_filter(sc, 0.7, mode='wrap') * 2.2, 0, 1)
    pits = (rr.random((S, S)) > 0.9985).astype(float); pits = np.clip(ndimage.gaussian_filter(pits, 1.1, mode='wrap') * 9, 0, 1)
    sc = np.maximum(sc, pits * 0.8)
    # chipping: angular cells broken up by noise
    pts = rr.random((160, 2)) * S
    from scipy.spatial import cKDTree
    T = np.concatenate([pts + [i * S, j * S] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    wob = (np.stack([fbm(S, 8, 3, 73), fbm(S, 8, 3, 74)], -1) - 0.5) * 30
    q = np.stack([x * S, y * S], -1) + wob
    _, idx = cKDTree(T).query(q.reshape(-1, 2)); cell = rr.random(len(pts))[idx % len(pts)].reshape(S, S)
    ch = spread(cell * 0.55 + fbm(S, 12, 4, 75) * 0.45, 1, 99)
    save(np.stack([g, sc, ndimage.gaussian_filter(ch, 0.8, mode='wrap')], -1), 'tex/wear', 88)


def decals():
    """decals.webp: 4x4 atlas of marks. R shade, G coverage, B relief (0.5 flat)."""
    from PIL import ImageDraw
    import math
    C = 256; rr = np.random.default_rng(123); y, x = (np.mgrid[0:C, 0:C] + 0.5) / C * 2 - 1; r = np.hypot(x, y)
    edge = np.clip((1 - np.maximum(abs(x), abs(y))) * 8, 0, 1)
    ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
    def canvas(): im = Image.new('L', (C * 2, C * 2)); return im, ImageDraw.Draw(im)
    def done(im, blur=0.6): return ndimage.gaussian_filter(np.asarray(im.resize((C, C), Image.LANCZOS), float) / 255, blur)
    def crack(seed, n=5):
        g = np.random.default_rng(seed); im, d = canvas()
        def walk(px, py, a, L, w, depth):
            for _ in range(L):
                a += g.normal(0, 0.35); nx, ny = px + math.cos(a) * 9, py + math.sin(a) * 9
                d.line([(px, py), (nx, ny)], fill=255, width=max(1, int(w))); px, py = nx, ny; w *= 0.95
                if depth < 2 and g.random() < 0.12: walk(px, py, a + g.choice([-1, 1]) * g.uniform(0.5, 1.1), L // 2, w * 0.7, depth + 1)
        for i in range(n): walk(256, 256, i / n * 6.283 + g.uniform(-.4, .4), 24, 9, 0)
        return done(im)
    cells = []
    N = lambda s, b=4, o=5: fbm(C, b, o, s)
    # 0, 1 cracks
    for s, n in ((1, 5), (2, 3)):
        c = crack(s, n); halo = ndimage.gaussian_filter(c, 5)
        cells.append((0.15 + 0.5 * (1 - c), np.clip(c * 1.2 + halo * 0.5, 0, 1), 0.5 - c * 0.5))
    # 2 grime stain
    n = N(3); m = ss(0.95, 0.35, r + (n - 0.5) * 0.9); cells.append((0.35 + 0.4 * N(4, 12), m * (0.5 + 0.5 * n), 0.5 + 0 * n))
    # 3 drips running down
    st = spread(ndimage.gaussian_filter(rr.random((C, C)), (40, 2.5))); ln = spread(ndimage.gaussian_filter1d(rr.random(C), 5))
    t = (y + 1) / 2; m = ss(ln[None] * 0.8 + 0.25, ln[None] * 0.8 - 0.1, t) * ss(1, 0.5, abs(x)) * ss(0, 0.08, t) * ss(0.3, 0.7, st + 0.25 * (1 - t))
    cells.append((0.3 + 0.4 * st, m * 0.85, 0.5 + 0 * m))
    # 4 scorch
    a = np.arctan2(y, x); rays = spread(ndimage.gaussian_filter1d(rr.random(720), 6, mode='wrap'))[((a + np.pi) / (2 * np.pi) * 719).astype(int)]
    n = N(5, 8); m = ss(1.0, 0.3, r + (rays - 0.5) * 0.5 + (n - 0.5) * 0.4); cells.append((0.1 + 0.5 * ss(0.2, 0.9, r) * n, m, 0.5 - 0.2 * m * n))
    # 5 moss / lichen
    n = N(6, 6); f = N(7, 32, 3); m = ss(0.55, 0.62, n * 0.8 + (1 - r) * 0.45 + (f - 0.5) * 0.3 - 0.15); cells.append((0.45 + 0.55 * f, m, 0.5 + 0.3 * m * f))
    # 6 crem crust: layered dried silt
    n = N(8, 3); f = N(18, 16, 3); m = ss(0.95, 0.4, r + (n - 0.5) * 1.0); lay = 0.5 + 0.5 * np.sin((r + n * 0.8 + f * 0.15) * 30)
    cells.append((0.6 + 0.12 * lay + 0.25 * f, m * (0.5 + 0.5 * f), 0.5 + 0.12 * m * lay))
    # 7 puddle
    n = N(9, 3, 3); m = ss(0.75, 0.65, r + (n - 0.5) * 0.9); cells.append((0.4 + 0 * n, m, 0.5 + 0 * n))
    # 8, 9 Alethi-style glyphs: mirrored sweeping strokes
    for s in (11, 12):
        g = np.random.default_rng(s); im, d = canvas()
        def stroke(p0, p1, p2, w):
            for tt in np.linspace(0, 1, 80):
                px = (1 - tt) ** 2 * p0[0] + 2 * tt * (1 - tt) * p1[0] + tt ** 2 * p2[0]; py = (1 - tt) ** 2 * p0[1] + 2 * tt * (1 - tt) * p1[1] + tt ** 2 * p2[1]
                ww = w * math.sin(tt * math.pi) ** 0.7 + 1
                for sx in (1, -1): d.ellipse([256 + sx * px - ww, py - ww, 256 + sx * px + ww, py + ww], fill=255)
        stroke((0, 60), (0, 256), (0, 450), 13)
        for i in range(5):
            y0 = 110 + i * 65; L = g.uniform(70, 170); up = g.uniform(-120, 80)
            stroke((0, y0 + 40), (L * 0.9, y0 + 60), (L, y0 + up), g.uniform(8, 14))
        for i in range(3):
            cx, cy = g.uniform(60, 150), g.uniform(100, 420)
            for sx in (1, -1): d.ellipse([256 + sx * cx - 9, cy - 9, 256 + sx * cx + 9, cy + 9], fill=255)
        c = done(im); worn = ss(0.25, 0.5, N(s, 10)); cells.append((0.8 + 0.2 * N(s + 5, 16), c * (0.35 + 0.65 * worn), 0.5 - 0.3 * c))
    # 10 carved ring sigil
    im, d = canvas()
    for rad, w in ((220, 12), (190, 5), (90, 8)): d.ellipse([256 - rad, 256 - rad, 256 + rad, 256 + rad], outline=255, width=w)
    for i in range(10):
        a = i / 10 * 2 * math.pi; ca, sa = math.cos(a), math.sin(a)
        d.line([(256 + ca * 90, 256 + sa * 90), (256 + ca * 190, 256 + sa * 190)], fill=255, width=7)
        b = a + math.pi / 10; d.ellipse([256 + math.cos(b) * 140 - 16, 256 + math.sin(b) * 140 - 16, 256 + math.cos(b) * 140 + 16, 256 + math.sin(b) * 140 + 16], outline=255, width=6)
    c = done(im, 1.0); cells.append((0.3 + 0.3 * (1 - c), c * (0.5 + 0.5 * ss(0.2, 0.5, N(13, 8))), 0.5 - 0.45 * c))
    # 11 footprints trail
    im, d = canvas()
    for i in range(6):
        cx = 256 + (28 if i % 2 else -28); cy = 60 + i * 78
        d.ellipse([cx - 15, cy - 30, cx + 15, cy + 6], fill=255); d.ellipse([cx - 11, cy + 10, cx + 11, cy + 32], fill=255)
    c = done(im, 2.0); cells.append((0.4 + 0 * c, c * 0.7 * ss(0.2, 0.6, N(14, 6) + 0.2), 0.5 - 0.4 * c))
    # 12 scattered leaves and grit
    im, d = canvas(); im2, d2 = canvas()
    for _ in range(90):
        ang, rad = rr.uniform(0, 6.3), abs(rr.normal(0, 90)); cx, cy = 256 + math.cos(ang) * rad, 256 + math.sin(ang) * rad; L = rr.uniform(5, 16); b = rr.uniform(0, 6.3)
        pts = [(cx + math.cos(b + o) * L * k, cy + math.sin(b + o) * L * k) for o, k in ((0, 1), (1.57, .45), (3.14, 1), (4.71, .45))]
        d.polygon(pts, fill=255); d2.polygon(pts, fill=int(rr.uniform(90, 255)))
    c = done(im); cells.append((done(im2, 1.5), c, 0.5 + 0.3 * c))
    # 13 gouges
    im, d = canvas()
    for i in range(7):
        ox, oy = rr.uniform(120, 300), rr.uniform(100, 380); L = rr.uniform(80, 200); d.line([(ox, oy), (ox + L, oy + L * 0.4 + rr.normal(0, 20))], fill=255, width=int(rr.uniform(4, 10)))
    c = done(im, 1.2); cells.append((0.2 + 0.6 * (1 - c), c, 0.5 - 0.5 * c))
    # 14 chipped plaster exposing stone
    n = N(15, 5); m = ss(0.62, 0.58, r + (n - 0.5) * 1.1); row = ((y + 1) * 6).astype(int); bx = ((x + 1) * 3 + (row % 2) * 0.5) % 1; by = ((y + 1) * 6) % 1
    j = ss(0.0, 0.08, np.minimum(np.minimum(bx, 1 - bx) * 2, np.minimum(by, 1 - by))); rim = np.clip(ndimage.gaussian_filter(m, 3) - m, 0, 1)
    cells.append((0.35 + 0.4 * j * (0.7 + 0.3 * N(16, 16)), np.clip(m + rim, 0, 1), 0.5 - 0.3 * m * (1.3 - j)))
    # 15 soot plume
    n = N(17, 5); wdt = 0.25 + 0.6 * (1 - t); m = ss(1, 0.2, abs(x) / wdt + (n - 0.5) * 0.8) * ss(0, 0.5, t) * ss(1, 0.85, t)
    cells.append((0.1 + 0.3 * n, m, 0.5 + 0 * m))
    A = np.zeros((C * 4, C * 4, 3))
    for i, (s, m, h) in enumerate(cells): A[(i // 4) * C:(i // 4 + 1) * C, (i % 4) * C:(i % 4 + 1) * C] = np.stack([s, m * edge, 0.5 + (h - 0.5) * edge], -1)
    save(A, 'tex/decals', 90)


def neutral():
    """Tintable surfaces for props: grey grain around 0.5, normal and roughness around 0.5.
    The shader multiplies them into each material's own colour and roughness."""
    S = 256; y, x = np.mgrid[0:S, 0:S] / S
    z = lambda a: (a - a.mean()) / (a.std() + 1e-5)
    def out(name, g, n, r, gain=0.1):
        g = np.clip(0.5 + z(g) * gain, 0, 1); r = np.clip(0.5 + z(r) * 0.16, 0, 1)
        save(np.repeat(g[..., None], 3, 2), f'tex/{name}', 80); save(np.stack([n[..., 0], n[..., 1], r], -1), f'tex/{name}_n', 85)
    def scan(k):
        d = load(f'{SRC}/tex/{k}_d.jpg', S).mean(2); n = load(f'{SRC}/tex/{k}_n.jpg', S); a = load(f'{SRC}/tex/{k}_a.jpg', S)
        return (d - ndimage.gaussian_filter(d, 40, mode='wrap')) * 1.0 + (a[..., 0] - a[..., 0].mean()) * 0.5, n, a[..., 1]
    d, n, r = scan('cloth'); out('linen', d, n, r, 0.11)
    d, n, r = scan('metal'); out('forged', d, n, r, 0.13)
    d, n, r = scan('plaster'); out('grain', d, n, r, 0.08)
    rr = np.random.default_rng(77)
    # brushed and lightly hammered metal
    h = fbm(S, 6, 4, 41); br = z(ndimage.gaussian_filter(rr.random((S, S)), (0.6, 14), mode='wrap'))
    sc = np.zeros((S, S))
    for _ in range(40):
        x0, y0, a, L = rr.integers(0, S), rr.integers(0, S), rr.uniform(0, 3.14), rr.integers(8, 50)
        t = np.arange(L); sc[(y0 + t * np.sin(a)).astype(int) % S, (x0 + t * np.cos(a)).astype(int) % S] = 1
    sc = ndimage.gaussian_filter(sc, 0.6, mode='wrap')
    out('brushed', z(h) * 0.6 + br * 0.5 + sc, nrm_from(h * 0.5 + br * 0.02 - sc * 0.15, 4), z(h) + br * 0.6 + sc * 2, 0.07)
    # parchment fibres
    f = z(ndimage.gaussian_filter(rr.random((S, S)), (1, 3), mode='wrap')) + z(ndimage.gaussian_filter(rr.random((S, S)), (3, 1), mode='wrap')) + z(fbm(S, 4, 4, 43)) * 1.2
    out('fibre', f, nrm_from(f * 0.05, 3), f, 0.07)
    # leaf veins
    w = fbm(S, 4, 4, 47); u = (x * 6 + np.abs(((y * 3) % 1) - 0.5) * 4 + w * 0.6) % 1; vein = np.exp(-((u - 0.5) / 0.06) ** 2)
    out('vein', z(w) - vein * 1.5, nrm_from(w * 0.5 - vein * 0.25, 4), z(w) + vein, 0.1)
    # crystal: faceted cells
    pts = rr.random((28, 2)); P = np.concatenate([pts + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    D = np.stack([(P[:, 0, None, None] - x) ** 2 + (P[:, 1, None, None] - y) ** 2])[0]; o = np.argsort(D, 0)[:2]
    e = np.sqrt(np.take_along_axis(D, o[1:], 0)[0]) - np.sqrt(np.take_along_axis(D, o[:1], 0)[0]); cell = o[0] % len(pts)
    tilt = rr.normal(0, 0.12, (len(pts), 2))[cell]; n = np.concatenate([tilt, np.ones((S, S, 1))], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    edge = np.exp(-e / 0.01); out('facet', rr.random(len(pts))[cell] + edge, n * 0.5 + 0.5, edge + z(fbm(S, 8, 3, 53)) * 0.3, 0.1)


def detail():
    """Greyscale detail + normal atlas for characters: 4x3 cells of 256."""
    C = 256; cells = []
    def scan(k, gain=1.0):
        d = load(f'{SRC}/tex/{k}_d.jpg', C).mean(2); n = load(f'{SRC}/tex/{k}_n.jpg', C)
        d = (d - ndimage.gaussian_filter(d, 24, mode='wrap')); d = 0.5 + d / (d.std() + 1e-4) * 0.12 * gain
        return d, n
    y, x = np.mgrid[0:C, 0:C] / C
    cells.append(scan('wool', 0.8)); cells.append(scan('leather'))
    # hammered, scratched metal
    h = fbm(C, 8, 4, 21); sc = np.zeros((C, C))
    for _ in range(60):
        x0, y0, a, L = rng.integers(0, C), rng.integers(0, C), rng.uniform(0, 3.14), rng.integers(10, 60)
        t = np.arange(L); sc[(y0 + t * np.sin(a)).astype(int) % C, (x0 + t * np.cos(a)).astype(int) % C] = 1
    sc = ndimage.gaussian_filter(sc, 0.6, mode='wrap'); cells.append((0.5 + (h - 0.5) * 0.35 + sc * 0.3, nrm_from(h * 0.6 - sc * 0.3, 5)))
    # chitin
    h = fbm(C, 4, 5, 31); rid = 0.5 + 0.5 * np.sin((y * 10 + h * 2) * 2 * np.pi); cells.append((0.5 + (rid - .5) * .25 + (h - .5) * .3, nrm_from(rid * 0.5 + h, 6)))
    # hair strands
    st = ndimage.gaussian_filter(rng.random((C, C)), (12, 0.7), mode='wrap'); st = (st - st.mean()) / st.std(); cells.append((0.5 + st * 0.15, nrm_from(st * 0.1, 4)))
    cells.append(scan('brocade', 1.0)); cells.append(scan('burlap', 0.9)); # skin pores and fine creases
    r7 = np.random.default_rng(7); pit = np.zeros((C, C)); pit[r7.integers(0, C, 2600), r7.integers(0, C, 2600)] = 1
    h = fbm(C, 16, 3, 77) * 0.5 - ndimage.gaussian_filter(pit, 1.1, mode='wrap') * 5
    cells.append((0.5 + (h - h.mean()) * 0.3, nrm_from(h, 3)))
    cells += folds(C)
    A = np.zeros((C * 3, C * 4, 3))
    for i, (d, n) in enumerate(cells): A[(i // 4) * C:(i // 4 + 1) * C, (i % 4) * C:(i % 4 + 1) * C] = np.stack([n[..., 0], n[..., 1], d], -1)
    save(A, 'tex/detail', 88)


def folds(C):
    """Cloth at the scale of a garment: creases, hanging folds and the mottling of dye."""
    y, x = np.mgrid[0:C, 0:C] / C; r = np.random.default_rng(404); out = []
    wrapd = lambda d: (d + 0.5) % 1 - 0.5
    def crease(h, cx, cy, a, L, w, amp, bend=0.0):
        dx, dy = wrapd(x - cx), wrapd(y - cy); ca, sa = np.cos(a), np.sin(a)
        u = (dx * ca + dy * sa) / L; v = (-dx * sa + dy * ca) - bend * L * u * u
        env = np.clip(1 - u * u, 0, 1) ** 1.5; ww = w * (0.4 + 0.6 * env)
        # a soft ridge beside a sharper valley
        return h + amp * env * (np.exp(-(v / ww) ** 2) - 0.7 * np.exp(-((v - ww * 1.6) / (ww * 0.8)) ** 2))
    def cell(h, k, gain):
        h = ndimage.gaussian_filter(h, 1.5, mode='wrap'); h = (h - h.mean()) / (np.abs(h - h.mean()).max() + 1e-6)
        return 0.5 + h * gain, nrm_from(h, k)
    # creases where fitted cloth bunches
    h = np.zeros((C, C))
    for i in range(26):
        h = crease(h, *r.random(2), r.normal(0.45 if i % 2 else -0.4, 0.25), r.uniform(0.12, 0.28), r.uniform(0.02, 0.045), r.uniform(0.4, 1), r.normal(0, 0.12))
    out.append(cell(h + (fbm(C, 4, 3, 81) - 0.5) * 0.5, 4, 0.2))
    # long folds of hanging cloth
    h = np.zeros((C, C))
    for i in range(14):
        h = crease(h, (i + r.random()) / 14, r.random(), np.pi / 2 + r.normal(0, 0.05), r.uniform(0.3, 0.48), r.uniform(0.025, 0.05), r.uniform(0.6, 1), r.normal(0, 0.04))
    out.append(cell(h, 4, 0.18))
    # mottling of hand-dyed cloth
    h = fbm(C, 3, 5, 85) - 0.5 + (ndimage.gaussian_filter(r.standard_normal((C, C)), (10, 1.5), mode='wrap')) * 0.8
    out.append(cell(h, 1.5, 0.3))
    return out


def read_hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); _, H, _, W = b[i:j].split(); H, W = int(H), int(W); i = j + 1
    out = np.zeros((H, W, 4), np.uint8); buf = memoryview(b)
    for r in range(H):
        i += 4
        for c in range(4):
            x = 0; row = bytearray()
            while x < W:
                n = buf[i]; i += 1
                if n > 128: n -= 128; row += bytes([buf[i]]) * n; i += 1
                else: row += buf[i:i + n]; i += n
                x += n
            out[r, :, c] = np.frombuffer(row, np.uint8)
    e = out[..., 3].astype(float); return out[..., :3] * np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)[..., None]


def skies(only=None):
    meta = json.load(open(f'{OUT}/sky/sky.json')) if only else {}
    for k in only or SKY:
        a = read_hdr(f'{SRC}/sky/{k}.hdr'); H, W, _ = a.shape
        lum = a @ [0.2126, 0.7152, 0.0722]
        indoor = k in ('hall', 'warm')
        ref = np.median(lum[:H // 2]) if not indoor else np.percentile(lum, 60)
        a = a * (0.35 / ref); lum = lum * (0.35 / ref)
        # sun = brightest region of the upper hemisphere
        bl = ndimage.uniform_filter(lum[:H // 2], 9); sy, sx = np.unravel_index(bl.argmax(), bl.shape)
        # roll so the sun sits at a fixed azimuth (u = 0.5)
        if not indoor:
            sh = W // 2 - sx; a = np.roll(a, sh, 1); lum = np.roll(lum, sh, 1); sx = W // 2
        sun = a[max(sy - 6, 0):sy + 6, max(sx - 6, 0):sx + 6].reshape(-1, 3).mean(0); sun = sun / sun.max()
        hor = np.minimum(a[int(H * 0.44):int(H * 0.49)].reshape(-1, 3), 4).mean(0)  # without the sun's disc
        zen = a[:H // 6].reshape(-1, 3).mean(0)
        meta[k] = dict(elev=round(float((0.5 - sy / H) * 180), 1), sun=[round(float(c), 3) for c in sun], hor=[round(float(c), 3) for c in hor], zen=[round(float(c), 3) for c in zen],
                       peak=round(float(min(lum.max(), 9999)), 1))
        # store with a reversible curve: v = sqrt(c / (c + 1)) ; decoded in the shader
        enc = lambda c: np.sqrt(c / (c + 1.0))
        if not indoor:
            top = a[:H // 2 + H // 16].copy()
            fade = np.linspace(0, 1, H // 16)[:, None, None]; top[H // 2:] = top[H // 2:] * (1 - fade) + hor * fade
            save(enc(np.minimum(top, 30)), f'sky/{k}', 80)
        small = np.asarray(a.reshape(64, H // 64, 128, W // 128, 3).mean((1, 3)))
        small = np.minimum(small, 6)
        if not indoor: small[32:] = small[32:] * 0.3 + np.array([0.12, 0.10, 0.08]) * 0.7 * (hor.mean() / 0.35) * 0.6
        meta[k]['env'] = base64.b64encode(zlib.compress((np.clip(enc(small), 0, 1) * 255).astype(np.uint8).tobytes(), 9)).decode()
        print(k, {q: v for q, v in meta[k].items() if q != 'env'})
    json.dump(meta, open(f'{OUT}/sky/sky.json', 'w'))


def foliage():
    """Atlas: a cluster of leaves on the left, a tuft of grass on the right."""
    from PIL import ImageDraw, ImageFilter
    import math
    r = np.random.default_rng(4); S = 1024; im = Image.new('RGBA', (S * 2, S), (70, 90, 40, 0)); d = ImageDraw.Draw(im)
    def leaf(x, y, a, L, w, c):
        ca, sa = math.cos(a), math.sin(a); pts = []
        for side in (1, -1):
            for t in (np.linspace(0, 1, 9) if side > 0 else np.linspace(1, 0, 9)):
                o = side * w * math.sin(t * math.pi) ** 0.8; pts.append((x + ca * L * t - sa * o, y + sa * L * t + ca * o))
        d.polygon(pts, fill=tuple(int(v) for v in c) + (255,))
        d.polygon(pts[:9], fill=tuple(int(min(255, v * 1.18)) for v in c) + (255,))
        d.line([pts[0], pts[8]], fill=tuple(int(v * 0.7) for v in c) + (255,), width=3)
    twigs = []
    for i in range(11):
        a = i / 11 * 2 * math.pi + r.uniform(-.2, .2); L = r.uniform(280, 400); twigs.append((a, L))
        d.line([(512, 512), (512 + math.cos(a) * L, 512 + math.sin(a) * L)], fill=(70, 55, 40, 255), width=9)
    for layer in range(3):
        for a, L in twigs:
            for k in range(9):
                t = r.uniform(0.15, 1.0); x, y = 512 + math.cos(a) * L * t, 512 + math.sin(a) * L * t
                sh = (0.55 + layer * 0.25) * r.uniform(0.8, 1.15)
                leaf(x, y, a + r.choice([-1, 1]) * r.uniform(0.3, 1.2), r.uniform(80, 130), r.uniform(20, 32), np.array([95, 125, 55]) * sh * r.uniform(.9, 1.1, 3))
    for i in range(90):
        x0 = S + 512 + r.normal() * 130; h = r.uniform(350, 950); bend = r.normal() * 160 + (x0 - S - 512) * 0.6; w = r.uniform(9, 18)
        c = np.array([120, 135, 65]) * r.uniform(0.6, 1.2) * r.uniform(.92, 1.08, 3)
        prev = None
        for t in np.linspace(0, 1, 10):
            x = S + np.clip(x0 - S + bend * t * t, 20, 1000); y = S - 4 - h * t; ww = w * (1 - t) + 1
            cur = ((x - ww, y), (x + ww, y))
            if prev: d.polygon([prev[0], prev[1], cur[1], cur[0]], fill=tuple(int(v * (0.45 + 0.7 * t)) for v in c) + (255,))
            prev = cur
    im = im.resize((1024, 512), Image.LANCZOS); a = np.asarray(im).astype(float)
    # bleed colour outward so mipmaps keep clean edges
    m = a[..., 3] > 20; idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    a[..., :3] = a[idx[0], idx[1], :3]
    Image.fromarray(a.astype(np.uint8), 'RGBA').save(f'{OUT}/tex/foliage.webp', quality=85, method=5)


def flora():
    """The wider atlas used by the outdoor builders."""
    import outdoors_tex; outdoors_tex.OUT = OUT; outdoors_tex.flora()


if __name__ == '__main__':
    what = sys.argv[2:] or ['world', 'heights', 'wear', 'decals', 'neutral', 'detail', 'skies', 'foliage', 'flora']
    for w in what: globals()[w]()
