# Packs tiling PBR materials (colour with occlusion folded in; normal xy + roughness),
# sky panoramas and a tileable noise sheet.
import os, sys, json
import numpy as np
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
from fetch import TEX, HDRI, OUT, tex, hdri

# name: (saturation, gain, tint rgb, contrast)
GRADE = {
    'ash': (0.0, 0.42, (0.95, 0.98, 1.05), 0.8),
    'ashfloor': (0.0, 0.62, (0.95, 0.98, 1.05), 1.0),
    'siding': (0.1, 2.6, (1.0, 0.98, 0.94), 0.8),
    'cloth': (0.0, 1.0, (1, 1, 1), 1.0),
    'velvet': (0.0, 1.6, (1, 1, 1), 1.0),
    'carpet': (0.6, 1.9, (1.1, 1.0, 0.9), 1.0),
    'grass': (1.15, 1.0, (0.85, 1.08, 0.8), 1.1),
    'marble': (0.25, 1.25, (1.0, 1.0, 1.02), 1.0),
    'wood': (1.2, 0.7, (1.05, 0.9, 0.8), 1.2),
    'plaster': (0.6, 1.2, (1, 1, 1), 1.0),
    'steel': (0.4, 1.5, (0.95, 1.0, 1.08), 1.0),
    'corrugated': (0.3, 0.9, (1, 1, 1), 1.3),
    'lab': (0.3, 1.3, (0.95, 1.02, 1.05), 1.0),
    'cinder': (0.2, 0.8, (1, 1, 1), 1.0),
    'rock': (0.5, 0.9, (1, 1, 1), 1.0),
    'ceiling': (0.3, 1.4, (1, 1, 1), 1.0),
}
BIG = {'ash', 'ashfloor', 'boards', 'oldboards', 'brick', 'siding', 'grass', 'leaves', 'ruin', 'plaster', 'panel', 'snow'}

def load(p, n): return np.asarray(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
def save(a, p, q=80): Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(p, quality=q, method=5)

# Faint scans lose their relief in compression. Bring weak normal and roughness maps up to a
# strength that still reads under a moving light: name -> (normal spread, roughness spread).
RELIEF = {'ash': (0.035, 0.06), 'ashfloor': (0.03, 0.07), 'boards': (0.025, 0.05), 'oldboards': (0.035, 0.06), 'lino': (0.02, 0.05), 'lab': (0.012, 0.04),
          'marble': (0.015, 0.05), 'wood': (0.02, 0.06), 'plaster': (0.02, 0.04), 'cloth': (0.04, 0.05), 'tile': (0.03, 0.06), 'steel': (0.03, 0.1), 'paper': (0.025, 0.03), 'concrete': (0.04, 0.06)}

def relief(k, nm, rough, col):
    if k not in RELIEF: return nm[..., :2], rough
    from scipy.ndimage import gaussian_filter
    want_n, want_r = RELIEF[k]
    d = nm[..., :2] - 0.5; d = d - d.mean((0, 1))
    d = np.clip(d * min(4.0, max(1.0, want_n / max(d.std(), 1e-4))), -0.45, 0.45)
    # where the roughness map is nearly flat, let the grain of the surface and its cavities speak
    l = col @ np.array([0.3, 0.59, 0.11], np.float32)
    grain = gaussian_filter(l, 0.8, mode='wrap') - gaussian_filter(l, 24, mode='wrap')
    v = rough - rough.mean(); v = v / max(v.std(), 1e-4)
    mix = v * 0.6 - 0.8 * grain / max(grain.std(), 1e-4)
    mix = np.clip(mix / max(mix.std(), 1e-4), -3, 3)
    return d + 0.5, np.clip(rough.mean() + mix * max(want_r, rough.std()), 0.08, 1)

def surface(k):
    if k == 'tile': import tile; return save(tile.make()[1], f'{OUT}/m/tile_n.webp', 84)
    f = tex(TEX[k]); nm = load(f['n'], 512); arm = load(f['a'], 512)
    xy, r = relief(k, nm, arm[..., 1], load(f['d'], 512))
    if k == 'ash':  # normals from the same height field the parallax marches
        from relief import dressed
        h, pits = dressed(); s = 1.0
        gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s
        n = np.dstack([-gx, gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
        xy = n[..., :2] * 0.5 + 0.5; r = np.clip(r + pits * 0.15, 0, 1)
    save(np.dstack([xy, r]), f'{OUT}/m/{k}_n.webp', 82 if k in RELIEF else 72)

LIFT = {'ash': 8.0, 'ashfloor': 8.0}  # see TEXC in js/gfx/shaders.js

def one(k):
    if k == 'tile':
        import tile; save(tile.make()[0], f'{OUT}/m/tile.webp', 84); surface(k)
        return k, [round(float(v), 3) for v in tile.MEAN]
    f = tex(TEX[k]); n = 1024 if k in BIG else 512
    c = load(f['d'], n); nm = load(f['n'], n); arm = load(f['a'], n)
    c = c * (0.35 + 0.65 * arm[..., :1])
    s, g, t, con = GRADE.get(k, (1, 1, (1, 1, 1), 1))
    l = c @ np.array([0.3, 0.59, 0.11], np.float32)
    c = l[..., None] + (c - l[..., None]) * s
    m = c.mean((0, 1)); c = (m + (c - m) * con) * g * np.array(t, np.float32)
    surface(k)
    avg = [round(float(v), 3) for v in (np.clip(c, 0, 1) ** 2.2).mean((0, 1))]
    if k in LIFT:  # too dark to survive compression: stored brighter, and dimmed again by the shader
        lin = np.clip(c, 0, 1) ** 2.2; mean = lin.mean((0, 1))
        if k == 'ash':
            from relief import dressed
            h, pits = dressed(); up = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, n), Image.BICUBIC))
            lin = mean + (lin - mean) * np.where(lin < mean, 0.5, 1.0)  # the scan's dark pits would read as pepper
            lin = lin * (1 - 0.12 * np.clip(up(pits), 0, 1) + 1.2 * (up(h) - 0.78).clip(-0.1, 0.1))[..., None]
        save((lin / lin.mean((0, 1)) * mean * LIFT[k]) ** (1 / 2.2), f'{OUT}/m/{k}.webp', 84)
    else: save(c, f'{OUT}/m/{k}.webp', 78)
    return k, avg

def read_hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, h, _, w = b[i:j].split(); h, w = int(h), int(w); i = j + 1
    out = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        i += 4; row = bytearray()
        while len(row) < w * 4:
            c = b[i]; i += 1
            if c > 128: row += bytes([b[i]]) * (c - 128); i += 1
            else: row += b[i:i + c]; i += c
        out[y] = np.frombuffer(bytes(row), np.uint8).reshape(4, w).T
    e = out[..., 3].astype(np.float32)
    return out[..., :3].astype(np.float32) * np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)[..., None]

def sky(k):
    a = read_hdr(hdri(HDRI[k])); h, w, _ = a.shape
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    top = lum[:h // 2]
    from scipy.ndimage import uniform_filter
    sm = uniform_filter(np.minimum(top, np.percentile(top, 99.99)), 25)
    y, x = np.unravel_index(np.argmax(sm), top.shape)
    med = np.percentile(top, 60) if k == 'room' else np.median(top)
    a = a / med * 0.5
    a = np.minimum(a, 40)
    # rotate so the brightest point sits at u = 0.5
    a = np.roll(a, w // 2 - x, axis=1)
    el = (0.5 - (y + 0.5) / h) * np.pi
    sun = a[max(0, y - 6):y + 7, w // 2 - 6:w // 2 + 7].reshape(-1, 3).mean(0)
    zen = a[:h // 6].reshape(-1, 3).mean(0); hor = a[h // 2 - h // 20:h // 2].reshape(-1, 3).mean(0)
    gnd = a[h // 2 + h // 10:].reshape(-1, 3).mean(0)
    # encode: v = sqrt(c / 8)
    enc = np.sqrt(np.clip(a / 8, 0, 1))
    img = enc[:h // 2 + h // 16] if k != 'room' else enc
    im = Image.fromarray((img * 255 + 0.5).astype(np.uint8))
    im = im.resize((512, 256) if k == 'room' else (1536, 432), Image.LANCZOS)
    im.save(f'{OUT}/m/sky_{k}.webp', quality=80, method=5)
    r = lambda v: [round(float(q), 3) for q in np.minimum(v, 50)]
    return k, {'el': round(float(el), 3), 'sun': r(sun), 'zen': r(zen), 'hor': r(hor), 'gnd': r(gnd)}

def noise():
    rng = np.random.default_rng(7); n = 256
    def fbm(base, oct=5):
        acc = np.zeros((n, n)); amp = 1; tot = 0
        fy = np.fft.fftfreq(n)[:, None] * n; fx = np.fft.fftfreq(n)[None] * n; f = np.hypot(fx, fy)
        for o in range(oct):
            c = base * 2 ** o
            spec = np.fft.fft2(rng.standard_normal((n, n))) * np.exp(-((f - c) / (c * 0.6)) ** 2)
            v = np.real(np.fft.ifft2(spec)); acc += v / v.std() * amp; tot += amp; amp *= 0.55
        acc /= acc.std(); return np.clip(acc * 0.2 + 0.5, 0, 1)
    # cellular
    pts = rng.random((40, 2)) * n; yy, xx = np.mgrid[0:n, 0:n]
    d = np.full((n, n), 1e9)
    for px, py in pts:
        dx = np.abs(xx - px); dx = np.minimum(dx, n - dx); dy = np.abs(yy - py); dy = np.minimum(dy, n - dy)
        d = np.minimum(d, np.hypot(dx, dy))
    save(np.dstack([fbm(3), fbm(8), np.clip(d / 40, 0, 1)]), f'{OUT}/m/noise.webp', 88)

def irradiance(k):
    """Diffuse light arriving from each direction, as nine spherical-harmonic terms in the sky's own frame,
    divided by the mean of each channel so that it shapes ambient light without changing its strength or tint."""
    im = np.asarray(Image.open(f'{OUT}/m/sky_{k}.webp').convert('RGB'), np.float32) / 255
    e = im * im * 8; h, w, _ = e.shape
    full = h if k == 'room' else int(round(h / 0.5625))
    if k != 'room':  # below the horizon the ground answers
        g = np.broadcast_to(e[-8:].mean((0, 1)) * 0.35, (full - h, w, 3)); e = np.concatenate([e, g])
    e = np.minimum(e, 6.0 if k == 'room' else 4.0)
    v = (np.arange(full) + 0.5) / full * np.pi; u = ((np.arange(w) + 0.5) / w - 0.5) * 2 * np.pi
    V, U = np.meshgrid(v, u, indexing='ij')
    # envAt: u = atan(x, -z), v = acos(y)
    x, y, z = np.sin(V) * np.sin(U), np.cos(V), -np.sin(V) * np.cos(U)
    wgt = np.sin(V); wgt = wgt / wgt.sum() * 4 * np.pi
    B = [0.282095 + 0 * x, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)]
    A = [1.0, 2 / 3, 2 / 3, 2 / 3, 0.25, 0.25, 0.25, 0.25, 0.25]  # cosine lobe over pi
    sh = np.array([(e * (b * wgt)[..., None]).sum((0, 1)) * a for b, a in zip(B, A)])
    # fold the basis constants in, so the shader only multiplies by x, y, z terms
    K = np.array([0.282095, 0.488603, 0.488603, 0.488603, 1.092548, 1.092548, 0.315392, 1.092548, 0.546274])
    sh = sh * K[:, None]
    sh = sh / sh[0]
    if k == 'room': sh[1] *= 0.25; sh[4] *= 0.5; sh[5] *= 0.5  # indoors, keep mostly the lie of the windows
    return [[round(float(c), 4) for c in r] for r in sh]


def write_irr():
    js = os.path.join(OUT, '../js/gfx/matinfo.js'); src = open(js).read().split('export const IRR')[0]
    open(js, 'w').write(src + 'export const IRR = ' + json.dumps({k: irradiance(k) for k in HDRI}) + ';\n')


if __name__ == '__main__':
    if sys.argv[1:] == ['irr']: write_irr(); sys.exit()
    if sys.argv[1:2] == ['one']: print([one(k) for k in sys.argv[2:]]); sys.exit()
    os.makedirs(f'{OUT}/m', exist_ok=True)
    if sys.argv[1:2] == ['surface']:  # only the normal and roughness maps
        with ProcessPoolExecutor(4) as ex: list(ex.map(surface, sys.argv[2:] or TEX))
        sys.exit()
    with ProcessPoolExecutor(4) as ex:
        avg = dict(ex.map(one, TEX)); skies = dict(ex.map(sky, HDRI))
    noise()
    js = os.path.join(OUT, '../js/gfx/matinfo.js')
    open(js, 'w').write('// Generated by tests/house-of-leaves/art/tex.py\nexport const AVG = ' + json.dumps(avg) + ';\nexport const SKIES = ' + json.dumps(skies) + ';\n')
    write_irr()
    print(skies)
