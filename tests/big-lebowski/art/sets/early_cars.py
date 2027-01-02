"""Interiors of the cars: the Torino's cabin (redressed as van, taxi or squad car) and the limousine.
Both face -Z. The world outside streams past in js/acts/early/gfx/drive.js."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early'))
from furn import *

SETS = {}


def pleats(m, x0, x1, y, z0, z1, n=8, amp=.012, t=.1):
    """A pleated cushion top over a soft base."""
    soft(m, x0, y - t, z0, x1, y - .01, z1, .04, 2)
    k = n * 4; G = [[(x0 + .03 + (x1 - x0 - .06) * i / k, y - .012 + amp * abs(math.sin(PI * i / 4)) * min(1, j, 4 - j + .3), z0 + .03 + (z1 - z0 - .06) * j / 4) for i in range(k + 1)] for j in range(5)]
    m.sheet(G, (0, 1, 0))


def bench(m, z, w, y, c, mat='vinyl', back=.62, lean=.22, face=-1, split=False, heads=False, x=0):
    """A bench seat whose sitters are at z, facing -Z (face=-1) or +Z."""
    with m.at(x, 0, z, ry=PI if face < 0 else 0):
        with m.use(mat, c):
            parts = [(-w / 2, -.01), (.01, w / 2)] if split else [(-w / 2, w / 2)]
            for a, b in parts:
                pleats(m, a, b, y, -.2, .3, max(3, int((b - a) / .09)))
                with m.at(0, y - .05, -.2, rx=-lean):
                    soft(m, a, 0, -.14, b, back, 0, .05, 2)
                    n = max(3, int((b - a) / .09)); k = n * 4
                    G = [[(a + .04 + (b - a - .08) * i / k, .08 + (back - .14) * j / 4, -.005 + .014 * abs(math.sin(PI * i / 4))) for i in range(k + 1)] for j in range(5)]
                    m.sheet(G, (0, 0, 1))
                    if heads:
                        for hx in ([(a + b) / 2] if split else [a + (b - a) * .25, a + (b - a) * .75]): soft(m, hx - .13, back + .04, -.12, hx + .13, back + .2, -.03, .04, 2)
        with m.use('matte', '#1c1a18'): qb(m, -w / 2 + .03, 0, -.3, w / 2 - .03, y - .1, .25, 'd')


def wheel(m, x, y, z, r=.2, c='#2a2420', tilt=.45, spokes=2):
    with m.at(x, y, z, rx=-tilt):
        with m.use('vinyl', c): ring(m, 0, 0, 0, r, .016, 28, 6, 'z')
        with m.use('plastic', c):
            for i in range(spokes):
                a = (PI * i if spokes == 2 else PI / 2 + i * 2 * PI / spokes) + (0 if spokes == 2 else PI)
                m.beam((0, 0, -.02), (r * math.cos(a), r * math.sin(a) - (.04 if spokes == 2 else 0), 0), .04, .015, up=(0, 0, 1))
            soft(m, -.07, -.05, -.05, .07, .04, .01, .02, 1)
            m.rod((0, 0, -.04), (0, 0, -.5), .035, 8)
        with m.use('chrome', '#aaaaaa'): m.rod((.03, 0, -.12), (.2, .03, -.1), .006, 4)


def shell(m, P):
    """Body of a car seen from inside. P: dict of dimensions and colours."""
    hw, y0, belt, roof = P['hw'], 0., P['belt'], P['roof']
    zf, zf2, zr2, zr = P['zf'], P['zf2'], P['zr2'], P['zr']  # screen foot, screen head, rear head, rear foot
    inset = P.get('inset', .14); tw = hw - inset
    trim, dash, paint, head = P['trim'], P['dash'], P['paint'], P['head']
    tm = P.get('tm', 'vinyl')
    # floor and tunnel
    with m.use('carpet', P.get('carpet', '#3a322a')):
        m.quad((-hw, y0, zr), (hw, y0, zr), (hw, y0, zf - .2), (-hw, y0, zf - .2))
        m.face([(-hw, 0, zf - .2), (hw, 0, zf - .2), (hw, belt, zf - .2), (-hw, belt, zf - .2)], (0, 0, 1))
        m.face([(-hw, 0, zr), (hw, 0, zr), (hw, belt, zr), (-hw, belt, zr)], (0, 0, -1))
        if P.get('tunnel', True): soft(m, -.14, -.05, zf - .2, .14, .14, zr - .6, .08, 2)
    for s in (-1, 1):
        x = s * hw
        with m.use(tm, trim):
            m.face([(x, 0, zf - .2), (x, 0, zr), (x, belt, zr), (x, belt, zf - .2)], (-s, 0, 0))
            for a, b in P.get('doors', [(zf + .1, .15), (.25, zr - .5)]):
                soft(m, x, .18, a, x - s * .03, belt - .12, b, .012, 1)
                soft(m, x, .36, a + .25, x - s * .09, .42, min(b - .05, a + .75), .02, 1)  # armrest
                with m.use('chrome', '#b0b0b0'):
                    qb(m, x - s * .03, belt - .2, a + .15, x - s * .05, belt - .17, a + .27)
                    m.rod((x - s * .03, .3, a + .2), (x - s * .06, .3, a + .2), .02, 8); m.rod((x - s * .06, .3, a + .2), (x - s * .06, .36, a + .28), .008, 4)
            soft(m, x - s * .04, belt - .03, zf, x + s * .06, belt + .02, zr, .015, 1)
            with m.use('chrome', '#999999'): qb(m, x - s * .035, belt - .1, zf + .1, x - s * .03, belt - .085, zr - .4)
        # pillars
        with m.use(tm, head):
            m.beam((x, belt, zf), (s * tw, roof, zf2), .07, .06)
            m.beam((s * tw, roof, zf2), (s * tw, roof, zr2), .07, .07)
            for pz in P.get('pillars', [.2]): m.beam((x, belt, pz), (s * tw, roof, pz), .05, P.get('pw', .09))
        cw = P.get('cpillar', .35)
        with m.use(tm, head):
            q = [(x, belt, zr - cw), (x, belt, zr + .05), (s * tw, roof, zr2 + .05), (s * tw, roof, zr2 - cw * .5)]
            m.face(q, (-s, 0, 0)); m.face([(a + s * .04, b, c) for a, b, c in q], (s, 0, 0))
        # outer skin
        with m.use('carpaint', paint):
            m.face([(x + s * .08, -.15, zf - P['hood']), (x + s * .08, -.15, zr + P['boot']), (x + s * .08, belt, zr + P['boot']), (x + s * .08, belt, zf - P['hood'])], (s, 0, 0))
            m.beam((x + s * .03, belt, zf - .02), (s * (tw + .03), roof + .02, zf2), .06, .06)
            if P.get('mirror', True):
                soft(m, x + s * .1, belt + .02, zf + .15, x + s * .24, belt + .12, zf + .22, .02, 1); m.rod((x + s * .05, belt, zf + .2), (x + s * .12, belt + .05, zf + .2), .015, 5)
    # headliner and roof
    def lid(y, up, w0):
        G = [[(-w0 + 2 * w0 * i / 8, y + .04 * math.sin(PI * i / 8), zf2 + (zr2 - zf2) * j / 6) for i in range(9)] for j in range(7)]
        m.sheet(G, (0, up, 0))
    with m.use('cloth', head): lid(roof, -1, tw + .02)
    with m.use('carpaint', paint): lid(roof + .05, 1, tw + .05)
    with m.use(tm, head):
        m.beam((-tw, roof, zf2), (tw, roof, zf2), .08, .06); m.beam((-tw, roof, zr2), (tw, roof, zr2), .08, .06)
        for s in (-1, 1):
            with m.at(s * .4, roof - .03, zf2 + .14): soft(m, -.2, -.015, -.09, .2, .015, .09, .012, 1)
    # bonnet and boot
    def deck(z0, z1, drop):
        G = [[(-hw - .08 + (2 * hw + .16) * i / 10, belt - .02 - drop * (j / 6) ** 1.5 + .03 * math.sin(PI * i / 10), z0 + (z1 - z0) * j / 6) for i in range(11)] for j in range(7)]
        m.sheet(G, (0, 1, 0))
    with m.use('carpaint', paint):
        deck(zf, zf - P['hood'], .12)
        if P['boot'] > .1: deck(zr, zr + P['boot'], .06)
    # dashboard
    dz = zf + P.get('dashd', .42)
    with m.use('vinyl', dash):
        prof = [(zf - .05, belt - .02), (dz - .08, belt + .03), (dz, belt), (dz + .01, belt - .1), (dz - .06, belt - .3), (zf - .1, belt - .34)]
        m.extrude_x(prof, -hw, hw)
        soft(m, -hw + .02, belt - .03, zf, hw - .02, belt + .045, dz - .02, .03, 2)
        soft(m, -.72, belt - .2, dz - .1, -.1, belt + .09, dz + .03, .04, 2)  # binnacle
    with m.use(*P.get('fascia', ('wood', '#6a4028'))): qb(m, -.08, belt - .2, dz, hw - .08, belt - .04, dz + .015)
    with m.use('matte', '#0c0c0c'): qb(m, -.68, belt - .14, dz + .03, -.14, belt + .04, dz + .035)
    with m.use('early_gauges', P.get('gauge', (.8, .8, .8))): m.card(-.41, belt - .12, dz + .037, .5, .125)
    with m.use('plastic', '#151515'):
        qb(m, -.06, belt - .17, dz + .015, .16, belt - .07, dz + .025)
        for i in range(5): qb(m, -.04 + i * .04, belt - .16, dz + .025, -.01 + i * .04, belt - .145, dz + .035)
    with m.use('dimglow', '#3a8a60'): qb(m, -.02, belt - .12, dz + .025, .12, belt - .095, dz + .028)
    with m.use('chrome', '#aaaaaa'):
        for cx in (-.04, .14): m.rod((cx, belt - .108, dz + .02), (cx, belt - .108, dz + .045), .014, 8)
        qb(m, .45, belt - .13, dz + .015, .52, belt - .11, dz + .03)
    with m.use('rubber', '#111111'):
        for s in (-.3, .3): m.beam((s - .25, belt + .02, zf - .06), (s + .25, belt + .05, zf - .02), .015, .015)
    # rear-view mirror
    with m.use('plastic', '#1a1a1a'): soft(m, -.13, roof - .15, zf2 + .06, .13, roof - .08, zf2 + .09, .012, 1); m.rod((0, roof - .1, zf2 + .07), (0, roof, zf2 + .02), .01, 5)
    with m.use('early_mirror', (.7, .7, .75)): m.card(0, roof - .145, zf2 + .092, .24, .06)
    wheel(m, -.42, P.get('wy', .62), dz + .2, .2, P.get('wheelc', dash), P.get('tilt', .4))
    # parcel shelf
    if P.get('shelf', True):
        with m.use('carpet', P.get('carpet', '#3a322a')): m.face([(-hw, belt - .05, zr - .45), (hw, belt - .05, zr - .45), (hw, belt - .02, zr), (-hw, belt - .02, zr)], (0, 1, 0))
    return dz


def glass(m, P, cracked=False):
    hw, belt, roof, tw = P['hw'], P['belt'], P['roof'], P['hw'] - P.get('inset', .14)
    zf, zf2, zr2, zr = P['zf'], P['zf2'], P['zr2'], P['zr']
    front = [(-hw, belt, zf), (hw, belt, zf), (tw, roof, zf2), (-tw, roof, zf2)]
    if cracked:
        n = nrm(np.cross(V(front[1]) - V(front[0]), V(front[3]) - V(front[0]))) * .01
        L = lambda u, v: tuple((V(front[0]) * (1 - u) + V(front[1]) * u) * (1 - v) + (V(front[3]) * (1 - u) + V(front[2]) * u) * v + n)
        with m.use('early_cut', (.3, .32, .34)):
            for (u0, u1, v0, v1) in ((.68, 1.0, 0, .75),):
                m.quad(L(u0, v0), L(u1, v0), L(u1, v1), L(u0, v1), uvs(rect('cut', 'crack')))
            for s in (1,):
                z0 = .3
                m.quad((s * (hw - .01), belt, z0), (s * (hw - .01), belt, z0 + .8), (s * (tw + .01), roof - .03, z0 + .8), (s * (tw + .01), roof - .03, z0 + .8), uvs(rect('cut', 'crack')))


TORINO = dict(hw=.86, belt=.72, roof=1.36, zf=-1.35, zf2=-.72, zr2=.95, zr=1.75, hood=1.9, boot=1.1, trim='#6e5c46', dash='#4e4032', paint='#56643f', head='#9a8c70', carpet='#4a3c2e', cpillar=.5, pillars=[.25])


@reg
def cabin():
    s = interior('cabin', (-2.5, -4, 2.5, 3.5), 1.5, 3, 0, bare=1, probe=[0, .9, -.2], sun=[35, 240])
    s.meta['vb'] = [[-1.2, -.2, -2], [1.2, 1.8, 2.4]]
    # an unseen floor keeps the base mesh alive; each body is its own part
    s.m('matte', '#111111'); s.quad((-.5, -.3, .5), (.5, -.3, .5), (.5, -.3, -.5), (-.5, -.3, -.5))
    fill(s, 0, 1.1, -1.6, 1.6, 6); fill(s, -1.6, 1.0, 0, 1.0, 5); fill(s, 1.6, 1.0, 0, 1.0, 5); fill(s, 0, 1.1, 2.0, .8, 5)
    fill(s, 0, .8, -1.0, .8, 4, 1); fill(s, 0, 1.25, .2, .5, 4, 1)
    SY = .27
    with s.part('car'):
        P = TORINO; shell(s, P); glass(s, P)
        bench(s, -.3, 1.56, SY, '#8a7458', split=True, back=.66); bench(s, .75, 1.5, SY, '#8a7458', back=.6)
        # the Dude's debris
        with s.at(.5, .0, -.95): flatpic(s, 'misc', 'burger', 0, .01, 0, .2, .25, .4)
        can(s, .62, 0, -.8, lying=True); can(s, -.1, .14, -.1, '#c0c0c0')
        for i in range(4):
            with s.at(.05 + i * .03 - .05, .14 + i * .018 if i < 2 else SY + .005, -.45 + (i % 2) * .12 if i < 2 else -.2 + i * .03, ry=i), s.use('plastic', ['#222222', '#8a2a20', '#c8c0b0', '#2a4a6a'][i]): qb(s, -.05, 0, -.032, .05, .016, .032)
        with s.at(.55, SY + .01, .85), s.use('cloth', '#6a5a48'): PR.heapof(s, 0, .06, 0, .5, .14, .4, seed=3)
        with s.use('matte', '#b8b8b0'): qb(s, .25, SY - .005, -.25, .45, SY + .012, -.2)  # duct tape over a split
        with s.at(-.5, .68, 1.5), s.use('hide', '#5a3a24'): soft(s, -.14, 0, -.12, .14, .2, .12, .07)
    with s.part('smashed'):
        glass(s, TORINO, True)
        with s.use('carpaint', '#56643f'):  # a buckled bonnet
            G = [[(-.9 + 1.8 * i / 10, .74 + .16 * math.exp(-((i - 6) / 2.) ** 2 - ((j - 3) / 1.5) ** 2) + .03 * math.sin(i * 2 + j), -1.5 - 1.6 * j / 6) for i in range(11)] for j in range(7)]
            s.sheet(G, (0, 1, 0))
        r = random.Random(2)
        with s.use('chrome', '#c8d0d8'):
            for i in range(40): s.ball(r.uniform(-.7, .7), .77, r.uniform(-1.3, -1.0), .008, 4)
    # Walter's van
    VAN = dict(hw=.95, belt=.78, roof=1.72, zf=-1.3, zf2=-.95, zr2=3.2, zr=3.3, hood=.9, boot=0, inset=.08, trim='#7a6a58', dash='#4a4038', paint='#c8c0a8', head='#a89a84', carpet='#5a4a3a', cpillar=.2, pillars=[.3, 1.6], doors=[(-1.1, .2)], shelf=False, tunnel=False, tilt=.8, wy=.66, dashd=.4)
    with s.part('van'):
        shell(s, VAN); glass(s, VAN)
        for x in (-.42, .42): bench(s, -.3, .56, SY + .02, '#6a5040', 'corduroy', back=.7, x=x, heads=True)
        bench(s, .75, 1.6, SY + .02, '#6a5040', 'corduroy', back=.62)
        with s.use('vinyl', '#3a322c'): soft(s, -.16, 0, -1.4, .16, .42, -.55, .08)  # engine cover
        with s.use('panelling'):
            for sx in (-1, 1): s.face([(sx * .94, .1, 1.3), (sx * .94, .1, 3.2), (sx * .94, 1.6, 3.2), (sx * .94, 1.6, 1.3)], (-sx, 0, 0))
        with s.use('carpaint', '#c8c0a8'):
            s.face([(-.95, 0, 3.3), (.95, 0, 3.3), (.95, 1.72, 3.3), (-.95, 1.72, 3.3)], (0, 0, -1))
        for i, (x, z) in enumerate(((-.5, 2.2), (.4, 2.5), (-.4, 2.8), (.5, 1.9))):
            with s.at(x, 0, z, ry=i * .4), s.use('matte', ['#a88860', '#5a6a4a', '#8a8a80', '#7a3a2a'][i]): bx(s, -.3, 0, -.25, .3, .4 + .1 * i, .25)
        with s.use('metal', '#777777'):
            for y in (.9, 1.3): qb(s, -.93, y, 1.5, -.6, y + .03, 3.1)
        with s.use('hide', '#6a2a20'): s.ball(.45, .1, 1.5, .11, 10)
    # taxi and squad car share a late-eighties sedan body
    SED = dict(hw=.86, belt=.74, roof=1.38, zf=-1.3, zf2=-.7, zr2=1.15, zr=1.6, hood=1.6, boot=1.1, cpillar=.3, pillars=[.2], fascia=('plastic', '#2a2a2a'), shelf=True)
    TAXI = dict(SED, trim='#5a2a24', dash='#2a2624', paint='#d8a820', head='#8a8070', carpet='#2a2422')
    with s.part('taxi'):
        dz = shell(s, TAXI); glass(s, TAXI)
        bench(s, -.3, 1.56, SY, '#6a2a24', back=.64, heads=True); bench(s, .75, 1.56, SY, '#6a2a24', back=.62)
        with s.use('plastic', '#1a1a1a'): bx(s, .05, .78, dz - .25, .3, .88, dz - .1)
        with s.use('glow', '#ff3010'): qb(s, .1, .82, dz - .1, .25, .85, dz - .098)
        with s.use('metal', '#333333'):  # partition frame
            s.rod((-.84, .78, .2), (.84, .78, .2), .015, 6)
            for x in (-.8, .1, .8): s.rod((x, .78, .2), (x * .9, 1.36, .2), .012, 5)
        with s.use('clear'): s.quad((.1, .8, .2), (.8, .8, .2), (.72, 1.34, .2), (.1, 1.34, .2))
        with s.at(.45, .6, .215): pic(s, 'misc', 'page', 0, 0, .2, .14)
        with s.use('plastic', '#e8e0c0'): soft(s, -.3, 1.44, -.3, .3, 1.62, -.05, .03, 1)
    SQ = dict(SED, trim='#2a2c30', dash='#1e2024', paint='#16161a', head='#6a6c70', carpet='#1e1e20', gauge=(.6, .8, 1.))
    with s.part('squad'):
        dz = shell(s, SQ); glass(s, SQ)
        for x in (-.42, .42): bench(s, -.3, .56, SY, '#2e3036', 'cloth', back=.68, x=x, heads=True)
        bench(s, .75, 1.56, SY, '#1c1c1e', back=.62, lean=.12)
        with s.use('metal', '#2a2a2a'):
            for y in (.5, 1.34): s.rod((-.8, y, .18), (.8, y, .18), .018, 6)
            for x in (-.8, 0, .8): s.rod((x, .3, .18), (x * .92, 1.36, .18), .018, 6)
        with s.use('early_cut', (.25, .25, .25)):
            for i in range(2): s.card(-.4 + i * .8, .5, .18, .8, .84, rect('cut', 'mesh'))
        with s.use('plastic', '#151515'): bx(s, -.12, .1, dz - .1, .12, .5, dz + .3); bx(s, -.1, .8, dz - .2, .12, .95, dz - .05)
        with s.use('dimglow', '#c08020'): qb(s, -.07, .86, dz - .05, .09, .92, dz - .048)
        with s.use('glow', '#c01010'): qb(s, -.5, 1.45, -.1, -.05, 1.55, .1)
        with s.use('glow', '#1030ff'): qb(s, .05, 1.45, -.1, .5, 1.55, .1)
    A_ = dict(ANCHORS['cabin'])
    for k, x, z in (('start', .42, -.3), ('driver', -.42, -.3), ('rider', .42, -.3), ('rear1', -.42, .75), ('rear2', .42, .75), ('rear3', 0, .75)): A_[k] = (x, z, N, -.2)
    A_.update(lap=(.42, -.5, N, .42), between=(0, -.35, N, .28), dash=(.4, -1.1, N, .77))
    contract(s, A_)
    cam(s, 'front', (0, 1.08, -2.5), (0, .92, -.3), 30)
    cam(s, 'back', (0, 1.12, 1.25), (0, .95, -1.5), 62)
    cam(s, 'road', (-.15, 1.12, -.6), (0, .6, -20), 55)
    cam(s, 'mirror', (0, 1.25, 2.2), (0, .9, 30), 40)
    cam(s, 'driver', (.05, 1.05, -1.9), (-.42, .98, -.3), 26)
    cam(s, 'rider', (-.05, 1.05, -1.9), (.42, .98, -.3), 26)
    cam(s, 'side', (2.3, 1.05, -.45), (-.3, .95, -.3), 30)
    cam(s, 'side2', (-2.3, 1.05, -.45), (.3, .95, -.3), 30)
    cam(s, 'rear', (0, 1.22, .0), (0, .95, .75), 75)
    s.extra['drive'] = dict(ground=-.28, body='car', bodies=['van', 'taxi', 'squad'], seats=dict(driver=[-.42, -.2, -.3], rider=[.42, -.2, -.3]))
    s.extra['opts'] = dict(shadowExt=6)
    dress_with(s, 'acts/early/gfx/drive.js')
    return s


# ------------------------------------------------------------------ the limousine
def rolls(m, x0, x1, y0, y1, n=5, d=.035, z=0):
    """Horizontal rolls of padded leather on a panel facing +Z."""
    k = n * 6; cols = 8
    G = [[(x0 + (x1 - x0) * i / cols, y0 + (y1 - y0) * j / k, z + d * math.sin(PI * (j % 6) / 6) ** .7 * min(1, .35 + min(i, cols - i) * .6)) for i in range(cols + 1)] for j in range(k + 1)]
    m.sheet(G, (0, 0, 1))


def tufted(m, x0, x1, y0, y1, nx=8, ny=4, d=.04, z=0):
    """Buttoned leather on a panel facing +Z."""
    a, b = nx * 5, ny * 5
    def f(u, v):
        p = (u + v) * .5; q = (u - v) * .5
        return (abs(math.sin(PI * p)) * abs(math.sin(PI * q))) ** .6
    G = [[(x0 + (x1 - x0) * i / a, y0 + (y1 - y0) * j / b, z + d * f(i / 5, j / 5) * min(1, min(i, a - i, j, b - j) / 2 + .2)) for i in range(a + 1)] for j in range(b + 1)]
    m.sheet(G, (0, 0, 1))


def lounge(m, w, y, c, mat='hide', back=.62, lean=.2, style='rolls', seats=2, arms=True):
    """A deep limousine bench in the current frame; sitters at z = 0 facing +Z."""
    with m.use(mat, c):
        sw = w / seats
        for i in range(seats):
            a, b = -w / 2 + i * sw + .005, -w / 2 + (i + 1) * sw - .005
            soft(m, a, y - .16, -.24, b, y, .32, .06, 3)
            for k in range(3): soft(m, a + .04, y - .04, -.1 + k * .13, b - .04, y + .018, .02 + k * .13, .025, 2)
            with m.at(0, y - .06, -.22, rx=-lean):
                soft(m, a, 0, -.16, b, back, -.01, .06, 3)
                if style == 'rolls':
                    rolls(m, a + .1, b - .1, .1, back - .06, 5, .045, -.015)
                    for e in (a, b - .12): soft(m, e, .02, -.08, e + .12, back - .02, .05, .05, 2)
                else: tufted(m, a + .03, b - .03, .08, back - .04, 6, 5, .05, -.015)
        if arms:
            for s in (-1, 1): soft(m, s * w / 2 - .06, y - .1, -.25, s * w / 2 + .06, y + .16, .22, .05, 2)
    with m.use('carpet', '#1e1e20'): qb(m, -w / 2 + .03, 0, -.3, w / 2 - .03, y - .15, .26, 'd')


def limobar(m, L, c, wood, glowc, fancy=True):
    """A side console against the wall at z = 0, running along X and facing +Z."""
    h, d = .66, .3
    with m.use('hide', c): soft(m, -L / 2, 0, 0, L / 2, .3, d, .03, 2); soft(m, -L / 2, h - .05, 0, L / 2, h, d + .01, .02, 2)
    with m.use('wood', wood):
        for s in (-1, 1): bx(m, s * L / 2, .3, 0, s * (L / 2 - .05), h - .05, d)
        bx(m, -L / 2, .3, 0, L / 2, .33, d)
        n = int(L / .4)
        for i in range(n):
            x = -L / 2 + .03 + i * (L - .06) / n; bx(m, x + .01, .05, d, x + (L - .06) / n - .01, .27, d + .015, skip='b')
    with m.use('early_mirror', (.5, .5, .55)): m.card(0, .33, .02, L - .1, h - .38)
    with m.use('dimglow', glowc): qb(m, -L / 2 + .06, h - .065, .05, L / 2 - .06, h - .05, .2)
    with m.use('chrome', '#b8b8b8'):
        m.rod((-L / 2 + .05, .42, d - .03), (L / 2 - .05, .42, d - .03), .008, 6)
        for i in range(int(L / .4)): m.rod((-L / 2 + .03 + (i + .5) * (L - .06) / int(L / .4), .22, d + .015), (-L / 2 + .03 + (i + .5) * (L - .06) / int(L / .4), .22, d + .035), .012, 8)
    for i in range(4 if fancy else 2): bottle(m, -L / 2 + .15 + i * .11, .33, .14, i, .85)
    with m.use('chrome', '#c0c0c0'): m.lathe([(0, 0), (.07, 0), (.09, .16), (.08, .16), (.06, .02)], 14, L / 2 - .2, .33, .15)
    with m.use('gloss', '#d8e8f0'):
        for i in range(6):
            with m.at(L / 2 - .2 + .04 * math.cos(i * 2.4), .47, .15 + .04 * math.sin(i * 2.4), ry=i, rx=i): qb(m, -.018, -.018, -.018, .018, .018, .018)
    for i in range(3): tumbler(m, L / 2 - .4 - i * .1, .33, .16)


def oval(m, c, w, h, r, out, z, y, n=6):
    """An upholstered bulkhead in the XY plane with a rounded window cut through it."""
    inner = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, PI / 2), (-1, -1, PI), (1, -1, 1.5 * PI)):
        inner += arc(sx * (w / 2 - r), y + sy * (h / 2 - r), r, a0, a0 + PI / 2, n)
    X0, Y0, X1, Y1 = out
    def far(px, py):
        dx, dy = px, py - y; t = min([(X1 if dx > 0 else X0) / dx if abs(dx) > 1e-6 else 1e9, ((Y1 if dy > 0 else Y0) - y) / dy if abs(dy) > 1e-6 else 1e9])
        return (dx * t, y + dy * t)
    ring_o = [far(*p) for p in inner]
    for i in range(len(inner)):
        a, b = inner[i], inner[(i + 1) % len(inner)]; A_, B_ = ring_o[i], ring_o[(i + 1) % len(inner)]
        pts = [(a[0], a[1], z), (A_[0], A_[1], z)]
        for cx, cy in ((X1, Y1), (X0, Y1), (X0, Y0), (X1, Y0)):
            ang = lambda p: math.atan2(p[1] - y, p[0]) % (2 * PI)
            u, v, k = ang(A_), ang(B_), ang((cx, cy))
            if (k - u) % (2 * PI) < (v - u) % (2 * PI): pts.append((cx, cy, z))
        pts += [(B_[0], B_[1], z), (b[0], b[1], z)]
        m.face(pts, (0, 0, -1))
    m.tube([(px, py, z - .01) for px, py in inner + inner[:1]], .025, 6)


@reg
def limo():
    s = interior('limo', (-2.5, -5, 2.5, 4), 1.6, 5, 0, bare=1, probe=[0, 1.0, .3], sun=[38, 235])
    s.meta['vb'] = [[-1.3, -.2, -3.6], [1.3, 1.9, 2.8]]
    s.m('matte', '#111111'); s.quad((-.5, -.3, .5), (.5, -.3, .5), (.5, -.3, -.5), (-.5, -.3, -.5))
    for z in (-1.2, .3, 1.6):
        for x in (-1.7, 1.7): fill(s, x, 1.15, z, 1.0, 5)
    fill(s, 0, 1.2, -3.6, 1.4, 6); fill(s, 0, 1.2, 2.8, .8, 5); fill(s, 0, 1.0, .4, .6, 4)
    fill(s, 0, 1.3, .3, .6, 4, 1); fill(s, .6, .6, .3, .4, 3, 1)
    SY, AY = .32, -.14
    ZB, ZF, ZD, ZP = 1.55, -.95, -2.25, -1.6   # rear bench, facing bench, driver, partition
    BASE = dict(hw=1.0, belt=.8, roof=1.52, zf=-3.3, zf2=-2.7, zr2=2.0, zr=2.45, hood=1.7, boot=1.2, inset=.16, tunnel=False, pillars=[-1.6, -.2, 1.0], doors=[(-3.1, -1.7), (.0, .95)], wy=.68, tilt=.4, fascia=('wood', '#6a3a20'), dashd=.45)
    # Tony's car: warm grey velour, burl wood, a well-stocked bar
    with s.part('car'):
        P = dict(BASE, trim='#6e685e', tm='velvet', dash='#4a443c', paint='#8c8e92', head='#8a8478', carpet='#4a443c', cpillar=.45, pw=.16)
        shell(s, P)
        bench(s, ZD, 1.8, SY, '#8a8276', 'velvet', back=.7, split=True, heads=True)
        with s.at(0, 0, ZB, ry=PI): lounge(s, 1.84, SY, '#7c7468', 'velvet', style='tuft', seats=3)
        with s.at(-.72, 0, -.2, ry=PI / 2): lounge(s, 2.4, SY, '#7c7468', 'velvet', back=.5, lean=.12, style='tuft', seats=3, arms=False)
        with s.at(.98, 0, -.75, ry=-PI / 2): limobar(s, 1.3, '#625c52', '#7a4a28', '#c8a060')
        # low partition with a television
        with s.use('velvet', '#625c52'): soft(s, -.98, 0, ZP - .1, .98, .72, ZP + .05, .04, 2)
        with s.use('wood', '#7a4a28'): bx(s, -.9, .1, ZP + .05, .9, .66, ZP + .07, skip='b'); bx(s, -.98, .72, ZP - .12, .98, .75, ZP + .08)
        with s.use('plastic', '#1a1a1a'): bx(s, .2, .3, ZP + .07, .62, .62, ZP + .1)
        with s.use('window', '#20262c'): qb(s, .24, .34, ZP + .1, .58, .58, ZP + .105)
        with s.at(-.4, .45, ZP + .075): pic(s, 'misc', 'stereo', 0, 0, .5, .13)
        with s.use('wood', '#7a4a28'):
            for sx in (-1, 1): qb(s, sx * .995, .66, -1.5, sx * .96, .76, 2.2)
        with s.use('dimglow', '#c8a878'):
            for sx in (-1, 1): qb(s, sx * .7, 1.525, -1.3, sx * .66, 1.535, 1.8)
    # Mr. Lebowski's car: charcoal leather and a narrow rear window
    with s.part('second'):
        P = dict(BASE, trim='#3a3c3e', tm='hide', dash='#2a2c2e', paint='#1c1e22', head='#4a4c4e', carpet='#26282a', cpillar=.9, pw=.3, roof=1.46, fascia=('wood', '#4a2a1a'), pillars=[-1.6, -.3, .9], doors=[(-3.1, -1.7), (-.2, .85)])
        shell(s, P)
        bench(s, ZD, 1.8, SY, '#3a3c3e', 'hide', back=.66, split=True)
        with s.at(0, 0, ZB, ry=PI): lounge(s, 1.84, SY, '#5a5c5e', 'hide', back=.66, seats=3)
        with s.at(0, 0, ZF): lounge(s, 1.84, SY, '#5a5c5e', 'hide', back=.6, lean=.14, seats=2)
        with s.use('hide', '#3a3c3e'):
            oval(s, None, 1.05, .22, .1, (-1.02, .78, 1.02, 1.5), 2.12, 1.17)
            for sx in (-1, 1):
                G = [[(sx * (1.0 - .16 * v - .12 * u * u), .78 + .7 * v, 1.35 + .8 * u - .1 * (1 - u) * v) for u in np.linspace(0, 1, 7)] for v in np.linspace(0, 1, 5)]
                s.sheet(G, (-sx, 0, 0))
        with s.use('hide', '#34363a'): soft(s, -.98, 0, ZP - .1, .98, .8, ZP + .1, .04, 2)
        with s.use('wood', '#4a2a1a'):
            bx(s, -.98, .8, ZP - .12, .98, .83, ZP + .12)
            for sx in (-1, 1): qb(s, sx * .995, .7, -1.5, sx * .965, .77, 1.3)
        with s.use('chrome', '#aaaaaa'): qb(s, -.12, 1.35, 2.09, .12, 1.4, 2.12)
        with s.use('dimglow', '#a8a090'): qb(s, -.08, 1.36, 2.085, .08, 1.39, 2.09)
        with s.at(.98, 0, .3, ry=-PI / 2):
            with s.use('hide', '#3a3c3e'): soft(s, -.5, 0, 0, .5, .5, .16, .04, 2)
            with s.use('wood', '#4a2a1a'): bx(s, -.5, .5, 0, .5, .53, .17)
            with s.use('plastic', '#1a1a1a'): soft(s, -.12, .53, .04, .12, .57, .12, .015, 1)
        with s.at(-.98, 0, .3, ry=PI / 2), s.use('hide', '#3a3c3e'): soft(s, -.5, 0, 0, .5, .5, .14, .04, 2)
    A_ = dict(ANCHORS['limo'])
    A_.update(start=(.3, ZB, N, AY), back=(.3, ZB, N, AY), back2=(-.42, ZB, N, AY), mid=(0, ZB, N, AY), front=(.42, ZF, S_, AY), front2=(-.42, ZF, S_, AY),
              side=(-.72, .3, E, AY), driver=(-.42, ZD, N, AY), bar=(.82, -.75, W_, .66), lap=(.3, ZB - .3, N, .5))
    contract(s, A_)
    cam(s, 'back', (-.05, 1.2, -.35), (.15, 1.0, ZB), 50)
    cam(s, 'front', (.05, 1.2, .95), (0, 1.0, ZF), 50)
    cam(s, 'driver', (.35, 1.22, -.9), (-.35, 1.05, ZD), 48)
    cam(s, 'wide', (.7, 1.35, -1.4), (-.1, .9, ZB), 62)
    cam(s, 'side', (2.6, 1.15, .4), (-.2, 1.0, .4), 40)
    s.extra['drive'] = dict(ground=-.3, body='car', bodies=['second'], frame='limo', road='city', fill=[0, 1.3, .3])
    s.extra['opts'] = dict(shadowExt=6)
    dress_with(s, 'acts/early/gfx/drive.js')
    return s
