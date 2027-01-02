"""Fetches CC0 Poly Haven surfaces and packs them for the game.
<name>.webp is albedo; <name>_n.webp holds normal X/Y and roughness;
<name>_h.webp holds height for parallax occlusion, ambient occlusion and metalness.
Also bakes tileable noise, a wave normal map and smoke puffs."""
import json, os, sys
from urllib import request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from PIL import Image

SRC = os.environ.get('SC_PH', '/tmp/sc/ph')
OUT = os.environ.get('SC_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/snow-crash/assets')) + '/mat'

# name: (poly haven id, size, desaturate, gain); gain < 1 sets the mean brightness for tinting
MATS = {
    'asphalt': ('asphalt_02', 1024, .4, 1.0),
    'concrete': ('concrete_wall_008', 512, .8, .6),
    'floor': ('concrete_floor_worn_001', 512, .7, .55),
    'paving': ('concrete_pavement', 512, .7, .6),
    'stucco': ('white_stucco', 512, .9, .8),
    'brick': ('red_brick_03', 512, 0, 1.0),
    'block': ('concrete_block_wall', 512, .8, .55),
    'corrugated': ('corrugated_iron_02', 512, .9, .65),
    'container': ('container_side', 512, 1.0, .6),
    'rust': ('rusty_metal_04', 512, 0, 1.0),
    'plate': ('metal_plate', 512, .8, .5),
    'steel': ('blue_metal_plate', 512, 1.0, .6),
    'shutter': ('painted_metal_shutter', 512, .9, .65),
    'grass': ('grass_ground', 512, 0, 1.0),
    'dirt': ('dry_ground_rocks', 512, .1, 1.0),
    'sand': ('aerial_sand', 512, 0, 1.0),
    'rock': ('rock_face_03', 512, .2, 1.0),
    'forest': ('forest_ground_04', 512, 0, 1.0),
    'bark': ('bark_brown_02', 256, 0, 1.0),
    'planks': ('weathered_planks', 512, .1, 1.0),
    'wood': ('wood_floor', 512, 0, 1.0),
    'walnut': ('natural_walnut_veneer', 256, 0, 1.0),
    'siding': ('white_planks_clean', 512, .9, .8),
    'roof': ('grey_roof_01', 512, .9, .5),
    'tiles': ('clay_roof_tiles_02', 512, 0, 1.0),
    'tatami': ('tatami_mat', 512, 0, 1.0),
    'tile': ('long_white_tiles', 512, .7, .7),
    'marble': ('marble_01', 512, .3, 1.0),
    'carpet': ('dirty_carpet', 256, 1.0, .5),
    'ceiling': ('ceiling_interior', 256, .8, .75),
    'fabric': ('rough_linen', 256, 1.0, .75),
    'mud': ('mud_cracked_dry_03', 512, .1, 1.0),
    'panel': ('dark_paneled_wood', 512, 0, 1.6),
    'hangar': ('hangar_concrete_floor', 512, .8, .5),
}


def get(url, path=None):
    if path and os.path.exists(path): return open(path, 'rb').read()
    b = request.urlopen(request.Request(url, headers={'User-Agent': 'labs-snow-crash/1.0'}), timeout=60).read()
    if path: open(path, 'wb').write(b)
    return b


def img(path, size):
    return np.asarray(Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS)).astype(np.float32) / 255


def save(a, name, q=72):
    a = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
    Image.fromarray(a).save(f'{OUT}/{name}.webp', quality=q, method=5)


def integrate(nm):
    """Height from a tileable normal map (Frankot-Chellappa)."""
    n = nm * 2 - 1; z = np.maximum(n[..., 2], .2)
    gx, gy = -n[..., 0] / z, n[..., 1] / z
    S = gx.shape[0]; f = np.fft.fftfreq(S) * 2 * np.pi; fx, fy = np.meshgrid(f, f)
    d = fx ** 2 + fy ** 2; d[0, 0] = 1
    d = d + (2 * np.pi * 1.5 / S) ** 2
    return np.fft.ifft2((-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / d).real


def blur(a, s):
    k = int(s * 3) + 1; p = np.pad(a, k, mode='wrap')
    return cv2.GaussianBlur(p.astype(np.float32), (0, 0), s)[k:-k, k:-k]


def spread(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(h - l, 1e-6), 0, 1)


# Displacement maps that disagree with their normals are rebuilt from the normals.
REBUILD = {'siding', 'marble', 'tatami', 'floor', 'walnut', 'steel'}
# Built surfaces read better with the broad warping taken out.
LEVEL = {'brick', 'block', 'plate', 'roof', 'tiles', 'tile', 'paving', 'ceiling', 'panel', 'planks', 'wood', 'asphalt', 'shutter', 'floor', 'marble', 'tatami', 'walnut', 'steel', 'bark', 'siding', 'concrete', 'stucco', 'hangar', 'rust'}


def relief(name, disp, nm):
    h = np.asarray(Image.open(disp).convert('L').resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255
    if name in REBUILD or h.std() < .015: h = integrate(nm)
    h = h.astype(np.float32)
    if name in LEVEL: h = h - .8 * blur(h, 40)
    h = spread(h, 1, 98.5)
    return blur(h, .7)


def mat(name):
    pid, size, desat, gain = MATS[name]
    files = json.loads(get(f'https://api.polyhaven.com/files/{pid}', f'{SRC}/{pid}.json'))
    def fetch(keys):
        for k in keys:
            if k in files:
                f = files[k]['1k']; f = f.get('jpg') or f.get('png'); p = f'{SRC}/{pid}_{k}' + os.path.splitext(f['url'])[1]
                get(f['url'], p); return p
    d, n, r, arm, disp = fetch(['Diffuse', 'diff']), fetch(['nor_gl']), fetch(['Rough', 'rough', 'arm']), fetch(['arm']), fetch(['Displacement'])
    size = max(size, 512)
    c = img(d, size)
    l = c @ np.float32([.3, .59, .11])
    if gain < 1: gain = gain / l.mean()
    c = (c * (1 - desat) + l[..., None] * desat) * gain
    if name == 'grass': c = c * np.float32([.85, 1.05, .75])
    if name == 'asphalt':
        mean = c.mean((0, 1)); c = mean + (c - mean) * .6
    if name == 'sand': c = c * np.float32([1.08, 1.0, .85])
    save(c, name, 74)
    s2 = 512
    full = img(n, s2); nm = full[..., :2] - .5; ro = img(r, s2)[..., 1]
    # faint relief would vanish in compression and at a distance
    sd = float(nm.std()); nm = nm * float(np.clip(.03 / max(sd, 1e-3), 1, 2.5))
    # likewise faint roughness variation, within reason
    rm, rs = float(ro.mean()), float(ro.std())
    ro = rm + (ro - rm) * float(np.clip(.025 / max(rs, 1e-3), 1, 2))
    save(np.dstack([nm[..., 0] + .5, nm[..., 1] + .5, np.clip(ro, .05, 1)]), name + '_n', 88)
    h = relief(name, disp, full)
    A = img(arm, s2)
    ao = A[..., 0]; ao = np.clip(ao / max(np.percentile(ao, 95), .2), 0, 1)
    cav = np.clip(1 - np.maximum(0, blur(h, 6) - h) * 1.5, 0, 1)
    ao = np.minimum(ao, cav)
    me = A[..., 2]
    me = np.clip(me / max(np.percentile(me, 98), .1), 0, 1) if me.std() > .05 else np.ones_like(me)
    save(np.dstack([h, ao, me]), name + '_h', 88)
    return name


def finish():
    """Imperfections on painted, plastic and bare metal parts: fine relief and
    scratches in R/G, smudges and uneven wear in B."""
    S = 512
    rng = np.random.default_rng(35)
    h = fbm(S, 31, 1.2, 32) * .5 + fbm(S, 32, 2.2, 4) * .3
    scr = np.zeros((S * 3, S * 3), np.float32)
    for _ in range(90):
        x, y = rng.uniform(S, 2 * S, 2); a = rng.uniform(0, np.pi) if rng.random() < .5 else rng.normal(.3, .25)
        L = rng.uniform(10, 90); bend = rng.normal(0, .3)
        pts = np.array([[x + np.cos(a + bend * t) * L * t, y + np.sin(a + bend * t) * L * t] for t in np.linspace(0, 1, 8)])
        cv2.polylines(scr, [pts.astype(np.int32)], False, float(rng.uniform(.3, 1)), 1, cv2.LINE_AA)
    scr = sum(scr[i * S:(i + 1) * S, j * S:(j + 1) * S] for i in range(3) for j in range(3))
    scr = np.clip(scr, 0, 1)
    h = h - scr * 3
    gx = np.roll(h, -1, 1) - np.roll(h, 1, 1); gy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    k = .06 / gx.std()
    wear = fbm(S, 33, 2.6, 2) * .7 + fbm(S, 34, 1.4, 16) * .3
    wear = (wear - wear.mean()) / wear.std()
    save(np.dstack([.5 - gx * k, .5 + gy * k, .5 + wear * .16 + scr * .3]), 'finish_n', 88)
    # weathering: R grime blotches, G rain streaks, B chipped paint
    g = fbm(S, 41, 2.4, 3)
    st = fbm(S, 42, 1.6, 6); st = cv2.resize(cv2.resize(st.astype(np.float32), (S, 24), interpolation=cv2.INTER_AREA), (S, S), interpolation=cv2.INTER_CUBIC)
    st = (st - st.mean()) / st.std() + fbm(S, 43, 2.5, 2) * .5
    ch = fbm(S, 44, 1.8, 8)
    save(np.dstack([g * .2 + .5, st * .2 + .5, ch * .2 + .5]), 'grime', 85)


def fbm(S, seed, beta=1.8, lo=2):
    rng = np.random.default_rng(seed)
    f = np.fft.fftfreq(S) * S; fx, fy = np.meshgrid(f, f); r = np.hypot(fx, fy); r[0, 0] = 1
    amp = 1 / r ** (beta / 2 + .4); amp[r < lo] = 0
    z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real
    z = (z - z.mean()) / z.std(); return z


def cells(S, n, seed):
    rng = np.random.default_rng(seed); p = rng.random((n, 2)) * S
    from scipy.spatial import cKDTree
    t = cKDTree(p, boxsize=S); y, x = np.mgrid[0:S, 0:S]
    d, _ = t.query(np.stack([x.ravel(), y.ravel()], 1), 2)
    return d[:, 0].reshape(S, S) / (S / np.sqrt(n)), (d[:, 1] - d[:, 0]).reshape(S, S) / (S / np.sqrt(n))


def generated():
    S = 512
    a = fbm(S, 1, 2.6); b = fbm(S, 2, 2.2, 8); c, e = cells(S, 90, 3)
    save(np.dstack([a * .18 + .5, b * .18 + .5, np.clip(c, 0, 1)]), 'noise', 80)
    # clouds: billowy fbm
    z = fbm(S, 11, 3.0, 3); w1, _ = cells(S, 60, 12); w2, _ = cells(S, 300, 13)
    cl = z * .16 + (1 - np.clip(w1, 0, 1)) * .25 + (1 - np.clip(w2, 0, 1)) * .12
    cl = (cl - cl.mean()) / cl.std()
    save(np.dstack([cl * .17 + .5, fbm(S, 14, 2.4, 4) * .17 + .5, fbm(S, 15, 3.4, 1) * .2 + .5]), 'clouds', 85)
    # waves: directional spectrum
    rng = np.random.default_rng(7)
    f = np.fft.fftfreq(S) * S; fx, fy = np.meshgrid(f, f); r = np.hypot(fx, fy); r[0, 0] = 1
    dirw = .25 + .75 * np.abs(fx * .8 + fy * .6) / r
    amp = dirw / r ** 1.9; amp[r < 5] = 0
    h = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real; h /= h.std()
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)); gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0))
    k = .35 / gx.std()
    n = np.dstack([-gx * k, -gy * k, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    save(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(h * .2 + .5, 0, 1)]), 'waves', 82)
    # smoke: 2x2 puffs, R density, G lighting
    P = 256; out = np.zeros((P * 2, P * 2, 3))
    y, x = (np.mgrid[0:P, 0:P] + .5) / P * 2 - 1
    for i in range(4):
        z = fbm(P, 20 + i, 1.6, 2); z2 = fbm(P, 40 + i, 1.4, 6)
        rad = np.hypot(x, y)
        d = np.clip((1 - rad * 1.25) * 1.8 + z * .35 + z2 * .12, 0, 1) * np.clip((1 - rad) * 5, 0, 1)
        d = d * d * (3 - 2 * d)
        gy, gx = np.gradient(cv2.GaussianBlur(d, (0, 0), 6))
        lit = np.clip(.6 + (gy * 40 + gx * 15) - y * .25, 0, 1)
        out[(i // 2) * P:(i // 2 + 1) * P, (i % 2) * P:(i % 2 + 1) * P] = np.dstack([d, lit, np.clip(z2 * .25 + .5, 0, 1)])
    save(out, 'smoke', 80)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); os.makedirs(SRC, exist_ok=True)
    names = sys.argv[1:] or list(MATS)
    with ThreadPoolExecutor(8) as ex:
        for n in ex.map(mat, names): pass
    finish()
    if not sys.argv[1:]: generated()
