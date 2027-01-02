# Packs Poly Haven textures and light probes for the browser.
# usage: surfaces.py <work dir> <assets dir> <manifest.js>
import sys, os, json, glob
import numpy as np
from scipy import ndimage
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from fetch import TEX, HDRI

BIG = {'sand', 'grass', 'forest', 'mud', 'dirt', 'rock', 'cliff', 'cobble', 'concrete', 'stone', 'fort', 'planks', 'floor', 'parquet', 'asphalt', 'cfloor'}

def integrate(n, cut=0.0):
    """Height from an OpenGL normal map, by least squares in the frequency domain.
    `cut` damps swells broader than 1/cut of the tile."""
    gx = -n[..., 0] / np.maximum(n[..., 2], .3); gy = n[..., 1] / np.maximum(n[..., 2], .3)
    h, w = gx.shape; fy = np.fft.fftfreq(h)[:, None] * 2 * np.pi; fx = np.fft.fftfreq(w)[None] * 2 * np.pi
    d = fx ** 2 + fy ** 2 + (cut * 2 * np.pi / w) ** 2; d[0, 0] = d[0, 0] or 1
    z = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / d; z[0, 0] = 0
    return np.real(np.fft.ifft2(z))

# Laid surfaces: flat faces with recessed joints. Value is how many blocks span a tile.
LAID = {'brick': 8, 'stone': 5, 'cobble': 10, 'church': 6, 'tiles': 4, 'marble': 4, 'floor': 10, 'parquet': 10, 'deck': 10,
        'planks': 12, 'pine': 8, 'slate': 16, 'tatami': 4, 'fort': 6, 'roof': 8, 'panel': 4, 'concrete': 6, 'asphalt': 6}
# Laid surfaces whose scanned displacement is unusable; joints are found in the other maps.
GRID = {'tiles': 4, 'marble': 4}
MASONRY = {'stone'}

def grid_joints(r, o, n, stagger):
    """Straight joints of a regular tiling, from the row and column profiles."""
    S = r.shape[0]; x = np.arange(S); g = r - o
    def phase(p):
        p = p - ndimage.gaussian_filter1d(p, 10, mode='wrap')
        return np.angle((p * np.exp(2j * np.pi * n * x / S)).sum()) / (2 * np.pi)
    def line(ph):
        f = (x / S * n - ph) % 1; d = np.minimum(f, 1 - f) * S / n
        return np.clip(1 - (d - .6) / 2.2, 0, 1)
    ph = phase(g.mean(1)); out = np.repeat(line(ph)[:, None], S, 1)
    for i in range(n):  # each course may be staggered
        ys = (np.arange(S // n) + int((ph + i) / n * S)) % S
        out[ys] = np.maximum(out[ys], line(phase((g[ys[8:-8]] if stagger else g).mean(0)))[None])
    return out

def mortar(c, o):
    """Courses of ashlar: find the bed joints across the tile, then the head joints in each course."""
    S = c.shape[0]; d = ndimage.gaussian_filter(c, 8, mode='wrap') - c + 2 * (ndimage.gaussian_filter(o, 8, mode='wrap') - o)
    def peaks(p, gap, k):
        p = ndimage.gaussian_filter1d(p, 1.5, mode='wrap'); m = np.median(p); t = m + k * (p.max() - m); out = []
        for i in np.argsort(-p):
            if p[i] < t: break
            if all(min(abs(i - j), S - abs(i - j)) > gap for j in out): out.append(i)
        return sorted(out)
    x = np.arange(S); dist = lambda js: np.min([np.minimum(abs(x - j), S - abs(x - j)) for j in js], 0) if js else np.full(S, 99.)
    rows = peaks(d.mean(1), S // 12, .5); D = np.repeat(dist(rows)[:, None], S, 1).astype(np.float32)
    for a, b in zip(rows, rows[1:] + [rows[0] + S]):
        ys = np.arange(a, b) % S; cols = peaks(d[ys[6:-6]].mean(0), S // 6, .72)
        D[ys] = np.minimum(D[ys], dist(cols)[None])
    return np.clip(1 - (D - .5) / 3.5, 0, 1)

def norm(a, lo=1.5, hi=97):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(h - l, 1e-6), 0, 1)

def height(work, k, out):
    """Relief for parallax occlusion mapping. Red: height, 1 at the outer surface. Green: occlusion."""
    S = 384
    rd = lambda s, m='L': np.asarray(Image.open(f'{work}/tex/{k}_{s}.jpg').convert(m).resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
    has = lambda s: os.path.exists(f'{work}/tex/{k}_{s}.jpg')
    n = rd('n', 'RGB') * 2 - 1
    a = rd('h') if has('h') else np.zeros((S, S), np.float32)
    o = rd('o') if has('o') else np.ones((S, S), np.float32)
    agree = 0
    if a.std() > 1e-3:
        cs = [np.corrcoef(ndimage.sobel(a, ax, mode='wrap').ravel(), g.ravel())[0, 1] for ax, g in ((1, -n[..., 0]), (0, n[..., 1]))]
        agree = np.nanmax(cs)
    blur = lambda x, s: ndimage.gaussian_filter(x, s, mode='wrap')
    if k in GRID:
        a = 1 - grid_joints(rd('r'), o, GRID[k], k == 'marble')
    elif k == 'tatami':
        r = rd('r'); a = 1 - norm(blur(r, 8) - r, 60, 99.5) * .8
    elif k in MASONRY:
        j = mortar(rd('c'), o)
        a = np.clip(1 - j * .8 - .3 * (1 - norm(integrate(n, 14), 2, 90)), 0, 1)
    elif k in LAID:
        c = LAID[k]; b = norm(integrate(n, c * .8))
        if agree >= .45: b = .65 * norm(a - blur(a, S / c * .7)) + .35 * b
        if o.std() > .01: b = b + .5 * norm(o - blur(o, S / c), 1, 90)
        a = norm(b, 2, 80 if k not in ('fort', 'roof', 'concrete', 'asphalt', 'cobble') else 93)
        a = a ** .8
    else:
        if agree < .45: a = integrate(n, 2)
        a = norm(a - .85 * blur(a, S / 12))
    a = blur(a, .6)
    cav = np.clip(1 - np.maximum(blur(a, 5) - a, 0) * 1.6 - (1 - a) * .2, 0, 1)
    occ = np.minimum(o, cav) if o.std() > .01 else cav
    occ = blur(np.maximum(occ, .25), .8)
    img = np.stack([a, occ, np.full_like(a, .5)], 2)
    Image.fromarray((img * 255 + .5).astype(np.uint8)).save(f'{out}/mat/{k}_h.webp', quality=68, method=5)
    return k

def tex(args):
    work, out, k = args
    c = Image.open(f'{work}/tex/{k}_c.jpg').convert('RGB')
    s = 768 if k in BIG else 512
    c.resize((s, s), Image.LANCZOS).save(f'{out}/mat/{k}.webp', quality=72, method=5)
    n = np.asarray(Image.open(f'{work}/tex/{k}_n.jpg').convert('RGB').resize((384, 384), Image.LANCZOS)).copy()
    rp = f'{work}/tex/{k}_r.jpg'
    r = np.asarray(Image.open(rp).convert('L').resize((384, 384), Image.LANCZOS)) if os.path.exists(rp) else np.full((384, 384), 200, np.uint8)
    n[..., 2] = r
    Image.fromarray(n).save(f'{out}/mat/{k}_n.webp', quality=70, method=5)
    height(work, k, out)
    a = (np.asarray(c.resize((32, 32))).reshape(-1, 3) / 255.0) ** 2.2
    return k, [round(float(v), 3) for v in a.mean(0)]

def read_hdr(p):
    b = open(p, 'rb').read()
    i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, h, _, w = b[i:j].split(); h, w = int(h), int(w); i = j + 1
    d = np.frombuffer(b, np.uint8); out = np.zeros((h, 4, w), np.uint8)
    for y in range(h):
        i += 4; row = bytearray()
        while len(row) < 4 * w:
            n = b[i]; i += 1
            if n > 128: row += bytes([b[i]]) * (n - 128); i += 1
            else: row += b[i:i + n]; i += n
        out[y] = np.frombuffer(bytes(row), np.uint8).reshape(4, w)
    o = out.transpose(0, 2, 1).astype(np.float32)
    return o[..., :3] * np.exp2(o[..., 3:] - 136)

def down(a, w):
    h = w // 2; f = a.shape[1] // w
    return a.reshape(h, f, w, f, 3).mean((1, 3))

def enc(a, path, q=82):
    # reversible: e = (x/(1+x))^(1/2.2)
    e = (a / (1 + a)) ** (1 / 2.2)
    Image.fromarray((np.clip(e, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=q, method=5)

def env(args):
    work, out, k = args
    a = read_hdr(f'{work}/hdri/{k}.hdr')
    h, w, _ = a.shape
    L = a @ np.array([.2126, .7152, .0722], np.float32)
    el = (0.5 - (np.arange(h) + .5) / h) * np.pi
    wt = np.cos(el)[:, None] * np.ones((1, w))
    mean = (L * wt).sum() / wt.sum()
    a = a / mean * 0.5; L = L / mean * 0.5
    sky = 'puresky' in HDRI[k]
    y, x = np.unravel_index(np.argmax(L[:h // 2]), (h // 2, w))
    # three.js equirect: u = atan(z, x)/2pi + .5
    az = ((x + .5) / w - .5) * 2 * np.pi; e = el[y]
    sun = [float(np.cos(e) * np.cos(az)), float(np.sin(e)), float(np.cos(e) * np.sin(az))]
    cap = 6.0 if sky else 12.0
    excess = np.maximum(a - cap, 0)
    energy = float(((excess @ np.array([.2126, .7152, .0722])) * wt).sum() / wt.sum() * 4 * np.pi)
    sc = excess.reshape(-1, 3).sum(0); sc = sc / max(sc.max(), 1e-6) if energy > 0.5 else np.ones(3)
    c = np.minimum(a, cap)
    if sky:
        # fill below the horizon with a dim ground tone
        hor = c[h // 2 - h // 40:h // 2 - 2].mean((0, 1))
        t = np.clip(-el / 0.25, 0, 1)[:, None, None]
        ground = hor * 0.35 * np.array([1, .95, .85])
        c = c * (1 - t) + ground * t
        enc(c[:h // 2 + h // 32], f'{out}/env/{k}_s.webp', 90)
    else:
        hor = c[h // 2 - 8:h // 2 + 8].mean((0, 1))
    enc(down(c, 512), f'{out}/env/{k}.webp', 85)
    up = c[:h // 2].mean((0, 1))
    r = lambda v: [round(float(q), 3) for q in v]
    return k, dict(sun=r(sun), col=r(sc), e=round(energy, 2), hor=r(hor), up=r(up), sky=int(sky))

if __name__ == '__main__':
    work, out, man = sys.argv[1:4]
    if man == 'height':
        with ProcessPoolExecutor(4) as ex: list(ex.map(height, [work] * len(TEX), TEX, [out] * len(TEX)))
        sys.exit()
    os.makedirs(f'{out}/mat', exist_ok=True); os.makedirs(f'{out}/env', exist_ok=True)
    with ProcessPoolExecutor(4) as ex:
        M = dict(ex.map(tex, [(work, out, k) for k in TEX]))
        E = dict(ex.map(env, [(work, out, k) for k in HDRI]))
    with open(man, 'w') as f:
        f.write('// Generated by tests/cryptonomicon/art/surfaces.py\n')
        f.write(f'export const MATS = {json.dumps(M, separators=(",", ":"))};\n')
        f.write(f'export const ENVS = {json.dumps(E, separators=(",", ":"))};\n')
    for k, v in E.items(): print(k, v)
