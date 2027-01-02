"""Access to the surface library for authoring and previews.

Ids the library has not built yet are made locally from its own recipes when those are scans, so that
previews show the intended material. Without py/surface a small built-in table stands in.
"""
import os, json, functools
import numpy as np
from .common import WORK, lin, srgb2lin, lin2srgb, load_img, save_img, r3

try:
    import surface as _S
except ImportError:
    _S = None

LOCAL = f'{WORK}/surfaces'
GUESS = dict(brick='#7a5044', stone='#8a857c', concrete='#8c8a85', plaster='#c8c2b6', marble='#c8c6c0', tile='#a8a49c', wood='#8a6644',
             fabric='#8a847c', leather='#5a3a26', metal='#a0a0a0', painted='#8a8c8c', panel='#8e9296')


def _kind(id):
    for k, w in (('wood', 'wood plank parquet'), ('metal', 'metal grate'), ('fabric', 'fabric carpet'), ('plaster', 'plaster'), ('brick', 'brick'),
                 ('concrete', 'concrete'), ('marble', 'marble'), ('tile', 'tile'), ('panel', 'scifi hull'), ('leather', 'leather')):
        if any(id.startswith(x) for x in w.split()): return k
    return 'stone'


def _local(id):
    """Build an unpublished scan-based surface into the work folder."""
    f = f'{LOCAL}/{id}/info.json'
    if os.path.exists(f): return json.load(open(f))
    try:
        from surface import process, recipes, gen
        e = recipes.R.get(id)
        if not e or (e['src'].startswith('gen:') and e['src'][4:] not in gen.G): return None
        M = process.build(id, 1024)
        if not e.get('cut'): M.pop('o', None)
        s = process.summary(id, M); process.write(id, M, f'{LOCAL}/{id}', 1024)
        json.dump(s, open(f, 'w')); return s
    except Exception as ex:
        print(f'[build] surface {id}: {ex}'); return None


# ------------------------------------------------------------------ custom tiled surfaces
CUSTOM = {}


def custom(id, make, size=1.0, kind='plaster', rough=0.8, metal=0.0):
    """Register a tiled surface of your own. make() -> dict(albedo=linear HxWx3, normal?, rough?, metal?, ao?)."""
    CUSTOM[id] = dict(make=make, size=size, kind=kind, rough=rough, metal=metal); info.cache_clear(); maps.cache_clear()


def scanned(id, src, size=2.0, kind='stone', sat=1.0, gain=1.0, rough=(0.3, 0.9), contrast=1.0):
    """A tiled surface straight from a CC0 scan ('ph:<id>' or 'acg:<id>'), graded to taste."""
    def make():
        from . import sources
        t = sources.tex(src, '1k'); S = 1024; W = np.float32([0.2126, 0.7152, 0.0722])
        c = srgb2lin(load_img(t['c'], 'RGB', S)); l = (c @ W)[..., None]; c = (l + (c - l) * sat); mu = c.mean((0, 1)); c = np.clip((mu + (c - mu) * contrast) * gain, 0.01, 0.9)
        n = load_img(t['n'], 'RGB', S) * 2 - 1
        if 'arm' in t: a = load_img(t['arm'], 'RGB', S); ao, r = a[..., 0], a[..., 1]
        else: r = load_img(t['r'], 'L', S) if 'r' in t else np.full((S, S), 0.5, np.float32); ao = load_img(t['ao'], 'L', S) if 'ao' in t else np.ones((S, S), np.float32)
        return dict(albedo=c.astype(np.float32), normal=n, rough=rough[0] + (rough[1] - rough[0]) * r, ao=ao)
    custom(id, make, size, kind)


def _custom(id):
    if id not in CUSTOM and id.startswith('build_'):
        from . import art  # noqa: registers the built-in ones
    return CUSTOM.get(id)


@functools.lru_cache(16)
def _made(id):
    c = CUSTOM[id]; m = dict(c['make']()); sh = m['albedo'].shape[:2]
    for k, v in (('rough', c['rough']), ('metal', c['metal']), ('ao', 1.0)):
        m[k] = np.broadcast_to(np.float32(m.get(k, v)), sh).astype(np.float32)
    if 'normal' not in m: m['normal'] = np.dstack([np.zeros(sh + (2,)), np.ones(sh)]).astype(np.float32)
    return m


@functools.lru_cache(None)
def info(id):
    c = _custom(id)
    if c:
        m = _made(id)
        return dict(id=id, sizeM=c['size'], avg=r3(m['albedo'].reshape(-1, 3).mean(0)), rough=float(m['rough'].mean()), metal=float(m['metal'].mean()), finish=c['kind'], kind=c['kind'], depthM=0, custom=True)
    if _S is None:
        k = _kind(id); return dict(id=id, sizeM=2.0, avg=r3(lin(GUESS[k])), rough=0.4 if k == 'metal' else 0.7, metal=1.0 if k == 'metal' else 0.0, finish=k, depthM=0)
    e = dict(_S.info(id))
    if not e.get('ready') and _S.has(id):
        l = _local(id)
        if l: e = dict(l, local=True)
        else: e = dict(_S.info(_S.standin(id)))
    e['finish'] = e.get('kind', 'stone'); return e


@functools.lru_cache(64)
def maps(id, res=1024):
    """-> dict(albedo linear, normal, rough, metal, ao, [alpha])."""
    e = info(id)
    if e.get('custom'):
        import cv2
        m = _made(id); return m if m['albedo'].shape[0] == res else {k: cv2.resize(v, (res, res), interpolation=cv2.INTER_AREA) for k, v in m.items()}
    if _S is None:
        from . import texlib
        L = texlib.layer({'wood': 'wood', 'metal': 'metal', 'fabric': 'fabric', 'plaster': 'plaster', 'concrete': 'concrete', 'marble': 'marble'}.get(e['finish'], 'stone'))
        d = L['d']; n = np.dstack([d[..., 2:] * 0.5, np.ones(d.shape[:2])]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        return dict(albedo=np.float32(e['avg']) * d[..., :1], normal=n, rough=np.clip(e['rough'] + d[..., 1], 0, 1), metal=np.full(d.shape[:2], e['metal'], np.float32), ao=np.ones(d.shape[:2], np.float32))
    if e.get('local'):
        from PIL import Image
        f = lambda k: f'{LOCAL}/{id}/{id}_{k}.webp'
        im = Image.open(f('a')); a = load_img(f('a'), 'RGBA' if im.mode == 'RGBA' else 'RGB', res); n = load_img(f('n'), 'RGB', res); h = load_img(f('h'), 'RGB', res)
        xy = n[..., :2] * 2 - 1; z = np.sqrt(np.maximum(1 - (xy ** 2).sum(-1), 0.02))
        o = dict(albedo=srgb2lin(a[..., :3]), normal=np.dstack([xy, z]), rough=n[..., 2], ao=h[..., 1], metal=h[..., 2] if e['aux'] == 'metal' else np.full_like(h[..., 0], e['metal']))
        if a.shape[2] == 4: o['alpha'] = a[..., 3]
        return o
    return _S.maps(e['id'], res)


def export(id, folder, res=1024):
    """Write standard glTF-packed copies for scenes shown without the surface module."""
    e = info(id); stem = f'surf/{id}'
    rec = dict(map=f'{stem}_a.webp', normalMap=f'{stem}_n.webp', ormMap=f'{stem}_o.webp', sizeM=e['sizeM'], avg=r3(e['avg']), rough=e['rough'], metal=e['metal'], kind=e.get('finish', 'stone'))
    if e.get('cut'): rec['cut'] = True
    if e.get('custom'): rec['custom'] = True
    if not os.path.exists(f'{folder}/{stem}_o.webp'):
        m = maps(id, res); a = lin2srgb(m['albedo'])
        if 'alpha' in m: a = np.dstack([a, m['alpha']])
        save_img(a, f'{folder}/{stem}_a.webp', 85); save_img(m['normal'] * 0.5 + 0.5, f'{folder}/{stem}_n.webp', 88)
        save_img(np.dstack([m['ao'], m['rough'], m['metal']]), f'{folder}/{stem}_o.webp', 85)
    return rec


def baked(id, over, folder, res=1024):
    """Write a custom surface with its overrides applied, as 'prop' params with UVs in tiles."""
    import hashlib
    e = info(id); m = maps(id, res); avg = np.maximum(np.float32(e['avg']), 0.02)
    k = np.float32(over.get('tint', (1, 1, 1)))
    if 'recolor' in over: k = k * np.float32(over['recolor']) / avg
    shift = over['rough'] - e['rough'] if 'rough' in over else 0.0
    stem = f'tex/{id}_' + hashlib.md5(json.dumps([r3(k), round(shift, 3)]).encode()).hexdigest()[:6]
    if not os.path.exists(f'{folder}/{stem}_o.webp'):
        save_img(lin2srgb(np.clip(m['albedo'] * k, 0, 1)), f'{folder}/{stem}_a.webp', 86)
        save_img(np.dstack([m['ao'], np.clip(m['rough'] + shift, 0.04, 1), m['metal']]), f'{folder}/{stem}_o.webp', 85)
    if not os.path.exists(f'{folder}/tex/{id}_n.webp'): save_img(m['normal'] * 0.5 + 0.5, f'{folder}/tex/{id}_n.webp', 88)
    p = dict(color=[1, 1, 1], roughness=1, metalness=1, map=f'../{stem}_a.webp', normalMap=f'../tex/{id}_n.webp', ormMap=f'../{stem}_o.webp', repeat=True, tileM=e['sizeM'],
             avg=r3(np.clip(avg * k, 0, 1), 3), custom=id, tiled=dict(kind=e['finish'], wear=over.get('wear', 0.2), dirt=over.get('dirt', 0.2), macro=over.get('macro', 0.5)))
    if 'normal' in over: p['normalScale'] = over['normal']
    if over.get('side') == 'double': p['doubleSide'] = True
    if 'specular' in over: p['tiled']['specular'] = over['specular']
    if e['finish'] == 'fabric':
        p['kind'] = 'cloth'; p['tiled'].update(wear=0, dirt=0)
        if 'velvet' in over: p['velvet'] = over['velvet']
    if over.get('scatter'): p['transmission'] = round(over['scatter'] * 0.6, 3)
    if over.get('sheer'): p.update(opacity=over['sheer'], cast=False, transmission=1, sheer=over['sheer'])
    return p


# finish -> nearest library surface, for finishes used directly on architecture
NEAREST = dict(wood='wood_oak', paint='metal_painted', metal='metal_steel', stone='stone_smooth', cloth='fabric_linen', leather='leather_brown',
               plastic='plastic', ceramic='ceramic', paper='paper', wax='plastic', flat='plastic')


def nearest(m):
    if m.kind == 'metal':
        c = np.array(m.color)
        if m.get('rust'): return 'metal_iron'
        if m.get('tarnish'): return 'metal_brass' if c[2] < c[0] * 0.5 else 'metal_copper'
        return 'metal_chrome' if m.rough < 0.15 else 'metal_brushed' if m.rough < 0.36 else 'metal_steel'
    if m.kind == 'paint' and m.get('grain'): return 'plaster_white'
    if m.kind == 'plastic' and m.rough > 0.65: return 'rubber'
    if m.get('tex') == 'marble': return 'marble_white'
    if m.get('tex') == 'velvet': return 'fabric_velvet'
    return NEAREST.get(m.kind, 'concrete_wall')
