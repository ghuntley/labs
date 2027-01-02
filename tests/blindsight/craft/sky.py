"""Sky textures: Big Ben's cloud decks, a tile of turbulent detail, the Milky Way and Earth.
  python sky.py [ben detail galaxy earth]
Sources (public domain): NASA/JPL/Space Science Institute PIA07782 (Cassini map of Jupiter, used only as raw
turbulence, cut up and rearranged), NASA SVS 4851 Deep Star Maps 2020, and the NASA Blue and Black Marble
derivatives kept in games/earth/data."""
import env, os, sys, math
from urllib import request
import numpy as np, cv2
from PIL import Image
from scipy import ndimage

SRC = os.path.join(env.SRC, 'nasa'); os.makedirs(SRC, exist_ok=True)
URLS = {
    'jup.jpg': 'https://assets.science.nasa.gov/content/dam/science/psd/photojournal/pia/pia07/pia07782/PIA07782.jpg',
    'milky.jpg': 'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004800/a004851/milkyway_2020_4k_gal_print.jpg',
}


def get(n):
    p = os.path.join(SRC, n)
    if not os.path.exists(p): open(p, 'wb').write(request.urlopen(request.Request(URLS[n], headers={'User-Agent': 'Mozilla/5.0'}), timeout=120).read())
    return np.asarray(Image.open(p).convert('RGB'), np.float32) / 255


def save(a, name, q=82):
    p = os.path.join(env.OUT, name); Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(p, quality=q, method=6)
    print(name, os.path.getsize(p) // 1000, 'kB', flush=True)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def n01(a, lo=0.5, hi=99.5): l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l), 0, 1)


def noise(h, w, beta=2.5, seed=0, lo=1, hi=None, stretch=1.0):
    r = np.random.default_rng(seed); F = np.fft.rfft2(r.normal(size=(h, w)))
    fy = np.fft.fftfreq(h)[:, None] * h; fx = np.fft.rfftfreq(w)[None, :] * h * stretch
    f = np.sqrt(fx ** 2 + fy ** 2); f[0, 0] = 1; amp = f ** (-beta / 2); amp[f < lo] = 0
    if hi: amp[f > hi] = 0
    o = np.fft.irfft2(F * amp, (h, w)); return ((o - o.mean()) / o.std()).astype(np.float32)


def sample(img, x, y):
    return cv2.remap(img, x.astype(np.float32), y.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)


def blurw(a, sx, sy=None):
    sy = sx if sy is None else sy; p = int(max(sx, sy) * 3) + 1
    b = np.pad(a, ((p, p), (p, p)) + ((0, 0),) * (a.ndim - 2), mode='wrap'); return cv2.GaussianBlur(b, (0, 0), sigmaX=sx, sigmaY=sy)[p:-p, p:-p]


def advect(fields, u, v, steps, dt=1.0):
    h, w = u.shape; Y, X = np.mgrid[0:h, 0:w].astype(np.float32); mx, my = X.copy(), Y.copy()
    for _ in range(steps):
        du, dv = sample(u, mx, my), sample(v, mx, my); mx -= du * dt; my -= dv * dt
    return [sample(f, mx, my) for f in fields]


def curl(psi):
    dy = (np.roll(psi, -1, 0) - np.roll(psi, 1, 0)) * 0.5; dx = (np.roll(psi, -1, 1) - np.roll(psi, 1, 1)) * 0.5
    return dy, -dx


def ben():
    W, H = 2048, 1024; R = np.random.default_rng(2082)
    src = get('jup.jpg')[:1800, :3600]; sh, sw = src.shape[:2]
    lum = src @ np.array([0.3, 0.5, 0.2], np.float32); chroma = src[..., 0] - src[..., 2]
    S2 = np.dstack([lum, chroma]).astype(np.float32)
    # cover the Great Red Spot with weather from elsewhere on the same belt
    sy, sx = np.mgrid[0:sh, 0:sw].astype(np.float32)
    spot = np.exp(-(((sx / sw - 0.365) / 0.07) ** 4 + ((sy / sh - 0.605) / 0.06) ** 4))[..., None]
    S2 = S2 * (1 - spot) + np.roll(S2, sw // 2, 1) * spot
    # a new arrangement: flipped, latitudes remapped, and each hemisphere's belts shifted apart
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    lat0 = (Y / H - 0.5) * 2
    warp_l = lat0 * 0.78 + 0.05 * np.sin(lat0 * 7 + 1) + 0.025 * np.sin(lat0 * 17)
    shift = (np.floor((warp_l + 1) * 5) * 0.37) % 1
    def take(l, off): return sample(S2, ((1 - X / W) + off) % 1 * sw, np.clip((0.5 - l * 0.5) * sh, 0, sh - 1))
    A_ = take(warp_l, 0.0); B_ = take(-warp_l * 0.9 + 0.04, 0.43)
    sel = ss(-0.3, 0.3, np.sin(lat0 * 11 + 0.7) + noise(H, W, 3, 3, 2, 10, 5) * 0.3)[..., None]
    out = A_ * (1 - sel) + B_ * sel
    L, C = out[..., 0], out[..., 1]
    # stir the joins and add storms of its own
    psi = noise(H, W, 3.0, 5, 6, 60, 2.5) * 10 + noise(H, W, 2.6, 6, 30, 160, 2.0) * 1
    storm = np.zeros((H, W), np.float32)
    for i in range(26):
        big = i < 3; r = R.uniform(34, 60) if big else R.uniform(7, 22)
        cx, cy = R.uniform(0, W), H / 2 + R.choice([-1, 1]) * R.uniform(0.08, 0.36) * H
        dx = (X - cx + W / 2) % W - W / 2; dy = (Y - cy) * 1.7; d2 = (dx * dx + dy * dy) / (r * r)
        k = np.exp(-d2).astype(np.float32); sgn = 1 if cy < H / 2 else -1
        psi += sgn * k * r * r * 0.12
        storm += k * (R.uniform(0.6, 1.0) if big or R.random() < 0.5 else -0.7)
    u, v = curl(psi)
    # zonal shear
    jet = ndimage.gaussian_filter1d(R.normal(size=H), 18); jet /= jet.std()
    u = u + jet[:, None].astype(np.float32) * 0.8
    fine = noise(H, W, 2.2, 9, 20, 300, 3.0)
    L, C, fine, storm = advect([L, C, fine, storm], u, v, 24, 1.0)
    # local contrast
    mean = blurw(L, 200, 30); det = L - mean
    prof = ndimage.gaussian_filter1d(R.normal(size=H), 22); prof /= prof.std()
    prof2 = ndimage.gaussian_filter1d(R.normal(size=H), 6); prof2 /= prof2.std()
    wob = noise(H, W, 3.2, 11, 2, 16, 3)
    yy = np.clip(Y + wob * 10 + det * 120, 0, H - 1).astype(int)
    band = prof[yy] * 0.6 + prof2[yy] * 0.25
    deck = n01(band * 0.35 + (L - L.mean()) * 7 + det * 7 + fine * 0.08 + storm * 0.7)
    lat = np.abs(Y / H - 0.5) * 2
    polar = ss(0.55, 0.9, lat)
    pn = n01(noise(H, W, 2.4, 12, 8, 200, 1.5)); deck = deck * (1 - polar) + (pn * 0.6 + 0.15) * polar
    # heat escapes through clearings in the deck
    clear = n01(-band * 0.3 + (C - C.mean()) * 8 - (L - L.mean()) * 4 - det * 5 + noise(H, W, 2.8, 13, 3, 40, 4) * 0.35)
    heat = np.clip(ss(0.5, 1.0, clear) * (1 - deck * 0.6) * 1.5 + np.clip(-storm, 0, 1) * 0.8, 0, 1) * (1 - polar * 0.8)
    heat = blurw(heat.astype(np.float32), 1.2)
    haze = n01(noise(H, W, 3.0, 14, 4, 80, 6) + det * 4) * ss(0.9, 0.4, lat)
    haze = np.clip(ss(0.45, 1, haze) * 0.8 + np.clip(storm, 0, 1) * 0.5, 0, 1)
    img = np.dstack([deck, heat, haze]).astype(np.float32)
    save(img, 'ben.webp', 84)
    prev = np.dstack([0.1 + deck * 0.5 + heat * 0.6, 0.03 + deck * 0.2 + heat * 0.15, 0.02 + deck * 0.12])
    Image.fromarray((np.clip(prev, 0, 1) * 255).astype(np.uint8)).save(env.WORK + '/ben.jpg')


def detail():
    """Tileable sheared turbulence for close views of the clouds."""
    N = 512
    psi = noise(N, N, 3.0, 21, 3, 40, 2.0) * 14 + noise(N, N, 2.6, 22, 12, 80, 1.5) * 2
    u, v = curl(psi)
    a = noise(N, N, 2.2, 23, 4, 200, 3); b = noise(N, N, 2.0, 24, 8, 200, 1.5); c = 1 - np.abs(noise(N, N, 2.4, 25, 4, 120, 2.5))
    a, b, c = advect([a, b, c], u, v, 20)
    save(np.dstack([n01(a), n01(b), n01(c)]), 'swirl.webp', 80)


def galaxy():
    g = get('milky.jpg'); g = cv2.resize(g, (2048, 1024), interpolation=cv2.INTER_AREA)
    # keep only the band; the rest of the sky is black
    H = g.shape[0]; y = np.abs(np.arange(H) / H - 0.5) * 2
    g = np.clip(g - 0.02, 0, 1) * ss(0.5, 0.2, y)[:, None, None]
    save(g[256:768], 'galaxy.webp', 85)


def earth():
    E = os.path.join(env.REPO, 'games/earth/data')
    ld = lambda n, m='RGB', s=(1024, 512): np.asarray(Image.open(f'{E}/{n}.webp').convert(m).resize(s, Image.LANCZOS), np.float32) / 255
    save(ld('color'), 'earth.webp', 85)
    cl = ld('clouds', 'L'); night = ld('night', 'L'); mask = ld('mask')
    print('mask means', mask.reshape(-1, 3).mean(0), 'night', night.max(), 'cloud', cl.mean())
    np.save(env.WORK + '/emask.npy', mask)
    sea = mask[..., 0]
    save(np.dstack([cl, np.clip(night * 1.6, 0, 1), sea]), 'earth2.webp', 82)


if __name__ == '__main__':
    for n in sys.argv[1:] or ['ben', 'detail', 'galaxy', 'earth']: globals()[n]()
