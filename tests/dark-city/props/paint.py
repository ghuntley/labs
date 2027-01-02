"""A small painting kit for the atlas: every tile carries colour, coverage, height, roughness and metalness."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageOps, ImageEnhance
from scipy import ndimage
from img import *

TAU = math.tau
K = 2  # supersampling


def rgb(c):
    if isinstance(c, str): return T(c)
    return tuple(int(v) for v in c)


class Tile:
    """Draw in tile pixels. `d` paints colour; h, r, m, a paint height, roughness, metalness and coverage (0..255)."""
    def __init__(s, w, h, bg='#808080', rough=.7, metal=0., height=.5, alpha=1., seed=1):
        s.w, s.h = w, h; W, H = w * K, h * K
        s.im = Image.new('RGB', (W, H), rgb(bg))
        s.L = {k: Image.new('L', (W, H), int(v * 255)) for k, v in (('h', height), ('r', rough), ('m', metal), ('a', alpha))}
        s.R = random.Random(seed); s.seed = seed

    # ---- drawing on any channel; coordinates in tile pixels
    def _d(s, ch): return ImageDraw.Draw(s.im if ch == 'c' else s.L[ch])
    def _v(s, ch, v): return rgb(v) if ch == 'c' else int(max(0, min(1, v)) * 255)
    def _each(s, kw):
        for ch, v in kw.items():
            if v is not None: yield s._d(ch), s._v(ch, v)
    @staticmethod
    def _p(pts): return [(x * K, y * K) for x, y in pts]
    @staticmethod
    def _b(b): return [v * K for v in b]

    def rect(s, x0, y0, x1, y1, c=None, w=0, rad=0, **kw):
        for d, v in s._each(dict(c=c, **kw)):
            f = dict(outline=v, width=max(1, int(w * K))) if w else dict(fill=v)
            if rad: d.rounded_rectangle(s._b((x0, y0, x1, y1)), rad * K, **f)
            else: d.rectangle(s._b((x0, y0, x1, y1)), **f)

    def ell(s, cx, cy, rx, ry=None, c=None, w=0, **kw):
        if isinstance(ry, (str, tuple)): ry, c = None, ry
        ry = rx if ry is None else ry
        for d, v in s._each(dict(c=c, **kw)):
            d.ellipse(s._b((cx - rx, cy - ry, cx + rx, cy + ry)), **(dict(outline=v, width=max(1, int(w * K))) if w else dict(fill=v)))

    def line(s, pts, c=None, w=1, **kw):
        P = s._p(pts)
        for d, v in s._each(dict(c=c, **kw)): d.line(P, fill=v, width=max(1, int(round(w * K))), joint='curve')

    def poly(s, pts, c=None, **kw):
        P = s._p(pts)
        for d, v in s._each(dict(c=c, **kw)): d.polygon(P, fill=v)

    def arc(s, cx, cy, r, a0, a1, c=None, w=1, **kw):
        for d, v in s._each(dict(c=c, **kw)): d.arc(s._b((cx - r, cy - r, cx + r, cy + r)), a0, a1, fill=v, width=max(1, int(w * K)))

    def text(s, x, y, t, f='serif', sz=16, c='#201810', fit=None, anchor='mm', rot=0, stroke=0, sc=None, **kw):
        F = font(f, sz * K)
        if fit:
            tw = F.getlength(t) / K
            if tw > fit: F = font(f, max(4, sz * K * fit / tw))
        for ch, v in dict(c=c, **kw).items():
            if v is None: continue
            v = s._v(ch, v); st = dict(stroke_width=int(stroke * K), stroke_fill=rgb(sc) if (sc and ch == 'c') else v) if stroke else {}
            if not rot: s._d(ch).text((x * K, y * K), t, font=F, fill=v, anchor=anchor, **st)
            else:
                n = int(F.getlength(t) + F.size * 2)
                for col, sw in ([(rgb(sc), int(stroke * K)), (v, 0)] if sc and ch == 'c' and stroke else [(v, int(stroke * K))]):
                    m = Image.new('L', (n, n), 0)
                    ImageDraw.Draw(m).text((n / 2, n / 2), t, font=F, fill=255, anchor='mm', stroke_width=sw, stroke_fill=255)
                    m = m.rotate(rot, Image.BICUBIC); (s.im if ch == 'c' else s.L[ch]).paste(col, (int(x * K - n / 2), int(y * K - n / 2)), m)

    def ring_text(s, cx, cy, r, t, a0, a1, f='serif', sz=12, c='#201810', **kw):
        """Letters set round a circle, angles in degrees clockwise from the top."""
        for i, ch in enumerate(t):
            a = a0 + (a1 - a0) * (i + .5) / len(t); q = math.radians(a)
            if ch != ' ': s.text(cx + r * math.sin(q), cy - r * math.cos(q), ch, f, sz, c, rot=-a, **kw)

    def paste(s, im, x0=0, y0=0, x1=None, y1=None, mask=None):
        x1 = s.w if x1 is None else x1; y1 = s.h if y1 is None else y1
        im = im.convert('RGB').resize((int((x1 - x0) * K), int((y1 - y0) * K)), Image.LANCZOS)
        if mask is not None: mask = mask.resize(im.size)
        s.im.paste(im, (int(x0 * K), int(y0 * K)), mask)

    # ---- array access at final or working size
    def get(s, ch='c'): return A(s.im if ch == 'c' else s.L[ch])
    def put(s, a, ch='c'):
        if ch == 'c': s.im = I(a)
        else: s.L[ch] = I(a)
    def grid(s):
        y, x = np.mgrid[0:s.h * K, 0:s.w * K].astype(np.float32); return (x + .5) / K, (y + .5) / K
    def noise(s, f=4, o=4, seed=0): return noise(s.w * K, f, s.seed * 31 + seed, o, fy=max(1, f * s.h / s.w), H=s.h * K)

    def age(s, amt=.3, edge=.3, tint='#6a5030', seed=0):
        """Foxing, uneven tone and darkened borders."""
        x, y = s.grid(); n = s.noise(5, 5, seed); f = s.noise(40, 2, seed + 1)
        e = np.minimum(np.minimum(x, s.w - x), np.minimum(y, s.h - y)) / min(s.w, s.h)
        k = np.clip(amt * (n - .35) * 1.2 + edge * (1 - ss(0, .12, e + (n - .5) * .08)) + (f - .5) * .08, 0, 1)[..., None]
        c = s.get(); s.put(c * (1 - k) + c * C(tint) * k)
        return s

    def grain(s, amt=.06, f=60, seed=3):
        n = s.noise(f, 2, seed); s.put(s.get() * (1 + (n[..., None] - .5) * 2 * amt)); return s

    def relief(s, k=.3, sig=2, base=.5):
        """Height from the brightness of the picture."""
        L = lum(s.get()); d = L - ndimage.gaussian_filter(L, sig * K * 3)
        s.put(base + d * k * 3, 'h'); return s

    def soft(s, ch='h', r=1): s.L[ch] = s.L[ch].filter(ImageFilter.GaussianBlur(r * K)); return s

    def done(s):
        sz = (s.w, s.h); f = lambda im: A(im.resize(sz, Image.LANCZOS))
        return dict(c=f(s.im), **{k: f(v) for k, v in s.L.items()})


def spiral(cx, cy, R, turns=3, n=160, a0=0, d=1, r0=0, sy=1):
    return [(cx + (r0 + (R - r0) * t) * math.cos(a0 + d * t * turns * TAU), cy + sy * (r0 + (R - r0) * t) * math.sin(a0 + d * t * turns * TAU)) for t in np.linspace(0, 1, n)]


def wobble(pts, R, a=1.5, step=6):
    """A hand-drawn version of a polyline."""
    out = []; ox = oy = 0
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(1, int(math.hypot(x1 - x0, y1 - y0) / step))
        for i in range(n):
            ox = ox * .8 + R.gauss(0, a) * .6; oy = oy * .8 + R.gauss(0, a) * .6
            out.append((x0 + (x1 - x0) * i / n + ox, y0 + (y1 - y0) * i / n + oy))
    out.append(pts[-1]); return out


def scribble(t, x0, y0, x1, y1, c, w=2, gap=4, ang=.6, jit=2):
    """Crayon hatching inside a box, laid down in short back-and-forth strokes."""
    R = t.R; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; D = math.hypot(x1 - x0, y1 - y0) / 2
    ca, sa = math.cos(ang), math.sin(ang); L = 34
    P = lambda u, o: (min(x1, max(x0, cx + u * ca - o * sa)), min(y1, max(y0, cy + u * sa + o * ca)))
    inside = lambda u, o: x0 <= cx + u * ca - o * sa <= x1 and y0 <= cy + u * sa + o * ca <= y1
    for band in np.arange(-D, D, L * .9):
        pts = []; k = 0; l = L * R.uniform(.8, 1.2); sh = R.uniform(-6, 6)
        for o in np.arange(-D, D, gap * .8):
            u = band + sh + (l if k % 2 else 0) + R.gauss(0, jit); k += 1
            if inside(band + L / 2, o): pts.append(P(u, o + R.gauss(0, jit * .4)))
            elif pts:
                if len(pts) > 1: t.line(pts, c, w)
                pts = []
        if len(pts) > 1: t.line(pts, c, w)


WORDS = ('the of and to in was he for it with as his on be at by had not are but from or have an they which one you were all we there been has '
         'when who will more no if out so up said what its about than into them can only other time new some could these two may first then do any '
         'like my now over such our man me even most made after also did many off before must through years where much way well down should because '
         'each just those how too little good very make world still own see men work long here between both life being under never day same another '
         'know while last might great old year off come since against right used take three himself few house use during without again place around '
         'however home small found thought went say part once general high upon school every does got united left number course war until always away '
         'something fact water though less public put think almost hand enough far took head yet government system better set told nothing night end '
         'city street report witness evening inspector district avenue north south river bridge station hotel office morning found seen near door').split()


def words(R, n): return ' '.join(R.choice(WORDS) for _ in range(n))


def lines(t, x0, y0, x1, y1, lead=6, c='#4a443c', w=None, f=None, sz=None, para=.12):
    """Body text: real-looking filler when a font is given, otherwise grey strokes."""
    R = t.R; y = y0; w = w or max(1, lead * .4)
    while y < y1:
        end = x1 if R.random() > para else x0 + (x1 - x0) * R.uniform(.2, .8)
        if f:
            s = words(R, 40); F = font(f, sz * K)
            while F.getlength(s) / K > end - x0 and ' ' in s: s = s.rsplit(' ', 1)[0]
            t.text(x0, y, s, f, sz, c, anchor='lm')
        else:
            x = x0
            while x < end:
                l = min(R.uniform(lead, lead * 5), end - x); t.rect(x, y - w / 2, x + l, y + w / 2, c); x += l + lead * .6
        y += lead
        if end < x1: y += lead * .5


def handwrite(t, x0, y0, x1, y1, lead=14, c='#2a3050', f='hand', sz=None):
    sz = sz or lead * 1.1; y = y0; R = t.R
    while y < y1:
        x = x0 + R.uniform(0, 3)
        while True:
            wd = R.choice(WORDS); l = font(f, sz * K).getlength(wd) / K
            if x + l > x1: break
            t.text(x, y + R.gauss(0, .6), wd, f, sz, c, anchor='lm'); x += l + sz * .3
        y += lead


def photo(k, box, tone='sepia', contrast=1.1):
    im = ImageOps.autocontrast(art(k, box).convert('L'), cutoff=1)
    im = ImageEnhance.Contrast(im).enhance(contrast)
    if tone == 'sepia': return ImageOps.colorize(im, '#1e140c', '#efe2c4', '#8a7050')
    if tone == 'warm': return ImageOps.colorize(im, '#181614', '#f0ece0', '#80786c')
    return ImageOps.colorize(im, '#101010', '#eeeeee')
