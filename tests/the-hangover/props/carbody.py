"""Assembles a car from a description: shell, openings, doors, boot, glazing, cabin."""
import math
import numpy as np
from carparts import *


class Car:
    def __init__(s, name, d, q=1.0, hero=True):
        s.d = d; s.q = q; s.hero = hero
        s.m = Model(name, q); s.b = s.m.part('body')
        s.H = Hull(**d['hull'])
        s.wr, s.ww = d['wheel'][:2]; s.axles = d['axles']; s.track = d['track']
        s.step = d.get('step', .07 if hero else .16); s.fine = d.get('fine', .025 if hero else .07)
        s.skin = s.H.skin(s.step, s.fine, zs=d.get('zs', ()), xs=d.get('xs', ()), ys=d.get('ys', ()))
        s.full = s.skin; s.P = Probe(s.skin)
        s.paint = M['car']; s.inner = M[d.get('trim', 'plastic')](d.get('inner', '#2a2a2c'))
        s.doors = {}; s.glass = M['glass']

    # ---- fields on the half shell
    def arch(s, k, grow=0.):
        R = s.d.get('arch', s.wr + .05) + grow
        return U(*[np.hypot(k.v[:, 2] - z, (k.v[:, 1] - s.wr - s.d.get('archup', .02)) * s.d.get('archk', 1.)) - R for z in s.axles])

    def arches(s):
        R = s.d.get('arch', s.wr + .05)
        s.skin = s.skin.drop(lambda k: I(s.arch(k), .3 - k.v[:, 0]))
        b = s.b; n = 16 if s.hero else 8
        for z in s.axles:
            zc, yc = z, s.wr + s.d.get('archup', .02)
            a = np.linspace(-.25, PI + .25, n + 1)
            xo = np.array([s.P.x(zc + math.cos(t) * R, max(yc + math.sin(t) * R / s.d.get('archk', 1), float(s.H.bot(zc)) + .06)) for t in a])
            ring = np.stack([xo - .005, yc + np.sin(a) * R / s.d.get('archk', 1), zc + np.cos(a) * R], 1)
            xi = s.track - s.ww / 2 - .08
            inner = ring.copy(); inner[:, 0] = xi
            for sd in (1, -1):
                G = np.stack([ring, inner]); b.grid(mx(G, sd), out=lambda q: np.array([q[:, 0].mean(), yc, zc]) - q, mat=UNDER)
                b.fan(mx(inner, sd), (sd, 0, 0), mat=UNDER)
                if s.d.get('lip', True):
                    b.m(s.d.get('lipmat', s.paint)); b.tube(mx(ring[1:-1] + [.004, 0, 0], sd), s.d.get('lipr', .012), 5)

    def under(s, y=None):
        L, W = s.H.L, s.track - s.ww / 2 - .06; y = y if y is not None else float(s.H.bot(0)) + .02
        s.b.m(UNDER); s.b.span((-W, y, -L + .25), (W, y + .04, L - .25), 0)
        z0, z1 = min(s.axles) + s.wr + .06, max(s.axles) - s.wr - .06
        w2 = s.P.x(0, y + .08) - .03
        if w2 > 0: s.b.span((-w2, y, z0), (w2, y + .03, z1), 0)

    # ---- openings
    def opening(s, x, z0, z1, r=.1):
        """Remove the deck over the cabin."""
        s.skin = s.skin.drop(lambda k: I(box2(k.v[:, 0], k.v[:, 2], -1, x, z0, z1, r), s.H.H * .7 - k.b[:, 1]))

    def door(s, name, field, hinge, depth=.09, card=None, angle=1.1, gap=.004):
        """Cut a door from both sides. field(k) negative inside. hinge: (x, y, z) on +X."""
        def f(k): return I(field(k), .35 - k.v[:, 0])
        panel, rest = s.skin.cut(lambda k: f(k) + gap)
        _, s.skin = s.skin.cut(lambda k: f(k) - gap)
        out = []
        for sd, suf in ((1, 'l'), (-1, 'r')):
            pv = (hinge[0] * sd, hinge[1], hinge[2])
            p = s.m.part(f'door_{name}{suf}', pv, 'body', open=-sd * angle, axis='y')
            S = panel if sd > 0 else panel.mirrored()
            S.put(p, s.doormat if hasattr(s, 'doormat') else s.paint)
            S.rim(p, depth, s.paint, toward=lambda a, n, sd=sd: np.tile([-sd * depth, 0, 0], (len(a), 1)))
            inner = Skin(S.v - [sd * depth, 0, 0], S.n, S.t).flipped()
            inner = Skin(inner.v, np.tile([-sd, 0, 0.], (len(S.v), 1)), inner.t)
            inner.put(p, card or s.inner)
            S.rim(s.b, depth, s.paint, hole=True, toward=lambda a, n, sd=sd: np.tile([-sd * depth, 0, 0], (len(a), 1)))
            s.doors[name + suf] = p; out.append(p)
        return out

    def lid(s, name, field, hinge, angle=1.0, depth=.03, gap=.004, under=None, axis='x'):
        """Cut a boot lid or bonnet across the centreline."""
        panel, _ = s.skin.cut(lambda k: field(k) + gap); _, s.skin = s.skin.cut(lambda k: field(k) - gap)
        p = s.m.part(name, hinge, 'body', open=angle, axis=axis)
        S = panel.both(); S.put(p, s.paint); S.rim(p, depth, s.paint)
        S.moved(-depth).flipped().put(p, under or M['matte']('#3a3a3a'))
        S.rim(s.b, .06, M['matte']('#202020'), hole=True)
        return p, S

    def seam(s, pts, view='side', w=.004, both=True, part=None, n=12):
        """A dark shut line laid on the skin through 2D points."""
        P = resample(np.asarray(pts, float), n); part = part or s.b
        Q = np.array([s.P.on(view, q, .003) for q in P])
        T = nrm(np.gradient(Q, axis=0)); N = {'side': V(1, 0, 0), 'top': V(0, 1, 0), 'front': V(0, 0, 1), 'back': V(0, 0, -1)}[view]
        S = nrm(np.cross(T, N)) * w
        G = np.stack([Q - S, Q + S], 1)
        for sd in ((1, -1) if both else (1,)): part.grid(mx(G, sd), out=N * [sd, 1, 1], mat=GAP)

    def strip(s, pts, view='side', r=.008, mat='chrome', both=True, part=None, n=16, off=0., flat=None):
        P = resample(np.asarray(pts, float), n); Q = np.array([s.P.on(view, q, off) for q in P]); part = part or s.b
        for sd in ((1, -1) if both else (1,)):
            if flat:
                N = {'side': V(sd, 0, 0), 'top': V(0, 1, 0), 'front': V(0, 0, 1), 'back': V(0, 0, -1)}[view]
                part.sweep(mx(Q, sd), [(-flat, -.004), (-flat * .6, r), (flat * .6, r), (flat, -.004)], frames=np.tile(N, (len(Q), 1)), mat=M[mat] if isinstance(mat, str) else mat)
            else: part.tube(mx(Q, sd), r, 5, mat=M[mat] if isinstance(mat, str) else mat)
        return Q

    def groove(s, field, w=.0025, depth=.006):
        """A shut line round the region where field(k) < 0, sunk into the skin."""
        inner, outer = s.skin.cut(lambda k: field(k) + w)
        _, rest = outer.cut(lambda k: field(k) - w)
        band = s.skin.keep(lambda k: field(k) - w).drop(lambda k: field(k) + w)
        band.both().moved(-depth).put(s.b, GAP)
        inner.both().rim(s.b, depth, GAP)
        s.skin = inner + rest

    def slider(s, field, travel, depth=.07):
        """Cut a sliding door from the -X side only."""
        f = lambda k: I(field(k), .5 - k.v[:, 0])
        panel, rest = s.skin.cut(lambda k: f(k) + .004); _, rest = rest.cut(lambda k: f(k) - .004)
        p = s.m.part('door_rr', (-.95, 1.0, 0), 'body', slide=[-.09, 0, travel])
        S = panel.mirrored(); tow = lambda a, n: np.tile([depth, 0, 0], (len(a), 1))
        S.put(p, s.paint); S.rim(p, depth, s.paint, toward=tow); Skin(S.v + [depth, 0, 0], -S.n, S.t[:, ::-1]).put(p, s.inner)
        S.rim(s.b, depth + .04, s.paint, hole=True, toward=lambda a, n: np.tile([depth + .04, 0, 0], (len(a), 1)))
        s.right = rest.mirrored(); s.doors['rr'] = p; return p

    def shell(s, mat=None):
        (s.skin + s.right if hasattr(s, 'right') else s.skin.both()).put(s.b, mat or s.paint)

    # ---- glazing
    def cabin(s, C, bposts=(), cpost=.1, apost=.045, rail=.035, roofmat=None, postmat=None, lining='#77736c', doorglass=None, fixed=(), n=None, rear=True, trim=None, bmat=None, frameless=False, roof=True, target=None, dlo=None, sideglass=None, bw=.045, m=None, amat=None):
        """doorglass: {doorname: (z_rear, z_front)}. Side glass outside those spans is fixed to the body."""
        n = n or (12 if s.hero else 6); m = m or (5 if s.hero else 3)
        body = target or s.b; roofmat = roofmat or s.paint; postmat = postmat or roofmat; bmat = bmat or M['black']('#151515')
        s.C = C
        mid = V(0, C.yb - .6, (C.zt + C.rt) / 2); out = lambda q: q - mid
        Wg = C.screen(True, n, m); sheet(Wg, out).put(s.b, s.glass)
        Rg = C.screen(False, n, m)
        if rear: sheet(Rg, out).put(getattr(s, 'reartarget', body), getattr(s, 'rearglass', s.glass))
        else: sheet(Rg, out).put(body, roofmat)
        if roof:
            R = sheet(C.roof(n, max(3, n * 2 // 3)), (0, 1, 0)); R.put(body, roofmat); R.rim(body, .03, roofmat)
            if lining and s.hero: R.moved(-.03).flipped().put(body, M['cloth'](lining))
        # pillars and seals
        for G, front in ((Wg, True), (Rg, False)):
            for e in (G[:, 0], G[:, -1]):
                F = nrm(e - mid) * [1, .6, 1]; k = apost * (.5 if front else .6)
                prof = [(-k * 1.2, -.02), (-k, k * .3), (0, k * .6), (k, k * .3), (k * 1.2, -.02), (0, -.04)]
                if front: s.b.sweep(e, prof, frames=F, mat=amat or postmat)
                elif rear: getattr(s, 'reartarget', body).sweep(e, prof, frames=F, mat=postmat)
            if s.hero:
                for e in (G[0], G[-1]): (s.b if front else getattr(s, 'reartarget', body)).tube(e, .011, 5, mat=M['rubber']('#101010'))
        # side glazing
        G = C.sidegrid(n * 2 if s.hero else 10, m); S = sheet(G, (1, 0, 0))
        ytop = lambda z: C.yt + C.drop * np.sin(np.clip((C.zt - z) / (C.zt - C.rt), 0, 1) * PI)
        def dlo_(k):
            z, y = k.v[:, 2], k.v[:, 1]
            return I(z - (C.zat(True, y) - apost * .6), (C.zat(False, y) + cpost) - z, y - (ytop(z) - rail), (C.base(z) + .012) - y)
        dlo = dlo or dlo_
        glass, frame = S.cut(dlo)
        for sd in (1, -1):
            F = frame if sd > 0 else frame.mirrored()
            if sd < 0 and hasattr(s, 'slidef'):
                g, F = F.cut(s.slidef); dp = s.doors['rr']
                g.put(dp, postmat); g.rim(dp, .05, postmat); g.moved(-.05).flipped().put(dp, s.inner); g.rim(body, .06, postmat, hole=True)
            # lower sliver and pillars
            F.put(body, postmat)
            if s.hero and lining: F.moved(-.03).flipped().put(body, M['cloth'](lining))
        rest = glass
        sg_ = sideglass or {}
        for zb in bposts:
            post, rest = rest.cut(lambda k: np.abs(k.v[:, 2] - zb) - bw)
            for sd in (1, -1):
                Q = post if sd > 0 else post.mirrored(); Q.moved(.004).put(body, bmat)
                if s.hero: Q.moved(-.03).flipped().put(body, bmat)
        for name, (z0, z1) in (doorglass or {}).items():
            g, rest = rest.cut(lambda k: I(z0 - k.v[:, 2], k.v[:, 2] - z1))
            for sd, suf in ((1, 'l'), (-1, 'r')):
                Q = g if sd > 0 else g.mirrored(); dp = s.doors[name + suf]; Q.put(dp, sg_.get(name, s.glass))
                if not frameless and s.hero: Q.rim(dp, .02, M['rubber']('#111111'))
        rest.both().put(body, sg_.get('fixed', s.glass))
        if s.hero:
            zs = np.linspace(C.zat(False, C.ybr) + cpost * .5, C.zat(True, C.yb) - .02, 14)
            e = C.sidep(zs, C.base(zs) + .01, .004)
            for sd in (1, -1):
                if sd < 0 and hasattr(s, 'slidez'): s.b.tube(mx(e[e[:, 2] > s.slidez[1]], sd), .009, 5, mat=trim or M['rubber']('#111111')); continue
                s.b.tube(mx(e, sd), .009, 5, mat=trim or M['rubber']('#111111'))
        return dlo

    # ---- interior
    def tub(s, x, z0, z1, y0, y1, mat=None, wall=None, front=True, back=True):
        mat = mat or M['carpet']('#2a2a2a'); wall = wall or s.inner; b = s.b
        b.quad((-x, y0, z1), (x, y0, z1), (x, y0, z0), (-x, y0, z0), mat=mat)
        if front: b.quad((x, y0, z1), (-x, y0, z1), (-x, y1, z1), (x, y1, z1), mat=wall)
        if back: b.quad((-x, y0, z0), (x, y0, z0), (x, y1, z0), (-x, y1, z0), mat=wall)

    def walls(s, x, z0, z1, y0, y1, mat=None):
        mat = mat or s.inner
        s.b.quad((x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0), mat=mat)
        s.b.quad((-x, y0, z1), (-x, y0, z0), (-x, y1, z0), (-x, y1, z1), mat=mat)

    def wheels(s, **kw):
        p = s.m.part('wheel', (0, 0, 0), None, rigid=1)
        wheel(p, s.wr, s.ww, **kw)
        s.m.extra['wheels'] = [[sd * s.track, s.wr, z] for z in s.axles for sd in (1, -1)]
        s.m.extra['wheelR'] = s.wr
        return p

    def mirror(s, part, at, sd, mat=None, size=(.17, .11, .09), stalk=.06):
        x, y, z = at; w, h, d = size
        with part.at(x * sd, y, z, sc=(sd, 1, 1)):
            part.m('black'); part.beam((-.02, -.03, .02), (stalk + .02, .03, 0), .03, .04, .008)
            part.m(mat or s.paint); part.pillow((stalk + w / 2, .05, 0), (w, h, d), n=6, e=.5)
            part.m('chrome', '#aab4bc', r=.05)
            with part.at(stalk + w / 2, .05, -d / 2 - .002, ry=PI): part.poly(rrect(w * .86, h * .78, .03, 2))

    def finish(s, ao=.5, rays=12):
        if ao:
            bake_ao(s.m, ao, rays, skip=('wheel', 'steer'), strength=.85, least=.25)
            for p in s.m.parts.values():
                for k in p.g.get('paint', []): k.ao = .45 + .55 * k.ao
        return s.m
