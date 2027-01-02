"""Small odds and ends that the game scatters through each place (js/dressing.js).
Built with the other kits: blender -b --python props.py -- clutter"""
import math
import numpy as np
import geo
from geo import norm

BOOKS = ['#7a2e2a', '#2e4a5a', '#4a5a32', '#8a6a3a', '#5a3a4a', '#a08060', '#3a3a48']
PAPER = '#e8e2d0'


def book(m, at, w, t, d, col, ry=0):
    with m(at, (0, ry, 0)):
        m.box((0, t / 2, 0.004), (w - 0.012, t - 0.01, d - 0.012), 'plain', PAPER)
        for y in (0.003, t - 0.003): m.box((0, y, 0), (w, 0.006, d), 'plain', col)
        m.box((-w / 2 + 0.004, t / 2, 0), (0.008, t, d), 'plain', col)


def bottle(m, at, r, h, col, mat='gloss'):
    m.lathe([(0, 0), (r, 0), (r, h * .6), (r * .4, h * .8), (r * .35, h), (0, h)], at, mat, col, 10)


def register(model, rock):
    reg = model('clutter')

    # ---------------------------------------------------------------- indoors
    @reg
    def bookpile(m):
        r = np.random.default_rng(1); y = 0
        for i in range(6):
            t = r.uniform(0.03, 0.06); w = r.uniform(0.2, 0.28) * (1 - i * 0.04)
            book(m, (r.uniform(-.02, .02), y, r.uniform(-.02, .02)), w * 0.75, t, w, BOOKS[r.integers(7)], r.uniform(-25, 25)); y += t
        book(m, (0.26, 0, 0.08), 0.16, 0.035, 0.22, BOOKS[2], 50)

    @reg
    def papers(m):
        r = np.random.default_rng(2)
        for i in range(7):
            with m((r.uniform(-.25, .25), 0.004 + i * 0.002, r.uniform(-.2, .2)), (0, r.uniform(0, 180), 0)):
                m.quad((0, 0, 0), 0.21, 0.28, 'plain', PAPER if i % 3 else '#d8ccb0', rot=(-90, 0, 0))
                for j in range(6): m.quad((-0.01, 0.0008, -0.09 + j * 0.03), 0.14 * r.uniform(.6, 1), 0.006, 'plain', '#6a6a70', rot=(-90, 0, 0))
        for i in range(2): m.ball((0.3 - i * 0.55, 0.035, 0.15 * i), 0.04, 'plain', PAPER, 8, bump=0.35, seed=i)

    @reg
    def shoes(m):
        for s, a in ((-1, 8), (1, -14)):
            with m((s * 0.07, 0, s * 0.03), (0, a, 0)):
                m.box((0, 0.01, 0), (0.09, 0.02, 0.25), 'plain', '#1e1814', 0.008)
                m.ball((0, 0.04, 0.03), (0.045, 0.035, 0.1), 'leather', '#6a4030', 10); m.ball((0, 0.06, -0.06), (0.043, 0.055, 0.065), 'leather', '#6a4030', 10)

    @reg
    def basket(m):
        m.lathe([(0, 0), (0.17, 0), (0.22, 0.3), (0.23, 0.32), (0.21, 0.32), (0.16, 0.03), (0, 0.03)], (0, 0, 0), 'carpet', '#b08a58', 18, mod=lambda A, R, Y: (R * (1 + 0.02 * np.sin(A * 9)), Y))
        m.ball((0.03, 0.27, 0), (0.17, 0.09, 0.15), 'linen', '#a8b0c0', 12, bump=0.25, seed=3); m.ball((-0.08, 0.3, 0.06), (0.1, 0.07, 0.1), 'linen', '#b06050', 10, bump=0.25, seed=4)

    @reg
    def toyblocks(m):
        r = np.random.default_rng(5); cols = ['#b03a2a', '#2a5a9a', '#d0a030', '#3a7a4a', '#c8a878']
        for i in range(9):
            a = r.uniform(0, 6.28); d = r.uniform(0.05, 0.3) if i > 2 else 0
            y = 0.03 + (i * 0.06 if i < 3 else 0)
            m.box((math.cos(a) * d, y, math.sin(a) * d), (0.06, 0.06, 0.06 if i % 3 else 0.12), 'wood', cols[i % 5], 0.005, rot=(0, r.uniform(0, 90), 0))
        m.ball((0.1, 0.06, 0.32), 0.06, 'gloss', '#a83a30', 12)

    @reg
    def boxes(m):
        r = np.random.default_rng(6)
        for x, y, z, w, h, d in ((0, 0, 0, .5, .36, .4), (0.03, .36, 0, .38, .28, .32), (0.45, 0, .05, .3, .26, .3)):
            with m((x, y, z), (0, r.uniform(-12, 12), 0)):
                m.box((0, h / 2, 0), (w, h, d), 'plain', '#a88458', 0.006); m.box((0, h + 0.001, 0), (0.06, 0.003, d + 0.002), 'plain', '#c8b088')
                m.quad((w * 0.2, h * 0.55, d / 2 + 0.002), w * 0.3, h * 0.3, 'plain', PAPER)

    @reg
    def broom(m):
        with m((0, 0, 0.12), (-10, 0, 0)):
            m.cyl((0, 0.3, 0), 0.014, 1.15, 'wood', '#b98a5c', 8)
            m.lathe([(0.13, 0), (0.11, 0.12), (0.05, 0.28), (0.02, 0.34), (0, 0.34)], (0, 0, 0), 'carpet', '#c0a060', 12, sz=0.4)
            m.cyl((0, 0.22, 0), 0.075, 0.02, 'plain', '#8a2a20', 10)

    @reg
    def sack(m):
        m.lathe([(0, 0), (0.2, 0.01), (0.25, 0.12), (0.23, 0.32), (0.14, 0.46), (0.05, 0.52), (0.08, 0.6), (0, 0.58)], (0, 0, 0), 'linen', '#b8a888', 16, sz=0.75,
                mod=lambda A, R, Y: (R * (1 + 0.08 * np.sin(A * 5 + Y * 9) + 0.05 * np.sin(A * 11)), Y))
        m.cyl((0, 0.5, 0), 0.06, 0.025, 'plain', '#6a5030', 10)

    @reg
    def bottles(m):
        r = np.random.default_rng(7)
        for i in range(6):
            a = i * 2.4; d = 0.06 + 0.03 * i
            bottle(m, (math.cos(a) * d, 0, math.sin(a) * d), r.uniform(0.035, 0.06), r.uniform(0.18, 0.36), ['#3a5a3a', '#6a3a18', '#8a9aa0', '#4a5a7a'][i % 4])
        m.cyl((0.25, 0, -0.1), 0.09, 0.2, 'gloss', '#b8a888', 12); m.cyl((0.25, 0.2, -0.1), 0.07, 0.03, 'wood', '#8a6a4a', 10)

    @reg
    def satchel(m):
        m.box((0, 0.14, 0), (0.38, 0.28, 0.12), 'leather', '#7a4a2a', 0.03, seg=2); m.box((0, 0.2, 0.065), (0.38, 0.17, 0.02), 'leather', '#6a3e22', 0.008)
        for s in (-1, 1): m.box((s * 0.1, 0.13, 0.078), (0.03, 0.12, 0.008), 'leather', '#4a2a18'); m.box((s * 0.1, 0.12, 0.083), (0.04, 0.03, 0.008), 'steel', '#c9a04a')
        m.tube([(-0.18, 0.25, 0), (-0.1, 0.36, 0), (0.1, 0.36, 0), (0.18, 0.25, 0)], 0.01, 'leather', '#4a2a18', 5, n=8)

    @reg
    def wastebin(m):
        m.lathe([(0, 0), (0.12, 0), (0.15, 0.32), (0.155, 0.33), (0.14, 0.33), (0.11, 0.02), (0, 0.02)], (0, 0, 0), 'metal', '#6a7a70', 16)
        for i in range(5): m.ball((math.cos(i * 2.4) * 0.07, 0.3 + (i % 2) * 0.04, math.sin(i * 2.4) * 0.07), 0.05, 'plain', PAPER, 8, bump=0.35, seed=i)

    @reg
    def candles(m):
        r = np.random.default_rng(8)
        m.lathe([(0, 0), (0.16, 0), (0.18, 0.02), (0, 0.012)], (0, 0, 0), 'steel', '#8a7040', 14)
        for i in range(5):
            a = i * 2.4; d = 0 if i == 0 else 0.1; h = r.uniform(0.08, 0.24); x, z = math.cos(a) * d, math.sin(a) * d
            m.cyl((x, 0.01, z), 0.028, h, 'wax', '#e8dcc0', 10); m.ball((x, h + 0.04, z), (0.01, 0.022, 0.01), 'glow', '#ffa040', 6)

    @reg
    def debris(m):
        r = np.random.default_rng(9)
        for i in range(4): m.box((r.uniform(-.3, .3), 0.015 + i * 0.02, r.uniform(-.2, .2)), (r.uniform(0.5, 0.9), 0.025, 0.12), 'planks', '#908070', rot=(r.uniform(-4, 4), r.uniform(0, 180), r.uniform(-5, 5)))
        for i in range(10): m.ball((r.uniform(-.5, .5), 0.015, r.uniform(-.4, .4)), (0.05, 0.02, 0.04), 'plaster', '#b0a898', 6, bump=0.3, seed=i)

    @reg
    def umbrella(m):
        m.lathe([(0, 0), (0.11, 0), (0.12, 0.5), (0.125, 0.51), (0.11, 0.51), (0.1, 0.02), (0, 0.02)], (0, 0, 0), 'gloss', '#4a6a7a', 14)
        for i, c in enumerate(('#202028', '#7a2a2a')):
            with m((i * 0.06 - 0.03, 0.05, 0), (0, i * 120, 8)):
                m.lathe([(0.01, 0), (0.045, 0.5), (0.03, 0.68), (0, 0.7)], (0, 0, 0), 'linen', c, 8, mod=lambda A, R, Y: (R * (1 + 0.2 * np.cos(A * 4)), Y))
                m.tube([(0, 0.68, 0), (0, 0.85, 0), (0.05, 0.9, 0), (0.1, 0.85, 0)], 0.012, 'wood', '#6e4a30', 6, n=8)

    @reg
    def houseplant(m):
        m.lathe([(0, 0), (0.13, 0), (0.18, 0.3), (0.2, 0.3), (0.2, 0.35), (0, 0.33)], (0, 0, 0), 'plain', '#a85a38', 14)
        from trees import crown
        crown(m, (0, 0.75, 0), (0.3, 0.4, 0.3), 'oak', 22, 0.45, 17)
        m.cyl((0, 0.3, 0), 0.02, 0.5, 'plain', '#5a4a30', 5)

    @reg
    def radiator(m):
        """Cast against a wall behind it (-z)."""
        for i in range(12): m.box((-0.4 + i * 0.073, 0.4, 0), (0.05, 0.6, 0.16), 'gloss', '#c8c4b8', 0.02)
        for y in (0.16, 0.64): m.cyl((-0.45, y, 0), 0.03, 0.9, 'gloss', '#c8c4b8', 8, rot=(0, 0, -90))
        for s in (-1, 1): m.box((s * 0.38, 0.06, 0), (0.05, 0.12, 0.14), 'gloss', '#c8c4b8')
        m.cyl((0.5, 0, 0), 0.015, 0.2, 'steel', '#c9a04a', 6)

    # ---------------------------------------------------------------- machines
    @reg
    def reels(m):
        r = np.random.default_rng(10)
        for i in range(6):
            x, z = r.uniform(-.02, .02), r.uniform(-.02, .02)
            m.cyl((x, i * 0.035, z), 0.15, 0.03, 'plain', ['#5a6a80', '#8a8a90', '#7a4a40'][i % 3], 18); m.cyl((x, i * 0.035 + 0.03, z), 0.05, 0.004, 'steel', '#bbbbbb', 10)
        m.cyl((0.32, 0, 0.1), 0.15, 0.03, 'plain', '#5a6a80', 18)

    @reg
    def cardboxes(m):
        for i, (x, y) in enumerate(((0, 0), (0.02, 0.13), (-0.01, 0.26), (0.3, 0))):
            with m((x, y, 0), (0, i * 7 - 8, 0)):
                m.box((0, 0.065, 0), (0.22, 0.13, 0.4), 'plain', '#b8a888', 0.004); m.quad((0, 0.07, 0.202), 0.12, 0.06, 'plain', '#e0e0d8')
                m.quad((0, 0.07, 0.203), 0.08, 0.012, 'plain', ['#a03030', '#305080'][i % 2])

    @reg
    def cablecoil(m):
        for k, c in enumerate(('#1c1e22', '#3a2420')):
            a = np.linspace(0, 6.283 * 4, 44); rr = 0.22 + 0.03 * np.sin(a * 0.7 + k) - k * 0.05
            m.tube(np.stack([np.cos(a) * rr, 0.02 + a * 0.004 + k * 0.01, np.sin(a) * rr], 1), 0.018, 'plain', c, 5)
        m.tube([(0.22, 0.02, 0), (0.5, 0.02, 0.2), (0.8, 0.02, 0.1), (1.0, 0.02, 0.3)], 0.018, 'plain', '#1c1e22', 6, n=10)

    @reg
    def trolley(m):
        for y in (0.2, 0.8): m.box((0, y, 0), (0.8, 0.03, 0.5), 'steel', '#8a9098', 0.008)
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.cyl((sx * 0.38, 0.08, sz * 0.23), 0.015, 0.85, 'steel', '#8a9098', 6); m.cyl((sx * 0.38 - 0.015, 0.05, sz * 0.23), 0.05, 0.03, 'plain', '#1a1a1a', 10, rot=(0, 0, -90))
        m.box((-0.15, 0.95, 0), (0.36, 0.27, 0.34), 'metal', '#707a84', 0.01); m.quad((-0.15, 0.95, 0.172), 0.3, 0.2, 'panel', uv=(0.5, 0.25, 1.0, 0.5))
        m.box((0.22, 0.86, 0.02), (0.2, 0.09, 0.3), 'plain', '#d8d8c8')
        for i in range(3): m.box((-0.22 + i * 0.22, 0.3, 0), (0.16, 0.17, 0.36), 'plain', ['#5a6a80', '#7a4a40', '#6a7a6a'][i], 0.005)

    @reg
    def canister(m):
        for i, (x, z, h) in enumerate(((0, 0, 1.1), (0.3, 0.08, 0.9), (0.12, 0.3, 0.7))):
            m.lathe([(0, 0), (0.12, 0), (0.13, 0.03), (0.13, h - 0.15), (0.09, h - 0.05), (0.03, h), (0, h)], (x, 0, z), 'gloss', ['#5a7a6a', '#7a8088', '#8a5a40'][i], 16)
            m.cyl((x, h, z), 0.02, 0.08, 'steel', '#c9a04a', 8); m.cyl((x, h * 0.6, z), 0.133, 0.08, 'plain', '#c8c8c0', 16, caps=False)

    @reg
    def toolbox(m):
        m.box((0, 0.11, 0), (0.5, 0.22, 0.24), 'metal', '#8a3a30', 0.01); m.box((0, 0.235, 0), (0.5, 0.04, 0.24), 'metal', '#7a3028', 0.01)
        m.tube([(-0.1, 0.25, 0), (-0.08, 0.3, 0), (0.08, 0.3, 0), (0.1, 0.25, 0)], 0.012, 'steel', '#aaaaaa', 6)
        m.box((0.1, 0.01, 0.25), (0.25, 0.015, 0.03), 'steel', '#aaaaaa', rot=(0, 30, 0))

    @reg
    def printout(m):
        m.box((0, 0.06, 0), (0.38, 0.12, 0.28), 'plain', '#dcdcd0', 0.004)
        for i in range(5): m.box((0.3 + i * 0.2, 0.01 + (0.05 if i == 0 else 0), 0.02 * i), (0.24, 0.004, 0.28), 'plain', '#d4d8cc' if i % 2 else '#e4e4dc', rot=(0, i * 6, -25 if i == 0 else (4 if i % 2 else -4)))

    # ---------------------------------------------------------------- outdoors
    @reg
    def twigs(m):
        r = np.random.default_rng(11)
        for i in range(4):
            a = r.uniform(0, 6.28); L = r.uniform(0.3, 0.8); c = np.array([r.uniform(-.4, .4), 0.03 + i * 0.008, r.uniform(-.4, .4)]); d = np.array([math.cos(a), 0, math.sin(a)])
            pts = [c - d * L / 2, c + [0, 0.03, 0] + r.normal(0, .04, 3) * [1, 0, 1], c + d * L / 2]
            m.tube(pts, [0.018, 0.013, 0.005], 'wood', '#6a5440', 5, caps=False)
            e = norm(d + r.normal(0, .7, 3) * [1, 0.1, 1]); m.tube([pts[1], pts[1] + e * L * 0.35], [0.009, 0.004], 'wood', '#6a5440', 4, caps=False)

    @reg
    def stones(m):
        r = np.random.default_rng(12)
        for i in range(7):
            s = r.uniform(0.05, 0.16); a = r.uniform(0, 6.28); d = r.uniform(0, 0.5)
            with m((math.cos(a) * d, 0, math.sin(a) * d), (0, r.uniform(0, 360), 0)): rock(m, (s * 1.3, s * 0.8, s), 70 + i, 'rock', '#8a8680', 6, lo=True)

    @reg
    def mushrooms(m):
        r = np.random.default_rng(13)
        for i in range(7):
            a = i * 2.4; d = 0.04 + 0.035 * i; h = r.uniform(0.06, 0.16); x, z = math.cos(a) * d, math.sin(a) * d
            m.cyl((x, -0.02, z), h * 0.14, h + 0.02, 'flesh', '#d8d0c0', 6, caps=False)
            m.lathe([(0, -h * .05), (h * .5, 0), (h * .42, h * .2), (h * .2, h * .32), (0, h * .35)], (x, h, z), 'flesh', ['#9a6a40', '#b08a60', '#8a4a30'][i % 3], 10)

    @reg
    def branch(m):
        pts = [(-1.2, 0.06, 0), (-0.4, 0.1, 0.1), (0.4, 0.08, -0.05), (1.2, 0.04, 0.1)]
        m.tube(pts, [0.08, 0.07, 0.05, 0.02], 'bark', '#a89888', 10, n=8)
        for p, e in (((-0.4, 0.1, 0.1), (0.2, 0.25, 0.7)), ((0.3, 0.08, 0), (0.9, 0.05, -0.6)), ((0.7, 0.07, 0.02), (1.2, 0.3, 0.4))): m.tube([p, e], [0.035, 0.008], 'bark', '#a89888', 6, caps=False)

    @reg
    def rubble(m):
        r = np.random.default_rng(14)
        for i in range(6):
            s = r.uniform(0.15, 0.4); a = r.uniform(0, 6.28); d = r.uniform(0.1, 0.8)
            m.box((math.cos(a) * d, s * 0.3, math.sin(a) * d), (s * 1.5, s * 0.8, s), 'blocks', '#8a847c', rot=(r.uniform(-15, 15), r.uniform(0, 180), r.uniform(-15, 15)))
        m.cyl((-0.3, 0.3, 0.9), 0.32, 0.6, 'blocks', '#a8a098', 18, rot=(0, 30, -90))

    @reg
    def urn(m):
        m.lathe([(0, 0), (0.14, 0), (0.16, 0.04), (0.26, 0.3), (0.27, 0.45), (0.2, 0.62), (0.12, 0.7), (0.15, 0.78), (0.12, 0.78), (0.1, 0.7), (0, 0.68)], (0, 0, 0), 'smooth', '#a89888', 20)
        m.lathe([(0, 0), (0.1, 0), (0.18, 0.15), (0.17, 0.3), (0.1, 0.38), (0.11, 0.42), (0, 0.4)], (0.4, 0, 0.15), 'smooth', '#988878', 16)

    @reg
    def pelts(m):
        for i in range(3): m.ball((i * 0.05, 0.07 + i * 0.1, 0), (0.5 - i * 0.06, 0.09, 0.36 - i * 0.03), 'fur', ['#8a7a6c', '#a89888', '#988878'][i], 16, rot=(0, i * 25, 0), bump=0.15, seed=30 + i)

    @reg
    def pods(m):
        r = np.random.default_rng(15)
        for i in range(6):
            a = i * 2.4; d = 0.1 + 0.08 * i; s = r.uniform(0.07, 0.14)
            m.ball((math.cos(a) * d, s * 0.8, math.sin(a) * d), (s, s * 1.1, s), 'flesh', ['#5e564e', '#6e6256', '#544e48'][i % 3], 10, bump=0.12, seed=i)

    @reg
    def apples(m):
        r = np.random.default_rng(16)
        for i in range(8): m.ball((r.uniform(-.6, .6), 0.035, r.uniform(-.6, .6)), (0.045, 0.04, 0.045), 'flesh', ['#8a2a20', '#9a7a30', '#7a3020'][i % 3], 8)

    @reg
    def haybale(m):
        m.box((0, 0.22, 0), (0.95, 0.44, 0.5), 'carpet', '#c8a860', 0.05, seg=2)
        for s in (-1, 1): m.box((s * 0.25, 0.22, 0), (0.015, 0.45, 0.51), 'plain', '#6a5030')

    @reg
    def shards(m):
        r = np.random.default_rng(17)
        for i in range(7):
            a = r.uniform(0, 6.28); d = r.uniform(0, 0.5); L = r.uniform(0.15, 0.5); w = L * 0.25
            v, t, u = geo.lathe([(w, -0.05), (w * 0.8, L * 0.6), (0, L)], 7)
            m.raw((v, t, u * [w * 3, L / 2]), 'rock', '#8a8490', (math.cos(a) * d, 0, math.sin(a) * d), (r.uniform(-30, 30), 0, r.uniform(-30, 30)), uv='keep')

    # ---------------------------------------------------------------- the street, identical everywhere
    @reg
    def hydrant(m):
        m.lathe([(0, 0), (0.15, 0), (0.15, 0.05), (0.1, 0.08), (0.1, 0.55), (0.13, 0.57), (0.13, 0.6), (0.1, 0.62), (0.06, 0.7), (0.02, 0.72), (0.02, 0.76), (0, 0.76)], (0, 0, 0), 'metal', '#7a7c80', 14)
        for a in (0, 90, -90): m.cyl((0, 0.42, 0), 0.045, 0.18, 'metal', '#6a6c70', 10, rot=(90, a, 0))

    @reg
    def litterbin(m):
        m.lathe([(0, 0), (0.24, 0), (0.27, 0.8), (0.29, 0.82), (0.29, 0.86), (0.2, 0.95), (0, 0.97)], (0, 0, 0), 'metal', '#6a6e72', 18)
        for y in (0.2, 0.6): m.cyl((0, y, 0), 0.27 + y * 0.02, 0.03, 'steel', '#55585c', 18, caps=False)

    @reg
    def bollard(m):
        m.lathe([(0, 0), (0.13, 0), (0.11, 0.1), (0.09, 0.75), (0.11, 0.78), (0.11, 0.82), (0.07, 0.9), (0, 0.92)], (0, 0, 0), 'concrete', '#8a8a8a', 14)

    @reg
    def postbox(m):
        for s in (-1, 1): m.box((s * 0.18, 0.2, 0), (0.05, 0.4, 0.4), 'metal', '#505860')
        m.box((0, 0.75, 0), (0.5, 0.7, 0.5), 'metal', '#5a6470', 0.01); m.cyl((0, 1.1, -0.25), 0.25, 0.5, 'metal', '#5a6470', 16, rot=(90, 0, 0))
        m.box((0, 1.12, 0.255), (0.3, 0.04, 0.02), 'plain', '#151515')

    @reg
    def streetbench(m):
        for i in range(4): m.box((0, 0.45, -0.18 + i * 0.12), (1.8, 0.04, 0.1), 'wood', '#707478')
        for i in range(3): m.box((0, 0.62 + i * 0.13, -0.26 - i * 0.02), (1.8, 0.1, 0.04), 'wood', '#707478', rot=(-10, 0, 0))
        for s in (-1, 1): m.box((s * 0.75, 0.22, 0), (0.06, 0.45, 0.45), 'steel', '#404448'); m.box((s * 0.75, 0.7, -0.3), (0.05, 0.55, 0.04), 'steel', '#404448', rot=(-10, 0, 0))
