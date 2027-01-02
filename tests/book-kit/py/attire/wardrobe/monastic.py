"""Robes, hoods, cloaks and cords."""
from .common import *
from ..drapery import *
from .modern import footwear

ST = dict(kind='plain', hem=0.025, rows=1, thread=0.25)


def robe(F, under, id, fabric='heavywool', color='#5a4636', bottom=0.09, flare=0.2, sleeve=1.9, bell=0.07, belt_y=1.08, seed=3, lining=None, ease=0.02, folds=11, **o):
    s = F.s
    gm = Garment(F, id, under, main=dict(fabric=fabric, color=color, wear=o.get('wear', 0.25), dirt=o.get('dirt', 0.1)), lining=(fabric, lining or color))
    g = top(F, hem=belt_y - 0.01, sleeve=sleeve, ease=[(1.0, ease * 0.6), (1.15, ease * 1.4), (1.3, ease), (1.45, ease * 0.7)], body_ease=ease * 0.6, fit=0.3, fall=0.3,
            sleeve_r=[(0.2, 0.068), (0.9, 0.062), (sleeve, bell)], sleeve_drop=0.7, neck=dict(width=0.014, front=0.015, ring=True), under=under, panels='coat', blend=0.04)
    drape_top(F, gm, g, 'heavy', 0.8, seed, belt=belt_y, hang=0.6, stack=0.7, relief=0.8)
    gm.add(g, thick=0.005, lip=0.04, collide=True, lining='lining', stitch=ST, hem_sel=lambda q: q.V[:, 1] > F.y(belt_y) + 0.05)
    wave = lambda A, V: fold_wave(A + 0.05 * np.sin(V * 2.5 + A * 2), folds, seed, 0.4)
    sk = hang(F, gm, g, bottom=bottom, ease=0.012, flare=flare, gather=0.015, folds=folds, famp=0.024, seed=seed, edge=0.016, bend=0.35, stiff=0.1, wave=wave, steps=80)
    add_hang(gm, sk, thick=0.005, lining='lining', stitch=ST, seed=seed, crumple=0.7,
             paint=lambda t: [t.seam(wrap(t.attr('ang') - a) * 0.25, t.y, 'plain') for a in (np.pi / 2, -np.pi / 2)])
    gm.hide.append(lambda P: (P[:, 1] < F.y(belt_y)) & (P[:, 1] > F.y(max(bottom + 0.45, 0.6))) & (np.abs(P[:, 0]) < 0.3 * s))
    gm.meta['_waist'] = belt_y; gm.meta['_skirt'] = sk
    return gm


@item(solo=True)
def robe_monk(F, under, color='#5a4636', **o): return robe(F, under, 'robe_monk', 'heavywool', color, **o)


def _under_cloth(under):
    base = dict(fabric='heavywool', color='#5a4636')
    for it in (under.items if under else []):
        if it.slots and it.slots[0]['name'] == 'main' and (it.slots[0]['fabric'] not in ('leather', 'leather_worn')): base = it.slots[0]
    return base


@item(solo=True, layer=8)
def hood_up(F, under, color=None, fabric=None, **o):
    base = _under_cloth(under); fabric, color = fabric or base['fabric'], color or base['color']
    gm = Garment(F, 'hood_up', under, main=dict(fabric=fabric, color=color, wear=0.2), lining=(fabric, color))
    m = capelet(F, gm, 0.27, 0.014, seed=4)
    gm.add(m, thick=0.005, lip=0.03, lining='lining', stitch=ST, nohide=True, crumple=0.6)
    trim_hidden(gm, m, 0.04)
    h = hood(F, gm, over=m, **o)
    gm.add(h, thick=0.006, lip=0.05, lining='lining', stitch=ST, nohide=True, crumple=0.6, hem_sel=lambda q: q.va['open'] > 0.05,
           paint=lambda t: t.seam(t.x, t.y + t.z, 'plain', where=t.z < F.L['headCenter'][2] + 0.05))
    gm.meta['hidesHair'] = True
    return gm


@item(solo=True, layer=8)
def hood_down(F, under, color=None, fabric=None, **o):
    base = _under_cloth(under); fabric, color = fabric or base['fabric'], color or base['color']
    gm = Garment(F, 'hood_down', under, main=dict(fabric=fabric, color=color, wear=0.2), lining=(fabric, color))
    m = capelet(F, gm, 0.27, 0.014, seed=4)
    gm.add(m, thick=0.005, lip=0.03, lining='lining', stitch=ST, nohide=True, crumple=0.6)
    trim_hidden(gm, m, 0.04)
    gm.add(cowl(F, gm, over=m, **o), stitch=False, nohide=True, crumple=0.8, seed=9)
    return gm


@item(layer=7)
def cord_belt(F, under, color='#a89878', y=None, **o):
    s = F.s; gm = Garment(F, 'cord_belt', under, trim=('burlap', color))
    src = next((it for it in reversed(under.items) if '_skirt' in it.meta), None)
    y = y or (src.meta['_waist'] if src else 1.06)
    S = worn(F, under, [src.meta['_skirt']] if src else [])
    b = belt(S, F, y, 0.02, 0.006, n=64, rows=3, tilt=0.012)
    A = np.linspace(0, TAU, 64, endpoint=False)
    P = np.array([b.at(a, 0.0, 0.0)[0] for a in A])
    gm.add(rope(P, 0.008 * s, True, 8), 'trim', follow=S, paint=paint_rope, stitch=False)
    p, n = b.at(0.3, 0.008)
    gm.add(ellipsoid(p, np.array([0.016, 0.015, 0.013]) * s, 10, 6), 'trim', bone='hips', paint=paint_rope, stitch=False)
    for dx, L in ((-0.012, 0.55), (0.014, 0.45)):
        t = np.linspace(0, 1, 60)
        Q = p + np.stack([dx * s * (1 + t * 1.5), -t * L * s, 0.0 * t], 1)
        # follow the fall of the skirt
        a = F.theta(Q); r = np.hypot(Q[:, 0], Q[:, 2] - F.zc)
        D = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); C = np.stack([0 * a, Q[:, 1], 0 * a + F.zc], 1)
        rr = np.max([ring_pts(S, C, norm(D + np.stack([np.cos(a), 0 * a, -np.sin(a)], 1) * k), 0.6) for k in (-0.12, 0, 0.12)], 0)
        rr = np.where(np.isfinite(rr), rr, r)
        rr = np.maximum.accumulate(rr + 0.012); rr = ndimage.gaussian_filter1d(rr, 2, mode='nearest')
        rr = lerp(r, rr, ss(0, 0.15, t))
        Q = C + D * rr[:, None]
        knots = sum(np.exp(-((t - k) / 0.025) ** 2) for k in (0.45, 0.7, 0.97))
        hanging_cord(F, gm, Q, 0.0065 * s * (1 + 0.9 * knots))
    return gm


@item()
def cloak(F, under, color='#4a3a30', fabric='heavywool', **o):
    gm = Garment(F, 'cloak', under, main=dict(fabric=fabric, color=color, wear=0.3), lining=(fabric, color), metal=('bronze', '#a88050'))
    c = cape(F, gm, **o)
    add_hang(gm, c, thick=0.006, lining='lining', stitch=dict(kind='plain', hem=0.025, rows=1, thread=0.3))
    R, C, _ = c.meta['grid']; X = c.V.reshape(R, C, 3)
    a, b = X[1, 0], X[1, -1]
    for q in (a, b): gm.add(place(button(0.016, 'dome'), q, norm([q[0], 0.3, 0.1])), 'metal', follow=c, rigid=True)
    mid = (a + b) / 2 + [0, -0.03, 0.03]
    gm.add(rope(spline([a, mid, b], 12), 0.003, n=6), 'metal', follow=c, nopaint=True)
    return gm


@item()
def sandals(F, under, **o):
    gm = Garment(F, 'sandals', under, main=('leather', '#4a3022'), sole=('leather_worn', '#3a2a20'))
    from ..feet import Last, _sole
    for s in 'LR':
        L = Last(F, s, ease=0.004, toe=0.008)
        so = _sole(L, -0.012, 0.014, 0.004, 0.0); so.W = F.weights(so.V, ['foot' + s]); gm.add(so, 'sole', hard=True)
        body = Surf(G(F.V, F.tris((F.part['foot' + s] + F.part['leg' + s]) > 0.5), W=F.W))
        for q, tilt in ((0.72, 0.0), (0.55, 0.03)):
            a = np.linspace(-1.5, 1.5, 16); w = L.halfwidth(q)
            C = np.tile([L.cx(q), 0.0, L.z(q)], (16, 1)); C[:, 2] += tilt * np.sin(a)
            D = np.stack([np.sin(a), np.cos(a), 0 * a], 1)
            P, N, ok = body.cast(C, D, True, 0.2)
            P = ndimage.gaussian_filter1d(P, 1, axis=0, mode='nearest'); N = norm(D)
            gm.add(ribbon(P, N, 0.022, 0.004), 'main', thick=0.004, follow=body, paint=stitches(1, 0.004), stitch=False)
        gm.add(limb_ring(body, F, 'leg' + s, 1.93, 1.99, 0.004, 24, 3), 'main', thick=0.004, follow=body, stitch=False)
    return gm


outfit('monk', ['sandals', 'robe_monk', 'cord_belt', 'hood_up'])
