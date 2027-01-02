# Pictures for Villa Straylight and the beach. Generated sheets live beside the others in $NM_GEN as sl-*.jpg;
# where a sheet is missing the shipped texture is reused.
import os, math, random, functools
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
from common import *
import surf, art, fonts
from art import rs, lum, nrm, nz, arr, canvas, rgb8
from gentex import h2n, pnoise, blur, sstep, mix, col, uv as guv

VER = 'sl2'
REG = {}


def made(name, aspect=1.0, sheet=None, ver=''):
    def w(f): REG[name] = (f, aspect, sheet, ver); return f
    return w


def _sheet(n): return f'{art.GENSRC}/sl-{n}.jpg'


@functools.lru_cache(8)
def sheet(n): return load_img(_sheet(n))


def img(name):
    if name not in REG: return art.img(name)
    f, _, sh, ver = REG[name]; stamp = f'{surf.IMG}/{name}.v'; want = VER + ver
    if surf.has_image(name) and os.path.exists(stamp) and open(stamp).read() == want: return name
    if sh and not os.path.exists(_sheet(sh)):
        if surf.has_image(name): return name
        base = f'{OUT}/tex/{name}'
        c = load_img(base + '.webp', 'RGBA'); o = c[..., 3] if c[..., 3].min() < 0.99 else None
        n = r = None
        if os.path.exists(base + '_n.webp'):
            d = rs(load_img(base + '_n.webp'), c.shape[1], c.shape[0]); n, r = d[..., :2] * 2 - 1, d[..., 2]
        surf.image(name, c[..., :3], n, 0.6 if r is None else r, 0.0, o)
        open(stamp, 'w').write(want); return name
    d = f(); c = d.pop('c'); surf.image(name, np.clip(c, 0, 1), **d); open(stamp, 'w').write(want)
    return name


def aspect(name): return REG[name][1] if name in REG else art.aspect(name)
def M(name, c='#ffffff', **k): return surf.pic(img(name), c, **k)
def lit(name, e=1.5, c='#ffffff', mode='emit', **k): return M(name, c, e=e, mode=mode, **k)
def dec(name, a=1.0, c='#ffffff', **k): return M(name, c, mode='decal', x=a, **k)
sub = art.sub


def relief(c, k=6, r0=0.55):
    l = lum(c); hp = blur(l, 1.2, False); hp = hp - blur(l, 16, False) * 0.6
    return dict(c=c, n=nrm(hp, k), r=np.clip(r0 - hp * 0.8, 0.2, 0.95), q=70)


@made('sl_boxes', sheet='boxes')
def _boxes(): return relief(rs(sheet('boxes'), 1024, 1024), 5, 0.6)


@made('sl_curio', sheet='curio')
def _curio(): return relief(rs(sheet('curio'), 1024, 1024), 5, 0.5)


@made('sl_misc', sheet='records')
def _misc(): return relief(rs(sheet('records'), 1024, 1024), 5, 0.7)


@made('sl_chiprug', sheet='rug')
def _rug():
    c = rs(sheet('rug'), 1024, 1024); y, x = np.mgrid[0:1024, 0:1024]
    weave = (np.sin(x * 1.9) * np.sin(y * 1.9)) * 0.1 + pnoise(1024, 128, 5, 2) * 0.3
    l = lum(c)
    return dict(c=c * (0.92 + 0.12 * weave[..., None]), n=nrm(blur(l, 1.5, False) * 0.8 + weave * 0.5, 2.5), r=0.9, q=62)


@made('sl_leaves', sheet='leaves')
def _leaves():
    c = rs(sheet('leaves'), 1024, 1024); mx = c.max(-1)
    o = sstep(0.06, 0.14, mx).astype(np.float32)
    o = cv2.morphologyEx(o, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    l = lum(c)
    return dict(c=c, o=o, n=nrm(blur(l, 1.5, False) - blur(l, 10, False), 6), r=0.45, q=72)


@made('sl_city', 4.0, sheet='city')
def _city():
    a = sheet('city'); l = lum(a); H, W = l.shape
    m = l < 0.9; rows = np.nonzero(m.mean(1) > 0.002)[0]
    y0, y1 = rows[0] - 6, rows[-1] - 4
    c = rs(a[y0:y1], 1024, 256); l = lum(c)
    o = sstep(0.93, 0.84, l).astype(np.float32)
    # fill pinholes inside the mass
    filled = cv2.morphologyEx(o, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)); o = np.maximum(o, filled * (np.arange(256)[:, None] > 150))
    g = np.clip((l - 0.3) / 0.6, 0, 1)
    return dict(c=np.repeat((0.35 + 0.65 * g)[..., None], 3, 2), o=o.astype(np.float32), r=0.9)


# ------------------------------------------------------------------ drawn
@made('sl_enamel', ver='2')
def _enamel():
    """Cloisonné: lapis scales in fine gold wire, each holding a paler petal."""
    S = 512; x, y = guv(S); n = 8
    row = np.floor(y * n); u = (x * n + (row % 2) * 0.5) % 1 - 0.5; v = (y * n) % 1 - 0.5
    r = np.hypot(u, v); a = np.arctan2(v, u); pet = 0.26 + 0.1 * np.cos(a * 6)
    cell = (np.floor(x * n + (row % 2) * 0.5) * 7 + row * 13) % 5
    wire = np.maximum.reduce([sstep(0.035, 0.015, np.abs(r - pet)), sstep(0.03, 0.012, np.abs(r - 0.09)), sstep(0.03, 0.012, np.abs(np.abs(u) + np.abs(v) - 0.5)),
                              sstep(0.025, 0.01, np.abs(np.sin(a * 3)) * r * 2) * (r < pet) * (r > 0.09)]).astype(np.float32)
    ground = mix(col('#101c5a'), col('#1c2c80'), (cell / 4)[..., None][..., 0])
    inner = np.where((cell < 3)[..., None], col('#2a48b0'), np.where((cell < 4)[..., None], col('#1a7088'), col('#c8c4d0')))
    c = np.where((r < pet)[..., None], inner, ground); c = np.where((r < 0.09)[..., None], col('#a01830'), c)
    c = c * (0.8 + 0.35 * pnoise(S, 24, 3, 3))[..., None]
    return dict(c=mix(c, col('#d8b060'), wire), n=nrm(blur(wire, 1.0, False), 4), r=(0.16 + 0.14 * wire).astype(np.float32), m=wire)


@made('sl_starmap')
def _starmap():
    """An antique celestial chart, gold on deep blue."""
    S = 1024; im, d = canvas(S, S, '#0c1630'); R = random.Random(11); C = S / 2; g = (214, 176, 104); g2 = (120, 104, 80)
    for r, w in ((500, 6), (480, 2), (430, 3), (300, 2), (160, 2), (60, 3)): d.ellipse([C - r, C - r, C + r, C + r], outline=g if w > 2 else g2, width=w)
    for i in range(120):
        a = i * math.tau / 120; r0 = 430 if i % 10 == 0 else 465 if i % 5 else 450
        d.line([C + math.cos(a) * r0, C + math.sin(a) * r0, C + math.cos(a) * 480, C + math.sin(a) * 480], fill=g, width=2 if i % 10 else 4)
    for i in range(12):
        a = i * math.tau / 12; d.line([C + math.cos(a) * 60, C + math.sin(a) * 60, C + math.cos(a) * 430, C + math.sin(a) * 430], fill=g2, width=1)
    d.ellipse([C - 330, C - 420, C + 400, C + 310], outline=g, width=3)
    for _ in range(900):
        a = R.uniform(0, 7); r = 420 * math.sqrt(R.random()); s = R.choice([1, 1, 1, 2, 2, 3]); x, y = C + math.cos(a) * r, C + math.sin(a) * r
        d.ellipse([x - s, y - s, x + s, y + s], fill=(240, 225, 190))
    for _ in range(16):
        a = R.uniform(0, 7); r = R.uniform(120, 380); x, y = C + math.cos(a) * r, C + math.sin(a) * r; P = [(x, y)]
        for _ in range(R.randint(4, 8)): x += R.uniform(-45, 45); y += R.uniform(-45, 45); P.append((x, y))
        d.line(P, fill=(150, 170, 220), width=2)
        for x, y in P:
            d.polygon([(x, y - 9), (x + 2.5, y - 2.5), (x + 9, y), (x + 2.5, y + 2.5), (x, y + 9), (x - 2.5, y + 2.5), (x - 9, y), (x - 2.5, y - 2.5)], fill=(255, 230, 170))
    c = arr(im) * (0.8 + 0.3 * pnoise(S, 8, 4, 4))[..., None]
    return dict(c=rs(c, 768, 768), r=0.6, q=75)


@made('sl_mosaic')
def _mosaic():
    """A band of glazed tesserae: waves in turquoise, lapis and gold."""
    S = 512; R = np.random.default_rng(3); n = 32; t = S // n
    c = np.zeros((S, S, 3), np.float32); h = np.zeros((S, S), np.float32); m = np.zeros((S, S), np.float32)
    c[:] = col('#6a6458')
    pal = [col(q) for q in ('#0e5a6a', '#12808a', '#1a2e6a', '#d8b060', '#e8dcc0', '#0a3a4a')]
    for j in range(n):
        for i in range(n):
            u, v = i / n, j / n; w = 0.5 + 0.22 * math.sin(u * math.tau * 2); dd = v - w
            k = 3 if abs(dd) < 0.05 else 1 if abs(dd) < 0.14 else 0 if abs(dd) < 0.26 else 2 if dd > 0 else 5
            if abs(abs(dd) - 0.2) < 0.02 and i % 4 == 0: k = 4
            if j in (1, n - 2): k = 3
            sl = (slice(j * t + 1, j * t + t - 1), slice(i * t + 1, i * t + t - 1))
            c[sl] = pal[k] * R.uniform(0.75, 1.15); h[sl] = R.uniform(0.7, 1); m[sl] = 1.0 if k == 3 else 0.0
    return dict(c=c, n=h2n(blur(h, 1.0), 4)[..., :2] * 2 - 1, r=np.where(h > 0, 0.2, 0.9).astype(np.float32), m=m, tile=True, size=0.8)


@made('sl_blanket', ver='2')
def _blanket():
    """Four worn blankets: striped wool, faded plaid, army olive, patched quilt."""
    S = 512; h = S // 2; out = np.zeros((S, S, 3), np.float32); y, x = np.mgrid[0:h, 0:h] / h; R = random.Random(5)
    a = np.ones((h, h, 3), np.float32) * col('#8a8070')
    for v, c in ((0.12, '#7a2a20'), (0.18, '#2a3a4a'), (0.24, '#a07a30'), (0.76, '#a07a30'), (0.82, '#2a3a4a'), (0.88, '#7a2a20')): a[np.abs(y - v) < 0.022] = col(c)
    b = np.ones((h, h, 3), np.float32) * col('#5a2a24')
    for q in (x, y):
        b = b * (1 - 0.35 * ((q * 6) % 1 < 0.4))[..., None]; b = b + (((q * 6 + 0.2) % 1) < 0.05)[..., None] * col('#6a5a30') * 0.6
    c = np.ones((h, h, 3), np.float32) * col('#4e5040')
    im, d = canvas(h, h, '#6a5a4a')
    for i in range(6):
        for j in range(6): d.rectangle([i * 43, j * 43, i * 43 + 41, j * 43 + 41], fill=rgb8(R.choice(['#7a4a3a', '#4a5a6a', '#8a7a5a', '#5a6a4a', '#6a3a3a', '#9a9080'])))
    q = arr(im)
    for k, t in enumerate((a, b, c, q)):
        n = pnoise(h, 6, 20 + k, 4); w = 0.9 + 0.1 * np.sin(x * 400) * np.sin(y * 400)
        out[(k // 2) * h:(k // 2 + 1) * h, (k % 2) * h:(k % 2 + 1) * h] = t * (0.7 + 0.4 * n)[..., None] * w[..., None]
    out = mix(out, np.repeat(lum(out)[..., None], 3, 2), 0.45) * 0.8
    return dict(c=out, n=nrm(pnoise(S, 128, 9, 2) + lum(out), 3), r=0.95)


@made('sl_embers')
def _embers():
    S = 256; n = pnoise(S, 12, 31, 4); f = pnoise(S, 40, 32, 3); d = art.radial(S)
    v = sstep(0.45, 0.8, n * 0.7 + f * 0.4) * sstep(1.0, 0.4, d)
    return dict(c=np.dstack([v, v ** 2 * 0.45, v ** 4 * 0.1]).astype(np.float32))


@made('sl_falls', 0.5)
def _falls():
    """Streaks of falling water, for additive sheets."""
    w, h = 128, 256; R = np.random.default_rng(4); s = np.zeros((h, w), np.float32)
    for _ in range(70):
        x = int(R.normal(w / 2, w / 6)); x = min(w - 3, max(2, x)); y0 = R.integers(0, h // 2); L = R.integers(40, 200)
        s[y0:y0 + L, x:x + R.integers(1, 4)] += R.uniform(0.3, 1)
    s = cv2.GaussianBlur(s, (0, 0), sigmaX=1.2, sigmaY=8); y, x = np.mgrid[0:h, 0:w]
    s = s * sstep(0, 20, y) * sstep(h, h * 0.8, y) * sstep(0, 20, x) * sstep(w, w - 20, x)
    return dict(c=np.repeat(np.clip(s * 1.5, 0, 1)[..., None], 3, 2).astype(np.float32))


@made('sl_silk')
def _silk():
    """Four lengths of patterned silk."""
    S = 512; h = S // 2; out = np.zeros((S, S, 3), np.float32); y, x = (np.mgrid[0:h, 0:h] / h).astype(np.float32)
    def put(k, a, b, t): out[(k // 2) * h:(k // 2 + 1) * h, (k % 2) * h:(k % 2 + 1) * h] = mix(col(a), col(b), t) * (0.85 + 0.2 * pnoise(h, 8, k, 3))[..., None]
    u, v = (x * 6) % 1 - 0.5, (y * 6) % 1 - 0.5; r = np.hypot(u, v); an = np.arctan2(v, u)
    put(0, '#6a1030', '#d8a850', sstep(0.03, 0.0, np.abs(r - 0.3 - 0.08 * np.sin(an * 8))) + sstep(0.1, 0.07, r))
    put(1, '#0e4a50', '#c8b080', sstep(0.06, 0.02, np.abs(((x + y) * 5) % 1 - 0.5) - 0.0) * 0.8 + sstep(0.06, 0.02, np.abs(((x - y) * 5) % 1 - 0.5)) * 0.8)
    put(2, '#c87a20', '#7a2a10', sstep(0.4, 0.6, np.sin(y * 40 + np.sin(x * 12) * 2) * 0.5 + 0.5) * 0.7)
    put(3, '#2a1a50', '#c06090', sstep(0.25, 0.2, r + 0.1 * np.sin(an * 5)) * 0.9)
    return dict(c=out, r=0.5, q=70)
