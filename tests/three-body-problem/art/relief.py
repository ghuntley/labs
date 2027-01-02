"""Height and cavity maps for parallax occlusion mapping, from Poly Haven's displacement and occlusion scans.
<name>_h.webp: R height (1 = the surface plane), G ambient occlusion, B metalness mask.
Also bakes wear.webp, the shared layer of surface imperfections, and writes the mean colour of each surface."""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from PIL import Image
from textures import HERO, MATS, SRC, OUT, get, img, nrm, fbm, cells, save

# surfaces whose relief reads from across a room keep more texels
FINE = {'brick', 'block', 'corrugated', 'panel', 'paving', 'tile', 'planks', 'roof', 'bark', 'gravel', 'rock', 'basalt', 'wood', 'plate', 'precast'}
KEEP = {'brick', 'block', 'corrugated', 'panel', 'paving', 'tile', 'floortile', 'planks', 'siding', 'roof', 'rock', 'basalt', 'cliff', 'plate', 'thatch', 'bark', 'wood', 'parquet'}
# scans whose displacement is blank or mostly broad drift: rebuild the height from the normal map
FROM_NORMAL = {'siding', 'ceiling', 'marble', 'terrazzo', 'oldplaster', 'steel', 'epoxy', 'lino', 'asphalt', 'sand', 'hangar', 'floor', 'concrete', 'precast', 'plaster', 'wallpaper'}


def gray(path, size):
    im = Image.open(path)
    a = np.asarray(im).astype(np.float32)
    if a.ndim == 3: a = a[..., 0]
    return cv2.resize(a / (65535 if a.max() > 255 else 255), (size, size), interpolation=cv2.INTER_AREA)


def blur(x, s):
    p = int(s * 3) + 1; return cv2.GaussianBlur(np.pad(x, p, mode='wrap'), (0, 0), s)[p:-p, p:-p]


def integrate(n):
    """Frankot-Chellappa: the tileable height field that best explains a normal map."""
    S = n.shape[0]; nx, ny = n[..., 0] * 2 - 1, n[..., 1] * 2 - 1; nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, .05, 1))
    gx, gy = -nx / nz, ny / nz
    f = np.fft.fftfreq(S) * 2 * np.pi; fx, fy = np.meshgrid(f, f); d = fx ** 2 + fy ** 2; d[0, 0] = 1
    d = d + (2 * np.pi * 3 / S) ** 2
    H = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / d; H[0, 0] = 0
    return np.fft.ifft2(H).real.astype(np.float32)


def shape(h, flat=0.0, top=95):
    """Normalise so that the high ground lies on the surface plane."""
    S = h.shape[0]
    if flat: h = h - blur(h, S / 12) * flat
    lo, hi = np.percentile(h, [1, top])
    return blur(np.clip((h - lo) / max(hi - lo, 1e-5), 0, 1).astype(np.float32), 0.7 * S / 256)


def cavity(h, ao=None):
    """Occlusion relative to open ground, so that no surface is dimmed as a whole."""
    S = h.shape[0]
    c = np.clip(1 - np.maximum(blur(h, S / 40) - h, 0) * 1.6 - (1 - h) * .25, 0, 1)
    if ao is None: return c
    ao = np.clip(ao / max(np.percentile(ao, 90), .05), 0, 1)
    return np.clip(ao * .6 + c * .4, 0, 1)


def one(name):
    pid = MATS[name][0]; S = 512 if name in FINE or name in HERO else 256
    files = json.loads(get(f'https://api.polyhaven.com/files/{pid}', f'{SRC}/{pid}.json'))
    def fetch(k):
        if k not in files: return None
        f = files[k]['1k']; f = f.get('jpg') or f.get('png'); p = f'{SRC}/{pid}_{k}' + os.path.splitext(f['url'])[1]
        get(f['url'], p); return p
    if name in FROM_NORMAL: h = shape(integrate(img(fetch('nor_gl'), S)), 0.5, 92)
    else:
        laid = name in ('brick', 'block', 'paving', 'tile', 'floortile', 'planks', 'wood', 'roof')
        h = gray(fetch('Displacement'), S)
        if laid: h = h - blur(h, S / 8) * .8  # courses lie level; only the joints sink
        h = shape(h, 0 if name in KEEP else 1.0, 80 if laid else 95)
    a = fetch('AO')
    ao = cavity(h, gray(a, S) if a else None)
    m = fetch('Metal') if name in ('corrugated', 'rust', 'plate', 'steel') else None
    me = np.clip(gray(m, S) * 1.6, 0, 1) if m else np.ones_like(h)
    save(np.dstack([h, ao, me]), name + '_h', 72)
    return name


def carved():
    # the same recesses textures.py cuts
    N = 1024; y, x = np.mgrid[0:N, 0:N].astype(np.float32)
    d = np.maximum(np.abs((x % 32) - 16) - 7, np.abs((y % 64) - 32) - 20)
    wear = fbm(N, 31, 2.4, 2)
    h = np.clip(d / 3, 0, 1); h = 1 - (1 - h) * np.clip(.75 + wear * .5, .1, 1)
    h = cv2.resize(h.astype(np.float32), (512, 512), interpolation=cv2.INTER_AREA)
    save(np.dstack([h, .45 + .55 * h, np.ones_like(h)]), 'carved_h', 80)


def hexcarpet():
    N = 512; y, x = (np.mgrid[0:N, 0:N] + .5) / N; best = np.full((N, N), 9.); second = best.copy()
    for j in range(8):
        for i in range(8):
            dx = np.abs(x - (i + .5 * (j % 2)) / 8); dx = np.minimum(dx, 1 - dx); dy = np.abs(y - j / 8); dy = np.minimum(dy, 1 - dy)
            d = np.hypot(dx, dy); closer = d < best; second = np.where(closer, best, np.minimum(second, d)); best = np.minimum(best, d)
    h = np.clip(np.clip((second - best) * 60, 0, 1) * .85 + .1 + fbm(N, 8, .8, 40) * .05, 0, 1).astype(np.float32)
    h = cv2.resize(h, (256, 256), interpolation=cv2.INTER_AREA)
    save(np.dstack([h, .6 + .4 * h, np.ones_like(h)]), 'hex_h', 70)


def wear():
    """R smudges and handling marks, G scratches and scuffs, B grime, drips and speckle."""
    S = 512; rng = np.random.default_rng(77)
    smudge = fbm(S, 71, 2.6, 3) * .7 + fbm(S, 72, 1.6, 12) * .35
    smudge = np.clip(.5 + smudge * .22, 0, 1)
    # scratches: short arcs in loose families, drawn wrapped
    K = 2; sc = np.zeros((S * K, S * K), np.float32)
    for _ in range(46):
        cx, cy = rng.random(2) * S * K; ang = rng.random() * np.pi; n = rng.integers(1, 7)
        for _ in range(n):
            a = ang + rng.normal(0, .12); L = rng.uniform(20, 160); bend = rng.normal(0, .004)
            p = np.array([cx, cy]) + rng.normal(0, 14, 2); v = rng.uniform(.3, 1)
            pts = []
            for t in range(0, int(L), 4):
                pts.append(p.copy()); a += bend * 4; p += np.array([np.cos(a), np.sin(a)]) * 4
            pts = np.array(pts)
            for ox in (-S * K, 0, S * K):
                for oy in (-S * K, 0, S * K):
                    cv2.polylines(sc, [np.round(pts + [ox, oy]).astype(np.int32)], False, float(v), int(rng.integers(1, 3)), cv2.LINE_AA)
    sc = cv2.resize(sc, (S, S), interpolation=cv2.INTER_AREA)
    sc = np.clip(sc * 1.6, 0, 1)
    # grime: blotches with ragged edges, streaked along v, plus speckle
    f = np.fft.fftfreq(S) * S; fx, fy = np.meshgrid(f, f)
    amp = 1 / (1 + (fx / 10) ** 2 + (fy / 1.5) ** 2) ** 1.1; amp[0, 0] = 0
    st = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real; st /= st.std()
    g = fbm(S, 73, 2.2, 3) * .6 + st * .55 + fbm(S, 74, 1.6, 16) * .15
    c, _ = cells(S, 400, 75)
    g = np.clip(.5 + g * .2 + (c < .12) * .03, 0, 1)
    save(np.dstack([smudge, sc, g]), 'wear', 80)


def means():
    """Mean linear colour of every surface, for light bouncing off it."""
    out = {}
    for n in list(MATS) + ['carved', 'hex']:
        a = img(f'{OUT}/{n}.webp', 64); a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
        out[n] = [round(float(v), 3) for v in a.mean((0, 1))]
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/three-body-problem/js/gfx/albedo.js'), 'w').write(
        '// Generated by tests/three-body-problem/art/relief.py: mean linear colour of each surface.\nexport const ALBEDO = ' + json.dumps(out, separators=(',', ':')) + ';\n')


if __name__ == '__main__':
    with ThreadPoolExecutor(8) as ex: list(ex.map(one, sys.argv[1:] or list(MATS)))
    if len(sys.argv) == 1: carved(); hexcarpet(); wear()
    means()
