"""Halls, chapels and temples: altars, candelabra, pews, banners, thrones."""
import math, random
import numpy as np
from ..props import prop, scan, variant as V
from .. import geo, mat as M, kitbash as K, model, elements as E
from ..geo import PI, TAU, T, Rx, Ry, Rz, xf, Sc
from .domestic import _books, _stack, open_book, rug

OLD = 'medieval classical period'


def S(id, src, role, tris=5000, res=1024, era=OLD, theme='throne', **k):
    scan(id, 'polyhaven:' + src, theme=theme, role=role, era=era, tris=tris, res=res, **k)


S('candelabra_brass', 'brass_candleholders', 'lamp', 6000, 1024, tags='candle candelabra', themes='temple library', mount='surface', only='03', flames=('flame', 2.5), name='Brass candelabrum')
S('candlestick_triple', 'brass_candleholders', 'lamp', 4000, 512, tags='candle', themes='temple library domestic', mount='surface', only='02', flames=('flame', 1.5), name='Three-branch candlestick')
S('candlestick_brass', 'brass_candleholders', 'lamp', 1500, 512, tags='candle', themes='temple library domestic tavern', mount='surface', only='01', flames=('flame', 0.8), hold='generic', name='Brass candlestick')
S('goblet_brass', 'brass_goblets', 'vessel', 1500, 512, tags='chalice cup', themes='temple tavern', mount='surface', only='01', hold='cup', name='Brass goblet')
S('statue_knight', 'gothic_statue', 'statue', 12000, 1024, tags='knight stone', themes='temple dungeon', name='Gothic knight statue')
S('cabinet_gothic', 'GothicCabinet_01', 'cabinet', 8000, 1024, tags='wood carved', themes='temple library', name='Carved gothic cabinet')
S('chest_iron', 'treasure_chest', 'storage', 5000, 1024, tags='chest', themes='temple dungeon tavern', name='Iron-bound chest')
S('throne_gothic', 'WoodenChair_01', 'seat', 8000, 1024, tags='throne chair wood', themes='temple', height=1.9, name='High-backed gothic chair')
S('lantern_hanging', 'lantern_chandelier_01', 'lamp_ceiling', 5000, 1024, mount='ceiling', themes='temple library tavern', emit=('lamp', '#ffb060', 10), lights=[dict(pos=[0, -0.6, 0], color=2000, intensity=20, radius=0.1, flicker='candle')], name='Hanging lantern')

STONE = lambda **k: M.stone('#a39a88', 0.75, **k)
DARK = lambda **k: M.wood('#4a3020', 0.55, tex='oldwood', **k)


def blind_arcade(g, m, x0, x1, y0, h, n, z=0.0, d=0.03):
    w = (x1 - x0) / n
    for i in range(n):
        cx = x0 + (i + 0.5) * w; P = E.outline('pointed', w * 0.72, h, cx, y0, 6)
        E.surround(g, m, E.open_path(P, y0), w * 0.12, d, z, 'chamfer')
        g.add(m.shade(0.7), geo.cap(P, z + 0.002))


@prop('altar_stone', theme='temple', themes='throne', role='table', era='medieval classical ancient', tags='altar stone', res=2048, name='Stone altar')
def altar(g):
    m = STONE(); w, d, h = 2.2, 0.9, 1.0
    g.cb(m, 0, 0, 0, w + 0.1, 0.12, d + 0.1, bev=0.02); g.cb(m, 0, 0.12, 0, w - 0.1, h - 0.26, d - 0.12, bev=0.015)
    K.moulding(g, m, w - 0.1, d - 0.12, h - 0.2, [(0, 0), (0.03, 0.02), (0.06, 0.06), (0.08, 0.07)])
    g.cb(M.marble('#cfc8b8', 0.3), 0, h - 0.13, 0, w + 0.08, 0.13, d + 0.06, bev=0.02)
    for s in (0, PI):
        with g.at(0, 0, 0, s): blind_arcade(g, m, -0.95, 0.95, 0.2, 0.52, 5, d / 2 - 0.06)
    for s in (-1, 1):
        with g.at(s * (w / 2 - 0.05), 0, 0, s * PI / 2): blind_arcade(g, m, -0.32, 0.32, 0.2, 0.52, 2, 0)
    # cloth frontal
    cl = M.cloth('#6e1c1c', tex='velvet', two=True)
    u, v = np.meshgrid(np.linspace(-0.4, 0.4, 17), np.linspace(0, 1, 24))
    L = d + 0.06 + 1.1; t = v * L; z0 = d / 2 + 0.035
    along = t - 0.55
    z = np.clip(along - d / 2, -z0, z0); drop = np.maximum(np.maximum(-along, along - d - 0.06), 0)
    fold = 0.012 * np.sin(u * 30) * np.clip(drop * 4, 0, 1)
    P = np.stack([u, h + 0.006 - drop, np.where(along < 0, -z0 - fold, np.where(along > d + 0.06, z0 + fold, along - z0))], -1)
    g.add(cl, geo.grid(P, flip=True))
    g.box(M.gold(), -0.4, h - 0.5, z0 + 0.012, 0.4, h - 0.46, z0 + 0.018, bev=0)
    g.top(-w / 2 + 0.05, -d / 2 + 0.08, w / 2 - 0.05, d / 2 - 0.08, h + 0.008)


@prop('candelabra_floor', theme='temple', themes='throne library dungeon', role='lamp_floor', era=OLD, tags='candelabra candle iron', name='Standing iron candelabrum')
def candelabra(g):
    m = M.iron(rust=0.15)
    for x, z, a in K.ring(3, 0.28):
        g.tube(m, geo.spline([(0, 0.45, 0), (x * 0.3, 0.3, z * 0.3), (x * 0.7, 0.12, z * 0.7), (x, 0.02, z)], 5), 0.016, 8); g.ball(m, x, 0.02, z, 0.025, 8)
    K.solid(g, m, 0, 0.35, 0, [(0.03, 0), (0.02, 0.1), (0.018, 0.4), (0.045, 0.45), (0.018, 0.5), (0.016, 0.9), (0.04, 0.95), (0.02, 1.0), (0.02, 1.15)], 12, 2)
    g.torus(m, 0, 1.38, 0, 0.26, 0.012, 32, 6)
    R = random.Random(2)
    for i, (x, z, a) in enumerate(K.ring(6, 0.26)):
        g.tube(m, geo.spline([(0, 1.2, 0), (x * 0.5, 1.25, z * 0.5), (x, 1.38, z)], 5), 0.009, 6)
        g.lathe(m, x, 1.38, z, [(0, 0), (0.04, 0.01), (0.045, 0.025), (0.02, 0.02)], 12)
        K.candle(g, x, 1.4, z, R.uniform(0.14, 0.24), 0.016, R=R)
    g.lathe(m, 0, 1.5, 0, [(0, 0), (0.05, 0.01), (0.055, 0.03), (0.02, 0.02)], 12); K.candle(g, 0, 1.52, 0, 0.26, 0.022, R=R)
    g.light('point', (0, 1.85, 0), 1900, 7, radius=0.2, flicker='candle', range=12)


@prop('brazier_iron', theme='temple', themes='throne dungeon military', role='lamp_floor', era='ancient medieval classical', tags='brazier fire', name='Iron brazier')
def brazier(g):
    m = M.iron(rust=0.35)
    for x, z, a in K.ring(3, 0.35):
        g.tube(m, geo.spline([(x * 1.05, 0, z * 1.05), (x * 0.8, 0.15, z * 0.8), (x * 0.45, 0.5, z * 0.45), (x * 0.8, 0.85, z * 0.8), (x * 1.05, 1.05, z * 1.05)], 5), 0.022, 8)
    g.torus(m, 0, 0.45, 0, 0.17, 0.015, 24, 6)
    K.vessel(g, m, 0, 0.72, 0, [(0.08, 0), (0.25, 0.06), (0.36, 0.2), (0.4, 0.3)], 32, 0.015)
    g.torus(m, 0, 1.02, 0, 0.4, 0.02, 32, 6)
    coal = geo.displace(geo.sphere(0.36, 20, 8, sy=0.3, t0=0), 0.04, 12, 3); g.add(M.stone('#1a1512', 0.9, tex='rock', glow='#ff4a10', glow_e=0.6), coal, T(0, 0.95, 0))
    R = random.Random(1)
    for i in range(14):
        a, r = R.uniform(0, TAU), R.uniform(0, 0.28); g.add(M.glow('#ff5a18', 5), geo.sphere(R.uniform(0.02, 0.045), 6, sy=0.6), T(math.cos(a) * r, 1.06 - r * 0.3, math.sin(a) * r))
    g.fx('brazier', (0, 1.05, 0), scale=0.8)
    g.light('point', (0, 1.5, 0), 1800, 30, radius=0.25, flicker='fire', range=18)


@prop('pew_oak', theme='temple', themes='throne library', role='bench', era='medieval period', tags='pew wood', name='Oak pew')
def pew(g):
    m = DARK(); L = 2.2
    end = [(-0.28, 0), (0.25, 0), (0.25, 0.6), (0.2, 0.68), (0.05, 0.66), (-0.1, 0.72), (-0.16, 0.95), (-0.2, 1.05), (-0.26, 1.05), (-0.28, 0.95)]
    for s in (-1, 1):
        K.prism(g, m, end, 0.06, 0.01, s * L / 2)
        g.ball(m, s * L / 2, 1.09, -0.23, 0.045, 10, sy=1.2)
        with g.at(s * (L / 2 + 0.03), 0, 0, s * PI / 2): blind_arcade(g, m, -0.15, 0.15, 0.1, 0.42, 1, 0, 0.012)
    g.box(m, -L / 2, 0.42, -0.22, L / 2, 0.46, 0.2, bev=0.01)
    with g.at(0, 0.46, -0.2, pitch=-0.12):
        g.box(m, -L / 2, 0, -0.03, L / 2, 0.45, 0.0, bev=0.005); g.box(m, -L / 2, 0.45, -0.045, L / 2, 0.5, 0.015, bev=0.012)
        for i in range(5): K.raised_panel(g, m, -L / 2 + 0.05 + i * 0.42, 0.06, -L / 2 + 0.47 + i * 0.42, 0.4, 0, 0.04, 0.012, 0.008)
    g.box(m, -L / 2, 0.1, -0.2, L / 2, 0.16, -0.16, bev=0.005)
    for i, x in enumerate((-0.7, 0, 0.7)): g.socket('seat' if i == 0 else f'seat{i + 1}', x, 0.46, 0.02)


@prop('lectern_oak', theme='temple', themes='library throne', role='table', era=OLD, tags='lectern wood', tops=[], name='Lectern with open book')
def lectern(g):
    m = DARK()
    for a in (0, PI / 2):
        with g.at(yaw=a + PI / 4): g.cb(m, 0, 0, 0, 0.7, 0.08, 0.1, bev=0.015)
    K.leg(g, m, 0, 0, 1.0, 0.06, 'turned', y=0.08, n=16)
    with g.at(0, 1.1, 0, pitch=0.4):
        g.cc(m, 0, 0, 0, 0.6, 0.03, 0.42, bev=0.008); g.cc(m, 0, 0.03, 0.2, 0.6, 0.04, 0.025, bev=0.006)
        with g.at(0, 0.015, 0): open_book(g, True)


def _hanging(g, art, w, h, rod=True, tail=False):
    """Cloth hung from a rod on the wall; origin at the centre of the back."""
    nx, ny = 16, 32; u, v = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1))
    x = (u - 0.5) * w; y = (v - 0.5) * h
    if tail: y = y + (1 - v) ** 6 * (1 - np.abs(u - 0.5) * 2) * w * 0.35
    z = 0.08 + (0.025 * np.sin(u * TAU * 2.5 + v * 2) + 0.01 * np.sin(u * 17)) * (1.15 - v) * w
    m = M.image('art:' + art, 0.92, two=True, dirt=0.1, **{'as': 'cloth'})
    g.add(m, geo.grid(np.stack([x, y, z], -1), np.stack([u, v], -1)))
    if rod:
        b = M.iron(rust=0.1); g.rod(b, (-w / 2 - 0.12, h / 2 + 0.02, 0.08), (w / 2 + 0.12, h / 2 + 0.02, 0.08), 0.018, 10)
        for s in (-1, 1):
            g.ball(M.brass(), s * (w / 2 + 0.14), h / 2 + 0.02, 0.08, 0.035, 10); g.rod(b, (s * w * 0.4, h / 2 + 0.02, 0), (s * w * 0.4, h / 2 + 0.02, 0.08), 0.012)
        for i in range(7): g.torus(b, -w / 2 + 0.05 + i * (w - 0.1) / 6, h / 2 + 0.02, 0.08, 0.028, 0.006, 10, 5, axis='x')


V('banner_sun', _hanging, 'banner', 1.1, 2.6, True, True, theme='throne', themes='temple military', role='art', era='medieval classical', tags='banner', mount='wall', hangY=3.6, name='Heraldic banner')
V('tapestry_stag', _hanging, 'tapestry', 2.1, 2.8, theme='throne', themes='temple library', role='art', era='medieval period', tags='tapestry', mount='wall', res=2048, hangY=2.6, name='Woven tapestry')
V('rug_runner', rug, 'runner', 1.3, 5.0, False, theme='throne', themes='temple', role='rug', era=OLD, tags='runner', solid=False, dust=0, name='Carpet runner')
V('book_tome', open_book, True, theme='temple', themes='library throne', role='book', era='medieval period', mount='surface', res=512, name='Open illuminated tome')
V('books_old_row', _books, 0.36, 21, True, 0.3, theme='library', themes='temple throne', role='book', era='medieval period', tags='books', mount='surface', res=512, weight=2, name='Row of old books')
V('books_old_stack', _stack, 4, 22, True, theme='library', themes='temple throne', role='book', era='medieval period', tags='books', mount='surface', res=512, name='Stack of old books')


def _candles(g, n, spread, seed, light):
    R = random.Random(seed); pts = []
    wax = M.wax('#d6c8a8')
    g.add(wax, geo.displace(geo.cyl(spread * 0.9, 0.012, 20, r2=spread * 0.8), 0.01, 8, seed))
    tries = 0
    while len(pts) < n and tries < 500:
        tries += 1; a, d = R.uniform(0, TAU), spread * math.sqrt(R.random()); r = R.uniform(0.022, 0.045); x, z = math.cos(a) * d, math.sin(a) * d
        if any(math.hypot(x - p, z - q) < r + o + 0.008 for p, q, o in pts): continue
        pts.append((x, z, r)); K.candle(g, x, 0, z, R.uniform(0.06, 0.3) * (1.2 - d / spread * 0.6), r, lit=R.random() < 0.85, fx=len(pts) < 4, R=R, wax=wax)
    g.light('point', (0, 0.4, 0), 1900, light, radius=spread * 0.6, flicker='candle', range=8)


V('candles_cluster', _candles, 9, 0.2, 3, 3.0, theme='temple', themes='throne dungeon library', role='lamp', era='any', tags='candles candle', name='Cluster of candles')
V('candles_few', _candles, 3, 0.07, 5, 1.2, theme='temple', themes='throne dungeon library tavern domestic', role='lamp', era='any', tags='candle candles', mount='surface', res=512, name='Three candles')


@prop('sconce_torch', theme='throne', themes='temple dungeon tavern', role='lamp_wall', era='medieval ancient', tags='torch sconce', mount='wall', res=512, hangY=2.3, name='Wall torch')
def sconce(g):
    m = M.iron()
    g.add(m, geo.extrude([(0, -0.18), (0.06, -0.08), (0.06, 0.08), (0, 0.18), (-0.06, 0.08), (-0.06, -0.08)], 0.015, bev=0.005))
    g.tube(m, geo.spline([(0, -0.1, 0.01), (0, -0.08, 0.12), (0, 0.0, 0.2), (0, 0.05, 0.24)], 5), 0.012, 8)
    with g.at(0, 0.05, 0.25, pitch=0.25):
        g.torus(m, 0, 0, 0, 0.035, 0.01, 12, 6)
        g.cyl(DARK(), 0, -0.3, 0, 0.018, 0.5, 10, r2=0.028)
        g.add(M.cloth('#2a2018', tex='hessian'), geo.displace(geo.cyl(0.04, 0.12, 12, r2=0.045, y0=0.14), 0.006, 30))
        g.lathe(M.glow('#ff8a30', 10, mode='flame', cast=False), 0, 0.25, 0, [(0.03, 0), (0.05, 0.06), (0.03, 0.16), (0, 0.26)], 10, angle=80)
        g.fx('torch', (0, 0.26, 0), scale=0.8); g.light('point', (0, 0.5, 0.1), 1800, 14, radius=0.1, flicker='fire', range=14)


@prop('plinth_stone', theme='temple', themes='throne library', role='table', era='any', tags='plinth pedestal', name='Stone plinth')
def plinth(g):
    m = STONE(); g.cb(m, 0, 0, 0, 0.7, 0.15, 0.7, bev=0.02); g.cb(m, 0, 0.15, 0, 0.6, 0.06, 0.6, bev=0.02); g.cb(m, 0, 0.21, 0, 0.5, 0.7, 0.5, bev=0.01)
    g.cb(m, 0, 0.91, 0, 0.58, 0.06, 0.58, bev=0.02); g.cb(m, 0, 0.97, 0, 0.66, 0.1, 0.66, bev=0.02)
    for i in range(4):
        with g.at(yaw=i * PI / 2): E.surround(g, m, geo.rrect(0.32, 0.5, 0, cy=0.56), 0.03, 0.015, 0.25, 'chamfer', True)
