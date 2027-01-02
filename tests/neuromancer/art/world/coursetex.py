# Data textures for the course shaders (js/gfx/course/). Channels carry masks, not colour.
#   python coursetex.py
import os, sys, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np, cv2
from gentex import pnoise, blur, sstep, uv, h2n
from gentex2 import bsp
import fonts

D = f'{ASSETS}/course'


def wrapped(S, f):
    """Draw with wraparound: f(img, ox, oy) is called for each neighbouring copy."""
    img = np.zeros((S, S), np.float32)
    for ox in (-S, 0, S):
        for oy in (-S, 0, S): f(img, ox, oy)
    return img


def circuit(S=1024, seed=1):
    """R traces, G blocks of varying brightness, B height of the panelling."""
    R = random.Random(seed); paths = []; pads = []
    for _ in range(150):
        x, y = R.randrange(0, S, 16), R.randrange(0, S, 16); d = R.choice([(1, 0), (0, 1), (-1, 0), (0, -1)]); n = R.choice([1, 1, 2, 3, 4]); w = R.choice([2, 2, 3, 5])
        segs = []
        for _ in range(R.randint(2, 5)):
            segs.append((d, R.randrange(32, 220, 16)))
            if R.random() < 0.5: d = (d[0] or R.choice([-1, 1]), d[1] or R.choice([-1, 1])) if 0 in d else ((d[0], 0) if R.random() < 0.5 else (0, d[1]))
            elif 0 in d: d = (d[1], d[0]) if R.random() < 0.5 else (-d[1], -d[0])
        for k in range(n):
            px, py = x - d0(segs)[1] * k * 10, y + d0(segs)[0] * k * 10; pts = [(px, py)]
            for (dx, dy), L in segs: px += dx * L; py += dy * L; pts.append((px, py))
            paths.append((np.array(pts), w)); pads += [pts[0], pts[-1]]
    def tr(img, ox, oy):
        for p, w in paths: cv2.polylines(img, [p + (ox, oy)], False, 1.0, w, cv2.LINE_AA)
        for x, y in pads: cv2.circle(img, (x + ox, y + oy), 5, 1.0, 2, cv2.LINE_AA)
    T = wrapped(S, tr)
    G = np.zeros((S, S), np.float32); H = np.zeros((S, S), np.float32); rects = []; bsp(R, 0, 0, S, S, 6, rects, 64)
    for x, y, w, h in rects:
        lv = R.uniform(0.3, 1.0); H[y + 3:y + h - 3, x + 3:x + w - 3] = lv
        k = R.random()
        if k < 0.3:   # rows of bits
            v = R.uniform(0.3, 1)
            for yy in range(y + 10, y + h - 12, 12):
                xx = x + 10
                while xx < x + w - 20:
                    l = R.randrange(6, 40, 4)
                    if R.random() < 0.7: G[yy:yy + 5, xx:min(x + w - 10, xx + l)] = v * R.uniform(0.5, 1)
                    xx += l + 6
            T[y:y + h, x:x + w] *= 0.15
        elif k < 0.5:  # dot matrix
            v = R.uniform(0.4, 1)
            for yy in range(y + 10, y + h - 10, 10):
                for xx in range(x + 10, x + w - 10, 10):
                    if R.random() < 0.45: G[yy:yy + 5, xx:xx + 5] = v
            T[y:y + h, x:x + w] = 0
        elif k < 0.62:  # chip
            i = 14; H[y + i:y + h - i, x + i:x + w - i] = min(1, lv + 0.3); T[y + i:y + h - i, x + i:x + w - i] = 0
            cv2.rectangle(T, (x + i, y + i), (x + w - i, y + h - i), 1.0, 2); G[y + i + 8:y + i + 16, x + i + 8:x + w - i - 8] = 0.8
        elif k < 0.72:
            for xx in range(x + 8, x + w - 8, 8): H[y + 8:y + h - 8, xx:xx + 4] = lv * 0.5
            G[y + 8:y + h - 8, x + 8:x + w - 8:16] = 0.5
    return np.dstack([T, G, blur(H, 1.2)])
def d0(s): return s[0][0]


def cells(S=1024, seed=2):
    """R window grid, G sparse lit windows, B floor bands and mullions."""
    R = rnd(seed); n = 32; c = S // n; x, y = uv(S); u, v = (x * n) % 1, (y * n) % 1
    win = ((u > 0.15) & (u < 0.85) & (v > 0.25) & (v < 0.8)).astype(np.float32)
    on = R.random((n, n)); rows = R.random((n, 1)); cols = R.random((1, n))
    val = np.where((on * 0.6 + rows * 0.25 + cols * 0.25) > 0.72, R.uniform(0.3, 1, (n, n)), 0).astype(np.float32)
    val = np.kron(val, np.ones((c, c), np.float32))
    band = np.maximum(sstep(0.1, 0.05, np.minimum(v, 1 - v)), sstep(0.06, 0.02, np.minimum((x * 8) % 1, 1 - (x * 8) % 1)))
    return np.dstack([blur(win, 0.7), blur(win, 0.7) * val, band])


def glyphs(S=1024, seed=3):
    """4x4 atlas of invented sigils in white."""
    from PIL import Image, ImageDraw
    R = random.Random(seed); c = S // 4; im = Image.new('L', (S, S)); d = ImageDraw.Draw(im)
    for i in range(16):
        cx, cy, r = (i % 4) * c + c / 2, (i // 4) * c + c / 2, c * 0.36; w = 9
        P = lambda a, k=1: (cx + math.cos(a) * r * k, cy + math.sin(a) * r * k)
        n = R.choice([3, 4, 5, 6, 8]); a0 = R.choice([0, -math.pi / 2, math.pi / n])
        kind = i % 4
        if kind in (0, 2): d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=255, width=w)
        if kind in (1, 2):
            step = 2 if n in (5, 8) else 1; pts = [P(a0 + j * step * math.tau / n * (1.5 if n == 8 else 1)) for j in range(n + 1)]; d.line(pts, fill=255, width=w, joint='curve')
        if kind == 3:
            g = [(cx + (a - 1) * r * 0.8, cy + (b - 1) * r * 0.8) for a in range(3) for b in range(3)]; pts = R.sample(g, 6); d.line(pts, fill=255, width=w + 3, joint='curve')
            for p in (pts[0], pts[-1]): d.ellipse([p[0] - 16, p[1] - 16, p[0] + 16, p[1] + 16], fill=255)
        for _ in range(R.randint(1, 3)):
            t = R.random()
            if t < 0.3: q = r * R.uniform(0.2, 0.5); d.ellipse([cx - q, cy - q, cx + q, cy + q], outline=255, width=w - 2)
            elif t < 0.6: a = R.randrange(8) * math.pi / 4; d.line([P(a, 1.15), P(a + math.pi, R.choice([0, 1.15]))], fill=255, width=w - 2)
            elif t < 0.8: p = P(R.uniform(0, 6.3), 0.6); d.ellipse([p[0] - 12, p[1] - 12, p[0] + 12, p[1] + 12], fill=255)
            else: a = R.randrange(360); q = r * 1.2; d.arc([cx - q, cy - q, cx + q, cy + q], a, a + R.randrange(60, 200), fill=255, width=w - 3)
    m = np.asarray(im, np.float32) / 255
    return np.dstack([m, np.clip(blur(m, 6, False) * 2.5, 0, 1), np.clip(blur(m, 18, False) * 3, 0, 1)])


def voronoi(S, n, seed):
    from scipy.spatial import cKDTree
    R = rnd(seed); p = []
    gap = 0.6 / math.sqrt(n)
    while len(p) < n:
        c = R.random(2)
        if p:
            d = np.abs(np.array(p) - c); d = np.minimum(d, 1 - d)
            if (np.hypot(d[:, 0], d[:, 1]) < gap).any(): continue
        p.append(c)
    p = np.array(p); q = np.vstack([p + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)])
    x, y = uv(S); d, i = cKDTree(q).query(np.c_[x.ravel(), y.ravel()], k=2)
    return d[:, 0].reshape(S, S), (d[:, 1] - d[:, 0]).reshape(S, S), (i[:, 0] % n).reshape(S, S)


def vessels(S, n, seed, w0=5.0):
    """Branching, tapering vessels that wrap around the tile."""
    R = random.Random(seed); segs = []
    def grow(x, y, a, w, depth):
        L = R.uniform(60, 160) * (0.5 + w / w0); st = 8
        for i in range(int(L / st)):
            a += R.gauss(0, 0.13); nx, ny = x + math.cos(a) * st, y + math.sin(a) * st
            segs.append((x, y, nx, ny, w)); x, y = nx, ny; w *= 0.985
            if w > 1.2 and R.random() < 0.07: grow(x, y, a + R.choice([-1, 1]) * R.uniform(0.4, 1.0), w * 0.65, depth + 1)
        if w > 1.0 and depth < 7:
            for sd in (-1, 1): grow(x, y, a + sd * R.uniform(0.2, 0.6), w * 0.75, depth + 1)
    for _ in range(n): grow(R.uniform(0, S), R.uniform(0, S), R.choice([0, math.pi]) + math.pi / 2 + R.gauss(0, 0.5), w0, 0)
    def draw(img, ox, oy):
        for x, y, nx, ny, w in segs:
            if -20 < x + ox < S + 20 and -20 < y + oy < S + 20:
                cv2.line(img, (int((x + ox) * 4), int((y + oy) * 4)), (int((nx + ox) * 4), int((ny + oy) * 4)), float(min(1, 0.35 + w / w0)), max(1, int(round(w))), cv2.LINE_AA, 2)
    # segments that wandered off the tile
    segs[:] = [(x % S, y % S, x % S + nx - x, y % S + ny - y, w) for x, y, nx, ny, w in segs]
    return wrapped(S, draw)


def organic(S=1024, seed=4):
    """R,G normal of wet tissue, B branching vessels."""
    n1 = pnoise(S, 6, seed, 5); n2 = pnoise(S, 24, seed + 1, 4)
    _, e2, _ = voronoi(S, 220, seed + 1)
    x, y = uv(S)
    mx = ((x + (n1 - 0.5) * 0.06) % 1 * S).astype(np.float32); my = ((y + (pnoise(S, 6, seed + 7, 4) - 0.5) * 0.06) % 1 * S).astype(np.float32)
    e2 = cv2.remap(e2.astype(np.float32), mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    v1 = vessels(S, 9, seed, 7.0); v2 = vessels(S, 40, seed + 1, 2.5)
    fib = pnoise(S, (64, 6), seed + 3, 3)
    h = (n1 * 0.6 + n2 * 0.15 + fib * 0.25 + blur(v1, 4) * 0.5 + blur(v2, 1.5) * 0.15 + blur(sstep(0, 0.03, e2).astype(np.float32), 2) * 0.12).astype(np.float32)
    N = h2n(blur(h, 1.0), 40)
    return np.dstack([N[..., 0], N[..., 1], np.clip(v1 + v2 * 0.6 + blur(v1, 8) * 0.5, 0, 1)])


def waves(S=512, seed=7):
    """R,G slopes of open water from a wind-driven spectrum, B its height."""
    R = rnd(seed); k = np.fft.fftfreq(S) * S; kx, ky = np.meshgrid(k, k); r = np.hypot(kx, ky) + 1e-6
    wind = np.array([0.9, 0.44]); al = np.abs((kx * wind[0] + ky * wind[1]) / r)
    amp = np.exp(-(5.0 / r) ** 2) / r ** 1.9 * (0.25 + 0.75 * al ** 2) * (r < 120)
    H = np.fft.ifft2(amp * (R.normal(size=(S, S)) + 1j * R.normal(size=(S, S)))).real
    H = (H - H.mean()) / H.std()
    # sharpen the crests
    H = np.sign(H) * np.abs(H) ** 0.9 + 0.25 * np.maximum(H, 0) ** 1.5
    dx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 0.5; dy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 0.5
    q = 3.0 * dx.std()
    return np.dstack([dx / q * 0.5 + 0.5, dy / q * 0.5 + 0.5, H / 6 + 0.5])


def clouds(S=512, seed=5):
    """R soft fbm, G ridged, B wisps, for skies and haze."""
    a = pnoise(S, 4, seed, 7); b = pnoise(S, 5, seed + 1, 6); r = 1 - np.abs(b * 2 - 1); c = pnoise(S, (3, 12), seed + 2, 5)
    return np.dstack([a, r ** 3, c])


def cracks(S=1024, seed=6):
    """R fracture lines, G per-shard value, B fine scratches."""
    _, e, i = voronoi(S, 60, seed); _, e2, i2 = voronoi(S, 400, seed + 1); R = rnd(seed)
    n = pnoise(S, 8, seed, 4)
    line = np.maximum(sstep(0.006, 0.0, e), sstep(0.003, 0.0, e2) * sstep(0.5, 0.7, n) * 0.7)
    return np.dstack([line, R.random(60)[i], pnoise(S, 64, seed + 2, 3)])


def panels(S=1024, seed=21):
    """Monumental cladding for constructs. R sparse light strips and data, G per-panel tone, B height."""
    R = random.Random(seed); H = np.zeros((S, S), np.float32); G = np.full((S, S), 0.5, np.float32); E = np.zeros((S, S), np.float32)
    rects = []; bsp(R, 0, 0, S, S, 6, rects, 96)
    for x, y, w, h in rects:
        g = 3; lv = R.uniform(0.55, 0.95); tone = R.uniform(0.25, 0.8)
        H[y + g:y + h - g, x + g:x + w - g] = lv; G[y:y + h, x:x + w] = tone
        k = R.random(); i = R.choice([10, 14, 20]); x0, y0, x1, y1 = x + i, y + i, x + w - i, y + h - i
        if k < 0.3:      # plain slab with an inset border
            cv2.rectangle(H, (x0, y0), (x1, y1), lv * 0.6, 2)
            if R.random() < 0.35: E[y1 - 8:y1 - 5, x0 + 8:x0 + 8 + int((x1 - x0 - 16) * R.uniform(0.3, 1))] = R.uniform(0.6, 1)
        elif k < 0.5:    # fluting
            st = R.choice([8, 12, 16])
            if w > h:
                for yy in range(y0, y1 - st, st): H[yy:yy + st // 2, x0:x1] = lv * 0.35
            else:
                for xx in range(x0, x1 - st, st): H[y0:y1, xx:xx + st // 2] = lv * 0.35
            G[y0:y1, x0:x1] = tone * 0.6
        elif k < 0.66:   # recessed bay holding rows of data
            H[y0:y1, x0:x1] = 0.15; G[y0:y1, x0:x1] = 0.1
            v = R.uniform(0.35, 0.9)
            for yy in range(y0 + 8, y1 - 10, 10):
                xx = x0 + 8
                while xx < x1 - 16:
                    l = R.randrange(4, 28, 4)
                    if R.random() < 0.55: E[yy:yy + 3, xx:min(x1 - 8, xx + l)] = v * R.uniform(0.3, 1)
                    xx += l + 5
        elif k < 0.82:   # stacked sub-plates
            sub = []; bsp(R, x0, y0, (x1 - x0) // 16 * 16, (y1 - y0) // 16 * 16, 3, sub, 32)
            for a, b, c, d in sub:
                H[b + 2:b + d - 2, a + 2:a + c - 2] = np.clip(lv + R.uniform(-0.3, 0.1), 0.1, 1); G[b:b + d, a:a + c] = tone * R.uniform(0.7, 1.2)
                if R.random() < 0.2: E[b + 6:b + 10, a + 6:a + 14] = 0.9
        elif k < 0.92:   # a channel of light
            if w > h:
                m = y + h // 2; H[m - 6:m + 6, x0:x1] = 0.1; E[m - 2:m + 2, x0 + 4:x1 - 4] = 1
            else:
                m = x + w // 2; H[y0:y1, m - 6:m + 6] = 0.1; E[y0 + 4:y1 - 4, m - 2:m + 2] = 1
        else:
            for yy in range(y0 + 4, y1 - 8, 14):
                for xx in range(x0 + 4, x1 - 8, 14):
                    H[yy:yy + 7, xx:xx + 7] = lv * 0.3
                    if R.random() < 0.18: E[yy + 1:yy + 6, xx + 1:xx + 6] = R.uniform(0.4, 1)
    return np.dstack([blur(E, 0.6), G, blur(H, 1.3)])


def strata(S=1024, seed=22):
    """Layered, flowing strata for grown and poured constructs. R veins, G broad tone, B height."""
    x, y = uv(S); n = pnoise(S, 4, seed, 5); n2 = pnoise(S, (16, 4), seed + 1, 4)
    t = x * 24 + (n - 0.5) * 5
    band = np.floor(t); f = t - band; R = rnd(seed); val = R.random(24).astype(np.float32)[(band.astype(int)) % 24]
    h = np.clip(1 - np.abs(f - 0.5) * 2, 0, 1) ** 0.5 * (0.5 + 0.5 * val) + n2 * 0.2
    vein = sstep(0.08, 0.0, np.minimum(f, 1 - f)) * (val > 0.6) * sstep(0.35, 0.6, pnoise(S, (8, 3), seed + 3, 3))
    return np.dstack([vein, n * 0.6 + val * 0.4, blur(h.astype(np.float32), 1)])


def skyline(S=1024, seed=23):
    """A strip of distant megastructures, four layers stacked in rows of the image: R silhouette, G lights, B inner shading.
    Each quarter of the height is one layer, its base at the bottom of that quarter."""
    R = random.Random(seed); out = np.zeros((S, S, 3), np.float32); L = S // 4
    for q in range(4):
        A = np.zeros((L, S), np.float32); E = np.zeros((L, S), np.float32); V = np.zeros((L, S), np.float32)
        def put(x, w, h, top=0, v=0.5):
            for ox in (-S, 0, S):
                x0, x1 = int(x + ox), int(x + ox + w)
                if x1 < 0 or x0 > S: continue
                y0 = int(L - h)
                if top == 1: pts = np.array([[x0, L], [x0, y0 + w], [(x0 + x1) // 2, y0], [x1, y0 + w], [x1, L]])
                elif top == 2: pts = np.array([[x0, L], [x0, y0 + w // 2], [x1, y0], [x1, L]])
                elif top == 3: pts = np.array([[x0 - w // 4, L], [x0 + w // 5, y0], [x1 - w // 5, y0], [x1 + w // 4, L]])
                else: pts = np.array([[x0, L], [x0, y0], [x1, y0], [x1, L]])
                cv2.fillPoly(A, [pts], 1.0, cv2.LINE_AA); cv2.fillPoly(V, [pts], v); cv2.fillPoly(E, [pts], 0.0)
                cv2.rectangle(V, (x0, y0, (x0 + x1) // 2, L), v * 0.55, -1)
                for _ in range(int(w * h / 260)):
                    px, py = R.randint(x0 + 2, max(x0 + 3, x1 - 4)), R.randint(min(L - 2, y0 + (w if top else 3)), L - 1)
                    E[py:py + 1, max(0, px):max(0, px + R.choice([1, 2, 3, 6]))] = R.uniform(0.3, 1)
                if R.random() < 0.3: E[min(L - 1, y0 + (w if top else 2) + 2):, max(0, x0 + w // 3):max(0, x0 + w // 3 + 1)] = 0.7
        dens = pnoise(256, 4, seed + q, 2)[10]
        for _ in range(70):
            x = R.randrange(S); d = float(dens[x // 4]); w = R.randint(8, 40)
            h = int(min(L - 8, (20 + 200 * d ** 1.6) * R.uniform(0.4, 1.2)))
            top = R.choice([0, 0, 1, 2, 3]); v = R.uniform(0.3, 1)
            put(x, w, h, top, v)
            if top == 0 and h > 80:
                put(x + w // 4, max(4, w // 2), min(L - 4, h + R.randint(8, 30)), R.choice([0, 1]), v)
                if R.random() < 0.5: put(x + w // 2, 2, min(L - 2, h + 60), 0, v)
        for _ in range(3):
            x = R.randrange(S); w = R.randint(50, 110); put(x, w, R.randint(150, 240), R.choice([1, 3, 2]), 0.9)
        A[L - 6:] = 1
        out[q * L:(q + 1) * L] = np.dstack([A, E * A, V * A])
    return out


if __name__ == '__main__':
    os.makedirs(D, exist_ok=True)
    for name, f in dict(circuit=circuit, cells=cells, glyphs=glyphs, tissue=organic, clouds=clouds, cracks=cracks, waves=waves, c2_panels=panels, c2_strata=strata, c2_skyline=skyline).items():
        if len(sys.argv) > 1 and name not in sys.argv[1:]: continue
        print(name, save_img(np.clip(f(), 0, 1).astype(np.float32), f'{D}/{name}.webp', 88) // 1000, 'kB')
