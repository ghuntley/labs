"""Movable props used by the chapters. Each is its own node, origin at base centre."""
from parts import *
import vehicles

AO = dict(rays=10, dist=0.4, strength=0.6)
P = {}


def prop(fn=None, **kw):
    def deco(f): P[f.__name__.rstrip('_')] = (f, kw); return f
    return deco(fn) if fn else deco


def build(k):
    vehicles.onion(k); vehicles.fairy(k); vehicles.coach(k); vehicles.limo(k)
    for name, (f, kw) in P.items():
        with k.obj(name, solo=True, **kw): f(k)


# ---------------------------------------------------------------- road obstacles
@prop(aodist=1)
def log(k):
    k.m('bark', '#7a5c40'); k.tube([(-2.2, 0.38, 0), (-0.7, 0.42, 0.05), (0.8, 0.38, -0.05), (2.2, 0.36, 0)], [0.38, 0.4, 0.37, 0.34], 12, cap=False)
    k.rod((0.5, 0.6, 0), (0.8, 1.0, 0.3), 0.1, 0.06, 6); k.rod((-1.2, 0.5, 0.2), (-1.4, 0.7, 0.7), 0.08, 0.05, 6)
    k.m('wood', '#c8a070')
    for s, r in ((-1, 0.37), (1, 0.33)):
        with k.at(s * 2.2, 0.37, 0, s * PI / 2): k.shape(circle(r, 12))


@prop(aodist=1.5)
def boulder(k): rock(k, 0, 0.9, 0, 1.35, (1, 0.95, 0.9), '#8a8070', moss='#6a7a40', sub=3)


@prop(aodist=1.5)
def rock_(k):
    k.m('rock', '#8a8a90'); k.blob(0, 1.0, 0, 1.3, (1, 1.1, 0.9), 0.35, 1.0, 2, facet=True); k.blob(0.9, 0.4, 0.4, 0.6, (1, 0.8, 1), 0.3, 1, 1, facet=True)


@prop(noao=True)
def snowdrift(k):
    k.m('snow', '#f0f4ff')
    for x, r in ((-1.4, 0.9), (0, 1.2), (1.4, 0.9)): k.blob(x, 0, 0, r, (1.2, 0.65, 0.8), 0.15, 1, 2, flat=-0.1)


@prop(aodist=1)
def haystack(k):
    k.m('thatch', '#d8b860'); k.lathe([(1.2, 0), (1.25, 0.5), (1.0, 1.3), (0.5, 1.9), (0, 2.2)], n=16, hard=90)
    k.m('wood', '#6a4a2a'); k.rod((0, 2, 0), (0.05, 2.7, 0), 0.04)


@prop
def haybale(k):
    for x in (-1.5, 0, 1.5):
        with k.at(x, 0, 0, k.r.uniform(-0.1, 0.1)):
            k.m('thatch', '#d8b860'); k.cushion(0, 0, 0, 1.4, 0.7, 0.8, 0.25)
            k.m('fabric', '#7a5a30')
            for s in (-0.35, 0.35): k.box(s, -0.005, 0, 0.03, 0.71, 0.81, b=0)


@prop(noao=True)
def mud(k):
    k.m('mud', '#4a3420'); k.blob(0, 0, 0, 1, (2.3, 0.18, 1.0), 0.25, 1.5, 2)
    k.m('gloss', '#3a2a1a'); k.blob(0.3, 0.12, 0, 0.6, (2, 0.08, 1), 0.2, 2, 1)


@prop(aodist=0.8)
def crate_(k):
    crate(k, -0.4, 0, 0, 0.8); crate(k, 0.42, 0, 0.05, 0.8, yaw=0.1); crate(k, 0, 0.8, 0, 0.7, yaw=0.4); barrel(k, 0.9, 0, -0.6, 0.3, 0.8)


@prop(noao=True)
def hoop(k):
    k.m('glow', '#ff80c8')
    with k.at(rx=PI / 2): k.torus(0, 0, 0, 4, 0.12, 48, 6)
    k.m('gold', '#f0c860')
    for i in range(8):
        a = i * TAU / 8; k.ball(math.cos(a) * 4, math.sin(a) * 4, 0, 0.3, n=8)


@prop
def sign_(k):
    k.m('boards', '#6a4a30')
    for s in (-1, 1): k.box(s * 0.8, 0, -0.05, 0.14, 2.6, 0.14)
    k.box(0, 1.3, 0, 2.4, 1.2, 0.1, b=0.02)


# ---------------------------------------------------------------- story props
def _case(k, c):
    k.m('leather', c); k.box(0, 0, 0, 0.8, 0.55, 0.28, b=0.04)
    k.m('leather', '#3a2418')
    for s in (-0.22, 0.22): k.box(s, -0.005, 0, 0.05, 0.56, 0.29, b=0)
    k.tube(spline([(-0.1, 0.55, 0), (-0.08, 0.63, 0), (0.08, 0.63, 0), (0.1, 0.55, 0)], 3), 0.015, 5)
    k.m('gold', '#c8a040')
    for sx in (-1, 1):
        for y in (0, 0.49): k.box(sx * 0.37, y, 0, 0.07, 0.065, 0.29, b=0)


@prop
def suitcase(k): _case(k, '#8a5a34')
@prop
def suitcase1(k): _case(k, '#5a6a3a')
@prop
def suitcase2(k): _case(k, '#7a3a3a')


@prop
def basket_(k):
    basket(k, 0, 0, 0, 0.25, 0.22, True, '#c08848'); k.m('fabric', '#c04040'); k.cushion(0.08, 0.2, 0.05, 0.3, 0.04, 0.3, 0.4)


@prop(noao=True)
def net(k):
    k.m('fabric', '#a08a60'); prof = lambda t: 1.0 * math.sin(min(1, 0.15 + t) * PI) ** 0.7 if t < 0.85 else 0.45 * (1 - t) / 0.15 + 0.05
    for i in range(12):
        a = i * TAU / 12; k.tube([(prof(t) * math.cos(a + t * 2), 2.6 * t, prof(t) * math.sin(a + t * 2)) for t in np.linspace(0, 1, 10)], 0.02, 3, cap=False)
        k.tube([(prof(t) * math.cos(a - t * 2), 2.6 * t, prof(t) * math.sin(a - t * 2)) for t in np.linspace(0, 1, 10)], 0.02, 3, cap=False)
    k.rod((0, 2.6, 0), (0, 9, 0), 0.035)


@prop(noao=True)
def arrow(k):
    k.m('wood', '#8a6a40'); k.rod((0, 0, -0.5), (0, 0, 0.5), 0.015); k.m('metal', '#aaa'); k.rod((0, 0, 0.5), (0, 0, 0.65), 0.04, 0, 6)
    k.m('fabric', '#c02020'); k.box(0, -0.05, -0.4, 0.005, 0.1, 0.18, b=0); k.box(0, 0, -0.4, 0.1, 0.005, 0.18, b=0)


@prop(noao=True)
def ring_gold(k):
    k.m('gold', '#ffc840'); k.torus(0, 0.03, 0, 0.1, 0.025, 24, 8)


@prop(noao=True)
def picnic(k):
    n = 10
    for i in range(n):
        for j in range(8):
            k.m('fabric', '#c83a3a' if (i + j) % 2 else '#f4ece0'); x, z = -1.5 + i * 0.3, -1.2 + j * 0.3; k.quad((x, 0.03, z + 0.3), (x + 0.3, 0.03, z + 0.3), (x + 0.3, 0.03, z), (x, 0.03, z))
    basket(k, 0, 0.03, -0.8, 0.28, 0.25, True, '#c03020'); plate(k, 0.1, 0.03, 0.3, 0.18); bread(k, 0.1, 0.05, 0.3); bottle(k, -0.2, 0.03, 0.6, '#3a6a3a', 1.2, 1); fruit(k, 0, 0.03, -0.2, 0.15)


@prop
def jar(k):
    k.m('glass', '#d0e8ff'); k.lathe([(0, 0), (0.15, 0), (0.17, 0.05), (0.17, 0.36), (0.12, 0.42), (0.12, 0.46)], n=16, hard=80)
    k.m('metal', '#a08050'); k.cyl(0, 0.45, 0, 0.13, 0.05, n=16)


@prop
def dovecage(k):
    k.m('wood', '#7a5a3a'); table(k, 1.0, 0.8, 0.7, '#7a5a3a', style='square')
    k.m('gold', '#d8b050')
    for i in range(16): a = i * TAU / 16; k.rod((math.cos(a) * 0.38, 0.7, math.sin(a) * 0.38), (math.cos(a) * 0.38, 1.3, math.sin(a) * 0.38), 0.01, n=4, cap=False)
    for y in (0.72, 1.0, 1.3): k.torus(0, y, 0, 0.38, 0.015, 20, 4)
    k.lathe([(0.4, 1.3), (0.3, 1.5), (0.05, 1.62), (0, 1.7)], n=16)


@prop
def mail(k):
    for i in range(26):
        k.m('paper', k.vary(k.r.choice(['#e8dcc0', '#d8c8a0', '#c8b898', '#f0e8d8']), 0.08)); y = i * 0.012
        with k.at(k.r.uniform(-0.12, 0.12), y, k.r.uniform(-0.12, 0.12), k.r.uniform(0, 3), rx=k.r.uniform(-0.1, 0.1)): k.box(0, 0, 0, 0.24, 0.012, 0.15, b=0)


@prop
def plant(k): potted(k, 0, 0, 0, 1.0, dead=True)


# ---------------------------------------------------------------- food
def _food(k, v):
    if v == 0: k.m('gloss', '#d02a20'); k.ball(0, 0, 0, 0.13, 0.85, n=12); k.m('leaf', '#4a8a2a'); k.cyl(0, 0.1, 0, 0.06, 0.02, 0.01, 6)
    elif v == 1: k.m('cake', '#c89050'); k.ball(0, 0, 0, 0.14, 0.7, 1.3, 12)
    elif v == 2:
        k.m('gloss', '#a85a28'); k.ball(0, 0, 0, 0.12, 0.9, 1.4, 10); k.m('icing', '#f4f0e0'); k.rod((0, 0, 0.12), (0, 0, 0.26), 0.025); k.ball(0, 0, 0.27, 0.04, n=6)
    else:
        k.m('gloss', '#6a2a6a')
        for i in range(10): k.ball(math.cos(i * 2.4) * 0.07 * (1 - i / 14), 0.1 - i * 0.022, math.sin(i * 2.4) * 0.07 * (1 - i / 14), 0.05, n=6)


for _v in range(4): P['food' + (str(_v) if _v else '')] = ((lambda k, v=_v: _food(k, v)), {'noao': True})


@prop
def taco(k):
    plate(k, 0, 0, 0, 0.2)
    for s in (-0.07, 0.07):
        with k.at(s, 0.03, 0):
            k.m('cake', '#e8b850')
            with k.at(yaw=PI / 2): k.prism(arc(0, 0.1, 0.1, PI, TAU, 8), -0.03, 0.03)
            k.m('leaf', '#6aa030'); k.blob(0, 0.1, 0, 0.04, (0.8, 0.6, 2.2), 0.3, 3, 1); k.m('gloss', '#d03020'); k.ball(0, 0.12, 0.03, 0.02, n=6); k.ball(0, 0.12, -0.04, 0.02, n=6)


@prop(noao=True)
def pie(k):
    k.m('cake', '#d09a50'); k.lathe([(0, -0.05), (0.15, -0.05), (0.19, 0.04), (0.17, 0.06), (0, 0.06)], n=16)
    k.m('icing', '#fff8f0'); k.lathe([(0.16, 0.05), (0.12, 0.1), (0.05, 0.13), (0, 0.16)], n=14, hard=90); k.m('gloss', '#c01020'); k.ball(0, 0.17, 0, 0.03, n=8)


@prop(noao=True)
def lobster(k):
    k.m('gloss', '#d83a20'); k.ball(0, 0.08, 0, 0.09, 0.7, 1.8, 10)
    for i in range(4): k.ball(0, 0.07, -0.16 - i * 0.06, 0.07 - i * 0.01, 0.6, 1, 8)
    for s in (-1, 1): k.rod((s * 0.06, 0.08, 0.1), (s * 0.16, 0.08, 0.2), 0.02); k.ball(s * 0.18, 0.08, 0.27, 0.06, 0.6, 1.5, 8); k.rod((s * 0.02, 0.1, 0.15), (s * 0.15, 0.15, 0.45), 0.005, n=3)


@prop
def roast_(k): roast(k, 0, 0, 0, 1.0)


@prop
def pig(k):
    k.m('gloss', '#b8683a'); k.ball(0, 0.25, 0, 0.24, 0.9, 1.7, 14); k.ball(0, 0.27, 0.42, 0.16, 1, 1.1, 12); k.rod((0, 0.24, 0.55), (0, 0.24, 0.64), 0.07, 0.065, 10)
    for s in (-1, 1):
        k.rod((s * 0.09, 0.38, 0.4), (s * 0.14, 0.48, 0.45), 0.05, 0, 6)
        for z in (-0.25, 0.22): k.rod((s * 0.14, 0.15, z), (s * 0.16, 0.05, z + 0.15), 0.06, 0.04, 8)
    k.m('gloss', '#d02020'); k.ball(0, 0.22, 0.68, 0.06, n=8)


@prop
def escargot(k):
    plate(k, 0, 0, 0, 0.18)
    for i in range(6):
        a = i * TAU / 6; k.m('gloss', '#8a6a48'); k.ball(math.cos(a) * 0.09, 0.04, math.sin(a) * 0.09, 0.032, 0.8, n=8); k.m('gloss', '#6a8a30'); k.ball(math.cos(a) * 0.09, 0.065, math.sin(a) * 0.09, 0.015, 0.5, n=6)


@prop
def bowl_(k):
    bowl(k, 0, 0, 0, 0.15, '#f4f0e8', '#a8c8d8'); k.m('gold', '#d8b050'); k.torus(0, 0.105, 0, 0.148, 0.006, 16, 4)
    k.m('gloss', '#f0d040'); k.cyl(0.04, 0.08, 0.02, 0.035, 0.01, n=10)


def _cut(k, v):
    k.m('metal', '#e0e0e8'); L = (0.16, 0.24, 0.24, 0.18)[v]; k.box(0, 0, 0.04, 0.022, 0.01, L * 0.6, b=0)
    z = 0.04 - L * 0.3
    if v == 0:
        for i in (-1, 0, 1): k.box(i * 0.012, 0, z - 0.03, 0.006, 0.008, 0.07, b=0)
    elif v == 1: k.ball(0, 0.008, z - 0.04, 0.035, 0.3, 1.3, 10)
    else: k.box(0.005, 0, z - 0.06, 0.035, 0.006, 0.13, b=0)


for _v in range(4): P['cutlery' + (str(_v) if _v else '')] = ((lambda k, v=_v: _cut(k, v)), {'noao': True})


@prop
def jelly(k):
    plate(k, 0, 0, 0, 0.2); k.m('gloss', '#50c060'); k.lathe([(0.14, 0.02), (0.13, 0.08), (0.1, 0.1), (0.1, 0.15), (0.06, 0.2), (0, 0.21)], n=12, hard=80)


@prop
def burger(k):
    k.m('paper', '#c8a070'); k.box(0, 0, 0, 0.3, 0.36, 0.2, b=0.01, top=(1.05, 1.1)); k.m('paper', '#b02020'); k.box(0, 0.12, 0.104, 0.16, 0.12, 0.01, b=0)


@prop
def axe(k):
    """Toy battle axe, centred on its grip."""
    k.m('gloss', '#c88a40'); k.rod((0, -0.4, 0), (0, 0.45, 0), 0.03, n=8)
    k.m('gloss', '#e8c060')
    for s in (-1, 1): k.prism([(s * 0.03, 0.22), (s * 0.2, 0.12), (s * 0.3, 0.05)] + [(s * (0.3 + 0.08 * math.sin(t * PI)), 0.05 + 0.5 * t) for t in np.linspace(0.1, 1, 6)] + [(s * 0.2, 0.46), (s * 0.03, 0.38)], -0.025, 0.025, b=0.01)
    k.m('gold', '#d8a030')
    with k.at(0, 0.3, 0, rx=PI / 2): k.cyl(0, -0.04, 0, 0.13, 0.08, n=16, b=0.01)


# ---------------------------------------------------------------- furniture and magic
@prop(aodist=0.8)
def wardrobe_(k):
    wardrobe(k, 1.5, 2.3, 0.7, '#9a5a3a'); eyes(k, 1.75, 0.42, 0.22)


def eyes(k, y, z, d=0.15, r=0.09):
    for s in (-1, 1):
        k.m('gloss', '#ffffff'); k.ball(s * d, y, z, r, 1.2, 0.6, 10); k.m('gloss', '#201810'); k.ball(s * d, y, z + r * 0.5, r * 0.45, 1.2, 0.5, 8)


@prop(aodist=0.6)
def armchair_(k): armchair(k, '#c04a6a', gilt=True); eyes(k, 0.85, -0.24, 0.14, 0.08)


@prop
def lamp(k):
    k.m('gold', '#d8b050'); k.lathe([(0.25, 0), (0.25, 0.04), (0.05, 0.12), (0.03, 0.8), (0.06, 0.9), (0.03, 1.0), (0.03, 1.4)], n=12, hard=70)
    k.m('glow', '#c89868'); k.lathe([(0.38, 1.3), (0.22, 1.8)], n=18); k.lathe([(0.21, 1.8), (0.37, 1.3)], n=18); eyes(k, 1.52, 0.31, 0.1, 0.06)


@prop
def footstool(k):
    k.m('cloth', '#7a5ab0'); k.cushion(0, 0.2, 0, 0.8, 0.3, 0.6, 0.35); k.m('gold', '#d8b050')
    for sx in (-1, 1):
        for sz in (-1, 1): leg(k, sx * 0.3, sz * 0.2, 0.24, 0.04)
    eyes(k, 0.36, 0.3, 0.12, 0.06)


@prop(noao=True)
def card(k):
    k.m('glow', '#b8b0c8'); k.box(0, -0.1, 0, 0.3, 0.2, 0.01, b=0); k.m('gold', '#e0b040'); k.frame(rrect(0.26, 0.16, 0.01, 1), 0.012, -0.008, 0.008, b=0)


@prop(noao=True)
def tiara(k):
    k.m('metal', '#e8e8f0'); k.torus(0, 0.02, 0, 0.09, 0.012, 20, 5)
    for i in range(-2, 3):
        a = i * 0.45; h = 0.1 - abs(i) * 0.025; k.rod((math.sin(a) * 0.09, 0.02, math.cos(a) * 0.09), (math.sin(a) * 0.1, 0.02 + h, math.cos(a) * 0.1), 0.015, 0, 5)
    k.m('gloss', '#e04080'); k.ball(0, 0.07, 0.1, 0.02, n=8)


@prop
def plush(k):
    k.m('cloth', '#c83a30'); k.ball(0, 0.17, 0, 0.16, 1.15, 1, 12); k.ball(0, 0.4, 0.04, 0.12, n=12); k.ball(0, 0.38, 0.15, 0.08, 0.8, 1.2, 10)
    k.tube(spline([(0, 0.08, -0.12), (0.15, 0.05, -0.25), (0.28, 0.06, -0.15)], 4), lambda t: 0.07 * (1 - t) + 0.01, 8)
    for s in (-1, 1):
        k.ball(s * 0.12, 0.06, 0.1, 0.06, 0.8, 1.3, 8)
        with k.at(s * 0.1, 0.25, -0.08, s * 0.6): k.prism([(0, 0), (s * 0.22, 0.15), (s * 0.2, 0.0), (s * 0.12, 0.02), (s * 0.1, -0.06)], -0.01, 0.01)
        k.m('icing', '#f0d8a0'); k.rod((s * 0.06, 0.48, 0), (s * 0.09, 0.58, -0.04), 0.025, 0, 6); k.m('cloth', '#c83a30')
    k.m('cloth', '#e8a060'); k.ball(0, 0.16, 0.09, 0.11, 1.2, 0.7, 10); eyes(k, 0.44, 0.14, 0.05, 0.025)


@prop
def musicbox(k):
    k.m('paint', '#f0d0e0'); k.box(0, 0, 0, 0.3, 0.14, 0.22, b=0.015)
    with k.at(0, 0.14, -0.11, rx=-1.8): k.box(0, 0, 0.11, 0.3, 0.03, 0.22, b=0.01)
    k.m('gold', '#d8b050'); k.box(0, 0.06, 0.112, 0.05, 0.04, 0.01, b=0)
    k.m('icing', '#f080a0'); k.lathe([(0.04, 0.14), (0.01, 0.22), (0, 0.23)], n=10); k.ball(0, 0.25, 0, 0.018, n=8)


@prop
def purse(k):
    k.m('leather', '#7a5232'); k.lathe([(0, 0), (0.12, 0.01), (0.16, 0.1), (0.12, 0.2), (0.05, 0.26), (0.09, 0.33), (0.07, 0.34)], n=14, hard=90)
    k.m('fabric', '#c8a860'); k.torus(0, 0.26, 0, 0.055, 0.012, 12, 4)


@prop(noao=True)
def coins(k):
    k.m('gold', '#f0c040')
    for i in range(22):
        a = i * 2.4; r = 0.08 + 0.3 * (i / 22)
        with k.at(math.cos(a) * r, 0.005 + (0.02 if i < 6 else 0), math.sin(a) * r * 0.7, rx=k.r.uniform(-0.2, 0.2)): k.cyl(0, 0, 0, 0.04, 0.012, n=10)
