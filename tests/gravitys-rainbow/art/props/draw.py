# Lettering, dials, labels and documents drawn for decals.
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import core, fonts
from common import hexc, srgb2lin

def rgb(c, a=255): return tuple(int(v * 255) for v in hexc(c)) + (a,)
def arr(im): return np.asarray(im, np.float32) / 255
def font(f, s):
    core.USED.add('font:' + f); return fonts.font(f, int(s))

def text(s, f='stencil', px=96, track=0.0, pad=8, lead=1.15):
    """Coverage mask of one or more lines."""
    F = font(f, px); lines = s.split('\n')
    def width(l): return sum(F.getlength(ch) + track * px for ch in l) if track else F.getlength(l)
    W = int(max(width(l) for l in lines)) + pad * 2; H = int(px * lead * len(lines) + px * 0.3) + pad * 2
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    for i, l in enumerate(lines):
        x = (W - width(l)) / 2; y = pad + i * px * lead
        if track:
            for ch in l: d.text((x, y), ch, 255, F); x += F.getlength(ch) + track * px
        else: d.text((x, y), l, 255, F)
    bb = im.getbbox() or (0, 0, W, H); return arr(im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(W, bb[2] + pad), min(H, bb[3] + pad))))

class Canvas:
    def __init__(s, w, h, bg=None):
        s.w, s.h = w, h; s.im = Image.new('RGBA', (w, h), rgb(bg) if bg else (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im)
    def text(s, t, x, y, px, c='#201a14', f='old', anchor='mm', a=255): s.d.text((x, y), t, rgb(c, a), font(f, px), anchor=anchor); return s
    def fit(s, t, x, y, w, px, c='#201a14', f='old', **k):
        while font(f, px).getlength(t) > w and px > 8: px *= 0.94
        return s.text(t, x, y, px, c, f, **k)
    def rect(s, x0, y0, x1, y1, c=None, o=None, w=1, r=0): s.d.rounded_rectangle([x0, y0, x1, y1], r, rgb(c) if c else None, rgb(o) if o else None, w); return s
    def circ(s, x, y, r, c=None, o=None, w=1): s.d.ellipse([x - r, y - r, x + r, y + r], rgb(c) if c else None, rgb(o) if o else None, w); return s
    def line(s, pts, c='#201a14', w=2, a=255): s.d.line(pts, rgb(c, a), w, joint='curve'); return s
    def poly(s, pts, c): s.d.polygon(pts, rgb(c)); return s
    def arr(s): return arr(s.im)
    def lin(s): return srgb2lin(arr(s.im)[..., :3])

def dial(label='VOLTS', n=10, top=100, bg='#e8dcc0', fg='#1c1814', a0=-130, a1=130, red=0.8, px=512, needle=None, sub='', f='old', step=None):
    """Round instrument face."""
    c = Canvas(px, px, bg); m = px / 2; R = px * 0.44
    ang = lambda t: math.radians(a0 + (a1 - a0) * t)
    pt = lambda t, r: (m + math.sin(ang(t)) * r, m - math.cos(ang(t)) * r)
    c.circ(m, m, px * 0.49, o=fg, w=3)
    if red is not None: c.line([pt(red + (1 - red) * i / 20, R * 0.97) for i in range(21)], '#a02018', int(px * 0.03))
    c.line([pt(i / 60, R) for i in range(61)], fg, 3)
    for i in range(n * 5 + 1):
        t = i / (n * 5); big = i % 5 == 0
        c.line([pt(t, R), pt(t, R * (0.86 if big else 0.93))], fg, 5 if big else 2)
        if big and (i // 5) % (step or (1 if n <= 6 else 2)) == 0: c.text(str(int(round(top * t))), *pt(t, R * 0.72), px * 0.075, fg, f)
    c.fit(label, m, m + R * 0.38, R * 0.9, px * 0.07, fg, f)
    if sub: c.fit(sub, m, m - R * 0.35, R * 0.8, px * 0.045, fg, 'book')
    if needle is not None:
        c.line([pt(needle + 0.5 * 360 / (a1 - a0), R * 0.2), pt(needle, R * 0.95)], '#201010', int(px * 0.018)); c.circ(m, m, px * 0.04, fg)
    a = c.arr(); y, x = np.mgrid[0:px, 0:px] / px - 0.5; v = np.hypot(x, y)
    a[..., :3] *= (1 - 0.35 * np.clip((v - 0.3) / 0.2, 0, 1))[..., None]
    return a

def star(px=256, c='#e8e4d8', bg='#1e2a48', bars=True):
    """US aircraft star-and-bar marking of 1943-47."""
    W = px * 2 if bars else px; cv = Canvas(W, px); m = W / 2; R = px * 0.48
    if bars:
        cv.rect(px * 0.02, px * 0.3, W - px * 0.02, px * 0.62, bg); cv.rect(px * 0.08, px * 0.36, W - px * 0.08, px * 0.56, c)
    cv.circ(m, px / 2, R, bg)
    cv.poly([(m + math.sin(i * math.pi / 5) * R * (0.98 if i % 2 == 0 else 0.38), px / 2 - math.cos(i * math.pi / 5) * R * (0.98 if i % 2 == 0 else 0.38)) for i in range(10)], c)
    return cv.arr()

WORDS = 'the of and to in for on by with from at report section office supply order return stores depot file ref copy noted received issued quantity date signed district transport schedule'.split()
def document(w=512, h=680, seed=1, title='MEMORANDUM', stamp='SECRET', bg='#e6dcc4', lines=26, form=False):
    """A typed wartime form. The body is filler."""
    R = random.Random(seed); c = Canvas(w, h, bg); ink = '#2a2622'
    c.fit(title, w / 2, h * 0.08, w * 0.8, h * 0.05, ink, 'monob'); c.text(f'Ref. {R.choice("ABCDEFK")}/{R.randint(100, 999)}/{R.randint(10, 99)}', w * 0.1, h * 0.14, h * 0.026, ink, 'type', 'lm')
    c.line([(w * 0.1, h * 0.165), (w * 0.9, h * 0.165)], ink, 2)
    y = h * 0.2; lh = h * 0.62 / lines
    if form:
        for i in range(6): c.line([(w * (0.1 + 0.16 * i), y), (w * (0.1 + 0.16 * i), y + lh * lines)], ink, 1)
        for j in range(lines + 1):
            c.line([(w * 0.1, y + j * lh), (w * 0.9, y + j * lh)], ink, 1)
            if j < lines:
                for i in range(5):
                    if R.random() < 0.8: c.text(str(R.randint(10, 9999)) if i else R.choice(WORDS), w * (0.11 + 0.16 * i), y + (j + 0.5) * lh, lh * 0.7, ink, 'type', 'lm')
    else:
        for j in range(lines):
            if R.random() < 0.12: continue
            s = ' '.join(R.choice(WORDS) for _ in range(R.randint(4, 9))); F = font('type', lh * 0.8)
            while F.getlength(s) > w * 0.8: s = s.rsplit(' ', 1)[0]
            c.text(s, w * 0.1, y + j * lh, lh * 0.8, ink, 'type', 'lm', a=R.randint(170, 240))
    pts = [(w * 0.55 + i * w * 0.012, h * 0.89 + math.sin(i * 0.9 + seed) * h * 0.012 + R.uniform(-3, 3)) for i in range(24)]; c.line(pts, '#1c2a60', 3)
    if stamp:
        st = Canvas(int(w * 0.6), int(h * 0.12)); st.rect(4, 4, st.w - 4, st.h - 4, o='#a02820', w=5); st.fit(stamp, st.w / 2, st.h / 2, st.w * 0.9, st.h * 0.6, '#a02820', 'stencil')
        st = st.im.rotate(R.uniform(-18, 18), expand=True, resample=Image.BICUBIC); c.im.alpha_composite(st, (int(w * R.uniform(0.15, 0.3)), int(h * R.uniform(0.3, 0.6))))
    return c.arr()

def plate(lines, w=512, h=160, bg='#b89a58', fg='#2a2010', f='old', border=True):
    c = Canvas(w, h, bg)
    if border: c.rect(6, 6, w - 6, h - 6, o=fg, w=4, r=8)
    n = len(lines)
    for i, l in enumerate(lines): c.fit(l, w / 2, h * (i + 0.5 + 0.25) / (n + 0.5), w * 0.86, h / (n + 0.8) * (0.8 if i == 0 else 0.6), fg, f)
    return c.arr()

def stripes(w=512, h=128, a='#d8b020', b='#1a1816', n=8):
    c = Canvas(w, h, a); s = w / n
    for i in range(-2, n + 2, 2): c.poly([(i * s, h), (i * s + s, h), (i * s + s + h, 0), (i * s + h, 0)], b)
    return c.arr()
