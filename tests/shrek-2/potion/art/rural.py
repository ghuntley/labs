"""Countryside pieces shared by the farm and barn stages."""
from arch import *
from furn import *
from flora import *

TIM = ('timber', '#6e5c4a'); BR = ('brick', '#86685a'); ST = ('wall', '#8e887c'); BD = ('boards', '#7a6650'); RF = ('shingle', '#5e544a')


def barn_shell(m, w, d, h, dw, dh, t=.6, rise=5.0, wins=(), real=False):
    """Brick and half-timbered barn centred on the origin, arched door on the +Z face at z=d/2.
    wins: [(side, local x, y, w, h)]."""
    S = sides(-w / 2, -d / 2, w / 2, d / 2, inward=False)
    D = hole(0, 0, dw, dh, 'round', 16)
    for k, f in S.items():
        W = f[4]; hs = ([D] if k == 's' else []) + [hole(x, y, a, b, 'flat') for s, x, y, a, b in wins if s == k]
        with on(m, f):
            m.use(*BR); wall(m, W, h, t, hs)
            hw = W / 2; gaps = [(-dw / 2 - .6, dw / 2 + .6)] if k == 's' else []
            m.use(*ST); runs(m, [(0, -.5), (.12, -.5), (.12, .8), (0, 1.0)], -hw - .1, hw + .1, 0, gaps)
            m.use(*TIM); n = max(2, round(W / 2.6)); bw = W / n
            run(m, [(0, 0), (.14, 0), (.14, .3), (0, .3)], -hw - .14, hw + .14, h - .3)
            runs(m, [(0, 0), (.1, 0), (.1, .25), (0, .25)], -hw, hw, 3.0, gaps + [(x - a / 2, x + a / 2) for s, x, y, a, b in wins if s == k and y < 3.3 < y + b])
            for i in range(n + 1):
                x = -hw + i * bw
                if any(g0 < x < g1 for g0, g1 in gaps) or any(s == k and abs(x - wx) < a / 2 + .2 for s, wx, y, a, b in wins): continue
                m.box(x, 1.0, .06, .3, h - 1.3, .16, bev=.02)
                if i < n and i in (0, n - 1):
                    a, b = (x, x + bw) if i == 0 else (x + bw, x); m.beam((a, 1.1, .06), (b, 3.0, .06), .22, .12, bev=0, up=(0, 0, 1))
            for s, x, y, a, b in wins:
                if s != k: continue
                m.use(*TIM); frame(m, hole(x, y, a, b, 'flat'), .18, .14)
                if not real: pane(m, hole(x, y, a, b, 'flat'), -t * .6, mat='matte', tint='#1a1612')
                else: m.box(x, y, -t / 2, .08, b, .08, bev=0)
            if k in 'sn':
                m.use(*BR); m.extrude([(-hw, h), (hw, h), (0, h + rise)], t, z=-t / 2)
                m.use(*TIM)
                for x in (-hw * .5, -hw * .18, hw * .18, hw * .5): m.box(x, h, .06, .26, rise * (1 - abs(x) / hw) - .1, .14, bev=0)
                m.box(0, h + rise * .5, .06, hw, .25, .14, bev=0)
                for s in (-1, 1): m.beam((s * hw, h, .08), (0, h + rise, .08), .3, .16, bev=0, up=(0, 0, 1))
                if k == 's':
                    m.use(*BD); m.box(0, h + .3, .05, 1.6, 1.9, .12); m.use(*TIM); m.beam((-.7, h + .4, .13), (.7, h + 2.1, .13), .15, .06, bev=0, up=(0, 0, 1))
                    m.box(0, h + rise - 1.2, .6, .25, .25, 1.4, bev=0)
    with on(m, S['s']):
        sp = dh - dw / 2; m.use(*ST); voussoirs(m, 0, sp, dw / 2, .6, .2, 13)
        for s in (-1, 1):
            for i in range(int(sp / .45) + 1): m.box(s * (dw / 2 + .3), i * .45, .08, .6 + (i % 2) * .2, .43, .22, bev=.03)
        m.use('leaf')
        for i in range(7):
            x = m.r.choice((-1, 1)) * m.r.uniform(dw / 2 + 1, w / 2 - .3); m.card((x, m.r.uniform(1, 4.5), .25), (.9, 0, 0), (0, 1.1, 0), 'ivy', nfix=(0, .3, 1), shade=.85)
    gable(m, 0, h, 0, w, d, rise, .7, .25, 0, None, RF, sag=.25)


def barn_doors(B, name, w, h, swing=-105):
    return doors(B, name, w, h, True, swing, kind='round', style='plank', t=.14, mat=('boards', '#7a644c'))


def haystack(m, w, h, d, seed=0):
    """A stack of bales filling a box, with loose straw on top."""
    r = random.Random(seed); ny = max(1, round(h / .5)); bh = h / ny
    along_x = w >= d; L, S_ = (w, d) if along_x else (d, w)
    nl, ns = max(1, round(L / 1.1)), max(1, round(S_ / .6))
    with m.at(ry=0 if along_x else 90):
        for j in range(ny):
            for i in range(nl):
                for k in range(ns):
                    if j == ny - 1 and ny > 1 and r.random() < .25: continue
                    if 0 < i < nl - 1 and 0 < k < ns - 1 and j < ny - 1: continue
                    with m.at(-L / 2 + L / nl * (i + .5) + r.uniform(-.04, .04), j * bh, -S_ / 2 + S_ / ns * (k + .5), r.uniform(-4, 4)):
                        m.use('hay', (r.uniform(.85, 1.1),) * 3); m.box(0, 0, 0, L / nl - .03, bh, S_ / ns - .03, bev=.06)
                        m.use('rope')
                        for s in (-.25, .25): m.box(s * L / nl, -.004, 0, .025, bh + .008, S_ / ns - .02, bev=0)
    straw(m, w * .6, d * .6, int(w * d * 3), r)


def straw(m, rx, rz, n, r, y=0, s=.5):
    m.use('leaf')
    for i in range(n):
        a = r.uniform(0, 6.3); x, z = r.uniform(-rx, rx), r.uniform(-rz, rz); q = s * r.uniform(.6, 1.3)
        m.card((x, y + .03 + i * .0005, z), (cos(a) * q, .02, sin(a) * q), (-sin(a) * q, .04, cos(a) * q), 'straw', nfix=(0, 1, 0), shade=r.uniform(.7, 1.0))


def hayrick(m, R=1.6, H=3.0):
    m.use('hay'); m.lathe([(R, -.1), (R * 1.05, H * .3), (R * .8, H * .65), (R * .3, H * .92), (0, H)], n=14, sharp=80, wob=.08, cols=[.6, .9, 1, 1, 1])
    m.use(*TIM); m.rod((0, H - .3, 0), (0, H + .6, 0), .05, 5)


def sheaf(m):
    m.use('hay'); m.lathe([(.3, 0), (.12, .6), (.25, 1.1), (0, 1.3)], n=8, sharp=80)


def pitchfork(m):
    m.use('wood', '#8a6a48'); m.rod((0, 0, 0), (0, 1.6, 0), .02, 5)
    m.use('metal', '#4a4644'); m.box(0, 1.6, 0, .3, .03, .03, bev=0)
    for i in range(4): m.rod((-.14 + i * .093, 1.6, 0), (-.14 + i * .093, 1.95, .03), .01, 3, cap=False)


def trough(m, L=2.6, W=1.0, H=.8):
    m.use(*BD); m.box(0, .2, 0, L, .1, W)
    for s in (-1, 1): m.box(0, .2, s * W / 2, L, H - .2, .08); m.box(s * L / 2, .2, 0, .08, H - .2, W); m.box(s * L * .35, 0, 0, .15, .25, W + .1)
    m.use('gloss', '#2e3e40'); m.box(0, H - .15, 0, L - .1, .02, W - .1, bev=0)
