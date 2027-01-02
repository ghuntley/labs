"""Fit per-look exposure and colour corrections from captured frames and their reference frames.

    python3 tests/the-matrix/gfx/fit_looks.py pairs.json [--share 0.7] [--base current.json] [--out fit.json]

pairs.json: [{"look": "lobby", "game": "shot.jpg", "ref": "frame.jpg", "bars": true, "play": false}, ...]
Optional per pair, read from the renderer (R.sys.post): "meter" (log2 level of the frame's body
before correction), "took" (stops the correction took) and "key".
Prints a table for games/the-matrix/gfx/lookfit.js. With --base (the table the frames were
captured with, as JSON) and "took" on each pair the result refines those values, so the fit can be
repeated as sets change.
Only measurements leave this script.
"""
import argparse, json, math
from collections import defaultdict
import numpy as np
from PIL import Image

W = np.array([.2126, .7152, .0722], np.float32)
# Response of the renderer's tone curve at contrast 1.15: log2 exposed light -> display grey (0..255).
CURVE = np.array([(-11, 0), (-9, 0.4), (-8, 1.7), (-7, 4.5), (-6, 11), (-5, 25), (-4, 52), (-3.5, 70), (-3, 93), (-2.5, 117),
                  (-2, 140), (-1.5, 162), (-1, 181), (-0.5, 197), (0, 211), (1, 231), (2, 244), (3, 250), (5, 255)], np.float32)
METER = 0.08  # the meter sees frames before vignette and grade
GAP = 1.3     # usual distance between the median and the 85th percentile, in stops


def load(p, bars=False):
    im = Image.open(p).convert('RGB')
    if bars:
        w, h = im.size; c = int(h * 0.105); im = im.crop((0, c, w, h - c))
    return np.asarray(im.resize((160, 80), Image.BILINEAR)).astype(np.float32) / 255


def stops(v):
    return np.interp(np.asarray(v) * 255, CURVE[:, 1], CURVE[:, 0])


def grey(e):
    return np.interp(e, CURVE[:, 0], CURVE[:, 1]) / 255


def stats(A):
    L = A @ W
    cells = stops(L).reshape(16, 5, 16, 10).mean((1, 3)).ravel()
    m, p = np.percentile(cells, [50, 85])
    flat = A.reshape(-1, 3); lf = L.ravel(); o = np.argsort(lf); n = len(o)
    tone, at = [], []
    for a, b in ((0.1, 0.4), (0.4, 0.8), (0.8, 0.98)):
        s = o[int(a * n):int(b * n)]; c = flat[s].mean(0) + 0.006
        tone.append((c[0] / c[1], c[2] / c[1])); at.append(float(lf[s].mean()))
    mx, mn = A.max(-1), A.min(-1)
    s = (mx - mn) / np.maximum(mx, 1e-3)
    sel = L > 0.06
    return dict(body=float(m * 0.5 + (p - GAP) * 0.5) + METER,
                tone=np.array(tone), at=np.array(at), sat=float(s[sel].mean() if sel.sum() > 50 else s.mean()))


def fit(rows, share, prior, base):
    n = len(rows); trust = n / (n + 1.0)
    med = lambda f, R=rows: float(np.median([f(*r[:2]) for r in R]))
    c = lambda v, a: max(-a, min(a, v))
    cine = [r for r in rows if not r[2]] or rows
    keys = [g['key'] for g, _, _ in rows if g.get('key')]
    key = (base or {}).get('key') or (float(np.median(keys)) if keys else None)
    # where each frame would sit uncorrected, in the meter's terms and at the look's usual key
    def own(g): return g['meter'] - (0.4 * c(math.log2(g['key'] / key), 2) if key and g.get('key') else 0)
    g = med(lambda g, r: own(g), cine)
    d = c(med(lambda g, r: r['body'] - g['body'] - g['took']), 2.2)
    d = (d * n + prior) / (n + 1.0)
    # the stage closes 85% of the gap, so aim a little beyond
    level = max(-6.0, min(-2.2, g + d * share / 0.85))
    k = share * 0.6 * trust
    sat = med(lambda g, r: math.log(max(r['sat'], .05) / max(g['sat'], .05)))
    dt = np.median([np.log(r['tone'] / g['tone']) for g, r, _ in rows], 0)
    dt = 0.55 * dt + 0.45 * dt.mean(0)  # bands lean on one another
    tone = np.exp(np.clip(dt * k, -0.16, 0.16))
    at = np.median([g['at'] for g, _, _ in rows], 0)
    took = med(lambda g, r: g['took'])
    at = grey(stops(at) + (level - g) * 0.85 + took)
    b = base or {}
    if 'tone' in b:
        tone = np.clip(tone * np.array(b['tone']), 0.82, 1.2); at = np.array(b['at'])
    else:
        at = np.clip(at, 0.03, 0.8); at[1] = max(at[1], at[0] + 0.06); at[2] = max(at[2], at[1] + 0.12)
    out = dict(level=round(level, 2))
    if key: out['key'] = round(key, 3)
    out.update(sat=round(max(0.9, min(1.18, b.get('sat', 1) * math.exp(c(sat * k * 1.3, 0.15)))), 3),
               tone=[[round(float(x), 3) for x in t] for t in tone], at=[round(float(x), 3) for x in at])
    for name, v in b.items():
        out.setdefault(name, v)
    return out


def js(v):
    if isinstance(v, dict): return '{ ' + ', '.join(f'{k}: {js(x)}' for k, x in v.items()) + ' }'
    if isinstance(v, list): return '[' + ', '.join(js(x) for x in v) + ']'
    return f'{v:g}' if isinstance(v, (int, float)) else json.dumps(v)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('pairs'); ap.add_argument('--share', type=float, default=0.6)
    ap.add_argument('--prior', type=float, default=-1.0); ap.add_argument('--base'); ap.add_argument('--out'); A = ap.parse_args()
    base = json.load(open(A.base)) if A.base else {}
    G = defaultdict(list)
    for p in json.load(open(A.pairs)):
        g = stats(load(p['game'], p.get('bars')))
        g.update(took=float(p.get('took', 0)), key=p.get('key'))
        g['meter'] = float(p['meter']) if 'meter' in p else g['body'] + g['took']
        G[p['look']].append((g, stats(load(p['ref'])), bool(p.get('play'))))
    out = dict(base)
    for look, rows in sorted(G.items()):
        out[look] = fit(rows, A.share, 0 if A.base else A.prior, base.get(look))
    for look, o in sorted(out.items()):
        print(f"  '{look}': {js(o)},")
    if A.out: json.dump(out, open(A.out, 'w'), indent=1)


if __name__ == '__main__':
    main()
