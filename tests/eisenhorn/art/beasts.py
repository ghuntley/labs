"""blender -b -P beasts.py -- [-p] [names]
Creatures and craft. Part ids (g) let the engine animate limbs about the pivots in `marks`."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

REG = {}
def reg(f): REG[f.__name__] = f; return f


def part(m, i, pivot):
    m.bone = i; m.marks[f'p{i}'] = [round(v, 3) for v in pivot]


def mottle(c1, c2, f=3, cls='flesh', r=.5, belly=None):
    a, b = np.array(hexc(c1)), np.array(hexc(c2))
    def fn(p, n):
        t = min(1, max(0, .5 + noise.noise(Vector(p) * f) * 1.2)); c = a + (b - a) * t
        if belly is not None and n[1] < -.2: c = c * .4 + np.array(hexc(belly)) * .6
        return (*c, r, 0, CLS[cls], 0)
    return fn


def pelt(c1, c2, belly, cls='pelt'):
    """Hide darker along the spine and pale beneath; the engine paints the stripes."""
    a, b, c = (np.array(hexc(v)) for v in (c1, c2, belly))
    def fn(p, n):
        col = a + (b - a) * sm(.5, 1., n[1]) * .6
        col = col * (1 + .1 * noise.noise(Vector(p) * 5)) * (.75 + .25 * sm(.1, .9, p[1]))
        u = sm(-.3, -.85, n[1]) * sm(.5, .9, p[1]) * .8; col = col + (c - col) * u
        return (*col, .85, 0, CLS[cls], 0)
    return fn


def quad(m, L, H, W, skin, head=1.0, spikes=0, tail=1.0, tusk=False, fang=False, eye='#ffb020', tris=2600, mane=None, tailc='#3a2c22', bulk=1.0):
    """Four-legged predator. parts: 1 head, 2 jaw, 3-6 legs, 7 tail."""
    y = H * .6; w = W * .5 * bulk; lod = tris / 4000
    # (z, half width, half height, centre) along the spine
    S = [(-.45, .2, .07, .1), (-.4, .55, .17, .07), (-.3, .78, .22, .04), (-.18, .68, .17, .07), (-.06, .66, .18, .06), (.08, .84, .26, .02), (.2, .95, .3, .03), (.3, .86, .27, .06), (.38, .66, .22, .09), (.46, .55, .18, .1), (.53, .4, .13, .1)]
    S = np.array(S); rings = []
    for z in np.linspace(-.44, .52, 30 if lod > .6 else 18):
        hw, hh, cy = (np.interp(z, S[:, 0], S[:, i]) for i in (1, 2, 3)); n = 24 if lod > .6 else 14; r = []
        for i in range(n):
            a = TAU * i / n; ca, sa = math.cos(a), math.sin(a)
            mus = 1 + .16 * math.exp(-((z - .2) / .07) ** 2) * max(0, abs(ca) - .3) * (1 - abs(sa)) + .18 * math.exp(-((z + .28) / .07) ** 2) * max(0, abs(ca) - .3) * (1 - abs(sa + .2)) + .03 * math.sin(z * 90) * math.exp(-((z - .02) / .1) ** 2) * abs(ca)
            k = mus * (1 + .025 * noise.noise(Vector((ca * 2, sa * 2, z * 8))))
            r.append((ca * hw * w * k * (1 - .15 * max(0, -sa)), y + (cy + sa * hh) * H, z * L))
        rings.append(r)
    m.loft(rings, skin, smooth=180)
    for i in range(spikes):
        t = i / max(1, spikes - 1); z = L * (.32 - .62 * t); s = H * (.2 - .12 * abs(t - .25))
        horn(m, [(0, y + H * .2, z), (0, y + H * .28 + s * .5, z - s * .2), (0, y + H * .28 + s, z - s * .7)], H * .035, BONE, 5, 5)
    if mane:
        for i in range(110):
            a = random.uniform(-2.6, 2.6); u = random.uniform(.24, .45); z = L * u
            hw, hh, cy = (np.interp(u, S[:, 0], S[:, k]) for k in (1, 2, 3))
            d = Vector((math.sin(a), math.cos(a), 0)); p = Vector((d.x * hw * w * .95, y + (cy + d.y * hh * .95) * H, z))
            q = p + d * H * random.uniform(.03, .07) + Vector((0, -H * .05, -H * random.uniform(.14, .24)))
            m.tube([tuple(p - d * H * .04), tuple(p.lerp(q, .45) + d * H * .03), tuple(q)], [H * .05, H * .04, .004], shade(mane, random.uniform(.75, 1.3)), 4, sq=.4, up=tuple(d))
    hp = (0, y + .1 * H, L * .42); part(m, 1, hp); hs = H * .2 * head
    hx, hy, hz = hp
    sn = .78 if fang else 1.0
    P = lambda x, yy, z: (x * hs * (1.1 if fang else 1), hy + yy * hs, hz + (z if z < .8 else .8 + (z - .8) * sn) * hs)
    E = [(*P(0, .2, .6), hs * .85, hs * .75, hs * .95), (*P(0, .05, 1.5), hs * .55, hs * .42, hs * .8 * sn), (*P(0, -.02, 2.05), hs * .45, hs * .36, hs * .4),
         (*P(0, .35, 1.3), hs * .35, hs * .3, hs * .7 * sn)]
    for s in (-1, 1): E += [(*P(s * .62, -.05, .7), hs * .4, hs * .5, hs * .55), (*P(s * .42, .55, 1.05), hs * .3, hs * .2, hs * .35)]
    m.blob(E, skin, res=hs * .12, target=int(1300 * lod))
    m.ball(P(0, .18, 2.42), (hs * .24, hs * .15, hs * .12), M('#1a1210', .35), 8, 6)
    m.ball(P(0, -.3, 1.5), (hs * .4, hs * .12, hs * .8 * sn), M('#3a0e0e', .4, 0, 'flesh'), 8, 6)
    for s in (-1, 1):
        m.ball(P(s * .5, .36, 1.36), (hs * .13, hs * .09, hs * .1), glow(eye, 1), 8, 5)
        if tusk or not fang: horn(m, [P(s * .55, .7, .4), P(s * .9, 1.2, .1), P(s * 1.0, 1.6, -.5)], hs * .2, BONE if tusk else M('#2a201a', .5, 0, 'bone'), 6, 7)
        else: horn(m, [P(s * .55, .7, .3), P(s * .75, 1.05, .2), P(s * .85, 1.3, .0)], hs * .25, M('#2a1c12', .9, 0, 'fur'), 6, 5, tip=.1)
        for k in range(4): m.spike(P(s * (.4 - k * .03), -.25, 1.1 + k * .25), P(s * (.38 - k * .03), -.5, 1.1 + k * .25), hs * .06, BONE, 4)
        if fang: horn(m, [P(s * .3, -.15, 2.05), P(s * .36, -.6, 2.15), P(s * .3, -1.05, 1.98)], hs * .11, M('#c4b898', .45, 0, 'bone'), 7, 8)
        elif not tusk: m.spike(P(s * .28, -.25, 2.1), P(s * .27, -.75, 2.1), hs * .08, BONE, 5)
        if tusk: horn(m, [P(s * .5, -.2, 1.5), P(s * 1.1, -.5, 2.2), P(s * 1.2, .3, 2.8)], hs * .18, BONE, 7, 9)
    part(m, 2, P(0, -.3, .5))
    m.blob([('c', P(0, -.5, .6), P(0, -.62, 2.0), hs * .42, hs * .28)], skin, res=hs * .12, target=int(450 * lod))
    m.ball(P(0, -.42, 1.4), (hs * .25, hs * .08, hs * .6 * sn), M('#5a1a1a', .4, 0, 'flesh'), 8, 4)
    for s in (-1, 1):
        m.spike(P(s * .22, -.5, 1.95), P(s * .24, -.15, 2.0), hs * .07, BONE, 5)
        for k in range(3): m.spike(P(s * .3, -.45, 1.2 + k * .22), P(s * .3, -.28, 1.2 + k * .22), hs * .05, BONE, 4)
    for i, (s, f) in enumerate(((1, 1), (-1, 1), (1, -1), (-1, -1))):
        px, pz = s * w * .6, f * L * .24; part(m, 3 + i, (px, y, pz)); r = w * .47
        if f > 0: j = [(px * .8, y + H * .14, pz), (px * 1.05, y * .85, pz - .01 * L), (px * 1.08, y * .58, pz - .05 * L), (px * 1.08, y * .2, pz + .01 * L), (px * 1.08, H * .08, pz + .04 * L)]; rr = [r * .8, r * 1.2, r * .85, r * .52, r * .55]
        else: j = [(px * .8, y + H * .14, pz - .03 * L), (px * 1.05, y * .9, pz), (px * 1.1, y * .6, pz + .09 * L), (px * 1.08, y * .32, pz - .09 * L), (px * 1.08, H * .08, pz - .05 * L)]; rr = [r * .9, r * 1.45, r * .9, r * .48, r * .5]
        ft = j[-1]; n = 16 if lod > .6 else 10
        pts = curve(j, n); rs = np.interp(np.linspace(0, 4, n), range(5), rr)
        m.tube(pts, list(rs), skin, 12 if lod > .6 else 8, sq=.8, up=(1, 0, 0))
        m.ball((ft[0], H * .06, ft[2] + H * .04), (r * .85, H * .065, H * .1), skin, 10, 6)
        for c in (-1.5, -.5, .5, 1.5):
            tx = ft[0] + c * r * .4; tz = ft[2] + H * (.12 - abs(c) * .012)
            if lod > .6: m.ball((tx, H * .045, tz), (r * .24, H * .04, H * .05), skin, 6, 4)
            if not tusk: horn(m, [(tx, H * .05, tz + H * .03), (tx, H * .045, tz + H * .07), (tx, .005, tz + H * .09)], H * .013, M('#b8ab90', .5, 0, 'bone'), 4, 4)
    if tail:
        part(m, 7, (0, y + H * .1, -L * .38))
        pts = curve([(0, y + H * .1, -L * .36), (0, y - H * .05, -L * (.4 + .2 * tail)), (0, y - H * .3, -L * (.4 + .45 * tail)), (0, y - H * .25, -L * (.4 + .7 * tail)), (0, y - H * .05, -L * (.4 + .85 * tail))], 16)
        tm = skin if fang else M(tailc, .6, 0, 'flesh')
        m.tube(pts, [w * .24 * (1 - t * .75) for t in np.linspace(0, 1, 16)], tm, 8)
    m.bone = 0


@reg
def carnodon(m):
    """Gudrun's great striped, tusked cat."""
    quad(m, 3.2, 1.9, 1.15, pelt('#8a5c34', '#3a2414', '#b09a7c'), 1.25, fang=True, tris=4200, tail=1.0, mane=M('#4a2e1a', .9, 0, 'fur'))


@reg
def hound(m):
    quad(m, 1.4, 1.0, .6, mottle('#4a3a34', '#1e1816', 5, 'flesh', .55), 1.2, spikes=5, tris=1500, eye='#ff4020')


@reg
def auroch(m):
    quad(m, 3.4, 2.2, 1.6, mottle('#4a4038', '#24201c', 2, 'fur', .85), 1.1, tusk=True, tail=.5, eye='#80ff60', mane=M('#1e1a16', .9, 0, 'fur'), bulk=1.15, tris=3200)


@reg
def saruthi(m):
    """Five-limbed, grey, asymmetrical. No front, no symmetry."""
    skin = mottle('#8c8c88', '#5c5e60', 4, 'flesh', .35)
    m.blob([(0, 1.5, 0, .32, .45, .3), (.12, 1.9, .05, .22, .3, .22), ('c', (.1, 2.0, .05), (.25, 2.5, .2), .14, .1), (.27, 2.6, .24, .16, .2, .17)], skin, res=.05, target=2200, disp=.02, freq=5)
    for i in range(5):
        a = i / 5 * TAU + random.uniform(-.25, .25); d = Vector((math.sin(a), 0, math.cos(a)))
        p0 = Vector((0, 1.4, 0)) + d * .2; part(m, 1 + i, tuple(p0))
        r = random.uniform(.9, 1.3); k = d * r * .6 + Vector((0, 1.9 + random.uniform(-.2, .3), 0)); f = d * r + Vector((0, 0, 0))
        pts = [p0, p0.lerp(k, .5) + Vector((0, .1, 0)), k, k.lerp(f, .5) + d * .08, f]
        m.tube(pts, [.11, .09, .08, .05, .015], M('#7a7a78', .35, 0, 'flesh'), 8)
        m.ball(tuple(k), .1, M('#6a6a6a', .35, 0, 'flesh'), 8, 6)
    m.bone = 0
    for i in range(6): m.ball((.27 + random.uniform(-.1, .1), 2.6 + random.uniform(-.1, .1), .39), .025, M('#101010', .1), 6, 4)


@reg
def worm(m):
    """Segmented silver worm; each segment is its own part."""
    for i in range(12):
        t = i / 11; r = .16 * (1 - t * .8) + .02; z = -i * .2
        part(m, i + 1, (0, 0, z)); m.ball((0, 0, z), (r, r, .16), CHROME if i % 2 else STEEL, 10, 6)
        if i == 0:
            for k in range(4):
                a = k * TAU / 4; m.spike((math.cos(a) * .1, math.sin(a) * .1, .1), (math.cos(a) * .05, math.sin(a) * .05, .35), .03, CHROME, 4)
            m.ball((0, 0, .14), .07, glow('#ff3030', 1), 8, 4)
    m.bone = 0


@reg
def spiderlegs(m):
    """Beldame Sadia's grafted arachnid limbs, worn on the back."""
    ch = M('#1c1618', .3, .2, 'flesh')
    m.ball((0, 1.3, -.3), (.3, .35, .4), ch, 12, 8)
    for i in range(8):
        s = 1 if i < 4 else -1; k = i % 4; z = -.1 - k * .15
        p0 = Vector((s * .2, 1.35, z)); part(m, i + 1, tuple(p0))
        a = (k - 1.2) * .5; d = Vector((s * math.cos(a), 0, -math.sin(a)))
        kn = p0 + d * .9 + Vector((0, .9, 0)); ft = p0 + d * 1.7; ft.y = 0
        m.tube([p0, p0.lerp(kn, .5), kn, kn.lerp(ft, .4) + d * .15, ft], [.07, .06, .06, .045, .01], ch, 6)
        m.ball(tuple(kn), .08, M('#4a1010', .3, 0, 'flesh'), 6, 4)
    m.bone = 0


@reg
def horror(m):
    skin = mottle('#6a2a5a', '#2a3a7a', 3, 'flesh', .3)
    E = [(0, 1.4, 0, .8, .9, .7)] + [(random.uniform(-.6, .6), 1.4 + random.uniform(-.6, .7), random.uniform(-.5, .5), random.uniform(.25, .45)) for _ in range(9)]
    m.blob(E, skin, res=.09, target=3000, disp=.06, freq=3)
    for i in range(14):
        d = Vector((random.uniform(-1, 1), random.uniform(-.5, 1), random.uniform(.2, 1))).normalized(); p = Vector((0, 1.4, 0)) + d * .78
        r = random.uniform(.06, .16); m.ball(tuple(p), r, glow('#ffe060', 1), 8, 6); m.ball(tuple(p + d * r * .7), r * .45, M('#000000', .2), 6, 4)
    m.ball((0, 1.1, .62), (.4, .18, .2), M('#100408', .5), 10, 6)
    for i in range(10):
        x = -.35 + i * .078; m.spike((x, 1.25, .75), (x, 1.08, .8), .03, BONE, 4)
    for i in range(8):
        a = i / 8 * TAU; d = Vector((math.sin(a), 0, math.cos(a))); p0 = Vector((0, 1.1, 0)) + d * .5; part(m, i + 1, tuple(p0))
        pts = [p0 + d * t * 1.6 + Vector((math.sin(t * 6 + i) * .2, -t * 1.0 + math.sin(t * 5) * .3, 0)) for t in np.linspace(0, 1, 9)]
        m.tube(pts, [.16 * (1 - t) + .01 for t in np.linspace(0, 1, 9)], M('#5a2a5a', .3, 0, 'flesh'), 7)
    m.bone = 0


@reg
def spawn(m):
    skin = mottle('#7a4a50', '#3a2a40', 5, 'flesh', .35)
    m.blob([(0, .8, 0, .4, .45, .4), (.2, 1.2, .1, .25), (-.2, 1.0, -.1, .25)], skin, res=.06, target=1200, disp=.04)
    m.ball((.15, 1.25, .33), .09, glow('#a0ff60', 1), 8, 6)
    for i in range(5):
        a = i / 5 * TAU; d = Vector((math.sin(a), 0, math.cos(a))); p0 = Vector((0, .8, 0)) + d * .3; part(m, i + 1, tuple(p0))
        up = .6 if i % 2 else -.8
        m.tube([p0 + d * t * .8 + Vector((0, up * t * t + .2 * math.sin(t * 3), 0)) for t in np.linspace(0, 1, 6)], [.1 * (1 - t) + .01 for t in np.linspace(0, 1, 6)], M('#6a3a48', .35, 0, 'flesh'), 6)
    m.bone = 0


@reg
def drone(m):
    m.ball((0, 0, 0), (.35, .22, .45), TINTM, 12, 8)
    m.ball((0, 0, .4), .1, TINTG, 8, 6)
    for s in (-1, 1):
        m.box((s * .45, 0, -.05), (.3, .04, .3), DARK, b=.01); m.cyl((s * .6, -.1, -.05), (s * .6, .1, -.05), .14, .14, IRON, 10)
        m.cyl((s * .15, -.2, .1), (s * .15, -.2, .55), .03, .03, DARK, 6)
    m.cyl((0, .2, -.1), (0, .5, -.2), .01, .005, IRON, 4)


@reg
def servoskull(m):
    m.skull((0, 0, 0), .22, BONE)
    m.ball((.037, -.005, .085), .022, glow('#ff3020', 1), 8, 4)
    m.box((-.06, .08, 0), (.08, .08, .14), BRASS, b=.01)
    m.cyl((0, .1, -.05), (0, .3, -.1), .006, .003, IRON, 4)
    for i in range(3): m.tube([((i - 1) * .03, -.08, -.05), ((i - 1) * .05, -.25, -.08), ((i - 1) * .04, -.4, 0)], .008, RUBBER, 4)


@reg
def forcechair(m):
    """Ravenor's suspensor chair."""
    D = M('#23262c', .3, .7, 'metal')
    m.hull([(-.7, .2, .2, .9), (-.5, .45, .5, 1.0), (0, .5, .6, 1.05), (.4, .42, .45, .95), (.7, .2, .2, .8)], D, 16, 2.6, smooth=60)
    m.hull([(.1, .3, .3, 1.25), (.45, .3, .25, 1.1), (.62, .15, .12, .95)], GLASS, 12, 2.5)
    m.box((0, 1.0, .66), (.2, .04, .06), glow('#60c0ff', 1), b=0)
    for s in (-1, 1):
        m.cyl((s * .5, .9, -.2), (s * .5, .9, .6), .07, .05, STEEL, 8); m.ball((s * .5, .9, .62), .04, glow('#60c0ff', 1), 6, 4)
    with m.at(0, 1.5, -.3): m.rosette((0, .2, 0), .3, GOLD)
    m.cyl((0, .35, 0), (0, .45, 0), .3, .35, glow('#60c0ff', .7), 12)
    part(m, 1, (0, 1.0, 0))
    with m.at(0, 1.0, 0, rx=20): m.torus((0, 0, 0), .95, .035, GOLD, 36, 6)
    m.bone = 0


@reg
def bottle(m):
    """The green bottle, grown monstrous."""
    G = M('#1d5a2a', .08, .3, 'glass')
    m.lathe([(0, 0), (.5, 0), (.6, .15), (.62, 1.3), (.5, 1.7), (.2, 2.1), (.17, 2.8), (.22, 2.85), (.22, 2.95), (0, 2.95)], G, 20, smooth=60)
    m.lathe([(.63, .5), (.63, 1.1)], PAPER, 12, arc=140, a0=-70, cap=False)
    m.cyl((0, 2.9, 0), (0, 3.15, 0), .14, .16, WOODL, 10)
    for i in range(9):
        a = i * 2.4; y = .3 + i * .14
        with m.at(math.sin(a) * .6, y, math.cos(a) * .6, ry=math.degrees(a)): m.ball((0, 0, 0), (.09, .12, .05), glow('#80ff90', 1), 8, 6)
    part(m, 1, (0, 1.5, 0))
    for i in range(10):
        a = i / 10 * TAU
        with m.at(math.sin(a) * 1.5, 1 + (i % 3) * .6, math.cos(a) * 1.5, ry=math.degrees(a), rz=20): m.box((0, 0, 0), (.4, .3, .01), M('#b09a70', .8), b=0)
    m.bone = 0


@reg
def star(m):
    """Cherubael unbound."""
    m.ao = 0
    m.ball((0, 0, 0), .7, glow('#fff0c0', 1), 16, 12)
    for i in range(1, 4):
        part(m, i, (0, 0, 0))
        with m.at(rx=i * 60, rz=i * 40):
            m.torus((0, 0, 0), 1 + i * .35, .03, glow('#ffb040', 1), 40, 4)
            for k in range(8):
                a = k / 8 * TAU; m.spike((math.cos(a) * (1 + i * .35), 0, math.sin(a) * (1 + i * .35)), (math.cos(a) * (1.6 + i * .4), 0, math.sin(a) * (1.6 + i * .4)), .06, glow('#ffd080', 1), 4)
    m.bone = 0


# ------------------------------------------------------------------ craft (nose +Z)
def greeble(m, n, x0, x1, y, z0, z1, mat, s=.3):
    for _ in range(n):
        w, h, d = (random.uniform(.4, 1.5) * s for _ in range(3))
        m.box((random.uniform(x0, x1), y + h / 2 - .02, random.uniform(z0, z1)), (w, h, d), shade(mat, random.uniform(.7, 1.1)), b=0)


def engine(m, x, y, z, r, L, mat, g='#ffb070'):
    m.cyl((x, y, z), (x, y, z + L), r, r * .9, mat, 14)
    m.cyl((x, y, z - r * .6), (x, y, z), r * 1.05, r * .8, DARK, 14)
    m.cyl((x, y, z - r * .62), (x, y, z - r * .58), r * .8, r * .8, glow(g, 1), 12)
    with m.at(x, y, z + L, rx=90): m.torus((0, 0, 0), r * .9, r * .1, BRASS, 14, 4)


@reg
def cutter(m):
    """Eisenhorn's gun-cutter: barbed nose, slab hull. Modelled 16 m long."""
    H = paint('#3b3f44', .5, .5); H2 = paint('#5a1c18', .5, .4)
    m.hull([(-8, 1.8, 1.3, 0), (-6, 2.4, 1.7, 0), (1, 2.3, 1.6, 0), (4.5, 1.5, 1.1, -.2), (7.5, .5, .5, -.5), (9, .1, .15, -.6)], H, 8, 4, smooth=30)
    m.hull([(2.5, 1.1, .5, 1.3), (4, 1.0, .55, 1.2), (5.6, .5, .2, .7)], GLASS, 8, 3)
    m.box((0, 1.75, -2.5), (1.6, .6, 7), H2, b=.1)
    m.spike((0, -.6, 8.5), (0, -.6, 11), .25, IRON, 6)
    for s in (-1, 1):
        m.spike((s * .4, -.6, 8), (s * 1.4, -.6, 9.6), .15, IRON, 4)
        m.top([(s * 2, 2), (s * 7.5, -3.5), (s * 7.5, -5.5), (s * 2, -6)], .4, H, y=-.2, b=.08)
        m.top([(s * 3, .2), (s * 6.5, -3.3), (s * 6.5, -3.9), (s * 3, -1.2)], .44, H2, y=-.2)
        engine(m, s * 3.2, .3, -7.5, 1.0, 5, H); engine(m, s * 7.5, -.2, -6, .55, 3.5, IRON)
        m.cyl((s * 5, -.6, -2), (s * 5, -.6, 3.5), .12, .1, DARK, 6); m.box((s * 5, -.6, -1.5), (.5, .5, 2), IRON, b=.05)
        m.side([(-7, 1.5), (-8.5, 4.2), (-7.3, 4.2), (-4, 1.5)], .25, H2, x=s * 1.2, b=.04)
        for i in range(6): m.box((s * 2.36, .3, -5 + i * 1.1), (.06, .25, .6), glow('#ffc070', .8), b=0)
        m.cyl((s * 1.5, -1.4, 2), (s * 1.8, -2.6, 2.2), .12, .12, IRON, 6); m.box((s * 1.8, -2.6, 2.2), (.6, .15, 1.2), IRON, b=0)
        m.cyl((s * 1.5, -1.4, -5), (s * 1.8, -2.6, -5), .12, .12, IRON, 6); m.box((s * 1.8, -2.6, -5), (.6, .15, 1.2), IRON, b=0)
    greeble(m, 30, -1.8, 1.8, 1.55, -6, 1.5, H, .4)
    m.marks = {'e1': [3.2, .3, -8.2], 'e2': [-3.2, .3, -8.2]}


@reg
def fighter(m):
    H = M('#ffffff', .45, .4, 'tint')
    m.hull([(-5, .7, .6, 0), (-2, 1, .8, 0), (2, .8, .7, 0), (5, .3, .3, -.1), (6.5, .05, .05, -.2)], H, 8, 3, smooth=40)
    m.hull([(.5, .5, .3, .6), (1.8, .5, .45, .65), (3.2, .2, .1, .45)], GLASS, 8, 2.5)
    for s in (-1, 1):
        m.top([(s * .8, 1), (s * 5, -3), (s * 5, -4), (s * .8, -4)], .2, H, b=.04)
        m.cyl((s * 5, 0, -4), (s * 5, 0, -1), .1, .08, DARK, 6)
        engine(m, s * 1.2, 0, -5.2, .6, 4, IRON, '#80b0ff')
    m.side([(-4.5, .5), (-5.5, 2.8), (-4.6, 2.8), (-2, .5)], .15, H)
    m.marks = {'e1': [1.2, 0, -5.6], 'e2': [-1.2, 0, -5.6]}


@reg
def speeder(m):
    H = M('#ffffff', .35, .5, 'tint')
    m.hull([(-2.4, .9, .35, .8), (-1.5, 1.15, .45, .85), (.8, 1.1, .4, .8), (2.2, .8, .25, .7), (2.8, .4, .12, .62)], H, 12, 3.5, smooth=40)
    m.hull([(-1.2, .7, .2, 1.2), (-.4, .8, .42, 1.25), (.6, .75, .38, 1.22), (1.4, .5, .1, 1.1)], GLASS, 10, 2.5, smooth=60)
    for s in (-1, 1):
        engine(m, s * 1.25, .8, -2.6, .32, 2.2, IRON, '#70c0ff')
        m.box((s * .6, .72, 2.55), (.3, .08, .1), glow('#fff0d0', 1), b=0)
        m.side([(-2.3, 1.1), (-2.7, 1.7), (-2.3, 1.7), (-1.4, 1.1)], .06, H, x=s * .8)
    m.box((0, .42, 0), (1.4, .05, 3), glow('#70c0ff', .6), b=0)


@reg
def essene(m):
    """Sprint trader, cathedral-spired. 100 units long."""
    H = paint('#4a4038', .5, .6); G2 = M('#b08a48', .35, 1, 'metal')
    m.hull([(-50, 7, 8, 0), (-30, 9, 9, 0), (20, 7, 7, 0), (40, 4, 6, 0), (52, .5, 5, 1)], H, 8, 5, smooth=30)
    m.side([(30, -6), (56, 0), (30, 8)], 3, G2)
    m.box((0, 10, -10), (8, 6, 50), H, b=.5)
    for i in range(9):
        z = -32 + i * 6.5; h = 8 + 10 * math.sin(i * .9) ** 2 + (10 if i == 1 else 0)
        m.box((0, 13 + h / 2 - 2, z), (4, h, 4), H, b=.2); m.cyl((0, 11 + h, z), (0, 19 + h, z), 2.6, 0, G2, 4)
        for s in (-1, 1):
            m.box((s * 8.6, 2, z), (.6, 5, 1.6), glow('#ffc070', 1), b=0)
            m.cyl((s * 9, -4, z), (s * 4, 12, z), .6, .5, H, 4)
    for x, y in ((-5, 0), (5, 0), (0, 6), (0, -6)): engine(m, x, y, -54, 3.5, 8, IRON, '#90c0ff')
    for s in (-1, 1): m.top([(s * 8, -20), (s * 24, -42), (s * 8, -44)], 1.5, H)
    greeble(m, 60, -6, 6, 7.5, -40, 30, H, 2)


@reg
def warship(m):
    H = paint('#3a4048', .55, .6)
    m.hull([(-60, 9, 9, 0), (30, 9, 8, 0), (45, 6, 9, 0)], H, 8, 6, smooth=30)
    m.side([(40, -12), (75, -4), (70, 6), (40, 12)], 8, M('#8a7040', .4, 1, 'metal'), b=.5)
    m.box((0, 14, -38), (10, 14, 14), H, b=.5); m.box((0, 25, -40), (6, 10, 8), H, b=.4); m.cyl((0, 30, -40), (0, 44, -40), 3, 0, H, 4)
    m.box((0, 24, -35.8), (5, 1.2, .5), glow('#ffd090', 1), b=0)
    for i in range(10):
        for s in (-1, 1):
            m.box((s * 9.2, 0, -30 + i * 6), (1, 4, 3.5), DARK, b=0); m.box((s * 9.3, 5, -30 + i * 6), (.4, .8, 3), glow('#ffc070', .8), b=0)
        if i % 2 == 0: m.cyl((0, 8, -25 + i * 6), (0, 11, -25 + i * 6), 2.5, 2, H, 8); m.cyl((0, 10, -25 + i * 6), (0, 10, -18 + i * 6), .5, .5, DARK, 6)
    for x in (-6, 0, 6): engine(m, x, 0, -64, 3.5, 6, IRON, '#90c0ff')
    greeble(m, 50, -7, 7, 8, -30, 30, H, 2.5)


@reg
def asteroid(m):
    m.rock((0, 0, 0), (1, .8, .9), M('#5a544e', .95, 0, 'stone'), seed=3, sub=4, amp=.3, smooth=80)


def rivets(m, pts, r, mat):
    for p in pts: m.ball(p, r, mat, 5, 3)


def piston(m, a, b, r):
    a, b = Vector(a), Vector(b); mid = a.lerp(b, .55)
    m.cyl(a, mid, r, r, IRON, 8); m.cyl(mid, b, r * .55, r * .55, STEEL, 6)


def hose(m, pts, r, mat=RUBBER, n=14):
    m.tube(curve(pts, n), [r * (1.18 if i % 2 else 1) for i in range(n)], mat, 6)


def banner(m, x, y, z, w, L, mat, trim, rag=False):
    def f(u, v, o=0, ww=1):
        tatter = (1 - .12 * abs(math.sin(u * 9)) - .1 * (u * 7 % 1)) if rag else (1 - .12 * (1 - abs(u - .5) * 2))
        return (x + (u - .5) * w * ww, y - L * v * (1 + (tatter - 1) * v), z + .25 * math.sin(u * 9) * v + v * .5 + o)
    m.grid(lambda u, v: f(u, v), 8, 8, mat, solid=.08)
    m.grid(lambda u, v: f(u, v * .06, .1, 1.04), 8, 1, trim, solid=.06)
    m.cyl((x - w * .6, y, z), (x + w * .6, y, z), .15, .15, trim, 6)


def titan_body(m, chaos):
    """A Warlord god-engine, 30 m tall. parts: 1 torso, 2 head, 3/4 arms, 5/6 legs."""
    A = paint('#7a1a12' if chaos else '#8a2218', .5, .35); A2 = paint('#3c3530' if chaos else '#a88a48', .45, .45); A3 = shade(A, .7)
    Tr = M('#a07c44', .42, 1, 'metal') if chaos else GOLD
    eye = glow('#ff3010' if chaos else '#60d0ff', 1); coil = glow('#ff5020' if chaos else '#50b0ff', .8)
    HORN = grad(M('#9a8a70', .5, 0, 'bone'), 20, 34, .4, 1.1)
    rag = cloth('#1e1412' if chaos else '#6a1010')
    for i, s in ((5, 1), (6, -1)):
        part(m, i, (s * 4, 13, 0))
        hip, knee, ank = Vector((s * 4.2, 13, 0)), Vector((s * 4.8, 7.6, 1.6)), Vector((s * 5.1, 2.2, 0))
        m.ball(tuple(hip), 2.3, DARK, 12, 8)
        # thigh
        with along(m, knee, hip):
            L = (hip - knee).length; f = Form([(0, 1.7, 1.8), (L * .5, 2.1, 2.3, 0, .3), (L, 2.0, 2.1)], 3)
            f.body(m, IRON, 12, 4); f.plate(m, .8, L - 1.2, A2, .3, -80, 80, 10, 3, lip=.2); f.plate(m, .8, 1.3, Tr, .42, -80, 80, 10, 1, lip=.1)
        m.cyl(knee - Vector((2.2, 0, 0)), knee + Vector((2.2, 0, 0)), 1.9, 1.9, DARK, 14)
        m.cyl(knee + Vector((s * 2.2, 0, 0)), knee + Vector((s * 2.5, 0, 0)), 1.2, 1.0, Tr, 12)
        # greave
        f = Form([(1.8, 2.9, 3.2, .2, .5), (3.5, 2.6, 2.9, .5, .6), (6.5, 2.3, 2.6, 1.2, .6), (9.2, 2.5, 2.7, 1.7, .8)], 3, s * 5)
        f.plate(m, 2.2, 9.2, A, .1, -115, 115, 16, 5, lip=.25)
        f.plate(m, 2.2, 2.9, Tr, .28, -115, 115, 16, 1, lip=.1); f.plate(m, 8.6, 9.2, Tr, .28, -115, 115, 16, 1, lip=.1)
        f.plate(m, 3.6, 8, A3, .25, -40, 40, 6, 3, lip=.15)
        rivets(m, [f.pt(y, a, .15) for y in (3.3, 8.2) for a in range(-100, 101, 25)], .16, Tr)
        with f.on(m, 6.2, 0, .45):
            if chaos: m.skull((0, 0, 0), 1.8, BONE)
            else: m.prism([(0, 1.3), (.9, .6), (.7, -.6), (0, -1.3), (-.7, -.6), (-.9, .6)], .3, Tr, b=.08)
        if chaos:
            for k in range(3): horn(m, [f.pt(4 + k * 1.8, s * 95, 0), f.pt(4.5 + k * 1.8, s * 95, 1.5), f.pt(5.6 + k * 1.8, s * 95, 2.4)], .4, Tr, 6, 6)
        m.cyl(knee, ank, 1.7, 2.0, IRON, 12)
        for k in (-1, 1): piston(m, (s * 4.8 + k * 1.1, 8, -.6), (s * 5.1 + k * 1.3, 2.4, -2.2), .45); piston(m, (s * 4.3 + k * 1.2, 12.5, -2), (s * 4.8 + k * 1.1, 8.4, -.8), .35)
        # three-toed foot
        x = s * 5.1
        m.lathe([(2.6, .4), (2.7, 1.4), (2.0, 2.8), (1.4, 3.2)], IRON, 14, c=(x, 0, 0))
        for a in (-38, 0, 38, 180):
            with m.at(x, 0, 0, ry=a):
                L = 3.6 if a == 180 else 5.2
                m.hull([(1.5, 1.0, .9, 1.2), (L * .65, 1.15, .8, .9), (L, .9, .45, .5), (L + .7, .5, .2, .25)], A2 if a != 180 else IRON, 10, 3.5, smooth=40)
                m.hull([(L * .6, 1.22, .85, .92), (L * .68, 1.22, .84, .9)], Tr, 10, 3.5)
                if chaos: horn(m, [(0, .6, L + .3), (0, .6, L + 1.3), (0, .1, L + 2)], .4, Tr, 6, 5)
    m.bone = 0
    # pelvis
    f = Form([(11.2, 2.2, 2.2), (12.5, 4.2, 3.2, 0, .4), (14.5, 4.4, 3.3, 0, .4), (15.5, 3.2, 2.8)], 3)
    f.body(m, IRON, 14, 5); f.plate(m, 11.6, 14.8, A, .3, -50, 50, 8, 3, lip=.2); f.plate(m, 14.3, 14.8, Tr, .45, -50, 50, 8, 1, lip=.1)
    banner(m, 0, 11.8, 3.0, 3.4, 7.5, rag, Tr, chaos)
    with m.at(0, 8.6, 3.75):
        if chaos: m.skull((0, 0, 0), 1.6, BONE)
        else: m.aquila((0, 0, 0), 1.3, GOLD, .12)
    part(m, 1, (0, 15, 0))
    for k in range(4): m.lathe([(3.0 + k * .25, 15 + k * .7), (3.5 + k * .25, 15.3 + k * .7), (3.1 + k * .25, 15.7 + k * .7)], IRON if k % 2 else DARK, 16, cap=False)
    # torso
    F = Form([(17, 4.2, 3.6, 0, 0), (19, 6.4, 4.8, .3, .5), (22, 7.6, 5.4, .5, .8), (25, 7.4, 5.2, .2, .5), (27, 5.5, 4.2, -.4, 0), (28, 3, 2.6, -.8, 0)], 3.2)
    F.body(m, DARK, 16, 8)
    for a0, a1 in ((18, 75), (-75, -18)):
        F.plate(m, 18, 26.5, A, .35, a0, a1, 10, 5, lip=.25)
        F.plate(m, 18, 18.7, Tr, .55, a0, a1, 10, 1, lip=.1); F.plate(m, 25.8, 26.5, Tr, .55, a0, a1, 10, 1, lip=.1)
        F.plate(m, 20, 24.5, A3, .55, a0 + 10, a1 - 10, 6, 3, lip=.15)
        rivets(m, [F.pt(19.3, a, .4) for a in np.linspace(a0 + 5, a1 - 5, 7)], .18, Tr)
    F.plate(m, 17.6, 26, A2, .3, 110, 250, 14, 4, lip=.25)
    F.plate(m, 17.4, 20, A3, .4, -20, 20, 6, 2, lip=.2)
    # furnace vents
    for s in (-1, 1):
        for k in range(4):
            with F.on(m, 20.8 + k * 1.0, s * 46, .6): m.box((0, 0, 0), (2.2, .35, .3), glow('#ff6a20', .5) if chaos else DARK, b=0)
        hose(m, [F.pt(18.5, s * 80, 0), F.pt(16.5, s * 60, .8), (s * 2.5, 15.5, 2.6)], .4)
        hose(m, [F.pt(19, s * 100, 0), F.pt(16.8, s * 110, 1), (s * 3, 15.5, -1.5)], .35)
    # carapace
    def shellp(u, v, o=0):
        a = (u - .5) * 2; z = -6.2 + v * 11.5
        w = 9.6 - 2.2 * (v - .45) ** 2 * 4
        y = 28.8 - 2.6 * max(0, abs(a) - .35) ** 1.3 * 1.6 - 1.6 * max(0, abs(v - .45) * 2 - .4) * 1.6 + o
        return (a * (w + o), y, z)
    m.grid(lambda u, v: shellp(u, v), 16, 10, A2, solid=1.4, smooth=35)
    m.hull([(-5.5, 5.5, 1.5, 26.5), (-3, 8, 1.8, 26.6), (3, 8, 1.8, 26.6), (5, 5, 1.2, 26.3)], DARK, 12, 4)
    for v0 in (0, .94): m.grid(lambda u, v, v0=v0: shellp(u, v0 + v * .06, .25), 16, 1, Tr, solid=.5)
    for u0 in (0, .96): m.grid(lambda u, v, u0=u0: shellp(u0 + u * .04, v, .25), 1, 10, Tr, solid=.5)
    m.grid(lambda u, v: shellp(.47 + u * .06, v, .3), 1, 10, Tr, solid=.5)
    for s in (-1, 1):
        # shoulder battery
        with m.at(s * 5.6, 28.2, -.5):
            m.cyl((0, -.8, 0), (0, .6, 0), 1.8, 1.6, IRON, 12)
            m.hull([(-2.4, 1.4, 1.0, 1.6), (-1.8, 1.9, 1.4, 1.7), (1.8, 1.9, 1.4, 1.7), (2.4, 1.5, 1.1, 1.6)], A, 12, 4, smooth=35)
            m.hull([(1.7, 2.0, 1.5, 1.7), (2.0, 2.0, 1.5, 1.7)], Tr, 12, 4)
            if chaos:
                for k in range(6):
                    cx, cy = (k % 3 - 1) * .95, 1.2 + (k // 3) * 1.0
                    m.cyl((cx, cy, 2.3), (cx, cy, 2.6), .4, .4, DARK, 8); m.spike((cx, cy, 2.5), (cx, cy, 3.1), .25, coil, 6)
            else:
                for k in (-1, 1): m.cyl((k * .7, 1.7, 2), (k * .7, 1.7, 8), .4, .32, IRON, 8); m.cyl((k * .7, 1.7, 7.4), (k * .7, 1.7, 8.2), .5, .5, Tr, 8)
        # stacks
        for k in range(2):
            b0 = Vector((s * (2.2 + k * 2), 24, -5)); b1 = b0 + Vector((s * .6, 8 - k * 1.5, -1.8))
            m.cyl(b0, b1, 1.0, .8, IRON, 10)
            for t in (.6, .8, .97): m.cyl(b0.lerp(b1, t), b0.lerp(b1, t + .04), 1.05 - t * .1, 1.05 - t * .1, Tr if t > .9 else DARK, 10)
            m.cyl(b1, b1 + (b1 - b0).normalized() * .12, .6, .6, glow('#ff7020', .8), 10)
        banner(m, s * 5.6, 25.6, 5.4, 2.0, 4.5, rag, Tr, chaos)
        if chaos:
            for k in range(5):
                p = Vector(shellp(.5 + s * (.12 + k * .09), .15 + .7 * ((k * .37) % 1)))
                horn(m, [p - Vector((0, .5, 0)), p + Vector((s * .6, 2.5, -.3)), p + Vector((s * 1.8, 4.5 - k * .4, -1))], .55, Tr, 6, 7)
    # dorsal keep
    with m.at(0, 28, -2.5):
        m.lathe([(2.6, -.5), (2.4, 3.5), (2.7, 3.7), (2.7, 4.2), (2.2, 4.3)], A if chaos else STONEL, 8, smooth=20)
        for k in range(8):
            a = (k + .5) / 8 * TAU
            with m.at(math.sin(a) * 2.35, 1.8, math.cos(a) * 2.35, ry=math.degrees(a)): m.prism([(-.35, -1), (.35, -1), (.35, .6), (0, 1.2), (-.35, .6)], .3, glow('#ff5020' if chaos else '#ffc070', .7))
            a2 = k / 8 * TAU; m.cyl((math.sin(a2) * 2.6, 0, math.cos(a2) * 2.6), (math.sin(a2) * 2.6, 5.5, math.cos(a2) * 2.6), .3, .1, Tr, 5)
        m.lathe([(2.3, 4.2), (1.2, 7), (.4, 10), (0, 12.5 if chaos else 10.5)], DARK if chaos else A2, 8, smooth=20)
    greeble(m, 20, -3, 3, 28.3, -5.5, 3, IRON, .7)
    # head, slung low between the shoulders
    part(m, 2, (0, 21.5, 5))
    H = M('#7a5c34', .42, 1, 'metal') if chaos else A
    m.cyl((0, 21.5, 4), (0, 21.5, 6.5), 1.6, 1.6, DARK, 10)
    m.hull([(5.5, 1.8, 1.8, 21.6), (6.8, 2.5, 2.4, 21.8), (8.6, 2.4, 2.3, 21.7), (9.8, 1.8, 1.9, 21.3), (10.4, 1.1, 1.4, 20.9)], H, 14, 3, smooth=45)
    m.hull([(7, 2.7, .5, 23.0), (9, 2.5, .5, 22.9), (10.3, 1.5, .4, 22.4)], A3 if not chaos else DARK, 12, 3, smooth=40)
    m.hull([(6.5, .3, .5, 24.2), (8.5, .35, .7, 24.2), (10.2, .25, .3, 23.0)], Tr, 8, 3)
    for s in (-1, 1):
        with m.at(s * 1.05, 21.75, 10.05, ry=s * 20, rz=s * 15):
            m.prism([(-.8, -.35), (.8, -.3), (.7, .35), (-.7, .3)], .5, DARK); m.prism([(-.6, -.18), (.6, -.15), (.52, .18), (-.52, .16)], .6, eye)
        hose(m, [(s * 1.2, 20, 9.6), (s * 2.4, 19.8, 8.5), (s * 2.2, 20.5, 6.5)], .28)
        m.cyl((s * 2.3, 21.8, 7.6), (s * 2.8, 21.8, 7.6), .9, .8, Tr, 12)
        if chaos:
            horn(m, [(s * 1.8, 23, 7.6), (s * 4.2, 23.6, 7.8), (s * 5.4, 25.6, 9.4), (s * 5, 27.6, 11.4), (s * 4.2, 28.4, 12.4)], .85, HORN, 10, 16, 1)
            horn(m, [(s * .9, 19.8, 10), (s * 1.3, 19.2, 11), (s * 1.4, 20.2, 11.8)], .3, BONE, 6, 6)
    m.box((0, 20.3, 10.3), (1.8, 1.3, .5), DARK, b=.1)
    for k in range(5):
        if chaos: m.spike(((k - 2) * .36, 20.9, 10.55), ((k - 2) * .36, 19.9 - .2 * (k % 2), 10.6), .16, BONE, 5)
        else: m.box(((k - 2) * .36, 20.3, 10.55), (.18, 1.1, .2), Tr, b=0)
    for i, s in ((3, 1), (4, -1)):
        part(m, i, (s * 8, 22, 0)); x = s * 9.5
        m.ball((s * 8.6, 22, 0), 2.3, DARK, 12, 8)
        with m.at(s * 9.3, 22.6, 0, rz=-s * 25):
            prof = [(3.0, -1.6), (3.2, -.8)] + [(math.cos(a) * 3.2, math.sin(a) * 2.4) for a in np.linspace(0, 1.55, 7)]
            m.lathe(prof, A, 18, sz=1.25, cap=False, solid=.3, smooth=60)
            m.lathe([(3.0, -1.9), (3.35, -1.7), (3.4, -1.1), (3.2, -1.0)], Tr, 18, sz=1.25, cap=False)
            if chaos:
                for k in range(3): horn(m, [(s * .8, 1.8, (k - 1) * 2), (s * 1.8, 3.6, (k - 1) * 2.6), (s * 3.2, 4.8 - abs(k - 1), (k - 1) * 3.2)], .5, Tr, 6, 7)
        m.cyl((s * 9.2, 22, 0), (x, 16, 0), 1.3, 1.2, IRON, 10)
        piston(m, (x + s * 1.3, 21, -.8), (x + s * 1.4, 16.5, -1.2), .35)
        m.cyl((x - 1.8, 15.8, 0), (x + 1.8, 15.8, 0), 1.6, 1.6, DARK, 12)
        m.hull([(-3, 1.3, 1.3, 15.5, x), (-2.2, 1.9, 1.9, 15.5, x), (3.5, 2.0, 2.0, 15.5, x), (4.8, 1.6, 1.6, 15.5, x)], A, 14, 3.5, smooth=40)
        for z in (-1.8, 3.3): m.hull([(z, 2.12, 2.12, 15.5, x), (z + .5, 2.12, 2.12, 15.5, x)], Tr, 14, 3.5)
        m.box((x, 17.7, .5), (2.2, .8, 4), A2, b=.2)
        if s > 0:
            m.cyl((x, 15.5, 4.5), (x, 15.5, 13.5), 1.15, .95, IRON, 14)
            for k in range(6):
                z = 5.4 + k * 1.25
                with m.at(x, 15.5, z, rx=90): m.torus((0, 0, 0), 1.3, .28, coil if k % 2 == 0 else Tr, 16, 6)
            for k in range(4):
                a = k * TAU / 4 + .78; m.cyl((x + math.cos(a) * 1.6, 15.5 + math.sin(a) * 1.6, 4.5), (x + math.cos(a) * 1.5, 15.5 + math.sin(a) * 1.5, 13), .18, .18, DARK, 6)
            with m.at(x, 15.5, 12.8, rx=90): m.lathe([(1.0, 0), (1.5, .6), (1.7, 1.6), (1.3, 1.6), (.9, .8)], Tr if not chaos else IRON, 14, cap=False); m.cyl((0, .7, 0), (0, .9, 0), 1.0, 1.0, coil, 12)
            hose(m, [(x, 17.5, -2), (x - s * 1, 19, -3), (x - s * 1.5, 21, -1.5)], .35)
        else:
            for k in range(6):
                a = k / 6 * TAU; bx, by = x + math.cos(a) * 1.05, 15.5 + math.sin(a) * 1.05
                m.cyl((bx, by, 4.5), (bx, by, 12.5), .38, .38, DARK, 8); m.cyl((bx, by, 11.8), (bx, by, 12.6), .46, .46, IRON, 8)
            m.cyl((x, 15.5, 4.5), (x, 15.5, 12), .5, .5, IRON, 8)
            for z in (6, 9.5): m.cyl((x, 15.5, z), (x, 15.5, z + .6), 1.7, 1.7, Tr, 14)
            m.cyl((x - s * 2, 15, -1), (x - s * 2, 15, 2), 1.3, 1.3, IRON, 12)
    m.bone = 0


@reg
def titan(m): titan_body(m, False)


@reg
def chaostitan(m): titan_body(m, True)


run(REG, 'beasts.bin')
