"""The rest of the traffic, each from a short description. `lite` builds the cheap version for background traffic."""
import math, random
import numpy as np
from carbody import *

DARKGLASS = M['glass'](g='glass_dark')
TRIM = M['plastic']('#1a1a1c', r=.6)


def lampbox(c, view, a0, a1, b0, b1, ch, col, r=.03, off=.006, part=None, both=True, thick=.02, mat=None, metal=.3, wrap=.32):
    """A lens cut from the body surface itself, so that it wraps round corners."""
    P = {'front': lambda k: (k.x, k.y, c.H.L - wrap - k.z), 'back': lambda k: (k.x, k.y, k.z - (-c.H.L + wrap)), 'side': lambda k: (k.z, k.y, .4 - k.x)}[view]
    f = lambda k: (lambda a, b, g: I(box2(a, b, a0, a1, b0, b1, r), g))(*P(k))
    S = c.full.keep(f)
    if not len(S.t): return S
    S = S.moved(off); S = S.both() if both else S
    m = mat or Mat(col, .1, metal, 'none', 0, 'kit', ch); part = part or c.b
    S.put(part, m)
    if thick: S.rim(part, thick, m)
    return S


def panel(c, view, a0, a1, b0, b1, key, off=.004, rough=.5, metal=.3, part=None, col='#ffffff'):
    """A textured panel (grille) following the body across the centreline."""
    n = 8 if c.hero else 4; sg = 1 if view == 'front' else -1
    A_, B_ = np.meshgrid(np.linspace(a0, a1, n + 1), np.linspace(b0, b1, 4))
    G = np.array([[[a, b, c.P.z(max(abs(a), .002), b, sg) + sg * off] for a, b in zip(ra, rb)] for ra, rb in zip(A_, B_)])
    r = rect(key); uv = np.stack([lerp(r[0], r[2], (A_ - a0) / (a1 - a0)), lerp(r[3], r[1], (B_ - b0) / (b1 - b0))], -1)
    (part or c.b).grid(G, out=(0, 0, sg), uv=uv, mat=Mat(col, rough, metal, g='decal'))
    return G


def surround(c, G, sg, mat, r=.012):
    e = np.concatenate([G[0, :-1], G[:-1, -1], G[-1, :0:-1], G[:0:-1, 0], G[:1, 0]])
    c.b.tube(e, r, 5, closed=True, mat=mat)


def band(c, y0, y1, zlim, sg, mat, off=.012, xlim=0):
    """A strip of the body surface pushed outward: bumper mouldings, cladding."""
    S = c.full.keep(lambda k: I(y0 - k.y, k.y - y1, (zlim - k.z * sg), xlim - k.x))
    S = S.moved(off).both(); S.put(c.b, mat); S.rim(c.b, off + .01, mat); return S


def generic(name, D, lite=False):
    hero = not lite
    mid_ = D.get('q', .85) < .8
    q = .5 if lite else (.65 if mid_ else D.get('q', .85))
    L, W = D['L'] / 2, D['W'] / 2
    belt, clr, nose, tail = D['belt'], D.get('clr', .2), D['nose'], D['tail']
    zf, zr = D['axles']; wr, ww = D['wheel']
    cab = D['cab']  # zb, zt, rt, rb, roof
    zb, zt, rt, rb, roof = cab
    beltr = D.get('beltr', belt + .03)
    top = D.get('top') or [(-L, tail), (-L + .25, lerp(tail, beltr, .8)), (min(rb, -L + .9) if rb > -L + .3 else -L + .5, beltr), (zb, belt), (lerp(zb, L, .6), lerp(belt, nose, .55)), (L, nose)]
    top = sorted(dict(top).items())
    hull = dict(L=L, W=W, H=.8, top=top, bot=D.get('bot') or [(-L, clr + .14), (-L + .5, clr + .02), (L - .5, clr), (L, clr + .08)],
                wid=D.get('wid') or [(-L, .94), (-L + .8, 1), (L - .8, 1), (L, .94)],
                prof=D.get('prof') or [(0, .08), (.15, .025), (.45, 0), (.75, .01), (1, .06)], crown=D.get('crown', .04),
                rplan=D.get('rplan', (.4, .35)), rsh=D.get('rsh', .09), rnose=D.get('rnose', .12), rtail=D.get('rtail', .1), rlow=.06,
                lean=D.get('lean', ([(0, -.05), (.4, 0), (1, -.12)], [(0, -.06), (.5, 0), (1, -.06)])), bow=D.get('bow', (.1, .06)), shape=D.get('shape'))
    doors = D.get('doors', [])
    c = Car(name, dict(hull=hull, wheel=(wr, ww), axles=(zf, zr), track=D.get('track', W - ww / 2 - .04), arch=wr + D.get('gap', .06), archk=D.get('archk', 1.),
                       step=(.3 if lite else .13 if mid_ else .09), fine=(.09 if lite else .045 if mid_ else .03), zs=[z for d in doors for z in d[1:3]] + list(D.get('slide', ())), inner=D.get('inner', '#3a3a3c'),
                       lip=hero or 'clad' in D, lipmat=D.get('clad', M['car']), lipr=D.get('lipr', .015)), q, hero)
    m, b, P = c.m, c.b, c.P
    c.D = D
    c.arches(); c.under()
    wb = D.get('wb', P.x(zb - .3, belt - .12) - .07); wt = D.get('wt', wb - D.get('tumble', .16))
    C = Cabin(zb, zt, rt, rb, belt - .01, roof - .04, wb, wt, bow=D.get('wbow', .14), rbow=D.get('rbow', .08), crown=.04, bulge=.015, ybr=beltr - .01, drop=D.get('drop', .015))
    c.C = C
    two = D.get('two')  # material for doors and roof

    seats = D['seats']; sy, sz = seats[0][1], seats[0][2]
    fl = D.get('floor', max(clr + .05, sy - .24))
    X = wb - .06
    z_in0, z_in1 = D.get('inside', (rb + .1, zb + .25))
    if hero:
        c.skin = c.skin.drop(lambda k: I(box2(k.x, k.z, -1, wb - .01, rb + .02, 9, .1), k.z - (zb + C.bow * (1 - np.clip(k.x / wb, 0, 1) ** 2) - .02), c.H.H * .7 - k.b[:, 1]))
        if two: c.doormat = two
        y0d = D.get('doory', clr + .1)
        for dn, d0, d1 in doors:
            c.door(dn, lambda k, d0=d0, d1=d1: I(box2(k.z, k.y, d0, d1, y0d, 3, .06), -(c.arch(k, .05))), (P.x(d1, belt - .3) - .03, belt - .3, d1), depth=.1, angle=1.1)
        lid = D.get('lid')
        if lid:
            kind, lx, lz, ly = lid
            if kind == 'boot':
                f = lambda k: I(box2(k.x, k.z, -1, lx, -9, lz, .08), ly - k.y)
                c.lidp, _ = c.lid('trunk', f, (0, P.y(.002, lz), lz), 1.1)
                bz0, bz1 = -L + .12, lz
            else:
                f = lambda k: I(k.x - lx, ly - k.y, k.z - (-L + .25))
                c.lidp, _ = c.lid('trunk', f, (0, roof - .05, rt), 1.35)
                c.reartarget = c.lidp; bz0, bz1 = -L + .1, z_in0 + .6
            mat = M['carpet']('#2c2c2e'); by = max(fl + .1, ly - .15) if kind == 'boot' else fl + .15
            c.tub(lx, bz0, bz1, by, ly, mat, mat, front=False, back=False)
            b.quad((lx, by, bz1), (-lx, by, bz1), (-lx, beltr - .05, bz1), (lx, beltr - .05, bz1), mat=mat)
            b.quad((-lx, by, bz0), (lx, by, bz0), (lx, ly, bz0), (-lx, ly, bz0), mat=mat)
            c.walls(lx, bz0, bz1, by, min(tail, beltr) - .06, mat)
        if 'hood' not in D.get('skip', ()) and not mid_:
            hx = D.get('hoodx', W - .22); hz = zb + C.bow + .08
            if L - hz > .5: c.groove(lambda k: I(box2(k.x, k.z, -1, hx, hz, L - .1, .1), c.H.H * .8 - k.b[:, 1]))
    else:
        for dn, d0, d1 in doors:
            for z in (d0, d1):
                if abs(z - zr) > wr + .05: c.seam([(z, clr + .12), (z, belt - .06)], n=4, w=.006)
        if two:
            for dn, d0, d1 in doors:
                g, c.skin = c.skin.cut(lambda k, d0=d0, d1=d1: I(box2(k.z, k.y, d0, d1, clr + .1, 3), .4 - k.x)); g.both().put(b, two)
    if 'pre' in D: D['pre'](c)
    c.shell()

    # greenhouse
    dg = {dn: (d0 + .0, d1 + .3 if i == 0 else d1) for i, (dn, d0, d1) in enumerate(doors)} if hero else None
    if dg and doors: last = doors[-1][0]; dg[last] = (max(doors[-1][1], D.get('glassend', -9)), dg[last][1])
    c.rearglass = DARKGLASS if D.get('privacy') else M['glass']
    sgl = {'r': DARKGLASS, 'fixed': DARKGLASS} if D.get('privacy') else {}
    c.cabin(C, bposts=D.get('bposts', [d[1] for d in doors[:-1]] if len(doors) > 1 else [d[1] for d in doors]), cpost=D.get('cpost', .14), apost=D.get('apost', .05),
            roofmat=D.get('roofmat', two or M['car']), postmat=D.get('postmat', two or M['car']), doorglass=dg, lining=D.get('lining', '#8a8780') if hero else None,
            trim=D.get('wtrim'), dlo=D['dlo'](C) if 'dlo' in D else None, sideglass=sgl, bw=D.get('bw', .045), rear=not D.get('norear'), bmat=D.get('bmat'), n=D.get('n'))

    # ---- face and tail
    F = D.get('face', {}); yF = F.get('y', nose - .13)
    if 'facefn' in D: D['facefn'](c)
    else:
        gw, gh = F.get('grille', (.36, .16)); gy = F.get('gy', yF)
        gm = D.get('bright', M['chrome'])
        if gw:
            G = panel(c, 'front', -gw, gw, gy - gh / 2, gy + gh / 2, F.get('gtex', 'slats'))
            if hero: surround(c, G, 1, gm, F.get('gr', .012))
        lw = F.get('lamp', (gw + .06, W + .2, .13)); ly = F.get('ly', yF)
        lampbox(c, 'front', lw[0], lw[1], ly - lw[2] / 2, ly + lw[2] / 2, 0, '#8a8e94', .04, .006, mat=Mat('#5c6066', .12, .9))
        hh = lw[2] * .32; xe = W - .16
        if hero:
            xm = lerp(lw[0], xe, .5)
            for a0, a1 in ((lw[0] + .025, xm - .012), (xm + .012, xe - .02)): lampbox(c, 'front', a0, a1, ly - hh, ly + hh, HEAD, '#b4b6b4', hh * .8, .011, thick=.006, metal=.6)
        else: lampbox(c, 'front', lw[0] + .03, xe, ly - hh, ly + hh, HEAD, '#b4b6b4', .03, .012, thick=0)
        lampbox(c, 'front', xe, W + .3, ly - lw[2] * .4, ly + lw[2] * .4, AMBER, '#b06010', .02, .011, thick=0)
        iy = F.get('iy', clr + .2)
        if F.get('intake', True): panel(c, 'front', -F.get('iw', .45), F.get('iw', .45), iy - .06, iy + .06, 'honey')
    if 'tailfn' in D: D['tailfn'](c)
    else:
        T = D.get('rear', {}); ty = T.get('y', tail - .14); th = T.get('h', .14); tx = T.get('x', W - .42)
        lampbox(c, 'back', tx, W + .3, ty - th / 2, ty + th / 2, TAIL, '#8a0c08', .03, .008)
        lampbox(c, 'back', tx + .04, tx + .16, ty - th * .2, ty + th * .15, REV, '#b8b8b0', .01, .014, thick=0)
    pk = D.get('plate', 'plate1')
    py = D.get('platey', (clr + .22, tail - .3))
    if py[0]: plate(b, pk, (0, py[0], P.z(.002, py[0]) + .015))
    tgt = c.lidp if hero and D.get('lid') and py[1] > D['lid'][3] + .05 else b
    if py[1]: plate(tgt, pk, (0, py[1], P.z(.002, py[1], -1) - .015), (0, 0, -1))
    if 'mould' in D:
        y, mat = D['mould']
        band(c, y, y + .04, L - .7, 1, mat); band(c, y + .03, y + .07, L - .6, -1, mat)

    # ---- side furniture
    for i, (dn, d0, d1) in enumerate(doors):
        for sd, suf in ((1, 'l'), (-1, 'r')):
            part = c.doors[dn + suf] if hero else b
            hz = d0 + .16; hy = belt - .1
            if abs(hz - zr) < wr + .1 and hy < wr * 2 + .1: hy = wr * 2 + .12
            h = P.side(hz, hy)
            if h is not None: part.box(mx(h, sd) + [sd * .008, 0, 0], (.03, .03, .16), .012 if hero else 0, mat=D.get('handle', M['car']))
            if i == 0: c.mirror(part, (wb + .0, belt + .01, min(d1, zb) - .22), sd, D.get('mirmat'), D.get('mirsize', (.18, .12, .1)))
            if hero:
                x = sd * (P.x((d0 + d1) / 2, belt - .3) - .13); zc = (d0 + d1) / 2; ln = d1 - d0
                part.m(c.inner); part.box((x, sy + .2, zc), (.08, .06, ln * .55), .025, 2)
                part.m(M['plastic']('#55565a') if 'cardtrim' not in D else D['cardtrim']); part.box((x + sd * .02, belt - .14, zc), (.03, .05, ln * .8), .01)
                part.m('chrome'); part.box((x + sd * .01, belt - .2, d1 - .2), (.02, .025, .09), .008)

    # ---- cabin
    if hero: furnish(c, D, X, fl, z_in0, z_in1)
    else:
        b.m('matte', '#1c1c1e')
    if hero:
        for x in (-.5, .1):
            b.tube([C.edge(True, .04 + .05 * i / 5, (x + .5 * i / 5) / wb) + [0, .008, .012] for i in range(6)], .008, 4, mat=M['black'])
    if 'extra' in D: D['extra'](c)
    if hero and 'crash' in D: crash(c, *D['crash'])
    c.wheels(seg=28 if hero else 14, **D.get('rim', {}))
    m.extra.update(paint=D.get('paint', '#808890'), metal=D.get('metal', .45), rough=D.get('rough', .36), head=[[W - .3, yF, L], [-(W - .3), yF, L]])
    for k in ('paint2', 'metal2', 'fixed', 'paints', 'tint', 'siren'):
        if k in D: m.extra[k] = D[k]
    return c.finish(.5 if hero else 0, 8 if mid_ else 10)


def furnish(c, D, X, fl, z0, z1):
    b, C, P = c.b, c.C, c.P; seats = D['seats']; sx, sy, sz = -seats[0][0], seats[0][1], seats[0][2]
    inner = c.inner; col = D.get('seatcol', '#4a4a4c'); smat = D.get('seatmat', 'cloth'); belt = D['belt']
    carpet = M['carpet']('#262628')
    c.tub(X, z0, z1, fl, belt - .1, carpet, inner)
    # fixed wall sections between and around the doors
    cuts = sorted([(d0, d1) for _, d0, d1 in D.get('doors', [])]); z = z0
    sz_ = getattr(c, 'slidez', None)
    for d0, d1 in cuts + [(z1, z1)]:
        if d0 > z + .01 and sz_ and z < sz_[0] < d0:
            c.walls(X, z, sz_[0], fl, belt, inner); c.walls(X, sz_[1], min(d0, z1), fl, belt, inner)
            b.quad((X, fl, sz_[0]), (X, fl, sz_[1]), (X, belt, sz_[1]), (X, belt, sz_[0]), mat=inner)
        elif d0 > z + .01: c.walls(X, z, min(d0, z1), fl, belt, inner)
        if d1 > d0: c.walls(X + .03, d0, d1, fl, D.get('doory', D.get('clr', .2) + .1) + .02, inner)
        z = max(z, d1)
    for sd in (1, -1):  # ledge
        zz = np.linspace(C.rb + .05, C.zb - .02, 10); xo = C.wb + .03
        a = np.array([[X - .01, float(C.base(q)) - .01, q] for q in zz]); e = np.array([[xo + .02, float(C.base(q)) - .005, q] for q in zz])
        if sd < 0 and sz_:
            for q0, q1 in ((zz[0], sz_[0]), (sz_[1], zz[-1])):
                zq = np.linspace(q0, q1, 4); a = np.array([[X - .01, float(C.base(q)) - .01, q] for q in zq]); e = np.array([[xo + .02, float(C.base(q)) - .005, q] for q in zq])
                b.grid(mx(np.stack([a, e]), sd), out=(0, 1, 0), mat=inner)
            continue
        b.grid(mx(np.stack([a, e]), sd), out=(0, 1, 0), mat=inner)
    # rear shelf
    if D.get('shelf', True): b.quad((-X, belt - .03, C.rb + .35), (X, belt - .03, C.rb + .35), (X, C.ybr - .02, C.rb - .05), (-X, C.ybr - .02, C.rb - .05), mat=inner)
    # dash
    zd = sz + .62; yt = belt + .0; dash = M['plastic'](D.get('dash', '#2a2a2c'), r=.6)
    prof = spline([(C.zb + .12, yt - .03), (zd + .2, yt + .02), (zd + .04, yt), (zd, yt - .06), (zd + .01, yt - .2), (zd + .08, yt - .3), (zd + .3, fl + .25), (z1, fl + .2)], 3)
    xs = np.linspace(-X, X, 13)
    G = np.array([[[x, y, z - .05 * (x / X) ** 2] for z, y in prof] for x in xs]); b.grid(G, out=(0, .5, -1), mat=dash)
    b.m(dash); b.pillow((sx, yt + .02, zd + .1), (.4, .1, .2), n=6, e=.5)
    with b.at(sx, yt - .04, zd - .012, rx=.25): sticker(b, 'cluster', (0, 0, 0), .34, .11, (0, 0, -1), rough=.2, ch=SCREEN)
    b.m(dash); b.box((0, (yt + fl) / 2 - .02, zd + .06), (.28, yt - fl - .1, .2), .03, 2)
    sticker(b, 'radio', (0, yt - .2, zd - .045), .2, .1, (0, 0, -1), rough=.3, ch=SCREEN)
    for x in (-.07, .07, -.62, .66): sticker(b, 'vents', (x * (X / .75) if abs(x) > .5 else x, yt - .09, zd - (.045 if abs(x) < .5 else .05)), .12, .05, (0, 0, -1))
    b.m(dash); b.box((0, fl + .14, sz + .2), (.22, .28, .8), .04, 2)
    b.m('black'); b.cyl((0, fl + .28, sz + .3), (0, fl + .38, sz + .28), .012, seg=8); b.ball((0, fl + .4, sz + .28), .028, 10)
    add_steering(c.m, (sx, sy + .36, sz + .43), tilt=.4, r=.185, spokes=D.get('spokes', 3))
    t = C.edge(True, 1, 0); b.m('black'); b.box(t + [0, -.09, -.02], (.22, .06, .03), .012); b.cyl(t, t + [0, -.07, -.02], .01, seg=6)
    for x in (sx, -sx): seat2(b, x, sy, sz, .52, col, smat, back=D.get('back', .6), pleats=D.get('pleats', 0) or 4, bolster=.04)
    if len(seats) > 2: bench2(b, seats[2][1], seats[2][2], min(1.36, X * 2 - .08), col, smat, back=.58, pleats=8)


def crash(c, zc, side=-1, k=.09, front=0.):
    """Dents along one flank, stored as a morph."""
    def dents(v):
        x, y, z = v.T; f = ss(.5, .85, x * side)
        g = lambda a, b_, ra, rb_, s_: s_ * np.exp(-(((z - a) / ra) ** 2 + ((y - b_) / rb_) ** 2))
        push = (g(zc, .65, .5, .25, k) + g(zc + .7, .7, .3, .2, k * .6) + g(zc - .8, .6, .3, .2, k * .5)) * f
        cr = noise3(v, 3.5, 3); d = np.zeros_like(v); d[:, 0] = -side * push * (1 + .4 * cr)
        fr = ss(c.H.L - .6, c.H.L, z) * ss(-.3, .8, x * side) * front; d[:, 2] -= fr * (1 + .4 * cr)
        return d, np.clip(push / k + fr * 8, 0, 1)
    def morph(v, n, g, p):
        if g.startswith('glass'): return v * 0, n * 0
        d, _ = dents(v); e = .03; J = np.stack([(dents(v + np.eye(3)[i] * e)[0] - d) / e for i in range(3)], 2)
        return d, nrm(n - np.einsum('nji,nj->ni', J, n)) - n
    c.m.morphs['crash'] = morph
    for p in c.m.parts.values():
        for ch in p.g.get('paint', []): ch.c[:, 2] = dents(ch.v)[1] * .7
    x = c.m.part('x_crash', (0, 0, 0), 'body', noao=1)
    G = c.C.screen(True, 12, 5)[1:, 5:] + [0, .004, .006]; r = rect('crack')
    uu, vv = np.meshgrid(np.linspace(r[0], r[2], G.shape[1]), np.linspace(r[3], r[1], G.shape[0]))
    x.grid(G, out=(0, .5, 1), uv=np.stack([uu, vv], -1), mat=Mat('#ffffff', .3, g='decal'))
