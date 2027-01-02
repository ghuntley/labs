"""Pack scanned textures and skies for the browser.
usage: python3 textures.py WORKDIR OUTDIR [tex height sky room]
Each material becomes <k>.webp (albedo), <k>_n.webp (normal xy, roughness) and
<k>_h.webp (height, ambient occlusion, worn rims) for parallax occlusion mapping.
Each sky becomes sky_<k>.webp (upper 5/8 of the panorama, gamma-2.6 encoded) and
sky_<k>_e.png (small RGBM light probe). Sun direction and colour go to skies.json.
Each interior becomes room_<k>.png, a light probe graded to the levels in GRADE."""
import json, os, sys, math
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
from fetch import TEX, SKY, ROOM

W, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

SIZE = {'sand': 1024, 'grass': 1024, 'rock': 1024, 'ashlar': 1024, 'castle': 1024, 'cobble': 1024, 'flag': 1024, 'marble': 768, 'cliff': 768, 'snow': 768,
        'cedar': 768, 'planks': 768, 'dirt': 768, 'asphalt': 768, 'concrete': 768}
# surfaces seen up close keep sharper normals
NEAR = ('ashlar', 'castle', 'cobble', 'flag', 'cedar')

def textures():
    for k in TEX:
        s = SIZE.get(k, 512)
        d = Image.open(f'{W}/tex/{k}_d.jpg').convert('RGB').resize((s, s), Image.LANCZOS)
        if k != 'linen': d.save(f'{OUT}/{k}.webp', quality=74, method=6)  # linen is only a weave normal
        ns = s if k in NEAR else min(s, 512)
        n = np.asarray(Image.open(f'{W}/tex/{k}_n.jpg').convert('RGB').resize((ns, ns), Image.LANCZOS)).copy()
        a = np.asarray(Image.open(f'{W}/tex/{k}_a.jpg').convert('RGB').resize((ns, ns), Image.LANCZOS))
        n[..., 2] = a[..., 1]
        Image.fromarray(n).save(f'{OUT}/{k}_n.webp', quality=72, method=6)

def from_normals(n, cut=3):
    """Integrate a tileable OpenGL normal map into heights."""
    n = n * 2 - 1; z = np.maximum(n[..., 2], .2)
    gx, gy = -n[..., 0] / z, n[..., 1] / z
    s = n.shape[0]; f = np.fft.fftfreq(s) * 2 * np.pi; fx, fy = np.meshgrid(f, f)
    d = fx ** 2 + fy ** 2; d[0, 0] = 1
    return np.real(np.fft.ifft2((-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / (d + (2 * np.pi * cut / s) ** 2)))

blur = lambda a, s: ndimage.gaussian_filter(a, s, mode='wrap')
zsc = lambda a: (a - a.mean()) / (a.std() + 1e-6)
def span(a, lo=1, hi=98):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(h - l, 1e-4), 0, 1)

# medieval_blocks_03 ships a flat displacement map: its courses and joints, measured on a 1024 tile
COURSES = {'castle': [(206, [44, 287, 678, 866]), (411, [17, 386, 586]), (623, [318, 767, 970]), (829, [4, 190, 530, 655]), (1019, [141, 481, 795])]}

def courses(spec, s, n, d, gap=3, lip=18, chipk=2.5, step=.06):
    """Height of coursed masonry: flat-faced blocks between sunken joints."""
    k = s / 1024; dist = np.zeros((s, s), np.float32); lvl = np.zeros((s, s), np.float32); r = np.random.default_rng(5)
    for (y0, cols), (y1, _) in zip(spec, spec[1:] + [(spec[0][0] + 1024, 0)]):
        ys = np.arange(int(y0 * k), int(y1 * k)); dy = np.minimum(ys - ys[0], ys[-1] - ys) + .5
        for x0, x1 in zip(cols, cols[1:] + [cols[0] + 1024]):
            xs = np.arange(int(x0 * k), int(x1 * k)); dx = np.minimum(xs - xs[0], xs[-1] - xs) + .5
            ix = np.ix_(ys % s, xs % s); dist[ix] = np.minimum(dy[:, None], dx[None, :]) / k; lvl[ix] = r.uniform(-1, 1)
    fine = zsc(from_normals(n, 10)); grain = zsc(blur(d.mean(2), 1.5 * k) - blur(d.mean(2), 30 * k))
    chip = zsc(blur(grain, 6 * k))
    e = np.clip((dist - gap + chipk * chip + 1.0 * fine) / lip, 0, 1)
    return (1 - (1 - e) ** 2) * (.88 + step * lvl) + .035 * fine * e + .02 * grain

def find_courses(ao):
    """Courses and joints of coursed masonry, read from its occlusion map."""
    from scipy.signal import find_peaks
    s = 1024
    ao = np.asarray(Image.fromarray(ao.astype(np.float32)).resize((s, s), Image.BILINEAR))
    j = blur(ao, 12) - ao
    def peaks(sig, dist, prom):
        sig = ndimage.gaussian_filter1d(sig, 3, mode='wrap')
        return [int(i - s) for i in find_peaks(np.tile(sig, 3), distance=dist, prominence=prom)[0] if s <= i < 2 * s]
    row = j.mean(1); rows = peaks(row, 150, row.std() * .8)
    line = blur(j, (10, 2)) > .02
    # a true joint runs the whole height of its course
    return [(y0, peaks(line[np.arange(y0 + 25, y1 - 25) % s].mean(0), 100, .6)) for y0, y1 in zip(rows, rows[1:] + [rows[0] + s])]

# how each scan's relief is shaped: kind, and the width of one stone as a share of the tile
SHAPE = {'ashlar': ('block', .1), 'cobble': ('block', .06), 'flag': ('block', .12), 'marble': ('joint', .012), 'cedar': ('slab', .05),
         'court': ('slab', .04), 'planks': ('slab', .025), 'wood': ('fine', .05), 'concrete': ('fine', .08), 'asphalt': ('fine', .08), 'sand': ('fine', .12)}
HERO = ('ashlar', 'castle', 'cobble', 'flag', 'cedar', 'planks', 'rock', 'sand', 'dirt', 'grass')

def heights():
    for k in TEX:
        if k == 'linen': continue
        s = 512 if k in HERO else 256
        load = lambda c: np.asarray(Image.open(f'{W}/tex/{k}_{c}.jpg').convert('RGB').resize((s, s), Image.LANCZOS)).astype(np.float32) / 255
        raw, ao, n = load('h')[..., 0], load('a')[..., 0], load('n'); h = raw
        kind, w = SHAPE.get(k, ('rough', .2)); w *= s
        if k == 'ashlar':  # dressed blocks: flat faces, cut joints, and a little of the scan's own unevenness
            spec = find_courses(ao); print('ashlar', spec)
            h = span(.8 * span(courses(spec, s, n, load('d'), .5, 9, 1.2, .1), .5, 99.5) + .2 * span(raw - blur(raw, s / 5)), .5, 99.5)
        elif k in COURSES: h = span(courses(COURSES[k], s, n, load('d')), .5, 99.5)
        elif h.std() < .01: h = span(from_normals(n, 4))
        elif kind == 'joint':  # tilted slabs: keep only the seams between them
            rel = h - blur(h, w); h = np.clip(1 + (rel + .004) / -np.percentile(rel, .5), 0, 1)
        elif kind in ('block', 'slab'):
            # level the faces of the stones: only the joints and chips sink in
            top = blur(ndimage.maximum_filter(h, int(w) | 1, mode='wrap'), w * .35)
            rel = h - top
            if kind == 'block':
                depth = -np.percentile(rel, 3)
                h = np.clip(1.12 + rel / depth, 0, 1) ** .9
                h = .9 * h + .1 * span(raw)
                h = span(h, .5, 99)
            else:
                depth = -np.percentile(rel, 1.5)
                h = np.clip(1.1 + rel / depth, 0, 1)
        elif kind == 'fine': h = span(h - blur(h, w), 1, 99)
        else: h = span(h - .5 * blur(h, s / 8), 1, 99)
        h = blur(h, s / (300 if k in ('sand', 'grass', 'dirt') else 600))
        laid = kind in ('block', 'slab', 'joint') or k in COURSES
        dressed = k == 'ashlar'  # finely cut stone keeps its joints light
        cav = np.clip(1 + (h - blur(h, s / 48)) * (.8 if dressed else 1.8 if laid else .9), .7 if dressed or not laid else .35, 1)
        cav = np.minimum(cav, .55 + .45 * np.clip(h * 1.6, 0, 1)) if laid and not dressed else cav
        # the scan's colour already holds its shading, so keep only the deeper creases of its occlusion
        ao = np.clip(ao / max(np.percentile(ao, 90), .05), 0, 1) ** (.8 if laid and not dressed else .4 if dressed else .5)
        # worn rims: where the surface falls away
        rim = np.clip((h - blur(h, s / 90)) * 5, 0, 1)
        if laid: rim = rim * np.clip((.85 - ndimage.minimum_filter(h, int(s / 40) | 1, mode='wrap')) * 2.5, 0, 1)  # only beside real joints
        if dressed: rim = rim * .5
        o = np.dstack([h, np.minimum(ao, cav), blur(rim, .7)])
        Image.fromarray((o * 255 + .5).astype(np.uint8)).save(f'{OUT}/{k}_h.webp', quality=82, method=6)

def read_hdr(p):
    b = open(p, 'rb').read()
    i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, h, _, w = b[i:j].split(); h, w = int(h), int(w)
    o = j + 1; img = np.zeros((h, w, 4), np.uint8); mv = memoryview(b)
    for y in range(h):
        o += 4; row = bytearray()
        while len(row) < w * 4:
            c = b[o]; o += 1
            if c > 128: row += bytes([b[o]]) * (c - 128); o += 1
            else: row += mv[o:o + c]; o += c
        img[y] = np.frombuffer(bytes(row), np.uint8).reshape(4, w).T
    e = img[..., 3].astype(np.float32)
    return img[..., :3].astype(np.float32) * np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)[..., None]

# target mean luminance of the sky dome (without the sun)
LEVEL = {'day': 0.55, 'golden': 0.42, 'dusk': 0.36, 'night': 0.06, 'overcast': 0.6, 'snow': 0.75, 'warm': 0.5}

def skies():
    meta = {}
    for k in SKY:
        img = read_hdr(f'{W}/sky/{k}.hdr'); h, w, _ = img.shape
        lum = img @ np.array([.2126, .7152, .0722], np.float32)
        top = lum[:h // 2]
        med = np.median(top)
        cap = med * (6 if k in ('overcast',) else 12)
        sm = ndimage.gaussian_filter(np.minimum(top, cap * 50), 3)
        sy, sx = np.unravel_index(np.argmax(sm), sm.shape)
        yy, xx = np.mgrid[0:h, 0:w]
        dx = np.minimum(abs(xx - sx), w - abs(xx - sx)); dist = np.hypot(dx, yy - sy)
        near = dist < 60
        excess = np.clip(lum - cap, 0, None)
        sun = (img * (excess / np.maximum(lum, 1e-6))[..., None])[near].sum(0)
        scale = LEVEL[k] / med
        # clamp the disc so the directional light carries the sun
        # soft knee keeps the hue of bright clouds
        knee = cap * 0.6
        soft = np.where(lum > knee, knee + (lum - knee) / (1 + (lum - knee) / (cap * 1.2)), lum)
        cl = img * (soft / np.maximum(lum, 1e-6))[..., None] * scale
        if k == 'night':
            cl = ndimage.gaussian_filter(cl, (0.7, 0.7, 0)) * np.array([.7, .85, 1.25], np.float32)
        mx = LEVEL[k] * 16
        crop = cl[:h * 5 // 8]
        enc = np.power(np.clip(crop / mx, 0, 1), 1 / 2.6)
        Image.fromarray((enc * 255 + .5).astype(np.uint8)).save(f'{OUT}/sky_{k}.webp', quality=88, method=6)
        # light probe
        small = cl.reshape(128, h // 128, 256, w // 256, 3).mean((1, 3))
        small = ndimage.gaussian_filter(small, (1, 1, 0), mode='wrap')
        rng = LEVEL[k] * 16
        v = np.clip(small / rng, 0, 1); m = np.ceil(v.max(2) * 255) / 255; m = np.maximum(m, 1 / 255)
        rgbm = np.dstack([v / m[..., None], m])
        Image.fromarray((rgbm * 255 + .5).astype(np.uint8), 'RGBA').save(f'{OUT}/sky_{k}_e.png', optimize=True)
        hor = cl[h // 2 - 40:h // 2 - 8].reshape(-1, 3).mean(0)
        zen = cl[:h // 6].reshape(-1, 3).mean(0)
        sc = sun / max(sun.max(), 1e-6)
        meta[k] = dict(u=round(float(sx) / w, 4), el=round(float(90 - sy / h * 180), 1), max=mx, rng=rng,
                       sun=[round(float(c), 3) for c in sc], hor=[round(float(c), 3) for c in hor], zen=[round(float(c), 3) for c in zen])
        print(k, meta[k], float(sun.max() / (med * h * w)))
    json.dump(meta, open(f'{W}/skies.json', 'w'))

# How each interior probe is graded. The game's exposures were set against
# these levels: light arriving from above, from the sides and from below.
# keep: share of the photograph's own hue. spread: contrast around the median.
# peak: brightest highlight, in multiples of the mean. canopy: extra light spread over the ceiling.
GRADE = {
    'temple': dict(up=(.64, .44, .25), side=(.44, .29, .155), down=(.17, .11, .055), keep=.3, spread=.75, peak=7),
    'warmroom': dict(up=(.29, .205, .135), side=(.26, .178, .106), down=(.08, .05, .025), keep=.25, spread=.8, peak=8),
    'cold': dict(up=(.06, .07, .1), side=(.056, .061, .088), down=(.035, .04, .06), keep=.2, spread=.6, peak=6),
    'studio': dict(up=(1.28, 1.29, 1.31), side=(.39, .395, .415), down=(.07, .072, .08), keep=.4, spread=.9, peak=10, canopy=5),
    'space': dict(up=(.05, .055, .09), side=(.05, .053, .09), down=(.045, .05, .085), keep=.2, spread=.9, peak=6),
}
ROOM_MAX = 16.0  # full scale of room_<k>.png, stored as (v/16)^(1/3)

def rooms():
    L = np.array([.2126, .7152, .0722], np.float32)
    for k in ROOM:
        G = GRADE[k]
        img = read_hdr(f'{W}/sky/{k}.hdr'); h, w, _ = img.shape
        if k == 'space':  # mirror the sky over the ground
            top = img[np.linspace(0, h * 7 // 16, h // 2).astype(int)]; img = np.vstack([top, top[::-1]])
        lum = img @ L; cap = np.median(lum) * 300
        img = img * (np.minimum(lum, cap) / np.maximum(lum, 1e-9))[..., None]
        H, Wd = 128, 256
        small = img.reshape(H, h // H, Wd, w // Wd, 3).mean((1, 3))
        small = ndimage.gaussian_filter(small, (.8, .8, 0), mode=('nearest', 'wrap', 'nearest'))
        el = (.5 - (np.arange(H) + .5) / H) * np.pi; az = ((np.arange(Wd) + .5) / Wd - .5) * 2 * np.pi
        y = np.sin(el)[:, None] * np.ones((1, Wd)); wt = np.cos(el)[:, None] * np.ones((1, Wd))
        x = np.cos(el)[:, None] * np.cos(az)[None]; z = np.cos(el)[:, None] * np.sin(az)[None]
        mean = lambda a: (a * wt).sum() / wt.sum()
        def irr(a):  # irradiance / pi for up, the mean of four sides, and down
            f = lambda c: (a * (np.maximum(c, 0) * wt)).sum() / wt.sum() * 4
            return np.array([f(y), (f(x) + f(-x) + f(z) + f(-z)) / 4, f(-y)])
        l = np.maximum(small @ L, 1e-6); med = np.median(l)
        hue = small / l[..., None]
        g = (l / med) ** G['spread']
        # soft knee on highlights
        for _ in range(3):
            g = g / mean(g); kn = G['peak'] * .5
            g = np.where(g > kn, kn + (G['peak'] - kn) * (1 - np.exp(-(g - kn) / (G['peak'] - kn))), g)
        if 'canopy' in G: g = g + G['canopy'] * np.clip((y - .55) / .3, 0, 1) * (.6 + .8 * np.clip(g, 0, 2) / 2)
        # tilt the light between ceiling, walls and floor
        T = np.array([G['up'], G['side'], G['down']], np.float32); tl = T @ L
        basis = np.stack([np.clip(y, 0, 1) ** 1.5, 1 - np.abs(y) ** 1.5, np.clip(-y, 0, 1) ** 1.5])
        gain = np.ones(3)
        for _ in range(80):
            cur = irr(g * np.tensordot(gain, basis, 1)); gain = np.clip(gain * (tl / cur) ** .8, gain.mean() / 30, gain.mean() * 30)
        g = g * np.tensordot(gain, basis, 1)
        hue = hue / np.array([mean(hue[..., c] * g) for c in range(3)]) * mean(g)
        hue = 1 + (np.clip(hue, .3, 3) - 1) * G['keep']
        tint = np.tensordot(gain, basis, 1)
        col = sum(basis[i][..., None] * gain[i] * (T[i] / tl[i]) for i in range(3)) / tint[..., None]
        out = g[..., None] * hue * col
        out *= np.array([(tl * (T[:, c] / tl)).sum() / max(irr(out[..., c]).sum(), 1e-9) for c in range(3)])
        print(k, 'target', tl.round(3), 'got', irr(out @ L).round(3), 'median', round(float(np.median(out @ L)), 3), 'max', round(float(out.max()), 2))
        enc = np.clip(out / ROOM_MAX, 0, 1) ** (1 / 3)
        Image.fromarray((enc * 255 + .5).astype(np.uint8), 'RGB').save(f'{OUT}/room_{k}.png', optimize=True)

only = sys.argv[3:] or ['tex', 'height', 'sky', 'room']
if 'room' in only: rooms()
if 'tex' in only: textures()
if 'height' in only: heights()
if 'sky' in only: skies()
