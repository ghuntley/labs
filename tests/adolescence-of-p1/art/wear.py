# Paints the shared wear the renderer lays over every surface.
#   mat/wear.webp    R smudges and fingerprints, G scratches, B chipped paint
#   mat/wear2.webp   R, G detail normal of an orange-peel finish with scratches; B rain streaks
#   mat/grain.webp   R wood grain, G cloth weave, B grime
#   mat/decals.webp  4 x 4 atlas of stains, cracks, scuffs, labels and tape
# python3 wear.py <cache dir>
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
from pack import ROOT

SRC = sys.argv[1]
rs = np.random.default_rng(1974)
S = 512
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def noise(s, f, seed=None):
    g = ndimage.gaussian_filter(rs.standard_normal((s, s)), f, mode='wrap'); return g / g.std()
def fbm(s, f=32, o=4):
    t = sum(noise(s, f / 2 ** i) / 2 ** i for i in range(o)); return t / t.std()
def unit(a): return np.clip(a * .25 + .5, 0, 1)
def load(f, s, mode='L'): return np.asarray(Image.open(f'{SRC}/tex/{f}.jpg').convert(mode).resize((s, s), Image.LANCZOS), np.float32) / 255
def std(a): return (a - a.mean()) / (a.std() + 1e-6)
Y, X = np.mgrid[0:S, 0:S].astype(np.float32)

# smudges: soft wipes and a few prints
sm = unit(fbm(S, 40)) * .8 + unit(noise(S, (6, 40))) * .3
for _ in range(26):
    cx, cy, r = rs.uniform(0, S), rs.uniform(0, S), rs.uniform(6, 14)
    dx = (X - cx + S / 2) % S - S / 2; dy = (Y - cy + S / 2) % S - S / 2
    d = np.hypot(dx, dy * .75); sm += np.clip(1 - d / r, 0, 1) * (.35 + .15 * np.sin(d * 2.2))
sm = np.clip((sm - sm.mean()) * 2.2 + .5, 0, 1)

# scratches, drawn wrapped
sc = Image.new('L', (S, S)); dr = ImageDraw.Draw(sc)
for _ in range(150):
    x, y = rs.uniform(0, S, 2); a = rs.normal(.3, .5) if rs.random() < .7 else rs.uniform(0, 6.3); L = rs.uniform(10, 90); bend = rs.normal(0, .01); v = int(rs.uniform(60, 255))
    pts = []
    for i in range(8): pts.append((x, y)); x += math.cos(a) * L / 8; y += math.sin(a) * L / 8; a += bend * 8
    for ox in (-S, 0, S):
        for oy in (-S, 0, S): dr.line([(p[0] + ox, p[1] + oy) for p in pts], fill=v, width=1)
sc = np.asarray(sc, np.float32) / 255
sc = np.maximum(sc, ndimage.gaussian_filter(sc, .6, mode='wrap'))

# chips: blobby islands with ragged rims
ch = fbm(S, 14, 4) + noise(S, 1.5) * .25
ch = (np.argsort(np.argsort(ch.ravel())).reshape(S, S) / ch.size).astype(np.float32)  # even spread, so a threshold means coverage
img(np.dstack([sm, sc, ch])).save(f'{ROOT}/mat/wear.webp', quality=82, method=6)

# detail normal
h = noise(S, 2.2) * .5 + noise(S, 7) * .6 - sc * 3
dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .35; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .35
st = noise(S, (60, 3)) * .7 + noise(S, (20, 1.5)) * .4 + noise(S, 30) * .5
st = np.clip(st * .35 + .45, 0, 1)
img(np.dstack([.5 - dx, .5 + dy, st])).save(f'{ROOT}/mat/wear2.webp', quality=82, method=6)

wood = unit(std(load('walnut_d', S)) * 1.2)
weave = .5 + .25 * np.sin(X / S * 2 * np.pi * 96) * np.sign(np.sin(Y / S * 2 * np.pi * 48) + 1e-3) + .2 * np.sin(Y / S * 2 * np.pi * 96) + noise(S, 3) * .08
grime = unit(std(load('cfloor_d', S)) * .8 + fbm(S, 24) * .8)
img(np.dstack([wood, weave, grime])).save(f'{ROOT}/mat/grain.webp', quality=78, method=6)

# ------------------------------------------------------------------ decals
C = 256
cy, cx = (np.mgrid[0:C, 0:C].astype(np.float32) - C / 2) / (C / 2)
R = np.hypot(cx, cy); fall = np.clip(1 - R, 0, 1)
atlas = np.zeros((C * 4, C * 4, 4), np.float32)
def put(i, col, a):
    a = np.clip(a, 0, 1) * np.clip((1 - np.maximum(abs(cx), abs(cy))) * 12, 0, 1)
    col = np.broadcast_to(np.asarray(col, np.float32), (C, C, 3))
    atlas[(i // 4) * C:(i // 4 + 1) * C, (i % 4) * C:(i % 4 + 1) * C] = np.dstack([col, a])
def drawn(fn, blur=0):
    im = Image.new('L', (C * 2, C * 2)); fn(ImageDraw.Draw(im)); im = im.resize((C, C), Image.LANCZOS)
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im, np.float32) / 255
def crack(d, x, y, a, n, w):
    for _ in range(n):
        a += rs.normal(0, .45); L = rs.uniform(8, 22); nx, ny = x + math.cos(a) * L, y + math.sin(a) * L
        d.line([(x, y), (nx, ny)], fill=255, width=max(1, int(w))); x, y = nx, ny; w *= .96
        if rs.random() < .12 and w > 2: crack(d, x, y, a + rs.choice([-1, 1]) * .8, n // 3, w * .7)

n1, n2, n3 = fbm(C, 20), fbm(C, 10), fbm(C, 28)
# 0 grime blot
put(0, (.12, .10, .08), np.clip((fall * 1.3 - .3 + n1 * .2), 0, 1) * np.clip(fall * 3, 0, 1) * .6)
# 1 water stain with tide marks
r = R + n3 * .12; put(1, (.35, .25, .12), (np.exp(-((r - .7) / .025) ** 2) * .6 + np.exp(-((r - .5) / .02) ** 2) * .3 + (r < .7) * .18) * np.clip(1.2 - R, 0, 1))
# 2 drips running down
top = (cy + 1) / 2; cols = noise(C, (40, 2.5)); put(2, (.14, .11, .08), np.clip(cols * .6 + .2 - top * 1.1 + .3, 0, 1) * np.clip(1 - abs(cx) * 1.1, 0, 1) * np.clip(top * 10, 0, 1) * .8)
# 3 crack
put(3, (.05, .045, .04), drawn(lambda d: (crack(d, 256, 256, .4, 14, 6), crack(d, 256, 256, 3.4, 14, 6))) * .85)
# 4 scuffs
def scuffs(d):
    for _ in range(40):
        x, y, L = rs.uniform(60, 380), rs.normal(256, 50), rs.uniform(20, 110); a = rs.normal(0, .15)
        d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=int(rs.uniform(80, 220)), width=int(rs.uniform(2, 7)))
put(4, (.06, .06, .06), drawn(scuffs, .8) * np.clip(fall * 2, 0, 1) * .7)
# 5 oil stain
put(5, (.03, .03, .035), np.clip((.6 - R + n1 * .15) * 6, 0, 1) * (.55 + .2 * n2))
# 6 coffee ring
put(6, (.3, .17, .07), np.exp(-((R + n2 * .01 - .6) / .03) ** 2) * np.clip(.8 + n3, 0, 1) * .7 + (R < .6) * .06)
# 7 rust run
put(7, (.38, .17, .06), np.clip(cols * .5 + .5 - top * 1.3, 0, 1) * np.exp(-(cx / .35) ** 2) * np.clip(top * 12, 0, 1) * .8)
# 8 peeling paint
pe = np.clip((fall * 1.5 - .6 + n2 * .4) * 8, 0, 1) * np.clip(fall * 4, 0, 1); rim = np.clip(pe - ndimage.gaussian_filter(pe, 3), 0, 1)
put(8, np.dstack([.55 + n2 * .05 - rim, .52 + n2 * .05 - rim, .47 + n2 * .05 - rim]), pe * .9)
# 9 moss
mo = np.clip((fall * 1.5 - .5 + n1 * .5) * 3, 0, 1) * np.clip(.6 + noise(C, 1.5) * .4, 0, 1)
put(9, np.dstack([.16 + n2 * .03, .22 + n2 * .05, .07 + n2 * .01]), mo * .85)
# 10 hazard stripes
box = ((abs(cx) < .95) & (abs(cy) < .3)).astype(np.float32); stp = (((cx + cy) * 4) % 1 < .5).astype(np.float32)
put(10, np.dstack([.08 + stp * .8, .08 + stp * .6, .06 + stp * .05]), box * np.clip(1.3 + n2 * .5 - .2, 0, 1) * .9)
# 11 painted arrow
def arrow(d): d.polygon([(60, 220), (300, 220), (300, 140), (460, 256), (300, 372), (300, 292), (60, 292)], fill=255)
put(11, (.85, .82, .7), drawn(arrow) * np.clip(1.1 + n2 * .5, 0, 1) * .8)
# 12 warning label
def label(d): d.polygon([(256, 90), (420, 390), (92, 390)], fill=255); d.rectangle([240, 190, 272, 300], fill=0); d.rectangle([240, 325, 272, 357], fill=0)
lb = drawn(label); bk = drawn(lambda d: d.polygon([(256, 50), (460, 415), (52, 415)], fill=255))
put(12, np.dstack([.1 + lb * .75, .1 + lb * .58, .08 + lb * .05]), bk)
# 13 masking tape with a torn note
def tape(d):
    d.polygon([(120, 130), (390, 150), (380, 400), (300, 420), (250, 390), (200, 430), (110, 400)], fill=255)
def strip(d): d.polygon([(190, 100), (330, 115), (325, 170), (185, 155)], fill=255)
def lines(d):
    for i in range(6): d.line([(160, 200 + i * 30), (160 + rs.uniform(100, 190), 205 + i * 30)], fill=255, width=6)
t, s_, l_ = drawn(tape), drawn(strip), drawn(lines)
col = np.dstack([np.full((C, C), .85), np.full((C, C), .82), np.full((C, C), .74)]) * (1 - l_[..., None] * .6)
col = col * (1 - s_[..., None]) + np.array([.75, .68, .5]) * s_[..., None]
put(13, col, np.maximum(t, s_))
# 14 soot
put(14, (.02, .02, .02), np.clip(fall * 1.6 + n1 * .25 - .3, 0, 1) * np.clip(fall * 3, 0, 1) * .9)
# 15 scattered leaves
im = Image.new('RGBA', (C * 2, C * 2), (150, 70, 20, 0)); d = ImageDraw.Draw(im)
for _ in range(46):
    a, rr = rs.uniform(0, 6.3), abs(rs.normal(0, 90)); x, y = 256 + math.cos(a) * rr, 256 + math.sin(a) * rr; b = rs.uniform(0, 6.3); L = rs.uniform(12, 22)
    c = [(170, 70, 20), (190, 120, 30), (130, 50, 20), (150, 100, 40)][rs.integers(4)]
    d.polygon([(x + math.cos(b + t) * L * (1 if k % 2 == 0 else .5), y + math.sin(b + t) * L * (1 if k % 2 == 0 else .5)) for k, t in enumerate(np.arange(4) * 1.5708)], fill=c + (255,))
atlas[3 * C:, 3 * C:] = np.asarray(im.resize((C, C), Image.LANCZOS), np.float32) / 255
img(atlas).save(f'{ROOT}/mat/decals.webp', quality=80, method=6, exact=True)
