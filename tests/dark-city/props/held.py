"""Things held in a hand. The origin is the grip.
grip 'point': the working end runs along +Z, +Y up.
grip 'flat':  lies in the XZ plane, face toward +Y, its top toward +Z, held near its lower edge.
grip 'hang':  carried by a handle that runs along Z, the body hanging toward -Y.
grip 'up':    held upright, +Y up, its front toward +Z."""
from joinery import *
from hero import moving, handset, suitcase_, doctorbag_, accordion_, guidebook_, syringe_, knife_
from small import bottle2, cup_, teddy_

AXIS = {'point': [0, 0, 1], 'flat': [0, 0, 1], 'hang': [0, -1, 0], 'up': [0, 1, 0]}
# half a turn about Y, so that what was built with its top at -Z has it at +Z
FLAT = np.array([[-1, 0, 0], [0, 1, 0], [0, 0, -1.]])


def held(name, grip='point', kind='metal', size=.3, **k):
    def deco(fn):
        def build(m):
            m.meta['grip'] = grip; m.meta['axis'] = AXIS[grip]; m.sub = 0; fn(m)
        prop('h:' + name, kind=kind, size=(size, size, size), **k)(build); return fn
    return deco


def flat(m, d, t=0.):
    """Frame for a flat thing of length d: build it lying on y=0 with its top toward -Z."""
    return m.at(0, -t / 2, d / 2 - min(.02, d * .15), R=FLAT)


def cardstock(m, tile, w, d, t=.0008, back=None, surf='print', edge='paper#d8d0b8', curl=0.):
    with flat(m, d, t):
        if curl:
            m.sheet(tile, 0, 0, 0, w, d, 0, curl, surf, edge); return
        m(edge); m.box(-w / 2, 0, -d / 2, w / 2, t, d / 2, b=0, skip='t' + ('d' if back else ''))
        m.pic(tile, 0, t, 0, w, d, 't', surf, lift=0)
        if back: m.pic(back, 0, 0, 0, w, d, 'd', surf, lift=0)


# ------------------------------------------------------------------ weapons and tools
@held('knife', v=('plain', 'spike'))
def knife(m): knife_(m, m.v == 'plain')


@held('revolver', sfx='gunshot')
def revolver(m):
    """`open` cocks the hammer."""
    gun = '*steel#5a6068'
    with m.at(0, .0, 0):
        # grip
        G = [tuple(p) for p in spline([(.008, .03), (-.02, .034), (-.034, .012), (-.05, -.03), (-.054, -.052), (-.04, -.06), (-.018, -.056), (-.012, -.04), (-.004, -.008), (.012, .016)], 3, True)[:-1]]
        m('wood#5a2e18'); m.extx(G, -.014, .014, b=.005)
        m(gun); m.extx([(-.02 + (z + .02) * 1.1, y * 1.05) for z, y in G], -.006, .006, b=.001)
        m('brass')
        for s in (-1, 1): m.ball(s * .014, -.012, -.024, .005, 8, sx=.3)
        # frame
        m(gun)
        m.extx([(-.03, .03), (-.028, .05), (-.012, .075), (.0, .082), (.062, .082), (.066, .07), (.066, .03), (.05, .024), (.01, .02)], -.008, .008, b=.0015)
        m('matte#0c0c0e')
        for s in (-1, 1): m.box(s * .008, .036, .012, s * .0085, .076, .058, b=0)
        # cylinder
        with m.part('cylinder', (0, .056, .035), by='t', rot=(0, 0, TAU)):
            with m.at(0, .056, .014, rx=H):
                m(gun); m.lathe([(0, 0), (.018, 0), (.019, .002), (.019, .04), (.018, .042), (0, .042)], 24, flute=(lambda a, y: -.12 * np.maximum(np.cos(a * 6), 0) ** 2) if m.hi else 0)
                m('brass#b08c48')
                for i in range(6): a = i / 6 * TAU + PI / 6; m.cyl(.012 * math.cos(a), -.001, .012 * math.sin(a), .004, .001, 6, caps='b')
        # barrel
        m(gun)
        with m.at(0, .068, .064, rx=H): m.lathe([(.011, 0), (.0095, .01), (.0085, .12), (.0045, .12), (.0045, .11), (0, .11)], 14)
        m.box(-.003, .074, .066, .003, .081, .18, b=.001); m.extx([(.168, .08), (.182, .08), (.18, .09)], -.0015, .0015, b=0)
        m.box(-.005, .048, .066, .005, .062, .12, b=.002); m.rod((0, .056, .12), (0, .056, .135), .003, 6)
        # guard and trigger
        m.tube(spline([(0, .024, .058), (0, .0, .056), (0, -.008, .035), (0, .0, .016), (0, .02, .012)], 4), .0028, 5, flat=1.6)
        m.tube(spline([(0, .024, .036), (0, .01, .034), (0, .002, .04)], 3), .0025, 4)
        with m.part('hammer', (0, .05, -.012), rot=(-.6, 0, 0)):
            m('steel#55585c'); m.extx([(-.008, .045), (-.014, .07), (-.03, .082), (-.036, .078), (-.022, .064), (-.02, .045)], -.003, .003, b=0)
        m('steel#55585c'); m.cc(.0095, .05, -.004, .003, .008, .012, b=0)
    m.anchor('muzzle', (0, .068, .185))


@held('shotgun', size=1., sfx='gunshot')
def shotgun(m):
    """Double-barrelled. `open` breaks it open."""
    gun, wd = 'steel#62666c', '*wood#5a3018'
    m(wd)
    S = [(.03, .016, .0, .04), (-.02, .017, -.015, .03), (-.07, .018, -.03, .015), (-.11, .02, -.05, .02), (-.2, .022, -.09, .015), (-.32, .023, -.13, .005)]
    a = np.linspace(0, TAU, 12, endpoint=False); q = lambda t: np.sign(t) * np.abs(t) ** .7
    m.loft([np.c_[w * q(np.cos(a)), (y0 + y1) / 2 + (y1 - y0) / 2 * q(np.sin(a)), np.full(12, z)] for z, w, y0, y1 in S], caps='ab', crease=-.5)
    m('rubber'); m.loft([np.c_[.023 * q(np.cos(a)), -.0625 + .0675 * q(np.sin(a)), np.full(12, z)] for z in (-.32, -.335)], caps='b')
    m(gun); m.extx([(.02, .0), (.03, .045), (.06, .055), (.13, .03), (.13, .0), (.06, -.008)], -.022, .022, b=.004)
    m.tube(spline([(0, -.005, .07), (0, -.035, .06), (0, -.04, .02), (0, -.02, -.01)], 4), .003, 5, flat=1.5)
    for z in (.03, .045): m.rod((0, -.005, z), (0, -.028, z - .006), .003, 4)
    m.box(-.004, .05, .0, .004, .058, .05, b=.001)
    with m.part('barrels', (0, .005, .12), rot=(.6, 0, 0)):
        m(gun)
        for s in (-1, 1):
            with m.at(s * .012, .042, .07, rx=H): m.lathe([(0, 0), (.0135, 0), (.013, .1), (.011, .66), (.009, .66), (.009, .64), (0, .64)], 12)
        m.box(-.004, .05, .07, .004, .055, .72, b=0); m('brass'); m.ball(0, .057, .715, .003, 6)
        m(wd); m.loft([np.c_[w * q(np.cos(a)), .022 + h * q(np.sin(a)), np.full(12, z)] for z, w, h in ((.13, .022, .016), (.2, .024, .018), (.3, .02, .014), (.33, .012, .008))], caps='ab', crease=-.5)
    m.anchor('muzzle', (0, .042, .73)); m.anchor('fore', (0, .01, .24))


@held('cane', kind='wood', size=.9, v=('plain', 'crook'))
def cane(m):
    """Held by the head; the tip is along +Z."""
    with m.at(rx=H):
        m('*polish#16100c' if m.v == 'plain' else '*wood#5a3420'); m.lathe([(.012, 0), (.011, .4), (.008, .86)], 10)
        m('brass#a88848' if m.v == 'plain' else 'rubber'); m.lathe([(.0085, .85), (.008, .9), (0, .905)], 10)
        if m.v == 'plain':
            m('chrome#b0b4b0'); m.lathe([(.012, .06), (.014, .055), (.013, .03), (.016, .02), (.024, .0), (.026, -.015), (.02, -.03), (0, -.036)], 16)
            if m.hi: m.lathe([(.0265, -.02), (.0265, -.008)], 32, flute=16, fd=.05)
    if m.v == 'crook':
        m('*wood#5a3420'); m.tube([(0, -.05 + .05 * math.cos(a), -.05 * math.sin(a)) for a in np.linspace(0, PI * 1.1, 12)], .012, 10)
    m.anchor('tip', (0, 0, .9))


@held('syringe', v=('plain', 'bare', 'red'), sfx='inject')
def syringe(m):
    """`open` drives the plunger home."""
    syringe_(m, True, '#c02018' if m.v == 'red' else '#18a0c8', m.v != 'bare')


@held('crowbar', size=.7, sfx='crowbar')
def crowbar(m):
    # the hook curls toward +X so that the bar lies flat when dropped
    m('*paint#4a2420')
    P = [(.012, 0, -.13), (0, 0, -.08), (0, 0, .5)] + [(.05 - .05 * math.cos(a), 0, .52 + .05 * math.sin(a)) for a in np.linspace(0, PI * 1.05, 12)]
    m.tube(P, [.007] + [.011] * (len(P) - 4) + [.01, .008, .005], 8)
    m('steel#8a8a88')
    with m.at(.1, 0, .515, rx=PI): m.blade([(0, -.014, .014, .004), (.03, -.016, .016, .001)])
    with m.at(.012, 0, -.125, rx=PI, ry=-.25): m.blade([(0, -.012, .012, .005), (.03, -.014, .014, .001)])
    m.anchor('tip', (.05, 0, .57))


@held('pipe', size=.7)
def leadpipe(m):
    m('*iron#5a5c5e')
    with m.at(rx=H):
        m.lathe([(.014, -.1), (.018, -.1), (.018, .6), (.014, .6), (.014, .56)], 12)
        m.lathe([(.014, -.06), (.014, -.1)], 12)
        m('rust#7a6454'); m.lathe([(.018, .5), (.024, .505), (.024, .56), (.018, .565)], 8, sharp=2)
        if m.hi:
            for i in range(6): m.ring(0, -.09 + i * .006, 0, .018, .0012, 12, 3)
    m.anchor('tip', (0, 0, .6))


@held('flashlight', sfx='click')
def flashlight(m):
    with m.at(rx=H):
        m('*chrome#a8a8a4'); m.lathe([(0, -.1), (.016, -.1), (.019, -.095), (.019, -.08), (.017, -.075), (.017, .07), (.03, .11), (.032, .115), (.032, .13), (.028, .13)], 16)
        m('paint#6a1a14'); m.cyl(0, -.06, 0, .0175, .11, 16, caps='')
        if m.hi:
            m('chrome')
            for i in range(8): m.ring(0, -.05 + i * .012, 0, .0178, .001, 16, 3)
        m('glow#fff0d0'); m.lathe([(.028, .128), (.015, .132), (0, .134)], 16)
    m('bakelite#1a1a1a'); m.cc(0, .02, .03, .01, .008, .025, b=.002)
    m.light((0, 0, .15), '#fff0d0', 20, 14, type='spot', dir=[0, 0, 1], angle=.4); m.anchor('tip', (0, 0, .135))


@held('magnifier', kind='glass')
def magnifier(m):
    with m.at(rx=H):
        m('*polish#2a160c'); m.lathe([(0, -.07), (.008, -.068), (.011, -.04), (.009, .02), (.007, .05)], 10)
        m('brass'); m.lathe([(.007, .045), (.009, .05), (.006, .06), (.005, .075)], 10)
    m('brass'); m.ring(0, 0, .125, .05, .004, 28, 6)
    m('glass#f0f8f8'); m.lathe([(0, -.006), (.048, 0), (0, .006)], 24, 0, 0, .125, sharp=2)


@held('oar', kind='wood', size=2.2)
def oar(m):
    with m.at(rx=H):
        m('*oak#9a7a50'); m.lathe([(0, -.15), (.016, -.15), (.017, 0), (.024, .05), (.026, .6), (.022, 1.5), (.015, 1.7)], 10)
        m('leather#4a2c1a'); m.cyl(0, .5, 0, .029, .18, 10)
    m('*oak#9a7a50')
    with m.at(rz=H): m.blade([(1.55, -.02, .02, .018), (1.7, -.06, .06, .012), (1.9, -.075, .075, .008), (2.15, -.075, .075, .006), (2.2, -.06, .06, .004)])
    m('paint#7a2a20')
    with m.at(rz=H): m.blade([(2.05, -.076, .076, .0075), (2.15, -.076, .076, .0068), (2.201, -.061, .061, .0048)])
    m.anchor('tip', (0, 0, 2.0))


@held('broom', kind='wood', size=1.4)
def broom(m):
    with m.at(rx=H): m('*oak#9a7a54'); m.lathe([(0, -.3), (.014, -.3), (.014, .85)], 8)
    # straw, flat in XZ
    a = np.linspace(0, TAU, 16, endpoint=False)
    m('cloth#b89a58')
    with m.opts(uvk=3):
        m.loft([np.c_[w * np.cos(a), t * np.sin(a), np.full(16, z) + (j * np.sin(a * 7))] for z, w, t, j in ((.78, .02, .02, 0), (.86, .05, .035, 0), (.95, .1, .035, 0), (1.05, .14, .03, 0), (1.15, .16, .02, .015))], caps='ab', crease=-.5)
    m('cloth#7a2a20')
    for z, w in ((.93, .092), (.97, .11)): m.loft([np.c_[w * np.cos(a), .038 * np.sin(a), np.full(16, z + d)] for d in (0, .012)])
    m('steel'); m.rod((0, 0, .76), (0, 0, .8), .02, 8)
    m.anchor('tip', (0, 0, 1.15))


@held('umbrella', kind='cloth', size=.9, v=('plain', 'furled'))
def umbrella(m):
    """`open` spreads the canopy. The default is built open; `furled` stays shut."""
    m('*wood#4a2a16'); m.tube([(0, -.04 + .04 * math.cos(a), -.06 - .04 * math.sin(a)) for a in np.linspace(PI, 0, 10)] + [(0, 0, .1)], .012, 8)
    m('steel#3a3a3a'); m.rod((0, 0, .1), (0, 0, .85), .005, 6); m.rod((0, 0, .85), (0, 0, .92), .006, 6, .002)
    n = 8
    if m.v == 'furled':
        with m.at(rx=H):
            m('*cloth#1a1a1e'); m.lathe([(.012, .3), (.03, .36), (.035, .5), (.025, .7), (.008, .85)], 32 if m.hi else 8, flute=8 if m.hi else 0, fd=.15)
            m.cyl(0, .55, 0, .036, .02, 12, caps='')
        return
    # canopy built open; closing folds it down the shaft
    R = .5; top = .85
    m.meta['open'] = 1
    with m.part('canopy', (0, 0, top), scale=(.08, .08, 1.9), inv=1):
        with m.at(0, 0, top):
            a = np.linspace(0, TAU, n * 4 + 1); G = []
            for t in np.linspace(.02, 1, 7):
                sag = np.sin((a / TAU * n % 1) * PI)
                r = R * t * (1 - .06 * sag * t); z = -.22 * t ** 1.6 - .01 * sag * t
                G.append(np.c_[r * np.cos(a), r * np.sin(a), z])
            m('*cloth#1c1c22'); m.grid(G, (0, 0, 1), both=True)
            m('steel#2a2a2a')
            for i in range(n):
                q = i / n * TAU; m.tube([(R * t * math.cos(q), R * t * math.sin(q), -.22 * t ** 1.6 - .006) for t in np.linspace(.03, 1.02, 6)], .004, 4)


@held('key', 'flat', size=.15, sfx='keys')
def key(m):
    """A hotel key on its fob."""
    m('*brass#c0a050')
    m.ring(0, 0, 0, .011, .003, 16, 5)
    m.rod((0, 0, .012), (0, 0, .075), .003, 8)
    m.box(.002, -.0015, .058, .014, .0015, .072, b=0); m.box(.002, -.0015, .05, .01, .0015, .055, b=0)
    m('steel'); m.ring(0, 0, -.016, .009, .0012, 12, 3)
    with m.at(0, 0, -.06):
        m('bakelite#8a1c18'); m.exty([(0, .036), (.022, .01), (.02, -.035), (-.02, -.035), (-.022, .01)], -.003, .003, b=.001)
        with m.at(R=FLAT): m.pic('fob', 0, .003, .008, .03, .045, 't', 'inlay', lift=.0003)


# ------------------------------------------------------------------ paper
@held('postcard', 'flat', 'paper', .15, sfx='paper')
def postcard(m): cardstock(m, 'postcard', .14, .093, .0006, 'postback', 'gloss')


@held('card', 'flat', 'paper', .1, v=('plain', 'licence'), sfx='paper')
def card(m):
    if m.v == 'licence': cardstock(m, 'idcard', .1, .07, .0005)
    else: cardstock(m, 'card', .095, .056, .0005)


@held('photo', 'flat', 'paper', .15, v=('plain', 'wedding', 'couple', 'man', 'family'), sfx='paper')
def photo(m): cardstock(m, {'plain': 'ph_woman', 'wedding': 'ph_wed', 'couple': 'ph_couple', 'man': 'ph_man', 'family': 'ph_fam'}[m.v], .1, .125, .0004, surf='gloss')


@held('papers', 'flat', 'paper', .3, v=('plain', 'letter', 'form', 'print', 'news', 'drawing', 'folder', 'music'), sfx='paper')
def papers(m):
    t = {'plain': 'typed', 'letter': 'letter', 'form': 'form', 'print': 'fingerprint', 'news': 'news', 'drawing': 'drawing', 'folder': 'folder', 'music': 'music'}[m.v]
    w, d = (.3, .375) if m.v == 'news' else (.23, .3) if m.v == 'folder' else (.21, .27)
    with flat(m, d):
        if m.v in ('plain', 'form', 'folder'):
            for i in (1, 2): m.sheet('form' if i == 1 else 'typed', .006 * i, -.004 * i, .004 * i, w, d, .05 * i * (1 if i == 1 else -1), .003)
        m.sheet(t, 0, 0, 0, w, d, 0, .006)


@held('map', 'flat', 'paper', .5, sfx='paper')
def citymap(m):
    w, d = .5, .4
    with flat(m, d):
        u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 5))
        Y = .012 * np.abs(((u * 4) % 1) - .5) * 2 + .006 * np.abs(v - .5)
        G = np.stack([(u - .5) * w, Y, (.5 - v) * d], -1)
        m('print'); m.grid(G, (0, 1, 0), tile='citymap'); m('paper#c8bc9c'); m.grid(G - [0, .0006, 0], (0, -1, 0))


def tome(m, w, d, t, c, cover=None, page='bookpage', left=(0, 0, .5, 1), right=(.5, 0, 1, 1)):
    """A book whose cover swings open about its spine."""
    with flat(m, d, t):
        x0 = -w / 2; b = max(.0015, t * .1)
        m('*leather', c); m.box(x0, 0, -d / 2, w / 2, b, d / 2, b=0); m.box(x0 - b, 0, -d / 2, x0 + .001, t, d / 2, b=b * .8)
        m('pages'); m.box(x0, b, -d / 2 + .003, w / 2 - .003, t - b, d / 2 - .003, b=0)
        m.pic(page, 0, t - b, 0, w - .006, d - .008, 't', sub=right, lift=.0003)
        with m.part('cover', (x0, t - b, 0), rot=(0, 0, 3.0), solo=1):
            m('*leather', c); m.box(x0, t - b + .0006, -d / 2, w / 2, t, d / 2, b=0)
            m.pic(page, 0, t - b + .0006, 0, w - .006, d - .008, 'd', sub=left, lift=.0002, rot=2)
            if cover: m.pic(cover, 0, t, 0, w * .97, d * .97, 't', 'inlay', lift=.0003)
            else:
                m('brass#b08c46')
                with m.face('t', 0, t, 0): m.frame(-w / 2 + .012, -d / 2 + .012, w / 2 - .012, d / 2 - .012, 0, .0006, .003, b=0, skip='b')


@held('book', 'flat', 'paper', .3, v=('plain', 'tome', 'ledger', 'novel'), sfx='page')
def book(m):
    """The default is the child's guidebook. `open` turns back the cover."""
    if m.v == 'plain':
        with flat(m, .21, .02): guidebook_(m)
    elif m.v == 'tome': tome(m, .17, .24, .045, '#6a1c18', 'cover')
    elif m.v == 'ledger': tome(m, .22, .3, .04, '#1f3326', None, 'ledger')
    else: tome(m, .13, .19, .025, '#23304a')


@held('notebook', 'flat', 'paper', .2, sfx='page')
def notebook(m):
    tome(m, .09, .14, .014, '#1c1a18', None, 'letter', (0, 0, 1, .6), (0, .4, 1, 1))
    with flat(m, .14, .014):
        m('paint#c8a030'); m.rod((.052, .007, -.06), (.052, .007, .05), .0035, 6); m('oak#c8a878'); m.rod((.052, .007, .05), (.052, .007, .065), .0035, 6, .0005)


@held('clipboard', 'flat', 'wood', .35)
def clipboard(m):
    w, d = .23, .32
    with flat(m, d, .005):
        m('*wood#7a5a3a'); m.exty(rrect(w, d, .012, 2), 0, .004, b=.001)
        m('pages'); m.box(-.1, .004, -.13, .1, .008, .15, b=0)
        m.sheet('form', 0, .008, .01, .2, .27, 0, .002)
        m('chrome#a0a0a0'); m.box(-.05, .008, -.15, .05, .016, -.115, b=.003); m.rod((-.05, .016, -.14), (.05, .016, -.14), .005, 8)
        m.tube([(-.02, .016, -.15), (-.015, .02, -.165), (.015, .02, -.165), (.02, .016, -.15)], .002, 4)


@held('wallet', 'flat', 'cloth', .2)
def wallet(m):
    """`open` unfolds it to show the licence and some notes."""
    w, d, t = .11, .09, .008
    with flat(m, d, t * 2):
        x0 = -w / 2
        m('*leather#3e2416'); m.box(x0, 0, -d / 2, w / 2, t, d / 2, b=.003)
        m.pic('idcard', .004, t, 0, .085, .06, 't', 'gloss', lift=.0004)
        m('leather#2e1a10'); m.box(x0 + .004, t, .012, w / 2 - .004, t + .0015, d / 2 - .004, b=0)
        m.pic('money', .01, t * .5, -d / 2 - .004, .08, .03, 't', sub=(0, .5, 1, 1))
        with m.part('flap', (x0, t + .002, 0), rot=(0, 0, 3.0), solo=1):
            m('*leather#3e2416'); m.box(x0, t + .002, -d / 2, w / 2, t * 2 + .002, d / 2, b=.003)
            m.pic('money', .004, t + .002, -.012, .09, .045, 'd', lift=.0004, rot=2)
            m.pic('ph_woman', .02, t + .002, .022, .03, .036, 'd', 'gloss', lift=.0006, rot=2)


# ------------------------------------------------------------------ carried
@held('suitcase', 'hang', 'wood', .65, v=('plain', 'brown'))
def suitcase(m):
    with m.at(.03, -.444, 0, ry=H): suitcase_(m, True, 'kh' if m.v == 'plain' else 'plain')


@held('doctorBag', 'hang', 'cloth', .45)
def doctorBag(m):
    with m.at(0, -.292, 0, ry=H): doctorbag_(m)


def briefcase_(m, live=True, c='#4a2a18'):
    w, h, d = .42, .3, .1
    m('*leather', c); m.box(-w / 2, 0, -d / 2, w / 2, h, d / 2 - .02, b=.012, seg=2)
    m('leather', rgb(c) * .7); m.tube(spline([(-.06, h, 0), (-.05, h + .035, 0), (0, h + .04, 0), (.05, h + .035, 0), (.06, h, 0)], 4), .009, 6)
    m('brass')
    for s in (-1, 1): m.cb(s * .062, h, 0, .02, .008, .02)
    with moving(m, live, 'flap', (0, h, d / 2 - .02), rot=(-1.6, 0, 0)):
        m('*leather', c); m.ext([(-w / 2, h), (-w / 2, h * .45), (-w / 2 + .04, h * .35), (w / 2 - .04, h * .35), (w / 2, h * .45), (w / 2, h)], d / 2 - .02, d / 2 - .008, b=.004)
        m.box(-w / 2, h - .01, -d / 2 + .01, w / 2, h + .004, d / 2 - .01, b=.004)
        for s in (-1, 1):
            m('leather', rgb(c) * .7); m.box(s * .12 - .015, h * .2, d / 2 - .008, s * .12 + .015, h, d / 2 - .003, b=0)
            m('brass'); m.frame(s * .12 - .02, h * .36, s * .12 + .02, h * .36 + .035, d / 2 - .006, d / 2, .006, b=0)
    m('*leather', c); m.box(-w / 2 + .005, .005, d / 2 - .025, w / 2 - .005, h * .5, d / 2 - .015, b=.004)


@held('briefcase', 'hang', 'cloth', .42)
def briefcase(m):
    with m.at(0, -.34, 0, ry=H): briefcase_(m)


# ------------------------------------------------------------------ in the hand
@held('cup', 'up', 'ceramic', .12, v=('plain', 'mug', 'glass'))
def cup(m):
    """Held round its body, handle toward -X."""
    if m.v == 'glass':
        with m.at(0, -.045, 0):
            m('glass'); m.lathe([(0, 0), (.032, 0), (.038, .095)], 16); m('dark#5a2a08'); m.cyl(0, .01, 0, .03, .04, 14, .032, caps='t')
        return
    with m.at(0, -.045, 0, ry=PI): cup_(m, 'mug' if m.v == 'mug' else 'plain', saucer=False)


@held('bottle', 'up', 'glass', .3, v=('plain', 'wine'))
def bottle(m):
    with m.at(0, -.1, 0):
        if m.v == 'wine': bottle2(m, 0, '#14200f', 'lab_wine', .3, .038)
        else: bottle2(m, 1, '#4a2408', 'lab_whisky', .28, .04)


@held('teddy', 'up', 'cloth', .3)
def teddy(m):
    with m.at(0, -.11, .03): teddy_(m)


@held('accordion', 'up', 'wood', .45)
def accordion(m):
    """Origin at the middle of the back, where it rests against the chest. `open` works the bellows."""
    with m.at(0, -.21, .12): accordion_(m)
    m.meta['open'] = .4


@held('cigarette', 'point', 'paper', .1)
def cigarette(m):
    with m.at(rx=H):
        m('paper#c08850'); m.cyl(0, -.015, 0, .004, .02, 8)
        m('paper#ece8e0'); m.cyl(0, .005, 0, .004, .05, 8, caps='')
        m('matte#3a3430'); m.cyl(0, .051, 0, .0041, .003, 8, caps='')
        m('fluid#c02808'); m.lathe([(.0043, .053), (.0043, .056), (.0036, .06), (0, .062)], 8)
    m.meta['flicker'] = .8; m.anchor('tip', (0, 0, .06)); m.meta['fx'] = [dict(name='smoke', pos=[0, 0, .06], size=.05)]


@held('phone', 'point', 'metal', .25, sfx='phonePick')
def phone(m):
    """The receiver: earpiece toward +Z, both cups opening toward -Y."""
    with m.at(0, -.012, 0, ry=-H): handset(m)
    m('cloth#2a2420'); m.coil((0, -.03, -.1), (0, -.25, -.16), .007, .0025, 22, 4, 6)
