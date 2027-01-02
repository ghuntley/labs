"""Tidying the teeth of the template head."""
import numpy as np
from geo import *
import headmodel as gnm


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
    return D


def uneven(k=1.0, seed=3):
    """Displacement that sets each front tooth a little out of true: longer or shorter, turned, tipped."""
    H = gnm.head(); V = H.V; D = np.zeros_like(V); rng = np.random.default_rng(seed)
    for i, o, out, tan, up in each_tooth():
        r = rng.normal(0, 1, 4)
        if o[2] < 0.1: continue
        P = V[i] - o; sg = -1 if up else 1
        h = P[:, 1] * sg; t = (h - h.min()) / max(np.ptp(h), 1e-4)
        a = np.radians(7) * r[0] * k; b = np.radians(3) * r[1] * k
        Q = P @ rot([0, 1, 0], a).T
        Q = Q @ rot(out, b).T
        Q = Q + np.array([0, sg, 0.]) * (0.0006 * r[2] * k) * t[:, None] + out * (0.0004 * r[3] * k) * t[:, None]
        D[i] = Q - P
    return D


def seat(V, show=0.002, back=0.004):
    """Displacement that sets the teeth of head V behind its lips: the upper incisors reach a little below the line
    where the lips meet, the lower row tucks behind them and the tongue lies low."""
    import facerig
    H = gnm.head(); u, l = facerig.lip_rings(); D = np.zeros_like(V)
    lip = (V[u[len(u) // 2]] + V[l[len(l) // 2]]) / 2
    c = np.abs(H.V[:, 0]) < 0.006; t = H.g('teeth')
    up, lo, tg = H.g('upper_teeth_and_gums'), H.g('lower_teeth_and_gums'), H.g('tongue')
    dy = lip[1] - show - V[up & t & c, 1].min()
    dz = min(0.001, lip[2] - back - V[up & t & c, 2].max())
    D[up] = [0, dy, dz]
    D[lo] = [0, lip[1] - show - 0.0015 - V[lo & t & c, 1].max(), dz - 0.001]
    D[tg] = [0, D[lo][0, 1] - 0.003, dz - 0.002]
    return D
