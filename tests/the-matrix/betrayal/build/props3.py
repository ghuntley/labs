"""Extra street dressing for the escape to Franklin and Erie."""
import math
import numpy as np
from mats import decal
from props import P, item, pi
from props2 import wheel


@item('boxtruck')
def _(G, w, h, d, o):
    c = '#c8c4b4'
    G.box('satin', 0, 0.95, -0.9, w, h - 0.95, d - 1.9, c, bev=0.04)
    for i in range(int((d - 2) / 0.6)): G.box('steel', 0, 0.95, -d / 2 + 0.3 + i * 0.6, w + 0.03, h - 0.95, 0.05, skip='tb')
    for s in (-1, 1):
        with G.at(s * (w / 2 + 0.03), 2.3, -0.9, ry=s * pi / 2): G.panel(decal('freight'), 0, 0, 0, 4.2, 0.7)
    G.quad('shutter', (w / 2 - .1, 1.05, -d / 2 - .01), (-w / 2 + .1, 1.05, -d / 2 - .01), (-w / 2 + .1, h - .1, -d / 2 - .01), (w / 2 - .1, h - .1, -d / 2 - .01))
    G.box('satin', 0, 0.6, d / 2 - 0.95, w - 0.2, 1.9, 1.8, '#2e4a5a', bev=0.12); G.box('glassd', 0, 1.65, d / 2 - 0.06, w - 0.5, 0.65, 0.06)
    for s in (-1, 1): G.box('glassd', s * (w / 2 - 0.1), 1.65, d / 2 - 0.9, 0.04, 0.6, 0.9)
    G.box('iron', 0, 0.5, 0, 1.2, 0.5, d - 0.4); G.box('chrome', 0, 0.5, d / 2, w - 0.1, 0.25, 0.15); G.box('blackp', 0, 0.9, d / 2 - 0.04, 1.2, 0.55, 0.04)
    for s in (-1, 1):
        for z in (-d / 2 + 1.2, d / 2 - 1.0): wheel(G, s * (w / 2 - 0.2), z, 0.48, 0.32, s)


@item('newsbox')
def _(G, w, h, d, o):
    for i, c in enumerate(['#8a2a20', '#2a4a7a']):
        x = -0.3 + i * 0.6
        G.box('satin', x, 0.4, 0, 0.5, 0.65, 0.45, c, bev=0.02); G.box('iron', x, 0, 0, 0.3, 0.4, 0.3)
        G.panel('glassd', x, 0.8, 0.228, 0.38, 0.26); G.panel('paper', x, 0.8, 0.23, 0.3, 0.18); G.box('chrome', x + 0.12, 1.05, 0.05, 0.12, 0.1, 0.15)


@item('mailbox')
def _(G, w, h, d, o):
    c = '#24406a'
    G.box('satin', 0, 0.2, 0, w, 0.8, d, c, bev=0.02)
    with G.at(0, 1.0, 0, rz=pi / 2): G.lathe('satin', 0, -w / 2, 0, [(d / 2, 0), (d / 2, w)], c, n=14)
    for sx in (-1, 1):
        for sz in (-1, 1): G.box('satin', sx * .25, 0, sz * .25, 0.06, 0.2, 0.06, c)
    G.box('blackp', 0, 1.02, d / 2 - 0.02, 0.4, 0.08, 0.06)


def pallet(G, x, y, z, w, d, ry=0):
    with G.at(x, y, z, ry=ry):
        for i in range(6): G.box('planks', 0, 0.11, -d / 2 + 0.08 + i * (d - 0.16) / 5, w, 0.025, 0.13, skip='b')
        for sx in (-.45, 0, .45): G.box('timber', sx * w, 0.02, 0, 0.08, 0.09, d, skip='tb')
        for sz in (-.42, 0, .42): G.box('planks', 0, 0, sz * d, w, 0.02, 0.12, skip='b')


@item('pallets')
def _(G, w, h, d, o):
    n = max(1, round(h / 0.15))
    for i in range(n): pallet(G, G.r(-.04, .04), i * h / n, G.r(-.04, .04), w, d, G.r(-.06, .06))


@item('drums')
def _(G, w, h, d, o):
    for i in range(2):
        with G.at(-w / 4 + i * w / 2, 0, G.r(-.08, .08)): P['drum'](G, 0.6, h, 0.6, {})


@item('sawhorse')
def _(G, w, h, d, o):
    for y in (h - 0.22, h - 0.6):
        G.box('paint', 0, y, 0, w, 0.2, 0.04, '#e8e4d8')
        for i in range(int(w / 0.4)):
            for s in (-1, 1):
                x = -w / 2 + 0.1 + i * 0.4
                q = [(x, y, s * .022), (x + .2, y, s * .022), (x + .3, y + .2, s * .022), (x + .1, y + .2, s * .022)]
                G.quad('paint', *(q if s > 0 else q[::-1]), '#e0601a')
    for s in (-1, 1):
        x = s * (w / 2 - 0.3)
        for k in (-1, 1): G.rod('paint', (x, 0, k * d / 2), (x, h, 0), 0.03, '#d8d4c8', n=5)
        G.box('amber', x, h, 0, 0.12, 0.12, 0.08)


@item('cone')
def _(G, w, h, d, o):
    G.box('rubber', 0, 0, 0, w, 0.04, d); G.lathe('satin', 0, 0.04, 0, [(.15, 0), (.03, h - .04), (0, h - .04)], '#e85a14', n=10)
    G.lathe('satin', 0, 0.04, 0, [(.105, .25), (.08, .38)], '#f0f0e8', n=10, cap=False)


def shed(G, w, h, d):
    """Sidewalk scaffolding."""
    n = max(1, round(w / 2.6))
    for i in range(n + 1):
        x = -w / 2 + i * w / n
        for sz in (-1, 1): G.rod('iron', (x, 0, sz * d / 2), (x, h, sz * d / 2), 0.04, n=6)
        G.box('iron', x, h - 1.2, 0, 0.1, 0.15, d)
        if i < n: G.rod('iron', (x, 0.3, d / 2), (x + w / n, h - 1.3, d / 2), 0.02, n=4); G.rod('iron', (x, h - 1.3, d / 2), (x + w / n, 0.3, d / 2), 0.02, n=4)
    G.box('planks', 0, h - 1.05, 0, w + 0.2, 0.08, d + 0.2); G.box('satin', 0, h - 1.05, d / 2 + 0.1, w + 0.2, 1.1, 0.04, '#2e4a3a')
