"""A macro view of fingertips whose ridges run in one unbroken spiral. python3 fingers.py"""
import os, math
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/dark-city/assets/pictures/fingers.webp')
W, H = 1024, 768
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
rng = np.random.default_rng(7)


def noise(cell, seed):
    r = np.random.default_rng(seed); n = r.random((H // cell + 4, W // cell + 4)).astype(np.float32)
    return zoom(n, cell, order=3)[:H, :W]


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def col(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def finger(cx, cy, R, tilt, seed, light=(.45, -.75, .42)):
    c, s = math.cos(tilt), math.sin(tilt)
    u = (X - cx) * c + (Y - cy) * s; v = -(X - cx) * s + (Y - cy) * c
    # outline: a rounded tip, a slight waist at the joint
    wd = R * (.9 + .1 * ss(-R * .6, R * .6, v) + .04 * np.exp(-((v - R * .7) / (R * .6)) ** 2) - .05 * np.exp(-((v - R * 2.0) / (R * .35)) ** 2) + .12 * ss(R * 1.8, R * 3.2, v))
    tip = np.minimum(v, 0) * .85
    d = np.hypot(u, tip) - wd
    m = ss(1.5, -1.5, d)
    q = np.clip(u / wd, -1, 1); qv = np.clip(tip / wd, -1, 0)
    nz = np.sqrt(np.clip(1 - q * q - qv * qv, 0, 1))
    # spiral ridges, wandering a little and breaking here and there
    wob = (noise(90, seed) - .5) * 26 + (noise(30, seed + 1) - .5) * 5
    ru, rv = (u - R * .06), (v - R * .35) * .78
    rr = np.hypot(ru, rv) + wob * ss(0, R * .5, np.hypot(ru, rv)); th = np.arctan2(rv, ru)
    pitch = R * .046
    ph = rr / pitch * 2 * math.pi - th
    ridge = np.clip(np.sin(ph) * 1.3 + .2, -1, 1)
    brk = ss(.66, .78, noise(10, seed + 2))
    ridge = ridge * (1 - .45 * brk)
    pad = ss(R * 1.95, R * 1.6, v) * ss(1.0, .85, np.hypot(q, qv))
    pores = noise(4, seed + 3) - .5
    # creases at the joint
    cr = np.zeros_like(u)
    for k, (o, a) in enumerate(((1.98, 1), (2.1, .7), (2.2, .4))):
        cr += a * np.exp(-((v - R * o - R * .08 * q * q - 6 * np.sin(u / 37 + k)) / (R * .018)) ** 2)
    hgt = ridge * pad * 1.0 + pores * .5 - cr * 3
    hgt = gaussian_filter(hgt, .8)
    gy, gx = np.gradient(hgt)
    nx0, ny0 = q * c - qv * s, q * s + qv * c
    nx, ny = nx0 - gx * .4, ny0 - gy * .4
    L = np.array(light, np.float32); L /= np.linalg.norm(L)
    nl = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-5
    ndl = (nx * L[0] + ny * L[1] + nz * L[2]) / nl
    diff = np.clip((ndl + .2) / 1.2, 0, 1) * ss(R * 1.9, R * .5, v + wob * 2) ** 1.3
    # subsurface: red carries further round the form
    shade = np.stack([diff ** 1.1, diff ** 1.3, diff ** 1.5], -1)
    mott = noise(60, seed + 4) - .5
    base = col('#b89a7c') * (1 + mott[..., None] * np.array([.1, .16, .16], np.float32))
    flush = np.exp(-(rr / (R * .8)) ** 2)[..., None]
    base = base * (1 - flush * np.array([0, .12, .1], np.float32))
    occ = (1 - .16 * np.clip(-ridge, 0, 1) * pad - .45 * np.clip(cr, 0, 1))[..., None]
    f = base * occ * (shade * np.array([1.3, 1.25, 1.0], np.float32) + np.array([.012, .016, .014], np.float32))
    hv = L + np.array([0, 0, 1], np.float32); hv /= np.linalg.norm(hv)
    sp = np.clip((nx * hv[0] + ny * hv[1] + nz * hv[2]) / nl, 0, 1)
    f += (ss(R * 1.9, R * .5, v) * ((sp ** 40) * .3 * (.4 + .6 * np.clip(ridge, 0, 1)) + (sp ** 8) * .06))[..., None] * col('#ffe8c8')
    rim = np.clip(nx0 * .8 + ny0 * .3, 0, 1) ** 3
    f += (rim * ss(R * 1.8, R * .4, v))[..., None] * col('#4a7a70') * .25
    return f, m, d


def blur(a, r): return np.stack([gaussian_filter(a[..., i], r) for i in range(a.shape[-1])], -1) if a.ndim == 3 else gaussian_filter(a, r)


img = np.ones((H, W, 3), np.float32) * col('#060908')
for _ in range(14):  # far street lights
    x, y, r = rng.uniform(0, W), rng.uniform(0, H * .7), rng.uniform(30, 80)
    k = ss(r, r * .7, np.hypot(X - x, Y - y)) * rng.uniform(.02, .09)
    img += k[..., None] * col(rng.choice(['#e0a050', '#70a890', '#d8c8a0', '#c05030']))
img = blur(img, 10)
for cx, cy, R, tilt, seed, b, dim in ((165, 440, 150, -.13, 20, 2.5, .85), (865, 410, 150, .14, 40, 1.8, .95), (515, 320, 165, .02, 60, 0, 1)):
    f, m, d = finger(cx, cy, R, tilt, seed)
    f = f * dim
    if b: f, m = blur(f, b), blur(m, b)
    else:  # focus falls off down the finger
        k = ss(600, 800, Y)[..., None]; f = f * (1 - k) + blur(f, 6) * k; m = m * (1 - k[..., 0]) + blur(m, 6) * k[..., 0]
    img = img * (1 - .5 * ss(60, 0, d))[..., None]
    img = img * (1 - m[..., None]) + f * m[..., None]
vig = 1 - .6 * ss(.35, 1.05, np.hypot((X - W / 2) / (W / 2), (Y - H / 2) / (H / 2)))
img = img * vig[..., None] + (rng.random((H, W, 1)).astype(np.float32) - .5) * .025
img = np.clip(img, 0, 1)
Image.fromarray((img * 255).astype(np.uint8)).save(OUT, 'WEBP', quality=84, method=6)
print('fingers', os.path.getsize(OUT) // 1000, 'K')
