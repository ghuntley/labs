"""Tidying the teeth of the template head."""
import numpy as np
from .geo import *
from . import gnm
def each_tooth():
    """(vertex ids, centre, outward, across, upper) for every tooth."""
    H = gnm.head(); V = H.V; ist = H.G['teeth'] > 0.5
    lab = components(H.T[ist[H.T].all(1)], len(V))
    for c in np.unique(lab[ist]):
        i = np.where(ist & (lab == c))[0]
        if len(i) < 8: continue
        o = V[i].mean(0); out = norm([o[0], 0, o[2] - 0.085])
        yield i, o, out, np.array([out[2], 0, -out[0]]), bool(H.g('upper_teeth_and_gums')[i[0]])


def tidy(k=1.0):
    """Displacement that squares off the front teeth: fuller corners close the notches between them and the
    points of the canines are blunted, so the row reads as one even edge."""
    H = gnm.head(); V = H.V; D = np.zeros_like(V)
    rows = {True: [], False: []}
    for i, o, out, tan, up in each_tooth():
        if o[2] < 0.1: continue
        sg = -1 if up else 1
        rows[up].append(((V[i, 1] * sg).max(), i, o, tan))
    for up, row in rows.items():
        sg = -1 if up else 1
        for edge, i, o, tan in row:
            P = V[i]; a = (P - o) @ tan; hw = np.abs(a).max(); h = P[:, 1] * sg
            L = np.ptp(h); t = (h - h.min()) / L          # 0 at the gum, 1 at the biting edge
            # the neighbours' average edge
            near = [e for e, _, q, _ in row if np.linalg.norm(q - o) < 0.011]
            level = lerp(edge, np.mean(near), 0.6)
            # biting edge across this tooth
            bins = np.linspace(-hw, hw, 7); mid = (bins[:-1] + bins[1:]) / 2
            prof = np.array([h[(a >= b0 - 1e-6) & (a <= b1 + 1e-6)].max(initial=h.min()) for b0, b1 in zip(bins[:-1], bins[1:])])
            loc = np.interp(a, mid, prof)
            want = level - 0.0005 * (a / hw) ** 4
            dh = np.clip((want - loc) * 0.7, -0.0012, 0.0015) * ss(0.3, 1.0, t)
            da = a * 0.10 * ss(0.3, 0.9, t)
            D[i] = (tan * da[:, None] + np.array([0, sg, 0.]) * dh[:, None]) * k
    # draw the row in a little at the sides so molars stay behind the corners of the mouth
    k2 = H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')
    D[k2, 0] -= V[k2, 0] * 0.06 * ss(0.012, 0.025, np.abs(V[k2, 0]))
    D[k2, 2] -= 0.0015 * ss(0.012, 0.025, np.abs(V[k2, 0]))
    # upper incisors show a few millimetres below the resting lip; the lower row and the tongue sit just behind
    D[H.g('upper_teeth_and_gums')] += [0, -0.0032, 0.0012]
    D[H.g('lower_teeth_and_gums')] += [0, -0.0004, 0.0004]
    D[H.g('tongue')] += [0, -0.003, -0.003]
    return D
