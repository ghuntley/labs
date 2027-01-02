# Finishes for tinted surfaces: brushed steel, polished chrome, lacquer, matte paint and wet hide.
#   python3 tests/howling-dark/art/finish.py
# Each is a seamless tile. <name>.webp is a neutral colour map that the model's tint multiplies,
# centred on 0.8 in linear light. <name>_n.webp holds normal x, normal y and roughness.
# wear.webp holds the imperfections every surface shares.
import os
import numpy as np, cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../../games/howling-dark/assets/tex')
N = 512
HEIGHT = {}


def noise(seed, lo=2, hi=64, slope=1.0, stretch=1.0):
    """Seamless band-limited noise in -1..1. `stretch` draws it out along x."""
    r = np.random.default_rng(seed)
    fy, fx = np.fft.fftfreq(N)[:, None] * N, np.fft.fftfreq(N)[None, :] * N * stretch
    f = np.sqrt(fx ** 2 + fy ** 2)
    amp = np.where((f >= lo) & (f <= hi), 1 / np.maximum(f, 1) ** slope, 0)
    a = np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N))) * amp).real
    return np.clip(a / (a.std() * 2.5), -1, 1).astype(np.float32)


def blur(a, s):
    p = int(s * 4) + 1
    return cv2.GaussianBlur(np.pad(a, p, mode='wrap'), (0, 0), s)[p:-p, p:-p]


def scratches(seed, count, length, spread=0.5, angle=0.3):
    r = np.random.default_rng(seed); im = np.zeros((N * 3, N * 3), np.float32)
    for _ in range(count):
        x, y = r.uniform(N, 2 * N, 2); a = angle + r.normal(0, spread); L = r.uniform(.3, 1) * length
        bend = r.normal(0, .15)
        pts = [(x, y)]
        for k in range(6):
            a += bend / 6; x += np.cos(a) * L / 6; y += np.sin(a) * L / 6; pts.append((x, y))
        cv2.polylines(im, [np.int32(pts)], False, float(r.uniform(.4, 1)), 1, cv2.LINE_AA)
    return np.clip(im.reshape(3, N, 3, N).sum((0, 2)), 0, 1)


def save(name, C, H, R, k):
    HEIGHT[name] = np.array(H, np.float32)
    C = C / C.mean() * .8
    srgb = np.where(C <= .0031308, C * 12.92, 1.055 * np.clip(C, 0, 1) ** (1 / 2.4) - .055)
    Image.fromarray((np.clip(srgb, 0, 1) * 255 + .5).astype(np.uint8)).convert('RGB').save(f'{OUT}/{name}.webp', quality=72, method=6)
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * k; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * k
    n = np.dstack([-gx, gy, np.ones_like(H)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    P = np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, R])
    Image.fromarray((np.clip(P, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}_n.webp', quality=80, method=6)
    print(name, f'rough {R.mean():.2f} ({R.min():.2f}-{R.max():.2f})', sum(os.path.getsize(f'{OUT}/{name}{s}.webp') for s in ('', '_n')) // 1024, 'K')


def steel():
    brush = noise(1, 24, 200, .6, 14); smudge = noise(2, 2, 16, 1.2); dent = noise(3, 3, 10, 1)
    sc = blur(scratches(4, 70, 120, .6), .6); grime = np.clip(noise(5, 4, 48, 1.1) - .25, 0, 1)
    C = 1 + .07 * brush + .06 * smudge - .3 * grime + .12 * sc
    R = .36 + .07 * brush + .09 * smudge + .35 * grime - .12 * sc
    save('steel', C, brush * .25 + dent * 1.5 - sc * 1.2, R, .9)


def chrome():
    smudge = noise(11, 2, 24, 1.1); sc = blur(scratches(12, 40, 90, 1.2), .6); wave = noise(13, 2, 6, 1)
    save('chrome', 1 + .04 * smudge - .05 * sc, wave * 2 - sc * .5, .2 + .07 * smudge + .15 * sc, .8)


def gloss():
    peel = noise(21, 20, 70, .8); smudge = noise(22, 2, 20, 1.1); grain = noise(23, 6, 80, .8, 6)
    sc = blur(scratches(24, 25, 70, .8), .6)
    save('gloss', 1 + .05 * grain + .04 * smudge + .06 * sc, peel * .35 + grain * .4 - sc * .6, .28 + .04 * peel + .08 * smudge + .15 * sc, .9)


def plain():
    grit = noise(31, 30, 140, .6); mottle = noise(32, 3, 40, 1.1)
    pit = np.clip((noise(34, 16, 60, .5) - .6) * 4, 0, 1)
    wear = np.clip(noise(35, 6, 90, 1) - .45, 0, 1) * 2
    save('plain', 1 + .06 * grit + .09 * mottle - .25 * pit - .12 * wear, grit * .5 + mottle * .8 - pit * 1.5 - wear * .5, .68 + .08 * grit + .08 * mottle + .15 * pit - .15 * wear, 1.0)


def flesh():
    warp = noise(43, 2, 10, 1); warp2 = noise(45, 3, 20, 1); fibre = noise(44, 12, 120, .8, 5)
    y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N
    wrinkle = np.sin((y * 10 + x * 2 + warp * 1.8 + warp2 * .5) * 2 * np.pi)
    vein = np.exp(-np.abs(noise(46, 3, 24, 1.3)) * 14) * np.clip(noise(47, 2, 6) + .6, 0, 1)
    lump = noise(48, 6, 30, 1)
    H = blur(wrinkle * .5 * (.6 + warp2 * .5) + fibre * .5 + vein * .8 + lump * 1.2 + warp * 2, 1.0)
    C = 1 + .08 * wrinkle + .12 * warp + .08 * lump + .05 * fibre - .25 * vein
    save('flesh', C, H, .34 + .07 * fibre + .06 * lump - .1 * vein, 1.6)


def wear():
    """Shared imperfections: smudges in red, scratches in green, chipping in blue."""
    smudge = np.clip(.5 + .55 * noise(51, 2, 40, 1.2) + .15 * noise(52, 8, 80, 1, 4), 0, 1)
    sc = np.maximum(scratches(53, 90, 110, .5, .4), scratches(54, 50, 60, .7, 2.0))
    sc = np.clip(blur(sc, .5) * 1.6, 0, 1)
    chip = noise(55, 6, 160, .9); chip = (chip - chip.min()) / np.ptp(chip)
    chip = np.argsort(np.argsort(chip.ravel())).reshape(chip.shape) / chip.size  # even spread, so a threshold covers that share
    Image.fromarray((np.dstack([smudge, sc, chip]) * 255 + .5).astype(np.uint8)).save(f'{OUT}/wear.webp', quality=85, method=6)


if __name__ == '__main__':
    for f in (steel, chrome, gloss, plain, flesh, wear): f()
