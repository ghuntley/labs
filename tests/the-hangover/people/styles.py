"""Hairstyles grown with strands.py."""
import numpy as np
from lib import *
import strands as S
from groom import V3, around

az_of = lambda q: np.abs(np.arctan2(q[..., 0], q[..., 2]))


def finish(g, col, n, bake=None, **kw):
    g.bake(col=col, **(bake or {})); g.cards(n, **kw); return g.wear(col)


def swept(h, col, n=1000, full=1., lift=1., wave=1., mess=1., sweep=.35, length=1., recede=.006, ear=-.012, nape=-.105, loose=0):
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
    g.cards(n, L, wave=.005 * wave, wavelen=.07, mess=mess, gather=.45, where=lambda q: g.where(q) * (.6 + .4 * ss(-.06, .05, q[..., 2])) * ss(-.06, -.01, q[:, 1] + .1 * ss(1.9, 2.2, az_of(q))), sway=.25, slack=.012)
    if loose:
        rng = g.rng; v = g.vol; az = rng.normal(.25, .15, loose); m = S.groom.m_at(v, rng.uniform(.055, .07, loose)); lim = rng.uniform(.015, .03, loose); J = rng.normal(0, .15, (loose, 3))
        P = v.trace(az, m, .08 * g.k, lambda q, t: V3(.8 + 0 * q[:, 0], -.8 + 0 * q[:, 0], .4 + 0 * q[:, 0]) + J, np.full(loose, .9), np.full(loose, 1.1), seg=12, stop=lambda q: q[:, 1] < lim)
        P = S.even(S.outside(v, S.groom.waves(v, P, .004, .06, rng.uniform(0, 6, loose)), .008), 7)
        for p in P:
            a, mm, _ = v.coord(p); g.C_.add(p, v.normal(a, mm), .012 * g.k, 'wisp', 1., 1., .4, (.6, .4))
    return g.wear(col)


def short(h, col, n=900, part=.03, back=.5, lift=.6, full=1., length=1., recede=.01, mess=.5, fwd=0., side=1., lean=0.):
    """A short cut: tapered sides and a longer top combed across from a part, back, or forward."""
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
    g = S.Groom(h, line, thick, flow, lambda q, e: (.03 + .065 * ss(.0, .06, q[:, 1])) * length * (.6 + .4 * ss(0, .03, e) + .3 * (q[:, 1] > .04)), None, h.seed, stop=stop, lump=.08 * mess, drop=.16, rise=.04).group(140, mess * .5)
    L = [(.25, .45, ['crop', 'tuft', 'dense'], .032, 1, 2), (.3, .72, ['tuft', 'tuft3', 'sweep', 'short'], .027, 2, 4), (.3, .95, ['tuft2', 'sweep2', 'tuft3', 'lock3'], .023, 2, 6), (.15, 1.06, ['thin', 'fuzz', 'tuft2'], .02, 3, 0)]
    return finish(g, col, n, dict(length=.8, soft=.014, shade=.85), layers=L, seg=6, mess=mess * .8, sway=.06, gather=.3, slack=.008, flick=.0015, fly=.012 * mess, tilt=.12, edge=1.4)


def shaggy(h, col, n=1000, part=.012, full=1., wave=1., mess=1., fringe=.012, side=-.075, length=1., hat=False):
    """A loose mop over the ears with locks falling across the forehead."""
    line = S.hairline(low=.006, seed=h.seed)
    def thick(q, az, e):
        sd = np.abs(np.sin(az)); front = ss(.4, 1, np.cos(az))
        b = .02 + .004 * sd + .004 * ss(0, -1, np.cos(az)) + .012 * ss(.08, -.01, q[..., 1]) * (1 - front * .7)
        return (b - .004 * np.exp(-((q[..., 0] - part) / .016) ** 2) * ss(-.02, .04, q[..., 2])) * full
    ext = (length - 1) * .08
    hem = lambda az: around(az, [0, .3, .55, .8, 1.0, 1.2, 1.5, 2.2, 3.15], [fringe + .01, fringe, fringe - .008, -.005, -.03, side + .015, side, side - .02, side - .028]) - ext * ss(.6, 1.2, np.abs(az))
    crown = np.array([part * .4, .09, -.035])
    def flow(q, t):
        x, y, z = q[:, 0], q[:, 1], q[:, 2]; s = np.tanh((x - part) / .012); fr = ss(-.04, .03, z)
        d = mix(norm(V3(x - crown[0], 0 * x, z - crown[2])) + V3(0, -.6, 0), V3(s * .6, -.8 + 0 * x, .8 + 0 * x), fr[:, None])
        face = ss(.05, .1, z) * ss(.05, .01, y); d = d + V3(s * .6 * face, 0 * x, -.1 * face)
        return mix(norm(d), V3(s * .1, -1 + 0 * x, 0 * x), (ss(.05, -.02, y) * .8)[:, None])
    g = S.Groom(h, line, thick, flow, lambda q, e: .15 * length, hem, h.seed, hang=lambda az: ss(.5, 1.1, np.abs(az)), taper=.28, lump=.25 * mess, rise=.01).group(90, mess * .8)
    where = (lambda q: g.where(q) * ss(.07, .05, q[..., 1]) * ss(.8, 1.1, az_of(q))) if hat else None
    L = [(.2, .4, ['dense', 'dense2'], .04, 1, 2), (.27, .68, ['dense2', 'wave', 'lock'], .032, 2, 4), (.3, .92, ['wave', 'wave2', 'lock2', 'lock3'], .027, 2, 5), (.23, 1.05, ['wave2', 'thin', 'thin'], .022, 3, 0)]
    return finish(g, col, int(n * (.7 if hat else 1)), dict(taper=0.), layers=L, wave=.007 * wave, wavelen=.075, mess=mess, sway=.35, seg=8, where=where, edge=0 if hat else .5, clip=False, slack=.01, flick=.006, fly=.05, gather=.4)
