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
            for pz in P.get('pillars', [.2]): m.beam((x, belt, pz), (s * tw, roof, pz), .05, .09)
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
