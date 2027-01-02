"""The humanoid cast."""
from body import *
from wonk import wonk
from birdbot import birdbot

GOLD, STEEL, IRON, BLACK = '#c8a050', '#8d9196', '#3a3c40', '#1c1c1e'


def footman():
    """A bronze footman of classical pretension."""
    BR = '#a8743c'
    B = Biped('footman', BR, 'metal', core='#4a3524', joint='#6b4a2a', bulk=1.08, wide=1.05, grime=.3, wear=.3)
    m = B.m; F = B.body(split=False, chest=1.1, waist=.9)
    B.neck(.05, BR, 'metal'); B.arms(r=1.1, soft=True, glove=True); B.legs(r=1.08, soft=True, sole='#4a3524')
    for sx in (1, -1):
        m.add(ball(1, 14, 8, (.07, .05, .03), F.front(sx * .075, 1.35, -.008)), BR, 'metal', .3, bone='chest2')
        for i in range(3): m.add(ball(1, 10, 6, (.03, .025, .015), F.front(sx * .035, 1.24 - i * .055, -.004)), BR, 'metal', .3, bone='chest' if i == 0 else 'spine')
    m.add(F.shell(1.0, 1.04, .008, 24, 1, lip=.01), '#d0a050', 'gilt', bone='hips')
    m.add(F.shell(1.2, 1.46, .012, 6, 10, arc=lambda t: (20 + 110 * t, 50 + 110 * t), lip=.01), '#d0a050', 'gilt', skin=B.sk)
    coat_skirt(m, 1.02, .74, (.165, .125), (.21, .17), '#8f6232', 'metal', arc=(0, 360), n=36, rows=4, folds=.012, nf=18)
    B.skull(BR, 'metal', feat=1.4, jaw=.78)
    B.eyes('#e8dcc0', 'plastic', .011, dz=.1)
    hc = B.hc
    m.add(ball(1, 16, 10, (.09, .1, .112), hc + V(0, .035, -.012)), '#7a5228', 'metal', bone='head')
    for i in range(18):
        a = math.radians(i * 20); p = hc + V(math.cos(a) * .093, .06 + .01 * math.sin(a), math.sin(a) * .113)
        m.add(ball(1, 6, 4, (.022, .008, .01)).rot(0, -i * 20 + 90, 30).move(p), '#d8b060', 'metal', .2, bone='head')
    return m


def george():
    """A footman weathered down to a chrome skull."""
    B = Biped('george', '#6d6a62', 'rust', core='#2e2c2a', joint='#55524c', grime=.6, rust=.5)
    m, J = B.m, B.J; F = B.body()
    B.neck(); B.arms(hc='#77736c', hk='metal'); B.legs()
    B.garment(F, '#3c4048', 'cloth', 1.0, 1.5, .02, arc=lambda t: (110 + 20 * math.sin(t * 9), 420))
    m.add(limb(J['uaL'], J['faL'], [(0, .06), (.7, .05)], n=10, arc=(0, 250), caps=False), '#3c4048', 'cloth', bone='uaL', two=True)
    hc = B.hc
    with m.on('head'):
        m.add(ball(1, 18, 12, (.075, .1, .095), hc + V(0, .015, -.005)), '#b8bcc0', 'chrome', .8)
        m.add(rbox(.09, .05, .08, .015, hc + V(0, -.085, .04)), '#a0a4a8', 'chrome', .8)
        m.add(ball(.02, 10, 6, c=hc + V(.032, .005, .075)), BLACK, 'rubber', both=True)
        m.add(ball(.008, 8, 6, c=hc + V(.032, .005, .092)), '#ffb060', 'glow', .4, both=True)
        for i in range(6): m.add(box(.01, .018, .01, hc + V(-.03 + i * .012, -.06, .085)), '#cfcfcf', 'chrome')
        m.add(loft([(hc[1] - .02, .08, .1, 0, hc[2]), (hc[1] + .08, .075, .09, 0, hc[2])], n=8, arc=(150, 260), caps=False), '#b08a70', 'skin', two=True)
    return m


def japes():
    """Uncle Japes: a bare grey chassis."""
    B = Biped('japes', '#8e9092', 'satin', core='#55575a', joint='#6a6c70', bulk=.92, grime=.35)
    m = B.m; B.body(waist=.85, chest=.92); B.neck(); B.arms(pad=.8); B.legs(r=.9)
    m.add(ball(1, 20, 14, (.085, .12, .1), B.hc), '#9a9c9e', 'satin', bone='head')
    m.add(torus(.1, .012, 20, 6).scale(1, 1, 1).move(0, 1.5, -.01), '#7a4a48', 'cloth', bone='chest2')  # the last ruff of a costume
    return m


def endo():
    """A stripped skeletal frame."""
    B = Biped('endo', '#6e6a64', 'metal', core='#2c2a28', joint='#4a4744', grime=.5, rust=.4)
    m, J = B.m, B.J
    G = groups(m, 'nest', 'eye')
    S = lambda g, **kw: m.add(g, '#77736c', 'metal', .8, **kw)
    S(rod((0, .9, -.04), (0, 1.5, -.04), .022, n=8), skin=B.sk)
    for i in range(10): m.add(cyl(.035, .025, 8, y0=.95 + i * .055).move(0, 0, -.04), '#4a4744', 'metal', skin=B.sk)
    S(rbox(.26, .08, .12, .02, (0, .92, -.01)), bone='hips')
    for i in range(5):
        y = 1.22 + i * .05; w = .13 + .02 * math.sin(i / 4 * 3)
        S(tube([(0, y, -.05), (w, y - .01, -.02), (w * .9, y - .03, .08), (.02, y - .04, .11)], .009, 6, sub=3), bone='chest2', both=True)
    S(box(.04, .22, .02, (0, 1.3, .11), .005), bone='chest2')
    S(rod((-.2, 1.44, -.025), (.2, 1.44, -.025), .02, n=8), bone='chest2')
    m.add(rbox(.1, .12, .08, .01, (0, 1.3, .02)), '#3a3836', 'paint', bone='chest2')
    B.neck(.025, '#77736c', 'metal')
    for a, b, bn, r in (('uaL', 'faL', 'uaL', .018), ('faL', 'handL', 'faL', .015), ('thL', 'shL', 'thL', .024), ('shL', 'ftL', 'shL', .02)):
        S(rod(J[a], J[b], r, n=8), bone=bn, both=True)
        o = V(0, 0, -.03) if a in ('uaL', 'faL') else V(.035, 0, 0)
        m.add(rod(J[a] + o, (J[a] + J[b]) / 2 + o, r * .7, n=6), '#a0a0a0', 'chrome', bone=bn, both=True)
        m.add(ball(r * 1.9, 10, 6, c=J[a]), '#4a4744', 'metal', bone=bn, both=True)
    hand(m, '#77736c', 'metal', s=1.0)
    m.add(box(.09, .05, .22, (J['ftL'][0], .03, .03), .01), '#5a5650', 'metal', bone='ftL', both=True)
    m.add(rod(J['ftL'], (J['ftL'][0], .04, 0), .02), '#5a5650', 'metal', bone='ftL', both=True)
    hc = B.hc
    with m.on('head'):
        S(ball(1, 16, 10, (.075, .1, .095), hc + V(0, .01, 0)))
        S(rbox(.1, .04, .09, .01, hc + V(0, -.09, .03)))
        m.add(ball(.022, 10, 6, c=hc + V(.032, .01, .078)), '#050505', 'rubber', both=True)
        m.add(ball(.014, 10, 6, c=hc + V(.032, .01, .09)), '#d0d4d8', 'chrome', grp=G['eye'])
        m.add(ball(.012, 8, 6, c=hc + V(.032, .01, .09)), '#ff7a30', 'glow', .5, both=True)
    m.add(mod(ball(1, 12, 8, (.1, .07, .08), (0, 1.0, .03)), ('disp', .04, .05)), '#6b5a40', 'fur', bone='hips', grp=G['nest'])
    return m


def admin():
    """A Central Services administrator: blocky, domed, clamp-handed."""
    C = '#5f6b73'
    B = Biped('admin', C, 'paint', core='#25282b', joint='#77797c', bulk=1.7, wide=1.75, hip=1.7, arm=1.25, leg=.85, torso=1.35, grime=.35, wear=.6)
    m, J = B.m, B.J; h = J['hips'][1]
    with m.on('hips'): m.add(box(.5, .22, .34, (0, h + .02, 0), .04), '#3d444a', 'paint')
    m.add(cyl(.17, .25, 14, y0=h + .1), '#25282b', 'rubber', bone='spine')
    cy = J['chest2'][1]
    with m.on('chest2'):
        m.add(box(.78, .62, .5, (0, cy, 0), .06, 2, taper=(1.12, 1.05)), C, 'paint', .6)
        m.add(box(.6, .3, .05, (0, cy + .05, .26), .02), '#737f87', 'paint', .6)
        m.add(box(.7, .08, .52, (0, cy - .22, 0), .01), '#d0a020', 'hazard')
        m.add(text('ADMIN', .09, .006).move(0, cy + .1, .288), '#e6e2d6', 'paint')
        m.add(box(.2, .05, .02, (0, cy - .02, .29)), '#ffb040', 'glow', .4)
        m.add(box(.5, .4, .15, (0, cy, -.3), .03), '#4a535a', 'paint')
        for i in range(4): m.add(box(.4, .03, .03, (0, cy - .12 + i * .08, -.38)), BLACK, 'rubber')
    hc = V(0, cy + .36, .02)
    with m.on('head'):
        m.add(ball(1, 20, 8, (.17, .13, .17), hc, lat=(0, 90)), '#4a535a', 'paint')
        m.add(cyl(.175, .05, 20, y0=hc[1] - .05).move(0, 0, .02), '#25282b', 'metal')
        m.add(loft([(hc[1] - .04, .18), (hc[1] - .01, .18)], n=10, arc=(50, 130), caps=False).move(0, 0, .02), '#ff5030', 'glow', .6, two=True)
    ua, fa, ha = J['uaL'], J['faL'], J['handL']
    m.add(box(.26, .28, .32, ua + V(.06, .02, 0), .05), '#737f87', 'paint', .6, bone='uaL', both=True)
    m.add(rod(ua, fa, .07, n=10), '#25282b', 'metal', bone='uaL', both=True)
    m.add(hinge(fa, .09, .16, (0, 1, 0)), '#77797c', 'metal', bone='faL', both=True)
    m.add(limb(fa, ha, [(.1, .08), (.25, .12), (.85, .11), (1, .08)], n=12, e=4), C, 'paint', .6, bone='faL', both=True)
    m.add(box(.1, .14, .2, ha + V(.04, 0, 0), .02), '#3d444a', 'paint', bone='handL', both=True)
    for sz in (1, -1):
        m.add(tube([ha + V(.08, 0, sz * .07), ha + V(.2, 0, sz * .13), ha + V(.3, 0, sz * .06)], .035, 8, .02, e=4), '#8a8c8e', 'metal', bone='handL', both=True)
    th, sh, ft = J['thL'], J['shL'], J['ftL']
    m.add(limb(th, sh, [(0, .1), (.2, .13), (.9, .11)], n=12, e=4), '#4a535a', 'paint', bone='thL', both=True)
    m.add(hinge(sh, .1, .2), '#77797c', 'metal', bone='shL', both=True)
    m.add(limb(sh, ft, [(.05, .1), (.3, .13), (1, .12)], n=12, e=4), C, 'paint', .6, bone='shL', both=True)
    m.add(box(.24, .12, .4, (ft[0], .06, .04), .03), '#3d444a', 'paint', bone='ftL', both=True)
    m.opts = dict(ao_dist=.4)
    return m


def orderly():
    """A Farm orderly: squat, chromed, mirror-faced."""
    CH = '#c4c8cc'
    B = Biped('orderly', CH, 'chrome', core='#2a2c30', joint='#6a6e74', bulk=1.35, wide=1.3, hip=1.3, leg=.92, torso=1.1, grime=.05, wear=.2)
    m, J = B.m, B.J
    G = groups(m, 'adam', 'shield', 'baton')
    F = B.body(w=1.35, d=1.35, waist=1.15, chest=1.1, hipw=1.0, e=3.2)
    B.neck(.06); B.arms(e=3, hc='#8a8e94', hk='metal', pad=1.1); B.legs(e=3, fc='#8a8e94', fk='metal')
    y = F.y
    m.add(F.shell(y(1.25), y(1.4), .012, 10, 3, arc=(62, 118), lip=.01), '#e8e8e4', 'plastic', bone='chest2')
    p = F.front(0, y(1.325), .016)
    m.add(text('HELLO MY NAME IS', .026, .003).move(p + V(0, .04, 0)), '#b02020', 'plastic', bone='chest2', grp=G['adam'])
    m.add(text('ADAM', .075, .004, bold=.001).move(p + V(0, -.015, 0)), '#151515', 'plastic', bone='chest2', grp=G['adam'])
    m.add(F.shell(y(1.18), y(1.21), .012, 20, 1, lip=.01), '#3a6ea5', 'paint', bone='chest2')
    hc = B.hc + V(0, -.02, 0)
    with m.on('head'):
        m.add(loft([(-.1, .08, .09), (-.06, .105, .12), (.06, .11, .125), (.12, .08, .09), (.14, .03, .03)], n=20, e=3, sub=2).move(hc), '#9aa0a8', 'chrome', .1)
        m.add(loft([(-.08, .1, .118), (-.05, .112, .13), (.06, .116, .133), (.1, .098, .112)], n=12, e=3, arc=(40, 140), caps=False, sub=2).move(hc), '#e0e6ee', 'chrome', 0, two=True)
    c = J['faL'] + V(.15, -.1, 0)
    m.add(rbox(.9, .03, .55, .012, c), '#3c4650', 'satin', .3, bone='faL', grp=G['shield'])
    m.add(box(.12, .035, .4, c + V(-.25, 0, 0)), '#9fb4c4', 'lens', 0, bone='faL', grp=G['shield'])
    g = J['handR'] + V(-.08, -.03, 0)
    m.add(rod(g - V(0, 0, .1), g + V(0, 0, .55), .02, n=8), BLACK, 'rubber', bone='handR', grp=G['baton'])
    m.add(rod(g + V(0, 0, .45), g + V(0, 0, .58), .026, n=8), '#60c0ff', 'glow', .6, bone='handR', grp=G['baton'])
    return m


def staff(m, c=(0, 0, 0), bone='handR', grp=None):
    """The librarians' staff: a lectern at one end, a date stamp at the other. Runs along z."""
    c = V(c)
    with m.on(bone):
        m.add(rod(c + V(0, 0, -.9), c + V(0, 0, 1.0), .02, n=8), '#d8d2c4', 'satin', grp=grp)
        for z in (-.6, -.2, .2, .6, .95): m.add(rod(c + V(0, 0, z), c + V(0, 0, z + .04), .027, n=8), GOLD, 'metal', grp=grp)
        m.add(rod(c + V(0, 0, -.9), c + V(0, 0, -1.0), .03, .09, 16), GOLD, 'metal', grp=grp)
        m.add(rod(c + V(0, 0, -1.0), c + V(0, 0, -1.04), .1, n=18), '#7a1e1e', 'rubber', grp=grp)
        L = c + V(0, 0, 1.08)
        m.add(box(.34, .03, .26, L, .008).rot(0, 0, 0).rot(60, about=L), '#e8e2d4', 'satin', grp=grp)
        m.add(box(.36, .04, .03, L + V(0, -.11, .07), .008), GOLD, 'metal', grp=grp)
        m.add(box(.14, .035, .2, L + V(.075, 0, 0)).rot(0, 0, 8, L).rot(60, about=L), '#f2ead8', 'cloth', grp=grp)
        m.add(box(.14, .035, .2, L + V(-.075, 0, 0)).rot(0, 0, -8, L).rot(60, about=L), '#f2ead8', 'cloth', grp=grp)


def librarian(name='librarian', chief=False):
    """Warrior-clerk: robed, cowled, many-legged."""
    ROBE = '#e6e1d6' if not chief else '#d9d0bc'; ARM = '#b9b4aa' if not chief else '#a8a090'
    B = Biped(name, ARM, 'gilt', core='#3a3632', joint='#7a746a', bulk=1.1 if not chief else 1.2, wide=1.05 if not chief else 1.15, grime=.08, wear=.3)
    m, J = B.m, B.J
    G = groups(m, 'staff')
    F = trunk(J=J, w=1.05 if not chief else 1.18, d=1.05 if not chief else 1.15)
    B.body(F, split=False, c=ROBE, k='cloth'); B.neck(.05)
    B.arms(soft=True, c=ROBE, k='cloth', hc=ARM, hk='metal', r=1.15)
    ua, fa, ha = J['uaL'], J['faL'], J['handL']
    m.add(limb(fa, ha, [(.3, .06), (.95, .1)], n=14, caps=False), ROBE, 'cloth', bone='faL', both=True, two=True)
    m.add(limb(fa, ha, [(.88, .098), (.96, .104)], n=14, caps=False, sub=0), GOLD, 'gilt', bone='faL', both=True, two=True)
    m.add(F.shell(1.24, 1.46, .015, 12, 6, arc=(45, 135), lip=.015), ARM, 'gilt', bone='chest2')
    m.add(F.shell(1.0, 1.06, .015, 24, 1, lip=.015), '#6a2a24' if not chief else GOLD, 'leather' if not chief else 'gilt', bone='hips')
    # tabard with the scroll device
    p = F.front(0, 1.35, .02)
    m.add(rbox(.09, .12, .01, .004, p), '#f0e8d0', 'cloth', bone='chest2')
    for dy in (-.065, .065): m.add(rod(p + V(-.06, dy, 0), p + V(.06, dy, 0), .012, n=8), GOLD, 'metal', bone='chest2')
    m.add(limb(ua - V(.05, -.02, 0), ua + V(.14, 0, 0), [(0, .06), (.3, .1 if chief else .085), (1, .08)], n=14), ARM, 'gilt', bone='uaL', both=True)
    # mantle
    m.add(loft([(1.3, .27 if chief else .25, .19), (1.42, .25, .17, 0, -.01), (1.52, .12, .11, 0, -.01)], n=24, sub=2, caps=False), ROBE, 'cloth', bone='chest2', two=True)
    m.add(loft([(1.3, .272 if chief else .252, .192), (1.325, .268 if chief else .25, .19)], n=24, caps=False), GOLD, 'gilt', bone='chest2', two=True)
    # robe skirt on its own bone, legs beneath
    m.addbone('skirt', 'hips', (0, .95, 0))
    R = []
    for i in range(11):
        t = i / 10; y = 1.02 - t * .9; rx = .17 + .2 * t ** .9 + (.02 if chief else 0); rz = .13 + .2 * t ** .9
        R.append([(math.cos(a) * rx * (1 + .06 * t * math.sin(a * 11)), y, math.sin(a) * rz * (1 + .06 * t * math.sin(a * 11))) for a in np.linspace(0, 2 * math.pi, 44, endpoint=False)])
    sk = lambda p: ('hips', 'skirt', float(np.clip((p[1] - .3) / .65, 0, 1)))
    m.add(grid(R, True), ROBE, 'cloth', skin=sk, two=True, sharp=80)
    m.add(grid([np.array(R[9]) * [1.01, 1, 1.01], np.array(R[10]) * [1.01, 1, 1.01]], True), GOLD, 'gilt', skin=sk, two=True)
    for i, (sx, sz) in enumerate(((1, 1), (-1, 1), (1, -.6), (-1, -.6))):
        a = V(sx * .12, .7, sz * .08); b = m.addbone(f'leg{i}', 'hips', a)
        k = V(sx * .3, .4, sz * .3); f = V(sx * .36, 0, sz * .36)
        m.add(tube([a, k, (k + f) / 2 + V(sx * .03, 0, 0), f], .03, 8, .01), ARM, 'metal', bone=b)
        m.add(ball(.04, 8, 6, c=k), GOLD, 'metal', bone=b)
    m.extra['drive'] = 'robe'
    # cowl and helm
    hc = B.hc
    with m.on('head'):
        m.add(loft([(-.12, .06, .08), (-.06, .085, (.11, .1)), (.04, .09, (.115, .105)), (.11, .07, .085), (.15, .02, .03)], n=20, e=2.6, sub=2).move(hc), ARM if not chief else '#c0b8a8', 'metal', .2)
        if chief:
            m.add(box(.13, .018, .05, hc + V(0, .015, .1)), '#030303', 'rubber')
            m.add(box(.015, .16, .03, hc + V(0, -.02, .112)), GOLD, 'metal')
            m.add(torus(.1, .012, 20, 6).scale(.95, 1, 1.15).move(hc + V(0, .07, 0)), GOLD, 'gilt')
            for i in range(7):
                a = math.radians(30 + i * 20); m.add(cyl(.012, .06 + .03 * (i == 3), 6, .001).move(hc + V(math.cos(a) * .095, .07, math.sin(a) * .115)), GOLD, 'metal')
        else:
            for dx, dy, r in ((.035, .02, .022), (-.035, .025, .016), (-.03, -.02, .011), (.03, -.03, .009), (0, .055, .012)):
                q = hc + V(dx, dy, .108 - abs(dx) * .3)
                m.add(rod(q - V(0, 0, .02), q + V(0, 0, .015), r * 1.25, n=12), GOLD, 'metal')
                m.add(cap(q + V(0, 0, .015), r, (0, 0, 1), .006), '#ffd890', 'lens', .5)
        hood = loft([(-.2, .16, (.15, .16)), (-.08, .14, (.17, .16)), (.06, .135, (.18, .15)), (.15, .1, (.15, .12)), (.21, .02, .04, 0, -.02)], n=20, arc=(125, 415), caps=False, sub=2).move(hc)
        m.add(hood, ROBE, 'cloth', two=True, sharp=80)
    staff(m, J['handR'] + V(-.085, -.03, 0), grp=G['staff'])
    return m


def doctor():
    """Doctor Namehere: chrome in a white coat."""
    B = Biped('doctor', '#c8ccd2', 'chrome', core='#30343a', grime=.1, wear=.2)
    m, J = B.m, B.J; F = B.body()
    B.neck(); B.arms(soft=True, c='#e8eae8', k='cloth', hc='#c8ccd2', hk='chrome', r=1.1); B.legs(fc='#c8ccd2')
    B.garment(F, '#e8eae8', 'cloth', .93, 1.505, .02, arc=lambda t: (100 + 25 * max(0, t - .5), 440 - 25 * max(0, t - .5)))
    coat_skirt(m, .97, .5, (.175, .135), (.22, .18), '#e8eae8', arc=(100, 440))
    B.skull('#c8ccd2', 'chrome', feat=.8); B.eyes('#80e0ff', 'glow', .012, dz=.1)
    m.add(tube([(.07, 1.5, 0), (.09, 1.42, .12), (.06, 1.3, .16), (0, 1.27, .165), (-.06, 1.3, .16), (-.09, 1.42, .12), (-.07, 1.5, 0), (0, 1.52, -.09), (.07, 1.5, 0)], .008, 6, sub=3), '#222428', 'rubber', bone='chest2')
    m.add(cap((0, 1.25, .16), .025, (0, 0, 1), .012), '#d0d4d8', 'chrome', bone='chest2')
    m.add(box(.06, .02, .01, F.front(.1, 1.36, .03)) + box(.02, .06, .01, F.front(.1, 1.36, .03)), '#c02020', 'plastic', bone='chest2')
    return m


def domestic():
    """A household footman or maid unit."""
    B = Biped('domestic', '#b8b4ac', 'tint', core='#2a2a2c', joint='#8a7a60', bulk=.95, n=12, grime=.1, wear=.2)
    m, J = B.m, B.J; G = groups(m, 'apron', 'livery')
    F = B.body(chest=.95); B.neck(); B.arms(); B.legs(r=.95)
    m.add(ball(1, 18, 12, (.08, .11, .1), B.hc), '#d8d4cc', 'plastic', .2, bone='head')
    m.add(loft([(B.hc[1] - .01, .083, .104), (B.hc[1] + .03, .082, .102)], n=10, arc=(40, 140), caps=False).move(0, 0, B.hc[2]), '#15171a', 'lens', 0, two=True)
    m.add(ball(.008, 8, 4, c=B.hc + V(.03, .01, .1)), '#ffe0b0', 'glow', .5, bone='head', both=True)
    m.group = G['apron']
    m.add(F.shell(.95, 1.38, .012, 10, 8, arc=lambda t: (60 + 15 * t, 120 - 15 * t), lip=.01), '#f0eee8', 'cloth', skin=B.sk)
    coat_skirt(m, 1.0, .55, (.17, .13), (.23, .19), '#f0eee8', arc=(20, 160), n=14, rows=5)
    m.add(torus(.085, .015, 16, 6).scale(1, 1, 1.2).rot(-20).move(B.hc + V(0, .08, 0)), '#f0eee8', 'cloth', bone='head')
    m.group = G['livery']
    m.add(F.shell(.95, 1.49, .012, 20, 10, arc=(100, 440), lip=.01), '#2c3a4a', 'cloth', skin=B.sk)
    coat_skirt(m, .97, .6, (.17, .135), (.2, .18), '#2c3a4a', arc=(210, 330), n=10, rows=5)
    for i in range(4): m.add(cap(F.pt(1.1 + i * .08, 108, .014), .008, (0, 0, 1), .005, 8), GOLD, 'metal', bone='chest' if i > 1 else 'spine')
    m.group = 0
    return m


def jul():
    """Jul@#!%: an old valet with its skin hanging off."""
    B = Biped('jul', '#6a6660', 'metal', core='#2a2826', joint='#4a4642', bulk=.92, grime=.7, rust=.5, wear=.9)
    m, J = B.m, B.J; F = B.body(waist=.85)
    B.neck(); B.arms(r=.85, hc='#a08068', hk='skin'); B.legs(r=.85)
    SK = '#a88a74'
    m.add(F.shell(1.2, 1.45, .012, 8, 6, arc=lambda t: (100 + 15 * math.sin(t * 7), 170), lip=.008), SK, 'skin', bone='chest2')
    m.add(F.shell(1.25, 1.42, .012, 6, 5, arc=lambda t: (240, 300 - 20 * math.sin(t * 5)), lip=.008), SK, 'skin', bone='chest2')
    for i in range(4): m.add(tube([F.pt(1.22, 40 + i * 12, .01), F.pt(1.1, 42 + i * 12, .03), F.pt(1.0 - i * .03, 45 + i * 12, .04)], .012, 5, .004, flat=.3), SK, 'skin', bone='chest2')
    m.add(limb(J['faL'], J['handL'], [(.85, .04), (1.02, .05)], n=10, caps=False), '#b8b0a0', 'cloth', bone='faL', both=True, two=True)
    hc = B.hc
    with m.on('head'):
        m.add(ball(1, 16, 10, (.078, .11, .1), hc), '#6a6660', 'metal', .9)
        f = mod(face_shell(hc + V(0, -.004, .012), .083, .12, .1, n=20, m=18, feat=1.3, arc=(85, 170)), ('solid', .005))
        m.add(f.rot(0, 0, -10, hc).move(.005, -.02, .01), SK, 'skin')
        m.add(ball(.016, 10, 6, c=hc + V(-.033, .012, .09)), '#cfe8ff', 'lens', .8)
        for i in range(4): m.add(tube([hc + V(.07, .05, -.04 + i * .025), hc + V(0, .115, -.04 + i * .025), hc + V(-.07, .05, -.03 + i * .025)], .006, 4, sub=3, flat=.4), SK, 'skin')
    return m


def soldier(name='soldier', seed=3, big=1.0):
    """A Royalist: salvage bolted onto salvage."""
    R = random.Random(seed)
    pal = ['#5a5e48', '#6b5a44', '#4e5458', '#7a4a32', '#666a5e', '#8a7a5a']
    pc = lambda: R.choice(pal)
    B = Biped(name, pc(), 'paint', core='#26262a', joint='#6a6a6a', bulk=1.3 * big, wide=1.25 * big ** .5, hip=1.3, arm=1.05, torso=1.05, grime=.5, rust=.3, wear=.9)
    m, J = B.m, B.J; G = groups(m, 'cpu', 'chains')
    F = B.body(w=1.3 * big, d=1.35 * big, waist=1.1, belly=.04 * big, e=3)
    B.neck(.06)
    B.arms(c=pc(), sides='L', e=3.5, hc='#555555', hk='metal'); B.arms(c=pc(), sides='R', r=1.25, e=2.5, hands=False)
    B.legs(c=pc(), sides='L', e=3.5); B.legs(c=pc(), sides='R', r=.8, e=2)
    y = F.y
    for i in range(14):  # bolted-on junk
        a = R.uniform(0, 360); yy = y(R.uniform(1.15, 1.45)); p = F.pt(yy, a, .02)
        s = R.uniform(.06, .16) * big
        g = box(s, s * R.uniform(.6, 1.6), s * .5, b=.01, seg=1) if R.random() < .6 else cyl(s * .35, s * 1.5, 8, y0=-s * .75)
        m.add(g.rot(R.uniform(-20, 20), 90 - a, R.uniform(-20, 20)).move(p), pc(), R.choice(['paint', 'metal', 'rust']), .9, bone='chest2')
    for i in range(5):
        p = F.pt(y(1.45), 230 + i * 20, 0); m.add(rod(p, p + V(R.uniform(-.1, .1), R.uniform(.2, .5), -.15), .012, .004, 6), IRON, 'metal', bone='chest2')
    m.add(rbox(.4 * big, .45 * big, .22, .04, F.front(0, y(1.3), .1, True)), pc(), 'paint', .9, bone='chest2')
    # gun arm
    fa, ha = J['faR'], J['handR']
    m.add(rod(fa, ha + V(-.35, 0, 0), .05 * big, .035 * big, 10), '#3a3a3c', 'metal', bone='faR')
    m.add(cyl(.08 * big, .12, 12).rot(90).move(fa + V(-.15, -.08, 0)), pc(), 'paint', bone='faR')
    m.add(rod(ha + V(-.3, 0, 0), ha + V(-.38, 0, 0), .05 * big, n=10), '#222222', 'metal', bone='faR')
    hc = B.hc + V(0, -.02, .02)
    with m.on('head'):
        m.add(rbox(.2, .16, .2, .04, hc), pc(), 'paint', .9)
        for dx, dy, r in ((.045, .01, .04), (-.05, .02, .028), (-.04, -.04, .018)):
            m.add(rod(hc + V(dx, dy, .08), hc + V(dx, dy, .13), r * 1.2, n=12), '#222222', 'metal')
            m.add(cap(hc + V(dx, dy, .13), r, (0, 0, 1), .01), '#ff4020', 'lens', .8)
        m.add(rbox(.14, .1, .08, .015, hc + V(0, .02, -.13)), '#d0d4d8', 'chrome', .1, grp=G['cpu'])
    if big > 1.1:
        for i in range(3): m.add(torus(.3 * big, .025, 20, 6).scale(1, 1, .8).rot(0, 0, 25 - i * 25).move(0, y(1.25), 0), '#555555', 'metal', bone='chest2', grp=G['chains'])
        m.add(box(.12, .12, .12, F.front(0, y(1.25), .08), .02), '#40a0ff', 'glow', .5, bone='chest2', grp=G['chains'])
        for i in range(6):
            a = i * 60; m.add(cyl(.03, .15, 6, .001).move(hc + V(math.cos(math.radians(a)) * .09, .07, math.sin(math.radians(a)) * .09)), GOLD, 'metal', bone='head')
    return m


def trooper():
    """Sergeant Pigswork's squad: uniform, dusty, polite."""
    C = '#2c3a52'
    B = Biped('trooper', C, 'paint', core='#1e2024', joint='#5a5e66', bulk=1.2, wide=1.12, hip=1.15, grime=.45, wear=.5)
    m, J = B.m, B.J; F = B.body(w=1.15, d=1.2, e=3.2)
    B.neck(.05); B.arms(e=3, hc='#222428', hk='rubber'); B.legs(e=3, fc='#1e2024', fk='rubber')
    m.add(F.shell(1.2, 1.45, .02, 12, 6, arc=(40, 140), lip=.02), '#1c1f26', 'satin', bone='chest2')
    m.add(F.shell(1.2, 1.45, .02, 12, 6, arc=(220, 320), lip=.02), '#1c1f26', 'satin', bone='chest2')
    m.add(text('POLICE', .05, .004).rot(0, 180).move(F.front(0, 1.36, .024, True)), '#e0e0e0', 'paint', bone='chest2')
    m.add(F.shell(1.0, 1.05, .02, 20, 1, lip=.02), '#1c1f26', 'rubber', bone='hips')
    hc = B.hc
    with m.on('head'):
        m.add(ball(1, 18, 12, (.1, .12, .12), hc + V(0, .01, 0)), C, 'paint')
        m.add(loft([(hc[1] - .04, .1, .122), (hc[1] + .04, .103, .126)], n=10, arc=(35, 145), caps=False).move(0, 0, hc[2]), '#101820', 'lens', 0, two=True)
        m.add(loft([(hc[1], .104, .128), (hc[1] + .012, .104, .128)], n=10, arc=(50, 130), caps=False).move(0, 0, hc[2]), '#60a0ff', 'glow', .6, two=True)
    g = J['handR'] + V(-.085, -.03, 0)
    with m.on('handR'):
        m.add(box(.05, .1, .5, g + V(0, .06, .15), .01), '#26282c', 'metal')
        m.add(rod(g + V(0, .07, .4), g + V(0, .07, .7), .015, n=8), '#3a3c40', 'metal')
        m.add(box(.04, .16, .07, g + V(0, -.04, .2), .005), '#26282c', 'metal')
        m.add(box(.04, .1, .22, g + V(0, .04, -.2), .01), '#26282c', 'rubber')
    return m


def jack():
    """Hoppity Jack, sheriff of the creche, assembled from many friends."""
    B = Biped('jack', '#c8a0b0', 'fur', bulk=2.2, wide=1.3, hip=1.6, arm=.7, leg=.6, torso=1.0, grime=.1)
    m, J = B.m, B.J
    F = trunk(J=J, w=1.7, d=2.0, waist=1.5, belly=.12, e=2.1)
    cols = ['#d8a0b4', '#a8c4d8', '#e0c890', '#b4d0a8', '#c8b0d8']
    def patch(p, n):
        i = int((p[0] > .03) + 2 * (p[1] > F.y(1.2)) + (p[2] < -.05)); return cols[i % 5]
    m.add(F.shell(n=24, rows=14), cols[0], 'fur', skin=B.sk, paint=patch)
    m.add(F.line([(F.y(.9), 80), (F.y(1.2), 82), (F.y(1.45), 80)], .008, .004), '#5a4040', 'cloth', skin=B.sk)
    m.add(F.line([(F.y(1.2), a) for a in range(0, 361, 30)], .008, .004), '#5a4040', 'cloth', skin=B.sk)
    B.arms(soft=True, c=cols[1], k='fur', sides='L', r=1.0, hands=False); B.arms(soft=True, c=cols[2], k='fur', sides='R', r=1.2, hands=False)
    for s, sx, c in (('L', 1, cols[3]), ('R', -1, cols[4])):
        h = J['hand' + s]; m.add(ball(.1, 12, 8, c=h + V(sx * .05, 0, 0)), c, 'fur', bone='hand' + s)
        for i in range(3): m.add(rod(h + V(sx * .1, 0, (i - 1) * .04), h + V(sx * .22, -.03, (i - 1) * .05), .012, .002, 6), '#b0b4b8', 'chrome', bone='hand' + s)
    B.legs(soft=True, c=cols[4], k='fur', sides='L', feet=False, r=1.0); B.legs(soft=True, c=cols[0], k='fur', sides='R', feet=False, r=1.1)
    for s, c in (('L', cols[2]), ('R', cols[1])): m.add(ball(1, 12, 8, (.13, .09, .22), (J['ft' + s][0], .08, .08)), c, 'fur', bone='ft' + s)
    hc = J['head'] + V(0, .2, .02)
    with m.on('head'):
        m.add(ball(1, 22, 14, (.26, .23, .23), hc), '#e8dcd0', 'fur', paint=lambda p, n: '#e8dcd0' if p[0] < .06 else '#c8a888')
        m.add(ball(1, 14, 10, (.12, .09, .1), hc + V(0, -.07, .19)), '#f4ece4', 'fur')
        m.add(ball(.035, 10, 6, c=hc + V(0, -.02, .285)), '#e07090', 'plastic')
        m.add(tube([hc + V(x, -.11 - .05 * (1 - (x / .13) ** 2), .27 - abs(x) * .5) for x in np.linspace(-.13, .13, 9)], .014, 6), '#3a1010', 'rubber')
        for i in range(6): m.add(box(.025, .03, .01, hc + V(-.07 + i * .028, -.14 + abs(i - 2.5) * .008, .272 - abs(i - 2.5) * .012)), '#f8f8f0', 'plastic')
        m.add(ball(.06, 14, 10, c=hc + V(.1, .05, .18)), '#050505', 'lens', 0); m.add(ball(.045, 12, 8, c=hc + V(-.1, .06, .19)), '#2060c0', 'lens', .1)
        m.add(limb(hc + V(.12, .15, -.05), hc + V(.3, .55, -.12), [(0, .05, .03), (.5, .07, .03), (1, .02, .01)], n=10), '#e8dcd0', 'fur')
        m.add(ball(.09, 12, 8, (1, 1, .5), hc + V(-.17, .18, 0)), '#c8a888', 'fur')
        m.add(loft([(.17, .3, .28), (.185, .3, .28), (.19, .15, .15), (.3, .12, .11), (.32, .04, .07)], n=20).move(hc + V(0, 0, .02)), '#7a5030', 'leather')
    st = [(math.cos(math.radians(90 + i * 36)) * (.07 if i % 2 == 0 else .03), math.sin(math.radians(90 + i * 36)) * (.07 if i % 2 == 0 else .03)) for i in range(10)]
    m.add(prism(st, .015).move(F.front(.12, F.y(1.33), .01)), GOLD, 'metal', bone='chest2')
    return m


def labour():
    """A four-armed labour unit."""
    B = Biped('labour', '#c08a2a', 'paint', core='#2a2a2a', bulk=1.4, wide=1.35, hip=1.4, torso=1.1, grime=.5, rust=.2, wear=.8)
    m, J = B.m, B.J; F = B.body(w=1.4, d=1.4, waist=1.2, e=4)
    B.arms(e=4, hc='#555555', hk='metal'); B.legs(e=4, fc='#444444', fk='metal'); B.neck(.06)
    for sx in (1, -1):
        a = F.pt(F.y(1.2), 0 if sx > 0 else 180); b = a + V(sx * .15, -.25, .1); c = b + V(0, -.05, .3)
        m.add(tube([a, b, c], .04, 8), '#555555', 'metal', bone='chest'); m.add(ball(.06, 8, 6, c=b), '#c08a2a', 'paint', bone='chest')
        m.add(box(.08, .08, .12, c, .01), '#333333', 'metal', bone='chest')
    m.add(rbox(.22, .16, .2, .03, B.hc), '#c08a2a', 'paint', .8, bone='head')
    m.add(box(.16, .04, .02, B.hc + V(0, .01, .1)), '#80ff90', 'glow', .5, bone='head')
    m.add(F.shell(F.y(1.2), F.y(1.26), .01, 20, 1, lip=.01), '#e0b020', 'hazard', bone='chest2')
    return m


def gear():
    """Accessories worn by the human cast, on the male rig."""
    m = Model('gear', rig()); G = groups(m, 'specs', 'mask', 'poncho', 'beard', 'gown', 'scarf')
    hc = V(0, 1.68, .01)
    e = V(.032, 1.687, .125)
    m.add(torus(.022, .003, 16, 4).rot(90).move(e), '#2a2018', 'metal', bone='head', both=True, grp=G['specs'])
    m.add(rod((-.01, 1.69, .125), (.01, 1.69, .125), .003, n=4), '#2a2018', 'metal', bone='head', grp=G['specs'])
    m.add(rod((.054, 1.69, .12), (.078, 1.69, 0), .003, n=4), '#2a2018', 'metal', bone='head', both=True, grp=G['specs'])
    # scavenger mask and poncho
    f = mod(face_shell(V(0, 1.675, .03), .09, .13, .11, n=16, m=14, feat=1.5), ('solid', .008), ('cut', ball(.02, 8, 6, c=(.035, 1.69, .13))), ('cut', ball(.02, 8, 6, c=(-.035, 1.69, .13))))
    m.add(f, '#b8b0a0', 'paint', .9, bone='head', grp=G['mask'])
    m.add(tube([(.07, 1.75, .11), (.01, 1.715, .15)], .01, 5), '#c02010', 'paint', bone='head', both=True, grp=G['mask'])
    R = []
    for i in range(7):
        t = i / 6; y = 1.53 - t * .62; r = .09 + .25 * t ** .7
        R.append([(math.cos(a) * r * (1 + .05 * math.sin(a * 7) * t), y + (.04 * math.sin(a * 5) * t), math.sin(a) * r * .8 - .01) for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)])
    m.add(grid(R, True), '#d0d0d0', 'tint', 1.0, skin=chain(m.J, ['spine', 'chest', 'chest2']), two=True, grp=G['poncho'], sharp=80)
    for i in range(10):
        a = i * .63; m.add(box(.03, .05, .005, (math.cos(a) * .34, .9, math.sin(a) * .27)), '#999999', 'metal', bone='spine', grp=G['poncho'])
    m.add(mod(ball(1, 14, 10, (.075, .09, .07), (0, 1.585, .075)), ('disp', .02, .04)), '#4a3a2c', 'fur', bone='head', grp=G['beard'])
    F = Form([(.9, .19, (.14, .14)), (1.1, .17, (.14, .12)), (1.3, .19, (.15, .13)), (1.42, .2, (.12, .12), -.02), (1.5, .1, .09, -.02)])
    m.add(F.shell(n=24, rows=10, caps=False), '#6a2a30', 'cloth', skin=torso_skin(m), two=True, grp=G['gown'])
    coat_skirt(m, .95, .3, (.19, .145), (.25, .21), '#6a2a30', arc=(95, 445), grp=G['gown'])
    m.add(limb(m.J['uaL'] - V(.04, 0, 0), m.J['faL'], [(0, .05), (.2, .075), (1.03, .065)], n=12), '#6a2a30', 'cloth', bone='uaL', both=True, grp=G['gown'])
    m.add(limb(m.J['faL'], m.J['handL'], [(-.05, .066), (.9, .06)], n=12), '#6a2a30', 'cloth', bone='faL', both=True, grp=G['gown'])
    m.add(torus(.075, .035, 16, 8).move(0, 1.53, 0), '#8a7a50', 'cloth', bone='chest2', grp=G['scarf'])
    m.add(box(.08, .3, .03, (.05, 1.38, .15), .01), '#8a7a50', 'cloth', bone='chest2', grp=G['scarf'])
    return m


MODELS = dict(wonk=wonk, footman=footman, george=george, japes=japes, endo=endo, admin=admin, orderly=orderly, librarian=librarian,
              chief=lambda: librarian('chief', True), doctor=doctor, domestic=domestic, jul=jul, soldier=soldier,
              soldier2=lambda: soldier('soldier2', 11, 1.1), prince=lambda: soldier('prince', 21, 1.35), trooper=trooper, jack=jack, labour=labour, gear=gear, birdbot=birdbot)
