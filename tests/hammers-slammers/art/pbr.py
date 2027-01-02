"""Physically based material maps, from scanned CC0 Poly Haven textures.
python pbr.py   (after textures.py and foliage.py)

tex/<ground>_r.webp   r = ambient occlusion, g = roughness, b = relief height for parallax mapping
tex/pbr/<surface>.webp  three panels side by side:
    albedo multiplier (sqrt(m/2)), (normal x, normal y, roughness), (occlusion, metalness, relief height)
tex/foliage_n.webp    normal xy and roughness for the leaf atlas
tex/water_n.webp      tileable wave normals
tex/marks.webp, tex/decals.webp  hull markings and ground decals
js/gfx/surfaces.js    surface order and measured means"""
import json, os
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
from common import *
from noise import spectral, norm01, worley
from textures import TEX, GROUND

N = 512
# name: (scan, chroma kept, contrast, roughness range, metalness)
SURF = {
    'armor': ('green_metal_rust', 0., .5, (.42, .68), 0.),
    'steel': ('metal_plate_02', .3, .7, (.28, .55), 1.),
    'concrete': ('concrete_wall_006', .2, .8, (.72, .95), 0.),
    'cloth': ('hessian_230', .2, .7, (.82, 1.), 0.),
    'masonry': ('stone_wall', .5, 1., (.7, .95), 0.),
    'plaster': ('grey_plaster', .3, .8, (.75, .95), 0.),
    'wood': ('wood_planks_grey', .4, .9, (.65, .92), 0.),
    'tiles': ('clay_roof_tiles_02', .5, .9, (.55, .85), 0.),
    'slate': ('roof_slates_02', .3, .9, (.5, .8), 0.),
    'sheet': ('worn_corrugated_iron', .6, .8, (.35, .7), .6),
    'thatch': ('thatch_roof_angled', .4, .9, (.85, 1.), 0.),
    'brick': ('brick_wall_001', .8, 1., (.75, .95), 0.),
    'bark': ('pine_bark', .6, 1., (.75, .98), 0.),
    'rust': ('rusty_metal_04', 1., 1., (.4, .9), 1.),
    'asphalt': ('worn_asphalt', .2, .9, (.7, .95), 0.),
    'tread': ('metal_plate', .3, .8, (.35, .7), .8),
}


def scan(a, n=N):
    f = ph_tex(a); files = ph(a)
    alb = lin(rd(f['a'], n)); nor = rd(f['n'], n)[..., :2] * 2 - 1
    if 'arm' in f: arm = rd(f['arm'], n); ao, rough, met = arm[..., 0], arm[..., 1], arm[..., 2]
    else:
        g = lambda k, d: rd(get(files[k]['1k']['jpg']['url'], f'{SRC}/{a}/{k}.jpg'), n, 'L') if k in files else np.full((n, n), d, np.float32)
        ao, rough, met = g('AO', 1.), g('Rough', .7), g('Metal', 0.)
    h = norm01(rd(f['d'], n, 'L')) if 'd' in f else norm01(alb.mean(-1))
    return alb, nor, ao, rough, met, h


def nrm(h, k):
    """OpenGL tangent normal xy from a height field (image rows run downward)."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5
    v = np.stack([-gx * k, gy * k, np.ones_like(h)], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True)
    return v[..., :2]


def remap(r, lo, hi, aux):
    """Keep the scanned roughness pattern inside a plausible range for the material."""
    v = norm01(r, 2, 98) if r.std() > .025 else norm01(aux, 2, 98) * .7 + norm01(r + aux * .01) * .3
    return lo + (hi - lo) * v


def plates(n=N):
    """Welded armour plates with rivet rows: height, seam mask, edge wear mask, per-plate tone."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    # staggered layout: two rows, the lower one offset by half a plate
    row = (y >= n / 2).astype(int); xs = (x + row * n / 4) % n
    cw, ch = n / 2, n / 2
    fx, fy = xs % cw, y % ch
    d = np.minimum(np.minimum(fx, cw - fx), np.minimum(fy, ch - fy))
    seam = ss(3.5, .5, d); bevel = ss(0, 7, d)
    # rivets inset from the seams
    pitch = 32.; inset = 13.
    rx = (fx - inset) % pitch; rx = np.minimum(rx, pitch - rx); ry = (fy - inset) % pitch; ry = np.minimum(ry, pitch - ry)
    ex = np.minimum(np.abs(fx - inset), np.abs(fx - (cw - inset))); ey = np.minimum(np.abs(fy - inset), np.abs(fy - (ch - inset)))
    rr = np.minimum(np.hypot(ex, ry), np.hypot(ey, rx))
    rivet = np.sqrt(np.clip(1 - (rr / 4.2) ** 2, 0, 1))
    pid = row * 2 + (xs // cw).astype(int)
    tone = np.array([1., .95, 1.04, .98], np.float32)[pid]
    return bevel + rivet * .8, seam, ss(16, 2, d), tone, rivet


def bevel_h(p): return p / 1.8 * 1.1


def surface(name):
    a, chroma, contrast, (lo, hi), metal = SURF[name]
    alb, nor, ao, rough, met, h = scan(a)
    mean = alb.reshape(-1, 3).mean(0)
    m = alb / (mean + 1e-4)
    L = (alb @ np.array([.3, .59, .11], np.float32)); L = L / L.mean()
    m = L[..., None] + (m - L[..., None]) * chroma
    m = 1 + (m - 1) * contrast
    R = remap(rough, lo, hi, -h + (1 - L))
    M = np.full((N, N), metal, np.float32)
    if metal > 0:
        if met.std() > .05: M = np.clip(.35 + met * 1.2, 0, 1) * metal if name != 'steel' else np.clip(met * 1.1, 0, 1)
        else: M = M * (.7 + .3 * norm01(L))
        if name == 'rust': M = np.clip(met * 2.5 + .1, 0, 1); R = np.where(M > .5, lo + (R - lo) * .5, R)
        if name == 'sheet': M = metal * ss(.03, -.01, ndimage.gaussian_filter(alb[..., 0] - alb[..., 2], 2, mode='wrap')) * .8 + .1
    if name == 'armor':
        ph_, seam, edge, tone, rivet = plates()
        _, rnor, _, _, _, rh = scan('rusty_metal_02')
        chipn = spectral(N, 1.6, 71, lo=8) * .7 + spectral(N, 2.4, 72, lo=3) * .6
        chip = ss(2.3, 2.6, chipn + edge * 1.1 + rivet * .3)
        chip = ndimage.gaussian_filter(chip, .7, mode='wrap')
        H = ph_ + spectral(N, 3, 73, lo=2) * .25 - chip * .15
        nor = np.clip(nrm(ndimage.gaussian_filter(H, 1., mode='wrap'), 5.) + nor * .6 + rnor * .25, -1, 1)
        m = m * tone[..., None] * (1 - seam[..., None] * .55)
        ao = 1 - seam * .6
        R = R + seam * .2; R = R * (1 - chip) + .32 * chip
        M = chip; h = np.clip(.72 * bevel_h(ph_) + .1 + spectral(N, 3, 73, lo=2) * .02 - chip * .12, 0, 1)
    if name == 'cloth':  # folds over the weave
        f = spectral(N, 3., 81, lo=2, hi=10, aniso=(1, 2.5))
        nor = np.clip(nor * .8 + nrm(f, 9.), -1, 1); m = m * (1 + f[..., None] * .06); h = norm01(f + h)
    if name == 'concrete':  # shuttering lines and pits
        y = np.mgrid[0:N, 0:N][0] % (N // 4); line = ss(2.5, 0, np.minimum(y, N // 4 - y).astype(np.float32))
        d1, _, _ = worley(N, 40, 5); pit = ss(.16, .05, d1) * (spectral(N, 2.5, 6, lo=3) > .3)
        H = h * .6 - line - pit
        nor = np.clip(nor * 1.3 + nrm(ndimage.gaussian_filter(H, .8, mode='wrap'), 3.), -1, 1)
        ao = ao * (1 - .4 * line) * (1 - .4 * pit); h = norm01(H + .0)
    if name not in ('armor', 'cloth'): h = norm01(ndimage.gaussian_filter(h, .8, mode='wrap'), 1, 99.5)
    enc = np.sqrt(np.clip(m * .5, 0, 1))
    out = np.concatenate([enc, np.dstack([nor * .5 + .5, R]), np.dstack([ao, M, h])], 1)
    save(out, f'tex/pbr/{name}.webp', 76)
    return name


def ground(name):
    alb, nor, ao, rough, met, h = scan(TEX[name], 256)
    L = alb.mean(-1)
    base = float(np.clip(rough.mean(), .62, .95))
    if name in ('mud',): base = .62
    if name == 'snow': base = .6
    var = (rough - rough.mean()) / max(rough.std(), .02) * .06 + (.5 - h) * .12
    R = np.clip(base + var, .35, 1)
    rel = norm01(ndimage.gaussian_filter(h, 1.2, mode='wrap') - ndimage.gaussian_filter(h, 40, mode='wrap') * .7, 1, 99)
    save(np.dstack([ao, R, rel]), f'tex/{name}_r.webp', 82)
    return name, round(base, 2)


def foliage():
    A = np.asarray(Image.open(f'{OUT}/tex/foliage.webp').convert('RGBA'), np.float32) / 255
    A = cv2.resize(A, (1024, 512), interpolation=cv2.INTER_AREA)
    L = A[..., :3].mean(-1); al = A[..., 3]
    H = ndimage.gaussian_filter(L, 1.) * 4 + ndimage.gaussian_filter(al, 6) * 3
    gy, gx = np.gradient(H * 6)
    v = np.dstack([-gx, gy, np.ones_like(gx)]); v /= np.linalg.norm(v, axis=-1, keepdims=True)
    R = np.clip(.78 - (L - .25) * 1.2, .5, .92)
    save(np.dstack([v[..., :2] * .5 + .5, R]), 'tex/foliage_n.webp', 80)


def water():
    n = 512
    h = spectral(n, 3.2, 91, lo=3, hi=80) + .5 * spectral(n, 2.6, 92, lo=8, hi=120, aniso=(1, 1.8))
    d1, d2, _ = worley(n, 10, 93); h = h + .8 * ndimage.gaussian_filter(d1, 4, mode='wrap')
    save(np.dstack([nrm(h, 14.) * .5 + .5, norm01(h)]), 'tex/water_n.webp', 85)


def scorch():
    """Crater decal: r = coverage, g = albedo variation, b = height."""
    n = 256; y, x = (np.mgrid[0:n, 0:n] + .5) / n * 2 - 1
    r = np.sqrt(x * x + y * y); a = np.arctan2(y, x)
    nz = spectral(n, 2.2, 7, lo=3)
    rays = ndimage.gaussian_filter1d(np.random.default_rng(3).random(90), 1.2, mode='wrap')
    ry = rays[((a + np.pi) / 6.2832 * 90).astype(int) % 90]
    m = ss(1.0, .25, r + nz * .12 - (ry - .5) * .9) * ss(1, .85, r)
    alb, _, ao, _, _, h = scan('burned_ground_01', n)
    bowl = -np.exp(-(r / .3) ** 2) + .35 * np.exp(-((r - .38) / .1) ** 2)
    save(np.dstack([m, norm01(alb.mean(-1) * ao), np.clip(.6 + bowl * .5 + (h - .5) * .2, 0, 1)]), 'tex/scorch.webp', 82)


def markings():
    """Hull markings atlas, 4x4 cells of 2:1. r = paint, g = second colour."""
    from PIL import ImageDraw, ImageFont
    import glob, math
    fp = (glob.glob('/usr/share/fonts/**/DejaVuSans-Bold.ttf', recursive=True) + glob.glob('/usr/share/fonts/**/*Bold*.ttf', recursive=True))[0]
    font = ImageFont.truetype(fp, 96)
    W, H = 256, 128; out = np.zeros((H * 4, W * 4, 3), np.float32)
    nums = ['12', '07', '21', '34', '03', '16', '42', '09', '25', '11', '30', '18', '05', '27', '14', '08']
    wear = norm01(spectral(256, 1.5, 301, lo=12) + .6 * spectral(256, 2.5, 302, lo=3))
    for i, t in enumerate(nums):
        a = Image.new('L', (W, H)); b = Image.new('L', (W, H)); da, db = ImageDraw.Draw(a), ImageDraw.Draw(b)
        cx, cy, R = 58, 64, 44
        k = i % 4
        if k == 0:  # regimental roundel with chevrons
            db.ellipse([cx - R, cy - R, cx + R, cy + R], fill=255)
            for o in (-14, 8): da.line([(cx - 26, cy + o + 12), (cx, cy + o - 10), (cx + 26, cy + o + 12)], fill=255, width=11)
        elif k == 1:
            db.polygon([(cx, cy - R), (cx + R, cy), (cx, cy + R), (cx - R, cy)], fill=255); da.rectangle([cx - 8, cy - 26, cx + 8, cy + 26], fill=255)
        elif k == 2:
            db.polygon([(cx + R * math.cos(j * 1.0472), cy + R * math.sin(j * 1.0472)) for j in range(6)], fill=255)
            da.polygon([(cx, cy - 26), (cx + 24, cy + 18), (cx - 24, cy + 18)], fill=255)
        else:
            db.rectangle([cx - 40, cy - 40, cx + 40, cy + 40], fill=255)
            for o in (-22, 6): da.polygon([(cx + o, cy + 30), (cx + o + 14, cy + 30), (cx + o + 30, cy - 30), (cx + o + 16, cy - 30)], fill=255)
        da.text((178, 66), t, font=font, fill=255, anchor='mm')
        da.rectangle([110, 60, 250, 65], fill=0)  # stencil bridge
        A = np.asarray(a, np.float32) / 255; B = np.asarray(b, np.float32) / 255 * (1 - A)
        w = np.roll(wear, i * 37, 0)[:H]; keep = ss(.04, .16, w)
        out[(i // 4) * H:(i // 4 + 1) * H, (i % 4) * W:(i % 4 + 1) * W] = np.dstack([A * keep, B * keep, w])
    save(out, 'tex/marks.webp', 85)


def decals():
    """Ground decal atlas 4x2: r = coverage, g = tone, b = gloss. 0 oil, 1 cracks, 2 ruts, 3 crater, 4 puddle, 5 blast, 6 gravel spill, 7 road paint."""
    n = 256; y, x = (np.mgrid[0:n, 0:n] + .5) / n * 2 - 1; r = np.sqrt(x * x + y * y); edge = ss(1, .8, r)
    out = np.zeros((n * 2, n * 4, 3), np.float32)
    def put(i, a, t, g): out[(i // 4) * n:(i // 4 + 1) * n, (i % 4) * n:(i % 4 + 1) * n] = np.dstack([a * np.ones_like(r), t * np.ones_like(r), g * np.ones_like(r)])
    nz = lambda s, b=2.4, lo=3: spectral(n, b, 400 + s, lo=lo)
    put(0, ss(.75, .45, r + nz(0) * .18) * edge * .8, .1 + .1 * norm01(nz(1)), .55)
    d1, d2, _ = worley(n, 7, 3); from noise import warp
    c = warp(d2 - d1, nz(2, 3.4, 2) * 10, nz(3, 3.4, 2) * 10); put(1, ss(.09, .02, c) * ss(.9, .4, r + nz(4) * .15) * edge, .05, 0)
    rut = ss(.16, .08, np.abs(np.abs(x + .08 * np.sin(y * 3)) - .45)) * (.65 + .35 * (np.sin(y * 70) > 0))
    put(2, rut * ss(1, .6, np.abs(y)) * (.6 + .4 * norm01(nz(5))) * .8, .25, .2)
    _, _, ao, _, _, h = scan('burned_ground_01', n)
    put(3, ss(.85, .5, r + nz(6) * .12) * edge, np.clip(.15 + .5 * np.exp(-((r - .55) / .12) ** 2) + (h - .5) * .3, 0, 1), 0)
    put(4, ss(.7, .5, r + nz(7, 3) * .2) * edge * .8, .12, .85)
    ang = np.arctan2(y, x); rays = ndimage.gaussian_filter1d(np.random.default_rng(8).random(120), 1, mode='wrap')[((ang + np.pi) / 6.2832 * 120).astype(int) % 120]
    put(5, ss(.95, .2, r + nz(8) * .1 - (rays - .5) * 1.2) * edge * .9, .08 + h * .15, 0)
    _, _, ao2, _, _, h2 = scan('rubble', n); put(6, ss(.8, .3, r + nz(9) * .2 + (h2 - .5) * .4) * edge, .35 + .5 * h2 * ao2, 0)
    paint = ((np.abs(x) < .08) & ((y * 2) % 1 < .6)).astype(np.float32) * ss(-.8, .4, nz(10, 1.8, 6)); put(7, paint * .8, 1., 0)
    save(out, 'tex/decals.webp', 82)


if __name__ == '__main__':
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(surface, SURF)); R = dict(ex.map(ground, GROUND))
    foliage(); water(); scorch(); markings(); decals()
    open(f'{GAME}/js/gfx/surfaces.js', 'w').write('// Written by tests/hammers-slammers/art/pbr.py\n'
        f'export const SURFACES = {json.dumps(list(SURF))};\nexport const ROUGH = {json.dumps(R)};\n')
