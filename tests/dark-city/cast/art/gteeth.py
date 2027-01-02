"""Teeth, gums and tongue of the scanned head: an even row of front teeth and the colour of each vertex."""
import functools
import numpy as np
from common import *
from mesh import *
import ghead as gnm


@functools.lru_cache(None)
def teeth():
    """[(vertex ids, centre, outward, across, upper)]"""
    H = gnm.head(); V = H.V; ist = H.g('teeth'); lab = components(H.T[ist[H.T].all(1)], len(V)); out = []
    for c in np.unique(lab[ist]):
        i = np.where(ist & (lab == c))[0]
        if len(i) < 8: continue
        o = V[i].mean(0); n = norm([o[0], 0, o[2] - .085])
        out.append((i, o, n, np.array([n[2], 0, -n[0]]), bool(H.g('upper_teeth_and_gums')[i[0]])))
    return out


@functools.lru_cache(None)
def even():
    """Displacement that squares off the front teeth, so that the row reads as one even edge."""
    V = gnm.head().V; D = np.zeros_like(V)
    for up in (True, False):
        sg = -1 if up else 1; row = [((V[i, 1] * sg).max(), i, o, t) for i, o, _, t, u in teeth() if u == up and o[2] > .1]
        for edge, i, o, t in row:
            P = V[i]; a = (P - o) @ t; hw = np.abs(a).max(); h = P[:, 1] * sg; f = (h - h.min()) / np.ptp(h)
            level = mix(edge, np.mean([e for e, _, q, _ in row if np.linalg.norm(q - o) < .011]), .6)
            bins = np.linspace(-hw, hw, 7); mid = (bins[:-1] + bins[1:]) / 2
            prof = np.array([h[(a >= b0 - 1e-6) & (a <= b1 + 1e-6)].max(initial=h.min()) for b0, b1 in zip(bins[:-1], bins[1:])])
            dh = np.clip((level - .0004 * (a / hw) ** 4 - np.interp(a, mid, prof)) * .7, -.0012, .0015) * sstep(.3, 1., f)
            D[i] = t * (a * .12 * sstep(.3, .9, f))[:, None] + np.array([0, sg, 0.]) * dh[:, None]
    return D


@functools.lru_cache(None)
def tris():
    H = gnm.head(); return H.T[H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums', 'tongue'))]


def part(name, zmin, counts):
    """One arch or the tongue, without uv seams: (source vertices, uv, levels)."""
    H = gnm.head(); V = H.V; k = H.faces(H.g(name)) & (V[:, 2] > zmin)[H.T].all(1)
    s, t = subset(H.T[k]); P = V[s]
    # the front of the arch matters most
    M = P * [1, 1, 1]; M[:, 0] *= 1 + .8 * sstep(.1, .125, P[:, 2])
    return s, np.full((len(s), 2), .5), [simplify(M, t, c) for c in counts]


def colours():
    """Linear colour per vertex of the model."""
    H = gnm.head(); V = H.V; T = tris(); A = adjacency(T, len(V)); N = normals(V, T); idx = np.unique(T)
    occ = np.ones(len(V)); occ[idx] = ao(V[idx], N[idx], V, T, 64, .012, 768, .0005); occ = smooth(occ, A, 1)
    col = np.tile([.36, .13, .12], (len(V), 1)); rng = np.random.default_rng(7)
    for i, o, n, t, up in teeth():
        P = V[i]; a = (P - o) @ t; a = a / max(np.abs(a).max(), 1e-4); f = (P[:, 1] - P[:, 1].min()) / np.ptp(P[:, 1]); f = 1 - f if up else f
        c = mix(np.array([.50, .40, .29]), np.array([.60, .54, .45]), sstep(.15, .6, f)[:, None]); c = mix(c, np.array([.50, .49, .47]), (sstep(.8, 1, f) * .5)[:, None])
        c = c * (rng.uniform(.95, 1.03) * (1 - .22 * np.abs(a) ** 3) * (.78 if not up else 1))[:, None]
        col[i] = c
    tg = H.g('tongue'); col[tg] = [.30, .11, .10]
    depth = sstep(.09, .122, V[:, 2]); side = 1 - .45 * sstep(.012, .028, np.abs(V[:, 0]))
    return col * ((.6 + .4 * occ) * (.25 + .75 * depth) * side)[:, None]


def seat(V, upper=-.0034, lower=-.0018, back=.004):
    """Sets the teeth of one face behind its lips, so that in speech the upper edge shows and the lower stays mostly hidden."""
    H = gnm.head(); u, l = gnm.lip_rings(); m = (V[u[len(u) // 2]] + V[l[len(l) // 2]]) / 2
    front = H.g('teeth') & (np.abs(H.V[:, 0]) < .008); U, L = H.g('upper_teeth_and_gums'), H.g('lower_teeth_and_gums')
    dz = np.clip((m[2] - V[front & U, 2].max()) - back, -.003, .003)
    du = np.clip(upper - (V[front & U, 1].min() - m[1]), -.004, .004); dl = np.clip(lower - (V[front & L, 1].max() - m[1]), -.004, .004)
    V = V.copy(); V[U] += [0, du, dz]; V[L] += [0, dl, dz]; V[H.g('tongue')] += [0, dl, dz]
    return V
