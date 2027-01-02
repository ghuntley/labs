# Hero props and set pieces particular to the story.
import math, random
import numpy as np
import scene
from scene import *
from kit import piece, family
import art, bl

LK = 6.0
def L(g, p, c=3000, i=3, **k): g.point(p, c, i * LK, **k)
def lc(c): return tuple(float(v) for v in lin2srgb(kelvin(c))) if isinstance(c, (int, float)) else hexc(c)
def sideext(g, mat, prof, w, x=0.0, **k):
    """Extrude a side profile given in (z, y) across x, centred."""
    return g.ext(mat, [(-a, b) for a, b in prof], w, x=x - w / 2, axis='x', **k)
def slope(g, mat, a, b, w, off=0.004, uv=(0, 0, 1, 1), x=0.0):
    """A picture lying on the slope from a=(z,y) at the bottom to b=(z,y) at the top."""
    d = norm(A((b[0] - a[0], b[1] - a[1]))); n = A((d[1], -d[0])) * off
    g.add(mat, quad((x - w / 2, a[1] + n[1], a[0] + n[0]), (w, 0, 0), (0, b[1] - a[1], b[0] - a[0]), uv=uv))
def ring(g, mat, x, y, z, r0, r1, d, n=32, bev=0.01):
    g.ext(mat, circle(r1, n), d, x, y, z, holes=[circle(r0, n)], bev=bev)
def bolts(g, mat, x, y, z, r, n=8, s=0.015):
    for i in range(n): a = i * TAU / n; g.cyl(mat, x + math.cos(a) * r, y + math.sin(a) * r, z, s, s * 0.6, 6, axis='z', caps='t')

# ------------------------------------------------------------------ cyberdeck and company
@piece()
def deck(g):
    """Ono-Sendai Cyberspace 7."""
    k = Mat('carbon', '#303034', r=0.35); b = plastic('#1a1a1e', 0.35)
    sideext(g, b, [(-0.14, 0), (0.14, 0), (0.15, 0.025), (0.13, 0.045), (-0.08, 0.075), (-0.14, 0.07)], 0.42, bev=0.008)
    slope(g, art.M('keys', '#a0a0a8'), (0.12, 0.047), (-0.02, 0.067), 0.3, x=-0.03)
    slope(g, art.lit('data4', 2.0, z=1.0), (-0.03, 0.068), (-0.075, 0.0745), 0.2, x=-0.06)
    for i in range(5): g.cb(glow(['#30ff80', '#ff3020', '#ffb020', '#30c0ff', '#30ff80'][i], 3), 0.15, 0.052 + i * 0.003, 0.09 - i * 0.025, 0.02, 0.006, 0.012, 0)
    g.cb(chrome(r=0.2), 0.16, 0.066, -0.05, 0.05, 0.012, 0.04, 0.003)
    for sx in (-1, 1): g.cc(k, sx * 0.212, 0.035, 0, 0.012, 0.05, 0.24, 0.004)
    g.cable(rubber(), (0.1, 0.04, -0.14), (0.3, 0.01, -0.3), -0.02, 0.006)
@piece()
def hosaka(g):
    m = enamel('#b8b4a8'); g.cb(m, 0, 0.02, 0, 0.5, 0.62, 0.45, 0.02, seg=2); g.cb(rubber(), 0, 0, 0, 0.44, 0.03, 0.4, 0)
    g.panel(plastic('#1c1c1e'), 0, 0.33, 0.227, 0.42, 0.52)
    g.panel(art.M('vent', '#666666'), 0, 0.2, 0.23, 0.36, 0.2); g.panel(art.lit('leds', 2.0, z=1.0), 0, 0.45, 0.23, 0.36, 0.14)
    n, a = art.sign('HOSAKA', '#e0e0e0', '#1c1c1e', 'tech', border=False, wear=0); g.panel(art.M(n), 0, 0.56, 0.231, 0.05 * a, 0.05)
    for sx in (-1, 1): g.panel(art.M('vent', '#777777'), sx * 0.252, 0.33, 0, 0.3, 0.4, sx * PI / 2)
@piece()
def construct(g):
    """Dixie Flatline's ROM construct."""
    g.cb(enamel('#3a3e44'), 0, 0, 0, 0.16, 0.09, 0.22, 0.01, seg=2)
    for i in range(6): g.cb(steel(), -0.06 + i * 0.024, 0.09, -0.03, 0.008, 0.015, 0.12, 0)
    g.panel(glow('#ff3020', 4), 0.04, 0.05, 0.112, 0.03, 0.012); g.cyl(chrome(), -0.03, 0.045, 0.11, 0.02, 0.02, 10, axis='z')
@piece()
def trodes(g):
    g.add(plastic('#202024', 0.4), torus(0.1, 0.012, 24, 6, -2.4, 2.4), T(0, 0.012, 0))
    for a in (-1.2, -0.4, 0.4, 1.2): g.cyl(chrome(r=0.2), math.sin(a) * 0.1, 0.0, math.cos(a) * 0.1, 0.018, 0.03, 10)
@piece()
def shuriken(g):
    pts = [(math.cos(i * TAU / 18) * (0.07 if i % 2 == 0 else 0.025), math.sin(i * TAU / 18) * (0.07 if i % 2 == 0 else 0.025)) for i in range(18)]
    g.ext(chrome('#c8ccd4', 0.18), pts, 0.006, holes=[circle(0.01, 10)], bev=0.002)
@piece()
def kuangcart(g):
    g.cb(plastic('#1a1c1a', 0.3), 0, 0, 0, 0.1, 0.03, 0.16, 0.006); g.cb(glow('#30ff70', 3), 0, 0.03, 0, 0.05, 0.004, 0.08, 0); g.cb(gold(), 0, 0.01, 0.09, 0.08, 0.008, 0.02, 0)

# ------------------------------------------------------------------ arcade and street
def _arcade(g, i, c):
    body = enamel(c); k = plastic('#141416', 0.4); w = 0.72
    prof = [(-0.4, 0), (0.3, 0), (0.3, 0.8), (0.48, 0.88), (0.48, 0.96), (0.22, 1.02), (0.08, 1.5), (0.3, 1.62), (0.3, 1.9), (-0.4, 1.9)]
    sideext(g, k, prof, w - 0.04)
    for sx in (-1, 1):
        sideext(g, body, prof, 0.03, sx * (w / 2 - 0.015), bev=0.006)
        g.panel(art.M(f'poster{(i * 2 + 1) % 12}'), sx * (w / 2 + 0.002), 1.2, -0.15, 0.4, 0.5, sx * PI / 2)
    slope(g, art.scr(f'game{i}', 2.2, z=1.0, x=i / 6), (0.205, 1.07), (0.095, 1.45), 0.54)
    g.panel(art.lit(f'game{(i + 3) % 6}', 2.5, z=1.0), 0, 1.76, 0.304, 0.62, 0.22, 0, (0, 0.6, 1, 0.95))
    slope(g, art.M('cockpitp'), (0.47, 0.962), (0.24, 1.015), 0.6, uv=(0.1 * i, 0.1, 0.4 + 0.1 * i, 0.3))
    g.rod(chrome(), (-0.14, 0.99, 0.35), (-0.14, 1.08, 0.35), 0.007); g.ball(plastic('#d01818', 0.2), -0.14, 1.09, 0.35, 0.022, 10)
    for j in range(4): g.cyl(plastic(['#e0c020', '#2060e0', '#20c040', '#e02020'][j], 0.2), 0.02 + j * 0.06, 0.985 + (j % 2) * 0.01, 0.38 - (j % 2) * 0.05, 0.018, 0.015, 10)
    g.panel(steel('#606468'), 0, 0.5, 0.303, 0.24, 0.3)
    for sx in (-0.05, 0.05): g.panel(glow('#ff4020', 3), sx, 0.56, 0.306, 0.03, 0.05)
    col = ['#a040ff', '#ffb040', '#ff4040', '#ff40c0', '#40ff80', '#4080ff'][i]
    g.alight((0, 1.3, 0.35), 0.5, 0.4, (0, 0.2, 1), col, 1.2 * LK / 0.2, rng=7)
for i, c in enumerate(['#3a1a5a', '#5a4a20', '#1a2a5a', '#5a1a3a', '#1a4a3a', '#20406a']): family(f'arcade{i}', _arcade, i, c, cell=0.3)

def _stall(g, c='#a02018', text='拉麺'):
    """Yatai food cart, counter toward +z."""
    w = wood('#6a4428'); d = wood('#3a2416')
    g.cb(w, 0, 0.35, 0, 2.0, 0.6, 0.8, 0.01); g.cb(Mat('hinoki'), 0, 0.95, 0.1, 2.2, 0.05, 1.05, 0.01)
    for i in range(10): g.cb(d, -0.9 + i * 0.2, 0.4, 0.405, 0.04, 0.5, 0.02, 0.004)
    for sx in (-1, 1):
        g.torus(iron(), sx * 0.6, 0.3, 0.45, 0.28, 0.025, 20, 6, axis='z')
        for j in range(4): a = j * PI / 4; g.rod(d, (sx * 0.6 - math.cos(a) * 0.28, 0.3 - math.sin(a) * 0.28, 0.45), (sx * 0.6 + math.cos(a) * 0.28, 0.3 + math.sin(a) * 0.28, 0.45), 0.01, 4)
        for sz in (-1, 1): g.cb(d, sx * 0.95, 1.0, sz * 0.38, 0.06, 1.2, 0.06, 0.008)
    sideext(g, Mat('roof', '#808088'), [(-0.75, 2.15), (0, 2.5), (0.8, 2.15), (0.8, 2.2), (0, 2.56), (-0.75, 2.2)], 2.5)
    g.cb(d, 0, 2.12, 0, 2.3, 0.06, 1.0, 0.005)
    n, a = art.sign(text, '#f0e8d8', c, 'jpbrush', border=False, ar=4.0, wear=0.4)
    for i in range(4):
        x = -0.75 + i * 0.5; g.panel(art.M(n, mode='cloth'), x, 1.92, 0.52, 0.47, 0.45, 0, (i / 4, 0, (i + 1) / 4, 1), two=True)
    g.cb(d, 0, 1.0, -0.38, 1.9, 0.5, 0.03, 0.005)
    g.cyl(steel('#b0b0b0', 0.3), -0.5, 1.0, -0.1, 0.2, 0.3, 16); g.cyl(steel('#909090', 0.3), -0.05, 1.0, -0.15, 0.14, 0.22, 14)
    for i in range(4): g.lathe(ceramic('#e8e0d0'), 0.5, 1.0 + i * 0.03, -0.1, [(0.04, 0), (0.1, 0.07), (0.09, 0.07)], 12)
    for i in range(5): g.cyl(Mat('plain', ['#3a1a10', '#c8a040', '#204020', '#a02010', '#d8d0c0'][i], 0.1), 0.2 + i * 0.12, 1.5, -0.3, 0.035, 0.22, 8)
    g.cb(d, 0.45, 1.47, -0.3, 0.8, 0.03, 0.15, 0)
    g.ball(lampglow(lc(2400), 10), 0, 1.95, 0, 0.05, 8); g.rod(rubber(), (0, 2.0, 0), (0, 2.12, 0), 0.005)
    for sx in (-1, 1):
        g.lathe(lampglow('#ff5020', 3), sx * 1.15, 1.75, 0.6, [(0.08, -0.2), (0.15, -0.1), (0.16, 0), (0.15, 0.1), (0.08, 0.2)], 12)
        for o in (-0.22, 0.19): g.cyl(paint('#111111'), sx * 1.15, 1.75 + o, 0.6, 0.085, 0.04, 10)
    L(g, (0, 1.8, 0.2), 2400, 4, rad=0.15, rng=10)
family('stall', _stall); family('stall2', _stall, '#1c2a5a', '焼鳥'); family('stall3', _stall, '#2a5a3a', 'おでん')

def _chochin(g, c='#ff4020'):
    r = 0.2; pr = [(r * (0.45 + 0.55 * math.sin(a)) + 0.006 * (j % 2), -r * 1.3 * math.cos(a)) for j, a in enumerate(np.linspace(0.1, PI - 0.1, 13))]
    g.lathe(glow(c, 2.6, z=1.0), 0, 0, 0, pr, 14)
    for sg in (-1, 1): g.cyl(paint('#111111'), 0, sg * r * 1.3 - 0.03, 0, r * 0.5, 0.06, 10)
family('chochin', _chochin, ground=False); family('chochin2', _chochin, '#ffc070', ground=False)

@piece()
def coffin(g):
    """One sleeping capsule of Cheap Hotel, front at z=+1."""
    f = Mat('fiberglass', '#c8c4b4'); w, h = 1.36, 1.4
    g.ext(f, rrect(w, h, 0.04, 2, 0, h / 2), 0.12, z=0.9, holes=[rrect(1.0, 0.95, 0.25, 4, 0, 0.72)], bev=0.02)
    g.box(f.k(0.8), -w / 2, 0, -1.1, w / 2, h, 0.9, 0, skip='Z')
    g.panel(paint('#1a1a1c', 0.9), 0, 0.72, 0.905, 1.05, 1.0)
    g.panel(Mat('stripe', '#8a8478', mode='cloth', sc=0.3), 0, 0.95, 0.93, 0.95, 0.5)
    g.cb(plastic('#303034'), 0.58, 0.5, 1.02, 0.08, 0.14, 0.02, 0.005); g.panel(glow('#30ff60', 3), 0.58, 0.6, 1.032, 0.04, 0.02)
    g.rod(chrome(r=0.25), (-0.6, 0.5, 1.06), (-0.6, 0.9, 1.06), 0.012)
@piece()
def coffinlit(g):
    coffin(g); g.add(Mat('stripe', '#ffb070', e=1.2, mode='emit', z=1.0, sc=0.3), cap(rrect(0.98, 0.93, 0.24, 4, 0, 0.72), 0.935))

# ------------------------------------------------------------------ Deane's office
@piece()
def aztec(g):
    """Neo-Aztec bookcase."""
    w = wood('#3a2418'); g.cb(w, 0, 0, 0, 1.3, 2.3, 0.4, 0.01)
    for i, (ww, hh) in enumerate(((1.4, 0.1), (1.1, 0.12), (0.8, 0.12), (0.5, 0.14))): g.cb(w if i % 2 == 0 else gold('#a08040', 0.4), 0, 2.3 + sum(q[1] for q in ((1.4, 0.1), (1.1, 0.12), (0.8, 0.12), (0.5, 0.14))[:i]), 0, ww, hh, 0.44 - i * 0.05, 0.01)
    g.panel(art.M('oldbooks'), 0, 1.25, 0.203, 1.0, 1.8)
    for sx in (-1, 1):
        g.cb(w, sx * 0.58, 0, 0.22, 0.16, 2.3, 0.06, 0.01)
        for j in range(8): g.ext(gold('#a08040', 0.4), [(-0.06, 0), (0.06, 0), (0, 0.1)], 0.02, sx * 0.58, 0.4 + j * 0.24, 0.25)
    for j in range(5): g.cb(w, 0, 0.33 + j * 0.45, 0.22, 1.05, 0.04, 0.06, 0.005)
    g.cb(w, 0, 0, 0.22, 1.3, 0.33, 0.06, 0.01)
@piece(ground=False)
def dali(g):
    """A melting clock; hangs on the wall, back at z=0."""
    u, v = np.meshgrid(np.linspace(-1, 1, 25), np.linspace(-1, 1, 25))
    r = np.sqrt(u ** 2 + v ** 2); k = np.where(r > 1, 1 / np.maximum(r, 1e-6), 1); x, y = u * k, v * k
    sag = np.clip(-y, 0, 1) ** 1.5
    X = x * 0.6 * (1 - 0.35 * sag) + 0.15 * sag; Y = y * 0.55 - sag * 0.7 + 0.08 * np.sin(x * 3)
    Z = 0.06 + 0.05 * (1 - np.minimum(r, 1) ** 2) + 0.12 * sag * np.sin(x * 4 + 1) + 0.1 * sag
    P = np.stack([X, Y, Z], -1); UV = np.stack([x * 0.5 + 0.5, y * 0.5 + 0.5], -1)
    g.add(art.M('clock', r=0.3), grid(P, UV))
    t = np.linspace(0, TAU, 48, endpoint=False); ex, ey = np.cos(t), np.sin(t); s_ = np.clip(-ey, 0, 1) ** 1.5
    g.tube(gold(), np.stack([ex * 0.6 * (1 - 0.35 * s_) + 0.15 * s_, ey * 0.55 - s_ * 0.7 + 0.08 * np.sin(ex * 3), 0.06 + 0.12 * s_ * np.sin(ex * 4 + 1) + 0.1 * s_], -1), 0.035, 8, loop=True)
@piece()
def typewriter(g):
    k = enamel('#1e2420'); sideext(g, k, [(-0.18, 0), (0.18, 0), (0.18, 0.06), (0.0, 0.14), (-0.05, 0.2), (-0.18, 0.2)], 0.4, bev=0.01)
    slope(g, art.M('keys'), (0.17, 0.065), (0.01, 0.136), 0.32)
    g.cyl(rubber(), -0.24, 0.23, -0.1, 0.03, 0.48, 12, axis='x'); g.add(art.M('paper'), quad((-0.1, 0.25, -0.12), (0.2, 0, 0), (0, 0.18, -0.06), uv=(0, 0, 1, 1)))
@piece()
def module(g):
    """Shipping module."""
    m = enamel('#c8ccd0'); g.cb(m, 0, 0, 0, 1.2, 0.78, 0.8, 0.05, seg=2)
    for sx in (-1, 1):
        g.cb(enamel('#2a5a9a'), sx * 0.4, -0.0, 0, 0.12, 0.79, 0.82, 0.01)
        g.cc(iron(), sx * 0.4, 0.5, 0.415, 0.07, 0.12, 0.03, 0.005)
    g.panel(art.M('warn2'), 0, 0.45, 0.403, 0.25, 0.25); g.panel(glow('#40c0ff', 2.5), 0.15, 0.2, 0.403, 0.12, 0.04)

# ------------------------------------------------------------------ Sprawl
def _junk(g, seed):
    """A heap of dead electronics, 2.2 m wide, backing onto z=-0.5."""
    R = random.Random(seed); g.box(paint('#151515', 0.9), -1.1, 0, -0.6, 1.1, 2.6, -0.3, 0, skip='zy')
    g.panel(art.M('junkwall' if seed % 2 else 'cables'), 0, 1.3, -0.29, 2.2, 2.6)
    y = 0.0
    while y < 2.5:
        x = -1.1; rowh = R.uniform(0.25, 0.5)
        while x < 1.0:
            w = min(R.uniform(0.3, 0.7), 1.15 - x); h = rowh * R.uniform(0.7, 1.0); d = R.uniform(0.3, 0.6); z = -0.3 + d / 2 + R.uniform(0, 0.25) * (1 - y / 3)
            with g.at(x + w / 2, y, z, R.uniform(-0.25, 0.25), rz=R.uniform(-0.06, 0.06)):
                t = R.random(); c = R.choice(['#b8b0a0', '#3a3c40', '#6a5a48', '#8a8c88', '#2a2a2c', '#5a4a3a', '#7a3a2a'])
                g.cb(plastic(c, 0.5) if t < 0.5 else enamel(c), 0, 0, 0, w * 0.95, h, d, 0.015)
                if t < 0.35: g.panel(Mat('plain', '#1a2024', 0.12), -w * 0.06, h / 2, d / 2 + 0.003, w * 0.65, h * 0.75)
                elif t < 0.6: g.panel(art.M(R.choice(['cockpitp', 'breakers', 'servers'])), 0, h / 2, d / 2 + 0.003, w * 0.85, h * 0.8, 0, (R.random() * 0.5, 0.2, 0.9, 0.6))
                elif t < 0.8: g.panel(art.M(R.choice(['vent', 'speaker', 'grille']), '#888888'), 0, h / 2, d / 2 + 0.003, min(w, h) * 0.8, min(w, h) * 0.8)
                else: g.floor(Mat('circuit'), -w * 0.4, -d * 0.4, w * 0.4, d * 0.4, h + 0.003)
            x += w
        y += rowh
    for _ in range(6): g.cable(rubber(R.choice(['#151515', '#802020', '#c0a020', '#204080'])), (R.uniform(-1, 1), R.uniform(1, 2.6), 0.3), (R.uniform(-1, 1), R.uniform(0.1, 1.5), 0.4), 0.3, 0.01)
for i in range(3): family(f'junk{i}', _junk, i, cell=0.4)
@piece()
def pylon(g):
    g.cb(enamel('#d0d0cc'), 0, 0, 0, 0.25, 2.3, 0.6, 0.03, seg=2); g.cb(iron(), 0, 0, 0, 0.4, 0.06, 0.75, 0.01)
    for sx in (-1, 1):
        g.cc(lampglow('#60c0ff', 3), sx * 0.127, 1.2, 0, 0.01, 1.8, 0.05, 0); g.panel(art.M('vent', '#999999'), sx * 0.127, 0.3, 0.15, 0.15, 0.3, sx * PI / 2)
@piece()
def vaultcab(g):
    m = enamel('#5a6068'); g.cb(m, 0, 0, 0, 1.5, 2.2, 0.9, 0.03, seg=2); g.cb(steel('#8a8e94', 0.35), 0, 0.15, 0.46, 1.2, 1.9, 0.06, 0.02)
    g.torus(chrome(r=0.2), 0, 1.1, 0.56, 0.22, 0.02, 24, 6, axis='z')
    for i in range(3): a = i * TAU / 3; g.rod(chrome(r=0.2), (0, 1.1, 0.56), (math.cos(a) * 0.3, 1.1 + math.sin(a) * 0.3, 0.56), 0.015)
    g.cyl(chrome(), 0, 1.1, 0.49, 0.05, 0.08, 12, axis='z'); g.panel(art.lit('data3', 2, z=1.0), 0, 1.7, 0.493, 0.5, 0.25)
    g.box(M('hazard'), -0.75, 0, 0.45, 0.75, 0.12, 0.46, 0)

# ------------------------------------------------------------------ bazaar
def _spices(g, seed):
    R = random.Random(seed); w = wood('#6a4428')
    for j in range(3):
        g.cb(w, 0, 0, 0.3 - j * 0.35, 2.4, 0.5 + j * 0.25, 0.36, 0.01)
        for i in range(6):
            x = -1.0 + i * 0.4; y = 0.5 + j * 0.25; z = 0.3 - j * 0.35; c = R.choice(['#c02a10', '#e0a010', '#8a4a1a', '#5a7a2a', '#e06a10', '#6a1a10', '#c8b080', '#a03a60'])
            g.lathe(Mat('hessian') if (i + j) % 2 else brass(), x, y, z, [(0.14, 0), (0.18, 0.12), (0.19, 0.16), (0.17, 0.16)], 12)
            g.add(Mat('spice', c), displace(lathe([(0.17, 0.15), (0.12, 0.22), (0.05, 0.3), (0, 0.32)], 12), 0.012, 20, i + j * 7), T(x, y, z))
family('spices', _spices, 1, cell=0.3); family('spices2', _spices, 2, cell=0.3)
def _mosaiclamp(g, c):
    """Turkish mosaic lamp hanging from y=0."""
    b = brass(); g.rod(b, (0, 0, 0), (0, -0.4, 0), 0.006, 4)
    g.lathe(b, 0, -0.5, 0, [(0.08, 0), (0.05, 0.06), (0.01, 0.12)], 10)
    m = lathe([(0.03, -0.2), (0.12, -0.15), (0.17, -0.05), (0.16, 0.05), (0.08, 0.12)], 14, uvfit=True); g.add(art.lit('mosaic', 2.2, c, z=1.0), m, T(0, -0.62, 0))
    g.lathe(b, 0, -0.95, 0, [(0, 0), (0.02, 0.06), (0.04, 0.13)], 8)
for i, c in enumerate(['#ffffff', '#ffc080', '#80c0ff', '#ff8080']): family(f'mlamp{i}', _mosaiclamp, c, ground=False)

# ------------------------------------------------------------------ orbit
@piece(ground=False)
def gweb(g):
    """A g-web hammock slung along z."""
    u, v = np.meshgrid(np.linspace(-1, 1, 9), np.linspace(0, 1, 17))
    wdt = 0.45 * np.sin(v * PI) ** 0.6 + 0.02
    P = np.stack([u * wdt, 0.5 + 0.5 * (2 * v - 1) ** 2 + u ** 2 * 0.2 * np.sin(v * PI), (v - 0.5) * 2.2], -1)
    g.add(Mat('netting', '#c8a060', sc=0.8), grid(P))
    for j in (0, -1): g.tube(cloth('#a08050'), P[:, j], 0.012, 5, caps=False)
    for sg in (-1, 1): g.rod(cloth('#a08050'), (0, 1.0, sg * 1.1), (0, 1.4, sg * 1.5), 0.012)
    g.add(cloth('#8a3a2a'), pillow(0.4, 0.3, 0.12), xf(0, 0.68, -0.6, rx=0.4))
@piece()
def scrubber(g):
    """Pink air scrubber."""
    p = enamel('#e070a0'); g.cb(p, 0, 0, 0, 0.8, 1.5, 0.6, 0.08, seg=3)
    g.panel(art.M('grille', '#f0c0d0'), 0, 0.95, 0.303, 0.6, 0.6); g.panel(art.M('vent', '#f0c0d0'), 0, 0.35, 0.303, 0.6, 0.35)
    g.pipe(steel(), [(0.2, 1.5, 0), (0.2, 1.9, 0), (0.2, 1.9, -0.4)], 0.08); g.pipe(steel(), [(-0.2, 1.5, 0.05), (-0.2, 2.1, 0.05)], 0.06)
    g.cyl(chrome(), 0.3, 1.38, 0.3, 0.05, 0.02, 12, axis='z'); g.panel(glow('#40ff80', 3), -0.25, 1.38, 0.303, 0.1, 0.03)
@piece()
def holotable(g):
    g.lathe(enamel('#4a4e54'), 0, 0, 0, [(0, 0), (0.45, 0), (0.45, 0.08), (0.25, 0.2), (0.2, 0.7), (0.5, 0.85), (0.5, 0.95), (0.42, 0.95), (0.4, 0.9), (0, 0.9)], 28)
    g.add(lampglow('#40c0ff', 4), disc(0.38, 24), T(0, 0.905, 0)); g.torus(glow('#40c0ff', 3), 0, 0.9, 0, 0.505, 0.01, 28, 4)
    L(g, (0, 1.3, 0), '#40c0ff', 1.5, rad=0.3)
@piece()
def pilotseat(g):
    f = steel('#6a6e72'); c = leather('#4a2e20')
    g.cb(f, 0, 0, 0, 0.3, 0.35, 0.3, 0.02); g.add(c, cushion(0.55, 0.14, 0.55, 0.3), T(0, 0.33, 0.02))
    with g.at(0, 0.85, -0.3, rx=PI / 2 - 0.2): g.add(c, cushion(0.55, 0.14, 0.85, 0.3), T(0, -0.07, 0)); g.cb(f, 0, -0.12, 0, 0.6, 0.05, 0.9, 0.01)
    g.add(c, cushion(0.3, 0.12, 0.22, 0.4), xf(0, 1.4, -0.45, rx=PI / 2 - 0.2))
    for sx in (-1, 1): g.cb(c, sx * 0.33, 0.6, 0, 0.08, 0.06, 0.45, 0.02); g.cb(f, sx * 0.33, 0.4, -0.1, 0.04, 0.2, 0.06, 0.005); g.beam(cloth('#c8a020'), (sx * 0.12, 1.25, -0.3), (sx * 0.1, 0.5, -0.15), 0.05, 0.01, 0)
    g.mark('seat', 0, 0.47, 0)
@piece()
def hatch(g):
    """Round pressure hatch, back at z=0."""
    m = enamel('#6a6c68'); ring(g, m, 0, 0, 0, 0.85, 1.1, 0.18, 40, 0.03); g.cyl(enamel('#8a8478'), 0, 0, 0.02, 0.86, 0.1, 40, bev=0.03, axis='z')
    bolts(g, steel(), 0, 0, 0.18, 0.98, 16, 0.025)
    g.torus(enamel('#b02a20'), 0, 0, 0.25, 0.3, 0.025, 28, 6, axis='z'); g.cyl(steel(), 0, 0, 0.1, 0.08, 0.16, 12, axis='z')
    for i in range(4): a = i * PI / 2 + 0.4; g.rod(enamel('#b02a20'), (0, 0, 0.25), (math.cos(a) * 0.3, math.sin(a) * 0.3, 0.25), 0.018)
    for i in range(8):
        a = i * TAU / 8
        with g.at(math.cos(a) * 0.75, math.sin(a) * 0.75, 0.14, rz=a): g.cc(steel(), 0, 0, 0, 0.2, 0.08, 0.06, 0.01)
@piece()
def dintable(g):
    """Clothed dining table."""
    c = cloth('#f0ece4'); u, v = np.meshgrid(np.linspace(0, TAU, 65), np.linspace(0, 1, 9))
    r = 0.72 + v * 0.12 + np.sin(u * 16) * 0.03 * v; y = 0.76 - v * 0.55
    m = grid(np.stack([np.sin(u) * r, y, np.cos(u) * r], -1), flip=True); g.add(c, m); g.add(c, disc(0.72, 32), T(0, 0.76, 0))
    g.cyl(iron(), 0, 0, 0, 0.05, 0.7, 8); g.cyl(iron(), 0, 0, 0, 0.35, 0.03, 16)
    for i in range(4):
        a = i * TAU / 4 + 0.4; x, z = math.sin(a) * 0.5, math.cos(a) * 0.5
        g.lathe(ceramic('#f4f2ec'), x, 0.76, z, [(0, 0.004), (0.08, 0.004), (0.13, 0.02), (0.08, 0.01), (0, 0.01)], 16)
        g.lathe(glass('#c0c8d0', 0.25), x * 0.7 + z * 0.3, 0.76, z * 0.7 - x * 0.3, [(0.035, 0), (0.004, 0.01), (0.004, 0.09), (0.035, 0.12), (0.04, 0.15), (0.032, 0.2)], 10)
    g.lathe(brass(), 0, 0.76, 0, [(0.06, 0), (0.015, 0.04), (0.012, 0.15)], 10); g.lathe(lampglow(lc(2200), 3), 0, 0.9, 0, [(0.1, 0), (0.06, 0.13)], 14)
    L(g, (0, 1.15, 0), 2300, 1.2, rad=0.08, rng=6)
@piece(ground=False)
def glider(g):
    """Microlight, nose toward +z."""
    for sx in (-1, 1):
        u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 4))
        P = np.stack([sx * u * 5, 1.2 + u * 0.3 + np.sin(v * PI) * 0.15, 1.5 - u * 3.2 - v * (3.0 - u * 2.2)], -1)
        m = grid(P); g.add(cloth('#f0f0f0'), m); g.add(cloth('#f0f0f0'), m.flip())
    g.rod(steel(), (0, 1.2, 1.5), (0, 1.2, -1.5), 0.04); g.rod(steel(), (0, 1.2, 0.3), (0, 0, 0), 0.03); g.rod(steel(), (0, 1.2, -0.5), (0, 0, 0), 0.03)
    g.ball(plastic('#e0e0e0'), 0, 0, 0, 0.35, 10, sc=(1, 1, 2.2))
@piece()
def parasol(g):
    g.cyl(wood('#8a6a48'), 0, 0, 0, 0.025, 2.5, 8); g.cyl(iron(), 0, 0, 0, 0.25, 0.06, 12)
    m = lathe([(1.4, 2.1), (0.7, 2.35), (0, 2.55)], 8, angle=20); g.add(cloth('#f0ece0'), m); g.add(cloth('#f0ece0'), m.flip())
@piece()
def lounger(g):
    w = wood('#a07850'); c = cloth('#f0ece4')
    g.cb(w, 0, 0.25, 0, 0.7, 0.06, 1.9, 0.01)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(w, sx * 0.3, 0, sz * 0.85, 0.05, 0.25, 0.05, 0.005)
    g.add(c, cushion(0.64, 0.08, 1.25, 0.2), T(0, 0.31, 0.3))
    with g.at(0, 0.33, -0.33, rx=0.7): g.add(c, cushion(0.64, 0.08, 0.7, 0.2), T(0, 0, -0.35)); g.cb(w, 0, -0.04, -0.35, 0.7, 0.04, 0.7, 0.005)
    g.mark('seat', 0, 0.4, 0)
@piece()
def deckchair(g):
    """Folding canvas chair."""
    w = wood('#a07850')
    for sx in (-0.28, 0.28):
        g.beam(w, (sx, 0, 0.4), (sx, 0.95, -0.4), 0.03, 0.04); g.beam(w, (sx * 1.1, 0, -0.4), (sx * 1.1, 0.45, 0.35), 0.03, 0.04)
    u, v = np.meshgrid(np.linspace(-0.26, 0.26, 5), np.linspace(0, 1, 10))
    P = np.stack([u, 0.45 + v * 0.5 - np.sin(v * PI) * 0.3, 0.35 - v * 0.75], -1); m = grid(P); c = cloth('#e8e0d0', 'stripe'); g.add(c, m); g.add(c, m.flip())
    g.mark('seat', 0, 0.42, 0)

# ------------------------------------------------------------------ Straylight
def scanmesh(src, tris=8000):
    import kit
    q = kit.load_scan('tmp', src, tris, 256); return Mesh(q.P, q.N, q.UV, q.I)

@piece()
def head(g):
    """The jewelled terminal: a platinum head crusted with cloisonné and pearls. Faces +z."""
    g.lathe(gold(), 0, 0, 0, [(0, 0), (0.17, 0), (0.17, 0.03), (0.13, 0.05), (0.1, 0.1), (0.12, 0.12), (0, 0.12)], 32)
    m = scanmesh('marble_bust_01', 9000); lo, hi = m.bounds(); k = 0.5 / (hi[1] - lo[1])
    m = m.xf(T(0, 0.12, 0) @ Sc(k)); m = Mesh(m.P, m.N, boxuv(m.P, m.N), m.I)
    g.add(Mat('brushed', '#c8ccd8', 0.28, 1.0, sc=0.3), m)
    lo_, hi_ = m.bounds(); H_ = hi_[1] - lo_[1]
    # cloisonné mantle over the shoulders
    sh = Mesh(m.P + m.N * 0.004, m.N, m.UV, m.I[(m.P[m.I][:, :, 1] < lo_[1] + H_ * 0.36).all(1)])
    g.add(Mat('cloisonne', sc=0.5), sh)
    R = random.Random(4); gems = [Mat('plain', c, 0.05, 0.2, e=0.6) for c in ('#c01020', '#1040c0', '#10a050', '#e0a020')]
    lo, hi = m.bounds(); H = hi[1] - lo[1]; c = m.P[m.P[:, 1] > lo[1] + H * 0.6].mean(0)
    idx = [i for i in range(len(m.P)) if m.P[i, 1] > lo[1] + H * 0.72 and not (m.N[i, 2] > 0.3 and m.P[i, 1] < lo[1] + H * 0.86)]
    for j, i in enumerate(R.sample(idx, min(90, len(idx)))):
        p = m.P[i] + m.N[i] * 0.004; g.ball(R.choice(gems) if j % 3 else ceramic('#f0ece4'), *p, R.uniform(0.006, 0.012), 6)
    back = [i for i in range(len(m.P)) if m.N[i, 2] < -0.7 and abs(m.P[i, 1] - (lo[1] + H * 0.7)) < 0.02]
    for t in np.linspace(-0.06, 0.06, 5):
        i = min(back, key=lambda i: abs(m.P[i, 0] - c[0] - t)); g.ball(Mat('plain', '#e0f0ff', 0.05, e=3), *m.P[i], 0.011, 8)
    for i in range(16): a = i * TAU / 16; g.ball(gems[i % 4], math.cos(a) * 0.15, 0.04, math.sin(a) * 0.15, 0.012, 6)
    band = m.P[np.abs(m.P[:, 1] - (lo[1] + H * 0.84)) < 0.01]; bc = band.mean(0); br = np.percentile(np.linalg.norm((band - bc)[:, [0, 2]], axis=1), 90)
    g.torus(gold(), bc[0], bc[1], bc[2], br, 0.008, 32, 6)
    for i in range(20):
        a = i * TAU / 20; g.ball(gems[i % 4] if i % 2 else ceramic('#f4f0e8'), bc[0] + math.cos(a) * (br + 0.006), bc[1], bc[2] + math.sin(a) * (br + 0.006), 0.011, 8)
        if i % 2 == 0: g.cyl(gold(), bc[0] + math.cos(a) * br, bc[1], bc[2] + math.sin(a) * br, 0.01, 0.05, 6, r2=0.001)
@piece()
def throne(g):
    """Ashpool's great chair."""
    v = Mat('tufted', '#5a1018'); w = Mat('dwood')
    g.cb(w, 0, 0.05, 0, 1.0, 0.3, 0.9, 0.03); g.add(v, cushion(0.75, 0.14, 0.75, 0.3), T(0, 0.33, 0.05))
    g.ext(v, [(-0.45, 0.3), (0.45, 0.3), (0.5, 1.5), (0.3, 1.9), (0, 2.0), (-0.3, 1.9), (-0.5, 1.5)], 0.18, z=-0.45, bev=0.05, seg=2)
    g.ext(w, [(-0.5, 0.1), (0.5, 0.1), (0.56, 1.5), (0.34, 1.96), (0, 2.08), (-0.34, 1.96), (-0.56, 1.5)], 0.06, z=-0.5, bev=0.02)
    for sx in (-1, 1): g.cb(v, sx * 0.45, 0.3, 0.05, 0.16, 0.38, 0.8, 0.06, seg=3); g.ball(gold(), sx * 0.45, 0.6, 0.46, 0.07, 10); g.ball(gold(), sx * 0.5, 1.6, -0.45, 0.06, 10)
    g.ball(gold(), 0, 2.12, -0.46, 0.08, 12); g.mark('seat', 0, 0.47, 0.05)
@piece()
def cryo(g):
    """Cryogenic berth."""
    m = enamel('#c8ccd0'); g.cb(iron('#3a3e44'), 0, 0, 0, 1.0, 0.4, 2.3, 0.03)
    g.add(m, superellipsoid(1.0, 0.5, 2.3, 0.4), T(0, 0.6, 0)); g.add(glass('#80c0ff', 0.35), superellipsoid(0.8, 0.5, 1.7, 0.6), T(0, 0.8, 0.1))
    g.cb(lampglow('#60b0ff', 2), 0, 0.84, 0.1, 0.5, 0.02, 1.3, 0)
    for sx in (-1, 1): g.cc(glow('#60b0ff', 3), sx * 0.505, 0.25, 0, 0.01, 0.03, 1.8, 0)
    g.panel(art.lit('data0', 1.5, z=1.0), 0, 0.22, 1.153, 0.4, 0.2)
@piece()
def straycart(g):
    """Straylight service cart, nose +z."""
    b = brass(); g.cb(Mat('dwood'), 0, 0.25, 0, 1.0, 0.1, 1.8, 0.02); g.add(Mat('tufted', '#5a1018'), cushion(0.9, 0.15, 0.6, 0.3), T(0, 0.35, -0.3))
    g.add(Mat('tufted', '#5a1018'), cushion(0.9, 0.12, 0.6, 0.3), xf(0, 0.75, -0.7, rx=PI / 2 - 0.15))
    for sx in (-1, 1):
        for sz in (-1, 1): g.cyl(rubber(), sx * 0.5 - 0.04, 0.2, sz * 0.65, 0.2, 0.08, 16, axis='x'); g.cyl(b, sx * 0.5 - 0.05, 0.2, sz * 0.65, 0.1, 0.1, 10, axis='x')
        g.rod(b, (sx * 0.48, 0.35, 0.85), (sx * 0.48, 1.0, 0.7), 0.02)
    g.rod(b, (-0.48, 1.0, 0.7), (0.48, 1.0, 0.7), 0.02); g.ball(lampglow('#ffe0a0', 6), 0, 0.6, 0.9, 0.08, 10)
@piece()
def crab(g):
    """Gardening crab."""
    m = enamel('#c8c0a8'); g.add(m, superellipsoid(0.5, 0.22, 0.4, 0.6), T(0, 0.3, 0))
    for sx in (-1, 1):
        for i in range(3):
            z = -0.12 + i * 0.12; g.tube(steel(), [(sx * 0.2, 0.3, z), (sx * 0.38, 0.4, z * 1.5), (sx * 0.45, 0, z * 2)], 0.018, 6, r2=0.008)
        g.tube(steel(), [(sx * 0.12, 0.3, 0.15), (sx * 0.2, 0.35, 0.32)], 0.02); g.ball(m, sx * 0.2, 0.35, 0.36, 0.05, 8, sc=(1, 0.7, 1.5))
        g.ball(glow('#40c0ff', 4), sx * 0.08, 0.36, 0.19, 0.02, 8)
@piece()
def nest(g):
    """Paper wasp nest, centred."""
    g.add(Mat('paper', '#8a8478', r=0.95), displace(lathe([(0, -0.35), (0.12, -0.3), (0.24, -0.12), (0.26, 0.05), (0.2, 0.22), (0.06, 0.32), (0, 0.33)], 20), 0.03, 9, 3))
    g.add(paint('#0a0a0a', 1), disc(0.05, 10).flip(), T(0, -0.352, 0))
@piece()
def fireplace(g):
    st = Mat('ashlar', '#c0b8b0'); g.box(st, -1.1, 0, -0.3, -0.6, 1.3, 0.3, 0.02); g.box(st, 0.6, 0, -0.3, 1.1, 1.3, 0.3, 0.02); g.box(st, -1.1, 1.0, -0.3, 1.1, 1.3, 0.3, 0.02)
    g.box(Mat('dwood'), -1.25, 1.3, -0.3, 1.25, 1.4, 0.4, 0.02); g.box(paint('#151210', 0.9), -0.6, 0, -0.3, 0.6, 1.0, -0.2, 0); g.box(st, -1.2, 0, 0.3, 1.2, 0.06, 0.7, 0.01)
    for i in range(3): g.rod(Mat('bark'), (-0.35, 0.1 + i * 0.05, 0.1 - i * 0.1), (0.35, 0.12, 0.0 + i * 0.05 - 0.1), 0.06, 8)
    g.box(glow('#ff5010', 4), -0.35, 0.0, -0.15, 0.35, 0.05, 0.15, 0)
@piece()
def hover(g):
    """Hovercraft, nose +z."""
    g.add(rubber('#202022'), superellipsoid(7, 1.4, 12, 0.5, 0.4), T(0, 0.7, 0)); g.cb(enamel('#d8d8d4'), 0, 1.3, 0, 6, 0.5, 10.5, 0.15)
    g.add(enamel('#e8e8e4'), superellipsoid(4.6, 2.2, 7, 0.35), T(0, 2.6, 0.8)); g.cb(enamel('#c02a20'), 0, 2.0, 0.8, 4.65, 0.3, 6.6, 0.05)
    for sx in (-1, 1):
        for i in range(6): g.panel(Mat('plain', '#101820', 0.08, 0.5), sx * 2.31, 2.9, -1.6 + i * 0.95, 0.75, 0.6, sx * PI / 2)
        g.torus(enamel('#d8d8d4'), sx * 1.6, 3.4, -4.2, 1.4, 0.2, 24, 8, axis='z'); g.cyl(iron(), sx * 1.6, 3.4, -4.4, 0.25, 0.4, 10, axis='z')
        for j in range(4):
            with g.at(sx * 1.6, 3.4, -4.2, rz=j * PI / 2 + 0.3): g.cc(iron(), 0.7, 0, 0, 1.2, 0.3, 0.04, 0)
    g.panel(Mat('plain', '#101820', 0.08, 0.5), 0, 2.95, 4.31, 3.2, 0.6)
@piece(ground=False)
def gull(g):
    w = paint('#e8e8e8', 0.8); g.ball(w, 0, 0, 0, 0.08, 8, sc=(1, 1, 3))
    for sx in (-1, 1):
        P = np.array([[[0, 0, 0.1], [sx * 0.3, 0.1, 0.12], [sx * 0.7, 0.02, -0.05]], [[0, 0, -0.1], [sx * 0.3, 0.1, -0.1], [sx * 0.7, 0.02, -0.1]]])
        m = grid(P); g.add(w, m); g.add(w, m.flip())
def _container(g, c):
    m = Mat('container', c); k = enamel(c).k(0.7)
    g.box(m, -1.2, 0.1, -3.0, 1.2, 2.5, 3.0, 0)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(k, sx * 1.17, 0, sz * 2.98, 0.14, 2.6, 0.14, 0.01)
        for y in (0, 2.48): g.cb(k, sx * 1.18, y, 0, 0.1, 0.12, 6.0, 0)
    for sz in (-1, 1):
        for y in (0, 2.48): g.cb(k, 0, y, sz * 2.99, 2.4, 0.12, 0.1, 0)
    for x in (-0.8, -0.3, 0.3, 0.8): g.rod(steel(), (x, 0.15, 3.04), (x, 2.45, 3.04), 0.02, 6)
for i, c in enumerate(['#8a3024', '#28487a', '#3a6a44', '#a07a28', '#6a6c70']): family(f'cont{i}', _container, c, cell=1.2)
@piece()
def sedan(g):
    """An old saloon car, nose +z."""
    b = enamel('#c8c0a0')
    secs = []
    for z, w, h0, h1 in ((-2.3, 0.8, 0.35, 0.85), (-2.1, 0.88, 0.3, 0.95), (1.2, 0.9, 0.3, 0.95), (2.2, 0.85, 0.32, 0.88), (2.35, 0.78, 0.38, 0.8)):
        r = rrect(w * 2, h1 - h0, 0.12, 3, 0, (h0 + h1) / 2); secs.append(np.c_[r, np.full(len(r), z)])
    g.add(b, loft(secs))
    secs = []
    for z, w, h1 in ((-1.4, 0.78, 0.97), (-0.9, 0.68, 1.42), (0.4, 0.68, 1.42), (1.0, 0.78, 0.97)):
        r = A([(-0.8, 0.93), (0.8, 0.93), (w, h1), (-w, h1)]); secs.append(np.c_[r, np.full(len(r), z)])
    g.add(Mat('plain', '#101418', 0.06, 0.6), loft(secs)); g.cb(b, 0, 1.41, -0.25, 1.36, 0.05, 1.3, 0.02)
    for sx in (-1, 1):
        g.beam(b, (sx * 0.8, 0.95, -0.25), (sx * 0.68, 1.42, -0.25), 0.08, 0.04)
        for z in (-1.45, 1.45): g.cyl(rubber(), sx * 0.8 - 0.12, 0.33, z, 0.33, 0.24, 18, bev=0.05, axis='x'); g.cyl(chrome(r=0.2), sx * 0.8 - 0.13, 0.33, z, 0.18, 0.26, 12, axis='x')
        g.cyl(lampglow('#fff0d0', 3), sx * 0.55, 0.68, 2.33, 0.1, 0.04, 12, axis='z'); g.cc(glow('#ff2010', 2), sx * 0.6, 0.7, -2.31, 0.3, 0.1, 0.03, 0)
    for z in (-2.33, 2.38): g.cc(chrome(r=0.2), 0, 0.42, z, 1.7, 0.12, 0.1, 0.03)
    g.cc(chrome(r=0.2), 0, 0.66, 2.35, 0.7, 0.2, 0.04, 0.01)
