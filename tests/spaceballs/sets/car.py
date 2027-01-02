"""Inside the princess's space sedan: cream leather, walnut and a great deal of tulle."""
from regal import *

CREAML = hide('#d8ccb4', rough=.5, wear=.05, grime=.1)
TAN = hide('#a89880', rough=.55, wear=.05, grime=.15)
BURL = woodm('#6a3a1e', 'walnut', rough=.2, kind='coat', wear=0, grime=0)
LINER = soft('cloth', '#cfc6b4', tile=.6)
W, TOP, BELT = 1.08, 1.66, .88


def seat(m):
    m.box(TAN, (0, .17, 0), (.5, .3, .5))
    m.soft(CREAML, (0, .38, .04), (.56, .14, .56), .06, puff=.015)
    for i in range(4): m.soft(CREAML, (-.15 + i * .1, .45, .05), (.095, .03, .46), .014)
    for s in (-1, 1): m.soft(CREAML, (s * .26, .45, .04), (.1, .12, .54), .05)
    with m.at((0, .42, -.26), (-12, 0, 0)):
        m.soft(CREAML, (0, .33, 0), (.56, .68, .14), .06)
        for i in range(4): m.soft(CREAML, (-.15 + i * .1, .33, .07), (.095, .56, .04), .018)
        for s in (-1, 1): m.soft(CREAML, (s * .26, .3, .06), (.1, .55, .14), .05)
        m.soft(CREAML, (0, .8, 0), (.3, .18, .12), .05)


def build():
    def f(m):
        m.minfeat = .05
        Z0, Z1 = -2.0, 2.3
        with m.shell():
            m.floor(soft('carpet', '#8a7c68', tile=.8), -W, Z0, W, 1.4)
            for s in (-1, 1):
                n = (-s, 0, 0)
                with m.at(M=look((s * W, 0, -.3), n)):
                    m.face(TAN, (-1.7, 0, 0), (1.7, 0, 0), (1.7, BELT, 0), (-1.7, BELT, 0), cell=.4)
                    m.box(BURL, (0, BELT - .08, .02), (3.4, .08, .04), .01); m.box(CHROME, (0, BELT - .14, .02), (3.4, .015, .03))
                    for k in (-.8, .4):
                        m.soft(CREAML, (k * s, .55, .06), (.7, .07, .12), .03)
                        m.rect(M_('tuft', '#d0c4ac', .6, wear=0, tile=.5), (k * s, .35, .01), .9, .3)
                        m.box(CHROME, (k * s + .3 * s, .7, .03), (.12, .025, .03))
                    m.box(CREAML, (0, BELT, .03), (3.4, .05, .1), .02)
                # pillars
                m.beam(LINER, (s * W, BELT, 1.5), (s * .95, TOP, .75), .08, .1)
                m.beam(LINER, (s * W, BELT, -.45), (s * .98, TOP, -.45), .07, .1)
                m.beam(LINER, (s * W, BELT, -1.9), (s * .95, TOP, -1.5), .25, .12)
                m.add(facing(g_quad((s * W, BELT, -1.9), (s * W, BELT, -2.0), (s * .95, TOP, -1.7), (s * .95, TOP, -1.5)), n), LINER)
            # roof with a sunroof opening
            ox, oz0, oz1 = .55, -1.25, -.3
            for (a, b, c, d) in ((-.98, -1.7, .98, oz0), (-.98, oz1, .98, .78), (-.98, oz0, -ox, oz1), (ox, oz0, .98, oz1)):
                m.ceil(LINER, a, b, c, d, TOP, cell=.4)
                m.floor(gloss('#f0f0f0'), a, b, c, d, TOP + .06)
            m.framebox(CHROME, (0, TOP, (oz0 + oz1) / 2), ox * 2, oz1 - oz0, .03, .02, (0, -1, 0), (0, 0, 1))
            m.box(LINER, (0, TOP - .03, .3), (.3, .05, .5), .02); m.rect(lamp('#fff0dc', 1.5, 1), (0, TOP - .058, .3), .16, .1, (0, -1, 0), (0, 0, 1))
            # rear bulkhead with its bank of switches
            m.wall(TAN, (-W, Z0), (W, Z0), 0, BELT + .1)
            m.floor(TAN, -W, Z0, W, -1.6, BELT)
            m.add(facing(g_quad((-W, BELT + .1, Z0), (W, BELT + .1, Z0), (.95, TOP, -1.7), (-.95, TOP, -1.7)), (0, 0, 1)), TAN)
            m.box(BLACK, (0, 1.22, Z0 + .2), (.9, .36, .3), .02)
            buttons(m, (0, 1.22, Z0 + .35), 12, 4, .065, .04, (0, 0, 1), (0, 1, 0), 3, 2, ('#ff4030', '#ffb040', '#f0f0e0', '#f0f0e0'))
            m.beam(LINER, (-.95, TOP, -1.7), (.95, TOP, -1.7), .08, .08); m.beam(LINER, (-W, BELT + .1, Z0), (W, BELT + .1, Z0), .08, .08)
            # bonnet beyond the screen
            m.add(skin(patch(lambda u, v: ((u - .5) * 2.3, BELT - .06 - v * .25 - abs(u - .5) * .1, 1.5 + v * 1.8), 8, 4), out=(0, 1, 0)), gloss('#eeeeea', .2))
            
        # dashboard
        m.profile(TAN, [(.75, .55), (.72, .8), (.8, .88), (1.5, .84), (1.5, 0), (1.2, 0), (1.1, .55)], -W, W, b=.02)
        m.box(BURL, (0, .76, .725), (2.1, .14, .03), .01); m.box(CHROME, (0, .685, .72), (2.1, .012, .03))
        m.soft(CREAML, (0, .88, 1.0), (1.0, .2, .45), .08, puff=.02)
        for i in range(5): m.soft(CREAML, (-.36 + i * .18, .98, 1.0), (.17, .03, .36), .014)
        for i, dx in enumerate((-.16, 0, .16)): gauge(m, (.48 + dx, .76, .705), .06 if i == 1 else .05, i, (0, 0, -1))
        with m.part('wheel', (.48, .82, .5), solo=True): wheel(m, (.48, .82, .5), .19, 22, hide('#e8e0d0'))
        m.box(BLACK, (0, .78, .705), (.36, .2, .02)); m.screen('radio', (0, .8, .69), .3, .12, (0, 0, -1))
        m.label('glove', (-.55, .76, .705), .4, .06, (0, 0, -1))
        # centre console with the car phone
        m.soft(TAN, (0, .3, .2), (.26, .5, 1.2), .04); m.box(BURL, (0, .555, .3), (.22, .02, .8))
        buttons(m, (0, .566, .55), 3, 4, .05, .035, seed=8)
        m.rod(CHROME, (0, .56, .3), (0, .7, .33), .012); m.ball(BURL, (0, .72, .33), .035, n=10)
        with m.part('handset', (0, .6, .05), solo=True): m.soft(gloss('#f0ece4'), (0, .6, .05), (.07, .06, .22), .025)
        # a bobbing crown on the dash
        with m.part('charm', (-.7, .88, .95), solo=True, noshadow=1):
            m.cyl(GILT, (-.7, .87, .95), .05, .03, 12)
            for i in range(6): a = i * TAU / 6; m.cyl(GILT, (-.7 + math.cos(a) * .045, .9, .95 + math.sin(a) * .045), .015, .05, 4, r2=0)
        m.proto('seat', seat)
        for s in (-1, 1): m.put('seat', (s * .48, 0, 0))
        # rear bench, buried in wedding tulle and hatboxes
        with m.place((0, 0, -1.75)): bench(m, 2.0, CREAML, TAN, .7, 3)
        heap(m, (.55, .45, -1.35), .4, .3, [soft('cloth', '#f6f2ec'), soft('cloth', '#efe6d8')], 8, 2)
        heap(m, (-.6, .45, -1.45), .3, .2, [soft('cloth', '#f6f2ec')], 5, 4)
        for i, (x, y, z, c) in enumerate(((-.75, .46, -1.2, '#e8a0b0'), (.85, .46, -1.15, '#c8b0e0'), (-.8, .95, -1.8, '#f0e0c0'))):
            m.cyl(soft('cloth', c), (x, y, z), .17, .22, 16); m.cyl(soft('cloth', '#f8f4f0'), (x, y + .2, z), .18, .05, 16); bow(m, (x, y + .12, z + .18), .8)
        # sunroof and ladder
        with m.part('roof', (0, TOP + .03, -.775), solo=True):
            m.box(glass('#1a2028'), (0, TOP + .03, -.775), (1.1, .03, .95)); m.framebox(CHROME, (0, TOP + .01, -.775), 1.04, .89, .04, .02, (0, -1, 0), (0, 0, 1))
        with m.part('ladder', (0, 0, -.85), solo=True):
            for s in (-1, 1): m.rod(steel('#b0b4b8'), (s * .22, 0, -1.0), (s * .22, 4.5, -1.0), .02)
            for i in range(15): m.rod(steel('#b0b4b8'), (-.22, .3 + i * .3, -1.0), (.22, .3 + i * .3, -1.0), .015)
        m.light((0, 1.5, 1.0), '#fff4e8', .9, 4, real=5, range=6, pri=3)
        m.light((0, 1.6, -1.0), '#fff0e0', .6, 3, pri=2)
        m.light((0, 1.0, .6), '#80c0ff', .4, 1.2, ch=2)
        m.light((0, 2.6, -.5), '#60a0ff', 2.5, 5, ch=6, pri=2)
        m.light((0, 1.4, 0), '#ff2010', 2, 4, ch=4, pri=2)
        m.clutter += 10
    export_set(f, 'car', reach=.6, cell=.4)
