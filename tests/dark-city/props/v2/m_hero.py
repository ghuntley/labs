"""The things the story turns on, and what hands hold most."""
from craft import *

BAKE = mat('*bakelite#161312', rough=.2, bevel=0, tag='body')


# ------------------------------------------------------------------ telephone
def handset_field():
    """Receiver along X, grip at the origin, cups opening toward -Y."""
    grip = sd.path(curve([(-.074, .0, 0), (-.04, .011, 0), (0, .014, 0), (.04, .011, 0), (.074, .0, 0)], 11), [.0145, .0128, .0122, .0128, .0145]).stretch(1, .9, 1.15)
    f = grip
    for s, r in ((-1, .0295), (1, .031)):
        back = spline([(r * .97, -.02), (r * .9, -.012), (r * .72, -.002), (.017, .007), (.011, .012), (0, .0135)], 3)
        prof = [(0, -.029), (r * .5, -.0295), (r * .72, -.032), (r * .9, -.0335), (r, -.031), (r, -.023), (r * .96, -.0215)] + [tuple(q) for q in back]
        cup = sd.lathe(prof, .0007)
        holes = [sd.cyl((0, -.031, 0), .0022, .012)] + [sd.cyl((.008 * math.cos(a), -.031, .008 * math.sin(a)), .002, .012) for a in np.linspace(0, TAU, 7)[:-1]]
        if s < 0: holes += [sd.cyl((.0145 * math.cos(a), -.032, .0145 * math.sin(a)), .0018, .012) for a in np.linspace(0, TAU, 11)[:-1]]
        cup = cup.cut(sd.union(holes).id(1), paint=True)
        f = f.add(cup.rot(rz=s * .32).move(s * .078, .003, 0), .014)
    f = f.add(sd.cap((-.09, -.008, 0), (-.104, -.012, 0), .0065, .0045), .004)
    return f


def handset(m, body=BAKE, tris=2500):
    m.sculpt(handset_field(), .0009, tris, [body, 'matte#050505'])
    m.rub(0, .014, 0, .05, .8)


@model('h:phone', res=512, tris=4000, q=8, dust=0)
def h_phone(m):
    """The receiver: earpiece toward +Z, both cups opening toward -Y."""
    with m.at(0, -.012, 0, ry=-H): handset(m, tris=3000)


def dial(m, r=.04):
    m.round('dial', 0, 0, 0, r, 'f', 'gloss', dens=2.2, k=3)
    with m.at(rx=H):
        m('nickel#8a8a84'); turn(m, [(r * 1.1, -.006), (r * 1.1, .002), (r * 1.06, .005), (r * 1.0, .005), (r * .98, .001)], 40, sharp=.4)
    with m.part('dial', (0, 0, 0), rot=(0, 0, -4.5), by='t', solo=1):
        wheel = sd.cyl((0, 0, 0), r * .96, .003, .0008)
        holes = [sd.cyl((r * 70 / 96 * math.sin(math.radians(60 - i * 27)), 0, -r * 70 / 96 * math.cos(math.radians(60 - i * 27))), r * .15, .01) for i in range(10)]
        wheel = wheel.cut(sd.union(holes + [sd.cyl((0, 0, 0), r * .4, .01)]), .0006)
        with m.at(0, 0, .004, rx=H):
            m(mat('nickel#6e6e68', bevel=0, rough=.34, wk=.6)); m.sculpt(wheel, .0006, 2500)
            m('nickel#c0bcb0'); turn(m, [(r * .43, 0), (r * .43, .003), (r * .39, .0035), (r * .38, .001)], 32)
        m.round('dialcard', 0, 0, .0052, r * .385, 'f', 'paper', dens=2.2, c='#c8c0b0')
    a = math.radians(128); d = V(math.sin(a), math.cos(a), 0)
    m('chrome#c8c8c0'); member(m, [d * r * 1.05 + (0, 0, 0), d * r * 1.05 + (0, 0, .009), d * r * .9 + (0, 0, .011), d * r * .58 + (0, 0, .009)], .006, .0025, up=(d[1], -d[0], 0), n=10, seg=8)


@model(res=1024, tris=7000, midn=3400)
def phone(m):
    """`open` takes the receiver off its cradle; `t` turns the dial."""
    # a moulded body: broad skirt, sloping face, shoulders carrying the cradle
    tilt = math.atan2(.088, .068)
    side = [(-.106, -.02), (.106, -.02), (.106, .02)] + [tuple(q) for q in spline([(.104, .028), (.06, .062), (.016, .096), (-.004, .107), (-.05, .11), (-.082, .107), (-.098, .092), (-.104, .05)], 3)]
    body = sd.extx(side, .19, .016)
    plan = sd.exty(rrect(.188, .214, .05, 6), .4)
    taper = sd.ext([(-.1, -.03), (.1, -.03), (.097, .03), (.07, .115), (-.07, .115), (-.097, .03)], .4)
    body = body.keep(plan, .012).keep(taper, .015).keep(sd.plane((0, -1, 0), -.004), .003)
    body = body.add(sd.exty(rrect(.192, .218, .05, 6), .016, .004).move(0, .012, 0), .004)
    for s in (-1, 1):
        for dz in (-1, 1):
            body = body.add(sd.cap((s * .034, .1, -.046 + dz * .015), (s * .036, .128, -.046 + dz * .022), .0085, .005), .01)
    R = rotX(-tilt); c = V(0, .064, .056); n = R @ V(0, 0, 1)
    body = body.add(sd.cyl((0, -.008, 0), .046, .02, .004).along(n, c), .006).cut(sd.cyl((0, .01, 0), .041, .02).along(n, c))
    m(BAKE); m.sculpt(body, .0013, 3500)
    m('rubber#1a1816')
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl(sx * .06, 0, sz * .07, .012, .005, 8)
    m('bakelite#2a2622')
    for s in (-1, 1): turn(m, [(.006, 0), (.006, .008), (.004, .011), (0, .012)], 10, s * .034, .106, -.046)
    with m.at(c + n * .002, rx=-tilt): dial(m)
    with m.part('receiver', (0, .13, -.046), taken=1):
        with m.at(0, .13, -.046, sc=.9): handset(m, tris=1800)
        m(mat('cloth#2a2420', bevel=0)); flex(m, [(-.092, .119, -.046), (-.106, .09, -.045), (-.106, .04, -.03), (-.1, .012, -.01), (-.085, .015, -.02)], .005, .0023)
    with m.part('offhook', (0, 0, 0), left=.5, show=(.5, 1), aside=1):
        with m.at(.2, .03, .06, ry=1.9, rx=H, sc=.9): handset(m, tris=1200)
        m(mat('cloth#2a2420', bevel=0)); cord(m, [(-.08, .02, -.06), (-.13, .004, -.1), (-.05, .004, -.17), (.12, .004, -.16), (.2, .004, -.1), (.235, .02, -.02)], .0035)
    m.anchor('receiver', (0, .13, -.046))


# ------------------------------------------------------------------ cane
@model('h:cane', res=512, tris=4000, q=6)
def cane(m):
    """Mr. Book's cane: an ebony shaft under a worked silver head."""
    with m.at(rx=H):
        m(mat('*ebony#1a120e', rough=.22)); turn(m, [(.0125, .04), (.0122, .2), (.011, .45), (.0095, .7), (.0082, .86)], 16)
        m('nickel#a8aca8'); turn(m, [(.0088, .85), (.0092, .855), (.0086, .86), (.0082, .895), (.006, .903), (0, .905)], 16)
        # collar
        turn(m, [(.0128, .075), (.0145, .072), (.0135, .068), (.0138, .05), (.0155, .047), (.0145, .043), (.014, .03)], 24, sharp=.3)
    # the head: a lobed, pierced knop
    head = sd.lathe(spline([(0, -.04), (.014, -.037), (.024, -.026), (.027, -.012), (.024, .004), (.017, .018), (.014, .032), (0, .034)], 3))
    lobes = sd.union([sd.ell((.02, -.012, 0), (.009, .02, .008)).rot(ry=a) for a in np.linspace(0, TAU, 9)[:-1]])
    head = head.add(lobes, .006)
    head = head.cut(sd.union([sd.cap((.03, -.03, 0), (.022, .012, .012), .0025).rot(ry=a + .39) for a in np.linspace(0, TAU, 9)[:-1]]), .002)
    head = head.add(sd.torus((0, .022, 0), .016, .003), .002).add(sd.sphere((0, -.04, 0), .006), .003)
    with m.at(rx=H):
        m(mat('nickel#b4b8b4', bevel=0, wear='brass', tarnish=.7, verdigris=0, grime=1.6, dens=2.2)); m.sculpt(head, .0006, 2200)
        m.rub(0, -.02, 0, .03, 1.)
    m.anchor('tip', (0, 0, .9))


# ------------------------------------------------------------------ instruments of the Strangers
OLD_BRASS = mat('*brass#8a7440', tarnish=1.1, rough=.32)


def syringe_(m, fluid='#18a0c8', guard=True):
    br = OLD_BRASS
    with m.at(rx=H):
        m(br)
        turn(m, [(.012, .07), (.0165, .071), (.017, .074), (.0165, .08), (.013, .082), (.0135, .084), (.012, .086), (.012, .092), (.0095, .095), (.0105, .097), (.009, .099), (.009, .106),
                 (.0065, .109), (.0072, .111), (.006, .113), (.0058, .12), (.0038, .124), (.003, .134), (0, .136)], 24, sharp=.4)
        turn(m, [(0, -.012), (.011, -.012), (.014, -.01), (.017, -.006), (.017, .004), (.0145, .007), (.015, .009), (.0165, .011), (.0165, .017), (.013, .02)], 24, sharp=.4)
        m.fx('checker', pitch=.0022, a=[.5, .7, .5], b=[-.5, .7, .5], box=[-.02, -.005, -.02, .02, .003, .02], bump=.8)
        m('glass#eef6f6', th=.003); m.lathe([(.0125, .018), (.0125, .072)], 20)
        with m.part('fluid', (0, .07, 0), scale=(1, .08, 1)):
            m('fluid', fluid); turn(m, [(0, .03), (.0105, .03), (.0105, .07), (0, .07)], 16)
            m.fx('mottle', f=150, mul=1.8, k=.7, lo=0., hi=.3, on='fluid')
        m('chrome#d0d4d8'); turn(m, [(.0012, .134), (.001, .172), (0, .185)], 8)
        with m.part('plunger', (0, 0, 0), move=(0, .037, 0)):
            m('rubber#1a1a1a'); turn(m, [(0, .023), (.011, .023), (.011, .026), (.0102, .027), (.011, .028), (.011, .031), (0, .031)], 16)
            m('steel#b0b0b0'); m.cyl(0, -.062, 0, .0032, .086, 10, caps='')
            m(br); turn(m, [(0, -.065), (.006, -.064), (.007, -.061), (.0045, -.057), (.004, -.054)], 12)
    m(br)
    for i in range(3):
        a = i * TAU / 3 + H; x, y = .0145 * math.cos(a), .0145 * math.sin(a)
        m.tube([(x, y, .017), (x, y, .03), (x, y, .045), (x, y, .06), (x, y, .073)], [.0024, .0017, .0026, .0017, .0024], 6, caps=False)
    # graduations on a strip
    m.box(-.002, .0128, .02, .004, .0134, .07, b=0)
    m.fx('bands', ax=[0, 0, 1], pitch=.005, duty=.2, c='#1a1408', m=0., r=.6, box=[-.003, .012, .024, .005, .015, .068])
    for s in (-1, 1):
        with m.at(s * .014, 0, 0, rz=-s * H): turn(m, [(.005, 0), (.0035, .004), (.004, .008), (.0045, .01)], 10)
        with m.at(s * .036, 0, 0): sweep(m, [(.013 * math.cos(a), 0, .013 * math.sin(a)) for a in np.linspace(0, TAU, 28, endpoint=False)], sup(.0055, .0065, 3, 8), closed=True, up=(0, 1, 0))
    with m.part('thumb', (0, 0, 0), move=(0, 0, .037)):
        m(br)
        with m.at(0, 0, -.076): sweep(m, [( .013 * math.cos(a), 0, .013 * math.sin(a)) for a in np.linspace(0, TAU, 28, endpoint=False)], sup(.0055, .0065, 3, 8), closed=True, up=(0, 1, 0))
    if guard:
        m(br)
        for a in (.35, PI - .35):
            with m.at(0, 0, .1, rz=a):
                m.tube(curve([(.008, 0, 0), (.03, 0, .012), (.05, 0, .03), (.062, 0, .055)], 16), [.0026, .0022, .0018], 6)
                m.tube(curve([(.008, 0, .012), (.025, 0, .03), (.045, 0, .045), (.062, 0, .055)], 14), .0015, 5)
                for k in range(3):
                    t = .3 + k * .22; sp = spiral(.0065, 1.6, 18, 0, 1, .0015, .008 + .054 * t, .055 * t + .008)
                    m.tube(np.c_[sp[:, 0], np.zeros(len(sp)), sp[:, 1]], .001, 4, caps=False)
                m.ball(.062, 0, .056, .0035, 8)
                m.ball(.009, 0, .002, .004, 8)
    m.anchor('tip', (0, 0, .185))


@model('h:syringe', ['plain'], res=512, tris=4500, q=6, midn=2200)
def syringe(m): syringe_(m, '#c02018' if m.v == 'red' else '#18a0c8', m.v != 'bare')


def knife_(m, curved=True):
    met = mat('*steel#7a8084', rough=.34, grime=1.5)
    with m.at(rx=H, sc=(1, 1, .8)):
        m(met)
        turn(m, [(0, -.078), (.006, -.076), (.011, -.072), (.0145, -.066), (.014, -.062), (.011, -.059), (.0125, -.057), (.011, -.054), (.012, -.05)], 20, sharp=.4)
        turn(m, [(.014, .028), (.016, .03), (.021, .033), (.021, .037), (.018, .039), (.019, .041), (.015, .044), (0, .045)], 20, sharp=.4)
        m(mat('*calf#1e1a18', rough=.5)); turn(m, [(.012, -.052), (.0138, -.03), (.0132, 0), (.014, .03)], 16)
        m('brass#8a7a58')
        P = [(.0142 * math.cos(a), -.05 + .078 * a / (TAU * 9), .0142 * math.sin(a)) for a in np.linspace(0, TAU * 9, 150)]
        m.tube(P, .0012, 4, caps=False)
    m(met)
    for s in (-1, 1):
        with m.at(s * .011, 0, .018, rz=-s * H): turn(m, [(.007, 0), (.004, .006), (.005, .013)], 10)
        with m.at(s * .039, 0, .018): sweep(m, [(.016 * math.cos(a), 0, .016 * math.sin(a)) for a in np.linspace(0, TAU, 32, endpoint=False)], sup(.006, .007, 3, 8), closed=True, up=(0, 1, 0))
    L = .22 if curved else .16; bend_ = .1 if curved else 0.
    C = lambda t: bend_ * t ** 2
    W = lambda t: (.019 * (1 - t) ** .8 + .0015) * (1 + (.35 * math.sin(t * PI) if curved else 0))
    secs = []; n = 12
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n; w0 = W(t0)
        for t, k in ((t0, 1.14), (t0 + .012, 1.1), (t1 - .004, .84)):
            w = W(t) if curved else w0; c = C(t)
            secs.append((.042 + t * L, c - w * k, c + (w * .7 if curved else w * k), w * .3 + .0008, .6 if curved else .5))
    secs.append((.042 + L + .012, C(1.05) - .0004, C(1.05) + .0004, .0004, .5))
    # a ground blade: flat spine, hollow bevel to the edge
    R = []
    for z, a, b, t, k in secs:
        y = lambda f: a + (b - a) * f
        R.append([(0, a, z), (t * .35, y(k * .45), z), (t, y(k * .85), z), (t * .8, y(k), z), (t, y(min(.95, k + .1)), z), (t * .4, y(.9), z), (0, b, z),
                  (-t * .4, y(.9), z), (-t, y(min(.95, k + .1)), z), (-t * .8, y(k), z), (-t, y(k * .85), z), (-t * .35, y(k * .45), z)])
    m(mat('steel#b8c0c8', rough=.26, scr=1., wk=1.5, dens=1.5))
    with m.at(rz=H): m.skin(R, 'a')
    m.anchor('tip', (-C(1.05), 0, .054 + L))


@model('h:knife', ['plain'], res=512, tris=3500, q=6, midn=1600)
def knife(m): knife_(m, m.v == 'plain')


# ------------------------------------------------------------------ revolver
@model('h:revolver', res=512, tris=5000, q=8, midn=1800)
def revolver(m):
    """A service revolver. `open` cocks the hammer."""
    gun = mat('*blued#3c4048', bevel=0, rough=.3, wk=1.3)
    G = spline([(.008, .03), (-.02, .034), (-.034, .012), (-.05, -.03), (-.054, -.052), (-.04, -.06), (-.018, -.056), (-.012, -.04), (-.004, -.008), (.012, .016)], 4, True)[:-1]
    grip = sd.extx(G, .028, .007)
    m(mat('wood#5a2e18', bevel=0, grain='y', rough=.35)); m.sculpt(grip, .0007, 1200)
    m.fx('checker', pitch=.0022, a=[0, .94, .34], b=[0, .1, .99], bump=.7, box=[-.02, -.05, -.048, .02, .012, -.006])
    strap = sd.extx([(-.02 + (z + .02) * 1.08, y * 1.05) for z, y in G], .011, .002)
    # frame with its window, top strap, recoil shield
    F_ = [(-.03, .028), (-.03, .045), (-.022, .062), (-.01, .076), (.004, .083), (.062, .083), (.067, .078), (.067, .032), (.055, .024), (.012, .021), (-.01, .022)]
    fr = sd.extx(F_, .017, .0025).add(strap, .004)
    fr = fr.add(sd.rod((0, .056, .006), (0, .056, .013), .0215, .002), .003)
    fr = fr.cut(sd.span((-.03, .0355, .0125), (.03, .0765, .0575), .001))
    fr = fr.cut(sd.span((-.0035, .05, -.04), (.0035, .09, .0)))  # hammer slot
    fr = fr.cut(sd.span((-.0015, .0815, -.02), (.0015, .09, .07)))  # sight groove
    # barrel, rib, underlug, sight
    bar = sd.rod((0, .068, .06), (0, .068, .185), .0105, .001, .0085)
    bar = bar.add(sd.span((-.0035, .072, .064), (.0035, .081, .183), .001), .002).add(sd.span((-.0055, .05, .064), (.0055, .064, .125), .002), .003)
    bar = bar.add(sd.extx([(.165, .08), (.183, .08), (.181, .089), (.176, .089)], .003, .0005), .001)
    bar = bar.cut(sd.rod((0, .068, .15), (0, .068, .2), .0046).id(1), paint=True)
    guard = sd.path(curve([(0, .024, .058), (0, .0, .056), (0, -.008, .035), (0, .0, .016), (0, .022, .012)], 12), .0028).stretch(1.5, 1, 1)
    fr = fr.add(bar, .002).add(guard, .003)
    fr = fr.add(sd.rod((0, .056, .12), (0, .056, .137), .0032, .001)).add(sd.span((.008, .046, -.01), (.012, .054, .002), .0012))
    m.sculpt(fr, .0007, 3000, [gun, 'matte#050505'])
    m.fx('groove', lines=[[(.0085, .03, -.02), (.0085, .03, .01), (.0085, .036, .012)], [(.0085, .03, -.02), (.0085, .05, -.024), (.0085, .07, -.012), (.0085, .077, .012)]], w=.0006)
    m.fx('dots', at=[(.0085, .03, .0), (.0085, .06, -.016), (-.0085, .03, .0)], r=.0022, c='#2a2c30', m=1.)
    m('brass#b08c48')
    for s in (-1, 1): m.ball(s * .0138, -.012, -.024, .0045, 10, sx=.3)
    with m.part('cylinder', (0, .056, .035), by='t', rot=(0, 0, TAU)):
        cy = sd.rod((0, .056, .014), (0, .056, .056), .019, .0015)
        for i in range(6):
            a = i / 6 * TAU; b = a + PI / 6
            cy = cy.cut(sd.cap((.0225 * math.cos(a), .056 + .0225 * math.sin(a), .03), (.0225 * math.cos(a), .056 + .0225 * math.sin(a), .052), .0065), .001)
            cy = cy.cut(sd.rod((.012 * math.cos(b), .056 + .012 * math.sin(b), .04), (.012 * math.cos(b), .056 + .012 * math.sin(b), .06), .0046).id(1), paint=True)
            cy = cy.add(sd.rod((.012 * math.cos(b), .056 + .012 * math.sin(b), .0132), (.012 * math.cos(b), .056 + .012 * math.sin(b), .016), .0052, .0004).id(2))
        m.sculpt(cy, .0006, 1500, [gun, 'matte#050505', 'brass#b08c48'])
    m('steel#55585c'); m.tube(curve([(0, .026, .036), (0, .012, .033), (0, .002, .04)], 8), [.003, .0026, .002], 6, flat=1.4)
    with m.part('hammer', (0, .05, -.012), rot=(-.6, 0, 0)):
        hm = sd.extx(spline([(-.008, .045), (-.012, .068), (-.022, .078), (-.034, .083), (-.037, .079), (-.024, .066), (-.02, .045)], 3, True)[:-1], .006, .001)
        m(mat('steel#55585c', bevel=0)); m.sculpt(hm, .0006, 400)
    m.anchor('muzzle', (0, .068, .185))


# ------------------------------------------------------------------ luggage
def suitcase_(m, style='kh'):
    """Upright case, handle on top. 0.65 x 0.45 x 0.22. The lid is on the +Z side."""
    w, h, d = .64, .39, .21; y0 = .008; zs = .035; top = y0 + h
    body, trimc, met = {'kh': (mat('*canvas#a39a7c', src='acg:Fabric066', size=.25, con=1.6, chroma=0, tag='body', grime=1.2), mat('leather#5a3220', tag='trim'), 'nickel#b0aca0'),
                        'plain': (mat('*suede#6a4428', tag='body', wk=1.3), mat('calf#3e2616', tag='trim'), 'brass#a88848')}[style]
    whole = sd.span((-w / 2, y0, -d / 2), (w / 2, top, d / 2), .022)
    whole = whole.add(sd.ell((0, y0 + h / 2, 0), (w * .7, h * .7, d / 2 + .005)).keep(sd.span((-w / 2 + .01, y0 + .01, -1), (w / 2 - .01, top - .01, 1)), .02), .02)
    def shell(z0, z1, f):
        cut = sd.span((-1, -1, zs + .001), (1, 1, 1)) if f > 0 else sd.span((-1, -1, -1), (1, 1, zs - .001))
        S_ = whole.keep(cut)
        if style == 'kh':
            caps = sd.union([sd.box((sx * w / 2, yy, sz * d / 2), (.05, .05, .05), .03) for sx in (-1, 1) for yy in (y0, top) for sz in (-1, 1)])
            S_ = S_.add(whole.grow(.0018).keep(caps, .001).keep(cut).id(1), .0008)
        else:
            band = sd.union([sd.span((sx * .18 - .016, -1, -1), (sx * .18 + .016, 1, 1)) for sx in (-1, 1)])
            S_ = S_.add(whole.grow(.003).keep(band).keep(cut).id(1), .001)
        # hollow inside
        inner = sd.span((-w / 2 + .012, y0 + .012, -d / 2 + .012), (w / 2 - .012, top - .012, d / 2 - .012), .012)
        S_ = S_.cut(inner.id(2), paint=True)
        m.sculpt(S_, .003, 2600 if f < 0 else 1800, [body, trimc, mat('satin#4a5464' if style == 'kh' else 'satin#6a5a48', dens=.5)])
        zz = z1 if f > 0 else z0
        with m.face('f' if f > 0 else 'b', 0, 0, zz):
            o = [(a, b, 0) for a, b in rrect(w - .07, h - .07, .02, 3, 0, y0 + h / 2)]
            m.fx('stitch', pts=o + o[:1], c='#9a7a58' if style != 'kh' else '#8a8068', w=.001, pitch=.008, on='body', k=.6)
            if style == 'kh':
                for sx in (-1, 1):
                    for yy in ((y0 + .2,) if f < 0 else (y0 + .13, y0 + .27)):
                        o = spline([(0, -.022), (.02, -.016), (.035, -.008), (.07, -.006), (.075, 0), (.07, .006), (.035, .008), (.02, .016), (0, .022)], 3)
                        o = [tuple(p) for p in o]; o = o + [(-a, b) for a, b in o[-2:0:-1]]
                        with m.at(sx * .17, yy, .003):
                            m(trimc); m.ext(o, -.004, .004, b=.0015)
                            m.fx('stitch', pts=[(a * .9, b * .75, .004) for a, b in o + o[:1]], c='#a88868', w=.0008, pitch=.005)
                            m(met)
                            for q in (-.064, .064): m.ball(q, 0, .004, .0055, 10, sz=.5)
        # binding along the seam
        m(met if style == 'kh' else trimc); zf = zs - f * .005
        o = [(a, b, zf) for a, b in rrect(w + .002, h + .002, .022, 4, 0, y0 + h / 2)]
        sweep(m, o, sup(.004, .009, 4, 8), closed=True, up=(0, 0, 1))
    shell(-d / 2, zs, -1)
    # packed clothes
    with m.at(0, y0 + h / 2, zs - .06, rx=H):
        m('cotton#b8b0a0'); cushion(m, -.29, -.03, -.17, -.03, .045, .17, .02, .01, crease=.006, tris=500)
        m('tweed#4a4a50'); cushion(m, -.02, -.03, -.17, .29, .05, .02, .02, .01, crease=.006, tris=400)
        m('wool#7a3430'); cushion(m, .0, -.03, .02, .28, .04, .17, .02, .01, crease=.005, tris=300)
        m('satin#5a2a24'); m.strap(curve([(-.25, .05, -.12), (-.15, .058, -.05), (-.18, .058, .05), (-.08, .05, .13)], 16), .05, .003, (1, 0, .3))
    m(trimc); sweep(m, curve([(-.07, top + .004, -.03), (-.06, top + .038, -.03), (0, top + .046, -.03), (.06, top + .038, -.03), (.07, top + .004, -.03)], 18), sup(.026, .016, 3, 10), [.7, 1, 1.1, 1, .7], up=(0, 1, 0))
    m.rub(0, top + .046, -.03, .06, 1.)
    m(met)
    for s in (-1, 1):
        m.cb(s * .078, top - .002, -.03, .045, .006, .034, b=.002)
        with m.at(s * .072, top + .008, -.03, rz=H): m.ring(0, 0, 0, .012, .0025, 12, 5)
        m.cb(s * .21, top - .05, zs - .003, .07, .05, .006, b=.002)
        m.cb(s * .21, top - .002, zs - .015, .07, .006, .026, b=.002)
        for z in (-.07, .07): m.ball(s * .26, .008, z, .009, 8, sy=.8)
        m.cb(s * .2, y0 - .003, zs, .06, .006, .03, b=.001)
    m.cb(0, top - .04, zs - .003, .06, .04, .006, b=.002)
    with m.part('lid', (0, y0, zs), rot=(1.75, 0, 0), solo=1):
        shell(zs, d / 2, 1)
        m('satin#4a5464' if style == 'kh' else 'satin#6a5a48')
        u, v = np.meshgrid(np.linspace(-.29, .29, 60), np.linspace(0, 1, 8))
        m.grid(np.stack([u, y0 + .03 + v * .2, d / 2 - .016 - .012 * (1 - np.abs(v - .6)) * (.6 + .4 * np.sin(u * 160))], -1), (0, 0, -1))
        m(met)
        for s in (-1, 1):
            m.cb(s * .21, top - .002, zs + .025, .06, .008, .04, b=.002); m.cb(s * .21, top + .004, zs + .005, .024, .006, .04, b=.002)
        if style == 'kh':
            m.decal('kh', 0, top, zs + .04, .07, .035, 't', depth=.01, c='#8a6a2a', metal=.3, rough=.4)
            m.decal('kh', 0, top - .07, d / 2 + .004, .1, .05, 'f', depth=.015, c='#8a6a2a', metal=.3, rough=.4)
    m.fx('mottle', f=5, mul=[.8, .75, .68], k=.5, on='body')
    m.anchor('handle', (0, top + .046, -.03))


@model(v=['plain', 'brown'], res=1024, tris=7000, midn=4000, inside=True, back=1., under=True)
def suitcase(m):
    if m.v == 'brown': m.o['res'] = 512
    suitcase_(m, 'kh' if m.v == 'plain' else 'plain')


def doctorbag_(m, body='#221a16'):
    """Gladstone bag, 0.45 x 0.3 x 0.22."""
    w, d = .44, .21
    hide = mat('*hide' + body, bevel=0, rough=.4, wk=1.1, tag='hide', con=.9, bump=.7)
    L = np.array([(.004, .95, .86), (.02, 1, 1), (.08, 1.005, 1.03), (.13, 1, .95), (.17, .99, .72), (.205, .98, .42), (.228, .97, .17), (.236, .965, .12)])
    Ls = spline(L, 5)
    def ring(y, sx, sz, n=48):
        a = np.linspace(0, TAU, n, endpoint=False); c, s = np.cos(a), np.sin(a); e = 5.
        return np.c_[w / 2 * sx * np.sign(c) * np.abs(c) ** (2 / e), np.full(n, y), d / 2 * sz * np.sign(s) * np.abs(s) ** (2 / e)]
    m(hide); m.loft([ring(.0, .9, .8), ring(.004, .95, .86), ring(.012, .99, .97)], caps='a')
    m('velvet#4a1418'); m.box(-w / 2 + .03, .008, -d / 2 + .025, w / 2 - .03, .014, d / 2 - .025, b=0)
    for i in range(4):
        m('dark#3a200c'); turn(m, [(0, 0), (.018, 0), (.018, .08), (.009, .095), (.009, .11)], 12, -.14 + i * .05, .014, .03)
        m('cork'); m.cyl(-.14 + i * .05, .124, .03, .008, .012, 8)
        m.wrap('lab_vial', -.14 + i * .05, .04, .03, .0185, .03)
    m('nickel'); m.box(.06, .014, -.05, .18, .035, .05, b=.004)
    m('linen#d8d0c0'); m.rod((-.15, .04, -.04), (-.02, .04, -.04), .025, 14)
    for s in (-1, 1):
        with m.part('jawF' if s > 0 else 'jawB', (0, .01, s * d / 2 * .9), rot=(s * .42, 0, 0), solo=1):
            G = []
            for y, sx, sz in Ls:
                a = np.linspace(0, PI, 41); c, sn = np.cos(a), np.sin(a); e = 5.
                G.append(np.c_[w / 2 * sx * np.sign(c) * np.abs(c) ** (2 / e), np.full(41, y), s * d / 2 * sz * np.abs(sn) ** (2 / e)])
            G = np.array(G); P = G.reshape(-1, 3)
            # slouching leather: sag between the frame and the base, creases at the gussets
            t = (P[:, 1] / .236); out = nrm(P * [1, 0, 2.2])
            end = sstep(.15, .21, np.abs(P[:, 0]))
            disp = noise(P * [1, 1.8, 1], 7, 2, 5 + s) * .01 * np.sin(t * PI) + (noise(P * [.5, 2, 2], 16, 2, 9 + s, True) - .6) * .006 * end * np.sin(t * PI)
            disp -= .012 * end * np.sin(t * PI) ** 2
            G2 = (P + out * disp[:, None]).reshape(G.shape); G2[:, [0, -1], 2] = 0
            r_, k_, _ = G2.shape; v = G2.reshape(-1, 3); tri = gridtri(r_, k_)
            fn = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]])
            if (fn * (v[tri].mean(1) - [0, .08, 0])).sum() < 0: tri = tri[:, ::-1]
            m(hide); m.dense(v, tri, 1200)
            m(mat('velvet#4a1418', dens=.5)); m.raw(v * [.985, 1, .96], tri[:, ::-1])
            # frame and handle
            m(hide); sweep(m, [(-w * .485, .236, s * .008), (w * .485, .236, s * .008)], sup(.016, .02, 3, 10), up=(0, 1, 0))
            sweep(m, curve([(-.07, .24, s * .012), (-.058, .282, s * .013), (0, .292, s * .013), (.058, .282, s * .013), (.07, .24, s * .012)], 18), sup(.018, .013, 2.5, 10), [.8, 1, 1.1, 1, .8], up=(0, 1, 0))
            m.rub(0, .29, 0, .06, 1.)
            seam = G2[12] * [1.0, 1, 1.0]
            m(mat('calf#3a2c24')); m.tube(seam[::2], .0028, 5)
            m.fx('stitch', pts=[tuple(p) for p in G2[14][::3]], c='#6a5a48', w=.001, pitch=.007)
            m.fx('stitch', pts=[(-.2, .226, s * .02), (.2, .226, s * .02)], c='#6a5a48', w=.001, pitch=.007)
            m('brass#a88848')
            for q in (-1, 1):
                m.cb(q * .07, .24, s * .012, .022, .01, .016, b=.002)
                with m.at(q * .07, .252, s * .012, rx=H): m.ring(0, 0, 0, .009, .002, 10, 5)
                m.cb(q * w * .475, .222, s * .008, .022, .026, .018, b=.004)
                m.ball(q * .17, .004, s * .07, .008, 8, sy=.6)
            if s > 0:
                with m.at(0, .222, .024, rx=-.5):
                    m.ext(rrect(.056, .036, .006, 3), -.006, .006, b=.002); m.cb(0, .012, 0, .02, .014, .008, b=.002)
                    with m.use('matte#0a0a0a'): m.ext([(-.003, -.01), (.003, -.01), (.0015, -.002), (.004, .003), (0, .007), (-.004, .003), (-.0015, -.002)], .006, .0065, b=0)
    m.anchor('handle', (0, .292, 0))


@model(res=512, tris=5000, midn=2200, q=8, inside=True, back=1., under=True)
def doctorBag(m): doctorbag_(m)
