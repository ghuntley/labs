"""The Wonk in disguise: an armoured coat hung with mismatched salvaged casing,
a T-slit helmet, plated gloves, heavy boots and a stuffed pack."""
from body import *

STEEL, IRON, BLACK = '#8d9196', '#3a3c40', '#1c1c1e'
COAT, COAT2, TROU, LEATH, STRAP = '#4a443a', '#3b3730', '#3a3833', '#33281f', '#2a211b'


def soft(a, b, c, prof, n=18, rows=28, folds=.004, seed=0, bunch=(.5,), e=2.1, t0=0.0, t1=1.0):
    """A continuous cloth sleeve through joints a, b, c. prof(t)->(rx, rz) over 0..2."""
    a, b, c = V(a), V(b), V(c)
    d1, d2 = unit(b - a), unit(c - b)
    F = frame(d1); X, Z = F[:, 0], F[:, 2]
    R = random.Random(seed); ph = [R.uniform(0, 6) for _ in range(4)]
    q = superellipse(n, e)
    ang = np.linspace(0, 2 * math.pi, n, endpoint=False)
    out = []
    for t in np.linspace(t0, t1, rows + 1):
        p = a + (b - a) * t if t <= 1 else b + (c - b) * (t - 1)
        rx, rz = prof(t)
        k = sum(math.exp(-((t - u) / .22) ** 2) for u in bunch)
        w = folds * (.35 + k) * (np.sin(t * 34 + np.sin(ang * 2 + ph[0]) * 1.6 + ph[1]) + .5 * np.sin(t * 19 + ang * 3 + ph[2]))
        out.append(p + (q[:, :1] * (rx + w[:, None])) * X + (q[:, 1:] * (rz + w[:, None])) * Z)
    return grid(out, True, True, True, flip=True)


def joint_skin(b0, b1, j, d, w=.07, root=None):
    j, d = V(j), unit(d)
    f = blend(b0, b1, j - d * w, j + d * w)
    if not root: return f
    r0, p0, p1 = root; g = blend(r0, b0, p0, p1)
    return lambda p: g(p) if (p - V(p1)) @ d < 0 else f(p)


def interp(keys):
    ks = np.array(keys, float)
    return lambda t: (np.interp(t, ks[:, 0], ks[:, 1]), np.interp(t, ks[:, 0], ks[:, 2] if ks.shape[1] > 2 else ks[:, 1]))


def shell_on(a, b, t0, t1, r0, r1, arc, n=10, rows=5, lip=.01, bulge=.006, skew=0.0, taper=.15):
    """A curved casing panel hugging a limb."""
    a, b = V(a), V(b); L = np.linalg.norm(b - a); F = frame(b - a)
    R = []
    mid, half = (arc[0] + arc[1]) / 2, (arc[1] - arc[0]) / 2
    for u, o in [(0, -lip)] + [(i / rows, 0) for i in range(rows + 1)] + [(1, -lip)]:
        t = t0 + (t1 - t0) * u; r = r0 + (r1 - r0) * u + bulge * math.sin(math.pi * u) + o
        hw = half * (1 - taper * (abs(u * 2 - 1) ** 3)); c = mid + skew * (u - .5)
        row = []
        for j in range(n + 1):
            s = j / n; th = math.radians(c - hw + 2 * hw * s); rr = r - (lip if j in (0, n) else 0) + .002 * math.sin(math.pi * s)
            row.append(a + F[:, 1] * t * L + F[:, 0] * math.cos(th) * rr + F[:, 2] * math.sin(th) * rr)
        R.append(row)
    return grid(R, False, flip=True)


def band(a, b, t, r, w=.02, n=16):
    a, b = V(a), V(b); L = np.linalg.norm(b - a); h = w / L / 2
    return limb(a, b, [(t - h, r - .006), (t - h, r), (t + h, r), (t + h, r - .006)], n=n, sub=0, caps=False)


def rivets(m, pts, nrm, r=.005, **kw):
    g = None
    for p, d in zip(pts, nrm):
        c = cap(p, r, d, r * .7, 6); g = c if g is None else g + c
    if g is not None: m.add(g, STEEL, 'metal', .6, **kw)


def panel(pt, nu=10, nv=6, lip=.012, bevel=.004):
    """A thick curved plate from pt(u, v, off). u runs across, v upward."""
    us = [(-1, 0, -lip), (0, 0, -bevel)] + [(1, i / nu, 0) for i in range(nu + 1)] + [(0, 1, -bevel), (-1, 1, -lip)]
    vs = [(-1, 0, -lip), (0, 0, -bevel)] + [(1, i / nv, 0) for i in range(nv + 1)] + [(0, 1, -bevel), (-1, 1, -lip)]
    R = []
    for kv, v, ov in vs:
        row = []
        for ku, u, ou in us:
            ins = .035
            uu = ins + u * (1 - 2 * ins) if ku > 0 else u
            vv = ins + v * (1 - 2 * ins) if kv > 0 else v
            row.append(pt(uu, vv, min(ou, ov)))
        R.append(row)
    return grid(R, False, flip=True)


def ribbon(pts, nrm, w=.03, t=.006, sub=4):
    """A flat strap following a path over a surface."""
    P = spline(pts, (len(pts) - 1) * sub + 1); N = spline(nrm, len(P))
    T = np.gradient(P, axis=0); R = []
    for p, n, d in zip(P, N, T):
        d = unit(d); x = unit(np.cross(d, n)); n = np.cross(x, d)
        R.append([p - x * w / 2 - n * t, p - x * w / 2, p - x * w * .42 + n * t * .6, p + x * w * .42 + n * t * .6, p + x * w / 2, p + x * w / 2 - n * t])
    return grid(R, False, flip=True)


def wonk():
    J = rig(wide=.9, arm=.92, leg=.97, torso=.95)
    m = Model('wonk', J); m.extra.update(grime=.32, rust=.08)
    G = groups(m, 'helmet', 'coat', 'pack', 'radio', 'gloves')
    sk = torso_skin(m)
    F = trunk(J=J, w=.93, d=.97, waist=.92, chest=.92, hipw=1.02)
    y = F.y
    ua, fa, ha, th, sh, ft = (J[k] for k in ('uaL', 'faL', 'handL', 'thL', 'shL', 'ftL'))
    hc = J['head'] + V(0, .085, .005)
    mottle = lambda c, amt=.12, f=23: (lambda p, n: np.clip(col(c) * (1 + amt * (math.sin(p[0] * f + p[1] * 17) * math.sin(p[1] * f * .7 + p[2] * 31))), 0, 1))

    # ---- under layer: a dingy shirt, trousers, boots
    m.add(F.shell(n=20, rows=12), '#6f6a60', 'cloth', skin=sk)
    m.add(F.shell(y(.84), y(1.03), .008, 20, 6), TROU, 'cloth', bone='hips')
    m.add(rod(J['neck'] - V(0, .06, 0), J['head'] + V(0, .05, 0), .045, n=12), '#2a2826', 'cloth', bone='neck')
    m.add(ball(1, 14, 10, (.075, .105, .095), hc), '#1a1918', 'cloth', bone='head')
    legp = interp([(-.12, .06, .07), (.05, .088, .096), (.3, .088, .094), (.7, .074, .078), (1, .066, .07), (1.3, .066, .072), (1.7, .055, .057), (2, .048, .05)])
    lsk = joint_skin('thL', 'shL', sh, ft - th, .08, ('hips', th + V(0, .06, 0), th - V(0, .1, 0)))
    m.add(soft(th, sh, ft, legp, folds=.005, seed=3, bunch=(1.0, 1.4), t0=-.12, t1=1.7, rows=28), TROU, 'cloth', .8, skin=lsk, both=True, sharp=80, paint=mottle(TROU))
    armp = interp([(-.2, .03, .035), (0, .054, .054), (.3, .048, .048), (1, .04, .04), (1.3, .041, .041), (2, .03, .031)])
    ask = joint_skin('uaL', 'faL', fa, ha - ua, .06, ('chest2', ua - V(.06, 0, 0), ua + V(.05, 0, 0)))
    m.add(soft(ua, fa, ha, armp, n=12, rows=14, folds=.002, seed=1, t0=-.2), '#6f6a60', 'cloth', skin=ask, both=True, sharp=80)
    hand(m, '#b88f78', 'skin', glove=True, s=.95)
    # heavy boots
    foot(m, LEATH, 'leather', '#1a1714', s=1.12)
    m.add(along_z([(-.118, .034, .016), (-.1, .05, .018), (.05, .06, .016), (.15, .06, .016), (.215, .048, .016), (.25, .024, .012)], (ft[0], .018, ft[2]), n=12, e=4), '#1a1714', 'rubber', bone='ftL', both=True)
    m.add(along_z([(.13, .058, (.05, .02)), (.19, .052, (.038, .02)), (.235, .03, (.02, .015)), (.245, .01, .005)], (ft[0], .036, ft[2]), n=12, e=2.6), '#5a5650', 'metal', .9, bone='ftL', both=True)
    bootp = interp([(1.4, .072, .076), (1.5, .07, .073), (1.8, .06, .064), (2.02, .058, .066), (2.14, .05, .06)])
    m.add(soft(th, sh, ft, bootp, n=16, rows=10, folds=.003, seed=5, bunch=(1.9,), t0=1.4, t1=2.14), LEATH, 'leather', .9, bone='shL', both=True, sharp=70)
    m.add(band(sh, ft, .42, .078, .028), '#4a3a2c', 'leather', bone='shL', both=True)
    for t in (.64, .82):
        r = .071 - (t - .6) * .03
        m.add(band(sh, ft, t, r, .02), STRAP, 'leather', bone='shL', both=True)
        m.add(box(.008, .026, .028, sh + (ft - sh) * t + V(r, 0, .01), .002, 1), STEEL, 'metal', bone='shL', both=True)
    for i in range(5):
        p = sh + (ft - sh) * (.5 + i * .09) + V(0, 0, .073 - i * .002)
        m.add(rod(p + V(-.016, .008, 0), p + V(.016, -.008, 0), .003, n=4), '#8a7a60', 'cloth', bone='shL', both=True)

    # ---- the armoured coat
    m.group = G['coat']
    C = Form([(y(.9), .176, (.128, .138)), (y(.98), .164, (.12, .128)), (y(1.08), .148, (.114, .112)), (y(1.18), .154, (.124, .114), -.005), (y(1.27), .168, (.144, .124), -.01),
              (y(1.35), .176, (.14, .128), -.015), (y(1.42), .172, (.122, .122), -.02), (y(1.47), .138, (.1, .106), -.02), (y(1.51), .082, (.076, .08), -.015)], e=2.5)
    nrm = lambda yy, a: unit(C.pt(yy, a, .05) - C.pt(yy, a, 0))
    coat = C.shell(y(.9), y(1.51), 0, 32, 20, caps=False)
    coat.warp(lambda p: p + V(p[0], 0, p[2]) * (.03 * math.sin(p[1] * 80 + p[0] * 30) * math.exp(-((p[1] - y(1.1)) / .08) ** 2)))
    m.add(coat, COAT, 'cloth', .9, skin=sk, two=True, sharp=80, paint=mottle(COAT))
    m.add(C.shell(y(.9), y(.96), -.006, 16, 2), COAT2, 'cloth', bone='hips')
    # coat tails, split front and back, with a ragged hem
    top, bot = y(.97), y(.66)
    def tail(u, v, off=0.0, a0=100, a1=440):
        a = math.radians(a0 + (a1 - a0) * u); t = 1 - v
        rx = .17 + .035 * t ** .8; rz = .134 + .04 * t ** .8
        f = 1 + .045 * t * (math.sin(a * 9) + .5 * math.sin(a * 15 + 1))
        rag = .012 * t ** 4 * math.sin(a * 7 + 2)
        return V(math.cos(a) * (rx * f + off), top + (bot - top) * t + rag, math.sin(a) * (rz * f + off) - .008)
    def tsk(p):
        t = np.clip((top - p[1]) / (top - bot), 0, 1)
        return ('hips', 'thL' if p[0] > 0 else 'thR', 1 - t * min(1, abs(p[0]) / .08) * .75)
    hem = lambda p, n: col(COAT) * (.62 + .38 * np.clip((p[1] - bot) / .2, 0, 1))
    m.add(grid([[tail(i / 40, j / 8) for i in range(41)] for j in range(9)], False, flip=True), COAT, 'cloth', .9, skin=tsk, two=True, sharp=80, paint=hem)
    m.add(grid([[tail(i / 40, j * .1, .003) for i in range(41)] for j in range(2)], False, flip=True), COAT2, 'leather', .9, skin=tsk, sharp=80)
    # zip and placket
    m.add(C.shell(y(.92), y(1.49), .005, 2, 14, arc=(86.5, 93.5), lip=.005), COAT2, 'leather', skin=sk)
    m.add(C.line([(y(.93 + i * .07), 90) for i in range(9)], .0032, .007), STEEL, 'metal', skin=sk)
    m.add(box(.012, .03, .006, C.front(0, y(1.43), .013), .002, 1), STEEL, 'metal', bone='chest2')
    # collar and a wound scarf
    m.add(loft([(y(1.46), .108, .1, 0, -.015), (y(1.51), .098, .096, 0, -.012), (y(1.56), .106, .104, 0, -.012)], n=22, arc=(118, 422), caps=False, sub=2), COAT2, 'leather', bone='chest2', two=True, sharp=70)
    for i, (dy, r) in enumerate(((0, .074), (.024, .07), (.046, .066))):
        m.add(torus(r, .021, 20, 7).rot(7 - i * 6, 0, 5 * (i - 1)).move(0, y(1.495) + dy, -.008), '#6e4634' if i != 1 else '#5e3c2e', 'cloth', .8, bone='chest2' if i == 0 else 'neck', sharp=80)
    slp = interp([(-.24, .035, .04), (0, .068, .068), (.25, .062, .062), (.7, .056, .056), (1, .055, .055), (1.3, .055, .055), (1.8, .046, .047), (1.95, .045, .046)])
    m.add(soft(ua, fa, ha, slp, n=16, rows=30, folds=.0045, seed=7, bunch=(1.0, .2), t0=-.24, t1=1.95), COAT, 'cloth', .9, skin=ask, both=True, sharp=80, paint=mottle(COAT))

    # salvaged casing bolted over the coat
    def plate(y0, y1, a0, a1, c, k='paint', off=.018, skew=0, taper=.2, bone=None, riv=True, bulge=.01, tilt=0, lip=.016):
        Y0, Y1 = y(y0), y(y1); mid, half = (a0 + a1) / 2, (a1 - a0) / 2
        def ya(u, v):
            hw = half * (1 - taper * abs(v * 2 - 1) ** 3); cc = mid + skew * (v - .5)
            return Y0 + (Y1 - Y0) * v + tilt * (u - .5), cc - hw + 2 * hw * u
        pt = lambda u, v, o=0: C.pt(*ya(u, v), off + o + bulge * math.sin(math.pi * u) * math.sin(math.pi * v))
        kw = dict(bone=bone) if bone else dict(skin=sk)
        m.add(panel(pt, 10, 6, lip), c, k, .9, sharp=50, paint=mottle(c, .07, 40), **kw)
        if riv:
            P, N = [], []
            for u, v in ((.12, .14), (.88, .14), (.12, .86), (.88, .86)):
                P.append(pt(u, v, -.001)); N.append(nrm(*ya(u, v)))
            rivets(m, P, N, **kw)
        pt.ya, pt.kw, pt.off = ya, kw, off
        return pt

    def deco(f, u0, u1, v0, v1, c, k='paint', o=.003, nu=6, nv=3):
        m.add(grid([[f(u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv, o) for i in range(nu + 1)] for j in range(nv + 1)], False, flip=True), c, k, .8, sharp=60, **f.kw)

    def label(f, s, u, v, size, c, rot=0):
        """Lettering draped over a plate; u runs right to left seen from outside."""
        g = text(s, size, .002, bold=.0008, res=1).rot(0, 0, rot)
        yy, a = f.ya(u, v)
        rx = C.at(yy)[0] + f.off; da = math.degrees(1 / rx)
        g.warp(lambda p: C.pt(yy + p[1], a - p[0] * da, f.off + .0135 + p[2]))
        m.add(g, c, 'paint', .7, **f.kw)

    def hazard(f, u0, u1, v0, v1, n=5):
        deco(f, u0, u1, v0, v1, '#b8922a')
        w = (u1 - u0) / n
        for i in range(n):
            a = u0 + i * w
            m.add(grid([[f(a, v0, .005), f(a + w * .45, v0, .005)], [f(min(u1, a + w * .5), v1, .005), f(min(u1, a + w * .95), v1, .005)]], False, flip=True), '#22201c', 'paint', .8, **f.kw)

    # chest: an off-white shell with a fragment of signage, a slatted vent opposite
    A = plate(1.215, 1.43, 36, 87, '#a59d88', 'satin', skew=5, bone='chest2', off=.022, bulge=.012, tilt=.02)
    deco(A, .16, .84, .56, .8, '#7e2c24')
    label(A, 'EXI', .52, .68, .036, '#d6ccb4')
    deco(A, .2, .8, .22, .27, '#3a3a38'); deco(A, .2, .6, .32, .37, '#3a3a38')
    Bp = plate(1.24, 1.44, 94, 142, '#4f6066', 'paint', skew=-6, bone='chest2', off=.024, bulge=.012, tilt=-.015, taper=.3)
    for i in range(5): deco(Bp, .24, .76, .22 + i * .12, .28 + i * .12, BLACK, 'rubber')
    # belly lames
    Cp = plate(1.075, 1.215, 50, 89, '#8c7a52', 'paint', off=.018, taper=.12, bulge=.012, tilt=-.01)
    hazard(Cp, .12, .88, .3, .7)
    D = plate(1.07, 1.235, 93, 132, '#6a3a32', 'paint', off=.02, skew=7, bulge=.012)
    label(D, '07', .52, .5, .062, '#cfc6ae', 8)
    E = plate(1.1, 1.27, 134, 178, '#6c7468', 'paint', off=.018, skew=-6, bulge=.012)
    deco(E, .2, .8, .4, .6, '#a8a08a')
    plate(1.09, 1.215, 6, 48, '#4a5462', 'paint', off=.018, bulge=.01)
    plate(1.27, 1.4, -8, 34, '#7a5a40', 'rust', off=.016, bone='chest2')
    plate(1.28, 1.41, 144, 186, '#8a8478', 'metal', off=.016, bone='chest2')
    plate(1.2, 1.43, 226, 314, '#6a6e70', 'metal', off=.018, bone='chest2')
    plate(1.06, 1.2, 238, 302, '#7a5a40', 'rust', off=.016)
    # belt, pouches, tassets
    m.add(C.shell(y(.985), y(1.045), .014, 28, 1, lip=.014), STRAP, 'leather', bone='hips')
    m.add(box(.06, .054, .016, C.front(0, y(1.015), .022), .004, 1), '#8c7a50', 'metal', bone='hips')
    m.add(box(.036, .03, .018, C.front(0, y(1.015), .023), .002, 1), STRAP, 'leather', bone='hips')
    for a, w, c in ((8, .07, '#5a4a36'), (172, .08, '#4e4a3a'), (215, .07, '#5a4a36'), (325, .06, '#64402e')):
        p = C.pt(y(.99), a, .04); n = nrm(y(.99), a); ang = math.degrees(math.atan2(n[0], n[2]))
        m.add(rbox(w, .095, .045, .014, n=2).rot(0, ang).move(p), c, 'leather', .9, bone='hips')
        m.add(rbox(w + .006, .036, .05, .01, (0, .032, 0), n=2).rot(0, ang).move(p), STRAP, 'leather', bone='hips')
    for a0, a1, v0, c, k in ((114, 158, .35, '#6e523c', 'paint'), (384, 426, .5, '#666c62', 'paint'), (252, 298, .5, '#4f6066', 'paint')):
        pt = lambda u, v, o=0, a0=a0, a1=a1, v0=v0: tail(u, v0 + (.92 - v0) * v, .016 + o + .008 * math.sin(math.pi * u), a0 + 10 * (1 - v) ** 2, a1 - 4 * (1 - v))
        m.add(panel(pt, 8, 5, .014), c, k, .9, skin=tsk, sharp=50, paint=mottle(c, .07, 40))

    # shoulders, authored hanging and turned back into the bind pose
    hang = lambda g: g.rot(0, 0, math.degrees(1.36), about=ua)
    def dome(r, h, lat0, tilt=28, off=(.012, .0, 0), sz=1.08):
        g = ball(r, 20, 8, (1, h, sz), lat=(lat0, 90))
        g = mod(g, ('solid', .008))
        return hang(g.rot(0, 0, -tilt).move(ua + V(*off)))
    m.add(dome(.088, .95, -18), '#7e5638', 'paint', .9, bone='uaL', sharp=60, paint=mottle('#7e5638', .08, 40))
    m.add(hang(mod(ball(.091, 20, 2, (1, .95, 1.08), lat=(-18, -8)), ('solid', .004)).rot(0, 0, -28).move(ua + V(.012, 0, 0))), '#b8922a', 'paint', .9, bone='uaL')
    m.add(shell_on(ua, fa, .3, .62, .076, .07, (105, 255), bulge=.006), '#7e5638', 'paint', .9, bone='uaL', sharp=50)
    for i in range(3):
        g = mod(ball(.086 - i * .004, 18, 4, (1, .8, 1.1), lat=(-10, 90 if i == 0 else 40)), ('solid', .007))
        m.add(hang(g.rot(0, 0, -30 - i * 12).move(ua + V(.012 + i * .012, .005 - i * .045, 0))).mirror(), ['#5a686c', '#8d9196', '#4a5462'][i], 'metal' if i == 1 else 'paint', .9, bone='uaR', sharp=50)
    m.add(shell_on(ua, fa, .5, .88, .068, .063, (115, 245), skew=12).mirror(), '#a59d88', 'satin', .9, bone='uaR', sharp=50)
    m.add(band(ua, fa, .72, .062, .024), STRAP, 'leather', bone='uaL')
    # elbow cops and bracers
    m.add(ball(.04, 12, 6, (1, 1, .6), fa + V(0, 0, -.05)), IRON, 'metal', .9, bone='faL', both=True)
    m.add(shell_on(fa, ha, .2, .86, .07, .058, (80, 280), n=12, bulge=.01), '#a59d88', 'satin', .9, bone='faL', sharp=50)
    m.add(shell_on(fa, ha, .42, .56, .079, .076, (130, 230), n=6, rows=1, bulge=0, taper=0, lip=.004), '#7e2c24', 'paint', bone='faL')
    m.add(shell_on(fa, ha, .25, .86, .068, .058, (95, 265), n=12, bulge=.008).mirror(), '#6a3a32', 'paint', .9, bone='faR', sharp=50)
    for dz in (-.02, .02):
        m.add(rod(fa + (ha - fa) * .3 + V(0, .074, dz), fa + (ha - fa) * .82 + V(0, .064, dz), .007, n=8).mirror(), STEEL, 'metal', bone='faR')
    for t in (.32, .76): m.add(band(fa, ha, t, .064 - t * .012, .02), STRAP, 'leather', bone='faL', both=True)
    # thighs, knees and shins
    m.add(shell_on(th, sh, .5, .85, .086, .08, (50, 150), bulge=.008), '#4a5462', 'paint', .9, bone='thL', sharp=50)
    m.add(shell_on(sh + V(0, .075, 0), sh - V(0, .085, 0), 0, 1, .078, .074, (35, 145), bulge=.02, taper=.4), '#4f6066', 'paint', .9, bone='shL', sharp=60)
    m.add(shell_on(sh, ft, .18, .62, .082, .08, (40, 140), bulge=.01), '#6c7468', 'paint', .9, bone='shL', sharp=50)
    m.add(shell_on(sh + V(0, .065, 0), sh - V(0, .075, 0), 0, 1, .078, .076, (45, 135), bulge=.016, taper=.25).mirror(), '#8d9196', 'metal', .9, bone='shR', sharp=60)
    m.add(shell_on(sh, ft, .2, .58, .082, .08, (50, 130), skew=10, bulge=.01).mirror(), '#9a7c34', 'paint', .9, bone='shR', sharp=50)
    for t in (.04, .32): m.add(band(sh, ft, t, .077, .022), STRAP, 'leather', bone='shL', both=True)

    # ---- plated gloves
    m.group = G['gloves']
    hand(m, '#3a332c', 'leather', s=1.18, glove=True)
    m.add(rbox(.064, .016, .074, .007, ha + V(.05, .023, 0), n=2), '#7b8478', 'metal', .9, bone='handL', both=True)
    f1 = J['fingL']
    for dz in (.035, .012, -.013, -.036):
        m.add(box(.028, .009, .017, f1 + V(.02, .013, dz), .002, 1), STEEL, 'metal', .9, bone='fingL', both=True)
        m.add(box(.02, .008, .015, f1 + V(.058, .012, dz), .002, 1), STEEL, 'metal', .9, bone='fing2L', both=True)
    m.add(limb(fa, ha, [(.8, .054), (.84, .058), (1.04, .044)], n=14), '#3a332c', 'leather', bone='faL', both=True)

    # ---- helmet, assembled from panels so the T slit is a true opening
    m.group = G['helmet']
    H = Form([(-.132, .07, (.1, .09)), (-.11, .088, (.118, .104)), (-.06, .1, (.128, .118)), (.0, .106, (.13, .126)), (.05, .104, (.124, .124)), (.095, .09, (.106, .11)), (.128, .062, (.074, .078)), (.146, .028, (.034, .036)), (.15, .004, (.004, .004))], e=2.25)
    def hp(yy, a, off=0.0):
        p = H.pt(yy, a, off)
        d = abs((a - 90 + 180) % 360 - 180)
        # a prow down the face and a slight flare at the nape
        p[2] += .016 * max(0, 1 - d / 40) ** 1.5 * (1 - min(1, max(0, (yy - .04) / .08)))
        return p
    def hpan(y0, y1, a0, a1, off=0.0, nu=12, nv=6, lip=.012):
        f = a0 if callable(a0) else (lambda v: (a0, a1))
        return panel(lambda u, v, o: hp(y0 + (y1 - y0) * v, f(v)[0] + (f(v)[1] - f(v)[0]) * u, off + o), nu, nv, lip, .003)
    o = hc + V(0, -.006, .006)
    HELM = '#74787a'
    with m.on('head'), m.at(o):
        m.add(H.shell(-.125, .14, -.018, 20, 10), '#0a0a0b', 'rubber')
        s0, s1, sw, st = .008, .03, 40, 5.5
        m.add(H.shell(s1, .15, 0, 36, 12, lip=.012), HELM, 'metal', .8, sharp=60, paint=mottle(HELM, .08, 50))
        m.add(H.shell(s0, s1 + .002, 0, 28, 1, arc=(90 + sw, 450 - sw), lip=.012), HELM, 'metal', .8, sharp=60)
        m.add(H.shell(-.128, s0 + .002, 0, 22, 7, arc=(150, 390), lip=.012), HELM, 'metal', .8, sharp=60)
        for sg, c in ((1, '#958f80'), (-1, '#7a6858')):  # cheek plates of different makes
            arc = (lambda v: (90 + st + 2.5 * (1 - v), 156)) if sg > 0 else (lambda v: (24, 90 - st - 2.5 * (1 - v)))
            m.add(hpan(-.136, s0, arc, 0, .006, 12, 8, .016), c, 'paint', .9, sharp=50, paint=mottle(c, .08, 50))
        m.add(hpan(-.136, -.09, 90 - st - 4, 90 + st + 4, .005, 4, 3, .014), '#7a6858', 'paint', .9)
        # brow
        m.add(hpan(s1 - .001, s1 + .018, 42, 138, .007, 18, 2, .01), '#4a5462', 'paint', .9)
        m.add(H.shell(-.132, -.118, .005, 24, 1, arc=(150, 390), lip=.008), IRON, 'metal')
        # something glitters inside
        m.add(ball(.007, 10, 6, (1.3, .8, .5), (0.031, .019, .108)), '#d8c8b0', 'lens', .2, both=True)
        # crest, ear housings, a patched panel, rivets
        cr = [hp(q, 90, .003) for q in (.05, .08, .11, .13, .145)] + [V(0, .152, 0)] + [hp(q, 270, .003) for q in (.145, .13, .11, .08, .04, 0, -.05, -.1)]
        m.add(ribbon(cr, [unit(p - V(0, min(p[1], .02), 0)) for p in cr], .02, .007, 2), '#7e5638', 'paint', .9)
        m.add(hpan(.055, .115, 195, 250, .005, 8, 4, .006), '#9a7c34', 'paint', .9)
        m.add(hinge(V(.106, -.02, -.012), .034, .022, (1, 0, 0), 18), '#a59d88', 'satin', .8)
        m.add(cap(V(.117, -.02, -.012), .02, (1, 0, 0), .01), IRON, 'metal')
        m.add(hinge(V(-.106, -.02, -.012), .028, .026, (1, 0, 0), 12), '#4f6066', 'paint', .8)
        m.add(rod((-.12, 0, -.022), (-.13, .12, -.05), .004, .002, 6), STEEL, 'metal')
        for i in range(3): m.add(hpan(-.1 + i * .022, -.091 + i * .022, 112, 134, .008, 4, 1, .005), BLACK, 'rubber')
        m.add(hpan(-.09, -.04, 44, 66, .009, 4, 3, .006), '#5e6266', 'metal')
        P = [hp(yy, a, .006) for yy, a in ((-.015, 148), (-.105, 148), (-.015, 32), (-.105, 32))] + [hp(.039, a, .008) for a in (50, 130)]
        rivets(m, P, [unit(p * [1, 0, 1]) for p in P], .0045)

    # ---- knapsack
    m.group = G['pack']
    with m.on('chest2'):
        c = V(0, y(1.22), -.24)
        body = loft([(-.23, .12, .07), (-.2, .16, .105), (-.05, .17, .12), (.1, .16, .11), (.2, .135, .09), (.235, .08, .05)], n=22, e=3.2, sub=2)
        m.add(mod(body, ('disp', .02, .12)).move(c), '#665a44', 'cloth', .9, sharp=80, paint=mottle('#665a44'))
        m.add(loft([(.08, .172, (.1, .13)), (.16, .162, (.1, .122)), (.225, .125, (.08, .095)), (.25, .05, .04)], n=20, e=3, sub=1).move(c), '#574c3a', 'cloth', .9, sharp=80)
        m.add(mod(rbox(.22, .15, .07, .03, n=3), ('disp', .01, .08)).move(c + V(0, -.1, -.13)), '#574c3a', 'cloth', .9, sharp=80)
        m.add(rbox(.23, .05, .08, .02, c + V(0, -.04, -.133), n=2), '#4a4030', 'leather')
        m.add(rbox(.06, .16, .12, .025, c + V(.185, -.09, 0), n=2), '#574c3a', 'cloth', .9, both=True)
        m.add(cyl(.035, .16, 12, b=.01).move(c + V(.19, -.03, 0)), '#7a8a8a', 'metal', .8)
        m.add(cyl(.02, .03, 10).move(c + V(.19, .13, 0)), IRON, 'metal')
        for sx in (-.08, .08):
            pts = [c + V(sx, .235, -.03), c + V(sx, .18, -.115), c + V(sx, .09, -.128), c + V(sx, .02, -.125), c + V(sx, -.02, -.176), c + V(sx, -.17, -.168), c + V(sx, -.21, -.1)]
            m.add(ribbon(pts, [V(0, .8, -.6), V(0, .4, -1), V(0, 0, -1), V(0, 0, -1), V(0, .3, -1), V(0, 0, -1), V(0, -.6, -.8)], .026), STRAP, 'leather')
            m.add(box(.034, .03, .012, c + V(sx, .05, -.14), .003, 1), STEEL, 'metal')
        roll = along_x([(-.21, .05, .05), (-.2, .064, .064), (0, .06, .06), (.2, .064, .064), (.21, .05, .05)], c + V(0, .295, .01), n=16)
        m.add(mod(roll, ('disp', .008, .06)), '#6e3a30', 'cloth', .9, sharp=80)
        for sx in (-.12, .12): m.add(along_x([(-.013, .067, .067), (.013, .067, .067)], c + V(sx, .295, .01), n=16, caps=False), STRAP, 'leather')
        m.add(cap(c + V(.211, .295, .01), .032, (1, 0, 0), .004), '#522a22', 'cloth', both=True)
        for sg in (1, -1):
            pts = [c + V(sg * .09, .17, .08), V(sg * .105, y(1.505), -.08), V(sg * .11, y(1.51), .02), C.front(sg * .12, y(1.43), .04), C.front(sg * .135, y(1.32), .045), C.pt(y(1.2), 90 - sg * 72, .04), C.pt(y(1.13), 90 - sg * 100, .03), c + V(sg * .13, -.17, .07)]
            ns = [V(0, .5, -1), V(0, 1, -.3), V(0, 1, .4), V(sg * .4, .5, 1), V(sg * .6, 0, 1), V(sg, 0, .3), V(sg, 0, -.2), V(sg * .5, 0, -1)]
            m.add(ribbon(pts, ns, .036, .008), STRAP, 'leather')

    m.group = G['radio']
    with m.on('chest2'):
        c = V(0, y(1.28), -.47)
        m.add(box(.27, .3, .14, c, .015), '#5b6150', 'paint', .8)
        for i in range(5): m.add(box(.16, .012, .01, c + V(0, -.08 + i * .03, -.072)), BLACK, 'rubber')
        for sx in (-.1, .1): m.add(box(.025, .32, .3, c + V(sx, 0, .07)), STRAP, 'leather')
        m.add(rod(c + V(.1, .15, 0), c + V(.14, .75, -.05), .006, .003, 6), STEEL, 'metal')
        a, b2, d = c + V(-.1, .15, 0), V(-.27, y(1.75), -.25), V(-.2, y(1.42), .27)
        for o2 in (V(.012, 0, 0), V(-.012, 0, 0)):  # an Anglepoise arm
            m.add(rod(a + o2, b2 + o2, .006, n=6), IRON, 'metal'); m.add(rod(b2 + o2, d + o2, .006, n=6), IRON, 'metal')
        for q in (a, b2, d): m.add(hinge(q, .02, .04, (1, 0, 0), 10), STEEL, 'metal')
        m.add(box(.17, .12, .014, d, .005).rot(-40, about=d), BLACK, 'plastic')
        m.add(box(.15, .1, .004, d + V(0, 0, -.009)).rot(-40, about=d), '#7fd0ff', 'screen', .6)
    m.group = 0
    m.opts = dict(lod=.3)
    return m
