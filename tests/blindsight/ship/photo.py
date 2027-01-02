"""Photographic surface layers, cut from generated sheets of 2x2 orthographic panels.
The sheets live in $SHIP_PHOTO (or $BS_SRC/ship-photo). Without them the layers already shipped are reused."""
import os, glob
import numpy as np, cv2
from common import *
from model import PHOTO, LAYERS

# name: (sheet, quadrant, relief metres, normal strength, roughness swing, metal)
SPEC = {
    'p_works': ('a', 0, 0.06, 9, 0.15, 0.5), 'p_panel': ('a', 1, 0.025, 7, 0.12, 0.0), 'p_avion': ('a', 2, 0.03, 8, 0.12, 0.2), 'p_bags': ('a', 3, 0.08, 10, 0.06, 0.0),
    'p_deck': ('b', 0, 0.006, 5, 0.16, 0.0), 'p_heavy': ('b', 1, 0.07, 9, 0.15, 0.4), 'p_life': ('b', 2, 0.08, 10, 0.12, 0.4), 'p_lab': ('b', 3, 0.05, 8, 0.08, 0.0),
    'p_pad': ('c', 0, 0.03, 10, 0.05, 0.0), 'p_hull': ('c', 1, 0.02, 7, 0.14, 0.3), 'p_grow': ('c', 2, 0.06, 9, 0.1, 0.0), 'p_foil': ('c', 3, 0.01, 6, 0.1, 0.8),
    'p_ctrl': ('d', 0, 0.015, 8, 0.1, 0.1), 'p_case': ('d', 1, 0.02, 8, 0.1, 0.0), 'p_cryo': ('d', 2, 0.07, 9, 0.12, 0.5), 'p_food': ('d', 3, 0.05, 9, 0.12, 0.1),
    'p_cloth': ('e', 0, 0, 6, 0.05, 0.0), 'p_lock': ('e', 1, 0.015, 7, 0.12, 0.0), 'p_cab': ('e', 2, 0.015, 7, 0.12, 0.0), 'p_steel': ('e', 3, 0, 2, 0.15, 0.0),
}
LEVEL = {'p_cloth': 0.7, 'p_lock': 0.62, 'p_cab': 0.62, 'p_steel': 0.6, 'p_lab': 0.55, 'p_panel': 0.52, 'p_pad': 0.55, 'p_deck': 0.4, 'p_ctrl': 0.26, 'p_avion': 0.28, 'p_grow': 0.3, 'p_heavy': 0.3, 'p_works': 0.32}
INSET = {'p_case': 0.03, 'p_deck': 0.004}


def source():
    for d in (os.environ.get('SHIP_PHOTO'), f'{SRC}/ship-photo', *glob.glob('/cursor/stores/*/internal/blindsight/overhaul/shared/ship')):
        if d and os.path.exists(f'{d}/surfaces-a.jpg'): return d


def tiles(S):
    d = source()
    if d:
        out = {}
        for n in PHOTO:
            sh, q = SPEC[n][:2]; im = load_img(f'{d}/surfaces-{sh}.jpg'); h, w = im.shape[0] // 2, im.shape[1] // 2
            t = im[(q // 2) * h:(q // 2 + 1) * h, (q % 2) * w:(q % 2 + 1) * w]; k = int(h * INSET.get(n, 0.012))
            out[n] = cv2.resize(t[k:-k, k:-k], (S, S), interpolation=cv2.INTER_AREA)
        return out
    im = load_img(f'{OUT}/surf_c.webp'); s = im.shape[1] // 4
    return {n: cv2.resize(im[(i // 4) * s:(i // 4 + 1) * s, (i % 4) * s:(i % 4 + 1) * s], (S, S)) for i, n in enumerate(PHOTO)}


def layer(n, c):
    from surf import blur, h2n, nrm01, ss
    _, _, depth, k, amp, metal = SPEC[n]
    l = c @ np.float32([0.3, 0.59, 0.11])
    # take the broadest shading out of the colour; the bake supplies that
    broad = blur(l, 60); c = np.clip(c * (1 + (l.mean() / np.maximum(broad, 0.05) - 1) * 0.5)[..., None], 0, 1)
    c = np.clip(c * (LEVEL.get(n, 0.36) / max(l.mean(), 0.05)), 0, 1)
    # relief from several scales of brightness, since recesses photograph darker
    h = sum((blur(l, a) - blur(l, b)) * w for a, b, w in ((1, 6, 0.5), (3, 16, 1.0), (8, 48, 1.2)))
    h = nrm01(h + 0.3 * (l - l.mean()))
    sat = c.max(-1) - c.min(-1)
    r = (0.5 - h) * 2 * amp
    m = metal * ss(0.25, 0.05, sat) * ss(0.3, 0.7, h) if metal else None
    return c, dict(a=np.ones_like(l), r=r, h=h, n=h2n(blur(h, 1.0), k), m=m)


def pbr(n, S=512):
    """The same layer as a stand-alone material of light's `pbr` family."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('light_relief', os.path.join(HERE, '../light/relief.py')); relief = importlib.util.module_from_spec(spec); spec.loader.exec_module(relief)
    c, d = layer(n, tiles(S)[n]); f = f'pbr_{n[2:]}'
    nn = np.dstack([d['n'], np.sqrt(np.clip(1 - (d['n'] ** 2).sum(-1), 0.05, 1))])
    orm = np.dstack([np.ones_like(d['h']), np.clip(0.5 + d['r'], 0.2, 0.9), np.full_like(d['h'], 0.25) + (d['m'] if d['m'] is not None else 0)])
    save_img(np.clip(c * 1.1, 0, 1), f'{OUT}/{f}.webp', 85); save_img(nn * 0.5 + 0.5, f'{OUT}/{f}_n.webp', 80); save_img(orm, f'{OUT}/{f}_orm.webp', 75)
    return dict(map=f'ship/{f}.webp', normalMap=f'ship/{f}_n.webp', ormMap=f'ship/{f}_orm.webp', age=0.4, macro=0.4, **relief.pack(d['h'], f'ship/{f}_h.webp', max(0.012, SPEC[n][2] / dict(LAYERS)[n])))
