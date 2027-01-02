#!/usr/bin/env python3
"""Fits exposure and grade (games/shrek/gfx/grade.js) against measured film frames.

  fit.py film  SURVEY REF            print the FILM table: luma percentiles and colour of the film seconds each mood covers
  fit.py check SURVEY [--v]          compare a survey with the film, per mood
  fit.py fit   SURVEY [--out DIR]    replay the grade offline on the survey's HDR dumps and print trims per mood

SURVEY is written by `node tests/shrek/gfx/survey.mjs shots.json SURVEY --hdr`. REF holds film frames named 000123.jpg.
Only numbers leave this tool; no film pixels enter the game. Needs numpy and Pillow.
"""
import argparse, collections, glob, json, os, subprocess, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
GRADE = os.path.join(HERE, '../../../games/shrek/gfx/grade.js')
W = np.array([.299, .587, .114]); LW = np.array([.2126, .7152, .0722])
AI = np.array([[.59719, .35458, .04823], [.076, .90834, .01566], [.0284, .13383, .83777]])
AO = np.array([[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]])


def load(p, bars=False):
    im = Image.open(p); im.draft('RGB', (320, 180)); im = im.convert('RGB')
    if bars: b = int(im.height * .09); im = im.crop((0, b, im.width, im.height - b))
    return np.asarray(im.resize((128, 72), Image.BILINEAR), np.float64) / 255


def stats(a):
    a = a.reshape(-1, 3); L = a @ W; q = np.percentile(L, [10, 50, 90, 98])
    mx, mn = a.max(1), a.min(1)
    def band(lo, hi):
        s = a[(L >= lo) & (L <= hi)]
        s = (s.mean(0) if len(s) else a.mean(0)) + .01
        return [s[0] / s[1], s[2] / s[1]]
    m = a.mean(0) + 1e-3
    return dict(q=q[:3] * 255, lo=band(q[0], q[1]), hi=band(q[1], q[3]), c=[m[0] / m[1], m[2] / m[1]], sat=float(((mx - mn) / np.maximum(mx, 1e-4)).mean()))


def agg(S): return {k: np.median([s[k] for s in S], axis=0) for k in S[0]}
def fmt(o): return '%3d %3d %3d  %.2f/%.2f  lo %.2f/%.2f hi %.2f/%.2f sat %.2f' % (*o['q'], *o['c'], *o['lo'], *o['hi'], o['sat'])


def config():
    js = f"import({json.dumps(os.path.abspath(GRADE))}).then(g=>console.log(JSON.stringify({{FILM:g.FILM,FIT:g.FIT,TRIM:g.TRIM}})))"
    return json.loads(subprocess.check_output(['node', '-e', js]))


def shots(d, hdr=False):
    out = []
    for p in sorted(glob.glob(d + '/*.json')):
        m = json.load(open(p)); m['jpg'] = p[:-5] + '.jpg'
        if hdr:
            m['px'] = np.fromfile(p[:-5] + '.f16', np.float16).astype(np.float64).reshape(72, 128, 4)[::-1, :, :3]
            m['M'] = np.array(m['meter']).reshape(16, 16, 4)
        out.append(m)
    return out


def by_mood(S):
    G = collections.defaultdict(list)
    for m in S: G[m['light']].append(m)
    return dict(sorted(G.items()))


# ------------------------------------------------------------------ replica of post.js
def aces(c):
    v = (c / .6) @ AI.T
    return np.clip(((v * (v + .0245786) - .000090537) / (v * (.983729 * v + .432951) + .238081)) @ AO.T, 0, 1)

def scene_of(d, c=1.):
    y = np.clip(d, .004, .97) ** 2.2; A = 1 - .983729 * y; B = .0245786 - .432951 * y; C = -(.000090537 + .238081 * y)
    return .18 * (((-B + np.sqrt(B * B - 4 * A * C)) / (2 * A) * .6) / .18) ** (1 / c)

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def bend(e, s0, s1):
    a = np.abs(e); r = 3.
    return e + np.sign(e) * (np.where(e < 0, s0, s1) - 1) * np.where(a < r, a, r + (a - r) / (1 + np.maximum(a - r, 0) * .5))

_y, _x = np.mgrid[0:72, 0:128]; VR = ss(.35, 1.05, np.hypot((_x + .5) / 128 - .5, ((_y + .5) / 72 - .5) * .85) * 1.25)
TUNE = dict(play=.85, bias=.16, spread=.85, chroma=.6, tint=.45, trust=.8, close=.7, burst=.25)
LIM = dict(lo=(.85, 1.5), hi=(.78, 1.2), sat=(.85, 1.3), reach=1.2)


def meter(m):
    if 'Q' in m: return
    y = (np.arange(16) + .5) / 16; k = (y >= .09) & (y <= .91) if m['bars'] else np.ones(16, bool)
    C = m['M'][k].reshape(-1, 4); q = np.percentile(C[:, 0], [10, 50, 90], method='inverted_cdf')
    c = C[:, 1:]; n = c / np.maximum(c @ LW, 1e-4)[:, None]
    a = n[(C[:, 0] >= q[0]) & (C[:, 0] <= q[1])].sum(0); b = (n * np.sqrt(2 ** C[:, 0])[:, None])[(C[:, 0] > q[1]) & (C[:, 0] <= q[2] + 1.5)].sum(0)
    f = lambda v: np.log2(np.maximum(v, 1e-5)[[0, 2]] / max(v[1], 1e-5))
    m['Q'], m['C0'], m['C1'] = q, f(a), f(b)
    s = c[C[:, 0] >= q[0]]; m['S'] = max(((s.max(1) - s.min(1)) / np.maximum(s.max(1), 1e-5)).mean() * .94 - .055, .05)


def render(m, F=None, P=None, T=TUNE, free=False):
    ev0 = m['exp'][0] - m['exp'][2]; con = m['g'][2]; ev = 0.; fit = None; sat = 1.
    if F and P:
        meter(m); q = m['Q']; cine = 1. if (m['cine'] or m['bars']) else 0.; k = T['play'] + (1 - T['play']) * cine
        tq = P.get('q', F['q']); lo, mid, hi = [np.log2(scene_of(v / 255, con)) for v in tq]
        want = mid + P.get('lift', 0); want = max(want, np.log2(scene_of(P.get('floor', 0) / 255, con))) * (1 - cine) + want * cine + T['bias']
        ex = ev0 + np.log2(m['exposure'])
        have = q[1] + .35 * np.clip(q[2] - (hi - mid) * T['spread'] - q[1], -LIM['reach'], LIM['reach']) + ex
        ev = np.clip((want - have) * P['pull'] * k, P['ev'][0], P['ev'][1])
        if free: return ev / k
        tr = T['trust']
        if m.get('heads'): tr *= T['close'] + (1 - T['close']) * np.clip((m['heads'] - 2.5) / 4, 0, 1)
        hold = m.get('burst', 0) * P.get('hold', 1); tr *= 1 + (T['burst'] - 1) * hold
        ev = P.get('trim', 0) * k * (1 - tr) + ev * tr; half = .3 + .7 * tr
        t = P['tone'] * k * half
        s0 = np.clip(1 + ((mid - lo) * T['spread'] / max(q[1] - q[0], .3) - 1) * t, *LIM['lo'])
        s1 = np.clip(1 + ((hi - mid) * T['spread'] / max(q[2] - q[1], .3) - 1) * t, *LIM['hi']); s1 += (max(s1, 1) - s1) * hold
        def gains(have, r):
            d = np.clip((np.log2(r) * 2.2 * T['chroma'] - have) * P['tint'] * k * half, -T['tint'], T['tint']); g = np.array([2 ** d[0], 1, 2 ** d[1]]); return g / (g @ LW)
        fit = (q[1] + ex + ev, s0, s1, gains(m['C0'], P.get('lo', F['lo'])), gains(m['C1'], P.get('hi', F['hi'])))
        sat = np.clip((P.get('vivid', F['sat']) / m['S']) ** (P.get('vib', .8) * k * half), *LIM['sat']); sat = P.get('sat', 1.) * (sat + (max(sat, 1) - sat) * hold)
    c = m['px'] * m['g'][0] * 2 ** (ev0 + ev) * np.array(m['gain'])
    if fit:
        e = np.log2(np.maximum(c @ LW, 1e-6)) - fit[0]
        c = c * (2 ** (bend(e, fit[1], fit[2]) - e))[..., None]; t = ss(-1.5, 1.5, e)[..., None]; c = c * (fit[3] * (1 - t) + fit[4] * t)
    l = (c @ LW)[..., None]; c = np.maximum(l + (c - l) * m['g'][1] * sat, 0); c = .18 * (c / .18 + 1e-6) ** con
    c = aces(c * (1 - m['vig'] * VR)[..., None]); c = (c + np.array(m['lift']) * (P.get('black', 1.) if fit else 1.) * (1 - c)) ** (1 / 2.2)
    return (c[6:-6] if m['bars'] else c), ev


def err(a, F):
    return [abs(np.log2((a['q'][i] + 4) / (F['q'][i] + 4))) for i in range(3)] + [abs(np.log(a['lo'][i] / F['lo'][i])) + abs(np.log(a['hi'][i] / F['hi'][i])) for i in range(2)] + [abs(a['sat'] - F['sat'])]


def report(rows):
    print('mean error  p10 %.2f  p50 %.2f  p90 %.2f stops   r %.2f  b %.2f  sat %.3f' % tuple(np.mean(rows, 0)))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('survey'); ap.add_argument('ref', nargs='?'); ap.add_argument('--v', action='store_true'); ap.add_argument('--out')
    A = ap.parse_args()
    if A.cmd == 'film':
        for mood, S in by_mood(shots(A.survey)).items():
            ts = set()
            for m in S:
                r, f = m['ref'], m.get('film') or []
                a, b = f if len(f) == 2 and f[0] - 5 <= r <= f[1] + 5 else (r - 6, r + 6)
                n = max(1, int((b - a) / 2)); ts |= {int(a + (b - a) * (i + .5) / n) for i in range(n)}
            ts = sorted(ts); ts = ts[::max(1, len(ts) // 60)]
            M = [s for s in (stats(load(f'{A.ref}/{t:06d}.jpg')) for t in ts) if s['q'][2] > 12]
            if not M: continue
            o = agg(M); c = lambda v: '[%.2f, %.2f]' % tuple(np.clip(v, .4, 1.8))
            print(f"  {mood}: {{ q: [{o['q'][0]:.0f}, {o['q'][1]:.0f}, {o['q'][2]:.0f}], lo: {c(o['lo'])}, hi: {c(o['hi'])}, sat: {o['sat']:.2f} }},")
        return
    cfg = config(); FILM, FIT = cfg['FILM'], cfg['FIT']; rows = []
    if A.cmd == 'check':
        for mood, S in by_mood(shots(A.survey)).items():
            if mood not in FILM: continue
            M = [stats(load(m['jpg'], m['bars'])) for m in S]; a = agg(M); rows.append(err(a, FILM[mood]))
            if A.v:
                for m, s in zip(S, M): print(f"    {m['id']:14s} {fmt(s)}")
            print(f'{mood:15s} {fmt(a)}\n{"film":15s} {fmt({**FILM[mood], "c": (0, 0)})}')
        report(rows); return
    G = by_mood(shots(A.survey, True)); before = []; trims = {}
    if A.out: os.makedirs(A.out, exist_ok=True)
    for mood, S in G.items():
        if mood not in FILM or mood not in FIT: continue
        F, P = FILM[mood], dict(FIT[mood])
        run = lambda P: agg([stats(render(m, F, P)[0]) for m in S])
        b = agg([stats(render(m)[0]) for m in S]); before.append(err(b, F))
        # a mood seen in few shots keeps a cautious prior
        P['trim'] = round(float(np.clip(np.median([render(m, F, P, free=True) for m in S if not m.get('burst')] or [0]) * len(S) / (len(S) + 1), -1., .4)), 2); trims[mood] = P['trim']; a = run(P)
        rows.append(err(a, F)); evs = [render(m, F, P)[1] for m in S]
        print(f"{mood}: trim {P['trim']:+.2f} ev {np.mean(evs):+.2f} [{min(evs):+.2f},{max(evs):+.2f}]\n  was  {fmt(b)}\n  now  {fmt(a)}\n  film {fmt({**F, 'c': (0, 0)})}")
        if A.out:
            for m in S: Image.fromarray((np.clip(render(m, F, P)[0], 0, 1) * 255).astype(np.uint8)).save(f"{A.out}/{m['id']}.png")
    print('before', end=' '); report(before); print('after ', end=' '); report(rows)
    print('export const TRIM = { ' + ', '.join(f'{k}: {v:g}' for k, v in trims.items()) + ' };')


if __name__ == '__main__': main()
