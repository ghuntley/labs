"""Paints the decal atlas: decals.webp (colour + alpha) and decals_n.webp (normal xy, roughness).
Layout: 6 x 5 cells of 384 px, mirrored in nature/decalmap.js.   python3 tests/shrek/nature/decals.py"""
import os, sys, math, json
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../gfx'))
from fetch import out, get, GAME, CACHE
from gen import fbm, cells, norm, grid, rng, ss, col, mix, strokes

N = 512; O = 384
X, Y = grid(N); DX, DY = X - .5, Y - .5; R = np.hypot(DX, DY) * 2; A = np.arctan2(DY, DX)
EDGE = ss(0, .04, np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)))


def blob(seed, rad=.62, rough=.12, soft=.08):
    f = fbm(N, 3, 5, seed)
    return ss(soft, -soft, R - rad + f * rough)


def canvas(): return np.zeros((N, N), np.float32)


def poly(m, pts, v=1.): cv2.fillPoly(m, [np.round(np.asarray(pts) * N * 8).astype(np.int32)], float(v), cv2.LINE_AA, 3)


def line(m, pts, w, v=1.): cv2.polylines(m, [np.round(np.asarray(pts) * N * 8).astype(np.int32)], False, float(v), max(1, int(w)), cv2.LINE_AA, 3)


def disc(m, c, r, v=1., ry=None, ang=0): cv2.ellipse(m, (int(c[0] * N * 8), int(c[1] * N * 8)), (int(r * N * 8), int((ry or r) * N * 8)), ang, 0, 360, float(v), -1, cv2.LINE_AA, 3)


def flat(h): return np.broadcast_to(col(h), (N, N, 3)).copy()


def res(c, a, h=None, rough=.8):
    a = np.clip(a, 0, 1) * EDGE
    return np.clip(c, 0, 1), a, (a * .5 if h is None else h), np.broadcast_to(rough, (N, N)) if np.isscalar(rough) else rough


def mud_splat(s):
    r = rng(s); m = ss(.03, -.03, R - .42 + fbm(N, 3, 3, s) * .1)
    for i in range(18):
        a = r.uniform(0, 6.28); d = np.array([math.cos(a), math.sin(a)]); q = np.array([-d[1], d[0]]); L = r.uniform(.24, .4); c0 = np.array([.5, .5]); w = r.uniform(.02, .05)
        poly(m, [c0 + d * .12 + q * w, c0 + d * L, c0 + d * .12 - q * w])
        disc(m, c0 + d * (L + .015), r.uniform(.006, .018), 1, .01, math.degrees(a))
        disc(m, np.array([.5, .5]) + d * r.uniform(.25, .46) + r.normal(0, .03, 2), r.uniform(.004, .012))
    m = ss(.3, .6, ndimage.gaussian_filter(m, 2) + fbm(N, 20, 3, s + 1) * .08)
    h = ndimage.gaussian_filter(m, 6) + fbm(N, 12, 4, s + 2) * .12
    return res(mix(col('#3a2a1a'), col('#5a4430'), norm(fbm(N, 8, 4, s + 3))), m * .95, h, .35 + .3 * norm(fbm(N, 6, 3, s)))


def scorch(s):
    streak = fbm(N, 3, 4, s); rays = np.interp(A, np.linspace(-3.15, 3.15, 40), rng(s).uniform(-1, 1, 40))
    a = ss(1.05, .2, R * 1.2 + streak * .1 + rays * .08)
    c = mix(col('#0e0c0b'), col('#3a2c20'), ss(.2, .9, R))
    return res(c, a * .92, fbm(N, 16, 3, s) * .1, .95)


def crack_lines(s, n=7, L=.42, w=7):
    r = rng(s); m = canvas(); g = canvas()
    def br(p, a, l, w, d):
        p = np.array(p, float); k = int(l / .03)
        for i in range(k):
            a += r.normal(0, .35); q = p + np.array([math.cos(a), math.sin(a)]) * .03
            ww = max(1, w * (1 - i / k)); line(m, [p, q], ww); line(g, [p, q], ww * 3)
            if d and r.random() < .18: br(q, a + r.choice([-1, 1]) * r.uniform(.5, 1), l * .5, ww * .7, d - 1)
            p = q
    for i in range(n): br((.5, .5), i / n * 6.28 + r.uniform(-.4, .4), L * r.uniform(.6, 1.05), w, 2)
    return m, ndimage.gaussian_filter(g, 5)


def crack(s):
    m, g = crack_lines(s)
    return res(flat('#15110e'), np.maximum(m * .95, g * .3), -ndimage.gaussian_filter(m, 1.5), .95)


def cracks_glow(s):
    m, g = crack_lines(s, 8, .45, 9)
    d1, d2, _ = cells(N, 30, s, warp=.03); v = (1 - ss(0, .01, d2 - d1)) * ss(.1, -.2, R - .5 + fbm(N, 3, 2, s) * .12)
    m = np.maximum(m, v); g = ndimage.gaussian_filter(m, 7)
    c = mix(col('#1a0e0a'), col('#ff5a10'), np.clip(g * 2.2, 0, 1)); c = mix(c, col('#ffd060'), ss(.5, 1, ndimage.gaussian_filter(m, 1.5)))
    return res(c, np.maximum(m, np.clip(g * 2.5, 0, .85) * ss(1, .6, R)), -m, .9)


def moss(s):
    f = fbm(N, 40, 3, s + 1); b = ss(.15, -.15, R - .6 + fbm(N, 3, 3, s) * .16)
    a = ss(.3, .65, b + f * .15 + fbm(N, 10, 2, s + 5) * .15)
    c = mix(col('#26340f'), col('#56682a'), norm(f + fbm(N, 5, 3, s + 2)))
    return res(c, a, ndimage.gaussian_filter(a, 3) + f * .2, .95)


def grime(s):
    st = fbm(N, 6, 3, s, aniso=(3, .3)); f = fbm(N, 3, 4, s + 1)
    a = ss(.0, .25, Y + f * .05) * ss(.95, .2, Y + st * .12) * ss(1, .4, abs(DX) * 2 + f * .1)
    a = np.clip(a * (.6 + .2 * st + .15 * f), 0, 1)
    return res(mix(col('#1e1810'), col('#3a3020'), norm(f)), a * .8, f * .05, .9)


def stain(s):
    f = fbm(N, 2, 3, s); d = R - .55 + f * .12
    body = ss(.03, -.03, d); rim = np.exp(-(d / .03) ** 2)
    d2 = np.hypot(DX - .12, DY + .08) * 2 - .3 + f * .1
    a = body * (.25 + .15 * norm(fbm(N, 10, 4, s + 1))) + rim * .4 + np.exp(-(d2 / .03) ** 2) * .25
    return res(flat('#4a3018'), a, f * .03, .6)


def footprints(s):
    m = canvas(); r = rng(s)
    for i in range(4):
        x = .5 + (.09 if i % 2 else -.09); y = .86 - i * .24; ang = (8 if i % 2 else -8) + r.normal(0, 4)
        disc(m, (x, y - .03), .05, 1, .065, ang); disc(m, (x, y + .06), .036, 1, .04, ang)
    m = ndimage.gaussian_filter(m, 2.5); f = fbm(N, 20, 3, s)
    return res(flat('#2a1e14'), np.clip(m * (.6 + f * .08), 0, 1), -m, .8)


def ogre_prints(s):
    m = canvas()
    for i, (x, y, sg) in enumerate([(.36, .68, -1), (.64, .34, 1)]):
        disc(m, (x, y), .1, 1, .12); disc(m, (x, y + .15), .075, 1, .08)
        for k in range(4): disc(m, (x + sg * (.07 - k * .05) * -1, y - .14 + abs(k - .5) * .015), .03 - k * .004)
    m = ndimage.gaussian_filter(m, 3); f = fbm(N, 16, 3, s)
    return res(flat('#2a1e14'), np.clip(m * (.7 + f * .08), 0, 1), -m, .7)


def scatter(s, pal, n, L, W, shape=1.):
    r = rng(s); C = np.zeros((N, N, 3), np.float32); C[:] = col(pal[0]); M = canvas(); H = canvas()
    t = np.linspace(0, 1, 10); prof = np.sin(np.pi * t ** shape) ** .8
    for k in range(n):
        a = r.uniform(0, 6.28); d = .4 * math.sqrt(r.random()); c = np.array([.5 + math.cos(a) * d, .5 + math.sin(a) * d])
        b = r.uniform(0, 6.28); u = np.array([math.cos(b), math.sin(b)]); v = np.array([-u[1], u[0]]); l = L * r.uniform(.7, 1.3); w = W * r.uniform(.8, 1.2)
        mid = c + (t[:, None] - .5) * l * u; P1 = mid + prof[:, None] * w * v; P2 = mid - prof[:, None] * w * v
        cc = col(pal[r.integers(len(pal))]) * r.uniform(.8, 1.15)
        sh = canvas(); poly(sh, np.concatenate([P1, P2[::-1]]) + .006); C *= (1 - ndimage.gaussian_filter(sh, 2) * .35)[..., None]
        for P, k2 in ((P1, 1.), (P2, .85)):
            q = [np.round(np.concatenate([P, mid[::-1]]) * N * 8).astype(np.int32)]
            cv2.fillPoly(C, q, tuple(float(z) for z in cc * k2), cv2.LINE_AA, 3); cv2.fillPoly(M, q, 1., cv2.LINE_AA, 3); cv2.fillPoly(H, q, .3 + .7 * k / n, cv2.LINE_AA, 3)
    return res(C, M, ndimage.gaussian_filter(H, 1.5) * .5, .7)


def leaves(s): return scatter(s, ['#7a5228', '#8e6a30', '#5e4024', '#a07a38', '#6a5a2a'], 70, .11, .03)
def petals(s): return scatter(s, ['#e8a0b0', '#f4e8e8', '#c83a48', '#f0c0c8', '#e07080'], 110, .05, .02, 1.4)


def straw(s):
    H, I = strokes(N, 350, .16, .006, s)
    m = (H > .05) * ss(.2, -.2, R - .7 + fbm(N, 3, 2, s) * .1)
    return res(mix(col('#8a6c30'), col('#d0b060'), H * .7 + I * .3), ss(.2, .5, m), H * .5, .85)


def puddle(s):
    f = fbm(N, 2, 3, s); d = R - .6 + f * .13
    wet = ss(.25, 0, d); water = ss(.02, -.04, d)
    c = mix(col('#2a2018'), col('#1c1a16'), water)
    return res(c, np.maximum(wet * .55, water * .85), -water * .2, .7 - .66 * water)


def soot(s):
    f = fbm(N, 3, 4, s, aniso=(2, .6)); w = .3 + (1 - Y) * .6
    a = ss(1, .1, np.abs(DX) * 2 / w + f * .12) * ss(0, .5, Y + f * .08) * ss(1, .85, Y)
    return res(flat('#0c0a09'), np.clip(a * (.85 + f * .1), 0, .95), f * .05, 1)


def cobweb(s):
    m = canvas(); r = rng(s); c = np.array([.04, .04]); n = 9; angs = np.linspace(.05, 1.52, n) + r.normal(0, .03, n)
    D = [np.array([math.cos(a), math.sin(a)]) for a in angs]
    for d in D: line(m, [c, c + d * 1.0], 2)
    for k in range(1, 16):
        rr = k * .058
        for i in range(n - 1):
            if r.random() < .08: continue
            p, q = c + D[i] * rr, c + D[i + 1] * rr; mid = (p + q) / 2; mid = c + (mid - c) * .94
            line(m, [p, mid, q], 1.5, .8)
    return res(flat('#d8d8d0'), m * .7 * ss(1.05, .7, np.hypot(X, Y)), m * .1, .6)


def spill(s):
    """Pale liquid splash, tinted at runtime."""
    r = rng(s); m = ss(.03, -.03, R - .45 + fbm(N, 3, 3, s) * .12)
    for i in range(30):
        a = r.uniform(0, 6.28); d = r.uniform(.25, .45); disc(m, (.5 + math.cos(a) * d, .5 + math.sin(a) * d), r.uniform(.005, .02))
    m = ss(.3, .6, ndimage.gaussian_filter(m, 2))
    return res(flat('#f0f0f0') * (.9 + .1 * norm(fbm(N, 8, 3, s)))[..., None], m * .9, ndimage.gaussian_filter(m, 4) * .3, .12)


def shadow(s): return res(flat('#000000'), ss(1, 0, R) ** 1.5 * .7, None, 1)


# ------------------------------------------------------------------ printed matter
def font(kind, size):
    f = {'sc': ('imfellenglishsc/IMFeENsc28P.ttf', 'IMFeENsc28P.ttf'), 'rm': ('imfellenglish/IMFeENrm28P.ttf', 'IMFeENrm28P.ttf'), 'bl': ('pirataone/PirataOne-Regular.ttf', 'PirataOne.ttf')}[kind]
    return ImageFont.truetype(get('https://github.com/google/fonts/raw/main/ofl/' + f[0], f'{CACHE}/fonts/{f[1]}'), size)


PW, PH = 720, 1000


def paper(s, tone='#e6d2a4'):
    r = rng(s); m = Image.new('L', (PW, PH), 0); d = ImageDraw.Draw(m)
    pts = []
    for (ax, ay, bx, by) in [(20, 20, PW - 20, 20), (PW - 20, 20, PW - 20, PH - 20), (PW - 20, PH - 20, 20, PH - 20), (20, PH - 20, 20, 20)]:
        for t in np.linspace(0, 1, 40, endpoint=False): pts.append((ax + (bx - ax) * t + r.normal(0, 3), ay + (by - ay) * t + r.normal(0, 3)))
    d.polygon(pts, fill=255)
    d.polygon([(PW - 20, PH - 110), (PW, PH - 130), (PW, PH), (PW - 130, PH), (PW - 110, PH - 20), (PW - 60, PH - 50)], fill=0)
    return np.asarray(m, np.float32) / 255


def up(a): return cv2.resize(a.astype(np.float32), (PW, PH))


def printed(s, draw, tone='#e2cc9c', ink='#2e2016'):
    a = paper(s); im = Image.new('RGBA', (PW, PH), (0, 0, 0, 0)); draw(ImageDraw.Draw(im), im)
    art = np.asarray(im, np.float32) / 255
    f = up(fbm(N, 4, 5, s)); g = up(fbm(N, 30, 3, s + 1)); edge = ndimage.gaussian_filter(a, 25)
    c = mix(col(tone), col('#a88a58'), np.clip(.25 + f * .2 + (1 - edge) * 1.6, 0, 1))
    yy, xx = np.mgrid[0:PH, 0:PW]; fold = np.exp(-((yy - PH / 2) / 4.) ** 2) + np.exp(-((xx - PW / 2) / 4.) ** 2)
    k = (art[..., 3] * np.clip(.92 + g * .08, 0, 1))[..., None]
    c = c * (1 - k) + art[..., :3] * k * (.9 + .1 * c)
    c = c * (1 - fold[..., None] * .15)
    return fit(c, a, (g * .1 + fold * .5 + f * .3), .8)


def fit(c, a, h, rough):
    """Letterbox into a square cell."""
    w = int(N * PW / PH); x0 = (N - w) // 2
    C = np.zeros((N, N, 3)); C[:] = c[PH // 2, 60]; A_ = np.zeros((N, N)); H = np.zeros((N, N))
    C[:, x0:x0 + w] = cv2.resize(c.astype(np.float32), (w, N), interpolation=cv2.INTER_AREA); A_[:, x0:x0 + w] = cv2.resize(a.astype(np.float32), (w, N), interpolation=cv2.INTER_AREA)
    H[:, x0:x0 + w] = cv2.resize(h.astype(np.float32), (w, N), interpolation=cv2.INTER_AREA)
    return C, A_, H, np.full((N, N), rough)


def text(d, y, t, kind, size, fill=(46, 32, 22, 255), maxw=600):
    f = font(kind, size)
    while d.textlength(t, font=f) > maxw: size -= 4; f = font(kind, size)
    d.text((PW / 2, y), t, font=f, fill=fill, anchor='mm')


def ogre_face(d, cx, cy, k, ink=(46, 32, 22, 255), skin=(120, 140, 60, 255)):
    P = lambda x, y: (cx + x * k, cy + y * k)
    for sg in (-1, 1):
        d.polygon([P(sg * 90, -60), P(sg * 170, -130), P(sg * 160, -100), P(sg * 95, -30)], fill=skin, outline=ink, width=6)
        d.ellipse([P(sg * 172 - 16, -140), P(sg * 172 + 16, -96)], fill=(80, 90, 40, 255), outline=ink, width=6)
    d.ellipse([P(-120, -140), P(120, 150)], fill=skin, outline=ink, width=8)
    for sg in (-1, 1):
        d.ellipse([P(sg * 48 - 24, -50), P(sg * 48 + 24, -14)], fill=(240, 230, 200, 255), outline=ink, width=5)
        d.ellipse([P(sg * 44 - 8, -42), P(sg * 44 + 8, -24)], fill=ink)
        d.line([P(sg * 85, -80), P(sg * 15, -52)], fill=ink, width=14)
    d.ellipse([P(-30, -20), P(30, 30)], fill=(105, 125, 50, 255), outline=ink, width=5)
    d.chord([P(-75, 40), P(75, 130)], 190, 350, fill=(70, 30, 25, 255), outline=ink, width=6)
    for i in range(-3, 4): d.rectangle([P(i * 16 - 6, 52 + abs(i) * 5), P(i * 16 + 6, 66 + abs(i) * 5)], fill=(235, 225, 190, 255))


def wanted(s):
    def dr(d, im):
        text(d, 110, 'WANTED', 'bl', 170); d.rectangle([110, 200, 610, 640], outline=(46, 32, 22, 255), width=8)
        ogre_face(d, 360, 420, 1.3); text(d, 710, 'Large, Green & Grumpy', 'sc', 64)
        text(d, 800, 'Reward: 50 Crowns', 'sc', 80); text(d, 890, 'Do not approach. Do not sniff.', 'rm', 40)
    return printed(s, dr)


def wanted2(s):
    def dr(d, im):
        ink = (46, 32, 22, 255)
        text(d, 110, 'BOUNTY', 'bl', 160); d.rectangle([110, 200, 610, 640], outline=ink, width=8)
        # a witch's hat over a broom
        d.polygon([(360, 240), (250, 520), (470, 520)], fill=(70, 50, 80, 255), outline=ink, width=7)
        d.ellipse([170, 490, 550, 570], fill=(70, 50, 80, 255), outline=ink, width=7)
        d.rectangle([262, 470, 458, 505], fill=(170, 130, 50, 255), outline=ink, width=5)
        for x, y in [(190, 300), (530, 330), (500, 250)]: d.regular_polygon((x, y, 22), 5, fill=(170, 130, 50, 255))
        text(d, 710, 'For Fairy Folk of All Sorts', 'sc', 60); text(d, 800, 'Paid on Delivery', 'sc', 80); text(d, 890, 'By order of the Crown', 'rm', 40)
    return printed(s, dr)


def poster(s):
    def dr(d, im):
        red, blue, gold, ink = (150, 30, 40, 255), (40, 60, 130, 255), (200, 150, 40, 255), (50, 36, 26, 255)
        d.rectangle([60, 60, 660, 940], outline=red, width=10); d.rectangle([80, 80, 640, 920], outline=gold, width=4)
        text(d, 160, 'Grand Tourney', 'bl', 120, red, 520)
        # crossed lances behind a shield
        for sg in (-1, 1):
            d.line([(360 - sg * 200, 640), (360 + sg * 200, 260)], fill=ink, width=16)
            d.polygon([(360 + sg * 200, 260), (360 + sg * 120, 270), (360 + sg * 170, 320)], fill=red)
        shield(d, 360, 450, 1.0, blue, gold)
        text(d, 730, 'Knights! Prove Your Worth', 'sc', 56, ink, 520); text(d, 810, 'This Day at Noon', 'sc', 70, blue, 520); text(d, 880, 'Cheering is compulsory', 'rm', 38, ink, 520)
    return printed(s, dr, '#eee4cc')


def poster2(s):
    def dr(d, im):
        ink = (46, 32, 22, 255)
        text(d, 120, 'Notice', 'bl', 150)
        for i, t in enumerate(['All enchanted persons,', 'talking beasts, witches,', 'and assorted oddities', 'are to report at once', 'for resettlement.']): text(d, 270 + i * 70, t, 'rm', 52)
        d.ellipse([280, 660, 440, 820], fill=(140, 30, 30, 255), outline=(90, 20, 20, 255), width=8); d.regular_polygon((360, 740, 50), 8, outline=(200, 90, 80, 255))
        text(d, 890, 'No exceptions. No refunds.', 'sc', 44)
    return printed(s, dr)


def shield(d, cx, cy, k, a, b):
    P = lambda x, y: (cx + x * k, cy + y * k)
    out_ = [P(-130, -150), P(130, -150), P(130, 20)] + [P(130 * math.cos(t), 20 + 160 * math.sin(t)) for t in np.linspace(0, math.pi, 20)]
    d.polygon(out_, fill=a, outline=b, width=int(14 * k))
    d.polygon([P(-120, -20), P(0, -110), P(120, -20), P(120, 30), P(0, -60), P(-120, 30)], fill=b)
    # crown
    d.polygon([P(-60, 110), P(-70, 40), P(-30, 75), P(0, 25), P(30, 75), P(70, 40), P(60, 110)], fill=b)
    for x in (-70, 0, 70): d.ellipse([P(x - 10, (25 if x == 0 else 40) - 10), P(x + 10, (25 if x == 0 else 40) + 10)], fill=b)


def crest(s, a=(150, 28, 36, 255), b=(222, 176, 70, 255)):
    im = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for sg in (-1, 1):  # laurel
        for i in range(11):
            t = .35 + i * .2; x = 512 + sg * 400 * math.sin(t); y = 520 + 400 * math.cos(t)
            for o in (-1, 1):
                ang = t + o * .6; L = 70
                tip = (x + sg * math.cos(ang) * L * .9, y - math.sin(ang) * L)
                nx, ny = -(tip[1] - y) * .25, (tip[0] - x) * .25; mx, my = (x + tip[0]) / 2, (y + tip[1]) / 2
                d.polygon([(x, y), (mx + nx, my + ny), tip, (mx - nx, my - ny)], fill=b, outline=(110, 80, 30, 255), width=3)
    shield(d, 512, 500, 2.1, a, b)
    d.polygon([(352, 170), (330, 60), (420, 120), (512, 30), (604, 120), (694, 60), (672, 170)], fill=b, outline=(110, 80, 30, 255), width=6)
    art = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    f = fbm(N, 12, 4, s); c = art[..., :3] * (.92 + .05 * f[..., None])
    lum = art[..., :3].mean(-1)
    return res(c, art[..., 3] * np.clip(1.2 + f * .12, 0, 1), ndimage.gaussian_filter(lum, 1.5), .6 - lum * .3)


def crest2(s): return crest(s, (36, 56, 130, 255))


CELLS = [('mud_splat', mud_splat, 1), ('mud_splat', mud_splat, 2), ('scorch', scorch, 3), ('scorch', scorch, 4), ('crack', crack, 5), ('crack', crack, 6),
         ('moss', moss, 7), ('moss', moss, 8), ('grime', grime, 9), ('stain', stain, 10), ('stain', stain, 11), ('footprints', footprints, 12),
         ('leaves', leaves, 13), ('puddle', puddle, 14), ('poster', poster, 15), ('poster', poster2, 16), ('wanted', wanted, 17), ('wanted', wanted2, 18),
         ('crest', crest, 19), ('cracks_glow', cracks_glow, 20), ('soot', soot, 21), ('petals', petals, 22), ('crest', crest2, 23), ('ogre_prints', ogre_prints, 24),
         ('cobweb', cobweb, 25), ('spill', spill, 26), ('straw', straw, 27), ('shadow', shadow, 28), ('puddle', puddle, 29), ('grime', grime, 30)]


def one(i):
    _, f, s = CELLS[i]; c, a, h, r = f(s * 7)
    c, a, h, r = [np.asarray(v, np.float32) for v in (c, a, h, r)]
    m = a > .05
    if m.any() and not m.all():
        ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); c = c[ind[0], ind[1]]
    gy, gx = np.gradient(ndimage.gaussian_filter(h, 1.2) * 6)
    n = np.dstack([np.clip(.5 - gx, 0, 1), np.clip(.5 + gy, 0, 1), r])
    return cv2.resize(np.dstack([c, a]), (O, O), interpolation=cv2.INTER_AREA), cv2.resize(n.astype(np.float32), (O // 2, O // 2), interpolation=cv2.INTER_AREA)


if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(4) as p: R_ = p.map(one, range(len(CELLS)))
    cols, rows = 6, 5
    A_ = np.zeros((rows * O, cols * O, 4), np.float32); N_ = np.zeros((rows * O // 2, cols * O // 2, 3), np.float32)
    for i, (a, n) in enumerate(R_):
        x, y = i % cols, i // cols; A_[y * O:y * O + O, x * O:x * O + O] = a; N_[y * O // 2:(y + 1) * O // 2, x * O // 2:(x + 1) * O // 2] = n
    im = Image.fromarray((A_.clip(0, 1) * 255 + .5).astype(np.uint8))
    im.save(out('assets/nature/decals.webp'), 'WEBP', quality=85, alpha_quality=85, method=5, exact=True)
    Image.fromarray((N_.clip(0, 1) * 255 + .5).astype(np.uint8)).save(out('assets/nature/decals_n.webp'), 'WEBP', quality=80, method=5)
    open(os.path.join(GAME, 'nature/decalmap.js'), 'w').write('// Generated by tests/shrek/nature/decals.py.\nexport const DECALMAP = ' + json.dumps(dict(cols=cols, rows=rows, cells=[c[0] for c in CELLS])) + ';\n')
    if os.path.isdir('/tmp/ov'):
        bg = Image.new('RGBA', im.size, (130, 125, 115, 255)); bg.alpha_composite(im); bg.convert('RGB').resize((1536, 1280)).save('/tmp/ov/decals.jpg', quality=85)
