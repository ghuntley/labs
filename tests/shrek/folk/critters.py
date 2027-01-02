"""Self-animated folk: the Magic Mirror, the bluebird and small critters."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *


# ------------------------------------------------------------------ Magic Mirror
GOLD, GOLD2, BRONZE = '#c8a048', '#e0bc60', '#7a5a28'


def oval(rx, ry, c, n=96, grow=0.0, z=0.0):
    t = np.arange(n) / n * TAU
    return np.stack([c[0] + np.sin(t) * (rx + grow), c[1] + np.cos(t) * (ry + grow), np.full(n, z)], 1)


def moulding(rx, ry, c, prof, n=96, colr=GOLD, mat='gold'):
    """Sweep a (outward, z) profile around an oval."""
    t = np.arange(n) / n * TAU
    P0 = np.stack([np.sin(t) * rx, np.cos(t) * ry], 1); N = unit(np.stack([np.sin(t) / rx, np.cos(t) / ry, 0 * t], 1))[:, :2]
    G = np.array([np.concatenate([P0 + N * o + A(c)[:2], np.full((n, 1), z)], 1) for o, z in prof])
    m = grid(G, close_u=True)
    if m.n[:, 2].mean() < 0: m.flip()
    return m.paint(colr, mat)


def scroll(c, d, s, flip=1, turns=1.3, r=0.025):
    """A gilded curl leaving c along d."""
    c, d = A(c), unit(d); side = np.cross([0, 0, 1], d) * flip
    t = np.linspace(0, 1, 28); a = t * turns * TAU; rad = s * 0.5 * (1 - 0.8 * t)
    ctr = c + d * s * 0.6 + side * s * 0.5
    C = ctr + np.outer(-np.cos(a) * rad, side) + np.outer(np.sin(a) * rad, d)
    C = np.concatenate([[c], C])
    return sweep(C, r * (1.2 - 0.8 * np.linspace(0, 1, len(C))), 8, up=(0, 0, 1), ry=r * 0.8 * (1.2 - 0.7 * np.linspace(0, 1, len(C)))).paint(GOLD, 'gold')


@builder
def mirror():
    M = Model('mirror'); c = A([0, 1.35, 0]); rx, ry = 0.48, 0.66
    M.bone('root', (0, 0, 0), None); M.bone('frame', c, 'root')
    parts = [moulding(rx, ry, c, [(-0.01, -0.04), (-0.005, 0.02), (0.015, 0.05), (0.035, 0.045), (0.05, 0.03), (0.07, 0.06), (0.1, 0.085), (0.13, 0.07), (0.15, 0.04), (0.17, 0.05), (0.19, 0.03), (0.2, -0.02), (0.19, -0.08)]),
             moulding(rx, ry, c, [(0.045, 0.03), (0.05, 0.036), (0.06, 0.045)], colr=BRONZE)]
    # beads and gadroons
    for p in oval(rx, ry, c, 64, 0.025, 0.05): parts.append(ball(p, 0.014, 6).paint(GOLD2, 'gold'))
    O = oval(rx, ry, c, 40, 0.1, 0.08)
    for i, p in enumerate(O):
        d = unit((p - c) * [1, 1, 0]); parts.append(ball(p, (0.022, 0.035, 0.018), 8, R=look((0, 0, 1), d)).paint(GOLD2, 'gold'))
    # crest and foot
    for sg in (1, -1):
        base = c + [0, sg * (ry + 0.17), 0.02]; up = A([0, sg, 0]); k = 1.0 if sg > 0 else 0.7
        for f in (1, -1):
            parts.append(scroll(base + [f * 0.03, 0, 0], (f, 0.25 * sg, 0), 0.3 * k, f * sg))
            parts.append(scroll(base + [f * 0.2 * k, -0.06 * sg, 0], (f, -0.5 * sg, 0), 0.18 * k, f * sg, r=0.018))
            parts.append(scroll(c + [f * (rx + 0.17), 0.25, 0.02], (0.3 * f, 1, 0), 0.16, -f, r=0.018))
            parts.append(scroll(c + [f * (rx + 0.17), -0.25, 0.02], (0.3 * f, -1, 0), 0.16, f, r=0.018))
        for i in range(-3, 4):
            a = i * 0.3; d = A([math.sin(a), sg * math.cos(a), 0]); L = (0.2 - abs(i) * 0.025) * k
            parts.append(sweep(np.array([base, base + d * L * 0.5 + [0, 0, 0.02], base + d * L]), [0.015, 0.03, 0.008], 6, up=(0, 0, 1), ry=[0.012, 0.016, 0.006]).paint(GOLD2, 'gold'))
        parts.append(ball(base + [0, 0.02 * sg, 0.04], (0.05 * k, 0.06 * k, 0.03), 12).paint('#7a1a2a', 'gloss'))
    for f in (1, -1):
        parts.append(ball(c + [f * (rx + 0.19), 0, 0.03], (0.05, 0.07, 0.04), 12).paint(GOLD2, 'gold'))
    # backing
    back = ball(c - [0, 0, 0.06], (rx + 0.19, ry + 0.19, 0.32), 32); back = clip(back, (c[2] - 0.06) - back.v[:, 2]).paint('#3a2a1c', 'wood'); parts.append(back)
    fr = join(parts); occlude([fr], 0.15, 10, strength=0.9, floor=0.3)
    M.add(merge([fr.bind('frame')]), 'body', 'frame')
    # glass
    t = np.arange(64) / 64 * TAU; rr = np.linspace(0.02, 1.0, 8)
    G = np.array([np.stack([np.sin(t) * rx * r, np.cos(t) * ry * r, np.full(64, -0.04 - 0.25 * (1 - r * r))], 1) for r in rr]) + c
    gl = grid(G, close_u=True, cap0=True)
    if gl.n[:, 2].mean() < 0: gl.flip()
    gl.a['uv'] = np.stack([(gl.v[:, 0] - c[0]) / rx * 0.5 + 0.5, (gl.v[:, 1] - c[1]) / ry * 0.5 + 0.5], 1); gl.a['auto'] = np.zeros(len(gl))
    M.add(gl.paint('#202830', 'gloss').bind('frame'), 'glass', 'glass', lods=(), noshadow=True)

    # the mask
    P = params(MALE, w=1.06, top=0.95, face=1.02, jaw=1.12, jawsq=0.5, chin=1.3, chinl=1.1, cheek=1.08, apple=0.9, brow=1.8, eyer=0.0155, eyetop=0.36, eyebot=0.3,
               nosel=1.05, nosew=1.2, nosep=1.2, nosetip=1.15, bridge=1.3, mouthw=0.028, lipu=0.007, lipl=0.009, full=0.004, smile=0.0, age=0.4, open=0.3, neckl=0.2)
    F = human_face(P, '#c8d0d4', 0.9, lip='#a0a8b0', brow='#8a949c', paint=dict(blushw=0, nose=0, socket=0.35, liner='#30363c', linerw=0.8, mouth='#050608', var=0.03, mat='plain'),
                   teethkw=dict(n=6, col='#b8c0c4', gum='#30363c'), browkw=dict(mat='plain', th=0.003))
    for p in F.parts: p.a['col'] = np.repeat(p.a['col'].mean(1, keepdims=True), 3, 1) * [0.9, 0.97, 1.0] * 0.8
    m = F.mesh(); sk = len(F.H.skin)
    # fade toward the edges of the mask
    V = m.v; e = np.hypot(V[:, 0] / 0.075, (V[:, 1] + 0.02) / 0.115)
    fade = np.maximum(sstep(0.7, 1.15, e), sstep(0.05, -0.01, V[:, 2]))
    fade = np.maximum(fade, sstep(F.sc.L['chin'] + 0.005, F.sc.L['chin'] - 0.03, V[:, 1]))
    m.a['mask'] = fade
    keep = (fade < 0.999) | (np.arange(len(m)) >= sk) | (m.get('ft', 0) < 0)
    keep |= (np.arange(len(m)) < sk) & np.concatenate([F.H.skin['ft'] < 0, np.zeros(len(m) - sk, bool)])
    m = m.sub(keep[m.f].any(1))
    hs = 3.6; at = A([0, 1.5, -0.2])
    M.bone('head', at, 'frame')
    ey = eyes(F.H, 16, iris='#9aa4aa', iris2='#b0b8bc', white='#b8c0c4', ring='#707a80', pupil=0.0)
    ey.a.pop('uv'); ey.a['mask'] = np.zeros(len(ey))
    full = merge([m, ey]); full.tf(None, at, (hs, hs, hs * 0.75)); full.bind('head')
    M.add(full, 'ghost', 'face', lods=(0.5, 0.25), noshadow=True)
    e3 = F.H.eye.c * [hs, hs, hs * 0.75] + at
    M.pair('eye', e3, 'head')
    M.socket('mouth', 'head', F.H.seam3[0] * [hs, hs, hs * 0.75] + at); M.socket('head', 'frame', (0, 2.3, 0)); M.socket('back', 'frame', c - [0, 0, 0.12]); M.socket('seat', 'frame', c)
    M.socket('glass', 'frame', c)
    M.meta.update(height=2.2, eyeR=F.H.eye.r * hs, faceR=0.6, faceAt=c + [0, 0.05, 0], headR=0.4, glass=[rx, ry, c[1]], classes={'gold': {'rough': 0.32, 'scale': 6}})
    return M


# ------------------------------------------------------------------ critters (authored ten times life size)
class Critter:
    def __init__(self, name, kind, c, L):
        self.M = M = Model(name); self.kind = kind; self.c = A(c); self.L = L; self.parts = []
        M.bone('body', c, None); M.meta['critter'] = dict(kind=kind, L=L)

    def bone(self, n, p, par='body'): self.M.bone(n, p, par); return n

    def add(self, m, bone='body', c=None, mat=None):
        if c is not None: m.paint(c, mat or 'plain')
        if not m.w: m.bind(bone)
        self.parts.append(m); return m

    def pair(self, n, p, m, par='body'):
        self.M.pair(n, p, par); m = m.copy().bind(n + 'L'); self.parts.append(m.both()); return m

    def eye(self, c, r, d=(1, 0.2, 0.5), iris='#141010', white=None, bone='head'):
        d = unit(d); c = A(c); out = []
        if white:
            out += [ball(c, r, 12).paint(white, 'gloss'), ball(c + d * r * 0.55, r * 0.62, 10).paint(iris, 'gloss'), ball(c + d * r * 0.85, r * 0.36, 8).paint('#0a0a0a', 'gloss')]
            out.append(ball(c + unit(d + [0, 0.5, 0.2]) * r * 1.12, r * 0.16, 6).paint('#ffffff', 'glow'))
        else:
            out += [ball(c, r, 10).paint(iris, 'gloss'), ball(c + unit(d + [0, 0.6, 0.3]) * r * 0.95, r * 0.25, 6).paint('#ffffff', 'glow')]
        self.add(join(out).both(), bone)

    def done(self, scale, height, mouth, top, puff=None, R=None, amt=1.0, span=None, **kw):
        M = self.M
        occlude(self.parts, 0.3, 6, strength=0.6, floor=0.45)
        m = merge(self.parts)
        # inflate: swell toward a ball around the body centre
        c = self.c if puff is None else A(puff); R = R or self.L
        q = m.v - c; d = np.linalg.norm(q, axis=1, keepdims=True) + 1e-6
        tgt = c + q / d * (R * amt + d * 0.35)
        m.k['inflate'] = kw.pop('inflate', lambda V: tgt - V)(m.v)
        M.add(m, 'body', 'body')
        hb = 'head' if 'head' in M.J else 'body'
        M.socket('mouth', hb, mouth); M.socket('head', hb, top); M.socket('seat', 'body', self.c + [0, self.L * 0.6, 0]); M.socket('back', 'body', self.c + [0, self.L * 0.6, 0])
        M.meta.update(height=height, headR=self.L * 0.5, span=span or height * 1.3, bounds=3.0, classes={'glow': {'glow': 1.0}, 'fur': {'scale': 3}, 'feather': {'scale': 3}, 'scale': {'scale': 2.5}, **kw})
        M.rescale(scale)
        M.meta['critter']['L'] *= scale
        for k in ('seg',):
            if k in M.meta['critter']: M.meta['critter'][k] *= scale
        return M


def limb(pts, r, c, mat, n=8):
    C = spline(A(pts), per=4) if len(pts) > 2 else np.linspace(A(pts[0]), A(pts[1]), 4)
    rr = np.interp(np.linspace(0, 1, len(C)), np.linspace(0, 1, len(r)), r)
    return sweep(C, rr, n).paint(c, mat)


def toes(p, d, n, L, r, c, mat, spread=0.5, tips=False):
    p, d = A(p), unit(d); out = []
    for i in range(n):
        a = (i - (n - 1) / 2) * spread; dd = rot(0, math.degrees(a), 0) @ d; e = p + dd * L
        out.append(sweep(np.array([p, e]), [r, r * 0.7], 5).paint(c, mat))
        if tips: out.append(ball(e, r * 1.5, 6).paint(c, mat))
    return join(out)


def skin_mesh(s, c, mat, tris=3000, cell=0.02, belly=None, spots=None, var=0.08):
    m = s.mesh(cell, tris).paint(c, mat); N = s.n(m.v, cell)
    m.shade(1 + var * noise(m.v * 5, 3))
    if spots: m.tint(spots[0], sstep(0.15, 0.3, noise(m.v * spots[1] + 4, 2)) * 0.8)
    if belly: m.tint(belly, sstep(0.1, -0.6, N[:, 1]))
    m.v[:, 1] = np.maximum(m.v[:, 1], 0)
    return m


def jaw_split(m, hinge, y, z0, slope=0.0):
    """Give the lower front of a head to the jaw bone."""
    V = m.v; w = sstep(y + 0.02, y - 0.03, V[:, 1] - (V[:, 2] - z0) * slope) * sstep(z0 - 0.05, z0 + 0.1, V[:, 2])
    m.blend('jaw', w); return w


@builder
def bird():
    BLUE, BLUE2, RUST, CREAM = '#3a6ac8', '#2a4aa0', '#d07a40', '#ece4d4'
    k = Critter('bird', 'bird', (0, 0.65, 0), 0.4)
    k.bone('head', (0, 0.9, 0.25)); k.bone('jaw', (0, 1.0, 0.55)); k.bone('tail', (0, 0.6, -0.35))
    s = Sculpt(1.5, k=0.15)
    s.ell((0, 0.65, 0), (0.36, 0.38, 0.48), R=(-20, 0, 0)); s.ell((0, 1.05, 0.3), (0.3, 0.29, 0.3))
    s.cone((0, 0.6, -0.3), (0, 0.55, -0.55), 0.2, 0.1)
    m = skin_mesh(s, BLUE, 'feather', 2500)
    V, N = m.v, m.n
    m.tint(RUST, sstep(0.0, 0.6, N[:, 2] - N[:, 1] * 0.5) * sstep(1.0, 0.85, V[:, 1]))
    m.tint(CREAM, sstep(0.55, 0.35, V[:, 1]) * sstep(-0.4, 0.0, V[:, 2]))
    m.bind('body'); m.blend('head', sstep(0.8, 0.95, V[:, 1]) * sstep(-0.1, 0.1, V[:, 2])); k.add(m)
    k.eye((0.2, 1.1, 0.48), 0.065, (0.7, 0.1, 0.7))
    k.add(sweep(np.array([(0, 1.04, 0.55), (0, 1.03, 0.68), (0, 1.0, 0.8)]), [0.08, 0.05, 0.005], 8, ry=[0.05, 0.035, 0.005]), 'head', '#3a3430', 'horn')
    k.add(sweep(np.array([(0, 0.99, 0.55), (0, 0.985, 0.66), (0, 0.99, 0.76)]), [0.07, 0.04, 0.005], 8, ry=[0.035, 0.025, 0.005]), 'jaw', '#3a3430', 'horn')
    # wing spread along +X
    w = []
    for i in range(7):
        t = i / 6; a = A([0.05 + t * 0.55, 0, 0.05 - t * 0.05]); L = 0.4 + t * 0.3; d = unit([0.1 + t * 1.2, 0, -1])
        w.append(feather(a, d, L, BLUE2 if i % 2 else BLUE, 0.09, up=(0, 1, 0)))
    w.append(ball((0.3, 0.02, 0.0), (0.35, 0.06, 0.16), 12).paint(BLUE, 'feather'))
    wm = join(w).move(0.3, 0.8, 0.1)
    k.pair('wing', (0.3, 0.8, 0.1), wm)
    tl = join([feather((0, 0.58, -0.4), (i * 0.18, -0.15, -1), 0.6, BLUE2 if i % 2 else BLUE, 0.08, up=(0, 1, 0)) for i in range(-2, 3)])
    k.add(tl, 'tail')
    leg = join([limb([(0.13, 0.4, 0.02), (0.13, 0.03, 0.05)], [0.03, 0.025], '#5a4a40', 'horn', 6), toes((0.13, 0.03, 0.05), (0, 0, 1), 3, 0.16, 0.022, '#5a4a40', 'horn'), toes((0.13, 0.03, 0.05), (0, 0, -1), 1, 0.1, 0.02, '#5a4a40', 'horn')])
    k.pair('leg', (0.13, 0.4, 0.02), leg)
    return k.done(0.1, 1.5, (0, 1.0, 0.8), (0, 1.35, 0.3), puff=(0, 0.75, 0.05), R=0.75, span=2.2)


def amphibian(name, c, belly, spot, warty):
    k = Critter('critter_' + name, 'frog', (0, 0.5, 0), 0.5)
    k.bone('head', (0, 0.6, 0.3)); k.bone('jaw', (0, 0.6, 0.3)); k.bone('throat', (0, 0.5, 0.6))
    s = Sculpt(2, k=0.15); W = 0.62 if warty else 0.5
    s.ell((0, 0.5, -0.1), (W, 0.42, 0.7), R=(-15, 0, 0))
    s.ell((0, 0.68, 0.5), (W * 0.9, 0.3, 0.45))
    s.sym(lambda _: s.ell((0.28, 0.92, 0.55), (0.17, 0.16, 0.17), k=0.08))
    s.ell((0, 0.6, 0.85), (W * 0.85, 0.012, 0.4), op='sub', k=0.02)
    if warty:
        rng = np.random.default_rng(3)
        for _ in range(40):
            d = unit(rng.normal(0, 1, 3) * [1, 0.6, 1] + [0, 0.8, 0]); p = s.hit(A([0, 0.5, 0]) + d * 2, -d, 2); s.ell(p, rng.uniform(0.03, 0.06), k=0.02)
    m = skin_mesh(s, c, 'skin' if warty else 'gloss', 4000 if warty else 2500, 0.02, belly, (spot, 4))
    m.tint('#5a2020', sstep(0.03, 0.0, np.abs(m.v[:, 1] - 0.6)) * sstep(0.5, 0.6, m.v[:, 2]))
    m.bind('body'); m.blend('head', sstep(0.15, 0.45, m.v[:, 2]))
    jaw_split(m, None, 0.6, 0.35)
    m.blend('throat', sstep(0.5, 0.42, m.v[:, 1]) * sstep(0.3, 0.6, m.v[:, 2]) * 0.8)
    k.add(m)
    k.eye((0.33, 0.97, 0.62), 0.13, (0.6, 0.3, 0.7), '#d8a020', '#e8c040')
    mat = 'skin' if warty else 'gloss'
    fl = join([limb([(0.35, 0.5, 0.35), (0.48, 0.28, 0.35), (0.42, 0.05, 0.55)], [0.12, 0.09, 0.07], c, mat), toes((0.42, 0.04, 0.55), (0.2, 0, 1), 4, 0.2, 0.03, c, mat, tips=not warty)])
    k.pair('arm', (0.35, 0.5, 0.35), fl)
    bl = join([limb([(0.35, 0.45, -0.55), (0.7, 0.4, -0.1), (0.6, 0.12, -0.6), (0.7, 0.05, -0.25)], [0.2, 0.15, 0.1, 0.08], c, mat), toes((0.7, 0.04, -0.25), (0.3, 0, 1), 4, 0.35, 0.035, c, mat, 0.4, tips=not warty)])
    k.pair('leg', (0.35, 0.45, -0.55), bl)
    return k.done(0.12 if warty else 0.1, 1.6, (0, 0.6, 0.95), (0, 1.1, 0.5), puff=(0, 0.6, 0), R=1.0, span=2.6, skin={'rough': 0.7, 'bump': 0.8, 'scale': 4})


@builder
def critter_toad(): return amphibian('toad', '#7a6a40', '#c8b890', '#4a3e28', True)


@builder
def critter_frog(): return amphibian('frog', '#5aa040', '#e0e0a0', '#2e6a2a', False)


@builder
def critter_rat():
    FUR, PALE, PINK = '#6e625a', '#a89c90', '#d8a0a0'
    k = Critter('critter_rat', 'rat', (0, 0.5, 0), 0.45)
    k.bone('head', (0, 0.55, 0.55)); k.bone('jaw', (0, 0.45, 0.75))
    s = Sculpt(2.5, k=0.2)
    s.ell((0, 0.5, -0.3), (0.42, 0.42, 0.6)); s.ell((0, 0.5, 0.25), (0.34, 0.34, 0.45))
    s.ell((0, 0.6, 0.7), (0.26, 0.25, 0.3)); s.cone((0, 0.58, 0.8), (0, 0.48, 1.25), 0.2, 0.07)
    m = skin_mesh(s, FUR, 'fur', 2500, 0.025, PALE)
    m.tint(PINK, sstep(1.15, 1.3, m.v[:, 2]))
    m.bind('body'); m.blend('head', sstep(0.4, 0.65, m.v[:, 2])); jaw_split(m, None, 0.42, 0.8); k.add(m)
    k.add(ball((0, 0.5, 1.32), 0.06, 8), 'head', '#c07078', 'gloss')
    k.add(rbox((0, 0.4, 1.18), (0.04, 0.05, 0.015), 0.01), 'head', '#f0e0b0', 'teeth')
    k.eye((0.17, 0.7, 0.92), 0.06, (0.8, 0.3, 0.5))
    ear, _ = leaf_ear((0.15, 0.78, 0.6), (0.6, 0.8, -0.2), 0.28, 0.14, FUR, PINK, face=(0.4, 0, 1), cup=0.25, th=0.03, prof=lambda t: 0.5 + 0.5 * np.sin(np.pi * t) - 0.4 * t ** 8)
    k.add(ear.both(), 'head')
    for i in range(3): k.add(sweep(np.array([(0.08, 0.5, 1.15), (0.5, 0.5 + (i - 1) * 0.12, 1.1)]), [0.008, 0.002], 3).both(), 'head', '#d0d0d0', 'plain')
    T = np.array([(0, 0.4, -0.8), (0, 0.25, -1.2), (0, 0.1, -1.6), (0, 0.06, -2.0), (0, 0.05, -2.4), (0, 0.05, -2.8)])
    names = k.M.chain('tail', 'body', T, on=False); k.M.meta['critter']['tail'] = names
    C = resample(spline(T, per=6), 20); t = np.linspace(0, 1, 20)
    k.add(chain_w(sweep(C, 0.09 * (1 - t) + 0.015, 8).paint(PINK, 'skin'), names, T, root='body'))
    k.pair('arm', (0.22, 0.4, 0.4), join([limb([(0.22, 0.4, 0.4), (0.25, 0.05, 0.5)], [0.1, 0.05], FUR, 'fur'), toes((0.25, 0.03, 0.5), (0, 0, 1), 4, 0.14, 0.025, PINK, 'skin')]))
    k.pair('leg', (0.3, 0.4, -0.45), join([limb([(0.3, 0.4, -0.45), (0.36, 0.06, -0.45)], [0.18, 0.07], FUR, 'fur'), ball((0.36, 0.04, -0.3), (0.08, 0.04, 0.2), 8).paint(PINK, 'skin')]))
    return k.done(0.1, 1.5, (0, 0.45, 1.3), (0, 0.9, 0.7), puff=(0, 0.55, -0.1), R=0.9, span=3.5)


@builder
def critter_snake():
    G1, G2, BEL = '#5a8a3a', '#2e4a24', '#d8d0a0'
    k = Critter('critter_snake', 'snake', (0, 0.2, 0), 0.4)
    n = 16; L = 6.0; z0 = 1.5
    J = np.array([(0, 0.2, z0 - i * L / n) for i in range(n + 1)])
    k.bone('head', J[0])
    names = k.M.chain('seg', 'body', J, on=False); k.M.meta['critter'].update(tail=names, seg=L / n)
    C = np.linspace(J[0], J[-1], 80); t = np.linspace(0, 1, 80)
    r = 0.2 * (0.7 + 0.3 * sstep(0, 0.2, t)) * (1 - 0.92 * sstep(0.6, 1, t))
    m = sweep(C, r, 12, ry=r * 0.85).paint(G1, 'scale')
    band = (np.sin(m.v[:, 2] * 9 + np.abs(m.v[:, 0]) * 12) > 0.3) * 0.8
    m.tint(G2, band); m.tint(BEL, sstep(0.0, -0.6, m.n[:, 1]))
    k.add(chain_w(m, names, J))
    k.bone('jaw', (0, 0.17, z0 + 0.1), 'head')
    s = Sculpt(1, k=0.08); s.ell((0, 0.24, z0 + 0.3), (0.24, 0.13, 0.38)); s.cone((0, 0.22, z0), (0, 0.24, z0 + 0.2), 0.13, 0.15)
    k.add(skin_mesh(s, G1, 'scale', 800, 0.015, spots=(G2, 8)), 'head')
    s2 = Sculpt(1, k=0.05); s2.ell((0, 0.12, z0 + 0.3), (0.2, 0.07, 0.33))
    j = skin_mesh(s2, BEL, 'scale', 400, 0.015); j.tint('#a04048', sstep(0.5, 0.9, j.n[:, 1])); k.add(j, 'jaw')
    k.eye((0.17, 0.32, z0 + 0.38), 0.07, (0.8, 0.4, 0.4), '#e0c020', '#e0c020')
    k.bone('tongue', (0, 0.17, z0 + 0.4), 'head')
    tg = join([sweep(np.array([(0, 0.17, z0 + 0.3), (0, 0.17, z0 + 0.75)]), 0.02, 5)] + [sweep(np.array([(0, 0.17, z0 + 0.74), (sg * 0.08, 0.17, z0 + 0.9)]), [0.018, 0.005], 4) for sg in (1, -1)])
    k.add(tg, 'tongue', '#c02030', 'gloss')
    def inf(V):
        ax = np.stack([0 * V[:, 0], 0 * V[:, 0] + 0.2, V[:, 2]], 1); q = V - ax
        g = sstep(z0 - L, z0 - L * 0.6, V[:, 2]) * sstep(z0 + 0.6, z0 - 0.3, V[:, 2])
        return q * (1.6 * g)[:, None] + np.outer(g * 0.3, [0, 1, 0])
    return k.done(0.15, 1.3, (0, 0.18, z0 + 0.7), (0, 0.4, z0 + 0.3), inflate=inf, span=6)


@builder
def critter_fish():
    F1, F2, BEL = '#6a7a5a', '#3e4a34', '#d8d0b0'
    k = Critter('critter_fish', 'fish', (0, 0.6, 0), 0.5)
    k.bone('head', (0, 0.6, 0.4)); k.bone('jaw', (0, 0.5, 0.6))
    T = np.array([(0, 0.6, -0.1), (0, 0.6, -0.5), (0, 0.6, -0.9), (0, 0.6, -1.4)])
    names = k.M.chain('tail', 'body', T, on=False); k.M.meta['critter']['tail'] = names
    s = Sculpt(2.5, k=0.1)
    s.loft([(0, 0.6, -1.0, 0.05, 0.1), (0, 0.6, -0.5, 0.16, 0.3), (0, 0.62, 0.1, 0.26, 0.45), (0, 0.6, 0.6, 0.22, 0.35), (0, 0.56, 0.95, 0.1, 0.14)], front=(0, 1, 0))
    m = skin_mesh(s, F1, 'scale', 2000, 0.02, BEL)
    m.tint(F2, (np.sin(m.v[:, 2] * 14) > 0.4) * 0.6 * sstep(0.4, 0.8, m.v[:, 1]))
    chain_w(m, names, T, root='body'); m.blend('head', sstep(0.3, 0.6, m.v[:, 2])); jaw_split(m, None, 0.52, 0.7); k.add(m)
    k.eye((0.17, 0.7, 0.68), 0.09, (1, 0.1, 0.3), '#c8a040', '#f0f0e8')
    fin = lambda pts, c='#8a7a50': extrude(pts, 0.02, 0.008).paint(c, 'membrane')
    k.add(fin([(0, 0.05), (0.5, 0.4), (0.4, 0), (0.5, -0.4), (0, -0.05)]).tf((0, 90, 0), (0, 0.6, -0.98)), names[-1])
    k.add(fin([(-0.4, 0), (-0.1, 0.3), (0.4, 0.15), (0.5, 0)]).tf((0, 90, 0), (0, 1.0, 0.0)), 'body')
    k.pair('wing', (0.22, 0.5, 0.3), fin([(0, 0), (0.35, 0.1), (0.3, -0.12)]).tf((0, 50, 0), (0.22, 0.5, 0.3)))
    return k.done(0.12, 1.6, (0, 0.52, 1.05), (0, 1.0, 0.6), puff=(0, 0.6, 0.1), R=0.9, span=3)


@builder
def critter_butterfly():
    k = Critter('critter_butterfly', 'butterfly', (0, 0.3, 0), 0.3)
    k.bone('head', (0, 0.3, 0.3))
    k.add(join([ball((0, 0.3, 0.1), (0.07, 0.07, 0.15), 8), ball((0, 0.3, -0.25), (0.055, 0.055, 0.28), 8)]), 'body', '#2a2420', 'fur')
    k.add(ball((0, 0.32, 0.3), 0.07, 8), 'head', '#2a2420', 'fur')
    k.add(join([limb([(0.03, 0.36, 0.33), (0.12, 0.5, 0.5), (0.2, 0.55, 0.6)], [0.01, 0.008], '#2a2420', 'plain', 4), ball((0.2, 0.55, 0.6), 0.025, 6).paint('#2a2420', 'plain')]).both(), 'head')
    def wing(pts, c0):
        # radial fan so colour can vary across the wing
        O = resample(spline(A(pts), per=6, closed=True), 40, True); c0 = A(c0); rr = np.linspace(0.05, 1, 7)
        G = np.array([np.concatenate([c0 + (O - c0) * r, np.zeros((40, 1))], 1) for r in rr])
        m = grid(G, close_u=True, cap0=True); m.paint(BASE, 'membrane'); m['slot'] = 3.0
        t = m['t']; edge = t > 0.8
        ang = np.arctan2(m.v[:, 1] - c0[1], m.v[:, 0] - c0[0])
        m.shade(np.where(edge, 0.12, 1.0) * (0.75 + 0.25 * (np.sin(ang * 14) > -0.7)) * (0.6 + 0.4 * sstep(0, 0.4, t)))
        back = m.copy().flip(); m.v[:, 2] += 0.004; back.v[:, 2] -= 0.004
        return join([m, back])
    w = join([wing([(0.03, 0.05), (0.3, 0.5), (0.8, 0.6), (0.85, 0.3), (0.5, 0.0)], (0.05, 0.08)), wing([(0.03, 0.0), (0.5, -0.05), (0.6, -0.35), (0.3, -0.55), (0.08, -0.3)], (0.05, -0.02))])
    w.tf((-90, 0, 0), (0.03, 0.33, 0.05))
    k.pair('wing', (0.05, 0.33, 0.1), w)
    k.M.meta['pal'] = {'3': '#e88a20'}
    return k.done(0.1, 2.0, (0, 0.3, 0.4), (0, 0.4, 0.3), R=0.3, span=2.4)


if __name__ == '__main__':
    main()
