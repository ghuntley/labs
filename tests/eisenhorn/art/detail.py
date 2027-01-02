"""Surface detail for costumes, creatures and set pieces, stacked in one strip that the
engine loads as a texture array. Each layer: normal x, normal y, shade (0.5 = neutral).
Layers: 0 wool, 1 leather, 2 worn metal, 3 fur, 4 folds, 5 grime,
6 dressed stone, 7 broken rock, 8 timber, 9 bark, 10 hull plating, 11 ice.
Layers 12 and 13 hold the height of layers 6-8 and 9-11 for parallax mapping."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from sources import tex, DETAIL
from pack import OUT
from relief import field, from_normals, level

N = 512
rng = np.random.default_rng(11)


def load(p, s=N): return np.asarray(Image.open(p).convert('RGB').resize((s, s), Image.LANCZOS)).astype(np.float32) / 255


def norm(a, k=1.0): return np.clip((a - a.mean()) / (a.std() + 1e-6) * 0.18 * k, -0.5, 0.5)


def highpass(a, r=40): return a - ndimage.gaussian_filter(a, r, mode='wrap')


def fbm(base, octaves=5, gain=0.5, stretch=(1, 1)):
    o = np.zeros((N, N), np.float32); amp = 1.0
    for i in range(octaves):
        fy, fx = max(1, int(base * 2 ** i * stretch[0])), max(1, int(base * 2 ** i * stretch[1]))
        g = rng.random((fy, fx)).astype(np.float32)
        o += ndimage.zoom(np.pad(g, 2, mode='wrap'), (N / fy, N / fx), order=3, mode='grid-wrap')[int(2 * N / fy):int(2 * N / fy) + N, int(2 * N / fx):int(2 * N / fx) + N] * amp
        amp *= gain
    return (o - o.min()) / (o.max() - o.min())


def slopes(h, k):
    """Tangent-space normal (OpenGL convention) from a tileable height field."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n[..., :2]


def scan(a, kn=1.0, ks=1.0, s=N, hp=40):
    d = load(tex(a, 'd'), s).mean(2); arm = load(tex(a, 'arm'), s); n = load(tex(a, 'n'), s)[..., :2] * 2 - 1
    d = d * (0.4 + 0.6 * arm[..., 0])
    if s != N: r = N // s; d = np.tile(d, (r, r)); n = np.tile(n, (r, r, 1))
    n = n / (n.std() + 1e-6) * 0.16 * kn
    return np.dstack([n * 0.5 + 0.5, 0.5 + norm(highpass(d, hp), ks)])


def warp(a, amt, f=3):
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    return ndimage.map_coordinates(a, [yy + (fbm(f, 3) - .5) * amt, xx + (fbm(f, 3) - .5) * amt], order=1, mode='grid-wrap')


def strokes(count, length, width, angle=None, spread=3.2):
    im = Image.new('L', (N * 3, N * 3)); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = rng.uniform(N, 2 * N, 2); a = rng.uniform(0, 6.3) if angle is None else angle + rng.normal(0, spread)
        L = rng.uniform(*length); v = int(rng.uniform(90, 255)); w = int(rng.integers(1, width + 1))
        pts = [(x, y)]
        for _ in range(5):
            a += rng.normal(0, 0.08); x += np.cos(a) * L / 5; y += np.sin(a) * L / 5; pts.append((x, y))
        d.line(pts, fill=v, width=w)
    t = np.asarray(im).astype(np.float32).reshape(3, N, 3, N).max((0, 2)) / 255
    return ndimage.gaussian_filter(t, 0.7, mode='wrap')


def metal():
    hammer = fbm(6, 4); fine = fbm(48, 3)
    scr = np.maximum(strokes(70, (15, 90), 1), strokes(14, (60, 160), 2) * 0.8)
    grime = warp(fbm(4, 5), 60)
    h = hammer * 0.5 + fine * 0.1 - scr * 0.3
    shade = norm(grime, 0.8) * 0.8 + scr * 0.35 + norm(fine, 0.25)
    return np.dstack([slopes(h, 4) * 0.5 + 0.5, 0.5 + np.clip(shade, -.5, .5)])


def folds():
    # long soft creases running down the cloth, with a few sharper valleys
    a = warp(fbm(2, 3, 0.4, (1, 4)), 60, 2)
    b = warp(fbm(3, 2, 0.5, (1, 3)), 50, 3)
    ridge = 1 - np.abs(b * 2 - 1)
    h = ndimage.gaussian_filter(a + ridge ** 2 * 0.4, 5, mode='wrap')
    return np.dstack([slopes(h, 45) * 0.5 + 0.5, 0.5 + norm(h, 0.9)])


def fur():
    s = warp(fbm(4, 3, 0.6, (1, 24)), 30, 6); clump = warp(fbm(6, 3, 0.5, (1, 3)), 30, 4)
    fine = fbm(16, 2, 0.6, (1, 8))
    h = s * 0.5 + clump * 0.6 + fine * 0.25
    return np.dstack([slopes(h, 14) * 0.5 + 0.5, 0.5 + norm(h, 1.3)])


def grime():
    a = warp(fbm(5, 6, 0.55), 70); b = fbm(24, 3)
    chips = np.clip((warp(fbm(16, 4, 0.6), 20, 8) - 0.62) * 8, 0, 1)
    return np.dstack([a, b, chips])




def ice():
    # cloudy depth, long melt runnels and a few bright fractures
    cloud = warp(fbm(3, 5, 0.55), 80); run = warp(fbm(2, 4, 0.5, (1, 8)), 40, 3)
    frac = 1 - np.abs(warp(fbm(4, 3), 90, 4) * 2 - 1); frac = np.clip((frac - 0.93) * 14, 0, 1)
    h = ndimage.gaussian_filter(run * 0.7 + cloud * 0.4, 3, mode='wrap')
    return np.dstack([slopes(h, 30) * 0.5 + 0.5, np.clip(0.5 + norm(cloud * 0.6 + run * 0.4, 1.1) + frac * 0.3, 0, 1)])


layers = [scan(DETAIL['wool'], 1.0, 1.0), scan(DETAIL['leather'], 1.1, 0.9), metal(), fur(), folds(), grime(),
          scan(DETAIL['stone'], 1.0, 1.0, hp=90), scan(DETAIL['rock'], 1.5, 1.3, hp=90), scan(DETAIL['wood'], 0.8, 1.2, hp=90),
          scan(DETAIL['bark'], 1.5, 1.3, hp=90), scan(DETAIL['hull'], 1.0, 1.1, hp=90), ice()]
def own(l):
    n = np.dstack([l[..., :2], np.ones((N, N))]); return level(ndimage.gaussian_filter(from_normals(n, 3.0), 1.0, mode='wrap'))
H = [field(DETAIL['stone'], 4.0), field(DETAIL['rock'], 3.0), field(DETAIL['wood'], 6.0), field(DETAIL['bark'], 4.0), field(DETAIL['hull'], 3.0, 60.0), own(layers[11])]
layers += [np.dstack(H[:3]), np.dstack(H[3:])]
strip = np.vstack(layers)
Image.fromarray((np.clip(strip, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/tex/detail.webp', quality=72, method=6)
