"""Test scenes for the renderer. They bake into /tmp and are viewed through bench.js.
    python tests/gravitys-rainbow/art/gfx/scenes.py [street grove hall tunnel] [--full]
"""
import os, sys, math, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); PIPE = os.path.join(HERE, '..', 'pipe')
sys.path.insert(0, PIPE)
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
from common import WORK, rnd
from scene import Scene, xf

OUT = os.environ.get('GR_BENCH', '/tmp/gr/bench')


# ------------------------------------------------------------ geometry helpers
def grid(S, mat, o, u, v, nu, nv, f=None, uvk=1.0, C=None, **x):
    """Subdivided quad; f(P) -> P displaces it."""
    o, u, v = (np.asarray(a, float) for a in (o, u, v))
    a, b = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
    P = o + a[..., None] * u + b[..., None] * v
    if f: P = f(P)
    du = np.gradient(P, axis=1); dv = np.gradient(P, axis=0); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
    lu, lv = np.linalg.norm(u), np.linalg.norm(v)
    UV = np.stack([a * lu * uvk, (1 - b) * lv * uvk], -1)
    i = np.arange((nu + 1) * (nv + 1)).reshape(nv + 1, nu + 1)
    q = i[:-1, :-1].ravel(); I = np.r_[np.c_[q, q + 1, q + nu + 2], np.c_[q, q + nu + 2, q + nu + 1]]
    P = P.reshape(-1, 3)
    S.mesh(mat, P, N.reshape(-1, 3), UV.reshape(-1, 2), I, C=C(P) if C else None, **x)


def cyl(S, mat, c, r, h, r2=None, n=20, caps=True, **x):
    c = np.asarray(c, float); r2 = r if r2 is None else r2
    t = np.linspace(0, 2 * np.pi, n + 1); cs, sn = np.cos(t), np.sin(t)
    P = np.r_[np.c_[cs * r, np.zeros(n + 1), -sn * r], np.c_[cs * r2, np.full(n + 1, h), -sn * r2]] + c
    k = (r - r2) / h; N = np.c_[cs, np.full(n + 1, k), -sn]; N /= np.linalg.norm(N, axis=1, keepdims=True); N = np.r_[N, N]
    UV = np.r_[np.c_[t * r, np.full(n + 1, h)], np.c_[t * r, np.zeros(n + 1)]]
    i = np.arange(n); I = np.r_[np.c_[i, i + 1, i + n + 2], np.c_[i, i + n + 2, i + n + 1]]
    if caps:
        o = len(P); P = np.r_[P, [c + [0, h, 0]], np.c_[cs * r2, np.full(n + 1, h), -sn * r2] + c]; N = np.r_[N, np.tile([0, 1, 0], (n + 2, 1))]
        UV = np.r_[UV, [[0, 0]], np.c_[cs * r2, sn * r2]]; I = np.r_[I, np.c_[np.full(n, o), o + 1 + i, o + 2 + i]]
    S.mesh(mat, P, N, UV, I, **x)


def ball(S, mat, c, r, n=24, sy=1.0, **x):
    c = np.asarray(c, float); m = n // 2
    th, ph = np.meshgrid(np.linspace(0, np.pi, m + 1), np.linspace(0, 2 * np.pi, n + 1), indexing='ij')
    N = np.stack([np.sin(th) * np.cos(ph), np.cos(th), -np.sin(th) * np.sin(ph)], -1).reshape(-1, 3)
    P = c + N * [r, r * sy, r]; UV = np.stack([ph / (2 * np.pi) * 2, th / np.pi], -1).reshape(-1, 2)
    i = np.arange((m + 1) * (n + 1)).reshape(m + 1, n + 1)[:-1, :-1].ravel()
    S.mesh(mat, P, N, UV, np.r_[np.c_[i, i + n + 1, i + n + 2], np.c_[i, i + n + 2, i + 1]], **x)


def cards(S, mat, centre, rad, count, size, seed, flat=False, **x):
    """A clump of leaf cards with outward normals."""
    R = rnd(seed); centre = np.asarray(centre, float); P, N, UV, I = [], [], [], []
    for k in range(count):
        d = R.normal(size=3); d /= np.linalg.norm(d)
        if flat: d[1] = abs(d[1]) * 0.5
        p = centre + d * np.asarray(rad) * R.uniform(0.55, 1.0)
        f = d + R.normal(size=3) * 0.6; f /= np.linalg.norm(f)
        u = np.cross(f, [0, 1, 0.01]); u /= np.linalg.norm(u); v = np.cross(f, u); s = size * R.uniform(0.7, 1.3) / 2
        o = len(P)
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            q = p + u * a * s + v * b * s; P.append(q); n = (q - centre) / np.asarray(rad) + [0, 0.5, 0]; N.append(n / np.linalg.norm(n)); UV.append([(a + 1) / 2, (1 - b) / 2])
        I += [[o, o + 1, o + 2], [o, o + 2, o + 3]]
    S.mesh(mat, P, N, UV, I, **x)


def tuft(S, mat, p, w, h, yaw, **x):
    P, N, UV, I = [], [], [], []
    for k in range(3):
        a = yaw + k * np.pi / 3; u = np.array([np.cos(a), 0, np.sin(a)]) * w / 2; o = len(P); p = np.asarray(p, float)
        P += [p - u, p + u, p + u + [0, h, 0], p - u + [0, h, 0]]; N += [[0, 1, 0]] * 4; UV += [[0, 1], [1, 1], [1, 0], [0, 0]]; I += [[o, o + 1, o + 2], [o, o + 2, o + 3]]
    S.mesh(mat, P, N, UV, I, **x)


# ------------------------------------------------------------ generated textures
def tex(name, fn):
    d = f'{WORK}/benchtex'; os.makedirs(d, exist_ok=True); p = f'{d}/{name}.png'
    if not os.path.exists(p): fn().save(p)
    return p


def bleed(im, col):
    a = np.asarray(im).astype(np.float32); m = a[..., 3:] / 255
    a[..., :3] = np.where(m > 0.5, a[..., :3], np.array(col, np.float32)); return Image.fromarray(a.astype(np.uint8))


def leaves():
    R = rnd('leaves'); im = Image.new('RGBA', (512, 512)); d = ImageDraw.Draw(im)
    for _ in range(9):
        a = R.uniform(0, 6.28); d.line([(256, 256), (256 + 200 * math.cos(a), 256 + 200 * math.sin(a))], fill=(70, 55, 35, 255), width=5)
    for _ in range(170):
        r = 215 * math.sqrt(R.uniform()); a = R.uniform(0, 6.28); cx, cy = 256 + r * math.cos(a), 256 + r * math.sin(a)
        L, W, t = R.uniform(22, 40), R.uniform(10, 16), R.uniform(0, 6.28); g = R.uniform(0.7, 1.25)
        pts = [(cx + math.cos(t) * L * math.cos(s) - math.sin(t) * W * math.sin(s) * abs(math.sin(s)) ** 0.3, cy + math.sin(t) * L * math.cos(s) + math.cos(t) * W * math.sin(s)) for s in np.linspace(0, 6.28, 14)]
        d.polygon(pts, fill=(int(62 * g), int(92 * g), int(34 * g), 255)); d.line([pts[0], pts[7]], fill=(int(90 * g), int(115 * g), int(50 * g), 255), width=2)
    return bleed(im, (62, 92, 34))


def grass():
    R = rnd('grass'); im = Image.new('RGBA', (512, 512)); d = ImageDraw.Draw(im)
    for _ in range(90):
        x = R.uniform(90, 420); h = R.uniform(180, 480); lean = R.uniform(-120, 120); w = R.uniform(5, 11); g = R.uniform(0.7, 1.3)
        c = (int(min(255, 95 * g)), int(min(255, 110 * g)), int(48 * g), 255)
        L = [(x + lean * t * t - w * (1 - t), 512 - h * t) for t in np.linspace(0, 1, 8)]; Rr = [(x + lean * t * t + w * (1 - t), 512 - h * t) for t in np.linspace(1, 0, 8)]
        d.polygon(L + Rr, fill=c)
    a = np.asarray(bleed(im, (95, 110, 48))).astype(np.float32); a[..., :3] *= np.linspace(1.15, 0.45, 512)[:, None, None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def stain():
    R = rnd('stain'); n = cv2.GaussianBlur(R.random((256, 256)).astype(np.float32), (0, 0), 9); n = (n - n.mean()) / n.std()
    y, x = np.mgrid[-1:1:256j, -1:1:256j]; a = np.clip((1 - np.hypot(x, y)) * 2 + n * 0.5 - 0.6, 0, 1) * 0.8
    return Image.fromarray(np.dstack([np.full((256, 256, 3), [40, 32, 24]), a * 255]).astype(np.uint8))


def poster():
    im = Image.new('RGBA', (256, 384), (0, 0, 0, 0)); d = ImageDraw.Draw(im); d.rectangle([8, 8, 248, 376], fill=(205, 190, 150, 255))
    d.rectangle([24, 24, 232, 110], fill=(170, 30, 25, 255))
    for i in range(9): d.rectangle([30, 140 + i * 24, 226 - (i * 37) % 80, 150 + i * 24], fill=(40, 40, 45, 255))
    return im


def stripes():
    x = (np.arange(256) // 32) % 2; a = np.where(x[None, :, None] == 0, np.array([150, 40, 35]), np.array([215, 205, 180])) * np.ones((64, 1, 1))
    return Image.fromarray(a.astype(np.uint8))


def layout(w): return {'walk': [w], 'block': [], 'marks': {'start': [(w[0] + w[2]) / 2, 0, w[3] - 1, 3.14]}}


# ------------------------------------------------------------ scenes
def street():
    S = Scene('street', layout=layout([-5, -24, 5, 8]), sky={'hdri': 'qwantani_night_puresky', 'power': 0.6, 'tint': [0.6, 0.75, 1.2]},
              sun={'elevation': 35, 'azimuth': 160, 'color': '#8fa8ff', 'power': 0.12}, texsize=1024,
              look={'fog': {'color': [0.03, 0.04, 0.06], 'density': 0.02, 'height': 8}, 'vol': {'density': 0.03}},
              reflections=[{'pos': [0, 1.6, 2], 'box': [-5, 0, -30, 5, 12, 12]}, {'pos': [0, 1.6, -14], 'box': [-5, 0, -30, 5, 12, 12]}],
              fx=[{'weather': 'rain', 'k': 0.6}])
    road = S.mat('road', ph='cobblestone_floor_04', depth=0.04, wet=0.8, rain=0.7, macro=0.6)
    walk = S.mat('walk', ph='concrete_pavement', depth=0.015, wet=0.6, rain=0.5, dirt=0.4)
    brick = S.mat('brick', ph='red_brick_03', depth=0.03, dirt=0.6, wet=0.35, macro=0.5)
    brick2 = S.mat('brick2', ph='brick_wall_006', depth=0.03, dirt=0.5, wet=0.3)
    stucco = S.mat('stucco', ph='worn_plaster_wall', dirt=0.6, wet=0.3, macro=0.6)
    stone = S.mat('stone', ph='concrete_wall_004', dirt=0.5, wear=0.5)
    iron = S.mat('iron', color='#1c1e20', rough=0.45, metal=0.8, wear=0.6, imperf=0.6)
    red = S.mat('red', color='#a3140e', rough=0.35, clearcoat=0.6, wear=0.4, wearColor='#555555', wearMetal=1)
    wood = S.mat('wood', ph='green_metal_rust', wear=0.5)
    glass = S.mat('glass', kind='glass', color='#c8d4d0', opacity=0.12, imperf=0.6, rain=0.6)
    win = S.mat('win', color='#ffcc88', emit=2600, glow=3)
    win2 = S.mat('win2', color='#ffcc88', emit=3200, glow=1.5, flicker=0.6)
    bulb = S.mat('bulb', color='#ffffff', emit=2400, glow=20)
    inside = S.mat('inside', ph='wood_planks', size=512)
    S.quad(road, (-3.6, 0, 12), (7.2, 0, 0), (0, 0, -44))
    for s in (-1, 1):
        x0, x1 = sorted((s * 3.6, s * 5.2)); S.box(walk, (x0, -0.1, -32), (x1, 0.12, 12))
    R = rnd('street'); z = 12
    for s in (-1, 1):
        z = 12; k = 0
        while z > -30:
            w = R.uniform(5, 8); h = R.uniform(7, 11); m = [brick, stucco, brick2][(k + (s > 0)) % 3]; z0 = z - w
            def B(mm, a, b, y0, y1, d0, d1, **kw):
                xa, xb = sorted((s * (5.2 + d0), s * (5.2 + d1))); S.box(mm, (xa, y0, a), (xb, y1, b), **kw)
            # ground floor with a shop opening
            B(m, z0, z0 + 1, 0, 3.2, 0, 0.3); B(m, z - 1, z, 0, 3.2, 0, 0.3); B(m, z0 + 1, z - 1, 2.6, 3.2, 0, 0.3); B(stone, z0 + 1, z - 1, 0, 0.6, 0, 0.3)
            B(m, z0, z, 3.2, h, 0, 0.3); B(stone, z0, z, 3.1, 3.4, -0.15, 0.3); B(stone, z0, z, h, h + 0.3, -0.25, 0.3)
            lit = R.uniform() < 0.6
            B(inside, z0 + 1, z - 1, 0.6, 2.6, 1.5, 1.6); B(inside, z0 + 1, z - 1, 2.6, 2.7, 0.3, 1.6); B(inside, z0 + 1, z - 1, 0.5, 0.6, 0.3, 1.6)
            B(inside, z0 + 0.9, z0 + 1, 0.6, 2.6, 0.3, 1.6); B(inside, z - 1, z - 0.9, 0.6, 2.6, 0.3, 1.6)
            for i in range(4): ball(S, [red, wood, stone, inside][i], (s * 6.0, 0.85, z0 + 1.5 + i * (w - 3) / 3), 0.22)
            S.quad(glass, (s * 5.35, 0.6, z - 1 if s < 0 else z0 + 1), (0, 0, (w - 2) * s), (0, 2, 0))
            B(wood, (z0 + z) / 2 - 0.04, (z0 + z) / 2 + 0.04, 0.6, 2.6, 0.1, 0.2)
            if lit: S.light('point', pos=(s * 6.0, 2.3, (z0 + z) / 2), color=2700, power=2.5, live=True, range=10)
            for fy in np.arange(4.2, h - 1.8, 3):
                for fz in np.arange(z0 + 0.8, z - 1.5, 2.2):
                    on = R.uniform()
                    B(win if on < 0.3 else win2 if on < 0.38 else iron, fz, fz + 1.1, fy, fy + 1.6, -0.02, 0.05, cast=0)
                    B(stone, fz - 0.1, fz + 1.2, fy - 0.12, fy, -0.1, 0.1)
            z = z0; k += 1
    S.box(brick2, (-8, 0, -33), (8, 12, -32))
    for i, zz in enumerate((4, -6, -16, -26)):
        s = 1 if i % 2 else -1; x = s * 3.9
        cyl(S, iron, (x, 0.12, zz), 0.08, 3.8, 0.05); cyl(S, iron, (x, 0.12, zz), 0.14, 0.6, 0.1)
        S.box(iron, (min(x, x - s * 0.7), 3.85, zz - 0.03), (max(x, x - s * 0.7), 3.9, zz + 0.03))
        cyl(S, iron, (x - s * 0.7, 3.75, zz), 0.25, 0.12, 0.05); ball(S, bulb, (x - s * 0.7, 3.68, zz), 0.09, cast=0, bake='none')
        S.light('spot', pos=(x - s * 0.7, 3.55, zz), at=(x - s * 0.9, 0, zz), cone=120, inner=50, color=2300, power=40, live=True, range=16)
        S.light('point', pos=(x - s * 0.7, 3.55, zz), color=2300, power=3, range=8)
    cyl(S, red, (-4.1, 0.12, 0.5), 0.28, 1.3); ball(S, red, (-4.1, 1.42, 0.5), 0.3, sy=0.4)
    S.model('wine_barrel_01', (4.5, 0.12, -3)); S.model('wine_barrel_01', (4.6, 0.12, -3.8), yaw=1)
    S.model('wooden_crate_01', (4.4, 0.12, 6)); S.model('wooden_crate_02', (-4.5, 0.12, -9), yaw=0.3)
    S.model('painted_wooden_bench', (-4.7, 0.12, -3), yaw=1.57)
    dec = S.mat('poster', kind='decal', map_c=tex('poster', poster))
    S.mesh(dec, [(-5.19, 1.2, 1.2), (-5.19, 1.2, 0.5), (-5.19, 2.25, 0.5), (-5.19, 2.25, 1.2)], [[1, 0, 0]] * 4, [[0, 1], [1, 1], [1, 0], [0, 0]], [[0, 1, 2], [0, 2, 3]])
    S.shot('a', (1.5, 1.65, 8), (-1, 1.6, -10)); S.shot('b', (-2.5, 1.2, 3.5), (-4.5, 1.2, 0)); S.shot('c', (0, 0.6, -1), (1, 0.8, -12), 55); S.shot('d', (2.5, 1.6, -12), (5.5, 1.5, -15))
    return S


def grove():
    S = Scene('grove', layout=layout([-14, -14, 14, 10]), sky={'hdri': 'kloofendal_38d_partly_cloudy_puresky'},
              sun={'elevation': 24, 'azimuth': 200, 'color': 4800, 'power': 4}, texsize=1024, volume=[-16, -1, -16, 16, 8, 16],
              look={'fog': {'color': [0.75, 0.8, 0.9], 'density': 0.006, 'height': 20}, 'vol': {'density': 0.012}},
              water={'level': -0.5, 'shallow': [0.2, 0.45, 0.4], 'deep': [0.02, 0.1, 0.12], 'clarity': 2.5, 'waves': 0.5, 'foam': 0.6},
              reflections=[[0, 1.6, 0]], bake={'density': 10})
    ground = S.mat('ground', ph='leafy_grass', macro=1, detile=1)
    sand = S.mat('sand', ph='coast_sand_01', macro=0.8, detile=1)
    bark = S.mat('bark', ph='bark_brown_02', size=512, moss=0.5)
    leaf = S.mat('leaf', kind='foliage', map_c=tex('leaves', leaves), wind=0.6, sss=0.7, vary=0.5)
    gr = S.mat('grass', kind='foliage', map_c=tex('grass', grass), wind=1, windHeight=0.6, sss=0.6, vary=0.6, nocast=1)
    wall = S.mat('wall', ph='rustic_stone_wall', depth=0.06, moss=0.7, dirt=0.4)
    snowy = S.mat('snowy', ph='rock_wall_08', depth=0.05, snow=0.7)
    water = S.mat('water', kind='water', color='#2a6a70')
    cloth = S.mat('awning', kind='cloth', map_c=tex('stripes', stripes), tile=1.5, wind=0.5, sheen=0.6, sss=0.5)
    def hgt(P):
        x, z = P[..., 0], P[..., 2]
        y = 0.5 * np.sin(x * 0.21) * np.cos(z * 0.17) + 0.25 * np.sin(x * 0.5 + z * 0.4)
        y = y * np.clip((np.hypot(x, z) - 6) / 10, 0, 1)
        y = y - np.clip((z - 9) * 0.22, 0, 4) + np.clip((-z - 30) * 0.3, 0, 20) * (0.6 + 0.4 * np.sin(x * 0.08))
        return np.stack([x, y, z], -1)
    H = lambda x, z: float(hgt(np.array([x, 0, z], float))[1])
    grid(S, ground, (-80, 0, 8), (160, 0, 0), (0, 0, -100), 80, 50, hgt)
    grid(S, sand, (-80, 0, 40), (160, 0, 0), (0, 0, -32), 80, 32, hgt)
    S.quad(water, (-300, -0.5, 400), (600, 0, 0), (0, 0, -392))
    R = rnd('grove')
    for i, (x, z) in enumerate([(-7, -6), (-2, -11), (5, -8), (10, -2), (-11, 1), (1, -20), (-12, -16), (12, -15), (18, -24), (-20, -26), (6, -28), (-5, -30), (22, -6), (-22, -4)]):
        y = H(x, z) - 0.2; h = R.uniform(3, 4.5)
        cyl(S, bark, (x, y, z), 0.28, h + 1, 0.14, n=12, caps=False)
        cards(S, leaf, (x, y + h + 1.3, z), (2.4, 1.9, 2.4), 70, 1.7, i)
    for i in range(500):
        x, z = R.uniform(-16, 16), R.uniform(-16, 7.5)
        if abs(x) < 1.2: continue
        tuft(S, gr, (0, 0, 0), 0.9, 0.6, 0, share='tuft', M=xf((x, H(x, z) - 0.05, z), R.uniform(0, 6.28), R.uniform(0.7, 1.4)), inst=1)
    S.box(wall, (-6, -0.3, -3.3), (-2, 1.3, -2.7)); S.box(wall, (-6.2, -0.3, -3.5), (-5.4, 2.4, -2.5))
    S.box(snowy, (3, -0.3, 2), (5, 1.0, 3)); S.box(snowy, (3.5, 1.0, 2.2), (4.3, 1.6, 2.8))
    for i, (x, z) in enumerate([(4, 11), (6.5, 13), (-5, 12.5), (9, 6)]):
        S.model('boulder_01', (x, H(x, z) - 0.2, z), yaw=i * 1.7, scale=1.2, tris=6000, mat={'*': {'size': 512, 'moss': 0.3}})
    for i in range(8): S.model('fern_02', (R.uniform(-8, 8), 0, R.uniform(-8, -4)), yaw=i, scale=1.5, mat={'*': {'size': 512, 'kind': 'foliage', 'wind': 0.6}})
    for dx in (0, 3):
        for dz in (0, 2.5): cyl(S, bark, (-9 + dx, H(-9 + dx, 3 + dz) - 0.2, 3 + dz), 0.05, 2.6, n=8)
    y0 = H(-7.5, 4) + 2.3
    grid(S, cloth, (-9, y0, 5.5), (3, 0, 0), (0, 0.3, -2.5), 12, 10, lambda P: P - np.stack([0 * P[..., 0], 0.2 * np.sin((P[..., 0] + 9) / 3 * np.pi), 0 * P[..., 0]], -1))
    S.shot('a', (1, 1.7, 7), (-1.5, 2.2, -10)); S.shot('b', (-2.5, 1.5, -0.5), (-4.5, 1.0, -3)); S.shot('c', (0, 2.2, 5), (3, -0.5, 20)); S.shot('d', (2, 1.8, 5), (4, 0.8, 2.5)); S.shot('e', (-5, 1.7, 8), (-8, 1.8, 4))
    return S


def hall():
    S = Scene('hall', layout=layout([-6, -8, 6, 8]), sky={'hdri': 'kloofendal_48d_partly_cloudy_puresky'}, sun={'elevation': 30, 'azimuth': 250, 'color': 5000, 'power': 4},
              texsize=1024, volume=[-6.5, 0, -8.5, 12, 5, 8.5], height=5,
              reflections=[{'pos': [0, 1.6, 0], 'box': [-6, 0, -8, 6, 5, 8]}, {'pos': [9, 1.6, 0], 'box': [6.3, 0, -3, 12, 3.2, 3]}],
              look={'vol': {'density': 0.025}})
    floor = S.mat('floor', ph='marble_01', rough=0.35, imperf=0.8, clearcoat=0.3, macro=0.4)
    wall = S.mat('wall', ph='painted_plaster_wall', color='#c9bba5', dirt=0.5, macro=0.6, wear=0.4)
    panel = S.mat('panel', ph='dark_wooden_planks', depth=0.01, imperf=0.5, wear=0.5)
    ceil = S.mat('ceil', ph='white_plaster_02', dirt=0.3)
    brass = S.mat('brass', color='#c8a050', rough=0.3, metal=1, imperf=0.8, wear=0.5, dirt=0.3)
    chrome = S.mat('chrome', color='#d0d0d0', rough=0.12, metal=1, imperf=0.5)
    velvet = S.mat('velvet', kind='cloth', ph='velour_velvet', color='#8a1a20', sheen=1, wind=0.15)
    shade = S.mat('shade', color='#e8c890', sss=0.9, emit=2700, glow=1.2, two=1)
    wax = S.mat('wax', color='#e8dcc0', rough=0.4, sss=1)
    flame = S.mat('flame', color='#ffcc88', emit=2000, glow=15, flicker=1)
    glass = S.mat('glass', kind='glass', color='#d8e4e0', opacity=0.08, imperf=0.5)
    frost = S.mat('frost', kind='glass', color='#e0e8e8', opacity=0.3, frost=0.7)
    concrete = S.mat('concrete', ph='concrete_wall_006', depth=0.02, dirt=0.7, wet=0.2)
    cfloor = S.mat('cfloor', ph='concrete_floor_worn_001', depth=0.01, wet=0.5, dirt=0.5)
    S.box(floor, (-6, -0.2, -8), (6, 0, 8)); S.box(ceil, (-6, 5, -8), (6, 5.2, 8))
    S.box(wall, (-6, 0, -8.3), (6, 5, -8)); S.box(wall, (-6, 0, 8), (6, 5, 8.3))
    # west wall with three tall windows
    S.box(wall, (-6.3, 0, -8), (-6, 1, 8)); S.box(wall, (-6.3, 4, -8), (-6, 5, 8))
    for a, b in ((-8, -5.8), (-4.2, -0.8), (0.8, 4.2), (5.8, 8)): S.box(wall, (-6.3, 1, a), (-6, 4, b))
    for zc in (-5, 0, 5):
        S.box(panel, (-6.2, 1, zc - 0.03), (-6.1, 4, zc + 0.03)); S.box(panel, (-6.2, 2.5, zc - 0.8), (-6.1, 2.56, zc + 0.8))
        S.quad(glass, (-6.15, 1, zc + 0.8), (0, 0, -1.6), (0, 3, 0))
        for s in (-1, 1):
            grid(S, velvet, (-5.85, 0.1, zc + s * 1.1 + 0.35), (0, 0, -0.7), (0, 4.3, 0), 16, 8, lambda P: P + np.stack([0.06 * np.sin(P[..., 2] * 28), 0 * P[..., 0], 0 * P[..., 0]], -1))
    S.box(wall, (6, 0, -8), (6.3, 5, -1)); S.box(wall, (6, 0, 1), (6.3, 5, 8)); S.box(wall, (6, 2.6, -1), (6.3, 5, 1))
    S.box(panel, (-6, 0, -8), (6, 1.1, -7.95)); S.box(panel, (-6, 0, 7.95), (6, 1.1, 8)); S.box(panel, (-6, 0, -8), (-5.95, 1.0, 8))
    for z in (-6, -2.5, 2.5, 6):
        for x in (-3, 3):
            cyl(S, wall, (x, 0, z), 0.3, 5, 0.26); S.box(panel, (x - 0.4, 0, z - 0.4), (x + 0.4, 0.5, z + 0.4)); S.box(ceil, (x - 0.42, 4.7, z - 0.42), (x + 0.42, 5, z + 0.42))
    for z in (-4.2, 0, 4.2):
        cyl(S, brass, (0, 3.8, z), 0.02, 1.2, n=8); cyl(S, brass, (0, 3.7, z), 0.7, 0.05, n=24)
        for k in range(6):
            a = k * np.pi / 3; p = (0.65 * math.cos(a), 3.75, z + 0.65 * math.sin(a)); cyl(S, wax, p, 0.03, 0.18, n=8); ball(S, flame, (p[0], 4.0, p[2]), 0.03, n=8, sy=1.8, cast=0, bake='none')
        S.light('point', pos=(0, 4.1, z), color=2500, power=10, radius=0.4, live=True, range=14)
    for x in (-4, 4):
        for z in (-7.6, 7.6):
            cyl(S, shade, (x, 2.2, z), 0.2, 0.3, 0.12, caps=False, cast=0); S.light('point', pos=(x, 2.3, z * 0.99), color=2700, power=3, live=True, range=8)
    # material row
    S.model('round_wooden_table_01', (0, 0, -1.5)); S.model('sofa_02', (1.5, 0, -6.8)); S.model('ArmChair_01', (-1.8, 0, -5.5), yaw=0.8)
    S.model('wooden_bookshelf_worn', (4.5, 0, -7.6)); S.model('vintage_grandfather_clock_01', (5.6, 0, -4), yaw=-1.57)
    for i, m in enumerate((brass, chrome, wax, glass, frost)):
        S.box(panel, (-2.2 + i - 0.25, 0, 2.75), (-2.2 + i + 0.25, 0.9, 3.25)); ball(S, m, (-2.2 + i, 1.12, 3), 0.22)
    dec = S.mat('stain', kind='decal', map_c=tex('stain', stain), rough=0.4)
    S.mesh(dec, [(1, 0.005, 1), (3, 0.005, 1), (3, 0.005, -1), (1, 0.005, -1)], [[0, 1, 0]] * 4, [[0, 1], [1, 1], [1, 0], [0, 0]], [[0, 1, 2], [0, 2, 3]])
    # side room with a real-time shadowed key light
    S.box(cfloor, (6.3, -0.2, -3), (12, 0, 3)); S.box(concrete, (6.3, 3.2, -3), (12, 3.4, 3)); S.box(concrete, (12, 0, -3), (12.3, 3.2, 3))
    S.box(concrete, (6.3, 0, -3.3), (12, 3.2, -3)); S.box(concrete, (6.3, 0, 3), (12, 3.2, 3.3))
    S.model('metal_office_desk', (10, 0, -1.5)); S.model('old_military_crate', (11, 0, 1.8), yaw=0.4); S.model('barrel_03', (8, 0, 2.3))
    S.light('point', pos=(9, 2.8, 0), color=6500, power=1.5, range=8)
    S.light('spot', pos=(8, 3.0, 1.5), at=(10.5, 0.5, -1.5), cone=70, inner=40, color=3200, power=30, range=10, bake=False, shadow=True)
    S.shot('a', (4.5, 1.7, 7), (-2, 1.8, -4)); S.shot('b', (0.5, 1.6, 5.5), (-0.3, 1.1, 3), 55); S.shot('c', (-4.5, 1.6, -6.5), (2, 1.5, 3)); S.shot('d', (6.8, 1.7, 0.3), (11, 0.8, -0.5))
    return S


def tunnel():
    L = 30
    S = Scene('tunnel', layout={**layout([-5, -L, 5, 0]), 'ride': {'tile': L, 'length': 900, 'lanes': [-3, 0, 3]}}, wrap=L, volume=[-6, 0, -L, 6, 5, 0], texsize=512,
              look={'fog': {'color': [0.01, 0.01, 0.012], 'density': 0.02}}, reflections=[[0, 1.6, -L / 2]], bake={'density': 12})
    rock = S.mat('rock', ph='concrete_wall_008', depth=0.04, dirt=0.6, macro=0.5)
    floor = S.mat('floor', ph='gravelly_sand', wet=0.4)
    steel = S.mat('steel', color='#777777', rough=0.35, metal=1)
    beam = S.mat('beam', ph='rusty_metal_02', wear=0.5)
    bulb = S.mat('bulb', color='#ffffff', emit=2600, glow=15)
    S.quad(floor, (-6, 0, 0), (12, 0, 0), (0, 0, -L))
    def arch(P):
        t = (P[..., 0] + 6) / 12 * np.pi; return np.stack([-6 * np.cos(t), 5.5 * np.sin(t) ** 0.8 + 0 * t, P[..., 2]], -1)
    grid(S, rock, (-6, 0, -L), (12, 0, 0), (0, 0, L), 24, 10, arch)
    for x in (-3, 0, 3):
        for o in (-0.7, 0.7): S.box(steel, (x + o - 0.04, 0, -L), (x + o + 0.04, 0.12, 0))
    for z in (-5, -15, -25):
        for s in (-1, 1): S.box(beam, (s * 5.2 - 0.15, 0, z - 0.15), (s * 5.2 + 0.15, 3.4, z + 0.15))
        S.box(beam, (-5.3, 3.4, z - 0.15), (5.3, 3.7, z + 0.15))
    for i, z in enumerate((-10, -20)):
        x = 2.5 if i else -2.5; ball(S, bulb, (x, 4.3, z), 0.12, cast=0, bake='none')
        S.light('point', pos=(x, 4.0, z), color=2600 if i else 5000, power=25, live=True, range=16)
    S.light('point', pos=(0, 3.5, -1), color=3000, power=8, range=10, bake=False)
    for i in range(6): S.model('wooden_crate_01', (5.0, 0, -3 - i * 4.7), yaw=i)
    S.shot('a', (0, 1.5, 0), (0, 1.4, -20), 62)
    return S


SCENES = {'street': street, 'grove': grove, 'hall': hall, 'tunnel': tunnel}
if __name__ == '__main__':
    names = [a for a in sys.argv[1:] if not a.startswith('-')] or list(SCENES)
    for n in names:
        d = SCENES[n]().save()
        subprocess.run([sys.executable, os.path.join(PIPE, 'build.py'), n, '--out', f'{OUT}/{n}'] + ([] if '--full' in sys.argv else ['--fast']), check=True)
