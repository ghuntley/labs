# Pictures made for the Earth sets: generated sheets kept in $EARTH_GEN, and drawn screens and decals.
import math, random
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
import art
from art import CAT, sheet, single, made, canvas, arr, rs, nz, nrm, lum, radial, rgb8, cell
from common import *
from gentex import pnoise, blur, sstep, mix, col

sheet('art', ['paintings'], 3, 2, (320, 360), 'art')
sheet('rug', ['rugs'], 2, 2, (512, 512), 'rug')
for n, f in (('bg_night', 'city-night'), ('bg_day', 'city-day'), ('bg_garden', 'garden-day'), ('bg_dusk', 'suburb-dusk')): single(n, f, (1280, 720))
def _gnight():
    c = rs(art.src('garden-day'), 1280, 720); l = lum(c)[..., None]; y = np.linspace(0, 1, 720)[:, None, None]
    out = (c * 0.3 + l * 0.7) * np.array([0.10, 0.13, 0.24], np.float32) * (1.3 - 0.6 * y)
    # a few windows stay lit in the band of buildings
    R = random.Random(4); im = Image.new('RGB', (1280, 720)); d = ImageDraw.Draw(im)
    for _ in range(90):
        x, yy = R.randrange(1280), R.randrange(200, 420)
        if c[yy, x, 0] > c[yy, x, 1] * 1.05: d.rectangle([x, yy, x + 5, yy + 7], fill=R.choice([(255, 190, 120), (255, 220, 170), (170, 200, 255)]))
    w = arr(im); return dict(c=np.clip(out + w * 0.9 + blur(w, 5, False), 0, 1), r=0.8)
CAT['bg_gnight'] = (_gnight, 16 / 9)

ROOMS = ['flat', 'office', 'bedroom', 'kitchen', 'coffee', 'pharmacy', 'boutique', 'grocery']
art.ROOMS = ROOMS; art.ROOM = {n: i + 1 for i, n in enumerate(ROOMS)}
def rooms_atlas():
    f = f'{OUT}/tex/rooms.webp'
    if not os.path.exists(f):
        S = 256; A = np.zeros((S * 2, S * 4, 3), np.float32)
        for i in range(8): A[(i // 4) * S:(i // 4 + 1) * S, (i % 4) * S:(i % 4 + 1) * S] = rs(cell(['rooms', 'shops'][i // 4], 2, 2, i % 4, 0.02), S, S)
        save_img(A, f, 80)
    return 'earth/tex/rooms.webp'

def screen(i):
    """Abstract instrument displays: traces, bars, rings and rows of unreadable marks."""
    def b():
        R = random.Random(i * 7 + 1); W, H = 384, 256
        C = [(110, 180, 255), (255, 170, 90), (120, 230, 190), (230, 230, 240), (255, 110, 100), (170, 150, 255)][i % 6]
        dim = tuple(v // 4 for v in C); mid = tuple(v // 2 for v in C)
        im, d = canvas(W, H, tuple(v // 22 for v in C))
        d.rectangle([8, 8, W - 8, 22], fill=dim); d.rectangle([14, 13, 90, 17], fill=C)
        for k in range(9): d.rectangle([14, 36 + k * 22, 14 + R.randint(30, 90), 42 + k * 22], fill=mid if k % 3 else C)
        x0, y0, x1, y1 = 124, 36, W - 14, H - 16; d.rectangle([x0, y0, x1, y1], outline=dim, width=2)
        k = i % 3
        if k == 0:
            for j in range(3):
                ph = R.random() * 6; pts = [(x, 80 + j * 60 + 18 * math.sin(x * 0.05 + ph) * math.sin(x * 0.013 + j)) for x in range(x0 + 6, x1 - 6, 4)]; d.line(pts, fill=C if j == 0 else mid, width=2)
        elif k == 1:
            for j in range(16):
                h = R.randint(20, 170); d.rectangle([x0 + 10 + j * 14, y1 - 10 - h, x0 + 19 + j * 14, y1 - 10], fill=C if j % 4 == 0 else mid)
        else:
            cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
            for r in (30, 55, 85): d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=mid, width=2)
            d.arc([cx - 70, cy - 70, cx + 70, cy + 70], 20, 250, fill=C, width=5)
            for _ in range(12): a, r = R.random() * 6.3, R.randint(10, 90); d.ellipse([cx + r * math.cos(a) - 3, cy + r * math.sin(a) - 3, cx + r * math.cos(a) + 3, cy + r * math.sin(a) + 3], fill=C)
        c = arr(im); return dict(c=np.clip(c + blur(c, 5, False) * 0.5, 0, 1))
    return b
for i in range(6): CAT[f'data{i}'] = (screen(i), 1.5)

@made('edge', 4.0)
def _edge():
    """Soft darkening along the foot of a wall."""
    w, h = 256, 64; y = np.linspace(0, 1, h)[:, None]; o = (y ** 2.2) * (0.6 + 0.6 * nz(w, h, 8, 3)) * 0.8
    return dict(c=np.ones((h, w, 3), np.float32) * col('#1a1612'), o=np.clip(o, 0, 1).astype(np.float32), r=1.0)
@made('scuff', 2.0)
def _scuff():
    w, h = 256, 128; im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); R = random.Random(2)
    for _ in range(26):
        x, y, l = R.randint(30, 200), R.randint(20, 108), R.randint(8, 50); d.line([x, y, x + l, y + R.randint(-5, 5)], fill=R.randint(60, 200), width=R.randint(1, 3))
    o = arr(im.filter(ImageFilter.GaussianBlur(0.8))) * 0.7
    return dict(c=np.ones((h, w, 3), np.float32) * col('#15130f'), o=o.astype(np.float32), r=0.8)
@made('line', 4.0)
def _line():
    """Worn road paint."""
    w, h = 256, 64; y, x = np.mgrid[0:h, 0:w]; m = ((y > 12) & (y < 52) & (x > 6) & (x < 250)).astype(np.float32)
    o = blur(m, 1.2, False) * sstep(0.25, 0.5, nz(w, h, 16, 5, 5) * 0.7 + nz(w, h, 64, 6, 2) * 0.4) * 0.85
    return dict(c=np.ones((h, w, 3), np.float32) * 0.9, o=o.astype(np.float32), r=0.6)
