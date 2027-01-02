"""Surface detail for the Blender-made props, which carry no UVs.
Each layer is one kind of stuff, projected onto props in the shader (js/gfx/models.js).
Directional layers run their grain along x.
detail_n.webp stacks layers 0-7 top to bottom: normal X/Y and roughness variation.
detail_a.webp stacks the matching albedo variation (R, 0.5 means no change) and height (G, 1 = the surface plane).
assets/props/grain_n.webp and grain_a.webp hold layers 8-15 the same way."""
import json, os
import numpy as np, cv2
from PIL import Image
from textures import get, img, save, nrm, fbm, cells, SRC, OUT
from relief import integrate, shape, blur

S = 512
OUT2 = os.path.join(OUT, '..', 'props')
yy, xx = (np.mgrid[0:S, 0:S] + .5) / S


def streak(seed, along=3, across=60, lo=0):
    """Noise stretched along x."""
    rng = np.random.default_rng(seed)
    f = np.fft.fftfreq(S) * S; fx, fy = np.meshgrid(f, f)
    amp = np.exp(-(fx / along) ** 2) / (1 + (np.abs(fy) / across) ** 2); amp[np.abs(fy) < lo] = 0
    z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real
    return z / z.std()


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def brushed():
    z = streak(5, 3, 60, 8); smudge = fbm(S, 6, 2.4, 3)
    return z, z * .075, z * .5 + smudge


def paint():
    # orange peel of sprayed enamel with faint handling marks
    peel = fbm(S, 21, 1.2, 40); broad = fbm(S, 22, 2.6, 2)
    return broad * .6 + peel * .4, peel * .08 + broad * .3, broad + peel * .3


def weave():
    # plain-woven upholstery with slubs
    N = 64; u, v = xx * N, yy * N; i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u % 1 - .5, v % 1 - .5
    over = (i + j) % 2 == 0
    warp = np.cos(fu * np.pi) * (.6 + .4 * np.cos(fv * np.pi)); weft = np.cos(fv * np.pi) * (.6 + .4 * np.cos(fu * np.pi))
    h = np.where(over, warp, weft)
    rng = np.random.default_rng(3); tv, th = rng.normal(0, 1, N), rng.normal(0, 1, N)
    tone = np.where(over, tv[i], th[j])
    slub = streak(8, 6, 50) * .6 + streak(9, 6, 50).T * .6
    return h * 1.6 + tone * .25 + slub * .25 + fbm(S, 4, 2.4, 2) * .25, h * 1.2 + slub * .2, slub


def folds():
    # soft creases in cloth and leather: long wandering ridges
    w1, w2 = fbm(S, 31, 2.8, 2), fbm(S, 32, 2.8, 2)
    a = streak(33, 1.2, 4); b = streak(34, 1.5, 5)
    def warp(z, k):
        mx = ((xx + w1 * k) * S).astype(np.float32); my = ((yy + w2 * k) * S).astype(np.float32)
        return cv2.remap(z.astype(np.float32), mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    a = warp(a, .025); b = warp(np.roll(b, 100, 0).T.copy(), .03)
    mask = ss(.0, 1.2, fbm(S, 35, 3, 2)); mask2 = ss(.4, 1.4, fbm(S, 37, 3, 2))
    r1 = -np.exp(-(a * 2.5) ** 2); r2 = -np.exp(-(b * 2.5) ** 2)
    h = r1 * mask + r2 * mask2 * .6 + fbm(S, 36, 3.6, 2) * .25
    h = blur(h.astype(np.float32), 5)
    return h, h * 6, -h


def cast():
    # hammered and pitted cast metal
    d, e = cells(S, 160, 41); d2, _ = cells(S, 900, 42)
    pits = ss(.25, 0, d2) * ss(0, 1, fbm(S, 43, 2, 6))
    broad = fbm(S, 44, 2.4, 3)
    h = blur((np.minimum(d, 1) ** 1.5).astype(np.float32), 2) - pits * .8 + broad * .3 + fbm(S, 45, 1.2, 30) * .05
    return broad + h * .6 - pits, h * 1.2, broad * .8 + pits


def brocade():
    # a lozenge-and-rosette damask
    N = 4; u, v = (xx * N) % 1 - .5, (yy * N) % 1 - .5
    u2, v2 = (xx * N + .5) % 1 - .5, (yy * N + .5) % 1 - .5
    r = np.hypot(u, v); a = np.arctan2(v, u)
    petal = ss(.02, -.02, r - (.2 + .06 * np.cos(a * 8)))
    core = ss(.1, .08, r) - ss(.06, .04, r)
    ring = ss(.025, .0, np.abs(r - .33))
    r2 = np.hypot(u2, v2); a2 = np.arctan2(v2, u2)
    small = ss(.02, -.02, r2 - (.1 + .05 * np.cos(a2 * 4)))
    dia = ss(.02, 0, np.abs(np.abs(u) + np.abs(v) - .5))
    m = np.clip(petal - core + ring * .8 + small + dia * .6, 0, 1)
    m = blur(m.astype(np.float32), 1)
    thread = np.sin(yy * S * np.pi / 2) * .5 + np.sin(xx * S * np.pi / 2) * .5
    return m * 2 + thread * .15 + fbm(S, 51, 2.4, 2) * .4, m * 2.5 + thread * .2, -m * 2


def hull():
    # welded ship plating. x runs along the hull, y runs down.
    rng = np.random.default_rng(61); rows, cols = 8, 3
    row = np.floor(yy * rows).astype(int); u = xx * cols + (row % 2) * .5 + row * .17
    col = np.floor(u).astype(int) % cols
    tone = rng.normal(0, 1, (rows, cols))[row, col]
    dv = np.minimum(yy * rows % 1, 1 - yy * rows % 1) * S / rows; du = np.minimum(u % 1, 1 - u % 1) * S / cols
    seam = ss(2.2, .3, np.minimum(du, dv))
    dish = np.sin((yy * rows % 1) * np.pi) * np.sin((u % 1) * np.pi)
    drip = streak(62, 2.5, 45).T; drip2 = streak(63, 5, 90).T
    rust = ss(.9, 2.2, drip + drip2 * .4) * (.4 + .6 * (yy * rows % 1 < .8))
    rust = np.clip(rust + ss(.8, 2, fbm(S, 64, 2.2, 4)) * .5, 0, 1)
    a = tone * .4 - seam * 1.6 - rust * 1.3 + fbm(S, 65, 2.2, 3) * .4
    return a, -seam * 1.5 - dish * 2 + rust * .3, rust * 2 + tone * .4


def panels():
    # riveted sheet panels, each set a little off true
    rng = np.random.default_rng(71); nx, ny = 4, 4
    u, v = xx * nx, yy * ny; i, j = np.floor(u).astype(int), np.floor(v).astype(int); fu, fv = u % 1, v % 1
    tone = rng.normal(0, 1, (ny, nx))[j, i]
    d = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) * S / nx
    seam = ss(2.5, .5, d)
    k = 8; ru, rv = (fu * k) % 1 - .5, (fv * k) % 1 - .5
    edge = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv))
    near = np.where(np.minimum(fu, 1 - fu) < np.minimum(fv, 1 - fv), np.hypot((edge - .06) * k, rv), np.hypot((edge - .06) * k, ru))
    rivet = ss(.16, .06, near)
    bow = np.sin(fu * np.pi) * np.sin(fv * np.pi)
    grime = fbm(S, 72, 2.4, 3)
    a = tone * .5 - seam * 2.2 + grime * .5 - rivet * .4 - ss(10, 0, d) * .4
    return a, -seam * 3 + rivet * 1.5 + bow * 3 + tone * .3, tone * .6 + grime * .6 + seam


def wicker():
    N = 16; u, v = xx * N, yy * N * 2; i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u % 1, v % 1 - .5
    ph = np.where(j % 2 == 0, 1, -1)
    over = np.sin(u * np.pi) * ph
    strand = np.sqrt(np.clip(1 - (fv * 2) ** 2, 0, 1))
    h = strand * (.6 + .4 * over)
    rng = np.random.default_rng(81); tone = rng.normal(0, 1, N * 2)[j]
    return h * 2 + tone * .4 + streak(82, 4, 80) * .3, h * 2.5, tone


def straw():
    rng = np.random.default_rng(91); K = 2; H = np.zeros((S * K, S * K), np.float32); A = np.zeros_like(H)
    for n in range(2600):
        x, y = rng.random(2) * S * K; L = rng.uniform(80, 300); a = rng.normal(0, .16) + (rng.uniform(-1, 1) if rng.random() < .12 else 0)
        t = rng.uniform(.3, 1); w = int(rng.integers(3, 7)); lev = .3 + .7 * n / 2600
        for ox in (-S * K, 0, S * K):
            for oy in (-S * K, 0, S * K):
                p = (int(x + ox), int(y + oy)); q = (int(x + ox + np.cos(a) * L), int(y + oy + np.sin(a) * L))
                if max(p[0], q[0]) < 0 or min(p[0], q[0]) > S * K or max(p[1], q[1]) < 0 or min(p[1], q[1]) > S * K: continue
                cv2.line(H, p, q, float(lev), w, cv2.LINE_AA); cv2.line(A, p, q, float(t * (.5 + .5 * lev)), w, cv2.LINE_AA)
    H = cv2.resize(H, (S, S), interpolation=cv2.INTER_AREA); A = cv2.resize(A, (S, S), interpolation=cv2.INTER_AREA)
    H = blur(H, .8)
    return A + fbm(S, 92, 2.4, 2) * .08, H * 6, -A


def endgrain():
    w = fbm(S, 101, 3.4, 1); r = np.hypot(xx - .5, yy - .5) + w * .01
    rings = np.sin(r * 190 + np.sin(r * 40) * 2) * .5 + .5; rings = rings ** 3
    ang = np.arctan2(yy - .5, xx - .5)
    crack = sum(ss(.02, 0, np.abs(np.angle(np.exp(1j * (ang - a + w * .05))))) * ss(.08, .2, r) for a in (.4, 2.3, 4.1))
    saw = streak(102, 2, 40) * .3
    return -rings + saw - crack * 3 + w * .3, -rings * .8 - crack * 4 + saw, rings


# layer: (poly haven id or generator, albedo contrast, roughness contrast, normal strength, quarter turns, keep broad)
LAYERS = [
    ('teak_veneer', .10, .08, 1.0, 0, .4),      # 1 fine wood
    (brushed, .05, .12, 1.0, 0, 1),             # 2 brushed metal
    ('rock_surface', .13, .10, 1.0, 0, 0),      # 3 stone
    (weave, .09, .06, 1.0, 0, .6),              # 4 woven cloth
    ('brown_leather', .08, .12, 1.1, 0, .3),    # 5 leather and hide
    ('concrete_wall_008', .05, .10, .5, 0, 0),  # 6 paint and plastic (shared with relief.js)
    ('rusty_metal_04', .14, .12, 1.0, 0, 0),    # 7 rust
    ('concrete_floor_02', .09, .08, 1.0, 0, 0), # 8 concrete
    ('rough_wood', .13, .10, 1.0, 1, .3),       # 9 rough timber
    ('pine_bark', .17, .08, 1.4, 1, .3),        # 10 bark
    (straw, .17, .06, 1.0, 0, .7),              # 11 straw
    (cast, .10, .16, 1.0, 0, .8),               # 12 cast metal
    (folds, .04, .08, 1.0, 0, 1),               # 13 creases
    (brocade, .12, .14, 1.0, 0, 1),             # 14 brocade
    (hull, .12, .14, 1.0, 0, 1),                # 15 hull plating
    (panels, .10, .12, 1.0, 0, 1),              # 16 sheet panels
    (wicker, .16, .06, 1.0, 0, 1),              # 17 wicker
    (endgrain, .15, .08, 1.0, 0, 1),            # 18 end grain
]


def fetch(pid, keys):
    files = json.loads(get(f'https://api.polyhaven.com/files/{pid}', f'{SRC}/{pid}.json'))
    for k in keys:
        if k in files:
            f = files[k]['1k']; f = f.get('jpg') or f.get('png'); p = f'{SRC}/{pid}_{k}' + os.path.splitext(f['url'])[1]
            get(f['url'], p); return img(p, S)


def even(x, k, keep=0):
    """Remove broad blotches, which would show the tiling, and centre on 0.5."""
    x = x.astype(np.float32); low = blur(x, S / 10)
    x = x - low * (1 - keep); x = x - x.mean(); return .5 + np.clip(x / (x.std() + 1e-6), -3, 3) * k


def layer(src, ka, kr, kn, turn, keep):
    if callable(src):
        a, h, r = src(); n = nrm(h, kn) * .5 + .5; hh = shape(h.astype(np.float32), 0, 95)
    else:
        a, n, r = fetch(src, ['Diffuse', 'diff']) @ np.float32([.3, .59, .11]), fetch(src, ['nor_gl']), fetch(src, ['Rough', 'rough', 'arm'])[..., 1]
        if turn:
            a, r, n = np.rot90(a, turn), np.rot90(r, turn), np.rot90(n, turn).copy()
            nx, ny = n[..., 0] - .5, n[..., 1] - .5; n[..., 0], n[..., 1] = .5 - ny, .5 + nx  # one turn anticlockwise
        n = n.copy(); n[..., :2] = .5 + (n[..., :2] - n[..., :2].mean((0, 1))) * kn
        hh = shape(integrate(n), 0.5, 93)
    return np.dstack([n[..., :2], even(r, kr, keep)]), np.dstack([even(a, ka, keep), hh, np.full_like(hh, .5)])


def main():
    from concurrent.futures import ThreadPoolExecutor
    os.makedirs(SRC, exist_ok=True); os.makedirs(OUT2, exist_ok=True)
    with ThreadPoolExecutor(4) as ex: L = list(ex.map(lambda l: layer(*l), LAYERS))
    N = [l[0] for l in L]; A = [l[1] for l in L]
    save(np.vstack(N[:8]), 'detail_n', 78); save(np.vstack(A[:8]), 'detail_a', 70)
    save(np.vstack(N[8:]), '../props/grain_n', 78); save(np.vstack(A[8:]), '../props/grain_a', 70)
    if os.environ.get('PREVIEW'):
        tiles = [np.dstack([a[..., 0]] * 3) for a in A] + list(N)
        tiles += [tiles[0] * 0] * ((-len(tiles)) % 6)
        sheet = np.vstack([np.hstack(tiles[i:i + 6]) for i in range(0, len(tiles), 6)])
        Image.fromarray((np.clip(sheet, 0, 1) * 255).astype(np.uint8)).resize((1536, 256 * len(tiles) // 6)).save(os.environ['PREVIEW'])


if __name__ == '__main__': main()
