"""Downloads the CC0 scans listed in scanlist.py and packs them for the game.
  tex/<name>.webp colour, tex/<name>_n.webp R,G normal and B height, tex/<name>_r.webp R occlusion, G roughness, B metal.
Writes scanmeta.json and acts/ball/view/scandefs.js. Downloads are cached in $S2_SRC (default /tmp/src).
Usage: python3 scanpack.py [name... | fetch]"""
import json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scanlist import SURF, ATLASES, ATLAS_P, subcells

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '../../../games/shrek-2'))
OUT = os.path.join(GAME, 'assets/ball/tex')
SRC = os.environ.get('S2_SRC', '/tmp/src')


def get(url, path):
    if os.path.exists(path) and os.path.getsize(path): return path
    for i in range(5):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 s2-build'}), timeout=120).read(); break
        except Exception:
            if i == 4: raise
            time.sleep(2 + 2 * i)
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(d); return path


def maps(src):
    d = f'{SRC}/ph/{src}'
    f = json.load(open(get(f'https://api.polyhaven.com/files/{src}', f'{d}/files.json')))
    diff = next((k for k in ('Diffuse', 'diff', 'col_1', 'col1', 'Color') if k in f), None) or next(k for k in f if 'diff' in k.lower() or 'col' in k.lower())
    return {k: get(f[n]['1k']['jpg']['url'], f'{d}/{k}.jpg') for k, n in (('diff', diff), ('nor', 'nor_gl'), ('rough', 'Rough'), ('ao', 'AO'), ('disp', 'Displacement')) if n in f}


def model(src):
    d = f'{SRC}/phm/{src}'
    g = json.load(open(get(f'https://api.polyhaven.com/files/{src}', f'{d}/files.json')))['gltf']['1k']['gltf']
    for rel, inc in g.get('include', {}).items(): get(inc['url'], f'{d}/{rel}')
    return get(g['url'], f'{d}/{src}.gltf')


def load(p, n=1024, mode='RGB'):
    im = Image.open(p).convert(mode); n = (n, n) if isinstance(n, int) else n
    if im.size != n: im = im.resize(n, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def save(a, name, q=75, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    if size and im.size[0] != size: im = im.resize((size, size), Image.LANCZOS)
    os.makedirs(OUT, exist_ok=True); p = f'{OUT}/{name}.webp'; im.save(p, quality=q, method=6, exact=True); return os.path.getsize(p)


def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def lum(c): return c[..., 0] * .3 + c[..., 1] * .59 + c[..., 2] * .11
def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')
def norm01(h, lo=1, hi=99):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / (b - a + 1e-6), 0, 1)


def grade(c, o, w=None):
    if o.get('flat'):
        l = lum(c); c = c * ((l.mean() / (blur(l, c.shape[0] / 8) + 1e-3)) ** o['flat'])[..., None]
    l = lum(c)[..., None]; c = l + (c - l) * o.get('sat', 1)
    mu = (c[w] if w is not None and w.any() else c.reshape(-1, 3)).mean(0); c = mu + (c - mu) * o.get('con', 1)
    if o.get('mean'): c = c * (hexc(o['mean']) / np.maximum(mu, 1e-3))
    return np.clip(c * o.get('gain', 1), 0, 1)


def surface(name):
    o = SURF[name]; m = maps(o['src']); N = o.get('size', 1024)
    L = lambda k, mode='RGB': load(m[k], N, mode)
    c, n, r = L('diff'), L('nor'), L('rough', 'L')
    h = norm01(L('disp', 'L') if 'disp' in m else blur(lum(c), 1.5), 1, 98)
    ao = L('ao', 'L') if 'ao' in m else np.clip(.95 + (h - blur(h, 10)) * 2.5, .5, 1)
    if o.get('rot'):
        c, n, r, h, ao = [np.rot90(a).copy() for a in (c, n, r, h, ao)]
        n = np.stack([1 - n[..., 1], n[..., 0], n[..., 2]], -1)
    k = o.get('ao', .4); c = c * ((1 - k) + k * ao[..., None])
    if o.get('joint'): c = c * (1 - o['joint'] * np.clip(1 - h * 2.5, 0, 1))[..., None]
    c = grade(c, o)
    if 'rough' in o: lo, hi = o['rough']; r = lo + (hi - lo) * norm01(r, 2, 98)
    t = save(c, name, 72) + save(np.concatenate([n[..., :2], (.02 + .98 * h)[..., None]], -1), name + '_n', 72, min(N, 768)) + save(np.stack([ao, r, r], -1), name + '_r', 70, 256)
    print(name, t // 1024, 'KB', flush=True)
    return [round(float(v), 3) for v in (c.reshape(-1, 3) ** 2.2).mean(0)]


def fill(c):
    """Spreads colour into the black gutters between UV islands."""
    have = c.max(-1) > .03
    if have.mean() > .97 or have.mean() < .05: return c
    i = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True); return c[i[0], i[1]]


def atlas(name, SIZE=2048):
    C = np.full((SIZE, SIZE, 3), .4, np.float32); Nm = np.zeros_like(C); Nm[...] = (.5, .5, 1); Rm = np.zeros_like(C); Rm[...] = (1, .8, 0)
    E = ATLASES[name]; u = SIZE // 8
    with ThreadPoolExecutor(8) as ex: list(ex.map(model, E))
    for src, o in E.items():
        p = model(src); d = os.path.dirname(p); g = json.load(open(p))
        img = lambda t: os.path.join(d, g['images'][g['textures'][t['index']]['source']]['uri']) if t else None
        ms = [m for m in g['materials'] if not o.get('mats') or m.get('name') in o['mats']]
        for m, (x, y, w, h) in zip(ms, subcells(o['cell'], len(ms))):
            oo = {**o, **o.get('per', {}).get(m.get('name'), {})}; pb = m.get('pbrMetallicRoughness', {})
            X, Y, W, H = int(x * u), int(y * u), int(w * u), int(h * u); ld = lambda p, mode='RGB': load(p, (W, H), mode)
            mf, rf = pb.get('metallicFactor', 1.), pb.get('roughnessFactor', 1.)
            dp, np_, ap, op = img(pb.get('baseColorTexture')), img(m.get('normalTexture')), img(pb.get('metallicRoughnessTexture')), img(m.get('occlusionTexture'))
            c = ld(dp) if dp else np.broadcast_to(np.array(pb.get('baseColorFactor', [1, 1, 1])[:3], np.float32) ** (1 / 2.2), (H, W, 3)).copy()
            c = fill(grade(c, oo, c.max(-1) > .04))
            ao = np.ones((H, W), np.float32); ro = np.full((H, W), .8 * rf, np.float32); me = np.zeros((H, W), np.float32)
            if ap:
                a = ld(ap); ro = a[..., 1] * rf; me = a[..., 2] * mf
                if '_arm' in ap: ao = a[..., 0]
            elif mf > .5 and not dp: me[:] = mf
            if op and op != ap: ao = ld(op, 'L')
            if 'rough' in oo: lo, hi = oo['rough']; ro = lo + (hi - lo) * ro
            C[Y:Y + H, X:X + W] = c * (.7 + .3 * ao[..., None])
            if np_: Nm[Y:Y + H, X:X + W] = ld(np_)
            Rm[Y:Y + H, X:X + W] = np.stack([ao, ro, me * oo.get('metal', 1.)], -1)
    t = save(C, name, 78) + save(Nm, name + '_n', 75, 1024) + save(Rm, name + '_r', 70, 768)
    print(name, t // 1024, 'KB', flush=True)


if __name__ == '__main__' and sys.argv[1:] == ['fetch']:
    with ThreadPoolExecutor(8) as ex: list(ex.map(model, [k for E in ATLASES.values() for k in E]))
    sys.exit()
if __name__ == '__main__':
    mp = os.path.join(HERE, 'scanmeta.json'); meta = json.load(open(mp)) if os.path.exists(mp) else {}
    todo = sys.argv[1:] or [*SURF, *ATLASES]
    with ThreadPoolExecutor(8) as ex: list(ex.map(maps, [SURF[k]['src'] for k in todo if k in SURF]))
    for k in todo:
        if k in SURF: meta[k] = surface(k)
        elif k in ATLASES: atlas(k)
    json.dump(meta, open(mp, 'w'), indent=0)
    defs = {**{k: {**o['p'], 'tile': o['tile'], 'mean': meta.get(k, [.45] * 3)} for k, o in SURF.items()}, **{k: {**ATLAS_P[k], 'atlas': 1} for k in ATLASES}}
    open(os.path.join(GAME, 'acts/ball/view/scandefs.js'), 'w').write('// Generated by tests/shrek-2/ball/scanpack.py\nexport const SCANS = {\n' + ''.join(f'  {k}: {json.dumps(v)},\n' for k, v in defs.items()) + '};\n')


def credits():
    p = os.path.join(GAME, 'assets/ball/CREDITS.md'); s = open(p).read().split('\n## Scanned sources')[0].rstrip() + '\n'
    link = lambda k: f'[{k}](https://polyhaven.com/a/{k})'
    rows = [f'| `tex/{k}*` | {link(o["src"])} |' for k, o in SURF.items()] + [f'| `tex/{a}*` and the models using it | {", ".join(map(link, E))} |' for a, E in ATLASES.items()]
    open(p, 'w').write(s + '\n## Scanned sources\n\nThese CC0 scans and models from Poly Haven were simplified, recoloured and repacked by `tests/shrek-2/ball/scanpack.py`.\n\n| Used in | Source |\n| --- | --- |\n' + '\n'.join(rows) +
        '\n\nAct 3 sets also place trees, rocks, clutter, distant buildings, banners and window interiors from the other acts; see `assets/potion/CREDITS.md` and `assets/arrival/CREDITS.md`.\n')


if __name__ == '__main__': credits()
