"""Resolves material descriptions into what the tracer and the runtime need."""
import os, re
import numpy as np
from .util import color, load_img, srgb2lin, log, jsonable, digest, LUM

FAMILIES = {'standard', 'surface', 'terrain', 'foliage', 'glass', 'water', 'skin', 'eye', 'hair', 'cloth', 'creature', 'particle',
            'unlit', 'hologram', 'shield', 'emissive', 'prop', 'rock'}
MAPS = ('map', 'normalMap', 'ormMap', 'emissiveMap', 'roughnessMap', 'aoMap', 'metalnessMap', 'alphaMap', 'heightMap')
BAKE_ONLY = {'avg', 'cast', 'emit', 'emitScale', 'surface', 'params', 'family', 'credit', 'name', 'texSize', 'aoInOrm', 'ship', 'bakeTwoSided', 'group', 'transmission'}

# Stand-ins for surface ids nobody can resolve: (pattern, albedo, roughness, metalness)
GUESS = [('brick', (0.32, 0.14, 0.09), 0.85, 0), ('marble', (0.72, 0.70, 0.66), 0.25, 0), ('plaster|stucco|drywall|paint', (0.62, 0.59, 0.54), 0.85, 0),
         ('concrete|cement', (0.36, 0.35, 0.33), 0.85, 0), ('asphalt|tarmac', (0.08, 0.08, 0.08), 0.8, 0), ('walnut|dark.*wood|wood.*dark|mahogany', (0.12, 0.07, 0.04), 0.5, 0),
         ('wood|oak|plank|parquet|timber|floorboard', (0.30, 0.19, 0.10), 0.55, 0), ('bark', (0.14, 0.10, 0.07), 0.9, 0),
         ('gold|brass', (0.85, 0.65, 0.30), 0.3, 1), ('copper|bronze', (0.75, 0.45, 0.30), 0.35, 1), ('rust', (0.25, 0.11, 0.05), 0.8, 0.3),
         ('metal|steel|iron|chrome|alu|hull', (0.55, 0.56, 0.57), 0.4, 1), ('grass|lawn|moss', (0.10, 0.16, 0.05), 0.9, 0),
         ('leaf|leaves|foliage|hedge', (0.08, 0.14, 0.04), 0.6, 0), ('snow', (0.80, 0.82, 0.85), 0.7, 0), ('ice', (0.55, 0.65, 0.72), 0.2, 0),
         ('sand', (0.50, 0.40, 0.28), 0.9, 0), ('soil|dirt|mud|earth|ground', (0.18, 0.13, 0.09), 0.95, 0), ('mars|regolith', (0.35, 0.18, 0.10), 0.95, 0),
         ('stone|rock|cobble|slate|granite|masonry|cliff', (0.30, 0.29, 0.27), 0.85, 0), ('tile|ceramic', (0.60, 0.60, 0.58), 0.3, 0),
         ('carpet|rug|fabric|cloth|linen|wool', (0.30, 0.25, 0.22), 0.95, 0), ('leather', (0.18, 0.09, 0.05), 0.5, 0), ('rubber|plastic', (0.06, 0.06, 0.06), 0.6, 0)]

_surface = None
_warned = set()


_cache = {}

# Surface ids the runtime draws as glass or glow, which have no textures to resolve: (avg, roughness, glow)
SPECIAL = {'glass_clear': ((0.9, 0.95, 0.95), 0.04, 0), 'glass_dirty': ((0.8, 0.82, 0.8), 0.1, 0), 'glass_frosted': ((0.85, 0.9, 0.9), 0.5, 0),
           'glass_tinted': ((0.25, 0.3, 0.32), 0.05, 0), 'window_home': ((0.2, 0.18, 0.15), 0.05, 0.4), 'window_office': ((0.15, 0.18, 0.2), 0.05, 0.3),
           'window_shop': ((0.25, 0.22, 0.18), 0.05, 0.8), 'window_dark': ((0.05, 0.06, 0.07), 0.05, 0), 'emit_panel': ((1, 0.95, 0.88), 0.4, 4),
           'emit_strip': ((0.9, 0.95, 1), 0.4, 6), 'emit_screen': ((0.5, 0.7, 1), 0.15, 2), 'emit_neon': ((1, 0.3, 0.5), 0.3, 8)}


def relief_tool():
    """py/surface's relief analyser, when that module is installed."""
    try:
        from surface import relief
        return relief
    except Exception:  # noqa: BLE001
        return None


def surface_info(i, params=None):
    """Ask py/surface for a surface's files and averages. None when unavailable."""
    global _surface
    if _surface is None:
        try:
            import surface
            _surface = surface
        except Exception:  # noqa: BLE001
            _surface = False
    if not _surface:
        return None
    if i in SPECIAL:
        a, r, e = SPECIAL[i]
        p = params or {}
        a = [float(x) for x in color(p.get('color', p.get('emissive') if not isinstance(p.get('emissive'), (int, float)) and p.get('emissive') is not None else p.get('tint', p.get('recolor', a))))]
        e = float(p.get('intensity', e)) * float(p.get('emissiveIntensity', 1)) if e else 0
        return dict(special=True, avg=a, rough=r, metal=0.0, sizeM=1.0, glow=[x * e for x in a] if e else None)
    key = digest([i, params or {}])
    if key not in _cache:
        try:
            p = dict(params or {})
            if isinstance(p.get('scale'), (list, tuple)):
                p['scale'] = p['scale'][0]
            s = dict(_surface.resolve(i, 256, p or None))
            from PIL import Image
            cut = s.get('cut')
            if cut is None and s.get('albedo'):
                with Image.open(s['albedo']) as im:
                    cut = im.mode == 'RGBA'
            _cache[key] = dict(map=s.get('albedo'), normalMap=s.get('normal'), ormMap=s.get('orm'), emissiveMap=s.get('emissive'),
                               sizeM=s.get('sizeM'), avg=s.get('avg'), rough=s.get('rough'), metal=s.get('metal'), depth=s.get('depthM', 0.0),
                               cut=cut, emit=s.get('emit'), tinted=True)
        except Exception as e:  # noqa: BLE001
            log(f'surface {i}: {e}')
            _cache[key] = None
    return _cache[key]


def guess(i):
    for pat, c, r, m in GUESS:
        if re.search(pat, i):
            return np.array(c, np.float32), r, m
    return np.array([0.4, 0.4, 0.4], np.float32), 0.7, 0.0


class Material:
    """A resolved material. `src` is the authored dict; `out` is what ships."""

    def __init__(self, spec, resolve=lambda p: p, arrays=None, name=''):
        d = {'surface': spec} if isinstance(spec, str) else dict(spec or {})
        if d.get('polyhaven'):
            from .sources import ph_texture
            d = {**ph_texture(d.pop('polyhaven'), d.pop('res', '1k')), **d}
        if not d.get('surface') and any(k in d for k in ('recolor', 'saturation', 'contrast', 'rough', 'even')) and not isinstance(d.get('map'), (dict, np.ndarray)):
            from .sources import adjust
            if d.get('map'):
                d['map'] = resolve(d['map'])
            if d.get('ormMap'):
                d['ormMap'] = resolve(d['ormMap'])
            d = adjust(d)
        self.name, self.src = name, d
        self.surface = d.get('surface')
        self.params = dict(d.get('params') or {})
        self.family = d.get('family') or ('surface' if self.surface else 'standard')
        self.maps, self.inline = {}, {}
        for k in MAPS:
            v = d.get(k)
            if isinstance(v, dict) and 'array' in v:
                self.inline[k] = (arrays[v['array']].reshape(v['height'], v['width'], -1).astype(np.float32) / 255)
            elif isinstance(v, np.ndarray):
                self.inline[k] = v.astype(np.float32)
            elif isinstance(v, str) and v:
                p = resolve(v)
                if p and os.path.exists(p):
                    self.maps[k] = p
                elif (name, v) not in _warned:
                    _warned.add((name, v))
                    log(f'material {name}: missing texture {v}')
        kind = d.get('kind')
        self.color = color(d.get('color'))
        rough, metal = d.get('roughness', d.get('rough')), d.get('metalness', d.get('metal'))
        avg = d.get('avg')
        self.size = d.get('sizeM')
        self.bake_map = self.maps.get('map')
        self.depth, glow = 0.0, None
        if self.surface:
            info = surface_info(self.surface, self.params)
            tint = color(self.params.get('tint', d.get('tint')))
            if info:
                self.size = self.size or self.params.get('sizeM') or info.get('sizeM')
                self.depth = float(self.params.get('depth', info.get('depth') or 0)) * float(self.params.get('relief', 1))
                glow = info.get('glow')
                if glow is None and info.get('emit') and info.get('emissiveMap'):
                    glow = [3.0 * float(self.params.get('emissiveIntensity', 1))] * 3
                if avg is None and info.get('avg') is not None:
                    avg = np.asarray(info['avg'], np.float32)[:3]
                if not self.bake_map and info.get('map'):
                    self.bake_map = info['map']
                rough = self.params.get('rough', info.get('rough')) if rough is None else rough
                metal = self.params.get('metal', info.get('metal')) if metal is None else metal
                if kind is None and info.get('cut'):
                    kind = 'cutout'
                if info.get('emissiveMap') and 'emissive' not in self.params and 'emissive' not in d:
                    self.maps['emissiveMap'] = info['emissiveMap']
            else:
                g, gr, gm = guess(self.surface)
                if self.surface not in _warned:
                    _warned.add(self.surface)
                    log(f'surface {self.surface}: not found in py/surface, guessing its albedo')
                if self.params.get('recolor') is not None:
                    g = color(self.params['recolor'])
                avg = g * tint if avg is None else avg
                rough = self.params.get('rough', gr) if rough is None else rough
                metal = self.params.get('metal', gm) if metal is None else metal
            if kind is None and self.surface.startswith('glass'):
                kind = 'glass'
            if kind is None and self.surface.startswith('emit_'):
                kind = 'emissive'
        if kind is None:
            kind = {'glass': 'glass', 'foliage': 'foliage', 'water': 'water', 'unlit': 'unlit', 'emissive': 'emissive',
                    'hologram': 'decal', 'shield': 'decal', 'particle': 'decal'}.get(self.family)
        if kind is None:
            kind = 'cutout' if d.get('alphaTest') else 'glass' if d.get('opacity', 1) < 0.5 else 'opaque'
        self.kind = {'cloth': 'opaque', 'mask': 'cutout', 'transparent': 'glass', 'flame': 'emissive'}.get(kind, kind)
        tex = self.texture('map', 64)
        orm = self.texture('ormMap', 32)
        if orm is not None:
            rough = (1.0 if rough is None else rough) * float(orm[..., 1].mean())
            metal = (1.0 if metal is None else metal) * float(orm[..., 2].mean())
        self.rough = 0.7 if rough is None else float(rough)
        self.metal = 0.0 if metal is None else float(metal)
        mean = np.ones(3, np.float32)
        if tex is not None:
            w = tex[..., 3:4] if self.kind in ('cutout', 'foliage') else np.ones_like(tex[..., 3:4])
            mean = (tex[..., :3] * w).sum((0, 1)) / max(float(w.sum()), 1e-6)
        self.avg = np.asarray(color(avg) if isinstance(avg, str) else avg, np.float32)[:3] if avg is not None else self.color * mean
        # what multiplies the texture inside the tracer
        self.albedo = self.avg / np.maximum(mean, 1e-3) if (avg is not None and tex is not None) else (self.avg if tex is None else self.color)
        self.albedo = np.minimum(self.albedo, 4.0)
        em = d.get('emissive', self.params.get('emissive'))
        if glow is not None and (self.surface in SPECIAL or em is None):
            em = glow
        elif self.surface and isinstance(em, (int, float)):
            em = float(em) * float(self.params.get('emissiveIntensity', 1))
        if isinstance(em, (int, float)) and em <= 64:   # a strength rather than a colour
            em = [float(x) for x in (np.ones(3) if ('emissiveMap' in self.maps or self.bake_map) else self.avg) * float(em)] if em else None
            scalar_em = em is not None
        else:
            scalar_em = False
        has_em_map = 'emissiveMap' in self.maps or 'emissiveMap' in self.inline
        if em is None and (has_em_map or self.kind in ('emissive', 'unlit', 'backdrop')):
            em = (1, 1, 1) if has_em_map or tex is not None else self.color
        self.emissive = color(em, (0, 0, 0)) * float(d.get('emissiveIntensity', 1.0))
        self.em_from_map = has_em_map or ((scalar_em or self.kind in ('emissive', 'unlit', 'backdrop')) and tex is not None)
        self.emit = d.get('emit', self.kind not in ('unlit', 'decal'))
        self.emit_scale = float(d.get('emitScale', 1.0))
        self.cutoff = float(d.get('alphaTest') or 0.5)
        self.opacity = float(d.get('opacity', 1.0))
        self.two = bool(d.get('doubleSide', self.kind in ('cutout', 'foliage') or self.params.get('side') == 'double'))
        self.bake_two = bool(d.get('bakeTwoSided', self.two))
        self.trans = float(d.get('transmission', d.get('translucency', 0.35 if self.kind == 'foliage' else 0.0)) or 0) if self.kind != 'glass' else 0.0
        self.cast = d.get('cast', self.kind not in ('glass', 'decal'))
        self.key = digest([self.surface, self.family, {k: v for k, v in d.items() if not isinstance(v, np.ndarray)}, name if self.inline else ''])

    def texture(self, k, size=128):
        """Linear RGBA for colour maps."""
        if k in self.inline:
            t = self.inline[k]
            if t.shape[2] == 3:
                t = np.dstack([t, np.ones(t.shape[:2], np.float32)])
        else:
            p = self.bake_map if k == 'map' else self.maps.get(k)
            if not p:
                return None
            t = load_img(p, size)
        if k in ('map', 'emissiveMap'):
            t = np.dstack([srgb2lin(t[..., :3]), t[..., 3]])
        return t

    @property
    def glows(self):
        return bool(self.emissive.max() > 0)

    def out(self):
        """Runtime description, without texture paths."""
        d = self.src
        o = {'family': self.family, 'kind': self.kind, 'avg': [round(float(x), 4) for x in self.avg]}
        if self.surface:
            o['surface'] = self.surface
            o['params'] = self.params
            o['roughness'], o['metalness'] = round(self.rough, 3), round(self.metal, 3)
            return jsonable(o)
        p = {k: v for k, v in {**d, **self.params}.items() if k not in BAKE_ONLY and k not in MAPS and k not in ('kind', 'sizeM')}
        if d.get('group'):
            o['group'] = d['group']
        if 'color' in d or not self.maps:
            p['color'] = [round(float(x), 4) for x in self.color]
        if self.glows:
            p['emissive'] = [round(float(x), 4) for x in self.emissive]
            p.pop('emissiveIntensity', None)
        if 'ormMap' in self.maps:
            p.setdefault('roughness', 1.0)
            p.setdefault('metalness', 1.0)
            if d.get('aoInOrm') is False:
                o['noAO'] = True
        if self.kind in ('cutout', 'foliage'):
            p['alphaTest'] = self.cutoff
        if self.two:
            p['doubleSide'] = True
        if self.trans and self.kind != 'foliage':
            p['translucency'] = self.trans
        if d.get('kind') == 'cloth':
            o['cloth'] = True
        o['params'] = p
        return jsonable(o)
