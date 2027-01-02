"""Contemporary clothing."""
from .common import *


def footwear(F, under, id, upper=('leather', '#4a3022'), base=('rubber', '#2a2624'), lace='#3a2c22', shaft=0.2, laced=True, nl=7, **kw):
    gm = Garment(F, id, under, main=dict(fabric=upper[0], color=upper[1]), sole=dict(fabric=base[0], color=base[1]), trim=('leather', lace), metal=('iron', '#55504a'))
    for s in 'LR':
        g, so, L = shoe(F, s, shaft=shaft, **kw)
        def paint(t, L=L):
            q = (t.z - L.z0) / (L.z1 - L.z0); yb = t.y - L.base
            # toe cap, heel counter, quarters
            t.seam((q - 0.74 - 0.05 * (yb / 0.05)) * 0.28, t.x, 'top', where=(yb < 0.08))
            t.seam((q - 0.30 + yb * 1.2) * 0.28, t.y, 'top', where=(yb < 0.12))
            t.stitch(yb, t.z + t.x, 0.008, thread=0.5)
            # flex creases over the vamp and at the ankle
            S = Strokes(3); S.many(7, (-0.03, 0.03), (0.17, 0.20), (-0.3, 0.3), (0.02, 0.04), (0.004, 0.007), 0.0012)
            t.h = t.h + strokes(t.x - L.cx(q), q * 0.28, 0, S.S) * (yb > 0.02)
            if shaft > 0:
                S = Strokes(5); S.zigzag(5, 0.0, 0.09, 0.17, 0.06, 0.008, 0.0015)
                a = np.arctan2(t.x - L.ank[0], t.z - L.ank[2]); t.h = t.h + strokes(a * 0.05, t.y, TAU * 0.05, S.S)
            t.wear = np.maximum(t.wear, np.maximum(ss(0.85, 1.0, q), ss(0.12, 0.0, q)) * 0.9)
            t.dirt = np.maximum(t.dirt, ss(0.06, 0.0, yb))
        gm.add(g, 'main', thick=0.004, collide=True, paint=paint, kind='shoe', tris=2200, stitch=dict(kind=None, hem=0.008, rows=1), reach=0.05, margin=0.02)
        gm.add(so, 'sole', hard=True, paint=lambda t: t.groove(((t.z * 80) % 1 - 0.5) * 0.0125, 0.002, 0.001, 0.3, where=t.N[:, 1] < -0.5), density=0.6)
        if laced:
            l, e, tg = laces(F, L, g, n=nl)
            gm.add(tg, 'main', walls=0.004, paint=stitches(1, 0.004), stitch=False)
            gm.add(l, 'trim', density=0.5, nopaint=True); gm.add(e, 'metal', density=0.5, nopaint=True)
    gm.hide.append(lambda P: (P[:, 1] < (F.y(shaft) - 0.03 if shaft else 0.05)) & (np.abs(P[:, 0]) < 0.4))
    return gm


@item()
def boots_work(F, under, **o): return footwear(F, under, 'boots_work', ('leather_worn', '#5a3b26'), ('rubber', '#3b3029'), '#8a6a48', 0.19, sole=0.022, heel=0.012, toe_h=1.1)


@item()
def tshirt(F, under, color='#8d8f8a', **o):
    gm = Garment(F, 'tshirt', under, main=('jersey', color))
    g = top(F, hem=0.90, sleeve=0.55, ease=0.010, fit=0.5, fall=0.3, sleeve_fit=0.6, sleeve_ease=0.010, neck=dict(width=0.014, front=0.03), under=under, panels='tee')
    drape_top(F, gm, g, 'light', 0.9, 3)
    gm.add(g, thick=0.003, collide=True, stitch=dict(kind='plain', hem=0.02, rows=2, thread=0.3))
    gm.add(binding(g, F.nk['c'], 0.018, 0.002), 'main', thick=0.003, follow=g, kind='band')
    return gm


@item()
def jeans(F, under, color='#34445e', **o):
    gm = Garment(F, 'jeans', under, main=dict(fabric='denim', color=color, color2='#a8743c', wear=0.3), metal=('bronze', '#a8703c'))
    s = F.s; waist = 1.03
    g = trousers(F, waist=waist, length=1.99, ease=0.008, leg_ease=0.010, fit=0.45, taper=0.80, under=under)
    drape_legs(F, gm, g, 'medium', 1.1, 5, stack=1.2)
    Mf, Mb = front(g), front(g, back=True)
    wy = float(F.y(waist)); cy = F.L['crotch'][1]

    def paint(t):
        fr = t.z > F.zc
        # front pocket openings and coin pocket
        for sg in (1, -1):
            cx, cyy = sg * 0.175 * s, wy - 0.01
            d = np.hypot((t.x - cx) * 1.0, (t.y - cyy) * 0.9) - 0.105 * s
            w = fr & (t.x * sg > 0.03) & (t.y > wy - 0.16)
            a = np.arctan2(t.y - cyy, t.x - cx) * 0.1
            t.groove(d, 0.0018, 0.002, 0.5, w); t.stitch(d, a, 0.006, where=w * (d > 0), thread=1); t.stitch(d, a, 0.012, where=w * (d > 0), thread=1)
            t.shade = t.shade * (1 - 0.12 * w * (d < 0))
        # fly J
        fx = t.x - 0.035 * s; fy = t.y - (cy + 0.07 * s)
        d = np.where(fy > 0, fx, np.hypot(np.maximum(t.x, 0) , fy) - 0.035 * s)
        w = fr & (t.x > -0.002) & (t.y < wy - 0.04)
        t.stitch(d, t.y + t.x, 0.0, where=w, thread=1); t.stitch(d + 0.006, t.y + t.x, 0.0, where=w, thread=1)
        t.groove(d - 0.004, 0.002, 0.0008, 0.15, w)
        # back yoke
        d = t.y - (wy - 0.07 * s - 0.03 * s * (1 - np.abs(t.x) / 0.17))
        w = ~fr
        t.seam(d, t.x, 'flat', where=w)
        # whiskers and honeycombs as fading
        C = t.C
        wh = np.sin((C['tl'] * 60 + np.abs(t.x) * 25)) * 0.5 + 0.5
        zone = np.exp(-((C['tl'] - 0.42) / 0.08) ** 2) * ss(1.6, 0.3, np.abs(C['al'] + 0.5))
        t.wear = np.maximum(t.wear, zone * wh * 0.9)
        t.wear = np.clip(t.wear * 0.8 + 0.15 * ss(0.3, 0.6, C['tl']) * ss(1.9, 1.5, C['tl']) * ss(1.5, 0.2, np.abs(C['al'])), 0, 1)
    gm.add(g, thick=0.004, collide=True, paint=paint, stitch=dict(kind='flat', hem=0.016, rows=1, thread=1.0))
    wb = belt(g, F, (wy - 0.022,), 0.04, 0.003, tilt=0.008, stiff=False)
    gm.add(wb, 'main', thick=0.004, follow=g, paint=lambda t: [t.stitch(np.minimum(t.attr('pv'), 0.04 - t.attr('pv')), t.attr('pu'), 0.005, thread=1)], stitch=False)
    for sg in (1, -1):
        pk = patch(Mb, sg * 0.085 * s, wy - 0.105 * s, 0.135 * s, 0.12 * s, 0.0025, 0.002, r=0.002, rb=0.01, taper=0.15, point=0.03, rot=sg * 0.08)
        gm.add(pk, 'main', walls=0.004, follow=g, stitch=False, paint=chain(stitches(2, 0.004, 1.0), lambda t: t.stitch(t.attr('pv') - 0.05 - 0.02 * np.cos(t.attr('pu') * 40), t.attr('pu'), 0.0, thread=1)))
    for a in (0.45, 1.5, 2.6, -0.45, -1.5, -2.6):   # belt loops
        p, n = wb.at(a, 0.004)
        lp = ribbon(np.array([p + [0, -0.028, 0], p + n * 0.004 + [0, -0.015, 0], p + n * 0.004 + [0, 0.015, 0], p + [0, 0.026, 0]]), np.tile(n, (4, 1)), 0.012, 0.0)
        gm.add(lp, 'main', thick=0.002, lip=0.004, follow=g, stitch=False)
    gm.add(buttons(Mf, [(0.0, wy - 0.03)], 0.009, 'snap', 0.006), 'metal', follow=g, rigid=True)
    return gm


@item()
def belt_leather(F, under, color='#3e2a1e', y=1.005, width=0.036, **o):
    gm = Garment(F, 'belt_leather', under, main=('leather', color, '#8a7050'), metal=('brass', '#b09a70'))
    S = Surf(*under.shells) if under else Surf(G(F.V, F.T, W=F.W))
    b = belt(S, F, y, width, 0.006, tilt=0.008)
    gm.add(b, 'main', thick=0.004, solid=True, follow=S, stitch=False, paint=lambda t: (t.stitch(np.minimum(t.attr('pv'), width - t.attr('pv')), t.attr('pu'), 0.004, thread=0.7)))
    p, n = b.at(0.0, 0.0)
    gm.add(place(buckle(0.05, width + 0.012), p, n), 'metal', follow=S, rigid=True)
    return gm


@item()
def jacket_field(F, under, color='#5c5a40', open=True, **o):
    """M-65 style field jacket."""
    s = F.s
    gm = Garment(F, 'jacket_field', under, main=dict(fabric='canvas', color=color, color2='#6e6a4c', wear=0.3), lining=('cotton', '#3a3a2c'), metal=('iron', '#4a4640'),
                 trim=dict(fabric='nylon', color='#2c2c28', color2='#8a8478'))
    hem_y = 0.80
    of = [(0.8, 0.06), (1.1, 0.045), (1.3, 0.04), (1.45, 0.04)] if open else None
    g = top(F, hem=hem_y, sleeve=1.97, ease=[(0.8, 0.03), (1.1, 0.03), (1.3, 0.022), (1.45, 0.014)], body_ease=0.012, fit=0.15, fall=0.2, square=0.3,
            sleeve_fit=0.45, sleeve_ease=0.012, neck=dict(width=0.02, front=0.02), open_front=of, under=under, pad=0.004, panels='jacket', yoke=1.37)
    drape_top(F, gm, g, 'heavy', 1.0, 7, hang=1.2)
    T_ = torso_only(F, g); Mf = front(T_); Mw = around(T_, F)

    def paint(t):
        # waist drawcord channel
        y = F.y(1.07); w = (t.C['arm'] < 0.3) * 1.0
        for dy in (-0.014, 0.014): t.stitch(t.y - y - dy, t.C['th'] * 0.16, 0.0, where=w, thread=0.6)
        t.h = t.h + w * np.exp(-((t.y - y) / 0.012) ** 2) * (0.0015 + 0.001 * np.sin(t.C['th'] * 90))
        t.groove(np.abs(t.y - y) - 0.016, 0.0015, 0.001, 0.25, w)
    gm.add(g, thick=0.006, lip=0.03, collide=True, paint=paint, lining='lining', stitch=dict(kind='top', hem=0.03, rows=2, thread=0.6, centre=None if open else 'top'))
    trim_hidden(gm, g, 0.05)
    # storm flaps along the opening, with the zip beneath
    if open:
        for sg in (1, -1):
            sel = lambda P, sg=sg: (P[:, 0] * sg > 0.01) & (P[:, 2] > F.zc) & (np.abs(P[:, 0]) < 0.12 * s) & (P[:, 1] > F.y(hem_y) + 0.005) & (P[:, 1] < F.nk['c'][1] - 0.035)
            fl = edge_strip(g, sel, 0.04, 0.004)
            gm.add(fl, 'main', thick=0.004, follow=g, paint=stitches(1, 0.006), stitch=False)
            l = max(loops(g.T), key=lambda l: sel(g.V[l]).sum()); k = sel(g.V[l]); st = np.argmin(k); idx = np.roll(l, -st)[np.roll(k, -st)]
            P = ndimage.gaussian_filter1d(resample(g.V[idx], 50, False), 2, axis=0, mode='nearest'); N = norm(ndimage.gaussian_filter1d(g.N[idx][cKDTree(g.V[idx]).query(P)[1]], 3, axis=0))
            gm.add(zipper(P - [sg * 0.004, 0, 0.002], N, 0.010, 0.0), 'trim', follow=g, paint=paint_zip, stitch=False)
            if sg > 0:
                ii = np.linspace(5, 44, 5).astype(int)
                gm.add(studs(P[ii] + [0.022, 0, 0.006], N[ii], 0.007, 'snap', 10), 'metal', follow=g)
    c = collar(F, g, stand=0.045, fall=0.0, gap=0.55 if open else 0.05, lean=-0.1, off=0.012, tip=0.3)
    gm.add(c, 'main', thick=0.006, solid=True, lining='lining', paint=stitches(1, 0.006), stitch=False)
    cy = F.y_chest
    for sg in (1, -1):
        pocket(gm, Mf, g, sg * 0.112 * s, cy + 0.05 * s, 0.10 * s, 0.13 * s, flap=0.045, puff=0.006, pleat=True)
        pocket(gm, Mw, g, sg * 0.135 * s, float(F.y(1.02)), 0.14 * s, 0.17 * s, flap=0.055, puff=0.012, bellows=0.012)
    for sd, sg in (('L', 1), ('R', -1)):
        cf = limb_ring(g, F, 'arm' + sd, 1.80, 1.985, 0.004, 28, 4)
        gm.add(cf, 'main', thick=0.004, follow=g, paint=stitches(1, 0.006), stitch=False)
        tab = limb_ring(g, F, 'arm' + sd, 1.84, 1.94, 0.009, 10, 3, arc=(0.6, 2.2))
        gm.add(tab, 'main', thick=0.003, solid=True, follow=g, paint=stitches(1, 0.004), stitch=False)
        # epaulette
        a, b = F.nk['c'] + [sg * 0.085 * s, -0.01, -0.005], F.J['ua' + sd] + [sg * 0.01, 0.06 * s, 0]
        ep = strap(g, [a + [0, 0.03, 0], (a + b) / 2 + [0, 0.05, 0], b], 0.042, 0.005, 16)
        gm.add(ep, 'main', thick=0.004, solid=True, follow=g, paint=stitches(1, 0.005), stitch=False)
    return gm


outfit('casual_jacket', ['boots_work', 'jeans', 'belt_leather', 'tshirt', 'jacket_field'])
