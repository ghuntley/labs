# Shared surface and sky maps for the real-time renderer.
# python3 surfaces.py <generated dir> <poly haven cache> <fonts dir> <out dir>
#   wear.webp    tiling masks: r smudges and stains, g scratches, b grime streaks
#   grain.webp   tiling relief: r, g normal x, y; b height (woven cloth)
#   decals.webp  4x4 atlas of weathered decals with alpha
#   sky_<time>.webp  graded HDRI in the reversible encoding of plates.py
import sys, os, math
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from plates import enc, u8

gen, cache, fonts, out = sys.argv[1:5]
NR = np.random.default_rng(23)

def fnoise(S, beta=2.0, sx=1.0, sy=1.0):
    """Seamless fractal noise."""
    f = np.fft.fftfreq(S); X, Y = np.meshgrid(f * sx, f * sy); r = np.hypot(X, Y); r[0, 0] = 1
    a = np.fft.ifft2(np.fft.fft2(NR.standard_normal((S, S))) / r ** (beta / 2) * (r > 0)).real
    return ((a - a.mean()) / a.std()).astype(np.float32)
def unit(a): return np.clip(a * 0.2 + 0.5, 0, 1)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- wear
S = 512
smudge = unit(fnoise(S, 3.0) * 0.8 + fnoise(S, 1.5) * 0.4)
scr = np.zeros((S * 3, S * 3), np.float32)
for _ in range(260):
    x, y = NR.uniform(S, 2 * S, 2); a = NR.uniform(0, math.pi); L = NR.uniform(10, 90); bend = NR.uniform(-0.4, 0.4)
    pts = np.array([[x + math.cos(a + bend * t) * L * t, y + math.sin(a + bend * t) * L * t] for t in np.linspace(0, 1, 8)], np.int32)
    cv2.polylines(scr, [pts], False, float(NR.uniform(0.3, 1)), 1, cv2.LINE_AA)
scr = sum(scr[j * S:(j + 1) * S, i * S:(i + 1) * S] for j in range(3) for i in range(3))
streak = unit(fnoise(S, 2.6, 1, 8) * 0.8 + fnoise(S, 2.5) * 0.5)
Image.fromarray(u8(np.dstack([smudge, np.clip(scr, 0, 1), streak]))).save(f'{out}/wear.webp', quality=80, method=6)

# ---------------------------------------------------------------- grain
h = np.asarray(Image.open(f'{cache}/tex/rough_linen/disp.jpg').convert('L').resize((256, 256), Image.LANCZOS), np.float32) / 255
lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / (hi - lo), 0, 1)
dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 1.5; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 1.5
n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
Image.fromarray(u8(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, h]))).save(f'{out}/grain.webp', quality=80, method=6)

# ---------------------------------------------------------------- decals
C = 256
font = lambda s: ImageFont.truetype(f'{fonts}/barlowcondensed/BarlowCondensed-SemiBold.ttf', s)
def worn(im, k=0.5):
    a = np.asarray(im, np.float32) / 255; n = unit(fnoise(C, 2.4)); g = unit(fnoise(C, 1.2))
    a[..., 3] *= ss(k * 0.4, k * 0.4 + 0.1, n + 0.08) * (0.85 + 0.15 * g)
    a[..., :3] *= (0.85 + 0.2 * g)[..., None]
    return a
def blank(): im = Image.new('RGBA', (C, C), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
def poster(name):
    im, _ = blank(); p = Image.open(f'{gen}/{name}.png').convert('RGBA').resize((170, 236), Image.LANCZOS); im.paste(p, (43, 10)); return worn(im, 0.3)
def stencil(t, col=(225, 220, 205), s=70):
    im, d = blank(); d.multiline_text((C / 2, C / 2), t, font=font(s), fill=(*col, 255), anchor='mm', align='center', spacing=6); return worn(im, 0.35)
def stain(col=(40, 30, 22), k=0.8):
    yy, xx = (np.mgrid[0:C, 0:C] - C / 2) / (C / 2); r = np.hypot(xx, yy) + fnoise(C, 3) * 0.15
    a = (1 - ss(0.3, 0.8, r)) * k * (0.6 + 0.6 * unit(fnoise(C, 2)))
    return np.dstack([np.ones((C, C, 3)) * np.array(col) / 255, np.clip(a, 0, 1)])
def leak():
    yy, xx = np.mgrid[0:C, 0:C] / C; s = unit(fnoise(C, 2.4, 1, 10))
    a = ss(0.45, 0.75, s) * (1 - yy) ** 1.2 * ss(0, 0.05, yy) * (1 - ss(0.2, 0.5, abs(xx - 0.5)))
    return np.dstack([np.ones((C, C, 3)) * np.array([0.16, 0.11, 0.07]), np.clip(a * 1.3, 0, 1)])
def cracks():
    im, d = blank()
    def go(x, y, a, L, w):
        while L > 0:
            a += NR.uniform(-0.5, 0.5); nx, ny = x + math.cos(a) * 8, y + math.sin(a) * 8
            d.line([x, y, nx, ny], fill=(20, 18, 16, 230), width=max(1, int(w))); x, y = nx, ny; L -= 8; w *= 0.95
            if NR.random() < 0.12 and w > 1.5: go(x, y, a + NR.choice([-0.8, 0.8]), L * 0.6, w * 0.7)
    for a in (0.3, 2.2, 4.0): go(C / 2, C / 2, a, 110, 4)
    return np.asarray(im, np.float32) / 255
def hazard():
    im, d = blank()
    for i in range(-4, 12): d.polygon([(i * 40, 100), (i * 40 + 20, 100), (i * 40 - 10, 156), (i * 40 - 30, 156)], fill=(220, 170, 30, 255))
    d.rectangle([0, 0, 12, C], fill=(0, 0, 0, 0)); d.rectangle([C - 12, 0, C, C], fill=(0, 0, 0, 0)); return worn(im, 0.35)
def scorch():
    a = stain((12, 10, 9), 1.2); return a
def tag():
    im, d = blank(); d.rounded_rectangle([30, 80, 226, 176], 10, fill=(200, 195, 180, 255), outline=(30, 30, 30, 255), width=5)
    d.text((C / 2, 112), 'CAUTION', font=font(40), fill=(150, 30, 20, 255), anchor='mm'); d.text((C / 2, 152), 'HIGH VOLTAGE', font=font(26), fill=(30, 30, 30, 255), anchor='mm'); return worn(im, 0.25)
def badge():
    im, d = blank(); d.ellipse([48, 48, 208, 208], fill=(200, 160, 60, 255), outline=(30, 40, 70, 255), width=10)
    d.polygon([(C / 2 + math.sin(i * math.pi / 5) * (60 if i % 2 == 0 else 26), C / 2 - math.cos(i * math.pi / 5) * (60 if i % 2 == 0 else 26)) for i in range(10)], fill=(30, 40, 70, 255)); return worn(im, 0.3)
def arrow():
    im, d = blank(); d.polygon([(128, 30), (210, 120), (160, 120), (160, 226), (96, 226), (96, 120), (46, 120)], fill=(220, 215, 200, 255)); return worn(im, 0.35)
cells = [poster('p_emigrate'), poster('p_buster'), poster('p_mercer'), poster('p_opera'),
         stain(), leak(), cracks(), scorch(),
         stencil('CONDEMNED', (190, 50, 40), 52), stencil('KEEP\nOUT'), hazard(), stencil('B-12', (220, 180, 60), 110),
         tag(), badge(), arrow(), stencil('SF 1992', (220, 220, 215), 64)]
def bleed(a):
    """Carry colour under the clear texels so that filtering draws no dark fringe."""
    w = (a[..., 3] > 0.05).astype(np.float32); c = a[..., :3] * w[..., None]
    m = (c.sum((0, 1)) / max(w.sum(), 1)); b = cv2.GaussianBlur(c, (0, 0), 6); bw = cv2.GaussianBlur(w, (0, 0), 6)[..., None]
    f = np.where(bw > 0.01, b / np.maximum(bw, 1e-3), m)
    return np.dstack([np.where(w[..., None] > 0, a[..., :3], f), a[..., 3]])
cells = [bleed(np.asarray(c, np.float32)) for c in cells]
atlas = np.concatenate([np.concatenate(cells[r * 4:r * 4 + 4], 1) for r in range(4)], 0)
Image.fromarray(u8(atlas), 'RGBA').save(f'{out}/decals.webp', quality=80, method=6, exact=True)

# ---------------------------------------------------------------- skies
SUN = np.array([-0.5, 0.12, -0.85]); SUN /= np.linalg.norm(SUN)
def sky(name, src, top, hor, sat, contrast, ground):
    a = cv2.imread(f'{cache}/hdri/{src}/{src}.hdr', cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32)
    W, H = 1024, 512; a = cv2.resize(np.minimum(a, 50), (W, H), interpolation=cv2.INTER_AREA)
    l = a @ np.array([.2126, .7152, .0722], np.float32)
    # turn the brightest bearing onto the scene's sun
    col = cv2.GaussianBlur(l[:H // 2], (0, 0), 8).max(0).argmax()
    want = int((math.atan2(SUN[0], -SUN[2]) / (2 * math.pi) + 0.5) * W)
    a = np.roll(a, want - col, 1); l = np.roll(l, want - col, 1)
    e = np.sin((0.5 - (np.arange(H) + 0.5) / H) * np.pi)[:, None]
    # keep the structure of the clouds and give it the colour of the hour
    row = np.convolve(np.pad(l.mean(1), 40, mode='edge'), np.ones(81) / 81, 'valid')[:, None]
    rel = np.clip(l / np.maximum(row, 1e-4), 0.2, 6) ** contrast
    hue = a / np.maximum(l[..., None], 1e-4); hue = 1 + (hue - 1) * sat
    k = (np.maximum(e, 0) ** 0.5)[..., None]
    base = np.array(hor) * (1 - k) + np.array(top) * k
    c = base * hue * rel[..., None] * ss(0.0, 0.08, e)[..., None] + np.array(hor) * (1 - ss(0.0, 0.08, e))[..., None]
    c = c * (1 - ss(0.0, 0.15, -e))[..., None] + np.array(hor) * ground * ss(0.0, 0.15, -e)[..., None]
    Image.fromarray(u8(enc(c))).save(f'{out}/sky_{name}.webp', quality=92, method=6)
sky('day', 'overcast_soil_puresky', (0.17, 0.18, 0.21), (0.6, 0.46, 0.33), 0.3, 1.6, 0.25)
sky('dusk', 'industrial_sunset_puresky', (0.07, 0.07, 0.15), (0.85, 0.4, 0.2), 0.6, 1.3, 0.25)
sky('night', 'kloppenheim_02_puresky', (0.008, 0.01, 0.025), (0.1, 0.07, 0.1), 0.4, 0.8, 0.3)
sky('waste', 'overcast_soil_puresky', (0.22, 0.21, 0.21), (0.5, 0.43, 0.36), 0.2, 1.2, 0.45)
