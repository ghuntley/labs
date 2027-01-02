"""Inside Eagle 5: a lived-in 1970s motorhome that happens to fly."""
from kit2 import *

X, H, Z0, ZC, ZD = 1.65, 2.5, -5.3, 1.6, 4.85
BEIGE = M_('plaster', '#b0a088', .8, wear=0, grime=.3, tile=2)
BEIGE2 = paint('#a89878', .6, wear=.15, grime=.3)
CREAM = paint('#d8ccb0', .45, wear=.2, grime=.3)
SHAG = soft('carpet', '#6e4a2e', tile=.7, grime=.3)
VINYL = hide('#5e3a2a', rough=.5)
CORD = soft('cloth', '#8a6a50', tile=.3)
WOOD = woodm('#8a5c34', 'panelwood', tile=1.6)
TRIM = woodm('#6a4428', 'walnut', tile=1)
DASH = hide('#4a3426', rough=.6)
ALU = steel('#b8b8b4', .35)
DRAPE = soft('cloth', '#c8b898', tile=.5)
PAD = hide('#b8a484', rough=.6)
WARM = '#ffdcb4'


def shell_(m):
    with m.shell():
        # floor with the belly hatch and the reserve tank cut out
        hz0, hz1, tz0, tz1 = -1.05, -.15, .2, .6
        m.floor(SHAG, -X, Z0, X, hz0); m.floor(SHAG, -X, hz0, -.45, hz1); m.floor(SHAG, .45, hz0, X, hz1)
        m.floor(SHAG, -X, hz1, X, tz0); m.floor(SHAG, -X, tz0, -.2, tz1); m.floor(SHAG, .2, tz0, X, tz1)
        m.floor(SHAG, -X, tz1, X, ZC); m.floor(soft('carpet', '#5a3c26', tile=.6), -X, ZC, X, ZD)
        m.ceil(BEIGE2, -X, Z0, X, 4.6, H)
        # side walls. +x: galley and bunk windows, cab window. -x: door, bunk window, cab window.
        east = [(-1.2, -.1, 1.2, 1.7), (-4.4, -2.9, 1.15, 1.7), (2.7, 3.95, 1.1, 1.9)]
        west = [(.15, 1.05, 0, 2.0), (-3.8, -2.0, 1.15, 1.7), (2.7, 3.95, 1.1, 1.9)]
        m.wall(BEIGE, (X, Z0), (X, 4.1), 0, H, [(a - Z0, b - Z0, c, d) for a, b, c, d in east])
        m.wall(BEIGE, (-X, 4.1), (-X, Z0), 0, H, [(4.1 - b, 4.1 - a, c, d) for a, b, c, d in west])
        m.wall(BEIGE, (-X, Z0), (X, Z0), 0, H, [(X - .5, X + .5, 1.25, 1.8)])
        for s, hs in ((1, east), (-1, west)):
            for a, b, c, d in hs:
                if c > 0: window(m, (s * X, (c + d) / 2, (a + b) / 2), b - a, d - c, (-s, 0, 0), .12, .05, .1, ALU, BEIGE)
            # angled cheeks beside the windscreen, with a triangular light
            p0, p1 = np.array([s * X, 0, 4.1]), np.array([s * 1.35, 0, ZD])
            q1 = np.array([s * 1.3, 0, 4.6])
            def Q(mt, a, b, c, d):
                g = facing(g_quad(a, b, c, d), (-s, 0, -.3)); m.add(g, mt)
            Q(BEIGE2, p0, p1, p1 + (0, 1.0, 0), p0 + (0, 1.0, 0))
            Q(BEIGE2, p0 + (0, 1.95, 0), q1 + (0, 1.95, 0), q1 + (0, H, 0), p0 + (0, H, 0))
            m.beam(BEIGE2, p0, p0 + (0, H, 0), .1, .1); m.beam(BEIGE2, p1 + (0, 1, 0), q1 + (0, 1.95, 0), .1, .12)
            m.beam(BEIGE2, p0 + (0, 1.0, 0), p1 + (0, 1.0, 0), .1, .08); m.beam(BEIGE2, p0 + (0, 1.95, 0), q1 + (0, 1.95, 0), .1, .08)
            # coving
            m.beam(TRIM, (s * (X - .06), H - .06, Z0), (s * (X - .06), H - .06, ZC), .16, .16)
            m.box(TRIM, (s * (X - .02), .05, (Z0 + 0) / 2), (.04, .1, -Z0))
        # windscreen surround, one-sided so a lens outside still sees in
        m.face(BEIGE2, (1.35, 0, ZD), (-1.35, 0, ZD), (-1.35, 1.0, ZD), (1.35, 1.0, ZD))
        m.face(BEIGE2, (1.3, 1.95, 4.6), (-1.3, 1.95, 4.6), (-1.3, H, 4.6), (1.3, H, 4.6))
        m.face(paint('#3a3028', .8, wear=0), (.025, 1.0, ZD - .01), (-.025, 1.0, ZD - .01), (-.025, 1.95, 4.59), (.025, 1.95, 4.59))
        window(m, (0, 1.525, Z0), 1.0, .55, (0, 0, 1), .12, .05, .1, ALU, BEIGE)
        for z in np.arange(Z0 + .6, ZC, 1.2): m.box(TRIM, (0, H - .02, z), (2 * X, .04, .06))


def cab(m, L):
    for k in ('pilot', 'copilot'):
        with m.onmark(L['marks'][k]): captain(m, VINYL, CORD)
        x, _, z, _ = L['marks'][k]; m.blob(x, z, .45, .45, .5)
    # dashboard: a deep moulded shelf
    prof = [(4.15, 0), (ZD, 0), (ZD, 1.02), (4.3, 1.08), (4.0, 1.06), (3.92, .98), (3.92, .6), (4.15, .55)]
    m.profile(DASH, prof, .25, 1.5, b=.02)
    # copilot side leaves a recess for the glovebox
    m.profile(DASH, prof, -1.5, -.95, b=.02); m.profile(DASH, prof, -.49, -.25, b=.02)
    m.profile(DASH, [(4.15, 0), (ZD, 0), (ZD, 1.02), (4.3, 1.08), (4.0, 1.06), (3.92, .98), (3.92, .84), (4.15, .84)], -.95, -.49)
    m.profile(DASH, [(4.15, 0), (ZD, 0), (ZD, .6), (3.92, .6), (4.15, .55)], -.95, -.49)
    m.bx(DARK, -.95, .6, 4.15, -.49, .84, 4.2); m.bx(BEIGE2, -.95, .595, 3.93, -.49, .605, 4.15)
    for s in (-1, 1): m.bx(TRIM, min(s * .25, s * 1.5), .86, 3.905, max(s * .25, s * 1.5), .97, 3.925)
    with m.part('glovebox', (-.72, .61, 3.92), solo=True):
        m.box(BEIGE2, (-.72, .725, 3.925), (.44, .22, .02), .008); m.box(CHROME, (-.72, .79, 3.91), (.08, .04, .015))
        m.label('glove', (-.72, .7, 3.912), .3, .06, (0, 0, -1))
    with m.part('flask', (-.72, .605, 4.03), solo=True):
        m.lathe(glow('#ffc040', 3, chan=6), [(0, 0), (.045, 0), (.05, .1), (.025, .14), (.025, .17), (0, .17)], 12, (-.72, .605, 4.03))
        m.cyl(BLACK, (-.72, .77, 4.03), .03, .03, 10); m.lamp((-.72, .7, 3.98), '#ffb030', .25, 6, k=.8, soft=1)
    papers(m, (-.85, .61, 4.04), 2, 4, .02)
    # instrument binnacle and wheel
    m.taper(DASH, (.68, 1.04, 4.15), (.62, .14, .3), (.9, .7), (0, .03), .02)
    for i, dx in enumerate((-.18, 0, .18)): gauge(m, (.68 + dx, .915, 3.9), .045, i, (0, 0, -1))
    m.box(DARK, (.68, 1.11, 4.0), (.4, .09, .03)); m.screen('auto', (.68, 1.11, 3.982), .36, .07, (0, 0, -1))
    wheel(m, (.68, .82, 3.62), .19, 28)
    buttons(m, (1.25, .915, 3.9), 6, 1, .06, .035, (0, 0, -1), (0, 1, 0), 3)
    buttons(m, (-1.25, .915, 3.9), 6, 1, .06, .035, (0, 0, -1), (0, 1, 0), 5)
    # centre console between the seats
    m.profile(BEIGE2.k(.8), [(3.2, 0), (4.4, 0), (4.4, 1.0), (4.1, 1.08), (4.05, 1.08), (3.85, .72), (3.3, .7), (3.2, .62)], -.2, .2, b=.02)
    up = unit((0, .36, .2)); n = (0, up[2], -up[1])
    c = np.array([0, .9, 3.95]) + np.array(n) * .006
    m.rect(DARK, c + up * .05, .3, .2, n, up); m.screen('nav', c + up * .05 + np.array(n) * .004, .28, .18, n, up)
    buttons(m, c - up * .13, 5, 1, .06, .035, n, up, 8)
    m.rect(paint('#8a8070', .5), (0, .712, 3.58), .34, .5, (0, 1, 0), (0, 0, 1))
    toggles(m, (0, .715, 3.75), .3, 5, seed=2)
    m.label('switches', (0, .716, 3.68), .3, .05, (0, 1, 0), (0, 0, 1))
    m.box(DARK, (0, .715, 3.45), (.04, .01, .2))
    m.label('secret', (.11, .716, 3.45), .2, .07, (0, 1, 0), (1, 0, 0))
    with m.part('lever', (0, .7, 3.45), solo=True):
        m.rod(CHROME, (0, .7, 3.45), (0, .95, 3.45), .012); m.ball(gloss('#d01810'), (0, .97, 3.45), .035, n=12)
    for i in range(3): m.rod(CHROME, (-.12 + i * .04, .71, 3.36), (-.12 + i * .04, .8, 3.38), .006); m.ball(BLACK, (-.12 + i * .04, .81, 3.38), .016, n=6)
    # clutter on the dash
    can(m, (1.2, 1.07, 4.3)); can(m, (-1.3, 1.07, 4.4), '#3070c0'); mug(m, (1.35, 1.07, 4.2), '#c8a060')
    papers(m, (-.5, 1.08, 4.4), 3, 7, .1)
    m.cyl(BLACK, (-1.0, 1.07, 4.3), .04, .02, 8)
    with m.part('bobble', (-1.0, 1.09, 4.3), solo=True):
        m.cyl(paint('#c8a070'), (-1.0, 1.09, 4.3), .025, .07, 8); m.ball(paint('#d8a878', .6), (-1.0, 1.2, 4.3), .045, n=10)
        for s in (-1, 1): m.ball(paint('#a87848', .8), (-1.0 + s * .04, 1.24, 4.3), .02, (1, 1.5, .5), 6)
    # overhead console with the television
    with m.at((0, 2.12, 4.25), (14, 180, 0)):
        m.box(BEIGE2, (0, .05, -.2), (.95, .62, .4), .03)
        m.ring(paint('#c8bca4', .4), rrect(.9, .58, .06), rrect(.62, .42, .05, cx=-.08), .04, (0, 0, -.01), b=.01)
        m.rect(DARK, (-.08, 0, .005), .64, .44); m.screen('main', (-.08, 0, .012), .62, .42)
        buttons(m, (.34, .02, .03), 2, 6, .05, .03, (0, 0, 1), (0, 1, 0), 11)
        for s in (-1, 1):
            m.box(BEIGE2, (s * .95, .12, -.2), (.9, .3, .4), .02)
            buttons(m, (s * .95, .12, .005), 10, 2, .07, .035, (0, 0, 1), (0, 1, 0), 20 + s)
        m.box(BEIGE2, (0, .5, -.25), (2.8, .4, .5))
    # fuzzy dice
    with m.part('dice', (.55, 1.98, 4.35), solo=True):
        for s, l in ((-1, .22), (1, .27)):
            m.rod(paint('#eeeeee'), (.55, 1.98, 4.35), (.55 + s * .04, 1.98 - l, 4.35), .003, n=3)
            m.soft(soft('carpet', '#c02030', tile=.1), (.55 + s * .04, 1.98 - l - .03, 4.35), (.07, .07, .07), .015, (10, 30 * s, 10))
    # targeting scope
    m.box(GREY3, (-1.0, H - .04, 3.6), (.3, .08, .3))
    with m.part('scope', (-1.0, 1.36, 3.6), solo=True):
        x, y, z = -1.0, 1.36, 3.6
        m.cyl(BLACK, (x, y + .08, z), .04, 1.4, 10)
        m.taper(rubber('#202024', .5), (x, y - .08, z), (.3, .18, .16), (.6, .8), b=.01)
        m.box(BLACK, (x, y - .01, z - .1), (.2, .09, .06), .02)
        m.rect(glow('#40ff80', 2, chan=5), (x, y - .01, z - .132), .16, .06, (0, 0, -1))
        for s in (-1, 1): m.rod(BLACK, (x + s * .15, y, z), (x + s * .24, y - .02, z - .03), .015); m.rod(BLACK, (x + s * .24, y - .02, z - .03), (x + s * .25, y - .14, z - .05), .02)
        m.ball(glow('#ff2010', 3, chan=5), (x + .08, y + .06, z - .08), .012, n=6)
    # side panels in the cab
    for s in (-1, 1):
        with onwall(m, (s * X, 0, 3.1), (-s, 0, 0)):
            m.box(VINYL, (0, .75, .05), (1.6, .08, .12), .02)
            m.box(BEIGE2, (0, .45, .02), (1.8, .6, .04))
            buttons(m, (.3 * s, .82, .06), 6, 1, .06, .03, (0, 1, 0), (0, 0, -1), 30 + s)
    m.light((0, 1.3, 4.6), '#8aa8ff', .7, 3.5, ch=7, pri=2)
    m.light((0, 1.9, 3.9), '#a0c0ff', .5, 2.5, ch=3)
    m.light((0, 2.2, 2.6), WARM, .9, 4, real=5, range=7, pri=3)
    m.light((0, 1.9, 4.0), WARM, .3, 3, real=2.5, range=5)
    dome(m, (0, H, 2.7), .1, WARM)
    for s in (-1, 1): m.beam(BEIGE2, (s * X, 1.1, 3.2), (s * X, 1.9, 3.35), .06, .06)


def partition(m):
    for s in (-1, 1):
        a, b = sorted((s * .95, s * X))
        m.bx(BEIGE2, a, 0, ZC - .05, b, H, ZC + .05)
        m.box(TRIM, (s * .95, 1.05, ZC), (.06, 2.1, .14))
        # light panels behind the pilots
        with onwall(m, (s * 1.3, 0, ZC + .05), (0, 0, 1)):
            m.box(GREY3, (0, 1.95, .01), (.5, .16, .03)); buttons(m, (0, 1.95, .03), 6, 1, .075, .04, (0, 0, 1), (0, 1, 0), 40 + s)
            m.box(GREY3, (.1 * s, 1.5, .01), (.16, .55, .03)); buttons(m, (.1 * s, 1.5, .03), 1, 7, .07, .04, (0, 0, 1), (0, 1, 0), 50 + s)
            m.box(GREY3, (-.14 * s, 1.55, .01), (.24, .3, .03)); buttons(m, (-.14 * s, 1.55, .03), 3, 4, .065, .035, (0, 0, 1), (0, 1, 0), 60 + s)
        with m.part('curtainL' if s > 0 else 'curtainR', (s * .95, 0, ZC), solo=True):
            m.drape(DRAPE, (s * .95, ZC + .02), (s * .62, ZC + .02), .05, 2.12, 6, .05, .3)
    m.bx(BEIGE2, -.95, 2.1, ZC - .05, .95, H, ZC + .05)
    m.rod(CHROME, (-.95, 2.12, ZC + .02), (.95, 2.12, ZC + .02), .012)
    m.label('home', (0, 2.3, ZC + .055), 1.1, .22)
    m.label('mind', (0, 2.3, ZC - .055), 1.0, .2, (0, 0, -1))


def galley(m):
    with m.place((X, 0, -.55), -90):
        # local x runs toward +z
        cupboards(m, 2.3, .86, .58, CREAM, 4, .04, CHROME, paint('#c8a868', .35, wear=.2), inset=paint('#c8bca0', .5, wear=.1))
        m.box(TRIM, (0, .03, .25), (2.3, .06, .5))
        m.rect(M_('tiles', '#d8b878', .3, tile=.6), (0, 1.05, .005), 2.3, .26)
        # sink
        m.box(ALU, (-.1, .925, .3), (.5, .01, .38), .005); m.box(steel('#707478', .3), (-.1, .93, .3), (.42, .01, .3))
        m.pipe(CHROME, [(-.1, .92, .08), (-.1, 1.12, .08), (-.1, 1.12, .22), (-.1, 1.07, .22)], .012)
        plate(m, (-.15, .935, .3), .1, n=3); mug(m, (.02, .935, .32), '#d08030')
        # stove
        m.box(BLACK, (.7, .925, .3), (.55, .012, .42))
        for dx in (-.13, .13):
            for dz in (-.1, .1): m.torus(IRON, (.7 + dx, .935, .3 + dz), .06, .01, 12, 4)
        m.lathe(ALU, [(0, 0), (.1, 0), (.1, .1), (.09, .1), (.09, .08), (0, .08)], 14, (.57, .94, .4))
        m.rod(BLACK, (.67, 1.02, .4), (.85, 1.04, .45), .012)
        m.cyl(paint('#c8a040', .6), (.57, 1.02, .4), .09, .005, 12)
        for i in range(4): m.cyl(BLACK, (.52 + i * .12, .8, .59), .02, .03, 8, axis='z')
        m.box(ALU, (.7, .45, .595), (.5, .5, .02)); m.rect(glass('#100c08'), (.7, .42, .61), .36, .26); m.rod(CHROME, (.5, .66, .64), (.9, .66, .64), .012)
        m.drape(full('gingham', tile=.3, kind='soft'), (.6, .65), (.8, .65), .4, .67, 3, .01)
        # counter clutter
        with m.at((-.8, .92, .25)):
            m.cyl(gloss('#2a5aa0', .3), (0, 0, 0), .11, .2, 16); m.cyl(CHROME, (0, .2, 0), .115, .03, 16)
            m.label('biscuits', (0, .1, .112), .16, .12)
        carton(m, (-.52, .92, .15), (.2, .3, .08), '#e8b020', 'cereal', 15)
        for i, c in enumerate(('#b01830', '#c01840', '#d06010')): jar(m, (.25 + (i % 2) * .1, .92 + (i // 2) * .14, .12 + (i % 2) * .02), c)
        bottle(m, (-1.02, .92, .12), '#6a3010'); can(m, (-.55, .92, .42)); can(m, (-.45, .92, .45), '#e0c020')
        mug(m, (1.05, .92, .4), '#f0f0f0')
        # overhead lockers
        cupboards(m, 2.3, .5, .36, CREAM, 4, 1.85, CHROME, inset=paint('#c8bca0', .5, wear=.1))
        m.rect(lamp(WARM, 2.5), (0, 1.845, .2), 1.8, .05, (0, -1, 0), (0, 0, 1))
        curtains(m, (-.1, 1.45, 0), 1.1, .5, (0, 0, 1), full('gingham', tile=.25, kind='soft'), .25)
        m.label('dishes', (.85, 1.45, .01), .4, .3); m.label('note', (-.92, 1.5, .01), .16, .2, v=1); m.label('note', (-.9, 1.3, .012), .14, .14, v=2)
        m.light((-.9, 1.7, .5), WARM, .8, 2.5, (.9, 1.7, .5))
    # fridge
    with m.place((X, 0, .95), -90):
        m.box(gloss('#b89a50', .35), (0, .95, .3), (.66, 1.9, .6), .04)
        m.box(DARK, (0, 1.35, .601), (.6, .012, .005))
        for y in (1.1, 1.55): m.box(CHROME, (.25, y, .62), (.03, .25, .04), .01)
        m.label('iou', (-.08, 1.6, .605), .3, .36); m.label('photo', (-.1, 1.05, .605), .26, .2); m.label('note', (.05, .8, .606), .15, .18, v=0)
        m.cyl(gloss('#c02020'), (-.08, 1.79, .6), .02, .02, 8, axis='z')
        cupboards(m, .68, .45, .5, CREAM, 1, 1.95)


def lounge(m, L):
    # bunks
    with m.place((-X, 0, -2.9), 90):
        bench(m, 2.8, soft('velvet', '#7e5a3c', tile=.5), WOOD, .62, 4)
        m.soft(full('retro', tile=.4, kind='soft', rough=.9), (1.2, .62, .28), (.4, .36, .14), .06, (-15, 20, 8), .03)
        m.soft(soft('cloth', '#6a7a3a'), (.35, .62, .28), (.4, .36, .14), .06, (-15, -20, -6), .03)
        curtains(m, (0, 1.425, 0), 1.8, .55, (0, 0, 1), DRAPE, .2)
        cupboards(m, 2.8, .42, .36, WOOD, 4, 1.95, BRASS)
    with m.place((X, 0, -3.65), -90):
        bench(m, 2.4, soft('velvet', '#7e5a3c', tile=.5), WOOD, .62, 3)
        m.soft(soft('cloth', '#a83a28'), (-.95, .62, .28), (.4, .36, .14), .06, (-15, 20, 8), .03)
        curtains(m, (0, 1.425, 0), 1.5, .55, (0, 0, 1), DRAPE, .2)
        cupboards(m, 2.4, .42, .36, WOOD, 4, 1.95, BRASS)
    # wall between galley and bunk: poster and sconce
    picture(m, 'poster1', (X, 1.45, -2.08), .5, .7, (-1, 0, 0), TRIM, .03)
    # workbench opposite the galley
    with m.place((-X, 0, -.8), 90):
        cupboards(m, 1.2, .82, .48, WOOD, 2, 0, BRASS, TRIM)
        carton(m, (-.35, .86, .2), (.22, .3, .1), '#3060a0', 'chow', -10)
        m.box(paint('#b02018', .4, wear=.6), (.25, .95, .25), (.45, .18, .22), .01); m.rod(CHROME, (.15, 1.07, .25), (.35, 1.07, .25), .012)
        for i in range(3): jar(m, (-.05 + i * .0, .86 + 0 * i, .1 + i * .12), '#b01830')
        m.label('jamnote', (.25, 1.3, .01), .4, .28)
        clock(m, (-.3, 1.75, 0), .14)
        extinguisher(m, (.45, 1.6, 0))
    # entry door
    with onwall(m, (-X, 0, .6), (1, 0, 0)):
        m.framebox(TRIM, (0, 1.0, -.05), .9, 2.0, .07, .1)
        m.box(ALU, (0, .01, -.05), (.9, .03, .2))
    with m.part('door', (-X - .04, 0, 1.05), solo=True):
        with onwall(m, (-X - .04, 0, .6), (1, 0, 0)):
            m.ring(BEIGE2, rrect(.88, 1.98, .04, cy=1.0), rrect(.4, .5, .1, cy=1.5), .05, (0, 0, -.03), b=.01)
            m.ring(ALU, rrect(.46, .56, .12, cy=1.5), rrect(.4, .5, .1, cy=1.5), .07, (0, 0, -.04))
            for i in range(5): m.soft(PAD, (0, .2 + i * .22, .03), (.74, .2, .04), .02)
            m.box(CHROME, (.33, 1.0, .06), (.12, .03, .04))
            m.label('airlock', (0, 1.12, .06), .5, .14)
    # coats beside the door
    garment(m, (-X, 1.85, -.02), (1, 0, 0), soft('cloth', '#2a3450'), .85, .36, 1)
    garment(m, (-X, 1.85, 1.32), (1, 0, 0), soft('cloth', '#7a90b8'), .8, .36, 2)
    # rear wall
    with onwall(m, (0, 0, Z0), (0, 0, 1)):
        m.ring(PAD, rrect(1.5, 1.0, .3, cy=1.525), rrect(1.1, .65, .15, cy=1.525), .06, b=.02)
        curtains(m, (0, 1.525, .06), 1.0, .55, (0, 0, 1), soft('velvet', '#8a4a28'), .25)
        # pegboard with tools
        m.box(paint('#d8d0c0', .7, wear=0), (-1.15, 1.5, .01), (.8, 1.0, .02)); m.label('peg', (-1.15, 1.5, .022), .78, .98)
        for i in range(5): wrench(m, (-1.3, 1.85 - i * .1, .025), .3 - i * .03, 0)
        coil(m, (-.92, 1.85, .03), (0, 0, 1), .12); coil(m, (-.95, 1.4, .03), (0, 0, 1), .1, rubber('#8a4a20'))
        m.rod(TRIM, (-1.35, 1.1, .05), (-1.35, 1.38, .05), .015); m.box(IRON, (-1.35, 1.39, .05), (.12, .04, .04))
        garment(m, (-1.2, 1.3, .03), (0, 0, 1), soft('carpet', '#a87848', tile=.3), .6, .25, 5)
        picture(m, 'poster2', (1.15, 1.55, 0), .55, .75, (0, 0, 1), TRIM, .03)
        m.box(WOOD, (0, .4, .2), (3.3, .8, .4)); m.box(TRIM, (0, .82, .21), (3.3, .04, .44), .01)
        # hi-fi and odds on the shelf
        m.box(ALU, (0, .92, .2), (.6, .16, .3), .01); m.rect(glow('#ffb040', 1.5, chan=2), (-.1, .94, .352), .25, .04)
        for i in range(3): m.cyl(BLACK, (.1 + i * .07, .92, .35), .02, .02, 8, axis='z')
        for s in (-1, 1): m.box(TRIM, (s * .5, 1.0, .18), (.24, .32, .24), .01); m.cyl(BLACK, (s * .5, .97, .3), .08, .01, 12, axis='z')
        for i in range(6): book(m, (-1.2 + (i % 2) * .02, .84 + i * .04, .2), ['#7a2020', '#20507a', '#c8a020'][i % 3], i * 13)
        m.box(BLACK, (1.1, .95, .2), (.4, .22, .25), .02)
        for i in range(3): can(m, (.75 + i * .08, .84, .3), ['#c03020', '#e0e0e0', '#30a050'][i])
        # dog bowl
    m.lathe(CHROME, [(.14, 0), (.11, .08), (.1, .08), (.09, .03), (0, .03)], 14, (-.75, 0, -4.65))
    m.cyl(soft('carpet', '#6a4020', tile=.1), (-.75, .03, -4.65), .095, .03, 10)
    # laundry basket
    m.lathe(M_('planks', '#b08850', .8, tile=.3), [(0, 0), (.2, 0), (.25, .4), (.23, .4), (.2, .05)], 14, (.75, 0, -4.62))
    heap(m, (.75, .36, -4.62), .22, .15, [soft('cloth', c) for c in ('#b03028', '#e0dcd0', '#405880', '#8a7a50')], 6, 3)
    # clothes line across the back corner
    a, b = np.array([X, 2.1, -4.0]), np.array([.2, 2.2, Z0])
    m.cable(paint('#e0e0e0'), a, b, .08, .005)
    for i, (t, c) in enumerate(((.3, '#4a68a0'), (.55, '#7a3040'), (.75, '#d8d0c0'))):
        p = a + (b - a) * t - (0, .08 * 4 * t * (1 - t), 0); d = unit(b - a) * .16
        m.drape(soft('cloth', c), (p[0] - d[0], p[2] - d[2]), (p[0] + d[0], p[2] + d[2]), p[1] - .5 + i * .1, p[1], 4, .02)
    # ceiling
    for z in (.6, -1.6, -3.6): dome(m, (0, H, z))
    m.box(CREAM, (0, H - .04, -2.6), (.6, .08, .6), .02); m.rect(M_('vent', '#a09888', tile=.4), (0, H - .085, -2.6), .45, .45, (0, -1, 0), (0, 0, 1))
    m.light((0, 2.2, .6), WARM, .9, 4, real=5, range=7, pri=3)
    m.light((0, 2.2, -1.8), WARM, .9, 4, real=5, range=7, pri=3)
    m.light((0, 2.2, -3.8), WARM, .9, 4, real=4, range=7, pri=2)
    for s in (-1, 1): m.light((s * 1.5, 1.4, -3.1), '#8aa8ff', .5, 2.5, ch=7)


def fittings(m):
    # belly hatch
    z = -.6
    with m.shell():
        for s in (-1, 1):
            m.box(GREY3, (s * .47, -.3, z), (.04, .6, .98)); m.box(GREY3, (0, -.3, z + s * .47), (.98, .6, .04))
    m.ext(ALU, rrect(1.04, 1.04, .08), .015, (0, 0, z), plane='top', holes=[rrect(.9, .9, .04)])
    for s in (-1, 1): m.rod(CHROME, (s * .2, -.6, z + .42), (s * .2, -.05, z + .42), .015)
    for i in range(2): m.rod(CHROME, (-.2, -.2 - i * .25, z + .42), (.2, -.2 - i * .25, z + .42), .015)
    with m.part('hatch', (.45, 0, z), solo=True):
        m.box(M_('tread', '#8a8478', .5, .5, tile=.5), (0, -.015, z), (.89, .04, .89), .005)
        m.torus(CHROME, (-.3, .01, z), .05, .01, 10, 4)
        m.label('hatchl', (0, .008, z), .6, .3, (0, 1, 0), (0, 0, 1))
    # reserve tank
    z = .4
    m.ext(ALU, rrect(.5, .5, .06), .012, (0, 0, z), plane='top', holes=[rrect(.4, .4, .03)])
    m.ext(paint('#6a6a50', .6), rrect(.4, .4, .03), .01, (0, -.12, z), plane='top', holes=[ngon(.11, 16)])
    for s in (-1, 1): m.box(GREY3, (s * .205, -.06, z), (.01, .12, .4)); m.box(GREY3, (0, -.06, z + s * .205), (.4, .12, .01))
    m.add(g_cyl(.11, .3, 16, caps=False).flip(), IRON, T(0, -.42, z))
    m.cyl(glow('#ffb030', 4, chan=6), (0, -.3, z), .11, .01, 16)
    m.lamp((0, .05, z), '#ffb030', .45, 6, k=.6, soft=1)
    m.light((0, .4, z), '#ffb030', 1.2, 3.5, ch=6, pri=4)
    with m.part('tank', (0, 0, z + .2), solo=True):
        m.box(paint('#7a7458', .5, wear=.5), (0, -.005, z), (.39, .025, .39), .005)
        m.torus(CHROME, (0, .012, z - .12), .03, .007, 8, 4)
        m.label('tankl', (0, .01, z + .03), .3, .16, (0, 1, 0), (0, 0, 1))


def mess(m):
    r = random.Random(11)
    with m.part('mess', (0, 0, -2), solo=True):
        cols = [soft('cloth', c) for c in ('#e8e4dc', '#b03028', '#405880', '#d8c8a0', '#6a7a3a')]
        for i, (x, z) in enumerate(((-.75, -1.7), (.7, -2.0), (-.6, -3.9), (.75, -4.3), (-.8, -.3))): heap(m, (x, -.02, z), .2, .08, cols, 3, i)
        for i in range(9):
            x, z = r.choice((-1, 1)) * r.uniform(.55, .95), r.uniform(-4.4, 1.2)
            if i % 3 == 0: m.cyl(steel(r.choice(['#c03020', '#3070c0', '#e0c020']), .35), (x, .033, z), .033, .12, 8, axis='x')
            elif i % 3 == 1: m.add(blob(.04, n=6, f=lambda P, N: P * (1 + .3 * np.sin(N[:, :1] * 9) * np.sin(N[:, 1:2] * 8))), paint('#e8e4d8', .9, wear=0), T(x, .035, z))
            else: papers(m, (x, .0, z), 2, i, .1)
        # a pizza box and a chew toy
        with m.place((.72, 0, -2.5), 20):
            m.slab(paint('#c8a878', .8, wear=0), (0, 0, 0), (.4, .05, .4)); m.label('pizza', (0, .052, 0), .36, .36, (0, 1, 0), (0, 0, 1))
        with m.place((-.7, .03, -2.3), 40):
            m.cyl(paint('#e8dcc0', .5), (-.1, 0, 0), .018, .2, 6, axis='x')
            for s in (-1, 1):
                for t in (-1, 1): m.ball(paint('#e8dcc0', .5), (s * .1, 0, t * .018), .025, n=6)
        m.ball(soft('cloth', '#c8d030'), (.6, .035, .9), .035, n=8)
        heap(m, (-1.3, .45, -1.9), .2, .1, cols, 3, 9)


def build():
    L = layout('rv')
    def f(m):
        m.minfeat = .05
        shell_(m); cab(m, L); partition(m); galley(m); lounge(m, L); fittings(m); mess(m)
        for x, z in ((.3, -1.8), (-.4, -3.3), (.5, .9), (-.3, 2.4)): m.stain('stain', (x, 0, z), .8, a=.3)
        m.clutter += 10
    export_set(f, 'rv', reach=.8, cell=.4)
