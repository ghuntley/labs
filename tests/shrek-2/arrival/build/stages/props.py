"""Movable props used by the chapters. Each is its own node, origin at base centre."""
from parts import *
import vehicles, wares

AO = dict(rays=10, dist=0.4, strength=0.6)
P = {}


def prop(fn=None, **kw):
    def deco(f): P[f.__name__.rstrip('_')] = (f, kw); return f
    return deco(fn) if fn else deco


def build(k):
    vehicles.onion(k); vehicles.fairy(k); vehicles.coach(k); vehicles.limo(k)
    for name, f in wares.PROPS.items():
        P[name] = (f, {'noao': True} if name.startswith(('food', 'cutlery', 'pie', 'lobster', 'tiara')) else {'aodist': .6 if name in ('wardrobe', 'armchair') else .3})
    for name, (f, kw) in P.items():
        k.alias = {'brass': 'gold', 'silver': 'pewter', 'plush': 'cloth', 'icing': 'food', 'candy': 'glaze', 'bone': 'wax', 'hide': 'leather'} if name in wares.PROPS else {}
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


# ---------------------------------------------------------------- magic and keepsakes
@prop(noao=True)
def card(k):
    k.m('glow', '#b8b0c8'); k.box(0, -0.1, 0, 0.3, 0.2, 0.01, b=0); k.m('gold', '#e0b040'); k.frame(rrect(0.26, 0.16, 0.01, 1), 0.012, -0.008, 0.008, b=0)


@prop(noao=True)
def coins(k):
    k.m('gold', '#f0c040')
    for i in range(22):
        a = i * 2.4; r = 0.08 + 0.3 * (i / 22)
        with k.at(math.cos(a) * r, 0.005 + (0.02 if i < 6 else 0), math.sin(a) * r * 0.7, rx=k.r.uniform(-0.2, 0.2)): k.cyl(0, 0, 0, 0.04, 0.012, n=10)
