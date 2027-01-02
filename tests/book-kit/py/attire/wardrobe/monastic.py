"""Robes, hoods, cloaks and cords."""
from .common import *
from ..drapery import *
from .modern import footwear


def robe(F, under, id, fabric='heavywool', color='#5a4636', bottom=0.10, flare=0.24, sleeve=1.92, bell=0.085, belt_y=1.08, seed=3, lining=None, ease=0.02, **o):
    s = F.s
    gm = Garment(F, id, under, main=dict(fabric=fabric, color=color, wear=o.get('wear', 0.3), dirt=o.get('dirt', 0.15)), lining=(fabric, lining or color))
    g = top(F, hem=belt_y - 0.01, sleeve=sleeve, ease=[(1.0, ease * 0.6), (1.15, ease * 1.3), (1.3, ease), (1.45, ease * 0.7)], body_ease=ease * 0.6, fit=0.3, fall=0.3,
            sleeve_r=[(0.2, 0.07), (0.9, 0.068), (sleeve, bell)], neck=dict(width=0.016, front=0.02), under=under, panels='coat', blend=0.04)
    drape_top(F, gm, g, 'heavy', 0.9, seed, belt=belt_y, hang=0.5)
    gm.add(g, thick=0.006, lip=0.03, collide=True, lining='lining', stitch=dict(kind='plain', hem=0.025, rows=1, thread=0.3), hem_sel=lambda q: q.V[:, 1] > F.y(belt_y) + 0.05)
    sk = hang(F, gm, g, bottom=bottom, ease=0.012, flare=flare, gather=0.02, folds=12, famp=0.03, seed=seed, edge=0.016, bend=0.35, stiff=0.1)
    add_hang(gm, sk, thick=0.006, lining='lining', stitch=dict(kind='plain', hem=0.03, rows=1, thread=0.3), seed=seed,
             paint=lambda t: t.seam(wrap(t.attr('ang')) * 0.25, t.y, 'plain'))
    gm.hide.append(lambda P: (P[:, 1] < F.y(belt_y)) & (P[:, 1] > F.y(max(bottom + 0.45, 0.6))) & (np.abs(P[:, 0]) < 0.3 * s))
    gm.meta['_waist'] = belt_y; gm.meta['_skirt'] = sk
    return gm


@item()
def robe_monk(F, under, color='#5a4636', **o): return robe(F, under, 'robe_monk', 'heavywool', color, **o)


@item()
def hood_up(F, under, color=None, fabric=None, **o):
    base = under.items[-1].slots[0] if under and under.items else dict(fabric='heavywool', color='#5a4636')
    for it in under.items:
        if it.id.startswith('robe'): base = it.slots[0]
    fabric, color = fabric or base['fabric'], color or base['color']
    gm = Garment(F, 'hood_up', under, main=dict(fabric=fabric, color=color, wear=0.25), lining=(fabric, color))
    h = hood(F, gm, **o)
    gm.add(h, thick=0.007, lip=0.05, lining='lining', stitch=dict(kind='plain', hem=0.03, rows=1, thread=0.3), nohide=True, crumple=0.7,
           paint=lambda t: t.seam(t.x, t.y + t.z, 'plain', where=t.z < F.L['headCenter'][2] + 0.05))
    m = mantle(F, gm, 1.33, 0.018, seed=4)
    gm.add(m, thick=0.006, lip=0.03, lining='lining', stitch=dict(kind='plain', hem=0.025, rows=1, thread=0.3), nohide=True)
    trim_hidden(gm, m, 0.04)
    gm.meta['hidesHair'] = True
    return gm


@item()
def hood_down(F, under, color=None, fabric=None, **o):
    base = under.items[-1].slots[0] if under and under.items else dict(fabric='heavywool', color='#5a4636')
    gm = Garment(F, 'hood_down', under, main=dict(fabric=fabric or base['fabric'], color=color or base['color'], wear=0.25))
    m = mantle(F, gm, 1.33, 0.018, seed=4)
    gm.add(m, thick=0.006, lip=0.03, stitch=dict(kind='plain', hem=0.025, rows=1, thread=0.3), nohide=True)
    trim_hidden(gm, m, 0.04)
    gm.add(cowl(F, gm, **o), stitch=False, nohide=True, collide=False)
    return gm


@item()
def cord_belt(F, under, color='#8c7c60', y=None, **o):
    s = F.s; gm = Garment(F, 'cord_belt', under, trim=('burlap', color))
    src = next((it for it in reversed(under.items) if '_skirt' in it.meta), None)
    y = y or (src.meta['_waist'] if src else 1.06)
    S = worn(F, under, [src.meta['_skirt']] if src else [])
    b = belt(S, F, y, 0.02, 0.008, n=64, rows=3, tilt=0.012)
    A = np.linspace(0, TAU, 64, endpoint=False)
    for dy in (-0.006, 0.006):
        P = np.array([b.at(a, 0.0, dy)[0] for a in A])
        gm.add(rope(P, 0.0065 * s, True, 6), 'trim', follow=S, paint=paint_rope, stitch=False)
    p, n = b.at(0.35, 0.012)
    gm.add(ellipsoid(p, np.array([0.018, 0.016, 0.014]) * s, 10, 6), 'trim', bone='hips', paint=paint_rope, stitch=False)
    for dx, L in ((-0.015, 0.55), (0.02, 0.42)):
        t = np.linspace(0, 1, 24)
        Q = p + np.stack([dx * s * (1 + t * 2), -t * L * s, 0.01 + 0.0 * t], 1)
        # follow the fall of the skirt
        a = F.theta(Q); r = np.hypot(Q[:, 0], Q[:, 2] - F.zc)
        D = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); C = np.stack([0 * a, Q[:, 1], 0 * a + F.zc], 1)
        rr = ring_pts(S, C, D, 0.6); rr = np.where(np.isfinite(rr), rr, r)
        rr = np.maximum.accumulate(np.maximum(rr + 0.015, r)); rr = ndimage.gaussian_filter1d(rr, 2, mode='nearest')
        Q = C + D * rr[:, None]; Q[0] = p
        hanging_cord(F, gm, Q, 0.006 * s)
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
