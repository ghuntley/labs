"""Foliage atlases for js/gfx/nature.js, assembled from CC0 Poly Haven leaf, needle and grass scans.

assets/ext/leaves.webp   4x4 cells of sprays, boughs and ground cover (see CELLS).
assets/ext/leaves_n.webp per-leaf normals (x, y) and depth.
assets/ext/far.webp      4x2 whole trees for the distance.
Every sprite grows upward from the middle of the bottom edge of its cell."""
import json, math, os, random
from urllib import request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from PIL import Image
from scipy import ndimage

SRC = os.environ.get('AM_PH', '/tmp/ph')
OUT = os.environ.get('AM_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/three-body-problem/assets')) + '/ext'
os.makedirs(SRC, exist_ok=True); os.makedirs(OUT, exist_ok=True)
SCANS = 'fir_tree_01 pine_tree_01 island_tree_01 shrub_01 shrub_02 shrub_03 fern_02 grass_medium_01 weed_plant_02 dandelion_01'.split()


def get(url, path):
    if not os.path.exists(path):
        b = request.urlopen(request.Request(url, headers={'User-Agent': 'labs-three-body-problem/1.0'}), timeout=120).read()
        open(path, 'wb').write(b)
    return path


def scan(m):
    d = json.load(open(get(f'https://api.polyhaven.com/files/{m}', f'{SRC}/{m}.json')))
    pre = next((k[:-5] for k in d if k.endswith('_alpha')), '')
    def f(k):
        e = d[k]['1k']; e = e.get('png') or e.get('jpg')
        return get(e['url'], f'{SRC}/{m}_{k}' + os.path.splitext(e['url'])[1])
    def gray(p):
        a = np.asarray(Image.open(p)).astype(np.float32)
        if a.ndim == 3: a = a[..., 0]
        return a / (65535 if a.max() > 255 else 255)
    rgb = lambda p: np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255
    c, a, n = rgb(f(pre + 'diff' if pre else 'Diffuse')), gray(f(pre + 'alpha' if pre else 'Alpha')), rgb(f(pre + 'nor_gl'))
    out = np.dstack([c, a, n[..., 0] * 2 - 1, -n[..., 1] * 2 + 1])  # normal y points down the image
    dry = np.dstack([rgb(f('dry_diff')), out[..., 3:]]) if 'dry_diff' in d else None
    return m, out, dry


with ThreadPoolExecutor(8) as ex: SC = {m: (o, dr) for m, o, dr in ex.map(scan, SCANS)}


def each4(f, a):
    """OpenCV handles four channels at a time."""
    return np.dstack([f(np.ascontiguousarray(a[..., i:i + 4])) for i in range(0, a.shape[2], 4)])


class Spr:
    """A sprite standing upright: its base is at the middle of the bottom edge."""
    def __init__(s, a, base=None):
        s.a = np.ascontiguousarray(a, np.float32); s.h, s.w = a.shape[:2]
        s.base = base or (s.w / 2, s.h - 1)


def rot90(a, k):
    a = np.rot90(a, k).copy()
    for _ in range(k % 4):  # counter-clockwise on screen: (x, y) -> (y, -x)
        x, y = a[..., 4].copy(), a[..., 5].copy(); a[..., 4], a[..., 5] = y, -x
    return a


def cut(m, box=None, k=0, dry=False, comp=None, keep=None, base=None, trim=0.0):
    a = SC[m][1 if dry else 0]
    if comp is not None:
        n, l, st, _ = cv2.connectedComponentsWithStats((a[..., 3] > 100 / 255).astype('uint8'))
        comp = 1 + int(np.abs(st[1:, :4] - np.array(comp)).sum(1).argmin())  # the piece nearest that box
        x, y, w, h, _ = st[comp]
        mask = cv2.dilate((l == comp).astype('uint8'), np.ones((5, 5), 'uint8'))
        a = a.copy(); a[..., 3] *= mask; box = (x, y, w, h)
    x, y, w, h = box
    a = rot90(a[y:y + h, x:x + w], k)
    if keep: a = a.copy(); a[..., 3] *= keep(a)
    if trim: a = a[:int(a.shape[0] * (1 - trim))]
    ys, xs = np.where(a[..., 3] > .3)
    a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    if base is None:
        row = np.where(a[-max(3, a.shape[0] // 30):, :, 3].max(0) > .3)[0]
        base = (row.mean() if len(row) else a.shape[1] / 2, a.shape[0] - 1)
    return Spr(a, base)



def clean(s):
    """Drop stems and stray bits that cling to a scanned leaf."""
    a = s.a.copy(); m = (a[..., 3] > .5).astype('uint8')
    k = max(5, s.w // 8) | 1
    o = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    n, l, st, _ = cv2.connectedComponentsWithStats(o); o = (l == 1 + st[1:, 4].argmax()).astype('uint8')
    o = cv2.GaussianBlur(cv2.dilate(o, np.ones((5, 5), 'uint8')).astype(np.float32), (0, 0), 1)
    a[..., 3] *= o
    ys, xs = np.where(a[..., 3] > .3)
    return Spr(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1])



def recolor(s, col, amt=1.0, con=1.0):
    """Shift a sprite's mean colour to `col`, keeping its detail."""
    a = s.a.copy(); m = a[..., 3] > .5
    mean = a[..., :3][m].mean(0)
    l = a[..., :3] @ np.float32([.3, .59, .11]); lm = l[m].mean()
    t = np.float32(col) * (np.maximum(l, 0) / lm)[..., None] ** con
    a[..., :3] = a[..., :3] * (1 - amt) + t * amt
    return Spr(a, s.base)


class Canvas:
    def __init__(s, w, h=None):
        s.w, s.h = w, h or w
        s.c = np.zeros((s.h, s.w, 3), np.float32); s.a = np.zeros((s.h, s.w), np.float32)
        s.n = np.zeros((s.h, s.w, 2), np.float32); s.z = np.zeros((s.h, s.w), np.float32)

    def put(s, sp, x, y, L, ang, gain=1.0, tint=(1, 1, 1), wide=1.0, flip=False, tilt=None, z=.5, shadow=.25):
        """Place a sprite with its base at x,y, L long, pointing along `ang` (0 up, positive clockwise)."""
        k = L / sp.h; kx = k * wide * (-1 if flip else 1)
        ca, sa = math.cos(ang), math.sin(ang)
        A = np.array([[ca * kx, -sa * k], [sa * kx, ca * k]], np.float32)
        src = sp.a
        if k < .6:  # prefilter
            f = k / .8; src = each4(lambda q: cv2.resize(q, (max(2, int(sp.w * f)), max(2, int(sp.h * f))), interpolation=cv2.INTER_AREA), src)
        fx, fy = src.shape[1] / sp.w, src.shape[0] / sp.h
        A2 = A / np.float32([[fx, fy]])
        b = np.float32([sp.base[0] * fx, sp.base[1] * fy])
        t = np.float32([x, y]) - A2 @ b
        cor = np.float32([[0, 0], [src.shape[1], 0], [0, src.shape[0]], [src.shape[1], src.shape[0]]]) @ A2.T + t
        x0, y0 = np.maximum(np.floor(cor.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(cor.max(0)).astype(int) + 1, [s.w, s.h])
        if x1 <= x0 or y1 <= y0: return
        M = np.hstack([A2, (t - [x0, y0])[:, None]]).astype(np.float32)
        pm = src.copy(); pm[..., :3] *= pm[..., 3:4]; pm[..., 4:] *= pm[..., 3:4]
        w = each4(lambda q: cv2.warpAffine(q, M, (x1 - x0, y1 - y0), flags=cv2.INTER_LINEAR), pm)
        al = w[..., 3]; inv = 1 / np.maximum(al, 1e-3)
        col = w[..., :3] * inv[..., None] * np.float32(tint) * gain
        nx, ny = w[..., 4] * inv * (-1 if flip else 1), w[..., 5] * inv
        n = np.dstack([ca * nx - sa * ny, sa * nx + ca * ny])
        if tilt is not None: n = n * .6 + np.float32(tilt)
        sl = (slice(y0, y1), slice(x0, x1))
        if shadow:
            sh = cv2.GaussianBlur(al, (0, 0), max(1, L * .05)); sh = np.roll(sh, max(1, int(L * .05)), 0)
            s.c[sl] *= (1 - shadow * sh)[..., None]
        s.c[sl] = s.c[sl] * (1 - al[..., None]) + col * al[..., None]
        s.n[sl] = s.n[sl] * (1 - al[..., None]) + n * al[..., None]
        s.z[sl] = s.z[sl] * (1 - al) + z * al
        s.a[sl] = s.a[sl] + al * (1 - s.a[sl])

    def stroke(s, pts, w0, w1, col, col2=None, z=.5):
        """A tapering stroke through pts, shaded like a cylinder."""
        P = np.float32(pts); col = np.float32(col); col2 = col if col2 is None else np.float32(col2)
        pad = int(max(w0, w1)) + 3
        x0, y0 = np.maximum(P.min(0).astype(int) - pad, 0); x1, y1 = np.minimum(P.max(0).astype(int) + pad, [s.w, s.h])
        if x1 <= x0 or y1 <= y0: return
        H, W = y1 - y0, x1 - x0
        m = np.zeros((H, W), np.uint8); c = np.zeros((H, W, 3), np.uint8); n = np.zeros((H, W, 3), np.uint8)
        Q = P - [x0, y0]; N = len(P) - 1
        for i in range(N):
            u = (i + 1) / N; wa, wb = w0 + (w1 - w0) * i / N, w0 + (w1 - w0) * u
            d = Q[i + 1] - Q[i]; l = np.hypot(*d) + 1e-6; d = d / l; sd = np.float32([-d[1], d[0]])
            cc = col + (col2 - col) * u
            for o0, o1, sh in ((-1, 1, .8), (-.5, .3, 1.05)):
                poly = np.int32(np.round(np.array([Q[i] + sd * wa * o0 * .5, Q[i + 1] + sd * wb * o0 * .5, Q[i + 1] + sd * wb * o1 * .5, Q[i] + sd * wa * o1 * .5]) * 16))
                cv2.fillConvexPoly(m, poly, 255, cv2.LINE_AA, 4)
                cv2.fillConvexPoly(c, poly, tuple(int(v) for v in np.clip(cc * sh * 255, 0, 255)), cv2.LINE_8, 4)
                nn = sd * (o0 + o1) * .5 * .6
                cv2.fillConvexPoly(n, poly, (int(128 + nn[0] * 127), int(128 + nn[1] * 127), 255), cv2.LINE_8, 4)
        hole = (m > 0) & (n[..., 2] == 0)
        if hole.any():
            c = np.where(hole[..., None], cv2.dilate(c, np.ones((5, 5), np.uint8)), c)
            c = np.where((hole & (c.sum(-1) == 0))[..., None], (col * 200).astype(np.uint8), c)
            n[hole] = (128, 128, 255)
        al = m.astype(np.float32) / 255; sl = (slice(y0, y1), slice(x0, x1))
        s.c[sl] = s.c[sl] * (1 - al[..., None]) + c / 255. * al[..., None]
        s.n[sl] = s.n[sl] * (1 - al[..., None]) + (n[..., :2] / 127.5 - 1) * al[..., None]
        s.z[sl] = s.z[sl] * (1 - al) + z * al
        s.a[sl] = s.a[sl] + al * (1 - s.a[sl])

    def sprite(s, base=None):
        return Spr(np.dstack([s.c, s.a, s.n]), base)


def curve(x, y, ang, L, bend=0.0, n=8, wob=0.0, R=None, grav=0.0):
    pts, angs = [(x, y)], [ang]
    for i in range(n):
        ang += bend / n + (R.uniform(-wob, wob) if R else 0)
        if grav:  # turn toward straight down
            d = (math.pi - ang + math.pi) % math.tau - math.pi; ang += d * grav / n
        x += math.sin(ang) * L / n; y -= math.cos(ang) * L / n
        pts.append((x, y)); angs.append(ang)
    return pts, angs


def along(pts, angs, t):
    f = min(max(t, 0), .9999) * (len(pts) - 1); i = int(f); u = f - i
    return pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u, angs[i] + (angs[i + 1] - angs[i]) * u


S = 1024  # cells are drawn at twice their final size
BARK = (.30, .24, .19)
jit = lambda R, k=.12: (R.uniform(1 - k, 1 + k), 1, R.uniform(1 - k, 1 + k))

ISL = [cut('island_tree_01', comp=i, trim=.12) for i in ((169, 21, 176, 380), (711, 21, 124, 402), (370, 32, 124, 338), (530, 51, 134, 320), (433, 618, 142, 406), (18, 645, 168, 379))]
HRT = [cut('shrub_03', comp=i, trim=.08) for i in ((55, 42, 215, 261), (325, 124, 202, 238), (32, 318, 286, 345), (431, 389, 185, 216), (489, 618, 278, 337), (51, 691, 197, 232))]
OVL = [cut('shrub_01', comp=i, trim=.12) for i in ((450, 0, 251, 456), (693, 404, 256, 383), (206, 419, 278, 405), (19, 603, 238, 346))]
WIL = [cut('shrub_02', comp=i, trim=.1) for i in ((533, 325, 160, 595), (843, 371, 121, 466), (686, 420, 126, 421))]
BRD = [clean(b) for b in [cut('weed_plant_02', comp=(271, 313, 482, 158), k=1, trim=.1), cut('weed_plant_02', comp=(244, 0, 620, 295), k=1, trim=.15), cut('weed_plant_02', comp=(146, 500, 737, 297), k=1, trim=.15)]]
FIR = [cut('fir_tree_01', comp=i) for i in ((668, 41, 292, 337), (194, 48, 245, 271), (313, 409, 347, 385), (650, 463, 330, 387))]
PINE = [cut('pine_tree_01', comp=(36, 45, 189, 408), trim=.15), cut('pine_tree_01', comp=(667, 350, 292, 180), k=1)]
FERN = [cut('fern_02', comp=i) for i in ((321, 25, 145, 757), (520, 27, 154, 485), (731, 112, 126, 805), (91, 114, 150, 857), (525, 523, 119, 466))]
TUFT = [cut('grass_medium_01', (207, 760, 300, 150)), cut('grass_medium_01', (601, 776, 240, 105)), cut('grass_medium_01', (590, 883, 218, 141)), cut('grass_medium_01', (255, 911, 256, 105))]
TUFTD = [cut('grass_medium_01', b, dry=True) for b in ((207, 760, 300, 150), (601, 776, 240, 105), (590, 883, 218, 141), (255, 911, 256, 105))]
DAND = [cut('dandelion_01', comp=i) for i in ((201, 189, 210, 627), (23, 227, 150, 724))]
FLOWER = [cut('dandelion_01', comp=i) for i in ((825, 20, 199, 229), (593, 22, 212, 239))]


def spray(leaves, col, seed, L=120, n=9, twigs=7, spread=1.0, droop=0.0, wide=1.0, bark=BARK, fill=1.0, con=1.0, lean=.3):
    """A branching twig hung with leaves, back to front."""
    R = random.Random(seed); C = Canvas(S)
    lv = [recolor(s, col, .85, con) for s in leaves]
    items = []
    main, ma = curve(S / 2, S - 8, R.uniform(-.1, .1), S * .8, R.uniform(-lean, lean), 12, .06, R)
    branches = [(main, ma, 16, 4, 1.0)]
    for i in range(twigs):
        t = .12 + .72 * i / twigs + R.uniform(-.03, .03); x, y, a = along(main, ma, t)
        sd = 1 if i % 2 else -1
        ln = S * (.40 - .2 * t) * R.uniform(.8, 1.1) * spread
        p, pa = curve(x, y, a + sd * R.uniform(.7, 1.15), ln, -sd * R.uniform(.2, .6), 8, .1, R, droop)
        branches.append((p, pa, 9, 3, .8))
        for j in range(2):
            x2, y2, a2 = along(p, pa, R.uniform(.3, .7)); s2 = sd if j else -sd
            q, qa = curve(x2, y2, a2 + s2 * R.uniform(.5, .9), ln * .45, 0, 5, .1, R, droop)
            branches.append((q, qa, 5, 2, .5))
    for p, pa, w0, w1, k in branches:
        cnt = int(n * k * fill) + 2
        for i in range(cnt):
            t = (.25 if k == 1 else .12) + (.75 if k == 1 else .88) * (i + R.random()) / cnt
            x, y, a = along(p, pa, t); sd = 1 if i % 2 else -1
            ang = a + sd * R.uniform(.4, 1.2) if i < cnt - 1 else a
            if droop: ang = ang + ((math.pi - ang + math.pi) % math.tau - math.pi) * droop * .5
            items.append((R.random(), x, y, L * R.uniform(.75, 1.2), ang))
    items.sort()
    half = len(items) // 2
    def draw(it):
        z, x, y, l, ang = it
        C.put(R.choice(lv), x, y, l, ang, .55 + .6 * z, jit(R), wide * R.uniform(.6, 1.05), R.random() < .5, (R.uniform(-.5, .5), R.uniform(-.5, .5)), z)
    for it in items[:half]: draw(it)
    for p, pa, w0, w1, k in branches: C.stroke(p, w0, w1, bark, z=.5)
    for it in items[half:]: draw(it)
    return C


def pinnate(col, seed):
    """Black locust: compound leaves of paired oval leaflets."""
    R = random.Random(seed); C = Canvas(S)
    lv = [recolor(s, col, .9) for s in ISL]
    main, ma = curve(S / 2, S - 8, 0, S * .7, .2, 10, .05, R)
    fronds = []
    for i in range(26):
        t = .1 + .9 * i / 25; x, y, a = along(main, ma, t); sd = 1 if i % 2 else -1
        fronds.append((R.random(), x, y, a + (sd * (1.6 - t * 1.2) * R.uniform(.6, 1.1) if i < 25 else 0), S * R.uniform(.24, .36) * (1 - t * .3)))
    fronds.sort()
    for j, (z, x, y, a, L) in enumerate(fronds):
        if j == 10: C.stroke(main, 14, 5, BARK)
        p, pa = curve(x, y, a, L, R.uniform(-.3, .3), 8, 0, R, .35)
        g = .55 + .6 * z; tl = (R.uniform(-.4, .4), R.uniform(-.4, .4))
        C.stroke(p, 5, 2, (.35 * g, .4 * g, .2 * g), z=z)
        for i in range(9):
            px, py, aa = along(p, pa, .1 + i * .105)
            for sd in (-1, 1):
                C.put(R.choice(lv), px, py, 56 * R.uniform(.85, 1.1), aa + sd * 1.15 + R.uniform(-.15, .15), g * R.uniform(.9, 1.1), jit(R, .08), 1.25, sd < 0, tl, z, .15)
    return C


def larch(col, seed):
    """Larch: soft rosettes of needles along drooping shoots."""
    R = random.Random(seed); C = Canvas(S)
    shoots = []
    main, ma = curve(S / 2, S - 8, 0, S * .86, 0, 14, .015, R)
    shoots.append((main, ma, 14))
    for i in range(13):
        t = .08 + .85 * i / 13; x, y, a = along(main, ma, t); sd = 1 if i % 2 else -1
        L = S * (.34 * math.sin(math.pi * (.2 + .8 * t)) ** .8 + .06) * R.uniform(.8, 1.1)
        p, pa = curve(x, y, a + sd * R.uniform(.8, 1.1), L, -sd * .5, 8, .08, R)
        shoots.append((p, pa, 7))
        for j in range(3):
            if L < 150: break
            x2, y2, a2 = along(p, pa, .25 + j * .22)
            q, qa = curve(x2, y2, a2 + (1 if j % 2 else -1) * .7, L * .4, 0, 5, .1, R); shoots.append((q, qa, 4))
    for layer in range(2):
        for p, pa, w in shoots:
            if layer == 0: C.stroke(p, w, 2, (.36, .26, .18), z=.4)
            ln = sum(math.dist(p[i], p[i + 1]) for i in range(len(p) - 1))
            for i in range(int(ln / 30)):
                x, y, a = along(p, pa, (i + R.random()) / (ln / 30))
                g = (.6 if layer == 0 else .95) * R.uniform(.85, 1.15); tn = jit(R, .1)
                c0 = np.float32(col) * g * tn
                for _ in range(11):
                    an = a + R.uniform(-1.7, 1.7); L = R.uniform(30, 55)
                    q, _ = curve(x, y, an, L, R.uniform(-.3, .3), 3)
                    C.stroke(q, 5.5, 2, c0 * .7, c0 * 1.2, z=.3 + layer * .5)
    return C


def bough(sprs, col, seed, n=14, L=330, amt=.6, spread=1.0, wide=1.0):
    R = random.Random(seed); C = Canvas(S)
    lv = [recolor(s, col, amt) for s in sprs]
    main, ma = curve(S / 2, S - 8, 0, S * .7, .1, 10, .04, R)
    items = []
    for i in range(n):
        t = .1 + .9 * i / n; x, y, a = along(main, ma, t); sd = 1 if i % 2 else -1
        items.append((R.random(), x, y, L * (1.15 - .5 * t) * R.uniform(.85, 1.15), a + sd * R.uniform(.6, 1.1) * spread * (1 - t * .5)))
    items.append((.8, main[-1][0], main[-1][1] + 60, L * .9, ma[-1]))
    items.sort()
    for j, (z, x, y, l, a) in enumerate(items):
        if j == n // 2: C.stroke(main, 16, 5, BARK)
        C.put(R.choice(lv), x, y, l, a, .6 + .55 * z, jit(R, .08), wide, R.random() < .5, (R.uniform(-.4, .4), R.uniform(-.4, .4)), z)
    return C


def pinetuft(col, seed):
    """Scots pine: dense brushes of long needles at the ends of upturned shoots."""
    R = random.Random(seed); C = Canvas(S)
    lv = [recolor(s, col, .8) for s in PINE]
    main, ma = curve(S / 2, S - 8, 0, S * .55, 0, 8, .08, R)
    ends = []
    for i in range(16):
        x, y, a = along(main, ma, .1 + .9 * i / 15); sd = 1 if i % 2 else -1
        p, pa = curve(x, y, (sd * R.uniform(.5, 1.3)) * (1.15 - i / 18), S * R.uniform(.16, .27), -sd * .6, 6, .1, R)
        ends.append((R.random(), p, pa))
    ends.sort(key=lambda e: e[0])
    C.stroke(main, 18, 8, (.4, .27, .18))
    for z, p, pa in ends:
        g = .6 + .55 * z; C.stroke(p, 10, 5, (.4 * g, .27 * g, .18 * g), z=z)
        for i in range(9):
            x, y, a = along(p, pa, .3 + .7 * i / 8)
            C.put(R.choice(lv), x, y, R.uniform(150, 210), a + R.uniform(-.9, .9), g, jit(R, .08), 1.3, R.random() < .5, (R.uniform(-.4, .4), R.uniform(-.4, .4)), z, .2)
    return C


def willow(col, seed):
    """Hanging strands; the cell is used upside down from the branch, so strands run from the bottom edge outward."""
    R = random.Random(seed); C = Canvas(S)
    lv = [recolor(s, col, .9) for s in WIL]
    order = list(range(26)); R.shuffle(order)
    for ii in range(26):
        i = order[ii]; z = ii / 26; x = S / 2 + (i / 25 - .5) * 800 + R.uniform(-15, 15); g = .6 + .5 * z
        p, pa = curve(x, S - 4, R.uniform(-.12, .12), S * R.uniform(.5, .92) * (1 - .5 * abs(x / S - .5)), R.uniform(-.25, .25), 14, .03, R)
        C.stroke(p, 6, 2, (.4 * g, .36 * g, .2 * g), z=z)
        for j in range(30):
            px, py, a = along(p, pa, j / 30); sd = 1 if j % 2 else -1
            C.put(R.choice(lv), px, py, R.uniform(80, 120), a + sd * R.uniform(.2, .55), g * R.uniform(.9, 1.1), jit(R, .08), .8, sd < 0, (R.uniform(-.4, .4), 0), z, .1)
    return C


def grass(seed, col, dry=False, n=110, tall=1.0, seeds=4, spread=430):
    """Loose blades with no solid foot, so that many clumps merge into one sward."""
    R = random.Random(seed); C = Canvas(S)
    tufts = [recolor(s, col, .8) for s in (TUFTD if dry else TUFT)]
    for layer in range(3):
        g = .72 + layer * .18
        for i in range(n // 3):
            x = S / 2 + R.uniform(-spread, spread) * (.6 + .4 * R.random())
            e = (x - S / 2) / spread
            L = S * tall * R.uniform(.3, .95) * (1 - .55 * e * e)
            a = e * .25 + R.uniform(-.35, .35)
            p, _ = curve(x, S + 4, a, L, e * .3 + R.uniform(-.8, .8), 8)
            c0 = np.float32(col) * g * R.uniform(.8, 1.2) * jit(R, .12)
            if not dry and R.random() < .15: c0 = np.float32([.55, .5, .3]) * g
            C.stroke(p, R.uniform(12, 22), 2, c0 * .7, c0 * 1.2, z=.2 + layer * .3)
        for i in range(seeds // 2 + (layer == 2)):
            x = S / 2 + R.uniform(-spread * .5, spread * .5)
            p, pa = curve(x, S + 4, R.uniform(-.2, .2), S * tall * R.uniform(.75, .95), R.uniform(-.4, .4), 8)
            c0 = np.float32(col) * g * 1.1
            C.stroke(p, 6, 3, c0 * .7, c0, z=.4 + layer * .3)
            for j in range(12):
                px, py, a = along(p, pa, .8 + j * .016); sd = 1 if j % 2 else -1
                q, _ = curve(px, py, a + sd * .5, 30, sd * .5, 3)
                C.stroke(q, 8, 3, c0 * 1.05, c0 * 1.25, z=.5 + layer * .25)
        for i in range(3):
            C.put(R.choice(tufts), 300 + i * 210 + R.uniform(-50, 50), S + 6, R.uniform(160, 220), R.uniform(-.1, .1), g, jit(R), 1, R.random() < .5, None, .3 + layer * .3, .1)
    return C


def wheat(seed):
    R = random.Random(seed); C = Canvas(S)
    for i in range(64):
        z = i / 64; g = .6 + .5 * z
        x = R.uniform(70, S - 70); L = S * R.uniform(.58, .8)
        p, pa = curve(x, S + 4, R.uniform(-.08, .08), L, R.uniform(-.15, .15), 8)
        c0 = np.float32([.72, .58, .32]) * g * R.uniform(.85, 1.1)
        if R.random() < .12: c0 = np.float32([.55, .55, .28]) * g
        C.stroke(p, 9, 6, c0 * .5, c0, z=z)
        if R.random() < .6:
            px, py, a = along(p, pa, R.uniform(.25, .65)); sd = R.choice((-1, 1))
            q, _ = curve(px, py, a + sd * .4, R.uniform(180, 300), sd * 1.6, 8)
            C.stroke(q, 16, 2, c0 * .7, c0 * .95, z=z)
        hx, hy, a = along(p, pa, 1); a += R.uniform(-.4, .4)
        hp, ha = curve(hx, hy, a, 150, R.uniform(-.5, .5), 6)
        hc = np.float32([.80, .63, .34]) * g * R.uniform(.85, 1.1)
        for j in range(10):
            ex, ey, ea = along(hp, ha, j / 10)
            for sd in (-1, 1):
                k = 1 - j / 16
                q, _ = curve(ex, ey, ea + sd * .45, 30 * k, -sd * .3, 2)
                C.stroke(q, 22 * k, 10 * k, hc * .75, hc * 1.15, z=z)
                if j % 2 == 0:
                    q2, _ = curve(q[-1][0], q[-1][1], ea + sd * .3, R.uniform(50, 90), 0, 2)
                    C.stroke(q2, 3, 1, hc, hc * 1.2, z=z)
    return C


def fern(col, seed):
    R = random.Random(seed); C = Canvas(S)
    lv = [recolor(s, col, .7) for s in FERN[:4]]
    C.put(lv[0], S / 2, S - 6, S * .97, 0, 1.1, (1, 1, 1), 3.0, False, None, .6, 0)
    return C


def weeds(seed):
    R = random.Random(seed); C = Canvas(S)
    lv = [recolor(s, (.30, .40, .16), .7) for s in DAND]
    for i in range(9):
        x = R.uniform(200, 820); p, pa = curve(x, S, R.uniform(-.3, .3), S * R.uniform(.5, .85), R.uniform(-.3, .3), 6)
        C.stroke(p, 8, 5, (.25, .32, .12), (.4, .45, .2))
        kind = i % 3
        if kind == 0:
            f = FLOWER[i % 2]; C.put(Spr(f.a, (f.w / 2, f.h / 2)), p[-1][0], p[-1][1], 90, R.uniform(0, 3), 1.1, z=.8)
        else:
            for j in range(9):
                fx, fy = p[-1][0] + R.gauss(0, 22), p[-1][1] + R.gauss(0, 14)
                c = (.92, .9, .84) if kind == 1 else (.62, .5, .78)
                for k in range(5):
                    q, _ = curve(fx, fy, k * 1.26, 13, 0, 1); C.stroke(q, 11, 6, c, c, z=.8)
                C.stroke([(fx, fy), (fx + 1, fy)], 8, 8, (.8, .6, .1), z=.9)
    for i in range(22):
        z = i / 22; a = ((i * .618 % 1) - .5) * 2.4 + R.uniform(-.2, .2)
        C.put(R.choice(lv), S / 2 + R.uniform(-150, 150), S - 10, R.uniform(320, 520), a * .9, .65 + .45 * z, jit(R), 1.0, R.random() < .5, (R.uniform(-.4, .4), -.2), z)
    return C


def palm(col, seed):
    R = random.Random(seed); C = Canvas(S)
    lv = [recolor(s, col, .9) for s in WIL]
    main, ma = curve(S / 2, S - 6, 0, S * .96, 0, 12)
    for i in range(30):
        t = .06 + .92 * i / 30; x, y, a = along(main, ma, t)
        L = 440 * math.sin(math.pi * min(.98, t * .9 + .1)) ** .7 + 40
        for sd in (-1, 1):
            C.put(R.choice(lv), x, y, L * R.uniform(.9, 1.05), sd * (1.3 - .6 * t) + R.uniform(-.06, .06), R.uniform(.8, 1.15), jit(R, .08), .38, sd < 0, (sd * .3, 0), .6, .15)
    C.stroke(main, 18, 4, (.5, .5, .28), z=.8)
    return C


def twigs(seed):
    R = random.Random(seed); C = Canvas(S)
    def br(x, y, a, L, w, d):
        p, pa = curve(x, y, a, L, R.uniform(-.5, .5), 6, .15, R)
        g = R.uniform(.8, 1.2); C.stroke(p, w, w * .45, np.float32([.36, .31, .27]) * g, z=.5)
        if d == 0: return
        for i in range(3):
            px, py, aa = along(p, pa, .35 + i * .3)
            br(px, py, aa + (1 if i % 2 else -1) * R.uniform(.3, .7) * (i < 2), L * .62, w * .6, d - 1)
    br(S / 2, S - 4, 0, S * .4, 30, 4)
    for sd in (-1, 1): br(S / 2, S * .8, sd * .7, S * .3, 18, 3)
    return C


# ---------------------------------------------------------------- whole trees for the distance
def far_tree(kind, cell, seed, W=512, H=1024):
    R = random.Random(seed); C = Canvas(W, H)
    sp = cell.sprite()
    sa = each4(lambda q: cv2.resize(q, (160, 160), interpolation=cv2.INTER_AREA), np.dstack([sp.a[..., :3] * sp.a[..., 3:4], sp.a[..., 3:]]))
    sa[..., :3] /= np.maximum(sa[..., 3:4], 1e-3); sa[..., 3] = np.clip(sa[..., 3] * 1.6, 0, 1); sa[..., 4:] = 0
    small = Spr(sa)
    cx = W / 2; items = []
    bark = {'birch': (.78, .76, .72), 'pine': (.5, .32, .22), 'poplar': (.45, .44, .4)}.get(kind, (.3, .25, .2))
    if kind in ('larch', 'fir'):
        top = 30; base = H * (.93 if kind == 'fir' else .74)
        C.stroke([(cx, H), (cx, top)], 22, 3, bark)
        y = base
        while y > top + 20:
            t = (base - y) / (base - top); half = (W * .42) * (1 - t) ** (.9 if kind == 'fir' else .75) + 14
            if kind == 'larch': half *= .82 + .2 * math.sin(t * 11 + seed)
            for sd in (-1, 1):
                if kind == 'larch' and R.random() < .25: continue
                L = max(50, half * R.uniform(.85, 1.1))
                items.append((cx - sd * 10, y + R.uniform(-8, 8), L, sd * (1.8 - .8 * t + R.uniform(-.15, .15))))
                items.append((cx + sd * L * .35, y + 6, L * .7, sd * R.uniform(1.3, 2.3)))
            items.append((cx + R.uniform(-20, 20), y + 30, max(50, half * .6), R.uniform(-1, 1) + (math.pi if R.random() < .5 else 0)))
            y -= 20 if kind == 'fir' else 32
        items.append((cx, top + 70, 80, 0))
        cy, ry = (top + base) / 2, (base - top) / 2
    else:
        # crown top, crown bottom, half width, squareness, clumps, clump radius, card size
        top, bot, rx, pw, n, cr, L = {'poplar': (90, 800, 120, 2.0, 30, 50, 95), 'birch': (100, 640, 150, 2.0, 22, 55, 110), 'locust': (110, 560, 175, 2.2, 18, 65, 120),
                                      'broad': (110, 600, 180, 2.2, 20, 70, 120), 'pine': (100, 470, 175, 2.6, 12, 60, 120), 'jungle': (110, 420, 185, 2.6, 18, 65, 120)}[kind]
        cy, ry = (top + bot) / 2, (bot - top) / 2
        fy = bot + 40
        C.stroke([(cx, H), (cx + 5, fy), (cx - 3, cy)], 34 if kind != 'birch' else 22, 6, bark)
        if kind == 'birch':
            for i in range(40):
                yy = R.uniform(cy, H); C.stroke([(cx - 9, yy), (cx + R.uniform(0, 12), yy + 2)], 5, 3, (.15, .14, .13))
        for i in range(n):
            while True:
                u, v = R.uniform(-1, 1), R.uniform(-1, 1)
                if abs(u) ** pw + abs(v) ** pw <= 1: break
            x, y = cx + u * (rx - cr * .6), cy + v * (ry - cr * .6)
            if i < 8:
                sy = fy - (fy - cy) * R.uniform(0, .7)
                C.stroke([(cx, sy), ((cx + x) / 2, (sy + y) / 2 - 10), (x, y)], 13, 4, bark)
            for _ in range(14 if kind != 'pine' else 12):
                a = R.uniform(0, math.tau); d = cr * .6 * math.sqrt(R.random())
                px, py = x + math.cos(a) * d, y + math.sin(a) * d * .8
                items.append((px, py + L * .4, L * R.uniform(.8, 1.25), math.atan2(math.cos(a), -math.sin(a) + .6) + R.uniform(-.6, .6)))
    R.shuffle(items)
    for i, (x, y, L, a) in enumerate(items):
        z = i / len(items)
        nx = (x - cx) / (W * .4); ny = (y - cy) / max(ry, 1)
        g = (.45 + .55 * z) * (1.08 - .25 * ny)
        C.put(small, x, y, L, a, g, jit(R, .08), 1, R.random() < .5, (nx * .7, ny * .6 - .2), z, .2)
    return C


def finish(C, w, h):
    """Downsample, bleed colour into the clear texels and keep coverage in the mips."""
    pm = np.dstack([C.c * C.a[..., None], C.a, C.n * C.a[..., None], C.z * C.a])
    pm = each4(lambda q: cv2.resize(q, (w, h), interpolation=cv2.INTER_AREA), pm)
    a = pm[..., 3]; inv = 1 / np.maximum(a, 1e-3)
    c = pm[..., :3] * inv[..., None]; n = pm[..., 4:6] * inv[..., None]; z = pm[..., 6] * inv
    m = a > .25
    ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    c = c[ind[0], ind[1]]; n = n[ind[0], ind[1]]; z = z[ind[0], ind[1]]
    # soften the bled colour away from the leaves so it compresses
    far = ndimage.distance_transform_edt(~m) > 12
    mean = c[m].mean(0); c[far] = mean; n[far] = 0; z[far] = .5
    a = np.clip(a * 1.35, 0, 1)
    a[:3] = 0; a[-2:] = 0; a[:, :3] = 0; a[:, -3:] = 0
    return c, a, n, z


def pack(cells, cols, rows, w, h, name):
    A = np.zeros((rows * h, cols * w, 4), np.float32); N = np.zeros((rows * h, cols * w, 3), np.float32)
    for i, C in enumerate(cells):
        c, a, n, z = finish(C, w, h); sl = (slice(i // cols * h, (i // cols + 1) * h), slice(i % cols * w, (i % cols + 1) * w))
        A[sl] = np.dstack([c, a]); N[sl] = np.dstack([n * .5 + .5, z])
        print(name, i, 'cover %.2f' % (a > .4).mean(), 'mean', np.round(c[a > .4].mean(0), 2))
    u8 = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)
    Image.fromarray(u8(A)).save(f'{OUT}/{name}.webp', quality=84, alpha_quality=90, method=5, exact=True)
    Image.fromarray(u8(cv2.resize(N, (cols * w // 2, rows * h // 2), interpolation=cv2.INTER_AREA))).save(f'{OUT}/{name}_n.webp', quality=80, method=5)
    bg = A[..., :3] * A[..., 3:] + np.float32([.45, .5, .6]) * (1 - A[..., 3:])
    Image.fromarray(u8(bg)).save(f'/tmp/{name}.jpg', quality=85)


if __name__ == '__main__':
    jobs = [
        lambda: spray(HRT, (.33, .42, .17), 1, L=72, n=20, twigs=10),                       # 0 poplar
        lambda: spray(OVL + HRT[:2], (.40, .47, .18), 2, L=68, n=22, twigs=10, droop=.35, lean=.1, bark=(.3, .22, .18)),  # 1 birch
        lambda: pinnate((.36, .46, .18), 3),                                                  # 2 locust
        lambda: spray(ISL, (.28, .38, .15), 4, L=100, n=18, twigs=10, wide=1.2),             # 3 elm / broadleaf
        lambda: larch((.45, .50, .20), 5),                                                    # 4 larch
        lambda: pinetuft((.27, .37, .19), 6),                                                 # 5 pine
        lambda: bough(FIR, (.25, .36, .21), 7, n=26, L=400, amt=.8, wide=1.3),                       # 6 fir
        lambda: willow((.42, .50, .22), 8),                                                   # 7 willow
        lambda: grass(9, (.34, .42, .17)),                                                    # 8 grass
        lambda: grass(10, (.62, .53, .33), dry=True, n=90, seeds=6),                       # 9 dry grass
        lambda: fern((.28, .40, .15), 11),                                                    # 10 fern
        lambda: spray(BRD, (.24, .38, .15), 12, L=170, n=10, twigs=8),                        # 11 tropical
        lambda: wheat(13),                                                                    # 12 wheat
        lambda: weeds(14),                                                                    # 13 weeds and flowers
        lambda: palm((.30, .42, .16), 15),                                                    # 14 palm
        lambda: twigs(16),                                                                    # 15 bare twigs
    ]
    with ThreadPoolExecutor(4) as ex: cells = list(ex.map(lambda f: f(), jobs))
    pack(cells, 4, 4, 512, 512, 'leaves')
    far = [('poplar', 0), ('birch', 1), ('locust', 2), ('broad', 3), ('larch', 4), ('pine', 5), ('fir', 6), ('jungle', 11)]
    with ThreadPoolExecutor(4) as ex: fc = list(ex.map(lambda e: far_tree(e[1][0], cells[e[1][1]], 20 + e[0]), enumerate(far)))
    pack(fc, 8, 1, 256, 512, 'far')
