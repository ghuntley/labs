#!/usr/bin/env python3
"""Builds the fx flipbooks.
    python3 py/fx/build.py [id ...] [--out DIR] [--preview] [--only-preview]
Work files go to $FX_WORK (default /tmp/kit/work/fx). Output defaults to /tmp/kit/lib/fx.
Needs g++ with OpenMP, numpy, scipy, opencv, pillow; OpenEXR for Unity sources; Blender or
openvdb for VDB sources; bsdtar for .rar.
"""
import argparse, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fxlib import *
from sims import SIMS

RECIPES = {}
def recipe(f): RECIPES[f.__name__] = f; return f


def pick(name, idx):
    fs = vdb(name); return [fs[min(i, len(fs) - 1)] for i in idx]


def round_fade(shape, c, r, soft=0.25):
    yy, xx = np.mgrid[0:shape[0], 0:shape[1]]
    return sstep(r, r * (1 - soft), np.hypot(xx - c[0], yy - c[1])).astype(np.float32)


def pad(frames, o, p):
    return [np.pad(f, ((p, p), (p, p), (0, 0))) for f in frames], (o[0] + p, o[1] + p)


def foot(frames, thr=0.25, ch=E):
    """Centre of the base and height of the mean body."""
    m = np.mean([f[..., ch] for f in frames], 0); b = extent(m > thr, 1.0)
    low = m[int(b[3] - (b[3] - b[1]) * 0.3):int(b[3])]
    cx = (low.sum(0) * np.arange(m.shape[1])).sum() / low.sum()
    return (float(cx), float(b[3])), float(b[3] - b[1])


def fire_only(e):
    f = blank(*e.shape); f[..., E] = e; return f


# ------------------------------------------------------------------ fire
@recipe
def fire_loop():
    n, X = 40, 10
    idx = [30 + 2 * i for i in range(n + X)]
    look = 'cx=80 cy=6 cz=-80 ppv=3 pitch=8 yaw=30 tg=0 fg=3 ext=0 emit=0.12 pow=2.2 fext=0.06 sheet=0.25 iso=0.55 sw=0.8 h0=0.3 h1=1.4 ab=0.05 sy=1.3 sx=0.9 sz=0.9'
    fr, o = render(pick('campfire', idx), look, only='flame', drift=0.1)
    es = [f[..., E] for f in fr]; g = 0.95 / np.median([level(e) for e in es[::4]])
    fr = make_loop([fire_only(punch(e * g, 0.45, 7)) for e in es], n, morph=False, keep=0.35)
    org, h = foot(fr)
    return Seq('fire_loop', fr, (org[0], org[1] - h * 0.04), h / 2, 'fire', anchor=True, fps=20, px=100, cover=0.75, source='campfire', sizeM=0.9, budget=1.8, trim=0.6)


@recipe
def fire_small():
    n, X = 32, 8
    es = [exr('SmallFlame01-temperature', 200 + 2 * i)[..., 0] for i in range(n + X)]
    g = 0.9 / np.median([level(e) for e in es[::4]])
    fr = make_loop([fire_only(punch(e * g, 0.3, 5)) for e in es], n, morph=False, keep=0.35)
    org, h = foot(fr, 0.2)
    return Seq('fire_small', fr, (org[0], org[1] - 2), h / 2, 'fire', anchor=True, fps=20, px=110, cover=0.7, source='SmallFlame01-temperature', sizeM=0.4, budget=0.8)


GAS = 'cx=128 cy=0 cz=-128 ppv=1.6 tg=0 fg=4 ext=0 emit=0.03 pow=2 sheet=1 iso=0.18 ab=0.12 tk=0.12 tail=4 cap=8 sw=0.6 h0=0.2 h1=3 hp=1.7 hmax=3 var=0.8 rimv=0.6 halo=0.03 rag=0.6'


@recipe
def fireball():
    idx = keyed([(8, 0), (24, 8), (50, 10), (72, 6)])
    fr, o = render(pick('gas', idx), GAS + ' pitch=60 yaw=40 ycut=20 ysoft=40', only='flame,heat', drift=0.08)
    es = [f[..., E] for f in fr]; g = expose(es, 0.9, 0.6, lim=(0.6, 2.2)); out = []
    for k, e in enumerate(es):
        u = k / (len(es) - 1); die = sstep(0.65, 1.0, u)
        out.append(fire_only(np.maximum(punch(e * g[k], 0.6, 8) - die * 1.2, 0) * (1 - die * 0.7)))
    ref = out[10][..., E] > 0.25
    return Seq('fireball', out, centroid(ref.astype(float)), radius(ref) * 1.1, 'fire', t=times(idx), px=90, cover=0.85, source='gas', sizeM=2, budget=0.9).recentre()


# ------------------------------------------------------------------ explosions
GROUND = ('cx=140 cy=0 cz=-150 ppv=2 pitch=6 yaw=20 tg=0 fg=0.5 dcut=0.01 ext=1.1 dpow=0.85 lext=1.3 sharpen=0.8 clear=0.7 clearAt=1.0 '
          'emit=0.1 pow=3.2 fext=0.04 sheet=0.35 iso=0.6 ab=0.06 tk=0.1 tail=4 cap=8 sw=0.6 h0=0.2 h1=0.8 hp=1.5 hmax=3 var=0.8 rimv=0.6 sblur=1 rag=0.5 glow=5 glowR=10')


def blast_frames(fr, idx, target, burn_end, glow=1.0, thick=1.0, follow=0.5):
    g = expose([f[..., E] for f in fr], target, follow, q=60, lim=(0.5, 2.5))
    gl = max(np.percentile(f[..., G], 99.5) for f in fr[::3]) or 1
    n = len(fr); S = fr[0].shape[0] / 500
    for k, f in enumerate(fr):
        i = idx[k]; u = k / (n - 1); live = 1 - sstep(burn_end * 0.8, burn_end * 1.25, i)
        e = punch(f[..., E] * g[k], 0.5, 8 * S) * live * (1 + 0.5 * (1 - sstep(idx[0], idx[0] + 10, i)))
        f[..., E] = e + np.minimum(f[..., G] / gl, 1.5) * 0.35 * glow * live
        f[..., A] = thicken(f[..., A], 1 + thick * sstep(burn_end, idx[-1], i)) * (1 - 0.3 * sstep(0.85, 1, u))
    return norm_light(fr, 99, 1.0)


@recipe
def explosion():
    idx = keyed([(6, 0), (16, 6), (40, 10), (70, 8), (140, 8)])
    fr, o = render(pick('ground', idx), GROUND, drift=0.05)
    fr = blast_frames(fr, idx, 1.15, 68, thick=1.5)
    ref = fr[min(range(len(idx)), key=lambda k: abs(idx[k] - 30))]
    b = extent(content(ref)); c = centroid(ref[..., A] + ref[..., E])
    return Seq('explosion', fr, (c[0], o[1]), (b[2] - b[0]) / 2, 'blast', t=times(idx), anchor=True, px=150, even=0.7, tail=0.7, cover=0.8,
               source='ground', sizeM=4, budget=2.6, maxpx=384, meta={'burn': round((60 - idx[0]) / (idx[-1] - idx[0]), 3)})


def unbg(f):
    bg = f[2, 2, :3].copy(); a = f[..., 3]
    return np.maximum(f[..., :3] - bg * (1 - a[..., None]), 0), a


@recipe
def explosion_air():
    idx = keyed([(4, 0), (16, 6), (44, 12), (88, 8)])
    raw = []
    for i in idx:
        c, a = unbg(exr('Explosion01-light', i)); c0, a0 = unbg(exr('Explosion01-light-nofire', i))
        raw.append((np.maximum(c[..., 0] - c0[..., 0], 0), a, c0[..., 1] / np.maximum(a0, 0.04)))
    g = expose([r[0] for r in raw], 1.1, 0.6, q=80, lim=(0.05, 3.0)); fr = []
    for k, (e, a, l) in enumerate(raw):
        f = blank(*a.shape); live = 1 - sstep(50, 66, idx[k])
        e = punch(np.power(e * g[k], 0.85) * live, 0.4, 6)
        f[..., A] = a * (1 - 0.35 * sstep(0.8, 1, k / len(idx)))
        f[..., E] = e + blur(np.minimum(e, 3), 10) * 0.25 * a
        f[..., :6] = synth_light(a, np.clip(l / 0.5, 0, 1.2))
        fr.append(f)
    norm_light(fr)
    ref = fr[10][..., A] > 0.4
    return Seq('explosion_air', fr, centroid(fr[2][..., A]), radius(ref), 'blast', t=times(idx), px=110, even=0.7, tail=0.7, cover=0.8,
               source='Explosion01-light', sizeM=3, budget=1.3, meta={'burn': round((45 - 4) / 84, 3)})


# ------------------------------------------------------------------ smoke and dust from the solver
VIEW = 'cx=50 cy=50 cz=50 ppv=2.6'
CURVE = lambda n, c: list(np.linspace(0, 1, n) ** c)


def puff(id, sim, look, px, ref=0.4, **kw):
    fr, o = render(simulate(**SIMS[sim]), f'{VIEW} {look}')
    fr, o = pad(fr, o, 16); norm_light(fr, 99, 1.1)
    r = fr[int(ref * (len(fr) - 1))][..., A]
    s = Seq(id, fr, centroid(r), radius(r > 0.3) * 1.15, 'lit', px=px, even=0.8, **kw).recentre(1.0, 4)
    return s


@recipe
def smoke_puff(): return puff('smoke_puff', 'puff', 'ext=0.3 lext=1.2 cav=0.6', 84, sizeM=1, budget=0.8)


@recipe
def smoke_wisp(): return puff('smoke_wisp', 'wisp', 'ext=0.16 lext=1.0 ms=0.5 cav=0.3', 72, sizeM=1, budget=0.6)


def grounded(id, sim, look, px, curve=1.5, **kw):
    fr, o = render(simulate(**SIMS[sim]), f'cx=50 cy=0 cz=50 ppv=2.6 pitch=8 {look}')
    norm_light(fr, 99, 1.1)
    for k, f in enumerate(fr): f[..., A] *= 1 - 0.5 * sstep(0.6, 1, k / (len(fr) - 1))
    b = extent(fr[len(fr) // 2][..., A] > 0.25)
    return Seq(id, fr, o, max(b[2] - b[0], 2 * (o[1] - b[1])) / 2 * 0.8, 'lit', t=CURVE(len(fr), curve), anchor=True, px=px, even=0.7, **kw)


@recipe
def dust_burst(): return grounded('dust_burst', 'dust', 'ext=0.22 lext=1.0 ms=0.45', 100, sizeM=2, budget=0.9)


@recipe
def dust_kick(): return grounded('dust_kick', 'kick', 'ext=0.25 lext=1.0 ms=0.45', 80, sizeM=1, budget=0.5)


@recipe
def steam_loop():
    fr, o = render(simulate(**SIMS['steam']), 'cx=50 cy=4 cz=50 ppv=2.2 ext=0.2 lext=0.8 ms=0.55 cav=0.3')
    norm_light(fr, 99)
    yy = np.arange(fr[0].shape[0])[:, None].astype(np.float32); H = 150 * 2.2
    fade = sstep(o[1] - H, o[1] - H * 0.45, yy)
    for f in fr: f[..., A] *= fade
    fr = make_loop(fr, 32, keep=0.15)
    return Seq('steam_loop', fr, o, H * 0.4, 'lit', anchor=True, fps=16, px=100, sizeM=2, budget=0.9)


@recipe
def wisp():
    """Curling filaments, stored as emission so any school of magic can tint them."""
    fr, o = render(simulate(**SIMS['swirl']), f'{VIEW} ext=0.35 lext=1')
    out = []
    for f in fr:
        a = f[..., A]; l = f[..., T] * 0.5 + f[..., F] * 0.5
        e = a * (0.3 + 1.6 * l * l)
        e = punch(e * 1.2, 0.8, 6)
        out.append(fire_only(e * round_fade(a.shape, o, 46 * 2.6, 0.4)))
    g = 0.7 / np.median([level(f[..., E]) for f in out[::4]])
    for f in out: f[..., E] *= g
    out = make_loop(out, 32, keep=0.2)
    return Seq('wisp', out, o, 34 * 2.6, 'fire', fps=14, px=90, cover=0.0, sizeM=1, budget=1.1)


# ------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='*'); ap.add_argument('--out', default='/tmp/kit/lib/fx')
    ap.add_argument('--preview', action='store_true'); ap.add_argument('--only-preview', action='store_true')
    a = ap.parse_args()
    import sprites
    os.makedirs(a.out, exist_ok=True); pv = os.path.join(WORK, 'preview'); os.makedirs(pv, exist_ok=True)
    ids = a.ids or ['core', *RECIPES]
    for i in ids:
        if i == 'core': sprites.build(a.out, pv if a.preview or a.only_preview else None); continue
        s = RECIPES[i]()
        if a.preview or a.only_preview:
            kw = {'bg': (0.02, 0.02, 0.025)} if s.layout == 'fire' else {'albedo': 0.18} if s.layout == 'blast' else {}
            preview(s, os.path.join(pv, i + '.jpg'), **kw); print('preview', i, flush=True)
        if not a.only_preview: pack(s, a.out)


if __name__ == '__main__':
    main()
