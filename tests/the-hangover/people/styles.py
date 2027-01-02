"""Hairstyles grown with strands.py."""
import numpy as np
from lib import *
import strands as S
from groom import V3, around

az_of = lambda q: np.abs(np.arctan2(q[..., 0], q[..., 2]))


def finish(g, col, n, bake=None, real=None, **kw):
    g.bake(col=col, **(bake or {})); g.cards(n, **kw); return g.wear(col, real=real)


def swept(h, col, n=750, full=1., lift=1., wave=1., mess=1., sweep=.35, length=1., recede=.006, ear=-.012, nape=-.105, loose=0):
    """Medium hair pushed up and back off the forehead, with some wave."""
    line = S.hairline(recede, seed=h.seed)
    def thick(q, az, e):
        top = ss(-.01, .06, q[..., 1]); front = ss(.0, .08, q[..., 2])
        return (.009 + .016 * top + .018 * lift * top * front + .004 * ss(0, -.08, q[..., 2])) * full * mix(1, .6, ss(-.05, -.11, q[..., 1]))
    def flow(q, t):
        x, y, z = q[:, 0], q[:, 1], q[:, 2]; top = ss(-.01, .05, y); s = np.tanh(x / .03)
        back = V3(sweep * top + s * .3 + x * 3, .6 * ss(.02, .09, z) - .2, -1 + 0 * x)
        down = V3(s * .15, -1 + 0 * x, -.6 * ss(2., 1.3, az_of(q)) - .05)
        return mix(down, back, top[:, None])
    hem = lambda az: around(az, [0, .9, 1.25, 1.45, 1.85, 2.1, 2.5, 3.15], [.03, .03, -.03, ear, ear, ear - .045, nape + .015, nape])
    ln = lambda q, e: (.035 + .095 * ss(-.03, .06, q[:, 1])) * length * mix(.45 + .55 * ss(0, .04, e), 1, ss(.0, .04, q[:, 1]))
    g = S.Groom(h, line, thick, flow, ln, hem, h.seed, hang=lambda az: .6 * ss(1.3, 2.1, np.abs(az)), lump=.25 * mess).group(90, mess)
    L = [(.2, .35, ['dense', 'dense2'], .034, 1, 2), (.25, .6, ['dense2', 'lock', 'wave'], .028, 2, 4), (.3, .85, ['wave', 'lock2', 'sweep', 'wave2'], .023, 2, 5), (.25, 1.02, ['wave2', 'thin', 'sweep2'], .019, 3, 0)]
    g.bake(col=col, length=.6, soft=.014, shade=.85)
    g.cards(n, L, width=1.15, wave=.005 * wave, wavelen=.07, mess=mess, gather=.45, where=lambda q: g.where(q) * (.6 + .4 * ss(-.06, .05, q[..., 2])) * ss(-.06, -.01, q[:, 1] + .1 * ss(1.9, 2.2, az_of(q))), sway=.25, slack=.012)
    loose_ = []
    if loose:
        rng = g.rng; v = g.vol; az = rng.normal(.25, .15, loose); m = S.groom.m_at(v, rng.uniform(.055, .07, loose)); lim = rng.uniform(.015, .03, loose); J = rng.normal(0, .15, (loose, 3))
        P = v.trace(az, m, .08 * g.k, lambda q, t: V3(.8 + 0 * q[:, 0], -.8 + 0 * q[:, 0], .4 + 0 * q[:, 0]) + J, np.full(loose, .9), np.full(loose, 1.1), seg=12, stop=lambda q: q[:, 1] < lim)
        P = S.even(S.outside(v, S.groom.waves(v, P, .004, .06, rng.uniform(0, 6, loose)), .008), 7)
        loose_ = [P]
        for p in P:
            a, mm, _ = v.coord(p); g.C_.add(p, v.normal(a, mm), .012 * g.k, 'wisp', 1., 1., .4, (.6, .4))
    return g.wear(col, real=dict(n=8000, seg=10, wave=.005 * wave, wavelen=.07, mess=mess, sway=.25, slack=.012, gather=.5, clump_=.65, extra=loose_, fly=.006))


def short(h, col, n=700, part=.03, back=.5, lift=.6, full=1., length=1., recede=.01, mess=.5, fwd=0., side=1., lean=0., piece=0.):
    """A short cut: tapered sides and a longer top combed across from a part, back, or forward. `piece` breaks the top into separate tufts."""
    line = S.hairline(recede, seed=h.seed)
    def thick(q, az, e):
        top = ss(.0, .06, q[..., 1]); front = ss(.0, .08, q[..., 2])
        return (.004 * side + .011 * top + .01 * lift * top * front) * full
    def flow(q, t):
        x, y, z = q[:, 0], q[:, 1], q[:, 2]; top = ss(.0, .05, y)
        s = np.tanh((x - part) / .008) if part is not None else np.tanh(x / .03) * .3 + lean
        fr = ss(-.06, .02, z)
        up = V3(s * fr * (1 - fwd * .6) + x * 5 * (1 - fr), .3 * lift * ss(.03, .09, z), (-back + fwd * 1.5) * fr - .8 * (1 - fr) + 0 * x)
        dn = V3(np.sign(x) * .1, -1 + 0 * x, -.5 + fwd * .8 + 0 * x)
        return mix(dn, up, top[:, None])
    stop = lambda q, end: (line(q) < -.003 - fwd * .008 * (q[:, 2] > .05) + end * .5) & (q[:, 1] < .06)
    g = S.Groom(h, line, thick, flow, lambda q, e: (.03 + .065 * ss(.0, .06, q[:, 1])) * length * (.6 + .4 * ss(0, .03, e) + .3 * (q[:, 1] > .04)), None, h.seed, stop=stop, lump=.08 * mess + .3 * piece, drop=.16, rise=.04)
    g.group(int(140 - 70 * piece), mess * .5 + .5 * piece, 1 + 1.5 * piece)
    if piece:
        def dress(P, gi, f1):
            # each tuft stands off the head by its own amount and comes to a point
            v = g.vol; az, m, _ = v.coord(P); N = v.normal(az, m); t = np.linspace(0, 1, P.shape[1])[None, :, None]
            top = ss(.0, .05, v.rel(P[:, 0])[:, 1])[:, None, None]
            return P + N * ((g.cf[gi][:, None, None] + .2) * .012 * piece * g.k * t ** 1.5 * top * f1)
        g.dress = dress
    L = [(.25, .45, ['crop', 'tuft', 'dense'], .032, 1, 2), (.3, .72, ['tuft', 'tuft3', 'sweep', 'short'], .027, 2, 4), (.3, .95, ['tuft2', 'sweep2', 'tuft3', 'lock3'], .023, 2, 6), (.15, 1.06, ['thin', 'fuzz', 'tuft2'], .02, 3, 0)]
    return finish(g, col, n, dict(length=.8, soft=.016, shade=.85), real=dict(n=7500, seg=7, width=.0007, mess=mess * .8, sway=.05, gather=.35 + .4 * piece, clump_=.5 + .25 * piece, slack=.008 + .01 * piece, flick=.0015, fly=.004 * mess, edge=1.6), layers=L, seg=6, width=1.1, mess=mess * .8, sway=.06, gather=.3 + .35 * piece, slack=.008 + .01 * piece, flick=.0015, fly=.012 * mess, tilt=.12 + .2 * piece, edge=1.4)


def shaggy(h, col, n=750, part=.012, full=1., wave=1., mess=1., fringe=.012, side=-.075, length=1., hat=False):
    """A loose mop over the ears: flatter on top, fuller at the sides, with separate locks of uneven length
    falling across the forehead and flicking out at the ends."""
    line = S.hairline(low=.006, seed=h.seed)
    def thick(q, az, e):
        sd = np.abs(np.sin(az)); front = ss(.4, 1, np.cos(az))
        b = .013 + .01 * sd + .006 * ss(0, -1, np.cos(az)) + .016 * ss(.06, -.03, q[..., 1]) * (1 - front * .8)
        return (b - .005 * np.exp(-((q[..., 0] - part) / .018) ** 2) * ss(-.02, .04, q[..., 2])) * full
    ext = (length - 1) * .08
    def hem(az):
        base = around(az, [0, .3, .55, .8, 1.0, 1.2, 1.5, 2.2, 3.15], [fringe + .012, fringe, fringe - .006, -.004, -.028, side + .02, side, side - .015, side - .025]) - ext * ss(.6, 1.2, np.abs(az))
        # the fringe parts unevenly and the hem is ragged
        rag = .008 * np.sin(az * 7 + 1.3) + .006 * np.sin(az * 13 + .4) + .004 * np.sin(az * 23)
        return base + rag * (.6 + .4 * ss(1., .3, np.abs(az))) + .012 * np.exp(-((az - part * 9) / .18) ** 2)
    crown = np.array([part * .4, .09, -.035])
    def flow(q, t):
        x, y, z = q[:, 0], q[:, 1], q[:, 2]; s = np.tanh((x - part) / .012); fr = ss(-.04, .03, z)
        d = mix(norm(V3(x - crown[0], 0 * x, z - crown[2])) + V3(0, -.6, 0), V3(s * .9, -.8 + 0 * x, .7 + 0 * x), fr[:, None])
        face = ss(.05, .1, z) * ss(.06, .01, y); d = d + V3(s * .9 * face, 0 * x, -.1 * face)
        return mix(norm(d), V3(s * .1, -1 + 0 * x, 0 * x), (ss(.05, -.02, y) * .8)[:, None])
    g = S.Groom(h, line, thick, flow, lambda q, e: .15 * length, hem, h.seed, hang=lambda az: ss(.5, 1.1, np.abs(az)), taper=.12, lump=.45 * mess, rise=.01).group(60, mess, 2.)
    rng = np.random.default_rng(h.seed + 21); out = rng.uniform(-.4, 1.2, len(g.C)); turn = rng.normal(0, 1, len(g.C))
    def dress(P, gi, f1):
        v = g.vol; az, m, _ = v.coord(P); N = v.normal(az, m); t = np.linspace(0, 1, P.shape[1])[None, :, None]
        d = norm(np.gradient(P, axis=1)); Sd = norm(np.cross(d, N)); q = v.rel(P[:, -1])
        fr = ss(.04, .08, q[:, 2])[:, None, None] * ss(.07, .03, np.abs(q[:, 0]))[:, None, None]
        # ends kick outward at the sides and curl sideways over the brow
        kick = (out[gi][:, None, None] * .014 * (1 - .7 * fr) * mess) * ss(.55, 1, t) ** 1.5
        curl = turn[gi][:, None, None] * .01 * mess * ss(.4, 1, t) ** 1.5
        return P + (N * kick * (.4 + .6 * f1) + Sd * curl) * g.k
    g.dress = dress
    where = (lambda q: g.where(q) * ss(.07, .05, q[..., 1]) * ss(.8, 1.1, az_of(q))) if hat else None
    L = [(.2, .4, ['dense', 'dense2'], .04, 1, 2), (.27, .68, ['dense2', 'wave', 'lock'], .032, 2, 4), (.3, .92, ['wave', 'wave2', 'lock2', 'lock3'], .027, 2, 5), (.23, 1.05, ['wave2', 'thin', 'thin'], .022, 3, 0)]
    return finish(g, col, int(n * (.7 if hat else 1)), dict(taper=0.), real=None if hat else dict(n=8500, seg=12, width=.0009, wave=.007 * wave, wavelen=.075, mess=mess, sway=.35, clip=False, edge=.5, slack=.016, flick=.006, gather=.55, clump_=.6, frizz=.0008, fly=.006, deep=.2, spread=1.3),
                  layers=L, width=1.15, wave=.007 * wave, wavelen=.075, mess=mess, sway=.35, seg=8, where=where, edge=0 if hat else .5, clip=False, slack=.016, flick=.006, fly=.03, gather=.6)


def crop(h, col, recede=.012, amt=1.):
    """Hair clipped too close to stand off the scalp."""
    line = S.hairline(recede, seed=h.seed)
    crown = np.array([0, .09, -.04])
    flow = lambda q, t: norm(V3(q[:, 0] - crown[0], -.5 + 0 * q[:, 0], q[:, 2] - crown[2]))
    g = S.Groom(h, line, lambda q, az, e: .004 + 0 * q[..., 1], flow, lambda q, e: .012 + 0 * q[:, 1], None, h.seed, lump=.1, drop=.16, rise=.02).group(160, .6)
    g.bake(60000, col, amt, soft=.008, shade=.9, length=1., gather=.1, taper=.3)
    h.haircol = hexc(col).astype(np.float32); h.groom = g
