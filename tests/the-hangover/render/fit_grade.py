"""Fits per-look grade corrections to measured reference frames and writes js/render/gradefit.js.

  node dump_grade.mjs shots.json /tmp/dump
  python3 fit_grade.py /tmp/dump targets.json --out ../../../games/the-hangover/js/render/gradefit.js \
      [--preview dir] [--trim look:ev=0.1]

Places own their exposure, ambient and balance, so the corrections are small and anything already close is left alone.

<dump dir> holds <id>.f32 (160x90 linear RGB, bottom row first) and <id>.json written by dump_grade.mjs.
targets.json maps each shot id to [p10, p50, p90, r/g, b/g, sat] measured on its reference frame.
Only these six numbers per frame are used. Leave out shots whose reference shows something else."""
import sys, os, json, glob, argparse
import numpy as np

W, H = 160, 90
I = np.array([[0.59719, 0.35458, 0.04823], [0.07600, 0.90834, 0.01566], [0.02840, 0.13383, 0.83777]])
O = np.array([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]])
LW = np.array([0.2126, 0.7152, 0.0722])
lum = lambda c: (c * LW).sum(-1, keepdims=True)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
yy, xx = np.mgrid[0:H, 0:W]; VIG = (((xx + .5) / W - .5) * (1 + (W / H - 1) * .5)) ** 2 + ((yy + .5) / H - .5) ** 2


def load(d, i):
    m = json.load(open(f'{d}/{i}.json')); m['id'] = i
    m['img'] = np.fromfile(f'{d}/{i}.f32', np.float32).reshape(H, W, 3)[::-1].astype(float)
    return m


def aces(x):
    x = (x / 0.6) @ I.T; x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081); return np.clip(x @ O.T, 0, 1)


def srgb(c): return np.where(c >= 0.0031308, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - 0.055, c * 12.92)


NEUTRAL = dict(ev=0., r=0., b=0., sat=1., slope=1., toe=0.)


def render(m, f=NEUTRAL):
    """The final pass of post.js without lens effects."""
    U = m['U']; c = m['img']
    key, amt, _, dn = m['adapt']; up, bal = m['adapt2'][:2]
    e = np.clip((np.log2(key) - m['E'][1]) * amt, -dn, up)
    b = np.array(m['E'][2:4], float)
    w = np.array([2 ** b[0], 1, 2 ** b[1]]); w /= (w * LW).sum()
    g = np.array([2 ** f['r'], 1, 2 ** f['b']]); g /= (g * LW).sum()
    ex = U['uExp'] * 2 ** f['ev']
    c = c * ex * 2 ** e * np.array(U['uTint']) * g * w
    wm = U['uFx2'][2]
    if wm: c = c * (1 + (np.array([1.18, 1, .8] if wm > 0 else [.84, .98, 1.2]) - 1) * min(abs(wm), 1.5))
    toe = max(U['uTone'][0] + f['toe'], 0); sh = U['uTone'][1]; slope = U['uTone'][2] * f['slope']
    y = np.maximum(lum(c), 1e-5); pv = np.clip(key * ex, .03, .4)
    k = np.clip((y / pv) ** (slope - 1), .7, 1.6); t = np.clip(y * k / pv, .02, 1)
    c = c * np.maximum(k * t ** (toe * (1 - t * .5)), .65)
    c = aces(c); l = lum(c)
    c = np.maximum(l + (c - l) * (U['uSat'] * f['sat'] * (1 - U['uFx'][1]) * (1 - sh * ss(.35, 1, l))), 0)
    c = srgb(c); l = lum(c)
    c = c + np.array(U['uShad']) * (1 - ss(0, .5, l)) + np.array(U['uHigh']) * ss(.4, 1, l)
    c = c * np.array(U['uGain']) + np.array(U['uLift']) * (1 - c)
    c = np.maximum(c, 0) ** (1 / np.array(U['uGamma']))
    bl = U['uBlack']
    if bl > 0: c = np.maximum(c - bl, 0) / (1 - bl)
    elif bl < 0: c = c * (1 + bl) - bl
    c = np.clip(c, 0, 1); k = U['uCon']
    c = c + (c * c * (3 - 2 * c) - c) * np.clip((k - 1) * 2.5, 0, 1) if k >= 1 else .5 + (c - .5) * k
    return np.clip(c * (1 - np.clip(m.get('vig', VIG) * U['uVig'] * 1.3, 0, .9))[..., None], 0, 1)


def stats(c):
    c = np.round(c * 255)
    L = c @ np.array([.299, .587, .114]); r, g, b = c.reshape(-1, 3).mean(0)
    mx, mn = c.max(-1), c.min(-1); s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0).mean()
    return np.array([*np.percentile(L, [10, 50, 90]), r / max(g, 1), b / max(g, 1), s])


LIM = dict(ev=(-.3, .3), r=(-.1, .1), b=(-.1, .1), sat=(.9, 1.12), slope=(.94, 1.08), toe=(-.03, .06))
REG = dict(ev=.25, r=.1, b=.1, sat=.1, slope=.08, toe=.06)
# Differences this small are left alone.
DEAD = np.array([6, 10, 18, .05, .05, .05])
SCALE = np.array([10, 14, 24, .07, .07, .07])
# Each stage moves its own controls against its own measurements, so that a colour cast is never bought for saturation.
STAGES = [(('ev', 'slope', 'toe'), 'tone'), (('r', 'b'), 'hue'), (('sat',), 'sat'), (('ev', 'slope', 'toe'), 'tone')]


def loss(ms, T, f, prior, what):
    S = np.array([stats(render(m, f)) for m in ms]); d = S.mean(0) - T.mean(0)
    e = (np.sign(d) * np.maximum(np.abs(d) - DEAD, 0) / SCALE) ** 2
    if what == 'tone':
        e = e[:3].sum()
        # nothing may be pushed into the dark
        was = np.array([m['was'] for m in ms])
        e += 2 * (np.maximum(0, np.minimum(was[:, 1], 20) - S[:, 1]) / 2).max() ** 2 + 2 * (np.maximum(0, np.minimum(was[:, 0], 8) - S[:, 0]) / 1.5).max() ** 2
    elif what == 'hue': e = e[3:5].sum() + ((f['r'] + f['b']) / .15) ** 2
    else: e = e[5]
    return e + prior * sum(((f[k] - NEUTRAL[k]) / s) ** 2 for k, s in REG.items())


def fit(ms, T):
    prior = 1.0 / np.sqrt(len(ms))
    for m in ms: m['was'] = stats(render(m))
    f = dict(NEUTRAL)
    for keys, what in STAGES:
        best = loss(ms, T, f, prior, what)
        step = dict(ev=.1, r=.04, b=.04, sat=.04, slope=.03, toe=.02)
        for _ in range(3):
            for _ in range(5):
                moved = False
                for k in keys:
                    for sg in (1, -1):
                        g = dict(f); g[k] = float(np.clip(f[k] + sg * step[k], *LIM[k]))
                        if g[k] == f[k]: continue
                        v = loss(ms, T, g, prior, what)
                        if v < best - 1e-3: f, best, moved = g, v, True; break
                if not moved: break
            step = {k: v / 2 for k, v in step.items()}
    return f


def job(a):
    k, ms, T = a
    small = [dict(m, img=m['img'][::2, ::2], vig=VIG[::2, ::2]) for m in ms]
    return k, fit(small, T)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('dump'); ap.add_argument('targets'); ap.add_argument('--out'); ap.add_argument('--preview'); ap.add_argument('--keep', type=float, default=.8)
    ap.add_argument('--trim', action='append', default=[], help='look:key=value,key=value hand corrections after judging frames')
    A = ap.parse_args(); T = json.load(open(A.targets))
    G = {}
    for p in sorted(glob.glob(A.dump + '/*.json')):
        i = os.path.basename(p)[:-5]
        if i in T: m = load(A.dump, i); G.setdefault(m['look'], []).append(m)
    from multiprocessing import Pool
    with Pool(4) as P: R = dict(P.map(job, [(k, ms, np.array([T[m['id']] for m in ms])) for k, ms in G.items()]))
    out = {}
    fmt = lambda v: ' '.join(f'{x:5.0f}' if j < 3 else f'{x:.2f}' for j, x in enumerate(v))
    for k, f in sorted(R.items()):
        keep = A.keep * (0.6 if len(G[k]) < 2 else 1)
        f = {n: NEUTRAL[n] + (v - NEUTRAL[n]) * keep for n, v in f.items()}; out[k] = f
        for t in A.trim:
            n, kv = t.split(':')
            if n == k: f.update({a: float(b) for a, b in (x.split('=') for x in kv.split(','))})
        ms = G[k]
        print(f"{k:14s} {len(ms)} ref {fmt(np.mean([T[m['id']] for m in ms], 0))} | was {fmt(np.mean([stats(render(m)) for m in ms], 0))} | now {fmt(np.mean([stats(render(m, f)) for m in ms], 0))}  " + ' '.join(f'{n}={v:.2f}' for n, v in f.items()))
        if A.preview:
            from PIL import Image
            os.makedirs(A.preview, exist_ok=True)
            for m in ms: Image.fromarray((render(m, f) * 255 + .5).astype(np.uint8)).save(f"{A.preview}/{m['id']}.png")
    if A.out:
        with open(A.out, 'w') as o:
            o.write('// Gentle per-look grade corrections fitted to measured reference frames by tests/the-hangover/render/fit_grade.py.\n')
            o.write('// ev in stops; r, b in stops of gain against green; sat multiplies; slope is contrast in scene light; toe adds to the look\'s.\n')
            o.write('export const GRADE_FIT = {\n')
            for k, f in sorted(out.items()):
                if all(abs(v - NEUTRAL[n]) < .005 for n, v in f.items()): continue
                o.write(f"  {k}: {{ " + ', '.join(f'{n}: {v:.2f}' for n, v in f.items()) + ' },\n')
            o.write('};\n')
