"""Where the act 5 asset build keeps its sources (CC0, Poly Haven; cached under SRC, default /tmp/src) and its output."""
import json, os, sys
import numpy as np
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
SRC = os.environ.get('SRC', '/tmp/src')
ASSETS = os.path.join(ROOT, 'games/dark-city/assets')
OUT = os.environ.get('OUT', os.path.join(ASSETS, 'act5'))
JS = os.path.join(ROOT, 'games/dark-city/js/acts/act5/lib')
UA = {'User-Agent': 'dark-city-asset-build/1.0'}

FONTS = {
    'slab': 'ofl/alfaslabone/AlfaSlabOne-Regular.ttf', 'fat': 'ofl/abrilfatface/AbrilFatface-Regular.ttf',
    'cond': 'ofl/bebasneue/BebasNeue-Regular.ttf', 'oswald': 'ofl/oswald/Oswald%5Bwght%5D.ttf',
    'serif': 'ofl/oldstandardtt/OldStandard-Bold.ttf', 'serif2': 'ofl/oldstandardtt/OldStandard-Regular.ttf',
    'italic': 'ofl/oldstandardtt/OldStandard-Italic.ttf', 'type': 'apache/specialelite/SpecialElite-Regular.ttf',
    'script': 'apache/yellowtail/Yellowtail-Regular.ttf', 'stencil': 'ofl/stardosstencil/StardosStencil-Bold.ttf',
    'hand': 'ofl/caveat/Caveat%5Bwght%5D.ttf',
}


def get(url, path=None):
    if path and os.path.exists(path): return open(path, 'rb').read()
    for i in range(4):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read(); break
        except Exception:
            if i == 3: raise
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(d)
    return d


def scan_dir(a, res='1k'):
    """Fetches the maps of a Poly Haven texture and returns their folder."""
    d = f'{SRC}/ph/{a}' + ('' if res == '1k' else '@' + res)
    if os.path.exists(d + '/ok'): return d
    f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
    pick = lambda k: f[k][res].get('jpg', f[k][res].get('png'))['url']
    for k, n in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm'), ('Displacement', 'disp')):
        if k in f: get(pick(k), f'{d}/{n}.jpg')
    open(d + '/ok', 'w').close()
    return d


def model_dir(a, res='1k'):
    """Fetches a Poly Haven model as glTF and returns the path of the file."""
    d = f'{SRC}/phm/{a}'; main = f'{d}/{a}.gltf'
    if os.path.exists(d + '/ok'): return main
    g = json.loads(get(f'https://api.polyhaven.com/files/{a}'))['gltf'][res]['gltf']
    get(g['url'], main)
    for rel, inc in g['include'].items(): get(inc['url'], f'{d}/{rel}')
    open(d + '/ok', 'w').close()
    return main



sys.path.insert(0, os.path.join(HERE, '../tools'))
sys.dont_write_bytecode = True
from pack import Pack  # noqa: E402
WORK = f'{SRC}/act5'
os.makedirs(WORK, exist_ok=True)


def _delta(a):
    a = a.astype(np.int64); return (np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64)) & 0xffff).T


class Meshes:
    """A bundle of meshes read by js/acts/act5/lib/kit.js."""
    def __init__(s, **meta): s.pk = Pack(**meta); s.list = {}; s.tris = 0

    def add(s, name, p, n, t, uv=None, c=None, ao=None, **meta):
        p = np.asarray(p, np.float64); n = np.asarray(n, np.float64); t = np.asarray(t, np.int64).reshape(-1, 3)
        # order vertices as first met, which packs better
        _, first = np.unique(t.ravel(), return_index=True); order = t.ravel()[np.sort(first)]
        remap = np.full(len(p), -1); remap[order] = np.arange(len(order)); t = remap[t]
        p, n = p[order], n[order]
        lo = p.min(0); sc = np.maximum(p.max(0) - lo, 1e-6) / 65535
        k = f'{len(s.list)}.'
        rec = dict(k=k, lo=[float(f'{x:.7g}') for x in lo], sc=[float(f'{x:.7g}') for x in sc], **meta)
        s.pk.add(k + 'p', _delta(np.round((p - lo) / sc)), 'u2')
        n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        s.pk.add(k + 'n', np.round(n * 127).T, 'i1')
        if uv is not None:
            uv = np.asarray(uv, np.float64)[order]; u0 = uv.min(0); us = np.maximum(uv.max(0) - u0, 1e-6) / 65535
            rec['u0'] = [float(f'{x:.7g}') for x in u0]; rec['us'] = [float(f'{x:.7g}') for x in us]
            s.pk.add(k + 'u', _delta(np.round((uv - u0) / us)), 'u2')
        if c is not None: s.pk.add(k + 'c', np.round(np.clip(np.asarray(c)[order], 0, 1) * 255).T, 'u1')
        if ao is not None: s.pk.add(k + 'a', np.round(np.clip(np.asarray(ao)[order], 0, 1) * 255), 'u1')
        idx = t.ravel()
        if len(p) < 65536: s.pk.add(k + 'i', np.diff(idx, prepend=0) & 0xffff, 'u2')
        else: s.pk.add(k + 'i', idx, 'u4')
        s.list[name] = rec; s.tris += len(t)

    def save(s, name):
        s.pk.meta['meshes'] = s.list; s.pk.save(f'{OUT}/{name}.bin'); print(f'  {len(s.list)} meshes, {s.tris} triangles')


def put_meta(new, drop=()):
    """Records mean linear colour and roughness of surfaces for js/acts/act5/lib/scans.js."""
    p = os.path.join(JS, 'scanmeta.js')
    meta = json.loads(open(p).read().split('=', 1)[1].rstrip().rstrip(';')) if os.path.exists(p) else {}
    meta.update(new)
    for k in drop: meta.pop(k, None)
    open(p, 'w').write('// Generated by the scripts in tests/dark-city/act5/: mean linear colour and roughness of each surface.\nexport const SCANMETA = ' + json.dumps(meta, sort_keys=True) + ';\n')
