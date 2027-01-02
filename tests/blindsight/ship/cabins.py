"""The small interiors: crew tents, the holding pens, the shuttle Scylla and the escape pod."""
import math, random
import numpy as np
from world import Set
from model import *
from parts import *
from arch import *
import furnish, bays, marks  # noqa: F401
from furnish import serpent

HAZ = Mat('hazard', '#b8902c', 0.5)
TR = Mat('tread', '#80827f', 0.45, 0.8, 0.2)


def small(id, layout, box, target=0.45, **k):
    S = Set(id, layout, box); S.channel('screen', '#ffffff'); S.channel('face', '#ffe8d4')
    S.bake = dict(exposure='auto', target=target, autoLight=False, bounce=1.1, cell=0.35, maxProbes=5000, density=24, vertexCell=0.06, maxPoints=12000, **k)
    return S


def floor_disc(g, mat, r, y=0.0, lm=1.0):
    d = disc(r, 64); d.UV = d.P[:, [0, 2]].copy(); g.add(mat, d, T(0, y, 0), lm=lm)


# ------------------------------------------------------------------ tents
TR_, TH = 3.2, 3.0
def shell_pt(a, t, off=0.0):
    """Point on the inside of the tent; a=0 toward +z, t 0..1 from floor to crown."""
    el = t * PI / 2; r = TR_ * math.cos(el) ** 0.75 - off; return A((math.sin(a) * r, TH * math.sin(el) ** 1.15, math.cos(a) * r))
def on_wall(g, a, t, off=0.1):
    p = shell_pt(a, t, off); return g.at(*p, a + PI, rx=t * 1.2)


def tent_shell(S, c, c2, ch, gores=14):
    n, m = gores * 6, 20; Aa, Tt = np.meshgrid(np.linspace(0, TAU, n + 1), np.linspace(0, 1, m + 1)); el = Tt * PI / 2
    sw = np.abs(np.sin(Aa * gores / 2)) ** 0.7; r = TR_ * np.cos(el) ** 0.75 * (1 + 0.05 * sw * (1 - Tt * 0.6))
    P = np.stack([np.sin(Aa) * r, TH * np.sin(el) ** 1.15, np.cos(Aa) * r], -1); P = P + (fbm(P * 2.0, 2, 3)[..., None] - 0.5) * 0.05
    g = grid(P, np.stack([Aa * TR_, Tt * TH * 1.4], -1))
    if ((g.P - (0, 1, 0)) * g.N).sum() > 0: g = g.flip()
    S.add(fabric(c, 1.5, 0.6), g)
    for i in range(gores):
        a = i / gores * TAU; S.tube(cloth(c2, 'webbing', w=0.1), [shell_pt(a, t, 0.01) for t in np.linspace(0, 0.93, 16)], 0.025, n=5, caps=False)
        if i % 2 == 0: S.tube(lamp(ch, 1.6 if ch == 'tent' else 0.8), [shell_pt(a + 0.02, t, 0.05) for t in np.linspace(0.35, 0.8, 10)], 0.012, n=4, caps=False)
    for t in (0.3, 0.62): S.tube(cloth(c2, 'webbing', w=0.1), [shell_pt(a, t, 0.02) for a in np.linspace(0, TAU, 64, endpoint=False)], 0.015, n=4, loop=True)
    floor_disc(S, fabric('#8a8c90', 0.6, 0.05), TR_ + 0.2)
    S.torus(rubber('#34363a'), 0, 0.1, 0, TR_ - 0.02, 0.13, 64, 8)
    S.lathe(GRAPH, 0, TH - 0.25, 0, [(0, 0), (0.3, 0), (0.45, 0.1), (0.5, 0.3)], 24); S.cyl(lamp(ch, 3), 0, TH - 0.26, 0, 0.25, 0.012, n=24)
    # zipped door behind the occupant
    ring = [shell_pt(0.28 * math.cos(q), 0.3 + 0.27 * math.sin(q), 0.04) for q in np.linspace(0, TAU, 32, endpoint=False)]
    S.tube(GRAPH, ring, 0.03, n=6, loop=True); S.tube(ALU, [shell_pt(0.0, t, 0.05) for t in np.linspace(0.05, 0.55, 10)], 0.008, n=4)


def belongings(S, R, spots, n=14):
    """Things stuck to the wall: notes, photographs, pouches, tools."""
    for i in range(n):
        a, t = R.choice(spots); a += R.uniform(-0.18, 0.18); t += R.uniform(-0.06, 0.06)
        with on_wall(S, a, t, 0.1):
            k = R.random()
            if k < 0.45:
                with S.at(rz=R.uniform(-0.15, 0.15)): S.panel(pic(R.choice(['note1', 'note2', 'note3', 'photo0', 'photo1', 'photo2', 'sketch', 'chart']), 0.7), 0, 0, 0, 0.24, 0.18 if R.random() < 0.6 else 0.28)
            elif k < 0.75: S.soft(fabric(R.choice(['#c8c0b0', '#90a0b0', '#c89870', '#a0a890']), 1.2, 0.1, s_=0.4), 0, 0, 0.05, 0.3, 0.22, 0.12, 0.4, 10, 6); S.box(WEB, -0.16, -0.02, 0.11, 0.16, 0.02, 0.115, bev=0)
            else: S.cyl(R.choice([ALU, ORANGE, BLUE]), -0.1, 0, 0.04, 0.03, 0.2, n=10, axis='x'); S.box(WEB, -0.02, -0.05, 0.0, 0.02, 0.05, 0.075, bev=0)
        S.props += 1


def tent(only=None):
    S = small('tent', 'tent.siri', [-3.3, -0.1, -3.3, 3.3, 3.1, 3.3], 0.4); R = random.Random(4)
    S.channel('tent', 3000); S.channel('holo', '#70b0ff'); S.channel('warm', 2600)
    with S.inz('tent'):
        tent_shell(S, '#e8dcc8', '#9a7a58', 'tent')
        # bedroll
        with S.at(-1.7, 0, 0.6, 0.3):
            S.cushion(fabric('#7a8aa0', 1.0, 0.1), 0, 0, 0, 0.95, 0.16, 2.0, 0.2, 6)
            S.cushion(fabric('#b08868', 1.0, 0.2), 0.02, 0.13, 0.25, 0.9, 0.1, 1.4, 0.6, 8); S.cushion(fabric('#e0dcd4', 1.0, 0.2), 0, 0.14, -0.72, 0.6, 0.12, 0.36, 0.7, 6)
            S.put('tablet', 0.1, 0.25, 0.1, 0.6)
        S.props += 1
        # projectors under the floating screens
        for e in S.L['extras']:
            if e['k'] != 'screen': continue
            with S.at(e['x'], 0, e['z'], e['ry']):
                S.lathe(GRAPH, 0, 0, -0.25, [(0.16, 0), (0.16, 0.04), (0.08, 0.1), (0.06, 0.3), (0.1, 0.34)], 16); S.cyl(lamp('holo', 3), 0, 0.34, -0.25, 0.07, 0.01, n=12)
                c = '#%06x' % e['color']; S.area((0, e['y'], 0.05), (e['w'] / 2, 0, 0), (0, e['h'] / 2, 0), 1.6, 'screen', c=c, d=(0, 0, 1), rng=6, key=False)
        S.point((0, 1.4, -1.2), 1.2, 'holo', rng=5, rad=0.3, shadow=False, key=False)
        # stores around the edge
        for n, a, r in (('duffel', 1.2, 2.6), ('bag1', 1.6, 2.6), ('case1', 2.0, 2.7), ('bag4', 0.8, 2.6), ('crate3', 2.4, 2.75), ('bag2', -2.3, 2.7), ('case2', -0.8, 2.6), ('bag0', 2.8, 2.75), ('duffel', -2.8, 2.7), ('case0', PI, 2.8)):
            S.put(n, math.sin(a) * r, 0, math.cos(a) * r, a + PI + R.uniform(-0.3, 0.3), sc=0.7 if n == 'crate3' else 1)
        S.put('mug', 1.5, 0, 0.9); S.put('bulb1', 1.65, 0, 1.05); S.put('bulb0', -0.9, 0, -1.9); S.put('brick2', 0.9, 0, -1.8, 0.7)
        # a reading lamp on a stalk
        S.tube(GRAPH, spline([(2.2, 0, 0.2), (2.25, 0.8, 0.2), (2.0, 1.3, 0.3), (1.8, 1.35, 0.4)], 6), 0.015); S.cyl(GRAPH, 2.2, 0, 0.2, 0.15, 0.03, n=16)
        downlight(S, (1.8, 1.33, 0.4), (-0.3, -1, 0.2), 'warm', 3, 0.08, 100, 4, rng=5)
        belongings(S, R, [(1.3, 0.4), (1.7, 0.45), (-1.5, 0.42), (-1.9, 0.38), (2.75, 0.62), (-2.75, 0.62), (0.7, 0.4), (-0.7, 0.45), (PI, 0.64), (2.75, 0.14), (-2.75, 0.14), (PI, 0.14)], 34)
        with on_wall(S, -1.3, 0.2, 0.1): net(S, -0.5, 0.5, -0.3, 0.3, 0.1, 0.2, 0.06, WEB3)
        S.point((0, 2.4, 0), 6, 'tent', rng=8, rad=0.5)
        for a in (0.8, 2.4, 3.9, 5.5): S.point(shell_pt(a, 0.55, 0.5), 1.5, 'tent', rng=5, rad=0.4, shadow=False, key=False)
    S.probe((0, 1.3, 0), [-3.2, 0, -3.2, 3.2, 3, 3.2])
    S.look = dict(fog=0x0c0a08, dens=0.004, vig=0.45, bloom=0.07)
    S.variant('siri', share='default')
    S.variant('dark', dict(tent=('#5878c8', 0.12), warm=0, holo=1.2, screen=1.6), look=dict(fog=0x05070c, vig=0.6), bake=dict(target=0.1))
    return S


def lair(only=None):
    """Sarasti's tent."""
    S = small('lair', 'tent.sarasti', [-3.3, -0.1, -3.3, 3.3, 3.1, 3.3], 0.22)
    S.channel('red', '#ff4a30'); S.channel('holo', '#70a0ff'); S.channel('face', '#ffd0c0')
    with S.inz('tent'):
        tent_shell(S, '#8a7c80', '#3a2c30', 'red', 12)
        c = S.item('console'); S.put('console2', c['x'], 0, c['z'], c['ry'], sc=c['s'])
        # a bare slab to rest on, and instruments in strict order
        with S.at(2.2, 0, 0.9, -1.2): S.cb(GRAPH, 0, 0, 0, 0.8, 0.35, 2.0, bev=0.03); S.cushion(cloth('#3a3034', 'leather', 0.5, 0.05), 0, 0.35, 0, 0.74, 0.08, 1.94, 0.1)
        with S.at(1.5, 0, -0.6):
            S.lathe(GRAPH, 0, 0, 0, [(0.3, 0), (0.3, 0.05), (0.1, 0.15), (0.07, 0.8), (0.18, 0.95), (0.18, 1.0), (0, 1.0)], 24); S.torus(lamp('holo', 3), 0, 1.0, 0, 0.14, 0.012, 24, 4)
        S.point((1.5, 1.6, -0.6), 1.0, 'holo', rng=5, rad=0.3, shadow=False, key=False)
        for i, a in enumerate((2.75, PI, 3.55)):
            with on_wall(S, a, 0.42, 0.12): screen(S, ('s_red', 's_warn', 's_tac')[i], 0, 0, 0, 0.6, 0.4, 0.7, light=0.8)
        with on_wall(S, -1.6, 0.4, 0.1):
            plate(S, GRAPH, 0, 0, 0, 1.0, 0.6, 0.02)
            for i in range(9): S.rod(CHROME, (-0.4 + i * 0.1, -0.2, 0.04), (-0.4 + i * 0.1, 0.05 + 0.15 * ((i * 7) % 5) / 5, 0.04), 0.008, r2=0.003)
        S.props += 6
        loom(S, [(-1.9, 0.03, -1.8), (-1.2, 0.03, -2.6), (0.5, 0.03, -2.8), (1.6, 0.03, -2.0), (1.5, 0.03, -0.8)], 3, 0.014, 0.03, seed=3, mats=[CABLES[0], lamp('red', 1.2, anim=3)])
        S.point((0, 2.5, -0.5), 3, 'red', rng=8, rad=0.5, key=False)
        for a in (2.4, 3.9): S.point(shell_pt(a, 0.2, 0.4), 3, 'red', rng=5, rad=0.3, key=False)
        S.point((-1.6, 1.3, -1.3), 1.5, 'holo', rng=5, rad=0.3, key=False)
        marks.light(S, {'him': ((0, 1.3), 1, 1.0)}, e=2.2, dist=1.6)
    S.probe((0, 1.3, 0.5), [-3.2, 0, -3.2, 3.2, 3, 3.2])
    S.look = dict(fog=0x0c0404, dens=0.015, vig=0.55, bloom=0.08)
    S.variant('sarasti', share='default')
    return S


# ------------------------------------------------------------------ pens
@mod(aor=0.5)
def cage(g):
    """A containment cell around a 2.9 m field. Its floor is at 0.2 m."""
    h = 1.55
    g.slab(GRAPH, chamfer_rect(3.3, 3.3, 0.3), 0.18, bev=0.02); g.slab(TR, chamfer_rect(2.9, 2.9, 0.2), 0.02, 0.18)
    g.torus(lamp('hot', 1.5), 0, 0.205, 0, 1.2, 0.012, 48, 4)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * h, sz * h; g.cb(worn('#5c5e60'), x, 0.1, z, 0.16, 3.2, 0.16, bev=0.02)
            for y in (0.5, 1.3, 2.1, 2.9): g.cb(COPPER, x, y, z, 0.2, 0.12, 0.2, bev=0.02); g.cb(lamp('hot', 2), x, y + 0.13, z, 0.17, 0.03, 0.17, bev=0)
            g.cb(HAZ, x, 0.18, z, 0.17, 0.25, 0.17, bev=0)
    # crown and the column that feeds it
    g.slab(worn('#55575a'), chamfer_rect(3.3, 3.3, 0.3), 0.25, 3.2, bev=0.03)
    g.lathe(GRAPH, 0, 2.95, 0, [(0, 0.1), (0.5, 0.1), (0.6, 0.0), (0.8, 0.0), (1.0, 0.25)], 40); g.cyl(lamp('hot', 3), 0, 3.04, 0, 0.45, 0.012, n=32)
    g.cyl(SLATE, 0, 3.45, 0, 0.4, 1.0, n=20)
    for i in range(6):
        a = i / 6 * TAU; hose(g, rubber('#3a3a3c') if i % 2 else COPPER, [(math.sin(a) * 1.2, 3.45, math.cos(a) * 1.2), (math.sin(a) * 0.8, 3.9, math.cos(a) * 0.8), (math.sin(a) * 0.45, 4.4, math.cos(a) * 0.45)], 0.05, 5)
    # bars on the back only, so the occupant stays in view
    for i in range(11): g.rod(STEEL, (-1.3 + i * 0.26, 0.2, -h), (-1.3 + i * 0.26, 3.2, -h), 0.02, n=6, caps=False)
    for y in (1.2, 2.2): g.box(GRAPH, -h, y, -h - 0.03, h, y + 0.06, -h + 0.03)
    g.box(HAZ, -1.3, 0.04, 1.65, 1.3, 0.14, 1.66, bev=0)
    with g.at(1.0, 0.2, 1.72, rx=-0.6): screen(g, 's_spec', 0, 0.15, 0, 0.45, 0.3, 1.3)
    g.cb(GRAPH, 1.0, 0, 1.72, 0.1, 0.3, 0.1)
    g.spot((0, 2.9, 0.3), (0, -1, -0.1), 14, 'hot', cone=100, rng=7, rad=0.3, key=True, volumetric=1.0)


@mod(ground=False, aor=0.3)
def reach(g):
    """A teleoperator reaching out of its burrow along +z."""
    serpent(g, [(0, 0, -0.3), (0, 0.1, 0.4), (0.3, 0.5, 0.9), (0.2, 0.3, 1.5), (-0.1, -0.2, 1.9)], 0.11, 0.045, 36, BONE2, GRAPH, 'hot')


def pens(only=None):
    S = small('pens', 'pens.default', [-6.2, -0.1, -5.2, 6.2, 4.5, 5.2], 0.35); S.bake.update(cell=0.5, density=14, vertexCell=0.1)
    S.channel('hot', '#ff7a50'); S.channel('key', '#a8c0d8'); S.channel('guide', '#ffa060'); S.channel('bio', '#80d0d0')
    w, d, h = 6.1, 5.1, 4.4
    with S.inz('pens'):
        room(S, -w, w, -d, d, h, photo('p_deck', r=0.45, m=0.25), ARMOR, WORKS, doors='', ch=0.6)
        ribs(S, -w, w, (-4.8, -2.4, 0, 2.4, 4.8), h, 0.6, worn('#4e5052'), 0.3, 0.25)
        for i, c in enumerate(S.items('cage')): S.put('cage', c['x'], 0, c['z'])
        for c in S.items('tank'): S.put('tank2', c['x'], 0, c['z'], -math.copysign(0.8, c['x']))
        for c in S.items('rack'): S.put('rack', c['x'], 0, c['z'], c['ry'])
        for i, c in enumerate(S.items('console')): S.put(('console2', 'console3')[i], c['x'], 0, c['z'], c['ry'])
        # burrows in the side walls with arms reaching toward the cells
        for s in (-1, 1):
            with S.at(s * (w - 0.02), 2.5, 0.2, -s * PI / 2):
                S.lathe(worn('#5c5e60'), 0, 0, 0, [(0.75, 0), (0.7, 0.3), (0.55, 0.4), (0.45, 0.35), (0.42, 0.02)], 32, axis='z')
                S.cyl(BLACK, 0, 0, 0.02, 0.43, 0.01, n=32, axis='z'); S.torus(lamp('hot', 2.5), 0, 0, 0.38, 0.5, 0.015, 32, 4, axis='z')
                for i in range(8): a = i / 8 * TAU; S.cyl(STEEL, math.cos(a) * 0.63, math.sin(a) * 0.63, 0.33, 0.03, 0.08, n=6, axis='z')
                p = S.w(0, 0, 0.1); S.put('reach', 0, 0, 0.1, tag=f'arm{s}', moves=True)
                S.data.setdefault('sway', []).append(dict(tag=f'arm{s}', at=[round(float(v), 3) for v in p], arm=1))
                S.skin(HEAVY, 2.2 * s, -0.7, 0.01, 2.0, 2.6, (0.1, 0, 0.9, 1)); relief(S, 2.2 * s, -0.7, 0.01, 2.0, 2.6, s + 5, 'heavy', 0.25)
        # back wall
        with S.at(0, 0, -d + 0.02):
            for i, x in enumerate((-2.3, 2.3)):
                S.skin(photo('p_heavy' if i else 'p_life', k=1.3), x, 1.8, 0, 3.2, 3.0, (0, 0, 1, 1)); relief(S, x, 1.8, 0, 3.2, 3.0, 11 + i, 'heavy', 0.25)
            S.skin(photo('p_avion', k=1.5), 0, 1.6, 0, 1.1, 2.8, (0.3, 0, 0.7, 1)); relief(S, 0, 1.6, 0, 1.1, 2.8, 3, 'rack')
            decal(S, 'p_quar', 0, 3.4, 0.01, 0.7)
            for i, (y, r, m) in enumerate(((3.6, 0.12, ALU), (3.9, 0.08, COPPER))): run(S, m, [(-w, y, 0.3), (w, y, 0.3)], r, 2.0)
        with S.at(0, 0, d - 0.02, PI):
            hatch(S, 1.0, 1.4, 'guide', body=worn('#6a6c6c'))
            for s in (-1, 1): S.skin(WORKS, s * 3.5, 1.8, 0, 3, 3); relief(S, s * 3.5, 1.8, 0, 3, 3, s + 20, 'works', 0.2)
        for x in (-4.5, 0, 4.5): run(S, Mat('cast', '#70706c', 0.5, 0.8), [(x, 4.15, -d), (x, 4.15, d)], 0.15, 2.5)
        # floor
        fdecal(S, 'stripe', 0, 0, 0.4, 8.5, a=0.6, d=0.3); fdecal(S, 'chev', 0, 0, 1.6, 1.2, '#c8b090', 0.6, rot=PI / 2)
        for x, z, n in ((-2.3, 0.6, 'd_stain'), (2.5, 0.8, 'd_burn'), (0.3, -2, 'd_stain2'), (-4.5, 0, 'd_scuff')): fdecal(S, n, x, 0, z, 2.6, '#100c0a', 0.5, rot=x)
        for s in (-1, 1): loom(S, [(s * 3.6, 0.03, 2.9), (s * 4.8, 0.03, 2.6), (s * 5.0, 0.03, 0.5), (s * 4.0, 0.03, -1.0)], 4, 0.02, 0.05, seed=s + 2)
        S.put('crate1', -5.2, 0, 4.2, 0.3); S.put('case2', -5.2, 0.8, 4.2, 1.0); S.put('bottle0', 5.5, 0, 4.4); S.put('bottle1', 5.2, 0, 4.6); S.put('bottle2', 5.6, 0, 4.0)
        # light
        for z in (1.2, 3.4): strip(S, (-1.5, 4.0, z), (1.5, 4.0, z), 'key', 14, 0.1, 4, rng=12, key=False)
        S.aim((0, 3.6, 3.0), (0, 1.2, -1.8), 18, 'key', cone=90, rng=12, rad=0.4, key=False)
        for s in (-1, 1): S.point((s * 2.3, 1.5, 0.6), 3, 'hot', rng=6, rad=0.6, key=False, shadow=False)
        S.point((0, 2.5, 0), 5, 'key', rng=12, rad=1, shadow=False, key=False)
    S.probe((0, 1.7, 1.5), [-6, 0, -5, 6, 4.4, 5])
    S.look = dict(fog=0x0e0a0a, dens=0.012, vig=0.5, vol=0.9, bloom=0.08)
    return S


# ------------------------------------------------------------------ shuttle
def shuttle(only=None):
    S = small('shuttle', 'shuttle.default', [-2.0, -0.1, -3.2, 2.0, 2.8, 3.2], 0.45)
    S.channel('warm', '#ffb080'); S.channel('bridge', '#90b8f0'); S.channel('guide', '#ff9050')
    w, d, h = 1.95, 3.1, 2.7
    with S.inz('shuttle'):
        room(S, -w, w, -d, d, h, photo('p_deck', r=0.5, m=0.2), photo('p_pad', k=0.75), WORKS, doors='', ch=0.6)
        ribs(S, -w, w, (-2.9, -1.9, -0.15, 1.9, 2.9), h, 0.6, worn('#55585a'), 0.14, 0.1)
        for c in S.items('couch'): S.put('couch', c['x'], 0, c['z'], c['ry'])
        c = S.item('console'); S.put('console3', c['x'], 0, c['z'], c['ry'])
        with S.at(0, 0, -d + 0.02):
            for s in (-1, 1):
                S.skin(photo('p_avion', k=1.5), s * 1.45, 1.1, 0, 0.8, 1.9, (0.3, 0, 0.7, 1)); relief(S, s * 1.45, 1.1, 0, 0.8, 1.9, s + 4, 'rack')
                with S.at(s * 1.0, 2.05, 0.05, ry=-s * 0.3, rx=0.2): screen(S, 's_tac' if s > 0 else 's_sys', 0, 0, 0, 0.6, 0.4, 1.3, light=1.5)
        with S.at(0, 0, d - 0.02, PI): hatch(S, 0.8, 1.2, 'guide', body=BONE2)
        # overhead lockers, nets and rails
        for s in (-1, 1):
            S.box(worn('#6a6c6a'), s * 1.0, 2.25, -1.8, s * 1.5, 2.65, 1.8, bev=0.03)
            with S.at(s * 0.995, 2.45, 0, -s * PI / 2):
                for i in range(4): S.skin(photo('p_lock', k=0.8), -1.35 + i * 0.9, 0, 0, 0.86, 0.34, (0.5 * (i % 2), 0.5, 0.5 + 0.5 * (i % 2), 0.75))
            S.rod(YELLOW.k(0.85), (s * 0.95, 2.18, -1.8), (s * 0.95, 2.18, 1.8), 0.018)
            loom(S, [(s * 0.5, 2.62, -3), (s * 0.55, 2.55, 0), (s * 0.5, 2.62, 3)], 5, 0.015, 0.05, seed=s + 7, ties=1)
            S.box(lamp('guide', 1.5), s * 0.55, 0, -2, s * 0.58, 0.01, 2.6, bev=0)
        with S.at(w - 0.03, 0, 0.05, -PI / 2):
            S.skin(photo('p_bags', k=1.2), 0, 1.1, 0, 1.3, 1.6, (0.1, 0, 0.9, 1)); net(S, -0.65, 0.65, 0.3, 1.9, 0.12, 0.26, 0.06, WEB3)
            S.soft(fabric('#c8c0b0', 1.1, 0.1, s_=0.5), -0.2, 0.8, 0.06, 0.6, 0.5, 0.15, 0.4, 10, 6); S.soft(fabric('#b0a090', 1.1, 0.1, s_=0.5), 0.25, 1.45, 0.06, 0.5, 0.4, 0.15, 0.4, 10, 6)
        with S.at(-w + 0.03, 0, 2.35, PI / 2): S.put('extinguisher', 0, 0.9, 0); S.put('wallpanel', 0, 1.8, 0)
        with S.at(-w + 0.03, 0, -0.15, PI / 2): S.put('jbox', 0, 1.5, 0.1)
        S.put('case1', -1.4, 0, 1.7, 1.5); S.put('bag3', -1.4, 0, 2.5, 1.4); S.put('duffel', 1.4, 0, 2.4, 1.6); S.put('medkit', 1.5, 0, -2.4, -1.2)
        S.props += 4
        strip(S, (0, 2.6, -1.5), (0, 2.6, 0.3), 'warm', 5, 0.1, 4, rng=7, key=False); strip(S, (0, 2.6, 1.0), (0, 2.6, 2.2), 'warm', 3, 0.1, 3, rng=6, key=False)
        S.point((0, 1.6, -1.8), 3, 'bridge', rng=6, rad=0.4, key=False, shadow=False)
        marks.light(S, {'c1': ((1.1, 1.3), -1, 1.0), 'c2': ((1.1, 1.3), 1, 1.0), 'c3': ((1.1, 1.3), -1, 1.0)}, e=2.6, dist=1.4, clamp=lambda p: (np.clip(p[0], -0.9, 0.9), min(p[1], 2.3), p[2]))
    S.probe((0, 1.3, 0.5), [-1.9, 0, -3, 1.9, 2.7, 3])
    S.look = dict(fog=0x0e0a08, dens=0.006, vig=0.5, bloom=0.07)
    return S


# ------------------------------------------------------------------ pod
def pod(only=None):
    S = small('pod', 'pod.default', [-1.6, -0.3, -2.4, 1.6, 2.7, 2.1], 0.3)
    S.channel('warm', 2800); S.channel('out', '#a8c8ff'); S.channel('holo', '#70b0ff'); S.channel('guide', '#ffb070')
    R, cy = 1.5, 1.2
    pt = lambda a, z, r=R: (math.cos(a) * r, cy + math.sin(a) * r * 0.95, z)
    with S.inz('pod'):
        aa, zz = np.meshgrid(np.linspace(0, TAU, 49), [-1.6, -0.8, 0, 0.9, 1.5, 2.0]); rr = R * (1 - 0.25 * np.clip((zz - 0.9) / 1.1, 0, 1))
        P = np.stack([np.cos(aa) * rr, cy + np.sin(aa) * rr * 0.95, zz], -1); g = grid(P, np.stack([aa * R, zz], -1))
        if ((g.P - (0, cy, 0)) * g.N)[:, :2].sum() > 0: g = g.flip()
        S.add(photo('p_pad', '#d8d4cc', 0.8, k=0.8), g, lm=1.0)
        aa, k = np.meshgrid(np.linspace(0, TAU, 49), np.linspace(0, 1, 7)); rr = R + (0.78 - R) * k; sq = 0.95 + 0.05 * k
        P = np.stack([np.cos(aa) * rr, cy + np.sin(aa) * rr * sq, -1.6 - 0.7 * k], -1); g = grid(P, np.stack([aa * R, k], -1))
        if ((g.P - (0, cy, 0)) * g.N)[:, :2].sum() > 0: g = g.flip()
        S.add(photo('p_panel', k=0.7), g, lm=1.0)
        with S.at(0, cy, 2.0, PI): S.face(ARMOR, [(math.cos(a) * 1.2, math.sin(a) * 1.2) for a in np.linspace(0, TAU, 32, endpoint=False)])
        # the port
        S.torus(ALU, 0, cy, -2.27, 0.8, 0.06, 48, 8, axis='z')
        S.torus(lamp('out', 1.2), 0, cy, -2.15, 0.9, 0.01, 48, 4, axis='z')
        for z in (-1.6, -0.3, 0.9): S.tube(worn('#55585a'), [pt(a, z, R - 0.04) for a in np.linspace(0, TAU, 48, endpoint=False)], 0.05, n=8, loop=True)
        for i in range(8):
            a = (i + 0.5) / 8 * TAU; S.tube(GRAPH, [pt(a, -1.6, R - 0.02), (math.cos(a) * 0.84, cy + math.sin(a) * 0.84, -2.22)], 0.03, n=6)
        S.floor(photo('p_deck', r=0.5, m=0.2), -1.0, -1.6, 1.0, 1.8, 0.1, lm=1)
        # consoles either side
        for s in (-1, 1):
            with S.at(s * 1.1, 0, -0.8, -s * PI / 2):
                S.box(worn('#5a5c5e'), -0.6, 0.1, -0.3, 0.6, 0.85, 0.2, bev=0.03); S.skin(photo('p_lock', k=0.7), 0, 0.5, 0.203, 1.1, 0.6, (0, 0.25, 1, 0.75))
                with S.at(0, 0.9, 0.05, rx=0.35): S.cc(GRAPH, 0, 0, 0, 1.2, 0.06, 0.4, bev=0.015); S.tskin(photo('p_ctrl', k=1.6), 0, 0.033, 0, 1.1, 0.34, (0, 0.1 if s > 0 else 0.5, 1, 0.45 if s > 0 else 0.85))
                S.rod(GRAPH, (-s * 0.2, 0.9, -0.15), (-s * 0.2, 1.35, -0.15), 0.03)
                with S.at(-s * 0.2, 1.35, -0.12, ry=s * 0.45): screen(S, 's_wave' if s < 0 else 's_sys', 0, 0, 0, 0.66, 0.44, 1.3, light=1.5)
            strip(S, pt(0.6 if s > 0 else PI - 0.6, -1.2, R - 0.1), pt(0.6 if s > 0 else PI - 0.6, 0.7, R - 0.1), 'warm', 2.5, 0.04, 2, d=(-s, -0.6, 0), rng=5)
            loom(S, [pt(1.1 if s > 0 else PI - 1.1, z, R - 0.08 - 0.04 * (i % 2)) for i, z in enumerate((-1.6, -0.9, -0.3, 0.3, 0.9))], 4, 0.012, 0.03, seed=s + 3, ties=0.6)
            # stores strapped behind the seat
            with S.at(m=align(pt(-0.1 if s > 0 else PI + 0.1, 0.3, R - 0.12), (0, cy, 0.3))):
                for j in range(2): S.soft(fabric(('#c8c0b0', '#a89880')[j], 1.1, 0.1, s_=0.5), -0.25 + j * 0.5, 0, 0, 0.45, 0.5, 0.25, 0.4, 10, 6); S.box(WEB2, -0.27 + j * 0.5, -0.26, 0.12, -0.23 + j * 0.5, 0.26, 0.13, bev=0)
        S.props += 6
        with S.at(0, 2.5, -0.9, rx=PI / 2 - 0.3): S.cc(GRAPH, 0, 0, 0, 0.9, 0.5, 0.08, bev=0.02); S.skin(photo('p_ctrl', k=1.5), 0, 0, 0.043, 0.84, 0.44, (0, 0.4, 1, 0.95))
        with S.at(0.72, 1.72, -1.95, ry=-0.9, rx=0.5): S.panel(pic('photo1', 0.7), 0, 0, 0, 0.16, 0.12)
        with S.at(-0.72, 1.72, -1.95, ry=0.9, rx=0.5): S.panel(pic('note2', 0.7), 0, 0, 0, 0.14, 0.14)
        S.put('mug', 0.7, 0.1, -1.3); S.put('bulb4', 0.8, 0.1, -1.2)
        S.area((0, cy, -2.6), (0.8, 0, 0), (0, 0.8, 0), 3.0, 'out', d=(0, 0, 1), rng=7)
        S.point((-0.7, 1.2, -0.6), 0.6, 'holo', rng=3, rad=0.2, shadow=False, key=False)
        S.point((0.3, 2.1, 0.6), 1.5, 'warm', rng=5, rad=0.4, shadow=False, key=False)
    S.probe((0, 1.2, 0.3), [-1.5, -0.2, -2.3, 1.5, 2.6, 2.0])
    S.look = dict(vig=0.5, bloom=0.08, vol=0.4)
    return S


BUILD = dict(tent=tent, lair=lair, pens=pens, shuttle=shuttle, pod=pod)
