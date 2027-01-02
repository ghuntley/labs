"""Exteriors of the DuLoc realm: town, arena, windmill hill and the sky route."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

COB = M('cobble', '#d8d4cc')


def shopfront(s, w, i, lit=False):
    roof = [BLUE, M('roof_tile'), BLUE][i % 3]
    wallm = PWHITE.t(pick(['#ffffff', '#f4e8d8', '#e4ecf4', '#f8ecd0']))
    s.flat = True
    cottage(s, w, 7, 3.6, wallm, roof, M('wood_dark', '#c0b0a0'), floors=2 + (i % 3 == 0), rh=w * .7, lit=lit, shutters=M('wood_painted', NAVY) if i % 2 else None, doorc=M('wood_painted', '#3a5aa8'))
    s.flat = False
    # striped awning
    for k in range(8):
        m = M('cloth', NAVY if k % 2 else '#f4f0e8', var=0)
        s.grid(m, lambda u, v, k=k: (-w * .4 + w * .8 * (k + u) / 8, 3.3 - v * .7, 3.6 + v * 1.5), 1, 1, two=True)
    for sx in (-1, 1):
        with s.at(sx * w * .32, 0, 4.0):
            s.box(WOOD, 0, 0, 0, 1.4, .5, .5)
            for j in range(6): s.ball(paint(pick(['#e04050', '#f0c030', '#f080b0', '#ffffff'])), -.55 + j * .22, .62, jit(.1), .13, n=6, rings=3)


def church_front(s):
    s.box(WHITE, 0, 0, -15, 26, 22, 30, b=.2)
    gable(s, BLUE, 26, 30, 12, z=-15, y=22, end=WHITE, over=.5)
    for sx in (-1, 1):
        s.box(WHITE, sx * 12, 0, -2, 7, 34, 7, b=.2, top=.9); spire(s, BLUE, sx * 12, 34, -2, 4, 16, n=8)
        for y in (10, 22):
            with s.at(sx * 12, y, 1.4 - y * .01): window(s, 1.8, 5, WHITE, M('stained_glass'), arch=1, cross=False)
        for k in range(4): s.box(WHITE, sx * 13.5, 0, -8 - k * 6, 1.5, 16, 1.5, b=.1, top=.5)
    s.extrude(DARK, arch_pts(6, 6, 12, 1), .4, z=.1, b=0)
    for k in range(3): archway(s, WHITE, 6 + k * 1.2, 6, .5, .8 + k * .3, 1, z=.3 + k * .1, n=13)
    s.box(GOLD, 0, 0, .35, .15, 10, .1, b=0)
    # rose window
    with s.at(0, 17, .2):
        s.cyl(M('stained_glass'), 0, 0, 0, 4, .2, n=24, rx=PI / 2, b=0); s.torus(WHITE, 0, 0, .2, 4.1, .4, n=28, rx=PI / 2)
        for i in range(12): a = i / 12 * TAU; s.rod(WHITE, (0, 0, .3), (math.cos(a) * 4, math.sin(a) * 4, .3), .1, n=4)
    for sx in (-1, 1):
        with s.at(sx * 6.5, 3, .1): window(s, 2, 4, WHITE, M('stained_glass'), arch=1, cross=False)
    stairs(s, WHITE, 0, 0, 4, 12, 3, .15, .8, PI)


def town():
    G = Ground('duloc-town', -2, -2, 2, 2, 2); L = G.L
    s = Scene('town', reach=3)
    gz = L['gate']
    # car park
    s.box(M('cobble'), 0, -.3, 88, 84, .32, 76, b=0)
    for i in range(-6, 7):
        for z in (80, 100):
            if abs(i) > 1: s.box(paint('#e8e4d8'), i * 5, .02, z, .2, .01, 8, b=0)
    for i in (-6, -5, -4, -3, 3, 4, 5, 6):
        for z in (80, 100):
            if (i * 7 + z) % 4 == 0 or (i == 5 and z == 100): continue
            with s.at(i * 5 + 2.5, 0, z + jit(.8), PI * (z > 90) + jit(.12)):
                cart(s); s.solid(0, 0, 0, 2, 1.5, 3)
                if (i + z) % 3 == 0:
                    c = M('cloth', pick([NAVY, '#8a2a24', '#e8dcc0']))
                    s.grid(c, lambda u, v: (math.cos(PI * u) * .95, 1.3 + math.sin(PI * u) * 1.1, -1.4 + v * 2.8), 8, 2, two=True)
    with s.at(8, 0, 108, -.4):
        signpost(s, 3, 1.6, 2.2, M('wood_painted', NAVY)); s.sign('WELCOME TO\nDULOC', 0, 3.0, .07, 2.8, 1.4, style='royal')
    # town wall and gate
    for sx in (-1, 1):
        s.box(WHITE, sx * 32, 0, gz, 56, 12, 4, b=.1); crenels(s, WHITE, min(sx * 5, sx * 60), max(sx * 5, sx * 60), 12, gz + 1.6, .8, 1.6, 1.4, 1.2)
        tower(s, WHITE, BLUE, sx * 7, 0, gz, 3.5, 18, 10); s.post(sx * 7, 0, gz, 3.6, 18, 'stone')
        tower(s, WHITE, BLUE, sx * 40, 0, gz, 4, 16, 10, windows=1)
        for x in (16, 28):
            with s.at(sx * x, 11, gz + 2.2): crest(s, 3, 7)
    arch_fill(s, WHITE, 7, 6, 14, 4, .3, z=gz); archway(s, WHITE, 7, 6, .7, 4.6, .3, z=gz, legs=False)
    with s.prop('gate', 0, 0, gz, size=(7, 8, .3), lift=7.5):
        for i in range(15): s.box(IRON, -3.5 + i * .5, 0, 0, .12, 9, .12, b=0)
        for j in range(9): s.box(IRON, 0, .5 + j, 0, 7, .12, .14, b=0)
    # turnstile
    with s.at(0, 0, 52.5):
        for sx in (-1, 1): s.box(M('steel'), sx * 2.6, 0, 0, 1.2, 1.1, 1.6, b=.05)
        with s.prop('stile', 1.9, 1.0, 0, size=(1.5, .2, 1.5), hinge=2.1):
            for i in range(3): a = i / 3 * TAU; s.rod(M('steel'), (0, 0, 0), (-math.cos(a) * 1.6, 0, math.sin(a) * 1.6), .05)
    # rope maze
    rows = [(70, -8, 4), (66, -4, 8), (62, -8, 4), (58, -4, 8)]
    for z, a, b in rows:
        n = 4
        for i in range(n + 1):
            x = lerp(a, b, i / n); s.cyl(BRASS, x, 0, z, .25, .08, n=10); s.rod(BRASS, (x, 0, z), (x, 1.1, z), .05); s.ball(BRASS, x, 1.15, z, .1, n=8)
            if i: s.rope(M('cloth', NAVY), (x - 3, 1.05, z), (x, 1.05, z), .25, .04)
        s.solid((a + b) / 2, 0, z, b - a, 1.2, .2, nocam=True, tag='maze')
    for sx in (-1, 1):
        s.rope(M('cloth', NAVY), (sx * 8, 1.05, 58), (sx * 8, 1.05, 70), .3, .04); s.solid(sx * 8, 0, 64, .2, 1.2, 12, nocam=True, tag='maze')
        for z in (58, 70): s.rod(BRASS, (sx * 8, 0, z), (sx * 8, 1.1, z), .05); s.ball(BRASS, sx * 8, 1.15, z, .1, n=8)
    # street
    s.box(COB, 0, -.3, -6, 34, .33, 112, b=0)
    for sx in (-1, 1):
        s.box(M('flagstone', '#e0dcd4'), sx * 13.5, 0, -5, 4, .12, 106, b=.03)
        for i in range(11):
            z = 42 - i * 9.5
            if sx > 0 and abs(z + 34) < 6: continue
            with s.at(sx * 19.5, 0, z, -sx * PI / 2): shopfront(s, 8.6, i + (sx > 0) * 2)
            if i % 2 == 0:
                with s.at(sx * 12, 0, z - 4.7): lamppost(s, 3.6)
                with s.at(sx * 12, 3.4, z - 4.7, -sx * PI / 2): crest(s, .7, 1.4)
            elif not (sx < 0 and abs(z - 18) < 6) and not (sx > 0 and abs(z) < 6): topiary(s, sx * 12.5, z - 4.7, 2.6, i % 2); s.post(sx * 12.5, 0, z - 4.7, .7, 2, nocam=True)
        for i in range(8):
            with s.at(sx * rnd(30, 45), 0, 40 - i * 16, rnd(0, 3)): cottage(s, 8, 8, 4, PWHITE, BLUE, floors=3, detail=0, solid=False, style='plain')
    for z in (30, 8, -24): bunting(s, (-15, 8, z), (15, 8, z + 3), 1.5, [NAVY, '#f4f0e8', '#e8c040'], 24, cloth=True)
    # arena tunnel
    x, z, yaw = L['tunnel']
    with s.at(16, 0, z, yaw):
        wall(s, WHITE, -6, 6, 12, 3, [(0, 5, 0, 4, .2)], z=-1.5); archway(s, WHITE, 5, 4, .6, 3.4, .2, z=-1.5)
        s.box(BLACK, 0, 0, -6, 6, 8, .5, b=0); s.box(WHITE, 0, 8, -4, 8, 1, 6, b=0)
        for sg in (-1, 1): s.box(WHITE, sg * 3, 0, -4, 1, 8, 6, b=0)
        crenels(s, WHITE, -6, 6, 12, -.4); s.sign('TOURNAMENT', 0, 9.6, .05, 6, 1.4, style='royal')
    # fountain
    fx, fz = L['fountain']
    with s.at(fx, 0, fz):
        s.cyl(M('grass'), 0, 0, 0, 6.5, .15, n=32, b=0); s.torus(WHITE, 0, .15, 0, 6.5, .2, n=40)
        s.lathe(WHITE, [(4, 0), (4, .8), (3.6, .8), (3.6, .3)], n=28); s.cyl(gloss('#3a78a8', rough=.1), 0, .6, 0, 3.6, .02, n=28, b=0)
        s.lathe(WHITE, [(.6, .5), (.35, 1.6), (1.8, 2.0), (1.8, 2.2), (.3, 2.2), (.25, 3.2), (.6, 3.4), (0, 3.5)], n=16)
        for i in range(24): a = i / 24 * TAU; s.ball(paint(['#e04050', '#f0c030'][i % 2]), math.sin(a) * 5.3, .3, math.cos(a) * 5.3, .25, n=6, rings=3)
        s.post(0, 0, 0, 4, 1, 'stone', nocam=True)
    # information booth
    x, z, yaw = L['booth']
    with s.at(x, 0, z, yaw):
        B = M('wood_painted', '#4a6ac0')
        s.box(B, 0, 0, 0, 5, 1.2, 2.4, b=.05); s.box(B, 0, 1.2, -1.1, 5, 3.2, .2); s.box(paint('#78b8e8'), 0, 1.3, -.98, 4.6, 3, .02, b=0)
        for sx in (-1, 1): s.box(B, sx * 2.45, 1.2, 0, .2, 3.2, 2.4)
        gable(s, M('roof_tile'), 5.4, 2.8, 1.8, y=4.4, end=B, trim=GOLD)
        s.sign('INFORMATION', 0, 4.9, 1.55, 3.2, .7, style='royal')
        for i in range(3): s.box(WHITE, -1.4 + i * 1.4, 2.4, -.9, .7, 1 + (i % 2) * .6, .1, b=0)
        for r in range(3):
            s.box(M('grass'), 0, 1.2, .6 - r * .6, 4.6, .1 + r * .5, .6, b=0)
        with s.prop('puppets', 0, 1.3, 0, size=(4.5, 2, 2)):
            for r in range(3):
                for i in range(7):
                    with s.at(-1.8 + i * .6 + (r % 2) * .2, r * .5, .6 - r * .6): puppet(s, ['#3050b0', '#c03030', '#e0b030'][(i + r) % 3], 1.1)
        for sg, nm in ((-1, 'boothL'), (1, 'boothR')):
            with s.prop(nm, sg * 1.2, 1.2, 1.25, size=(2.4, 3.2, .1), pivot=(sg * 1.2, 0, 0), hinge=sg * 1.9):
                s.box(M('wood_painted', '#8aa8e0'), 0, 0, 0, 2.38, 3.2, .08); s.box(GOLD, 0, .3, .05, 2.3, .1, .03, b=0); s.ball(GOLD, -sg * 1, 1.5, .08, .07, n=6)
        s.box(B, 2.9, 0, .6, .4, 1.2, .4)
        with s.prop('lever', 2.9, 1.2, .6, size=(.2, .8, .2), tilt=1.0): s.rod(IRON, (0, 0, 0), (0, .7, -.2), .03); s.ball(gloss('#d02020'), 0, .72, -.2, .09, n=8)
        s.solid(0, 0, 0, 5.2, 5, 2.6)
    # souvenir stall
    x, z, yaw = L['shop']
    with s.at(x, 0, z, yaw):
        stall(s, 4, NAVY)
        for i in range(6):
            with s.at(-1.6 + i * .64, 1.3, .3): puppet(s, '#c02020', .8)
    with s.at(0, 0, L['church'][1]): church_front(s)
    keep_far(s, L['castle'][0], 0, L['castle'][1], 1.3)
    s.export('assets/duloc/town.glb')


def arena():
    s = Scene('arena', reach=4)
    disc(s, M('sand', '#c8b8a0'), 22, n=48)
    N = 32
    gap = lambda a: min(abs(math.atan2(math.sin(a - c), math.cos(a - c))) for c in (0,)) < .1
    isbox = lambda a: abs(math.atan2(math.sin(a - PI), math.cos(a - PI))) < .25
    s.lathe(WHITE, [(21, 3.2), (21, 0)], n=64)
    s.lathe(M('cloth', NAVY, var=0), [(20.95, 2.6), (20.95, 1.8)], n=64)
    prof = [(21, 3.2)]
    for r in range(5): prof += [(21 + (r + 1) * 2.2 + 1.4, 3.2 + r * 1.3), (21 + (r + 1) * 2.2 + 1.4, 4.5 + r * 1.3)]
    s.lathe(M('stone_block', '#e8e0d0'), prof, n=64)
    s.lathe(WHITE, [(33.4, 9), (33.4, 16)][::-1], n=64); s.lathe(WHITE, [(35, 0), (35, 16), (33.4, 16)], n=64)
    for i in range(N):
        a = i / N * TAU
        with onring(s, a, 33.2):
            s.box(WHITE, 0, 9, 0, .8, 8, .8, b=.05); s.box(WHITE, 0, 16, -.8, 3, 1.5, 1.6, b=.05)
            if i % 2 == 0:
                with s.at(0, 15.5, .5): crest(s, 2.2, 5)
            else:
                with s.at(0, 17.5, -.8): flag(s, 2.5, 1.4, NAVY, 5)
        if i % 4 == 1: tower(s, WHITE, BLUE, math.sin(a) * 36, 0, math.cos(a) * 36, 4, 24, 12)
    # entrance
    with onring(s, 0, 21): s.extrude(BLACK, arch_pts(5, 2.5, 10), .3, z=.05, b=0); archway(s, WHITE, 5, 2.5, .6, 1, z=.2)
    # royal box
    with s.at(0, 0, -23):
        s.box(WHITE, 0, 0, -2, 10, 7, 6, b=.1); s.box(WHITE, 0, 6.6, -1.5, 11, .4, 7, b=.05)
        s.box(WHITE, 0, 7, 1.8, 11, .7, .4, b=.05)
        for sx in (-1, 1):
            s.box(WHITE, sx * 5.3, 7, -1.5, .4, 1, 7); column(s, WHITE, sx * 5, 7, 1.5, .3, 5); column(s, WHITE, sx * 5, 7, -4.5, .3, 5)
            with s.at(sx * 3.4, 6.5, 1.1): crest(s, 2.2, 5.5)
        s.box(WHITE, 0, 7, -4.8, 11, 5, .5); s.box(WHITE, 0, 12, -1.5, 12, .8, 8, b=.1)
        gable(s, BLUE, 12, 8, 4, y=12.8, z=-1.5, end=WHITE)
        drape(s, M('velvet', NAVY), 9, 4.8, 0, 7, -4.4, 12, .1)
        with s.at(0, 7, -1.5): throne(s)
        with s.at(0, 7.3, 2.05): s.box(M('velvet', '#8a1420'), 0, -1.2, 0, 3, 1.6, .05, b=0)
    # wrestling ropes in one corner are left out so the floor stays clear for brawls
    for i in range(8):
        a = i / 8 * TAU + .39
        if isbox(a) or gap(a): continue
        with onring(s, a, 20.8, 3.0): crest(s, 1.6, 2.6)
    for sx in (-1, 1):
        with s.at(sx * 17.5, 0, -9, sx): 
            for k in range(3):
                with s.at(k * 1.1 - 1.1, 0, 1.5): barrel(s, .5, 1.3)
    keep_far(s, 0, 0, -110, 1.2)
    s.export('assets/duloc/arena.glb')


def mill():
    G = Ground('duloc-mill', -60, -60, 70, 70, 1); L = G.L
    s = Scene('mill', reach=3, ground=None)
    mx, mz = L['mill']; y0 = G(mx, mz)
    with s.at(mx, y0, mz, 1.18):
        st = M('stone_wall', moss=.3)
        s.lathe(st, [(5.2, -1), (5, 0), (4.6, 4), (4.1, 8), (3.7, 11)], n=28, wob=.02, sharp=180)
        for i in range(40):
            a, y = rnd(0, TAU), rnd(.3, 10); r = lerp(5, 3.7, y / 11)
            if abs(math.atan2(math.sin(a), math.cos(a))) < .35 and y < 3.5: continue
            s.cbox(st, math.sin(a) * r, y, math.cos(a) * r, rnd(.5, .9), .4, .2, yaw=a, b=.05)
        s.lathe(M('thatch'), [(3.6, 10.8), (4.6, 10.6), (4.3, 11.5), (3, 13.5), (1.2, 15), (0, 15.4)], n=24, sharp=80)
        s.torus(BEAM, 0, 10.9, 0, 3.9, .2, n=24)
        with s.at(0, 0, 4.85):
            s.extrude(BLACK, arch_pts(2.2, 2, 10), .3, z=-.05, b=0); archway(s, BLOCK, 2.2, 2, .4, .7, z=.1)
            with s.prop('door', 0, 0, .2, size=(2.2, 3, .2), pivot=(-1.1, 0, 0), hinge=-1.7): door(s, 2.2, 3.05, WOOD, arch=1, t=.12)
            s.box(BLOCK, 0, -.2, .9, 3, .35, 1.4, b=.05)
        for a, y in ((1.2, 5), (-1.3, 7), (2.8, 4)):
            r = lerp(5, 3.7, y / 11)
            with s.at(math.sin(a) * r, y, math.cos(a) * r, a): window(s, .9, 1.2, BEAM, arch=.3, shutters=WOOD)
        for i in range(30):
            a = rnd(.5, 1.6) * (1 if i % 2 else -1); y = rnd(0, 5) * R.random(); r = lerp(5, 3.7, y / 11) + .1
            p = V((math.sin(a) * r, y + .3, math.cos(a) * r)); t = V((math.cos(a), 0, -math.sin(a)))
            s.card(LEAVES(), p, t * .7, V((0, .7, 0)), centre=(0, y, 0))
        for i in range(12):
            a = pick([-1, 1]) * rnd(.4, .8); blossom(s, (math.sin(a) * 5.15, rnd(.5, 3), math.cos(a) * 5.15), .15, '#e04030')
        # sails face away over the valley side-on
        with s.at(0, 12, 0, -.5):
            s.rod(BEAM, (0, 0, 2), (0, 0, 5.2), .3)
    # sails as a separate spinning node in world axes: build facing +Z
    a = 1.18 - .5
    hx, hz = mx + math.sin(a) * 5.2, mz + math.cos(a) * 5.2
    s.meta['props']['sails'] = {'pos': [round(hx, 3), round(y0 + 12, 3), round(hz, 3)], 'yaw': round(a, 4), 'size': [1, 1, 1], 'model': 'dl_sails'}
    s.post(mx, y0 - 1, mz, 5.1, 12, 'stone')
    for i, (dx, dz) in enumerate(((-3.5, 5), (3.8, 4.6), (4.5, 4))):
        with s.at(mx, y0, mz, 1.18):
            with s.at(dx, 0, dz): barrel(s) if i == 0 else sack(s, .45)
    # camp
    fx, fz = L['fire']; fy = G(fx, fz)
    with s.at(fx, fy, fz):
        with s.part('only_sunset-night'): campfire(s)
        with s.part('only_base-dawn'): campfire(s, lit=False)
        for sx in (-1, 1):
            log(s, M('bark'), (sx * 1.3, 0, 0), (sx * 1.3, 1.5, 0), .06, 6)
        log(s, M('bark_birch'), (-2.6, .3, -2.8), (2.6, .3, -2.9), .36, 12)
    fence(s, [G.on(x, z) for x, z in ((-24, 22), (-14, 28), (-4, 30))], broken=.2)
    fence(s, [G.on(x, z) for x, z in ((22, -16), (14, -22), (4, -24))], broken=.2)
    for x, z in ((-24, 8), (-24, -16), (26, -12), (-8, 28), (30, 28)):
        y = G(x, z); gnarled(s, x, y, z, rnd(10, 13), .8, branches=4); s.post(x, y - 1, z, 1, 6)
    for x, z in L['flowers']:
        for k in range(4):
            px, pz = x + 1.5 + jit(1.2), z + jit(1.5)
            with s.at(px, G(px, pz), pz, rnd(-2, 0)): sunflower(s, rnd(1.4, 2.0), .9)
    for i in range(120):
        x, z = rnd(-35, 40), rnd(-28, 45)
        if math.hypot(x - mx, z - mz) < 7 or math.hypot(x - fx, z - fz) < 6: continue
        tuft(s, G.on(x, z), rnd(.5, 1))
    for i in range(12):
        x, z = rnd(-30, 35), rnd(-25, 40)
        if math.hypot(x - mx, z - mz) > 8 and math.hypot(x - fx, z - fz) > 8: s.rock(M('rock', moss=.5), x, G(x, z), z, rnd(.4, 1))
    keep_far(s, 60, -40, -420, 1.1, detail=False)
    s.export('assets/duloc/mill.glb')


def sky():
    s = Scene('sky', ao=0, ground=None)
    keep_far(s, 0, -5, -560, 1.6, detail=True)
    s.lathe(WHITE, [(80, -10), (80, 14), (76, 14), (76, 0)], 0, 0, -560, n=32)
    for i in range(8):
        a = i / 8 * TAU; tower(s, WHITE, BLUE, math.sin(a) * 80, 0, -560 + math.cos(a) * 80, 7, 26, 18, n=10, windows=0)
    for i in range(30):
        a, d = rnd(0, TAU), rnd(30, 70)
        with s.at(math.sin(a) * d, 0, -560 + math.cos(a) * d, a):
            s.box(PWHITE, 0, -5, 0, 8, 14, 8, b=0); s.cyl(BLUE, 0, 9, 0, 6.5, 7, 0, n=4, yaw=PI / 4, sm=False)
    # rock arches and spires along the route
    for x, z, h in ((-70, 200, 90), (80, 90, 110), (-80, -40, 100), (75, -150, 95), (-60, -230, 80)):
        s.blob(M('cliff'), x, h * .3, z, 1, (18, h * .75, 16), sub=3, rough=.25, cuts=5)
        s.blob(M('grass'), x, h * .95, z, 1, (12, 4, 11), sub=2, rough=.2)
    for i in range(14):
        a = i / 14 * TAU
        s.blob(M('cliff', '#b0b0c0'), math.sin(a) * 900, -40, math.cos(a) * 900, 1, (260, rnd(120, 240), 200), sub=3, rough=.3)
    s.export('assets/duloc/sky.glb')


if __name__ == '__main__':
    run({'town': town, 'arena': arena, 'mill': mill, 'sky': sky})
