"""Coarse bodies of one fixed build, fitted to each person, so that every kind in a crowd can share a draw."""
import numpy as np
from geo import *
from source import *
from bake import tube, dome


def along(pts, n, t0=0., t1=1.):
    pts = np.asarray(pts, float); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    q = np.linspace(t0, t1, n) * s[-1]
    return np.stack([np.interp(q, s, pts[:, i]) for i in range(3)], 1)


def jat(S, b, M=None):
    M = S.M if M is None else M; i = S.B[b]; return (M[i] @ np.array([*S.meta['joints'][i], 1.]))[:3]


def centred(V, T, axis, reach=.3):
    """Moves each point of an upright axis to the middle of the surface about it."""
    P = V[np.unique(T)]; out = axis.copy(); h = max(.03, abs(axis[1, 1] - axis[0, 1]) * .7)
    for k, a in enumerate(axis):
        q = P[(np.abs(P[:, 1] - a[1]) < h) & (np.hypot(P[:, 0] - a[0], P[:, 2] - a[2]) < reach)]
        if len(q) > 6: out[k, [0, 2]] = (q.min(0) + q.max(0))[[0, 2]] / 2
    for _ in range(2): out[1:-1] = (out[:-2] + 2 * out[1:-1] + out[2:]) / 4
    return out


def parts(f):
    """Source triangles by body part."""
    S = f.S; idx = np.concatenate([f.keep, np.where(S.kind == HAIR)[0]]).astype(np.int64); T = S.T[idx]
    names = S.meta['bones']; sk = np.array([1. if n[0] == 'c' and n[1].isdigit() else 0. for n in names])
    skirt = (sk[S.J] * S.W).sum(1)
    g = f.G[T].sum(1); g[S.kind[idx] != CLOTH] = 0; g[S.kind[idx] != CLOTH, 1] = 3
    a = g.argmax(1); s = skirt[T].mean(1)
    return dict(idx=idx, g=g, a=a, skirt=s)


def build(f, spec):
    """spec: dict of (around, along) per part. Returns [(mesh, source triangles, options)]."""
    S = f.S; p = parts(f); idx, g, a, sk = p['idx'], p['g'], p['a'], p['skirt']
    J = lambda b: jat(S, b); out = []; k = S.meta['hip'] / .974
    robe = spec.get('robe', False)

    def add(name, m, sel, **o): out.append((m, idx[sel], dict(name=name, **o)))

    # head, with whatever is worn or grown on it
    na, ne = spec['head']; head = a == 1
    add('head', dome(S.P, S.T[idx[head]], f.skull(), na, ne, spec.get('chin', -1.1)), head, tex=2.2, reach=.025)

    # trunk
    na, nr = spec['trunk']
    trunk = (a == 0) | (np.isin(a, [4, 5]) if robe else (g[:, 0] > 1.2))
    if not robe: trunk &= sk < .5
    P = S.P[np.unique(S.T[idx[trunk]])]
    hip, neck = J('hips'), J('neck')
    lo = np.percentile(P[:, 1], .5) + .02 if robe else hip[1] - .1 * k
    if robe and S.meta.get('hem') is not None: lo = max(lo, S.meta['hem'] - .06)
    hi = min(np.percentile(P[:, 1], 99.7), neck[1] + .06) - .01
    ax = np.stack([np.full(nr, hip[0]), np.linspace(lo, hi, nr), np.full(nr, hip[2])], 1)
    ax = centred(S.P, S.T[idx[trunk]], ax, .45)
    add('trunk', tube(S.P, S.T[idx[trunk]], ax, na, .6, pct=spec.get('pct', 70), rmin=.04, caps=(not robe, True)), trunk, reach=.05)

    # arms
    na, nr = spec['arm']
    for sd, (u, h) in (('L', (2, 6)), ('R', (3, 7))):
        sel = np.isin(a, [u, h])
        if sel.sum() < 10: sel = g[:, u] + g[:, h] > .3
        sh, el, wr = J('upperArm' + sd), J('foreArm' + sd), J('hand' + sd)
        tip = wr + norm(wr - el) * .15 * k
        ax = along([sh - norm(el - sh) * .03, el, wr, tip], nr, 0, .93)
        add('arm' + sd, tube(S.P, S.T[idx[sel]], ax, na, .16, rmin=.018, pct=65), sel, reach=.03)

    if not robe:
        na, nr = spec['leg']
        for sd, l in (('L', 4), ('R', 5)):
            sel = (a == l) & (sk < .5)
            if sel.sum() < 10: sel = (g[:, l] > .3)
            th, kn, an, to = J('thigh' + sd), J('shin' + sd), J('foot' + sd), J('toe' + sd)
            foot = np.array([an[0] + (to[0] - an[0]) * .5, .03, an[2] + (to[2] - an[2]) * .5])
            ax = along([th + [0, .04, 0], kn, an, foot], nr)
            m = tube(S.P, S.T[idx[sel]], ax, na, .2, rmin=.025, pct=65) if sel.sum() > 10 else None
            if m is None: m = tube(S.P, S.T[idx[trunk]], ax, na, .2, rmin=.05, rmax=.07)
            add('leg' + sd, m, sel if sel.sum() > 10 else trunk, reach=.03)
        if 'skirt' in spec:
            na, nr = spec['skirt']; sel = sk > .3
            hem = S.meta.get('hem')
            P = S.P[np.unique(S.T[idx[sel]])] if sel.sum() > 20 else None
            if P is not None and hip[1] - np.percentile(P[:, 1], 1) > .12:
                lo = np.percentile(P[:, 1], 1) + .01; hi = hip[1] + .06 * k
                ax = centred(S.P, S.T[idx[sel]], np.stack([np.full(nr, hip[0]), np.linspace(lo, hi, nr), np.full(nr, hip[2])], 1), .5)
                both = sel | ((a == 0) & (S.P[S.T[idx]].mean(1)[:, 1] < hi + .05))
                add('skirt', tube(S.P, S.T[idx[both]], ax, na, .6, pct=60, rmin=.08, caps=(False, False)), both, reach=.05, open=True)
            else:   # nothing hangs here: the part folds away inside the hips
                ax = np.stack([np.full(nr, hip[0]), np.linspace(hip[1] - .02, hip[1], nr), np.full(nr, hip[2])], 1)
                m = tube(S.P, S.T[idx[trunk]], ax, na, .3, rmin=.01, rmax=.01, caps=(False, False)); m.V[:] = hip; m.ext = np.array([.01, .01])
                add('skirt', m, trunk, reach=.05, empty=True)
    return out
