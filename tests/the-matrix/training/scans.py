"""Fetch CC0 scanned surfaces from Poly Haven and pack them for acts/training/view/scans.js.

    pip install --target /tmp/py numpy scipy pillow
    PYTHONPATH=/tmp/py python3 tests/the-matrix/training/scans.py [id ...]

With no ids it packs every surface the built models (`sc_<id>`) and the views (`S.scans([...])`) use,
and drops the rest. `--sync` packs only the missing ones.

Downloads are cached in $SCANS (default /tmp/tr-scans). Writes, per surface,
games/the-matrix/assets/training/tex/<id>_{c,n,o}.webp and the manifest view/scanlist.js.
  _c  base colour, sRGB
  _n  R,G tangent normal (OpenGL), B height (1 = top of the surface)
  _o  R occlusion, G roughness, B metalness
"""
import glob, io, json, os, re, struct, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '../../../games/the-matrix'))
OUT = os.path.join(GAME, 'assets/training/tex')
CACHE = os.environ.get('SCANS', '/tmp/tr-scans')
UA = {'User-Agent': 'the-matrix-training-build/1.0'}


def fetch(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r: data = r.read()
        with open(path + '.part', 'wb') as f: f.write(data)
        os.replace(path + '.part', path)
    return path


def api(kind, name):
    with open(fetch(f'https://api.polyhaven.com/{kind}/{name}', f'{CACHE}/{name}/{kind}.json')) as f: return json.load(f)


def source(name, res='1k'):
    files = api('files', name)
    def get(key):
        if key not in files: return None
        e = files[key].get(res) or files[key]['1k']
        e = e.get('jpg') or e.get('png')
        return fetch(e['url'], f"{CACHE}/{name}/{os.path.basename(e['url'])}")
    return {k: get(k) for k in ('Diffuse', 'nor_gl', 'arm', 'Displacement', 'Rough', 'AO', 'Metal')}


def img(path, N, mode='RGB'):
    im = Image.open(path)
    if im.mode in ('I;16', 'I'): return np.asarray(im.convert('F').resize((N, N), Image.LANCZOS), np.float32) / 65535
    return np.asarray(im.convert(mode).resize((N, N), Image.LANCZOS), np.float32) / 255


lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - 0.055)
hexc = lambda h: lin(np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32))
lum = lambda c: c @ np.array([0.2126, 0.7152, 0.0722], np.float32)
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
blur = lambda a, s: ndimage.gaussian_filter(a, s, mode='wrap')


def fbm(N, seed, base=4, octaves=5):
    r = np.random.default_rng(seed); out = np.zeros((N, N), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        p = base << o
        if p > N: break
        g = r.random((p, p)).astype(np.float32)
        out += amp * ndimage.zoom(np.tile(g, (3, 3)), N / p, order=3, mode='grid-wrap')[N:2 * N, N:2 * N]
        tot += amp; amp *= 0.5
    out /= tot
    return (out - out.min()) / (out.max() - out.min() + 1e-6)


def normal_of(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=2, keepdims=True)


def blend(a, b):
    n = np.dstack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * b[..., 2]])
    return n / np.linalg.norm(n, axis=2, keepdims=True)


def load(name, N):
    s = source(name, '2k' if N > 1024 else '1k')
    c = lin(img(s['Diffuse'], N)); n = img(s['nor_gl'], N) * 2 - 1
    if s['arm']: o = img(s['arm'], N)
    else:
        one = np.ones((N, N), np.float32)
        o = np.dstack([img(s['AO'], N, 'L') if s['AO'] else one, img(s['Rough'], N, 'L') if s['Rough'] else one * .6, img(s['Metal'], N, 'L') if s['Metal'] else one * 0])
    h = img(s['Displacement'], N, 'L') if s['Displacement'] else lum(c)
    return dict(c=c, n=n, ao=o[..., 0], r=o[..., 1], m=o[..., 2], h=h)


# ------------------------------------------------------------------ treatments
def plates(k=(2, 2), seam=0.006, vary=0.12, rivets=0, seed=1, stagger=0.5):
    """Cut a surface into staggered plates with sunk seams and optional rivet rows."""
    def f(M):
        N = M['h'].shape[0]; y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N
        row = (y * k[1]).astype(int); xx = (x + (row % 2) * stagger / k[0]) % 1; col = (xx * k[0]).astype(int)
        r = np.random.default_rng(seed); var = r.uniform(-1, 1, (k[1], k[0])).astype(np.float32)[row, col]
        sh = r.integers(0, N, (k[1], k[0], 2)); yy, xg = np.mgrid[0:N, 0:N]
        sy, sx = (yy + sh[row, col, 0]) % N, (xg + sh[row, col, 1]) % N
        for key in M: M[key] = M[key][sy, sx]
        fu, fv = (xx * k[0]) % 1, (y * k[1]) % 1
        ex, ey = np.minimum(fu, 1 - fu) / k[0], np.minimum(fv, 1 - fv) / k[1]; e = np.minimum(ex, ey)
        face = sstep(seam * 0.3, seam * 1.6, e)
        H = face * 0.8
        if rivets:
            d = 0.022; pu = ((x * rivets) % 1 - .5) / rivets; pv = ((y * rivets) % 1 - .5) / rivets
            rr = np.minimum(np.hypot(pu, ey - d), np.hypot(pv, ex - d))
            H = H + 0.2 * np.sqrt(np.clip(1 - (rr / 0.006) ** 2, 0, 1))
        M['c'] = M['c'] * (1 + vary * var[..., None]) * (0.35 + 0.65 * face[..., None])
        M['n'] = blend(M['n'], normal_of(H, 3.0 * N / 512))
        M['h'] = H * 0.5 + M['h'] * 0.5 * face
        M['ao'] = M['ao'] * (0.4 + 0.6 * sstep(0, seam * 4, e))
        M['r'] = np.clip(M['r'] + var * 0.05 + (1 - face) * 0.3, 0, 1)
        return M
    return f


def grime(amount=0.4, seed=3, runs=False, col=(0.55, 0.5, 0.45)):
    """Broad soot and oil, optionally drawn out downward."""
    def f(M):
        N = M['h'].shape[0]
        g = sstep(0.45, 0.85, fbm(N, seed, 3, 6))
        if runs:
            s = ndimage.gaussian_filter(fbm(N, seed + 1, 16, 3), (N / 10, N / 300), mode='wrap')
            s = (s - s.min()) / (s.max() - s.min()); g = np.maximum(g * 0.7, sstep(0.55, 0.85, s))
        g = g * amount
        M['c'] = M['c'] * (1 - g[..., None] + g[..., None] * np.array(col, np.float32))
        M['r'] = np.clip(M['r'] + g * 0.25, 0, 1); M['m'] = M['m'] * (1 - g)
        return M
    return f


def mats(M):
    """Three long rows of matting in a 3 m tile, reeds running across each row, one dark cloth seam between rows."""
    N = M['h'].shape[0]; y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N
    row = np.minimum((y * 3).astype(int), 2); v = y * 3 - row
    r = np.random.default_rng(4); tone = np.array([1.0, 0.95, 1.03], np.float32)[row]
    yy, xx = np.mgrid[0:N, 0:N]
    # two repeats of the scan across the tile, each row shifted along
    sy, sx = (yy * 2 + row * 311) % N, (xx * 2 + row * 517) % N
    for key in M: M[key] = M[key][sy, sx]
    e = np.minimum(v, 1 - v)
    border = 1 - sstep(0.022, 0.026, e); seam = 1 - sstep(0.001, 0.006, e)
    # a faint joint every 1.5 m, staggered row to row
    j = np.abs(((x * 2 + row * 0.37) % 1) - 0.5); joint = 1 - sstep(0.002, 0.005, j)
    weave = 0.5 + 0.5 * np.sin(y * N * 1.3) * np.sin(x * N * 1.3)
    cloth = hexc('#2a2620') * (0.75 + 0.5 * weave[..., None])
    crown = sstep(0.02, 0.09, e)
    M['c'] = (M['c'] * (tone * (0.85 + 0.15 * crown) * (1 - 0.35 * joint))[..., None] * (1 - border[..., None]) + cloth * border[..., None]) * (1 - 0.7 * seam[..., None])
    H = sstep(0, 0.012, e) * 0.55 + crown * 0.25 - joint * 0.15
    M['n'] = blend(M['n'] * (1 - border[..., None] * np.array([.8, .8, 0])), normal_of(H, 2.5 * N / 512))
    M['h'] = H + M['h'] * 0.2 * (1 - border); M['r'] = M['r'] * (1 - border) + 0.85 * border
    M['ao'] = M['ao'] * (1 - 0.6 * seam) * (1 - 0.3 * joint)
    return M


def turn(M):
    """Quarter turn, for grain that should run the other way."""
    for key in M: M[key] = np.rot90(M[key]).copy()
    n = M['n']; M['n'] = np.dstack([-n[..., 1], n[..., 0], n[..., 2]])
    return M


# id: source, options. tint recolours to that mean; sat keeps some of the scan's own hue.
# rough remaps roughness to (mean, spread). depth is relief in metres for parallax.
S = {
    # ship: grimy riveted plating, slatted shutters and worn deck plate
    'hull':    ('rusty_metal_sheet', dict(tint='#5a5c5c', sat=0.3, con=1.0, rough=(0.55, 1.0), metal=0.0, tile=2.4, depth=0.012, kind='painted', post=[plates((2, 2), 0.004, 0.14, 16, 4), grime(0.5, 5, True)])),
    'shutter': ('rusted_shutter', dict(tint='#55585a', sat=0.25, con=0.8, rough=(0.5, 0.8), metal=0.5, tile=1.8, depth=0.03, kind='metal', post=[grime(0.4, 6, True)])),
    'deck':    ('metal_plate', dict(rep=3, tint='#55565a', sat=0.2, con=0.8, rough=(0.48, 1.0), metal=0.6, tile=2.4, depth=0.008, kind='metal', post=[plates((2, 2), 0.003, 0.15, 0, 7), grime(0.7, 8, col=(0.5, 0.48, 0.45))])),
    # wasteland
    'crust':   ('mud_cracked_dry_03', dict(tint='#4a4c4e', sat=0.1, con=1.2, rough=(0.85, 0.8), tile=3.5, depth=0.05, kind='ground')),
    'basalt':  ('rock_face_04', dict(tint='#44474a', sat=0.15, con=1.2, rough=(0.8, 1.0), tile=5.0, depth=0.12, kind='stone')),
    'scree':   ('rocks_ground_02', dict(tint='#45474a', sat=0.15, con=0.9, rough=(0.85, 0.8), tile=3.0, depth=0.08, kind='ground', q=70, nq=72)),
    'debris':  ('concrete_debris', dict(tint='#4c4e50', sat=0.15, con=1.1, rough=(0.85, 0.8), tile=2.5, depth=0.08, kind='concrete', N=512)),
    # fields
    'mire':    ('brown_mud_02', dict(tint='#4a3c36', sat=0.5, con=1.1, rough=(0.4, 1.2), tile=3.0, depth=0.04, kind='ground', N=512)),
    # dojo
    'tatami':  ('tatami_mat_borderless', dict(tint='#a39a70', sat=0.6, con=1.6, rough=(0.6, 1.0), tile=3.0, depth=0.01, kind='fabric', post=[mats], q=80)),
    'timber':  ('dark_wood', dict(tint='#6a4a34', sat=0.5, con=0.75, rough=(0.5, 1.0), tile=2.2, kind='wood', q=72, post=[turn])),
    'boards':  ('wood_floor_worn', dict(tint='#5e4432', sat=0.6, con=1.1, rough=(0.36, 1.2), tile=2.4, depth=0.008, kind='wood', q=72)),
    'reeds':   ('bamboo_wall', dict(tint='#8a6a48', sat=0.6, con=1.3, rough=(0.6, 1.0), tile=1.6, depth=0.02, kind='wood', N=512, q=75)),
    'clay':    ('clay_plaster', dict(tint='#9a8058', sat=0.6, con=1.3, rough=(0.85, 0.8), tile=2.0, depth=0.006, kind='plaster', q=72, nq=75, post=[grime(0.15, 12, True, (0.7, 0.65, 0.6))])),
    # city
    'ashlar':  ('sandstone_blocks_05', dict(tint='#6a665e', sat=0.4, con=1.0, rough=(0.8, 0.8), tile=3.0, depth=0.05, kind='stone')),
    'roofing': ('concrete_floor_worn_001', dict(tint='#8a8c8c', sat=0.3, con=1.6, rough=(0.8, 1.0), tile=4.0, depth=0.008, kind='concrete', post=[plates((2, 2), 0.003, 0.06, 0, 9, 0), grime(0.35, 11)])),
}


def build(i):
    name, o = S[i]; N = o.get('N', 1024)
    M = load(name, N)
    if o.get('rep'): M = {k: np.tile(v, (o['rep'], o['rep']) + (1,) * (v.ndim - 2)) for k, v in load(name, N // o['rep']).items()}; N = N // o['rep'] * o['rep']
    lo, hi = np.percentile(M['h'], [1, 99]); M['h'] = np.clip((M['h'] - lo) / max(1e-4, hi - lo), 0, 1)
    c = M['c']; L = lum(c)[..., None]; mean = L.mean()
    rel = np.maximum(0, 1 + (L / mean - 1) * o.get('con', 1))
    hue = c / np.maximum(L, 1e-4); hue = hue / np.maximum(c.reshape(-1, 3).mean(0) / mean, 1e-3)
    hue = 1 + (np.clip(hue, 0.3, 3) - 1) * o.get('sat', 0.5)
    M['c'] = np.clip(hexc(o['tint']) * rel * hue, 0, 1)
    rm, rs = o.get('rough', (float(M['r'].mean()), 1)); M['r'] = np.clip(rm + (M['r'] - M['r'].mean()) * rs, 0.05, 1)
    if 'metal' in o: M['m'] = np.full_like(M['r'], o['metal']) * (0.75 + 0.25 * M['ao']) if o['metal'] else np.zeros_like(M['r'])
    else: M['m'] = np.zeros_like(M['r'])
    for p in o.get('post', []): M = p(M)
    def save(a, suffix, q, size=N):
        im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
        if size != N: im = im.resize((size, size), Image.LANCZOS)
        im.save(f'{OUT}/{i}_{suffix}.webp', quality=q, method=6)
    save(srgb(M['c']), 'c', o.get('q', 78))
    n = M['n'] / np.maximum(np.linalg.norm(M['n'], axis=2, keepdims=True), 1e-4)
    lo, hi = np.percentile(M['h'], [0.5, 99.5]); H = np.clip((M['h'] - lo) / max(1e-4, hi - lo), 0, 1) if o.get('depth') else n[..., 2] * .5 + .5
    save(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, H]), 'n', o.get('nq', 82))
    save(np.dstack([M['ao'], M['r'], M['m']]), 'o', 75, min(N, 512))
    avg = [round(float(v), 4) for v in M['c'].reshape(-1, 3).mean(0)]
    return i, dict(src=name, tile=o['tile'], depth=o.get('depth', 0), kind=o['kind'], avg=avg, rough=round(float(M['r'].mean()), 3), metal=round(float(M['m'].mean()), 3), size=N)


def used():
    ids = set()
    for p in glob.glob(os.path.join(GAME, 'assets/training/*.glb')):
        with open(p, 'rb') as f:
            f.seek(12); n = struct.unpack('<I', f.read(4))[0]; f.seek(20); J = json.loads(f.read(n))
        ids |= {m['name'][3:].split('__')[0].split('.')[0] for m in J.get('materials', []) if m.get('name', '').startswith('sc_')}
    for p in glob.glob(os.path.join(GAME, 'acts/training/view/*.js')):
        for m in re.finditer(r"S\.scans\(\[([^\]]*)\]", open(p).read()): ids |= set(re.findall(r"'(\w+)'", m.group(1)))
    return ids


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    man = os.path.join(GAME, 'acts/training/view/scanlist.js')
    old = {}
    if os.path.exists(man):
        t = open(man).read(); old = json.loads(t[t.index('{'):t.rindex('}') + 1])
    args = [a for a in sys.argv[1:] if a != '--sync']; want = used()
    if want - set(S): sys.exit(f'unknown surfaces: {sorted(want - set(S))}')
    keep = want | set(args)
    todo = args or [i for i in S if i in want and not ('--sync' in sys.argv and i in old)]
    with ThreadPoolExecutor(4) as ex: done = list(ex.map(build, todo))
    for i, e in done: old[i] = e
    old = {k: old[k] for k in S if k in old and (k in keep or args)}
    for f in os.listdir(OUT):
        if f.rsplit('_', 1)[0] not in old: os.remove(os.path.join(OUT, f))
    with open(man, 'w') as f:
        f.write('// Generated by tests/the-matrix/training/scans.py. Scanned CC0 surfaces from Poly Haven.\nexport const SCANS = {\n')
        f.write(',\n'.join(f'  "{k}": {json.dumps(v)}' for k, v in old.items()) + '\n};\n')
    # Credits live between markers in assets/training/CREDITS.md.
    cred = os.path.join(GAME, 'assets/training/CREDITS.md'); text = open(cred).read()
    a, b = '<!-- scans -->', '<!-- /scans -->'
    rows = ''.join(f"- `{k}`: [{api('info', v['src'])['name']}](https://polyhaven.com/a/{v['src']}) by {', '.join(api('info', v['src'])['authors'])}, Poly Haven, CC0\n" for k, v in old.items())
    block = f"{a}\n## Scanned surfaces\n\n`tex/` holds surfaces derived from these CC0 scans by `tests/the-matrix/training/scans.py`.\n\n{rows}{b}"
    text = text[:text.index(a)] + block + text[text.index(b) + len(b):] if a in text else text.rstrip() + '\n\n' + block + '\n'
    open(cred, 'w').write(text)
    tot = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f'{len(old)} surfaces, {tot / 1e6:.2f} MB')
