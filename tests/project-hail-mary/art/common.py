"""Shared materials and helpers for the model packs."""
import math
import numpy as np
from kit import *
from build import model, Mat, Sculpt, subsurf

WHITE = Mat('#d9d8d2', 0.45, 0.05, d='panel', var=0.03); WHITE2 = Mat('#c4c5c2', 0.5, 0.05, d='panel', var=0.04)
PLASTIC = Mat('#dcdcd8', 0.4); GREY = Mat('#7c8086', 0.5, 0.3, d='metal'); DARK = Mat('#26282c', 0.5, 0.4, d='metal')
BLACK = Mat('#141518', 0.6); RUBBER = Mat('#1c1c1e', 0.85)
STEEL = Mat('#a4a8ae', 0.32, 1, d='metal'); ALU = Mat('#c0c4c8', 0.38, 1, d='metal'); GOLD = Mat('#c8963c', 0.3, 1, d='metal', var=0.15)
BRASS = Mat('#a8803c', 0.35, 1, d='metal'); COPPER = Mat('#b0683c', 0.35, 1, d='metal')
GLASS = Mat('#0e141c', 0.08, 0.7); SCREEN = Mat('#3a8ad8', 0.2, emit=1.6); RED = Mat('#ff3a20', 0.3, emit=4); AMBER = Mat('#ffb040', 0.3, emit=3)
GREENL = Mat('#50ff90', 0.3, emit=2.5); LAMP = Mat('#fff0dc', 0.3, emit=3); CYAN = Mat('#60c8ff', 0.3, emit=3)
ORANGE = Mat('#d8601c', 0.5); YELLOW = Mat('#d8a820', 0.5); REDP = Mat('#a82a20', 0.45); BLUEP = Mat('#2c5a9a', 0.45)
CLOTH = Mat('#d8d6d0', 0.95, d='cloth', var=0.05); WOOD = Mat('#8a6440', 0.6, d='wood', var=0.1); DWOOD = Mat('#4e3424', 0.5, d='wood', var=0.1)
XENO = Mat('#8c7a66', 0.55, 0.45, d='stone', var=0.18); XENO2 = Mat('#6e6258', 0.6, 0.4, d='stone', var=0.18); XENO3 = Mat('#a08c70', 0.5, 0.5, d='metal', var=0.15)
TINT = Mat('#d0d0d0', 0.6, tint=1); GLOW = Mat('#ffffff', 0.3, emit=2.5, tint=1)


def rbox(m, c, size, mat, r=0.3, n=16, pw=5):
    """Rounded box via superelliptic stack."""
    x, y, z = c; w, h, d = size[0] / 2, size[1] / 2, size[2] / 2; b = min(w, h, d) * r * 1.5
    prof = [(-h, b), (-h + b * 0.3, b * 0.3), (-h + b, 0), (h - b, 0), (h - b * 0.3, b * 0.3), (h, b)]
    return m.stack([(y + yy, w - i, d - i, x, z) for yy, i in prof], mat, n=n, pw=pw, smooth=60)


def crag(p, amp, freq=8.0, seed=0, c=None):
    """Roughen a part along the direction from its centre."""
    rng = np.random.default_rng(seed)
    W = norm(rng.normal(size=(14, 3))) * freq * rng.uniform(0.6, 2.4, (14, 1)); ph = rng.uniform(0, 6.3, 14)
    c = p.v.mean(0) if c is None else V(c)
    d = p.v - c
    k = np.sin(p.v @ W.T + ph)
    n = (k[:, :7].sum(1) * 0.6 + (np.abs(k[:, 7:]) - 0.6).sum(1) * 0.8) / 2.5
    p.v = p.v + norm(d) * (n * amp)[:, None]
    return p


def ngon(n, r, a0=0):
    return [(r * math.cos(math.radians(a0) + i * 2 * math.pi / n), r * math.sin(math.radians(a0) + i * 2 * math.pi / n)) for i in range(n)]
