"""Packs Poly Haven surfaces and skies.
mat/<k>.webp colour; mat/<k>_n.webp = normal x, normal y, roughness; mat/<k>_h.webp = height, occlusion, cavity.
env/<k>.webp = upper hemisphere, encoded (c/range)^(1/2.4).
env/p_<k>.webp = full sphere for lighting, same encoding, mean luminance 0.5.
wear.webp = tiling imperfections: smudges, scratches, chips.
detail.webp = one tile per kind of prop surface, stacked: normal x, normal y, tone."""
import json, os, sys, re
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from fetch import texture, hdri, height
from sources import TEX, SKY, DETAIL, RELIEF, PROBE
from pack import OUT, ROOT

def f32(p, n): return np.asarray(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))

GREY = {'carpet', 'velvet', 'container', 'cloth', 'siding'}

def surfaces():
    meta = {}
    for k, (a, m, n) in TEX.items():
        t = texture(a); c = f32(t['c'], n); nn = min(n, 512)
        nr = f32(t['n'], nn); arm = f32(t['a'], nn)
        if t['ak'] == 'arm': ao, ro = arm[..., 0], arm[..., 1]
        else: ao, ro = np.ones_like(arm[..., 0]), arm[..., 0]
        ao2 = np.asarray(img(ao).resize((n, n))).astype(np.float32)[..., None] / 255
        c = c * (0.55 + 0.45 * ao2)
        if k in GREY:
            l = c.mean(2, keepdims=True); c = np.repeat(np.clip(l / l.mean() * 0.62, 0, 1), 3, 2)
        if k == 'moon':
            l = c.mean(2, keepdims=True); c = np.repeat(np.clip((l - l.mean()) * 3 + 0.45, 0, 1), 3, 2)
        img(c).save(f'{OUT}/mat/{k}.webp', quality=78, method=6)
        nr[..., 2] = ro
        img(nr).save(f'{OUT}/mat/{k}_n.webp', quality=72, method=6)
        lin = (c ** 2.2).reshape(-1, 3).mean(0)
        meta[k] = [m, [round(float(x), 3) for x in lin]]
    return meta

def gray(p, n): return np.asarray(Image.open(p).convert('L').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255

def stretch(h, a=1.5, b=98.5):
    lo, hi = np.percentile(h, [a, b]); return np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1)

def integrate(nr, cut=12):
    """Height recovered from a normal map (Frankot-Chellappa), keeping features smaller than 1/cut of the tile."""
    n = nr.shape[0]; v = nr * 2 - 1; z = np.maximum(v[..., 2], 0.3)
    wy = np.fft.fftfreq(n)[:, None] * 2 * np.pi; wx = np.fft.fftfreq(n)[None, :] * 2 * np.pi
    d = wx ** 2 + wy ** 2; d[0, 0] = 1
    F = (-1j * wx * np.fft.fft2(-v[..., 0] / z) - 1j * wy * np.fft.fft2(v[..., 1] / z)) / (d + (2 * np.pi * cut / n) ** 2); F[0, 0] = 0
    return np.real(np.fft.ifft2(F)).astype(np.float32)

def joints(ao, n, top=60):
    """Grooves where the occlusion map is dark, rounded into bevelled blocks."""
    a = stretch(ao, 1, top)
    return stretch(0.55 * gaussian_filter(a, n / 320, mode='wrap') + 0.45 * gaussian_filter(a, n / 110, mode='wrap'), 1, 85)

def peaks(g, most, gap, rel=0.3, wrap=True):
    n = len(g); out = []
    for x in np.argsort(-g):
        if g[x] < g.max() * rel or len(out) >= most: break
        if all((min(abs(x - o), n - abs(x - o)) if wrap else abs(x - o)) > gap for o in out): out.append(int(x))
    return sorted(out)

def blocks(gx, gy, rows, gap=0.1, most=6, soft=90, vary=0.15):
    """Coursed masonry: find the joints in two groove maps and raise each block."""
    from scipy.ndimage import gaussian_filter1d, distance_transform_edt
    n = gx.shape[0]
    ys = peaks(gaussian_filter1d(gy.mean(1), 1.5, mode='wrap'), rows, n / rows * 0.6)
    J = np.ones((n, n), bool); off = np.zeros((n, n)); rs = np.random.RandomState(4)
    for y0, y1 in zip(ys, ys[1:] + ys[:1]):
        L = (y1 - y0) % n or n; rr = (np.arange(L) + y0) % n
        xs = peaks(gaussian_filter1d(gx[rr[5:-5]].mean(0), 1.5, mode='wrap'), most, n * gap)
        J[y0] = False
        for k, x in enumerate(xs):
            J[rr, x] = False; W = (xs[(k + 1) % len(xs)] - x) % n or n
            off[np.ix_(rr, (np.arange(W) + x) % n)] = rs.rand()
    dist = distance_transform_edt(np.tile(J, (3, 3)))[n:2 * n, n:2 * n]
    return np.clip(dist / (n / soft), 0, 1) ** 0.7 * (1 - vary + vary * off)

def grid(n, k, w):
    t = (np.arange(n) + 0.5) / n * k; e = np.abs(t - np.round(t)) / k * n
    return np.clip(np.minimum(e[:, None], e[None, :]) / w, 0, 1) ** 0.7

# How each set's relief is built. Masonry keeps flat faces and deep joints; ground keeps its grain.
MASONRY = {'castle': (0.6, 0.4), 'stonewall': (0.4, 0.6), 'cobble': (0.55, 0.45), 'brick': (0.7, 0.3), 'flag': (0.6, 0.4), 'paving': (1, 0), 'mosaic': (0.7, 0.3)}
FLAT = {'plaster': 16, 'concrete': 16, 'cfloor': 16, 'asphalt': 24, 'burned': 12, 'wood': 16, 'rust': 16, 'leather': 12, 'dirt': 10, 'snowroad': 10, 'grass': 12, 'forest': 10, 'leaves': 12, 'sand': 8, 'moon': 8, 'snow': 8, 'mud': 8}

def relief(k, a, n, t):
    h = gray(height(a), n); nr = f32(t['n'], n); ao = f32(t['a'], n)[..., 0]
    fine = stretch(integrate(nr, 24))
    if k == 'dungeon':
        g = -integrate(nr, 30); return stretch(blocks(g, g, 5, gap=0.12, most=4) * 0.8 + fine * 0.2, 0.5, 99.5)
    if k == 'tiles': return stretch(grid(n, 4, n / 200) * 0.75 + fine * 0.25, 0.5, 99.5)
    if k == 'marble':  # each slab sits at its own height in the scan; keep only the joints between them
        return stretch(blocks(np.abs(h - np.roll(h, 1, 1)), np.abs(h - np.roll(h, 1, 0)), 4, gap=0.15, most=4, soft=200, vary=0.05) * 0.85 + fine * 0.15, 0.5, 99.5)
    if k == 'sandstone':  # a moulded cornice over a field of blocks
        row = gaussian_filter(h.mean(1), 2, mode='wrap'); band = np.clip((row - np.median(row)) / 0.5, 0, 1)[:, None]
        g = np.maximum(0, gaussian_filter(ao, n / 60, mode='wrap') - ao)
        g = np.maximum(gaussian_filter(g, (n / 150, 0), mode='wrap'), gaussian_filter(g, (0, n / 150), mode='wrap'))
        J = 1 - np.clip(gaussian_filter(stretch(g, 50, 97), n / 250, mode='wrap') * 1.8, 0, 1)
        return stretch(0.65 * J + 0.25 * band + 0.1 * fine, 0.5, 99.5)
    if k in MASONRY:
        wh, wj = MASONRY[k]
        H = stretch(h - gaussian_filter(h, n / 14, mode='wrap'), 2, 97)
        return stretch(wh * H + wj * joints(ao, n), 2, 96)
    if k in FLAT: return stretch(0.65 * stretch(integrate(nr, FLAT[k])) + 0.35 * stretch(h - gaussian_filter(h, n / FLAT[k], mode='wrap')) if h.std() > 0.02 else stretch(integrate(nr, FLAT[k])))
    if h.std() < 0.02: return stretch(integrate(nr, 10))
    if k in ('roof', 'oldwood', 'bark', 'planks', 'floor'): return stretch(h - gaussian_filter(h, n / 16, mode='wrap'))
    if k in ('rock', 'darkrock', 'cliff', 'moss', 'gravel'): return stretch(0.75 * stretch(h - 0.8 * gaussian_filter(h, n / 8, mode='wrap')) + 0.25 * stretch(integrate(nr, 16)))
    return stretch(h - 0.3 * gaussian_filter(h, n / 8, mode='wrap'))

def heights():
    meta = {}
    for k, depth in RELIEF.items():
        a, m, n = TEX[k]; n = 512 if k in ('castle', 'dungeon', 'flag', 'brick', 'cobble', 'stonewall', 'rock', 'panel', 'roof', 'siding', 'paving', 'gravel', 'oldwood', 'bark', 'sandstone') else 256
        t = texture(a); arm = f32(t['a'], n)
        h = gaussian_filter(relief(k, a, n, t), 0.7 * n / 512, mode='wrap')
        cav = np.clip(0.5 + (h - gaussian_filter(h, n / 40, mode='wrap')) * 2.5, 0, 1)
        ao = arm[..., 0] if t['ak'] == 'arm' else np.clip(0.55 + 0.45 * h + (cav - 0.5), 0, 1)
        ao = np.minimum(ao, 0.6 + 0.4 * np.clip(h * 1.4, 0, 1))
        img(np.dstack([h, ao, cav])).save(f'{OUT}/mat/{k}_h.webp', quality=72, method=6)
        meta[k] = depth
    return meta

def read_hdr(p):
    d = open(p, 'rb').read(); m = re.search(rb'-Y (\d+) \+X (\d+)\n', d); H, W = int(m[1]), int(m[2]); i = m.end()
    out = np.zeros((H, W, 4), np.uint8); buf = memoryview(d)
    for y in range(H):
        i += 4
        for ch in range(4):
            x = 0; row = bytearray()
            while x < W:
                n = buf[i]; i += 1
                if n > 128: n -= 128; row += bytes([buf[i]]) * n; i += 1
                else: row += buf[i:i + n]; i += n
                x += n
            out[y, :, ch] = np.frombuffer(row, np.uint8)
    e = out[..., 3].astype(np.float32)
    return out[..., :3].astype(np.float32) * np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)[..., None]

def skies():
    meta = {}
    for k, a in SKY.items():
        h = read_hdr(hdri(a)); H, W, _ = h.shape
        up = h[:H // 2 + H // 32].copy()
        lum = up @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        sm = gaussian_filter(lum[:H // 2], 3)
        sy, sx = np.unravel_index(sm.argmax(), sm.shape)
        el = 90 - (sy + 0.5) / H * 180; az = (sx + 0.5) / W
        # normalise so the median sky sits near 0.5
        g = 0.6 / np.minimum(lum[:H // 2], np.percentile(lum[:H // 2], 98)).mean(); up *= g; lum = lum * g
        sun = up[max(0, sy - 12):sy + 12, max(0, sx - 12):sx + 12].reshape(-1, 3).mean(0); sun = sun / sun.max()
        rng = float(np.clip(np.percentile(lum, 99.5) * 1.2, 2, 6))
        enc = (np.clip(up / rng, 0, 1)) ** (1 / 2.4)
        img(enc).save(f'{OUT}/env/{k}.webp', quality=88, method=6)
        cl = np.minimum(up, rng)
        hor = np.median(cl[int(H * 0.44):H // 2].reshape(-1, 3), 0); zen = np.median(cl[:H // 5].reshape(-1, 3), 0); avg = cl[:H // 2].reshape(-1, 3).mean(0)
        r = lambda v: [round(float(x), 3) for x in v]
        meta[k] = dict(r=round(rng, 3), el=round(float(el), 1), u=round(float(az), 4), sun=r(sun), hor=r(hor), zen=r(zen), avg=r(avg))
        print(k, meta[k])
    return meta

def probes():
    meta = {}
    for k, a in PROBE.items():
        h = read_hdr(hdri(a, '1k')); H, W, _ = h.shape
        h = h.reshape(256, H // 256, 512, W // 512, 3).mean((1, 3))
        w = np.cos((np.arange(256) + 0.5) / 256 * np.pi - np.pi / 2)[:, None]
        lum = h @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        avg = lambda v: (v * w).sum() / (w.sum() * 512)
        h = h * (0.5 / avg(lum)); h = np.minimum(h, 12.0); h *= 0.5 / avg(h @ np.array([0.2126, 0.7152, 0.0722], np.float32))
        rng = 12.0
        img(np.clip(h / rng, 0, 1) ** (1 / 2.4)).save(f'{OUT}/env/p_{k}.webp', quality=90, method=6)
        meta[k] = [round(float(avg(h[..., i])), 3) for i in range(3)]
    return meta

def wear(n=512):
    """Tiling imperfections: R smudges and grime, G scratches, B chips and speckle."""
    from PIL import ImageDraw
    rs = np.random.RandomState(11)
    def fbm(s, o=5):
        a = sum(gaussian_filter(rs.rand(n, n), s / 2 ** i, mode='wrap') * (0.6 ** i) * (s / 2 ** i) for i in range(o))
        return (a - a.mean()) / a.std()
    smudge = np.clip(0.5 + 0.2 * fbm(40) + 0.06 * fbm(4, 2), 0, 1)
    S = 2; im = Image.new('L', (n * S, n * S), 0); d = ImageDraw.Draw(im)
    for _ in range(170):
        x, y = rs.rand(2) * n * S; a = rs.choice([0.3, 1.9, rs.rand() * 6.28]) + rs.randn() * 0.25
        L = (20 + rs.rand() ** 2 * 160) * S; bend = rs.randn() * 0.004; v = int(90 + rs.rand() * 165)
        pts = []
        for t in range(0, int(L), 6):
            pts.append((x, y)); a += bend * 6; x += np.cos(a) * 6; y += np.sin(a) * 6
        for ox in (-n * S, 0, n * S):
            for oy in (-n * S, 0, n * S): d.line([(p + ox, q + oy) for p, q in pts], fill=v, width=S + int(rs.rand() < 0.3))
    scr = np.asarray(im.resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
    chips = np.clip(0.5 + 0.2 * fbm(10, 4), 0, 1)
    img(np.dstack([smudge, scr, chips])).save(f'{OUT}/wear.webp', quality=85, method=6)

def noise():
    rs = np.random.RandomState(7); n = 256; out = np.zeros((n, n, 3))
    for ch, s in enumerate((14, 6, 2)):
        a = sum(gaussian_filter(rs.rand(n, n), s / (2 ** o), mode='wrap') * (0.55 ** o) * (s / 2 ** o) for o in range(4))
        out[..., ch] = (a - a.mean()) / a.std() * 0.17 + 0.5
    img(out).save(f'{OUT}/noise.webp', quality=90)

def fbm(n, s, o=4, seed=0, aniso=(1, 1)):
    rs = np.random.RandomState(seed); a = 0
    for i in range(o):
        k = s / 2 ** i; a = a + gaussian_filter(rs.randn(n, n), (k * aniso[0], k * aniso[1]), mode='wrap') * (0.55 ** i) * k
    return (a - a.mean()) / a.std()

def slope(h): return np.dstack([np.roll(h, 1, 1) - np.roll(h, -1, 1), np.roll(h, -1, 0) - np.roll(h, 1, 0)])

def weave(n):
    """Plain-woven cloth: threads passing over and under one another."""
    rs = np.random.RandomState(3); k = 32; y, x = (np.mgrid[0:n, 0:n] + 0.5) / n * k
    i, j = x.astype(int), y.astype(int); fx, fy = x - i - 0.5, y - j - 0.5
    warp = (i + j) % 2 == 0
    across, along = np.where(warp, fx, fy), np.where(warp, fy, fx)
    h = np.cos(across * np.pi) * (0.6 + 0.4 * np.cos(along * np.pi))
    return h, np.where(warp, rs.randn(k)[i], rs.randn(k)[j]) * 0.4 + h + fbm(n, 12, 2, 5) * 0.5

def brushed(n):
    """Brushed metal with a few dents."""
    h = fbm(n, 1.0, 2, 8, (1, 30)) * 0.5 + fbm(n, 20, 3, 9) * 0.6
    return h, h + fbm(n, 30, 3, 10) * 0.8

def pebble(n):
    """Pebbled leather."""
    from scipy.spatial import cKDTree
    rs = np.random.RandomState(12); P = rs.rand(700, 2) * n; T = cKDTree(P, boxsize=n)
    y, x = np.mgrid[0:n, 0:n]; w = np.dstack([fbm(n, 16, 2, 1), fbm(n, 16, 2, 2)]) * 6
    d, _ = T.query(((np.dstack([y, x]) + w) % n).reshape(-1, 2), 2)
    h = gaussian_filter(np.clip((d[:, 1] - d[:, 0]).reshape(n, n) / 5, 0, 1), 1, mode='wrap')
    return h, h + fbm(n, 24, 3, 4) * 0.4

def peel(n):
    """The faint orange peel of paint and moulded plastic."""
    h = fbm(n, 2, 1, 21) * 0.15 + fbm(n, 30, 2, 22)
    return h, fbm(n, 20, 4, 23)

def detail(n=256):
    """Even, normalised grain that props lay over their own colour and roughness."""
    out = []
    z = lambda v: (v - v.mean()) / (v.std() + 1e-5)
    made = {'weave': weave, 'brushed': brushed, 'pebble': pebble, 'peel': peel}
    for a in DETAIL:
        if a in made: h, tone = made[a](n); nr = slope(h)
        else:
            t = texture(a); c = f32(t['c'], n) @ np.array([0.3, 0.59, 0.11], np.float32); nr = f32(t['n'], n)[..., :2] * 2 - 1
            arm = f32(t['a'], n); ro = arm[..., 1] if t['ak'] == 'arm' else arm[..., 0]
            hp = lambda v: v - gaussian_filter(v, n / 10, mode='wrap') * 0.7  # keep the grain, lose the blotches
            tone = z(hp(c)) - 0.5 * z(hp(ro))
        nr = (nr - nr.mean((0, 1))) / (nr.std() + 1e-5)
        out.append(np.dstack([nr * 0.16 + 0.5, z(tone) * 0.17 + 0.5]))
    img(np.vstack(out)).save(f'{OUT}/detail.webp', quality=82, method=6)

if __name__ == '__main__':
    path = f'{ROOT}/games/ready-player-one/js/gfx/manifest.js'
    old = {k: json.loads(v) for k, v in re.findall(r'export const (\w+) = (.*);', open(path).read())} if os.path.exists(path) else {}
    only = sys.argv[1:]
    want = lambda k: not only or k in only
    if want('detail'): detail()
    if want('noise'): noise()
    if want('wear'): wear()
    m = surfaces() if want('surfaces') else old['MATS']; s = skies() if want('skies') else old['SKIES']
    r = heights() if want('heights') else old.get('RELIEF', {})
    e = probes() if want('probes') else old.get('PROBES', {})
    j = lambda o: json.dumps(o, separators=(',', ':'))
    open(path, 'w').write('// Generated by tests/ready-player-one/art/textures.py\n// MATS: [metres per tile, mean linear colour]. RELIEF: depth in metres.\n'
        f'export const MATS = {j(m)};\nexport const SKIES = {j(s)};\nexport const RELIEF = {j(r)};\nexport const PROBES = {j(e)};\n')
