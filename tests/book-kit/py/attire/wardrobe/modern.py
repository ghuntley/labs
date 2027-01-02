"""Contemporary clothing."""
from .common import *


def footwear(F, under, id, upper=('leather', '#4a3022'), base=('rubber', '#2a2624'), lace='#3a2c22', shaft=0.2, laced=True, nl=7, cap=True, **kw):
    gm = Garment(F, id, under, main=dict(fabric=upper[0], color=upper[1], color2='#6e5a44', rough=0.58), sole=dict(fabric=base[0], color=base[1]), trim=('canvas', lace), metal=('iron', '#55504a'))
    for s in 'LR':
        g, so, L = shoe(F, s, shaft=shaft, **kw)
        def paint(t, L=L):
            q = (t.z - L.z0) / (L.z1 - L.z0); yb = t.y - L.base
            # toe cap, heel counter, quarters
            if cap: t.seam((q - 0.76 - 0.05 * (yb / 0.05)) * 0.28, t.x, 'top', where=(yb < 0.08), k=0.7)
            t.seam((q - 0.30 + yb * 1.2) * 0.28, t.y, 'top', where=(yb < 0.12), k=0.7)
            t.stitch(yb, t.z + t.x, 0.008, thread=0.4)
            # flex creases over the vamp and at the ankle
            S = Strokes(3); S.zigzag(5, 0.0, 0.175, 0.215, 0.03, 0.004, 0.0012, 0.25)
            t.h = t.h + strokes(t.x - L.cx(q), q * 0.28, 0, S.S) * (yb > 0.02)
            if shaft > 0:
                S = Strokes(5); S.zigzag(5, 0.0, 0.09, 0.17, 0.06, 0.008, 0.0015)
                a = np.arctan2(t.x - L.ank[0], t.z - L.ank[2]); t.h = t.h + strokes(a * 0.05, t.y, TAU * 0.05, S.S)
            t.wear = np.maximum(t.wear * 0.4, np.maximum(ss(0.86, 1.0, q), ss(0.1, 0.0, q)) * 0.7)
            t.dirt = np.maximum(t.dirt * 0.5, ss(0.05, 0.0, yb))
        gm.add(g, 'main', thick=0.004, collide=True, paint=paint, kind='shoe', tris=1600, stitch=dict(kind=None, hem=0.008, rows=1), reach=0.05, margin=0.02, density=1.2)
        gm.add(so, 'sole', hard=True, paint=lambda t: t.groove(((t.z * 80) % 1 - 0.5) * 0.0125, 0.002, 0.001, 0.3, where=t.N[:, 1] < -0.5), density=0.6)
        if laced:
            l, e, tg = laces(F, L, g, n=nl, q0=0.64, width=0.017, r=0.0017)
            gm.add(tg, 'main', walls=0.003, paint=chain(stitches(1, 0.004), lambda t: t.fill(1.0, shade=0.8)), stitch=False)
            gm.add(l, 'trim', density=0.5, nopaint=True); gm.add(e, 'metal', density=0.4, nopaint=True)
    gm.hide.append(lambda P: (P[:, 1] < (F.y(shaft) - 0.03 if shaft else 0.05)) & (np.abs(P[:, 0]) < 0.4))
    return gm


@item(solo=True, q=dict(res=512, budget=0.28))
def boots_work(F, under, **o): return footwear(F, under, 'boots_work', ('leather', '#4e3426'), ('rubber', '#2e2824'), '#5a4634', 0.19, nl=8, sole=0.013, heel=0.010, toe=0.008, toe_h=1.0, shaft_ease=0.006, ease=0.005, width=0.95, grow=0.0025)


@item(solo=True, over=['jeans'])
def tshirt(F, under, color='#7c7d7a', inner=False, **o):
    gm = Garment(F, 'tshirt', under, main=('jersey', color))
    g = top(F, hem=0.90, sleeve=0.55, ease=0.006 if inner else 0.010, fit=0.7 if inner else 0.5, fall=0.3, sleeve_fit=0.8 if inner else 0.6, sleeve_ease=0.006 if inner else 0.010,
            neck=dict(width=0.012, front=0.025), under=under, panels='tee')
    drape_top(F, gm, g, 'light', 0.8 if inner else 0.9, 3)
    gm.add(g, thick=0.003, collide=True, stitch=dict(kind='plain', hem=0.02, rows=2, thread=0.3), density=1.1 if inner else 1.0)
    gm.add(binding(g, F.nk['c'], 0.016, 0.002), 'main', thick=0.003, follow=g, kind='band', stitch=False, crumple=0.2,
           paint=lambda t: (t.groove(t.attr('pv') - 0.014, 0.001, 0.001, 0.3), setattr(t, 'h', t.h + 0.0003 * np.sin(t.uv[:, 0] * TAU / 0.004))))
    return gm


@item(solo=True, over=['boots_work'])
def jeans(F, under, color='#2e3a50', **o):
    gm = Garment(F, 'jeans', under, main=dict(fabric='denim', color=color, color2='#8a6c48', wear=0.35), metal=('bronze', '#a8703c'))
    s = F.s; waist = 1.03
    g = trousers(F, waist=waist, length=1.93, ease=0.007, leg_ease=0.010, fit=0.4, taper=0.76, under=under, edge=0.011)
    drape_legs(F, gm, g, 'medium', 0.9, 5, stack=1.0)
    Mf, Mb = front(g), front(g, back=True)
    wy = float(F.y(waist)); cy = F.L['crotch'][1]

    def paint(t):
        fr = t.z > F.zc
        # front pocket openings
        for sg in (1, -1):
            cx, cyy = sg * 0.175 * s, wy - 0.01
            d = np.hypot((t.x - cx) * 1.0, (t.y - cyy) * 0.9) - 0.105 * s
            w = fr & (t.x * sg > 0.03) & (t.y > wy - 0.16)
            a = np.arctan2(t.y - cyy, t.x - cx) * 0.1
            t.groove(d, 0.0015, 0.002, 0.5, w); t.stitch(d, a, 0.005, where=w * (d > 0)); t.stitch(d, a, 0.011, where=w * (d > 0))
            t.shade = t.shade * (1 - 0.12 * w * (d < 0))
        # fly J
        fx = t.x - 0.035 * s; fy = t.y - (cy + 0.07 * s)
        d = np.where(fy > 0, fx, np.hypot(np.maximum(t.x, 0), fy) - 0.035 * s)
        w = fr & (t.x > -0.002) & (t.y < wy - 0.04)
        t.stitch(d, t.y + t.x, 0.0, where=w); t.stitch(d + 0.006, t.y + t.x, 0.0, where=w)
        t.groove(d - 0.004, 0.002, 0.0008, 0.15, w)
        # back yoke
        d = t.y - (wy - 0.07 * s - 0.03 * s * (1 - np.abs(t.x) / 0.17))
        t.seam(d, t.x, 'flat', where=~fr)
        # fading follows the crests of the folds
        t.wear = np.clip(t.wear * 0.9 + np.clip(t.foldh / 0.006, -0.6, 1) * 0.15, 0, 1)
    gm.add(g, thick=0.004, collide=True, paint=paint, stitch=dict(kind='flat', hem=0.016, rows=1, thread=0.75, side='top'))
    wb = belt(g, F, (wy - 0.022,), 0.04, 0.003, tilt=0.008, stiff=False)
    gm.add(wb, 'main', thick=0.004, follow=g, paint=lambda t: [t.stitch(np.minimum(t.attr('pv'), 0.04 - t.attr('pv')), t.attr('pu'), 0.005, thread=0.75)], stitch=False)
    for sg in (1, -1):
        pk = patch(Mb, sg * 0.085 * s, wy - 0.105 * s, 0.135 * s, 0.12 * s, 0.0025, 0.002, r=0.002, rb=0.01, taper=0.15, point=0.03, rot=sg * 0.08)
        gm.add(pk, 'main', walls=0.004, follow=g, stitch=False, paint=chain(stitches(2, 0.004, 0.75), lambda t: t.stitch(t.attr('pv') - 0.05 - 0.02 * np.cos(t.attr('pu') * 40), t.attr('pu'), 0.0, thread=0.75)))
    for a in (0.45, 1.5, 2.6, -0.45, -1.5, -2.6):   # belt loops
        p, n = wb.at(a, 0.004)
        lp = ribbon(np.array([p + [0, -0.028, 0], p + n * 0.004 + [0, -0.015, 0], p + n * 0.004 + [0, 0.015, 0], p + [0, 0.026, 0]]), np.tile(n, (4, 1)), 0.012, 0.0)
        gm.add(lp, 'main', thick=0.002, follow=g, stitch=False)
    gm.add(buttons(Mf, [(0.0, wy - 0.03)], 0.009, 'snap', 0.006), 'metal', follow=g, rigid=True)
    return gm


@item()
def belt_leather(F, under, color='#3e2a1e', y=1.005, width=0.036, **o):
    gm = Garment(F, 'belt_leather', under, main=('leather', color, '#8a7050'), metal=('brass', '#b09a70'))
    S = worn(F, under)
    b = belt(S, F, y, width, 0.006, tilt=0.008)
    gm.add(b, 'main', thick=0.004, solid=True, follow=S, stitch=False, paint=lambda t: (t.stitch(np.minimum(t.attr('pv'), width - t.attr('pv')), t.attr('pu'), 0.004, thread=0.6)))
    p, n = b.at(0.0, 0.0)
    gm.add(place(buckle(0.05, width + 0.012), p, n), 'metal', follow=S, rigid=True)
    return gm


@item(solo=True, over=['jeans', 'belt_leather', 'tshirt'])
def jacket_field(F, under, color='#5d5b45', open=True, **o):
    """M-65 style field jacket in cotton sateen."""
    s = F.s
    gm = Garment(F, 'jacket_field', under, main=dict(fabric='sateen', color=color, color2='#6a6750', wear=0.3), lining=dict(fabric='sateen', color=color, like='main'), metal=('iron', '#4a4640'),
                 trim=dict(fabric='nylon', color='#34342c', color2='#8a7a58'))
    hem_y = 0.84; waist = 1.09
    # an open jacket parts from the chest down and swings a little wider at the hem
    of = [(0.8, 0.052), (1.0, 0.042), (1.2, 0.034), (1.38, 0.032), (1.5, 0.045)] if open else None
    g = top(F, hem=hem_y, sleeve=1.97, ease=[(0.8, 0.018), (1.1, 0.02), (1.3, 0.02), (1.45, 0.012)], body_ease=0.009, fit=0.1, fall=0.15, square=0.25, boxy=0.55,
            cinch=(waist, 0.008, 0.03), sleeve_fit=0.45, sleeve_ease=0.012, cuff=0.011, neck=dict(width=0.010, front=0.012, ring=True), open_front=of, under=under,
            structure=1.0, panels='jacket', yoke=('back', 1.36), edge=0.011)
    cy = F.y_chest; py = float(F.y(1.04))
    # pockets sit between the storm flap and the side of the chest; laid out round the body
    P_ = [(0.112, cy + 0.03 * s, 0.105, 0.145), (0.128, py, 0.13, 0.155)]
    calm = np.ones(len(g.V)); th = F.theta(g.V) * 0.16 * s
    for (px, yy, w, h) in P_:
        inside = ss(w / 2 * s + 0.02, w / 2 * s - 0.01, np.abs(np.abs(th) - px * s)) * ss(yy - h * s - 0.02, yy - h * s + 0.01, g.V[:, 1]) * ss(yy + 0.03, yy, g.V[:, 1])
        calm = np.minimum(calm, 1 - 0.7 * inside)
    drape_top(F, gm, g, 'medium', 1.0, 7, hang=1.2, stack=1.0, mask=calm, open=1.0 if open else 0.0)
    if open:
        # the free fronts curl outward a little toward the hem
        ed = edge_distance(g); fr = (g.V[:, 2] > F.zc) * ss(0.14 * s, 0.05 * s, np.abs(g.V[:, 0])) * ss(F.y(1.3), F.y(0.85), g.V[:, 1])
        g.V = g.V + norm(smooth(g.N, g.A, 6)) * (0.006 * s * fr * ss(0.08, 0.0, ed))[:, None]
    T_ = torso_only(F, g); Mw = around(T_, F)
    wy = float(F.y(waist))

    edges_ = [front_edge(F, g, sg, 56, top=0.004, bottom=0.003) for sg in (1, -1)] if open else []

    def paint(t):
        w = (t.C['arm'] < 0.3) * 1.0
        # storm flap over the zip on the left front, a narrow facing on the right
        for (P, N, I), wd in zip(edges_, (0.036, 0.025)):
            d, a_ = t.lines([P], 0.07); k = (t.z > F.zc) * (np.sign(t.x) == np.sign(P[0, 0])) * w
            t.h = t.h + ss(wd + 0.002, wd - 0.002, d) * 0.0012 * k
            t.groove(d - wd - 0.001, 0.0013, 0.0012, 0.35, k)
            t.stitch(d, a_, wd - 0.004, where=k); t.stitch(d, a_, 0.006, where=k)
            t.pucker(d - wd, a_, 0.0005, 0.012, k)
        # waist drawcord channel with gathers above and below
        a = t.C['th'] * 0.16; dy = t.y - wy
        for o_ in (-0.011, 0.011): t.stitch(dy - o_, a, 0.0, where=w)
        ch = np.exp(-(dy / 0.012) ** 2) * w
        t.h = t.h + ch * 0.0008 + wrinkle.at('hang', a, dy, 0.16, 0, 5, 3.0, 1.5) * 0.0011 * np.exp(-(dy / 0.045) ** 2) * w
        t.groove(np.abs(dy) - 0.014, 0.0015, 0.0006, 0.12, w)
        # bi-swing pleats behind the shoulders
        bk_ = (t.z < F.J['uaL'][2]) * w * ss(F.y(1.2), F.y(1.24), t.y) * (t.y < F.y(1.36))
        q = np.abs(t.x) - 0.13 * s
        t.groove(q, 0.0015, 0.002, 0.4, bk_); t.ridge(q + 0.006, 0.006, 0.0012, bk_); t.stitch(q, t.y, 0.004, where=bk_ * (q < 0))
        t.wear = np.clip(t.wear + np.clip(t.foldh / 0.008, 0, 1) * 0.3, 0, 1)
    gm.add(g, thick=0.004, lip=0.03, collide=True, paint=paint, lining='lining', stitch=dict(kind='top', hem=0.025, rows=1, thread=0.35, centre=None if open else 'top', hem_where=(lambda t: 1 - ((t.z > F.zc) * (np.abs(t.x) < 0.1 * s) * (t.y > F.y(hem_y) + 0.03))) if open else None))
    trim_hidden(gm, g, 0.05)
    for P, N, I in edges_:
        gm.add(zipper(P - I * 0.0025 - N * 0.002, N, 0.008, 0.0), 'trim', follow=g, paint=paint_zip, stitch=False)
    c = soft_collar(F, g, stand=0.036, fall=0.06, point=0.4, roll=0.005, open_=0.6 if open else 0.0, reach=0.25, seed=3, n=56)
    gm.add(c, 'main', thick=0.004, solid=True, stitch=False, crumple=0.8,
           paint=chain(stitches(1, 0.005, 0.35), lambda t: t.stitch(t.attr('pv'), t.attr('pu'), 0.011, thread=0.35)))
    for i, sg in enumerate((1, -1)):
        (px, yy, w, h), (qx, qy, qw, qh) = P_
        soft_pocket(gm, Mw, g, sg * px * s, yy, w * s, h * s, flap=0.035 * s, depth=0.007, point=0.02 * s, seed=3 + i, pleat=0.018)
        soft_pocket(gm, Mw, g, sg * qx * s, qy, qw * s, qh * s, flap=0.04 * s, depth=0.008, point=0.02 * s, seed=8 + i)
    for sd, sg in (('L', 1), ('R', -1)):
        tab = limb_ring(g, F, 'arm' + sd, 1.85, 1.95, 0.003, 10, 3, arc=(0.4, 2.0))
        gm.add(tab, 'main', thick=0.0025, follow=g, paint=stitches(1, 0.004, 0.35), stitch=False)
        x0, y0 = shoulder_point(F)
        a, b = F.nk['c'] + [sg * 0.11 * s, 0.0, -0.01], np.array([sg * (x0 - 0.005), y0 + 0.01, F.J['uaL'][2]])
        ep = strap(g, [a + [0, 0.03, 0], (a + b) / 2 + [0, 0.05, 0], b], 0.04, 0.003, 12)
        gm.add(ep, 'main', thick=0.003, follow=g, paint=stitches(1, 0.005, 0.35), stitch=False)
    return gm


outfit('casual_jacket', ['boots_work', 'jeans', 'belt_leather', ('tshirt', dict(inner=True)), 'jacket_field'])
