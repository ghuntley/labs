"""Inside Shrek's stump: earthen walls gripped by roots, a fieldstone hearth and furniture lashed from logs."""
from furnish import *

EARTH, WOOD, DARK, BARK, PLANK = '#80705e', '#7a644c', '#56432f', '#66523f', '#7a6a58'
POOLS = []
AO = dict(rays=14, dist=2.0, strength=0.72, lights=POOLS, base=(.74, .72, .72), gain=1.4)


def shell_pt(a, t):
    """Organic inner wall around the 12 x 10 box. a=0 faces +Z."""
    ca, sa = math.cos(a), math.sin(a)
    e = 0.32; x = 6.35 * math.copysign(abs(sa) ** e, sa); z = 5.4 * math.copysign(abs(ca) ** e, ca)
    y = t * 4.8; pull = 1 - 0.5 * max(0, (t - 0.62) / 0.38) ** 1.5
    n = noise3((x, y, z), 0.5) * 0.3 + 0.12 * math.sin(a * 23)
    if z > 0 and abs(x) < 3.2:  # flat plank front
        f = min(1, max(0, (3.2 - abs(x)) / 0.8)) * min(1, max(0, (4.2 - y) / 0.8)); z = z + (5.35 - z) * f; n *= 1 - f
    return (x * pull + sa * n, y - 0.05, z * pull + ca * n)



def build(k):
    k.wear = 0.1; k.minbevel = .15
    k.alias = {**FOLD, 'metal': 'iron', 'food': 'wax', 'glaze': 'gloss', 'wood': 'rough', 'fabric': 'weave', 'wool': 'weave', 'leather': 'hide', 'daub': 'earth', 'paper': 'wax', 'icing': 'wax', 'steel': 'iron', 'leaf': 'petal', 'crust': 'rough', 'gold': 'iron', 'ash': 'rock'}
    POOLS[:] = [((0, .9, -3.6), '#ff9a50', 1.8, 7), ((1.95, 2.1, -3.9), '#ffc080', 1.0, 5), ((3.55, 1.6, -.35), '#ffb870', .8, 3.5), ((5.4, 2.2, .4), '#ffe0b0', 1.2, 6), ((-5.5, 2.3, 2), '#ffe0b0', 1.0, 5), ((0, 3.3, .5), '#ffd8a8', .8, 8)]
    k.m('dirt', '#86705a'); k.shade = grime(0, 0.01, 0, 3, 0.5); k.face((-7.5, 0, 6), (15, 0, 0), (0, 0, -12.5), 0.6); k.shade = None
    # flagstones, flush: act 3 stands a mirror and walks Gingy here
    for x, z in ((0.1, 4.5), (-0.6, 3.9), (0.5, 3.7), (-0.1, 3.0), (0.8, 2.7), (-0.9, 2.8), (0.2, 2.1), (1.2, 1.8), (-0.6, 1.6), (0.6, 1.1), (-0.2, .6)):
        r = k.r.uniform(.36, .48)
        with k.use('rock', k.vary('#857c70', .12), uv=.4), k.at(x, 0, z, k.r.uniform(0, 3), rx=-PI / 2): cobble(k, 0, 0, 0, r, r * .8, .012, 10, .7)
    carpet(k, 'braid', -0.6, -1.0, 3.5, 2.6, .016, c='#d0c8c0', oval=True)

    # shell
    n, rows = 96, 16; G = np.array([[shell_pt(j / n * TAU, i / rows) for j in range(n + 1)] for i in range(rows + 1)])
    du = np.gradient(G, axis=1); dv = np.gradient(G, axis=0); N = -nrm(np.cross(du, dv)); I = []
    for i in range(rows):
        for j in range(n):
            mx, my, mz = (G[i, j] + G[i + 1, j + 1]) / 2
            if mz > 4.5 and abs(mx) < 1.5 and my < 3.0: continue
            a, b, c, d = i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j
            I += [(a, c, b), (a, d, c)]
    P = G.reshape(-1, 3); u = np.concatenate([np.zeros((rows + 1, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
    C = np.array([[0.75 + 0.3 * (noise3(p, 0.8, 4) + 0.5)] * 3 for p in P]) * np.clip(0.7 + P[:, 1:2] * 0.3, 0.7, 1)
    k.m('earth', EARTH, uv=1.5); k.emit(P, N.reshape(-1, 3), I, np.stack([u.reshape(-1), P[:, 1]], 1), C)
    k.m('bark', '#4e3e30'); k.face((-4.5, 4.74, -4), (9, 0, 0), (0, 0, 8), 1.5)
    # great roots buttressing the walls
    for a in (0.62, 1.05, 1.75, 2.2, 2.72, 3.5, 3.62, 4.25, 4.75, 5.2, 5.7):
        pts = [V(shell_pt(a + 0.05 * math.sin(t * 8 + a), t)) * [0.975, 1, 0.975] for t in np.linspace(0, 1, 6)] + [V(0.8 * math.sin(a + 0.5), 4.55, 0.6 * math.cos(a + 0.5))]
        pts[0] = pts[0] * [0.95, 1, 0.95] - (0, 0.3, 0)
        gnarl(k, pts, k.r.uniform(0.45, 0.65), 0.14, BARK, 10, 4)
        m = pts[2]; b = a + 0.25; q = V(shell_pt(b, 0.75)) * [0.98, 1, 0.98]; gnarl(k, [m, (m + q) / 2 * [0.97, 1, 0.97], q, V(shell_pt(b + 0.1, 1.0))], 0.16, 0.05, BARK, 6, 3)
        with k.fine():
            q2 = V(shell_pt(a - .15, 0)) * [.93, 1, .93] - (0, .1, 0); gnarl(k, [pts[1], (pts[1] + q2) / 2 * [.97, .8, .97], q2], .16, .06, BARK, 6, 3)
            for i in range(3):  # shelf fungi
                p = pts[1] + (pts[2] - pts[1]) * (.3 + i * .3); d = nrm(-p * [1, 0, 1])
                with k.use('wax', k.vary('#a88a60', .15)), k.at(*(p + d * .25), math.atan2(d[0], d[2])):
                    with k.at(sc=(1, 1, .7)): k.lathe([(0, 0), (.14 - i * .02, .03), (.1 - i * .02, .07), (0, .08)], n=8, a0=PI, a1=TAU, hard=80)
    for i in range(18):
        a = k.r.uniform(0, TAU); r = k.r.uniform(1.5, 4.2); x, z = math.sin(a) * r, math.cos(a) * r * 0.8
        with k.fine(i % 2 == 1): gnarl(k, [(x, 4.8, z), (x + 0.1, 4.4, z), (x - 0.05, 4.0 + k.r.uniform(-0.2, 0.2), z + 0.1)], 0.05, 0.005, BARK, 4, 3)

    # plank front and doorway
    o = [(-1, 0), (-1, 2.3), (-0.5, 2.8), (0.5, 2.8), (1, 2.3), (1, 0)]
    with k.at(0, 0, 5.12, PI):
        with k.use('boards', '#5e5244'): k.prism([(-2.8, 0)] + o + [(2.8, 0), (2.8, 3.0), (1.6, 4.0), (0, 4.4), (-1.6, 4.0), (-2.8, 3.0)], -0.2, -0.05)
        top = lambda x: 4.3 - abs(x) * 0.45
        for x0, x1 in ((-2.8, -1.05), (1.05, 2.8)):
            x = x0
            while x < x1 - .05:
                w = min(k.r.uniform(.24, .38), x1 - x); board(k, x + w / 2, 0, k.r.uniform(-.01, .01), w - .015, top(x + w / 2), .07, PLANK, k.r.uniform(-.03, .03), .06); x += w
        for i in range(7):
            x = -0.9 + i * 0.3; y0 = 2.85 if abs(x) < 0.6 else 2.5
            board(k, x, y0, 0, .285, top(x) - y0, .07, PLANK, 0, .05)
        for (a, b) in (((-1.14, 0), (-1.14, 2.4)), ((1.14, 0), (1.14, 2.4)), ((-1.25, 2.35), (-0.55, 2.95)), ((-0.6, 2.95), (0.6, 2.95)), ((0.55, 2.95), (1.25, 2.35))):
            a, b = V(a[0], a[1], -.05), V(b[0], b[1], -.05); d = nrm(b - a) * .08
            hewn(k, a - d, b + d, .28, .45, DARK, .01, 3, (0, 0, 1))
        gnarl(k, [(-3, -0.2, 0.1), (-2.9, 2.8, 0.15), (-1.7, 4.0, 0.2), (0, 4.4, 0.2), (1.7, 4.0, 0.2), (2.9, 2.8, 0.15), (3, -0.2, 0.1)], 0.36, 0.32, BARK, 10, 4)
        # coat pegs, a hanging cloak and a lantern
        hewn(k, (1.5, 2.0, 0.08), (2.6, 2.0, 0.08), 0.08, 0.14, DARK, .005)
        for x in (1.7, 2.1, 2.45):
            with k.use('rough', DARK): k.rod((x, 2.0, .1), (x, 2.06, .24), .02, n=5)
        with k.use('weave', '#6a5a40'): revolve(k, smooth([(.3, .95), (.26, 1.3), (.2, 1.7), (.06, 2.02), (0, 2.05)], 2), 2.1, 0, .2, 20, 7, lambda t: .14 * (1 - t), sz=.45)
        with k.use('iron', '#3a3634'): k.rod((-1.9, 2.5, 0), (-1.9, 2.5, .3), .015, n=4)
        cage_lantern(k, -1.9, 1.98, .28, 1.0, '#d89848'); glowpt(k, (-1.9, 2.15, .28), .7)
        POOLS.append((tuple(k.world((-1.9, 2.15, .5))), '#ffb870', .8, 4))
    with k.obj('prop_door', solo=True, aodist=0.5):
        with k.use('boards', '#5e5244'): k.prism(o, -0.04, 0.04)
        topd = lambda x: 2.8 if abs(x) <= .5 else 2.8 - (abs(x) - .5)
        for f in (0, PI):
            with k.at(yaw=f):
                for i in range(7):
                    a, b = -1 + i * 2 / 7 + .01, -1 + (i + 1) * 2 / 7 - .01
                    pts = [(a, 0), (b, 0), (b, topd(b))] + [(q, 2.8) for q in (.5, -.5) if a < q < b] + [(a, topd(a))]
                    with k.use('rough', k.vary('#8c7c6a', .14)): relief(k, pts, .04, .025, .008)
                for y in (0.58, 1.98): log_(k, (-.95, y, .11), (.95, y + .02, .11), .055, '#6a5844')
                hewn(k, (-.8, .66, .09), (.8, 1.9, .09), .14, .05, '#6a5844', .005, 2, (0, 0, 1))
                for x in (-.7, -.2, .3, .75):
                    for y in (.58, 1.98): lashing(k, (x, y, .11), (1, 0, 0), .06, 2)
                with k.use('rope', '#8a7450'), k.at(0.62 if f == 0 else -.62, 1.25, 0.16, rx=PI / 2): k.torus(0, 0, 0, 0.18, 0.035, 16, 6)
        with k.use('glow', '#8a6a40'):  # daylight through the cracks
            for i in (1, 2, 4, 5, 6):
                x = -1 + i * 2 / 7
                for f in (1, -1): k.box(x, .8 + (i % 3) * .3, f * .042, .012, .5 + (i % 2) * .4, .004, b=0)

    # outside the door
    with k.obj('outside', noao=True):
        k.m('dirt', '#a88a62'); k.face((-30, -0.01, 50), (60, 0, 0), (0, 0, -44.8), 10)
        for i in range(10): plank(k, -1.6 + i * 0.35, 0, 6.1, 0.33, 0.05, 1.6 + k.r.uniform(-.1, .1), '#7a6a58')
        k.m('grass', '#6f7a34')
        for s in (-1, 1): k.blob(s * 14, -1, 22, 10, (1, 0.25, 1.6), 0.2)
        fence(k, [(-7, 0, 26), (-9, 0, 20)], 1.0, '#6e5e4c'); rock(k, 6, 0.3, 16, 1.0, moss='#5e7a2e'); rock(k, -5, 0.2, 13, 0.6)
        for s in (-1, 1): gnarl(k, [(s * 3, 5, 5.5), (s * 3.6, 2, 6.5), (s * 4.5, -0.3, 7.5)], 0.5, 0.3, BARK, 8, 3)
        with foliage(k) as C:
            for i in range(30):
                x = k.r.choice((-1, 1)) * k.r.uniform(2.2, 9); z = k.r.uniform(8, 24); a = k.r.uniform(0, 3); r = k.r.uniform(.5, 1)
                C.add((x, r * .8, z), (math.cos(a) * r, 0, math.sin(a) * r), (0, r, 0), 'fern' if i % 2 else 'grass', k.vary('#6a7a34', .2))

    hearth(k)

    # table (long axis along Z). The fishbowl sits at (3.2, 0.8).
    with k.at(3.5, 0, 0, PI / 2):
        trestle(k, 2.4, 1.6, 0.9, WOOD, .1)
        woodbowl(k, 0.5, 0.9, -0.35, .17, '#6a7a30'); put(k, 'wbowl', .1, .9, .4, w=.3)
        stonejug(k, 0.85, 0.9, 0.3, '#8a6040', 1.1); tankard(k, 0.0, 0.9, -0.45, 1, foam=False, s=1.2); tankard(k, 0.75, 0.9, -0.1, 3, foam=False, s=1.2)
        put(k, 'holder', .35, .9, .05, h=.16); taper(k, .35, 1.05, .05, .16, .03, c='#d8c080'); glowpt(k, (.35, 1.25, .05), .4)
        put(k, 'wplate', -.6, .9, .45, w=.4)
        with k.at(-.6, .92, .45): loaf(k, .13)
        for i, (m, a) in enumerate((('mag', .4), ('mag2', -.2))):
            with k.at(-.15 + i * .05, .9 + i * .015, .05 + i * .05, a):
                with k.use('paper', '#c8c0b0'): k.box(0, 0, 0, .22, .014, .28, b=0, skip='b')
                printf(k, m, 0, .016, 0, .22, .28)
        with k.use('rough', '#a08060'): k.rod((.5, .95, -.35), (.62, 1.08, -.28), .01, n=4)
    for (x, z, yaw) in ((4.85, -0.4, -PI / 2), (3.5, -1.75, 0.1)):
        with k.at(x, 0, z, yaw): log_chair(k)

    bed_(k)

    # shelves
    with k.at(5.75, 0, -3, -PI / 2):
        for s in (-1, 1):
            for z in (-.2, .2): hewn(k, (s * 1.25, 0, z), (s * 1.23, 2.55, z), .1, c=DARK, wob=.01)
        for i in range(4):
            y = 0.35 + i * 0.62; plank(k, 0, y - .06, 0, 2.7, .06, .5, WOOD)
            with detail(.6):
                if i == 2:  # alphabetised earwax
                    for j in range(11):
                        x = -1.05 + j * 0.21
                        if j % 3: taper(k, x, y, .05, .12 + j * .025, .045, False, '#d0b060', j % 2 == 0)
                        else: preserve(k, x, y, .05, '#c8a050', 1.1)
                elif i == 0:
                    put(k, 'crock', -.7, y, 0, h=.36); sack_(k, .1, y, 0, .65, '#8a7a5c'); crockery2(k, .7, y, .02, .8)
                elif i == 3: crockery2(k, 1.6, y, .02, -.4); put(k, 'pot', .8, y, 0, h=.3)
                else: crockery2(k, 2.4, y, 0.02)
    # mail stool and shelf above
    with k.at(5.5, 0, 3): trestle(k, 0.7, 0.7, 0.6, WOOD, .07)
    with k.at(6.2, 0, 3, -PI / 2):
        boarding(k, 2.2, 3.0)
        ledge(k, 1.6, 1.75, .4); put(k, 'bucket', -.45, 1.75, .2, .5, h=.4); woodbowl(k, .15, 1.75, .2, .17); stonejug(k, .55, 1.75, .2, '#7a6a50', .9)
    stump_(k, 2.6, -4.4, 0.36, 0.7)
    with k.obj('fern', solo=True, origin=(2.6, 0.7, -4.4), aodist=0.4): fernpot(k, 0, 0, 0, 1.1)
    # wash bucket
    with k.at(-5.5, 0, 4.3):
        with k.use('rough', '#7a5a3a'): revolve(k, [(0.36, 0), (0.45, 1.0), (0.41, 1.0), (0.38, 0.8)], n=28, lobes=14, amp=.012)
        with k.use('iron', '#444'): k.cyl(0, 0.25, 0, 0.395, 0.05, .4, 20, cap=False); k.cyl(0, 0.75, 0, 0.44, 0.05, .445, 20, cap=False)
        with k.use('gloss', '#3e4a34'): k.cyl(0, 0.85, 0, 0.4, 0.01, n=16)
        with k.use('rough', '#a08060'): k.rod((0, 0.8, 0), (0.3, 1.35, -.1), 0.02, n=6)
        with k.use('weave', '#c8c0a0'): k.box(.28, 1.25, -.1, 0.05, 0.12, 0.06, b=0)
    with k.at(-5.75, 0, -0.5, PI / 2):
        cupboard(k, 1.4, 1.0, .55); candle_cluster(k, .4, 1.0, 0, 3, 1.2); glowpt(k, (.4, 1.3, 0), .4)
        stonejug(k, -0.35, 1.0, 0); bookshelf(k, 0.3, 0.05, 1.0, -0.1)

    # earwax floor lamp on a crooked branch
    with k.at(1.95, 0, -4.3):
        gnarl(k, [(0, 0, 0), (0.06, 1.0, 0.03), (-.03, 1.5, 0), (0, 2.0, 0)], 0.06, 0.035, BARK, 6, 4); stump_(k, 0, 0, .2, .1)
        with k.use('ember', '#a87a48'):
            revolve(k, [(.26, 1.85), (.25, 2.07), (.22, 2.3)], n=20, C=lambda t, a, G: (.6 + .6 * np.sin(t * PI))[..., None] * np.ones(3) * (.85 + .15 * np.cos(a * 10))[..., None])
            k.lathe([(.21, 2.3), (.25, 1.85)], n=12)
        with k.use('leather', '#4a3424'):
            k.torus(0, 1.85, 0, 0.26, 0.015, 16, 4); k.torus(0, 2.3, 0, 0.22, 0.015, 16, 4)
            with k.fine():
                for i in range(16):
                    a = i * TAU / 16; yy = 1.95 + (i % 4) * .09; r = .262 - (yy - 1.85) * .08; k.ball(math.cos(a) * r, yy, math.sin(a) * r, .018, n=4)
        glowpt(k, (0, 2.08, 0), .9)

    # slatted window on the east wall, round window west
    with k.at(6.15, 2.0, 0.4, -PI / 2):
        with k.use('boards', '#6e5e4c'): k.prism(rrect(2.2, 2.0, 0.1, 2), -0.4, -0.02, [rrect(1.4, 1.2, 0.05, 1)])
        for s in (-1, 1): hewn(k, (s * .77, -.75, .03), (s * .77, .75, .03), .16, .2, DARK, .008, 2, (0, 0, 1)); hewn(k, (-.95, s * .67, .05), (.95, s * .67, .05), .26, .15, DARK, .008)
        for i in range(5):
            with k.at(0, -.48 + i * .24, 0, rx=.5, rz=k.r.uniform(-.02, .02)), k.use('rough', k.vary(WOOD, .1), rot=True): k.box(0, -.07, 0, 1.4, .14, .03, b=0)
    with k.at(-6.2, 2.2, 2.0, PI / 2):
        with k.use('boards', '#6e5e4c'): k.prism(circle(1.2, 16), -0.4, -0.02, [circle(0.6, 16)])
        gnarl(k, [(math.cos(a) * .64, math.sin(a) * .64, .05) for a in np.linspace(0, TAU + .3, 13)], .13, .12, BARK, 8, 2)
        hewn(k, (0, -.6, 0), (0, .6, 0), .07, c=DARK, wob=.01, up=(0, 0, 1)); hewn(k, (-.6, 0, 0), (.6, 0, 0), .07, c=DARK, wob=.01)
    for name, c in (('daylight', '#b8a070'), ('moonlight', '#40588a')):
        with k.obj(name, noao=True, noshadow=True):
            k.m('glow', c)
            with k.at(6.15, 2.0, 0.4, -PI / 2): k.shape(rrect(1.5, 1.3, 0.05, 1), -0.1)
            with k.at(-6.2, 2.2, 2.0, PI / 2): k.shape(circle(0.65, 16), -0.1)

    # wall dressing
    with k.at(4.3, 0, -5.2):
        boarding(k, 2.0, 2.9)
        cupboard(k, 1.5, 0.95, 0.5); ledge(k, 1.6, 1.7, 0.35)
        with detail(.6): crockery2(k, 1.5, 1.7, 0.18)
        hewn(k, (-.8, 2.75, .05), (.8, 2.75, .05), .06, .08, DARK, .005)
        for i in range(3): put(k, 'pan', -0.5 + i * 0.5, 2.42, 0.06, w=.24 - i * .02, rx=PI / 2, c=(.7, .6, .55))
        woodbowl(k, 0.3, 0.95, 0.05, 0.2, '#8a9a40')
        for i in range(3): put(k, 'onion', -.5 + i * .13, .95, .05 + (i % 2) * .08, i, h=.13)
    with k.at(-4.5, 0, -5.25):
        boarding(k, 2.6, 3.0)
        with k.use('patchwork', '#d8c8c0', uv=.8): hang(k, -0.9, 0.9, 1.65, 2.8, 0.06, 6, 0.03, rows=3, per=4)
        log_(k, (-1.1, 2.85, 0.07), (1.1, 2.85, 0.07), .04)
    with k.at(-6.25, 0, -0.5, PI / 2):
        boarding(k, 2.0, 2.9); framed(k, 'swamp', 0, 1.95, .8, .7, .04, 'rough', DARK, .08, .03)
    with k.at(-2.6, 0, -5.25):
        boarding(k, 1.3, 2.8); framed(k, 'view0', 0, 2.1, 0.6, 0.7, 0.04, 'rough', DARK, .07, -.05)
    # heavy cross beams
    for z in (-2.2, 1.8): hewn(k, (-6.3, 3.75, z), (6.3, 3.8, z + 0.2), 0.3, 0.34, DARK, 0.06, 8)
    hewn(k, (0.4, 4.05, -5), (0.2, 4.05, 5), 0.3, 0.3, DARK, .04, 6)
    onions(k, 4.4, 2.7, -2.05, 3.7, 7); onions(k, -2.9, 2.7, -2.15, 3.7, 7, '#b89088'); onions(k, 5.2, 2.8, 1.98, 3.7, 6, '#d8ccb0')
    for x in (3.2, 3.5, -4.0, -4.3, -1.2): herbs(k, x, 3.4, -2.1 if x > 0 else 1.85, 3.7, k.r.choice(['#6a6a3a', '#7a6a40', '#5a6a40']), 8)
    sack_(k, 4.3, 0, 4.9, 1.0, '#9a8868'); sack_(k, 3.7, 0, 5.0, 0.75, '#8a7a5c', 1)
    with k.at(-3.9, 0, 4.95, PI): chest_(k)
    for (x, z) in ((-5.9, 1.0), (5.9, -1.2), (-2.2, -5.1), (3.3, -5.0)):
        for i in range(4): toadstool(k, x + k.r.uniform(-0.25, 0.25), 0, z + k.r.uniform(-0.2, 0.2), k.r.uniform(0.7, 1.7), '#a88858')

    # Donkey's housekeeping, left where it fell
    with k.obj('clutter', noao=True):
        for i in range(3): pizza_box(k, -2.75 + k.r.uniform(-.03, .03), i * .052, -3.7, .3 + i * .25, 'pizza' if i % 2 == 0 else 'pizza2')
        pizza_box(k, -2.75, .01, -1.6, .8, 'pizza', True)
        pizza_box(k, 1.2, .01, -3.3, -.4, 'pizza2')
        for i, (x, z) in enumerate(((-.9, -2.4), (-.6, -2.6), (-2.3, -1.0))):
            with k.at(x, .018 + i * .012, z, i):
                with k.use('paper', '#c8c0b0'): k.box(0, 0, 0, .22, .01, .28, b=0, skip='b')
                printf(k, 'mag' if i % 2 else 'mag2', 0, .012, 0, .22, .28)

    armchair_(k); couch_(k)
    with k.obj('prop_fishbowl', noao=True):
        k.m('glass', '#c8e0d0'); k.lathe([(0, 0), (0.1, 0), (0.19, 0.1), (0.2, 0.2), (0.14, 0.32), (0.15, 0.35)], n=24, hard=90)
        k.m('rock', '#a89878', uv=.1); k.cyl(0, 0.01, 0, 0.12, 0.04, n=12)
        for i in range(6):
            a = i * 1.1
            with k.use('rock', k.vary('#8a8070', .2), uv=.1): k.ball(math.cos(a) * .08, .055, math.sin(a) * .08, .02, .6, n=6)
        with k.use('petal', '#4a7a30'):
            for i in range(4): loft(k, spline([(.05 + i * .015, .05, 0), (.08, .12, .02 * i - .03), (.06 + i * .02, .2 + (i % 2) * .03, 0)], 3), [.012, .012, .002], .003, 4, cap=False)

    # party dressing
    with k.obj('party', noao=True, noshadow=True):
        cols = ['#e04a4a', '#f0c040', '#4a90d0', '#60b050', '#e070b0']
        bunting(k, (-5.5, 3.5, -3.5), (5.5, 3.5, 3.5), 0.6); bunting(k, (-5.5, 3.5, 3.5), (5.5, 3.5, -3.5), 0.6); bunting(k, (-6, 3.3, 0), (6, 3.3, 0), 0.5)
        for i, (x, z) in enumerate(((-5.3, 0.8), (5.3, 1.8), (-2.5, 4.5), (2.8, 4.6), (-2.8, -4.6), (4.3, -4.6), (-5.3, 3.4), (5.4, -1.3))):
            for j in range(2):
                bx, by = x + j * 0.3, 2.5 + j * 0.3 + (i % 3) * 0.1
                k.m('gloss', cols[(i + j) % 5]); k.ball(bx, by, z, 0.22, 1.2, n=10); k.m('fabric', '#fff'); k.rod((bx, by - 0.25, z), (x, 1.0, z), 0.006, n=3, cap=False)
        cake3(k, 3.7, 0.9, 0.1, 1.3)
        k.m('steel', '#c0c0d0'); k.blob(0, 3.6, 0, 0.35, amp=0, sub=1, facet=True); k.rod((0, 3.9, 0), (0, 4.8, 0), 0.01, n=3)
        for i in range(90):
            k.m('paper', cols[i % 5]); k.box(k.r.uniform(-4.5, 4.5), 0.04, k.r.uniform(-3, 4), 0.07, 0.005, 0.05, b=0, yaw=i, skip='bnsew')


def boarding(k, w, h):
    """A run of uneven upright boards against the earthen wall."""
    with k.use('boards', '#4e4438'): k.box(0, 0, -0.1, w, h - .1, 0.1, b=0)
    x = -w / 2
    while x < w / 2 - .05:
        pw = min(k.r.uniform(.22, .36), w - x); board(k, x + pw / 2, 0, -.03, pw - .015, h - k.r.uniform(0, .25), .06, PLANK, k.r.uniform(-.02, .02), .05); x += pw


def ledge(k, w, y, d=.35):
    plank(k, 0, y - .06, d / 2, w, .06, d, WOOD)
    for s in (-1, 1): hewn(k, (s * w * .35, y - .4, .02), (s * w * .35, y - .06, d * .8), .06, c=DARK, wob=.004)


def stump_(k, x, z, r, h):
    with k.use('bark', BARK, uv=.5): revolve(k, [(r * 1.3, 0), (r * 1.05, h * .25), (r, h * .6), (r * .98, h)], x, 0, z, 16, 6, lambda t: .12 * (1 - t) + .02)
    with k.use('rough', '#a88a64', uv=.3): k.cyl(x, h - .005, z, r * .97, .01, n=16)


def hearth(k):
    """A broad, rough mass of dark fieldstone under a log lintel."""
    with k.at(0, 0, -4.7):
        st = '#6e665e'
        with k.use('fieldstone', '#5e564e', uv=.9):
            for s in (-1, 1): k.box(s * 1.3, 0, 0, .7, 1.8, .9, b=0)
            k.box(0, 1.8, -.1, 3.3, 3.1, .8, b=0, top=(.6, .8))
        for s in (-1, 1):
            stones(k, s * 1.3 - .38, s * 1.3 + .38, 0, 1.8, .45, st, .55, .16, j=.16)
            with k.at(s * 1.65, 0, 0, s * PI / 2), k.fine(): stones(k, -.45, .45, 0, 1.8, 0, st, .55, .12, j=.16)
            with k.at(s * .95, 0, 0, -s * PI / 2), k.fine(): stones(k, -.45, .45, 0, 1.8, 0, '#3e3832', .55, .06, j=.16)
        with k.fine(), k.at(0, 1.8, .3, rx=-.026): stones(k, -1.6, 1.6, .3, 2.4, 0, '#625a52', .6, .1, skip=lambda x, y: abs(x) > 1.6 - y * .2, j=.16)
        with k.use('bark', '#5a4838'): loft(k, spline([(-1.8, 1.95, .5), (-.6, 1.98, .52), (.7, 1.94, .5), (1.68, 1.97, .48)], 3), [.19, .21, .2, .17], n=12, C=lambda t, q, G: np.repeat(mottle(G, 4, .15)[..., None], 3, -1))
        with k.use('ash', '#2e2824'): k.face((-1.2, 0, -.3), (2.4, 0, 0), (0, 2.0, 0))
        with k.use('flags', '#625c54', uv=.8): k.box(0, 0, 0.3, 3.6, 0.06, 1.5, b=0.02)
        fire_bed(k, 0, .06, .25, 1.2, .45, 4)
        with k.use('iron', '#3a3634'):
            k.rod((-0.95, 1.55, 0.15), (0.95, 1.55, 0.15), 0.02, n=6)
            for i in range(4):
                with k.at(.3, 1.5 - i * .06, .15, i * PI / 2, rx=PI / 2): k.torus(0, 0, 0, .03, .008, 6, 3)
        kettle(k, 0.3, 0.68, 0.15, 0.3)
        candle_cluster(k, -1.3, 2.15, .5, 3, 1.3); glowpt(k, (-1.3, 2.45, .5), .45)
        stonejug(k, 1.3, 2.15, .5, '#7a6a50', .9); preserve(k, .95, 2.16, .52, '#a89870', 1.2)
        for i in range(6):
            row = 0 if i < 3 else 1 if i < 5 else 2; j = (0, 1, 2, .5, 1.5, 1)[i]
            log_(k, (-2.4, .1 + row * .17, -.25 + j * .2), (-1.9, .1 + row * .17, -.25 + j * .2 + k.r.uniform(-.03, .03)), .1)


def log_chair(k, h=.5, w=.6, back=1.2):
    for sx in (-1, 1):
        log_(k, (sx * w * .46, 0, w * .44), (sx * w * .42, h, w * .4), .045); log_(k, (sx * w * .46, 0, -w * .44), (sx * w * .42, back, -w * .5), .045)
        log_(k, (sx * w * .44, .2, -w * .44), (sx * w * .44, .2, w * .42), .025)
    for i in range(3): plank(k, 0, h - .06, (i - 1) * w / 3, w + .04, .06, w / 3 - .01, WOOD)
    for y in (back - .12, back - .4): log_(k, (-w * .5, y, -w * .49), (w * .5, y + .02, -w * .49), .04)
    for sx in (-1, 1): lashing(k, (sx * w * .42, back - .12, -w * .49), (0, 1, 0), .055, 2)


def bed_(k):
    with k.at(-4.5, 0, -3.0):
        for sx in (-1, 1):
            log_(k, (sx * 1.15, .25, -1.38), (sx * 1.15, .25, 1.38), .1)
            for sz in (-1, 1): log_(k, (sx * 1.18, 0, sz * 1.38), (sx * 1.18, 1.65 if sz < 0 else .85, sz * 1.38), .12); lashing(k, (sx * 1.18, .3, sz * 1.38), (0, 1, 0), .13)
        for sz in (-1, 1): log_(k, (-1.18, .25, sz * 1.36), (1.18, .25, sz * 1.36), .09)
        for i in range(8): board(k, -1.0 + i * .286, .2, -1.4, .27, 1.0 + .3 * math.sin(i / 7 * PI), .08, WOOD, k.r.uniform(-.02, .02), .05)
        log_(k, (-1.15, 1.0, -1.33), (1.15, 1.02, -1.33), .05)
        with k.use('weave', '#b8a888'): soft(k, 0, .3, 0, 2.2, .28, 2.6, .08, 2)
        with k.use('patchwork', '#d8d0c8'): sheet(k, -1.08, 1.08, -.5, 1.28, .585, .3, (1, 1, 0, 1), .12, .03, .01)
        with k.use('weave', '#c8b898'): soft(k, 0, .56, -.55, 2.22, .06, .25, .03, 1)
        for s in (-1, 1):
            with k.at(s * .55, .66, -.98, s * .1, rx=.2), k.use('weave', '#cfc2a4'): pillow(k, 0, 0, 0, .95, .24, .55)


def cupboard(k, w, h, d):
    with k.use('rough', DARK): k.box(0, .1, 0, w - .04, h - .16, d - .04, b=0)
    plank(k, 0, h - .07, .01, w + .06, .07, d + .06, WOOD)
    for sx in (-1, 1):
        for sz in (-1, 1): hewn(k, (sx * (w / 2 - .05), 0, sz * (d / 2 - .05)), (sx * (w / 2 - .05), h - .07, sz * (d / 2 - .05)), .1, c=DARK, wob=.004, seg=1)
        dw = w / 2 - .12
        for i in range(3): board(k, sx * (w / 4 - .02) + (i - 1) * dw / 3, .16, d / 2 - .01, dw / 3 - .01, h - .3, .03, WOOD, 0, .005)
        with k.use('iron', '#444'):
            for y in (.3, h - .32): fbox(k, sx * (w / 2 - .25), y, d / 2 + .005, .3, .04, .01)
            k.ball(sx * .08, h * .55, d / 2 + .03, .025, n=6)


def chest_(k, w=1.1, h=.6, d=.55):
    with k.use('boards', WOOD): k.box(0, .05, 0, w, h * .6, d, b=.015)
    with k.at(yaw=PI / 2), k.use('rough', WOOD): k.prism([(px, h * .6 + .05 + py * .7) for px, py in arc(0, 0, d / 2, 0, PI, 8)], -w / 2, w / 2, smooth=True)
    with k.use('iron', '#444'):
        for s in (-.35, .35):
            k.box(s * w, .05, 0, .06, h * .6, d + .02, b=0)
            with k.at(yaw=PI / 2): k.prism([(px, h * .6 + .05 + py * .74) for px, py in arc(0, 0, d / 2 + .01, 0, PI, 8)], s * w - .03, s * w + .03)
        fbox(k, 0, h * .5, d / 2, .1, .14, .02)


def scaly(k, x, y, z, w, h, d, r=.1):
    """Lumpy upholstery in mottled crocodile hide."""
    with k.use('hide', '#8a8060'):
        soft(k, x, y, z, w, h, d, r, 3, .03, 6)


def mottle_hide(W, N, C):
    x, y, z = W[:, 0], W[:, 1], W[:, 2]
    n = np.sin(x * 9 + np.sin(y * 7) * 2) * np.sin(y * 8 + z * 6 + np.sin(x * 5) * 2) + .5 * np.sin(x * 23 + y * 19 + z * 17)
    t = np.clip(n * .8 + .5, 0, 1)[:, None]
    return C * (np.array([.55, .55, .5]) * (1 - t) + np.array([1.25, 1.15, .95]) * t)


def armchair_(k):
    """The crocodile-hide armchair. Seat at 0.5."""
    with k.obj('prop_armchair', solo=True, aodist=0.5):
        for sx in (-1, 1):
            for sz in (-1, 1): log_(k, (sx * 0.5, 0, sz * .38), (sx * 0.5, .2, sz * .38), .08)
        with k.shaded(mottle_hide), k.bent(wobble(.012, 5, 3)):
            scaly(k, 0, .12, 0, 1.2, .26, 1.0); scaly(k, 0, .34, .08, .86, .17, .86, .07)
            with k.at(0, .2, -.38, rx=-.14): scaly(k, 0, 0, 0, 1.16, 1.4, .3, .14)
            for sx in (-1, 1): scaly(k, sx * .52, .14, .04, .24, .62, .96, .1)
        with k.use('hide', '#5e5640'):  # ridge of scutes over the crest
            for i in range(7):
                with k.at(-.42 + i * .14, 1.56 - abs(i - 3) * .01, -.58, rx=-.14): k.lathe([(.045, 0), (.03, .04), (0, .08)], n=6, sz=1.8)


def couch_(k):
    """Seat at 0.5, armrest tops flat at 0.8."""
    with k.obj('prop_couch', solo=True, aodist=0.5):
        with k.use('rough', DARK): k.box(0, 0.2, 0, 2.5, 0.12, 0.92, b=0.03)
        for i in range(9): board(k, -1.12 + i * .28, .3, -.47, .27, .85, .07, DARK, 0, .03)
        for sx in (-1, 1):
            for sz in (-1, 1): log_(k, (sx * 1.26, 0, sz * 0.42), (sx * 1.26, 0.72, sz * 0.42), .075)
            plank(k, sx * 1.27, .72, .01, .2, .08, 1.04, DARK, b=.015)
            log_(k, (sx * 1.26, .45, -.42), (sx * 1.26, .45, .42), .04)
        log_(k, (-1.26, .26, .46), (1.26, .26, .46), .06); log_(k, (-1.26, 1.14, -.47), (1.26, 1.14, -.47), .05)
        for i in (-1, 0, 1):
            with k.use('weave', k.vary('#6e6444', 0.1)):
                soft(k, i * 0.78, 0.3, 0.05, 0.77, 0.2, 0.84, .07, 2, .01, 2)
                with k.at(i * .78, .48, -.33, rx=-.12): soft(k, 0, 0, 0, .76, .62, .2, .08, 2, .03, 2)
