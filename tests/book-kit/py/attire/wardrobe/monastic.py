"""Robes, hoods, cloaks and cords."""
from .common import *
from ..drapery import *

ST = dict(kind='plain', hem=0.02, rows=1, thread=0.12)


def robe(F, under, id, fabric='heavywool', color='#54433a', bottom=0.08, flare=0.08, sleeve=1.92, bell=0.068, belt_y=1.08, seed=3, lining=None, ease=0.016, folds=9, **o):
    s = F.s
    gm = Garment(F, id, under, main=dict(fabric=fabric, color=color, wear=o.get('wear', 0.2), dirt=o.get('dirt', 0.12)),
                 lining=dict(fabric=fabric, color=lining or color, **({} if lining else dict(like='main'))))
    # a habit is cut straight; on a curved figure it spans the waist and runs clear over the hips
    fem = F.sex < 0.5
    g = top(F, hem=belt_y - 0.01, sleeve=sleeve, ease=[(1.0, ease * (1.0 if fem else 0.5)), (1.16, ease * 1.2), (1.3, ease * (0.5 if fem else 0.9)), (1.45, ease * 0.5)], body_ease=ease * 0.4,
            fit=0.15 if fem else 0.35, fall=0.3 if fem else 0.4, span=0.7 if fem else 0.0,
            sleeve_r=[(0.1, 0.045), (0.5, 0.053), (1.0, 0.058), (sleeve, bell)] if fem else [(0.1, 0.05), (0.5, 0.06), (1.0, 0.062), (sleeve, bell)], sleeve_drop=0.8, neck=dict(width=0.012, front=0.015, ring=True), under=under, panels='coat', blend=0.03)
    drape_top(F, gm, g, 'heavy', 0.8, seed, belt=belt_y, hang=0.8, stack=0.6, relief=0.6)
    gm.add(g, thick=0.005, lip=0.05, collide=True, lining='lining', stitch=dict(ST, centre=None), hem_sel=lambda q: q.V[:, 1] > F.y(belt_y) + 0.05, crumple=0.6)
    gm.add(binding(g, F.nk['c'], 0.018, 0.002), 'main', thick=0.003, follow=g, kind='band', stitch=False, crumple=0.3, paint=stitches(1, 0.014, 0.12))
    rng = np.random.default_rng(seed); ph = rng.uniform(0, TAU, 4)
    def wave(A, V):
        # long pipe folds that wander a little and deepen toward the hem, with smaller ones between them
        a = A + 0.06 * np.sin(V * 2.2 + A * 2 + ph[0]) * V
        w = fold_wave(a, folds, seed, 0.8)
        w2 = fold_wave(a + 0.3, folds * 2, seed + 1, 0.4) * ss(0.4, 1.0, V) * 0.3
        return (w + w2) * (0.85 + 0.3 * np.sin(A * 2 + ph[1]))
    sk = hang(F, gm, g, bottom=bottom, ease=0.014, flare=flare * (0.7 if fem else 1), gather=0.012, folds=folds, famp=0.04, seed=seed, edge=0.014, bend=0.35, stiff=0.1, wave=wave, steps=80,
              cols=None, rows=None, power=1.0, hem_curve=lambda a: 0.008 * np.sin(a * 3 + ph[2]), **(dict(taut=0.15) if fem else {}))
    sk.meta['simargs'].update(rows=8, cols=16)
    def paint(t):
        a = t.attr('ang'); v = t.attr('gv'); fd = t.attr('fold') / (0.04 * s)
        t.shade = t.shade * np.clip(0.92 + 0.12 * fd, 0.82, 1.05); t.wear = np.maximum(t.wear, 0.3 * ss(0.6, 1.4, fd) * v)
        for q in (np.pi / 2, -np.pi / 2, np.pi): t.seam(wrap(a - q) * 0.25, t.y, 'plain', k=0.7)
        # knees rub the cloth pale
        t.wear = np.maximum(t.wear, 0.5 * np.exp(-((t.y - F.J['shL'][1]) / 0.12) ** 2) * ss(0.5, 0.9, np.cos(a)) * ss(0.03, 0.1, np.abs(t.x)))
    sim = add_hang(gm, sk, thick=0.005, lining='lining', stitch=ST, seed=seed, crumple=0.6, paint=paint)
    gm.hide.append(lambda P: (P[:, 1] < F.y(belt_y)) & (P[:, 1] > F.y(min(max(bottom + 0.28, 0.3), 0.8))) & (np.abs(P[:, 0]) < 0.3 * s))
    gm.meta['_waist'] = belt_y; gm.meta['_skirt'] = sk; gm.meta['_sim'] = sim
    return gm


@item(solo=True, q=dict(res=1024, budget=0.4))
def robe_monk(F, under, color='#54433a', **o): return robe(F, under, 'robe_monk', 'heavywool', color, **o)


def _under_cloth(under):
    base = dict(fabric='heavywool', color='#54433a')
    from ..recipe import covers
    for it in (under.items if under else []):
        if it.slots and it.slots[0]['name'] == 'main' and covers(it.id): base = it.slots[0]
    return base


def _capelet(F, gm, length, seed=4):
    if not length: return None
    m = capelet(F, gm, length, 0.010, seed=seed) if F.sex >= 0.5 else capelet(F, gm, length, 0.006, seed=seed, famp=0.010, side=0.04)
    return gm.add(m, thick=0.005, lip=0.03, lining='lining', stitch=dict(ST, hem_where=lambda t: t.attr('gv') > 0.5), nohide=True, crumple=0.8, hem_sel=lambda q: q.va['gv'] > 0.5)


@item(solo=True, layer=8, over=['robe_monk'])
def hood_up(F, under, color=None, fabric=None, cape=0.32, **o):
    base = _under_cloth(under); fabric, color = fabric or base['fabric'], color or base['color']
    gm = Garment(F, 'hood_up', under, main=dict(fabric=fabric, color=color, wear=0.2), lining=dict(fabric=fabric, color=color, like='main'))
    m = _capelet(F, gm, cape)
    h = hood(F, gm, over=m, **o)
    def paint(t):
        t.seam(t.attr('mid'), t.attr('gv') * 0.5, 'plain', k=0.7, where=np.cos(t.attr('ang')) < 0.5)
        t.hemline(0.03, 1, 0.2, where=(t.attr('gv') > 0.08) & (t.attr('gv') < 0.85))
    gm.add(h, thick=0.008, lip=0.06, lining='lining', stitch=False, nohide=True, crumple=0.6, hem_sel=lambda q: (q.va['gv'] > 0.08) & (q.va['gv'] < 0.95), paint=paint)
    gm.meta['hidesHair'] = True
    return gm


@item(solo=True, layer=8, over=['robe_monk'])
def hood_down(F, under, color=None, fabric=None, cape=0.32, **o):
    base = _under_cloth(under); fabric, color = fabric or base['fabric'], color or base['color']
    gm = Garment(F, 'hood_down', under, main=dict(fabric=fabric, color=color, wear=0.2), lining=dict(fabric=fabric, color=color, like='main'))
    m = _capelet(F, gm, cape)
    gm.add(cowl(F, gm, over=m, **o), stitch=False, nohide=True, crumple=0.6, seed=9)
    return gm


@item(solo=True, layer=7, over=['robe_monk'], q=dict(res=256, budget=0.5))
def cord_belt(F, under, color='#9c8f76', y=None, **o):
    s = F.s; gm = Garment(F, 'cord_belt', under, main=('linen', color))
    src = next((it for it in reversed(under.items) if '_skirt' in it.meta), None)
    y = y or (src.meta['_waist'] if src else 1.06)
    S = worn(F, under, [src.meta['_skirt']] if src else [])
    b = belt(S, F, y, 0.02, 0.005, n=72, rows=3, tilt=0.018)
    A = np.linspace(0, TAU, 72, endpoint=False)
    P = np.array([b.at(a, 0.0, 0.0)[0] for a in A])
    gm.add(rope(P, 0.0075 * s, True, 8), 'main', follow=S, paint=paint_rope, stitch=False)
    p, n = b.at(0.28, 0.008)
    side = np.array([n[2], 0, -n[0]]); up = np.array([0, 1.0, 0])
    # an overhand knot: two turns crossing
    for k, (ax, tilt) in enumerate(((side, 0.5), (up, -0.4))):
        t = np.linspace(0, TAU, 14, endpoint=False); o2 = norm(np.cross(ax, n) + ax * tilt)
        Q = p + (np.cos(t)[:, None] * o2 * 0.012 + np.sin(t)[:, None] * n * 0.009 + (k - 0.5) * side * 0.008) * s
        gm.add(rope(Q, 0.0065 * s, True, 6), 'main', follow=S, rigid=True, paint=paint_rope, stitch=False)
    for dx, L in ((-0.010, 0.58), (0.012, 0.47)):
        t = np.linspace(0, 1, 64)
        Q = p + side * (dx * s * (1 + t * 2.0))[:, None] - up * (t * L * s)[:, None]
        # follow the fall of the skirt
        a = F.theta(Q); r = np.hypot(Q[:, 0], Q[:, 2] - F.zc)
        D = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); C = np.stack([0 * a, Q[:, 1], 0 * a + F.zc], 1)
        rr = np.max([ring_pts(S, C, norm(D + np.stack([np.cos(a), 0 * a, -np.sin(a)], 1) * k), 0.6) for k in (-0.15, -0.07, 0, 0.07, 0.15)], 0)
        rr = np.where(np.isfinite(rr), rr, r)
        rr = np.maximum.accumulate(rr + 0.012); rr = ndimage.gaussian_filter1d(rr, 3, mode='nearest')
        rr = lerp(r, np.maximum(rr, r), ss(0, 0.12, t))
        Q = C + D * rr[:, None]
        knots = sum(np.exp(-((t - k) / 0.022) ** 2) for k in (0.5, 0.72, 0.96))
        hanging_cord(F, gm, Q, 0.0062 * s * (1 + 0.8 * knots) * (1 - 0.5 * ss(0.985, 1.0, t)), 'main', ride=src.meta['_sim'] if src else None)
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


@item(solo=True, q=dict(res=512, budget=0.5))
def sandals(F, under, color='#4a3022', **o):
    from ..feet import sandal
    gm = Garment(F, 'sandals', under, main=dict(fabric='leather', color=color, wear=0.4), sole=('leather_worn', '#3a2a20'))
    for s in 'LR':
        so, straps, L = sandal(F, s)
        gm.add(so, 'sole', hard=True, density=0.7)
        for g in straps: gm.add(g, 'main', thick=0.003, solid=True, paint=stitches(1, 0.004, 0.4), stitch=False, nohide=True)
    return gm


outfit('monk', ['sandals', 'robe_monk', 'cord_belt', 'hood_up'])
