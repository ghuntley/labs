"""Zürich's old town on a foggy night: lanes, a fountain square, Café Nimbus, the Limmat and its bridge."""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kit'))
from land import *

s = Set('zurich'); R = s.R
s.outdoor(density=7, cell=0.35, volcell=1.3, vol=(-29, 0, -31, 35, 5, 31)); s.trimax = 130000; s.hero = 5; s.budget = 3.5e6
s.flooris('stone'); s.weather('fog', 0.5); s.wet = 0.6

s.layout(walk=[[-3, 0, 3, 30], [-12, -14, 12, 0], [12, -9, 34, -4], [28, -30, 34, -9], [-20, -10, -12, -6], [-28, -13, -20, -3], [-18, 14, -3, 18], [-18, -6, -14.5, 14]],
         block=[[-1.6, -8.6, 1.6, -5.4, 1.3], [-25, -8.8, -23.8, -7.6, 0.8], [6, -13.5, 9, -11.5, 2.2], [-9, -3, -6.5, -1, 2.2], [22, -9, 23.5, -7.8, 1.6], [28, -20, 29.8, -18, 2.2], [-28, -13, -26.8, -3, 1.1]],
         patrols=[[[-4, -1.5], [5, -2.5]], [[-10, -11.5], [4, -11.5]], [[10, -2], [10, -10]], [[14, -7], [21, -7]], [[30, -11], [33, -16]], [[-16, -2], [-16, 11]]])

COB = Mat('setts2', '#a8a8a8'); SET2 = Mat('setts', '#a0a0a0'); STONEZ = Mat('sandblocks', '#98948a', sc=0.6); OLD = Mat('blocks', '#908c84', sc=0.7)
STYLES['swiss'].update(walls=[Mat('render', '#b8a888'), Mat('render', '#98a098'), Mat('render', '#b09080'), Mat('ochre', '#c0b0a0'), Mat('render', '#a8a8a0')], ground=STONEZ, trim=Mat('render', '#7a766c'))
WARM = 2400
H = dict(style='swiss', on=0.22, light=1.5, e=1.6, floors=(4, 5), wmin=5, wmax=7.5, D=8, rows=2)


def shop(name, c, room='shop', sub=None, f='fraktur', **k): return dict(shop=dict(name=name, c=c, room=room, sub=sub, f=f, e=1.2, light=4, **k))


def oriel(x, z, ry, w=2.2, y=4.0, fl=2, mat=None):
    """A projecting bay window."""
    mat = mat or Mat('render', '#b0a088')
    with s.at(x, y, z, ry):
        P = [(-w / 2, 0), (-w / 2 + 0.4, 0.8), (w / 2 - 0.4, 0.8), (w / 2, 0)]; h = fl * 3.0
        s.slab(STONEZ, P, 0.3, -0.3, bev=0.03); s.slab(STONEZ, [(a * 0.6, b * 0.5) for a, b in P], 0.4, -0.7, bev=0.05); s.slab(STONEZ, [(a * 0.3, b * 0.2) for a, b in P], 0.4, -1.1)
        for f in range(fl):
            y0 = f * 3.0; s.slab(mat, P, 0.9, y0); s.slab(mat, P, 0.5, y0 + 2.5)
            on = R.random() < 0.6
            for (a, b), (c, d) in zip(P[:-1], P[1:]):
                L = math.hypot(c - a, d - b); ang = math.atan2(-(d - b), c - a)
                with s.at((a + c) / 2, y0, (b + d) / 2, ang):
                    gm, uv = glint(s, on, '#ffc890', 1.3); s.panel(gm, 0, 1.7, -0.05, L, 1.6, 0, uv)
                    for o in np.linspace(-L / 2, L / 2, 3 if L > 1 else 2): bx(s, CREAM, o - 0.04, 0.9, -0.06, o + 0.04, 2.5, 0.02)
                    bx(s, CREAM, -L / 2, 1.9, -0.06, L / 2, 1.96, 0.01)
                    bx(s, paint('#6a5a40', 0.5), -L / 2 + 0.1, 0.2, 0, L / 2 - 0.1, 0.7, 0.02)
            s.slab(STONEZ, [(a * 1.05, b * 1.08) for a, b in P], 0.12, y0 + 2.94)
        s.add(Mat('patina', '#708880'), lathe([(w * 0.62, 0), (w * 0.3, 0.8), (0.05, 1.8), (0, 2.2)], 4, -PI / 2, PI / 2, angle=20), T(0, h, 0) @ Sc(1, 1, 0.75))


# ------------------------------------------------------------------ ground
s.floor(COB, -3.5, 0, 3.5, 60); s.floor(SET2, -12.5, -14.5, 13, 0.5); s.floor(COB, -20, -10.5, -12.5, -5.5)
s.floor(Mat('flag', '#a0a0a0'), -18.5, -5.5, -14, 18.5); s.floor(Mat('flag', '#a0a0a0'), -14, 13.5, -3.5, 18.5)
s.floor(Mat('flags', '#a0a0a0'), 27, -60, 34.5, 60); s.floor(Mat('flags', '#a0a0a0'), 12.5, -60, 13.5, 60)
for i in range(14): s.fdecal(R.choice(['manhole', 'dirt', 'stain', 'damp']), R.uniform(-10, 10), R.uniform(-13, 0), R.uniform(0.8, 2.5), ry=i, a=0.5)

# ------------------------------------------------------------------ the lane
s.frontage((3.4, 0.4), (3.4, 34), [(12.5, 6, shop('Zum Rebstock', '#3a1c14', 'pub', 'WEINSTUBE')), (24, 5.5, shop('Bäckerei Hug', '#4a3a24', 'bakery', on=False))], **H)
s.frontage((-3.4, 34), (-3.4, 18.4), [(26, 6, shop('Tabak Meier', '#1e2c24', 'shop', 'CIGARREN', 'old'))], **H)
s.frontage((-3.4, 13.6), (-3.4, 0.4), [(7, 6.5, shop('Antiquariat', '#1c2434', 'books', 'BÜCHER · KARTEN', 'old'))], **H)
with s.at(3.4, 0, 12.5, W_):
    s.hangsign(-3.2, 4.4, 'Rebstock', '#e0c070', '#3a1c14', 1.0, 0.7, 'fraktur'); s.walllamp(3.3, 3.6, WARM, 5, 0.8, 12, live=True)
    with s.at(2.2, 0, 0.5, -0.4): s.put('chalkboard', 0, 0, 0)
s.setmark('w1', 2.3, 0, 14.6, W_ - 0.4)
with s.at(-3.4, 0, 7, E_): s.hangsign(3.4, 4.3, 'Bücher', '#e0d0a0', '#1c2434', 0.9, 0.6, 'old')
with s.at(-3.4, 0, 26, E_): s.hangsign(-3.2, 4.3, 'Tabak', '#e0c070', '#1e2c24', 0.8, 0.6, 'fraktur')
oriel(3.4, 19.5, W_); oriel(-3.4, 21, E_, 2.0, 4.2, 2, Mat('render', '#98a098')); oriel(3.4, 5, W_, 2.0, 7.0, 1)
for (x, z, ry) in ((-3.4, 22.5, E_), (3.4, 28, W_), (3.4, 3, W_), (-3.4, 11, E_)):
    with s.at(x, 0, z, ry): s.walllamp(0, 3.8, WARM, 4, 0.8, 12, **({'live': True} if z in (22.5, 3) else {}))
with s.mode(lmk=0.25):
    s.frontage((3.4, 34), (3.4, 60), near=False, **dict(H, light=0, wmin=8, wmax=10)); s.frontage((-3.4, 60), (-3.4, 34), near=False, **dict(H, light=0, wmin=8, wmax=10))
    s.house(0, 60, N_, 10, 5, 'swiss', near=False, on=0.4)
s.put('handcart', 1.5, 0, 32.5, 1.3); s.put('keg', -2.8, 0, 31.5); s.put('wcrate', -2.6, 0, 33)
s.put('keg', 3.0, 0, 9.0); s.put('churn', -3.0, 0, 20.5); s.put('planter', 3.1, 0, 20, W_)
for z in (8, 21): s.cable(rubber(), (-3.4, 7, z), (3.4, 7.2, z + 1), 0.5, 0.01); lantern(s, 0, 6.2, z + 0.5, WARM, 2.5, 10)

# ------------------------------------------------------------------ the arcade
def arcade(x0, z0, x1, z1, along):
    s.ceil(Mat('render', '#8a8478'), x0, z0, x1, z1, 3.6)
    L = (z1 - z0) if along == 'z' else (x1 - x0); n = int(L / 3.4)
    for i in range(n + 1):
        t = i / n
        if along == 'z':
            z = z0 + 0.3 + t * (L - 0.6)
            with s.at((x0 + x1) / 2, 0, z): s.archway(STONEZ, 0, x1 - x0 - 0.8, 1.9, 0.5, 0.4, top=3.7)
        else:
            x = x0 + 0.3 + t * (L - 0.6)
            with s.at(x, 0, (z0 + z1) / 2, PI / 2): s.archway(STONEZ, 0, z1 - z0 - 0.8, 1.7, 0.5, 0.4, top=3.7)
    bx(s, Mat('render', '#a89c88'), x0, 3.6, z0, x1, 13, z1, 'y')


arcade(-18.4, -5.6, -14.1, 18.4, 'z'); arcade(-14.1, 13.6, -3.4, 18.4, 'x')
s.indoors(-18.4, 0, -5.6, -14.1, 3.6, 18.4); s.indoors(-14.1, 0, 13.6, -3.4, 3.6, 18.4)
# upper storeys over the arcade mouths
with s.at(-3.4, 3.7, 16, E_):
    for f in range(3):
        for o in (-1.2, 1.2): s.sash(o, 0.8 + f * 3, 1.0, 1.6, -0.05, on=R.random() < 0.4, sill=False, head=None)
s.wallq(STONEZ, -18.4, 18.4, -18.4, -5.6, 0, 3.6); s.wallq(STONEZ, -14.1, -5.6, -14.1, 13.6, 0, 3.6)
s.wallq(STONEZ, -3.4, 18.4, -18.4, 18.4, 0, 3.6); s.wallq(STONEZ, -14.1, 13.6, -3.4, 13.6, 0, 3.6)
for i, z in enumerate((-2, 4.8, 11.5)):
    with s.at(-18.4, 0, z, E_):
        if i == 1: s.pdoor(0, 1.1, 2.2, '#3a2a1c', STONEZ)
        else: s.window(0, 1.6, 1.6, 1.5, '#ffc890', 1.0, 'shop' if i else 'books', 1, wood('#3a2a1c'), 2, 2, light=2)
    lantern(s, -16.25, 2.9, z + 1.5, WARM, 1.6, 8, **({'live': True} if i == 1 else {}))
with s.at(-9, 0, 18.4, N_): s.window(-2, 1.6, 1.8, 1.5, '#ffc890', 1.0, 'empty', 0, wood('#3a2a1c'), 2, 2); s.poster(pics.notice([('Stadttheater', 0.8, 'fraktur'), ('WILHELM TELL', 1.3), ('Schauspiel von Schiller', 0.6, 'book'), 'Samstag 20 Uhr'], accent='#8a2018'), 2, 1.6, 1.0)
lantern(s, -8.7, 2.9, 16, WARM, 2.5, 8)
s.stack(['wcrate'], -17.8, 17.6, 2, 0.2); s.block(-18, 17, -17.2, 18, 1.4); s.put('keg', -14.6, 0, 8); s.block(-15, 7.6, -14.5, 8.4, 0.9)

# ------------------------------------------------------------------ the square
s.frontage((-12.4, -14.4), (12.6, -14.4), [(-5, 7, shop('Apotheke', '#1e3028', 'shop', 'ZUR WAAGE', 'roman')), (3, 8, dict(shop=dict(name='Zunfthaus zur Saffran', c='#3a2a1c', room='pub', f='fraktur', e=1.4, light=6), floors=5, wall=Mat('render', '#c0b090')))], **H)
oriel(3, -14.4, S_, 2.6, 4.2, 2, Mat('render', '#c0b090')); oriel(-10, -14.4, S_, 2.0, 4.2, 2)
with s.at(3, 0, -14.4): s.hangsign(4.2, 4.6, 'Saffran', '#e0c070', '#3a2a1c', 1.0, 0.7, 'fraktur')
with s.at(-5, 0, -14.4): s.hangsign(-3.7, 4.4, 'Apotheke', '#e0e0c0', '#1e3028', 1.0, 0.6, 'roman')
s.frontage((-12.4, 0.4), (-12.4, -5.6), **H); s.frontage((-12.4, -10.4), (-12.4, -14.4), **dict(H, wmin=4, wmax=4))
s.frontage((-3.4, 0.4), (-12.4, 0.4), [(-8, 6, shop('Confiserie', '#4a2a30', 'cafe', None, 'serif', awn='#7a3040'))], **H)
s.frontage((12.6, 0.4), (3.4, 0.4), [(8, 6, shop('Uhren Keller', '#1a1a24', 'shop', 'HORLOGERIE', 'roman'))], **H)
# bridgehead houses
for (z0, z1) in ((-14.4, -9.6), (-3.4, 0.4)):
    bx(s, OLD, 12.5, 0, z0, 13.4, 1.1, z1, 'y'); bx(s, STONEZ, 12.4, 1.1, z0, 13.5, 1.22, z1, '')
with s.at(-12.4, 0, -8, E_):
    s.archway(STONEZ, 0, 4.0, 2.2, 0.8, 0.5, top=13); s.sign('Café Nimbus', 0, 5.0, 0.7, z=0.4, fg='#f0d8a0', bg='#1a2a3a', e=1.5, f='deco', i=2)
    s.sash(-1.2, 7, 1.0, 1.6, -0.05, on=True, sill=False, head=None); s.sash(1.2, 7, 1.0, 1.6, -0.05, sill=False, head=None); s.sash(0, 10, 1.0, 1.6, -0.05, sill=False, head=None)

# fountain
with s.at(0, 0, -7):
    oct_ = circle(1.7, 8, a0=PI / 8)
    s.slab(OLD, oct_, 0.75, 0, holes=[circle(1.45, 8, a0=PI / 8)], bev=0.03); s.slab(STONEZ, circle(1.8, 8, a0=PI / 8), 0.12, 0.72, holes=[circle(1.4, 8, a0=PI / 8)], bev=0.02)
    s.slab(STONEZ, circle(2.1, 8, a0=PI / 8), 0.08, 0)
    s.add(water('#1a2a30'), disc(1.5, 8), T(0, 0.62, 0), lit='vl')
    s.lathe(STONEZ, 0, 0, 0, [(0.4, 0), (0.4, 1.0), (0.3, 1.1), (0.22, 1.3), (0.2, 2.6), (0.26, 2.7), (0.2, 2.8), (0.32, 3.0), (0.32, 3.15), (0, 3.15)], 12)
    for i in range(4):
        a = i * PI / 2 + PI / 4; d = A((math.sin(a), 0, math.cos(a)))
        s.tube(brass('#8a7040'), [d * 0.2 + (0, 1.5, 0), d * 0.6 + (0, 1.55, 0), d * 0.8 + (0, 1.4, 0)], 0.03, 6)
        s.tube(glass('#a0c0d0', 0.3), [d * (0.8 + t * 0.3) + (0, 1.4 - t * t * 0.8, 0) for t in np.linspace(0, 1, 6)], 0.015, 4)
    # a weathered standard-bearer, much simplified by fog and age
    s.put('statue', 0, 3.15, 0, 0.6, 0.75, far=1, tint='#a0a098')
s.setmark('w2', 2.8, 0, -6.2, -1.0)
for (x, z) in ((-5, -3.5), (5.5, -4), (-6, -10.5), (10.8, -12.8)): s.gaslamp(x, z, 3.8, WARM, 6, 14, live=True)


def kiosk(x, z, ry, w, d, name, c):
    with s.at(x, 0, z, ry):
        m = paint(c, 0.5); s.cb(m, 0, 0, 0, w, 2.5, d, 0.02); s.cb(Mat('lead', '#707070'), 0, 2.5, 0, w + 0.5, 0.15, d + 0.5, 0.02)
        s.add(Mat('patina', '#708880'), lathe([(w * 0.75, 0), (0.1, 0.9), (0, 1.3)], 4, PI / 4, PI / 4 + TAU, angle=20), T(0, 2.65, 0) @ Sc(1, 1, d / w))
        with s.at(0, 0, d / 2):
            s.window(0, 1.6, w - 0.6, 1.0, '#ffd8a0', 1.2, 'books', 1, m, 2, 1, light=2); bx(s, wood('#5a4030'), -w / 2 + 0.2, 1.0, 0, w / 2 - 0.2, 1.06, 0.3, '')
            s.sign(name, 0, 2.32, 0.25, fg='#e8d8a8', bg=c, e=0, d=0.01, f='cond', maxw=w - 0.3, border=False)
        for sx in (-1, 1):
            with s.at(sx * w / 2, 0, 0, sx * PI / 2):
                for k in range(3): s.poster(f'news{(k + int(x)) % 4}', (k - 1) * 0.55, 1.5, 0.6)


kiosk(7.5, -12.5, 0, 3, 2, 'ZEITUNGEN', '#24402e'); kiosk(-7.75, -2, PI, 2.5, 2, 'MARRONI', '#5a2a1c')
s.steam(-7.75, 3.6, -2, 0.5)
s.put('parkbench', -4, 0, -13.6); s.put('parkbench', 11.6, 0, -1.8, W_)
s.crowd('zurich', 4, paths=[[[-10, -12.5], [10, -12.5], [11, -6.5], [30, -6.5]], [[1.5, 55], [1.5, 34]]], seed=2)

# ------------------------------------------------------------------ passage to the café and the café itself
s.wallq(STONEZ, -20, -10.4, -12.4, -10.4, 0, 4); s.wallq(STONEZ, -14.1, -5.6, -12.4, -5.6, 0, 4); s.wallq(STONEZ, -20, -5.6, -18.4, -5.6, 0, 4)
s.ceil(Mat('render', '#8a8478'), -20, -10.4, -12.4, -5.6, 4.0); bx(s, Mat('render', '#a89c88'), -19.5, 4.0, -10.4, -12.8, 13, -5.6, 'y')
lantern(s, -16, 3.2, -8, WARM, 3, 9)
with s.at(-16, 0, -10.4): s.poster(pics.notice([('CABARET', 1.2), ('Cornichon', 1.4, 'fat'), 'Heute Abend', ('20.30', 0.8)], '#f0e0c0', '#6a1a18'), -1.5, 1.7, 1.0); s.poster('art5', 1.8, 1.7, 0.8)

CX0, CX1, CZ0, CZ1, CH = -28.4, -19.7, -13.3, -2.7, 3.6
s.indoors(CX0, 0, CZ0, CX1, CH, CZ1); s.flooris('wood', CX0, CZ0, CX1, CZ1)
DW = Mat('dwood', '#b09080')
cell = s.cell; s.cell = 0.2
with s.mode(lmk=2.5):
    W = s.room(CX0, CZ0, CX1, CZ1, CH, Mat('parquet2', '#a08878'), Mat('wp_damask', '#a08878'), Mat('plaster', '#a89c84'), dict(e=[(-8, 0, 2.0, 2.6), (-11.6, 0.7, 2.0, 2.0), (-4.4, 0.7, 2.0, 2.0)]), 0.3,
               skirt='skirt', crown='crown2', wains=(Mat('dpanels'), 1.2), trimc=DW)
with s.at(-19.4, 0, -8, E_): s.wallface(STONEZ, -5.5, 5.5, 0, 4, [(0, 0, 2.0, 2.6), (-3.6, 0.7, 2.0, 2.0), (3.6, 0.7, 2.0, 2.0)])
s.blocker(CX0 - 1, 0, CZ0 - 1, CX0 - 0.05, 5, CZ1 + 1); s.blocker(CX0, 0, CZ0 - 1, CX1, 5, CZ0 - 0.05); s.blocker(CX0, 0, CZ1 + 0.05, CX1, 5, CZ1 + 1); s.blocker(CX0, CH + 0.05, CZ0, CX1, 5, CZ1)
with W['e']:
    s.doorway(0, 2.0, 2.6, frame=DW)
    for o in (-3.6, 3.6): s.inwin(o, 0.7, 2.0, 2.0, 0.3, DW, 2, 2, light=0, pane=lampglow('#c8a878', 0.5), drape_='#5a1a18')
with W['w']:
    s.backbar(-3.5, 3.5, 1.0, 3, 0.42, body=DW, glowc=None)
    s.counter(-3.6, 3.6, 0.6, 1.08, DW, Mat('marble', mode='std'), z=1.75)
    s.put('register', -2.2, 1.08, 1.45, PI, far=1); s.put('teaset', 1.5, 1.08, 1.45, 0, 0.8, far=1); s.put('cake', 0.2, 1.08, 1.45); s.put('wine1', 2.8, 1.08, 1.4); s.put('wineglass', 2.6, 1.08, 1.55)
    
s.layout(block=[b for b in s.L['blocks'] if b[0] > -28] + [[-28, -13, -26.6, -4.3, 1.1]])
with W['n']:
    s.banquette(-2.5, 3.8, Mat('tufted', '#6a1c1c'))
    for o in (-1.5, 0.7, 2.9): s.put('mirror', o, 2.2, 0.02, sc=1.5, far=1)
    for o in (-0.4, 1.8): s.sconce(o, 2.2, 2600, 1.5)
with W['s']:
    s.banquette(-3.8, 2.5, Mat('tufted', '#6a1c1c'))
    s.pic('art5', -2.4, 2.2, 0.9); s.pic('art1', 0.0, 2.2, 0.9); s.pic('art9', 2.0, 2.2, 0.8)
    # newspapers on rods
    bx(s, brass(), 2.9, 1.9, 0, 4.2, 1.94, 0.1)
    for k in range(5):
        with s.at(3.05 + k * 0.25, 1.9, 0.08, 1.2): s.rod(wood('#8a6a40'), (0, 0, 0), (0, -0.7, 0), 0.01, 4); s.panel(art.M(f'news{k % 4}'), 0.18, -0.35, 0, 0.34, 0.48, two=True)
for x in (-25, -22.8, -21):
    for z, sg in ((-12.0, 1), (-4.0, -1)):
        s.put('cafetable', x, 0, z); s.tabletop(x, 0.75, z, 'cafe', 0.2, 3); s.put('bentchair', x + 0.1, 0, z + sg * 0.7, PI if sg > 0 else 0.2)
        s.block(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0.8)
s.block(-28, -13, -20, -12.7, 1); s.block(-28, -3.3, -20, -3, 1)
# Squalidozzi's table
s.put('cafetable', -24.4, 0, -8.2, 0, (1.3, 1, 1.3)); s.put('cup', -24.6, 0.75, -8.1); s.put('cup', -24.15, 0.75, -8.3, 2); s.put('ashtray', -24.4, 0.75, -8.5); s.paper('news2', -24.4, 0.752, -7.95, 0.3, 1.4)
s.candle(-24.45, 0.75, -8.25, 0.08, 0.3)
s.setmark('table', -25.25, 0, -8.2, E_); s.sit('table', 'bentchair', 0.05); s.put('bentchair', -23.6, 0, -7.7, -1.9)
s.put('coatstand', -20.3, 0, -10.0); s.put('potpalm', -20.4, 0, -6.2, 0, 1.2)
for (x, z) in ((-24.4, -8.2), (-23, -11.5), (-23, -4.5)): s.pendant(x, 2.5, z, c=2500, i=3.0, kind='cone', r=0.25, shade=enamel('#6a1c18'), live=True); s.lamp(x, 2.9, z, 2500, 0.5, r=6)
s.chandelier('lchand', -22, -8, CH, 2600, 2, 0.2, far=1)
s.keyon('table', 1, 2700, 1.5); s.fill(-24, 2.4, -8, 2800, 0.6, 8)
s.coffers(DW, CX0, CZ0, CX1, CZ1, CH, 2.2, 0.18, 0.18)
for z in (-11.2, -5.2): s.column(DW, -22.0, z, 0.14, CH, 0, brass(), 'round', 12); s.block(-22.2, z - 0.2, -21.8, z + 0.2, 3)
for (x, z) in ((-22.3, -10.0), (-25.6, -10.3), (-25.6, -6.0), (-22.6, -6.2)):
    s.put('cafetable', x, 0, z); s.tabletop(x, 0.75, z, 'cafe', 0.2, 2); s.around(x, z, 2, 0.7, 'bentchair', x, 0.3, far=1); s.block(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0.8)
    s.tablelamp(x, 0.75, z, 2400, 0.5, brass(), 0.35)
with W['w']:
    for o in (-4.4, 4.4): s.poster(pics.notice([('CAFÉ', 0.8, 'deco'), ('NIMBUS', 1.4, 'deco'), 'Thé dansant', ('Jazz · Apéritif', 0.6)] if o < 0 else [('EXPOSITION', 1.0), ('DADA', 1.8, 'ultra'), 'Spiegelgasse 1', ('1916', 0.8)], '#f0e0c0', '#20304a' if o < 0 else '#7a2018'), o, 2.1, 1.0)
    s.sign('Nimbus', 0, 2.95, 0.45, z=0.05, fg='#e8c878', bg='#2a1a10', e=0.6, d=0.03, f='deco', border=False)
s.carpet(-23.5, -8, 6, 1.6, '#5a1c1c', edge='#a08040')
for x in (-25, -22.8, -21): s.candle(x + 0.15, 0.75, -12.1, 0.06, 0); s.candle(x - 0.15, 0.75, -3.9, 0.06, 0)
s.cell = cell
s.probe(-24, 1.6, -8, (CX0, 0, CZ0, CX1, CH, CZ1))

# ------------------------------------------------------------------ river, bridge, quay
RIV = -3.0
s.sea(13.5, -300, 27, 300, RIV, '#0a1418')
s.cfg['water'] = dict(deep='#04090c', shallow='#1a3038', clarity=1.0, waves=0.3, waveScale=0.7, flow=[0, -0.6], foam=0.1, caustic=0)
s.wallq(OLD, 13.5, 200, 13.5, -200, RIV - 1, 0); s.wallq(OLD, 27, -200, 27, 200, RIV - 1, 0)
with s.mode(lmk=0.2):
    s.floor(Mat('flags', '#a0a0a0'), 8, -200, 13.5, -14.5); s.floor(Mat('flags', '#a0a0a0'), 11, 0.5, 13.5, 200); s.floor(Mat('flags', '#a0a0a0'), 27, -200, 36, -60); s.floor(Mat('flags', '#a0a0a0'), 27, 60, 36, 200)
# bridge
s.box(OLD, 12.5, -1.0, -9.6, 28, -0.02, -3.4, 0); s.floor(SET2, 12.5, -9.4, 28, -3.6, 0.005)
with s.at(20.25, RIV - 1, -3.4):
    for o in (-4.6, 0, 4.6): s.archway(OLD, o, 3.6, 1.0, 6.2, 0.5, z=-3.1, top=3.2)
for z in (-9.5, -3.5):
    s.box(STONEZ, 13, 0, z - 0.2, 27.5, 0.95, z + 0.2, 0.02); s.box(TRIMZ := Mat('render', '#8a867c'), 13, 0.95, z - 0.26, 27.5, 1.08, z + 0.26, 0.02)
    for x in (13.4, 20.25, 27.1):
        s.cb(STONEZ, x, 0, z, 0.8, 1.3, 0.8, 0.03)
        with s.at(x, 1.3, z): s.gaslamp(0, 0, 2.4, WARM, 5 if (x > 20) == (z < -5) or x == 20.25 else 0, 13, **({'live': True} if x == 20.25 and z < -5 else {}))
s.stack(['wcrate2'], 22.75, -8.5, 2, 0.05); s.put('wcrate3', 22.7, 1.6, -8.5, 0.3)
s.setmark('w3', 18, 0, -8.3, 0.6)
# quay parapet
for (z0, z1) in ((-60, -9.6), (-3.4, 60)):
    s.box(STONEZ, 27.1, 0, z0, 27.5, 0.9, z1, 0.02); s.box(TRIMZ, 27.05, 0.9, z0, 27.55, 1.0, z1, 0.02)
for (z0, z1) in ((-60, -14.4), (0.4, 60)): s.box(STONEZ, 13.0, 0, z0, 13.4, 0.9, z1, 0)
s.frontage((34.4, -26), (34.4, 8), [(-14, 7, shop('Hotel Schwanen', '#1c2a3a', 'hotel', 'GARNI', 'serif')), (4, 6, shop('Schiff', '#3a1c14', 'pub'))], **H)
oriel(34.4, -14, W_, 2.4, 4.2, 2); oriel(34.4, -22, W_)
with s.mode(lmk=0.2):
    F = dict(H, light=0, wmin=8, wmax=11, on=0.35, e=1.8)
    s.frontage((34.4, 8), (34.4, 70), near=False, **F); s.frontage((34.4, -90), (34.4, -40), near=False, **F)
    s.frontage((8, -14.4), (8, -80), near=False, **F)
for z in (-13, -24, 6, 18): s.gaslamp(28.0, z, 3.8, WARM, 5 if z < 0 else 3, 13, **({'live': True} if z == -13 else {}))
s.stack(['wcrate4'], 28.9, -19.4, 2, 0.1); s.stack(['wcrate2'], 28.9, -18.4, 2, 1.6); s.put('keg', 28.6, 2.0, -19.4)
s.put('handcart', 32, 0, 2, 0.4); s.put('barrels', 31, 0, 8, 1.5, far=1)
s.boat(25.5, -16, 0.1, 5, RIV, '#5a6a70', '#2a3a40'); s.boat(15, 8, 3.0, 5, RIV, '#6a5a48', '#3a2a20')

# the old bridge abutment and the dead drop
with s.at(31, 0, -30.4):
    s.box(OLD, -4.5, 0, -3, 4.5, 5, 0, 0.03); s.box(STONEZ, -4.6, 5, -3.1, 4.6, 5.3, 0.1, 0.03)
    # gate tower over the abutment
    s.box(OLD, -3.5, 5.3, -6, 3.5, 14, 0, 0.03); s.box(STONEZ, -3.8, 14, -6.3, 3.8, 14.5, 0.3, 0.03)
    s.add(Mat('oldtile'), lathe([(5.6, 0), (2.5, 3), (0.2, 9), (0, 10)], 4, PI / 4, PI / 4 + TAU, angle=20), T(0, 14.5, -3) @ Sc(1, 1, 0.9))
    s.add(lampglow('#d8c090', 1.0), cap(circle(1.5, 24)), T(0, 10.5, 0.03)); s.torus(brass('#8a7040'), 0, 10.5, 0.05, 1.55, 0.1, 24, 5, axis='z')
    s.beam(BLACKIRON, (0, 10.5, 0.08), (0.6, 11.4, 0.08), 0.1, 0.04, 0); s.beam(BLACKIRON, (0, 10.5, 0.08), (-0.7, 10.2, 0.08), 0.12, 0.04, 0)
    for o in (-1.6, 1.6): s.sash(o, 6.5, 0.9, 1.6, -0.05, on=o > 0, sill=False, head='flat')
    s.ext(STONEZ, list(arc(2.6, 0, PI, 14, 0, 1.6)) + list(arc(2.2, PI, 0, 14, 0, 1.6)), 0.12)
    s.box(STONEZ, -3.5, 0.95, 0, 3.5, 1.05, 0.4, 0.02)
    for o in (-3, 0, 3): s.box(STONEZ, o - 0.15, 0.6, 0, o + 0.15, 0.95, 0.3, 0.02)
    s.paper(pics.doc('', 'K 7 / 22 14 9\nGinebra. Jueves.\nEl campo abierto.', None, 8, hand=True), -1.5, 1.055, 0.2, 0.2, 0.2); s.box(OLD, -1.5, 1.06, 0.1, -1.42, 1.12, 0.18, 0.01)
    s.setmark('note', -1.5, 1.15, 0.2)
    s.cyl(Mat('brushed', '#c8c8c0', 0.3, 1.0), 1.5, 1.05, 0.22, 0.035, 0.008, 16); s.cyl(brass(), 1.58, 1.05, 0.25, 0.03, 0.008, 16); s.setmark('coin', 1.5, 1.12, 0.22)
    s.walllamp(0, 3.4, WARM, 4, 0.7, 10, live=True)
    s.decal('damp', 2, 3, 3, a=0.6); s.stencil('1838', -2.5, 3.2, 0.5, '#2a2824', 'roman', 0.6)
# the old covered bridge springing from the abutment
with s.at(20, 0, -36, PI / 2):
    s.box(Mat('bplanks', '#8a7060'), -2, 1, -9, 2, 1.4, 9, 0)
    for sx in (-1, 1):
        s.box(Mat('bplanks', '#8a7060'), sx * 2 - 0.1, 1.4, -9, sx * 2 + 0.1, 2.6, 9, 0)
        for z in range(-9, 10, 3): s.cb(wood('#4a3a2c'), sx * 2, 1.4, z, 0.25, 3.2, 0.25, 0)
    with s.at(-2, 0, 0, W_): s.pitched('oldtile', 18, 4, 4.6, 2.2, 0.6, Mat('bplanks', '#8a7060'))
    for z in (-4, 4): s.cb(OLD, 0, RIV - 1, z, 4.5, 5, 1.6, 0.05)
    lantern(s, 0, 3.6, 0, WARM, 4, 12)
s.box(OLD, 27, RIV - 1, -40, 36, 1.4, -33.4, 0); s.box(OLD, 8, RIV - 1, -40, 13.5, 1.4, -32, 0)
# chalk on the east wall, pampas grass on the west
s.box(OLD, 34.3, 0, -30.4, 36, 4, -26, 0.02)
with s.at(34.3, 0, -27.8, W_): s.decal('chalkx', 0, 1.5, 0.6); s.setmark('chalk', 0, 1.5, 0.08)
s.cb(STONEZ, 27.9, 0, -26.2, 0.6, 0.9, 0.6, 0.02); s.put('claypot', 27.9, 0.9, -26.2, 0, 1.6)
fronds(s, R, (27.9, 1.2, -26.2), 14, 0.8, leafm('dune', '#e8e0c8'), 1.6, 0.9, 0.5, 4, 0.6)
for i in range(5):
    a = i * 1.3; s.rod(paint('#c8b890'), (27.9, 1.2, -26.2), (27.9 + math.cos(a) * 0.2, 2.2, -26.2 + math.sin(a) * 0.2), 0.006, 3); s.ball(cloth('#e8dcc0'), 27.9 + math.cos(a) * 0.2, 2.3, -26.2 + math.sin(a) * 0.2, 0.06, 8, sy=3)
s.setmark('flower', 27.9, 1.4, -26.2); s.block(27.6, -26.5, 28.2, -25.9, 1)

# church towers in the mist
with s.mode(lit='far'):
    TW = Mat('sandblocks', '#8a8880')
    for o in (-7, 7):
        bx(s, TW, -40 + o - 4, 0, 60, -40 + o + 4, 48, 68, 'y'); bx(s, TW, -40 + o - 4.4, 47, 59.6, -40 + o + 4.4, 48.5, 68.4, '')
        s.lathe(Mat('lead', '#606870'), -40 + o, 48.5, 64, [(4.2, 0), (4.2, 5), (3.6, 8), (2, 10.5), (0.4, 12), (0, 15)], 8, angle=30)
    bx(s, TW, -47, 0, 68, -33, 26, 110, 'y')
    s.spire(60, -90, 75, 0, TW, 9); s.spire(-60, -70, 60, 0, TW, 8)
    s.add(lampglow('#d8c090', 1.2), cap(circle(2.4, 20)), xf(-47, 40, 59.9, PI))
s.cityscape(5, 0, 60, 160, 50, 0, (12, 20), ('far_dark', 'far_lit'), ('oldtile',), ok=lambda x, z: not (5 < x < 36), seed=5)

s.probe(0, 2, -3); s.probe(0, 2, 16); s.probe(20, 2, -6.5); s.probe(31, 2, -22)
s.sky('kloppenheim_02_puresky', 0.06, sun=False, tint='#7890c8', sat=0.5, w=1024, ground='#101418')
s.sun((40, 200), '#8aa0d0', 0.12, 0.05)
s.xk = 0.6
s.look(fog=dict(color=[0.016, 0.022, 0.036], density=0.024, height=30, start=3), grade='night', vignette=0.35, far=500, vol=dict(density=0.025, lights=1.0, ambient=0.1, sun=0.2), autoExposure=dict(min=0.8, max=1.25))
for t in ('setts', 'setts2', 'flags', 'flag'): s.opts[t] = dict(wet=0.7, puddle=0.45)
for t in ('render', 'ochre', 'sandblocks', 'blocks'): s.opts[t] = dict(wet=0.2, dirt=0.5, macro=0.6)

s.shot('start', (0.3, 1.62, 27), (-0.3, 2.6, 10), 62)
s.shot('square', (1, 1.7, 0), (-1, 2.5, -12), 64)
s.shot('arcade', (-16.2, 1.62, 16.5), (-16.2, 1.8, 0), 62)
s.shot('cafe', (-20.8, 1.62, -7), (-27, 1.3, -8.6), 64)
s.shot('bridge', (11, 1.7, -5.5), (30, 2.2, -7), 62)
s.shot('quay', (32, 1.62, -8), (29, 2, -30), 62)
s.establish('Niederdorf', (8, 2.5, -1.5), (-4, 3, -12), 55)
s.establish('Café Nimbus', (-20.8, 1.7, -6.5), (-27, 1.3, -9), 55)
s.establish('The drop', (32.5, 1.8, -12), (28, 2.5, -32), 55)
done(s)
