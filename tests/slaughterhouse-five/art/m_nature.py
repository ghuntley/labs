"""Trees, rocks, creatures and costume pieces modelled in Blender."""
import math, random
from mathutils import Vector, noise
from kit import *


# ------------------------------------------------------------------ conifer skeletons; the renderer dresses them with bough cards
def conifer(m, H, R, snow, tiers=9, seed=0, lo=False):
    rnd = random.Random(seed)
    m.cyl(.26 * H / 14, H * .95, 0, H * .475, 0, '#4a3628', 'bark', r2=.03, n=5 if lo else 8, cap=False)
    # dark inner core so the crown never looks hollow
    m.lathe([(R * .15, H * .2), (R * .5, H * .25), (R * .3, H * .6), (0, H * .97)], col='#1a2a1e', kind='leaf', n=6 if lo else 8, smooth=80)
    for t in range(tiers):
        f = t / (tiers - 1); y = H * (.2 + .76 * f); r = R * (1 - f * .85) * rnd.uniform(.9, 1.1)
        n = (5 if lo else 7) if f < .7 else 4
        for i in range(n):
            a = 2 * math.pi * (i + rnd.random() * .5) / n + t
            m.mark(f'b{t}_{i}', round(math.cos(a) * r, 2), round(y + rnd.uniform(-.2, .2), 2), round(math.sin(a) * r, 2))


@model(ao=0)
def fir_snow(m): conifer(m, 14, 3.0, True, 12, 1)
@model(ao=0)
def fir_snow2(m): conifer(m, 10, 2.4, True, 10, 2)
@model(ao=0)
def fir(m): conifer(m, 14, 3.0, False, 12, 3)
@model(ao=0)
def fir_snow_lo(m): conifer(m, 14, 3.0, True, 6, 1, True)
@model(ao=0)
def fir_lo(m): conifer(m, 14, 3.0, False, 6, 3, True)


def branch(m, p, d, L, r, depth, rnd, tips, col='#4a3e34', spread=.6):
    pts = [Vector(p)]; d = Vector(d).normalized()
    for i in range(3):
        d = (d + Vector((rnd.uniform(-.25, .25), rnd.uniform(-.1, .25), rnd.uniform(-.25, .25)))).normalized()
        pts.append(pts[-1] + d * L / 3)
    m.tube([tuple(q) for q in pts], [r, r * .8, r * .6, r * .4], col, 'bark', 6 if depth > 1 else 4, cap=False)
    if depth == 0: tips.append(tuple(pts[-1])); tips.append(tuple(pts[2])); return
    for i in range(3 if depth > 1 else 2):
        a = rnd.uniform(0, 6.28); nd = d + Vector((math.cos(a), rnd.uniform(-.1, .5), math.sin(a))) * spread * 1.5
        branch(m, pts[2 + (i % 2)], nd, L * .68, r * .55, depth - 1, rnd, tips, col, spread)


def leafy(m, seed, H=3.2, depth=3, col='#4a3e34'):
    rnd = random.Random(seed); tips = []
    m.tube([(0, -.2, 0), (.05, H * .5, 0), (0, H, .05)], [.32, .24, .2], col, 'bark', 8, cap=False)
    for i in range(4):
        a = i * 1.57 + rnd.random(); branch(m, (0, H - .3 * (i % 2), 0), (math.cos(a) * .7, 1, math.sin(a) * .7), 3.0, .16, depth - 1, rnd, tips, col)
    branch(m, (0, H, 0), (0, 1, 0), 3.2, .16, depth - 1, rnd, tips, col)
    for i, t in enumerate(tips): m.mark(f'l{i}', *t)


@model(ao=1.5)
def tree_a(m): leafy(m, 1)
@model(ao=1.5)
def tree_b(m): leafy(m, 5, 2.4)
@model(ao=1.0)
def tree_bare(m): leafy(m, 9, 3.0, 4, '#3e3630')
@model(ao=1.0)
def tree_burnt(m):
    rnd = random.Random(4); tips = []
    branch(m, (0, 0, 0), (0.05, 1, 0), 5, .3, 1, rnd, tips, '#1e1a18', .5)


@model(ao=1)
def hedge(m):
    m.box(4, 1.2, 1.0, 0, .6, 0, '#3a5a2a', 'leaf', cut=6, disp=lambda v: noise.noise(v * 2.5) * .15, smooth=80,
          colfn=lambda v, n: mix('#22381a', '#4e6e34', min(1, v[1] / 1.3) * (.7 + .3 * noise.noise(Vector(v) * 4))))


@model(ao=1)
def bush(m):
    for i in range(5):
        m.rock(.6, random.uniform(-.5, .5), .5 + random.uniform(0, .3), random.uniform(-.5, .5), '#3e5a2c', 'leaf', sub=2, amp=.3, seed=i, smooth=80,
               colfn=lambda v, n: mix('#1e3018', '#56783a', max(0, min(1, v[1]))))


@model(ao=1)
def stalag(m):
    for i in range(6):
        h = random.uniform(1.5, 6); r = h * .18; x, z = random.uniform(-1.5, 1.5), random.uniform(-1.5, 1.5)
        m.lathe([(r * (1 - t) ** 1.2 * (1 + .15 * math.sin(t * 20)) + .02, h * t) for t in [k / 10 for k in range(11)]] + [(0, h)], x, -.2, z, '#a88a68', 'stone', n=9,
                disp=lambda v: noise.noise(v * 2) * .08, colfn=lambda v, n: mix('#6a5040', '#c8a880', .5 + .5 * math.sin(v[1] * 6)))


@model(ao=1)
def snowdrift(m): m.rock(2, 0, -.3, 0, '#e8eef4', 'snow', s=(1.6, .4, 1), amp=.2, smooth=80)


@model(ao=1)
def crystal(m):
    for i in range(7):
        with m.at(random.uniform(-.6, .6), 0, random.uniform(-.6, .6), rx=random.uniform(-30, 30), rz=random.uniform(-30, 30)):
            h = random.uniform(.8, 2.6); m.lathe([(.2, -.2), (.25, h * .7), (0, h)], col='#8a60c8', kind='glass', n=6, smooth=0)


@model(ao=2)
def spire_alien(m):
    pts = [(math.sin(t * 3) * 2, t * 20, math.cos(t * 2) * 1.5) for t in [k / 12 for k in range(13)]]
    m.tube(pts, [3 * (1 - k / 12) ** .8 + .1 for k in range(13)], '#6a5a78', 'stone', 10, disp=lambda v: noise.noise(v * .4) * .5)
    m.ball(1.5, *pts[-1], '#b080ff', 'glow')


@model(ao=.5)
def pear(m): m.lathe([(0, 0), (.05, .02), (.06, .06), (.035, .11), (.02, .14), (0, .15)], col='#d8c050', kind='gloss', n=10)


@model(ao=.5)
def moneytree(m):
    rnd = random.Random(3); tips = []
    branch(m, (0, 0, 0), (0, 1, 0), 2.5, .2, 3, rnd, tips, '#5a4a3a', .8)
    for t in tips:
        for i in range(6):
            m.box(.16, .005, .07, t[0] + rnd.gauss(0, .3), t[1] + rnd.gauss(0, .3), t[2] + rnd.gauss(0, .3), rnd.choice(['#6a9a6a', '#8aaa7a', '#d8d0b0']), 'matte', rx=rnd.uniform(0, 90), ry=rnd.uniform(0, 180))
        m.ball(.06, t[0], t[1] - .3, t[2], '#c8f0ff', 'glow', n=6)


# ------------------------------------------------------------------ creatures

@model(ao=1)
def giraffe(m):
    # body along z; group 1 = neck+head pivoting at mark 'neck'
    S = [ring(w, h, y, z, n=20) for z, w, h, y in ((-1.15, .1, .12, 2.3), (-1.0, .35, .42, 2.3), (-.6, .45, .52, 2.35), (0, .48, .58, 2.45), (.5, .46, .62, 2.6), (.85, .36, .55, 2.7), (1.05, .15, .3, 2.8))]
    S2 = []
    for a, b in zip(S, S[1:]):
        for k in range(4): S2.append([tuple(Vector(p).lerp(Vector(q), k / 4)) for p, q in zip(a, b)])
    m.loft(S2 + [S[-1]], '#d8a040', 'spots', smooth=80)
    for i, (x, z) in enumerate(((.25, .6), (-.25, .6), (.25, -.75), (-.25, -.75))):
        m.group = 2 + i
        top = 2.4 if z > 0 else 2.2
        pts = [(x, top - k * (top / 12), z + (.05 if k < 6 else 0) * (1 if z > 0 else -1)) for k in range(13)]
        m.tube(pts, [lerp(.17, .06, min(1, k / 5)) + (.02 if k == 6 else 0) for k in range(13)], '#d8a040', 'spots', 8)
        m.cyl(.08, .1, x, .05, z, '#3a3028', 'matte', n=8)
        m.mark(f'leg{i}', x, top - .2, z)
    m.group = 0
    m.tube([(0, 2.5, -1.1), (0, 2.0, -1.25), (0, 1.4, -1.25)], [.04, .025, .02], '#e0c080', 'hide', 5); m.ball(.06, 0, 1.3, -1.25, '#3a3028', 'hide', s=(1, 2, 1), n=6)
    m.group = 1
    pts = spline([(0, 2.6, .6), (0, 3.3, 1.0), (0, 4.1, 1.35), (0, 4.8, 1.65)], 6)
    m.tube(pts, [lerp(.36, .13, k / (len(pts) - 1)) for k in range(len(pts))], '#d8a040', 'spots', 14)
    m.tube([(x, y + .05, z - lerp(.34, .13, k / (len(pts) - 1))) for k, (x, y, z) in enumerate(pts)], .04, '#a8783a', 'hide', 4)
    with m.at(0, 4.9, 1.75, rx=15):
        m.loft([ring(w, h, y, z, n=12) for z, w, h, y in ((-.2, .08, .1, 0), (-.05, .17, .18, 0), (.15, .15, .15, -.02), (.45, .09, .09, -.08), (.62, .08, .07, -.1), (.66, .03, .03, -.1))], '#ecd890', 'hide')
        for s in (1, -1):
            m.rod((s * .07, .12, -.05), (s * .1, .36, -.1), .025, '#e0c080', 'hide'); m.ball(.045, s * .1, .38, -.1, '#5a4030', 'cloth', n=8)
            m.ball(.035, s * .15, .05, .1, '#1a1410', 'gloss', n=8); m.ball(.08, s * .24, .12, -.1, '#e8d090', 'hide', s=(1.3, .5, .3), n=8, rz=s * 20)
    m.mark('neck', 0, 2.7, .7)


@model(ao=.3)
def robot(m):
    c = '#9aa0a8'
    for s in (1, -1):
        m.cyl(.09, .8, s * .15, .45, 0, c, 'steel'); m.box(.16, .1, .26, s * .15, .05, .04, '#555555', 'iron', b=.02)
        m.rod((s * .32, 1.4, 0), (s * .38, .85, .05), .06, c, 'steel', 8); m.ball(.08, s * .32, 1.42, 0, '#555555', 'iron'); m.ball(.07, s * .38, .8, .05, '#555555', 'iron')
    m.box(.5, .6, .3, 0, 1.18, 0, c, 'steel', b=.06, seg=2); m.box(.25, .15, .02, 0, 1.25, .155, '#60c0ff', 'glow')
    m.box(.3, .3, .28, 0, 1.68, 0, c, 'steel', b=.06, seg=2)
    for s in (1, -1): m.ball(.04, s * .07, 1.72, .14, '#ffcc40', 'glow', n=8)
    m.box(.14, .03, .02, 0, 1.6, .145, '#222222'); m.rod((0, 1.83, 0), (0, 2.0, 0), .01, '#555555', 'steel'); m.ball(.03, 0, 2.0, 0, '#ff3020', 'glow', n=6)


@model(ao=0, ground=False)
def carp(m):
    m.loft([ring(w, h, 0, z, n=10) for z, w, h in ((-.5, .02, .05), (-.2, .1, .16), (.1, .13, .19), (.35, .09, .12), (.5, .02, .03))], '#8a7a50', 'gloss')
    m.extrude([(-.45, 0), (-.75, .18), (-.7, 0), (-.75, -.18)], .02, 0, 0, 0, '#7a6a40', 'gloss', axis='x')


@model(ao=.1)
def baby(m): m.ball(.16, 0, 0, 0, '#f0e8e0', 'cloth', s=(1, .8, 1.6)); m.ball(.09, 0, .04, .24, '#e8b8a0', 'skin')


# ------------------------------------------------------------------ costume, authored around the head centre (origin between the ears at eye height)
def shell(m, prof, col, kind='cloth', n=18, s=(1, 1, 1.18), **kw): m.lathe(prof, col=col, kind=kind, n=n, s=s, smooth=kw.pop('smooth', 60), **kw)


@model(ao=0, ground=False)
def h_m1(m): shell(m, [(.135, .0), (.14, .01), (.125, .03), (.122, .08), (.1, .13), (.05, .16), (0, .165)], '#55563e', 'iron')
@model(ao=0, ground=False)
def h_stahl(m):
    shell(m, [(.15, -.06), (.128, .0), (.122, .04), (.118, .09), (.095, .135), (.05, .16), (0, .165)], '#4e5450', 'iron', s=(1, 1, 1.15))
@model(ao=0, ground=False)
def h_cap(m):  # peaked officer cap
    shell(m, [(.105, .03), (.108, .07), (.15, .12), (.14, .135), (0, .13)], '#4a4e4a', 'cloth'); m.box(.16, .012, .1, 0, .035, .15, '#151515', 'gloss', rx=15, b=.005)
    m.ball(.015, 0, .09, .135, '#cccccc', 'chrome', n=6)
@model(ao=0, ground=False)
def h_field(m): shell(m, [(.108, .03), (.11, .09), (.09, .13), (0, .14)], '#5a5a48', 'cloth'); m.box(.14, .012, .08, 0, .04, .15, '#5a5a48', 'cloth', rx=10)
@model(ao=0, ground=False)
def h_wool(m): shell(m, [(.11, .02), (.115, .05), (.108, .1), (.07, .15), (0, .165)], '#6a5a4a', 'cloth')
@model(ao=0, ground=False)
def h_fedora(m):
    shell(m, [(0, .04), (.17, .04), (.175, .05), (.11, .06), (.105, .15), (.07, .17), (0, .15)], '#4a4440', 'cloth'); shell(m, [(.112, .06), (.111, .09)], '#1a1a1a', 'cloth')
@model(ao=0, ground=False)
def h_cowboy(m):
    m.grid(20, 2, lambda u, v: (lambda a, r: (math.cos(a) * r, .05 + max(0, v - .3) * .09 * abs(math.cos(a)), math.sin(a) * r * 1.15))(u * 6.2832, .1 + v * .14), '#ece8dc', 'cloth', two=True)
    shell(m, [(.11, .05), (.1, .17), (.06, .21), (0, .18)], '#ece8dc', 'cloth'); shell(m, [(.112, .06), (.111, .085)], '#3a2a1a', 'leather')
@model(ao=0, ground=False)
def h_beret(m): m.ball(.13, .02, .11, 0, '#2e4a2a', 'cloth', s=(1.05, .4, 1.1), rz=-10)
@model(ao=0, ground=False)
def h_ranger(m): shell(m, [(0, .05), (.2, .05), (.2, .06), (.105, .065), (.09, .15), (.03, .2), (0, .2)], '#8a7a58', 'cloth')
@model(ao=0, ground=False)
def h_ushanka(m):
    shell(m, [(.12, .02), (.125, .1), (.09, .16), (0, .17)], '#5a4a3e', 'hide')
    for s in (1, -1): m.box(.03, .12, .1, s * .115, -.02, 0, '#5a4a3e', 'hide', b=.01)
@model(ao=0, ground=False)
def h_lady(m): shell(m, [(0, .07), (.19, .06), (.19, .07), (.1, .09), (.09, .15), (0, .16)], '#6a2a3a', 'cloth'); m.ball(.03, .1, .11, .03, '#e8d8c0', 'cloth', n=6)
@model(ao=0, ground=False)
def h_nurse(m): m.box(.16, .07, .08, 0, .14, .03, '#f4f4f4', 'cloth', b=.01, rx=-15)
@model(ao=0, ground=False)
def h_bandage(m): shell(m, [(.108, .02), (.112, .07), (.1, .12), (.06, .15), (0, .155)], '#ecebe4', 'cloth')
@model(ao=0, ground=False)
def h_crown(m):
    shell(m, [(.09, .1), (.1, .14)], '#e0b840', 'gold')
    for i in range(8):
        with m.at(ry=45 * i): m.cyl(.015, .06, 0, .17, .1, '#e0b840', 'gold', r2=0, n=4)
@model(ao=0, ground=False)
def h_skimask(m): m.ball(.04, 0, .17, 0, '#d02020', 'cloth', n=8); shell(m, [(.1, -.1), (.115, 0), (.11, .08), (.07, .14), (0, .155)], '#151515', 'cloth')
@model(ao=0, ground=False)
def h_tricorn(m): m.cyl(.2, .1, 0, .12, 0, '#151515', 'cloth', n=3, r2=.12, ry=180, smooth=0)


@model(ao=0, ground=False)
def g_glasses(m):  # origin between the eyes
    for s in (1, -1):
        m.torus(.022, .0025, s * .033, 0, .02, '#1a1410', 'gloss', rx=90, n=12, m=4); m.rod((s * .057, .005, .02), (s * .078, .01, -.09), .003, '#1a1410', 'gloss', 3)
    m.rod((-.01, .005, .02), (.01, .005, .02), .003, '#1a1410', 'gloss', 3)
@model(ao=0, ground=False)
def g_scarf(m):
    m.torus(.085, .04, 0, -.17, -.07, '#ffffff', 'cloth', n=14, m=6); m.box(.08, .22, .03, .05, -.3, .04, '#ffffff', 'cloth', b=.01, rz=8)


# body pieces authored in the reference body's space (hips at y=.9)
@model(ao=0, ground=False)
def b_vest(m):  # the too-small impresario's coat
    m.grid(20, 4, lambda u, v: (lambda a, r: (math.cos(a) * r * 1.2, lerp(1.5, 1.22 - .06 * v, v), math.sin(a) * r * .85))(lerp(.3, 6.0, u) + math.pi / 2, lerp(.13, .215, min(1, v * 2.5)) + .03 * v), '#1c1a1c', 'cloth', two=True)
    m.torus(.12, .05, 0, 1.5, -.01, '#4a3a2c', 'hide', n=14, m=6)


@model(ao=0, ground=False)
def b_muff(m): m.ball(.1, 0, 0, 0, '#2a2420', 'hide', s=(1.5, .85, .85), n=14)
@model(ao=0, ground=False)
def b_pack(m):
    m.box(.34, .4, .18, 0, 1.28, -.22, '#6a6448', 'cloth', b=.05, seg=2); m.cyl(.08, .5, 0, 1.55, -.2, '#5a5040', 'cloth', rz=90)
    m.cyl(.06, .14, .2, 1.0, -.05, '#555a50', 'steel'); m.box(.16, .2, .1, -.2, 1.05, -.12, '#6a6448', 'cloth', b=.02)
@model(ao=0, ground=False)
def b_bag(m): m.box(.1, .32, .38, .24, .95, 0, '#b8a888', 'cloth', b=.03); m.box(.06, .1, .3, .24, 1.13, 0, '#e8e8e0')
@model(ao=0, ground=False)
def b_wings(m):
    for s in (1, -1): m.ball(.3, s * .3, 1.4, -.2, '#a8d8ff', 'glass', s=(1, .7, .05), rz=s * 25)
@model(ao=0, ground=False)
def b_rifle(m):
    with m.at(.05, 1.15, -.33, rz=20, s=.85):
        m.box(.04, .5, .08, 0, -.3, 0, '#5a3a22', 'wood', b=.01); m.box(.04, .5, .05, 0, .15, 0, '#5a3a22', 'wood'); m.cyl(.012, .5, 0, .55, .01, '#222222', 'iron', n=6)
@model(ao=0, ground=False)
def b_locket(m): m.ball(.02, 0, 1.36, .14, '#dddddd', 'chrome', s=(1, 1.1, .4), n=8)
