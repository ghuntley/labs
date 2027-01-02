"""Decides what to bake from what was seen while each scene played.

Scenes that share a set, its geometry and its lamps share one bake. Lamps that are switched get
groups of their own. Rooms that rebuild themselves get two states and a driver to blend them.
"""
import json, math, os, re
import numpy as np
from scipy import ndimage

LUM = np.array([0.2126, 0.7152, 0.0722])

# Minutes on screen, to spend the budget where it is seen.
USAGE = dict(chamber=7.3, baths=3.8, hotel=3.8, street=3.5, canal=3.5, home=3.1, goodwinSt=3.0, may=2.9, edge=2.9, roofs=2.7, precinct=2.6,
             karl=2.5, midnight=2.5, works=2.3, eddie=2.1, grill=2.1, subway=1.9, river=1.8, shore=1.8, lobby=1.6, office=1.5, visit=1.3,
             club=1.2, billboard=1.2, goodwin=1.2, pier=1.2, automat=1.0, neptuneSt=1.0, stairwell=0.9, aquarium=0.8, station=0.7,
             fremont=0.6, canalEnd=0.6, outskirts=0.6, flat=0.5, alley=0.5, school=0.4, supper=0.4, bridge=0.3, corridor=0.2)


def load_over():
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sets.json')
    return json.load(open(f)) if os.path.exists(f) else {}


def over_for(O, s):
    """Overrides for a scene: by set, by set:variant and by chapter/scene, later ones winning."""
    out = {}
    for k in ('*', s['set'], f"{s['set']}:{s['key']}", f"{s['ch']}/{s['sc']}"):
        for a, b in O.get(k, {}).items():
            out[a] = {**out[a], **b} if isinstance(b, dict) and isinstance(out.get(a), dict) else b
    return out


def wanted(O, s):
    o = over_for(O, s)
    if s.get('off') or o.get('skip'): return False
    return bool(o.get('bake', s['interior']))


# ------------------------------------------------------------------ reading observations
def soften(sig):
    a = np.array(sig, float).reshape(12, 12, 12, 3)
    for ax in range(3): a = ndimage.convolve1d(a, [0.25, 0.5, 0.25], axis=ax, mode='nearest')
    return a


def agree(a, b):
    f = lambda a, b: float(np.minimum(a, b).sum() / np.maximum(a, b).sum()) if np.maximum(a, b).sum() > 0 else 1.0
    return 0.5 * f(a, b) + 0.5 * f(a.sum(-1), b.sum(-1))


def track(l):
    n = len(next(x for x in l['s'] if x))
    return np.array([x if x else [0.0] * n for x in l['s']], float)


def power(l, i, p=None, d=None, b=None):
    """Rough share of a lamp's light that lands inside the set."""
    k = (1 - l.get('cos', -1)) / 2 if l['spot'] else 1.0
    if l.get('gobo'): k *= 0.5
    if b is not None and p is not None:
        b = np.asarray(b, float); out = float(np.linalg.norm(p - np.clip(p, b[:3], b[3:])))
        if l['spot']:
            if l.get('through'): out = l['through']
            elif out > 0:  # does the beam enter the box?
                ts = np.linspace(0, l['range'], 24)[:, None]; q = p + d * ts
                hit = ((q > b[:3] - 0.5) & (q < b[3:] + 0.5)).all(1)
                out = float(ts[hit.argmax(), 0]) if hit.any() else 1e3
            k *= 1 / (1 + (out / 4) ** 2)
        elif out > 0: k *= max(0.0, 1 - out / l['range']) ** 2 / (1 + out ** 2)
    return i * k


def lamp_info(l, sl=slice(None), b=None):
    a = track(l)[sl]; i = a[:, 0]; on = i > 1e-3
    if not on.any(): return None
    A = a[on]; top = float(np.percentile(A[:, 0], 90)); top = max(top, 1e-3)
    w = A[:, 0] / A[:, 0].sum()
    p = (A[:, 1:4] * w[:, None]).sum(0); c = (A[:, 4:7] * w[:, None]).sum(0)
    mv = float(np.linalg.norm(A[:, 1:4] - p, axis=1).max())
    d = np.array([0, -1, 0.]); dv = 0.0
    if l['spot'] and A.shape[1] >= 10:
        d = (A[:, 7:10] * w[:, None]).sum(0); d /= max(np.linalg.norm(d), 1e-6); dv = float(1 - (A[:, 7:10] @ d).min())
    cv = float(np.abs(A[:, 4:7] - c).max())
    return dict(src=l, i=i, top=top, p=p, c=c, d=d, mv=mv, dv=dv, cv=cv, duty=float(on.mean()), mean=float(i.mean()), w=power(l, top, p, d, b))


def same_lamp(a, b, tol=0.5):
    return a['src']['spot'] == b['src']['spot'] and np.linalg.norm(a['p'] - b['p']) < tol and abs(math.log(a['src']['range'] / b['src']['range'])) < 0.7


def lamp_overlap(A, B):
    """Share of lamp power two scenes have in common."""
    ta, tb = sum(l['w'] for l in A), sum(l['w'] for l in B)
    if ta + tb <= 0: return 1.0
    common = 0.0
    for a in A:
        b = next((b for b in B if same_lamp(a, b)), None)
        if b is not None:
            ca, cb = np.array(a['src'].get('raw') or a['c']), np.array(b['src'].get('raw') or b['c'])
            ca, cb = ca / max(ca.max(), 1e-3), cb / max(cb.max(), 1e-3)
            common += math.sqrt(a['w'] * b['w']) * min(1, 1.5 * min(a['w'], b['w']) / max(a['w'], b['w'], 1e-9)) * (1 if np.abs(ca - cb).max() < 0.35 else 0.3)
    return min(1.0, common / math.sqrt(max(ta * tb, 1e-9))) * min(1.0, 1.3 * min(ta, tb) / max(ta, tb))


def movers(d, sl=slice(None)):
    """Meshes that change within the frames considered."""
    out = []
    for m in d['meshes']:
        if not m.get('size') or m['kind'] == 'glow': continue
        t = m['track'][sl]; seen = [x for x in t if x is not None]
        if not seen: continue
        vis = len(seen) / len(t); span = max(seen) - min(seen)
        if vis < 0.97 or span > 0.12: out.append(dict(m, vis=vis, span=span, t=t))
    return out


def spinning(m):
    """Machinery turning on the spot keeps its place in the bake."""
    return m['vis'] > 0.97 and m['mv'] < max(0.3, m['size'] * 0.12) and m['rot'] > 0.25 and m['size'] > 3


# ------------------------------------------------------------------ transformations
def drivers(d):
    F = d['frames']; out = []
    names = sorted({k for f in F for k in f['th']})
    for k in names:
        v = np.array([f['th'].get(k, [0, 0])[0] for f in F], float); s = np.array([f['th'].get(k, [0, 0])[1] for f in F], float)
        if np.ptp(v) > 0.4:
            a, b = (float(v.min()), float(v.max())) if abs(v[0] - v.min()) <= abs(v[0] - v.max()) else (float(v.max()), float(v.min()))
            out.append(({'thing': k, 'from': a, 'to': b}, v))
        if np.ptp(s) > 0: out.append((dict(thing=k, show=True, **{'from': float(s[0]), 'to': 1 - float(s[0])}), s))
    for k in sorted({k for f in F for k in f.get('vista', {})}):
        v = np.array([f.get('vista', {}).get(k, 0) for f in F], float)
        if np.ptp(v) > 0.4: out.append((dict(vista=k, **{'from': float(v.min()), 'to': float(v.max())}), v))
    return out


def norm_drive(dr, v):
    return np.clip((v - dr['from']) / ((dr['to'] - dr['from']) or 1), 0, 1)


def find_transform(d, o):
    """Looks for a lasting, large change of geometry that one driver explains."""
    F = d['frames']; n = len(F)
    if o.get('blend') is False or n < 6: return None
    cands = drivers(d)
    if isinstance(o.get('blend'), dict):
        want = o['blend']
        for dr, v in cands:
            if dr.get('thing') == want.get('thing') and dr.get('vista') == want.get('vista') and bool(dr.get('show')) == bool(want.get('show')):
                return {**dr, **want}, norm_drive({**dr, **want}, v)
        return None
    b = np.array(d['bounds']); ext = b[3:] - b[:3]; shell = 2 * (ext[0] * ext[1] + ext[1] * ext[2] + ext[0] * ext[2])
    curves, wts = [], []
    for m in movers(d):
        if m['size'] < 1.0 or spinning(m): continue
        t = np.array([np.nan if x is None else x for x in m['t']])
        if m['vis'] < 0.97: c = (~np.isnan(t)).astype(float)
        else: c = (t - np.nanmin(t)) / max(np.ptp(t), 1e-6)
        curves.append(c); wts.append(min(m['size'], 12) ** 2)
    share = o.get('blend_share', 0.2)
    if not curves or sum(wts) < shell * share: return None
    C, W = np.array(curves), np.array(wts)
    # lamps that change with it count as evidence too
    LC = []
    for l in d['lamps']:
        i = track(l)[:, 0]
        if i.max() > 0 and np.ptp(i) > 0.5 * i.max(): LC.append(i / i.max())
    act = np.abs(np.diff(C, axis=1)).T @ W
    if LC: act = act / max(act.sum(), 1e-9) + np.abs(np.diff(np.array(LC), axis=1)).sum(0) / max(np.abs(np.diff(np.array(LC), axis=1)).sum(), 1e-9)
    best, bs = None, 0
    for dr, v in cands:
        u = norm_drive(dr, v)
        if (u < 0.1).mean() < 0.12 or (u > 0.9).mean() < 0.12: continue
        if np.abs(np.diff(u)).sum() > 1.6: continue  # goes back and forth
        uc = u - u.mean(); cc = C - C.mean(1, keepdims=True)
        r = np.abs(cc @ uc) / (np.linalg.norm(cc, axis=1) * np.linalg.norm(uc) + 1e-9)
        # among drivers that explain the change alike, prefer the one that spans all of it
        moving = ndimage.maximum_filter1d((np.abs(np.diff(u)) > 1e-3).astype(float), 3)
        cover = float((act * moving).sum() / max(act.sum(), 1e-9))
        score = float((W * r ** 2).sum()) * (0.4 + cover)
        if score > bs: best, bs = (dr, u), score
    if best is None or bs < shell * share * 0.5: return None
    return best


# ------------------------------------------------------------------ grouping scenes
def scene_record(s, d, o):
    L = [x for x in (lamp_info(l, b=d['bounds']) for l in d['lamps']) if x is not None and x['mv'] < 1.5 and x['w'] > 0]
    return dict(s=s, d=d, o=o, id=f"{s['ch']}/{s['sc']}", sig=soften(d['sig']), lamps=L, n=len(d['frames']), tr=find_transform(d, o))


def cluster(recs):
    groups = []
    for r in sorted(recs, key=lambda r: (not r['o'].get('lead'), len(r['s']['key']), -r['n'])):
        home = None
        if r['tr'] is None and not r['o'].get('alone'):
            for g in groups:
                h = g[0]
                if h['tr'] is not None or h['o'].get('alone'): continue
                if r['o'].get('join') or h['o'].get('join'):
                    if r['o'].get('join') == h['o'].get('join'): home = g; break
                    continue
                if np.abs(np.subtract(r['d']['bounds'], h['d']['bounds'])).max() > 0.5: continue
                if agree(r['sig'], h['sig']) > 0.9 and lamp_overlap(r['lamps'], h['lamps']) > 0.8: home = g; break
        if home is None: groups.append([r])
        else: home.append(r)
    return groups


# ------------------------------------------------------------------ lamps of one state
def plan_lamps(parts, o, maxg=3):
    """parts: [(record, mask of frames)]. Returns lamp records, group count and reference weights."""
    lamps = []; T = sum(int(m.sum()) for _, m in parts); off = 0
    for r, m in parts:
        idx = np.nonzero(m)[0]
        for l in r['d']['lamps']:
            a = track(l)[idx]
            x = lamp_info(dict(l, s=[row.tolist() for row in a]), b=r['d']['bounds']) if (a[:, 0] > 1e-3).any() else None
            if x is None or x['w'] <= 1e-4: continue
            x['src'] = l
            if x['mv'] > o.get('lamp_move', 1.0) or x['dv'] > 0.15: continue  # travels or sweeps
            if x['duty'] < 0.06 and x['duty'] * len(idx) < 3: continue        # a flash
            y = next((y for y in lamps if same_lamp(x, y)), None)
            if y is None:
                y = dict(x, full=np.zeros(T), seen=np.zeros(T, bool)); lamps.append(y)
            elif x['top'] > y['top']: y.update({k: x[k] for k in ('top', 'c', 'w', 'src', 'd')})
            y['mv'] = max(y['mv'], x['mv']); y['cv'] = max(y['cv'], x['cv'])
            y['full'][off:off + len(idx)] = a[:, 0]; y['seen'][off:off + len(idx)] = True
        off += len(idx)
    total = sum(l['w'] for l in lamps) or 1
    # switched lamps
    sw = []
    for l in lamps:
        u = np.clip(l['full'] / l['top'], 0, 1); l['u'] = u
        lo, hi = np.percentile(u, 5), np.percentile(u, 95)
        l['sw'] = (hi - lo > 0.35) and l['w'] > total * 0.01
        if l['sw']: sw.append(l)
        elif l['cv'] > 0.25 and l['w'] > total * 0.03: l['sw'] = True; sw.append(l)
    sw.sort(key=lambda l: -l['w'])
    groups = []
    for l in sw:
        for g in groups:
            h = g[0]['u']
            if np.abs(h - l['u']).mean() < 0.12 and l['cv'] < 0.25 and g[0]['cv'] < 0.25: g.append(l); break
        else: groups.append([l])
    groups.sort(key=lambda g: -sum(l['w'] for l in g))
    # when nearly everything switches together the base group follows it well enough
    if len(groups) == 1 and sum(l['w'] for l in groups[0]) > total * 0.8: groups = []
    groups = [g for g in groups if sum(l['w'] for l in g) > total * 0.03][:maxg]
    ref = [1.0]
    for k, g in enumerate(groups):
        for l in g: l['group'] = k + 1
        ref.append(round(float(np.mean([l['u'].mean() for l in g])), 3))
    out = []
    for l in lamps:
        rec = {k: v for k, v in l['src'].items() if k != 's'}
        i = l['top'] if l.get('group') else float(np.median(l['full'][l['full'] > 1e-3]))
        if not l.get('group') and l['sw'] and (l['full'] > 1e-3).mean() < 0.5: i = l['top']
        rec.update(i=round(i, 4), p=[round(float(v), 4) for v in l['p']], c=[round(float(v), 4) for v in l['c']], d=[round(float(v), 4) for v in l['d']], group=l.get('group', 0))
        if l['mv'] > 0.2: rec['tol'] = round(l['mv'] + 0.5, 2)
        if not l['seen'].all() or (l['full'] <= 1e-3).any(): rec['opt'] = 1
        for rule in o.get('lamps', []):
            if np.linalg.norm(np.subtract(rule['at'], l['p'])) < rule.get('r', 0.7): rec.update({k: v for k, v in rule.items() if k not in ('at', 'r')})
        if not rec.get('drop'): out.append(rec)
    return out, len(ref), ref


def thin(P, step, cap=400):
    P = np.array(P, float).reshape(-1, 3)
    if not len(P): return []
    _, idx = np.unique(np.round(P / step), axis=0, return_index=True)
    P = P[np.sort(idx)]
    if len(P) > cap: P = P[np.linspace(0, len(P) - 1, cap).astype(int)]
    return np.round(P, 2).tolist()


def typical(r, mask):
    """The frame that best stands for the frames in mask."""
    F = r['d']['frames']; idx = np.nonzero(mask)[0]
    names = sorted({k for f in F for k in f['th']})
    cols = [np.array([F[i]['th'].get(k, [0, 0])[j] for i in idx], float) for k in names for j in (0, 1)]
    cols += [track(l)[idx, 0] / max(track(l)[:, 0].max(), 1e-3) for l in r['d']['lamps']]
    for m in movers(r['d']):
        if m['size'] > 1 and not spinning(m):
            t = np.array([-1 if m['track'][i] is None else m['track'][i] for i in idx]); cols.append(t / max(np.abs(t).max(), 1))
    if not cols: return int(idx[min(1, len(idx) - 1)])
    X = np.array(cols).T; med = np.median(X, 0)
    dist = np.abs(X - med).sum(1) + np.arange(len(idx)) * 1e-3
    return int(idx[int(np.argmin(dist))])


def budget(minutes, two=False):
    k = float(np.clip(0.55 + 0.22 * minutes, 0.6, 1.5)) * (0.7 if two else 1)
    return dict(probes=int(7000 * k), texels=int(80000 * k))


def make_state(parts, o, work, name, cfg):
    r, mask = parts[0]
    f = typical(r, mask)
    if 't' in o: f = int(np.argmin([abs(x['t'] - o['t']) for x in r['d']['frames']]))
    idx = np.nonzero(mask)[0]; sl = slice(int(idx[0]), int(idx[-1]) + 1)
    skip, moving = list(o.get('skipMeshes', [])), list(o.get('moving', []))
    for m in movers(r['d'], sl):
        if spinning(m): continue
        if m['vis'] < 0.5 or m['span'] > max(4, m['size'] * 1.5): skip.append(m['key'])
        elif m['span'] > 0.25 or m['vis'] < 0.9: moving.append(m['key'])
    lamps, G, ref = plan_lamps(parts, o)
    where = [p for q, m in parts for fr, k in zip(q['d']['frames'], m) if k for p in fr['who']]
    cams = [fr['cam'] for q, m in parts for fr, k in zip(q['d']['frames'], m) if k]
    where += [fr['at'] for q, m in parts for fr, k in zip(q['d']['frames'], m) if k and not fr['who']]
    d = os.path.join(work, 'cap', name)
    job = dict(dir=d, ch=r['s']['ch'], sc=r['s']['sc'], t=r['d']['frames'][f]['t'], skip=skip, moving=moving, **o.get('capture', {}))
    plan = dict(lamps=lamps, groups=G, ref=ref, where=thin(where, 0.75), cams=thin(cams, 1.0, 200), cfg={**cfg, **o.get('cfg', {})}, scene=o.get('scene', {}))
    for k in ('bounds', 'surfBounds', 'fixed'):
        if k in o: plan[k] = o[k]
    return dict(job=job, plan=plan)


def slug(s): return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')


def build(scenes, work, only=None):
    O = load_over(); by = {}
    for s in scenes:
        if not wanted(O, s): continue
        if only and not re.search(only, f"{s['set']} {s['ch']}/{s['sc']}"): continue
        f = os.path.join(work, 'seen', f"{s['ch']}__{s['sc']}", 'seen.json')
        if not os.path.exists(f): print('no observation for', s['ch'], s['sc']); continue
        d = json.load(open(f))
        if not d.get('live'): print('renderer bakes nothing in', s['ch'], s['sc']); continue
        by.setdefault(s['set'], []).append(scene_record(s, d, over_for(O, s)))
    out = []
    for sid in sorted(by, key=lambda k: -USAGE.get(k, 0.3)):
        recs = by[sid]; tot = sum(r['n'] for r in recs); names = set()
        for g in cluster(recs):
            h = g[0]; o = h['o']
            share = sum(r['n'] for r in g) / tot
            minutes = USAGE.get(sid, 0.3) * share
            tag = h['s']['key'].replace('=true', '') if h['s']['key'] else ''
            name = o.get('name') or (sid + ('-' + slug(tag) if tag else ''))
            if name in names: name = f"{sid}-{slug(h['s']['ch'] + '-' + h['s']['sc'])}"
            names.add(name)
            cfg = budget(minutes * o.get('weight', 1), h['tr'] is not None)
            e = dict(name=name, set=sid, sig=h['d']['sig'], minutes=round(minutes, 2), look=o.get('look', {}), extra={},
                     entry=dict(file=name + '.bin', key=h['s']['key'], keys=sorted({r['s']['key'] for r in g}), opts=h['s']['opts'], look=h['d']['look'], scenes=[r['id'] for r in g]))
            if o.get('trim'): e['extra']['trim'] = o['trim']
            if h['tr'] is None:
                e['states'] = [make_state([(r, np.ones(r['n'], bool)) for r in g], o, work, name, cfg)]
            else:
                dr, u = h['tr']
                a, b = u < 0.08, u > 0.92
                if a.sum() == 0: a = u <= u.min() + 0.05
                if b.sum() == 0: b = u >= u.max() - 0.05
                o2 = {k: v for k, v in o.items() if k != 't'}
                e['states'] = [make_state([(h, a)], o2, work, name + '.a', cfg), make_state([(h, b)], o2, work, name + '.b', cfg)]
                e['extra']['blend'] = {k: (round(v, 3) if isinstance(v, float) else v) for k, v in dr.items()}
            out.append(e)
    return out
