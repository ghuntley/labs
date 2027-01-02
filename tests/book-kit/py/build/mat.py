"""Materials for authoring.

`surface(id, **over)` names a tiled surface from the surface library (UVs in metres).
Finishes such as `wood()`, `paint()`, `brass()` describe a look that `bake.finish` turns into
unique PBR textures. Used directly on architecture, a finish resolves to the nearest surface id.
Colours given as '#rrggbb' are sRGB; triples are linear.
"""
import json
from .common import lin, r3


class Mat:
    def __init__(self, kind='paint', color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, **k):
        self.kind = kind
        self.color = tuple(round(float(v), 4) for v in lin(color))
        self.rough, self.metal = float(rough), float(metal)
        self.k = dict(k)
        self.surface = k.get('surface')
        self.mode = k.get('mode', 'opaque')
        self.emit = float(k.get('emit', 0.0))
        self.uv = k.get('uv', 'tile')
        self.scale = float(k.get('scale', 1.0))
        self.rot = k.get('rot', 0)
        self.cast = k.get('cast', self.mode not in ('glass', 'unlit', 'decal'))
        self.key = json.dumps([kind, self.color, self.rough, self.metal, self.k], sort_keys=True, default=str)

    def get(self, n, d=None): return self.k.get(n, d)

    def but(self, **k):
        d = dict(self.k); kind = k.pop('kind', self.kind)
        c = k.pop('color', self.color); r = k.pop('rough', self.rough); m = k.pop('metal', self.metal)
        d.update(k); return Mat(kind, c, r, m, **d)

    def __call__(self, color=None, **k):
        if color is not None: k['color'] = color
        return self.but(**k)

    def shade(self, f): return self.but(color=tuple(min(1.0, v * f) for v in self.color))
    def __repr__(self): return f'Mat({self.key})'


def surface(id, tint=None, **over):
    """A tiled surface from the library. Overrides follow the surface contract."""
    from . import surfaces
    i = surfaces.info(id)
    o = dict(over); extra = {n: o.pop(n) for n in ('rot', 'scale') if n in o}
    if 'recolor' in o: o['recolor'] = r3(lin(o['recolor']))
    c = o.get('recolor', i['avg'])
    if tint is not None: c = [a * b for a, b in zip(c, lin(tint))]
    if tint is not None: o['tint'] = r3(lin(tint))
    return Mat('surface', c, over.get('rough', i['rough']), i['metal'], surface=id, over=o, base=i.get('finish', 'stone'), **extra)


def M(m):
    if isinstance(m, Mat): return m
    if isinstance(m, str):
        if m.startswith('#'): return paint(m)
        if m in NAMED: return NAMED[m]()
        return surface(m)
    raise TypeError(f'not a material: {m!r}')


# Finishes. wear: edge wear 0..1. dirt: cavity grime 0..1. under: colour exposed by wear.
def paint(c='#b8b4aa', rough=0.45, wear=0.25, under='#8c8e90', under_metal=1.0, dirt=0.3, **k):
    return Mat('paint', c, rough, 0.0, wear=wear, under=r3(lin(under)), under_metal=under_metal, dirt=dirt, **k)
def painted_wood(c='#cfc8b8', rough=0.5, wear=0.3, **k): return paint(c, rough, wear, under='#7a5a3c', under_metal=0.0, grain=1, **k)
def wood(c='#7a5232', rough=0.5, wear=0.3, grain='auto', tex='wood', **k): return Mat('wood', c, rough, 0.0, wear=wear, grain=grain, tex=tex, **k)
def metal(c='#a8acb0', rough=0.35, wear=0.3, dirt=0.3, **k): return Mat('metal', c, rough, 1.0, wear=wear, dirt=dirt, **k)
def steel(c='#9a9da0', rough=0.4, **k): return metal(c, rough, **k)
def chrome(c='#d8dadc', rough=0.1, **k): return metal(c, rough, wear=0.1, dirt=0.1, **k)
def brass(c='#d4b070', rough=0.3, wear=0.4, **k): return Mat('metal', c, rough, 1.0, wear=wear, dirt=0.5, tarnish=1, **k)
def bronze(c='#b08458', rough=0.38, **k): return Mat('metal', c, rough, 1.0, wear=0.5, dirt=0.6, tarnish=1, **k)
def gold(c='#f0cc80', rough=0.25, **k): return Mat('metal', c, rough, 1.0, wear=0.2, dirt=0.35, tarnish=1, **k)
def copper(c='#e0a080', rough=0.32, **k): return Mat('metal', c, rough, 1.0, wear=0.3, dirt=0.4, tarnish=1, **k)
def iron(c='#6a6866', rough=0.55, rust=0.25, **k): return Mat('metal', c, rough, 0.9, wear=0.5, dirt=0.4, rust=rust, **k)
def stone(c='#a39a8a', rough=0.8, wear=0.3, dirt=0.4, **k): return Mat('stone', c, rough, 0.0, wear=wear, dirt=dirt, **k)
def marble(c='#d8d4cc', rough=0.25, **k): return Mat('stone', c, rough, 0.0, wear=0.1, dirt=0.2, tex='marble', **k)
def cloth(c='#6a5a50', rough=0.9, tex='fabric', **k): return Mat('cloth', c, rough, 0.0, tex=tex, wear=0.15, dirt=0.3, **k)
def velvet(c='#6a1e22', **k): return cloth(c, 0.85, tex='velvet', **k)
def leather(c='#5a3622', rough=0.5, wear=0.4, **k): return Mat('leather', c, rough, 0.0, wear=wear, dirt=0.3, **k)
def plastic(c='#808080', rough=0.4, wear=0.15, **k): return Mat('plastic', c, rough, 0.0, wear=wear, dirt=0.25, **k)
def rubber(c='#232325', rough=0.75, **k): return Mat('plastic', c, rough, 0.0, wear=0.1, dirt=0.2, **k)
def ceramic(c='#d8d4ca', rough=0.18, **k): return Mat('ceramic', c, rough, 0.0, wear=0.1, dirt=0.15, **k)
def terracotta(c='#a0603e', rough=0.8, **k): return Mat('ceramic', c, rough, 0.0, wear=0.3, dirt=0.4, **k)
def paper(c='#d6cfbc', rough=0.85, **k): return Mat('paper', c, rough, 0.0, wear=0.1, dirt=0.2, **k)
def wax(c='#d8ccb0', **k): return Mat('wax', c, 0.45, 0.0, wear=0.0, dirt=0.1, **k)
def flat(c, rough=0.6, metal=0.0, **k): return Mat('flat', c, rough, metal, wear=0.0, dirt=0.1, **k)
def glass(c='#c8d4d8', opacity=0.18, rough=0.05, **k): return Mat('glass', c, rough, 0.0, mode='glass', opacity=opacity, **k)
def glow(c='#ffd8a0', e=4.0, mode='emissive', **k): return Mat('glow', c, 0.5, 0.0, mode=mode, emit=e, **k)
def image(path, rough=0.6, metal=0.0, e=0.0, mode='opaque', **k):
    """A picture mapped over 0..1 UVs (artwork, screens, rugs, pages)."""
    return Mat('image', (1, 1, 1), rough, metal, image=path, uv='fit', emit=e, mode=mode, **k)
def screen(path, e=1.5, **k): return image(path, 0.15, 0.0, e, **k)
def cutout(path, rough=0.7, **k): return image(path, rough, 0.0, 0.0, mode='cutout', **k)
def backdrop(path, e=1.0, **k): return image(path, 1.0, 0.0, e, mode='unlit', **k)


NAMED = dict(wood=wood, paint=paint, metal=metal, steel=steel, chrome=chrome, brass=brass, bronze=bronze, gold=gold, copper=copper,
             iron=iron, stone=stone, marble=marble, cloth=cloth, velvet=velvet, leather=leather, plastic=plastic, rubber=rubber,
             ceramic=ceramic, terracotta=terracotta, paper=paper, wax=wax, glass=glass, glow=glow)
