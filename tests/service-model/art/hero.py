"""Charles, the valet."""
from body import *

WHITE, PEARL, DARK, GUN, GOLD = '#e9e6df', '#cfcac0', '#26272b', '#55585e', '#c9a25a'


def valet(name='valet'):
    J = rig(wide=0.93, hip=1.0)
    m = Model(name, J)
    G = groups(m, 'suit', 'warpaint', 'crack')
    m.extra.update(grime=0.05)
    W = lambda g, **kw: m.add(g, WHITE, 'plastic', 0.6, **kw)
    P = lambda g, **kw: m.add(g, PEARL, 'satin', 0.6, **kw)
    D = lambda g, **kw: m.add(g, DARK, 'rubber', 0.3, **kw)
    M = lambda g, **kw: m.add(g, GUN, 'metal', 0.4, **kw)
    Au = lambda g, **kw: m.add(g, GOLD, 'metal', 0.2, **kw)

    # ---- trunk: one tailored form, split into pelvis, waist and cuirass
    sk = torso_skin(m)
    F = Form([(.84, .06, (.05, .05)), (.88, .125, (.085, .095)), (.95, .152, (.1, .112)), (1.02, .138, (.095, .1)), (1.1, .122, (.092, .088)), (1.18, .135, (.105, .095), -.005),
              (1.27, .162, (.128, .11), -.01), (1.35, .176, (.134, .118), -.015), (1.42, .172, (.115, .11), -.02), (1.465, .135, (.088, .09), -.02), (1.5, .07, (.06, .062), -.015)], e=2.4)
    m.add(F.shell(.86, 1.47, -.018, 16, 8), DARK, 'rubber', skin=sk)
    with m.on('hips'):
        W(F.shell(.84, 1.0, 0, 28, 8))
        Au(F.shell(.992, 1.002, .003, 28, 1, caps=False))
    # waist: three overlapping lames
    for i, (y0, y1) in enumerate(((1.008, 1.07), (1.066, 1.128), (1.124, 1.19))):
        m.add(F.shell(y0, y1, .002 + i * .001, 24, 3, lip=.012), PEARL if i == 1 else WHITE, 'satin' if i == 1 else 'plastic', bone='spine' if i < 2 else 'chest')
    m.add(F.shell(1.0, 1.2, .006, 4, 6, arc=(-12, 12), lip=.01), DARK, 'rubber', skin=sk)
    m.add(F.shell(1.0, 1.2, .006, 4, 6, arc=(168, 192), lip=.01), DARK, 'rubber', skin=sk)
    with m.on('chest2'):
        W(F.shell(1.185, 1.5, .004, 32, 12))
        # inlaid waistcoat of darker satin, edged in gold
        vw = lambda t: 6 + 44 * math.sin(t * 2.2) ** 1.2
        vee = lambda t: (90 - vw(t), 90 + vw(t))
        m.add(F.shell(1.19, 1.44, .008, 14, 10, arc=vee, lip=.006), '#3b3d44', 'satin', 0.4)
        for sg in (-1, 1):
            Au(F.line([(1.19 + .25 * t, 90 + sg * vw(t)) for t in np.linspace(0, 1, 8)], .0035, .009))
        for i in range(3): Au(cap(F.front(0, 1.25 + i * .05, .008), .008, (0, 0, 1), .005, 10))
        m.add(cap(F.front(0, 1.405, .008), .013, (0, .3, 1), .006), '#a8dcff', 'glow', 0.5)
        Au(torus(.016, .0035, 16, 6).rot(73).move(F.front(0, 1.405, .01)))
        # back
        P(F.shell(1.22, 1.44, .009, 10, 8, arc=(235, 305), lip=.006))
        for i in range(5): D(F.shell(1.27 + i * .03, 1.282 + i * .03, .011, 6, 1, arc=(255, 285), lip=.004))
        Au(F.line([(1.2, 270), (1.26, 270)], .004, .008))
        W(loft([(1.47, .09, .08, 0, -.015), (1.51, .068, .064, 0, -.012), (1.525, .064, .06, 0, -.012)], n=20, arc=(125, 415), caps=False), two=True)
    with m.on('neck'):
        D(cyl(.04, .12, 12, y0=1.47).move(0, 0, -.01))
        for i in range(4): M(torus(.041, .006, 14, 5).move(0, 1.51 + i * .02, -.01))
        M(rod((.04, 1.48, -.03), (.034, 1.6, -.01), .008), both=True)

    # ---- head
    hc = V(0, 1.672, .012)
    with m.on('head'), m.at((0, -.018, .004)):
        D(ball(.085, 16, 10, (.9, 1.25, 1.1), hc))
        P(loft([(1.585, .05, (.06, .07)), (1.625, .076, (.08, .1)), (1.69, .086, (.09, .11)), (1.75, .081, (.088, .102)), (1.792, .057, (.066, .072)), (1.81, .02, .025)], n=24, sub=2))
        fc = hc + V(0, -.004, .014)
        W(mod(face_shell(fc, .083, .124, .1, n=36, m=30, feat=1.25, jaw=.74), ('solid', .006)), sharp=80)
        m.add(ball(.0125, 12, 8, (1.3, .72, .5), fc + V(.035, .015, .083)), '#d9dde2', 'plastic', 0.1, both=True)
        Au(cap(hc + V(.083, 0, -.015), .027, (1, 0, 0), .012), both=True)
        D(cap(hc + V(.094, 0, -.015), .015, (1, 0, 0), .004), both=True)
        Au(tube([(0, 1.785, .07), (0, 1.812, .0), (0, 1.783, -.082), (0, 1.71, -.112), (0, 1.63, -.102)], .004, 6, sub=3))
        g = G['warpaint']
        for sx in (1, -1):
            m.add(tube([(sx * .066, 1.735, .092), (sx * .04, 1.718, .113), (sx * .012, 1.698, .12)], .007, 6, .005, sub=2, flat=.4), '#15110e', 'rubber', grp=g)
        zz = [(x, 1.598 + (.012 if i % 2 else -.01), .116 - abs(x) * .55) for i, x in enumerate(np.linspace(-.045, .045, 9))]
        m.add(tube(zz, .004, 5), '#15110e', 'rubber', grp=g)
        g = G['crack']
        m.add(tube([(.02, 1.78, .088), (.03, 1.74, .11), (.022, 1.71, .115), (.036, 1.683, .112), (.03, 1.65, .114), (.045, 1.61, .1)], .0025, 4), '#111111', 'rubber', grp=g)
        m.add(ball(.015, 10, 6, (1.3, .8, .7), fc + V(.035, .015, .086)), '#0c0c0c', 'lens', 0, grp=g)

    # ---- arms
    ua, fa, ha = J['uaL'], J['faL'], J['handL']
    with m.on('clavL'):
        D(rod(J['clavL'], ua, .03), both=True)
    with m.on('uaL'):
        D(ball(.05, 14, 8, c=ua), both=True)
        W(limb(ua + V(-.03, .012, 0), ua + V(.09, .0, 0), [(0, .03, .035), (.2, .058, .06), (.55, .06, .06), (.9, .05, .05), (1, .04, .04)], n=18), both=True)
        Au(limb(ua + V(.075, .002, 0), ua + V(.083, .002, 0), [(0, .053, .053), (1, .052, .052)], n=18, sub=0), both=True)
        D(rod(ua, fa, .028), both=True)
        W(limb(ua, fa, [(.3, .036, .038), (.36, .044, .045), (.6, .045, (.048, .043)), (.85, .037, .038), (.9, .03, .03)], n=16), both=True)
    with m.on('faL'):
        M(hinge(fa, .032, .06, (0, 1, 0)), both=True)
        Au(cap(fa + V(0, .03, 0), .02, (0, 1, 0), .006), both=True); Au(cap(fa - V(0, .03, 0), .02, (0, -1, 0), .006), both=True)
        D(rod(fa, ha, .022), both=True)
        W(limb(fa, ha, [(.1, .03, .032), (.16, .04, .042), (.35, .042, .043), (.8, .03, .032), (.93, .026, .029), (.96, .022, .025)], n=16), both=True)
        P(limb(fa, ha, [(.25, .045, .046), (.6, .039, .04)], n=8, arc=(140, 220), caps=False, sub=1), both=True, two=True)
        Au(limb(fa, ha, [(.9, .029, .032), (.93, .028, .031)], n=16, sub=0), both=True)
    D(ball(.02, 8, 6, c=ha), bone='handL', both=True)
    hand(m, WHITE, 'plastic', GUN)

    # ---- legs
    th, sh, ft = J['thL'], J['shL'], J['ftL']
    with m.on('thL'):
        D(ball(.06, 12, 8, c=th), both=True); D(rod(th, sh, .035), both=True)
        W(limb(th, sh, [(.08, .06, .065), (.15, .076, (.085, .08)), (.4, .076, (.088, .078)), (.75, .058, (.064, .058)), (.88, .048, .05), (.92, .04, .04)], n=18, e=2.3), both=True)
        Au(tube([th + V(.078, -.08, 0), th + V(.078, -.16, 0), sh + V(.058, .1, 0)], .004, 5, sub=2), both=True)
    with m.on('shL'):
        M(hinge(sh, .042, .075), both=True)
        Au(cap(sh + V(.037, 0, 0), .026, (1, 0, 0), .008), both=True)
        W(limb(sh + V(0, .05, .045), sh + V(0, -.06, .05), [(0, .02, .01), (.3, .042, .025), (.7, .036, .022), (1, .015, .01)], n=12), both=True)
        D(rod(sh, ft, .028), both=True)
        W(limb(sh, ft, [(.1, .04, .042), (.16, .052, (.055, .062)), (.35, .055, (.055, .072)), (.7, .04, (.042, .045)), (.9, .034, .036), (.94, .03, .03)], n=18, e=2.3), both=True)
        Au(limb(sh, ft, [(.86, .037, .039), (.89, .036, .038)], n=16, sub=0), both=True)
    D(ball(.03, 8, 6, c=ft), bone='ftL', both=True)
    foot(m, WHITE, 'plastic', DARK)

    # ---- the valet's livery, left folded at the door
    m.group = G['suit']
    COAT, WAIST, SHIRT = '#1d1f26', '#6b6258', '#efede6'
    C = Form([(.93, .172, (.125, .135)), (1.0, .158, (.115, .12)), (1.1, .142, (.11, .105)), (1.18, .152, (.122, .112), -.005), (1.27, .178, (.145, .128), -.01),
              (1.35, .192, (.152, .135), -.015), (1.42, .19, (.133, .128), -.02), (1.47, .15, (.105, .108), -.02), (1.505, .085, (.075, .078), -.015)], e=2.4)
    m.add(C.shell(.93, 1.505, 0, 32, 16, caps=False), COAT, 'cloth', skin=sk, two=True)
    m.add(C.shell(.95, 1.0, -.004, 20, 2), COAT, 'cloth', bone='hips')
    vee = lambda t: (90 - (10 + 16 * t), 90 + (10 + 16 * t))
    m.add(C.shell(.95, 1.47, .005, 10, 14, arc=vee, lip=.006), WAIST, 'cloth', skin=sk)
    m.add(C.shell(1.36, 1.5, .009, 8, 6, arc=lambda t: (90 - 22 * t - 1, 90 + 22 * t + 1), lip=.005), SHIRT, 'cloth', bone='chest2')
    for sg in (1, -1):
        m.add(C.shell(1.27, 1.49, .013, 4, 10, arc=lambda t, sg=sg: sorted((90 + sg * (8 + 16 * t), 90 + sg * (10 + 34 * math.sin(min(1, t * 1.1) * 2.4)))), lip=.01), '#121318', 'satin', bone='chest2')
        m.add(prism([(0, 1.478), (sg * .034, 1.494), (sg * .034, 1.462)], .012, .003, 1).move(C.front(0, 1.478, .012) * [0, 0, 1]), '#0e0e10', 'satin', bone='chest2')
    for i in range(4): m.add(cap(C.front(0, 1.08 + i * .065, .005), .007, (0, 0, 1), .005, 8), GOLD, 'metal', bone='spine' if i < 2 else 'chest')
    m.add(loft([(1.49, .075, .07, 0, -.012), (1.54, .064, .062, 0, -.01)], n=20, caps=False), SHIRT, 'cloth', bone='chest2', two=True)
    coat_skirt(m, .97, .5, (.168, .135), (.21, .19), COAT, arc=(200, 340), n=16, rows=8, folds=.006)
    m.add(limb(ua + V(-.04, .01, 0), fa, [(0, .04, .045), (.15, .068, .068), (.4, .056, .057), (1.02, .046, .047)], n=16, caps=False), COAT, 'cloth', bone='uaL', both=True, two=True)
    m.add(ball(.047, 12, 8, c=fa), COAT, 'cloth', bone='faL', both=True)
    m.add(limb(fa, ha, [(0, .047, .048), (.3, .049, .05), (.92, .037, .039)], n=16, caps=False), COAT, 'cloth', bone='faL', both=True, two=True)
    m.add(limb(fa, ha, [(.9, .034, .036), (1.0, .032, .034)], n=14, sub=0, caps=False), SHIRT, 'cloth', bone='faL', both=True, two=True)
    m.add(limb(th, sh, [(-.05, .08, .09), (.2, .088, (.098, .092)), (.6, .078, .085), (1.02, .068, .075)], n=16, caps=False), '#3a3b40', 'cloth', bone='thL', both=True, two=True)
    m.add(ball(.07, 12, 8, (1, 1, 1.1), sh), '#3a3b40', 'cloth', bone='shL', both=True)
    m.add(limb(sh, ft, [(0, .068, .075), (.3, .066, (.068, .082)), (1.08, .056, .062)], n=16, caps=False), '#3a3b40', 'cloth', bone='shL', both=True, two=True)
    m.add(F.shell(.84, 1.0, .01, 20, 6), '#3a3b40', 'cloth', bone='hips')
    m.group = 0
    return m


MODELS = {'valet': valet}
