"""Recipe normalisation, mirroring runtime/attire/recipe.js, including the rules for figures under 18."""
import json, os, math

CAT = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'catalog.json')))
ITEMS, FABRICS, HAIR_COLORS = CAT['items'], CAT['fabrics'], CAT['hairColors']
STATES = ['wear', 'dirt', 'fray', 'wet', 'snow', 'damage']
MODEST_BASE = 'base_modest'
LIMITS = CAT['modestLimits']
MODEST_OPTS = {'hood', 'variant', 'pattern', 'emblem', 'insignia', 'decals', 'outgrown', 'up'}
# options the runtime applies; any other needs the garment built for this figure
LIVE_OPTS = {'pattern', 'emblem', 'insignia', 'decals', 'outgrown', 'hood', 'up'}
FALLBACK = ['#3d4a5c', '#5a4a3c', '#44523f', '#5c3b3b']
COVERS = {'top', 'bottom', 'full', 'outer', 'base', 'armour'}


def lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def color(c):
    if c is None: return None
    if isinstance(c, str):
        h = HAIR_COLORS.get(c, c).lstrip('#')
        if len(h) not in (3, 6) or any(ch not in '0123456789abcdefABCDEF' for ch in h): return None
        if len(h) == 3: h = ''.join(ch * 2 for ch in h)
        return [lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)]
    if isinstance(c, int): return color('#%06x' % c)
    return [float(v) for v in c[:3]]


def _pick(o, k='color', h='hex'): return color(o.get(k, o.get(h)))
def _unit(v): return min(1.0, max(0.0, float(v or 0)))


def is_minor(meta):
    meta = meta or {}
    age = meta.get('age')
    return meta.get('minor') is True or (age is not None and float(age) < 18)


def modest_fabric(f):
    return f if f in FABRICS and not FABRICS[f].get('sheer') and f not in ('patent', 'glass', 'visor') else 'cotton'


def modest_color(c, skin=None, seed=0):
    if c is None: return c
    g_ = lambda v: [max(x, 0) ** (1 / 2.2) for x in v]
    r, g, b = g_(c); mx, mn = max(r, g, b), min(r, g, b); d = mx - mn
    near = bool(skin) and math.dist((r, g, b), g_(skin)) < 0.16
    if not near and d > 0.04 and r >= g >= b:
        hue, sat = 60 * (g - b) / d, d / mx
        near = 8 < hue < 38 and 0.18 < sat < 0.62 and mx > 0.3
    return color(FALLBACK[abs(int(seed)) % 4]) if near else c


def covers(i): return i not in ITEMS or ITEMS[i].get('slot') in COVERS


def _item(e, base):
    if isinstance(e, str): e = {'id': e}
    cols = {k: color(v) for k, v in (e.get('colors') or {}).items()}
    for k, h in (('color', 'hex'), ('trim', 'trimHex'), ('accent', 'accentHex')):
        c = _pick(e, k, h)
        if c: cols['main' if k == 'color' else k] = c
    fab = dict(e.get('fabrics') or {})
    if e.get('fabric'): fab['main'] = e['fabric']
    st = {s: _unit(e.get(s, base.get(s))) for s in STATES if e.get(s, base.get(s)) is not None}
    o = dict(e.get('opts') or {})
    lst = lambda v: [] if not v else list(v) if isinstance(v, list) else [v]
    dec = lst(e.get('decals') or o.get('decals')) + lst(e.get('decal')) + lst(o.get('emblem') or e.get('emblem')) + lst(o.get('insignia'))
    return dict(id=e['id'], colors=cols, fabrics=fab, state=st, opts=o, pattern=e.get('pattern', o.get('pattern')), decals=dec)


def _modest_opts(o):
    out = {k: v for k, v in o.items() if k in MODEST_OPTS}
    if 'outgrown' in out: out['outgrown'] = 1.0 if out['outgrown'] is True else _unit(out['outgrown'])
    if 'up' in out: out['up'] = bool(out['up'])
    return out


def _groom(e, fb=None):
    if not e: return None
    if isinstance(e, str): e = {'style': e}
    st = e.get('style') or e.get('id')
    if not st or st in ('none', 'bald'): return None
    fb = fb or {}
    return {**e, **dict(style=st, split=_pick(e, 'split', 'splitHex'), color=_pick(e) or fb.get('color') or color('brown'), tip=_pick(e, 'tip', 'tipHex'), root=_pick(e, 'root', 'rootHex'),
                streak=_pick(e, 'streak', 'streakHex'), grey=_unit(e.get('grey', fb.get('grey', 0))), shine=e.get('shine', 1), opts=e.get('opts') or {})}


def normalize(recipe, minor=False, skin=None, hair=None):
    recipe = recipe or {}
    if isinstance(recipe, str): recipe = {'outfit': recipe}
    if isinstance(recipe, (list, tuple)): recipe = {'items': list(recipe)}
    refused = []
    base = {}
    for s in STATES:
        v = recipe.get(s, (recipe.get('state') or {}).get(s))
        if isinstance(v, (int, float)): base[s] = _unit(v)
    outfit = recipe.get('outfit'); ids = []
    if minor and outfit and not ITEMS.get(outfit, {}).get('minor') and outfit in CAT['minorOutfitSwap']:
        refused.append(outfit); outfit = CAT['minorOutfitSwap'][outfit]
    if outfit: ids = list(ITEMS.get(outfit, {}).get('items') or [outfit])
    drop = set(recipe.get('remove') or [])
    items = [_item(i, base) for i in ids if i not in drop]
    for e in recipe.get('items') or []:
        it = _item(e, base); k = next((n for n, x in enumerate(items) if x['id'] == it['id']), None)
        if k is None: items.append(it)
        else: items[k] = it
    src = next((i for i in items if i['opts'].get('hood') is not None), None)
    if src is not None:
        h = src['opts']['hood']; want = 'hood_up' if h is True or h == 'up' else 'hood_down' if h == 'down' else None
        at = next((n for n, i in enumerate(items) if i['id'] in ('hood_up', 'hood_down')), None)
        if at is not None:
            if want: items[at] = {**items[at], 'id': want}
            else: items.pop(at)
        elif want: items.append(_item(want, base))
    slot = lambda i: ITEMS.get(i['id'], {}).get('slot')
    body = [i for i in items if i['id'] not in ('hood_up', 'hood_down')]
    under = next((i for i in body if i is src), None) or next((i for i in body if slot(i) == 'outer'), None) or next((i for i in body if slot(i) == 'full'), None)
    if under:
        for h in items:
            if h['id'] in ('hood_up', 'hood_down') and h is not under and 'main' not in h['colors'] and 'main' not in h['fabrics']:
                if under['colors'].get('main'): h['colors']['main'] = under['colors']['main']
                if under['fabrics'].get('main'): h['fabrics']['main'] = under['fabrics']['main']
                if h['pattern'] is None: h['pattern'] = under['pattern']
    pal = {k: color(v) for k, v in (recipe.get('colors') or {}).items()}
    nat = {'color': color(hair)} if hair is not None else None
    h = _groom(recipe.get('hair'), nat); b = _groom(recipe.get('beard'), h or nat)
    seed = recipe.get('seed', 1); seed = seed if isinstance(seed, int) else sum(map(ord, str(seed)))
    if minor:
        skin = color(skin); out = []
        for s, m in LIMITS.items():
            if s in base: base[s] = min(base[s], m)
        pal = {k: modest_color(v, skin, seed) for k, v in pal.items()}
        for it in items:
            i = it['id']; e = ITEMS.get(i, {})
            if not e.get('minor') or e.get('kind') != 'wear':
                refused.append(i); i = CAT['minorSwap'].get(i)
                if not i: continue
                it['colors'], it['fabrics'] = {}, {}
            if i == MODEST_BASE or any(o['id'] == i for o in out): continue
            it['id'] = i
            it['fabrics'] = {k: modest_fabric(v) for k, v in it['fabrics'].items()}
            if covers(i): it['colors'] = {k: v if k in ('metal', 'thread') else modest_color(v, skin, seed) for k, v in it['colors'].items()}
            for s, m in LIMITS.items():
                if s in it['state']: it['state'][s] = min(it['state'][s], m)
            it['opts'] = _modest_opts(it['opts'])
            out.append(it)
        under = _item(MODEST_BASE, {}); under['locked'] = True; under['colors']['main'] = color(FALLBACK[abs(seed) % 4])
        items = [under] + out
        if b: refused.append(b['style']); b = None
        if h and not ITEMS.get(h['style'], {}).get('minor'): refused.append(h['style']); h['style'] = 'crop'
    return dict(outfit=outfit, items=items, palette=pal, state=base, hair=h, beard=b, seed=seed, vary=recipe.get('vary', 0.04), minor=minor, refused=refused)
