"""Paints the Shell Beach billboard and its waving arm from the renders made by shoot.mjs.
Writes shellsign.webp, shellarm.webp and js/acts/act1/signcut.js (outlines and pivot, in metres)."""
import os, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from texlib import *

W, H = 2048, 1024
MW, MH = 18.0, 9.0          # metres covered by the canvas
M = lambda x, y: [round((x / W - 0.5) * MW, 3), round((1 - y / H) * MH, 3)]
r = rng(7)
xx, yy = grid(H, W)

# ---------------------------------------------------------------- the model
K = arr(Image.open(f'{SRC}/model/k.png').convert('RGB')); Wt = arr(Image.open(f'{SRC}/model/w.png').convert('RGB'))
N = K.shape[0]
J = {k: np.array(v) * N for k, v in json.load(open(f'{SRC}/model/joints.json')).items()}
bg = np.median(Wt[:50, :50].reshape(-1, 3), 0)
A = np.clip(1 - ((Wt - K) / bg).mean(-1), 0, 1)
A = sstep(0.15, 0.85, A)
A = ndi.binary_fill_holes(A > 0.5) * 1.0 * (ndi.binary_erosion(A > 0.5, iterations=2)) + A * ~ndi.binary_erosion(A > 0.5, iterations=2)
A = np.clip(A, 0, 1).astype(np.float32)
C = np.clip(K / np.maximum(A, 0.2)[..., None], 0, 1)
# bleed colour outward
idx = ndi.distance_transform_edt(A < 0.7, return_distances=False, return_indices=True)
C = C[idx[0], idx[1]]
mx, my = grid(N, N)

def kuwahara(a, rad):
    g = a.mean(-1); s = rad + 1
    mean = np.stack([ndi.uniform_filter(a[..., i], s) for i in range(3)], -1)
    m1 = ndi.uniform_filter(g, s); var = ndi.uniform_filter(g * g, s) - m1 * m1
    best = np.full(g.shape, 1e9, np.float32); out = a.copy(); o = rad // 2
    for dy, dx in ((-o, -o), (-o, o), (o, -o), (o, o)):
        v = np.roll(var, (dy, dx), (0, 1)); sel = v < best
        best[sel] = v[sel]; out[sel] = np.roll(mean, (dy, dx), (0, 1))[sel]
    return out

# the gown becomes a polka-dot bathing dress
R_, G_, B_ = C[..., 0], C[..., 1], C[..., 2]
sh, el, hd, face, chest = J['upperArmR'], J['foreArmR'], J['handR'], J['head'], J['chest']
gown = (R_ > G_ * 1.9) & (R_ > B_ * 1.6) & (my > J['neck'][1] - 40)
gown = ndi.binary_closing(gown, iterations=12); gown = ndi.binary_opening(gown, iterations=3)
lab, n = ndi.label(gown); gown = lab == (np.bincount(lab.ravel())[1:].argmax() + 1)
gown = ndi.binary_fill_holes(gown)
# highlights on the satin read as skin: fill each row of the bodice between its edges
y_ = int(chest[1]) + 60; xs_ = np.where(gown[y_])[0]; gx0, gx1 = xs_[0], xs_[-1]
u_ = (mx - gx0) / (gx1 - gx0)
neckline = chest[1] - 5 + 30 * (1 - np.abs(np.sin(np.clip(u_, 0, 1) * math.pi * 2)))
gown |= (my > neckline) & (u_ > 0.03) & (u_ < 0.97) & (my < chest[1] + 200) & (A > 0.5)
for y in range(int(chest[1]) + 100, N):
    xs_ = np.where(gown[y])[0]
    if len(xs_) > 20: gown[y, xs_[0]:xs_[-1]] = True
gm = blur(gown.astype(np.float32), 2.5)
lum = np.minimum(R_, 0.62)
shade = blur(lum * gown, 14) / np.maximum(blur(gown.astype(np.float32), 14), 0.05)
shade = np.clip(0.86 + (shade - np.median(shade[gown])) * 1.6, 0.5, 1.05)
fine = blur(lum, 3) - blur(lum, 20)
edgeD = ndi.distance_transform_edt(gown)
shade = np.clip(shade + np.clip(fine, -0.2, 0.1) * 0.8, 0.45, 1.05) * (0.78 + 0.22 * sstep(0, 50, edgeD))
dots = Mask(N, N, 1)
for j in range(-2, 50):
    for i in range(-2, 50):
        cx = i * 50 + (j % 2) * 25; cy = j * 44
        dots.ell(cx + 8 * math.sin(cy / 90), cy + 10 * math.sin(cx / 120), 12, 13)
cloth = mix(solid(N, N, '#f1e6c8'), solid(N, N, '#c8322a'), dots.get())
cloth = cloth * (shade[..., None] * np.array([1, 0.97, 0.93]))
cloth = mix(cloth, solid(N, N, '#a82820') * shade[..., None], sstep(9, 6, edgeD) * (my < chest[1] + 80))
# warm, sunlit skin and hair
skin = np.clip(C * np.array([1.08, 1.0, 0.9]) * 1.12, 0, 1)
skin = np.clip(skin ** 0.92, 0, 1)
C = mix(skin, cloth, gm)
C = mix(C, kuwahara(C, 5), 0.7)

# split off the arm
d = (el - sh) / np.linalg.norm(el - sh)
piv = sh + d * 40
along = (mx - piv[0]) * d[0] + (my - piv[1]) * d[1]
dist = np.hypot(mx - piv[0], my - piv[1])
rad = 52
armM = ((along > 0) | (dist < rad)) & (my < piv[1] + 160) & (mx < piv[0] + 90) & ~gown
armA = A * blur(armM.astype(np.float32), 1.2)
bodyA = A * (1 - blur(((along > 10) & (my < piv[1] + 160) & (mx < piv[0] + 90)).astype(np.float32), 1.2))

# ---------------------------------------------------------------- place her on the canvas
S = 1.2
PX, PY = 1480, 600
def place(a, resample=Image.LANCZOS):
    im = img(a); im = im.resize((round(N * S), round(N * S)), resample)
    ox, oy = round(PX - piv[0] * S), round(PY - piv[1] * S)
    out = Image.new(im.mode, (W, H)); out.paste(im, (ox, oy)); return arr(out)
figC, figA, armC_A = place(C), place(bodyA), place(armA)
# colour outside the placed square does not matter

# ---------------------------------------------------------------- backdrop
def vgrad(stops, y0, y1):
    t = np.clip((yy - y0) / (y1 - y0), 0, 1); out = np.zeros((H, W, 3), np.float32)
    for i in range(3): out[..., i] = np.interp(t, [s[0] for s in stops], [col(s[1])[i] for s in stops])
    return out

HOR = 640
img_ = vgrad([(0, '#3f86b8'), (0.55, '#8cc0d4'), (1, '#f6dca0')], 150, HOR)
# sunburst
SX, SY = 300, 320
ang = np.arctan2(yy - SY, xx - SX); rr = np.hypot(xx - SX, yy - SY)
rays = sstep(0.1, 0.5, np.sin(ang * 14))
img_ = mix(img_, solid(H, W, '#f7c85a'), rays * sstep(1100, 200, rr) * 0.55)
img_ = mix(img_, solid(H, W, '#fff0b0'), sstep(700, 100, rr) * 0.8)

# clouds
cl = Mask(W, H, 1)
for cx, cy, s in ((760, 330, 1.0), (1150, 250, 0.8), (1900, 380, 0.9), (560, 560, 0.6)):
    for _ in range(9):
        cl.ell(cx + r.normal(0, 90 * s), cy + r.normal(0, 14 * s), r.uniform(50, 110) * s, r.uniform(22, 45) * s)
clm = blur(cl.get(), 5)
img_ = mix(img_, vgrad([(0, '#fffaf0'), (1, '#e8c8a8')], 200, 600), clm * 0.85)

# headland
hl = Mask(W, H)
hl.poly([(0, HOR + 2)] + [(x, HOR - 70 * math.exp(-((x - 120) / 260) ** 2) - 30 * math.exp(-((x - 520) / 200) ** 2) - 6 * math.sin(x / 40)) for x in range(0, 900, 20)] + [(900, HOR + 2)])
hl.poly([(W, HOR + 2)] + [(x, HOR - 110 * math.exp(-((x - 2000) / 300) ** 2) - 5 * math.sin(x / 30)) for x in range(W, 1300, -20)] + [(1300, HOR + 2)])
img_ = mix(img_, solid(H, W, '#6f8fa0'), hl.get() * 0.9)

# sea
sea = vgrad([(0, '#2f6f98'), (0.4, '#3f93a8'), (1, '#6fb8b0')], HOR, 900)
img_ = mix(img_, sea, sstep(HOR - 1, HOR + 1, yy))
wv = Mask(W, H); dk = Mask(W, H); gl = Mask(W, H)
for _ in range(900):
    t = r.random() ** 1.3; y = HOR + 6 + t * 300; x = r.uniform(-50, W); L = 10 + t * 90 * r.uniform(0.5, 1.5); wd = 1.5 + t * 6
    pts = [(x + L * u, y - math.sin(u * math.pi) * wd * 0.8) for u in np.linspace(0, 1, 6)]
    (wv if r.random() < 0.55 else dk).line(pts, wd, int(r.uniform(90, 230)))
    if abs(x - SX) < 60 + t * 260: gl.line(pts, wd * 1.2)
img_ = mix(img_, solid(H, W, '#245a80'), dk.get() * 0.6)
img_ = mix(img_, solid(H, W, '#bfe4e0'), wv.get() * 0.7)
img_ = mix(img_, solid(H, W, '#ffe9a0'), gl.get() * 0.9)

# sailboat
def boat(x, y, s):
    global img_
    m = Mask(W, H).poly([(x - 60 * s, y), (x + 60 * s, y), (x + 45 * s, y + 14 * s), (x - 45 * s, y + 14 * s)])
    img_ = mix(img_, solid(H, W, '#8a3a2a'), m.get())
    m = Mask(W, H).poly([(x, y - 150 * s), (x, y - 8 * s), (x + 62 * s, y - 8 * s)])
    img_ = mix(img_, solid(H, W, '#fff6e0'), m.get())
    m = Mask(W, H).poly([(x - 8 * s, y - 120 * s), (x - 8 * s, y - 8 * s), (x - 52 * s, y - 8 * s)])
    img_ = mix(img_, solid(H, W, '#e8d8b8'), m.get())
boat(1290, 800, 0.7)

# pier
pm = Mask(W, H)
pm.poly([(W, 700), (1250, 668), (1250, 674), (W, 716)])
for i in range(16):
    t = i / 15; x = 1250 + t * 800; y = 672 + t * 40; pm.line([(x, y), (x, y + 12 + t * 40)], 2 + t * 6)
img_ = mix(img_, solid(H, W, '#5a4a48'), pm.get() * 0.85)

# sand and surf
shore = 880 + 40 * np.sin(xx / 420 + 1) + 12 * np.sin(xx / 130) - (xx / W) * 30
sand = vgrad([(0, '#e8c890'), (1, '#c89a60')], 840, H)
sand = sand * (0.93 + 0.12 * noise(H, W, 60, 3, 4, False))[..., None]
img_ = mix(img_, solid(H, W, '#fbf6ea'), sstep(-34, -6, yy - shore + (noise(H, W, 40, 4, 3, False) - 0.5) * 40) * 0.9)
img_ = mix(img_, sand, sstep(-2, 4, yy - shore))

# parasols on the sand
def parasol(x, y, s, c1):
    global img_
    m = Mask(W, H).line([(x, y), (x + 10 * s, y + 120 * s)], 6 * s); img_ = mix(img_, solid(H, W, '#6a4a30'), m.get())
    for i in range(6):
        a0, a1 = math.pi + i * math.pi / 6, math.pi + (i + 1) * math.pi / 6
        m = Mask(W, H).poly([(x, y - 10 * s), (x + math.cos(a0) * 110 * s, y + 20 * s + math.sin(a0) * 70 * s), (x + math.cos(a1) * 110 * s, y + 20 * s + math.sin(a1) * 70 * s), (x + math.cos(a1) * 110 * s, y + 30 * s), (x + math.cos(a0) * 110 * s, y + 30 * s)])
        img_ = mix(img_, solid(H, W, c1 if i % 2 else '#fbf0d8'), m.get())

# gulls
gm2 = Mask(W, H)
for x, y, s in ((640, 420, 1), (720, 380, 0.7), (1000, 330, 0.8), (200, 560, 0.8)):
    gm2.line(bez((x - 30 * s, y), (x - 14 * s, y - 16 * s), (x, y)), 4 * s); gm2.line(bez((x, y), (x + 14 * s, y - 16 * s), (x + 30 * s, y)), 4 * s)
img_ = mix(img_, solid(H, W, '#f8f8f0'), gm2.get())

# the sun itself, a cut-out star
def star(cx, cy, R0, R1, n, ph=0.0):
    return [(cx + math.cos(ph + i * math.pi / n) * (R1 if i % 2 == 0 else R0), cy + math.sin(ph + i * math.pi / n) * (R1 if i % 2 == 0 else R0)) for i in range(2 * n)]
star1 = Mask(W, H).poly(star(SX, SY, 150, 290, 12, 0.1)).get()
star2 = Mask(W, H).poly(star(SX, SY, 140, 220, 12, 0.1 + math.pi / 12)).get()
sunC = mix(solid(H, W, '#f6b030'), solid(H, W, '#e8702a'), sstep(150, 290, rr))
img_ = mix(img_, sunC, star1)
img_ = mix(img_, solid(H, W, '#f8cc48'), star2)
img_ = mix(img_, mix(solid(H, W, '#fff2a8'), solid(H, W, '#f6b83a'), sstep(20, 140, np.hypot(xx - SX + 30, yy - SY + 30))), sstep(128, 125, rr))

# ---------------------------------------------------------------- silhouette of the board
top = 430 + 30 * np.sin(xx / 300)
body = (yy > top).astype(np.float32)
# arch behind the lettering
arch = Mask(W, H).poly([(60, H)] + bez((60, 520), (300, 250), (900, 250), (1300, 470)) + [(1500, 560), (W - 10, 520), (W - 10, H)])
# the ribbon
rib_c = np.array(bez((300, 400), (650, 130), (1200, 150), (1660, 560), n=80))
def band(c, w0, w1=None):
    w1 = w0 if w1 is None else w1
    t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); nrm = np.stack([-t[:, 1], t[:, 0]], 1)
    w = np.linspace(w0, w1, len(c))[:, None]
    return [tuple(p) for p in np.concatenate([c + nrm * w, (c - nrm * w)[::-1]])]
rib = Mask(W, H).poly(band(rib_c, 62, 54)).get()
# halo of board around her
figd = ndi.binary_dilation(figA > 0.5, iterations=14)
halo = Mask(W, H).ell(PX + 190, 500, 330, 330).get()
shape = np.maximum.reduce([body, arch.get(), rib, star1, star2, halo, figd.astype(np.float32)])
shape = np.maximum(shape, (np.hypot(xx - SX, yy - SY) < 160).astype(np.float32))
# an opening behind the arm, through which the works show
hole = Mask(W, H).poly(bez((760, 330), (1000, 220), (1300, 280), (1400, 520)) + bez((1400, 520), (1250, 540), (1000, 470), (760, 330))).get()
shape = np.clip(shape - hole * (1 - rib) * (1 - figd) * (1 - halo), 0, 1)
shape[:, :8] = 0; shape[:, -8:] = 0; shape[-6:] = 0; shape[:6] = 0
shape = ndi.binary_fill_holes(shape > 0.5) & ~((hole > 0.5) & (shape < 0.5))
shape = sstep(0.4, 0.6, blur(shape.astype(np.float32), 3))

# a warm glow behind her
hr = np.hypot(xx - PX - 200, yy - 480)
img_ = mix(img_, solid(H, W, '#f8d890'), sstep(380, 100, hr) * 0.75 * sstep(HOR + 40, HOR - 60, yy))
# ribbon paint
img_ = mix(img_, vgrad([(0, '#fdf3d8'), (1, '#e6c890')], 200, 480), rib)
edge = np.clip(rib - ndi.grey_erosion(rib, size=9), 0, 1)
img_ = mix(img_, solid(H, W, '#c8402c'), edge)
img_ = mix(img_, sunC, star1); img_ = mix(img_, solid(H, W, '#f8cc48'), star2)
img_ = mix(img_, mix(solid(H, W, '#fff2a8'), solid(H, W, '#f6b83a'), sstep(20, 140, np.hypot(xx - SX + 30, yy - SY + 30))), sstep(128, 125, rr))

def along_text(text, c, f, size, t0, t1, fill):
    im = Image.new('RGBA', (W, H)); F = font(f, size)
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    widths = [F.getlength(ch) + 4 for ch in text]; tot = sum(widths); s0 = seg[-1] * (t0 + t1) / 2 - tot / 2
    for ch, wd in zip(text, widths):
        s = s0 + wd / 2; s0 += wd
        i = min(len(c) - 2, np.searchsorted(seg, s)); p = c[i]; t = c[i + 1] - c[i]
        g = Image.new('RGBA', (size * 2, size * 2)); ImageDraw.Draw(g).text((size, size), ch, font=F, fill=fill, anchor='mm')
        g = g.rotate(-math.degrees(math.atan2(t[1], t[0])), Image.BICUBIC)
        im.alpha_composite(g, (int(p[0] - size), int(p[1] - size)))
    return arr(im)
tx = along_text('Come to', rib_c, 'serifi', 96, 0.2, 0.52, (40, 90, 140, 255))
img_ = mix(img_, tx[..., :3], tx[..., 3])

img_ = kuwahara(img_, 5)

# ---------------------------------------------------------------- lettering
def lettering(text, f, size, cx, cy, rot, maxw, fill, edge, shadow, depth=14, stroke=8):
    global img_
    def layer(sw=0):
        im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
        F = font(f, size); k = min(1, maxw / F.getlength(text)); F = font(f, int(size * k))
        d.text((cx, cy), text, font=F, fill=255, anchor='mm', stroke_width=sw, stroke_fill=255)
        return arr(im.rotate(rot, Image.BICUBIC, center=(cx, cy)))
    core, out = layer(3), layer(stroke + 3)
    shd = np.zeros_like(core)
    for i in range(1, depth + 1, 2): shd = np.maximum(shd, np.roll(out, (i, i), (0, 1)))
    img_ = mix(img_, solid(H, W, shadow), shd * 0.9)
    img_ = mix(img_, solid(H, W, edge), out)
    img_ = mix(img_, fill if isinstance(fill, np.ndarray) else solid(H, W, fill), core)
lettering('Shell Beach', 'script', 280, 690, 650, 5, 1040, vgrad([(0, '#f0604a'), (1, '#c02a28')], 540, 760), '#fff4dc', '#1e3a5a', 18, 9)
lettering("The water's fine!", 'brush', 150, 700, 915, 3, 780, '#1f5a86', '#fff4dc', '#8a5a30', 8, 7)

# ---------------------------------------------------------------- her
img_ = mix(img_, img_ * 0.6, blur(np.roll(figA, (10, 16), (0, 1)), 10) * 0.6)
img_ = mix(img_, figC, figA)

# ---------------------------------------------------------------- weathering
def weather(a, seed, boards=True, keep=0.0):
    h, w = a.shape[:2]; X, Y = grid(h, w)
    g = a.mean(-1, keepdims=True)
    a = g + (a - g) * 0.78                                   # faded
    a = a * 0.86 + col('#b8a888') * 0.12
    a = a * col('#f4ecd8')
    n1 = noise(h, w, 300, seed, 5, False); n2 = noise(h, w, 50, seed + 1, 4, False)
    a = a * (0.9 + 0.14 * n1)[..., None]
    # brush marks
    br = ndi.uniform_filter1d(rng(seed).random((h, w)).astype(np.float32), 25, axis=1)
    br = ndi.rotate(br, 20, reshape=False, mode='reflect')
    a = a * (1 + (br - 0.5) * 0.25)[..., None]
    # rain streaks
    st = ndi.zoom(rng(seed + 2).random((6, w // 6 + 1)).astype(np.float32), (h / 6, 6), order=1)[:h, :w]
    st = sstep(0.6, 1.0, st) * sstep(0.3, 0.8, noise(h, w, 200, seed + 3, 3, False))
    a = mix(a, a * col('#6a5a40'), st * 0.3 * (1 - 0.6 * keep))
    # flaking paint
    fl = sstep(0.80, 0.82, noise(h, w, 120, seed + 4, 5, False) * 0.65 + noise(h, w, 14, seed + 5, 2, False) * 0.35 - 0.02) * (1 - keep)
    wood = solid(h, w, '#8a7a64') * (0.8 + 0.3 * n2)[..., None]
    a = mix(a, a * 0.6, np.clip(blur(fl, 2) - fl, 0, 1) * 1.5)
    a = mix(a, wood, fl * 0.7)
    if boards:
        bw = 64; X = X + 30
        k = (X // bw).astype(int); tone = rng(seed + 6).uniform(0.94, 1.04, k.max() + 1).astype(np.float32)[k]
        a = a * tone[..., None]
        seam = np.minimum(X % bw, bw - X % bw)
        a = a * (0.78 + 0.22 * sstep(0, 2.0, seam))[..., None]
        for y in (340, 690):
            a = a * (0.82 + 0.18 * sstep(0, 2.5, np.abs(Y - y)))[..., None]
        a = a * (1 - 0.3 * sstep(h * 0.8, h, Y))[..., None]
    return np.clip(a, 0, 1)

out = weather(img_, 11, True, figA)
# a painted rim inside the cut edge
rim = np.clip(shape - ndi.grey_erosion(shape, size=13), 0, 1)
out = mix(out, solid(H, W, '#d8c8a0') * 0.85, rim * 0.8)

def bleed(a, m):
    i = ndi.distance_transform_edt(m < 0.5, return_distances=False, return_indices=True); return a[i[0], i[1]]
save('shellsign', np.dstack([bleed(out, shape), shape]), 84)

# ---------------------------------------------------------------- the arm
ys, xs = np.where(armC_A > 0.3)
x0, x1, y0, y1 = xs.min() - 24, xs.max() + 24, ys.min() - 24, ys.max() + 24
am = armC_A[y0:y1, x0:x1]; ac = figC[y0:y1, x0:x1]
cut = sstep(0.4, 0.6, blur(ndi.binary_dilation(am > 0.5, iterations=7).astype(np.float32), 2))
ac = mix(solid(*am.shape, '#d8c8a0'), ac, am)
ac = weather(ac, 21, False, 1.0)
save('shellarm', np.dstack([bleed(ac, cut), cut]), 86)

# ---------------------------------------------------------------- outlines
def rdp(P, eps):
    if len(P) < 3: return P
    a, b = P[0], P[-1]; ab = b - a; L = np.linalg.norm(ab) + 1e-9
    d = np.abs(ab[0] * (P[:, 1] - a[1]) - ab[1] * (P[:, 0] - a[0])) / L
    i = d.argmax()
    return np.vstack([rdp(P[:i + 1], eps)[:-1], rdp(P[i:], eps)]) if d[i] > eps else np.vstack([a, b])
def outlines(m, eps=3.0, inset=3):
    m = ndi.binary_erosion(m > 0.5, iterations=inset).astype(np.float32)
    cs = plt.contour(np.pad(blur(m, 1.5), 2), [0.5]); plt.close()
    res = []
    for p in cs.allsegs[0]:
        p = p - 2
        if len(p) < 200: continue
        h = len(p) // 2; q = np.vstack([rdp(p[:h + 1], eps)[:-1], rdp(p[h:], eps)[:-1]])
        area = 0.5 * np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1])
        res.append((abs(area), q))
    res.sort(key=lambda t: -t[0]); return [q for _, q in res]

O = outlines(shape)
AO = outlines(cut, 2.5, 2)
k = MW / W
tip = np.array([xs[ys.argmin()], ys.min()])
data = dict(w=MW, h=MH, pivot=M(PX, PY),
            arm=[round((x0 - PX) * k, 3), round((PY - y1) * k, 3), round((x1 - x0) * k, 3), round((y1 - y0) * k, 3)],
            reach=round(float(np.hypot(*(tip - [PX, PY])) * k), 2), rest=round(float(math.atan2(tip[0] - PX, PY - tip[1])), 3),
            face=M(PX + (face[0] - piv[0]) * S, PY + (face[1] - piv[1]) * S), sun=M(SX, SY),
            outline=[M(*p) for p in O[0]], holes=[[M(*p) for p in q] for q in O[1:]],
            armCut=[[round((p[0] + x0 - PX) * k, 3), round((PY - p[1] - y0) * k, 3)] for p in AO[0]])
js = os.path.normpath(os.path.join(HERE, '../../../games/dark-city/js/acts/act1/signcut.js'))
open(js, 'w').write('// Outlines of the Shell Beach sign in metres, written by tests/dark-city/act1/sign.py.\n// Origin at the bottom centre of the board; `arm` is [x, y, w, h] about the pivot; `rest` leans the hand from upright.\nexport default ' + json.dumps(data, separators=(',', ':')) + ';\n')
print({k: (v if not isinstance(v, list) or len(v) < 5 else len(v)) for k, v in data.items()})

prev = Image.new('RGB', (W, H), (20, 24, 26)); prev.paste(img(out), (0, 0), img(shape)); prev.paste(img(ac), (x0, y0), img(cut))
prev.resize((1280, 640)).save('/tmp/a1/sign.jpg' if os.path.isdir('/tmp/a1') else f'{SRC}/sign.jpg', quality=88)
