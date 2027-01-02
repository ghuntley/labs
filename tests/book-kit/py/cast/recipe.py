"""Resolves recipes: fills defaults from the seed, expands presets, costumes and crowds."""
import copy, json, os, zlib, runpy
import numpy as np

BUILDS = {
    'slight': dict(weight=-0.7, muscle=-0.4), 'lean': dict(weight=-0.5, muscle=0.3), 'average': dict(),
    'athletic': dict(weight=-0.3, muscle=0.7), 'muscular': dict(weight=0.1, muscle=1.0, shoulders=0.5, neck=0.5),
    'heavy': dict(weight=0.8, muscle=0.2), 'stout': dict(weight=0.9, muscle=0.5, shoulders=0.3),
    'gaunt': dict(weight=-1.2, muscle=-0.6), 'wiry': dict(weight=-0.6, muscle=0.5), 'plump': dict(weight=0.7, muscle=-0.3, belly=0.3),
}
# ancestry -> typical skin tone range
TONES = {'african': (0.68, 0.95), 'european': (0.08, 0.3), 'east_asian': (0.2, 0.38), 'south_asian': (0.45, 0.72),
         'mena': (0.3, 0.5), 'latino': (0.3, 0.55), 'indigenous': (0.38, 0.6), 'pacific': (0.5, 0.72), 'arctic': (0.3, 0.45), 'southeast_asian': (0.35, 0.55)}
PRESETS = {
    'base_m': dict(seed=1, sex='m', age=30, height=1.78, ancestry={'european': 0.6, 'mena': 0.4}, face=dict(variation=0.5, asymmetry=0.2), build='average', tier='support'),
    'base_f': dict(seed=2, sex='f', age=30, height=1.66, ancestry={'european': 0.6, 'mena': 0.4}, face=dict(variation=0.5, asymmetry=0.2), build='average', tier='support'),
    'base_c': dict(seed=3, sex=0.5, age=9, height=1.32, ancestry={'european': 0.6, 'mena': 0.4}, face=dict(variation=0.4, asymmetry=0.2), build='average', tier='support'),
    'base_k': dict(seed=5, sex=0.5, age=5, height=1.10, ancestry={'european': 0.6, 'mena': 0.4}, face=dict(variation=0.4, asymmetry=0.2), build='average', tier='support'),
    'base_t': dict(seed=4, sex=0.5, age=15, height=1.64, ancestry={'european': 0.6, 'mena': 0.4}, face=dict(variation=0.5, asymmetry=0.2), build='average', tier='support'),
}

# Recipe fields that never apply to anyone under 18.
MINOR_DROP = {'build': ['bust', 'hips', 'waist'], 'skin': ['makeup', 'stubble', 'tan'], 'face': ['identity', 'photo', 'coef', 'portrait'],
              '': ['modular', 'photo', 'identity', 'portrait']}
MIN_AGE, MAX_AGE = 4, 95
TIERS = ('hero', 'support', 'talk', 'extra', 'crowd')


def is_minor(r): return bool(r.get('minor')) or float(r.get('age', 99)) < 18


def guard(r):
    """Enforces the rules for minors on a resolved recipe. Safe to call again after hooks ran."""
    if not is_minor(r): r['minor'] = False; return r
    r['minor'] = True
    for k, names in MINOR_DROP.items():
        d = r.get(k) if k else r
        if isinstance(d, dict):
            for n in names: d.pop(n, None)
    r.setdefault('skin', {})['stubble'] = 0.0
    return r


def seed_of(x): return x if isinstance(x, int) else zlib.crc32(str(x).encode()) & 0x7fffffff


def merge(a, b):
    out = copy.deepcopy(a)
    for k, v in b.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict) and k not in ('ancestry', 'attire'): out[k] = merge(out[k], v)
        else: out[k] = copy.deepcopy(v)
    return out


def height_for(age, male):
    """Median stature in metres."""
    A = [4, 6, 8, 10, 12, 14, 16, 18, 25, 60, 85]
    m = np.interp(age, A, [1.03, 1.16, 1.28, 1.39, 1.50, 1.64, 1.74, 1.77, 1.78, 1.76, 1.72])
    f = np.interp(age, A, [1.02, 1.15, 1.27, 1.39, 1.51, 1.60, 1.63, 1.64, 1.65, 1.63, 1.58])
    return float(f + (m - f) * male)


def resolve(id, r, table=None):
    table = table or {}
    r = copy.deepcopy(r)
    for key in ('preset', 'base'):
        if key in r:
            src = r.pop(key); b = (table.get(src) if key == 'base' and src != id else None) or PRESETS.get(src) or (table.get(src) if src != id else None)
            if b is None: raise KeyError(f'{id}: unknown {key} {src}')
            b = {k: v for k, v in b.items() if k != 'costumes'}
            if key == 'base' and isinstance(r.get('age'), (int, float)) and r['age'] >= 18 and 'minor' not in r: b.pop('minor', None)
            r = merge({'seed': seed_of(src), **b}, r)
    ident = (r.get('face') or {}).get('identity') or r.get('identity')
    if ident and not is_minor({**r, 'age': r['age'] if isinstance(r.get('age'), (int, float)) else 99}):
        from . import portrait
        I = portrait.info(ident); r = dict(r); r.pop('identity', None)
        r['face'] = {**r.get('face', {}), 'identity': ident}
        for k in ('sex', 'age', 'ancestry'): r.setdefault(k, I[k])
        r['skin'] = {'tone': I['tone'], 'undertone': 0.0, 'stubble': 0.0, **r.get('skin', {})}
        r['eyes'] = {'color': I.get('eyes') or I['iris'], **r.get('eyes', {})}
        if I.get('hair'): r['hair'] = {'color': I.get('hairColor') or I['hair'], 'grey': 0.0, **r.get('hair', {})}
        r.setdefault('seed', seed_of(ident)); r.setdefault('build', {})
    seed = seed_of(r.get('seed', id)); g = np.random.default_rng(seed)
    # draw every random choice up front in a fixed order, so overriding one field leaves the others alone
    u = g.random(32); n = g.normal(0, 1, 32)
    sex = r.get('sex', 'm' if u[0] < 0.5 else 'f')
    if isinstance(sex, list): sex = sex[int(u[0] * len(sex))]
    male = {'m': 1.0, 'f': 0.0}.get(sex, sex) if isinstance(sex, str) else float(sex)
    age = r.get('age', 20 + 45 * u[1] ** 1.3)
    if isinstance(age, list): age = age[0] + (age[1] - age[0]) * u[1]
    age = float(np.clip(age, MIN_AGE, MAX_AGE))
    anc = r.get('ancestry')
    if anc is None or isinstance(anc, list):
        opts = anc or list(TONES)[:8]; anc = {opts[int(u[2] * len(opts))]: 1.0}
    elif isinstance(anc, str): anc = {anc: 1.0}
    for k in anc:
        if k not in TONES: raise KeyError(f"{id}: unknown ancestry {k}; use one of {', '.join(TONES)}")
    h = r.get('height')
    if h is None: h = height_for(age, male) + np.clip(n[0], -2, 2) * 0.06 * min(1, age / 16)
    elif isinstance(h, list): h = h[0] + (h[1] - h[0]) * u[3]
    b = r.get('build', {'weight': float(np.clip(n[1] * 0.35, -0.8, 0.9)), 'muscle': float(np.clip(n[2] * 0.3, -0.6, 0.8))})
    bname = b if isinstance(b, str) else None
    if isinstance(b, list): b = bname = b[int(u[4] * len(b))]
    b = dict(BUILDS[b]) if isinstance(b, str) else dict(b)
    if bname is None:
        w, m = b.get('weight', 0), b.get('muscle', 0)
        bname = min(list(BUILDS)[:7], key=lambda k: (BUILDS[k].get('weight', 0) - w) ** 2 + (BUILDS[k].get('muscle', 0) - m) ** 2)
    tot = sum(anc.values())
    lo = sum(TONES[k][0] * v for k, v in anc.items()) / tot; hi = sum(TONES[k][1] * v for k, v in anc.items()) / tot
    skin = dict(r.get('skin', {})); skin.setdefault('tone', round(float(lo + (hi - lo) * u[5]), 3)); skin.setdefault('undertone', round(float(n[3] * 0.3), 2))
    euro = anc.get('european', 0) / tot
    eyes = dict(r.get('eyes', {}))
    if 'color' not in eyes:
        light = ['blue', 'green', 'hazel', 'grey', 'brown']
        eyes['color'] = light[int(u[6] * 5)] if euro > 0.6 else ('dark' if skin['tone'] > 0.6 else 'brown' if u[6] < 0.85 else 'hazel')
    hair = dict(r.get('hair', {}))
    if 'color' not in hair:
        pal = ['#2a1d16', '#4a3020', '#6b4a2e', '#8a6a44', '#1c1512', '#7a3c1e'] if euro > 0.6 else ['#15100e', '#1e1612', '#2a1e17']
        hair['color'] = pal[int(u[7] * len(pal))]
    hair.setdefault('grey', round(float(np.clip((age - 40) / 35 + n[4] * 0.15, 0, 1)) if age > 35 else 0.0, 2))
    if 'stubble' not in skin: skin['stubble'] = round(float(u[8] * 0.6), 2) if male > 0.6 and age >= 18 else 0.0
    out = {**r, 'id': id, 'seed': seed, 'sex': 'm' if male >= 0.5 else 'f', 'sexK': male, 'age': round(float(age), 1), 'height': round(float(h), 3),
           'ancestry': anc, 'build': b, 'buildName': bname, 'face': dict(r.get('face', {})), 'skin': skin, 'eyes': eyes,
           'brows': dict(r.get('brows', {})), 'hair': hair, 'tier': r.get('tier', 'support'), 'tags': r.get('tags', [])}
    out.pop('costumes', None); out.pop('count', None)
    if out['tier'] not in TIERS: raise KeyError(f"{id}: unknown tier {out['tier']}; use one of {', '.join(TIERS)}")
    if out.get('extent', 'full') not in ('full', 'upper'): raise KeyError(f"{id}: extent is 'full' or 'upper'")
    st = dict(r.get('state') or {})
    if eyes.get('glow'):
        st.setdefault('eyeGlow', eyes['glow'] if not isinstance(eyes['glow'], (str, list)) else 1.0)
        c = eyes.get('glowColor') or (eyes['glow'] if isinstance(eyes['glow'], (str, list)) else None)
        if c is not None: st.setdefault('eyeGlowColor', c)
    if skin.get('bruises'): st.setdefault('bruise', 1.0)
    if st: out['state'] = st
    return guard(out)


def read(path):
    if path.endswith('.py'):
        d = runpy.run_path(path); return d.get('CAST') or {'cast': d['cast']}
    return json.load(open(path))


def expand(doc):
    """-> list of (figure id, resolved recipe)."""
    table = doc.get('cast', doc); defaults = doc.get('defaults', {}) if 'cast' in doc else {}
    out = []
    for id, r in table.items():
        r = merge(defaults, r)
        ids = [(f'{id}_{i}', {**r, 'seed': seed_of(f"{r.get('seed', id)}/{i}")}) for i in range(r['count'])] if 'count' in r else [(id, r)]
        for i, rr in ids:
            base = resolve(i, rr, table); base['person'] = i; base['costume'] = ''; out.append((i, base))
            for c, over in rr.get('costumes', {}).items():
                m = merge(rr, over)
                # growing up: a costume that gives an adult age leaves the flag behind unless it repeats it
                if isinstance(over.get('age'), (int, float)) and over['age'] >= 18 and 'minor' not in over and base['age'] < 18: m.pop('minor', None)
                v = resolve(i, m, table); v.update(id=f'{i}:{c}', person=i, costume=c); out.append((v['id'], v))
    return out
