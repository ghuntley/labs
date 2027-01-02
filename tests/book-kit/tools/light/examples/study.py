"""Example set: a furnished study with two windows and practical lamps, in a day and a night variant.
Furnished with CC0 scans and textures from Poly Haven, fetched on first run.

  PYTHONPATH=tests/book-kit/py python3 tests/book-kit/tools/light/examples/study.py [out=/tmp/kit/lib/light] [quality=final] [--preview]
"""
import math, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../../py'))
import light, kitgeo
from light import shapes as S
from light.sources import scan
from light.util import xform, WORK, save_img, color

W, D, H = 3.2, 2.6, 3.1          # half width (x), half depth (z), height
PI = math.pi


# ------------------------------------------------------------------ generated textures
def spines():
    """Atlas of 16 book spines side by side, plus a plain strip for covers at the bottom."""
    path = os.path.join(WORK, 'study_spines.png')
    if os.path.exists(path):
        return path
    import cv2
    rng = np.random.default_rng(11)
    n, k = 1024, 16
    img = np.ones((n, n, 3), np.float32) * 0.75
    w = n // k
    for i in range(k):
        t = img[:768, i * w:(i + 1) * w]
        x = np.linspace(-1, 1, w)
        t *= (1 - 0.35 * x ** 4)[None, :, None]                      # rounded spine
        gilt = np.array([1.0, 0.86, 0.55]) * 1.0
        style = i % 4
        for y in ([60, 80, 680, 700] if style != 3 else [40, 720]):
            t[y:y + 7, 8:-8] = gilt
        if style in (0, 2):
            t[150:300, 8:-8] *= 0.45
            for y in range(175, 280, 26):
                m = rng.integers(12, 22); t[y:y + 10, m:-m] = gilt
        elif style == 1:
            t[200:560, w // 2 - 5:w // 2 + 5] = np.where(rng.random((360, 1, 1)) > 0.3, gilt, t[200:560, w // 2 - 5:w // 2 + 5])
        else:
            for y in (250, 380, 510):
                t[y:y + 14] *= 1.25; t[y + 14:y + 20] *= 0.6
        t[600:640, 18:-18] = gilt * 0.9
    img *= (0.93 + 0.07 * cv2.GaussianBlur(rng.random((n, n)).astype(np.float32), (0, 0), 1.2) * 2)[..., None]
    save_img(np.clip(img, 0, 1), path)
    return path


def linen():
    """Glow through a lamp shade: brightest around the bulb, falling off to the rims, with a fine weave."""
    path = os.path.join(WORK, 'study_linen2.png')
    if os.path.exists(path):
        return path
    import cv2
    rng = np.random.default_rng(5)
    n = 256
    y, x = np.mgrid[0:n, 0:n] / (n - 1)
    g = 0.6 + 0.4 * np.exp(-((y - 0.55) / 0.4) ** 2)
    weave = cv2.GaussianBlur(rng.random((n, n)).astype(np.float32), (0, 0), sigmaX=0.6, sigmaY=3)
    g = g * (0.95 + 0.025 * (weave - weave.mean()) / weave.std())
    g[(y < 0.04) | (y > 0.96)] *= 0.55
    g[:, :3] *= 0.8
    img = np.dstack([g, g ** 1.25, g ** 1.6])
    save_img(np.clip(img, 0, 1), path)
    return path


def book(t, h, d, c, slot):
    """One book: a spine quad with its own atlas slot, and plain sides and top."""
    u0, u1 = slot / 16 + 0.002, (slot + 1) / 16 - 0.002
    plain = [[0.1, 0.9], [0.2, 0.9], [0.2, 0.8], [0.1, 0.8]]
    e = min(0.006, t * 0.2)
    parts = [S.quad((0, 0, -e), (t * 0.5, 0, 0), (t * 0.5, h, 0), (0, h, -e), uv=[[u0, 0.75], [(u0 + u1) / 2, 0.75], [(u0 + u1) / 2, 0], [u0, 0]]),
             S.quad((t * 0.5, 0, 0), (t, 0, -e), (t, h, -e), (t * 0.5, h, 0), uv=[[(u0 + u1) / 2, 0.75], [u1, 0.75], [u1, 0], [(u0 + u1) / 2, 0]]),
             S.quad((0, 0, -d), (0, 0, -e), (0, h, -e), (0, h, -d), uv=plain),
             S.quad((t, 0, -e), (t, 0, -d), (t, h, -d), (t, h, -e), uv=plain),
             S.quad((0, h, -e), (t, h, -e), (t, h, -d), (0, h, -d), uv=plain)]
    m = kitgeo.merge(parts)
    c = c.mean() + (c - c.mean()) * 0.95
    col = np.tile(np.minimum(c * 1.9, 1), (len(m), 1)); col[-4:] = np.minimum(color('#8f846e') * 1.9, 1)
    m['col'] = col
    return m


# ------------------------------------------------------------------ pieces
def curtain(width, height, folds=7, depth=0.05, seed=0):
    rng = np.random.default_rng(seed)
    nx, ny = folds * 8, 12
    X, Y = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1))
    ph = rng.random() * 6
    amp = depth * (0.7 + 0.5 * (1 - Y)) * (0.8 + 0.2 * np.sin(X * 9 + ph))
    Z = amp * np.sin(X * folds * 2 * PI + 0.6 * np.sin(Y * 3 + ph) + 0.4 * np.sin(X * 5 + ph))
    P = np.c_[(X.ravel() - 0.5) * width * (1 + 0.08 * (1 - Y.ravel())), Y.ravel() * height, Z.ravel()]
    j, i = np.meshgrid(np.arange(ny), np.arange(nx), indexing='ij')
    k = (j * (nx + 1) + i).ravel()
    I = np.r_[np.c_[k, k + 1, k + nx + 1], np.c_[k + 1, k + nx + 2, k + nx + 1]]
    return kitgeo.Mesh(P, I, None, np.c_[X.ravel() * width * 1.8, -Y.ravel() * height])


def books(length, maxh, seed, depth=0.2):
    """A run of books standing along +x from the origin, spines toward +z."""
    rng = np.random.default_rng(seed)
    pal = [color(c) for c in ('#6a2a22', '#2c3a4e', '#44532f', '#7a5230', '#9a8460', '#3a3432', '#8a6428', '#5a3040', '#b0a080', '#3a4a44')]
    out, x, run = [], 0.0, 0
    while x < length - 0.03:
        if run <= 0:
            run = int(rng.integers(1, 6)) if rng.random() < 0.5 else 1
            c0, h0, t0, d0, slot = pal[rng.integers(len(pal))], min(maxh, rng.uniform(0.19, 0.28)), rng.uniform(0.022, 0.05), depth * rng.uniform(0.8, 1.05), int(rng.integers(16))
            z0 = rng.uniform(-0.015, 0.01)
        run -= 1
        if rng.random() < 0.04 and x > 0.1:
            x += rng.uniform(0.03, 0.08); continue
        b = book(t0, h0, d0, c0 * rng.uniform(0.9, 1.1), slot)
        if run == 0 and x > 0.2 and x < length - 0.2 and rng.random() < 0.12:
            # the last of a run leans on its neighbour
            a = rng.uniform(0.12, 0.25)
            out.append(b.transformed(xform((x + h0 * math.sin(a), 0, z0), roll=a)))
            x += h0 * math.sin(a) + t0 + 0.02; continue
        out.append(b.transformed(xform((x, 0, z0))))
        x += t0 + 0.001
    return kitgeo.merge(out)


def stack(n, seed):
    rng = np.random.default_rng(seed); y = 0; out = []
    pal = ['#6a2c24', '#2f4058', '#55603c', '#b0a080', '#3a3030']
    for i in range(n):
        w, d, t = rng.uniform(0.15, 0.2), rng.uniform(0.21, 0.26), rng.uniform(0.025, 0.045)
        M = xform((0, y, 0), rng.uniform(-0.3, 0.3))
        cover = S.span(-w / 2, 0, -d / 2, w / 2, t, d / 2, bevel=0.003); cover['col'] = np.tile(color(pal[rng.integers(5)]), (len(cover), 1))
        page = S.span(-w / 2 + 0.006, 0.004, -d / 2 + 0.005, w / 2 + 0.001, t - 0.004, d / 2 - 0.005); page['col'] = np.tile(color('#cfc4a8'), (len(page), 1))
        out += [cover.transformed(M), page.transformed(M)]; y += t
    return kitgeo.merge(out)


def lamp(s, pos, scale=1.0, power=6.0, id='lamp', floor=False):
    """Table or floor lamp with a glowing linen shade."""
    x, y, z = pos
    k = scale
    stem = 1.35 if floor else 0.36 * k
    prof = [(0, 0), (0.13, 0), (0.13, 0.02), (0.03, 0.04), (0.012, 0.08), (0.012, stem), (0, stem)] if floor else \
        [(0, 0), (0.07, 0), (0.075, 0.015), (0.05, 0.03), (0.09, 0.10), (0.10, 0.16), (0.07, 0.24), (0.025, 0.29), (0.02, 0.31), (0.012, 0.32), (0.012, 0.42), (0, 0.42)]
    if not floor:
        from scipy.interpolate import PchipInterpolator
        a = np.array(prof[3:10]); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(a, axis=0), axis=1))]
        prof = prof[:3] + [tuple(q) for q in PchipInterpolator(t, a)(np.linspace(0, t[-1], 22))] + prof[10:]
        prof = [(r * k, h * k) for r, h in prof]; stem = 0.40 * k
    s.add(S.lathe(prof, 32, (x, y, z)), 'brass' if floor else 'ceramic', lit='vertex')
    r0, r1, hh = (0.24, 0.17, 0.30) if floor else (0.19 * k, 0.12 * k, 0.24 * k)
    y0 = y + stem - hh * 0.35
    sh = S.lathe([(r0, 0), (r0 + (r1 - r0) * 0.5, hh * 0.5), (r1, hh)], 40, (x, y0, z))
    a = np.tile(np.linspace(0, 1, 41), 3); v = np.repeat([1.0, 0.5, 0.0], 41)
    sh['uv'] = np.c_[a, v]
    s.add(sh, 'shade', cast=False)
    c = (x, y0 + hh * 0.45, z)
    s.lamp(c, power, id=id, through=0.8 if floor else 0.6, up=0.35 if floor else 0.8, range=7, group='lamps')


def window(s, cx, w, sill, top, z):
    """Sash window in the wall at z (room toward +z)."""
    x0, x1, f, d0, d1 = cx - w / 2, cx + w / 2, 0.06, z - 0.20, z - 0.13
    P = []
    add = lambda *a, b=0.006: P.append(S.span(*a, bevel=b))
    add(x0, sill, d0, x0 + f, top, d1); add(x1 - f, sill, d0, x1, top, d1)
    add(x0, top - f, d0, x1, top, d1); add(x0, sill, d0, x1, sill + f * 1.3, d1)
    mid = sill + (top - sill) * 0.55
    add(x0, mid - 0.03, d0, x1, mid + 0.03, d1 + 0.01)
    add(cx - 0.025, sill, d0, cx + 0.025, top, d1)
    for sx in (-0.25, 0.25):
        add(cx + sx * w - 0.012, sill, d0 + 0.02, cx + sx * w + 0.012, top, d1 - 0.02, b=0.003)
    for yy in (sill + (mid - sill) / 3, sill + 2 * (mid - sill) / 3, (mid + top) / 2):
        add(x0, yy - 0.012, d0 + 0.02, x1, yy + 0.012, d1 - 0.02, b=0.003)
    # architrave and sill board
    a = 0.09
    add(x0 - a, sill, z, x0, top + a, z + 0.025); add(x1, sill, z, x1 + a, top + a, z + 0.025); add(x0 - a - 0.02, top, z, x1 + a + 0.02, top + a + 0.03, z + 0.04)
    add(x0 - a - 0.05, sill - 0.04, d1, x1 + a + 0.05, sill, z + 0.07)
    add(x0 - a, sill - 0.14, z, x1 + a, sill - 0.04, z + 0.02)
    s.add(kitgeo.merge(P), 'trim', lit='vertex')
    s.add(S.quad((x0, sill, d0 + 0.03), (x1, sill, d0 + 0.03), (x1, top, d0 + 0.03), (x0, top, d0 + 0.03)), 'glass')
    # curtains on a rod
    for i, sx in enumerate((-1, 1)):
        s.add(curtain(0.5, top + 0.2, 6, 0.045, seed=int(cx * 10) + i + 50).transformed(xform((cx + sx * (w / 2 + 0.2), 0.02, z + 0.13))), 'curtain', lit='vertex')
    rod = S.cylinder((0, 0, 0), 0.014, w + 1.1, 12).transformed(xform((x0 - 0.55, top + 0.24, z + 0.13), roll=-PI / 2))
    s.add(kitgeo.merge([rod, S.sphere((x0 - 0.56, top + 0.24, z + 0.13), 0.03, 12), S.sphere((x1 + 0.56, top + 0.24, z + 0.13), 0.03, 12)]), 'brass', lit='vertex')


def wainscot(length, gaps=(), h=0.95):
    """Panelled dado in wall space: x along the wall from 0, z out of the wall."""
    P = []
    runs, x = [], 0.0
    for g0, g1 in sorted(gaps):
        runs.append((x, g0)); x = g1
    runs.append((x, length))
    for a, b in runs:
        if b - a < 0.05:
            continue
        P.append(S.span(a, 0, 0, b, h, 0.012))
        P.append(S.extrude([(0, 0), (0.03, 0), (0.03, 0.15), (0.022, 0.17), (0.012, 0.18), (0, 0.18)], (b, 0, 0), (a, 0, 0)))
        P.append(S.extrude([(0, 0), (0.02, 0), (0.045, 0.03), (0.045, 0.05), (0.03, 0.065), (0, 0.065)], (b, h - 0.03, 0), (a, h - 0.03, 0)))
        n = max(1, round((b - a) / 0.75)); pw = (b - a) / n
        for i in range(n):
            if pw < 0.3:
                break
            u0, u1, v0, v1 = a + i * pw + 0.08, a + (i + 1) * pw - 0.08, 0.28, h - 0.12
            P.append(S.span(u0 + 0.04, v0 + 0.04, 0.012, u1 - 0.04, v1 - 0.04, 0.024, bevel=0.01))
            for q in ((u0, v0, u1, v0 + 0.018), (u0, v1 - 0.018, u1, v1), (u0, v0, u0 + 0.018, v1), (u1 - 0.018, v0, u1, v1)):
                P.append(S.span(q[0], q[1], 0.012, q[2], q[3], 0.026, bevel=0.005))
    return P


def cornice(a, b):
    prof = [(0, 0), (0.015, 0), (0.02, 0.02), (0.04, 0.03), (0.07, 0.07), (0.11, 0.10), (0.12, 0.12), (0.15, 0.13), (0.15, 0.16), (0, 0.16)]
    return S.extrude(prof, (a[0], H - 0.16, a[1]), (b[0], H - 0.16, b[1]))


def door(width=0.95, height=2.2):
    P = [S.span(-width / 2, 0, 0, width / 2, height, 0.04, bevel=0.004)]
    for sx in (-1, 1):
        for v0, v1 in ((0.2, 0.95), (1.15, 2.0)):
            u0, u1 = sorted((sx * 0.06, sx * (width / 2 - 0.12)))
            P.append(S.span(u0, v0, 0.04, u1, v1, 0.055, bevel=0.012))
    F = [S.span(-width / 2 - 0.1, 0, 0, -width / 2, height + 0.1, 0.06, bevel=0.008), S.span(width / 2, 0, 0, width / 2 + 0.1, height + 0.1, 0.06, bevel=0.008),
         S.span(-width / 2 - 0.12, height, 0, width / 2 + 0.12, height + 0.13, 0.075, bevel=0.008)]
    knob = S.lathe([(0, 0), (0.03, 0), (0.03, 0.01), (0.012, 0.015), (0.012, 0.04), (0.03, 0.055), (0.028, 0.075), (0, 0.085)], 16).transformed(xform((width / 2 - 0.08, 1.02, 0.04), pitch=PI / 2))
    return kitgeo.merge(P), kitgeo.merge(F), knob


def desk():
    P = [S.span(-0.75, 0.72, -0.38, 0.75, 0.76, 0.38, bevel=0.008)]
    for sx in (-1, 1):
        for sz in (-1, 1):
            P.append(S.span(sx * 0.68 - 0.03, 0, sz * 0.31 - 0.03, sx * 0.68 + 0.03, 0.72, sz * 0.31 + 0.03, bevel=0.006))
    P.append(S.span(-0.68, 0.58, -0.32, 0.68, 0.72, 0.32, bevel=0.004))
    K = []
    for i in (-1, 0, 1):
        P.append(S.span(i * 0.42 - 0.19, 0.595, 0.32, i * 0.42 + 0.19, 0.705, 0.335, bevel=0.004))
        K.append(S.sphere((i * 0.42, 0.65, 0.35), 0.014, 12))
    return kitgeo.merge(P), kitgeo.merge(K)


# ------------------------------------------------------------------ the room
def build():
    s = light.Scene('study', indoor=True, bounds=[-W, 0, -D, W, H, D])
    s.material('floor', polyhaven='herringbone_parquet', res='2k', texSize=2048, sizeM=2.2, saturation=0.95, contrast=1.05, rough=0.36, color=[0.74, 0.66, 0.6])
    paint = dict(polyhaven='beige_wall_001', even=1.0, contrast=0.6, rough=0.85, normalScale=0.4)
    s.material('wall', recolor=[0.52, 0.49, 0.44], **paint)
    s.material('accent', recolor=[0.12, 0.18, 0.17], **paint)
    s.material('ceiling', recolor=[0.72, 0.71, 0.68], texSize=512, **paint)
    s.material('trim', color=[0.66, 0.63, 0.57], roughness=0.4)
    s.material('dado', color=[0.60, 0.57, 0.51], roughness=0.45)
    s.material('dado2', color=[0.10, 0.15, 0.135], roughness=0.45)
    s.material('wood', polyhaven='walnut_veneer', color=[0.6, 0.5, 0.45], rough=0.5, texSize=512)
    s.material('brass', color=[0.78, 0.58, 0.30], roughness=0.3, metalness=1.0)
    s.material('ceramic', color=[0.16, 0.24, 0.30], roughness=0.18)
    s.material('glass', kind='glass', color=[0.9, 0.95, 1.0], opacity=0.06, roughness=0.03)
    s.material('shade', kind='emissive', group='lamps', color=[0.62, 0.56, 0.46], roughness=0.9, emissive=[1.0, 0.6, 0.3], emissiveMap=linen(), emissiveIntensity=2.2, emit=False, doubleSide=True, transmission=0.3)
    s.material('curtain', polyhaven='rough_linen', recolor=[0.42, 0.36, 0.27], sizeM=0.6, rough=0.9, doubleSide=True, transmission=0.25, texSize=512)
    s.material('rug', map=os.path.join(HERE, 'rug.webp'), roughness=0.95, saturation=0.8, color=[0.85, 0.85, 0.85])
    s.material('spines', map=spines(), roughness=0.8)
    s.material('books', color=[1, 1, 1], roughness=0.55)
    s.material('paper', color=[0.75, 0.72, 0.65], roughness=0.8)

    # shell
    s.add(S.quad((-W, 0, D), (W, 0, D), (W, 0, -D), (-W, 0, -D)), 'floor', density=1.3)
    s.add(S.quad((-W, H, -D), (W, H, -D), (W, H, D), (-W, H, D)), 'ceiling', density=0.7)
    wins = [(-1.45, 1.3), (1.45, 1.3)]; sill, top = 0.75, 2.6
    back, holes = S.wall((-W, -D), (W, -D), H, 0.3, [(cx + W, w, sill, top) for cx, w in wins])
    s.add(back, 'wall')
    for h in holes:
        s.portal(**h)
    for cx, w in wins:
        window(s, cx, w, sill, top, -D)
    s.add(S.quad((W, 0, -D), (W, 0, D), (W, H, D), (W, H, -D)), 'wall')
    s.add(S.quad((W, 0, D), (-W, 0, D), (-W, H, D), (W, H, D)), 'wall')
    s.add(S.quad((-W, 0, D), (-W, 0, -D), (-W, H, -D), (-W, H, D)), 'accent')
    # keep the outside sealed for the bake
    for b in ([-W - 1, -1, -D - 1, W + 1, -0.02, D + 1], [-W - 1, H + 0.02, -D - 1, W + 1, H + 1, D + 1], [W + 0.02, 0, -D - 1, W + 1, H, D + 1],
              [-W - 1, 0, -D - 1, -W - 0.02, H, D + 1], [-W - 1, 0, D + 0.02, W + 1, H, D + 1]):
        s.occluder(b)

    def on(M, parts, mat, **kw):
        s.add(kitgeo.merge(parts).transformed(M), mat, **kw)
    walls = {'back': (xform((-W, 0, -D), 0), 2 * W), 'right': (xform((W, 0, -D), -PI / 2), 2 * D),
             'front': (xform((W, 0, D), PI), 2 * W), 'left': (xform((-W, 0, D), PI / 2), 2 * D)}
    on(walls['back'][0], wainscot(2 * W, [(cx + W - w / 2 - 0.09, cx + W + w / 2 + 0.09) for cx, w in wins]), 'dado', lit='lightmap')
    for cx, w in wins:
        on(walls['back'][0], [S.span(cx + W - w / 2 - 0.09, 0, 0, cx + W + w / 2 + 0.09, sill - 0.14, 0.012), S.span(cx + W - w / 2 - 0.09, 0, 0, cx + W + w / 2 + 0.09, 0.17, 0.03, bevel=0.006)], 'dado', lit='lightmap')
    on(walls['right'][0], wainscot(2 * D), 'dado', lit='lightmap')
    on(walls['front'][0], wainscot(2 * W, [(1.0, 2.15)]), 'dado', lit='lightmap')
    on(walls['left'][0], wainscot(2 * D), 'dado2', lit='lightmap')
    dm, df, dk = door()
    DM = walls['front'][0] @ xform((1.575, 0, 0))
    s.add(dm.transformed(DM), 'wood', lit='vertex'); s.add(df.transformed(DM), 'trim', lit='vertex'); s.add(dk.transformed(DM), 'brass', lit='vertex')
    c = [(-W, -D), (W, -D), (W, D), (-W, D)]
    s.add(kitgeo.merge([cornice(c[(i + 1) % 4], c[i]) for i in range(4)]), 'trim', lit='lightmap')

    # seating group on the left wall
    s.add(S.quad((-2.5, 0.008, 1.2), (0.7, 0.008, 1.2), (0.7, 0.008, -1.2), (-2.5, 0.008, -1.2), uv=[[0, 1], [1, 1], [1, 0], [0, 0]]), 'rug', lit='lightmap')
    put = lambda i, x, y, z, yaw=0, tris=8000, tex=1024, **kw: s.instance(scan(i, tris, tex, **{k: kw.pop(k) for k in ('only', 'origin', 'edit') if k in kw}), pos=(x, y, z), yaw=yaw, **kw)
    put('sofa_03', -W + 0.52, 0, 0, PI / 2, 8000, 1024)
    put('throw_pillows_01', -W + 0.5, 0.52, -0.75, PI / 2 + 0.2, 3000, 512, only='pillow01', origin='base')
    put('throw_pillows_01', -W + 0.5, 0.52, 0.8, PI / 2 - 0.3, 3000, 512, only='pillow02', origin='base')
    put('coffee_table_round_01', -1.25, 0.008, 0.05, 0.3, 4000, 1024, scale=0.85)
    ty = 0.008 + 0.49 * 0.85
    put('tea_set_01', -1.2, ty, 0.0, 0.8, 6000, 512, only='teapot|cup_small_01|saucer_circular_03|sugar', origin='base')
    s.add(stack(3, 1).transformed(xform((-1.45, ty, 0.3), 0.4)), 'books', lit='vertex')
    put('ArmChair_01', -0.3, 0.008, -1.05, -0.9, 6000, 1024)
    put('side_table_01', -W + 0.3, 0, -1.75, PI / 2, 2500, 512)
    put('side_table_01', -W + 0.3, 0, 1.75, PI / 2, 2500, 512)
    lamp(s, (-W + 0.3, 0.55, -1.75), 1.0, 5, 'lamp_l')
    lamp(s, (-W + 0.3, 0.55, 1.75), 1.0, 5, 'lamp_r')
    noglass = lambda n, p: False if p.get('kind') == 'glass' else p
    put('fancy_picture_frame_01', -W + 0.005, 1.75, 0, PI / 2, 2000, 1024, scale=2.0, origin='wall')
    put('fancy_picture_frame_02', -W + 0.005, 1.72, -1.15, PI / 2, 2000, 512, scale=1.1, origin='wall')
    put('fancy_picture_frame_02', -W + 0.005, 1.72, 1.15, PI / 2, 2000, 512, scale=1.1, origin='wall')

    # between and beside the windows
    put('ClassicConsole_01', 0, 0, -D + 0.36, 0, 7000, 1024, scale=0.8)
    put('marble_bust_01', 0, 0.76, -D + 0.36, 0.25, 8000, 512)
    put('mantel_clock_01', 0.42, 0.76, -D + 0.36, -0.2, 3000, 256, edit=noglass)
    put('ceramic_vase_01', -0.42, 0.76, -D + 0.36, 0, 2000, 256, scale=0.7)
    put('potted_plant_02', -1.75, 0, -2.15, 0.6, 16000, 1024, scale=1.6)

    # library wall on the right
    shelf_y = [0.11, 0.39, 0.67, 0.96, 1.28, 1.66]
    for j, z in enumerate((-0.75, 0.68)):
        put('wooden_bookshelf_worn', W - 0.32, 0, z, -PI / 2, 6000, 1024)
        M = xform((W - 0.32, 0, z), -PI / 2)
        for i, y in enumerate(shelf_y):
            gap = (shelf_y[i + 1] if i < 5 else 2.02) - y - 0.06
            r = (i * 7 + j * 3) % 5
            L = 1.15 if r < 3 else 0.7
            x0 = -0.58 if r != 4 else -0.12
            s.add(books(L, min(gap, 0.3), seed=i + 10 * j).transformed(M @ xform((x0, y, 0.16))), 'spines', lit='vertex')
            if r >= 3:
                px = 0.36 if r == 3 else -0.36
                p = (M @ [px, y, 0.05, 1])[:3]
                put('ceramic_vase_01' if i % 2 else 'jug_01', *p, 0.5, 1500, 256, scale=0.6 if i % 2 else 0.9)
    put('vintage_grandfather_clock_01', W - 0.25, 0, 2.0, -PI / 2, 6000, 512, edit=noglass)

    # desk by the right window
    dk, kn = desk()
    DM = xform((1.55, 0, -1.55), 0)
    s.add(dk.transformed(DM), 'wood', lit='lightmap', density=1.5); s.add(kn.transformed(DM), 'brass', lit='vertex')
    put('dining_chair_02', 1.5, 0, -0.95, PI + 0.25, 6000, 512)
    glow = lambda n, p: {'kind': 'emissive', 'group': 'lamps', 'color': [0.7, 0.7, 0.68], 'emissive': [1, 0.75, 0.45], 'emissiveIntensity': 8, 'emit': False} if n.endswith('_light') else {**p, 'recolor': [0.10, 0.13, 0.11], 'contrast': 0.5}
    LM = xform((2.1, 0.76, -1.75), 0.9)
    s.instance(scan('desk_lamp_arm_01', 6000, 512, edit=glow), matrix=LM)
    lp = (LM @ [0, 0.66, -0.17, 1])[:3]
    s.spot(lp, (1.75, 0.76, -1.5), id='desklamp', temp=2900, intensity=9, angle=0.9, penumbra=0.5, radius=0.04, clear=0.08, group='lamps')
    s.add(stack(4, 7).transformed(xform((1.05, 0.76, -1.7), 0.2)), 'books', lit='vertex')
    s.add(S.span(-0.15, 0, -0.1, 0.15, 0.004, 0.1).transformed(xform((1.6, 0.76, -1.42), 0.15)), 'paper', lit='vertex')
    put('potted_plant_04', 1.0, 0.76, -1.38, 0, 3000, 256)
    lamp(s, (2.6, 0, -1.9), power=5, id='floorlamp', floor=True)

    # front wall
    put('hanging_picture_frame_02', -0.6, 1.65, D - 0.005, PI, 3000, 512, scale=1.6, origin='wall', edit=noglass)
    put('Ottoman_01', -0.6, 0, D - 0.45, PI, 3000, 512)

    # chandelier
    chand = lambda n, p: {'kind': 'emissive', 'group': 'ceiling', 'color': [0.7, 0.68, 0.62], 'roughness': 0.3, 'emissive': [1, 0.7, 0.4], 'emissiveIntensity': 10, 'emit': False} if n.startswith('lamps') else p
    put('Chandelier_01', -0.6, H, 0, 0, 12000, 512, edit=chand, scale=1.1)
    s.point((-0.6, H - 0.62, 0), id='chandelier', temp=2700, intensity=9, radius=0.25, near=0.5, clear=0.3, group='ceiling')

    # light
    s.sky(hdri='polyhaven:meadow_2', rotation='auto', intensity=3.0)
    s.sun({'azimuthDeg': 205, 'elevationDeg': 32}, temp=4600, intensity=14)
    s['look'] = 'filmic'
    s['env'] = {'volumetric': {'density': 0.004, 'anisotropy': 0.6, 'ambient': 0.1}}
    s.probe((-0.5, 1.4, 0), [-W, 0, -D, W, H, D], size=256)
    s.volume([-W, 0, -D, W, H, D], cell=0.4)
    s.variant('day', lightScale={'lamps': 0.0, 'ceiling': 0.0}, bake={'bounce': 0.85})
    s.variant('night', sun={'dir': {'azimuthDeg': 160, 'elevationDeg': 35}, 'temp': 9500, 'intensity': 1.2},
              sky={'hdri': 'polyhaven:moonlit_golf', 'rotation': 'auto', 'intensity': 0.3, 'showScale': 0.5}, lightScale={'lamps': 1.0, 'ceiling': 0.12},
              bake={'exposureBias': -1.9, 'balance': 0.3, 'bounce': 1.0}, look='filmic', env={'volumetric': {'density': 0.003, 'ambient': 0.1}})
    s.settings(density=28, maxSize=2048, cell=0.12, bounces=5, balance=0.3)

    s.mark('reader', (1.0, 0, 0.5), 0.5)
    s.mark('window', (-1.0, 0, -1.95), 1.9)
    s.collider((-W + 0.52, 0.5, 0), (0.46, 0.5, 1.37)); s.collider((1.55, 0.38, -1.55), (0.75, 0.38, 0.38))
    s.camera('wide', (2.3, 1.55, 2.3), (-1.2, 1.05, -1.2), 58)
    s.camera('sofa', (0.9, 1.35, 1.2), (-2.6, 1.0, -0.3), 55)
    s.camera('desk', (-0.6, 1.5, 1.6), (2.2, 1.0, -1.2), 58)
    s.camera('window', (0.6, 1.5, 2.3), (-0.2, 1.3, -2.6), 60)
    return s


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out = args[0] if args else '/tmp/kit/lib/light'
    q = args[1] if len(args) > 1 else 'final'
    vs = args[2].split(',') if len(args) > 2 else None
    s = build()
    if '--preview' in sys.argv:
        for v in vs or ['day', 'night']:
            s.preview(out, variant=v, width=640, height=360, spp=32)
    else:
        s.bake(out, quality=q, variants=vs)
