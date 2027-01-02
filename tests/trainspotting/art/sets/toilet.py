"""The worst toilet in Scotland. The bowl stands at (0, -2.2) in a wide cubicle."""
from _north import *

BZ = -2.2  # centre of the bowl


def bowl(s):
    """A generous, crusted pan with a high cistern. Back toward -Z."""
    prof = [(0, 0), (.15, 0), (.14, .04), (.12, .16), (.15, .26), (.23, .36), (.245, .41), (.24, .44), (.2, .44), (.17, .38), (.12, .3), (.06, .24), (0, .23)]
    with s.at(0, 0, 0, sc=(1, 1, 1.25)):
        s.m('ceramic', '#a89c7c')
        a, k = np.meshgrid(np.linspace(0, 2 * PI, 33), np.arange(len(prof)))
        P = np.array(prof); R, Y = P[k, 0], P[k, 1]
        G = np.stack([R * np.cos(a), Y, R * np.sin(a)], -1)
        f = fbm(np.cos(a) * 2 + k * .3, np.sin(a) * 2, 1.6, 3, 4)
        crust = np.clip((f - .3) * 3.5, 0, 1) * np.where(k > 6, 1, .75) + np.where(k > 8, .5, .1)
        c = s.tint * (1 - np.clip(crust, 0, 1))[..., None] + col('#5a3a14') * np.clip(crust, 0, 1)[..., None]
        s.grid(G, c=c, flip=True)
        s.m('gloss', '#2a2414'); s.lathe([(.135, .315), (0, .315)], 24)
        # what's left of the seat
        s.m('wood', '#3a2a1a')
        s.lathe([(.25, .44), (.255, .465), (.19, .47), (.185, .44)], 20, a0=-.2, a1=PI * 1.1)
    s.m('ceramic', '#8a7a58'); rc(s, 0, .3, -.33, .24, .14, .24, .03)
    s.m('rust', '#6a5a48'); s.tube([(0, 2.0, -.42), (0, .4, -.42), (0, .33, -.36), (0, .33, -.25)], .024, 8)
    for y in (.9, 1.5): s.cbox(0, y, -.45, .1, .03, .08, bev=-1)
    s.m('iron', '#3a3a34'); rc(s, 0, 2.0, -.38, .56, .3, .24, .03); s.cbox(0, 2.3, -.38, .6, .03, .27)
    s.m('rust', '#5a4a3a')
    for k in (-1, 1): s.beam((k * .2, 2.0, -.3), (k * .2, 1.8, -.5), .03)
    s.rod((.2, 2.2, -.3), (.34, 2.2, -.26), .012, 6)
    s.m('chrome', '#8a8478'); s.rod((.34, 2.2, -.26), (.34, 2.05, -.26), .005, 4)


def build():
    Wd, Dp, H = 4.4, 5.4, 2.9
    ops = {'s': [D_(1.2, .95, 2.15, '#5a5040', d=dict(frame='#4a4030', panels=False))], 'e': [W(1.2, .8, .6, 1.8)]}
    s = interior('toilet', Wd, Dp, H, ('decay', '#7a7466'), ('concretefloor', '#4a4438'), ops, 'street', neglect=1.0, ceil=('plaster', '#5a5448'), cornice=False,
                 skirt=None, light=.8, rng=6, fit=dict(frame='#4a4030', cols=2, rows=2), seed=47, dado=('walltile', '#8a8470', 1.4))
    r = s.rng
    s.meta['street'] = 0
    with s.at(0, 0, BZ): bowl(s)
    s.solid(-.25, BZ - .5, .25, BZ + .3, .45)
    s.prop('n_chain', .34, 2.05, BZ - .26, 0, tag='chain', solid=False)

    # cubicle partitions, scarred plywood on a timber frame
    for k in (-1, 1):
        x = k * .95
        s.m('planks', '#5a5446'); s.box(x - .02, .15, -2.7, x + .02, 2.1, -.7, sub=.4)
        s.m('wood', '#4a3a28'); s.cbox(x, 0, -.7, .07, 2.2, .07); s.cbox(x, 2.1, -1.7, .06, .06, 2.0)
        s.solid(x - .04, -2.7, x + .04, -.7, 2.1)
        with s.at(x - k * .022, 0, -1.7, ry=-k * PI / 2):
            stain(s, 'scrawl', -.3, 1.4, .9, .7, .9); stain(s, 'tag', .4, 1.0, .8, .5, .7); stain(s, 'scrawl', .5, 1.7, .6, .5, .8, rot=.1)
            stain(s, 'smear', -.5, .6, .8, .6, .8); stain(s, 'drip', 0, 1.2, 1.2, 1.6, .6)
            s.m('matte', '#1a1a2a'); letters(s, 'ABANDON HOPE' if k < 0 else 'I WAS HERE 1974', 0, 1.85, .07, .006, jit=.15)
    s.m('wood', '#4a3a28'); s.box(-.98, 2.16, -.73, .98, 2.22, -.67)
    # the door hangs off one hinge
    with s.at(-.93, .12, -.68, ry=-1.9, rz=.04):
        s.m('planks', '#5e5848'); s.box(0, 0, -.02, .8, 1.9, .02, sub=.4)
        for sg in (0, 1):
            with s.at(.4, 0, .022 if sg else -.022, ry=0 if sg else PI):
                stain(s, 'scrawl', 0, 1.2, .7, .9, .9); s.m('matte', '#e0d8c0'); flat(s, -.14, 1.3, .14, 1.68, .012)
                s.m('matte', '#1a1a1a'); letters(s, 'LAST WILL', 0, 1.6, .028, .014, jit=.1)
                for i in range(8): flat(s, -.11, 1.55 - i * .03, .11 - r.uniform(0, .1), 1.558 - i * .03, .014)
        s.m('metal', '#777770'); s.cbox(.72, .95, 0, .05, .1, .07)
    A(s, 'will', -1.3, .5, -1.2, -.3)
    # an empty roll holder and a brush
    with s.at(.93, 0, -1.9, ry=W_):
        s.m('rust', '#6a6050'); s.cbox(0, .75, .01, .16, .1, .02); s.rod((-.07, .8, .08), (.07, .8, .08), .008, 5)
        s.m('matte', '#8a7050'); s.rod((-.05, .8, .08), (.05, .8, .08), .022, 8)
    s.m('plastic', '#8a8470'); s.cyl(-.6, 0, -2.5, .06, .14, 10); s.rod((-.6, .1, -2.5), (-.55, .4, -2.45), .01, 5)

    # a second, dead cubicle to the east, boarded shut
    s.m('planks', '#544e42'); s.box(.98, 0, -.72, 2.2, 2.1, -.68, sub=.4); s.solid(.95, -2.7, 2.2, -.68, 2.1)
    with s.at(1.6, 0, -.678):
        s.m('matte', '#d8d0b0'); flat(s, -.25, 1.3, .25, 1.6, .01); s.m('matte', '#a01c1c'); letters(s, 'OUT OF', 0, 1.47, .07, .012, jit=.1); letters(s, 'ORDER', 0, 1.36, .07, .012, jit=.1)
        stain(s, 'scrawl', 0, .8, 1.0, .6, .8); stain(s, 'drip', .2, 1.0, 1, 1.6, .8)
    # junk in the west corner
    binbag(s, -1.7, 0, -2.3, 1.1); binbag(s, -1.5, 0, -1.8, .9); carton(s, -1.9, 0, -1.5, .4, .5, .4, .4, '#6a5a40')
    with s.at(-1.6, 0, -1.2): bucket(s, '#6a6a60', '#2a2414')
    s.m('wood', '#8a7050'); s.rod((-1.6, .1, -1.2), (-2.1, 1.5, -1.4), .014, 6)
    s.solid(-2.2, -2.7, -.95, -1.1, 1)

    # the sink on the west wall
    with wallat(s, 'w', 1.2):
        basin(s, '#a89c80', ('rust', '#6a5a48'))
        s.m('gloss', '#3a3420'); s.lathe([(.15, .775), (0, .775)], 14, 0, 0, .22)
        s.m('wood', '#3a3028'); s.box(-.3, 1.25, .02, .3, 1.85, .05, skip='b'); s.m('chrome', '#6a6a60'); flat(s, -.27, 1.28, .27, 1.82, .052)
        stain(s, 'crack', .05, 1.55, .5, .5, 1, .056); stain(s, 'smear', 0, 1.5, .5, .5, .8, .058)
        stain(s, 'rust', 0, .5, .6, .8, .9, .03)
        s.m('paint', '#8a8478'); s.box(.5, 1.1, .02, .8, 1.35, .22, skip='b'); s.m('chrome', '#777770'); s.cyl(.65, 1.04, .14, .04, .07, 8)  # hand dryer
        pipe(s, [(-.9, 0, .06), (-.9, .6, .06), (-.1, .6, .06), (-.1, .72, .1)], .012, '#6a5a48', 'rust')
    s.effect('steam', -1.95, .85, 1.2, s=.5)
    A(s, 'sink', -1.3, 1.2, ry=W_)
    # a trough urinal on the east wall
    with wallat(s, 'e', 1.0):
        s.m('metal', '#7a7a70'); s.box(-.8, .3, .02, .8, 1.3, .06, skip='b'); s.box(-.8, .3, .02, .8, .45, .35)
        s.m('gloss', '#6a5a20'); ground(s, -.75, .08, .75, .3, .452)
        for k in (-.8, .8): s.m('metal', '#7a7a70'); s.box(k - .01, .3, .02, k + .01, 1.3, .35)
        pipe(s, [(-.7, 1.35, .1), (.7, 1.35, .1), (.7, 2.2, .1)], .012, '#7a5a3a', 'rust')
        s.m('plastic', '#8a8478'); s.box(.4, 2.2, .02, 1.0, 2.5, .25, skip='b')
        stain(s, 'rust', 0, .9, 1.4, .8, .9, .065); s.solid(-.8, 0, .8, .35, 1.3)

    # pipes along the ceiling and down the back
    pipe(s, [(-2.2, 2.6, -2.55), (2.2, 2.6, -2.55)], .05, '#4a4038', 'rust'); pipe(s, [(-.7, 0, -2.6), (-.7, 2.6, -2.6)], .055, '#3a3630', 'iron')
    pipe(s, [(.6, 2.9, -2.62), (.6, 2.4, -2.62), (.2, 2.4, -2.62), (.2, 2.3, -2.6)], .015, '#7a5a3a', 'rust')
    with wallat(s, 'n', 0):
        stain(s, 'drip', 0, 1.9, 1.6, 1.6, .9); stain(s, 'mould', -.5, 2.3, .9, .8, .9); stain(s, 'smear', .3, .9, 1.2, 1.0, .9, .03); stain(s, 'scrawl', -.45, 1.65, .6, .4, .8)
        for i in range(7):  # missing tiles
            x, y = round(r.uniform(-.8, .8) / .15) * .15, round(r.uniform(.3, 1.2) / .15) * .15
            s.m('concrete', '#5a544a'); flat(s, x, y, x + .15, y + .15, .028)
    for side, c in (('w', -.2), ('e', 2.2), ('s', -.8), ('s', .2)):
        with wallat(s, side, c):
            stain(s, r.choice(['scrawl', 'tag', 'tag2']), 0, 1.8, 1.0, .6, .8); stain(s, 'mould', .2, 2.5, 1, .7, .8); stain(s, 'smear', 0, .7, 1, .8, .8, .03)
    with wallat(s, 's', 1.2):
        s.m('matte', '#c8c0a0'); flat(s, -.2, 1.5, .2, 1.7, -.07); s.m('matte', '#111111'); letters(s, 'GENTS', 0, 1.56, .08, -.068)
    # standing water and sodden paper
    for x, z, w in ((0, -1.6, .7), (.4, -.3, .6), (-1.5, 1.3, .5), (.8, 1.2, .8), (-.3, 1.8, .5)):
        s.m('gloss', '#1e1a10'); ph = r.uniform(0, 6)
        s.face([(x + w * (1 + .25 * math.sin(a * 3 + ph)) * math.cos(a), .006, z + w * .8 * (1 + .25 * math.cos(a * 2 + ph)) * math.sin(a)) for a in np.linspace(0, 2 * PI, 17)[:-1]], (0, 1, 0))
        spill(s, 'spill', x, z, w * 2.4, a=.8, y=.01, rot=ph)
    for i in range(26):
        x, z = r.uniform(-2, 2), r.uniform(-2.5, 2.5)
        if abs(x) > .9 and z < -.6: continue
        s.m('matte', r.choice(['#a89c80', '#8a7c60', '#c8bca0'])); heapof(s, x, .015, z, r.uniform(.08, .2), .04, r.uniform(.06, .14), seed=i, ry=i)
    litter(s, -2, -.6, 2, 2.5, 14, ('slip', 'butt', 'can', 'news'))
    peel(s, -1.8, 1.8, H, 9, '#5a5448', 4, -2.3, 2.3)
    # one sick tube and a bare bulb over the cubicle
    striplight(s, .2, 1.0, H, 0, 1.3, 7, '#8aa888', '#b8d8b0', 1.2)
    shade(s, .2, 2.5, -1.5, H, '#c8b080', 1.1, 5, '#d8d0a0', 'bulb')
    s.light(-.5, 1.6, -.2, '#a8c0b0', .5, 5, 'fill')
    s.effect('motes', 0, 0, 0, r=2)
    A(s, 'bowl', 0, BZ + .75, ry=N); A(s, 'seat', 0, BZ + .05, ry=S_); A(s, 'cubicle', 0, -.5, ry=N)
    A(s, 'start', 1.1, 2.0, ry=PI); A(s, 'door', 1.2, 2.2, ry=S_); A(s, 'mid', -.5, .6, ry=E); A(s, 'mid2', .6, .6, ry=W_)
    for i in range(6):
        a = i / 6 * 2 * PI; A(s, f's{i}', math.sin(a) * .9, .8 + math.cos(a) * .8, 0, .8)
    grime(s, 1.0, mats={'decay', 'walltile', 'plaster', 'concretefloor', 'planks'}, seed=11, tint=(1, .9, .7))
    return planned(s)
