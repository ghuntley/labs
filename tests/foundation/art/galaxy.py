# python3 galaxy.py <outdir> [size]
# Face-on spiral galaxy. Arm geometry matches core/galaxy.js (ARMS=4, TWIST=2.3).
# Image covers map units -120..120; +x right, +z down.
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
from noise import spectral, ss, to8, warp, norm01

out = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 2048
os.makedirs(out, exist_ok=True)
EXT, TWIST = 120.0, 2.3
rng = np.random.default_rng(1951)
S = N / 2048

lin = (np.arange(N, dtype=np.float32) + 0.5) / N * 2 * EXT - EXT
X, Z = np.meshgrid(lin, lin)
R = np.hypot(X, Z) + 1e-3
TH = np.arctan2(Z, X)

# Polar noise, stretched along the flow.
PR, PT = 1024, 2048
def polar(beta, seed, stretch, lo=2):
    return spectral(PT, beta, seed, lo=lo, aniso=(stretch, 1), m=PR)
def sample(tex, lr, ph):
    # lr in [0,1), ph in turns
    return ndimage.map_coordinates(tex, [lr * PR, (ph % 1.0) * PT], order=1, mode='grid-wrap')

L = np.log(1 + R / 12)
wob = spectral(N, 3.0, 11, lo=2)
wob2 = spectral(N, 2.6, 12, lo=6)
phase = (TH - TWIST * L) / (2 * np.pi) + wob * 0.02 + wob2 * 0.006
lr = L / np.log(1 + 175 / 12)

def arm(k, width, off=0.0, sharp=1.0):
    p = (phase * k + off) % 1.0
    d = np.minimum(p, 1 - p)
    return np.exp(-(d / width) ** 2) ** sharp

flow = sample(polar(2.4, 21, 3), lr, phase)
flow2 = sample(polar(2.0, 22, 1.8, lo=8), lr, phase)
fine = sample(polar(1.6, 23, 1.3, lo=30), lr, phase)
spur = sample(polar(2.2, 24, 2.0, lo=6), lr, phase + L * 0.35)
cart = spectral(N, 2.0, 31, lo=8)
grain = spectral(N, 1.0, 32, lo=120)

major = arm(2, 0.13)
minor = arm(2, 0.09, 0.5)
arms = np.maximum(major, minor * (0.55 + 0.3 * ss(30, 60, R)))
armsN = np.clip(arms * (0.8 + 0.5 * flow) + 0.3 * ss(0.5, 2.2, spur) * ss(15, 40, R) * ss(100, 70, R), 0, 1.6)
env = np.exp(-R / 55) * ss(118, 55, R + wob * 4)
inner = ss(6, 22, R)

# old stellar disc
disc = np.exp(-R / 26) * ss(118, 60, R) * (0.6 + 0.6 * arms + 0.1 * flow)
# young population
clump = ss(-0.6, 2.4, flow2 * 0.9 + fine * 0.6 + cart * 0.5)
young = armsN * inner * env * (0.25 + 1.8 * clump ** 1.5) * (1 + 0.3 * grain)
# bar + bulge handled separately in the renderer, a little here
bar_a = 0.5
bx = X * np.cos(bar_a) + Z * np.sin(bar_a); bz = -X * np.sin(bar_a) + Z * np.cos(bar_a)
bar = np.exp(-((bx / 16) ** 2 + (bz / 6) ** 2))
bulge = np.exp(-(R / 11) ** 1.1) * 1.8 + np.exp(-R / 3.5) * 3

# dust: lanes on the leading (inner) edge, plus feathers
dtex = sample(polar(2.2, 41, 4, lo=4), lr, phase)
dtex2 = sample(polar(2.0, 42, 2.2, lo=12), lr, phase + L * 0.2)
ridge = 1 - np.abs(dtex2) ; ridge = np.clip(ridge, 0, 1) ** 6
lane = np.maximum(arm(2, 0.07, 0.10), arm(2, 0.05, 0.58) * 0.8)
dust = (lane * (0.9 + 0.7 * dtex) + 0.55 * ss(0.4, 2.0, dtex + 0.5 * dtex2) * (0.4 + arms) + ridge * 0.5 * (0.3 + arms))
dust = np.clip(dust, 0, 2.5) * ss(4, 14, R) * ss(115, 60, R) * (0.8 + 0.3 * fine)
dust = np.clip(dust, 0, None)

def C(*c): return np.array(c, np.float32)
img = disc[..., None] * C(1.0, 0.74, 0.50) * 0.5
img += (bar * 0.5 + bulge)[..., None] * C(1.0, 0.78, 0.52)
ycol = C(0.42, 0.62, 1.0) * (1 - 0.3 * ss(60, 20, R))[..., None] + C(0.3, 0.2, 0.0) * ss(60, 20, R)[..., None]
img += young[..., None] * ycol * 1.5

# resolved clusters and HII knots
def splats(count, weight, sig, amp, pw=3):
    w = (weight * (rng.random(weight.shape) ** 0.5)).ravel()
    idx = rng.choice(w.size, count, p=(w / w.sum()).astype(np.float64))
    a = np.zeros(N * N, np.float32); np.add.at(a, idx, amp * (0.15 + rng.random(count) ** pw * 3))
    a = a.reshape(N, N)
    return ndimage.gaussian_filter(a, sig * S) * (sig * S) ** 2 * 6.28
wt = np.clip(young, 0, None) ** 2 + 1e-6
img += splats(9000, wt, 0.8, 0.5)[..., None] * C(0.7, 0.82, 1.0)
img += splats(1500, wt, 2.2, 0.35)[..., None] * C(0.55, 0.7, 1.0)
hii = splats(500, wt * ss(25, 45, R), 1.8, 0.8) + splats(120, wt * ss(25, 45, R), 5, 0.3)
img += (hii * (0.6 + 0.6 * norm01(fine)))[..., None] * C(1.0, 0.32, 0.5)
# field stars
st = np.zeros(N * N, np.float32); k = int(60000 * S * S)
np.add.at(st, rng.integers(0, N * N, k), rng.random(k) ** 6)
st = ndimage.gaussian_filter(st.reshape(N, N), 0.6) * 3
img += (st * (env * 1.5 + 0.02))[..., None] * C(1, 0.95, 0.9)

# extinction, reddening
ext = np.stack([np.exp(-dust * 1.5), np.exp(-dust * 1.9), np.exp(-dust * 2.4)], -1)
img = img * ext + (dust * env * 0.03)[..., None] * C(0.6, 0.35, 0.2)
img = np.maximum(img, 0) * ss(120, 100, R)[..., None]

# store with a reversible soft encoding: v' = v/(1+v) then gamma
enc = (img / (1 + img)) ** (1 / 2.2)
Image.fromarray(to8(enc)).save(f'{out}/galaxy.webp', quality=88, method=6)
# dust + density for layered rendering
m = np.stack([np.clip(dust / 2, 0, 1), np.clip(young, 0, 1), np.clip(disc + bulge * 0.3, 0, 1)], -1)
Image.fromarray(to8(m)).resize((512, 512), Image.LANCZOS).save(f'{out}/galaxy_m.webp', quality=85)
print({f: os.path.getsize(f'{out}/{f}') // 1024 for f in ('galaxy.webp', 'galaxy_m.webp')})
