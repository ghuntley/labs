# python3 pbr.py <assets dir> [part...] : texture sets for the real-time PBR renderer (js/gfx/pbr.js).
# Every material is three tileable maps in assets/pbr/:
#   <m>_c  base colour
#   <m>_n  R, G tangent-space normal (OpenGL); B height, marched by silhouette parallax occlusion mapping
#   <m>_m  R ambient occlusion, G roughness, B metalness
# Plus wear.webp (imperfections and weathering masks) and decals.webp (decal atlas).
# Scanned surfaces are Poly Haven (CC0); plating, masonry, foliage, cloth, ice, wear and decals are generated here.
import sys, os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage
from noise import spectral, to8, norm01, normal_map, ss
from fetch import polyhaven

out = os.path.join(sys.argv[1], 'pbr'); os.makedirs(out, exist_ok=True)
N = 1024
rng = np.random.default_rng(12)


def scan(asset, kind, reps=1, n=None):
    n = n or N
    im = Image.open(polyhaven(asset, kind))
    if im.mode in ('I;16', 'I'):
        a = np.asarray(im).astype(np.float32) / 65535; im = Image.fromarray(a)
        a = np.asarray(im.resize((n // reps, n // reps), Image.BICUBIC))[..., None].repeat(3, -1)
    else: a = np.asarray(im.convert('RGB').resize((n // reps, n // reps), Image.LANCZOS)).astype(np.float32) / 255
    return np.tile(a, (reps, reps, 1))


def save(a, name, q=88, size=None):
    if a.ndim == 2: a = np.stack([a] * 3, -1)
    im = Image.fromarray(to8(a))
    if size: im = im.resize((size, size) if isinstance(size, int) else size, Image.LANCZOS)
    im.save(f'{out}/{name}.webp', quality=q, method=6); print(name, os.path.getsize(f'{out}/{name}.webp') // 1024, 'KB')


def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')


def detail(a, s=24):
    """High-passed, normalised detail of a scan."""
    d = a - blur(a, s); return d / (d.std() + 1e-6)


def layer(v): im = Image.new('L', (N, N), v); return im, ImageDraw.Draw(im)
f = lambda im: np.asarray(im, np.float32) / 255


def cavity_ao(h, k=3.5):
    return np.clip(1 - np.maximum(blur(h, 5) - h, 0) * k - np.maximum(blur(h, 18) - h, 0) * k * .5, .15, 1)


def emit(name, col, n, h, ao, rough, metal=0., size=768):
    """n: unit normals in -1..1."""
    z = np.zeros_like(h)
    save(col, name + '_c', 80, size)
    save(np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, h], -1), name + '_n', 84, size)
    save(np.stack([ao + z, rough + z, metal + z], -1), name + '_m', 82, size // 2 if size > 512 else size)


def integrate(n):
    """Height recovered from a tileable normal map (Frankot-Chellappa)."""
    z = np.maximum(n[..., 2], .2); gx = -n[..., 0] / z; gy = n[..., 1] / z
    H, W = gx.shape; fy = np.fft.fftfreq(H)[:, None] * 2 * np.pi; fx = np.fft.fftfreq(W)[None, :] * 2 * np.pi
    den = fx ** 2 + fy ** 2; den[0, 0] = 1
    F = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / den; F[0, 0] = 0
    F *= 1 - np.exp(-den / (2 * np.pi * 3 / W) ** 2)
    return np.real(np.fft.ifft2(F)).astype(np.float32)


def courses(rows, seed, wmin, wmax, bond=None):
    """Tileable coursed layout. Returns distance to the joint, block id and in-block coords."""
    r = np.random.default_rng(seed)
    hs = np.array(rows, np.float32); hs = np.round(hs / hs.sum() * N).astype(int); hs[-1] += N - hs.sum()
    E = np.zeros((N, N), np.float32); I = np.zeros((N, N), np.int32); U = np.zeros((N, N), np.float32); V = U.copy()
    y0 = 0; k = 0; xs = np.arange(N)
    for ri, h in enumerate(hs):
        ws = []
        while sum(ws) < N - wmax * .5: ws.append(int(r.integers(wmin, wmax + 1)))
        ws = np.round(np.array(ws) / sum(ws) * N).astype(int); ws[-1] += N - ws.sum()
        off = int(r.integers(N)) if bond is None else int((ri % 2) * bond)
        edges = np.concatenate([[0], np.cumsum(ws)])
        x = (xs - off) % N; j = np.searchsorted(edges, x, 'right') - 1
        px = x - edges[j]; w = ws[j]; py = np.arange(h)[:, None]
        E[y0:y0 + h] = np.minimum(np.minimum(px, w - 1 - px)[None], np.minimum(py, h - 1 - py))
        I[y0:y0 + h] = k + j[None]; U[y0:y0 + h] = (px / w - .5)[None]; V[y0:y0 + h] = py / h - .5
        y0 += h; k += len(ws)
    return E, I, U, V, k


def masonry(name, skin, rows, wmin, wmax, seed, size=768, joint=3., bev=10., chip=8., vary=.15, tilt=.05, relief=.15, tone=.08, sat=.6, mean=.55,
            tint=(1, 1, 1), mortar=.45, rough=(.7, 1.), reps=1, bond=None, holes=False, strength=10., dome=0., bump=1.2, contrast=1.):
    """Dressed masonry or cast panels laid in courses over a scanned skin, with deep joints for the parallax march."""
    c = scan(skin, 'Diffuse', reps); n0 = scan(skin, 'nor_gl', reps) * 2 - 1; arm = scan(skin, 'arm', reps)
    E, I, U, V, k = courses(rows, seed, wmin, wmax, bond)
    r = np.random.default_rng(seed + 1)
    # every block takes its own patch of the skin
    ox, oy = r.integers(0, N, k)[I], r.integers(0, N, k)[I]
    y, x = np.mgrid[0:N, 0:N]; sy, sx = (y + oy) % N, (x + ox) % N
    c, n0, arm = c[sy, sx], n0[sy, sx], arm[sy, sx]
    sk = norm01(blur(integrate(n0), 1.5), 1, 99)
    l = c.mean(-1, keepdims=True); c = l + (c - l) * sat; m = c.mean(); c = (m + (c - m) * contrast) / m * mean * np.array(tint, np.float32)
    R = lambda s=1.: r.uniform(-s, s, k).astype(np.float32)[I]
    ch = norm01(spectral(N, 1.7, seed + 2, lo=8)); ch2 = norm01(spectral(N, 2.2, seed + 3, lo=4))
    bite = chip * (ss(.45, .9, ch) * 1.5 + ch2 * .6)
    face = ss(joint, joint + bev, E - bite)
    face = face * face * (3 - 2 * face) * .5 + face * .5
    top = 1 - vary * (R() * .5 + .5) + (U * R(tilt) + V * R(tilt)) - dome * (U ** 2 + V ** 2) * 2 - (1 - sk) * relief
    h = .08 + (np.clip(top, .3, 1.1) - .08) * face + (1 - face) * ch * .05
    if holes:
        hole = np.ones_like(E)
        for hx in (-.36, .36):
            for hy in (-.25, .25): hole = np.minimum(hole, ss(.012, .022, np.hypot((U - hx) * 2, V - hy)))
        h = h * (.6 + .4 * hole); face_c = face * (.5 + .5 * hole)
    else: face_c = face
    h = np.clip(blur(h, 1.), 0, 1); h /= np.percentile(h, 99.9); h = np.clip(h, 0, 1)
    n = normal_map(h, strength) * 2 - 1; n[..., :2] += n0[..., :2] * bump * face[..., None]; n /= np.linalg.norm(n, axis=-1, keepdims=True)
    t = 1 + R(tone); warm = R(tone * .4)
    col = c * np.stack([t * (1 + warm), t, t * (1 - warm)], -1)
    # arrises are rubbed paler, joints hold dirt
    arris = ss(.2, .9, face) * ss(joint + bev * 2.5, joint + bev, E - bite)
    col = col * (1 + arris[..., None] * .12)
    col = col * face_c[..., None] + (c.mean((0, 1)) * mortar * (.8 + .4 * ch[..., None])) * (1 - face_c[..., None])
    rr = arm[..., 1]; rr = (rr - rr.mean()) / (rr.std() + 1e-3)
    rg = np.clip((rough[0] + rough[1]) / 2 + rr * (rough[1] - rough[0]) / 4 + R(.05), .05, 1) * face + .95 * (1 - face)
    emit(name, col, n, h, cavity_ao(h, 3), rg, 0., size)


def scanned(name, asset, size=768, sat=1., gain=1., tint=(1, 1, 1), reps=1, soft=1.2, rmul=1., radd=0., bump=1., top=99.7, flat=0., integ=0.):
    c = scan(asset, 'Diffuse', reps); n = scan(asset, 'nor_gl', reps) * 2 - 1
    arm = scan(asset, 'arm', reps); h = scan(asset, 'Displacement', reps)[..., 0]
    if h.std() < .01 or integ >= 1: h = integrate(n)
    elif integ: h = norm01(h) * (1 - integ) + norm01(integrate(n)) * integ
    l = c.mean(-1, keepdims=True); c = np.clip((l + (c - l) * sat) * gain * np.array(tint, np.float32), 0, 1)
    h = norm01(blur(h, soft), .5, top)
    if flat: h = 1 - (1 - h) ** (1 + flat)  # masonry: broad faces near the top, joints cut down
    if soft >= 2: n = np.stack([blur(n[..., i], .8) for i in range(3)], -1)
    n[..., :2] *= bump; n /= np.linalg.norm(n, axis=-1, keepdims=True)
    emit(name, c, n, h, np.minimum(.35 + .65 * arm[..., 0], cavity_ao(h, 2.5) * .5 + .5), np.clip(arm[..., 1] * rmul + radd, .05, 1), 0., size)


def hull():
    global rng
    # ---------------------------------------------------------------- hull plating
    alb, da = layer(200); hgt, dh = layer(170); rgh, dr = layer(128); met, dm = layer(150); seam, dsm = layer(0)


    def panel(x, y, w, h, d=0):
        big = w * h > 26000 or w > 260 or h > 260
        if big or ((w > 70 or h > 70) and rng.random() < .72):
            if (w > h) != (rng.random() < .15) and w > 60 or h <= 60:
                k = int(w * rng.choice([.5, .5, .4, .6, .33])); panel(x, y, k, h, d + 1); panel(x + k, y, w - k, h, d + 1)
            else:
                k = int(h * rng.choice([.5, .5, .4, .6, .33])); panel(x, y, w, k, d + 1); panel(x, y + k, w, h - k, d + 1)
            return
        box = [x, y, x + w - 1, y + h - 1]
        bare = rng.random() < .12
        v = int(np.clip(rng.normal(205, 7), 180, 230)); r = int(np.clip(rng.normal(128, 26), 60, 200)); e = int(rng.choice([150, 175, 200, 200, 225, 245]))
        if bare: v -= 25; r -= 40
        da.rectangle(box, fill=v); dr.rectangle(box, fill=r); dh.rectangle(box, fill=e); dm.rectangle(box, fill=255 if bare else int(rng.normal(170, 20)))
        sw = 3 if d < 5 else 2
        dsm.rectangle(box, outline=255, width=sw)
        t = rng.random(); m = 8
        if w < 44 or h < 36: return
        if t < .13:  # louvres
            x0, y0, x1, y1 = x + m, y + m, x + w - m, y + h - m
            if w > 120: x1 = x0 + 90
            dh.rectangle([x0 - 2, y0 - 2, x1 + 2, y1 + 2], fill=110)
            for j in range(y0, y1 - 5, 9):
                dh.rectangle([x0, j, x1, j + 4], fill=20); da.rectangle([x0, j, x1, j + 4], fill=80); dm.rectangle([x0, j, x1, j + 4], fill=200); dr.rectangle([x0, j, x1, j + 4], fill=190)
        elif t < .33:  # access hatch
            hw, hh = int(w * rng.uniform(.3, .6)), int(h * rng.uniform(.3, .6)); x0 = x + int(rng.uniform(m, max(m + 1, w - hw - m))); y0 = y + int(rng.uniform(m, max(m + 1, h - hh - m)))
            dsm.rounded_rectangle([x0, y0, x0 + hw, y0 + hh], 4, outline=170, width=1); dh.rounded_rectangle([x0 + 1, y0 + 1, x0 + hw - 1, y0 + hh - 1], 4, fill=e - 45)
            da.rounded_rectangle([x0 + 1, y0 + 1, x0 + hw - 1, y0 + hh - 1], 4, fill=v - 10)
            dh.rectangle([x0 + hw - 10, y0 + hh // 2 - 5, x0 + hw - 6, y0 + hh // 2 + 5], fill=e - 110)
        elif t < .5:  # raised sub-plates
            n = int(rng.integers(2, 5)); cw = (w - 2 * m) / n
            for i in range(n):
                b = [int(x + m + i * cw) + 2, y + m, int(x + m + (i + 1) * cw) - 2, y + h - m]
                dh.rectangle(b, fill=min(255, e + 50)); da.rectangle(b, fill=int(v + rng.normal(0, 8))); dr.rectangle(b, fill=int(np.clip(r + rng.normal(0, 30), 50, 210)))
        elif t < .56:  # a recessed trench carrying pipes
            y0 = y + h // 2 - 12
            dh.rectangle([x + m, y0, x + w - m, y0 + 24], fill=40); da.rectangle([x + m, y0, x + w - m, y0 + 24], fill=110)
            for j in (y0 + 4, y0 + 14):
                for k in range(7): dh.line([x + m, j + k, x + w - m, j + k], fill=int(90 + 60 * np.sin(np.pi * (k + .5) / 7)))
                da.rectangle([x + m, j, x + w - m, j + 6], fill=170); dm.rectangle([x + m, j, x + w - m, j + 6], fill=255); dr.rectangle([x + m, j, x + w - m, j + 6], fill=80)
        elif t < .62:  # stencil bars
            for i in range(int(rng.integers(2, 6))):
                b = [x + m + i * 9, y + h - m - 6, x + m + i * 9 + int(rng.integers(3, 7)), y + h - m]
                da.rectangle(b, fill=90); dm.rectangle(b, fill=40)
        elif t < .8:  # fasteners
            for i in range(x + 6, x + w - 5, 12):
                for j in (y + 7, y + h - 8): dh.ellipse([i - 2, j - 2, i + 2, j + 2], fill=min(255, e + 40)); dm.point((i, j), fill=255)
            for j in range(y + 18, y + h - 12, 12):
                for i in (x + 7, x + w - 8): dh.ellipse([i - 2, j - 2, i + 2, j + 2], fill=min(255, e + 40))


    for i in range(4):
        for j in range(4): panel(i * 256, j * 256, 256, 256)
    A, Hh, R, M, S = f(alb), f(hgt), f(rgh), f(met), f(seam)

    scan_c = scan('metal_plate_02', 'Diffuse').mean(-1); scan_r = scan('metal_plate_02', 'Rough')[..., 0]
    wear_c = scan('blue_metal_plate', 'Diffuse').mean(-1); wear_n = scan('blue_metal_plate', 'nor_gl') * 2 - 1
    micro = detail(scan_c, 10); wear = detail(wear_c, 16)
    streak = norm01(spectral(N, 2.0, 5, lo=3, aniso=(.25, 2.5)))
    grime = norm01(spectral(N, 2.4, 6, lo=2))

    # each plate bows slightly, so reflections break up across the hull
    Hh = Hh + spectral(N, 3.2, 8, lo=6, hi=40) * .012
    # bevelled plate edges, so that marched rays meet slopes and not sheer walls
    H2 = np.clip(blur(Hh, 1.6) - blur(S, 1.3) * .45, 0, 1)
    H2 = (H2 - H2.min()) / np.ptp(H2)
    cavity = np.clip((blur(H2, 6) - H2) * 3.5, 0, 1)
    edge = np.clip((H2 - blur(H2, 3)) * 6, 0, 1)
    chip = ss(2.4, 3.4, wear + edge * 2.5 + (grime - .5) * 1.5)
    dirt = np.clip(cavity * .8 + ss(.55, .95, streak) * .35 * grime + ss(.6, 1, grime) * .25, 0, 1)

    C = A * (1 + micro * .025) * (1 - dirt * .22) * (1 - blur(S, .7) * .4)
    C = C * (1 - chip * .5) + chip * .5 * .62
    col = np.stack([C, C * (1 - dirt * .03), C * (1 - dirt * .07)], -1)
    rough = np.clip(R * .8 + .1 + (scan_r - scan_r.mean()) * .3 + dirt * .25 - chip * .15 + blur(S, 1) * .2, 0, 1)
    metal = np.clip(M * (1 - dirt * .6) + chip, 0, 1)
    n = normal_map(H2 + micro * .006, 9) * 2 - 1
    n[..., :2] += wear_n[..., :2] * 1.5
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    emit('hull', col, n, H2, cavity_ao(H2), rough, metal, 1024)


def trim():
    br = spectral(N, 1.2, 21, lo=20, aniso=(12, 1))
    sc = detail(scan('metal_plate_02', 'Diffuse', 2).mean(-1), 6)
    sr = scan('blue_metal_plate', 'Rough', 2)[..., 0]
    # machined grooves running along the strip
    y = np.arange(N)[:, None] % 256
    groove = ss(0, 10, np.minimum(y, 256 - y)).astype(np.float32) * np.ones((1, N), np.float32)
    h = np.clip(.25 + .6 * groove + br * .02 - ss(1.5, 3, -sc) * .1, 0, 1)
    n = normal_map(blur(h, 1) + br * .01 + sc * .006, 8) * 2 - 1
    r = np.clip(.5 + br * .08 + (sr - sr.mean()) * 1.2 + (norm01(spectral(N, 2.5, 22, lo=3)) - .5) * .3, 0, 1)
    c = np.clip(.8 + br * .03 + sc * .02, 0, 1)
    emit('trim', np.stack([c] * 3, -1), n, h, cavity_ao(h), r, 1., 512)


def cloth():
    y, x = np.mgrid[0:N, 0:N].astype(np.float32)
    weave = np.sin(x * np.pi / 4) * np.sin(y * np.pi / 4)
    folds = spectral(N, 3., 31, lo=2, hi=24, aniso=(1, 4))
    h = norm01(folds + weave * .05)
    n = normal_map(h + weave * .01, 14) * 2 - 1
    c = np.clip(.75 + weave * .06 + folds * .05, 0, 1)
    emit('cloth', np.stack([c] * 3, -1), n, h, cavity_ao(h, 2), np.full_like(h, .85), 0., 512)


def leaf():
    """Clumps of foliage: overlapping blades."""
    r = random.Random(5); im = Image.new('RGB', (N, N), (14, 22, 8)); hm = Image.new('L', (N, N), 0)
    d, e = ImageDraw.Draw(im), ImageDraw.Draw(hm)
    clump = norm01(spectral(N, 2.6, 77, lo=3, hi=12))
    for i in range(5200):
        x, y, a, L = r.uniform(0, N), r.uniform(0, N), r.uniform(0, 6.28), r.uniform(22, 52); w = L * .3; k = i / 5200
        cl = float(clump[int(y) % N, int(x) % N])
        if cl < .25 + .5 * k * r.random(): continue
        g = r.uniform(.6, 1.2) * (.45 + .7 * k) * (.7 + .5 * cl)
        col = (int(95 * g * r.uniform(.8, 1.3)), int(130 * g), int(50 * g))
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                cx, cy = x + ox, y + oy
                if not (-90 < cx < N + 90 and -90 < cy < N + 90): continue
                ca, sa = math.cos(a), math.sin(a)
                P = [(cx + ca * L * t - sa * w * s * math.sin(math.pi * t), cy + sa * L * t + ca * w * s * math.sin(math.pi * t)) for s in (1, -1) for t in ((0, .25, .5, .75, 1) if s > 0 else (.75, .5, .25))]
                d.polygon(P, fill=col); d.line([P[0], P[4]], fill=tuple(min(255, int(v * 1.25)) for v in col), width=2)
                e.polygon(P, fill=int(40 + 150 * cl + 60 * k))
    c = f(im); h = blur(f(hm), 2.5); h = norm01(h)
    n = normal_map(blur(f(hm), 1.2), 10) * 2 - 1
    emit('leaf', c, n, h, cavity_ao(h), np.full_like(h, .55) + (1 - h) * .2, 0., 512)


def ice():
    """Glacial ice and alabaster: veined, softly fractured."""
    from noise import warp
    wx, wy = spectral(N, 2.8, 41, lo=2) * 80, spectral(N, 2.8, 42, lo=2) * 80
    v = warp(spectral(N, 2.4, 43, lo=3), wx, wy)
    vein = ss(.93, 1., 1 - np.abs(v) * .6) + ss(.96, 1., 1 - np.abs(warp(spectral(N, 2.2, 44, lo=8), wx, wy)) * .5) * .5
    base = norm01(warp(spectral(N, 2.8, 45, lo=2), wx * .5, wy * .5))
    h = norm01(blur(base - vein * .25, 2))
    c = np.clip(.92 - vein * .25 - (1 - base) * .12, 0, 1)
    n = normal_map(h, 12) * 2 - 1
    emit('ice', np.stack([c * .97, c * .99, c], -1), n, h, cavity_ao(h, 2), np.clip(.18 + vein * .4 + base * .15, 0, 1), 0., 512)


def wear():
    """R smudges and fingerprints, G scratches and chips, B rain streaks and grime."""
    smudge = norm01(spectral(N, 2.6, 51, lo=3) + .4 * spectral(N, 1.8, 52, lo=20))
    im, d = layer(0); r = random.Random(3)
    for _ in range(420):
        x, y, a, L = r.uniform(0, N), r.uniform(0, N), r.gauss(.4, .5) if r.random() < .7 else r.uniform(0, 6.3), r.uniform(10, 120) ** 1.0
        bend = r.gauss(0, .004); v = r.randint(90, 255); pts = []
        for k in range(8): pts.append((x, y)); x += math.cos(a) * L / 8; y += math.sin(a) * L / 8; a += bend * 10
        for ox in (-N, 0, N):
            for oy in (-N, 0, N): d.line([(p + ox, q + oy) for p, q in pts], fill=v, width=1 if L < 80 else 2)
    chips = norm01(spectral(N, 1.6, 53, lo=12) + .6 * spectral(N, 2.4, 54, lo=4))
    scr = np.maximum(f(im) * .9, chips * .75)
    streak = norm01(spectral(N, 2.2, 55, lo=4, aniso=(1, 8)))
    blot = norm01(spectral(N, 2.6, 56, lo=2))
    save(np.stack([smudge, scr, np.clip(streak * .6 + blot * .55 - .08, 0, 1)], -1), 'wear', 75, 768)


def decals():
    """4x4 atlas of masks. R paint coverage, G second tone, B grime or scorch (darkening)."""
    S = 512; A = np.zeros((S * 4, S * 4, 3), np.float32)
    def font(px, mono=False):
        for p in (['/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'] if mono else []) + ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf']:
            if os.path.exists(p): return ImageFont.truetype(p, px)
        return ImageFont.load_default(px)
    yy, xx = (np.mgrid[0:S, 0:S].astype(np.float32) - S / 2) / (S / 2); rr = np.hypot(xx, yy)
    def canvas(): im = Image.new('L', (S, S), 0); return im, ImageDraw.Draw(im)
    def worn(m, seed, k=.5):
        nz = norm01(spectral(S, 1.8, seed, lo=6)); big = norm01(spectral(S, 2.5, seed + 100, lo=2))
        return m * ss(k * .5, k * .5 + .25, nz * .6 + big * .5)
    def put(i, r=0, g=0, b=0):
        t = np.zeros((S, S, 3), np.float32); t[..., 0] = r; t[..., 1] = g; t[..., 2] = b
        edge = ss(1., .96, np.maximum(abs(xx), abs(yy))); A[(i // 4) * S:(i // 4 + 1) * S, (i % 4) * S:(i % 4 + 1) * S] = np.clip(t, 0, 1) * edge[..., None]
    def text(s, px, y=S // 2, mono=True, im=None):
        im, d = im or canvas(); d.text((S // 2, y), s, font=font(px, mono), fill=255, anchor='mm'); return im, d
    c = S // 2
    # 0 Spaceship-and-Sun
    im, d = canvas()
    for k in range(24):
        a = k / 24 * 2 * math.pi; L = 240 if k % 2 else 200
        d.polygon([(c + 115 * math.cos(a - .09), c + 115 * math.sin(a - .09)), (c + L * math.cos(a), c + L * math.sin(a)), (c + 115 * math.cos(a + .09), c + 115 * math.sin(a + .09))], fill=255)
    d.ellipse([c - 100, c - 100, c + 100, c + 100], fill=255)
    sh, e = canvas(); e.ellipse([90, 231, 422, 281], fill=255); e.polygon([(150, 240), (110, 200), (200, 240)], fill=255); e.polygon([(150, 272), (110, 312), (200, 272)], fill=255)
    sh = sh.rotate(35, resample=Image.BICUBIC); halo = f(sh.filter(ImageFilter.MaxFilter(15)))
    put(0, worn(f(im) * (1 - halo), 1, .3), worn(f(sh), 2, .3))
    # 1 Foundation: an open book under a star, ringed
    im, d = canvas(); d.ellipse([30, 30, 482, 482], outline=255, width=18)
    for s in (-1, 1):
        d.polygon([(c + s * 8, 250), (c + s * 150, 215), (c + s * 150, 360), (c + s * 8, 395)], fill=255)
        for k in range(4): d.line([(c + s * 30, 275 + k * 26), (c + s * 128, 250 + k * 26)], fill=0, width=8)
    st, e = canvas(); e.polygon([(c + (80 if k % 2 == 0 else 22) * math.cos(k * math.pi / 4 - math.pi / 2), 160 + (80 if k % 2 == 0 else 22) * math.sin(k * math.pi / 4 - math.pi / 2)) for k in range(8)], fill=255)
    put(1, worn(f(im), 3, .3), worn(f(st), 4, .3))
    # 2 landing ring
    im, d = canvas(); d.ellipse([20, 20, 492, 492], outline=255, width=22); d.ellipse([70, 70, 442, 442], outline=255, width=6)
    for k in range(12):
        a = k / 12 * 6.283; d.line([(c + 150 * math.cos(a), c + 150 * math.sin(a)), (c + 185 * math.cos(a), c + 185 * math.sin(a))], fill=255, width=10)
    st, e = canvas(); e.polygon([(c, 150), (c + 80, 330), (c, 290), (c - 80, 330)], fill=255)
    put(2, worn(f(im), 5, .6), worn(f(st), 6, .6))
    # 3 hazard stripes
    band = ((abs(yy) < .28) & (abs(xx) < .95)).astype(np.float32); stripe = (((xx + yy) * 5) % 1 < .5).astype(np.float32)
    w = worn(band, 7, .5); put(3, w * stripe, w * (1 - stripe))
    # 4-7 stencils
    for i, (s, px) in enumerate([('07', 300), ('F-155', 150), ('T-12067', 112), ('NO STEP', 100)]):
        im, d = text(s, px)
        if i == 3: d.rectangle([20, 170, 492, 342], outline=255, width=10)
        if i == 1: text('FAR STAR', 60, 370, im=(im, d))
        if i == 2: text('IMPERIAL NAVY', 44, 350, im=(im, d))
        m = f(im).copy(); m[:, 40::96] *= .2
        put(4 + i, worn(m, 10 + i, .45))
    # 8 chevrons
    im, d = canvas()
    for k in range(3): y = 90 + k * 120; d.polygon([(c, y), (c + 170, y + 110), (c + 170, y + 170), (c, y + 60), (c - 170, y + 170), (c - 170, y + 110)], fill=255)
    put(8, worn(f(im), 20, .6))
    # 9 atomic trefoil
    ang = np.arctan2(yy, xx); tre = ((rr < .62) & (rr > .2) & (((ang + 1.57) % 2.094) < 1.047)) | (rr < .13) | ((rr > .75) & (rr < .85))
    put(9, worn(ndimage.gaussian_filter(tre.astype(np.float32), 1), 21, .4))
    # 10 scorch
    nz = norm01(spectral(S, 2.2, 60, lo=3)); rays = norm01(ndimage.gaussian_filter(np.random.default_rng(1).random(720), 4))
    sc = ss(1., .2, rr + (nz - .5) * .7 + (rays[((ang + 3.1416) / 6.2832 * 719).astype(int)] - .5) * .5)
    put(10, b=sc * .9)
    # 11 oil stain
    nz = norm01(spectral(S, 2.8, 61, lo=2)); put(11, b=ss(.8, .45, rr + (nz - .5) * .9) * (.45 + .4 * nz))
    # 12 cracks
    im, d = canvas(); r = random.Random(8)
    def crack(x, y, a, L, w):
        for _ in range(L):
            nx, ny = x + math.cos(a) * 9, y + math.sin(a) * 9; d.line([(x, y), (nx, ny)], fill=255, width=max(1, int(w))); x, y = nx, ny; a += r.gauss(0, .35); w *= .96
            if r.random() < .08 and w > 2: crack(x, y, a + r.choice([-1, 1]) * .8, L // 2, w * .7)
    for k in range(5): crack(c, c, k * 1.3, 26, 6)
    put(12, b=ndimage.gaussian_filter(f(im), .8))
    # 13 drips
    st = norm01(spectral(S, 2., 62, lo=8, aniso=(1, 10))); put(13, b=ss(.45, .8, st) * ss(1, -.8, yy + (st - .5)) * ss(1, .5, abs(xx)))
    # 14 lane markings
    im, d = canvas()
    for k in range(4): d.rectangle([220, 20 + k * 128, 292, 100 + k * 128], fill=255)
    put(14, worn(f(im), 22, .6))
    # 15 cargo label
    im, d = canvas(); d.rectangle([40, 130, 472, 382], outline=255, width=10); text('CARGO', 90, 200, im=(im, d))
    r = random.Random(2); x = 70
    while x < 440: w = r.randint(4, 14); d.rectangle([x, 270, x + w, 350], fill=255); x += w + r.randint(5, 12)
    put(15, worn(f(im), 23, .4))
    save(A, 'decals', 85, 1536)


PARTS = {
    'hull': hull, 'trim': trim, 'cloth': cloth, 'leaf': leaf, 'ice': ice, 'wear': wear, 'decals': decals,
    'paving': lambda: masonry('paving', 'concrete_floor_worn_001', [1, 1, 1, 1], 220, 340, 5, 1024, joint=1., bev=3.5, chip=3., vary=.08, tilt=.04, relief=.2, tone=.05, sat=.4, mean=.5, rough=(.5, .85), mortar=.6, strength=6., contrast=1.5),
    'concrete': lambda: masonry('concrete', 'concrete_wall_008', [1] * 4, 512, 512, 3, 768, joint=1.5, bev=6., chip=4., vary=.1, tilt=.04, relief=.08, tone=.05, sat=.4, mean=.6, rough=(.7, .95), reps=2, bond=256, holes=True, contrast=1.6, mortar=.6, strength=7.),
    'stone': lambda: scanned('stone', 'large_grey_tiles', 768, sat=.6, gain=1.0, bump=1.6, rmul=.8, top=96, flat=1., integ=1.),
    'blocks': lambda: masonry('blocks', 'rock_boulder_dry', [1, 1.3, .9, 1.2, 1], 220, 420, 9, 768, joint=2., bev=13., chip=12., vary=.22, tilt=.15, relief=.3, tone=.1, sat=.7, mean=.55, tint=(1.05, 1, .92), rough=(.75, .95), strength=12., dome=.08, contrast=1.1, mortar=.55),
    'rock': lambda: scanned('rock', 'cliff_side', 768, sat=.4, gain=1.15, soft=2, top=99, integ=.5),
    'grass': lambda: scanned('grass', 'forrest_ground_01', 768, sat=.85, tint=(.92, 1.0, .85), gain=1.0, soft=2),
    'sand': lambda: scanned('sand', 'gravelly_sand', 640, sat=.85, gain=1.2, soft=2, integ=.6),
    'snow': lambda: scanned('snow', 'snow_02', 640, gain=1.25, soft=2, rmul=.8),
    'ash': lambda: scanned('ash', 'dark_rock_02', 640, sat=.6, gain=1.6, soft=1.6, rmul=.9, integ=.5),
}
if __name__ == '__main__':
    for p in sys.argv[2:] or PARTS: PARTS[p]()
